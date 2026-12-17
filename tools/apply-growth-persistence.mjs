// Odtwarzalne zmiany P-PRO-HISTORY w artefaktach na bazie audyt 6804f26.
// node tools/apply-growth-persistence.mjs --write  (także przy ponowieniu)
// Bez --write sprawdza każdą łatkę. Wersje zasobów pozostają własnością podbij-wersje.
import { readFileSync, writeFileSync } from 'node:fs';

function edit(file, callback) {
  const path = new URL('../' + file, import.meta.url);
  const original = readFileSync(path, 'utf8');
  let result = original;
  const once = (before, after) => {
    if (result.includes(after)) return;
    if (!result.includes(before) || result.lastIndexOf(before) !== result.indexOf(before)) {
      throw new Error(file + ' — ' + before.slice(0, 100));
    }
    result = result.replace(before, () => after);
  };
  const block = (before, end, replacement) => {
    if (result.includes(replacement)) return;
    const start = result.indexOf(before), stop = result.indexOf(end, start);
    if (start < 0 || start !== result.lastIndexOf(before) || stop <= start) throw new Error(file + ' — ' + before);
    result = result.slice(0,start) + replacement + result.slice(stop);
  };
  callback(once, block);
  if (result === original) return;
  if (!process.argv.includes('--write')) throw new Error(file + ' wymaga odtworzenia');
  writeFileSync(path,result);
}

