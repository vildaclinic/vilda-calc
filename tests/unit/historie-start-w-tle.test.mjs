import vm from 'node:vm';
import { describe, expect, it, vi } from 'vitest';
import { appSrc, funkcjaZ, zrodlo } from '../support/silnik-bmi.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { powloka } from '../support/powloka-harness.mjs';

// P-PRO-HISTORY: after a page refresh another pane is visible and Start replays the session draft
// in a hidden frame. Real shell, panel authority, session restore and growth pairing. Only the DOM,
// the storage and the vault are synthetic. All people and measurements are fictional.
const PID = 'fikcyjny-pacjent-w-tle';
const clone = value => value == null ? value : JSON.parse(JSON.stringify(value));
const row = (ageMonths, height, weight, uid) => ({ ageMonths, height, weight, ...(uid ? { uid } : {}) });
const GROWTH = [[84, 123.6, 23.9], [108, 135, 29.9], [120, 141, 33], [144, 153, 40], [150, 155, 43]];
const FIELDS = {
  advanced: ['.adv-age-years', '.adv-age-months', '.adv-height', '.adv-weight'],
  intake: ['.intake-ageY', '.intake-ageM', '.intake-ht', '.intake-wt'],
};
const APP = ['vildaReadIntakeUserResetBasis', 'vildaSameIntakeUserResetBasis', 'vildaReadGrowthHistoryOwner',
  'vildaCurrentGrowthHistoryRestore', 'vildaManualGrowthHistoryRow', 'vildaSameGrowthHistoryMeasurement',
  'vildaBindRestoredMeasurementPairs', 'vildaHasGrowthHistoryPairConflict', 'vildaBeginGrowthHistoryRestore',
  'vildaCommitGrowthHistoryRestore', 'vildaShouldPreserveRestoredGrowthSync', 'vildaFindCreatedGrowthHistoryPair',
  '_intkRows', '_intakeRowHasAnyData', '_advRowHasAnyData', '_rowHasAnyData', '_ensureAtLeastOneIntakeHistoryRow',
  'vildaGrowthRowMeasurement', 'vildaEmptyGrowthHistoryRow', 'vildaNoteEmptyGrowthHistoryRows', '_findAdvRowBySyncId',
  '_findIntakeHistoryRowBySyncId', 'getVildaAdvancedGrowthAdapter', '_callAdvIntakeHelper', '_getAdvIntakeHelperOptions',
  '_getAdvIntakeRowOperationOptions', '_getAdvIntakePairingOptions', '_getAdvIntakeHandlerOptions',
  '_backfillIntakeRowFromAdv', '_backfillAdvRowFromIntake', '_syncAdvRowToIntake', '_syncIntakeRowToAdv',
  '_pairAdvancedAndIntakeRowsByOrder', '_pairAdvancedAndIntakeRowsByOrderUntracked'];

