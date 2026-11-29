(() => {
  'use strict';

  const expectedOwner = new WeakMap();
  const creationStarted = new WeakSet();
  const oldVersion = '1.1.598';
  const newVersion = '1.1.599';
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

  function require(condition, message) {
    if (!condition) throw new Error(message);
  }

  async function bounded(promise, ms, label) {
    let timer;
    try {
      return await Promise.race([promise, new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('Upłynął czas: ' + label)), ms);
      })]);
    } finally { clearTimeout(timer); }
  }

  async function wait(label, read, timeout = 90000) {
    const until = Date.now() + timeout;
    let error;
    while (Date.now() < until) {
      try {
        const found = await read();
        if (found) return found;
      } catch (cause) { error = cause; }
      await sleep(180);
    }
    throw new Error('Upłynął czas: ' + label + (error ? ' (' + error.message + ')' : ''));
  }

  function start(app) {
    return app.document.querySelector('iframe.app-pane[title="Start"]')?.contentWindow;
  }

  function appDocument(app) {
    return !app.closed && app === app.top && app.location.origin === location.origin
      && app.location.pathname === '/app.html' && app.document.readyState === 'complete';
  }

  function flags(owner) {
    return owner ? [owner.__VILDA_HOME_WORKSPACE_PREVIEW__ === true, owner.__VILDA_HOME_GABINET_PREVIEW__ === true] : null;
  }

  function mode(app, enabled) {
    const frame = start(app);
    return appDocument(app) && frame?.document.readyState === 'complete' && frame.VildaVault
      && [...flags(app), ...flags(frame)].every(value => value === enabled);
  }

  function uid(owner) {
    return owner?.VildaVault?.getCurrentUser()?.userId || null;
  }

  function authReady(owner, userId) {
    return owner?.document.readyState === 'complete' && owner.VildaVault?.isUnlocked()
      && uid(owner) === userId && owner.VildaAuthUI?.isBootReady()
      && !owner.document.documentElement.classList.contains('vilda-auth-locked');
  }

  function ready(app, userId) {
    if (!appDocument(app) || !authReady(app, userId)) return null;
    const frame = start(app);
    if (!authReady(frame, userId) || !frame.VildaPersistRuntime?.getSnapshot().initialized) return null;
    const initialized = ['app:main-session-restore-init', 'app:estimated-intake-init', 'app:intake-live-wiring']
      .every(name => frame.VildaInit?.isInitialized(name));
    const data = frame.VildaDataImportExport;
    return initialized && typeof frame.collectUserData === 'function' && typeof frame.applyLoadedData === 'function'
      && typeof frame.clearAllData === 'function' && !frame.__vildaPersistRestoring
      && !frame.__vildaLustroWpis && !frame.__vildaSuspendIntakeUserReset
      && data && !data.isMainSessionRestorePending() && !data.isMainSessionAutosavePaused()
      && frame.VildaPersistence && !frame.VildaPersistence.isAutosaveSuppressed()
      && frame.VildaDobAge && !frame.VildaDobAge.restorePending() ? frame : null;
  }

  async function stable(app, userId) {
    require(typeof userId === 'string' && userId, 'Brak oczekiwanego identyfikatora konta.');
    const frame = await wait('gotowość powłoki i Start dla konta ' + userId, () => ready(app, userId));
    await bounded(frame.VildaDataImportExport.whenInitialMainSessionRestoreSettled(), 60000, 'odtworzenie głównej sesji');
    return wait('zakończenie odtwarzania powłoki i Start', () => ready(app, userId));
  }

  function planFor(owner, userId, create) {
    require(authReady(owner, userId), 'Zmienił się właściciel sejfu.');
    const access = owner.VildaProAccess;
    require(access, 'Brak weryfikatora dostępu w fikcyjnym sejfie.');
    access.__setTokenModeForTest(false);
    if (create) access.setPlan('pro', '2099-12-31T23:59:59.000Z');
    const saved = access.getSnapshot();
    require(saved?.plan === 'pro' && access.hasAccess(), 'Brak zapisanego planu fikcyjnego konta.');
    if (!create) owner.document.dispatchEvent(new owner.CustomEvent('vildaProAccessChanged', { detail: saved }));
  }

  function plan(app, frame, userId, create) {
    for (const owner of [app, frame]) planFor(owner, userId, create);
  }

  async function gotowy(app, userId) {
    const frame = await stable(app, userId);
    plan(app, frame, userId, false);
    await stable(app, userId);
    expectedOwner.set(app, userId);
    return true;
  }

  async function utworz(app) {
    const fixture = window.kliniczneKroki;
    require(fixture?.label && fixture.password && fixture.input?.length === 2, 'Brak fikcyjnych danych próby.');
    require(!creationStarted.has(app), 'Tworzenie konta już rozpoczęto.');
    creationStarted.add(app);
    await wait('dokument PR 1 z dwoma wyłączonymi przełącznikami', () => mode(app, false));
    const storage = app.localStorage;
    storage.setItem('vilda-terms-accepted-v1', JSON.stringify({version: 1, acceptedAtISO: new Date().toISOString()}));
    storage.setItem('analyticsConsent', 'denied');
    storage.setItem('pwzNumber', '0000000');
    const vault = start(app).VildaVault;
    require((await vault.listUsers()).length === 0, 'Profil zawiera już konto.');
    const { userId } = await vault.createUser(fixture.password, { label: fixture.label, iterations: 10000 });
    await stable(app, userId);
    const document = app.document;
    app.location.reload();
    await wait('nowy dokument po utworzeniu fikcyjnego konta', () => app.document !== document && appDocument(app));
    const frame = await stable(app, userId);
    plan(app, frame, userId, true);
    await stable(app, userId);
    const ids = [];
    for (const payload of fixture.input) {
      require(authReady(frame, userId), 'Zmieniło się konto przy zapisie pacjentów.');
      const saved = await frame.VildaVault.savePatient(frame.JSON.parse(JSON.stringify(payload)), { dedup: false });
      require(saved?.patientId, 'Brak identyfikatora zapisanego pacjenta.');
      ids.push(saved.patientId);
    }
    require(new Set(ids).size === 2, 'Oba zapisy muszą dotyczyć odrębnych pacjentów.');
    expectedOwner.set(app, userId);
    return { userId, ids };
  }

  function visible(element) {
    if (!element || !element.isConnected || !element.getClientRects().length) return false;
    const box = element.getBoundingClientRect();
    const style = element.ownerDocument.defaultView.getComputedStyle(element);
    return box.width > 0 && box.height > 0 && style.visibility === 'visible' && style.display !== 'none';
  }

  function button(root, matches) {
    return [...(root?.querySelectorAll('button,[role="button"]') || [])].find(el =>
      visible(el) && !el.disabled && matches((el.getAttribute('aria-label') || el.innerText || el.textContent).trim()));
  }

  async function odblokuj(app, userId) {
    await wait('ekran logowania istniejącego konta', () => appDocument(app) && app.VildaVault && app.VildaAuthUI?.isBootReady());
    const fixture = window.kliniczneKroki;
    const account = (await app.VildaVault.listUsers()).find(item => item.userId === userId && item.label === fixture.label);
    require(account && !app.VildaVault.isUnlocked(), 'Oczekiwano istniejącego zablokowanego konta tej próby.');
    const root = () => app.document.getElementById('vilda-auth-ui-root');
    const accountButton = await wait('przycisk fikcyjnego konta', () => button(root(), text => text.includes(account.label)));
    accountButton.click();
    const field = await wait('widoczne pole hasła', () => [...(root()?.querySelectorAll('input[type="password"]') || [])].find(visible));
    field.focus();
    field.value = fixture.password;
    field.dispatchEvent(new app.Event('input', { bubbles: true }));
    field.dispatchEvent(new app.Event('change', { bubbles: true }));
    const submit = await wait('przycisk Zaloguj się', () => button(root(), text => text === 'Zaloguj się'));
    submit.click();
    return gotowy(app, userId);
  }

  async function czytaj(app, ids) {
    const userId = expectedOwner.get(app);
    const frame = await stable(app, userId);
    return readFrame(app, frame, userId, ids);
  }

  async function readFrame(app, frame, userId, ids) {
    require(Array.isArray(ids) && ids.length === 2 && new Set(ids).size === 2, 'Brak dwóch pierwotnych identyfikatorów.');
    require(authReady(app, userId) && authReady(frame, userId), 'Brak gotowości do odczytu obu kartotek.');
    const result = [];
    for (const patientId of ids) {
      const record = await frame.VildaVault.getPatient(patientId);
      require(record?.patientId === patientId && record.snapshots?.length, 'Brak kartoteki lub wizyty ' + patientId);
      const snapshots = record.snapshots.map(({snapshotId, payload}) => ({snapshotId, payload}));
      require(snapshots.every(item => item.snapshotId && item.payload), 'Niekompletny zapis wizyty.');
      result.push({patientId: record.patientId, snapshots});
    }
    require(authReady(frame, userId) && authReady(app, userId), 'Zmiana konta podczas odczytu.');
    return result;
  }

  function describe(element) {
    if (!element) return null;
    const box = element.getBoundingClientRect(), style = element.ownerDocument.defaultView.getComputedStyle(element);
    return { tag: element.tagName, id: element.id, text: (element.innerText || element.textContent || '').trim().slice(0, 100),
      ariaLabel: element.getAttribute('aria-label'), hidden: element.hidden, visible: visible(element),
      display: style.display, visibility: style.visibility, rect: [box.x, box.y, box.width, box.height] };
  }

  function launcherRoot(doc) {
    return doc.querySelector('#vhomeGabinetStart .vhome-gabinet-start')?.shadowRoot ?? null;
  }

  function entry(doc, name) {
    return launcherRoot(doc)?.querySelector('[data-entry="' + name + '"]') || null;
  }

  function screenOf(owner) {
    if (!owner) return null;
    const doc = owner.document, access = owner.VildaProAccess, saved = access?.getSnapshot();
    const selectors = ['#vhomeGabinetStart', '#vhomeGabinetHeader h1', '#vhomePatientOverview',
      '.vilda-patient-database', '#professionalConfirmBtn', '#height', '#clcrActivePanel',
      '#vilda-auth-ui-root', '[data-vilda-chrome-menu-btn]', 'aside.sidebar-v2 .sidebar-inner',
      '[data-vilda-chrome-drawer]', '.vug-backdrop'];
    return { url: owner.location.href, title: doc.title, ready: doc.readyState, flags: flags(owner),
      opened: owner.VildaVault?.isUnlocked() ?? null, bootReady: owner.VildaAuthUI?.isBootReady() ?? null,
      userId: uid(owner), patientId: owner.sessionStorage.getItem('vildaCurrentPatientId'),
      plan: access ? { plan: saved?.plan ?? null, validUntil: saved?.validUntil ?? null,
        activatedAt: saved?.activatedAt ?? null, userId: saved?.userId ?? null,
        tokenMode: access.__isTokenModeOn?.() ?? null, hasAccess: access.hasAccess() } : null,
      officeAvailable: owner.VildaHomeGabinet?.isAvailable() ?? null, rapid: owner.VildaHomeGabinet?.isRapidIntake() ?? null,
      viewport: [owner.innerWidth, owner.innerHeight], selectors: Object.fromEntries(selectors.map(s => [s, describe(doc.querySelector(s))])),
      launcher: {shadow: !!launcherRoot(doc),
        office: describe(entry(doc, 'office')), rapid: describe(entry(doc, 'rapid'))},
      panes: Array.from(doc.querySelectorAll('iframe.app-pane'), pane => ({title: pane.title, ...describe(pane)})),
      headings: [...doc.querySelectorAll('h1,h2')].filter(visible).slice(0, 8).map(describe),
      buttons: [...doc.querySelectorAll('button,[role="button"]')].filter(visible).slice(0, 16).map(describe) };
  }

  function screen(app) {
    function inspect(read) {
      try { return read(); } catch (error) { return {error: String(error)}; }
    }
    return { shell: inspect(() => screenOf(app)), start: inspect(() => screenOf(start(app))),
      activeTitle: inspect(() => [...app.document.querySelectorAll('iframe.app-pane')].find(visible)?.title ?? null) };
  }

  function workerInfo(worker) {
    return worker ? { state: worker.state, scriptURL: worker.scriptURL } : null;
  }

  async function versionOf(app) {
    const worker = app.navigator.serviceWorker?.controller;
    if (!worker) return null;
    return new Promise(resolve => {
      const channel = new app.MessageChannel();
      function done(version) { clearTimeout(timer); channel.port1.close(); resolve(version); }
      const timer = setTimeout(() => done(null), 1600);
      channel.port1.onmessage = ({data}) => done(data?.type === 'VILDA_WERSJA' ? data.wersja : null);
      try { worker.postMessage({type: 'VILDA_WERSJA'}, [channel.port2]); } catch { done(null); }
    });
  }

  async function stan(app) {
    let frame;
    try { frame = start(app); } catch (error) {
      return {url: null, topLevel: app === app.top, ready: null, frameReady: null, shell: null, frame: null,
        version: null, registration: null, controller: null, caches: {}, shellApp: {}, screen: screen(app),
        errors: {document: String(error)}};
    }
    const errors = {};
    async function read(name, fn) {
      try { return await bounded(fn(), 10000, name); } catch (error) { errors[name] = String(error); return null; }
    }
    const registration = await read('registration', () => app.navigator.serviceWorker.getRegistration(app.location.href));
    const version = await read('version', () => wait('odpowiedź VILDA_WERSJA', () => versionOf(app), 6500));
    const caches = {}, shellApp = {};
    const cacheNames = await read('cacheNames', () => app.caches.keys());
    for (const name of cacheNames ?? []) {
      if (!name.startsWith('pwa-kalorii-')) continue;
      const cache = await read(name, () => app.caches.open(name));
      if (!cache) continue;
      caches[name] = await read('count ' + name, async () => (await cache.keys()).length);
      if (!name.startsWith('pwa-kalorii-shell-v')) continue;
      shellApp[name] = await read('app.html ' + name, async () => {
        const hit = await cache.match(new URL('/app.html', app.location.href).href);
        if (!hit) return null;
        const bytes = await app.crypto.subtle.digest('SHA-256', await hit.arrayBuffer());
        const sha256 = Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2, '0')).join('');
        return {status: hit.status, sha256};
      });
    }
    return {url: app.location.href, topLevel: app === app.top, ready: app.document.readyState,
      frameURL: frame?.location.href ?? null, frameReady: frame?.document.readyState ?? null,
      userId: uid(app), frameUserId: uid(frame), navType: app.performance.getEntriesByType('navigation')[0]?.type ?? null,
      shell: flags(app), frame: flags(frame), registration: registration ? {scope: registration.scope,
        active: workerInfo(registration.active), waiting: workerInfo(registration.waiting),
        installing: workerInfo(registration.installing)} : null, controller: workerInfo(app.navigator.serviceWorker?.controller),
      version, cacheNames, caches, shellApp, screen: screen(app), errors};
  }

  async function modal(app, nowa) {
    require(typeof nowa === 'boolean', 'Podaj docelowy stan obu przełączników.');
    const beforeVersion = nowa ? oldVersion : newVersion;
    const afterVersion = nowa ? newVersion : oldVersion;
    const before = app.document;
    await wait('przełączniki i wersja źródłowa ' + beforeVersion, async () =>
      mode(app, !nowa) && await versionOf(app) === beforeVersion);
    const registration = await app.navigator.serviceWorker.getRegistration(app.location.href);
    require(registration?.active?.scriptURL === new URL('/service-worker-kalorii.js', app.location.href).href,
      'Niewłaściwa aktywna rejestracja aplikacji.');
    await bounded(registration.update(), 90000, 'sprawdzanie aktualizacji aplikacji');
    const accept = await wait('widoczny baner aktualizacji', () => {
      const candidate = app.document.querySelector('#sw-update-banner #sw-refresh');
      return visible(candidate) && !candidate.disabled && candidate;
    }, 180000);
    require(app.document === before && mode(app, !nowa), 'Dokument zmienił się przed akceptacją aktualizacji.');
    accept.click();
    await wait('nowy dokument z właściwymi przełącznikami i wersją ' + afterVersion, async () =>
      app.document !== before && mode(app, nowa) && await versionOf(app) === afterVersion, 180000);
    return stan(app);
  }

  function shown(root, selector) {
    return [...root.querySelectorAll(selector)].find(visible);
  }

  function activePane(app, title) {
    const pane = [...app.document.querySelectorAll('iframe.app-pane')].find(el => visible(el) && (!title || el.title === title));
    return pane?.contentWindow?.document.readyState === 'complete' ? pane.contentWindow : null;
  }

  async function menu(app) {
    const doc = app.document;
    const desktop = shown(doc, 'aside.sidebar-v2 .sidebar-inner');
    if (desktop) return desktop;
    if (!shown(doc, '[data-vilda-chrome-drawer]')) {
      const open = await wait('przycisk menu w powłoce', () => shown(doc, '[data-vilda-chrome-menu-btn]'));
      open.click();
    }
    return wait('otwarte menu telefonu', () => shown(doc, '[data-vilda-chrome-drawer] .chrome-drawer-body'));
  }

  async function selectTool(app, href, title) {
    const nav = await menu(app);
    const link = () => [...nav.querySelectorAll('a[href]')].find(el => el.getAttribute('href') === href && visible(el));
    if (!link()) {
      const toggle = await wait('lista kalkulatorów w menu', () => shown(nav, '.chrome-menu-calculators-toggle'));
      toggle.click();
    }
    (await wait('odnośnik ' + title, link)).click();
    const owner = await wait('widoczna ramka ' + title, () => activePane(app, title));
    await wait('rzeczywisty dokument PR 2 w ' + title, () => flags(owner).every(Boolean)
      && owner.document.querySelectorAll('script[data-vilda-home-worker]').length === 1
      && authReady(owner, expectedOwner.get(app)));
    return owner;
  }

  async function openOverview(app, patientId) {
    const nav = await menu(app);
    (await wait('Baza pacjentów w menu', () => button(nav, name => name === 'Baza pacjentów'))).click();
    const rowButton = await wait('odtworzona baza i wiersz z pierwotnym ID', () => {
      const frame = activePane(app);
      if (!frame?.VildaSaveStatusIndicator?.getCurrentDecision().ready || frame.VildaDataImportExport?.isMainSessionRestorePending()
        || frame.VildaDobAge?.restorePending() || frame.__vildaPersistRestoring) return null;
      const directory = shown(frame.document, '.vilda-patient-database');
      const row = [...(directory?.querySelectorAll('.pt-row[data-patient-id]') || [])].find(el => el.dataset.patientId === patientId);
      return row && shown(row, '.pt-row-open');
    });
    rowButton.click();
    let handledGuard;
    return wait('Przegląd pierwszego pacjenta z jego prawdziwym ID', () => {
      const frame = activePane(app, 'Start');
      if (!frame) return null;
      const guard = shown(frame.document, '.vug-backdrop');
      if (guard) {
        if (guard !== handledGuard) {
          const title = guard.getAttribute('aria-label') || guard.innerText || '';
          if (!/Zapisać (wpisane dane|zmiany) przed wczytaniem/.test(title)) return null;
          const discard = button(guard, name => /^Odrzuć ((wpisane dane|dane|zmiany) i wczytaj|dane i obliczenie, wczytaj)/.test(name));
          if (discard) { handledGuard = guard; discard.click(); }
        }
        return null;
      }
      return frame.sessionStorage.getItem('vildaCurrentPatientId') === patientId
        && !shown(frame.document, '.vilda-patient-database')
        && shown(frame.document, '#vhomeGabinetHeader h1') && shown(frame.document, '#vhomePatientOverview > .vilda-auth-card')
        && !frame.VildaDataImportExport.getPatientLoadPresentation() && frame.VildaSaveStatusIndicator.getCurrentDecision().ready
        && !frame.VildaDataImportExport.isMainSessionRestorePending() && !frame.__vildaPersistRestoring ? frame : null;
    });
  }

  async function fingerprints(records) {
    const result = [];
    for (const record of records) {
      const bytes = new TextEncoder().encode(JSON.stringify(record));
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      result.push({patientId: record.patientId, snapshotIds: record.snapshots.map(s => s.snapshotId),
        sha256: Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, '0')).join('')});
    }
    return result;
  }

  async function ekrany(app, ids) {
    const userId = expectedOwner.get(app), steps = [];
    let stage = 'Start', baseline;
    async function check(frame, element) {
      const records = await readFrame(app, frame, userId, ids);
      const cards = await fingerprints(records);
      require(!baseline || JSON.stringify(cards) === JSON.stringify(baseline), 'Zmiana kartotek lub migawek w ekranie ' + stage);
      baseline ??= cards;
      steps.push({stage, url: frame.location.href, selectedId: frame.sessionStorage.getItem('vildaCurrentPatientId'),
        userId: uid(frame), flags: flags(frame), element: describe(element), cards});
    }
    try {
      const home = await wait('aktywny Start z PR 2', () => activePane(app, 'Start') && mode(app, true) && start(app));
      const office = await wait('widoczny kafel Gabinet na stronie Start', () => {
        const tile = entry(home.document, 'office');
        return visible(tile) && tile;
      }, 30000);
      await check(home, office);
      stage = 'Karta pacjenta';
      const overview = await openOverview(app, ids[0]);
      const h1 = await wait('pełny widoczny nagłówek karty Antoniego', () => {
        const heading = shown(overview.document, '#vhomeGabinetHeader h1');
        const text = heading?.innerText || '';
        return /Antoni/.test(text) && /Fikcyjny/.test(text) && heading;
      });
      await check(overview, h1);
      steps.at(-1).heading = h1.innerText.trim();
      stage = 'DocPro';
      const docpro = await selectTool(app, 'docpro.html', 'DocPro');
      planFor(docpro, userId, false);
      const decision = await wait('potwierdzenie zawodowe albo widoczny wzrost w DocPro', () =>
        shown(docpro.document, '#professionalConfirmBtn') || shown(docpro.document, '#height'));
      if (decision.id === 'professionalConfirmBtn') decision.click();
      const height = await wait('widoczne pole wzrostu w DocPro', () => shown(docpro.document, '#height'));
      await check(docpro, height);
      stage = 'Klirens';
      const renal = await selectTool(app, 'kalkulator-klirens.html', 'Kalkulator klirensu');
      const panel = await wait('widoczny panel klirensu', () => shown(renal.document, '#clcrActivePanel'));
      await check(renal, panel);
      stage = 'Powrót do Start';
      const returned = await selectTool(app, 'index.html', 'Start');
      require(returned === start(app), 'Powłoka nie wróciła do ramki Start.');
      await check(returned, app.document.querySelector('iframe.app-pane[title="Start"]'));
      return {userId, steps};
    } catch (error) {
      throw new Error(stage + ': ' + error.message + '; dowód ekranu: ' + JSON.stringify({ids, steps, screen: screen(app)}));
    }
  }

  window.pomiarKliniczny = {utworz, gotowy, odblokuj, czytaj, stan, modal, ekrany};
})();
