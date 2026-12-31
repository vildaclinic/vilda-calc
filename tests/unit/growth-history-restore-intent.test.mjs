import vm from 'node:vm';
import { describe, expect, it, vi } from 'vitest';
import { appSrc, funkcjaZ, zrodlo } from '../support/silnik-bmi.mjs';

function harness({ pro = false } = {}) {
  const scope = { owner: 'fictional-owner', patient: 'fictional-patient', apply: 3, generation: 1 };
  const tokenGenerations = new WeakMap();
  const vault = {
    getCurrentUser: () => ({ userId: scope.owner }), isUnlocked: () => true,
    captureSyncOperationSession() { const token = Object.freeze({}); tokenGenerations.set(token, scope.generation); return token; },
    assertSyncOperationSession(token) {
      if (tokenGenerations.get(token) !== scope.generation) throw new Error('SESSION_CHANGED');
      return true;
    },
  };
  const elements = new Map();
  const rows = { advanced: [], basic: [], intake: [] };
  const containerIds = { advanced: 'advMeasurements', basic: 'basicGrowthMeasurements', intake: 'intakeMeasurements' };
  for (const source of Object.keys(rows)) elements.set(containerIds[source], { querySelectorAll: () => rows[source] });
  for (const [id, value] of Object.entries({ age: '13', ageMonths: '4', sex: 'M', weight: '', height: '' })) elements.set(id, { value });
  function add(source, values, metadata = {}) {
    const inputs = values.map((value, i) => ({ className: `field-${i}`, type: 'number', value, checked: false }));
    const selectors = { advanced: ['.adv-age-years', '.adv-age-months', '.adv-height', '.adv-weight'],
      basic: ['.bg-age-years', '.bg-age-months', '.bg-height', '.bg-weight'],
      intake: ['.intake-ageY', '.intake-ageM', '.intake-ht', '.intake-wt'] };
    const row = { inputs, dataset: { ...metadata }, querySelectorAll: () => inputs,
      querySelector(selector) { return inputs[selectors[source].indexOf(selector)] || null; },
      remove() { const index = rows[source].indexOf(this); if (index >= 0) rows[source].splice(index, 1); },
      getAttribute(name) { return name === 'data-gh-id' ? this.dataset.ghId || null : name === 'data-gh-sync' ? this.dataset.ghSync || null : null; } };
    rows[source].push(row); return row;
  }
  const win = {
    document: { getElementById: id => elements.get(id) || null,
      querySelectorAll: selector => selector === '#intakeMeasurements .measure-row-intake' ? rows.intake :
        selector === '#advMeasurements .measure-row' ? rows.advanced : [] },
    sessionStorage: { getItem: key => key === 'vildaLoadChoiceV1' ? 'restore' : scope.patient }, VildaVault: vault,
    VildaDataImportExport: { getApplyLoadedDataSequence: () => scope.apply },
    _refreshAdvIntakeRowUi: vi.fn(),
    vildaCancelIntakeRestoreCalculation: vi.fn(),
    _pairAdvancedAndIntakeRowsByOrderUntracked: vi.fn(() => ({ paired: true, mutated: true })),
  };
  win.window = win; win.globalThis = win;
  const context = vm.createContext(win);
  vm.runInContext(zrodlo('vilda_estimated_intake.js'), context);
  vm.runInContext('let vildaGrowthHistoryRestoreState=null;', context);
  for (const name of ['vildaReadIntakeUserResetBasis', 'vildaSameIntakeUserResetBasis',
    'vildaReadGrowthHistoryOwner', 'vildaCurrentGrowthHistoryRestore',
    'vildaManualGrowthHistoryRow', 'vildaSameGrowthHistoryMeasurement', 'vildaBindRestoredMeasurementPairs',
    'vildaHasGrowthHistoryPairConflict', 'vildaBeginGrowthHistoryRestore', 'vildaCommitGrowthHistoryRestore',
    'vildaShouldPreserveRestoredGrowthSync',
    'vildaAdoptGrowthHistoryAcceptedLoadScope',
    'vildaCopyVerifiedSaveReceipt', 'vildaAdoptGrowthHistorySaveScope', 'vildaHandleGrowthHistorySaved',
    '_intkRows', '_intakeRowHasAnyData', '_advRowHasAnyData', '_rowHasAnyData', '_ensureAtLeastOneIntakeHistoryRow',
    'vildaGrowthRowMeasurement', 'vildaEmptyGrowthHistoryRow', 'vildaNoteEmptyGrowthHistoryRows', 'vildaPairFirstGrowthHistoryEntry', '_pairAdvancedAndIntakeRowsByOrder']) {
    vm.runInContext(funkcjaZ(appSrc, name), context, { filename: `app.js:${name}` });
  }
  // A PRO document has no loader for Free. Even a late script execution
  // cannot install a synchronization hook or touch either table.
  win.document.currentScript = {};
  vm.runInContext(zrodlo('growth-basic-module.js'), context);
  win.calculateGrowthAdvanced = vi.fn();
  let nextId = 0;
  Object.assign(win, {
    _advRows: () => rows.advanced, _getIntakeHistoryRows: () => rows.intake.filter(row => row.dataset.locked !== 'true'),
    _getAdvIntakeSyncId: row => row?.dataset.advIntakeSyncId || '',
    _setAdvIntakeSyncId: (row, id) => { row.dataset.advIntakeSyncId = id; },
    _nextAdvIntakeSyncId: () => `new-native-pair-${++nextId}`,
    _runWithAdvIntakeSyncSuspended: callback => callback(), _isAdvIntakeSyncSuspended: () => false,
    _callAdvIntakeHelper: (_name, _args, fallback) => fallback(),
    _getAdvIntakeHelperOptions: () => ({}), _getAdvIntakeRowOperationOptions: options => options,
    _getAdvIntakePairingOptions: () => ({}),
    _getAdvIntakeHandlerOptions: () => ({}), _getRawInputValue: input => String(input?.value || ''),
    _isProtectedAdvancedHistoryRow: () => false, _isProtectedIntakeHistoryRow: () => false,
    _syncAdvancedGrowthMeasurementsFromDom() {}, _notifyAdvIntakeHistoryMutated() {},
    addAdvMeasurementRow: vi.fn(() => add('advanced', ['', '', '', ''])),
    intakeAddRow: vi.fn(() => add('intake', ['', '', '', ''])), debouncedIntakeCalc: vi.fn(),
  });
  for (const name of ['vildaFindCreatedGrowthHistoryPair', 'vildaCanSyncCreatedGrowthHistoryRow', 'vildaCreateOwnedGrowthHistoryPair',
    'vildaPlanGrowthHistoryCopies', 'vildaLinkGrowthHistoryCopies', 'vildaReleaseGrowthHistoryCopy',
    '_findAdvRowBySyncId', '_findIntakeHistoryRowBySyncId', '_syncAdvRowToIntake', '_syncIntakeRowToAdv',
    'handleAdvancedMeasurementAdd', '_handleAdvancedMeasurementAddUntracked', 'handleIntakeHistoryAdd',
    '_handleIntakeHistoryAddUntracked', 'handleAdvancedMeasurementRowRemove', 'handleIntakeHistoryRowRemove']) {
    vm.runInContext(funkcjaZ(appSrc, name), context, { filename: `app.js:${name}` });
  }
  if (pro) {
    // The fallback copies values without checking observation identity. Exercise
    // the actual PRO adapter for backfill, edits and removal of restored rows.
    win.VildaGrowthMode = { pro: () => true, free: () => false, pending: () => false };
    vm.runInContext(zrodlo('vilda_advanced_growth.js'), context);
    for (const name of ['_updateIntakeFirstRowFromUserBasics', '_pruneDuplicateCurrentHistoryRows',
      '_pruneBlankAdvancedRows', '_pruneBlankIntakeHistoryRows', '_ensureAtLeastOneAdvancedHistoryRow']) {
      win[name] = vi.fn();
    }
    for (const name of ['getVildaAdvancedGrowthAdapter', '_callAdvIntakeHelper', '_getAdvIntakeHelperOptions',
      '_getAdvIntakeRowOperationOptions', '_getAdvIntakePairingOptions', '_getAdvIntakeHandlerOptions',
      '_backfillIntakeRowFromAdv', '_backfillAdvRowFromIntake', '_pairAdvancedAndIntakeRowsByOrderUntracked']) {
      vm.runInContext(funkcjaZ(appSrc, name), context, { filename: `app.js:${name}` });
    }
  }
  const originalAdvanced = add('advanced', ['10', '0', '141', '33', '9', 'Fikcyjna adnotacja']);
  const originalBasic = add('basic', ['8', '6', '131.7', '29.1']);
  const originalIntake = add('intake', ['12', '6', '156.2', '44.4']);
  function begin(presence = { advanced: true, basic: true, intake: true }) { return win.vildaBeginGrowthHistoryRestore(presence); }
  function commit(token) { return win.vildaCommitGrowthHistoryRestore(token); }
  return { win, scope, rows, elements, add, begin, commit, originalAdvanced, originalBasic, originalIntake };
}

