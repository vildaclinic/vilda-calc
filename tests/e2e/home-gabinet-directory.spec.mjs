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

async function openOfficeRefreshHarness(page, patientCount = 1, {missingHook, embedded = false, recentReader = false, directory} = {}) {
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
  await owner.evaluate(({count,missingHook,recentReader,directory}) => {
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
    function latestVisit(id,cutoff) {
      probe.recentReads.push(id);
      const record = records.find(row => row.id === id);
      const day = record.futureDay && record.futureDay <= cutoff ? record.futureDay : record.day;
      return read('recents',{day,registeredAt:day + 'T09:00:00.000Z'});
    }
    function directoryRow({id,name,count = 1}) {
      // An in-place clinical date correction can preserve both header witnesses.
      return {patientId:id, header:{name}, snapshotCount:count, lastSavedAtISO:'2026-11-25T09:00:00.000Z'};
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
      probe.rankings = [];
      probe.failBatchPatient = recentReader === 'short-batch' ? records[1].id : null;
      window.VildaVault.createRecentVisitReader = ({isCurrent}) => {
        const trace = {reads:[],finished:[],disposed:0};
        probe.rankings.push(trace);
        const reader = {
          getRecentVisit(id,cutoff,{directoryEntry}) {
            // A retry can reuse the directory without the optional verified header.
            const needsHeader = recentReader !== 'short-batch' || directoryEntry;
            if (!isCurrent() || (needsHeader && directoryEntry?.patientId !== id)) throw new Error('Nieaktualny odczyt kartoteki');
            trace.reads.push(id);
            return latestVisit(id,cutoff);
          },
          async finish(ids) {
            trace.finished.push([...ids]);
            await pending.get('indexWrite')?.promise;
            if (probe.failIndexWrite) throw new Error('QuotaExceededError');
          },
          dispose() { trace.disposed++; },
        };
        if (recentReader === 'short-batch') {
          trace.batches = [];
          reader.getRecentVisitBatch = async (requests,cutoff) => {
            trace.batches.push(requests.map(request => request.patientId));
            if (probe.declineBatch) return null;
            const {patientId,directoryEntry} = requests[0];
            if (!isCurrent() || directoryEntry?.patientId !== patientId) throw new Error('Nieaktualna partia');
            // Yield after the first row, as a slow native reader can do.
            return [patientId === probe.failBatchPatient ? {failed:true} : {latest:await latestVisit(patientId,cutoff)}];
          };
        }
        return reader;
      };
    }
    if (missingHook) delete window.VildaVault[missingHook];
  }, {count:patientCount,missingHook,recentReader,directory});
  await owner.addScriptTag({path:landingScript});
  await owner.evaluate(() => {
    window.officeLanding = window.VildaHomeGabinetStart.mount(document.querySelector('main'), {
      initialView:'office', onSelect:id => window.officeRefresh.selected.push(id),
    });
  });
  await page.clock.runFor(100);
  return owner;
}

