import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const landingScript = fileURLToPath(new URL('../../vilda_home_gabinet_start.js',import.meta.url));

async function openHarness(page, officeStyles = false) {
  await page.route('**/test-gabinet.html', route => route.fulfill({
    contentType: 'text/html', body: (officeStyles ? '<link rel="stylesheet" href="/vilda_home_gabinet_start.css">' : '') + '<main id="home"></main>',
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
    const today = '2026-11-30', id = 'fictional-patient';
    const probe = window.officeReads = {
      phase:'initial', directory:0, calendar:0, visitReads:0, releaseDirectory:new Map(), releaseCalendar:null,
      publications:[], noteChanged:null,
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
      // P-OSTATNIO-PRZYJECI: the tiles come from the directory; no visit history is read.
      getPatientVisits:async () => { probe.visitReads++; return []; },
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
  // No visit read keeps a finished pass active: the next signal starts its own read.
  await page.clock.runFor(100);
  expect(await reads()).toEqual([4,4]);
  await page.evaluate(() => window.landing.showView('launch'));
  await page.clock.runFor(100);
  await expect(page.getByRole('searchbox')).toBeHidden();
  expect(await reads()).toEqual([4,4]);
  expect(await page.evaluate(() => window.officeReads.visitReads)).toBe(0);
});

async function openOfficeRefreshHarness(page, patientCount = 1, {missingHook, embedded = false, recentReader = false, failIndex = false, directory} = {}) {
  await page.clock.install({time:new Date('2026-11-30T10:00:00Z')});
  await page.clock.pauseAt(new Date('2026-11-30T10:01:00Z'));
  await openHarness(page, Boolean(directory));
  let owner = page;
  if (embedded) {
    await page.evaluate(async () => {
      const start = document.createElement('iframe');
      start.name = 'Start'; start.className = 'app-pane';
      start.srcdoc = '<main></main>';
      const loaded = new Promise(resolve => { start.onload = resolve; });
      document.body.append(start);
      await loaded;
    });
    owner = page.frame({name:'Start'});
  }
  await owner.evaluate(({count,missingHook,recentReader,failIndex,directory}) => {
    window.__VILDA_HOME_WORKSPACE_PREVIEW__ = true;
    window.__VILDA_HOME_GABINET_PREVIEW__ = true;
    window.VildaAuthUI = {isBootReady:() => true};
    window.VildaProAccess = {hasAccess:() => true};
    const records = directory ?? [
      ['fictional-patient','Anna Fikcyjna','2026-11-14'], ['second-patient','Beata Fikcyjna','2026-11-12'],
      ['third-patient','Celina Fikcyjna','2026-11-10'], ['fourth-patient','Dorota Fikcyjna','2026-11-08'],
    ].slice(0,count).map(([id,name,day]) => ({id,name,day}));
    const patientId = records[0].id;
    const pending = new Map(), hooks = {};
    let account = 'fictional-account';
    const probe = window.officeRefresh = {
      reads: {directory:0, appointments:0, reminders:0, plans:0, recents:0},
      records,
      recentReads:[],
      selected:[],
      appointmentTitle:'Fikcyjna wizyta',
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
      saveVisit(day, record = records[0]) {
        record.day = day;
        hooks.patientSaved({patientId:record.id});
      },
      deletePatient(record) {
        records.splice(records.indexOf(record),1);
        hooks.patientDeleted({patientId:record.id});
      },
      renameFromNote(record,name) {
        record.name = name;
        hooks.noteChanged({id:'prf-fikcyjna-rewizja',patientId:record.id,action:'save'});
      },
      saveReminder() {
        this.reminderTitle = 'Przypomnienie po zmianie';
        hooks.noteChanged({id:'notatka-fikcyjna',patientId,action:'save'});
      },
      lock() {
        account = null;
        hooks.lock();
      },
      switchAccount() {
        account = 'other-account';
        records.splice(0,records.length,{id:'other-patient',name:'Ewa Fikcyjna',day:'2026-11-16'});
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
    // The office must not call these visit-history readers; tests count any call.
    function latestVisit(id) {
      probe.recentReads.push(id);
      const {day} = records.find(row => row.id === id);
      return read('recents',{day,registeredAt:day + 'T09:00:00.000Z'});
    }
    function directoryRow({id,name,day,saved,count = 1,dob}) {
      // P-OSTATNIO-PRZYJECI: the card's save time orders the tiles. `day` is the
      // save day of a record; `saved` sets an exact time; `dob` the birth date.
      return {patientId:id, header:dob ? {name,dobISO:dob} : {name}, snapshotCount:count, lastSavedAtISO:saved ?? day + 'T09:00:00.000Z'};
    }
    window.VildaVault = {
      isUnlocked:() => Boolean(account),
      getCurrentUser:() => ({userId:account}),
      captureSyncOperationSession:() => account,
      assertSyncOperationSession(session) { if (!account || session !== account) throw new Error('locked'); },
      onLock(fn) { hooks.lock = fn; },
      onPatientSaved(fn) { hooks.patientSaved = fn; },
      onPatientDeleted(fn) { hooks.patientDeleted = fn; },
      onPatientDirectoryChanged(fn) { hooks.directoryChanged = fn; },
      onPatientNoteChanged(fn) { hooks.noteChanged = fn; },
      listPatients:() => read('directory',records.map(directoryRow)),
      createCalendarReader:() => ({
        dispose() {},
        listPatientNotesInRange:() => read('appointments',[{patientId, category:'followup',
          dueDateISO:'2026-11-30', title:probe.appointmentTitle}]),
        listPatientNotesDueByDate:readReminders,
      }),
      listPatientNotesDueByDate:readReminders,
      listCarePlans:() => read('plans',[]),
      getRecentVisit:latestVisit,
      getRecentVisitDay:async (id,cutoff) => (await latestVisit(id,cutoff)).day,
    };
    if (recentReader) {
      // The vault's local index of visit dates. The office only empties it.
      probe.indexReaders = [];
      if (failIndex) {
        probe.failIndexWrite = true;
        probe.hold('indexWrite');
      }
      window.VildaVault.createRecentVisitReader = ({isCurrent}) => {
        const trace = {reads:[],finished:[],disposed:0};
        probe.indexReaders.push(trace);
        return {
          getRecentVisit(id,cutoff) { trace.reads.push(id); return latestVisit(id,cutoff); },
          async getRecentVisitBatch(requests) { trace.reads.push(...requests.map(request => request.patientId)); return null; },
          async finish(ids) {
            if (!isCurrent()) throw new Error('Nieaktualny odczyt kartoteki');
            trace.finished.push([...ids]);
            await pending.get('indexWrite')?.promise;
            if (probe.failIndexWrite) throw new Error('QuotaExceededError');
          },
          dispose() { trace.disposed++; },
        };
      };
    }
    if (missingHook) delete window.VildaVault[missingHook];
  }, {count:patientCount,missingHook,recentReader,failIndex,directory});
  await owner.addScriptTag({path:landingScript});
  await owner.evaluate(() => {
    window.officeLanding = window.VildaHomeGabinetStart.mount(document.querySelector('main'), {
      initialView:'office', onSelect:id => window.officeRefresh.selected.push(id),
    });
  });
  await page.clock.runFor(100);
  return owner;
}

test('Gabinet nie czyta historii wizyt i raz w sesji opróżnia lokalny indeks dat wizyt', async ({page}) => {
  await openOfficeRefreshHarness(page,4,{recentReader:true});
  const rows = page.locator('.vgs-recent li:not([data-second-row]) .vgs-recent-row span');
  await expect(rows).toHaveText(['Anna Fikcyjna','Beata Fikcyjna','Celina Fikcyjna']);
  const readers = () => page.evaluate(() => window.officeRefresh.indexReaders);
  await expect.poll(readers).toEqual([{reads:[],finished:[[]],disposed:1}]);
  // A save, a sync and a new landing in the same session read only the directory.
  await page.evaluate(() => {
    const probe = window.officeRefresh;
    probe.saveVisit('2026-11-28',probe.records[3]);
    document.dispatchEvent(new CustomEvent('vilda:sync-merged'));
  });
  await page.clock.runFor(100);
  await expect(rows).toHaveText(['Dorota Fikcyjna','Anna Fikcyjna','Beata Fikcyjna']);
  await page.evaluate(() => {
    window.officeLanding.destroy();
    window.officeLanding = window.VildaHomeGabinetStart.mount(document.querySelector('main'),{initialView:'office'});
  });
  await page.clock.runFor(100);
  await expect(rows).toHaveText(['Dorota Fikcyjna','Anna Fikcyjna','Beata Fikcyjna']);
  expect(await readers()).toHaveLength(1);
  expect(await page.evaluate(() => [window.officeRefresh.reads.recents,window.officeRefresh.recentReads])).toEqual([0,[]]);
  // The next unlocked session empties it once more.
  await page.evaluate(() => {
    window.officeRefresh.lock();
    window.officeRefresh.switchAccount();
    window.officeLanding = window.VildaHomeGabinetStart.mount(document.querySelector('main'),{initialView:'office'});
  });
  await expect(rows).toHaveText(['Ewa Fikcyjna']);
  await expect.poll(readers).toEqual([{reads:[],finished:[[]],disposed:1},{reads:[],finished:[[]],disposed:1}]);
});

async function openSearchWith900Patients(page) {
  const directory = Array.from({length:900}, (_, index) => {
    const number = String(index + 1).padStart(4,'0');
    return {id:'patient-' + number, name:'Żuraw Fikcyjny ' + number, count:0};
  });
  await openOfficeRefreshHarness(page, directory.length, {directory});
  await page.clock.resume();
  return {
    query:page.getByRole('searchbox'),
    results:page.getByRole('region',{name:'Wyniki wyszukiwania pacjentów'}),
    list:page.getByRole('button',{name:'Lista pacjentów',exact:true}),
  };
}

test('Gabinet renderuje część 900 dopasowań, doczytuje wyniki po przewinięciu i resetuje listę po zmianie zapytania', async ({page}) => {
  const {query,results,list} = await openSearchWith900Patients(page);
  await list.click();
  await expect(list).toHaveAttribute('aria-expanded','true');
  await expect(results.getByRole('button',{name:'Żuraw Fikcyjny 0001',exact:true})).toBeVisible();
  const rows = results.getByRole('listitem');
  const initial = await rows.count();
  expect(initial).toBeGreaterThan(0);
  expect(initial, 'koszt otwarcia listy ma być mniejszy niż 10% pełnych 900 wierszy').toBeLessThan(90);
  await expect(rows.first()).toHaveAttribute('aria-posinset','1');
  await expect(rows.first()).toHaveAttribute('aria-setsize','900');
  await expect(rows.last()).toHaveAttribute('aria-posinset',String(initial));
  const openingRows = await results.evaluateHandle(node => [...node.querySelectorAll('[role=listitem]')]);
  await query.pressSequentially('zuraw');
  // Wszystkie wpisy wciąż pasują. Pisanie nie powinno tworzyć od nowa przycisków tych samych osób.
  expect(await openingRows.evaluate(items => items.filter(item => item.isConnected).length)).toBe(initial);
  await openingRows.dispose();
  await results.evaluate(node => node.scrollTo({top:node.scrollHeight,behavior:'instant'}));
  const next = results.getByRole('button',{name:'Żuraw Fikcyjny ' + String(initial + 1).padStart(4,'0'),exact:true});
  await expect(next).toBeAttached();
  expect(await rows.count()).toBeLessThan(900);

  // Zmiana tekstu przy dole listy może zbiec się z oczekującym zdarzeniem scroll.
  await results.evaluate(node => node.scrollTo({top:node.scrollHeight,behavior:'instant'}));
  await query.fill('0900 zuraw');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toHaveAttribute('aria-posinset','1');
  await expect(rows.first()).toHaveAttribute('aria-setsize','1');
  await expect(rows.getByRole('button',{name:'Żuraw Fikcyjny 0900',exact:true})).toBeVisible();
  await expect.poll(() => results.evaluate(node => node.scrollTop)).toBe(0);
  await rows.getByRole('button',{name:'Nowa wizyta',exact:true}).click();
  expect(await page.evaluate(() => window.officeRefresh.selected)).toEqual(['patient-0900']);
  await expect(list).toHaveAttribute('aria-expanded','false');
  expect(await page.evaluate(() => window.officeRefresh.reads.directory)).toBe(1);
});

test('Gabinet prowadzi strzałkami przez wszystkie 900 kart i wybiera ostatniego pacjenta raz', async ({page}) => {
  const {query,results,list} = await openSearchWith900Patients(page);
  await query.fill('zuraw');
  const more = results.getByRole('button',{name:'Pokaż więcej wyników'});
  const initial = await results.getByRole('listitem').count();
  await more.evaluate(button => button.focus({preventScroll:true}));
  await page.keyboard.press('Enter');
  const firstNew = results.getByRole('button',{name:'Żuraw Fikcyjny ' + String(initial + 1).padStart(4,'0'),exact:true});
  await expect(firstNew).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(query).toBeFocused();
  await expect(list).toHaveAttribute('aria-expanded','false');
  await query.press('ArrowDown');
  const first = results.getByRole('button',{name:'Żuraw Fikcyjny 0001',exact:true});
  await expect(first).toBeFocused();
  await first.press('ArrowUp');
  await expect(query).toBeFocused();
  await query.press('ArrowDown');
  // Każdy krok trafia do faktycznie sfokusowanego przycisku w otwartym Shadow DOM.
  // Seria zdarzeń w stronie unika 899 osobnych podróży do procesu Playwrighta.
  const positions = await results.evaluate(region => {
    const root = region.getRootNode();
    const visited = [];
    for (let i = 0; i < 900; i++) {
      const focused = root.activeElement;
      if (!region.contains(focused)) break;
      visited.push(Number(focused.closest('[aria-posinset]')?.getAttribute('aria-posinset')));
      focused.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true,composed:true,cancelable:true}));
      if (root.activeElement === focused) break;
    }
    return visited;
  });
  expect(positions).toEqual(Array.from({length:900}, (_, i) => i + 1));
  const last = results.getByRole('button',{name:'Żuraw Fikcyjny 0900',exact:true});
  await expect(last).toBeFocused();
  await last.press('ArrowUp');
  await expect(results.getByRole('button',{name:'Żuraw Fikcyjny 0899',exact:true})).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await last.press('Enter');
  expect(await page.evaluate(() => window.officeRefresh.selected)).toEqual(['patient-0900']);
});

test('Gabinet odświeża otwarte wyniki po zmianie pacjenta i usuwa je przy blokadzie konta', async ({page}) => {
  const {query,results,list} = await openSearchWith900Patients(page);
  await query.fill('Żuraw');
  await expect(results.getByRole('listitem').first()).toHaveAttribute('aria-setsize','900');
  const first = results.getByRole('button',{name:'Żuraw Fikcyjny 0002',exact:true});
  await first.focus();
  await page.evaluate(() => {
    window.officeRefresh.deletePatient(window.officeRefresh.records[0]);
  });
  await expect(first).toBeFocused();
  await expect(results.getByRole('button',{name:'Żuraw Fikcyjny 0001',exact:true})).toHaveCount(0);
  await expect(results.getByRole('listitem').first()).toHaveAttribute('aria-setsize','899');
  await results.evaluate(node => node.scrollTo({top:node.scrollHeight,behavior:'instant'}));
  await page.evaluate(() => {
    window.officeRefresh.hold('directory');
    document.dispatchEvent(new CustomEvent('vilda:sync-merged'));
  });
  await expect.poll(() => page.evaluate(() => window.officeRefresh.reads.directory)).toBe(3);
  await page.evaluate(() => {
    window.officeRefresh.lock();
    window.officeRefresh.release('directory');
  });
  await expect(page.locator('#vgs-results')).toHaveCount(0);
  await page.evaluate(() => {
    window.officeRefresh.switchAccount();
    window.VildaHomeGabinetStart.mount(document.querySelector('main'),{initialView:'office'});
  });
  await list.click();
  await expect(results.getByRole('button',{name:'Ewa Fikcyjna',exact:true})).toBeVisible();
  await expect(results.getByRole('listitem')).toHaveCount(1);
  await expect(results).not.toContainText('Żuraw');
});

test('Gabinet pokazuje kafelki przed opróżnieniem indeksu i ponawia je po błędzie zapisu', async ({page}) => {
  await openOfficeRefreshHarness(page,4,{recentReader:true,failIndex:true});
  // P-OSTATNIO-PRZYJECI-6: the fourth patient opens the second row, drawn only in a tall tile.
  await expect(page.locator('.vgs-recent li[data-second-row] .vgs-recent-row span')).toHaveText(['Dorota Fikcyjna']);
  const rows = page.locator('.vgs-recent li:not([data-second-row]) .vgs-recent-row span');
  const initial = ['Anna Fikcyjna','Beata Fikcyjna','Celina Fikcyjna'];
  await expect(rows).toHaveText(initial);
  const readers = () => page.evaluate(() => window.officeRefresh.indexReaders);
  expect(await readers()).toEqual([{reads:[],finished:[[]],disposed:0}]);
  // Another read while the index write is pending starts no second reader.
  await page.evaluate(() => window.officeLanding.refresh());
  expect(await readers()).toHaveLength(1);
  await page.evaluate(() => window.officeRefresh.release('indexWrite'));
  await expect.poll(async () => (await readers())[0].disposed).toBe(1);
  await expect(rows).toHaveText(initial);
  await expect(page.locator('.vgs-feedback')).toBeEmpty();
  await page.evaluate(async () => {
    window.officeRefresh.failIndexWrite = false;
    await window.officeLanding.refresh();
  });
  await expect.poll(readers).toEqual([{reads:[],finished:[[]],disposed:1},{reads:[],finished:[[]],disposed:1}]);
  await page.evaluate(() => window.officeLanding.refresh());
  expect(await readers()).toHaveLength(2);
  await expect(rows).toHaveText(initial);
});

test('Gabinet zwalnia czytnik indeksu przy zamknięciu widoku i ponawia opróżnienie w nowym widoku', async ({page}) => {
  await openOfficeRefreshHarness(page,4,{recentReader:true,failIndex:true});
  await expect(page.locator('.vgs-recent li:not([data-second-row]) .vgs-recent-row span')).toHaveCount(3);
  const readers = () => page.evaluate(() => window.officeRefresh.indexReaders);
  await page.evaluate(() => window.officeLanding.destroy());
  expect(await readers()).toEqual([{reads:[],finished:[[]],disposed:1}]);
  await page.evaluate(() => window.officeRefresh.release('indexWrite'));
  await expect.poll(readers).toEqual([{reads:[],finished:[[]],disposed:1}]);
  await page.evaluate(() => {
    window.officeRefresh.failIndexWrite = false;
    window.officeLanding = window.VildaHomeGabinetStart.mount(document.querySelector('main'),{initialView:'office'});
  });
  await expect(page.locator('.vgs-recent li:not([data-second-row]) .vgs-recent-row span')).toHaveCount(3);
  await expect.poll(readers).toEqual([{reads:[],finished:[[]],disposed:1},{reads:[],finished:[[]],disposed:1}]);
});

test('karta bez wizyt znika z kafelków, a po skasowaniu wszystkich kart zostaje pusty komunikat', async ({page}) => {
  await openOfficeRefreshHarness(page,2,{recentReader:true});
  const rows = page.locator('.vgs-recent-row span');
  await expect(rows).toHaveText(['Anna Fikcyjna','Beata Fikcyjna']);
  await page.evaluate(() => {
    // The directory leaves out the marker of a card whose visits are all in the bin.
    const probe = window.officeRefresh, last = probe.records[1];
    last.count = 0;
    probe.saveVisit('2026-11-29',last);
  });
  await page.clock.runFor(100);
  await expect(rows).toHaveText(['Anna Fikcyjna']);
  await page.evaluate(() => {
    const probe = window.officeRefresh;
    for (const record of [...probe.records]) probe.deletePatient(record);
  });
  await page.clock.runFor(100);
  await expect(page.locator('.vgs-recent-message')).toHaveText('Brak zapisanych wizyt.');
  expect(await page.evaluate(() => window.officeRefresh.indexReaders)).toEqual([{reads:[],finished:[[]],disposed:1}]);
});

test('powrót do Gabinetu odświeża terminarz bez ponownego odczytu kartoteki i historii wizyt', async ({ page }) => {
  await openOfficeRefreshHarness(page,4);
  const rows = page.locator('.vgs-recent li:not([data-second-row]) .vgs-recent-row span');
  const initial = ['Anna Fikcyjna','Beata Fikcyjna','Celina Fikcyjna'];
  await expect(rows).toHaveText(initial);
  const returnToOffice = remount => page.evaluate(async recreate => {
    const probe = window.officeRefresh;
    if (recreate) {
      window.officeLanding.destroy();
      window.officeLanding = window.VildaHomeGabinetStart.mount(document.querySelector('main'),{initialView:'launch'});
    } else await window.officeLanding.showView('launch');
    probe.appointmentTitle = recreate ? 'Kontrola po ponownym otwarciu' : 'Nowy tytuł kontroli';
    const before = {...probe.reads};
    await window.officeLanding.showView('office');
    return {visitReads:probe.reads.recents - before.recents, directoryReads:probe.reads.directory - before.directory};
  },remount);
  for (const [remount,title] of [[false,'Nowy tytuł kontroli'],[true,'Kontrola po ponownym otwarciu']]) {
    expect(await returnToOffice(remount)).toEqual({visitReads:0,directoryReads:0});
    await expect(rows).toHaveText(initial);
    await expect(page.locator('.vgs-schedule-body')).toContainText(title);
  }
});

test('zapis i usunięcie uaktualniają trójkę z samej kartoteki, bez czytania wizyt', async ({ page }) => {
  await openOfficeRefreshHarness(page,4);
  const rows = page.locator('.vgs-recent li:not([data-second-row]) .vgs-recent-row span');
  const initial = ['Anna Fikcyjna','Beata Fikcyjna','Celina Fikcyjna'];
  await expect(rows).toHaveText(initial);
  await page.evaluate(() => {
    const probe = window.officeRefresh;
    probe.recentReads.length = 0;
    probe.saveVisit('2026-11-28',probe.records[3]);
  });
  await page.clock.runFor(100);
  await expect(rows).toHaveText(['Dorota Fikcyjna',...initial.slice(0,2)]);
  expect(await page.evaluate(() => window.officeRefresh.recentReads)).toEqual([]);

  await page.evaluate(() => {
    const probe = window.officeRefresh;
    probe.recentReads.length = 0;
    probe.deletePatient(probe.records[3]);
  });
  await page.clock.runFor(100);
  await expect(rows).toHaveText(initial);
  expect(await page.evaluate(() => window.officeRefresh.recentReads)).toEqual([]);
});

test('korekta po synchronizacji i zmiana nazwiska w nagłówku zmieniają kolejność przy tym samym czasie zapisu', async ({ page }) => {
  await openOfficeRefreshHarness(page,4);
  const names = page.locator('.vgs-recent li:not([data-second-row]) .vgs-recent-row span');
  const dates = page.locator('.vgs-recent-row time');
  await expect(names).toHaveText(['Anna Fikcyjna','Beata Fikcyjna','Celina Fikcyjna']);
  await page.evaluate(() => {
    for (const record of window.officeRefresh.records) record.day = '2026-11-26';
    document.dispatchEvent(new CustomEvent('vilda:sync-merged'));
  });
  await page.clock.runFor(100);
  // P-PACJENCI-KAFEL: the card says how long ago it was saved; the title keeps the date.
  await expect(dates).toHaveText(Array(4).fill('4 dni temu'));
  await expect(dates.first()).toHaveAttribute('title','Ostatni zapis: 26.11.2026');
  await page.evaluate(() => {
    const probe = window.officeRefresh;
    probe.renameFromNote(probe.records[3],'Ada Fikcyjna');
  });
  await page.clock.runFor(100);
  await expect(names).toHaveText(['Ada Fikcyjna','Anna Fikcyjna','Beata Fikcyjna']);
});

// P-PACJENCI-KAFEL (owner decision 2026-12-09): a recent card shows the name, the
// age and the day of the last save: today, yesterday, a few days ago, and from a
// week on the date. No initials. A new day redraws the cards.
test('karta ostatnio przyjętego pokazuje wiek i dzień ostatniego zapisu, a po północy przelicza go od nowa', async ({ page }) => {
  const directory = [
    {id:'p1',name:'Anna Fikcyjna',day:'2026-11-30',dob:'2016-11-30'},
    {id:'p2',name:'Bożena Fikcyjna-Testowa',day:'2026-11-29',dob:'2023-05-10'},
    {id:'p3',name:'Celina Fikcyjna',day:'2026-11-27',dob:'1980-02-02'},
    {id:'p4',name:'Dorota Fikcyjna',day:'2026-11-24'},
    {id:'p5',name:'Ewa Fikcyjna',day:'2026-11-23',dob:'2026-03-15'},
    {id:'p6',name:'Filip Fikcyjny',day:'2026-10-01',dob:'2025-11-30'},
  ];
  await openOfficeRefreshHarness(page, directory.length, {directory});
  const cards = page.locator('button.vgs-recent-row');
  await expect(cards.locator('.vgs-recent-name')).toHaveText(directory.map(row => row.name));
  const meta = () => cards.evaluateAll(nodes => nodes.map(node => {
    const small = node.querySelector('.vgs-recent-meta'), time = small.querySelector('time');
    return [small.firstChild?.nodeType === 3 ? small.firstChild.data : '', time.textContent, time.dateTime, time.title];
  }));
  expect(await meta()).toEqual([
    ['10 lat','dziś','2026-11-30','Ostatni zapis: 30.11.2026'],
    ['3 lata 6 mies.','wczoraj','2026-11-29','Ostatni zapis: 29.11.2026'],
    ['46 lat','3 dni temu','2026-11-27','Ostatni zapis: 27.11.2026'],
    ['','6 dni temu','2026-11-24','Ostatni zapis: 24.11.2026'],
    ['8 mies.','23.11.2026','2026-11-23','Ostatni zapis: 23.11.2026'],
    ['1 rok','01.10.2026','2026-10-01','Ostatni zapis: 01.10.2026'],
  ]);
  await expect(page.locator('.vgs-recent-avatar, .vgs-recent .vgs-avatar')).toHaveCount(0);
  // In a narrow card the name keeps its two lines above the age and the day
  // (the app's spacing tokens come from its main stylesheet).
  await page.addStyleTag({url:'/style.css'});
  await page.setViewportSize({width:960,height:720});
  const overlaps = await cards.evaluateAll(nodes => nodes.filter(node => node.getClientRects().length).map(node => {
    const label = node.querySelector('.vgs-recent-name'), name = label.getBoundingClientRect();
    const meta = node.querySelector('.vgs-recent-meta').getBoundingClientRect(), lines = name.height / parseFloat(getComputedStyle(label).lineHeight);
    return [Math.round(node.getBoundingClientRect().width), Math.round(lines * 10) / 10, name.bottom <= meta.top + .5, meta.bottom <= node.getBoundingClientRect().bottom];
  }));
  expect(overlaps.length).toBe(3);
  for (const [width, lines, nameAbove, metaInside] of overlaps) {
    expect(width).toBeLessThan(160);
    expect(lines).toBe(2);
    expect(nameAbove).toBe(true);
    expect(metaInside).toBe(true);
  }
  await page.clock.fastForward(14 * 60 * 60 * 1000);
  await expect(cards.first().locator('time')).toHaveText('wczoraj');
  expect((await meta()).map(row => row[1])).toEqual(['wczoraj','2 dni temu','4 dni temu','24.11.2026','23.11.2026','01.10.2026']);
});

// P-PACJENCI-KAFEL: in search results a new visit is an outlined button, so a visit
// in progress is the only filled one; the age and the birth date each keep one line.
test('wyniki wyszukiwania: „Nowa wizyta” obrysowana, otwarta wizyta wypełniona, wiek i data urodzenia bez łamania', async ({ page }) => {
  const directory = [
    {id:'p1',name:'Żuraw Fikcyjny',day:'2026-11-30',dob:'2016-11-30'},
    {id:'p2',name:'Żuraw Testowy',day:'2026-11-29',dob:'2019-04-02'},
  ];
  await openOfficeRefreshHarness(page, directory.length, {directory});
  await page.evaluate(async () => {
    sessionStorage.setItem('vildaCurrentPatientId','p2');
    window.VildaHomeEncounter = {state:id => id === 'p2' ? {mode:'new',date:'2026-11-30'} : {mode:'browse'}};
    await window.officeLanding.refresh();
  });
  await page.clock.resume();
  await page.getByRole('searchbox').fill('zuraw');
  const results = page.getByRole('region',{name:'Wyniki wyszukiwania pacjentów'});
  const rows = results.getByRole('listitem');
  await expect(rows).toHaveCount(2);
  const fresh = rows.filter({hasText:'Żuraw Fikcyjny'}).getByRole('button',{name:'Nowa wizyta',exact:true});
  const open = rows.filter({hasText:'Żuraw Testowy'}).getByRole('button',{name:'Kontynuuj wizytę',exact:true});
  await expect(fresh).toHaveClass(/\bvgs-quiet\b/);
  await expect(open).not.toHaveClass(/\bvgs-quiet\b/);
  const look = button => button.evaluate(node => [getComputedStyle(node).backgroundColor, getComputedStyle(node).color]);
  const [freshBackground, freshText] = await look(fresh), [openBackground, openText] = await look(open);
  expect(freshBackground).toBe('rgb(255, 255, 255)');
  expect(freshText).toBe('rgb(0, 107, 116)');
  expect(openBackground).toBe('rgb(0, 124, 132)');
  expect(openText).toBe('rgb(255, 255, 255)');
  const details = rows.filter({hasText:'Żuraw Fikcyjny'}).locator('small');
  await expect(details).toHaveText('10 lat · ur. 30.11.2016');
  expect(await details.locator('.vgs-nowrap').evaluateAll(nodes => nodes.map(node =>
    [node.textContent, getComputedStyle(node).whiteSpace, node.getClientRects().length]))).toEqual([
    ['10 lat','nowrap',1], ['ur. 30.11.2016','nowrap',1],
  ]);
  await fresh.click();
  expect(await page.evaluate(() => window.officeRefresh.selected)).toEqual(['p1']);
});

test('Gabinet po przywróceniu dokumentu z pamięci historii pokazuje korektę z czasu zawieszenia', async ({ page }) => {
  await openOfficeRefreshHarness(page,4);
  const names = page.locator('.vgs-recent li:not([data-second-row]) .vgs-recent-row span');
  await expect(names).toHaveText(['Anna Fikcyjna','Beata Fikcyjna','Celina Fikcyjna']);
  await page.evaluate(() => {
    window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));
    window.officeRefresh.records[3].day = '2026-11-29';
    window.officeRefresh.hold('directory');
    window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
  });
  await page.clock.runFor(100);
  // P-OSTATNIO-PRZYJECI: the tiles stay in view while the directory is read again.
  expect(await page.evaluate(() => window.officeRefresh.reads.directory)).toBe(2);
  await expect(names).toHaveText(['Anna Fikcyjna','Beata Fikcyjna','Celina Fikcyjna']);
  await expect(page.locator('.vgs-recent .vgs-skeleton')).toHaveCount(0);
  await page.evaluate(() => window.officeRefresh.release('directory'));
  await expect(names).toHaveText(['Dorota Fikcyjna','Anna Fikcyjna','Beata Fikcyjna']);
});

