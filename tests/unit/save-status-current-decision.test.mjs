import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

const clone = value => value == null ? value : JSON.parse(JSON.stringify(value));
const blank = () => ({ version: 1, name: '', user: { age: null, ageMonths: 0, sex: 'M', height: null, weight: null, tannerStage: null } });
const patient = () => ({ version: 1, name: 'Fikcyjny Pacjent Bieżącego Formularza', user: { sex: 'M', age: 12, height: 150, weight: 40 } });

function environment({ loaded = false, initial, guest = false, unlocked = true, free = false } = {}) {
  const listeners = {}, windowListeners = {}, storage = new Map(), savedListeners = [], deletedListeners = [];
  const records = new Map();
  const committedSavePayloads = new WeakMap();
  let form = clone(initial || (loaded ? patient() : blank())), session = clone(form), clcr = null, sequence = 0, active = unlocked, stale = false, userId = 'fictional-current-user';
  let vaultEpoch = 1, snapshotSequence = 0, nextSavePatientId = null;
  if (loaded) storage.set('vildaCurrentPatientId', 'fictional-current-patient');
  if (loaded) records.set('fictional-current-patient', { patientId: 'fictional-current-patient', snapshots: [
    { snapshotId: 'fictional-loaded-snapshot', payload: clone(form), savedAtISO: '2026-10-30T12:00:00Z' },
  ] });
  function commit(value, options = {}) {
    const patientId = options.patientId || nextSavePatientId || storage.get('vildaCurrentPatientId') || 'fictional-created-by-own-save';
    const snapshotId = options.snapshotId || `fictional-committed-snapshot-${++snapshotSequence}`;
    const savedAtISO = new Date().toISOString();
    const previous = records.get(patientId)?.snapshots || [];
    records.set(patientId, { patientId, snapshots: [{ snapshotId, payload: clone(value), savedAtISO }, ...previous] });
    session = clone(value);
    const result = { patientId, snapshotId, savedAtISO, snapshotCount: previous.length + 1, header: { name: value.name } };
    committedSavePayloads.set(result, clone(value));
    savedListeners.forEach(fn => fn(result));
    return result;
  }
  const writes = vi.fn(), persist = vi.fn(), collect = vi.fn(() => { throw new Error('Zwykły kolektor może zapisywać Klirens — nie jest odczytem.'); });
  const pure = vi.fn(() => clone(form));
  const win = {
    VildaGrowthMode: free ? {free: () => true, pro: () => false, pending: () => false} : undefined,
    setTimeout, clearTimeout, setInterval, clearInterval, console: { debug() {} }, VildaGuestMode: guest,
    addEventListener(type, fn) { (windowListeners[type] ||= []).push(fn); },
    document: { readyState: 'complete', getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
      addEventListener(type, fn) { (listeners[type] ||= []).push(fn); }, removeEventListener() {}, dispatchEvent(event) { (listeners[event.type] || []).forEach(fn => fn(event)); return true; } },
    sessionStorage: { getItem: key => storage.get(key) ?? null, setItem(key, value) { writes(key, value); storage.set(key, String(value)); }, removeItem(key) { writes(key, null); storage.delete(key); } },
    localStorage: { getItem: () => null, setItem: writes, removeItem: writes },
    VildaVault: {
      isUnlocked: () => active, getCurrentUser: () => active ? { userId } : null,
      captureSyncOperationSession: () => Object.freeze({ userId, epoch: vaultEpoch }),
      assertSyncOperationSession(token) {
        if (!active || token.userId !== userId || token.epoch !== vaultEpoch)
          throw Object.assign(new Error('Fikcyjna zmiana właściciela zapisu.'), { code: 'SESSION_CHANGED' });
      },
      onPatientSaved(fn) { savedListeners.push(fn); },
      onPatientDeleted(fn) { deletedListeners.push(fn); },
      savePatient: async value => commit(value),
      getPatient: vi.fn(async id => clone(records.get(id) || null)),
      getCommittedSavePayload: result => clone(committedSavePayloads.get(result) || null),
    },
    CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options?.detail; } },
    VildaPanelPacjent: { nieaktualny: () => stale },
    VildaPersistence: { readMainSession: () => clone(session), readClcrSession: () => clone(clcr), isClearInProgress: () => false },
    collectUserData: collect, saveMainSessionNow: persist,
  };
  loadBrowserScript('vilda_data_import_export.js', win);
  const actualPure = win.VildaDataImportExport.captureCurrentUserDataReadOnly;
  win.VildaDataImportExport.captureCurrentUserDataReadOnly = pure;
  win.VildaDataImportExport.getApplyLoadedDataSequence = () => sequence;
  loadBrowserScript('vilda_save_status_indicator.js', win);
  const api = win.VildaSaveStatusIndicator;
  win.document.addEventListener('vilda:patient-loaded', event => {
    if (event.detail.source === 'save') storage.set('vildaCurrentPatientId', event.detail.patientId);
  });
  if (loaded) { api._onPatientLoaded({ patientId: 'fictional-current-patient', applySequence: sequence }); vi.advanceTimersByTime(150); }
  writes.mockClear(); persist.mockClear(); collect.mockClear(); pure.mockClear();
  return { api, win, writes, persist, collect, pure, storage, commit,
    form: () => clone(form), session: () => clone(session), setSession(value) { session = clone(value); }, setClcr(value) { clcr = clone(value); },
    useActualPure(fields) { win.document.getElementById = id => fields.get(id) || null; win.VildaDataImportExport.captureCurrentUserDataReadOnly = actualPure; },
    setForm(value) { form = clone(value); },
    edit() { api._debouncedOnFormChange({ isTrusted: true }); },
    patientId(value) { value == null ? storage.delete('vildaCurrentPatientId') : storage.set('vildaCurrentPatientId', value); },
    sequence() { sequence++; }, setSequence(value) { sequence = value; }, notifySaved(value) { savedListeners.forEach(fn => fn(value)); },
    notifyDeleted(value) { deletedListeners.forEach(fn => fn(value)); }, account() { userId = 'fictional-other-user'; vaultEpoch++; }, stale() { stale = true; },
    lock() { active = false; vaultEpoch++; api._onLock(); }, unlock() { active = true; api._onUnlock(); },
    // A positive save fixture uses the real per-call receipt and immutable
    // snapshot readback. Generic vault notifications deliberately remain bare.
    async saved(id = 'fictional-current-patient') {
      nextSavePatientId = id;
      return win.VildaDataImportExport.saveUserDataWithReceipt({ collectUserData: () => clone(form) });
    },
  };
}

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-10-31T12:00:00Z')); });
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); });