describe('PRO measurement identity across restored histories', () => {
  const values = ['8', '6', '131.7', '29.1'];
  const uid = 'fictional-observation';

  function prepareRows() {
    const h = harness({ pro: true });
    const pair = { advanced: h.originalAdvanced, intake: h.originalIntake };
    for (const row of Object.values(pair)) values.forEach((value, i) => { row.inputs[i].value = value; });
    function edit(side, weight) {
      const row = pair[side];
      // Both editors allocate the UID on the first explicit edit of a legacy row.
      row.dataset.measurementUid ||= uid;
      row.inputs[3].value = weight;
      if (side === 'advanced') h.win._syncAdvRowToIntake(row);
      else h.win._syncIntakeRowToAdv(row);
    }
    function remove(side) {
      return side === 'advanced' ? h.win.handleAdvancedMeasurementRowRemove(pair.advanced)
        : h.win.handleIntakeHistoryRowRemove(pair.intake);
    }
    return { ...h, pair, edit, remove };
  }

  function restoreMirror(mirror, date) {
    const h = prepareRows(), source = mirror === 'intake' ? 'advanced' : 'intake';
    if (date) h.pair[source].dataset.measurementDate = date;
    h.pair[mirror].inputs.forEach(input => { input.value = ''; });
    const token = h.begin({ [source]: true });
    expect(h.win._pairAdvancedAndIntakeRowsByOrder().paired).toBe(true);
    expect(h.commit(token)).toBe(true);
    expect(h.pair[mirror].inputs.slice(0, 4).map(input => input.value)).toEqual(values);
    expect(h.pair[mirror].dataset.measurementDate).toBe(date);
    for (const row of Object.values(h.pair)) expect(row.dataset.measurementUid).toBeUndefined();
    return { ...h, source };
  }

  it.each(['advanced', 'intake'])('accepts a first correction in the %s mirror of a pre-UID visit', mirror => {
    const h = restoreMirror(mirror);
    h.edit(mirror, '20');
    expect(h.pair[h.source].inputs[3].value).toBe('20');
    expect(h.pair[h.source].dataset.measurementUid).toBe(uid);
    h.edit(h.source, '21');
    expect(h.pair[mirror].inputs[3].value).toBe('21');
    for (const side of ['advanced', 'intake']) expect(h.rows[side]).toEqual([h.pair[side]]);
    expect(h.win.vildaHasGrowthHistoryPairConflict()).toBe(false);
    expect(h.remove(mirror)).toBe(true);
    for (const side of ['advanced', 'intake']) expect(h.rows[side]).not.toContain(h.pair[side]);
    expect(h.win.vildaHasGrowthHistoryPairConflict()).toBe(false);
  });

  it.each(['advanced', 'intake'])('keeps a dated legacy pair safe after a UID changes in %s', mirror => {
    const h = restoreMirror(mirror, '2025-01-02');
    h.edit(mirror, '20');
    expect(h.pair[h.source].inputs[3].value).toBe('20');
    expect(h.win.vildaHasGrowthHistoryPairConflict()).toBe(false);
    h.pair[mirror].dataset.measurementUid = 'changed-fictional-observation';
    expect(h.win.vildaHasGrowthHistoryPairConflict()).toBe(true);
    expect(h.remove(mirror)).toBe(true);
    expect(h.rows[h.source]).toContain(h.pair[h.source]);
  });

  it('propagates a date-only correction from the advanced editor on a dated pre-UID visit', () => {
    const h = restoreMirror('advanced', '2025-01-02');
    h.pair.advanced.dataset.measurementDate = '2025-01-03';
    h.edit('advanced', '29.1');
    expect(h.pair.intake.dataset.measurementDate).toBe('2025-01-03');
    expect(h.pair.intake.dataset.measurementUid).toBe(uid);
    expect(h.win.vildaHasGrowthHistoryPairConflict()).toBe(false);
  });

  it.each(['advanced', 'intake'])('links two restored histories by unique UID for %s edits and deletion', source => {
    const h = prepareRows(), target = source === 'advanced' ? 'intake' : 'advanced';
    for (const row of Object.values(h.pair)) row.dataset.measurementUid = uid;
    // Older intake copies may omit the visit provenance retained in growth.
    h.pair.advanced.dataset.visitId = 'prior-visit';
    const otherAdvanced = h.add('advanced', values, { measurementUid: 'other-fictional-observation' });
    const otherIntake = h.add('intake', values, { measurementUid: 'other-fictional-observation' });
    h.rows.intake.reverse();
    expect(h.commit(h.begin())).toBe(true);
    h.edit(source, '20');
    expect(h.pair[target].inputs[3].value).toBe('20');
    h.edit(target, '21');
    expect(h.pair[source].inputs[3].value).toBe('21');
    expect(h.pair.advanced.inputs[5].value).toBe('Fikcyjna adnotacja');
    expect(h.win.vildaHasGrowthHistoryPairConflict()).toBe(false);
    expect(h.remove(source)).toBe(true);
    expect(h.rows.advanced).toEqual([otherAdvanced]);
    expect(h.rows.intake).toEqual([otherIntake]);
    for (const row of [otherAdvanced, otherIntake]) expect(row.inputs[3].value).toBe('29.1');
    expect(h.win.vildaHasGrowthHistoryPairConflict()).toBe(false);
  });

  // A GH point taken from the measurement repeats its UID, but keeps its own values once the measurement is corrected.
  it.each(['advanced', 'intake'])('rows of a GH point with the same UID do not separate the reopened pair, edited in %s', source => {
    const h = prepareRows(), target = source === 'advanced' ? 'intake' : 'advanced';
    for (const row of Object.values(h.pair)) row.dataset.measurementUid = uid;
    const gh = ['advanced', 'intake'].map(side => h.add(side, ['8', '6', '132', '30'], { measurementUid: uid, ghId: 'fictional-gh', ghSync: 'true' }));
    expect(h.commit(h.begin())).toBe(true);
    h.edit(source, '20');
    expect(h.pair[target].inputs[3].value).toBe('20');
    expect(gh.map(row => row.inputs[3].value)).toEqual(['30', '30']);
    expect(h.win.vildaHasGrowthHistoryPairConflict()).toBe(false);
    expect(h.remove(source)).toBe(true);
    for (const side of ['advanced', 'intake']) expect(h.rows[side]).toEqual([gh[side === 'advanced' ? 0 : 1]]);
  });

  it.each([
    ['different UID', h => { h.pair.advanced.dataset.measurementUid = 'another-fictional-observation'; }],
    ['duplicate in advanced', h => h.add('advanced', values, { measurementUid: uid })],
    ['duplicate in intake', h => h.add('intake', values, { measurementUid: uid })],
    ['therapy without ghId', h => { h.pair.intake.dataset.ghSync = 'true'; }],
    ['different date', h => { h.pair.advanced.dataset.measurementDate = '2025-01-02'; }],
    ['different visit', h => { h.pair.intake.dataset.visitId = 'first-visit'; h.pair.advanced.dataset.visitId = 'other-fictional-visit'; }],
    ['different snapshot', h => { h.pair.intake.dataset.snapshotId = 'first-snapshot'; h.pair.advanced.dataset.snapshotId = 'other-fictional-snapshot'; }],
    ['different height', h => { h.pair.advanced.inputs[2].value = '130'; }],
    ['changed UID after restore', null, h => { h.pair.advanced.dataset.measurementUid = 'changed-fictional-observation'; }],
    ['duplicate after restore', null, h => h.add('advanced', values, { measurementUid: uid })],
  ])(
    'does not propagate an edit or deletion to an independent measurement (%s)', (_reason, before, after) => {
      const h = prepareRows();
      for (const row of Object.values(h.pair)) {
        row.dataset.measurementUid = uid;
        row.dataset.advIntakeSyncId = 'old-order-pair';
      }
      before?.(h);
      expect(h.commit(h.begin())).toBe(true);
      after?.(h);
      const independent = [...h.rows.advanced];
      h.edit('intake', '20');
      for (const row of independent) expect(row.inputs[3].value).toBe('29.1');
      expect(h.remove('intake')).toBe(true);
      expect(h.rows.intake).not.toContain(h.pair.intake);
      expect(h.rows.advanced).toEqual(independent);
    },
  );

  it.each(['advanced', 'intake'])('detects an unsynced correction or lost %s copy before save', side => {
    const h = prepareRows();
    for (const row of Object.values(h.pair)) row.dataset.measurementUid = uid;
    expect(h.commit(h.begin())).toBe(true);
    expect(h.win.vildaHasGrowthHistoryPairConflict()).toBe(false);
    h.pair[side].inputs[3].value = '20';
    expect(h.win.vildaHasGrowthHistoryPairConflict()).toBe(true);
    h.edit(side, '20');
    expect(h.win.vildaHasGrowthHistoryPairConflict()).toBe(false);
    h.pair[side].remove();
    expect(h.win.vildaHasGrowthHistoryPairConflict()).toBe(true);
  });
});

// A changed age, sex, weight or height makes the old estimate stale. The rows of the intake card belong to the open
// visit, so they stay: a save would otherwise store the visit without them. Real change handler, reset and save check.
describe('the intake history of an open visit after a change of the current data', () => {
  const values = ['8', '6', '131.7', '29.1'];
  const unsaved = { mode: 'new', visitId: 'visit-A', snapshotId: null, sourceSnapshotId: null };
  const saved = { ...unsaved, sourceSnapshotId: 'record-A' };
  const edited = { ...saved, mode: 'edit', snapshotId: 'record-A' };
  const browse = { mode: 'browse', visitId: null, snapshotId: null, sourceSnapshotId: null };
  function open(encounter, { linked = true, restored = true } = {}) {
    const h = harness({ pro: true }), { win, rows, elements } = h, plan = { mode: 'pro' }, listeners = [];
    const visit = { patientId: h.scope.patient, visitId: 'visit-A' };
    for (const id of ['age', 'ageMonths', 'sex', 'weight', 'height']) {
      elements.set(id, { id, value: elements.get(id).value, addEventListener: (_type, listener) => listeners.push([id, listener]) });
    }
    Object.assign(win, {
      // The growth module replaces these two with rows of the real document.
      addAdvMeasurementRow: () => h.add('advanced', ['', '', '', '']), intakeAddRow: () => h.add('intake', ['', '', '', '']),
      vildaAppClearHtml: element => { if (element === elements.get('intakeMeasurements')) rows.intake.length = 0; },
      clearIntakeResultsAlertState() {}, clearEstimatedIntakeWindowState: vi.fn(),
      VildaGrowthMode: { pro: () => plan.mode === 'pro', free: () => plan.mode === 'free', pending: () => plan.mode === 'pending' },
      VildaHomeEncounter: { state: () => encounter }, VildaVisitContext: { capture: () => visit },
    });
    Object.assign(win.document, { addEventListener() {}, querySelector: () => null });
    vm.runInContext('let vildaIntakeUserResetBasis=null, intakeAutofilledOnce=false;', win);
    for (const name of ['vildaRememberIntakeUserResetBasis', 'shouldSuspendIntakeUserReset', 'resetIntakeCard',
      'vildaIntakeFormHasChosenVisit', 'vildaIntakeFormSavedHere', 'vildaIntakeFormIsNewMeasurement',
      'vildaIntakeBasisMonths', 'vildaIntakeRowMonths', 'wireAutosyncIntakeWithUserData']) {
      vm.runInContext(funkcjaZ(appSrc, name), win, { filename: `app.js:${name}` });
    }
    win.wireAutosyncIntakeWithUserData();
    rows.advanced.length = 0; rows.intake.length = 0;
    const own = linked ? { measurementUid: 'm-1' } : {};
    const row = h.add('advanced', [...values, '', ''], own), copy = h.add('intake', values, own);
    if (restored) expect(h.commit(h.begin())).toBe(true);
    expect(win.vildaCurrentGrowthHistoryRestore()?.createdPairs.length).toBe(restored ? Number(linked) : undefined);
    expect(win.vildaHasGrowthHistoryPairConflict()).toBe(false);
    function change(id, value) {
      const field = elements.get(id);
      field.value = value;
      for (const [target, listener] of listeners) if (target === id) listener({ target: field });
    }
    return { ...h, row, copy, plan, visit, change, conflict: () => win.vildaHasGrowthHistoryPairConflict() };
  }
  const fields = [['age', '14'], ['ageMonths', '7'], ['sex', 'F'], ['weight', '40'], ['height', '150']];

  it.each(fields)('stays in both histories after a change of %s, linked or not', (field, value) => {
    for (const encounter of [unsaved, saved, edited]) for (const linked of [true, false]) {
      const h = open(encounter, { linked });
      h.change(field, value);
      expect([h.rows.advanced, h.rows.intake]).toEqual([[h.row], [h.copy]]);
      expect(h.win.clearEstimatedIntakeWindowState).toHaveBeenCalledOnce();
      expect(h.conflict()).toBe(false);
      // A linked pair that stays is still compared before a save.
      h.copy.inputs[3].value = '30';
      h.change('weight', '41');
      expect(h.conflict()).toBe(linked);
    }
  });

  it.each(fields.slice(0, 3))('stays after a change of %s while the PRO plan is being confirmed again', (field, value) => {
    for (const linked of [true, false]) {
      const h = open(edited, { linked });
      h.plan.mode = 'pending';
      h.change(field, value);
      h.plan.mode = 'pro';
      expect([h.rows.advanced, h.rows.intake]).toEqual([[h.row], [h.copy]]);
      expect(h.conflict()).toBe(false);
    }
  });

  it('stays in the first visit of a patient saved a moment ago, without a restored record', () => {
    const h = open(unsaved, { linked: false, restored: false });
    h.change('age', '14');
    expect(h.rows.intake).toEqual([h.copy]);
  });

  it.each([['age', '14'], ['sex', 'F']])('is cleared by a weight entry when %s changed without its own event', (field, value) => {
    const h = open(edited, { linked: false });
    h.elements.get(field).value = value;
    h.change('weight', '40');
    expect(h.rows.intake).toEqual([]);
    expect(h.rows.advanced).toEqual([h.row]);
  });

  it.each(fields.slice(3))('Free: stays after a change of %s only while the loaded record is the open one', (field, value) => {
    for (const stale of [false, true]) {
      const h = open(browse, { linked: false });
      h.plan.mode = 'free';
      if (stale) {
        h.scope.patient = 'fictional-other';
        h.win.vildaRememberIntakeUserResetBasis();
      }
      h.change(field, value);
      expect([h.rows.advanced, h.rows.intake]).toEqual([[h.row], stale ? [] : [h.copy]]);
    }
  });

  it('keeps an added blank row in both tables, so it does not block the save', () => {
    const h = open(saved);
    h.win.handleAdvancedMeasurementRowRemove(h.row);
    h.win.handleAdvancedMeasurementAdd();
    const [growth, intake] = [[...h.rows.advanced], [...h.rows.intake]];
    expect(growth.length).toBeGreaterThan(0);
    expect(intake).toHaveLength(growth.length);
    h.change('age', '14');
    expect([h.rows.advanced, h.rows.intake]).toEqual([growth, intake]);
    expect(h.conflict()).toBe(false);
  });

  it.each([
    ['Free', edited, h => { h.plan.mode = 'free'; }],
    ['no open visit', browse, () => {}],
    ['another visit', edited, h => { h.visit.visitId = 'visit-B'; }],
    ['another patient', edited, h => { h.visit.patientId = 'fictional-other'; }],
    ['another saved version', { ...edited, snapshotId: 'record-B' }, () => {}],
    ['a correction without its saved visit', { ...edited, snapshotId: null, sourceSnapshotId: null }, () => {}],
  ])('is still cleared outside the open PRO visit: %s', (_name, encounter, prepare) => {
    const h = open(encounter);
    prepare(h);
    h.change('age', '14');
    expect(h.rows.intake).toEqual([]);
    expect(h.rows.advanced).toEqual([h.row]);
    // The halves differ now. The saved visit keeps its measurements, because the save is refused.
    h.plan.mode = 'pro';
    expect(h.conflict()).toBe(true);
  });
});

