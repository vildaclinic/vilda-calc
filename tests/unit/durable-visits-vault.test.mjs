import { czytnikRekordowTegoKonta, profilTegoSamegoKonta } from '../support/profil-tego-samego-konta.mjs';
import { zaladuj276, zaladujRetencjeV1 } from '../support/starsza-aplikacja.mjs';
import { signFictionalTransfer } from '../support/fictional-patient-transfer.mjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
const PASSWORD = 'Fictional#Visits!2026Aa';
const copy = value => JSON.parse(JSON.stringify(value));
function storage() { const data = new Map(); return { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: key => data.delete(key), key: index => [...data.keys()][index] ?? null, get length() { return data.size; } }; }
const readers = new WeakMap();
async function mergeAuthored(vault, projection) {
  return vault.mergeSyncPayload(await signFictionalTransfer(readers.get(vault), 'full', projection));
}
async function device({historical = false} = {}) {
  const win = { crypto: globalThis.crypto, TextEncoder, TextDecoder, btoa: globalThis.btoa, atob: globalThis.atob,
    localStorage: storage(), sessionStorage: storage(), setTimeout, clearTimeout, addEventListener() {}, removeEventListener() {},
    document: { addEventListener() {}, removeEventListener() {}, hidden: false } };
  win.window = win; win.self = win; win.top = win; win.localStorage.setItem('vildaRetention', '0');
  loadBrowserScript('vilda_crypto.js', win);
  if (historical) { zaladujRetencjeV1(win); zaladuj276(win); }
  else { loadBrowserScript('vilda_retention.js', win); loadBrowserScript('vilda_vault.js', win); }
  const vault = win.VildaVault, adapter = vault.createInMemoryAdapter(); vault.setStorageAdapter(adapter);
  await profilTegoSamegoKonta(win, PASSWORD, { label: 'Fictional visit tests', iterations: 10000 });
  if (!historical) readers.set(vault, await czytnikRekordowTegoKonta(win));
  return { vault, adapter, win };
}
function clock(iso = '2026-01-01T10:00:00.000Z') { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(iso)); }
function next(iso) { vi.setSystemTime(new Date(iso)); }
function visit(day = '2026-01-01') { return { version: 1, visitId: globalThis.crypto.randomUUID(), patientId: null, clinicalDateISO: day, createdAtISO: new Date().toISOString(), origin: 'explicit' }; }
function payload(metadata, height = 130) { return { name: 'Fikcyjny Pacjent Wizyt', user: { firstName: 'Fikcyjny', lastName: 'Pacjent Wizyt', sex: 'M', dobISO: '2016-01-01', age: 10, ageMonths: 0, height, weight: 30, measuredAtISO: metadata?.clinicalDateISO || '2026-01-01' }, ...(metadata ? { visit: metadata } : {}) }; }
async function save(vault, metadata, patientId, height = 130) { return vault.savePatient(payload(metadata, height), { dedup: false, ...(patientId ? { patientId } : {}) }); }
async function stripMetadata(vault, adapter, patientId) {
  const userId = vault.getCurrentUser().userId;
  for (const row of await adapter.listSnapshotsForUser(userId, patientId)) {
    const plain = await readers.get(vault).openSnapshot(row.patientId, row.snapshotId, row.payloadCipher); delete plain.visit;
    await adapter.putSnapshotForUser(userId, { ...row, payloadCipher: await readers.get(vault).sealSnapshot(row.patientId, row.snapshotId, plain) });
  }
}
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

function nativeCiphertext(cipher) {
  return Buffer.from(cipher.data, 'base64').subarray(Buffer.byteLength('VILDA-RECORD') + 1).toString('base64');
}
const nativeBytes = bytes => Buffer.from(bytes).toString('base64');