describe('current destructive-action save decision is synchronous and read-only', () => {
  it('porównuje przesłany formularz, odrzucając późniejszy pomiar lub zmianę pacjenta', () => {
    const h = environment({ loaded: true });
    const submitted = h.api.getCurrentDecision();
    expect(h.api.isSubmittedFormCurrent(submitted.scope)).toBe(true);
    const changed = h.form();
    changed.user.weight = 43;
    h.setForm(changed);
    expect(h.api.isSubmittedFormCurrent(submitted.scope)).toBe(false);
    h.setForm(patient());
    h.patientId('inny-pacjent');
    expect(h.api.isSubmittedFormCurrent(submitted.scope)).toBe(false);
  });

  it('protects an edit before the400ms cached indicator debounce without flushing or publishing anything', () => {
    const h = environment(); expect(h.api.getState()).toBe('hidden'); h.setForm(patient()); h.edit(); vi.advanceTimersByTime(227);
    const raw = [...h.storage], session = h.session(), timers = vi.getTimerCount(), reference = h.api.getReferenceFingerprint();
    const decision = h.api.getCurrentDecision(); expect(decision).toMatchObject({ ready: true, state: 'new_patient' });
    expect(h.api.getState()).toBe('hidden'); expect(h.api.getReferenceFingerprint()).toBe(reference); expect([...h.storage]).toEqual(raw); expect(h.session()).toEqual(session); expect(vi.getTimerCount()).toBe(timers);
    expect(h.persist).not.toHaveBeenCalled(); expect(h.collect).not.toHaveBeenCalled(); expect(h.writes).not.toHaveBeenCalled(); expect(h.pure).toHaveBeenCalledTimes(1);
  });
  it.each([
    ['onsetAgeYears', 11], ['menarcheAgeYears', 12.5], ['heightAtMenarcheCm', 152.5], ['boneAgeAtMenarcheYears', 12], ['gnrhaStartAgeYears', 9], ['gnrhaStopAgeYears', 11], ['gnrhaStatus', 'brak'], ['cdgpDeclared', 'nie'],
  ])('protects puberty-only %s without anthropometry or a patient name', (field, value) => {
    const h = environment(), valueOnly = blank(); valueOnly.puberty = { [field]: value }; h.setForm(valueOnly);
    expect(h.api.getCurrentDecision()).toMatchObject({ ready: true, state: 'new_patient' }); expect(h.writes).not.toHaveBeenCalled();
  });
  it('protects a legacy Tanner-only value while ignoring its blank default', () => {
    const h = environment(); expect(h.api.getCurrentDecision()).toMatchObject({ ready: true, state: 'hidden' });
    const value = blank(); value.user.tannerStage = '1'; h.setForm(value); expect(h.api.getCurrentDecision().state).toBe('new_patient');
  });
  it.each(['G', 'Th', 'P'])('protects a detailed %s-only observation without anthropometry', axis => {
    const h = environment(), value = blank(); value.user.pubertyAssessment = { version: 1, sex: axis === 'Th' ? 'F' : 'M', observations: { [axis]: { stage: 2, observedAtISO: null, ageMonths: null, source: 'clinician-entry' } } }; h.setForm(value);
    expect(h.api.getCurrentDecision()).toMatchObject({ ready: true, state: 'new_patient' });
  });
  it('keeps empty/default controls hidden and a saved default-only refresh saved', () => {
    const defaults = { adultVitals: { guideline: 'ESC' }, bp: { population: 'healthy' }, respiratory: { population: 'healthy', state: 'awake' }, plan: { palFactor: 1.4, palWybrany: false, dietLevel: 'normal', dietaWybrana: false } };
    const empty = environment(); empty.setForm({ ...blank(), ...defaults }); expect(empty.api.getCurrentDecision().state).toBe('hidden');
    // A real full saved collector already includes the automatic PAL section.
    const h = environment({ loaded: true, initial: { ...patient(), plan: { palFactor: 1.4, palWybrany: false, dietaWybrana: false } } }); h.setForm({ ...patient(), ...defaults }); expect(h.api.getCurrentDecision()).toMatchObject({ ready: true, state: 'saved' }); expect(h.writes).not.toHaveBeenCalled();
  });
  it('compares live fields against the reference while the persisted session remains unchanged', () => {
    const h = environment({ loaded: true }), value = patient(); value.user.weight = 41; h.setForm(value);
    expect(h.api.getState()).toBe('saved'); expect(h.api.getCurrentDecision().state).toBe('dirty'); expect(h.session().user.weight).toBe(40);
    h.setForm(patient()); expect(h.api.getCurrentDecision().state).toBe('saved'); h.setForm(blank()); expect(h.api.getCurrentDecision().state).toBe('dirty'); expect(h.persist).not.toHaveBeenCalled();
  });
  it.each(['docpro', 'klirens'])('uses the actual owned-field collector on %s without inventing edits in unowned saved sections', page => {
    const h = environment({ loaded: true }), fields = new Map();
    const put = (id, value) => fields.set(id, { id, value, checked: false, style: {}, dataset: {}, getAttribute: () => null, addEventListener() {} });
    for (const [id, value] of Object.entries({ name: patient().name, age: '12', ageMonths: '0', sex: 'M', height: '150', weight: '40', tannerStage: '2', intakePal: '1.8', palFactor: '1.4', dietLevel: 'normal', pubertyOnsetAge: '9' })) put(id, value);
    h.useActualPure(fields); const renal = { version: 2, inputs: { Scr: '1.25' } }; h.setClcr(renal);
    const saved = h.win.VildaDataImportExport.captureCurrentUserDataReadOnly({ base: { ...patient(), clcr: renal, intake: { pal: '1.8', history: [{ ageMonths: 130, height: 140 }], estKcalPerDay: 2000 }, foods: { snacks: [{ key: 'fictional', qty: 1 }], meals: [] }, extension: { preserved: true } } });
    h.setSession(saved); h.api._onPatientLoaded({ patientId: 'fictional-current-patient', applySequence: h.win.VildaDataImportExport.getApplyLoadedDataSequence() }); vi.advanceTimersByTime(150);
    for (const id of ['intakePal', 'palFactor', 'dietLevel']) fields.delete(id);
    if (page === 'klirens') { fields.delete('tannerStage'); fields.delete('pubertyOnsetAge'); put('clcrForm', ''); h.win.VildaClcrSessionRuntime = { captureCurrentSessionReadOnly: () => clone(renal), saveNow: h.persist }; }
    h.collect.mockClear(); h.persist.mockClear(); h.writes.mockClear(); const previous = h.session();
    expect(h.api.getCurrentDecision()).toMatchObject({ ready: true, state: 'saved' }); fields.get('weight').value = ''; expect(h.api.getCurrentDecision().state).toBe('dirty'); fields.get('weight').value = '40'; expect(h.api.getCurrentDecision().state).toBe('saved');
    expect(h.session()).toEqual(previous); expect(h.writes).not.toHaveBeenCalled(); expect(h.persist).not.toHaveBeenCalled(); expect(h.collect).not.toHaveBeenCalled();
  });
  it('uses the canonical separate renal session when Start does not own a renal form and its nested draft is null', () => {
    const h = environment({ loaded: true, initial: { ...patient(), clcr: null } }), renal = { version: 2, inputs: { Scr: '1.25' } };
    h.setClcr(renal); h.api._onPatientLoaded({ patientId: 'fictional-current-patient', applySequence: h.win.VildaDataImportExport.getApplyLoadedDataSequence() }); vi.advanceTimersByTime(150); h.writes.mockClear(); h.collect.mockClear(); h.persist.mockClear();
    const reference = h.api.getReferenceFingerprint(); expect(JSON.parse(reference).clcr.inputs.Scr).toBe('1.25'); expect(h.api.getCurrentDecision()).toMatchObject({ ready: true, state: 'saved' }); expect(h.writes).not.toHaveBeenCalled(); expect(h.collect).not.toHaveBeenCalled(); expect(h.persist).not.toHaveBeenCalled();
  });
  it('protects the actual legacy puberty-only DOM capture immediately without calling the flushing collector', () => {
    const h = environment(), fields = new Map([['pubertyOnsetAge', { id: 'pubertyOnsetAge', value: '11', getAttribute: () => null }]]); h.useActualPure(fields);
    const before = h.session(); expect(h.api.getCurrentDecision()).toMatchObject({ ready: true, state: 'new_patient' }); expect(h.session()).toEqual(before); expect(h.collect).not.toHaveBeenCalled(); expect(h.persist).not.toHaveBeenCalled(); expect(h.writes).not.toHaveBeenCalled();
  });
  it('does not let a cached ERROR hide actual unsaved data or pending SAVE appear ready', () => {
    const h = environment({ loaded: true }), value = patient(); value.user.weight = 44; h.setForm(value); h.api.notifySaveFailed('Fikcyjny błąd zapisu.');
    expect(h.api.getState()).toBe('error'); expect(h.api.getCurrentDecision()).toMatchObject({ ready: true, state: 'dirty' }); h.api._forceTransition('saving'); expect(h.api.getCurrentDecision().ready).toBe(false);
  });
  it.each(['unchanged','form','account','load','reference'])('a rejected save can renew only an identical open draft: %s', change => {
    const h = environment({loaded:true}), value = patient();
    value.user.weight = 44; h.setForm(value);
    const original = h.api.getCurrentDecision();
    expect(h.api.getUnchangedDecisionAfterSaveError(original.scope)).toBeNull();
    h.api.notifySaveFailed('Fikcyjny błąd zapisu.');
    if (change === 'form') { value.user.weight = 45; h.setForm(value); }
    if (change === 'account') h.account();
    if (change === 'load') h.sequence();
    if (change === 'reference') h.storage.delete('vilda-save-ref-v1');
    const renewed = h.api.getUnchangedDecisionAfterSaveError(original.scope);
    if (change === 'unchanged') {
      expect(renewed).toMatchObject({ready:true, state:'dirty'});
      expect(h.api.isCurrentDecision(renewed.scope)).toBe(true);
    } else expect(renewed).toBeNull();
  });
  // P-BRAMA-WIEK-DZIEN: „Anuluj zapis” in the question about changed measurements is not an error, so no ERROR state follows.
  it.each(['unchanged','form','account','load','reference','next save'])('a cancelled save can renew only an identical open draft: %s', async change => {
    const h = environment({loaded:true}), value = patient();
    value.user.weight = 44; h.setForm(value);
    const original = h.api.getCurrentDecision();
    expect(h.api.getUnchangedDecisionAfterSaveError(original.scope)).toBeNull();
    h.win.VildaVault.savePatient = async () => { throw Object.assign(new Error('Fikcyjne anulowanie zapisu.'), {vildaSaveAborted:true}); };
    expect(await h.win.VildaDataImportExport.saveUserDataWithReceipt({collectUserData:h.form})).toMatchObject({saved:false,reason:'cancelled'});
    expect(h.api.getState()).toBe('dirty');
    expect(h.api.isCurrentDecision(original.scope)).toBe(false);
    if (change === 'form') { value.user.weight = 45; h.setForm(value); }
    if (change === 'account') h.account();
    if (change === 'load') h.sequence();
    if (change === 'reference') h.storage.delete('vilda-save-ref-v1');
    if (change === 'next save') h.api._onStateRestored();
    const renewed = h.api.getUnchangedDecisionAfterSaveError(original.scope);
    if (change === 'unchanged') {
      expect(renewed).toMatchObject({ready:true, state:'dirty'});
      expect(h.api.isCurrentDecision(renewed.scope)).toBe(true);
    } else expect(renewed).toBeNull();
  });
  it('stops a real pending main-save operation even before the cached header has entered SAVING', () => {
    const h = environment(); h.setForm(patient()); h.win.VildaDataImportExport.isSaveUserDataPending = () => true;
    expect(h.api.getState()).toBe('hidden'); expect(h.api.getCurrentDecision().ready).toBe(false); expect(h.pure).not.toHaveBeenCalled(); expect(h.writes).not.toHaveBeenCalled();
  });
  it('ignores an empty detailed-assessment wrapper and does not mutate a frozen live candidate', () => {
    const h = environment(), value = blank(); value.user.pubertyAssessment = { version: 1, sex: 'M', observations: { G: null, Th: null, P: null } }; value.user.pubertyAssessmentVisit = { version: 1, currentAxes: [], ownerPatientId: null };
    Object.freeze(value.user.pubertyAssessment); Object.freeze(value.user); Object.freeze(value); h.pure.mockReturnValue(value);
    expect(h.api.getCurrentDecision()).toMatchObject({ ready: true, state: 'hidden' }); expect(value.user.pubertyAssessment.observations.G).toBeNull(); expect(h.writes).not.toHaveBeenCalled();
  });
  it.each(['patient', 'sequence', 'account', 'lock', 'generation', 'edit'])('%s invalidates an earlier exact content decision', boundary => {
    const h = environment({ loaded: true }), decision = h.api.getCurrentDecision(); expect(h.api.isCurrentDecision(decision.scope)).toBe(true);
    if (boundary === 'patient') h.patientId('fictional-other-patient'); if (boundary === 'sequence') h.sequence(); if (boundary === 'account') h.account(); if (boundary === 'lock') h.lock(); if (boundary === 'generation') h.api._onStateRestored(); if (boundary === 'edit') { const value = patient(); value.user.weight = 42; h.setForm(value); }
    expect(h.api.isCurrentDecision(decision.scope)).toBe(false);
  });
  it('uses the existing readonly vault session ticket to reject a same-account adapter or key change', () => {
    const h = environment({ loaded: true }); let revision = 1;
    h.win.VildaVault.captureSyncOperationSession = () => Object.freeze({ revision }); h.win.VildaVault.assertSyncOperationSession = token => { if (token.revision !== revision) throw Object.assign(new Error('Fikcyjna zmiana adaptera/klucza'), { code: 'SESSION_CHANGED' }); };
    const decision = h.api.getCurrentDecision(); expect(h.api.isCurrentDecision(decision.scope)).toBe(true); revision++;
    expect(h.api.isCurrentDecision(decision.scope)).toBe(false); expect(h.api.isCurrentDecisionAfterSave(decision.scope, { patientId: 'fictional-current-patient' })).toBe(false); expect(h.writes).not.toHaveBeenCalled(); expect(h.persist).not.toHaveBeenCalled();
  });
  it.each(['restore', 'publication', 'stale', 'collector'])('%s gives a non-ready decision without publishing a new reference', boundary => {
    const h = environment({ loaded: true }), raw = [...h.storage];
    if (boundary === 'restore') h.win.__vildaPersistRestoring = true; if (boundary === 'publication') h.api._onStateRestored(); if (boundary === 'stale') h.stale(); if (boundary === 'collector') h.pure.mockImplementation(() => { throw new Error('Fikcyjny brak bieżącego odczytu.'); });
    const before = [...h.storage]; expect(h.api.getCurrentDecision().ready).toBe(false); expect([...h.storage]).toEqual(before); expect(raw).toEqual(before);
  });
  it.each([{ guest: true }, { unlocked: false }])('retains the established anonymous hidden passthrough (%j)', options => {
    const h = environment(options); h.setForm(patient()); expect(h.api.getCurrentDecision()).toMatchObject({ ready: true, state: 'hidden' }); expect(h.pure).not.toHaveBeenCalled();
  });
  it('keeps a same-owner failed-save callback current without accepting it as saved or weakening the content fence', async () => {
    const h = environment({ loaded: true }), value = patient(); value.user.weight = 41; h.setForm(value); h.api._forceTransition('dirty'); const decision = h.api.getCurrentDecision();
    h.win.VildaVault.savePatient=async()=>{throw new Error('Fikcyjny brak zapisu.')};
    expect((await h.win.VildaDataImportExport.saveUserDataWithReceipt({collectUserData:h.form})).saved).toBe(false);
    expect(h.api.isCurrentDecision(decision.scope)).toBe(false); expect(h.api.isCurrentDecisionOwner(decision.scope)).toBe(true); expect(h.api.isCurrentDecisionAfterSave(decision.scope, { patientId: 'fictional-current-patient' })).toBe(false);
    h.account(); expect(h.api.isCurrentDecisionOwner(decision.scope)).toBe(false);
  });
  it('accepts its unchanged successful save after indicator generation/reference publication changed', async () => {
    const h = environment({ loaded: true }), value = patient(); value.user.weight = 41; h.setForm(value); const decision = h.api.getCurrentDecision(); const receipt = await h.saved();
    expect(receipt.saved).toBe(true);
    expect(h.api.isCurrentDecision(decision.scope)).toBe(false); expect(h.api.isCurrentDecisionAfterSave(decision.scope, receipt)).toBe(true);
    value.user.weight = 42; h.setForm(value); expect(h.api.isCurrentDecisionAfterSave(decision.scope, receipt)).toBe(false);
  });
  // P-BRAMA-WIEK-DZIEN: „Przyjmij dane z bazy” writes the accepted day into the record and into the form in the same save.
  it('after accepted measurements continues only when the whole form equals the record of this very save', async () => {
    const row = dateISO => ({ageMonths:138,height:146,weight:37,dateISO});
    const withHistory = (dateISO, weight = 41) => { const value = patient(); value.user.weight = weight; value.advanced = {data:{measurements:[row(dateISO)]}}; return value; };
    const h = environment({loaded:true, initial:withHistory('2026-04-17', 40)});
    h.setForm(withHistory('2026-04-17')); const decision = h.api.getCurrentDecision();
    h.win.VildaVault.savePatient = async () => h.commit(withHistory('2026-04-20'));
    const saved = await h.win.VildaDataImportExport.saveUserDataWithReceipt({collectUserData:h.form}), receipt = {...saved, acceptedHistory:true};
    expect(saved).toMatchObject({saved:true, referenceVerified:true});
    const current = value => h.api.isCurrentDecisionAfterSave(decision.scope, value);
    expect(current(receipt)).toBe(false);
    h.setForm(withHistory('2026-04-20'));
    expect([current(receipt), current(saved)]).toEqual([true, false]);
    expect(current({...receipt, snapshotId:'fictional-other-snapshot'})).toBe(false);
    expect(current({...receipt, referenceVerified:false})).toBe(false);
    h.setForm(withHistory('2026-04-20', 42)); expect(current(receipt)).toBe(false);
    h.setForm(withHistory('2026-04-20')); expect(current(receipt)).toBe(true);
    h.account(); expect(current(receipt)).toBe(false);
  });
  it('accepts the actual per-call successful receipt with new PID while its own source-save publication is still queued', async () => {
    const h = environment(); h.setSequence(0); h.setForm(patient());
    h.win.VildaVault.captureSyncOperationSession = () => ({}); h.win.VildaVault.assertSyncOperationSession = () => true;
    h.win.document.addEventListener('vilda:patient-loaded', event => { if (event.detail.source === 'save') h.patientId(event.detail.patientId); });
    h.win.VildaVault.savePatient = async value => h.commit(value, { patientId: 'fictional-real-pipeline-new', snapshotId: 'fictional-real-pipeline-snapshot' });
    const captured = h.api.getCurrentDecision(); const receipt = await h.win.VildaDataImportExport.saveUserDataWithReceipt({ collectUserData: h.form });
    expect(receipt).toMatchObject({ saved: true, patientId: 'fictional-real-pipeline-new' }); expect(h.api.getCurrentDecision().ready).toBe(false);
    expect(h.win.VildaVault.getPatient).not.toHaveBeenCalled();
    expect(h.api.isCurrentDecisionAfterSave(captured.scope, receipt)).toBe(true); expect(h.api.isCurrentDecisionOwner(captured.scope)).toBe(false);
  });
  it('allows only the explicitly confirmed new-patient ID after a successful own save', async () => {
    const h = environment(); h.setForm(patient()); const decision = h.api.getCurrentDecision(); const receipt = await h.saved('fictional-created-by-own-save');
    expect(receipt.saved).toBe(true);
    expect(h.api.isCurrentDecisionAfterSave(decision.scope, { ...receipt, patientId: 'fictional-unrelated-ack' })).toBe(false); expect(h.api.isCurrentDecisionAfterSave(decision.scope, receipt)).toBe(true);
    h.lock(); h.unlock(); expect(h.api.isCurrentDecisionAfterSave(decision.scope, receipt)).toBe(false);
  });

  it('does not treat a foreign vault save as proof that an anonymous live draft was saved', () => {
    const h = environment(); h.setForm(patient()); h.setSession(patient());
    const previous = h.api.getState();
    h.notifySaved({ patientId: 'fictional-unrelated-vault-save', header: { name: 'Fikcyjny obcy pacjent' } });
    // A foreign ACK cannot bless the current DOM or invent a saved baseline.
    expect(h.storage.has('vildaCurrentPatientId')).toBe(false); expect(h.api.getState()).toBe(previous); expect(h.api.getReferenceFingerprint()).toBeNull();
    expect(h.api.getCurrentDecision()).toMatchObject({ ready: true, state: 'new_patient' });
  });
  it('retains the captured decision through real ordinary puberty anchoring and300/400ms callbacks', () => {
    const initial=patient();initial.user.ageMonths=0;initial.user.pubertyAssessment={version:1,sex:'M',observations:{G:{stage:2,ageMonths:144,observedAtISO:null,source:'clinician-entry'},Th:null,P:null}};
    initial.user.pubertyAssessmentVisit={version:1,visitId:'fictional-catchup-visit',currentAxes:['G'],ownerPatientId:'fictional-current-patient',reference:{sex:'M',ageMonths:144,measuredAtISO:null}};
    const h=environment({loaded:true,initial}),fields=new Map();
    for(const[id,value]of Object.entries({name:initial.name,age:'12',ageMonths:'0',sex:'M',height:'150',weight:'40'}))fields.set(id,{id,value,checked:false,dataset:{},style:{},getAttribute:()=>null,addEventListener(){}});
    h.useActualPure(fields);h.win.crypto=crypto;h.win.VildaAuthUI={isBootReady:()=>true};h.win.VildaDobAge={readMeasuredAtISO:()=>null};
    h.win.VildaPersistence.getStorage=()=>h.win.sessionStorage;const write=vi.fn(value=>{h.setSession(value);return true});h.win.VildaPersistence.writeMainSession=write;
    h.setSession(null);h.win.VildaDataImportExport.restoreMainSessionIfAny();h.setSession(initial);
    loadBrowserScript('vilda_puberty_assessment.js',h.win);loadBrowserScript('vilda_puberty_assessment_state.js',h.win);
    const carrier=h.win.VildaPubertyAssessmentState;carrier.load(initial,{restore:true});expect(carrier.editObservation('P',3)).toEqual({ok:true});
    fields.get('age').value='13';h.win.document.dispatchEvent({type:'input',target:fields.get('age'),isTrusted:true});
    function rawAge(){h.win.__vildaPersistRestoring=true;const raw=carrier.capture().raw;h.win.__vildaPersistRestoring=false;return raw.observations.G.ageMonths}
    expect(rawAge()).toBe(144);const decision=h.api.getCurrentDecision();expect(decision).toMatchObject({ready:true,state:'dirty'});expect(rawAge()).toBe(144);
    vi.advanceTimersByTime(400);expect(write).toHaveBeenCalled();expect(rawAge()).toBe(156);expect(h.session().user.pubertyAssessment.observations.G.ageMonths).toBe(156);expect(h.api.isCurrentDecision(decision.scope)).toBe(true);
    expect(carrier.editObservation('P',4)).toEqual({ok:true});expect(h.api.isCurrentDecision(decision.scope)).toBe(false);
  });
  it('accepts unchanged actual detailed puberty after its real own save pipeline', async () => {
    const h=environment(),fields=new Map();h.setSequence(0);
    for(const[id,value]of Object.entries({name:'Fikcyjna Alicja',firstName:'Alicja',lastName:'Fikcyjna',age:'12',ageMonths:'0',sex:'F',height:'150',weight:'40',pubertyMenarcheAge:'11.5'}))fields.set(id,{id,value,checked:false,dataset:{},style:{},getAttribute:()=>null,addEventListener(){}});
    h.useActualPure(fields);h.win.crypto=crypto;h.win.VildaAuthUI={isBootReady:()=>true};h.win.VildaDobAge={readMeasuredAtISO:()=>null};
    h.win.VildaPersistence.getStorage=()=>h.win.sessionStorage;h.win.VildaPersistence.writeMainSession=value=>{h.setSession(value);return true};
    h.setSession(null);h.win.VildaDataImportExport.restoreMainSessionIfAny();
    loadBrowserScript('vilda_puberty_assessment.js',h.win);loadBrowserScript('vilda_puberty_assessment_state.js',h.win);
    const carrier=h.win.VildaPubertyAssessmentState;carrier.load({user:{sex:'F'}},{restore:true});expect(carrier.editObservation('Th',3)).toEqual({ok:true});
    h.win.VildaVault.captureSyncOperationSession=()=>({});h.win.VildaVault.assertSyncOperationSession=()=>true;
    h.win.document.addEventListener('vilda:patient-loaded',event=>{if(event.detail.source==='save')h.patientId(event.detail.patientId)});
    h.win.VildaVault.savePatient=async value=>h.commit(value,{patientId:'fictional-real-detailed-new',snapshotId:'fictional-detailed-snapshot'});
    const captured=h.api.getCurrentDecision();expect(captured).toMatchObject({ready:true,state:'new_patient'});
    const receipt=await h.win.VildaDataImportExport.saveUserDataWithReceipt();expect(receipt.saved).toBe(true);
    const actual=h.api.isCurrentDecisionAfterSave(captured.scope,receipt);
    expect(actual).toBe(true);
  });
  it.each(['other-visit','foreign-owner','clinical-edit','unconfirmed-receipt'])('rejects %s while considering the explicit new-patient visit-owner handoff', async boundary => {
    const h=environment(),value=patient();value.user.pubertyAssessment={version:1,sex:'M',observations:{G:{stage:2,ageMonths:144,source:'clinician-entry'}}};
    value.user.pubertyAssessmentVisit={version:1,visitId:'fictional-own-save-visit',currentAxes:['G'],ownerPatientId:null,reference:{sex:'M',ageMonths:144}};
    h.setForm(value);const captured=h.api.getCurrentDecision();const confirmed=await h.saved('fictional-own-created');expect(confirmed.saved).toBe(true);
    value.user.pubertyAssessmentVisit.ownerPatientId='fictional-own-created';
    if(boundary==='other-visit')value.user.pubertyAssessmentVisit.visitId='fictional-other-visit';
    if(boundary==='foreign-owner')value.user.pubertyAssessmentVisit.ownerPatientId='fictional-foreign-owner';
    if(boundary==='clinical-edit')value.user.pubertyAssessment.observations.G.stage=3;
    h.setForm(value);const before=h.form(),reference=h.api.getReferenceFingerprint();
    const receipt={...confirmed,saved:boundary!=='unconfirmed-receipt'};
    expect(h.api.isCurrentDecisionAfterSave(captured.scope,receipt)).toBe(false);
    expect(h.form()).toEqual(before);expect(h.api.getReferenceFingerprint()).toBe(reference);
  });

  const clinicalVisit = () => ({ version: 1, visitId: '6830e5e9-17e5-4d1b-84dd-4b39ded3c5e6', patientId: null,
    clinicalDateISO: '2026-10-31', createdAtISO: '2026-10-31T12:00:00.000Z', origin: 'explicit' });
  it.each([false, true])('accepts only owner binding after first clinical-visit save (puberty=%s)', async puberty => {
    const h=environment(),value=patient();value.visit=clinicalVisit();
    if(puberty)value.user.pubertyAssessmentVisit={version:1,visitId:'fictional-separate-puberty-visit',ownerPatientId:null,currentAxes:['G']};
    h.setForm(value);const captured=h.api.getCurrentDecision();
    h.win.VildaVault.savePatient=async incoming=>{
      const committed=clone(incoming);committed.visit.patientId='fictional-own-created';
      const result=h.commit(committed,{patientId:'fictional-own-created'});
      committed.user.pubertyAssessmentVisit&&(committed.user.pubertyAssessmentVisit.ownerPatientId='fictional-own-created');
      h.setForm(committed);return result;
    };
    const receipt=await h.saved('fictional-own-created');expect(receipt.saved).toBe(true);
    expect(h.api.isCurrentDecisionAfterSave(captured.scope,receipt)).toBe(true);
    vi.advanceTimersByTime(150);expect(h.api.getCurrentDecision()).toMatchObject({ready:true,state:'saved'});
    const unchanged=h.form(),reference=h.api.getReferenceFingerprint();
    expect(h.api.isCurrentDecisionAfterSave(captured.scope,receipt)).toBe(true);
    expect(h.form()).toEqual(unchanged);expect(h.api.getReferenceFingerprint()).toBe(reference);
  });
  it.each(['unchanged','different-visit','different-date','different-provenance','foreign-owner','clinical-edit','unconfirmed','account-change'])('checks the complete clinical visit after first save: %s', async boundary => {
    const h=environment(),value=patient();value.visit=clinicalVisit();h.setForm(value);
    const captured=h.api.getCurrentDecision(),receipt=await h.saved('fictional-own-created');
    value.visit.patientId='fictional-own-created';
    if(boundary==='different-visit')value.visit.visitId='b4456525-c7fb-43d3-8bd2-dd263b00d3ee';
    if(boundary==='different-date')value.visit.clinicalDateISO='2026-10-30';
    if(boundary==='different-provenance')value.visit.origin='legacy-inferred';
    if(boundary==='foreign-owner')value.visit.patientId='fictional-other-patient';
    if(boundary==='clinical-edit')value.user.weight=41;
    h.setForm(value);
    if(boundary==='account-change')h.account();
    const checked={...receipt,saved:boundary!=='unconfirmed'};
    expect(h.api.isCurrentDecisionAfterSave(captured.scope,checked)).toBe(boundary==='unchanged');
  });
  it.each(['unchanged','different-visit','different-date','clinical-edit','wrong-snapshot','unconfirmed'])('proves first visit allocated by native save from its committed witness: %s', async boundary => {
    const h=environment();h.setForm(patient());const captured=h.api.getCurrentDecision();
    h.win.VildaVault.savePatient=async incoming=>{
      const committed=clone(incoming);committed.visit={...clinicalVisit(),patientId:'fictional-own-created'};
      const result=h.commit(committed,{patientId:'fictional-own-created'});h.setForm(committed);return result;
    };
    const receipt=await h.saved('fictional-own-created');expect(receipt.saved).toBe(true);
    const live=h.form();
    if(boundary==='different-visit')live.visit.visitId='b4456525-c7fb-43d3-8bd2-dd263b00d3ee';
    if(boundary==='different-date')live.visit.clinicalDateISO='2026-10-30';
    if(boundary==='clinical-edit')live.user.weight=41;
    h.setForm(live);
    const checked={...receipt,saved:boundary!=='unconfirmed',snapshotId:boundary==='wrong-snapshot'?'fictional-other-snapshot':receipt.snapshotId};
    expect(h.api.isCurrentDecisionAfterSave(captured.scope,checked)).toBe(boundary==='unchanged');
  });
});

