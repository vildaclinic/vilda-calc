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
  const started = deferred(), release = deferred(), original = d.win.VildaCrypto.decryptString;
  const decrypt = vi.spyOn(d.win.VildaCrypto, 'decryptString').mockImplementation(async (...args) => {
    if (args[1] === row.payloadCipher.iv && args[2] === row.payloadCipher.data) {
      started.resolve();
      await release.promise;
    }
    return original(...args);
  });
  const calls = () => decrypt.mock.calls.filter(args => args[1] === row.payloadCipher.iv && args[2] === row.payloadCipher.data);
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
  const d = await fixture(), gate = pauseSnapshot(d, d.first);
  const original = d.v.getPatient(d.a.patientId);
  await gate.started;
  try {
    // Change the underlying row without a local UI or Vault notification, as another tab can.
    await d.baza.putSnapshotForUser(d.A.userId, { ...d.first, payloadCipher: d.second.payloadCipher });
    const updated = await d.v.getPatient(d.a.patientId);
    expect(updated.patientId).toBe(d.a.patientId);
    expect(updated.snapshots[0].payload.user.weight).toBe(30);
    await d.baza.putSnapshotForUser(d.A.userId, { ...d.first,
      payloadCipher: { iv: d.first.payloadCipher.iv, data: d.second.payloadCipher.data } });
    expect((await d.v.getPatient(d.a.patientId)).snapshots[0].payload).toBeNull();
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
  const d = await fixture(), original = d.win.VildaCrypto.decryptString;
  let fail = true;
  vi.spyOn(d.win.VildaCrypto, 'decryptString').mockImplementation(async (...args) => {
    if (fail && args[1] === d.first.payloadCipher.iv) { fail = false; throw Error('Błąd fikcyjnego odczytu'); }
    return original(...args);
  });
  expect((await d.v.getPatient(d.a.patientId)).snapshots[0].payload).toBeNull();
  expect((await d.v.getPatient(d.a.patientId)).snapshots[0].payload.user.weight).toBe(27);
});
