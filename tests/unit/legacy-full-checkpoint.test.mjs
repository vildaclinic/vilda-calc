import { afterEach, expect, it, vi } from 'vitest';
import { okno, HASLO_A, SKRYPTY_SEJFU } from './sesja-zapisu-uprzaz.mjs';
import { utworzIndexedDB } from '../support/atrapa-indexeddb.mjs';

afterEach(() => vi.unstubAllGlobals());

it('binds a full snapshot to the account, persists its checkpoint and verifies a first read on another device', async () => {
  const make = () => okno({krypto:false,skrypty:[...SKRYPTY_SEJFU,'vilda_sync.js'],dodatki:{
    indexedDB:utworzIndexedDB(),VILDA_SYNC_WORKER_URL:'https://fictional.example.invalid',VILDA_INCR_SYNC:false}}).win;
  const primary=make(), vault=primary.VildaVault, adapter=vault.createInMemoryAdapter(); vault.setStorageAdapter(adapter);
  const {userId}=await vault.createUser(HASLO_A,{label:'Konto fikcyjne',iterations:1000});
  const material=await vault.getSyncMaterial();
  const {patientId}=await vault.savePatient({name:'Pacjent fikcyjny',user:{age:8,sex:'M',weight:28,height:128}});
  const sha=async data=>Buffer.from(await crypto.subtle.digest('SHA-256',data)).toString('hex');
  let blob=null, stored={revision:0,etag:'none',digest:null,bound:false,coveredThrough:0,registered:false}, previous;
  let commits=0, reads=0, invalidReceipt=false, archivedBytes;
  vi.stubGlobal('fetch',async(url,options)=>{
    const {hostname,pathname,searchParams:params}=new URL(url);
    expect(hostname).toBe('fictional.example.invalid');
    const action=pathname.split('/').pop();
    if(action==='snapshot'){
      expect(options.headers.Authorization).toBe('Bearer '+material.authToken);
      const challenge=params.get('challenge'); expect(challenge).toMatch(/^[a-f0-9]{64}$/);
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
    return Response.json({deltas:[],count:0,headSeq:0});
  });
  expect((await primary.VildaSync.syncPush()).action).toBe('registered');
  expect((await primary.VildaSync.syncPull()).action).toMatch(/up-to-date|merged/);
  const secondary=make(), second=secondary.VildaVault; second.setStorageAdapter(adapter); await second.unlockUser(userId,HASLO_A);
  const merge=vi.spyOn(second,'mergeSyncPayload');
  expect((await secondary.VildaSync.syncPull()).action).toBe('merged');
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