// P-WIZYTA-PRZYDZIAL (2026-11-19): autozapis i sprawdzenia stanu nadają formularzowi identyfikator wizyty
// (VildaVisitContext.capture), a odczyt decyzji strażnika tego nie robi. Gdy nadanie wypadło przy otwartym oknie
// „Niezapisane zmiany” (np. skok z Terminarza do punktu GH w DocPro), „Odrzuć” kończyło się komunikatem
// „Formularz zmienił się” i anulowało skok, choć lekarz niczego nie zmienił.
describe('first visit allocated while the unsaved-changes decision is open', () => {
  const nowaWizyta = (patientId) => ({ version: 1, visitId: '0f1d7a52-3b0c-4c55-9a7e-2d4b8c6e1f30', patientId,
    clinicalDateISO: '2026-10-31', createdAtISO: new Date().toISOString(), origin: 'explicit' });
  function brudnyWczytany() {
    const h = environment({ loaded: true }), value = patient(); value.user.weight = 41; h.setForm(value);
    const decision = h.api.getCurrentDecision(); expect(decision).toMatchObject({ ready: true, state: 'dirty' });
    vi.advanceTimersByTime(700);
    return { h, value, decision };
  }
  it.each([
    ['allocated', true], ['allocated-unbound', true], ['allocated-and-edited', false], ['loaded-older-visit', false], ['foreign-owner', false],
    ['legacy-inferred', false], ['account-change', false],
  ])('%s → current=%s', (boundary, expected) => {
    const { h, value, decision } = brudnyWczytany();
    value.visit = nowaWizyta('fictional-current-patient');
    // Formularz niezwiązany jeszcze z wczytanym rekordem (np. DocPro po odtworzeniu sesji) dostaje wizytę bez pacjenta.
    if (boundary === 'allocated-unbound') value.visit.patientId = null;
    if (boundary === 'allocated-and-edited') value.user.height = 151;
    if (boundary === 'loaded-older-visit') value.visit.createdAtISO = '2026-10-30T09:00:00.000Z';
    if (boundary === 'foreign-owner') value.visit.patientId = 'fictional-other-patient';
    if (boundary === 'legacy-inferred') value.visit.origin = 'legacy-inferred';
    h.setForm(value);
    if (boundary === 'account-change') h.account();
    expect(h.api.isCurrentDecision(decision.scope)).toBe(expected);
    expect(h.persist).not.toHaveBeenCalled(); expect(h.collect).not.toHaveBeenCalled();
  });
  it('a decision that already had a visit does not accept a different one', () => {
    const h = environment({ loaded: true }), value = patient(); value.user.weight = 41;
    value.visit = { ...nowaWizyta('fictional-current-patient'), visitId: 'a3c5e7f9-1b2d-4f60-8a1c-3e5f7a9b1c2d' }; h.setForm(value);
    const decision = h.api.getCurrentDecision(); expect(decision.state).toBe('dirty');
    vi.advanceTimersByTime(700); value.visit = nowaWizyta('fictional-current-patient'); h.setForm(value);
    expect(h.api.isCurrentDecision(decision.scope)).toBe(false);
  });
  it('compares dose number, indication and drug with the selected visit even if the old tab reference omitted its calculator settings', () => {
    const visit = nowaWizyta('fictional-current-patient');
    const therapyPoint = {id: 'fictional-point', type: 'continue', dosePerKg: 0.4};
    const initial = {...patient(), visit, bisphosTherapyPoints: [therapyPoint]};
    const h = environment({loaded: true, initial});
    let baseline = null;
    h.win.VildaHomeEncounter = {getVisitBisphosBaseline: (pid, vid) =>
      pid === visit.patientId && vid === visit.visitId ? baseline : undefined};
    const defaults = {indication: 'oi', drug: null, doseNumber: 'first'};
    const chosen = {indication: 'osteoporoza', drug: 'zomikos', doseNumber: 'maintenance'};
    h.setForm({...initial, bisphos: defaults});
    expect(h.api.getCurrentDecision().state).toBe('saved');
    for (const key of Object.keys(chosen)) {
      h.setForm({...initial, bisphos: {...defaults, [key]: chosen[key]}});
      expect(h.api.getCurrentDecision().state, key).toBe('dirty');
    }
    h.setForm({...initial, bisphos: chosen});
    const pending = h.api.getCurrentDecision();
    baseline = {...chosen};
    expect(h.api.getCurrentDecision().state).toBe('saved');
    expect(h.api.isSubmittedFormCurrent(pending.scope)).toBe(true);
    h.setForm({...initial, bisphos: {...chosen, doseNumber: 'subsequent'}});
    expect(h.api.isSubmittedFormCurrent(pending.scope)).toBe(false);
    h.setForm({...initial, bisphos: defaults});
    expect(h.api.getCurrentDecision().state).toBe('dirty');
    h.setForm({...initial, bisphos: chosen, bisphosTherapyPoints: [{...therapyPoint, dosePerKg: 0.5}]});
    expect(h.api.getCurrentDecision().state).toBe('dirty');
  });
  it('a new patient form accepts its own first visit (no patient id yet)', () => {
    const h = environment(); h.setForm(patient());
    const decision = h.api.getCurrentDecision(); expect(decision).toMatchObject({ ready: true, state: 'new_patient' });
    vi.advanceTimersByTime(700); h.setForm({ ...patient(), visit: nowaWizyta(null) });
    expect(h.api.isCurrentDecision(decision.scope)).toBe(true);
    h.setForm({ ...patient(), visit: nowaWizyta('fictional-current-patient') });
    expect(h.api.isCurrentDecision(decision.scope), 'wizyta z identyfikatorem pacjenta, którego formularz nie ma').toBe(false);
  });
  it('own save from the dialog after the allocation is still the decided content', async () => {
    const { h, value, decision } = brudnyWczytany();
    value.visit = nowaWizyta('fictional-current-patient'); h.setForm(value);
    const receipt = await h.saved('fictional-current-patient'); expect(receipt.saved).toBe(true);
    expect(h.api.isCurrentDecisionAfterSave(decision.scope, receipt)).toBe(true);
    value.user.height = 151; h.setForm(value);
    expect(h.api.isCurrentDecisionAfterSave(decision.scope, receipt), 'edycja po zapisie').toBe(false);
  });
});