// P-OSTATNIO-PRZYJECI: leaving the app (another tab, another app on a phone,
// another window on a desktop) and returning keeps the tiles in view. The
// directory is read again in the background and the tiles change only then.
for (const leave of ['visibility','focus']) {
  test('powrót do aplikacji (' + leave + ') zostawia kafelki i uaktualnia je po odczycie kartoteki', async ({ page }) => {
    await openOfficeRefreshHarness(page,4);
    const names = page.locator('.vgs-recent li:not([data-second-row]) .vgs-recent-row span');
    const initial = ['Anna Fikcyjna','Beata Fikcyjna','Celina Fikcyjna'];
    await expect(names).toHaveText(initial);
    await page.evaluate(leave => {
      const root = window.officeLanding.scope.shadowRoot;
      window.recentSkeletons = 0;
      new MutationObserver(() => { window.recentSkeletons += root.querySelectorAll('.vgs-recent .vgs-skeleton').length; })
        .observe(root,{childList:true,subtree:true});
      window.officeRefresh.hold('directory');
      if (leave === 'visibility') {
        const set = hidden => {
          Object.defineProperty(document,'hidden',{configurable:true,get:() => hidden});
          Object.defineProperty(document,'visibilityState',{configurable:true,get:() => hidden ? 'hidden' : 'visible'});
          document.dispatchEvent(new Event('visibilitychange'));
        };
        set(true);
        window.officeRefresh.records[3].day = '2026-11-29';
        set(false);
      } else {
        window.leaveFocus = () => {
          document.hasFocus = () => false;
          window.dispatchEvent(new Event('blur'));
        };
        window.leaveFocus();
      }
    },leave);
    if (leave === 'focus') {
      await page.clock.runFor(1);
      await page.evaluate(() => {
        window.officeRefresh.records[3].day = '2026-11-29';
        delete document.hasFocus;
        window.dispatchEvent(new Event('focus'));
      });
    }
    await page.clock.runFor(100);
    expect(await page.evaluate(() => window.officeRefresh.reads.directory)).toBe(2);
    await expect(names).toHaveText(initial);
    await page.evaluate(() => window.officeRefresh.release('directory'));
    await expect(names).toHaveText(['Dorota Fikcyjna','Anna Fikcyjna','Beata Fikcyjna']);
    expect(await page.evaluate(() => [window.recentSkeletons,window.officeRefresh.reads.recents])).toEqual([0,0]);
  });
}

