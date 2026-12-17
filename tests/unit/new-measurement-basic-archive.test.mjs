import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

const clone = value => value == null ? value : JSON.parse(JSON.stringify(value));
const OLD = { ageMonths: 120, ageYears: 10, height: 141, weight: 33 };
const PID = 'fictional-basic-new-c';
const record = () => ({ version: 1, name: 'Fikcyjny Pacjent C',
  user: { age: 13, ageMonths: 4, sex: 'M', height: 158, weight: 46 },
  advanced: { data: { measurements: [clone(OLD)] } },
  growthBasic: { name: 'Fikcyjny Pacjent C', data: { measurements: [clone(OLD)], fictionalMetadata: 'keep' } },
  intake: { pal: '1.8' }, plan: { palFactor: 1.8, palWybrany: true },
});

function events(target = {}) {
  const listeners = [];
  target.addEventListener = (type, callback, options) => {
    listeners.push({ type, callback, capture: options === true || !!options?.capture });
  };
  target.removeEventListener = (type, callback) => {
    const index = listeners.findIndex(item => item.type === type && item.callback === callback);
    if (index >= 0) listeners.splice(index, 1);
  };
  target.dispatchEvent = event => {
    for (const listener of listeners.filter(item => item.type === event.type)
      .sort((a, b) => Number(b.capture) - Number(a.capture))) listener.callback(event);
    return true;
  };
  return target;
}

const historyModule = new Function('v', readFileSync('tools/pro-growth-history.fragment.txt', 'utf8'));
function harness(source = record(), mode = 'free') {
  let main = null;
  const writes = [], fields = new Map(), storage = new Map([['vildaCurrentPatientId', PID]]);
  for (const id of ['name', 'age', 'ageMonths', 'sex', 'height', 'weight', 'dobInput', 'restoreStateBtn']) {
    fields.set(id, { id, value: '', tagName: 'INPUT', type: 'text', dataset: {},
      style: { display: 'none' }, addEventListener() {}, dispatchEvent() { return true; },
      setAttribute() {}, removeAttribute() {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false } });
  }
  // DocPro owns the advanced editor, but has no basic-history table.
  fields.set('advMeasurements', { id: 'advMeasurements', querySelectorAll: () => [] });
  const document = events({ readyState: 'loading', getElementById: id => fields.get(id) || null,
    querySelector: () => null, querySelectorAll: () => [] });
  const win = events({ document, location: { pathname: '/docpro.html' },
    setTimeout: () => 0, clearTimeout() {},
    sessionStorage: { getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, String(value)), removeItem: key => storage.delete(key) },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    Event: class { constructor(type) { this.type = type; } },
    CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options?.detail; } },
    VildaVault: { isUnlocked: () => true }, VildaAuthUI: { isBootReady: () => true },
    VildaPersistence: { getStorage: () => ({}), readMainSession: () => clone(main),
      writeMainSession(value) { writes.push(clone(value)); main = clone(value); return true; },
      clearMainSession() { main = null; }, readClcrSession: () => null,
      readModuleJSON: (_key, fallback) => fallback },
  });
  win.VildaGrowthMode = { free: () => mode === 'free', pro: () => mode === 'pro', pending: () => mode === 'pending' };
  historyModule(win);
  win.window = win; win.self = win; win.parent = { VildaShell: { protokolPanelu: 1 } }; win.top = win.parent;
  loadBrowserScript('vilda_panel_pacjent.js', win);
  loadBrowserScript('vilda_data_import_export.js', win);
  const api = win.VildaDataImportExport;
  api.restoreMainSessionIfAny();
  const options = { showRestoreButton() { fields.get('restoreStateBtn').style.display = 'inline-block'; },
    showLoadDataMessage() {}, hideLoadDataMessage() {}, debouncedUpdate() {}, updateSaveBtnVisibility() {} };
  function load(value) { expect(api.applyLoadedData(value, options)).toBe(true); }
  load(source);
  const defaultDetail = () => ({ choice: 'new', patientId: storage.get('vildaCurrentPatientId'),
    applySequence: api.getApplyLoadedDataSequence() });
  return { win, api, fields, storage, writes, load, main: () => clone(main),
    previous(value) { main = clone(value); },
    archiveInCallback() {
      // A Free editor can be absent on the current page.
      const archived = clone(win.lastLoadedData);
      api._ensureCurrentMeasurementInHistory(archived);
      win.advancedGrowthData = clone(archived.advanced.data);
      if (mode === 'free') win.growthBasicData = clone(archived.growthBasic?.data);
    },
    newChoice(overrides = {}) {
      storage.set('vildaLoadChoiceV1', 'new');
      document.dispatchEvent(new win.CustomEvent('vilda:load-choice-applied', {
        detail: { ...defaultDetail(), ...overrides },
      }));
    },
    save() { return api.saveMainSessionNow({ force: true }); },
  };
}

