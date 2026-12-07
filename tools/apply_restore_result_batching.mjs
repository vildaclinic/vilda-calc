/** Reproduce the presentation-only restoration extension of audyt 26fb0b34.
 * No medical formula, model assignment or history synchronization is removed.
 * Exact, unique anchors fail closed when upstream changes. Every newly added
 * helper is readable here and in its deployment artifact; no minifier needed.
 * Run: node tools/apply_restore_result_batching.mjs [--check]
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const patches = [
  {
    "file": "vilda_html.js",
    "label": "Readable synchronous result batch API",
    "before": "const S={version:A,escapeHtml:c",
    "after": "\n/* P-ODTWARZANIE-WYNIKOW: only explicit synchronous restoration scopes batch\n * presentation. Calculations, model commits, history pairing and autosave guards\n * keep their original order. Ordinary calls (including user edits) run at once.\n * A result callback includes HTML construction, DOM replacement and its bindings.\n * No timer, frame, Promise or stored patient payload can outlive the restore. */\nlet resultRefreshDepth = 0;\nlet resultRefreshFlushing = false;\nconst resultRefreshQueue = new Map();\nfunction refreshResult(key, callback, element) {\n  if (!resultRefreshDepth && !resultRefreshFlushing) return callback();\n  resultRefreshQueue.set(key, function () {\n    // A later synchronous restore may replace a result container altogether.\n    if (!element || element.isConnected !== false) return callback();\n  });\n}\nfunction flushResultRefreshes() {\n  resultRefreshFlushing = true;\n  let failed = false, firstError;\n  try {\n    while (resultRefreshQueue.size) {\n      const [key, callback] = resultRefreshQueue.entries().next().value;\n      resultRefreshQueue.delete(key);\n      try { callback(); }\n      catch (error) { if (!failed) { failed = true; firstError = error; } }\n    }\n  } finally { resultRefreshFlushing = false; }\n  // Independent result cards still finish if one renderer fails.\n  if (failed) throw firstError;\n}\nfunction withResultRefreshBatch(callback) {\n  resultRefreshDepth += 1;\n  let value, failed = false, originalError;\n  try { value = callback(); }\n  catch (error) { failed = true; originalError = error; }\n  finally { resultRefreshDepth -= 1; }\n  if (!resultRefreshDepth && !resultRefreshFlushing) {\n    try { flushResultRefreshes(); }\n    catch (error) { if (!failed) { failed = true; originalError = error; } }\n  }\n  // Preserve the restore's own exception; rendering must not mask it.\n  if (failed) throw originalError;\n  return value;\n}\nconst S={version:A,withResultRefreshBatch:withResultRefreshBatch,refreshResult:refreshResult,escapeHtml:c"
  },
  {
    "file": "vilda_persist_runtime.js",
    "label": "Scope shared restore including synchronous finalizers",
    "before": "function Ye(){/* P-POWLOKA-ID",
    "after": "function Ye(){\n  const html = window.VildaHtml;\n  return html && typeof html.withResultRefreshBatch === \"function\"\n    ? html.withResultRefreshBatch(restoreSharedStateImmediately)\n    : restoreSharedStateImmediately();\n}\nfunction restoreSharedStateImmediately(){/* P-POWLOKA-ID"
  },
  {
    "file": "vilda_data_import_export.js",
    "label": "Scope only main-session apply; normal loads retain immediate presentation",
    "before": "function Ft(e,t){const a=t&&typeof t==\"object\"?t:{},o=r.document||null",
    "after": "function Ft(e,t){\n  if (e && typeof e === \"object\" && !(t && t.isSessionRestore === true)) cancelPendingMainSessionRestore();\n  e=currentClcrForSessionRestore(e,t);\n  const html = r.VildaHtml;\n  return t && t.isSessionRestore === true && html && typeof html.withResultRefreshBatch === \"function\"\n    ? html.withResultRefreshBatch(function () { return applyLoadedDataImmediately(e,t); })\n    : applyLoadedDataImmediately(e,t);\n}\nfunction applyLoadedDataImmediately(e,t){const a=t&&typeof t==\"object\"?t:{},o=r.document||null"
  },
  {
    "file": "vilda_advanced_growth.js",
    "label": "Presentation helper with legacy immediate fallback",
    "before": "function br(e){",
    "after": "function refreshAdvancedResult(callback, element) {\n  const html = i.VildaHtml;\n  return html && typeof html.refreshResult === \"function\"\n    ? html.refreshResult(\"advanced-growth-result\", callback, element)\n    : callback();\n}\nfunction br(e){"
  },
  {
    "file": "vilda_advanced_growth.js",
    "label": "Final clear replaces any earlier queued result",
    "before": "if(!(!n||t.clearResults===!1))try{typeof t.clearHtml==\"function\"?t.clearHtml(n):pa(n)}catch(a){R(\"vilda_advanced_growth:lifecycle:clear-results\",a)}}",
    "after": "if(!(!n||t.clearResults===!1))refreshAdvancedResult(function(){try{typeof t.clearHtml==\"function\"?t.clearHtml(n):pa(n)}catch(a){R(\"vilda_advanced_growth:lifecycle:clear-results\",a)}},n)}"
  },
  {
    "file": "vilda_advanced_growth.js",
    "label": "Model commit stays immediate; whole presentation block is queued",
    "before": "if(ta(Mr,{global:n,updateStabilizationEligibility:typeof T==\"function\"?T:null,refreshEstimatedIntakeVisibility:typeof F==\"function\"?F:null}),r){let C=\"\";",
    "after": "ta(Mr,{global:n,updateStabilizationEligibility:typeof T==\"function\"?T:null,refreshEstimatedIntakeVisibility:typeof F==\"function\"?F:null});refreshAdvancedResult(function(){if(r){let C=\"\";"
  },
  {
    "file": "vilda_advanced_growth.js",
    "label": "Bindings/pulse are inside result callback; lifecycle remains immediate",
    "before": "Ie(r,\"danger\")):r.style.borderColor=\"var(--primary)\"}na({global:n,updateProfessionalSummary:!!r",
    "after": "Ie(r,\"danger\")):r.style.borderColor=\"var(--primary)\"}},r);na({global:n,updateProfessionalSummary:!!r"
  },
  {
    "file": "growth-basic-module.js",
    "label": "Basic presentation helper with legacy immediate fallback",
    "before": "function z(){const e=l(\"basicGrowthResults\");",
    "after": "function refreshBasicResult(callback, element) {\n  const html = window.VildaHtml;\n  return html && typeof html.refreshResult === \"function\"\n    ? html.refreshResult(\"basic-growth-result\", callback, element)\n    : callback();\n}\nfunction z(){const e=l(\"basicGrowthResults\");"
  },
  {
    "file": "growth-basic-module.js",
    "label": "Invalid age clears final view without stale queued child result",
    "before": "window.basicGrowthData=null,e&&(q(e),e.style.borderColor=\"\",e.style.fontSize=\"\"),W();return",
    "after": "window.basicGrowthData=null,refreshBasicResult(function(){e&&(q(e),e.style.borderColor=\"\",e.style.fontSize=\"\")},e),W();return"
  },
  {
    "file": "growth-basic-module.js",
    "label": "Basic model assignment remains immediate",
    "before": "if(window.basicGrowthData={measurements:s,growthVelocity:u,growthVelocityUsedLastYear:f,growthVelocityContext:p,growthVelocityGapM:A,tempo:Tm0,currentAgeMonths:n,currentHeight:r,currentWeight:i,sex:a,name:d||\"\",isLosingGrowth:L,isSlowVelocity:V},e){let w=\"\";",
    "after": "window.basicGrowthData={measurements:s,growthVelocity:u,growthVelocityUsedLastYear:f,growthVelocityContext:p,growthVelocityGapM:A,tempo:Tm0,currentAgeMonths:n,currentHeight:r,currentWeight:i,sex:a,name:d||\"\",isLosingGrowth:L,isSlowVelocity:V};refreshBasicResult(function(){if(e){let w=\"\";"
  },
  {
    "file": "growth-basic-module.js",
    "label": "Basic pulse belongs to rendered result; cross-sync remains immediate",
    "before": "else e.style.borderColor=\"var(--primary)\"}if(Z(),R())",
    "after": "else e.style.borderColor=\"var(--primary)\"}},e);if(Z(),R())"
  },
  {
    "file": "vilda_data_import_export.js",
    "label": "Readable narrowly scoped owner/auth restoration barrier",
    "before": "function Fe(e){const t=pe(e);if(Ke||!ge(t))return!1;Ke=!0;",
    "after": "/* P-ODTWARZANIE-WYNIKOW: a saved patient's full form must not restore\n * against a vault still being resumed by AuthUI. The examination carrier correctly\n * rejects a locked owner; reading it during that interval would erase the freshly\n * restored examination. Keep Ke=false so the existing pre-restore write barrier\n * also protects the complete session. No patient payload is captured here.\n * Once boot settles (including failure), the original restore rules apply. */\nlet pendingAuthMainSession = null;\nconst mainSessionBoundVaults = new WeakSet();\nfunction mainSessionPatientId() {\n  try {\n    if (r.sessionStorage && typeof r.sessionStorage.getItem === \"function\")\n      return r.sessionStorage.getItem(\"vildaCurrentPatientId\") || null;\n  } catch (_) { /* Keep the existing window fallback when storage is unavailable. */ }\n  return typeof r._vildaCurrentPatientId === \"string\" ? r._vildaCurrentPatientId || null : null;\n}\nfunction mainSessionPendingAuth() {\n  try {\n    const vault = r.VildaVault, auth = r.VildaAuthUI, patientId = mainSessionPatientId();\n    return patientId && vault && typeof vault.isUnlocked === \"function\"\n      && auth && typeof auth.isBootReady === \"function\"\n      && auth.isBootReady() === false\n      ? { patientId: patientId, vault: vault } : null;\n  } catch (_) { return null; }\n}\nfunction cancelPendingMainSessionRestore() {\n  const pending = pendingAuthMainSession;\n  if (!pending) return;\n  pendingAuthMainSession = null;\n  pending.cleanup.forEach(function (cleanup) { try { cleanup(); } catch (_) {} });\n  if (pending.frame !== null) {\n    try {\n      if (pending.usesFrame && typeof r.cancelAnimationFrame === \"function\") r.cancelAnimationFrame(pending.frame);\n      else if (!pending.usesFrame && typeof r.clearTimeout === \"function\") r.clearTimeout(pending.frame);\n    } catch (_) { /* The callback also verifies its token before doing any work. */ }\n  }\n}\nfunction deferMainSessionUntilAuth(options) {\n  const context = mainSessionPendingAuth();\n  if (!context) return false;\n  const doc = r.document;\n  if (!doc || typeof doc.addEventListener !== \"function\") return false;\n  if (pendingAuthMainSession && pendingAuthMainSession.vault === context.vault\n      && pendingAuthMainSession.patientId === context.patientId\n      && pendingAuthMainSession.sequence === vildaApplyLoadedDataSequence) {\n    pendingAuthMainSession.options = options;\n    return true;\n  }\n  cancelPendingMainSessionRestore();\n  const pending = { vault: context.vault, patientId: context.patientId,\n    sequence: vildaApplyLoadedDataSequence, options: options, cleanup: [], frame: null, usesFrame: false, suspended: false };\n  pendingAuthMainSession = pending;\n  function cancel() { if (pendingAuthMainSession === pending) cancelPendingMainSessionRestore(); }\n  function resume() {\n    pending.frame = null;\n    if (pendingAuthMainSession !== pending || pending.suspended) return;\n    if (Ke || r.VildaVault !== pending.vault || mainSessionPatientId() !== pending.patientId\n        || vildaApplyLoadedDataSequence !== pending.sequence) { cancel(); return; }\n    if (mainSessionPendingAuth()) return;\n    const latestOptions = pending.options;\n    cancel();\n    // Read the current session only now. A newer load or clear always wins.\n    Fe(latestOptions);\n  }\n  function requestResume() {\n    if (pendingAuthMainSession !== pending || pending.suspended || pending.frame !== null) return;\n    pending.usesFrame = typeof r.requestAnimationFrame === \"function\";\n    pending.frame = pending.usesFrame ? r.requestAnimationFrame(resume) : r.setTimeout(resume, 0);\n  }\n  pending.requestResume = requestResume;\n  function listen(target, type, callback) {\n    if (!target || typeof target.addEventListener !== \"function\") return;\n    target.addEventListener(type, callback);\n    pending.cleanup.push(function () {\n      if (typeof target.removeEventListener === \"function\") target.removeEventListener(type, callback);\n    });\n  }\n  try {\n    listen(doc, \"vilda:auth-boot-settled\", requestResume);\n    listen(doc, \"vilda:patient-loaded\", cancel);\n    listen(doc, \"vilda:user-state-cleared\", cancel);\n    listen(r, \"vilda:user-state-cleared\", cancel);\n    listen(r, \"pagehide\", function () {\n      pending.suspended = true;\n      if (pending.frame !== null) {\n        if (pending.usesFrame && typeof r.cancelAnimationFrame === \"function\") r.cancelAnimationFrame(pending.frame);\n        else if (!pending.usesFrame && typeof r.clearTimeout === \"function\") r.clearTimeout(pending.frame);\n        pending.frame = null;\n      }\n    });\n    listen(r, \"pageshow\", function () { pending.suspended = false; requestResume(); });\n    // Vault subscriptions have no unsubscribe API. Bind once per vault and keep\n    // only the current operation token, never the restored patient payload.\n    if (!mainSessionBoundVaults.has(context.vault)) {\n      mainSessionBoundVaults.add(context.vault);\n      if (typeof context.vault.onUnlock === \"function\") context.vault.onUnlock(function () {\n        const active = pendingAuthMainSession;\n        if (active && active.vault === context.vault) active.requestResume();\n      });\n      if (typeof context.vault.onLock === \"function\") context.vault.onLock(function () {\n        if (pendingAuthMainSession && pendingAuthMainSession.vault === context.vault)\n          cancelPendingMainSessionRestore();\n      });\n    }\n    // Covers an unlock/readiness change that happened while listeners attached.\n    if (!mainSessionPendingAuth()) requestResume();\n  } catch (error) {\n    cancel();\n    l(\"vilda_data_import_export:main-session:auth-wait\", error);\n    return false;\n  }\n  return true;\n}\nfunction Fe(e){const t=pe(e);if(Ke||!ge(t))return!1;if(deferMainSessionUntilAuth(t))return!1;cancelPendingMainSessionRestore();Ke=!0;"
  },
  {
    "file": "vilda_data_import_export.js",
    "label": "Explicit session clear cancels a deferred startup restore",
    "before": "function re(e){pendingIncomingMainSessionCarry=null;pendingSynthesizedMainPlanPal=null;automaticMainSessionPalProof=null;pendingNewMeasurementBasicArchive=null;try{$&&",
    "after": "function re(e){pendingIncomingMainSessionCarry=null;pendingSynthesizedMainPlanPal=null;automaticMainSessionPalProof=null;pendingNewMeasurementBasicArchive=null;cancelPendingMainSessionRestore();try{$&&"
  },
  {
    "file": "vilda_auth_ui.js",
    "label": "Publish final boot completion after readiness is true, including failure and guest paths",
    "before": "finally{authBootReady=true}}",
    "after": "finally{\n  authBootReady=true;\n  // The existing auth-hidden/state-settled signals precede this flag. Consumers\n  // waiting for startup restoration need the completed boundary exactly once.\n  try {\n    if(i.document&&typeof i.CustomEvent===\"function\")\n      i.document.dispatchEvent(new i.CustomEvent(\"vilda:auth-boot-settled\",{detail:{ready:true}}));\n  } catch (_) { /* A listener must not change the result of authentication. */ }\n}}"
  },
  {
    "file": "vilda_data_import_export.js",
    "label": "Expose only pending restoration readiness for strict live-chart ownership gating",
    "before": "restoreMainSessionIfAny:Fe,hasMeaningfulMainSessionData:Re",
    "after": "restoreMainSessionIfAny:Fe,isMainSessionRestorePending:function(){return pendingAuthMainSession!==null},hasMeaningfulMainSessionData:Re"
  },
  {
    "file": "vilda_data_import_export.js",
    "label": "Publish completed main-session restoration without polling timers",
    "before": "function Mt(e,t){",
    "after": "function dispatchMainSessionRestored() {\n  try {\n    if (r.document && typeof r.document.dispatchEvent === \"function\" && typeof r.CustomEvent === \"function\")\n      r.document.dispatchEvent(new r.CustomEvent(\"vilda:main-session-restored\", { detail: { source: \"main-session\" } }));\n  } catch (error) { l(\"vilda_data_import_export:main-session:restored-event\", error); }\n}\nfunction Mt(e,t){"
  },
  {
    "file": "vilda_data_import_export.js",
    "label": "Completion follows existing flag release, save and professional summary",
    "before": "Gp_o()};try{ae&&clearTimeout(ae)}",
    "after": "Gp_o(),dispatchMainSessionRestored()};try{ae&&clearTimeout(ae)}"
  },
  {
    "file": "vilda_data_import_export.js",
    "label": "Reading an existing main session is not a new shared load; avoid DocPro restoring its older shared copy back over the final form",
    "before": "if(Gp_a(a),tt(),a.isSessionRestore!==!0)try{n(function(){",
    "after": "if(Gp_a(a),a.isSessionRestore!==!0&&tt(),a.isSessionRestore!==!0)try{n(function(){"
  }
];
// CHECK-ONLY recognition for the exact startup-restoration lifecycle added after
// this presentation overlay. These are not apply replacements: the original
// 18 before/after definitions above remain the reproducible historical patch.
// Each complete current anchor must be unique, with neither old form present.
const currentCheckVariants = new Map(
[
  [
    "Explicit session clear cancels a deferred startup restore",
    {
      "file": "vilda_data_import_export.js",
      "anchor": "function re(e){pendingAcceptedPatientLoad=null;restoredVisitReference=null;nativeSaveCarryWitness=null;pendingIncomingMainSessionCarry=null;pendingSynthesizedMainPlanPal=null;automaticMainSessionPalProof=null;pendingNewMeasurementBasicArchive=null;const authCancelled=!!pendingAuthMainSession;cancelPendingMainSessionRestore();try{$&&(clearTimeout($),$=null),ae&&(clearTimeout(ae),ae=null)}catch(t){l(\"vilda_data_import_export:clearMainSessionStorage:timers\",t)}const deferSettlement=arguments[1]===true,cancelled=cancelMainSessionRestoreFinalizer()||authCancelled;let cleared=false;\ntry{\n  if(!ge(e))return false;\n  const adapter=Z();\n  if(adapter&&typeof adapter.clearMainSession===\"function\"){\n    cleared=adapter.clearMainSession()!==false;\n    return cleared;\n  }\n}catch(error){l(\"vilda_data_import_export:clearMainSessionStorage\",error)}\nfinally{\n  // Internal invalid/empty-session cleanup has no active owner to supersede.\n  // Full Clear publishes only after its remaining synchronous cleanup finishes.\n  if(cancelled&&!deferSettlement&&!mainSessionRestoreOwner&&!pendingAuthMainSession)\n    settleInitialMainSessionRestore(cleared,cleared?\"superseded-session-clear\":\"session-clear-failed\");\n}\nreturn false;}\n"
    }
  ],
  [
    "Scope only main-session apply; normal loads retain immediate presentation",
    {
      "file": "vilda_data_import_export.js",
      "anchor": "function Ft(e,t){preflightPatientClinicalFormat(e);\n  const fileLoad=e&&typeof e===\"object\"?nativeJsonFileLoads.get(e):null;\n  if(fileLoad){\n    nativeJsonFileLoads.delete(e);\n    if(!jsonFileLoadScopeCurrent(fileLoad.scope))return false;\n  }\n  const fileVisit=fileLoad&&r.VildaVisitContext?r.VildaVisitContext.forImportedFile(e,fileLoad.target):null;\n  const explicit=!!(e&&typeof e===\"object\"&&!(t&&t.isSessionRestore===true));\n  const accepted=explicit&&activeAcceptedPatientLoad&&activeAcceptedPatientLoad.payload===e?activeAcceptedPatientLoad:null;\n  if(accepted&&!isAcceptedPatientLoadCurrent(accepted.token))return false;\n  let superseded=false;\n  if(explicit){\n    superseded=!!pendingAuthMainSession;\n    cancelPendingMainSessionRestore();\n    superseded=cancelMainSessionRestoreFinalizer()||superseded;\n  }\n  const restoreOwner=t&&t.isSessionRestore===true?mainSessionRestoreOwner:null;\n  if(fileVisit&&explicit&&fileLoad.target===fileLoad.scope.patientId)e.visit=fileVisit;\n  let result;\n  try{\n    e=currentClcrForSessionRestore(e,t);\n    const html=r.VildaHtml;\n    result=t&&t.isSessionRestore===true&&html&&typeof html.withResultRefreshBatch===\"function\"\n      ?html.withResultRefreshBatch(function(){return applyLoadedDataImmediately(e,t)})\n      :applyLoadedDataImmediately(e,t);\n    // Only the actual source accepted by this operation can prove carry.\n    // A newer renal draft or legacy normalization may replace the raw carrier.\n    if(result===true&&restoreOwner&&mainSessionRestoreOwner===restoreOwner)\n      restoreOwner.nativeAppliedPayloadJSON=JSON.stringify(e);\n  }catch(error){\n    if(superseded&&!mainSessionRestoreOwner&&!pendingAuthMainSession)\n      settleInitialMainSessionRestore(false,\"superseded-load-failed\");\n    throw error;\n  }\n  if(accepted&&result===true&&acceptedPatientLoadContextCurrent(accepted,true)){\n    restoreExplicitNameParts(e,true);\n    accepted.nativeApplied=true;accepted.source=normalizeIncomingMainSessionHistory(de(e),true);\n    accepted.writeOptions=accepted.writeOptions||t;\n  }\n  if(result===true&&explicit)settleInitialMainSessionRestore(true,\"superseded-load\");\n  else if(superseded&&!mainSessionRestoreOwner&&!pendingAuthMainSession)\n    settleInitialMainSessionRestore(false,\"superseded-load-refused\");\n  return result;\n}"
    }
  ],
  [
    "Readable narrowly scoped owner/auth restoration barrier",
    {
      "file": "vilda_data_import_export.js",
      "anchor": "/* P-ODTWARZANIE-WYNIKOW: a saved patient's full form must not restore\n * against a vault still being resumed by AuthUI. The examination carrier correctly\n * rejects a locked owner; reading it during that interval would erase the freshly\n * restored examination. Keep Ke=false so the existing pre-restore write barrier\n * also protects the complete session. No patient payload is captured here.\n * Once boot settles (including failure), the original restore rules apply. */\nlet pendingAuthMainSession = null;\nconst mainSessionBoundVaults = new WeakSet();\nfunction mainSessionPatientId() {\n  try {\n    if (r.sessionStorage && typeof r.sessionStorage.getItem === \"function\")\n      return r.sessionStorage.getItem(\"vildaCurrentPatientId\") || null;\n  } catch (_) { /* Keep the existing window fallback when storage is unavailable. */ }\n  return typeof r._vildaCurrentPatientId === \"string\" ? r._vildaCurrentPatientId || null : null;\n}\nfunction mainSessionPendingAuth() {\n  try {\n    const vault = r.VildaVault, auth = r.VildaAuthUI, patientId = mainSessionPatientId();\n    if(!vault||typeof vault.isUnlocked!==\"function\"||!auth\n      ||typeof auth.isBootReady!==\"function\"||auth.isBootReady()!==false)return null;\n    // The real non-guest bootstrap may still be unlocking its account. Wait\n    // for its completion before capturing a carrier or an account/key ticket.\n    const guest=!patientId&&typeof auth.isGuestMode===\"function\"?auth.isGuestMode():null;\n    if(guest===true)return null;\n    const owned=patientId||guest===false||vault.isUnlocked()&&typeof vault.getCurrentUser===\"function\"\n      &&(vault.getCurrentUser()||{}).userId;\n    return owned ? { patientId: patientId, vault: vault } : null;\n  } catch (_) { return null; }\n}\nfunction cancelPendingMainSessionRestore() {\n  const pending = pendingAuthMainSession;\n  if (!pending) return;\n  pendingAuthMainSession = null;\n  pending.cleanup.forEach(function (cleanup) { try { cleanup(); } catch (_) {} });\n  if (pending.frame !== null) {\n    try {\n      if (pending.usesFrame && typeof r.cancelAnimationFrame === \"function\") r.cancelAnimationFrame(pending.frame);\n      else if (!pending.usesFrame && typeof r.clearTimeout === \"function\") r.clearTimeout(pending.frame);\n    } catch (_) { /* The callback also verifies its token before doing any work. */ }\n  }\n}\nfunction deferMainSessionUntilAuth(options) {\n  const explicit=arguments[1]===true;\n  const context = mainSessionPendingAuth();\n  if (!context) return false;\n  const doc = r.document;\n  if (!doc || typeof doc.addEventListener !== \"function\") return false;\n  if (pendingAuthMainSession && pendingAuthMainSession.vault === context.vault\n      && pendingAuthMainSession.patientId === context.patientId\n      && pendingAuthMainSession.sequence === vildaApplyLoadedDataSequence) {\n    pendingAuthMainSession.options = options;\n    pendingAuthMainSession.explicit = pendingAuthMainSession.explicit || explicit;\n    return true;\n  }\n  cancelPendingMainSessionRestore();\n  const pending = { vault: context.vault, patientId: context.patientId,\n    sequence: vildaApplyLoadedDataSequence, options: options, explicit: explicit, cleanup: [], frame: null, usesFrame: false, suspended: false };\n  pendingAuthMainSession = pending;\n  function cancel() { if (pendingAuthMainSession === pending) cancelPendingMainSessionRestore(); }\n  function resume() {\n    pending.frame = null;\n    if (pendingAuthMainSession !== pending || pending.suspended) return;\n    if (Ke || r.VildaVault !== pending.vault || mainSessionPatientId() !== pending.patientId\n        || vildaApplyLoadedDataSequence !== pending.sequence) { cancel(); return; }\n    if (mainSessionPendingAuth()) return;\n    const latestOptions = pending.options;\n    cancel();\n    // Read the current session only now. A newer load or clear always wins.\n    Fe(latestOptions,pending.explicit);\n  }\n  function requestResume() {\n    if (pendingAuthMainSession !== pending || pending.suspended || pending.frame !== null) return;\n    pending.usesFrame = typeof r.requestAnimationFrame === \"function\";\n    pending.frame = pending.usesFrame ? r.requestAnimationFrame(resume) : r.setTimeout(resume, 0);\n  }\n  pending.requestResume = requestResume;\n  function listen(target, type, callback) {\n    if (!target || typeof target.addEventListener !== \"function\") return;\n    target.addEventListener(type, callback);\n    pending.cleanup.push(function () {\n      if (typeof target.removeEventListener === \"function\") target.removeEventListener(type, callback);\n    });\n  }\n  try {\n    listen(doc, \"vilda:auth-boot-settled\", requestResume);\n    listen(doc, \"vilda:patient-loaded\", cancel);\n    listen(doc, \"vilda:user-state-cleared\", cancel);\n    listen(r, \"vilda:user-state-cleared\", cancel);\n    listen(r, \"pagehide\", function () {\n      pending.suspended = true;\n      if (pending.frame !== null) {\n        if (pending.usesFrame && typeof r.cancelAnimationFrame === \"function\") r.cancelAnimationFrame(pending.frame);\n        else if (!pending.usesFrame && typeof r.clearTimeout === \"function\") r.clearTimeout(pending.frame);\n        pending.frame = null;\n      }\n    });\n    listen(r, \"pageshow\", function () { pending.suspended = false; requestResume(); });\n    // Vault subscriptions have no unsubscribe API. Bind once per vault and keep\n    // only the current operation token, never the restored patient payload.\n    if (!mainSessionBoundVaults.has(context.vault)) {\n      mainSessionBoundVaults.add(context.vault);\n      if (typeof context.vault.onUnlock === \"function\") context.vault.onUnlock(function () {\n        const active = pendingAuthMainSession;\n        if (active && active.vault === context.vault) active.requestResume();\n      });\n      if (typeof context.vault.onLock === \"function\") context.vault.onLock(function () {\n        if (pendingAuthMainSession && pendingAuthMainSession.vault === context.vault)\n          cancelPendingMainSessionRestore();\n      });\n    }\n    // Covers an unlock/readiness change that happened while listeners attached.\n    if (!mainSessionPendingAuth()) requestResume();\n  } catch (error) {\n    cancel();\n    l(\"vilda_data_import_export:main-session:auth-wait\", error);\n    return false;\n  }\n  return true;\n}\n// Explicit route restoration owns the incoming main snapshot, including an\n// anonymous working visit. A synchronous read must not consume a newer local\n// edit made by a reentrant producer; the read-only collector has no save effects.\nfunction currentMainRestoreFormBasis(options){\n  try{const current=Ee(options,CURRENT_USER_READONLY_CAPTURE);delete current.timestampISO;return JSON.stringify(current)}\n  catch(_){return null}\n}\nfunction explicitMainRestoreCurrent(source,options,basis){\n  try{\n    if(!source||basis===null||!nativeRestoreCarrySourceCurrent(source))return false;\n    if(JSON.stringify(source.adapter.readMainSession())!==source.payloadJSON||!nativeRestoreCarrySourceCurrent(source))return false;\n    return currentMainRestoreFormBasis(options)===basis&&nativeRestoreCarrySourceCurrent(source);\n  }catch(_){return false}\n}\n// Shared state can hydrate the form before the main session gets its turn.\n// Carry the saved encounter only for that initial, still unedited form, with\n// the original native owner and the exact session read by this restore.\nfunction restoreKeptFormVisit(source,options,basis,visitContext,storage){\n  try{\n    if(!basis||!visitContext||initialMainSessionRestoreResult||initialMainSessionFormEdited\n      ||pendingAcceptedPatientLoad||saveClearDepth||Bwczytany0()||!nativeRestoreCarrySourceCurrent(source))return;\n    const saved=JSON.parse(source.payloadJSON),current=JSON.parse(basis);\n    if(saved?.visit?.patientId!==null||saved.visit.origin!==\"explicit\"||current.visit\n      ||!sameKeptVisitForm(current,saved))return;\n    if(source.adapter.getStorage(\"session\")!==storage||!explicitMainRestoreCurrent(source,options,basis)\n      ||r.VildaVisitContext!==visitContext||initialMainSessionRestoreResult||initialMainSessionFormEdited\n      ||pendingAcceptedPatientLoad||saveClearDepth||Bwczytany0()\n      ||visitContext.capture(current,{patientId:null,readOnly:true})\n      ||!nativeRestoreCarrySourceCurrent(source))return;\n    visitContext.load(saved);\n  }catch(error){l(\"vilda_data_import_export:kept-form-visit\",error)}\n}\nfunction keptVisitFormFacts(payload){\n  // Work on a detached comparison only. Startup can calculate before the DOM\n  // has the same row indexes as at save time or before intake is paired.\n  const form=de(payload),growth=form.advanced?.data,user=form.user||{};\n  delete form.timestampISO;\n  delete form.visit;\n  const rows=Array.isArray(growth?.measurements)?growth.measurements:[];\n  if(growth)delete growth.calculationFingerprint;\n  for(const row of rows)if(row&&typeof row===\"object\")delete row.domIndex;\n  if(form.intake){\n    delete form.intake.estKcalPerDay;\n    const currentAge=user.age!=null?(user.age*12+(user.ageMonths||0)):user.ageMonths;\n    const observations=[...rows,{ageMonths:currentAge,height:user.height,weight:user.weight}];\n    // Intake's calculated model may duplicate current and growth observations.\n    // Keep any independent intake input, including rows with additional fields.\n    const isMirror=row=>row&&Object.keys(row).length===4\n      &&[row.ageMonths,row.ageYears,row.height,row.weight].every(Number.isFinite)\n      &&row.ageYears===row.ageMonths/12&&observations.some(point=>point\n        &&point.ageMonths===row.ageMonths&&point.height===row.height&&point.weight===row.weight);\n    const history=form.intake.history;\n    if(history===null||Array.isArray(history))form.intake.history=(history||[]).filter(row=>!isMirror(row));\n  }\n  return JSON.stringify(form);\n}\nfunction sameKeptVisitForm(current,saved){\n  return keptVisitFormFacts(current)===keptVisitFormFacts(saved);\n}\n// The opted-in birth editor has no DOM mirror in sharedUserData. Recover only\n// its never-initialized carry when anonymous startup keeps matching shared\n// fields. Native account/key/panel/shell tickets, the exact unchanged session,\n// all available patient facts and the editor's untouched startup are required.\n// This does not apply the saved form or create/commit an encounter.\nfunction restoreHomeStartupBirth(payload,source,options){\n  try{\n    const editor=r.__VILDA_HOME_WORKSPACE_PREVIEW__===true&&r.VildaHomePerinatal;\n    if(!editor||typeof editor.allowsStartupBirthRestore!==\"function\"||!source\n      ||!Object.prototype.hasOwnProperty.call(payload,\"birth\")||mainSessionPatientId()\n      ||typeof r.vildaBirthData!==\"undefined\"||!nativeRestoreCarrySourceCurrent(source))return false;\n    const basis=currentMainRestoreFormBasis(options);\n    if(basis===null)return false;\n    const current=JSON.parse(basis),savedUser=payload.user||{},user=current.user||{};\n    if(!compatibleMainSessionIdentity(current,payload,true))return false;\n    const clean=value=>String(value==null?\"\":value).trim();\n    const sameNumber=(a,b)=>clean(a)===\"\"||clean(b)===\"\"?clean(a)===clean(b):N(a)===N(b);\n    if(clean(user.sex)!==clean(savedUser.sex)||clean(user.dobISO)!==clean(savedUser.dobISO))return false;\n    const measures=savedUser.dobISO?[\"height\",\"weight\"]:[\"age\",\"ageMonths\",\"height\",\"weight\"];\n    if(measures.some(key=>!sameNumber(user[key],savedUser[key])))return false;\n    if(!explicitMainRestoreCurrent(source,options,basis)||!editor.allowsStartupBirthRestore()\n      ||!nativeRestoreCarrySourceCurrent(source))return false;\n    const birth=payload.birth;\n    if(birth!==null&&(!birth||typeof birth!==\"object\"||Array.isArray(birth)))return false;\n    r.vildaBirthData=de(birth);\n    return true;\n  }catch(error){l(\"vilda_data_import_export:home-startup-birth\",error);return false}\n}\nfunction Fe(e){\n  const t=pe(e),explicit=arguments[1]===true;\n  if(Ke)return!1;\n  initialMainSessionRestoreAttempted=true;\n  // A newer explicit restore owns even an empty/error outcome. The older\n  // finalizer cannot remain queued while this attempt reads its current input.\n  cancelMainSessionRestoreFinalizer();\n  if(explicit)cancelPendingMainSessionRestore();\n  if(!ge(t)){settleInitialMainSessionRestore(false,\"storage-unavailable\");return!1}\n  if(deferMainSessionUntilAuth(t,explicit))return!1;\n  cancelPendingMainSessionRestore();Ke=!0;\n  let a,o=!1,owner=null,outcome={ready:false,reason:\"restore-failed\"};\n  try{\n    const n=Z();let i=null;\n    if(!n||typeof n.readMainSession!==\"function\"){outcome={ready:false,reason:\"missing-reader\"};return!1}\n    const clinicalScope=r.__VILDA_HOME_GABINET_PREVIEW__===true?captureSaveReceiptScope(r.VildaVault,vildaApplyLoadedDataSequence):null;\n    let carrySource=captureNativeRestoreCarrySource(n);\n    const visitContext=!explicit&&!initialMainSessionRestoreResult&&!initialMainSessionFormEdited\n      &&carrySource?.scope.patientId===null&&!Bwczytany0()?r.VildaVisitContext:null;\n    let visitStorage=null;\n    if(visitContext)try{visitStorage=n.getStorage(\"session\")}catch(_){/* No visit carry on an unavailable storage handle. */}\n    const localBasis=explicit||visitStorage?currentMainRestoreFormBasis(t):null;\n    i=n.readMainSession();\n    if(carrySource&&nativeRestoreCarrySourceCurrent(carrySource))carrySource.payloadJSON=JSON.stringify(i);else carrySource=null;\n    if(!i){outcome={ready:true,reason:\"empty\"};return!1}\n    if(!Re(i)){outcome=i&&i.version!==1?{ready:false,reason:\"unsupported-session\"}:{ready:true,reason:\"empty\"};return re(t),!1}\n    if(!i||i.version!==1){outcome={ready:false,reason:\"unsupported-session\"};return!1}\n    const protectOwnedForm=(typeof t.anyDataEntered===\"function\"?!!t.anyDataEntered(t):xe(t))&&!Bwczytany0();\n    const explicitCurrentRestore=explicit&&protectOwnedForm&&explicitMainRestoreCurrent(carrySource,t,localBasis);\n    if(protectOwnedForm&&!explicitCurrentRestore){\n      /* P-POKWITANIE-KONTRAKT: shared fields may restore before the full guest session.\n       * Only the never-initialized hidden carrier may recover; other fields stay put. */\n      restoreKeptFormVisit(carrySource,t,localBasis,visitContext,visitStorage);\n      if(r.VildaPubertyAssessmentState)r.VildaPubertyAssessmentState.restoreSessionIfUninitialized(i);\n      restoreHomeStartupBirth(i,carrySource,t);\n      outcome={ready:true,reason:\"kept-form\"};return!1;\n    }\n    const d=A(t,\"applyLoadedData\",\"applyLoadedData\");\n    if(typeof d!==\"function\"){l(\"vilda_data_import_export:restoreMainSessionIfAny\",new Error(\"Missing applyLoadedData callback\"));outcome={ready:false,reason:\"missing-apply\"};return!1}\n    if(explicitCurrentRestore&&!explicitMainRestoreCurrent(carrySource,t,localBasis)){\n      outcome={ready:true,reason:\"kept-form\"};return!1;\n    }\n    if(carrySource&&!nativeRestoreCarrySourceCurrent(carrySource))carrySource=null;\n    const edits=!explicit&&nativeRestoreCarrySourceCurrent(initialMeasurementEdits?.source)?initialMeasurementEdits:null;\n    initialMeasurementEdits=null;\n    owner=beginMainSessionRestoreOwner();\n    if(edits)edits.source.owner=owner;\n    if(clinicalScope?.patientId&&i.visit?.patientId===clinicalScope.patientId)\n      owner.incomingVisit={before:clinicalScope,visitId:i.visit.visitId};\n    if(carrySource)carrySource.owner=owner;\n    owner.ownsRestoreFlags=true;\n    a=owner.previousRestoring;\n    try{r.__vildaPersistRestoring=!0}catch(p){l(\"vilda_data_import_export:restoreMainSessionIfAny:setFlag\",p)}\n    ve=!0;\n    const applied=d(i,{isSessionRestore:!0});\n    if(applied===true)reapplyInitialMeasurementEdits(edits,owner);\n    // A synchronous clear/new load inside apply or a field listener supersedes this owner.\n    if(mainSessionRestoreOwner!==owner){o=!0;return!1}\n    if(applied===true&&clinicalScope)rememberRestoredVisitReference(owner,clinicalScope,n);\n    if(applied===true&&carrySource&&typeof owner.nativeAppliedPayloadJSON===\"string\"&&nativeRestoreCarrySourceCurrent(carrySource,owner)){\n      if(owner.nativeAppliedPayloadJSON===carrySource.payloadJSON)owner.nativeCarrySource=carrySource;\n      else{\n        carrySource.appliedPayloadJSON=owner.nativeAppliedPayloadJSON;\n        owner.nativeNormalizedCarrySource=carrySource;\n      }\n    }\n    outcome=applied===false?{ready:false,reason:\"apply-refused\"}:{ready:true,reason:explicit?\"superseded-restored\":\"restored\"};\n    o=!0;Mt(a,t,outcome,owner);return!0;\n  }catch(n){l(\"vilda_data_import_export:restoreMainSessionIfAny\",n);outcome={ready:false,reason:\"restore-failed\"};return!1}\n  finally{\n    if(!o&&(owner?releaseMainSessionRestoreOwner(owner,true):!mainSessionRestoreOwner&&!pendingAuthMainSession))\n      settleInitialMainSessionRestore(outcome.ready,explicit&&outcome.ready?\"superseded-\"+outcome.reason:outcome.reason);\n  }\n}"
    }
  ],
  [
    "Expose only pending restoration readiness for strict live-chart ownership gating",
    {
      "file": "vilda_data_import_export.js",
      "anchor": "restoreMainSessionIfAny:Fe,isMainSessionRestorePending:function(){return pendingAuthMainSession!==null||initialMainSessionRestoreQueued()||intakeRestoreReadiness().pending},whenInitialMainSessionRestoreSettled:whenInitialMainSessionRestoreSettled,getInitialMainSessionRestoreState:getInitialMainSessionRestoreState,hasMeaningfulMainSessionData:Re"
    }
  ],
  [
    "Publish completed main-session restoration without polling timers",
    {
      "file": "vilda_data_import_export.js",
      "anchor": "function dispatchMainSessionRestored() {\n  try {\n    if (r.document && typeof r.document.dispatchEvent === \"function\" && typeof r.CustomEvent === \"function\")\n      r.document.dispatchEvent(new r.CustomEvent(\"vilda:main-session-restored\", { detail: { source: \"main-session\" } }));\n  } catch (error) { l(\"vilda_data_import_export:main-session:restored-event\", error); }\n}\nfunction Mt(e,t,initialOutcome){\n  const a=pe(t);\n  // The internal producer supplies its token; the public three-argument API\n  // creates a fresh token and invalidates an older finalizer.\n  const suppliedOwner=arguments[3],previousOwner=mainSessionRestoreOwner;\n  if(!suppliedOwner&&!initialOutcome&&previousOwner)\n    initialOutcome=previousOwner.outcome||{ready:false,reason:\"superseded-finalizer-unknown\"};\n  const owner=suppliedOwner||beginMainSessionRestoreOwner(e);\n  owner.outcome=initialOutcome||null;\n  if(mainSessionRestoreOwner!==owner)return false;\n  if(!suppliedOwner&&previousOwner&&previousOwner.ownsRestoreFlags){\n    owner.ownsRestoreFlags=true;\n    ve=true;"
    }
  ],
  [
    "Completion follows existing flag release, save and professional summary",
    {
      "file": "vilda_data_import_export.js",
      "anchor": "Gp_o(),dispatchMainSessionRestored();if(initialOutcome)settleInitialMainSessionRestore(initialOutcome.ready,initialOutcome.reason)};try{ae&&clearTimeout(ae)}"
    }
  ]
]);
// A later AuthUI release lets an authenticated shell panel receive its pending
// visit after boot. Derive the complete permitted sequence from the reviewed
// historical image, including its original boot-settled dispatch and handler.
const authBoot = patches.find(patch => patch.file === 'vilda_auth_ui.js' &&
  patch.label === 'Publish final boot completion after readiness is true, including failure and guest paths');
currentCheckVariants.set(authBoot.label, {
  file: authBoot.file,
  anchor: authBoot.after.replace('  authBootReady=true;\n', '  authBootReady=true;\n  vildaReplayTabPanel(jt()?.getCurrentUser?.()?.userId);\n'),
});
// The preview adds two statements to the same native apply handler so an
// independent JSON file keeps its restore control until the next chart load.
// Reverse this complete pair only when checking the original session anchor.
const fileRestorePresentationChanges = [
  [`  const restoreOwner=t&&t.isSessionRestore===true?mainSessionRestoreOwner:null;
  const nextApplySequence=vildaApplyLoadedDataSequence+1;
  if(fileVisit&&explicit&&fileLoad.target===fileLoad.scope.patientId)e.visit=fileVisit;`,
  `  const restoreOwner=t&&t.isSessionRestore===true?mainSessionRestoreOwner:null;
  if(fileVisit&&explicit&&fileLoad.target===fileLoad.scope.patientId)e.visit=fileVisit;`],
  [`  if(result===true&&explicit){
    if(vildaApplyLoadedDataSequence===nextApplySequence){
      anonymousFile=null;
      if(fileLoad && fileLoad.scope.unlocked && !fileLoad.scope.patientId && !fileLoad.scope.fallbackPatientId && !fileLoad.target){
        const scope=captureSaveReceiptScope(r.VildaVault,nextApplySequence);
        if(scope && saveReceiptScopeCurrent(scope))anonymousFile={scope,source:r.lastLoadedData};
      }
      homeFileRestorePresentation(!!fileLoad);
    }
    settleInitialMainSessionRestore(true,"superseded-load");
  }`, '  if(result===true&&explicit)settleInitialMainSessionRestore(true,"superseded-load");'],
];
// The authenticated working copy can defer its native form after the original
// startup has settled. Verify the full public getter and surrounding exports.
const readinessLabel = 'Expose only pending restoration readiness for strict live-chart ownership gating';
const earlierReadiness = currentCheckVariants.get(readinessLabel).anchor;
const confirmedTabReadiness = earlierReadiness.replace('||intakeRestoreReadiness().pending',
  '||r.VildaAuthUI?.isTabFormRestorePending?.()===true||intakeRestoreReadiness().pending');
function sourceForCurrentAnchor(source, label) {
  if (label === readinessLabel && source.split(confirmedTabReadiness).length === 2) {
    return source.replace(confirmedTabReadiness, earlierReadiness);
  }
  if (label !== 'Scope only main-session apply; normal loads retain immediate presentation'
      || !fileRestorePresentationChanges.every(([added]) => source.split(added).length === 2)) return source;
  return fileRestorePresentationChanges.reduce((result, [added, original]) => result.replace(added, original), source);
}
const pending = new Map();
for (const patch of patches) {
  const source = pending.get(patch.file) ?? await fs.readFile(path.join(root, patch.file), 'utf8');
  const count = needle => source.split(needle).length - 1;
  if (count(patch.after) === 1) { pending.set(patch.file, source); continue; }
  const currentVariant = process.argv.includes('--check') && currentCheckVariants.get(patch.label);
  if (currentVariant && currentVariant.file === patch.file && count(patch.before) === 0 &&
      count(patch.after) === 0 && sourceForCurrentAnchor(source, patch.label).split(currentVariant.anchor).length === 2) {
    pending.set(patch.file, source); continue;
  }
  if (count(patch.before) !== 1 || count(patch.after) !== 0) throw new Error(`Ambiguous artifact anchor: ${patch.file}: ${patch.label}`);
  if (process.argv.includes('--check')) throw new Error(`Unapplied artifact extension: ${patch.file}: ${patch.label}`);
  pending.set(patch.file, source.replace(patch.before, () => patch.after));
}
for (const [file, source] of pending) {
  if (!process.argv.includes('--check')) await fs.writeFile(path.join(root, file), source);
}
console.log(`Restore result extension verified: ${patches.length} exact anchors in ${pending.size} artifacts.`);
