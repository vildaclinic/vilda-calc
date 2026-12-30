import { exposeFictionalPlan, registerFictionalPlan } from './fictional-pro-fixture.mjs';
import { expect, test } from './test-czas.mjs';
import { visibleChromeMenu } from './chrome-menu-fixture.mjs';
import { fixturePreferences, loadPatient as loadPatientBase, readyForPatient, shellFrame, useSavedFixturePlan } from './centile-live-fixture.mjs';

const PASSWORD = 'Fikcyjny#ClearCurrent2026!aA';
export const CLEAR_DIALOG = /^Zapisać (wpisane dane|zmiany) przed wyczyszczeniem\?$/u;

export const CLOSE_PATIENT = 'Zamknij kartę pacjenta';
export const CLOSE_DIALOG = 'Zamknąć kartę pacjenta?';
export const CLEAR_CALCULATION = 'Wyczyść obliczenie';

export async function clearFromMenu(page, name) {
  const menu = await visibleChromeMenu(page);
  const action = menu.getByRole('button', { name: 'Wyczyść', exact: true });
  const expectedScope = name === CLOSE_PATIENT ? 'patient' : name === CLEAR_CALCULATION ? 'calculation' : null;
  if (expectedScope) await expect(action).toHaveAttribute('data-clear-mode', expectedScope);
  await expect(action).toBeEnabled();
  await action.click();
}

// A still-open older application version can post both legacy signals. Confirm
// actual delivery to the second tab before checking its unaffected form.
export async function sendLegacyClear(sender, receiver, tabId) {
  await receiver.evaluate(() => {
    window.__legacyClearDelivered = false;
    const channel = new BroadcastChannel('vilda-shell-clear');
    channel.onmessage = event => {
      if (event.data?.sender !== 'fictional-previous-shell') return;
      window.__legacyClearDelivered = true;
      channel.close();
    };
  });
  await sender.evaluate(id => {
    const message = { type: 'clear-all', sender: 'fictional-previous-shell', tabId: id, ts: Date.now() };
    const channel = new BroadcastChannel('vilda-shell-clear');
    channel.postMessage(message);
    channel.close();
    localStorage.setItem('vilda-shell-clear-ping-v1', JSON.stringify(message));
  }, tabId);
  await receiver.waitForFunction(() => window.__legacyClearDelivered);
}

