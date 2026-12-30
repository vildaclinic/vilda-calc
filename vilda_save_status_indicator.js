(function(n){"use strict";var i={HIDDEN:"hidden",NEW_PATIENT:"new_patient",SAVED:"saved",DIRTY:"dirty",SAVING:"saving",ERROR:"error"},oe=["vilda-save-state--hidden","vilda-save-state--new_patient","vilda-save-state--saved","vilda-save-state--dirty","vilda-save-state--saving","vilda-save-state--error"],s=i.HIDDEN,f=null,p=!1,l=null,d=null,v=null,S=null,h=null,z=null,o=null,D=!1;
// P-IMPORT-STATUS: a queued notification belongs to one applyLoadedData operation.
// Confirmed loads and clears invalidate it regardless of renderer speed.
var confirmedApplySequence=0,statusGeneration=0,cancelledSaveGeneration=null,statusPublicationScope=null,statusReadOnly=n.__vildaSaveStatusReadOnly===!0;
// P-KREATOR-ZAPIS-PAUZA: tylko edycja po opublikowaniu bazy może czekać
// na koniec pauzy. Kolejka nie ustanawia nowej bazy i nie przeżywa operacji.
var readyStatusScope=null,scheduledStatusEdit=null,pausedStatusEdit=null,pausedStatusTimer=null,sharedStatusTimer=null,appliedDialog=null;
// Destructive actions inspect the live owner once, without flushing autosave or
// publishing a new status/reference. The existing header keeps its debounce.
var decisionOwnerGeneration=0,decisionScopes=new WeakMap();
// A save is acknowledged by its committed snapshot, never by a later form flush.
// This selector contains no patient payload and is useful only in its own DIX scope.
var committedStatusSelector=null,confirmingSaveOwner=null;
// Szybka ścieżka zapisuje wizytę, nie wybierając pacjenta w formularzu. Jej potwierdzony
// zapis jest bazą porównania tylko dla odczytu formularza sprzed zapisu, tylko dla tego
// samego właściciela i tylko dopóki Gabinet pokazuje to samo pokwitowanie.
var rapidSaved=null;
function rapidSavedReference(owner){
  var item=rapidSaved;
  if(!item||!owner||owner.patientId!==null)return null;
  try{return sameDecisionOwner(item.owner,owner)&&item.isCurrent()===true?item.fingerprint:null}catch{return null}
}
function decisionOwnerBoundary(){decisionOwnerGeneration+=1}
function decisionOwner(){
  var vault=n.VildaVault,unlocked=!!(vault&&typeof vault.isUnlocked==="function"&&vault.isUnlocked()),user=null;
  if(unlocked&&typeof vault.getCurrentUser==="function"){var current=vault.getCurrentUser();user=current&&current.userId||null}
  var token=vault&&typeof vault.captureSyncOperationSession==="function"&&typeof vault.assertSyncOperationSession==="function"?vault.captureSyncOperationSession():null;
  return {generation:decisionOwnerGeneration,vault:vault,userId:user,unlocked:unlocked,guest:n.VildaGuestMode===true,syncToken:token,
    patientId:statusPatientId(),applySequence:currentApplySequence()};
}
function sameDecisionOwner(a,b,expectedPatientId){
  if(a&&a.syncToken)try{a.vault.assertSyncOperationSession(a.syncToken)}catch{return false}
  return !!(a&&b&&a.generation===b.generation&&a.vault===b.vault&&a.userId===b.userId&&
    a.unlocked===b.unlocked&&a.guest===b.guest&&a.applySequence===b.applySequence&&
    (expectedPatientId===undefined?a.patientId===b.patientId:
      b.patientId===expectedPatientId&&(a.patientId===null||a.patientId===expectedPatientId)));
}
function decisionReady(owner,afterSave){
  if(owner.guest||!owner.unlocked)return true;
  if(statusGrowthPending())return false;
  // A completed synchronous clear leaves an autosave quarantine. This live
  // read performs no write and must still inspect any newly entered fields.
  if(!D||n.__vildaPersistRestoring===true||n.__vildaLustroWpis===true)return false;
  if(s===i.SAVING&&!afterSave)return false;
  if(statusPublicationScope&&!(afterSave&&statusPublicationScope.kind==="save"&&
    statusPublicationScope.patientId===owner.patientId&&statusPublicationScope.sequence===owner.applySequence))return false;
  var auth=n.VildaAuthUI,api=n.VildaDataImportExport,dob=n.VildaDobAge,panel=n.VildaPanelPacjent;
  var intake=typeof n.vildaGetIntakeRestoreReadiness==="function"?n.vildaGetIntakeRestoreReadiness():null;
  if(intake&&(intake.pending===true||intake.failed===true))return false;
  return !(auth&&typeof auth.isBootReady==="function"&&!auth.isBootReady())&&
    !(api&&typeof api.isSaveUserDataPending==="function"&&api.isSaveUserDataPending())&&
    !(api&&typeof api.isMainSessionRestorePending==="function"&&api.isMainSessionRestorePending())&&
    !(dob&&typeof dob.restorePending==="function"&&dob.restorePending())&&
    !(panel&&typeof panel.nieaktualny==="function"&&panel.nieaktualny());
}
// Fingerprints are scoped to one growth editor even for an old session.
// Filter keys before any clone so an inactive editor is never consulted.
// Never replace the saved baseline with a partial projection while the
// editor is unknown or the account has switched away from the held draft.
function statusGrowthPending() {
  return n.VildaGrowthMode?.pending?.() === true || n.VildaPersistence?.isGrowthSessionBlocked?.() === true;
}
// A Free form may still recalculate the shared advanced metadata. Compare
// the actual inputs, never the derived calculation fingerprint or forecasts.
function statusGrowthInputs() {
  return n.VildaGrowthMode?.free() ? ["advanced","growthBasic"] : ["advanced"];
}
function statusGrowthSections() {
  return n.VildaGrowthMode?.free() ? ["growthBasic"] : ["advanced"];
}
function statusGrowthPayload(value) {
  if(!value || typeof value!=="object" || Array.isArray(value) || n.VildaGrowthMode?.free()) return value;
  if(n.VildaGrowthHistory?.project) return n.VildaGrowthHistory.project(value);
  // Some pages do not load the vault until sign-in.
  const keys=Object.keys(value);
  if(!keys.some(key=>/^(growthBasic|basicGrowth)/.test(key)))return value;
  return Object.fromEntries(keys.filter(key=>!/^(growthBasic|basicGrowth)/.test(key)).map(key=>[key,value[key]]));
}
function decisionClone(value){return value==null?value:JSON.parse(JSON.stringify(statusGrowthPayload(value)))}
function decisionAssessmentHasData(value){
  if(value==null||value==="")return false;
  if(typeof value!=="object")return true;
  if(value.version!==undefined&&value.version!==1)return true;
  var copy=decisionClone(value);delete copy.version;delete copy.sex;
  return M(copy)!==undefined;
}
function decisionHasData(value){
  var copy=decisionClone(value),user=copy&&copy.user||{},puberty=copy&&copy.puberty;
  var assessment=decisionAssessmentHasData(user.pubertyAssessment),legacy=user.tannerStage!=null&&String(user.tannerStage).trim()!=="";
  if(!assessment)delete user.pubertyAssessment;
  var additional=assessment||legacy||!!(puberty&&typeof puberty==="object"&&M(puberty)!==undefined);
  if(typeof n.hasMeaningfulMainSessionData==="function")return ae(copy)||additional;
  return statusSharedSessionHasPatient(copy)||additional;
}
function decisionFingerprint(value){
  var core=P(decisionClone(value)),ownsClcr=!!(n.document&&typeof n.document.getElementById==="function"&&n.document.getElementById("clcrForm"));
  // E() deliberately reads the separate renal session on other pages. A stale
  // nested main draft must not become a new renal edit merely by opening Clear.
  var clcr=ownsClcr?core&&core.clcr:ne();
  if(core&&Object.prototype.hasOwnProperty.call(core,"clcr"))delete core.clcr;
  b(core);
  return JSON.stringify(te({core:core,clcr:clcr?X(P(decisionClone(clcr))):null}));
}
function committedStatusFingerprint(value){
  var core=P(decisionClone(value)),clcr=core&&core.clcr;
  if(!core||typeof core!=="object")return null;
  delete core.clcr;b(core);
  return JSON.stringify(te({core:core,clcr:clcr?X(P(decisionClone(clcr))):null}));
}
// A confirmed first save may bind the already allocated clinical encounter to
// its patient. Compare detached values only; no other visit field is an alias.
function decisionClinicalVisit(value){
  var visit=value&&value.visit;
  return visit&&visit.version===1&&typeof visit.visitId==="string"&&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(visit.visitId)&&
    typeof visit.clinicalDateISO==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(visit.clinicalDateISO)&&
    typeof visit.createdAtISO==="string"&&Number.isFinite(Date.parse(visit.createdAtISO))&&
    (visit.origin==="explicit"||visit.origin==="legacy-inferred")?visit:null;
}
// New measurement archives one dated observation in the active growth table.
// On a repeat visit, DIX (Lt) can omit this exact same-day point on Save
// while the controls still display it. Compare only a detached copy. Keep
// the actual reference and the full form fingerprint for pending operations.
function withoutCurrentMeasurementMirror(current,reference,patientId){
  if(!patientId||!reference||!current||current===reference||!current.includes('"uid":"m-archive-'))return current;
  try{
    const live=JSON.parse(current),core=live.core,visit=decisionClinicalVisit(core);
    if(!visit||visit.patientId!==patientId||core.patientId!=null&&core.patientId!==patientId)return current;
    const {age,ageMonths=0,height,weight,measuredAtISO:day}=core.user;
    if(!Number.isInteger(age)||age<0||!Number.isInteger(ageMonths)||ageMonths<0||ageMonths>11||
       !Number.isFinite(height)||height<=0||
       !Number.isFinite(weight)||weight<=0||typeof day!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(day))return current;
    // Validate the literal calendar date, independently of the device time zone.
    const [year,month,date]=day.split("-").map(Number),parsed=new Date(day+"T12:00:00.000Z");
    if(parsed.getUTCFullYear()!==year||parsed.getUTCMonth()+1!==month||parsed.getUTCDate()!==date)return current;
    const months=age*12+ageMonths;
    for(const table of statusGrowthSections().map(name=>core[name])){
      const rows=table?.data?.measurements;
      if(!Array.isArray(rows))return current;
      // Do not choose among competing observations. DIX keeps these as well.
      const candidates=rows.filter(row=>row&&(!row.dateISO||row.dateISO===day)&&
        (Number.isFinite(row.ageMonths)?Math.round(row.ageMonths):Math.round(row.ageYears*12))===months&&
        Math.abs(row.height-height)<=0.05&&Math.abs(row.weight-weight)<=0.05);
      if(candidates.length!==1)return current;
      const row=candidates[0];
      if(typeof row.uid!=="string"||!/^m-archive-(?:[a-f0-9]{32}|[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})$/.test(row.uid)||
         rows.some(other=>other!==row&&other?.uid===row.uid)||
         reference.includes('"uid":"'+row.uid+'"'))return current;
      // Exactly the fields produced by archiveObservation. Notes, bone age,
      // GH links, a different day or even a small numerical edit stay visible.
      if(Object.keys(row).length!==6||row.ageMonths!==months||row.ageYears!==age+ageMonths/12||
         row.dateISO!==day||row.height!==height||row.weight!==weight)return current;
      rows.splice(rows.indexOf(row),1);
    }
    return JSON.stringify(M(live));
  }catch{return current}
}
// Growth controls restore whole months, then derive decimal years. Old
// observations can lack that projection or store it to two decimal places.
// Amend only this parsed copy of the reference. The full comparison below
// still checks the visit, order, ids, dates, annotations and values.
function projectSavedGrowthAges(saved,live){
  let changed=false;
  for(const name of statusGrowthSections()){
    const stored=saved[name]?.data?.measurements,rows=live?.[name]?.data?.measurements;
    if(!Array.isArray(stored)||!Array.isArray(rows)||stored.length!==rows.length)continue;
    // P-STATUS-WIERSZ: the PRO table saves its rows as they stand, so an older
    // measurement added at the bottom is last. A reopened visit shows them by
    // age. Give this copy the same order. It is stable: two measurements of one
    // month that changed places still differ.
    const byAge=list=>list.every((row,i)=>!i||list[i-1].ageMonths<=row?.ageMonths);
    if(!byAge(stored)&&byAge(rows)&&stored.every(row=>Number.isSafeInteger(row?.ageMonths)&&row.ageMonths>=0)){
      stored.sort((a,b)=>a.ageMonths-b.ageMonths);
      changed=true;
    }
    for(let i=0;i<stored.length;i++){
      const source=stored[i],row=rows[i],months=source?.ageMonths;
      // A saved row also keeps its former table position. A measurement accepted
      // from the database has none until the visit is reopened. Drop only the
      // saved position of a row that now stands exactly in place.
      if(Number.isSafeInteger(source?.domIndex)&&source.domIndex>=0&&row&&row.domIndex===undefined){
        delete source.domIndex;
        changed=true;
      }
      if(!Number.isSafeInteger(months)||months<0||row?.ageMonths!==months||
         !(Number.isFinite(source.height)||Number.isFinite(source.weight))||source.ageYears===row.ageYears)continue;
      // Only accept the exact calculation from the form. Rounding two
      // arbitrary ages to the same month could hide a genuine correction.
      const years=months/12,displayed=Math.floor(years)+(months%12)/12;
      if(row.ageYears!==years&&row.ageYears!==displayed)continue;
      if(source.ageYears!==undefined&&source.ageYears!==Number(years.toFixed(2))&&
         source.ageYears!==years&&source.ageYears!==displayed)continue;
      source.ageYears=row.ageYears;
      changed=true;
    }
  }
  return changed;
}
// DocPro can display an uncomputed SGA card from the perinatal fields of a
// visit with no birth record. After F5 the same card may be in the shared
// draft. Compare that one projection against a detached copy of the saved
// visit. Never remove an existing birth, mutate a reference or weaken the
// exact fingerprints used by pending saves and patient switches.
function matchesSavedVisit(current,reference,patientId){
  current=withoutCurrentMeasurementMirror(current,reference,patientId);
  if(current===reference)return true;
  if(!patientId||!current||!reference)return false;
  const birth=current.includes('"birth":')&&reference.includes('"perinatal":');
  const growth=current.includes('"ageYears":')&&reference.includes('"measurements":');
  if(!birth&&!growth)return false;
  try{
    const saved=JSON.parse(reference),core=saved.core,visit=decisionClinicalVisit(core);
    if(!visit||visit.patientId!==patientId||core.patientId!=null&&core.patientId!==patientId)return false;
    if(growth&&projectSavedGrowthAges(core,JSON.parse(current).core)&&JSON.stringify(M(saved))===current)return true;
    if(!birth||core.birth!==undefined)return false;
    const source=core.perinatal,sex=core.user?.sex;
    if(!source||typeof source!=="object"||Array.isArray(source))return false;
    // sga_birth_module.js: untouched controls use Niklasson and day zero.
    const expected={sourceChoice:"niklasson",sourceKeys:["niklasson"],days:"0"};
    if(["M","male"].includes(sex))expected.sex="male";
    else if(["F","K","f","female"].includes(sex))expected.sex="female";
    else if(sex!==undefined)return false;
    for(const [field,key] of [["weeks","gestationalWeeks"],["weight","birthWeightG"],
      ["length","birthLengthCm"],["head","birthHeadCircCm"]]){
      const raw=source[key];
      if(raw===undefined)continue;
      if(typeof raw!=="string"&&!Number.isFinite(raw))return false;
      expected[field]=String(raw);
    }
    // As in Bsd_dni, the select retains its default when weeks are absent.
    const days=source.gestationalDays;
    if(expected.weeks?.trim()&&(typeof days==="string"||Number.isFinite(days))&&/^[0-6]$/.test(String(days).trim())){
      expected.days=String(days).trim();
    }
    if(!expected.weeks&&!expected.weight&&!expected.length&&!expected.head)return false;
    core.birth=expected;
    return JSON.stringify(M(saved))===current;
  }catch{return false}
}
function decisionBindOwnVisitOwners(before,live,patientId){
  var changed=false,a=decisionClinicalVisit(before),b=decisionClinicalVisit(live);
  if(a&&b&&a.visitId===b.visitId&&a.patientId==null&&b.patientId===patientId){a.patientId=patientId;changed=true}
  a=before&&before.user&&before.user.pubertyAssessmentVisit;b=live&&live.user&&live.user.pubertyAssessmentVisit;
  if(a&&b&&a.version===1&&b.version===1&&typeof a.visitId==="string"&&a.visitId&&
    a.visitId===b.visitId&&a.ownerPatientId==null&&b.ownerPatientId===patientId){a.ownerPatientId=patientId;changed=true}
  return changed;
}
function decisionCommittedReference(value,owner,reference,api){
  try{
    if(!committedStatusSelector||!reference||!api||typeof api.getCommittedSaveWitness!=="function")return reference;
    var witness=api.getCommittedSaveWitness(committedStatusSelector);
    if(!witness||witness.patientId!==owner.patientId||witness.sourcePatientId!==null||
      committedStatusFingerprint(witness.payload)!==reference)return reference;
    var copy=JSON.parse(reference);
    // Creating a patient binds the already existing examination to its new PID.
    // It does not acknowledge a different examination or any clinical edit.
    if(decisionBindOwnVisitOwners(copy.core,value,owner.patientId))return JSON.stringify(te(copy));
  }catch{}
  return reference;
}
function decisionOwnSaveReference(value,owner,reference,api){
  // Match the complete actual committed payload before aliasing one legacy
  // fallback on detached comparison data. Stored/header references stay exact.
  try{
    if(!value.user||value.user.age!==null||!reference||!api||typeof api.getOwnSaveBlankAgeComparison!=="function")return reference;
    var witness=api.getOwnSaveBlankAgeComparison();
    if(!witness||witness.patientId!==owner.patientId)return reference;
    var savedFingerprint=committedStatusFingerprint(witness.payload);
    if(savedFingerprint!==reference){
      // The existing new-patient save handoff may bind this exact examination
      // in the normal session publisher before this detached age comparison.
      if(witness.sourcePatientId!==null)return reference;
      var saved=JSON.parse(savedFingerprint);
      if(!decisionBindOwnVisitOwners(saved.core,value,owner.patientId))return reference;
      if(JSON.stringify(te(saved))!==reference)return reference;
    }
    var copy=JSON.parse(reference),user=copy&&copy.core&&copy.core.user;
    if(!user||user.age!==0)return reference;
    delete user.age;
    return JSON.stringify(te(copy));
  }catch{return reference}
}
function decisionOwnSaveAutomaticPalReference(value,owner,reference,rawReference,api){
  // A page without PAL inputs can display defaults synthesized on load from
  // missing legacy fields. Only the real producer's scoped proof permits this
  // detached comparison alias; imported/manual PAL and the stored ref stay exact.
  try{
    if(!rawReference||!api||typeof api.getOwnSaveAutomaticPalComparison!=="function")return reference;
    var witness=api.getOwnSaveAutomaticPalComparison(value);
    if(!witness||witness.patientId!==owner.patientId||committedStatusFingerprint(witness.payload)!==rawReference)return reference;
    var copy=JSON.parse(reference);
    if(!copy.core)return reference;
    copy.core.plan=copy.core.plan||{};copy.core.plan.palFactor=witness.planPal;
    copy.core.intake=copy.core.intake||{};copy.core.intake.pal=witness.intakePal;
    return JSON.stringify(te(copy));
  }catch{return reference}
}
// Generic calculator preferences have never belonged to the stored status
// fingerprint. In an open encounter compare the actual documentable choices
// to the exact vault revision, including on reload of an older tab. An
// untouched select and the native default mean the same thing on partial pages.
function withVisitBisphos(fingerprint, selection){
  if(!fingerprint||!selection)return fingerprint;
  const choices={};
  if(selection.indication&&selection.indication!=="oi")choices.indication=selection.indication;
  if(selection.drug)choices.drug=selection.drug;
  if(selection.doseNumber&&selection.doseNumber!=="first")choices.doseNumber=selection.doseNumber;
  if(!Object.keys(choices).length)return fingerprint;
  const value=JSON.parse(fingerprint);
  if(!value.core)return fingerprint;
  value.core.bisphos=choices;
  return JSON.stringify(te(value));
}
function visitBisphosBaseline(visit){
  if(!visit?.patientId||!visit.visitId)return undefined;
  try{
    const encounter=n.VildaHomeEncounter||n.parent?.VildaShell?.captureHomeVisitWriter?.(n)?.encounter;
    return encounter?.getVisitBisphosBaseline?.(visit.patientId,visit.visitId);
  }catch{return undefined}
}
// P-PRO-HISTORY: a lasting plan conflict is not a wait. The decision stays not
// ready (nothing may be saved, compared or loaded), but the guard can offer to
// discard the data. Any operation still in progress keeps the ordinary refusal;
// an unfinished intake calculation is cancelled by the clear itself.
function decisionPlanConflict(owner){
  try{
    if(!owner||owner.guest||!owner.unlocked||n.VildaGrowthMode?.pending?.()!==false||n.VildaPersistence?.isGrowthSessionBlocked?.()!==true)return null;
    if(n.__vildaPersistRestoring===true||n.__vildaLustroWpis===true)return null;
    var auth=n.VildaAuthUI,api=n.VildaDataImportExport,dob=n.VildaDobAge,panel=n.VildaPanelPacjent;
    if(auth?.isBootReady?.()===false||api?.isSaveUserDataPending?.()===true||api?.isMainSessionRestorePending?.()===true||
      dob?.restorePending?.()===true||panel?.nieaktualny?.()===true)return null;
    return api?.growthConflictContent?.()||null;
  }catch{return null}
}
// The answer belongs to the same account, patient and plan change. New data
// found after "nothing to discard" needs its own question.
function isCurrentPlanConflict(scope){
  var original=decisionScopes.get(scope);
  if(!original?.planConflict)return false;
  try{
    var content=decisionPlanConflict(original.owner);
    return !!content&&(content==="empty"||original.planConflict==="draft")&&
      n.VildaPersistence.growthGeneration()===original.planGeneration&&sameDecisionOwner(original.owner,decisionOwner());
  }catch{return false}
}
function readCurrentDecision(afterSave){
  var owner,generation=statusGeneration,state=i.HIDDEN,reference=null,fingerprint=null,ready=false,readAt=Date.now();
  try{
    owner=decisionOwner();
    if(owner.guest||!owner.unlocked){ready=true}
    else if(decisionReady(owner,afterSave)){
      var persistence=n.VildaPersistence,base=persistence&&typeof persistence.readMainSession==="function"?decisionClone(persistence.readMainSession()):null;
      var api=n.VildaDataImportExport,value;
      if(api&&typeof api.captureCurrentUserDataReadOnly==="function")value=api.captureCurrentUserDataReadOnly({base:base});
      else if(statusReadOnly&&typeof n.collectUserData!=="function")value=base;
      else throw new Error("Bieżący odczyt formularza jest niedostępny.");
      if(!value||typeof value!=="object")throw new Error("Brak bieżącego odczytu formularza.");
      var ref=k();
      if(!owner.patientId||ref&&typeof ref.patientId==="string"&&ref.patientId&&ref.patientId!==owner.patientId)ref=null;
      reference=ref&&typeof ref.fp==="string"&&ref.fp?ref.fp:null;
      var rawReference=reference;
      reference=decisionCommittedReference(value,owner,reference,api);
      reference=decisionOwnSaveReference(value,owner,reference,api);
      reference=decisionOwnSaveAutomaticPalReference(value,owner,reference,rawReference,api);
      fingerprint=decisionFingerprint(value);
      const bisphos=visitBisphosBaseline(value.visit);
      if(bisphos!==undefined){
        reference=withVisitBisphos(reference,bisphos);
        fingerprint=withVisitBisphos(fingerprint,value.bisphos);
      }
      // Unchanged since a confirmed rapid intake save: this unbound form is its saved copy.
      if(reference===null&&fingerprint!==null&&fingerprint===rapidSavedReference(owner))reference=fingerprint;
      state=reference!==null?(matchesSavedVisit(fingerprint,reference,owner.patientId)&&!statusGrowthChanged(value,ref?.growth)?i.SAVED:i.DIRTY):(decisionHasData(value)?i.NEW_PATIENT:i.HIDDEN);
      ready=sameDecisionOwner(owner,decisionOwner())&&generation===statusGeneration&&decisionReady(owner,afterSave);
    }
  }catch{ready=false}
  var planConflict=ready?null:decisionPlanConflict(owner),scope=Object.freeze({});
  decisionScopes.set(scope,{owner:owner,generation:generation,reference:reference,fingerprint:fingerprint,ready:ready,state:state,readAt:readAt,
    planConflict:planConflict,planGeneration:planConflict?n.VildaPersistence.growthGeneration():null});
  return Object.freeze(planConflict?{ready:ready,state:state,scope:scope,planConflict:planConflict}:{ready:ready,state:state,scope:scope});
}
// P-WIZYTA-PRZYDZIAL (2026-11-19): the read-only decision never allocates an
// encounter, but autosave and the status checks do (VildaVisitContext.capture)
// as soon as the form holds patient data. If that first allocation lands while
// the unsaved-changes dialog is open, the doctor changed nothing, yet the exact
// comparison reported "Formularz zmienił się" and cancelled the action (e.g. the
// Terminarz → DocPro GH jump). Only this one difference is accepted: the decision
// had no visit, the live form now has a new explicit visit of the same patient,
// created after the decision was read, and everything else is identical. A
// loaded, replaced or foreign visit and any field edit stay a changed form.
// "Same patient" includes an unbound visit (patientId still null), which the
// collector allocates when the form is not tied to the loaded record yet.
function decisionOnlyAllocatedVisit(original,current){
  try{
    if(typeof original.fingerprint!=="string"||typeof current.fingerprint!=="string")return false;
    var before=JSON.parse(original.fingerprint),after=JSON.parse(current.fingerprint);
    if(!before||!after||!before.core||!after.core||Object.prototype.hasOwnProperty.call(before.core,"visit"))return false;
    var visit=decisionClinicalVisit(after.core);
    // An unbound visit (no patient yet: the form is not tied to the loaded record) claims no patient.
    if(!visit||visit.origin!=="explicit"||visit.patientId!=null&&visit.patientId!==(original.owner&&original.owner.patientId||null))return false;
    if(!(typeof original.readAt==="number"&&Date.parse(visit.createdAtISO)>=original.readAt))return false;
    delete after.core.visit;
    return JSON.stringify(te(after))===JSON.stringify(te(before));
  }catch{return false}
}
function notifyRapidVisitSaved(detail){
  rapidSaved=null;
  var original=detail&&detail.scope&&decisionScopes.get(detail.scope);
  if(statusReadOnly||!original||!original.ready||original.state!==i.NEW_PATIENT||!original.owner||original.owner.patientId!==null||
    typeof original.fingerprint!=="string"||typeof detail.isCurrent!=="function"||typeof detail.patientId!=="string"||!detail.patientId)return false;
  rapidSaved={owner:original.owner,fingerprint:original.fingerprint,isCurrent:detail.isCurrent};
  l=typeof detail.savedAtISO==="string"&&detail.savedAtISO?detail.savedAtISO:new Date().toISOString();
  d=null;v=typeof detail.name==="string"&&detail.name?detail.name:null;h=null;
  if(o){clearTimeout(o);o=null}
  if(!renderCurrentStatusDecision(true))j();
  return s===i.SAVED;
}
function getCurrentDecision(){return readCurrentDecision(false)}
function isCurrentDecision(scope){
  var original=decisionScopes.get(scope);
  if(!original||!original.ready)return false;
  var latest=readCurrentDecision(false),current=decisionScopes.get(latest.scope);
  return latest.ready&&sameDecisionOwner(original.owner,current.owner)&&original.generation===current.generation&&
    original.reference===current.reference&&(original.fingerprint===current.fingerprint||decisionOnlyAllocatedVisit(original,current));
}
// A failed native write publishes a new status generation, and so does a save
// the doctor cancelled in the question about changed measurements. A user can retry
// the same draft only while its author, visit, reference and payload still match.
function getUnchangedDecisionAfterSaveError(scope){
  if(s!==i.ERROR&&cancelledSaveGeneration!==statusGeneration)return null;
  var original=decisionScopes.get(scope);
  if(!original?.ready||!original.fingerprint||![i.DIRTY,i.NEW_PATIENT].includes(original.state))return null;
  var latest=readCurrentDecision(false),current=decisionScopes.get(latest.scope);
  return latest.ready&&current.state===original.state&&sameDecisionOwner(original.owner,current.owner)&&
    current.reference===original.reference&&current.fingerprint===original.fingerprint?latest:null;
}
function isCurrentDecisionOwner(scope){
  var original=decisionScopes.get(scope);
  if(!original||!original.ready)return false;
  try{return sameDecisionOwner(original.owner,decisionOwner())}catch{return false}
}
// P-WIZYTA-ZMIANA-PACJENTA (decyzja właściciela 2026-12-08): an answer given in
// another pane about unsaved changes holds only for exactly those changes. The
// next load has already advanced the apply sequence when Start checks it, so
// this compares everything else: account session, vault, patient, state,
// reference and form content. Read-only, like isCurrentDecision.
function isSameDecisionContent(scope){
  var original=decisionScopes.get(scope),a=original&&original.owner;
  if(!original||!original.ready||!a||typeof original.fingerprint!=="string")return false;
  try{
    if(a.syncToken)a.vault.assertSyncOperationSession(a.syncToken);
    var latest=readCurrentDecision(false),current=decisionScopes.get(latest.scope),b=current&&current.owner;
    return !!(latest.ready&&b&&a.generation===b.generation&&a.vault===b.vault&&a.userId===b.userId&&
      a.unlocked===b.unlocked&&a.guest===b.guest&&a.patientId===b.patientId&&current.state===original.state&&
      current.reference===original.reference&&current.fingerprint===original.fingerprint);
  }catch{return false}
}
// The committed record this receipt confirms, only while it is also the current saved reference.
function decisionCommittedProof(current,receipt){
  if(receipt?.saved!==true||committedStatusSelector?.patientId!==receipt.patientId||
     committedStatusSelector.snapshotId!==receipt.snapshotId||committedStatusSelector.applySequence!==current.owner.applySequence)return null;
  try{
    const proof=n.VildaDataImportExport?.getCommittedSaveWitness?.(committedStatusSelector);
    return proof?.patientId===receipt.patientId&&proof.snapshotId===receipt.snapshotId?committedStatusFingerprint(proof.payload):null;
  }catch{return null}
}
function decisionContentAfterSave(original,current,receipt){
  if((original.fingerprint===current.fingerprint||decisionOnlyAllocatedVisit(original,current))&&current.reference===current.fingerprint)return true;
  // The live form must still match the exact submission. Only the matching
  // receipt may account for the two redundant rows omitted by this save.
  if(original.fingerprint===current.fingerprint&&receipt?.saved===true&&current.reference&&
     original.owner.patientId===receipt.patientId&&
     withoutCurrentMeasurementMirror(current.fingerprint,current.reference,receipt.patientId)===current.reference){
    return decisionCommittedProof(current,receipt)===current.reference;
  }
  // P-BRAMA-WIEK-DZIEN: „Przyjmij dane z bazy” puts the accepted measurements into the form as a part of
  // this very save, so the form no longer equals the submission. It must equal the whole committed record
  // instead: anything entered in the meantime still stops the action.
  if(receipt?.saved===true&&receipt.acceptedHistory===true&&original.owner.patientId===receipt.patientId&&current.state===i.SAVED){
    const committed=decisionCommittedProof(current,receipt);
    return committed!==null&&committed===k()?.fp;
  }
  // The actual new-patient save binds this existing examination to its new PID.
  // Only that confirmed handoff may add its owner on detached comparisons.
  if(!receipt||receipt.saved!==true||original.owner.patientId!==null||original.state!==i.NEW_PATIENT)return false;
  try{
    var before=JSON.parse(original.fingerprint),after=JSON.parse(current.fingerprint),reference=JSON.parse(current.reference);
    var patientId=receipt.patientId;
    decisionBindOwnVisitOwners(before.core,after.core,patientId);
    decisionBindOwnVisitOwners(reference.core,after.core,patientId);
    // The read-only preflight never allocates an encounter. If the native save
    // allocated the first one, only its exact committed witness can account for
    // that addition. Existing visits, dates, provenance and clinical edits are
    // still compared in full; this never blesses another visit's payload.
    if(before.core&&!Object.prototype.hasOwnProperty.call(before.core,"visit")){
      var liveVisit=decisionClinicalVisit(after.core),referenceVisit=decisionClinicalVisit(reference.core);
      var api=n.VildaDataImportExport,witness=api&&typeof api.getCommittedSaveWitness==="function"&&committedStatusSelector?
        api.getCommittedSaveWitness(committedStatusSelector):null;
      var committedVisit=decisionClinicalVisit(witness&&witness.payload);
      if(liveVisit&&referenceVisit&&committedVisit&&liveVisit.origin==="explicit"&&liveVisit.patientId===patientId&&
        witness.sourcePatientId===null&&witness.patientId===patientId&&witness.snapshotId===receipt.snapshotId&&
        JSON.stringify(te(liveVisit))===JSON.stringify(te(referenceVisit))&&
        JSON.stringify(te(liveVisit))===JSON.stringify(te(committedVisit))){delete after.core.visit;delete reference.core.visit}
    }
    var fingerprint=JSON.stringify(te(after));
    return JSON.stringify(te(before))===fingerprint&&JSON.stringify(te(reference))===fingerprint;
  }catch{return false}
}
// Compare a specific submitted form with the live form after its reference has
// changed. The caller independently verifies the exact native committed receipt.
function isSubmittedFormCurrent(scope) {
  const original=decisionScopes.get(scope),latest=readCurrentDecision(true),live=decisionScopes.get(latest.scope);
  return !!(original&&original.ready&&latest.ready&&sameDecisionOwner(original.owner,live.owner)&&
    typeof original.fingerprint==="string"&&original.fingerprint===live.fingerprint);
}
function isCurrentDecisionAfterSave(scope,receipt){
  var original=decisionScopes.get(scope),patientId=receipt&&receipt.patientId;
  if(!original||!original.ready||!original.owner||!original.owner.unlocked||original.owner.guest||
    receipt&&receipt.referenceVerified===false||typeof patientId!=="string"||!patientId)return false;
  var latest=readCurrentDecision(true),current=decisionScopes.get(latest.scope);
  return latest.ready&&sameDecisionOwner(original.owner,current.owner,patientId)&&
    decisionContentAfterSave(original,current,receipt);
}
function captureStatusScope(){
  return {patientId:statusPatientId(),applySequence:currentApplySequence(),generation:statusGeneration,fingerprint:f};
}
function sameStatusScope(a,b){
  return !!(a&&b&&a.patientId===b.patientId&&a.applySequence===b.applySequence&&a.generation===b.generation);
}
function clearPausedStatusEdit(){
  if(pausedStatusTimer!==null)n.clearTimeout(pausedStatusTimer);
  pausedStatusTimer=null;pausedStatusEdit=null;
}
function markStatusReferenceReady(){
  var scope=captureStatusScope();
  readyStatusScope=f!==null&&Number.isSafeInteger(scope.applySequence)?scope:null;
}
function statusEditBlocked(){
  try{
    var vault=n.VildaVault,panel=n.VildaPanelPacjent;
    return !D||n.VildaGuestMode===!0||n.__vildaPersistRestoring===!0||n.__vildaLustroWpis===!0||
      Date.now()<Number(n.__vildaPersistClearUntil||0)||
      !!(vault&&typeof vault.isUnlocked==="function"&&!vault.isUnlocked())||
      !!(panel&&typeof panel.nieaktualny==="function"&&panel.nieaktualny());
  }catch{return !0}
}
function statusPauseRemaining(){
  try{return Math.max(0,Number(n.__vildaPersistPauseUntil||0)-Date.now())}catch{return 0}
}
function canDeferStatusEdit(scope){
  // Gotowość identyfikuje opublikowaną referencję przez pacjenta, generację i odcisk.
  // Odtworzenie sesji może zwiększyć sekwencję; pełny token samej edycji nadal musi zgadzać się z bieżącym przed i po zapisie.
  return !!(scope&&readyStatusScope&&Number.isSafeInteger(scope.applySequence)&&scope.applySequence>=0&&
    scope.patientId===readyStatusScope.patientId&&scope.generation===readyStatusScope.generation)&&
    sameStatusScope(scope,captureStatusScope())&&scope.fingerprint===f&&readyStatusScope.fingerprint===f&&!statusEditBlocked();
}
function runPausedStatusEdit(){
  var scope=pausedStatusEdit;
  pausedStatusTimer=null;
  if(!canDeferStatusEdit(scope)){clearPausedStatusEdit();return}
  var remaining=statusPauseRemaining();
  if(remaining>0){pausedStatusTimer=n.setTimeout(runPausedStatusEdit,remaining);return}
  pausedStatusEdit=null;
  // Sesja może nadal zawierać stary pomiar. Najpierw utrwalamy aktualny
  // formularz, potem porównujemy go z zachowaną bazą; f pozostaje bez zmian.
  compareStatusAfterPersist(scope);
}
function compareStatusAfterPersist(scope){
  if(!canDeferStatusEdit(scope))return;
  C();
  if(canDeferStatusEdit(scope))B();
}
function deferStatusEdit(scope){
  if(!canDeferStatusEdit(scope))return;
  clearPausedStatusEdit();
  pausedStatusEdit=scope;
  pausedStatusTimer=n.setTimeout(runPausedStatusEdit,Math.max(1,statusPauseRemaining()));
}
// P-CHIP-POWLOKA: odtworzenie i pokazanie panelu czytają wspólną bazę.
// Nie zapisują formularza ukrytej ramki ani nie uznają bieżącej sesji za zapis.
function isReadyForSharedReference(){return statusPublicationScope===null&&statusFormReady()}
function statusFormReady(){
  if(!D||n.VildaGuestMode===!0||statusGrowthPending())return false;
  try{
    var vault=n.VildaVault,auth=n.VildaAuthUI,api=n.VildaDataImportExport,dob=n.VildaDobAge,panel=n.VildaPanelPacjent;
    return !(vault&&typeof vault.isUnlocked==="function"&&!vault.isUnlocked())&&
      !(auth&&typeof auth.isBootReady==="function"&&!auth.isBootReady())&&
      n.__vildaPersistRestoring!==!0&&Date.now()>=Number(n.__vildaPersistClearUntil||0)&&
      !(api&&typeof api.isMainSessionRestorePending==="function"&&api.isMainSessionRestorePending())&&
      !(dob&&typeof dob.restorePending==="function"&&dob.restorePending())&&
      !(panel&&typeof panel.nieaktualny==="function"&&panel.nieaktualny());
  }catch{return false}
}
function adoptSharedStatusReference(){
  var ref=k(),id=statusPatientId();
  if(ref&&typeof ref.patientId==="string"&&ref.patientId&&ref.patientId!==id)ref=null;
  var next=ref&&typeof ref.fp==="string"&&ref.fp?ref.fp:null;
  if(f!==next){clearPausedStatusEdit();readyStatusScope=null}
  f=next;savedGrowth=next?ref.growth:null;p=!!(next&&ref.dirty);
  l=next?ref.savedAtISO||null:null;d=next?ref.snapshotCount||null:null;v=next?ref.patientName||null:null;
  if(next)markStatusReferenceReady();
  return next!==null;
}
function statusOwnsVisibleForm(){
  if(statusReadOnly)return false;
  try{
    var parent=n.parent;
    if(!parent||parent===n)return true;
    var panes=parent.document&&parent.document.querySelectorAll("#appPanes iframe.app-pane");
    if(!panes||!panes.length)return false;
    var visible=[];
    for(var index=0;index<panes.length;index++){
      var pane=panes[index];
      if(pane.isConnected===false||pane.hidden)continue;
      var style=typeof parent.getComputedStyle==="function"?parent.getComputedStyle(pane):pane.style;
      if(style&&(style.display==="none"||style.visibility==="hidden"))continue;
      visible.push(pane);
    }
    return visible.length===1&&visible[0].contentWindow===n;
  }catch{return false}
}
function renderCurrentStatusDecision(afterSave){
  var api=n.VildaDataImportExport;
  if(!api||typeof api.captureCurrentUserDataReadOnly!=="function"||!statusOwnsVisibleForm())return false;
  var decision=readCurrentDecision(!!afterSave);
  // An unready live form must not fall through to its older persisted session.
  if(!decision.ready)return true;
  var dirty=decision.state===i.DIRTY;
  if(f!==null&&p!==dirty){p=dirty;I()}
  c(decision.state);return true;
}
function reconcileFromSharedReference(){
  if(!isReadyForSharedReference()||s===i.SAVING||s===i.ERROR)return s;
  adoptSharedStatusReference();
  if(renderCurrentStatusDecision(false))return s;
  if(_()){c(i.HIDDEN);return s}
  if(f===null){c(i.NEW_PATIENT);return s}
  var current=E();
  if(current!==null)p=!matchesSavedVisit(current,f,statusPatientId())||statusGrowthChanged(ie(),savedGrowth);
  c(p?i.DIRTY:i.SAVED);return s;
}
function scheduleSharedStatusReconcile(){
  // Zmiana właściciela unieważnia oczekującą edycję od razu, także przy
  // szybkim A → B → A przed odczytem sesji. Identyfikator zostaje w pamięci.
  observeSharedStatusPatient(statusPatientId());
  if(sharedStatusTimer!==null)n.clearTimeout(sharedStatusTimer);
  sharedStatusTimer=n.setTimeout(function(){sharedStatusTimer=null;reconcileFromSharedReference()},200);
}
// A form still restoring at the first read is read again, within the limit
// used after a save. A read never changes the form or the saved reference.
function readAppliedStatus(until){
  if(Date.now()<until&&!(isReadyForSharedReference()&&getCurrentDecision().ready))n.setTimeout(readAppliedStatus,200,until);
  else reconcileFromSharedReference();
}
function observeSharedStatusPatient(id){
  var publication=statusPublicationScope;
  if(publication){
    // Własny loader może nadać docelowy identyfikator po zdarzeniu G.
    // Po jego przyjęciu powrót do poprzedniego właściciela jest nową zmianą.
    if(id===publication.patientId)publication.observedPatientId=id;
    else if(id!==publication.observedPatientId){decisionOwnerBoundary();invalidateStatusPublication();}
  }
  // The committed form may still be waiting for DOB after the publication timer.
  if(readyStatusScope&&readyStatusScope.patientId!==id||!publication&&confirmingSaveOwner&&committedStatusSelector.patientId!==id){
    decisionOwnerBoundary();invalidateStatusPublication();
  }
}
function sharedStatusStorageChanged(event){
  var key=event&&event.key;
  // Zdarzenia storage mogą czekać w kolejce, gdy bieżący PID już wrócił.
  if(key==="vildaCurrentPatientId"&&(typeof event.newValue==="string"||event.newValue===null))observeSharedStatusPatient(event.newValue||null);
  if(key==null||["vilda-save-ref-v1","vildaMainSessionV1","vildaClcrSessionV1","vildaCurrentPatientId"].indexOf(key)!==-1)scheduleSharedStatusReconcile();
}
function currentApplySequence(){
  try{var api=n.VildaDataImportExport,value=api&&typeof api.getApplyLoadedDataSequence==="function"?api.getApplyLoadedDataSequence():null;
    return Number.isSafeInteger(value)&&value>=0?value:null;
  }catch{return null}
}
function statusPatientId(){
  try{return n.sessionStorage?n.sessionStorage.getItem("vildaCurrentPatientId")||null:n._vildaCurrentPatientId||null}catch{return null}
}
/* P-FORMULARZ-BEZ-KARTY (2026-12-02, decyzja właściciela): formularz trzyma dane
   pacjenta z kartoteki (lastLoadedData.visit.patientId), ale żadna karta nie jest
   otwarta (usunięty pacjent, utracony identyfikator karty). Stan zapisu zostaje
   „new_patient” — decyzje, ich stany i zakresy się nie zmieniają. To jest wyłącznie
   kwalifikator prezentacji: nagłówek, Wyczyść, Dokumenty i strażnik mówią prawdę
   („bez otwartej karty”) zamiast „Nowy pacjent”. Nic tu nie wiąże pacjenta. */
function unboundRecordForm(state){
  try{
    if((state===undefined?s:state)!==i.NEW_PATIENT||n.VildaGuestMode===true||n.__vildaPersistRestoring===true)return null;
    var vault=n.VildaVault;
    if(!vault||typeof vault.isUnlocked!=="function"||!vault.isUnlocked())return null;
    if(statusPatientId()!==null)return null;
    var loaded=n.lastLoadedData,visit=loaded&&typeof loaded==="object"?loaded.visit:null,patientId=visit&&visit.patientId;
    if(typeof patientId!=="string"||!patientId)return null;
    // P-POWLOKA-ID: the tab's card is the session ID read above. The pane's own
    // variable can outlive it (summary cards set it again from vildaPrevSummaryPid
    // after the card was deleted), so it binds nothing for the form's own patient.
    // Naming another patient, it keeps today's behaviour.
    var paneId=n._vildaCurrentPatientId;
    if(typeof paneId==="string"&&paneId&&paneId!==patientId)return null;
    var gabinet=n.VildaHomeGabinet;
    if(gabinet&&(typeof gabinet.isRapidIntake==="function"&&gabinet.isRapidIntake()||typeof gabinet.captureRapidClear==="function"&&gabinet.captureRapidClear()))return null;
    var data=n.VildaDataImportExport;
    if(data&&typeof data.isCurrentAnonymousFile==="function"&&data.isCurrentAnonymousFile()===true)return null;
    // A13: after the vault refused a save to a deleted card (or one merged into a card
    // with the same identity), "Zapisz dane" again has its own designed route.
    if(data&&typeof data.hasRejectedSaveRetry==="function"&&data.hasRejectedSaveRetry()===true)return null;
    if(n.sessionStorage&&n.sessionStorage.getItem("vildaHomeIndependentFileRestore")==="1")return null;
    var user=loaded.user&&typeof loaded.user==="object"?loaded.user:{},field=n.document&&typeof n.document.getElementById==="function"?n.document.getElementById("name"):null;
    var name=[loaded.name,[user.lastName,user.firstName].filter(function(part){return typeof part==="string"&&part.trim()}).join(" "),field&&field.value]
      .map(function(value){return typeof value==="string"?value.trim().replace(/\s+/g," "):""}).filter(Boolean)[0]||"";
    return Object.freeze({patientId:patientId,name:name});
  }catch{return null}
}
// Panes and the classic save gate read the qualifier when they repaint. A change
// of the qualifier alone (the same new_patient state) is announced once.
var unboundAnnounced="";
function announceUnboundForm(){
  var form=unboundRecordForm(),key=form?form.patientId+"\n"+form.name:"";
  if(key===unboundAnnounced||!n.document||typeof n.document.dispatchEvent!=="function"||typeof n.CustomEvent!=="function")return;
  unboundAnnounced=key;
  Promise.resolve().then(function(){try{n.document.dispatchEvent(new n.CustomEvent("vilda:unbound-form-changed"))}catch{}});
}
function confirmApplySequence(detail,requireExplicit){
  var sequence=detail&&detail.applySequence,latest=currentApplySequence();
  if(!Number.isSafeInteger(sequence)||sequence<0){if(requireExplicit)return;sequence=latest}
  if(sequence!==null&&sequence===latest)confirmedApplySequence=Math.max(confirmedApplySequence,sequence);
}
function obsoleteImport(detail){
  var sequence=detail&&detail.applySequence;
  return Number.isSafeInteger(sequence)&&sequence>0&&
    (sequence<=confirmedApplySequence||sequence!==currentApplySequence());
}
function invalidateStatusPublication(){statusGeneration+=1;statusPublicationScope=null;confirmingSaveOwner=null;readyStatusScope=null;clearPausedStatusEdit()}
function publishStatusLater(callback,expectedPatientId,kind){
  var generation=statusGeneration,sequence=currentApplySequence();
  var publication={generation:generation,sequence:sequence,patientId:expectedPatientId,observedPatientId:statusPatientId(),kind:kind||"load"};
  statusPublicationScope=publication;
  n.setTimeout(function(){
    if(statusPublicationScope===publication)statusPublicationScope=null;
    if(generation!==statusGeneration||sequence!==currentApplySequence()||expectedPatientId!==statusPatientId())return;
    callback(publication);
  },150);
}
// P-WPIS-PRZED-BAZA (2026-12-23): po wczytaniu karty baza porównania powstaje
// z formularza dopiero po chwili, gdy moduły dokończą odtwarzanie. Lekarz może
// zacząć pisać wcześniej. Tuż przed jego pierwszą zmianą odczytujemy więc bazę
// tą samą drogą; bez zmiany lekarza baza powstaje jak dotąd na końcu.
var UNREAD_STATUS_REFERENCE='{"clcr":null,"core":{}}';
function rememberStatusBeforeEdit(e){
  var publication=statusPublicationScope;
  if(!publication||publication.kind!=="load"||publication.edited||statusReadOnly||!e||e.isTrusted!==true)return;
  // Jedno naciśnięcie daje kilka zdarzeń; wystarcza jeden odczyt.
  if(publication.before&&Date.now()-publication.before.readAt<50)return;
  try{
    var intake=typeof n.vildaGetIntakeRestoreReadiness==="function"?n.vildaGetIntakeRestoreReadiness():null;
    if(intake&&intake.pending===true||!statusFormReady())return;
    if(typeof n.saveMainSessionNow!=="function"||!re()||n.saveMainSessionNow({force:true})===false)return;
    var fingerprint=E();
    if(fingerprint!==null)publication.before={fingerprint:fingerprint,growth:statusGrowthKey(ie()),readAt:Date.now()};
  }catch{}
}
function markStatusEditBeforeReference(e){
  var publication=statusPublicationScope,target=e&&e.target;
  if(!publication||publication.kind!=="load"||!e||e.isTrusted!==true)return;
  // Wyszukiwarka pacjentów i okno wyboru pomiarów w Karcie nie są częścią formularza wizyty.
  if(target&&typeof target.closest==="function"&&target.closest('.vilda-patient-database,#gbGrowthReview,[type="search"]'))return;
  publication.edited=true;
}
function publishLoadedStatus(publication){
  C();
  var edited=!!(publication&&publication.edited);
  if(edited){
    // Gdy formularz nie był jeszcze gotowy do odczytu, nie wiemy, co było przed
    // wpisem. Wtedy ostrzegamy: baza, która nie pasuje do żadnej wizyty.
    f=publication.before?publication.before.fingerprint:UNREAD_STATUS_REFERENCE;
    savedGrowth=publication.before?publication.before.growth:null;
  }else captureStatusReference();
  p=edited;I();markStatusReferenceReady();c(edited?i.DIRTY:i.SAVED);
  return edited;
}
// P-CHIP-NAWIGACJA: porównujemy wejścia pacjenta. Kalkulator spożycia
// po odtworzeniu dopisuje wynik i kopie pomiarów z innych kart.
function statusNumber(value){
  if(value==null||value===""||typeof value==="boolean")return null;
  var number=Number(value);
  return Number.isFinite(number)?number:null;
}
function statusMeasurementKey(row){
  if(!row||typeof row!=="object")return null;
  var months=statusNumber(row.ageMonths),height=statusNumber(row.height),weight=statusNumber(row.weight);
  if(months===null)months=statusNumber(row.months);
  if(months===null){var years=statusNumber(row.ageYears);if(years!==null)months=Math.round(years*12)}
  return months!==null&&height!==null&&weight!==null?JSON.stringify([months,height,weight]):null;
}
// P-GH-PUNKT-DWA-URZADZENIA: the form adds an exact copy of each GH point to the intake table by itself, so after accepting a point
// from the record only the form has it. The points are compared in full on their own; a copy with any other content stays.
function statusGhPointCopy(row,key,points){
  if(row.ghId==null||!Array.isArray(points))return false;
  var own=points.filter(function(point){return point&&String(point.id)===String(row.ghId)});
  if(own.length!==1)return false;
  var point=own[0],years=statusNumber(point.ageYears),months=statusNumber(point.ageMonths);
  return statusMeasurementKey({ageMonths:Math.round((years||0)*12+(months||0)),height:point.height,weight:point.weight})===key&&
    Object.keys(row).every(function(field){
      return ["ageMonths","ageYears","months","height","weight","ghId","ghSync"].includes(field)||
        field==="uid"&&row.uid===point.measurementUid||field==="dateISO"&&row.dateISO===point.dateISO;
    });
}
function normalizeStatusInputs(value){
  var core=value&&value.core,intake=core&&core.intake;
  if(!intake||typeof intake!=="object")return;
  delete intake.estKcalPerDay;
  if(!Array.isArray(intake.history))return;
  var mirrors=new Set(),user=core.user||{},years=statusNumber(user.age),months=statusNumber(user.ageMonths);
  var current=years===null?null:statusMeasurementKey({ageMonths:years*12+(months===null?0:months),height:user.height,weight:user.weight});
  if(current!==null)mirrors.add(current);
  statusGrowthSections().map(name=>core[name]).forEach(function(section){
    var rows=section&&section.data&&section.data.measurements;
    if(Array.isArray(rows))rows.forEach(function(row){var key=statusMeasurementKey(row);if(key!==null)mirrors.add(key)});
  });
  // An adult form can omit both growth tables. The verified source visit still
  // identifies the complete set paired into an intake archive it never had.
  var history=intake.history;
  if(history.length&&!mirrors.size&&core.visit&&n.VildaHomeEncounter?.inheritedIntakeForVisit){
    var source=n.VildaHomeEncounter.inheritedIntakeForVisit(core.visit);
    if(source){
      var inherited=new Set(source.map(statusMeasurementKey).filter(Boolean));
      var live=history.map(statusMeasurementKey);
      if(live.length===inherited.size&&new Set(live).size===live.length&&live.every(key=>inherited.has(key))){
        mirrors=inherited;
      }
    }
  }
  intake.history=intake.history.filter(function(row){
    var key=statusMeasurementKey(row);
    if(key!==null&&statusGhPointCopy(row,key,core.ghTherapyPoints))return false;
    if(key===null||!mirrors.has(key))return true;
    // Dodatkowa treść wiersza pozostaje informacją do zapisania.
    return Object.keys(row).some(function(field){return ["ageMonths","ageYears","months","height","weight"].indexOf(field)===-1});
  });
}
// P-CHIP-NAWIGACJA: brak pustej karty i jej domyślne kontrolki są
// równoważne. Wyłącznie wartości z index.html; pomiary i inne wybory zostają.
// Jak Bgw_odcisk w vilda_vault.js: gwiazdka i stemple rejestru sejfu
// nie są treścią formularza. Usuwamy je tylko z klonu core porównania.
function normalizeStatusVaultMetadata(value){
  var core=value&&value.core;
  if(!core||typeof core!=="object"||Array.isArray(core))return;
  delete core._pinned;delete core._pinnedState;delete core._contentAtISO;
  // Wersję kopii roboczej sprawdza VildaHomeEncounter. Przy porównaniu
  // treści ze stanem formularza pomijamy znacznik tej kopii.
  delete core._vildaVisitDraft;
  // Dowód wersji źródła Klirensu chroni pierwszy zapis. Pozostaje w sesji,
  // ale nie jest polem formularza zwracanego przez odczyt tylko do porównania.
  delete core._vildaClcrSource;
  delete core._visitCorrection;
  // P-SLAD-USUNIECIA: ślady usuniętych pomiarów dopisuje sejf przy zapisie. Formularz ich nie zwraca.
  delete core.removedMeasurements;
}
// vilda_bone_age.js empty()/normaliseContext(): pusty model nie oznacza
// badania. Żadnych obserwacji, innych wersji ani rozszerzeń nie pomijamy.
function normalizeStatusEmptyBoneAge(value){
  var advanced=value&&value.core&&value.core.advanced,context=advanced&&advanced.boneAgeContext;
  if(!context||typeof context!=="object"||Array.isArray(context)||context.version!==1)return;
  var keys=Object.keys(context);
  if(!keys.every(function(key){return key==="version"||key==="current"||key==="last"}))return;
  if(Object.prototype.hasOwnProperty.call(context,"current")&&context.current!==null)return;
  if(Object.prototype.hasOwnProperty.call(context,"last")&&context.last!==null)return;
  delete advanced.boneAgeContext;
}
// From the age of 18 the PRO form has no growth table (P-PRO-HISTORY). Rows kept
// with the visit stay out of the fingerprint: the first save of a new visit adds
// them. The doctor corrects them in the intake table, and its history skips a row
// with an empty field. So the rows of the last save have their own key.
var savedGrowth=null;
function statusGrowthKey(value){return n.VildaDataImportExport?.keptGrowthKey?.(value)??null}
function statusGrowthChanged(value,saved){return n.VildaDataImportExport?.keptGrowthChanged?.(value,saved)===true}
function captureStatusReference(){f=E();savedGrowth=statusGrowthKey(ie())}
function normalizeStatusAdultGrowth(value){
  var core=value&&value.core;
  if(core&&core.advanced&&core.user&&core.user.age>=18&&!n.VildaGrowthMode?.free())delete core.advanced.data;
}
// Istniejący kontrakt vildaDietaPoWczytaniu/Bsc_dane: tylko manualtrue
// oznacza wybór lekarza. Brak flagi w starszej referencji to również automat.
function normalizeStatusAutomaticDiet(value){
  var plan=value&&value.core&&value.core.plan;
  if(plan&&typeof plan==="object"&&!Array.isArray(plan)&&!(plan.dietaWybrana===true&&plan.dietLevel))delete plan.dietLevel;
}
// Historia wzrostu przechowuje pozycje wierszy. W tabeli zaawansowanej
// poprzedzające punkty GH przesuwają wyświetlaną pozycję ręcznego pomiaru.
function displayedManualGrowthRows(){
  var container=n.document?.getElementById?.("advMeasurements");
  if(!container||typeof container.querySelectorAll!=="function")return [];
  var manual=[];
  Array.from(container.querySelectorAll(".measure-row")).forEach(function(element,position){
    if(!element.getAttribute("data-gh-id")&&element.getAttribute("data-gh-sync")!=="true")manual.push({element:element,position:position});
  });
  return manual;
}
function matchesDisplayedGrowthRow(row,displayed){
  if(!displayed||displayed.position!==row.domIndex)return false;
  var element=displayed.element;
  var years=statusNumber(element.querySelector(".adv-age-years")?.value),months=statusNumber(element.querySelector(".adv-age-months")?.value);
  if(years===null&&months===null)return false;
  var key=statusMeasurementKey(row);
  return key!==null&&key===statusMeasurementKey({ageMonths:(years||0)*12+(months||0),
    height:element.querySelector(".adv-height")?.value,weight:element.querySelector(".adv-weight")?.value});
}
function normalizeStatusMeasurementUi(value){
  var core=value&&value.core,user=core&&core.user||{};
  var age=Number.isFinite(user.age)&&(user.ageMonths==null||Number.isFinite(user.ageMonths))?user.age*12+(user.ageMonths||0):null;
  var hasCurrent=age!==null&&Number.isFinite(user.height)&&user.height>0&&Number.isFinite(user.weight)&&user.weight>0;
  var displayed;
  statusGrowthSections().map(name=>core?.[name]).forEach(function(section){
    var rows=section&&section.data&&section.data.measurements;
    if(!Array.isArray(rows))return;
    // Keep an anonymous entry next to a dated archive. Dropping it here
    // would turn two competing measurements into one apparent mirror.
    const datedArchive=hasCurrent&&rows.some(row=>typeof row?.uid==="string"&&row.uid.startsWith("m-archive-")&&
      row.dateISO&&row.dateISO===user.measuredAtISO&&row.ageMonths===age&&row.height===user.height&&row.weight===user.weight);
    section.data.measurements=rows.filter(function(row,index){
      if(!row||typeof row!=="object"||Array.isArray(row))return true;
      // The data collector omits GH projections from the saved list. Its DOM index
      // still includes them. Only ignore that offset for the actual matching row.
      if(row.domIndex===index)delete row.domIndex;
      else if(section===core.advanced&&Number.isSafeInteger(row.domIndex)&&row.domIndex>index){
        if(!displayed)displayed=displayedManualGrowthRows();
        if(matchesDisplayedGrowthRow(row,displayed[index]))delete row.domIndex;
      }
      // The native save omits the current point from the active growth history.
      // Keep any independent measurement or meaningful annotation in the fingerprint.
      if(!hasCurrent||datedArchive||row.height!==user.height||row.weight!==user.weight||row.ageMonths!=null&&!Number.isFinite(row.ageMonths))return true;
      var months=Number.isFinite(row.ageMonths)?row.ageMonths:Number.isFinite(row.ageYears)?Math.round(row.ageYears*12):null;
      if(months!==age||row.ageYears!=null&&(!Number.isFinite(row.ageYears)||Math.round(row.ageYears*12)!==age))return true;
      return Object.keys(row).some(function(key){
        return !["ageMonths","ageYears","height","weight"].includes(key)&&M(row[key])!==undefined;
      });
    });
  });
}
function normalizeStatusUiDefaults(value){
  var core=value&&value.core;
  if(!core||typeof core!=="object")return;
  [["adultVitals","guideline","ESC"],["bp","population","healthy"],
    ["respiratory","population","healthy"],["respiratory","state","awake"]].forEach(function(item){
    var section=core[item[0]];
    if(section&&typeof section==="object"&&!Array.isArray(section)&&section[item[1]]===item[2])delete section[item[1]];
  });
}
function statusLoadChoiceApplied(detail){
  if(statusReadOnly){scheduleSharedStatusReconcile();return}
  if(!detail||detail.choice!=="new"||typeof detail.patientId!=="string"||!detail.patientId||
    detail.patientId!==statusPatientId()||!Number.isSafeInteger(detail.applySequence)||
    detail.applySequence<0||detail.applySequence!==currentApplySequence())return;
  decisionOwnerBoundary();invalidateStatusPublication();confirmApplySequence(detail);h=null;
  if(o){clearTimeout(o);o=null}
  // Wybranie wizyty zakończyło już synchroniczną synchronizację. Ustal bazę
  // teraz, zanim lekarz zacznie wpisywać pierwszy pomiar.
  C();captureStatusReference();p=!1;I();markStatusReferenceReady();c(i.SAVED);
}
// P-CHIP-KLIRENS: rendering all renal calculators materializes their empty
// control defaults. These are equivalent to an absent calculator in the save
// comparison only; the actual form, session, export and provenance stay intact.
function normalizeSodiumStatusQuantities(session){
  var inputs=session&&session.inputs,engine=n.VildaClcrSodiumDzm;
  if(!inputs||typeof inputs!=="object"||Array.isArray(inputs)||!engine||
    typeof engine.inputFromValues!=="function"||typeof engine.convertUnitInput!=="function")return;
  var normalized;
  try{normalized=engine.inputFromValues(inputs)}catch{return}
  var provenance=normalized&&normalized.unitConversions,rawMetadata=inputs.Na_unitConversions,remaining=null;
  try{
    remaining=typeof rawMetadata==="string"&&rawMetadata.trim()?JSON.parse(rawMetadata):rawMetadata;
    if(remaining&&typeof remaining==="object"&&!Array.isArray(remaining))remaining=Object.assign(Object.create(null),remaining);else remaining=null;
  }catch{}
  [["volume","Na_volume","Na_volumeUnit","mL"],["reportedValue","Na_reportedValue","Na_reportedUnit","mmol/24h"]].forEach(function(item){
    var kind=item[0],id=item[1],unitId=item[2],raw=inputs[id],unit=inputs[unitId]||item[3];
    if(raw==null||typeof raw==="string"&&!raw.trim()||typeof raw!=="string"&&typeof raw!=="number")return;
    var entry=provenance&&provenance[kind],converted;
    try{converted=engine.convertUnitInput(entry?entry.originalValue:raw,entry?entry.originalUnit:unit,item[3],kind)}catch{return}
    var exact=converted&&converted.ok&&converted.exactCanonical;
    if(!exact||typeof exact.numerator!=="string"||typeof exact.denominator!=="string")return;
    // Exact source quantity, validated by the actual calculator. A rounded
    // display conversion and an unrepresentable Number must never become0.
    inputs[id]="sodium:"+kind+":"+exact.numerator+"/"+exact.denominator;
    if(entry&&remaining)delete remaining[kind];
  });
  if(remaining&&Object.keys(remaining).length===0)delete inputs.Na_unitConversions;
}
// Potassium exposes only a volume display conversion. Compare the validated
// exact quantity so a mL/L cycle remains presentation in the saved-patient chip.
function normalizePotassiumStatusQuantities(session){
  var inputs=session&&session.inputs,engine=n.VildaClcrPotassiumDzm;
  if(!inputs||typeof inputs!=="object"||Array.isArray(inputs)||!engine||
    typeof engine.inputFromValues!=="function"||typeof engine.convertUnitInput!=="function")return;
  var normalized;
  try{normalized=engine.inputFromValues(inputs)}catch{return}
  var provenance=normalized&&normalized.unitConversions,rawMetadata=inputs.K_unitConversions,remaining=null;
  try{
    remaining=typeof rawMetadata==="string"&&rawMetadata.trim()?JSON.parse(rawMetadata):rawMetadata;
    if(remaining&&typeof remaining==="object"&&!Array.isArray(remaining))remaining=Object.assign(Object.create(null),remaining);else remaining=null;
  }catch{}
  var raw=inputs.K_volume,unit=inputs.K_volumeUnit||"mL";
  if(raw==null||typeof raw==="string"&&!raw.trim()||typeof raw!=="string"&&typeof raw!=="number")return;
  var entry=provenance&&provenance.volume,converted;
  try{converted=engine.convertUnitInput(entry?entry.originalValue:raw,entry?entry.originalUnit:unit,"mL","volume")}catch{return}
  var exact=converted&&converted.ok&&converted.exactCanonical;
  if(!exact||typeof exact.numerator!=="string"||typeof exact.denominator!=="string")return;
  inputs.K_volume="potassium:volume:"+exact.numerator+"/"+exact.denominator;
  if(entry&&remaining)delete remaining.volume;
  if(remaining&&Object.keys(remaining).length===0)delete inputs.K_unitConversions;
}
// KM/Cr unit selectors describe the entered number; they are not display-only
// conversions. Keep that meaning before the generic Unit-suffix cleanup. The
// derived comparison keys never alter a control, session or captured record.
function normalizeUrateCreatinineStatusInputs(session){
  if(!session||typeof session!=="object"||Array.isArray(session))return;
  var original=session.inputs,preserved=session.preservedInputs;
  var values=original&&typeof original==="object"&&!Array.isArray(original)?original:null;
  var selected=session.selectedFormula||values&&values.formulaPicker||preserved&&preserved.formulaPicker;
  if(!values&&selected==="KM_Cr"&&preserved&&typeof preserved==="object"&&!Array.isArray(preserved))values=session.inputs=Object.assign({},preserved);
  if(!values)return;
  var own=function(key){return Object.prototype.hasOwnProperty.call(values,key)};
  var present=function(value){return value!==null&&value!==undefined&&!(typeof value==="string"&&!value.trim())};
  var fields=["URCR_inputMode","URCR_uricAcid","URCR_uricAcidUnit","URCR_creatinine","URCR_creatinineUnit",
    "URCR_reportedValue","URCR_reportedUnit","URCR_specimen","URCR_outputUnit"];
  if(selected==="KM_Cr"&&!fields.some(own)&&(present(values.U_UA)||present(values.Ucr))){
    values.URCR_inputMode="concentration";
    if(own("U_UA"))values.URCR_uricAcid=values.U_UA;
    if(own("Ucr"))values.URCR_creatinine=values.Ucr;
    values.URCR_uricAcidUnit="mg/dL";values.URCR_creatinineUnit="mg/dL";
    ["U_UA","Ucr"].forEach(function(key){if(typeof values[key]==="number")values[key]=String(values[key])});
    // The former menu label DZM was not evidence of the actual specimen.
    values.URCR_specimen="unknown";
  }
  if(own("URCR_legacyAliases")){
    var aliases=values.URCR_legacyAliases;
    if(typeof aliases==="string")try{aliases=JSON.parse(aliases)}catch{}
    if(aliases&&typeof aliases==="object"&&!Array.isArray(aliases)&&Object.keys(aliases).length&&
      Object.keys(aliases).every(function(key){return ["U_UA","Ucr"].indexOf(key)!==-1&&
        ["string","number"].indexOf(typeof aliases[key])!==-1&&String(aliases[key]).trim()&&String(aliases[key]).length<=512&&
        (typeof aliases[key]!=="number"||Number.isFinite(aliases[key]))}))delete values.URCR_legacyAliases;
  }
  var quantities=[["URCR_uricAcid","URCR_uricAcidUnit","uricAcid","mg/dL"],
    ["URCR_creatinine","URCR_creatinineUnit","creatinine","mg/dL"],
    ["URCR_reportedValue","URCR_reportedUnit","reportedValue","mmol/mmol"]];
  var measured=quantities.some(function(item){return present(values[item[0]])});
  if(!measured){
    fields.forEach(function(key){delete values[key]});
    delete values.URCR_unitSemantics;
  }else{
    quantities.forEach(function(item){if(typeof values[item[0]]==="number")values[item[0]]=String(values[item[0]])});
    if(!own("URCR_inputMode"))values.URCR_inputMode="concentration";
    if(!own("URCR_specimen"))values.URCR_specimen="unknown";
    var prior=values.URCR_unitSemantics,meaning={};
    quantities.forEach(function(item){
      if(!present(values[item[0]]))return;
      meaning[item[2]]=own(item[1])?values[item[1]]:prior&&typeof prior==="object"&&Object.prototype.hasOwnProperty.call(prior,item[2])?prior[item[2]]:item[3];
    });
    if(own("URCR_outputUnit")&&values.URCR_outputUnit!=="mmol/mmol")meaning.output=values.URCR_outputUnit;
    else if(prior&&typeof prior==="object"&&Object.prototype.hasOwnProperty.call(prior,"output"))meaning.output=prior.output;
    values.URCR_unitSemantics=meaning;
  }
  if(own("URCR_sameUrineSample")){
    values.URCR_sampleMatchMeaning=typeof values.URCR_sameUrineSample==="boolean"?String(values.URCR_sameUrineSample):values.URCR_sameUrineSample;
    delete values.URCR_sameUrineSample;
  }
}
// Ca/Cr DZM controls are mounted even when another calculator is selected.
// Ignore an empty form's configuration only in the patient-save comparison;
// entered operands, their declared units and explicit specimen facts remain
// meaningful. This does not change the actual session or historical record.
function normalizeCacrDzmStatusInputs(session){
  if(!session||typeof session!=="object"||Array.isArray(session))return;
  var values=session.inputs,preserved=session.preservedInputs;
  var selected=session.selectedFormula||values&&values.formulaPicker||preserved&&preserved.formulaPicker;
  if((!values||typeof values!=="object"||Array.isArray(values))&&selected==="Ca_Cr"&&preserved&&typeof preserved==="object"&&!Array.isArray(preserved))values=session.inputs=Object.assign({},preserved);
  if(!values||typeof values!=="object"||Array.isArray(values))return;
  var own=function(key){return Object.prototype.hasOwnProperty.call(values,key)};
  var present=function(value){return value!==null&&value!==undefined&&!(typeof value==="string"&&!value.trim())};
  var canonicalUnit=function(value){return ({"g/g":"mg/mg","mol/mol":"mmol/mmol","mg/dl":"mg/dL","μmol/L":"µmol/L","umol/L":"µmol/L"})[value]||value};
  // The spot session migrates these two exact aliases without changing the
  // entered ratio. Ignore only its validated derived provenance marker.
  if(own("CaCr_reported_unit_original")&&["g/g","mol/mol"].indexOf(values.CaCr_reported_unit_original)!==-1&&
    (!own("CaCr_reported_unit")||canonicalUnit(values.CaCr_reported_unit)===canonicalUnit(values.CaCr_reported_unit_original)))delete values.CaCr_reported_unit_original;
  var fields=["CACR_DZM_inputMode","CACR_DZM_calcium","CACR_DZM_calciumUnit","CACR_DZM_creatinine","CACR_DZM_creatinineUnit","CACR_DZM_reportedValue","CACR_DZM_reportedUnit"];
  if(selected==="Ca_Cr"&&!Object.keys(values).some(function(key){return key.indexOf("CACR_DZM_")===0})&&(present(values.U_Ca)||present(values.Ucr))){
    values.CACR_DZM_inputMode="concentration";
    if(own("U_Ca"))values.CACR_DZM_calcium=values.U_Ca;
    if(own("Ucr"))values.CACR_DZM_creatinine=values.Ucr;
    values.CACR_DZM_calciumUnit="mmol/L";values.CACR_DZM_creatinineUnit="mg/dL";
    ["U_Ca","Ucr"].forEach(function(key){if(typeof values[key]==="number")values[key]=String(values[key])});
  }
  if(own("CACR_DZM_legacyAliases")){
    var aliases=values.CACR_DZM_legacyAliases;
    if(typeof aliases==="string")try{aliases=JSON.parse(aliases)}catch{}
    if(aliases&&typeof aliases==="object"&&!Array.isArray(aliases)&&Object.keys(aliases).length&&Object.keys(aliases).every(function(key){
      return ["U_Ca","Ucr"].indexOf(key)!==-1&&["string","number"].indexOf(typeof aliases[key])!==-1&&String(aliases[key]).trim()&&
        String(aliases[key]).length<=512&&(typeof aliases[key]!=="number"||Number.isFinite(aliases[key]));
    }))delete values.CACR_DZM_legacyAliases;
  }
  var quantities=[["CACR_DZM_calcium","CACR_DZM_calciumUnit","calcium","mmol/L"],
    ["CACR_DZM_creatinine","CACR_DZM_creatinineUnit","creatinine","mg/dL"],
    ["CACR_DZM_reportedValue","CACR_DZM_reportedUnit","reportedValue","mg/mg"]];
  var prior=values.CACR_DZM_unitSemantics,meaning={};
  if(quantities.some(function(item){return present(values[item[0]])})){
    if(!own("CACR_DZM_inputMode"))values.CACR_DZM_inputMode="concentration";
    quantities.forEach(function(item){
      if(!present(values[item[0]]))return;
      if(typeof values[item[0]]==="number")values[item[0]]=String(values[item[0]]);
      meaning[item[2]]=canonicalUnit(own(item[1])?values[item[1]]:prior&&typeof prior==="object"&&Object.prototype.hasOwnProperty.call(prior,item[2])?prior[item[2]]:item[3]);
    });
    values.CACR_DZM_unitSemantics=meaning;
  }else{
    fields.forEach(function(key){delete values[key]});
    delete values.CACR_DZM_unitSemantics;
  }
  if(own("CACR_DZM_reportedUnitOriginal")&&["g/g","mol/mol"].indexOf(values.CACR_DZM_reportedUnitOriginal)!==-1&&
    (!present(values.CACR_DZM_reportedValue)||canonicalUnit(values.CACR_DZM_reportedUnitOriginal)===meaning.reportedValue))delete values.CACR_DZM_reportedUnitOriginal;
  var context=values.CACR_DZM_contextSemantics&&typeof values.CACR_DZM_contextSemantics==="object"&&!Array.isArray(values.CACR_DZM_contextSemantics)?Object.assign({},values.CACR_DZM_contextSemantics):{};
  ["sameSpecimen","collectionProblem","collectionHours","durationKnown","currentPreterm"].forEach(function(key){
    var id="CACR_DZM_"+key;
    if(!own(id))return;
    var raw=values[id];delete values[id];delete context[key];
    if(!present(raw)||key==="sameSpecimen"&&raw==="assumed")return;
    var text=String(raw);
    if(key==="sameSpecimen")text=["true","yes","confirmed"].indexOf(text)!==-1?"confirmed":["false","no","different"].indexOf(text)!==-1?"different":text;
    else if(key!=="collectionHours")text=["true","yes"].indexOf(text)!==-1?"true":["false","no"].indexOf(text)!==-1?"false":text;
    context[key]=text;
  });
  if(Object.keys(context).length)values.CACR_DZM_contextSemantics=context;
  else delete values.CACR_DZM_contextSemantics;
}
// Mg/Ca DZM controls are mounted even when another calculator is selected.
// Ignore an empty form's configuration only in the patient-save comparison;
// entered operands, their declared units and explicit specimen facts remain
// meaningful. This does not change the actual session or historical record.
function normalizeMagnesiumCalciumStatusInputs(session){
  if(!session||typeof session!=="object"||Array.isArray(session))return;
  var values=session.inputs,preserved=session.preservedInputs;
  var selected=session.selectedFormula||values&&values.formulaPicker||preserved&&preserved.formulaPicker;
  if((!values||typeof values!=="object"||Array.isArray(values))&&selected==="Mg_Ca"&&preserved&&typeof preserved==="object"&&!Array.isArray(preserved))values=session.inputs=Object.assign({},preserved);
  if(!values||typeof values!=="object"||Array.isArray(values))return;
  var own=function(key){return Object.prototype.hasOwnProperty.call(values,key)};
  var present=function(value){return value!==null&&value!==undefined&&!(typeof value==="string"&&!value.trim())};
  var canonicalUnit=function(value){return ({"g/g":"mg/mg","mol/mol":"mmol/mmol","mg/dl":"mg/dL","μmol/L":"µmol/L","umol/L":"µmol/L"})[value]||value};
  var fields=["MGCA_inputMode","MGCA_magnesium","MGCA_magnesiumUnit","MGCA_calcium","MGCA_calciumUnit","MGCA_reportedValue","MGCA_reportedUnit"];
  if(selected==="Mg_Ca"&&!Object.keys(values).some(function(key){return key.indexOf("MGCA_")===0})&&(present(values.U_Mg)||present(values.U_Ca))){
    values.MGCA_inputMode="concentration";
    if(own("U_Mg"))values.MGCA_magnesium=values.U_Mg;
    if(own("U_Ca"))values.MGCA_calcium=values.U_Ca;
    values.MGCA_magnesiumUnit="mg/L";values.MGCA_calciumUnit="mmol/L";
    ["U_Mg","U_Ca"].forEach(function(key){if(typeof values[key]==="number")values[key]=String(values[key])});
  }
  if(own("MGCA_legacyAliases")){
    var aliases=values.MGCA_legacyAliases;
    if(typeof aliases==="string")try{aliases=JSON.parse(aliases)}catch{}
    if(aliases&&typeof aliases==="object"&&!Array.isArray(aliases)&&Object.keys(aliases).length&&Object.keys(aliases).every(function(key){
      return ["U_Mg","U_Ca"].indexOf(key)!==-1&&["string","number"].indexOf(typeof aliases[key])!==-1&&String(aliases[key]).trim()&&
        String(aliases[key]).length<=512&&(typeof aliases[key]!=="number"||Number.isFinite(aliases[key]));
    }))delete values.MGCA_legacyAliases;
  }
  var quantities=[["MGCA_magnesium","MGCA_magnesiumUnit","magnesium","mg/L"],
    ["MGCA_calcium","MGCA_calciumUnit","calcium","mmol/L"],
    ["MGCA_reportedValue","MGCA_reportedUnit","reportedValue","mg/mg"]];
  var prior=values.MGCA_unitSemantics,meaning={};
  if(quantities.some(function(item){return present(values[item[0]])})){
    if(!own("MGCA_inputMode"))values.MGCA_inputMode="concentration";
    quantities.forEach(function(item){
      if(!present(values[item[0]]))return;
      if(typeof values[item[0]]==="number")values[item[0]]=String(values[item[0]]);
      meaning[item[2]]=canonicalUnit(own(item[1])?values[item[1]]:prior&&typeof prior==="object"&&Object.prototype.hasOwnProperty.call(prior,item[2])?prior[item[2]]:item[3]);
    });
    values.MGCA_unitSemantics=meaning;
  }else{
    fields.forEach(function(key){delete values[key]});
    delete values.MGCA_unitSemantics;
  }
  if(own("MGCA_reportedUnitOriginal")&&["g/g","mol/mol"].indexOf(values.MGCA_reportedUnitOriginal)!==-1&&
    (!present(values.MGCA_reportedValue)||canonicalUnit(values.MGCA_reportedUnitOriginal)===meaning.reportedValue))delete values.MGCA_reportedUnitOriginal;
  var context=values.MGCA_contextSemantics&&typeof values.MGCA_contextSemantics==="object"&&!Array.isArray(values.MGCA_contextSemantics)?Object.assign({},values.MGCA_contextSemantics):{};
  ["sameSpecimen","collectionProblem","collectionHours","durationKnown"].forEach(function(key){
    var id="MGCA_"+key;
    if(!own(id))return;
    var raw=values[id];delete values[id];delete context[key];
    if(!present(raw)||key==="sameSpecimen"&&raw==="assumed")return;
    var text=String(raw);
    if(key==="sameSpecimen")text=["true","yes","confirmed"].indexOf(text)!==-1?"confirmed":["false","no","different"].indexOf(text)!==-1?"different":text;
    else if(key!=="collectionHours")text=["true","yes"].indexOf(text)!==-1?"true":["false","no"].indexOf(text)!==-1?"false":text;
    context[key]=text;
  });
  if(Object.keys(context).length)values.MGCA_contextSemantics=context;
  else delete values.MGCA_contextSemantics;
}
function normalizePhosphorusCreatinineStatusInputs(session){
  if(!session||typeof session!=="object"||Array.isArray(session))return;
  var values=session.inputs,preserved=session.preservedInputs;
  var selected=session.selectedFormula||values&&values.formulaPicker||preserved&&preserved.formulaPicker;
  if((!values||typeof values!=="object"||Array.isArray(values))&&selected==="PO4_Cr"&&preserved&&typeof preserved==="object"&&!Array.isArray(preserved))values=session.inputs=Object.assign({},preserved);
  if(!values||typeof values!=="object"||Array.isArray(values))return;
  var own=function(key){return Object.prototype.hasOwnProperty.call(values,key)};
  var present=function(value){return value!==null&&value!==undefined&&!(typeof value==="string"&&!value.trim())};
  var canonicalUnit=function(value){return ({"g/g":"mg/mg","mol/mol":"mmol/mmol","mg/dl":"mg/dL","μmol/L":"µmol/L","umol/L":"µmol/L"})[value]||value};
  var fields=["PICR_inputMode","PICR_phosphorus","PICR_phosphorusUnit","PICR_creatinine","PICR_creatinineUnit","PICR_reportedValue","PICR_reportedUnit"];
  if(selected==="PO4_Cr"&&!Object.keys(values).some(function(key){return key.indexOf("PICR_")===0})&&(present(values.U_PO4)||present(values.Ucr))){
    values.PICR_inputMode="concentration";
    if(own("U_PO4"))values.PICR_phosphorus=values.U_PO4;
    if(own("Ucr"))values.PICR_creatinine=values.Ucr;
    values.PICR_phosphorusUnit="mg P/dL";values.PICR_creatinineUnit="mg/dL";
    ["U_PO4","Ucr"].forEach(function(key){if(typeof values[key]==="number")values[key]=String(values[key])});
  }
  if(own("PICR_legacyAliases")){
    var aliases=values.PICR_legacyAliases;
    if(typeof aliases==="string")try{aliases=JSON.parse(aliases)}catch{}
    if(aliases&&typeof aliases==="object"&&!Array.isArray(aliases)&&Object.keys(aliases).length&&Object.keys(aliases).every(function(key){
      return ["U_PO4","Ucr"].indexOf(key)!==-1&&["string","number"].indexOf(typeof aliases[key])!==-1&&String(aliases[key]).trim()&&
        String(aliases[key]).length<=512&&(typeof aliases[key]!=="number"||Number.isFinite(aliases[key]));
    }))delete values.PICR_legacyAliases;
  }
  var quantities=[["PICR_phosphorus","PICR_phosphorusUnit","phosphorus","mmol/L"],
    ["PICR_creatinine","PICR_creatinineUnit","creatinine","mmol/L"],
    ["PICR_reportedValue","PICR_reportedUnit","reportedValue","mg/mg"]];
  var prior=values.PICR_unitSemantics,meaning={};
  if(quantities.some(function(item){return present(values[item[0]])})){
    if(!own("PICR_inputMode"))values.PICR_inputMode="concentration";
    quantities.forEach(function(item){
      if(!present(values[item[0]]))return;
      if(typeof values[item[0]]==="number")values[item[0]]=String(values[item[0]]);
      meaning[item[2]]=canonicalUnit(own(item[1])?values[item[1]]:prior&&typeof prior==="object"&&Object.prototype.hasOwnProperty.call(prior,item[2])?prior[item[2]]:item[3]);
    });
    values.PICR_unitSemantics=meaning;
  }else{
    fields.forEach(function(key){delete values[key]});
    delete values.PICR_unitSemantics;
  }
  if(own("PICR_reportedUnitOriginal")&&["g/g","mol/mol"].indexOf(values.PICR_reportedUnitOriginal)!==-1&&
    (!present(values.PICR_reportedValue)||canonicalUnit(values.PICR_reportedUnitOriginal)===meaning.reportedValue))delete values.PICR_reportedUnitOriginal;
  var context=values.PICR_contextSemantics&&typeof values.PICR_contextSemantics==="object"&&!Array.isArray(values.PICR_contextSemantics)?Object.assign({},values.PICR_contextSemantics):{};
  ["sameSpecimen","collectionProblem","collectionHours","durationKnown"].forEach(function(key){
    var id="PICR_"+key;
    if(!own(id))return;
    var raw=values[id];delete values[id];delete context[key];
    if(!present(raw)||key==="sameSpecimen"&&raw==="assumed")return;
    var text=String(raw);
    if(key==="sameSpecimen")text=["true","yes","confirmed"].indexOf(text)!==-1?"confirmed":["false","no","different"].indexOf(text)!==-1?"different":text;
    else if(key!=="collectionHours")text=["true","yes"].indexOf(text)!==-1?"true":["false","no"].indexOf(text)!==-1?"false":text;
    context[key]=text;
  });
  if(Object.keys(context).length)values.PICR_contextSemantics=context;
  else delete values.PICR_contextSemantics;
}
function normalizeProteinCreatinineStatusInputs(session){
  if(!session||typeof session!=="object"||Array.isArray(session))return;
  var values=session.inputs,preserved=session.preservedInputs;
  var selected=session.selectedFormula||values&&values.formulaPicker||preserved&&preserved.formulaPicker;
  if((!values||typeof values!=="object"||Array.isArray(values))&&selected==="B_Cr"&&preserved&&typeof preserved==="object"&&!Array.isArray(preserved))values=session.inputs=Object.assign({},preserved);
  if(!values||typeof values!=="object"||Array.isArray(values))return;
  var own=function(key){return Object.prototype.hasOwnProperty.call(values,key)};
  var present=function(value){return value!==null&&value!==undefined&&!(typeof value==="string"&&!value.trim())};
  var canonicalUnit=function(value){return ({"g/g":"mg/mg","mg/dl":"mg/dL","μmol/L":"µmol/L","umol/L":"µmol/L"})[value]||value};
  var fields=["BCR_inputMode","BCR_protein","BCR_proteinUnit","BCR_creatinine","BCR_creatinineUnit","BCR_reportedValue","BCR_reportedUnit"];
  if(selected==="B_Cr"&&!Object.keys(values).some(function(key){return key.indexOf("BCR_")===0})&&(present(values.U_Prot)||present(values.V24)||present(values.Ucr))){
    values.BCR_inputMode="legacy";
    // A legacy ratio stores protein mass, volume and creatinine, not two
    // concentrations. Comparing defaults must not change their clinical meaning.
    ["U_Prot","V24","Ucr"].forEach(function(key){if(typeof values[key]==="number")values[key]=String(values[key])});
  }
  if(own("BCR_legacyAliases")){
    var aliases=values.BCR_legacyAliases;
    if(typeof aliases==="string")try{aliases=JSON.parse(aliases)}catch{}
    if(aliases&&typeof aliases==="object"&&!Array.isArray(aliases)&&Object.keys(aliases).length&&Object.keys(aliases).every(function(key){
      return ["U_Prot","V24","Ucr"].indexOf(key)!==-1&&["string","number"].indexOf(typeof aliases[key])!==-1&&String(aliases[key]).trim()&&
        String(aliases[key]).length<=512&&(typeof aliases[key]!=="number"||Number.isFinite(aliases[key]));
    }))delete values.BCR_legacyAliases;
  }
  var quantities=[["BCR_protein","BCR_proteinUnit","protein","mg/L"],
    ["BCR_creatinine","BCR_creatinineUnit","creatinine","mg/dL"],
    ["BCR_reportedValue","BCR_reportedUnit","reportedValue","mg/mg"]];
  var prior=values.BCR_unitSemantics,meaning={};
  if(values.BCR_inputMode==="legacy"||quantities.some(function(item){return present(values[item[0]])})){
    if(!own("BCR_inputMode"))values.BCR_inputMode="concentration";
    quantities.forEach(function(item){
      if(!present(values[item[0]]))return;
      if(typeof values[item[0]]==="number")values[item[0]]=String(values[item[0]]);
      meaning[item[2]]=canonicalUnit(own(item[1])?values[item[1]]:prior&&typeof prior==="object"&&Object.prototype.hasOwnProperty.call(prior,item[2])?prior[item[2]]:item[3]);
    });
    values.BCR_unitSemantics=meaning;
  }else{
    fields.forEach(function(key){delete values[key]});
    delete values.BCR_unitSemantics;
  }
  if(own("BCR_reportedUnitOriginal")&&["g/g"].indexOf(values.BCR_reportedUnitOriginal)!==-1&&
    (!present(values.BCR_reportedValue)||canonicalUnit(values.BCR_reportedUnitOriginal)===meaning.reportedValue))delete values.BCR_reportedUnitOriginal;
  var context=values.BCR_contextSemantics&&typeof values.BCR_contextSemantics==="object"&&!Array.isArray(values.BCR_contextSemantics)?Object.assign({},values.BCR_contextSemantics):{};
  ["sameSpecimen","collectionProblem","collectionHours","durationKnown"].forEach(function(key){
    var id="BCR_"+key;
    if(!own(id))return;
    var raw=values[id];delete values[id];delete context[key];
    if(!present(raw)||key==="sameSpecimen"&&raw==="assumed")return;
    var text=String(raw);
    if(key==="sameSpecimen")text=["true","yes","confirmed"].indexOf(text)!==-1?"confirmed":["false","no","different"].indexOf(text)!==-1?"different":text;
    else if(key!=="collectionHours")text=["true","yes"].indexOf(text)!==-1?"true":["false","no"].indexOf(text)!==-1?"false":text;
    context[key]=text;
  });
  if(Object.keys(context).length)values.BCR_contextSemantics=context;
  else delete values.BCR_contextSemantics;
}
// Ca/Cit selectors state the units actually entered on the report. Preserve
// their meaning before the generic Unit-suffix cleanup, especially because
// mass and molar citrate ratios cannot be converted without a known basis.
// Everything below operates only on detached save-comparison data.
function normalizeCalciumCitrateStatusInputs(session){
  if(!session||typeof session!=="object"||Array.isArray(session))return;
  var values=session.inputs,preserved=session.preservedInputs;
  var selected=session.selectedFormula||values&&values.formulaPicker||preserved&&preserved.formulaPicker;
  if((!values||typeof values!=="object"||Array.isArray(values))&&selected==="Ca_Cit"&&preserved&&typeof preserved==="object"&&!Array.isArray(preserved))values=session.inputs=Object.assign({},preserved);
  if(!values||typeof values!=="object"||Array.isArray(values))return;
  if(selected==="Ca_Cit"&&preserved&&typeof preserved==="object"&&!Array.isArray(preserved))values=session.inputs=Object.assign({},preserved,values);
  var own=function(key){return Object.prototype.hasOwnProperty.call(values,key)};
  var present=function(value){return value!==null&&value!==undefined&&!(typeof value==="string"&&!value.trim())};
  var canonicalUnit=function(value){return ({"g/g":"mg/mg","mol/mol":"mmol/mmol","mg/dl":"mg/dL","μmol/L":"µmol/L","umol/L":"µmol/L"})[value]||value};
  var fields=["CACIT_inputMode","CACIT_calcium","CACIT_calciumUnit","CACIT_citrate","CACIT_citrateUnit","CACIT_reportedValue","CACIT_reportedUnit"];
  var legacy=selected==="Ca_Cit"&&!Object.keys(values).some(function(key){return key.indexOf("CACIT_")===0})&&(present(values.U_Ca)||present(values.U_Cit));
  if(legacy){
    values.CACIT_inputMode="concentration";
    if(own("U_Ca"))values.CACIT_calcium=values.U_Ca;
    if(own("U_Cit"))values.CACIT_citrate=values.U_Cit;
    values.CACIT_calciumUnit="mmol/L";values.CACIT_citrateUnit="mg/dL";
    ["U_Ca","U_Cit"].forEach(function(key){if(typeof values[key]==="number")values[key]=String(values[key])});
    values.CACIT_reportingEntity="citric_acid";
  }
  var measured=legacy||["CACIT_calcium","CACIT_citrate","CACIT_reportedValue"].some(function(id){return present(values[id])});
  if(selected==="Ca_Cit"){
    var belongs=function(value){return value&&typeof value==="object"&&!Array.isArray(value)&&!["sourceFormula","sourceFormulaId","formulaId"].some(function(key){return Object.prototype.hasOwnProperty.call(value,key)&&value[key]!=="Ca_Cit"})};
    var snapshots=[session.caCitSnapshot,session.context&&session.context.caCitSnapshot,session.sourceContext&&session.sourceContext.caCitSnapshot].map(function(value){return value&&value.snapshot||value}).filter(function(value){return belongs(value)&&value.schema==="clcr-ca-cit"&&value.version===1&&value.sourceFormula==="Ca_Cit"});
    var contexts=[values].concat(snapshots.reduce(function(all,value){return all.concat(value.context,value.input)},[]),[session.context&&session.context.caCit,session.sourceContext&&session.sourceContext.caCit,session.context,session.sourceContext]).filter(belongs);
    var aliases={sameSpecimen:["concentrationSameSpecimen","sameSpecimen","sameUrineSample"],collectionProblem:["collectionProblem"],
      collectionHours:["collectionHours","durationHours","hours"],durationKnown:["durationKnown"],sampleType:["sampleType","specimen"],sampleSource:["sampleSource"],durationSource:["durationSource"]};
    Object.keys(aliases).forEach(function(key){
      var id="CACIT_"+key;
      if(own(id))return;
      contexts.some(function(context){
        return [context,context.knownFacts,context.clock].filter(belongs).some(function(source){
          var sourceKey=Object.prototype.hasOwnProperty.call(source,id)?id:aliases[key].find(function(alias){return Object.prototype.hasOwnProperty.call(source,alias)});
          if(sourceKey===undefined)return false;
          var raw=source[sourceKey];values[id]=raw==null?"":["string","number","boolean"].indexOf(typeof raw)!==-1?String(raw):"";return true;
        });
      });
    });
    var negativeProtocol=["collectionStartVoidDiscarded","collectionFinalVoidIncluded","collectionNoMissedVoids","collectionNoSpillage","collectionNoExtraVoids","collectionStorageFollowed"];
    if(!own("CACIT_collectionProblem")&&(values.Cl24CollectionProblem===true||values.Cl24CollectionProblem==="true"||negativeProtocol.some(function(id){return values["ui_"+id+"_answer"]==="no"})||contexts.some(function(context){var facts=context.knownFacts;return facts&&typeof facts==="object"&&(facts.Cl24CollectionProblem===true||facts.knownIncomplete===true||negativeProtocol.some(function(id){return facts[id]===false}))})))values.CACIT_collectionProblem="true";
    if(!own("CACIT_collectionHours")&&present(values.Cl24DurationHours)&&(!present(values.Cl24DurationSource)||["hours","captured","legacy-dates","invalid"].indexOf(values.Cl24DurationSource)!==-1)){
      values.CACIT_collectionHours=String(values.Cl24DurationHours);values.CACIT_durationKnown="true";values.CACIT_durationSource="captured";
    }
    if(measured){
      if(!own("CACIT_sampleType"))values.CACIT_sampleType="unknown";
      if(!own("CACIT_sampleSource"))values.CACIT_sampleSource="historical-missing";
      if(!own("CACIT_collectionHours")&&!own("CACIT_durationKnown"))values.CACIT_durationKnown="false";
      if(!own("CACIT_collectionHours")&&!own("CACIT_durationSource"))values.CACIT_durationSource="historical-missing";
    }
    var contextKeys=["knownFacts","confounders","concentrationSameSpecimen","sameSpecimen","sameUrineSample","reportedSameSpecimen","CACIT_reportedSameSpecimen","collectionProblem",
      "collectionHours","durationHours","hours","durationKnown","sampleType","specimen","sampleSource","durationSource"];
    var inputFacts=Object.fromEntries(contextKeys.filter(own).map(function(key){return [key,values[key]]}));
    var materialContexts=[Object.keys(inputFacts).length?inputFacts:null].concat(snapshots.map(function(value){return value.context}),[session.context,session.sourceContext]).filter(belongs);
    var carrier=values.CACIT_sourceContext,priorCarrier=carrier;
    if(typeof carrier==="string")try{carrier=carrier.trim()?JSON.parse(carrier):null}catch{}
    var sorted=function(value){if(Array.isArray(value))return value.map(sorted);if(value&&typeof value==="object")return Object.fromEntries(Object.keys(value).sort().map(function(key){return [key,sorted(value[key])]}));return value};
    if(materialContexts.length){
      var reusable=carrier&&typeof carrier==="object"&&!Array.isArray(carrier)&&carrier.version===1&&Array.isArray(carrier.contexts),seen={};
      var combined=(reusable?carrier.contexts:[]).concat(materialContexts).filter(function(value){var key=JSON.stringify(sorted(value));if(Object.prototype.hasOwnProperty.call(seen,key))return false;seen[key]=true;return true});
      carrier=Object.assign({},reusable?carrier:{version:1},{contexts:combined},!reusable&&present(priorCarrier)?{unreadableSourceContext:typeof priorCarrier==="string"?priorCarrier:JSON.stringify(priorCarrier)}:{});
    }
    if(carrier&&typeof carrier==="object"&&!Array.isArray(carrier)&&carrier.version===1&&Array.isArray(carrier.contexts)){
      var fallback=carrier.patientFallback&&typeof carrier.patientFallback==="object"&&!Array.isArray(carrier.patientFallback)?Object.assign({},carrier.patientFallback):{},sourceAge=snapshots[0]&&snapshots[0].context;
      [["age",["age","ageMonths","ageDays"]],["sex",["sex"]]].forEach(function(item){
        var group=item[0],ids=item[1],text=function(value){return value==null?"":["string","number","boolean"].indexOf(typeof value)!==-1?String(value):""};
        if(fallback[group]&&typeof fallback[group]==="object"&&ids.some(function(id){return text(values[id])!==text(fallback[group].fields&&fallback[group].fields[id])}))delete fallback[group];
        if(fallback[group]||ids.some(own)||!sourceAge||typeof sourceAge!=="object")return;
        if(group==="age"&&typeof sourceAge.ageYears==="number"&&Number.isFinite(sourceAge.ageYears))fallback.age={fields:Object.fromEntries(ids.map(function(id){return [id,""]})),context:Object.fromEntries(["ageYears","ageYearsRaw","ageExact","agePrecision","ageInterval"].filter(function(key){return Object.prototype.hasOwnProperty.call(sourceAge,key)}).map(function(key){return [key,sourceAge[key]]}))};
        else if(group==="sex"&&["M","F","male","female"].indexOf(sourceAge.sex)!==-1)fallback.sex={fields:{sex:""},context:{sex:sourceAge.sex}};
      });
      if(Object.keys(fallback).length)carrier.patientFallback=fallback;else delete carrier.patientFallback;
    }
    if(present(carrier)){
      // Keep false/null facts inside canonical JSON, before the generic empty
      // value cleanup, so reading an imported context never erases its meaning.
      values.CACIT_sourceContext=carrier&&typeof carrier==="object"?JSON.stringify(sorted(carrier)):typeof priorCarrier==="string"?priorCarrier:JSON.stringify(carrier);
    }
    if(belongs(session.context))delete session.context;
    if(belongs(session.sourceContext))delete session.sourceContext;
    var ownSnapshot=session.caCitSnapshot&&session.caCitSnapshot.snapshot||session.caCitSnapshot;
    if(snapshots.indexOf(ownSnapshot)!==-1)delete session.caCitSnapshot;
  }
  if(own("CACIT_sourceContext")&&present(values.CACIT_sourceContext)){
    var metadata=values.CACIT_sourceContext;
    if(typeof metadata==="string")try{metadata=JSON.parse(metadata)}catch{}
    if(metadata&&typeof metadata==="object"){
      var sortMetadata=function(value){if(Array.isArray(value))return value.map(sortMetadata);if(value&&typeof value==="object")return Object.fromEntries(Object.keys(value).sort().map(function(key){return [key,sortMetadata(value[key])]}));return value};
      values.CACIT_sourceContext=JSON.stringify(sortMetadata(metadata));
    }
  }
  if(own("CACIT_legacyAliases")){
    var legacyAliases=values.CACIT_legacyAliases;
    if(typeof legacyAliases==="string")try{legacyAliases=JSON.parse(legacyAliases)}catch{}
    if(legacyAliases&&typeof legacyAliases==="object"&&!Array.isArray(legacyAliases)&&Object.keys(legacyAliases).length&&Object.keys(legacyAliases).every(function(key){
      return ["U_Ca","U_Cit"].indexOf(key)!==-1&&["string","number"].indexOf(typeof legacyAliases[key])!==-1&&String(legacyAliases[key]).trim()&&
        String(legacyAliases[key]).length<=512&&(typeof legacyAliases[key]!=="number"||Number.isFinite(legacyAliases[key]));
    })){
      delete values.CACIT_legacyAliases;
      ["U_Ca","U_Cit"].forEach(function(key){if(typeof values[key]==="number")values[key]=String(values[key])});
    }
  }
  var quantities=[["CACIT_calcium","CACIT_calciumUnit","calcium","mmol/L"],
    ["CACIT_citrate","CACIT_citrateUnit","citrate","mg/dL"],
    ["CACIT_reportedValue","CACIT_reportedUnit","reportedValue","mg/mg"]];
  var prior=values.CACIT_unitSemantics,meaning={};
  if(quantities.some(function(item){return present(values[item[0]])})){
    if(!own("CACIT_inputMode"))values.CACIT_inputMode="concentration";
    if(values.CACIT_inputMode==="direct")values.CACIT_inputMode="reported";
    quantities.forEach(function(item){
      if(!present(values[item[0]]))return;
      if(typeof values[item[0]]==="number")values[item[0]]=String(values[item[0]]);
      meaning[item[2]]=canonicalUnit(own(item[1])?values[item[1]]:prior&&typeof prior==="object"&&Object.prototype.hasOwnProperty.call(prior,item[2])?prior[item[2]]:item[3]);
    });
    values.CACIT_unitSemantics=meaning;
  }else{
    fields.forEach(function(key){delete values[key]});
    delete values.CACIT_unitSemantics;
  }
  if(own("CACIT_reportedUnitOriginal")&&["g/g","mol/mol"].indexOf(values.CACIT_reportedUnitOriginal)!==-1&&
    (!present(values.CACIT_reportedValue)||canonicalUnit(values.CACIT_reportedUnitOriginal)===meaning.reportedValue))delete values.CACIT_reportedUnitOriginal;
  // The new form describes its expected DZM material as an assumption. That
  // untouched assumption is presentation, whereas confirmed or historical
  // material provenance remains part of the patient's comparison.
  if(values.CACIT_sampleType==="timed"&&values.CACIT_sampleSource==="assumed-current"){
    delete values.CACIT_sampleType;delete values.CACIT_sampleSource;
  }
  var context=values.CACIT_contextSemantics&&typeof values.CACIT_contextSemantics==="object"&&!Array.isArray(values.CACIT_contextSemantics)?Object.assign({},values.CACIT_contextSemantics):{};
  ["sameSpecimen","collectionProblem","collectionHours","durationKnown","sampleType","sampleSource","durationSource"].forEach(function(key){
    var id="CACIT_"+key;
    if(!own(id))return;
    var raw=values[id];delete values[id];delete context[key];
    if(!present(raw)||key==="sameSpecimen"&&raw==="assumed")return;
    var text=String(raw);
    if(key==="sameSpecimen")text=["true","yes","confirmed"].indexOf(text)!==-1?"confirmed":["false","no","different"].indexOf(text)!==-1?"different":text;
    else if(key==="collectionProblem"||key==="durationKnown")text=["true","yes"].indexOf(text)!==-1?"true":["false","no"].indexOf(text)!==-1?"false":text;
    context[key]=text;
  });
  if(Object.keys(context).length)values.CACIT_contextSemantics=context;
  else delete values.CACIT_contextSemantics;
}
function normalizeClcrStatusInputs(session){
  var inputs=session&&session.inputs;
  if(!inputs||typeof inputs!=="object"||Array.isArray(inputs))return;
  var defaults={
    ktvVariant:"spktv",
    ACR_entry_mode:"concentration",PCR_entry_mode:"concentration",
    CaCr_entry_mode:"concentration",OxCr_entry_mode:"concentration",CitCr_entry_mode:"concentration",
    CitCr_reported_basis:"unknown",citrateSpotReportingEntity:"unknown",creatinineState:"unknown",
    CA_inputMode:"concentration",CA_clinicalMode:"general",MG_inputMode:"concentration",UA_inputMode:"concentration",PO4_inputMode:"concentration",Prot_inputMode:"concentration",Na_inputMode:"concentration",K_inputMode:"concentration",
    OXDZM_inputMode:"concentration",OXDZM_reportingEntity:"unknown",
    CITDZM_inputMode:"concentration",CITDZM_reportingEntity:"unknown"
  };
  Object.keys(defaults).forEach(function(key){if(inputs[key]===defaults[key])delete inputs[key]});
  // Dedicated DZM forms use hidden text controls. Normalize only their exact
  // false defaults; a true historical-unknown marker remains clinical input.
  ["PO4_durationNeedsConfirmation","Prot_durationNeedsConfirmation","Na_durationNeedsConfirmation","K_durationNeedsConfirmation","OXDZM_durationNeedsConfirmation","CITDZM_durationNeedsConfirmation"].forEach(function(key){if(inputs[key]==="false")delete inputs[key]});
  [["Cl24DurationHours","Cl24DurationSource"],["CA_collectionHours","CA_collectionSource"],
    ["MG_collectionHours","MG_collectionSource"],["UA_collectionHours","UA_collectionSource"],
    ["PO4_collectionHours","PO4_collectionSource"],["Prot_collectionHours","Prot_collectionSource"],["Na_collectionHours","Na_collectionSource"],["K_collectionHours","K_collectionSource"],["OXDZM_collectionHours","OXDZM_collectionSource"],["CITDZM_collectionHours","CITDZM_collectionSource"]].forEach(function(pair){
    var value=inputs[pair[0]],source=inputs[pair[1]],present=value!==null&&value!==undefined&&String(value).trim()!=="";
    // Old fingerprints omitted blank reset hours but retained their assumed
    // source. Match ClcrCollectionDuration's absent/default semantics without
    // changing the session or accepting an unresolved historical collection.
    var flag=inputs[pair[0]==="Cl24DurationHours"?"durationNeedsConfirmation":pair[0].split("_")[0]+"_durationNeedsConfirmation"];
    var needsConfirmation=flag===true||flag==="true"||inputs.durationNeedsConfirmation===true||inputs.durationNeedsConfirmation==="true";
    if(source==="assumed-24h"&&(value==null||typeof value==="string"&&value.trim()==="")&&!needsConfirmation)delete inputs[pair[1]];
    // This is the existing durationFields migration: an entered historical
    // duration without a provenance field is manual, including an explicit 24.
    if(present&&(source===undefined||source===null||source===""))inputs[pair[1]]="hours";
    if(present&&source==="assumed-24h"&&/^[+]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?$/i.test(String(value).trim())&&Number(String(value).trim().replace(",","."))===24){
      delete inputs[pair[0]];delete inputs[pair[1]];
    }
  });
}
function Q(){if(typeof n.collectUserData!="function")return null;try{var e=n.collectUserData({source:"save-status-indicator"});return e?(delete e.timestampISO,JSON.stringify(e)):null}catch{return null}}function P(e){if(!e||typeof e!="object")return e;var t;try{t=JSON.parse(JSON.stringify(statusGrowthPayload(e)))}catch{return e}return delete t.timestampISO,delete t.timestamp,delete t.version,delete t.savedAtISO,t}function X(e){if(!e||typeof e!="object")return e;normalizeSodiumStatusQuantities(e);normalizePotassiumStatusQuantities(e);normalizeUrateCreatinineStatusInputs(e);normalizeCacrDzmStatusInputs(e);normalizeMagnesiumCalciumStatusInputs(e);normalizePhosphorusCreatinineStatusInputs(e);normalizeProteinCreatinineStatusInputs(e);normalizeCalciumCitrateStatusInputs(e);try{["savedAtISO","source","version","legacyVersion","currentVersion","selectedFormula","preserveAcrossVersions","preservedInputs","summary"].forEach(function(t){try{delete e[t]}catch{}}),e.inputs&&typeof e.inputs=="object"&&(["fullName","age","ageMonths","sex","weight","height","formulaSearch","formulaPicker","samePatientMode","currentVersion","version","selectedFormula"].forEach(function(t){try{delete e.inputs[t]}catch{}}),Object.keys(e.inputs).forEach(function(t){if(/unit$/i.test(t))try{delete e.inputs[t]}catch{}}))}catch{}normalizeClcrStatusInputs(e);return e}function b(e){if(!e||typeof e!="object")return e;try{delete e.doctor}catch{}try{delete e.zscore}catch{}try{delete e.bpDataToggle}catch{}try{delete e.bisphos}catch{}return e}function ee(e){try{statusGrowthInputs().forEach(function(t){e&&e[t]&&e[t].data&&typeof e[t].data=="object"&&(e[t].data={measurements:e[t].data.measurements})})}catch{}return e}function M(e){if(e!=null){if(Array.isArray(e)){for(var t=[],r=0;r<e.length;r++){var a=M(e[r]);a!==void 0&&t.push(a)}return t.length?t:void 0}if(typeof e=="object"){for(var u=Object.create(null),m=Object.keys(e).sort(),y=0;y<m.length;y++){var T=M(e[m[y]]);T!==void 0&&(u[m[y]]=T)}return Object.keys(u).length?u:void 0}return typeof e=="string"?e.trim()===""?void 0:e:typeof e=="boolean"&&e===!1?void 0:e}}function te(e){try{if(e?.core)e.core=statusGrowthPayload(e.core);normalizeStatusAdultGrowth(e);normalizeStatusInputs(e);normalizeStatusUiDefaults(e);normalizeStatusVaultMetadata(e);normalizeStatusEmptyBoneAge(e);normalizeStatusAutomaticDiet(e);normalizeStatusMeasurementUi(e);e&&e.clcr&&X(e.clcr);e&&e.core&&ee(e.core);var t=M(e);return t===void 0?{}:t}catch{return e}}function ne(){var e=n.VildaPersistence;try{if(e&&typeof e.readClcrSession=="function")return e.readClcrSession()}catch{}return null}function re(){if(typeof n.collectUserData!="function"||typeof n.hasMeaningfulMainSessionData!="function")return!1;try{var e=n.collectUserData({source:"save-status-fullform-check"});return!!(e&&n.hasMeaningfulMainSessionData(e))}catch{return!1}}function C(){if(statusReadOnly)return;if(typeof n.saveMainSessionNow=="function"&&re())try{n.saveMainSessionNow({force:!0})}catch{}}function ie(){var e=n.VildaPersistence;try{if(e&&typeof e.readMainSession=="function"){var t=e.readMainSession();if(t&&typeof t=="object")return P(t)}}catch{}if(typeof n.collectUserData=="function")try{var r=n.collectUserData({source:"save-status-canonical-fallback"});return typeof n.hasMeaningfulMainSessionData=="function"?r&&n.hasMeaningfulMainSessionData(r)?P(r):null:r?P(r):null}catch{}return null}function E(){var e=ie();if(e==null)return null;if(e&&typeof e=="object"&&e.clcr!==void 0)try{delete e.clcr}catch{}b(e);var t=ne(),r=t?X(P(t)):null,a={core:e,clcr:r};a=te(a);try{return JSON.stringify(a)}catch{return null}}var O="vilda-save-ref-v1",L=null;function k(){try{var e=n.sessionStorage;if(!e)return L;var t=e.getItem(O),r=t?JSON.parse(t):null;if(r&&typeof r.fp==="string")try{r.fp=JSON.stringify(te(JSON.parse(r.fp)))}catch{}return r}catch{return L}}function U(e){L=e||null;if(statusReadOnly)return;try{var t=n.sessionStorage;if(!t)return;e?t.setItem(O,JSON.stringify(e)):t.removeItem(O)}catch{}}function I(){U(f?{fp:f,growth:savedGrowth,dirty:!!p,savedAtISO:l||null,snapshotCount:d||null,patientName:v||null}:null)}function N(){f=null,p=!1,U(null)}function ae(e){if(!e||typeof n.hasMeaningfulMainSessionData!="function"||!n.hasMeaningfulMainSessionData(e))return!1;var t;try{t=JSON.parse(JSON.stringify(e))}catch{return!0}return delete t.doctor,delete t.zscore,delete t.bpDataToggle,delete t.bisphos,delete t.clcr,delete t.steroid,n.hasMeaningfulMainSessionData(t)}function statusSharedSessionHasPatient(value){
  if(!value||typeof value!=="object")return false;
  var user=value.user||{},name=value.name&&String(value.name).trim();
  return !!(name||user.weight||user.height||user.age!=null&&user.age!=="");
}
function _(){var e=n.VildaPersistence;try{if(e&&typeof e.readMainSession==="function"){var t=e.readMainSession();if(t&&(typeof n.hasMeaningfulMainSessionData==="function"?ae(t):statusSharedSessionHasPatient(t)))return!1}}catch{}if(typeof n.collectUserData!="function")return!0;try{var r=n.collectUserData({source:"save-status-indicator-empty-check"});if(!r)return!0;var a=r.name&&String(r.name).trim(),u=r.user||{},m=!!a,y=!!(u.weight||u.height||u.age!=null&&u.age!=="");return!(m||y)}catch{return!0}}function R(e){if(!e)return"";try{var t=new Date(e).getTime();if(!isFinite(t))return"";var r=Date.now()-t,a=Math.round(r/6e4);if(a<1)return"przed chwil\u0105";if(a<60)return a+" min temu";var u=Math.round(a/60);if(u<24)return u+" godz. temu";var m=Math.round(u/24);return m<7?m+(m===1?" dzie\u0144 temu":" dni temu"):new Date(e).toLocaleDateString("pl-PL")}catch{return""}}function getSavedVisitPresentation(visit){
  var patient=statusPatientId(),vault=n.VildaVault;
  if(visit===undefined&&patient){
    var encounter=n.VildaHomeEncounter;
    if(!encounter&&n.frameElement?.title==="DocPro")encounter=n.parent?.VildaShell?.captureHomeVisitWriter?.(n)?.encounter;
    visit=encounter?.state?.(patient);
  }
  var sessionOnly=vault?.isCloudOnlyMode?.()||vault?.isEphemeralMode?.()?true:
    typeof vault?.isCloudOnlyMode==="function"&&typeof vault?.isEphemeralMode==="function"?false:null;
  var rapid=!patient&&s===i.SAVED&&rapidSavedReference(decisionOwner())!==null;
  var presentation={draft:!!(patient&&visit?.mode==="new"&&visit.visitId&&!visit.snapshotId),hasRecord:!!(patient&&(visit?.snapshotId||l))||rapid,sessionOnly:sessionOnly};
  // Between commit and comparison only the original owner may show progress.
  // Never publish the saved reference early, even when the form is unchanged.
  if(s===i.SAVING) presentation.confirmingSave=confirmingSaveOwner
    ? currentSaveConfirmation() : n.VildaDataImportExport?.isSaveUserDataPending?.();
  return presentation;
}
function H(state){
  if(state===i.SAVED){
    var saved=getSavedVisitPresentation();
    if(saved.draft)return "Szkic wizyty czeka na pierwszy zapis w historii.";
    if(!saved.hasRecord)return "Bez nowych zmian";
    return "Dane pacjenta zapisane"+(saved.sessionOnly===true?" w tej sesji":saved.sessionOnly===false?" na urządzeniu":"")+(l?" · "+R(l):"");
  }
  if(state===i.DIRTY)return "Niezapisane zmiany. Zapisz bieżące dane pacjenta.";
  if(state===i.SAVING)return "Trwa zapisywanie danych pacjenta.";
  if(state===i.ERROR)return h||"Nie udało się potwierdzić zapisu danych pacjenta.";
  var unbound=unboundRecordForm(state);
  if(unbound)return "Formularz pacjenta "+(unbound.name?unbound.name+" ":"")+"bez otwartej karty. Nie można go zapisać — wyczyść formularz albo wybierz pacjenta z listy.";
  if(state===i.NEW_PATIENT)return "Nowy pacjent. Zapisz dane, aby utworzyć kartotekę.";
  return "";
}function c(e){if(e!==s){var t=s;s=e,e===i.DIRTY&&(S=Date.now()),e===i.SAVED&&(S=null),e===i.HIDDEN&&(S=null);try{n.console&&typeof n.console.debug=="function"&&n.console.debug("[vilda-save-status] "+t+" \u2192 "+e)}catch{}}g()}function B(){
  if(statusReadOnly){reconcileFromSharedReference();return}
  if(s===i.SAVING||!isReadyForSharedReference())return;
  // Lokalny stan hidden nie świadczy o braku zapisu: późna ramka może już
  // widzieć pacjenta we wspólnej sesji. Najpierw przejmuje jego referencję.
  adoptSharedStatusReference();
  if(renderCurrentStatusDecision(false))return;
  if(f===null){c(_()?i.HIDDEN:i.NEW_PATIENT);return}
  var current=E();
  if(current!==null){
    var dirty=!matchesSavedVisit(current,f,statusPatientId())||statusGrowthChanged(ie(),savedGrowth);
    if(p!==dirty){p=dirty;I()}
    c(dirty?i.DIRTY:i.SAVED);
  }
}
function ue(){C(),B()}function J(scope){
  if(scope&&(!sameStatusScope(scope,captureStatusScope())||statusEditBlocked()))return;
  try{if(n.__vildaPersistRestoring===!0)return}catch{}
  if(statusPauseRemaining()>0){deferStatusEdit(scope);return}
  if(canDeferStatusEdit(scope)){compareStatusAfterPersist(scope);return}
  B();
}
function w(e){
  if(e&&e.isTrusted===!1)return;
  markStatusEditBeforeReference(e);
  try{if(n.__vildaPersistRestoring===!0)return}catch{}
  var scope=e&&e.isTrusted===!0?captureStatusScope():null;
  if(o){clearTimeout(o);o=null}
  if(statusPauseRemaining()>0){deferStatusEdit(scope);return}
  scheduledStatusEdit=scope;
  o=setTimeout(function(){o=null;J(scope)},400);
}
// P-WYLOGUJ-PYTANIE: a reload can come before the delayed comparison. Finish it while the
// form still exists, so the reopened page knows about the last entry.
function finishStatusEditBeforeLeaving(){
  var scope=o?scheduledStatusEdit:pausedStatusEdit;
  if(!o&&!scope)return;
  if(o){clearTimeout(o);o=null}
  clearPausedStatusEdit();
  if(canDeferStatusEdit(scope))compareStatusAfterPersist(scope);
  else if(statusPauseRemaining()<=0)J(scope);
}
function j(){
  if(n.VildaGuestMode===!0||statusGrowthPending()){c(i.HIDDEN);return}
  if(typeof n.collectUserData!=="function"&&isReadyForSharedReference()){reconcileFromSharedReference();return}
  adoptSharedStatusReference();
  if(renderCurrentStatusDecision(false))return;
  if(_()){c(i.HIDDEN);return}
  if(f===null){c(i.NEW_PATIENT);return}
  c(p?i.DIRTY:i.SAVED);
}
function V(){decisionOwnerBoundary();invalidateStatusPublication(),D=!0,j()}function Y(){rapidSaved=null;decisionOwnerBoundary();invalidateStatusPublication(),confirmApplySequence(),D=!1,N(),l=null,d=null,v=null,S=null,h=null,c(i.HIDDEN)}function W(e){
  // A vault notification may come from another form or precede this save's
  // receipt. Only the matching committed DIX witness can establish a baseline.
  var savedPatient=e&&typeof e.patientId==="string"&&e.patientId?e.patientId:null;
  if(savedPatient&&savedPatient!==statusPatientId())return;
  scheduleSharedStatusReconcile();
}
function currentSaveConfirmation(){
  try{return sameDecisionOwner(confirmingSaveOwner,decisionOwner(),committedStatusSelector.patientId)}catch{return false}
}
function publishCommittedStatus(detail,witness){
  var fingerprint,owner;
  try{fingerprint=committedStatusFingerprint(witness.payload);owner=decisionOwner()}catch{return}
  if(fingerprint===null)return;
  invalidateStatusPublication();confirmApplySequence(detail,true);
  committedStatusSelector={patientId:witness.patientId,snapshotId:witness.snapshotId,applySequence:witness.applySequence};
  l=detail.savedAtISO||null;d=detail.snapshotCount||null;v=detail.name||null;h=null;
  if(o){clearTimeout(o);o=null}
  f=fingerprint;savedGrowth=statusGrowthKey(witness.payload);p=false;I();
  var scope=captureStatusScope(),started=Date.now();
  confirmingSaveOwner=owner;
  publishStatusLater(function finish(){
    if(scope.generation!==statusGeneration||scope.applySequence!==currentApplySequence()||witness.patientId!==statusPatientId()||f!==fingerprint)return;
    if(!currentSaveConfirmation())return;
    var decision=readCurrentDecision(true);
    if(!decision.ready){
      if(Date.now()-started<8000){n.setTimeout(finish,100);return}
      confirmingSaveOwner=null;
      h="Dane zapisano, ale bieżący formularz nie jest gotowy do porównania.";c(i.ERROR);return;
    }
    confirmingSaveOwner=null;
    p=decision.state===i.DIRTY;I();markStatusReferenceReady();c(decision.state);
  },witness.patientId,"save");
}
function G(e){
  if(statusReadOnly){scheduleSharedStatusReconcile();return}
  var sequence=e&&e.applySequence,latest=currentApplySequence();
  if(e&&e.source==="save"){
    // The event carries an identifier, never authority to acknowledge the DOM.
    if(!Number.isSafeInteger(sequence)||sequence<0||sequence!==latest||e.referenceVerified===false)return;
    var api=n.VildaDataImportExport,witness=null;
    try{witness=api&&typeof api.getCommittedSaveWitness==="function"&&api.getCommittedSaveWitness({patientId:e.patientId,snapshotId:e.snapshotId,applySequence:sequence})}catch{}
    if(!witness||witness.patientId!==e.patientId||witness.snapshotId!==e.snapshotId||witness.applySequence!==sequence)return;
    publishCommittedStatus(e,witness);return;
  }
  if(Number.isSafeInteger(sequence)&&sequence!==latest)return;
  decisionOwnerBoundary();invalidateStatusPublication();confirmApplySequence(e,false);
  committedStatusSelector=null;
  l=e&&e.savedAtISO||null;d=e&&e.snapshotCount||null;v=e&&e.name||null;h=null;
  o&&(clearTimeout(o),o=null);
  var target=e&&typeof e.patientId==="string"?e.patientId:statusPatientId();
  publishStatusLater(function(publication){publishLoadedStatus(publication);renderCurrentStatusDecision(false)},target,"load");
}function x(e){
  if(statusReadOnly){scheduleSharedStatusReconcile();return}
  if(obsoleteImport(e))return;
  decisionOwnerBoundary();invalidateStatusPublication(),l=null,d=null,v=e&&e.name||null,h=null,N();
  o&&(clearTimeout(o),o=null);
  publishStatusLater(function(){if(_()){c(i.HIDDEN);return}c(i.NEW_PATIENT)},statusPatientId(),"import");
}function Z(){decisionOwnerBoundary();if(statusReadOnly){scheduleSharedStatusReconcile();return}invalidateStatusPublication(),confirmApplySequence(),h=null,o&&(clearTimeout(o),o=null),publishStatusLater(function(publication){if(publishLoadedStatus(publication))renderCurrentStatusDecision(false)},statusPatientId())}function K(){rapidSaved=null;decisionOwnerBoundary();invalidateStatusPublication(),confirmApplySequence(),N(),l=null,d=null,v=null,S=null,h=null,o&&(clearTimeout(o),o=null),c(i.HIDDEN),setTimeout(function(){s!==i.HIDDEN&&_()&&c(i.HIDDEN)},300)}function cancelUnconfirmedSaveStatus(){
  if(s!==i.SAVING)return;
  var decision=readCurrentDecision(true);
  if(!decision.ready)return;
  p=decision.state===i.DIRTY;
  if(f!==null)I();
  cancelledSaveGeneration=statusGeneration;
  markStatusReferenceReady();c(decision.state);
}
function F(){
  if(statusReadOnly)return;
  try{
    var api=n.VildaDataImportExport;
    if(api&&typeof api.getSaveReadiness==="function"&&!api.getSaveReadiness().ready)return;
    if(api&&typeof api.isSaveUserDataPending==="function"){
      if(api.isSaveUserDataPending()&&s!==i.SAVING){invalidateStatusPublication();c(i.SAVING)}
      return;
    }
  }catch{return}
  (s===i.DIRTY||s===i.NEW_PATIENT||s===i.ERROR)&&(invalidateStatusPublication(),c(i.SAVING));
}function g(){announceUnboundForm();try{n.__vildaSaveStatusState={state:s,lastSavedAtISO:l,lastSnapshotCount:d,lastPatientName:v,dirtyStartedAt:S,lastError:h,relativeTimeStr:l?R(l):null}}catch{}if(!(typeof n.document>"u")){var e=n.document.getElementById("vildaPatientChip");if(e){for(var t=(e.className||"").split(/\s+/),r=[],a=0;a<t.length;a++){var u=t[a];u&&u.indexOf("vilda-save-state--")!==0&&r.push(u)}s&&r.push("vilda-save-state--"+s);var m=r.join(" ");e.className!==m&&(e.className=m);var y=H(s);y?e.getAttribute("title")!==y&&e.setAttribute("title",y):e.hasAttribute("title")&&e.removeAttribute("title")}}}function $(){var e=n.VildaVault;e&&(typeof e.onUnlock=="function"&&e.onUnlock(function(){V()}),typeof e.onLock=="function"&&e.onLock(function(){Y()}),typeof e.onPatientSaved=="function"&&e.onPatientSaved(function(t){W(t)}),/* P-FORMULARZ-BEZ-KARTY: usunięcie pacjenta, którego dane trzyma formularz, zdejmuje identyfikator karty bez zdarzenia storage w tym dokumencie. */typeof e.onPatientDeleted=="function"&&e.onPatientDeleted(function(){scheduleSharedStatusReconcile()}))}function se(){if(!(typeof n.document>"u")){["pointerdown","keydown","beforeinput","click"].forEach(function(type){n.document.addEventListener(type,rememberStatusBeforeEdit,!0)}),n.document.addEventListener("input",w,!0),n.document.addEventListener("change",w,!0),["saveDataBtnSidebar"].forEach(function(r){var a=n.document.getElementById(r);a&&a.addEventListener("click",F)}),n.document.addEventListener("vilda:patient-loaded",function(r){try{G(r&&r.detail||{})}catch{}}),/* P-PRZEJECIE-MODULY (2026-10-06): panel powloki przejmuje pacjenta wczytanego w innej ramce (vildaPersistRestoreAll, P-POWLOKA-ID) bez vilda:patient-loaded; wskaznik zostawal przy nazwie, numerze zapisu i odcisku formularza poprzedniego pacjenta. Po zmianie pacjenta sesji karty wskaznik zapomina wlasny punkt odniesienia i bierze wspolny (vilda-save-ref-v1), zapisany przez ramke, ktora pacjenta wczytala - jak przy starcie strony. */n.document.addEventListener("vilda:persist-restored",function(){
  // Także zapis tego samego pacjenta w innej ramce zmienia bazę/metadane.
  // Samo odtworzenie nigdy nie usuwa wspólnej referencji.
  try{scheduleSharedStatusReconcile()}catch{}
}),n.document.addEventListener("vilda:main-session-restored",function(){
  try{scheduleSharedStatusReconcile()}catch{}
}),n.document.addEventListener("vilda:intake-restore-readiness",function(){
  // The native restore calculation completed or failed; only re-read status.
  try{scheduleSharedStatusReconcile()}catch{}
}),n.document.addEventListener("vilda:sga-ui-intent-changed",function(){
  // Calculate and Reset can change the SGA record without an input event.
  // Read the completed form after its handler, without forcing a session save.
  if(isReadyForSharedReference()&&statusOwnsVisibleForm())scheduleSharedStatusReconcile();
}),/* P-OKNA-ZNACZNIK: a Start window writes its fields with script events, which
  w() skips on purpose. The clinician's own „Zastosuj” is the edit, so read
  the finished form again: after the click for a window that stays open, and
  after it closes for one that applies its data asynchronously. This only
  compares with the saved reference; equal data stays „zapisane”. */
n.document.addEventListener("click",function(e){
  const button=e.isTrusted===!0&&e.target?.closest?.(".vhome-detail-dialog .vhome-dialog-apply");
  if(!button||n.VildaGrowthMode?.free())return;
  appliedDialog=button.closest("dialog");
  n.setTimeout(readAppliedStatus,200,Date.now()+8000);
},!0),n.document.addEventListener("close",function(e){
  if(!appliedDialog||e.target!==appliedDialog)return;
  appliedDialog=null;
  n.setTimeout(readAppliedStatus,200,Date.now()+8000);
},!0),n.document.addEventListener("vilda:dob-restored",function(){
  // DOB announces only after its final restore counter reaches zero. Resume
  // the readonly comparison now; a prior unready boot render kept Hidden.
  try{reconcileFromSharedReference()}catch{}
}),n.document.addEventListener("vilda:auth-boot-settled",function(){
  // AuthUI sets its final ready flag before this event. Main/DOB restoration
  // can finish earlier, while an unlocked editable form still remains Hidden.
  try{reconcileFromSharedReference()}catch{}
}),n.document.addEventListener("vilda:growth-mode-changed",function(){
  // The account can unlock before the Free script has mounted. Read the
  // original reference once the active editor can supply its complete data.
  if(!statusGrowthPending())scheduleSharedStatusReconcile();
}),n.document.addEventListener("vilda:home-encounter-changed",function(){
  // Opening or resuming a draft changes the title even when its inputs still match the reference.
  if(s===i.SAVED)g();
}),n.document.addEventListener("vilda:session-changed",function(){
  if(typeof n.collectUserData!=="function")try{scheduleSharedStatusReconcile()}catch{}
}),typeof n.addEventListener==="function"&&(n.addEventListener("storage",sharedStatusStorageChanged),n.addEventListener("pagehide",finishStatusEditBeforeLeaving)),n.document.addEventListener("vilda:json-imported",function(r){try{x(r&&r.detail||{})}catch{}}),n.document.addEventListener("vilda:state-restored",function(r){try{Z(r&&r.detail||{})}catch{}}),n.document.addEventListener("vilda:load-choice-applied",function(r){try{statusLoadChoiceApplied(r&&r.detail)}catch{}}),/* P-POKWITANIE-WIZYTA (2026-10-15): przyciski G/Th/P nie generuja input/change, wiec chip zostawal „zapisane" po zmianie stadium, a straznik niezapisanych zmian (czyta ten stan) nie pytal o zapis. Swiadoma edycja oceny przelicza odcisk ta sama droga, co pole formularza. */n.document.addEventListener("vilda:puberty-assessment-changed",function(r){
  try{
    var reason=r&&r.detail&&r.detail.reason;
    if(reason==="edit")w({isTrusted:!0});
    // A card deletion can reach this indicator before the old examination
    // releases its owner. The first read then correctly refuses that data.
    // Re-read the live form after release, never carrying the old decision
    // into the next patient or treating the release itself as an edit.
    else if(reason==="clear"&&statusOwnsVisibleForm()&&unboundRecordForm(i.NEW_PATIENT))
      scheduleSharedStatusReconcile();
  }catch{}
}),typeof n.addEventListener=="function"&&n.addEventListener("vilda:user-state-cleared",function(){try{K()}catch{}});var e=0,t=setInterval(function(){var r=!1;["saveDataBtnSidebar"].forEach(function(a){var u=n.document.getElementById(a);u&&!u.__vildaSSIBound&&(u.addEventListener("click",F),u.__vildaSSIBound=!0,r=!0)}),e++,(r||e>50)&&clearInterval(t)},100)}}function ce(){z||(z=setInterval(function(){(s===i.SAVED||s===i.DIRTY)&&g()},3e4))}function q(){if(typeof n.document>"u"){$();return}if(n.document.readyState==="loading"){n.document.addEventListener("DOMContentLoaded",q,{once:!0});return}$(),se(),ce();var e=n.VildaVault;e&&typeof e.isUnlocked=="function"&&e.isUnlocked()&&V(),typeof n.addEventListener=="function"&&n.addEventListener("load",function(){try{var t=n.VildaVault;t&&typeof t.isUnlocked=="function"&&t.isUnlocked()&&!D?V():g()}catch{}},{once:!0})}n.VildaSaveStatusIndicator={STATES:i,finishPendingEdit:finishStatusEditBeforeLeaving,getCurrentDecision:getCurrentDecision,isCurrentDecision:isCurrentDecision,isCurrentDecisionOwner:isCurrentDecisionOwner,isCurrentPlanConflict:isCurrentPlanConflict,isSameDecisionContent:isSameDecisionContent,getUnchangedDecisionAfterSaveError:getUnchangedDecisionAfterSaveError,isCurrentDecisionAfterSave:isCurrentDecisionAfterSave,isSubmittedFormCurrent:isSubmittedFormCurrent,reconcileFromSharedReference:reconcileFromSharedReference,isReadyForSharedReference:isReadyForSharedReference,notifySaveStarted:F,notifySaveCancelled:cancelUnconfirmedSaveStatus,notifyRapidVisitSaved:notifyRapidVisitSaved,notifySaveFailed:function(e){h=e?String(e):null;c(i.ERROR)},getState:function(){return s},getUnboundForm:function(state){return unboundRecordForm(state)},getReferenceFingerprint:function(){return f},getSavedVisitPresentation:getSavedVisitPresentation,getLastSavedAtISO:function(){return l},getLastSnapshotCount:function(){return d},getLastPatientName:function(){return v},notifyExternalChange:function(t){try{if(n.__vildaPersistRestoring===!0)return}catch{}o&&clearTimeout(o),o=setTimeout(ue,400)},_onFormChange:J,_debouncedOnFormChange:w,_onUnlock:V,_onLock:Y,_onPatientSaved:W,_onPatientLoaded:G,_onJsonImported:x,_onStateRestored:Z,_onUserStateCleared:K,_onSaveClicked:F,_computeFormFingerprint:Q,_computeCanonicalFingerprint:E,_reconcileState:j,_readPersistedRef:k,_writePersistedRef:U,_clearPersistedRef:N,_setReferenceFingerprint:function(e){f=e},_forceTransition:function(e){c(e)},_relativeTime:R,_buildTitleAttr:H,_setLastSavedAtISO:function(e){l=e},_setLastSnapshotCount:function(e){d=e},_setLastPatientName:function(e){v=e},_setDirtyStartedAt:function(e){S=e},_setLastError:function(e){h=e}},typeof n<"u"&&(n.__vildaSaveStatusDebug=function(){var e=n.VildaVault,t=n.document&&n.document.getElementById("vildaPatientChip"),r={state:s,vaultUnlocked:!!(e&&typeof e.isUnlocked=="function"&&e.isUnlocked()),myVaultUnlockedFlag:D,referenceFingerprint:f?"["+f.length+" znak\xF3w]":null,lastSavedAtISO:l,lastSnapshotCount:d,lastPatientName:v,chipExists:!!t,chipClasses:t?t.className:null,chipTitle:t?t.getAttribute("title"):null,collectUserDataExists:typeof n.collectUserData,formMostlyEmpty:null};try{if(typeof n.collectUserData=="function"){var a=n.collectUserData({source:"debug"});r.formData=a?{name:a.name,user:a.user}:null,r.formMostlyEmpty=_()}}catch(u){r.formDataError=String(u)}return console.table(r),r}),q()})(typeof window<"u"?window:globalThis);
