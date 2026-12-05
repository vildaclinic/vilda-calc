import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

// Migrate an actual historical vault through both unlock screens' public methods.
// No connection to a sync service. The retained original bytes can be recovered.
const oldVault=readFileSync(new URL('../fixtures/vilda_vault-276.js.txt',import.meta.url),'utf8');
const password='Haslo-Fikcyjne-276!';
async function open(page,old=false){
  await page.route('**/__patient-history',route=>{
    const names=['vilda_crypto.js',...(old ? [] : ['vilda_patient_record_crypto.js','vilda_patient_record_history.js']),old?'__vault-276.js':'vilda_vault.js'];
    return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8">'+names.map(name=>'<script src="/'+name+'"></script>').join('')});
  });
  await page.route('**/__vault-276.js',route=>route.fulfill({contentType:'text/javascript',body:oldVault}));
  await page.goto('/__patient-history');
}
async function inspect(page,uid){
  return page.evaluate(async uid=>{
    const get=req=>new Promise((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
    const db=await get(indexedDB.open('vilda_user_'+uid));
    try{
      const data=db.transaction(['patients','snapshots']);
      const [patients,snapshots]=await Promise.all(['patients','snapshots'].map(name=>get(data.objectStore(name).getAll())));
      return {version:db.version,patients,snapshots};
    }finally{db.close();}
  },uid);
}
async function earlierChart(page){
  await open(page,true);
  return page.evaluate(async password=>{
    const vault=window.VildaVault;
    const {userId}=await vault.createUser(password,{label:'Konto fikcyjne',iterations:1000});
    const result=await vault.savePatient({name:'Testowa Olga',user:{firstName:'Olga',lastName:'Testowa',dobISO:'2016-01-03',sex:'F'}},{dedup:false});
    vault.lock();return {userId,patientId:result.patientId,snapshotId:result.snapshotId};
  },password);
}
test('upgrades a populated earlier vault once, preserving its chart and exact original ciphertexts',async({page})=>{
  const old=await earlierChart(page);
  const before=await inspect(page,old.userId);expect(before.version).toBe(5);
  await open(page);
  await page.evaluate(async({userId,password})=>{
    await window.VildaVault.unlockUser(userId,password);
    await window.VildaVault.ensurePatientRecordHistory();
  },{...old,password});
  const after=await inspect(page,old.userId);expect(after).toEqual({...before,version:6});
  const read=()=>page.evaluate(async id=>{
    const chart=await window.VildaVault.getPatient(id);
    return {patientId:chart.patientId,snapshotId:chart.snapshots[0].snapshotId,name:chart.snapshots[0].payload.name};
  },old.patientId);
  expect(await read()).toEqual({patientId:old.patientId,snapshotId:old.snapshotId,name:'Testowa Olga'});
  await page.reload();
  await page.evaluate(async({userId,password})=>{await window.VildaVault.unlockUser(userId,password);},{...old,password});
  expect(await read()).toMatchObject({name:'Testowa Olga',snapshotId:old.snapshotId});
  await open(page,true);
  const result=await page.evaluate(async({userId,password})=>{
    try{await window.VildaVault.unlockUser(userId,password);return 'OPEN';}
    catch(error){return error.code||error.name;}
  },{...old,password});
  expect(result).not.toBe('OPEN');
  expect(await inspect(page,old.userId)).toEqual(after);
});

test('locking before the receipt commits leaves the prior generation intact and allows an ordinary retry',async({page})=>{
  const old=await earlierChart(page), before=await inspect(page,old.userId);
  await open(page);
  await page.evaluate(async({userId,password})=>{
    const helper=window.VildaPatientRecordHistory;
    let interrupted=false;
    const stopped=new Promise(resolve=>{
      window.VildaPatientRecordHistory={...helper, async forAccount(...args){
        const account=await helper.forAccount(...args);
        return {...account,collect(){
          const scan=account.collect();
          return {...scan,async finish(...args){
            if(!interrupted){interrupted=true;window.VildaVault.lock();resolve();}
            return scan.finish(...args);
          }};
        }};
      }};
    });
    await window.VildaVault.unlockUser(userId,password);
    let issue;
    try{await window.VildaVault.ensurePatientRecordHistory();}catch(error){issue=error.code;}
    await stopped;
    if(issue!=='SESSION_CHANGED')throw new Error('Expected interrupted local cutover, got '+issue);
  },{...old,password});
  expect(await inspect(page,old.userId)).toEqual(before);
  await page.reload();
  await page.evaluate(async({userId,password})=>{
    await window.VildaVault.unlockUser(userId,password);await window.VildaVault.ensurePatientRecordHistory();
  },{...old,password});
  expect(await inspect(page,old.userId)).toEqual({...before,version:6});
  expect(await page.evaluate(async id=>(await window.VildaVault.getPatient(id)).snapshots[0].payload.name,old.patientId)).toBe('Testowa Olga');
});

test('a missing receipt after cutover never causes the old clinical rows to be adopted again',async({page})=>{
  const old=await earlierChart(page);
  await open(page);
  await page.evaluate(async({userId,password})=>{
    await window.VildaVault.unlockUser(userId,password);await window.VildaVault.ensurePatientRecordHistory();
    window.VildaVault.lock();
    const db=await new Promise((resolve,reject)=>{const req=indexedDB.open('vilda_user_'+userId);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
    try{
      const tx=db.transaction('patientRecordHistory','readwrite');
      tx.objectStore('patientRecordHistory').delete('accepted');
      await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});
    }finally{db.close();}
  },{...old,password});
  const retained=await inspect(page,old.userId);await page.reload();
  const issue=await page.evaluate(async({userId,password,patientId})=>{
    await window.VildaVault.unlockUser(userId,password);
    try{await window.VildaVault.getPatient(patientId);}
    catch(error){return error.code;}
  },{...old,password});
  expect(issue).toBe('PATIENT_RECORD_HISTORY_INVALID');
  expect(await inspect(page,old.userId)).toEqual(retained);
});
