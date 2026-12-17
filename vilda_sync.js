(function(o){"use strict";
/* The vault owns clinical format selection. A public receipt or the independent
 * template-library channel never authorizes a clinical transport. The absent
 * method is only compatibility with old bundles/test doubles; a present method
 * returning anything other than the explicit legacy descriptor fails closed.
 * The ordinary inactive path is synchronous and does no identity/storage I/O. */
// Clinical sync dispatch only. Existing template transport and every legacy
// HTTP/payload/identity guard remain byte-for-byte in the generated runtime.
var WorkspaceSyncFlight = null, WorkspaceSyncLastAck = null, WorkspaceSyncGeneration = 0, WorkspaceSyncBoundVaults = [];

function WorkspaceSyncOwner(vault) {
  var user = vault && typeof vault.getCurrentUser === 'function' ? vault.getCurrentUser() : null;
  return user && typeof user.userId === 'string' ? user.userId : null;
}
function WorkspaceSyncBind(vault) {
  if (!vault || WorkspaceSyncBoundVaults.indexOf(vault) >= 0 || typeof vault.onLock !== 'function') return;
  WorkspaceSyncBoundVaults.push(vault);
  vault.onLock(function () {
    WorkspaceSyncGeneration++;
    if (WorkspaceSyncFlight && WorkspaceSyncFlight.vault === vault) WorkspaceSyncFlight = null;
    if (WorkspaceSyncLastAck && WorkspaceSyncLastAck.vault === vault) WorkspaceSyncLastAck = null;
  });
}
function WorkspaceSyncCheck(vault, owner, generation) {
  if (o.VildaVault !== vault || !vault || typeof vault.isUnlocked !== 'function' || !vault.isUnlocked()
    || WorkspaceSyncOwner(vault) !== owner || generation !== WorkspaceSyncGeneration) throw u('Sesja synchronizacji została zmieniona.', 'SESSION_CHANGED');
}
function WorkspaceSyncStatusShape(value) {
  if (!value || typeof value !== 'object' || !Number.isSafeInteger(value.revision) || value.revision < 1
    || !Number.isSafeInteger(value.pendingCount) || value.pendingCount < 0
    || !Number.isSafeInteger(value.conflictCount) || value.conflictCount < 0
    || !Number.isSafeInteger(value.remoteHeadSeq) || value.remoteHeadSeq < 0
    || typeof value.bootstrapRequired !== 'boolean' || typeof value.localWriteAvailable !== 'boolean'
    || !['synced', 'pending', 'conflict', 'bootstrap-required', 'not-admitted'].includes(value.status))
    throw u('Nie można potwierdzić stanu synchronizacji danych pacjentów.', 'CLINICAL_WORKSPACE_STATUS_INVALID');
  return { status: value.status, revision: value.revision, pendingCount: value.pendingCount,
    conflictCount: value.conflictCount, remoteHeadSeq: value.remoteHeadSeq,
    bootstrapRequired: value.bootstrapRequired, localWriteAvailable: value.localWriteAvailable };
}
async function WorkspaceSyncPrepared(operation) {
  var vault = I(), owner = WorkspaceSyncOwner(vault);
  WorkspaceSyncBind(vault); var generation = WorkspaceSyncGeneration;
  if (typeof vault.preparePatientClinicalRoute !== 'function') return { vault: vault, owner: owner, generation: generation, mode: 'legacy' };
  var selection = await vault.preparePatientClinicalRoute();
  WorkspaceSyncCheck(vault, owner, generation);
  if (selection && selection.mode === 'legacy') return { vault: vault, owner: owner, generation: generation, mode: 'legacy' };
  if (!selection || selection.mode !== 'protected-workspace' || typeof vault.syncPatientWorkspace !== 'function'
    || typeof vault.getPatientWorkspaceStatus !== 'function') {
    var error = PatientClinicalRouteFailure(operation) || u('Dane pacjentów nie są jeszcze gotowe do synchronizacji.', 'CLINICAL_WORKSPACE_NOT_READY');
    throw error;
  }
  return { vault: vault, owner: owner, generation: generation, mode: 'protected-workspace' };
}
function WorkspaceSyncUnsent(status) {
  var code = status.conflictCount || status.status === 'conflict' ? 'CLINICAL_WORKSPACE_CONFLICT'
    : status.pendingCount || status.status === 'pending' ? 'CLINICAL_WORKSPACE_PENDING' : 'CLINICAL_WORKSPACE_NOT_READY';
  var message = code === 'CLINICAL_WORKSPACE_CONFLICT' ? 'Zachowano obie wersje zmian. Uzgodnij je przed dalszą synchronizacją.'
    : code === 'CLINICAL_WORKSPACE_PENDING' ? 'Zmiany zapisano na tym urządzeniu i oczekują na synchronizację.'
      : 'Najpierw zakończ przygotowanie danych pacjentów.';
  return u(message, code, { patientWorkspace: true, workspaceStatus: status });
}
function WorkspaceSyncNative(context, operation, refresh) {
  var vault = context.vault, owner = context.owner, generation = context.generation, current = WorkspaceSyncFlight;
  if (current && current.vault === vault && current.owner === owner && current.generation === generation) {
    if (refresh && !current.refresh) return current.promise.then(function () {
      WorkspaceSyncCheck(vault, owner, generation); return WorkspaceSyncNative(context, operation, true);
    });
    return current.promise;
  }
  var flight = { vault: vault, owner: owner, generation: generation, refresh: refresh, promise: null };
  flight.promise = Promise.resolve().then(async function () {
    WorkspaceSyncCheck(vault, owner, generation);
    y(L, { operation: operation, patientWorkspace: true });
    var before = WorkspaceSyncStatusShape(await vault.getPatientWorkspaceStatus());
    WorkspaceSyncCheck(vault, owner, generation);
    if (o.navigator && o.navigator.onLine === false) throw u('Brak połączenia. Zmiany pozostają zapisane na tym urządzeniu.',
      'CLINICAL_WORKSPACE_OFFLINE', { patientWorkspace: true, workspaceStatus: before });
    var status = WorkspaceSyncStatusShape(await vault.syncPatientWorkspace({ refresh: refresh }));
    WorkspaceSyncCheck(vault, owner, generation);
    if (status.status !== 'synced' || status.pendingCount || status.conflictCount || status.bootstrapRequired
      || status.remoteHeadSeq < 1) throw WorkspaceSyncUnsent(status);
    WorkspaceSyncLastAck = { vault: vault, owner: owner, at: new Date().toISOString(), revision: status.revision };
    var result = { action: 'workspace-synced', patientWorkspace: true, updated: status.revision !== before.revision, status: status };
    y(p, { operation: operation, patientWorkspace: true, result: result });
    return result;
  }).catch(function (error) {
    try { WorkspaceSyncCheck(vault, owner, generation); } catch (changed) { error = changed; }
    if (error && error.code !== 'SESSION_CHANGED') y(k, { operation: operation, patientWorkspace: true, error: error });
    throw error;
  });
  WorkspaceSyncFlight = flight;
  function WorkspaceSyncFinish() { if (WorkspaceSyncFlight === flight) WorkspaceSyncFlight = null; }
  flight.promise.then(WorkspaceSyncFinish, WorkspaceSyncFinish);
  return flight.promise;
}
function WorkspaceSyncDispatch(operation, refresh, legacy) {
  // An old vault bundle has no protected-route selector. Keep its original
  // promise and microtask ordering: wrapping that promise can start a second
  // full upload before the existing keepalive queue has joined its callers.
  var vault = o.VildaVault;
  if (vault && typeof vault.preparePatientClinicalRoute !== 'function') return legacy();
  return WorkspaceSyncPrepared('sync-' + operation).then(function (context) {
    if (context.mode === 'legacy') {
      WorkspaceSyncCheck(context.vault, context.owner, context.generation);
      return legacy();
    }
    return WorkspaceSyncNative(context, operation, refresh);
  }, function (error) {
    if (error && error.code !== 'SESSION_CHANGED') y(k, { operation: operation, patientWorkspace: true, error: error });
    throw error;
  });
}
async function WorkspaceSyncReadStatus(legacy) {
  var context = await WorkspaceSyncPrepared('sync-status');
  if (context.mode === 'legacy') return legacy();
  var status = WorkspaceSyncStatusShape(await context.vault.getPatientWorkspaceStatus());
  WorkspaceSyncCheck(context.vault, context.owner, context.generation);
  var ack = WorkspaceSyncLastAck;
  return { registered: status.remoteHeadSeq > 0, localEtag: null,
    lastSyncAt: ack && ack.vault === context.vault && ack.owner === context.owner && ack.revision === status.revision ? ack.at : null,
    patientWorkspace: true, status: status.status, revision: status.revision, pendingCount: status.pendingCount,
    conflictCount: status.conflictCount, remoteHeadSeq: status.remoteHeadSeq, bootstrapRequired: status.bootstrapRequired };
}
function PatientClinicalRouteFailure(operation) {
  var vault = o && o.VildaVault;
  if (!vault) return null;
  var code = "PATIENT_AUTHORITY_UNAVAILABLE";
  try {
    var select = vault.selectPatientClinicalRoute;
    if (select === undefined) return null;
    var selection = typeof select === "function" ? select.call(vault, operation) : null;
    if (selection && selection.mode === "legacy" && selection.writeAvailable === false) return null;
    if (selection && typeof selection.code === "string" && selection.code) code = selection.code;
  } catch (cause) {
    if (cause && cause.code === "SESSION_CHANGED") code = "SESSION_CHANGED";
  }
  var error = new Error("Ta operacja wymaga zgodnego formatu danych pacjentów.");
  error.code = code;
  error.patientClinicalUnavailable = true;
  error.operation = operation;
  return error;
}
function PatientClinicalRequireLegacy(operation) {
  var error = PatientClinicalRouteFailure(operation);
  if (error) throw error;
}
function PatientClinicalRejected(operation) {
  var error = PatientClinicalRouteFailure(operation);
  return error ? Promise.reject(error) : null;
}
function PatientClinicalLoadState(slotId) {
  PatientClinicalRequireLegacy("sync-state-read");
  return m(slotId);
}
function PatientClinicalSaveState(slotId, state) {
  PatientClinicalRequireLegacy("sync-state-write");
  return T(slotId, state);
}
function PatientClinicalClearState(slotId) {
  PatientClinicalRequireLegacy("sync-state-clear");
  return C(slotId);
}
var Ct="vilda-sync-state-v1",jt="https://vilda-sync.maciej-4b9.workers.dev",N=3,Mt=3e4,ct=15e3,st=1e3,Ot=16384,L=[],p=[],k=[];async function G(t,e){var a=crypto.getRandomValues(new Uint8Array(12)),r=await crypto.subtle.encrypt({name:"AES-GCM",iv:a},e,t),n=new Uint8Array(12+r.byteLength);return n.set(a,0),n.set(new Uint8Array(r),12),n.buffer}async function ut(t,e){var a=new Uint8Array(t);if(a.length<28)throw new Error("VildaSync: nieprawid\u0142owy format bloba (za kr\xF3tki: "+a.length+" bajt\xF3w).");var r=a.slice(0,12),n=a.slice(12);return crypto.subtle.decrypt({name:"AES-GCM",iv:r},e,n)}/* P-SYNC-MOST (decyzja wlasciciela 2026-10-07; most przed synchronizacja przyrostowa, docs/SYNC_PRZYROSTOWA_PLAN.md etap 0). Pelna wysylka sejfu ~21-24 MB nie miescila sie w 30 s (iPhone: TIMEOUT) ani nie przechodzila przez serwer (komputer: Failed to fetch). (1) Bajty JSON ladunku od Bgz_PROG wzwyz sa kompresowane gzipem PRZED szyfrowaniem (CompressionStream). Brak API albo wylacznik localStorage vilda-sync-gzip-v1=0 -> wysylka bez kompresji, jak dotad. Format na drucie bez zmian: IV(12)||AES-GCM(syncEncKey). (2) Czytelnik po odszyfrowaniu rozpoznaje gzip po bajtach 1F 8B (JSON.stringify obiektu zaczyna sie od 7B "{"); inne dane czyta jak dotad. (3) Zadanie z cialem bloba ma limit czasu 30 s + 1 s na kazde 100 kB, najwyzej Bgz_SUFIT. */var Bgz_PROG=4194304,Bgz_SUFIT=18e4;function Bgz_czas(t){var e=t&&typeof t.byteLength=="number"?t.byteLength:0;return Math.min(Bgz_SUFIT,Mt+Math.ceil(e/100))}function Bgz_prog(){var t=o.VILDA_SYNC_GZIP_MIN_BYTES;return typeof t=="number"&&t>=0?t:Bgz_PROG}function Bgz_zapis(){try{if(o.localStorage&&o.localStorage.getItem("vilda-sync-gzip-v1")==="0")return!1}catch{}return typeof CompressionStream=="function"}async function Bgz_strumien(t,e){var a=e.writable.getWriter();a.write(t).catch(function(){});a.close().catch(function(){});return new Uint8Array(await new Response(e.readable).arrayBuffer())}async function Bgz_pakuj(t){
if(t && t.byteLength > o.VildaNetworkBody.limits.decodedVault) throw u("Dane przekraczają limit pełnej synchronizacji.", "SYNC_PAYLOAD_TOO_LARGE");
if(!t||t.length<Bgz_prog()||!Bgz_zapis())return t;try{var a=await Bgz_strumien(t,new CompressionStream("gzip"));/* P-SYNC-MOST-STOPKA: przyjmuj tylko kompletny gzip. Safari/iOS 16.4-16.5 (WebKit przed 263997@main, poprawka w Safari 16.6) ucina koniec strumienia przy flush, gdy ostatni blok ze stopka przekracza 16 KiB; ucinek trafilby do chmury i zablokowal pobieranie na pozostalych urzadzeniach (DECOMPRESS_FAILED). Stopka gzip konczy sie ISIZE = dlugosc wejscia mod 2^32 (RFC 1952). Inaczej: wysylka jawna, jak przed P-SYNC-MOST. */var Bgn=a.length;return Bgn>=18&&Bgn<t.length&&a[0]===31&&a[1]===139&&(a[Bgn-4]|a[Bgn-3]<<8|a[Bgn-2]<<16|a[Bgn-1]<<24)>>>0===t.length>>>0?a:t}catch{return t}}async function Bgz_rozpakuj(t){var e=new Uint8Array(t);if(e.length<2||e[0]!==31||e[1]!==139)return e;if(typeof DecompressionStream!="function")throw u("VildaSync: dane w chmurze s\u0105 skompresowane, a ta przegl\u0105darka nie umie ich rozpakowa\u0107. Zaktualizuj system lub przegl\u0105dark\u0119.","GZIP_UNSUPPORTED");try{return await o.VildaNetworkBody.bytes(new Response(new Blob([e]).stream().pipeThrough(new DecompressionStream("gzip"))),o.VildaNetworkBody.limits.decodedVault)}catch(error){if(error&&error.code==="RESPONSE_TOO_LARGE")throw error;throw u("VildaSync: uszkodzone dane sync (nieudane rozpakowanie gzip).","DECOMPRESS_FAILED")}}/* G17 (D13): werdykt o rozjezdzie zegarow jedzie ta sama droga, co ostrzezenie o nieaktualnym
   urzadzeniu - jedno rozgloszenie na scalenie, bez wlasnego kanalu i bez stanu. */
function Qcs(t){try{if(!t||typeof t!="object"||t.warn!==!0)return;typeof o.document<"u"&&o.document.dispatchEvent&&o.document.dispatchEvent(new CustomEvent("vilda:sync-clock-skew",{detail:t,bubbles:!1}))}catch{}}
/* P-SYNC-LIMIT-ODCZYTU (2026-11-11, decyzja 2 wlasciciela z 2026-11-11): limit f() konczy sie z naglowkami odpowiedzi, a
   tresc czytana potem przez json() nie miala zadnego limitu. Gdy serwer przyslal naglowki i zamilkl, zawieszony odczyt
   trzymal pobranie (znacznik trwajacego pobrania w integracji) albo drenaz zmian (jeden naraz w dokumencie) do
   przeladowania strony. Teraz f() z czwartym argumentem (ms) zapamietuje swoj AbortController przy odpowiedzi,
   a Btr_json() czyta tresc najwyzej tyle: po czasie przerywa zadanie i konczy sie bledem TIMEOUT (jak limit naglowkow),
   a nastepne pobranie probuje od nowa. Tylko odczyty sciezki pobierania: GET /v1/health, GET /status w pobraniu,
   GET /changes (stronami i legacy) i GET /deltas. Wysylka, rejestracja i blob bez zmian (blob ma wlasny limit porcji,
   Bnd_krok). Czwarty argument dodaje limit czasu do limitu bajtów. */
var Btr_LIMIT_STRONY_MS=6e4,Btr_odp=new WeakMap();
function Btr_responseLimit(url) {
  var network = o.VildaNetworkBody;
  if (!/\/(?:changes|deltas)(?:\?|$)/.test(url)) return network.limits.control;
  return /[?&]limit=/.test(url) ? network.limits.page : network.limits.deltas;
}
function Btr_json(t) {
  var network = o.VildaNetworkBody, deadline = Btr_odp.get(t);
  var read = network.json(t, deadline ? deadline.limit : network.limits.control);
  if (!deadline) return read;
  var timer;
  var timeout = new Promise(function (resolve, reject) {
    timer = setTimeout(function () {
      var error = u("VildaSync: timeout odczytu odpowiedzi serwera (" + deadline.ms + " ms).", "TIMEOUT");
      reject(error);
      deadline.k.abort();
    }, deadline.ms);
  });
  return Promise.race([read, timeout]).finally(function () { clearTimeout(timer); });
}
function Btr_emptyOnInvalidJson(error) {
  if (error instanceof SyntaxError) return {};
  throw error;
}
function Nv(t){try{if(!t||typeof t!="object")return;typeof o.document<"u"&&o.document.dispatchEvent&&o.document.dispatchEvent(new CustomEvent("vilda:sync-stale-device",{detail:t,bubbles:!1}))}catch{}}function $(t){return Ct+":"+t}function q(){try{var t=o.VildaVault,e=!!(t&&typeof t.isCloudOnlyMode=="function"&&t.isCloudOnlyMode()),a=o.VildaPersistence,r=!1;try{r=!!(a&&typeof a.isEphemeralMode=="function"&&a.isEphemeralMode()),!r&&t&&typeof t.isEphemeralMode=="function"&&t.isEphemeralMode()&&(r=!0),!r&&o.sessionStorage&&o.sessionStorage.getItem("vilda-ephemeral-session-v1")==="1"&&(r=!0)}catch{}if(e||r){if(a&&typeof a.getStorage=="function"){var n=a.getStorage("local");if(n)return n}return o.sessionStorage||null}if(a&&typeof a.getStorage=="function"){var i=a.getStorage("local-persistent");if(i)return i}}catch{}return o.localStorage||null}function m(t){PatientClinicalRequireLegacy("sync-state-read");try{var e=q(),a=e&&e.getItem($(t));if(!a)return{registered:!1,localEtag:null,lastSyncAt:null};var r=JSON.parse(a);return r&&typeof r=="object"?r:{registered:!1,localEtag:null,lastSyncAt:null}}catch{return{registered:!1,localEtag:null,lastSyncAt:null}}}function T(t,e){PatientClinicalRequireLegacy("sync-state-write");try{var a=q();a&&a.setItem($(t),JSON.stringify(e))}catch{}}/* P-SYNC-ROTACJA-KART (2026-10-08): po rotacji tozsamosci (revokeAllDevices) slot poprzedniej tozsamosci dostaje znacznik we wspolnym localStorage (vilda-sync-revoked-v1:<slotId>), takze w trybie chmurowym, gdzie stan slotu jest w pamieci karty. Inna karta tego profilu trzyma poprzednia tozsamosc w pamieci do odswiezenia strony. Synchronizacja nie rejestruje, nie wysyla, nie pobiera i nie przywraca slotu ze znacznikiem: konczy sie SYNC_IDENTITY_CHANGED. Odswiezenie strony wczytuje biezaca tozsamosc. */var Brv="vilda-sync-revoked-v1:";function Brv_oznacz(t){PatientClinicalRequireLegacy("sync-identity-marker");try{o.localStorage&&o.localStorage.setItem(Brv+t,new Date().toISOString())}catch{}}function Brv_jest(t){try{return!!(t&&o.localStorage&&o.localStorage.getItem(Brv+t))}catch{return!1}}function Brv_stop(t){if(Brv_jest(t))throw u("VildaSync: ten slot synchronizacji zosta\u0142 zast\u0105piony nowym (wylogowanie wszystkich urz\u0105dze\u0144). Je\u015Bli b\u0142\u0105d si\u0119 powtarza, od\u015Bwie\u017C stron\u0119.","SYNC_IDENTITY_CHANGED")}function C(t){PatientClinicalRequireLegacy("sync-state-clear");try{var e=q();e&&e.removeItem($(t))}catch{}}function j(){return(o.VILDA_SYNC_WORKER_URL||jt).replace(/\/$/,"")}function LegacyPaidWrite(url,options) {
  var base=j(), method=options?.method;
  if (!url.startsWith(base+'/') || (method!=='POST' && method!=='PUT')) return false;
  var path=url.slice(base.length).split('?')[0];
  return method==='PUT' ? /^\/v1\/slots\/[^/]+\/blob$/.test(path) :
    /^\/v1\/slots\/[^/]+\/(?:register|events|delta|blob\/restore-prev)$/.test(path) ||
    /^\/v4\/slots\/[^/]+\/snapshot-commit$/.test(path);
}
function LegacyPublicationRefused(origin) {
  origin();
  o.VildaProAccess?.clearEntitlementToken?.();
  o.VildaSyncIntegration?.warnCloudPublicationRefused?.();
}
async function f(t,e,a,Btr){PatientClinicalRequireLegacy("sync-http");if(EpochRequired())throw EpochRepair();var epochOrigin=t.indexOf(j()+'/v1/slots/')===0&&o.VildaVault&&typeof o.VildaVault.requireSyncEpoch==='function'?LegacySyncSession():null;
var paidWrite=LegacyPaidWrite(t,e);
var billingOrigin=paidWrite && (epochOrigin || (o.VildaVault?.captureSyncOperationSession ? LegacySyncSession() : null));
var r=new AbortController,n=typeof a=="number"&&a>0?a:Mt,i=setTimeout(function(){r.abort()},n);try{var PatientClinicalResponse=await fetch(t,Object.assign({cache:"no-store"},e,{signal:r.signal}));PatientClinicalRequireLegacy("sync-http");if(PatientClinicalResponse.status===402 && paidWrite){
  if(billingOrigin)LegacyPublicationRefused(billingOrigin);
  const denied=new Error('Chmura nie przyjęła zmian. Po odnowieniu planu PRO ponów synchronizację.');
  denied.code='PRO_REQUIRED';denied.status=402;denied.httpStatus=402;throw denied;
}if(epochOrigin&&PatientClinicalResponse.status===426)await EpochLegacyRejected(t,epochOrigin);if(EpochRequired())throw EpochRepair();typeof Btr=="number"&&Btr>0&&PatientClinicalResponse&&typeof PatientClinicalResponse=="object"&&Btr_odp.set(PatientClinicalResponse,{k:r,ms:Btr,limit:Btr_responseLimit(t)});return PatientClinicalResponse}catch(l){if(l.name==="AbortError"){var Bgb=e&&e.body&&typeof e.body.byteLength=="number"?e.body.byteLength:0,c=new Error("VildaSync: timeout \u017C\u0105dania do serwera ("+n+" ms"+(Bgb?", "+(Bgb>=1048576?(Bgb/1048576).toFixed(1)+" MB":Math.ceil(Bgb/1024)+" kB"):"")+").");throw c.code="TIMEOUT",Bgb&&(c.bytes=Bgb),c}throw l}finally{clearTimeout(i)}}function lt(t){return new Promise(function(e){setTimeout(e,t)})}/* P-SYNC-KURSOR (plan synchronizacji przyrostowej, etap 0): odstep przed ponownym pobraniem po 412 (If-Match nie pasuje, bo inne urzadzenie wlasnie wyslalo). Proba 1: 1 s, proba 2: 3 s (3^(proba-1) s), z rozrzutem x0,5-1,5. Dotad ponowienie szlo od razu, wiec dwa urzadzenia, ktore zderzyly sie na If-Match, startowaly znow w tej samej chwili; pobranie po odstepie widzi tez kolejne wysylki drugiego urzadzenia. */function Bod(t){return Math.round(1e3*Math.pow(3,t-1)*(.5+Math.random()))}function yt(t){var e=t.headers.get("Retry-After");if(!e)return st;var a=parseInt(e,10);return isFinite(a)&&a>0?a*1e3:st}function Lt(t){return t?t.trim().replace(/^"(.*)"$/,"$1"):null}function u(t,e,a){var r=new Error(t);return r.code=e||"SYNC_ERROR",a&&Object.assign(r,a),r}function I(){var t=o.VildaVault;if(!t||!t.isUnlocked())throw u("VildaSync: vault nie jest odblokowany. Zaloguj si\u0119 przed synchronizacj\u0105.","VAULT_LOCKED");return t}async function Vt(){try{var t=o.VildaVault;if(!t||typeof t.listPatients!="function")return!1;var e=await t.listPatients();return Array.isArray(e)&&e.length===0}catch{return!1}}var M=null,CloudEtagSlot=null,b="vilda-cloud-etag-v1:",Nt=(function(){try{return o.self===o.top}catch{return!1}})();function dt(t){try{return!!(Nt&&t&&typeof t.isPersistentCloudCacheEnabled=="function"&&t.isPersistentCloudCacheEnabled())}catch{return!1}}function Pt(t,e){try{return!dt(e)||typeof o.localStorage>"u"||!o.localStorage?null:o.localStorage.getItem(b+t)||null}catch{return null}}function ft(t,e,a){PatientClinicalRequireLegacy("cloud-etag-write");try{if(!dt(a)||typeof o.localStorage>"u"||!o.localStorage)return;e?o.localStorage.setItem(b+t,e):o.localStorage.removeItem(b+t)}catch{}}function vt(t){try{o.localStorage&&o.localStorage.removeItem(b+t)}catch{}}var Z=!1,Q="vilda-sync-pulled-v1";function P(){Z=!0;try{o.sessionStorage&&o.sessionStorage.setItem(Q,"1")}catch{}}function Ft(){if(Z)return!0;try{if(o.sessionStorage&&o.sessionStorage.getItem(Q)==="1")return!0}catch{}return!1}function Ut(){Z=!1;try{o.sessionStorage&&o.sessionStorage.removeItem(Q)}catch{}}function K(){try{var t=o.VildaVault;return!!(t&&typeof t.isCloudOnlyMode=="function"&&t.isCloudOnlyMode())}catch{return!1}}function y(t,e){for(var a=0;a<t.length;a++)try{t[a](e)}catch{}}function R(t){try{return t&&Array.isArray(t.patients)?t.patients.length:0}catch{return 0}}/* P-SYNC-MOST-STOPKA (przeglad adwersarza, soczewka czas): naraz trwa najwyzej jedna pelna wysylka. Z limitem do 180 s planowane wysylki integracji (I(), M(), V(), sejf w trybie chmurowym, syncFull) potrafily nakladac sie na trwajaca i dzielic lacze, az wszystkie konczyly sie TIMEOUT. Wywolania w trakcie scalaja sie w jedna wysylke w kolejce, ktora eksportuje najswiezszy stan i rusza po zakonczeniu biezacej, takze po jej bledzie. */var Bpf = null, Bpq = null;
function EpochRequired() {
  var vault = o.VildaVault;
  return !!(vault && typeof vault.epochSyncRequired === 'function' && vault.epochSyncRequired());
}
async function EpochRelink(tag, check) {
  check();
  var vault = o.VildaVault, owner = vault && WorkspaceSyncOwner(vault);
  if (!owner || !vault.isUnlocked() || typeof vault.markSyncRelinkRequired !== 'function') return;
  if (!await vault.markSyncRelinkRequired(owner,tag)) return;
  check();
  if (o.document && typeof o.CustomEvent === 'function') {
    o.document.dispatchEvent(new o.CustomEvent('vilda:sync-relink-required',{detail:{userId:owner}}));
  }
}
async function EpochLegacyRejected(url, origin) {
  origin();
  var vault = I(), material = await vault.getSyncMaterial();
  origin();
  var slot = j() + '/v1/slots/' + material.slotId;
  if (url !== slot && url.indexOf(slot + '/') !== 0) return;
  var session = LegacySyncSession(false);
  await vault.requireSyncEpoch(); session();
  await EpochRelink('legacy',session); throw EpochRepair();
}
function EpochRepair() {
  return u('Użyj aktualnego kodu odzyskiwania lub sparuj urządzenie ponownie.', 'REPAIR_REQUIRED');
}
// A background read must still be allowed after waiting for a lock, network
// response or decryption. Keep the original vault and epoch checks intact.
function backgroundPullSession(check, current) {
  if (typeof current !== 'function') return check;
  return function (ignoreEpoch) {
    check(ignoreEpoch);
    if (!current()) throw Bpw_przerwane();
  };
}
async function EpochOperation(operation, canPoll, current) {
  PatientClinicalRequireLegacy('sync-' + operation);
  var vault = I(), session = LegacySyncSession(false);
  if (operation === 'pull') session = backgroundPullSession(session, current);
  var slotId,observe=operation==='pull'&&o.VildaSyncIntegration?.beginPullDiagnostic?.(session);
  // The start is observable before the Web Lock. Keep each write paired with
  // its own outcome without adding session information to serialized events.
  var writeAttempt = operation === 'pull' ? null : {};
  function emit(list, event) {
    if (writeAttempt) Object.defineProperty(event, 'epochWriteAttempt', {value:writeAttempt});
    y(list,event);
  }
  function bindPull(id) { slotId=id; }
  function finish(list,event) { if(observe) observe(slotId,event); emit(list,event); }
  var started=false;
  function begin() {
    if (canPoll && !canPoll()) return false;
    started=true; emit(L,{operation:operation}); return true;
  }
  if (!canPoll) begin();
  try {
    var result = await o.VildaEpochSync.run(vault,operation,session,operation==='pull'?bindPull:undefined,canPoll ? begin : undefined);
    if (canPoll && !result) return;
    session(); finish(p,{operation:operation,result:result}); return result;
  } catch (failure) {
    if (canPoll && !started && !canPoll()) return;
    finish(k,{operation:operation,error:failure}); throw failure;
  }
}
async function EpochActivate(password, code, options) {
  var vault = I(), session = LegacySyncSession(false);
  await WorkspaceSyncPrepared('revoke-all-devices');
  session(); PatientClinicalRequireLegacy('revoke-all-devices');
  if (typeof vault.beginSyncEpochTransition !== 'function') throw EpochRepair();
  return o.VildaEpochSync.activate(vault,password,code,session,options);
}
async function EpochGuardSource(slotId, authToken) {
  var vault = I(), session = LegacySyncSession(false);
  function check() { session(); PatientClinicalRequireLegacy('sync-epoch-source'); }
  check();
  var material = await vault.getSyncMaterial(); check();
  if (material.slotId !== slotId || material.authToken !== authToken) throw Bpw_przerwane();
  return check;
}
async function EpochReviewSource() {
  var vault = I(), session = LegacySyncSession(false);
  await WorkspaceSyncPrepared('review-sync-source');
  session(); PatientClinicalRequireLegacy('review-sync-source');
  return o.VildaEpochSync.review(vault,session);
}
function LegacySyncSession(trackEpoch) {
  var required = trackEpoch === false ? null : EpochRequired();
  var vault = I(), owner = WorkspaceSyncOwner(vault);
  WorkspaceSyncBind(vault);
  var generation = WorkspaceSyncGeneration;
  var native = typeof vault.captureSyncOperationSession === 'function';
  var token = native ? vault.captureSyncOperationSession() : null;
  return function check(ignoreEpoch) {
    WorkspaceSyncCheck(vault, owner, generation);
    if (trackEpoch === false) PatientClinicalRequireLegacy('sync-epoch');
    if (ignoreEpoch !== true && required !== null && required !== EpochRequired()) throw Bpw_przerwane();
    if (native && vault.assertSyncOperationSession(token) !== true) throw Bpw_przerwane();
  };
}
function LegacySyncCurrent(check, failure) {
  try { check(!!failure && failure.code === "REPAIR_REQUIRED"); return true; } catch { return false; }
}
function ht(options, check) {
  if (!check && EpochRequired()) return EpochOperation('push');
  try {
    PatientClinicalRequireLegacy("sync-push");
    check = check || LegacySyncSession();
    check();
  } catch (error) { return Promise.reject(error); }
  var keepalive = !!(options && options.keepalive);
  if (keepalive) Bns_najpierwZdarzenia();
  if (!Bpf && !Bpq) {
    Bpf = Bht0(options, check);
    var finish = function () { Bpf = null; };
    Bpf.then(finish, finish);
    return Bpf;
  }
  if (Bpq && LegacySyncCurrent(Bpq.check)) {
    if (keepalive) Bpq.keepalive = true;
    return Bpq.promise;
  }
  var previous = Bpq ? Bpq.promise : Bpf;
  var queued = { check: check, keepalive: keepalive, promise: null };
  Bpq = queued;
  function start() {
    if (Bpq !== queued) throw Bpw_przerwane();
    Bpq = null;
    check();
    return ht({keepalive: queued.keepalive}, check);
  }
  queued.promise = previous.catch(function () {}).then(start);
  return queued.promise;
}
var LegacySnapshotHydrated=new WeakMap();
// Available to the vault only while this verified full copy is being merged.
const LegacyPatientRecordSources=new WeakMap();
function LegacyPatientRecordSource(payload) {
  const source=LegacyPatientRecordSources.get(payload);
  if (!source) return null;
  source.check(); return source.head;
}
async function LegacyMergeVerified(vault,payload,head,check,options) {
  check(); LegacyPatientRecordSources.set(payload,{head,check});
  try { return await vault.mergeSyncPayload(payload,options); }
  finally { LegacyPatientRecordSources.delete(payload); }
}

function LegacySnapshotInvalid() {
  return u('Nie udało się potwierdzić aktualnej wersji kopii. Spróbuj ponownie po połączeniu z serwerem.','SYNC_SNAPSHOT_UNVERIFIED');
}
function LegacySnapshotMatch(a,b) {
  return a.revision === b.revision && a.etag === b.etag && a.digest === b.digest &&
    a.bound === b.bound && a.coveredThrough === b.coveredThrough;
}
async function LegacySnapshotDigest(bytes) {
  var hash=await o.crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(hash), x=>x.toString(16).padStart(2,'0')).join('');
}
async function LegacyReadSnapshot(material,check,retriedImport) {
  check(); PatientClinicalRequireLegacy("sync-snapshot");
  var challenge=Array.from(o.crypto.getRandomValues(new Uint8Array(32)), x=>x.toString(16).padStart(2,'0')).join('');
  var url=j()+'/v4/slots/'+material.slotId+'/snapshot?challenge='+challenge;
  var controller=new AbortController(), timer=setTimeout(()=>controller.abort(),Mt), h;
  try {
    var options={method:'GET',cache:'no-store',redirect:'error',credentials:'omit',
      headers:{Authorization:'Bearer '+material.authToken},signal:controller.signal};
    var response=await fetch(url,options);
    check(); PatientClinicalRequireLegacy("sync-snapshot");
    if ((response.status===426 || response.status===410) && typeof I().requireSyncEpoch==='function') {
      await EpochLegacyRejected(j()+'/v1/slots/'+material.slotId,check);
    }
    if(!response.ok) {
      if(response.status===503 && !retriedImport) {
        var reason=await o.VildaNetworkBody.json(response,o.VildaNetworkBody.limits.control).catch(()=>null);
        check(); PatientClinicalRequireLegacy("sync-snapshot"); Brv_stop(material.slotId);
        if(reason?.error?.code==='sync_epoch_unavailable') {
          // A V36 journal imports on its first range read. Only a fresh snapshot can establish the checkpoint.
          var page=await fetch(j()+'/v1/slots/'+material.slotId+'/changes?since=0&limit=1',options);
          page.body?.cancel().catch(()=>{});
          check(); PatientClinicalRequireLegacy("sync-snapshot"); Brv_stop(material.slotId);
          if(page.ok) return LegacyReadSnapshot(material,check,true);
        }
      }
      throw LegacySnapshotInvalid();
    }
    h=await o.VildaNetworkBody.json(response,o.VildaNetworkBody.limits.control); check(); PatientClinicalRequireLegacy("sync-snapshot");
  } finally { clearTimeout(timer); }
  if (h?.protocol!==1 || h.purpose!=='vilda-full-state' || h.slotId!==material.slotId || h.epoch!==0 ||
      h.challenge!==challenge || !Number.isSafeInteger(h.revision) || h.revision<0 ||
      typeof h.registered!=='boolean' || typeof h.bound!=='boolean' || !Number.isSafeInteger(h.coveredThrough) || h.coveredThrough<0 ||
      (h.etag==='none' ? (h.digest!==null || h.bound || h.coveredThrough!==0) :
       (!h.registered || h.revision<1 || !/^[0-9a-f]{32}$/.test(h.etag) || !/^[0-9a-f]{64}$/.test(h.digest))) ||
      (!h.bound && h.coveredThrough!==0)) throw LegacySnapshotInvalid();
  return h;
}
// Fetch outside the gate. Only a delayed, strictly lower revision receives a
// new challenge. No merge or publication is repeated on a checkpoint failure.
async function LegacySnapshotHead(material,check,apply,validate) {
  var vault=I();
  await vault.ensurePatientRecordHistory?.(); check();
  for (let attempt=0;;attempt++) {
    const h=await LegacyReadSnapshot(material,check); check();
    if (validate) validate(h);
    let older=false;
    const result=await LegacyMergeExclusive(vault,check,async function(){
      try { h.applied=await vault.confirmLegacySnapshot(h,false); }
      catch (error) {
        if (attempt || error?.code!=='SYNC_EPOCH_ROLLBACK' || error.reason!=='older') throw error;
        older=true; return;
      }
      check(); PatientClinicalRequireLegacy("sync-snapshot");
      if (h.applied && K()) {
        var hydration=LegacySnapshotHydrated.get(vault);
        h.applied=!!hydration && hydration.digest===h.digest && LegacySyncCurrent(hydration.check);
      }
      if (h.applied && h.bound && h.coveredThrough>bt(material.slotId)) {
        await Bdz_potwierdzBaze(material.slotId,h.coveredThrough,check);
        check();
      }
      return apply ? apply(h) : h;
    });
    if (!older) return result;
    check();
  }
}
function LegacyCheckPayload(payload,head,slotId) {
  var marker=payload?.fullStateCheckpoint;
  if (head.bound ? (!marker || marker.purpose!=='vilda-full-state' || marker.epoch!==0 || marker.slotId!==slotId ||
      marker.revision!==head.revision || marker.coveredThrough!==head.coveredThrough) : marker!==undefined) throw LegacySnapshotInvalid();
}
async function LegacyValidateRead(material,head,bytes,headers,check,allowNewer=false) {
  const etag=Lt(headers.get('ETag'));
  if (allowNewer && etag!==head.etag) await LegacyPullChanged(material,head,check,etag,bytes);
  if (etag!==head.etag || await LegacySnapshotDigest(bytes)!==head.digest) throw LegacySnapshotInvalid();
  check();
}
var LegacyMergeJobs=new Map();
function LegacyMergeExclusive(vault,check,apply) {
  var key=Bpw_konto(vault), previous=LegacyMergeJobs.get(key);
  async function run() {
    check();
    // An embedded document can lack Web Locks even while another frame has
    // them. Persistent clinical stores share the same commit gate in both cases.
    if (o.indexedDB && !vault.isEphemeralMode?.()) return o.VildaSyncEpoch.withLegacyFullLock(function(){check();return apply();});
    check(); return apply();
  }
  var job=previous ? previous.then(run,run) : run();
  LegacyMergeJobs.set(key,job);
  var clear=function(){if(LegacyMergeJobs.get(key)===job)LegacyMergeJobs.delete(key);};
  job.then(clear,clear);
  return job;
}
const LegacyPullAdvanced=Symbol('newer confirmed snapshot before merge');
// A publication may land between /snapshot, /status and /blob. Only a
// freshly confirmed revision of this slot can account for a changed ETag.
// Discard the response and share the single pre-merge retry in Bpw_pull.
// Archives and migration use the strict validator without this option.
async function LegacyPullChanged(material,head,check,etag,bytes) {
  if (typeof etag!=='string' || !/^[0-9a-f]{32}$/.test(etag) || etag===head.etag) throw LegacySnapshotInvalid();
  const digest=bytes ? await LegacySnapshotDigest(bytes) : null;
  check();
  // Reject an unrelated response before recording a new local checkpoint.
  await LegacySnapshotHead(material,check,null,function(latest){
    if (!latest.bound || latest.revision<=head.revision || latest.coveredThrough<head.coveredThrough ||
        latest.etag!==etag || latest.digest===head.digest || (digest && digest!==latest.digest)) throw LegacySnapshotInvalid();
  });
  check();
  throw LegacyPullAdvanced;
}
function LegacySnapshotCurrent(material,head,check,apply,allowNewer) {
  return LegacySnapshotHead(material,check,function(latest){
    if (allowNewer && latest.revision>head.revision) throw LegacyPullAdvanced;
    if (!LegacySnapshotMatch(head,latest)) throw LegacySnapshotInvalid();
    return apply ? apply() : latest;
  });
}
async function LegacyConfirmApplied(material,head,check) {
  var vault=I(); check(); await vault.confirmLegacySnapshot(head,true); check();
  LegacySnapshotHydrated.set(vault,{digest:head.digest,check});
  if (head.bound && head.coveredThrough) await Bdz_potwierdzBaze(material.slotId,head.coveredThrough,check);
  check();
}
async function LegacySyncBlob(vault, check, material) {
  var head=await LegacySnapshotHead(material,check), coveredThrough=Math.max(head.applied ? head.coveredThrough : 0,bt(material.slotId));
  var payload = await vault.exportSyncPayload(); check();
  payload=Object.assign({},payload,{fullStateCheckpoint:{purpose:'vilda-full-state',slotId:material.slotId,epoch:0,
    revision:head.revision+1,coveredThrough:coveredThrough}});
  var bytes = new TextEncoder().encode(JSON.stringify(payload));
  var packed = await Bgz_pakuj(bytes); check();
  var body = await G(packed, material.syncEncKey); check();
  var digest=await LegacySnapshotDigest(body); check();
  return {body:body,rawSize:bytes.length,patientCount:R(payload),head:head,digest:digest,coveredThrough:coveredThrough};
}
async function LegacyPublishDraft(material,draft,mode,localEtag,options,check) {
  check(); PatientClinicalRequireLegacy("sync-push");
  var h=draft.head;
  if (mode==='register' && h.registered) return new Response(null,{status:409});
  if (mode==='upload' && ((localEtag||'none')!==h.etag || (h.digest && !h.applied))) return new Response(null,{status:412});
  var query=new URLSearchParams({revision:h.revision+1,previous:h.etag,digest:draft.digest,coveredThrough:draft.coveredThrough});
  var request={...options,method:'POST',headers:{'Content-Type':'application/octet-stream',Authorization:'Bearer '+material.authToken},body:draft.body};
  var response=await f(j()+'/v4/slots/'+material.slotId+'/snapshot-commit?'+query,request,Bgz_czas(draft.body)); check();
  PatientClinicalRequireLegacy("sync-push");
  if (mode==='register' && response.status===412) return new Response(null,{status:409});
  if (response.ok) {
    var receipt=await o.VildaNetworkBody.json(response,o.VildaNetworkBody.limits.control);
    check(); PatientClinicalRequireLegacy("sync-push");
    return LegacySnapshotHead(material,check,async function(head){
      if (receipt?.etag!==head.etag) throw LegacySnapshotInvalid();
      if (!head.bound || head.digest!==draft.digest || head.revision!==h.revision+1 || head.coveredThrough!==draft.coveredThrough) throw LegacySnapshotInvalid();
      await LegacyConfirmApplied(material,head,check);
      return Response.json({etag:head.etag},{status:response.status});
    });
  }
  return response;
}
async function Bht0(t,check){PatientClinicalRequireLegacy("sync-push");const confirmedPublication=o.VildaSyncIntegration?.beginCloudPublication?.();var e=I();y(L,{operation:"push"});var a=!!(t&&t.keepalive),r;try{check();r=await e.getSyncMaterial();check()}catch(O){check();throw y(k,{operation:"push",error:O}),O}var n=r.slotId,i=r.authToken,d=j(),s=m(n),Bss=!1;try{Brv_stop(n);for(var draft=await LegacySyncBlob(e,check,r),g=1;g<=N;g++){check();/* P-SYNC-KURSOR: wysylka czyta tozsamosc synchronizacji raz, na starcie, a revokeAllDevices nie czeka na trwajaca wysylke (odstep po 412 wydluzyl jej czas). Przed kazda ponowna proba (po 412 albo 429) wysylka sprawdza, czy tozsamosc jest ta sama; po zmianie konczy sie SYNC_IDENTITY_CHANGED i nie wraca do starego slotu. Nastepna wysylka idzie na nowy slot. */if(g>1){var Bim=await e.getSyncMaterial();check();if(!Bim||Bim.slotId!==n)throw u("VildaSync: wysy\u0142ka przerwana \u2014 to\u017Csamo\u015B\u0107 synchronizacji zmieni\u0142a si\u0119 w trakcie (wylogowanie wszystkich urz\u0105dze\u0144). Nast\u0119pna wysy\u0142ka idzie ju\u017C na nowy slot.","SYNC_IDENTITY_CHANGED")}if(!s.registered){Brv_stop(n);var v=await LegacyPublishDraft(r,draft,"register",null,{},check);check();if(v.status===201||v.status===200){var A=await Btr_json(v);check();PatientClinicalRequireLegacy("sync-push");/* P-SYNC-ROTACJA-KART: znacznik pojawil sie w trakcie rejestracji - slot jest kasowany jak w revokeAllDevices. */if(Brv_jest(n)){await _t(n,i).catch(function(){});check();C(n);Brv_stop(n)}s.registered=!0,s.localEtag=A.etag,s.rawSize=draft.rawSize,s.rawEtag=A.etag,s.lastSyncAt=new Date().toISOString(),T(n,s);var F={action:"registered",etag:A.etag,bytes:draft.body.byteLength};confirmedPublication?.();return y(p,{operation:"push",result:F}),F}if(v.status===409){/* P-SYNC-STRAZNIK (decyzja wlasciciela 2026-10-05). Slot juz istnieje, a to urzadzenie nie ma jego stanu (nowe urzadzenie albo „Zresetuj stan synchronizacji”). Dotad wysylka brala ETag z /status, a scalenie bloba szlo w catch{}: blad scalania (MERGE_BUSY, siec, odszyfrowanie) nie przerywal wysylki i PUT z tym ETagiem nadpisywal chmure stanem, w ktorym nic z niej nie scalono. Teraz pelne pobranie (Y: status, blob, scalenie, ETag scalonej tresci) — jego blad przerywa wysylke. */await Y(null,check,n),check(),Bss=!0;draft=await LegacySyncBlob(e,check,r);check();s=m(n)}else if(v.status===429){if(g<N){await lt(yt(v));continue}throw u("VildaSync: zbyt wiele \u017C\u0105da\u0144 rejestracji. Spr\xF3buj za chwil\u0119.","RATE_LIMITED")}else if(!v.ok){var gt=await Btr_json(v).catch(Btr_emptyOnInvalidJson);throw u("VildaSync: b\u0142\u0105d rejestracji slotu ("+v.status+"): "+(gt.error&&gt.error.message||""),"REGISTER_FAILED",{httpStatus:v.status})}}/* P-SYNC-STRAZNIK: ETag z /status bez scalenia to nadpisanie chmury. Strazniki ponizej (STALE_DEVICE_GUARD: pobranie w tej SESJI, nie tego ETagu) tego nie lapaly. Bez ETagu wysylka najpierw pobiera i scala w tej samej operacji; ETag z /status zostaje tylko po udanym pobraniu, ktore go nie dalo (brak bloba). */if(!s.localEtag&&!Bss){await Y(null,check,n),check(),Bss=!0;draft=await LegacySyncBlob(e,check,r);check();s=m(n)}if(!s.localEtag){var nt=await f(d+"/v1/slots/"+n+"/status",{method:"GET",headers:{Authorization:"Bearer "+i}});check();if(nt.status===401)throw C(n),u("VildaSync: b\u0142\u0105d uwierzytelnienia. Dane sync mog\u0142y zosta\u0107 usuni\u0119te.","AUTH_FAILED");if(nt.ok){var ta=await Btr_json(nt);check();PatientClinicalRequireLegacy("sync-push");s.localEtag=ta.etag||null,T(n,s)}}if(!Ft()&&s.registered&&s.localEtag)throw u("VildaSync: wstrzymano wysy\u0142k\u0119 \u2014 najpierw pobierz \u015Bwie\u017Cy stan z chmury (to urz\u0105dzenie nie wykona\u0142o jeszcze synchronizacji w tej sesji).","STALE_DEVICE_GUARD");if(draft.patientCount===0&&s.registered&&s.localEtag){var At=await f(d+"/v1/slots/"+n+"/status",{method:"GET",headers:{Authorization:"Bearer "+i}});check();if(At.ok){var it=await Btr_json(At).catch(Btr_emptyOnInvalidJson),X=it&&typeof it.size=="number"?it.size:0;check();/* P-SYNC-MOST-STOPKA (uwaga Codex P1 do #573): size z /status to rozmiar bloba po kompresji, a _ to surowe bajty JSON. Gdy urzadzenie zna surowy rozmiar tego samego bloba (rawSize/rawEtag z ostatniego scalenia, wysylki albo rejestracji przy tym samym ETagu), straznik porownuje surowe z surowym, jak przed kompresja. */it&&s.rawEtag&&it.etag===s.rawEtag&&typeof s.rawSize=="number"&&s.rawSize>X&&(X=s.rawSize);if(X>=Ot&&draft.rawSize<X/4)throw u("VildaSync: zablokowano wysy\u0142k\u0119 stanu bez pacjent\xF3w \u2014 serwer ma "+X+" B danych (lokalnie tylko "+draft.rawSize+" B). Najpierw wykonaj pe\u0142ne pobranie (pull).","WIPE_GUARD",{serverSize:X,localBytes:draft.rawSize})}}Brv_stop(n);var mt={};try{a&&draft.body&&draft.body.byteLength<=6e4&&(mt.keepalive=!0)}catch{}mt.keepalive&&await Bns_poZdarzeniach();check();Brv_stop(n);var z=await LegacyPublishDraft(r,draft,"upload",s.localEtag,mt,check);check();if(z.status===200){var ot=await Btr_json(z);check();PatientClinicalRequireLegacy("sync-push");s.localEtag=ot.etag,s.rawSize=draft.rawSize,s.rawEtag=ot.etag,K()&&ft(n,ot.etag,e),s.lastSyncAt=new Date().toISOString(),T(n,s);var It={action:"uploaded",etag:ot.etag,bytes:draft.body.byteLength};confirmedPublication?.();return y(p,{operation:"push",result:It}),It}if(z.status===412){if(g<N){await lt(Bod(g)),check(),await Y(null,check,n),check(),Bss=!0;draft=await LegacySyncBlob(e,check,r);check();s=m(n);continue}throw u("VildaSync: konflikt danych po "+N+" pr\xF3bach scalenia. Spr\xF3buj ponownie za chwil\u0119.","CONFLICT")}if(z.status===429){if(g<N){await lt(yt(z));continue}throw u("VildaSync: zbyt wiele \u017C\u0105da\u0144 uploadu. Spr\xF3buj za chwil\u0119.","RATE_LIMITED")}if(z.status===401)throw C(n),u("VildaSync: b\u0142\u0105d uwierzytelnienia przy upload.","AUTH_FAILED");var kt=await Btr_json(z).catch(Btr_emptyOnInvalidJson);throw u("VildaSync: upload nieudany ("+z.status+"): "+(kt.error&&kt.error.message||""),"UPLOAD_FAILED",{httpStatus:z.status})}throw u("VildaSync: przekroczono limit pr\xF3b push.","MAX_RETRIES_EXCEEDED")}catch(O){
  var failure = O;
  if (!LegacySyncCurrent(check,O)) {
    try { Brv_stop(n); failure = Bpw_przerwane(); } catch (revoked) { failure = revoked; }
  }
  y(k,{operation:"push",error:failure}); throw failure;
}}function Gt(){try{if(typeof o.VILDA_INCR_SYNC=="boolean")return o.VILDA_INCR_SYNC;if(o.localStorage){var t=o.localStorage.getItem("vilda-incr-sync-v1");if(t==="1")return!0;if(t==="0")return!1}}catch(e){}return!0}// V1 changes slots on identity rotation. Epoch 0 cannot share a watermark with V4.
var tt="vilda-sync-cursor-v3:0:", volatileCursors=new Map();
function Bdz_nietrwaly() {
  var vault=o.VildaVault;
  return Bdz_jednorazowy() || !!(vault && typeof vault.isCloudOnlyMode==='function' && vault.isCloudOnlyMode());
}
function Bdz_scope(slot) {
  var uid=Bpw_konto(o.VildaVault);
  return typeof uid==='string' && uid ? slot+':'+encodeURIComponent(uid) : slot;
}
function bt(slot) {
  slot=Bdz_scope(slot);
  if(Bdz_nietrwaly()) {
    var entry=volatileCursors.get(slot);
    return entry && entry.generation===WorkspaceSyncGeneration ? entry.sequence : 0;
  }
  var raw=o.localStorage && o.localStorage.getItem(tt+slot);
  var seq=Number(raw);
  return raw!==null && String(seq)===raw && Number.isSafeInteger(seq) && seq>=0 ? seq : 0;
}
function Kt(slot,seq) {
  slot=Bdz_scope(slot);
  PatientClinicalRequireLegacy("sync-cursor-write");
  if(!Number.isSafeInteger(seq) || seq<0) throw new Error('SYNC_CURSOR_INVALID');
  if(Bdz_nietrwaly()) { volatileCursors.set(slot,{generation:WorkspaceSyncGeneration,sequence:seq}); return; }
  if(!o.localStorage) throw new Error('SYNC_CURSOR_UNAVAILABLE');
  o.localStorage.setItem(tt+slot,String(seq));
}
function St(slot) {
  var scope=Bdz_scope(slot);
  volatileCursors.delete(scope);
  try { if (o.localStorage) { o.localStorage.removeItem(tt+scope); o.localStorage.removeItem('vilda-sync-cursor-v1:'+slot); } } catch {}
}
function Et(t){try{typeof o.document<"u"&&o.document.dispatchEvent&&o.document.dispatchEvent(new CustomEvent("vilda:sync-merged",{detail:{source:t},bubbles:!1}))}catch{}}var at=!1;async function B(t,e,a,r){if(!at){at=!0;try{if(!r||typeof r.applyEncryptedDelta!="function")return;Gt()?await Yt(t,e,a,r):await Bt(t,e,a,r)}catch{}finally{at=!1}}}async function Bt(t,e,a,r) {
  var response=await f(a+"/v1/slots/"+t+"/deltas",{method:"GET",headers:{Authorization:"Bearer "+e}},ct,Btr_LIMIT_STRONY_MS);
  if (!response?.ok || !Bdz_otwarty(r)) return;
  var page=await Btr_json(response);
  // This list has neither a submitted event ID nor an authoritative sequence.
  if (Array.isArray(page?.deltas) && page.deltas.length && Bdz_otwarty(r)) Bzd_wymusPobranie(t,null,'identity');
}
async function Yt(t,e,a,r,w){
  var n=bt(t);
  var response=await f(a+"/v1/slots/"+t+"/changes?since="+n+"&limit="+Bdz_LIMIT,{method:"GET",headers:{Authorization:"Bearer "+e}},ct,Btr_LIMIT_STRONY_MS);
  if (!response || !response.ok || !Bdz_otwarty(r)) return;
  var page=await Btr_json(response);
  if (!page || !Array.isArray(page.deltas) || !Bdz_otwarty(r)) return;
  var result=w || Bdz_wynik('legacy',n);
  if (page.cursorAhead===true || page.requiresBase===true) {
    result.stop=page.cursorAhead===true?'ahead':'base';
    Bzd_wymusPobranie(t,result,result.stop);
    return;
  }
  if (!Bdz_pierwszyDziennik(page,t,n)) {
    if (page.deltas.length || page.headSeq!==n) {
      result.stop='incarnation';
      Bzd_wymusPobranie(t,result,result.stop);
    }
    return;
  }
  var stop=await Bdz_legacyStrona(t,n,page.deltas,r,result);
  if (!stop && Bdz_otwarty(r)) {
    var cursor=bt(t);
    if (page.headSeq===cursor) Bzd_wymusZdejmij(t);
    else if (Number.isSafeInteger(page.headSeq) && page.headSeq>cursor &&
        (page.truncated===false || (!page.deltas.length && page.truncated!==true))) {
      result.stop='dziura';
      Bzd_wymusPobranie(t,result,result.stop);
    }
  }
  if (result.zmiana && Bdz_otwarty(r)) Et('changes-drain');
}
/* P-NOWE-URZADZENIE (decyzja wlasciciela 2026-10-12, etap 2): postep pierwszego pobrania na nowym urzadzeniu. Blob czytany strumieniem (body.getReader) zamiast arrayBuffer(): zdarzenie vilda:sync-download-progress {phase:"download",loaded,total} co najmniej co 100 ms i na koniec, potem {phase:"decrypt"} przed odszyfrowaniem; postep scalania pacjentow idzie jak dotad (vilda:vault-merge-progress). total: Content-Length odpowiedzi, a bez niego size z /status. Limit czasu f() konczy sie z naglowkami odpowiedzi, wiec samo cialo bloba nie mialo dotad zadnego limitu - zerwane polaczenie potrafilo wisiec bez konca, a ekran pobierania blokuje aplikacje. Teraz brak kolejnej porcji przez Mt (30 s) przerywa czytanie bledem TIMEOUT (z loaded i total). Odczyt wymaga strumienia z limitem bajtow. Bajty, odszyfrowanie, rozpakowanie i scalanie bez zmian. */function Bnd_zglos(t){try{typeof o.document<"u"&&o.document.dispatchEvent&&o.document.dispatchEvent(new CustomEvent("vilda:sync-download-progress",{detail:t,bubbles:!1}))}catch{}}function Bnd_mb(t){return t>=1048576?(t/1048576).toFixed(1)+" MB":Math.ceil(t/1024)+" kB"}function Bnd_krok(t,e,a){return new Promise(function(r,n){var i=setTimeout(function(){try{t.cancel().catch(function(){})}catch{}var c=new Error("VildaSync: timeout pobierania danych — brak postępu przez "+Math.round(Mt/1e3)+" s (pobrano "+Bnd_mb(e)+(a>0?" z "+Bnd_mb(a):"")+").");c.code="TIMEOUT",c.loaded=e,c.total=a,n(c)},Mt);t.read().then(function(c){clearTimeout(i),r(c)},function(c){clearTimeout(i),n(c)})})}async function Bnd_czytaj(response, expected) {
  var declared = Number(response.headers && response.headers.get("Content-Length"));
  var total = declared > 0 ? declared : (expected > 0 ? expected : 0), lastReport = 0;
  Bnd_zglos({phase:"download",loaded:0,total:total});
  var network = o.VildaNetworkBody;
  var bytes = await network.bytes(response, network.limits.blob, function (reader, loaded) {
    var now = Date.now();
    if (loaded && now - lastReport >= 100) {
      lastReport = now;
      Bnd_zglos({phase:"download",loaded:loaded,total:Math.max(total,loaded)});
    }
    return Bnd_krok(reader, loaded, total);
  });
  Bnd_zglos({phase:"download",loaded:bytes.length,total:Math.max(total,bytes.length)});
  return bytes.buffer.byteLength === bytes.byteLength ? bytes.buffer : bytes.slice().buffer;
}/* P-NOWE-URZADZENIE (etap 2, czerwony E2E odlamek 1/3 w CI #652): pierwsze pobranie danych na nowe urzadzenie ma wylacznosc. Wlacza ono synchronizacje od razu, wiec w trakcie (przy duzym blobie - minuty) inne wywolania pobieraly ten sam blob rownolegle: arkusz przypomnien 3 s po odblokowaniu (vilda_auth_ui.js wola syncPull z pominieciem flagi integracji) i panele powloki ladowane w tle (Start, Terminarz - pullNow w swojej ramce). Zmierzone w e2e: cztery rownolegle pobrania tego samego bloba, a zdarzenia postepu dwoch pobran w jednym dokumencie przeplataly sie na pasku okna. Teraz syncPull({pierwszePobranie:true}) (pullForNewDevice w vilda_sync_integration.js) trzyma blokade Web Locks w trybie wylacznym, a kazde inne pobranie (takze w syncFull, w wysylce i w restorePrevBlob) najpierw bierze i od razu zwalnia blokade wspoldzielona - czeka wiec tylko na trwajace pierwsze pobranie, we wszystkich ramkach i kartach tego profilu. Po nim widzi zapisany ETag i konczy sie "up-to-date" bez bloba. Zwykle pobrania nie czekaja na siebie nawzajem, jak dotad. Bez Web Locks (starsze przegladarki) albo przy bledzie blokady wylacznosc obejmuje sam dokument. */var Bpw_N="vilda-sync-pierwsze-pobranie-v1",Bpw_w=null;function Bpw_lk(){try{var t=o.navigator&&o.navigator.locks;return t&&typeof t.request=="function"?t:null}catch{return null}}function Bpw_wylacznie(t){var e=Bpw_lk(),a=!1,r=function(){return a=!0,t()},n=e?Promise.resolve().then(function(){return e.request(Bpw_N,{mode:"exclusive"},r)}).catch(function(l){if(a)throw l;return t()}):r(),i=Promise.resolve(n);Bpw_w=i;var c=function(){Bpw_w===i&&(Bpw_w=null)};return i.then(c,c),i}function Bpw_bariera(t){var e=Bpw_w?Bpw_w.then(function(){},function(){}):Promise.resolve();return t?e.then(function(){return t.request(Bpw_N,{mode:"shared"},function(){})}).then(function(){},function(){}):e}/* Care-plan records written by a client predating careContext can share the
 * current cloud ETag while lacking the encrypted workflow. Replay that blob
 * once per account/ETag when the vault detects a gap. Keep failures retryable
 * and share an in-flight repair in this document; ordinary pulls stay cheap. */
var CareSyncReplays = new Map();
var CareSyncNoGaps = new Map(), CareSyncObserved = new WeakSet(), CareSyncScanGeneration = 0;
function CareSyncObserve(vault) {
  if (CareSyncObserved.has(vault)) return;
  CareSyncObserved.add(vault);
  const changed = function () { CareSyncNoGaps.clear(); CareSyncScanGeneration += 1; };
  ['onPatientNoteChanged', 'onLock', 'onUnlock'].forEach(function (method) {
    if (typeof vault[method] === 'function') vault[method](changed);
  });
}
async function CareSyncReplay(vault, slotId, etag, check) {
  check();
  if (!etag || typeof vault.needsCarePlanSyncRepair !== 'function' || typeof vault.getCurrentUser !== 'function') return null;
  const user = vault.getCurrentUser();
  if (!user || !user.userId) return null;
  const assertCurrent = function () {
    check();
    const current = vault.getCurrentUser();
    if (!vault.isUnlocked() || !current || current.userId !== user.userId) throw u('VildaSync: konto zmieniło się podczas sprawdzania planów.', 'VAULT_LOCKED');
  };
  const key = JSON.stringify([user.userId, slotId]);
  CareSyncObserve(vault);
  if (CareSyncNoGaps.get(key) === etag) return null;
  const prior = CareSyncReplays.get(key);
  if (prior && prior.etag === etag) {
    const succeeded = prior.pending ? await prior.pending : true;
    assertCurrent();
    if (!succeeded) return CareSyncReplay(vault, slotId, etag, check);
    return null;
  }
  const scanGeneration = CareSyncScanGeneration;
  const needsRepair = await vault.needsCarePlanSyncRepair();
  assertCurrent();
  if (!needsRepair) {
    if (scanGeneration === CareSyncScanGeneration) CareSyncNoGaps.set(key, etag);
    return null;
  }
  const raced = CareSyncReplays.get(key);
  if (raced && raced.etag === etag) {
    const succeeded = raced.pending ? await raced.pending : true;
    assertCurrent();
    if (!succeeded) return CareSyncReplay(vault, slotId, etag, check);
    return null;
  }
  let finish;
  const pending = new Promise(function (resolve) { finish = resolve; });
  const ticket = { key, etag, pending, finish };
  CareSyncReplays.set(key, ticket);
  return ticket;
}
function CareSyncReplayDone(ticket, succeeded) {
  if (!ticket) return;
  if (!succeeded && CareSyncReplays.get(ticket.key) === ticket) CareSyncReplays.delete(ticket.key);
  ticket.pending = null;
  ticket.finish(succeeded);
}
function Y(options, check, slotId) {
  try {
    PatientClinicalRequireLegacy("sync-pull");
    check = check || LegacySyncSession();
    check();
  } catch (error) { return Promise.reject(error); }
  async function pull() {
    var locks=Bpw_lk(), started=false;
    if (locks) try {
      return await locks.request('vilda-legacy-full:'+Bpw_konto(I()),{mode:'exclusive'},function(){
        started=true; check(); return Bpw_pull(check,slotId);
      });
    } catch (error) { if (started) throw error; }
    check(); return Bpw_pull(check,slotId);
  }
  if (options && options.pierwszePobranie === true) return Bpw_wylacznie(pull);
  var locks = Bpw_lk();
  return !Bpw_w && !locks ? pull() : Bpw_bariera(locks).then(pull);
}
/* P-SESJA-ZAPISU: pelne pobranie konczy sie w sesji konta, ktorego materialem pobrano blob; ponowne logowanie zaczyna nowa sesje.
   Konto sprawdzane po odpowiedzi /status (przed zapisem stanu slotu i przed GET /blob), po sprawdzeniu pustej bazy (Vt),
   po odpowiedzi GET /blob (takze 304 i 404) i przed scaleniem: inne konto albo sejf zablokowany — SESSION_CHANGED, stan
   slotu bez zmian.
   Drenaz delt slotu tylko w sesji tego konta: rusza tylko przy tym samym koncie, a drenaz dostaje sejf, ktory przy
   zalogowanym innym koncie zachowuje sie jak zablokowany (Bpw_sejfKonta) — wt konczy partie przed kazda delta i po
   ostatniej, Yt nie przesuwa kursora slotu (jak przy blokadzie w trakcie partii, np. w czasie /changes). Sejf bez
   getCurrentUser (atrapy) — bez sprawdzenia. */
function Bpw_konto(t){if(!t||typeof t.getCurrentUser!="function")return void 0;try{var k=t.getCurrentUser();return k&&k.userId||null}catch(x){return null}}
function Bpw_inneKonto(t,kto){return Bpw_konto(t)!==kto}
function Bpw_przerwane(){return u("Synchronizacja przerwana. W trakcie zmieniła się sesja sejfu.","SESSION_CHANGED")}
function Bpw_sejfKonta(t,kto,check){if(!t||typeof t.applyEncryptedDelta!="function")return t;return{isUnlocked:function(){return !(check&&!LegacySyncCurrent(check))&&!(typeof t.isUnlocked=="function"&&!t.isUnlocked())&&!Bpw_inneKonto(t,kto)},applyEncryptedDelta:function(x,expected){if(check)check();return t.applyEncryptedDelta(x,expected)},zdarzenia:t._eventLog||null}}
function Bpw_dren(a,r,i,t,kto,Bdz_w,check){if(Bpw_inneKonto(t,kto)||!LegacySyncCurrent(check))return;var Bdz_s=Bpw_sejfKonta(t,kto,check),Bdz_p=Bdz_wlaczone()?Bze_isEventLogEnabled()?Bns_cykl(a,r,i,Bdz_s):Bdz_B(a,r,i,Bdz_s):B(a,r,i,Bdz_s).catch(function(){});Bdz_w&&typeof Bdz_w=="object"&&Bdz_wyniki.set(Bdz_w,Bdz_p)}
/* P-SYNC-ZDARZENIA (E2-PR4b; plan docs/SYNC_PRZYROSTOWA_PLAN.md 3.2 "Petla wysylki", wiersz 8b): wysylka zdarzen
   dziennika (POST /v1/slots/<slot>/events) i wlacznik dziennika. Od E2-PR6 (wiersz 12, PR wlaczajacy) wlacznik jest
   domyslnie otwarty przy "events" w health; flaga vilda-event-log-v1 = "0" wylacza dziennik na tym urzadzeniu (ukryty
   przelacznik w Ustawieniach), brak klucza i kazda inna wartosc = wlaczone, blad odczytu = wylaczone (jak pobieranie
   stronami, E2-PR1b). Do E2-PR6: tylko przy fladze dokladnie "1".
   isEventLogEnabled(): najpierw ostatni wynik GET /v1/health tej strony w pamieci (Bdz_api, bez magazynu): bez "events"
   koniec bez zadnego odczytu; dopiero potem flaga (inna niz "0") i Bdz_wlaczone() (pobieranie stronami, "Komputer
   prywatny", nie chmurowy, nie jednorazowy; korzysta z Bdz_ nizej). Sejf czyta ten wlacznik w bramce kolejki.
   pushEvents(events): partia 1-200 zdarzen {eid (UUID v4 malymi literami), iv, data}, cialo do 1 MiB; na serwer idzie
   dokladnie {eid, iv, data} (bez z i aad, plan 3.1). Nigdy nie rzuca: wynik {ok:true, accepted, rejected, headSeq, ts}
   albo {ok:false, powod, kod?, http?, retryAfterMs?}. Bez zadania: zle wejscie ('argument'), wylaczony dziennik
   ('wylaczone'), trwajace wysylanie w tym dokumencie ('w-locie'), pauza po 429 ze wspolnego klucza
   vilda-sync-rl-until-v1 ('pauza', RATE_LIMITED), zablokowany sejf ('zablokowany'), slot niezarejestrowany
   ('niezarejestrowany'), trasa formatu klinicznego inna niz legacy ('format', przed tozsamoscia i zadaniem, jak inne
   operacje synchronizacji). Limit 30 s takze na tresc odpowiedzi (Btr_json). Zmiana sesji (blokada albo inne konto) przed
   wyslaniem albo w trakcie: 'sesja' bez skutkow ubocznych. Odpowiedzi: 200 (ksztalt sprawdzony, inaczej 'odpowiedz');
   429 - odstep z Retry-After albo retryAfterSeconds (1-300 s, jak Bdz_odstep429) do vilda-sync-rl-until-v1 (najdalszy
   termin wygrywa; ten sam klucz pauzy co pelna wysylka); 401 - stan slotu wyczyszczony jak przy innych 401
   (AUTH_FAILED); 404 - zdarzenia wylaczone na serwerze: "events" zdjete z pamieci health tej strony (wlacznik zamkniety
   do nastepnego health); 413, 415, 400 (kod z ciala), 507 log_full, 5xx; siec i TIMEOUT; odmowa formatu klinicznego
   'format'; nieoczekiwany wyjatek 'blad'. ts z odpowiedzi 200 rozni sie od Date.now() o wiecej niz 60 s: vilda:sync-clock-skew (Qcs) ze zrodlem
   'server'. Bez onSyncStart/Complete/Error i bez sladow: zdecyduje nadawca (E2-PR4d), on tez sprawdza wlaczona
   synchronizacje. Tabela: ALGORITHMS P-SYNC-ZDARZENIA. */
var Bze_KLUCZ = 'vilda-event-log-v1', Bze_RL_KLUCZ = 'vilda-sync-rl-until-v1';
var Bze_LIMIT_MS = 3e4, Bze_ZEGAR_MS = 6e4, Bze_MAX_ZDARZEN = 200, Bze_MAX_BAJTOW = 1048576;
var Bze_EID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
var Bze_wLocie = !1; // trwajace pushEvents w tym dokumencie (jedno zadanie w locie)
function Bze_isEventLogEnabled() {
  try {
    if (!Bns_gora()) { // P-SYNC-NADAWCA: ramka — wlacznik okna nadrzednego (ta sama domena), bez wlasnego health
      var g = o.top && o.top.VildaSync;
      return !!g && g !== o.VildaSync && typeof g.isEventLogEnabled == 'function' && g.isEventLogEnabled() === true && !EpochRequired();
    }
    if (!Bdz_ma(Bdz_api[j()], 'events')) return false;
    if (!o.localStorage || o.localStorage.getItem(Bze_KLUCZ) === '0') return false;
    return Bdz_wlaczone();
  } catch (x) { return false; }
}
function Bze_odmowa(powod, kod, x) {
  var w = { ok: false, powod: powod };
  if (kod) w.kod = kod;
  return x ? Object.assign(w, x) : w;
}
/* Partia na serwer albo null (zle wejscie): tylko eid, iv i data; rozmiar ciala w bajtach UTF-8. */
function Bze_partia(events) {
  if (!Array.isArray(events) || events.length < 1 || events.length > Bze_MAX_ZDARZEN) return null;
  var out = [], eidy = Object.create(null);
  for (var i = 0; i < events.length; i++) {
    var e = events[i];
    if (!e || typeof e != 'object' || typeof e.eid != 'string' || !Bze_EID.test(e.eid) || eidy[e.eid]) return null;
    if (typeof e.iv != 'string' || e.iv.length < 1 || e.iv.length > 64 || typeof e.data != 'string') return null;
    eidy[e.eid] = !0;
    out.push({ eid: e.eid, iv: e.iv, data: e.data });
  }
  var cialo = JSON.stringify({ events: out });
  if (new TextEncoder().encode(cialo).byteLength > Bze_MAX_BAJTOW) return null;
  return { cialo: cialo, eidy: eidy, events: out };
}
function Bze_pauzaMs() {
  try {
    var t = Number(o.localStorage && o.localStorage.getItem(Bze_RL_KLUCZ)) || 0, r = t - Date.now();
    return r > 0 ? r : 0;
  } catch (x) { return 0; }
}
function Bze_ustawPauze(ms) {
  try {
    var t = Date.now() + ms, b = Number(o.localStorage && o.localStorage.getItem(Bze_RL_KLUCZ)) || 0;
    o.localStorage && t > b && o.localStorage.setItem(Bze_RL_KLUCZ, String(t));
  } catch (x) {}
}
function Bze_bezZdarzen(url) {
  var a = Bdz_api[url];
  if (a && Array.isArray(a.features)) a.features = a.features.filter(function (x) { return x !== 'events'; });
}
/* Odpowiedz 200: accepted [{eid, seq, dup}] i rejected [{eid, code}] tylko z eid tej partii, headSeq, ts; inaczej null. */
function Bze_odpowiedz(c, eidy) {
  if (!c || typeof c != 'object' || !Array.isArray(c.accepted) || !Array.isArray(c.rejected)) return null;
  if (!Number.isSafeInteger(c.headSeq) || c.headSeq < 0 || typeof c.ts != 'number' || !isFinite(c.ts)) return null;
  var acc = [], rej = [];
  for (var i = 0; i < c.accepted.length; i++) {
    var a = c.accepted[i];
    if (!a || typeof a.eid != 'string' || !eidy[a.eid] || !Number.isSafeInteger(a.seq) || a.seq < 1 || typeof a.dup != 'boolean') return null;
    acc.push({ eid: a.eid, seq: a.seq, dup: a.dup });
  }
  for (var k = 0; k < c.rejected.length; k++) {
    var r = c.rejected[k];
    if (!r || typeof r.eid != 'string' || !eidy[r.eid] || typeof r.code != 'string' || !r.code) return null;
    rej.push({ eid: r.eid, code: r.code });
  }
  return { ok: true, accepted: acc, rejected: rej, headSeq: c.headSeq, ts: c.ts };
}
function Bze_zegar(ts) {
  var d = ts - Date.now();
  if (Math.abs(d) > Bze_ZEGAR_MS) {
    Qcs({ offsetMs: d, thresholdMs: Bze_ZEGAR_MS, warn: !0, source: 'server', serverTsISO: new Date(ts).toISOString() });
  }
}
async function Bze_pushEvents(events, automatic) {
  var p = Bze_partia(events);
  if (!p) return Bze_odmowa('argument');
  if (!Bze_isEventLogEnabled()) return Bze_odmowa('wylaczone');
  if (Bze_wLocie) return Bze_odmowa('w-locie');
  var pz = Bze_pauzaMs();
  if (pz > 0) return Bze_odmowa('pauza', 'RATE_LIMITED', { retryAfterMs: pz });
  if (PatientClinicalRouteFailure('sync-events')) return Bze_odmowa('format');
  Bze_wLocie = !0;
  try {
    var t, mat, origin;
    try { t = I(); origin=LegacySyncSession(); mat = await t.getSyncMaterial(); } catch (x) { return Bze_odmowa('zablokowany'); }
    if (!LegacySyncCurrent(origin)) return Bze_odmowa('sesja');
    if (automatic && Bns_billingPaused()) return Bze_odmowa('odmowa','PRO_REQUIRED');
    var slot = mat && mat.slotId, url = j();
    if (typeof slot != 'string' || !slot || !m(slot).registered) return Bze_odmowa('niezarejestrowany');
    var odp;
    try {
      odp = await f(url + '/v1/slots/' + slot + '/events', { method: 'POST',
        headers: { Authorization: 'Bearer ' + mat.authToken, 'Content-Type': 'application/json' }, body: p.cialo }, Bze_LIMIT_MS, Bze_LIMIT_MS);
    } catch (x) {
      if (!LegacySyncCurrent(origin)) return Bze_odmowa('sesja');
      if (x?.code==='PRO_REQUIRED') return Bze_odmowa('odmowa','PRO_REQUIRED',{http:402});
      if (x && x.patientClinicalUnavailable) return Bze_odmowa('format');
      return Bze_odmowa('siec', x && x.code === 'TIMEOUT' ? 'TIMEOUT' : 'NETWORK');
    }
    var c = null, cx = null;
    try { c = await Btr_json(odp); } catch (x) { cx = x; }
    if (!LegacySyncCurrent(origin)) return Bze_odmowa('sesja');
    var s = odp.status;
    if (s === 200) {
      if (cx && cx.name === 'SyntaxError') return Bze_odmowa('odpowiedz', 'INVALID_RESPONSE', { http: s });
      if (cx) return Bze_odmowa('siec', cx.code === 'TIMEOUT' ? 'TIMEOUT' : 'NETWORK', { http: s });
      var w = Bze_odpowiedz(c, p.eidy);
      if (!w) return Bze_odmowa('odpowiedz', 'INVALID_RESPONSE', { http: s });
      Bze_zegar(w.ts);
      await Bzd_wlasneDopisz(slot, w.accepted, p.events);
      return w;
    }
    if (s === 429) {
      var ms = Bdz_odstep429(odp, c);
      Bze_ustawPauze(ms);
      return Bze_odmowa('odmowa', 'RATE_LIMITED', { http: s, retryAfterMs: ms });
    }
    if (s === 401) { C(slot); return Bze_odmowa('odmowa', 'AUTH_FAILED', { http: s }); }
    if (s === 404) { Bze_bezZdarzen(url); return Bze_odmowa('odmowa', 'EVENTS_DISABLED', { http: s }); }
    if (s === 413) return Bze_odmowa('odmowa', 'PAYLOAD_TOO_LARGE', { http: s });
    if (s === 415) return Bze_odmowa('odmowa', 'UNSUPPORTED_MEDIA_TYPE', { http: s });
    if (s === 400) {
      var k400 = c && c.error && typeof c.error.code == 'string' ? c.error.code : null;
      return Bze_odmowa('odmowa', 'INVALID_EVENTS', k400 ? { http: s, code: k400 } : { http: s });
    }
    if (s === 507) return Bze_odmowa('odmowa', 'LOG_FULL', { http: s });
    if (s >= 500) return Bze_odmowa('odmowa', 'SERVER', { http: s });
    return Bze_odmowa('odmowa', 'HTTP', { http: s });
  } catch (x) {
    return Bze_odmowa(x && x.patientClinicalUnavailable ? 'format' : 'blad');
  } finally { Bze_wLocie = !1; }
}
/* P-SYNC-DRENAZ-ZDARZEN: odbiorca sprawdza uwierzytelniona tozsamosc koperty przed
   scaleniem lub rozpoznaniem echa. Lokalny wpis echa obejmuje skrot konkretnych
   wyslanych bajtow. Koperty bez potwierdzonego kontekstu wymagaja pelnej kopii. Kwarantanna
   przechowuje pierwszy nieczytelny wpis do ponowienia od tego samego kursora.
   Potwierdzony kursor jest osobny dla profilu, slotu i generacji protokolu. */
var Bzd_K_WLASNE = 'vilda-sync-own-eids-v1:', Bzd_K_APPLIED = 'vilda-sync-applied-v1:', Bzd_WLASNE_MAX = 500;
var Bzd_WERSJA_MS = 2000, Bzd_WERSJA_WZOR = /^[0-9A-Za-z.+-]{1,32}$/;
var Bzd_wersja = null;                       // obietnica wersji SW (raz na dokument)
var Bzd_wymus = Object.create(null);         // konto/slot -> powod wymuszonego pelnego pobrania ('base', 'ahead', 'dziura')
var Bzd_proby = Object.create(null);         // slot -> { seq, proby } bledu zastosowania
var Bzd_ostBlad = Object.create(null);       // slot -> 'seq:kod' ostatniego sladu nieudanego zapisu kwarantanny
var Bzd_stan = new WeakMap();                // wynik drenazu -> { wlasne: Set, bezBazy }
var Bzd_nastepny = null, Bzd_nastepnySlot = null, Bzd_nastepnyArg = null; // jeden drenaz po trwajacym
function Bzd_wlasneCzytaj(t,scope=Bdz_scope(t)) {
  try {
    var entries=JSON.parse(o.localStorage.getItem(Bzd_K_WLASNE+scope) || '[]');
    return new Map(entries.filter(function (e) {
      return e && Bze_EID.test(e.eid) && /^[a-f0-9]{64}$/.test(e.digest);
    }).map(function (e) { return [e.eid,e.digest]; }));
  } catch { return new Map(); }
}
async function Bzd_digest(slot,eid,env) {
  var bytes=new TextEncoder().encode(JSON.stringify(['vilda-sync-event',slot,0,eid,env.iv,env.data,env.z??null,env.aad??0]));
  var hash=await o.crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(hash),function (b) { return b.toString(16).padStart(2,'0'); }).join('');
}
async function Bzd_wlasneDopisz(slot,accepted,events) {
  try {
    var scope=Bdz_scope(slot), ids=new Set(accepted.map(function (e) { return e.eid; }));
    var receipts=await Promise.all(events.filter(function (e) { return ids.has(e.eid); }).map(async function (e) {
      return [e.eid,await Bzd_digest(slot,e.eid,e)];
    }));
    var known=Bzd_wlasneCzytaj(slot,scope);
    for (var entry of receipts) known.set(entry[0],entry[1]);
    o.localStorage.setItem(Bzd_K_WLASNE+scope,JSON.stringify(Array.from(known,function (e) {
      return {eid:e[0],digest:e[1]};
    }).slice(-Bzd_WLASNE_MAX)));
  } catch { /* Missing receipt makes a later echo use the ordinary idempotent merge. */ }
}
async function Bzd_expected(slot,row,known) {
  if (!Bze_EID.test(row.eid)) return null;
  var expected={slotId:slot,epoch:0,eid:row.eid,own:false};
  var digest=known.get(row.eid);
  if (digest) {
    if (await Bzd_digest(slot,row.eid,row.payload)!==digest) return null;
    expected.own=true;
  }
  return expected;
}
function Bzd_zapytajWersje() {
  if (Bzd_wersja) return Bzd_wersja;
  Bzd_wersja = new Promise(function (gotowe) {
    var kanal = null, zegar = null, koniec = !1;
    function zakoncz(v) {
      if (koniec) return;
      koniec = !0;
      if (zegar !== null) try { o.clearTimeout(zegar); } catch (x) {}
      try { kanal.port1.onmessage = null; kanal.port1.close(); } catch (x) {}
      gotowe(v);
    }
    try {
      var n = o.navigator, sw = n && n.serviceWorker && n.serviceWorker.controller;
      if (!sw || typeof sw.postMessage != 'function' || typeof o.MessageChannel != 'function') { zakoncz(null); return; }
      kanal = new o.MessageChannel();
      kanal.port1.onmessage = function (ev) {
        var d = ev && ev.data;
        zakoncz(d && d.type === 'VILDA_WERSJA' && typeof d.wersja == 'string' && Bzd_WERSJA_WZOR.test(d.wersja) ? d.wersja : null);
      };
      zegar = o.setTimeout(function () { zakoncz(null); }, Bzd_WERSJA_MS);
      sw.postMessage({ type: 'VILDA_WERSJA' }, [kanal.port2]);
    } catch (x) { zakoncz(null); }
  });
  return Bzd_wersja;
}
function Bzd_slad(typ, dane) {
  try {
    var v = o.VildaVault, a = o.VildaAuditLog;
    if (!v || typeof v.isUnlocked != 'function' || !v.isUnlocked() || !a || typeof a.log != 'function') return;
    Promise.resolve(a.log(typ, dane)).then(null, function () {});
  } catch (x) {}
}
function Bzd_skrot(r, wynik) {
  try { return r.zdarzenia.resultSummary(wynik); } catch (x) { return { status: 'unknown' }; }
}
/* Wynik operacji magazynu: SYNC_DB_SCHEMA — do konca przebiegu bez operacji na bazie. */
function Bzd_baza(w, x) {
  var st = Bzd_stan.get(w);
  if (st && x && x.ok === false && x.code === 'SYNC_DB_SCHEMA') st.bezBazy = !0;
  return !!(x && x.ok === !0);
}
function Bzd_bezBazy(w) { var st = Bzd_stan.get(w); return !!(st && st.bezBazy); }
// A verified full merge can leave a retained journal gap untouched. This hint only
// throttles another merge of those exact bytes. Every pull still checks the head
// and polls the journal, and only its contiguous records can advance the cursor.
var LegacyJournalRetryMs = 5 * 60 * 1000;
function LegacyJournalRecentlyChecked(slot, record) {
  if (!record || record.scope!==Bdz_scope(slot) || record.cursor!==bt(slot)) return false;
  var elapsed=Date.now()-record.checkedAt;
  return elapsed>=0 && elapsed<LegacyJournalRetryMs;
}
function Bzd_wymusPobranie(slot, drain, reason) {
  Bzd_wymus[Bdz_scope(slot)]=reason;
  var state=m(slot), record=state.journalRecovery;
  if (drain && (!LegacyJournalRecentlyChecked(slot,record) || record.etag!==state.localEtag)) drain.wymus=reason;
}
function LegacyJournalCheckedHead(slot,head,state) {
  var record=state.journalRecovery;
  return head.applied && LegacyJournalRecentlyChecked(slot,record) &&
    record.revision===head.revision && record.digest===head.digest && record.etag===head.etag;
}
function LegacyJournalEmptySession(vault,head) {
  var hydration=LegacySnapshotHydrated.get(vault);
  return hydration?.emptyPatients===true && hydration.digest===head.digest && LegacySyncCurrent(hydration.check);
}
function Bzd_wymusZdejmij(slot) { delete Bzd_wymus[Bdz_scope(slot)]; }
function LegacyJournalChecked(slot,head) {
  return {scope:Bdz_scope(slot),cursor:bt(slot),revision:head.revision,digest:head.digest,etag:head.etag,checkedAt:Date.now()};
}
/* Zastosowanie wiersza z trescia przy dzienniku: 'zmiana' | 'ok' | 'nieczytelne' | 'kwarantanna' | 'zastosowanie' |
   'busy' | 'blokada'. Straznik formatu klinicznego przed i po wywolaniu (jego blad leci dalej: stop 'format'). */
