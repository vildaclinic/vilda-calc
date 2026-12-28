(function(o){"use strict";if(!o||o.VildaFileExport&&o.VildaFileExport.__vildaFileExport)return;const q="1.3.0",X="8R-9a",U="vilda_export_settings",G=1,w="folderHandlesByUser",k="preferencesByUser",J="wagaiwzrost_pacjent_",V=".wiw",v=5,ke=!0,y=!!(o.window&&typeof o.window.showDirectoryPicker=="function");let x=!1,g=null;const Y=2e3,D=[];function u(){return o.VildaVault||null}function B(e){if(typeof o.vildaLogAppWarn=="function")try{o.vildaLogAppWarn("vilda_file_export",e);return}catch{}o.console&&typeof o.console.warn=="function"&&o.console.warn("[VildaFileExport] "+e)}function P(e,n){if(typeof o.vildaLogAppError=="function")try{o.vildaLogAppError("vilda_file_export",e,n);return}catch{}o.console&&typeof o.console.error=="function"&&o.console.error("[VildaFileExport] "+e,n)}function S(e){D.forEach(function(n){try{n(e)}catch{}})}function $(e){typeof e=="function"&&D.push(e)}function Q(){function e(){return new Promise(function(t,a){const r=o.indexedDB.open(U,G);r.onupgradeneeded=function(c){const s=c.target.result;s.objectStoreNames.contains(w)||s.createObjectStore(w,{keyPath:"userId"}),s.objectStoreNames.contains(k)||s.createObjectStore(k,{keyPath:"userId"})},r.onsuccess=function(){t(r.result)},r.onerror=function(){a(r.error)}})}function n(t){return new Promise(function(a,r){t.onsuccess=function(){a(t.result)},t.onerror=function(){r(t.error)}})}return{async getFolderHandle(t){const r=(await e()).transaction(w,"readonly").objectStore(w),c=await n(r.get(t));return c?c.handle:null},async putFolderHandle(t,a,Bkr_g){const Bkr_d=await e();if(Bkr_g&&!Bkr_g()){try{Bkr_d.close()}catch{}return!1}const c=Bkr_d.transaction(w,"readwrite").objectStore(w);return await n(c.put({userId:t,handle:a})),!0},async deleteFolderHandle(t){const r=(await e()).transaction(w,"readwrite").objectStore(w);return await n(r.delete(t)),!0},async getPrefs(t){const r=(await e()).transaction(k,"readonly").objectStore(k),c=await n(r.get(t));return c||null},async putPrefs(t,a,Bkr_g){const Bkr_d=await e();if(Bkr_g&&!Bkr_g()){try{Bkr_d.close()}catch{}return!1}const c=Bkr_d.transaction(k,"readwrite").objectStore(k);return await n(c.put(Object.assign({},a,{userId:t}))),!0}}}function ee(){const e=new Map,n=new Map;return{async getFolderHandle(t){return e.has(t)?e.get(t):null},async putFolderHandle(t,a){return e.set(t,a),!0},async deleteFolderHandle(t){return e.delete(t),!0},async getPrefs(t){return n.has(t)?Object.assign({},n.get(t)):null},async putPrefs(t,a){return n.set(t,Object.assign({},a)),!0}}}function f(){return g||(o.indexedDB&&typeof o.indexedDB.open=="function"?g=Q():g=ee(),g)}function te(e){g=e||null}async function T(){if(!y)throw new Error("VildaFileExport: File System Access API niedost\u0119pne w tej przegl\u0105darce.");return await o.window.showDirectoryPicker({id:"vilda-vault-export",mode:"readwrite",startIn:"documents"})}async function M(folder, job) {
  if (!folder || typeof folder.requestPermission !== 'function') return false;
  let permission;
  try { permission = await folder.queryPermission({mode:'readwrite'}); } catch { /* Older directory handles can still prompt. */ }
  job?.check();
  if (permission === 'granted') return true;
  try { permission = await folder.requestPermission({mode:'readwrite'}); } catch { permission='denied'; }
  job?.check();
  return permission === 'granted';
}
async function ne(){const e=u();if(!e||!e.isUnlocked())throw new Error("VildaFileExport: zaloguj si\u0119 przed wyborem folderu kopii.");const n=e.getCurrentUser(),t=await T();if(!await M(t))throw new Error("VildaFileExport: brak uprawnie\u0144 do zapisu w wybranym folderze.");if(!await f().putFolderHandle(n.userId,t,function(){return Bkr_tenSam(n.userId)}))throw new Error("VildaFileExport: zaloguj si\u0119 przed wyborem folderu kopii.");return{name:t.name||"(folder)"}}async function re(){const e=u();if(!e||!e.isUnlocked())return!1;const n=e.getCurrentUser();return await f().deleteFolderHandle(n.userId),!0}async function ae(){const e=u();if(!e||!e.isUnlocked())return{supported:y,hasFolder:!1};const n=e.getCurrentUser(),t=await f().getFolderHandle(n.userId);return{supported:y,hasFolder:!!t,folderName:t&&t.name||null}}function L(e){const n=typeof e=="string"&&/^[0-9a-f]+$/i.test(e)?e:"00000000";return J+n+V}function oe(e){return(typeof e=="string"&&e.trim().length?e.trim():"konto").replace(/ą/g,"a").replace(/ć/g,"c").replace(/ę/g,"e").replace(/ł/g,"l").replace(/ń/g,"n").replace(/ó/g,"o").replace(/ś/g,"s").replace(/ź/g,"z").replace(/ż/g,"z").replace(/Ą/g,"A").replace(/Ć/g,"C").replace(/Ę/g,"E").replace(/Ł/g,"L").replace(/Ń/g,"N").replace(/Ó/g,"O").replace(/Ś/g,"S").replace(/Ź/g,"Z").replace(/Ż/g,"Z").replace(/\s+/g,"_").replace(/[\\/:*?"<>|]/g,"-").replace(/[^A-Za-z0-9_\-\.]/g,"").slice(0,40)||"konto"}function _(e){return"wagaiwzrost_konto_"+oe(e)+V}function C(e){const a=(typeof e=="string"&&e.trim().length?e.trim():"konto").replace(/ą/g,"a").replace(/ć/g,"c").replace(/ę/g,"e").replace(/ł/g,"l").replace(/ń/g,"n").replace(/ó/g,"o").replace(/ś/g,"s").replace(/ź/g,"z").replace(/ż/g,"z").replace(/Ą/g,"A").replace(/Ć/g,"C").replace(/Ę/g,"E").replace(/Ł/g,"L").replace(/Ń/g,"N").replace(/Ó/g,"O").replace(/Ś/g,"S").replace(/Ź/g,"Z").replace(/Ż/g,"Z").replace(/\s+/g,"_").replace(/[\\/:*?"<>|]/g,"-").replace(/[^A-Za-z0-9_\-\.]/g,"").slice(0,40)||"konto",r=function(){var q=new Date();return new Date(q.getTime()-q.getTimezoneOffset()*6e4).toISOString().slice(0,10)}();return"wagaiwzrost_konto_"+a+"_"+r+V}function z(e){const n=JSON.stringify(e,null,2);return new o.Blob([n],{type:"application/octet-stream"})}// Claim an origin-wide place before route discovery, generation of the envelope,
// or a directory lookup. Distinct directory handles and names can address the
// same physical file; a lock name must not disclose the patient or account.
const fileExportLock = 'vilda-wiw-file-export-v1';
let downloadQueue = Promise.resolve();
const exportSessions = new WeakMap();
function exportSessionError() {
  return Object.assign(new Error('Sesja eksportu zakończyła się. Rozpocznij eksport ponownie.'), {code:'FILE_EXPORT_SESSION_CHANGED'});
}
function watchExports(vault) {
  let jobs=exportSessions.get(vault);
  if (jobs) return jobs;
  jobs=new Set();exportSessions.set(vault,jobs);
  vault.onLock?.(() => { for (const job of jobs) job.cancel(); });
  vault.onUnlock?.(() => { for (const job of jobs) if (!job.current()) job.cancel(); });
  return jobs;
}
async function runFileExport(work) {
  const vault=u(), profile=vault?.getCurrentUser?.();
  if (!vault?.isUnlocked() || !profile?.userId || typeof vault.captureSyncOperationSession!=='function' ||
      typeof vault.assertSyncOperationSession!=='function') throw exportSessionError();
  const account={userId:profile.userId,label:profile.label};
  const token=vault.captureSyncOperationSession(), controller=new AbortController();
  if (token==null) throw exportSessionError();
  const locks=o.navigator?.locks, coordinated=typeof locks?.request==='function';
  const job={vault,account,coordinated,signal:controller.signal,
    cancel(){if(!controller.signal.aborted)controller.abort(exportSessionError());},
    current(){
      if(controller.signal.aborted || vault!==u() || !vault.isUnlocked() || vault.getCurrentUser()?.userId!==account.userId)return false;
      try{return vault.assertSyncOperationSession(token)!==false;}catch{return false;}
    },
    check(){if(!this.current()){this.cancel();throw exportSessionError();}},
    wait(pending){
      // A stalled read or permission prompt from a closed session must not
      // block the next export. Actual file writes hold the lock until settled.
      const signal=controller.signal;
      return new Promise((resolve,reject)=>{
        const cancelled=()=>reject(exportSessionError());
        signal.addEventListener('abort',cancelled,{once:true});
        if(signal.aborted)cancelled();
        Promise.resolve(pending).then(resolve,reject).finally(()=>signal.removeEventListener('abort',cancelled));
      });
    }
  };
  const jobs=watchExports(vault);jobs.add(job);
  const start=()=>{job.check();return work(job);};
  try {
    if(coordinated)return await locks.request(fileExportLock,{mode:'exclusive',signal:job.signal},start);
    // Downloads publish through the browser. Without a cross-document lock we
    // must not replace a named file in a shared directory.
    const queued=downloadQueue.then(start);downloadQueue=queued.catch(()=>{});
    return await queued;
  } catch(error) {if(job.signal.aborted)throw exportSessionError();throw error;}
  finally {jobs.delete(job);}
}
async function j(folder, filename, envelope, job) {
  if (!folder || typeof folder.getFileHandle!=='function') throw new Error('VildaFileExport: niepoprawny uchwyt folderu.');
  if (!await job.wait(M(folder,job))) throw new Error('VildaFileExport: utracone uprawnienia do folderu.');
  job.check();
  const file=await folder.getFileHandle(filename,{create:true});
  job.check();
  const stream=await file.createWritable();
  // File System Access stages writes until close(). Once close has started,
  // hold the lock until the browser reports its outcome; it cannot be undone.
  const writer=typeof stream.getWriter==='function' ? stream.getWriter() : stream;
  let closing=false, aborting;
  const abort=()=>{
    if(!closing && !aborting && typeof writer.abort==='function'){
      try{aborting=Promise.resolve(writer.abort()).catch(()=>{});}catch{/* Already invalidated. */}
    }
    return aborting;
  };
  job.signal.addEventListener('abort',abort,{once:true});
  try {
    job.check();
    await writer.write(z(envelope));
    job.check();
    closing=true;
    await writer.close();
    job.check();
    return {method:'fsa',filename,folderName:folder.name||'(folder)'};
  } catch(error) {await abort();throw error;}
  finally {job.signal.removeEventListener('abort',abort);try{writer.releaseLock?.();}catch{/* Already released. */}}
}
function N(filename,envelope,job) {
  if (!o.document) throw new Error('VildaFileExport: brak document dla downloadu.');
  job.check();
  const urls=o.URL||o.webkitURL, url=urls.createObjectURL(z(envelope)), link=o.document.createElement('a');
  try {
    link.href=url;link.download=filename;o.document.body.appendChild(link);
    job.check();link.click(); // The browser owns the download from this synchronous handoff.
    return {method:'download',filename};
  } finally {setTimeout(()=>{try{urls.revokeObjectURL(url);}catch{}try{link.parentNode?.removeChild(link);}catch{}},0);}
}
async function deliverFile(job,options,filename,envelope,preferFolder=true) {
  job.check();
  const folder=await job.wait(f().getFolderHandle(job.account.userId));
  job.check();
  if (folder && y && preferFolder) {
    if (job.coordinated) {
      try{return await j(folder,filename,envelope,job);}
      catch(error){job.check();B('FSA write failed, fallback to download: '+(error?.message||error));}
    } else if(options.allowFallbackDownload===false) {
      throw Object.assign(new Error('Nie można bezpiecznie skoordynować zapisu w tym folderze.'),{code:'FILE_EXPORT_COORDINATION_UNAVAILABLE'});
    }
  }
  if (options.allowFallbackDownload===false)throw new Error('VildaFileExport: brak folderu i fallback download wyłączony.');
  return N(filename,envelope,job);
}
function E(){const e=u();try{return!!(e&&typeof e.isCloudOnlyMode=="function"&&e.isCloudOnlyMode())}catch{return!1}}function H(){const e=new Error("Konto cloud-only: kopie zapasowe s\u0105 wy\u0142\u0105czone. Dane synchronizuj\u0105 si\u0119 tylko z chmur\u0105.");return e.code="CLOUD_ONLY_NO_BACKUP",e}async function ce(patientId, options, job) {
  if(E())throw H();
  const vault=job.vault;
  const envelope=await job.wait(vault.exportPatientEnvelope(patientId));
  job.check();
  const code=typeof vault.shortHashOfPatientId==='function'?vault.shortHashOfPatientId(patientId):'00000000';
  const filename=typeof options.filename==='string' && options.filename || L(code);
  const result=await deliverFile(job,options,filename,envelope);
  job.check();S(Object.assign({patientId},result));return result;
}
// P-KLUCZ-OPISY: what this browser knows about the last account file. A key change and
// an export never overlap, so every finished export opens with the current key.
function accountFileRecord(filename) {
  return {accountFileAtISO:new Date().toISOString(),accountFileName:filename||null,recoveryKeyChangedAtISO:null};
}
async function I(options, job) {
  if(E())throw H();
  const envelope=await job.wait(job.vault.exportVaultBackup());
  job.check();
  const label=options.labelOverride?.trim() || job.account.label || 'konto';
  const filename=typeof options.filename==='string' && options.filename || C(label);
  const result=await deliverFile(job,options,filename,envelope,options.preferFolder!==false);
  const record=accountFileRecord(result.filename);
  // The automatic copy saves this together with its own date, in one write.
  if(options.record)Object.assign(options.record,record);
  else try{await job.wait(A(job.account.userId,record,job));}
  catch(error){B('Nie zapisano informacji o kopii: '+(error?.message||error));} // The file itself is complete.
  job.check();S(Object.assign({kind:'vault-backup',userId:job.account.userId},result));return result;
}
async function F(e){const n=await f().getPrefs(e)||{};return{enabled:n.autoBackupEnabled!==!1,intervalMin:typeof n.autoBackupIntervalMin=="number"&&n.autoBackupIntervalMin>0?n.autoBackupIntervalMin:v,lastBackupAtISO:n.lastVaultBackupAtISO||null,lastBackupFilename:n.lastVaultBackupFilename||null,lastBackupMethod:n.lastVaultBackupMethod||null,lastSafeguardBackupAtISO:n.lastSafeguardBackupAtISO||null,accountFileAtISO:n.accountFileAtISO||null,accountFileName:n.accountFileName||null,keyChanged:!!n.recoveryKeyChangedAtISO}}async function A(userId,changes,job) {
  const prefs=await f().getPrefs(userId)||{};
  job?.check();
  const next=Object.assign({},prefs,changes);
  await f().putPrefs(userId,next,()=>job?job.current():Bkr_tenSam(userId));
  job?.check();return next;
}
function Bkr_tenSam(e){try{const n=u();return!!(n&&n.isUnlocked()&&n.getCurrentUser()&&n.getCurrentUser().userId===e)}catch{return!1}}async function se(e){const n=u();if(!n||!n.isUnlocked())throw new Error("VildaFileExport: zaloguj si\u0119 przed zmian\u0105 ustawie\u0144 auto-backupu.");const t=n.getCurrentUser();return await A(t.userId,{autoBackupEnabled:!!e}),F(t.userId)}async function ie(e){const n=u();if(!n||!n.isUnlocked())throw new Error("VildaFileExport: zaloguj si\u0119 przed zmian\u0105 ustawie\u0144 auto-backupu.");if(typeof e!="number"||e<1||e>120)throw new Error("VildaFileExport: interwa\u0142 musi by\u0107 liczb\u0105 minut (1\u2013120).");const t=n.getCurrentUser();return await A(t.userId,{autoBackupIntervalMin:e}),F(t.userId)}async function ue(){const e=u();if(!e||!e.isUnlocked())return null;const n=e.getCurrentUser(),t=await F(n.userId),a=t.lastBackupAtISO?new Date(t.lastBackupAtISO).getTime():0,r=Date.now(),c=t.intervalMin*60*1e3,s=a?r-a:null,p=a?Math.max(0,a+c-r):0,l=E();return{enabled:t.enabled,effectivelyEnabled:t.enabled&&!l,cloudOnly:l,intervalMin:t.intervalMin,lastBackupAtISO:t.lastBackupAtISO,lastBackupFilename:t.lastBackupFilename,lastBackupMethod:t.lastBackupMethod,accountFileAtISO:t.accountFileAtISO,accountFileName:t.accountFileName,keyChanged:t.keyChanged,sinceLastMs:s,nextDueMs:p,throttled:s!=null&&s<c}}function le(){try{return!!(o.VildaSyncIntegration&&typeof o.VildaSyncIntegration.isSyncEnabled=="function"&&o.VildaSyncIntegration.isSyncEnabled())}catch{return!1}}function cloudCopy(){
  // null: a one-time session, which keeps no record and cannot export the account.
  try{return o.VildaSyncIntegration.getCloudCopyStatus();}catch{return {state:'missing'};}
}
async function de(){try{if(o.VildaSync&&typeof o.VildaSync.getSyncStatus=="function"){const e=await o.VildaSync.getSyncStatus();return e&&e.lastSyncAt||null}}catch{}return null}const R=10080*60*1e3;async function K(options,job) {
  if(E())return {skipped:true,reason:'cloud-only'};
  const account=job.account,prefs=await job.wait(F(account.userId));
  job.check();
  if(!prefs.enabled && !options.force)return {skipped:true,reason:'disabled'};
  let hasFolder=false;
  try{hasFolder=!!(y && await job.wait(f().getFolderHandle(account.userId)));}catch{/* Download fallback. */}
  job.check();
  let safeguard=false, cloudMissing=false;
  // P-KOPIA-DO-POTWIERDZENIA: only an upload confirmed by the server replaces
  // the file. The switch alone, a refused upload or a mere download does not.
  const cloud=!hasFolder && !options.force && le() ? cloudCopy()||{state:'confirmed'} : null;
  // A repeated check makes a file only for a change neither the server nor a file has.
  if(options.recheck && !(cloud && cloud.uncopied))return {skipped:true,reason:'already-copied'};
  if(cloud && cloud.state==='missing')cloudMissing=true;
  else if(cloud){
    const lastSync=await job.wait(de());job.check();
    const previous=Date.parse(prefs.lastSafeguardBackupAtISO)||0;
    const needsSafeguard=!lastSync || Date.now()-Date.parse(lastSync)>R;
    if(!needsSafeguard || (previous && Date.now()-previous<=R))return cloud.state==='waiting' ?
      {skipped:true,reason:'cloud-pending',retryInMs:cloud.retryInMs} : {skipped:true,reason:'sync-covers-backup'};
    safeguard=true;
  }
  if(!safeguard && !options.force && prefs.lastBackupAtISO){
    const remainingMs=Date.parse(prefs.lastBackupAtISO)+prefs.intervalMin*60000-Date.now();
    if(remainingMs>0)return Object.assign({skipped:true,reason:'throttled',remainingMs},cloudMissing?{retryInMs:remainingMs}:{});
  }
  let fileCovers=null;
  try{fileCovers=o.VildaSyncIntegration.beginFileCopy();}catch{/* No synchronisation module. */}
  const record={}, result=await authorizedAccountExport({filename:_(account.label),record},job);
  job.check();
  fileCovers?.();
  const now=new Date().toISOString();
  const prefsUpdate={...record,lastVaultBackupAtISO:now,lastVaultBackupFilename:result.filename,lastVaultBackupMethod:result.method};
  if(safeguard)prefsUpdate.lastSafeguardBackupAtISO=now;
  await A(account.userId,prefsUpdate,job);job.check();
  return Object.assign(safeguard?{skipped:false,reason:'safeguard'}:{skipped:false},result);
}
function AutoBackupShell() {
  try {
    const host = o.parent;
    const shell = host?.VildaShell;
    return typeof shell?.getCurrentRoute === 'function' ? { shell, document: host.document } : null;
  } catch { return null; }
}
function AutoBackupPaneLoading(host) {
  try {
    const doc = host.document, frame = doc.querySelector('#appPanes iframe.app-pane:not([hidden])');
    if (!frame) return false;
    const pane = frame.contentDocument;
    if (doc.getElementById('appShellSkeleton')?.hidden === false || !pane
        || pane.readyState !== 'complete' || !pane.documentElement.classList.contains('vilda-embedded')) return true;
    if (host.shell.getCurrentRoute() !== 'terminarz') return false;
    return !frame.contentWindow.VildaAuthUI?.isBootReady?.() || !pane.querySelector('#terminarzRoot #tzNext');
  } catch { return false; }
}
function O() {
  if (x) return;
  const vault = u();
  if (!vault || typeof vault.onPatientSaved !== 'function') { B('VildaVault niedostępny — pomijam wpięcie auto-eksportu.'); return; }
  const now = () => o.performance?.now() ?? Date.now();
  const navigationGraceMs = 4000, settledViewMs = 1500, maxWaitMs = 12000;
  let pending, recheck;
  function sessionCheck() {
    const account = vault.getCurrentUser()?.userId, session = vault.captureSyncOperationSession?.();
    return function () {
      if (!account || !vault.isUnlocked() || vault.getCurrentUser()?.userId !== account) return false;
      try { if (session !== undefined) vault.assertSyncOperationSession(session); } catch { return false; }
      return true;
    };
  }
  // A skipped copy is tried again when the upload is still unconfirmed at the
  // end of its grace period, or when the minimum interval has passed.
  function runBackup(isCurrent, options) {
    if (!isCurrent()) return;
    return K(options).then(function (result) {
      o.clearTimeout(recheck);
      if (!(result?.retryInMs >= 0)) return;
      scheduleRecheck(isCurrent, result.retryInMs + 1000);
    });
  }
  function scheduleRecheck(isCurrent, delay) {
    o.clearTimeout(recheck);
    recheck = o.setTimeout(function () {
      Promise.resolve().then(function () { return runBackup(isCurrent, { recheck: true }); })
        .catch(function (error) { P('auto-vault-backup failed', error); });
    }, delay);
  }
  // Locking or reloading drops the timer above. Two minutes let the first
  // synchronisation confirm the change before a file is made.
  function resumeRecheck() {
    if (!vault.isUnlocked?.() || !le() || !cloudCopy()?.uncopied) return;
    scheduleRecheck(sessionCheck(), 2 * 60000);
  }
  // The vault moves to a new session while it announces the unlock, so capture the
  // session only after all its listeners have run.
  vault.onUnlock?.(function () { o.setTimeout(resumeRecheck, 0); });
  resumeRecheck();
  vault.onPatientSaved(function (event) {
    if (!event?.patientId) return;
    const savedAt = now(), host = AutoBackupShell();
    // Keep the original debounce for a burst of writes. Once a backup is due,
    // a later save must not restart its maximum navigation wait.
    const alreadyDue = pending?.deferred && pending.isCurrent();
    const deadline = alreadyDue ? pending.deadline : savedAt + maxWaitMs;
    pending?.cancel();
    const account = vault.getCurrentUser()?.userId;
    if (!account) return;
    const session = vault.captureSyncOperationSession?.();
    let timer, moved = false, readySince = null;
    let route = host?.shell.getCurrentRoute();
    const observer = host && typeof o.MutationObserver === 'function' && new o.MutationObserver(() => {
      const current = host.shell.getCurrentRoute();
      if (current !== route) {
        route = current;
        moved = true;
        readySince = null;
      }
    });
    if (observer) observer.observe(host.document.documentElement, { attributes: true, attributeFilter: ['class'] });
    function isCurrent() {
      if (!vault.isUnlocked() || vault.getCurrentUser()?.userId !== account) return false;
      try { if (session !== undefined) vault.assertSyncOperationSession(session); } catch { return false; }
      return true;
    }
    function cancel() {
      if (observer) observer.disconnect();
      o.clearTimeout(timer);
      o.removeEventListener?.('pagehide', flush);
      o.document?.removeEventListener?.('visibilitychange', onVisibility);
      if (pending === job) pending = null;
    }
    function flush() {
      if (pending !== job) return;
      cancel();
      Promise.resolve().then(function () { return runBackup(isCurrent); })
        .catch(function (error) { P('auto-vault-backup failed', error); });
    }
    function onVisibility() { if (o.document.hidden) flush(); }
    function watchExit() {
      if (job.deferred) return;
      job.deferred = true;
      o.addEventListener?.('pagehide', flush);
      o.document?.addEventListener?.('visibilitychange', onVisibility);
    }
    function due() {
      if (pending !== job) return;
      if (!isCurrent()) { cancel(); return; }
      const time = now(), remaining = deadline - time;
      if (host && !host.document.hidden && remaining > 0) {
        // Allow a post-save menu click, then let a cold pane become usable.
        const grace = savedAt + navigationGraceMs - time;
        const loading = !(grace > 0 && !moved) && AutoBackupPaneLoading(host);
        if (moved) {
          if (loading) readySince = null;
          else if (readySince === null) readySince = time;
        }
        const settle = readySince === null ? 0 : readySince + settledViewMs - time;
        if (grace > 0 || loading || settle > 0) {
          watchExit();
          const wait = loading ? 150 : Math.max(grace, settle);
          timer = o.setTimeout(due, Math.min(remaining, wait));
          return;
        }
      }
      flush();
    }
    const job = { cancel, isCurrent, deadline, deferred: false };
    pending = job;
    if (alreadyDue) watchExit();
    timer = o.setTimeout(due, Math.min(Y, Math.max(0, deadline - savedAt)));
  });
  x = true;
}
/* Clinical workspace backup boundary. Resolve the real native marker before
   advertising or starting any legacy export. No backup preferences or legacy
   ciphertext formats are rewritten here. */
/* eslint-disable no-func-assign -- Narrow wrappers preserve the pinned legacy function bodies and their internal call sites. */
async function ClinicalBackupAvailability() {
  var vault = u(), user = vault && vault.getCurrentUser && vault.getCurrentUser();
  var message = 'Automatyczne kopie .wiw nie są dostępne dla dokumentacji z planami z etapami. Zapisz pełną kopię: Ustawienia → Kopie zapasowe → Kopia i odtwarzanie.';
  var reason = 'route-unavailable';
  try {
    if (!vault || !vault.isUnlocked() || !user || typeof vault.preparePatientClinicalRoute !== 'function') throw new Error('Unavailable');
    var session = typeof vault.captureSyncOperationSession === 'function' ? vault.captureSyncOperationSession() : null;
    var route = await vault.preparePatientClinicalRoute();
    if (session && typeof vault.assertSyncOperationSession === 'function') vault.assertSyncOperationSession(session);
    var current = vault.getCurrentUser();
    if (!vault.isUnlocked() || !current || current.userId !== user.userId) throw new Error('Changed');
    if (route && route.mode === 'legacy') return { supported: true };
    if (route && route.mode === 'protected-workspace') reason = 'protected-workspace';
  } catch (_) { /* An unavailable/unverified marker never authorizes legacy export. */ }
  if (reason === 'route-unavailable') message = 'Nie można potwierdzić dostępności kopii .wiw dla tego konta. Kopia automatyczna nie jest aktywna. Otwórz „Kopia i odtwarzanie” w Ustawieniach.';
  return { supported: false, reason: reason, message: message,
    recoveryAvailable: !!(vault && typeof vault.showPatientWorkspaceRecovery === 'function') };
}
function ClinicalBackupError(status) {
  var error = new Error(status.message); error.code = 'CLINICAL_WORKSPACE_LEGACY_BACKUP_UNAVAILABLE'; return error;
}
const ClinicalBackupOriginalStatus = ue, ClinicalBackupOriginalAuto = K;
const ClinicalBackupOriginalAccount = I, ClinicalBackupOriginalPatient = ce;
const ClinicalBackupOriginalEnabled = se, ClinicalBackupOriginalInterval = ie;
ue = async function () {
  var vault = u(); if (!vault || !vault.isUnlocked()) return null;
  // The cloud line in Settings: null when sync is off or the session keeps no record.
  var cloud = null;
  var availability = await ClinicalBackupAvailability();
  if (availability.supported) {
    var legacyStatus = await ClinicalBackupOriginalStatus();
    if (legacyStatus && !legacyStatus.cloudOnly && le()) {
      var folder = null;
      try { folder = y && await f().getFolderHandle(vault.getCurrentUser().userId); } catch { /* Downloads are used. */ }
      cloud = cloudCopy();
      if (cloud) cloud = Object.assign({}, cloud, { hasFolder: !!folder });
    }
    availability = await ClinicalBackupAvailability();
    if (availability.supported) return legacyStatus && Object.assign({}, legacyStatus, { cloud: cloud });
  }
  return Object.assign({}, availability, { enabled: false, effectivelyEnabled: false,
    cloudOnly: E(), intervalMin: null, lastBackupAtISO: null, lastBackupFilename: null,
    lastBackupMethod: null, sinceLastMs: null, nextDueMs: null, throttled: false });
};
K = async function (options) {
  const vault=u();if(!vault || !vault.isUnlocked())return {skipped:true,reason:'locked'};
  return runFileExport(async job=>{
    const status=await job.wait(ClinicalBackupAvailability());
    if(!status.supported)return {skipped:true,reason:status.reason,message:status.message,supported:false};
    job.check();return ClinicalBackupOriginalAuto(options||{},job);
  });
};
// After a new recovery key the last file still needs the previous one. The note is
// saved before the change, so a lock or a closed page cannot lose it. The export
// queue keeps files made with the old key from clearing it.
function changeRecoveryKey(change) {
  let failure=null;
  return runFileExport(async job=>{
    const userId=job.account.userId;
    let previous=null;
    try {
      previous=(await job.wait(f().getPrefs(userId)))?.recoveryKeyChangedAtISO||null;
      await job.wait(A(userId,{recoveryKeyChangedAtISO:new Date().toISOString()},job));
    } catch(error) {job.check();B('Nie zapisano informacji o zmianie klucza: '+(error?.message||error));}
    job.check();
    try{return await change();}
    catch(error) {
      failure=error;
      // SESSION_CHANGED can follow a completed change, so the note stays.
      if(error?.code!=='SESSION_CHANGED')try{await A(userId,{recoveryKeyChangedAtISO:previous},job);}catch{/* The next export clears it. */}
      throw error;
    }
  }).catch(error=>{throw failure||error;}); // A lock must not turn "maybe changed" into "not changed".
}
// 'key-changed', 'no-file', 'old-file', 'cloud-only-copy' or null. Decrypts the
// patient headers, so only Settings asks for it.
async function getAccountFileAdvice() {
  const vault=u(), userId=vault?.isUnlocked() && vault.getCurrentUser()?.userId;
  if(!userId || /^eph[:-]/.test(userId))return null;
  const status=await ue();
  if(!status || status.supported===false || status.cloudOnly)return null;
  const patients=[...await vault.listPatients(),...await vault.listExternalPatients()];
  if(!Bkr_tenSam(userId) || !patients.length)return null;
  const time=value=>Date.parse(value)||0;
  const last=Math.max(time(status.accountFileAtISO),time(status.lastBackupAtISO));
  if(status.keyChanged && last)return 'key-changed';
  if(status.cloud && status.cloud.state!=='missing')return last ? null : 'cloud-only-copy';
  if(!last)return 'no-file';
  const changed=patients.reduce((newest,patient)=>Math.max(newest,time(patient.lastSavedAtISO)),0);
  return Date.now()-last>R && changed>last ? 'old-file' : null;
}
async function authorizedAccountExport(options,job){
  const status=await job.wait(ClinicalBackupAvailability());
  if(!status.supported)throw ClinicalBackupError(status);
  job.check();return ClinicalBackupOriginalAccount(options,job);
}
function ClinicalBackupLegacyOnly(original) {
  return async function () {
    var status = await ClinicalBackupAvailability();
    if (!status.supported) throw ClinicalBackupError(status);
    return original.apply(this, arguments);
  };
}
I = options=>runFileExport(job=>authorizedAccountExport(options||{},job));
ce = (patientId,options)=>runFileExport(async job=>{
  const status=await job.wait(ClinicalBackupAvailability());
  if(!status.supported)throw ClinicalBackupError(status);
  job.check();return ClinicalBackupOriginalPatient(patientId,options||{},job);
});
se = ClinicalBackupLegacyOnly(ClinicalBackupOriginalEnabled);
ie = ClinicalBackupLegacyOnly(ClinicalBackupOriginalInterval);
/* eslint-enable no-func-assign */
const pe={__vildaFileExport:!0,VERSION:q,STEP:X,SUPPORTS_FSA:y,DB_NAME:U,setStorageAdapter:te,requestFolderHandle:T,setFolderForCurrentUser:ne,clearFolderForCurrentUser:re,getFolderInfoForCurrentUser:ae,exportPatient:ce,exportVaultBackupToFile:I,buildFilename:L,buildVaultBackupFilename:C,buildVaultBackupFilenameStable:_,onExport:$,bindToVault:O,tryAutoVaultBackup:K,setAutoBackupEnabled:se,setAutoBackupInterval:ie,getAutoBackupStatus:ue,getAccountFileAdvice,changeRecoveryKey,AUTO_VAULT_BACKUP_DEFAULT_INTERVAL_MIN:v};if(o.VildaFileExport=pe,o.document)if(o.document.readyState==="loading")o.document.addEventListener("DOMContentLoaded",function(){O()},{once:!0});else try{O()}catch(e){P("autostart bindToVault",e)}})(typeof window<"u"?window:typeof globalThis<"u"?globalThis:null);