test('Gabinet kontynuuje skrócone partie od właściwej karty i nie pokazuje rankingu przy błędzie pojedynczej karty', async ({page}) => {
  await openOfficeRefreshHarness(page,4,{recentReader:'short-batch'});
  const recent = page.locator('.vgs-recent');
  await expect(recent).toContainText('Nie udało się wczytać ostatnich wizyt.');
  await expect(recent.locator('.vgs-recent-row')).toHaveCount(0);
  const {ids,trace} = await page.evaluate(() => ({ids:window.officeRefresh.records.map(row => row.id),trace:window.officeRefresh.rankings[0]}));
  expect(trace).toEqual({reads:ids.slice(3),batches:[ids,ids.slice(1),ids.slice(2)],finished:[],disposed:1});
  await page.evaluate(() => { window.officeRefresh.failBatchPatient = null; });
  await recent.getByRole('button',{name:'Spróbuj ponownie'}).click();
  await expect(recent.locator('.vgs-recent-row span')).toHaveText(['Anna Fikcyjna','Beata Fikcyjna','Celina Fikcyjna']);
  expect(await page.evaluate(() => window.officeRefresh.rankings.at(-1).finished)).toEqual([ids]);
  await page.evaluate(async () => {
    window.officeRefresh.declineBatch = true;
    await window.officeLanding.refresh();
  });
  expect(await page.evaluate(() => window.officeRefresh.rankings.at(-1))).toEqual({reads:ids,batches:[ids],finished:[ids],disposed:1});
  await expect(recent.locator('.vgs-recent-row span')).toHaveText(['Anna Fikcyjna','Beata Fikcyjna','Celina Fikcyjna']);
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

test('Gabinet pokazuje trójkę przed zapisem indeksu i zachowuje ją po błędzie zapisu', async ({page}) => {
  await openOfficeRefreshHarness(page,4,{recentReader:true});
  const rows = page.locator('.vgs-recent-row span');
  await expect(rows).toHaveText(['Anna Fikcyjna','Beata Fikcyjna','Celina Fikcyjna']);
  const ids = await page.evaluate(() => window.officeRefresh.records.map(record => record.id));
  const rankings = () => page.evaluate(() => window.officeRefresh.rankings);
  expect(await rankings()).toEqual([{reads:ids,finished:[ids],disposed:1}]);
  await page.evaluate(async () => {
    await window.officeLanding.showView('launch');
    await window.officeLanding.showView('office');
  });
  expect(await rankings()).toHaveLength(1);
  await page.evaluate(() => {
    const probe = window.officeRefresh;
    probe.hold('indexWrite');
    probe.failIndexWrite = true;
    probe.saveVisit('2026-11-28',probe.records[3]);
  });
  await page.clock.runFor(100);
  const promoted = ['Dorota Fikcyjna','Anna Fikcyjna','Beata Fikcyjna'];
  await expect(rows).toHaveText(promoted);
  expect((await rankings())[1]).toEqual({reads:[ids[3]],finished:[ids],disposed:0});
  await page.evaluate(() => window.officeRefresh.release('indexWrite'));
  await expect.poll(async () => (await rankings())[1].disposed).toBe(1);
  await expect(rows).toHaveText(promoted);
  await expect(page.locator('.vgs-feedback')).toBeEmpty();
});

test('Gabinet zwalnia czytnik po przerwaniu rankingu i nie zatwierdza jego częściowego wyniku', async ({page}) => {
  await openOfficeRefreshHarness(page,4,{recentReader:true});
  await expect(page.locator('.vgs-recent-row span')).toHaveCount(3);
  await page.evaluate(() => {
    window.officeRefresh.hold('recents');
    window.pendingOfficeRead = window.officeLanding.refresh();
  });
  await expect.poll(() => page.evaluate(() => window.officeRefresh.rankings[1]?.reads.length || 0)).toBeGreaterThan(0);
  await page.evaluate(() => window.officeLanding.showView('launch'));
  const trace = () => page.evaluate(() => window.officeRefresh.rankings[1]);
  expect(await trace()).toMatchObject({finished:[],disposed:1});
  await page.evaluate(async () => {
    window.officeRefresh.release('recents');
    await window.pendingOfficeRead;
  });
  expect(await trace()).toMatchObject({finished:[],disposed:1});
});

test('Gabinet usuwa z indeksu kartę bez wizyt i przekazuje pustą listę po skasowaniu ostatnich pacjentów', async ({page}) => {
  await openOfficeRefreshHarness(page,2,{recentReader:true});
  const rows = page.locator('.vgs-recent-row span');
  await expect(rows).toHaveText(['Anna Fikcyjna','Beata Fikcyjna']);
  await page.evaluate(() => {
    const probe = window.officeRefresh, last = probe.records[1];
    last.count = 0;
    probe.saveVisit(last.day,last);
  });
  await page.clock.runFor(100);
  await expect(rows).toHaveText(['Anna Fikcyjna']);
  const rankings = () => page.evaluate(() => window.officeRefresh.rankings);
  expect((await rankings())[1]).toEqual({reads:[],finished:[['fictional-patient']],disposed:1});
  await page.evaluate(() => {
    const probe = window.officeRefresh;
    for (const record of [...probe.records]) probe.deletePatient(record);
  });
  await page.clock.runFor(100);
  await expect(page.locator('.vgs-recent-message')).toHaveText('Brak zapisanych wizyt.');
  expect((await rankings())[2]).toEqual({reads:[],finished:[[]],disposed:1});
});

test('powrót do Gabinetu odświeża terminarz bez ponownego odczytu kartoteki i układania pacjentów', async ({ page }) => {
  await openOfficeRefreshHarness(page,4);
  const rows = page.locator('.vgs-recent-row span');
  const initial = ['Anna Fikcyjna','Beata Fikcyjna','Celina Fikcyjna'];
  await expect(rows).toHaveText(initial);
  const returnToOffice = remount => page.evaluate(async recreate => {
    const probe = window.officeRefresh;
    if (recreate) {
      window.officeLanding.destroy();
      window.officeLanding = window.VildaHomeGabinetStart.mount(document.querySelector('main'),{initialView:'launch'});
    } else await window.officeLanding.showView('launch');
    probe.appointmentTitle = recreate ? 'Kontrola po ponownym otwarciu' : 'Nowy tytuł kontroli';
    const dates = new Set(probe.records.map(record => record.day));
    const compare = String.prototype.localeCompare;
    let visitComparisons = 0;
    String.prototype.localeCompare = function (other, ...args) {
      if (dates.has(String(this)) && dates.has(other)) visitComparisons++;
      return compare.call(this,other,...args);
    };
    const before = {...probe.reads};
    try { await window.officeLanding.showView('office'); }
    finally { String.prototype.localeCompare = compare; }
    return {visitComparisons,visitReads:probe.reads.recents - before.recents,
      directoryReads:probe.reads.directory - before.directory};
  },remount);
  for (const [remount,title] of [[false,'Nowy tytuł kontroli'],[true,'Kontrola po ponownym otwarciu']]) {
    expect(await returnToOffice(remount)).toEqual({visitComparisons:0,visitReads:0,directoryReads:0});
    await expect(rows).toHaveText(initial);
    await expect(page.locator('.vgs-schedule-body')).toContainText(title);
  }
});

test('zapis i usunięcie uaktualniają trójkę bez czytania wizyt pozostałych pacjentów', async ({ page }) => {
  await openOfficeRefreshHarness(page,4);
  const rows = page.locator('.vgs-recent-row span');
  const initial = ['Anna Fikcyjna','Beata Fikcyjna','Celina Fikcyjna'];
  await expect(rows).toHaveText(initial);
  await page.evaluate(() => {
    const probe = window.officeRefresh;
    probe.recentReads.length = 0;
    probe.saveVisit('2026-11-28',probe.records[3]);
  });
  await page.clock.runFor(100);
  await expect(rows).toHaveText(['Dorota Fikcyjna',...initial.slice(0,2)]);
  expect(await page.evaluate(() => window.officeRefresh.recentReads)).toEqual(['fourth-patient']);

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
  const names = page.locator('.vgs-recent-row span');
  const dates = page.locator('.vgs-recent-row time');
  await expect(names).toHaveText(['Anna Fikcyjna','Beata Fikcyjna','Celina Fikcyjna']);
  await page.evaluate(() => {
    for (const record of window.officeRefresh.records) record.day = '2026-11-26';
    document.dispatchEvent(new CustomEvent('vilda:sync-merged'));
  });
  await page.clock.runFor(100);
  await expect(dates).toHaveText(Array(3).fill('26.11.2026'));
  await page.evaluate(() => {
    const probe = window.officeRefresh;
    probe.renameFromNote(probe.records[3],'Ada Fikcyjna');
  });
  await page.clock.runFor(100);
  await expect(names).toHaveText(['Ada Fikcyjna','Anna Fikcyjna','Beata Fikcyjna']);
});

test('Gabinet po przywróceniu dokumentu z pamięci historii pokazuje korektę z czasu zawieszenia', async ({ page }) => {
  await openOfficeRefreshHarness(page,4);
  const names = page.locator('.vgs-recent-row span');
  await expect(names).toHaveText(['Anna Fikcyjna','Beata Fikcyjna','Celina Fikcyjna']);
  await page.evaluate(() => {
    window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));
    window.officeRefresh.records[3].day = '2026-11-29';
    window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
  });
  await page.clock.runFor(100);
  await expect(names).toHaveText(['Dorota Fikcyjna','Anna Fikcyjna','Beata Fikcyjna']);
});

