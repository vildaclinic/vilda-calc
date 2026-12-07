import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';

// All publication and producer decisions execute their actual source bodies.
const root = fileURLToPath(new URL('../../', import.meta.url));
const auth = fs.readFileSync(root + 'vilda_auth_ui.js', 'utf8');
const chrome = fs.readFileSync(root + 'vilda_chrome.js', 'utf8');
const { parse } = createRequire(root + 'package.json')('espree');
const authAst = parse(auth, { ecmaVersion: 'latest' });
const chromeAst = parse(chrome, { ecmaVersion: 'latest' });
const cycles = fs.readFileSync(root + 'vilda_cykle_leczenia.js', 'utf8');
const cyclesAst = parse(cycles, { ecmaVersion: 'latest' });
const TARGET = 'fictional imported patient B / żółw';
const payload = { version: 1, name: 'Fikcyjny Pacjent B Publikacji', user: { age: 11, ageMonths: 0, sex: 'F', height: 145, weight: 37 } };
const snapshot = { snapshotId: 'fictional-own-publication-snapshot', savedAtISO: '2026-11-19T12:00:00Z', payload };
const clone = value => JSON.parse(JSON.stringify(value));

function find(node, predicate, found = []) {
  if (!node || typeof node !== 'object') return found;
  if (predicate(node)) found.push(node);
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(child => find(child, predicate, found));
    else if (value && typeof value === 'object') find(value, predicate, found);
  }
  return found;
}
function unique(nodes, label) { if (nodes.length !== 1) throw Error('Ambiguous real source: ' + label); return nodes[0]; }
const loader = unique(find(authAst, node => node.type === 'VariableDeclarator' && node.id?.name === 'BdWczytajPacjenta'), 'BdWczytajPacjenta');
const helpers = ['patientLoadCapture', 'patientLoadCurrent', 'patientLoadRun', 'UiIntentPickAuthority'].map(name => {
  const node = unique(find(authAst, node => node.type === 'FunctionDeclaration' && node.id?.name === name), name);
  return auth.slice(node.start, node.end);
}).join('\n');
const listFactory = unique(find(chromeAst, node => node.type === 'FunctionDeclaration' && node.id?.name === 'i'
  && chrome.slice(node.start, node.end).includes('showPatientsList(patientPick)')), 'Chrome no-form onPick factory');
const chromeFactory = chrome.slice(listFactory.start, listFactory.end);
const optIn = callback => Object.assign(callback, { uiIntentPublicationVersion: 1 });
const nativeDevices = [];
afterEach(() => { nativeDevices.splice(0).forEach(vault => vault.lock('fictional-publication-probe-finished')); });

function events(target = {}) {
  const listeners = new Map();
  return Object.assign(target, {
    addEventListener(type, callback) { if (!listeners.has(type)) listeners.set(type, []); listeners.get(type).push(callback); },
    removeEventListener(type, callback) { listeners.set(type, (listeners.get(type) || []).filter(item => item !== callback)); },
    dispatchEvent(event) { for (const callback of [...(listeners.get(event.type) || [])]) callback(event); return true; },
  });
}
function deferred() { let resolve, reject; const promise = new Promise((done, fail) => { resolve = done; reject = fail; }); return { promise, resolve, reject }; }
async function flush() { for (let index = 0; index < 30; index++) await Promise.resolve(); }