test('kafelek pokazuje dzień ostatniego zapisu w strefie urządzenia, a remis rozstrzyga nazwisko', async ({ page }) => {
  await openOfficeRefreshHarness(page,4,{directory:[
    // 23:30 UTC 29 listopada to już 30 listopada w Warszawie.
    {id:'late-patient',name:'Zofia Fikcyjna',saved:'2026-11-29T23:30:00.000Z'},
    {id:'same-time-b',name:'Bogna Fikcyjna',saved:'2026-11-29T08:00:00.000Z'},
    {id:'same-time-a',name:'Agata Fikcyjna',saved:'2026-11-29T08:00:00.000Z'},
    {id:'no-visit',name:'Iza Fikcyjna',saved:'2026-11-30T09:00:00.000Z',count:0},
  ]});
  const rows = page.locator('.vgs-recent-row');
  await expect(rows.locator('span')).toHaveText(['Zofia Fikcyjna','Agata Fikcyjna','Bogna Fikcyjna']);
  // P-PACJENCI-KAFEL: the card says the day relative to today; the title keeps the date.
  expect(await rows.locator('time').evaluateAll(times => times.map(time => [time.dateTime,time.textContent,time.title]))).toEqual([
    ['2026-11-30','dziś','Ostatni zapis: 30.11.2026'], ['2026-11-29','wczoraj','Ostatni zapis: 29.11.2026'],
    ['2026-11-29','wczoraj','Ostatni zapis: 29.11.2026'],
  ]);
  // Midnight refreshes the date of the office, not the tiles' save days.
  await page.clock.fastForward(13 * 60 * 60 * 1000);
  await expect(rows.locator('span')).toHaveText(['Zofia Fikcyjna','Agata Fikcyjna','Bogna Fikcyjna']);
  await expect(rows.locator('time').first()).toHaveAttribute('datetime','2026-11-30');
  await expect(rows.locator('time').first()).toHaveText('wczoraj');
});

