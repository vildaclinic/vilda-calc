import { describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

const encounter = readFileSync(new URL('../../vilda_home_encounter.js', import.meta.url), 'utf8');

const original = { patientId: 'A', visitId: 'visit-1', snapshotId: 'snap-1', rev: 2,
  payload: { visit: { patientId: 'A', visitId: 'visit-1' } } };
const draftId = 'c'.repeat(32);
const edit = { patientId: 'A', mode: 'edit', draftId, visitId: 'visit-1', snapshotId: 'snap-1',
  revision: 2, sourceSnapshotId: 'snap-1', sourceRevision: 2, contentDigest:'a'.repeat(64) };
const draft = { ...edit, mode: 'new', visitId: 'draft', snapshotId: null, revision: null, profileRevisionId:'prf-a' };

async function resume(value, { rows = [original], profile = 'ready', selected = 'A', formVisit = value.visitId,
  afterRead, proReady = true, reviewDate = false, denyFlag = false, profileRevisionId = 'prf-a', trash = [], opened, historical = false,
  marker = { base: draftId }, visitContentDigest = async () => 'a'.repeat(64), duringDigest } = {}) {
  const listeners = new Map();
  const toast = {dataset:{}};
  const hide = vi.fn(), resumed = [];
  const document = { getElementById: id => id === 'notice' ? toast : null, addEventListener: (name, listener) => listeners.set(name, listener),
    dispatchEvent: event => { if (event.type === 'vilda:home-encounter-resumed') resumed.push(event.detail); } };
  const session = new Map([['vildaCurrentPatientId', selected], ...(historical ? [['vildaHomeHistoricalEdit', '1']] : [])]);
  const sessionStorage = { getItem: key => session.get(key) ?? null,
    setItem(key, val) {
      if (denyFlag && key === 'vildaHomeHistoricalEdit') throw Error('QuotaExceededError');
      session.set(key, val);
    }, removeItem: key => session.delete(key) };
  let user = 'doctor';
  const visit = { patientId: selected, visitId: formVisit, clinicalDateISO: '2026-11-29' };
  const form = { visit, _vildaVisitDraft: marker, user: { dobISO: '2013-06-17', weight: 54 } };
  const notice = vi.fn(() => toast);
  const discardExact = vi.fn();
  const refreshedAges = [];
  const win = { document, sessionStorage, crypto: globalThis.crypto, addEventListener() {}, __VILDA_HOME_GABINET_PREVIEW__: true, lastLoadedData: opened,
    CustomEvent: class { constructor(type, init) { Object.assign(this, { type }, init); } },
    VildaVault: { async visitContentDigest(content) {
      const digest = await visitContentDigest(content);
      duringDigest?.({ session, form });
      return digest;
    }, isUnlocked: () => true, getCurrentUser: () => ({ userId: user }),
      captureSyncOperationSession: () => user, assertSyncOperationSession(token) { if (token !== user) throw Error(); },
      async getPatientVisits() {
        if (afterRead === 'account') user = 'other';
        if (afterRead === 'patient') session.set('vildaCurrentPatientId', 'B');
        if (afterRead === 'copy') form._vildaVisitDraft = {base:draftId, copy:'8'.repeat(32)};
        return rows;
      },
      getLatestSnapshot: async () => null, getPatient: async () => ({ profile: { status: profile, revisionId:profileRevisionId } }),
      isVisitIdInTrash: async (id, vid) => trash?.some(row => row.patientId === id && row.visitId === vid) },
    VildaUiIntents: { clear: vi.fn(), prepare: async () => {}, peek: () => reviewDate || historical ? null : 'cipher', open: async (_kind, _raw, current) => ({ value, current, discardExact }) },
    VildaHomeGabinet: { isAvailable: () => proReady }, VildaDymek: { ID:'notice', pokaz: notice, schowaj:hide },
    VildaDataImportExport: { getRestoredVisitReference: () => form,
      restoredLabVisitDraft: () => () => ({visit:form.visit, user:form.user}) },
    VildaDobAge: { refresh() { refreshedAges.push(win.VildaHomeEncounter.state(selected).visitId); } },
    VildaVisitContext: { capture: () => visit }, VildaHomeVisitComparisonModel: {
      measurementDate: () => null, clinicalDate: () => visit.clinicalDateISO } };
  if (reviewDate) {
    win.lastLoadedData = { visit: { ...visit, clinicalDateISO: '2026-12-01' } };
    form.user.measuredAtISO = visit.clinicalDateISO;
    win.VildaHomeVisitComparisonModel.confirmedVisitDate = row => row?.clinicalDateISO;
  }
  win.window = win;
  new Function('window', 'document', encounter)(win, document);
  await listeners.get('vilda:main-session-restored')();
  const settled = () => listeners.get('vilda:initial-main-session-restore-settled')({ type: 'vilda:initial-main-session-restore-settled' });
  if (reviewDate || historical) await settled();
  return { resumed, settled, state: win.VildaHomeEncounter.state(selected), canSave: win.VildaHomeEncounter.canSave(selected),
    win, encounter: win.VildaHomeEncounter, form, notice, hide, listeners, enablePro() { proReady = true; listeners.get('vildaProAccessChanged')?.(); },
    revisionTarget: () => win.VildaHomeEncounter.revisionTarget({ visit }),
    sourceVersion: () => win.VildaHomeEncounter.sourceVersion({ visit }), discardExact, refreshedAges, session };
}

describe('reopening an encrypted encounter intent after a native restore', () => {
  it('po zapisie w DocPro przekazuje do Start skrót sejfu autora i używa go przy kolejnej korekcie', async () => {
    const rows = [original], sourceUpdatedAtISO = '2026-11-29T10:00:00Z';
    const {patientId, visitId} = draft;
    // Both frames read identical clinical JSON. Each vault knows the digest
    // of the full stored version only for objects it issued itself.
    const startProofs = new WeakMap([[original.payload, draft.contentDigest]]), docProofs = new WeakMap();
    const digest = proofs => async payload => proofs.get(payload) ?? 'f'.repeat(64);
    const start = await resume({...draft, sourceUpdatedAtISO}, {rows, visitContentDigest:digest(startProofs)});
    const form = {name:'Fikcyjna Karta', user:{sex:'F', age:13, height:152, weight:44},
      visit:{...start.form.visit, origin:'explicit'}};
    const committed = structuredClone(form), fresh = structuredClone(form), storedDigest = 'b'.repeat(64);
    docProofs.set(committed, storedDigest);
    startProofs.set(fresh, storedDigest);
    const receipt = {patientId, snapshotId:'nowy', visitRevision:0};
    const vault = {...start.win.VildaVault, visitContentDigest:digest(docProofs),
      savePatient:async () => {
        rows.push({patientId, visitId, snapshotId:receipt.snapshotId, rev:0, payload:fresh});
        return receipt;
      },
      getCommittedSavePayload:result => result === receipt ? committed : null,
      normalizePatientName:name => name};
    const saved = vi.fn(start.encounter.saved);
    const writer = {encounter:{...start.encounter, saved}, isCurrent:() => true, receiptCurrent:() => true};
    const doc = loadBrowserScript('vilda_data_import_export.js', {
      VildaVault:vault, __VILDA_HOME_GABINET_PREVIEW__:true, lastLoadedData:structuredClone(form),
      sessionStorage:start.win.sessionStorage, location:{pathname:'/docpro.html'},
      frameElement:{title:'DocPro', classList:{contains:token => token === 'app-pane'}},
      parent:{VildaShell:{captureHomeVisitWriter:() => writer}}, VildaVisitContext:{commit:payload => payload.visit},
      document:{...start.win.document, readyState:'loading', querySelector:() => null, querySelectorAll:() => []},
      addEventListener() {}, setTimeout:() => 0, clearTimeout() {}, CustomEvent:class {}
    });
    expect(await start.win.VildaVault.visitContentDigest(committed)).not.toBe(storedDigest);
    const result = await doc.VildaDataImportExport.saveUserDataWithReceipt({collectUserData:() => structuredClone(form)});
    expect(result).toMatchObject({saved:true, referenceVerified:true, patientId, snapshotId:receipt.snapshotId});
    expect(saved).toHaveBeenCalledOnce();
    expect(await saved.mock.calls[0][6]).toBe(storedDigest);
    const target = start.revisionTarget();
    expect(target).toMatchObject({patientId, visitId, snapshotId:receipt.snapshotId, revision:0});
    expect(await target.contentDigest).toBe(storedDigest);
    expect(await start.encounter.captureDocumentationBinding(patientId, {lab:true}).ensureRecorded()).toBe(true);
    startProofs.set(fresh, 'c'.repeat(64));
    expect(await start.encounter.captureDocumentationBinding(patientId, {lab:true}).ensureRecorded()).toBe(false);
  });

  it('uznaje pierwszy potwierdzony zapis szkicu przez Lab dla obu zakładek tylko do pierwszej korekty', async () => {
    const rows = [original];
    const {encounter:api, win, form} = await resume(draft, {rows});
    const {patientId, visitId} = draft;
    const capture = () => api.captureDocumentationBinding(patientId, {lab:true});
    const single = capture(), pack = capture(), canReturn = api.captureLabVersion(patientId, visitId);
    const row = {patientId, visitId, snapshotId:'nowy', rev:0, payload:form};
    win.VildaSaveStatusIndicator = {getCurrentDecision: () => ({})};
    win.VildaDataImportExport.captureLabVisitDraft = () => () => form;
    win.VildaDataImportExport.saveUserDataWithReceipt = vi.fn(async () => {
      rows.push(row);
      api.saved(patientId, row.snapshotId, visitId, row.rev, form);
      return {saved:true, referenceVerified:true, patientId, snapshotId:row.snapshotId};
    });
    expect(api.prepareLabDraft(patientId, win)).toBe(true);
    expect(await pack.ensureRecorded()).toBe(true);
    expect(canReturn()).toBe(true);
    expect(await single.ensureRecorded()).toBe(true);
    expect(win.VildaDataImportExport.saveUserDataWithReceipt).toHaveBeenCalledOnce();
    row.rev++;
    api.saved(patientId, row.snapshotId, visitId, row.rev, form);
    expect(canReturn()).toBe(false);
    expect(await pack.ensureRecorded()).toBe(false);
    expect(await single.ensureRecorded()).toBe(false);
    expect(await capture().ensureRecorded()).toBe(true);
  });

  it('nie wiąże badań ze szkicu z innym pierwszym zapisem wizyty', async () => {
    const {encounter:api, form} = await resume(draft);
    const {patientId, visitId} = draft;
    const canReturn = api.captureLabVersion(patientId, visitId);
    const pack = api.captureDocumentationBinding(patientId, {lab:true});
    api.saved(patientId, 'inny-zapis', visitId, 0, form);
    expect(canReturn()).toBe(false);
    expect(await pack.ensureRecorded()).toBe(false);
  });

  // P-BRAMA-WIEK-DZIEN: pomiary zmieniono gdzie indziej, więc o pierwszym zapisie wizyty lekarz decyduje w jej formularzu.
  // Wpisane wyniki czekają na ten zapis, a nietkniętą nową wizytę też da się wtedy zapisać.
  it('po odmowie zapisu z Lab wyniki czekają na pierwszy zapis wizyty z jej formularza, a nie na późniejsze', async () => {
    const rows = [original];
    const {encounter:api, win, form} = await resume(draft, {rows});
    const {patientId, visitId} = draft;
    const capture = () => api.captureDocumentationBinding(patientId, {lab:true});
    const single = capture(), pack = capture(), canReturn = api.captureLabVersion(patientId, visitId);
    win.VildaSaveStatusIndicator = {getCurrentDecision: () => ({ready:true, state:'saved'})};
    win.VildaDataImportExport.captureLabVisitDraft = () => () => form;
    let reason = 'not-confirmed';
    const save = win.VildaDataImportExport.saveUserDataWithReceipt = vi.fn(async () => ({saved:false, reason}));
    expect(api.prepareLabDraft(patientId, win)).toBe(true);
    expect(await pack.ensureRecorded()).toBe(false);
    expect(api.manualSaveReason(patientId)).toBe('Uzupełnij dane nowej wizyty przed zapisem.');
    reason = 'measurements-changed';
    const refusal = {forUser:true, message:'Wyników nie zapisano, bo pomiary tego pacjenta zmieniono w innym oknie, na innym urządzeniu ' +
      'albo przez synchronizację. Kliknij „Wróć do wizyty”, a potem „Zapisz zmiany”. Następnie wróć tutaj i zapisz wyniki jeszcze raz.'};
    const both = await Promise.allSettled([pack.ensureRecorded(), single.ensureRecorded()]);
    expect(both).toEqual([{status:'rejected', reason:expect.objectContaining(refusal)}, {status:'rejected', reason:expect.objectContaining(refusal)}]);
    expect(save).toHaveBeenCalledTimes(2);
    expect(api.manualSaveReason(patientId)).toBeNull();
    expect(canReturn()).toBe(true);
    const row = {patientId, visitId, snapshotId:'nowy', rev:0, payload:form};
    rows.push(row);
    api.saved(patientId, row.snapshotId, visitId, row.rev, form);
    expect(canReturn()).toBe(true);
    expect(await pack.ensureRecorded()).toBe(true);
    row.rev++;
    api.saved(patientId, row.snapshotId, visitId, row.rev, form);
    expect(canReturn()).toBe(false);
    expect(await pack.ensureRecorded()).toBe(false);
  });

  it('po odmowie zapisu wpisu (notatka, wynik przypomnienia) podaje powód, a wizytę można zapisać z jej formularza', async () => {
    const {encounter:api, win} = await resume(draft, {rows:[original]});
    const {patientId} = draft, entry = api.captureDocumentationBinding(patientId);
    win.VildaSaveStatusIndicator = {getCurrentDecision: () => ({ready:true, state:'saved', scope:{}}), isSubmittedFormCurrent: () => true};
    win.VildaDataImportExport.saveUserDataWithReceipt = vi.fn(async () => ({saved:false, reason:'not-confirmed'}));
    expect(await entry.ensureRecorded()).toBe(false);
    expect(api.manualSaveReason(patientId)).toBe('Uzupełnij dane nowej wizyty przed zapisem.');
    win.VildaDataImportExport.saveUserDataWithReceipt = vi.fn(async () => ({saved:false, reason:'measurements-changed'}));
    await expect(entry.ensureRecorded()).rejects.toMatchObject({forUser:true, message:'Wpisu nie zapisano, bo pomiary tego pacjenta ' +
      'zmieniono w innym oknie, na innym urządzeniu albo przez synchronizację. Zapisz najpierw wizytę w jej formularzu, a potem dodaj wpis jeszcze raz.'});
    expect(api.manualSaveReason(patientId)).toBeNull();
  });

  it('wstrzymuje rozpoczęte badanie po korekcie bez wychodzenia z Lab, a nowe wiąże z bieżącą wersją', async () => {
    const row = {...original};
    const {encounter:api} = await resume(edit, {rows:[row]});
    const capture = () => api.captureDocumentationBinding(row.patientId, {lab:true});
    const measurement = capture();
    expect(await measurement.ensureRecorded()).toBe(true);
    row.rev++;
    api.saved(row.patientId, row.snapshotId, row.visitId, row.rev, row.payload);
    expect(measurement.isCurrent()).toBe(false);
    expect(await measurement.ensureRecorded()).toBe(false);
    const fresh = capture();
    expect(fresh.visitContext).toEqual(measurement.visitContext);
    expect(await fresh.ensureRecorded()).toBe(true);
  });

  it('refuses to resume a new visit based on unresolved corrections even if its stored digest matches', async () => {
    const row = {...original, payload:{...original.payload, _visitCorrection:{alternatives:[{payload:original.payload}]}}};
    const result = await resume(draft, {rows:[row]});
    expect(result.state).toMatchObject({mode:'browse', requiresLatest:true, busy:false});
    expect(result.canSave).toBe(false);
    expect(result.discardExact).toHaveBeenCalledOnce();
    expect(result.notice.mock.calls[0][0]).toContain('Konflikt korekt');
    expect(result.form.user.weight).toBe(54);
  });

  it.each([edit, draft, { ...edit, mode: 'new' }])(
    'leaves a pre-1294 $mode form ($snapshotId) for review without granting write permission', async value => {
      const legacy = { ...value };
      delete legacy.contentDigest;
      const visitContentDigest = vi.fn(async () => 'a'.repeat(64));
      const result = await resume(legacy, { proReady: false, visitContentDigest });
      expect(result.state).toMatchObject({ mode: 'browse', requiresLatest: true, busy: false });
      expect(result.discardExact).toHaveBeenCalledOnce();
      expect(result.canSave).toBe(false);
      expect(result.revisionTarget).toThrow(/ponownie/);
      expect(result.sourceVersion()).toBeNull();
      expect(visitContentDigest).not.toHaveBeenCalled();
      expect(result.notice).not.toHaveBeenCalled();
      result.enablePro();
      result.enablePro();
      expect(result.notice).toHaveBeenCalledOnce();
      expect(result.notice.mock.calls[0][0]).toMatch(/starszej wersji aplikacji.*Nie wznowiono edycji.*Sprawdź/);
      expect(result.form).toMatchObject({ visit: { patientId: 'A', visitId: value.visitId }, user: { weight: 54 } });
      expect(result.revisionTarget).toThrow(/ponownie/);
    });

  it.each([
    ['another patient', result => result.session.set('vildaCurrentPatientId', 'B')],
    ['another visit of the same patient', result => { result.form.visit.visitId = 'visit-2'; }],
  ])('does not show a delayed notice for %s', async (_label, changeOwner) => {
    const result = await resume({ ...edit, contentDigest: undefined }, { proReady: false });
    changeOwner(result);
    result.enablePro();
    expect(result.notice).not.toHaveBeenCalled();
  });

  it('identifies an actual revision change even when the intent predates content digests', async () => {
    const result = await resume({ ...edit, contentDigest: undefined }, { rows: [{ ...original, rev: 3 }] });
    expect(result.canSave).toBe(false);
    expect(result.notice.mock.calls[0][0]).toContain('Zapis wizyty uległ zmianie');
  });

  it('requires the exact opened archive for an edit or a previously recorded draft', async () => {
    const contentDigest = 'a'.repeat(64);
    for (const mode of ['edit','new']) {
      const value = {...edit,mode,contentDigest};
      const current = await resume(value, {visitContentDigest:async () => contentDigest});
      expect(current.canSave).toBe(true);
      expect(current.revisionTarget().contentDigest).toBe(contentDigest);
      const stale = await resume(value, {visitContentDigest:async () => 'b'.repeat(64)});
      expect(stale.canSave).toBe(false);
      expect(stale.notice.mock.calls[0][0]).toContain('Zapis wizyty uległ zmianie');
      expect(stale.discardExact).toHaveBeenCalledOnce();
      expect((await resume({...edit,mode,contentDigest:undefined})).canSave).toBe(false);
    }
  });

  it.each([edit, draft, { ...edit, mode: 'new' }])(
    'checks the accepted form copy independently of the encrypted archive ($mode, $snapshotId)', async value => {
      const wrong = 'b'.repeat(32);
      for (const marker of [null, {}, {base:wrong, copy:wrong}]) {
        const stale = await resume(value, {marker});
        expect(stale.state).toMatchObject({ mode:'browse', requiresLatest:true });
        expect(stale.canSave).toBe(false);
        expect(stale.revisionTarget).toThrow(/ponownie/);
        expect(stale.sourceVersion()).toBeNull();
        expect(stale.discardExact).toHaveBeenCalledOnce();
        expect(stale.notice.mock.calls[0][0]).toContain('Porównaj szkic');
        expect(stale.form.user.weight).toBe(54);
      }
      expect((await resume({...value, draftId:undefined})).canSave).toBe(false);
      expect((await resume(value, {marker:{base:wrong, copy:draftId}})).canSave).toBe(true);
    });

  it('compares measurements from the exact selected visit and leaves the draft unchanged', async () => {
    const payload = { ...original.payload, user: { weight:46.5 } };
    const stale = await resume(edit, { marker:null, rows:[{...original, payload}] });
    expect(stale.notice.mock.calls[0][0]).toContain('W szkicu 54 kg, w historii 46,5 kg');
    expect(stale.form.user.weight).toBe(54);
    expect(stale.canSave).toBe(false);
    stale.listeners.get('vilda:patient-loaded')({ detail:{ source:'pick' } });
    expect(stale.hide).toHaveBeenCalledOnce();
    const other = await resume(edit, { marker:null, rows:[{...original, payload, patientId:'B'}] });
    expect(other.notice.mock.calls[0][0]).not.toContain('46,5');
  });

  it('retains the guard and warns even when a read-only flag cannot be written', async () => {
    const stale = await resume(edit, { marker:null, denyFlag:true });
    expect(stale.notice.mock.calls[0][0]).toContain('Porównaj szkic');
    expect(stale.canSave).toBe(false);
    expect(stale.discardExact).not.toHaveBeenCalled();
  });

  it('a delayed confirmation can bind only a copy written since this live Save', async () => {
    const {encounter, form} = await resume(edit);
    const previous = encounter.draftForSession(form.visit);
    expect(previous.base).toBe(edit.draftId);
    expect(encounter.draftForSession(form.visit, true)).toBeNull();
    expect(encounter.draftForSession({...form.visit, patientId:'B'})).toBeNull();
    expect(encounter.draftForSession({...form.visit, visitId:'other'})).toBeNull();
    const current = encounter.captureReceipt('A', edit.visitId, true);
    encounter.saved('A',edit.snapshotId,edit.visitId,3,form);
    expect(current()).toBe(false);
    const after = encounter.draftForSession(form.visit);
    expect(after.base).toMatch(/^[a-f0-9]{32}$/);
    expect(encounter.acceptsSessionDraft({...form,_vildaVisitDraft:previous})).toBe(false);
    expect(encounter.acceptsSessionDraft({...form,_vildaVisitDraft:after})).toBe(true);
    expect(encounter.acceptsSessionDraft({...form,_vildaVisitDraft:after,visit:{...form.visit, patientId:'B'}})).toBe(false);
    expect([previous.base, previous.copy]).not.toContain(after.base);
    encounter.captureReceipt('A', edit.visitId, true);
    const whilePending = encounter.draftForSession(form.visit);
    encounter.saved('A',edit.snapshotId,edit.visitId,4,form);
    expect(encounter.draftForSession(form.visit).base).toBe(whilePending.copy);
  });

  it('does not silently turn an edit into a new save if its historical flag disappears', async () => {
    const result = await resume(edit);
    const expected = result.revisionTarget();
    expect(expected.isCurrent()).toBe(true);
    result.session.delete('vildaHomeHistoricalEdit');
    expect(expected.isCurrent()).toBe(false);
    expect(result.revisionTarget).toThrow(/ponownie/);
  });

  it('refreshes the age for the verified historical measurement when resuming its edit', async () => {
    expect((await resume(edit)).refreshedAges).toEqual([edit.visitId]);
    expect((await resume(draft)).refreshedAges).toEqual([]);
  });

  it.each([
    ['deleted visit', edit, { rows: [] }],
    ['changed archived revision', edit, { rows: [{ ...original, rev: 3 }] }],
    ['changed source revision for a draft', draft, { rows: [{ ...original, rev: 3 }] }],
    ['changed source content for a draft', draft, { visitContentDigest: async () => 'b'.repeat(64) }],
    ['unverified source for a draft', {...draft, contentDigest: undefined}, {}],
    ['already recorded consultation with the draft UUID', draft, { rows: [original, { ...original, visitId: 'draft' }] }],
    ['conflicting patient profile', draft, { profile: 'conflict' }],
    ['newer patient profile', draft, {profileRevisionId:'prf-new'}],
    ['unverified original profile', {...draft, profileRevisionId:undefined}, {}],
    ['duplicate draft already in the bin', draft, {trash:[{patientId:'A', visitId:'draft'}]}],
    ['unconfirmed contents of the bin', draft, {trash:null}],
    ['another restored visit', edit, { formVisit: 'other-visit' }],
    ['another selected patient', edit, { selected: 'B' }],
    ['account change during vault read', edit, { afterRead: 'account' }],
    ['patient change during vault read', edit, { afterRead: 'patient' }],
    ['another restoration of the same version during vault read', edit, { afterRead: 'copy' }],
  ])('blocks a stale write — %s', async (_name, value, options) => {
    const result = await resume(value, options);
    expect(result.state.mode).toBe('browse');
    expect(result.canSave).toBe(false);
    expect(result.refreshedAges).toEqual([]);
  });

  it('requires the previously recorded revision when completing an independently recorded draft', async () => {
    const value = { ...draft, contentDigest:'a'.repeat(64), snapshotId: 'draft-snapshot', revision: 1 };
    const target = { ...original, visitId: 'draft', snapshotId: 'draft-snapshot', rev: 1,
      payload: { visit: { patientId: 'A', visitId: 'draft' } } };
    const result = await resume(value, { rows: [original, target] });
    expect(result.canSave).toBe(true);
    expect(result.revisionTarget()).toMatchObject({ patientId: 'A', visitId: 'draft', snapshotId: 'draft-snapshot', revision: 1 });
    expect((await resume(value, { rows: [original, { ...target, rev: 2 }] })).canSave).toBe(false);
  });

  // P-BRAMA-MIESIAC: after F5 the first save of a new visit still names the exact source version, so the vault
  // can skip the P14 comparison while that version remains the record head.
  it('keeps the exact source version of a resumed new visit for the vault gate', async () => {
    const updatedAtISO = '2026-11-18T13:00:00.000Z';
    expect((await resume({ ...draft, sourceUpdatedAtISO: updatedAtISO })).sourceVersion())
      .toEqual({ patientId: 'A', snapshotId: 'snap-1', rev: 2, updatedAtISO, openedAtISO: null, contentDigest:draft.contentDigest,
        versionId: null, profileRevisionId:draft.profileRevisionId });
    // P-BRAMA-WIEK-DZIEN: after F5 the vault still knows when the form was opened.
    const openedAtISO = '2026-11-18T14:00:00.000Z';
    expect((await resume({ ...draft, sourceUpdatedAtISO: updatedAtISO, openedAtISO })).sourceVersion()).toMatchObject({ openedAtISO });
    // P-BRAMA-USUNIETY: and which contents of that version it shows. An intent without it (above) leaves the vault no proof of a deletion.
    const sourceVersionId = 'c'.repeat(64);
    expect((await resume({ ...draft, sourceUpdatedAtISO: updatedAtISO, sourceVersionId })).sourceVersion()).toMatchObject({ versionId: sourceVersionId });
    // An intent written before this change has no change time: the gate compares content as before.
    expect((await resume(draft)).sourceVersion()).toBeNull();
    expect((await resume({ ...edit, sourceUpdatedAtISO: updatedAtISO })).sourceVersion()).toBeNull();
    const provisional = { ...draft, contentDigest:'a'.repeat(64), snapshotId: 'draft-snapshot', revision: 1, sourceUpdatedAtISO: updatedAtISO };
    const target = { ...original, visitId: 'draft', snapshotId: 'draft-snapshot', rev: 1,
      payload: { visit: { patientId: 'A', visitId: 'draft' } } };
    expect((await resume(provisional, { rows: [original, target] })).sourceVersion()).toBeNull();
  });
});

// P-WIZYTA-F5-DWA-OKNA: w drugim oknie poprawiono wizytę, z której otwarto nową, a potem w pierwszym oknie odświeżono stronę.
describe('nowa wizyta po odświeżeniu, gdy jej wersję źródłową poprawiono w innym oknie', () => {
  const updatedAtISO = '2026-11-18T13:00:00.000Z', between = '2026-11-18T13:02:00.000Z', openedAtISO = '2026-11-18T13:03:00.000Z',
    later = '2026-11-18T13:05:00.000Z';
  const value = { ...draft, sourceUpdatedAtISO: updatedAtISO, openedAtISO, sourceVersionId: 'c'.repeat(64) };
  const before = [{ ageMonths: 150, height: 155, weight: 43, dateISO: '2025-12-17' }];
  const opened = { visit: original.payload.visit, intake: { history: before }, bisphos: { dawka: 'fikcyjna' }, _contentAtISO: '2026-11-18T12:00:00.000Z' };
  const payload = { ...original.payload, intake: { history: [{ ...before[0], dateISO: '2025-12-20' }] } };
  const source = { ...original, rev: 3, updatedAtISO: later, payload };
  const visitContentDigest = async content => createHash('sha256').update(JSON.stringify(content)).digest('hex');
  // Skrót z atrapy jest zawsze taki sam, więc wizyta źródłowa nie różni się od tej, z której otwarto formularz.
  const unchanged = { rows: [{ ...original, updatedAtISO }], visitContentDigest: undefined };
  const review = changes => resume(changes.value || value, { rows: [source], opened, visitContentDigest, ...changes });

  it.each([
    ['kolejna wersja', source],
    ['ten sam numer i inna chwila zmiany, jak po synchronizacji', { ...source, rev: 2 }],
  ])('przywraca wpis i nadal wskazuje sejfowi pierwotną wersję: %s', async (_name, row) => {
    const result = await review({ rows: [row] });
    expect(result.state).toMatchObject({ mode: 'new', visitId: 'draft', snapshotId: null, requiresLatest: false, busy: false });
    expect(result.canSave).toBe(true);
    expect(result.form.user.weight).toBe(54);
    // Z tą podstawą brama P14 porównuje obie wersje przed zapisem; z bieżącą cofnęłaby cudzą zmianę bez pytania.
    expect(result.sourceVersion()).toEqual({ patientId: 'A', snapshotId: 'snap-1', rev: 2, updatedAtISO, openedAtISO,
      contentDigest: draft.contentDigest, versionId: value.sourceVersionId, profileRevisionId: draft.profileRevisionId });
    expect(result.encounter.archivedIntakeForVisit(result.form.visit, null, null)).toEqual(before);
    expect(result.encounter.getVisitBisphosBaseline('A', 'draft')).toEqual(opened.bisphos);
    expect(result.discardExact).not.toHaveBeenCalled();
    expect(result.resumed).toEqual([{ patientId: 'A' }]);
    expect(result.notice.mock.calls.map(([text]) => text)).toEqual(['Po otwarciu nowej wizyty zmieniono wcześniejsze dane tego ' +
      'pacjenta, na przykład w innym oknie albo na innym urządzeniu. Nowa wizyta nie jest jeszcze zapisana. Jeśli jej zapis cofnąłby zmieniony ' +
      'pomiar, aplikacja zapyta, którą wersję zachować. O inne zmienione dane, na przykład punkty leczenia GH, nie zapyta.']);
    // Długi komunikat: 20 s zamiast zwykłych 9 s.
    expect(result.notice.mock.calls[0][1]).toEqual({ ton: 'info', czas: 20000 });
  });

  it('historię spożycia odziedziczoną z siatek bierze z chwili otwarcia, a nie z poprawionej wizyty', async () => {
    const growth = height => ({ visit: original.payload.visit, advanced: { data: { measurements: [{ ageMonths: 150, height, weight: 43 }] } } });
    const result = await review({ opened: growth(155), rows: [{ ...source, payload: growth(156) }] });
    expect(result.encounter.inheritedIntakeForVisit(result.form.visit).map(row => row.height)).toEqual([155]);
  });

  it('nie mówi o niezapisanej wizycie, gdy zapisano ją w DocPro, zanim Start był widoczny', async () => {
    const result = await review({ proReady: false });
    expect(result.canSave).toBe(true);
    expect(result.notice).not.toHaveBeenCalled();
    result.encounter.saved('A', 'nowy', 'draft', 0, { ...original.payload, visit: result.form.visit });
    expect(result.win.VildaHomeEncounter.state('A')).toMatchObject({ snapshotId: 'nowy' });
    result.enablePro();
    expect(result.notice).not.toHaveBeenCalled();
  });

  it('chowa pokazaną już informację o niezapisanej wizycie, gdy zapisano ją w DocPro', async () => {
    const result = await review({});
    expect(result.notice).toHaveBeenCalledOnce();
    result.encounter.saved('A', 'nowy', 'inna-wizyta', 0, null);
    expect(result.hide).not.toHaveBeenCalled();
    result.encounter.saved('A', 'nowy', 'draft', 0, { ...original.payload, visit: result.form.visit });
    expect(result.hide).toHaveBeenCalledOnce();
  });

  it('nie mówi o wizycie poprzedniego pacjenta, gdy przed pokazaniem Startu wybrano innego', async () => {
    const result = await review({ proReady: false });
    result.session.set('vildaCurrentPatientId', 'B');
    result.enablePro();
    expect(result.notice).not.toHaveBeenCalled();
  });

  it('przywraca wpis, gdy zegar urządzenia, na którym zapisano wizytę źródłową, się spieszy', async () => {
    const fast = '2026-11-18T13:04:00.000Z';
    const result = await review({ value: { ...value, sourceUpdatedAtISO: fast }, opened: { ...opened, _contentAtISO: fast } });
    expect(result.canSave).toBe(true);
    expect(result.sourceVersion()).toMatchObject({ rev: 2, updatedAtISO: fast });
  });

  it.each([
    ['pacjenta', ({ session }) => session.set('vildaCurrentPatientId', 'B')],
    ['kopię szkicu', ({ form }) => { form._vildaVisitDraft = { base: draftId, copy: '8'.repeat(32) }; }],
  ])('nie wznawia niczego, gdy w trakcie porównywania wersji zmieniono %s', async (_name, duringDigest) => {
    const result = await review({ duringDigest });
    expect(result.canSave).toBe(false);
    expect(result.encounter.canSave('A')).toBe(false);
    expect(result.resumed).toEqual([]);
    expect(result.notice).not.toHaveBeenCalled();
    expect(result.discardExact).not.toHaveBeenCalled();
  });

  it('nie pokazuje informacji, gdy źródła nikt nie zmienił', async () => {
    const result = await review(unchanged);
    expect(result.canSave).toBe(true);
    expect(result.notice).not.toHaveBeenCalled();
  });

  it('przywraca wizytę ze źródłem bez zmian także wtedy, gdy nie zachowały się wczytane dane', async () => {
    const result = await review({ ...unchanged, opened: null });
    expect(result.canSave).toBe(true);
    expect(result.resumed).toEqual([{ patientId: 'A' }]);
  });

  it.each([
    ['ta sama wersja i chwila zmiany, inna treść', { rows: [{ ...source, rev: 2, updatedAtISO }] }],
    ['brak chwili zmiany źródła w szkicu', { value: { ...value, sourceUpdatedAtISO: null } }],
    ['brak skrótu pierwotnej wersji', { value: { ...value, contentDigest: undefined } }],
    ['brak danych, z którymi otwarto formularz', { opened: null }],
    ['dane otwarcia bez wskazania wizyty', { opened: { ...opened, visit: undefined } }],
    ['dane otwarcia innej wizyty', { opened: { ...opened, visit: { patientId: 'A', visitId: 'draft' } } }],
    ['dane otwarcia innego pacjenta', { opened: { ...opened, visit: { ...original.payload.visit, patientId: 'B' } } }],
    ['dane otwarcia podmienione już na poprawioną wersję, na przykład na stronie Klirensu', { opened: JSON.parse(JSON.stringify(payload)) }],
    ['dane otwarcia nowsze niż otwarcie formularza', { opened: { ...opened, _contentAtISO: later } }],
    ['wersja pośrednia, zapisana gdzie indziej przed otwarciem formularza', { opened: { ...opened, _contentAtISO: between } }],
    ['wersja pośrednia, gdy szkic nie ma chwili otwarcia', { value: { ...value, openedAtISO: null }, opened: { ...opened, _contentAtISO: between } }],
    ['źródło bez zmian, ale inna strona wczytała nowszą wizytę', { ...unchanged, opened: { ...opened, visit: { patientId: 'A', visitId: 'visit-9' } } }],
    ['źródło bez zmian, ale wczytano dane innego pacjenta', { ...unchanged, opened: { ...opened, visit: { ...original.payload.visit, patientId: 'B' } } }],
    ['źródło bez zmian, ale wczytane dane są od niego nowsze', { ...unchanged, opened: { ...opened, _contentAtISO: between } }],
    ['inna kopia formularza', { marker: { base: 'd'.repeat(32) } }],
    ['źródło w koszu', { rows: [{ ...source, snapshotId: 'snap-2', visitId: 'visit-2' }] }],
    ['nierozstrzygnięte korekty źródła', { rows: [{ ...source, payload: { ...payload, _visitCorrection: { alternatives: [{ payload }] } } }] }],
    ['zmieniona kartoteka', { profileRevisionId: 'prf-new' }],
    ['ta wizyta jest już zapisana', { rows: [source, { ...source, snapshotId: 'inny', visitId: 'draft' }] }],
    ['ta wizyta była zapisana w tym oknie, a gdzie indziej ją usunięto', { value: { ...value, snapshotId: 'draft-snapshot', revision: 0 } }],
    ['ta wizyta jest w koszu', { trash: [{ patientId: 'A', visitId: 'draft' }] }],
    ['korekta wizyty zmienionej gdzie indziej', { value: { ...edit, sourceUpdatedAtISO: updatedAtISO } }],
  ])('nie wznawia zapisu, ale zostawia wpis na ekranie: %s', async (_name, changes) => {
    const result = await review(changes);
    expect(result.canSave).toBe(false);
    expect(result.state).toMatchObject({ mode: 'browse', requiresLatest: true });
    expect(result.revisionTarget).toThrow(/ponownie/);
    expect(result.sourceVersion()).toBeNull();
    expect(result.discardExact).toHaveBeenCalledOnce();
    expect(result.form.user.weight).toBe(54);
    expect(result.resumed).toEqual([{ patientId: 'A', refused: true }]);
    expect(result.notice.mock.calls[0][0]).toMatch(/ Formularz w zakładce „Analiza” jest tylko do odczytu\. Jeśli są w nim wpisy, których nie ma w historii wizyt, zanotuj je, zanim otworzysz aktualną wersję lub zamkniesz kartę\.$/);
    expect(result.notice.mock.calls[0][1]).toEqual({ ton: 'info', czas: 20000 });
    // Koniec odtwarzania tej samej strony nie zastępuje powodu odmowy ogólnym zdaniem.
    result.win.VildaUiIntents.peek = () => null;
    await result.settled();
    expect(result.notice).toHaveBeenCalledOnce();
    expect(result.resumed).toHaveLength(1);
  });

  it('po kolejnym odświeżeniu nadal pokazuje wpis, którego nie da się zapisać', async () => {
    const result = await review({ historical: true });
    expect(result.canSave).toBe(false);
    expect(result.resumed).toEqual([{ patientId: 'A', refused: true }]);
    expect(result.notice.mock.calls.map(([text]) => text)).toEqual(['Nie wznowiono otwartej wizyty. Formularz w zakładce ' +
      '„Analiza” jest tylko do odczytu. Jeśli są w nim wpisy, których nie ma w historii wizyt, zanotuj je, zanim otworzysz aktualną wersję ' +
      'lub zamkniesz kartę.']);
  });
});

describe('Rozbieżność dat po przeładowaniu przez stary baner', () => {
  const saved = { ...original, clinicalDateISO: '2026-12-01',
    payload: { ...original.payload, user: { measuredAtISO: '2026-11-29' } } };

  it('podaje obie potwierdzone daty, zachowuje szkic i nie wznawia edycji', async () => {
    const result = await resume(edit, { rows: [saved], reviewDate: true, proReady: false });
    expect(result.notice).not.toHaveBeenCalled();
    result.enablePro();
    result.enablePro();
    expect(result.notice).toHaveBeenCalledOnce();
    expect(result.notice.mock.calls[0][0]).toMatch(/29\.11\.2026.*01\.12\.2026.*Sprawdź datę/);
    expect(result.state.mode).toBe('browse');
    expect(result.canSave).toBe(false);
    expect(result.form.visit.clinicalDateISO).toBe('2026-11-29');
    expect(result.discardExact).not.toHaveBeenCalled();
  });

  it.each([
    { afterRead: 'account' }, { afterRead: 'patient' }, { formVisit: 'other' },
    { rows: [{ ...saved, patientId: 'B' }] }, { rows: [{ ...saved, clinicalDateISO: '2026-11-29' }] },
    { rows: [{ ...saved, payload: { ...saved.payload, user: { measuredAtISO: '2026-11-28' } } }] },
  ])('pomija niepotwierdzoną rozbieżność, przypadek %#', async options => {
    const result = await resume(edit, { reviewDate: true, rows: [saved], ...options });
    expect(result.notice).not.toHaveBeenCalled();
    expect(result.form.visit.clinicalDateISO).toBe('2026-11-29');
  });
});

describe('first visit recorded by a dependent document', () => {
  const marker = {base:draftId, copy:'8'.repeat(32)};
  const {patientId, visitId} = draft;
  const snapshotId = 'recorded-in-lab';

  async function pendingSubmission(lab) {
    const {win, encounter:api, form, session} = await resume(draft, {marker});
    const binding = api.captureDocumentationBinding(patientId, {lab});
    const payload = {visit:form.visit, user:form.user};
    let resumeEncryption, started;
    const pending = new Promise(resolve => { resumeEncryption = resolve; });
    const writing = new Promise(resolve => { started = resolve; });
    win.VildaSaveStatusIndicator = {getCurrentDecision: () => ({})};
    win.VildaUiIntents.prepare = vi.fn(async () => {}).mockImplementationOnce(async (_kind, intent) => {
      started(intent);
      await pending;
    });
    win.VildaDataImportExport.saveUserDataWithReceipt = async options => {
      api.captureReceipt(patientId, visitId, !lab);
      api.saved(patientId, snapshotId, visitId, 0, lab ? options.collectUserData() : payload);
      return {saved:true, referenceVerified:true, patientId, snapshotId};
    };
    const accepted = vi.fn();
    const result = binding.ensureRecorded().then(ok => { accepted(ok); return ok; });
    const intent = await writing;
    await new Promise(resolve => { setImmediate(resolve); });
    expect(accepted).not.toHaveBeenCalled();
    return {api, form, payload, session, result, intent, resumeEncryption};
  }

  it('only carries the accepted Lab copy through the first receipt and a second reload', async () => {
    const {api, form, payload, result, intent, resumeEncryption} = await pendingSubmission(true);
    resumeEncryption();
    expect(await result).toBe(true);
    expect(intent).toMatchObject({snapshotId, revision:0, draftId:marker.copy});
    expect(api.acceptsSessionDraft(form)).toBe(true);
    const rows = [original, {patientId, visitId, snapshotId, rev:0, payload}];
    const current = await resume(intent, {rows, marker});
    expect(current.state).toMatchObject({mode:'new', snapshotId, revision:0});
    expect(current.canSave).toBe(true);
    const older = await resume(intent, {rows, marker:{base:draftId, copy:'9'.repeat(32)}});
    expect(older.canSave).toBe(false);
  });

  it.each([{base:draftId}, {base:draftId, copy:'bad'}, {base:draftId, copy:draftId},
    {base:'4'.repeat(32), copy:draftId}])('cannot promote an invalid or already used copy %#', async candidate => {
    const {encounter:api, form} = await resume(draft, {marker:candidate});
    api.saved(patientId, snapshotId, visitId, 0, form);
    expect(api.acceptsSessionDraft(form)).toBe(false);
  });

  it.each(['patient', 'revision'])('rejects a document after a change of %s during encryption', async reason => {
    const {api, session, payload, result, intent, resumeEncryption} = await pendingSubmission(false);
    // A native submission is live and cannot adopt the earlier Lab copy.
    expect([marker.base, marker.copy]).not.toContain(intent.draftId);
    if (reason === 'patient') session.set('vildaCurrentPatientId', 'B');
    else api.saved(patientId, snapshotId, visitId, 1, payload);
    resumeEncryption();
    expect(await result).toBe(false);
  });
});