async function Bzd_zastosuj(t, d, r, w) {
  if (!Bdz_otwarty(r)) return 'blokada';
  var L = r.zdarzenia, x;
  if (!L || typeof L.applyEncryptedEvent != 'function') return 'blokada';
  PatientClinicalRequireLegacy('apply-sync-delta');
  var expected=await Bzd_expected(t,d,Bzd_stan.get(w).wlasne);
  if (!expected) return 'identity';
  if (!Bdz_otwarty(r)) return 'blokada';
  x = await L.applyEncryptedEvent(d.payload,expected);
  PatientClinicalRequireLegacy('apply-sync-delta');
  if (!Bdz_otwarty(r)) return 'blokada';
  var st = x && x.status, pr = Bzd_proby[t];
  if (st !== 'apply-error' && pr && pr.seq === d.seq) delete Bzd_proby[t];
  if (st === 'verified-echo') return 'wlasne';
  if (st === 'unreadable' && x.reason === 'identity') return 'identity';
  if (st === 'applied') return Bdz_czyZmiana(x.result) ? 'zmiana' : 'ok';
  if (st === 'unreadable') return await Bzd_doKwarantanny(t, d, x, r, w) ? 'nieczytelne' : 'kwarantanna';
  if (st === 'busy') {
    var kod = typeof x.code == 'string' ? x.code : '';
    if (kod.indexOf('CARE_LINEAGE_') === 0 || kod.indexOf('CARE_FORMAT_') === 0) y(k, { operation: 'pull', error: u('VildaSync: scalenie zdarzenia odrzucone (' + kod + ').', kod) });
    return 'busy';
  }
  if (st === 'apply-error') {
    var n = pr && pr.seq === d.seq ? pr.proby + 1 : 1;
    Bzd_proby[t] = { seq: d.seq, proby: n };
    w.proby = n;
    w.kod = typeof x.code == 'string' ? x.code : null;
    if (n === 1) Bzd_slad('sync.event.error', Bzd_skrot(r, x));
    return 'zastosowanie';
  }
  return 'blokada'; // locked, session-changed i nieznany status: bez zapisu kursora z tej strony
}
async function Bzd_doKwarantanny(t, d, x, r, w) {
  var q;
  if (Bzd_bezBazy(w)) q = { ok: !1, powod: 'blad', code: 'SYNC_DB_SCHEMA' };
  else {
    var wersja = await Bzd_zapytajWersje();
    if (!Bdz_otwarty(r)) return !1;
    q = await r.zdarzenia.quarantinePut({ seq: d.seq, eid: d.eid, payload: d.payload }, x, { slotId: t, appVersion: wersja });
    Bzd_baza(w, q);
  }
  if (!Bdz_otwarty(r)) return !1;
  if (q && q.ok === !0) {
    delete Bzd_ostBlad[t];
    if (q.nowy === !0) { w.kwarantanna += 1; Bzd_slad('sync.event.unreadable', Bzd_skrot(r, x)); }
    return !0;
  }
  var powod = q && typeof q.powod == 'string' ? q.powod : 'blad', code = q && typeof q.code == 'string' ? q.code : null;
  w.kod = code;
  var klucz = d.seq + ':' + powod + ':' + code;
  if (Bzd_ostBlad[t] !== klucz) { Bzd_ostBlad[t] = klucz; Bzd_slad('sync.quarantine.failed', code ? { powod: powod, code: code } : { powod: powod }); }
  return !1;
}
/* A quarantined row can be released only after the verified contiguous prefix covers it. */
async function Bzd_poDrenazu(t,r,w) {
  if (!Bdz_otwarty(r) || w.stop==='format') return;
  var L=r.zdarzenia, floor=bt(t);
  if (!Bzd_bezBazy(w)) {
    var min=await L.quarantineMinSeq({slotId:t});
    if (!Bdz_otwarty(r)) return;
    if (Bzd_baza(w,min)) {
      if (Number.isSafeInteger(min.seq) && min.seq<=floor) {
        var list=await L.quarantineList({slotId:t});
        if (!Bdz_otwarty(r)) return;
        if (Bzd_baza(w,list)) {
          var covered=list.wiersze.filter(function (q) { return q.slotId===t && q.seq<=floor; });
          var released=await L.quarantineRelease(covered.map(function(q){return q.seq;}),{slotId:t});
          if (!Bdz_otwarty(r)) return;
          if (Bzd_baza(w,released)) w.ponowione=released.usuniete.length;
        }
      }
      w.appliedUpTo=floor;
      try {
        if (o.localStorage && o.localStorage.getItem(Bzd_K_APPLIED+Bdz_scope(t))!==String(floor)) o.localStorage.setItem(Bzd_K_APPLIED+Bdz_scope(t),String(floor));
      } catch {}
    }
  }
  if (w.stop==='head' && typeof L.markSyncCaughtUp==='function') await L.markSyncCaughtUp();
}
/* Drenaz stronami przy dzienniku: pola wyniku, pierscien, ponowienie kwarantanny (sufiks), Bdz_drenaz, koniec. */
async function Bzd_drenaz(t, e, a, r, n, w) {
  w.dziennik = !0;
  w.wlasne = 0; w.kwarantanna = 0; w.ponowione = 0; w.innySlot = 0; w.wlasneWKwarantannie = 0;
  w.wymus = null; w.proby = null; w.appliedUpTo = null;
  Bzd_stan.set(w, { wlasne: Bzd_wlasneCzytaj(t), bezBazy: !1 });
  if (!r.zdarzenia) { w.stop = 'blokada'; return; }
  await Bdz_drenaz(t, e, a, r, n, w);
  await Bzd_poDrenazu(t, r, w);
}
/* Drugie pobranie tego samego slotu w trakcie drenazu (dziennik): jeden drenaz po biezacym, z argumentami ostatniej prosby. */
function Bzd_poTrwajacym(t, e, a, r) {
  Bzd_nastepnyArg = [t, e, a, r];
  if (Bzd_nastepny && Bzd_nastepnySlot === t) return Bzd_nastepny;
  var p = Bdz_trwa.then(function () {
    var g = Bzd_nastepnyArg;
    if (Bzd_nastepny === p) { Bzd_nastepny = null; Bzd_nastepnySlot = null; Bzd_nastepnyArg = null; }
    return g ? Bdz_B(g[0], g[1], g[2], g[3]) : null;
  });
  Bzd_nastepny = p;
  Bzd_nastepnySlot = t;
  return p;
}
/* P-SYNC-NADAWCA (E2-PR4d; plan docs/SYNC_PRZYROSTOWA_PLAN.md 3.2 "Nadawca", "Petla wysylki", "Chowanie", wiersz 8d;
   decyzje wlasciciela 2026-11-11 nr 3 i 5): nadawca kolejki zdarzen. USPIONE: nic nie rusza bez wlaczonego dziennika
   (Bze_isEventLogEnabled); sluchacze, zegar bicia serca i kanal powstaja dopiero przy pierwszym uzyciu z dziennikiem
   (Bns_aktywuj). Bez dziennika flushOutbox, scheduleFlush i flushKeepalive oddaja { ok: false, powod: 'wylaczone' }.
   Jeden nadawca na konto w przegladarce: tylko dokument najwyzszego poziomu; ramka tylko dopisuje (wlacznik z okna
   nadrzednego) i pinguje {type:'outbox'} przez kanal vilda-sync-data. Rola: bicie serca
   vilda-outbox-heartbeat-v1:<userId> = {d: dokument, t: ms} co 20 s; bicie innego dokumentu mlodsze niz 90 s = inny
   nadawca; starsze — przejecie (Web Lock ze steal). Web Lock vilda-outbox-sender:<userId> na kazda partie (ifAvailable;
   kolejnosc blokad: nadawca, potem wspoldzielona blokada bazy w operacjach kolejki; nigdy wylaczna bazy pod nadawca).
   flushOutbox: warunki (dziennik, synchronizacja wlaczona, sejf odblokowany, tryb konta z wpisu rejestru = lokalny,
   brak zatrzymania po 401 do odblokowania, brak odstepu po bledzie, budzet 20 zadan /events na 60 s, rola), potem
   partie: outboxTake (200, 1 MiB; czekaNaWLocie bez wlasnego zadania — outboxRequeueStale i drugi odczyt),
   pushEvents, wynik: 200 — outboxAccept, outboxReject partia, wiersze bez odpowiedzi z powrotem (bez proby), slad
   sync.push.ok {rows, bytes, seq}, nastepna partia tylko po pelnej; 429 — bez proby, wysylka po koncu pauzy; 401 — bez
   proby, zatrzymanie do odblokowania; blad sieci, limit czasu, 5xx, 507 i bledy kontraktu — proba + 1 i odstep 2, 4,
   8, 16, 30, 60 s (potem przy biciu serca); sesja, blokada, brak rejestracji, wylaczony dziennik, format — bez proby,
   koniec. Blad magazynu kolejki — slad sync.queue.failed {op, code}. scheduleFlush: 1,5 s. flushKeepalive (hidden,
   pagehide, freeze, blur; nadawca, ktory juz wysylal w tym dokumencie, bez trwajacej wysylki, w budzecie): pierwsze
   wpisy do 60 000 B przez fetch keepalive (Bearer, JSON), przy wyjatku albo odrzuceniu fetch sendBeacon text/plain
   {token, events}; najwyzej 65 536 B w locie na dokument. Wznowienie (pageshow, visible): outboxRequeueStale
   (wiersze w locie ponad 60 s) i scheduleFlush. Cykl w pobraniu z dziennikiem: emissionsSettled (czeka takze na
   przeglad przy odblokowaniu), jedna partia wysylki (reszta przez scheduleFlush; trwajaca wysylka nie wstrzymuje
   drenazu), drenaz; drenaz, ktory cos scalil — sweepOutbox i scheduleFlush. Bicie serca: przeglad co 24 h. Operacje
   kolejki i kwarantanny sprawdzaja sesje tak jak zapis karty (P-SESJA-ZAPISU): zmiana sesji w trakcie konczy
   operacje bez zapisu.
   Tabela: ALGORITHMS P-SYNC-NADAWCA. */