// Only these existing debounce callbacks are delayed. In particular, the clock,
// animation frames, shared-persistence250/120ms, and all other timers keep running.
function installDebounceObserver() {
  const originalSet = window.setTimeout.bind(window);
  const originalClear = window.clearTimeout.bind(window);
  const entries = new Map(), journal = [];
  // Observed, never delayed: every other save-status timer (shared-reference
  // reconcile 200 ms, publication 150 ms, pause re-check). Each one publishes the
  // live decision, so one left over from startup would end the stale window early.
  const statusTimers = new Set();
  let armed = false;
  window.__clearInputActivity = [];
  window.__clearTrustedClicks = [];
  for (const type of ['input', 'change']) document.addEventListener(type, event => {
    if (!event.target?.id) return;
    const row = { type, field: event.target.id, value: event.target.value, trusted: event.isTrusted,
      before: window.VildaPubertyAssessmentState?.getActivityRevision?.() };
    window.__clearInputActivity.push(row);
    queueMicrotask(() => { row.after = window.VildaPubertyAssessmentState?.getActivityRevision?.(); });
  }, true);
  function observeClearClick(event) {
    const button = event.target?.closest?.('#clearAllDataBtn,#clearBtn');
    if (button) window.__clearTrustedClicks.push({ id: button.id, trusted: event.isTrusted });
  }
  window.addEventListener('click', observeClearClick, true);
  // Shell only: count each pane's load. The capture listener runs in the same
  // dispatch as vilda_shell.js's own load handler (Pt → Ss_refresh + next preload).
  document.addEventListener('load', event => {
    if (event.target?.matches?.('iframe.app-pane')) event.target.__clearPaneLoads = (event.target.__clearPaneLoads || 0) + 1;
  }, true);
  function source(delay, stack) {
    if (delay === 300 && /\/vilda_data_import_export\.js(?:\?|:)/.test(stack)) return 'main300';
    if (delay === 300 && /\/vilda_puberty_assessment_state\.js(?:\?|:)/.test(stack)) return 'puberty300';
    if (delay === 400 && /\/vilda_save_status_indicator\.js(?:\?|:)/.test(stack)) return 'status400';
    return null;
  }
  window.setTimeout = function (callback, delay, ...args) {
    const stack = new Error().stack || '';
    const owner = typeof callback === 'function' && source(Number(delay), stack);
    if (!owner && typeof callback === 'function' && /\/vilda_save_status_indicator\.js(?:\?|:)/.test(stack)) {
      const id = originalSet(function () { statusTimers.delete(id); return callback.apply(window, arguments); }, delay, ...args);
      statusTimers.add(id);
      return id;
    }
    if (!owner) return originalSet(callback, delay, ...args);
    const entry = { owner, delay: Number(delay), callback, args, armed, held: false, cancelled: false, executed: false };
    const id = originalSet(function () {
      if (entry.cancelled) return;
      if (armed && entry.armed) { entry.held = true; return; }
      entries.delete(id); entry.executed = true;
      return callback.apply(window, args);
    }, delay);
    entries.set(id, entry); journal.push(entry);
    return id;
  };
  window.clearTimeout = function (id) {
    statusTimers.delete(id);
    const entry = entries.get(id);
    if (entry) { entry.cancelled = true; entries.delete(id); }
    return originalClear(id);
  };
  window.__clearDebounceProbe = {
    arm() {
      // Shell document replacement may reset early event listeners. Reattach to
      // the live window; its capture precedes the guard's document capture.
      window.removeEventListener('click', observeClearClick, true);
      window.addEventListener('click', observeClearClick, true);
      armed = true; journal.length = 0;
    },
    pending() { return [...entries.values()].filter(entry => !entry.cancelled).length; },
    // Nothing left that could publish a save status before the armed edit: no
    // probed debounce, no other status timer, and the startup intake-restore
    // calculation finished (its readiness event schedules the 200 ms reconcile
    // synchronously, so the timer is already counted once this turns false).
    quiet() {
      const intake = typeof window.vildaGetIntakeRestoreReadiness === 'function' ? window.vildaGetIntakeRestoreReadiness() : null;
      return this.pending() === 0 && statusTimers.size === 0 && !intake?.pending;
    },
    snapshot() { return journal.map(({ owner, delay, armed, held, cancelled, executed }) => ({ owner, delay, armed, held, cancelled, executed })); },
    release() {
      armed = false;
      for (const [id, entry] of entries) {
        if (!entry.held || entry.cancelled || entry.released) continue;
        // Stay in `entries` until the catch-up callback has really run, so
        // pending() === 0 means "executed or cancelled". Under page.clock the
        // 0 ms catch-up is a fake timer that can run tens of ms after this
        // returns; removing the entry here let callers read executed: false.
        entry.released = true;
        originalSet(() => {
          if (entry.cancelled) return;
          entries.delete(id);
          entry.executed = true; entry.callback.apply(window, entry.args);
        }, 0);
      }
    },
  };
}