// P-FORMULARZ-BEZ-KARTY (owner decision 2026-12-02): the form holds a kartoteka
// patient's data while the tab has no card ID. The decision stays new_patient;
// only the separate qualifier and the title say so. Fictional data only.
describe('P-FORMULARZ-BEZ-KARTY: a kartoteka form without an open card is qualified, never bound', () => {
  const CARD = 'fictional-card-without-tab-id';
  const visitOf = patientId => ({ version: 1, visitId: '6c2e9b14-8d3a-4f57-b1e0-3a9d5c7f2e41', patientId,
    clinicalDateISO: '2026-10-31', createdAtISO: '2026-10-31T09:00:00.000Z', origin: 'explicit' });
  const TITLE = 'Formularz pacjenta Fikcyjny Pacjent Bieżącego Formularza bez otwartej karty. Nie można go zapisać — wyczyść formularz albo wybierz pacjenta z listy.';
  function unbound(options = {}, loaded = { ...patient(), visit: visitOf(CARD) }) {
    const h = environment(options);
    h.win.lastLoadedData = clone(loaded); h.setForm(patient()); h.edit(); vi.advanceTimersByTime(700);
    return h;
  }

  it('keeps the new_patient state and decision; the qualifier names the form and binds nothing', () => {
    const h = unbound();
    expect(h.api.getState()).toBe('new_patient');
    expect(h.api.getCurrentDecision()).toMatchObject({ ready: true, state: 'new_patient' });
    h.writes.mockClear();
    const form = h.api.getUnboundForm();
    expect(form).toEqual({ patientId: CARD, name: 'Fikcyjny Pacjent Bieżącego Formularza' });
    expect(Object.isFrozen(form)).toBe(true);
    expect(h.api.getUnboundForm('new_patient')).toEqual(form);
    expect(h.api._buildTitleAttr('new_patient')).toBe(TITLE);
    expect(h.writes).not.toHaveBeenCalled();
    expect(h.storage.has('vildaCurrentPatientId')).toBe(false);
    expect(h.win._vildaCurrentPatientId).toBeUndefined();
  });

  it('takes the name from the loaded record, then its first and last name', () => {
    const h = unbound({}, { version: 1, visit: visitOf(CARD), user: { lastName: 'Fikcyjna', firstName: '  Ola ' } });
    expect(h.api.getUnboundForm()).toEqual({ patientId: CARD, name: 'Fikcyjna Ola' });
    h.win.lastLoadedData = { version: 1, visit: visitOf(CARD) };
    expect(h.api.getUnboundForm()).toEqual({ patientId: CARD, name: '' });
    expect(h.api._buildTitleAttr('new_patient')).toBe('Formularz pacjenta bez otwartej karty. Nie można go zapisać — wyczyść formularz albo wybierz pacjenta z listy.');
  });

  it('a stale pane ID of the same patient is not a card; the tab session is (P-POWLOKA-ID)', () => {
    const h = unbound();
    h.win._vildaCurrentPatientId = CARD;
    expect(h.api.getUnboundForm()?.patientId).toBe(CARD);
    h.win._vildaCurrentPatientId = 'fictional-other-pane-patient';
    expect(h.api.getUnboundForm()).toBeNull();
  });

  it.each([
    ['a typed new patient (no visit)', h => { h.win.lastLoadedData = patient(); }],
    ['a visit without a patient', h => { h.win.lastLoadedData = { ...patient(), visit: visitOf(null) }; }],
    ['no loaded record', h => { h.win.lastLoadedData = null; }],
    ['the tab has the card ID', h => { h.patientId(CARD); }],
    ['the rapid path', h => { h.win.VildaHomeGabinet = { isRapidIntake: () => true }; }],
    ['the rapid Clear', h => { h.win.VildaHomeGabinet = { isRapidIntake: () => false, captureRapidClear: () => ({ clear() {} }) }; }],
    ['an anonymous JSON file', h => { h.win.VildaDataImportExport.isCurrentAnonymousFile = () => true; }],
    ['the A13 retry after a refused save', h => { h.win.VildaDataImportExport.hasRejectedSaveRetry = () => true; }],
    ['an independent file restore', h => { h.storage.set('vildaHomeIndependentFileRestore', '1'); }],
    ['guest mode', h => { h.win.VildaGuestMode = true; }],
    ['a restore in progress', h => { h.win.__vildaPersistRestoring = true; }],
    ['a locked vault', h => { h.lock(); }],
  ])('is absent for %s', (name, arrange) => {
    const h = unbound(); expect(h.api.getUnboundForm()).not.toBeNull();
    arrange(h);
    expect(h.api.getUnboundForm('new_patient')).toBeNull();
    expect(h.api._buildTitleAttr('new_patient')).not.toContain('bez otwartej karty');
  });

  it.each(['hidden', 'saved', 'dirty', 'saving', 'error'])('qualifies only new_patient, never %s', state => {
    const h = unbound();
    expect(h.api.getUnboundForm(state)).toBeNull();
    expect(h.api._buildTitleAttr(state)).not.toContain('bez otwartej karty');
  });

  it('a save error stays an error', () => {
    const h = unbound(); h.api.notifySaveFailed('Fikcyjny błąd zapisu.');
    expect(h.api.getState()).toBe('error');
    expect(h.api.getUnboundForm()).toBeNull();
  });

  it('announces a change of the qualifier once, after the state paints', async () => {
    const h = environment(), events = [];
    h.win.document.addEventListener('vilda:unbound-form-changed', event => events.push(event.type));
    h.win.lastLoadedData = { ...patient(), visit: visitOf(CARD) }; h.setForm(patient()); h.edit(); vi.advanceTimersByTime(700);
    await Promise.resolve();
    expect(events).toEqual(['vilda:unbound-form-changed']);
    h.api._forceTransition('new_patient'); await Promise.resolve();
    expect(events).toHaveLength(1);
    h.patientId(CARD); h.api._forceTransition('new_patient'); await Promise.resolve();
    expect(events).toHaveLength(2);
  });

  it('rechecks the visible form after the deleted card releases its examination, without saving it', () => {
    const h = environment({ loaded: true });
    const id = 'fictional-current-patient';
    h.win.lastLoadedData = { ...patient(), visit: visitOf(id) };
    const edited = patient();
    edited.user.weight = 41;
    h.setForm(edited);
    h.api._forceTransition('dirty');
    h.patientId(null);
    const original = h.pure.getMockImplementation();
    h.pure.mockImplementation(() => { throw new Error('CURRENT_DATA_CAPTURE_UNAVAILABLE: puberty owner is not current'); });
    h.notifyDeleted({ patientId: id });
    vi.advanceTimersByTime(250);
    expect(h.pure).toHaveBeenCalled();
    expect(h.api.getState()).toBe('dirty');
    expect(h.api.getUnboundForm()).toBeNull();

    h.pure.mockImplementation(original);
    h.win.document.dispatchEvent({ type: 'vilda:puberty-assessment-changed', detail: { reason: 'clear' } });
    vi.advanceTimersByTime(250);
    expect(h.api.getState()).toBe('new_patient');
    expect(h.api.getUnboundForm()).toMatchObject({ patientId: id });
    expect(h.form()).toEqual(edited);
    expect(h.storage.has('vildaCurrentPatientId')).toBe(false);
    expect(h.persist).not.toHaveBeenCalled();
    expect(h.collect).not.toHaveBeenCalled();
  });

  it('does not requalify a deleted card after another patient takes over', () => {
    const h = environment({ loaded: true });
    const id = 'fictional-current-patient';
    h.win.lastLoadedData = { ...patient(), visit: visitOf(id) };
    h.patientId(null);
    h.win.document.dispatchEvent({ type: 'vilda:puberty-assessment-changed', detail: { reason: 'clear' } });
    h.patientId('another-patient');
    h.win.VildaPanelPacjent.nieaktualny = () => true;
    vi.advanceTimersByTime(250);
    expect(h.api.getUnboundForm()).toBeNull();
    expect(h.storage.get('vildaCurrentPatientId')).toBe('another-patient');
    expect(h.persist).not.toHaveBeenCalled();
    expect(h.pure).not.toHaveBeenCalled();
  });

  it('deleting the open card re-evaluates the status from the shared reference', () => {
    const h = environment({ loaded: true });
    h.win.lastLoadedData = { ...patient(), visit: visitOf('fictional-current-patient') };
    expect(h.api.getState()).toBe('saved');
    // The card's own Clear of the ID (custom-fixes onPatientDeleted) does not repaint the indicator.
    h.patientId(null);
    vi.advanceTimersByTime(700);
    expect(h.api.getState()).toBe('saved');
    h.notifyDeleted({ patientId: 'fictional-current-patient' });
    vi.advanceTimersByTime(250);
    expect(h.api.getState()).toBe('new_patient');
    expect(h.api.getUnboundForm()).toEqual({ patientId: 'fictional-current-patient', name: 'Fikcyjny Pacjent Bieżącego Formularza' });
    expect(h.storage.has('vildaCurrentPatientId')).toBe(false);
  });
});