edit('vilda_data_import_export.js',(once,block) => {
  const start = 'function getApplyLoadedDataSequence(){return vildaApplyLoadedDataSequence}';
  once(start,start+`
// P-PRO-HISTORY: the plan selects the editor. A preference for standard
// results does not entitle the form to open or copy the Free calculator.
function freeGrowth() { return r.VildaGrowthMode?.free() === true; }
function growthConflict() { return r.VildaPersistence?.isGrowthSessionBlocked?.() === true; }
function growthPending() { return r.VildaGrowthMode?.pending() === true || growthConflict(); }
function growthGeneration() { return r.VildaPersistence?.growthGeneration?.() || 0; }
function activeGrowthPayload(value) {
  if (!value || freeGrowth()) return value;
  if (r.VildaGrowthHistory?.project) return r.VildaGrowthHistory.project(value);
  if (r.VildaGrowthMode?.pro()) throw currentCaptureUnavailable("growth-history");
  return value;
}
function acceptsGrowthWrite(value) {
  if (growthPending()) return false;
  return !r.VildaGrowthMode?.pro() || r.VildaGrowthHistory?.clean(value) === true;
}
// The measure attached to the open consultation has the identity of that
// visit. A row promoted by an explicit deletion keeps its original UID.
function carryGrowthVisitMetadata(target, source) {
  if (!r.VildaGrowthMode?.pro() || !sameIdentifiedVisit(target?.visit,source?.visit)) return;
  if (source.growthHistoryReviewRequired === true) target.growthHistoryReviewRequired = true;
  const uid=source.user?.measurementUid;
  if (typeof uid==="string" && uid.trim() && (target.user?.height>0 || target.user?.weight>0)) target.user.measurementUid=uid;
}
function confirmManualMeasurementDay(uid) {
  // A new calendar choice (including removing the date) supersedes a
  // correction remembered for the form that remained open in the meantime.
  if (typeof uid==="string" && uid) correctedHistory?.dates.delete(uid);
}
`);
  // The account check may leave Start with only its empty PAL option.
  // Populate it against the restored age before recalculation can replace
  // an explicit choice carried by Klirens with the automatic value.
  once('const wyb=vildaPalZapisuWybrany(p);r.__vildaPlanPalTouched=wyb;',
    `const wyb=vildaPalZapisuWybrany(p);
if(wyb&&el?.value===""&&typeof r.energyPopulatePlanPalSelect==="function"){
  const age=r.document.getElementById("age")?.value;
  const months=r.document.getElementById("ageMonths")?.value;
  if(age!=null&&age!==""&&Number.isFinite(Number(age)))r.energyPopulatePlanPalSelect(el,{
    ageYears:Number(age),ageMonthsOpt:Number(months||0),value:Number(p.palFactor)
  });
}
r.__vildaPlanPalTouched=wyb;`);
  once('normalizeAgeMonthsValue:ze,manualMeasurementMetadata,','normalizeAgeMonthsValue:ze,newMeasurementUid,confirmManualMeasurementDay,manualMeasurementMetadata,');
  once('if (typeof source?.archiveFields === "string") return source.archiveFields;',
    'if (source?.archiveFields === null || typeof source?.archiveFields === "string") return source.archiveFields;');
  once('if (metadata.uid || metadata.dateISO) row.setAttribute("data-measurement-fields", archiveMeasurementFields(source));',
    'const fields = archiveMeasurementFields(source);\n  if ((metadata.uid || metadata.dateISO) && fields !== null) row.setAttribute("data-measurement-fields", fields);');
  // Never collapse equal but unlinked observations on restore.
  once('if(a.has(B))return;a.add(B);const F=Object.assign({},o,{ageMonths:n',
    'if(!r.VildaGrowthMode?.pro()&&a.has(B))return;a.add(B);const F=Object.assign({},o,{ageMonths:n');
  // The intake mirror can be reloaded before the advanced form. Keep row
  // links that already exist, never infer a link from equal rounded values.
  once('function ce(e,t){const a=t&&typeof t=="object"?t:{},o=Ae(a.currentBasics),',
    `
function intakeMeasurementMetadata(source) {
  if(!r.VildaGrowthMode?.pro())return null;
  const fields=manualMeasurementMetadata(source);
  for(const key of ["ghId","visitId","snapshotId"]){
    const value=source?.[key];
    if(typeof value==="string"&&value.trim())fields[key]=value;
  }
  if(source?.ghSync===true)fields.ghSync=true;
  return Object.keys(fields).length?fields:null;
}
function ce(e,t){const a=t&&typeof t=="object"?t:{},o=Ae(a.currentBasics),`);
  once('const h=J(d.height),S=J(d.weight);if(h===null&&S===null||n&&yt(p,h,S,o))return;',
    'const h=J(d.height),S=J(d.weight),link=intakeMeasurementMetadata(d);if(h===null&&S===null||!link&&n&&yt(p,h,S,o))return;');
  once('s.has(g)||(s.add(g),i.push({ageMonths:p,ageYears:p/12,height:h,weight:S}))',
    '!link&&s.has(g)||(link||s.add(g),i.push({ageMonths:p,ageYears:p/12,height:h,weight:S,...link}))');
  once('wt:t.wt??"",locked:!!t.locked,disabled:', 'wt:t.wt??"",...intakeMeasurementMetadata(t),locked:!!t.locked,disabled:');
  once('h.forEach(I=>{B({ageMonths:I.ageMonths,height:I.height,weight:I.weight},!1)})',
    'h.forEach(I=>{B({ageMonths:I.ageMonths,height:I.height,weight:I.weight,...intakeMeasurementMetadata(I)},!1)})');
  once('const base=settings.base==null?null:de(settings.base);','const base=settings.base==null?null:de(activeGrowthPayload(settings.base));');
  once('const carry=de(base),owns=', 'base=activeGrowthPayload(base);\n  const carry=de(base),owns=');
  once('const M={name:E("basicGrowthName")||i,data:r.basicGrowthData?de(r.basicGrowthData):null},B=',
    '\nconst M=freeGrowth()?{name:E("basicGrowthName")||i,data:r.basicGrowthData?de(r.basicGrowthData):null}:null;\nconst B=');
  once('advanced:g,growthBasic:M,intake:B,','advanced:g,...(M?{growthBasic:M}:{}),intake:B,');
  once('    carryCorrectedHistoryDates(payload);\n    const gh=', '    carryGrowthVisitMetadata(payload,r.lastLoadedData);\n    carryCorrectedHistoryDates(payload);\n    const gh=');
  once('else if(mainSessionPanelIsStale())reason="panel-stale";',
    'else if(growthConflict())reason="growth-plan-changed";\n    else if(growthPending())reason="growth-plan-pending";\n    else if(mainSessionPanelIsStale())reason="panel-stale";');
  once('function saveReadinessMessage(reason){','function saveReadinessMessage(reason){\n  if(reason==="growth-plan-changed")return "Szkic pochodzi z innego planu. Otwórz ponownie w poprzednim planie lub świadomie wyczyść formularz.";\n  if(reason==="growth-plan-pending")return "Poczekaj na potwierdzenie planu konta przed zapisem.";' );
  once('const draft=r.VildaVisitContext.profileDraft(de(payload),profile.data);',
    'const draft=r.VildaVisitContext.profileDraft(de(activeGrowthPayload(payload)),profile.data);');
  once('if(load.measurement)payload=load.measurement.draft;', 'if(growthPending())return false;\n  payload=activeGrowthPayload(load.measurement?load.measurement.draft:payload);');
  once('return JSON.stringify([r.basicGrowthData?.measurements,r.advancedGrowthData?.measurements,',
    'if(!freeGrowth())return JSON.stringify([r.advancedGrowthData?.measurements,inputs("advMeasurements")]);\n  return JSON.stringify([r.basicGrowthData?.measurements,r.advancedGrowthData?.measurements,');
  once('if(!current()||!["advanced","growthBasic"].includes(section))return false;',
    'if(!current()||section!=="advanced"&&!(freeGrowth()&&section==="growthBasic"))return false;');
  once('for(const section of accepted.sections){','for(const section of accepted.sections){\n    if(section==="growthBasic"&&!freeGrowth())return false;');
  once('sourcePatientId:scope.patientId,payloadJSON:payloadJSON});','sourcePatientId:scope.patientId,payloadJSON:payloadJSON,committedSource:payload});');
  once('if(homeEncounter)homeEncounter.saved(s.patientId,s.snapshotId,visit.visitId,s.visitRevision,committed,writer?.menuTicket);',`if(homeEncounter){
        const source = committedSaveWitness.committedSource;
        const digest = saveReceiptScope.vault.visitContentDigest?.(source).catch(() => null);
        homeEncounter.saved(s.patientId,s.snapshotId,visit.visitId,s.visitRevision,source,writer?.menuTicket,digest);
      }`);
  once('const savePayloadKey=BsavePayloadKey(a);',`if(!acceptsGrowthWrite(a)){
  O(o,"Nie można potwierdzić źródła pomiarów. Otwórz ponownie właściwą wizytę.",t,{ton:"uwaga"});return null;
}
const savePayloadKey=BsavePayloadKey(a);`);
  once('if(saveReceiptScope&&!saveReceiptScopeCurrent(saveReceiptScope)||nativeSave&&!mainSessionWriteAuthorityCurrent(saveWriterAuthority)){const scopeError=',
    'if(!acceptsGrowthWrite(a)||saveReceiptScope&&!saveReceiptScopeCurrent(saveReceiptScope)||nativeSave&&!mainSessionWriteAuthorityCurrent(saveWriterAuthority)){const scopeError=');
  once('const payload=scope.vault.getCommittedSavePayload(result);',
    'const payload=scope.vault.getCommittedSavePayload(result);\n    if(!acceptsGrowthWrite(payload))return null;');
  once('vildaPersistScheduleSave(){},syncAdvancedGrowthRowsToBasic(){},refreshEstimatedIntakeVisibility(){}',
    'vildaPersistScheduleSave(){},refreshEstimatedIntakeVisibility(){}');
  once('&&(Bb0=r.lastLoadedData)}catch(Bb1)', '&&(Bb0=activeGrowthPayload(r.lastLoadedData))}catch(Bb1)');
  once('throw d.vildaInvalidJson=!0,d}return i}function St(e,t,a,o)',
    `throw d.vildaInvalidJson=!0,d}
  // Direct form import cannot host clinical review. Keep ambiguous legacy
  // observations in the original file until the vault imports them intact.
  if(r.VildaGrowthMode?.pro()){
    if(!r.VildaGrowthHistory?.clinical)throw currentCaptureUnavailable("growth-history");
    const clinical=r.VildaGrowthHistory.clinical(i);
    if(clinical.growthHistoryReviewRequired)throw Object.assign(
      new Error("Ten plik zawiera wcześniejsze pomiary do sprawdzenia. Wybierz „Importuj pacjentów”, a następnie „Sprawdź pomiary” w Historii."),
      {code:"GROWTH_REVIEW_REQUIRED"});
    return clinical;
  }
  return i
}function St(e,t,a,o)`);
  once('const g=S.code==="IMPORT_LIMIT"?S.message:a.invalidJsonMessage',
    'const g=S.code==="IMPORT_LIMIT"||S.code==="GROWTH_REVIEW_REQUIRED"?S.message:a.invalidJsonMessage');
  once('i.user||i.advanced||i.growthBasic||i.intake','i.user||i.advanced||freeGrowth()&&i.growthBasic||i.intake');
  once('a("advName")||a("basicGrowthName")||a("fullName")','a("advName")||freeGrowth()&&a("basicGrowthName")||a("fullName")');
  once('const o=e.growthBasic&&typeof e.growthBasic=="object"?e.growthBasic:null;', 'const o=freeGrowth()&&e.growthBasic&&typeof e.growthBasic=="object"?e.growthBasic:null;');
  block('function normalizeIncomingMainSessionHistory(', 'function currentVisitAgeFromPayload(',`function normalizeIncomingMainSessionHistory(payload){
  const advanced=payload?.advanced?.data;
  if(Array.isArray(advanced?.measurements))advanced.measurements=be(advanced.measurements);
  return payload;
}
`);
  once('if(f("basicGrowthMeasurements")||mainSessionPanelIsStale())return false;',
    'if(!freeGrowth()||f("basicGrowthMeasurements")||mainSessionPanelIsStale())return false;');
  once('try{write=prepareNewMeasurementBasicArchive(detail)||write}', 'try{if(freeGrowth())write=prepareNewMeasurementBasicArchive(detail)||write}');
  once('let write=restoreNewVisitPlanPal();',`let write=restoreNewVisitPlanPal();
  const archive=r.VildaGrowthMode?.pro()&&measurementArchives.get(r.lastLoadedData);
  // One event publishes the completed advanced form before the save-status
  // listener. A replay must not re-submit a stale observation.
  if(archive&&!archive.published&&f("advMeasurements")&&!conflictsWithPatient(r.lastLoadedData,detail.patientId)){
    archive.published=true;
    write=true;
  }`);
  once('    // The same load can archive both tables and later publish the basic\n      // view from DocPro. Never replace an unrelated row of the same age.',
    '    // Repeating the same archive must not replace another observation.');
  once('  // The advanced editor already archived this observation in the same load\n  // callback. Reuse its identity while preserving the newest basic model.',
    '  // Keep the Free editor’s archive identity, if already available.');
  once('function mergeMainSessionOwnedFields(target,source,previous,previousWriter,scope){\n  if(!source)return;',
    `function mergeMainSessionOwnedFields(target,source,previous,previousWriter,scope){
  if(!source)return;
  source=activeGrowthPayload(source);
  previous=activeGrowthPayload(previous);
`);
  once('delete incoming._vildaClcrSource;',`delete incoming._vildaClcrSource;
  // Do not lend a promoted row identity or a review marker to a new visit.
  if(r.VildaGrowthMode?.pro()){
    if(incoming.user && typeof incoming.user==="object")delete incoming.user.measurementUid;
    delete incoming.growthHistoryReviewRequired;
    carryGrowthVisitMetadata(target,source);
  }`);
  once('MAIN_SESSION_DOM_FIELDS.forEach(function(binding){field(binding[0],','MAIN_SESSION_DOM_FIELDS.forEach(function(binding){if(binding[0]==="growthBasic.name"&&!freeGrowth())return;field(binding[0],');
  once('["growthBasic.data",!!f("basicGrowthMeasurements")||ownsNewMeasurementBasicArchive(target,previous)],',
    '...(freeGrowth()?[["growthBasic.data",!!f("basicGrowthMeasurements")||ownsNewMeasurementBasicArchive(target,previous)]]:[]),');
  once('function captureMainSessionWriteAuthority(){\n  try{\n    if(mainSessionPanelIsStale())return null;',
    'function captureMainSessionWriteAuthority(){\n  try{\n    if(growthPending()||mainSessionPanelIsStale())return null;');
  once('return {panel:panel,ticket:ticket,scoped:scoped,sequence:vildaApplyLoadedDataSequence,generation:saveScopeGeneration};',
    'return {growthGeneration:growthGeneration(),freeGrowth:freeGrowth(),panel:panel,ticket:ticket,scoped:scoped,sequence:vildaApplyLoadedDataSequence,generation:saveScopeGeneration};');
  once('if(!authority||authority.sequence!==vildaApplyLoadedDataSequence||authority.generation!==saveScopeGeneration||mainSessionPanelIsStale())return false;',
    'if(!authority||growthPending()||!confirmedDraft&&authority.growthGeneration!==growthGeneration()||authority.freeGrowth!==freeGrowth()||authority.sequence!==vildaApplyLoadedDataSequence||authority.generation!==saveScopeGeneration||mainSessionPanelIsStale())return false;');
  // A queued operation expires at renewal. A confirmed main draft may
  // still be used with an unchanged panel, account token, plan and scope.
  once('function mainSessionWriteAuthorityCurrent(authority){', 'function mainSessionWriteAuthorityCurrent(authority,confirmedDraft=false){');
  once('&&mainSessionWriteAuthorityCurrent(witness.authority));','&&mainSessionWriteAuthorityCurrent(witness.authority,true));');
  once('||!mainSessionWriteAuthorityCurrent(witness.authority))return;', '||!mainSessionWriteAuthorityCurrent(witness.authority,true))return;');
  once('if(!adapter.writeMainSession(payload))return false;','if(!acceptsGrowthWrite(payload)||!adapter.writeMainSession(payload))return false;');
  once('const vault = r.VildaVault, auth = r.VildaAuthUI, patientId = mainSessionPatientId();',
    'const vault = r.VildaVault, auth = r.VildaAuthUI, patientId = mainSessionPatientId();\n    if(vault&&r.VildaGrowthMode?.pending())return { patientId, vault };');
  once('listen(doc, "vilda:auth-boot-settled", requestResume);',
    'listen(doc, "vilda:auth-boot-settled", requestResume);\n    listen(doc, "vilda:growth-mode-changed", requestResume);');
  once('i=n.readMainSession();\n    if(carrySource', 'i=activeGrowthPayload(n.readMainSession());\n    if(carrySource');
  once('try{const a=f("basicGrowthMeasurements");a&&K', 'try{const a=freeGrowth()&&f("basicGrowthMeasurements");a&&K');
  once(',j(t,"calculateBasicGrowth",[],"calculateBasicGrowth"),', ',freeGrowth()&&j(t,"calculateBasicGrowth",[],"calculateBasicGrowth"),');
  once('function kt(){["name","advName","basicGrowthName","age",', 'function kt(){["name","advName",...(freeGrowth()?["basicGrowthName"]:[]),"age",');
  once('const t=f("basicGrowthMeasurements");t&&K', 'const t=freeGrowth()&&f("basicGrowthMeasurements");t&&K');
  for(const [kind,id] of [['clearAllData','o'],['identityReset','t']]){
    once('try{r.basicGrowthData={measurements:[]}}catch('+id+'){l("vilda_data_import_export:'+kind,
      'try{if(freeGrowth())r.basicGrowthData={measurements:[]}}catch('+id+'){l("vilda_data_import_export:'+kind);
  }
  once('function et(e){if(!(!e||typeof e!="object")){var t=e.user||null;',
    `function et(e){
  // In PRO the current visit and every historical entry have separate
  // ownership, including two observations with identical values and day.
  if(r.VildaGrowthMode?.pro())return;
  if(!(!e||typeof e!="object")){var t=e.user||null;`);
  once(',e.growthBasic&&e.growthBasic.data&&Array.isArray(e.growthBasic.data.measurements)&&(e.growthBasic.data.measurements=Lt(',
    ',freeGrowth()&&e.growthBasic&&e.growthBasic.data&&Array.isArray(e.growthBasic.data.measurements)&&(e.growthBasic.data.measurements=Lt(');
  once('// Only the explicit New action can issue an identity for both copies.', '// Only an explicit New action can issue an identity for an archived observation.');
  once('for(const name of ["advanced","growthBasic","intake"]) {','for(const name of freeGrowth()?["growthBasic","intake"]:["advanced","intake"]) {');
  block('function basicMeasurementCopy(', 'function aa(e,original=e){',`function archiveObservation(payload,original,current) {
  const day=payload.user.measuredAtISO;
  if(validMeasurementDay(day))current.dateISO=day;
  const key=JSON.stringify(current), prior=measurementArchives.get(original);
  if (prior && prior.key===key) {
    if (prior.uid) current.uid=prior.uid;
    return;
  }
  const uid=activeMeasurementId(payload)||newMeasurementUid("m-archive-");
  if (uid) current.uid=uid;
  measurementArchives.set(payload,{key,uid});
}
`);
  once('function aa(e,original=e){if(!e||typeof e!="object")return;',`function activeMeasurementId(payload){
  if(!r.VildaGrowthMode?.pro())return null;
  const uid=payload.user?.measurementUid;
  if(typeof uid==="string"&&uid.trim())return uid;
  const visit=payload.visit?.visitId;
  return typeof visit==="string"&&visit.trim()?"m-visit-"+visit:null;
}
function aa(e,original=e){if(!e||typeof e!="object"||growthPending())return;`);
  once('const previous=monthlyArchiveSlot(rows,s);','const previous=freeGrowth()?monthlyArchiveSlot(rows,s):null;');
  once('archiveIn("advanced");\n    archiveIn("growthBasic");','archiveIn(freeGrowth()?"growthBasic":"advanced");');
  once('Pt(e,Gt_POLA_TOZSAMOSCI),Gt_KLUCZE_TOZSAMOSCI.forEach',
    'Pt(e,freeGrowth()?Gt_POLA_TOZSAMOSCI:Gt_POLA_TOZSAMOSCI.filter(key=>key!=="basicGrowthName")),Gt_KLUCZE_TOZSAMOSCI.forEach');
  once('Gq5_GLOBALS.forEach(function(o){Object.prototype.hasOwnProperty.call(a,o)',
    'Gq5_GLOBALS.forEach(function(o){if(o==="basicGrowthData"&&!freeGrowth())return;Object.prototype.hasOwnProperty.call(a,o)');
  once('basic:present("growthBasic","data")','basic:freeGrowth()&&present("growthBasic","data")');
  once('function Ft(e,t){preflightPatientClinicalFormat(e);','function Ft(e,t){preflightPatientClinicalFormat(e);\n  if(growthPending())return false;');
  once('e=currentClcrForSessionRestore(e,t);','e=currentClcrForSessionRestore(activeGrowthPayload(e),t);');
  once('for(const id of ["advName","basicGrowthName"]){','for(const id of freeGrowth()?["advName","basicGrowthName"]:["advName"]){');
  once('if(!m&&L)["name","advName","basicGrowthName","fullName"].forEach', 'if(!m&&L)["name","advName",...(freeGrowth()?["basicGrowthName"]:[]),"fullName"].forEach');
  once('if(!m&&e.growthBasic){','if(!m&&freeGrowth()&&e.growthBasic){');
  once('try{typeof r.vildaRehydrateBasicGrowthFromState=="function"&&r.vildaRehydrateBasicGrowthFromState(', 'try{freeGrowth()&&typeof r.vildaRehydrateBasicGrowthFromState=="function"&&r.vildaRehydrateBasicGrowthFromState(');
  once(',typeof r.vildaRehydrateBasicGrowthFromState=="function"&&x("rehydrate-basic-from-state"', ',freeGrowth()&&typeof r.vildaRehydrateBasicGrowthFromState=="function"&&x("rehydrate-basic-from-state"');
  once(',e.growthBasic&&e.growthBasic.name!=null&&y(f("basicGrowthName")',',freeGrowth()&&e.growthBasic&&e.growthBasic.name!=null&&y(f("basicGrowthName")');
  once('w=e&&e.growthBasic&&e.growthBasic.data&&Array.isArray','w=freeGrowth()&&e&&e.growthBasic&&e.growthBasic.data&&Array.isArray');
  once('const options=e&&typeof e==="object"?e:{},payload=options.data||r.lastLoadedData;','if(growthPending())return;\n  const options=e&&typeof e==="object"?e:{},payload=activeGrowthPayload(options.data||r.lastLoadedData);');
  once('u=t.data||(typeof a<"u"?a.lastLoadedData:null);if(!u)return;','u=activeGrowthPayload(t.data||(typeof a<"u"?a.lastLoadedData:null));if(!u)return;');
  once(',k(o.getElementById("basicGrowthName"),y,{disabled:!0}),', ',freeGrowth()&&k(o.getElementById("basicGrowthName"),y,{disabled:!0}),');
  once('if(u.growthBasic)if(u.growthBasic.data)', 'if(freeGrowth()&&u.growthBasic)if(u.growthBasic.data)');
  once('try{typeof a<"u"&&typeof a.vildaRehydrateBasicGrowthFromState=="function"', 'try{freeGrowth()&&typeof a<"u"&&typeof a.vildaRehydrateBasicGrowthFromState=="function"');
  once('try{typeof a<"u"&&typeof a.calculateBasicGrowth=="function"', 'try{freeGrowth()&&typeof a<"u"&&typeof a.calculateBasicGrowth=="function"');
});

