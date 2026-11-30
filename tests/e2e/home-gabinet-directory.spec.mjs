import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const landingScript = fileURLToPath(new URL('../../vilda_home_gabinet_start.js',import.meta.url));

async function openHarness(page) {
  await page.route('**/test-gabinet.html', route => route.fulfill({
    contentType: 'text/html', body: '<main id="home"></main>',
  }));
  await page.goto('/test-gabinet.html');
}

test('Gabinet isolates search and quick inputs, and drops delayed records on vault lock', async ({ page }) => {
  await openHarness(page);
  await page.evaluate(() => {
    window.__VILDA_HOME_WORKSPACE_PREVIEW__ = true;
    window.__VILDA_HOME_GABINET_PREVIEW__ = true;
    const listeners = new Map();
    let unlocked = true;
    const day = new Date();
    const today = [day.getFullYear(), String(day.getMonth() + 1).padStart(2,'0'), String(day.getDate()).padStart(2,'0')].join('-');
    window.VildaVault = {
      isUnlocked: () => unlocked,
      getCurrentUser: () => ({userId:'fictional-account'}),
      captureSyncOperationSession: () => 'test-session',
      assertSyncOperationSession: () => { if (!unlocked) throw new Error('locked'); },
      onLock: fn => listeners.set('lock',fn),
      listPatients: async () => [{patientId:'fictional-patient',header:{name:'Żuk Fikcyjny',dobISO:'2000-01-11'}}],
      createCalendarReader: () => ({
        dispose() {},
        listPatientNotesInRange: async () => [
          {category:'absence',title:'Nieobecność',dueDateISO:today},
          {category:'followup',patientId:'fictional-patient',dueDateISO:today,dueTime:'09:15',title:'Kontrola'}
        ]
      })
    };
    window.VildaAuthUI = {isBootReady:()=>true};
    window.VildaProAccess = {hasAccess:()=>true};
    window.VildaHomeGabinetQuick = {calculate:()=>({rows:[{label:'Wynik testowy',value:'42'}]})};
    window.lockVault = () => { unlocked = false; listeners.get('lock')(); };
    window.capturedInputs = [];
    for (const eventName of ['change','input']) {
      document.addEventListener(eventName, event => window.capturedInputs.push(event.target.tagName), true);
    }
  });
  await page.addScriptTag({path:landingScript});
  await page.evaluate(() => {
    window.landing = window.VildaHomeGabinetStart.mount(document.querySelector('main'), {onSelect:(id,mode)=>{
      sessionStorage.setItem('vildaCurrentPatientId', id);
      window.picked = [id,mode];
    }});
  });
  const entries = page.locator('[data-entry]');
  await expect(entries).toHaveCount(4);
  expect(await entries.evaluateAll(items => items.map(item => item.dataset.entry))).toEqual(['office','new','rapid','quick']);
  await expect(page.getByRole('searchbox')).toBeHidden();
  await entries.first().click();
  await expect(page.getByText('Kontrola',{exact:true})).toBeVisible();
  await expect(page.getByText('Nieobecność',{exact:true})).toHaveCount(0);
  const search = page.getByRole('searchbox');
  await search.fill('zuk');
  const results = page.getByRole('region',{name:'Wyniki wyszukiwania pacjentów'});
  await results.getByRole('button',{name:'Nowa wizyta',exact:true}).click();
  expect(await page.evaluate(()=>window.picked)).toEqual(['fictional-patient','start']);
  await page.evaluate(async () => {
    window.VildaHomeEncounter = {state:id=>id === window.picked[0] ? {mode:'new'} : null};
    await window.landing.refresh();
  });
  const draft = page.getByRole('region',{name:'Rozpoczęta wizyta'});
  await draft.getByRole('button',{name:'Kontynuuj wizytę'}).click();
  expect(await page.evaluate(()=>window.picked)).toEqual(['fictional-patient','overview']);
  const quick = page.getByRole('button',{name:'Szybkie obliczenie',exact:true});
  await expect(quick).toBeHidden();
  await page.evaluate(() => window.landing.showView('launch'));
  await quick.click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('[name="years"]').fill('12');
  await dialog.locator('[name="sex"]').selectOption('F');
  await dialog.locator('[name="height"]').fill('150');
  await dialog.getByRole('button',{name:'Oblicz',exact:true}).click();
  await expect(dialog.getByText('42')).toBeVisible();
  await dialog.getByRole('button',{name:'Zamknij'}).last().click();
  const nativeTargets = await page.evaluate(()=>window.capturedInputs);
  expect(nativeTargets.length).toBeGreaterThan(0);
  expect([...new Set(nativeTargets)]).toEqual(['DIV']);
  await entries.first().click();
  await page.evaluate(async () => {
    let finish;
    window.VildaVault.listPatients = () => new Promise(resolve => { finish = resolve; });
    const reading = window.landing.refresh();
    window.lockVault();
    finish([{patientId:'private',header:{name:'Spóźniony pacjent'}}]);
    await reading;
  });
  await expect(page.getByText('Żuk Fikcyjny',{exact:true})).toHaveCount(0);
  await expect(page.getByText('Spóźniony pacjent',{exact:true})).toHaveCount(0);
  await expect(page.getByRole('searchbox')).toHaveCount(0);
});