var Bns_K_BICIE = 'vilda-outbox-heartbeat-v1:', Bns_BLOKADA = 'vilda-outbox-sender:', Bns_KANAL = 'vilda-sync-data';
var Bns_BICIE_MS = 20000, Bns_MARTWY_MS = 90000, Bns_ZWLOKA_MS = 1500, Bns_DOBA_MS = 864e5;
var Bns_ODSTEPY_S = [2, 4, 8, 16, 30, 60], Bns_BUDZET = 20, Bns_OKNO_MS = 60000;
var Bns_KEEPALIVE_B = 60000, Bns_KEEPALIVE_LIMIT_B = 65536, Bns_ZAPAS_B = 263168; // zapas: zdarzenie do 256 KiB + JSON
var Bns_dok = null;                          // identyfikator tego dokumentu (bicie serca)
var Bns_aktywny = !1, Bns_trwa = null, Bns_zadanie = !1;
var Bns_zegarBicia = null, Bns_zegarPlanu = null, Bns_zegarPowrotu = null;
var Bns_zadania = [];                        // chwile zadan /events z tego dokumentu (budzet 20 na 60 s)
var Bns_odstep = { n: 0, do: 0 };            // odstep po bledzie sieci albo serwera
var Bns_stop401 = !1;                        // po 401: do nastepnego odblokowania
var Bns_material = null;                     // { uid, slotId, authToken } z ostatniej wysylki (keepalive)
var Bns_keepaliveB = 0;
var Bns_przegladAt = 0;                      // chwila ostatniego przegladu 24 h z tego dokumentu
var Bns_kanalObj = null;
function Bns_gora() { try { return o.self === o.top; } catch (x) { return !1; } }
function Bns_id() {
  if (Bns_dok) return Bns_dok;
  try { Bns_dok = o.crypto && typeof o.crypto.randomUUID == 'function' ? o.crypto.randomUUID() : null; } catch (x) { Bns_dok = null; }
  if (!Bns_dok) Bns_dok = 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  return Bns_dok;
}
function Bns_sejf() { var v = o.VildaVault; return v && typeof v.isUnlocked == 'function' && v.isUnlocked() ? v : null; }
function Bns_konto(v) { try { var k = v && v.getCurrentUser(); return k && typeof k.userId == 'string' ? k.userId : null; } catch (x) { return null; } }
// Zdarzenia sejfu przez to samo opakowanie konta co drenaz (Bpw_sejfKonta, pole zdarzenia).
function Bns_dziennik(v) { try { var s = v && Bpw_sejfKonta(v, Bns_konto(v)); return (s && s.zdarzenia) || null; } catch (x) { return null; } }
function Bns_billingPaused() { return o.VildaSyncIntegration?.automaticPublicationPaused?.()===true; }
function Bns_syncWlaczona() {
  try {
    var i = o.VildaSyncIntegration;
    if (i && typeof i.isSyncEnabled == 'function') return i.isSyncEnabled() === !0;
    return !!(o.localStorage && o.localStorage.getItem('vilda-sync-enabled-v1') === 'true');
  } catch (x) { return !1; }
}
function Bns_bicieCzytaj(uid) {
  try {
    var s = o.localStorage && o.localStorage.getItem(Bns_K_BICIE + uid), b = s ? JSON.parse(s) : null;
    return b && typeof b.d == 'string' && Number.isSafeInteger(b.t) ? b : null;
  } catch (x) { return null; }
}
function Bns_bicieZapisz(uid) {
  try { if (o.localStorage) o.localStorage.setItem(Bns_K_BICIE + uid, JSON.stringify({ d: Bns_id(), t: Date.now() })); } catch (x) {}
}
/* 'wlasna' (brak bicia albo wlasne), 'przejecie' (cudze starsze niz 90 s albo z chwila w przyszlosci) albo 'inny'. */
function Bns_rola(uid) {
  // P-SYNC-NADAWCA-WPIECIA: dokument z poprzednia tozsamoscia (slot zastapiony rotacja w innej karcie, znacznik
  // P-SYNC-ROTACJA-KART) oddaje role: bez wysylki na stary slot i bez bicia serca; po 90 s przejmuje inny dokument.
  if (Bns_material && Bns_material.uid === uid && Brv_jest(Bns_material.slotId)) return 'inny';
  var b = Bns_bicieCzytaj(uid);
  if (!b || b.d === Bns_id()) return 'wlasna';
  var wiek = Date.now() - b.t;
  return wiek > Bns_MARTWY_MS || wiek < -Bns_MARTWY_MS ? 'przejecie' : 'inny';
}
function Bns_wynik(powod, w, dod) {
  var r = Object.assign({ ok: powod === null, powod: powod }, w || {});
  if (dod) Object.assign(r, dod);
  return r;
}
function Bns_wBudzecie() {
  var t = Date.now();
  Bns_zadania = Bns_zadania.filter(function (x) { return t - x < Bns_OKNO_MS && t >= x; });
  return Bns_zadania.length < Bns_BUDZET;
}
function Bns_planujZa(ms) {
  try {
    if (Bns_zegarPowrotu !== null) o.clearTimeout(Bns_zegarPowrotu);
    Bns_zegarPowrotu = o.setTimeout(function () { Bns_zegarPowrotu = null; Bns_planuj(); }, Math.max(0, ms));
  } catch (x) {}
}
function Bns_blad(w, op, x) {
  var code = x && typeof x.code == 'string' ? x.code : null, powod = x && typeof x.powod == 'string' ? x.powod : 'blad';
  if (code && code.indexOf('SYNC_DB_') === 0) Bzd_slad('sync.queue.failed', { op: op, code: code });
  w.kod = code;
  return powod;
}
/* Wiersze partii bez rozstrzygniecia serwera wracaja do pending (bezProby) albo z proba (proba = true). */
async function Bns_zwroc(L, eidy, code, proba) {
  if (!eidy.length) return;
  try { await L.outboxFail(eidy, { code: code, bezProby: !proba }); } catch (x) {}
}
function Bns_doBudzetu() {
  var t = Date.now(), n = Bns_zadania.length ? Math.min.apply(null, Bns_zadania) : t;
  return Math.max(0, n + Bns_OKNO_MS - t);
}
/* Jedna partia pod blokada nadawcy: 'dalej' (pelna partia wyslana, moze byc nastepna), 'koniec' (pusto albo partia
   niepelna) albo powod stopu. W pauzie 429 i poza budzetem — bez pobrania wierszy, wysylka zaplanowana na koniec. */
