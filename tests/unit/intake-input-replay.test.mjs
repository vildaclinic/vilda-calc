import vm from 'node:vm';
import { describe, expect, it, vi } from 'vitest';
import { appSrc, funkcjaZ, zrodlo } from '../support/silnik-bmi.mjs';

// Real event/reset/calculation orchestrators and real window-state commit.
// The supplied calculation model is deliberately fictional: this suite tests
// producer invalidation, while the clinical engine has its own reference tests.
const HISTORY = [
  { ageMonths: 84, ageYears: 7, height: 123, weight: 24 },
  { ageMonths: 96, ageYears: 8, height: 128, weight: 28 },
  { ageMonths: 108, ageYears: 9, height: 134, weight: 31 },
  { ageMonths: 120, ageYears: 10, height: 140, weight: 34 },
  { ageMonths: 144, ageYears: 12, height: 151, weight: 42 },
];
const clone = value => JSON.parse(JSON.stringify(value));

function harness() {
  class Element extends EventTarget {
    constructor(id, value = '') { super(); this.id = id; this.value = value; this.style = {}; this.html = ''; }
  }
  const elements = new Map(Object.entries({ age: '12', ageMonths: '0', sex: 'M', weight: '42', height: '151' })
    .map(([id, value]) => [id, new Element(id, value)]));
  for (const id of ['intakeCard', 'intakeMeasurements', 'intakeResults']) elements.set(id, new Element(id));
  const doc = new EventTarget();
  doc.getElementById = id => elements.get(id) || null;
  const scope = { patientId: 'fictional-intake-owner', ownerId: 'fictional-account', sequence: 7, unlocked: true, sessionGeneration: 1,
    choice: null, savedHere: null };
  function createVault() {
    const tokens = new WeakMap();
    return {
      getCurrentUser: () => ({ userId: scope.ownerId }), isUnlocked: () => scope.unlocked,
      captureSyncOperationSession() { const token = Object.freeze({}); tokens.set(token, scope.sessionGeneration); return token; },
      assertSyncOperationSession(token) {
        if (!tokens.has(token) || tokens.get(token) !== scope.sessionGeneration) throw new Error('SESSION_CHANGED');
        return true;
      },
    };
  }
  const win = {
    document: doc, Event, console,
    sessionStorage: { getItem: key => ({ vildaCurrentPatientId: scope.patientId, vildaLoadChoiceV1: scope.choice,
      vildaDobAgeZapisV1: scope.savedHere })[key] ?? null },
    VildaVault: createVault(),
    VildaDataImportExport: { getApplyLoadedDataSequence: () => scope.sequence },
    vildaAppClearHtml: el => { el.html = ''; },
    clearIntakeResultsAlertState: vi.fn(),
    debouncedIntakeCalc: vi.fn(),
    vildaCancelIntakeRestoreCalculation: vi.fn(),
    vildaIntakeRestoreCalculationCommitted: vi.fn(),
    vildaLogSwallowedCatch: vi.fn(),
    buildEstimatedIntakeCalcInputModel: () => ({ rows: clone(HISTORY) }),
    buildEstimatedIntakeLastObservedModel: () => ({}),
    buildEstimatedIntakeCalculationModel: input => ({ rows: input.rows,
      commitPlan: { action: 'set', rows: input.rows, intakeKcalPerDay: 2362 } }),
    getEstimatedIntakeCalcOutputTargets: () => ({ res: elements.get('intakeResults') }),
    hideEstimatedIntakeLegend: vi.fn(),
    buildEstimatedIntakeResultsRenderModel: () => ({}),
    applyEstimatedIntakeResultsRenderModel: () => {
      elements.get('intakeResults').html = '2362 kcal';
      elements.get('intakeMeasurements').html = 'five fictional rows';
    },
    runEstimatedIntakePostRenderRisk: vi.fn(),
  };
  win.window = win; win.globalThis = win;
  const context = vm.createContext(win);
  vm.runInContext(zrodlo('vilda_estimated_intake_runtime.js'), context);
  win.clearEstimatedIntakeWindowState = () => win.VildaEstimatedIntakeRuntime.clearEstimatedIntakeWindowState();
  win.commitEstimatedIntakeCalcModelWindowState = model => win.VildaEstimatedIntakeRuntime.commitEstimatedIntakeCalcModelWindowState(model);
  vm.runInContext('let vildaIntakeUserResetBasis=null; let intakeAutofilledOnce=false;', context);
  for (const name of ['vildaReadIntakeUserResetBasis', 'vildaSameIntakeUserResetBasis',
    'vildaRememberIntakeUserResetBasis', 'vildaCopyVerifiedSaveReceipt', 'resetIntakeCard', 'shouldSuspendIntakeUserReset',
    'vildaIntakeFormHasChosenVisit', 'vildaIntakeFormSavedHere', 'vildaIntakeFormIsNewMeasurement', 'vildaIntakeBasisMonths', 'vildaIntakeRowMonths',
    'wireAutosyncIntakeWithUserData', 'vildaHasIntakeCalculationDom', 'calcEstimatedIntake']) {
    vm.runInContext(funkcjaZ(appSrc, name), context, { filename: `app.js:${name}` });
  }
  win.wireAutosyncIntakeWithUserData();
  win.calcEstimatedIntake();
  function event(id, type = 'change', value) {
    const el = elements.get(id);
    if (value !== undefined) el.value = value;
    el.dispatchEvent(new Event(type));
  }
  function patientLoaded(detail) {
    const event = new Event('vilda:patient-loaded');
    Object.defineProperty(event, 'detail', { value: detail }); doc.dispatchEvent(event);
  }
  function state() { return clone({ history: win.intakeHistory, kcal: win.intakeEstimatedKcalPerDay,
    rows: elements.get('intakeMeasurements').html, result: elements.get('intakeResults').html }); }
  return { win, scope, elements, event, patientLoaded, state, createVault };
}