// K13 (owner decisions K13 1–10 and K13-5 1–4): the Gabinet growth window joins a corrected or removed row with its
// only intake copy. Every other caller keeps the rule that equal measurements prove nothing.
describe('K13: correction of a row with an unmarked intake copy', () => {
  const values = ['9', '0', '135', '29.9'], next = [108, 135, 31, ''];
  function visit({ advanced = {}, intake = {}, copy = values, presence, more } = {}) {
    const test = harness({ pro: true });
    test.rows.advanced.length = 0; test.rows.intake.length = 0;
    const row = test.add('advanced', [...values, '', ''], advanced), twin = test.add('intake', copy, intake);
    more?.(test);
    test.commit(test.begin(presence));
    return { ...test, row, twin, plan: (value = next) => test.win.vildaPlanGrowthHistoryCopies([[row, value]])[0].kind,
      link: (value = next) => test.win.vildaLinkGrowthHistoryCopies([[row, value]]) };
  }
  const weights = test => [...test.rows.advanced, ...test.rows.intake].map(row => row.inputs[3].value);
  function correct({ win, row }, value = '31') {
    row.dataset.measurementUid = 'fictional-new-uid'; row.inputs[3].value = value; win._syncAdvRowToIntake(row);
  }

  it('only planning changes nothing; joining carries the value and one identifier both ways', () => {
    const test = visit();
    expect(test.plan()).toBe('copy');
    correct(test);
    expect(weights(test)).toEqual(['31', '29.9']);
    test.row.inputs[3].value = '29.9'; delete test.row.dataset.measurementUid;
    test.link(); correct(test);
    expect(weights(test).map(Number)).toEqual([31, 31]);
    expect(test.twin.dataset.measurementUid).toBe('fictional-new-uid');
    expect(test.win.vildaHasGrowthHistoryPairConflict()).toBe(false);
    expect(test.plan([108, 135, 32, ''])).toBe('paired');
    test.twin.inputs[3].value = '32'; test.win._syncIntakeRowToAdv(test.twin);
    expect(weights(test).map(Number)).toEqual([32, 32]);
  });
  it('a dated row gives its day and identifier to the copy', () => {
    const test = visit({ advanced: { measurementUid: 'm-visit-1', measurementDate: '2026-12-03' } });
    test.link([108, 135, 31, '2026-12-03']);
    test.row.inputs[3].value = '31'; test.win._syncAdvRowToIntake(test.row);
    expect(test.twin.dataset).toMatchObject({ measurementUid: 'm-visit-1', measurementDate: '2026-12-03' });
    expect(Number(test.twin.inputs[3].value)).toBe(31);
  });
  it.each([
    ['height and mass differ by at most 0.05', { copy: ['9', '0', '135.05', '29.95'] }, 'copy'],
    ['mass differs by more', { copy: ['9', '0', '135', '29.96'] }, 'none'],
    ['another age', { copy: ['9', '1', '135', '29.9'] }, 'none'],
    ['the copy has no mass', { copy: ['9', '0', '135', ''] }, 'none'],
    ['the copy has another identifier', { intake: { measurementUid: 'fictional-other' } }, 'none'],
    ['the copy has a day the row lacks', { intake: { measurementDate: '2022-06-17' } }, 'none'],
    ['the days differ', { advanced: { measurementDate: '2022-06-18' }, intake: { measurementDate: '2022-06-17' } }, 'none'],
    ['the visits differ', { advanced: { visitId: 'a' }, intake: { visitId: 'b' } }, 'none'],
    ['the copy belongs to a GH point', { intake: { ghId: 'gh-1', ghSync: 'true' } }, 'several'],
    ['the only equal row is the open visit measurement', { intake: { locked: 'true' } }, 'none'],
    ['two intake measurements at this age', { more: test => test.add('intake', ['9', '0', '134', '29']) }, 'several'],
    ['two growth rows with this measurement', { more: test => test.add('advanced', [...values, '', '']) }, 'several'],
    ['a GH point with this measurement', { more: test => test.add('advanced', [...values, '', ''], { ghId: 'gh-1', ghSync: 'true' }) }, 'several'],
    ['a GH point hidden behind the equal manual row', { more: test => { test.win.ghTherapyPoints = [{ id: 'gh-1', ageYears: 9, ageMonths: 0, height: 135, weight: 29.9 }]; } }, 'several'],
    ['a GH point with another mass', { more: test => { test.win.ghTherapyPoints = [{ id: 'gh-1', ageYears: 9, ageMonths: 0, height: 135, weight: 30 }]; } }, 'copy'],
    ['a fraction of a month', { advanced: {}, more: test => { test.rows.advanced[0].inputs[1].value = '0.4'; } }, 'none'],
  ])('%s: %o', (_name, options, kind) => { expect(visit(options).plan()).toBe(kind); });
  it('bone age only, cleared height or mass, a GH row and Free leave the history alone', () => {
    const test = visit();
    expect(test.plan([108, 135, 29.9, ''])).toBe('none');
    expect(test.plan([108, 0, 31, ''])).toBe('none');
    expect(test.plan([108, 135, 0, ''])).toBe('none');
    test.row.dataset.ghId = 'gh-1';
    expect(test.plan()).toBe('none');
    delete test.row.dataset.ghId;
    test.win.VildaGrowthMode = { pro: () => false };
    expect(test.plan()).toBe('none');
  });
  it('a measurement at birth (age 0) is complete; a row without age is not', () => {
    const birth = ['0', '0', '135', '29.9'], young = { copy: birth, more: t => { t.rows.advanced[0].inputs[0].value = '0'; } };
    const test = visit(young);
    expect(test.plan([0, 135, 31, ''])).toBe('copy');
    test.link([0, 135, 31, '']); correct(test);
    expect(weights(test).map(Number)).toEqual([31, 31]);
    expect(test.plan(null)).toBe('paired');
    const moved = visit();
    expect(moved.plan([0, 135, 29.9, ''])).toBe('copy');
    const ageless = visit({ copy: ['', '', '135', '29.9'], more: t => { t.rows.advanced[0].inputs[0].value = t.rows.advanced[0].inputs[1].value = ''; } });
    expect(ageless.plan([null, 135, 31, ''])).toBe('none');
    expect(ageless.plan([108, 135, 29.9, ''])).toBe('none');
  });
  it('rows joined without two saved histories (first visit) also announce what follows them', () => {
    for (const presence of [{ advanced: false, basic: false, intake: false }, { advanced: true, basic: false, intake: false }]) {
      const test = visit({ presence });
      expect(test.plan()).toBe('none');
      test.row.dataset.advIntakeSyncId = test.twin.dataset.advIntakeSyncId = 'fictional-live-pair';
      // Without a shared identifier the correction stays in its row, but a removal takes both.
      expect([test.plan(), test.plan(null)]).toEqual(['none', 'paired']);
      correct(test);
      expect(weights(test).map(Number)).toEqual([31, 29.9]);
      test.row.inputs[3].value = '29.9';
      test.row.dataset.measurementUid = test.twin.dataset.measurementUid = 'fictional-new-uid';
      expect(test.plan()).toBe('paired');
      expect(test.plan(null)).toBe('paired');
      expect(test.plan([108, 135, 29.9, ''])).toBe('none');
      test.link(); correct(test);
      expect(weights(test).map(Number)).toEqual([31, 31]);
      test.row.inputs[3].value = '';
      expect(test.plan([108, 136, 0, '']), 'no complete measurement before or after').toBe('none');
    }
  });
  it('a joined row whose measurement a GH point also has leaves the copy to that point', () => {
    for (const next of [[108, 135, 31, ''], null]) {
      const test = visit(); test.link(); correct(test, '30');
      test.win.ghTherapyPoints = [{ id: 'gh-1', ageYears: 9, ageMonths: 0, height: 135, weight: 30 }];
      expect(test.plan(next)).toBe('several');
      test.link(next);
      if (next) { test.row.inputs[3].value = '31'; test.win._syncAdvRowToIntake(test.row); } else test.win.handleAdvancedMeasurementRowRemove(test.row);
      expect(test.rows.intake).toEqual([test.twin]);
      expect(Number(test.twin.inputs[3].value)).toBe(30);
      expect(test.twin.dataset).toEqual({});
      expect(test.win.vildaHasGrowthHistoryPairConflict()).toBe(false);
    }
  });
  it('removal of the row removes its joined copy and no other', () => {
    const test = visit({ more: t => t.add('intake', ['10', '0', '141', '33']) });
    expect(test.plan(null)).toBe('copy');
    test.link(null);
    test.win.handleAdvancedMeasurementRowRemove(test.row);
    expect(test.rows.intake.map(row => row.inputs[0].value)).toEqual(['10']);
  });
  it('a corrected age that already has this measurement keeps one row there', () => {
    const older = ['9', '1', '135', '29.9'], moved = [109, 135, 29.9, ''];
    const test = visit({ more: t => t.add('intake', older) }), kept = test.rows.intake[1];
    expect(test.plan(moved)).toBe('copy');
    test.link(moved);
    expect(test.rows.intake).toEqual([kept]);
    test.row.dataset.measurementUid = 'fictional-new-uid'; test.row.inputs[1].value = '1'; test.win._syncAdvRowToIntake(test.row);
    expect(kept.dataset.measurementUid).toBe('fictional-new-uid');

    // An independent measurement there stays untouched. The unmarked copy still disappears, as accepted in K13 4.
    const other = visit({ more: t => t.add('intake', older, { measurementUid: 'fictional-other' }) }), independent = other.rows.intake[1];
    other.link(moved);
    expect(other.rows.intake).toEqual([independent]);
    expect(independent.dataset).toEqual({ measurementUid: 'fictional-other' });
    expect(other.win.vildaHasGrowthHistoryPairConflict()).toBe(false);
  });
  it('a joined row always announces its copy: cleared or refilled mass, day only and removal, but not bone age only', () => {
    const test = visit(); test.link(); correct(test);
    expect(test.plan([108, 135, 31, ''])).toBe('none');
    expect(test.plan([108, 135, 31, '2022-06-17'])).toBe('paired');
    expect(test.plan([108, 135, 0, ''])).toBe('paired');
    expect(test.plan(null)).toBe('paired');
    test.row.inputs[3].value = ''; test.win._syncAdvRowToIntake(test.row);
    expect(weights(test)).toEqual(['', '']);
    expect(test.plan()).toBe('paired');
    expect(test.plan(null)).toBe('none');
  });

  // One „Zastosuj dane” in the order used by the window: join every changed row, write values, remove, then notify.
  describe('several rows corrected in one Apply', () => {
    const at = (years, months, mass = '29.9', height = '135') => [String(years), String(months), height, mass];
    function apply({ rows, intake = rows, change, uids = [] }) {
      const test = harness({ pro: true });
      test.rows.advanced.length = 0; test.rows.intake.length = 0;
      const advanced = rows.map((row, i) => test.add('advanced', [...row, '', ''], uids[i] ? { measurementUid: uids[i] } : {}));
      const free = [...uids];
      intake.forEach(row => { const i = rows.indexOf(row), uid = free[i]; free[i] = null; test.add('intake', row, uid ? { measurementUid: uid } : {}); });
      test.commit(test.begin());
      const numbers = row => row && [Number(row[0]) * 12 + Number(row[1]), Number(row[2]), Number(row[3]), ''];
      const changes = advanced.map((row, i) => [row, i in change ? numbers(change[i]) : numbers(rows[i])]);
      const kinds = test.win.vildaPlanGrowthHistoryCopies(changes).map(plan => plan.kind);
      test.win.vildaLinkGrowthHistoryCopies(changes);
      const edited = advanced.filter((_row, i) => change[i]);
      edited.forEach((row, i) => {
        row.dataset.measurementUid ||= 'fictional-new-' + i;
        change[advanced.indexOf(row)].forEach((value, field) => { row.inputs[field].value = value; });
      });
      advanced.filter((_row, i) => change[i] === null).forEach(row => test.win.handleAdvancedMeasurementRowRemove(row));
      edited.forEach(row => test.win._syncAdvRowToIntake(row));
      const shown = side => test.rows[side].map(row => row.inputs.slice(0, 4).map(input => Number(input.value)).join('/')).sort();
      return { ...test, kinds, advanced: shown('advanced'), intake: shown('intake'), conflict: test.win.vildaHasGrowthHistoryPairConflict() };
    }
    const both = [at(9, 0), at(9, 1), at(12, 0, '40', '153')];
    it.each([
      ['9;0 → 9;1 and the old 9;1 removed', { rows: both, change: { 0: at(9, 1), 1: null } }, ['9/1/135/29.9']],
      ['the old 9;0 removed and 9;1 → 9;0', { rows: both, change: { 0: null, 1: at(9, 0) } }, ['9/0/135/29.9']],
      ['the same with the 9;1 pair already joined', { rows: both, uids: [null, 'm-1'], change: { 0: at(9, 1), 1: null } }, ['9/1/135/29.9']],
      ['both one month later', { rows: both, change: { 0: at(9, 1), 1: at(9, 2) } }, ['9/1/135/29.9', '9/2/135/29.9']],
      ['both one month earlier', { rows: both, change: { 0: at(8, 11), 1: at(9, 0) } }, ['8/11/135/29.9', '9/0/135/29.9']],
      ['ages exchanged', { rows: both, change: { 0: at(9, 1), 1: at(9, 0) } }, ['9/0/135/29.9', '9/1/135/29.9']],
      ['9;0 → 9;1 while the old 9;1 gets another mass', { rows: both, change: { 0: at(9, 1), 1: at(9, 1, '31') } }, ['9/1/135/29.9', '9/1/135/31']],
      ['9;0 → 9;1 while the mass there changes by 0.05', { rows: [at(9, 0, '30'), at(9, 1, '29.95'), both[2]], change: { 0: at(9, 1, '30'), 1: at(9, 1, '29.9') } }, ['9/1/135/29.9', '9/1/135/30']],
      ['9;0 corrected to the values of a removed 9;1 row', { rows: [at(9, 0), at(9, 1, '30', '136'), both[2]], change: { 0: at(9, 1, '30', '136'), 1: null } }, ['9/1/136/30']],
    ])('%s: both tables hold the same measurements', (_name, options, expected) => {
      const result = apply(options);
      expect(result.kinds[2]).toBe('none');
      expect(result.advanced).toEqual([...expected, '12/0/153/40'].sort());
      expect(result.intake).toEqual(result.advanced);
      expect(result.conflict).toBe(false);
    });
    it('three ages: an extra intake row does not remove any growth row', () => {
      const rows = [at(9, 2), at(9, 0)], result = apply({ rows, intake: [...rows, at(9, 1)], change: { 0: at(9, 0), 1: at(9, 1) } });
      expect(result.advanced).toEqual(['9/0/135/29.9', '9/1/135/29.9']);
      expect(result.intake).toEqual(result.advanced);
      expect(result.conflict).toBe(false);
    });
    it('a row moved onto another unchanged row leaves that row with its own copy, whichever is removed later', () => {
      for (const removed of [0, 1]) {
        const test = apply({ rows: both, change: { 0: at(9, 1) } }), duplicate = test.rows.advanced[removed];
        expect(test.intake).toEqual(['12/0/153/40', '9/1/135/29.9']);
        expect(test.win.vildaPlanGrowthHistoryCopies([[duplicate, null]])[0].kind).toBe('several');
        test.win.vildaLinkGrowthHistoryCopies([[duplicate, null]]);
        test.win.handleAdvancedMeasurementRowRemove(duplicate);
        expect(test.rows.intake).toHaveLength(2);
      }
    });
  });
  it('a GH point taken from this measurement does not break the pair when it is corrected twice', () => {
    for (const next of [[108, 135, 31, ''], null]) {
      const test = visit({ advanced: { measurementUid: 'm-visit-1' } });
      test.add('advanced', ['9', '0', '135', '30.5', '', ''], { measurementUid: 'm-visit-1', ghId: 'gh-1', ghSync: 'true' });
      test.win.ghTherapyPoints = [{ id: 'gh-1', ageYears: 9, ageMonths: 0, height: 135, weight: 30.5, measurementUid: 'm-visit-1' }];
      const first = [108, 135, 29.7, ''], write = value => { test.row.inputs[3].value = value; test.win._syncAdvRowToIntake(test.row); };
      expect(test.plan(first)).toBe('copy');
      test.link(first); write('29.7');
      // vilda_advanced_growth.js records the shared identifier with the pair (shareObservation).
      test.win.vildaCurrentGrowthHistoryRestore().createdPairs.at(-1).uid = 'm-visit-1';
      expect(test.twin.dataset.measurementUid).toBe('m-visit-1');
      expect([test.row, test.twin].map(row => Number(row.inputs[3].value))).toEqual([29.7, 29.7]);
      expect(test.plan(next)).toBe('paired');
      test.link(next);
      if (next) write('31'); else test.win.handleAdvancedMeasurementRowRemove(test.row);
      expect(test.rows.intake.map(row => Number(row.inputs[3].value)).filter(Boolean)).toEqual(next ? [31] : []);
      expect(test.win.vildaHasGrowthHistoryPairConflict()).toBe(false);
    }
  });
  // K13 3 (owner decision 2026-12-22). The point saved from a history row carries its identifier; an older one carries none.
  describe('a GH point saved from the corrected row, still equal to it', () => {
    const uid = 'm-visit-1', punkt = own => ({ id: 'gh-1', ageYears: 9, ageMonths: 0, height: 135, weight: 29.9, ...(own ? { measurementUid: uid } : {}) });
    const scene = ({ own = true, linked = false, shown = false, more } = {}) => visit({ advanced: { measurementUid: uid }, intake: linked ? { measurementUid: uid } : {},
      more: t => { t.win.ghTherapyPoints = [punkt(own)];
        if (shown) t.add('advanced', [...values, '', ''], { ghId: 'gh-1', ghSync: 'true', ...(own ? { measurementUid: uid } : {}) });
        more?.(t); } });
    it.each([[false, false], [false, true], [true, false], [true, true]])('correction reaches the copy (joined earlier: %s, point row drawn: %s)', (linked, shown) => {
      for (const next of [[108, 135, 31, ''], [109, 135, 29.9, '']]) {
        const test = scene({ linked, shown });
        expect(test.plan(next)).toBe(linked ? 'paired' : 'copy');
        test.link(next);
        test.row.inputs[1].value = String(next[0] - 108); test.row.inputs[3].value = String(next[2]); test.win._syncAdvRowToIntake(test.row);
        expect(test.rows.intake.map(row => [Number(row.inputs[1].value), Number(row.inputs[3].value), row.dataset.measurementUid])).toEqual([[next[0] - 108, next[2], uid]]);
        expect(test.win.vildaHasGrowthHistoryPairConflict()).toBe(false);
        expect(test.win.ghTherapyPoints).toEqual([punkt(true)]);
      }
    });
    it.each([
      ['the row is removed', {}, null],
      ['the mass is cleared', { linked: true }, [108, 135, 0, '']],
      ['the point has no identifier', { own: false }, next],
      ['a second point has none', { more: t => t.win.ghTherapyPoints.push({ ...punkt(false), id: 'gh-2' }) }, next],
      ['another growth row holds this measurement', { more: t => t.add('advanced', [...values, '', ''], { measurementUid: 'm-2' }) }, next],
      ['two rows repeat the identifier', { more: t => t.add('advanced', ['9', '0', '136', '30', '', ''], { measurementUid: uid }) }, next],
    ])('the copy stays with the point or the other row when %s', (_name, options, value) => {
      for (const linked of [false, true]) {
        // Rows that repeat an identifier are never joined on opening.
        const test = scene({ linked, ...options }), kind = test.plan(value);
        expect(['several', 'none']).toContain(kind);
      }
    });
  });
  // The point saved from a row counts as this measurement only for that row. For another equal row it is a separate one.
  describe('a GH point saved from one row, another row equal to it', () => {
    const point = { id: 'gh-1', ageYears: 9, ageMonths: 0, height: 135, weight: 29.9, measurementUid: 'm-1' };
    const scene = (first, { linked = false } = {}) => visit({ advanced: { measurementUid: 'm-2' }, intake: linked ? { measurementUid: 'm-2' } : {}, more: t => {
      t.win.ghTherapyPoints = [point];
      t.add('advanced', [...first, '', ''], { measurementUid: 'm-1' }); t.add('intake', first, { measurementUid: 'm-1' });
    } });
    const plan = (test, changes) => test.win.vildaPlanGrowthHistoryCopies(changes).map(item => item.kind);
    it.each([
      ['removed', false, null], ['removed', true, null], ['corrected', false, [108, 135, 31, '']], ['corrected', true, [108, 135, 31, '']],
    ])('the other row %s (joined earlier: %s): the copy stays with the point', (_name, linked, value) => {
      // The row of the point was corrected in an earlier step and is passed to the plan unchanged.
      const test = scene(['9', '6', '138', '32'], { linked }), [other, own] = test.rows.advanced;
      expect(plan(test, [[own, [114, 138, 32, '']], [other, value]])).toEqual(['none', 'several']);
      expect(plan(test, [[other, value]])).toEqual(['several']);
    });
    it('the row of the point corrected and the equal one removed in one step: the last copy stays with the point', () => {
      const test = scene(values, { linked: true }), [other, own] = test.rows.advanced, changes = [[own, [108, 135, 31, '']], [other, null]];
      expect(plan(test, changes)).toEqual(['paired', 'several']);
      test.win.vildaLinkGrowthHistoryCopies(changes);
      own.inputs[3].value = '31'; test.win.handleAdvancedMeasurementRowRemove(other); test.win._syncAdvRowToIntake(own);
      expect(test.rows.intake.map(row => Number(row.inputs[3].value)).sort()).toEqual([29.9, 31]);
      expect(test.win.vildaHasGrowthHistoryPairConflict()).toBe(false);
      expect(test.win.ghTherapyPoints).toEqual([point]);
    });
  });
  it('two equal joined rows removed at once leave the last copy to the GH point', () => {
    const uids = [{ measurementUid: 'm-1' }, { measurementUid: 'm-2' }];
    const test = visit({ advanced: uids[0], intake: uids[0], more: t => { t.add('advanced', [...values, '', ''], uids[1]); t.add('intake', values, uids[1]); } });
    const kinds = () => test.win.vildaPlanGrowthHistoryCopies(test.rows.advanced.map(row => [row, null])).map(item => item.kind);
    expect(kinds()).toEqual(['paired', 'paired']);
    test.win.ghTherapyPoints = [{ id: 'gh-1', ageYears: 9, ageMonths: 0, height: 135, weight: 29.9 }];
    expect(kinds()).toEqual(['paired', 'several']);
    expect(test.plan(null), 'one of the two').toBe('paired');
  });
  // The plan looks at the state after the whole Apply. rows: [mass, new values or null for a removal, true without a copy],
  // all 9;0 and 135 cm; a row with a copy is joined to it.
  function together(rows, points = []) {
    const test = visit({ more: t => { t.rows.advanced.length = 0; t.rows.intake.length = 0;
      rows.forEach(([mass, , alone], i) => ['advanced', 'intake'].slice(0, alone ? 1 : 2).forEach(side => t.add(side, ['9', '0', '135', mass], { measurementUid: 'm-' + (i + 1) }))); } });
    test.win.ghTherapyPoints = points.map(([ageMonths, weight], i) => ({ id: 'gh-' + i, ageYears: 9, ageMonths, height: 135, weight }));
    const changes = test.rows.advanced.map((row, i) => [row, rows[i][1]]);
    const kinds = test.win.vildaPlanGrowthHistoryCopies(changes).map(plan => plan.kind);
    test.win.vildaLinkGrowthHistoryCopies(changes);
    for (const [row, value] of changes) if (value) {
      row.inputs[1].value = String(value[0] - 108); row.inputs[3].value = String(value[2]);
      if (value[3]) row.dataset.measurementDate = value[3];
    }
    for (const [row, value] of changes) if (!value) test.win.handleAdvancedMeasurementRowRemove(row);
    for (const [row, value] of changes) if (value) test.win._syncAdvRowToIntake(row);
    expect(test.win.vildaHasGrowthHistoryPairConflict()).toBe(false);
    return { kinds, intake: test.rows.intake.map(row => [Number(row.inputs[1].value), Number(row.inputs[3].value), row.dataset.measurementUid || '', row.dataset.measurementDate || '']) };
  }
  const day = '2022-07-05';
  it.each([
    ['another day in the first of two equal rows, the second removed', [['29.9', [108, 135, 29.9, day]], ['29.9', null]], [], ['paired', 'paired'], [[0, 29.9, 'm-1', day]]],
    ['the first of two equal rows removed, another day in the second', [['29.9', null], ['29.9', [108, 135, 29.9, day]]], [], ['paired', 'paired'], [[0, 29.9, 'm-2', day]]],
    ['only another day, a GH point with this measurement', [['29.9', [108, 135, 29.9, day]]], [[0, 29.9]], ['paired'], [[0, 29.9, 'm-1', day]]],
    ['0.05 towards the GH point', [['29.9', [108, 135, 29.95, '']]], [[0, 29.95]], ['paired'], [[0, 29.95, 'm-1', '']]],
    ['0.05 away from the GH point', [['29.9', [108, 135, 29.85, '']]], [[0, 29.95]], ['several'], [[0, 29.9, '', '']]],
    ['two equal rows removed, a GH point with this measurement', [['29.9', null], ['29.9', null]], [[0, 29.9]], ['paired', 'several'], [[0, 29.9, '', '']]],
    ['the first of two equal rows removed, the second corrected, a GH point with this measurement', [['29.9', null], ['29.9', [108, 135, 31, '']]], [[0, 29.9]], ['several', 'paired'], [[0, 29.9, '', ''], [0, 31, 'm-2', '']]],
    ['the first of two equal rows corrected, the second removed, a GH point with this measurement', [['29.9', [108, 135, 31, '']], ['29.9', null]], [[0, 29.9]], ['paired', 'several'], [[0, 31, 'm-1', ''], [0, 29.9, '', '']]],
    ['a row without a copy moves by 0.05 towards the copy of a corrected row', [['29.85', [108, 135, 31, '']], ['29.95', [108, 135, 29.9, ''], true]], [], ['paired', 'none'], [[0, 31, 'm-1', '']]],
    ['two rows exchange places with two GH points, one leaves', [['31', [108, 135, 33, '']], ['29.9', [108, 135, 31, '']]], [[0, 31], [0, 29.9]], ['several', 'several'], [[0, 31, '', ''], [0, 29.9, '', '']]],
  ])('%s: no measurement is lost or doubled', (_name, rows, points, kinds, intake) => {
    expect(together(rows, points)).toEqual({ kinds, intake });
  });
  it('a joined row equal to another unchanged row leaves the only copy to that row', () => {
    const test = visit({ more: t => t.add('advanced', ['9', '1', '135', '29.9', '', ''], { measurementUid: 'm-1' }) }), [moved, other] = test.rows.advanced;
    test.add('intake', ['9', '1', '135', '29.9'], { measurementUid: 'm-1' });
    test.commit(test.begin());
    test.win.vildaLinkGrowthHistoryCopies([[moved, [109, 135, 29.9, '']]]);
    moved.dataset.measurementUid = 'fictional-moved'; moved.inputs[1].value = '1'; test.win._syncAdvRowToIntake(moved);
    expect(test.rows.intake).toHaveLength(1);
    const plan = changes => test.win.vildaPlanGrowthHistoryCopies(changes).map(item => item.kind);
    expect(plan([[moved, [109, 135, 29.9, '']], [other, null]])).toEqual(['none', 'several']);
    expect(plan([[moved, null], [other, null]])).toEqual(['several', 'paired']);
    test.win.vildaLinkGrowthHistoryCopies([[moved, [109, 135, 29.9, '']], [other, null]]);
    test.win.handleAdvancedMeasurementRowRemove(other);
    expect(test.rows.advanced).toEqual([moved]);
    expect(test.rows.intake.map(row => row.inputs.map(input => input.value))).toEqual([['9', '1', '135', '29.9']]);
    expect(test.win.vildaHasGrowthHistoryPairConflict()).toBe(false);
  });
  it('a copy left to a GH point is recalculated at once, without its former identifier', () => {
    const uid = { measurementUid: 'm-1' }, test = visit({ advanced: uid, intake: uid }), next = [108, 135, 31, ''], seen = [];
    test.win.ghTherapyPoints = [{ id: 'gh-1', ageYears: 9, ageMonths: 0, height: 135, weight: 29.9 }];
    test.win.debouncedIntakeCalc.mockImplementation(() => { seen.push([test.twin.inputs[3].value, { ...test.twin.dataset }]); });
    expect(test.plan(next)).toBe('several');
    test.link(next);
    // The list of the calculator would keep the old mass under the identifier of the corrected row, and the save
    // refuses one measurement with two values.
    expect(seen).toEqual([['29.9', {}]]);
  });
  it('a GH point saved from the row leaves the copy as the unmarked copy of that point', () => {
    const test = visit(); test.link(); correct(test);
    test.win.vildaReleaseGrowthHistoryCopy(test.row);
    test.win.handleAdvancedMeasurementRowRemove(test.row);
    expect(test.rows.intake).toEqual([test.twin]);
    expect(Number(test.twin.inputs[3].value)).toBe(31);
    expect(test.twin.dataset).toEqual({});
    expect(test.win.vildaHasGrowthHistoryPairConflict()).toBe(false);
  });
});

