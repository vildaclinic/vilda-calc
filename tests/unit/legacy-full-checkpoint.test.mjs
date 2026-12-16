import { afterEach, expect, it, vi } from 'vitest';
import { atrapaChmury, okno, HASLO_A, SKRYPTY_SEJFU } from './sesja-zapisu-uprzaz.mjs';
import { utworzIndexedDB } from '../support/atrapa-indexeddb.mjs';

afterEach(() => vi.unstubAllGlobals());

function machine(indexedDB=utworzIndexedDB()) {
  return okno({krypto:false,skrypty:[...SKRYPTY_SEJFU,'vilda_sync.js'],dodatki:{
    indexedDB,VILDA_SYNC_WORKER_URL:'https://fictional.example.invalid',VILDA_INCR_SYNC:false}}).win;
}

it('binds a full snapshot to the account, persists its checkpoint and verifies a first read on another device', async () => {
  const primary=machine(), vault=primary.VildaVault, adapter=vault.createInMemoryAdapter(); vault.setStorageAdapter(adapter);
  const {userId}=await vault.createUser(HASLO_A,{label:'Konto fikcyjne',iterations:1000});
  const material=await vault.getSyncMaterial();
  const {patientId}=await vault.savePatient({name:'Pacjent fikcyjny',user:{age:8,sex:'M',weight:28,height:128}});
  const sha=async data=>Buffer.from(await crypto.subtle.digest('SHA-256',data)).toString('hex');
  let blob=null, stored={revision:0,etag:'none',digest:null,bound:false,coveredThrough:0,registered:false}, previous;
  let commits=0, reads=0, invalidReceipt=false, archivedBytes;
  let importPending=false, firstChallenge, retriedChallenge;
  vi.stubGlobal('fetch',async(url,options)=>{
    const {hostname,pathname,searchParams:params}=new URL(url);
    expect(hostname).toBe('fictional.example.invalid');
    const action=pathname.split('/').pop();
    if(action==='snapshot'){
      expect(options.headers.Authorization).toBe('Bearer '+material.authToken);
      const challenge=params.get('challenge'); expect(challenge).toMatch(/^[a-f0-9]{64}$/);
      if(importPending) {
        firstChallenge=challenge;
        return Response.json({error:{code:'sync_epoch_unavailable'}},{status:503});
      }
      if(firstChallenge && !retriedChallenge) retriedChallenge=challenge;
      return Response.json({protocol:1,purpose:'vilda-full-state',slotId:material.slotId,epoch:0,archive:previous?.digest ? previous : null,
        ...stored,challenge:invalidReceipt ? null : challenge});
    }
    if(action==='snapshot-commit'){
      expect(params.get('previous')).toBe(stored.etag); expect(Number(params.get('revision'))).toBe(stored.revision+1);
      expect(params.get('digest')).toBe(await sha(options.body)); commits++; previous={...stored}; archivedBytes=blob;
      stored={revision:stored.revision+1,etag:commits.toString().padStart(32,'0'),digest:params.get('digest'),
        registered:true,bound:true,coveredThrough:Number(params.get('coveredThrough'))};
      blob=new Uint8Array(options.body).slice(); return Response.json({etag:stored.etag},{status:commits===1?201:200});
    }
    if(action==='snapshot-archive') {
      expect(params.get('digest')).toBe(previous.digest);
      return new Response(archivedBytes,{headers:{ETag:'"'+previous.etag+'"'}});
    }
    if(action==='status') return Response.json({etag:stored.etag,size:blob?.length},{status:stored.registered?200:404});
    if(action==='blob'){ reads++; return new Response(blob,{headers:{ETag:'"'+stored.etag+'"'}}); }
    if(action==='changes' && importPending){
      expect(pathname).toBe('/v1/slots/'+material.slotId+'/changes');
      expect(params.toString()).toBe('since=0&limit=1');
      expect(options.headers.Authorization).toBe('Bearer '+material.authToken);
      importPending=false;
      return Response.json({headSeq:9,deltas:[{seq:9}]});
    }
    return Response.json({deltas:[],count:0,headSeq:0});
  });
  expect((await primary.VildaSync.syncPush()).action).toBe('registered');
  expect((await primary.VildaSync.syncPull()).action).toMatch(/up-to-date|merged/);
  const secondary=machine(), second=secondary.VildaVault; second.setStorageAdapter(adapter); await second.unlockUser(userId,HASLO_A);
  const merge=vi.spyOn(second,'mergeSyncPayload');
  const applyDelta=vi.spyOn(second,'applyEncryptedDelta');
  importPending=true;
  expect((await secondary.VildaSync.syncPull()).action).toBe('merged');
  expect(retriedChallenge).toMatch(/^[a-f0-9]{64}$/);
  expect(retriedChallenge).not.toBe(firstChallenge);
  expect(applyDelta).not.toHaveBeenCalled();
  expect(secondary.VildaSync.getChangesCursor(material.slotId)).toBe(0);
  expect(merge.mock.calls[0][0].fullStateCheckpoint).toEqual({purpose:'vilda-full-state',slotId:material.slotId,epoch:0,revision:1,coveredThrough:0});
  await vault.removePatient(patientId);
  expect((await primary.VildaSync.syncPush()).action).toBe('uploaded');
  const current=stored, copy=blob; blob=new Uint8Array(blob.length);
  await expect(secondary.VildaSync.syncPull()).rejects.toMatchObject({code:'SYNC_SNAPSHOT_UNVERIFIED'});
  expect(merge).toHaveBeenCalledTimes(1); blob=copy;
  expect((await secondary.VildaSync.syncPull()).action).toBe('merged');
  expect(merge).toHaveBeenCalledTimes(2);
  second.lock(); await second.unlockUser(userId,HASLO_A);
  const priorReads=reads; stored=previous;
  await expect(secondary.VildaSync.syncPull()).rejects.toMatchObject({code:'SYNC_EPOCH_ROLLBACK'});
  stored=current; invalidReceipt=true;
  await expect(secondary.VildaSync.syncPull()).rejects.toMatchObject({code:'SYNC_SNAPSHOT_UNVERIFIED'});
  expect(reads).toBe(priorReads); expect(merge).toHaveBeenCalledTimes(2);
  invalidReceipt=false;
  const goodArchive=archivedBytes; archivedBytes=new Uint8Array(goodArchive.length);
  await expect(primary.VildaSync.restorePrevBlob()).rejects.toMatchObject({code:'NO_ARCHIVE'});
  expect(commits).toBe(2); expect(await vault.listPatients()).toEqual([]);
  archivedBytes=goodArchive;
  expect((await primary.VildaSync.restorePrevBlob()).restored.action).toBe('uploaded');
  expect(commits).toBe(3); expect(await vault.listPatients()).toEqual([]);
});

