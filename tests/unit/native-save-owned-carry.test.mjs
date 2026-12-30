import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { funkcjeFormularza, kopieSejfu } from '../support/para-pomiaru.mjs';
import { powloka } from '../support/powloka-harness.mjs';

const clone = value => value == null ? value : JSON.parse(JSON.stringify(value));
const PID = 'fictional-native-carry-patient';
const record = () => ({ version: 1, name: 'Fikcyjny Pacjent Zachowania Danych',
  user: { sex: 'M', age: 13, ageMonths: 0, weight: 46, height: 158, dobISO: '2013-06-17' },
  plan: { palFactor: 1.8, palWybrany: true }, intake: { pal: '1.8',
    history: [{ ageMonths: 120, height: 141, weight: 33, annotation: { fictional: 'independent intake' } }], estKcalPerDay: 2160 },
  advanced: { data: { measurements: [{ ageMonths: 144, height: 151, weight: 41 }] } },
  growthBasic: { data: { measurements: [{ ageMonths: 100, height: 130, weight: 29, annotation: { fictional: 'independent basic' } }], customVersion: 7 } },
});

// Actual native collector, accepted load, main-session ownership merge, opaque
// panel authority and explicit Save. Only DOM/storage/Vault I/O are synthetic;
// the durable boundary records precisely the payload supplied to savePatient.
function environment(source = record(), { patientId = PID, panel = true, load = true, shell = false, publishPatientOnSave = true } = {}) {
  let main = null, docproUi = null, owner = 'fictional-native-carry-owner', generation = 1, sequence = 0;
  const committed = new WeakMap(), snapshots = [], fields = new Map(), storage = new Map(), listeners = [];
  if (patientId) storage.set('vildaCurrentPatientId', patientId);
  const field = (id, value = '') => ({ id, value: String(value), dataset: {}, style: {}, disabled: false,
    addEventListener() {}, dispatchEvent() {}, setAttribute() {}, removeAttribute() {},
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false } });
  for (const id of ['name', 'age', 'ageMonths', 'sex', 'weight', 'height', 'dobInput']) fields.set(id, field(id));
  const document = { readyState: 'loading', getElementById: id => fields.get(id) || null,
    querySelector: () => null, querySelectorAll: () => [],
    addEventListener(type, callback, options) { listeners.push({ type, callback, capture: options === true || !!options?.capture }); },
    dispatchEvent(event) {
      for (const item of listeners.filter(item => item.type === event.type).sort((a, b) => Number(b.capture) - Number(a.capture))) item.callback(event);
      return true;
    },
  };
  const persistence = {
    getStorage: () => ({}), readMainSession: vi.fn(() => clone(main)), readClcrSession: () => null,
    readDocproUi: vi.fn(() => clone(docproUi)), writeDocproUi: vi.fn(value => { docproUi = clone(value); return true; }),
    writeMainSession(value) { main = clone(value); return true; }, clearMainSession() { main = null; },
  };
  const vault = {
    isUnlocked: () => true, getCurrentUser: () => ({ userId: owner }),
    normalizePatientName: name => String(name || '').trim().toLowerCase(),
    captureSyncOperationSession: () => Object.freeze({ owner, generation }),
    assertSyncOperationSession(token) { if (token.owner !== owner || token.generation !== generation) throw new Error('Fictional account change'); return true; },
    getCommittedSavePayload: result => clone(committed.get(result)),
    savePatient: vi.fn(async (payload, options = {}) => {
      const result = { patientId: options.patientId || storage.get('vildaCurrentPatientId') || PID, snapshotId: `fictional-native-snapshot-${++sequence}`, snapshotCount: sequence };
      snapshots.push(clone(payload)); committed.set(result, clone(payload));
      if (publishPatientOnSave) storage.set('vildaCurrentPatientId', result.patientId); return result;
    }),
  };
  const host = shell ? powloka(null, host => { host.sessionStorage = { getItem: key => storage.get(key) ?? null }; }) : null;
  const frame = host?.ramki.get(host.shell.routes.docpro.src.split('?')[0]);
  const win = Object.assign(frame?.contentWindow || {}, { document, VildaGrowthMode: { free: () => true, pro: () => false, pending: () => false }, VildaPersistence: persistence, VildaVault: vault,
    VildaAuthUI: { isBootReady: () => true },
    VildaDobAge: { restorePending: () => false, readISO: () => fields.get('dobInput')?.value || null },
    confirm: () => true, location: { pathname: '/docpro.html' }, setTimeout: () => 0, clearTimeout() {}, addEventListener() {}, dispatchEvent() {},
    Event: class { constructor(type) { this.type = type; } },
    CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options?.detail; } },
    sessionStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, String(value)), removeItem: key => storage.delete(key) },
  }); if (!host) win.parent = win;
  if (frame) frame.contentDocument = document;
  document.defaultView = win;
  if (panel) loadBrowserScript('vilda_panel_pacjent.js', win);
  loadBrowserScript('vilda_data_import_export.js', win);
  const api = win.VildaDataImportExport, options = { syncSharedUserDataFromLoadedData() {} };
  api.initMainSessionPersistence(options);
  if (load) {
    api.applyLoadedData(clone(source), options);
    // The native New visit leaves these editable controls blank. Supply the
    // clinician's current measurements without an intervening draft write.
    for (const [id, value] of Object.entries({ age: source.user.age, ageMonths: source.user.ageMonths,
      weight: source.user.weight, height: source.user.height, dobInput: source.user.dobISO })) fields.get(id).value = String(value ?? '');
  }
  return { win, api, fields, field, vault, persistence, options, storage, host, main: () => clone(main), snapshots: () => clone(snapshots),
    current: () => api.captureCurrentUserDataReadOnly({ base: main }),
    save: () => api.saveUserDataWithReceipt(options),
    write: () => api.saveMainSessionNow({ ...options, force: true }),
    replaceMain(value) { main = clone(value); },
    setUi(value) { docproUi = clone(value); }, ui: () => clone(docproUi),
    changeAccount() { owner = 'fictional-other-native-carry-owner'; generation++; },
    rotateSession() { generation++; },
    setFields() { for (const [id, value] of Object.entries({ name: source.name, age: source.user.age, ageMonths: source.user.ageMonths, sex: source.user.sex, weight: source.user.weight, height: source.user.height, dobInput: source.user.dobISO })) fields.get(id).value = String(value ?? ''); },
  };
}

describe('DocPro autosave and explicit Save share one confirmed working visit', () => {
  const otherPatient = 'fictional-other-patient-same-name';
  const otherVisit = '00000000-0000-4000-8000-000000000002';

  function openVisit() {
    const source = { ...record(), visit: {
      version: 1, patientId: PID, visitId: '00000000-0000-4000-8000-000000000001',
      origin: 'explicit', clinicalDateISO: '2026-06-17', createdAtISO: '2026-06-17T10:00:00.000Z',
    }, extension: { note: 'fictional-visit-a' } };
    const h = environment(source, { load: false });
    h.win.crypto = { randomUUID: () => '00000000-0000-4000-8000-000000000003' };
    loadBrowserScript('vilda_visit_context.js', h.win);
    expect(h.api.applyLoadedData(clone(source), h.options)).toBe(true);
    h.setFields();
    expect(h.main()).toMatchObject({ visit: source.visit, extension: source.extension });
    h.fields.get('weight').value = '49';
    return { h, source };
  }

  function growthForm() {
    const { h, source } = openVisit();
    const radio = { value: 'OLAF', checked: true };
    const fingerprint = grid => `M~13~0~158~49~~165~180~~~~${grid}~{}~144/151.00/41.00/~{}`;
    loadBrowserScript('vilda_advanced_growth.js', h.win);
    h.fields.set('advMeasurements', h.field('advMeasurements'));
    h.win.document.querySelector = selector => selector === 'input[name="dataSource"]:checked' ? radio : null;
    h.win.document.querySelectorAll = selector => selector === 'input[name="dataSource"]' ? [radio] : [];
    h.win.advancedGrowthData = { ...clone(source.advanced.data), calculationFingerprint: fingerprint('WHO') };
    h.win.VildaAdvancedGrowth = { ...h.win.VildaAdvancedGrowth, advGrowthPredictionsMatchCurrentInput: () => true };
    h.win.calculateGrowthAdvanced = vi.fn(() => { h.win.advancedGrowthData.calculationFingerprint = fingerprint('OLAF'); });
    return { h, source, radio, fingerprint };
  }

  it.each(['patient', 'session', 'visit', 'source'])('blocks the draft when the %s changes during re-evaluation', key => {
    const { h, radio } = growthForm();
    const before = h.main();
    const calculate = h.win.calculateGrowthAdvanced;
    h.win.calculateGrowthAdvanced = () => {
      calculate();
      if (key === 'patient') h.storage.set('vildaCurrentPatientId', otherPatient);
      if (key === 'session') h.rotateSession();
      if (key === 'visit') h.win.VildaVisitContext.beginNew({ patientId: PID, clinicalDateISO: '2026-06-17' });
      if (key === 'source') radio.value = 'WHO';
    };
    expect(h.write()).toBe(false);
    expect(calculate).toHaveBeenCalledOnce();
    expect(h.main()).toEqual(before);
    expect(h.snapshots()).toEqual([]);
  });

  it('does not recalculate for another patient or another visit when leaving for a different pane', () => {
    const { h, source } = growthForm();
    expect(h.api.prepareWorkingVisitIntake(otherPatient, source.visit.visitId)).toBe(false);
    expect(h.api.captureLabVisitDraft(PID, otherVisit)).toBeNull();
    expect(h.win.calculateGrowthAdvanced).not.toHaveBeenCalled();
    expect(h.snapshots()).toEqual([]);
  });

  it('rejects a conflicting detached submission instead of recalculating it from the visible pane', async () => {
    const { h } = growthForm();
    const payload = h.api.captureCurrentUserDataReadOnly();
    expect(payload.zscore.dataSource).toBe('OLAF');
    expect(payload.advanced.data.calculationFingerprint).toContain('~WHO~');
    await h.api.saveUserDataWithReceipt({ collectUserData: () => payload });
    expect(h.win.calculateGrowthAdvanced).not.toHaveBeenCalled();
    expect(h.vault.savePatient).not.toHaveBeenCalled();
  });

  it('carries an untouched historical block through a calculator without the growth editor', async () => {
    const source = record();
    source.zscore = { dataSource: 'OLAF' };
    source.advanced.data.calculationFingerprint = 'M~13~0~158~46~~165~180~~~~WHO~{}~144/151.00/41.00/~{}';
    const h = environment(source);
    // The old application already wrote this exact visit, including the measurements.
    expect(h.write()).toBe(true);
    expect(h.main().user).toMatchObject({ height: 158, weight: 46 });
    loadBrowserScript('vilda_advanced_growth.js', h.win);
    h.win.calculateGrowthAdvanced = vi.fn();
    const initial = h.main().advanced.data;
    expect(initial).toMatchObject(source.advanced.data);
    expect(h.write()).toBe(true);
    expect(h.main().advanced.data).toEqual(initial);
    expect(h.main().zscore.dataSource).toBe('OLAF');
    expect(await h.save()).toMatchObject({ saved: true });
    expect(h.snapshots()[0].advanced.data).toEqual(initial);
    h.fields.get('height').value = '155';
    expect(h.write()).toBe(false);
    expect(await h.save()).toMatchObject({ saved: false });
    expect(h.snapshots()).toHaveLength(1);
    expect(h.win.calculateGrowthAdvanced).not.toHaveBeenCalled();
  });

  it('keeps a legacy or medically substituted source without recalculating or rejecting the draft', () => {
    const { h, fingerprint } = growthForm();
    for (const value of [undefined, 'legacy', fingerprint('OLAF')]) {
      Object.assign(h.win.advancedGrowthData, { calculationFingerprint: value, adultHeightLMS: { siatka: 'PALCZEWSKA' } });
      expect(h.write()).toBe(true);
      expect(h.main().advanced.data.adultHeightLMS.siatka).toBe('PALCZEWSKA');
    }
    expect(h.win.calculateGrowthAdvanced).not.toHaveBeenCalled();
  });

  it('keeps hidden data and an edited weight together for the original patient and visit', async () => {
    const { h, source } = openVisit();
    expect(h.write()).toBe(true);
    const expected = { visit: source.visit, extension: source.extension, user: { weight: 49 }, intake: source.intake };
    expect(h.main()).toMatchObject(expected);
    expect(await h.save()).toMatchObject({ saved: true, patientId: PID, referenceVerified: true });
    expect(h.snapshots()).toHaveLength(1);
    expect(h.snapshots()[0]).toMatchObject(expected);
  });

  it('allows a new measurement in the same chart to retain the selected history', async () => {
    const { h, source } = openVisit();
    const next = h.win.VildaVisitContext.beginNew({ patientId: PID });
    expect(next.visitId).not.toBe(source.visit.visitId);
    expect(h.write()).toBe(true);
    expect(await h.save()).toMatchObject({ saved: true, patientId: PID });
    expect(h.snapshots()[0]).toMatchObject({ visit: { visitId: next.visitId }, intake: source.intake });
  });

  it('can flush after saving a new measurement before its first scheduled autosave', async () => {
    const { h, source } = openVisit();
    const next = h.win.VildaVisitContext.beginNew({ patientId: PID });
    expect(await h.save()).toMatchObject({ saved: true, patientId: PID });
    expect(h.write()).toBe(true);
    expect(h.main()).toMatchObject({ visit: { visitId: next.visitId }, intake: source.intake, user: { weight: 49 } });
    h.fields.get('weight').value = '50';
    expect(await h.save()).toMatchObject({ saved: true, patientId: PID });
    expect(h.snapshots()[1]).toMatchObject({ visit: { visitId: next.visitId }, user: { weight: 50 } });
  });

  it('rechecks the active visit between collecting the form and submitting it', async () => {
    const { h, source } = openVisit();
    const pending = h.save();
    h.win.VildaVisitContext.load({ visit: { ...source.visit, visitId: otherVisit } });
    expect((await pending).saved).toBe(false);
    expect(h.vault.savePatient).not.toHaveBeenCalled();
  });

  function unboundVisit() {
    const h = environment(record(), { patientId: null, load: false });
    h.win.crypto = { randomUUID: () => otherVisit };
    loadBrowserScript('vilda_visit_context.js', h.win);
    const save = h.vault.savePatient.getMockImplementation();
    h.vault.savePatient.mockImplementation(async (payload, options) => {
      payload.visit.patientId = PID;
      return save(payload, options);
    });
    h.setFields();
    expect(h.write()).toBe(true);
    expect(h.main().visit.patientId).toBeNull();
    return h;
  }

  it('refuses to park a partial editor when two unassigned visits have the same form', () => {
    const h = environment(record(), { patientId: null, load: false });
    h.win.crypto = { randomUUID: () => otherVisit };
    loadBrowserScript('vilda_visit_context.js', h.win);
    h.api.restoreMainSessionIfAny(h.options);
    h.setFields();
    expect(h.write()).toBe(true);
    const original = h.main();
    expect(original.visit).toMatchObject({ visitId: otherVisit, patientId: null });
    h.win.VildaDymek = { pokaz: vi.fn() };
    h.win.VildaVisitContext.load({ visit: { ...original.visit, visitId: '00000000-0000-4000-8000-000000000003' } });
    expect(h.write()).toBe(false);
    expect(h.api.hasUnconfirmedMainSessionWrite()).toBe(true);
    expect(h.win.VildaDymek.pokaz).toHaveBeenCalled();
    expect(h.main()).toEqual(original);
    expect(h.vault.savePatient).not.toHaveBeenCalled();
    h.win.VildaVisitContext.load(original);
    expect(h.write()).toBe(true);
    expect(h.api.hasUnconfirmedMainSessionWrite()).toBe(false);
    expect(h.main().visit).toEqual(original.visit);
  });

  it.each(['same', 'switched-visit', 'switched-chart', 'switched-owner'])(
    'reload after first Save can keep only its own pending food draft (%s)', async cause => {
      const h = unboundVisit();
      expect(await h.save()).toMatchObject({ saved: true, patientId: PID });
      const draft = h.main(), saved = h.snapshots()[0];
      expect(draft.visit).toMatchObject({ patientId: null, visitId: saved.visit.visitId });
      draft.foods = [{ name: 'Fikcyjne jabłko', grams: 150 }];
      if (cause === 'switched-visit') draft.visit.visitId = '00000000-0000-4000-8000-000000000001';
      if (cause === 'switched-chart') draft.visit.patientId = otherPatient;
      if (cause === 'switched-owner') h.changeAccount();
      h.replaceMain(draft);
      expect(h.api.applyLoadedData(clone(saved), h.options)).toBe(true);
      expect(h.main().foods).toEqual(cause === 'same' ? draft.foods : saved.foods);
      expect(h.snapshots()).toEqual([saved]);
    });

  it('keeps the first chart assignment over multiple saves before the next autosave', async () => {
    const h = unboundVisit();
    for (const weight of [46, 47, 48]) {
      h.fields.get('weight').value = String(weight);
      expect(await h.save()).toMatchObject({ saved: true, patientId: PID });
      expect(h.main().visit.patientId).toBeNull();
    }
    expect(h.write()).toBe(true);
    expect(h.main()).toMatchObject({ visit: { patientId: PID, visitId: otherVisit }, user: { weight: 48 } });
  });

  async function rejectedVisit(merged = true) {
    const { h, source } = openVisit();
    h.vault.savePatient.mockRejectedValueOnce(Object.assign(new Error('Fictional deletion'), {
      code: 'PATIENT_DELETED', patientId: PID, mergedIntoPatientId: merged ? otherPatient : null,
      mergedIntoSameIdentity: merged,
    }));
    expect((await h.save()).saved).toBe(false);
    expect(h.storage.has('vildaCurrentPatientId')).toBe(false);
    return { h, source };
  }

  it.each([[true, false], [false, false], [true, true], [false, true]])(
    'continues a verified rejection through retry and the next Save (merged=%s, autosave=%s)', async (merged, autosave) => {
      const { h, source } = await rejectedVisit(merged);
      const save = h.vault.savePatient.getMockImplementation();
      let submitted;
      h.vault.savePatient.mockImplementationOnce(async (payload, options) => {
        submitted = clone(payload);
        payload.visit.patientId = otherPatient;
        return save(payload, { ...options, patientId: otherPatient });
      });
      h.fields.get('height').value = '162';
      if (autosave) expect(h.write()).toBe(true);
      expect((await h.save()).saved).toBe(true);
      const options = h.vault.savePatient.mock.calls[1][1];
      if (merged) expect(options).toMatchObject({ patientId: otherPatient, dolaczPoScaleniu: PID });
      else expect(options).not.toHaveProperty('patientId');
      expect(submitted).toMatchObject({ visit: { patientId: null }, intake: source.intake, user: { height: 162 } });
      expect(h.write()).toBe(true);
      expect(h.main()).toMatchObject({ visit: { patientId: otherPatient, visitId: submitted.visit.visitId }, intake: source.intake });
      h.fields.get('height').value = '163';
      expect(await h.save()).toMatchObject({ saved: true, patientId: otherPatient });
      expect(h.snapshots()[1]).toMatchObject({ visit: { patientId: otherPatient }, user: { height: 163 } });
    });

  it('refuses to redirect another identity after autosave has caught up with a rejection', async () => {
    const { h } = await rejectedVisit();
    expect(h.write()).toBe(true);
    h.fields.get('name').value = 'Fikcyjna Inna Osoba';
    expect(h.write()).toBe(false);
    expect((await h.save())?.saved).not.toBe(true);
    expect(h.snapshots()).toEqual([]);
  });

  it.each(['name', 'visit', 'account', 'changed-draft'])('never redirects the retry after %s changes', async cause => {
    const { h, source } = await rejectedVisit();
    if (cause === 'name') h.fields.get('name').value = 'Fikcyjna Inna Osoba';
    if (cause === 'visit') h.win.VildaVisitContext.load({ visit: { ...source.visit, patientId: null, visitId: otherVisit } });
    if (cause === 'account') h.changeAccount();
    if (cause === 'changed-draft') h.replaceMain({ ...h.main(), extension: { note: 'fictional-other' } });
    expect(h.write()).toBe(false);
    expect((await h.save())?.saved).not.toBe(true);
    expect(h.vault.savePatient).toHaveBeenCalledTimes(1);
    expect(h.snapshots()).toEqual([]);
  });

  it.each(['unavailable', 'missing', 'throws', 'final-read', 'read-back'])(
    'reports a lost %s draft read and recovers only after a confirmed write', async cause => {
      const { h, source } = openVisit();
      const { getStorage, readMainSession, writeMainSession } = h.persistence;
      let saved = false;
      let reads = 0;
      h.win.VildaDymek = { pokaz: vi.fn() };
      if (cause === 'unavailable') h.persistence.getStorage = () => null;
      h.persistence.writeMainSession = data => { saved = true; return writeMainSession(data); };
      h.persistence.readMainSession = () => {
        // The partial form read succeeded. Only the last check immediately
        // before writing fails, so a retry must stay with this document.
        if (cause === 'final-read' && ++reads === 2) throw new Error('Fictional final read failure');
        if (cause === 'throws') throw new Error('Fictional unavailable storage');
        if (cause === 'missing' || cause === 'read-back' && saved) return null;
        return readMainSession();
      };
      expect(h.write()).toBe(false);
      if (cause === 'final-read') expect(saved).toBe(false);
      expect(h.api.hasUnconfirmedMainSessionWrite()).toBe(true);
      expect(h.win.VildaDymek.pokaz).toHaveBeenCalled();
      Object.assign(h.persistence, { getStorage, readMainSession, writeMainSession });
      h.fields.get('weight').value = '54';
      expect(h.write()).toBe(true);
      expect(h.api.hasUnconfirmedMainSessionWrite()).toBe(false);
      expect(h.main()).toMatchObject({ visit: source.visit, intake: source.intake, user: { weight: 54 } });
      expect(h.vault.savePatient).not.toHaveBeenCalled();
    });

  it('does not reassign the open visit to an unbound form after a name edit', async () => {
    const { h } = openVisit();
    h.fields.get('name').value = 'Fikcyjna Inna Osoba';
    expect((await h.save()).saved).toBe(false);
    expect(h.vault.savePatient).not.toHaveBeenCalled();
  });

  it.each(['account', 'key-session', 'selected-patient', 'draft-patient', 'draft-visit', 'active-visit'])(
    'a forced autosave after a change of %s cannot authorize the subsequent Save', async cause => {
      const { h, source } = openVisit();
      if (cause === 'account') h.changeAccount();
      if (cause === 'key-session') h.rotateSession();
      if (cause === 'selected-patient') h.storage.set('vildaCurrentPatientId', otherPatient);
      if (cause === 'active-visit') h.win.VildaVisitContext.load({ visit: { ...source.visit, visitId: otherVisit } });
      if (cause === 'draft-patient' || cause === 'draft-visit') {
        const draft = h.main();
        if (cause === 'draft-patient') draft.visit.patientId = otherPatient;
        else draft.visit.visitId = otherVisit;
        draft.extension.note = 'fictional-visit-b';
        h.replaceMain(draft);
      }
      const before = h.main();
      const written = h.write(), receipt = await h.save();
      expect(written).toBe(false);
      expect(receipt?.saved).not.toBe(true);
      expect(h.main()).toEqual(before);
      expect(h.vault.savePatient).not.toHaveBeenCalled();
      expect(h.snapshots()).toEqual([]);
    });
});