edit('vilda_session_bridge.js',once=>{
  once('const session = w.VildaPersistence?.readMainSession?.();',
    `if (typeof w.VildaPersistence?.blocksLegacyClinicalRoute === 'function')
      return w.VildaPersistence.blocksLegacyClinicalRoute(id);
    const session = w.VildaPersistence?.readMainSession?.();`);
  once('function p(){for(var e=["name","fullName","advName","basicGrowthName"]',
    'function p(){for(var e=["name","fullName","advName",...(n.VildaGrowthMode?.free()?["basicGrowthName"]:[])]');
});

edit('vilda_persistence_adapter.js',once=>{
  // The reader is shared with the shell, whose own restore can run before
  // a form exists. Never make callers responsible for trimming a raw draft.
  once('function F(e){const t=!(e&&e.ensurePersist===!1),r=y(f(),a.SHARED_USER_DATA,{}),',
    `// Draft routing is local to the storage adapter. Neither the marker nor
// data from a different editor can enter the active clinical payload.
// A legacy draft has no marker and is read through the PRO projection.
let growthEditor=null, growthConflict=false, growthGeneration=0;
function growthPlan(){
  if(!i.VildaGrowthMode||i.VildaGrowthMode.pending())return null;
  return i.VildaGrowthMode.free()?"free":i.VildaGrowthMode.pro()?"pro":null;
}
function growthAccount(){
  try{return i.VildaVault?.getCurrentUser?.()?.userId||null}catch{return null}
}
function isGrowthSessionBlocked(){
  const plan=growthPlan();
  if(plan&&growthEditor&&(growthEditor.plan!==plan||growthEditor.account!==growthAccount()))growthConflict=true;
  return growthConflict;
}
function resetGrowthEditor(){
  growthGeneration++;
  growthEditor=null;
  growthConflict=false;
}
i.document?.addEventListener?.("vilda:user-state-cleared",resetGrowthEditor);
i.document?.addEventListener?.("vilda:growth-mode-changed",function(){
  growthGeneration++;
  isGrowthSessionBlocked();
});
function bindGrowthEditor(plan){
  if(plan&&!growthEditor)growthEditor={plan,account:growthAccount()};
}
function growthDraft(value) {
  if(!value||typeof value!=="object"||Array.isArray(value))return value;
  const plan=growthPlan();
  const marker=value._vildaGrowthPlan;
  if(marker){
    delete value._vildaGrowthPlan;
    if(!plan)return null;
    if(marker!==plan)growthConflict=true;
  }
  if(isGrowthSessionBlocked())return null;
  if(Object.keys(value).length)bindGrowthEditor(plan);
  if(!i.VildaGrowthMode||plan==="free")return value;
  if(!i.VildaGrowthHistory?.project)throw new Error("Nie można odtworzyć szkicu bez weryfikacji historii pomiarów.");
  return i.VildaGrowthHistory.project(value);
}
function growthMayWrite(value) {
  if(i.VildaGrowthMode?.pending()||isGrowthSessionBlocked())return false;
  return !i.VildaGrowthMode?.pro()||i.VildaGrowthHistory?.clean(value)===true;
}
function writeGrowthDraft(storage,key,value){
  const plan=growthPlan();
  if(!plan){
    if(i.VildaGrowthMode||y(storage,key,null)?._vildaGrowthPlan)return false;
    return N(storage,key,value);
  }
  if(!growthMayWrite(value))return false;
  // A freshly opened tool may try to write before reading its own draft.
  const stored=y(storage,key,null);
  if(stored?._vildaGrowthPlan&&stored._vildaGrowthPlan!==plan){growthConflict=true;return false}
  const tick=growthGeneration;
  const raw=j({...value,_vildaGrowthPlan:plan},{storageType:storage,key});
  if(raw==null||tick!==growthGeneration||plan!==growthPlan()||!growthMayWrite(value))return false;
  bindGrowthEditor(plan);
  return b(storage,key,raw);
}
function F(e){const t=!(e&&e.ensurePersist===!1),r=growthDraft(y(f(),a.SHARED_USER_DATA,{})),`);
  once('function ue(e,t){const r=t||{};if(A()||Gp5()||', 'function ue(e,t){const r=t||{};if(A()||Gp5()||!growthMayWrite(e)||');
  once('function Fe(e){return A()||Gp5()||!e||','function Fe(e){return A()||Gp5()||!growthMayWrite(e)||!e||');
  once('return N(f(),a.SHARED_USER_DATA,n)}','return writeGrowthDraft(f(),a.SHARED_USER_DATA,n)}');
  once('?!1:N("session",a.MAIN_SESSION,e)}','?!1:writeGrowthDraft("session",a.MAIN_SESSION,e)}');
  once('function Xe(e){const t=e||{},','function Xe(e){resetGrowthEditor();const t=e||{},');
  const strictDraft = '// Przy weryfikacji pacjenta i usuwaniu starego pomiaru tylko rzeczywisty';
  once(strictDraft, `// For a cold link, an explicitly unspecified sex must block the two
// legacy editors even before plan verification. Return only the routing
// decision for the selected chart, never its draft or permission to write.
function blocksLegacyClinicalRoute(id){
  if(!id||i.sessionStorage?.getItem("vildaCurrentPatientId")!==id)return false;
  const draft=y("session",a.MAIN_SESSION,null);
  if(!draft||draft.patientId&&draft.patientId!==id||draft.visit?.patientId&&draft.visit.patientId!==id)return false;
  return (draft.visit?.patientId||draft.patientId)===id&&draft.user?.sex==="";
}
`+strictDraft);
  once('clearMainSession:Se,readClcrSession:Ke,','blocksLegacyClinicalRoute,clearMainSession:Se,readClcrSession:Ke,');
  once('readMainSession:ke,writeMainSession:Fe,','isGrowthSessionBlocked,growthGeneration:()=>growthGeneration,readMainSession:ke,writeMainSession:Fe,');
  once('return options?.strict ? readSessionDraft(a.MAIN_SESSION) : y("session",a.MAIN_SESSION,null);',
    'return growthDraft(options?.strict ? readSessionDraft(a.MAIN_SESSION) : y("session",a.MAIN_SESSION,null));');
});

