import vm from 'node:vm';
import { parse } from 'acorn';
import { describe, expect, it, vi } from 'vitest';
import { appSrc, funkcjaZ, zrodlo } from '../support/silnik-bmi.mjs';

const shellSrc = zrodlo('vilda_shell.js');

const CURRENT = { ageMonths: 156, ageYears: 13, height: 158, weight: 46 };
const HISTORY = { ageMonths: 120, ageYears: 10, height: 141, weight: 33 };
const clone = value => JSON.parse(JSON.stringify(value));

function harness() {
  const timers = [], elements = new Map(['intakeCard', 'intakeMeasurements', 'intakeResults'].map(id => [id, { style: {} }]));
  const data = { rows: [HISTORY, CURRENT], generation: 1, locked: false, throwModel: false, render: null };
  const win = {
    document: { getElementById: id => elements.get(id) || null, dispatchEvent: vi.fn() },
    CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options?.detail; } },
    setTimeout: vi.fn((callback, delay) => { const job = { callback, delay, cancelled: false }; timers.push(job); return job; }),
    clearTimeout: job => { if (job) job.cancelled = true; },
    vildaReadIntakeUserResetBasis: () => data.locked ? null : { generation: data.generation },
    vildaSameIntakeUserResetBasis: (a, b) => !!a && !!b && a.generation === b.generation,
    vildaRememberIntakeUserResetBasis: vi.fn(),
    buildEstimatedIntakeCalcInputModel: () => ({ rows: clone(data.rows) }),
    buildEstimatedIntakeLastObservedModel: () => ({}),
    buildEstimatedIntakeCalculationModel(input) {
      if (data.throwModel) throw new Error('fictional calculation failure');
      return { rows: input.rows, commitPlan: { action: input.rows.length ? 'set' : 'clear', rows: input.rows, intakeKcalPerDay: 1900 } };
    },
    getEstimatedIntakeCalcOutputTargets: () => ({ res: elements.get('intakeResults') }),
    hideEstimatedIntakeLegend() {}, clearIntakeResultsAlertState() {},
    buildEstimatedIntakeResultsRenderModel: () => ({}),
    applyEstimatedIntakeResultsRenderModel: () => data.render?.(),
    runEstimatedIntakePostRenderRisk: vi.fn(), vildaLogSwallowedCatch: vi.fn(),
    vildaAppClearHtml() {},
  };
  win.window = win; win.globalThis = win;
  const context = vm.createContext(win);
  vm.runInContext('let intakeTimer=null,intakeAutofilledOnce=false,vildaIntakeCalculationJob=null,vildaIntakeRunningCalculation=null,vildaIntakeRestoreCalculation=null,vildaGrowthHistoryRestoreState=null;', context);
  win.vildaReadGrowthHistoryOwner = () => ({ generation: data.generation });
  vm.runInContext(zrodlo('vilda_estimated_intake_runtime.js'), context);
  win.clearEstimatedIntakeWindowState = () => win.VildaEstimatedIntakeRuntime.clearEstimatedIntakeWindowState();
  win.commitEstimatedIntakeCalcModelWindowState = model => win.VildaEstimatedIntakeRuntime.commitEstimatedIntakeCalcModelWindowState(model);
  for (const name of ['vildaHasIntakeCalculationDom', 'vildaGetIntakeRestoreReadiness', 'vildaNotifyIntakeRestoreReadiness',
    'vildaCancelIntakeRestoreCalculation', 'vildaBeginIntakeRestoreCalculation', 'vildaFinishIntakeRestoreCalculation',
    'vildaIntakeRestoreCalculationCommitted', 'vildaRunIntakeCalculationJob', 'vildaFlushPendingIntakeForVisit', 'debouncedIntakeCalc', 'calcEstimatedIntake',
    'resetIntakeCard', 'vildaBeginGrowthHistoryRestore', 'vildaRefreshMainSessionIntake']) {
    vm.runInContext(funkcjaZ(appSrc, name), context, { filename: `app.js:${name}` });
  }
  win.intakeHistory = [clone(CURRENT)];
  function restore() { const token = win.vildaBeginIntakeRestoreCalculation(); win.debouncedIntakeCalc(); win.vildaFinishIntakeRestoreCalculation(token); return token; }
  return { win, data, timers, elements, restore, run: (index = timers.length - 1) => timers[index].callback(), readiness: () => win.vildaGetIntakeRestoreReadiness() };
}