function environment({ emptyRead = false, rejectRead = false, accepted = false } = {}) {
  const order = [], published = [], values = new Map([['vildaCurrentPatientId', 'fictional-main-A']]);
  const store = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)), removeItem: key => values.delete(key) };
  const document = events({ readyState: 'loading', hidden: false, body: {}, documentElement: { classList: { contains: () => false } },
    getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] });
  let generation = 1, main = clone(payload);
  const vault = { isUnlocked: () => true, getCurrentUser: () => ({ userId: 'fictional-publication-account' }),
    captureSyncOperationSession: () => ({ generation }), assertSyncOperationSession: token => { if (token.generation !== generation) throw Error('Fictional changed account'); },
    getPatient: vi.fn(() => rejectRead ? Promise.reject(Error('Fictional read failure')) : Promise.resolve({ snapshots: emptyRead ? [] : [snapshot], snapshotCount: emptyRead ? 0 : 1 })),
  };
  const win = events({ document, sessionStorage: store, localStorage: store, VildaVault: vault,
    VildaAuthUI: { isBootReady: () => true }, _vildaCurrentPatientId: 'fictional-main-A', lastLoadedData: clone(payload),
    location: { href: 'https://fictional.invalid/terminarz.html', pathname: '/terminarz.html', hash: '', assign: vi.fn(value => order.push(['navigate', value])) },
    history: { state: { shellNavId: 'fictional-current-pane' } }, setTimeout: () => 0, clearTimeout() {},
    CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options?.detail; } },
    VildaPersistence: { getTabId: () => 'fictional-tab', getStorage: () => store, readMainSession: () => clone(main),
      writeMainSession: value => { main = clone(value); return true; }, clearMainSession: () => { main = null; return true; },
      readClcrSession: () => null, readDocproUi: () => null, readModuleJSON: (_key, fallback) => fallback },
  });
  win.window = win; win.self = win; win.top = win; win.parent = win; document.defaultView = win;
  for (const name of ['vilda_panel_pacjent.js', 'vilda_data_import_export.js', 'vilda_ui_intents.js']) {
    new Function('window', 'globalThis', fs.readFileSync(root + name, 'utf8'))(win, win);
  }
  // Retain the genuine accepted-load API while modelling the native route
  // whose Chrome callback has no local patient form/apply entry point.
  delete win.applyLoadedData;
  const api = win.VildaDataImportExport;
  if (!accepted) delete win.VildaDataImportExport;
  document.addEventListener('vilda:patient-loaded', event => {
    order.push(['published', event.detail.patientId]); published.push(event.detail);
    store.setItem('vildaCurrentPatientId', event.detail.patientId); win._vildaCurrentPatientId = event.detail.patientId;
    Promise.resolve().then(() => order.push(['publication-microtask']));
  });
  const nativeTransport = win.VildaUiIntents, encryption = deferred(), discard = vi.fn(() => true);
  const capture = vi.fn(() => { order.push(['capture-caller']); return nativeTransport.captureCallerScope(); });
  const prepare = vi.fn((kind, value, scope) => { order.push(['prepare', kind, value.patientId]); state.scope = scope; return encryption.promise; });
  const state = { scope: null };
  win.VildaPrzerwanaPraca = { sealTabBeforeNavigation: async current => current() };
  win.VildaUiIntents = { version: 1, captureCallerScope: capture, prepare };
  const messages = vi.fn(), binding = { r: win, a: {}, F: messages };
  let chromePick;
  win.VildaAuthUI.showPatientsList = vi.fn(callback => { chromePick = callback; });
  new Function(...Object.keys(binding), chromeFactory + ';i();')(...Object.values(binding));
  const card = { isConnected: true }, modal = { contains: node => node === card && card.isConnected };
  const quietHistory = vi.fn(options => { order.push(['quiet-history', options.quiet]); });
  const close = vi.fn(() => { order.push(['close-card']); card.isConnected = false; });
  const after = vi.fn(() => order.push(['BdPo']));
  const errors = vi.fn();
  const context = vm.createContext({ i: win, jt: () => win.VildaVault, t: TARGET, o: vault, s: payload, c: snapshot,
    l: { snapshotCount: 1 }, d: [snapshot], Eo: card, Rt: modal, Pa: 1, ye: true, ba: () => true, Qn: quietHistory, $t: close, Ot: errors, wo: (_id, _name, proceed) => proceed() });
  vm.runInContext(helpers + '\nvar BdWczytajPacjenta=' + auth.slice(loader.init.start, loader.init.end) + ';', context);
  const runs = [], nativeRun = context.patientLoadRun;
  context.patientLoadRun = (...args) => { const result = nativeRun(...args); runs.push({ args, result }); return result; };
  return { win, document, values, vault, order, published, state, capture, prepare, encryption, discard, chromePick, card, modal, quietHistory, close, after, errors, messages, runs, api, context, nativeTransport,
    start: callback => context.BdWczytajPacjenta(callback || chromePick, after),
    commit() { encryption.resolve({ current: () => !!state.scope?.isCurrent(), discardExact: discard }); },
    rotate() { generation++; },
  };
}

async function nativeEnvironment() {
  const e = environment();
  Object.assign(e.win, { crypto: globalThis.crypto, TextEncoder, TextDecoder, btoa, atob });
  delete e.win.VildaVault;
  for (const name of ['vilda_crypto.js', 'vilda_patient_record_crypto.js', 'vilda_patient_record_history.js', 'vilda_vault.js']) {
    new Function('window', 'globalThis', fs.readFileSync(root + name, 'utf8'))(e.win, e.win);
  }
  const vault = e.win.VildaVault; nativeDevices.push(vault);
  vault.setStorageAdapter(vault.createInMemoryAdapter());
  await vault.createUser('Fictional#OwnPublication!2026', { iterations: 1000, label: 'Fikcyjny sejf granicy publikacji', deferServerContact: true });
  vault.getPatient = vi.fn(async () => ({ snapshots: [snapshot], snapshotCount: 1 }));
  e.context.o = vault;
  return { ...e, vault };
}