// A visit saved without earlier measurements opens with one empty row in each table. The first
// measurement typed there used to stay in one table only; a row added with a button reached both.
describe('the first entry in a row that a reopened visit shows empty', () => {
  const blank = ['', '', '', ''], first = ['10', '0', '141', '33'], older = ['9', '0', '135', '29.9'], uid = 'fictional-first';
  function visit({ pro = true, advanced = [blank], intake = [blank], metadata = {}, presence } = {}) {
    const test = harness({ pro });
    test.rows.advanced.length = 0; test.rows.intake.length = 0;
    test.win.addAdvMeasurementRow = () => test.add('advanced', blank);
    advanced.forEach(values => test.add('advanced', values, { ...metadata })); intake.forEach(values => test.add('intake', values));
    test.commit(test.begin(presence)); test.win._pairAdvancedAndIntakeRowsByOrder();
    // The browser order: the first entry looks for its row in the other table, then this table copies the value.
    function send(source, row, event = {}) {
      test.win.vildaPairFirstGrowthHistoryEntry({ type: 'input', isTrusted: false, target: { closest: () => row }, ...event });
      if (source === 'advanced') test.win._syncAdvRowToIntake(row); else test.win._syncIntakeRowToAdv(row);
    }
    // A form in Gabinet: all values first, then the events.
    function enter(source, values, row = test.rows[source].find(item => item.inputs.every(input => !input.value))) {
      if (pro) row.dataset.measurementUid = uid;
      values.forEach((value, i) => { row.inputs[i].value = value; });
      send(source, row); return row;
    }
    return { ...test, send, enter, table: source => test.rows[source].map(row => row.inputs.slice(0, 4).map(input => input.value)) };
  }
  const other = source => source === 'advanced' ? 'intake' : 'advanced';

  it.each(['advanced', 'intake'])('entered in %s fills the empty row of the other table and stays joined', source => {
    const test = visit(), row = test.enter(source, first), [copy] = test.rows[other(source)];
    for (const side of ['advanced', 'intake']) expect(test.table(side)).toEqual([first]);
    expect(copy.dataset.measurementUid).toBe(uid);
    copy.inputs[3].value = '34'; test.send(other(source), copy);
    expect(row.inputs[3].value).toBe('34');
    expect(test.win.vildaHasGrowthHistoryPairConflict()).toBe(false);
    expect(source === 'advanced' ? test.win.handleAdvancedMeasurementRowRemove(row) : test.win.handleIntakeHistoryRowRemove(row)).toBe(true);
    for (const side of ['advanced', 'intake']) expect(test.table(side)).toEqual([blank]);
    test.enter(source, older);
    for (const side of ['advanced', 'intake']) expect(test.table(side), 'the row left after a removal').toEqual([older]);
  });

  it.each(['advanced', 'intake'])('entered in %s adds one row next to the measurements of the other table', source => {
    const test = visit({ [other(source)]: [older, ['8', '0', '128', '26']] }), before = test.table(other(source));
    expect(before, 'no additional empty row before the entry').toHaveLength(2);
    const [untouched] = test.rows[other(source)];
    test.enter(source, first);
    expect(test.table(other(source))).toEqual([...before, first]);
    expect(test.rows[other(source)][0]).toBe(untouched);
    expect(untouched.dataset.measurementUid).toBeUndefined();
  });

  // The doctor fills a gap: an earlier version kept the first measurement in one table only. A second row at one age
  // would leave the growth velocity without an answer, also when the saved row has no mass or a slightly different one.
  it.each([
    ['advanced', undefined, undefined, 1], ['intake', undefined, undefined, 1],
    ['advanced', '2022-07-05', undefined, 1], ['intake', undefined, '2022-07-05', 1], ['advanced', '2022-07-05', '2022-07-05', 1],
    ['advanced', '2022-07-05', '2022-07-19', 2],
  ])('entered in %s when the other table has it: no second row unless both have different days (%s, %s)', (source, there, here, count) => {
    const test = visit({ [other(source)]: [older] }), [saved] = test.rows[other(source)], [row] = test.rows[source];
    if (there) saved.dataset.measurementDate = there;
    if (here) row.dataset.measurementDate = here;
    test.enter(source, ['9', '0', '135', '30.5'], row);
    expect(test.table(other(source))).toHaveLength(count);
    expect(saved.inputs[3].value).toBe('29.9'); expect(saved.dataset.measurementUid).toBeUndefined();
    if (count === 1) {
      row.inputs[3].value = '31'; test.send(source, row);
      expect(test.table(other(source)), 'a later correction does not add it either').toEqual([older]);
    }
  });

  it.each(['advanced', 'intake'])('entered in %s leaves a saved row with height only as it is', source => {
    const heightOnly = ['9', '0', '135', ''], test = visit({ [other(source)]: [heightOnly] });
    test.enter(source, older);
    expect(test.table(other(source))).toEqual([heightOnly]); expect(test.table(source)).toEqual([older]);
  });

  it('typed on the page waits for the final value and reaches the other table with the height or the mass', () => {
    const test = visit(), [row] = test.rows.advanced; row.dataset.measurementUid = uid;
    const type = (index, value) => {
      row.inputs[index].value = value; test.send('advanced', row, { isTrusted: true });
      expect(test.table('intake'), `still typing ${value}`).toEqual([blank]);
      test.send('advanced', row, { type: 'change', isTrusted: true });
    };
    type(0, '10'); type(1, '0'); expect(test.table('intake'), 'only the age').toEqual([blank]);
    type(2, '141'); expect(test.table('intake')).toEqual([['10', '0', '141', '']]);
    row.inputs[3].value = '3'; test.send('advanced', row, { isTrusted: true });
    expect(test.table('intake'), 'joined rows follow at once').toEqual([['10', '0', '141', '3']]);
  });

  it('a measurement without mass is one measurement in both tables, completed later from either side', () => {
    const test = visit(), row = test.enter('intake', ['10', '0', '141', '']), [copy] = test.rows.advanced;
    expect(test.table('advanced')).toEqual([['10', '0', '141', '']]);
    copy.inputs[3].value = '33'; test.send('advanced', copy);
    expect(row.inputs[3].value).toBe('33');
    for (const side of ['advanced', 'intake']) expect(test.table(side)).toEqual([first]);
  });

  it('an entry of the other table that has only the age is not overwritten', () => {
    const test = visit(), unfinished = ['8', '0', '', ''];
    test.enter('intake', unfinished); expect(test.table('advanced'), 'no measurement yet').toEqual([blank]);
    test.enter('advanced', first);
    expect(test.table('intake')).toEqual([unfinished, first]);
  });

  it('takes the age that a joined row has just left in the same Apply', () => {
    const test = visit({ advanced: [blank, first], intake: [blank, first] }), moved = ['11', '0', '147', '37'];
    test.rows.advanced[1].dataset.measurementUid = test.rows.intake[1].dataset.measurementUid = 'fictional-moved';
    test.commit(test.begin()); expect(test.win.vildaCurrentGrowthHistoryRestore().createdPairs).toHaveLength(1);
    // The form in Gabinet writes the values of all rows and then sends the events, the empty row first.
    const [row, joined] = test.rows.advanced;
    moved.forEach((value, i) => { joined.inputs[i].value = value; });
    test.enter('advanced', first, row); test.send('advanced', joined);
    for (const side of ['advanced', 'intake']) expect(test.table(side)).toEqual([first, moved]);
  });

  it('two rows added with a button keep their own copies when the empty rows are checked again', () => {
    const test = visit({ advanced: [older], intake: [older] });
    expect(test.win.handleAdvancedMeasurementAdd()).toBe(true); expect(test.win.handleAdvancedMeasurementAdd()).toBe(true);
    test.win._pairAdvancedAndIntakeRowsByOrder();
    test.enter('advanced', first, test.rows.advanced[2]);
    for (const side of ['advanced', 'intake']) expect(test.table(side)).toEqual([older, blank, first]);
    expect(test.win.vildaHasGrowthHistoryPairConflict()).toBe(false);
  });

  it('works the same in Free, without identifiers', () => {
    const test = visit({ pro: false }); test.enter('intake', first);
    for (const side of ['advanced', 'intake']) expect(test.table(side)).toEqual([first]);
    expect(test.rows.advanced[0].dataset.measurementUid).toBeUndefined();
  });

  it.each(['advanced', 'intake'])('does not take a cleared saved measurement of %s for a first entry, also when the rows are checked in between', source => {
    const saved = visit({ advanced: [older], intake: [older] }), [row] = saved.rows[source];
    row.inputs.forEach(input => { input.value = ''; }); saved.send(source, row);
    saved.win._pairAdvancedAndIntakeRowsByOrder();
    saved.enter(source, first, row);
    expect(saved.table(other(source))).toEqual([older]);
  });

  it('does not take a row with a saved identifier, a GH point or an event elsewhere for a first entry', () => {
    const named = visit({ metadata: { measurementUid: 'fictional-saved' } });
    named.enter('advanced', first); expect(named.table('intake')).toEqual([blank]);
    const gh = visit({ intake: [older] }); gh.rows.advanced[0].dataset.ghId = 'fictional-gh';
    gh.enter('advanced', first); expect(gh.table('intake')).toEqual([older]);

    const passive = visit({ intake: [older] });
    passive.send('advanced', passive.rows.advanced[0]);
    passive.win.vildaPairFirstGrowthHistoryEntry({ type: 'change', isTrusted: true, target: { closest: () => null } });
    passive.win.vildaPairFirstGrowthHistoryEntry({ type: 'change', isTrusted: true, target: null });
    expect(passive.table('intake')).toEqual([older]);
  });

  // One saved history or none: the tables are joined by position. A second link changed the order of the rows and
  // could block the save.
  it.each([
    [{ advanced: true, intake: false }], [{ advanced: false, intake: true }], [{ advanced: false, intake: false }],
  ])('leaves a visit without two saved histories to the pairing by position: %o', presence => {
    for (const source of ['advanced', 'intake']) {
      const test = visit({ presence }), [row] = test.rows[source], links = () => [...test.rows.advanced, ...test.rows.intake].map(item => item.dataset.advIntakeSyncId);
      const before = links();
      first.forEach((value, i) => { row.inputs[i].value = value; });
      test.win.vildaPairFirstGrowthHistoryEntry({ type: 'input', isTrusted: false, target: { closest: () => row } });
      expect(links()).toEqual(before);
      expect(test.win.vildaCurrentGrowthHistoryRestore().createdPairs).toEqual([]);
    }
  });

  it.each(['suspended', 'another patient'])('leaves the other table alone when the edit does not belong to the open visit: %s', reason => {
    const test = visit();
    if (reason === 'suspended') test.win._isAdvIntakeSyncSuspended = () => true; else test.scope.patient = 'another-fictional-patient';
    test.enter('advanced', first);
    expect(test.table('intake')).toEqual([blank]);
  });
});