describe('native Save preserves authorized unmounted fields without changing their owner', () => {
  it.each([1.8, 1.6])('commits manual PAL %s and independent histories from the successful current carrier', async pal => {
    const source = record(); source.plan.palFactor = pal; source.intake.pal = String(pal);
    const h = environment(source), before = h.main(), current = h.current();
    expect(before.plan).toMatchObject(source.plan);
    const receipt = await h.save(); expect(receipt).toMatchObject({ saved: true, referenceVerified: true });
    const saved = h.snapshots()[0];
    expect(saved.plan).toEqual(current.plan); expect(saved.intake).toEqual(current.intake);
    expect(saved.growthBasic.data).toEqual(source.growthBasic.data);
    expect(saved.advanced.data.measurements).toEqual(before.advanced.data.measurements);
    expect(h.main()).toEqual(before);
    expect(h.api.getCommittedSaveWitness({ patientId: PID, snapshotId: receipt.snapshotId,
      applySequence: h.api.getApplyLoadedDataSequence() }).payload).toEqual(saved);
  });

  it('preserves an imported PAL and unknown clinical metadata without inferring a manual choice', async () => {
    const source = record(); delete source.plan.palWybrany;
    source.plan.foreignMetadata = { origin: 'fictional import', fields: [null, false, { unknown: 9 }] };
    const h = environment(source), working = h.current();
    expect((await h.save()).saved).toBe(true);
    expect(h.snapshots()[0].plan).toEqual(working.plan);
    expect(h.snapshots()[0].plan.palFactor).toBe(1.8);
    expect(h.snapshots()[0].plan.foreignMetadata).toEqual(source.plan.foreignMetadata);
  });

  it('saves immediate owned measurement edits and mounted explicit blanks instead of older carried values', async () => {
    const h = environment(); h.fields.get('weight').value = '49'; h.fields.get('height').value = '161';
    h.fields.set('palFactor', h.field('palFactor')); h.fields.set('intakePal', h.field('intakePal'));
    h.fields.set('basicGrowthMeasurements', h.field('basicGrowthMeasurements'));
    h.fields.set('intakeMeasurements', h.field('intakeMeasurements'));
    h.win.basicGrowthData = { measurements: [] }; h.win.intakeHistory = []; h.win.intakeEstimatedKcalPerDay = null;
    const receipt = await h.save(); expect(receipt.saved).toBe(true);
    expect(h.snapshots()[0]).toMatchObject({ user: { height: 161, weight: 49 }, plan: { palFactor: null },
      intake: { pal: null, history: [], estKcalPerDay: null }, growthBasic: { data: { measurements: [] } } });
  });

  it.each([null, { measurements: [] }])('keeps an explicit independent basic clear %j', async data => {
    const source = record(); source.growthBasic.data = data;
    const h = environment(source); expect((await h.save()).saved).toBe(true);
    expect(h.snapshots()[0].growthBasic.data).toEqual(data);
  });

  it.each(['account', 'key-session', 'same-pid-visit', 'different-pid', 'unwitnessed-carrier', 'adapter'])('refuses %s required carry without touching durable records', async cause => {
    const h = environment(), before = h.snapshots();
    if (cause === 'account') h.changeAccount();
    if (cause === 'key-session') h.rotateSession();
    if (cause === 'same-pid-visit') h.win.VildaPanelPacjent.invalidateWriteAuthority();
    if (cause === 'different-pid') h.storage.set('vildaCurrentPatientId', 'fictional-other-patient-same-name');
    if (cause === 'unwitnessed-carrier') { const next = h.main(); next.plan.palFactor = 2; h.replaceMain(next); }
    if (cause === 'adapter') h.win.VildaPersistence = { ...h.persistence };
    const result = await h.save(); expect(result?.saved).not.toBe(true);
    expect(h.vault.savePatient).not.toHaveBeenCalled(); expect(h.snapshots()).toEqual(before);
  });

  it('refreshes proof only after a successful current writer and preserves a newly owned edit on Save', async () => {
    const h = environment(); h.fields.set('palFactor', h.field('palFactor', 1.7));
    h.fields.set('intakePal', h.field('intakePal', 1.7)); expect(h.write()).toBe(true);
    h.fields.delete('palFactor'); h.fields.delete('intakePal'); h.fields.get('height').value = '162';
    expect((await h.save()).saved).toBe(true);
    expect(h.snapshots()[0]).toMatchObject({ plan: { palFactor: 1.7 }, intake: { pal: '1.7' }, user: { height: 162 } });
  });

  it.each([true, false])('continues only the actual rejected native Save cleanup before its next attempt (merged=%s)', async merged => {
    const h = environment(), before = h.main(), originalTicket = h.win.VildaPanelPacjent.captureWriteAuthority();
    const target = 'fictional-native-merge-target';
    const rejection = Object.assign(new Error('Fictional deleted record'), { code: 'PATIENT_DELETED',
      patientId: PID, mergedIntoPatientId: merged ? target : null, mergedIntoSameIdentity: merged });
    h.vault.savePatient.mockRejectedValueOnce(rejection);
    expect((await h.save()).saved).toBe(false);
    expect(h.vault.savePatient.mock.calls[0][1].patientId).toBe(PID);
    expect(h.storage.get('vildaCurrentPatientId')).toBeUndefined();
    expect(h.win.VildaPanelPacjent.isWriteAuthorityCurrent(originalTicket)).toBe(false);
    expect(h.snapshots()).toEqual([]); expect(h.main()).toEqual(before);
    h.fields.get('height').value = '162';
    const result = await h.save(); expect(result.saved).toBe(true);
    const options = h.vault.savePatient.mock.calls[1][1];
    if (merged) expect(options).toMatchObject({ patientId: target, dolaczPoScaleniu: PID });
    else expect(options).not.toHaveProperty('patientId');
    expect(h.snapshots()[0]).toMatchObject({ user: { height: 162 }, plan: { palFactor: 1.8 }, intake: { pal: '1.8' } });
    expect(h.main()).toEqual(before);
  });

  it.each(['account', 'key', 'adapter', 'carrier', 'visit', 'clear'])('cannot continue a rejected native Save after %s changed', async cause => {
    const h = environment();
    h.vault.savePatient.mockImplementationOnce(async () => {
      if (cause === 'account') h.changeAccount();
      if (cause === 'key') h.rotateSession();
      if (cause === 'adapter') h.win.VildaPersistence = { ...h.persistence };
      if (cause === 'carrier') { const changed = h.main(); changed.plan.palFactor = 2; h.replaceMain(changed); }
      if (cause === 'visit') h.win.VildaPanelPacjent.invalidateWriteAuthority();
      if (cause === 'clear') { const old = h.main(); h.api.clearMainSessionStorage(); h.replaceMain(old); }
      throw Object.assign(new Error('Fictional deleted record'), { code: 'PATIENT_DELETED', patientId: PID,
        mergedIntoPatientId: 'fictional-target', mergedIntoSameIdentity: true });
    });
    expect((await h.save()).saved).toBe(false);
    expect((await h.save()).saved).toBe(false);
    expect(h.vault.savePatient).toHaveBeenCalledTimes(1); expect(h.snapshots()).toEqual([]);
  });

  it.each(['account', 'key', 'adapter', 'visit', 'clear'])('rejects reentrant %s during its own failed-Save PID cleanup', async cause => {
    const h = environment(), remove = h.win.sessionStorage.removeItem;
    h.win.sessionStorage.removeItem = key => {
      remove(key);
      if (key !== 'vildaCurrentPatientId') return;
      if (cause === 'account') h.changeAccount();
      if (cause === 'key') h.rotateSession();
      if (cause === 'adapter') h.win.VildaPersistence = { ...h.persistence };
      if (cause === 'visit') h.win.VildaPanelPacjent.invalidateWriteAuthority();
      if (cause === 'clear') { const old = h.main(); h.api.clearMainSessionStorage(); h.replaceMain(old); }
    };
    h.vault.savePatient.mockRejectedValueOnce(Object.assign(new Error('Fictional deleted record'), { code: 'PATIENT_DELETED',
      patientId: PID, mergedIntoPatientId: 'fictional-target', mergedIntoSameIdentity: true }));
    expect((await h.save()).saved).toBe(false); expect((await h.save()).saved).toBe(false);
    expect(h.vault.savePatient).toHaveBeenCalledTimes(1); expect(h.snapshots()).toEqual([]);
  });

  it('a new accepted visit after a rejected Save cannot inherit the abandoned retry carry', async () => {
    const h = environment();
    h.vault.savePatient.mockRejectedValueOnce(Object.assign(new Error('Fictional deletion'), { code: 'PATIENT_DELETED', patientId: PID }));
    expect((await h.save()).saved).toBe(false);
    const next = record(); next.name = 'Fikcyjny Inny Pacjent'; next.plan.palFactor = 1.6; next.intake.pal = '1.6';
    h.api.applyLoadedData(next, h.options); h.setFields();
    expect((await h.save()).saved).toBe(true);
    expect(h.snapshots()[0]).toMatchObject({ plan: { palFactor: 1.6 }, intake: { pal: '1.6' } });
    expect(h.vault.savePatient.mock.calls[1][1]).not.toHaveProperty('dolaczPoScaleniu');
  });

  it('preserves standalone compatibility without a panel module', async () => {
    const h = environment(record(), { panel: false });
    expect((await h.save()).saved).toBe(true); expect(h.snapshots()[0].plan.palFactor).toBe(1.8);
  });

  it('allows the first fresh native form save without an old carrier', async () => {
    const h = environment(record(), { patientId: null, load: false }); h.setFields();
    expect((await h.save()).saved).toBe(true); expect(h.snapshots()).toHaveLength(1);
    expect(h.snapshots()[0].user).toMatchObject({ height: 158, weight: 46 });
  });

  it('adopts a new patient ID only through its verified own Save and keeps the next edited Save complete', async () => {
    const h = environment(record(), { patientId: null });
    const first = await h.save(); expect(first).toMatchObject({ saved: true, referenceVerified: true, patientId: PID });
    h.fields.get('height').value = '164';
    const second = await h.save(); expect(second).toMatchObject({ saved: true, referenceVerified: true, patientId: PID });
    expect(h.snapshots()).toHaveLength(2);
    expect(h.snapshots()[1]).toMatchObject({ user: { height: 164 }, plan: { palFactor: 1.8 }, intake: { pal: '1.8' } });
    expect(h.snapshots()[0].user.height).toBe(158);
  });

  it('does not adopt an externally assigned ID merely because the names match', async () => {
    const h = environment(record(), { patientId: null }); h.storage.set('vildaCurrentPatientId', PID);
    expect((await h.save()).saved).toBe(false); expect(h.snapshots()).toEqual([]);
  });

  it.each(['before-collect', 'queued'])('real shell activation A→B→A invalidates required carry %s', async phase => {
    const h = environment(record(), { shell: true });
    expect(h.win.VildaPanelPacjent.captureWriteAuthority()).not.toBeNull();
    expect(h.main()?.plan.palFactor).toBe(1.8);
    const operation = phase === 'queued' ? h.save() : null;
    h.host.shell.navigate('start'); h.host.shell.navigate('docpro');
    const result = await (operation || h.save());
    expect(result.saved).toBe(false); expect(h.vault.savePatient).not.toHaveBeenCalled(); expect(h.snapshots()).toEqual([]);
    // A real new publication by the reactivated document establishes its own
    // current carrier; the stale ticket itself never becomes valid again.
    expect(h.write()).toBe(true); expect((await h.save()).saved).toBe(true);
  });

  it('refuses a carrier that changes during the projection read', async () => {
    const h = environment(), originalRead = h.persistence.readMainSession.getMockImplementation();
    h.persistence.readMainSession.mockImplementationOnce(() => {
      const value = originalRead(); h.win.VildaPanelPacjent.invalidateWriteAuthority(); return value;
    });
    expect((await h.save()).saved).toBe(false); expect(h.snapshots()).toEqual([]);
  });

  it('refuses an existing imported carrier until an accepted current writer has proven its scope', async () => {
    const h = environment(record(), { load: false }); h.setFields(); h.replaceMain(record());
    expect((await h.save()).saved).toBe(false); expect(h.vault.savePatient).not.toHaveBeenCalled();
    expect(h.snapshots()).toEqual([]); expect(h.main()).toEqual(record());
  });

  it('a failed main write cannot refresh a prior carrier proof', async () => {
    const h = environment(); h.fields.set('palFactor', h.field('palFactor', 1.9));
    h.persistence.writeMainSession = () => false; expect(h.write()).toBe(false);
    const replacement = h.main(); replacement.plan.palFactor = 1.9; h.replaceMain(replacement); h.fields.delete('palFactor');
    expect((await h.save()).saved).toBe(false); expect(h.snapshots()).toEqual([]);
  });

  it('retains native ownership through the ordinary collector wrapper', async () => {
    const h = environment(); h.options.collectUserData = () => h.api.collectUserData();
    expect((await h.save()).saved).toBe(true);
    expect(h.snapshots()[0]).toMatchObject({ plan: { palFactor: 1.8 }, intake: { pal: '1.8' } });
  });

  it('treats a cached complete native result as the explicit supplied payload after a subsequent load', async () => {
    const h = environment(), cached = h.api.collectUserData(); cached.plan.palFactor = 1.9;
    const otherVisit = record(); otherVisit.plan.palFactor = 1.7;
    h.api.applyLoadedData(otherVisit, h.options);
    const receipt = await h.api.saveUserDataWithReceipt({ collectUserData: () => cached });
    expect(receipt.saved).toBe(true); expect(h.snapshots()[0].plan.palFactor).toBe(1.9);
  });

  it('clearing the main session invalidates proof even if the same old JSON reappears', async () => {
    const h = environment(), prior = h.main();
    h.api.clearMainSessionStorage(); h.replaceMain(prior);
    expect((await h.save()).saved).toBe(false); expect(h.snapshots()).toEqual([]);
  });

  it('keeps an explicit complete collector override independent from DOM ownership', async () => {
    const h = environment(), supplied = clone(record()); supplied.plan.palFactor = 1.9;
    h.changeAccount();
    const receipt = await h.api.saveUserDataWithReceipt({ collectUserData: () => clone(supplied) });
    expect(receipt.saved).toBe(true); expect(h.snapshots()[0].plan.palFactor).toBe(1.9);
  });
});


const clearedSgaUi = () => ({ version: 5, controls: { fictionalOtherControl: false },
  moduleStates: { sgaBirth: { weeks: '39', hasComputed: true, assessment: { computedAtISO: '2025-01-01T12:00:00Z', fictionalOldResult: -3.1 } },
    sgaBirthUi: { version: 1, prefillCleared: true, ownerId: 'fictional-native-carry-owner', patientId: PID },
    otherClinicalUi: { collapsed: true, opaque: ['keep', null] } }, customFutureKey: { preserve: 7 } });
const savedBirth = () => ({ version: 1, weeks: '35', days: '2', sex: 'female', weight: '1810',
  sourceChoice: 'niklasson', sourceKeys: ['niklasson'], hasComputed: true,
  assessment: { version: 1, computedAtISO: '2026-11-01T12:00:00Z', requestedSourceKeys: ['niklasson'],
    sources: [{ sourceKey: 'niklasson', metrics: { weight: { sds: -2.1 } } }] } });
function attachBirthApi(h) {
  let value = { weeks: '39', fictionalWorkingEdit: true };
  const api = { captureState: () => clone(value),
    resetState: vi.fn(() => { value = null; }), restoreState: vi.fn(next => { value = clone(next); }) };
  h.win.vildaSgaBirthPersistApi = api;
  return { api, current: () => clone(value) };
}

describe('accepted native patient lifecycle owns the SGA visit clear marker', () => {
  it('a same-PID accepted load removes only SGA UI state and restores the selected assessment exactly', () => {
    const h = environment(), ui = clearedSgaUi(), source = record(); source.birth = savedBirth();
    h.setUi(ui); const birth = attachBirthApi(h);
    h.api.applyLoadedData(source, h.options);
    const expected = clone(ui); delete expected.moduleStates.sgaBirthUi; delete expected.moduleStates.sgaBirth;
    expect(h.ui()).toEqual(expected); expect(h.persistence.writeDocproUi).toHaveBeenCalledOnce();
    expect(birth.api.resetState).toHaveBeenCalledWith({ hideCard: true });
    expect(birth.current()).toEqual(savedBirth()); expect(h.win.vildaBirthData).toEqual(savedBirth());
    expect(source.birth).toEqual(savedBirth());
  });

  it.each([savedBirth(), null])('native accepted Restore restores the actual saved birth %j', value => {
    const h = environment(), ui = clearedSgaUi(), source = record(); source.birth = clone(value);
    h.setUi(ui); const birth = attachBirthApi(h);
    h.api.restoreLoadedState({ ...h.options, data: source });
    const expected = clone(ui); delete expected.moduleStates.sgaBirthUi; delete expected.moduleStates.sgaBirth;
    expect(h.ui()).toEqual(expected); expect(birth.api.resetState).toHaveBeenCalledOnce();
    expect(birth.current()).toEqual(value); expect(h.win.vildaBirthData).toEqual(value);
    expect(source.birth).toEqual(value);
  });

  it('session restore uses the SGA session hydrator while explicit load/Restore use record restoration', () => {
    const h = environment(), source = { ...record(), birth: savedBirth() }, birth = attachBirthApi(h);
    birth.api.restoreSessionState = vi.fn();
    h.api.applyLoadedData(source, { ...h.options, isSessionRestore: true });
    expect(birth.api.restoreSessionState).toHaveBeenCalledWith(savedBirth()); expect(birth.api.restoreState).not.toHaveBeenCalled();
    birth.api.restoreSessionState.mockClear();
    h.api.applyLoadedData(source, h.options);
    h.api.restoreLoadedState({ ...h.options, data: source });
    expect(birth.api.restoreSessionState).not.toHaveBeenCalled(); expect(birth.api.restoreState).toHaveBeenCalledTimes(2);
    expect(source.birth).toEqual(savedBirth());
  });

  it('session restore keeps the existing fallback for an older SGA module', () => {
    const h = environment(), birth = attachBirthApi(h);
    h.api.applyLoadedData({ ...record(), birth: savedBirth() }, { ...h.options, isSessionRestore: true });
    expect(birth.api.restoreState).toHaveBeenCalledWith(savedBirth());
  });

  it('a canceled Restore preserves both the complete UI draft and local SGA edits', () => {
    const h = environment(), ui = clearedSgaUi(); h.setUi(ui); const birth = attachBirthApi(h), before = birth.current();
    h.win.confirm = () => false;
    h.api.restoreLoadedState({ ...h.options, data: { ...record(), birth: savedBirth() }, anyDataEntered: () => true });
    expect(h.ui()).toEqual(ui); expect(birth.current()).toEqual(before);
    expect(h.persistence.writeDocproUi).not.toHaveBeenCalled(); expect(birth.api.resetState).not.toHaveBeenCalled();
  });

  it('session restoration and own Save preserve the explicit working-visit Clear marker', async () => {
    const h = environment(), ui = clearedSgaUi(); h.setUi(ui);
    h.api.applyLoadedData(record(), { ...h.options, isSessionRestore: true });
    h.setFields(); h.write();
    expect((await h.save()).saved).toBe(true);
    expect(h.ui()).toEqual(ui); expect(h.persistence.writeDocproUi).not.toHaveBeenCalled();
  });

  it.each(['visit', 'account'])('does not rewrite DocPro UI after %s ownership changes during its read', cause => {
    const h = environment(), ui = clearedSgaUi(); h.setUi(ui);
    h.persistence.readDocproUi.mockImplementationOnce(() => {
      if (cause === 'visit') h.win.VildaPanelPacjent.invalidateWriteAuthority(); else h.changeAccount();
      return clone(ui);
    });
    h.api.applyLoadedData(record(), h.options);
    expect(h.ui()).toEqual(ui); expect(h.persistence.writeDocproUi).not.toHaveBeenCalled();
  });

  it('a cross-page accepted load clears the stale SGA UI marker even when that page has no SGA API', () => {
    const h = environment(), ui = clearedSgaUi(); h.setUi(ui); h.win.location.pathname = '/kalkulator-klirens.html';
    h.api.applyLoadedData({ ...record(), birth: savedBirth() }, h.options);
    const expected = clone(ui); delete expected.moduleStates.sgaBirthUi; delete expected.moduleStates.sgaBirth;
    expect(h.ui()).toEqual(expected); expect(h.win.vildaBirthData).toEqual(savedBirth());
  });

  it('a same-PID load of explicit birth:null removes the prior computed SGA UI mirror without needing a Clear marker', () => {
    const h = environment(), ui = clearedSgaUi(); delete ui.moduleStates.sgaBirthUi; h.setUi(ui);
    const birth = attachBirthApi(h);
    h.api.applyLoadedData({ ...record(), birth: null }, h.options);
    const expected = clone(ui); delete expected.moduleStates.sgaBirth;
    expect(h.ui()).toEqual(expected); expect(birth.current()).toBeNull(); expect(h.win.vildaBirthData).toBeNull();
  });

  it('a legacy UI draft without the marker is left byte-for-byte untouched', () => {
    const h = environment(), ui = clearedSgaUi(); delete ui.moduleStates.sgaBirthUi; delete ui.moduleStates.sgaBirth; h.setUi(ui);
    h.api.restoreLoadedState({ ...h.options, data: record() });
    expect(h.ui()).toEqual(ui); expect(h.persistence.writeDocproUi).not.toHaveBeenCalled();
  });
});

function attachGrowthHooks(h) {
  const order = [], tokens = [];
  h.win.vildaBeginGrowthHistoryRestore = vi.fn(presence => {
    order.push('begin');
    if (presence === null) return null;
    const token = Object.freeze({ opaque: tokens.length }); tokens.push(token); return token;
  });
  h.win.vildaCommitGrowthHistoryRestore = vi.fn(token => { order.push('commit'); return tokens.includes(token); });
  h.win.vildaEnsureAdvancedIntakePairing = vi.fn(() => order.push('pair'));
  const options = { ...h.options,
    rehydrateAdvancedFromState: () => order.push('advanced'),
    rehydrateIntakeFromState: () => order.push('intake'),
  };
  return { order, tokens, options, begin: h.win.vildaBeginGrowthHistoryRestore, commit: h.win.vildaCommitGrowthHistoryRestore };
}