test('Gabinet łączy sygnały odświeżenia i pokazuje wyłącznie najnowszy wynik', async ({ page }) => {
  await page.clock.install({time:new Date('2026-11-30T10:00:00Z')});
  await page.clock.pauseAt(new Date('2026-11-30T10:01:00Z'));
  await openHarness(page);
  await page.evaluate(() => {
    window.__VILDA_HOME_WORKSPACE_PREVIEW__ = true;
    window.__VILDA_HOME_GABINET_PREVIEW__ = true;
    window.VildaAuthUI = {isBootReady:() => true};
    window.VildaProAccess = {hasAccess:() => true};
    window.VildaHomeVisitComparisonModel = {clinicalDate: row => row.clinicalDateISO};
    const today = '2026-11-30', id = 'fictional-patient';
    const probe = window.officeReads = {
      phase:'initial', directory:0, calendar:0, releaseDirectory:new Map(), releaseCalendar:null,
      releaseRecents:null, publications:[], noteChanged:null,
    };
    const source = {
      initial:{name:'Fikcyjny początkowy', appointment:'Fikcyjna kontrola początkowa'},
      outdated:{name:'Fikcyjny nieaktualny', appointment:'Fikcyjna kontrola nieaktualna'},
      latest:{name:'Fikcyjny najnowszy', appointment:'Fikcyjna kontrola aktualna'},
    };
    window.VildaVault = {
      isUnlocked:() => true, getCurrentUser:() => ({userId:'fictional-account'}),
      captureSyncOperationSession:() => 'office-session', assertSyncOperationSession() {}, onLock() {},
      onPatientNoteChanged(handler) { probe.noteChanged = handler; },
      listCarePlans:async () => [],
      getPatientVisits:() => new Promise(resolve => {
        probe.releaseRecents = () => resolve([{patientId:id, clinicalDateISO:today}]);
      }),
      listPatients() {
        const phase = probe.phase;
        probe.directory++;
        const rows = [{patientId:id, header:{name:source[phase].name}, snapshotCount:phase === 'latest' ? 1 : 0}];
        if (phase === 'initial') return Promise.resolve(rows);
        return new Promise(resolve => { probe.releaseDirectory.set(phase, () => resolve(rows)); });
      },
      createCalendarReader() {
        const phase = probe.phase;
        probe.calendar++;
        return {
          dispose() {}, listPatientNotesDueByDate:async () => [],
          listPatientNotesInRange() {
            const rows = [{category:'followup', patientId:id, dueDateISO:today, title:source[phase].appointment}];
            if (phase !== 'outdated') return Promise.resolve(rows);
            return new Promise(resolve => { probe.releaseCalendar = () => resolve(rows); });
          },
        };
      },
    };
  });
  await page.addScriptTag({path:landingScript});
  await page.evaluate(() => {
    window.landing = window.VildaHomeGabinetStart.mount(document.querySelector('main'), {initialView:'office'});
    const schedule = window.landing.scope.shadowRoot.querySelector('.vgs-schedule-body');
    new MutationObserver(() => window.officeReads.publications.push(schedule.textContent))
      .observe(schedule, {subtree:true, childList:true});
  });
  const schedule = page.locator('.vgs-schedule-body');
  const reads = () => page.evaluate(() => [window.officeReads.directory, window.officeReads.calendar]);
  const signal = name => page.evaluate(type => {
    if (type === 'note') window.officeReads.noteChanged({patientId:'fictional-patient'});
    else document.dispatchEvent(new CustomEvent(type));
  }, name);

  await expect(schedule).toContainText('Fikcyjna kontrola początkowa');
  expect(await reads()).toEqual([1,1]);
  await page.evaluate(() => { window.officeReads.phase = 'outdated'; });
  await signal('vilda:sync-merged');
  await page.clock.runFor(20);
  await signal('vilda:home-encounter-changed');
  await page.clock.runFor(20);
  await signal('note');
  expect(await reads()).toEqual([1,1]);
  await page.clock.runFor(40);
  expect(await reads()).toEqual([2,2]);

  await page.evaluate(() => { window.officeReads.phase = 'latest'; });
  await signal('vilda:home-encounter-changed');
  await page.clock.runFor(20);
  await signal('vilda:sync-merged');
  await page.clock.runFor(20);
  await signal('note');
  await page.clock.runFor(100);
  expect(await reads()).toEqual([2,2]);
  await page.evaluate(() => window.officeReads.releaseDirectory.get('outdated')());
  // A completed directory is insufficient: the old calendar read is in flight.
  await page.clock.runFor(100);
  expect(await reads()).toEqual([2,2]);
  await page.evaluate(() => window.officeReads.releaseCalendar());
  await page.clock.runFor(100);
  expect(await reads()).toEqual([3,3]);
  await page.evaluate(() => window.officeReads.releaseDirectory.get('latest')());
  await expect(schedule).toContainText('Fikcyjna kontrola aktualna');
  await expect(schedule).toContainText('Fikcyjny najnowszy');
  expect(await page.evaluate(() => window.officeReads.publications.join('\n'))).not.toContain('nieaktualn');

  await signal('vilda:sync-merged');
  // The latest appointment is already painted, but recent visits still keep this pass active.
  await page.clock.runFor(100);
  expect(await reads()).toEqual([3,3]);
  await page.evaluate(() => window.officeReads.releaseRecents());
  await page.clock.runFor(20);
  await page.evaluate(() => window.landing.showView('launch'));
  await page.clock.runFor(100);
  await expect(page.getByRole('searchbox')).toBeHidden();
  expect(await reads()).toEqual([3,3]);
});