// P-WIZYTA-ZMIANA-PACJENTA (decyzja właściciela 2026-12-08): Start honours a discard answered in DocPro only for the same
// unsaved content. When Start checks it, the next load has already advanced the apply sequence (isCurrentDecision is false).
describe('P-WIZYTA-ZMIANA-PACJENTA: the same unsaved content once the next load has started (isSameDecisionContent)', () => {
  const dirty = h => { const value = patient(); value.user.weight = 41; h.setForm(value); };
  it('stays true when only the apply sequence advanced, read-only', () => {
    const h = environment({ loaded: true }); dirty(h);
    const decision = h.api.getCurrentDecision();
    expect(decision).toMatchObject({ ready: true, state: 'dirty' });
    h.sequence();
    expect(h.api.isCurrentDecision(decision.scope)).toBe(false);
    expect(h.api.isSameDecisionContent(decision.scope)).toBe(true);
    expect(h.writes).not.toHaveBeenCalled(); expect(h.persist).not.toHaveBeenCalled();
  });
  it.each(['edit', 'patient', 'account', 'lock', 'ticket', 'cleared'])('%s makes it false', boundary => {
    const h = environment({ loaded: true }); dirty(h); let revision = 1;
    if (boundary === 'ticket') {
      h.win.VildaVault.captureSyncOperationSession = () => Object.freeze({ revision });
      h.win.VildaVault.assertSyncOperationSession = token => { if (token.revision !== revision) throw Object.assign(new Error('Fikcyjna zmiana klucza'), { code: 'SESSION_CHANGED' }); };
    }
    const decision = h.api.getCurrentDecision();
    expect(h.api.isSameDecisionContent(decision.scope)).toBe(true);
    h.sequence();
    if (boundary === 'edit') { const value = patient(); value.user.weight = 42; h.setForm(value); }
    if (boundary === 'patient') h.patientId('fictional-other-patient');
    if (boundary === 'account') h.account();
    if (boundary === 'lock') { h.lock(); h.unlock(); }
    if (boundary === 'ticket') revision++;
    if (boundary === 'cleared') h.api._onUserStateCleared();
    expect(h.api.isSameDecisionContent(decision.scope)).toBe(false);
  });
  it('rejects a scope it did not issue', () => {
    const h = environment({ loaded: true }); dirty(h);
    expect(h.api.isSameDecisionContent(Object.freeze({}))).toBe(false);
    expect(h.api.isSameDecisionContent(null)).toBe(false);
  });
});