describe('native intake restore calculation readiness', () => {
  it('skips both scheduled and direct calculations in DocPro without intake DOM', () => {
    const h = harness();
    h.elements.clear();
    const read = vi.spyOn(h.win, 'vildaReadIntakeUserResetBasis');
    const model = vi.spyOn(h.win, 'buildEstimatedIntakeCalcInputModel');
    h.restore();
    h.win.calcEstimatedIntake();
    expect(h.timers).toHaveLength(0);
    expect(read).not.toHaveBeenCalled();
    expect(model).not.toHaveBeenCalled();
    expect(h.readiness()).toEqual({ pending: false, failed: false });
    expect(h.win.vildaFlushPendingIntakeForVisit()).toBe(true);
    expect(h.win.intakeHistory).toEqual([CURRENT]);
  });

  it('still computes a collapsed Start card before handing the visit to DocPro', () => {
    const h = harness();
    h.elements.get('intakeCard').hidden = true;
    h.win.debouncedIntakeCalc();
    expect(h.timers).toHaveLength(1);
    expect(h.win.vildaFlushPendingIntakeForVisit()).toBe(true);
    expect(h.win.intakeHistory).toEqual([HISTORY, CURRENT]);
    expect(h.win.intakeEstimatedKcalPerDay).toBe(1900);
  });

  it('blocks restored DOM until the already scheduled native model commits, without adding calculations or timers', () => {
    const h = harness(); h.restore();
    expect(h.readiness()).toEqual({ pending: true, failed: false });
    expect(h.win.intakeHistory).toEqual([CURRENT]); expect(h.timers).toHaveLength(1); expect(h.timers[0].delay).toBe(200);
    h.run();
    expect(h.readiness()).toEqual({ pending: false, failed: false });
    expect(h.win.intakeHistory).toEqual([HISTORY, CURRENT]); expect(h.win.intakeEstimatedKcalPerDay).toBe(1900);
    expect(h.timers).toHaveLength(1);
    expect(h.win.document.dispatchEvent.mock.calls.map(([event]) => ({ type: event.type, detail: event.detail }))).toEqual([
      { type: 'vilda:intake-restore-readiness', detail: { pending: true, failed: false } },
      { type: 'vilda:intake-restore-readiness', detail: { pending: false, failed: false } },
    ]);
  });

  it('keeps ordinary typing outside the restore barrier', () => {
    const h = harness(); h.win.debouncedIntakeCalc();
    expect(h.readiness()).toEqual({ pending: false, failed: false }); h.run();
    expect(h.win.document.dispatchEvent).not.toHaveBeenCalled();
  });

  it('submits the latest ordinary calculation exactly once and leaves a restore under its own barrier', () => {
    const h = harness();
    h.win.debouncedIntakeCalc();
    h.data.rows = [HISTORY, { ...CURRENT, height: 159, weight: 47 }];
    h.win.debouncedIntakeCalc();
    expect(h.win.vildaFlushPendingIntakeForVisit()).toBe(true);
    expect(h.win.intakeHistory).toEqual(h.data.rows);
    expect(h.win.intakeEstimatedKcalPerDay).toBe(1900);
    h.run(0); h.run(1);
    expect(h.win.vildaRememberIntakeUserResetBasis).toHaveBeenCalledTimes(1);
    h.restore();
    expect(h.win.vildaFlushPendingIntakeForVisit()).toBe(false);
    expect(h.readiness().pending).toBe(true);
    h.run();
    expect(h.readiness().pending).toBe(false);
  });

  it('keeps the queued calculation when the model cannot confirm the latest inputs', () => {
    const h = harness();
    h.win.debouncedIntakeCalc();
    h.data.throwModel = true;
    expect(h.win.vildaFlushPendingIntakeForVisit()).toBe(false);
    expect(h.timers[0].cancelled).toBe(false);
    expect(h.win.intakeHistory).toEqual([CURRENT]);
    h.data.throwModel = false;
    h.run();
    expect(h.win.intakeHistory).toEqual([HISTORY, CURRENT]);
  });

  it('finishes an unchanged replay whose complete model is already current', () => {
    const h = harness(); h.win.calcEstimatedIntake();
    const history = clone(h.win.intakeHistory), result = h.win.intakeEstimatedKcalPerDay;
    h.restore(); h.run();
    expect(h.readiness()).toEqual({ pending: false, failed: false });
    expect(h.win.intakeHistory).toEqual(history); expect(h.win.intakeEstimatedKcalPerDay).toBe(result);
    expect(h.timers).toHaveLength(1);
  });

  it('finishes immediately when the native finalizer scheduled no calculation', () => {
    const h = harness(), token = h.win.vildaBeginIntakeRestoreCalculation();
    h.win.vildaFinishIntakeRestoreCalculation(token);
    expect(h.readiness()).toEqual({ pending: false, failed: false }); expect(h.timers).toEqual([]);
  });

  it('follows replacement of the actual debounce job and rejects a retired callback', () => {
    const h = harness(); h.restore(); h.win.debouncedIntakeCalc();
    expect(h.timers[0].cancelled).toBe(true); h.run(0);
    expect(h.readiness().pending).toBe(true); expect(h.win.intakeHistory).toEqual([CURRENT]);
    h.run(1); expect(h.readiness()).toEqual({ pending: false, failed: false });
  });

  it('accepts the native insufficient-data clear as a completed result', () => {
    const h = harness(); h.data.rows = []; h.restore(); h.run();
    expect(h.win.intakeHistory).toBeNull(); expect(h.readiness()).toEqual({ pending: false, failed: false });
  });

  it.each(['model', 'commit'])('fails closed after a %s error and recovers through the next native calculation', kind => {
    const h = harness(), commit = h.win.commitEstimatedIntakeCalcModelWindowState;
    if (kind === 'model') h.data.throwModel = true;
    else h.win.commitEstimatedIntakeCalcModelWindowState = () => { throw new Error('fictional commit failure'); };
    h.restore();
    if (kind === 'model') expect(() => h.run()).toThrow('fictional calculation failure'); else h.run();
    expect(h.readiness()).toEqual({ pending: false, failed: true }); expect(h.win.intakeHistory).toEqual([CURRENT]);
    h.data.throwModel = false; h.win.commitEstimatedIntakeCalcModelWindowState = commit;
    h.win.debouncedIntakeCalc(); expect(h.readiness()).toEqual({ pending: true, failed: false }); h.run();
    expect(h.readiness()).toEqual({ pending: false, failed: false });
  });

  it('recovers a failed restore when an existing direct calculation commits successfully', () => {
    const h = harness(); h.data.throwModel = true; h.restore(); expect(() => h.run()).toThrow();
    h.data.throwModel = false; h.win.calcEstimatedIntake(); expect(h.readiness()).toEqual({ pending: false, failed: false });
  });

  it.each(['before', 'after'])('does not remain pending when output DOM is missing %s arming', when => {
    const h = harness();
    if (when === 'before') { h.elements.delete('intakeResults'); expect(h.win.vildaBeginIntakeRestoreCalculation()).toBeNull(); }
    else { h.restore(); h.elements.delete('intakeResults'); h.run(); }
    expect(h.readiness()).toEqual({ pending: false, failed: false });
  });

  it('retires the barrier on actual reset/Clear without changing the existing queued-calculation policy', () => {
    const h = harness(); h.restore(); h.win.resetIntakeCard();
    expect(h.readiness()).toEqual({ pending: false, failed: false }); expect(h.win.intakeHistory).toBeNull();
    expect(h.timers[0].cancelled).toBe(false);
  });

  it('does not let an old completion release a replacement restore', () => {
    const h = harness(); h.restore();
    h.data.render = () => { h.data.render = null; h.restore(); };
    h.run(0); expect(h.readiness()).toEqual({ pending: true, failed: false });
    h.run(1); expect(h.readiness()).toEqual({ pending: false, failed: false });
  });

  it('does not release after a reentrant input/scope change', () => {
    const h = harness(); h.restore(); h.data.render = () => { h.data.generation++; h.data.render = null; };
    h.run(); expect(h.readiness()).toEqual({ pending: false, failed: true });
    h.win.debouncedIntakeCalc(); h.run(); expect(h.readiness()).toEqual({ pending: false, failed: false });
  });

  it('allows a completed model during the same locked bootstrap without granting account authority', () => {
    const h = harness(); h.data.locked = true; h.restore(); h.run();
    expect(h.readiness()).toEqual({ pending: false, failed: false });
    expect(h.win.intakeHistory).toEqual([HISTORY, CURRENT]);
  });

  it('keeps the barrier through ordinary bootstrap unlock until its actual calculation commits', () => {
    const h = harness(); h.data.locked = true; h.restore(); h.data.locked = false;
    expect(h.readiness()).toEqual({ pending: true, failed: false }); h.run();
    expect(h.readiness()).toEqual({ pending: false, failed: false });
  });

  it.each([null, { advanced: true, basic: true, intake: true }])('retires old work at the actual accepted Clear/load boundary: %j', presence => {
    const h = harness(); h.restore(); h.data.generation++;
    h.win.vildaBeginGrowthHistoryRestore(presence);
    expect(h.readiness()).toEqual({ pending: false, failed: false });
    h.run(); expect(h.readiness()).toEqual({ pending: false, failed: false });
  });
});