describe('DIX passes bounded source intent to passive growth restoration', () => {
  it('notifies basic-name listeners only after the independent source history is hydrated', () => {
    const h = environment(), source = record(); source.growthBasic.name = source.name;
    let mountedRows = []; const observed = [];
    h.fields.set('basicGrowthName', { ...h.field('basicGrowthName'), dispatchEvent(event) {
      if (event.type === 'input' && this.value === source.name && h.win.basicGrowthData?.customVersion === source.growthBasic.data.customVersion) observed.push(clone(mountedRows));
    } });
    h.win.vildaRehydrateBasicGrowthFromState = () => { mountedRows = clone(h.win.basicGrowthData?.measurements || []); };
    h.api.applyLoadedData(source, h.options);
    expect(observed).toEqual([source.growthBasic.data.measurements]);
  });

  it.each(['explicit', 'absent', 'null', 'future'])('distinguishes %s histories and commits only after synchronous hydration', shape => {
    const h = environment(), hooks = attachGrowthHooks(h), source = record();
    if (shape === 'absent') { delete source.advanced; delete source.intake; delete source.growthBasic; }
    if (shape === 'null') { source.advanced = null; source.intake = null; source.growthBasic = null; }
    if (shape === 'future') { source.advanced = 'future'; source.intake = ['future']; source.growthBasic = 42; }
    h.api.applyLoadedData(source, hooks.options);
    expect(hooks.begin).toHaveBeenCalledWith({ advanced: shape !== 'absent', intake: shape !== 'absent', basic: shape !== 'absent' });
    expect(hooks.commit).toHaveBeenCalledWith(hooks.tokens[0]);
    expect(hooks.order.indexOf('begin')).toBeLessThan(hooks.order.indexOf('advanced'));
    expect(hooks.order.indexOf('advanced')).toBeLessThan(hooks.order.indexOf('commit'));
    expect(hooks.order.indexOf('intake')).toBeLessThan(hooks.order.indexOf('commit'));
    expect(hooks.order.indexOf('commit')).toBeLessThan(hooks.order.indexOf('pair'));
  });

  it.each(['object', 'empty', 'null', 'missing'])('passes the accepted basic %s source without borrowing a later global', shape => {
    const h = environment(), source = record(), calls = [];
    if (shape === 'empty') source.growthBasic.data = { measurements: [] };
    if (shape === 'null') source.growthBasic.data = null;
    if (shape === 'missing') delete source.growthBasic.data;
    const expected = clone(source.growthBasic);
    h.win.vildaRehydrateBasicGrowthFromState = options => { calls.push(options); };
    h.api.applyLoadedData(source, h.options);
    expect(calls).toHaveLength(2);
    for (const options of calls) {
      if (shape === 'missing') expect(options || {}).not.toHaveProperty('data');
      else expect(options).toHaveProperty('data', expected.data);
    }
    expect(source.growthBasic).toEqual(expected);
  });

  it('hydrates the accepted basic source before Restore publishes puberty notifications', () => {
    const h = environment(), source = record(); let mountedRows = null, notifiedRows = null;
    h.win.vildaRehydrateBasicGrowthFromState = vi.fn(options => { mountedRows = clone(options.data.measurements); });
    h.win.VildaPubertyAssessmentState = { applyToUser() {}, mergeSession(target, incoming, merge) { merge(target, incoming); },
      load() { notifiedRows = clone(mountedRows); } };
    h.api.restoreLoadedState({ ...h.options, data: source });
    expect(h.win.vildaRehydrateBasicGrowthFromState).toHaveBeenCalledOnce();
    expect(notifiedRows).toEqual(source.growthBasic.data.measurements);
  });

  it('an asynchronous GH completion never rehydrates an earlier accepted basic source over a later edit', async () => {
    const h = environment(), hooks = attachGrowthHooks(h); let release;
    const pending = new Promise(resolve => { release = resolve; });
    h.win.vildaRehydrateBasicGrowthFromState = vi.fn();
    h.api.applyLoadedData(record(), { ...hooks.options, importTherapyPointsToAdvancedGrowth: () => pending });
    h.win.vildaRehydrateBasicGrowthFromState.mockClear();
    const edited = { measurements: [{ ageMonths: 102, height: 135, weight: 30 }] }; h.win.basicGrowthData = clone(edited);
    release(); await pending; await Promise.resolve();
    expect(h.win.vildaRehydrateBasicGrowthFromState).not.toHaveBeenCalled(); expect(h.win.basicGrowthData).toEqual(edited);
  });

  it('threads the exact token through accepted Restore before its first pairing call', () => {
    const h = environment(), hooks = attachGrowthHooks(h);
    h.api.restoreLoadedState({ ...hooks.options, data: record() });
    expect(hooks.begin).toHaveBeenCalledOnce(); expect(hooks.commit).toHaveBeenCalledWith(hooks.tokens[0]);
    expect(hooks.order.indexOf('intake')).toBeLessThan(hooks.order.indexOf('commit'));
    expect(hooks.order.indexOf('commit')).toBeLessThan(hooks.order.indexOf('pair'));
  });

  it('a canceled Restore does not begin or commit another history scope', () => {
    const h = environment(), hooks = attachGrowthHooks(h); h.win.confirm = () => false;
    h.api.restoreLoadedState({ ...hooks.options, data: record(), anyDataEntered: () => true });
    expect(hooks.begin).not.toHaveBeenCalled(); expect(hooks.commit).not.toHaveBeenCalled();
  });

  it.each(['account', 'visit', 'new-load'])('a stale asynchronous GH finalizer cannot commit after %s changes', async cause => {
    const h = environment(), hooks = attachGrowthHooks(h); let release;
    const pending = new Promise(resolve => { release = resolve; });
    h.api.applyLoadedData(record(), { ...hooks.options, importTherapyPointsToAdvancedGrowth: () => pending });
    expect(hooks.commit).not.toHaveBeenCalled();
    if (cause === 'account') h.changeAccount();
    if (cause === 'visit') h.win.VildaPanelPacjent.invalidateWriteAuthority();
    if (cause === 'new-load') h.api.applyLoadedData(record(), hooks.options);
    hooks.commit.mockClear(); h.win.vildaEnsureAdvancedIntakePairing.mockClear(); h.win.hasUserModifiedAfterLoad = true;
    release(); await pending; await Promise.resolve();
    expect(hooks.commit).not.toHaveBeenCalled(); expect(h.win.vildaEnsureAdvancedIntakePairing).not.toHaveBeenCalled();
    expect(h.win.hasUserModifiedAfterLoad).toBe(true);
  });

  it('an accepted full Clear resets restoration intent without a replacement payload', () => {
    const h = environment(), hooks = attachGrowthHooks(h); h.api.clearAllData();
    expect(hooks.begin).toHaveBeenCalledWith(null); expect(hooks.commit).not.toHaveBeenCalled();
  });
});


