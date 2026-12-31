import {webcrypto} from 'node:crypto';
import {describe,expect,it,vi} from 'vitest';
import {loadBrowserScript} from '../support/load-browser-script.mjs';

const slot = 'a'.repeat(64), sourceSlot = 'b'.repeat(64), bearer = 'd'.repeat(64);
const hex = data => Buffer.from(data).toString('hex');
const key = () => webcrypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
const locks = {request:(_name,_options,fn) => Promise.resolve().then(fn)};
const checkpoint = (epoch,sequence,digest) => ({protocol:4,slotId:slot,epoch,sequence,digest});
const noCheck = () => {};
async function setup() {
  const syncEncKey = await key();
  const window = {crypto:webcrypto,navigator:{locks},VILDA_SYNC_WORKER_URL:'https://fiction.invalid'};
  const vault = {isUnlocked:() => true,getCurrentUser:() => ({userId:'local-only'}),
    getSyncMaterial:async()=>({slotId:sourceSlot,authToken:'d'.repeat(43)}),
    epochSyncRequired:() => true,exportSyncPayload:vi.fn(async () => ({patients:local})),
    mergeSyncPayload:vi.fn(async payload => { local = [...new Set([...local,...payload.patients])]; return {}; })};
  let saved = {floor:null,applied:null}, local = ['local'], head, bytes;
  const ctx = {slotId:slot,epoch:1,deviceCapability:bearer,syncEncKey,assertCurrent:noCheck,
    readCheckpoint:async () => ({...saved}),
    pinCheckpoint:async next => { saved.floor = next; },
    markApplied:async next => { saved.applied = next; }};
  vault.getEpochSyncContext = async () => ctx;
  window.VildaVault = vault;
  loadBrowserScript('vilda_sync.js',window);
  const api = window.VildaEpochSync;
  async function publish(sequence,patients,epoch=1) {
    const sealed = await api.seal(slot,epoch,sequence,syncEncKey,{patients});
    bytes = sealed.bytes; head = checkpoint(epoch,sequence,sealed.digest);
    return head;
  }
  window.fetch = vi.fn(async (url,options) => {
    const endpoint = new URL(url), query = endpoint.searchParams;
    expect(options.headers.Authorization).toBe('Bearer ' + bearer);
    expect(options.cache).toBe('no-store');
    if (endpoint.pathname.endsWith('/state')) return Response.json({...head,recoveryRecipients:[]});
    if (endpoint.pathname.endsWith('/blob')) {
      expect(query.get('digest')).toBe(head.digest);
      return new Response(bytes);
    }
    expect(endpoint.pathname.endsWith('/commit')).toBe(true);
    expect(query.get('previous')).toBe(head.digest);
    const sequence = Number(query.get('sequence')), digest = query.get('digest');
    expect(sequence).toBe(head.sequence + 1);
    expect(hex(await webcrypto.subtle.digest('SHA-256',options.body))).toBe(digest);
    bytes = options.body; head = checkpoint(1,sequence,digest);
    return Response.json(head);
  });
  return {api,sync:window.VildaSync,window,vault,publish,ctx,local:() => local,saved:() => saved,
    setHead:value => { head=value; },blob:() => bytes,head:() => head};
}
describe('verified full-state transport',() => {
  it('a read-only device reads, but sends nothing until the server allows it',async()=>{
    const d=await setup(), head=await d.publish(1,['remote']);
    const sent=vi.fn(); d.window.VildaSyncIntegration={sendWaitingChanges:sent};
    d.setHead({...head,restrictedUntil:null,readOnly:true});
    await expect(d.sync.syncPush()).rejects.toMatchObject({code:'SYNC_DEVICE_RESTRICTED',httpStatus:423});
    expect(d.local()).toContain('remote'); expect(d.head().sequence).toBe(1);
    expect(d.api.publicationAllowed(d.vault)).toBe(false);
    d.setHead({...head,restrictedUntil:Date.now()+1000});
    expect(sent).not.toHaveBeenCalled();
    await d.sync.syncPull();
    // Also after a reload: an earlier refusal need not be known to this window.
    expect(sent).toHaveBeenCalledTimes(1);
    expect(d.api.publicationAllowed(d.vault)).toBe(true);
    await d.sync.syncPush();
    expect(d.head().sequence).toBe(2);
  });
  it('a device decision names the device, checks the session and explains a refusal',async()=>{
    const d=await setup(); let answer=()=>Response.json({devices:[]}); const asked=[];
    d.ctx.deviceId='e'.repeat(64);
    d.vault.captureSyncOperationSession=()=>1; d.vault.assertSyncOperationSession=vi.fn();
    d.window.fetch=async(url,options)=>{asked.push([new URL(url).pathname.split('/').pop(),options.method,options.body]);return answer();};
    expect(await d.api.recoveryDevices(d.vault)).toEqual({devices:[],currentEpoch:1,ownDevice:'e'.repeat(64)});
    await d.api.objectRecovery(d.vault); await d.api.reviewRecoveryDevice(d.vault,'f'.repeat(64),'remove');
    expect(asked).toEqual([['recovery-devices','GET',undefined],['object-recovery','POST','{}'],['review-recovery-device','POST',JSON.stringify({deviceHash:'f'.repeat(64),decision:'remove'})]]);
    expect(d.vault.assertSyncOperationSession).toHaveBeenCalled();
    answer=()=>Response.json({},{status:423});
    await expect(d.api.objectRecovery(d.vault)).rejects.toMatchObject({code:'SYNC_DEVICE_RESTRICTED'});
  });
  it.each([false,true])('rejects a late V4 read after sync is disabled, then permits an explicit download (poll %s)',async poll=>{
    const d=await setup();
    const head=await d.publish(1,['remote']);
    let enabled=true;
    const fetch=d.window.fetch;
    d.window.fetch=async (...args)=>{
      const result=await fetch(...args);
      if (new URL(args[0]).pathname.endsWith('/blob')) enabled=false;
      return result;
    };
    const options={automaticPullCurrent:()=>enabled};
    if (poll) options.personalEpochPoll=()=>true;
    await expect(d.sync.syncPull(options)).rejects.toMatchObject({code:'SESSION_CHANGED'});
    expect(enabled).toBe(false);
    expect(d.vault.mergeSyncPayload).not.toHaveBeenCalled();
    expect(d.saved().applied).toBeNull();
    expect(d.local()).toEqual(['local']);
    await expect(d.sync.syncPull()).resolves.toMatchObject({action:'merged'});
    expect(d.saved().applied).toEqual({...head,recoveryRecipients:[]});
    expect(d.local()).toEqual(['local','remote']);
  });

  it('pairs overlapping publications with their own outcome before either can acquire the Web Lock',async()=>{
    vi.useFakeTimers();
    try {
      const d=await setup(), starts=[],success=[],errors=[],status=[];
      d.window.document={addEventListener(){},dispatchEvent(event){if(event.type==='vilda:sync-status-changed')status.push(event.detail);}};
      d.window.localStorage={getItem:()=>null,setItem(){}};
      loadBrowserScript('vilda_sync_integration.js',d.window);
      d.sync.onSyncStart(event=>starts.push(event));d.sync.onSyncComplete(event=>success.push(event));d.sync.onSyncError(event=>errors.push(event));
      await d.publish(1,['fictional']);
      let release,entered;
      const paused=new Promise(resolve=>{entered=resolve;}), resume=new Promise(resolve=>{release=resolve;});
      const context=d.vault.getEpochSyncContext;
      d.vault.getEpochSyncContext=async()=>{
        d.vault.getEpochSyncContext=context;
        entered();await resume;throw Object.assign(new Error('temporary failure'),{code:'SYNC_EPOCH_HTTP'});
      };
      const older=d.sync.syncFull();await paused;
      const newer=await d.sync.syncFull();
      release();await expect(older).rejects.toMatchObject({code:'SYNC_EPOCH_HTTP'});
      const writes=starts.filter(event=>event.operation==='full');
      expect(writes).toHaveLength(2);
      const [first,second]=writes.map(event=>event.epochWriteAttempt);
      expect(first).toBeTruthy();expect(second).toBeTruthy();expect(first).not.toBe(second);
      expect(success.find(event=>event.operation==='full')?.epochWriteAttempt).toBe(second);
      expect(newer.push.etag).toBe(d.head().digest);
      expect(errors.find(event=>event.operation==='full')?.epochWriteAttempt).toBe(first);
      expect(status.find(detail=>detail.state==='error')?.epochWriteAttempt).toBe(first);
      expect(Object.keys(writes[0])).toEqual(['operation']);
      expect(success.filter(event=>event.operation==='pull').every(event=>!event.epochWriteAttempt)).toBe(true);
    } finally {vi.useRealTimers();}
  });
  it('merges the live head before exporting a new revision through the normal entry point', async () => {
    const d = await setup();
    await d.publish(1,['remote']);
    const result = await d.sync.syncFull();
    expect(result.pull.action).toBe('merged');
    expect(result.push.etag).toBe(d.head().digest);
    expect(d.local()).toEqual(['local','remote']);
    expect(d.saved().floor).toEqual(d.saved().applied);
    expect(d.vault.mergeSyncPayload).toHaveBeenCalledTimes(1);
    expect((await d.sync.syncPull()).action).toBe('up-to-date');
  });
  it('keeps the previous application checkpoint when local merge fails and retries the pinned head',async () => {
    const d=await setup();
    const first=await d.publish(1,['one']); await d.sync.syncPull();
    const second=await d.publish(2,['two']);
    d.vault.mergeSyncPayload.mockRejectedValueOnce(new Error('locked locally'));
    await expect(d.sync.syncPush()).rejects.toThrow('locked locally');
    expect(d.saved().applied).toMatchObject(first);
    expect(d.saved().floor).toMatchObject(second);
    d.setHead(first);
    await expect(d.sync.syncPull()).rejects.toMatchObject({code:'SYNC_EPOCH_ROLLBACK'});
    d.setHead(second);
    expect((await d.sync.syncPull()).action).toBe('merged');
    expect(d.saved().applied).toMatchObject(second);
  });
  it('ties a verified v4 retry to the preceding pull error without resolving a newer failure',async () => {
    vi.useFakeTimers();
    try {
      const d=await setup(), store=new Map(), events=[];
      d.window.document={addEventListener(){},dispatchEvent(event){events.push(event.detail);}};
      d.window.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v))};
      loadBrowserScript('vilda_sync_integration.js',d.window);
      const errorKey='vilda-sync-last-error-v1:local-only', okKey='vilda-sync-last-pull-ok-v1:local-only';
      const first=await d.publish(1,['one']); await d.sync.syncPull();
      const second=await d.publish(2,['two']); await d.sync.syncPull();
      d.setHead(first);
      await expect(d.sync.syncPull()).rejects.toMatchObject({code:'SYNC_EPOCH_ROLLBACK'});
      const earlier=JSON.parse(store.get(errorKey));
      expect(earlier.pullId).toBeTruthy();
      expect(earlier).not.toHaveProperty('slotId');

      d.setHead(second);
      const fetch=d.window.fetch;
      let release, entered;
      const wait=new Promise(resolve=>{release=resolve;});
      const started=new Promise(resolve=>{entered=resolve;});
      const context=d.vault.getEpochSyncContext;
      d.vault.getEpochSyncContext=async (...args)=>{entered(); await wait; return context(...args);};
      const inFlight=d.sync.syncPull();
      await started;
      d.vault.getEpochSyncContext=context;
      d.window.fetch=async ()=>new Response(null,{status:503});
      await expect(d.sync.syncPull()).rejects.toThrow();
      const newer=JSON.parse(store.get(errorKey));
      expect(newer.pullId).not.toBe(earlier.pullId);

      d.window.fetch=fetch;
      release();
      await expect(inFlight).resolves.toMatchObject({action:'up-to-date'});
      expect(store.has(okKey)).toBe(false);
      expect(events.at(-1)).not.toHaveProperty('resolvedPullError');
      d.window.fetch=fetch;
      await expect(d.sync.syncPull()).resolves.toMatchObject({action:'up-to-date'});
      expect(JSON.parse(store.get(okKey))).toMatchObject({pullId:newer.pullId,errorAt:newer.ts});
      expect(JSON.parse(store.get(errorKey))).toEqual(newer);
      expect(events.at(-1)).toMatchObject({state:'ok',resolvedPullError:true});
      expect(events.at(-1).result).not.toHaveProperty('slotId');
    } finally { vi.useRealTimers(); }
  });
  it('sends billing credentials only on publication and preserves unsent changes after the service declines a write',async()=>{
    const d=await setup(); const remote=await d.publish(1,['remote']);
    const fetch=d.window.fetch;let paid=false,declines=0;
    d.window.fetch=async(url,args)=>{
      expect(url).not.toContain('d'.repeat(43));
      if(new URL(url).pathname.endsWith('/commit')){
        expect(args.redirect).toBe('error');
        expect(args.headers['X-Billing-Slot']).toBe(sourceSlot);expect(args.headers['X-Billing-Token']).toBe('d'.repeat(43));
        if(!paid){declines++;return Response.json({error:{code:'pro_required'}},{status:402});}
      }else{expect(args.headers).not.toHaveProperty('X-Billing-Slot');expect(args.headers).not.toHaveProperty('X-Billing-Token');}
      return fetch(url,args);
    };
    await expect(d.sync.syncPull()).resolves.toMatchObject({action:'merged'});
    await expect(d.sync.syncPush()).rejects.toMatchObject({code:'PRO_REQUIRED',httpStatus:402});
    expect(d.head()).toEqual(remote);expect(d.local()).toEqual(['local','remote']);expect(declines).toBe(1);
    paid=true;await expect(d.sync.syncPush()).resolves.toMatchObject({action:'uploaded'});
    expect(d.head().sequence).toBe(remote.sequence+1);
  });
  it('rejects equal-sequence divergence and authenticated ciphertext bound to another sequence',async () => {
    const d=await setup(), first=await d.publish(4,['remote']);
    await d.sync.syncPull();
    d.setHead({...first,digest:'8'.repeat(64)});
    await expect(d.sync.syncPush()).rejects.toMatchObject({code:'SYNC_EPOCH_ROLLBACK'});
    d.setHead({...first,sequence:5});
    await expect(d.sync.syncPull()).rejects.toBeDefined();
    expect(d.vault.mergeSyncPayload).toHaveBeenCalledTimes(1);
    expect(d.saved().applied).toMatchObject(first);
  });
  it('re-reads and merges the newest version after a competing commit',async () => {
    const d=await setup();
    await d.publish(1,['one']);
    const normal=d.window.fetch;
    let conflict=true;
    d.window.fetch=async (url,args) => {
      if (url.includes('/commit?') && conflict) {
        conflict=false; await d.publish(2,['two']); return new Response(null,{status:409});
      }
      return normal(url,args);
    };
    expect((await d.sync.syncPush()).action).toBe('uploaded');
    expect(d.local()).toEqual(['local','one','two']);
    expect(d.saved().applied.sequence).toBe(3);
  });
  it.each([false,true])('rotates a current device and retains recovery passkeys only on explicit choice (%s)',async keep => {
    const d=await setup(), {api,vault,ctx}=d;
    const old=await d.publish(5,['existing']), newCapability='9'.repeat(64), newKey=await key();
    const oldHead={...old,recoveryRecipients:[{deviceHash:'1'.repeat(64),recoveryPublicKey:'test-public'}]};
    let staged=null, head=null, preparations=0;
    const draft={slotId:slot,previousEpoch:1,epoch:2,previousDeviceCapability:bearer,
      deviceCapability:newCapability,deviceHash:'1'.repeat(64),recoveryHash:'2'.repeat(64),
      recoveryCapsule:'synthetic',syncEncKey:newKey,operationId:'7'.repeat(64),assertCurrent:noCheck,
      readSubmission:()=>staged,stageSubmission:async value=>{ staged=value; return value; },
      prepareRecipients:vi.fn(async entries=>entries.map(entry=>({...entry,recoveryCapsule:'test-capsule'}))),
      commit:async accepted=>{expect(accepted).toMatchObject(head);}};
    vault.getSyncMaterial=async()=>({slotId:sourceSlot,authToken:'d'.repeat(43)});
    vault.getSyncEpochStatus=async()=>({active:true,pending:true,started:false});
    vault.beginSyncEpochTransition=async()=>draft;
    vault.getEpochSyncContext=async()=>head ? {...ctx,epoch:2,deviceCapability:newCapability,syncEncKey:newKey} : ctx;
    const normal=d.window.fetch;
    d.window.fetch=async (url,args)=>{
      const u=new URL(url);
      if(u.pathname.endsWith('/state')) return Response.json(head || oldHead);
      if(u.pathname.endsWith('/prepare-recovery')){
        expect(args.headers.Authorization).toBe('Bearer '+bearer);
        expect(JSON.parse(args.body)).toMatchObject({epoch:2,keepRecoveryPasskeys:true,op:draft.operationId,recipients:[{recoveryCapsule:'test-capsule'}]});
        preparations++;return Response.json(old);
      }
      if(u.pathname.endsWith('/rotate')){
        expect(args.headers.Authorization).toBe('Bearer '+bearer);
        expect(args.redirect).toBe('error');
        expect(args.headers['X-Billing-Slot']).toBe(sourceSlot);expect(args.headers['X-Billing-Token']).toBe('d'.repeat(43));
        expect(u.searchParams.get('previous')).toBe(old.digest);
        expect(u.searchParams.get('keepRecoveryPasskeys')).toBe(keep ? '1' : null);
        head=checkpoint(2,6,u.searchParams.get('digest'));
        return Response.json(head);
      }
      return normal(url,args);
    };
    await expect(api.activate(vault,'pw','code',noCheck,keep ? {keepRecoveryPasskeys:true} : {})).resolves.toMatchObject({action:'rotated'});
    expect(preparations).toBe(keep ? 1 : 0);
    expect(draft.prepareRecipients).toHaveBeenCalledTimes(keep ? 1 : 0);
  });
  // P-ZMIANA-KODU: only a change that surely did not happen is taken back; `unsent` tells whether anything left the device.
  it.each([
    ['a refusal',{post:507},[false],null],
    ['a conflict with another device',{post:409},[false],null],
    ['a refusal that names its reason',{post:503,code:'archive_unavailable'},[false],null],
    ['a refusal for maintenance',{post:503,code:'quota_freeze'},[false],null],
    ['an unclear answer',{post:503},[],null],
    ['a lost answer',{post:0},[],null],
    ['an accepted change whose confirmation is refused',{post:200,confirm:429},[],null],
    ['a refusal after an earlier request of the same change arrived',{post:409,arrived:true},[],'rotated'],
    ['a refusal without an answer about the new code',{post:409,confirm:503},[],null],
    ['records that cannot be packed',{unpacked:true},[true],null]
  ])('settles a started code change after %s',async (_name,plan,released,action)=>{
    const d=await setup(), {api,vault,ctx}=d, old=await d.publish(5,['existing']);
    const newCapability='9'.repeat(64), newKey=await key(), oldHead={...old,recoveryRecipients:[]};
    let staged=null, head=null, committed=false;
    const retryRotation=vi.fn(async()=>{});
    const draft={slotId:slot,previousEpoch:1,epoch:2,previousDeviceCapability:bearer,deviceCapability:newCapability,deviceHash:'1'.repeat(64),
      recoveryHash:'2'.repeat(64),recoveryCapsule:'synthetic',syncEncKey:newKey,operationId:'7'.repeat(64),assertCurrent:noCheck,retryRotation,
      readSubmission:()=>staged,stageSubmission:async value=>{staged=value;return value;},commit:async()=>{committed=true;}};
    vault.getSyncMaterial=async()=>({slotId:sourceSlot,authToken:'d'.repeat(43)});
    vault.getSyncEpochStatus=async()=>({active:true,pending:true,started:false});
    vault.beginSyncEpochTransition=async()=>{ if(plan.unpacked) vault.exportSyncPayload=async()=>{throw new Error('unpacked');}; return draft; };
    vault.getEpochSyncContext=async()=>committed ? {...ctx,epoch:2,deviceCapability:newCapability,syncEncKey:newKey} : ctx;
    const normal=d.window.fetch;
    d.window.fetch=async (url,args)=>{
      const u=new URL(url);
      if(u.pathname.endsWith('/state')) {
        if(args.headers.Authorization==='Bearer '+bearer) return head ? new Response(null,{status:401}) : Response.json(oldHead);
        if(plan.confirm) return new Response(null,{status:plan.confirm});
        return head ? Response.json(head) : new Response(null,{status:401});
      }
      if(u.pathname.endsWith('/rotate')) {
        if(plan.post===0) throw new TypeError('lost');
        if(plan.post===200 || plan.arrived) head=checkpoint(2,6,u.searchParams.get('digest'));
        return plan.post===200 ? Response.json(head) : Response.json(plan.code ? {error:{code:plan.code}} : {},{status:plan.post});
      }
      return normal(url,args);
    };
    const result=api.activate(vault,'pw','code',noCheck,{});
    if(action) await expect(result).resolves.toMatchObject({action}); else await expect(result).rejects.toThrow();
    expect(retryRotation.mock.calls.map(([unsent])=>unsent)).toEqual(released);
    expect(committed).toBe(action==='rotated');
  });
  it('requires recovery before further network access from a migrated device with no current proof',async()=>{
    const d=await setup(); d.vault.getEpochSyncContext=async()=>null;
    await expect(d.sync.syncPush()).rejects.toMatchObject({code:'REPAIR_REQUIRED'});
    expect(d.window.fetch).not.toHaveBeenCalled();
    d.vault.prepareSyncEpoch=vi.fn();
    await expect(d.sync.revokeAllDevices('pw')).rejects.toMatchObject({code:'SYNC_EPOCH_CONFIRMATION_REQUIRED'});
    expect(d.window.fetch).not.toHaveBeenCalled();
  });
  it('erases only the confirmed epoch and resumes a lost deletion acknowledgement',async()=>{
    const d=await setup();
    await d.publish(2,['local']); await d.sync.syncPull();
    d.vault.getSyncEpochStatus=async()=>({active:true});
    d.ctx.markErased=vi.fn();
    const normal=d.window.fetch;
    let erased=false, eraseRequests=0;
    d.window.fetch=async (url,args)=>{
      if(url.includes('/erase?')){
        expect(new URL(url).searchParams.get('digest')).toBe(d.head().digest);
        expect(args.method).toBe('POST');
        eraseRequests++; if(erased)return Response.json({erased:true}); erased=true; throw new Error('dropped acknowledgement');
      }
      if(erased) return Response.json({error:{code:'slot_erased'}},{status:410});
      return normal(url,args);
    };
    await expect(d.sync.deleteSyncSlot()).rejects.toThrow('dropped acknowledgement');
    expect(d.ctx.markErased).not.toHaveBeenCalled();
    await expect(d.sync.deleteSyncSlot()).resolves.toMatchObject({action:'deleted'});
    expect(eraseRequests).toBe(2);expect(d.ctx.markErased).toHaveBeenCalledOnce();
    expect(d.local()).toEqual(['local']);
  });
  it('signals relinking only when the rejected device is still current',async()=>{
    const d=await setup();
    d.window.CustomEvent=class { constructor(type,{detail}){this.type=type;this.detail=detail;} };
    d.window.document={dispatchEvent:vi.fn()};
    d.vault.markSyncRelinkRequired=vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    d.window.fetch=async()=>new Response(null,{status:401});
    await expect(d.sync.syncPull()).rejects.toMatchObject({code:'REPAIR_REQUIRED'});
    expect(d.window.document.dispatchEvent).not.toHaveBeenCalled();
    await expect(d.sync.syncPull()).rejects.toMatchObject({code:'REPAIR_REQUIRED'});
    const tag=hex(await webcrypto.subtle.digest('SHA-256',new TextEncoder().encode(bearer)));
    expect(d.vault.markSyncRelinkRequired).toHaveBeenLastCalledWith('local-only',tag);
    expect(d.window.document.dispatchEvent).toHaveBeenCalledWith(expect.objectContaining({type:'vilda:sync-relink-required',detail:{userId:'local-only'}}));
  });
  it('turns the legacy 426 response into a device-bound relink notification in the original session',async()=>{
    const d=await setup();
    let required=false;
    d.vault.epochSyncRequired=()=>required;
    d.vault.requireSyncEpoch=vi.fn(async()=>{required=true;});
    d.vault.getSyncMaterial=async()=>({slotId:sourceSlot,authToken:'d'.repeat(43)});
    d.vault.markSyncRelinkRequired=vi.fn(async()=>true);
    d.window.CustomEvent=class { constructor(type,{detail}){this.type=type;this.detail=detail;} };
    d.window.document={dispatchEvent:vi.fn()};
    const original=globalThis.fetch;
    try {
      globalThis.fetch=vi.fn(async()=>new Response(null,{status:426}));
      await expect(d.sync.syncPull()).rejects.toMatchObject({code:'REPAIR_REQUIRED'});
      expect(d.vault.markSyncRelinkRequired).toHaveBeenCalledWith('local-only','legacy');
      expect(d.window.document.dispatchEvent).toHaveBeenCalledWith(expect.objectContaining({type:'vilda:sync-relink-required'}));
    } finally { globalThis.fetch=original; }
  });
  it('stops the clinical full-state request when the vault changes its selected authority during export',async()=>{
    const d=await setup();
    await d.publish(1,['remote']);
    let selected='legacy';
    d.vault.selectPatientClinicalRoute=()=>({mode:selected,writeAvailable:false});
    d.vault.exportSyncPayload.mockImplementationOnce(async()=>{selected='protected-workspace';return {patients:['local']};});
    await expect(d.sync.syncPush()).rejects.toMatchObject({patientClinicalUnavailable:true});
    expect(d.window.fetch.mock.calls.some(([url])=>url.includes('/commit?'))).toBe(false);
  });
  it('creates a new line only after preserving the old journal and confirming recovery, and resumes retirement after a concurrent source edit',async () => {
    const d=await setup(), {api,vault,ctx}=d;
    const source={slotId:sourceSlot,authToken:'d'.repeat(43),syncEncKey:await key()};
    const draft={slotId:slot,sourceSlotId:sourceSlot,deviceCapability:bearer,creationSeed:'4'.repeat(64),epoch:1,
      previousEpoch:0,deviceHash:'5'.repeat(64),operationId:'6'.repeat(64),recoveryHash:'7'.repeat(64),
      recoveryCapsule:'synthetic',syncEncKey:ctx.syncEncKey,assertCurrent:noCheck,
      readSubmission:()=>staged,stageSubmission:async value=>{ staged=value; return value; },
      commit:async head=>{ ctx.retirement={sourceSlotId:sourceSlot,sourceHead:staged.sourceHead,sourceEtag:staged.sourceEtag}; await ctx.pinCheckpoint(head); }};
    const net=d.window.fetch;
    let staged=null, sourceHead=1, oldest=1, pageOldest=1, retired=false;
    const send=(payload,status=200)=>Response.json(payload,{status});
    vault.getSyncEpochStatus=async()=>({active:!!ctx.retirement,pending:!ctx.retirement,retirementPending:!!ctx.retirement,started:false});
    vault.getSyncMaterial=async()=>source;
    vault.beginSyncEpochTransition=async (_password,code)=>{ if(code!=='confirmed') throw new Error('confirm'); return draft; };
    const eventId = seq => '00000000-0000-4000-8000-' + String(seq).padStart(12,'0');
    const importSourceEvent = vi.fn(async (event,expected) => {
      expect(expected).toEqual({slotId:sourceSlot,epoch:0,eid:eventId(event.seq)});
      await vault.mergeSyncPayload({patients:['s' + event.seq]});
      return {status:'applied'};
    });
    draft.applyLegacySourceEvent = importSourceEvent;
    ctx.applyLegacySourceEvent = importSourceEvent;
    ctx.setRetirementSource=async next=>{ctx.retirement={...ctx.retirement,...next};};
    ctx.finishRetirement=async()=>{ctx.retirement=null;};
    api.configure({base:()=> 'https://fiction.invalid',pack:async p=>p,unpack:async p=>p,merged:noCheck,guardSource:async()=>noCheck,allowSourcePage:page=>page.oldestSeq===1 && page.format==='sql',localSource:()=>({localEtag:null,localHead:0})});
    d.window.fetch=async (url,options)=>{
      const u=new URL(url), q=u.searchParams;
      if(u.pathname.includes(sourceSlot)){
        expect(options.headers.Authorization).toBe('Bearer '+source.authToken);
        if(u.pathname.endsWith('/state')) return send({protocol:4,slotId:sourceSlot,epoch:0,sequence:0,digest:null,legacyHead:sourceHead,legacyBlobSequence:0,legacyOldestSequence:oldest,legacyEtag:'none'});
        if(u.pathname.endsWith('/changes')) return send({format:'sql',oldestSeq:pageOldest,headSeq:sourceHead,deltas:Array.from({length:sourceHead},(_,i)=>({seq:i+1,eid:eventId(i+1),payload:{seq:i+1}})).filter(row=>row.seq>Number(q.get('since')))});
        if(sourceHead===1){sourceHead=2;return new Response(null,{status:409});}
        if(q.get('head')!=='2')return new Response(null,{status:409});retired=true;return send({retired:true});
      }
      if(u.pathname.endsWith('/create')){
        expect(options.headers.Authorization).toBe('Bearer '+draft.creationSeed);
        expect(options.redirect).toBe('error');
        expect(options.headers['X-Billing-Slot']).toBe(source.slotId);expect(options.headers['X-Billing-Token']).toBe(source.authToken);
        expect(options.headers['X-Recovery-Hash']).toBe(draft.recoveryHash);
        d.setHead(checkpoint(1,1,q.get('digest')));
        return send(d.head());
      }
      if(u.pathname.endsWith('/blob')) return new Response(staged.bytes);
      return net(url,options);
    };
    await expect(api.activate(vault,'synthetic','confirmed',noCheck)).rejects.toMatchObject({code:'SYNC_EPOCH_SOURCE_REVIEW'});
    expect(staged).toBeNull();
    const reviewed = await api.review(vault,noCheck);
    expect(reviewed).toMatchObject({requiresReview:true,deltaCount:1});
    // A re-registered or legacy-only channel must wait for a verified full
    // snapshot even if a local UI already displayed the same remote head.
    for (const [headFloor,pageFloor] of [[2,2],[1,2],[1,undefined]]) {
      oldest=headFloor; pageOldest=pageFloor;
      await expect(api.activate(vault,'synthetic','confirmed',noCheck,{reviewedSource:reviewed})).rejects.toMatchObject({code:'SYNC_EPOCH_SOURCE_INCOMPLETE'});
      expect(importSourceEvent).not.toHaveBeenCalled(); expect(staged).toBeNull();
    }
    oldest=1; pageOldest=1;
    await expect(api.activate(vault,'synthetic','missing',noCheck,{reviewedSource:reviewed})).rejects.toThrow('confirm');
    expect(staged).toBeNull();
    await expect(api.activate(vault,'synthetic','confirmed',noCheck,{reviewedSource:reviewed})).rejects.toMatchObject({code:'SYNC_EPOCH_SOURCE_REVIEW'});
    expect(retired).toBe(false); expect(d.local()).toEqual(['local','s1']);
    await expect(api.run(vault,'pull',noCheck)).rejects.toMatchObject({code:'SYNC_EPOCH_SOURCE_REVIEW'});
    expect(d.local()).toEqual(['local','s1']);
    await expect(api.activate(vault,'synthetic','confirmed',noCheck,{reviewedSource:await api.review(vault,noCheck)})).resolves.toMatchObject({action:'activated'});
    expect(retired).toBe(true);expect(d.local()).toEqual(['local','s1','s2']);
    expect(d.head().sequence).toBe(2);expect(ctx.retirement).toBeNull();
    expect(importSourceEvent.mock.calls.map(([event])=>event.seq)).toEqual([1,2]);
  });
});
