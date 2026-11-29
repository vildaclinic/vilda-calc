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

  function plan(app, frame, userId, create) {
    for (const owner of [app, frame]) {
      require(authReady(owner, userId), 'Zmienił się właściciel sejfu.');
      const access = owner.VildaProAccess;
      require(access, 'Brak weryfikatora dostępu w fikcyjnym sejfie.');
      access.__setTokenModeForTest(false);
      if (create) access.setPlan('pro', '2099-12-31T23:59:59.000Z');
      const saved = access.getSnapshot();
      require(saved?.plan === 'pro' && access.hasAccess(), 'Brak zapisanego planu fikcyjnego konta.');
      if (!create) owner.document.dispatchEvent(new owner.CustomEvent('vildaProAccessChanged', { detail: saved }));
    }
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
    if (!element || !element.isConnected || element.disabled || !element.getClientRects().length) return false;
    const style = element.ownerDocument.defaultView.getComputedStyle(element);
    return style.visibility !== 'hidden' && style.display !== 'none';
  }

  function button(root, matches) {
    return [...(root?.querySelectorAll('button,[role="button"]') || [])].find(el => visible(el) && matches(el.textContent.trim()));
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
    require(Array.isArray(ids) && ids.length === 2 && new Set(ids).size === 2, 'Brak dwóch pierwotnych identyfikatorów.');
    const userId = expectedOwner.get(app);
    const frame = await stable(app, userId);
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
    const frame = start(app);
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
      version, cacheNames, caches, shellApp, errors};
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
      return visible(candidate) && candidate;
    }, 180000);
    require(app.document === before && mode(app, !nowa), 'Dokument zmienił się przed akceptacją aktualizacji.');
    accept.click();
    await wait('nowy dokument z właściwymi przełącznikami i wersją ' + afterVersion, async () =>
      app.document !== before && mode(app, nowa) && await versionOf(app) === afterVersion, 180000);
    return stan(app);
  }

  window.pomiarKliniczny = {utworz, gotowy, odblokuj, czytaj, stan, modal};
})();