async function Bns_partia(v, L, uid, w) {
  Bns_bicieZapisz(uid);
  var pz = Bze_pauzaMs();
  if (pz > 0) { w.kod = 'RATE_LIMITED'; w.ponowZaMs = pz; Bns_planujZa(pz); return 'pauza'; }
  if (!Bns_wBudzecie()) { w.ponowZaMs = Bns_doBudzetu(); Bns_planujZa(w.ponowZaMs); return 'budzet'; }
  var t = await L.outboxTake();
  if (!Bns_sejf() || Bns_konto(v) !== uid) return 'sesja';
  if (!t || t.ok === !1) return Bns_blad(w, 'outboxTake', t);
  if (t.czekaNaWLocie === !0 && !t.wiersze.length && !Bns_zadanie) {
    var z = await L.outboxRequeueStale();
    if (z && z.ok === !1) return Bns_blad(w, 'outboxRequeueStale', z);
    t = await L.outboxTake();
    if (!Bns_sejf() || Bns_konto(v) !== uid) return 'sesja';
    if (!t || t.ok === !1) return Bns_blad(w, 'outboxTake', t);
  }
  if (!t.wiersze.length) return t.czekaNaWLocie === !0 ? 'w-locie' : 'koniec';
  var eidy = t.wiersze.map(function (r) { return r.eid; });
  Bns_zadania.push(Date.now());
  Bns_zadanie = !0;
  var p;
  try {
    p = await Bze_pushEvents(t.wiersze.map(function (r) { return { eid: r.eid, iv: r.env.iv, data: r.env.data }; }), true);
  } finally { Bns_zadanie = !1; }
  if (p && p.ok === !0) {
    var przyjete = p.accepted.map(function (a) { return a.eid; }), odrz = p.rejected.map(function (a) { return { eid: a.eid, code: a.code }; });
    var znane = new Set(przyjete.concat(odrz.map(function (a) { return a.eid; })));
    var acc = await L.outboxAccept(przyjete);
    if (acc && acc.ok === !1) Bns_blad(w, 'outboxAccept', acc);
    if (odrz.length) {
      var rej = await L.outboxReject(odrz);
      if (rej && rej.ok === !1) Bns_blad(w, 'outboxReject', rej);
    }
    await Bns_zwroc(L, eidy.filter(function (e) { return !znane.has(e); }), 'NO_RESULT', !1);
    Bns_odstep = { n: 0, do: 0 };
    w.partie += 1;
    w.wyslane += przyjete.length;
    w.odrzucone += odrz.length;
    Bzd_slad('sync.push.ok', { rows: przyjete.length, bytes: t.bodyBytes, seq: p.headSeq });
    if (odrz.length) {
      var ov = odrz.filter(function (a) { return a.code === 'oversize'; }).length;
      Bzd_slad('sync.push.rejected', { oversize: ov, invalid: odrz.length - ov });
    }
    // Dalej tylko po pelnej partii (200 wierszy albo cialo blisko 1 MiB — nastepny wiersz moglby sie nie zmiescic).
    return t.wiersze.length >= Bze_MAX_ZDARZEN || t.bodyBytes > Bze_MAX_BAJTOW - Bns_ZAPAS_B ? 'dalej' : 'koniec';
  }
  var kod = p && typeof p.kod == 'string' ? p.kod : null, powod = p && typeof p.powod == 'string' ? p.powod : 'blad';
  w.kod = kod;
  if (powod === 'pauza' || kod === 'RATE_LIMITED') {
    await Bns_zwroc(L, eidy, 'RATE_LIMITED', !1);
    var ms = p && typeof p.retryAfterMs == 'number' ? p.retryAfterMs : Bns_ODSTEPY_S[0] * 1000;
    w.ponowZaMs = ms;
    Bns_planujZa(ms);
    return 'pauza';
  }
  if (kod === 'PRO_REQUIRED') { await Bns_zwroc(L,eidy,kod,false); return 'plan'; }
  if (kod === 'AUTH_FAILED') { await Bns_zwroc(L, eidy, kod, !1); Bns_stop401 = !0; return 'zatrzymany'; }
  if (kod === 'EVENTS_DISABLED') { await Bns_zwroc(L, eidy, kod, !1); return 'wylaczone'; }
  if (powod === 'siec' || powod === 'odpowiedz' || powod === 'odmowa' || powod === 'blad') {
    await Bns_zwroc(L, eidy, kod || 'ERROR', !0);
    var n = Math.min(Bns_odstep.n, Bns_ODSTEPY_S.length - 1), krok = Bns_ODSTEPY_S[n] * 1000;
    Bns_odstep = { n: Bns_odstep.n + 1, do: Date.now() + krok };
    w.ponowZaMs = krok;
    if (Bns_odstep.n <= Bns_ODSTEPY_S.length) Bns_planujZa(krok); // po ostatnim kroku — przy biciu serca
    return 'odstep';
  }
  await Bns_zwroc(L, eidy, kod || powod.toUpperCase(), !1); // sesja, zablokowany, niezarejestrowany, wylaczone, format, w-locie
  return powod;
}
async function Bns_flushJeden(maks) {
  var w = { partie: 0, wyslane: 0, odrzucone: 0, kod: null };
  if (!Bns_gora()) return Bns_wynik('ramka', w);
  if (!Bze_isEventLogEnabled()) return Bns_wynik('wylaczone', w);
  Bns_aktywuj();
  if (!Bns_syncWlaczona()) return Bns_wynik('synchronizacja-wylaczona', w);
  var v = Bns_sejf(), L = Bns_dziennik(v);
  if (!v || !L) return Bns_wynik('zablokowany', w);
  var uid = Bns_konto(v);
  if (!uid) return Bns_wynik('zablokowany', w);
  if (Bns_billingPaused()) return Bns_wynik('plan',w,{kod:'PRO_REQUIRED'});
  if (Bns_stop401) return Bns_wynik('zatrzymany', w);
  if (Date.now() < Bns_odstep.do) return Bns_wynik('odstep', w, { ponowZaMs: Bns_odstep.do - Date.now() });
  var tryb;
  try { tryb = await v.getStorageMode(uid); } catch (x) { tryb = null; }
  if (!Bns_sejf() || Bns_konto(v) !== uid) return Bns_wynik('sesja', w);
  if (tryb !== v.STORAGE_MODE_LOCAL) return Bns_wynik('tryb', w);
  try {
    var mat = await v.getSyncMaterial();
    if (Bns_konto(v) === uid && mat) Bns_material = { uid: uid, slotId: mat.slotId, authToken: mat.authToken };
  } catch (x) {}
  var rola = Bns_rola(uid);
  if (rola === 'inny') return Bns_wynik('inny-nadawca', w);
  for (;;) {
    var r = await Bns_podBlokada(uid, rola === 'przejecie', function () { return Bns_partia(v, L, uid, w); });
    rola = 'wlasna';
    if (r === 'zajeta') return Bns_wynik('inny-nadawca', w);
    if (r === 'koniec') return Bns_wynik(null, w);
    if (r !== 'dalej') return Bns_wynik(r, w);
    if (maks && w.partie >= maks) { Bns_planuj(); return Bns_wynik(null, w, { dalej: !0 }); }
  }
}
async function Bns_podBlokada(uid, steal, fn) {
  var nl;
  try { nl = o.navigator && o.navigator.locks; } catch (x) { nl = null; }
  if (!nl || typeof nl.request != 'function') return fn();
  var op = steal ? { mode: 'exclusive', steal: !0 } : { mode: 'exclusive', ifAvailable: !0 };
  return nl.request(Bns_BLOKADA + uid, op, function (lock) { return lock ? fn() : 'zajeta'; });
}
/* flushOutbox(): jedna wysylka naraz w dokumencie (partie, dopoki sa i pozwala budzet); nigdy nie rzuca. maks — najwyzej
   tyle partii, reszta przez scheduleFlush (cykl w pobraniu: jedna). */