for (const missingHook of ['onPatientDirectoryChanged','onPatientNoteChanged']) {
  test('Gabinet odczytuje aktualne nazwisko po powrocie ze starszym sejfem bez ' + missingHook, async ({ page }) => {
    await openOfficeRefreshHarness(page,1,{missingHook});
    const name = page.locator('.vgs-recent-row span');
    await expect(name).toHaveText('Anna Fikcyjna');
    await page.evaluate(async () => {
      await window.officeLanding.showView('launch');
      window.officeRefresh.records[0].name = 'Anna po korekcie';
      window.officeRefresh.records[0].day = '2026-11-17';
      await window.officeLanding.showView('office');
    });
    await expect(name).toHaveText('Anna po korekcie');
    await expect(page.locator('.vgs-recent-row time')).toHaveAttribute('datetime','2026-11-17');
  });
}

test('Gabinet w nowej ramce sprawdza cichą zmianę po otwarciu innego panelu ze starszym sejfem', async ({ page }) => {
  const start = await openOfficeRefreshHarness(page,2,{embedded:true});
  const names = start.locator('.vgs-recent-row span');
  await expect(names).toHaveText(['Anna Fikcyjna','Beata Fikcyjna']);
  await start.evaluate(() => window.officeLanding.showView('launch'));
  await page.evaluate(async () => {
    const sibling = document.createElement('iframe');
    sibling.className = 'app-pane'; sibling.hidden = true;
    sibling.srcdoc = '<main></main>';
    const loaded = new Promise(resolve => { sibling.onload = resolve; });
    document.body.append(sibling);
    await loaded;
    sibling.contentWindow.VildaVault = {};
  });
  await start.evaluate(async () => {
    window.officeRefresh.records[1].day = '2026-11-28';
    await window.officeLanding.showView('office');
  });
  await expect(names).toHaveText(['Beata Fikcyjna','Anna Fikcyjna']);
});