describe('immediate native Save uses only the exact accepted main-session restore', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-11-07T12:00:00Z')); });
  afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); });

  function restored({ insideApply, beforeRead, prepare, failed = false, shell = false, patientId = PID, publishPatientOnSave = true } = {}) {
    const source = record(); source.plan.acceptedMetadata = { fictional: 'original accepted source' };
    source.zscore = { resultsMode: true };
    const h = environment(source, { load: false, shell, patientId, publishPatientOnSave }); h.win.location.pathname = '/index.html';
    h.fields.set('resultsModeToggle', { ...h.field('resultsModeToggle'), checked: true });
    if (prepare) prepare(h, source);
    h.replaceMain(source);
    const writes = vi.spyOn(h.persistence, 'writeMainSession');
    if (beforeRead) h.persistence.readMainSession.mockImplementationOnce(() => { beforeRead(h); return clone(source); });
    const options = { ...h.options, applyLoadedData(value, restoreOptions) {
      const result = h.api.applyLoadedData(value, { ...h.options, ...restoreOptions });
      if (insideApply) insideApply(h);
      return failed ? false : result;
    } };
    h.api.restoreMainSessionIfAny(options);
    return { ...h, source, writes };
  }

  it.each(['retry', 'autosave', 'identity', 'visit', 'owner', 'changed-draft', 'foreign-target', 'foreign-proof',
    'accepted-rows', 'edit-in-flight', 'changed-field', 'failed-render', 'missing-render', 'missing-receipt'])(
    'Klirens po scaleniu wymaga odrębnej próby zapisu tej samej odpiętej wizyty (%s)', async cause => {
      const target = 'fictional-target', next = '00000000-0000-4000-8000-000000000003';
      // The vault returns the result before the Save feedback publishes the new ID.
      const mergedRows = ['accepted-rows', 'edit-in-flight', 'changed-field', 'failed-render', 'missing-render', 'missing-receipt'].includes(cause);
      const h = restored({ publishPatientOnSave: !mergedRows, prepare(value, source) {
        value.win.crypto = { randomUUID: () => next };
        loadBrowserScript('vilda_visit_context.js', value.win);
        value.win.__VILDA_HOME_GABINET_PREVIEW__ = true;
        source.visit = { version: 1, patientId: PID, visitId: '00000000-0000-4000-8000-000000000001',
          origin: 'explicit', clinicalDateISO: '2026-06-17', createdAtISO: '2026-06-17T10:00:00.000Z' };
        source._vildaClcrSource = { iv: 'test-iv', data: 'test-data' };
        value.vault.decryptPayloadForCurrentUser = vi.fn(async () => ({
          purpose: 'clcr-first-visit-v1', source: { snapshotId: 'test-source', contentDigest: 'test-content', profileRevisionId: 'test-revision' },
          visit: { ...source.visit, patientId: cause === 'foreign-proof' ? target : PID },
        }));
      } });
      await vi.advanceTimersByTimeAsync(5);
      h.win.lastLoadedData = clone(h.source);
      const save = h.vault.savePatient.getMockImplementation();
      h.vault.savePatient.mockRejectedValueOnce(Object.assign(new Error('Fictional merge'), {
        code: 'PATIENT_DELETED', patientId: PID, mergedIntoPatientId: target, mergedIntoSameIdentity: cause !== 'foreign-target',
      }));
      h.fields.get('height').value = '162';
      expect((await h.save()).saved).toBe(false);
      expect(h.snapshots()).toEqual([]);
      if (cause === 'foreign-proof') {
        expect(h.vault.savePatient).not.toHaveBeenCalled();
        expect(h.storage.get('vildaCurrentPatientId')).toBe(PID);
        return;
      }
      expect(h.vault.savePatient.mock.calls[0][1].firstVisit).toMatchObject({ patientId: PID, visitId: h.source.visit.visitId });
      expect(h.storage.has('vildaCurrentPatientId')).toBe(false);
      if (cause === 'autosave') expect(h.write()).toBe(true);
      if (cause === 'identity') h.fields.get('name').value = 'Fikcyjna Inna Osoba';
      if (cause === 'owner') h.changeAccount();
      if (cause === 'visit') h.win.VildaVisitContext.load({ visit: { ...h.source.visit, patientId: null } });
      if (cause === 'changed-draft') h.replaceMain({ ...h.main(), _vildaClcrSource: { iv: 'different', data: 'proof' } });
      if (!mergedRows && cause !== 'retry' && cause !== 'autosave') {
        expect((await h.save())?.saved).not.toBe(true);
        expect(h.vault.savePatient).toHaveBeenCalledTimes(1);
        expect(h.snapshots()).toEqual([]);
        return;
      }
      const row = { ageMonths: 90, height: 118, weight: 26, uid: 'fictional-transferred-row' };
      const input = { value: '118' };
      const render = vi.fn(() => { if (cause === 'failed-render') throw new Error('render'); });
      if (mergedRows) {
        h.win.document.addEventListener('vilda:patient-loaded', event => {
          if (event.detail.source === 'save') h.storage.set('vildaCurrentPatientId', event.detail.patientId);
        });
        h.fields.set('basicGrowthMeasurements', { querySelectorAll: selector =>
          selector.startsWith('.measure-row') ? (cause === 'missing-render' ? [] : [{}, {}]) : [input] });
        h.win.vildaRehydrateBasicGrowthFromState = render;
        if (cause === 'missing-receipt') h.vault.getCommittedSavePayload = () => null;
      }
      h.vault.savePatient.mockImplementationOnce(async (payload, options) => {
        expect(options.firstVisit.isCurrent()).toBe(true);
        if (cause === 'edit-in-flight' || cause === 'changed-field') {
          if (cause === 'changed-field') input.value = '121';
          else h.win.basicGrowthData.measurements.push({ ...row, height: 121 });
          expect(options.firstVisit.isCurrent()).toBe(false);
          throw new Error('stale');
        }
        payload.visit.patientId = target;
        if (mergedRows) payload.growthBasic.data.measurements.unshift(clone(row));
        const result = await save(payload, options);
        if (mergedRows) result.przyjeteZBazy = [{ gdzie: 'growthBasic', pomiar: clone(row) }];
        return result;
      });
      const receipt = await h.save();
      if (cause === 'edit-in-flight' || cause === 'changed-field') {
        expect(receipt.saved).toBe(false);
        expect(h.snapshots()).toHaveLength(0);
        expect(render).not.toHaveBeenCalled();
        if (cause === 'changed-field') expect(input.value).toBe('121');
        else expect(h.win.basicGrowthData.measurements.at(-1).height).toBe(121);
        return;
      }
      expect(receipt).toMatchObject({ saved: true, patientId: target });
      if (mergedRows) {
        expect(render).toHaveBeenCalledTimes(cause === 'missing-receipt' ? 0 : 1);
        expect(h.snapshots()[0].growthBasic.data.measurements[0]).toEqual(row);
        if (['failed-render', 'missing-render', 'missing-receipt'].includes(cause)) {
          expect(receipt.referenceVerified).toBe(false);
          expect(h.win.lastLoadedData.growthBasic.data.measurements).not.toContainEqual(row);
          expect(h.api.getSaveReadiness()).toMatchObject({ ready: false });
          expect(h.write()).toBe(false);
          expect((await h.save())?.saved).not.toBe(true);
          expect(h.snapshots()).toHaveLength(1);
          return;
        }
        expect(receipt.referenceVerified).toBe(true);
        expect(h.win.basicGrowthData.measurements).toEqual(h.snapshots()[0].growthBasic.data.measurements);
        expect(h.main().growthBasic.data.measurements).toEqual(h.snapshots()[0].growthBasic.data.measurements);
      }
      expect(h.vault.savePatient.mock.calls[1][1]).toMatchObject({ patientId: target, dolaczPoScaleniu: PID });
      expect(h.vault.savePatient.mock.calls[1][1].firstVisit).toMatchObject({
        patientId: target, visitId: next, clcrMerge: { patientId: PID, mergedIntoPatientId: target },
      });
      expect(h.snapshots()).toHaveLength(1);
      expect(h.snapshots()[0]).toMatchObject({ visit: { patientId: target, visitId: next }, user: { height: 162 } });
      expect(h.snapshots()[0]).not.toHaveProperty('_vildaClcrSource');
      expect(h.write()).toBe(true);
      expect(h.main()).not.toHaveProperty('_vildaClcrSource');
      if (cause === 'accepted-rows') {
        h.win.basicGrowthData.measurements.shift();
        expect(await h.save()).toMatchObject({ saved: true, patientId: target });
        expect(h.vault.savePatient.mock.calls.at(-1)[1].przyjeteZBazy.wiersze).toEqual([]);
        expect(h.snapshots().at(-1).growthBasic.data.measurements).not.toContainEqual(row);
      }
    });

  it.each(['visit', 'patient', 'conflicting'])('never restores a draft for another patient on reload (%s)', async kind => {
    const h = restored({ prepare(value, source) {
      value.win.VildaDymek = { pokaz: vi.fn() };
      source.hiddenDraftSection = 'fictional other chart';
      if (kind !== 'patient') source.visit = { patientId: 'fictional-other', visitId: 'fictional-previous-visit' };
      if (kind !== 'visit') source.patientId = kind === 'patient' ? 'fictional-other' : PID;
    } });
    expect(h.api.getApplyLoadedDataSequence()).toBe(0);
    expect(h.fields.get('name').value).toBe('');
    expect(h.fields.get('weight').value).toBe('');
    expect(h.api.getInitialMainSessionRestoreState()).toEqual({ ready: false, reason: 'main-session-owner-conflict' });
    expect(h.api.getSaveReadiness()).toEqual({ ready: false, reason: 'main-session-owner-conflict' });
    // A plan check cannot hide that this form belongs to another chart.
    const growthMode = h.win.VildaGrowthMode;
    h.win.VildaGrowthMode = { free: () => false, pro: () => false, pending: () => true };
    expect(h.api.getSaveReadiness()).toEqual({ ready: false, reason: 'main-session-owner-conflict' });
    h.win.VildaGrowthMode = growthMode;
    expect(h.current()).not.toHaveProperty('hiddenDraftSection');
    expect(h.win.VildaDymek.pokaz).toHaveBeenCalled();
    h.setFields();
    expect(h.write()).toBe(false);
    expect((await h.save()).saved).toBe(false);
    expect(h.vault.savePatient).not.toHaveBeenCalled();
    expect(h.main()).toEqual(h.source); expect(h.writes).not.toHaveBeenCalled();
    h.api.clearMainSessionStorage();
    expect(h.api.getSaveReadiness().ready).toBe(true);
    expect(h.main()).toBeNull();
  });

  it('keeps a shared-only cold form unready until the existing full main snapshot is actually restored', async () => {
    const source = record(), h = environment(source, { load: false });
    h.replaceMain(source); h.setFields();
    expect(h.api.getApplyLoadedDataSequence()).toBe(0);
    expect(h.api.getSaveReadiness()).toEqual({ ready: false, reason: 'main-session-restore-pending' });
    expect((await h.save()).saved).toBe(false);
    expect(h.vault.savePatient).not.toHaveBeenCalled(); expect(h.main()).toEqual(source);
    expect(h.api.restoreMainSessionIfAny({ ...h.options,
      applyLoadedData(value, options) { return h.api.applyLoadedData(value, { ...h.options, ...options }); },
    })).toBe(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(h.api.getSaveReadiness()).toEqual({ ready: true, reason: null });
    expect((await h.save()).saved).toBe(true);
    expect(h.snapshots()[0].plan).toEqual({ ...source.plan, dietLevel: null, dietaWybrana: false });
    expect(h.snapshots()[0].intake).toEqual(source.intake);
    expect(h.snapshots()[0].growthBasic.data).toEqual(source.growthBasic.data);
  });

  it('saves a real owned mode edit immediately after accepted restore without waiting for or forcing autosave', async () => {
    const h = restored(); await vi.advanceTimersByTimeAsync(0);
    expect(h.api.getSaveReadiness()).toEqual({ ready: true, reason: null });
    expect(h.api.isMainSessionAutosavePaused()).toBe(true); expect(h.writes).not.toHaveBeenCalled();
    h.fields.get('resultsModeToggle').checked = false;
    const receipt = await h.save(); expect(receipt).toMatchObject({ saved: true, referenceVerified: true });
    expect(h.snapshots()[0]).toMatchObject({ zscore: { resultsMode: false }, plan: { palFactor: 1.8,
      acceptedMetadata: { fictional: 'original accepted source' } } });
    expect(h.writes).not.toHaveBeenCalled(); expect(h.main()).toEqual(h.source);
  });

  async function blankAnonymousStart(renal) {
    const source = record(); source.name = ''; source.user = { sex: 'M', age: null, ageMonths: null, height: null, weight: null };
    if (renal) source.clcr = renal;
    source.foreignClinical = { fictional: { unknown: [null, false, 7] } };
    const h = environment(source, { patientId: null, load: false, shell: true, publishPatientOnSave: false });
    if (renal) h.persistence.readClcrSession = () => clone(renal);
    h.fields.set('intakePal', h.field('intakePal', '1.8'));
    h.replaceMain(source);
    h.api.restoreMainSessionIfAny({ ...h.options, applyLoadedData(value, options) {
      return h.api.applyLoadedData(value, { ...h.options, ...options });
    } });
    await vi.advanceTimersByTimeAsync(0);
    h.win.document.addEventListener('vilda:patient-loaded', event => {
      if (event.detail.source === 'save') h.storage.set('vildaCurrentPatientId', event.detail.patientId);
    });
    for (const [id, value] of Object.entries({ name: 'Fikcyjny Nowy Pacjent', age: 13, ageMonths: 0, height: 158, weight: 46 })) h.fields.get(id).value = String(value);
    return { ...h, source };
  }

  it('wiąże pierwszy potwierdzony zapis ACR z poprzednią sekwencją odtworzonego formularza', async () => {
    const renal = {version:2, selectedFormula:'ACR', inputs:{U_Alb:'45', Ucr_spot:'100'}};
    const h = await blankAnonymousStart(renal);
    const context = h.host.shell.getPatientContextToken();
    const receipt = await h.save();
    expect(receipt).toMatchObject({saved:true, referenceVerified:true, patientId:PID});
    const selector = {patientId:PID, snapshotId:receipt.snapshotId, applySequence:h.api.getApplyLoadedDataSequence()};
    expect(h.api.getCommittedSaveWitness(selector)).toMatchObject({sourcePatientId:null, payload:{clcr:renal},
      anonymousClcrRestore:{applySequence:0, context}});
    h.rotateSession();
    expect(h.api.getCommittedSaveWitness(selector)).toBeNull();
  });

  it('continues the verified first Save from a blank anonymous carrier before the navigation writer runs', async () => {
    const h = await blankAnonymousStart(), source = h.source;
    const mainBefore = h.main(), receipt = await h.save();
    expect(receipt).toMatchObject({ saved: true, referenceVerified: true, patientId: PID });
    const committedBefore = h.api.getCommittedSaveWitness({ patientId: PID, snapshotId: receipt.snapshotId,
      applySequence: h.api.getApplyLoadedDataSequence() });
    expect(committedBefore.payload.user).toMatchObject({ age: 13, ageMonths: 0, height: 158, weight: 46 });
    expect(h.main()).toEqual(mainBefore);
    expect(h.write()).toBe(true);
    expect(h.main().user).toMatchObject({ age: 13, ageMonths: 0, height: 158, weight: 46 });
    expect(h.main().foreignClinical).toEqual(source.foreignClinical);
    expect(h.main().growthBasic).toEqual(committedBefore.payload.growthBasic);
    expect(h.api.getCommittedSaveWitness({ patientId: PID, snapshotId: receipt.snapshotId,
      applySequence: h.api.getApplyLoadedDataSequence() })).toEqual(committedBefore);
    h.fields.get('height').value = '159';
    expect((await h.save()).saved).toBe(true);
    expect(h.snapshots()[1].user.height).toBe(159);
  });

  it.each(['account', 'key', 'visit', 'apply', 'activation', 'carrier', 'adapter'])('cannot continue the first native Save after %s changes during its real commit', async cause => {
    const h = await blankAnonymousStart(), ticket = h.win.VildaPanelPacjent.captureWriteAuthority();
    const commit = h.vault.savePatient.getMockImplementation();
    h.vault.savePatient.mockImplementation(async (payload, options) => {
      const result = await commit(payload, options);
      if (cause === 'account') h.changeAccount();
      if (cause === 'key') h.rotateSession();
      if (cause === 'visit') h.win.VildaPanelPacjent.invalidateWriteAuthority();
      if (cause === 'apply') h.api.applyLoadedData({ ...record(), name: 'Fikcyjny Nowszy Pacjent' }, h.options);
      if (cause === 'activation') { h.host.shell.navigate('start'); h.host.shell.navigate('docpro'); }
      if (cause === 'carrier') { const next = h.main(); next.foreignClinical = { fictional: 'replaced meanwhile' }; h.replaceMain(next); }
      if (cause === 'adapter') h.win.VildaPersistence = { ...h.persistence };
      return result;
    });
    const receipt = await h.save(), after = h.main();
    expect(h.win.VildaPanelPacjent.isWriteAuthorityCurrent(ticket)).toBe(false);
    if (['account', 'key', 'apply'].includes(cause)) expect(receipt.referenceVerified).not.toBe(true);
    if (cause !== 'apply') expect(h.write()).toBe(false);
    expect(h.main()).toEqual(after);
  });

  it('a forged save event or result cannot grant a blank anonymous writer another patient', async () => {
    const h = await blankAnonymousStart(), panel = h.win.VildaPanelPacjent, ticket = panel.captureWriteAuthority();
    expect(panel.completeOwnSaveAuthority(ticket, { patientId: PID, snapshotId: 'fictional-forged' })).toBe(false);
    h.win.document.dispatchEvent(new h.win.CustomEvent('vilda:patient-loaded', { detail: { source: 'save', patientId: PID,
      snapshotId: 'fictional-forged', referenceVerified: true, applySequence: h.api.getApplyLoadedDataSequence() } }));
    expect(panel.isWriteAuthorityCurrent(ticket)).toBe(false);
    const before = h.main(); expect(h.write()).toBe(false); expect(h.main()).toEqual(before); expect(h.snapshots()).toEqual([]);
  });

  it.each(['key', 'visit', 'activation'])('the panel rechecks %s after reading its actual committed receipt', async cause => {
    const h = await blankAnonymousStart(), panel = h.win.VildaPanelPacjent, ticket = panel.captureWriteAuthority();
    const result = await h.vault.savePatient(h.current()), get = h.vault.getCommittedSavePayload;
    h.vault.getCommittedSavePayload = value => {
      const payload = get(value);
      if (cause === 'key') h.rotateSession();
      if (cause === 'visit') panel.invalidateWriteAuthority();
      if (cause === 'activation') { h.host.shell.navigate('start'); h.host.shell.navigate('docpro'); }
      return payload;
    };
    expect(panel.completeOwnSaveAuthority(ticket, result)).toBe(false);
    expect(panel.isWriteAuthorityCurrent(ticket)).toBe(false);
  });

  it('an older first-Save completion cannot replace the newer verified visit continuation', async () => {
    const h = await blankAnonymousStart(), commit = h.vault.savePatient.getMockImplementation(); let release, calls = 0;
    h.vault.savePatient.mockImplementation(async (payload, options) => {
      const result = await commit(payload, options);
      if (++calls === 1) await new Promise(resolve => { release = resolve; });
      return result;
    });
    const older = h.save(); await Promise.resolve(); await Promise.resolve();
    h.fields.get('weight').value = '47';
    const newer = await h.save(); expect(newer).toMatchObject({ saved: true, referenceVerified: true });
    const selector = { patientId: PID, snapshotId: newer.snapshotId, applySequence: h.api.getApplyLoadedDataSequence() };
    const committed = h.api.getCommittedSaveWitness(selector);
    release(); await older;
    expect(h.api.getCommittedSaveWitness(selector)).toEqual(committed);
    expect(h.write()).toBe(true); expect(h.main().user.weight).toBe(47);
    expect(h.main().foreignClinical).toEqual(h.source.foreignClinical);
  });

  it.each([PID, null])('captures the accepted carrier only after an unlocked auth boot finishes rotating its key session (PID=%s)', async patientId => {
    let ready = false;
    const h = restored({ patientId, prepare(value) {
      value.win.VildaAuthUI.isBootReady = () => ready;
      value.win.requestAnimationFrame = callback => setTimeout(callback, 0);
      value.win.cancelAnimationFrame = clearTimeout;
    } });
    expect(h.api.isMainSessionRestorePending()).toBe(true);
    expect(h.api.getApplyLoadedDataSequence()).toBe(0);
    h.rotateSession(); ready = true;
    h.win.document.dispatchEvent({ type: 'vilda:auth-boot-settled' });
    await vi.advanceTimersByTimeAsync(5);
    expect(h.api.getSaveReadiness()).toEqual({ ready: true, reason: null });
    h.fields.get('weight').value = '47';
    expect((await h.save()).saved).toBe(true);
    expect(h.snapshots()[0]).toMatchObject({ user: { weight: 47 }, plan: { palFactor: 1.8 } });
    expect(h.writes).not.toHaveBeenCalled();
  });

  it('waits for the real non-guest boot to unlock an anonymous owner before accepting its carrier', async () => {
    let ready = false, unlocked = false;
    const h = restored({ patientId: null, prepare(value) {
      const currentUser = value.vault.getCurrentUser;
      value.vault.isUnlocked = () => unlocked;
      value.vault.getCurrentUser = () => unlocked ? currentUser() : null;
      value.win.VildaAuthUI.isBootReady = () => ready;
      value.win.VildaAuthUI.isGuestMode = () => false;
      value.win.requestAnimationFrame = callback => setTimeout(callback, 0);
      value.win.cancelAnimationFrame = clearTimeout;
    } });
    expect(h.api.isMainSessionRestorePending()).toBe(true);
    expect(h.api.getApplyLoadedDataSequence()).toBe(0);
    expect(h.writes).not.toHaveBeenCalled();
    h.rotateSession(); unlocked = true; ready = true;
    h.win.document.dispatchEvent({ type: 'vilda:auth-boot-settled' });
    await vi.advanceTimersByTimeAsync(5);
    expect(h.api.getSaveReadiness()).toEqual({ ready: true, reason: null });
    h.fields.get('weight').value = '47';
    expect((await h.save()).saved).toBe(true);
    expect(h.snapshots()[0]).toMatchObject({ user: { weight: 47 }, plan: { palFactor: 1.8 } });
    expect(h.snapshots()[0].intake.history).toEqual(h.source.intake.history);
    expect(h.writes).not.toHaveBeenCalled();
  });

  it.each(['explicit', 'startup', 'key-during-read', 'edit-during-read', 'key-in-form-check', 'edit-in-form-check', 'changed-carrier-in-form-check'])('anonymous incoming draft is natively applied only by a current explicit restore (%s)', async cause => {
    const source = record(), h = environment(source, { patientId: null, load: false });
    h.setFields(); h.fields.get('weight').value = '47';
    h.replaceMain(source);
    const options = { ...h.options, applyLoadedData: (value, flags) => h.api.applyLoadedData(value, { ...h.options, ...flags }) };
    if (cause.endsWith('in-form-check')) options.anyDataEntered = () => {
      if (cause === 'key-in-form-check') h.rotateSession();
      if (cause === 'edit-in-form-check') h.fields.get('weight').value = '49';
      if (cause === 'changed-carrier-in-form-check') { const next = clone(source); next.plan.palFactor = 2; h.replaceMain(next); }
      return true;
    };
    h.api.initMainSessionPersistence(options);
    const originalRead = h.persistence.readMainSession.getMockImplementation();
    if (cause === 'key-during-read' || cause === 'edit-during-read') h.persistence.readMainSession.mockImplementationOnce(() => {
      const value = originalRead();
      if (cause === 'key-during-read') h.rotateSession();
      else h.fields.get('weight').value = '49';
      return value;
    });
    const restored = cause === 'startup' ? h.api.restoreMainSessionIfAny(options) : h.win.vildaSession.restore();
    expect(restored).toBe(cause === 'explicit');
    await vi.advanceTimersByTimeAsync(5);
    if (cause === 'explicit') {
      expect(h.fields.get('weight').value).toBe('46');
      expect((await h.save()).saved).toBe(true);
      expect(h.snapshots()[0]).toMatchObject({ plan: { palFactor: 1.8 }, user: { weight: 46 } });
    } else {
      expect(h.fields.get('weight').value).toBe(cause === 'edit-during-read' || cause === 'edit-in-form-check' ? '49' : '47');
      expect(h.api.getApplyLoadedDataSequence()).toBe(0);
      expect((await h.save()).saved).toBe(false); expect(h.snapshots()).toEqual([]);
    }
  });

  it.each(['czas odczytu','wynik','data pobrania'])('powrót do Klirensu sprawdza treść pomiaru (%s)', async change => {
    const source = record(), h = environment(source, {patientId:null, load:false});
    h.setFields();
    h.fields.set('clcrForm', h.field('clcrForm'));
    h.replaceMain(source);
    let reads = 0;
    const captures = [];
    h.win.VildaClcrSessionRuntime = {captureCurrentSessionReadOnly() {
      const later = reads++ > 0;
      const snapshot = {version:2, selectedFormula:'ACR', savedAtISO:new Date(1000 * reads).toISOString(),
        inputs:{U_Alb:later && change === 'wynik' ? '51' : '45', Ucr_spot:'100',
          sampleDate:later && change === 'data pobrania' ? '2026-10-25' : '2026-10-26'}};
      captures.push(snapshot);
      return snapshot;
    }};
    h.api.initMainSessionPersistence({...h.options, anyDataEntered:() => true,
      applyLoadedData:(data,options) => h.api.applyLoadedData(data,{...h.options,...options})});
    expect(h.win.vildaSession.restore()).toBe(change === 'czas odczytu');
    await vi.advanceTimersByTimeAsync(5);
    expect(reads).toBeGreaterThan(1);
    expect(captures.every(snapshot => !!snapshot.savedAtISO)).toBe(true);
    expect(h.api.getApplyLoadedDataSequence()).toBe(change === 'czas odczytu' ? 1 : 0);
  });

  it.each([
    { lastName: 'Fikcyjny Bez Pomiaru' },
    { lastName: 'Fikcyjny Bez Pomiaru', firstName: '' },
    { firstName: 'Fikcyjna Anna Maria', lastName: '' },
    {},
  ])('session restore keeps explicit name parts %j and only absent parts use the canonical parser', async parts => {
    const source = record(); source.name = 'Fikcyjny Bez Pomiaru'; Object.assign(source.user, parts);
    if (Object.keys(parts).length) source.name = [parts.lastName, parts.firstName].filter(Boolean).join(' ');
    const h = environment(source, { patientId: null, load: false });
    h.fields.set('firstName', h.field('firstName')); h.fields.set('lastName', h.field('lastName'));
    let canonical = '';
    Object.defineProperty(h.fields.get('name'), 'value', { get: () => canonical, set(value) {
      canonical = String(value); const words = canonical.split(' ');
      h.fields.get('lastName').value = words.shift() || ''; h.fields.get('firstName').value = words.join(' ');
    } });
    expect(h.api.applyLoadedData(source, { ...h.options, isSessionRestore: true })).toBe(true);
    const explicit = Object.keys(parts).length > 0;
    expect(h.fields.get('lastName').value).toBe(explicit ? parts.lastName || '' : 'Fikcyjny');
    expect(h.fields.get('firstName').value).toBe(explicit ? parts.firstName || '' : 'Bez Pomiaru');
    // A subsequent real field edit remains authoritative, with no source alias.
    h.fields.get('lastName').value = 'Fikcyjny Nowy Człon';
    expect(h.api.collectUserData().user.lastName).toBe('Fikcyjny Nowy Człon');
  });

  it('a genuine edited full name is not replaced by older inconsistent carried split parts', () => {
    const source = record(); source.name = 'Fikcyjny Zmieniony'; source.user.lastName = 'Fikcyjny Dawny'; source.user.firstName = '';
    const h = environment(source, { patientId: null, load: false });
    h.fields.set('firstName', h.field('firstName', '')); h.fields.set('lastName', h.field('lastName', ''));
    let canonical = '';
    Object.defineProperty(h.fields.get('name'), 'value', { get: () => canonical, set(value) {
      canonical = String(value); const words = canonical.split(' ');
      h.fields.get('lastName').value = words.shift() || ''; h.fields.get('firstName').value = words.join(' ');
    } });
    expect(h.api.applyLoadedData(source, { ...h.options, isSessionRestore: true })).toBe(true);
    expect(h.fields.get('name').value).toBe('Fikcyjny Zmieniony');
    expect(h.fields.get('lastName').value).toBe('Fikcyjny'); expect(h.fields.get('firstName').value).toBe('Zmieniony');
  });

  it.each(['before-read-account', 'inside-apply-account', 'inside-apply-key', 'inside-apply-activation', 'inside-apply-panel', 'inside-apply-guest', 'before-finalizer-panel', 'before-finalizer-account', 'changed-carrier', 'failed-apply', 'canceled-restore'])('refuses unproved carry after %s without a durable write', async cause => {
    const h = restored({
      shell: cause === 'inside-apply-activation', failed: cause === 'failed-apply',
      beforeRead: cause === 'before-read-account' ? value => value.changeAccount() : null,
      insideApply: cause === 'inside-apply-account' ? value => value.changeAccount()
        : cause === 'inside-apply-key' ? value => value.rotateSession()
        : cause === 'inside-apply-activation' ? value => { value.host.shell.navigate('start'); value.host.shell.navigate('docpro'); }
        : cause === 'inside-apply-panel' ? value => value.win.VildaPanelPacjent.invalidateWriteAuthority()
        : cause === 'inside-apply-guest' ? value => { value.win.VildaAuthUI.isGuestMode = () => true; } : null,
    });
    if (cause === 'before-finalizer-account') h.changeAccount();
    if (cause === 'before-finalizer-panel') h.win.VildaPanelPacjent.invalidateWriteAuthority();
    if (cause === 'changed-carrier') { const changed = h.main(); changed.plan.acceptedMetadata.fictional = 'unaccepted replacement'; h.replaceMain(changed); }
    if (cause === 'canceled-restore') { h.api.clearMainSessionStorage(); h.replaceMain(h.source); }
    await vi.advanceTimersByTimeAsync(0);
    expect(h.writes).not.toHaveBeenCalled();
    expect((await h.save()).saved).toBe(false); expect(h.vault.savePatient).not.toHaveBeenCalled(); expect(h.snapshots()).toEqual([]);
  });

  it('proves only the actually accepted newer Clcr while retaining the immutable raw-main fence', async () => {
    const oldRenal = { version: 2, inputs: { fictionalResult: 'old' } };
    const newRenal = { version: 2, inputs: { fictionalResult: '' } };
    const applied = [];
    const h = restored({ prepare(value, source) {
      source.clcr = clone(oldRenal);
      value.persistence.readClcrSession = () => clone(newRenal);
      value.persistence.writeClcrSession = snapshot => { applied.push(clone(snapshot)); return true; };
    } });
    await vi.advanceTimersByTimeAsync(0);
    expect(h.api.getSaveReadiness().ready).toBe(true);
    expect(applied).toContainEqual(newRenal); expect(applied).not.toContainEqual(oldRenal);
    expect(h.main().clcr).toEqual(oldRenal); expect(h.writes).not.toHaveBeenCalled();
    expect((await h.save()).saved).toBe(true); expect(h.snapshots()[0].clcr).toEqual(newRenal);
    expect(h.writes).not.toHaveBeenCalled(); expect(h.main().clcr).toEqual(oldRenal);
    // The ordinary authorized writer can still establish a proof of its actual
    // current result; it retains the dedicated clear instead of reviving old.
    expect(h.write()).toBe(true); expect(h.main().clcr).toEqual(newRenal);
    expect((await h.save()).saved).toBe(true); expect(h.snapshots()[0].clcr).toEqual(newRenal);
  });

  it('preserves the actual accepted legacy history normalization without rewriting its raw carrier', async () => {
    const h = restored({ prepare(_value, source) {
      source.advanced.data.measurements.push({ ageMonths: 156, height: 158, weight: 46 });
    } });
    await vi.advanceTimersByTimeAsync(0);
    expect(h.api.getSaveReadiness().ready).toBe(true); expect(h.writes).not.toHaveBeenCalled();
    expect(h.win.advancedGrowthData.measurements).not.toContainEqual({ ageMonths: 156, height: 158, weight: 46 });
    expect((await h.save()).saved).toBe(true);
    expect(h.snapshots()[0].advanced.data).toEqual({ measurements: [h.source.advanced.data.measurements[0]] });
    expect(h.main()).toEqual(h.source); expect(h.writes).not.toHaveBeenCalled();
  });

  function restoredStart(options = {}) {
    return restored({ ...options, prepare(h, source) {
      source.bisphos = { indication: 'osteoporoza', drug: 'zomikos', doseNumber: 'maintenance' };
      source.doctor = { isDoctor: true, pwzNumber: 'fictional-license' };
      h.fields.set('intakePal', h.field('intakePal', '1.8'));
      h.fields.set('palFactor', h.field('palFactor', '1.8'));
      if (options.prepare) options.prepare(h, source);
    } });
  }

  describe('P14b — przyjęcie pomiaru z bazy przy zwykłym zapisie ze Startu', () => {
    const visit = { version: 1, patientId: PID, visitId: '00000000-0000-4000-8000-000000000001',
      origin: 'explicit', clinicalDateISO: '2026-06-17', createdAtISO: '2026-06-17T10:00:00.000Z' };
    const otherVisit = '00000000-0000-4000-8000-000000000002';
    const added = { uid: 'fictional-p14b', ageMonths: 90, height: 118, weight: 26, dateISO: '2020-12-17' };

    async function ordinarySave({ section = 'growthBasic', mounted = true, afterWrite } = {}) {
      const h = restoredStart({ prepare(value, source) {
        value.win.crypto = { randomUUID: () => otherVisit };
        loadBrowserScript('vilda_visit_context.js', value.win);
        value.win.__VILDA_HOME_GABINET_PREVIEW__ = true;
        source.visit = clone(visit);
      } });
      await vi.advanceTimersByTimeAsync(5);
      h.win.lastLoadedData = clone(h.source);
      h.fields.get('weight').value = '48';
      const basic = section === 'growthBasic', model = basic ? 'basicGrowthData' : 'advancedGrowthData';
      const row = value => {
        const height = h.field('height', value);
        return { height, setAttribute() {}, querySelector: selector => selector === '.adv-height' ? height : null };
      };
      const rows = h.source[section].data.measurements.map(item => row(item.height));
      if (mounted) {
        const table = { querySelectorAll: selector => {
          if (selector.startsWith('.measure-row[')) return []; // No therapy rows in this visit.
          return selector.startsWith('.measure-row') ? rows : rows.map(item => item.height);
        } };
        h.fields.set(basic ? 'basicGrowthMeasurements' : 'advMeasurements', table);
        h.win.vildaAppClearHtml = node => { if (node === table) rows.length = 0; };
      }
      h.win.addAdvMeasurementRow = () => rows.push(row(''));
      h.win.vildaRehydrateBasicGrowthFromState = vi.fn(({ data }) => {
        rows.splice(0, rows.length, ...data.measurements.map(item => row(item.height)));
      });
      const save = h.vault.savePatient.getMockImplementation();
      // Real savePatient amends the submitted payload before sealing it.
      // The next Save uses the ordinary mock, exposing its exact P14 options.
      h.vault.savePatient.mockImplementationOnce(async (payload, options) => {
        payload[section].data.measurements.unshift(clone(added));
        const result = await save(payload, options);
        afterWrite?.(h, rows);
        return Object.assign(result, { przyjeteZBazy: [{ gdzie: section, pomiar: clone(added) }] });
      });
      return { h, rows, model };
    }

    // P-WIEK-KOSTNY-ZAPIS: sejf zmienil w zapisie tylko wiek kostny wiersza i oddal go w przyjeteZBazy. Reszta to prawdziwy formularz.
    // Uprzaz przywraca szkic tylko w Free; odbudowa tabeli „advanced” to ten sam kod w PRO.
    it.each([['Free', 9.5, null], ['Free', null, 9.5], ['Free', 9.5, 9]])(
      '%s: przyjety sam wiek kostny (%s zamiast %s) trafia do formularza, a drugi zapis go nie cofa', async (tryb, wBazie, wFormularzu) => {
      const pole = v => ({ value: v == null ? '' : String(v) });
      const h = restoredStart({ prepare(value, source) {
        value.win.crypto = { randomUUID: () => otherVisit };
        loadBrowserScript('vilda_bone_age.js', value.win);
        loadBrowserScript('vilda_visit_context.js', value.win);
        value.win.__VILDA_HOME_GABINET_PREVIEW__ = true;
        source.visit = clone(visit);
        source.advanced.data.measurements = [{ uid: 'fictional-g19', ageMonths: 144, ageYears: 12, height: 151, weight: 41, dateISO: '2025-06-17', boneAgeYears: wFormularzu }];
      } });
      await vi.advanceTimersByTimeAsync(5);
      h.win.lastLoadedData = clone(h.source);
      h.fields.get('weight').value = '48';
      const wiersz = () => { const pola = {}; return { pola, dataset: {}, setAttribute() {}, querySelector: s => /^\.adv-(bone-age|height|weight|age-years|age-months)$/.test(s) ? pola[s] = pola[s] || pole('') : null }; };
      const rows = [wiersz()]; rows[0].querySelector('.adv-bone-age').value = wFormularzu == null ? '' : String(wFormularzu);
      const table = { querySelectorAll: s => s.startsWith('.measure-row[') ? [] : s.startsWith('.measure-row') ? rows : rows.flatMap(r => Object.values(r.pola)) };
      h.fields.set('advMeasurements', table);
      h.win.vildaAppClearHtml = node => { if (node === table) rows.length = 0; };
      h.win.addAdvMeasurementRow = () => rows.push(wiersz());
      const save = h.vault.savePatient.getMockImplementation();
      h.vault.savePatient.mockImplementationOnce(async (payload, options) => {
        payload.advanced.data.measurements[0].boneAgeYears = wBazie; // tak zmienia ladunek brama po „Przyjmij dane z bazy”
        const result = await save(payload, options);
        return Object.assign(result, { przyjeteZBazy: [{ gdzie: 'advanced', pomiar: clone(payload.advanced.data.measurements[0]) }] });
      });
      const pierwszy = await h.api.saveUserDataWithReceipt({ ...h.options });
      expect(pierwszy).toMatchObject({ saved: true, referenceVerified: true, acceptedHistory: true });
      expect(rows).toHaveLength(1);
      expect(String(rows[0].pola['.adv-bone-age'].value)).toBe(wBazie == null ? '' : String(wBazie)); // pole, ktore widzi lekarz
      for (const copy of [h.win.advancedGrowthData, h.win.lastLoadedData.advanced.data, h.main().advanced.data])
        expect(copy.measurements.map(r => [r.uid, r.height, r.boneAgeYears ?? null])).toEqual([['fictional-g19', 151, wBazie]]);
      h.fields.get('weight').value = '49';
      expect(await h.save()).toMatchObject({ saved: true, referenceVerified: true });
      const [ladunek, opcje] = h.vault.savePatient.mock.calls[1];
      expect(ladunek.advanced.data.measurements.map(r => r.boneAgeYears ?? null)).toEqual([wBazie]);
      expect(opcje.baselinePayload.advanced.data.measurements.map(r => r.boneAgeYears ?? null)).toEqual([wBazie]);
      expect(h.snapshots()[1].advanced.data.measurements[0].boneAgeYears ?? null).toBe(wBazie);
    });

    // P-PARA-POMIARU (K13): sejf zapisał przyjęty wiersz razem z kopią w „Spożyciu”. Formularz ma pokazać i zapisać tę samą parę.
    // O kopii decyduje prawdziwa funkcja sejfu, formularz tylko powtarza jej zmianę.
    describe('PRO: kopia przyjętego pomiaru w „Szacowanym spożyciu energii”', () => {
      const uid = 'fictional-pair', day = '2025-06-17';
      const measurement = { uid, ageMonths: 144, ageYears: 12, height: 151, weight: 41, dateISO: day };
      const other = { ageMonths: 120, ageYears: 10, months: 120, height: 141, weight: 33 };
      const facts = rows => rows.filter(row => row.uid === uid).map(row => [row.ageMonths, row.height, row.weight, row.dateISO ?? null]);
      const bare = ({ uid: _uid, dateISO: _day, ...row }) => row; // tak formularz zapisuje pomiar wizyty: bez identyfikatora i dnia
      const vaultCopies = kopieSejfu();
      const tableRow = (selectors, item, list) => {
        const values = item ? [Math.floor(item.ageMonths / 12), item.ageMonths % 12, item.height, item.weight] : ['', '', '', ''];
        const fields = Object.fromEntries(selectors.map((selector, i) => [selector, { value: String(values[i] ?? '') }]));
        const dataset = { ...item?.uid && { measurementUid: item.uid }, ...item?.dateISO && { measurementDate: item.dateISO }, ...item?.ghId && { ghId: item.ghId } };
        return { fields, dataset, querySelector: selector => fields[selector] || null, setAttribute(name, value) {
          dataset[name.slice(5).replace(/-(.)/g, (_, letter) => letter.toUpperCase())] = value;
        }, remove() { list.splice(list.indexOf(this), 1); } };
      };
      const growthFields = ['.adv-age-years', '.adv-age-months', '.adv-height', '.adv-weight'];
      const intakeFields = ['.intake-ageY', '.intake-ageM', '.intake-ht', '.intake-wt'];
      // Jak readIntakeRows z app.js: tylko pełne wiersze, od najmłodszego wieku.
      const calculatorRows = rows => rows.filter(({ fields }) => fields['.intake-ht'].value && fields['.intake-wt'].value).map(({ fields, dataset }) => {
        const [years, months, height, weight] = intakeFields.map(selector => Number(fields[selector].value));
        return { ageMonths: 12 * years + months, ageYears: years + months / 12, months: 12 * years + months, weight, height,
          ...(dataset.measurementUid ? { uid: dataset.measurementUid } : {}), ...(dataset.ghId ? { ghId: dataset.ghId } : {}),
          ...(dataset.measurementDate ? { dateISO: dataset.measurementDate } : {}) };
      }).sort((a, b) => a.months - b.months);

      async function pairedStart({ mounted = true, accepted = { weight: 41.6 }, copy = row => row, copies, growthRows = [measurement],
        foreign = [{ ...measurement, ...accepted }], gate, edit, failed = false, start = restoredStart, size = {}, replaced } = {}) {
        const intakes = copies || [other, copy({ months: 144, ...measurement })];
        const h = start({ prepare(value, source) {
          Object.assign(source.user, size);
          value.win.VildaGrowthMode = { free: () => false, pro: () => true, pending: () => false };
          value.win.VildaGrowthHistory = loadBrowserScript('vilda_vault.js', {}).VildaGrowthHistory;
          value.win.crypto = { randomUUID: () => otherVisit };
          loadBrowserScript('vilda_visit_context.js', value.win);
          value.win.__VILDA_HOME_GABINET_PREVIEW__ = true;
          source.visit = clone(visit);
          delete source.growthBasic;
          source.advanced.data.measurements = growthRows;
          source.intake.history = intakes;
        } });
        await vi.advanceTimersByTimeAsync(5);
        h.win.lastLoadedData = clone(h.source);
        h.win.intakeHistory = clone(intakes);
        h.win.advancedGrowthData = { measurements: clone(growthRows) };
        h.fields.get('weight').value = '48';
        const growth = [], intakeRows = [];
        for (const item of growthRows) growth.push(tableRow(growthFields, item, growth));
        for (const item of intakes) intakeRows.push(tableRow(intakeFields, item, intakeRows));
        const growthTable = { querySelectorAll: selector => selector.startsWith('.measure-row[') ? []
          : selector.startsWith('.measure-row') ? growth : growth.flatMap(row => Object.values(row.fields)) };
        h.fields.set('advMeasurements', growthTable);
        h.win.vildaAppClearHtml = node => { if (node === growthTable) growth.length = 0; };
        h.win.addAdvMeasurementRow = () => growth.push(tableRow(growthFields, null, growth));
        if (mounted) h.fields.set('intakeMeasurements', h.field('intakeMeasurements'));
        const query = h.win.document.querySelectorAll;
        h.win.document.querySelectorAll = selector => selector === '#advMeasurements .measure-row' ? growth
          : selector === '#intakeMeasurements .measure-row-intake' ? mounted ? intakeRows : [] : query(selector);
        // The native calculator reads its own rows.
        h.win.debouncedIntakeCalc = vi.fn();
        h.win.vildaFlushPendingIntakeForVisit = vi.fn(() => {
          if (!h.win.debouncedIntakeCalc.mock.calls.length) return true;
          h.win.intakeHistory = calculatorRows(intakeRows);
          h.win.intakeEstimatedKcalPerDay = 2222;
          return true;
        });
        const save = h.vault.savePatient.getMockImplementation();
        // Lekarz wybiera „Przyjmij dane z bazy” dla tych pomiarów.
        const accept = measurements => h.vault.savePatient.mockImplementationOnce(async (payload, options) => {
          // Jak w bramie zapisu: „zmieniony” niesie też wersję z formularza, którą zastępuje.
          const rows = payload.advanced.data.measurements;
          const items = clone(measurements).map(pomiar => ({ gdzie: 'advanced', rodzaj: 'zmieniony', pomiar,
            wZapisie: clone(rows.find(row => row.uid === (replaced || pomiar.uid))) }));
          vaultCopies(payload, items);
          for (const { pomiar, wZapisie } of items) rows[rows.findIndex(row => row.uid === wZapisie.uid)] = clone(pomiar);
          rows.sort((a, b) => a.ageMonths - b.ageMonths);
          gate?.(payload);
          if (failed) throw new Error('Fikcyjny błąd zapisu');
          // Prawdziwy sejf pyta o to tuż przed zapisem: wizyta ta sama, para zgodna (guardFirstVisitGrowth).
          if (options.firstVisit?.isCurrent() === false) throw new Error('Fikcyjna zmiana wizyty');
          const result = await save(payload, options);
          edit?.(h, intakeRows);
          return Object.assign(result, { przyjeteZBazy: items.map(({ gdzie, pomiar, kopia }) => ({ gdzie, pomiar: clone(pomiar), ...kopia && { kopia } })) });
        });
        accept(foreign);
        return { h, growth, intakeRows, accept };
      }

      it.each([
        ['masa', { weight: 41.6 }, [144, 151, 41.6, day]],
        ['wzrost, wiek i dzień', { height: 150.2, ageMonths: 143, ageYears: 143 / 12, months: 143, dateISO: '2025-05-17' }, [143, 150.2, 41, '2025-05-17']],
        ['masa bez dnia', { weight: 41.6, dateISO: undefined }, [144, 151, 41.6, null]],
        ['wiek ze zmianą kolejności', { ageMonths: 110, ageYears: 110 / 12, height: 136, weight: 30, dateISO: '2022-08-17' }, [110, 136, 30, '2022-08-17']],
      ])('%s: obie tabele, kalkulator, szkic i następny zapis mają przyjęte wartości', async (_name, accepted, expected) => {
        const { h, growth, intakeRows } = await pairedStart({ accepted });
        expect(await h.save()).toMatchObject({ saved: true, referenceVerified: true, acceptedHistory: true });
        const shown = [String(Math.floor(expected[0] / 12)), String(expected[0] % 12), String(expected[1]), String(expected[2])];
        for (const row of [growth[0], intakeRows.find(item => item.dataset.measurementUid === uid)]) {
          expect(Object.values(row.fields).map(field => String(field.value))).toEqual(shown);
          expect(row.dataset.measurementDate ?? null).toBe(expected[3]);
        }
        expect(facts(h.win.intakeHistory)).toEqual([expected]);
        expect(h.main().intake.history.map(row => row.ageMonths)).toEqual([120, expected[0]].sort((a, b) => a - b));
        for (const copy of [h.main(), h.win.lastLoadedData]) {
          expect(facts(copy.intake.history)).toEqual([expected]);
          expect(facts(copy.advanced.data.measurements)).toEqual([expected]);
        }
        expect(h.main().intake.estKcalPerDay).toBe(2222); // przeliczone z przyjętych wartości
        expect(h.main().intake.history.find(row => !row.uid)).toMatchObject(other);
        h.fields.get('weight').value = '49';
        expect(await h.save()).toMatchObject({ saved: true, referenceVerified: true });
        const [second, options] = h.vault.savePatient.mock.calls[1];
        for (const copy of [second, options.baselinePayload]) {
          expect(facts(copy.intake.history)).toEqual([expected]);
          expect(facts(copy.advanced.data.measurements)).toEqual([expected]);
        }
      });

      // P-WIEK-KOSTNY-ODCZYT: badanie przyjętego pomiaru idzie za nim już w zapisie (MeasurementStudyAccept w sejfie). Otwarty
      // formularz i szkic strony bez tabeli biorą je stamtąd, więc następny zapis nie przywraca dawnego.
      it.each([
        ['wyczyszczone, formularz z tabelą', true, null], ['przeniesione, formularz z tabelą', true, 132],
        ['wyczyszczone, strona bez tabeli', false, null], ['przeniesione, strona bez tabeli', false, 132],
      ])('badanie przyjętego pomiaru %s', async (_name, table, month) => {
        const study = at => at === null ? null : { years: 9, atAgeMonths: at, dateISO: null, source: 'measured' };
        const context = last => ({ version: 1, current: null, last }), before = study(144), after = study(month);
        const set = (advanced, last) => { Object.assign(advanced, { boneAgeYears: null, boneAgeContext: context(last) });
          Object.assign(advanced.data, { boneAgeContext: context(last), boneAgeMonths: last ? 108 : null }); };
        const { h } = await pairedStart({ gate: payload => {
          expect(payload.advanced.boneAgeContext.last).toEqual(before);
          set(payload.advanced, after);
        }, start: options => restoredStart({ prepare(value, source) {
          options.prepare(value, source);
          loadBrowserScript('vilda_tempo_wzrastania.js', value.win);
          loadBrowserScript('vilda_bone_age.js', value.win);
          set(source.advanced, before);
        } }) });
        h.win.vildaBoneAgeContext = context(before);
        if (table) h.fields.set('advBoneAge', h.field('advBoneAge')); // tabela i pole wieku kostnego stoją zawsze razem
        else h.fields.delete('advMeasurements');
        expect(await h.save()).toMatchObject({ saved: true, referenceVerified: true, acceptedHistory: true });
        for (const copy of [h.main(), h.win.lastLoadedData, h.snapshots()[0]]) {
          expect(copy.advanced.boneAgeContext).toEqual(context(after));
          expect(copy.advanced.data).toMatchObject({ boneAgeContext: context(after), boneAgeMonths: after ? 108 : null });
        }
        h.fields.get('weight').value = '49';
        expect(await h.save()).toMatchObject({ saved: true, referenceVerified: true });
        expect(h.vault.savePatient.mock.calls[1][0].advanced.boneAgeContext).toEqual(context(after));
      });
      // P-BRAMA-WIEK-DZIEN: dawny pomiar dostał identyfikator w obu oknach, w każdym inny. Zostaje ten z bazy.
      it('przyjęty pomiar z innym identyfikatorem: kopia w „Spożyciu” ma ten sam, także w następnym zapisie', async () => {
        const next = 'fictional-elsewhere', { h, intakeRows } = await pairedStart({ accepted: { uid: next }, replaced: uid });
        expect(await h.save()).toMatchObject({ saved: true, referenceVerified: true, acceptedHistory: true });
        expect(intakeRows.map(row => row.dataset.measurementUid)).toEqual([undefined, next]);
        const paired = payload => [payload.advanced.data.measurements, payload.intake.history.filter(row => row.uid)].map(rows => rows.map(row => row.uid));
        expect(h.win.intakeHistory.filter(row => row.uid).map(row => row.uid)).toEqual([next]);
        expect(paired(h.main())).toEqual([[next], [next]]);
        expect(await h.save()).toMatchObject({ saved: true, referenceVerified: true });
        expect(h.snapshots().map(paired)).toEqual([[[next], [next]], [[next], [next]]]);
      });

      // K13: Karta na drugim urządzeniu zmieniła pomiar i jego kopię bez identyfikatora.
      it('kopia bez identyfikatora: tabela, kalkulator, szkic i następny zapis mają nową masę, a wiersz nie dostaje identyfikatora ani dnia', async () => {
        const { h, growth, intakeRows } = await pairedStart({ copy: bare }), expected = { months: 144, ...bare(measurement), weight: 41.6 };
        expect(await h.save()).toMatchObject({ saved: true, referenceVerified: true, acceptedHistory: true });
        expect(growth[0].fields['.adv-weight'].value).toBe('41.6');
        expect(Object.values(intakeRows[1].fields).map(field => String(field.value))).toEqual(['12', '0', '151', '41.6']);
        expect(intakeRows[1].dataset).toEqual({});
        for (const list of [h.win.intakeHistory, h.main().intake.history, h.win.lastLoadedData.intake.history])
          expect(list).toEqual([other, expected]);
        h.fields.get('weight').value = '49';
        expect(await h.save()).toMatchObject({ saved: true, referenceVerified: true });
        const [second, options] = h.vault.savePatient.mock.calls[1];
        for (const copy of [second, options.baselinePayload]) {
          expect(copy.intake.history).toEqual([other, expected]);
          expect(facts(copy.advanced.data.measurements)).toEqual([[144, 151, 41.6, day]]);
        }
      });

      it.each([
        ['kopia z identyfikatorem, obok wiersz bez identyfikatora i dnia', row => row, bare],
        ['kopia z identyfikatorem, obok wiersz z tym samym dniem', row => row, ({ uid: _uid, ...row }) => row],
      ])('dwa równe wiersze w „Spożyciu” (%s): zmienia się tylko kopia, a następny zapis przechodzi', async (_name, copy, next) => {
        const four = { months: 144, ...measurement }, key = row => [row.uid ?? null, row.dateISO ?? null, Number(row.weight)];
        const { h, intakeRows } = await pairedStart({ copies: [other, copy(four), next(four)] });
        const expected = [key(other), key({ ...copy(four), weight: 41.6 }), key(next(four))];
        expect(await h.save()).toMatchObject({ saved: true, referenceVerified: true, acceptedHistory: true });
        expect(intakeRows.map(row => String(row.fields['.intake-wt'].value))).toEqual(['33', '41.6', '41']);
        for (const list of [h.win.intakeHistory, h.main().intake.history]) expect(list.map(key)).toEqual(expected);
        h.fields.get('weight').value = '49';
        expect(await h.save()).toMatchObject({ saved: true, referenceVerified: true });
        expect(h.vault.savePatient.mock.calls[1][0].intake.history.map(key)).toEqual(expected);
      });

      it.each([['bez identyfikatora', bare], ['z tym samym identyfikatorem', row => row]])('zablokowany wiersz dzisiejszego pomiaru o tych samych liczbach zostaje (%s)', async (_name, copy) => {
        const { h, intakeRows } = await pairedStart({ copy, edit: (_h, rows) => rows.push({ ...rows[1], dataset: { ...rows[1].dataset, locked: 'true' },
          fields: Object.fromEntries(Object.entries(rows[1].fields).map(([key, field]) => [key, { ...field }])) }) });
        expect(await h.save()).toMatchObject({ saved: true, referenceVerified: true });
        expect(intakeRows.map(row => String(row.fields['.intake-wt'].value))).toEqual(['33', '41.6', '41']);
      });

      // Dzisiejszy pomiar wizyty też stoi w „Spożyciu” (zablokowany wiersz) i może mieć dawne wartości poprawionego.
      it('dzisiejszy pomiar równy dawnemu: zmienia się tylko kopia przyjętego, a następny zapis jej nie cofa', async () => {
        const four = { months: 144, ...bare(measurement) }, weights = list => list.map(row => Number(row.weight));
        const { h, intakeRows } = await pairedStart({ copies: [four, four] });
        intakeRows[1].dataset.locked = 'true';
        Object.entries({ age: '12', ageMonths: '0', height: '151', weight: '41' }).forEach(([id, value]) => { h.fields.get(id).value = value; });
        expect(await h.save()).toMatchObject({ saved: true, referenceVerified: true });
        expect(weights(h.snapshots()[0].intake.history).sort()).toEqual([41, 41.6]);
        expect(intakeRows.map(row => String(row.fields['.intake-wt'].value))).toEqual(['41.6', '41']);
        for (const list of [h.win.intakeHistory, h.main().intake.history]) expect(weights(list).sort()).toEqual([41, 41.6]);
        expect(await h.save()).toMatchObject({ saved: true, referenceVerified: true });
        expect(weights(h.snapshots()[1].intake.history).sort()).toEqual([41, 41.6]);
      });

      // DocPro porównuje kalkulator z historią, którą odtworzył. Ta kopia nie ma tabeli i może mieć dwa równe wiersze.
      it('odtworzona historia DocPro z dwoma równymi wierszami: jeden dostaje przyjętą masę, drugi zostaje', () => {
        const { restoreAcceptedIntakeCopies } = funkcjeFormularza(['restoreAcceptedIntakeCopies']);
        const four = { months: 144, ...bare(measurement) }, view = { intakeHistory: [other, clone(four), clone(four)] };
        const item = { gdzie: 'advanced', pomiar: { ...measurement, weight: 41.6 }, kopia: { wiersz: measurement, przed: four, po: { ...four, weight: 41.6 } } };
        restoreAcceptedIntakeCopies(view, [item]);
        expect(view.intakeHistory.map(row => row.weight).sort()).toEqual([33, 41, 41.6]);
        restoreAcceptedIntakeCopies(view, [{ ...item, kopia: { ...item.kopia, przed: { ...four, weight: 40 } } }]);
        expect(view.intakeHistory.map(row => row.weight).sort()).toEqual([33, 41, 41.6]);
      });

      // Wpisana masa czyści ostatni wynik kalkulatora do czasu przeliczenia. O kopii decyduje wtedy tabela.
      it.each([['z identyfikatorem', row => row], ['bez identyfikatora', bare]])('masa bieżąca wpisana w trakcie zapisu, kopia %s: formularz i następny zapis mają przyjętą wartość', async (_name, copy) => {
        const { h, intakeRows } = await pairedStart({ copy, edit(form) {
          form.win.intakeHistory = null; form.fields.get('weight').value = '48.5'; form.win.debouncedIntakeCalc();
        } });
        const weights = list => list.map(row => Number(row.weight));
        expect(await h.save()).toMatchObject({ saved: true });
        expect(intakeRows.map(row => String(row.fields['.intake-wt'].value))).toEqual(['33', '41.6']);
        expect(weights(h.win.intakeHistory)).toEqual([33, 41.6]);
        expect(await h.save()).toMatchObject({ saved: true, referenceVerified: true });
        expect(h.snapshots()[1].user.weight).toBe(48.5);
        expect(weights(h.snapshots()[1].intake.history)).toEqual([33, 41.6]);
        expect(facts(h.snapshots()[1].advanced.data.measurements)).toEqual([[144, 151, 41.6, day]]);
      });

      it('dwa przyjęte pomiary, z których jeden dostaje dawne wartości drugiego: każda kopia idzie za swoim', async () => {
        const earlier = { uid: 'fictional-earlier', ageMonths: 138, ageYears: 11.5, height: 148, weight: 38, dateISO: '2024-12-17' };
        const rows = [earlier, measurement].map(row => ({ months: row.ageMonths, ...bare(row) }));
        const { h, intakeRows } = await pairedStart({ copies: rows, growthRows: [earlier, measurement], foreign: [
          { ...earlier, ageMonths: 144, ageYears: 12, height: 151, weight: 41 }, { ...measurement, ageMonths: 150, ageYears: 12.5, height: 154, weight: 44 }] });
        expect(await h.save()).toMatchObject({ saved: true, referenceVerified: true });
        const numbers = list => list.map(row => [row.ageMonths, row.height, row.weight]), expected = [[144, 151, 41], [150, 154, 44]];
        expect(numbers(h.snapshots()[0].intake.history)).toEqual(expected);
        expect(numbers(h.win.intakeHistory)).toEqual(expected);
        expect(intakeRows.map(row => Object.values(row.fields).map(field => String(field.value)))).toEqual([['12', '0', '151', '41'], ['12', '6', '154', '44']]);
      });

      it.each([['masę', 'weight'], ['wzrost', 'height']])('pomiar, który stracił %s, znika z tabeli „Spożycia”, a zostaje we „Wzrastaniu”', async (_name, field) => {
        const { h, growth, intakeRows } = await pairedStart({ accepted: { [field]: null } });
        expect(await h.save()).toMatchObject({ saved: true, referenceVerified: true });
        expect(growth[0].fields['.adv-' + field].value).toBe('');
        expect(intakeRows.map(row => row.dataset.measurementUid)).toEqual([undefined]);
        expect(facts(h.main().intake.history)).toEqual([]);
        expect(await h.save()).toMatchObject({ saved: true, referenceVerified: true });
        expect(h.snapshots()[1].advanced.data.measurements).toMatchObject([{ uid, [field]: null }]);
        expect(facts(h.snapshots()[1].intake.history)).toEqual([]);
      });

      it.each([
        ['wiek ze zmianą kolejności', { ageMonths: 110, ageYears: 110 / 12, height: 136, weight: 30, dateISO: '2022-08-17' }], ['brak masy', { weight: null }],
      ])('%s: po przyjęciu wizyta jest „zapisana”, a zmiana masy ją odróżnia', async (_name, accepted) => {
        const { h } = await pairedStart({ accepted });
        Object.assign(h.win, { setTimeout, clearTimeout });
        h.win.document.readyState = 'complete';
        loadBrowserScript('vilda_save_status_indicator.js', h.win);
        const status = () => h.win.VildaSaveStatusIndicator.getCurrentDecision();
        expect(await h.save()).toMatchObject({ saved: true, referenceVerified: true, acceptedHistory: true });
        await vi.advanceTimersByTimeAsync(1000);
        expect(status()).toMatchObject({ ready: true, state: 'saved' });
        h.fields.get('weight').value = '49';
        expect(status()).toMatchObject({ ready: true, state: 'dirty' });
      });

      // Drugie okno poprawia pomiar jeszcze raz albo przywraca pierwszą wartość.
      it.each([41.8, 41])('kolejne przyjęcie tego samego pomiaru (%s kg): tabela i zapis mają ostatnią wartość', async weight => {
        const { h, intakeRows, accept } = await pairedStart(), expected = [[144, 151, weight, day]];
        expect(await h.save()).toMatchObject({ saved: true, acceptedHistory: true });
        accept([{ ...measurement, weight }]);
        expect(await h.save()).toMatchObject({ saved: true, referenceVerified: true, acceptedHistory: true });
        expect(String(intakeRows[1].fields['.intake-wt'].value)).toBe(String(weight));
        expect(await h.save()).toMatchObject({ saved: true, referenceVerified: true });
        for (const payload of [h.main(), h.snapshots()[2]])
          expect([payload.advanced.data.measurements, payload.intake.history].map(facts)).toEqual([expected, expected]);
      });

      // Nic nie jest wybierane po cichu: różne wartości zatrzymują następny zapis.
      it.each([
        ['wiersz poprawiony w trakcie zapisu', { edit(form, rows) { rows[1].fields['.intake-wt'].value = '42'; form.win.intakeHistory[1].weight = 42; } }, 42],
        ['przyjęty pomiar nie ma wieku, więc sejf nie wskazał kopii', { accepted: { weight: 41.6, ageMonths: undefined, ageYears: undefined } }, 41],
      ])('%s: „Spożycie” zostaje, a następny zapis odmawia', async (_name, options, weight) => {
        const { h, intakeRows } = await pairedStart(options);
        expect(await h.save()).toMatchObject({ saved: true });
        expect(intakeRows[1].fields['.intake-wt'].value).toBe(String(weight));
        expect(facts(h.win.intakeHistory)).toEqual([[144, 151, weight, day]]);
        expect((await h.save())?.saved).not.toBe(true);
        expect(h.snapshots()).toHaveLength(1);
      });

      it('strona bez tabeli „Spożycia” przenosi zapisaną historię do szkicu wizyty', async () => {
        const { h } = await pairedStart({ mounted: false });
        expect(await h.save()).toMatchObject({ saved: true, referenceVerified: true });
        expect(h.win.debouncedIntakeCalc).not.toHaveBeenCalled();
        expect(facts(h.main().intake.history)).toEqual([[144, 151, 41.6, day]]);
        expect(h.main().intake.estKcalPerDay).toBeNull(); // bez dawnego wyniku, tak jak w zapisie
        h.fields.get('weight').value = '49';
        expect(h.write()).toBe(true);
        expect(facts(h.main().intake.history)).toEqual([[144, 151, 41.6, day]]);
        expect(await h.save()).toMatchObject({ saved: true, referenceVerified: true });
        expect(facts(h.snapshots()[1].intake.history)).toEqual([[144, 151, 41.6, day]]);
      });

      it.each([
        ['sejf zostawił kopię bez zmian, bo ma inny dzień', { copy: row => ({ ...bare(row), dateISO: '2025-06-18' }) }, '41'],
        ['sejf zostawił kopię bez zmian, bo ma inną masę', { copy: row => ({ ...bare(row), weight: 40.5 }) }, '40.5'],
        ['lekarz zmienił kopię bez identyfikatora w trakcie zapisu', { copy: bare, edit: (_h, rows) => { rows[1].fields['.intake-wt'].value = '42'; } }, '42'],
        ['lekarz zmienił ją w trakcie zapisu', { edit: (_h, rows) => { rows[1].fields['.intake-wt'].value = '42'; } }, '42'],
        ['sejf nie wie, który z dwóch wierszy jest kopią: drugi ma inny dzień', { copies: [other, { months: 144, ...bare(measurement) },
          { months: 144, ...bare(measurement), dateISO: '2025-06-20' }] }, '41'],
        ['lekarz usunął jej dzień w trakcie zapisu', { edit: (_h, rows) => { delete rows[1].dataset.measurementDate; } }, '41'],
        ['wiersz stał się lustrem punktu GH', { edit: (_h, rows) => { rows[1].dataset.ghId = 'fictional-gh'; } }, '41'],
        ['lekarz wpisał w trakcie zapisu drugi taki sam pomiar', { copy: bare, edit: (_h, rows) => {
          for (const [key, field] of Object.entries(rows[1].fields)) rows[0].fields[key].value = field.value; } }, '41'],
      ])('nie rusza wiersza „Spożycia”: %s', async (_name, options, weight) => {
        const { h, intakeRows } = await pairedStart(options);
        expect(await h.save()).toMatchObject({ saved: true, referenceVerified: true });
        expect(intakeRows[1].fields['.intake-wt'].value).toBe(weight);
        expect(h.win.debouncedIntakeCalc).not.toHaveBeenCalled();
      });

      // DocPro nie ma tabeli „Spożycia”. Bierze je z kalkulatora ukrytego Startu, który po przyjęciu też ma nową wartość.
      // Udawane są okno Startu i kontekst wizyty. Lista kalkulatora, decyzja sejfu i zapis DocPro są prawdziwe.
      describe('DocPro przy ukrytym Starcie', () => {
        const sources = ['odtworzona sesja', 'wczytana karta'], foreignVisit = '00000000-0000-4000-8000-000000000003', foreignPatient = 'fikcyjny-inny-pacjent';
        const pair = payload => [facts(payload.advanced.data.measurements), facts(payload.intake?.history || [])];
        const ready = (h, visitId = visit.visitId) => h.api.prepareWorkingVisitIntake(PID, visitId);

        async function pairedDocPro({ source = 'odtworzona sesja', during, ...options } = {}) {
          const { h, accept, growth: ownGrowth } = await pairedStart({ mounted: false, start: restored, growthRows: [other, measurement], edit: () => during && during(docpro), ...options });
          if (source === 'wczytana karta') { h.api.applyLoadedData(clone(h.source), h.options); h.setFields(); h.win.lastLoadedData = clone(h.source); }
          const state = { mode: 'new', visitId: visit.visitId, date: visit.clinicalDateISO, snapshotId: null, revision: null };
          const growth = [], intakeRows = [], field = id => h.fields.get(id), docpro = { h, accept, state, growth, intakeRows, opened: clone(visit), current: true };
          for (const item of h.source.advanced.data.measurements) growth.push(tableRow(growthFields, item, growth));
          for (const item of h.source.intake.history) intakeRows.push(tableRow(intakeFields, item, intakeRows));
          let archive = null, pending = false;
          // Powłoka przepisuje pola DocPro do Startu, a kalkulator dopisuje z nich dzisiejszy pomiar.
          const today = () => {
            const [age, months, height, weight] = ['age', 'ageMonths', 'height', 'weight'].map(id => Number(field(id).value));
            return height && weight ? [{ ageMonths: 12 * age + months, ageYears: age + months / 12, months: 12 * age + months, height, weight }] : [];
          };
          const home = docpro.home = { VildaGrowthMode: h.win.VildaGrowthMode, VildaVisitContext: { capture: () => docpro.opened },
            VildaDataImportExport: { isMainSessionRestorePending: () => false }, VildaDobAge: { restorePending: () => false },
            document: {
              getElementById: id => ['sex', 'age', 'ageMonths', 'height', 'weight'].includes(id) ? field(id)
                : ({ intakePal: { value: '1.8' }, intakeMeasurements: {}, intakeResults: {} })[id] || null,
              querySelectorAll: selector => ({ '#advMeasurements .measure-row': growth, '#intakeMeasurements .measure-row-intake': intakeRows })[selector] || [],
            },
            ghTherapyPoints: [], readIntakeRows: () => [...calculatorRows(intakeRows), ...today()],
            vildaReleaseGrowthHistoryCopy: vi.fn(), debouncedIntakeCalc: vi.fn(() => { pending = true; }),
            vildaFlushPendingIntakeForVisit() { if (pending) calculate(); return true; } };
          loadBrowserScript('vilda_estimated_intake_runtime.js', home);
          function calculate() {
            home.intakeHistory = home.VildaEstimatedIntakeRuntime.buildEstimatedIntakeWindowHistory(home.readIntakeRows());
            home.intakeEstimatedKcalPerDay = home.debouncedIntakeCalc.mock.calls.length ? 2222 : 2160;
            pending = false;
          }
          calculate();
          const encounter = { canSave: () => true, state: () => state, manualSaveReason: () => null, optionalField: () => true,
            sourceVersion: () => ({ patientId: PID }), revisionTarget: () => null, captureReceipt: () => () => true, archivedIntakeForVisit: () => clone(archive),
            saved(_patientId, snapshotId, _visitId, _revision, payload) { Object.assign(state, { snapshotId, revision: 0 }); archive = clone(payload.intake.history); } };
          Object.assign(h.win, { VildaDocproStatePersistence: {},
            frameElement: { title: 'DocPro', classList: { contains: name => name === 'app-pane' }, matches: () => false },
            parent: { document: h.win.document, VildaShell: { captureHomeVisitWriter: () => ({ home, encounter, isCurrent: () => docpro.current, receiptCurrent: () => true }) } } });
          h.win.location.pathname = '/docpro.html';
          h.vault.visitContentDigest = async () => 'fikcyjny-skrot';
          return Object.assign(docpro, {
            measure(height, weight) { field('height').value = String(height ?? ''); field('weight').value = String(weight ?? ''); calculate(); },
            // Te same pomiary w obu tabelach Startu, po poprawce lekarza albo wczytaniu.
            start(measurements) {
              for (const [rows, fields] of [[growth, growthFields], [intakeRows, intakeFields]]) rows.splice(0, rows.length, ...measurements.map(item => tableRow(fields, item, rows)));
              calculate();
            },
            // Lekarz zmienia pomiar w tabeli „Wzrastania” DocPro.
            correct(measurements) {
              h.win.advancedGrowthData = { ...h.win.advancedGrowthData, measurements: clone(measurements) };
              ownGrowth.splice(0, ownGrowth.length, ...measurements.map(item => tableRow(growthFields, item, ownGrowth)));
            },
            shown: () => [growth, intakeRows].map(rows => rows.filter(row => row.dataset.measurementUid === uid)
              .map(row => [...Object.values(row.fields).map(item => String(item.value)), row.dataset.measurementDate ?? null])),
            async back(change) {
              if (change) h.replaceMain(change(h.main()));
              h.api.initMainSessionPersistence({ ...h.options, applyLoadedData: (value, more) => h.api.applyLoadedData(value, { ...h.options, ...more }) });
              expect(h.win.vildaSession.restore()).toBe(true);
              await vi.advanceTimersByTimeAsync(5);
            },
          });
        }
        const accepted = async h => expect(await h.save()).toMatchObject({ saved: true, referenceVerified: true, acceptedHistory: true });
        const saved = async h => expect(await h.save()).toMatchObject({ saved: true, referenceVerified: true });
        const cells = ([age, height, weight, date]) => [String(Math.floor(age / 12)), String(age % 12), String(height ?? ''), String(weight ?? ''), date];

        it.each(sources.flatMap(source => [
          ['masa', { weight: 41.6 }, [144, 151, 41.6, day]],
          ['wzrost i dzień', { height: 152, dateISO: '2025-06-19' }, [144, 152, 41, '2025-06-19']],
          ['wiek ze zmianą kolejności', { ageMonths: 110, ageYears: 110 / 12, height: 136, weight: 30, dateISO: '2022-08-17' }, [110, 136, 30, '2022-08-17']],
          ['brak masy', { weight: null }, [144, 151, null, day]],
          ['brak wzrostu', { height: null }, [144, null, 41, day]],
        ].map(item => [source, ...item])))('%s, %s: ukryty Start, autozapis i następny zapis mają przyjęty pomiar', async (source, _name, change, expected) => {
          const docpro = await pairedDocPro({ source, accepted: change }), { h, home } = docpro;
          const copy = expected[1] && expected[2] ? [expected] : [];
          await accepted(h);
          expect(docpro.shown()).toEqual([[cells(expected)], copy.map(cells)]);
          expect(facts(home.intakeHistory)).toEqual(copy);
          expect(home.vildaReleaseGrowthHistoryCopy.mock.calls).toEqual(copy.length ? [] : [[docpro.growth[1]]]); // usunięta kopia nie zostaje w parze
          expect(pair(h.main())).toEqual([[expected], copy]);
          docpro.measure(158, 49);
          expect(ready(h)).toBe(true);
          expect(h.write()).toBe(true);
          await saved(h);
          for (const payload of [h.main(), h.snapshots()[1]]) {
            expect(pair(payload)).toEqual([[expected], copy]);
            expect(payload.user.weight).toBe(49);
            for (const rows of [payload.advanced.data.measurements, payload.intake.history]) {
              const ages = rows.map(row => row.ageMonths);
              expect(ages).toEqual([...ages].sort((a, b) => a - b));
            }
          }
          expect(h.snapshots()[1].intake.estKcalPerDay).toBe(2222);
        });

        // Drugie okno poprawia pomiar jeszcze raz albo przywraca pierwszą wartość.
        it.each(sources.flatMap(source => [[source, 41.8], [source, 41]]))('%s: kolejne przyjęcie tego samego pomiaru (%s kg) idzie od poprzednio przyjętej wartości', async (source, weight) => {
          const docpro = await pairedDocPro({ source }), { h } = docpro, expected = [144, 151, weight, day];
          await accepted(h);
          docpro.accept([{ ...measurement, weight }]);
          await accepted(h);
          expect(docpro.shown()).toEqual([[cells(expected)], [cells(expected)]]);
          expect(h.write()).toBe(true);
          await saved(h);
          for (const payload of [h.main(), h.snapshots()[2]]) expect(pair(payload)).toEqual([[expected], [expected]]);
        });

        // „Spożycie” poprawia się tylko w Gabinecie, więc zapis odsyła tam każdą poprawkę tego pomiaru z DocPro, także bez przyjęcia.
        it.each(sources)('%s: świadomy powrót do dawnej wartości w DocPro nie jest cofany, a po tej samej zmianie w Gabinecie zapis ją ma', async source => {
          const docpro = await pairedDocPro({ source }), { h } = docpro, former = facts([measurement]);
          await accepted(h);
          docpro.correct([other, measurement]);
          expect(h.write()).toBe(true);
          expect(facts(h.main().advanced.data.measurements)).toEqual(former);
          expect((await h.save())?.saved).not.toBe(true);
          expect(h.snapshots()).toHaveLength(1);
          docpro.start([other, measurement]);
          await docpro.back(main => { Object.assign(main.intake.history.find(row => row.uid === uid), measurement); return main; });
          docpro.measure(158, 48);
          await saved(h);
          expect(pair(h.snapshots()[1])).toEqual([former, former]);
        });

        it.each(sources)('%s: pomiar usunięty w DocPro po przyjęciu nie wraca do „Wzrastania”, a do „Spożycia” nie wraca dawna wartość', async source => {
          const docpro = await pairedDocPro({ source }), { h } = docpro;
          await accepted(h);
          docpro.correct([other]);
          expect(h.write()).toBe(true);
          await saved(h);
          for (const payload of [h.main(), h.snapshots()[1]]) expect(pair(payload)).toEqual([[], [[144, 151, 41.6, day]]]);
        });

        it('wizyta bez wpisanych wymiarów: przyjęta kopia zachowuje swoje pochodzenie', async () => {
          const origin = { visitId: 'fikc-wizyta-dawna', snapshotId: 'fikc-zapis-dawny' };
          const docpro = await pairedDocPro({ size: { height: null, weight: null }, copy: row => ({ ...row, ...origin }) }), { h } = docpro;
          docpro.measure(null, null);
          await accepted(h);
          expect(h.write()).toBe(true);
          await saved(h);
          for (const payload of [h.main(), ...h.snapshots()])
            expect(payload.intake.history).toEqual([other, { months: 144, ...measurement, weight: 41.6, ...origin }]);
        });

        // Powrót z innego narzędzia odtwarza sesję wizyty w DocPro, a ukryty Start zostaje, jaki był.
        it.each([['masa', { weight: 41.6 }], ['brak masy', { weight: null }]])('%s: powrót do DocPro z innego narzędzia zachowuje przyjęty pomiar', async (_name, change) => {
          const docpro = await pairedDocPro({ accepted: change }), { h } = docpro;
          const row = [144, 151, change.weight, day], expected = [[row], change.weight ? [row] : []];
          await accepted(h);
          for (const weight of [49, 50]) {
            expect(h.write()).toBe(true);
            await docpro.back();
            docpro.measure(158, weight);
            expect(ready(h)).toBe(true);
            await saved(h);
            expect(h.snapshots().at(-1).user.weight).toBe(weight);
            for (const payload of [h.main(), h.snapshots().at(-1)]) expect(pair(payload)).toEqual(expected);
          }
        });

        // Przyjęcie zmienia tylko ten Start, który pokazuje tę samą wizytę tej samej osoby.
        const free = { free: () => true, pro: () => false, pending: () => false };
        it.each([
          ['Start pokazuje inną wizytę', docpro => { docpro.opened.visitId = foreignVisit; }, true],
          ['Start pokazuje innego pacjenta', docpro => { docpro.opened.patientId = foreignPatient; }, true],
          ['DocPro straciło prawo do Startu', docpro => { docpro.current = false; }, true],
          ['zmiana konta', ({ h }) => h.changeAccount()],
          ['ponowne logowanie', ({ h }) => h.rotateSession()],
          ['zmiana pacjenta w DocPro', ({ h }) => h.storage.set('vildaCurrentPatientId', foreignPatient)],
          ['zmiana wizyty w DocPro', ({ h }) => h.win.VildaVisitContext.load({ visit: { ...visit, visitId: foreignVisit } })],
          ['utrata PRO', ({ h }) => { h.win.VildaGrowthMode = free; }],
        ])('%s w trakcie zapisu: ukryty Start nie dostaje przyjętej wartości', async (_name, during, kept = false) => {
          const docpro = await pairedDocPro({ during }), { h, home } = docpro;
          docpro.measure(158, 48);
          const before = clone([docpro.shown(), home.intakeHistory]), former = pair(h.main());
          expect((await h.save()).acceptedHistory === true).toBe(kept);
          expect(h.snapshots()).toHaveLength(1);
          expect([docpro.shown(), home.intakeHistory]).toEqual(before);
          expect(home.debouncedIntakeCalc).not.toHaveBeenCalled();
          // Szkic zmienia się tylko wtedy, gdy DocPro nadal ma tę samą wizytę.
          expect(pair(h.main())).toEqual(kept ? [[[144, 151, 41.6, day]], [[144, 151, 41.6, day]]] : former);
        });

        const point = { ...measurement, ghId: 'fikc-punkt' }, heavier = { ...measurement, weight: 43 };
        it.each([
          ['w trakcie zapisu', 'inną wartość', [heavier]], ['w trakcie zapisu', 'punkt GH', [point]], ['w trakcie zapisu', 'dwa takie wiersze', [measurement, measurement]],
          ['po przyjęciu', 'inną wartość', [heavier]], ['po przyjęciu', 'punkt GH', [point]], ['po przyjęciu', 'powtórzony identyfikator', [measurement, heavier]],
        ])('%s ukryty Start ma %s: wiersze zostają, a następny zapis wymaga sprawdzenia', async (when, _name, rows) => {
          const change = docpro => docpro.start([other, ...rows]), left = Array.from({ length: 2 }, () => rows.flatMap(row => facts([row])).map(cells));
          const docpro = await pairedDocPro({ during: when === 'w trakcie zapisu' && change }), { h } = docpro;
          await accepted(h);
          if (when === 'po przyjęciu') change(docpro);
          h.write();
          expect(pair(h.main())).toEqual([[[144, 151, 41.6, day]], [[144, 151, 41.6, day]]]);
          expect((await h.save())?.saved).not.toBe(true);
          expect(h.snapshots()).toHaveLength(1);
          expect(docpro.shown()).toEqual(left);
        });

        // Po każdej z tych zmian DocPro i karta są zgodne, a Start wczytał dawną wartość. Zapis czeka, nikt jej po cichu nie zamienia.
        it.each(sources.flatMap(source => [
          ['inne konto', ({ h }) => h.changeAccount()],
          ['wylogowanie i ponowne logowanie', ({ h }) => h.rotateSession()],
          ['inny pacjent', ({ h }) => h.storage.set('vildaCurrentPatientId', foreignPatient)],
          ['inna wizyta tego pacjenta', ({ h, opened, state }) => {
            h.win.lastLoadedData.visit.visitId = opened.visitId = state.visitId = foreignVisit; h.win.VildaVisitContext.load({ visit: opened });
          }],
          ['przejście przez inną wizytę i powrót', async ({ opened, state, back }) => {
            for (const visitId of [foreignVisit, visit.visitId]) {
              opened.visitId = state.visitId = visitId;
              await back(main => { main.visit.visitId = visitId; return main; });
            }
          }],
          ['„Wyczyść”', ({ h }, card) => {
            h.api.clearAllData(); h.win.lastLoadedData = clone(card); h.storage.set('vildaCurrentPatientId', PID); h.win.VildaVisitContext.load(clone(card));
          }],
          ['ponowne wczytanie karty', ({ h }, card) => { h.api.applyLoadedData(clone(card), h.options); h.win.lastLoadedData = clone(card); }],
          ['DocPro bez PRO', ({ h }) => { h.win.VildaGrowthMode = free; }],
        ].map(item => [source, ...item])))('%s, %s po przyjęciu: przyjęta wartość nie zastępuje tej, którą wczytał Start', async (source, _name, change) => {
          const docpro = await pairedDocPro({ source }), { h, state } = docpro;
          await accepted(h);
          expect(ready(h)).toBe(true);
          await change(docpro, h.snapshots()[0]);
          h.setFields();
          docpro.start([other, measurement]);
          docpro.measure(158, 48);
          expect(ready(h, state.visitId)).toBe(false);
          expect(docpro.shown()).toEqual([[cells([144, 151, 41, day])], [cells([144, 151, 41, day])]]);
          docpro.start([other, { ...measurement, weight: 41.6 }]);
          expect(ready(h, state.visitId)).toBe(true);
        });

        it.each([
          ['inna wartość w spożyciu tej sesji', main => { Object.assign(main.intake.history.find(row => row.uid === uid), measurement); return main; }],
          ['inna wizyta', (main, { opened, state }) => { main.visit.visitId = opened.visitId = state.visitId = foreignVisit; return main; }],
          ['inne konto', (main, { h }) => { h.changeAccount(); return main; }],
          ['ponowne logowanie', (main, { h }) => { h.rotateSession(); return main; }],
        ])('powrót do DocPro, %s, a Start wczytał dawną wartość: nic się nie zapisuje', async (_name, change) => {
          const docpro = await pairedDocPro(), { h } = docpro;
          await accepted(h);
          docpro.start([other, measurement]);
          await docpro.back(main => change(main, docpro));
          docpro.measure(158, 49);
          expect((await h.save())?.saved).not.toBe(true);
          expect(h.snapshots()).toHaveLength(1);
          expect(docpro.shown()).toEqual([[cells([144, 151, 41, day])], [cells([144, 151, 41, day])]]);
        });

        // Start policzył „Spożycie” dopiero po przejściu do DocPro, więc sesja wizyty go nie ma. Zapis dostaje wtedy samą listę kalkulatora.
        it.each([
          ['zapis potwierdzony', null, false], ['zapis potwierdzony, pusta lista', [], false], ['zapis nieudany', null, true],
        ])('sesja bez historii spożycia, %s: lista kalkulatora nie zmienia się w miejscu, a następny zapis przechodzi', async (_name, history, failed) => {
          const docpro = await pairedDocPro({ failed }), { h, home } = docpro;
          await docpro.back(main => { main.intake.history = history; return main; });
          docpro.measure(158, 48);
          const list = home.intakeHistory, before = clone(list), expected = [[144, 151, failed ? 41 : 41.6, day]];
          expect((await h.save())?.saved).toBe(!failed);
          expect(list).toEqual(before);
          expect(docpro.shown()).toEqual([expected.map(cells), expected.map(cells)]);
          expect(ready(h)).toBe(true);
          await saved(h);
          expect(pair(h.snapshots().at(-1))).toEqual([expected, expected]);
        });
      });
    });

    it.each(['growthBasic', 'advanced'])('odtwarza %s, a potem respektuje usunięcie pomiaru', async section => {
      const { h, rows, model } = await ordinarySave({ section });
      // The advanced editor normalizes age and optional columns during load.
      const original = clone(h.win[model].measurements), expected = [added, ...original];
      expect(original).toMatchObject(h.source[section].data.measurements);
      expect(await h.save()).toMatchObject({ saved: true, patientId: PID, referenceVerified: true, acceptedHistory: true });
      expect(h.vault.savePatient.mock.calls[0][1]).not.toHaveProperty('dolaczPoScaleniu');
      expect(h.snapshots()[0]).toMatchObject({ visit, user: { weight: 48 }, [section]: { data: { measurements: expected } } });
      expect(rows.map(item => item.height.value)).toEqual(expected.map(item => String(item.height)));
      expect(h.win[model].measurements).toEqual(expected);
      for (const copy of [h.win.lastLoadedData, h.current(), h.main()]) {
        expect(copy).toMatchObject({ visit, user: { weight: 48 }, [section]: { data: { measurements: expected } } });
        expect(copy.intake.history).toEqual(h.source.intake.history);
      }
      rows.shift();
      h.win[model].measurements.shift();
      const deletion = await h.save();
      expect(deletion).toMatchObject({ saved: true, patientId: PID, referenceVerified: true });
      expect(deletion).not.toHaveProperty('acceptedHistory');
      expect(h.vault.savePatient.mock.calls[1][1].przyjeteZBazy.wiersze).toEqual([]);
      expect(h.snapshots()[1][section].data.measurements).toEqual(original);
      expect(h.write()).toBe(true);
      expect(h.main()[section].data.measurements).toEqual(original);
    });

    it('zachowuje niezamontowaną historię podstawową po ponownym autozapisie i zapisie', async () => {
      const { h } = await ordinarySave({ mounted: false });
      const expected = { customVersion: 7, measurements: [added, ...h.source.growthBasic.data.measurements] };
      expect(await h.save()).toMatchObject({ saved: true, patientId: PID, referenceVerified: true });
      expect(h.win.vildaRehydrateBasicGrowthFromState).not.toHaveBeenCalled();
      expect(h.main().growthBasic.data).toEqual(expected);
      h.fields.get('weight').value = '49';
      expect(h.write()).toBe(true);
      expect(h.main().growthBasic.data).toEqual(expected);
      expect(await h.save()).toMatchObject({ saved: true, patientId: PID, referenceVerified: true });
      expect(h.snapshots()[1]).toMatchObject({ visit, user: { weight: 49 }, growthBasic: { data: expected } });
      expect(h.vault.savePatient.mock.calls[1][1].przyjeteZBazy.wiersze).toEqual([]);
    });

    it.each([true, false])('po błędzie zapisu szkicu blokuje nadpisanie historii i zachowuje bazę porównania (tabela zamontowana: %s)', async mounted => {
      const { h } = await ordinarySave({ mounted });
      const initial = h.main();
      // Only the first draft write fails. A retry in the same editor would
      // otherwise accept the old draft as proof that the added row was deleted.
      h.writes.mockImplementationOnce(() => false);
      const receipt = await h.save();
      expect(h.snapshots()[0].growthBasic.data.measurements).toEqual([added, ...initial.growthBasic.data.measurements]);
      expect(h.writes).toHaveBeenCalledTimes(1);
      expect(receipt).toMatchObject({ saved: true, patientId: PID, referenceVerified: false });
      expect(h.win.lastLoadedData).toEqual(h.source);
      expect(h.api.getSaveReadiness().ready).toBe(false);
      expect(h.write()).toBe(false);
      expect((await h.save())?.saved).not.toBe(true);
      expect(h.main()).toEqual(initial);
      expect(h.vault.savePatient).toHaveBeenCalledTimes(1);
    });

    it.each(['edycja pola', 'brak potwierdzenia', 'obca karta', 'obca wizyta', 'zmiana konta', 'zmiana karty', 'zmiana wizyty'])(
      'chroni formularz i kopię roboczą po zapisie (%s)', async cause => {
        const { h, rows } = await ordinarySave({ afterWrite(value, table) {
          if (cause === 'edycja pola') table[0].height.value = '131';
          if (cause === 'zmiana konta') value.changeAccount();
          if (cause === 'zmiana karty') value.storage.set('vildaCurrentPatientId', 'fictional-other-patient');
          if (cause === 'zmiana wizyty') value.win.VildaVisitContext.load({ visit: { ...visit, visitId: otherVisit } });
        } });
        const snapshot = h.vault.getCommittedSavePayload;
        h.vault.getCommittedSavePayload = result => {
          if (cause === 'brak potwierdzenia') return null;
          const value = snapshot(result);
          if (cause === 'obca karta') value.visit.patientId = 'fictional-other-patient';
          if (cause === 'obca wizyta') value.visit.visitId = otherVisit;
          return value;
        };
        const initial = h.main(), input = rows[0].height;
        const receipt = await h.save();
        expect(h.snapshots()[0].growthBasic.data.measurements).toContainEqual(added);
        expect(h.win.vildaRehydrateBasicGrowthFromState).not.toHaveBeenCalled();
        expect(rows[0].height).toBe(input);
        expect(input.value).toBe(cause === 'edycja pola' ? '131' : '130');
        expect(h.win.basicGrowthData.measurements).toEqual(h.source.growthBasic.data.measurements);
        expect(h.win.lastLoadedData).toEqual(h.source);
        expect(h.main()).toEqual(initial);
        if (cause === 'zmiana konta' || cause === 'zmiana karty') {
          expect(receipt.saved).toBe(false);
          return;
        }
        if (cause === 'zmiana wizyty') {
          expect(receipt.referenceVerified).not.toBe(true);
          expect(h.win.VildaVisitContext.capture(null, { patientId: PID, readOnly: true })?.visitId).toBe(otherVisit);
          return;
        }
        expect(receipt).toMatchObject({ saved: true, referenceVerified: false });
        expect(h.win.VildaVisitContext.capture(null, { patientId: PID, readOnly: true })).toMatchObject(visit);
        expect(h.api.getSaveReadiness().ready).toBe(false);
        expect(h.write()).toBe(false);
        expect((await h.save())?.saved).not.toBe(true);
        expect(h.vault.savePatient).toHaveBeenCalledTimes(1);
      });
  });

  it.each(['newer-clcr', 'legacy-history'])('Start saves actual accepted %s with unmounted selections before its first main write', async kind => {
    const newer = { version: 2, inputs: { fictionalResult: '' } };
    const h = restoredStart({ prepare(value, source) {
      if (kind === 'newer-clcr') {
        source.clcr = { version: 2, inputs: { fictionalResult: 'old' } };
        value.persistence.readClcrSession = () => clone(newer);
      } else source.advanced.data.measurements.push({ ageMonths: 156, height: 158, weight: 46 });
    } });
    await vi.advanceTimersByTimeAsync(0);
    expect(h.writes).not.toHaveBeenCalled(); expect(h.main()).toEqual(h.source);
    expect((await h.save()).saved).toBe(true);
    expect(h.snapshots()[0].bisphos).toEqual(h.source.bisphos);
    expect(h.snapshots()[0].doctor).toEqual(h.source.doctor);
    if (kind === 'newer-clcr') expect(h.snapshots()[0].clcr).toEqual(newer);
    else expect(h.snapshots()[0].advanced.data).toEqual({ measurements: [h.source.advanced.data.measurements[0]] });
    expect(h.main()).toEqual(h.source); expect(h.writes).not.toHaveBeenCalled();
    expect(h.write()).toBe(true); expect(h.main().bisphos).toEqual(h.source.bisphos);
    if (kind === 'newer-clcr') expect(h.main().clcr).toEqual(newer);
  });

  it.each(['raw', 'adapter', 'account', 'apply', 'inside-apply-account'])('normalized Start source refuses changed %s without a durable write', async cause => {
    const h = restoredStart({ insideApply: cause === 'inside-apply-account' ? value => value.changeAccount() : null,
      prepare(value, source) {
        source.clcr = { version: 2, inputs: { fictionalResult: 'old' } };
        value.persistence.readClcrSession = () => ({ version: 2, inputs: { fictionalResult: '' } });
      } });
    if (cause === 'raw') { const changed = h.main(); changed.bisphos.drug = 'pamifos'; h.replaceMain(changed); }
    if (cause === 'adapter') h.win.VildaPersistence = { ...h.persistence };
    if (cause === 'account') h.changeAccount();
    if (cause === 'apply') h.win.VildaPanelPacjent.invalidateWriteAuthority();
    const before = h.main(); await vi.advanceTimersByTimeAsync(0);
    expect(h.writes).not.toHaveBeenCalled(); expect((await h.save()).saved).toBe(false);
    expect(h.write()).toBe(false); expect(h.main()).toEqual(before); expect(h.vault.savePatient).not.toHaveBeenCalled();
  });

  it('natural Start writer retains nondefault unmounted DocPro selections before native encrypted Save', async () => {
    const h = restoredStart(); await vi.advanceTimersByTimeAsync(2000);
    h.fields.get('resultsModeToggle').checked = false;
    h.fields.get('weight').value = '48';
    expect(h.api.scheduleMainSessionSave(null, h.options)).toBe(true);
    await vi.advanceTimersByTimeAsync(300);
    expect(h.writes).toHaveBeenCalledTimes(1);
    expect(h.main().bisphos).toEqual(h.source.bisphos);
    expect(h.main().doctor).toEqual(h.source.doctor);
    expect(h.main().user.weight).toBe(48);
    expect(h.main().zscore.resultsMode).toBe(false);
    expect((await h.save()).saved).toBe(true);
    expect(h.snapshots()[0].bisphos).toEqual(h.source.bisphos);
    expect(h.snapshots()[0].doctor).toEqual(h.source.doctor);
  });

  it('Start writer preserves mounted explicit blanks and independent history clears', async () => {
    const h = restoredStart(); await vi.advanceTimersByTimeAsync(0);
    for (const id of ['bisphosIndication', 'bisphosDrug', 'bisphosDoseNumber', 'pwzNumber']) h.fields.set(id, h.field(id));
    h.fields.set('isDoctor', { ...h.field('isDoctor'), checked: false });
    h.fields.set('basicGrowthMeasurements', h.field('basicGrowthMeasurements'));
    h.fields.set('intakeMeasurements', h.field('intakeMeasurements'));
    h.win.basicGrowthData = { measurements: [] }; h.win.intakeHistory = []; h.win.intakeEstimatedKcalPerDay = null;
    expect(h.write()).toBe(true);
    expect(h.main()).toMatchObject({ bisphos: { indication: null, drug: null, doseNumber: null },
      doctor: { isDoctor: false, pwzNumber: null }, growthBasic: { data: { measurements: [] } },
      intake: { history: [], estKcalPerDay: null } });
    expect((await h.save()).saved).toBe(true);
    expect(h.snapshots()[0].bisphos.drug).toBeNull();
  });

  it('Start writer retains the dedicated renal explicit clear after owned-field projection', async () => {
    const h = restoredStart(); await vi.advanceTimersByTimeAsync(0);
    const dedicated = { version: 2, inputs: { fictionalResult: '' } };
    h.persistence.readClcrSession = () => clone(dedicated);
    expect(h.write()).toBe(true); expect(h.main().clcr).toEqual(dedicated);
    expect(h.main().bisphos).toEqual(h.source.bisphos);
  });

  it.each(['account', 'key', 'panel', 'patient', 'carrier', 'activation'])('natural Start writer refuses %s-stale carry without changing main or Vault', async cause => {
    const h = restoredStart({ shell: cause === 'activation' }); await vi.advanceTimersByTimeAsync(0);
    if (cause === 'account') h.changeAccount();
    if (cause === 'key') h.rotateSession();
    if (cause === 'panel') h.win.VildaPanelPacjent.invalidateWriteAuthority();
    if (cause === 'patient') h.storage.set('vildaCurrentPatientId', 'fictional-other-patient');
    if (cause === 'carrier') { const changed = h.main(); changed.bisphos.drug = 'pamifos'; h.replaceMain(changed); }
    if (cause === 'activation') { h.host.shell.navigate('start'); h.host.shell.navigate('docpro'); }
    const before = h.main();
    expect(h.write()).toBe(false); expect(h.writes).not.toHaveBeenCalled(); expect(h.main()).toEqual(before);
    expect((await h.save()).saved).toBe(false); expect(h.vault.savePatient).not.toHaveBeenCalled();
  });

  it('Start writer refuses an existing required carrier without accepted-source or successful-write proof', async () => {
    const h = restoredStart({ failed: true }); await vi.advanceTimersByTimeAsync(0);
    const before = h.main(); expect(h.write()).toBe(false);
    expect(h.writes).not.toHaveBeenCalled(); expect(h.main()).toEqual(before);
    expect((await h.save()).saved).toBe(false); expect(h.vault.savePatient).not.toHaveBeenCalled();
  });

  it('Start writer rechecks exact carrier after the dedicated renal reader', async () => {
    const h = restoredStart(); await vi.advanceTimersByTimeAsync(0);
    let reads = 0; const changed = h.main(); changed.bisphos.drug = 'pamifos';
    h.persistence.readClcrSession = () => { if (++reads === 2) h.replaceMain(changed); return null; };
    expect(h.write()).toBe(false); expect(h.writes).not.toHaveBeenCalled(); expect(h.main()).toEqual(changed);
    expect(h.vault.savePatient).not.toHaveBeenCalled();
  });

  it.each(['during-renal-read', 'during-final-main-read'])('Start writer refuses an adapter exchange %s', async phase => {
    const h = restoredStart(); await vi.advanceTimersByTimeAsync(0);
    const before = h.main(), otherWrite = vi.fn(() => true);
    const other = { ...h.persistence, writeMainSession: otherWrite };
    let renalReads = 0;
    h.persistence.readClcrSession = () => {
      if (++renalReads === 2) {
        if (phase === 'during-renal-read') h.win.VildaPersistence = other;
        else h.persistence.readMainSession.mockImplementationOnce(() => { h.win.VildaPersistence = other; return clone(before); });
      }
      return null;
    };
    expect(h.write()).toBe(false); expect(h.writes).not.toHaveBeenCalled();
    expect(otherWrite).not.toHaveBeenCalled(); expect(h.main()).toEqual(before);
  });

  it('a queued Start native Save cannot survive a same-PID visit invalidation after a valid natural write', async () => {
    const h = restoredStart(); await vi.advanceTimersByTimeAsync(0);
    expect(h.write()).toBe(true); const before = h.main();
    const operation = h.save(); h.win.VildaPanelPacjent.invalidateWriteAuthority();
    expect((await operation).saved).toBe(false);
    expect(h.vault.savePatient).not.toHaveBeenCalled(); expect(h.main()).toEqual(before);
  });

  it('Start complete custom collectors keep their explicit payload contract', async () => {
    const h = restoredStart(); await vi.advanceTimersByTimeAsync(0);
    const explicit = h.api.collectUserData(); explicit.bisphos = { indication: null, drug: null, doseNumber: null };
    expect(h.api.saveMainSessionNow({ force: true, collectUserData: () => explicit })).toBe(true);
    expect(h.main().bisphos).toEqual(explicit.bisphos);
  });

  it('a nested accepted New supersedes the restore and saves only its own carry', async () => {
    const next = record(); next.plan = { palFactor: 1.7, palWybrany: true, acceptedMetadata: { fictional: 'new accepted visit' } };
    const h = restored({ insideApply(value) { value.api.applyLoadedData(next, value.options); value.setFields(); } });
    await vi.advanceTimersByTimeAsync(0);
    const receipt = await h.save(); expect(receipt.saved).toBe(true);
    expect(h.snapshots()[0].plan).toMatchObject(next.plan);
    expect(h.snapshots()[0].plan.acceptedMetadata.fictional).not.toBe('original accepted source');
  });
});