it.each([
  ['different error',503,'billing_unavailable',['snapshot']],
  ['unauthorized journal',401,'sync_epoch_unavailable',['snapshot','changes']],
  ['still unavailable',200,'sync_epoch_unavailable',['snapshot','changes','snapshot']],
  ['stale challenge',200,'sync_epoch_unavailable',['snapshot','changes','snapshot']],
  ['locked during journal read',200,'sync_epoch_unavailable',['snapshot','changes']],
])('keeps the existing vault isolated when the V36 import cannot confirm a snapshot (%s)', async (mode,rangeStatus,code,expected) => {
  const win=machine(), vault=win.VildaVault, adapter=vault.createInMemoryAdapter();
  vault.setStorageAdapter(adapter);
  await vault.createUser(HASLO_A,{label:'Konto fikcyjne',iterations:1000});
  const material=await vault.getSyncMaterial(), calls=[], challenges=[];
  const confirm=vi.spyOn(vault,'confirmLegacySnapshot');
  vi.stubGlobal('fetch',async(url,options)=>{
    const {pathname,searchParams}=new URL(url);
    const action=pathname.split('/').pop(); calls.push(action);
    expect(pathname).toContain('/slots/'+material.slotId+'/');
    expect(options.headers.Authorization).toBe('Bearer '+material.authToken);
    if(action==='changes') {
      if(mode==='locked during journal read') vault.lock();
      return Response.json({headSeq:9,deltas:[{seq:9}]},{status:rangeStatus});
    }
    expect(action).toBe('snapshot'); challenges.push(searchParams.get('challenge'));
    if(mode==='stale challenge' && challenges.length===2) {
      return Response.json({protocol:1,purpose:'vilda-full-state',slotId:material.slotId,epoch:0,archive:null,
        registered:false,bound:false,revision:0,etag:'none',digest:null,coveredThrough:0,challenge:challenges[0]});
    }
    return Response.json({error:{code}},{status:503});
  });
  const attempt=win.VildaSync.syncPull();
  if(mode==='locked during journal read') await expect(attempt).rejects.toThrow();
  else await expect(attempt).rejects.toMatchObject({code:'SYNC_SNAPSHOT_UNVERIFIED'});
  expect(calls).toEqual(expected);
  expect(new Set(challenges).size).toBe(challenges.length);
  expect(confirm).not.toHaveBeenCalled();
});