describe('ostatnia kliniczna data wizyty', () => {
  it('wybiera datę aktualnej wersji wizyty i pomija przyszłe oraz techniczne daty zapisu', async () => {
    clock();
    const { vault, adapter } = await device();
    const superseded = visit('2026-01-20');
    const { patientId } = await save(vault, superseded);
    next('2026-01-02T10:00:00Z');
    await save(vault, { ...superseded, clinicalDateISO: '2026-01-10' }, patientId);

    next('2026-01-03T10:00:00Z');
    const legacy = payload();
    legacy.user.measuredAtISO = '2026-01-15';
    const measured = await vault.savePatient(legacy, { patientId, dedup: false });
    await save(vault, visit('2026-03-01'), patientId);
    next('2026-01-25T10:00:00Z');
    delete legacy.user.measuredAtISO;
    const technical = await vault.savePatient(legacy, { patientId, dedup: false });
    const userId = vault.getCurrentUser().userId;
    for (const { snapshotId } of [measured, technical]) {
      const row = await adapter.getSnapshotForUser(userId, snapshotId);
      const plain = await readers.get(vault).openSnapshot(row.patientId, row.snapshotId, row.payloadCipher);
      delete plain.visit;
      await adapter.putSnapshotForUser(userId, { ...row, payloadCipher: await readers.get(vault).sealSnapshot(row.patientId, row.snapshotId, plain) });
    }

    expect(await vault.getRecentVisitDay(patientId, '2026-01-09')).toBeNull();
    expect(await vault.getRecentVisitDay(patientId, '2026-01-10')).toBe('2026-01-10');
    expect(await vault.getRecentVisitDay(patientId, '2026-02-28')).toBe('2026-01-15');
    expect(await vault.getRecentVisitDay(patientId, '2026-03-01')).toBe('2026-03-01');
  });

  it('wybiera później utworzoną wizytę tego samego dnia mimo późniejszej poprawki porannej wizyty', async () => {
    clock('2026-01-20T08:00:00Z');
    const { vault } = await device();
    const morning = visit('2026-01-20');
    const { patientId } = await save(vault, morning);
    next('2026-01-20T12:15:00Z');
    const afternoon = { ...visit('2026-01-20'), createdAtISO: '2026-01-20T13:00:00+01:00' };
    await save(vault, afternoon, patientId, 131);
    next('2026-01-20T16:00:00Z');
    await save(vault, morning, patientId, 132);
    await save(vault, visit('2026-01-21'), patientId, 133);

    expect(await vault.getRecentVisit(patientId, '2026-01-19')).toBeNull();
    expect(await vault.getRecentVisit(patientId, '2026-01-20')).toEqual({
      day: '2026-01-20', registeredAt: '2026-01-20T12:00:00.000Z',
    });
    expect(await vault.getRecentVisit(patientId, '2026-01-21')).toEqual({
      day: '2026-01-21', registeredAt: '2026-01-20T16:00:00.000Z',
    });
  });

  it('dla starszej wizyty używa pierwszego zachowanego prawidłowego zapisu zamiast wyliczonej północy', async () => {
    clock('2026-01-01T08:30:00Z');
    const { vault, adapter } = await device();
    const first = await save(vault, null);
    next('2026-01-01T14:00:00Z');
    const second = await save(vault, null, first.patientId, 131);
    const read = () => vault.getRecentVisit(first.patientId, '2026-01-01');

    expect(await read()).toEqual({ day: '2026-01-01', registeredAt: '2026-01-01T08:30:00.000Z' });

    const userId = vault.getCurrentUser().userId;
    const replaceSaveTime = async (snapshotId, savedAtISO) => {
      const row = await adapter.getSnapshotForUser(userId, snapshotId);
      await adapter.putSnapshotForUser(userId, { ...row, savedAtISO });
    };
    await replaceSaveTime(first.snapshotId, '2025-11-31T12:15:00Z');
    expect(await read()).toEqual({ day: '2026-01-01', registeredAt: '2026-01-01T14:00:00.000Z' });
    await replaceSaveTime(second.snapshotId, '2025-12-31T24:00:00Z');
    expect(await read()).toEqual({ day: '2026-01-01', registeredAt: null });
  });

  it('odszyfrowuje ponownie wyłącznie zmienioną wersję nawet przy niezmienionym czasie zapisu karty', async () => {
    clock('2026-03-01T10:00:00Z');
    const { vault, adapter, win } = await device();
    const latestClinical = visit('2026-01-19');
    const { patientId, snapshotId } = await save(vault, latestClinical);
    next('2026-03-02T10:00:00Z');
    await save(vault, visit('2026-01-14'), patientId);
    const userId = vault.getCurrentUser().userId;
    const stored = await adapter.listSnapshotsForUser(userId, patientId);
    const [directoryEntry] = await vault.listPatients({ strict: true });
    const decrypt = vi.spyOn(win.crypto.subtle, 'decrypt');
    const put = vi.spyOn(adapter, 'putSnapshotForUser');
    const readDay = (entry = directoryEntry) => vault.getRecentVisitDay(patientId, '2026-03-02', { directoryEntry: entry });
    const decryptedSnapshots = rows => {
      const ciphertexts = new Map(rows.map(row => [nativeCiphertext(row.payloadCipher), row.payloadCipher.data]));
      return decrypt.mock.calls.map(([, , data]) => ciphertexts.get(nativeBytes(data))).filter(Boolean);
    };

    expect(await readDay()).toBe('2026-01-19');
    expect(decryptedSnapshots(stored)).toHaveLength(2);
    decrypt.mockClear();
    expect(await readDay()).toBe('2026-01-19');
    expect(decryptedSnapshots(stored)).toEqual([]);
    expect(put).not.toHaveBeenCalled();

    next('2026-03-01T12:00:00Z');
    await vault.updateSnapshotPayload(patientId, snapshotId, payload({ ...latestClinical, patientId, clinicalDateISO: '2026-01-10' }),
      { preserveSavedAt: true });
    const changed = await adapter.listSnapshotsForUser(userId, patientId);
    const changedRow = changed.find(row => row.snapshotId === snapshotId);
    const [nextEntry] = await vault.listPatients({ strict: true });
    expect(changedRow.savedAtISO).toBe(stored.find(row => row.snapshotId === snapshotId).savedAtISO);
    expect(nextEntry.lastSavedAtISO).toBe(directoryEntry.lastSavedAtISO);
    expect(nextEntry.snapshotCount).toBe(directoryEntry.snapshotCount);

    decrypt.mockClear();
    put.mockClear();
    expect(await readDay(nextEntry)).toBe('2026-01-14');
    expect(decryptedSnapshots(changed)).toEqual([changedRow.payloadCipher.data]);
    expect(put).not.toHaveBeenCalled();

    // Same IV and technical metadata do not authorize reuse of a different ciphertext.
    const competing = changed.find(row => row.snapshotId !== snapshotId);
    const { data } = competing.payloadCipher;
    const corrupted = { ...competing, payloadCipher: { ...competing.payloadCipher,
      data: data.slice(0, -8) + (data.at(-8) === 'A' ? 'B' : 'A') + data.slice(-7) } };
    await adapter.putSnapshotForUser(userId, corrupted);
    decrypt.mockClear();
    put.mockClear();
    expect(await readDay(nextEntry)).toBe('2026-01-10');
    expect(decryptedSnapshots([changedRow, corrupted])).toEqual([corrupted.payloadCipher.data]);
    expect(put).not.toHaveBeenCalled();
  });

  it.each([
    ['zmiana widoku', 'VAULT_READ_CANCELLED'],
    ['blokada sejfu', 'SESSION_CHANGED'],
  ])('przerywa odczyt daty w trakcie odszyfrowania po zmianie kontekstu: %s', async (reason, code) => {
    clock();
    const { vault, adapter, win } = await device();
    const first = await save(vault, visit());
    const { patientId } = first;
    expect(await vault.getRecentVisitDay(patientId, '2026-02-01')).toBe('2026-01-01');
    next('2026-01-02T10:00:00Z');
    const { snapshotId } = await save(vault, visit('2026-01-02'), patientId);
    const userId = vault.getCurrentUser().userId;
    const older = await adapter.getSnapshotForUser(userId, first.snapshotId);
    const snapshot = await adapter.getSnapshotForUser(userId, snapshotId);
    let active = true;
    let startDecryption, releaseDecryption;
    const started = new Promise(resolve => { startDecryption = resolve; });
    const ready = new Promise(resolve => { releaseDecryption = resolve; });
    const original = win.crypto.subtle.decrypt.bind(win.crypto.subtle);
    const decrypt = vi.spyOn(win.crypto.subtle, 'decrypt').mockImplementation(async (...args) => {
      if (nativeBytes(args[2]) === nativeCiphertext(snapshot.payloadCipher)) {
        startDecryption();
        await ready;
      }
      return original(...args);
    });
    const readDay = () => vault.getRecentVisitDay(patientId, '2026-02-01', { isCurrent: () => active });
    const pending = readDay();
    const denied = expect(pending).rejects.toMatchObject({ code });
    await started;
    active = false;
    if (reason === 'blokada sejfu') vault.lock();
    releaseDecryption();
    await denied;

    if (reason === 'blokada sejfu') await vault.unlockUser(userId, PASSWORD);
    active = true;
    decrypt.mockClear();
    expect(await readDay()).toBe('2026-01-02');
    expect(decrypt.mock.calls.some(([, , data]) => nativeBytes(data) === nativeCiphertext(snapshot.payloadCipher))).toBe(true);
    if (reason === 'blokada sejfu') {
      expect(decrypt.mock.calls.some(([, , data]) => nativeBytes(data) === nativeCiphertext(older.payloadCipher))).toBe(true);
    }
  });
});