describe('actual shared-restore finalizer boundary', () => {
  function finalizerSource() {
    const source = zrodlo('vilda_persist_runtime.js'), candidates = [];
    function visit(node) {
      if (!node || typeof node !== 'object') return;
      if (node.type === 'ArrowFunctionExpression' && source.slice(node.start, node.end).includes('let intakeRestoreToken=')) candidates.push(node);
      for (const value of Object.values(node)) if (Array.isArray(value)) value.forEach(visit); else if (value && typeof value === 'object') visit(value);
    }
    visit(parse(source, { ecmaVersion: 'latest' })); candidates.sort((a, b) => (a.end - a.start) - (b.end - b.start));
    return source.slice(candidates[0].start, candidates[0].end);
  }
  it.each([[false, false], [true, false], [false, true], [true, true]])('arms before native pairing and finishes before scheduling persistence, pairing failure=%s, Free=%s', (failure, free) => {
    const order = [], token = {}, win = {
      vildaBeginIntakeRestoreCalculation: () => { order.push('begin'); return token; },
      vildaEnsureAdvancedIntakePairing: () => { order.push('pair'); if (failure) throw new Error('pair failed'); },
      reconcileGrowthHistoryModules: () => order.push('reconcile'), calculateBasicGrowth: () => order.push('basic'),
      vildaFinishIntakeRestoreCalculation: (actual, failed) => { expect(actual).toBe(token); expect(failed).toBe(failure); order.push('finish'); },
      vildaPersistScheduleSave: () => order.push('persist'),
    };
    new Function('window', 'Pp_free', `return (${finalizerSource()})();`)(win, () => free);
    expect(order).toEqual(['begin', 'pair', 'reconcile', ...(free ? ['basic'] : []), 'finish', 'persist']);
  });
});