function start({ draft, visible = 'docpro', importGh } = {}) {
  const storage = new Map([['vildaCurrentPatientId', PID]]);
  const session = { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, String(value)), removeItem: key => storage.delete(key) };
  const host = powloka(null, win => { win.sessionStorage = session; });
  host.shell.navigate('start');
  if (visible !== 'start') host.shell.navigate(visible);
  const frame = host.ramki.get(host.shell.routes.start.src.split('?')[0]), win = frame.contentWindow;

  const rows = { advanced: [], intake: [] }, elements = new Map();
  function add(source, values = ['', '', '', ''], dataset = {}) {
    const inputs = values.map(value => ({ type: 'number', value: String(value), checked: false }));
    const item = { inputs, dataset: { ...dataset }, querySelectorAll: () => inputs,
      querySelector: selector => inputs[FIELDS[source].indexOf(selector)] || null,
      getAttribute: name => name === 'data-gh-id' ? item.dataset.ghId || null : name === 'data-gh-sync' ? item.dataset.ghSync || null : null,
      remove() { rows[source].splice(rows[source].indexOf(item), 1); } };
    rows[source].push(item);
    return item;
  }
  const mount = (source, history, current) => {
    rows[source].length = 0;
    if (current) add(source, current, { locked: 'true' });
    for (const item of history || []) add(source, [Math.floor(item.ageMonths / 12), item.ageMonths % 12, item.height, item.weight],
      item.uid ? { measurementUid: item.uid } : {});
  };
  for (const [source, id] of [['advanced', 'advMeasurements'], ['intake', 'intakeMeasurements']])
    elements.set(id, { id, querySelectorAll: selector => selector.includes('data-gh') ? [] : [...rows[source]], style: {}, dataset: {} });
  for (const [id, value] of Object.entries({ name: '', age: '', ageMonths: '', sex: '', weight: '', height: '', dobInput: '' }))
    elements.set(id, { id, value, type: 'number', dataset: {}, style: {}, addEventListener() {}, dispatchEvent() {}, setAttribute() {}, removeAttribute() {} });
  const document = { readyState: 'loading', documentElement: { classList: { contains: () => false } },
    getElementById: id => elements.get(id) || null, querySelector: () => null,
    querySelectorAll: selector => selector === '#intakeMeasurements .measure-row-intake' ? [...rows.intake]
      : selector === '#advMeasurements .measure-row' ? [...rows.advanced] : [],
    addEventListener() {}, removeEventListener() {}, dispatchEvent: () => true };
  frame.contentDocument = document;

  const vaultSession = Object.freeze({}), writes = [];
  Object.assign(win, { document, sessionStorage: session, location: { pathname: '/index.html' }, console,
    VildaGrowthMode: { free: () => false, pro: () => true, pending: () => false }, VildaAuthUI: { isBootReady: () => true },
    VildaVault: { isUnlocked: () => true, getCurrentUser: () => ({ userId: 'fikcyjne-konto-w-tle' }),
      normalizePatientName: name => String(name || '').trim().toLowerCase(),
      captureSyncOperationSession: () => vaultSession, assertSyncOperationSession: token => token === vaultSession },
    VildaPersistence: { getStorage: () => ({}), readMainSession: () => clone(draft), readClcrSession: () => null,
      writeMainSession(value) { writes.push(clone(value)); return true; }, clearMainSession() {} },
    VildaGrowthHistory: loadBrowserScript('vilda_vault.js', { VildaGrowthMode: { free: () => false, pro: () => true, pending: () => false } }).VildaGrowthHistory,
    VildaDobAge: { restorePending: () => false, readISO: () => null },
    setTimeout: () => 0, clearTimeout() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent() {},
    Event: class { constructor(type) { this.type = type; } },
    vildaCancelIntakeRestoreCalculation: vi.fn(), debouncedIntakeCalc: vi.fn(),
    _refreshAdvIntakeRowUi() {}, _updateIntakeFirstRowFromUserBasics: () => false, _pruneDuplicateCurrentHistoryRows: () => false,
    _pruneBlankAdvancedRows: () => false, _pruneBlankIntakeHistoryRows: () => false, _ensureAtLeastOneAdvancedHistoryRow: () => false,
    _isProtectedAdvancedHistoryRow: () => false, _isProtectedIntakeHistoryRow: () => false, _notifyAdvIntakeHistoryMutated() {},
    _syncAdvancedGrowthMeasurementsFromDom() {}, _getRawInputValue: input => String(input?.value || ''),
    _advRows: () => rows.advanced, _getIntakeHistoryRows: () => rows.intake.filter(item => item.dataset.locked !== 'true'),
    _getAdvIntakeSyncId: item => item?.dataset.advIntakeSyncId || '', _setAdvIntakeSyncId(item, id) { if (item) item.dataset.advIntakeSyncId = id; },
    _isAdvIntakeSyncSuspended: () => !!win.__vildaSuspendAdvIntakeSync,
    _runWithAdvIntakeSyncSuspended(callback) { const before = win.__vildaSuspendAdvIntakeSync; win.__vildaSuspendAdvIntakeSync = true;
      try { return callback(); } finally { win.__vildaSuspendAdvIntakeSync = before; } },
  });
  let id = 0;
  win._nextAdvIntakeSyncId = () => `para-w-tle-${++id}`;
  win.window = win;
  const context = vm.createContext(win);
  // Scripts see the global of the context. The shell must compare the same object.
  frame.contentWindow = vm.runInContext('globalThis', context);
  const run = name => vm.runInContext(zrodlo(name), context, { filename: name });
  vm.runInContext('let vildaGrowthHistoryRestoreState=null;', context);
  run('vilda_estimated_intake.js'); run('vilda_advanced_growth.js');
  // The real modules publish row builders and a calculation that need a browser DOM.
  Object.assign(win, { addAdvMeasurementRow: () => add('advanced'), intakeAddRow: () => add('intake'), calculateGrowthAdvanced: vi.fn() });
  for (const name of APP) vm.runInContext(funkcjaZ(appSrc, name), context, { filename: `app.js:${name}` });
  win.vildaEnsureAdvancedIntakePairing = win._pairAdvancedAndIntakeRowsByOrder;
  run('vilda_panel_pacjent.js'); run('vilda_data_import_export.js');
  const api = win.VildaDataImportExport;
  const options = { syncSharedUserDataFromLoadedData() {}, importTherapyPointsToAdvancedGrowth: importGh,
    rehydrateAdvancedFromState: given => mount('advanced', (given?.advancedGrowthData || win.advancedGrowthData)?.measurements),
    rehydrateIntakeFromState: (_pal, given) => mount('intake', given?.history ?? win.intakeHistory, [13, 5, 160.4, 47.6]) };
  const values = source => rows[source].filter(item => item.dataset.locked !== 'true')
    .map(item => { const [years, months, height, weight] = item.inputs.map(input => Number(input.value)); return [12 * years + months, height, weight]; });
  return { win, api, host, rows, writes, values,
    async restore() {
      const applied = api.restoreMainSessionIfAny({ ...options, applyLoadedData: (value, given) => api.applyLoadedData(value, { ...options, ...given }) });
      await settled();
      return applied;
    },
    load: value => api.applyLoadedData(clone(value), options),
    state: () => vm.runInContext('vildaGrowthHistoryRestoreState', context) };
}