async function openOfficeRefreshHarness(page, secondPatient = false) {
  await page.clock.install({time:new Date('2026-11-30T10:00:00Z')});
  await page.clock.pauseAt(new Date('2026-11-30T10:01:00Z'));
  await openHarness(page);
  await page.evaluate(includeSecondPatient => {
    window.__VILDA_HOME_WORKSPACE_PREVIEW__ = true;
    window.__VILDA_HOME_GABINET_PREVIEW__ = true;
    window.VildaAuthUI = {isBootReady:() => true};
    window.VildaProAccess = {hasAccess:() => true};
    const patientId = 'fictional-patient', secondId = 'second-patient';
    const pending = new Map(), hooks = {};
    let unlocked = true;
    const probe = window.officeRefresh = {
      reads: {directory:0, appointments:0, reminders:0, plans:0, recents:0},
      visitDay:'2026-11-14',
      secondVisitDay:'2026-11-12',
      omitFirstPatient:false,
      reminderTitle:'Fikcyjne przypomnienie',
      hold(kind) {
        let release;
        const promise = new Promise(resolve => { release = resolve; });
        pending.set(kind,{promise,release});
      },
      release(kind) {
        pending.get(kind).release();
        pending.delete(kind);
      },
      saveVisit(day) {
        this.visitDay = day;
        hooks.patientSaved({patientId});
      },
      lock() {
        unlocked = false;
        hooks.lock();
      },
    };
    async function read(kind, value) {
      probe.reads[kind]++;
      await pending.get(kind)?.promise;
      return value;
    }
    function readReminders() {
      return read('reminders',[{patientId, notes:[{id:'reminder', category:'reminder-task',
        title:probe.reminderTitle, dueDateISO:'2026-11-29'}]}]);
    }
    const visitDay = id => id === patientId ? probe.visitDay : probe.secondVisitDay;
    function directoryRow(id, name) {
      return {patientId:id, header:{name}, snapshotCount:1, lastSavedAtISO:visitDay(id) + 'T09:00:00.000Z'};
    }
    window.VildaVault = {
      isUnlocked:() => unlocked,
      getCurrentUser:() => ({userId:'fictional-account'}),
      captureSyncOperationSession:() => 'office-refresh-session',
      assertSyncOperationSession() { if (!unlocked) throw new Error('locked'); },
      onLock(fn) { hooks.lock = fn; },
      onPatientSaved(fn) { hooks.patientSaved = fn; },
      listPatients() {
        const rows = probe.omitFirstPatient ? [] : [directoryRow(patientId,'Anna Fikcyjna')];
        if (includeSecondPatient) rows.push(directoryRow(secondId,'Beata Fikcyjna'));
        return read('directory',rows);
      },
      createCalendarReader:() => ({
        dispose() {},
        listPatientNotesInRange:() => read('appointments',[{patientId, category:'followup',
          dueDateISO:'2026-11-30', title:'Fikcyjna wizyta'}]),
        listPatientNotesDueByDate:readReminders,
      }),
      listPatientNotesDueByDate:readReminders,
      listCarePlans:() => read('plans',[]),
      getRecentVisit:id => read('recents',{day:visitDay(id), registeredAt:visitDay(id) + 'T09:00:00.000Z'}),
      getRecentVisitDay:id => read('recents',visitDay(id)),
    };
  }, secondPatient);
  await page.addScriptTag({path:landingScript});
  await page.evaluate(() => {
    window.VildaHomeGabinetStart.mount(document.querySelector('main'), {initialView:'office'});
  });
  await page.clock.runFor(100);
}