// P-SPOZYCIE-F5-WIERSZ: do końca obliczenia window.intakeHistory opisuje wiersze sprzed zmiany.
// Kolektor (vilda_data_import_export.js) poznaje taką tablicę po oznaczeniu i bierze wtedy wiersze tabeli.
describe('P-SPOZYCIE-F5-WIERSZ: oznaczenie wyniku sprzed zmiany wiersza', () => {
  const outdated = h => !!h.win.vildaOutdatedIntakeHistories?.has(h.win.intakeHistory);

  it('marks the previous result until the calculation commits a new one', () => {
    const h = harness();
    expect(outdated(h)).toBe(false);
    h.win.debouncedIntakeCalc();
    expect(h.win.intakeHistory).toEqual([CURRENT]);
    expect(outdated(h)).toBe(true);
    h.run();
    expect(h.win.intakeHistory).toEqual([HISTORY, CURRENT]);
    expect(outdated(h)).toBe(false);
  });

  it('keeps the mark after a failed calculation, and a loaded array is never marked by it', () => {
    const h = harness();
    h.data.throwModel = true;
    h.win.debouncedIntakeCalc(); expect(() => h.run()).toThrow('fictional calculation failure');
    expect(outdated(h)).toBe(true);
    h.win.intakeHistory = [clone(HISTORY)];
    expect(outdated(h)).toBe(false);
  });

  it('marks nothing without a result or without the intake card (DocPro)', () => {
    const none = harness();
    none.win.intakeHistory = null;
    none.win.debouncedIntakeCalc();
    expect(none.win.vildaOutdatedIntakeHistories).toBeUndefined();
    const docpro = harness();
    docpro.elements.clear();
    docpro.win.debouncedIntakeCalc();
    expect(outdated(docpro)).toBe(false);
  });
});