function Bns_flush(maks) {
  if (Bns_trwa) return Bns_trwa;
  var p = Bns_flushJeden(typeof maks == 'number' && maks > 0 ? maks : 0).then(null, function (x) {
    return Bns_wynik(x && x.patientClinicalUnavailable ? 'format' : 'blad', { partie: 0, wyslane: 0, odrzucone: 0, kod: null });
  }).then(function (r) { if (Bns_trwa === p) Bns_trwa = null; return r; });
  Bns_trwa = p;
  return p;
}
/* scheduleFlush(): w dokumencie najwyzszego poziomu wysylka po 1,5 s (kolejne wywolania w tym czasie dolaczaja);
   w ramce ping do okna nadrzednego. */
function Bns_planuj() {
  try {
    if (!Bze_isEventLogEnabled()) return { ok: !1, powod: 'wylaczone' };
    if (Bns_billingPaused()) return {ok:false,powod:'plan',kod:'PRO_REQUIRED'};
    Bns_aktywuj();
    if (!Bns_gora()) {
      if (Bns_kanalObj) Bns_kanalObj.postMessage({ type: 'outbox' });
      return { ok: !0, powod: 'ramka' };
    }
    if (Bns_zegarPlanu === null) {
      Bns_zegarPlanu = o.setTimeout(function () { Bns_zegarPlanu = null; Bns_flush(); }, Bns_ZWLOKA_MS);
    }
    return { ok: !0, powod: null };
  } catch (x) { return { ok: !1, powod: 'blad' }; }
}
function Bns_beacon(url, mat, ev) {
  try {
    var n = o.navigator, tresc = JSON.stringify({ token: mat.authToken, events: ev });
    return !!(n && typeof n.sendBeacon == 'function' && n.sendBeacon(url, new o.Blob([tresc], { type: 'text/plain' })));
  } catch (x) { return !1; }
}
/* flushKeepalive(): przy chowaniu strony; najwyzej jedna partia do 60 000 B, w locie najwyzej 65 536 B na dokument. */
async function Bns_keepalive() {
  try {
    if (!Bns_gora() || !Bze_isEventLogEnabled()) return { ok: !1, powod: 'wylaczone' };
    var v = Bns_sejf(), L = Bns_dziennik(v), uid = Bns_konto(v), mat = Bns_material;
    if (!L || !uid || !mat || mat.uid !== uid || Bns_trwa || Bns_zadanie || Bns_stop401) return { ok: !1, powod: 'pomin' };
    if (PatientClinicalRouteFailure('sync-events')) return { ok: !1, powod: 'format' };
    if (Bns_billingPaused()) return {ok:false,powod:'plan',kod:'PRO_REQUIRED'};
    if (!Bns_syncWlaczona() || Bns_rola(uid) === 'inny' || !m(mat.slotId).registered) return { ok: !1, powod: 'pomin' };
    if (Bze_pauzaMs() > 0) return { ok: !1, powod: 'pauza' };
    if (!Bns_wBudzecie()) return { ok: !1, powod: 'budzet' };
    var extra = JSON.stringify(mat.authToken).length + 9; // ,"token": w ciele text/plain
    var origin=LegacySyncSession();
    var t = await L.outboxTake({ maxBytes: Bns_KEEPALIVE_B, extraBytes: extra });
    if (!LegacySyncCurrent(origin)) return {ok:false,powod:'sesja'};
    if (!t || t.ok === !1) return { ok: !1, powod: Bns_blad({}, 'outboxTake', t) };
    if (!t.wiersze.length) return { ok: !1, powod: t.czekaNaWLocie ? 'w-locie' : 'pusto' };
    var ev = t.wiersze.map(function (r) { return { eid: r.eid, iv: r.env.iv, data: r.env.data }; });
    var eidy = t.wiersze.map(function (r) { return r.eid; }), pt = Bze_partia(ev), bajty = t.bodyBytes;
    if (Bns_billingPaused()) { await Bns_zwroc(L,eidy,'PRO_REQUIRED',false); return {ok:false,powod:'plan',kod:'PRO_REQUIRED'}; }
    if (!pt) { await Bns_zwroc(L, eidy, 'ARGUMENT', !1); return { ok: !1, powod: 'argument' }; }
    var cialo = pt.cialo;
    if (Bns_keepaliveB + bajty > Bns_KEEPALIVE_LIMIT_B) { await Bns_zwroc(L, eidy, 'KEEPALIVE_LIMIT', !1); return { ok: !1, powod: 'limit' }; }
    var url = j() + '/v1/slots/' + mat.slotId + '/events', sposob = 'fetch', odp = null;
    var zwolnij = function () { Bns_keepaliveB = Math.max(0, Bns_keepaliveB - bajty); };
    Bns_keepaliveB += bajty;
    Bns_zadania.push(Date.now());
    try {
      odp = fetch(url, { method: 'POST', keepalive: !0, cache: 'no-store',
        headers: { Authorization: 'Bearer ' + mat.authToken, 'Content-Type': 'application/json' }, body: cialo });
    } catch (x) { odp = null; }
    if (!odp) {
      sposob = 'beacon';
      var ok = Bns_beacon(url, mat, ev);
      zwolnij();
      if (!ok) { await Bns_zwroc(L, eidy, 'BEACON_FAILED', !1); return { ok: !1, powod: 'beacon' }; }
    } else {
      // Odpowiedz, gdy dojdzie (strona zyje dalej): jak w partii; bez rozstrzygniecia (blad HTTP, zly ksztalt) — wiersze
      // z powrotem do pending bez proby. fetch odrzucony (limit keepalive przegladarki albo siec) — zapasowo sendBeacon;
      // jego odpowiedz jest niewidoczna, wiec wiersze zostaja w locie i wracaja przy wznowieniu (60 s; serwer odrzuca
      // powtorke po eid). Strona zamknieta: wiersze w locie wracaja przy nastepnym starcie.
      Promise.resolve(odp).then(function (r) {
        if (!LegacySyncCurrent(origin)) return null;
        if (r?.status===402) { LegacyPublicationRefused(origin); return 'PRO_REQUIRED'; }
        return r && r.ok ? Btr_json(r).then(null, function () { return null; }) : null;
      }, function () { return LegacySyncCurrent(origin) && !Bns_billingPaused() && Bns_beacon(url, mat, ev) ? 'beacon' : null; }).then(async function (c) {
        if (c === 'beacon' || !LegacySyncCurrent(origin)) return null;
        if (c==='PRO_REQUIRED') return Bns_zwroc(L,eidy,c,false);
        var a = c ? Bze_odpowiedz(c, pt.eidy) : null;
        if (!a) return Bns_zwroc(L, eidy, 'KEEPALIVE', !1);
        var znane = new Set(a.accepted.concat(a.rejected).map(function (x) { return x.eid; }));
        await Bzd_wlasneDopisz(mat.slotId, a.accepted, pt.events); // pierscien wlasnych zdarzen jak w pushEvents (przed drenazem)
        return Promise.resolve(L.outboxAccept(a.accepted.map(function (x) { return x.eid; }))).then(function () {
          return a.rejected.length ? L.outboxReject(a.rejected.map(function (x) { return { eid: x.eid, code: x.code }; })) : null;
        }).then(function () { return Bns_zwroc(L, eidy.filter(function (e) { return !znane.has(e); }), 'NO_RESULT', !1); });
      }).then(null, function () {}).then(zwolnij);
    }
    return { ok: !0, powod: null, sposob: sposob, wiersze: eidy.length, bytes: bajty };
  } catch (x) { return { ok: !1, powod: 'blad' }; }
}
/* Wznowienie strony: wpisy w locie starsze niz 60 s wracaja do pending, potem wysylka. */
function Bns_wznow() {
  try {
    var v = Bns_sejf(), L = Bns_dziennik(v);
    if (!L || !Bns_gora() || !Bze_isEventLogEnabled()) return;
    Promise.resolve(L.outboxRequeueStale()).then(function () { Bns_planuj(); }, function () {});
  } catch (x) {}
}
/* Bicie serca co 20 s (dokument najwyzszego poziomu): rola, wpis bicia (tylko wlasna rola; przejecie zapisuje dopiero
   partia pod blokada ze steal), przeglad co 24 h, wysylka po wyczerpanych odstepach. Bez dziennika albo przy
   zablokowanym sejfie zegar dalej tyka, nic nie robi. */
function Bns_tik() {
  Bns_zegarBicia = null;
  try {
    var v = Bns_sejf(), uid = Bns_konto(v), rola = uid ? Bns_rola(uid) : 'inny';
    if (v && uid && Bze_isEventLogEnabled() && Bns_syncWlaczona() && rola !== 'inny') {
      if (rola === 'wlasna') Bns_bicieZapisz(uid);
      var L = Bns_dziennik(v), t = Date.now();
      if (L && t - Bns_przegladAt >= Bns_DOBA_MS) {
        Bns_przegladAt = t;
        Promise.resolve(L.sweepOutbox()).then(function () { Bns_planuj(); }, function () {});
      } else if (t >= Bns_odstep.do) Bns_planuj();
    }
  } catch (x) {}
  try { Bns_zegarBicia = o.setTimeout(Bns_tik, Bns_BICIE_MS); } catch (x) {}
}
/* Aktywacja przy pierwszym uzyciu z dziennikiem: sluchacze i zegar; raz na dokument. */
function Bns_aktywuj() {
  if (Bns_aktywny) return;
  Bns_aktywny = !0;
  Bns_przegladAt = Date.now();
  try {
    if (typeof o.BroadcastChannel == 'function') {
      Bns_kanalObj = new o.BroadcastChannel(Bns_KANAL);
      if (Bns_gora()) Bns_kanalObj.addEventListener('message', function (e) { if (e && e.data && e.data.type === 'outbox') Bns_planuj(); });
    }
  } catch (x) { Bns_kanalObj = null; }
  try {
    var v = o.VildaVault, L = Bns_dziennik(v);
    if (L && typeof L.onBulkChange == 'function') L.onBulkChange(function () { Bns_planuj(); });
    if (v && typeof v.onUnlock == 'function') v.onUnlock(function () { Bns_stop401 = !1; Bns_odstep = { n: 0, do: 0 }; });
  } catch (x) {}
  if (!Bns_gora()) return;
  try {
    var d = o.document;
    if (d && typeof d.addEventListener == 'function') {
      d.addEventListener('visibilitychange', function () { if (d.visibilityState === 'hidden' || d.hidden === !0) Bns_keepalive(); else Bns_wznow(); });
      d.addEventListener('freeze', function () { Bns_keepalive(); });
    }
    if (typeof o.addEventListener == 'function') {
      o.addEventListener('pagehide', function () { Bns_keepalive(); });
      o.addEventListener('blur', function () { Bns_keepalive(); });
      o.addEventListener('pageshow', function () { Bns_wznow(); });
      // E2-PR4e1 (plan 3.2, p. 5): po odzyskaniu sieci bez czekania na koniec odstepu.
      o.addEventListener('online', function () { Bns_odstep = { n: 0, do: 0 }; Bns_planuj(); });
    }
  } catch (x) {}
  try { Bns_zegarBicia = o.setTimeout(Bns_tik, Bns_BICIE_MS); } catch (x) {}
}
/* Cykl pobrania z dziennikiem (Bpw_dren): emisje domkniete, jedna partia wysylki (bez czekania na trwajaca wysylke),
   drenaz; drenaz ze zmiana — przeglad i scheduleFlush. */
function Bns_przeglad(L, r) {
  return L && typeof L.sweepOutbox == 'function' && Bdz_otwarty(r) ? Promise.resolve(L.sweepOutbox()).then(null, function () { return null; }) : Promise.resolve(null);
}
function Bns_cykl(t, e, a, r) {
  Bns_aktywuj();
  var L = r && r.zdarzenia;
  return Promise.resolve().then(function () {
    return L && typeof L.emissionsSettled == 'function' ? L.emissionsSettled() : null;
  }).then(function () { return Bns_trwa ? null : Bns_flush(1); }).then(null, function () { return null; }).then(function () {
    return Bdz_B(t, e, a, r);
  }).then(function (w) {
    if (!w || w.zmiana !== !0) return w;
    return Bns_przeglad(L, r).then(function () { Bns_planuj(); return w; });
  });
}
/* P-SYNC-NADAWCA-WPIECIA (E2-PR4e1; plan docs/SYNC_PRZYROSTOWA_PLAN.md 3.2 "Chowanie", "Rotacja tozsamosci", 3.3
   "Realtime", wiersz 8e): wpiecia nadawcy, USPIONE jak nadawca (bez dziennika nic nie rusza).
   - Chowanie strony: pelna wysylka z keepalive (ht) najpierw oddaje kolejke zdarzen do flushKeepalive, a PUT z keepalive
     rusza, gdy zadanie zdarzen juz wyszlo (najwyzej 500 ms) — limit keepalive przegladarki (64 KiB w locie) jest
     wspolny, a zdarzenia sa mniejsze i wazniejsze.
   - Rotacja tozsamosci (revokeAllDevices): przed rotateSyncIdentity wysylka kolejki na stary slot, najwyzej 30 s;
     w ramce przez okno nadrzedne. Wiersze kolejki nie sa zwiazane ze slotem, wiec reszta wyjdzie na nowy. Zaraz po
     rotacji nadawca zapomina material starego slotu (keepalive) i zatrzymanie po 401, i zeruje odstep. Dokument
     z poprzednia tozsamoscia (rotacja w innej karcie) oddaje role nadawcy (Bns_rola).
   - sendOutboxBounded(ms) (E2-PR4e2): ta sama wysylka z limitem — sejf przed zmiana trybu przechowywania z „Komputer
     prywatny” na inny (potem kasowanie kolejki konta albo znacznik ponowienia, P-DZIENNIK-ZDARZEN).
   - Ramka WebSocket: sprawdzenie kolejnego seq, tozsamosci koperty i aktualnej sesji.
     Potwierdzony zapis dotyczy wylacznie zastosowanego wiersza lub zweryfikowanego
     echa. Ramka poza kolejnoscia czeka na zwykly drenaz.
   Tabela: ALGORITHMS P-SYNC-NADAWCA-WPIECIA. */
var Bns_ROTACJA_MS = 30000, Bns_KA_CZEKAJ_MS = 500, Bns_kaPrzed = null;
function Bns_najpierwZdarzenia() {
  try {
    if (Bns_gora() && Bze_isEventLogEnabled()) Bns_kaPrzed = Promise.resolve(Bns_keepalive()).then(null, function () { return null; });
  } catch (x) {}
}
function Bns_poZdarzeniach() {
  var p = Bns_kaPrzed;
  Bns_kaPrzed = null;
  if (!p) return Promise.resolve();
  return new Promise(function (ok) {
    var z = null;
    try { z = o.setTimeout(ok, Bns_KA_CZEKAJ_MS); } catch (x) { z = null; }
    p.then(function () { try { if (z !== null) o.clearTimeout(z); } catch (x) {} ok(); });
  });
}
function Bns_poRotacji() {
  Bns_material = null;
  Bns_stop401 = !1;
  Bns_odstep = { n: 0, do: 0 };
}
function Bns_przedRotacja() {
  return Bns_flushDo(Bns_ROTACJA_MS);
}
// sendOutboxBounded(ms) (E2-PR4e2; wola sejf przy zmianie trybu przechowywania): ta sama wysylka co przed rotacja,
// z limitem ms (1..30 000; inaczej 30 000). Bez dziennika null.
function Bns_flushOgraniczony(ms) {
  var t = Number(ms);
  if (!(t > 0) || t > Bns_ROTACJA_MS) t = Bns_ROTACJA_MS;
  return Bns_flushDo(t);
}
// Wysylka kolejki z limitem czasu: w dokumencie najwyzszego poziomu Bns_flush, w ramce flushOutbox okna nadrzednego;
// po limicie { ok: false, powod: 'limit' }; bez dziennika albo bez okna nadrzednego null. Nigdy nie odrzuca.
function Bns_flushDo(ms) {
  try {
    if (!Bze_isEventLogEnabled()) return Promise.resolve(null);
    var g = Bns_gora() ? null : o.top && o.top.VildaSync;
    if (!Bns_gora() && !(g && g !== o.VildaSync && typeof g.flushOutbox == 'function')) return Promise.resolve(null);
    var p = Bns_gora() ? Bns_flush() : Promise.resolve(g.flushOutbox());
    return new Promise(function (ok) {
      var z = null;
      try { z = o.setTimeout(function () { ok({ ok: !1, powod: 'limit' }); }, ms); } catch (x) { z = null; }
      p.then(function (w) { try { if (z !== null) o.clearTimeout(z); } catch (x) {} ok(w); }, function () { ok(null); });
    });
  } catch (x) { return Promise.resolve(null); }
}
// Within its first registration SlotHub keeps one permanent sequence per submitted ID.
// A wipe preserves the sequence high-water mark, so later registrations (and old
// services without this evidence) can only supply authenticated full snapshots.
function Bdz_pierwszyDziennik(page,slot,cursor) {
  if (page?.oldestSeq!==1 || page.format!=='sql') return false;
  // The old cursor could include rows with no binding. It can suppress a
  // second merge of those rows, but can never certify a new watermark.
  if (Bdz_nietrwaly()) return true;
  var old=Number(o.localStorage?.getItem('vilda-sync-cursor-v2:0:'+Bdz_scope(slot)));
  return !Number.isSafeInteger(old) || old<=cursor;
}
async function Bpr_ramka(fr) {
  try {
    if (!Bze_isEventLogEnabled()) return { ok: !1, powod: 'wylaczone' };
    if (!fr || typeof fr != 'object' || !fr.payload || typeof fr.payload != 'object') return { ok: !1, powod: 'argument' };
    if (PatientClinicalRouteFailure('apply-sync-delta')) return { ok: !1, powod: 'format' };
    var v = Bns_sejf(), uid = Bns_konto(v), L = Bns_dziennik(v);
    if (!v || !uid || !L || typeof L.applyEncryptedEvent != 'function') return { ok: !1, powod: 'zablokowany' };
    var check=LegacySyncSession(), mat = await v.getSyncMaterial();
    check();
    if (!Bns_sejf() || Bns_konto(v) !== uid || !mat || typeof mat.slotId != 'string') return { ok: !1, powod: 'sesja' };
    var slot=mat.slotId;
    // A burst of later frames wakes the ordinary paged drain instead of queuing an HTTP read per frame.
    if (!Number.isSafeInteger(fr.seq) || fr.seq!==bt(slot)+1 || fr.gap===true || fr.stored===false) return {ok:false,powod:'kolejnosc',kursor:false,zmiana:false};
    return await Bdz_zBlokada(slot,async function () {
      check();
      if (fr.seq!==bt(slot)+1) return {ok:false,powod:'kolejnosc',kursor:false,zmiana:false};
      if (!Bze_EID.test(fr.eid)) {
        Bzd_wymusPobranie(slot,null,'identity');
        return {ok:false,powod:'identity',kursor:false,zmiana:false};
      }
      var pageResponse=await f(j()+'/v1/slots/'+slot+'/changes?since='+(fr.seq-1)+'&limit=1',
        {method:'GET',headers:{Authorization:'Bearer '+mat.authToken}},ct,Btr_LIMIT_STRONY_MS);
      check();
      if (!pageResponse.ok) return {ok:false,powod:'odczyt',kursor:false,zmiana:false};
      var page=await Btr_json(pageResponse);
      check();
      if (!Bdz_pierwszyDziennik(page,slot,fr.seq-1)) {
        Bzd_wymusPobranie(slot,null,'incarnation');
        return {ok:false,powod:'incarnation',kursor:false,zmiana:false};
      }
      var row=page.deltas?.[0];
      if (!row?.payload || row.gap || page.deltas.length!==1 || row.seq!==fr.seq || row.eid!==fr.eid ||
          page.nextSince!==row.seq || !Number.isSafeInteger(page.headSeq) || page.headSeq<row.seq || page.cursorAhead || page.requiresBase) {
        return {ok:false,powod:'kolejnosc',kursor:false,zmiana:false};
      }
      var expected=await Bzd_expected(slot,row,Bzd_wlasneCzytaj(slot));
      check();
      if (!expected) {
        Bzd_wymusPobranie(slot,null,'identity');
        return {ok:false,powod:'identity',kursor:false,zmiana:false};
      }
      PatientClinicalRequireLegacy('apply-sync-delta');
      var x=await L.applyEncryptedEvent(row.payload,expected);
      check(); PatientClinicalRequireLegacy('apply-sync-delta');
      if (!x || (x.status!=='applied' && x.status!=='verified-echo')) {
        if (x?.status==='unreadable') Bzd_wymusPobranie(slot,null,'identity');
        return {ok:false,powod:x && x.reason || 'zastosowanie',status:x && x.status,kursor:false,zmiana:false};
      }
      Bdz_kursorWGore(slot,fr.seq);
      try {
        if (o.localStorage && o.localStorage.getItem(Bzd_K_APPLIED+Bdz_scope(slot))===String(fr.seq-1)) o.localStorage.setItem(Bzd_K_APPLIED+Bdz_scope(slot),String(fr.seq));
      } catch {}
      return {ok:true,powod:null,status:x.status==='verified-echo'?'wlasne':x.status,kursor:true,zmiana:Bdz_czyZmiana(x.result)};
    });
  } catch (x) {
    return { ok: !1, powod: x && x.patientClinicalUnavailable ? 'format' : x && x.code==='SESSION_CHANGED' ? 'sesja' : 'blad' };
  }
}
/* P-SYNC-STRONY (E2-PR1; plan docs/SYNC_PRZYROSTOWA_PLAN.md 3.3 "drainChanges"; decyzje wlasciciela 2026-10-29 nr 1 i 2):
   dziennik zmian stronami (/changes?since=N&limit=200, petla po truncated, ciaglosc seq) zamiast jednej strony legacy
   na pobranie. Od E2-PR1b (P-SYNC-STRONY-DOMYSLNIE) DOMYSLNIE WLACZONE: wylacza tylko vilda-sync-paged-v1 = "0"
   (dokladnie ten tekst) albo window.VILDA_SYNC_PAGED === false; VILDA_SYNC_PAGED === true wlacza mimo "0". Dalej tylko
   przy wlaczonym /changes (Gt), w trybie "Komputer prywatny" (nie chmurowym, nie jednorazowym) i gdy GET /v1/health
   (bez tokenu, wynik tylko w pamieci tej strony) podaje features z "changes-paged". Flaga "0", tryb w pracy albo
   jednorazowy: B, Yt, Bpw_pull i syncPull dzialaja jak przed E2-PR1 (zapis bazowy legacy
   tests/unit/sync-zadania-bazowe.test.mjs). Worker bez changes-paged: jedno zadanie legacy poprzedzone GET /v1/health
   (raz na 10 min), os jak w zapisie bazowym DOMYSLNIE v36. Cofniecie dla wszystkich: rewert E2-PR1b (decyzja 2).
   Kursor potwierdza ciagly przetworzony prefiks. Luka lub blad zatrzymuje przed wierszem. Drenaz konczy sie w sesji
   konta, ktorym ruszyl (P-SESJA-ZAPISU): przed kazdym zadaniem, po odpowiedzi, przed i po kazdym wierszu i przed zapisem
   kursora sejf musi byc odblokowany na tym samym koncie (Bpw_sejfKonta); inaczej koniec bez zapisu kursora z tej strony
   i bez vilda:sync-merged. onSyncComplete zostaje w dzisiejszym miejscu; na koniec drenazu czeka tylko
   syncPull({czekajNaDrenaz:true}), po zwolnieniu blokady pierwszego pobrania.
   Format kliniczny jak w wt i Yt (PatientClinicalRequireLegacy; o trasie decyduje sejf): "apply-sync-delta" na
   poczatku strony z wierszami oraz przed i po kazdym applyEncryptedDelta, "sync-cursor" przed kazdym zapisem kursora.
   Odmowa (albo blad scalenia z patientClinicalUnavailable) konczy drenaz stopem 'format': bez zapisu kursora z tej
   strony, bez onSyncError i bez vilda:sync-merged za te strone — jak dzis, gdy wt albo Yt rzuca, a B to polyka.
   Potwierdzony pelny stan moze pokryc przyciety zakres. */
