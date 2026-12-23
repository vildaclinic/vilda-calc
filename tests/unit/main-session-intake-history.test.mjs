import fs from 'node:fs';
import { describe, expect, it } from 'vitest';

// Explicitly fictional measurements. The real restore orchestrator and intake
// rehydrator run together; only DOM rows and an intervening calculation are held
// under test control.
const CURRENT = { ageMonths: 160, height: 159.4, weight: 47.2 };
const STALE = { ageMonths: 160, height: 159, weight: 47 };
const HISTORY = [
  { ageMonths: 84, height: 123.6, weight: 23.9 },
  { ageMonths: 144, height: 153, weight: 40 },
];
const clone = value => JSON.parse(JSON.stringify(value));

function harness({ intakeDom = true } = {}) {
  const rows = [], rowOptions = [], timers = [], elements = new Map();
  function element(id, value = '') {
    const node = {
      id, value, dataset: {}, style: {}, disabled: false,
      classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
      dispatchEvent() { return true; }, addEventListener() {},
      setAttribute() {}, removeAttribute() {}, getAttribute: () => null,
      querySelector: () => null, querySelectorAll: () => [],
    };
    elements.set(id, node);
    return node;
  }
  for (const [id, value] of Object.entries({
    age: '13', ageMonths: '4', sex: 'M', height: '159', weight: '47', intakePal: '1.4',
  })) element(id, value);
  if (intakeDom) {
    const container = element('intakeMeasurements');
    Object.defineProperty(container, 'textContent', { set() { rows.length = 0; } });
  }
  const storage = new Map([['vildaCurrentPatientId', 'fictional-restore-owner']]);
  const win = {
    document: {
      readyState: 'loading', getElementById: id => elements.get(id) || null,
      querySelector: () => null, querySelectorAll: () => [],
      addEventListener() {}, dispatchEvent() { return true; },
    },
    sessionStorage: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, String(value)), removeItem: key => storage.delete(key),
    },
    addEventListener() {}, dispatchEvent() { return true; },
    setTimeout: callback => { timers.push(callback); return timers.length; }, clearTimeout() {},
    location: { pathname: '/index.html' },
    Event: class { constructor(type) { this.type = type; } },
    CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options?.detail; } },
    hasCompleteIntakeCurrentBasics: () => true,
    _getUserBasics: () => ({ ...CURRENT }),
    intakeAddRow: (row, options) => { rowOptions.push(options); return rows.push(clone(row || {})); },
    intakeHistory: [{ ...STALE }],
  };
  for (const file of ['vilda_estimated_intake_runtime.js', 'vilda_data_import_export.js']) {
    // Keep the archive matcher private in production while exercising it with
    // the same normalizers and helpers that its DocPro caller uses.
    const source = fs.readFileSync(file, 'utf8').replace('function archivedIntakeObservations(',
      'window.archivedIntakeObservations = archivedIntakeObservations; function archivedIntakeObservations(');
    new Function('window', 'globalThis', 'setTimeout', 'clearTimeout',
      source)(win, win, win.setTimeout, win.clearTimeout);
  }
  const api = win.VildaDataImportExport;
  let intermediateCalculations = 0;
  function restore(intake, { isSessionRestore = true } = {}) {
    const payload = {
      version: 1, name: 'FIKCYJNY test odtworzenia',
      user: { sex: 'M', age: 13, ageMonths: 4, height: CURRENT.height, weight: CURRENT.weight },
      zscore: { resultsMode: true },
    };
    if (intake !== undefined) payload.intake = intake;
    const before = clone(payload);
    expect(api.applyLoadedData(payload, {
      isSessionRestore,
      applyResultsModeRestoreState() {
        // Result/access restoration can calculate the old shared table before
        // the main-session intake DOM is rebuilt. It must not become history.
        if (isSessionRestore) expect(elements.get('height').value).toBe(String(CURRENT.height));
        win.VildaEstimatedIntakeRuntime.commitEstimatedIntakeWindowState([STALE], null, { root: win });
        intermediateCalculations += 1;
      },
      rehydrateAdvancedFromState() {},
      syncSharedUserDataFromLoadedData() {},
    })).toBe(true);
    expect(payload).toEqual(before);
    expect(intermediateCalculations).toBe(1);
    return rows;
  }
  return { win, api, rows, rowOptions, restore };
}