describe('native no-form handoff after its own accepted patient publication', () => {
  it('prepares after exact native publication with the original card mounted, then closes and navigates synchronously', async () => {
    const e = environment(); e.start(); await flush();
    expect(e.published).toHaveLength(1);
    expect(e.published[0]).toMatchObject({ patientId: TARGET, name: payload.name, savedAtISO: snapshot.savedAtISO, snapshotCount: 1, source: 'pick' });
    expect(e.published[0].acceptedLoadAuthority).toBeUndefined();
    expect(e.order).toEqual([['published', TARGET], ['capture-caller'], ['prepare', 'pending-patient-load', TARGET], ['publication-microtask']]);
    expect(e.card.isConnected).toBe(true); expect(e.close).not.toHaveBeenCalled();
    expect(e.state.scope.isCurrent()).toBe(true);
    expect(e.prepare).toHaveBeenCalledExactlyOnceWith('pending-patient-load', { patientId: TARGET }, e.state.scope);
    expect(e.win.location.assign).not.toHaveBeenCalled();
    e.commit(); await flush(); expect(e.win.location.assign).toHaveBeenCalledExactlyOnceWith('index.html');
    expect(e.order.slice(-4)).toEqual([['quiet-history', true], ['close-card'], ['BdPo'], ['navigate', 'index.html']]);
    expect(e.discard).not.toHaveBeenCalled();
    expect(e.messages).not.toHaveBeenCalled(); expect(e.errors).not.toHaveBeenCalled();
  });

  it('preserves default two-argument apply callers and the exact native publication order', async () => {
    const e = environment({ accepted: true }), apply = vi.fn((value, patientId) => {
      e.order.push(['apply', patientId]); expect(value).toEqual(payload);
      e.api.applyLoadedData(value, { syncSharedUserDataFromLoadedData() {} });
    });
    e.start(apply); await flush();
    expect(apply).toHaveBeenCalledOnce(); expect(apply.mock.calls[0]).toHaveLength(2); expect(apply.mock.calls[0][1]).toBe(TARGET);
    expect(e.order).toEqual([['apply', TARGET], ['published', TARGET], ['close-card'], ['BdPo'], ['publication-microtask']]);
    expect(e.capture).not.toHaveBeenCalled(); expect(e.prepare).not.toHaveBeenCalled(); expect(e.win.location.assign).not.toHaveBeenCalled();
    expect(e.runs[0].result).toBe(true);
  });

  it('registers the real Chrome callback once and cannot reactivate its retained publication hook later', async () => {
    const e = environment(); let retained, registrations = 0;
    e.start(optIn((value, patientId, context) => {
      retained = context;
      return e.chromePick(value, patientId, { version: context.version, isCurrent: context.isCurrent,
        afterPublished(callback) { registrations++; context.afterPublished(callback); } });
    }));
    await flush(); expect(registrations).toBe(1); expect(e.capture).toHaveBeenCalledOnce(); expect(e.prepare).toHaveBeenCalledOnce();
    expect(Object.isFrozen(retained)).toBe(true);
    const late = vi.fn(); expect(retained.afterPublished(late)).toBe(false); await flush();
    expect(late).not.toHaveBeenCalled(); expect(e.prepare).toHaveBeenCalledOnce();
    e.commit(); await flush(); expect(e.win.location.assign).toHaveBeenCalledExactlyOnceWith('index.html');
  });

  it('keeps one synchronous activation when a caller replaces its optional registration', async () => {
    const e = environment(), first = vi.fn(), last = vi.fn(() => e.order.push(['activate-last']));
    e.start(optIn((_value, _patientId, publication) => { publication.afterPublished(first); publication.afterPublished(last); }));
    await flush(); expect(first).not.toHaveBeenCalled(); expect(last).toHaveBeenCalledOnce();
    expect(e.order).toEqual([['published', TARGET], ['activate-last'], ['publication-microtask']]);
    expect(e.close).not.toHaveBeenCalled();
  });

  it('closes registration before an asynchronous callback continuation can arm a handoff', async () => {
    const e = environment(), late = vi.fn(), registered = [];
    e.start(optIn(async (_value, _patientId, publication) => {
      expect(Object.isFrozen(publication)).toBe(true);
      await Promise.resolve(); registered.push(publication.afterPublished(late));
    }));
    await flush();
    expect(registered).toEqual([false]); expect(late).not.toHaveBeenCalled();
    expect(e.published).toHaveLength(1); expect(e.close).toHaveBeenCalledOnce(); expect(e.after).toHaveBeenCalledOnce();
    expect(e.capture).not.toHaveBeenCalled(); expect(e.prepare).not.toHaveBeenCalled();
  });

  it('closes registration in finally when the opted-in native callback throws', async () => {
    const e = environment(), late = vi.fn(), registered = [];
    e.start(optIn((_value, _patientId, publication) => {
      Promise.resolve().then(() => registered.push(publication.afterPublished(late)));
      throw Error('Fictional apply callback failure');
    }));
    await flush();
    expect(registered).toEqual([false]); expect(late).not.toHaveBeenCalled();
    expect(e.runs[0].result).toBe(false); expect(e.published).toEqual([]);
    expect(e.capture).not.toHaveBeenCalled(); expect(e.prepare).not.toHaveBeenCalled();
  });

  it('does not activate a registered handoff when native apply returns false', async () => {
    const e = environment();
    e.start(optIn((value, patientId, publication) => { e.chromePick(value, patientId, publication); return false; }));
    await flush(); expect(e.runs[0].result).toBe(false);
    expect(e.published).toEqual([]); expect(e.close).not.toHaveBeenCalled(); expect(e.after).not.toHaveBeenCalled();
    expect(e.capture).not.toHaveBeenCalled(); expect(e.prepare).not.toHaveBeenCalled(); expect(e.win.location.assign).not.toHaveBeenCalled();
  });

  it('does not activate when actual accepted-load authority becomes stale during the apply callback', async () => {
    const e = environment({ accepted: true });
    e.start(optIn((value, patientId, publication) => {
      e.chromePick(value, patientId, publication);
      e.api.applyLoadedData(value, { syncSharedUserDataFromLoadedData() {} }); e.rotate();
    }));
    await flush(); expect(e.runs[0].result).toBe(false);
    expect(e.published).toEqual([]); expect(e.close).not.toHaveBeenCalled(); expect(e.after).not.toHaveBeenCalled();
    expect(e.capture).not.toHaveBeenCalled(); expect(e.prepare).not.toHaveBeenCalled();
  });

  it.each([{ emptyRead: true }, { rejectRead: true }])('does not create an optional actor after native read refusal %j', async options => {
    const e = environment({ ...options, accepted: true }); e.start(); await flush();
    expect(e.published).toEqual([]); expect(e.close).not.toHaveBeenCalled(); expect(e.after).not.toHaveBeenCalled();
    expect(e.capture).not.toHaveBeenCalled(); expect(e.prepare).not.toHaveBeenCalled();
  });

  it.each(['dispatch-error', 'missing-CustomEvent'])('does not activate when native publication cannot dispatch: %s', async boundary => {
    const e = environment();
    if (boundary === 'dispatch-error') e.document.dispatchEvent = () => { throw Error('Fictional native dispatch failure'); };
    else delete e.win.CustomEvent;
    e.start(); await flush();
    expect(e.published).toEqual([]); expect(e.close).toHaveBeenCalledOnce(); expect(e.after).toHaveBeenCalledOnce();
    expect(e.capture).not.toHaveBeenCalled(); expect(e.prepare).not.toHaveBeenCalled(); expect(e.win.location.assign).not.toHaveBeenCalled();
  });

  it.each([undefined, { version: 0, afterPublished() {}, isCurrent: () => true }])('fails closed with the existing refresh tip for absent/old publication capability: %j', publication => {
    const e = environment(); e.chromePick(payload, TARGET, publication);
    expect(e.messages).toHaveBeenCalledOnce();
    expect(e.messages.mock.calls[0][1]).toBe('Odśwież stronę, aby bezpiecznie wczytać pacjenta.');
    expect(e.capture).not.toHaveBeenCalled(); expect(e.prepare).not.toHaveBeenCalled(); expect(e.win.location.assign).not.toHaveBeenCalled();
  });

  it('does not activate after a synchronous real public Vault lock inside native publication', async () => {
    const e = await nativeEnvironment();
    e.document.addEventListener('vilda:patient-loaded', () => e.vault.lock('manual'));
    e.start(); await flush();
    expect(e.published).toHaveLength(1); expect(e.close).toHaveBeenCalledOnce(); expect(e.after).toHaveBeenCalledOnce();
    expect(e.vault.isUnlocked()).toBe(false);
    expect(e.capture).not.toHaveBeenCalled(); expect(e.prepare).not.toHaveBeenCalled(); expect(e.win.location.assign).not.toHaveBeenCalled();
  });

  it('does not activate after a real public same-account ephemeral/token change inside BdPo', async () => {
    const e = await nativeEnvironment(), account = e.vault.getCurrentUser().userId;
    const before = e.vault.captureSyncOperationSession();
    e.after.mockImplementation(() => { e.order.push(['BdPo']); e.vault.setEphemeralMode(true); });
    e.start(); await flush(); e.commit(); await flush();
    expect(e.vault.getCurrentUser().userId).toBe(account);
    expect(() => e.vault.assertSyncOperationSession(before)).toThrow();
    expect(e.published).toHaveLength(1); expect(e.close).toHaveBeenCalledOnce(); expect(e.after).toHaveBeenCalledOnce();
    expect(e.capture).toHaveBeenCalledOnce(); expect(e.prepare).toHaveBeenCalledOnce(); expect(e.win.location.assign).not.toHaveBeenCalled();
    expect(e.discard).toHaveBeenCalledOnce();
  });

  it.each(['lock', 'ephemeral', 'account'])('rejects an old successful receipt after actual native %s changes the original publication authority', async boundary => {
    const e = await nativeEnvironment(); e.start(); await flush(); expect(e.state.scope.isCurrent()).toBe(true);
    if (boundary === 'lock') e.vault.lock('manual');
    if (boundary === 'ephemeral') e.vault.setEphemeralMode(true);
    if (boundary === 'account') {
      const originalUser = e.vault.getCurrentUser().userId; e.vault.lock('manual');
      await e.vault.createUser('Fictional#DifferentAccount!2026', { iterations: 1000, label: 'Fikcyjne drugie konto publikacji', deferServerContact: true });
      expect(e.vault.getCurrentUser().userId).not.toBe(originalUser);
    }
    // The controlled receipt isolates the additional original-publication
    // authority check from transport's independently tested AES token fences.
    e.encryption.resolve({ current: () => true, discardExact: e.discard }); await flush();
    expect(e.win.location.assign).not.toHaveBeenCalled(); expect(e.messages).not.toHaveBeenCalled(); expect(e.prepare).toHaveBeenCalledOnce();
    expect(e.discard).toHaveBeenCalledOnce();
  });

  it('discards a committed Chrome receipt if the original native document navigation throws', async () => {
    const e = environment();
    e.win.location.assign.mockImplementation(() => { throw Error('Fictional native navigation failure'); });
    e.start(); await flush(); e.commit(); await flush();
    expect(e.win.location.assign).toHaveBeenCalledExactlyOnceWith('index.html'); expect(e.discard).toHaveBeenCalledOnce();
    expect(e.messages).toHaveBeenCalledOnce(); expect(e.messages.mock.calls[0][1]).toBe('Fictional native navigation failure');
  });

  it.each(['pagehide', 'patient-event', 'selected-patient'])('cancels the real source actor after activation on %s', async boundary => {
    const e = environment(); e.start(); await flush(); expect(e.state.scope.isCurrent()).toBe(true);
    if (boundary === 'pagehide') e.win.dispatchEvent({ type: 'pagehide' });
    if (boundary === 'patient-event') e.document.dispatchEvent(new e.win.CustomEvent('vilda:patient-loaded', { detail: { patientId: 'fictional-newer-patient' } }));
    if (boundary === 'selected-patient') e.values.set('vildaCurrentPatientId', 'fictional-newer-patient');
    expect(e.state.scope.isCurrent()).toBe(false); e.commit(); await flush();
    expect(e.win.location.assign).not.toHaveBeenCalled(); expect(e.messages).not.toHaveBeenCalled(); expect(e.prepare).toHaveBeenCalledOnce();
    expect(e.discard).toHaveBeenCalledOnce();
  });
});


