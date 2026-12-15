import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

const encounter = readFileSync(new URL('../../vilda_home_encounter.js', import.meta.url), 'utf8');

const original = { patientId: 'A', visitId: 'visit-1', snapshotId: 'snap-1', rev: 2,
  payload: { visit: { patientId: 'A', visitId: 'visit-1' } } };
const edit = { patientId: 'A', mode: 'edit', visitId: 'visit-1', snapshotId: 'snap-1',
  revision: 2, sourceSnapshotId: 'snap-1', sourceRevision: 2, contentDigest:'a'.repeat(64) };
const draft = { ...edit, mode: 'new', visitId: 'draft', snapshotId: null, revision: null };

async function resume(value, { rows = [original], profile = 'ready', selected = 'A', formVisit = value.visitId,
  afterRead, visitContentDigest = async () => 'a'.repeat(64) } = {}) {
  const listeners = new Map();
  const document = { addEventListener: (name, listener) => listeners.set(name, listener), dispatchEvent() {} };
  const session = new Map([['vildaCurrentPatientId', selected]]);
  const sessionStorage = { getItem: key => session.get(key) ?? null, setItem: (key, val) => session.set(key, val),
    removeItem: key => session.delete(key) };
  let user = 'doctor';
  const visit = { patientId: selected, visitId: formVisit, clinicalDateISO: '2026-11-29' };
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
    VildaUiIntents: { peek: () => 'cipher', open: async (_kind, _raw, current) => ({ value, current, discardExact }) },
    VildaDataImportExport: { getRestoredVisitReference: () => ({ visit, user: { dobISO: '2013-06-17' } }) },
    VildaDobAge: { refresh() { refreshedAges.push(win.VildaHomeEncounter.state(selected).visitId); } },
    VildaVisitContext: { capture: () => visit }, VildaHomeVisitComparisonModel: {
      measurementDate: () => null, clinicalDate: () => visit.clinicalDateISO } };
  win.window = win;
  new Function('window', 'document', encounter)(win, document);
  await listeners.get('vilda:main-session-restored')();
  return { state: win.VildaHomeEncounter.state(selected), canSave: win.VildaHomeEncounter.canSave(selected),
    revisionTarget: () => win.VildaHomeEncounter.revisionTarget({ visit }),
    sourceVersion: () => win.VildaHomeEncounter.sourceVersion({ visit }), discardExact, refreshedAges, session };
}

describe('reopening an encrypted encounter intent after a native restore', () => {
  it('requires the exact opened archive for an edit or a previously recorded draft', async () => {
    const contentDigest = 'a'.repeat(64);
    for (const mode of ['edit','new']) {
      const value = {...edit,mode,contentDigest};
      const current = await resume(value, {visitContentDigest:async () => contentDigest});
      expect(current.canSave).toBe(true);
      expect(current.revisionTarget().contentDigest).toBe(contentDigest);
      const stale = await resume(value, {visitContentDigest:async () => 'b'.repeat(64)});
      expect(stale.canSave).toBe(false);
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