test('zapis zwykłej notatki odświeża przypomnienie, a sygnał zmiany profilu odświeża nazwisko', async ({ page }) => {
  await openOfficeRefreshHarness(page);
  const name = page.locator('.vgs-recent-row span');
  await expect(name).toHaveText('Anna Fikcyjna');
  const before = await page.evaluate(() => ({...window.officeRefresh.reads}));
  await page.evaluate(() => window.officeRefresh.saveReminder());
  await page.clock.runFor(100);
  await expect(page.locator('.vgs-reminders .vgs-related-body')).toContainText('Przypomnienie po zmianie');
  const after = await page.evaluate(() => window.officeRefresh.reads);
  expect(after.directory).toBe(before.directory);
  expect(after.recents).toBe(before.recents);
  await page.evaluate(() => {
    window.officeRefresh.records[0].name = 'Anna po korekcie';
    document.dispatchEvent(new CustomEvent('vilda:patient-profile-changed'));
  });
  await page.clock.runFor(100);
  await expect(name).toHaveText('Anna po korekcie');
});

test('kliknięcie podglądu po synchronizacji czeka na sprawdzenie usuniętej karty', async ({ page }) => {
  await openOfficeRefreshHarness(page,2);
  const rows = page.locator('button.vgs-recent-row');
  await expect(rows).toHaveCount(2);
  await page.evaluate(() => {
    const probe = window.officeRefresh;
    probe.hold('directory');
    probe.records.shift();
    document.dispatchEvent(new CustomEvent('vilda:sync-merged'));
  });
  await rows.filter({hasText:'Anna Fikcyjna'}).click();
  await page.clock.runFor(100);
  expect(await page.evaluate(() => window.officeRefresh.selected)).toEqual([]);
  await page.evaluate(() => window.officeRefresh.release('directory'));
  await page.clock.runFor(100);
  await expect(rows).toHaveCount(1);
  await rows.filter({hasText:'Beata Fikcyjna'}).click();
  expect(await page.evaluate(() => window.officeRefresh.selected)).toEqual(['second-patient']);
});