describe('accepted restoration is not a cross-history edit', () => {
  it.each(['loading', 'committed'])('continues only the original accepted-load token across its own PID publication (%s)', phase => {
    const h = harness(); h.scope.patient = null;
    const token = h.begin();
    if (phase === 'committed') expect(h.commit(token)).toBe(true);
    const original = h.win.vildaCurrentGrowthHistoryRestore();
    const originalProof = original.owner.sessionToken;
    h.scope.patient = 'accepted-native-target';
    expect(h.win.vildaCurrentGrowthHistoryRestore()).toBeNull();
    expect(h.win.vildaAdoptGrowthHistoryAcceptedLoadScope(token, h.scope.patient)).toBe(true);
    const continued = h.win.vildaCurrentGrowthHistoryRestore();
    expect(continued).toBe(original);
    expect(continued.owner.sessionToken).toBe(originalProof);
    expect(continued.loading).toBe(phase === 'loading');
    expect(continued.token).toBe(token);
    expect(h.rows.advanced).toEqual([h.originalAdvanced]);
    expect(h.rows.basic).toEqual([h.originalBasic]);
    expect(h.rows.intake).toEqual([h.originalIntake]);
    expect(h.commit(token)).toBe(true);
  });

  it.each(['wrong-token', 'wrong-patient', 'key', 'lock', 'apply', 'account', 'vault', 'new-operation', 'clear'])(
    'rejects accepted-load continuation after %s without accepting a stale scope', boundary => {
      const h = harness(), token = h.begin(), original = h.win.vildaCurrentGrowthHistoryRestore();
      h.scope.patient = 'accepted-native-target';
      if (boundary === 'key') h.scope.generation += 1;
      if (boundary === 'lock') h.win.VildaVault.isUnlocked = () => false;
      if (boundary === 'apply') h.scope.apply += 1;
      if (boundary === 'account') h.scope.owner = 'other-fictional-owner';
      if (boundary === 'vault') h.win.VildaVault = { ...h.win.VildaVault };
      if (boundary === 'new-operation') h.begin();
      if (boundary === 'clear') h.win.vildaBeginGrowthHistoryRestore(null);
      expect(h.win.vildaAdoptGrowthHistoryAcceptedLoadScope(boundary === 'wrong-token' ? {} : token,
        boundary === 'wrong-patient' ? 'wrong-target' : h.scope.patient)).toBe(false);
      expect(original.owner.patientId).toBe('fictional-patient');
      expect(original.loading).toBe(true);
    },
  );

  it('blocks passive copying before hydration completes and after the accepted baseline is committed', () => {
    const h = harness(), token = h.begin();
    for (const phase of ['loading', 'committed']) {
      if (phase === 'committed') expect(h.commit(token)).toBe(true);
      expect(h.win._pairAdvancedAndIntakeRowsByOrder()).toMatchObject({ skipped: true });
      expect(h.win.syncBasicGrowthRowsToAdvanced).toBeUndefined(); expect(h.win.syncAdvancedGrowthRowsToBasic).toBeUndefined(); expect(h.win.reconcileGrowthHistoryModules).toBeUndefined();
    }
    expect(h.win._pairAdvancedAndIntakeRowsByOrderUntracked).not.toHaveBeenCalled();
    expect(h.win.calculateBasicGrowth).toBeUndefined(); expect(h.win.basicGrowthData).toBeUndefined();
    expect(h.rows.advanced).toEqual([h.originalAdvanced]);
    expect(h.rows.basic).toEqual([h.originalBasic]); expect(h.rows.intake).toEqual([h.originalIntake]);
  });

  it('keeps an explicitly empty independent history empty', () => {
    const h = harness(); h.rows.intake.length = 0; h.rows.basic.length = 0;
    const token = h.begin(); h.commit(token);
    h.win._pairAdvancedAndIntakeRowsByOrder(); expect(h.win.syncAdvancedGrowthRowsToBasic).toBeUndefined();
    expect(h.rows.intake).toEqual([]); expect(h.rows.basic).toEqual([]);
    expect(h.win.basicGrowthData).toBeUndefined();
  });

  it.each(['loading', 'committed'])('restores only the blank intake editor without clinical or pairing effects (%s)', phase => {
    const h = harness(); h.rows.intake.length = 0;
    const current = h.add('intake', ['9', '0', '135', '40'], { locked: 'true' });
    const token = h.begin(); if (phase === 'committed') h.commit(token);
    h.win.intakeHistory = [{ ageMonths: 108, ageYears: 9, height: 135, weight: 40 }];
    h.win.advancedGrowthData = { measurements: [{ ageMonths: 120, height: 141, weight: 33 }] };
    h.win.basicGrowthData = { measurements: [{ ageMonths: 102, height: 131.7, weight: 29.1 }] };
    const model = () => JSON.stringify({ intake: h.win.intakeHistory, advanced: h.win.advancedGrowthData, basic: h.win.basicGrowthData });
    const before = model(), readRows = () => h.win.VildaEstimatedIntake.readIntakeRows({ document: h.win.document });
    const measured = readRows();
    expect(measured).toHaveLength(1);
    h.win._pairAdvancedAndIntakeRowsByOrder(); h.win._pairAdvancedAndIntakeRowsByOrder();
    expect(h.rows.intake).toHaveLength(2); expect(h.rows.intake[0]).toBe(current);
    expect(h.rows.intake[1].inputs.map(input => input.value)).toEqual(['', '', '', '']);
    expect(h.rows.intake[1].dataset).toEqual({});
    expect(h.win.intakeAddRow).toHaveBeenCalledExactlyOnceWith();
    expect(readRows()).toEqual(measured); expect(model()).toBe(before);
    expect(h.rows.advanced).toEqual([h.originalAdvanced]); expect(h.rows.basic).toEqual([h.originalBasic]);
    expect(h.win._pairAdvancedAndIntakeRowsByOrderUntracked).not.toHaveBeenCalled();
    expect(h.win.calculateGrowthAdvanced).not.toHaveBeenCalled(); expect(h.win.debouncedIntakeCalc).not.toHaveBeenCalled();
  });

  it.each(['empty-current', 'unlocked', 'stale-key', 'missing-container'])(
    'does not create an editor without a current owned measurement: %s', boundary => {
      const h = harness(); h.rows.intake.length = 0;
      h.add('intake', boundary === 'empty-current' ? ['', '', '', ''] : ['9', '0', '135', '40'],
        boundary === 'unlocked' ? {} : { locked: 'true' });
      const token = h.begin(); h.commit(token);
      if (boundary === 'stale-key') h.scope.generation += 1;
      if (boundary === 'missing-container') h.elements.delete('intakeMeasurements');
      h.win._pairAdvancedAndIntakeRowsByOrder();
      expect(h.rows.intake).toHaveLength(1); expect(h.win.intakeAddRow).not.toHaveBeenCalled();
      expect(h.win._pairAdvancedAndIntakeRowsByOrderUntracked).not.toHaveBeenCalled();
    },
  );

  it('keeps explicit numeric zero distinct from an empty current editor', () => {
    const h = harness(); h.rows.intake.length = 0;
    h.add('intake', ['0', '', '', ''], { locked: 'true' });
    const token = h.begin(); h.commit(token); h.win._pairAdvancedAndIntakeRowsByOrder();
    expect(h.rows.intake).toHaveLength(2);
    expect(h.rows.intake[0].inputs.map(input => input.value)).toEqual(['0', '', '', '']);
    expect(h.rows.intake[1].inputs.map(input => input.value)).toEqual(['', '', '', '']);
    expect(h.win.VildaEstimatedIntake.readIntakeRows({ document: h.win.document })).toEqual([]);
  });

  it('keeps legacy intake pairing without deriving a missing Free history', () => {
    const h = harness(), token = h.begin({ advanced: true, basic: false, intake: false }); h.commit(token);
    h.win._pairAdvancedAndIntakeRowsByOrder(); expect(h.win.syncAdvancedGrowthRowsToBasic).toBeUndefined();
    expect(h.win._pairAdvancedAndIntakeRowsByOrderUntracked).toHaveBeenCalledOnce();
    expect(h.win.basicGrowthData).toBeUndefined();
    expect(h.rows.advanced).toEqual([h.originalAdvanced]);
  });

  it('does not remove, combine or reorder duplicate-age observations or annotation metadata', () => {
    const h = harness();
    const second = h.add('advanced', ['10', '0', '141.1', '33', '9.2', 'Druga adnotacja'], { ghId: 'fictional-gh', ghSync: 'true' });
    const token = h.begin(); h.commit(token);
    h.win._pairAdvancedAndIntakeRowsByOrder(); expect(h.win.syncAdvancedGrowthRowsToBasic).toBeUndefined();
    expect(h.rows.advanced).toEqual([h.originalAdvanced, second]);
    expect(second.inputs[5].value).toBe('Druga adnotacja'); expect(second.dataset.ghId).toBe('fictional-gh');
  });

  it('ignores the locked current intake row when deciding whether history changed', () => {
    const h = harness(), current = h.add('intake', ['13', '4', '158', '75'], { locked: 'true' });
    const token = h.begin(); h.commit(token); current.inputs[2].value = '159';
    expect(h.win._pairAdvancedAndIntakeRowsByOrder()).toMatchObject({ skipped: true });
  });

  it.each(['value', 'annotation', 'ghId', 'add', 'remove'])('keeps a real %s edit in its explicitly restored source', kind => {
    const h = harness(), token = h.begin(); h.commit(token);
    if (kind === 'value') h.originalAdvanced.inputs[2].value = '142';
    if (kind === 'annotation') h.originalAdvanced.inputs[5].value = 'Zmieniona adnotacja';
    if (kind === 'ghId') h.originalAdvanced.dataset.ghId = 'changed-fictional-gh';
    if (kind === 'add') h.add('advanced', ['9', '0', '135', '30']);
    if (kind === 'remove') h.rows.advanced.length = 0;
    h.win._pairAdvancedAndIntakeRowsByOrder();
    expect(h.win._pairAdvancedAndIntakeRowsByOrderUntracked).not.toHaveBeenCalled();
    expect(h.win._pairAdvancedAndIntakeRowsByOrder()).toMatchObject({ skipped: true });
  });

  it('retains basic edits and explicit clear locally without replacing advanced rows', () => {
    const h = harness(), token = h.begin(); h.commit(token);
    h.originalBasic.inputs[2].value = '132';
    expect(h.win.syncBasicGrowthRowsToAdvanced).toBeUndefined();
    h.rows.basic.length = 0;
    expect(h.win.syncBasicGrowthRowsToAdvanced).toBeUndefined();
    expect(h.win.calculateBasicGrowth).toBeUndefined();
    expect(h.rows.advanced).toEqual([h.originalAdvanced]);
  });

  it('does not treat focus or validation CSS classes as changed clinical history', () => {
    const h = harness(), token = h.begin(); h.commit(token);
    h.originalAdvanced.inputs[2].className += ' focused is-valid _glass-input';
    h.originalAdvanced.inputs[2].id = 'cosmetic-generated-id';
    expect(h.win._pairAdvancedAndIntakeRowsByOrder()).toMatchObject({ skipped: true });
    expect(h.win.syncAdvancedGrowthRowsToBasic).toBeUndefined();
  });

  it('adopts only a verified first own Save PID without reclassifying restored rows', () => {
    const h = harness(); h.scope.patient = null;
    const token = h.begin(); h.commit(token);
    h.scope.patient = 'fictional-first-saved-patient';
    expect(h.win.vildaAdoptGrowthHistorySaveScope({ source: 'save', referenceVerified: true,
      patientId: h.scope.patient, applySequence: h.scope.apply })).toBe(true);
    expect(h.win._pairAdvancedAndIntakeRowsByOrder()).toMatchObject({ skipped: true });
    h.originalAdvanced.inputs[2].value = '142';
    expect(h.win.vildaShouldPreserveRestoredGrowthSync('advanced', 'basic')).toBe(true);
  });

  it.each([{ source: 'restore' }, { referenceVerified: false }, { patientId: 'stale-patient' }, { applySequence: 2 }])(
    'rejects a stale or unverified first Save scope notification: %j', changed => {
      const h = harness(); h.scope.patient = null;
      const token = h.begin(); h.commit(token); h.scope.patient = 'fictional-first-saved-patient';
      expect(h.win.vildaAdoptGrowthHistorySaveScope({ source: 'save', referenceVerified: true,
        patientId: h.scope.patient, applySequence: h.scope.apply, ...changed })).toBe(false);
      expect(h.commit(token)).toBe(false);
      expect(h.win._pairAdvancedAndIntakeRowsByOrder()).toMatchObject({ skipped: true });
    },
  );

  it('adopts a verified first Save once after the later PID publisher without rebinding restored rows', async () => {
    const h = harness(); h.scope.patient = null; const token = h.begin(); h.commit(token);
    const detail = { source: 'save', referenceVerified: true, patientId: 'fictional-late-pid', applySequence: h.scope.apply };
    h.win.vildaHandleGrowthHistorySaved({ detail }); detail.patientId = 'mutated-receipt';
    h.scope.patient = 'fictional-late-pid'; await Promise.resolve(); await Promise.resolve();
    expect(h.commit(token)).toBe(true); expect(h.win.handleAdvancedMeasurementAdd()).toBe(true);
    expect(h.rows.basic).toEqual([h.originalBasic]);
  });

  it.each(['restore', 'key', 'apply'])('rejects the delayed verified Save after a competing %s boundary', async kind => {
    const h = harness(); h.scope.patient = null; const token = h.begin(); h.commit(token);
    h.win.vildaHandleGrowthHistorySaved({ detail: { source: 'save', referenceVerified: true,
      patientId: 'fictional-late-pid', applySequence: h.scope.apply } });
    if (kind === 'restore') h.begin();
    if (kind === 'key') h.scope.generation += 1;
    if (kind === 'apply') h.scope.apply += 1;
    h.scope.patient = 'fictional-late-pid'; await Promise.resolve(); await Promise.resolve();
    expect(h.commit(token)).toBe(false); expect(h.win.handleAdvancedMeasurementAdd()).toBe(false);
  });

  it('keeps source ownership while adopting an authorized first Save', () => {
    const h = harness(); h.scope.patient = null;
    const token = h.begin(); h.commit(token);
    h.originalAdvanced.inputs[2].value = '142'; h.scope.patient = 'fictional-first-saved-patient';
    expect(h.win.vildaAdoptGrowthHistorySaveScope({ source: 'save', referenceVerified: true,
      patientId: h.scope.patient, applySequence: h.scope.apply })).toBe(true);
    expect(h.win.vildaShouldPreserveRestoredGrowthSync('advanced', 'basic')).toBe(true);
  });

  it('does not unfreeze old histories after lock/unlock or let a save notification adopt a changed key session', () => {
    const h = harness(); h.scope.patient = null;
    const token = h.begin(); h.commit(token);
    h.scope.generation += 1; h.scope.patient = 'fictional-first-saved-patient';
    expect(h.win.vildaAdoptGrowthHistorySaveScope({ source: 'save', referenceVerified: true,
      patientId: h.scope.patient, applySequence: h.scope.apply })).toBe(false);
    expect(h.commit(token)).toBe(false);
    expect(h.win._pairAdvancedAndIntakeRowsByOrder()).toMatchObject({ skipped: true });
    expect(h.win.syncAdvancedGrowthRowsToBasic).toBeUndefined();
    const accepted = h.begin(); expect(h.commit(accepted)).toBe(true);
    h.originalAdvanced.inputs[2].value = '142';
    expect(h.win.vildaShouldPreserveRestoredGrowthSync('advanced', 'basic')).toBe(true);
  });

  it('repeated accepted finalizers keep an intervening edit source-owned', () => {
    const h = harness(), token = h.begin(); h.commit(token);
    h.originalAdvanced.inputs[2].value = '142';
    expect(h.commit(token)).toBe(true);
    expect(h.win.vildaShouldPreserveRestoredGrowthSync('advanced', 'basic')).toBe(true);
  });

  it('does not infer links from equal measurements, duplicate ages, or passive native IDs', () => {
    const h = harness();
    h.originalIntake.inputs.forEach((input, i) => { input.value = h.originalAdvanced.inputs[i].value; });
    h.originalAdvanced.dataset.advIntakeSyncId = 'old-order-pair';
    h.originalIntake.dataset.advIntakeSyncId = 'old-order-pair';
    const token = h.begin(); h.commit(token);
    h.originalAdvanced.inputs[2].value = '142';
    h.win._syncAdvRowToIntake(h.originalAdvanced);
    expect(h.originalIntake.inputs[2].value).toBe('141');
    expect(h.win.handleAdvancedMeasurementRowRemove(h.originalAdvanced)).toBe(true);
    expect(h.rows.intake).toEqual([h.originalIntake]);
  });

  it.each(['advanced', 'intake'])('keeps newly created %s pairs linked before calculation and across repeated edits/deletion', source => {
    const h = harness(), token = h.begin(); h.commit(token);
    h.win.calculateGrowthAdvanced.mockImplementation(() => {
      const row = h.rows.advanced.at(-1);
      expect(h.win._findIntakeHistoryRowBySyncId(row.dataset.advIntakeSyncId)).toBe(h.rows.intake.at(-1));
    });
    expect(source === 'advanced' ? h.win.handleAdvancedMeasurementAdd() : h.win.handleIntakeHistoryAdd()).toBe(true);
    h.win.calculateGrowthAdvanced.mockReset();
    expect(h.win.addAdvMeasurementRow).toHaveBeenCalledWith({ skipInitialRecalc: true });
    const advanced = h.rows.advanced.at(-1), intake = h.rows.intake.at(-1);
    ['9', '0', '136', '32'].forEach((value, i) => { advanced.inputs[i].value = value; });
    h.win._syncAdvRowToIntake(advanced); h.win._syncAdvRowToIntake(advanced);
    expect(intake.inputs.map(input => input.value)).toEqual(['9', '0', '136', '32']);
    intake.inputs[2].value = '137'; h.win._syncIntakeRowToAdv(intake);
    expect(advanced.inputs[2].value).toBe('137');
    expect(h.rows.advanced).toHaveLength(2); expect(h.rows.intake).toHaveLength(2);
    expect(h.rows.basic).toEqual([h.originalBasic]);
    expect(h.win.handleIntakeHistoryRowRemove(intake)).toBe(true);
    expect(h.rows.advanced).toEqual([h.originalAdvanced]); expect(h.rows.intake).toEqual([h.originalIntake]);
  });

  it.each(['throw', 'missing-return'])('rolls back both newly added rows when the second creation fails: %s', failure => {
    const h = harness(), token = h.begin(); h.commit(token);
    h.win.intakeAddRow.mockImplementationOnce(() => {
      h.add('intake', ['', '', '', '']);
      if (failure === 'throw') throw new Error('synthetic row creation failure');
      return undefined;
    });
    if (failure === 'throw') expect(() => h.win.handleAdvancedMeasurementAdd()).toThrow('synthetic row creation failure');
    else expect(h.win.handleAdvancedMeasurementAdd()).toBe(false);
    expect(h.rows.advanced).toEqual([h.originalAdvanced]); expect(h.rows.intake).toEqual([h.originalIntake]);
    expect(h.win.calculateGrowthAdvanced).not.toHaveBeenCalled();
  });

  it('does not reconstruct new-row links after another accepted Restore or F5 hydration', () => {
    const h = harness(), token = h.begin(); h.commit(token); h.win.handleAdvancedMeasurementAdd();
    const advanced = h.rows.advanced.at(-1), intake = h.rows.intake.at(-1);
    advanced.inputs[2].value = '136'; h.win._syncAdvRowToIntake(advanced);
    const restored = h.begin(); h.commit(restored);
    advanced.inputs[2].value = '137'; h.win._syncAdvRowToIntake(advanced);
    expect(intake.inputs[2].value).toBe('136');
  });

  it('does not let an unregistered row impersonate a created pair by copying its ID', () => {
    const h = harness(), token = h.begin(); h.commit(token); h.win.handleAdvancedMeasurementAdd();
    const advanced = h.rows.advanced.at(-1), intake = h.rows.intake.at(-1);
    h.originalAdvanced.dataset.advIntakeSyncId = advanced.dataset.advIntakeSyncId;
    h.originalAdvanced.inputs[2].value = '142'; h.win._syncAdvRowToIntake(h.originalAdvanced);
    expect(intake.inputs[2].value).toBe('');
    h.win.handleAdvancedMeasurementRowRemove(h.originalAdvanced);
    expect(h.rows.advanced).toContain(advanced); expect(h.rows.intake).toContain(intake);
  });

  it('blocks stale created-pair lookup after a key-session change', () => {
    const h = harness(), token = h.begin(); h.commit(token); h.win.handleAdvancedMeasurementAdd();
    const advanced = h.rows.advanced.at(-1), intake = h.rows.intake.at(-1);
    h.scope.generation += 1; advanced.inputs[2].value = '137'; h.win._syncAdvRowToIntake(advanced);
    expect(intake.inputs[2].value).toBe(''); expect(h.win.handleAdvancedMeasurementAdd()).toBe(false);
  });

  it('rejects stale finalizers after a newer accepted restore or actual Clear', () => {
    const h = harness(), old = h.begin(), current = h.begin();
    expect(h.commit(old)).toBe(false); expect(h.commit(current)).toBe(true);
    h.begin(null); expect(h.commit(current)).toBe(false);
    h.win._pairAdvancedAndIntakeRowsByOrder();
    expect(h.win._pairAdvancedAndIntakeRowsByOrderUntracked).toHaveBeenCalledOnce();
  });

  it.each(['owner', 'patient', 'apply', 'generation'])('rejects a finalizer from the previous %s scope', key => {
    const h = harness(), token = h.begin();
    h.scope[key] = typeof h.scope[key] === 'number' ? h.scope[key] + 1 : 'another-fictional-owner';
    expect(h.commit(token)).toBe(false);
  });
});