describe('accepted explicit patient load retains its exact caller-owned source through native PID publication', () => {
  const chosen = () => ({ indication: 'osteoporoza', drug: 'zomikos', doseNumber: 'maintenance' });
  function setup() {
    const h = environment(); h.fields.set('intakePal', h.field('intakePal', '1.8'));
    h.fields.set('palFactor', h.field('palFactor', '1.8'));
    const payload = record(); payload.name = 'Fikcyjny Drugi Pacjent'; payload.bisphos = chosen();
    const writes = vi.spyOn(h.persistence, 'writeMainSession');
    return { ...h, payload, writes };
  }
  function publish(h, detail, id = 'fictional-explicit-target') {
    h.win.document.dispatchEvent(new h.win.CustomEvent('vilda:patient-loaded', { detail: { ...detail, patientId: id, source: 'pick' } }));
    // Production custom-fixes publishes the PID during that native event.
    h.storage.set('vildaCurrentPatientId', id);
  }
  function run(h, token, callbacks = {}) {
    return h.api.runAcceptedPatientLoad(token, h.payload, {
      apply: payload => h.api.applyLoadedData(payload, h.options),
      publish: detail => publish(h, detail), ...callbacks,
    });
  }
  function renalPick() {
    const h = setup(), patientId = 'fictional-explicit-target';
    h.win.__VILDA_HOME_GABINET_PREVIEW__ = true;
    h.fields.set('clcrForm', h.field('clcrForm'));
    h.win.crypto = { randomUUID: () => '00000000-0000-4000-8000-000000000003' };
    loadBrowserScript('vilda_visit_context.js', h.win);
    Object.assign(h.payload.user, { firstName: 'Drugi Pacjent', lastName: 'Fikcyjny' });
    h.payload.visit = { ...h.win.VildaVisitContext.create({ patientId }), visitId: '00000000-0000-4000-8000-000000000002' };
    const record = { patientId, profile: { revisionId: 'profile-B', status: 'legacy', data: { user: h.payload.user } },
      snapshots: [{ snapshotId: 'source-B', rev: 0, savedAtISO: '2026-06-17T10:00:00.000Z', payload: h.payload }] };
    h.vault.visitContentDigest = vi.fn(async () => 'a'.repeat(64));
    h.vault.encryptPayloadForCurrentUser = vi.fn(async () => ({ iv: 'test', data: 'test' }));
    h.storage.set('vildaHomeHistoricalEdit', '1');
    h.storage.set('reservation', 'from-A');
    h.storage.set('intent', 'edit-A');
    h.win.VildaUiIntents = { peek: () => h.storage.get('intent'), reservationKey: () => 'reservation',
      clear: vi.fn(kind => kind === 'open-encounter' && h.storage.delete('intent')) };
    const token = h.api.captureAcceptedPatientLoad({ patientId });
    return { h, record, token };
  }
  it.each(['current', 'cancel', 'new-intent', 'new-reservation', 'read-back', 'new-load', 'refused'])(
    'samodzielny Klirens zamyka tylko poprzednią edycję po potwierdzonym wyborze B (%s)', async cause => {
      const { h, record, token } = renalPick();
      expect(await token.prepareMeasurement(record)).toBe(true);
      if (cause === 'read-back') h.writes.mockImplementationOnce(() => true);
      if (cause === 'refused') h.win.VildaUiIntents.clear.mockReturnValueOnce(false);
      if (cause !== 'cancel') {
        expect(run(h, token, { publish(detail) {
          expect(h.storage.get('vildaHomeHistoricalEdit')).toBe('1');
          publish(h, detail);
          if (cause === 'new-intent') h.storage.set('intent', 'edit-B');
          if (cause === 'new-reservation') h.storage.set('reservation', 'from-B');
          if (cause === 'new-load') h.api.captureAcceptedPatientLoad({ patientId: PID });
        } })).toBe(!['read-back', 'new-load'].includes(cause));
      }
      if (cause === 'current') {
        expect(h.main().visit.visitId).not.toBe(h.payload.visit.visitId);
        expect(h.main().visit.patientId).toBe(record.patientId);
        expect(h.storage.has('vildaHomeHistoricalEdit')).toBe(false);
        expect(h.win.VildaUiIntents.clear).toHaveBeenCalledExactlyOnceWith('open-encounter');
      } else {
        expect(h.storage.get('vildaHomeHistoricalEdit')).toBe('1');
        expect(h.storage.get('intent')).toBe(cause === 'new-intent' ? 'edit-B' : 'edit-A');
      }
      expect(h.vault.savePatient).not.toHaveBeenCalled();
    });
  it.each(['conflict', 'profile', 'identity', 'session'])('nie przejmuje poprzedniej edycji przy błędzie źródła (%s)', async cause => {
    const { h, record, token } = renalPick();
    if (cause === 'conflict') h.payload._visitCorrection = { alternatives: [{}] };
    if (cause === 'profile') record.profile.status = 'conflict';
    if (cause === 'identity') h.payload.visit.patientId = PID;
    if (cause === 'session') h.vault.visitContentDigest.mockImplementationOnce(async () => h.rotateSession());
    expect(await token.prepareMeasurement(record)).toBe(false);
    expect(h.win.VildaUiIntents.clear).not.toHaveBeenCalled();
    expect(h.storage.get('vildaCurrentPatientId')).toBe(PID);
  });
  it('przenosi nowy szkic Klirensu dopiero po potwierdzeniu kartoteki, bez mieszania obu kopii', () => {
    const h = setup(), next = 'fictional-explicit-target';
    let renal = {version:2,inputs:{Scr:'0.91'}};
    h.payload.clcr = {version:2,inputs:{Scr:'0.6'}};
    h.persistence.readClcrSession = () => renal;
    h.persistence.clearClcrSession = () => { renal = null; return true; };
    h.persistence.writeClcrSession = data => {
      expect(h.storage.get('vildaCurrentPatientId')).toBe(next);
      renal = clone(data); return true;
    };
    const token = h.api.captureAcceptedPatientLoad({patientId: next});
    expect(run(h, token, {publish(detail) {
      expect(renal).toBeNull();
      publish(h, detail);
    }})).toBe(true);
    expect(renal).toEqual(h.payload.clcr);
    expect(h.main().clcr).toEqual(h.payload.clcr);
  });

  it.each([false,true])('wstrzymuje zmianę osoby, jeżeli w sesji pozostał poprzedni pomiar Klirensu (%s)', result => {
    const h = setup(), next = 'fictional-explicit-target', before = h.main();
    const renal = {version:2,inputs:{Scr:'0.91'}};
    h.persistence.readClcrSession = () => renal;
    h.persistence.clearClcrSession = () => result;
    const announce = vi.fn();
    expect(run(h, h.api.captureAcceptedPatientLoad({patientId:next}), {publish:announce})).toBe(false);
    expect(announce).not.toHaveBeenCalled();
    expect(h.main()).toEqual(before);
    expect(h.storage.get('vildaCurrentPatientId')).not.toBe(next);
  });
  it.each([{ patientId: PID }, { visit: { patientId: PID } }])('refuses another chart before applying or publishing (%j)', other => {
    const h = setup(), token = h.api.captureAcceptedPatientLoad({ patientId: 'fictional-explicit-target' });
    Object.assign(h.payload, other);
    const apply = vi.fn(), publish = vi.fn(), before = h.main();
    expect(token).not.toBeNull();
    expect(run(h, token, { apply, publish })).toBe(false);
    expect(apply).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
    expect(h.main()).toEqual(before);
  });

  it.each(['refused', 'throws', 'false-success'])('refuses to confirm a failed patient handoff (%s) and permits a new explicit load', async cause => {
    const h = setup(), before = h.main(), next = 'fictional-explicit-target';
    h.win.VildaDymek = { pokaz: vi.fn() };
    h.writes.mockImplementationOnce(() => {
      if (cause === 'throws') throw new Error('Synthetic failure');
      return cause === 'false-success';
    });
    expect(run(h, h.api.captureAcceptedPatientLoad({ patientId: next }))).toBe(false);
    expect(h.main()).toEqual(before);
    expect(h.win.VildaDymek.pokaz).toHaveBeenCalled();
    expect(h.api.getSaveReadiness().ready).toBe(false);
    expect((await h.save()).saved).toBe(false);
    expect(h.vault.savePatient).not.toHaveBeenCalled();
    expect(run(h, h.api.captureAcceptedPatientLoad({ patientId: next }))).toBe(true);
    expect(h.main().name).toBe(h.payload.name);
    expect(h.api.getSaveReadiness().ready).toBe(true);
  });

  it('projects exact accepted fields on first Start write and rebinds only after correlated native publication', async () => {
    const h = setup(), token = h.api.captureAcceptedPatientLoad({ patientId: 'fictional-explicit-target' });
    expect(token).not.toBeNull(); expect(run(h, token)).toBe(true);
    expect(h.main().bisphos).toEqual(chosen()); expect(h.main().name).toBe(h.payload.name);
    h.setFields(); h.fields.get('name').value = h.payload.name;
    expect(h.write()).toBe(true); expect((await h.save()).saved).toBe(true);
    expect(h.snapshots()[0].bisphos).toEqual(chosen());
    expect(h.api.isAcceptedPatientLoadCurrent(token)).toBe(false);
  });
  it.each(['current', 'key-during-publication', 'next-visit'])('continues only its own history owner after accepted PID publication (%s)', async cause => {
    const h = setup(), historyToken = Object.freeze({}); let finish;
    h.win.vildaBeginGrowthHistoryRestore = vi.fn(() => historyToken);
    h.win.vildaCommitGrowthHistoryRestore = vi.fn(token => token === historyToken);
    h.win.vildaAdoptGrowthHistoryAcceptedLoadScope = vi.fn((token, target) => token === historyToken
      && h.storage.get('vildaCurrentPatientId') === target);
    h.options.importTherapyPointsToAdvancedGrowth = () => new Promise(resolve => { finish = resolve; });
    const token = h.api.captureAcceptedPatientLoad({ patientId: 'fictional-explicit-target' });
    const accepted = run(h, token, { publish(detail) {
      publish(h, detail);
      if (cause === 'key-during-publication') h.rotateSession();
    } });
    expect(accepted).toBe(cause !== 'key-during-publication');
    if (cause === 'key-during-publication') expect(h.win.vildaAdoptGrowthHistoryAcceptedLoadScope).not.toHaveBeenCalled();
    else expect(h.win.vildaAdoptGrowthHistoryAcceptedLoadScope).toHaveBeenCalledExactlyOnceWith(historyToken, 'fictional-explicit-target');
    if (cause === 'next-visit') h.win.VildaPanelPacjent.invalidateWriteAuthority();
    finish(); await Promise.resolve(); await Promise.resolve();
    if (cause === 'current') expect(h.win.vildaCommitGrowthHistoryRestore).toHaveBeenCalledWith(historyToken);
    else expect(h.win.vildaCommitGrowthHistoryRestore).not.toHaveBeenCalled();
  });

  // P-KLIRENS-WCZYTANIE (decyzja właściciela 2026-12-01): na stronie Klirensu przyjęte wczytanie
  // rekordu z sekcją clcr działa jak na każdej stronie — pola pacjenta to nowy pomiar wczytanego
  // pacjenta, a ostatni wynik klirensu nie wchodzi do sesji jako bieżący (jest tylko podglądem).
  it.each(['current', 'key-during-load'])('correlates an accepted Klirens load as a full patient load (%s)', async cause => {
    const h = setup(); h.fields.set('clcrForm', h.field('clcrForm'));
    h.payload.clcr = { version: 2, inputs: { Scr: '0.4', ScrUnit: 'mg/dl' } };
    h.fields.get('weight').value = '22'; h.fields.get('height').value = '118';
    const token = h.api.captureAcceptedPatientLoad({ patientId: 'fictional-explicit-target' });
    const accepted = run(h, token, { apply(value) {
      const result = h.api.applyLoadedData(value, h.options);
      if (cause === 'key-during-load') h.rotateSession();
      return result;
    } });
    expect(accepted).toBe(cause === 'current');
    expect(h.fields.get('weight').value).toBe(''); expect(h.fields.get('height').value).toBe('');
    if (cause === 'current') {
      expect(h.storage.get('vildaCurrentPatientId')).toBe('fictional-explicit-target');
      expect(h.api.getSaveReadiness().ready).toBe(true);
      expect(h.main()).toMatchObject({ name: h.payload.name, user: { weight: null, height: null }, bisphos: chosen() });
      expect(h.main().clcr ?? null).not.toEqual(h.payload.clcr);
    } else {
      expect(h.storage.get('vildaCurrentPatientId')).toBe(PID);
      expect(h.main().name).not.toBe(h.payload.name);
      expect(h.vault.savePatient).not.toHaveBeenCalled();
    }
  });

  it('accepted load preserves explicit complete custom collector semantics and releases pending readiness', async () => {
    const h = setup(), token = h.api.captureAcceptedPatientLoad({ patientId: 'fictional-explicit-target' });
    const custom = record(); custom.name = h.payload.name; custom.clcr = null;
    custom.bisphos = { indication: 'crmo', drug: 'pamifos', doseNumber: 'subsequent' };
    h.options.collectUserData = () => clone(custom);
    expect(run(h, token)).toBe(true);
    expect(h.main()).toEqual(custom); expect(h.api.getSaveReadiness().ready).toBe(true);
    expect((await h.save()).saved).toBe(true); expect(h.snapshots()[0].bisphos).toEqual(custom.bisphos);
  });
  it('same-PID native Restore carries exact accepted unmounted fields after confirmation', async () => {
    const h = setup(), token = h.api.captureAcceptedPatientLoad({ patientId: 'fictional-explicit-target' });
    expect(run(h, token)).toBe(true);
    h.api.restoreLoadedState({ ...h.options, data: h.payload });
    expect(h.main().bisphos).toEqual(chosen()); expect((await h.save()).saved).toBe(true);
    expect(h.snapshots()[0].bisphos).toEqual(chosen());
  });
  it.each(['account', 'key', 'second-intent', 'different-pid'])('refuses stale %s before applying or publishing', cause => {
    const h = setup(), token = h.api.captureAcceptedPatientLoad({ patientId: 'fictional-explicit-target' }), apply = vi.fn(), pub = vi.fn();
    const before = h.main();
    if (cause === 'account') h.changeAccount();
    if (cause === 'key') h.rotateSession();
    if (cause === 'second-intent') h.api.captureAcceptedPatientLoad({ patientId: 'fictional-other-target' });
    if (cause === 'different-pid') h.storage.set('vildaCurrentPatientId', 'fictional-same-name-other-id');
    expect(run(h, token, { apply, publish: pub })).toBe(false);
    expect(apply).not.toHaveBeenCalled(); expect(pub).not.toHaveBeenCalled(); expect(h.main()).toEqual(before);
  });
  it('same-document refresh without native publication refuses a different target before mutating the form', () => {
    const h = setup(), token = h.api.captureAcceptedPatientLoad({ patientId: 'fictional-explicit-target' });
    const before = h.main(), name = h.fields.get('name').value, seq = h.api.getApplyLoadedDataSequence();
    const apply = vi.fn(payload => h.api.applyLoadedData(payload, h.options));
    expect(run(h, token, { apply, publish: null })).toBe(false);
    expect(apply).not.toHaveBeenCalled(); expect(h.main()).toEqual(before);
    expect(h.fields.get('name').value).toBe(name); expect(h.storage.get('vildaCurrentPatientId')).toBe(PID);
    expect(h.api.getApplyLoadedDataSequence()).toBe(seq); expect(h.api.getSaveReadiness().ready).toBe(true);
  });
  it('a refused callback cannot publish or adopt the selected PID', () => {
    const h = setup(), token = h.api.captureAcceptedPatientLoad({ patientId: 'fictional-explicit-target' }), pub = vi.fn();
    expect(run(h, token, { apply() {}, publish: pub })).toBe(false);
    expect(pub).not.toHaveBeenCalled(); expect(h.storage.get('vildaCurrentPatientId')).toBe(PID);
  });
  it('an account change inside native apply cannot publish or reuse accepted source', () => {
    const h = setup(), token = h.api.captureAcceptedPatientLoad({ patientId: 'fictional-explicit-target' }), pub = vi.fn();
    h.options.syncSharedUserDataFromLoadedData = () => h.changeAccount();
    const before = h.main(); expect(run(h, token, { publish: pub })).toBe(false);
    expect(pub).not.toHaveBeenCalled(); expect(h.main()).toEqual(before);
  });
  it('a different publication PID cannot complete or grant native carry', async () => {
    const h = setup(), token = h.api.captureAcceptedPatientLoad({ patientId: 'fictional-explicit-target' });
    expect(run(h, token, { publish: detail => publish(h, detail, 'fictional-wrong-target') })).toBe(false);
    const before = h.main(); expect(h.write()).toBe(false); expect(h.main()).toEqual(before);
    expect((await h.save()).saved).toBe(false); expect(h.vault.savePatient).not.toHaveBeenCalled();
  });
  it('missing native publication leaves main untouched and blocks native Vault Save', async () => {
    const h = setup(), token = h.api.captureAcceptedPatientLoad({ patientId: 'fictional-explicit-target' }), before = h.main();
    expect(run(h, token, { publish() {} })).toBe(false);
    expect(h.main()).toEqual(before); expect(h.writes).not.toHaveBeenCalled();
    expect(h.api.getSaveReadiness()).toMatchObject({ ready: false, reason: 'accepted-load-pending' });
    expect((await h.save()).saved).toBe(false); expect(h.vault.savePatient).not.toHaveBeenCalled();
  });
  it('keeps the active form when a deferred load claims success without writing', async () => {
    vi.useFakeTimers();
    try {
      const h = setup(), before = h.main(), token = h.api.captureAcceptedPatientLoad({ patientId: 'fictional-explicit-target' });
      h.win.VildaDymek = { pokaz: vi.fn() };
      h.writes.mockImplementation(() => Date.now() >= h.win.__vildaPersistClearUntil);
      expect(run(h, token, { publish(detail) { publish(h, detail); h.win.__vildaPersistClearUntil = Date.now() + 50; } })).toBe(true);
      expect(h.api.hasUnconfirmedMainSessionWrite()).toBe(true);
      await vi.advanceTimersByTimeAsync(110);
      expect(h.api.hasUnconfirmedMainSessionWrite()).toBe(true);
      expect(h.win.VildaDymek.pokaz).toHaveBeenCalled();
      expect(h.api.getSaveReadiness().ready).toBe(false);
      expect(h.main()).toEqual(before);
      expect(h.vault.savePatient).not.toHaveBeenCalled();
    } finally { vi.clearAllTimers(); vi.useRealTimers(); }
  });

  it.each(['unchanged', 'key', 'captured-intent', 'new-apply'])('accepted delayed first write settles only its own current visit (%s)', async cause => {
    vi.useFakeTimers();
    try {
      const h = setup(), token = h.api.captureAcceptedPatientLoad({ patientId: 'fictional-explicit-target' });
      h.persistence.writeMainSession.mockImplementation(value => {
        if (Date.now() < h.win.__vildaPersistClearUntil) return false;
        h.replaceMain(value); return true;
      });
      expect(run(h, token, { publish(detail) { publish(h, detail); h.win.__vildaPersistClearUntil = Date.now() + 50; } })).toBe(true);
      expect(h.api.getSaveReadiness()).toMatchObject({ ready: false, reason: 'accepted-load-pending' });
      const before = h.main();
      if (cause === 'key') h.rotateSession();
      if (cause === 'captured-intent') expect(h.api.captureAcceptedPatientLoad({ patientId: 'fictional-next-target' })).not.toBeNull();
      if (cause === 'new-apply') {
        const newer = clone(h.payload); newer.name = 'Fikcyjny Nowszy Cel';
        newer.bisphos = { indication: 'crmo', drug: 'pamifos', doseNumber: 'subsequent' };
        const next = h.api.captureAcceptedPatientLoad({ patientId: 'fictional-next-target' });
        expect(h.api.runAcceptedPatientLoad(next, newer, { apply: value => h.api.applyLoadedData(value, h.options),
          publish: detail => publish(h, detail, 'fictional-next-target') })).toBe(true);
        expect(h.main().bisphos).toEqual(newer.bisphos); h.writes.mockClear();
      }
      await vi.advanceTimersByTimeAsync(110);
      if (cause === 'new-apply') {
        expect(h.main().bisphos).toEqual({ indication: 'crmo', drug: 'pamifos', doseNumber: 'subsequent' });
        expect(h.writes).not.toHaveBeenCalled(); expect(h.api.getSaveReadiness().ready).toBe(true);
      } else if (cause === 'key') {
        expect(h.main()).toEqual(before); expect((await h.save()).saved).toBe(false);
        expect(h.vault.savePatient).not.toHaveBeenCalled();
      } else {
        expect(h.api.getSaveReadiness().ready).toBe(true); expect(h.main().bisphos).toEqual(chosen());
        h.setFields(); h.fields.get('name').value = h.payload.name;
        expect((await h.save()).saved).toBe(true); expect(h.snapshots()[0].bisphos).toEqual(chosen());
      }
    } finally { vi.clearAllTimers(); vi.useRealTimers(); }
  });

  it('a canceled Restore preserves main and cannot consume accepted payload', () => {
    const h = setup(); h.win.confirm = () => false; const before = h.main();
    h.api.restoreLoadedState({ data: h.payload, anyDataEntered: () => true });
    expect(h.main()).toEqual(before); expect(h.writes).not.toHaveBeenCalled();
  });
});