test('Gabinet po sygnale ponownego zliczenia odczytuje tylko przypomnienia', async ({ page }) => {
  await openOfficeRefreshHarness(page);
  const recent = page.locator('.vgs-recent');
  const schedule = page.locator('.vgs-schedule-body');
  const reminders = page.locator('.vgs-reminders .vgs-related-body');
  await expect(recent.locator('time')).toHaveText('14.11.2026');
  await expect(schedule).toContainText('Fikcyjna wizyta');
  await expect(reminders).toContainText('Fikcyjne przypomnienie');
  const reads = () => page.evaluate(() => window.officeRefresh.reads);
  expect(await reads()).toEqual({directory:1, appointments:1, reminders:1, plans:1, recents:0});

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
  expect(await reads()).toEqual({directory:1, appointments:1, reminders:2, plans:1, recents:0});
});

test('Gabinet zachowuje kafelek do końca odczytu kartoteki i usuwa go po blokadzie sejfu', async ({ page }) => {
  await openOfficeRefreshHarness(page);
  const recent = page.locator('.vgs-recent');
  const expectTile = async day => {
    await expect(recent.getByRole('button')).toBeVisible();
    await expect(recent.locator('time')).toHaveText(day);
    await expect(recent.locator('.vgs-skeleton')).toHaveCount(0);
  };
  const directoryReads = () => page.evaluate(() => window.officeRefresh.reads.directory);
  await expectTile('14.11.2026');

  await page.evaluate(() => {
    window.officeRefresh.hold('directory');
    document.dispatchEvent(new CustomEvent('vilda:sync-merged'));
  });
  await page.clock.runFor(100);
  expect(await directoryReads()).toBe(2);
  await expectTile('14.11.2026');
  await page.evaluate(() => window.officeRefresh.release('directory'));
  await page.clock.runFor(100);
  await expectTile('14.11.2026');

  const saveVisit = day => page.evaluate(value => {
    window.officeRefresh.hold('directory');
    window.officeRefresh.saveVisit(value);
  }, day);
  await saveVisit('2026-11-18');
  await page.clock.runFor(100);
  expect(await directoryReads()).toBe(3);
  await expectTile('14.11.2026');
  await page.evaluate(() => window.officeRefresh.release('directory'));
  await expectTile('18.11.2026');

  await saveVisit('2026-11-21');
  await page.clock.runFor(100);
  expect(await directoryReads()).toBe(4);
  await expectTile('18.11.2026');
  await page.evaluate(() => {
    window.officeRefresh.lock();
    window.officeRefresh.release('directory');
  });
  await page.clock.runFor(100);
  await expect(recent).toHaveCount(0);
  await expect(page.getByText('Anna Fikcyjna',{exact:true})).toHaveCount(0);
  await page.evaluate(() => {
    window.officeRefresh.hold('directory');
    window.officeRefresh.switchAccount();
    window.VildaHomeGabinetStart.mount(document.querySelector('main'),{initialView:'office'});
  });
  await expect(recent.locator('button')).toHaveCount(0);
  await page.evaluate(() => window.officeRefresh.release('directory'));
  await expect(recent.locator('button')).toHaveText(/Ewa Fikcyjna/);
  expect(await page.evaluate(() => window.officeRefresh.reads.recents)).toBe(0);
});

