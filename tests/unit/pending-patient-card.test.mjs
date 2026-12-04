import { afterEach, expect, it, vi } from 'vitest';
import { sprzatnij, urzadzenie } from './sesja-zapisu-uprzaz.mjs';

afterEach(async () => { vi.restoreAllMocks(); await sprzatnij(); });

async function fixture() {
  const d = await urzadzenie();
  d.win.__VILDA_HOME_GABINET_PREVIEW__ = true;
  async function save(name, weight, patientId) {
    return d.v.savePatient({ name, user: { firstName: name, lastName: 'Fikcyjna', age: 8, weight } },
      { patientId, dedup: false });
  }
  const a = await save('Testowa Alfa', 27);
  const b = await save('Testowa Beta', 30);
  const [first] = await d.baza.listSnapshotsForUser(d.A.userId, a.patientId);
  const [second] = await d.baza.listSnapshotsForUser(d.A.userId, b.patientId);
  return { ...d, a, b, first, second };
}
function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}
function pauseSnapshot(d, row) {
  const started = deferred(), release = deferred(), original = d.win.crypto.subtle.decrypt.bind(d.win.crypto.subtle);
  const decrypt = vi.spyOn(d.win.crypto.subtle, 'decrypt').mockImplementation(async (...args) => {
    if (Buffer.from(args[0].iv).toString('base64') === row.payloadCipher.iv) {
      started.resolve();
      await release.promise;
    }
    return original(...args);
  });
  const calls = () => decrypt.mock.calls.filter(args => Buffer.from(args[0].iv).toString('base64') === row.payloadCipher.iv);
  return { started: started.promise, release: release.resolve, calls };
}

it('shares a pending snapshot decryption while every caller reads the card through its own adapter, then starts fresh', async () => {
  const d = await fixture(), gate = pauseSnapshot(d, d.first);
  const reads = vi.spyOn(d.magazyn.adapter, 'listSnapshotsForUser');
  const first = d.v.getPatient(d.a.patientId);
  await gate.started;
  const second = d.v.getPatient(d.a.patientId);
  try {
    await vi.waitFor(() => expect(reads).toHaveBeenCalledTimes(2));
    expect((await d.v.getPatient(d.b.patientId)).snapshots[0].payload.user.weight).toBe(30);
  } finally { gate.release(); }
  const [left, right] = await Promise.all([first, second]);
  expect(gate.calls()).toHaveLength(1);
  expect(right).toEqual(left);
  left.snapshots[0].payload.user.weight = 99;
  left.profile.data.user.firstName = 'Zmiana widoku';
  expect(right.snapshots[0].payload.user.weight).toBe(27);
  expect(right.profile.data.user.firstName).toBe('Testowa Alfa');
  expect((await d.v.getPatient(d.a.patientId)).snapshots[0].payload.user.weight).toBe(27);
  expect(gate.calls()).toHaveLength(2);
});

it('reads newer ciphertext with the same patient and snapshot IDs even when the previous decryption is pending', async () => {
  const d = await fixture();
  const first = (await d.v.getPatient(d.a.patientId)).snapshots[0].payload;
  const newer = { ...first, user: { ...first.user, weight: 30 } };
  await d.v.updateSnapshotPayload(d.a.patientId, d.first.snapshotId, newer, { preserveSavedAt: true });
  const updatedRow = (await d.baza.listSnapshotsForUser(d.A.userId, d.a.patientId))[0];
  await d.baza.putSnapshotForUser(d.A.userId, d.first);
  const gate = pauseSnapshot(d, d.first), original = d.v.getPatient(d.a.patientId);
  await gate.started;
  try {
    await d.baza.putSnapshotForUser(d.A.userId, updatedRow);
    const updated = await d.v.getPatient(d.a.patientId);
    expect(updated.patientId).toBe(d.a.patientId);
    expect(updated.snapshots[0].payload.user.weight).toBe(30);
  } finally { gate.release(); }
  expect((await original).snapshots[0].payload.user.weight).toBe(27);
});

it.each(['lock', 'account', 'authority'])('rejects a pending card when its %s changes', async change => {
  const d = await fixture(), gate = pauseSnapshot(d, d.first);
  const pending = d.v.getPatient(d.a.patientId);
  await gate.started;
  try {
    if (change === 'authority') await d.v.inspectPatientAuthority();
    else {
      d.v.lock('manual');
      if (change === 'account') {
        await d.v.unlockUser(d.B.userId, d.B.haslo);
        expect(await d.v.getPatient(d.a.patientId)).toBeNull();
      }
    }
  } finally { gate.release(); }
  await expect(pending).rejects.toMatchObject({ code: change === 'authority' ? 'PATIENT_AUTHORITY_UNAVAILABLE' : 'SESSION_CHANGED' });
});

it('retries a failed decryption on the next read', async () => {
  const d = await fixture(), original = d.win.crypto.subtle.decrypt.bind(d.win.crypto.subtle);
  let fail = true;
  vi.spyOn(d.win.crypto.subtle, 'decrypt').mockImplementation(async (...args) => {
    if (fail && Buffer.from(args[0].iv).toString('base64') === d.first.payloadCipher.iv) { fail = false; throw Error('Błąd fikcyjnego odczytu'); }
    return original(...args);
  });
  await expect(d.v.getPatient(d.a.patientId)).rejects.toMatchObject({code: 'PATIENT_RECORD_INVALID'});
  expect((await d.v.getPatient(d.a.patientId)).snapshots[0].payload.user.weight).toBe(27);
});