// The GH import and the final registration follow in later microtasks.
const settled = () => new Promise(resolve => { setTimeout(resolve, 0); });
const values = list => list.map(item => [item.ageMonths, item.height, item.weight]);
function session({ growth, intake }) {
  return { version: 1, name: 'Fikcyjna Osoba W Tle', user: { sex: 'M', age: 13, ageMonths: 5, height: 160.4, weight: 47.6 },
    ...(growth ? { advanced: { data: { measurements: growth } } } : {}), ...(intake !== undefined ? { intake: { pal: '1.6', history: intake, estKcalPerDay: intake && 2409 } } : {}) };
}

describe('Start restored behind another pane keeps both histories of the draft', () => {
  const uid = age => `m-fikcyjny-${age}`;
  const marked = GROWTH.map(([age, height, weight]) => row(age, height, weight, uid(age)));
  const plain = GROWTH.map(item => row(...item));
  // A missing table is still filled from the other one, as in the visible Start.
  const DRAFTS = {
    'intake shorter, without identifiers': [plain, [plain[4]], []],
    'intake shorter, with identifiers': [marked, [marked[4]], [uid(150)]],
    'intake of equal length': [plain, [row(96, 129, 27), ...plain.slice(1)], []],
    'intake longer': [marked.slice(3), marked, [uid(144), uid(150)]],
    'no intake history': [plain, undefined, plain.map(() => undefined), plain],
    'no growth history': [undefined, plain, plain.map(() => undefined), plain],
  };
  const snapshot = h => ({ growth: h.values('advanced'), intake: h.values('intake').filter(([, height]) => height),
    present: h.state()?.presence, pairs: h.state()?.createdPairs.map(pair => [h.rows.advanced.indexOf(pair.advanced), h.rows.intake.indexOf(pair.intake), pair.uid]),
    links: h.rows.intake.filter(item => item.dataset.advIntakeSyncId).length });

  it.each(Object.entries(DRAFTS))('%s', async (_name, [growth, intake, pairs, copied]) => {
    const [visible, hidden] = ['start', 'docpro'].map(route => start({ draft: session({ growth, intake }), visible: route }));
    expect(hidden.win.VildaPanelPacjent.captureWriteAuthority()).toBeNull();
    expect(await visible.restore()).toBe(true);
    expect(await hidden.restore()).toBe(true);
    // DocPro repeats the pairing request with every measurement typed there.
    for (let i = 0; i < 2; i += 1) {
      const now = snapshot(hidden);
      expect(now).toEqual(snapshot(visible));
      expect(now).toMatchObject({ growth: values(growth ?? copied), intake: values((intake === undefined ? copied : intake) ?? []), links: pairs.length });
      expect(now.pairs.map(pair => pair[2])).toEqual(pairs);
      for (const h of [visible, hidden]) h.win.vildaEnsureAdvancedIntakePairing();
    }
    expect(hidden.win.__vildaSuspendAdvIntakeSync).toBe(false);
    // The registration is not a right to write.
    expect(hidden.api.saveMainSessionNow({ force: true })).toBe(false);
    expect(hidden.writes).toEqual([]);
  });

  // Exception: DocPro cannot save a visit while the hidden intake table is empty, so an empty
  // history keeps the working copy that Start made there before.
  it.each([[null], [[]]])('an empty intake history (%j) keeps the working copy of the growth table', async intake => {
    const h = start({ draft: session({ growth: marked, intake }) });
    expect(await h.restore()).toBe(true);
    for (let i = 0; i < 2; i += 1) {
      expect(h.values('advanced')).toEqual(values(marked));
      expect(h.values('intake')).toEqual(values(marked));
      expect(h.rows.intake.filter(item => item.dataset.measurementUid).map(item => item.dataset.measurementUid)).toEqual(marked.map(item => item.uid));
      h.win.vildaEnsureAdvancedIntakePairing();
    }
    expect(h.writes).toEqual([]);
  });

  // The working copy is for the background only. On screen an empty history stays as the doctor left it.
  it.each([[null], [[]]])('visible Start keeps an empty intake history (%j) empty', async intake => {
    const h = start({ draft: session({ growth: marked, intake }), visible: 'start' });
    expect(await h.restore()).toBe(true);
    h.win.vildaEnsureAdvancedIntakePairing();
    expect(h.state().presence).toMatchObject({ advanced: true, intake: true });
    expect(h.values('advanced')).toEqual(values(marked));
    expect(h.values('intake').filter(([, height]) => height)).toEqual([]);
  });

  // Only the replay of the session draft of the patient of this tab registers without the right to write.
  it.each([
    ['another patient of this tab', h => { h.win.lastLoadedData = {}; h.win.sessionStorage.setItem('vildaCurrentPatientId', 'fikcyjny-inny'); return h.restore(); }],
    ['a plan that is not confirmed', h => { h.win.VildaGrowthMode.pending = () => true; return h.restore(); }],
    ['a load outside the session draft', h => h.load(session({ growth: plain, intake: [plain[4]] }))],
  ])('hidden Start registers nothing for %s', async (_name, act) => {
    const h = start({ draft: session({ growth: plain, intake: [plain[4]] }) });
    await act(h);
    expect(h.state()).toBeNull();
    expect(h.writes).toEqual([]);
  });

  it('a vault session that changes during the GH import still ends the hidden replay', async () => {
    let finish;
    const h = start({ draft: session({ growth: plain, intake: [plain[4]] }), importGh: () => new Promise(resolve => { finish = resolve; }) });
    expect(await h.restore()).toBe(true);
    expect(h.win.__vildaSuspendAdvIntakeSync).toBe(true);
    h.win.VildaVault.assertSyncOperationSession = () => { throw new Error('SESSION_CHANGED'); };
    finish();
    await settled();
    expect(h.win.__vildaSuspendAdvIntakeSync).toBe(false);
    expect(h.win.__vildaSuspendGrowthHistoryCrossSync).toBeFalsy();
    expect(h.writes).toEqual([]);
  });

  it('a late GH import of the hidden replay does not complete a later load', async () => {
    const finish = [];
    const h = start({ draft: session({ growth: plain, intake: [plain[4]] }), importGh: () => new Promise(resolve => { finish.push(resolve); }) });
    expect(await h.restore()).toBe(true);
    h.host.shell.navigate('start');
    expect(h.load(session({ growth: marked, intake: [marked[3]] }))).toBe(true);
    const later = h.state();
    for (const loading of [true, false]) {
      expect(later.loading).toBe(true);
      finish.shift()();
      await settled();
      expect(h.state()).toBe(later);
      expect(later.loading).toBe(loading);
      expect(h.values('advanced')).toEqual(values(marked));
      expect(h.values('intake')).toEqual(values([marked[3]]));
    }
    expect(h.win.__vildaSuspendAdvIntakeSync).toBe(false);
  });
});