export async function openFictionalClearAccount(page, context, { path = '/index.html', width = 1440, shell = false, pro = true } = {}) {
  const network = [];
  // Konto bez PRO dostaje od fikcyjnego serwera wiążące „free”. Konto PRO ma plan z fikcyjnego dostawcy
  // (fixturePreferences/readyForPatient); wiążące „free” cofało go w trakcie testu (fetchPlan → clearToken),
  // a Start w spoczynku przeładowywał wtedy stronę (vilda_home_workspace.js) — zależnie od chwili odpowiedzi.
  // Dla PRO serwer jest więc chwilowo niedostępny (503): plan zostaje nieustalony, nic nie jest cofane.
  await context.route(/https?:\/\/(?:[^/]+\.workers\.dev|sync\.vildasync\.com)(?:\/|$)/, route => {
    const request = route.request(), url = new URL(request.url());
    const endpoint = url.pathname.replace(/^\/v1\/slots\/[^/]+\/?/, '');
    const entitlement = endpoint === 'entitlement';
    const status = request.method() === 'OPTIONS' ? 204 : entitlement ? (pro ? 503 : 200) : 404;
    network.push({ method: request.method(), endpoint: '/fictional/' + endpoint, status });
    return route.fulfill({ status, headers: { 'access-control-allow-origin': '*',
      'access-control-allow-headers': '*', 'content-type': 'application/json' },
    ...(status === 204 ? {} : { body: JSON.stringify(entitlement && !pro ? { plan: 'free' } : {}) }) });
  });
  await context.routeWebSocket(/wss?:\/\/(?:[^/]+\.workers\.dev|sync\.vildasync\.com)(?:\/|$)/, socket => {
    network.push({ websocket: 'intercepted-and-closed' }); socket.close();
  });
  await page.setViewportSize({ width, height: 1000 });
  await registerFictionalPlan(context);
  await page.addInitScript(installDebounceObserver);
  // The existing fictional-account preferences supply consent and DocPro access.
  // No restore/pause/dirty flags or patient/profile data are assigned by this test.
  await fixturePreferences(page, {pro});
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(password => window.VildaVault.createUser(password, {
    label: 'Fikcyjny test decyzji Wyczyść', iterations: 10000,
  }), PASSWORD);
  await page.reload({ waitUntil: 'load' });
  await readyForPatient(page);
  let owner = page;
  if (shell) {
    await page.goto(path === '/docpro.html' ? '/app.html#/docpro' : '/app.html#/start', { waitUntil: 'load' });
    owner = await shellFrame(page, path === '/docpro.html' ? 'DocPro' : 'Start');
    // Ramki powłoki nie dostają fikcyjnego planu z fixturePreferences. Od #1362 szkic sesji
    // czeka na ustalenie planu (VildaGrowthMode), więc konto PRO potwierdza go w każdej ramce.
    if (pro) await useSavedFixturePlan(owner);
    if (path === '/index.html') await readyForPatient(owner);
    await readyClearPage(owner);
  } else if (path !== '/index.html') { await page.goto(path, { waitUntil: 'load' }); await readyClearPage(page); }
  if (path === '/docpro.html') await prepareDocProUserFlow(owner);
  // Finish the owning producer and any already-created clinical sibling before
  // the first edit. Their startup callbacks can write the same shared session.
  await readyClearPage(owner);
  if (shell) {
    await waitForShellPanePreload(page);
    const panes = page.locator('iframe.app-pane[title="Start"],iframe.app-pane[title="DocPro"],iframe.app-pane[title="Kalkulator klirensu"]');
    for (const pane of await panes.elementHandles()) {
      const sibling = await pane.contentFrame();
      if (!sibling || sibling === owner) continue;
      if (pro) await useSavedFixturePlan(sibling);
      await readyClearPage(sibling);
    }
  }
  await expect.poll(() => owner.evaluate(() => window.VildaSaveStatusIndicator.getState())).toBe('hidden');
  await owner.waitForFunction(() => window.__clearDebounceProbe.pending() === 0);
  return { network, owner, async enableFictionalPro() {
    // Keep subsequent entitlement responses consistent with the new plan,
    // including the navigation from standalone DocPro back to the office.
    pro = true;
    await fixturePreferences(page, { pro });
  } };
}