function currentPoint(api, source) {
  const archived = { user: clone(source.user) };
  api._ensureCurrentMeasurementInHistory(archived);
  return archived.growthBasic.data.measurements[0];
}

describe('New measurement uses only its own historical editor', () => {
  for (const mode of ['pro', 'free']) {
    it.each([undefined, '2026-02-28', '2024-02-29', '2026-02-29', '2026-02-31'])(mode + ' archives one UID and keeps only the recorded measurement day (%s)', day => {
      const source = record();
      source.user.measuredAtISO = day;
      source.visit = { clinicalDateISO: '2026-03-05' };
      const h = harness(source, mode);
      h.win.crypto = globalThis.crypto;
      const loaded = h.win.lastLoadedData;
      const key = mode === 'pro' ? 'advanced' : 'growthBasic';
      h.api._ensureCurrentMeasurementInHistory(loaded);
      const item = clone(loaded[key].data.measurements.at(-1));
      expect(item.uid).toMatch(/^m-.+/);
      expect(item.dateISO).toBe(['2026-02-28', '2024-02-29'].includes(day) ? day : undefined);
      h.api._ensureCurrentMeasurementInHistory(loaded);
      expect(loaded[key].data.measurements).toEqual([OLD, item]);
      h.win.advancedGrowthData = clone(loaded.advanced.data);
      let baseline;
      h.win.document.addEventListener('vilda:load-choice-applied', () => { baseline = h.main(); });
      h.newChoice();
      const archived = h.main();
      expect(archived[key].data.measurements).toEqual([OLD, item]);
      expect(baseline[key].data.measurements).toEqual([OLD, item]);
      if (mode === 'pro') {
        expect(loaded).not.toHaveProperty('growthBasic');
        expect(archived).not.toHaveProperty('growthBasic');
      } else expect(archived.advanced.data.measurements).toEqual([OLD]);
      expect(source.advanced.data.measurements).toEqual([OLD]);
      expect(source.growthBasic.data.measurements).toEqual([OLD]);
    });
  }

  it('respects distinct identified and dated measurements at the same age as the archived point', () => {
    const h = harness(record(), 'pro'), payload = record();
    h.win.crypto = globalThis.crypto;
    const previous = { ageMonths: 160, height: 158, weight: 46, dateISO: '2026-02-20', uid: 'm-original' };
    const dated = { ageMonths: 160, height: 158, weight: 45, dateISO: '2026-02-22' };
    payload.user.measuredAtISO = '2026-02-27';
    for (const key of ['advanced', 'growthBasic']) payload[key].data.measurements.push(clone(previous), clone(dated));
    h.api._ensureCurrentMeasurementInHistory(payload);
    const item = payload.advanced.data.measurements.at(-1);
    expect(item.uid).toMatch(/^m-.+/);
    expect(item.uid).not.toBe(previous.uid);
    expect(item.dateISO).toBe('2026-02-27');
    expect(payload.advanced.data.measurements).toEqual([OLD, previous, dated, item]);
    expect(payload.growthBasic.data.measurements).toEqual([OLD, previous, dated]);
  });

  it.each([{}, { uid: 'm-archive-synthetic', dateISO: '2026-02-20' }])(
    'PRO preserves earlier monthly observations including prior archived points (%j)', metadata => {
      const h = harness(record(), 'pro'), payload = record();
      h.win.crypto = globalThis.crypto;
      const previous = { ageMonths: 161, height: 160.4, weight: 47.6, ...metadata };
      Object.assign(payload.user, { ageMonths: 5, height: 161.2, weight: 48.3, measuredAtISO: '2026-02-27' });
      for (const key of ['advanced', 'growthBasic']) payload[key].data.measurements.push(clone(previous));
      h.api._ensureCurrentMeasurementInHistory(payload);
      const item = payload.advanced.data.measurements.at(-1);
      expect(item).toMatchObject({ uid: expect.stringMatching(/^m-archive-/), dateISO: '2026-02-27', ageMonths: 161, height: 161.2, weight: 48.3 });
      expect(item.uid).not.toBe(previous.uid);
      expect(payload.advanced.data.measurements).toEqual([OLD, previous, item]);
      expect(payload.growthBasic.data.measurements).toEqual([OLD, previous]);
    });

  it('retains an anonymous same-month row without creating a Free view', () => {
    const h = harness(record(), 'pro'), payload = record();
    h.win.crypto = globalThis.crypto;
    delete payload.growthBasic;
    payload.zscore = { resultsMode: true };
    payload.advanced.data.measurements.push({ ageMonths: 160, height: 159, weight: 46 });
    h.api._ensureCurrentMeasurementInHistory(payload);
    const rows = payload.advanced.data.measurements;
    expect(rows).toHaveLength(3);
    expect(rows[2]).toMatchObject({ uid: expect.stringMatching(/^m-archive-/), height: 158 });
    expect(payload).not.toHaveProperty('growthBasic');
  });

  it.each([
    [{ uid: 'm-independent' }], [{ dateISO: '2026-02-20' }], [{ arrowComment: 'Pierwsze badanie' }],
    [{ boneAgeYears: 10 }], [{ arrowEnabled: true }], [{}, {}],
    [{ uid: 'm-archive-synthetic', boneAgeYears: 10, dateISO: '2026-02-27' }],
  ].map(metadata => [metadata]))('preserves independent monthly rows and observations with their own annotations (%j)', metadata => {
    const h = harness(record(), 'pro'), payload = record();
    h.win.crypto = globalThis.crypto;
    const previous = metadata.map((fields, i) => ({ ageMonths: 160, height: 159 + i, weight: 46, ...fields }));
    for (const key of ['advanced', 'growthBasic']) payload[key].data.measurements.push(...clone(previous));
    h.api._ensureCurrentMeasurementInHistory(payload);
    const item = payload.advanced.data.measurements.at(-1);
    expect(item.uid).toMatch(/^m-archive-/);
    expect(payload.advanced.data.measurements).toEqual([OLD, ...previous, item]);
    expect(payload.growthBasic.data.measurements).toEqual([OLD, ...previous]);
  });

  it.each([{ arrowComment: 'Badanie kontrolne' }, { boneAgeYears: 10 }, { uid: 'm-archive-synthetic', dateISO: '2026-03-01', arrowEnabled: true }])(
    'retains a single copy matching the current values when it has its own observation (%j)', metadata => {
      const source = record();
      source.user.measuredAtISO = '2026-03-01';
      const current = { ageMonths: 160, height: 158, weight: 46, ...metadata };
      for (const key of ['advanced', 'growthBasic']) source[key].data.measurements.push(clone(current));
      const h = harness(source, 'pro');
      expect(h.win.lastLoadedData.advanced.data.measurements).toEqual([OLD, current]);
      expect(h.win.lastLoadedData).not.toHaveProperty('growthBasic');
    });

  it.each([true, false])('PRO never consults Free history for UID assignment on a partial page (identical values: %s)', unchanged => {
    const source = record();
    source.zscore = { resultsMode: true };
    delete source.growthBasic;
    const h = harness(source, 'pro');
    h.win.crypto = globalThis.crypto;
    const previous = h.main(), loaded = h.win.lastLoadedData;
    const basic = { ...OLD, ...(unchanged ? {} : { uid: 'm-independent' }) };
    previous.growthBasic = { data: { measurements: [basic] } };
    h.previous(previous);
    h.api._ensureCurrentMeasurementInHistory(loaded);
    const [prior, item] = loaded.advanced.data.measurements;
    expect(prior.uid).toBeUndefined();
    expect(item.uid).toMatch(/^m-.+/);
    expect(prior.uid).not.toBe(item.uid);
    h.win.advancedGrowthData = clone(loaded.advanced.data);
    h.newChoice();
    expect(h.main().advanced.data.measurements).toEqual([OLD, item]);
    expect(h.main()).not.toHaveProperty('growthBasic');
    expect(source.advanced.data.measurements).toEqual([OLD]);
  });

  it('gives two separate new measurements different IDs even with identical clinical values and no date', () => {
    const h = harness(record(), 'pro'), first = record(), second = record();
    h.win.crypto = globalThis.crypto;
    for (const payload of [first, second]) h.api._ensureCurrentMeasurementInHistory(payload);
    const ids = [first, second].map(payload => payload.advanced.data.measurements.at(-1).uid);
    expect(ids.every(id => /^m-.+/.test(id))).toBe(true);
    expect(new Set(ids).size).toBe(2);
  });

  it('does not drop competing or separately dated copies of the current values when restoring a visit', () => {
    const source = record();
    source.user.measuredAtISO = '2026-03-01';
    const current = { ageMonths: 160, height: 158, weight: 46 };
    const separate = { ...current, uid: 'm-independent', dateISO: '2026-02-20' };
    const first = { ...current, arrowComment: 'one' }, second = { ...current, arrowComment: 'two' };
    for (const name of ['advanced', 'growthBasic']) source[name].data.measurements = clone([first, second, separate]);
    const h = harness(source, 'pro');
    expect(h.win.lastLoadedData.advanced.data.measurements).toEqual([first, second, separate]);
    expect(h.win.lastLoadedData).not.toHaveProperty('growthBasic');
  });

  function correctionHarness(intake = []) {
    const source = record();
    if (intake.length) source.intake.history = clone(intake);
    const visit = { visitId: 'visit-A', patientId: PID };
    source.visit = { ...visit };
    for (const name of ['advanced', 'growthBasic']) {
      source[name].data.measurements = [{ ...OLD, uid: 'm-A' }, { ...OLD, uid: 'm-B' }];
    }
    const h = harness(source, 'pro');
    h.win.advancedGrowthData = clone(source.advanced.data);
    h.win.basicGrowthData = clone(source.growthBasic.data);
    if (intake.length) h.win.intakeHistory = clone(intake);
    h.win.VildaVisitContext = { capture: () => ({ ...visit }) };
    let token = 1;
    Object.assign(h.win.VildaVault, {
      getCurrentUser: () => ({ userId: 'fictional-owner' }), captureSyncOperationSession: () => token,
      assertSyncOperationSession: saved => { if (saved !== token) throw new Error('expired'); },
    });
    function update(index, day, alter = () => {}) {
      const previous = h.win.lastLoadedData, corrected = clone(previous);
      const rows = corrected.advanced.data.measurements;
      rows[index].dateISO = day;
      alter(rows);
      const uid = corrected.advanced.data.measurements[index].uid;
      for (const row of corrected.intake.history || []) if (row.uid === uid) row.dateISO = day;
      h.win.lastLoadedData = corrected;
      h.api.rememberCorrectedHistoryDates(previous, corrected);
    }
    function dates() {
      const payload = h.api.collectUserData();
      expect(payload).not.toHaveProperty('growthBasic');
      return payload.advanced.data.measurements.map(row => row.dateISO || null);
    }
    return { ...h, visit, update, dates, expire() { token++; } };
  }

  it('keeps corrections to two distinct rows and a subsequent correction to the first in the same visit', () => {
    const h = correctionHarness();
    h.update(0, '2026-03-01');
    h.update(1, '2026-03-02');
    expect(h.dates()).toEqual(['2026-03-01', '2026-03-02']);
    h.update(0, '2026-03-03');
    h.fields.get('ageMonths').value = '2';
    expect(h.dates()).toEqual(['2026-03-03', '2026-03-02']);
    expect(h.api.collectUserData().user.ageMonths).toBe(2);
    expect(h.win.advancedGrowthData.measurements[0].dateISO).toBeUndefined();
    expect(h.win.basicGrowthData.measurements[1].dateISO).toBeUndefined();
  });

  it('carries confirmed dates to intake by UID alone and leaves independent observations untouched', () => {
    const intake = [{ ...OLD, uid: 'm-B' }, { ...OLD, uid: 'm-independent' }, { ...OLD }, { ...OLD, uid: 'm-A' }];
    const h = correctionHarness(intake);
    h.update(0, '2026-03-01');
    h.update(1, '2026-03-02');
    h.update(0, '2026-03-03');
    const captured = h.api.collectUserData();
    expect(captured.intake.history).toEqual([
      { ...intake[0], dateISO: '2026-03-02' }, intake[1], intake[2], { ...intake[3], dateISO: '2026-03-03' },
    ]);
    expect(h.dates()).toEqual(['2026-03-03', '2026-03-02']);
    expect(h.win.intakeHistory).toEqual(intake);
  });

  it('declines the whole correction when a live intake copy is ambiguous', () => {
    const h = correctionHarness([{ ...OLD, uid: 'm-A' }]);
    h.update(0, '2026-03-01');
    h.win.intakeHistory.push({ ...OLD, uid: 'm-A' });
    expect(h.dates()).toEqual([null, null]);
    expect(h.api.collectUserData().intake.history).toEqual(h.win.intakeHistory);
  });

  it.each(['patient', 'visit', 'session', 'duplicate', 'edited', 'other day'])('rejects a stale date correction (%s)', reason => {
    const h = correctionHarness();
    h.update(0, '2026-03-01', rows => { if (reason === 'duplicate') rows.push(clone(rows[0])); });
    if (reason === 'patient') h.storage.set('vildaCurrentPatientId', 'fictional-other');
    if (reason === 'visit') h.visit.visitId = 'visit-B';
    if (reason === 'session') h.expire();
    for (const model of [h.win.advancedGrowthData, h.win.basicGrowthData]) {
      if (reason === 'edited') model.measurements[0].weight = 30;
      if (reason === 'other day') model.measurements[0].dateISO = '2026-02-25';
    }
    expect(h.dates()).toEqual([reason === 'other day' ? '2026-02-25' : null, null]);
  });


  it('ignores a divergent Free row and respects clearing the date in the calendar', () => {
    const h = correctionHarness();
    h.win.basicGrowthData.measurements[0].weight = 30;
    h.update(0, '2026-03-01');
    expect(h.dates()).toEqual(['2026-03-01', null]);
    h.api.confirmManualMeasurementDay('m-A');
    expect(h.dates()).toEqual([null, null]);
  });

  it.each([['m-promoted', 'm-promoted'], [undefined, 'm-visit-visit-A']])(
    'keeps the active visit identity during promotion and archive (%s)', (uid, expected) => {
      const source = record();
      source.user.measurementUid = uid;
      source.visit = { visitId: 'visit-A', patientId: PID };
      const h = harness(source, 'pro');
      h.win.VildaVisitContext = { capture: () => clone(source.visit) };
      h.fields.get('height').value = '158';
      if (uid) expect(h.api.collectUserData().user.measurementUid).toBe(uid);
      const loaded = h.win.lastLoadedData;
      h.api._ensureCurrentMeasurementInHistory(loaded);
      expect(loaded.advanced.data.measurements.at(-1).uid).toBe(expected);
    });
});