describe('SGA w DocPro i po F5 — kopia z zapisanych danych okołoporodowych', () => {
  const birth = { sourceChoice: 'niklasson', sourceKeys: ['niklasson'], sex: 'male',
    weeks: '34', days: '2', weight: '1650', length: '41', head: '29', hasComputed: false };
  const initial = () => ({
    ...patient(),
    visit: { version: 1, patientId: 'fictional-current-patient',
      visitId: '6830e5e9-17e5-4d1b-84dd-4b39ded3c5e6', clinicalDateISO: '2026-10-31',
      createdAtISO: '2026-10-31T12:00:00.000Z', origin: 'legacy-inferred' },
    perinatal: { gestationalWeeks: 34, gestationalDays: 2, birthWeightG: 1650, birthLengthCm: 41, birthHeadCircCm: 29 },
  });

  it.each([false, true])('rozpoznaje tę samą kopię bez przepisywania źródła, także w sesji bez aktywnego formularza (%s)', passive => {
    const saved = initial();
    const h = environment({ loaded: true, initial: saved });
    const before = h.api.getCurrentDecision(), reference = h.api.getReferenceFingerprint();
    const projected = { ...saved, birth };
    h.setForm(projected); h.setSession(projected);
    expect(h.api.getCurrentDecision()).toMatchObject({ ready: true, state: 'saved' });
    // Odczyt stanu nie potwierdza w międzyczasie innego zakresu zapisu.
    expect(h.api.isSubmittedFormCurrent(before.scope)).toBe(false);
    expect(h.writes).not.toHaveBeenCalled();
    if (passive) delete h.win.VildaDataImportExport.captureCurrentUserDataReadOnly;
    h.api.reconcileFromSharedReference();
    expect(h.api.getState()).toBe('saved');
    expect(h.api.getReferenceFingerprint()).toBe(reference);
    expect(JSON.parse(reference).core).not.toHaveProperty('birth');
    expect(h.session()).toEqual(projected);
    expect(h.form()).toEqual(projected);
    h.setForm({ ...projected, birth: { ...birth, weight: '1651' } });
    h.setSession(h.form()); h.api.reconcileFromSharedReference();
    expect(h.api.getState()).toBe('dirty');
  });

  it.each([{}, { gestationalDays: 2 }])('rozpoznaje masę i domyślne zero dni bez tygodni (%j)', extra => {
    const saved = { ...initial(), perinatal: { birthWeightG: 1650, gravidity: 2, ...extra } };
    const h = environment({ loaded: true, initial: saved });
    const weightOnly = { ...birth, weeks: '', days: '0', head: '', length: '' };
    h.setForm({ ...saved, birth: weightOnly });
    expect(h.api.getCurrentDecision().state).toBe('saved');
    h.setForm({ ...saved, birth: { ...weightOnly, days: '2' } });
    expect(h.api.getCurrentDecision().state).toBe('dirty');
    h.setForm({ ...saved, birth: { ...weightOnly, head: '29' } });
    expect(h.api.getCurrentDecision().state).toBe('dirty');
  });

  it.each([
    ['weeks', '35'], ['days', '0'], ['weight', ''], ['length', '42'], ['head', '30'], ['sex', 'female'],
    ['sourceChoice', 'compare'], ['sourceKeys', ['niklasson', 'intergrowth']], ['hasComputed', true],
    ['assessment', { version: 1 }], ['extension', { note: 'fikcyjna uwaga' }],
  ])('wykrywa odrębną treść birth.%s', (field, value) => {
    const saved = initial();
    const h = environment({ loaded: true, initial: saved });
    h.setForm({ ...saved, birth: { ...birth, [field]: value } });
    expect(h.api.getCurrentDecision().state).toBe('dirty');
  });

  it('nie ukrywa wyczyszczenia osobno zapisanej sekcji birth nawet przy identycznym perinatal', () => {
    const h = environment({ loaded: true, initial: { ...initial(), birth } });
    h.setForm({ ...initial(), birth: null });
    expect(h.api.getCurrentDecision().state).toBe('dirty');
  });

  it('wykrywa zastąpienie własnego pomiaru SGA wartością z danych okołoporodowych', () => {
    const h = environment({ loaded: true, initial: { ...initial(), birth: { ...birth, weight: '1700' } } });
    h.setForm({ ...initial(), birth });
    expect(h.api.getCurrentDecision().state).toBe('dirty');
  });

  it.each([
    ['braku wizyty', { visit: null }],
    ['sprzecznej kartoteki', { patientId: 'other-patient' }],
    ['braku źródła', { perinatal: null }],
  ])('nie wyprowadza automatycznego uzupełnienia w razie %s', (_name, missing) => {
    const saved = { ...initial(), ...missing };
    const h = environment({ loaded: true, initial: saved });
    h.setForm({ ...saved, birth });
    expect(h.api.getCurrentDecision().state).toBe('dirty');
  });

  it.each(['obliczenie', 'wyczyszczenie'])('odświeża widoczny stan po akcji SGA bez zdarzenia input (%s)', action => {
    const saved = { ...initial(), birth };
    const h = environment({ loaded: true, initial: saved });
    const reference = h.api.getReferenceFingerprint();
    // Moduł zgłasza początek akcji. Dane wynikowe pojawiają się w tym samym wywołaniu.
    h.win.document.dispatchEvent({ type: 'vilda:sga-ui-intent-changed' });
    h.setForm({ ...saved, birth: action === 'obliczenie' ? { ...birth, hasComputed: true } : null });
    vi.advanceTimersByTime(450);
    expect(h.api.getState()).toBe('dirty');
    expect(h.api.getReferenceFingerprint()).toBe(reference);
    expect(h.persist).not.toHaveBeenCalled();
    expect(h.session()).toEqual(saved);
  });

  it('wymaga zgodności całej wizyty i jej właściciela, nawet gdy pomiary SGA są identyczne', () => {
    const saved = initial();
    const h = environment({ loaded: true, initial: saved });
    for (const change of [
      { visit: { ...saved.visit, patientId: 'other-patient' } },
      { visit: { ...saved.visit, visitId: 'b4456525-c7fb-43d3-8bd2-dd263b00d3ee' } },
      { perinatal: { ...saved.perinatal, gravidity: 2 } },
      { user: { ...saved.user, weight: 42 } },
    ]) {
      h.setForm({ ...saved, birth, ...change });
      expect(h.api.getCurrentDecision().state).toBe('dirty');
    }
    h.setForm({ ...saved, birth }); h.patientId('other-patient');
    expect(h.api.getCurrentDecision().state).toBe('dirty');
  });
});