var Bdz_KLUCZ = 'vilda-sync-paged-v1', Bdz_LIMIT = 200, Bdz_MAX_STRON = 10, Bdz_BUDZET_MS = 20000;
var Bdz_TTL_MS = 600000, Bdz_TTL_BRAK_MS = 15000, Bdz_HEALTH_MS = 5000;
var Bdz_429_DOMYSLNIE_S = 30, Bdz_429_SUFIT_S = 300;
var Bdz_KLUCZ_DZIURY = 'vilda-sync-dziura-v1:';
var Bdz_api = Object.create(null);        // url -> wynik health (tylko pamiec, TTL)
var Bdz_wykrywanie = Object.create(null); // url -> obietnica trwajacego GET /v1/health (jedno naraz)
var Bdz_przerwaDo = Object.create(null);  // slot -> ms: przerwa po 429 (tylko pamiec)
var Bdz_status = Object.create(null);     // slot -> ostatni wynik drenazu (getDrainStatus)
var Bdz_trwa = null, Bdz_trwaSlot = null; // obietnica trwajacego drenazu stronami w tym dokumencie i jego slot
var Bdz_wyniki = new WeakMap();           // obiekt wyniku pobrania -> obietnica jego drenazu (czekajNaDrenaz)
/* Tryb jednorazowy: te same trzy sygnaly co q(); wyjatek = jednorazowy (bezpiecznie: bez stronicowania). */
function Bdz_jednorazowy() {
  try {
    var p = o.VildaPersistence, v = o.VildaVault;
    if (p && typeof p.isEphemeralMode == 'function' && p.isEphemeralMode()) return true;
    if (v && typeof v.isEphemeralMode == 'function' && v.isEphemeralMode()) return true;
    return !!(o.sessionStorage && o.sessionStorage.getItem('vilda-ephemeral-session-v1') === '1');
  } catch (x) { return true; }
}
/* Tylko odczyty (klucz flagi, VILDA_SYNC_PAGED, potem Gt, K i tryb jednorazowy); przy "0" nic poza kluczem flagi
   i VILDA_SYNC_PAGED. Brak klucza i kazda wartosc inna niz "0" = wlaczone (E2-PR1b); blad odczytu = wylaczone. */
function Bdz_wlaczone() {
  if (EpochRequired()) return false;
  try {
    var g = o.VILDA_SYNC_PAGED;
    var wl = typeof g == 'boolean' ? g : !(o.localStorage && o.localStorage.getItem(Bdz_KLUCZ) === '0');
    return wl && Gt() && !K() && !Bdz_jednorazowy();
  } catch (x) { return false; }
}
function Bdz_ma(api, nazwa) { return !!api && Array.isArray(api.features) && api.features.indexOf(nazwa) !== -1; }
/* GET /v1/health bez Authorization (proste zadanie CORS). v36 nie ma pola api; nie-OK, siec, limit czasu i zly JSON
   daja features [] (legacy). Wynik z changes-paged wazny 10 min. Poprawna odpowiedz bez changes-paged (v36 bez pola api,
   v37a z sqlite true/false) tez 10 min: od E2-PR1b (pobieranie stronami domyslnie) zegar pobiera co ~20 s, a przy 15 s
   kazde pobranie na takim workerze wysylaloby health (stary izolat zaraz po wdrozeniu v37a odpowiada jak v36: legacy
   do 10 min). Przejsciowe (sqlite null = DO na starym kodzie albo nieudana sonda, nie-OK, siec, limit czasu, zly JSON)
   15 s. Odmowa formatu klinicznego (straznik "sync-http" w f) tez daje legacy, ale bez pamieci (nastepny drenaz pyta
   od nowa). */
async function Bdz_zapytajHealth(url) {
  var w = { api: null, sqlite: null, features: [], wersja: null, at: Date.now(), waznyDo: 0 }, odmowa = false, pewny = false;
  try {
    var odp = await f(url + '/v1/health', { method: 'GET' }, Bdz_HEALTH_MS, Bdz_HEALTH_MS);
    if (odp && odp.ok) {
      var c = await Btr_json(odp);
      if (c && typeof c == 'object') {
        w.wersja = typeof c.version == 'string' ? c.version : null;
        pewny = true; // v36: poprawna odpowiedz bez pola api
        if (Number.isSafeInteger(c.api)) {
          w.api = c.api;
          w.sqlite = typeof c.sqlite == 'boolean' ? c.sqlite : null;
          w.features = Array.isArray(c.features) ? c.features.filter(function (x) { return typeof x == 'string'; }) : [];
          pewny = w.sqlite !== null;
        }
      }
    }
  } catch (x) { odmowa = !!(x && x.patientClinicalUnavailable); } // legacy
  w.waznyDo = odmowa ? w.at : w.at + (pewny || Bdz_ma(w, 'changes-paged') ? Bdz_TTL_MS : Bdz_TTL_BRAK_MS);
  return w;
}
function Bdz_wykryj(url) {
  var m = Bdz_api[url];
  if (m && Date.now() < m.waznyDo) return Promise.resolve(m);
  if (!Bdz_wykrywanie[url]) {
    Bdz_wykrywanie[url] = Bdz_zapytajHealth(url).then(function (w) {
      Bdz_api[url] = w;
      delete Bdz_wykrywanie[url];
      return w;
    });
  }
  return Bdz_wykrywanie[url];
}
function Bdz_kopiaApi(a) {
  if (!a) return null;
  return { api: a.api, sqlite: a.sqlite, features: a.features.slice(), wersja: a.wersja, at: a.at, waznyDo: a.waznyDo };
}
/* Stop po wyjatku: odmowa formatu klinicznego (straznik w f, wt, Yt albo Bdz_*) = 'format'; kazdy inny = 'siec'.
   Jak dzis rzut z wt/Yt, ktory B polyka: bez onSyncError. */
function Bdz_stopWyjatku(w, x) {
  w.stop = x && x.patientClinicalUnavailable ? 'format' : 'siec';
  w.kod = (x && x.code) || null;
}
/* r = opakowanie Bpw_sejfKonta: zablokowany sejf albo inne konto = zamkniety. */
function Bdz_otwarty(r) { return !(typeof r.isUnlocked == 'function' && !r.isUnlocked()); }
/* Te same 19 licznikow co wt (straznik rownosci w tests/unit/sync-dziennik-drenaz.test.mjs D37). P-SYNC-LIMIT-ODCZYTU
   (2026-11-11, decyzja 2): doszly wersje (dodane, zmienione, w Koszu, przyciete), listy pacjentow, preferencje i klucze
   logowania — vilda:sync-merged po kazdym rodzaju zmiany, ktory zwraca scalanie. */
function Bdz_czyZmiana(i) {
  return !!i && ((i.addedPatientCount || 0) > 0 || (i.deletedPatientCount || 0) > 0 || (i.addedPatientNoteCount || 0) > 0
    || (i.updatedPatientNoteCount || 0) > 0 || (i.deletedPatientNoteCount || 0) > 0 || (i.mergedPatientCount || 0) > 0
    || (i.addedNoteCount || 0) > 0 || (i.updatedNoteCount || 0) > 0 || (i.deletedNoteCount || 0) > 0
    || (i.addedSnapshotCount || 0) > 0 || (i.updatedSnapshotCount || 0) > 0 || (i.trashedSnapshotCount || 0) > 0
    || (i.prunedSnapshotCount || 0) > 0 || (i.addedPatientListCount || 0) > 0 || (i.updatedPatientListCount || 0) > 0
    || (i.deletedPatientListCount || 0) > 0 || (i.updatedPreferenceCount || 0) > 0 || (i.addedPasskeyCount || 0) > 0
    || (i.removedPasskeyCount || 0) > 0);
}
/* Wynik jednego wiersza z trescia. Zastosowanie (ps) oddaje null takze przy zablokowanym sejfie, wiec "nieczytelne"
   tylko, gdy sejf byl otwarty przed i po wywolaniu. vildaMergeBusy: MERGE_BUSY albo SESSION_CHANGED tego samego konta.
   Jak wt: straznik formatu klinicznego przed i po wywolaniu, a jego blad (takze ze scalenia) leci dalej przed
   sprawdzeniem blokady (stop 'format' w Bdz_wykonaj); busy z kodem CARE_LINEAGE_* albo CARE_FORMAT_* przy otwartym
   sejfie zglasza ten sam onSyncError co wt. */
async function Bdz_zastosuj(t, d, r, known) {
  if (!Bdz_otwarty(r)) return 'blokada';
  var i;
  try {
    PatientClinicalRequireLegacy('apply-sync-delta');
    var expected=await Bzd_expected(t,d,known);
    if (!expected) return 'identity';
    if (!Bdz_otwarty(r)) return 'blokada';
    i = await r.applyEncryptedDelta(d.payload,expected);
    PatientClinicalRequireLegacy('apply-sync-delta');
  } catch (x) {
    if (x && x.patientClinicalUnavailable) throw x;
    if (!Bdz_otwarty(r)) return 'blokada';
    if (!(x && x.vildaMergeBusy)) return 'blad';
    var kod = typeof x.code == 'string' ? x.code : '';
    if (kod.indexOf('CARE_LINEAGE_') === 0 || kod.indexOf('CARE_FORMAT_') === 0) y(k, { operation: 'pull', error: x });
    return 'busy';
  }
  if (!Bdz_otwarty(r)) return 'blokada';
  if (i == null) return 'nieczytelne';
  if (i.verifiedEventEcho===true && expected.own) return 'wlasne';
  return Bdz_czyZmiana(i) ? 'zmiana' : 'ok';
}
/* Kazdy zapis kursora z drenazu: najpierw straznik "sync-cursor" jak w Yt (blad leci dalej: stop 'format'). */
function Bdz_kursorWGore(t,v) {
  PatientClinicalRequireLegacy('sync-cursor');
  if (v>bt(t)) Kt(t,v);
}
var Bdz_kolejki=new Map();
function Bdz_zBlokada(slot,fn) {
  var locks=o.navigator && o.navigator.locks;
  if (locks && typeof locks.request==='function') return locks.request('vilda-changes-v2:'+slot,{mode:'exclusive'},fn);
  var previous=Bdz_kolejki.get(slot) || Promise.resolve();
  var operation=previous.then(fn,fn);
  Bdz_kolejki.set(slot,operation);
  return operation.finally(function () { if (Bdz_kolejki.get(slot)===operation) Bdz_kolejki.delete(slot); });
}
// Only the authenticated watermark in an already merged full snapshot can cover pruned history.
function Bdz_potwierdzBaze(slot,coveredThrough,check) {
  return Bdz_zBlokada(slot,function () {
    check();
    if (Number.isSafeInteger(coveredThrough) && coveredThrough>0) Bdz_kursorWGore(slot,coveredThrough);
  });
}
/* Licznik dziury w localStorage (przezywa przejscia miedzy stronami i restart aplikacji); tylko przy pobieraniu stronami. */
function Bdz_dziuraCzytaj(t) {
  try {
    var s = o.localStorage && o.localStorage.getItem(Bdz_KLUCZ_DZIURY + t);
    if (!s) return null;
    var d = JSON.parse(s);
    return d && Number.isSafeInteger(d.od) && Number.isSafeInteger(d.do) && Number.isSafeInteger(d.proby) ? d : null;
  } catch (x) { return null; }
}
function Bdz_dziuraZapisz(t, d) {
  try {
    if (!o.localStorage) return;
    if (d) o.localStorage.setItem(Bdz_KLUCZ_DZIURY + t, JSON.stringify(d));
    else if (o.localStorage.getItem(Bdz_KLUCZ_DZIURY + t) != null) o.localStorage.removeItem(Bdz_KLUCZ_DZIURY + t);
  } catch (x) { /* bez licznika: kazdy drenaz liczy sie jako pierwszy */ }
}
/* Odstep po 429: Retry-After (naglowek wystawiony przez CORS v37a), inaczej error.retryAfterSeconds, inaczej 30 s;
   1-300 s. Tylko w pamieci tej strony (bez wspolnego klucza odstepu integracji "rl-until"). */
function Bdz_odstep429(odp, cb) {
  var s;
  try { s = parseInt(odp.headers.get('Retry-After'), 10); } catch (x) { s = NaN; }
  if (!isFinite(s) && cb && cb.error && typeof cb.error.retryAfterSeconds == 'number') s = cb.error.retryAfterSeconds;
  if (!isFinite(s)) s = Bdz_429_DOMYSLNIE_S;
  return Math.min(Bdz_429_SUFIT_S, Math.max(1, Math.ceil(s))) * 1000;
}
function Bdz_wynik(tryb, n) {
  return {
    tryb: tryb, stop: null, http: null, kod: null, od: n, do: n, headSeq: null,
    stron: 0, wierszy: 0, zastosowane: 0, zaslepki: 0, nieczytelne: 0, bledy: 0, zmiana: tryb === 'legacy' ? null : false,
    dziura: null, przeskok: null, przerwaDoISO: null, startISO: new Date().toISOString(), ms: 0
  };
}
// All transports commit only a contiguous prefix. A crash before the watermark is
// written retries the idempotent merge. A saved watermark skips that merge on restart.
async function Bdz_wiersze(t,n,rows,r,w) {
  var next=n+1, known=w.dziennik ? null : Bzd_wlasneCzytaj(t);
  for (var d of rows) {
    if (!Bdz_otwarty(r)) return 'blokada';
    if (!d || !Number.isSafeInteger(d.seq) || d.seq<next) return 'ksztalt';
    if (d.seq>next) {
      var last=Bdz_dziuraCzytaj(t), attempts=last && last.od===next ? last.proby+1 : 1;
      w.dziura={od:next,do:d.seq-1,proby:attempts};
      Bdz_dziuraZapisz(t,w.dziura);
      if (w.dziennik) Bzd_slad('sync.gap',w.dziura);
      Bzd_wymusPobranie(t,w,'dziura');
      return 'dziura';
    }
    w.wierszy++;
    if (!d.payload || d.gap===true) { w.zaslepki++; Bzd_wymusPobranie(t,w,'dziura'); return 'zaslepka'; }
    var outcome=await Bdz_zBlokada(t,async function () {
      if (!Bdz_otwarty(r)) return 'blokada';
      var applied=bt(t);
      if (d.seq<=applied) return 'pokryte';
      if (d.seq!==applied+1) return 'dziura';
      var status=w.dziennik ? await Bzd_zastosuj(t,d,r,w) : await Bdz_zastosuj(t,d,r,known);
      if (!Bdz_otwarty(r)) return 'blokada';
      if (status==='zmiana' || status==='ok' || status==='wlasne') Bdz_kursorWGore(t,d.seq);
      return status;
    });
    if (outcome==='zmiana') w.zmiana=true;
    if (outcome==='zmiana' || outcome==='ok') w.zastosowane++;
    else if (outcome==='wlasne') w.wlasne=(w.wlasne||0)+1;
    else if (outcome!=='pokryte') {
      if (outcome==='nieczytelne' || outcome==='identity') {
        w.nieczytelne++;
        Bzd_wymusPobranie(t,w,outcome);
      }
      if (outcome==='blad') w.bledy++;
      return outcome;
    }
    next++;
  }
  return null;
}
async function Bdz_legacyStrona(t,n,rows,r,w) {
  var stop=await Bdz_wiersze(t,n,rows,r,w);
  if (stop) w.stop=stop;
  return stop;
}
async function Bdz_drenaz(t, e, a, r, n, w) {
  var t0 = Date.now();
  for (;;) {
    if (w.stron >= Bdz_MAX_STRON || Date.now() - t0 >= Bdz_BUDZET_MS) { w.stop = 'budzet'; return; }
    if (!Bdz_otwarty(r)) { w.stop = 'blokada'; return; } // bez zadania po zmianie sesji
    var odp;
    try {
      odp = await f(a + '/v1/slots/' + t + '/changes?since=' + n + '&limit=' + Bdz_LIMIT,
        { method: 'GET', headers: { Authorization: 'Bearer ' + e } }, ct, Btr_LIMIT_STRONY_MS);
    } catch (x) { Bdz_stopWyjatku(w, x); return; }
    w.stron += 1;
    if (!Bdz_otwarty(r)) { w.stop = 'blokada'; return; }
    if (!odp.ok) {
      var cb;
      try { cb = await Btr_json(odp); } catch (x) { cb = null; } if (!Bdz_otwarty(r)) { w.stop = 'blokada'; return; } // P-SESJA-ZAPISU: takze po tresci 401/429/503
      w.http = odp.status;
      w.kod = cb && cb.error && typeof cb.error.code == 'string' ? cb.error.code : null;
      if (odp.status === 401) w.stop = 'http-401'; // bez C() i bez onSyncError: pelna obsluga w nastepnym /status
      else if (odp.status === 429) {
        Bdz_przerwaDo[t] = Date.now() + Bdz_odstep429(odp, cb);
        w.przerwaDoISO = new Date(Bdz_przerwaDo[t]).toISOString();
        w.stop = 'http-429';
      } else if (odp.status === 503) {
        if (w.kod === 'hub_not_sqlite') delete Bdz_api[a];
        w.stop = 'http-503';
      } else w.stop = 'http-inny';
      return;
    }
    var c;
    try { c = await Btr_json(odp); }
    catch (x) {
      if (x && x.name === 'SyntaxError') { delete Bdz_api[a]; w.stop = 'ksztalt'; } else { w.stop = 'siec'; w.kod = (x && x.code) || null; }
      return;
    }
    if (!Bdz_otwarty(r)) { w.stop = 'blokada'; return; }
    if (!c || typeof c != 'object' || !Array.isArray(c.deltas) || !Number.isSafeInteger(c.nextSince)
      || !Number.isSafeInteger(c.headSeq) || typeof c.truncated != 'boolean') {
      delete Bdz_api[a]; // np. cofniety v36 ignoruje limit: nastepne pobranie wykrywa od nowa
      w.stop = 'ksztalt';
      if (c && Array.isArray(c.deltas) && c.deltas.length) Bzd_wymusPobranie(t,w,'incarnation');
      return;
    }
    w.headSeq = c.headSeq;
    if (c.cursorAhead===true || c.requiresBase===true) {
      w.stop=c.cursorAhead===true ? 'ahead' : 'base';
      if (c.cursorAhead===true ? c.headSeq>=n : !Number.isSafeInteger(c.oldestSeq) || c.oldestSeq-1<=n) {
        delete Bdz_api[a]; w.stop='ksztalt'; return;
      }
      Bzd_wymusPobranie(t,w,w.stop);
      return;
    }
    if (!Bdz_pierwszyDziennik(c,t,n) && (c.deltas.length || c.headSeq!==n)) {
      w.stop='incarnation';
      Bzd_wymusPobranie(t,w,w.stop);
      return;
    }
    var last=c.deltas.length ? c.deltas[c.deltas.length-1] : null;
    if (c.headSeq<n || c.nextSince!==(last ? last.seq : n) || c.nextSince>c.headSeq) { delete Bdz_api[a]; w.stop='ksztalt'; return; }
    var stop=await Bdz_wiersze(t,n,c.deltas,r,w);
    if (stop) { if (stop==='ksztalt') delete Bdz_api[a]; w.stop=stop; return; }
    n=bt(t);
    if (!c.truncated && n<c.headSeq) { w.stop='dziura'; Bzd_wymusPobranie(t,w,'dziura'); return; }
    if (!c.truncated) { w.stop = 'head'; return; }
    if (!c.deltas.length) { delete Bdz_api[a]; w.stop = 'ksztalt'; return; } // truncated bez postepu
  }
}
/* Start drenazu przy wlaczonym pobieraniu stronami (Bdz_wlaczone); nigdy nie odrzuca. Kursor 0: jedno zadanie legacy
   przez Yt (okno E1-5), bez health. Przerwa po 429: bez zadan i bez health. */
async function Bdz_wykonaj(t, e, a, r) {
  if (!r || typeof r.applyEncryptedDelta != 'function') return null; // jak B
  var n = bt(t), w = null, t0 = Date.now();
  try {
    if (Bdz_przerwaDo[t] && t0 < Bdz_przerwaDo[t]) {
      w = Bdz_wynik('pauza', n);
      w.stop = 'http-429';
      w.http = 429;
      w.przerwaDoISO = new Date(Bdz_przerwaDo[t]).toISOString();
    } else if (n === 0) {
      w = Bdz_wynik('legacy', 0);
      w.stop = 'since0-legacy';
      await Yt(t, e, a, r, w);
    } else {
      var api = await Bdz_wykryj(a);
      if (!Bdz_ma(api, 'changes-paged')) {
        w = Bdz_wynik('legacy', n);
        // P-SESJA-ZAPISU: health czeka do 5 s na naglowki, na tresc bez limitu; blokada albo inne konto w tym czasie = bez /changes ze starym tokenem
        if (!Bdz_otwarty(r)) w.stop = 'blokada';
        else { w.stop = 'legacy'; await Yt(t, e, a, r, w); }
      } else {
        w = Bdz_wynik('strony', n);
        if (Bze_isEventLogEnabled()) await Bzd_drenaz(t, e, a, r, n, w); // P-SYNC-DRENAZ-ZDARZEN (uspione)
        else await Bdz_drenaz(t, e, a, r, n, w); // sesja sprawdzana na poczatku petli, przed pierwszym zadaniem
      }
    }
  } catch (x) {
    w = w || Bdz_wynik('strony', n);
    Bdz_stopWyjatku(w, x);
  }
  w.do = bt(t);
  if (w.stop==='head' && Bdz_otwarty(r)) Bzd_wymusZdejmij(t);
  w.ms = Date.now() - t0;
  var dz = Bdz_dziuraCzytaj(t);
  if (dz && w.do >= dz.od) Bdz_dziuraZapisz(t, null); // dziura minieta albo przeskoczona
  Bdz_status[t] = w;
  return w;
}
/* Jeden drenaz naraz w dokumencie. Drugie pobranie tego samego slotu w trakcie dostaje te sama obietnice (bez drugiego
   /changes) i nie zleca drenazu po biezacym: wiersz dopisany po odpowiedzi ostatniej strony czeka na nastepne pobranie
   (jak dotad; E2-PR4). Pobranie innego slotu (inne konto w tym dokumencie) w trakcie — bez drenazu, wynik null, jak dotad
   przy at. at jest wspolne z B, wiec drenaz legacy i stronami wykluczaja sie takze przy przelaczeniu flagi w trakcie.
   vilda:sync-merged po zapisie statusu i zwolnieniu znacznikow (sluchacz widzi getDrainStatus z trwa:false), raz na
   drenaz i nie w nowej sesji; w trybie legacy wysyla je Yt, przed zapisem statusu, jak dotad. */
function Bdz_B(t, e, a, r) {
  if (Bdz_trwa) return Bdz_trwaSlot !== t ? Promise.resolve(null) : Bze_isEventLogEnabled() ? Bzd_poTrwajacym(t, e, a, r) : Bdz_trwa;
  if (at) return Promise.resolve(null);
  at = !0;
  var p = Bdz_wykonaj(t, e, a, r).then(null, function () { return null; }).then(function (w) {
    at = !1;
    if (Bdz_trwa === p) { Bdz_trwa = null; Bdz_trwaSlot = null; }
    if (w && w.tryb !== 'legacy' && w.zmiana === true && Bdz_otwarty(r)) Et('changes-drain');
    return w;
  });
  Bdz_trwa = p;
  Bdz_trwaSlot = t;
  return p;
}
/* Eksport syncPull. Bez opcji ta sama obietnica co Y. czekajNaDrenaz: po Y (blokada pierwszego pobrania zwolniona,
   CareSyncReplayDone wykonane) czeka na drenaz tego pobrania; kopia wyniku z polem drain (wynik legacy albo brak: null). */
function Bdz_syncPull(t) {
  if (EpochRequired()) {
    var secure = EpochOperation('pull', undefined, t?.automaticPullCurrent);
    return t && t.czekajNaDrenaz === true ? secure.then(function (value) { return Object.assign({},value,{drain:null}); }) : secure;
  }
  // Only a scheduled read supplies an extra constraint. Pass it through
  // the audited reader's existing session argument, including its lock wait.
  var check;
  if (typeof t?.automaticPullCurrent === 'function') {
    try {
      PatientClinicalRequireLegacy('sync-pull');
      check = backgroundPullSession(LegacySyncSession(), t.automaticPullCurrent);
    } catch (error) { return Promise.reject(error); }
  }
  var p = Y(t, check);
  if (!(t && t.czekajNaDrenaz === !0)) return p;
  return p.then(function (w) {
    var d = w && typeof w == 'object' ? Bdz_wyniki.get(w) : null;
    return d ? d.then(function (x) { return Object.assign({}, w, { drain: x || null }); }) : Object.assign({}, w, { drain: null });
  });
}
function Bdz_detectApi(u) {
  var url = typeof u == 'string' && u ? u.replace(/\/$/, '') : j();
  return Bdz_wykryj(url).then(Bdz_kopiaApi);
}
function Bdz_getDrainStatus(t) {
  var w = typeof t == 'string' ? Bdz_status[t] : null, trwa = !!Bdz_trwa && Bdz_trwaSlot === t;
  if (!w) return null;
  var c = JSON.parse(JSON.stringify(w));
  c.trwa = trwa;
  return c;
}
function Bdz_getChangesCursor(t) { return typeof t == 'string' && t ? bt(t) : null; }
/* P-SYNC-ODPYTYWANIE-WS (E2-PR1b): czy ten dokument pobiera stronami. Tylko odczyt, bez zadan i zapisow:
   Bdz_wlaczone() i ostatni wynik GET /v1/health w pamieci (bez TTL) z "changes-paged". Integracja zwalnia odpytywanie
   z zegara do 60 s tylko przy true; brak wyniku health (np. kursor 0), flaga "0", tryb w pracy albo jednorazowy = false. */