describe('Free uses its own archive on a page without the Basic table', () => {
  it('persists 120 + 160 before the saved-status baseline and leaves the source snapshot unchanged', () => {
    const source = record(), h = harness(source), before = clone(source);
    const expectedPoint = currentPoint(h.api, source);
    expect(expectedPoint.ageMonths).toBe(160);
    expect(h.main().growthBasic.data.measurements).toEqual([OLD]);
    h.archiveInCallback();
    expect(h.api.collectUserData().growthBasic.data.measurements).toEqual([OLD]);
    let baseline;
    h.win.document.addEventListener('vilda:load-choice-applied', () => { baseline = h.main(); });
    h.newChoice();
    expect(h.main().growthBasic.data.measurements).toEqual([OLD, expectedPoint]);
    expect(baseline.growthBasic.data.measurements).toEqual([OLD, expectedPoint]);
    expect(h.main().growthBasic.data.fictionalMetadata).toBe('keep');
    expect(h.main().advanced.data.measurements).toEqual([OLD]);
    expect(h.main().user).toMatchObject({ height: null, weight: null });
    expect(source).toEqual(before);
    expect(h.save()).toBe(true);
    expect(h.main().growthBasic.data.measurements).toEqual([OLD, expectedPoint]);
  });

  it('retains all four pre-existing Free rows and appends 156 instead of replacing them with one row', () => {
    const source = record(); delete source.growthBasic; source.user.ageMonths = 0;
    const rows = [60, 84, 108, 132].map((ageMonths, index) => ({
      ageMonths, ageYears: ageMonths / 12, height: 110 + index * 10, weight: 20 + index * 5,
    }));
    source.advanced.data.measurements = clone(rows);
    const h = harness(source), previous = h.main();
    // Another Free form has already supplied these rows.
    previous.growthBasic = { data: { measurements: clone(rows) } }; h.previous(previous);
    h.archiveInCallback(); h.newChoice();
    expect(h.main().growthBasic.data.measurements).toEqual([...rows, currentPoint(h.api, source)]);
    expect(h.main().growthBasic.data.measurements).toHaveLength(5);
    expect(h.main().growthBasic.data.measurements.at(-1).ageMonths).toBe(156);
  });

  it('preserves independent and GH basic rows from the latest main model rather than copying advanced rows', () => {
    const source = record(), h = harness(source), previous = h.main();
    const unique = { ageMonths: 121, height: 142, weight: 34, fictionalNote: 'independent basic observation' };
    const gh = { ageMonths: 132, height: 147, weight: 38, ghSync: true, pointId: 'fictional-gh' };
    previous.growthBasic.data.measurements = [unique, gh]; h.previous(previous);
    h.archiveInCallback(); h.newChoice();
    expect(h.main().growthBasic.data.measurements).toEqual([unique, gh, currentPoint(h.api, source)]);
    expect(h.main().growthBasic.data.measurements).not.toContainEqual(OLD);
  });

  it('adds only the previous current point after an explicit latest-main empty history', () => {
    const source = record(), h = harness(source), previous = h.main();
    previous.growthBasic.data.measurements = []; h.previous(previous);
    h.archiveInCallback(); h.newChoice();
    expect(h.main().growthBasic.data.measurements).toEqual([currentPoint(h.api, source)]);
  });

  it.each([[null], [[]], [{ data: null }]])('does not create a history for an explicit missing basic model %j', basic => {
    const source = record(); source.growthBasic = clone(basic);
    const h = harness(source), previous = h.main();
    previous.growthBasic = clone(basic); h.previous(previous);
    h.archiveInCallback(); h.newChoice();
    expect(h.main().growthBasic).toEqual(basic);
  });

  it('consumes the archive transaction once so replay cannot undo a subsequent explicit clear', () => {
    const h = harness(); h.archiveInCallback(); h.newChoice();
    expect(h.main().growthBasic.data.measurements).toEqual([OLD, currentPoint(h.api, record())]);
    const previous = h.main(); previous.growthBasic.data.measurements = []; h.previous(previous);
    const count = h.writes.length; h.newChoice();
    expect(h.main().growthBasic.data.measurements).toEqual([]);
    expect(h.writes).toHaveLength(count);
  });

  it.each(['autosave retry', 'replayed NEW'])('a failed first archive cannot revive another owner clear through %s', retry => {
    const source = record(), h = harness(source), before = h.main();
    h.archiveInCallback();
    const write = h.win.VildaPersistence.writeMainSession, rejected = [];
    h.win.VildaPersistence.writeMainSession = value => { rejected.push(clone(value)); return false; };
    h.newChoice();
    expect(rejected).toHaveLength(1);
    expect(rejected[0].growthBasic.data.measurements).toEqual([OLD, currentPoint(h.api, source)]);
    expect(h.main()).toEqual(before);
    h.win.VildaPersistence.writeMainSession = write;
    // A different live owner has explicitly cleared the same patient's basic
    // archive after this document's attempted transaction was rejected.
    const cleared = h.main(); cleared.growthBasic.data.measurements = []; h.previous(cleared);
    if (retry === 'replayed NEW') h.newChoice();
    expect(h.save()).toBe(true);
    expect(h.main().growthBasic.data.measurements).toEqual([]);
    expect(source).toEqual(record());
  });

  it('does not invent an archived observation when the previous current point has no height or weight', () => {
    const source = record(); source.user.height = null; source.user.weight = null;
    const h = harness(source), before = h.main(), count = h.writes.length;
    h.archiveInCallback(); h.newChoice();
    expect(h.main()).toEqual(before);
    expect(h.writes).toHaveLength(count);
  });
});