function actualNativeClose(e, { shell = false } = {}) {
  const noop = () => {};
  Object.assign(e.modal, { style: { display: 'block' }, removeAttribute: noop });
  e.document.body.classList = { remove: noop };
  e.win.history.state.vildaNavSentinel = true;
  e.win.history.replaceState = vi.fn(state => { e.win.history.state = state; });
  e.win.history.back = vi.fn(() => { e.order.push(['history-back']); e.win.dispatchEvent({ type: 'popstate' }); });
  const shellHistory = shell ? { releaseAuthHistory: vi.fn((_win, options) => {
    e.order.push(['shell-release', options.quiet]);
    if (!options.quiet) e.win.history.back();
  }) } : null;
  Object.assign(e.context, { patientsRememberView: noop, patientsDatabaseGeometry: noop,
    remSearchCalendarTransferCurrent: () => true, remSearchDropReturn: noop, carePatientMount: null,
    GdAnulujRender: noop, le: {}, xa: null, ee: [], ge: [], sn: false,
    oe: () => { e.card.isConnected = false; }, Sn_shellHistory: () => shellHistory, xn: 0,
    ba: () => shell || !!e.win.history.state.vildaNavSentinel });
  for (const name of ['Qn', '$t']) {
    const node = unique(find(authAst, item => item.type === 'FunctionDeclaration' && item.id?.name === name), name);
    vm.runInContext(auth.slice(node.start, node.end), e.context);
  }
  return { shellHistory };
}

