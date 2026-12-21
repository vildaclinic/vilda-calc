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
    sessionStorage: { getItem: () => scope.patient }, VildaVault: vault,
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
    '_intkRows', '_intakeRowHasAnyData', '_rowHasAnyData', '_ensureAtLeastOneIntakeHistoryRow', '_pairAdvancedAndIntakeRowsByOrder']) {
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