// A publisher has its own checkpoint database. Two receiving tabs share a
// profile and a checkpoint database, just as on one browser installation.
async function synchronizedTabs() {
  const cloud=atrapaChmury(), publisher=machine(), vault=publisher.VildaVault;
  const adapter=vault.createInMemoryAdapter(), receiverDb=utworzIndexedDB();
  vault.setStorageAdapter(adapter);
  const {userId}=await vault.createUser(HASLO_A,{label:'Konto fikcyjne',iterations:1000});
  vi.stubGlobal('fetch',cloud.fetch);
  await vault.savePatient({name:'Pacjent fikcyjny I',user:{age:8,sex:'M',weight:28,height:128}});
  expect(await publisher.VildaSync.syncPush()).toMatchObject({action:'registered'});
  await publisher.VildaSync.syncPull();
  async function tab() {
    const win=machine(receiverDb);
    win.VildaVault.setStorageAdapter(adapter);
    await win.VildaVault.unlockUser(userId,HASLO_A);
    return win;
  }
  async function publishNext() {
    await vault.savePatient({name:'Pacjent fikcyjny II',user:{age:10,sex:'M',weight:32,height:138}},{dedup:false});
    expect(await publisher.VildaSync.syncPush()).toMatchObject({action:'uploaded'});
  }
  return {cloud,first:await tab(),second:await tab(),publishNext};
}

// Expose two genuine encrypted images in a deterministic order, independently of
// the clock. The reader calls syncPull once. There is no implicit retry in fetch.
async function racingPull(changeBefore, intercept) {
  const {cloud,first:reader,publishNext}=await synchronizedTabs();
  const vault=reader.VildaVault, sync=reader.VildaSync;
  const {slotId}=await vault.getSyncMaterial();
  const old=cloud.sloty.get(slotId);
  await publishNext();
  const next=cloud.sloty.get(slotId);
  cloud.sloty.set(slotId,old);
  const calls=[], challenges=[], events=[];
  const merge=vi.spyOn(vault,'mergeSyncPayload');
  const confirm=vi.spyOn(vault,'confirmLegacySnapshot');
  const before=sync._loadSyncState(slotId);
  sync.onSyncStart(()=>events.push('start'));
  sync.onSyncComplete(()=>events.push('complete'));
  sync.onSyncError(()=>events.push('error'));
  vi.stubGlobal('fetch',async(url,options)=>{
    const {pathname,searchParams}=new URL(url);
    expect(pathname).toContain('/slots/'+slotId+'/');
    expect(options.method).toBe('GET');
    const action=pathname.split('/').pop();
    calls.push(action);
    if(action==='snapshot') challenges.push(searchParams.get('challenge'));
    if(action===changeBefore) cloud.sloty.set(slotId,next);
    const response=await cloud.fetch(url,options);
    return intercept ? intercept({action,response,count:calls.filter(x=>x===action).length,vault,old}) : response;
  });
  return {pull:()=>sync.syncPull(),merge,confirm,before,calls,challenges,events,sync,slotId,next};
}