test('Gabinet zdejmuje pacjenta pominiętego przez aktualną kartotekę razem ze zmianą pozostałych kafelków', async ({ page }) => {
  await openOfficeRefreshHarness(page,2);
  const recent = page.locator('.vgs-recent');
  const omitted = recent.getByRole('button').filter({hasText:'Anna Fikcyjna'});
  const remaining = recent.getByRole('button').filter({hasText:'Beata Fikcyjna'});
  await expect(omitted).toBeVisible();
  await expect(remaining).toBeVisible();

  await page.evaluate(() => {
    window.officeRefresh.records.shift();
    window.officeRefresh.records[0].day = '2026-11-13';
    window.officeRefresh.hold('directory');
    document.dispatchEvent(new CustomEvent('vilda:sync-merged'));
  });
  await page.clock.runFor(100);
  // Until the directory arrives, the tiles stay as they were; a click waits for it.
  await expect(omitted).toBeVisible();
  await expect(remaining.locator('time')).toHaveText('12.11.2026');
  await page.evaluate(() => window.officeRefresh.release('directory'));
  await expect(omitted).toHaveCount(0);
  await expect(remaining.locator('time')).toHaveText('13.11.2026');
  await expect(recent.getByRole('button')).toHaveCount(1);
});

// P-PRZYPOMNIENIA-STAN (owner decision 2026-12-07): the calendar reader keeps
// the other patients' reminders and names, on the returned array, the patients
// whose record header it could not open. Today's visits keep their read error.
test('Gabinet pokazuje czytelne przypomnienia i zdanie o pacjencie, którego kartoteki nie udało się odczytać', async ({ page }) => {
  await openHarness(page);
  await page.evaluate(() => {
    window.__VILDA_HOME_WORKSPACE_PREVIEW__ = true;
    window.__VILDA_HOME_GABINET_PREVIEW__ = true;
    const civil = offset => { const date = new Date(); date.setDate(date.getDate() + offset);
      return [date.getFullYear(), String(date.getMonth() + 1).padStart(2,'0'), String(date.getDate()).padStart(2,'0')].join('-'); };
    const reported = (rows, ids) => Object.defineProperty(rows, 'unreadablePatientIds', {value:Object.freeze(ids)});
    const probe = window.unreadableProbe = {
      options:[], hidden:false, skipped:['fikcyjny-nieczytelny'], visitSkipped:[],
      reminders:['Fikcyjne pierwsze przypomnienie','Fikcyjne drugie przypomnienie','Fikcyjne trzecie przypomnienie'],
    };
    const privacy = new Set();
    window.VildaRemindersPrivacy = {isHidden:() => probe.hidden,
      subscribe(fn) { privacy.add(fn); return () => privacy.delete(fn); }};
    probe.hide = () => { probe.hidden = true; privacy.forEach(fn => fn(true)); };
    window.VildaVault = {
      isUnlocked:() => true,
      getCurrentUser:() => ({userId:'fictional-account'}),
      captureSyncOperationSession:() => 'test-session',
      assertSyncOperationSession() {},
      onLock() {},
      listPatients:async () => [{patientId:'fikcyjny-czytelny',header:{name:'Anna Fikcyjna',dobISO:'2000-01-11'}}],
      listCarePlans:async () => [],
      createCalendarReader(options) {
        probe.options.push(Object.keys(options).sort().join(',') + ':' + options.reportUnreadablePatients);
        return {
          dispose() {},
          listPatientNotesInRange:async () => reported([{patientId:'fikcyjny-czytelny', category:'followup',
            dueDateISO:civil(0), dueTime:'09:15', title:'Fikcyjna wizyta dzisiaj'}], probe.visitSkipped.slice()),
          listPatientNotesDueByDate:async () => reported(probe.reminders.length ? [{patientId:'fikcyjny-czytelny', patientName:'Anna Fikcyjna',
            notes:probe.reminders.map((title,index) => ({id:'fikcyjna-' + index, category:'reminder-task', title, dueDateISO:civil(-1 - index)}))}] : [],
          probe.skipped.slice()),
        };
      },
    };
    window.VildaAuthUI = {isBootReady:() => true};
    window.VildaProAccess = {hasAccess:() => true};
  });
  await page.addScriptTag({path:landingScript});
  await page.evaluate(() => {
    window.landing = window.VildaHomeGabinetStart.mount(document.querySelector('main'), {initialView:'office', onSelect() {}, onAll() {}});
  });
  const reminders = page.locator('.vgs-reminders .vgs-related-body'), schedule = page.locator('.vgs-schedule-body');
  const sentence = 'Nie udało się odczytać przypomnień 1 pacjenta.';
  await expect(reminders.locator('.vgs-rem-item')).toHaveCount(3);
  await expect(reminders.locator('[data-unreadable-patients]')).toHaveText(sentence);
  await expect(reminders.locator('[data-unreadable-patients]')).toHaveAttribute('data-unreadable-patients','1');
  // toHaveText collapses whitespace; the exact text pins the hard space between the number and the noun.
  expect(await reminders.locator('[data-unreadable-patients]').evaluate(node => node.textContent)).toBe('Nie udało się odczytać przypomnień 1\u00a0pacjenta.');
  await expect(reminders.locator('.vgs-retry')).toHaveCount(0);
  await expect(reminders).not.toContainText('Nie udało się wczytać przypomnień');
  // P-PRZYPOMNIENIA-KAFEL: the chips count only the readable reminders and replace the header count.
  await expect(page.locator('.vgs-reminders .vgs-rem-stat')).toHaveText(['3 po terminie']);
  await expect(page.locator('.vgs-reminders .vgs-count')).toBeHidden();
  expect(await reminders.evaluate(body => body.lastElementChild.dataset.unreadablePatients)).toBe('1');
  await expect(schedule).toContainText('Fikcyjna wizyta dzisiaj');
  expect(await page.evaluate(() => window.unreadableProbe.options)).toEqual(['isCurrent,reportUnreadablePatients:true']);

  // No readable reminder: the sentence replaces the empty-list text.
  await page.evaluate(async () => {
    Object.assign(window.unreadableProbe, {reminders:[], skipped:['fikcyjny-nieczytelny','fikcyjny-drugi']});
    await window.landing.refresh();
  });
  await expect(reminders).toHaveText('Nie udało się odczytać przypomnień 2 pacjentów.');
  expect(await reminders.locator('[data-unreadable-patients]').evaluate(node => node.textContent)).toBe('Nie udało się odczytać przypomnień 2\u00a0pacjentów.');
  await expect(reminders).not.toContainText('Brak przypomnień na dziś i zaległych.');
  await expect(page.locator('.vgs-reminders .vgs-count')).toBeHidden();
  await expect(page.locator('.vgs-reminders .vgs-rem-stat')).toHaveCount(0);

  // A skipped patient in today's range keeps the existing visit-read error.
  await page.evaluate(async () => {
    Object.assign(window.unreadableProbe, {reminders:['Fikcyjne pierwsze przypomnienie'], skipped:[], visitSkipped:['fikcyjny-nieczytelny']});
    await window.landing.refresh();
  });
  await expect(schedule).toContainText('Nie udało się wczytać dzisiejszych wizyt.');
  await expect(schedule).not.toContainText('Fikcyjna wizyta dzisiaj');
  await expect(schedule.locator('.vgs-retry')).toHaveCount(1);
  await expect(reminders).toContainText('Fikcyjne pierwsze przypomnienie');
  await expect(reminders.locator('[data-unreadable-patients]')).toHaveCount(0);

  // Hidden reminder content shows no sentence.
  await page.evaluate(async () => {
    Object.assign(window.unreadableProbe, {skipped:['fikcyjny-nieczytelny'], visitSkipped:[]});
    window.unreadableProbe.hide();
    await window.landing.refresh();
  });
  await expect(reminders).toHaveText('Treść jest ukryta.');
  await expect(page.locator('[data-unreadable-patients]')).toHaveCount(0);
});
