import { afterEach, expect, it, vi } from 'vitest';
import { okno, HASLO_A, SKRYPTY_SEJFU } from './sesja-zapisu-uprzaz.mjs';
import { utworzIndexedDB } from '../support/atrapa-indexeddb.mjs';

afterEach(() => vi.unstubAllGlobals());

function machine() {
  return okno({krypto:false,skrypty:[...SKRYPTY_SEJFU,'vilda_sync.js'],dodatki:{
    indexedDB:utworzIndexedDB(),VILDA_SYNC_WORKER_URL:'https://fictional.example.invalid',VILDA_INCR_SYNC:false}}).win;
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
  await expect(reopened.legacyCheckpoint(account,head(2),true)).rejects.toMatchObject({code:'SYNC_EPOCH_ROLLBACK'});
  await expect(reopened.legacyCheckpoint(account,{...head(3),coveredThrough:1},true)).rejects.toMatchObject({code:'SYNC_EPOCH_ROLLBACK'});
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
