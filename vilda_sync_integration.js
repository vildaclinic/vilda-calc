(function(n){"use strict";if(!n||n.VildaSyncIntegration&&n.VildaSyncIntegration.__vildaSyncIntegration)return;
/* All clinical lanes share the vault's synchronous format selection. This also
 * covers direct deltas, which do not pass through VildaSync's HTTP wrappers.
 * The ordinary inactive path performs no I/O; library continuation is separate. */
// Scheduling for the admitted workspace. Durable outbox bytes are owned by the
// native client; visibility/pagehide never claims a keepalive publication.
var WorkspaceIntegrationTimer = null, WorkspaceIntegrationDue = 0, WorkspaceIntegrationFlight = null;
var WorkspaceIntegrationGeneration = 0, WorkspaceIntegrationWakeVersion = 0, WorkspaceIntegrationRefresh = false;
var WorkspaceIntegrationBound = false, WorkspaceIntegrationRetryAt = 0;

var DirectDeltaGeneration = 0;
function DirectDeltaSession(vault) {
  var owner = WorkspaceIntegrationOwner(vault), generation = DirectDeltaGeneration;
  var hasToken = typeof vault.captureSyncOperationSession === 'function' && typeof vault.assertSyncOperationSession === 'function';
  var token = hasToken ? vault.captureSyncOperationSession() : null;
  return function () {
    if (s() !== vault || generation !== DirectDeltaGeneration || WorkspaceIntegrationOwner(vault) !== owner
        || typeof vault.isUnlocked === 'function' && !vault.isUnlocked()) return false;
    if (hasToken) vault.assertSyncOperationSession(token);
    return true;
  };
}
// Personal V4 publishes the complete encrypted account. Keep one pending
// revision across a flight; a receipt covers only the revision it started with.
var epochWrite = null;
function personalEpochVault() {
  var vault = s();
  return vault && vault.isUnlocked?.() && vault.epochSyncRequired?.() === true
    && !PatientClinicalRouteFailure('sync-epoch') ? vault : null;
}
function cancelEpochWrite() {
  if (epochWrite) clearTimeout(epochWrite.timer);
  epochWrite = null;
}
function epochWriteCurrent(state) {
  return state === epochWrite && writeSessionIsCurrent(state.current) && sendingAllowed() && personalEpochVault() === state.vault;
}
function armEpochWrite(state, delay) {
  if (state.flight || billingWritesPaused() || c) return;
  var due = Math.max(Date.now() + delay, state.retryAt);
  if (state.timer !== null && state.due <= due) return;
  clearTimeout(state.timer);
  state.due = due;
  state.timer = setTimeout(function () { runEpochWrite(state, false); }, Math.max(0,due-Date.now()));
}
function scheduleEpochWrite(vault, delay) {
  if (!epochWrite || !epochWriteCurrent(epochWrite)) {
    cancelEpochWrite();
    epochWrite = {vault:vault, current:DirectDeltaSession(vault), revision:0, timer:null,
      due:0, flight:false, failures:0, retryAt:0, waitForRead:false, needsAction:false};
  }
  epochWrite.waitForRead = false; epochWrite.needsAction = false;
  epochWrite.revision++;
  if (epochWrite.flight) {
    var deadline = Date.now()+delay;
    epochWrite.due = epochWrite.due ? Math.min(epochWrite.due,deadline) : deadline;
  } else armEpochWrite(epochWrite, delay);
}
async function runEpochWrite(state, keepalive) {
  if (state.flight) return;
  clearTimeout(state.timer); state.timer = null; state.due = 0;
  if (epochWriteCurrent(state) && sessionUploadDone()) { cancelEpochWrite(); return; }
  if (!epochWriteCurrent(state) || state.waitForRead || state.needsAction || billingWritesPaused() || c) return;
  var wait = Math.max(y(), state.retryAt-Date.now());
  if (wait > 0) { armEpochWrite(state, wait); return; }
  var sync = h();
  if (!sync || typeof sync.syncPush !== 'function') return;
  var revision = state.revision;
  state.flight = true;
  try {
    await sync.syncPush(keepalive ? {keepalive:true} : undefined);
    if (!epochWriteCurrent(state)) { if (state === epochWrite) cancelEpochWrite(); return; }
    state.failures = 0; state.retryAt = 0;
    if (state.revision === revision) cancelEpochWrite();
    else { state.flight = false; armEpochWrite(state, Math.max(0,state.due-Date.now())); }
  } catch (error) {
    if (!epochWriteCurrent(state)) { if (state === epochWrite) cancelEpochWrite(); return; }
    state.flight = false;
    if (billingWritesPaused() || error?.code === 'PRO_REQUIRED') return;
    if (error?.code === 'SYNC_DEVICE_RESTRICTED') {
      // Sent after the first read that says this device may write again.
      state.waitForRead = true; state.failures = 0; state.retryAt = 0; return;
    }
    var status = error?.httpStatus;
    if (status === 507 || (status >= 400 && status < 500 && ![408,409,412,425,429].includes(status))
        || ['SESSION_CHANGED','REPAIR_REQUIRED','SYNC_EPOCH_REPAIR_REQUIRED','SYNC_EPOCH_PENDING',
          'SYNC_EPOCH_ROLLBACK','SYNC_EPOCH_INVALID','SYNC_EPOCH_LOCK_UNAVAILABLE','SYNC_EPOCH_LOCK_REQUIRED',
          'SYNC_BILLING_IDENTITY_REQUIRED'].includes(error?.code)) {
      // Blur or a successful read must not resubmit a refused revision.
      state.needsAction = true; state.retryAt = 0; state.failures = 0; return;
    }
    if (c || ++state.failures >= Qw9) {
      state.failures = 0; state.retryAt = 0; state.waitForRead = true;
      return; // A successful read in this same session can retry the pending revision.
    }
    var backoff = Math.min(30000, 2000 * Math.pow(2,state.failures-1));
    state.retryAt = Date.now()+backoff;
    armEpochWrite(state, backoff);
  }
}
function resumeEpochWriteAfterPull() {
  var state = epochWrite;
  if (state?.waitForRead && epochWriteCurrent(state) && !c && !billingWritesPaused()
      && n.VildaEpochSync?.publicationAllowed?.(state.vault) !== false) {
    state.waitForRead = false;
    armEpochWrite(state,1500);
  }
}
function planClinicalSave(previous) {
  if (personalEpochVault()) { noteUnsentChange(); I(2000); }
  // P-WYSLANIE-POTWIERDZONE: with PRO, a patient change that exists only in this tab does
  // not wait for the one-minute schedule.
  else m(sendsSessionChanges() ? Object.assign({}, previous, {fast:true}) : previous);
}
// A refused publication can be retried explicitly. Background reads continue while
// the account waits for a verified renewal. No data or credentials leave this session.
var refusedWriteSession = null, scheduledWriteSession = null;
function writeSessionIsCurrent(check) {
  try { return !check || check(); } catch { return false; }
}
function billingWritesPaused() {
  if (!refusedWriteSession) return false;
  if (writeSessionIsCurrent(refusedWriteSession)) return true;
  refusedWriteSession = null;
  return false;
}
function pauseBillingWrites() {
  var vault = s();
  if (billingWritesPaused() || !vault?.isUnlocked?.() || !WorkspaceIntegrationOwner(vault)) return false;
  refusedWriteSession = DirectDeltaSession(vault);
  clearTimeout(d); d = null; N = false; Qw6 = 0; Qw8 = 0; Qw5 = false; W = false;
  return true;
}
function retryVerifiedRenewal() {
  if (n.VildaProAccess?.hasAccess?.() !== true || !sendingAllowed()) return;
  if (!billingWritesPaused()) { sendAfterPlanConfirmed(); return; }
  refusedWriteSession = null;
  // A refused V4 publication stays recorded without a timer; plan a new one.
  if (!f()) { cancelEpochWrite(); sendAfterPlanConfirmed(); return; }
  V();
  if (Bwp_dziennik()) h()?.scheduleFlush?.();
}
function initialAccountSync(sync) {
  return billingWritesPaused() ? sync.syncPull() : sync.syncFull();
}
function acceptBillingWrite(event) {
  if (!billingWritesPaused()) return;
  var result = event?.operation === 'full' ? event.result?.push : event?.operation === 'push' && event.result;
  if (result?.action === 'registered' || result?.action === 'uploaded') {
    refusedWriteSession = null;
    if (f() && Bwp_dziennik()) h()?.scheduleFlush?.();
  }
}
function WorkspaceIntegrationOwner(vault) {
  var owner = vault && typeof vault.getCurrentUser === 'function' ? vault.getCurrentUser() : null;
  return owner && owner.userId || null;
}
function WorkspaceIntegrationCurrent(ticket) {
  return ticket && ticket.generation === WorkspaceIntegrationGeneration && s() === ticket.vault
    && ticket.vault.isUnlocked() && WorkspaceIntegrationOwner(ticket.vault) === ticket.owner;
}
function WorkspaceIntegrationTicket(vault) {
  return { vault: vault, owner: WorkspaceIntegrationOwner(vault), generation: WorkspaceIntegrationGeneration };
}
function WorkspaceIntegrationProtected() {
  try { var vault = s(), route = vault && typeof vault.selectPatientClinicalRoute === 'function' && vault.selectPatientClinicalRoute();
    return route && route.mode === 'protected-workspace'; } catch (_) { return false; }
}
function WorkspaceIntegrationCancel() {
  if (WorkspaceIntegrationTimer !== null) clearTimeout(WorkspaceIntegrationTimer);
  WorkspaceIntegrationTimer = null; WorkspaceIntegrationDue = 0;
}
function WorkspaceIntegrationStatus(status) {
  var state = !f() ? 'disabled' : status && status.conflictCount ? 'conflict'
    : status && status.pendingCount ? 'pending' : status && status.status === 'synced' ? 'ok' : 'idle';
  v({ state: state, patientWorkspace: true, pendingCount: status && status.pendingCount || 0,
    conflictCount: status && status.conflictCount || 0, workspaceStatus: status || null });
}
function WorkspaceIntegrationError(error) {
  if (error && (error.code === 'SESSION_CHANGED' || error.code === 'WORKSPACE_CLIENT_CLOSED')) return;
  var state = !f() ? 'disabled' : error && error.code === 'CLINICAL_WORKSPACE_CONFLICT' ? 'conflict'
    : error && error.code === 'CLINICAL_WORKSPACE_PENDING' ? 'pending'
      : n.navigator && n.navigator.onLine === false ? 'offline' : 'error';
  v({ state: state, patientWorkspace: true, code: error && error.code || 'CLINICAL_WORKSPACE_SYNC_FAILED',
    message: error && error.message || 'Nie udało się potwierdzić synchronizacji danych pacjentów.',
    workspaceStatus: error && error.workspaceStatus || null });
}
function WorkspaceIntegrationComplete(event) {
  var result = event && event.result;
  if (!result || !result.patientWorkspace) return false;
  WorkspaceIntegrationStatus(result.status);
  if (result.updated) nt();
  return true;
}
function WorkspaceIntegrationFailed(event) {
  if (!event || !event.patientWorkspace) return false;
  WorkspaceIntegrationError(event.error); return true;
}
async function WorkspaceIntegrationPrepare(vault) {
  var ticket = WorkspaceIntegrationTicket(vault);
  var route = await vault.preparePatientClinicalRoute();
  if (!WorkspaceIntegrationCurrent(ticket)) throw Object.assign(new Error('Sesja została zmieniona.'), { code: 'SESSION_CHANGED' });
  if (!route || !['legacy', 'protected-workspace'].includes(route.mode))
    throw PatientClinicalRouteFailure('workspace-sync') || Object.assign(new Error('Najpierw przygotuj dane pacjentów.'), { code: 'CLINICAL_WORKSPACE_NOT_READY' });
  return { ticket: ticket, mode: route.mode };
}
function WorkspaceIntegrationSchedule(ticket, refresh, delay) {
  if (!WorkspaceIntegrationCurrent(ticket) || !f()) return;
  WorkspaceIntegrationRefresh = WorkspaceIntegrationRefresh || refresh;
  WorkspaceIntegrationWakeVersion++;
  if (n.navigator && n.navigator.onLine === false) { v({ state: 'offline', patientWorkspace: true }); return; }
  if (WorkspaceIntegrationFlight) return;
  var due = Math.max(Date.now() + Math.max(0, delay || 0), WorkspaceIntegrationRetryAt);
  if (WorkspaceIntegrationTimer !== null && WorkspaceIntegrationDue <= due) return;
  WorkspaceIntegrationCancel(); WorkspaceIntegrationDue = due;
  WorkspaceIntegrationTimer = setTimeout(function () {
    WorkspaceIntegrationCancel();
    if (!WorkspaceIntegrationCurrent(ticket) || !f() || n.navigator && n.navigator.onLine === false) return;
    var sync = h(); if (!sync || typeof sync.syncFull !== 'function' || typeof sync.syncPush !== 'function') return;
    var refreshNow = WorkspaceIntegrationRefresh, wake = WorkspaceIntegrationWakeVersion;
    WorkspaceIntegrationRefresh = false;
    var flight = { ticket: ticket, promise: Promise.resolve().then(function () { return refreshNow ? sync.syncFull() : sync.syncPush(); }) };
    WorkspaceIntegrationFlight = flight;
    flight.promise.then(function () {
      if (WorkspaceIntegrationFlight === flight) WorkspaceIntegrationFlight = null;
      if (WorkspaceIntegrationCurrent(ticket) && WorkspaceIntegrationWakeVersion !== wake)
        WorkspaceIntegrationSchedule(ticket, WorkspaceIntegrationRefresh, 300);
    }, function (error) {
      if (WorkspaceIntegrationFlight === flight) WorkspaceIntegrationFlight = null;
      if (!WorkspaceIntegrationCurrent(ticket)) return;
      WorkspaceIntegrationError(error);
      // Retry only an explicit server admission pause. Offline/quota/conflict
      // wait for a real online/focus/user/local-write event, never a hot loop.
      if (error && error.code === 'WORKSPACE_CLIENT_RATE_LIMITED') {
        var wait = Number.isSafeInteger(error.retryAfterMs) && error.retryAfterMs >= 1000 ? Math.min(error.retryAfterMs, 60000) : 60000;
        WorkspaceIntegrationRetryAt = Date.now() + wait;
        WorkspaceIntegrationSchedule(ticket, refreshNow, wait);
      } else if (WorkspaceIntegrationWakeVersion !== wake && error && error.code === 'WORKSPACE_CLIENT_NETWORK') {
        WorkspaceIntegrationSchedule(ticket, WorkspaceIntegrationRefresh, 15000);
      }
    });
  }, Math.min(2147483647, Math.max(0, due - Date.now())));
}
function WorkspaceIntegrationRoute(kind, delay, legacy, required) {
  var vault = s();
  if (!vault || typeof vault.preparePatientClinicalRoute !== 'function') return legacy();
  WorkspaceIntegrationBind();
  var pending = WorkspaceIntegrationPrepare(vault).then(function (context) {
    if (context.mode === 'legacy') return legacy();
    if (kind === 'hide') return;
    if (required) {
      if (!f()) throw Object.assign(new Error('Synchronizacja jest wyłączona.'), { code: 'CLOUD_ONLY_NO_SYNC' });
      var sync = h(); if (!sync || typeof sync.syncPull !== 'function') throw Object.assign(new Error('Brak modułu synchronizacji.'), { code: 'CLOUD_ONLY_NO_API' });
      return sync.syncPull();
    }
    WorkspaceIntegrationSchedule(context.ticket, kind !== 'push', delay);
  });
  return required ? pending : pending.catch(WorkspaceIntegrationError);
}
function WorkspaceIntegrationWake(refresh, delay) {
  var vault = s();
  if (!vault || !vault.isUnlocked() || typeof vault.preparePatientClinicalRoute !== 'function') return;
  WorkspaceIntegrationPrepare(vault).then(function (context) {
    if (context.mode === 'protected-workspace') WorkspaceIntegrationSchedule(context.ticket, refresh, delay);
  }).catch(WorkspaceIntegrationError);
}
function WorkspaceIntegrationBind() {
  if (WorkspaceIntegrationBound) return; WorkspaceIntegrationBound = true;
  if (typeof n.addEventListener === 'function') {
    n.addEventListener('online', function () { WorkspaceIntegrationWake(true, 300); });
    n.addEventListener('focus', function () { if (!_()) WorkspaceIntegrationWake(true, 300); });
  }
  if (n.document && typeof n.document.addEventListener === 'function') {
    n.document.addEventListener('visibilitychange', function () { if (!_()) WorkspaceIntegrationWake(true, 300); });
    n.document.addEventListener('vilda:patient-workspace-changed', function (event) {
      var vault = s(); if (event && event.detail && event.detail.userId !== WorkspaceIntegrationOwner(vault)) return;
      v({ state: f() ? 'pending' : 'disabled', patientWorkspace: true }); WorkspaceIntegrationWake(false, 300);
    });
  }
}
function WorkspaceIntegrationStart(vault, legacy) {
  if (!vault || typeof vault.preparePatientClinicalRoute !== 'function') return legacy();
  WorkspaceIntegrationBind();
  WorkspaceIntegrationGeneration++; WorkspaceIntegrationCancel(); WorkspaceIntegrationRetryAt = 0;
  WorkspaceIntegrationFlight = null; WorkspaceIntegrationRefresh = false;
  return WorkspaceIntegrationPrepare(vault).then(function (context) {
    if (context.mode === 'legacy') return legacy();
    TLibResumeStored();
    c = false; ut(); Nt(); Tt(); Ot(); WorkspaceIntegrationBind();
    if (typeof vault.onLock === 'function') {
      // Keep the binding in this closure, not a caller-writable vault property.
      WorkspaceIntegrationBindLock(vault);
    }
    WorkspaceIntegrationSchedule(context.ticket, true, 0);
    return vault.getPatientWorkspaceStatus().then(function (status) {
      if (WorkspaceIntegrationCurrent(context.ticket)) WorkspaceIntegrationStatus(status);
    });
  }).catch(WorkspaceIntegrationError);
}
var WorkspaceIntegrationLockVaults = [];
function WorkspaceIntegrationBindLock(vault) {
  if (WorkspaceIntegrationLockVaults.indexOf(vault) >= 0) return;
  WorkspaceIntegrationLockVaults.push(vault);
  vault.onLock(function () { WorkspaceIntegrationGeneration++; WorkspaceIntegrationCancel(); WorkspaceIntegrationFlight = null; });
}
function WorkspaceIntegrationEnabledChanged() {
  if (!f()) { cancelEpochWrite(); WorkspaceIntegrationCancel(); } else WorkspaceIntegrationWake(true, 0);
}
function PatientClinicalRouteFailure(operation) {
  var vault = n && n.VildaVault;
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
  return error;
}
function PatientClinicalLegacyAllowed(operation) {
  if (operation === 'direct-delta' && billingWritesPaused()) return false;
  if ((operation === 'apply-sync-delta' || operation === 'direct-delta') &&
      n.VildaVault && typeof n.VildaVault.epochSyncRequired === 'function' && n.VildaVault.epochSyncRequired()) return false;
if (WorkspaceIntegrationProtected()) return false;

  var error = PatientClinicalRouteFailure(operation);
  if (!error) return true;
  v({state:"error",code:error.code,message:error.message,operation:operation});
  return false;
}
var x="vilda-sync-enabled-v1",Bsz_P="vilda-server-deferred-v1:",w=300,$=300,yt=1e4,lt=600,q="vilda-new-device-restore-shown-v1",vt=["AUTH_FAILED","SLOT_AUTH_MISMATCH"],Q=9e4,X=null,g="vilda-sync-rl-until-v1";function y(){try{var t=Number(n.localStorage&&n.localStorage.getItem(g))||0,r=t-Date.now();return r>0?r:0}catch{return 0}}function ht(){try{n.localStorage&&n.localStorage.setItem(g,String(Date.now()+Q))}catch{}}function D(){try{n.localStorage&&n.localStorage.removeItem(g)}catch{}}var pt=12e3,O=0,F=!1,R=!1,d=null,c=!1,E=null,p=!1,Z=!1,Y=!1;function f(){try{return!!(n.localStorage&&n.localStorage.getItem(x)==="true")&&!serverClosedHere()}catch{return!1}}function mt(t){if(!t){backgroundPullGeneration++;forgetAllCloudCopies();}try{n.localStorage&&n.localStorage.setItem(x,t?"true":"false")}catch{}v({state:t?"idle":"disabled"});WorkspaceIntegrationEnabledChanged();if(t){startEpochReceiver();retryVerifiedRenewal();}else stopEpochReceiver();}function v(t){if(!t?.patientWorkspace&&(t?.state==="syncing"||t?.state==="ok")&&billingWritesPaused())return;try{typeof n.document<"u"&&n.document.dispatchEvent(new CustomEvent("vilda:sync-status-changed",{detail:t,bubbles:!1}))}catch{}}/* P-SYNC-STRAZNIK (decyzja wlasciciela 2026-10-05): wysylka, ktora sie poddala (5 prob z odstepami, jedna proba przy natychmiastowej wysylce albo przy zamykaniu karty), czekala dotad na nastepna zmiane lokalna. Przy MERGE_BUSY (blokada pacjenta w innej karcie) proby koncza sie, zanim blokada zniknie, a pierwsze udane pobranie gasi blad i ikona pokazuje „ok”, choc zmiany z tego urzadzenia nie wyszly. Qw5 pamieta niewyslane; pierwsze udane pobranie po tym planuje wysylke od nowa. */var N=!1,Qw6=0,Qw8=0,Qw9=5,Qw5=!1;function I(t){return WorkspaceIntegrationRoute("push", t, function () {if(billingWritesPaused()||!PatientClinicalLegacyAllowed("sync-push"))return;if(!(!sendingAllowed()||c)){var r=h();if(!r||typeof r.syncPush!="function")return;var epochVault=personalEpochVault();if(epochVault){scheduleEpochWrite(epochVault,t);return}var vault=s(),current=vault?.isUnlocked?.()&&WorkspaceIntegrationOwner(vault)?DirectDeltaSession(vault):null;scheduledWriteSession=current;var Qt=Date.now(),Rt=Qt+t;N&&Qw6>0&&Qw6<Rt&&(Rt=Qw6);N=!0,Qw6=Rt,clearTimeout(d),d=setTimeout(function e(){if(!writeSessionIsCurrent(current)||sessionUploadDone()){N=!1;Qw6=0;Qw8=0;return;}if(billingWritesPaused()||!PatientClinicalLegacyAllowed("sync-push"))return;if(c)return;var i=y();if(i>0){d=setTimeout(e,i+1e3);return}var o=h();if(!o||typeof o.syncPush!="function"){N=!1,Qw6=0,Qw8=0;return}Promise.resolve(o.syncPush()).then(function(){if(!writeSessionIsCurrent(current))return;N=!1,Qw6=0,Qw8=0,Qw5=!1},function(){if(!writeSessionIsCurrent(current)||billingWritesPaused())return;if(c||++Qw8>=Qw9){N=!1,Qw6=0,Qw8=0,Qw5=!0;return}var Ut=Math.min(3e4,2e3*Math.pow(2,Qw8-1));Qw6=Date.now()+Ut,d=setTimeout(e,Ut)})},Rt-Qt>0?Rt-Qt:0)}}, false);}var H=!1,W=!1;function V(){return WorkspaceIntegrationRoute("push", 0, function () {if(billingWritesPaused()||!PatientClinicalLegacyAllowed("sync-push"))return;if(!(!f()||c)){var t=h();if(!(!t||typeof t.syncPush!="function")){var epochVault=personalEpochVault();if(epochVault){scheduleEpochWrite(epochVault,0);return}clearTimeout(d),d=null,N=!1,Qw6=0,Qw8=0;var r=y();if(r>0){I(r+1e3);return}if(H){W=!0;return}H=!0,Promise.resolve(t.syncPush()).then(function(){Qw5=!1},function(){Qw5=!0}).then(function(){H=!1,W&&(W=!1,V())})}}}, false);}function M(){return WorkspaceIntegrationRoute("hide", 0, function () {if(epochWrite && epochWriteCurrent(epochWrite)){runEpochWrite(epochWrite,true);return}if(!writeSessionIsCurrent(scheduledWriteSession)||billingWritesPaused()||!PatientClinicalLegacyAllowed("sync-keepalive"))return;if(!(!N||c)&&!(y()>0)){clearTimeout(d),N=!1,Qw6=0,Qw8=0;var t=h();if(t&&typeof t.syncPush=="function")try{t.syncPush({keepalive:!0}).then(function(){Qw5=!1},function(){Qw5=!0})}catch{}}}, false);}function _t(){try{if(typeof n.VILDA_INCR_SYNC=="boolean")return n.VILDA_INCR_SYNC;if(n.localStorage){var t=n.localStorage.getItem("vilda-incr-sync-v1");if(t==="1")return!0;if(t==="0")return!1}}catch{}return!0}var St=20,Et=6e4,z=0;function Pt(){z++,z>=St?(z=0,I(1500)):I(Et)}var Qw1=3e3;function Qw0(){I(Qw1)}function m(t){noteUnsentChange();if(t=t||{},_t()){t.fast?Qw0():Pt();return}t.immediate?V():I(t.delay)}function Ct(){try{n.document&&n.document.addEventListener&&(n.document.addEventListener("visibilitychange",function(){n.document.hidden&&M()}),n.document.addEventListener("freeze",M)),n.addEventListener&&(n.addEventListener("pagehide",M),n.addEventListener("blur",M))}catch{}}function h(){return n.VildaSync||null}function s(){return n.VildaVault||null}function K(){return WorkspaceIntegrationRoute("pull", 0, function () {return new Promise(function(t,r){var PatientClinicalError=PatientClinicalRouteFailure("sync-pull");if(PatientClinicalError){r(PatientClinicalError);return}if(!f()){const i=new Error("Tryb chmurowy wymaga w\u0142\u0105czonej synchronizacji. W\u0142\u0105cz j\u0105 w Ustawieniach.");i.code="CLOUD_ONLY_NO_SYNC",r(i);return}const e=h();if(!e||typeof e.syncPull!="function"){const i=new Error("Modu\u0142 synchronizacji niedost\u0119pny.");i.code="CLOUD_ONLY_NO_API",r(i);return}Promise.resolve().then(function(){var error=PatientClinicalRouteFailure("sync-pull");if(error)throw error;return e.syncPull()}).then(function(i){var error=PatientClinicalRouteFailure("sync-pull");if(error){r(error);return}t(i)}).catch(function(i){const o=new Error(i&&i.message||"Nie uda\u0142o si\u0119 pobra\u0107 danych z chmury.");o.code="CLOUD_ONLY_PULL_FAILED",o.cause=i,r(o)})})}, true);}/* P-NOWE-URZADZENIE (decyzja wlasciciela 2026-10-12, etap 1): pytanie „Pobierz dane z serwera” znikalo po przeladowaniu karty (baner aktualizacji, F5, aktualizacja w innej karcie). Znaczniki w sessionStorage szly PRZED odpowiedzia: vilda-probe-done-v1 przed sondowaniem, vilda-new-device-restore-shown-v1 w chwili pokazania. Sesja wracala zalogowana, a znaczniki blokowaly i pytanie, i pobranie - synchronizacja zostawala wylaczona bez slowa. Teraz vilda-probe-done-v1 dopiero po pewnym wyniku „to nie jest nowe urzadzenie” (wynik z inconclusive - blad sieci, timeout, zadanie przerwane przez przeladowanie karty w trakcie sondy - nie odhacza sondy, vilda_sync.js), a vilda-new-device-restore-shown-v1 stawia okno pytania (vilda_nowe_urzadzenie.js) po odpowiedzi; dopoki pytanie czeka, kazde odblokowanie sonduje od nowa. Qn0 liczy trwajace kroki startu synchronizacji po odblokowaniu (odstep lt, sonda, syncFull; w trybie chmurowym pobranie J). isStartupSyncInProgress() czyta go bramka banera aktualizacji (ios26-ui.js), zeby przeladowanie nie trafilo w start. Sufit 5 min od ostatniego kroku: zawieszona obietnica nie wstrzymuje banera na zawsze. */ var Qn0=0,Qn5=0;function Qn1(){Qn0++,Qn5=Date.now()}function Qn2(){Qn0>0&&Qn0--}function Qn3(p){Qn1();return Promise.resolve(p).then(function(v){return Qn2(),v},function(e){throw Qn2(),e})}function Qn4(){return Qn0>0&&Date.now()-Qn5<3e5}/* P-NOWE-URZADZENIE (decyzja wlasciciela 2026-10-12, etap 2): na „Komputerze prywatnym” pierwsze pobranie danych z chmury rusza samo, z ekranem postepu (vilda_nowe_urzadzenie.js). Qd2: zanim start po odblokowaniu zacznie sondowac albo pobierac, pyta modul, czy przejmuje start - tak jest, gdy dla tego konta czeka niedokonczone pierwsze pobranie (przeladowanie w trakcie, „Pobierz pozniej”, nastepne logowanie). Rejestracja slotu idzie w Y() przed pobraniem bloba, wiec po przeladowaniu w trakcie sonda widzi juz „to nie jest nowe urzadzenie” i bez tego pobieranie szloby w tle, bez ekranu. Bez modulu albo bez znacznika start idzie jak dotad. Qd0 (pullForNewDevice): syncPull pod ta sama flaga p, co pobrania integracji (U, S, ot) - te nie ruszaja rownolegle, a samo czeka, az skonczy sie pobranie juz trwajace. Wola syncPull({pierwszePobranie:true}): vilda_sync.js trzyma wtedy blokade wylaczna, na ktora czeka kazde inne pobranie, takze spoza integracji i z innych ramek (arkusz przypomnien, panele powloki). */function Qd2(){try{var mod=n.VildaNoweUrzadzenie;return!!(mod&&typeof mod.przejmujeStart=="function"&&mod.przejmujeStart())}catch{return!1}}function Qd0(){var PatientClinicalError=PatientClinicalRouteFailure("new-device-pull");if(PatientClinicalError)return Promise.reject(PatientClinicalError);var t=h();if(!t||typeof t.syncPull!="function"){var r=new Error("Modu\u0142 synchronizacji niedost\u0119pny.");return r.code="SYNC_NO_API",Promise.reject(r)}return new Promise(function(e,i){(function u(){var error=PatientClinicalRouteFailure("new-device-pull");if(error){i(error);return}if(p){n.setTimeout(u,250);return}p=!0,O=Date.now();Promise.resolve().then(function(){var error=PatientClinicalRouteFailure("new-device-pull");if(error)throw error;return t.syncPull({pierwszePobranie:!0})}).then(function(a){p=!1,O=Date.now();var error=PatientClinicalRouteFailure("new-device-pull");if(error){i(error);return}e(a)},function(a){p=!1,O=Date.now(),i(a)})})()})}/* P-SESJA-ZAPISU (przeglad 2, N1): start trybu chmurowego (J) przerwany zmiana sesji. Bez „failed”, bez stanu „blad” i bez komunikatu, ale ekran ladowania trybu chmurowego (vilda_chrome.js: stan „pulling”, nakladka „Synchronizacja z chmura…”, waitForCloudOnlySync) konczy neutralne „complete” z przerwane:true — inaczej lista pacjentow nowej sesji czekalaby do przeladowania strony. Gdy biezaca sesja jest w trybie chmurowym i odblokowana, stan konczy jej wlasny start (J z G przy odblokowaniu), wiec tu nic. */function Bsz_przerwanyStart(){var Bsz_v=s();Bsz_v&&typeof Bsz_v.isUnlocked=="function"&&Bsz_v.isUnlocked()&&typeof Bsz_v.isCloudOnlyMode=="function"&&Bsz_v.isCloudOnlyMode()||k("complete",{przerwane:!0})}function J(){return WorkspaceIntegrationRoute("pull", 0, function () {if(!PatientClinicalLegacyAllowed("startup-pull"))return;Qn1();function t(){if(!PatientClinicalLegacyAllowed("startup-pull"))return;k("pulling",null),v({state:"syncing"});var o=y();if(o>0){Qn1(),n.setTimeout(function(){D(),J(),Qn2()},o+1500);return}Qn3(K()).then(function(){if(!PatientClinicalLegacyAllowed("startup-pull"))return;k("complete",null),v({state:"ok"})}).catch(function(u){if(!PatientClinicalLegacyAllowed("startup-pull"))return;/* P-SESJA-ZAPISU: pobranie startowe przerwane zmiana sesji — bez „failed”; stan ekranu ladowania konczy Bsz_przerwanyStart. */if(u&&u.cause&&u.cause.code==="SESSION_CHANGED"){Bsz_przerwanyStart();return}k("failed",{code:u&&u.code||"CLOUD_ONLY_PULL_FAILED",message:u&&u.message||"Nie uda\u0142o si\u0119 pobra\u0107 danych z chmury."}),v({state:"error"})})}function r(){if(!PatientClinicalLegacyAllowed("startup-pull"))return;k("complete",{warm:!0}),v({state:"syncing"});var o=function(){Qn3(K()).then(function(){if(!PatientClinicalLegacyAllowed("startup-pull"))return;v({state:"ok"})}).catch(function(){if(!PatientClinicalLegacyAllowed("startup-pull"))return;v({state:"ok"})})},u=y();u>0?(Qn1(),n.setTimeout(function(){D(),o(),Qn2()},u+1500)):o()}var e=s(),i=e&&typeof e.canWarmStartCloudOnly=="function"?e.canWarmStartCloudOnly():Promise.resolve(!1);i.then(function(o){o?r():t()}).catch(function(){t()}).then(Qn2,Qn2)}, false);}function k(t,r){try{typeof n.document<"u"&&n.document.dispatchEvent(new CustomEvent("vilda:cloud-only-sync-"+t,{detail:r||null,bubbles:!1}))}catch{}}function b(){var t=s();try{return!!(t&&typeof t.isEphemeralMode=="function"&&t.isEphemeralMode())}catch{return!1}}function _(){try{return typeof n.document<"u"&&n.document.hidden===!0}catch{return!1}}function tt(){var t=s();return!t||typeof t.isUnlocked!="function"||!t.isUnlocked()||c||y()>0||_()||serverClosedHere()?!1:f()||b()}function Lt(){var t=s();return!t||typeof t.isUnlocked!="function"||!t.isUnlocked()||c||y()>0?!1:f()||b()}var Dt="vilda-sync-data",P=null;function B(){try{typeof n.document<"u"&&n.document.dispatchEvent(new CustomEvent("vilda:sync-merged",{bubbles:!1}))}catch{}}function nt(){B();try{P&&P.postMessage({type:"merged"})}catch{}try{n.localStorage&&n.localStorage.setItem("vilda-sync-data-ping-v1",JSON.stringify({type:"merged",ts:Date.now()}))}catch{}et(null)}function et(t){var r="*";try{n.location&&n.location.origin&&(r=n.location.origin)}catch{}var e={__vildaSyncMerged:!0,ts:Date.now()};try{for(var i=n.frames,o=0;i&&o<i.length;o++)if(!(t&&i[o]===t))try{i[o].postMessage(e,r)}catch{}}catch{}try{n.parent&&n.parent!==n&&n.parent!==t&&n.parent.postMessage(e,r)}catch{}try{for(var u=n.frames,a=0;u&&a<u.length;a++)if(!(t&&u[a]===t))try{var l=u[a].document,C=u[a].CustomEvent||n.CustomEvent;l&&C&&l.dispatchEvent(new C("vilda:sync-merged",{bubbles:!1}))}catch{}}catch{}try{if(n.parent&&n.parent!==n&&n.parent!==t){var st=n.parent.document,dt=n.parent.CustomEvent||n.CustomEvent;st&&dt&&st.dispatchEvent(new dt("vilda:sync-merged",{bubbles:!1}))}}catch{}}var rt=!1;function Ot(){rt||typeof n.addEventListener!="function"||(rt=!0,n.addEventListener("message",function(t){try{if(t.origin&&n.location&&t.origin!==n.location.origin)return}catch{}var r=t&&t.data;if(!(!r||r.__vildaSyncMerged!==!0)){B();try{var e=s();e&&typeof e.isCloudOnlyMode=="function"&&e.isCloudOnlyMode()&&!_()&&(S(),n.setTimeout(S,1800))}catch{}try{n.self===n.top&&et(t.source)}catch{}}}))}function Nt(){if(!(P||typeof n.BroadcastChannel!="function"))try{P=new n.BroadcastChannel(Dt),P.addEventListener("message",function(t){var r=t&&t.data;if(!(!r||r.type!=="merged")){B();try{var e=s();e&&typeof e.isCloudOnlyMode=="function"&&e.isCloudOnlyMode()&&!_()&&(S(),n.setTimeout(S,1800))}catch{}}})}catch{P=null}}var it=!1;function Tt(){it||typeof n.addEventListener!="function"||(it=!0,n.addEventListener("storage",function(t){if(!(!t||t.key!=="vilda-sync-data-ping-v1"||!t.newValue)){var r=null;try{r=JSON.parse(t.newValue)}catch{r=null}if(!(!r||r.type!=="merged")){B();try{var e=s();e&&typeof e.isCloudOnlyMode=="function"&&e.isCloudOnlyMode()&&!_()&&(S(),n.setTimeout(S,1800))}catch{}}}}))}function wt(){try{var t=n.document&&n.document.documentElement;if(t&&t.classList&&t.classList.contains("vilda-embedded"))return!0}catch{}try{return n.self!==n.top}catch{return!0}}function T(){return wt()&&typeof n.BroadcastChannel=="function"}/* The same lifecycle callbacks keep an opted-in protected library current.
 * Clinical authentication suspension still stops only the legacy transport. */
function TLibContinueCycle() {
  try {
    if (n.navigator && n.navigator.onLine===false) return;
    var sync=h();
    if (sync && typeof sync.continueTemplateLibrarySync==="function") sync.continueTemplateLibrarySync();
  } catch {}
}
/* P-SYNC-ODPYTYWANIE-WS (E2-PR1b; plan docs/SYNC_PRZYROSTOWA_PLAN.md 3.3 pkt 1): zegar tla dalej tyka co 10 s (yt), a
   pobranie z zegara wychodzi najwczesniej 12 s (pt) po poprzednim, czyli co ~20 s. Gdy gniazdo na zywo zyje
   (VildaRealtime.isLive(): otwarte, pong mlodszy niz 45 s) i ten dokument pobiera stronami
   (VildaSync.isPagedActive(): tryb "Komputer prywatny", flaga inna niz "0", health z "changes-paged"), tykniecie zegara
   pobiera dopiero wtedy, gdy od poprzedniego pobrania w tym dokumencie minelo co najmniej 55 s, czyli przy tyknieciu
   co 10 s co 60 s (prog 60 s dawalby na przemian 60 i 70 s, bo tykniecie spoznia sie o kilka ms, a harmonogram
   setInterval nie dryfuje: test I1b). Bez nowego zegara; tylko tykniecia zegara
   (Bpl_tik): pullNow z ramek WS, fokus, powrot widocznosci, pauza po 429 i WIPE_GUARD dzialaja jak dotad. Brak funkcji
   (starszy plik), wyjatek albo false = jak dotad. "Komputer w pracy" i "Zaloguj jednorazowo" bez zmian
   (isPagedActive false). */
var Bpl_WOLNO = 55e3;
function Bpl_wolniej() {
  try {
    var rt = n.VildaRealtime, sy = h();
    return !!(rt && typeof rt.isLive == "function" && rt.isLive() === true &&
      sy && typeof sy.isPagedActive == "function" && sy.isPagedActive() === true);
  } catch (x) { return false; }
}
// Only an active personal V4 grant gets the short clinical polling interval.
// The existing 10-second timer continues the separate template-library cycle.
var epochReceiver = null, epochActivityDocs = new WeakSet();
var epochPollActive = 5000, epochPollIdle = 20000, epochIdleAfter = 120000;
function stopEpochReceiver() {
  if (epochReceiver) clearTimeout(epochReceiver.timer);
  epochReceiver = null;
}
function epochReceiverCurrent(state) {
  return !!state && state === epochReceiver && writeSessionIsCurrent(state.current)
    && personalEpochVault() === state.vault;
}
function epochCanPoll(state) {
  return epochReceiverCurrent(state) && state.ready && tt() && n.navigator?.onLine !== false;
}
function epochUserInput(event) {
  if (!event.isTrusted || !epochReceiver?.ready || _()) return;
  var now=Date.now(), idle=now-epochReceiver.activeAt >= epochIdleAfter;
  epochReceiver.activeAt=now;
  if (idle) armEpochPoll(epochReceiver);
}
function watchEpochActivity(doc) {
  if (!doc || epochActivityDocs.has(doc)) return;
  epochActivityDocs.add(doc);
  for (var type of ['pointerdown','pointermove','keydown','touchstart','wheel','input']) {
    doc.addEventListener(type,epochUserInput,{capture:true,passive:true});
  }
  function watchFrame(frame) {
    try { if (frame?.tagName === 'IFRAME') watchEpochActivity(frame.contentDocument); } catch {}
  }
  doc.addEventListener('load',function (event) { watchFrame(event.target); },true);
  doc.querySelectorAll?.('iframe').forEach(watchFrame);
}
function epochPollDue(state) {
  var interval = Date.now()-state.activeAt >= epochIdleAfter ? epochPollIdle : epochPollActive;
  return Math.max(state.startedAt,O) + interval;
}
function armEpochPoll(state) {
  clearTimeout(state.timer);
  if (!epochReceiverCurrent(state) || !state.ready) return;
  state.timer=setTimeout(function () { pollEpochPatients(state); },Math.max(0,epochPollDue(state)-Date.now(),y()));
}
// An off/on cycle must not revive a pending read. A private vault can
// continue locally with sync off. Cloud-only and temporary vaults have
// their own lifecycle, as do explicit downloads on a new device.
var backgroundPullGeneration = 0;
function backgroundPull(sync, poll) {
  try {
    var vault = s();
    var options = poll ? {personalEpochPoll:poll} : {};
    if (vault.isEphemeralMode?.() || vault.isCloudOnlyMode?.()) {
      return poll ? sync.syncPull(options) : sync.syncPull();
    }
    var generation = backgroundPullGeneration;
    var current = DirectDeltaSession(vault);
    options.automaticPullCurrent = function () {
      return generation === backgroundPullGeneration && f() && writeSessionIsCurrent(current);
    };
    return sync.syncPull(options);
  } catch (error) { return Promise.reject(error); }
}
function pollEpochPatients(state) {
  if (!epochReceiverCurrent(state) || !state.ready) return;
  var now = Date.now(), sync = h();
  if (now < epochPollDue(state)) { armEpochPoll(state); return; }
  state.startedAt=now;
  if (p || !epochCanPoll(state) || !sync || typeof sync.syncPull !== 'function') {
    armEpochPoll(state); return;
  }
  O=now; p=true;
  Promise.resolve().then(function () {
    if (epochCanPoll(state)) return backgroundPull(sync,function () { return epochCanPoll(state); });
  }).then(function (result) {
    if (!result && epochCanPoll(state)) { state.ready=false; state.retryAt=Date.now()+epochPollIdle; }
  }).catch(function (error) {
    if (epochReceiverCurrent(state) && ['REPAIR_REQUIRED','SYNC_EPOCH_REPAIR_REQUIRED','SYNC_EPOCH_PENDING','SYNC_EPOCH_ERASED'].includes(error?.code)) {
      state.ready=false;
    }
  }).finally(function () { p=false; armEpochPoll(state); });
}
function startEpochReceiver() {
  if (wt() || _() || n.navigator?.onLine === false || !(f() || b())) return;
  var vault = personalEpochVault();
  if (!vault || typeof vault.getSyncEpochStatus !== 'function' || epochReceiverCurrent(epochReceiver) && !(epochReceiver.retryAt<=Date.now())) return;
  stopEpochReceiver();
  var state = {vault:vault,current:DirectDeltaSession(vault),timer:null,ready:false,startedAt:Date.now(),activeAt:Date.now()};
  epochReceiver = state;
  Promise.resolve().then(function () {
    if (epochReceiverCurrent(state)) return vault.getSyncEpochStatus();
  }).then(function (status) {
    if (!epochReceiverCurrent(state)) return;
    if (status?.retirementPending || status?.started) state.retryAt=Date.now()+epochPollIdle;
    if (status?.relinkRequired && !status.erased) n.VildaEpochSync?.noteRelink?.(state.vault);
    else if (status?.active && status.started) n.VildaEpochSync?.noteCodeChange?.(state.vault);
    if (!status?.active || status.started || status.retirementPending || status.erased || status.relinkRequired) return;
    state.ready=true;
    watchEpochActivity(n.document);
    armEpochPoll(state);
  }).catch(function () { state.retryAt=Date.now()+epochPollIdle; });
}
function restartEpochReceiver() { stopEpochReceiver(); startEpochReceiver(); }
function bindEpochReceiver() {
  n.addEventListener('vilda:sync-epoch-required',restartEpochReceiver);
  n.addEventListener('vilda:sync-relink-changed',restartEpochReceiver);
  n.addEventListener('storage',function (event) {
    if (event.key === x && event.newValue !== 'true' || event.key === null) backgroundPullGeneration++;
    var owner=WorkspaceIntegrationOwner(s());
    if (owner && (event.key === 'vilda-sync-v4:'+owner || event.key === 'vilda-sync-v4-relink:'+owner)) restartEpochReceiver();
  });
  n.document.addEventListener('vilda:sync-relink-required',restartEpochReceiver);
  n.addEventListener('offline',stopEpochReceiver);
  n.addEventListener('online',startEpochReceiver);
}
function Bpl_tik() { startEpochReceiver(); U(true); }
function U(Bpl_z){return WorkspaceIntegrationRoute("pull", 300, function () {_()||TLibContinueCycle();if(!PatientClinicalLegacyAllowed("lifecycle-pull"))return;if(Bpl_z===true&&epochReceiver?.ready&&epochReceiverCurrent(epochReceiver)||n.navigator?.onLine===false&&personalEpochVault())return;if(!(p||!tt())){var t=Date.now();if(!(t-O<pt)){if(Bpl_z===!0&&t-O<Bpl_WOLNO&&Bpl_wolniej())return;var r=h();!r||typeof r.syncPull!="function"||(O=t,p=!0,Promise.resolve(backgroundPull(r)).catch(function(){}).then(function(){p=!1}))}}}, false);}var Qw7=null;function S(){return WorkspaceIntegrationRoute("pull", 0, function () {TLibContinueCycle();if(!PatientClinicalLegacyAllowed("lifecycle-pull"))return;if(!Lt()||personalEpochVault()&&(_()||n.navigator?.onLine===false))return;var t=Date.now(),r=h();if(!r||typeof r.syncPull!="function")return;if(p||t-O<1500){if(!Qw7){var e=1500-(t-O);Qw7=setTimeout(function(){Qw7=null,S()},e>0?e:200)}return}O=t,p=!0,Promise.resolve(backgroundPull(r)).catch(function(){}).then(function(){p=!1})}, false);}function ot(){return WorkspaceIntegrationRoute("pull", 300, function () {_()||TLibContinueCycle();if(!PatientClinicalLegacyAllowed("lifecycle-pull"))return;if(!(p||!tt()||personalEpochVault()&&n.navigator?.onLine===false)){var t=h();!t||typeof t.syncPull!="function"||(O=Date.now(),p=!0,Promise.resolve(backgroundPull(t)).catch(function(){}).then(function(){p=!1}))}}, false);}function ct(){if (WorkspaceIntegrationProtected()) return;startEpochReceiver();if(!(E||T()))try{E=n.setInterval(Bpl_tik,yt)}catch{E=null}}function ut(){stopEpochReceiver();if(E){try{n.clearInterval(E)}catch{}E=null}}function It(){if(!Z)try{if(n.document?.addEventListener&&n.addEventListener)bindEpochReceiver();typeof n.document<"u"&&typeof n.document.addEventListener=="function"&&(n.document.addEventListener("visibilitychange",function(){if(_())ut();else{var t=s();if(t&&typeof t.isUnlocked=="function"&&t.isUnlocked())if(ct(),Y)Y=!1,J();else{var r=typeof t.isCloudOnlyMode=="function"&&t.isCloudOnlyMode();(!T()||r)&&ot()}}}),n.addEventListener("focus",function(){if(!(T()||_())){if(epochReceiver)epochReceiver.activeAt=Date.now();var t=s();t&&typeof t.isUnlocked=="function"&&t.isUnlocked()&&ot()}}),Z=!0)}catch(t){}}function Mt(t){if(!t)return null;var r=t.error||t;return r&&r.code?r.code:null}function kt(t){if(!t)return"Nieznany b\u0142\u0105d synchronizacji";var r=t.error||t;return r&&r.message?r.message:String(r)}/* P-SYNC-SLAD (diagnostyka 2026-10-07): po bledzie synchronizacji komunikat w Ustawieniach znika po ~300 ms (q() nadpisuje note), ikona tylko zmienia kolor, a dziennik dostepu nie zapisuje nic o synchronizacji - udana i nieudana wysylka wygladaja dla wlasciciela identycznie. Qz3/Qz4 zostawiaja trwaly slad: w localStorage ostatni blad (vilda-sync-last-error-v1) i czas ostatniej udanej wysylki z tego urzadzenia (vilda-sync-last-push-ok-v1), a w dzienniku dostepu wpisy sync.error / sync.push.ok (kod, status HTTP, operacja - bez tresci pacjenta). Udana wysylka nie kasuje bledu, tylko dopisuje resolvedAt. Zdarzenia operation "full" sa pomijane przy bledzie: wewnetrzne pull/push zawsze zglaszaja swoj blad wczesniej (syncFull emituje go drugi raz). Zero zmian w logice synchronizacji, scalania i zapisu. */var Qz0="vilda-sync-last-error-v1",Qz1="vilda-sync-last-push-ok-v1";function Qz5(){try{var e=s(),u=e&&typeof e.getCurrentUser=="function"?e.getCurrentUser():null;return u&&u.userId?":"+String(u.userId).slice(0,64):""}catch{return""}}function Qz2(t,r){try{var e=s();if(!e||typeof e.isUnlocked!="function"||!e.isUnlocked())return;var i=n.VildaAuditLog;i&&typeof i.log=="function"&&i.log(t,r||{})}catch{}}// A receipt is compared with the exact error that preceded this read. Keeping it
// separate from the error lets a later failure in another tab always stay visible.
var pullErrorScopes=new WeakMap(), resolvedPullResults=new WeakSet();
function beginPullDiagnostic(check) {
  try {
    var owner=Qz5(), store=n.localStorage;
    if (!owner || !store) return;
    var errorKey=Qz0+owner, previous=store.getItem(errorKey);
    return function(slotId,event) {
      try {
        check();
        if (!slotId || owner!==Qz5()) return;
        var scopeKey="vilda-sync-pull-error"+owner+":"+slotId;
        if (event.error) { pullErrorScopes.set(event.error,scopeKey); return; }
        var result=event.result;
        if (!result || !result.etag || !["merged","up-to-date"].includes(result.action) ||
            !previous || previous!==store.getItem(errorKey)) return;
        var error=JSON.parse(previous);
        if (error.operation!=="pull" || !error.ts) return;
        if (error.pullId && store.getItem(scopeKey)!==error.pullId) return;
        var key="vilda-sync-last-pull-ok-v1"+owner;
        var last=JSON.parse(store.getItem(key)||"null");
        if (!last || last.errorAt!==error.ts || last.pullId!==error.pullId) {
          store.setItem(key,JSON.stringify({errorAt:error.ts,pullId:error.pullId,at:new Date().toISOString()}));
        }
        if (error.pullId) resolvedPullResults.add(result);
      } catch {}
    };
  } catch {}
}
function Qz3(t,r){try{if(!t||t.operation==="full"||!n.localStorage)return;var e=t.error||t,i={ts:new Date().toISOString(),operation:t.operation||null,code:r||null,httpStatus:e&&typeof e.httpStatus=="number"?e.httpStatus:null,message:String(e&&e.message||"").slice(0,300)};var scopeKey=pullErrorScopes.get(e);
if (scopeKey && n.crypto && typeof n.crypto.randomUUID==="function") try {
  i.pullId=n.crypto.randomUUID(); n.localStorage.setItem(scopeKey,i.pullId);
} catch {}
n.localStorage.setItem(Qz0+Qz5(),JSON.stringify(i)),Qz2("sync.error",{code:i.code,httpStatus:i.httpStatus,operation:i.operation})}catch{}}function Qz4(t){try{if(!t||t.operation!=="push"&&t.operation!=="full"||!n.localStorage)return;var r=new Date().toISOString(),k=Qz5();n.localStorage.setItem(Qz1+k,r);var e;try{e=JSON.parse(n.localStorage.getItem(Qz0+k)||"null")}catch{e=null}if(e&&typeof e=="object"&&!e.resolvedAt&&(e.resolvedAt=r,n.localStorage.setItem(Qz0+k,JSON.stringify(e))),t.operation==="push"){var i=t.result||{},o=typeof i.bytes=="number"?i.bytes:typeof i.size=="number"?i.size:null;Qz2("sync.push.ok",{action:i.action||null,bytes:o})}}catch{}}function j(){var t=h();!t||R||(R=!0,typeof t.onSyncStart=="function"&&t.onSyncStart(function(){v({state:"syncing"})}),typeof t.onSyncComplete=="function"&&t.onSyncComplete(function(r){if(WorkspaceIntegrationComplete(r))return;if(r?.operation==="pull"){resumeEpochWriteAfterPull();resumeSessionWindows();}acceptBillingWrite(r);D(),!billingWritesPaused()&&Qz4(r),v({state:"ok",result:r,ts:Date.now(),...(resolvedPullResults.has(r&&r.result)?{resolvedPullError:true}:{})});try{r&&r.operation==="pull"&&r.result&&r.result.action==="merged"&&nt()}catch{}try{r&&(r.operation==="push"||r.operation==="full")?Qw5=!1:r&&r.operation==="pull"&&Qw5&&!N&&!c&&!billingWritesPaused()&&(Qw5=!1,I(1500))}catch{}}),typeof t.onSyncError=="function"&&t.onSyncError(function(r){if(WorkspaceIntegrationFailed(r))return;var e=Mt(r),i=kt(r);/* P-SESJA-ZAPISU: synchronizacja przerwana blokada sejfu albo zmiana konta (SESSION_CHANGED) nalezala do poprzedniej sesji — bez wpisu ostatniego bledu i dziennika w biezacym koncie i bez stanu „blad”. */if(e==="SESSION_CHANGED")return;if(e==="PRO_REQUIRED"&&(r.operation==="push"||r.operation==="full"))pauseBillingWrites();Qz3(r,e);e==="RATE_LIMITED"?(ht(),c=!0,clearTimeout(d),d=null,Qw6=0,Qw8=0,clearTimeout(X),X=setTimeout(function(){c=!1,D(),v({state:"idle"}),U()},Q)):e==="WIPE_GUARD"?(clearTimeout(d),d=null,Qw6=0,Qw8=0,n.setTimeout(function(){U()},800)):e==="STALE_DEVICE_GUARD"?S():e&&vt.indexOf(e)!==-1&&(c=!0,clearTimeout(d),d=null,Qw6=0,Qw8=0);var detail={state:"error",message:i,code:e,operation:r.operation,ts:Date.now()};if(r.epochWriteAttempt)Object.defineProperty(detail,"epochWriteAttempt",{value:r.epochWriteAttempt});v(detail)}))}/* Resume only a previously used library. The nonsecret presence flag is a
 * discovery hint; the protected backend and the library session still authorize I/O. */
function TLibResumeStored() {
  if (!f()) return;
  var vault=s(), user;
  try {
    if (!vault || !vault.isUnlocked() || typeof vault.getCurrentUser!=="function") return;
    user=vault.getCurrentUser();
    if (!user || !user.userId || !n.localStorage || n.localStorage.getItem("vilda-care-template-library-present-v1:"+user.userId)!=="1") return;
  } catch { return; }
  var plans=n.VildaCarePlans;
  if (!plans || typeof plans.ensureTemplateLibrary!=="function") return;
  Promise.resolve().then(function () { return plans.ensureTemplateLibrary({ui:false}); }).then(function () {
    var current=s(), owner=current&&typeof current.getCurrentUser==="function"?current.getCurrentUser():null;
    if (current!==vault || !current.isUnlocked() || !owner || owner.userId!==user.userId || !f()) return;
    var sync=h();
    if (sync && typeof sync.activateTemplateLibrarySync==="function" && typeof sync.syncTemplateLibrary==="function") {
      sync.activateTemplateLibrarySync();
      return sync.syncTemplateLibrary();
    }
  }).catch(function () {});
}

function G(){var t=s();if(!t||F)return;F=!0;function r(){DirectDeltaGeneration++;return WorkspaceIntegrationStart(t, function () {TLibResumeStored();c=!1,It(),Ct(),Nt(),Tt(),Ot(),ct();resumeSessionChanges(3000);var e=h();if(e){if(!PatientClinicalLegacyAllowed("startup"))return;if(typeof t.isCloudOnlyMode=="function"&&t.isCloudOnlyMode()){if(T()&&_()){Y=!0;return}J();return}T()||(Qn1(),setTimeout(function(){try{if(!PatientClinicalLegacyAllowed("startup"))return;if(!c){if(Qd2())return;var i=y();if(i>0){n.setTimeout(function(){D(),U()},i+1200);return}var o=!1;try{o=!!(n.sessionStorage&&n.sessionStorage.getItem(q))}catch{}if(o){f()&&typeof e.syncFull=="function"&&Qn3(initialAccountSync(e)).catch(function(){});return}var u=!1;try{u=!!(n.sessionStorage&&n.sessionStorage.getItem("vilda-probe-done-v1"))}catch{}if(u||typeof e.probeNewDevice!="function"||!Bsz_dozwolony()){f()&&typeof e.syncFull=="function"&&Qn3(initialAccountSync(e)).catch(function(){});return}Qn3(e.probeNewDevice().then(function(a){if(!PatientClinicalLegacyAllowed("startup-probe"))return;if(!c)if(a&&a.isNewDevice){try{typeof n.document<"u"&&n.document.dispatchEvent(new CustomEvent("vilda:new-device-restore-available",{detail:{lastModified:a.lastModified||null},bubbles:!1}))}catch{}}else{if(!(a&&a.inconclusive))try{n.sessionStorage&&n.sessionStorage.setItem("vilda-probe-done-v1","1")}catch{}f()&&!c&&typeof e.syncFull=="function"&&Qn3(initialAccountSync(e)).catch(function(){})}})).catch(function(){if(!PatientClinicalLegacyAllowed("startup-probe"))return;f()&&!c&&typeof e.syncFull=="function"&&Qn3(initialAccountSync(e)).catch(function(){})})}}finally{Qn2()}},lt))}});}watchSuspendedChanges(t);typeof t.onUnlock=="function"&&t.onUnlock(r);try{typeof t.isUnlocked=="function"&&t.isUnlocked()&&r()}catch{}typeof t.onPatientSaved=="function"&&t.onPatientSaved(function(e){f()&&(c||(planClinicalSave({delay:w}),gt(e)))}),typeof t.onPatientDeleted=="function"&&t.onPatientDeleted(function(e){f()&&(c||(planClinicalSave({immediate:!0}),At(e)))}),typeof t.onPasskeyChanged=="function"&&t.onPasskeyChanged(function(){f()&&(c||m({delay:$}))}),typeof t.onCredentialChanged=="function"&&t.onCredentialChanged(function(Gs0){Gs0&&Gs0.action==="password-changed-remotely"||f()&&(c||m({immediate:!0,fast:!0}))}),typeof t.onPreferenceChanged=="function"&&t.onPreferenceChanged(function(){f()&&(c||m({delay:w}))}),typeof t.onNoteChanged=="function"&&t.onNoteChanged(function(e){if(f()&&!c){var i=e&&e.action==="delete"?$:w;m({delay:i,fast:!0}),Qv0(e),Qv1(e)}}),typeof t.onPatientNoteChanged=="function"&&t.onPatientNoteChanged(function(e){f()&&(c||(e&&typeof e.action=="string"&&e.action.indexOf("merge")===0||planClinicalSave({immediate:!0}),Bt(e),Ut(e)))}),typeof t.onPatientListChanged=="function"&&t.onPatientListChanged(function(e){f()&&(c||e&&e.action==="merge"||planClinicalSave({delay:w}))}),typeof t.onLock=="function"&&t.onLock(function(){DirectDeltaGeneration++;cancelEpochWrite();scheduledWriteSession=null;W=false;if(refusedWriteSession){refusedWriteSession=null;Qw5=false;}clearTimeout(d),d=null,Qw6=0,Qw8=0,ut()})}function at(){n.document?.addEventListener?.("vildaProAccessChanged",retryVerifiedRenewal);j(),G(),typeof n.document<"u"&&n.document.addEventListener("vilda:auth-loaded",function(){G(),j(),TLibResumeStored()});var t=0,r=setInterval(function(){G(),j(),(F&&R||++t>=30)&&clearInterval(r)},100)}typeof n.document<"u"&&(n.document.readyState==="loading"?n.document.addEventListener("DOMContentLoaded",at):at());var ft="https://vilda-sync.maciej-4b9.workers.dev";function A(){try{return String(n.VILDA_SYNC_WORKER_URL||ft).replace(/\/$/,"")}catch{return ft}}/* P-SYNC-WLASCICIEL (uwaga recenzji galezi 44ba49f7, U2): Chromium ogranicza LACZNY rozmiar cial beaconow i zadan keepalive w locie (64 KiB). Po „Scal pacjentow” X -> Y delta karty Y (gt, onPatientSaved) i delta nagrobka X, ktora niesie te sama karte Y (Bsw_deltaNagrobka w sejfie, onPatientDeleted -> At), ida prawie razem; przy delcie Y ok. 30-60 tys. znakow drugi sendBeacon zwracal false i delta przepadala bez sladu (nagrobek X nie dochodzil na zywo, zapis z otwartej karty X na innym urzadzeniu wskrzeszal duplikat). Bsb_wyslij: gdy sendBeacon zwroci false albo rzuci, ta sama delta (to samo cialo, ten sam adres) idzie zwyklym fetch bez keepalive, wiec bez tego limitu - strona zyje, bo to chwila zaraz po zapisie albo usunieciu. Wszystkie szesc rodzajow zmian korzysta z tego samego fallbacku. Id zdarzenia jest w szyfrogramie i w zadaniu /events. *//* P-SYNC-NADAWCA-WPIECIA (E2-PR4e1): przy wlaczonym dzienniku zdarzen (VildaSync.isEventLogEnabled() === true) zmiane wysyla kolejka sejfu — szesc sciezek delty beaconem (gt, At, Bt, Ut, Qv0, Qv1) wola zamiast tego VildaSync.scheduleFlush() (w ramce ping do okna nadrzednego), a ramka WebSocket idzie do VildaSync.applyRealtimeFrame (wlasne zdarzenia, kursor). Pelna wysylka jest planowana niezaleznie. Bez dziennika szybka wysylka wymaga obslugi /events; odbior uzywa uwierzytelnionego odczytu konta. */function Bwp_dziennik(){try{var t=n.VildaSync;return!!t&&typeof t.isEventLogEnabled=="function"&&t.isEventLogEnabled()===!0}catch{return!1}}function Bwp_zamiastDelty(){if(!Bwp_dziennik())return!1;if(billingWritesPaused())return!0;try{typeof n.VildaSync.scheduleFlush=="function"&&n.VildaSync.scheduleFlush()}catch{}return!0}function Bsb_wyslij(u,l,current){if(current&&!current()||!PatientClinicalLegacyAllowed("direct-delta"))return!1;var ok=!1;try{ok=n.navigator.sendBeacon(u,l)===!0}catch{}if(ok||typeof n.fetch!="function")return ok;if(current&&!current()||!PatientClinicalLegacyAllowed("direct-delta"))return!1;try{Promise.resolve(n.fetch(u,{method:"POST",body:l,mode:"no-cors",credentials:"omit"})).catch(function(){})}catch{}return!1}
function directEventsAllowed() {
  try { return n.localStorage?.getItem('vilda-event-log-v1') !== '0'; } catch { return false; }
}
async function publishDirectEvent(material, envelope, current) {
  if (!current() || !PatientClinicalLegacyAllowed('direct-delta') || !f() || billingWritesPaused()) return false;
  const sync = h();
  let api;
  if (directEventsAllowed() && typeof sync?.detectApi === 'function') {
    try { api = await sync.detectApi(); } catch { /* Full publication remains available. */ }
  }
  if (!current() || !PatientClinicalLegacyAllowed('direct-delta') || !f() || billingWritesPaused()) return false;
  // /delta assigns its own ID after encryption. Only /events retains the
  // sender's authenticated ID. A client or server without that contract
  // announces its changes through the normal, account-bound full checkpoint.
  if (!directEventsAllowed() || !api?.features?.includes('events') ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(envelope?.eid)) {
    I(3000);
    return false;
  }
  const event = {eid:envelope.eid, iv:envelope.iv, data:envelope.data};
  const text = JSON.stringify({token:material.authToken, events:[event]});
  const body = typeof n.Blob === 'function' ? new n.Blob([text],{type:'text/plain'}) : text;
  return Bsb_wyslij(A() + '/v1/slots/' + material.slotId + '/events', body, current);
}
function Bt(t){try{if(Bwp_zamiastDelty())return;if(!PatientClinicalLegacyAllowed("direct-delta"))return;if(!f()||c||y()>0||!t||t.action==="delete")return;var r=t.id;if(!r||typeof n.navigator>"u"||typeof n.navigator.sendBeacon!="function")return;var e=s();if(!e||typeof e.buildNoteDelta!="function"||typeof e.getSyncMaterial!="function")return;var current=DirectDeltaSession(e);Promise.resolve(e.getSyncMaterial()).then(function(i){if(!current()||!PatientClinicalLegacyAllowed("direct-delta"))return;if(!(!i||!i.slotId||!i.authToken))return Promise.resolve(e.buildNoteDelta(r)).then(function(o){if(!current()||!PatientClinicalLegacyAllowed("direct-delta"))return;if(!(!o||!o.iv||!o.data)){return publishDirectEvent(i,o,current);}})}).catch(function(){})}catch{}}function Ut(t){try{if(Bwp_zamiastDelty())return;if(!PatientClinicalLegacyAllowed("direct-delta"))return;if(!f()||c||y()>0||!t||t.action!=="delete")return;var r=t.id;if(!r||typeof n.navigator>"u"||typeof n.navigator.sendBeacon!="function")return;var e=s();if(!e||typeof e.buildNoteTombstoneDelta!="function"||typeof e.getSyncMaterial!="function")return;var current=DirectDeltaSession(e);Promise.resolve(e.getSyncMaterial()).then(function(i){if(!current()||!PatientClinicalLegacyAllowed("direct-delta"))return;if(!(!i||!i.slotId||!i.authToken))return Promise.resolve(e.buildNoteTombstoneDelta(r,t.deletedAtISO)).then(function(o){if(!current()||!PatientClinicalLegacyAllowed("direct-delta"))return;if(!(!o||!o.iv||!o.data)){return publishDirectEvent(i,o,current);}})}).catch(function(){})}catch{}}function At(t){try{if(Bwp_zamiastDelty())return;if(!PatientClinicalLegacyAllowed("direct-delta"))return;if(!f()||c||y()>0)return;var r=t&&t.patientId;if(!r||typeof n.navigator>"u"||typeof n.navigator.sendBeacon!="function")return;var e=s();if(!e||typeof e.buildTombstoneDelta!="function"||typeof e.getSyncMaterial!="function")return;var current=DirectDeltaSession(e);Promise.resolve(e.getSyncMaterial()).then(function(i){if(!current()||!PatientClinicalLegacyAllowed("direct-delta"))return;if(!(!i||!i.slotId||!i.authToken))return Promise.resolve(e.buildTombstoneDelta(r,t&&t.deletedAtISO)).then(function(o){if(!current()||!PatientClinicalLegacyAllowed("direct-delta"))return;if(!(!o||!o.iv||!o.data)){return publishDirectEvent(i,o,current);}})}).catch(function(){})}catch{}}function gt(t){try{if(Bwp_zamiastDelty())return;if(!PatientClinicalLegacyAllowed("direct-delta"))return;if(!f()||c||y()>0)return;var r=t&&t.patientId;if(!r||typeof n.navigator>"u"||typeof n.navigator.sendBeacon!="function")return;var e=s();if(!e||typeof e.buildPatientDelta!="function"||typeof e.getSyncMaterial!="function")return;var current=DirectDeltaSession(e);Promise.resolve(e.getSyncMaterial()).then(function(i){if(!current()||!PatientClinicalLegacyAllowed("direct-delta"))return;if(!(!i||!i.slotId||!i.authToken))return Promise.resolve(e.buildPatientDelta(r)).then(function(o){if(!current()||!PatientClinicalLegacyAllowed("direct-delta"))return;if(!(!o||!o.iv||!o.data)&&!(o.data.length>6e4)){return publishDirectEvent(i,o,current);}})}).catch(function(){})}catch{}}function Qv0(t){try{if(Bwp_zamiastDelty())return;if(!PatientClinicalLegacyAllowed("direct-delta"))return;if(!f()||c||y()>0||!t||t.action==="delete")return;var r=t.id;if(!r||typeof n.navigator>"u"||typeof n.navigator.sendBeacon!="function")return;var e=s();if(!e||typeof e.buildLibraryNoteDelta!="function"||typeof e.getSyncMaterial!="function")return;var current=DirectDeltaSession(e);Promise.resolve(e.getSyncMaterial()).then(function(i){if(!current()||!PatientClinicalLegacyAllowed("direct-delta"))return;if(!(!i||!i.slotId||!i.authToken))return Promise.resolve(e.buildLibraryNoteDelta(r)).then(function(o){if(!current()||!PatientClinicalLegacyAllowed("direct-delta"))return;if(!(!o||!o.iv||!o.data)&&!(o.data.length>6e4)){return publishDirectEvent(i,o,current);}})}).catch(function(){})}catch{}}function Qv1(t){try{if(Bwp_zamiastDelty())return;if(!PatientClinicalLegacyAllowed("direct-delta"))return;if(!f()||c||y()>0||!t||t.action!=="delete")return;var r=t.id;if(!r||typeof n.navigator>"u"||typeof n.navigator.sendBeacon!="function")return;var e=s();if(!e||typeof e.buildLibraryNoteTombstoneDelta!="function"||typeof e.getSyncMaterial!="function")return;var current=DirectDeltaSession(e);Promise.resolve(e.getSyncMaterial()).then(function(i){if(!current()||!PatientClinicalLegacyAllowed("direct-delta"))return;if(!(!i||!i.slotId||!i.authToken))return Promise.resolve(e.buildLibraryNoteTombstoneDelta(r,t.deletedAtISO)).then(function(o){if(!current()||!PatientClinicalLegacyAllowed("direct-delta"))return;if(!(!o||!o.iv||!o.data)&&!(o.data.length>6e4)){return publishDirectEvent(i,o,current);}})}).catch(function(){})}catch{}}function Ft(payload, frame) {
  if (!payload || !PatientClinicalLegacyAllowed('apply-sync-delta')) return;
  const vault = s(), sync = h();
  if (!vault?.isUnlocked?.() || !sync) return;
  // Older receivers were handed just a ciphertext. Only the journal can
  // establish which account, event and sequence a realtime frame belongs to.
  if (!frame || typeof frame !== 'object' || !Bwp_dziennik() || typeof sync.applyRealtimeFrame !== 'function') {
    S();
    return;
  }
  const current = DirectDeltaSession(vault);
  Promise.resolve(sync.applyRealtimeFrame(frame)).then(result => {
    if (!current() || !PatientClinicalLegacyAllowed('apply-sync-delta')) return;
    if (result?.ok && result.zmiana === true) nt();
    else if (!result?.ok) S();
  }).catch(() => { /* An interrupted session resumes on its own next pull. */ });
}
/* P-KONTO-BEZ-SERWERA (2026-10-19, decyzja wlasciciela): konto zalozone w kreatorze z odpowiedzia „Nie, tylko to urzadzenie” samo z siebie nie laczy sie z serwerem synchronizacji: bez sondy nowego urzadzenia (/status), bez sprawdzania okresu probnego (/trial) i uprawnien PRO (/entitlement). Dotad wszystkie trzy szly z slotId i tokenem zaraz po createUser, jeszcze przed odpowiedzia w kroku 3. Znacznik vilda-server-deferred-v1:<userId> stawia createUser({deferServerContact:true}) przed onUnlock. Zdejmuje go na stale wlaczona synchronizacja albo slad PRO na urzadzeniu (token, wskazowka, plan po aktywacji w Subskrypcji). Konta bez znacznika (istniejace, logowanie QR i kodem, kopia .wiw) dzialaja jak dotad. */function Bsz_dozwolony(){try{var t=s(),r=t&&typeof t.getCurrentUser=="function"?t.getCurrentUser():null,e=r&&r.userId;if(!e||!n.localStorage)return!0;var i=Bsz_P+e;if(!n.localStorage.getItem(i))return!0;if(f()||n.localStorage.getItem("vilda-pro-token-v1:"+e)||n.localStorage.getItem("vilda-pro-ui-hint-v1:"+e)||n.localStorage.getItem("vilda-pro-plan-v1:"+e)){n.localStorage.removeItem(i);return!0}return!1}catch{return!0}}
// P-KOPIA-DO-POTWIERDZENIA. What the server has acknowledged for this account in
// this browser: c - last confirmed upload, d - oldest change not confirmed yet,
// l - number of the newest change, s - newest change number covered by a confirmed
// upload, k - the same for a backup file, r - upload refused (no PRO). Only times and numbers are stored. A read
// never counts as a confirmation. One-time and cloud-only sessions store nothing.
const cloudCopyGraceMs = 15 * 60000;
function cloudCopyKey() {
  const vault = n.VildaVault;
  if (!vault?.isUnlocked?.() || vault.isEphemeralMode?.() === true || vault.isCloudOnlyMode?.() === true) return null;
  const userId = vault.getCurrentUser?.()?.userId;
  return userId ? 'vilda-cloud-copy-v1:' + userId : null;
}
function readCloudCopy(key) {
  try {
    const saved = JSON.parse(n.localStorage.getItem(key)), copy = {};
    for (const field of ['c','d','l','s','k','r']) if (Number.isSafeInteger(saved?.[field]) && saved[field] > 0) copy[field] = saved[field];
    return copy;
  } catch { return {}; }
}
function writeCloudCopy(key, copy) {
  try { n.localStorage.setItem(key, JSON.stringify(copy)); return; } catch { /* Fall through: an old confirmation must not outlive a change we could not record. */ }
  try { n.localStorage.removeItem(key); } catch { /* No storage: the state stays unconfirmed. */ }
}
function noteUnsentChange() {
  // The protected workspace has its own transport and no .wiw copies.
  if (!f() || WorkspaceIntegrationProtected() || PatientClinicalRouteFailure('sync-push')) return;
  const key = cloudCopyKey();
  if (!key) return;
  const copy = readCloudCopy(key);
  // Always grows, also within one millisecond, after a clock change or a reset.
  copy.l = Math.max(Date.now(), (copy.l || 0) + 1);
  if (!copy.d) copy.d = Date.now();
  writeCloudCopy(key, copy);
}
// Local changes are noted in m() and planClinicalSave(); a repeated upload is not a
// change. While sending is suspended (rate limit, rejected credentials) neither
// function runs, so note the change here.
function planOneTimeChange() {
  if (c) noteUnsentChange();
  // A one-time login does not turn the browser-wide switch on, so the usual handlers stay idle.
  else if (!f() && sendingAllowed()) I(3000);
}
// A change of the session that the vault does not announce.
function planSessionChange() {
  if (!c && f()) planClinicalSave({delay:w});
  else planOneTimeChange();
}
function watchSuspendedChanges(vault) {
  const changed = event => {
    if (!String(event?.action || '').startsWith('merge')) planOneTimeChange();
  };
  for (const name of ['onPatientSaved','onPatientDeleted','onPatientNoteChanged','onNoteChanged','onPatientListChanged']) vault[name]?.(changed);
}
// A one-time login: the vault may have sent the change itself before the planned upload.
function sessionUploadDone() {
  if (serverClosedHere()) return true;
  try { return !f() && b() && sendsSessionChanges() && n.VildaSession.hasUnsentChanges() === false; } catch { return false; }
}
// Pages marked vilda-sync-on-demand reach the server only while such a session has PRO or
// still sends what it saved with PRO. Without that nothing is planned there.
function serverClosedHere() {
  try { return !!n.document.querySelector('meta[name="vilda-sync-on-demand"]') && !sendsSessionChanges(); } catch { return false; }
}
function sendsSessionChanges() {
  try { return n.VildaSession.sendsSessionChanges() === true; } catch { return false; }
}
// A one-time login keeps the account only in this tab. It reads the server regardless of the
// browser-wide switch, so with PRO its changes are sent the same way.
function sendingAllowed() { return f() || b() && sendsSessionChanges(); }
// A change made just before the plan was confirmed waits on the slower schedule, or on none.
function sendAfterPlanConfirmed() {
  try { if (!H && !epochWrite && Qw8 === 0 && n.VildaSession.hasUnsentChanges() === true) I(3000); } catch { /* No session bridge. */ }
}
// Resumes a change that is still unconfirmed: after a reload, a late start or a finished download.
function resumeSessionChanges(delay) {
  try {
    if (n.VildaSession.hasUnsentChanges() !== true) return;
    resumeEpochWriteAfterPull();
    // A refused download clears the timer of a waiting upload, but not its flag.
    if (N && d === null) N = false;
    if (epochWrite && epochWrite.timer === null && epochWriteCurrent(epochWrite) && !epochWrite.waitForRead && !epochWrite.needsAction) armEpochWrite(epochWrite, delay || 1500);
    if (!N && !H && !epochWrite && !c && !billingWritesPaused()) I(delay || 1500);
  } catch { /* The page has no session bridge. */ }
}
// Panels have no timer of their own. A download in the main page shows that the server answers again.
function resumeSessionWindows() {
  resumeSessionChanges();
  if (n.parent !== n) return;
  try {
    for (const win of n.VildaSession.getUnsentWindows()) if (win !== n) win.VildaSyncIntegration?.resumeSessionChanges?.();
  } catch { /* A panel is being replaced. */ }
}
function noteCloudRefusal() {
  const key = cloudCopyKey();
  if (key) writeCloudCopy(key, Object.assign(readCloudCopy(key), {r:Date.now()}));
}
function forgetCloudCopy() {
  const key = cloudCopyKey();
  try { if (key) n.localStorage.removeItem(key); } catch { /* No storage. */ }
}
// The switch is shared by every account in this browser, and changes made while it
// is off are not noted, so no account may keep an old confirmation.
function forgetAllCloudCopies() {
  try {
    const keys = [];
    for (let i = 0; i < n.localStorage.length; i++) keys.push(n.localStorage.key(i));
    for (const key of keys) if (String(key).startsWith('vilda-cloud-copy-v1:')) n.localStorage.removeItem(key);
  } catch { /* No storage. */ }
}
// Like an upload, a backup file covers only the changes noted before it started.
function beginFileCopy() {
  const key = cloudCopyKey(), covered = key ? readCloudCopy(key).l || 0 : 0;
  return () => {
    if (!covered || cloudCopyKey() !== key) return;
    const copy = readCloudCopy(key);
    if (!copy.l) return;
    copy.k = Math.max(copy.k || 0, covered);
    writeCloudCopy(key, copy);
  };
}
// The upload reads the account after this call, so it covers every change noted
// before it. A change made during the upload stays unconfirmed.
function beginCloudCopy() {
  const key = cloudCopyKey(), started = Date.now(), covered = key ? readCloudCopy(key).l || 0 : 0;
  return () => {
    if (!key || !f() || cloudCopyKey() !== key) return;
    const copy = readCloudCopy(key);
    copy.c = Date.now(); delete copy.r;
    // Uploads can overlap: an older one finishing late must not undo a newer one.
    copy.s = Math.max(copy.s || 0, covered);
    if ((copy.l || 0) <= copy.s) delete copy.d; else copy.d = Math.max(copy.d || started, started);
    writeCloudCopy(key, copy);
  };
}
// confirmed: nothing waits; waiting: a change is younger than the grace period;
// missing: no confirmation, a refusal, or a change waiting too long.
function cloudCopyStatus() {
  const key = f() ? cloudCopyKey() : null;
  if (!key) return null;
  const copy = readCloudCopy(key), age = Date.now() - copy.d;
  const refused = !!copy.r || billingWritesPaused();
  const status = {state:'confirmed', refused, retryInMs:null, uncopied:(copy.l || 0) > Math.max(copy.s || 0, copy.k || 0),
    confirmedAtISO:copy.c ? new Date(copy.c).toISOString() : null, unsentSinceISO:copy.d ? new Date(copy.d).toISOString() : null};
  if (!copy.c || refused || (copy.d && !(age >= 0 && age < cloudCopyGraceMs))) status.state = 'missing';
  else if (copy.d) { status.state = 'waiting'; status.retryInMs = cloudCopyGraceMs - age; }
  return status;
}
// A declined publication may leave the working copy only in this tab. The
// warning and its account fence stay in RAM. Download requires an explicit click.
let cloudWarning = null;
const cloudWarningVaults = new WeakSet();
function clearCloudWarning() {
  if (!cloudWarning) return;
  n.removeEventListener('beforeunload', warnBeforeCloudExit);
  n.removeEventListener('pagehide', cloudPageHidden);
  cloudWarning.panel.remove();
  cloudWarning = null;
}
function cloudPageHidden(event) { if (!event.persisted) clearCloudWarning(); }
function currentCloudWarning(state) {
  if (!state || state !== cloudWarning) return false;
  try {
    if (state.vault === n.VildaVault && state.vault.isUnlocked() && state.vault.assertSyncOperationSession(state.session)) return true;
  } catch { /* The vault changed before the download or acknowledgement. */ }
  clearCloudWarning();
  return false;
}
function warnBeforeCloudExit(event) {
  if (currentCloudWarning(cloudWarning)) { event.preventDefault(); event.returnValue = ''; }
}
function beginCloudPublication() {
  const confirmLocalCopy = beginCloudCopy(), confirmSession = n.VildaSession?.beginSending?.(), state = cloudWarning;
  const confirmCloudCopy = () => { confirmLocalCopy(); confirmSession?.(); };
  if (!currentCloudWarning(state)) return confirmCloudCopy;
  const revision = state.revision;
  return () => {
    confirmCloudCopy();
    if (currentCloudWarning(state) && state.revision === revision) clearCloudWarning();
  };
}
function watchCloudWarning(vault) {
  if (cloudWarningVaults.has(vault)) return;
  cloudWarningVaults.add(vault);
  const changed = () => { if (currentCloudWarning(cloudWarning)) cloudWarning.revision++; };
  for (const event of ['onPatientSaved','onPatientDeleted','onPatientDirectoryChanged','onPatientNoteChanged',
    'onNoteChanged','onPatientListChanged','onPreferenceChanged','onCredentialChanged','onPasskeyChanged']) vault[event]?.(changed);
  vault.onLock?.(clearCloudWarning);
}
function warnCloudPublicationRefused() {
  noteCloudRefusal();
  if (pauseBillingWrites()) v({state:'error',code:'PRO_REQUIRED',message:'Chmura nie przyjęła zmian. Po odnowieniu planu PRO ponów synchronizację.'});
  const vault = n.VildaVault;
  if (!vault?.isUnlocked() || !vault.isCloudOnlyAdapterActive?.()) return false;
  if (currentCloudWarning(cloudWarning)) { cloudWarning.revision++; return true; }
  let doc = n.document;
  try { if (n.top?.document.body) doc = n.top.document; } catch { /* Use the source window. */ }
  if (!doc?.body || typeof vault.captureSyncOperationSession !== 'function') return false;
  const panel = doc.createElement('section'), message = doc.createElement('p'), button = doc.createElement('button');
  const status = doc.createElement('p');
  panel.className = 'vilda-cloud-publication-warning';
  panel.setAttribute('aria-label','Zapis w chmurze');
  message.setAttribute('role','alert');
  message.textContent = 'Chmura nie przyjęła zmian po wygaśnięciu PRO. Przed zamknięciem karty lub zablokowaniem sejfu pobierz zaszyfrowaną kopię danych z tej sesji. Wybierz bezpieczne miejsce na plik.';
  button.type = 'button'; button.className = 'vilda-auth-btn'; button.textContent = 'Pobierz zaszyfrowaną kopię';
  status.setAttribute('role','status');
  panel.append(message,button,status);
  const state = {vault,session:vault.captureSyncOperationSession(),panel,revision:0};
  cloudWarning = state;
  watchCloudWarning(vault);
  n.addEventListener('beforeunload', warnBeforeCloudExit);
  n.addEventListener('pagehide', cloudPageHidden);
  // Nagłówek mierzy swoją wysokość dla menu, paneli i bazy pacjentów, więc pasek w nim niczego nie zasłania.
  const header = doc.querySelector('body > header');
  (header?.getClientRects().length ? header : doc.body).appendChild(panel);
  button.addEventListener('click',async () => {
    if (!currentCloudWarning(state) || button.disabled) return;
    button.disabled = true; status.textContent = 'Przygotowywanie kopii…';
    try {
      const envelope = await vault.exportVaultBackup();
      if (!currentCloudWarning(state)) return;
      const link = doc.createElement('a'), url = n.URL.createObjectURL(new n.Blob([JSON.stringify(envelope)],{type:'application/octet-stream'}));
      try {
        const now = new Date();
        const localDay = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0,10);
        link.href = url; link.download = 'kopia_sesji_' + localDay + '.wiw';
        doc.body.appendChild(link); link.click();
        status.textContent = 'Sprawdź, czy plik został pobrany. Po kolejnych zmianach pobierz nową kopię.';
      } finally { link.remove(); n.setTimeout(() => n.URL.revokeObjectURL(url), 30000); }
    } catch { if (currentCloudWarning(state)) status.textContent = 'Nie udało się przygotować kopii. Pozostaw tę kartę otwartą i spróbuj ponownie.'; }
    finally { button.disabled = false; }
  });
  return true;
}
n.VildaSyncIntegration={__vildaSyncIntegration:!0,automaticPublicationPaused:billingWritesPaused,warnCloudPublicationRefused,beginCloudPublication,resumeSessionChanges:()=>resumeSessionChanges(),sendWaitingChanges:()=>{if(personalEpochVault())I(2000)},planSessionChange,getCloudCopyStatus:cloudCopyStatus,beginFileCopy,forgetCloudCopy,beginPullDiagnostic,serverContactAllowed:Bsz_dozwolony,isSyncEnabled:f,setSyncEnabled:mt,forcePullForCloudOnly:K,pullNow:S,applyDelta:Ft,isStartupSyncInProgress:Qn4,pullForNewDevice:Qd0}})(typeof window<"u"?window:null);