test('Gabinet po północy uwzględnia wizytę, której data kliniczna właśnie nadeszła', async ({ page }) => {
  await openOfficeRefreshHarness(page,4);
  const names = page.locator('.vgs-recent-row span');
  await expect(names).toHaveText(['Anna Fikcyjna','Beata Fikcyjna','Celina Fikcyjna']);
  await page.evaluate(() => {
    const probe = window.officeRefresh;
    const next = probe.records[3];
    next.futureDay = '2026-12-01';
    probe.saveVisit(next.day,next);
  });
  await page.clock.runFor(100);
  await expect(names).toHaveText(['Anna Fikcyjna','Beata Fikcyjna','Celina Fikcyjna']);
  // 11:01 w Warszawie 30 listopada → 00:01 następnego dnia, bez zapisu po północy.
  await page.clock.fastForward(13 * 60 * 60 * 1000);
  await expect(names).toHaveText(['Dorota Fikcyjna','Anna Fikcyjna','Beata Fikcyjna']);
  await expect(page.locator('.vgs-recent-row time').first()).toHaveAttribute('datetime','2026-12-01');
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
  await page.evaluate(() => {
    window.officeRefresh.hold('directory');
    window.officeRefresh.switchAccount();
    window.VildaHomeGabinetStart.mount(document.querySelector('main'),{initialView:'office'});
  });
  await expect(recent.locator('button')).toHaveCount(0);
  await page.evaluate(() => window.officeRefresh.release('directory'));
  await expect(recent.locator('button')).toHaveText(/Ewa Fikcyjna/);
});