// The shell keeps preloading background panes: after each pane's load it takes
// the next slot with requestIdleCallback (a fake timer under page.clock), and
// every pane load reconciles the active owner's save status from the shared
// reference (vilda_shell.js Pt → Ss_refresh → reconcileFromSharedReference).
// A pane finishing after the armed edit published the live decision and ended
// the stale-status window, so let the preloader run out before the edit.
async function waitForShellPanePreload(page) {
  for (let settled = null; ;) {
    // One snapshot: every pane has loaded, and how many there are.
    const loaded = await page.waitForFunction(() => {
      const panes = [...document.querySelectorAll('iframe.app-pane')];
      return panes.every(pane => pane.__clearPaneLoads > 0 && pane.contentDocument?.readyState === 'complete')
        && panes.length;
    });
    const count = await loaded.jsonValue();
    await loaded.dispose();
    if (count === settled) return;
    settled = count;
    // Our idle callbacks are queued after the shell's slot, so it runs first.
    await page.evaluate(() => new Promise(resolve => { requestIdleCallback(() => { requestIdleCallback(resolve); }); }));
  }
}

async function loadPatient(frame, patientId, choice = 'new', options = {}) {
  // Arm before the click: the restore event is synchronous, whereas a cached
  // "saved" label can still belong to the initial, incomplete load state.
  // In the shell the directory and the native load choice belong to Start.
  // DocPro subsequently restores the selected owner into its own document.
  const source = await frame.evaluate(() => window.frameElement?.title === 'DocPro' &&
    window.parent.VildaShell?.hasHomePatientNavigation()) ? await shellFrame(frame.page(), 'Start') : frame;
  const witness = await source.evaluateHandle(({ patientId, choice }) => {
    const initialSequence = window.VildaDataImportExport.getApplyLoadedDataSequence();
    if (!Number.isSafeInteger(initialSequence)) throw Error('Missing initial patient-load sequence');
    const type = choice === 'new' ? 'vilda:load-choice-applied' : 'vilda:state-restored';
    const completed = new Set();
    const listener = event => {
      const detail = event.detail || {};
      const currentPatient = sessionStorage.getItem('vildaCurrentPatientId');
      const sequence = window.VildaDataImportExport.getApplyLoadedDataSequence();
      if (currentPatient !== patientId || !Number.isSafeInteger(sequence) || sequence <= initialSequence) return;
      if (choice === 'new') {
        if (detail.choice !== 'new' || detail.patientId !== patientId || detail.applySequence !== sequence) return;
      } else {
        if (detail.source !== 'restoreLoadedState') return;
        if (detail.patientId !== undefined && detail.patientId !== patientId) return;
        if (detail.applySequence !== undefined && detail.applySequence !== sequence) return;
      }
      completed.add(sequence);
    };
    document.addEventListener(type, listener);
    return { completed, dispose: () => document.removeEventListener(type, listener) };
  }, { patientId, choice });
  try {
    await loadPatientBase(frame, patientId, choice, options);
    // Overview loads the patient first. Editing a history item can apply a
    // second snapshot for the same identity. The final sequence needs its own
    // real completion event and a settled saved reference.
    await expect.poll(() => witness.evaluate(value => {
      const decision = window.VildaSaveStatusIndicator.getCurrentDecision();
      const finalSequence = window.VildaDataImportExport.getApplyLoadedDataSequence();
      return { patientId: sessionStorage.getItem('vildaCurrentPatientId'),
        observed: value.completed.has(finalSequence), ready: decision.ready, state: decision.state };
    })).toEqual({ patientId, observed: true, ready: true, state: 'saved' });
  } finally {
    // Playwright destroys the browser on timeout. Preserve the primary assertion
    // when the owning document has already gone away.
    await witness.evaluate(value => value.dispose()).catch(() => {});
    await witness.dispose().catch(() => {});
  }
}

