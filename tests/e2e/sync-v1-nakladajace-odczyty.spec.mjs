import { expect,test } from '@playwright/test';
import { fictionalCareCloud } from '../support/care-plans-sync-fixture.mjs';

const password='Fikcyjny#Checkpoint2026!';
const snapshot=/\/v4\/slots\/[a-f0-9]{64}\/snapshot\?/;
async function device(context,cloud,baseURL,code){
  const origin=new URL(baseURL).origin;
  await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  await cloud.attach(context);
  const page=await context.newPage();
  await page.goto(origin+'/tests/fixtures/service-worker-runner.html');
  await page.evaluate(()=>{window.VILDA_INCR_SYNC=false;localStorage.setItem('vildaRetention','0');});
  for(const name of ['vilda_init','vilda_crypto','vilda_sync_epoch','vilda_patient_record_crypto','vilda_patient_record_history','vilda_vault','vilda_sync'])
    await page.addScriptTag({url:'/'+name+'.js'});
  await page.evaluate(async({password,code})=>{
    if(code)await window.VildaVault.importSyncCode(code,password,{label:'Fikcyjny odbiorca'});
    else await window.VildaVault.createUser(password,{label:'Fikcyjny nadawca',iterations:100000,deferServerContact:true});
  },{password,code});
  return page;
}
const save=(page,weight,patientId)=>page.evaluate(async({weight,patientId})=>window.VildaVault.savePatient({
  name:'Fikcyjna Karta Próby',user:{firstName:'Karta',lastName:'Fikcyjna Próby',age:12,sex:'F',weight}
},{patientId,dedup:false}),{weight,patientId});
const pull=page=>page.evaluate(()=>window.VildaSync.syncPull());
const push=page=>page.evaluate(()=>window.VildaSync.syncPush());
const state=(page,id)=>page.evaluate(async id=>{
  const card=await window.VildaVault.getPatient(id);
  return {cards:(await window.VildaVault.listPatients()).length, count:card.snapshotCount,
    ids:card.snapshots.map(row=>row.snapshotId).sort(),weights:card.snapshots.map(row=>row.payload.user.weight).sort((a,b)=>a-b),
    merges:window.fictionalMergeRevisions};
},id);
async function pair(browser,context,baseURL){
  const cloud=fictionalCareCloud(),sender=await device(context,cloud,baseURL);
  const first=await save(sender,35);await push(sender);await pull(sender);
  const code=await sender.evaluate(password=>window.VildaVault.exportSyncCode(password),password);
  const other=await browser.newContext({serviceWorkers:'block'});
  try{
    const reader=await device(other,cloud,baseURL,code);
    await pull(reader);
    await reader.evaluate(()=>{
      window.fictionalMergeRevisions=[];
      const vault=window.VildaVault, merge=vault.mergeSyncPayload;
      vault.mergeSyncPayload=function(payload,...rest){
        window.fictionalMergeRevisions.push(payload.fullStateCheckpoint.revision);
        return merge.call(vault,payload,...rest);
      };
    });
    return {cloud,sender,reader,first,other};
  }catch(error){await other.close();throw error;}
}
test('pobranie V1 przy legalnej publikacji między odczytem treści i jej sprawdzeniem scala tylko najnowszą wersję',async({browser,context,baseURL})=>{
  const {cloud,sender,reader,first,other}=await pair(browser,context,baseURL);
  let hold=false,used=false,enter,release;
  const entered=new Promise(resolve=>{enter=resolve;}),gate=new Promise(resolve=>{release=resolve;});
  try {
    const id=first.patientId,second=await save(sender,36,id);await push(sender);
    const previous=cloud.head.revision,from=cloud.requests.length;
    reader.on('response',response=>{if(new URL(response.url()).pathname.endsWith('/blob')&&response.status()===200)hold=true;});
    await reader.route(snapshot,async route=>{
      if(route.request().method()!=='GET')return route.fallback();
      if(hold&&!used){used=true;enter();await gate;}
      await route.fallback();
    });
    const running=pull(reader).then(result=>({result}),error=>({error:error.message}));
    await entered;
    const third=await save(sender,37,id);await push(sender);
    expect(cloud.head.revision).toBe(previous+1);
    release();
    expect(await running).toMatchObject({result:{action:'merged'}});
    expect(await pull(reader)).toMatchObject({action:'up-to-date'});
    const expectedCard={
      cards:1,count:3,ids:[first,second,third].map(item=>item.snapshotId).sort(),weights:[35,36,37]
    };
    expect(await state(sender,id)).toMatchObject(expectedCard);
    expect(await state(reader,id)).toEqual({...expectedCard,merges:[cloud.head.revision]});
    expect(cloud.requests.slice(from).filter(r=>r.endpoint==='snapshot-commit')).toHaveLength(1);
  }finally{release();await other.close();}
});