// Presentation exercises the same native accepted apply and real panel tickets
// as the carry tests above. The indicator is a controlled publication boundary;
// its comparison callback must not run while the operation/choice is pending.
describe('native patient-load menu presentation', () => {
  function setup({ shell = false, choose = true, beforeIdentity = null, afterIdentity = null } = {}) {
    const h = environment(record(), { shell });
    let ready = false, state = 'saved', decisionState = 'saved', ticket = null;
    const decision = vi.fn(() => ({ ready, state: decisionState }));
    h.win.VildaSaveStatusIndicator = { isReadyForSharedReference: () => ready,
      getState: () => state, getCurrentDecision: decision };
    const notifications = [];
    h.win.document.addEventListener('vilda:patient-load-presentation', event => notifications.push(event));
    if (beforeIdentity) h.win.document.addEventListener('vilda:patient-loaded', () => beforeIdentity(h));
    h.win.document.addEventListener('vilda:patient-loaded', event => {
      h.storage.set('vildaCurrentPatientId', event.detail.patientId);
      if (choose) ticket = h.api.capturePatientLoadChoicePresentation(event.detail);
      if (afterIdentity) afterIdentity(h);
    });
    const target = 'fictional-presentation-target', payload = record(); payload.name = 'Fikcyjny Nowy Cel';
    const apply = () => {
      const intent = h.api.captureAcceptedPatientLoad({ patientId: target });
      return h.api.runAcceptedPatientLoad(intent, payload, {
        apply: value => h.api.applyLoadedData(value, h.options),
        publish: detail => h.win.document.dispatchEvent(new h.win.CustomEvent('vilda:patient-loaded', {
          detail: { ...detail, patientId: target, source: 'pick' },
        })),
      });
    };
    return { ...h, apply, decision, notifications, ticket: () => ticket, view: () => h.api.getPatientLoadPresentation(),
      finish: () => h.api.finishPatientLoadChoicePresentation(ticket),
      ready(value, published = state, current = published) { ready = value; state = published; decisionState = current; },
    };
  }

  it('does not invent load ownership from unready state, captured intent or a forged event', () => {
    const h = setup();
    expect(h.view()).toBeNull();
    h.api.captureAcceptedPatientLoad({ patientId: 'fictional-next' });
    expect(h.api.capturePatientLoadChoicePresentation({ patientId: 'fictional-next', acceptedLoadAuthority: {} })).toBeNull();
    expect(h.view()).toBeNull(); expect(h.decision).not.toHaveBeenCalled();
  });

  it('holds one neutral presentation through choice and releases once without changing model/reference', () => {
    const h = setup(); expect(h.apply()).toBe(true); expect(h.ticket()).not.toBeNull();
    const main = h.main(), fields = [...h.fields.values()].map(field => field.value), storage = [...h.storage];
    const writes = vi.spyOn(h.persistence, 'writeMainSession');
    h.ready(true);
    for (let i = 0; i < 20; i++) expect(h.view()).toEqual({ state: 'loading' });
    expect(h.decision).not.toHaveBeenCalled(); h.finish(); expect(h.view()).toBeNull();
    expect(h.decision).toHaveBeenCalledTimes(1);
    h.ready(false); h.finish(); expect(h.view()).toBeNull();
    expect(h.decision).toHaveBeenCalledTimes(1); expect(writes).not.toHaveBeenCalled();
    expect(h.main()).toEqual(main); expect([...h.fields.values()].map(field => field.value)).toEqual(fields);
    expect([...h.storage]).toEqual(storage); expect(h.vault.savePatient).not.toHaveBeenCalled();
    expect(h.notifications.length).toBeGreaterThan(0);
    expect(h.notifications.every(event => event.detail === undefined)).toBe(true);
  });

  it('survives the actual panel→Documents refresh→PID setter→chooser publication order', () => {
    const observed = [];
    const h = setup({ beforeIdentity(value) {
      // The real panel has consumed this event already, but custom-fixes has
      // not published the target PID. Documents synchronously refreshes Chrome.
      expect(value.storage.get('vildaCurrentPatientId')).toBe(PID);
      observed.push(value.api.getPatientLoadPresentation());
    } });
    expect(h.apply()).toBe(true); expect(observed).toEqual([null]);
    expect(h.ticket()).not.toBeNull(); h.ready(true);
    expect(h.view()).toEqual({ state: 'loading' }); expect(h.decision).not.toHaveBeenCalled();
    h.finish(); expect(h.view()).toBeNull();
  });

  it.each(['trusted-edit', 'new-capture', 'finished'])('retires the exact direct visit choice on %s', cause => {
    const h = setup(); expect(h.apply()).toBe(true);
    const ticket = h.ticket(), current = h.api.isPatientLoadChoicePresentationCurrent;
    expect(current(ticket)).toBe(true); expect(current({})).toBe(false);
    if (cause === 'trusted-edit') h.win.document.dispatchEvent({ type: 'input', isTrusted: true });
    if (cause === 'new-capture') h.api.captureAcceptedPatientLoad({ patientId: h.storage.get('vildaCurrentPatientId') });
    if (cause === 'finished') h.finish();
    expect(current(ticket)).toBe(false);
  });

  it.each(['key', 'foreign-pid', 'publication-error'])('still retires after %s inside the exact publication boundary', cause => {
    const h = setup({ beforeIdentity(value) {
      expect(value.api.getPatientLoadPresentation()).toBeNull();
      if (cause === 'key') value.rotateSession();
    }, afterIdentity(value) {
      if (cause === 'foreign-pid') value.storage.set('vildaCurrentPatientId', 'fictional-foreign-published');
      if (cause === 'publication-error') throw new Error('fictional publication listener failure');
    } });
    expect(h.apply()).toBe(false); expect(h.view()).toBeNull();
    h.finish(); h.ready(false); expect(h.view()).toBeNull();
    expect(h.vault.savePatient).not.toHaveBeenCalled();
  });

  it('kończy „Wczytywanie…”, gdy plan zmienił się zaraz po wczytaniu karty', () => {
    const h = setup(); expect(h.apply()).toBe(true); h.finish();
    expect(h.view()).toEqual({ state: 'loading' }); expect(h.decision).not.toHaveBeenCalled();
    h.persistence.isGrowthSessionBlocked = () => true;
    expect(h.view()).toEqual({ state: 'loading' });
    h.decision.mockReturnValue({ ready: false, state: 'hidden', planConflict: 'draft' });
    expect(h.view()).toBeNull();
  });

  it('waits for real publication and does not release cached Saved over fresh Dirty', () => {
    const h = setup(); expect(h.apply()).toBe(true); h.finish();
    for (let i = 0; i < 20; i++) expect(h.view()).toEqual({ state: 'loading' });
    expect(h.decision).not.toHaveBeenCalled();
    h.ready(true, 'saved', 'dirty'); expect(h.view()).toEqual({ state: 'loading' });
    h.ready(true, 'dirty'); expect(h.view()).toBeNull();
  });

  it('covers the existing queued restore-button callback and completes its exact local native restore', () => {
    const h = setup(); expect(h.apply()).toBe(true);
    const handlers = {}, button = h.field('restoreStateBtn');
    button.addEventListener = (type, callback) => { handlers[type] = callback; };
    h.fields.set('restoreStateBtn', button); h.api.initRestoreStateButton();
    const queued = []; h.win.setTimeout = callback => { queued.push(callback); return queued.length; };
    h.win.__vildaLoadInFlightUntil = Date.now() + 1000; h.ready(true);
    const sequence = h.api.getApplyLoadedDataSequence();
    h.api.runPatientLoadChoiceRestorePresentation(h.ticket(), () => handlers.click({ preventDefault() {} }));
    expect(queued).toHaveLength(1); expect(h.view()).toEqual({ state: 'loading' });
    expect(h.decision).not.toHaveBeenCalled();
    h.win.__vildaLoadInFlightUntil = 0; h.ready(false); queued.shift()();
    expect(h.api.getApplyLoadedDataSequence()).toBe(sequence);
    expect(h.fields.get('weight').value).toBe('46'); expect(h.view()).toEqual({ state: 'loading' });
    h.ready(true); expect(h.view()).toBeNull();
    h.ready(false); h.finish(); expect(h.view()).toBeNull();
  });

  it.each(['account', 'key', 'patient', 'apply', 'intent', 'document', 'adapter', 'panel', 'guest', 'lock', 'edit', 'clear', 'activation'])(
    'retires permanently on %s without reading the form or trusting an old choice', cause => {
      const h = setup({ shell: cause === 'activation' }); expect(h.apply()).toBe(true);
      if (cause === 'account') h.changeAccount();
      if (cause === 'key') h.rotateSession();
      if (cause === 'patient') h.storage.set('vildaCurrentPatientId', 'fictional-other-patient');
      if (cause === 'apply') h.api.applyLoadedData(record(), h.options);
      if (cause === 'intent') h.api.captureAcceptedPatientLoad({ patientId: 'fictional-next' });
      if (cause === 'document') h.win.document = { ...h.win.document };
      if (cause === 'adapter') h.win.VildaPersistence = { ...h.persistence };
      if (cause === 'panel') h.win.VildaPanelPacjent.invalidateWriteAuthority();
      if (cause === 'guest') h.win.VildaAuthUI.isGuestMode = () => true;
      if (cause === 'lock') h.vault.isUnlocked = () => false;
      if (cause === 'edit') h.win.document.dispatchEvent({ type: 'input', isTrusted: true });
      if (cause === 'clear') h.win.document.dispatchEvent({ type: 'vilda:user-state-cleared' });
      if (cause === 'activation') { h.host.shell.navigate('start'); h.host.shell.navigate('docpro'); }
      expect(h.view()).toBeNull(); h.finish(); h.ready(false); expect(h.view()).toBeNull();
      expect(h.decision).not.toHaveBeenCalled();
    },
  );

  it('a synthetic input does not cancel native hydration, while a real edit exposes Dirty', () => {
    const h = setup(); expect(h.apply()).toBe(true);
    h.win.document.dispatchEvent({ type: 'input', isTrusted: false }); expect(h.view()).toEqual({ state: 'loading' });
    h.win.document.dispatchEvent({ type: 'change', isTrusted: true }); h.ready(true, 'dirty');
    expect(h.view()).toBeNull(); h.finish(); expect(h.view()).toBeNull();
  });

  it('failed native publication retires loading and cannot be rearmed by a later status', () => {
    const h = setup(), token = h.api.captureAcceptedPatientLoad({ patientId: 'fictional-refused' });
    expect(h.api.runAcceptedPatientLoad(token, record(), {
      apply: value => h.api.applyLoadedData(value, h.options), publish() { throw new Error('fictional publication failure'); },
    })).toBe(false);
    expect(h.view()).toBeNull(); h.ready(false); expect(h.view()).toBeNull();
  });

  it.each(['error', 'saving'])('published %s retires the completed presentation', state => {
    const h = setup(); expect(h.apply()).toBe(true); h.finish(); h.ready(true, state, 'saved');
    expect(h.view()).toBeNull(); h.ready(false); expect(h.view()).toBeNull();
  });

  it('a stale choice wrapper keeps native callback semantics but cannot revive its old presentation', () => {
    const h = setup(); expect(h.apply()).toBe(true); h.finish(); h.ready(true); expect(h.view()).toBeNull();
    const callback = vi.fn(() => 17); h.ready(false);
    expect(h.api.runPatientLoadChoiceRestorePresentation(h.ticket(), callback)).toBe(17);
    expect(callback).toHaveBeenCalledOnce(); expect(h.view()).toBeNull();
  });

  it('consumes a New/dismiss ticket even while publication is still pending', () => {
    const h = setup(); expect(h.apply()).toBe(true); h.finish();
    const callback = vi.fn(); h.api.runPatientLoadChoiceRestorePresentation(h.ticket(), callback);
    h.ready(true); expect(h.view()).toBeNull(); expect(callback).toHaveBeenCalledOnce();
  });

  it('a missing native restore handler cannot leave queued loading forever', () => {
    const h = setup(); expect(h.apply()).toBe(true);
    h.api.runPatientLoadChoiceRestorePresentation(h.ticket(), () => {});
    expect(h.view()).toBeNull(); h.ready(false); expect(h.view()).toBeNull();
  });

  it.each(['failed', 'throwing'])('a %s intake restoration retires loading without changing native readiness', cause => {
    const h = setup(); expect(h.apply()).toBe(true);
    h.win.vildaGetIntakeRestoreReadiness = () => {
      if (cause === 'throwing') throw new Error('fictional readiness failure');
      return { pending: false, failed: true };
    };
    expect(h.view()).toBeNull(); expect(h.decision).not.toHaveBeenCalled();
    expect(h.api.getSaveReadiness()).toMatchObject({ ready: false, reason: 'intake-restore-failed' });
  });

  it('keeps legacy callbacks intact and retires a thrown restore callback', () => {
    const h = setup(); expect(h.apply()).toBe(true);
    expect(() => h.api.runPatientLoadChoiceRestorePresentation(h.ticket(), () => {
      throw new Error('fictional native callback failure');
    })).toThrow('fictional native callback failure');
    expect(h.view()).toBeNull();
  });
});

