import { expect, it } from 'vitest';
import { okno, HASLO_A, naglowek } from './sesja-zapisu-uprzaz.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

it('remembers only the exact existing rows of one local account, including clinical trash',async()=>{
  const {win}=okno({krypto:false});
  const codec=win.VildaCrypto, master=codec.generateMasterKeyBytes();
  const dataKey=await codec.importMasterKeyFromBytes(master);
  async function cipher(value){
    return codec.encryptString(dataKey,JSON.stringify(value));
  }
  const header=await cipher({name:'Fikcyjna karta'}), visit=await cipher({name:'Fikcyjna wizyta'});
  const identity=await cipher({visitId:'wizyta-1',version:1}), shadow=await cipher({name:'Fikcyjna kopia'});
  const account=await win.VildaPatientRecordHistory.forAccount('konto-a',master,()=>{});
  const scan=account.collect();scan.patient({patientId:'karta-1',headerCipher:header});
  scan.snapshot({patientId:'karta-1',snapshotId:'zapis-1',payloadCipher:visit});
  scan.meta({snapshotTombstones:[{patientId:'karta-1',snapshotId:'zapis-1',visitCipher:identity}]});
  scan.meta({key:shadow.iv,patientId:'karta-1',snapshotId:'zapis-2',c:shadow});
  const profile=await cipher({kind:'patient-profile',schemaVersion:1}), profileId='prf-fikcyjny';
  scan.profile({id:profileId,patientId:'karta-1',bodyCipher:profile});
  scan.profile({id:'zwykla-notatka',patientId:'karta-1',bodyCipher:profile});
  const head=[{slotId:'01'.repeat(32),epoch:0,revision:4,digest:'02'.repeat(32)}];
  const receipt=await scan.finish(head);
  const reopened=await account.read(receipt);
  expect(reopened.cloudHead).toEqual(head);
  for(const [kind,id,bytes] of [['header',null,header],['snapshot','zapis-1',visit],
    ['visit-identity','zapis-1',identity],['snapshot','zapis-2',shadow],['profile-note',profileId,profile]]){
    expect(await reopened.permits(kind,'karta-1',id,bytes)).toBe(true);
    expect(await reopened.permits(kind,'karta-2',id,bytes)).toBe(false);
  }
  expect(await reopened.permits('profile-note','karta-1','zwykla-notatka',profile)).toBe(false);
  expect(await reopened.permits('snapshot','karta-1','zapis-2',visit)).toBe(false);
  expect(await reopened.permits('snapshot','karta-1','zapis-1',await cipher({name:'Fikcyjna wizyta'}))).toBe(false);
  const other=await win.VildaPatientRecordHistory.forAccount('konto-b',master,()=>{});
  await expect(other.read(receipt)).rejects.toMatchObject({code:'PATIENT_RECORD_HISTORY_INVALID'});
  await expect(account.read(undefined)).rejects.toMatchObject({code:'PATIENT_RECORD_HISTORY_INVALID'});
  expect(await (await account.read({empty:true})).permits('header','karta-1',null,header)).toBe(false);
});

it('a previously closed registry does not reopen an earlier database generation',async()=>{
  const {win}=okno({krypto:false});
  const account=await win.VildaPatientRecordHistory.forAccount('konto-fikcyjne',win.VildaCrypto.generateMasterKeyBytes(),()=>{});
  let readCloud=false;
  await expect(win.VildaPatientRecordHistory.native(async()=>({version:5}),6,true,account,async()=>{readCloud=true;return null;}))
    .rejects.toMatchObject({code:'PATIENT_RECORD_HISTORY_INVALID'});
  expect(readCloud).toBe(false);
});

it('resumes a pre-existing serialized clinical cache and retains its exact receipt after reopening',async()=>{
  const storageKey='fikcyjna-pamiec-sesji';
  const previous=okno({krypto:false}).win;
  delete previous.VildaVault;
  loadBrowserScript('tests/fixtures/vilda_vault-276.js.txt',previous);
  const old=previous.VildaVault;
  const before=old.createInMemoryAdapter({persistKey:storageKey});old.setStorageAdapter(before);
  const {userId}=await old.createUser(HASLO_A,{label:'Konto fikcyjne',iterations:1000});
  const first=await old.savePatient(naglowek(1),{dedup:false});before.flushPersist();
  const prior=previous.sessionStorage.getItem(storageKey);
  const chart=async stored=>{
    const current=okno({krypto:false}).win,vault=current.VildaVault;
    current.sessionStorage.setItem(storageKey,stored);
    const adapter=vault.createInMemoryAdapter({persistKey:storageKey});
    vault.setStorageAdapter(adapter);await vault.unlockUser(userId,HASLO_A);await vault.ensurePatientRecordHistory();
    expect((await vault.getPatient(first.patientId)).snapshots[0].snapshotId).toBe(first.snapshotId);
    adapter.flushPersist();return current.sessionStorage.getItem(storageKey);
  };
  const captured=await chart(prior);
  const state=JSON.parse(captured).userDbs[0][1];
  expect(state.recordHistoryVersion).toBe(1);expect(state.recordHistory.data).toEqual(expect.any(String));
  expect(JSON.parse(await chart(captured)).userDbs[0][1].recordHistory).toEqual(state.recordHistory);
});