test('Gabinet usuwa pacjenta pominiętego przez aktualną kartotekę przed końcem odczytu wizyt', async ({ page }) => {
  await openOfficeRefreshHarness(page,2);
  const recent = page.locator('.vgs-recent');
  const omitted = recent.getByRole('button').filter({hasText:'Anna Fikcyjna'});
  const remaining = recent.getByRole('button').filter({hasText:'Beata Fikcyjna'});
  await expect(omitted).toBeVisible();
  await expect(remaining).toBeVisible();

  await page.evaluate(() => {
    window.officeRefresh.records.shift();
    window.officeRefresh.records[0].day = '2026-11-13';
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
  await expect(reminders.getByRole('button')).toHaveCount(2);
  await expect(reminders.locator('[data-unreadable-patients]')).toHaveText(sentence);
  await expect(reminders.locator('[data-unreadable-patients]')).toHaveAttribute('data-unreadable-patients','1');
  // toHaveText collapses whitespace; the exact text pins the hard space between the number and the noun.
  expect(await reminders.locator('[data-unreadable-patients]').evaluate(node => node.textContent)).toBe('Nie udało się odczytać przypomnień 1\u00a0pacjenta.');
  await expect(reminders.locator('.vgs-retry')).toHaveCount(0);
  await expect(reminders).not.toContainText('Nie udało się wczytać przypomnień');
  // The count names only the readable reminders; the preview shows two of them.
  await expect(page.locator('.vgs-reminders .vgs-count')).toHaveText('3');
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