it.each(['status','blob'])('restarts the read once after a newer publication before %s, with one merge and one completion',async action=>{
  const r=await racingPull(action);
  await expect(r.pull()).resolves.toMatchObject({action:'merged',etag:r.next.etag});
  expect(r.calls.filter(x=>x==='status')).toHaveLength(2);
  expect(r.calls.filter(x=>x==='blob')).toHaveLength(action==='blob'?2:1);
  expect(r.challenges).toHaveLength(4);
  expect(new Set(r.challenges).size).toBe(r.challenges.length);
  expect(r.merge.mock.calls.map(([payload])=>payload.fullStateCheckpoint.revision)).toEqual([2]);
  expect(r.confirm.mock.calls.filter(([,applied])=>applied).map(([head])=>head.revision)).toEqual([2]);
  expect(r.events).toEqual(['start','complete']);
  expect(r.sync._loadSyncState(r.slotId).localEtag).toBe(r.next.etag);
});

it.each([
  ['same revision with a different ETag','unchanged',({action,response})=>{
    if(action==='blob')response.headers.set('ETag','"'+ 'f'.repeat(32)+'"');
    return response;
  }],
  ['corrupt blob under a newer ETag','blob',({action,response})=>action==='blob'
    ? new Response(new Uint8Array(50),{headers:response.headers}) : response],
  ['foreign ETag and unrelated publication','blob',({action,response})=>{
    if(action==='blob')response.headers.set('ETag','"'+ 'e'.repeat(32)+'"');
    return response;
  }],
  ['another slot in the fresh witness','status',async({action,response,count})=>action==='snapshot' && count===2
    ? Response.json({...await response.json(),slotId:'a'.repeat(64)}) : response],
  ['higher unbound revision','status',async({action,response,count})=>action==='snapshot' && count===2
    ? Response.json({...await response.json(),bound:false}) : response],
  ['higher revision covering less of the journal','status',async({action,response,count})=>action==='snapshot' && count===1
    ? Response.json({...await response.json(),coveredThrough:1}) : response],
  ['higher revision with previous digest','status',async({action,response,count,old})=>action==='snapshot' && count===2
    ? Response.json({...await response.json(),digest:old.head.digest}) : response],
  ['invalid challenge during the check','blob',async({action,response,count})=>action==='snapshot' && count===2
    ? Response.json({...await response.json(),challenge:null}) : response],
])('does not re-read or merge a mismatching response (%s)',async(_label,stage,intercept)=>{
  const r=await racingPull(stage,intercept);
  await expect(r.pull()).rejects.toMatchObject({code:'SYNC_SNAPSHOT_UNVERIFIED'});
  expect(r.calls).toEqual(['snapshot','status',...(stage==='status'?[]:['blob']),'snapshot']);
  expect(r.merge).not.toHaveBeenCalled();
  expect(r.confirm.mock.calls.map(([head,applied])=>[head.revision,applied])).toEqual([[1,false]]);
  expect(r.sync._loadSyncState(r.slotId)).toEqual(r.before);
  expect(r.events).toEqual(['start','error']);
});

it('rejects a corrupt body with an unchanged ETag without a freshness probe',async()=>{
  const r=await racingPull('unchanged',({action,response})=>action==='blob'
    ? new Response(new Uint8Array(50),{headers:response.headers}) : response);
  await expect(r.pull()).rejects.toMatchObject({code:'SYNC_SNAPSHOT_UNVERIFIED'});
  expect(r.calls).toEqual(['snapshot','status','blob']);
  expect(r.merge).not.toHaveBeenCalled();
  expect(r.sync._loadSyncState(r.slotId)).toEqual(r.before);
});

