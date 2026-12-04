/* One-time local acceptance of exact clinical ciphertexts already present at
 * the change of database generation. The receipt is local to this database
 * and is deliberately absent from clinical exports and synchronization. */
(function (root) {
  'use strict';
  const schema = 'vilda/local-record-history/1', storeName = 'patientRecordHistory', marker = 'accepted';
  const text = new TextEncoder(), decode = new TextDecoder('utf-8', { fatal:true });
  function failure(code = 'PATIENT_RECORD_HISTORY_INVALID') {
    return Object.assign(new Error('Nie udało się potwierdzić lokalnej historii kart. Dane pozostały na urządzeniu.'), {code});
  }
  function hex(bytes) { return Array.from(new Uint8Array(bytes), x => x.toString(16).padStart(2,'0')).join(''); }
  async function forAccount(user, master, check) {
    check();
    const crypto=root.crypto, api=crypto.subtle;
    let key;
    function receiptKey(){
      check();
      if(!key)key=(async function(){
        const material=await api.importKey('raw',master,'HKDF',false,['deriveKey']);
        const bound=await api.deriveKey({name:'HKDF',hash:'SHA-256',salt:text.encode(schema),info:text.encode(user)},
          material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']); check();return bound;
      })();
      return key;
    }
    const aad=text.encode(JSON.stringify([schema,user,marker]));
    async function digest(kind,pid,sid,cipher) {
      if(typeof pid!=='string'||!pid||typeof cipher?.iv!=='string'||typeof cipher?.data!=='string'||
         !cipher.data||!cipher.iv||!(kind==='header' ? sid===null : (kind==='snapshot'||kind==='visit-identity'||kind==='profile-note')&&typeof sid==='string'&&sid))throw failure();
      const bytes=text.encode(JSON.stringify([kind,pid,sid,cipher.iv,cipher.data]));
      const hash=hex(await api.digest('SHA-256',bytes)); check(); return hash;
    }
    function collect() {
      const entries=new Set();
      let pending=Promise.resolve();
      function add(kind,pid,sid,cipher) {
        if (!cipher?.data || !pid || (kind!=='header' && !sid)) return;
        try { if(root.VildaPatientRecordCrypto.format(cipher)!==0) return; }
        catch { return; } // A malformed row is retained in storage and cannot gain a receipt.
        // Submit one row per cursor callback, retaining only fingerprints after hashing.
        const hash=digest(kind,pid,sid,cipher);
        hash.catch(()=>{});
        pending=pending.then(()=>hash).then(value=>{entries.add(value);});
        pending.catch(()=>{});
      }
      return {
        patient(row){ add('header',row.patientId,null,row.headerCipher); },
        snapshot(row){ add('snapshot',row.patientId,row.snapshotId,row.payloadCipher); },
        profile(row){
          if(typeof row?.id==='string' && row.id.startsWith('prf-'))add('profile-note',row.patientId,row.id,row.bodyCipher);
        },
        meta(row){
          if (row?.c?.data && row.key===row.c.iv) add('snapshot',row.patientId,row.snapshotId,row.c);
          for(const entry of row?.snapshotTombstones||[]) {
            add('snapshot',entry.patientId,entry.snapshotId,entry.Bpk?.t?.c);
            add('snapshot',entry.patientId,entry.snapshotId,entry.payloadCipher);
            add('visit-identity',entry.patientId,entry.snapshotId,entry.visitCipher);
          }
        },
        async finish(cloudHead=null){
          await pending; check();
          const iv=crypto.getRandomValues(new Uint8Array(12));
          const bytes=text.encode(JSON.stringify({hashes:Array.from(entries).sort(),cloudHead}));
          try {
            const data=await api.encrypt({name:'AES-GCM',iv,additionalData:aad},await receiptKey(),bytes); check();
            return {iv:root.VildaCrypto.bytesToBase64(iv),data:root.VildaCrypto.bytesToBase64(new Uint8Array(data))};
          } finally {bytes.fill(0);}
        }
      };
    }
    async function read(record) {
      check();
      if(record?.empty===true) return {cloudHead:null,permits:async function(){check();return false;}};
      let bytes;
      try {
        bytes=new Uint8Array(await api.decrypt({name:'AES-GCM',iv:root.VildaCrypto.base64ToBytes(record.iv),additionalData:aad},
          await receiptKey(),root.VildaCrypto.base64ToBytes(record.data)));
        const {hashes,cloudHead}=JSON.parse(decode.decode(bytes));
        if(!Array.isArray(hashes)||!hashes.every(hash=>typeof hash==='string'&&/^[a-f0-9]{64}$/.test(hash)))throw failure();
        const accepted=new Set(hashes); check();
        return {cloudHead,permits:async function(kind,pid,sid,cipher){check();return accepted.has(await digest(kind,pid,sid,cipher));}};
      } catch {check();throw failure();} finally {bytes?.fill(0);}
    }
    return {collect,read,check};
  }
  function requestResult(request) {
    return new Promise((resolve,reject)=>{request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});
  }
  // The IndexedDB upgrade and the authenticated receipt commit together. The
  // old version can retry an aborted attempt; the new version only reads.
  async function native(open,upgradeTo,registryClosed,account,readCloudHead,extra) {
    let db=await open(); account.check();
    if(db.version<upgradeTo) {
      if(registryClosed)throw failure();
      const cloudHead=await readCloudHead(); account.check();
      const request=root.indexedDB.open(db.name,upgradeTo);
      let cause=null;
      const opened=requestResult(request);
      const blocked=new Promise((_,reject)=>{
        request.onblocked=function(){
          cause=Object.assign(new Error('Zamknij inne karty ze starszą wersją aplikacji i ponów otwarcie kartoteki.'),{code:'PATIENT_RECORD_HISTORY_BLOCKED'});
          reject(cause);
        };
      });
      request.onupgradeneeded=function(event){
        const tx=request.transaction;
        function stop(error){cause=error;try{tx.abort();}catch{}}
        try{
          account.check();
          if(cause)throw cause;
          if(event.oldVersion<=0 || event.oldVersion>=upgradeTo) throw failure();
          const receipt=request.result.createObjectStore(storeName);
          const scan=account.collect(), stores=[['patients','patient'],['snapshots','snapshot'],['patientNotes','profile'],['meta','meta']];
          let remaining=stores.length;
          for(const [name,method] of stores){
            const cursor=tx.objectStore(name).openCursor();
            cursor.onsuccess=function(){
              try{
                account.check();
                const row=cursor.result;
                if(row){scan[method](row.value);row.continue();return;}
                if(--remaining) return;
                let final;
                Promise.resolve(extra?.(scan)).then(()=>scan.finish(cloudHead)).then(value=>{final=value;},stop);
                function keepAlive(){
                  try{
                    account.check();
                    if(final){receipt.add(final,marker);return;}
                    receipt.get(marker).onsuccess=keepAlive;
                  }catch(error){stop(error);}
                }
                keepAlive();
              }catch(error){stop(error);}
            };
          }
        }catch(error){stop(error);}
      };
      try{db=await Promise.race([opened,blocked]);}catch(error){throw cause||error;}
      db.close();
      db=await open(); account.check();
    }
    if(db.version!==upgradeTo || !db.objectStoreNames.contains(storeName))throw failure();
    const record=await requestResult(db.transaction(storeName).objectStore(storeName).get(marker));
    return account.read(record);
  }
  root.VildaPatientRecordHistory=Object.freeze({forAccount,native,storeName,marker});
})(typeof window!=='undefined'?window:null);
