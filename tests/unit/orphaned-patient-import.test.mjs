import { expect, it, vi } from 'vitest';
import { HASLO_A, naglowek, okno } from './sesja-zapisu-uprzaz.mjs';

async function interruptedImport() {
  const { win } = okno({ krypto:false });
  const vault = win.VildaVault, store = vault.createInMemoryAdapter();
  vault.setStorageAdapter(store);
  const { userId } = await vault.createUser(HASLO_A,{ label:'Fikcyjna kartoteka',iterations:1000 });
  const { patientId, snapshotId } = await vault.savePatient(naglowek(21,{masa:37}),{dedup:false});
  const file = await vault.exportPatientEnvelope(patientId);
  const snapshot = await store.getSnapshotForUser(userId,snapshotId);
  await store.removePatientForUser(userId,patientId);
  // An older interrupted import left this ID with different encrypted content and no header.
  const stale = await vault.encryptPayloadForCurrentUser(naglowek(19,{masa:22}));
  const orphan = {...snapshot,payloadCipher:stale};
  await store.putSnapshotForUser(userId,orphan);
  return { vault,store,userId,patientId,snapshotId,file,orphan };
}

it('ponowienie importu przywraca pomiar i nagłówek z wybranego pliku zamiast osieroconej wersji', async () => {
  const { vault,patientId,snapshotId,file } = await interruptedImport();
  expect(await vault.importPatientFromEnvelope(file,HASLO_A)).toMatchObject({
    patientId,isNew:true,addedSnapshots:1,skippedSnapshots:0,totalSnapshots:1,
  });
  const card = await vault.getPatient(patientId);
  expect(card.header.name).toBe('Testowy Jan21');
  expect(card.snapshotCount).toBe(1);
  expect(card.snapshots).toMatchObject([{snapshotId,payload:{user:{weight:37}}}]);
});

it('zachowuje wszystkie lokalne wersje bez ujawniania karty, jeśli z pliku brakuje osieroconego zapisu', async () => {
  const { vault,store,userId,patientId,file,orphan } = await interruptedImport();
  const another = {...orphan,snapshotId:crypto.randomUUID()};
  await store.putSnapshotForUser(userId,another);
  const directoryChanged = vi.fn();
  vault.onPatientDirectoryChanged(directoryChanged);
  await expect(vault.importPatientFromEnvelope(file,HASLO_A))
    .rejects.toMatchObject({code:'PATIENT_IMPORT_ORPHAN_HISTORY'});
  expect(await store.getPatientForUser(userId,patientId)).toBeFalsy();
  expect(await store.getSnapshotForUser(userId,orphan.snapshotId)).toEqual(orphan);
  expect(await store.getSnapshotForUser(userId,another.snapshotId)).toEqual(another);
  expect(directoryChanged).not.toHaveBeenCalled();
});