function Bdz_isPagedActive() {
  try { return Bdz_wlaczone() && Bdz_ma(Bdz_api[j()], 'changes-paged'); } catch (x) { return false; }
}
/* P-SYNC-ODPYTYWANIE-WS (E2-PR1b, W1 z przegladu): po rotacji tozsamosci w tym dokumencie (revokeAllDevices, $t) gniazdo
   na zywo zostaje przy poprzedniej tozsamosci i moze dalej uchodzic za zywe (pong); integracja odpytywalaby wtedy
   nowy slot co 60 s, bez ramek z nowego slotu. Tylko "Komputer prywatny" (decyzja 1; te same sygnaly trybu co
   Bdz_wlaczone: K i Bdz_jednorazowy, wyjatek = jednorazowy): "Komputer w pracy" i "Zaloguj jednorazowo" - gniazdo jak
   dotad (tam odpytywanie i tak idzie co ~20 s). Flaga "0" nie ma tu znaczenia (zachowanie gniazda zalezy tylko od
   trybu, jak Brt_prywatny). Gniazdo otwarte albo w trakcie laczenia: rozlacz i polacz od nowa (connect bierze biezaca
   tozsamosc z sejfu; gniazdo nie jest zywe do pierwszego pong nowego polaczenia). W 1,5 s od poprzedniej proby
   polaczenia connect nie laczy, a po disconnect realtime nie stawia zegara; wtedy jedna ponowna proba connect po 1,6 s
   (connect nic nie robi przy gniezdzie otwartym albo w trakcie laczenia, a sama proba sprawdza ramke, wlaczona
   synchronizacje, odblokowany sejf i siec, wiec po blokadzie albo wylaczeniu synchronizacji nic sie nie laczy).
   Gniazdo zamkniete (np. w odstepie ponownego laczenia) przy nastepnej probie samo wezmie nowa tozsamosc.
   Brak VildaRealtime (strona bez gniazda, ramka powloki: tam gniazda nie ma) albo wyjatek = bez zmian. Wolane po udanej
   rotacji i po bledzie dalszych krokow (rejestracja nowego slotu, kasowanie starego), nie po odmowie samej rotacji. */
function Bws_poRotacji() {
  try {
    if (K() || Bdz_jednorazowy()) return;
    var R = o.VildaRealtime, s = R && typeof R.status == 'function' ? R.status() : null;
    if ((s === 'open' || s === 'connecting') && typeof R.disconnect == 'function' && typeof R.connect == 'function') {
      R.disconnect();
      R.connect();
      if (R.status() === 'closed') o.setTimeout(function () { try { R.connect(); } catch (x) {} }, 1600);
    }
  } catch (x) {}
}
async function Bpw_pull(check,expectedSlot,retried,observe){check();PatientClinicalRequireLegacy("sync-pull");var CareReplay=null,CareReplayed=false;var t=I(),Bpw_kto=Bpw_konto(t);if(!retried){observe=o.VildaSyncIntegration?.beginPullDiagnostic?.(check);y(L,{operation:"pull"});}var e;try{check();e=await t.getSyncMaterial();check();if(expectedSlot!=null&&expectedSlot!==e.slotId)throw u("Zmieniono slot synchronizacji.","SYNC_IDENTITY_CHANGED")}catch(E){check();throw y(k,{operation:"pull",error:E}),E}PatientClinicalRequireLegacy("sync-pull");var a=e.slotId,r=e.authToken,n=e.syncEncKey,i=j(),c=m(a);
function finishPull(list,event) { if(observe) observe(a,event); y(list,event); }
var resetSyncMetadata = false;
function commitSyncMetadataReset() {
  if (!resetSyncMetadata) return;
  M=null; vt(a); St(a); T(a,c);
  resetSyncMetadata=false;
}
K()&&(CloudEtagSlot!==a||M==null)&&(CloudEtagSlot=a,M=Pt(a,t));try{Brv_stop(a);var head=await LegacySnapshotHead(e,check);if(c.registered){var S=await f(i+"/v1/slots/"+a+"/status",{method:"GET",headers:{Authorization:"Bearer "+r}},Mt,Mt);check();PatientClinicalRequireLegacy("sync-pull");if(S.status===401)throw C(a),u("VildaSync: b\u0142\u0105d uwierzytelnienia przy pull. Slot m\xF3g\u0142 zosta\u0107 usuni\u0119ty.","AUTH_FAILED");if(!S.ok)throw u("VildaSync: b\u0142\u0105d odczytu statusu ("+S.status+").","STATUS_FAILED",{httpStatus:S.status});var w=await Btr_json(S);check();PatientClinicalRequireLegacy("sync-pull")}else{var l=await f(i+"/v1/slots/"+a+"/status",{method:"GET",headers:{Authorization:"Bearer "+r}},Mt,Mt);check();PatientClinicalRequireLegacy("sync-pull");if(!l.ok){if(head.registered)throw LegacySnapshotInvalid();P();var d={action:"not-registered",httpStatus:l.status};return finishPull(p,{operation:"pull",result:d}),d}var s=await Btr_json(l);check();PatientClinicalRequireLegacy("sync-pull");c.registered=!0,c.localEtag=null,resetSyncMetadata=true;var w=s}if((w.etag||'none')!==head.etag || !head.registered){
  if (!retried) await LegacyPullChanged(e,head,check,w.etag);
  throw LegacySnapshotInvalid();
}
var journalReason=Bzd_wymus[Bdz_scope(a)],journalDeferred=journalReason&&LegacyJournalCheckedHead(a,head,c),Bzd_w=journalDeferred?null:journalReason,h=Bzd_w||resetSyncMetadata?null:K()?M:c.localEtag;CareReplay=h&&h===w.etag?await CareSyncReplay(t,a,w.etag,check):null;check();PatientClinicalRequireLegacy("sync-pull");if(head.applied&&h&&h===w.etag&&!CareReplay){var D=!(journalDeferred&&LegacyJournalEmptySession(t,head))&&await Vt();check();PatientClinicalRequireLegacy("sync-pull");if(D)c.localEtag=null,resetSyncMetadata=true;else{P();var _={action:"up-to-date",etag:w.etag};return Bpw_dren(a,r,i,t,Bpw_kto,_,check),finishPull(p,{operation:"pull",result:_}),_}}var g={Authorization:"Bearer "+r},v=CareReplay||Bzd_w||resetSyncMetadata?null:K()?M:c.localEtag;head.applied&&v&&(g["If-None-Match"]='"'+v+'"');var A=await f(i+"/v1/slots/"+a+"/blob",{method:"GET",headers:g},Bgz_czas({byteLength:w&&typeof w.size=="number"?w.size:0}));check();PatientClinicalRequireLegacy("sync-pull");if(A.status===304){if(!head.applied||head.etag!==v)throw LegacySnapshotInvalid();await LegacySnapshotCurrent(e,head,check,null,true);commitSyncMetadataReset();P();var F={action:"up-to-date",etag:v};return Bpw_dren(a,r,i,t,Bpw_kto,F,check),finishPull(p,{operation:"pull",result:F}),F}if(A.status===401)throw u("VildaSync: b\u0142\u0105d uwierzytelnienia przy pobieraniu bloba.","AUTH_FAILED");if(A.status===404){if(head.digest)throw LegacySnapshotInvalid();await LegacySnapshotCurrent(e,head,check,null,true);commitSyncMetadataReset();P();Bzd_wymusZdejmij(a);var H={action:"no-remote-blob"};return Bpw_dren(a,r,i,t,Bpw_kto,H,check),finishPull(p,{operation:"pull",result:H}),H}if(!A.ok)throw u("VildaSync: b\u0142\u0105d pobierania danych ("+A.status+").","DOWNLOAD_FAILED",{httpStatus:A.status});var x=await Bnd_czytaj(A,w&&typeof w.size=="number"?w.size:0),W;check();PatientClinicalRequireLegacy("sync-pull");await LegacyValidateRead(e,head,x,A.headers,check,!retried);Bnd_zglos({phase:"decrypt"});try{W=await ut(x,n)}catch{throw u("VildaSync: b\u0142\u0105d odszyfrowania danych. Mo\u017Cliwa zmiana masterKey lub uszkodzenie danych.","DECRYPT_FAILED")}check();W=await Bgz_rozpakuj(W);check();var U;try{U=JSON.parse(new TextDecoder().decode(W))}catch{throw u("VildaSync: uszkodzone dane sync (nieprawid\u0142owy format JSON).","PARSE_FAILED")}check();PatientClinicalRequireLegacy("sync-pull");PatientClinicalRequireLegacy("apply-sync-payload");LegacyCheckPayload(U,head,a);var et=await LegacySnapshotCurrent(e,head,check,async function(){var verifiedMerge=await LegacyMergeVerified(t,U,head,check,{onProgress:function(E){try{typeof o.document<"u"&&o.document.dispatchEvent&&o.document.dispatchEvent(new CustomEvent("vilda:vault-merge-progress",{detail:E,bubbles:!1}))}catch{}}});check();PatientClinicalRequireLegacy("apply-sync-payload");await LegacyConfirmApplied(e,head,check);LegacySnapshotHydrated.get(t).emptyPatients=Array.isArray(U.patients)&&U.patients.length===0;return verifiedMerge;},true);commitSyncMetadataReset();var V=head.etag;CareReplayed=true;if(Bzd_w)c.journalRecovery=LegacyJournalChecked(a,head);c.localEtag=V,c.rawSize=W.byteLength,c.rawEtag=V,c.lastSyncAt=new Date().toISOString(),M=V,ft(a,V,t),T(a,c),P(),Bzd_wymusZdejmij(a);var J={action:"merged",etag:V,mergeResult:et,staleDevice:et&&et.staleDevice||null};return Nv(J.staleDevice),Qcs(et&&et.clockSkew||null),Bpw_dren(a,r,i,t,Bpw_kto,J,check),finishPull(p,{operation:"pull",result:J}),J}catch(E){/* P-SESJA-ZAPISU (przeglad 4, ADW4-3): blad pobrania po zalogowaniu innego konta albo blokadzie (np. /status 500, siec, limit czasu) — SESSION_CHANGED: nalezy do poprzedniej sesji. */if(E===LegacyPullAdvanced && !retried && LegacySyncCurrent(check)){
  CareSyncReplayDone(CareReplay,false); CareReplay=null;
  return Bpw_pull(check,e.slotId,true,observe);
}var Bpw_e=LegacySyncCurrent(check,E)?(E===LegacyPullAdvanced?LegacySnapshotInvalid():E):Bpw_przerwane();throw finishPull(k,{operation:"pull",error:Bpw_e}),Bpw_e}finally{CareSyncReplayDone(CareReplay,CareReplayed)}}async function Ht(){if(EpochRequired())return EpochOperation('full');PatientClinicalRequireLegacy("sync-full");var check=LegacySyncSession();y(L,{operation:"full"});try{var t=await Y(null,check);check();var e=await ht(null,check),a={pull:t,push:e};check();PatientClinicalRequireLegacy("sync-full");return y(p,{operation:"full",result:a}),a}catch(r){throw y(k,{operation:"full",error:r}),r}}async function xt(){return WorkspaceSyncReadStatus(async function () {PatientClinicalRequireLegacy("sync-status");var t=I();if(EpochRequired()){var ctx=await t.getEpochSyncContext();if(!ctx)throw EpochRepair();var saved=await ctx.readCheckpoint();ctx.assertCurrent();return {registered:true,localEtag:saved.applied&&saved.applied.digest||null,lastSyncAt:null,epoch:ctx.epoch};}var e=await t.getSyncMaterial();PatientClinicalRequireLegacy("sync-status");return m(e.slotId)});}async function Wt(){PatientClinicalRequireLegacy("sync-state-clear");var t=I(),e=await t.getSyncMaterial();PatientClinicalRequireLegacy("sync-state-clear");C(e.slotId)}async function Jt(){PatientClinicalRequireLegacy("delete-sync-slot");
  if(EpochRequired())return o.VildaEpochSync.erase(I(),LegacySyncSession(false));
  var ticket=TLibOperationContext(),vault=I(),material=await vault.getSyncMaterial();
  PatientClinicalRequireLegacy("delete-sync-slot");TLibFence(ticket.ctx,ticket.token);
  var assertCurrent=await TLibGuardLegacyDelete(material.slotId,material.authToken,ticket);
  PatientClinicalRequireLegacy("delete-sync-slot");assertCurrent();
  var state=m(material.slotId);
  if(!state.registered)return{action:"not-registered"};
  var response=await f(j()+"/v1/slots/"+material.slotId,{method:"DELETE",headers:{Authorization:"Bearer "+material.authToken}});
  PatientClinicalRequireLegacy("delete-sync-slot");assertCurrent();
  if(response.status===204||response.status===401)return C(material.slotId),{action:"deleted"};
  throw u("VildaSync: błąd usuwania slotu ("+response.status+").","DELETE_FAILED",{httpStatus:response.status});
}/* P-NOWE-URZADZENIE (decyzja wlasciciela 2026-10-12, etap 1): sonda bez rozstrzygniecia oddaje inconclusive:true - sejf zablokowany, brak tozsamosci synchronizacji, blad sieci, timeout, zadanie przerwane (np. przeladowanie karty w trakcie sondy) albo odpowiedz /status inna niz 200 i 404. Pewne "nie" zostaje bez tego pola: urzadzenie zna slot (albo slot obrocono w innej karcie) lub serwer nie ma slotu (404). Integracja odhacza sonde w karcie (vilda-probe-done-v1) tylko po pewnym "nie". Dotad kazdy blad dawal to samo "nie", a przeladowanie w trakcie sondy gubilo pytanie o pobranie danych. */async function Xt(){PatientClinicalRequireLegacy("probe-new-device");var Pn0={isNewDevice:!1,lastModified:null,inconclusive:!0},t;try{t=I()}catch{return Pn0}if(typeof t.getEpochSyncContext==='function'){var ctx=await t.getEpochSyncContext({forTransport:true});if(ctx){var saved=await ctx.readCheckpoint();ctx.assertCurrent();return {isNewDevice:!saved.applied,lastModified:null};}if(EpochRequired())throw EpochRepair();}var e;try{e=await t.getSyncMaterial()}catch{return Pn0}PatientClinicalRequireLegacy("probe-new-device");var a=e.slotId,r=m(a);if(r.registered||Brv_jest(a))return{isNewDevice:!1,lastModified:null};try{var n=await f(j()+"/v1/slots/"+a+"/status",{method:"GET",headers:{Authorization:"Bearer "+e.authToken}});if(n.status===404)return{isNewDevice:!1,lastModified:null};if(!n.ok)return Pn0;var i=await Btr_json(n);PatientClinicalRequireLegacy("probe-new-device");return{isNewDevice:!0,lastModified:i.lastModified||i.updatedAt||null}}catch(error){if(error&&error.patientClinicalUnavailable)throw error;return Pn0}}async function pt(t,e,a,r){PatientClinicalRequireLegacy("upload-to-slot");Brv_stop(t);var n=j(),i=await f(n+"/v1/slots/"+t+"/register",{method:"POST",headers:{"Content-Type":"application/octet-stream","X-Auth-Token-Hash":a},body:r},Bgz_czas(r));if(i.status===201){var c=await Btr_json(i).catch(Btr_emptyOnInvalidJson);PatientClinicalRequireLegacy("upload-to-slot");return{action:"registered",etag:c.etag||null}}if(i.status===409){var l=await f(n+"/v1/slots/"+t+"/blob",{method:"PUT",headers:{"Content-Type":"application/octet-stream",Authorization:"Bearer "+e},body:r},Bgz_czas(r));if(l.status===200){var d=await Btr_json(l).catch(Btr_emptyOnInvalidJson);PatientClinicalRequireLegacy("upload-to-slot");return{action:"uploaded",etag:d.etag||null}}throw u("VildaSync.uploadToSlot: b\u0142\u0105d uploadu na istniej\u0105cy slot ("+l.status+").","UPLOAD_FAILED",{httpStatus:l.status})}throw u("VildaSync.uploadToSlot: b\u0142\u0105d rejestracji slotu ("+i.status+").","REGISTER_FAILED",{httpStatus:i.status})}async function _t(t,e){PatientClinicalRequireLegacy("delete-slot-with-material");
  var assertCurrent=await TLibGuardLegacyDelete(t,e);
  PatientClinicalRequireLegacy("delete-slot-with-material");assertCurrent();
  var a=await f(j()+"/v1/slots/"+t,{method:"DELETE",headers:{Authorization:"Bearer "+e}});
  PatientClinicalRequireLegacy("delete-slot-with-material");assertCurrent();
  if(a.status===204)return{action:"deleted"};
  if(a.status===401||a.status===404)return{action:"absent"};
  throw u("VildaSync.deleteSlotWithMaterial: błąd kasacji slotu ("+a.status+").","DELETE_FAILED",{httpStatus:a.status});
}async function $t(t){PatientClinicalRequireLegacy("revoke-all-devices");if(EpochRequired()||o.VildaVault&&typeof o.VildaVault.prepareSyncEpoch==='function')throw u('Aby wylogować urządzenia, otwórz Ustawienia i potwierdź nowy kod odzyskiwania.','SYNC_EPOCH_CONFIRMATION_REQUIRED');var Bws_obrot=!1;var e=I();if(typeof e.rotateSyncIdentity!="function")throw u("VildaSync.revokeAllDevices: vault nie wspiera rotacji to\u017Csamo\u015Bci.","NOT_SUPPORTED");y(L,{operation:"revoke"});try{var a=await e.getSyncMaterial();PatientClinicalRequireLegacy("revoke-all-devices");var r=a.slotId,n=a.authToken;/* P-SYNC-ROTACJA-KART: karta z poprzednia tozsamoscia nie obraca jej drugi raz (odswiezenie strony wczytuje biezaca). Znacznik zaraz po rotacji, przed rejestracja nowego slotu i kasowaniem starego, wiec obowiazuje takze, gdy ktorys z tych krokow sie nie uda. */Brv_stop(r);await Bns_przedRotacja();Brv_stop(r);var i=await e.rotateSyncIdentity(t);Bws_obrot=!0;Bns_poRotacji();PatientClinicalRequireLegacy("revoke-all-devices");var c=await e.getSyncMaterial();PatientClinicalRequireLegacy("revoke-all-devices");var l=c.slotId;l!==r&&Brv_oznacz(r);var d=await e.exportSyncPayload(),s=new TextEncoder().encode(JSON.stringify(d)),w=await G(await Bgz_pakuj(s),c.syncEncKey),S=await pt(l,c.authToken,c.authTokenHash,w);PatientClinicalRequireLegacy("revoke-all-devices");var h=m(l)||{};h.registered=!0,h.localEtag=S.etag||null,h.lastSyncAt=new Date().toISOString(),T(l,h);var D=!1;try{var _=await _t(r,n);D=_.action==="deleted"||_.action==="absent"}catch{D=!1}PatientClinicalRequireLegacy("revoke-all-devices");C(r);var g={recoveryKey:i.recoveryKey,oldSlotId:r,newSlotId:l,oldSlotRevoked:D};Bws_poRotacji();return y(p,{operation:"revoke",result:g}),g}catch(v){Bws_obrot&&Bws_poRotacji();throw y(k,{operation:"revoke",error:v}),v}}async function qt(){
  PatientClinicalRequireLegacy('restore-prev-blob');
  var vault=I(), checkSession=LegacySyncSession();
  y(L,{operation:'restore-prev'});
  try {
    var material=await vault.getSyncMaterial();
    var check=()=>{checkSession(); Brv_stop(material.slotId);};
    check();
    var head=await LegacySnapshotHead(material,check), archive=head.archive;
    var missing=()=>u('Nie udało się potwierdzić poprzedniej kopii. Bieżące dane są bezpieczne. Możesz użyć własnego pliku kopii.','NO_ARCHIVE');
    if (!archive || !Number.isSafeInteger(archive.revision) || archive.revision!==head.revision-1 ||
        !/^[0-9a-f]{64}$/.test(archive.digest) || !/^[0-9a-f]{32}$/.test(archive.etag)) throw missing();
    var query=new URLSearchParams({etag:archive.etag,digest:archive.digest});
    var response=await f(j()+'/v4/slots/'+material.slotId+'/snapshot-archive?'+query,{method:'GET',cache:'no-store',
      headers:{Authorization:'Bearer '+material.authToken}},Bgz_czas({byteLength:o.VildaNetworkBody.limits.blob})); check();
    if (!response.ok) throw missing();
    var bytes=await Bnd_czytaj(response,0), historical;
    try {
      await LegacyValidateRead(material,archive,bytes,response.headers,check);
      var plain=await Bgz_rozpakuj(await ut(bytes,material.syncEncKey));
      historical=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(plain));
      if(!Array.isArray(historical?.patients)) throw missing();
      LegacyCheckPayload(historical,archive,material.slotId);
    } catch { check(); throw missing(); }
    await LegacySnapshotCurrent(material,head,check);
    // Hydrate the verified current account before importing the chosen archive:
    // current tombstones participate in the ordinary merge.
    var pull=await Y(null,check,material.slotId); check();
    var merged=await LegacySnapshotCurrent(material,head,check,async function(){
      check();
      return LegacyMergeVerified(vault,historical,{...archive,epoch:0,slotId:material.slotId},check);
    });
    check(); Qcs(merged && merged.clockSkew || null);
    var restored=await ht(null,check), result={restored,pull}; check();
    y(p,{operation:'restore-prev',result}); return result;
  } catch (error) { y(k,{operation:'restore-prev',error}); throw error; }
}function Zt(t){typeof t=="function"&&L.push(t)}function Qt(t){typeof t=="function"&&p.push(t)}function Rt(t){typeof t=="function"&&k.push(t)}/* Care-template relay: explicit opt-in, one coalesced phase beside the existing
 * public sync cycle. Patient transport and its exact returned promise stay intact.
 * Pending operations and their once-encrypted wire identity belong to the library DB. */
var TLibActive = null , TLibFlight = null , TLibGeneration = 0 , TLibObserved = new WeakSet ( ) , TLibStatus = {
  state : "inactive"
}
;
function TLibCurrent ( ctx ) {
  return ! ! ( ctx && ctx === TLibActive && o . VildaVault === ctx . vault && ctx . vault . isUnlocked ( ) && Bpw_konto ( ctx . vault ) === ctx . userId )
}
function TLibAuthorityCurrent(ctx) {
  return !!(ctx && ctx.authorityOnly === true && o.VildaVault === ctx.vault &&
    ctx.vault.isUnlocked() && Bpw_konto(ctx.vault) === ctx.userId);
}
function TLibError ( code , status ) {
  return u ( "Nie udało się zsynchronizować biblioteki szablonów." , code , status ? {
    httpStatus : status
  }
  : null )
}
function TLibPublish ( ctx , value ) {
  if ( ! TLibCurrent ( ctx ) ) return ;
  TLibStatus = Object . assign ( {
    state : "idle"
  }
  , value ) ;
  try {
    var E = o . CustomEvent || ( typeof CustomEvent === "function" ? CustomEvent : null ) ;
    E && o . document && o . document . dispatchEvent && o . document . dispatchEvent ( new E ( "vilda:template-library-sync-status" , {
      detail : TLibGetStatus ( ) , bubbles : false
    }
    ) )
  }
  catch {
  }
}
function TLibGetStatus ( ) {
  if ( ! TLibCurrent ( TLibActive ) ) return {
    state : "inactive"
  }
  ;
  var result = Object . assign ( {
  }
  , TLibStatus ) ;
  result . error && ( result . error = Object . assign ( {
  }
  , result . error ) ) ;
  return result
}
function TLibEnabled ( ) {
  try {
    var integration = o . VildaSyncIntegration ;
    return integration && typeof integration . isSyncEnabled === "function" ? integration . isSyncEnabled ( ) : ! ! ( o . localStorage && o . localStorage . getItem ( "vilda-sync-enabled-v1" ) === "true" )
  }
  catch {
    return false
  }
}
/* Readable template-library scheduling: client/template-device-sync/runtime-sync.fragment.txt */
var TLibAutomaticDelay = 15000;
function TLibCancelScheduled(ctx) {
  if (ctx && ctx.scheduledTimer != null) clearTimeout(ctx.scheduledTimer);
  if (ctx) { ctx.scheduledTimer = null; ctx.scheduledAt = null; ctx.scheduledUrgent = false; }
}
function TLibSchedule(ctx, at, urgent) {
  if (!TLibCurrent(ctx) || !TLibEnabled()) return;
  var due = Math.max(at, ctx.retryAt || 0), wasUrgent = ctx.scheduledUrgent === true;
  if (ctx.scheduledTimer != null && ctx.scheduledAt <= due) {
    ctx.scheduledUrgent = wasUrgent || urgent;
    return;
  }
  TLibCancelScheduled(ctx);
  ctx.scheduledAt = due;
  ctx.scheduledUrgent = wasUrgent || urgent;
  ctx.scheduledTimer = setTimeout(function () {
    var immediate = ctx.scheduledUrgent;
    TLibCancelScheduled(ctx);
    if (!TLibCurrent(ctx) || !TLibEnabled()) return;
    if (o.navigator && o.navigator.onLine === false) {
      if (ctx.pending) TLibSchedule(ctx, Date.now() + TLibAutomaticDelay, immediate);
      return;
    }
    TLibStart(!immediate).catch(function () {});
  }, Math.min(2147483647, Math.max(0, due - Date.now())));
}
function TLibRetryDelay(response) {
  var value = response.headers && response.headers.get("Retry-After");
  if (value && /^\d+$/.test(value.trim())) {
    var seconds = Number(value);
    var milliseconds = seconds * 1000;
    if (Number.isSafeInteger(milliseconds) && Number.isSafeInteger(Date.now() + milliseconds)) return Math.max(1000, milliseconds);
  }
  if (value) {
    var until = Date.parse(value);
    if (Number.isFinite(until) && until > Date.now()) return until - Date.now();
  }
  return st;
}
function TLibDeactivate() {
  var ctx = TLibActive;
  TLibCancelScheduled(ctx);
  TLibActive = null;
  TLibStatus = { state: "inactive" };
  if (ctx && ctx.unsubscribe) try { ctx.unsubscribe(); } catch {}
}
function TLibWake() {
  var ctx = TLibActive;
  if (!TLibCurrent(ctx) || !TLibEnabled()) return;
  ctx.localWakeVersion = (ctx.localWakeVersion || 0) + 1;
  TLibStart().catch(function () {});
}
function TLibActivate ( ) {
  var vault = I ( ) , uid = Bpw_konto ( vault ) ;
  if ( ! uid || typeof vault . captureCareTemplateSession !== "function" ) throw TLibError ( "CARE_TEMPLATE_API_UNAVAILABLE" ) ;
  if ( TLibCurrent ( TLibActive ) ) return TLibGetStatus ( ) ;
  TLibDeactivate ( ) ;
  var ctx = {
    vault : vault , userId : uid , generation : ++ TLibGeneration , unsubscribe : null , pending : null
  }
  ;
  TLibActive = ctx ;
  TLibStatus = {
    state : "idle"
  }
  ;
  if ( ! TLibObserved . has ( vault ) && typeof vault . onLock === "function" ) {
    TLibObserved . add ( vault ) ;
    vault . onLock ( function ( ) {
      TLibActive && TLibActive . vault === vault && TLibDeactivate ( )
    }
    )
  }
  if ( typeof vault . onCarePlanTemplateChanged === "function" ) ctx . unsubscribe = vault . onCarePlanTemplateChanged ( function ( event ) {
    if ( event && event . source === "local" && TLibCurrent ( ctx ) ) {
      ctx . pending = true ;
      TLibWake ( )
    }
  }
  ) ;
  return TLibGetStatus ( )
}
function TLibFence ( ctx , token ) {
  if (ctx && ctx.operationOnly === true) {
    if (o.VildaVault !== ctx.vault) throw TLibError("SESSION_CHANGED");
    ctx.vault.assertSyncOperationSession(token);
    return;
  }
  if ( ! ( ctx && ctx.authorityOnly === true ? TLibAuthorityCurrent(ctx) : TLibCurrent(ctx) ) ) throw TLibError ( "SESSION_CHANGED" ) ;
  TLibMaterial(token);
  ctx . vault . assertCareTemplateSession ( token ) ;
  Brv_stop ( token . slotId )
}
function TLibMaterial(material) {
  if (!material || !/^[a-f0-9]{64}$/.test(material.slotId || "") ||
      typeof material.authToken !== "string" || !material.authToken) throw TLibError("CARE_TEMPLATE_IDENTITY_INVALID");
}
function TLibInteger ( value , min ) {
  return Number . isSafeInteger ( value ) && value >= min
}
function TLibReceipt ( value , token ) {
  if ( ! value || value . ok !== true || value . namespace !== "care-template-library" || value . protocol !== 1 || value . slotId !== token . slotId || typeof value . initialized !== "boolean" || ! TLibInteger ( value . epoch , value . initialized ? 1 : 0 ) || ! TLibInteger ( value . headSeq , 0 ) || ! TLibInteger ( value . floorSeq , 0 ) || value . floorSeq > value . headSeq || ( ! value . initialized && ( value . epoch !== 0 || value . headSeq !== 0 || value . floorSeq !== 0 ) ) ) throw TLibError ( "CARE_TEMPLATE_PROTOCOL_UNSUPPORTED" ) ;
  return value
}
async function TLibHash ( text ) {
  var bytes = new Uint8Array ( await o . crypto . subtle . digest ( "SHA-256" , new TextEncoder ( ) . encode ( text ) ) ) ;
  return Array . prototype . map . call ( bytes , function ( b ) {
    return b . toString ( 16 ) . padStart ( 2 , "0" )
  }
  ) . join ( "" )
}
/* One request deadline includes headers and body. This is not a scheduler:
 * it uses the existing HTTP budget and never changes the patient request helper. */
