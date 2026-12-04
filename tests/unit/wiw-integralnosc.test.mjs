import { expect,it,vi } from 'vitest';
import { okno } from './sesja-zapisu-uprzaz.mjs';

const password='Fikcyjne#Hasło2026!';
async function device(label){
  const {win}=okno({krypto:false});
  const vault=win.VildaVault, storage=vault.createInMemoryAdapter();
  vault.setStorageAdapter(storage);
  const account=await vault.createUser(password,{label,iterations:100000,deferServerContact:true});
  return {vault,storage,account,c:win.VildaCrypto};
}
async function source(){
  const s=await device('Fikcyjne źródło'), visit=await s.vault.savePatient({
    name:'Fikcyjna Karta',user:{firstName:'Karta',lastName:'Fikcyjna',sex:'F',age:12,weight:41}});
  await s.vault.savePatientNote({patientId:visit.patientId,title:'Fikcyjna notatka',body:'Wizyta testowa.'});
  return {...s,visit,accountFile:await s.vault.exportVaultBackup(),cardFile:await s.vault.exportPatientEnvelope(visit.patientId)};
}
async function previous(s,file) {
  const c=s.c, key=await c.unwrapMasterFromEnvelope(file,password);
  const plain=await c.readEnvelopeContents(file,key);
  return c.buildEnvelope({...file,salt:file.kdf.salt,iterations:file.kdf.iterations,
    header:await c.encryptJson(key,plain.header),payload:await c.encryptJson(key,plain.payload)});
}
function changed(data){return (data[0]==='A'?'B':'A')+data.slice(1);}
it('potwierdza jednoznaczną datę, rodzaj i pełną treść obu zwykłych eksportów, niezależnie od kolejności pól JSON',async()=>{
  const s=await source(), other=await device('Fikcyjny cel'), full=s.accountFile, card=s.cardFile;
  expect(full.format).toBe('vilda-vault/v2');expect(card.format).toBe(full.format);
  expect(full.exportId).not.toBe(card.exportId);
  const reversed=Object.fromEntries(Object.entries(full.metadata).reverse());
  const preview=await other.vault.previewVaultBackupMerge({...full,metadata:reversed},password);
  expect(preview.backupReview).toMatchObject({kind:'vault-backup',integrity:'verified',exportId:full.exportId,
    exportedAtISO:full.metadata.exportedAtISO,label:'Fikcyjne źródło',patientCount:1,snapshotCount:1});
  const cardPreview=await other.vault.previewPatientEnvelope(card,password);
  expect(cardPreview.backupReview).toMatchObject({integrity:'verified',exportId:card.exportId,exportedAtISO:card.metadata.exportedAtISO});
  await other.vault.importPatientFromEnvelope(card,password);
  expect((await other.vault.getPatient(s.visit.patientId)).snapshots).toHaveLength(1);
  const cancelled=vi.fn(()=>false);
  await expect(other.vault.restoreVaultBackup(full,password,{confirmBackupReview:cancelled})).rejects.toMatchObject({name:'AbortError'});
  expect(cancelled).toHaveBeenCalledWith(preview.backupReview);
  expect(await other.storage.listRegistry()).toHaveLength(1);
  expect(other.vault.getCurrentUser().userId).toBe(other.account.userId);
  const recreated=await other.vault.restoreVaultBackup(full,password);
  expect(recreated.backupReview).toEqual(preview.backupReview);
  expect((await other.vault.listPatientNotesForPatient(s.visit.patientId))[0].body).toBe('Wizyta testowa.');
});
it('odczytuje kopię konta hasłem oraz kluczem odzyskiwania po legalnej zmianie hasła z inną liczbą iteracji',async()=>{
  const s=await source(), newPassword='Fikcyjna#Zmiana2026!';
  const paired=await device('Fikcyjne drugie urządzenie');
  paired.vault.lock();
  const local=await paired.vault.importSyncCode(await s.vault.exportSyncCode(password),password,{label:'Fikcyjny profil sparowany'});
  await s.vault.changePassword(password,newPassword);
  await paired.vault.mergeSyncPayload(await s.vault.exportSyncPayload());
  const file=await paired.vault.exportVaultBackup(), receiver=await device('Fikcyjny cel odzyskania');
  expect(file.kdf.iterations).toBe(100000);
  expect(file.recoveryIterations).toBeGreaterThan(file.kdf.iterations);
  await expect(receiver.vault.restoreVaultBackup(file,password)).rejects.toMatchObject({code:'BAD_PASSWORD'});
  expect((await receiver.vault.restoreVaultBackup(file,local.recoveryKey,{useRecoveryKey:true})).patientCount).toBe(1);
  const id=receiver.vault.getCurrentUser().userId;
  receiver.vault.lock();await receiver.vault.unlockUser(id,newPassword);
  expect((await receiver.vault.getPatient(s.visit.patientId)).snapshots[0].payload.user.weight).toBe(41);
});
it('wykrywa uszkodzenia elementów i opisu pliku przed podglądem, zgodą i zmianą kartoteki w każdym trybie',async()=>{
  const s=await source(), other=await device('Fikcyjny cel'), confirm=vi.fn(()=>true);
  const original=other.vault.getCurrentUser().userId;
  for(const sample of [s.accountFile,s.cardFile]){
    for(const alter of [
      file=>{file.metadata.exportedAtISO='2001-01-01T00:00:00.000Z';},
      file=>{file.header.data=changed(file.header.data);},
      file=>{file.payload.data=changed(file.payload.data);},
      file=>{delete file.exportId;},
    ]){
      const file=structuredClone(sample);alter(file);
      if(file.kind==='patient'){
        await expect(other.vault.previewPatientEnvelope(file,password)).rejects.toMatchObject({code:'BACKUP_INTEGRITY'});
        await expect(other.vault.importPatientFromEnvelope(file,password,{confirmBackupReview:confirm})).rejects.toMatchObject({code:'BACKUP_INTEGRITY'});
      }else{
        await expect(other.vault.previewVaultBackupMerge(file,password)).rejects.toMatchObject({code:'BACKUP_INTEGRITY'});
        await expect(other.vault.mergeVaultBackup(file,password,{confirmBackupReview:confirm})).rejects.toMatchObject({code:'BACKUP_INTEGRITY'});
        await expect(other.vault.restoreVaultBackup(file,password,{confirmBackupReview:confirm})).rejects.toMatchObject({code:'BACKUP_INTEGRITY'});
      }
    }
  }
  expect(confirm).not.toHaveBeenCalled();expect(await other.vault.listPatients()).toEqual([]);
  expect(other.vault.getCurrentUser().userId).toBe(original);
  expect(await other.storage.listRegistry()).toHaveLength(1);
});
it('weryfikuje także drugie nieużyte opakowanie klucza i nie przyjmuje nowego szyfrogramu jako dziedziczonego',async()=>{
  const s=await source(), other=await device('Fikcyjny cel'), file=s.accountFile, confirm=vi.fn(()=>true);
  const wrapped=structuredClone(file);
  wrapped.wrappedMasterByRecovery.data=changed(wrapped.wrappedMasterByRecovery.data);
  await expect(other.vault.restoreVaultBackup(wrapped,password)).rejects.toMatchObject({code:'BACKUP_INTEGRITY'});
  const withoutPassword=structuredClone(file);
  withoutPassword.wrappedMasterKey.data=changed(withoutPassword.wrappedMasterKey.data);
  await expect(other.vault.restoreVaultBackup(withoutPassword,s.account.recoveryKey,{useRecoveryKey:true})).rejects.toMatchObject({code:'BACKUP_INTEGRITY'});
  const unrecognized={...file,format:'vilda-vault/v1'};
  delete unrecognized.exportId;delete unrecognized.recoveryIterations;
  await expect(other.vault.restoreVaultBackup(unrecognized,password,{confirmBackupReview:confirm})).rejects.toThrow();
  expect(confirm).not.toHaveBeenCalled();
  expect(await other.storage.listRegistry()).toHaveLength(1);
});
it('zachowuje prawidłowe starsze kopie, wymaga potwierdzenia po odczycie, pozwala anulować i przyjąć ponownie',async()=>{
  const s=await source(), other=await device('Fikcyjny cel'), full=await previous(s,s.accountFile), card=await previous(s,s.cardFile);
  full.metadata.exportedAtISO='2000-01-01T00:00:00.000Z';
  const review=(await other.vault.previewVaultBackupMerge(full,password)).backupReview;
  expect(review).toMatchObject({integrity:'legacy',exportedAtISO:null,declaredExportedAtISO:s.accountFile.metadata.exportedAtISO,label:'Fikcyjne źródło',patientCount:1});
  expect((await other.vault.previewPatientEnvelope(card,password)).backupReview).toMatchObject({integrity:'legacy',exportedAtISO:null});
  const rejected=vi.fn(()=>false);
  for(const action of [
    options=>other.vault.importPatientFromEnvelope(card,password,options),
    options=>other.vault.mergeVaultBackup(full,password,options),
    options=>other.vault.restoreVaultBackup(full,password,options),
  ]){
    await expect(action({})).rejects.toMatchObject({code:'LEGACY_BACKUP_CONFIRMATION'});
    await expect(action({confirmBackupReview:rejected})).rejects.toMatchObject({name:'AbortError'});
  }
  expect(rejected).toHaveBeenCalledTimes(3);
  expect(await other.storage.listRegistry()).toHaveLength(1);expect(await other.vault.listPatients()).toEqual([]);
  const confirm=vi.fn(()=>true);
  const restored=await other.vault.restoreVaultBackup(full,password,{confirmBackupReview:confirm});
  expect(confirm).toHaveBeenCalledWith(review);expect(restored.patientCount).toBe(1);
  expect((await other.vault.exportVaultBackup()).format).toBe('vilda-vault/v2');
  expect((await other.vault.exportPatientEnvelope(s.visit.patientId)).format).toBe('vilda-vault/v2');
});
it('wstrzymuje tworzenie nowej kopii karty i konta, gdy nie można odczytać całej kolekcji notatek',async()=>{
  const s=await source(),read=vi.spyOn(s.storage,'listPatientNotesForUser').mockRejectedValue(new Error('Fikcyjna przerwa odczytu.'));
  try{
    await expect(s.vault.exportPatientEnvelope(s.visit.patientId)).rejects.toThrow('Fikcyjna przerwa odczytu.');
    await expect(s.vault.exportVaultBackup()).rejects.toThrow('Fikcyjna przerwa odczytu.');
  }finally{read.mockRestore();}
  expect((await s.vault.exportVaultBackup()).format).toBe('vilda-vault/v2');
});