// P-SPOZYCIE-SESJA (decyzja właściciela 2026-12-14). B: po zatwierdzonym obliczeniu Start planuje
// zwykły (nie wymuszony) zapis sesji głównej, gdy jej historia lub kcal/d się różnią. Zapis i jego
// warunki (aktywny panel, sesja w trakcie odtwarzania) należą do vildaSession.schedule — tu tylko wołanie.
describe('P-SPOZYCIE-SESJA B: zakończone obliczenie uzupełnia sesję główną', () => {
  function withSession(saved, { scheduled = true } = {}) {
    const h = harness();
    h.win.VildaPersistence = { readMainSession: vi.fn(() => (typeof saved === 'function' ? saved() : clone(saved))) };
    h.win.vildaSession = { schedule: vi.fn(() => scheduled) };
    return h;
  }
  const savedWith = (history, estKcalPerDay) => ({ version: 1, intake: { pal: '1.6', history, estKcalPerDay } });

  it('plans the ordinary save once when the session still holds the cleared history', () => {
    const h = withSession(savedWith(null, null));
    h.win.debouncedIntakeCalc(); h.run();
    expect(h.win.intakeHistory).toEqual([HISTORY, CURRENT]);
    expect(h.win.vildaSession.schedule.mock.calls).toEqual([[null]]);
    expect(h.timers).toHaveLength(1);
  });

  it('plans it when the session has an older history or another kcal/d', () => {
    const older = withSession(savedWith([HISTORY], 1900));
    older.win.debouncedIntakeCalc(); older.run();
    expect(older.win.vildaSession.schedule).toHaveBeenCalledTimes(1);
    const kcal = withSession(savedWith([HISTORY, CURRENT], 1850));
    kcal.win.debouncedIntakeCalc(); kcal.run();
    expect(kcal.win.vildaSession.schedule).toHaveBeenCalledTimes(1);
  });

  it('plans nothing when the session already holds this result (state derived from a save is not a change)', () => {
    const h = withSession(savedWith([HISTORY, CURRENT], 1900));
    h.win.debouncedIntakeCalc(); h.run();
    expect(h.win.vildaSession.schedule).not.toHaveBeenCalled();
  });

  it('plans nothing without a stored session, without the session API, or for an empty result', () => {
    const none = withSession(null);
    none.win.debouncedIntakeCalc(); none.run();
    expect(none.win.VildaPersistence.readMainSession).toHaveBeenCalled();
    expect(none.win.vildaSession.schedule).not.toHaveBeenCalled();
    const noApi = harness();
    noApi.win.debouncedIntakeCalc(); expect(() => noApi.run()).not.toThrow();
    expect(noApi.win.intakeHistory).toEqual([HISTORY, CURRENT]);
    const empty = withSession(savedWith([HISTORY, CURRENT], 1900));
    empty.data.rows = [];
    empty.win.debouncedIntakeCalc(); empty.run();
    expect(empty.win.intakeHistory).toBeNull();
    expect(empty.win.vildaSession.schedule).not.toHaveBeenCalled();
  });

  it('plans nothing for a calculation that did not commit (inputs changed during render, model failure)', () => {
    const changed = withSession(savedWith(null, null));
    changed.data.render = () => { changed.data.generation++; changed.data.render = null; };
    changed.win.debouncedIntakeCalc(); changed.run();
    expect(changed.win.vildaSession.schedule).not.toHaveBeenCalled();
    const failed = withSession(savedWith(null, null));
    failed.data.throwModel = true;
    failed.win.debouncedIntakeCalc(); expect(() => failed.run()).toThrow('fictional calculation failure');
    expect(failed.win.vildaSession.schedule).not.toHaveBeenCalled();
  });

  it('the visit flush (vildaFlushPendingIntakeForVisit) plans the same save after its commit', () => {
    const h = withSession(savedWith(null, null));
    h.win.debouncedIntakeCalc();
    expect(h.win.vildaFlushPendingIntakeForVisit()).toBe(true);
    expect(h.win.vildaSession.schedule).toHaveBeenCalledTimes(1);
    expect(h.timers[0].cancelled).toBe(true);
  });

  it('reports a session read error to the swallowed-catch log and keeps the result', () => {
    const h = withSession(() => { throw new Error('fictional read failure'); });
    h.win.debouncedIntakeCalc(); h.run();
    expect(h.win.intakeHistory).toEqual([HISTORY, CURRENT]);
    expect(h.win.vildaSession.schedule).not.toHaveBeenCalled();
    expect(h.win.vildaLogSwallowedCatch).toHaveBeenCalledWith('app.js', expect.any(Error), { feature: 'intake-main-session-refresh' });
  });
});