describe('ponowny wybór trybu wyników przy mieszanej historii ręcznej i GH', () => {
  function historia() {
    const { win } = harness();
    const basic = [
      { ageMonths: 96, height: 122, weight: 25 },
      { ageMonths: 102, height: 125.5, weight: 27 },
      { ageMonths: 108, height: 128.6, weight: 29.1 },
      { ageMonths: 114, height: 131.2, weight: 30.4 },
    ];
    const advanced = [2, 3, 0, 1].map(i => ({
      ageYears: Math.floor(basic[i].ageMonths / 12), ageMonthsPart: basic[i].ageMonths % 12,
      height: basic[i].height, weight: basic[i].weight,
      ghSync: i < 2, ghId: ['punkt-wlaczenia', 'punkt-kontynuacji'][i] || '',
      arrowEnabled: true, arrowComment: 'Adnotacja do pomiaru ' + i,
    }));
    win.advancedGrowthData = { measurements: advanced };
    win.basicGrowthData = { measurements: basic };
    win.CustomEvent = CustomEvent;
    win.document.dispatchEvent = vi.fn();
    win.dispatchEvent = vi.fn();
    vm.runInContext(funkcjaZ(appSrc, 'dispatchResultsModeSyncEvent'), win);

    return { win, basic, advanced };
  }

  it('zachowuje oba wiersze ręczne, oba identyfikatory GH i adnotacje przy zgodnych pomiarach', () => {
    const { win, basic, advanced } = historia();
    const before = structuredClone(advanced);
    win.dispatchResultsModeSyncEvent(true);
    expect(win.document.dispatchEvent.mock.calls[0][0].detail.professional).toBe(true);
    expect(win.calculateGrowthAdvanced).not.toHaveBeenCalled();
    expect(win.syncBasicGrowthRowsToAdvanced).toBeUndefined();
    expect(advanced).toEqual(before);
    win.dispatchResultsModeSyncEvent(false);
    expect(win.advancedGrowthData.measurements).toEqual(before);
    expect(win.basicGrowthData.measurements).toBe(basic);
  });

  it('nie przekazuje do Free punktu GH obok identycznego ręcznego pomiaru z własną metryką', () => {
    const { win, basic, advanced } = historia();
    const manual = { ...basic[0], uid: 'pomiar-ręczny', dateISO: '2025-06-02', boneAgeYears: 7.5 };
    basic.splice(0, basic.length, manual);
    const point = advanced[2];
    advanced.splice(0, advanced.length, { ...point, ghSync: false, ghId: '' }, point, { ...point });
    win.VildaGhPunkty = { wczytaj: () => [{ id: point.ghId, ageYears: 8, ageMonths: 0, height: 122, weight: 25 }] };
    const before = structuredClone(advanced);
    win.dispatchResultsModeSyncEvent(true);
    expect(basic).toEqual([manual]);
    win.dispatchResultsModeSyncEvent(false);
    expect(basic).toEqual([manual]);
    expect(advanced).toEqual(before);
    expect(win.syncAdvancedGrowthRowsToBasic).toBeUndefined();
  });

  it('pomija usunięty punkt lub stare wartości pozostające w tabeli po zmianie źródła', () => {
    const { win, basic, advanced } = historia();
    basic.splice(0, 2);
    const before = structuredClone(basic);
    win.VildaGhPunkty = { wczytaj: () => [{ id: advanced[2].ghId, ageYears: 8, ageMonths: 0, height: 123, weight: 25 }] };
    win.dispatchResultsModeSyncEvent(true);
    expect(win.syncAdvancedGrowthRowsToBasic).toBeUndefined();
    expect(win.basicGrowthData.measurements).toBe(basic);
    expect(basic).toEqual(before);
  });

  it.each([
    ['zmiana kolejności dwóch pomiarów ręcznych', (basic) => basic.push(basic.splice(2, 1)[0])],
    ['zmiana kolejności dwóch punktów GH', (basic) => basic.unshift(basic.splice(1, 1)[0])],
    ['identyczne wartości w pomiarze ręcznym i punkcie GH', (basic, advanced) => {
      Object.assign(basic[2], basic[0]);
      Object.assign(advanced[0], { ageYears: 8, ageMonthsPart: 0, height: 122, weight: 25 });
    }],
    ['nowy identyfikator źródłowy', (basic) => { basic[2].uid = 'drugi-pomiar'; }],
    ['data pomiaru źródłowego', (basic) => { basic[2].dateISO = '2025-07-01'; }],
    ['zmiana wieku kostnego', (basic) => { basic[2].boneAgeYears = 8.5; }],
    ['zmiana wzrostu', (basic) => { basic[2].height = 129; }],
    ['powtórzony identyfikator punktu GH', (_, advanced) => { advanced[3].ghId = advanced[2].ghId; }],
  ])('zachowuje osobno oba źródła i metadane, gdy wystąpi %s', (_, mutate) => {
    const { win, basic, advanced } = historia();
    mutate(basic, advanced);
    const before = structuredClone({basic, advanced});
    win.dispatchResultsModeSyncEvent(true);
    win.dispatchResultsModeSyncEvent(false);
    expect(win.reconcileGrowthHistoryModules).toBeUndefined();
    expect(win.advancedGrowthData.measurements).toEqual(before.advanced);
    expect(win.basicGrowthData.measurements).toEqual(before.basic);
  });
});
