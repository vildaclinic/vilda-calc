/* Local device authorization for full-state sync. This database is deliberately
 * outside account backup and synchronization. Each row is sealed under the
 * local vault key and bound to its account, slot and CAS revision. */
(function (root) {
  'use strict';
  if (!root || root.VildaSyncEpoch) return;
  const encoder = new TextEncoder(), decoder = new TextDecoder('utf-8', { fatal: true });
  const hexPattern = /^[a-f0-9]{64}$/;
  let database;
  const ephemeral = new Map();

  function fail(code, message) { const error = new Error(message); error.code = code; throw error; }
  function ensure(value, code = 'SYNC_EPOCH_INVALID') {
    if (!value) fail(code, 'Nie udało się potwierdzić danych synchronizacji. Użyj aktualnego kodu odzyskiwania lub QR.');
  }
  const bytes = value => new Uint8Array(value);
  const random = size => root.crypto.getRandomValues(new Uint8Array(size));
  const hex = data => Array.from(data, byte => byte.toString(16).padStart(2, '0')).join('');
  function unhex(text) { ensure(typeof text === 'string' && hexPattern.test(text)); return Uint8Array.from(text.match(/../g), pair => parseInt(pair,16)); }
  function base64(data) { return root.VildaCrypto.bytesToBase64url(data); }
  function unbase64(value) {
    ensure(typeof value === 'string' && value.length < 4096 && /^[A-Za-z0-9_-]+$/.test(value));
    const data = root.VildaCrypto.base64urlToBytes(value);
    ensure(base64(data) === value);
    return data;
  }
  function digest(text) { return root.crypto.subtle.digest('SHA-256',encoder.encode(text)).then(data => hex(bytes(data))); }
  function open() {
    if (!database) database = new Promise((resolve,reject) => {
      if (!root.indexedDB) { reject(new Error('Do bezpiecznej synchronizacji potrzebna jest lokalna baza IndexedDB.')); return; }
      const req = root.indexedDB.open('vilda-device-sync-v4', 1);
      req.onupgradeneeded = () => { req.result.createObjectStore('grants'); req.result.createObjectStore('submissions'); };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => { db.close(); database = null; };
        resolve(db);
      };
      req.onerror = () => reject(req.error);
    }).catch(err => { database = null; throw err; });
    return database;
  }
  function registryKey(account) { return JSON.stringify(account.legacyFull ? [account.slotId,account.userId,'legacy-full'] : [account.slotId,account.userId]); }
  async function mayHaveDevice(ephemeralMode,userId) {
    if(ephemeralMode) {
      for(let index=0;index<root.sessionStorage.length;index++) {
        const key=root.sessionStorage.key(index);
        if(typeof key==='string' && key.startsWith('vilda-device-v4:') && isProfileKey(key.slice('vilda-device-v4:'.length),userId)) return true;
      }
      return false;
    }
    if(!root.indexedDB) return false;
    if(database || typeof root.indexedDB.databases!=='function') return true;
    return (await root.indexedDB.databases()).some(db=>db.name==='vilda-device-sync-v4');
  }
  async function row(account, store = 'grants') {
    account.assertCurrent();
    const id = registryKey(account);
    if (account.ephemeral) {
      if(store==='submissions') return ephemeral.get(store+id) || null;
      const serialized=root.sessionStorage.getItem('vilda-device-v4:'+id);
      if(!serialized) return null;
      const {version,iv,data}=JSON.parse(serialized);
      return {version,iv:unbase64(iv),data:root.VildaCrypto.base64urlToBytes(data)};
    }
    const db = await open(); account.assertCurrent();
    return new Promise((resolve,reject) => {
      const req = db.transaction(store).objectStore(store).get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }
  async function compareAndSwap(account, version, record, clearOperation) {
    const id = registryKey(account);
    if (account.ephemeral) {
      account.assertCurrent();
      const location='vilda-device-v4:'+id, previous=root.sessionStorage.getItem(location);
      if ((previous ? JSON.parse(previous).version : 0) !== version) return false;
      root.sessionStorage.setItem(location,JSON.stringify({version:record.version,iv:base64(record.iv),data:base64(bytes(record.data))}));
      if(clearOperation && ephemeral.get('submissions'+id)?.operationId===clearOperation) ephemeral.delete('submissions'+id);
      return true;
    }
    const db = await open(); account.assertCurrent();
    return new Promise((resolve,reject) => {
      const tx = db.transaction(clearOperation ? ['grants','submissions'] : 'grants','readwrite'), store = tx.objectStore('grants'), read = store.get(id);
      let matched = false;
      read.onsuccess = () => {
        try {
          account.assertCurrent();
          matched = (read.result?.version || 0) === version;
          if (matched) {
            store.put(record,id);
            if(clearOperation) {
              const submissions=tx.objectStore('submissions'), prior=submissions.get(id);
              prior.onsuccess=()=>{if(prior.result?.operationId===clearOperation) submissions.delete(id);};
            }
          }
        } catch { tx.abort(); }
      };
      tx.oncomplete = () => resolve(matched);
      tx.onerror = tx.onabort = () => reject(tx.error || new Error('Zapis urządzenia przerwany.'));
    });
  }
  function localAad(account,version) { return encoder.encode(JSON.stringify([account.legacyFull ? 'vilda-sync-legacy-full' : 'vilda-sync-device',4,account.slotId,account.userId,version])); }
  async function unpack(account,stored) {
    if (!stored) return {};
    ensure(Number.isSafeInteger(stored.version) && stored.version > 0);
    const plain = bytes(await root.crypto.subtle.decrypt({name:'AES-GCM',iv:stored.iv,additionalData:localAad(account,stored.version)},account.masterKey,stored.data));
    try { return JSON.parse(decoder.decode(plain)); } finally { plain.fill(0); }
  }
  async function read(account) {
    const state = await unpack(account,await row(account));
    account.assertCurrent();
    return state;
  }
  async function mutate(account,fn) {
    for (let attempt=0;attempt<8;attempt++) {
      const stored = await row(account), state = await unpack(account,stored);
      account.assertCurrent();
      const next = fn(state);
      if (!next) return state;
      const version=(stored?.version || 0)+1, iv=random(12), plain=encoder.encode(JSON.stringify(next));
      let data;
      try { data=await root.crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:localAad(account,version)},account.masterKey,plain); }
      finally { plain.fill(0); }
      account.assertCurrent();
      if (await compareAndSwap(account,version-1,{version,iv,data,pending:next.draft?.started ? next.draft.operationId : null},next.draft ? null : next.active?.lastOperation)) { account.assertCurrent(); return next; }
    }
    fail('SYNC_EPOCH_CONFLICT','To urządzenie zmieniło stan w innej karcie. Ponów operację.');
  }
  function rejectCheckpoint(older) {
    const message = older
      ? 'Urządzenie otrzymało starszą wersję danych synchronizacji. W Ustawieniach wybierz „Pobierz z serwera”. Jeśli błąd się powtórzy, skontaktuj się z pomocą.'
      : 'Synchronizacja wstrzymana. Wersja danych z serwera nie zgadza się z wersją potwierdzoną na tym urządzeniu. Jeśli komunikat się powtarza, skontaktuj się z pomocą.';
    throw Object.assign(new Error(message), {code:'SYNC_EPOCH_ROLLBACK', reason:older ? 'older' : 'mismatch'});
  }
  async function legacyCheckpoint(account,head,applied) {
    const state=await mutate({...account,legacyFull:true},s=>{
      const prior=s.legacyFull;
      if (prior && !(head.revision>prior.revision || (head.revision===prior.revision &&
        head.digest===prior.digest && head.etag===prior.etag && head.bound===prior.bound &&
        head.coveredThrough===prior.coveredThrough))) rejectCheckpoint(head.revision<prior.revision);
      if (prior?.revision===head.revision && (!applied || prior.applied)) return null;
      return {...s,legacyFull:{revision:head.revision,digest:head.digest,etag:head.etag,bound:head.bound,coveredThrough:head.coveredThrough,applied:applied===true}};
    });
    return state.legacyFull.applied;
  }
  // Older browsers may deny Web Locks while allowing IndexedDB. Only the
  // connection that upgraded this empty database owns the lock. A later
  // upgrade is blocked until that connection closes, also on tab termination.
  async function withLegacyFullLock(job) {
    const name='vilda-full-state-merge-lock';
    function connect(version) {
      return new Promise((resolve,reject)=>{
        const request=version===undefined ? root.indexedDB.open(name) : root.indexedDB.open(name,version);
        let upgraded=false;
        request.onupgradeneeded=()=>{upgraded=true;};
        request.onsuccess=()=>resolve({db:request.result,upgraded});
        request.onerror=()=>reject(request.error);
      });
    }
    for (;;) {
      const current=await connect(), version=current.db.version+1; current.db.close();
      let next;
      try { next=await connect(version); }
      catch (error) { if (error?.name==='VersionError') continue; throw error; }
      try { if (next.upgraded) return await job(); } finally { next.db.close(); }
    }
  }
  function headOf(slotId, epoch, head) {
    ensure(head && head.slotId===slotId && head.epoch===epoch && Number.isSafeInteger(head.sequence) && head.sequence>=1 && hexPattern.test(head.digest));
    return {slotId,epoch,sequence:head.sequence,digest:head.digest};
  }
  function checkFloor(old,head) {
    if (!old) return;
    if (old.epoch===head.epoch && (head.sequence>old.sequence || (head.sequence===old.sequence && head.digest===old.digest))) return;
    rejectCheckpoint(old.epoch===head.epoch && head.sequence<old.sequence);
  }
  function parseCode(code) {
    const match = typeof code==='string' && /^vsr4\.([a-f0-9]{64})\.([A-Za-z0-9_-]{43})$/.exec(code.trim());
    ensure(match,'SYNC_RECOVERY_INVALID');
    const secret=unbase64(match[2]); ensure(secret.length===32);
    return {slotId:match[1],secret};
  }
  async function recoveryKeys(slotId,secret) {
    const subtle=root.crypto.subtle, material=await subtle.importKey('raw',secret,'HKDF',false,['deriveBits','deriveKey']);
    const params=use=>({name:'HKDF',hash:'SHA-256',salt:unhex(slotId),info:encoder.encode('vilda-sync-v4/recovery/'+use)});
    const capability=hex(bytes(await subtle.deriveBits(params('auth'),material,256)));
    const key=await subtle.deriveKey(params('capsule'),material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
    return {capability,key};
  }
  const capsuleAad = (slot,epoch) => encoder.encode(JSON.stringify(['vilda-sync-recovery',4,slot,epoch]));
  async function newDraft(account, previous) {
    const epoch=(previous?.epoch || 0)+1;
    const creationSeed=previous ? null : hex(random(32));
    const slotId=previous?.slotId || await digest('vilda-sync-v4/new-slot\u0000'+creationSeed);
    const recoverySecret=random(32), recoveryCode='vsr4.'+slotId+'.'+base64(recoverySecret);
    const keys=await recoveryKeys(slotId,recoverySecret); recoverySecret.fill(0);
    const epochKey=random(32), plain=new Uint8Array(96), iv=random(12);
    plain.set(account.dek); plain.set(account.sis,32); plain.set(epochKey,64);
    let sealed;
    try { sealed=bytes(await root.crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:capsuleAad(slotId,epoch)},keys.key,plain)); }
    finally { plain.fill(0); }
    const capsule=new Uint8Array(iv.length+sealed.length); capsule.set(iv); capsule.set(sealed,iv.length);
    const deviceCapability=hex(random(32)), operationId=hex(random(32));
    return {slotId,sourceSlotId:account.slotId,creationSeed,epoch, epochKey:base64(epochKey), recoveryCode, recoveryHash:await digest(keys.capability),
      recoveryCapsule:base64(capsule), deviceCapability, deviceHash:await digest(deviceCapability), operationId, started:false};
  }
  async function prepare(account) {
    let state=await read(account);
    if (state.draft) return state.draft;
    const draft=await newDraft(account,state.active);
    draft.sourceRetired=!!state.erased;
    state=await mutate(account,s=>s.draft ? null : ((s.active?.epoch||0)+1===draft.epoch ? {...s,draft} : fail('SYNC_EPOCH_CONFLICT','Ponów przygotowanie w bieżącym stanie.')));
    return state.draft;
  }
  // `keep`: the doctor's choice about access keys. It survives an interrupted change, so finishing it later asks nothing again.
  async function begin(account,code,keep) {
    const state=await mutate(account,s=>{
      ensure(typeof code==='string' && s.draft && s.draft.recoveryCode===code.trim(),'SYNC_RECOVERY_CONFIRM');
      return s.draft.started ? null : {...s,draft:{...s.draft,started:true,...(typeof keep==='boolean' && {keepRecoveryPasskeys:keep})}};
    });
    return state;
  }
  function activeFields(record) {
    return {slotId:record.slotId,epoch:record.epoch,epochKey:record.epochKey,deviceCapability:record.deviceCapability,deviceHash:record.deviceHash};
  }
  async function commit(account, operationId,head,submission) {
    return mutate(account,s=>{
      if (!s.draft && s.active?.lastOperation===operationId) return null;
      ensure(s.draft?.operationId===operationId && s.draft.started);
      const floor=headOf(s.draft.slotId,s.draft.epoch,head);
      ensure(submission && (head.sequence>submission.sequence || (submission.digest===head.digest && submission.sequence===head.sequence)),'SYNC_EPOCH_SUBMISSION_MISMATCH');
      const retirement=s.draft.epoch===1 && !s.draft.sourceRetired ? {sourceSlotId:account.slotId,sourceEtag:submission.sourceEtag,sourceHead:submission.sourceHead} : null;
      // The digest lets this device check a written copy of the code without asking the server.
      return {active:{...activeFields(s.draft),recoveryHash:s.draft.recoveryHash,lastOperation:operationId,floor,applied:null,retirement}};
    });
  }
  async function checkpoint(account,epoch,input,applied) {
    const s=await mutate(account,state=>{
      ensure(!state.draft?.started && state.active?.epoch===epoch,'SYNC_EPOCH_CHANGED');
      const head=headOf(state.active.slotId,epoch,input);
      checkFloor(state.active.floor,head);
      if (applied) ensure(state.active.floor && state.active.floor.sequence===head.sequence && state.active.floor.digest===head.digest);
      const updated={...state.active,floor:head};
      if (applied) updated.applied=head;
      return {...state,active:updated};
    });
    return {floor:s.active.floor,applied:s.active.applied};
  }
  async function install(account, grant) {
    const head=headOf(grant.slotId,grant.epoch,grant);
    ensure(hexPattern.test(grant.slotId));
    ensure(hexPattern.test(grant.deviceCapability) && grant.epochKey?.length===32);
    const record={slotId:grant.slotId,epoch:grant.epoch,epochKey:base64(grant.epochKey),deviceCapability:grant.deviceCapability,
      deviceHash:await digest(grant.deviceCapability),floor:head,applied:null};
    await mutate(account,s=>{
      if (s.active) {
        ensure(s.active.slotId===grant.slotId && s.active.epoch<=record.epoch,'SYNC_EPOCH_ROLLBACK');
        if (s.active.epoch===record.epoch) {
          checkFloor(s.active.floor,head);
          if (s.active.recoveryHash) record.recoveryHash=s.active.recoveryHash;
        }
      }
      // A device linked again still owes the old line its last merge and closing.
      return {active:s.active?.retirement ? {...record,retirement:s.active.retirement} : record};
    });
  }
  async function markErased(account,grant) {
    return mutate(account,state=>{
      if(state.erased) return null;
      ensure(state.active?.deviceHash===grant.deviceHash && state.active?.slotId===grant.slotId && state.active?.epoch===grant.epoch,'SYNC_EPOCH_CHANGED');
      return {erased:true};
    });
  }
  async function retryRotation(account,draft) {
    const nextOperation=hex(random(32));
    return mutate(account,s=>{
      ensure(draft.epoch>1 && s.active?.epoch===draft.epoch-1 && s.draft?.operationId===draft.operationId,'SYNC_EPOCH_CHANGED');
      return {...s,draft:{...s.draft,started:false,operationId:nextOperation}};
    });
  }
  async function retirement(account,grant,value) {
    return mutate(account,state=>{
      ensure(state.active?.deviceHash===grant.deviceHash && state.active?.epoch===grant.epoch,'SYNC_EPOCH_CHANGED');
      if(!state.active.retirement) return null;
      return {...state,active:{...state.active,retirement:value ? {...state.active.retirement,...value} : null}};
    });
  }
  async function submission(account,operationId,candidate) {
    const key=registryKey(account), existing=await row(account,'submissions'); account.assertCurrent();
    if(existing?.operationId===operationId) return existing.value;
    if(!candidate) return null;
    ensure(candidate.bytes instanceof Uint8Array && Number.isSafeInteger(candidate.sequence) && candidate.sequence>=1 && hexPattern.test(candidate.digest));
    const record={operationId,value:candidate};
    if(account.ephemeral) { ephemeral.set('submissions'+key,record); return candidate; }
    const db=await open(); account.assertCurrent();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(['grants','submissions'],'readwrite'), store=tx.objectStore('submissions'), get=store.get(key);
      let value;
      const grant=tx.objectStore('grants').get(key);
      get.onsuccess=()=>{
        try {
          account.assertCurrent();
          if(get.result?.operationId===operationId) value=get.result.value;
          else {
            grant.onsuccess=()=>{
              if(grant.result?.pending!==operationId) { tx.abort(); return; }
              store.put(record,key); value=candidate;
            };
          }
        } catch { tx.abort(); }
      };
      tx.oncomplete=()=>resolve(value);
      tx.onerror=tx.onabort=()=>reject(tx.error || new Error('Zapis zaszyfrowanej wysyłki został przerwany.'));
    });
  }
  function isProfileKey(key,userId,legacy=false) {
    if(typeof key!=='string') return false;
    try { const tuple=JSON.parse(key); return Array.isArray(tuple) && (legacy ? tuple.length===3 && tuple[2]==='legacy-full' : tuple.length===2) && tuple[1]===userId; }
    catch { return false; }
  }
  function forgetEphemeralUser(userId,requireEmpty=false,authorize=()=>{}) {
    const keys=[];
    for(let i=0;i<root.sessionStorage.length;i++) {
      const key=root.sessionStorage.key(i);
      if(typeof key!=='string' || !key.startsWith('vilda-device-v4:')) continue;
      const id=key.slice('vilda-device-v4:'.length);
      if(isProfileKey(id,userId) || isProfileKey(id,userId,true)) {
        ensure(!requireEmpty || isProfileKey(id,userId,true),'SYNC_EPOCH_REMOVE_AUTH');
        keys.push(key);
      }
    }
    for(const key of keys) { authorize(); root.sessionStorage.removeItem(key); }
    for(const key of ephemeral.keys()) if(key.startsWith('submissions') && isProfileKey(key.slice('submissions'.length),userId)) {
      authorize(); ephemeral.delete(key);
    }
    for(const key of ['vilda-sync-v4:'+userId,'vilda-sync-v4-relink:'+userId]) {
      if(root.sessionStorage.getItem(key)!==null) { authorize(); root.sessionStorage.removeItem(key); }
    }
  }
  async function forgetUser(userId,requireEmpty=false,authorize=()=>{}) {
    if(!userId) return;
    if(await mayHaveDevice(false)) {
      const db=await open();
      await new Promise((resolve,reject)=>{
        const tx=db.transaction(['grants','submissions'],'readwrite');
        let refused;
        for(const name of ['grants','submissions']) {
          const store=tx.objectStore(name), req=store.getAllKeys();
          req.onsuccess=()=>{
            try {
              for(const id of req.result) if(isProfileKey(id,userId) || isProfileKey(id,userId,true)) {
                ensure(!requireEmpty || isProfileKey(id,userId,true),'SYNC_EPOCH_REMOVE_AUTH');
                authorize();
                store.delete(id);
              }
            } catch(error) { refused=error; tx.abort(); }
          };
        }
        tx.oncomplete=resolve;
        tx.onabort=tx.onerror=()=>reject(refused || tx.error || new Error('Nie udało się usunąć uprawnień urządzenia.'));
      });
    }
    for(const key of ['vilda-sync-v4:'+userId,'vilda-sync-v4-relink:'+userId]) {
      if(root.localStorage.getItem(key)!==null) { authorize(); root.localStorage.removeItem(key); }
    }
    forgetEphemeralUser(userId,requireEmpty,authorize);
  }
  async function decodeRecovery(code,head,capsule) {
    const {slotId,secret}=parseCode(code);
    let keys;
    try { keys=await recoveryKeys(slotId,secret); } finally { secret.fill(0); }
    headOf(slotId,head.epoch,head);
    const packet=unbase64(capsule); ensure(packet.length===124);
    const plain=bytes(await root.crypto.subtle.decrypt({name:'AES-GCM',iv:packet.slice(0,12),additionalData:capsuleAad(slotId,head.epoch)},keys.key,packet.slice(12)));
    try {
      ensure(plain.length===96);
      const dek=plain.slice(0,32),sis=plain.slice(32,64);

      return {dek,sis,epochKey:plain.slice(64)};
    } finally { plain.fill(0); }
  }
  async function recoveryAttempt(code,{lasting,renew}={}) {
    const {slotId,secret}=parseCode(code);
    let keys;
    try { keys=await recoveryKeys(slotId,secret); } finally { secret.fill(0); }
    const name='vilda-v4-rebind:'+slotId, aad=encoder.encode('vilda-v4-rebind:'+slotId);
    // `lasting`: the server binds a case number to this credential, so keep() lets it survive closing the tab. Until then nothing is written.
    const stores=lasting ? [root.localStorage,root.sessionStorage] : [root.sessionStorage];
    const previous=!renew && stores.map(store=>store.getItem(name)).find(Boolean);
    const open=async text=>{
      try {
        const wrapped=unbase64(text), plain=bytes(await root.crypto.subtle.decrypt({name:'AES-GCM',iv:wrapped.slice(0,12),additionalData:aad},keys.key,wrapped.slice(12)));
        return plain.length===32 ? plain : null;
      } catch { return null; /* A newly issued recovery code starts a separate attempt. */ }
    };
    let candidate=previous ? await open(previous) : null, stored=previous;
    if(!candidate) {
      candidate=random(32);
      const iv=random(12), cipher=bytes(await root.crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad},keys.key,candidate));
      const data=new Uint8Array(12+cipher.length); data.set(iv); data.set(cipher,12);
      stored=base64(data);
      if(!lasting) root.sessionStorage.setItem(name,stored);
    }
    const deviceCapability=hex(candidate); candidate.fill(0);
    // Returns the credential to use. A parallel attempt may have saved its own first: the number can already belong to that one.
    async function keep() {
      const saved=root.localStorage.getItem(name), other=!renew && saved && saved!==stored ? await open(saved) : null;
      if(other) { const chosen=hex(other); other.fill(0); return chosen; }
      root.localStorage.setItem(name,stored); return deviceCapability;
    }
    return {slotId,capability:keys.capability,deviceCapability,keep,finish(){for(const store of stores) store.removeItem(name);}};
  }
  // True or false for the code of the epoch this device works in; null when the device has never seen that code.
  async function matchesRecovery(account,code) {
    const {slotId,secret}=parseCode(code);
    let keys;
    try { keys=await recoveryKeys(slotId,secret); } finally { secret.fill(0); }
    const {active}=await read(account), hash=await digest(keys.capability); account.assertCurrent();
    return active?.recoveryHash ? active.slotId===slotId && active.recoveryHash===hash : null;
  }
  async function contentKey(raw) {
    return root.crypto.subtle.importKey('raw',raw,{name:'AES-GCM'},false,['encrypt','decrypt']);
  }
  root.VildaSyncEpoch=Object.freeze({read,prepare,begin,commit,install,legacyCheckpoint,withLegacyFullLock,checkpoint,decodeRecovery,recoveryAttempt,matchesRecovery,contentKey,
    markErased,forgetUser,forgetEphemeralUser,mayHaveDevice,retryRotation,retirement,submission,validateHead:headOf,checkFloor,decodeKey:unbase64,encodeKey:base64,generateCapability:()=>hex(random(32)),digest});
})(typeof window!=='undefined'?window:globalThis);
