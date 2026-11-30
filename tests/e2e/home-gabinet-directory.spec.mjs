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