export async function readyClearPage(page) {
  await page.waitForFunction(() => Boolean(window.VildaDataImportExport));
  const initial = await page.evaluate(() => {
    const api = window.VildaDataImportExport;
    // The immutable RED runtime predates this public observer; retain its
    // existing live-flag checks without inventing a successful settlement.
    return typeof api.whenInitialMainSessionRestoreSettled === 'function'
      ? api.whenInitialMainSessionRestoreSettled() : null;
  });
  if (initial) expect(initial.ready, 'initial main-session restore has completed successfully').toBe(true);
  await page.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady()
    && !document.documentElement.classList.contains('vilda-auth-locked')
    && window.VildaSaveStatusIndicator && window.VildaDataImportExport
    && !window.__vildaPersistRestoring && !window.__vildaLustroWpis
    && !window.VildaDataImportExport.isMainSessionRestorePending()
    && !window.VildaDataImportExport.isMainSessionAutosavePaused()
    && !window.VildaPersistence.isAutosaveSuppressed()
    && !window.VildaDobAge?.restorePending?.());
}

export async function prepareDocProUserFlow(owner) {
  await owner.evaluate(exposeFictionalPlan);
  // Fikcyjny plan dostaje dokument DocPro jeszcze przed czekaniem na odtworzenie sesji.
  // Od #1362 (P-PRO-HISTORY) szkic odtwarza się dopiero po ustaleniu planu
  // (VildaGrowthMode), a ramka powłoki nie dostaje planu z fixturePreferences.
  await owner.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady()
    && Boolean(window.VildaProAccess));
  await owner.evaluate(() => {
    window.useFictionalPlan(window.VildaProAccess);
    window.VildaProAccess.setPlan('pro', '2099-12-31T23:59:59.000Z');
  });
  // Potem własne odtworzenie dokumentu i potwierdzenie prawdziwej nakładki modułu lekarskiego.
  await readyClearPage(owner);
  await owner.waitForFunction(() => window.VildaInit?.isInitialized('app:professional-module')
    && window.VildaDocproStatePersistence?.isReady()
    && !window.VildaDocproStatePersistence.isRestoring());
  const confirmation = owner.locator('#professionalConfirmBtn');
  if (await confirmation.isVisible()) await confirmation.click();
  await expect(owner.locator('#professionalOverlay')).toBeHidden();
  await readyClearPage(owner);
}

export async function openPuberty(page, sex = 'M', optional = false) {
  if (await page.locator('#sex').inputValue() !== sex) await page.locator('#sex').selectOption(sex);
  if (await page.locator('#tannerToggleBtn').getAttribute('aria-expanded') !== 'true') await page.locator('#tannerToggleBtn').click();
  if (optional && !await page.locator('#pubertyOptionalDetails').evaluate(el => el.open)) {
    await page.locator('#pubertyOptionalDetails > summary').click();
  }
  // The callers arm the probe next and prove a stale cached status. Under load the
  // startup intake-restore calculation (app.js) can still be running here; when it
  // finishes, the indicator's 200 ms shared reconcile publishes the live decision
  // right after the armed edit, bypassing the held status400 debounce.
  await page.waitForFunction(() => window.__clearDebounceProbe.quiet());
}

export const stage = (page, axis, value) => page.locator(`.vpa-segments [data-puberty-axis="${axis}"][data-puberty-stage="${value}"]`);

export async function patientState(page) {
  return page.evaluate(() => {
    const persistence = window.VildaPersistence;
    const controls = [...document.querySelectorAll('input[id],select[id],textarea[id]')]
      .filter(el => !el.closest('.vug-backdrop'))
      .map(el => [el.id, el.value, el.checked]);
    return { controls,
      puberty: window.VildaPubertyAssessmentState?.capture(),
      activity: window.VildaPubertyAssessmentState?.getActivityRevision?.(),
      main: persistence.readMainSession(), shared: persistence.readShared(), clcr: persistence.readClcrSession(),
      patientId: sessionStorage.getItem('vildaCurrentPatientId'),
      choice: sessionStorage.getItem('vildaLoadChoiceV1'),
      reference: window.VildaSaveStatusIndicator.getReferenceFingerprint(),
    };
  });
}

