import { expect,it,vi } from 'vitest';
import { okno } from './sesja-zapisu-uprzaz.mjs';

const password='Fikcyjny#Import2026!';
const form=()=>({name:'Fikcyjna karta',user:{firstName:'Karta',lastName:'Fikcyjna',sex:'F',age:12}});
async function device(label){
  const {win}=okno({krypto:false});
  const vault=win.VildaVault, storage=vault.createInMemoryAdapter();
  vault.setStorageAdapter(storage);
  await vault.createUser(password,{label,iterations:1000,deferServerContact:true});
  return {vault,storage,c:win.VildaCrypto};
}
async function sourceFile(){
  const original=await device('Fikcyjne źródło'), {c,vault}=original;
  const {patientId}=await vault.savePatient(form());
  const file=c.parseEnvelope(await vault.exportPatientEnvelope(patientId));
  const key=await c.unwrapMasterFromEnvelope(file,password);
  const {header,payload}=await c.readEnvelopeContents(file,key);
  const pack=async plain=>c.buildVerifiedEnvelope({...file,salt:file.kdf.salt,iterations:file.kdf.iterations,header,payload:plain},key);
  return {patientId,payload,pack,original};
}
it('stosuje ten sam budżet formularza do starszego obiektu i tekstu przed odczytem lub zapisem karty',async()=>{
  const {c,vault,storage}=await device('Fikcyjny cel'), limits=c.patientImportLimits;
  const makeRows=n=>Array.from({length:n},()=>({key:'snickers',qty:1}));
  const visit={...form(),foods:{meals:makeRows(64),snacks:makeRows(limits.foodRows-64)}};
  expect(await vault.importLegacyJsonPatient(visit)).toMatchObject({addedSnapshots:1});
  const read=vi.spyOn(storage,'getPatientForUser'),write=vi.spyOn(storage,'commitPatientImportForUser');
  for(const sample of [
    {...visit,foods:{...visit.foods,custom:[{id:'p',name:'Fikcyjny',grams:5,kcalPer100g:200}]}},
    {...visit,_vildaPersist:{globals:{foodRows:makeRows(limits.foodRows+1)}}},
    {...form(),foods:{meals:[{key:'a'.repeat(513),qty:1}]}},
    {...form(),growthBasic:{data:{measurements:Array(limits.measurements+1).fill({height:128})}}},
  ])for(const value of [sample,JSON.stringify(sample)]){
    await expect(vault.importLegacyJsonPatient(value)).rejects.toMatchObject({code:'IMPORT_LIMIT'});
  }
  expect(read).not.toHaveBeenCalled();expect(write).not.toHaveBeenCalled();
  expect(await vault.listPatients()).toHaveLength(1);
});
it('mierzy bajty UTF-8 całego formularza i zachowuje zgodność dla tekstu i obiektu',()=>{
  const {win}=okno({krypto:false});
  const c=win.VildaCrypto, row='Ł'.repeat(32000);
  const supported={...form(),observations:Array(16).fill(row)};
  const larger={...supported,observations:[...supported.observations,row]};
  expect(()=>c.checkPatientFormJson(JSON.stringify(supported))).not.toThrow();
  expect(()=>c.checkPatientFormData(supported)).not.toThrow();
  expect(JSON.stringify(larger).length).toBeLessThan(c.patientImportLimits.formBytes);
  for(const validate of [()=>c.checkPatientFormJson(JSON.stringify(larger)),()=>c.checkPatientFormData(larger)])
    expect(validate).toThrow(expect.objectContaining({code:'IMPORT_LIMIT'}));
});
it('sprawdza liczbę wizyt, notatek i koszt formularza przed odczytami klinicznymi także w podglądzie .wiw',async()=>{
  const {payload,pack}=await sourceFile(), {vault,storage,c}=await device('Fikcyjny cel');
  const limits=c.patientImportLimits, read=vi.spyOn(storage,'getPatientForUser'),write=vi.spyOn(storage,'commitPatientImportForUser');
  const forms=[{...payload,snapshots:Array(limits.visits+1).fill(payload.snapshots[0])},
    {...payload,patientNotes:Array(limits.notes+1).fill({id:'fikcyjna',body:'Próbna notatka.'})},
    {...payload,snapshots:[{...payload.snapshots[0],payload:{...form(),foods:{snacks:Array(limits.foodRows+1).fill({key:'próba',qty:1})}}}]}];
  for(const data of forms) {
    const file=await pack(data);
    for(const input of [file,JSON.stringify(file)])for(const action of ['previewPatientEnvelope','importPatientFromEnvelope'])
      await expect(vault[action](input,password)).rejects.toMatchObject({code:'IMPORT_LIMIT'});
  }
  expect(read).not.toHaveBeenCalled();expect(write).not.toHaveBeenCalled();
  expect(await vault.listPatients()).toEqual([]);
});
it('sprawdza rozmiar wyboru i tylko mały nagłówek większego pliku, przed pełnym odczytem',async()=>{
  const {c}=await device('Fikcyjne próbki'), limits=c.patientImportLimits;
  function sample(size,prefix) {
    const text=vi.fn(()=>prefix),slice=vi.fn(()=>({text}));
    return {size,slice,text:vi.fn()};
  }
  const ordinary=sample(120,'{}'),raw=sample(limits.formBytes+1,JSON.stringify(form()));
  const card=sample(limits.envelopeBytes+1,'{"format":"vilda-vault/v1","kind":"patient",');
  const whole=sample(limits.envelopeBytes+1,'{"format":"vilda-vault/v1","kind":"vault-backup",');
  for(const bad of [raw,card]){
    await expect(c.checkPatientImportFiles([ordinary,bad])).rejects.toMatchObject({code:'IMPORT_LIMIT'});
    expect(bad.slice).toHaveBeenCalledWith(0,4096);expect(bad.text).not.toHaveBeenCalled();
  }
  await expect(c.checkPatientImportFiles([whole])).resolves.toBeUndefined();
  const reordered=sample(limits.envelopeBytes+1,'{"metadata":{"kind":"patient"},"kind":"vault-backup","format":"vilda-vault/v1",');
  await expect(c.checkPatientImportFiles([reordered])).resolves.toBeUndefined();
  const nested=sample(limits.envelopeBytes+1,'{"name":"Fikcyjna karta","user":{"format":"vilda-vault/v1","kind":"vault-backup"}}');
  await expect(c.checkPatientImportFiles([nested])).rejects.toMatchObject({code:'IMPORT_LIMIT'});

  expect(ordinary.slice).not.toHaveBeenCalled();expect(ordinary.text).not.toHaveBeenCalled();expect(whole.text).not.toHaveBeenCalled();
});
it('zachowuje odczyt i eksport dłuższej historii, a odmowa dopisania z pliku zachowuje wszystkie wersje',async()=>{
  const {patientId,payload,pack,original}=await sourceFile(), {vault,c,storage}=await device('Fikcyjny istniejący profil');
  const limit=c.patientImportLimits.visits, sample=payload.snapshots[0];
  const visits=Array.from({length:limit+1},(_,i)=>({...sample,snapshotId:'fikcyjna-wizyta-'+i,payload:{...sample.payload,user:{...sample.payload.user,weight:30+i/10}}}));
  // The earlier account file can contain a chart that exceeds today's single-card import budget.
  const sourceAccount = await original.vault.exportVaultBackup();
  const key = await c.unwrapMasterFromEnvelope(sourceAccount, password);
  const account = await c.readEnvelopeContents(sourceAccount, key);
  account.payload.patients[0].snapshots = visits;
  account.payload.patients[0].snapshotCount = visits.length;
  const historical = c.buildEnvelope({
    ...sourceAccount, salt: sourceAccount.kdf.salt, iterations: sourceAccount.kdf.iterations,
    header: await c.encryptJson(key, account.header), payload: await c.encryptJson(key, account.payload),
  });
  await vault.mergeVaultBackup(historical, password, { confirmBackupReview: () => true });
  expect((await vault.getPatient(patientId)).snapshots).toHaveLength(visits.length);
  const backup=c.parseEnvelope(await vault.exportPatientEnvelope(patientId));
  const backupKey=await c.unwrapMasterFromEnvelope(backup,password);
  const {payload:existing}=await c.readEnvelopeContents(backup,backupKey);
  expect(existing.snapshots).toHaveLength(visits.length);
  const accountBackup=await vault.exportVaultBackup();
  const recovered=await device('Fikcyjne odtworzenie historycznej kopii');
  await recovered.vault.restoreVaultBackup(accountBackup,password);
  expect((await recovered.vault.getPatient(patientId)).snapshots).toHaveLength(visits.length);
  const file=await pack({...payload,snapshots:[{...sample,snapshotId:'fikcyjna-dodatkowa-wizyta'}]});
  const write=vi.spyOn(storage,'commitPatientImportForUser');
  await expect(vault.importPatientFromEnvelope(file,password)).rejects.toMatchObject({code:'IMPORT_LIMIT'});
  await expect(vault.importLegacyJsonPatient(form(),{patientId})).rejects.toMatchObject({code:'IMPORT_LIMIT'});
  expect(write).not.toHaveBeenCalled();
  expect((await vault.getPatient(patientId)).snapshots.map(row=>row.snapshotId).sort()).toEqual(visits.map(row=>row.snapshotId).sort());
});