describe('DocPro — powtórzenie bieżącego pomiaru w nowej wizycie tego samego dnia', () => {
  const day = '2026-06-17';
  const uid = 'm-archive-8fb9952a-b66e-41f0-98ab-7eafe82ad427';
  const old = { ageMonths: 108, height: 135, weight: 29.9 };
  const mirror = { uid, dateISO: day, ageMonths: 156, ageYears: 13, height: 159, weight: 47 };
  const visit = { version: 1, patientId: 'fictional-current-patient',
    visitId: '6830e5e9-17e5-4d1b-84dd-4b39ded3c5e6', clinicalDateISO: day,
    createdAtISO: day + 'T12:00:00.000Z', origin: 'explicit' };
  function measurement(...rows) {
    return { ...patient(), visit, user: { sex: 'M', age: 13, ageMonths: 0, height: 159, weight: 47, measuredAtISO: day },
      advanced: { data: { measurements: [old, ...rows] } } };
  }

  it('po zapisie zachowuje pełny odcisk formularza i rozpoznaje kopię usuniętą z tabeli PRO przez rzeczywisty zapis', async () => {
    const previous = measurement();
    previous.user.height = 158;
    previous.user.weight = 46;
    const h = environment({ loaded: true, initial: previous });
    h.setForm(measurement(mirror));
    const submitted = h.api.getCurrentDecision();
    expect(submitted.state).toBe('dirty');
    const receipt = await h.saved();
    expect(receipt.saved).toBe(true);
    vi.advanceTimersByTime(400);
    const reference = h.api.getReferenceFingerprint();
    expect(h.session().advanced.data.measurements).toEqual([old]);
    expect(JSON.parse(reference).core.advanced.data.measurements).toEqual([old]);
    expect(h.session()).not.toHaveProperty('growthBasic');
    expect(JSON.parse(reference).core).not.toHaveProperty('growthBasic');
    expect(h.form()).toEqual(measurement(mirror));
    expect(h.api.getState()).toBe('saved');
    expect(h.api.getCurrentDecision()).toMatchObject({ ready: true, state: 'saved' });
    expect(h.api.isCurrentDecisionAfterSave(submitted.scope, receipt)).toBe(true);
    expect(h.api.isCurrentDecisionAfterSave(submitted.scope, { ...receipt, snapshotId: 'old' })).toBe(false);
    const witness = h.win.VildaDataImportExport.getCommittedSaveWitness;
    h.win.VildaDataImportExport.getCommittedSaveWitness = () => null;
    expect(h.api.isCurrentDecisionAfterSave(submitted.scope, receipt)).toBe(false);
    h.win.VildaDataImportExport.getCommittedSaveWitness = witness;
    h.setForm(measurement({ ...mirror, uid: 'm-archive-' + 'e'.repeat(32) }));
    expect(h.api.isSubmittedFormCurrent(submitted.scope)).toBe(false);
    expect(h.api.isCurrentDecisionAfterSave(submitted.scope, receipt)).toBe(false);
    h.setForm(measurement({ ...mirror, weight: 47.01 }));
    expect(h.api.isSubmittedFormCurrent(submitted.scope)).toBe(false);
    expect(h.api.isCurrentDecisionAfterSave(submitted.scope, receipt)).toBe(false);
    expect(h.api.getCurrentDecision().state).toBe('dirty');
    expect(h.api.getReferenceFingerprint()).toBe(reference);
  });

  it.each([['2024-02-29', 'saved'], ['2026-03-29', 'saved'], ['2026-10-25', 'saved'],
    ['2026-02-29', 'dirty'], ['2026-04-31', 'dirty'], ['2026-13-01', 'dirty']])(
    'przy porównaniu kopii sprawdza poprawność dnia pomiaru %s', (dateISO, expected) => {
      const initial = measurement();
      initial.user.measuredAtISO = dateISO;
      const h = environment({ loaded: true, initial });
      const form = measurement({ ...mirror, dateISO });
      form.user.measuredAtISO = dateISO;
      h.setForm(form);
      expect(h.api.getCurrentDecision().state).toBe(expected);
      expect(h.writes).not.toHaveBeenCalled();
    });

  it('odróżnia kopię od osobnego pomiaru, zmiany daty, komentarza, konfliktu lub innej wizyty', () => {
    const h = environment({ loaded: true, initial: measurement() });
    for (const change of [{ uid: 'manual-1' }, { uid: undefined }, { dateISO: '2026-06-16' },
      { dateISO: undefined }, { ageMonths: 155 }, { ageYears: 12 }, { height: 159.01 }, { weight: 47.01 },
      { arrowComment: 'Uwaga' }, { boneAgeYears: 12 }, { ghId: 'gh' }, { extra: 'treść' }]) {
      h.setForm(measurement({ ...mirror, ...change }));
      expect(h.api.getCurrentDecision().state, JSON.stringify(change)).toBe('dirty');
    }
    for (const form of [measurement(mirror, mirror), measurement(mirror, { ...mirror, uid: 'manual-2' }),
      { ...measurement(mirror), visit: { ...visit, patientId: 'other-patient' } },
      { ...measurement(mirror), visit: { ...visit, visitId: '3830e5e9-17e5-4d1b-84dd-4b39ded3c5e6' } }]) {
      h.setForm(form);
      expect(h.api.getCurrentDecision().state).toBe('dirty');
    }
    const manual = clone(measurement(mirror));
    manual.advanced.data.measurements.push({ ageMonths: 156, ageYears: 13, height: 159, weight: 47 });
    h.setForm(manual);
    expect(h.api.getCurrentDecision().state).toBe('dirty');
    const differentUid = clone(measurement(mirror));
    differentUid.advanced.data.measurements[1].uid = 'm-archive-' + 'e'.repeat(32);
    differentUid.advanced.data.measurements[0].uid = differentUid.advanced.data.measurements[1].uid;
    h.setForm(differentUid);
    expect(h.api.getCurrentDecision().state).toBe('dirty');
    const changed = clone(measurement(mirror));
    changed.advanced.data.measurements[0].weight = 30;
    h.setForm(changed);
    expect(h.api.getCurrentDecision().state).toBe('dirty');
    h.setForm(measurement(mirror)); h.patientId('other-patient');
    expect(h.api.getCurrentDecision().state).not.toBe('saved');
    expect(h.writes).not.toHaveBeenCalled();
  });

  it('rozpoznaje tę samą parę w kopii sesji po przywróceniu widoku, bez zmiany referencji', () => {
    const h = environment({ loaded: true, initial: measurement() });
    const reference = h.api.getReferenceFingerprint();
    delete h.win.VildaDataImportExport.captureCurrentUserDataReadOnly;
    const restored = measurement({ ...mirror, uid: 'm-archive-' + 'e'.repeat(32) });
    h.setSession(restored);
    h.api.reconcileFromSharedReference();
    expect(h.api.getState()).toBe('saved');
    expect(h.api.getReferenceFingerprint()).toBe(reference);
    expect(h.session()).toEqual(restored);
    h.setSession(measurement({ ...mirror, dateISO: '2026-06-16' }));
    h.api.reconcileFromSharedReference();
    expect(h.api.getState()).toBe('dirty');
  });

  it('nie myli zapisanej pary z wierszami usuniętymi przy zapisie, gdy DocPro pokazuje też dane SGA', () => {
    const saved = { ...measurement(mirror), perinatal: { birthWeightG: 1650 } };
    const h = environment({ loaded: true, initial: saved });
    h.setForm({ ...saved, birth: { sourceChoice: 'niklasson', sourceKeys: ['niklasson'],
      sex: 'male', days: '0', weight: '1650' } });
    expect(h.api.getCurrentDecision().state).toBe('saved');
  });

  it('nie ukrywa usunięcia wiersza, który należał do zapisanej historii', () => {
    const h = environment({ loaded: true, initial: measurement(mirror) });
    h.setForm(measurement());
    expect(h.api.getCurrentDecision().state).toBe('dirty');
  });
});