async function auditSynchronousCurrentDecision(page) {
  const evidence = await page.evaluate(() => {
    const indicator = window.VildaSaveStatusIndicator;
    if (typeof indicator.getCurrentDecision !== 'function') return { available: false };
    const rows = storage => Object.fromEntries(Object.keys(storage).sort().map(key => [key, storage.getItem(key)]));
    const snapshot = () => ({ local: rows(localStorage), session: rows(sessionStorage),
      reference: indicator.getReferenceFingerprint(), activity: window.VildaPubertyAssessmentState.getActivityRevision(),
      controls: [...document.querySelectorAll('input,select,textarea')].map(el => [el.id, el.value, el.checked]),
      timers: window.__clearDebounceProbe.snapshot(),
    });
    const before = snapshot(), writes = [], restores = [];
    const prototypes = new Set([window.Storage.prototype, window.top.Storage.prototype]);
    for (const prototype of prototypes) for (const name of ['setItem', 'removeItem', 'clear']) {
      const original = prototype[name];
      prototype[name] = function (...args) { writes.push({ method: name, key: args[0] }); return original.apply(this, args); };
      restores.push(() => { prototype[name] = original; });
    }
    let decision;
    try { decision = indicator.getCurrentDecision(); }
    finally { restores.forEach(restore => restore()); }
    return { available: true, decision: { ready: decision.ready, state: decision.state }, before, after: snapshot(), writes };
  });
  // This observation is optional on the immutable old runtime. The RED is the
  // actual lost confirmation/data, never an absent new API.
  if (evidence.available) {
    expect(evidence.writes).toEqual([]);
    expect(evidence.after).toEqual(evidence.before);
    await test.info().attach('synchronous-current-decision-zero-observable-mutations', {
      body: JSON.stringify(evidence, null, 2), contentType: 'application/json',
    });
  }
}

async function expectPatientUnchangedAfterNativeAction(page, before) {
  const after = await patientState(page);
  const clinical = state => {
    const value = structuredClone(state);
    delete value.activity;
    if (value.puberty) delete value.puberty.activityRevision;
    return value;
  };
  expect(clinical(after)).toEqual(clinical(before));
  if (after.activity !== before.activity) {
    const events = await page.evaluate(() => window.__clearInputActivity);
    // A number input commits a trusted change on blur during the native click.
    // Account for that real input lifecycle separately from the pure getter.
    expect(events.some(event => event.trusted && ['input', 'change'].includes(event.type)
      && event.before >= before.activity && event.after === after.activity)).toBe(true);
    await test.info().attach('native-input-activity-revision', { body: JSON.stringify({
      before: before.activity, after: after.activity, events,
    }, null, 2), contentType: 'application/json' });
  }
}