describe('New basic archive respects the existing load and owner boundaries', () => {
  it.each(['patient', 'sequence', 'owner', 'clear', 'next-load', 'restore-choice'])('rejects the %s boundary without any write', reason => {
    const h = harness(); h.archiveInCallback();
    const detail = {};
    if (reason === 'patient') detail.patientId = 'fictional-other-patient';
    if (reason === 'sequence') detail.applySequence = h.api.getApplyLoadedDataSequence() - 1;
    if (reason === 'owner') {
      h.storage.set('vildaCurrentPatientId', 'fictional-other-patient');
      expect(h.win.VildaPanelPacjent.nieaktualny()).toBe(true);
    }
    if (reason === 'clear') h.api.clearMainSessionStorage();
    if (reason === 'next-load') {
      const oldSequence = h.api.getApplyLoadedDataSequence(), next = record();
      next.name = 'Fikcyjny Pacjent D'; h.load(next); detail.applySequence = oldSequence;
    }
    if (reason === 'restore-choice') detail.choice = 'restore';
    const before = h.main(), count = h.writes.length; h.newChoice(detail);
    expect(h.main()).toEqual(before);
    expect(h.writes).toHaveLength(count);
  });

  it.each([null, { measurements: [] }])('an ordinary absent-table placeholder %j remains nonauthoritative outside NEW', placeholder => {
    const h = harness(); h.win.basicGrowthData = clone(placeholder);
    expect(h.save()).toBe(true);
    expect(h.main().growthBasic.data.measurements).toEqual([OLD]);
  });
});

