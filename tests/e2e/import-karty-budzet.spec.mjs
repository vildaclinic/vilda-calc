import { expect,test } from '@playwright/test';

test('długoterminowa karta z notatkami zachowuje całą historię przy imporcie, ponownym otwarciu i eksporcie',async({page},info)=>{
  test.setTimeout(80000);
  await page.goto('/tests/fixtures/service-worker-runner.html');
  const origin=new URL(page.url()).origin;
  await page.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  await page.addScriptTag({url:'/vilda_crypto.js'});
  await page.addScriptTag({ url: '/vilda_patient_record_crypto.js' });
  await page.addScriptTag({ url: '/vilda_patient_record_history.js' });
  await page.addScriptTag({url:'/vilda_vault.js'});
  const metrics=await page.evaluate(async()=>{
    const v=window.VildaVault,c=window.VildaCrypto, password='Fikcyjne#Hasło2026!';
    const account=label=>v.createUser(password,{label,iterations:100000,deferServerContact:true});
    await account('Fikcyjne źródło opisów kontroli');
    const {patientId}=await v.savePatient({name:'Fikcyjna karta kontrolna',user:{firstName:'Karta',lastName:'Fikcyjna',age:12,sex:'F',weight:41}});
    await v.savePatientNote({patientId,title:'Fikcyjny opis kontroli',body:'Fikcyjny przykład wizyty.',category:'inne'});
    const envelope=c.parseEnvelope(await v.exportPatientEnvelope(patientId));
    const key=await c.unwrapMasterFromEnvelope(envelope,password);
    const {header,payload:plain}=await c.readEnvelopeContents(envelope,key);
    const sample=plain.snapshots[0], note=plain.patientNotes[0], limits=c.patientImportLimits;
    const history=Array.from({length:24},(_,index)=>({date:new Date(Date.UTC(2000,index,1)).toISOString().slice(0,10),weight:21+index/2,height:110+index}));
    plain.snapshots=Array.from({length:limits.visits},(_,index)=>{
      const date=new Date(Date.UTC(2001,index,1)).toISOString();
      return {...sample,snapshotId:crypto.randomUUID(),savedAtISO:date,payload:{...sample.payload,
        visit:{...sample.payload.visit,visitId:crypto.randomUUID()},growthBasic:{data:{measurements:history}},user:{...sample.payload.user,weight:30+index/10}}};
    });
    const text='Fikcyjne ćwiczenie. W opisie kontroli uwzględniono obserwacje z poprzedniej wizyty, zapis formularza i omówienie zaleceń. ';
    plain.patientNotes=Array.from({length:limits.notes},(_,index)=>({...note,id:crypto.randomUUID(),title:'Fikcyjny opis '+index,body:text.repeat(110)+index}));
    const bytes=new TextEncoder().encode(JSON.stringify(plain)).length;
    const file=await c.buildVerifiedEnvelope({...envelope,salt:envelope.kdf.salt,iterations:envelope.kdf.iterations,header,payload:plain},key);
    await account('Fikcyjny cel przywracania');
    // On a fresh account an existing one-time migration writes metadata after unlock.
    // Wait for that real transaction before timing an unrelated card import and its guarded commit.
    const db=await new Promise((resolve,reject)=>{
      const request=indexedDB.open(v.USER_DB_PREFIX+v.getCurrentUser().userId);
      request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
    });
    try {
      const deadline=performance.now()+12000;
      for(;;){
        const done=await new Promise((resolve,reject)=>{
          const request=db.transaction('meta').objectStore('meta').get('singleton');
          request.onsuccess=()=>resolve(request.result?.clinicalScrubDoneV1);request.onerror=()=>reject(request.error);
        });
        if(done)break;
        if(performance.now()>deadline)throw new Error('Nie zakończyło się przygotowanie fikcyjnego konta.');
        await new Promise(resolve=>{setTimeout(resolve,100);});
      }
    }finally{db.close();}
    const started=performance.now();
    const imported=await v.importPatientFromEnvelope(file,password);
    const importedAt=performance.now();
    const card=await v.getPatient(patientId), notes=await v.listPatientNotesForPatient(patientId);
    const openedAt=performance.now();
    const exported=c.parseEnvelope(await v.exportPatientEnvelope(patientId));
    const exportKey=await c.unwrapMasterFromEnvelope(exported,password);
    const {payload:backup}=await c.readEnvelopeContents(exported,exportKey);
    return {bytes,importMs:Math.round(importedAt-started),openMs:Math.round(openedAt-importedAt),
      added:imported.addedSnapshots,notes:notes.length,opened:card.snapshots.length,
      exported:[backup.snapshots.length,backup.patientNotes.length],
      expected:[limits.visits,limits.notes],first:notes.some(item=>item.body===plain.patientNotes[0].body)};
  });
  await info.attach('pomiary-importu.json',{body:JSON.stringify(metrics),contentType:'application/json'});
  expect(metrics.bytes).toBeGreaterThan(0.90*8*1024*1024);
  expect([metrics.added,metrics.notes]).toEqual(metrics.expected);
  expect(metrics.opened).toBe(metrics.expected[0]);
  expect(metrics.exported).toEqual(metrics.expected);
  expect(metrics.first).toBe(true);
  expect(metrics.importMs).toBeLessThan(15000);
  expect(metrics.openMs).toBeLessThan(5000);
});
