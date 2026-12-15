import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

const encounter = readFileSync(new URL('../../vilda_home_encounter.js', import.meta.url), 'utf8');

const original = { patientId: 'A', visitId: 'visit-1', snapshotId: 'snap-1', rev: 2,
  payload: { visit: { patientId: 'A', visitId: 'visit-1' } } };
const edit = { patientId: 'A', mode: 'edit', visitId: 'visit-1', snapshotId: 'snap-1',
  revision: 2, sourceSnapshotId: 'snap-1', sourceRevision: 2, contentDigest:'a'.repeat(64) };
const draft = { ...edit, mode: 'new', visitId: 'draft', snapshotId: null, revision: null };

async function resume(value, { rows = [original], profile = 'ready', selected = 'A', formVisit = value.visitId,
  afterRead, proReady = true, reviewDate = false, visitContentDigest = async () => 'a'.repeat(64) } = {}) {
  const listeners = new Map();
  const document = { addEventListener: (name, listener) => listeners.set(name, listener), dispatchEvent() {} };
  const session = new Map([['vildaCurrentPatientId', selected]]);
  const sessionStorage = { getItem: key => session.get(key) ?? null, setItem: (key, val) => session.set(key, val),
    removeItem: key => session.delete(key) };
  let user = 'doctor';
  const visit = { patientId: selected, visitId: formVisit, clinicalDateISO: '2026-11-29' };
  const form = { visit, user: { dobISO: '2013-06-17', weight: 54 } };
  const notice = vi.fn();
  const discardExact = vi.fn();
  const refreshedAges = [];
  const win = { document, sessionStorage, addEventListener() {}, CustomEvent: class {}, __VILDA_HOME_GABINET_PREVIEW__: true,
    VildaVault: { visitContentDigest, isUnlocked: () => true, getCurrentUser: () => ({ userId: user }),
      captureSyncOperationSession: () => user, assertSyncOperationSession(token) { if (token !== user) throw Error(); },
      async getPatientVisits() {
        if (afterRead === 'account') user = 'other';
        if (afterRead === 'patient') session.set('vildaCurrentPatientId', 'B');
        return rows;
      },
      getLatestSnapshot: async () => null, getPatient: async () => ({ profile: { status: profile } }) },
    VildaUiIntents: { peek: () => reviewDate ? null : 'cipher', open: async (_kind, _raw, current) => ({ value, current, discardExact }),
      prepare: async () => {} },
    VildaHomeGabinet: { isAvailable: () => proReady }, VildaDymek: { pokaz: notice },
    VildaDataImportExport: { getRestoredVisitReference: () => form },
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
  if (reviewDate) await listeners.get('vilda:initial-main-session-restore-settled')({ type: 'vilda:initial-main-session-restore-settled' });
  return { state: win.VildaHomeEncounter.state(selected), canSave: win.VildaHomeEncounter.canSave(selected),
    form, notice, enablePro() { proReady = true; listeners.get('vildaProAccessChanged')?.(); },
    win, api: win.VildaHomeEncounter, revisionTarget: () => win.VildaHomeEncounter.revisionTarget({ visit }),
    sourceVersion: () => win.VildaHomeEncounter.sourceVersion({ visit }), discardExact, refreshedAges, session };
}

describe('reopening an encrypted encounter intent after a native restore', () => {
  it('uznaje pierwszy potwierdzony zapis szkicu przez Lab dla obu zakładek tylko do pierwszej korekty', async () => {
    const rows = [original];
    const {api, win, form} = await resume(draft, {rows});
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
    const {api, form} = await resume(draft);
    const {patientId, visitId} = draft;
    const canReturn = api.captureLabVersion(patientId, visitId);
    const pack = api.captureDocumentationBinding(patientId, {lab:true});
    api.saved(patientId, 'inny-zapis', visitId, 0, form);
    expect(canReturn()).toBe(false);
    expect(await pack.ensureRecorded()).toBe(false);
  });

  it('wstrzymuje rozpoczęte badanie po korekcie bez wychodzenia z Lab, a nowe wiąże z bieżącą wersją', async () => {
    const row = {...original};
    const {api} = await resume(edit, {rows:[row]});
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
    ['another restored visit', edit, { formVisit: 'other-visit' }],
    ['another selected patient', edit, { selected: 'B' }],
    ['account change during vault read', edit, { afterRead: 'account' }],
    ['patient change during vault read', edit, { afterRead: 'patient' }],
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
      .toEqual({ patientId: 'A', snapshotId: 'snap-1', rev: 2, updatedAtISO, contentDigest:draft.contentDigest });
    // An intent written before this change has no change time: the gate compares content as before.
    expect((await resume(draft)).sourceVersion()).toBeNull();
    expect((await resume({ ...edit, sourceUpdatedAtISO: updatedAtISO })).sourceVersion()).toBeNull();
    const provisional = { ...draft, contentDigest:'a'.repeat(64), snapshotId: 'draft-snapshot', revision: 1, sourceUpdatedAtISO: updatedAtISO };
    const target = { ...original, visitId: 'draft', snapshotId: 'draft-snapshot', rev: 1,
      payload: { visit: { patientId: 'A', visitId: 'draft' } } };
    expect((await resume(provisional, { rows: [original, target] })).sourceVersion()).toBeNull();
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