export async function proveStaleDebounceWindow(page, requiredOwner, statusMode = 'stale') {
  // Drain the unrelated production shared autosave; the three main/status
  // callbacks remain delayed. No wall-clock click deadline or sleep is used.
  await page.waitForFunction(() => {
    const snapshot = window.vildaGetPersistAutosaveCoalescingSnapshot?.();
    return snapshot && !snapshot.hasPendingSaveTimer && !snapshot.hasPendingForceSaveTimer
      && !snapshot.hasPendingElementRefreshTimer;
  });
  await page.waitForFunction(owner => {
    const rows = window.__clearDebounceProbe.snapshot();
    return [owner, 'status400'].every(source => rows.some(row => row.owner === source && row.held && !row.cancelled));
  }, requiredOwner);
  // P-OKNA-ZNACZNIK: „Zastosuj” in a Start window rereads the form without waiting
  // for the held debounces, so here the visible status must already be current.
  if (statusMode === 'applied') await page.waitForFunction(() => window.VildaSaveStatusIndicator.getState() === 'new_patient');
  const evidence = await page.evaluate(() => ({ timers: window.__clearDebounceProbe.snapshot(),
    cachedState: window.VildaSaveStatusIndicator.getState(),
    user: window.VildaPersistence.readMainSession()?.user || null,
    puberty: window.VildaPersistence.readMainSession()?.puberty || null,
    height: document.getElementById('height').value, weight: document.getElementById('weight').value,
    age: document.getElementById('age').value, name: document.getElementById('name')?.value || '',
    unlocked: window.VildaVault.isUnlocked(),
  }));
  if (statusMode === 'stale') expect(evidence.cachedState).toBe('hidden');
  else {
    expect(['applied', 'current-shell']).toContain(statusMode);
    if (statusMode === 'applied') expect(evidence.cachedState).toBe('new_patient');
    // The shell may truthfully reconcile its active owner while another pane
    // finishes loading, independently of these held input/status debounces.
    // Keep the shell Cancel/Discard scenario and prove the live decision and
    // lack of a durable save; the standalone scenario still proves stale UI.
    expect(await page.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision())).toMatchObject({ ready: true, state: 'new_patient' });
    expect(await page.evaluate(async () => (await window.VildaVault.listPatients()).length)).toBe(0);
  }
  expect(evidence.unlocked).toBe(true);
  expect([evidence.height, evidence.weight, evidence.age, evidence.name]).toEqual(['', '', '', '']);
  expect(evidence.user?.pubertyAssessment).toBeUndefined();
  expect(evidence.puberty).toBeNull();
  expect(evidence.timers.filter(row => row.armed && row.executed)).toEqual([]);
  await test.info().attach('real-edit-before-delayed-autosave-status', { body: JSON.stringify(evidence, null, 2), contentType: 'application/json' });
}

export async function expectPubertyCleared(page) {
  const values = await page.evaluate(() => ['tannerStage', 'pubertyOnsetAge', 'pubertyMenarcheAge',
    'pubertyMenarcheHeight', 'pubertyMenarcheBoneAge', 'pubertyGnrhaStatus', 'pubertyGnrhaStartAge',
    'pubertyGnrhaStopAge', 'pubertyCdgp'].map(id => document.getElementById(id)?.value || ''));
  expect(values).toEqual(Array(9).fill(''));
  expect(await page.evaluate(() => window.VildaPubertyAssessmentState.capture().present)).toBe(false);
  await expect(page.locator('#tannerToggleBtn')).toHaveAttribute('aria-expanded', 'false');
}