describe('Status wizyty po odtworzeniu lat z pełnych miesięcy pomiaru', () => {
  const pid = 'fictional-current-patient';
  const visit = { version: 1, patientId: pid, origin: 'legacy-inferred',
    visitId: 'bf730519-f5db-4152-a562-d10fa9968a51', clinicalDateISO: '2026-10-31',
    createdAtISO: '2026-10-31T12:00:00.000Z' };
  const old = { ageMonths: 80, ageYears: 6.67, height: 118, weight: 22 };
  const exact = { ...old, ageYears: 6 + 8 / 12 };
  const missing = { ageMonths: 90, height: 124, weight: 25 };
  const rows = (...measurements) => ({ data: { measurements } });
  const record = (...values) => ({ ...patient(), visit, advanced: rows(...values) });

  it.each(['growthBasic', 'advanced'])('rozpoznaje tylko projekcję tabeli %s, zachowuje zakresy operacji i dane źródłowe', name => {
    const initial = { ...patient(), visit, [name]: rows(old, missing) };
    const h = environment({ loaded: true, initial, free: name === 'growthBasic' });
    const ref = h.api.getReferenceFingerprint(), before = h.api.getCurrentDecision();
    const live = { ...initial, [name]: rows(exact, { ...missing, ageYears: 7.5 }) };
    h.setForm(live);
    expect(h.api.getCurrentDecision()).toMatchObject({ ready: true, state: 'saved' });
    expect(h.api.isSubmittedFormCurrent(before.scope)).toBe(false);
    expect(h.api.isCurrentDecision(before.scope)).toBe(false);
    expect(h.api.getReferenceFingerprint()).toBe(ref);
    expect(h.session()).toEqual(initial);
    expect(h.form()).toEqual(live);
    expect(h.writes).not.toHaveBeenCalled();
    h.setSession(live);
    delete h.win.VildaDataImportExport.captureCurrentUserDataReadOnly;
    h.api.reconcileFromSharedReference();
    expect(h.api.getState()).toBe('saved');
    h.setSession({ ...live, [name]: rows(exact, { ...missing, ageYears: 7.5, height: 124.01 }) });
    h.api.reconcileFromSharedReference();
    expect(h.api.getState()).toBe('dirty');
  });

  it('porównuje historię PRO i kartę SGA, pomijając dawną tabelę Free', () => {
    const initial = { ...record(old), advanced: rows(missing), perinatal: { birthWeightG: 1650 } };
    const h = environment({ loaded: true, initial });
    const live = { ...initial, growthBasic: rows(exact), advanced: rows({ ...missing, ageYears: 7.5 }),
      birth: { sourceChoice: 'niklasson', sourceKeys: ['niklasson'], sex: 'male', days: '0', weight: '1650' } };
    h.setForm(live);
    expect(h.api.getCurrentDecision().state).toBe('saved');
    h.setForm({ ...live, birth: { ...live.birth, weight: '1651' } });
    expect(h.api.getCurrentDecision().state).toBe('dirty');
  });

  it.each([
    { ageMonths: 79 }, { ageYears: 6.6667 }, { ageYears: 6.66 }, { ageYears: undefined },
    { height: 118.01 }, { weight: 21.99 }, { arrowComment: 'Uwaga' }, { boneAgeYears: 6.5 },
    { dateISO: '2026-01-21' }, { uid: 'other' }, { ghId: 'gh-1' },
  ])('wykrywa korektę lub dodanie informacji %j', edit => {
    const h = environment({ loaded: true, initial: record(old) });
    h.setForm(record({ ...exact, ...edit }));
    expect(h.api.getCurrentDecision().state).toBe('dirty');
  });

  it('odrzuca dowolne zaokrąglenie do miesiąca, błędne typy i zmianę w odwrotną stronę', () => {
    for (const value of [6.668, 6.66, 6.671, '6.67']) {
      const h = environment({ loaded: true, initial: record({ ...old, ageYears: value }) });
      h.setForm(record(exact));
      expect(h.api.getCurrentDecision().state).toBe('dirty');
    }
    const h = environment({ loaded: true, initial: record(exact) });
    h.setForm(record(old));
    expect(h.api.getCurrentDecision().state).toBe('dirty');
  });

  it('nie zmienia porównania innej osoby, wizyty, kolejności, liczby wierszy ani kopii danych w innych modułach', () => {
    const initial = record(old, missing);
    const h = environment({ loaded: true, initial });
    const live = record(exact, missing);
    for (const value of [record(exact), record(missing, exact), record(exact, missing, exact),
      { ...live, visit: { ...visit, patientId: 'other' } },
      { ...live, visit: { ...visit, visitId: 'bf730519-f5db-4152-a562-d10fa9968a52' } },
      { ...live, user: { ...live.user, weight: 42 } }]) {
      h.setForm(value);
      expect(h.api.getCurrentDecision().state).toBe('dirty');
    }
    for (const owner of [{ patientId: 'other' }, { visit: { ...visit, patientId: 'other' } }, { visit: undefined }]) {
      const foreign = environment({ loaded: true, initial: { ...initial, ...owner } });
      foreign.setForm({ ...live, ...owner });
      expect(foreign.api.getCurrentDecision().state).toBe('dirty');
    }
    const gh = environment({ loaded: true, initial: { ...initial, ghTherapyPoints: [old] } });
    gh.setForm({ ...live, ghTherapyPoints: [exact] });
    expect(gh.api.getCurrentDecision().state).toBe('dirty');
  });
});