for (const endpoint of ['status', 'blob']) {
  test('V1 przy publikacji przed GET /'+endpoint+' ponawia odczyt tylko raz i scala wyłącznie potwierdzoną kopię', async({browser,context,baseURL})=>{
    const {cloud,sender,reader,first,other}=await pair(browser,context,baseURL);
    try {
      const id=first.patientId, second=await save(sender,36,id);
      await push(sender);
      const previous=cloud.head.revision,from=cloud.requests.length;
      let third;
      // The publisher finishes between the reader's requests. No timer or retry in the test.
      await reader.route(url=>url.pathname.endsWith('/'+endpoint),async route=>{
        if (!third && route.request().method()==='GET') {
          third=await save(sender,37,id);
          await push(sender);
        }
        await route.fallback();
      });
      const result=await pull(reader);
      expect(cloud.head.revision).toBe(previous+1);
      expect(result).toMatchObject({action:'merged',etag:cloud.head.etag});
      const requests=cloud.requests.slice(from);
      expect(requests.filter(r=>r.endpoint==='snapshot-commit')).toHaveLength(1);
      expect(requests.filter(r=>r.endpoint==='status')).toHaveLength(2);
      expect(requests.filter(r=>r.endpoint==='blob')).toHaveLength(endpoint==='blob'?2:1);
      const card={cards:1,count:3,ids:[first,second,third].map(item=>item.snapshotId).sort(),weights:[35,36,37]};
      expect(await state(sender,id)).toMatchObject(card);
      expect(await state(reader,id)).toEqual({...card,merges:[cloud.head.revision]});
      expect(await pull(reader)).toMatchObject({action:'up-to-date'});
    } finally { await other.close(); }
  });
}

test('V1 kończy pobranie po ponownym odczycie stale starszej, wcześniej opublikowanej wersji',async({browser,context,baseURL})=>{
  const {cloud,sender,reader,first,other}=await pair(browser,context,baseURL);
  try{
    const id=first.patientId,earlier=cloud.head;
    await save(sender,36,id);await push(sender);await pull(reader);
    const before=await state(reader,id),from=cloud.requests.length,challenges=[],latest=cloud.head;
    // The local read replica still serves the first valid publication for both fresh reads.
    cloud.head=earlier;
    reader.on('request',request=>{
      if(request.method()==='GET'&&snapshot.test(request.url()))challenges.push(new URL(request.url()).searchParams.get('challenge'));
    });
    const stopped=await reader.evaluate(async()=>{
      try{await window.VildaSync.syncPull();return null;}catch(error){return {code:error.code,reason:error.reason};}
    });
    expect(challenges).toHaveLength(2);expect(new Set(challenges).size).toBe(2);
    expect(stopped).toMatchObject({code:'SYNC_EPOCH_ROLLBACK',reason:'older'});
    expect(cloud.requests.slice(from).filter(r=>['blob','snapshot-commit'].includes(r.endpoint))).toEqual([]);
    expect(await state(reader,id)).toEqual(before);
    cloud.head=latest;
    expect(await pull(reader)).toMatchObject({action:'up-to-date'});
    expect(await state(reader,id)).toEqual(before);
  }finally{await other.close();}
});