describe('durable encrypted visit identity', () => {
  it('groups revisions but keeps two explicit visits on one day distinct; corrections do not change UUID or date', async () => {
    clock(); const { vault, adapter } = await device(); const firstVisit = visit(), secondVisit = visit();
    const first = await save(vault, firstVisit); next('2026-01-01T11:00:00Z');
    const revision = await save(vault, firstVisit, first.patientId, 131); next('2026-01-01T12:00:00Z');
    await save(vault, secondVisit, first.patientId, 132); next('2026-02-01T10:00:00Z');
    const corrected = await save(vault, firstVisit, first.patientId, 133);
    const groups = await vault.getPatientVisits(first.patientId);
    expect(groups).toHaveLength(2);
    const firstGroup = groups.find(row => row.visitId === firstVisit.visitId);
    expect(firstGroup).toMatchObject({ clinicalDateISO: '2026-01-01', snapshotId: corrected.snapshotId, revisionCount: 3 });
    expect(firstGroup.sourceSnapshotIds).toEqual(expect.arrayContaining([first.snapshotId, revision.snapshotId, corrected.snapshotId]));
    expect(firstGroup.payload.user.height).toBe(133);
    expect(vault.getCommittedSavePayload(corrected).visit).toMatchObject({ ...firstVisit, patientId: first.patientId });
    const raw = await adapter.listSnapshotsForUser(vault.getCurrentUser().userId, first.patientId);
    expect(raw.every(row => !('visit' in row) && !('visitId' in row) && !('clinicalDateISO' in row))).toBe(true);
    expect(JSON.stringify(raw)).not.toContain(firstVisit.visitId);
  });
  it('corrects only the selected visit revision, preserves the latest visit and refuses stale edits', async () => {
    clock();
    const { vault } = await device();
    const older = await save(vault, visit()); next('2026-02-01T12:00:00Z');
    const latest = await save(vault, visit('2026-02-01'), older.patientId, 141);
    const target = (await vault.getPatientVisits(older.patientId)).find(row => row.snapshotId === older.snapshotId);
    const update = copy(target.payload);
    update.user.weight = 31;
    const expectedVisit = { visitId: target.visitId, revision: target.rev, isCurrent: () => true };
    const receipt = await vault.updateSnapshotPayload(older.patientId, older.snapshotId, update, { expectedVisit });
    expect(receipt.visitRevision).toBe(target.rev + 1);
    expect(vault.getCommittedSavePayload(receipt).user.weight).toBe(31);
    expect((await vault.getPatient(older.patientId)).snapshots[0].snapshotId).toBe(latest.snapshotId);
    await expect(vault.updateSnapshotPayload(older.patientId, older.snapshotId, update, { expectedVisit }))
      .rejects.toMatchObject({ code: 'VISIT_REVISION_CHANGED' });
    const rows = await vault.getPatientVisits(older.patientId);
    expect(rows).toHaveLength(2);
    expect(rows.find(row => row.visitId === target.visitId)).toMatchObject({ snapshotId: older.snapshotId, rev: target.rev + 1 });
    const switched = { ...expectedVisit, revision: target.rev + 1, isCurrent: () => false };
    await expect(vault.updateSnapshotPayload(older.patientId, older.snapshotId, update, { expectedVisit: switched }))
      .rejects.toMatchObject({ code: 'VISIT_REVISION_CHANGED' });
  });
  it('preserves identity on restore and on an old writer in-place edit; explicit date correction keeps UUID', async () => {
    clock(); const { vault } = await device(), metadata = visit();
    const first = await save(vault, metadata); next('2026-02-01T10:00:00Z');
    await save(vault, visit('2026-02-01'), first.patientId);
    const restored = await vault.restoreSnapshotAsNew(first.patientId, first.snapshotId);
    const stored = (await vault.getPatient(first.patientId)).snapshots.find(row => row.snapshotId === restored.newSnapshotId);
    expect(stored.payload.visit).toMatchObject({ visitId: metadata.visitId, clinicalDateISO: '2026-01-01' });
    const oldWriter = copy(stored.payload); delete oldWriter.visit; oldWriter.user.height = 135;
    await vault.updateSnapshotPayload(first.patientId, restored.newSnapshotId, oldWriter, { preserveSavedAt: true });
    const edited = (await vault.getPatient(first.patientId)).snapshots.find(row => row.snapshotId === restored.newSnapshotId);
    expect(edited.payload.visit.visitId).toBe(metadata.visitId);
    edited.payload.visit.clinicalDateISO = '2025-12-31'; edited.payload.user.measuredAtISO = '2025-12-31';
    await vault.updateSnapshotPayload(first.patientId, restored.newSnapshotId, edited.payload, { preserveSavedAt: true });
    expect((await vault.getPatientVisits(first.patientId)).find(row => row.visitId === metadata.visitId).clinicalDateISO).toBe('2025-12-31');
    const wrong = copy(edited.payload); wrong.visit.visitId = globalThis.crypto.randomUUID();
    await expect(vault.updateSnapshotPayload(first.patientId, restored.newSnapshotId, wrong)).rejects.toMatchObject({ code: 'VISIT_IDENTITY_CONFLICT' });
  });
  it('infers missing-context dates conservatively instead of collapsing different clinical days', async () => {
    clock(); const { vault } = await device();
    const first = await save(vault, undefined); const second = await save(vault, undefined, first.patientId, 131);
    expect(vault.getCommittedSavePayload(first).visit.visitId).toBe(vault.getCommittedSavePayload(second).visit.visitId);
    const another = payload(); another.user.measuredAtISO = '2026-01-02';
    await vault.savePatient(another, { patientId: first.patientId, dedup: false });
    expect(await vault.getPatientVisits(first.patientId)).toHaveLength(2);
  });
  it('keeps all 45 canonical visits beyond cap and monthly retention while thinning duplicate revisions', async () => {
    clock(); const { vault } = await device(); let patientId; const expected = [];
    for (let index = 0; index < 45; index += 1) {
      const day = new Date(Date.UTC(2026, 0, index + 1)).toISOString().slice(0, 10); next(day + 'T10:00:00Z');
      const metadata = visit(day), result = await save(vault, metadata, patientId); patientId = result.patientId;
      next(day + 'T11:00:00Z'); expected.push((await save(vault, metadata, patientId, 131)).snapshotId);
    }
    next('2026-11-14T12:00:00Z'); const result = await vault.pruneSnapshotsForPatient(patientId);
    expect(result.prunedCount).toBe(45); const patient = await vault.getPatient(patientId);
    expect(patient.snapshots).toHaveLength(45); expect(new Set(patient.snapshots.map(row => row.snapshotId))).toEqual(new Set(expected));
    expect(await vault.getPatientVisits(patientId)).toHaveLength(45);
  });
  it('recovers all historical measurements and their clinical dates from the published 276 writer after explicit review', async () => {
    clock();
    const old = await device({historical: true}), target = await device(), peer = await device();
    const first = await save(old.vault, undefined, undefined, 120);
    next('2026-01-01T11:00:00Z');
    const second = await save(old.vault, undefined, first.patientId, 121);
    next('2026-01-02T10:00:00Z');
    const later = payload(undefined, 123); later.user.measuredAtISO = '2026-01-02';
    const third = await old.vault.savePatient(later, { patientId: first.patientId, dedup: false });
    const oldState = await old.vault.exportSyncPayload();
    expect(oldState.patients[0].snapshots.every(row => row.payload.visit == null)).toBe(true);
    await expect(target.vault.mergeSyncPayload(oldState)).rejects.toMatchObject({code: 'PATIENT_RECORD_UPDATE_REQUIRED'});
    expect(await target.vault.getPatient(first.patientId)).toBeFalsy();

    const file = await old.vault.exportVaultBackup();
    expect(file.format).toBe('vilda-vault/v1');
    const confirm = vi.fn(review => review.integrity === 'legacy' && review.kind === 'vault-backup');
    await target.vault.mergeVaultBackup(file, PASSWORD, {confirmBackupReview: confirm});
    expect(confirm).toHaveBeenCalledOnce();
    await peer.vault.mergeSyncPayload(await target.vault.exportSyncPayload());
    const expected = [[first.snapshotId,120],[second.snapshotId,121],[third.snapshotId,123]].sort();
    for (const {vault} of [target, peer]) {
      const card = await vault.getPatient(first.patientId);
      expect(card.snapshots.map(row => [row.snapshotId,row.payload.user.height]).sort()).toEqual(expected);
      const visits = await vault.getPatientVisits(first.patientId);
      expect(visits.map(row => [row.clinicalDateISO,row.revisionCount])).toEqual([['2026-01-02',1],['2026-01-01',2]]);
      expect(visits.every(row => row.origin === 'legacy-inferred')).toBe(true);
    }
    expect((await peer.vault.getPatientVisits(first.patientId)).map(row => row.visitId))
      .toEqual((await target.vault.getPatientVisits(first.patientId)).map(row => row.visitId));
  });
  it('legacy IDs are deterministic across reads, retention, export, sync and patient merge', async () => {
    clock(); const a = await device(), b = await device();
    const first = await save(a.vault, visit()); next('2026-01-01T11:00:00Z'); await save(a.vault, visit(), first.patientId);
    await stripMetadata(a.vault, a.adapter, first.patientId);
    const legacy = await a.vault.getPatientVisits(first.patientId);
    expect(legacy).toHaveLength(1); expect(legacy[0]).toMatchObject({ origin: 'legacy-inferred', dateSource: 'measuredAt' });
    expect((await a.vault.getPatientVisits(first.patientId))[0].visitId).toBe(legacy[0].visitId);
    await b.vault.mergeSyncPayload(await a.vault.exportSyncPayload());
    expect((await b.vault.getPatientVisits(first.patientId))[0].visitId).toBe(legacy[0].visitId);
    next('2026-11-14T10:00:00Z'); await a.vault.pruneSnapshotsForPatient(first.patientId);
    expect((await a.vault.getPatientVisits(first.patientId))[0].visitId).toBe(legacy[0].visitId);
    const targetPayload = payload(visit('2026-11-14')); targetPayload.name = 'Drugi Fikcyjny'; targetPayload.user.firstName = 'Drugi'; targetPayload.user.lastName = 'Fikcyjny';
    const target = await a.vault.savePatient(targetPayload, { dedup: false });
    await a.vault.mergePatients(first.patientId, target.patientId);
    const moved = (await a.vault.getPatientVisits(target.patientId)).find(row => row.visitId === legacy[0].visitId);
    expect(moved).toBeDefined(); expect(moved.patientId).toBe(target.patientId); expect(moved.payload.visit.patientId).toBe(target.patientId);
  });
  it('Warsaw inference is stable at midnight and does not write on read', async () => {
    clock('2026-01-01T23:30:00Z'); const { vault, adapter } = await device();
    const data = payload(); delete data.user.measuredAtISO; const first = await vault.savePatient(data, { dedup: false });
    await stripMetadata(vault, adapter, first.patientId); let writes = 0;
    const put = adapter.putSnapshotForUser.bind(adapter); adapter.putSnapshotForUser = (...args) => { writes += 1; return put(...args); };
    const groups = await vault.getPatientVisits(first.patientId);
    expect(groups[0]).toMatchObject({ clinicalDateISO: '2026-01-02', dateSource: 'savedAt' }); expect(writes).toBe(0);
  });
  it('an authenticated projection with older visit fields cannot erase known identity; conflicting identity fails visibly', async () => {
    clock(); const { vault } = await device(), metadata = visit(); const first = await save(vault, metadata);
    const oldWriter = copy(await vault.exportSyncPayload()), snapshot = oldWriter.patients[0].snapshots[0];
    delete snapshot.payload.visit; snapshot.payload.user.height = 139; snapshot.updatedAtISO = '2026-01-02T12:00:00Z'; snapshot.rev += 1;
    await mergeAuthored(vault, oldWriter);
    const current = (await vault.getPatientVisits(first.patientId))[0]; expect(current.visitId).toBe(metadata.visitId); expect(current.payload.user.height).toBe(139);
    const conflict = copy(await vault.exportSyncPayload()); conflict.patients[0].snapshots[0].payload.visit.visitId = globalThis.crypto.randomUUID();
    conflict.patients[0].snapshots[0].rev += 1; conflict.patients[0].snapshots[0].updatedAtISO = '2026-01-03T12:00:00Z';
    await expect(mergeAuthored(vault, conflict)).rejects.toMatchObject({ code: 'VISIT_IDENTITY_CONFLICT' });
  });
  it('legacy retention tombstones cannot delete incoming or local canonical visits, while intentional trash still wins', async () => {
    clock(); const a = await device(), b = await device();
    const first = await save(a.vault, visit()); next('2026-01-02T10:00:00Z'); await save(a.vault, visit('2026-01-02'), first.patientId);
    const incoming = copy(await a.vault.exportSyncPayload());
    incoming.snapshotTombstones = [{ patientId: first.patientId, snapshotId: first.snapshotId, deletedAtISO: '2026-01-10T10:00:00Z', savedAtISO: first.savedAtISO, updatedAtISO: first.savedAtISO, rev: 0, powod: 'retencja' }];
    await mergeAuthored(b.vault, incoming); expect(await b.vault.getPatientVisits(first.patientId)).toHaveLength(2);
    await mergeAuthored(a.vault, { patients: [], snapshotTombstones: incoming.snapshotTombstones });
    expect(await a.vault.getPatientVisits(first.patientId)).toHaveLength(2);
    next('2026-01-11T12:00:00Z'); await a.vault.moveSnapshotToTrash(first.patientId, first.snapshotId);
    await b.vault.mergeSyncPayload(await a.vault.exportSyncPayload());
    expect((await b.vault.getPatient(first.patientId)).snapshots.some(row => row.snapshotId === first.snapshotId)).toBe(false);
    expect((await b.vault.listTrashedSnapshots()).some(row => row.snapshotId === first.snapshotId)).toBe(true);
  });
  it('retention does not resurrect the former patient when the same visit has a newer head under the merged owner', async () => {
    clock(); const source = await device(), receiver = await device(), metadata = visit();
    const first = await save(source.vault, metadata, undefined, 120);
    next('2026-01-01T11:00:00Z'); const older = await save(source.vault, metadata, first.patientId, 125);
    next('2026-01-01T12:00:00Z'); const head = await save(source.vault, metadata, first.patientId, 130);
    const stalePatient = copy((await source.vault.exportSyncPayload()).patients.find(row => row.patientId === first.patientId));
    next('2026-01-02T10:00:00Z'); const targetData = payload(visit('2026-01-02'));
    targetData.name = 'Drugi Fikcyjny'; targetData.user.firstName = 'Drugi'; targetData.user.lastName = 'Fikcyjny';
    const target = await source.vault.savePatient(targetData, { dedup: false });
    next('2026-01-03T10:00:00Z'); await source.vault.mergePatients(first.patientId, target.patientId);
    next('2026-01-04T10:00:00Z'); await source.vault.pruneSnapshotsForPatient(target.patientId, { cap: 1, recentHours: 0, minCount: 0 });
    const exported = await source.vault.exportSyncPayload();
    expect(exported.snapshotTombstones.find(row => row.snapshotId === older.snapshotId).visitIdentity).toEqual({ version: 1, visitId: metadata.visitId });
    const meta = await source.adapter.getUserMeta(source.vault.getCurrentUser().userId);
    const marker = meta.snapshotTombstones.find(row => row.snapshotId === older.snapshotId);
    expect(marker.payloadCipher).toBeUndefined(); expect(marker.visitIdentity).toBeUndefined();
    expect(await readers.get(source.vault).openVisitIdentity(marker.patientId, marker.snapshotId, marker.visitCipher)).toEqual({ version: 1, visitId: metadata.visitId });
    await receiver.vault.mergeSyncPayload(exported);
    const canonicalBefore = (await receiver.vault.getPatientVisits(target.patientId)).find(row => row.visitId === metadata.visitId);
    expect(canonicalBefore.snapshotId).toBe(head.snapshotId);
    expect(canonicalBefore.payload.user.height).toBe(130);
    const oldRevision = stalePatient.snapshots.find(row => row.snapshotId === older.snapshotId);
    oldRevision.payload.user.height = 129; oldRevision.rev += 1; oldRevision.updatedAtISO = '2026-01-03T12:00:00.000Z';
    stalePatient.snapshots = [oldRevision]; stalePatient.snapshotCount = 1; stalePatient.lastSavedAtISO = oldRevision.updatedAtISO;
    // A delayed single-card event has no target snapshots; the retention entry
    // names that existing owner and supplies the only scoped lookup needed.
    await mergeAuthored(receiver.vault, { patients: [stalePatient] });
    expect(await receiver.vault.getPatient(first.patientId)).toBeNull();
    const canonicalAfter = (await receiver.vault.getPatientVisits(target.patientId)).find(row => row.visitId === metadata.visitId);
    expect(canonicalAfter).toEqual(canonicalBefore);
    for (let round = 0; round < 2; round += 1) {
      await source.vault.mergeSyncPayload(await receiver.vault.exportSyncPayload());
      await receiver.vault.mergeSyncPayload(await source.vault.exportSyncPayload());
    }
    expect(await receiver.vault.getPatient(first.patientId)).toBeNull();
    expect((await receiver.vault.getPatientVisits(target.patientId)).find(row => row.visitId === metadata.visitId)).toEqual(canonicalBefore);
  });
  it('binds an authenticated moved snapshot with older visit fields to its known deletion UUID before legacy inference', async () => {
    clock(); const a = await device(), b = await device(), metadata = visit();
    const first = await save(a.vault, metadata); next('2026-01-01T11:00:00Z');
    await save(a.vault, metadata, first.patientId, 132);
    const old = copy((await a.vault.exportSyncPayload()).patients[0].snapshots.find(row => row.snapshotId === first.snapshotId));
    delete old.payload.visit;
    next('2026-01-02T10:00:00Z'); await a.vault.moveSnapshotToTrash(first.patientId, first.snapshotId);
    const targetData = payload(visit('2026-01-02')); targetData.name = 'Drugi Fikcyjny';
    targetData.user.firstName = 'Drugi'; targetData.user.lastName = 'Fikcyjny';
    const target = await a.vault.savePatient(targetData, { dedup: false });
    const incoming = copy(await a.vault.exportSyncPayload());
    incoming.patients = incoming.patients.filter(row => row.patientId === target.patientId);
    old.rev += 1; incoming.patients[0].snapshots.push(old); incoming.patients[0].snapshotCount += 1;
    incoming.snapshotTombstones = [];
    await mergeAuthored(a.vault, incoming);
    const exported = await a.vault.exportSyncPayload();
    const tombstone = exported.snapshotTombstones.find(row => row.snapshotId === first.snapshotId);
    expect(tombstone.visitIdentity).toEqual({ version: 1, visitId: metadata.visitId });
    expect(tombstone.payload.visit).toEqual({ ...metadata, patientId: first.patientId });
    expect(tombstone.payload.user.height).toBe(130);
    await b.vault.mergeSyncPayload(exported);
    expect((await b.vault.exportSyncPayload()).snapshotTombstones.find(row => row.snapshotId === first.snapshotId).visitIdentity).toEqual(tombstone.visitIdentity);
    const conflict = copy(incoming); conflict.patients[0].snapshots.find(row => row.snapshotId === first.snapshotId).payload.visit = { ...visit(), patientId: target.patientId };
    const before = await a.vault.exportSyncPayload();
    await expect(mergeAuthored(a.vault, conflict)).rejects.toMatchObject({ code: 'VISIT_IDENTITY_CONFLICT' });
    expect(await a.vault.exportSyncPayload()).toEqual(before);
    const oldDeletion = copy(tombstone); delete oldDeletion.payload.visit;
    oldDeletion.payload.user.height = 131; oldDeletion.rev += 1;
    oldDeletion.updatedAtISO = '2026-01-01T12:00:00.000Z';
    await mergeAuthored(a.vault, { patients: [], snapshotTombstones: [oldDeletion] });
    const updatedDeletion = (await a.vault.exportSyncPayload()).snapshotTombstones.find(row => row.snapshotId === first.snapshotId);
    expect(updatedDeletion.payload.visit).toEqual({ ...metadata, patientId: first.patientId });
    expect(updatedDeletion.payload.user.height).toBe(131);
  });
  it('pinning an older revision never changes the canonical clinical payload', async () => {
    clock(); const { vault } = await device(), metadata = visit();
    const first = await save(vault, metadata, undefined, 120); next('2026-01-01T11:00:00Z');
    const latest = await save(vault, metadata, first.patientId, 125); next('2026-02-01T12:00:00Z');
    await vault.setSnapshotPinned(first.patientId, first.snapshotId, true);
    const group = (await vault.getPatientVisits(first.patientId))[0];
    expect(group.snapshotId).toBe(latest.snapshotId); expect(group.payload.user.height).toBe(125);
    await vault.pruneSnapshotsForPatient(first.patientId, { cap: 1 });
    const after = await vault.getPatient(first.patientId);
    expect(after.snapshots.map(row => row.snapshotId)).toEqual(expect.arrayContaining([first.snapshotId, latest.snapshotId]));
    expect((await vault.getPatientVisits(first.patientId))[0].payload.user.height).toBe(125);
  });
  it('rejects future or corrupt visit metadata instead of silently reassigning identity', async () => {
    clock(); const { vault, adapter } = await device(), metadata = visit(); const first = await save(vault, metadata);
    const future = payload({ ...metadata, patientId: first.patientId, version: 2 });
    await expect(vault.updateSnapshotPayload(first.patientId, first.snapshotId, future)).rejects.toMatchObject({ code: 'INVALID_VISIT_IDENTITY' });
    const row = (await adapter.listSnapshotsForUser(vault.getCurrentUser().userId, first.patientId))[0];
    await adapter.putSnapshotForUser(vault.getCurrentUser().userId, { ...row, payloadCipher: await readers.get(vault).sealSnapshot(row.patientId, row.snapshotId, future) });
    await expect(vault.getPatientVisits(first.patientId)).rejects.toMatchObject({ code: 'INVALID_VISIT_IDENTITY' });
    await expect(vault.exportSyncPayload()).rejects.toMatchObject({ code: 'INVALID_VISIT_IDENTITY' });
  });
  it('keeps the deployed W3 checksum compatible when legacy identity is added, without inventing a clinical edit', async () => {
    function checksum(value) {
      const raw = copy(value); delete raw._pinned; delete raw._pinnedState; delete raw._contentAtISO;
      const canonical = item => Array.isArray(item) ? '[' + item.map(canonical).join(',') + ']'
        : item && typeof item === 'object' ? '{' + Object.keys(item).sort().map(key => JSON.stringify(key) + ':' + canonical(item[key])).join(',') + '}' : JSON.stringify(item);
      const text = canonical(raw); let hash = 0x811c9dc5;
      for (let index = 0; index < text.length; index += 1) { hash ^= text.charCodeAt(index); hash = Math.imul(hash, 0x01000193) >>> 0; }
      return hash.toString(36) + '.' + text.length.toString(36);
    }
    clock(); const { vault, adapter } = await device(); const first = await save(vault, visit());
    const userId = vault.getCurrentUser().userId, row = (await adapter.listSnapshotsForUser(userId, first.patientId))[0];
    const legacy = await readers.get(vault).openSnapshot(row.patientId, row.snapshotId, row.payloadCipher);
    delete legacy.visit; legacy._pinnedState.h = checksum(legacy);
    await adapter.putSnapshotForUser(userId, { ...row, payloadCipher: await readers.get(vault).sealSnapshot(row.patientId, row.snapshotId, legacy) });
    const migrated = (await vault.getPatientVisits(first.patientId))[0].payload;
    expect(migrated._pinnedState.h).toBe(checksum(migrated));
    expect(migrated._contentAtISO).toBe(legacy._contentAtISO);
    expect(migrated._pinnedState.at).toBe(legacy._pinnedState.at);
    const changedByOldWriter = copy(legacy); changedByOldWriter.user.height = 141;
    await adapter.putSnapshotForUser(userId, { ...row, updatedAtISO: '2026-01-02T10:00:00Z', payloadCipher: await readers.get(vault).sealSnapshot(row.patientId, row.snapshotId, changedByOldWriter) });
    const changed = (await vault.getPatientVisits(first.patientId))[0].payload;
    expect(changed._pinnedState.h).not.toBe(checksum(changed));
    expect(changed.user.height).toBe(141);
  });
  it('rejects a delayed history read after the vault is locked', async () => {
    clock(); const { vault, adapter } = await device(); const first = await save(vault, visit());
    let release, signal; const gate = new Promise(resolve => { release = resolve; }); const started = new Promise(resolve => { signal = resolve; });
    const get = adapter.getPatientForUser.bind(adapter);
    adapter.getPatientForUser = async (...args) => { signal(); await gate; return get(...args); };
    const reading = vault.getPatientVisits(first.patientId); const rejected = expect(reading).rejects.toBeDefined();
    await started; vault.lock(); release(); await rejected;
  });
  it('retains only encrypted deletion identity after 30 days, preventing older revision resurrection in either merge order', async () => {
    clock(); const a = await device(), b = await device(), c = await device(), metadata = visit();
    const first = await save(a.vault, metadata); next('2026-01-01T11:00:00Z');
    const head = await save(a.vault, metadata, first.patientId, 134); next('2026-01-02T11:00:00Z');
    await save(a.vault, visit('2026-01-02'), first.patientId, 140);
    const oldCopy = copy(await a.vault.exportSyncPayload());
    await b.vault.mergeSyncPayload(oldCopy); await c.vault.mergeSyncPayload(oldCopy);
    next('2026-01-03T11:00:00Z'); await a.vault.moveSnapshotToTrash(first.patientId, head.snapshotId);
    next('2026-02-15T11:00:00Z');
    const deletion = copy(await a.vault.exportSyncPayload());
    const marker = deletion.snapshotTombstones.find(row => row.snapshotId === head.snapshotId);
    expect(marker.payload).toBeUndefined(); expect(marker.visitIdentity).toEqual({ version: 1, visitId: metadata.visitId });
    expect(await a.vault.listTrashedSnapshots()).toEqual([]);
    const userId = a.vault.getCurrentUser().userId, raw = await a.adapter.getUserMeta(userId);
    const encrypted = raw.snapshotTombstones.find(row => row.snapshotId === head.snapshotId);
    expect(encrypted.visitIdentity).toBeUndefined(); expect(encrypted.visitCipher).toBeDefined();
    expect(await readers.get(a.vault).openVisitIdentity(encrypted.patientId, encrypted.snapshotId, encrypted.visitCipher)).toEqual({ version: 1, visitId: metadata.visitId });
    const pruned = await a.vault.pruneSnapshotsForPatient(first.patientId);
    expect(pruned.prunedIds).toContain(first.snapshotId);
    const final = copy(await a.vault.exportSyncPayload());
    await b.vault.mergeSyncPayload(final); await b.vault.mergeSyncPayload(oldCopy);
    await c.vault.mergeSyncPayload(oldCopy); await c.vault.mergeSyncPayload(final);
    for (const vault of [a.vault, b.vault, c.vault]) {
      expect((await vault.getPatient(first.patientId)).snapshots.map(row => row.snapshotId)).not.toEqual(expect.arrayContaining([first.snapshotId, head.snapshotId]));
      expect((await vault.getPatientVisits(first.patientId)).some(row => row.visitId === metadata.visitId)).toBe(false);
    }
    const oldWriter = copy(final); oldWriter.snapshotTombstones.forEach(row => { delete row.visitIdentity; });
    await mergeAuthored(a.vault, oldWriter);
    expect((await a.vault.exportSyncPayload()).snapshotTombstones.find(row => row.snapshotId === head.snapshotId).visitIdentity).toEqual(marker.visitIdentity);
    const correction = copy(oldCopy); correction.patients[0].snapshots = correction.patients[0].snapshots.filter(row => row.snapshotId === head.snapshotId);
    const corrected = correction.patients[0].snapshots[0]; corrected.updatedAtISO = '2026-02-16T12:00:00Z'; corrected.rev += 1; corrected.payload.user.height = 136;
    next('2026-02-16T12:00:00Z'); await mergeAuthored(a.vault, correction);
    expect((await a.vault.getPatientVisits(first.patientId)).find(row => row.visitId === metadata.visitId).payload.user.height).toBe(136);
    next('2027-02-17T12:00:00Z');
    expect((await b.vault.exportSyncPayload()).snapshotTombstones.some(row => row.snapshotId === head.snapshotId)).toBe(false);
  });
  it('rejects deletion identity with clinical extras or unsupported schema', async () => {
    clock(); const { vault, adapter } = await device(), metadata = visit(); const first = await save(vault, metadata);
    next('2026-01-02T10:00:00Z'); await save(vault, visit('2026-01-02'), first.patientId);
    const marker = { patientId: first.patientId, snapshotId: first.snapshotId, savedAtISO: first.savedAtISO,
      updatedAtISO: first.savedAtISO, deletedAtISO: '2026-01-03T10:00:00Z', rev: 0,
      visitIdentity: { version: 1, visitId: metadata.visitId, name: 'must not persist', measurements: [123] } };
    await expect(mergeAuthored(vault, { patients: [], snapshotTombstones: [marker] })).rejects.toMatchObject({ code: 'INVALID_VISIT_IDENTITY' });
    marker.visitIdentity = { version: 1, visitId: metadata.visitId };
    await mergeAuthored(vault, { patients: [], snapshotTombstones: [marker] });
    const stored = (await adapter.getUserMeta(vault.getCurrentUser().userId)).snapshotTombstones.find(row => row.snapshotId === first.snapshotId);
    expect(await readers.get(vault).openVisitIdentity(stored.patientId, stored.snapshotId, stored.visitCipher)).toEqual({ version: 1, visitId: metadata.visitId });
    marker.visitIdentity = { version: 2, visitId: metadata.visitId };
    await expect(mergeAuthored(vault, { patients: [], snapshotTombstones: [marker] })).rejects.toMatchObject({ code: 'INVALID_VISIT_IDENTITY' });
  });
  it('keeps a known explicit UUID when an authenticated deletion uses older fields without visit metadata', async () => {
    clock(); const { vault } = await device(), metadata = visit(); const first = await save(vault, metadata);
    next('2026-01-02T10:00:00Z'); await save(vault, visit('2026-01-02'), first.patientId);
    const old = copy((await vault.exportSyncPayload()).patients[0].snapshots.find(row => row.snapshotId === first.snapshotId));
    delete old.payload.visit; old.payload.user.height = 137;
    const deletion = { patientId: first.patientId, snapshotId: first.snapshotId, savedAtISO: first.savedAtISO,
      updatedAtISO: '2026-01-03T09:00:00Z', deletedAtISO: '2026-01-03T10:00:00Z', rev: 1, payload: old.payload };
    next('2026-01-04T12:00:00Z'); await mergeAuthored(vault, { patients: [], snapshotTombstones: [deletion] });
    const trashed = (await vault.listTrashedSnapshots()).find(row => row.snapshotId === first.snapshotId);
    expect(trashed.payload.visit.visitId).toBe(metadata.visitId); expect(trashed.payload.user.height).toBe(137);
    next('2026-02-15T12:00:00Z');
    const marker = (await vault.exportSyncPayload()).snapshotTombstones.find(row => row.snapshotId === first.snapshotId);
    expect(marker.payload).toBeUndefined(); expect(marker.visitIdentity).toEqual({ version: 1, visitId: metadata.visitId });
  });
  it.each(['body', 'live', 'future-body'])('rejects conflicting deletion identity (%s) before writes and preserves the full account export', async kind => {
    clock(); const { vault, adapter } = await device(), metadata = visit(); const first = await save(vault, metadata);
    next('2026-01-02T10:00:00Z'); await save(vault, visit('2026-01-02'), first.patientId);
    const before = copy(await vault.exportSyncPayload());
    const original = before.patients[0].snapshots.find(row => row.snapshotId === first.snapshotId);
    const foreign = globalThis.crypto.randomUUID(), body = copy(original.payload);
    const markerId = kind === 'body' ? foreign : kind === 'live' ? foreign : metadata.visitId;
    if (kind === 'live') body.visit.visitId = foreign;
    if (kind === 'future-body') body.visit.version = 2;
    const tombstone = { patientId: first.patientId, snapshotId: first.snapshotId, savedAtISO: first.savedAtISO,
      updatedAtISO: first.savedAtISO, deletedAtISO: '2026-01-03T10:00:00Z', rev: 0,
      visitIdentity: { version: 1, visitId: markerId }, payload: body };
    let writes = 0;
    for (const name of ['putSnapshotForUser', 'removeSnapshotForUser', 'putPatientForUser', 'removePatientForUser', 'putUserMeta']) {
      const method = adapter[name].bind(adapter); adapter[name] = (...args) => { writes += 1; return method(...args); };
    }
    await expect(mergeAuthored(vault, { patients: [], snapshotTombstones: [tombstone] })).rejects.toMatchObject({
      code: kind === 'future-body' ? 'INVALID_VISIT_IDENTITY' : 'VISIT_IDENTITY_CONFLICT',
    });
    expect(writes).toBe(0); expect(await vault.exportSyncPayload()).toEqual(before);
    expect((await vault.getPatientVisits(first.patientId)).find(row => row.visitId === metadata.visitId)).toBeDefined();
  });
  it('patient envelope and whole-account backup roundtrip encrypted visit UUIDs', async () => {
    clock(); const a = await device(), b = await device(), c = await device(); const metadata = visit();
    const first = await save(a.vault, metadata); const envelope = await a.vault.exportPatientEnvelope(first.patientId);
    await b.vault.importPatientFromEnvelope(envelope, PASSWORD);
    expect((await b.vault.getPatientVisits(first.patientId))[0].visitId).toBe(metadata.visitId);
    const backup = await a.vault.exportVaultBackup(); await c.vault.mergeVaultBackup(backup, PASSWORD);
    expect((await c.vault.getPatientVisits(first.patientId))[0].visitId).toBe(metadata.visitId);
  });
  it('retains independently stored patient documents and their exact visit links through trash and restore', async () => {
    clock();
    const { vault, win } = await device();
    const target = visit(), sameDay = visit(target.clinicalDateISO);
    const { patientId } = await save(vault, target);
    await save(vault, sameDay, patientId);
    const linkTo = ({ visitId, clinicalDateISO }) => ({ version: 1, visitId, clinicalDateISO });
    const reminder = await vault.savePatientNote({
      patientId, title: 'Fikcyjna kontrola', category: 'followup', dueDateISO: '2026-01-15', visitContext: linkTo(target),
    });
    const lab = await vault.savePatientNote({
      patientId, title: 'Fikcyjny ACR', category: 'wynik-klirens', clinicalDateISO: '2025-12-30',
      labResult: { test: 'ACR', value: '18', valueNum: 18, unit: 'mg/g' }, visitContext: linkTo(target),
    });
    const general = await vault.savePatientNote({ patientId, title: 'Fikcyjna notatka ogólna' });
    const other = await vault.savePatientNote({ patientId, title: 'Druga wizyta tego dnia', visitContext: linkTo(sameDay) });
    const binding = { visitContext: linkTo(target), isCurrent: () => true, ensureRecorded: async () => true };
    win.VildaHomeEncounter = { captureBinding: id => id === patientId ? binding : null };
    const treatment = win.VildaPatientTreatmentStore.createScope({ vault, patientId, isCurrent: () => true });
    const diagnosis = await treatment.createDiagnosis({
      name: 'Fikcyjne rozpoznanie', code: 'I10', status: 'active', dateISO: target.clinicalDateISO,
    }, binding);
    const plan = await vault.mutateCarePlan({
      patientId, action: 'create', operationId: 'fixture-trash-plan', title: 'Fikcyjny plan',
    }, binding);
    expect(plan.saved).toBe(true);
    const readDocuments = () => Promise.all([reminder, lab, general, other, diagnosis].map(({ id }) => vault.getPatientNote(id)));
    const original = await readDocuments();
    expect(original[1]).toMatchObject({ visitContext: linkTo(target), clinicalDateISO: '2025-12-30' });
    expect(original[3].visitContext).toEqual(linkTo(sameDay));
    expect(original[4]).toMatchObject({ treatmentContext: { code: 'I10' }, visitContext: linkTo(target) });
    const care = await vault.getCarePlan(plan.planId);
    expect(care.visitContext).toEqual(linkTo(target));
    const row = (await vault.getPatientVisits(patientId)).find(item => item.visitId === target.visitId);
    win.__VILDA_HOME_GABINET_PREVIEW__ = true;
    const { trashId } = await vault.moveVisitToTrash(patientId, target.visitId, {
      snapshotId: row.snapshotId, revision: row.rev, isCurrent: () => true,
    });
    expect((await vault.getPatientVisits(patientId)).map(item => item.visitId)).toEqual([sameDay.visitId]);
    expect(await readDocuments()).toEqual(original);
    expect(await vault.getCarePlan(plan.planId)).toEqual(care);

    next('2026-01-02T12:00:00Z');
    await vault.savePatientNote({ id: reminder.id, patientId, body: 'Kontrola telefonicznie potwierdzona.' });
    const updated = await readDocuments();
    expect(updated[0]).toMatchObject({ visitContext: linkTo(target), body: 'Kontrola telefonicznie potwierdzona.' });
    await vault.restoreTrashedVisit(patientId, target.visitId, { trashId, isCurrent: () => true });
    expect((await vault.getPatientVisits(patientId)).map(item => item.visitId).sort())
      .toEqual([target.visitId, sameDay.visitId].sort());
    expect(await readDocuments()).toEqual(updated);
    expect(await vault.getCarePlan(plan.planId)).toEqual(care);
  });
  it('keeps the external directory, birth year and contact after syncing a chart with every visit in trash', async () => {
    clock();
    const sender = await device(), recipient = await device();
    sender.win.__VILDA_HOME_GABINET_PREVIEW__ = true;
    const contact = 'test@example.invalid';
    const { patientId } = await sender.vault.saveExternalPatient({
      firstName: 'Jan', lastName: 'Fikcyjny', sex: 'M', birthYear: 1978, contact,
    });
    const [row] = await sender.vault.getPatientVisits(patientId);
    await sender.vault.moveVisitToTrash(patientId, row.visitId, {
      snapshotId: row.snapshotId, revision: row.rev, isCurrent: () => true,
    });
    await recipient.vault.mergeSyncPayload(copy(await sender.vault.exportSyncPayload()));
    for (const { vault } of [sender, recipient]) {
      expect((await vault.getPatient(patientId)).header).toMatchObject({
        firstName: 'Jan', lastName: 'Fikcyjny', external: true, birthYear: 1978, contact,
      });
      expect(await vault.getPatientVisits(patientId)).toEqual([]);
      expect((await vault.listExternalPatients()).map(patient => patient.patientId)).toContain(patientId);
      expect((await vault.listPatients()).map(patient => patient.patientId)).not.toContain(patientId);
    }
  });
});