describe('estimated intake: replay is not a patient edit', () => {
  it('retains exact five-row history and computed result across delayed input/change replay', () => {
    const h = harness(), before = h.state();
    expect(before.history).toHaveLength(5); expect(before.kcal).toBe(2362);
    for (const id of ['age', 'ageMonths', 'sex', 'weight', 'height']) {
      h.event(id, 'input'); h.event(id, 'change');
      expect(h.state()).toEqual(before);
    }
  });

  it.each(['age', 'ageMonths', 'sex', 'weight', 'height'])('real %s changes still clear the old result and table', id => {
    const h = harness();
    h.event(id, 'input', id === 'sex' ? 'F' : '1');
    expect(h.state()).toEqual({ history: null, kcal: null, rows: '', result: '' });
    h.win.calcEstimatedIntake();
    const recalculated = h.state();
    h.event(id, 'change');
    expect(h.state()).toEqual(recalculated);
  });

  it.each(['current', 'other patient', 'other visit', 'other source snapshot'])(
    'retains intake rows for a weight correction only in its bound visit: %s', kind => {
      const h = harness(), before = h.state();
      h.win.VildaHomeEncounter = {state: () => ({mode: 'edit', visitId: 'visit-A',
        snapshotId: 'record-A', sourceSnapshotId: kind === 'other source snapshot' ? 'record-B' : 'record-A'})};
      h.win.VildaVisitContext = {capture: () => ({
        patientId: kind === 'other patient' ? 'fictional-other' : h.scope.patientId,
        visitId: kind === 'other visit' ? 'visit-B' : 'visit-A',
      })};
      h.event('weight', 'input', '43');
      expect(h.state()).toEqual({ history: null, kcal: null, rows: kind === 'current' ? before.rows : '', result: '' });
      expect(h.win.debouncedIntakeCalc).toHaveBeenCalledTimes(kind === 'current' ? 1 : 0);
    },
  );

  // A patient whose only visit is in the trash starts a visit that has no source. Its rows used to disappear,
  // and a measurement joined with the growth table then blocked the save.
  it.each(['current', 'other patient', 'other visit', 'no visit ID'])(
    'retains intake rows of a first visit without a source visit only in that visit: %s', kind => {
      const h = harness(), before = h.state(), kept = kind === 'current';
      h.win.VildaHomeEncounter = { state: () => ({ mode: 'new', visitId: kind === 'no visit ID' ? null : 'visit-A',
        snapshotId: null, sourceSnapshotId: null }) };
      h.win.VildaVisitContext = { capture: () => ({
        patientId: kind === 'other patient' ? 'fictional-other' : h.scope.patientId,
        visitId: kind === 'other visit' ? 'visit-B' : kind === 'no visit ID' ? null : 'visit-A',
      }) };
      h.event('weight', 'input', '43');
      expect(h.state()).toEqual({ history: null, kcal: null, rows: kept ? before.rows : '', result: '' });
      expect(h.win.debouncedIntakeCalc).toHaveBeenCalledTimes(kept ? 1 : 0);
    },
  );

  // The rows belong to the open visit, linked with the growth table or not. Clearing them would store the visit without
  // them, and a linked row lost from one table only would block the save.
  const KEPT = ['current', 'plan being confirmed', 'unlinked', 'linked blank'];
  it.each([
    ['new', 'age', 'current'], ['new', 'ageMonths', 'current'], ['edit', 'sex', 'current'],
    ['new', 'age', 'plan being confirmed'], ['edit', 'ageMonths', 'plan being confirmed'],
    ['new', 'age', 'unlinked'], ['edit', 'ageMonths', 'unlinked'], ['new', 'age', 'linked blank'],
    ['new', 'age', 'other visit'], ['new', 'age', 'other patient'], ['edit', 'age', 'other snapshot'],
    ['new', 'age', 'other session'], ['new', 'age', 'other load'], ['edit', 'age', 'loading'],
    ['new', 'age', 'detached'], ['new', 'age', 'unlinked blank'], ['new', 'age', 'Free'],
  ])('invalidates the estimate and keeps the rows only in the same PRO visit (%s, %s, %s)', (mode, field, kind) => {
    const h = harness(), before = h.state(), kept = KEPT.includes(kind);
    h.win.VildaHomeEncounter = { state: () => ({ mode, visitId: 'visit-A',
      snapshotId: 'record-A', sourceSnapshotId: kind === 'other snapshot' ? 'record-B' : 'record-A' }) };
    h.win.VildaVisitContext = { capture: () => ({
      patientId: kind === 'other patient' ? 'different' : h.scope.patientId,
      visitId: kind === 'other visit' ? 'visit-B' : 'visit-A',
    }) };
    h.win.VildaGrowthMode = { pro: () => !['Free', 'plan being confirmed'].includes(kind), free: () => kind === 'Free' };
    const intake = {};
    h.win.vildaCurrentGrowthHistoryRestore = () => ({
      loading: kind === 'loading',
      createdPairs: kind.startsWith('unlinked') ? [] : [{ id: 'one', intake }],
    });
    h.win._getIntakeHistoryRows = () => kind === 'detached' ? [] : [intake];
    h.win._intakeRowHasAnyData = () => !kind.endsWith('blank');
    if (kind === 'other session') h.scope.sessionGeneration++;
    if (kind === 'other load') h.scope.sequence++;
    h.event(field, 'input', field === 'sex' ? 'F' : '3');
    expect(h.state()).toEqual({ history: null, kcal: null, rows: kept ? before.rows : '', result: '' });
    expect(h.win.debouncedIntakeCalc).toHaveBeenCalledTimes(kept ? 1 : 0);
  });

  // A Free account has no Gabinet visit. The earlier measurements of a loaded child stay in the restored visit, in the
  // one saved here and in a new measurement (owner decision 2026-12-23): after a change of weight or height, and when
  // the app counts the age again from the birth date of the record. Anything else clears the table.
  const intakeRow = months => ({ querySelector: field => ({
    '.intake-ageY': { value: String(Math.floor(months / 12)) }, '.intake-ageM': { value: String(months % 12) },
  })[field] ?? null });
  const FREE = {
    weight: h => h.event('weight', 'input', '43'),
    height: h => h.event('height', 'input', '152'),
    age: h => { h.elements.get('weight').value = '43'; h.event('ageMonths', 'input', '6'); },
  };
  function freeAccount({ dob = 'record', loading = false, blocked = false, rows = true, restored = true, mode = 'free',
    choice = 'restore', savedHere = null, age = '12', row = 144 } = {}) {
    const h = harness();
    h.elements.get('age').value = age;
    h.win.vildaRememberIntakeUserResetBasis();
    Object.assign(h.scope, { choice, savedHere });
    Object.assign(h.win, {
      VildaHomeEncounter: { state: () => ({ mode: 'browse', visitId: null, snapshotId: null, sourceSnapshotId: null }) },
      VildaVisitContext: { capture: () => ({ patientId: h.scope.patientId, visitId: null }) },
      VildaGrowthMode: { pro: () => mode === 'pro', free: () => mode === 'free', pending: () => mode === 'pending' },
      VildaPersistence: { isGrowthSessionBlocked: () => blocked },
      vildaCurrentGrowthHistoryRestore: () => restored ? { loading, createdPairs: [] } : null,
      _getIntakeHistoryRows: () => [intakeRow(row)], _intakeRowHasAnyData: () => rows,
    });
    h.elements.set('dobInput', { dataset: dob ? { dobSource: dob } : {} });
    return h;
  }
  const CLEARED = { history: null, kcal: null, rows: '', result: '' };
  // A blank age. An earlier measurement from the age of 18 decides whether it is an adult.
  function noAge(h, months) {
    h.elements.get('age').value = ''; h.elements.get('ageMonths').value = months;
    h.win.calcEstimatedIntake();
  }

  it.each([
    ['a restored visit', {}], ['a new measurement', { choice: 'new' }],
    ['a new measurement saved in this tab', { choice: 'new', savedHere: '1' }],
    ['a visit saved in this tab after a chooser closed without a choice', { choice: null, savedHere: '1' }],
  ])('Free: keeps the earlier measurements of a loaded child, the old result does not stay (%s)', (_name, options) => {
    for (const change of Object.values(FREE)) {
      const h = freeAccount(options), before = h.state();
      change(h);
      expect(h.state()).toEqual({ ...CLEARED, rows: before.rows });
      expect(h.win.debouncedIntakeCalc).toHaveBeenCalledOnce();
      h.win.calcEstimatedIntake();
      expect(h.state()).toEqual(before);
    }
  });

  it.each([
    ['no loaded record', { restored: false }], ['a record that is still loading', { loading: true }],
    ['a chooser closed without a choice', { choice: null }], ['an unknown choice', { choice: 'other' }],
    ['no access to the session of the tab', {}, h => {
      Object.defineProperty(h.win, 'sessionStorage', { get() { throw new Error('denied'); } });
      h.win._vildaCurrentPatientId = h.scope.patientId;
      h.win.vildaRememberIntakeUserResetBasis();
    }],
    ['a plan changed in the open tab', { blocked: true }], ['no earlier measurement', { rows: false }],
    ['a PRO plan without an open visit', { mode: 'pro' }], ['a plan being confirmed', { mode: 'pending' }],
    ['another patient', {}, h => { h.scope.patientId = 'fictional-other'; }],
    ['no patient', {}, h => { h.scope.patientId = null; }],
    ['another account', {}, h => { h.scope.ownerId = 'fictional-other-account'; }],
    ['another load', {}, h => { h.scope.sequence++; }],
    ['another session', {}, h => { h.scope.sessionGeneration++; }],
    ['a locked account', {}, h => { h.scope.unlocked = false; }],
    ['another sex', {}, h => { h.elements.get('sex').value = 'F'; }],
  ])('Free: clears the table as before with %s', (_name, options, prepare = () => {}) => {
    for (const choice of ['restore', 'new']) for (const change of Object.values(FREE)) {
      const h = freeAccount({ choice, ...options });
      prepare(h);
      change(h);
      expect(h.state()).toEqual(CLEARED);
    }
  });

  it.each([
    ['age without a birth date in the record', { dob: '' }, 'age'],
    ['age counted from a birth date that is not from the record', { dob: 'typed' }, 'age'],
    ['sex', {}, h => h.event('sex', 'input', 'F')],
    ['weight after an age changed without its own event', {}, h => { h.elements.get('age').value = '11'; h.event('weight', 'input', '43'); }],
    ['weight without an age', {}, h => { noAge(h, ''); FREE.weight(h); }],
    ['height with zero months and no years', {}, h => { noAge(h, '0'); FREE.height(h); }],
  ])('Free: clears the table as before after a change of %s', (_name, options, change) => {
    for (const choice of ['restore', 'new']) {
      const h = freeAccount({ choice, ...options });
      (FREE[change] || change)(h);
      expect(h.state()).toEqual(CLEARED);
    }
  });

  // P-FREE-DOROSLY-HISTORIA (accepted by the owner on 2026-12-30): an adult keeps the earlier measurements, too.
  const ADULT = { age: '40', row: 456 }, DIMENSIONS = [FREE.weight, FREE.height];
  const kept = (h, change) => {
    const before = h.state();
    change(h);
    expect(h.state()).toEqual({ ...CLEARED, rows: before.rows });
    expect(h.win.debouncedIntakeCalc).toHaveBeenCalled();
  };

  it('Free: keeps the earlier measurements of a loaded adult and on the 18th birthday', () => {
    for (const choice of ['restore', 'new']) {
      for (const change of Object.values(FREE)) kept(freeAccount({ ...ADULT, choice }), change);
      kept(freeAccount({ age: '17', choice }), h => { h.elements.get('weight').value = '43'; h.event('age', 'input', '18'); });
    }
  });

  it('Free: keeps them while the age of an adult without a birth date is typed in a new measurement', () => {
    const h = freeAccount({ ...ADULT, dob: '', choice: 'new' });
    for (const [id, value] of [['age', ''], ['height', '166'], ['age', '4'], ['age', '41'], ['ageMonths', '2'], ['weight', '66']]) {
      kept(h, () => h.event(id, 'input', value));
      h.win.calcEstimatedIntake();
    }
  });

  it('Free: keeps them for an adult without a card, and for one saved from the form, only with the same age and sex', () => {
    for (const options of [{ restored: false }, {}]) for (const change of DIMENSIONS) {
      const h = freeAccount({ ...ADULT, dob: '', choice: null, ...options });
      h.scope.patientId = null; h.win.vildaRememberIntakeUserResetBasis();
      kept(h, change);
    }
    // A person from a loaded file: the app counts the age again from its birth date.
    const file = freeAccount({ ...ADULT, choice: null });
    file.scope.patientId = null; file.win.vildaRememberIntakeUserResetBasis();
    kept(file, FREE.age);
    for (const change of DIMENSIONS) {
      kept(freeAccount({ ...ADULT, dob: '', restored: false, choice: 'restore', savedHere: '1' }), change);
    }
  });

  it.each([
    ['a chooser closed without a choice', { choice: null }], ['a record that is still loading', { loading: true }],
    ['a plan changed in the open tab', { blocked: true }], ['no earlier measurement', { rows: false }],
    ['rows that belong to no restored record', { restored: false }],
    ['another patient', {}, h => { h.scope.patientId = 'fictional-other'; }],
    ['another load', {}, h => { h.scope.sequence++; }],
    ['another sex', {}, h => { h.elements.get('sex').value = 'F'; }],
  ])('Free: still clears the table of an adult with %s', (_name, options, prepare = () => {}) => {
    for (const change of Object.values(FREE)) {
      const h = freeAccount({ ...ADULT, ...options });
      prepare(h);
      change(h);
      expect(h.state()).toEqual(CLEARED);
    }
  });

  it('Free: an age typed by hand clears the restored visit of an adult as before, and keeps the growth rows', () => {
    const h = freeAccount({ ...ADULT, dob: '' });
    h.win.vildaReleaseAdultBasicGrowth = vi.fn();
    h.event('age', 'input', '41');
    expect(h.state()).toEqual(CLEARED);
    expect(h.win.vildaReleaseAdultBasicGrowth).not.toHaveBeenCalled();
  });

  it.each([
    ['age', '40', '41', [true]], ['age', '40', '9', [true]], ['age', '9', '40', [false]], ['sex', '40', 'F', [true]],
    ['age', '9', '10', null], ['sex', '9', 'F', null],
  ])('Free, no card: a change of %s from %s to %s clears both histories only for an adult', (field, age, value, call) => {
    const h = freeAccount({ age, row: 60, dob: '', restored: false, choice: null }), release = h.win.vildaReleaseAdultBasicGrowth = vi.fn();
    h.scope.patientId = null; h.win.vildaRememberIntakeUserResetBasis();
    h.event(field, 'input', value);
    expect(h.state()).toEqual(CLEARED);
    expect(release.mock.calls).toEqual(call ? [call] : []);
  });

  it('Free, no card: a zero typed into blank months is the same age and keeps both histories of an adult', () => {
    const h = freeAccount({ ...ADULT, dob: '', restored: false, choice: null }), release = h.win.vildaReleaseAdultBasicGrowth = vi.fn();
    h.scope.patientId = null; h.elements.get('ageMonths').value = ''; h.win.vildaRememberIntakeUserResetBasis();
    kept(h, () => h.event('ageMonths', 'input', '0'));
    h.win.calcEstimatedIntake();
    kept(h, () => h.event('ageMonths', 'input', ''));
    expect(release).not.toHaveBeenCalled();
    h.win.calcEstimatedIntake();
    h.event('ageMonths', 'input', '6');
    expect(h.state()).toEqual(CLEARED);
    expect(release.mock.calls).toEqual([[true]]);
  });

  // "New measurement" blanks weight and height. The first typed value must not empty the table: the last saved
  // measurement is an earlier one here. There is no complete current row until both values are in.
  it.each([['weight', 'height'], ['height', 'weight']])(
    'Free: a new measurement typed as %s, then %s keeps every earlier measurement', (first, second) => {
      const h = freeAccount({ choice: 'new' }), rows = h.state().rows, remove = vi.fn(), typed = { weight: '43', height: '152' };
      h.win.document.querySelector = () => ({ remove });
      for (const id of [first, second]) h.elements.get(id).value = '';
      h.win.calcEstimatedIntake();
      h.event(first, 'input', typed[first]);
      expect(h.state()).toEqual({ ...CLEARED, rows });
      expect(remove).toHaveBeenCalledOnce();
      h.event(second, 'input', typed[second]);
      expect(h.state()).toEqual({ ...CLEARED, rows });
      expect(remove).toHaveBeenCalledOnce();
      expect(h.win.debouncedIntakeCalc).toHaveBeenCalledTimes(2);
    },
  );

  it.each(['age', 'height', 'weight'])('drops only the stale current row while %s is blank', field => {
    const h = harness(), before = h.state(), intake = {}, remove = vi.fn();
    h.win.document.querySelector = selector =>
      selector === '#intakeMeasurements .measure-row-intake[data-locked="true"]' ? { remove } : null;
    h.win.VildaHomeEncounter = { state: () => ({ mode: 'new', visitId: 'v', sourceSnapshotId: 's' }) };
    h.win.VildaVisitContext = { capture: () => ({ patientId: h.scope.patientId, visitId: 'v' }) };
    h.win.VildaGrowthMode = { pro: () => true, free: () => false };
    h.win.vildaCurrentGrowthHistoryRestore = () => ({ createdPairs: [{ id: 'one', intake }] });
    h.win._getIntakeHistoryRows = () => [intake];
    h.win._intakeRowHasAnyData = () => true;
    if (field === 'age') h.event('ageMonths', 'input', '');
    expect(remove).not.toHaveBeenCalled();
    h.event(field, 'input', '');
    h.event(field, 'change');
    expect(remove).toHaveBeenCalledTimes(1);
    expect(h.state()).toEqual({ history: null, kcal: null, rows: before.rows, result: '' });
  });

  it('treats equivalent accepted numeric formatting as unchanged, without accepting invalid prefixes', () => {
    const h = harness(), before = h.state();
    h.event('height', 'change', '151.00');
    h.event('weight', 'change', '4.2e1');
    expect(h.state()).toEqual(before);
    h.event('height', 'change', '151x');
    expect(h.win.intakeHistory).toBeNull();
  });

  it.each([['0', ''], ['', '0'], ['0', '-'], ['-', ''], ['1,5', '1.5']])(
    'distinguishes %j from %j', (before, after) => {
      const h = harness();
      h.elements.get('ageMonths').value = before;
      h.win.calcEstimatedIntake();
      h.event('ageMonths', 'change', after);
      expect(h.win.intakeHistory).toBeNull();
    },
  );

  it.each(['__vildaPersistRestoring', '__vildaSuspendIntakeUserReset'])('observes accepted %s events before a late identical replay', flag => {
    const h = harness();
    h.win[flag] = true; h.scope.sequence += 1;
    h.event('height', 'input', '152'); h.event('ageMonths', 'change', '1');
    h.win[flag] = false;
    const restored = h.state();
    h.event('height'); h.event('ageMonths');
    expect(h.state()).toEqual(restored);
    h.event('weight', 'input', '43');
    expect(h.win.intakeHistory).toBeNull();
  });

  it('accepts a silently restored basis only after an actual successful calculation commit', () => {
    const h = harness();
    h.scope.sequence += 1;
    h.elements.get('height').value = '152';
    h.win.calcEstimatedIntake();
    const calculated = h.state();
    h.event('height');
    expect(h.state()).toEqual(calculated);
  });

  it('does not bless changed inputs when calculation cannot commit or changes context during commit', () => {
    for (const failure of ['throw', 'no-target', 'changed-context']) {
      const h = harness();
      h.elements.get('height').value = '152';
      if (failure === 'throw') h.win.commitEstimatedIntakeCalcModelWindowState = () => { throw new Error('fictional commit refusal'); };
      if (failure === 'no-target') h.win.getEstimatedIntakeCalcOutputTargets = () => null;
      if (failure === 'changed-context') {
        const original = h.win.commitEstimatedIntakeCalcModelWindowState;
        h.win.commitEstimatedIntakeCalcModelWindowState = model => { const result = original(model); h.scope.sequence += 1; return result; };
      }
      h.win.calcEstimatedIntake(); h.event('height');
      expect(h.win.intakeHistory, failure).toBeNull();
    }
  });

  it.each(['patientId', 'ownerId', 'sequence', 'unlocked'])('invalidates the old result when %s changes despite equal measurements', key => {
    const h = harness();
    h.scope[key] = key === 'unlocked' ? false : key === 'sequence' ? 8 : 'another-fictional-owner';
    h.event('height'); expect(h.win.intakeHistory).toBeNull();
  });

  it('invalidates an old result after same-account lock/unlock between identical input replays', () => {
    const h = harness();
    h.scope.sessionGeneration += 1;
    h.event('height');
    expect(h.win.intakeHistory).toBeNull();
  });

  it('invalidates an old result if the Vault instance changes with the same account, patient and apply sequence', () => {
    const h = harness(); h.win.VildaVault = h.createVault();
    h.event('height');
    expect(h.win.intakeHistory).toBeNull();
  });

  it('allows the new key session to acquire a result only through an actual successful calculation commit', () => {
    const h = harness(); h.scope.sessionGeneration += 1;
    h.win.calcEstimatedIntake();
    const current = h.state(); h.event('height');
    expect(h.state()).toEqual(current);
  });

  it('only adopts a confirmed first save PID for the unchanged same-owner result', () => {
    const h = harness();
    h.scope.patientId = null; h.win.calcEstimatedIntake();
    const before = h.state(); h.scope.patientId = 'fictional-first-save';
    h.patientLoaded({ source: 'save', patientId: h.scope.patientId, applySequence: h.scope.sequence, referenceVerified: true });
    h.event('height'); expect(h.state()).toEqual(before);
  });

  it('adopts the first verified Save after a later native listener publishes PID', async () => {
    const h = harness(); h.scope.patientId = null; h.win.calcEstimatedIntake(); const before = h.state();
    h.win.document.addEventListener('vilda:patient-loaded', () => { h.scope.patientId = 'fictional-late-pid'; });
    const detail = { source: 'save', patientId: 'fictional-late-pid', applySequence: h.scope.sequence, referenceVerified: true };
    h.patientLoaded(detail); detail.patientId = 'mutated-after-dispatch';
    await Promise.resolve(); await Promise.resolve();
    h.event('height', 'input'); h.event('height', 'change'); expect(h.state()).toEqual(before);
  });

  it.each(['input', 'key', 'apply'])('does not adopt across a pending %s change after the Save event', async kind => {
    const h = harness(); h.scope.patientId = null; h.win.calcEstimatedIntake();
    h.patientLoaded({ source: 'save', patientId: 'fictional-late-pid', applySequence: h.scope.sequence, referenceVerified: true });
    if (kind === 'input') h.event('height', 'input', '152');
    if (kind === 'key') h.scope.sessionGeneration += 1;
    if (kind === 'apply') h.scope.sequence += 1;
    h.scope.patientId = 'fictional-late-pid'; await Promise.resolve(); await Promise.resolve();
    h.event('weight', 'change'); expect(h.win.intakeHistory).toBeNull();
  });

  it.each([
    { source: 'restore' }, { referenceVerified: false }, { patientId: 'stale-fictional-patient' }, { applySequence: 6 },
  ])('does not trust a stale or unconfirmed save notification: %j', change => {
    const h = harness();
    h.scope.patientId = null; h.win.calcEstimatedIntake();
    h.scope.patientId = 'fictional-first-save';
    h.patientLoaded({ source: 'save', patientId: h.scope.patientId, applySequence: h.scope.sequence, referenceVerified: true, ...change });
    h.event('height'); expect(h.win.intakeHistory).toBeNull();
  });

  it('does not use an unscoped restore notification to acknowledge a genuine silent change', () => {
    const h = harness(); h.elements.get('height').value = '152';
    h.win.document.dispatchEvent(new Event('vilda:main-session-restored'));
    h.event('height'); expect(h.win.intakeHistory).toBeNull();
  });

  it('keeps explicit reset unconditional even when every input is identical', () => {
    const h = harness(); h.win.resetIntakeCard();
    expect(h.state()).toEqual({ history: null, kcal: null, rows: '', result: '' });
  });
});