async function TLibHTTP(ctx, token, url, options) {
  TLibFence(ctx, token);
  var controller=new AbortController(), timer=null, expired=false, reader=null;
  var maxBytes=1048576+65536;
  function current() {
    TLibFence(ctx, token);
    if (expired) throw TLibError("CARE_TEMPLATE_TIMEOUT");
  }
  var deadline=new Promise(function(resolve,reject) {
    timer=setTimeout(function() {
      expired=true;
      controller.abort();
      var error=TLibError("CARE_TEMPLATE_TIMEOUT");
      try { TLibFence(ctx,token); } catch(changed) { error=changed; }
      reject(error);
    },Mt);
  });
  var work=Promise.resolve().then(async function() {
    var response=await fetch(url,Object.assign({cache:"no-store",credentials:"omit"},options,{signal:controller.signal}));
    current();
    var declared=Number(response.headers&&response.headers.get("Content-Length"));
    if (Number.isFinite(declared)&&declared>maxBytes) throw TLibError("CARE_TEMPLATE_RESPONSE_TOO_LARGE");
    var bytes;
    if (response.body&&typeof response.body.getReader==="function") {
      reader=response.body.getReader();
      var parts=[],size=0;
      for (;;) {
        var part=await reader.read();
        current();
        if (part.done) break;
        size+=part.value.byteLength;
        if (size>maxBytes) throw TLibError("CARE_TEMPLATE_RESPONSE_TOO_LARGE");
        parts.push(part.value);
      }
      bytes=new Uint8Array(size);
      for (var index=0,offset=0;index<parts.length;index++) { bytes.set(parts[index],offset); offset+=parts[index].length; }
    } else {
      throw TLibError("CARE_TEMPLATE_PROTOCOL_UNSUPPORTED",response.status);
    }
    current();
    var value;
    try { value=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes)); }
    catch { throw TLibError("CARE_TEMPLATE_PROTOCOL_UNSUPPORTED",response.status); }
    current();
    return {response:response,value:value};
  });
  try { return await Promise.race([work,deadline]); }
  finally {
    clearTimeout(timer);
    controller.abort();
    if (reader) {
      try { Promise.resolve(reader.cancel()).catch(function(){}); } catch {}
      try { reader.releaseLock(); } catch {}
    }
  }
}
async function TLibRequest(ctx, token, path, body, target) {
  TLibFence(ctx, token);
  var material = target || token;
  TLibMaterial(material);
  var options = { method: body === undefined ? "GET" : "POST", headers: { Authorization: "Bearer " + material.authToken } };
  if (body !== undefined) {
    options.headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(body);
  }
  var packet = await TLibHTTP(ctx, token, j() + "/v1/slots/" + material.slotId + "/template-library/" + path, options);
  TLibFence(ctx, token);
  var response = packet.response, value = packet.value;
  if (!response.ok) {
    if (response.status === 429) ctx.retryAt = Date.now() + TLibRetryDelay(response);
    var typed = value && value.namespace === "care-template-library" && value.protocol === 1 && value.slotId === material.slotId;
    var code = typed && value.error && typeof value.error.code === "string" ? value.error.code : "unsupported";
    var error = TLibError(code === "epoch_mismatch" ? "CARE_TEMPLATE_EPOCH_CHANGED" : code === "identity_required" ? "CARE_TEMPLATE_IDENTITY_REQUIRED" : code === "unsupported" ? "CARE_TEMPLATE_PROTOCOL_UNSUPPORTED" : "CARE_TEMPLATE_REMOTE_" + code.toUpperCase().replace(/[^A-Z0-9_]/g, "").slice(0, 48), response.status);
    if (typed && code === "identity_required" && response.status === 409 && value.initialized === false && value.epoch === 0) error.identityRequired = true;
    throw error;
  }
  return TLibReceipt(value, material);
}
async function TLibIdentity(ctx, token) {
  TLibFence(ctx, token);
  var hash = await TLibHash(token.authToken);
  TLibFence(ctx, token);
  var packet = await TLibHTTP(ctx, token, j() + "/v1/slots/" + token.slotId + "/register-identity", {
    method: "POST", headers: { "X-Auth-Token-Hash": hash }
  });
  TLibFence(ctx, token);
  var response = packet.response, receipt = packet.value;
  if (response.status === 429) ctx.retryAt = Date.now() + TLibRetryDelay(response);
  if (response.status !== 200 && response.status !== 201) throw TLibError("CARE_TEMPLATE_IDENTITY_REGISTER_FAILED", response.status);
  if (!receipt || receipt.ok !== true || receipt.slotId !== token.slotId) throw TLibError("CARE_TEMPLATE_PROTOCOL_UNSUPPORTED", response.status);
}
function TLibWire ( event ) {
  return event && typeof event . eid === "string" && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/ . test ( event . eid ) && event . body && typeof event . body . iv === "string" && typeof event . body . data === "string"
}
async function TLibPull(ctx, token, remote, local) {
  var cursor = local.cursor, observedHead = remote.headSeq;
  if (!TLibInteger(cursor, remote.floorSeq) || cursor > observedHead) throw TLibError("CARE_TEMPLATE_INVALID_PAGE");
  TLibFence(ctx, token);
  // TLibRun has already validated the receipt, epoch and any bootstrap binding.
  // A caught-up state needs no empty changes request and no empty local commit.
  if (cursor === observedHead) return cursor;
  for (var pages = 0; pages <= 16384; pages++) {
    var page = await TLibRequest(ctx, token, "changes?epoch=" + remote.epoch + "&since=" + cursor + "&limit=64");
    if (page.epoch !== remote.epoch) throw TLibError("CARE_TEMPLATE_EPOCH_CHANGED");
    if (page.floorSeq !== remote.floorSeq || page.headSeq < observedHead) throw TLibError("CARE_TEMPLATE_INVALID_PAGE");
    observedHead = page.headSeq;
    if (!Array.isArray(page.events) || page.events.length > 200 || typeof page.hasMore !== "boolean" || !TLibInteger(page.cursor, 0) || page.cursor < cursor || page.cursor > page.headSeq) throw TLibError("CARE_TEMPLATE_INVALID_PAGE");
    var previous = Math.max(cursor, page.floorSeq), ids = Object.create(null);
    for (var index = 0; index < page.events.length; index++) {
      var event = page.events[index];
      if (!TLibWire(event) || !TLibInteger(event.seq, 1) || event.seq !== previous + 1 || ids[event.eid] || !/^[a-f0-9]{64}$/.test(event.digest || "")) throw TLibError("CARE_TEMPLATE_INVALID_PAGE");
      ids[event.eid] = true;
      previous = event.seq;
    }
    if (page.cursor !== previous || (!page.events.length && page.headSeq > previous) || page.hasMore !== (page.cursor < page.headSeq)) throw TLibError("CARE_TEMPLATE_INVALID_PAGE");
    TLibFence(ctx, token);
    await ctx.vault.applyCareTemplateEvents(token, { epoch: remote.epoch, expectedCursor: cursor, cursor: page.cursor, events: page.events });
    TLibFence(ctx, token);
    cursor = page.cursor;
    if (!page.hasMore) return cursor;
  }
  throw TLibError("CARE_TEMPLATE_PAGE_LIMIT");
}
async function TLibPush ( ctx , token , remote ) {
  var limits = remote . limits ;
  if ( ! limits || ! TLibInteger ( limits . maxBodyBytes , 1024 ) || ! TLibInteger ( limits . maxBatchEvents , 1 ) ) throw TLibError ( "CARE_TEMPLATE_PROTOCOL_UNSUPPORTED" ) ;
  var maxBytes = Math . min ( 1048576 , limits . maxBodyBytes ) , limit = Math . min ( 64 , 200 , limits . maxBatchEvents ) ;
  for ( var batches = 0 ;
  batches <= 16384 ;
  batches ++ ) {
    TLibFence ( ctx , token ) ;
    var pending = await ctx . vault . prepareCareTemplatePending ( token , {
      epoch : remote . epoch , maxWireBytes : maxBytes - 512 , limit : limit
    }
    ) ;
    TLibFence ( ctx , token ) ;
    if ( ! pending || pending . epoch !== remote . epoch || ! Array . isArray ( pending . events ) || pending . events . length > limit || ! pending . events . every ( TLibWire ) ) throw TLibError ( "CARE_TEMPLATE_INVALID_PENDING" ) ;
    if ( ! pending . events . length ) return ;
    var sent = pending . events , body = {
      namespace : "care-template-library" , protocol : 1 , epoch : remote . epoch , events : sent
    }
    ;
    if ( new TextEncoder ( ) . encode ( JSON . stringify ( body ) ) . byteLength > maxBytes ) throw TLibError ( "CARE_TEMPLATE_PAYLOAD_TOO_LARGE" ) ;
    var receipt = await TLibRequest ( ctx , token , "events" , body ) ;
    if ( receipt . epoch !== remote . epoch ) throw TLibError ( "CARE_TEMPLATE_EPOCH_CHANGED" ) ;
    if ( receipt . stored !== true || ! Array . isArray ( receipt . accepted ) || receipt . accepted . length !== sent . length ) throw TLibError ( "CARE_TEMPLATE_INVALID_ACK" ) ;
    var accepted = Object . create ( null ) ;
    for ( var i = 0 ;
    i < receipt . accepted . length ;
    i ++ ) {
      var ack = receipt . accepted [ i ] ;
      if ( ! ack || typeof ack . eid !== "string" || accepted [ ack . eid ] || ! TLibInteger ( ack . seq , 1 ) || ack . seq > receipt . headSeq || typeof ack . dup !== "boolean" || ! /^[a-f0-9]{64}$/ . test ( ack . digest || "" ) ) throw TLibError ( "CARE_TEMPLATE_INVALID_ACK" ) ;
      accepted [ ack . eid ] = ack
    }
    for ( var k = 0 ;
    k < sent . length ;
    k ++ ) {
      var item = sent [ k ] , match = accepted [ item . eid ] , digest = await TLibHash ( JSON . stringify ( {
        iv : item . body . iv , data : item . body . data
      }
      ) ) ;
      TLibFence ( ctx , token ) ;
      if ( ! match || match . digest !== digest ) throw TLibError ( "CARE_TEMPLATE_INVALID_ACK" )
    }
    await ctx . vault . ackCareTemplateEvents ( token , {
      epoch : remote . epoch , sent : sent , accepted : receipt . accepted
    }
    ) ;
    TLibFence ( ctx , token )
  }
  throw TLibError ( "CARE_TEMPLATE_BATCH_LIMIT" )
}
async function TLibRun ( ctx ) {
  var token = await ctx . vault . captureCareTemplateSession ( ) ;
  TLibFence ( ctx , token ) ;
  var local = await ctx . vault . getCareTemplateSyncState ( token ) ;
  TLibFence ( ctx , token ) ;
  ctx . pending = !! local . dirty ;
  TLibPublish ( ctx , {
    state : "syncing" , epoch : local . epoch , cursor : local . cursor , pending : ! ! local . dirty
  }
  ) ;
  var remote ;
  try {
    remote = await TLibRequest ( ctx , token , "state" )
  }
  catch ( error ) {
    if ( ! error . identityRequired || ! local . initializeIntent || local . epoch !== null ) throw error ;
    await TLibIdentity ( ctx , token ) ;
    remote = await TLibRequest ( ctx , token , "state" )
  }
  if ( ! remote . initialized ) {
    if ( local . epoch !== null ) throw TLibError ( "CARE_TEMPLATE_EPOCH_CHANGED" ) ;
    if ( ! local . initializeIntent ) {
      var empty = {
        state : "ready" , epoch : null , cursor : 0 , pending : false
      }
      ;
      TLibPublish ( ctx , empty ) ;
      return empty
    }
    remote = await TLibRequest ( ctx , token , "initialize" , {
      namespace : "care-template-library" , protocol : 1
    }
    ) ;
    if ( ! remote . initialized ) throw TLibError ( "CARE_TEMPLATE_PROTOCOL_UNSUPPORTED" )
  }
  if ( local . epoch !== null && local . epoch !== remote . epoch ) throw TLibError ( "CARE_TEMPLATE_EPOCH_CHANGED" ) ;
  if ( local . epoch === null || local . needsBootstrap === true ) {
    await ctx . vault . bindCareTemplateEpoch ( token , {
      epoch : remote . epoch , floorSeq : remote . floorSeq , slotId : token . slotId
    }
    ) ;
    TLibFence ( ctx , token ) ;
    local = await ctx . vault . getCareTemplateSyncState ( token ) ;
    TLibFence ( ctx , token )
  }
  await TLibPull ( ctx , token , remote , local ) ;
  await TLibPush ( ctx , token , remote ) ;
  TLibFence ( ctx , token ) ;
  var final = await ctx . vault . getCareTemplateSyncState ( token ) ;
  TLibFence ( ctx , token ) ;
  ctx . pending = !! final . dirty ;
  var result = {
    state : final . dirty ? "pending" : "ready" , epoch : final . epoch , cursor : final . cursor , pending : ! ! final . dirty
  }
  ;
  TLibPublish ( ctx , result ) ;
  return result
}
function TLibStart() {
  // Automatic lifecycle triggers share one clock. Explicit UI calls and local
  // writes bypass that clock, but every caller respects the server's pause.
  var automatic = arguments[0] === true, ctx = TLibActive;
  if (!TLibCurrent(ctx)) return Promise.reject(TLibError("SESSION_CHANGED"));
  if (!TLibEnabled()) {
    TLibCancelScheduled(ctx);
    var disabled = { state: "disabled", pending: ctx.pending };
    TLibPublish(ctx, disabled);
    return Promise.resolve(disabled);
  }
  if (TLibFlight && TLibFlight.ctx === ctx) return TLibFlight.promise;
  var now = Date.now();
  if (ctx.retryAt && now < ctx.retryAt) {
    TLibSchedule(ctx, ctx.retryAt, !automatic);
    return Promise.reject(TLibError("CARE_TEMPLATE_RATE_LIMITED", 429));
  }
  if (automatic && ctx.nextAutomaticAt && now < ctx.nextAutomaticAt) {
    TLibSchedule(ctx, ctx.nextAutomaticAt, false);
    return Promise.resolve(TLibGetStatus());
  }
  TLibCancelScheduled(ctx);
  ctx.nextAutomaticAt = now + TLibAutomaticDelay;
  var flight = { ctx: ctx, promise: null, wakeVersion: ctx.localWakeVersion || 0 };
  flight.promise = Promise.resolve().then(function () { return TLibRun(ctx); }).catch(function (error) {
    TLibPublish(ctx, {
      state: error && error.code === "CARE_TEMPLATE_EPOCH_CHANGED" ? "blocked" : "error",
      pending: ctx.pending,
      error: { code: error && error.code || "CARE_TEMPLATE_SYNC_FAILED", httpStatus: error && error.httpStatus || null }
    });
    throw error;
  });
  TLibFlight = flight;
  function finish(error) {
    if (TLibFlight === flight) TLibFlight = null;
    if (!TLibCurrent(ctx) || !TLibEnabled()) return;
    if (error) {
      // A failed request must not turn an urgent local wake into a retry loop.
      // Pending ciphertext remains untouched until a later genuine ACK.
      if (ctx.retryAt > Date.now()) TLibSchedule(ctx, ctx.retryAt, true);
      else if (ctx.pending && error.code !== "CARE_TEMPLATE_EPOCH_CHANGED" && error.code !== "SESSION_CHANGED")
        TLibSchedule(ctx, Date.now() + TLibAutomaticDelay, true);
    } else if (ctx.pending || (ctx.localWakeVersion || 0) !== flight.wakeVersion) {
      // A local event can arrive after the last pending read of this flight.
      // Preserve that wake even if its caller received the existing promise.
      TLibSchedule(ctx, Date.now(), true);
    }
  }
  flight.promise.then(function () { finish(null); }, finish);
  return flight.promise;
}
/* A read-only session fence does not authorize deletion: the exact target
 * credentials must independently obtain a verified protected-state receipt. */
function TLibOperationContext() {
  var vault=o.VildaVault;
  if (!vault || typeof vault.captureSyncOperationSession!=="function" ||
      typeof vault.assertSyncOperationSession!=="function") throw TLibError("CARE_TEMPLATE_AUTHORITY_UNAVAILABLE");
  var ticket={ctx:{vault:vault,operationOnly:true},token:vault.captureSyncOperationSession()};
  TLibFence(ticket.ctx,ticket.token);
  return ticket;
}
async function TLibReadAuthority(ctx,token,target) {
  TLibFence(ctx,token);
  TLibMaterial(target);
  var state;
  try { state=await TLibRequest(ctx,token,"state",undefined,target); }
  catch(error) {
    TLibFence(ctx,token);
    if (!error.identityRequired) throw error;
    return {initialized:false,epoch:0,eventsStored:0,bytesStored:0,slotId:target.slotId};
  }
  TLibFence(ctx,token);
  if (!TLibInteger(state.eventsStored,0) || !TLibInteger(state.bytesStored,0) ||
      state.eventsStored!==state.headSeq-state.floorSeq ||
      (state.eventsStored===0)!==(state.bytesStored===0)) throw TLibError("CARE_TEMPLATE_PROTOCOL_UNSUPPORTED");
  return {initialized:state.initialized,epoch:state.epoch,eventsStored:state.eventsStored,
    bytesStored:state.bytesStored,slotId:target.slotId};
}
async function TLibGuardLegacyDelete(slotId,authToken,ticket) {
  var target={slotId:slotId,authToken:authToken}, operation=ticket||TLibOperationContext();
  TLibFence(operation.ctx,operation.token);
  var authority=await TLibReadAuthority(operation.ctx,operation.token,target);
  TLibFence(operation.ctx,operation.token);
  if (authority.initialized) throw u("Nie usunięto danych synchronizacji: konto ma chronioną bibliotekę szablonów.",
    "CARE_TEMPLATE_CLOUD_DELETE_BLOCKED");
  return function() { TLibFence(operation.ctx,operation.token); };
}
/* Explicit lifecycle guards need fresh authority even on a new device. This
 * probe neither opts into authoring nor reads or initializes the library DB. */
async function TLibInspectAuthority() {
  var vault=I(), userId=Bpw_konto(vault), ctx={vault:vault,userId:userId,authorityOnly:true};
  if (!userId || !TLibAuthorityCurrent(ctx)) throw TLibError("SESSION_CHANGED");
  if (!o.VildaCareTemplateModel || !o.VildaCareTemplateStore) {
    var plans=o.VildaCarePlans;
    if (!plans || typeof plans.ensureTemplateLibrary!=="function") throw TLibError("CARE_TEMPLATE_API_UNAVAILABLE");
    try { await plans.ensureTemplateLibrary({ui:false}); }
    catch {
      if (!TLibAuthorityCurrent(ctx)) throw TLibError("SESSION_CHANGED");
      throw TLibError("CARE_TEMPLATE_API_UNAVAILABLE");
    }
    if (!TLibAuthorityCurrent(ctx)) throw TLibError("SESSION_CHANGED");
  }
  if (!o.VildaCareTemplateModel || !o.VildaCareTemplateStore ||
      typeof vault.captureCareTemplateSession!=="function" || typeof vault.assertCareTemplateSession!=="function") {
    throw TLibError("CARE_TEMPLATE_API_UNAVAILABLE");
  }
  var token=await vault.captureCareTemplateSession();
  TLibFence(ctx,token);
  return TLibReadAuthority(ctx,token,token);
}
function TLibExplicit ( ) {
  if ( ! TLibCurrent ( TLibActive ) ) TLibActivate ( ) ;
  return TLibStart ( )
}
function TLibAutomatic() {
  if (TLibCurrent(TLibActive)) TLibStart(true).catch(function () {});
}
function TLibPullCycle ( options ) {
  if (typeof options?.personalEpochPoll === 'function') {
    return WorkspaceSyncPrepared('sync-pull').then(function (context) {
      WorkspaceSyncCheck(context.vault,context.owner,context.generation);
      if (context.mode === 'legacy' && EpochRequired() && options.personalEpochPoll()) return EpochOperation('pull',options.personalEpochPoll,options.automaticPullCurrent);
    });
  }
  TLibAutomatic(); return WorkspaceSyncDispatch("pull", true, function () { return Bdz_syncPull(options); });
}
function TLibPushCycle ( options ) {TLibAutomatic(); return WorkspaceSyncDispatch("push", false, function () { return ht(options); });}
function TLibFullCycle ( ) {TLibAutomatic(); return WorkspaceSyncDispatch("full", true, function () { return Ht(); });}
if (o.VildaEpochSync) o.VildaEpochSync.configure({
  base:j,pack:Bgz_pakuj,unpack:Bgz_rozpakuj,legacyDecrypt:ut,legacyHead:LegacySnapshotHead,legacyValidate:LegacyValidateRead,legacyCurrent:LegacySnapshotCurrent,legacyCheckPayload:LegacyCheckPayload,
  guardSource:EpochGuardSource,relink:EpochRelink,
  notifyPull:function(result){y(p,{operation:'pull',result:result});},
  allowSourcePage:Bdz_pierwszyDziennik,
  localSource:function(slot){return {localEtag:m(slot).localEtag,localHead:bt(slot),cloudOnly:K()};},
  progress:function(detail){if (o.document && typeof o.CustomEvent === 'function') o.document.dispatchEvent(new o.CustomEvent('vilda:vault-merge-progress',{detail:detail}));},
  merged:function(result){Nv(result && result.staleDevice);Qcs(result && result.clockSkew || null);}
});
o.VildaSync={patientRecordSource:LegacyPatientRecordSource,activateSyncEpoch:EpochActivate,reviewEpochSyncSource:EpochReviewSource,syncPush:TLibPushCycle,syncPull:TLibPullCycle,syncFull:TLibFullCycle,activateTemplateLibrarySync:TLibActivate,deactivateTemplateLibrarySync:TLibDeactivate,syncTemplateLibrary:TLibExplicit,getTemplateLibrarySyncStatus:TLibGetStatus,continueTemplateLibrarySync:TLibAutomatic,inspectTemplateLibraryAuthority:TLibInspectAuthority,resetSessionPullGuard:Ut,getSyncStatus:xt,clearSyncState:Wt,deleteSyncSlot:Jt,onSyncStart:Zt,onSyncComplete:Qt,onSyncError:Rt,probeNewDevice:Xt,restorePrevBlob:qt,revokeAllDevices:$t,uploadToSlot:pt,deleteSlotWithMaterial:_t,_loadSyncState:PatientClinicalLoadState,_saveSyncState:PatientClinicalSaveState,_clearSyncStateForSlot:PatientClinicalClearState,detectApi:Bdz_detectApi,getDrainStatus:Bdz_getDrainStatus,getChangesCursor:Bdz_getChangesCursor,isPagedActive:Bdz_isPagedActive,isEventLogEnabled:Bze_isEventLogEnabled,pushEvents:Bze_pushEvents,flushOutbox:Bns_flush,scheduleFlush:Bns_planuj,flushKeepalive:Bns_keepalive,applyRealtimeFrame:Bpr_ramka,sendOutboxBounded:Bns_flushOgraniczony}})(typeof window<"u"?window:typeof globalThis<"u"?globalThis:null);