export async function cancelThenDiscard(page, { invalidSave = false, catchUpDebounce = false, dialogName = CLEAR_DIALOG } = {}) {
  await auditSynchronousCurrentDecision(page);
  const before = await patientState(page);
  await page.locator('#clearAllDataBtn').click();
  const dialog = page.getByRole('dialog', { name: dialogName });
  await expect(dialog).toBeVisible();
  expect(await page.evaluate(() => window.__clearTrustedClicks.at(-1).trusted)).toBe(true);
  await expectPatientUnchangedAfterNativeAction(page, before);
  await dialog.getByRole('button', { name: 'Anuluj', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expectPatientUnchangedAfterNativeAction(page, before);
  await page.locator('#clearAllDataBtn').click();
  await expect(dialog).toBeVisible();
  if (catchUpDebounce) {
    await page.evaluate(() => window.__clearDebounceProbe.release());
    await page.waitForFunction(() => window.__clearDebounceProbe.pending() === 0);
    const journal = await page.evaluate(() => window.__clearDebounceProbe.snapshot());
    expect(journal.some(row => row.executed && row.owner === 'puberty300')).toBe(true);
    expect(journal.some(row => row.executed && row.owner === 'status400')).toBe(true);
    await expect(dialog).toBeVisible();
    await expect(stage(page, 'P', 3)).toHaveAttribute('aria-pressed', 'true');
    await test.info().attach('normal-debounce-catch-up-while-reading-clear-dialog', {
      body: JSON.stringify(journal, null, 2), contentType: 'application/json',
    });
  }
  if (invalidSave) {
    await dialog.getByRole('button', { name: 'Zapisz nowego i wyczyść', exact: true }).click();
    // Existing policy: without a name, return to its field so it can be entered.
    // This is not a successful save and must never authorize clearing the draft.
    await expect(dialog).toHaveCount(0);
    expect(await page.evaluate(() => document.activeElement.id)).toMatch(/^(lastName|firstName|name)$/u);
    await expectPatientUnchangedAfterNativeAction(page, before);
    expect(await page.evaluate(async () => (await window.VildaVault.listPatients()).length)).toBe(0);
    await page.locator('#clearAllDataBtn').click();
    await expect(dialog).toBeVisible();
  }
  await dialog.getByRole('button', { name: /^Odrzuć (dane|zmiany) i wyczyść$/u }).click();
  await expect(dialog).toHaveCount(0);
  await expectPubertyCleared(page);
  await page.evaluate(() => window.__clearDebounceProbe.release());
  await page.waitForFunction(() => window.__clearDebounceProbe.pending() === 0);
  await expectPubertyCleared(page);
}

export async function fillValidPatient(page, firstName = 'Alicja Wyczyść') {
  for (const [id, value] of Object.entries({ lastName: 'Fikcyjna', firstName, age: '12', ageMonths: '0', height: '150', weight: '40' })) {
    await page.locator('#' + id).fill(value);
  }
}

export async function holdRealSaveReturn(page) {
  await page.evaluate(() => {
    const vault = window.VildaVault;
    const probe = window.__clearSaveProbe = { holdNext: true, pending: false, savedId: null, returned: false, receiptFinished: false, clears: 0, actualClears: 0 };
    let release;
    window.addEventListener('vilda:user-state-cleared', () => { probe.clears++; });
    // A new visit appends, while editing a stored visit versions its original
    // snapshot. Hold the actual vault result after either write has committed.
    for (const operation of ['savePatient', 'updateSnapshotPayload']) {
      const original = vault[operation];
      vault[operation] = async function (...args) {
        const held = probe.holdNext;
        if (held) probe.holdNext = false;
        const result = await original.apply(this, args);
        if (held) {
          probe.savedId = operation === 'savePatient' ? result.patientId : args[0];
          probe.snapshotId = result.snapshotId || args[1];
          probe.pending = true;
          await new Promise(resolve => { release = resolve; });
          probe.returned = true;
        }
        return result;
      };
    }
    const importer = window.VildaDataImportExport, receipt = importer.saveUserDataWithReceipt;
    const clear = importer.clearAllData;
    if (window.VildaHomeGabinet?.isRapidIntake()) {
      document.addEventListener('vilda:home-encounter-changed', () => {
        if (probe.returned && document.querySelector('[data-rapid-saved]')) probe.receiptFinished = true;
      });
    }
    // Legacy Clear listeners can emit multiple notifications after the adapter's
    // 150 ms deduplication window. Count the real public Clear entry separately.
    importer.clearAllData = function (...args) {
      probe.actualClears++;
      return clear.apply(this, args);
    };
    if (typeof receipt === 'function') importer.saveUserDataWithReceipt = async function (...args) {
      try { return await receipt.apply(importer, args); }
      finally { probe.receiptFinished = true; }
    };
    probe.release = () => release();
  });
}

export async function finishOwnReceipt(page) {
  await page.evaluate(() => window.__clearSaveProbe.release());
  await page.waitForFunction(() => window.__clearSaveProbe.receiptFinished);
  await page.evaluate(() => new Promise(resolve => { requestAnimationFrame(() => { requestAnimationFrame(resolve); }); }));
}

export { loadPatient };