async function heldActualAES() {
  const e = await nativeEnvironment(), gate = deferred(), entered = deferred();
  const encrypt = e.vault.encryptPayloadForCurrentUser;
  e.vault.encryptPayloadForCurrentUser = vi.fn(async function (plain) {
    const cipher = await encrypt.call(this, plain); entered.resolve(plain); await gate.promise; return cipher;
  });
  e.win.VildaUiIntents = { ...e.nativeTransport, captureCallerScope: e.capture,
    prepare: vi.fn((kind, value, scope) => {
      e.state.scope = scope; e.order.push(['prepare-actual-AES', kind, value.patientId]);
      return e.nativeTransport.prepare(kind, value, scope);
    }) };
  return { ...e, gate, entered };
}

const navigationCapability = unique(find(authAst, node => node.type === 'FunctionDeclaration'
  && node.id?.name === 'UiIntentCardNavigation'), 'private original-card navigation capability');
const treatmentCardCall = unique(find(authAst, node => node.type === 'CallExpression'
  && node.callee?.name === 'Kl_leczenie'), 'patient card treatment options');
const navigationFactory = unique(treatmentCardCall.arguments[0].properties.filter(property =>
  property.key.name === 'captureNavigation'), 'original patient card navigation callback').value;
const treatmentCard = unique(find(authAst, node => node.type === 'FunctionDeclaration'
  && node.id?.name === 'Kl_leczenie'), 'native treatment card');
