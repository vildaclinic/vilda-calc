import { expect, it, vi } from 'vitest';
import { HASLO_A, naglowek, okno } from './sesja-zapisu-uprzaz.mjs';

it('przywraca jedną wizytę ze starego JSON dopiero po trwałym zapisie całej karty', async () => {
  const { win } = okno({ krypto: false });
  const vault = win.VildaVault, store = vault.createInMemoryAdapter();
  vault.setStorageAdapter(store);
  const { userId } = await vault.createUser(HASLO_A, { label: 'Fikcyjna kartoteka', iterations: 1000 });
  const payload = naglowek(17);
  const { patientId } = await vault.savePatient(payload, { dedup: false });
  await vault.removePatient(patientId);
  const tombstones = await store.listTombstonesForUser(userId);
  expect(tombstones.some(tomb => tomb.patientId === patientId)).toBe(true);

  const saved = vi.fn(), confirmLegacyTarget = vi.fn(() => true);
  vault.onPatientSaved(saved);
  const file = JSON.stringify({ ...payload, patientId });
  const interrupted = new AbortController();
  const subtle = win.crypto.subtle;
  const encrypt = subtle.encrypt.bind(subtle);
  let interruptedSnapshot;
  const hook = vi.spyOn(subtle, 'encrypt').mockImplementation(async (algorithm, key, bytes) => {
    const encrypted = await encrypt(algorithm, key, bytes);
    if (algorithm.name === 'AES-GCM' && algorithm.additionalData) {
      const binding = JSON.parse(new TextDecoder().decode(algorithm.additionalData));
      if (binding[0] === 'vilda-patient-record' && binding[3] === 'snapshot' && binding[4] === patientId) {
        interruptedSnapshot = binding[5];
        interrupted.abort();
      }
    }
    return encrypted;
  });
  try {
    await expect(vault.importLegacyJsonPatient(file, { confirmLegacyTarget, signal: interrupted.signal }))
      .rejects.toMatchObject({ name: 'AbortError' });
  } finally { hook.mockRestore(); }
  expect(interruptedSnapshot).toEqual(expect.any(String));
  expect(await store.getPatientForUser(userId,patientId)).toBeFalsy();
  expect(await store.listSnapshotsForUser(userId,patientId)).toEqual([]);
  expect(await store.listTombstonesForUser(userId)).toEqual(tombstones);
  expect(saved).not.toHaveBeenCalled();

  const result = await vault.importLegacyJsonPatient(file, { confirmLegacyTarget });
  expect(result).toMatchObject({ patientId, isNew: true, addedSnapshots: 1, totalSnapshots: 1 });
  expect(await store.listTombstonesForUser(userId)).toEqual([]);
  expect((await vault.getPatient(patientId)).snapshots).toMatchObject([{ snapshotId: result.snapshotId }]);
  expect(saved).toHaveBeenCalledOnce();
  expect(confirmLegacyTarget).toHaveBeenCalledTimes(2);
});

it('zachowuje wizytę dopisaną do tej samej karty podczas potwierdzania importu', async () => {
  const { win } = okno({ krypto: false });
  const vault = win.VildaVault;
  vault.setStorageAdapter(vault.createInMemoryAdapter());
  await vault.createUser(HASLO_A, { label:'Fikcyjna kartoteka', iterations:1000 });
  const payload = naglowek(18), first = await vault.savePatient(payload, { dedup:false });
  const patientId = first.patientId, saved = vi.fn();
  vault.onPatientSaved(saved);
  let concurrent;
  await expect(vault.importLegacyJsonPatient({ ...payload, patientId }, {
    async confirmLegacyTarget() {
      concurrent = await vault.savePatient(naglowek(18,{ masa:38 }), { patientId });
      return true;
    },
  })).rejects.toMatchObject({ code:'PATIENT_IMPORT_CHANGED' });
  expect(saved).toHaveBeenCalledOnce();
  expect(new Set((await vault.getPatient(patientId)).snapshots.map(row => row.snapshotId)))
    .toEqual(new Set([first.snapshotId, concurrent.snapshotId]));
});