edit('vilda_persist_runtime.js',once=>{
  once('function se(){try{const e=A();if(e&&typeof e.readShared=="function")return e.readShared({ensurePersist:!1})||{}',
    `
function Pp_free(){return window.VildaGrowthMode?.free()===true}
function Pp_generation(){return window.VildaPersistence?.growthGeneration?.()||0}
function Pp_pending(){return window.VildaGrowthMode?.pending()===true||window.VildaPersistence?.isGrowthSessionBlocked?.()===true}
function Pp_growth(view){
  if(!view||!window.VildaGrowthMode||Pp_free())return view;
  if(!window.VildaGrowthHistory?.project)throw new Error("Brak weryfikacji historii pomiarów.");
  return window.VildaGrowthHistory.project(view);
}
function se(){try{const e=A();if(e&&typeof e.readShared=="function")return Pp_growth(e.readShared({ensurePersist:!1}))||{}`);
  once('Ce=["name","advName","basicGrowthName","fullName"];', 'Ce=()=>Pp_free()?["name","advName","basicGrowthName","fullName"]:["name","advName","fullName"];');
  once('e.nameLocked||at(Ce)','e.nameLocked||at(Ce())');
  once('e.nameLocked&&Ce.forEach','e.nameLocked&&Ce().forEach');
  once('const view=Object.assign({},original);','const view=Object.assign({},Pp_growth(original));');
  once('advanced.name,view.growthBasic&&view.growthBasic.name,','advanced.name,Pp_free()?view.growthBasic?.name:null,');
  once('function ke(e,t){const o=t&&typeof t=="object"?t:{},a=J(o.currentBasics),',
    `
function Pp_intakeLink(row){
  if(!window.VildaGrowthMode?.pro())return null;
  const uid=row.uid||row.getAttribute?.("data-measurement-uid");
  const dateISO=row.dateISO||row.getAttribute?.("data-measurement-date");
  return uid||dateISO?{...(uid?{uid}:{}),...(dateISO?{dateISO}:{})}:null;
}
function ke(e,t){
  const api=window.VildaDataImportExport;
  if(window.VildaGrowthMode?.pro()&&api?.sanitizeIntakeHistoryEntries)return api.sanitizeIntakeHistoryEntries(e,t);
  const o=t&&typeof t=="object"?t:{},a=J(o.currentBasics),`);
  once('const s=!!d.locked;if(n&&s&&Ie(d,a)||i&&!s&&Ie(d,a))return;const c={ageY:d.ageY',
    'const s=!!d.locked,link=Pp_intakeLink(d),linked=link||d.ghId;if(!linked&&(n&&s&&Ie(d,a)||i&&!s&&Ie(d,a)))return;const c={...link,ageY:d.ageY');
  once('r.has(u)||(r.add(u),l.push(c))}),l}function X(e)', '!linked&&r.has(u)||(linked||r.add(u),l.push(c))}),l}function X(e)');
  once('ghId:String(typeof s.getAttribute=="function"&&s.getAttribute("data-gh-id")||"").trim()',
    '...Pp_intakeLink(s),ghId:String(typeof s.getAttribute=="function"&&s.getAttribute("data-gh-id")||"").trim()');
  once('typeof c.ghId=="string"&&c.ghId.trim()&&typeof g.setAttribute=="function"',`
const link=Pp_intakeLink(c);
if(link?.uid)g.setAttribute?.("data-measurement-uid",link.uid);
if(link?.dateISO)g.setAttribute?.("data-measurement-date",link.dateISO);
typeof c.ghId=="string"&&c.ghId.trim()&&typeof g.setAttribute=="function"`);
  once('function Pp_captureWriter(){\n  try{','function Pp_captureWriter(){\n  try{\n    if(Pp_pending())return null;');
  once('return ticket?{panel:panel,ticket:ticket}:null;', 'return ticket?{panel:panel,ticket:ticket,epoch:Pp_generation(),free:Pp_free()}:null;');
  once('return Pp_canWrite()?{panel:null}:null;','return Pp_canWrite()?{panel:null,epoch:Pp_generation(),free:Pp_free()}:null;');
  once('function Pp_writerCurrent(owner){\n  if(!owner)return false;', 'function Pp_writerCurrent(owner){\n  if(!owner||Pp_pending()||owner.epoch!==Pp_generation()||owner.free!==Pp_free())return false;');
  once('function Pp_canWrite(){\n  try{', 'function Pp_canWrite(){\n  try{\n    if(Pp_pending())return false;');
  once('JSON.stringify(window.lastLoadedData)===JSON.stringify(record)', 'JSON.stringify(Pp_growth(window.lastLoadedData))===JSON.stringify(record)');
  once('o=!!document.getElementById("basicGrowthMeasurements"),','o=Pp_free()&&!!document.getElementById("basicGrowthMeasurements"),');
  once('j(window.lastLoadedData)||window.lastLoadedData:null;', 'j(Pp_growth(window.lastLoadedData))||Pp_growth(window.lastLoadedData):null;');
  once('["name","fullName","advName","basicGrowthName"].map', '["name","fullName","advName",...(Pp_free()?["basicGrowthName"]:[])].map');
  once('function ce(e,odUzytkownika){if(!e||!Pp_przyjmij(odUzytkownika))return;',`function ce(e,odUzytkownika){
  if(!e||!Pp_przyjmij(odUzytkownika))return;
  if(!Pp_free()&&[e.id,e.name].some(key=>/^(?:basicGrowth|growthBasic|growthCalculations|generateCentileChartBasic|toggleGrowthCalculations)/i.test(key)))return;
  `);
  once('const l=e.growthBasic&&e.growthBasic.data&&typeof e.growthBasic.data', 'const l=Pp_free()&&e.growthBasic&&e.growthBasic.data&&typeof e.growthBasic.data');
  once('if(["name","advName","basicGrowthName","fullName"].some(d=>R(r(d)))','if(Ce().some(d=>R(r(d)))');
  once('||He(l.basicGrowthData)||','||Pp_free()&&He(l.basicGrowthData)||');
  once('if(a.basicGrowthData&&typeof a.basicGrowthData=="object")', 'if(Pp_free()&&a.basicGrowthData&&typeof a.basicGrowthData=="object")');
  once('try{typeof window.calculateBasicGrowth=="function"&&window.calculateBasicGrowth()}', 'try{Pp_free()&&typeof window.calculateBasicGrowth=="function"&&window.calculateBasicGrowth()}');
  once('function restoreSharedStateImmediately(){/* P-POWLOKA-ID',`
// Do not consume a shared draft before its account and plan are known.
// Re-read from storage on resume. A patient load or clear wins over startup.
let Pp_waiting=false;
function Pp_cancelWait(){
  if(!Pp_waiting)return;
  Pp_waiting=false;
  document.removeEventListener?.("vilda:growth-mode-changed",Pp_resume);
  document.removeEventListener?.("vilda:user-state-cleared",Pp_cancelWait);
  document.removeEventListener?.("vilda:patient-loaded",Pp_cancelWait);
}
function Pp_resume(){
  if(Pp_waiting&&!Pp_pending()){Pp_cancelWait();Ye()}
}
function restoreSharedStateImmediately(){
  if(Pp_pending()){
    if(!Pp_waiting){
      Pp_waiting=true;
      document.addEventListener("vilda:growth-mode-changed",Pp_resume);
      document.addEventListener("vilda:user-state-cleared",Pp_cancelWait);
      document.addEventListener("vilda:patient-loaded",Pp_cancelWait);
    }
    return;
  }
  Pp_cancelWait();
  /* P-POWLOKA-ID`);
  once('comparisonRestoreAttempted=true;',`
// Unlocking the account can resume this replay between DocPro's capture
// and restore of SGA. Replaying stale controls would emit synthetic edits
// that cancel the clinician's Reset or field clear in the dedicated module.
// Leave its own validation and restore in charge, including on a slow boot.
function Pp_sharedControls(view) {
  if (!window.VildaDocproStatePersistence || !window.vildaSgaBirthPersistApi?.restoreUiState) return view;
  const ui = A()?.readDocproUi?.();
  const marker = ui?.moduleStates?.sgaBirthUi;
  if (marker?.version !== 1 || !marker.ownerId || !ui.moduleStates.sgaBirth ||
      marker.ownerId !== window.VildaVault?.getCurrentUser?.()?.userId ||
      marker.patientId !== ui.patientId || ui.patientId !== window.sessionStorage.getItem("vildaCurrentPatientId")) return view;
  const controls = { ...view };
  for (const group of ["datasetById", "byId", "byName", "radio"]) {
    const values = view[group];
    if (!values || typeof values !== "object") continue;
    controls[group] = Object.fromEntries(Object.entries(values).filter(([key]) => !key.startsWith("sgaBirth")));
  }
  return controls;
}
t=Pp_sharedControls(t);
comparisonRestoreAttempted=true;`);
});