describe('DocPro preserves the identity of retained manual intake measurements', () => {
  const point = { ageMonths: 156, ageYears: 13, height: 157, weight: 45 };
  const archived = { ...point, uid: 'fictional-manual', dateISO: '2026-03-25', snapshotId: 'fictional-origin' };

  it('restores the whole archived observation only for a point still present in the working history', () => {
    const { archivedIntakeObservations: merge } = harness().win;
    const removed = { ...point, height: 150, uid: 'fictional-removed' };
    const newPoint = { ...point, weight: 46 };
    expect(merge([point, newPoint], [archived, removed], [point, newPoint])).toEqual([archived, newPoint]);
    // A point added again at the same coordinates after deletion has no established archive identity.
    expect(merge([point], [archived], [])).toEqual([point]);
  });

  it('keeps an explicit replacement from the working history at identical age, height and weight', () => {
    const { archivedIntakeObservations: merge } = harness().win;
    const replacement = { ...point, uid: 'fictional-replacement', dateISO: '2026-04-01' };
    expect(merge([point], [archived], [replacement])).toEqual([replacement]);
  });

  it('declines an ambiguous match between separate archived observations with identical measurements', () => {
    const { archivedIntakeObservations: merge } = harness().win;
    const another = { ...point, uid: 'fictional-second', dateISO: '2026-04-01' };
    expect(merge([point], [archived, another], [point])).toBeNull();
    expect(merge([point, point], [archived, another], [point, point])).toBeNull();
  });

  // K13-5 4: in PRO the calculator keeps identities, so equal numbers never decide whose they are.
  describe('in PRO', () => {
    const load = () => { const { win } = harness(); win.VildaGrowthMode = { pro: () => true }; return win.archivedIntakeObservations; };
    const manual = { ...point, uid: 'fictional-manual', dateISO: '2026-03-25' };

    it('two equal measurements keep their own identity, in any order', () => {
      const merge = load();
      expect(merge([point, manual], [point, archived], [point, manual])).toEqual([point, archived]);
      expect(merge([manual, point], [point, archived], [point, manual])).toEqual([archived, point]);
      expect(merge([point, manual], [point], [point, manual])).toEqual([point, manual]);
    });
    it('a row without an identifier does not get one from an equal archived measurement', () => {
      const merge = load();
      expect(merge([point], [archived], [point])).toEqual([point]);
      expect(merge([point], [archived], [manual])).toEqual([point]);
      expect(merge([{ ...point, uid: 'fictional-other' }], [archived], [manual])).toEqual([{ ...point, uid: 'fictional-other' }]);
      expect(merge([{ ...point, ghId: 'fictional-gh' }], [archived], [point])).toEqual([{ ...point, ghId: 'fictional-gh' }]);
    });
    it('equal measurements present only in the archive do not block the visit', () => {
      const merge = load(), today = { ...point, weight: 46 }, corrected = { ...manual, weight: 44 };
      expect(merge([point], [point, archived], [point])).toEqual([point]);
      expect(merge([point, corrected], [point, archived], [point, corrected])).toEqual([point, corrected]);
      expect(merge([today, manual], [point, archived], [point, manual])).toEqual([today, archived]);
    });
    it('the origin of a dated row without an identifier is restored; two such rows remain ambiguous', () => {
      const merge = load(), dated = { ...point, dateISO: '2026-03-25' }, stored = { ...dated, snapshotId: 'fictional-origin' };
      expect(merge([dated], [stored], [dated])).toEqual([stored]);
      expect(merge([dated, dated], [stored, { ...stored, snapshotId: 'fictional-second' }], [dated, dated])).toBeNull();
    });
  });
});