test('Gabinet po sygnale ponownego zliczenia odczytuje tylko przypomnienia', async ({ page }) => {
  await openOfficeRefreshHarness(page);
  const recent = page.locator('.vgs-recent');
  const schedule = page.locator('.vgs-schedule-body');
  const reminders = page.locator('.vgs-reminders .vgs-related-body');
  await expect(recent.locator('time')).toHaveText('14.11.2026');
  await expect(schedule).toContainText('Fikcyjna wizyta');
  await expect(reminders).toContainText('Fikcyjne przypomnienie');
  const reads = () => page.evaluate(() => window.officeRefresh.reads);
  expect(await reads()).toEqual({directory:1, appointments:1, reminders:1, plans:1, recents:1});

  await page.evaluate(() => {
    window.officeRefresh.reminderTitle = 'Przypomnienie po ponownym zliczeniu';
    window.dispatchEvent(new StorageEvent('storage', {
      key:'vilda-note-changed-ping-v1', storageArea:window.localStorage,
      newValue:JSON.stringify({type:'note-changed', action:'recount', sender:'reminders-expiry'}),
    }));
  });
  await page.clock.runFor(100);
  await expect(reminders).toContainText('Przypomnienie po ponownym zliczeniu');
  await expect(schedule).toContainText('Fikcyjna wizyta');
  await expect(recent.locator('time')).toHaveText('14.11.2026');
  expect(await reads()).toEqual({directory:1, appointments:1, reminders:2, plans:1, recents:1});
});

