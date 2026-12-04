import { expect, it, vi } from 'vitest';
import { okno } from './sesja-zapisu-uprzaz.mjs';

const password = 'Fikcyjne#Hasło2026!';

async function device(label) {
  const { win } = okno({ krypto: false });
  const vault = win.VildaVault;
  const storage = vault.createInMemoryAdapter();
  vault.setStorageAdapter(storage);
  if (label) await vault.createUser(password, { label, iterations: 10000, deferServerContact: true });
  return { vault, storage, crypto: win.VildaCrypto, record: win.VildaPatientRecordCrypto };
}

async function fixture() {
  const source = await device('Fikcyjne archiwum');
  const visits = [];
  for (const [name, weight] of [['Jedna', 31], ['Druga', 42]]) {
    const user = { firstName: name, lastName: 'Fikcyjna', sex: 'F', age: 10, weight };
    visits.push(await source.vault.savePatient({ name, user }, { dedup: false }));
  }
  return { source, visits };
}

async function oldFile(source, file, prepare) {
  const codec = source.crypto;
  const key = await codec.unwrapMasterFromEnvelope(file, password);
  const { header, payload } = await codec.readEnvelopeContents(file, key);
  if (prepare) prepare(payload);
  return codec.buildEnvelope({
    ...file, salt: file.kdf.salt, iterations: file.kdf.iterations,
    header: await codec.encryptJson(key, header), payload: await codec.encryptJson(key, payload),
  });
}

async function checkedRows(device, visit, weight) {
  const { vault, record, storage } = device;
  const uid = vault.getCurrentUser().userId;
  const header = await storage.getPatientForUser(uid, visit.patientId);
  const row = await storage.getSnapshotForUser(uid, visit.snapshotId);
  expect(record.format(header.headerCipher)).toBe(1);
  expect(record.format(row.payloadCipher)).toBe(1);
  const opened = await vault.getPatient(visit.patientId);
  expect(opened.snapshots[0]).toMatchObject({
    snapshotId: visit.snapshotId, payload: { visit: { patientId: visit.patientId }, user: { weight } },
  });
  return row.payloadCipher;
}

it.each(['nowa', 'starsza'])('%s kopia karty i całego konta zachowuje powiązania przy przeniesieniu i po ponownej publikacji', async version => {
  const { source, visits } = await fixture();
  const target = await device('Fikcyjny niezależny profil');
  const original = await checkedRows(source, visits[0], 31);
  const confirm = vi.fn(() => true);
  const options = { confirmBackupReview: confirm };
  const file = async input => version === 'starsza' ? oldFile(source, await input) : await input;
  const card = await file(source.vault.exportPatientEnvelope(visits[0].patientId));
  const account = await file(source.vault.exportVaultBackup());

  await target.vault.importPatientFromEnvelope(card, password, options);
  expect(await checkedRows(target, visits[0], 31)).not.toEqual(original);
  await target.vault.mergeVaultBackup(account, password, options);
  await checkedRows(target, visits[1], 42);

  const fresh = await device();
  await fresh.vault.restoreVaultBackup(account, password, options);
  const id = fresh.vault.getCurrentUser().userId;
  fresh.vault.lock();
  await fresh.vault.unlockUser(id, password);
  await checkedRows(fresh, visits[0], 31);
  await checkedRows(fresh, visits[1], 42);
  expect((await fresh.vault.exportVaultBackup()).format).toBe('vilda-vault/v2');
  expect(confirm).toHaveBeenCalledTimes(3);
});

it('eksport przerywa operację, jeżeli adapter zwróci wizytę z innej kartoteki', async () => {
  const { source, visits } = await fixture();
  const { vault, storage } = source;
  const uid = vault.getCurrentUser().userId;
  const read = storage.listSnapshotsForUser.bind(storage);
  const other = await read(uid, visits[1].patientId);
  vi.spyOn(storage, 'listSnapshotsForUser').mockImplementation((user, id) =>
    id === visits[0].patientId ? Promise.resolve(other) : read(user, id));
  await expect(vault.exportPatientEnvelope(visits[0].patientId)).rejects.toMatchObject({ code: 'PATIENT_RECORD_INVALID' });
  await expect(vault.exportVaultBackup()).rejects.toMatchObject({ code: 'PATIENT_RECORD_INVALID' });
});

it('jawnie przywraca historyczny plik z prawidłową wizytą bez zapisanego właściciela, zachowując identyfikator samej wizyty', async () => {
  const { source, visits: [first] } = await fixture();
  const target = await device('Fikcyjny import ze starego urządzenia');
  const current = (await source.vault.getPatient(first.patientId)).snapshots[0].payload.visit;
  const previous = card => { for (const row of card.snapshots) delete row.payload.visit.patientId; };
  const card = await oldFile(source, await source.vault.exportPatientEnvelope(first.patientId), previous);
  const account = await oldFile(source, await source.vault.exportVaultBackup(), payload => payload.patients.forEach(previous));
  const options = { confirmBackupReview: () => true };
  await target.vault.importPatientFromEnvelope(card, password, options);
  const fresh = await device();
  await fresh.vault.restoreVaultBackup(account, password, options);
  const merged = await device('Fikcyjne scalenie');
  await merged.vault.mergeVaultBackup(account, password, options);
  for (const restored of [target, fresh, merged]) {
    await checkedRows(restored, first, 31);
    expect((await restored.vault.getPatient(first.patientId)).snapshots[0].payload.visit).toEqual(current);
  }
});

it('odrzuca niejednoznaczną historię pełnej kopii przed potwierdzeniem i zapisem konta', async () => {
  const { source } = await fixture();
  const target = await device('Fikcyjna kartoteka docelowa');
  const saved = await target.vault.savePatient({ name: 'Fikcyjna Kontrola', user: { firstName: 'Kontrola', age: 8 } });
  const retained = await target.vault.getPatient(saved.patientId);
  const registry = await target.storage.listRegistry();
  const file = await source.vault.exportVaultBackup();
  const previous = await oldFile(source, file, payload => {
    payload.patients[1].snapshots[0].snapshotId = payload.patients[0].snapshots[0].snapshotId;
  });
  const confirmBackupReview = vi.fn(() => true);
  await expect(target.vault.previewVaultBackupMerge(previous, password)).rejects.toMatchObject({ code: 'BACKUP_INTEGRITY' });
  await expect(target.vault.mergeVaultBackup(previous, password, { confirmBackupReview })).rejects.toMatchObject({ code: 'BACKUP_INTEGRITY' });
  await expect(target.vault.restoreVaultBackup(previous, password, { confirmBackupReview })).rejects.toMatchObject({ code: 'BACKUP_INTEGRITY' });
  expect(confirmBackupReview).not.toHaveBeenCalled();
  expect(await target.storage.listRegistry()).toEqual(registry);
  expect(await target.vault.getPatient(saved.patientId)).toEqual(retained);
});