describe('Main-session intake history remains authoritative during restoration', () => {
  it.each([null, []])('explicit %j cannot harvest an older shared current measurement', history => {
    const h = harness();
    expect(h.restore({ pal: '1.4', history })).toEqual([CURRENT]);
  });

  it('marks only the actual current row, never restored independent archive rows', () => {
    const h = harness(); h.restore({ history: clone(HISTORY) });
    expect(h.rowOptions).toEqual([{ current: true }, undefined, undefined]);
  });

  it('marks the deliberate partial-current placeholder when no archive is present', () => {
    const h = harness(); h.win.hasCompleteIntakeCurrentBasics = () => false;
    h.win.getUserBasics = () => ({ ageMonths: null, height: 158, weight: 46 });
    h.api.rehydrateIntakeFromState('1.4', { history: [] });
    expect(h.rowOptions).toEqual([{ current: true }]);
  });

  it('preserves a nonempty saved history despite an intervening calculation', () => {
    const h = harness();
    expect(h.restore({ history: clone(HISTORY) })).toEqual([CURRENT, ...HISTORY]);
  });

  it('still omits a saved current duplicate without losing other measurements', () => {
    const h = harness();
    expect(h.restore({ history: [...clone(HISTORY), { ...CURRENT }] })).toEqual([CURRENT, ...HISTORY]);
  });

  it('classifies the working copy by the stored age, even while the DOB control uses today', () => {
    const h = harness();
    h.win._getUserBasics = () => ({ ...CURRENT, ageMonths: CURRENT.ageMonths + 5 });
    expect(h.restore({ history: [...clone(HISTORY), CURRENT] })).toEqual([CURRENT, ...HISTORY]);
    expect(h.rowOptions).toEqual([{ current: true }, undefined, undefined]);
  });

  it('preserves independent observations with the same values and the count of unmarked legacy rows', () => {
    const h = harness(), archive = HISTORY[1];
    const inputs = [
      { ...CURRENT, uid: 'manual-visit', dateISO: '2026-06-12' },
      { ...CURRENT, ghId: 'monitor-visit' },
      { ...CURRENT }, // The generated current observation.
      { ...CURRENT }, // A separate unmarked observation at that age.
      { ...archive }, { ...archive },
    ];
    expect(h.restore({ history: inputs })).toEqual([CURRENT, archive, archive, CURRENT, CURRENT, CURRENT]);
    expect(h.rowOptions).toEqual([{ current: true }, undefined, undefined, undefined, undefined, undefined]);
  });

  it('retains a nearby independent weight and an observation without weight at the same age', () => {
    const h = harness(), nearby = { ...CURRENT, weight: CURRENT.weight + 0.04 };
    const partial = { ...CURRENT, weight: null };
    expect(h.restore({ history: [CURRENT, nearby, partial] })).toEqual([CURRENT, nearby, partial]);
  });

  it.each([{}, undefined, { history: 'legacy-invalid-carrier' }])(
    'keeps the legacy global fallback when no supported history was supplied: %j', intake => {
      const h = harness();
      expect(h.restore(intake)).toEqual([CURRENT, STALE]);
    });

  it('does not clear another panel’s history when the intake DOM is absent', () => {
    const h = harness({ intakeDom: false });
    expect(h.restore({ history: null })).toEqual([]);
    expect(h.win.intakeHistory).toEqual([STALE]);
  });

  it('retains the public rehydrator’s ordinary global fallback', () => {
    const h = harness();
    expect(h.api.rehydrateIntakeFromState('1.4')).toMatchObject({ rendered: true, historyRows: 1 });
    expect(h.rows).toEqual([CURRENT, STALE]);
  });

  it('does not extend the main-session history override to ordinary imports', () => {
    const h = harness();
    expect(h.restore({ history: null }, { isSessionRestore: false })).toEqual([CURRENT, STALE]);
  });
});