const obesityDiaryCall = unique(find(treatmentCard.body, node => node.type === 'CallExpression'
  && node.callee?.name === 'Ob_dz'), 'treatment card obesity diary');
const homeCurrent = unique(find(authAst, node => node.type === 'FunctionDeclaration'
  && node.id?.name === 'HomePatientIsCurrent'), 'native Home current callback');
const cycleNavigation = ['aktualny', 'celSkoku', 'doDocPro'].map(name => {
  const node = unique(find(cyclesAst, item => item.type === 'FunctionDeclaration' && item.id?.name === name), name);
  return cycles.slice(node.start, node.end);
}).join('\n');

async function obesityNavigation({ realAES = false, sameDocPro = true, embedded = false } = {}) {
  const e = realAES ? await heldActualAES() : environment();
  if (sameDocPro) e.win.location.href = 'https://fictional.invalid/docpro.html';
  e.modal.isConnected = true; e.modal.firstChild = e.card;
  actualNativeClose(e);
  e.context.oe = () => { e.card.isConnected = false; e.modal.firstChild = null; };
  const owner = Object.freeze({ fictional: 'original-card-read-owner' });
  const authority = e.context.UiIntentPickAuthority();
  let careCurrent = true;
  const inlineHost = embedded ? { isConnected: true, contains: node => node === e.card && node.isConnected } : null;
  if (embedded) {
    e.modal.contains = () => false;
    e.context.ye = false;
    e.context.ba = () => false;
  }
  Object.assign(e.context, { w: e.win, CareReadOwner: owner, HomePatientRequested: true,
    HomeInline: embedded ? { shell: inlineHost } : null,
    remReadCurrent: value => value === owner && careCurrent,
    HomePatientPresentation: { actorLifetimeVersion: 1, isCurrent: () => careCurrent && e.card.isConnected && authority.isCurrent() } });
  vm.runInContext(auth.slice(navigationCapability.start, navigationCapability.end)
    + '\n' + auth.slice(homeCurrent.start, homeCurrent.end)
    + '\n' + cycleNavigation
    + '\nvar navigationFactory=' + auth.slice(navigationFactory.start, navigationFactory.end) + ';', e.context);
  const errors = vi.fn(), ctx = { patientId: TARGET,
    homeContext: { actorLifetimeVersion: 1, isCurrent: e.context.HomePatientIsCurrent, onDialog() {} },
    captureNavigation: e.context.navigationFactory, navigationError: errors };
  const consume = vi.fn();
  if (sameDocPro) e.win.vildaGhJumpConsumeSoon = consume;
  return { ...e, ctx, consume, inlineHost, navigationErrors: errors,
    retireCare() { careCurrent = false; },
    run(mode = 'edytuj', entry = { entryId: 'fictional obesity point / Żółw' }) { return e.context.doDocPro(ctx, mode, entry); } };
}