it('does not repeat a failed merge even if the vault returns a matching error code',async()=>{
  const r=await racingPull('unchanged');
  const failure=Object.assign(new Error('fictional merge'),{code:'SYNC_SNAPSHOT_UNVERIFIED'});
  r.merge.mockRejectedValueOnce(failure);
  await expect(r.pull()).rejects.toBe(failure);
  expect(r.calls).toEqual(['snapshot','status','blob','snapshot']);
  expect(r.merge).toHaveBeenCalledTimes(1);
  expect(r.sync._loadSyncState(r.slotId)).toEqual(r.before);
});

it('stops on the next change, even if it is at a different stage of the read',async()=>{
  const r=await racingPull('status',({action,response})=>{
    if(action==='blob')response.headers.set('ETag','"'+ 'f'.repeat(32)+'"');
    return response;
  });
  await expect(r.pull()).rejects.toMatchObject({code:'SYNC_SNAPSHOT_UNVERIFIED'});
  expect(r.calls).toEqual(['snapshot','status','snapshot','snapshot','status','blob']);
  expect(r.merge).not.toHaveBeenCalled();
  expect(r.sync._loadSyncState(r.slotId)).toEqual(r.before);
  expect(r.events).toEqual(['start','error']);
});

it.each(['same','another'])('stops after unlocking the %s account during the fresh challenge',async owner=>{
  const r=await racingPull('blob',async({action,count,response,vault})=>{
    if(action==='snapshot' && count===2) {
      const {userId}=vault.getCurrentUser();
      vault.lock();
      if(owner==='same')await vault.unlockUser(userId,HASLO_A);
      else await vault.createUser(HASLO_A,{label:'Inne konto fikcyjne',iterations:1000});
    }
    return response;
  });
  await expect(r.pull()).rejects.toMatchObject({code:'SESSION_CHANGED'});
  expect(r.calls).toEqual(['snapshot','status','blob','snapshot']);
  expect(r.merge).not.toHaveBeenCalled();
  expect(r.sync._loadSyncState(r.slotId)).toEqual(r.before);
});

it('checks the original slot again before the second read and sends no request under a different identity',async()=>{
  const r=await racingPull('status',({action,count,response,vault})=>{
    if(action==='snapshot' && count===2) {
      const get=vault.getSyncMaterial;
      vi.spyOn(vault,'getSyncMaterial').mockImplementationOnce(async()=>({...await get(),slotId:'a'.repeat(64)}));
    }
    return response;
  });
  await expect(r.pull()).rejects.toMatchObject({code:'SYNC_IDENTITY_CHANGED'});
  expect(r.calls).toEqual(['snapshot','status','snapshot']);
  expect(r.merge).not.toHaveBeenCalled();
  expect(r.sync._loadSyncState(r.slotId)).toEqual(r.before);
});

it('reads a fresh witness when an honest response arrives after another tab has already applied the next revision', async () => {
  const {cloud,first,second,publishNext}=await synchronizedTabs();
  const waiting=Promise.withResolvers(), release=Promise.withResolvers(), challenges=[];
  vi.stubGlobal('fetch',async(url,options)=>{
    const response=await cloud.fetch(url,options), request=new URL(url);
    if(request.pathname.endsWith('/snapshot')) {
      challenges.push(request.searchParams.get('challenge'));
      if(challenges.length===1){ waiting.resolve(); await release.promise; }
    }
    return response;
  });
  const merge=vi.spyOn(first.VildaVault,'mergeSyncPayload');
  const delayed=first.VildaSync.syncPull();
  await waiting.promise;
  try {
    await publishNext();
    expect(await second.VildaSync.syncPull()).toMatchObject({action:'merged'});
  } finally { release.resolve(); }
  expect(await delayed).toMatchObject({action:'merged'});
  expect(merge.mock.calls.map(([payload])=>payload.fullStateCheckpoint.revision)).toEqual([2]);
  expect(new Set(challenges).size).toBe(challenges.length);
  expect(cloud.log.filter(row=>row.metoda==='POST')).toHaveLength(2);
});

