(function(w){"use strict";if(!w||w.VildaCrypto&&w.VildaCrypto.__vildaCrypto)return;const Ce="1.0.0",Se="8R-1",M="vilda-vault/v1",b="PBKDF2",T="SHA-256",z=6e5,B=4e6,Q=16,$=12,D=256,y=32,I="AES-GCM-256",H="ABCDEFGHJKLMNPQRSTUVWXYZ23456789",ee=6,N=4,F=ee*N,me=new RegExp("^["+H+"]{"+F+"}$");function u(){const r=w.crypto;if(!r||!r.subtle)throw new Error("VildaCrypto: Web Crypto API niedost\u0119pne (crypto.subtle).");return r.subtle}function k(r){const e=w.crypto;if(!e||typeof e.getRandomValues!="function")throw new Error("VildaCrypto: Web Crypto API niedost\u0119pne (getRandomValues).");return e.getRandomValues(r)}function ve(){if(typeof w.TextEncoder!="function")throw new Error("VildaCrypto: TextEncoder niedost\u0119pny.");return new w.TextEncoder}function Ae(){if(typeof w.TextDecoder!="function")throw new Error("VildaCrypto: TextDecoder niedost\u0119pny.");return new w.TextDecoder}function R(r){const e=r instanceof Uint8Array?r:new Uint8Array(r);if(typeof w.btoa=="function"){let t="";for(let a=0;a<e.length;a+=32768)t+=String.fromCharCode.apply(null,e.subarray(a,a+32768));return w.btoa(t)}if(typeof w.Buffer<"u")return w.Buffer.from(e).toString("base64");throw new Error("VildaCrypto: brak btoa i Buffer.")}function U(r){const e=String(r);if(typeof w.atob=="function"){const t=w.atob(e),n=new Uint8Array(t.length);for(let a=0;a<t.length;a+=1)n[a]=t.charCodeAt(a);return n}if(typeof w.Buffer<"u")return new Uint8Array(w.Buffer.from(e,"base64"));throw new Error("VildaCrypto: brak atob i Buffer.")}function E(r){return ve().encode(String(r))}function re(r){const e=r instanceof Uint8Array?r:new Uint8Array(r);return Ae().decode(e)}function Ke(){const r=new Uint8Array(Q);return k(r),r}function te(){const r=new Uint8Array($);return k(r),r}function ge(){const r=new Uint8Array(F);k(r);let e="";for(let t=0;t<F;t+=1)e+=H.charAt(r[t]&31),(t+1)%N===0&&t!==F-1&&(e+="-");return e}function O(r){return r==null?"":String(r).toUpperCase().replace(/[\s\-]/g,"")}function ne(r){return me.test(O(r))}function x(){const r=new Uint8Array(y);return k(r),r}async function Y(r){const e=r instanceof Uint8Array?r:new Uint8Array(r);if(e.length!==y)throw new Error("VildaCrypto: master key musi mie\u0107 "+y+" bajt\xF3w.");return u().importKey("raw",e,{name:"AES-GCM",length:D},!1,["encrypt","decrypt"])}async function be(r){return u().importKey("raw",E(r),{name:b},!1,["deriveKey"])}async function G(r,e,t){const a=Math.max(typeof t=="number"&&t>0?t:z,1e5);if(a>B)throw new Error("VildaCrypto.deriveKey: liczba iteracji PBKDF2 poza dozwolonym zakresem (max "+B+").");const i=e instanceof Uint8Array?e:U(e),o=await be(r);return u().deriveKey({name:b,hash:T,salt:i,iterations:a},o,{name:"AES-GCM",length:D},!1,["encrypt","decrypt"])}async function ae(r,e,t){const n=O(r);if(!ne(n))throw new Error("VildaCrypto: nieprawid\u0142owy klucz odzyskiwania.");return G(n,e,t)}async function j(r,e){const t=te(),n=e instanceof Uint8Array?e:new Uint8Array(e),a=await u().encrypt({name:"AES-GCM",iv:t},r,n);return{iv:t,data:new Uint8Array(a)}}async function _(r,e,t){const n=e instanceof Uint8Array?e:U(e),a=t instanceof Uint8Array?t:U(t),i=await u().decrypt({name:"AES-GCM",iv:n},r,a);return new Uint8Array(i)}async function ie(r,e){const t=await j(r,E(e));return{iv:R(t.iv),data:R(t.data)}}async function oe(r,e,t){const n=await _(r,e,t);return re(n)}async function Be(r,e){return ie(r,JSON.stringify(e))}async function ke(r,e,t,check){const n=await oe(r,e,t);if(check)check(n);return JSON.parse(n)}function Re(r){const e=r&&typeof r=="object"?r:{};if(!e.kind||e.kind!=="patient"&&e.kind!=="vault-backup")throw new Error("VildaCrypto.buildEnvelope: nieprawid\u0142owy kind \u201E"+String(e.kind)+"\u201D.");if(!e.salt)throw new Error("VildaCrypto.buildEnvelope: brak salt.");if(!e.header||!e.header.iv||!e.header.data)throw new Error("VildaCrypto.buildEnvelope: brak header.iv/header.data.");if(!e.payload||!e.payload.iv||!e.payload.data)throw new Error("VildaCrypto.buildEnvelope: brak payload.iv/payload.data.");const t=e.salt instanceof Uint8Array?R(e.salt):String(e.salt),a=Math.min(Math.max(typeof e.iterations=="number"&&e.iterations>0?e.iterations:z,1e5),B),i={format:M,kind:e.kind,kdf:{name:b,hash:T,iterations:a,salt:t},cipher:I,header:{iv:e.header.iv,data:e.header.data},payload:{iv:e.payload.iv,data:e.payload.data}};return e.wrappedMasterKey&&e.wrappedMasterKey.iv&&e.wrappedMasterKey.data&&(i.wrappedMasterKey={iv:e.wrappedMasterKey.iv,data:e.wrappedMasterKey.data}),e.wrappedMasterByRecovery&&e.wrappedMasterByRecovery.iv&&e.wrappedMasterByRecovery.data&&(i.wrappedMasterByRecovery={iv:e.wrappedMasterByRecovery.iv,data:e.wrappedMasterByRecovery.data}),e.recoverySalt&&(i.recoverySalt=e.recoverySalt instanceof Uint8Array?R(e.recoverySalt):String(e.recoverySalt)),e.metadata&&typeof e.metadata=="object"&&(i.metadata=JSON.parse(JSON.stringify(e.metadata))),i}
// A full account can carry a 50 MiB sync payload plus base64 and key metadata.
// Bound work before parsing JSON or allocating decoded ciphertext.
const backupFileBytes = 80 * 1024 * 1024;
function backupLimitError() {
  const err = new Error('Plik przekracza limit rozmiaru lub złożoności kopii.');
  err.code = 'IMPORT_LIMIT';
  return err;
}
function checkBackupFiles(files) {
  let total = 0;
  if (files.length > 64) throw backupLimitError();
  for (const file of files) {
    total += file.size;
    if (!Number.isSafeInteger(file.size) || file.size < 0 || total > backupFileBytes) throw backupLimitError();
  }
}
function checkImportJson(text, maxLength = backupFileBytes, maxDepth=96, maxTokens=1500000) {
  if (text.length > maxLength) throw backupLimitError();
  let depth = 0, tokens = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code === 34) {
      // Skip quoted strings, including very long base64 fields, in native code.
      do {
        const end = text.indexOf('"', i + 1);
        if (end < 0) return; // JSON.parse reports malformed syntax.
        let slash = end;
        while (text.charCodeAt(slash - 1) === 92) slash--;
        i = end;
        if ((end - slash) % 2 === 0) break;
      } while (i < text.length);
    } else if (code === 91 || code === 123) {
      if (++depth > maxDepth) throw backupLimitError();
    } else if (code === 93 || code === 125) depth--;
    else if (code === 44 || code === 58) {
      if (++tokens > maxTokens) throw backupLimitError();
    }
  }
}
const patientImportLimits = Object.freeze({
  cardBytes:8*1024*1024, envelopeBytes:12*1024*1024, formBytes:1024*1024,
  visits:256, notes:512, foodRows:128, measurements:256
});
function patientImportLimit(label) {
  const err=new Error('Import przekracza limit '+label+'. Kartoteka nie została zmieniona.');
  err.code='IMPORT_LIMIT'; return err;
}
function patientJsonText(text, maxBytes) {
  // Cheap bounds first. A non-ASCII string fitting the UTF-16 bound can still exceed the byte budget.
  if(text.length>maxBytes || /[\u0080-\uFFFF]/.test(text) && new TextEncoder().encode(text).length>maxBytes)
    throw patientImportLimit('rozmiaru JSON');
  checkImportJson(text,maxBytes,32,maxBytes===patientImportLimits.formBytes?64000:480000);
}
function checkPatientCardJson(text) {patientJsonText(text,patientImportLimits.cardBytes);}
function checkPatientFormJson(text) {patientJsonText(text,patientImportLimits.formBytes);}
// Count the compact JSON representation without stringifying or copying the input tree.
// Both representations also share bounds on total work, field width and rendering collections.
function checkPatientTree(value,maxBytes,maxNodes,cipherParts) {
  let bytes=0,nodes=0;
  function stringBytes(value,ciphertext) {
    if(ciphertext){
      if(value.length>maxBytes||/[^A-Za-z0-9+/=]/.test(value))throw patientImportLimit('rozmiaru lub kodowania koperty');
      return value.length+2; // The base64 alphabet has no JSON escapes or multibyte characters.
    }
    if(value.length>128*1024 || bytes+value.length>maxBytes)throw patientImportLimit('długości pola');
    const quoted=JSON.stringify(value);
    return /[^\x20-\x7e]/.test(quoted)?new TextEncoder().encode(quoted).length:quoted.length;
  }
  function visit(item,depth,ciphertext) {
    if(depth>32 || ++nodes>maxNodes)throw patientImportLimit('złożoności danych');
    if(item===null)bytes+=4;
    else if(typeof item==='string')bytes+=stringBytes(item,ciphertext);
    else if(typeof item==='boolean'||typeof item==='number')bytes+=JSON.stringify(item).length;
    else if(item && typeof item==='object'){
      const array=Array.isArray(item);
      const proto=Object.getPrototypeOf(item);
      if(!array && proto && Object.getPrototypeOf(proto)!==null)throw patientImportLimit('formatu danych JSON');
      if(array && item.length>4096)throw patientImportLimit('długości listy');
      bytes+=2;
      if(array){
        for(let i=0;i<item.length;i++){if(i)bytes++; visit(item[i],depth+1);}
      }else{
        let keys=0;
        for(const key in item){
          if(!Object.prototype.hasOwnProperty.call(item,key))continue;
          if(++keys>2048 || key.length>512)throw patientImportLimit('liczby lub długości pól');
          bytes+=stringBytes(key)+(keys===1?1:2);
          const field=Object.getOwnPropertyDescriptor(item,key);
          if(!Object.hasOwn(field,'value'))throw patientImportLimit('formatu danych JSON');
          visit(field.value,depth+1,key==='data'&&cipherParts?.has(item));
        }
      }
    }else throw patientImportLimit('formatu danych JSON');
    if(bytes>maxBytes)throw patientImportLimit('rozmiaru danych');
  }
  visit(value,0);
}
function checkPatientFormData(form) {
  const limits=patientImportLimits;
  checkPatientTree(form,limits.formBytes,32000);
  const foods=form?.foods;
  const groups=[foods?.snacks,foods?.meals,foods?.custom];
  if(groups.reduce((sum,rows)=>sum+(Array.isArray(rows)?rows.length:0),0)>limits.foodRows)
    throw patientImportLimit('128 wierszy żywieniowych na formularz');
  for(const rows of [...groups,form?._vildaPersist?.globals?.foodRows]){
    if(!Array.isArray(rows))continue;
    if(rows.length>limits.foodRows)throw patientImportLimit('128 wierszy żywieniowych na formularz');
    for(const row of rows){
      for(const field of ['key','name','id','qty','grams','kcalPer100g'])
        if(typeof row?.[field]==='string' && row[field].length>512)throw patientImportLimit('długości pola żywieniowego');
    }
  }
  const persisted=form?._vildaPersist?.globals;
  for(const rows of [form?.advanced?.measurements,form?.advanced?.data?.measurements,form?.growthBasic?.data?.measurements,form?.ghTherapyPoints,
    form?.obesityTherapyPoints,form?.bisphosTherapyPoints,form?.intake?.history,persisted?.advancedGrowthData?.measurements,
    persisted?.advancedGrowthRowsUI,persisted?.basicGrowthData?.measurements,persisted?.ghTherapyPoints,
    persisted?.intakeRowsUI,persisted?.intakeHistory])
    if(Array.isArray(rows)&&rows.length>limits.measurements)throw patientImportLimit('256 punktów historii na formularz');
}
function checkPatientCardData(payload) {
  const limits=patientImportLimits;
  if((payload?.snapshots?.length||0)>limits.visits)throw patientImportLimit('256 zapisów na kartę');
  if((payload?.patientNotes?.length||0)>limits.notes)throw patientImportLimit('512 notatek na kartę');
  checkPatientTree(payload,limits.cardBytes,240000);
  for(const row of payload?.snapshots||[]){
    const form=row?.payload;
    if(!form)continue;
    const archive=form._visitCorrection?.growth;
    if(archive?.version!==1||!Array.isArray(archive.originals)){
      checkPatientFormData(form);
      continue;
    }
    // The full card budget includes all evidence. Each archived form and the
    // current one have separate form budgets, even in a single sealed record.
    const {growth,...lineage}=form._visitCorrection;
    checkPatientFormData({...form,_visitCorrection:lineage});
    for(const entry of archive.originals)checkPatientFormData(entry?.original);
  }
}
// Read only complete tokens in the prefix, so a nested header or a quoted value cannot
// select the full-account budget. Allow reordered headers from older JSON writers.
function patientFileKind(head) {
  const tokens=/\s*(?:"((?:[^"\\]|\\.)*)"|([{}[\],:])|([^"{}[\],:\s]+))/gy;
  let depth=0, key=null, field=true, format, kind, token;
  while((token=tokens.exec(head))){
    const value=token[1], mark=token[2];
    if(depth===1 && field && value!==undefined){key=value;field=false;continue;}
    if(depth===1 && mark===','){field=true;key=null;continue;}
    if(depth===1 && key!==null && mark!==':'){
      if(key==='format')format=value;
      if(key==='kind')kind=value;
      key=null;
      if((format==='vilda-vault/v1'||format==='vilda-vault/v2') && (kind==='patient'||kind==='vault-backup'))return kind;
    }
    if(mark==='{'||mark==='[')depth++;
    if(mark==='}'||mark===']')depth--;
    if(depth===0)break;
  }
  return null;
}
async function checkPatientImportFiles(files) {
  checkBackupFiles(files);
  for(const file of files){
    if(file.size<=patientImportLimits.formBytes)continue;
    // The exported envelope starts with format and kind. Inspect just its small prefix before reading
    // any full file in the selection. Full-account disaster recovery has its own file picker and budget.
    const head=await file.slice(0,4096).text();
    const kind=patientFileKind(head);
    if(!kind)throw patientImportLimit('1 MiB na plik formularza');
    if(kind==='patient' && file.size>patientImportLimits.envelopeBytes)throw patientImportLimit('12 MiB na plik karty');
  }
}
const verifiedBackupFormat='vilda-vault/v2';
function invalidBackup() {
  const error=new Error('Nie można potwierdzić spójności całej kopii. Wybierz kompletny plik z jednego eksportu.');
  error.code='BACKUP_INTEGRITY'; return error;
}
function backupFields(object,allowed) {
  if(!object||typeof object!=='object'||Array.isArray(object))throw invalidBackup();
  for(const key in object){
    if(Object.hasOwn(object,key)&&!allowed.includes(key))throw invalidBackup();
  }
}
function checkVerifiedEnvelope(file) {
  backupFields(file,['format','kind','exportId','metadata','kdf','cipher','header','payload','wrappedMasterKey','wrappedMasterByRecovery','recoverySalt','recoveryIterations']);
  const iterations=value=>Number.isSafeInteger(value)&&value>=100000&&value<=B;
  if(file.format!==verifiedBackupFormat || !['patient','vault-backup'].includes(file.kind) || file.cipher!==I ||
      !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(file.exportId) ||
      file.header.iv===file.payload.iv || !file.wrappedMasterKey || !iterations(file.kdf.iterations))throw invalidBackup();
  if(Object.hasOwn(file,'wrappedMasterByRecovery')||Object.hasOwn(file,'recoverySalt')||Object.hasOwn(file,'recoveryIterations')){
    if(!file.wrappedMasterByRecovery||!file.recoverySalt||!iterations(file.recoveryIterations))throw invalidBackup();
  }
  backupFields(file.kdf,['name','hash','iterations','salt']);
  for(const part of [file.header,file.payload,file.wrappedMasterKey,file.wrappedMasterByRecovery]){
    if(part!=null)backupFields(part,['iv','data']);
  }
  const metadata=file.metadata;
  const keys=['sourceVaultUserId','exportedAtISO','schemaVersion'];
  const countFields=['patientCount','snapshotCount','patientNoteCount','noteCount','patientListCount'];
  backupFields(metadata,keys.concat(file.kind==='patient'?['patientId']:['label',...countFields]));
  if(typeof metadata.sourceVaultUserId!=='string'||!metadata.sourceVaultUserId.length||metadata.sourceVaultUserId.length>256||
     !Number.isSafeInteger(metadata.schemaVersion)||typeof metadata.exportedAtISO!=='string'||
     !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(metadata.exportedAtISO)||
     !Number.isFinite(Date.parse(metadata.exportedAtISO)))throw invalidBackup();
  if(file.kind==='patient'){
    if(typeof metadata.patientId!=='string'||!metadata.patientId.length||metadata.patientId.length>256)throw invalidBackup();
  }else if(typeof metadata.label!=='string'||metadata.label.length>1024||
    countFields.some(key=>!Number.isSafeInteger(metadata[key])||metadata[key]<0))throw invalidBackup();
}
function backupAad(file,role) {
  // Fixed tuple and sorted scalar metadata survive property reordering. Both independently
  // checked GCM tags bind the same export, recipients, parameters and pair of IVs.
  const part=value=>value?[value.iv,value.data]:null;
  return E(JSON.stringify([file.format,file.kind,file.exportId,role,file.cipher,
    file.kdf.name,file.kdf.hash,file.kdf.iterations,file.kdf.salt,part(file.wrappedMasterKey),
    file.recoverySalt??null,file.recoveryIterations??null,part(file.wrappedMasterByRecovery),file.header.iv,file.payload.iv,
    Object.keys(file.metadata).sort().map(key=>[key,file.metadata[key]])]));
}
async function buildVerifiedEnvelope(options,masterKey) {
  const wrap=value=>({iv:value.iv,data:value.data});
  const id=w.crypto.getRandomValues(new Uint8Array(16));
  id[6]=(id[6]&15)|64;id[8]=(id[8]&63)|128;
  const hex=Array.from(id,byte=>byte.toString(16).padStart(2,'0')).join('');
  const file={format:verifiedBackupFormat,kind:options.kind,
    exportId:[hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-'),
    kdf:{name:b,hash:T,iterations:Math.max(100000,options.iterations||z),salt:options.salt instanceof Uint8Array?R(options.salt):options.salt},
    cipher:I,header:{iv:R(te())},payload:{iv:R(te())},wrappedMasterKey:wrap(options.wrappedMasterKey),
    metadata:{...options.metadata}};
  if(options.wrappedMasterByRecovery){
    file.wrappedMasterByRecovery=wrap(options.wrappedMasterByRecovery);
    file.recoveryIterations=Math.max(100000,options.recoveryIterations||file.kdf.iterations);
  }
  if(options.recoverySalt)file.recoverySalt=options.recoverySalt instanceof Uint8Array?R(options.recoverySalt):options.recoverySalt;
  checkVerifiedEnvelope(file);
  for(const role of ['header','payload']){
    const ciphertext=await u().encrypt({name:'AES-GCM',iv:U(file[role].iv),additionalData:backupAad(file,role)},masterKey,E(JSON.stringify(options[role])));
    file[role].data=R(new Uint8Array(ciphertext));
  }
  return file;
}
async function openEnvelopePart(file,key,role) {
  const part=file[role],check=role==='payload'&&file.kind==='patient'?checkPatientCardJson:checkImportJson;
  if(file.format===M){
    try{return await ke(key,part.iv,part.data,check);}catch(error){
      if(error?.code==='IMPORT_LIMIT')throw error;
      throw invalidBackup();
    }
  }
  if(file.format!==verifiedBackupFormat)throw invalidBackup();
  let plain;
  try {
    plain=await u().decrypt({name:'AES-GCM',iv:U(part.iv),additionalData:backupAad(file,role)},key,U(part.data));
  }catch{throw invalidBackup();}
  const text=re(new Uint8Array(plain));check(text);
  try{return JSON.parse(text);}catch{throw invalidBackup();}
}
function snapshotEnvelope(input) {
  const file=_e(input),pair=value=>({iv:value.iv,data:value.data});
  // File objects may be supplied by callers. Capture the reviewed scalars before the first
  // await so an in-progress restore always uses its original metadata, key wraps and bytes.
  const copy={format:file.format,kind:file.kind,kdf:{...file.kdf},cipher:file.cipher,
    header:pair(file.header),payload:pair(file.payload),metadata:{...file.metadata}};
  if(file.exportId!==undefined)copy.exportId=file.exportId;
  if(file.wrappedMasterKey)copy.wrappedMasterKey=pair(file.wrappedMasterKey);
  if(file.wrappedMasterByRecovery)copy.wrappedMasterByRecovery=pair(file.wrappedMasterByRecovery);
  if(file.recoverySalt)copy.recoverySalt=file.recoverySalt;
  if(file.format===verifiedBackupFormat&&file.recoveryIterations)copy.recoveryIterations=file.recoveryIterations;
  return copy;
}
async function readEnvelopeContents(input,masterKey) {
  const file=snapshotEnvelope(input);
  const header=await openEnvelopePart(file,masterKey,'header');
  const payload=await openEnvelopePart(file,masterKey,'payload');
  return {header,payload};
}
function _e(r){let e=r;if(typeof e==="string")checkImportJson(e);if(typeof r=="string")try{e=JSON.parse(r)}catch{throw new Error("VildaCrypto.parseEnvelope: nieprawid\u0142owy JSON.")}if(!e||typeof e!="object")throw new Error("VildaCrypto.parseEnvelope: brak obiektu.");if(e.format===verifiedBackupFormat&&(!e.kdf||!e.header?.data||!e.header?.iv||!e.payload?.data||!e.payload?.iv||!e.wrappedMasterKey?.data||!e.wrappedMasterKey?.iv))throw invalidBackup();if(e.format!==M&&e.format!==verifiedBackupFormat)throw new Error("VildaCrypto.parseEnvelope: nieobs\u0142ugiwany format \u201E"+String(e.format)+"\u201D.");if(e.kind!=="patient"&&e.kind!=="vault-backup")throw new Error("VildaCrypto.parseEnvelope: nieprawid\u0142owy kind \u201E"+String(e.kind)+"\u201D.");if(!e.kdf||e.kdf.name!==b||e.kdf.hash!==T)throw new Error("VildaCrypto.parseEnvelope: nieprawid\u0142owy KDF.");if(typeof e.kdf.iterations!="number"||e.kdf.iterations<=0)throw new Error("VildaCrypto.parseEnvelope: nieprawid\u0142owa liczba iteracji.");if(e.kdf.iterations>B)throw new Error("VildaCrypto.parseEnvelope: liczba iteracji poza dozwolonym zakresem (max "+B+") \u2014 plik odrzucony.");if(!e.kdf.salt)throw new Error("VildaCrypto.parseEnvelope: brak salt.");if(e.cipher!==I)throw new Error("VildaCrypto.parseEnvelope: nieprawid\u0142owy cipher \u201E"+String(e.cipher)+"\u201D.");if(!e.header||!e.header.iv||!e.header.data)throw new Error("VildaCrypto.parseEnvelope: brak header.iv/header.data.");if(!e.payload||!e.payload.iv||!e.payload.data)throw new Error("VildaCrypto.parseEnvelope: brak payload.iv/payload.data.");for(const part of [e.header,e.payload,e.wrappedMasterKey,e.wrappedMasterByRecovery]){
  if(part&&(typeof part.data!=="string"||part.data.length>(part===e.payload?(e.kind==="patient"?4*Math.ceil((patientImportLimits.cardBytes+16)/3):backupFileBytes):1024*1024)||typeof part.iv!=="string"||part.iv.length>128))throw backupLimitError();
}
if(e.kind==="patient")checkPatientTree(e,patientImportLimits.envelopeBytes,8000,new Set([e.header,e.payload,e.wrappedMasterKey,e.wrappedMasterByRecovery]));
if(e.format===verifiedBackupFormat)checkVerifiedEnvelope(e);
if(typeof e.kdf.salt!=="string"||e.kdf.salt.length>128||(e.recoverySalt&&e.recoverySalt.length>128))throw backupLimitError();
if(e.wrappedMasterKey&&(!e.wrappedMasterKey.iv||!e.wrappedMasterKey.data))throw new Error("VildaCrypto.parseEnvelope: nieprawid\u0142owy wrappedMasterKey.");if(e.wrappedMasterByRecovery){if(!e.wrappedMasterByRecovery.iv||!e.wrappedMasterByRecovery.data)throw new Error("VildaCrypto.parseEnvelope: nieprawid\u0142owy wrappedMasterByRecovery.");if(!e.recoverySalt)throw new Error("VildaCrypto.parseEnvelope: brak recoverySalt dla wrappedMasterByRecovery.")}return e}async function Pe(r,e){if(!r||!r.wrappedMasterByRecovery||!r.recoverySalt)throw new Error("VildaCrypto.unwrapMasterFromEnvelopeRecovery: koperta nie zawiera wrappedMasterByRecovery.");const t=await ae(e,r.recoverySalt,r.format===verifiedBackupFormat?r.recoveryIterations:r.kdf.iterations),n=await _(t,r.wrappedMasterByRecovery.iv,r.wrappedMasterByRecovery.data);return Y(n)}async function Te(r,e){if(!r||!r.wrappedMasterKey)throw new Error("VildaCrypto.unwrapMasterFromEnvelope: koperta nie zawiera wrappedMasterKey.");const t=await G(e,r.kdf.salt,r.kdf.iterations),n=await _(t,r.wrappedMasterKey.iv,r.wrappedMasterKey.data);return Y(n)}const g=new TextEncoder().encode("wagaiwzrost.pl:vault-master-key:v1"),passkeyUserVerification="required",passkeyUvFlag=4,passkeyAuthenticatorDataMinBytes=37;function requirePasskeyUserVerification(r,e){const t=r&&r.response&&r.response.authenticatorData;let n=null;try{t&&(n=t instanceof Uint8Array?t:new Uint8Array(t))}catch{}if(!n||n.byteLength<passkeyAuthenticatorDataMinBytes||(n[32]&passkeyUvFlag)!==passkeyUvFlag)throw new Error((e||"Passkey")+": authenticator nie potwierdzi\u0142 weryfikacji u\u017Cytkownika.")}let A=null;async function Fe(){if(A!==null)return A;try{if(typeof window>"u"||!window.PublicKeyCredential||!navigator.credentials||typeof navigator.credentials.create!="function"||!await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())return A=!1,!1;if(typeof PublicKeyCredential.getClientCapabilities=="function"){const e=await PublicKeyCredential.getClientCapabilities();if(e&&(e["extension:prf"]||e.prf)||e&&e.passkeyPlatformAuthenticator&&e.conditionalGet)return A=!0,!0;if(e&&!e.passkeyPlatformAuthenticator)return A=!1,!1}if(typeof PublicKeyCredential.isConditionalMediationAvailable=="function")try{return A=await PublicKeyCredential.isConditionalMediationAvailable(),A}catch{}return A=!1,!1}catch{return A=!1,!1}}function Ue(){const r=navigator.userAgent||"";let e="Urz\u0105dzenie",t="Przegl\u0105darka";if(/iPhone/.test(r))e="iPhone";else if(/iPad/.test(r))e="iPad";else if(/Pixel (\d+)/.test(r))e="Pixel "+r.match(/Pixel (\d+)/)[1];else if(/Android/.test(r)){const n=r.match(/;\s*([^;)]+)\s*\)/);e=n?n[1].trim():"Android"}else/Macintosh/.test(r)?e="MacBook":/Windows/.test(r)&&(e="Windows PC");return/EdgA?\/(\d+)/.test(r)?t="Edge "+r.match(/EdgA?\/(\d+)/)[1]:/Chrome\/(\d+)/.test(r)&&!/Chromium/.test(r)?t="Chrome "+r.match(/Chrome\/(\d+)/)[1]:/Version\/(\d+).*Safari/.test(r)?t="Safari "+r.match(/Version\/(\d+)/)[1]:/Firefox\/(\d+)/.test(r)&&(t="Firefox "+r.match(/Firefox\/(\d+)/)[1]),e+" \xB7 "+t}async function Ve(r,e,t,n,a){const i=crypto.getRandomValues(new Uint8Array(32)),o=new TextEncoder().encode(r),s=t||r,c=n?s+" \xB7 "+n:s,d=n?s+" ("+n+")":s,p=(Array.isArray(a)?a:[]).filter(function(h){return typeof h=="string"&&h.length>0}).slice(0,20).map(function(h){return{type:"public-key",id:S(h)}}),f=await navigator.credentials.create({publicKey:{rp:{name:"wagaiwzrost.pl",id:e},user:{id:o,name:c,displayName:d},pubKeyCredParams:[{type:"public-key",alg:-7},{type:"public-key",alg:-257}],authenticatorSelection:{authenticatorAttachment:"platform",requireResidentKey:!0,residentKey:"required",userVerification:passkeyUserVerification},challenge:i,timeout:6e4,excludeCredentials:p,extensions:{prf:{eval:{first:g}}}}});if(!f)throw new Error("PRF: navigator.credentials.create zwr\xF3ci\u0142 null");const C=f.getClientExtensionResults()?.prf?.results;if(!C?.first)throw new Error("PRF: przegl\u0105darka nie zwr\xF3ci\u0142a wynik PRF \u2014 prawdopodobnie brak wsparcia");const K=l(new Uint8Array(f.rawId)),m=new Uint8Array(C.first);return{credentialId:K,prfSecretBytes:m}}function se(r){const e=r instanceof Uint8Array?r:new Uint8Array(r);if(e.length<65)throw new Error("spkiP256ToRawB64u: SPKI zbyt kr\xF3tkie");const t=e.slice(e.length-65);if(t[0]!==4)throw new Error("spkiP256ToRawB64u: brak prefiksu 0x04 (nie P-256 uncompressed)");return l(t)}async function Me(r,e,t,n,a){const i=crypto.getRandomValues(new Uint8Array(32)),o=new TextEncoder().encode(r),s=t||r,c=n?s+" \xB7 "+n:s,d=n?s+" ("+n+")":s,p=(Array.isArray(a)?a:[]).filter(function(v){return typeof v=="string"&&v.length>0}).slice(0,20).map(function(v){return{type:"public-key",id:S(v)}}),f=await navigator.credentials.create({publicKey:{rp:{name:"wagaiwzrost.pl",id:e},user:{id:o,name:c,displayName:d},pubKeyCredParams:[{type:"public-key",alg:-7}],authenticatorSelection:{requireResidentKey:!0,residentKey:"required",userVerification:passkeyUserVerification},challenge:i,timeout:6e4,excludeCredentials:p,extensions:{prf:{eval:{first:g}}}}});if(!f)throw new Error("PRF: navigator.credentials.create zwr\xF3ci\u0142 null");const C=f.getClientExtensionResults()?.prf;if(!C||C.enabled!==!0&&!C.results?.first)throw new Error("PRF: przegl\u0105darka nie potwierdzi\u0142a wsparcia PRF \u2014 prawdopodobnie brak wsparcia");const K=C.results?.first?new Uint8Array(C.results.first):null,m=f.response;if(typeof m.getPublicKey!="function"||typeof m.getPublicKeyAlgorithm!="function")throw new Error("PRF: przegl\u0105darka nie udost\u0119pnia getPublicKey() \u2014 brak wsparcia dla escrow.");if(m.getPublicKeyAlgorithm()!==-7)throw new Error("PRF: passkey nie jest ES256 (P-256) \u2014 escrow obs\u0142uguje tylko ES256.");const h=se(m.getPublicKey());return{credentialId:l(new Uint8Array(f.rawId)),prfSecretBytes:K,publicKeyRawB64u:h,prfInputB64u:l(g)}}async function ze(r,e,t){const n=crypto.getRandomValues(new Uint8Array(32)),a=r?[{type:"public-key",id:S(r)}]:[],i={publicKey:{rpId:e,challenge:n,timeout:2e4,userVerification:passkeyUserVerification,allowCredentials:a,extensions:{prf:{eval:{first:g}}}}};t&&typeof AbortSignal<"u"&&t instanceof AbortSignal&&(i.signal=t);const o=await navigator.credentials.get(i);if(!o)throw new Error("PRF: navigator.credentials.get zwr\xF3ci\u0142 null");requirePasskeyUserVerification(o,"PRF");const s=o.getClientExtensionResults()?.prf?.results;if(!s?.first)throw new Error("PRF: przegl\u0105darka nie zwr\xF3ci\u0142a wyniku PRF przy logowaniu");const c=l(new Uint8Array(o.rawId)),d=new Uint8Array(s.first);return{credentialId:c,prfSecretBytes:d}}async function ce(){if(typeof PublicKeyCredential>"u"||typeof PublicKeyCredential.isConditionalMediationAvailable!="function")return!1;try{return await PublicKeyCredential.isConditionalMediationAvailable()}catch{return!1}}async function De(r,e){if(!await ce())return null;const n=crypto.getRandomValues(new Uint8Array(32)),a={publicKey:{rpId:r,challenge:n,userVerification:passkeyUserVerification,allowCredentials:[],extensions:{prf:{eval:{first:g}}}},mediation:"conditional"};e&&typeof AbortSignal<"u"&&e instanceof AbortSignal&&(a.signal=e);let i;try{i=await navigator.credentials.get(a)}catch(c){if(c&&c.name==="AbortError")return null;throw c}if(!i)return null;requirePasskeyUserVerification(i,"Conditional UI");const o=i.getClientExtensionResults()?.prf?.results;if(!o?.first)throw new Error("Conditional UI: passkey bez PRF \u2014 nie da si\u0119 odblokowa\u0107 vault.");const s=i.response&&i.response.userHandle;if(!s)throw new Error("Conditional UI: brak userHandle w asercji \u2014 nie da si\u0119 zidentyfikowa\u0107 konta.");return{credentialId:l(new Uint8Array(i.rawId)),prfSecretBytes:new Uint8Array(o.first),userHandleBytes:new Uint8Array(s)}}async function Ie(r,e,t,n){const a=r?[{type:"public-key",id:S(r)}]:[],i={publicKey:{rpId:e,challenge:t,timeout:6e4,userVerification:passkeyUserVerification,allowCredentials:a,extensions:{prf:{eval:{first:g}}}}};n&&typeof AbortSignal<"u"&&n instanceof AbortSignal&&(i.signal=n);const o=await navigator.credentials.get(i);if(!o)throw new Error("PRF: navigator.credentials.get zwr\xF3ci\u0142 null");requirePasskeyUserVerification(o,"PRF");const s=o.getClientExtensionResults()?.prf?.results;if(!s?.first)throw new Error("PRF: przegl\u0105darka nie zwr\xF3ci\u0142a wyniku PRF przy logowaniu \u2014 brak wsparcia.");const c=o.response;return{credentialId:l(new Uint8Array(o.rawId)),prfSecretBytes:new Uint8Array(s.first),clientDataJSONB64u:l(new Uint8Array(c.clientDataJSON)),authenticatorDataB64u:l(new Uint8Array(c.authenticatorData)),signatureB64u:l(new Uint8Array(c.signature))}}async function He(r){const e=await crypto.subtle.importKey("raw",r,{name:"HKDF"},!1,["deriveKey"]);return crypto.subtle.deriveKey({name:"HKDF",hash:"SHA-256",salt:new Uint8Array(32),info:new TextEncoder().encode("wagaiwzrost.pl:wrapping-key:v1")},e,{name:"AES-GCM",length:256},!1,["encrypt","decrypt"])}function l(r){return btoa(String.fromCharCode(...r)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"")}function S(r){const e=r.replace(/-/g,"+").replace(/_/g,"/")+"==".slice(0,(4-r.length%4)%4);return Uint8Array.from(atob(e),t=>t.charCodeAt(0))}const ye="vsc1",Ne=6e5,L=2e5,Oe=2e5,xe=4e6,de="SHA-256",Ye=16;async function Ge(r,e){const t=u();if(typeof r!="string")throw new Error("VildaCrypto.decryptSyncCode: kod synchronizacji musi by\u0107 tekstem.");const n=r.trim().split(".");if(n.length!==4||n[0]!==ye)throw new Error('VildaCrypto.decryptSyncCode: nieprawid\u0142owy format kodu. Upewnij si\u0119 \u017Ce kopiujesz pe\u0142ny kod zaczynaj\u0105cy si\u0119 od "vsc1."');let a,i,o;try{a=S(n[1]),i=S(n[2]),o=S(n[3])}catch{throw new Error("VildaCrypto.decryptSyncCode: b\u0142\u0105d dekodowania kodu synchronizacji.")}const s=await t.importKey("raw",E(e),"PBKDF2",!1,["deriveKey"]),c=await t.deriveKey({name:"PBKDF2",hash:de,salt:a,iterations:L},s,{name:"AES-GCM",length:256},!1,["decrypt"]);let d;try{const p=await t.decrypt({name:"AES-GCM",iv:i},c,o);d=new Uint8Array(p)}catch{throw new Error("VildaCrypto.decryptSyncCode: nieprawid\u0142owe has\u0142o lub uszkodzony kod synchronizacji.")}if(d.length!==y)throw new Error("VildaCrypto.decryptSyncCode: kod zawiera nieprawid\u0142owe dane.");return d}const je="vsc2",le="vsc3";async function pe(r,e,t,n){const a=u(),i=await a.importKey("raw",E(r),"PBKDF2",!1,["deriveKey"]);return a.deriveKey({name:"PBKDF2",hash:de,salt:e,iterations:t},i,{name:"AES-GCM",length:256},!1,[n])}async function Le(r,e){const t=u(),n=W(r),a=crypto.getRandomValues(new Uint8Array(Ye)),i=crypto.getRandomValues(new Uint8Array(12)),o=Ne,s=await pe(e,a,o,"encrypt"),c=await t.encrypt({name:"AES-GCM",iv:i},s,n);return[le,String(o),l(a),l(i),l(new Uint8Array(c))].join(".")}async function Je(r,e){const t=u();if(typeof r!="string")throw new Error("VildaCrypto.decryptSyncCodeBundle: kod synchronizacji musi by\u0107 tekstem.");const n=r.trim().split("."),a=n[0];let i,o,s,c,d;if(a===le){if(n.length!==5)throw new Error("VildaCrypto.decryptSyncCodeBundle: nieprawid\u0142owy format kodu vsc3.");if(i=parseInt(n[1],10),!isFinite(i)||i<Oe||i>xe)throw new Error("VildaCrypto.decryptSyncCodeBundle: liczba iteracji kodu poza dozwolonym zakresem.");o=n[2],s=n[3],c=n[4],d=!0}else if(a===je){if(n.length!==4)throw new Error("VildaCrypto.decryptSyncCodeBundle: nieprawid\u0142owy format kodu vsc2.");i=L,o=n[1],s=n[2],c=n[3],d=!0}else if(a===ye){if(n.length!==4)throw new Error("VildaCrypto.decryptSyncCodeBundle: nieprawid\u0142owy format kodu vsc1.");i=L,o=n[1],s=n[2],c=n[3],d=!1}else throw new Error('VildaCrypto.decryptSyncCodeBundle: nieprawid\u0142owy format kodu. Upewnij si\u0119 \u017Ce kopiujesz pe\u0142ny kod zaczynaj\u0105cy si\u0119 od "vsc1.", "vsc2." lub "vsc3."');let p,f,C;try{p=S(o),f=S(s),C=S(c)}catch{throw new Error("VildaCrypto.decryptSyncCodeBundle: b\u0142\u0105d dekodowania kodu synchronizacji.")}const K=await pe(e,p,i,"decrypt");let m;try{const h=await t.decrypt({name:"AES-GCM",iv:f},K,C);m=new Uint8Array(h)}catch{throw new Error("VildaCrypto.decryptSyncCodeBundle: nieprawid\u0142owe has\u0142o lub uszkodzony kod synchronizacji.")}if(d){if(m.length!==P)throw new Error("VildaCrypto.decryptSyncCodeBundle: kod zawiera nieprawid\u0142owe dane (p\u0119czek).");return Z(m)}if(m.length!==y)throw new Error("VildaCrypto.decryptSyncCodeBundle: kod v1 zawiera nieprawid\u0142owe dane.");return{dek:new Uint8Array(m),sis:new Uint8Array(m)}}const qe="wagaiwzrost.pl:qr-transfer:v1";async function Xe(){const r=u(),e=await r.generateKey({name:"ECDH",namedCurve:"P-256"},!0,["deriveBits"]),t=await r.exportKey("raw",e.publicKey),n=l(new Uint8Array(t));return{privateKey:e.privateKey,publicKeyB64u:n}}async function We(r){const t=await u().exportKey("pkcs8",r);return l(new Uint8Array(t))}async function Ze(r){const e=u(),t=S(r);return e.importKey("pkcs8",t,{name:"ECDH",namedCurve:"P-256"},!1,["deriveBits"])}async function ue(r){const e=u(),t=S(r);if(t.length!==65||t[0]!==4)throw new Error("VildaCrypto.importECDHPublicKey: nieprawid\u0142owy klucz publiczny ECDH P-256.");return e.importKey("raw",t,{name:"ECDH",namedCurve:"P-256"},!1,[])}async function we(r){const e=u(),t=await e.importKey("raw",r,"HKDF",!1,["deriveKey"]),n=new Uint8Array(32);return e.deriveKey({name:"HKDF",hash:"SHA-256",salt:n,info:E(qe)},t,{name:"AES-GCM",length:256},!1,["encrypt","decrypt"])}async function Qe(r,e){const t=u(),n=r instanceof Uint8Array?r:new Uint8Array(r);if(n.length!==y)throw new Error("VildaCrypto.encryptForTransfer: nieprawid\u0142owy rozmiar masterKeyBytes.");const a=await t.generateKey({name:"ECDH",namedCurve:"P-256"},!0,["deriveBits"]),i=await t.exportKey("raw",a.publicKey),o=l(new Uint8Array(i)),s=await ue(e),c=await t.deriveBits({name:"ECDH",public:s},a.privateKey,256),d=await we(c),p=k(new Uint8Array(12)),f=await t.encrypt({name:"AES-GCM",iv:p},d,n);return{ephemeralPublicKeyB64u:o,iv:l(p),ciphertext:l(new Uint8Array(f))}}async function $e(r,e){const t=u(),{ephemeralPublicKeyB64u:n,iv:a,ciphertext:i}=e;if(!n||!a||!i)throw new Error("VildaCrypto.decryptFromTransfer: nieprawid\u0142owy payload (brak ephemeralPublicKeyB64u/iv/ciphertext).");const o=await ue(n),s=await t.deriveBits({name:"ECDH",public:o},r,256),c=await we(s),d=S(a),p=S(i);let f;try{f=await t.decrypt({name:"AES-GCM",iv:d},c,p)}catch{throw new Error("VildaCrypto.decryptFromTransfer: b\u0142\u0105d deszyfrowania \u2014 uszkodzony payload.")}const C=new Uint8Array(f);if(C.length!==y)throw new Error("VildaCrypto.decryptFromTransfer: b\u0142\u0119dny rozmiar odszyfrowanych danych.");return C}const V="wagaiwzrost.pl:sync:v1",J="wagaiwzrost.pl:sync:slot-id:v1",q="wagaiwzrost.pl:sync:auth-token:v1",X="wagaiwzrost.pl:sync:blob-enc:v1";async function er(r){const e=r instanceof Uint8Array?r:new Uint8Array(r);if(e.length!==y)throw new Error("VildaCrypto.deriveSyncMaterial: masterKeyBytes musi mie\u0107 "+y+" bajt\xF3w (otrzymano "+e.length+").");const t=u(),n=await t.importKey("raw",e,{name:"HKDF"},!1,["deriveBits","deriveKey"]),a=E(V),i=await t.deriveBits({name:"HKDF",hash:"SHA-256",salt:a,info:E(J)},n,256),o=new Uint8Array(i);let s="";for(let h=0;h<o.length;h+=1){const v=o[h].toString(16);s+=v.length===1?"0"+v:v}const c=await t.deriveBits({name:"HKDF",hash:"SHA-256",salt:a,info:E(q)},n,256),d=new Uint8Array(c),p=l(d),f=await t.digest("SHA-256",E(p)),C=new Uint8Array(f);let K="";for(let h=0;h<C.length;h+=1){const v=C[h].toString(16);K+=v.length===1?"0"+v:v}const m=await t.deriveKey({name:"HKDF",hash:"SHA-256",salt:a,info:E(X)},n,{name:"AES-GCM",length:256},!1,["encrypt","decrypt"]);return{slotId:s,authToken:p,authTokenHash:K,syncEncKey:m}}const P=y*2;function fe(r){let e="";for(let t=0;t<r.length;t+=1){const n=r[t].toString(16);e+=n.length===1?"0"+n:n}return e}function W(r){if(!r||!(r.dek instanceof Uint8Array)||!(r.sis instanceof Uint8Array)||r.dek.length!==y||r.sis.length!==y)throw new Error("VildaCrypto.bundleToBytes: p\u0119czek musi mie\u0107 dek("+y+")+sis("+y+").");const e=new Uint8Array(P);return e.set(r.dek,0),e.set(r.sis,y),e}function Z(r){const e=r instanceof Uint8Array?r:new Uint8Array(r);if(e.length!==P)throw new Error("VildaCrypto.bundleFromBytes: oczekiwano "+P+" bajt\xF3w (otrzymano "+e.length+").");return{dek:e.slice(0,y),sis:e.slice(y)}}function rr(){return{dek:x(),sis:x()}}async function he(r){const e=r instanceof Uint8Array?r:new Uint8Array(r);if(e.length!==y)throw new Error("VildaCrypto.deriveSyncIdentity: SIS musi mie\u0107 "+y+" bajt\xF3w (otrzymano "+e.length+").");const t=u(),n=await t.importKey("raw",e,{name:"HKDF"},!1,["deriveBits"]),a=E(V),i=await t.deriveBits({name:"HKDF",hash:"SHA-256",salt:a,info:E(J)},n,256),o=fe(new Uint8Array(i)),s=await t.deriveBits({name:"HKDF",hash:"SHA-256",salt:a,info:E(q)},n,256),c=l(new Uint8Array(s)),d=await t.digest("SHA-256",E(c)),p=fe(new Uint8Array(d));return{slotId:o,authToken:c,authTokenHash:p}}async function Ee(r){const e=r instanceof Uint8Array?r:new Uint8Array(r);if(e.length!==y)throw new Error("VildaCrypto.deriveBlobKey: DEK musi mie\u0107 "+y+" bajt\xF3w (otrzymano "+e.length+").");const t=u(),n=await t.importKey("raw",e,{name:"HKDF"},!1,["deriveKey"]),a=E(V);return t.deriveKey({name:"HKDF",hash:"SHA-256",salt:a,info:E(X)},n,{name:"AES-GCM",length:256},!1,["encrypt","decrypt"])}async function tr(r){if(!r||!(r.dek instanceof Uint8Array)||!(r.sis instanceof Uint8Array))throw new Error("VildaCrypto.deriveSyncMaterialFromBundle: nieprawid\u0142owy p\u0119czek.");const e=await he(r.sis),t=await Ee(r.dek);return{slotId:e.slotId,authToken:e.authToken,authTokenHash:e.authTokenHash,syncEncKey:t}}async function nr(r,e){return j(r,W(e))}async function ar(r,e,t){const n=await _(r,e,t);return Z(n)}const ir={__vildaCrypto:!0,VERSION:Ce,STEP:Se,ENVELOPE_FORMAT:M,KDF_NAME:b,KDF_HASH:T,KDF_ITERATIONS:z,SALT_BYTES:Q,IV_BYTES:$,KEY_LENGTH_BITS:D,MASTER_KEY_BYTES:y,CIPHER_LABEL:I,RECOVERY_KEY_ALPHABET:H,RECOVERY_KEY_GROUPS:ee,RECOVERY_KEY_GROUP_SIZE:N,bytesToBase64:R,base64ToBytes:U,stringToBytes:E,bytesToString:re,generateSalt:Ke,generateIv:te,generateMasterKeyBytes:x,importMasterKeyFromBytes:Y,KEY_BUNDLE_BYTES:P,bundleToBytes:W,bundleFromBytes:Z,generateKeyBundle:rr,deriveSyncIdentity:he,deriveBlobKey:Ee,deriveSyncMaterialFromBundle:tr,wrapBundle:nr,unwrapBundle:ar,generateRecoveryKey:ge,normalizeRecoveryKey:O,isValidRecoveryKeyShape:ne,deriveKey:G,deriveKeyFromRecoveryKey:ae,encryptBytes:j,decryptBytes:_,encryptString:ie,decryptString:oe,encryptJson:Be,decryptJson:ke,buildEnvelope:Re,buildVerifiedEnvelope,readEnvelopeContents,snapshotEnvelope,openEnvelopePart,parseEnvelope:_e,checkImportJson,checkBackupFiles,checkPatientImportFiles,checkPatientFormJson,checkPatientCardJson,checkPatientFormData,checkPatientCardData,patientImportLimits,unwrapMasterFromEnvelope:Te,unwrapMasterFromEnvelopeRecovery:Pe,PRF_INPUT:g,isPrfSupported:Fe,generateDeviceLabel:Ue,createPasskeyAndGetPrfSecret:Ve,createRoamingPasskeyAndGetPrfSecret:Me,getPasskeyAssertionAndPrf:Ie,spkiP256ToRawB64u:se,getPasskeyPrfSecret:ze,isConditionalMediationSupported:ce,getConditionalPasskeyAssertion:De,deriveKeyFromPrfSecret:He,bytesToBase64url:l,base64urlToBytes:S,SYNC_HKDF_SALT_STR:V,SYNC_INFO_SLOT_ID_STR:J,SYNC_INFO_AUTH_STR:q,SYNC_INFO_BLOB_ENC_STR:X,deriveSyncMaterial:er,decryptSyncCode:Ge,encryptSyncCodeBundle:Le,decryptSyncCodeBundle:Je,generateECDHKeypair:Xe,exportECDHPrivateKey:We,importECDHPrivateKey:Ze,encryptForTransfer:Qe,decryptFromTransfer:$e};w.VildaCrypto=ir})(typeof window<"u"?window:typeof globalThis<"u"?globalThis:null);