// P-SPOZYCIE-SESJA A: powłoka przed zapisem panelu oddającego sterowanie kończy jego zaplanowane
// obliczenie spożycia; dotychczasowe zapisy (vildaPersistFlushNow i saveNow z force) bez zmian.
describe('P-SPOZYCIE-SESJA A: przejście kończy zaplanowane obliczenie Startu przed zapisem', () => {
  function shellFlush(win) {
    const context = vm.createContext({ l: { start: { frame: { contentWindow: win } } } });
    for (const name of ['Gp_w', 'Gp5_obcy', 'Gp_f']) vm.runInContext(funkcjaZ(shellSrc, name), context, { filename: `vilda_shell.js:${name}` });
    context.Gp_f('start');
  }
  function pane(order, overrides = {}) {
    return {
      vildaFlushPendingIntakeForVisit: vi.fn(() => { order.push('intake'); return true; }),
      vildaPersistFlushNow: vi.fn(options => order.push(['persist', options])),
      vildaSession: { saveNow: vi.fn(options => order.push(['session', options])) },
      ...overrides,
    };
  }

  it('runs the intake flush first, then the unchanged forced persistence and main-session saves', () => {
    const order = [];
    shellFlush(pane(order));
    expect(order).toEqual(['intake', ['persist', { force: true }], ['session', { force: true }]]);
  });

  it('still saves when the pane has no intake calculator, the flush fails or the queued calculation cannot finish', () => {
    for (const intake of [undefined, () => { throw new Error('fictional flush failure'); }, () => false]) {
      const order = [], win = pane(order);
      if (intake) win.vildaFlushPendingIntakeForVisit = intake; else delete win.vildaFlushPendingIntakeForVisit;
      shellFlush(win);
      expect(order).toEqual([['persist', { force: true }], ['session', { force: true }]]);
    }
  });

  it('does not calculate in a pane that already belongs to another patient (stale panel)', () => {
    const order = [], win = pane(order, { VildaPanelPacjent: { nieaktualny: () => true } });
    shellFlush(win);
    expect(win.vildaFlushPendingIntakeForVisit).not.toHaveBeenCalled();
    expect(order).toEqual([['persist', { force: true }], ['session', { force: true }]]);
  });
});