describe('PRO persistence uses the clinical view only', () => {
  it('does not access Basic globals, DOM or input getters even in standard results mode', () => {
    const h = harness(record(), 'pro');
    const seen = [];
    const forbidden = key => { seen.push(key); throw new Error('Free module absent'); };
    const source = record();
    source.zscore = { resultsMode: false };
    Object.defineProperty(source, 'growthBasic', { enumerable: true, get: () => forbidden('growthBasic') });
    for (const key of ['basicGrowthData', 'calculateBasicGrowth', 'vildaRehydrateBasicGrowthFromState']) {
      Object.defineProperty(h.win, key, { get: () => forbidden(key), set: () => { forbidden(key); } });
    }
    const lookup = h.win.document.getElementById;
    h.win.document.getElementById = id => /^(?:growthBasic|basicGrowth)/i.test(id) ? forbidden(id) : lookup(id);
    h.load(source);
    expect(h.win.lastLoadedData).not.toHaveProperty('growthBasic');
    expect(h.api.captureCurrentUserDataReadOnly({ base: source })).not.toHaveProperty('growthBasic');
    expect(h.api.collectUserData()).not.toHaveProperty('growthBasic');
    expect(h.save()).toBe(true);
    expect(h.main().advanced.data.measurements).toMatchObject([OLD]);
    expect(h.writes.every(draft => !Object.hasOwn(draft, 'growthBasic'))).toBe(true);
    expect(seen).toEqual([]);
  });

  it('keeps indistinguishable anonymous measurements and the explicit review flag until the resolved visit is opened', () => {
    const h = harness(record(), 'pro');
    const source = record();
    source.visit = { visitId: 'v-one', patientId: PID };
    source.growthHistoryReviewRequired = true;
    source.advanced.data.measurements.push(clone(OLD));
    delete source.growthBasic;
    h.win.VildaVisitContext = { capture: () => clone(source.visit), load() {} };
    h.load(source);
    expect(h.api.sanitizeAdvancedMeasurementEntries(source.advanced.data.measurements)).toMatchObject([OLD, OLD]);
    expect(h.api.collectUserData().growthHistoryReviewRequired).toBe(true);
    expect(h.main().growthHistoryReviewRequired).toBe(true);
    delete source.growthHistoryReviewRequired;
    h.load(source);
    expect(h.api.collectUserData()).not.toHaveProperty('growthHistoryReviewRequired');
    expect(h.main()).not.toHaveProperty('growthHistoryReviewRequired');
  });

  it('direct JSON import refuses an unresolved observation and accepts a linked clinical view', () => {
    const h = harness(record(), 'pro');
    loadBrowserScript('vilda_crypto.js', h.win);
    const source = record();
    source.advanced.data.measurements = [];
    expect(() => h.api.parseJsonImportText(JSON.stringify(source))).toThrow(/Importuj pacjentów/);
    const row = { ...OLD, uid: 'm-linked' };
    source.advanced.data.measurements = [row];
    source.growthBasic.data.measurements = [clone(row)];
    const clean = h.api.parseJsonImportText(JSON.stringify(source));
    expect(clean).not.toHaveProperty('growthBasic');
    expect(clean.advanced.data.measurements).toEqual([row]);
  });

  it('retains the identity of linked intake and GH observations after rebuilding the form', () => {
    const h = harness(record(), 'pro');
    const entries = [
      { ...OLD, uid: 'm-first', dateISO: '2026-09-10' },
      { ...OLD, uid: 'm-second', dateISO: '2026-09-11' },
      { ...OLD, ghId: 'gh-1', ghSync: true },
      { ...OLD, visitId: 'v-2' },
      { ...OLD },
    ];
    const saved = h.api.sanitizeIntakeHistoryEntries(entries, { currentBasics: OLD, omitCurrentDuplicate: true });
    expect(saved).toEqual(entries.slice(0, -1));
    expect(h.api.sanitizeIntakeHistoryEntries(saved)).toEqual(saved);
  });

  it('never restores a deliberately removed date or serializes null as a metadata field name', () => {
    const h = harness(record(), 'pro');
    const attributes = new Map([['data-measurement-uid', 'm-manual']]);
    const metadata = h.api.manualMeasurementDraftMetadata({ getAttribute: key => attributes.get(key) ?? null });
    expect(metadata).toEqual({ uid: 'm-manual', archiveFields: null });
    const copy = new Map();
    h.api.mountManualMeasurementMetadata({ setAttribute: (key, value) => copy.set(key, String(value)) }, clone(metadata));
    expect(copy).toEqual(attributes);
  });
});