describe('original native patient-card obesity navigation authority', () => {
  it('passes the original card navigation callback through the treatment card to the obesity diary', () => {
    expect(obesityDiaryCall.arguments[8]).toMatchObject({ type: 'MemberExpression', computed: false,
      object: { type: 'Identifier', name: treatmentCard.params[0].name }, property: { type: 'Identifier', name: 'captureNavigation' } });
  });

  it('scopes an embedded treatment point to its original host and cannot close a different modal', async () => {
    const e = await obesityNavigation({ embedded: true, sameDocPro: false });
    const historyWrites = e.win.history.replaceState.mock.calls.length;
    const capability = e.ctx.captureNavigation();
    expect(capability?.isCurrent()).toBe(true);
    expect(capability.closeForNavigation()).toBe(false);
    e.inlineHost.contains = () => false;
    expect(capability.isCurrent()).toBe(false);
    expect(e.ctx.captureNavigation()).toBeNull();
    expect(e.win.history.replaceState.mock.calls).toHaveLength(historyWrites);
  });

  it.each(['edytuj', 'ponownie', 'wlaczenie'])('encrypts the exact %s target before quietly closing only its own card', async mode => {
    const e = await obesityNavigation({ realAES: true });
    const entry = mode === 'wlaczenie' ? null : { entryId: 'fictional obesity point / Żółw' };
    const result = e.run(mode, entry), plain = await e.entered.promise;
    expect(plain.value).toEqual({ patientId: TARGET, obesity: { tryb: mode, entryId: entry?.entryId || null }, ts: expect.any(Number) });
    expect(e.card.isConnected).toBe(true); expect(e.consume).not.toHaveBeenCalled();
    expect(e.win.VildaUiIntents.peek('gh-jump')).toBeNull();
    e.gate.resolve(); expect(await result).toBe(true);
    expect(e.consume).toHaveBeenCalledOnce(); expect(e.card.isConnected).toBe(false);
    expect(e.modal.style.display).toBe('none'); expect(e.win.history.back).not.toHaveBeenCalled();
    expect(e.win.history.replaceState).toHaveBeenCalledOnce();
    const raw = e.nativeTransport.peek('gh-jump'), cipher = JSON.parse(raw);
    expect(Object.keys(cipher).sort()).toEqual(['data', 'iv']); expect(raw).not.toContain(TARGET);
    expect((await e.vault.decryptPayloadForCurrentUser(cipher.iv, cipher.data)).value).toEqual(plain.value);
    expect(e.navigationErrors).not.toHaveBeenCalled();
  });

  it('retains the current card for the existing cross-document DocPro route', async () => {
    const e = await obesityNavigation({ realAES: true, sameDocPro: false });
    const result = e.run(); await e.entered.promise; e.gate.resolve(); expect(await result).toBe(true);
    expect(e.win.location.href).toBe('docpro.html'); expect(e.card.isConnected).toBe(true);
    expect(e.win.history.replaceState).not.toHaveBeenCalled();
    expect(e.nativeTransport.peek('gh-jump')).not.toBeNull();
  });

  it.each(['back', 'retired-card', 'replacement-card', 'replacement-read-owner', 'lock', 'newer-intent'])('does not close or navigate after %s during actual AES', async boundary => {
    const e = await obesityNavigation({ realAES: true });
    const result = e.run(); await e.entered.promise;
    if (boundary === 'back') e.win.dispatchEvent({ type: 'popstate' });
    if (boundary === 'retired-card') e.retireCare();
    if (boundary === 'replacement-card') e.context.Eo = { isConnected: true };
    if (boundary === 'replacement-read-owner') e.context.CareReadOwner = { fictional: 'newer-card-read-owner' };
    if (boundary === 'lock') e.vault.lock('manual');
    if (boundary === 'newer-intent') e.nativeTransport.clear('gh-jump');
    e.gate.resolve(); expect(await result).toBe(false);
    expect(e.consume).not.toHaveBeenCalled(); expect(e.card.isConnected).toBe(true);
    expect(e.win.history.replaceState).not.toHaveBeenCalled();
    expect(e.nativeTransport.peek('gh-jump')).toBeNull();
  });

  it.each([[true, false], [false, true]])('rejects a sentinel mismatch before capture: %j', async (ye, ba) => {
    const e = await obesityNavigation(); e.context.ye = ye; e.context.ba = () => ba;
    expect(e.ctx.captureNavigation()).toBeNull();
    expect(e.win.history.replaceState).not.toHaveBeenCalled(); expect(e.card.isConnected).toBe(true);
  });

  it.each(['sentinel', 'history', 'card', 'read-owner', 'ticket'])('keeps the original capability bound after a %s change', async boundary => {
    const e = await obesityNavigation(), capability = e.ctx.captureNavigation();
    expect(capability.isCurrent()).toBe(true);
    if (boundary === 'sentinel') e.context.ba = () => false;
    if (boundary === 'history') e.context.Pa++;
    if (boundary === 'card') e.context.Eo = { isConnected: true };
    if (boundary === 'read-owner') e.context.CareReadOwner = { fictional: 'replacement' };
    if (boundary === 'ticket') e.rotate();
    expect(capability.isCurrent()).toBe(false); expect(capability.closeForNavigation()).toBe(false);
    expect(e.win.history.replaceState).not.toHaveBeenCalled(); expect(e.card.isConnected).toBe(true);
  });

  it('permits only one verified native close and retires the resulting capability on disposal', async () => {
    const e = await obesityNavigation(), capability = e.ctx.captureNavigation();
    expect(capability.closeForNavigation()).toBe(true); expect(capability.isCurrent()).toBe(true);
    expect(capability.closeForNavigation()).toBe(false);
    expect(e.win.history.replaceState).toHaveBeenCalledOnce();
    capability.dispose(); expect(capability.isCurrent()).toBe(false);
  });
});