test('Gabinet zachowuje ostatnią wizytę do końca odczytu i usuwa ją po blokadzie sejfu', async ({ page }) => {
  await openOfficeRefreshHarness(page);
  const recent = page.locator('.vgs-recent');
  const expectVisit = async day => {
    await expect(recent.getByRole('button')).toBeVisible();
    await expect(recent.locator('time')).toHaveText(day);
    await expect(recent.locator('.vgs-skeleton')).toHaveCount(0);
  };
  const recentReads = () => page.evaluate(() => window.officeRefresh.reads.recents);
  await expectVisit('14.11.2026');

  await page.evaluate(() => {
    window.officeRefresh.hold('directory');
    window.officeRefresh.hold('recents');
    document.dispatchEvent(new CustomEvent('vilda:sync-merged'));
  });
  await page.clock.runFor(100);
  expect(await page.evaluate(() => window.officeRefresh.reads.directory)).toBe(2);
  await expectVisit('14.11.2026');
  await page.evaluate(() => window.officeRefresh.release('directory'));
  await page.clock.runFor(100);
  expect(await recentReads()).toBe(2);
  await expectVisit('14.11.2026');
  await page.evaluate(() => window.officeRefresh.release('recents'));
  await page.clock.runFor(100);

  const saveVisit = day => page.evaluate(value => {
    window.officeRefresh.hold('recents');
    window.officeRefresh.saveVisit(value);
  }, day);
  await saveVisit('2026-11-18');
  await page.clock.runFor(100);
  expect(await recentReads()).toBe(3);
  await expectVisit('14.11.2026');
  await page.evaluate(() => window.officeRefresh.release('recents'));
  await expectVisit('18.11.2026');

  await saveVisit('2026-11-21');
  await page.clock.runFor(100);
  expect(await recentReads()).toBe(4);
  await expectVisit('18.11.2026');
  await page.evaluate(() => {
    window.officeRefresh.lock();
    window.officeRefresh.release('recents');
  });
  await page.clock.runFor(100);
  await expect(recent).toHaveCount(0);
  await expect(page.getByText('Anna Fikcyjna',{exact:true})).toHaveCount(0);
});

test('Gabinet usuwa pacjenta pominiętego przez aktualną kartotekę przed końcem odczytu wizyt', async ({ page }) => {
  await openOfficeRefreshHarness(page,true);
  const recent = page.locator('.vgs-recent');
  const omitted = recent.getByRole('button').filter({hasText:'Anna Fikcyjna'});
  const remaining = recent.getByRole('button').filter({hasText:'Beata Fikcyjna'});
  await expect(omitted).toBeVisible();
  await expect(remaining).toBeVisible();

  await page.evaluate(() => {
    window.officeRefresh.omitFirstPatient = true;
    window.officeRefresh.secondVisitDay = '2026-11-13';
    window.officeRefresh.hold('recents');
    document.dispatchEvent(new CustomEvent('vilda:sync-merged'));
  });
  await page.clock.runFor(100);
  expect(await page.evaluate(() => window.officeRefresh.reads.recents)).toBe(3);
  await expect(omitted).toHaveCount(0);
  await expect(remaining).toBeVisible();
  await expect(remaining.locator('time')).toHaveText('12.11.2026');

  await page.evaluate(() => window.officeRefresh.release('recents'));
  await expect(remaining.locator('time')).toHaveText('13.11.2026');
  await expect(recent.getByRole('button')).toHaveCount(1);
});
