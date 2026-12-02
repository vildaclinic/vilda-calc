(function(o){"use strict";if(!o||o.VildaFileExport&&o.VildaFileExport.__vildaFileExport)return;const q="1.3.0",X="8R-9a",U="vilda_export_settings",G=1,w="folderHandlesByUser",k="preferencesByUser",J="wagaiwzrost_pacjent_",V=".wiw",v=5,ke=!0,y=!!(o.window&&typeof o.window.showDirectoryPicker=="function");let x=!1,g=null;const Y=2e3,D=[];function u(){return o.VildaVault||null}function B(e){if(typeof o.vildaLogAppWarn=="function")try{o.vildaLogAppWarn("vilda_file_export",e);return}catch{}o.console&&typeof o.console.warn=="function"&&o.console.warn("[VildaFileExport] "+e)}function P(e,n){if(typeof o.vildaLogAppError=="function")try{o.vildaLogAppError("vilda_file_export",e,n);return}catch{}o.console&&typeof o.console.error=="function"&&o.console.error("[VildaFileExport] "+e,n)}function S(e){D.forEach(function(n){try{n(e)}catch{}})}function $(e){typeof e=="function"&&D.push(e)}function Q(){function e(){return new Promise(function(t,a){const r=o.indexedDB.open(U,G);r.onupgradeneeded=function(c){const s=c.target.result;s.objectStoreNames.contains(w)||s.createObjectStore(w,{keyPath:"userId"}),s.objectStoreNames.contains(k)||s.createObjectStore(k,{keyPath:"userId"})},r.onsuccess=function(){t(r.result)},r.onerror=function(){a(r.error)}})}function n(t){return new Promise(function(a,r){t.onsuccess=function(){a(t.result)},t.onerror=function(){r(t.error)}})}return{async getFolderHandle(t){const r=(await e()).transaction(w,"readonly").objectStore(w),c=await n(r.get(t));return c?c.handle:null},async putFolderHandle(t,a,Bkr_g){const Bkr_d=await e();if(Bkr_g&&!Bkr_g()){try{Bkr_d.close()}catch{}return!1}const c=Bkr_d.transaction(w,"readwrite").objectStore(w);return await n(c.put({userId:t,handle:a})),!0},async deleteFolderHandle(t){const r=(await e()).transaction(w,"readwrite").objectStore(w);return await n(r.delete(t)),!0},async getPrefs(t){const r=(await e()).transaction(k,"readonly").objectStore(k),c=await n(r.get(t));return c||null},async putPrefs(t,a,Bkr_g){const Bkr_d=await e();if(Bkr_g&&!Bkr_g()){try{Bkr_d.close()}catch{}return!1}const c=Bkr_d.transaction(k,"readwrite").objectStore(k);return await n(c.put(Object.assign({},a,{userId:t}))),!0}}}function ee(){const e=new Map,n=new Map;return{async getFolderHandle(t){return e.has(t)?e.get(t):null},async putFolderHandle(t,a){return e.set(t,a),!0},async deleteFolderHandle(t){return e.delete(t),!0},async getPrefs(t){return n.has(t)?Object.assign({},n.get(t)):null},async putPrefs(t,a){return n.set(t,Object.assign({},a)),!0}}}function f(){return g||(o.indexedDB&&typeof o.indexedDB.open=="function"?g=Q():g=ee(),g)}function te(e){g=e||null}async function T(){if(!y)throw new Error("VildaFileExport: File System Access API niedost\u0119pne w tej przegl\u0105darce.");return await o.window.showDirectoryPicker({id:"vilda-vault-export",mode:"readwrite",startIn:"documents"})}async function M(e){if(!e||typeof e.requestPermission!="function")return!1;let n="prompt";try{n=await e.queryPermission({mode:"readwrite"})}catch{}if(n==="granted")return!0;try{n=await e.requestPermission({mode:"readwrite"})}catch{}return n==="granted"}async function ne(){const e=u();if(!e||!e.isUnlocked())throw new Error("VildaFileExport: zaloguj si\u0119 przed wyborem folderu kopii.");const n=e.getCurrentUser(),t=await T();if(!await M(t))throw new Error("VildaFileExport: brak uprawnie\u0144 do zapisu w wybranym folderze.");if(!await f().putFolderHandle(n.userId,t,function(){return Bkr_tenSam(n.userId)}))throw new Error("VildaFileExport: zaloguj si\u0119 przed wyborem folderu kopii.");return{name:t.name||"(folder)"}}async function re(){const e=u();if(!e||!e.isUnlocked())return!1;const n=e.getCurrentUser();return await f().deleteFolderHandle(n.userId),!0}async function ae(){const e=u();if(!e||!e.isUnlocked())return{supported:y,hasFolder:!1};const n=e.getCurrentUser(),t=await f().getFolderHandle(n.userId);return{supported:y,hasFolder:!!t,folderName:t&&t.name||null}}function L(e){const n=typeof e=="string"&&/^[0-9a-f]+$/i.test(e)?e:"00000000";return J+n+V}function oe(e){return(typeof e=="string"&&e.trim().length?e.trim():"konto").replace(/ą/g,"a").replace(/ć/g,"c").replace(/ę/g,"e").replace(/ł/g,"l").replace(/ń/g,"n").replace(/ó/g,"o").replace(/ś/g,"s").replace(/ź/g,"z").replace(/ż/g,"z").replace(/Ą/g,"A").replace(/Ć/g,"C").replace(/Ę/g,"E").replace(/Ł/g,"L").replace(/Ń/g,"N").replace(/Ó/g,"O").replace(/Ś/g,"S").replace(/Ź/g,"Z").replace(/Ż/g,"Z").replace(/\s+/g,"_").replace(/[\\/:*?"<>|]/g,"-").replace(/[^A-Za-z0-9_\-\.]/g,"").slice(0,40)||"konto"}function _(e){return"wagaiwzrost_konto_"+oe(e)+V}function C(e){const a=(typeof e=="string"&&e.trim().length?e.trim():"konto").replace(/ą/g,"a").replace(/ć/g,"c").replace(/ę/g,"e").replace(/ł/g,"l").replace(/ń/g,"n").replace(/ó/g,"o").replace(/ś/g,"s").replace(/ź/g,"z").replace(/ż/g,"z").replace(/Ą/g,"A").replace(/Ć/g,"C").replace(/Ę/g,"E").replace(/Ł/g,"L").replace(/Ń/g,"N").replace(/Ó/g,"O").replace(/Ś/g,"S").replace(/Ź/g,"Z").replace(/Ż/g,"Z").replace(/\s+/g,"_").replace(/[\\/:*?"<>|]/g,"-").replace(/[^A-Za-z0-9_\-\.]/g,"").slice(0,40)||"konto",r=function(){var q=new Date();return new Date(q.getTime()-q.getTimezoneOffset()*6e4).toISOString().slice(0,10)}();return"wagaiwzrost_konto_"+a+"_"+r+V}function z(e){const n=JSON.stringify(e,null,2);return new o.Blob([n],{type:"application/octet-stream"})}async function j(e,n,t){if(!e||typeof e.getFileHandle!="function")throw new Error("VildaFileExport: niepoprawny uchwyt folderu.");if(!await M(e))throw new Error("VildaFileExport: utracone uprawnienia do folderu.");const c=await(await e.getFileHandle(n,{create:!0})).createWritable();return await c.write(z(t)),await c.close(),{method:"fsa",filename:n,folderName:e.name||"(folder)"}}function N(e,n){if(!o.document)throw new Error("VildaFileExport: brak document dla downloadu.");const t=z(n),a=(o.URL||o.webkitURL).createObjectURL(t),r=o.document.createElement("a");return r.href=a,r.download=e,o.document.body.appendChild(r),r.click(),setTimeout(function(){try{(o.URL||o.webkitURL).revokeObjectURL(a)}catch{}try{r.parentNode&&r.parentNode.removeChild(r)}catch{}},0),{method:"download",filename:e}}function E(){const e=u();try{return!!(e&&typeof e.isCloudOnlyMode=="function"&&e.isCloudOnlyMode())}catch{return!1}}function H(){const e=new Error("Konto cloud-only: kopie zapasowe s\u0105 wy\u0142\u0105czone. Dane synchronizuj\u0105 si\u0119 tylko z chmur\u0105.");return e.code="CLOUD_ONLY_NO_BACKUP",e}async function ce(e,n){const t=u();if(!t||!t.isUnlocked())throw new Error("VildaFileExport: zaloguj si\u0119 przed eksportem.");if(E())throw H();const a=n||{},r=await t.exportPatientEnvelope(e),c=typeof t.shortHashOfPatientId=="function"?t.shortHashOfPatientId(e):"00000000",s=typeof a.filename=="string"&&a.filename?a.filename:L(c),p=t.getCurrentUser(),l=await f().getFolderHandle(p.userId);if(l&&y)try{const d=await j(l,s,r);return S(Object.assign({patientId:e},d)),d}catch(d){B("FSA write failed, fallback to download: "+(d&&d.message?d.message:d))}if(a.allowFallbackDownload===!1)throw new Error("VildaFileExport: brak folderu i fallback download wy\u0142\u0105czony.");const i=N(s,r);return S(Object.assign({patientId:e},i)),i}async function I(e){const n=u();if(!n||!n.isUnlocked())throw new Error("VildaFileExport: zaloguj si\u0119 przed eksportem kopii konta.");if(E())throw H();const t=e||{},a=await n.exportVaultBackup(),r=n.getCurrentUser(),c=t.labelOverride&&t.labelOverride.trim()||r&&r.label||"konto",s=typeof t.filename=="string"&&t.filename?t.filename:C(c),p=await f().getFolderHandle(r.userId);if(p&&y&&t.preferFolder!==!1)try{const i=await j(p,s,a);return S(Object.assign({kind:"vault-backup",userId:r.userId},i)),i}catch(i){B("FSA vault backup failed, fallback to download: "+(i&&i.message?i.message:i))}if(t.allowFallbackDownload===!1)throw new Error("VildaFileExport: brak folderu i fallback download wy\u0142\u0105czony.");const l=N(s,a);return S(Object.assign({kind:"vault-backup",userId:r.userId},l)),l}async function F(e){const n=await f().getPrefs(e)||{};return{enabled:n.autoBackupEnabled!==!1,intervalMin:typeof n.autoBackupIntervalMin=="number"&&n.autoBackupIntervalMin>0?n.autoBackupIntervalMin:v,lastBackupAtISO:n.lastVaultBackupAtISO||null,lastBackupFilename:n.lastVaultBackupFilename||null,lastBackupMethod:n.lastVaultBackupMethod||null,lastSafeguardBackupAtISO:n.lastSafeguardBackupAtISO||null}}async function A(e,n){const t=await f().getPrefs(e)||{},a=Object.assign({},t,n);return await f().putPrefs(e,a,function(){return Bkr_tenSam(e)}),a}function Bkr_tenSam(e){try{const n=u();return!!(n&&n.isUnlocked()&&n.getCurrentUser()&&n.getCurrentUser().userId===e)}catch{return!1}}async function se(e){const n=u();if(!n||!n.isUnlocked())throw new Error("VildaFileExport: zaloguj si\u0119 przed zmian\u0105 ustawie\u0144 auto-backupu.");const t=n.getCurrentUser();return await A(t.userId,{autoBackupEnabled:!!e}),F(t.userId)}async function ie(e){const n=u();if(!n||!n.isUnlocked())throw new Error("VildaFileExport: zaloguj si\u0119 przed zmian\u0105 ustawie\u0144 auto-backupu.");if(typeof e!="number"||e<1||e>120)throw new Error("VildaFileExport: interwa\u0142 musi by\u0107 liczb\u0105 minut (1\u2013120).");const t=n.getCurrentUser();return await A(t.userId,{autoBackupIntervalMin:e}),F(t.userId)}async function ue(){const e=u();if(!e||!e.isUnlocked())return null;const n=e.getCurrentUser(),t=await F(n.userId),a=t.lastBackupAtISO?new Date(t.lastBackupAtISO).getTime():0,r=Date.now(),c=t.intervalMin*60*1e3,s=a?r-a:null,p=a?Math.max(0,a+c-r):0,l=E();return{enabled:t.enabled,effectivelyEnabled:t.enabled&&!l,cloudOnly:l,intervalMin:t.intervalMin,lastBackupAtISO:t.lastBackupAtISO,lastBackupFilename:t.lastBackupFilename,lastBackupMethod:t.lastBackupMethod,sinceLastMs:s,nextDueMs:p,throttled:s!=null&&s<c}}function le(){try{return!!(o.VildaSyncIntegration&&typeof o.VildaSyncIntegration.isSyncEnabled=="function"&&o.VildaSyncIntegration.isSyncEnabled())}catch{return!1}}async function de(){try{if(o.VildaSync&&typeof o.VildaSync.getSyncStatus=="function"){const e=await o.VildaSync.getSyncStatus();return e&&e.lastSyncAt||null}}catch{}return null}const R=10080*60*1e3;async function K(e){const n=u();if(!n||!n.isUnlocked())return{skipped:!0,reason:"locked"};if(E())return{skipped:!0,reason:"cloud-only"};const t=e||{},a=n.getCurrentUser(),r=await F(a.userId);if(!r.enabled&&!t.force)return{skipped:!0,reason:"disabled"};let c=!1;try{c=!!((y?await f().getFolderHandle(a.userId):null)&&y)}catch{c=!1}if(!c&&!t.force&&le()){const h=await de(),fe=!h||Date.now()-new Date(h).getTime()>R,W=r.lastSafeguardBackupAtISO?new Date(r.lastSafeguardBackupAtISO).getTime():0,we=!W||Date.now()-W>R;if(!(fe&&we))return{skipped:!0,reason:"sync-covers-backup"};const ye=_(a.label),b=await I({filename:ye}),Z=new Date().toISOString();return await A(a.userId,{lastSafeguardBackupAtISO:Z,lastVaultBackupAtISO:Z,lastVaultBackupFilename:b.filename,lastVaultBackupMethod:b.method}),Object.assign({skipped:!1,reason:"safeguard"},b)}const s=r.intervalMin*60*1e3,p=r.lastBackupAtISO?new Date(r.lastBackupAtISO).getTime():0,l=Date.now();if(!t.force&&p>0&&l-p<s)return{skipped:!0,reason:"throttled",remainingMs:s-(l-p)};const i=_(a.label),d=await I({filename:i});return await A(a.userId,{lastVaultBackupAtISO:new Date().toISOString(),lastVaultBackupFilename:d.filename,lastVaultBackupMethod:d.method}),Object.assign({skipped:!1},d)}function AutoBackupShell() {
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
  let pending;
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
      Promise.resolve().then(function () { if (isCurrent()) return K(); })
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
  var availability = await ClinicalBackupAvailability();
  if (availability.supported) {
    var legacyStatus = await ClinicalBackupOriginalStatus();
    availability = await ClinicalBackupAvailability();
    if (availability.supported) return legacyStatus;
  }
  return Object.assign({}, availability, { enabled: false, effectivelyEnabled: false,
    cloudOnly: E(), intervalMin: null, lastBackupAtISO: null, lastBackupFilename: null,
    lastBackupMethod: null, sinceLastMs: null, nextDueMs: null, throttled: false });
};
K = async function (options) {
  var vault = u(); if (!vault || !vault.isUnlocked()) return { skipped: true, reason: 'locked' };
  var status = await ClinicalBackupAvailability();
  if (!status.supported) return { skipped: true, reason: status.reason, message: status.message, supported: false };
  return ClinicalBackupOriginalAuto(options);
};
function ClinicalBackupLegacyOnly(original) {
  return async function () {
    var status = await ClinicalBackupAvailability();
    if (!status.supported) throw ClinicalBackupError(status);
    return original.apply(this, arguments);
  };
}
I = ClinicalBackupLegacyOnly(ClinicalBackupOriginalAccount);
ce = ClinicalBackupLegacyOnly(ClinicalBackupOriginalPatient);
se = ClinicalBackupLegacyOnly(ClinicalBackupOriginalEnabled);
ie = ClinicalBackupLegacyOnly(ClinicalBackupOriginalInterval);
/* eslint-enable no-func-assign */
const pe={__vildaFileExport:!0,VERSION:q,STEP:X,SUPPORTS_FSA:y,DB_NAME:U,setStorageAdapter:te,requestFolderHandle:T,setFolderForCurrentUser:ne,clearFolderForCurrentUser:re,getFolderInfoForCurrentUser:ae,exportPatient:ce,exportVaultBackupToFile:I,buildFilename:L,buildVaultBackupFilename:C,buildVaultBackupFilenameStable:_,onExport:$,bindToVault:O,tryAutoVaultBackup:K,setAutoBackupEnabled:se,setAutoBackupInterval:ie,getAutoBackupStatus:ue,AUTO_VAULT_BACKUP_DEFAULT_INTERVAL_MIN:v};if(o.VildaFileExport=pe,o.document)if(o.document.readyState==="loading")o.document.addEventListener("DOMContentLoaded",function(){O()},{once:!0});else try{O()}catch(e){P("autostart bindToVault",e)}})(typeof window<"u"?window:typeof globalThis<"u"?globalThis:null);