describe('actual native modal history and delayed encrypted producer', () => {
  it.each([false, true])('holds the exact card through real AES and quietly retires only its native history before navigation (shell=%s)', async shell => {
    const e = await heldActualAES(), { shellHistory } = actualNativeClose(e, { shell });
    e.start(); const plain = await e.entered.promise;
    expect(plain.value).toEqual({ patientId: TARGET });
    expect(e.published).toHaveLength(1); expect(e.card.isConnected).toBe(true);
    expect(e.modal.style.display).toBe('block'); expect(e.after).not.toHaveBeenCalled();
    expect(e.win.history.back).not.toHaveBeenCalled(); expect(e.nativeTransport.peek('pending-patient-load')).toBeNull();
    expect(e.win.location.assign).not.toHaveBeenCalled();
    e.gate.resolve(); await flush();
    expect(e.modal.style.display).toBe('none'); expect(e.card.isConnected).toBe(false);
    expect(e.after).toHaveBeenCalledOnce(); expect(e.win.location.assign).toHaveBeenCalledExactlyOnceWith('index.html');
    expect(e.win.history.back).not.toHaveBeenCalled();
    if (shell) expect(shellHistory.releaseAuthHistory).toHaveBeenCalledExactlyOnceWith(e.win, { quiet: true });
    else { expect(e.win.history.state.vildaNavSentinel).toBeUndefined(); expect(e.win.history.replaceState).toHaveBeenCalledOnce(); }
    const raw = e.nativeTransport.peek('pending-patient-load'), cipher = JSON.parse(raw);
    expect(Object.keys(cipher).sort()).toEqual(['data', 'iv']); expect(raw).not.toContain(TARGET);
    expect((await e.vault.decryptPayloadForCurrentUser(cipher.iv, cipher.data)).value).toEqual({ patientId: TARGET });
  });

  it('preserves generic external Back cancellation during actual AES and never removes a newer encrypted intent', async () => {
    const e = await heldActualAES(); actualNativeClose(e);
    e.start(); await e.entered.promise;
    e.win.history.back(); expect(e.state.scope.isCurrent()).toBe(false);
    // A new source actor may legitimately own the same slot after that Back.
    const newerRaw = JSON.stringify({ iv: 'fictional-newer-iv', data: 'fictional-newer-ciphertext' });
    e.values.set('vilda:ui-intent:pending-patient-load:v1', 'fictional-newer-reservation');
    e.values.set('vilda:pendingPatientLoad', newerRaw);
    e.gate.resolve(); await flush();
    expect(e.win.history.back).toHaveBeenCalledOnce(); expect(e.modal.style.display).toBe('block');
    expect(e.card.isConnected).toBe(true); expect(e.after).not.toHaveBeenCalled();
    expect(e.win.location.assign).not.toHaveBeenCalled(); expect(e.messages).not.toHaveBeenCalled();
    expect(e.values.get('vilda:pendingPatientLoad')).toBe(newerRaw);
    expect(e.values.get('vilda:ui-intent:pending-patient-load:v1')).toBe('fictional-newer-reservation');
  });

  it.each(['replaced-card', 'replaced-root', 'history-generation', 'lost-sentinel', 'foreign-sentinel'])('discards a ready encrypted receipt when the original owned close refuses %s', async boundary => {
    const e = await heldActualAES(); actualNativeClose(e);
    e.start(); await e.entered.promise;
    if (boundary === 'replaced-card') e.card.isConnected = false;
    if (boundary === 'replaced-root') e.context.Rt = { contains: () => true };
    if (boundary === 'history-generation') e.context.Pa++;
    if (boundary === 'lost-sentinel') e.win.history.state = {};
    if (boundary === 'foreign-sentinel') e.context.ye = false;
    e.gate.resolve(); await flush();
    expect(e.win.location.assign).not.toHaveBeenCalled(); expect(e.after).not.toHaveBeenCalled();
    expect(e.win.history.back).not.toHaveBeenCalled(); expect(e.win.history.replaceState).not.toHaveBeenCalled();
    expect(e.nativeTransport.peek('pending-patient-load')).toBeNull();
  });

  it('passes only a one-use close capability and retains exact native two-argument default callbacks', async () => {
    const e = environment(); let finish;
    e.start(optIn((_value, _id, publication) => publication.afterPublished(close => { finish = close; })));
    await flush(); expect(typeof finish).toBe('function'); expect(e.close).not.toHaveBeenCalled();
    expect(finish()).toBe(true); expect(finish()).toBe(false);
    expect(e.quietHistory).toHaveBeenCalledExactlyOnceWith({ quiet: true });
    expect(e.close).toHaveBeenCalledOnce(); expect(e.after).toHaveBeenCalledOnce();
  });

  it('fails closed against an older Auth activation that supplies no private owned-close capability', async () => {
    const e = environment(); let activate;
    e.chromePick(payload, TARGET, { version: 1, isCurrent: () => true, afterPublished: callback => { activate = callback; } });
    await activate();
    expect(e.capture).not.toHaveBeenCalled(); expect(e.prepare).not.toHaveBeenCalled();
    expect(e.win.location.assign).not.toHaveBeenCalled();
    expect(e.messages).toHaveBeenCalledExactlyOnceWith(expect.anything(), 'Odśwież stronę, aby bezpiecznie wczytać pacjenta.');
  });
});