// P-BRAMA-WIEK-DZIEN: sejf nie otwiera pytania, którego lekarz by nie zobaczył. Zapis kończy się wtedy powodem zamiast czekać.
describe('zapis, przy którym pytania o zmiany zrobione gdzie indziej nie widać', () => {
  const warstwa = (css, { widoczna = true, menu = false, karta = false, wylogowanie = false } = {}) => ({ css, id: css.startsWith('#') ? css.slice(1) : '',
    closest: selector => menu && selector === '[data-vilda-chrome-drawer]' || wylogowanie && selector === '[data-vilda-sign-out]' ? {} : null, matches: () => false,
    querySelector: () => karta ? {} : null, getClientRects: () => widoczna ? [{}] : [] });
  const ramka = (hidden, ...warstwy) => ({ hidden, matches: () => false, ownerDocument: {
    querySelectorAll: css => warstwy.filter(item => css.split(', ').includes(item.css)) } });
  const KONTO = '#vilda-auth-ui-root', OKNO = '[role="dialog"][aria-modal="true"]';

  it.each([
    ['widoczny formularz', () => ramka(false), false],
    ['strona bez powłoki', () => null, false],
    ['ukryty panel', () => ramka(true), true],
    ['panel pod oknem powłoki', () => ramka(false, warstwa('dialog[open]')), true],
    ['panel pod Kartą pacjenta otwartą w powłoce', () => ramka(false, warstwa(KONTO, { karta: true })), true],
    ['zamknięta Karta w powłoce', () => ramka(false, warstwa(KONTO)), false],
    ['niewidoczne okno w powłoce', () => ramka(false, warstwa(OKNO, { widoczna: false })), false],
    ['menu powłoki, z którego lekarz właśnie zapisuje', () => ramka(false, warstwa(OKNO, { menu: true })), false],
    // P-WYLOGUJ-PYTANIE: okno „Wyloguj się” ustępuje pytaniu formularza. Inne okno pod nim nadal je zakrywa.
    ['okno „Wyloguj się”, z którego lekarz właśnie zapisuje', () => ramka(false, warstwa(OKNO, { wylogowanie: true })), false],
    ['okno „Wyloguj się” nad innym oknem powłoki', () => ramka(false, warstwa(OKNO, { wylogowanie: true }), warstwa('dialog[open]')), true],
    ['okno „Wyloguj się” przy ukrytym panelu', () => ramka(true, warstwa(OKNO, { wylogowanie: true })), true],
  ])('%s', async (_, frameElement, bezOkna) => {
    const h = environment();
    h.win.frameElement = frameElement();
    h.win.VildaStatusBar = { pokaz: vi.fn(() => true), wyczysc() {} };
    h.vault.savePatient.mockImplementationOnce(async (_, options) => {
      expect(!!options.przyjeteZBazy.bezOkna).toBe(bezOkna);
      throw Object.assign(new Error('Fikcyjna odmowa'), { code: 'MEASUREMENTS_CHANGED_ELSEWHERE', vildaSaveAborted: true });
    });
    expect(await h.save()).toEqual({ saved: false, reason: 'measurements-changed' });
    expect(h.vault.savePatient).toHaveBeenCalledOnce();
    expect(h.win.VildaStatusBar.pokaz.mock.calls.at(-1)[0].tekst).toBe('Nie zapisano wizyty, bo pomiary lub leczenie tego pacjenta zmieniono w innym oknie, ' +
      'na innym urządzeniu albo przez synchronizację. Kliknij „Wróć do wizyty”, a potem „Zapisz zmiany”.');
    expect(h.snapshots()).toEqual([]);
  });
});