it('holds the observation of a newer head until the preceding local merge and its applied checkpoint have finished', async () => {
  const {first,second,publishNext}=await synchronizedTabs();
  const entered=Promise.withResolvers(), release=Promise.withResolvers(), competingGate=Promise.withResolvers(), timeline=[];
  for(const [name,win] of [['first',first],['second',second]]) {
    const vault=win.VildaVault, confirm=vault.confirmLegacySnapshot;
    vi.spyOn(vault,'confirmLegacySnapshot').mockImplementation(async(head,applied)=>{
      const result=await confirm(head,applied);
      timeline.push([name,head.revision,applied]);
      return result;
    });
  }
  const merge=first.VildaVault.mergeSyncPayload;
  vi.spyOn(first.VildaVault,'mergeSyncPayload').mockImplementationOnce(async(...args)=>{
    entered.resolve(); await release.promise; return merge(...args);
  });
  const real=second.VildaSyncEpoch;
  second.VildaSyncEpoch={...real,withLegacyFullLock:job=>{
    competingGate.resolve(); return real.withLegacyFullLock(job);
  }};
  const one=first.VildaSync.syncPull();
  await entered.promise;
  let two;
  try { await publishNext(); two=second.VildaSync.syncPull(); await competingGate.promise; }
  finally { release.resolve(); }
  expect(await one).toMatchObject({action:'merged'});
  expect(await two).toMatchObject({action:'merged'});
  const applied=timeline.findIndex(([name,revision,done])=>name==='first' && revision===1 && done);
  const newer=timeline.findIndex(([name,revision])=>name==='second' && revision===2);
  expect(applied).toBeGreaterThan(-1); expect(newer).toBeGreaterThan(applied);
});

it('retains the highest observed revision across concurrent tabs and reopens the vault without changing its authorization', async () => {
  const db=utworzIndexedDB(), machine=()=>okno({krypto:false,dodatki:{indexedDB:db}}).win;
  const first=machine(), second=machine(), codec=first.VildaCrypto, key=codec.generateMasterKeyBytes();
  const account={userId:'fictional-profile',slotId:'a'.repeat(64),assertCurrent(){},masterKey:await codec.importMasterKeyFromBytes(key)};
  const head=n=>({revision:n,etag:String(n).padStart(32,'0'),digest:String(n).padStart(64,'0'),bound:true,coveredThrough:n});
  await first.VildaSyncEpoch.legacyCheckpoint(account,head(1),true);
  const recent=first.VildaSyncEpoch.legacyCheckpoint(account,head(3),false);
  await Promise.allSettled([recent,second.VildaSyncEpoch.legacyCheckpoint(account,head(2),true)]);
  await expect(recent).resolves.toBe(false);
  const reopened=machine().VildaSyncEpoch;
  await expect(reopened.legacyCheckpoint(account,head(2),true)).rejects.toMatchObject({code:'SYNC_EPOCH_ROLLBACK',reason:'older'});
  await expect(reopened.legacyCheckpoint(account,{...head(3),coveredThrough:1},true)).rejects.toMatchObject({code:'SYNC_EPOCH_ROLLBACK',reason:'mismatch'});
  await expect(reopened.legacyCheckpoint(account,head(3),true)).resolves.toBe(true);
  expect(await reopened.read(account)).toEqual({});
  await reopened.forgetUser(account.userId,true);
  expect(await reopened.legacyCheckpoint(account,head(1),false)).toBe(false);
});

it('serializes full merges in separate tabs when Web Locks are unavailable and releases after a failed merge', async () => {
  const indexedDB=utworzIndexedDB(), service=()=>okno({krypto:false,dodatki:{indexedDB}}).win.VildaSyncEpoch;
  let entered, release;
  const firstEntered=new Promise(r=>{entered=r;}), firstReleased=new Promise(r=>{release=r;}), order=[];
  const one=service().withLegacyFullLock(async()=>{order.push(1);entered();await firstReleased;throw Error('fictional merge');});
  await firstEntered; const two=service().withLegacyFullLock(async()=>{order.push(2);});
  await new Promise(resolve => { setTimeout(resolve, 10); });
  expect(order).toEqual([1]);
  release();
  await expect(one).rejects.toThrow('fictional merge'); await two; expect(order).toEqual([1,2]);
});
