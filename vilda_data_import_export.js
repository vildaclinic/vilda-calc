(function(r){"use strict";if(!r||r.VildaDataImportExport&&r.VildaDataImportExport.__vildaDataImportExport)return;/* P-PAL-ZAPIS (decyzja wlasciciela 2026-09-29): zapis niesie plan.palWybrany (true = PAL wybrany przez lekarza, false = wartosc domyslna). Dotad kazdy zapisany PAL po wczytaniu byl traktowany jak wybor lekarza, wiec pacjent zapisany przy starej wartosci domyslnej (np. 1,6 przy nadwadze 10-18 lat przed P-DIETA-STAB rata 3) zostawal na niej na zawsze. Zapisy bez znacznika: 1,4 i 1,6 (jedyne wartosci, jakie kiedykolwiek byly domyslne) = domyslne, inne = wybor lekarza. */// P-IMPORT-STATUS: operation identity is RAM-only, never part of the patient payload.
let vildaApplyLoadedDataSequence=0;
function getApplyLoadedDataSequence(){return vildaApplyLoadedDataSequence}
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

const PAL_DOMYSLNE_HISTORYCZNE=Object.freeze([1.4,1.6]);function vildaPalZapisuWybrany(p){if(!p||typeof p!="object")return!1;const v=Number(p.palFactor);if(!(p.palFactor!=null&&p.palFactor!==""&&isFinite(v)&&v>0))return!1;if(p.palWybrany===!0)return!0;if(p.palWybrany===!1)return!1;return!PAL_DOMYSLNE_HISTORYCZNE.some(d=>Math.abs(d-v)<1e-4)}function vildaPalPoWczytaniu(el,p){/* znacznik po ustawieniu selecta: wybor lekarza zostaje; wartosc domyslna jest zapamietana jako ostatnia domyslna, wiec przeliczenie podmieni ja na aktualna regule, a nie uzna za wybor */const wyb=vildaPalZapisuWybrany(p);
if(wyb&&el?.value===""&&typeof r.energyPopulatePlanPalSelect==="function"){
  const age=r.document.getElementById("age")?.value;
  const months=r.document.getElementById("ageMonths")?.value;
  if(age!=null&&age!==""&&Number.isFinite(Number(age)))r.energyPopulatePlanPalSelect(el,{
    ageYears:Number(age),ageMonthsOpt:Number(months||0),value:Number(p.palFactor)
  });
}
r.__vildaPlanPalTouched=wyb;r.__vildaPlanPalDefault=wyb?null:el&&el.value?String(el.value):null;/* P-SPOZYCIE-REE: PAL karty spozycia po wczytaniu znow idzie za PAL planu */r.__vildaIntakePalTouched=!1;r.__vildaIntakePalDefault=null;return wyb}r.vildaPalZapisuWybrany=vildaPalZapisuWybrany;/* P-CEL-WLASNY-ZAPIS (decyzja wlasciciela 2026-09-30): masa docelowa „celu wlasnego” (#customGoalKg, P-DIETA-CEL-WLASNY rata C i C-prim) jest wyborem lekarza jak PAL, wiec idzie w plan rekordu (plan.customGoalKg; null = bez celu). Wraca przy „Odtworz zapis”, a po F5 z autozapisu formularza jak dotad; zwykle wczytanie („Nowy pomiar”, skok do punktu GH, autouzupelnianie) zaczyna wizyte bez celu. Tu tylko liczba - pasmo BMI, minimum, tempo i blokade ryzyka liczy po wczytaniu silnik planu (energyCustomGoalAssess). */function vildaCelWlasnyZapisu(v){if(v==null)return null;const t=String(v).trim().replace(",",".");if(t==="")return null;const n=Number(t);return isFinite(n)&&n>0?n:null}function vildaCelWlasnyPoWczytaniu(p){let n=null;try{const d=r.document,el=d?d.getElementById("customGoalKg"):null;if(!el)return null;n=p&&typeof p=="object"?vildaCelWlasnyZapisu(p.customGoalKg):null;el.value=n==null?"":String(n);r.__vildaDietGoalChoice=n==null?null:"custom"}catch(e){}return n}/* P-DIET-PENDING-RESTORE: source tools/patch-diet-pending-session-restore.mjs */
let vildaPendingDietRestore = null;
function vildaClearPendingDietRestore() {
  if (vildaPendingDietRestore && vildaPendingDietRestore.observer) vildaPendingDietRestore.observer.disconnect();
  vildaPendingDietRestore = null;
}
function vildaResetIncomingDietRestore(plan) {
  const pending = vildaPendingDietRestore;
  // Only retire the manual marker carried by our unresolved restore. A partial
  // session without a plan must leave an already initialized selector alone.
  if (!plan && pending && r.document.getElementById("dietLevel") === pending.field && pending.field.options.length === 0) {
    r.__vildaDietLevelTouched = false;
    r.__vildaDietLevelDefault = null;
  }
  vildaClearPendingDietRestore();
}
function vildaDietSelectorInitialized(field, records) {
  return field.options.length > 0 || records.some(record => Array.from(record.addedNodes || []).some(node =>
    node && (node.nodeName === "OPTION" || node.nodeName === "OPTGROUP" || typeof node.querySelector === "function" && node.querySelector("option"))));
}
function vildaRememberPendingDietRestore(plan) {
  vildaClearPendingDietRestore();
  const field = r.document && r.document.getElementById("dietLevel");
  if (!field || !field.options || field.options.length !== 0 || !plan || typeof plan.dietLevel !== "string" || !plan.dietLevel) return;
  const pending = { field, dietLevel: plan.dietLevel, dietaWybrana: plan.dietaWybrana === true, observer: null };
  vildaPendingDietRestore = pending;
  // Once the selector is initialized, its own value is authoritative, even if
  // the plan later removes all options. Never resurrect an earlier snapshot.
  if (typeof r.MutationObserver === "function") {
    pending.observer = new r.MutationObserver(function (records) {
      if (vildaPendingDietRestore !== pending) return;
      if (vildaDietSelectorInitialized(field, records)) vildaClearPendingDietRestore();
    });
    pending.observer.observe(field, { childList: true, subtree: true });
  }
}
function vildaTakePendingManualDiet(field) {
  const pending = vildaPendingDietRestore;
  if (!pending || pending.field !== field || r.document.getElementById("dietLevel") !== field) return null;
  const mounted = vildaDietSelectorInitialized(field, pending.observer ? pending.observer.takeRecords() : []);
  vildaClearPendingDietRestore();
  return !mounted && pending.dietaWybrana && r.__vildaDietLevelTouched === true ? pending.dietLevel : null;
}
function vildaDietPlanForCapture(readOnly) {
  const field = r.document && r.document.getElementById("dietLevel");
  // A synchronous save can precede the observer microtask after options have
  // already appeared and disappeared. Only the writable collector drains it.
  const waiting = vildaPendingDietRestore;
  if (!readOnly && waiting && waiting.observer && vildaDietSelectorInitialized(waiting.field, waiting.observer.takeRecords())) {
    vildaClearPendingDietRestore();
  }
  const pending = vildaPendingDietRestore;
  if (pending && field === pending.field && field.options && field.options.length === 0) {
    return { dietLevel: pending.dietLevel, dietaWybrana: pending.dietaWybrana };
  }
  // The read-only save-status collector never consumes restoration state.
  // A normal capture or the initialization observer ends the pending phase.
  if (pending && !readOnly) vildaClearPendingDietRestore();
  return { dietLevel: field && field.value || null, dietaWybrana: r.__vildaDietLevelTouched === true };
}
/* P-DIET-PENDING-RESTORE: end */
function vildaDietaPoWczytaniu(p){vildaRememberPendingDietRestore(p);/* P-DIETA-WYCZYSC (2026-10-14): znacznik „dieta wybrana przez lekarza” tylko na stronie z #dietLevel, jak vildaPalPoWczytaniu tylko przy #palFactor. DocPro i klirens nie maja selecta diety, a „Wyczysc” klirensu (#clearBtn, takze echo z powloki) nie wola clearAllData: znacznik z rekordu wczytanego w tej ramce przezywal zmiane pacjenta i przez scalanie sesji karty (false liczone jako puste) wracal do Start po odswiezeniu powloki jako wybor lekarza dla nastepnego pacjenta. Wybor tego samego pacjenta niesie sesja Start. Rejestr: docs/clinical/ALGORITHMS.md, P-DIETA-WYCZYSC. */const wyb=!!(p&&p.dietaWybrana===!0&&p.dietLevel&&r.document&&r.document.getElementById("dietLevel"));r.__vildaDietLevelTouched=wyb;r.__vildaDietLevelDefault=null;return wyb}
// P-STRATEGIA-ZAPIS: only what the doctor chose is saved with the visit. A default strategy follows
// from the patient's data and leaves no key, so older visits and untouched forms compare as before.
function strategyForSave(){
  const reduce=f("reduceToggle"),stabilize=f("stabilizationToggle"),plan={};
  // Stabilization held back by the data stays the doctor's choice (app.js, updateStabilizationEligibility).
  if(reduce&&stabilize&&r.__vildaDietStrategyTouched===true&&reduce.checked!==stabilize.checked)
    plan.strategia=reduce.checked&&r.__vildaStabilizationHeld!==true?"reduction":"stabilization";
  if(f("growthEndedFlag")?.checked===true)plan.wzrostZakonczony=true;
  return plan;
}
function forgetStrategy(payload){
  if(payload?.plan){delete payload.plan.strategia;delete payload.plan.wzrostZakonczony}
}
// An ordinary load starts from the defaults (null). A restored visit and a session bring the choice back.
function restoreStrategy(plan){
  const reduce=f("reduceToggle"),stabilize=f("stabilizationToggle"),growth=f("growthEndedFlag");
  if(growth){
    growth.checked=plan?.wzrostZakonczony===true;
    // Not bubbling: only the control's own listener refreshes the strategy group.
    growth.dispatchEvent(new r.Event("change"));
  }
  if(!reduce||!stabilize)return;
  const chosen=["reduction","stabilization"].includes(plan?.strategia)?plan.strategia:null;
  r.__vildaDietStrategyTouched=chosen!==null;
  r.__vildaStabilizationHeld=false;
  if(chosen===null)return;
  reduce.checked=chosen==="reduction";
  stabilize.checked=chosen==="stabilization";
}
// P-SPOZYCIE-F5-DIETA: a diet chosen by the doctor returns after a reload before the plan has its list.
function keepChosenDiet(dietLevel){
  vildaRememberPendingDietRestore({dietLevel,dietaWybrana:true});
  r.__vildaDietLevelTouched=true;r.__vildaDietLevelDefault=null;
}
const he="1.27.0",He=Object.freeze(["q","num","val","syncNames","collectUserData","saveUserData","initJsonDataImportExport","anyDataEntered","updateSaveBtnVisibility","clearMainSessionStorage","saveMainSessionNow","scheduleMainSessionSave","restoreMainSessionIfAny","hasMeaningfulMainSessionData","clearAllData","showRestoreButton","restoreLoadedState","initRestoreStateButton","handleFile","normalizeSharedPersistRoot","syncSharedUserDataFromLoadedData","applyLoadedData"]),nt=Object.freeze(["window.vildaExport.collectUserData","window.vildaExport.saveUserData","window.vildaExport.applyLoadedData","window.vildaExport.clearAllData","window.vildaSession.saveNow","window.vildaSession.schedule","window.vildaSession.clear","window.vildaSession.restore","window.handleFile","window.applyLoadedData","window.restoreLoadedState","window.clearAllData"]),st=Object.freeze(["export JSON: collectUserData() + saveUserData()","import JSON: handleFile() -> parse JSON -> applyLoadedData()","sharedUserData: normalizeSharedPersistRoot() + syncSharedUserDataFromLoadedData()","restore: showRestoreButton() + restoreLoadedState()","session: saveMainSessionNow() + restoreMainSessionIfAny()","clear: clearAllData() + clearMainSessionStorage()"]),Ht=Object.freeze({step:"8M",status:"done",module:"vilda_data_import_export.js",appJsRole:"wrapper-only",version:he,requiredApi:He,expectedGlobalWrappers:nt,smokeScenarios:st,notes:["Pe\u0142ne \u015Bcie\u017Cki importu/eksportu JSON s\u0105 w VildaDataImportExport.","app.js zachowuje cienkie wrappery kompatybilno\u015Bciowe oraz callbacki lokalnego stanu.","Pe\u0142ne testy end-to-end w przegl\u0105darce pozostaj\u0105 zalecane po wdro\u017Ceniu."]});let lt=null;function Vt(e){try{return JSON.parse(JSON.stringify(e))}catch{return e}}function ct(){return Vt(Ht)}function Ve(){const e=lt||r.VildaDataImportExport||{},t=He.filter(function(i){return typeof e[i]!="function"}),a=nt.map(function(i){const s=String(i).replace(/^window\./,"").split(".");let d=r;for(let p=0;p<s.length;p+=1){if(!d||!(s[p]in d))return{path:i,available:!1};d=d[s[p]]}return{path:i,available:typeof d=="function"||d&&typeof d=="object"}}),o=a.filter(function(i){return!i.available}).map(function(i){return i.path});return{step:"8M",version:he,ok:t.length===0,requiredApiCount:He.length,missingApi:t,wrapperStatus:a,missingWrappers:o,scenarios:st.slice()}}function dt(){const e=Ve();try{r.console&&typeof r.console.table=="function"&&r.console.table(e.wrapperStatus),r.console&&typeof r.console.log=="function"&&r.console.log("VildaDataImportExport 8M audit",e)}catch{}return e}function l(e,t,a){try{if(r&&typeof r.vildaLogSwallowedCatch=="function"){r.vildaLogSwallowedCatch(e,t,a||{});return}r&&r.VildaLogger&&typeof r.VildaLogger.warn=="function"&&r.VildaLogger.warn(e,t&&t.message?t.message:String(t||""),a||{})}catch(o){}}function f(e){try{return r.document?r.document.getElementById(e):null}catch(t){return l("vilda_data_import_export:q",t,{id:e}),null}}function N(e){const t=e==null?"":String(e).trim();if(t==="")return null;const a=Number(t.replace(",","."));return Number.isFinite(a)?a:null}function _e(e){const t=typeof e=="number"?e:N(e);return Number.isFinite(t)&&t>0}function ut(e){const t=typeof e=="number"?e:N(e);return Number.isFinite(t)&&t>=0}function pt(e){const t=E(e);return t!=null&&String(t).trim()!==""&&N(t)!==null}function E(e){const t=f(e);return t?t.value:""}function Se(e){if(!e||typeof e.getAttribute!="function")return"";const t=e.getAttribute("data-tip");return t&&t.trim()!==""?t:e.getAttribute("title")||""}function le(e){if(!e||typeof e.getAttribute!="function"||typeof e.setAttribute!="function")return;const t=e.getAttribute("title");t&&(e.getAttribute("data-tip")||e.setAttribute("data-tip",t),typeof e.removeAttribute=="function"&&e.removeAttribute("title"))}function ft(e){if(!(!e||typeof e.dispatchEvent!="function"))try{let t=null;typeof r.Event=="function"?t=new r.Event("input",{bubbles:!0}):r.document&&typeof r.document.createEvent=="function"&&(t=r.document.createEvent("Event"),t.initEvent("input",!0,!0)),t&&e.dispatchEvent(t)}catch(t){l("vilda_data_import_export:dispatchInputEvent",t,{elementId:e&&e.id})}}let Ue=!1;function we(e,t){const a=t&&typeof t=="object"?t:{},o=r,n=r.document||null,i=r.Event||function(S){this.type=S},s=f("name"),d=f("advName");if(!s||!d)return;if(!Ue){Ue=!0;try{e==="name"&&d.value!==s.value?(d.value=s.value,ft(d)):e==="adv"&&s.value!==d.value&&(s.value=d.value,ft(s))}finally{Ue=!1}}const p=typeof a.updateSaveBtnVisibility=="function"?a.updateSaveBtnVisibility:typeof r.updateSaveBtnVisibility=="function"?r.updateSaveBtnVisibility:null;if(p)try{p()}catch(h){l("vilda_data_import_export:syncNames:updateSaveBtnVisibility",h,{source:e})}}function J(e){if(e==null||typeof e=="string"&&e.trim()==="")return null;const t=Number(e);return Number.isFinite(t)?t:null}function ze(e,t){const a=J(e);if(a!==null)return Math.round(a);const o=J(t);return o!==null?Math.round(o*12):null}
// A measurement corrected in the patient record already has its own identity.
// Retain the source of a PRO observation across DOM rebuilds, too.
function manualMeasurementMetadata(source) {
  const metadata = {};
  const fields = [["uid", "data-measurement-uid"], ["dateISO", "data-measurement-date"]];
  if (r.VildaGrowthMode?.pro()) fields.push(["visitId", "data-visit-id"], ["snapshotId", "data-snapshot-id"]);
  for (const [key, attribute] of fields) {
    const value = source?.getAttribute ? source.getAttribute(attribute) : source?.[key];
    if (typeof value === "string" && value.trim()) metadata[key] = value;
  }
  return metadata;
}
// Model rows from an older archive can omit these generated properties. The
// calculator still reads their values; JSON retains only the original fields
// and newly entered observations. The DOM draft carries the original layout.
const measurementDefaults = { height: null, weight: null, arrowComment: "", arrowEnabled: false, boneAgeYears: null, ghId: null, ghSync: false };
const derivedMeasurementFields = ["domIndex", "ageMonths", "ageYears"];
function archiveMeasurementFields(source) {
  if (source?.getAttribute) return source.getAttribute("data-measurement-fields");
  if (source?.archiveFields === null || typeof source?.archiveFields === "string") return source.archiveFields;
  return [...Object.keys(measurementDefaults), ...derivedMeasurementFields]
    .filter(key => Object.prototype.propertyIsEnumerable.call(source, key))
    .join(",");
}
function preserveMeasurementFields(measurement, source) {
  if (!measurement.uid && !measurement.dateISO) return measurement;
  const fields = archiveMeasurementFields(source);
  if (fields === null) return measurement;
  const present = new Set(fields.split(","));
  for (const key of Object.keys(measurement)) {
    const generated = derivedMeasurementFields.includes(key) || Object.hasOwn(measurementDefaults, key) && measurement[key] === measurementDefaults[key];
    if (generated && !present.has(key)) Object.defineProperty(measurement, key, { enumerable: false });
  }
  return measurement;
}
function manualMeasurementDraftMetadata(source) {
  const metadata = manualMeasurementMetadata(source);
  if (metadata.uid || metadata.dateISO) metadata.archiveFields = archiveMeasurementFields(source);
  return metadata;
}
function mountManualMeasurementMetadata(row, source) {
  const metadata = manualMeasurementMetadata(source);
  const fields = archiveMeasurementFields(source);
  if ((metadata.uid || metadata.dateISO) && fields !== null) row.setAttribute("data-measurement-fields", fields);
  if (metadata.uid) row.setAttribute("data-measurement-uid", metadata.uid);
  if (metadata.dateISO) row.setAttribute("data-measurement-date", metadata.dateISO);
  if (metadata.visitId) row.setAttribute("data-visit-id", metadata.visitId);
  if (metadata.snapshotId) row.setAttribute("data-snapshot-id", metadata.snapshotId);
}
function be(e){if(!Array.isArray(e))return[];const t=[],a=new Set;return e.forEach(o=>{if(!o||typeof o!="object")return;const n=ze(o.ageMonths,o.ageYears);if(n===null)return;const i=J(o.height),s=J(o.weight),d=J(o.boneAgeYears),p=!!o.arrowEnabled,h=typeof o.arrowComment=="string"?o.arrowComment.trim():"",S=!!o.ghSync,g=o.ghId!=null&&String(o.ghId).trim()!==""?String(o.ghId).trim():"";if(S||!(i!==null||s!==null||d!==null||p||!!h||S||!!g))return;const identity=manualMeasurementMetadata(o),B=JSON.stringify([n,i!==null?i.toFixed(3):"",s!==null?s.toFixed(3):"",d!==null?d.toFixed(3):"",p?"1":"0",h,S?"1":"0",g,identity.uid||"",identity.dateISO||""]);if(!r.VildaGrowthMode?.pro()&&a.has(B))return;a.add(B);const F=Object.assign({},o,{ageMonths:n,ageYears:n/12,height:i,weight:s,boneAgeYears:d,arrowEnabled:p,arrowComment:h,ghSync:S,ghId:g||null});t.push(preserveMeasurementFields(F,o))}),t.sort((o,n)=>o.ageMonths-n.ageMonths),t}function ht(e){return Array.isArray(e)?e.filter(t=>{if(!t||typeof t!="object"||t.ghSync)return!1;const o=[t.ageY,t.ageM,t.ht,t.wt,t.boneAge].some(i=>String(i??"").trim()!==""),n=!!t.arrowEnabled||!!(typeof t.arrowComment=="string"&&t.arrowComment.trim())||!!t.ghSync||t.ghId!=null&&String(t.ghId).trim()!=="";return o||n}).map(t=>({ageY:t.ageY??"",ageM:t.ageM??"",ht:t.ht??"",wt:t.wt??"",boneAge:t.boneAge??"",arrowEnabled:!!t.arrowEnabled,arrowComment:typeof t.arrowComment=="string"?t.arrowComment:"",ghSync:!!t.ghSync,ghId:t.ghId!=null?String(t.ghId):"",...manualMeasurementDraftMetadata(t)})):[]}function Ae(e){if(!e||typeof e!="object")return null;const t=J(e.ageMonths),a=J(e.height),o=J(e.weight);return t===null||a===null||o===null?null:{ageMonths:Math.round(t),height:a,weight:o}}function yt(e,t,a,o){const n=Ae(o);if(!n||e===null||Math.round(e)!==n.ageMonths)return!1;let i=0;return t!==null&&typeof n.height=="number"&&(i+=1,Math.abs(t-n.height)>.05)||a!==null&&typeof n.weight=="number"&&(i+=1,Math.abs(a-n.weight)>.05)?!1:i>0}
function intakeMeasurementMetadata(source) {
  if(!r.VildaGrowthMode?.pro())return null;
  const fields=manualMeasurementMetadata(source);
  if(typeof source?.ghId==="string"&&source.ghId.trim())fields.ghId=source.ghId;
  if(source?.ghSync===true)fields.ghSync=true;
  return Object.keys(fields).length?fields:null;
}
function ce(e,t){const a=t&&typeof t=="object"?t:{},o=Ae(a.currentBasics),n=!!a.omitCurrentDuplicate;if(!Array.isArray(e))return[];const i=[],s=new Set;return e.forEach(d=>{if(!d||typeof d!="object")return;const p=ze(d.ageMonths,d.ageYears);if(p===null)return;const h=J(d.height),S=J(d.weight),link=intakeMeasurementMetadata(d);if(h===null&&S===null||!link&&n&&yt(p,h,S,o))return;const g=[p,h!==null?h.toFixed(3):"",S!==null?S.toFixed(3):""].join("|");!link&&s.has(g)||(link||s.add(g),i.push({ageMonths:p,ageYears:p/12,height:h,weight:S,...link}))}),i.sort((d,p)=>d.ageMonths-p.ageMonths),i}function Ut(e){return Array.isArray(e)?e.filter(t=>!t||typeof t!="object"?!1:[t.ageY,t.ageM,t.ht,t.wt].some(o=>String(o??"").trim()!=="")).map(t=>({ageY:t.ageY??"",ageM:t.ageM??"",ht:t.ht??"",wt:t.wt??"",...intakeMeasurementMetadata(t),locked:!!t.locked,disabled:{ageY:!!(t.disabled&&t.disabled.ageY),ageM:!!(t.disabled&&t.disabled.ageM),ht:!!(t.disabled&&t.disabled.ht),wt:!!(t.disabled&&t.disabled.wt)}})):[]}function de(e){if(e==null)return null;try{return JSON.parse(JSON.stringify(e))}catch(t){return l("vilda_data_import_export:cloneForExport",t),null}}function Bf1(e){return!e||typeof e!="object"?!1:!!(String(e.weeks||"").trim()||String(e.weight||"").trim()||String(e.length||"").trim()||String(e.head||"").trim()||e.hasComputed===!0)}function Bf0(readOnly){let e=null;try{e=r.vildaBirthData&&typeof r.vildaBirthData=="object"?de(r.vildaBirthData):null}catch(a){typeof l=="function"&&l("vilda_data_import_export:collectUserData:birth-carry",a)}let t=null;try{r.vildaSgaBirthPersistApi&&typeof r.vildaSgaBirthPersistApi.captureState=="function"&&(t=(function(){const api=r.vildaSgaBirthPersistApi,method=readOnly?"captureStateReadOnly":"captureState";if(typeof api[method]!=="function")throw currentCaptureUnavailable("birth");return api[method]()})())}catch(a){if(readOnly)throw a;typeof l=="function"&&l("vilda_data_import_export:collectUserData:birth-capture",a)}return Bf1(t)?de(t):e}function Bf2(payload,options){
  let birth=null;
  try{birth=payload&&typeof payload.birth==="object"&&payload.birth?de(payload.birth):null}
  catch(error){l("vilda_data_import_export:applyLoadedData:birth-clone",error)}
  try{r.vildaBirthData=birth}catch(error){l("vilda_data_import_export:applyLoadedData:birth-carry",error)}
  try{
    const api=r.vildaSgaBirthPersistApi;
    const method=api&&options&&options.sessionRestore===true&&typeof api.restoreSessionState==="function"
      ?api.restoreSessionState:api&&api.restoreState;
    if(birth&&typeof method==="function")method.call(api,de(birth));
  }catch(error){l("vilda_data_import_export:applyLoadedData:birth-restore",error)}
}/* GROWTH-KOWD-REC: pola karty zaawansowanej, ktorych po wyczyszczeniu NIC nie odtwarza. userData.js synchronizuje wylacznie name/age/ageMonths/weight/height/sex/tannerStage/advMotherHeight/advFatherHeight, wiec te cztery gina bezpowrotnie — a to komplet wejscia oceny KOWD. */var Bk_POLA={advBoneAge:"boneAgeYears",advTesticularVolume:"testicularVolume",advFamilyDelayedPuberty:"familyDelayedPuberty",advGrowthExclusion:"growthExclusion"};/* P-KLIRENS-F5 (2026-12-01, zlecenie wlasciciela): wczytanie zaczyna nowy pomiar - masa i wzrost w formularzu sa puste. Korzen stanu wspolnego dostaje to samo od razu, jak przy „Nowy pomiar” (publishNewVisitFields, P-WIEK-NOWY-POMIAR). Dotad mial do ok. 3 s (lustro pol) ostatni pomiar z rekordu (ta), a strona Klirensu wpisuje masy i wzrost z korzenia przy starcie (userData.js, autozapis Klirensu, custom-fixes.js) - F5 w tym oknie dawalo ostatni pomiar jako biezacy. Tylko masa i wzrost: wiek dalej z rekordu i z daty urodzenia (P-WIEK-NOWY-POMIAR). Rejestr: docs/clinical/ALGORITHMS.md, P-KLIRENS-F5. */function Bkf5_pusty(e,t){if(t!=="weight"&&t!=="height")return!1;try{const a=typeof e=="function"?e():e;if(!a||typeof a.updateShared!="function")return!1;a.updateShared(function(o,n){o[t]="";const i=n&&typeof n=="object"&&!Array.isArray(n)&&n.byId&&typeof n.byId=="object"&&!Array.isArray(n.byId)?n.byId:null;i&&Object.prototype.hasOwnProperty.call(i,t)&&(i[t]="")},{force:!0});return!0}catch(a){typeof l=="function"&&l("vilda_data_import_export:applyLoadedData:new-visit-shared",a);return!1}}function Bk0(e,t){var a=Bk_POLA[e];if(!a)return!0;var n=t&&typeof t.advanced=="object"&&t.advanced?t.advanced:null,i=n?n[a]:null;return i==null||i===""}function Bk1(e){var t=null;try{var a=e&&typeof e.advanced=="object"&&e.advanced?e.advanced:null;if(a){var n={},i=!1,s;for(s in Bk_POLA)if(Object.prototype.hasOwnProperty.call(Bk_POLA,s)){var d=a[Bk_POLA[s]];d!=null&&d!==""&&(n[Bk_POLA[s]]=d,i=!0)}i&&(t=n)}}catch(u){typeof l=="function"&&l("vilda_data_import_export:applyLoadedData:kowd-carry",u)}try{r.vildaKowdData=t}catch(u){typeof l=="function"&&l("vilda_data_import_export:applyLoadedData:kowd-store",u)}}
/* GROWTH-PUB-REC. Pierwszenstwo ma panel „Dojrzewanie plciowe" formularza glownego;
   pamiec rekordu wchodzi tam, gdzie panelu nie ma (DocPro, import pliku). Puste pole
   panelu KASUJE wartosc — lekarz, ktory ja usunal, ma ja miec usunieta.
   Sekcja `puberty` (wiek startu pokwitania, wiek menarche) zyje
   w rekordzie, ale formularz kalkulatora nie ma na nia zadnego pola — gdyby jej tu
   nie przeniesc, pierwszy „Zapisz" z kalkulatora zbudowalby snapshot bez niej i dane
   zniknelyby z najnowszej wersji rekordu. Pamiec jest kasowana razem z reszta stanu
   pacjenta, zeby nie przeniesc jej na nastepnego. */
function Bq_pola(){return["onsetAgeYears","menarcheAgeYears","heightAtMenarcheCm","boneAgeAtMenarcheYears","gnrhaStartAgeYears","gnrhaStopAgeYears"]}function Bq_kowd(e){return e==="tak"||e==="nie"?e:null}function Bq_gnrha(e){return e==="brak"||e==="w-trakcie"||e==="zakonczone"?e:null}var Bq_DOM={onsetAgeYears:"pubertyOnsetAge",menarcheAgeYears:"pubertyMenarcheAge",heightAtMenarcheCm:"pubertyMenarcheHeight",boneAgeAtMenarcheYears:"pubertyMenarcheBoneAge",gnrhaStartAgeYears:"pubertyGnrhaStartAge",gnrhaStopAgeYears:"pubertyGnrhaStopAge"};function Bq_zDom(e){var t=f(e);if(!t)return void 0;var a=(t.value==null?"":String(t.value)).trim().replace(",",".");if(a==="")return null;var n=parseFloat(a);return isFinite(n)?n:null}function Bq0(e){var t=null;try{var a=e&&typeof e.puberty=="object"&&e.puberty?e.puberty:null;if(a){var n={},i=!1;Bq_pola().forEach(function(d){var u=a[d];typeof u=="number"&&isFinite(u)&&(n[d]=u,i=!0)});var s2=Bq_kowd(a.cdgpDeclared);s2&&(n.cdgpDeclared=s2,i=!0);var s3=Bq_gnrha(a.gnrhaStatus);s3&&(n.gnrhaStatus=s3,i=!0),i&&(t=n)}}catch(d){typeof l=="function"&&l("vilda_data_import_export:applyLoadedData:puberty-carry",d)}try{r.vildaPubertyData=t}catch(d){typeof l=="function"&&l("vilda_data_import_export:applyLoadedData:puberty-store",d)}}function Bq1(){var e=null;try{e=r.vildaPubertyData&&typeof r.vildaPubertyData=="object"?r.vildaPubertyData:null}catch(o){typeof l=="function"&&l("vilda_data_import_export:collectUserData:puberty-carry",o)}var t={};Bq_pola().forEach(function(o){var d=e?e[o]:null;typeof d=="number"&&isFinite(d)&&(t[o]=d)});var a=Bq_kowd(e?e.cdgpDeclared:null);a&&(t.cdgpDeclared=a);var a2=Bq_gnrha(e?e.gnrhaStatus:null);a2&&(t.gnrhaStatus=a2);try{Bq_pola().forEach(function(o){var d=Bq_zDom(Bq_DOM[o]);d!==void 0&&(d==null?delete t[o]:t[o]=d)});var i=f("pubertyCdgp");if(i){var n=Bq_kowd((i.value==null?"":String(i.value)).trim());n?t.cdgpDeclared=n:delete t.cdgpDeclared}var i2=f("pubertyGnrhaStatus");if(i2){var n2=Bq_gnrha((i2.value==null?"":String(i2.value)).trim());n2?t.gnrhaStatus=n2:delete t.gnrhaStatus}}catch(o){typeof l=="function"&&l("vilda_data_import_export:collectUserData:puberty-dom",o)}/* GROWTH-PRED-PUB4: wiek leczenia GnRHa tylko przy statusie w trakcie / zakończone, wiek zakończenia tylko przy zakończonym — ukryte pola panelu nie wchodzą do rekordu */if(t.gnrhaStatus!=="w-trakcie"&&t.gnrhaStatus!=="zakonczone"){delete t.gnrhaStartAgeYears;delete t.gnrhaStopAgeYears}else if(t.gnrhaStatus==="w-trakcie")delete t.gnrhaStopAgeYears;return Object.keys(t).length?t:null}function Bk2(e){var t=null;try{t=f(e)}catch(i){typeof l=="function"&&l("vilda_data_import_export:collectUserData:kowd-field",i)}if(t){var a=t.value==null?"":String(t.value);return a!==""?a:null}var n=null;try{n=r.vildaKowdData&&typeof r.vildaKowdData=="object"?r.vildaKowdData:null}catch(i){typeof l=="function"&&l("vilda_data_import_export:collectUserData:kowd-carry",i)}if(!n)return null;var s=n[Bk_POLA[e]];return s==null||s===""?null:String(s)}function Oe(){const e=r.VildaFoodData||r.vildaFoodData||{},t=e.snacks&&typeof e.snacks=="object"?e.snacks:{},a=e.meals&&typeof e.meals=="object"?e.meals:{},o=e.foods&&typeof e.foods=="object"?e.foods:Object.assign({},t,a);return{snacks:t,meals:a,foods:o}}function ue(){try{return r.VildaPersistence||r.vildaPersistence||null}catch(e){return l("vilda_data_import_export:getPersistenceAdapter",e),null}}function A(e,t,a){const o=e&&typeof e=="object"?e:{};if(typeof o[t]=="function")return o[t];const n=a||t;return r&&typeof r[n]=="function"?r[n]:null}function k(e,t,a){if(!e)return null;const o=a&&typeof a=="object"?a:{},n=t==null||Number.isNaN(t)?"":String(t);try{e.value=n}catch(i){l("vilda_data_import_export:setFieldValueSilently:value",i,{elementId:e&&e.id})}if(Object.prototype.hasOwnProperty.call(o,"disabled"))try{e.disabled=!!o.disabled}catch(i){l("vilda_data_import_export:setFieldValueSilently:disabled",i,{elementId:e&&e.id})}return e}function ee(e,t){if(!e)return null;try{e.checked=!!t}catch(a){l("vilda_data_import_export:setCheckboxValueSilently",a,{elementId:e&&e.id})}return e}function ye(e,t,a,o){const n=A(e,t,o||t);if(typeof n=="function")try{return n.apply(r,Array.isArray(a)?a:[])}catch(i){l("vilda_data_import_export:"+t,i);return}}function De(e,t){const a=t&&typeof t=="object"?t:{},o=!!e,n=A(a,"setProfessionalMode",null);if(n)try{n(o)}catch(s){l("vilda_data_import_export:applyResultsModeRestoreState:setProfessionalMode",s,{professionalMode:o})}try{r.professionalMode=o}catch(s){l("vilda_data_import_export:applyResultsModeRestoreState:globalProfessionalMode",s,{professionalMode:o})}const i=A(a,"writeResultsModeStorage","writeResultsModeStorage");if(i)try{i(o?"professional":"standard")}catch(s){l("vilda_data_import_export:applyResultsModeRestoreState:writeStorage",s,{professionalMode:o})}try{r.document&&r.document.body&&r.document.body.classList&&r.document.body.classList.remove("professional-bg")}catch(s){l("vilda_data_import_export:applyResultsModeRestoreState:bodyClass",s)}try{["currentSummaryCard"].forEach(d=>{const p=f(d);if(!p)return;o?p.classList.add("pro-summary-card"):p.classList.remove("pro-summary-card");const h=typeof p.querySelector=="function"?p.querySelector(".pro-summary-label"):null;h&&(h.style.display=o?"block":"none")})}catch(s){l("vilda_data_import_export:applyResultsModeRestoreState:summaryCards",s,{professionalMode:o})}return ye(a,"updateAdvancedGrowthAccess",[]),ye(a,"updatePalczewskaAccess",[]),ye(a,"updateCompareInstructionVisibility",[]),ye(a,"applyThemeCustom",[],"applyThemeCustom"),ye(a,"dispatchResultsModeSyncEvent",[o],"dispatchResultsModeSyncEvent"),{professionalMode:o}}function Ie(e,t){const a=t&&typeof t=="object"?t:{},o=typeof e=="string"?e:"";let n=null;try{(r.document&&typeof r.document.querySelectorAll=="function"?r.document.querySelectorAll('input[name="dataSource"]'):[]).forEach(s=>{const d=!!o&&s.value===o;s.checked=d,d&&(n=s)})}catch(i){l("vilda_data_import_export:applyDataSourceRestoreState:radios",i,{value:o})}try{const i=f("dataToggleContainer");i&&n&&(i.dataset.manual="1",i.dataset.preferredSource=n.value)}catch(i){l("vilda_data_import_export:applyDataSourceRestoreState:toggleContainer",i,{value:o})}try{if(n&&typeof n.value=="string"&&n.value){const i=A(a,"setBmiSource",null);i?i(n.value):r.bmiSource=n.value}}catch(i){l("vilda_data_import_export:applyDataSourceRestoreState:setBmiSource",i,{value:o})}return n}// P-CICHY-ZAPIS (zgloszenie wlasciciela 2026-09-14): komunikaty tego modulu nigdy nie
// docieraly do lekarza.
//
// ZNALEZISKO. Wszystkie 11 komunikatow tego modulu — od „Uzupelnij: wiek, wage i wzrost"
// po „Nie udalo sie zapisac pacjenta" — wisialo na `f("saveDataBtn")` albo `f("loadDataBtn")`.
// OBU tych przyciskow dawno nie ma w HTML: opcje zapisu i wczytywania przeniesiono do menu
// (index.html mowi to wprost w komentarzu). `showTooltip(el, tekst)` zaczyna sie od
// `if(!el||!tekst) return;`, wiec przy pustej kotwicy MILCZY — a `O()` i tak melduje sukces
// (`return o(e,t),!0`), wiec awaryjny `alert` nigdy nie mial szansy sie odezwac.
//
// Skutek: lekarz klikal „Zapisz dane", nic sie nie dzialo i NIC mu o tym nie mowilo.
// Zmierzone w przegladarce: saveUserData() zwraca null, `.menu-tooltip` = 0 sztuk, alert brak.
//
// POPRAWKA. Kotwice wybieramy sposrod elementow, ktore NAPRAWDE istnieja i sa widoczne;
// gdy nie ma zadnej — komunikat idzie alertem, bo blad zapisu danych pacjenta nie moze
// zginac po cichu. Dodatkowo przy zablokowanym zapisie nazywamy KONKRETNE braki i ustawiamy
// kursor na pierwszym brakujacym polu, zamiast wyliczac wszystkie trzy za kazdym razem.
function Bwidok(e){try{if(!e)return!1;if(e.offsetParent!==null)return!0;const t=typeof e.getBoundingClientRect=="function"?e.getBoundingClientRect():null;return!!(t&&(t.width>0||t.height>0))}catch(t){return!1}}
function Bkotw(){const e=["saveDataBtnSidebar","clearAllDataBtn"];for(let t=0;t<e.length;t+=1){const a=f(e[t]);if(Bwidok(a))return a}return null}
// Brakujace pola w kolejnosci, w jakiej stoja w formularzu.
function Bbraki(e){const t=[],a=e&&e.user?e.user:null;return a&&ut(a.age)||t.push({id:"age",etykieta:"wiek"}),a&&_e(a.weight)||t.push({id:"weight",etykieta:"mas\u0119 cia\u0142a"}),a&&_e(a.height)||t.push({id:"height",etykieta:"wzrost"}),e&&e.name&&String(e.name).trim().length||t.push({id:f("lastName")?"lastName":"name",etykieta:"imi\u0119 i nazwisko"}),t}
function Bkomunikat(e){if(!e.length)return"";const t=e.map(function(a){return a.etykieta});return"Nie zapisano \u2014 uzupe\u0142nij: "+(t.length===1?t[0]:t.slice(0,-1).join(", ")+" i "+t[t.length-1])+"."}
// Kursor na pierwszym brakujacym polu: komunikat mowi CZEGO brakuje, a to pokazuje GDZIE.
function Bwskaz(e){try{if(!e.length)return;const t=f(e[0].id);if(!t)return;try{typeof t.scrollIntoView=="function"&&t.scrollIntoView({block:"center",behavior:"smooth"})}catch(a){l("vilda_data_import_export:saveUserData:scroll",a)}try{typeof t.focus=="function"&&t.focus({preventScroll:!0})}catch(a){l("vilda_data_import_export:saveUserData:focus",a)}}catch(t){l("vilda_data_import_export:saveUserData:wskaz",t)}}

// P-PASEK-STATUSU (decyzja wlasciciela 2026-09-14): komunikaty ida najpierw do STALEGO
// paska (vilda_status_bar.js), a dopiero gdy go nie ma — do dymka, a na koncu do alertu.
// Dymek gasl po 2,5 s i nie zostawial sladu; „nie zapisano" bywalo przez to nie do
// zauwazenia. Trzy wywolania zostaja przy dymku celowo (`dymek:!0`): to podpowiedzi
// wygaszonego przycisku, zaczepione o ten wlasnie przycisk — nie sa wynikiem zapisu
// i nie maja po co stac na ekranie.
// `alert()` zostaje jako ostatnia deska ratunku — usuniecie go to osobna decyzja,
// bo tylko on zatrzymuje prace.
function O(e,t,a,Bs0){const Bs1=Bs0&&typeof Bs0=="object"?Bs0:{};
// P-ZAPIS-SIATKA: only explicit Save feedback uses the overlay. Import errors and
// disabled-button hints retain their existing destinations and full wording.
if(Bs1.dymek!==!0&&a&&a.__vildaSaveFeedbackScope)try{
  const feedback=r.VildaSaveFeedback;
  const message=Object.assign({tekst:t,scope:a.__vildaSaveFeedbackScope},Bs1);
  if(Bs1.ton==="blad"&&typeof a.__vildaSaveFeedbackRetry==="function")message.retry=a.__vildaSaveFeedbackRetry;
  if(feedback&&typeof feedback.pokaz==="function"&&feedback.pokaz(message)){
    if(BsaveFeedbackCurrent(a,Bs1)&&r.VildaStatusBar&&typeof r.VildaStatusBar.wyczysc==="function")r.VildaStatusBar.wyczysc();
    return!0;
  }
}catch(n){l("vilda_data_import_export:saveFeedback",n)}
if(Bs1.dymek!==!0)try{const Bs2=r&&r.VildaStatusBar;if(Bs2&&typeof Bs2.pokaz=="function"&&Bs2.pokaz({tekst:t,ton:Bs1.ton,pola:Bs1.pola}))return!0}catch(n){l("vilda_data_import_export:statusBar",n,{message:t})}const o=A(a,"showTooltip","showTooltip"),Bk=Bwidok(e)?e:Bkotw();if(o&&Bk)try{return o(Bk,t),!0}catch(n){l("vilda_data_import_export:showTooltip",n,{message:t})}try{if(r&&typeof r.alert=="function")return r.alert(t),!0}catch(n){l("vilda_data_import_export:alertFallback",n,{message:t})}return!1}function zt(e){const t=[];if(!r.document||typeof r.document.querySelectorAll!="function")return t;try{r.document.querySelectorAll(e||".food-row").forEach(a=>{if(!a||typeof a.querySelector!="function"||a.dataset?.foodKind==="custom")return;const o=a.querySelector("select"),n=a.querySelector('input[type="number"]');if(!o||!n)return;const i=o.value,s=parseFloat(n.value)||0;s>0&&t.push({key:i,qty:s})})}catch(a){l("vilda_data_import_export:readFoodRows",a,{selector:e})}return t}function Ot(e){try{const t=r.VildaClcrSessionRuntime;if(t&&typeof t.saveNow=="function")return!!t.saveNow({force:!0,reason:e||"collect-user-data"});if(typeof r.clcrSaveSessionNow=="function")return!!r.clcrSaveSessionNow({force:!0,reason:e||"collect-user-data"});if(typeof r.saveClcrSession=="function")return!!r.saveClcrSession({force:!0,reason:e||"collect-user-data"})}catch(t){l("vilda_data_import_export:flushClcrSessionBeforeCollect",t,{reason:e||"collect-user-data"})}return!1}
function readCustomFoodRows(){
  const rows=[];
  const read=r.VildaMacroPractice?.readCustomFoodRow;
  if(typeof read!=="function")return rows;
  const ids=new Set();
  const nodes=r.document?.querySelectorAll(".food-row[data-food-kind=custom]")||[];
  for(const node of nodes){
    const item=read.call(r.VildaMacroPractice,node);
    if(item&&!ids.has(item.id)){ids.add(item.id);rows.push(item)}
  }
  return rows;
}
function clearCatalogueFoodRowsForRestore(foods){
  const list=f("foodList");
  if(!list||![foods?.snacks,foods?.meals,foods?.custom].some(Array.isArray))return false;
  // The shared form can already have mounted these same rows before the
  // authoritative main-session/snapshot payload is applied.
  let changed=false;
  list.querySelectorAll(".food-row").forEach(row=>{
    if(row.dataset?.foodKind==="custom")return;
    row.remove();changed=true;
  });
  return changed||!!(foods.snacks?.length||foods.meals?.length);
}
function restoreCatalogueFoodRows(foods, catalogue, resolveKey, addRow) {
  const list=f("foodList");
  if(!list||!foods)return false;
  const create=r.VildaMacroPractice?.createFoodRow;
  const target=typeof create==="function"&&list.ownerDocument?.createDocumentFragment?list.ownerDocument.createDocumentFragment():list;
  let changed=false;
  for(const items of [foods.snacks, foods.meals]){
    if(!Array.isArray(items))continue;
    for(const item of items){
      if(!item||typeof item!=="object")continue;
      const key=resolveKey(item.key), selected=catalogue[key]?key:"snickers";
      let row;
      if(typeof create==="function"){
        row=create(selected);
        if(row)target.appendChild(row);
      }else if(typeof addRow==="function"){
        const previous=list.lastElementChild;
        row=addRow(key);
        if(typeof row?.querySelector!=="function")row=list.lastElementChild!==previous?list.lastElementChild:null;
      }
      if(!row)continue;
      const select=row.querySelector("select"), quantity=row.querySelector('input[type="number"]');
      if(select)select.value=selected;
      if(quantity)quantity.value=item.qty;
      changed=true;
    }
  }
  if(changed&&target!==list)list.appendChild(target);
  return changed;
}
function restoreCustomFoodRows(items){
  const list=f("foodList");
  const practice=r.VildaMacroPractice;
  if(!list||typeof practice?.createCustomFoodRow!=="function")return false;
  const previous=list.querySelectorAll(".food-row[data-food-kind=custom]");
  previous.forEach(row=>row.remove());
  const ids=new Set();
  for(const item of Array.isArray(items)?items:[]){
    const valid=r.VildaFoodSummary?.normalizeCustomFood?.(item);
    if(!valid||ids.has(valid.id))continue;
    const row=practice.createCustomFoodRow(valid);
    if(row){list.appendChild(row);ids.add(valid.id)}
  }
  return previous.length>0||ids.size>0;
}
function refreshRestoredFoodSummary(changed){
  if(changed)r.VildaFoodSummary?.refreshCardOnly?.({preserveViewport:true});
}
function hasCustomFoods(items){
  return Array.isArray(items)&&items.some(item=>!!r.VildaFoodSummary?.normalizeCustomFood?.(item));
}
// The caller owns the account/patient/apply-sequence fence for this base. Do not
// recover another session by matching a name that the physician may be editing.
function captureCurrentUserDataReadOnly(options){
  const settings=options&&typeof options==="object"?options:{};
  const base=settings.base==null?null:de(activeGrowthPayload(settings.base));
  if(settings.base!=null&&(!base||typeof base!=="object"||Array.isArray(base)))throw currentCaptureUnavailable("base");
  const current=Ee(settings,CURRENT_USER_READONLY_CAPTURE);
  if(!base||mainSessionOwnerConflict)return current;
  return projectCurrentOwnedFields(current,base);
}
function projectCurrentOwnedFields(current,base){
  base=activeGrowthPayload(base);
  const carry=de(base),owns=(value,key)=>Object.prototype.hasOwnProperty.call(value,key);
  // The live renal form owns explicit blanks, not an old nested main draft.
  if(f("clcrForm"))delete carry.clcr;
  else if(owns(carry,"clcr"))current.clcr=de(carry.clcr);
  const pubertyOwned=Object.keys(Bq_DOM).some(function(key){return !!f(Bq_DOM[key])})||!!f("pubertyCdgp")||!!f("pubertyGnrhaStatus");
  if(pubertyOwned)delete carry.puberty;
  else if(owns(carry,"puberty"))current.puberty=de(carry.puberty);
  const carrier=r.VildaPubertyAssessmentState;
  if(carrier&&typeof carrier.captureForUserReadOnly==="function"){
    const snapshot=carrier.captureForUserReadOnly(current.user);
    if(snapshot.owned===false&&carry.user){
      ["pubertyAssessment","pubertyAssessmentVisit"].forEach(function(key){if(owns(carry.user,key))current.user[key]=de(carry.user[key])});
    }
  }
  mergeMainSessionOwnedFields(current,carry,base);
  r.VildaDsSource?.carryVisitReference?.(current,base);
  return current;
}
// P-SPOZYCIE-F5: a changed weight or height clears window.intakeHistory until the
// delayed calculation ends. Until then the form rows are the history, in the shape
// that calculation will commit. A deleted row is not in the table, so it stays
// deleted. The locked row can still show the previous measurement: take the
// current one from the form. Without any measurement the result is null; undefined
// means that the table cannot be read here.
function uncalculatedIntakeHistory(user){
  try{
    const read=r.VildaEstimatedIntake?.readIntakeRows,build=r.VildaEstimatedIntakeRuntime?.buildEstimatedIntakeWindowHistory;
    if(!f("intakeMeasurements")||typeof read!=="function"||typeof build!=="function")return undefined;
    const rows=read({document:{querySelectorAll:selector=>Array.from(r.document.querySelectorAll(selector))
      .filter(row=>row.dataset.locked!=="true")}});
    const known=user.age!==null||user.ageMonths!==null;
    const current=known&&Ae({ageMonths:(user.age||0)*12+(user.ageMonths||0),height:user.height,weight:user.weight});
    if(current)rows.unshift({...current,ageYears:current.ageMonths/12});
    return rows.length?de(build(rows.sort((a,b)=>a.ageMonths-b.ageMonths))):null;
  }catch(error){l("vilda_data_import_export:collectUserData:intake-rows",error);return undefined}
}
// P-SPOZYCIE-F5-WIERSZ: a removed or corrected row leaves the previous result in
// window.intakeHistory until the delayed calculation ends. Take the rows then, and
// never kcal/d computed from other rows. The same rows keep the whole result.
function intakeResultForCapture(user){
  const history=Array.isArray(r.intakeHistory)?de(r.intakeHistory):null;
  const result={history,estKcalPerDay:typeof r.intakeEstimatedKcalPerDay=="number"?r.intakeEstimatedKcalPerDay:null};
  if(history&&!r.vildaOutdatedIntakeHistories?.has(r.intakeHistory))return result;
  const rows=uncalculatedIntakeHistory(user);
  return rows===undefined||JSON.stringify(rows??[])===JSON.stringify(history??[])?result:{history:rows,estKcalPerDay:null};
}
const CURRENT_USER_READONLY_CAPTURE=Object.freeze({});
const VISIT_ARCHIVE_READONLY_CAPTURE=Object.freeze({});
// Only the native collector participates in the partial-page Save projection.
// Explicit complete collectors retain their public API and payload semantics.
const nativeUserDataCaptures=new WeakMap();
let nativeUserDataCaptureSequence=0;
function currentCaptureUnavailable(section){const error=new Error("CURRENT_DATA_CAPTURE_UNAVAILABLE: "+section);error.code="CURRENT_DATA_CAPTURE_UNAVAILABLE";return error}
/* P-PUSTY-WIEK: brak obu pol wieku pozostaje nieznany. Zero miesiecy uzupelniamy tylko przy jawnie podanych latach; jawne zero i wiek podany samymi miesiacami pozostaja danymi pacjenta. */
function Ee(e,captureMode){const readOnlyCapture=captureMode===CURRENT_USER_READONLY_CAPTURE||captureMode===VISIT_ARCHIVE_READONLY_CAPTURE;const t=e&&typeof e=="object"?e:{};if(!readOnlyCapture)Ot(t.source||"collect-user-data");const a=Oe(),o=t.snacks&&typeof t.snacks=="object"?t.snacks:a.snacks,n=t.meals&&typeof t.meals=="object"?t.meals:a.meals,i=(E("name")||E("advName")||E("fullName")||"").trim(),s=(E("firstName")||"").trim(),d=(E("lastName")||"").trim(),p=N(E("age")),h=N(E("ageMonths")),S={age:p??(h!=null?0:null),ageMonths:h??(p!=null?0:null),sex:r.VildaHomeWorkspace?.hasUnspecifiedSex?.()?"":E("sex")||"M",weight:N(E("weight")),height:N(E("height")),waist:N(E("waistCm")),hip:N(E("hipCm")),tannerStage:E("tannerStage")||null};s&&(S.firstName=s),d&&(S.lastName=d);if(!s&&!d&&!f("firstName")&&!f("lastName")){const Bn0=Bnazwisko0(i);Bn0&&(Bn0.firstName&&(S.firstName=Bn0.firstName),Bn0.lastName&&(S.lastName=Bn0.lastName))}const Bd1=Bd0();Bd1&&(S.dobISO=Bd1);const Bd3=Bd2();Bd3!=null&&(S.ageWeeks=Bd3);// A blank owned years field plus default zero months is unknown age. Preserve
// explicit zero, a known DOB/weeks basis and the ordinary save/export collector.
const readonlyAgeControl=captureMode===CURRENT_USER_READONLY_CAPTURE&&f("age");
if(readonlyAgeControl&&String(readonlyAgeControl.value??"").trim()===""&&p===null&&(h===null||h===0)&&!Bd1&&Bd3==null)S.age=null;
const Bmz1=Bmz0();Bmz1&&(S.measuredAtISO=Bmz1);const g={name:E("advName")||i,boneAgeYears:N(Bk2("advBoneAge")),motherHeight:N(E("advMotherHeight")),fatherHeight:N(E("advFatherHeight")),testicularVolume:Bk2("advTesticularVolume"),familyDelayedPuberty:Bk2("advFamilyDelayedPuberty"),growthExclusion:Bk2("advGrowthExclusion"),data:r.advancedGrowthData?de(r.advancedGrowthData):null};try{g.data&&Array.isArray(g.data.measurements)&&(g.data.measurements=g.data.measurements.filter(function(m){return!(m&&m.ghSync===!0)}))}catch{}
// P-SPOZYCIE-F5-DIETA: the growth results keep the name from their last calculation. A name typed or
// corrected afterwards belongs to the same form, so the copy follows the field it was read from.
if(typeof g.data?.name==="string"&&f("advName"))g.data.name=E("advName");
const M=freeGrowth()?{name:E("basicGrowthName")||i,data:r.basicGrowthData?de(r.basicGrowthData):null}:null;
const B={pal:E("intakePal")||null,...intakeResultForCapture(S)},F=zt(".food-row"),I=F.filter(m=>m&&m.key in o),C=F.filter(m=>m&&m.key in n),custom=readCustomFoodRows(),_={palFactor:N((f("palFactor")||{}).value),/* P-PAL-ZAPIS */palWybrany:r.__vildaPlanPalTouched===!0,...vildaDietPlanForCapture(readOnlyCapture),...strategyForSave()};/* P-CEL-WLASNY-ZAPIS: tylko strona z polem celu (index, docpro) ma zdanie o celu; na pozostalych (klirens) klucza nie ma. */f("customGoalKg")&&(_.customGoalKg=vildaCelWlasnyZapisu(f("customGoalKg").value));let D=null;try{if(readOnlyCapture){if(f("clcrForm")){const runtime=r.VildaClcrSessionRuntime;if(!runtime||typeof runtime.captureCurrentSessionReadOnly!=="function")throw currentCaptureUnavailable("clcr");D=runtime.captureCurrentSessionReadOnly();if(!D||typeof D!=="object")throw currentCaptureUnavailable("clcr")}}else{const m=ue();if(m&&typeof m.readClcrSession=="function"){const L=m.readClcrSession();L&&typeof L=="object"&&(D=L)}}}catch(m){if(readOnlyCapture)throw m;l("vilda_data_import_export:collectUserData:clcr",m)}const G={heartRate:N(E("heartRate")),temperature:N(E("hrTemperature")),population:E("hrPopulation")||null,systolic:N(E("bpSystolic")),diastolic:N(E("bpDiastolic"))},H={guideline:(function(){const m=f("adultBpGuidelineToggle");return m?m.checked?"ESC":"AHA":null})(),heartRate:N(E("adultHeartRate")),systolic:N(E("adultBpSystolic")),diastolic:N(E("adultBpDiastolic")),athlete:(function(){const m=f("adultHrAthlete");return m?!!m.checked:null})(),betaBlocker:(function(){const m=f("adultHrBetaBlocker");return m?!!m.checked:null})()},u={rate:N(E("respiratoryRateInput")),temperature:N(E("respTemperature")),state:E("respState")||null,population:E("respPopulation")||null},V={head:N(E("headCircumference")),chest:N(E("chestCircumference")),headDs:N(E("headCircumDS"))},Q={isDoctor:(function(){const m=f("isDoctor");return m?!!m.checked:null})(),pwzNumber:(function(){const m=E("pwzNumber");return m&&m.trim().length?m.trim():null})()},te={indication:(function(){const m=f("bisphosIndication");return m&&m.value||null})(),drug:(function(){const m=f("bisphosDrug");return m&&m.value||null})(),doseNumber:(function(){const m=f("bisphosDoseNumber");return m&&m.value||null})()},x={resultsMode:(function(){const m=f("resultsModeToggle");return m?!!m.checked:null})(),dataSource:(function(){try{const m=r.document?r.document.querySelectorAll('input[name="dataSource"]'):[];for(const L of m)if(L.checked)return L.value||null}catch(m){l("vilda_data_import_export:collectUserData:zscoreSource",m)}return null})()},W=(function(){const m=f("bpDataToggle");return m?!!m.checked:null})();
    // P-WIEK-KOSTNY-WIZYTA: zapis oddziela wynik tej wizyty od wcześniejszego badania.
    try {
      if(readOnlyCapture&&f("advBoneAge")&&(!r.VildaBoneAge||typeof r.VildaBoneAge.applyToAdvancedReadOnly!=="function"))throw currentCaptureUnavailable("bone-age");
      if (r.VildaBoneAge && typeof r.VildaBoneAge.applyToAdvanced === "function" &&
          (f("advBoneAge") || (r.vildaBoneAgeContext && r.vildaBoneAgeContext.version === 1) ||
            (r.advancedGrowthData && r.advancedGrowthData.boneAgeContext && r.advancedGrowthData.boneAgeContext.version === 1)))
        {
        const method=readOnlyCapture?"applyToAdvancedReadOnly":"applyToAdvanced";
        if(typeof r.VildaBoneAge[method]!=="function")throw currentCaptureUnavailable("bone-age");
        r.VildaBoneAge[method](g, S.age == null ? S.ageMonths : Math.round(S.age * 12 + (S.ageMonths || 0)));
      }
    } catch (BaError) { if(readOnlyCapture)throw BaError;l("vilda_data_import_export:collectUserData:bone-age", BaError); }
    // P-POKWITANIE-KONTRAKT: the active form owns opaque examination JSON.
    if (r.VildaPubertyAssessmentState) {
      if(readOnlyCapture){
        const carrier=r.VildaPubertyAssessmentState;
        if(typeof carrier.captureForUserReadOnly!=="function")throw currentCaptureUnavailable("puberty");
        const captured=carrier.captureForUserReadOnly(S);
        if(captured.present)S.pubertyAssessment=captured.raw;
        if(captured.visitPresent)S.pubertyAssessmentVisit=captured.visitRaw;
      }else r.VildaPubertyAssessmentState.applyToUser(S);
    }
    let ie=[];try{Array.isArray(r.ghTherapyPoints)&&(ie=de(r.ghTherapyPoints)||[])}catch(m){l("vilda_data_import_export:collectUserData:ghTherapyPoints",m)}let y=[];try{Array.isArray(r.obesityTherapyPoints)&&(y=de(r.obesityTherapyPoints)||[])}catch(m){l("vilda_data_import_export:collectUserData:obesityTherapyPoints",m)}let R=[];try{Array.isArray(r.bisphosTherapyPoints)&&(R=de(r.bisphosTherapyPoints)||[])}catch(m){l("vilda_data_import_export:collectUserData:bisphosTherapyPoints",m)}const payload={version:1,timestampISO:(!S.measuredAtISO&&Bts0())||new Date().toISOString(),name:i,user:S,advanced:g,...(M?{growthBasic:M}:{}),intake:B,foods:{snacks:I,meals:C,...(custom.length?{custom}:{})},plan:_,clcr:D,bp:G,adultVitals:H,respiratory:u,circumference:V,doctor:Q,bisphos:te,zscore:x,bpDataToggle:W,ghTherapyPoints:ie,obesityTherapyPoints:y,bisphosTherapyPoints:R,birth:Bf0(readOnlyCapture),perinatal:Bper0(),puberty:Bq1(),chartCreator:r.chartCreatorData&&typeof r.chartCreatorData=="object"?de(r.chartCreatorData)||null:null};if(r.VildaVisitContext){const visit=r.VildaVisitContext.capture(payload,{patientId:currentVisitIdentityPatientId(payload),readOnly:readOnlyCapture,allowCreate:!!i||p!=null||h!=null&&h!==0||S.weight!=null||S.height!=null||!!Bd1||Bd3!=null});if(visit)payload.visit=visit}
    carryGrowthVisitMetadata(payload,r.lastLoadedData);
    carryVisitGrowth(payload);
    carryCorrectedHistoryDates(payload);
    const gh=ghCalculationForVisit(payload.visit);
    if(gh)payload.ghCalculation=de(gh);
    r.VildaDsSource?.carryVisitReference?.(payload);
    if(!readOnlyCapture)nativeUserDataCaptures.set(payload,++nativeUserDataCaptureSequence);return payload}function mt(e){const t=new Date,a=String(t.getDate()).padStart(2,"0"),o=String(t.getMonth()+1).padStart(2,"0"),n=t.getFullYear(),i=`${a}_${o}_${n}`;return!e||!String(e).trim()?`dane_${i}`:`${String(e).trim().replace(/\s+/g,"_").replace(/[\\/:*?"<>|]/g,"-")}_${i}`}let Bb4=null,Bb5=[],Bzu_odm=null;

// P-DUP (2026-09-14): tozsamosc wczytanego pacjenta przy glownym „Zapisz".
//
// ZNALEZISKO. Glowny „Zapisz" nie przekazywal patientId, wiec sejf za kazdym razem
// wyprowadzal tozsamosc z pary (nazwisko, dobISO). Dopisanie daty urodzenia do rekordu,
// ktory jej nie mial, zmienialo te pare — i ten sam pacjent zapisywal sie jako NOWY.
// Od tej chwili w bazie stały dwa rekordy o tym samym nazwisku, wiec kazdy nastepny
// zapis trafial w galaz „ambiguous" w sejfie i tworzyl kolejny duplikat. Blad sie
// kumulowal: cztery kopie tego samego dziecka po czterech zapisach.
//
// Aplikacja ZNA id wczytanego pacjenta — custom-fixes.js ustawia je ze zdarzenia
// vilda:patient-loaded (i z sessionStorage po odswiezeniu karty). Wystarczylo go uzyc.
//
// BRAMKA. Id niesiemy tylko wtedy, gdy formularz nadal opisuje TE SAMA osobe: musi byc
// wczytany rekord (lastLoadedData) i zgodne znormalizowane nazwisko. Bez tej bramki
// lekarz, ktory po wczytaniu pacjenta A wpisalby do formularza dane dziecka B,
// NADPISALBY rekord A. Duplikat jest klopotliwy; ciche nadpisanie cudzego rekordu jest
// grozne — dlatego przy jakiejkolwiek watpliwosci wracamy do zachowania sprzed zmiany.
//
// Normalizacje nazwiska bierzemy Z SEJFU (VildaVault.normalizePatientName), zeby obie
// strony liczyly dokladnie to samo. Brak tej funkcji = brak uscislenia.
function BdupNazwa(Bd4,Bd5){try{var Bd6=Bd4&&Bd4.VildaVault;if(!Bd6||typeof Bd6.normalizePatientName!="function")return null;var Bd7=Bd6.normalizePatientName(Bd5);return typeof Bd7=="string"&&Bd7?Bd7:null}catch{return null}}
// P-ODSWIEZENIE (zgloszenie wlasciciela 2026-09-15), czesc 3: docpro.html ma JEDNO pole nazwy,
// wiec zapis stamtad szedl bez `user.firstName/lastName` — glowka rekordu byla potem dzielona
// „nazwisko-najpierw" ze stringu, a przy nastepnym wczytaniu na index.html vilda_name_fix.js
// pytal „ktore slowo to nazwisko", choc rekord byl kiedys zapisany poprawnie. Ten sam wzorzec,
// co przenoszenie dobISO: czesci bierzemy z wczytanego rekordu, ale TYLKO gdy nazwa w polu
// nadal jest nazwa tego rekordu — inaczej lekarz opisuje juz inne dziecko.
function Bnazwisko0(Bn1){try{var Bn2=typeof window<"u"?window:null,Bn3=Bn2&&Bn2.lastLoadedData;if(!Bn3||!Bn3.user||typeof Bn3.user!="object")return null;var Bn4=BdupNazwa(Bn2,Bn3.name),Bn5=BdupNazwa(Bn2,Bn1);if(!Bn4||!Bn5||Bn4!==Bn5)return null;var Bn6=typeof Bn3.user.firstName=="string"?Bn3.user.firstName.trim():"",Bn7=typeof Bn3.user.lastName=="string"?Bn3.user.lastName.trim():"";return Bn6||Bn7?{firstName:Bn6,lastName:Bn7}:null}catch{return null}}
// A first own save publishes its exact committed base and flushes persistence
// before patient-loaded publishes the assigned PID. This synchronous handoff
// may collect again; its verified encounter must not become an anonymous one.
let committedVisitPublication=null;
function currentVisitIdentityPatientId(payload){
  // A native collector can run while the incoming session is painting the
  // form, before its name fields or read-only reference have been published.
  const incoming=mainSessionRestoreOwner?.incomingVisit;
  if(incoming){
    const scope={...incoming.before,generation:incoming.before.generation+1,applySequence:incoming.before.applySequence+1};
    if(saveReceiptScopeCurrent(scope)&&r.VildaVisitContext?.capture(null,{patientId:scope.patientId,readOnly:true})?.visitId===incoming.visitId)
      return scope.patientId;
  }
  const known=BdupId(payload,r);if(known)return known;
  const publication=committedVisitPublication;
  if(!publication||publication.scope.patientId!==null||mainSessionPatientId()!==null||
    !saveReceiptScopeCurrent(publication.scope,publication.result))return null;
  const currentName=BdupNazwa(r,payload&&payload.name),savedName=BdupNazwa(r,publication.payload.name);
  return currentName&&currentName===savedName?publication.result.patientId:null;
}
function BdupId(Bd0,Bd1){try{var Bd2=Bd1||(typeof window<"u"?window:null);if(!Bd2)return null;/* P-POWLOKA-ID (2026-09-30): panel powloki trzymal wlasny window._vildaCurrentPatientId, ktory zostawal przy poprzednim pacjencie, gdy inny panel wczytal kolejnego - wspolna jest tylko sesja karty (sessionStorage vildaCurrentPatientId). Zapis celuje w pacjenta z sesji karty; zmienna panelu tylko wtedy, gdy sesja go nie zna. */var Bd3=null;try{Bd3=Bd2.sessionStorage&&Bd2.sessionStorage.getItem("vildaCurrentPatientId")||null}catch{Bd3=null}if(!Bd3)try{typeof Bd2._vildaCurrentPatientId=="string"&&Bd2._vildaCurrentPatientId&&(Bd3=Bd2._vildaCurrentPatientId)}catch{}/* P-POWLOKA-OBCY (2026-10-06): dokument nieaktualny (inna ramka wczytala innego pacjenta) trzyma dane SWOJEGO pacjenta - zapis celuje w niego, nie w pacjenta karty. */try{const Gq5v=Bd2.VildaPanelPacjent;Gq5v&&typeof Gq5v.cel=="function"&&(Bd3=Gq5v.cel(Bd3))}catch{}if(typeof Bd3!="string"||!Bd3)return null;var Bd9=Bd2.lastLoadedData;
if(Bd2.__VILDA_HOME_GABINET_PREVIEW__===true){
  const restored=Bd2.VildaDataImportExport?.getRestoredVisitReference?.(Bd3);
  if(restored)Bd9=restored;
}
// After a page restore the first explicit visit can already carry the open
// chart's ID while lastLoadedData is absent. Require an exact name match
// with the saved form, which cannot supply the destination itself.
const visit=Bd0?.visit;
if([Bd9,Bd0].some(record=>record?.patientId&&record.patientId!==Bd3||
  record?.visit?.patientId&&record.visit.patientId!==Bd3))return null;
if(Bd9==null&&visit?.origin==="explicit"&&visit.visitId&&visit.patientId===Bd3&&
   Bd2.sessionStorage?.getItem("vildaCurrentPatientId")===Bd3){
  const stored=Bd2.VildaPersistence?.readMainSession?.();
  if((stored?.patientId&&stored.patientId!==Bd3)||(stored?.visit?.patientId&&stored.visit.patientId!==Bd3))return null;
  if(stored?.user?.dobISO&&Bd0.user?.dobISO&&stored.user.dobISO!==Bd0.user.dobISO)return null;
  return typeof stored?.name==="string"&&stored.name.trim()&&stored.name===Bd0.name?Bd3:null;
}
if(!Bd9||typeof Bd9!=="object")return null;
const savedName=BdupNazwa(Bd2,Bd9.name),formName=BdupNazwa(Bd2,Bd0?.name);
if(!savedName||!formName)return null;
if(savedName===formName)return Bd3;
// A restored split form displays surname first, including for older records
// with a given-name-first label. The recorded fields prove the original order.
const saved=Bd9.user,form=Bd0?.user;
const first=typeof saved?.firstName==="string"&&saved.firstName.trim();
const last=typeof saved?.lastName==="string"&&saved.lastName.trim();
if(!first||!last||form?.firstName?.trim()!==first||form?.lastName?.trim()!==last)return null;
if(saved.dobISO&&form.dobISO&&saved.dobISO!==form.dobISO)return null;
return savedName===BdupNazwa(Bd2,first+" "+last)&&formName===BdupNazwa(Bd2,last+" "+first)?Bd3:null;
}catch{return null}}
/* Własny zapis potwierdza bieżący stan formularza; baza konfliktów nie jest
   oczekującym wczytaniem. Zachowujemy jawny wybór nowej wizyty. */
function BpotwierdzStanPoZapisie(){
  try{
    const sesja=r.sessionStorage;
    if(!sesja)return;
    const wybor=sesja.getItem("vildaLoadChoiceV1");
    if(wybor!=="restore"&&wybor!=="new")sesja.setItem("vildaLoadChoiceV1","restore");
    /* P-ODTWORZ-WIEK-2 (R1/G4): formularz pokazuje teraz wizyte ZAPISANA w tej karcie - takze po "Nowym pomiarze",
       ktory zostawia wybor "new". VildaDobAge liczy ja wtedy w wieku i dniu pomiaru (np. po polnocy). Zdejmuje go
       kazde nowe wczytanie pacjenta (applyLoadedData) i "Wyczysc". */
    sesja.setItem("vildaDobAgeZapisV1","1");
  }catch(blad){l("vilda_data_import_export:saveUserData:wybor-wizyty",blad)}
}
// The overlay scope is UI-only and RAM-only. It must never replace BdupId's
// backend target, including a warm panel that still owns its previous form.
let BsaveInFlight=null;
const BsaveOperationReceipts=new WeakMap();
const BsavePendingOperations=new Set();
let saveScopeGeneration=0,saveClearDepth=0,saveRestoreDepth=0,saveOperationSequence=0,latestCommittedSaveSequence=0;
let committedSaveWitness=null,automaticMainSessionPalProof=null,nativeSaveCarryWitness=null,restoredVisitReference=null;
let anonymousClcrRestore=null,correctedHistory=null,borrowedIntakeVisit=null;
function invalidateSaveScope(){discardLockedDocProRead();anonymousClcrRestore=null;correctedHistory=null;borrowedIntakeVisit=null;restoredVisitReference=null;nativeSaveCarryWitness=null;saveScopeGeneration+=1;ownSaveBlankAgeWitness=null;committedSaveWitness=null;automaticMainSessionPalProof=null}
// A native explicit Save may supersede a not-yet-started startup snapshot,
// provided its existing collector/carry checks confirm the complete payload.
// Public observers must wait for that startup producer before calling it ready.
const EXPLICIT_SAVE_READINESS=Object.freeze({});
function intakeRestoreReadiness(){
  try{
    const state=typeof r.vildaGetIntakeRestoreReadiness==="function"?r.vildaGetIntakeRestoreReadiness():null;
    return {pending:!!(state&&state.pending===true),failed:!!(state&&state.failed===true)};
  }catch(_){return {pending:false,failed:true}}
}
function getSaveReadiness(){
  const explicitSave=arguments[0]===EXPLICIT_SAVE_READINESS;
  let reason=null;
  try{
    const vault=r.VildaVault,auth=r.VildaAuthUI,dob=r.VildaDobAge,docpro=r.VildaDocproStatePersistence;
    if(r.VildaGuestMode===true)reason="guest";
    else if(!vault||typeof vault.isUnlocked!=="function")reason="vault-unavailable";
    else if(!vault.isUnlocked())reason="vault-locked";
    else if(typeof vault.getCurrentUser!=="function"||typeof vault.captureSyncOperationSession!=="function"||typeof vault.assertSyncOperationSession!=="function"||!(vault.getCurrentUser()||{}).userId)reason="owner-unavailable";
    else if(auth&&typeof auth.isBootReady==="function"&&!auth.isBootReady())reason="auth-pending";
    else if(mainSessionPanelIsStale())reason="panel-stale";
    else if(mainSessionOwnerConflict)reason="main-session-owner-conflict";
    else if(pendingAcceptedPatientLoad)reason="accepted-load-pending";
    else if(saveClearDepth>0)reason="clear-in-progress";
    else if(saveRestoreDepth>0||ve||Ce.restoreInProgress||r.__vildaPersistRestoring||r.__vildaLustroWpis)reason="restore-in-progress";
    // An unlocked auth-wait RAF has not started restoring. A successful
    // explicit Save already cancels that older startup request.
    else if(mainSessionRestoreOwner||!explicitSave&&initialMainSessionRestoreQueued())reason="main-session-restore-pending";
    // Every reason blocks saving. A disputed owner or an unfinished load is
    // named first, so callers that check only those reasons still see them.
    else if(growthConflict())reason="growth-plan-changed";
    else if(growthPending())reason="growth-plan-pending";
    else if(dob&&typeof dob.restorePending==="function"&&dob.restorePending())reason="dob-restore-pending";
    else if(docpro&&(typeof docpro.isRestoring==="function"&&docpro.isRestoring()||typeof docpro.isReady==="function"&&!docpro.isReady()))reason="docpro-restore-pending";
    else{
      // An accepted restore can still own a queued native intake calculation.
      // Observe its completion; Save must not trigger or duplicate that work.
      const intake=intakeRestoreReadiness();
      if(intake.failed)reason="intake-restore-failed";
      else if(intake.pending)reason="intake-restore-pending";
    }
  }catch(_){reason="readiness-unavailable"}
  // A debounce/pause, completed Clear quarantine and SSI publication are not
  // a restore producer. An explicit current Save remains immediate there.
  return Object.freeze({ready:reason===null,reason:reason});
}
function saveReadinessMessage(reason){
  if(reason==="growth-plan-changed"){
    // Po otwarciu strony blokuje sam zachowany szkic, a nie to, co jest w formularzu.
    const kept=r.VildaPersistence?.keptGrowthDraft?.();
    if(kept)return "W tej karcie przeglądarki czeka niezapisany szkic. "+(kept.returned
      ?"Odśwież stronę, aby do niego wrócić, albo wyczyść formularz, aby go odrzucić."
      :"Nowych danych nie można zapisać, dopóki go nie odrzucisz. Wyczyść formularz, aby go odrzucić i pracować dalej.");
    return "Dane wpisano w innym planie lub przed zalogowaniem. Nie można ich zapisać. Wyczyść formularz, aby pracować dalej.";
  }
  if(reason==="growth-plan-pending")return "Poczekaj na potwierdzenie planu konta przed zapisem.";
  if(reason==="main-session-owner-conflict")return mainSessionConflictMessage;
  if(reason==="intake-restore-failed")return "Nie udało się odtworzyć obliczeń do zapisu. Sprawdź dane formularza.";
  if(reason==="guest"||reason==="vault-locked")return "Zaloguj się, aby zapisać dane pacjentów.";
  if(reason==="vault-unavailable")return "Brak modułu zapisu — odśwież stronę.";
  if(reason==="panel-stale"||reason==="owner-unavailable")return "Dane tego formularza nie należą do bieżącej karty. Wczytaj pacjenta ponownie przed zapisem.";
  return "Trwa przywracanie danych pacjenta. Poczekaj chwilę i zapisz ponownie.";
}
function captureSaveReceiptScope(vault,applySequence){
  try{
    if(!vault||typeof vault.captureSyncOperationSession!=="function"||typeof vault.assertSyncOperationSession!=="function"||typeof vault.getCurrentUser!=="function")return null;
    const user=vault.getCurrentUser();if(!user||!user.userId)return null;
    const token=vault.captureSyncOperationSession();vault.assertSyncOperationSession(token);
    return {vault:vault,token:token,ownerId:user.userId,applySequence:applySequence,patientId:mainSessionPatientId(),generation:saveScopeGeneration};
  }catch(_){return null}
}
function saveReceiptScopeCurrent(scope,result){
  try{
    if(!scope||scope.generation!==saveScopeGeneration||r.VildaVault!==scope.vault||!scope.vault.isUnlocked()||vildaApplyLoadedDataSequence!==scope.applySequence||mainSessionPanelIsStale())return false;
    const user=scope.vault.getCurrentUser();if(!user||user.userId!==scope.ownerId)return false;
    scope.vault.assertSyncOperationSession(scope.token);
    const patientId=mainSessionPatientId();
    return patientId===scope.patientId||!!(result&&result.patientId&&patientId===result.patientId);
  }catch(_){return false}
}
// A carried section belongs to the successful current working writer, not to
// an ambient draft selected by name. This RAM proof never changes the committed
// reference, generates clinical rows or makes a partial page their editor.
function rememberNativeSaveCarry(payload,adapter,authority,scope){
  nativeSaveCarryWitness=null;
  try{
    if(!mainSessionWriteAuthorityCurrent(authority)||!saveReceiptScopeCurrent(scope))return;
    nativeSaveCarryWitness={kind:"successful-main-write",adapter:adapter,authority:authority,scope:scope,payloadJSON:JSON.stringify(payload)};
  }catch(_){}
}
// A newly restored page may still be inside its autosave pause when the
// clinician presses Save. Its accepted restore, rather than a forced draft
// write, can prove the exact carrier. Capture before reading/applying it.
// A native caller captures this intent before its asynchronous read/confirmation.
// The exact apply and native PID publication are correlated privately; payload
// names and an ambient lastLoadedData never grant destination authority.
const acceptedPatientLoads=new WeakMap();
let acceptedPatientLoadSerial=0,activeAcceptedPatientLoad=null,pendingAcceptedPatientLoad=null,latestAcceptedPatientLoad=null;
// Presentation belongs to one native accepted operation. It never acknowledges
// a save, reads its payload or changes any action's readiness/authority.
const patientLoadChoices=new WeakMap(),patientLoadingView=Object.freeze({state:"loading"});
let patientLoadPresentation=null,activePatientLoadChoiceRestore=null;
function notifyPatientLoadPresentation(){
  try{r.document.dispatchEvent(new r.CustomEvent("vilda:patient-load-presentation"))}catch(_){}
}
function retirePatientLoadPresentation(record,notify){
  if(!record||patientLoadPresentation!==record)return;
  record.retired=true;patientLoadPresentation=null;
  if(notify!==false)notifyPatientLoadPresentation();
}
function patientLoadPresentationCurrent(record){
  try{
    if(!record||record.retired||patientLoadPresentation!==record||record.load.serial!==acceptedPatientLoadSerial)return false;
    const auth=r.VildaAuthUI;
    if(r.VildaGuestMode===true||auth&&typeof auth.isGuestMode==="function"&&auth.isGuestMode())return false;
    return record.load.phase!=="failed"&&acceptedPatientLoadContextCurrent(record.load,record.load.phase!=="captured");
  }catch(_){return false}
}
function beginPatientLoadPresentation(load,continuation){
  const previous=patientLoadPresentation;
  if(continuation&&previous===continuation&&!continuation.retired){
    continuation.load=load;continuation.choice=false;continuation.restore=false;
  }else{
    retirePatientLoadPresentation(previous,false);
    patientLoadPresentation={load:load,choice:false,restore:false,retired:false};
  }
  notifyPatientLoadPresentation();
}
function getPatientLoadPresentation(){
  const record=patientLoadPresentation;
  if(!record)return null;
  if(!patientLoadPresentationCurrent(record)){
    // Native listeners can refresh Chrome after the panel accepts publication
    // but before custom-fixes publishes its PID. Return no presentation during
    // that synchronous gap; only the enclosing native completion may retain it.
    if(!record.publishing||activeAcceptedPatientLoad!==record.load)retirePatientLoadPresentation(record,false);
    return null;
  }
  if(isSaveUserDataPending()){retirePatientLoadPresentation(record,false);return null}
  if(record.load.phase==="completed"&&intakeRestoreReadiness().failed){retirePatientLoadPresentation(record,false);return null}
  // No form comparison while the native operation or chooser is still active.
  if(record.choice||record.restore||record.load.phase!=="completed")return patientLoadingView;
  try{
    const indicator=r.VildaSaveStatusIndicator;
    if(!indicator||typeof indicator.getCurrentDecision!=="function"||typeof indicator.getState!=="function"){
      retirePatientLoadPresentation(record,false);return null;
    }
    if(typeof indicator.isReadyForSharedReference==="function"&&!indicator.isReadyForSharedReference()){
      if(!growthConflict()||!indicator.getCurrentDecision()?.planConflict)return patientLoadingView;
      retirePatientLoadPresentation(record,false);return null;
    }
    const state=indicator.getState();
    if(state==="error"||state==="saving"){retirePatientLoadPresentation(record,false);return null}
    const decision=indicator.getCurrentDecision();
    if(!patientLoadPresentationCurrent(record)){retirePatientLoadPresentation(record,false);return null}
    if(decision&&decision.ready===true&&decision.state===state){retirePatientLoadPresentation(record,false);return null}
    return patientLoadingView;
  }catch(_){retirePatientLoadPresentation(record,false);return null}
}
function capturePatientLoadChoicePresentation(detail){
  const record=patientLoadPresentation,load=activeAcceptedPatientLoad;
  if(!record||record.load!==load||!detail||detail.acceptedLoadAuthority!==load.authority
    ||detail.patientId!==load.target||!patientLoadPresentationCurrent(record))return null;
  const ticket=Object.freeze({});patientLoadChoices.set(ticket,record);record.choice=true;
  return ticket;
}
function isPatientLoadChoicePresentationCurrent(ticket){
  const record=patientLoadChoices.get(ticket);
  return Boolean(record&&record.choice&&patientLoadPresentationCurrent(record));
}
function finishPatientLoadChoicePresentation(ticket){
  const record=patientLoadChoices.get(ticket);
  patientLoadChoices.delete(ticket);
  if(!record||record.restore||!patientLoadPresentationCurrent(record))return;
  record.choice=false;notifyPatientLoadPresentation();
}
function runPatientLoadRestorePresentation(record,callback){
  const previous=activePatientLoadChoiceRestore;
  activePatientLoadChoiceRestore=patientLoadPresentationCurrent(record)&&record.restore?record:null;
  try{return callback()}catch(error){retirePatientLoadPresentation(record);throw error}
  finally{activePatientLoadChoiceRestore=previous}
}
function runPatientLoadChoiceRestorePresentation(ticket,callback){
  const record=patientLoadChoices.get(ticket);
  patientLoadChoices.delete(ticket);
  if(patientLoadPresentationCurrent(record)){record.choice=false;record.restore=true;record.restoreDispatched=false;notifyPatientLoadPresentation()}
  try{return runPatientLoadRestorePresentation(record,callback)}
  finally{if(record&&record.restore&&!record.restoreDispatched)retirePatientLoadPresentation(record)}
}
function bindPatientLoadPresentation(){
  try{
    const doc=r.document;
    function retire(){retirePatientLoadPresentation(patientLoadPresentation)}
    ["input","change"].forEach(function(type){doc.addEventListener(type,function(event){if(event.isTrusted)retire()},true)});
    doc.addEventListener("vilda:puberty-assessment-changed",function(event){if(event.detail&&event.detail.reason==="edit")retire()});
    doc.addEventListener("vilda:user-state-cleared",retire);
    // Clearing the form in another panel repeats this signal for an unchanged session.
    doc.addEventListener("vilda:session-changed",function(){if(!patientLoadPresentationCurrent(patientLoadPresentation))retire()});
    doc.addEventListener("vilda:guest-mode-changed",function(event){if(!event.detail||event.detail.guest!==false)retire()});
    r.addEventListener("vilda:user-state-cleared",retire);
  }catch(_){}
}
bindPatientLoadPresentation();
// Samodzielny Klirens nie ma kontrolera wizyty Gabinetu ani okna „Nowy pomiar”.
// Zapamiętaj dokładnie ten powrót do edycji, który poprzedzał wybór osoby.
function standaloneClcr(){
  return r.__VILDA_HOME_GABINET_PREVIEW__===true&&r.parent===r&&!r.VildaHomeEncounter&&
    !!f("clcrForm")&&!f("prevSummaryWrap");
}
function capturePreviousEncounter(){
  try{
    const intents=r.VildaUiIntents,store=r.sessionStorage,kind="open-encounter";
    const flag="vildaHomeHistoricalEdit",historical=store.getItem(flag);
    const raw=intents.peek(kind),key=intents.reservationKey(kind),reservation=store.getItem(key);
    if(!raw&&(historical!=="1"||reservation))return null;
    return function(){
      if(r.VildaUiIntents!==intents||r.sessionStorage!==store||intents.peek(kind)!==raw||
         store.getItem(key)!==reservation||store.getItem(flag)!==historical)return;
      if(intents.clear(kind)&&historical==="1")store.removeItem(flag);
    };
  }catch(_){return null}
}
function captureAcceptedPatientLoad(options,localRestore){
  try{
    const target=options&&options.patientId,panel=r.VildaPanelPacjent,scope=captureSaveReceiptScope(r.VildaVault,vildaApplyLoadedDataSequence);
    if(!target||typeof target!=="string"||!scope||!panel||typeof panel.captureAcceptedLoadAuthority!=="function")return null;
    const authority=panel.captureAcceptedLoadAuthority(target,localRestore===true?0:1);if(!authority)return null;
    if(localRestore!==true||activePatientLoadChoiceRestore!==patientLoadPresentation)retirePatientLoadPresentation(patientLoadPresentation);
    const token={};
    const load={token:token,serial:++acceptedPatientLoadSerial,target:target,panel:panel,authority:authority,
      scope:scope,adapter:Z(),document:r.document,parent:r.parent||null,phase:"captured",advance:localRestore===true?0:1,source:null,writtenJSON:null};
    if(localRestore!==true&&scope.patientId!==target&&standaloneClcr()){
      if(scope.patientId)load.retireEncounter=capturePreviousEncounter();
      token.prepareMeasurement=record=>prepareStandaloneClcrMeasurement(load,record);
    }
    Object.freeze(token);
    acceptedPatientLoads.set(token,load);latestAcceptedPatientLoad=load;return token;
  }catch(_){return null}
}
function acceptedPatientLoadContextCurrent(load,applied){
  try{
    if(!load||load.phase!=="completed"&&load.serial!==acceptedPatientLoadSerial||load.panel!==r.VildaPanelPacjent||load.adapter!==Z()
      ||load.document!==r.document||load.parent!==(r.parent||null)||load.scope.generation!==saveScopeGeneration)return false;
    const vault=r.VildaVault,user=vault&&vault.getCurrentUser();
    if(vault!==load.scope.vault||!vault.isUnlocked()||!user||user.userId!==load.scope.ownerId)return false;
    vault.assertSyncOperationSession(load.scope.token);
    if(applied)return vildaApplyLoadedDataSequence===load.scope.applySequence+load.advance
      &&load.panel.isAcceptedLoadAuthorityApplied(load.authority);
    return vildaApplyLoadedDataSequence===load.scope.applySequence
      &&load.panel.isAcceptedLoadAuthorityCurrent(load.authority);
  }catch(_){return false}
}
function adoptAcceptedPatientLoadAfterOwnSave(scope,result){
  const load=latestAcceptedPatientLoad;
  try{
    if(!load||load.phase!=="captured"||load.serial!==acceptedPatientLoadSerial||!saveReceiptScopeCurrent(scope,result)
      ||!saveReceiptScopeCurrent(load.scope,result)||load.document!==r.document||load.adapter!==Z()||load.panel!==r.VildaPanelPacjent)return;
    if(load.panel.adoptAcceptedLoadOwnSave(load.authority,result))load.scope.patientId=result.patientId;
  }catch(_){}
}
// P-PRO-HISTORY: dane z innego planu lub sprzed zalogowania można tylko odrzucić.
// Odrzucenie czyści formularz przed wczytaniem wybranego pacjenta. Odnawia się
// wyłącznie ostatni, nieużyty wybór tego samego sejfu, konta i dokumentu.
function adoptAcceptedPatientLoadAfterClear(load){
  try{
    const scope=load.scope,user=scope.vault.getCurrentUser();
    if(load.phase!=="captured"||load.serial!==acceptedPatientLoadSerial||load.panel!==r.VildaPanelPacjent||load.adapter!==Z()
      ||load.document!==r.document||load.parent!==(r.parent||null)||scope.vault!==r.VildaVault||!scope.vault.isUnlocked()
      ||user?.userId!==scope.ownerId||vildaApplyLoadedDataSequence!==scope.applySequence)return false;
    scope.vault.assertSyncOperationSession(scope.token);
    if(load.panel.adoptAcceptedLoadClear?.(load.authority)!==true)return false;
    scope.generation=saveScopeGeneration;scope.patientId=null;return true;
  }catch(_){return false}
}
// Szkic jest pusty tylko wtedy, gdy na pewno nie ma w nim danych pacjenta. Reguły
// jak przy odtwarzaniu (vilda_persist_runtime.js), ale bez względu na plan.
function mainDraftMayHoldData(raw){
  return raw!==null&&payloadMayHoldData(JSON.parse(raw));
}
function payloadMayHoldData(draft){
  if(!draft||typeof draft!=="object"||Array.isArray(draft)||draft.version!==1)return true;
  const present=value=>value!=null&&(typeof value==="string"?value.trim()!=="":typeof value!=="object"||Object.keys(value).length>0);
  const {_vildaGrowthPlan,visit,timestampISO,timestamp,savedAtISO,source,doctor,zscore,bpDataToggle,clcr,bisphos,...view}=draft;
  const user=view.user||{},advanced=view.advanced||{},basic=view.growthBasic||{},plan=view.plan||{};
  if(clcrMayHoldData(clcr)||bisphosMayHoldData(bisphos)||Re(view)||Dt(basic.data)||[view.birth,view.perinatal,view.puberty,view.chartCreator,view.bisphosTherapyPoints,
      user.dobISO,user.firstName,user.lastName,user.ageWeeks,user.measuredAtISO,user.tannerStage,advanced.name,basic.name,
      plan.customGoalKg,plan.strategia,plan.wzrostZakonczony].some(present)||user.age===0||user.age==="0"||plan.dietaWybrana===true||plan.palWybrany===true
    ||[advanced.boneAgeContext,advanced.data?.boneAgeContext].some(context=>present(context?.current)||present(context?.last)))return true;
  const known=["version","name","user","advanced","growthBasic","intake","foods","plan","bp","adultVitals","respiratory",
    "circumference","ghTherapyPoints","obesityTherapyPoints","bisphosTherapyPoints","birth","perinatal","puberty",
    "chartCreator","steroid"];
  return Object.keys(view).some(key=>!known.includes(key)&&present(view[key]));
}
// Pusty formularz też zapisuje te wartości: listy wyboru bisfosfonianów oraz jednostki,
// sposób wpisywania i czas zbiórki w Klirensie. Każda inna wartość może być wpisem lekarza.
function bisphosMayHoldData(value){
  return Object.entries(value||{}).some(([key,entry])=>entered(entry)&&!(key==="indication"&&entry==="oi"||key==="doseNumber"&&entry==="first"));
}
const RENAL_DEFAULTS=new Set(["false","unknown","concentration","assumed","assumed-24h","assumed-current","general","timed","random","spktv","basic"]);
function clcrMayHoldData(value){
  const {version,legacyVersion,source,savedAtISO,currentVersion,inputs,preservedInputs,...rest}=value||{};
  return entered(rest)||[inputs,preservedInputs].some(fields=>Object.entries(fields||{}).some(([key,entry])=>
    (entry===true||entered(entry))&&key!=="sex"&&!/unit$/i.test(key)&&!RENAL_DEFAULTS.has(entry)&&!(/hours$/i.test(key)&&String(entry)==="24")));
}
// Tekst albo liczba na dowolnym poziomie. Same przełączniki i puste listy nie są wpisem.
function entered(value){
  return typeof value==="string"?value.trim()!=="":typeof value==="number"||!!value&&typeof value==="object"&&Object.values(value).some(entered);
}
// Wspólny szkic ma także pola, których nie ma w szkicu wizyty, np. kart DocPro.
function sharedDraftMayHoldData(raw){
  if(raw===null)return false;
  const draft=JSON.parse(raw);
  if(!draft||typeof draft!=="object"||Array.isArray(draft))return true;
  const {_vildaGrowthPlan,_vildaPersist,...top}=draft;
  const {v,updatedAtISO,datasetById,byId,byName,radio,globals,...rest}=_vildaPersist||{};
  const {advancedGrowthData,basicGrowthData,boneAgeContext,hasUserModifiedAfterLoad,clcrCurrentVersion,intakeRowsUI,...lists}=globals||{};
  // Pierwszy, zablokowany wiersz spożycia powtarza wiek, masę i wzrost z formularza.
  lists.intakeRowsUI=(intakeRowsUI||[]).filter(row=>row?.locked!==true||row.ghId);
  const settings=new Set(["sex","isDoctor","pwzNumber","resultsModeToggle","bpDataToggle"]);
  return Dt(advancedGrowthData)||Dt(basicGrowthData)||[boneAgeContext?.current,boneAgeContext?.last,lists,rest].some(entered)
    ||[top,byId,byName,radio].some(fields=>Object.entries(fields||{}).some(([key,entry])=>!settings.has(key)&&(entry===true||entered(entry))));
}
// Zablokowany wiersz spożycia powtarza pola formularza, w pustym formularzu wiek 0.
function hasTypedMeasurementRows(){
  return Array.from(r.document.querySelectorAll("#basicGrowthMeasurements input,#advMeasurements input,#intakeMeasurements input"))
    .some(input=>!input.disabled&&input.type!=="checkbox"&&input.type!=="hidden"&&Y(input.value));
}
// anyDataEntered() nie zna np. ciśnienia, obwodów i daty urodzenia. W blokadzie nie
// trafiają też do szkicu, więc ocenia je bieżący odczyt strony, tą samą regułą co szkic.
// Kartę bisfosfonianów z wartościami domyślnymi sprawdza osobno hasEntries().
function currentFormMayHoldData(){
  const {bisphos,...current}=captureCurrentUserDataReadOnly();
  return payloadMayHoldData(current);
}
// Pusty formularz Klirensu ma wartości domyślne. Liczą się pola pacjenta, a wpisane
// oznaczenia ocenia jego własny moduł.
function pageHoldsEntries(){
  const renal=!!f("clcrForm");
  const entered=renal?["fullName","age","ageMonths","ageDays","weight","height"].some(id=>Y(E(id)))
    :typeof Ce.anyDataEntered==="function"?Ce.anyDataEntered(Ce):xe(Ce);
  return !!(entered||Y(E("basicGrowthName"))||hasTypedMeasurementRows()
    ||r.vildaDocproKartyApi?.hasEntries?.()===true||r.ClcrVisitSave?.hasUnsavedMeasurement?.()===true
    ||!renal&&currentFormMayHoldData());
}
// „Wyczyść” obejmuje też ukryte panele powłoki. W blokadzie ich pola nie trafiają
// do wspólnego szkicu, więc trzeba zapytać same panele.
function otherPanelHoldsEntries(){
  let frames=[];
  try{if(r.parent!==r)frames=Array.from(r.parent.document.querySelectorAll("#appPanes > iframe.app-pane"))}catch(_){return false}
  return frames.some(frame=>{
    let panel=null;
    try{if(frame.contentWindow!==r)panel=frame.contentWindow.VildaDataImportExport}catch(_){return false}
    return panel?.pageHoldsEntries?.()===true;
  });
}
// Czy odrzucenie coś usunie. Podaje samą odpowiedź, bez treści. W razie wątpliwości
// "draft": zbędne pytanie jest lepsze niż usunięcie danych bez pytania.
function growthConflictContent(){
  if(!growthConflict()||r.VildaGrowthMode?.pending?.()!==false)return null;
  try{return pageHoldsEntries()||otherPanelHoldsEntries()||keptDraftMayHoldData()?"draft":"empty"}catch(_){return "draft"}
}
// Wszystko, co zostało zapisane w tej karcie przeglądarki, bez względu na to, co jest teraz w formularzach.
function keptDraftMayHoldData(){
  return keptFormMayHoldData()||storedToolsMayHoldData(clcrMayHoldData,docproMayHoldData);
}
// Szkic formularza ma oznaczenie planu, w którym powstał.
function keptFormMayHoldData(){
  try{
    const adapter=Z(),session=adapter.getStorage("session");
    // Szkic Szybkiej ścieżki jest zaszyfrowany i powstaje dopiero po wpisie lekarza.
    return session.getItem("vilda:rapidDraft")!==null||mainDraftMayHoldData(session.getItem(adapter.KEYS.MAIN_SESSION))
      ||sharedDraftMayHoldData(adapter.getStorage("patient-scoped").getItem(adapter.KEYS.SHARED_USER_DATA));
  }catch(_){return true}
}
// Klirens, Steroidy, Cukrzyca, karty DocPro i punkty leczenia mają osobne zapisy, bez oznaczenia planu.
// „Wyczyść” usuwa je wszystkie, także gdy panel nie jest otwarty, np. po odświeżeniu strony. Listę
// kluczy modułów bierze z rejestru, którego używa clearModuleState().
function storedToolsMayHoldData(renalCheck,docproCheck){
  try{
    const adapter=Z(),session=adapter.getStorage("session"),scoped=adapter.getStorage("patient-scoped");
    const read=(storage,key)=>JSON.parse(storage.getItem(key));
    return renalCheck(read(session,adapter.KEYS.CLCR_SESSION))||docproCheck(read(scoped,adapter.KEYS.DOCPRO_UI))
      ||steroidMayHoldData(read(session,adapter.KEYS.STEROID_SESSION))
      ||Object.entries(adapter.MODULE_KEY_META).some(([key,meta])=>meta.kind==="data"&&meta.storage==="patient-scoped"&&toolRecordMayHoldData(read(scoped,key)));
  }catch(_){return true}
}
// Cukrzyca sama zapisuje pusty wiersz posiłku i domyślne ustawienia dawki.
const TOOL_DEFAULTS={correctionThreshold:140,targetGlucose:130,usePracticalValues:true};
function toolRecordMayHoldData(value,key){
  if(key==="version"||key==="diabetesContexts")return false;
  if(Object.hasOwn(TOOL_DEFAULTS,key))return value!==TOOL_DEFAULTS[key];
  return value&&typeof value==="object"?Object.entries(value).some(([name,entry])=>toolRecordMayHoldData(entry,name)):entered(value);
}
// Masę i wzrost Steroidy biorą z formularza. Wpisem jest dopiero wartość poprawiona ręcznie.
function steroidMayHoldData(value){
  return value!==null&&(value.version!==3||entered(value.manual)||entered((value.rows||[]).map(row=>row?.dose))
    ||!["","12"].includes(String(value.cycleLen??"")));
}
// Domyślnej dawki GH DocPro nie zapisuje, a domyślną dawkę antybiotyku tak. Liczą się więc dane urodzeniowe,
// dawka GH, terminy, własna dawka antybiotyku i edytowany punkt terapii.
function docproMayHoldData(value){
  const {sgaBirth,ghTherapy,ghMonitor,antibiotic}=value?.moduleStates||{},{weeks,weight,length,head}=sgaBirth||{};
  return antibiotic?.customDoseActive===true||entered([weeks,weight,length,head,ghTherapy?.dailyDose,ghTherapy?.dailyDoseAbs,ghTherapy?.customDays,ghTherapy?.manualControlDate,ghMonitor]);
}
// Imię, wiek, masa i wzrost w Klirensie powtarzają pola formularza. Podsumowanie, np. powierzchnia
// ciała, jest z nich policzone.
function renalMayHoldResults(value){
  const own=fields=>Object.fromEntries(Object.entries(fields||{}).filter(([key])=>!["fullName","name","age","ageMonths","ageDays","weight","height"].includes(key)));
  return value!==null&&clcrMayHoldData({...value,summary:null,inputs:own(value.inputs),preservedInputs:own(value.preservedInputs)});
}
function shellWindow(){
  try{return r.parent!==r&&r.parent.VildaShell?r.parent:null}catch(_){return null}
}
function otherPanels(){
  const shell=shellWindow();
  return shell?Array.from(shell.document.querySelectorAll("#appPanes > iframe.app-pane"),frame=>frame.contentWindow).filter(panel=>panel!==r):[];
}
// „Odrzuć szkic” czyści tę stronę, pozostałe panele i zapisy kalkulatorów. Pytanie mówi, że usunie
// także te dane, i nie przypisuje planu danym, które go nie mają. Zapis tej strony nie jest „innym” kalkulatorem.
function openEntries(){
  const own=()=>false;let page=true,others=true;
  try{page=pageHoldsEntries()}catch(_){}
  try{others=otherPanelHoldsEntries()||otherPanels().some(toolPanelMayHoldText)
    ||storedToolsMayHoldData(f("clcrForm")?own:renalMayHoldResults,r.vildaDocproKartyApi?own:docproMayHoldData)}catch(_){}
  return {page,others,form:keptFormMayHoldData()};
}
// Plan zmienił się, zanim lekarz cokolwiek wpisał, np. przy starcie strony. Blokuje więc sam szkic.
function detachEmptyForms(){
  try{return !pageHoldsEntries()&&!otherPanelHoldsEntries()&&Z().detachEmptyGrowthEditor()}catch(_){return false}
}
// Narzędzia bez własnego odczytu, np. Steroidy: wypełnione pole może być wpisem lekarza.
// Po usunięciu szkicu taki panel zapisałby je do wspólnego szkicu już w nowym planie.
// Ustawienia, Terminarz, Notatnik i Subskrypcja nie mają pól formularza pacjenta. Cukrzyca
// sama wpisuje dwie daty i dwa ustawienia dawki, a kalkulator GH dawkę domyślną.
function toolPanelMayHoldText(panel){
  return !panel.VildaDataImportExport&&!/\/(ustawienia|terminarz|notatki|subskrypcja)\.html$/.test(panel.location?.pathname||"")&&Array.from(panel.document.querySelectorAll("input,textarea")).some(field=>
    !["hidden","checkbox","radio","range","button","submit","reset","file"].includes(field.type)
    &&!["calcDate","doseRatioDate","doseCorrectionThreshold","doseTargetGlucose","vptGw1-kg","vptGw1-kgNaPodanie"].includes(field.id)&&Y(field.value)&&field.value!==field.defaultValue);
}
// Blokada bez żadnych danych niczego nie chroni, a zatrzymałaby dane wpisane już w nowym planie.
// Zdejmuje ją widoczna strona, gdy wszystkie panele i powłoka znają już ten sam plan: usuwa oba
// puste szkice i zaczyna od nowa w każdym oknie. Pozostałych danych nie dotyka. Wpis zaczęty na tej
// stronie, zanim plan się potwierdził, należy do tego planu, więc pusty szkic go nie zatrzymuje.
function releaseEmptyGrowthConflict(touched){
  try{
    const content=growthConflictContent(),adapter=Z(),kept=content==="draft"?adapter.keptGrowthDraft():null;
    const typed=!!kept&&kept.fresh&&!kept.returned&&!otherPanelHoldsEntries()&&!keptDraftMayHoldData();
    if(content!=="empty"&&!typed||mainSessionPatientId()!==null||pendingAcceptedPatientLoad||waitingPatientLoad()||isSaveUserDataPending()||r.frameElement?.hidden)return false;
    const panels=otherPanels(),views=[r,shellWindow(),...panels].filter(Boolean);
    if(panels.some(panel=>panel.document.readyState!=="complete"||toolPanelMayHoldText(panel)))return false;
    if(views.some(view=>view.VildaGrowthMode&&(view.VildaGrowthMode.pending()||view.VildaGrowthMode.free()!==freeGrowth())))return false;
    adapter.clearShared({markClear:false});adapter.clearMainSession();adapter.clearClcrSession();
    const released=views.filter(view=>view.VildaPersistence?.releaseClearedGrowthEditor?.());
    // Kursor w polu znaczy to samo co dotknięcie: lekarz zaraz zacznie pisać.
    const typing=touched===true||/^(input|select|textarea)$/i.test(r.document.activeElement?.tagName||"");
    released.forEach(view=>view.document.dispatchEvent(new view.CustomEvent("vilda:growth-editor-released",{detail:{touched:typing&&view===r}})));
    if(growthConflict())return false;
    // Zapis czekający od wpisu mógł przepaść razem z blokadą, więc oba szkice zapisują się od razu.
    if(typed){r.vildaPersistFlushNow?.({force:true});r.vildaSession?.saveNow?.({force:true})}
    return true;
  }catch(error){l("vilda_data_import_export:release-empty-growth-conflict",error);return false}
}
// Wybór pacjenta, który czeka na odpowiedź. Szybka ścieżka i „Wyczyść” go nie mają.
function waitingPatientLoad(){
  const token=latestAcceptedPatientLoad?.token;
  return token&&isAcceptedPatientLoadCurrent(token)?token:null;
}
// "refused": dane zostały; "discarded": usunięte, ale wybór trzeba powtórzyć;
// "done": można dokończyć czynność.
function discardGrowthConflict(clearForm,waiting=waitingPatientLoad()){
  if(typeof clearForm!=="function"||!growthConflict()||r.VildaGrowthMode?.pending?.()!==false||isSaveUserDataPending()
    ||waiting&&!isAcceptedPatientLoadCurrent(waiting))return "refused";
  let cleared=true;
  try{clearForm()}catch(error){cleared=false;l("vilda_data_import_export:discard-growth-conflict",error)}
  if(growthConflict())return "refused";
  if(!cleared||mainSessionPatientId()!==null||mainSessionPanelIsStale())return "discarded";
  return !waiting||adoptAcceptedPatientLoadAfterClear(acceptedPatientLoads.get(waiting))?"done":"discarded";
}
function isAcceptedPatientLoadCurrent(token){
  const load=acceptedPatientLoads.get(token);
  return !!(load&&load.phase==="captured"&&acceptedPatientLoadContextCurrent(load,false));
}
function beginAcceptedPatientLoadApply(payload){
  const load=activeAcceptedPatientLoad;
  if(!load||load.payload!==payload)return null;
  if(load.phase!=="captured"||load.serial!==acceptedPatientLoadSerial||load.scope.generation!==saveScopeGeneration
    ||vildaApplyLoadedDataSequence!==load.scope.applySequence+1||!load.panel.beginAcceptedLoadAuthority(load.authority))return false;
  // Szkic Klirensu jest czytany także niezależnie po F5. Po zatwierdzeniu
  // zmiany osoby usuń poprzedni pomiar przed publikacją nowego wyboru.
  // Do czyszczenia pól wspólnych wystarczą ich nazwy.
  const adapter=load.adapter;
  if((load.scope.patientId!==load.target||mainSessionOwnerConflict)&&adapter?.clearClcrSession){
    try{
      const previous=adapter.readClcrSession({fieldsOnly:true});
      if(previous&&(!adapter.clearClcrSession()||adapter.readClcrSession({fieldsOnly:true})))return false;
      load.renalSwitch={previous,next:null};
    }catch{return false}
  }
  load.phase="applying";pendingAcceptedPatientLoad=load;beginPatientLoadPresentation(load);return load;
}
function prepareAcceptedPatientLoadCarry(current,load){
  try{
    if(!load||!load.nativeApplied||!load.source||!acceptedPatientLoadContextCurrent(load,true))return false;
    const projected=projectCurrentOwnedFields(de(current),load.source);
    if(pendingIncomingMainSessionCarry?.newVisit)forgetStrategy(projected);
    if(!acceptedPatientLoadContextCurrent(load,true))return false;
    Object.keys(current).forEach(function(key){delete current[key]});Object.assign(current,projected);return true;
  }catch(_){return false}
}
// Tylko wybór z bazy. Przed zastosowaniem danych zwiąż nową wizytę ze źródłem.
// Po F5 nie wolno wyznaczać wersji wyjściowej z późniejszego stanu kartoteki.
async function prepareStandaloneClcrMeasurement(load,record){
  const current=()=>isAcceptedPatientLoadCurrent(load.token)&&standaloneClcr();
  if(!current()||load.measurement)return false;
  const patientId=load.target,row=record?.snapshots?.[0],profile=record?.profile;
  try{
    const vault=load.scope.vault,payload=row?.payload;
    if(record?.patientId!==patientId||payload?.visit?.patientId!==patientId||!payload.visit.visitId||
       payload._vildaVisitDraft||payload._visitCorrection?.alternatives?.length||
       !row.snapshotId||!profile?.revisionId||!["ready","legacy"].includes(profile.status)||
       !profile.data?.user)throw new Error();
    const visit=r.VildaVisitContext.create({patientId});
    const draft=r.VildaVisitContext.profileDraft(de(activeGrowthPayload(payload)),profile.data);
    const source={snapshotId:row.snapshotId,rev:row.rev||0,updatedAtISO:row.updatedAtISO||row.savedAtISO,
      profileRevisionId:profile.revisionId,contentDigest:await vault.visitContentDigest(payload)};
    if(!current())return false;
    const sealed=await vault.encryptPayloadForCurrentUser({purpose:"clcr-first-visit-v1",visit,source});
    if(!current())return false;
    load.measurement={visit,sealed,payload,draft};
    return true;
  }catch(_){
    if(current())warnMainSession("Nie można potwierdzić wersji wizyty. Sprawdź kartę pacjenta w Gabinecie.");
    return false;
  }
}
function committedClcrVisit(visit){
  const saved=committedSaveWitness;
  return saved&&saveReceiptScopeCurrent(saved.scope,saved)&&sameIdentifiedVisit(visit,JSON.parse(saved.payloadJSON).visit);
}
async function bindFirstClcrSave(sealed,visit,scope,authority,options){
  const patientId=scope.patientId,visitId=visit?.visitId;
  const isCurrent=()=>saveReceiptScopeCurrent(scope)&&mainSessionWriteAuthorityCurrent(authority)&&
    sameIdentifiedVisit(visit,r.VildaVisitContext.capture(null,{patientId,readOnly:true}));
  const proof=await scope.vault.decryptPayloadForCurrentUser(sealed.iv,sealed.data);
  if(proof?.purpose!=="clcr-first-visit-v1"||!proof.source?.snapshotId||!proof.source.contentDigest||!proof.source.profileRevisionId||
     patientId!==options.patientId||visit?.patientId!==patientId||!sameIdentifiedVisit(visit,proof.visit)||
     ["origin","createdAtISO","clinicalDateISO"].some(key=>proof.visit[key]!==visit[key])||!isCurrent())
    throw new Error("Nie można potwierdzić wersji wizyty. Sprawdź kartę pacjenta w Gabinecie.");
  options.zrodloWizyty=proof.source;
  options.firstVisit={patientId,visitId,isCurrent,clcrSnapshotId:proof.source.snapshotId};
}
function finalizeAcceptedPatientLoadCarry(load){
  try{
    if(!acceptedPatientLoadContextCurrent(load,true)||!load.writtenJSON)return false;
    if(JSON.stringify(load.adapter.readMainSession())!==load.writtenJSON||!acceptedPatientLoadContextCurrent(load,true))return false;
    const authority=captureMainSessionWriteAuthority(),scope=captureSaveReceiptScope(r.VildaVault,vildaApplyLoadedDataSequence);
    if(!acceptedPatientLoadContextCurrent(load,true))return false;
    const payload=JSON.parse(load.writtenJSON);
    if(load.measurement&&(!sameIdentifiedVisit(payload.visit,load.measurement.visit)||payload._vildaVisitDraft||
      !payload._vildaClcrSource||payload._vildaClcrSource.iv!==load.measurement.sealed.iv||
      payload._vildaClcrSource.data!==load.measurement.sealed.data||
      !sameIdentifiedVisit(payload.visit,r.VildaVisitContext.capture(null,{patientId:load.target,readOnly:true}))))return false;
    rememberNativeSaveCarry(payload,load.adapter,authority,scope);
    if(nativeSaveCarryWitness&&pendingAcceptedPatientLoad===load){
      // Także po odroczonym zapisie. Samo zdarzenie wczytania nie potwierdza
      // ani wyboru pacjenta, ani odczytu kopii nowej wizyty z pamięci karty.
      if(load.measurement&&load.retireEncounter&&load.serial===acceptedPatientLoadSerial&&
         scope.patientId===load.target&&load.phase==="completed"&&standaloneClcr())load.retireEncounter();
      pendingAcceptedPatientLoad=null;
    }
    return !!nativeSaveCarryWitness;
  }catch(_){return false}
}
function runAcceptedPatientLoad(token,payload,callbacks){
  const load=acceptedPatientLoads.get(token),calls=callbacks||{};
  if(!isAcceptedPatientLoadCurrent(token)||!payload||typeof payload!=="object"||typeof calls.apply!=="function")return false;
  if(conflictsWithPatient(payload,load.target))return false;
  if(load.measurement&&(load.measurement.payload!==payload||!standaloneClcr()))return false;
  if(growthPending())return false;
  payload=activeGrowthPayload(load.measurement?load.measurement.draft:payload);
  if(typeof calls.publish!=="function"&&load.scope.patientId!==load.target)return false;
  const previous=activeAcceptedPatientLoad;load.payload=payload;activeAcceptedPatientLoad=load;
  let presentationSucceeded=false;
  try{
    calls.apply(payload);
    if(!load.nativeApplied||!acceptedPatientLoadContextCurrent(load,true))return false;
    if(typeof calls.publish==="function"){
      if(!load.panel.publishAcceptedLoadAuthority(load.authority))return false;
      const presentation=patientLoadPresentation;
      if(presentation&&presentation.load===load)presentation.publishing=true;
      try{calls.publish(Object.freeze({acceptedLoadAuthority:load.authority}))}
      finally{if(presentation)presentation.publishing=false}
      if(!load.panel.completeAcceptedLoadAuthority(load.authority,false))return false;
    }else if(!load.panel.completeAcceptedLoadAuthority(load.authority,true))return false;
    load.phase="completed";
    if(!acceptedPatientLoadContextCurrent(load,true))return false;
    if(load.measurement){
      // Wynik pozostaje podglądem. Pierwszy zapis nie może poprawić wizyty źródłowej.
      if(load.serial!==acceptedPatientLoadSerial||mainSessionPatientId()!==load.target||load.writtenJSON||
         !sameIdentifiedVisit(load.measurement.visit,r.VildaVisitContext.load(load.measurement)))return false;
    }
    if(!continueAcceptedGrowthHistoryRestore(load))return false;
    // Podczas wczytywania formularza sesja mogła jeszcze wskazywać poprzednią
    // osobę. Dopiero potwierdzone wczytanie pozwala przekazać nowy pomiar.
    if(load.renalSwitch?.next){
      if(mainSessionPatientId()!==load.target||!load.adapter.writeClcrSession(load.renalSwitch.next)||
         !acceptedPatientLoadContextCurrent(load,true))return false;
    }
    // The native publication may assign the intended PID. The original opaque
    // operation proves that transition before a current writer is captured.
    if(!finalizeAcceptedPatientLoadCarry(load)){
      Gp_a(load.writeOptions||{},load);
      if(!finalizeAcceptedPatientLoadCarry(load)&&pendingAcceptedPatientLoad===load&&
        acceptedPatientLoadContextCurrent(load,true)&&(load.writtenJSON||currentDraftFailure())){
        // A delayed write in the explicit Clear window still owns its retry.
        // A rejected write or a disagreeing read-back is not a successful load.
        markUnconfirmedMainSessionWrite(captureMainSessionWriteAuthority());
        return false;
      }
    }
    return presentationSucceeded=acceptedPatientLoadContextCurrent(load,true);
  }catch(error){l("vilda_data_import_export:accepted-patient-load",error);return false}
  finally{activeAcceptedPatientLoad=previous;if(load.phase!=="completed")load.phase="failed";
    if(patientLoadPresentation&&patientLoadPresentation.load===load){
      if(!presentationSucceeded)retirePatientLoadPresentation(patientLoadPresentation);else notifyPatientLoadPresentation();
    }
  }
}
function captureNativeRestoreCarrySource(adapter){
  try{
    const authority=captureMainSessionWriteAuthority(),scope=captureSaveReceiptScope(r.VildaVault,vildaApplyLoadedDataSequence);
    if(!mainSessionWriteAuthorityCurrent(authority)||!saveReceiptScopeCurrent(scope))return null;
    const parent=r.parent||null,candidate=parent&&parent!==r&&parent.VildaShell;
    const shell=candidate&&typeof candidate.captureSessionWriter==="function"&&typeof candidate.isSessionWriterCurrent==="function"?candidate:null;
    const activation=shell?shell.captureSessionWriter(r):null;if(shell&&!activation)return null;
    return {adapter:adapter,authority:authority,scope:scope,parent:parent,document:r.document,
      shell:shell,activation:activation,owner:null,payloadJSON:null};
  }catch(_){return null}
}
function nativeRestoreCarrySourceCurrent(source,owner){
  try{
    if(!source||Z()!==source.adapter||r.document!==source.document||(r.parent||null)!==source.parent
      ||r.VildaPanelPacjent!==source.authority.panel||mainSessionPanelIsStale())return false;
    const scope=source.scope,vault=r.VildaVault,user=vault&&vault.getCurrentUser();
    if(vault!==scope.vault||!vault.isUnlocked()||!user||user.userId!==scope.ownerId||mainSessionPatientId()!==scope.patientId)return false;
    vault.assertSyncOperationSession(scope.token);
    if(source.shell&&(source.parent.VildaShell!==source.shell||!source.shell.isSessionWriterCurrent(source.activation,r)))return false;
    if(!owner)return mainSessionWriteAuthorityCurrent(source.authority)&&saveReceiptScopeCurrent(scope);
    if(source.authority.scoped&&(typeof source.authority.panel.isWriteAuthorityCurrentAfterSessionApply!=="function"
      ||!source.authority.panel.isWriteAuthorityCurrentAfterSessionApply(source.authority.ticket)))return false;
    return source.owner===owner&&mainSessionRestoreOwner===owner
      &&saveScopeGeneration===scope.generation+1&&vildaApplyLoadedDataSequence===scope.applySequence+1;
  }catch(_){return false}
}
function rememberAcceptedMainRestoreCarry(owner){
  const source=owner&&(owner.nativeCarrySource||owner.nativeNormalizedCarrySource);
  try{
    if(!owner.outcome||owner.outcome.ready!==true||!source||!nativeRestoreCarrySourceCurrent(source,owner))return;
    if(JSON.stringify(source.adapter.readMainSession())!==source.payloadJSON||!nativeRestoreCarrySourceCurrent(source,owner))return;
    const authority=captureMainSessionWriteAuthority(),scope=captureSaveReceiptScope(r.VildaVault,vildaApplyLoadedDataSequence);
    if(!nativeRestoreCarrySourceCurrent(source,owner))return;
    rememberNativeSaveCarry(JSON.parse(source.payloadJSON),source.adapter,authority,scope);
    if(nativeSaveCarryWitness){
      nativeSaveCarryWitness.kind=source.appliedPayloadJSON?"accepted-normalized-main-restore":"accepted-main-restore";
      // The raw buffer stays the ownership fence. Only this operation's actual
      // accepted source supplies restored fields; no successful write is implied.
      if(source.appliedPayloadJSON)nativeSaveCarryWitness.appliedPayloadJSON=source.appliedPayloadJSON;
      // Powrót do Startu może odtworzyć ten sam formularz bez kartoteki.
      // Zapamiętaj wyłącznie potwierdzone odtworzenie w tej samej powłoce.
      if(source.scope.patientId===null&&scope.patientId===null&&source.shell?.getPatientContextToken){
        const applied=JSON.parse(source.appliedPayloadJSON||source.payloadJSON);
        if(applied.clcr&&!conflictsWithPatient(applied,null)){
          anonymousClcrRestore=Object.freeze({applySequence:source.scope.applySequence,context:source.shell.getPatientContextToken()});
        }
      }
    }
  }catch(_){}
}
// The native reader can restore a consultation even before a pane can write.
// Keep its read-only clinical reference, separately from any permission to save.
function rememberRestoredVisitReference(owner,before,adapter){
  if(!before?.patientId||!owner.nativeAppliedPayloadJSON||mainSessionRestoreOwner!==owner||Z()!==adapter)return;
  const scope={...before,generation:before.generation+1,applySequence:before.applySequence+1};
  if(!saveReceiptScopeCurrent(scope))return;
  const {name,visit,user,clinical,perinatal,puberty,birth,advanced,_vildaVisitDraft}=JSON.parse(owner.nativeAppliedPayloadJSON);
  if(visit?.patientId!==scope.patientId||!visit.visitId)return;
  const {testicularVolume,familyDelayedPuberty,growthExclusion}=advanced||{};
  const reference={name,visit,user,clinical,perinatal,puberty,birth,_vildaVisitDraft,advanced:{testicularVolume,familyDelayedPuberty,growthExclusion}};
  restoredVisitReference={scope,visitId:visit.visitId,json:JSON.stringify(reference),applied:owner.nativeAppliedPayloadJSON};
}
function getRestoredVisitReference(patientId){
  const ref=restoredVisitReference;
  if(!patientId||ref?.scope.patientId!==patientId||!saveReceiptScopeCurrent(ref.scope))return null;
  const visit=r.VildaVisitContext?.capture(null,{patientId,readOnly:true});
  return visit?.visitId===ref.visitId?JSON.parse(ref.json):null;
}
// A reload may restore Start while Lab is visible. Only return the immutable
// native reader's accepted payload. The encounter separately verifies its
// encrypted tab intent and the original vault revision before using this copy.
function restoredLabVisitDraft(patientId,visitId){
  const ref=restoredVisitReference;
  if(!ref||ref.visitId!==visitId||!getRestoredVisitReference(patientId))return null;
  return () => {
    if(restoredVisitReference!==ref||!getRestoredVisitReference(patientId))return null;
    const payload=JSON.parse(ref.applied);
    delete payload._vildaVisitDraft;
    return payload;
  };
}
// The outgoing form must still match the original native write. Compare
// detached captures only. DocPro has no PAL or diet controls of its own.
function confirmedDraftFields(route,saved,adapter,shell,receiver){
  const live=Ee(Ce,CURRENT_USER_READONLY_CAPTURE);
  if(JSON.stringify(live.visit)!==JSON.stringify(saved.visit))return false;
  if(route==="klirens"){
    if(!isRenalDraftForm(live,saved)||!live.clcr||!saved.clcr)return false;
    // Only the fresh read has a new timestamp. The two stored copies,
    // including their original timestamps, must remain byte-for-byte equal.
    const current=de(live);
    delete current.clcr.savedAtISO;
    return keptRenalFieldsMatch(current,saved,adapter);
  }
  if(saved.clcr!=null){
    // Klirens compares its own copy itself, in keptRenalSpecimenMatches. It may have
    // stored its still empty form again by now, and only its controls show that the
    // form is empty.
    const renal=receiver==="klirens"?saved.clcr:adapter.readClcrSession();
    if(!renal||JSON.stringify(renal)!==JSON.stringify(saved.clcr))return false;
    if(live.clcr===null)live.clcr=renal;
  }
  // An infant has no PAL on Start and none in the draft.
  if(route==="start"&&f("intakePal"))for(const [path,ids] of MAIN_SESSION_DOM_FIELDS){
    // DocPro controls that Start lacks stay in the draft and read as blank here.
    if(ids.some(id=>f(id)))continue;
    const keys=path.split("."),last=keys.pop(),parent=form=>keys.reduce((node,key)=>node?.[key],form),here=parent(live),kept=parent(saved);
    if(here&&kept&&here[last]==null)here[last]=kept[last];
  }
  if(route==="start")return !!f("intakePal")&&f("intakePal").value===(saved.intake?.pal??"")&&sameKeptVisitForm(live,saved,null);
  if(route!=="docpro"||f("intakePal")||f("palFactor")||f("dietLevel"))return false;
  const expected=de(saved);
  expected.intake.pal=expected.plan.palFactor=expected.plan.dietLevel=null;
  // Nor an intake table: the draft keeps its rows, checked by the projection below.
  if(!live.intake?.history?.length)expected.intake.history=live.intake?.history;
  // Check raw facts before projecting fields absent on this page. The
  // projection alone could conceal a change to a non-owning control.
  return sameKeptVisitForm(live,expected,shell)&&sameKeptVisitForm(projectCurrentOwnedFields(de(live),saved),saved,null);
}
// Compare against the actual confirmed write, never an ambient snapshot.
// Only the shell can validate the retired document and its successor.
function confirmedDraftSource(payloadJSON,ownerId,receiver){
  try{
    const witness=nativeSaveCarryWitness,authority=witness?.authority,scope=witness?.scope;
    if(witness?.kind!=="successful-main-write"||witness.payloadJSON!==payloadJSON||witness.adapter!==Z()
      ||!ownerId||scope.ownerId!==ownerId||scope.patientId!==null||!saveReceiptScopeCurrent(scope)
      ||!authority.scoped||authority.panel!==r.VildaPanelPacjent||failedMainSessionWrite||pendingAcceptedPatientLoad)return null;
    const saved=JSON.parse(payloadJSON),visit=r.VildaVisitContext.capture(null,{patientId:null,readOnly:true});
    const writer=authority.panel.previousAnonymousDraftSource(authority.ticket);
    if(!writer||!visit?.visitId||visit.patientId!==null||visit.origin!=="explicit"||JSON.stringify(visit)!==JSON.stringify(saved.visit)
      ||Bwczytany0()||!confirmedDraftFields(writer.route,saved,witness.adapter,authority.ticket.shell,receiver)
      ||JSON.stringify(witness.adapter.readMainSession({strict:true}))!==payloadJSON)return null;
    return nativeSaveCarryWitness===witness&&witness.adapter===Z()&&authority.panel===r.VildaPanelPacjent
      &&saveReceiptScopeCurrent(scope)&&!failedMainSessionWrite&&!pendingAcceptedPatientLoad&&!Bwczytany0()
      &&JSON.stringify(r.VildaVisitContext.capture(null,{patientId:null,readOnly:true}))===JSON.stringify(saved.visit)
      &&authority.panel.previousAnonymousDraftSource(authority.ticket)===writer?writer:null;
  }catch{return null}
}
function nativeSaveCarryCurrent(witness,scope,adapter){
  return !!(witness&&witness===nativeSaveCarryWitness&&witness.adapter===adapter
    &&saveReceiptScopeCurrent(scope)&&saveReceiptScopeCurrent(witness.scope)
    &&mainSessionWriteAuthorityCurrent(witness.authority,true));
}
// Only the actual queued Vault rejection can continue its own X -> null PID
// cleanup. It preserves the proven current carrier, never the redirect target.
function captureOwnRejectedSaveCarry(error,rejection,scope,authority){
  try{
    const witness=nativeSaveCarryWitness,adapter=Z(),panel=authority&&authority.panel;
    if(!rejection||rejection.error!==error||!error.patientId||error.patientId!==rejection.patientId
      ||error.patientId!==scope.patientId||!mainSessionWriteAuthorityCurrent(authority)
      ||!nativeSaveCarryCurrent(witness,scope,adapter)||!authority.scoped
      ||!panel||typeof panel.completeOwnFailedSaveReset!=="function")return null;
    if(JSON.stringify(adapter.readMainSession())!==witness.payloadJSON
      ||!nativeSaveCarryCurrent(witness,scope,adapter)||!mainSessionWriteAuthorityCurrent(authority)||Z()!==adapter)return null;
    return {witness:witness,scope:scope,authority:authority,adapter:adapter,document:r.document,parent:r.parent||null};
  }catch(_){return null}
}
function continueOwnRejectedSaveCarry(proof,clcrCarrier){
  try{
    if(!proof)return;
    const scope=Object.assign({},proof.scope,{patientId:null}),witness=proof.witness;
    const current=function(){return mainSessionPatientId()===null&&r.document===proof.document
      &&(r.parent||null)===proof.parent&&Z()===proof.adapter&&r.VildaPanelPacjent===proof.authority.panel
      &&nativeSaveCarryWitness===witness&&saveReceiptScopeCurrent(scope)};
    if(!current()||JSON.stringify(proof.adapter.readMainSession())!==witness.payloadJSON||!current())return;
    if(!proof.authority.panel.completeOwnFailedSaveReset(proof.authority.ticket,proof.scope.patientId))return;
    if(!current()||JSON.stringify(proof.adapter.readMainSession())!==witness.payloadJSON||!current())return;
    const authority=captureMainSessionWriteAuthority();
    rememberNativeSaveCarry(JSON.parse(witness.payloadJSON),proof.adapter,authority,scope);
    if(nativeSaveCarryWitness){nativeSaveCarryWitness.kind=witness.kind;
      if(witness.appliedPayloadJSON)nativeSaveCarryWitness.appliedPayloadJSON=witness.appliedPayloadJSON;
      // The vault just rejected this exact chart. Detach this form once,
      // never a different visit selected while the rejected save was pending.
      const prior=witness.workingVisit||JSON.parse(witness.appliedPayloadJSON||witness.payloadJSON).visit;
      const active=r.VildaVisitContext?.capture(null,{patientId:proof.scope.patientId,readOnly:true});
      if(active&&active.patientId===Bzu_odm?.x&&Bzu_odm.lld===r.lastLoadedData&&
         (sameIdentifiedVisit(prior,active)||r.VildaVisitContext.continuesVisit?.(prior,active)===true)){
        const detached=r.VildaVisitContext.beginNew({patientId:null,clinicalDateISO:active.clinicalDateISO});
        Bzu_odm.detachedVisitId=detached.visitId;
        nativeSaveCarryWitness.workingVisit=detached;
        // A13: zapamiętaj tylko odpięcie dokładnie tej wizyty, której
        // potwierdzenie sprawdzono przed odrzuconym zapisem do X.
        if(clcrCarrier===witness.payloadJSON&&sameIdentifiedVisit(prior,active))Bzu_odm.clcrWitness=nativeSaveCarryWitness;
      }
    }
  }catch(_){}
}
function conflictsWithPatient(payload,patientId){
  return !!(payload?.patientId&&payload.patientId!==patientId||payload?.visit?.patientId&&payload.visit.patientId!==patientId);
}
// A reactivated document may publish a fresh draft under its new panel
// ticket. Its former ticket cannot authorize Save, nor can a different
// account or key session authorize that publication.
function draftAccountCurrent(witness,scope,adapter){
  try{
    if(!witness||witness.adapter!==adapter||!saveReceiptScopeCurrent(scope)||
      witness.scope.vault!==scope.vault||witness.scope.ownerId!==scope.ownerId)return false;
    scope.vault.assertSyncOperationSession(witness.scope.token);
    return true;
  }catch(_){return false}
}
// A partial form cannot select an older draft by name. A new measurement
// continues only the visit that was open at beginNew(). The first Save can
// bind a previously anonymous visit only through its own committed receipt.
function canContinueDraft(current,base,patientId,witness){
  const before=witness?.workingVisit||base?.visit,after=current?.visit;
  if(Bzu_odm?.detachedVisitId&&Bzu_odm.lld===r.lastLoadedData&&
    (after?.visitId!==Bzu_odm.detachedVisitId||patientId||after.patientId||!compatibleMainSessionIdentity(current,base,false)))return false;
  if(!before?.visitId)return !conflictsWithPatient(base,patientId);
  if(!after?.visitId)return false;
  if(before.patientId===after.patientId&&before.patientId===patientId&&
    !conflictsWithPatient(base,base.visit?.patientId)&&!conflictsWithPatient(current,patientId)){
    return before.visitId===after.visitId||r.VildaVisitContext?.continuesVisit?.(before,after)===true;
  }
  const receipt=committedSaveWitness;
  return !!(!before.patientId&&after.patientId&&before.visitId===after.visitId&&receipt&&
    receipt.sourcePatientId===null&&receipt.patientId===after.patientId&&saveReceiptScopeCurrent(receipt.scope,receipt)&&
    sameIdentifiedVisit(JSON.parse(receipt.payloadJSON).visit,after));
}
function prepareNativeSaveCarry(current,scope,mainWriteFence){
  try{
    const adapter=Z(),witness=nativeSaveCarryWitness;
    const currentBeforeRead=nativeSaveCarryCurrent(witness,scope,adapter);
    if(witness&&!currentBeforeRead&&!draftAccountCurrent(witness,scope,adapter))return false;
    const base=adapter&&typeof adapter.readMainSession==="function"?adapter.readMainSession():null;
    if(currentBeforeRead&&nativeSaveCarryCurrent(witness,scope,adapter)&&JSON.stringify(base)===witness.payloadJSON){
      const accepted=witness.kind==="accepted-normalized-main-restore"?JSON.parse(witness.appliedPayloadJSON):base;
      if(!canContinueDraft(current,accepted,scope.patientId,witness))return false;
      const projected=projectCurrentOwnedFields(de(current),accepted);
      if(!nativeSaveCarryCurrent(witness,scope,adapter))return false;
      // An adapter read/merge must not silently exchange the carrier underneath
      // the proof, including a same-PID draft from a different visit.
      if(JSON.stringify(adapter.readMainSession())!==witness.payloadJSON)return false;
      if(!nativeSaveCarryCurrent(witness,scope,adapter))return false;
      Object.keys(current).forEach(function(key){delete current[key]});
      Object.assign(current,projected);if(mainWriteFence)Object.assign(mainWriteFence,{adapter:adapter,witness:witness,payloadJSON:witness.payloadJSON});return true;
    }
    // A retained anonymous visit is not a blank form. Even a replacement
    // with identical visible fields cannot stand in for its original copy.
    if(witness?.kind==="accepted-kept-visit")return false;
    // A fresh form may have nothing to carry. Existing unrendered data must
    // never turn into null/[] merely because its proof is missing or stale.
    // These candidates can only refuse a write, never supply values to it.
    const candidates=[base,r.lastLoadedData];
    for(const candidate of candidates){
      if(!candidate||typeof candidate!=="object"||Array.isArray(candidate))continue;
      const projected=projectCurrentOwnedFields(de(current),candidate);
      if(JSON.stringify(projected)!==JSON.stringify(current))return false;
    }
    const currentScope=saveReceiptScopeCurrent(scope);
    if(currentScope&&mainWriteFence)Object.assign(mainWriteFence,{adapter:adapter,witness:null,payloadJSON:JSON.stringify(base)});
    return currentScope;
  }catch(_){return false}
}
function nativeMainCarryFenceCurrent(fence,scope,adapter){
  try{
    if(fence.adapter!==adapter||Z()!==adapter||!saveReceiptScopeCurrent(scope)||fence.witness&&!nativeSaveCarryCurrent(fence.witness,scope,adapter))return false;
    const unchanged=JSON.stringify(adapter.readMainSession())===fence.payloadJSON;
    if(fence.renalJSON&&JSON.stringify(adapter.readClcrSession())!==fence.renalJSON)return false;
    return unchanged&&Z()===adapter&&saveReceiptScopeCurrent(scope)&&(!fence.witness||nativeSaveCarryCurrent(fence.witness,scope,adapter));
  }catch(_){return false}
}
function continueNativeWriterAfterOwnSave(scope,result,authority,fence){
  try{
    const committed=committedSaveWitness,panel=authority&&authority.panel;
    if(!scope||scope.patientId!==null||!committed||committed.scope!==scope||
      committed.patientId!==result.patientId||committed.snapshotId!==result.snapshotId||
      !authority.scoped||!panel||typeof panel.completeOwnSaveAuthority!=="function"||
      !mainSessionWriteAuthorityCurrent(authority)||!nativeMainCarryFenceCurrent(fence,scope,fence.adapter))return false;
    return panel.completeOwnSaveAuthority(authority.ticket,result);
  }catch(_){return false}
}
function adoptNativeSaveCarryAfterOwnSave(scope,result){
  const witness=nativeSaveCarryWitness;
  try{
    if(!witness||!saveReceiptScopeCurrent(scope,result)||!saveReceiptScopeCurrent(witness.scope,result)
      ||!mainSessionWriteAuthorityCurrent(witness.authority,true))return;
    const nextScope=captureSaveReceiptScope(r.VildaVault,vildaApplyLoadedDataSequence);
    if(nextScope&&saveReceiptScopeCurrent(nextScope)){
      witness.scope=nextScope;
      // Several explicit saves may finish before the debounced draft write.
      // Keep the first verified binding with that exact draft until replaced.
      const receipt=committedSaveWitness;
      if(scope.patientId===null&&receipt?.scope===scope&&receipt.patientId===nextScope.patientId){
        const prior=witness.workingVisit||JSON.parse(witness.appliedPayloadJSON||witness.payloadJSON).visit;
        const saved=JSON.parse(receipt.payloadJSON).visit;
        if(!prior?.patientId&&prior?.visitId&&prior.visitId===saved?.visitId&&saved.patientId===nextScope.patientId)
          witness.workingVisit=saved;
      }
    }
  }catch(_){}
}
// The vault supplies its exact encrypted plaintext, bound to the real result
// object and current key session. No history read or later DOM/session overlay.
function rememberCommittedSave(scope,result,operationSequence){
  committedSaveWitness=null;
  try{
    if(!saveReceiptScopeCurrent(scope,result)||operationSequence!==latestCommittedSaveSequence||
      !result||typeof result.patientId!=="string"||!result.patientId||
      typeof result.snapshotId!=="string"||!result.snapshotId||
      typeof scope.vault.getCommittedSavePayload!=="function")return null;
    const payload=scope.vault.getCommittedSavePayload(result);
    if(!acceptsGrowthWrite(payload))return null;
    if(!payload||typeof payload!=="object"||Array.isArray(payload))return null;
    const payloadJSON=JSON.stringify(payload);
    if(!saveReceiptScopeCurrent(scope,result)||operationSequence!==latestCommittedSaveSequence)return null;
    committedSaveWitness=Object.freeze({scope:scope,patientId:result.patientId,snapshotId:result.snapshotId,
      applySequence:scope.applySequence,sourcePatientId:scope.patientId,payloadJSON:payloadJSON,committedSource:payload});
    return committedSaveWitness;
  }catch(_){return null}
}
function getCommittedSaveWitness(selector){
  try{
    const witness=committedSaveWitness;
    if(!witness||!selector||selector.patientId!==witness.patientId||selector.snapshotId!==witness.snapshotId||
      selector.applySequence!==witness.applySequence||!saveReceiptScopeCurrent(witness.scope,witness))return null;
    const result={patientId:witness.patientId,snapshotId:witness.snapshotId,applySequence:witness.applySequence,
      sourcePatientId:witness.sourcePatientId,payload:JSON.parse(witness.payloadJSON)};
    if(anonymousClcrRestore&&witness.sourcePatientId===null&&result.payload.clcr&&
       witness.applySequence===anonymousClcrRestore.applySequence+1)result.anonymousClcrRestore=anonymousClcrRestore;
    return result;
  }catch(_){return null}
}
// Missing PAL controls cannot express an edit. Only a default actually
// synthesized by this page may explain nulls in its own exact committed save.
// The supplied model is the caller's already detached readonly capture; this
// getter neither captures again nor reads/writes persistence or clinical data.
function getOwnSaveAutomaticPalComparison(current){
  try{
    const witness=committedSaveWitness,proof=automaticMainSessionPalProof;
    if(!witness||!proof||!current||f("palFactor")||f("intakePal")||
      proof.sequence!==witness.applySequence||proof.sequence!==vildaApplyLoadedDataSequence||
      !saveReceiptScopeCurrent(witness.scope,witness)||!saveReceiptScopeCurrent(proof.scope,witness)||
      r.__vildaPlanPalTouched===true||r.__vildaIntakePalTouched===true)return null;
    const payload=JSON.parse(witness.payloadJSON),plan=payload.plan,intake=payload.intake;
    const currentPlan=current.plan,currentIntake=current.intake;
    if(!plan||!intake||plan.palFactor!==null||intake.pal!==null||plan.palWybrany===true||
      !currentPlan||!currentIntake||currentPlan.palWybrany===true||
      currentPlan.palFactor!==proof.planPal||currentIntake.pal!==proof.intakePal||
      Gt_tozsamosc(current)!==proof.identity||Gt_tozsamosc(payload)!==proof.identity||
      (current.user&&current.user.dobISO||null)!==proof.dob||
      (payload.user&&payload.user.dobISO||null)!==proof.dob)return null;
    return {patientId:witness.patientId,payload:payload,planPal:proof.planPal,intakePal:proof.intakePal};
  }catch(_){return null}
}
// Only an explicitly edited GH calculation enters the native clinical draft.
// The calculator's own UI/session defaults and its treatment monitor are
// independent. Neither one is consulted when collecting a patient payload.
let visitGhRecord=null;
function sameIdentifiedVisit(left,right){
  return !!left?.visitId&&!!left.patientId&&left.visitId===right?.visitId&&left.patientId===right.patientId;
}
// P14b and A13 can add history that was never present in this editor.
// Publish only rows from our exact verified save before persisting the
// comparison base. The legacy in-memory fallback does not survive F5.
function mergeHistoryState(){
  const inputs=id=>Array.from(f(id)?.querySelectorAll?.("input,select,textarea")||[],
    field=>[field.value,field.checked]);
  if(!freeGrowth())return JSON.stringify([r.advancedGrowthData?.measurements,inputs("advMeasurements")]);
  return JSON.stringify([r.basicGrowthData?.measurements,r.advancedGrowthData?.measurements,
    inputs("basicGrowthMeasurements"),inputs("advMeasurements")]);
}
// Check the source while it is still current. commit() binds a previously
// unassigned visit to its new patient and would hide a changed visit ID.
function acceptedVisitCurrent(submitted,saved,scope,result,authority){
  try{
    return !!submitted.visitId&&(!scope.patientId||scope.patientId===result.patientId)&&
      saved.visit?.patientId===result.patientId&&saved.visit.visitId===submitted.visitId&&
      r.VildaVisitContext.capture(null,{patientId:scope.patientId,readOnly:true})?.visitId===submitted.visitId&&
      mainSessionWriteAuthorityCurrent(authority)&&mergeHistoryState()===submitted.history;
  }catch(_){return false}
}
// P-PARA-POMIARU (K13): with an accepted growth row the vault may have changed its copy in
// the intake history. It names that copy, so this only repeats the change in the open form;
// otherwise the next Save would submit the former values. A row that no longer shows the
// submitted values is the doctor's own change and stays.
// `view` is this window or, for DocPro, the open chart whose calculator it borrows.
function restoreAcceptedIntakeCopies(view,accepted){
  const facts=row=>JSON.stringify([row.uid||null,!!(row.ghId||row.ghSync),ze(row.ageMonths??row.months,row.ageYears),
    J(row.height),J(row.weight),row.dateISO||null]);
  const only=(items,source,read)=>{
    const same=items.filter(item=>{const row=read(item);return !!row&&facts(row)===facts(source)});
    return same.length===1?same[0]:null;
  };
  const nodes=selector=>Array.from(view.document?.querySelectorAll?.(selector)||[]);
  const table=selectors=>{
    const fields=row=>selectors.map(selector=>row.querySelector(selector));
    return {
      read(row){
        const d=row.dataset,own=fields(row),[years,months,height,weight]=own.map(field=>J(field?.value));
        return d.locked==="true"||!own.every(Boolean)?null:{uid:d.measurementUid,dateISO:d.measurementDate,ghId:d.ghId,ghSync:d.ghSync==="true",
          ageMonths:years===null&&months===null?null:12*(years||0)+(months||0),height,weight};
      },
      show(row,source){
        const own=fields(row),age=ze(source.ageMonths,source.ageYears);
        [Math.floor(age/12),age%12,source.height??"",source.weight??""].forEach((value,index)=>{own[index].value=value});
        if(source.dateISO)row.dataset.measurementDate=source.dateISO;
        else delete row.dataset.measurementDate;
        if(source.uid)row.dataset.measurementUid=source.uid;
      },
    };
  };
  const intake=table([".intake-ageY",".intake-ageM",".intake-ht",".intake-wt"]);
  const growth=table([".adv-age-years",".adv-age-months",".adv-height",".adv-weight"]);
  const mounted=!!view.document?.getElementById?.("intakeMeasurements"),history=Array.isArray(view.intakeHistory)?view.intakeHistory:[];
  const intakeRows=nodes("#intakeMeasurements .measure-row-intake");
  // This window has already rebuilt its growth table. The open chart still shows the former row.
  const growthRows=view===r?[]:nodes("#advMeasurements .measure-row");
  // The mounted table decides: the last calculation is empty while a new one is pending, and it
  // also lists today's measurement, which may equal the former values. Equal rows of that list
  // are interchangeable, so the first one still free stands for the copy.
  const taken=new Set(),former=source=>{
    const row=history.find(item=>item&&!taken.has(item)&&facts(item)===facts(source))||null;
    if(row)taken.add(row);
    return row;
  };
  // Find every row first: one accepted measurement can take the former values of another.
  const changes=accepted.filter(item=>item.kopia).map(({pomiar,kopia:{wiersz,przed,po}})=>({pomiar,po,
    was:former(przed),copy:only(intakeRows,przed,intake.read),growth:only(growthRows,wiersz,growth.read),
  })).filter(({was,copy})=>mounted?copy:was);
  for(const {pomiar,po,copy,growth:row} of changes){
    if(row&&!po)view.vildaReleaseGrowthHistoryCopy?.(row);
    if(row)growth.show(row,pomiar);
    if(copy&&po)intake.show(copy,po);
    else if(copy){copy.remove();view.updateIntakeRemoveButtons?.()}
  }
  if(changes.some(({was})=>was)){
    const next=new Map(changes.filter(({was})=>was).map(({was,po})=>[was,po?[de(po)]:[]]));
    view.intakeHistory=history.flatMap(row=>next.get(row)||[row])
      .sort((a,b)=>ze(a.ageMonths??a.months,a.ageYears)-ze(b.ageMonths??b.months,b.ageYears));
  }
  return ()=>{
    if(!changes.length||!mounted)return;
    view.debouncedIntakeCalc?.();
    view.vildaFlushPendingIntakeForVisit?.();
  };
}
// DocPro compares the borrowed calculator with the history it restored (docProIntakeForVisit).
function restoreAcceptedHomeIntake(saved,accepted){
  const writer=homeVisitWriter(),home=writer?.isCurrent()&&writer.home,visit=saved.visit;
  if(!home||!sameIdentifiedVisit(visit,home.VildaVisitContext?.capture(null,{patientId:visit?.patientId,readOnly:true})))return ()=>{};
  const ref=restoredVisitReference,applied=ref&&getRestoredVisitReference(visit.patientId)&&JSON.parse(ref.applied);
  if(applied?.intake){
    const base={intakeHistory:applied.intake.history};
    restoreAcceptedIntakeCopies(base,accepted);
    applied.intake.history=base.intakeHistory;
    restoredVisitReference={...ref,applied:JSON.stringify(applied)};
  }
  return restoreAcceptedIntakeCopies(home,accepted);
}
// P-WIEK-PO-ZMIANIE-DATY: a new date of birth moves the ages of the intake history that DocPro restored.
// The session can already hold this date with the former ages: a full date is saved before its entry is
// finished. The next write takes this page's list, not the stored one.
let recalculatedIntake=null;
function recalculateRestoredIntake(recalculate){
  recalculatedIntake=vildaApplyLoadedDataSequence;
  const applied=restoredVisitReference&&JSON.parse(restoredVisitReference.applied);
  if(!Array.isArray(applied?.intake?.history))return;
  applied.intake.history=recalculate(applied.intake.history);
  restoredVisitReference={...restoredVisitReference,applied:JSON.stringify(applied)};
}
// P-GH-PUNKT-DWA-URZADZENIA: accepted treatment points replace the list of the open form, as a save in the treatment
// monitor does. Otherwise the next save would submit the former dose again.
function restoreAcceptedGhPoints(points){
  const list=de(points);
  if(r.VildaGhPunkty?.zapisz){
    if(!r.VildaGhPunkty.zapisz(list,{blad:error=>l("vilda_data_import_export:accepted-gh-points",error)}).modul)return false;
  }else{
    // The clearance page has no treatment list of its own.
    if(!r.VildaPersistence?.writeModuleJSON?.("GH_THERAPY_POINTS",list,{force:true}))return false;
    r.ghTherapyPoints=list;
    r.document.dispatchEvent(new r.CustomEvent("vilda:therapy-points-changed",{detail:{source:"gh"}}));
  }
  r.refreshGHTherapyMonitor?.();
  return JSON.stringify(r.ghTherapyPoints)===JSON.stringify(points);
}
// P-PUNKTY-LECZENIA-DWA-URZADZENIA: the same for the obesity and bisphosphonate lists. Their monitors live in DocPro only.
const TREATMENT_LISTS={ghTherapyPoints:null,obesityTherapyPoints:["OBESITY_THERAPY_POINTS","obesityTherapyMonitorSetPoints"],
  bisphosTherapyPoints:["BISPHOS_THERAPY_POINTS","bisphosTherapyMonitorSetPoints"]};
const treatmentListsState=()=>Object.fromEntries(Object.keys(TREATMENT_LISTS).map(name=>[name,JSON.stringify(r[name]||[])]));
function restoreAcceptedTreatment(name,points){
  if(name==="ghTherapyPoints")return restoreAcceptedGhPoints(points);
  const [key,setter]=TREATMENT_LISTS[name],list=de(points),same=value=>JSON.stringify(value)===JSON.stringify(points);
  if(typeof r[setter]==="function")r[setter](list);
  else{
    if(!r.VildaPersistence?.writeModuleJSON?.(key,list,{force:true}))return false;
    r[name]=list;
    if(name==="obesityTherapyPoints")r.document.dispatchEvent(new r.CustomEvent("vilda:therapy-points-changed",{detail:{source:"obesity"}}));
  }
  return same(r[name])&&same(r.VildaPersistence?.readModuleJSON?.(key));
}
function restoreAcceptedMergeHistory(submitted,result,scope,authority){
  const receipt=committedSaveWitness;
  const current=()=>receipt&&receipt===committedSaveWitness&&receipt.scope===scope&&
    receipt.patientId===result.patientId&&receipt.snapshotId===result.snapshotId&&
    saveReceiptScopeCurrent(scope,result)&&mainSessionWriteAuthorityCurrent(authority)&&
    r.VildaVisitContext.capture(null,{patientId:result.patientId,readOnly:true})?.visitId===submitted.visitId;
  if(!current()||mergeHistoryState()!==submitted.history)return false;
  const saved=JSON.parse(receipt.payloadJSON);
  const target=new Set(result.przyjeteZBazy.map(item=>item.gdzie));
  const lists=Object.keys(TREATMENT_LISTS).filter(name=>target.delete(name)),now=treatmentListsState();
  if(lists.some(name=>!Array.isArray(saved[name])||now[name]!==submitted.points[name]))return false;
  const restoreLists=()=>lists.every(name=>restoreAcceptedTreatment(name,saved[name]));
  if(lists.length&&!target.size)return restoreLists()&&current();
  const owner=beginGrowthHistoryRestore(saved);
  let restored,recalculate=[];
  try{
    for(const section of target){
      if(!current()||section!=="advanced"&&!(freeGrowth()&&section==="growthBasic"))return false;
      const rows=saved[section]?.data?.measurements;
      if(!Array.isArray(rows))return false;
      const basic=section==="growthBasic",name=basic?"basicGrowthData":"advancedGrowthData";
      const data={...r[name],measurements:de(rows)};
      r[name]=data;
      const table=f(basic?"basicGrowthMeasurements":"advMeasurements");
      if(table){
        if(basic)r.vildaRehydrateBasicGrowthFromState({data,skipRecalc:true});
        else Ne({advancedGrowthData:data,skipRecalc:true,skipPairing:true});
        const manual=[...table.querySelectorAll('.measure-row:not([data-gh-sync="true"])')],count=rows.filter(row=>!row.ghSync).length;
        // P-SLAD-USUNIECIA: an accepted deletion can leave no measurement. The table then shows only a blank row.
        if(count||freeGrowth()?!rows.length||manual.length!==count:
           manual.some(row=>row.querySelector(".adv-height")?.value||row.querySelector(".adv-weight")?.value))return false;
      }
      if(!current()||JSON.stringify(r[name]?.measurements)!==JSON.stringify(rows))return false;
      // P-WIEK-KOSTNY-ODCZYT: the study of an accepted row went with it in the saved record.
      if(!basic)r.VildaBoneAge?.acceptLast?.(submitted.boneAge,saved.advanced.boneAgeContext);
    }
    if(r.VildaGrowthMode?.pro())
      recalculate=[restoreAcceptedIntakeCopies(r,result.przyjeteZBazy),restoreAcceptedHomeIntake(saved,result.przyjeteZBazy)];
  }finally{restored=commitGrowthHistoryRestore(owner)}
  // Only once both restored histories are paired again.
  recalculate.forEach(run=>run());
  return restored&&restoreLists()&&current();
}
// A partial page normally carries unmounted histories from the old draft.
// During this save's own publication the vault receipt is newer. Replace
// only the accepted lists, never another visit, editor or draft generation.
function carryAcceptedHistory(draft,authority){
  const pub=committedVisitPublication,accepted=pub?.acceptedHistory;
  if(!accepted){carrySavedStudyLists(draft,pub);return true}
  if(accepted.authority!==authority)return false;
  if(pub.scope!==committedSaveWitness?.scope||pub.result.snapshotId!==committedSaveWitness.snapshotId||
     !saveReceiptScopeCurrent(pub.scope,pub.result)||!sameIdentifiedVisit(draft.visit,pub.payload.visit))return false;
  for(const section of accepted.sections){
    if(section in TREATMENT_LISTS){draft[section]=de(pub.payload[section]);continue}
    if(section==="growthBasic"&&!freeGrowth())return false;
    if(f(section==="growthBasic"?"basicGrowthMeasurements":"advMeasurements"))continue;
    const data=pub.payload[section].data;
    draft[section]??={};
    draft[section].data={...draft[section].data,measurements:de(data.measurements)};
    // P-WIEK-KOSTNY-ODCZYT: and so does the study of an accepted row. This visit's own bone age stays.
    if(section==="advanced"&&!freeGrowth())carryAcceptedStudy(draft.advanced,pub.payload.advanced.boneAgeContext);
  }
  // The intake copies follow the accepted growth rows (P-PARA-POMIARU).
  const history=pub.payload.intake?.history;
  if(r.VildaGrowthMode?.pro()&&accepted.sections.has("advanced")&&!f("intakeMeasurements")&&Array.isArray(history))
    draft.intake={...draft.intake,history:de(history),estKcalPerDay:pub.payload.intake.estKcalPerDay??null};
  return true;
}
// P-WIEK-KOSTNY-ODCZYT: a page without the growth form publishes the visit from its old draft. The lists this save added
// to the record have to stay in it, or the visit's next save would drop them.
function carrySavedStudyLists(draft,pub){
  const saved=pub?.payload.advanced?.boneAgeContext,context=draft.advanced?.boneAgeContext;
  if(!saved?.undated||context?.version!==1||f("advBoneAge")||freeGrowth()||!sameIdentifiedVisit(draft.visit,pub.payload.visit)||
     pub.scope!==committedSaveWitness?.scope||!saveReceiptScopeCurrent(pub.scope,pub.result))return;
  for(const place of [draft.advanced,draft.advanced.data])if(place?.boneAgeContext)place.boneAgeContext={...place.boneAgeContext,undated:de(saved.undated)};
}
function carryAcceptedStudy(advanced,saved){
  if(saved?.version!==1||advanced.boneAgeContext?.version!==1)return;
  const context={...advanced.boneAgeContext,last:de(saved.last??null)},known=context.current||context.last;
  if(saved.undated)context.undated=de(saved.undated);else delete context.undated;
  advanced.boneAgeContext=context;
  Object.assign(advanced.data,{boneAgeContext:de(context),boneAgeMonths:known?Math.round(known.years*12):null});
}
function ownsGhVisit(record,visit){
  return !!record&&sameIdentifiedVisit(record.visit,visit)&&record.vault===r.VildaVault&&
    record.owner===r.VildaVault?.getCurrentUser?.()?.userId&&r.VildaVault?.isUnlocked?.();
}
// P-PRO-HISTORY: growth rows stored with the visit open in this form. From the
// age of 18 the form has no growth table, so a capture would store null instead.
// Bound to one visit, patient, account and vault, like the visit's GH calculation.
// `seen` lists the intake copies this form received: only a later difference is
// the doctor's correction. `removed` lists rows deleted with their own button.
let visitGrowth=null;
const growthPoint=row=>({months:ze(row.ageMonths??row.months,row.ageYears),height:J(row.height),weight:J(row.weight)});
const sameGrowthPoint=(a,b)=>a.months===b.months&&a.height===b.height&&a.weight===b.weight;
// Rows of older records have no UID. Only equal content makes them the same row.
const growthRowKey=row=>row.uid||JSON.stringify([growthPoint(row),J(row.boneAgeYears),row.arrowComment||""]);
const ghPointsById=points=>new Map((Array.isArray(points)?points:[]).filter(point=>point?.id!=null)
  .map(point=>[String(point.id),JSON.stringify(point)]));
function rowsByUid(rows){
  const index=new Map();
  for(const row of Array.isArray(rows)?rows:[]){
    const id=row?.uid;
    if(typeof id==="string"&&id.trim())index.set(id,[...index.get(id)||[],row]);
  }
  return index;
}
// Only an unambiguous UID identifies a copy. A GH point has its own owner.
function manualRowsByUid(rows){
  return new Map([...rowsByUid(rows)].map(([id,[row,...more]])=>[id,more.length||row.ghId||row.ghSync?null:row]));
}
function storedVisitGrowth(payload){
  const list=payload?.advanced?.data?.measurements;
  const rows=Array.isArray(list)?de(list).filter(row=>row&&typeof row==="object"):null;
  const copies=rowsByUid(payload?.intake?.history),seen=new Map();
  for(const [uid,row] of manualRowsByUid(rows)){
    const received=copies.get(uid)||[row];
    if(row&&!received.some(copy=>copy.ghId||copy.ghSync))seen.set(uid,received.map(growthPoint));
  }
  return {rows,seen,points:ghPointsById(payload?.ghTherapyPoints)};
}
// A load or F5 starts a new memory. The form's own save continues it with the
// exact committed rows, including those the vault added to a new visit.
function rememberVisitGrowth(payload,savedVisit){
  const visit=savedVisit||payload?.visit,owner=r.VildaVault?.getCurrentUser?.()?.userId,user=payload?.user||{};
  const prior=savedVisit&&ownsGhVisit(visitGrowth,visit)?visitGrowth:null;
  // An older record can hold the birth date only.
  const years=J(user.age)??r.VildaDobAge?.ageAtMeasurement?.(payload,user.dobISO)?.totalMonths/12;
  visitGrowth=visit?.visitId&&visit.patientId&&owner?{visit,owner,vault:r.VildaVault,
    adult:prior?prior.adult:years>=18,removed:prior?.removed||new Set(),...storedVisitGrowth(payload)}:null;
}
// A correction in the chart changes the stored rows, not the open form.
function refreshVisitGrowth(payload){
  if(!ownsGhVisit(visitGrowth,payload?.visit))return;
  const next=storedVisitGrowth(payload);
  Object.assign(visitGrowth,next,{seen:new Map([...next.seen,...visitGrowth.seen])});
}
function forgetVisitGrowthRow(uid){visitGrowth?.removed.add(uid)}
// The intake list skips a row with an empty field and is empty until it is
// calculated again. Copies still mounted have the doctor's values, unlike rows
// the app removed.
function mountedIntakeCopies(uid){
  return Array.from(f("intakeMeasurements")?.querySelectorAll?.(".measure-row-intake")||[]).filter(row=>row.dataset?.measurementUid===uid).map(row=>{
    const [years,months,height,weight]=[".intake-ageY",".intake-ageM",".intake-ht",".intake-wt"].map(field=>J(row.querySelector(field)?.value));
    return {ageMonths:years===null&&months===null?null:(years||0)*12+(months||0),height,weight,ghSync:row.dataset.ghSync};
  });
}
// Carries raw rows only: no velocity, prediction or calculation fingerprint.
function carryVisitGrowth(target){
  const kept=visitGrowth,data=target.advanced?.data;
  // P-SPOZYCIE-DOROSLY: a new visit of an adult keeps the growth rows of its form, as a child's visit does.
  // Their order is the only record of which measurement in the same month of age was the later one.
  // A visit already saved in the vault, or a form with another person's name, never takes the table for its history.
  if(!data&&target.advanced&&target.user?.age>=18&&target.visit&&r.VildaGrowthMode?.pro()&&
     ![kept,r.lastLoadedData].some(record=>sameIdentifiedVisit(record?.visit,target.visit))){
    if((target.visit.patientId||null)!==mainSessionPatientId())return;
    const rows=(r.collectAdvancedMeasurements?.(false)||[]).filter(row=>row&&row.ghSync!==true);
    if(rows.length)target.advanced.data={measurements:de(rows)};
    return;
  }
  if(!r.VildaGrowthMode?.pro()||!target.advanced||!f("advMeasurements")||!ownsGhVisit(kept,target.visit)||data&&!kept.adult)return;
  // A draft written by an older app version has null for an adult.
  if(!kept.rows&&sameIdentifiedVisit(r.lastLoadedData?.visit,kept.visit))Object.assign(kept,storedVisitGrowth(r.lastLoadedData));
  const listed=rowsByUid(target.intake?.history),copiesOf=uid=>listed.get(uid)||mountedIntakeCopies(uid);
  let rows=kept.rows,table=[];
  if(data){
    // The age is below 18 again: the table on the screen lacks some of these rows.
    table=Array.isArray(data.measurements)?data.measurements:[];
    const mounted=new Set(table.map(growthRowKey));
    rows=rows?.filter(row=>!mounted.has(growthRowKey(row)));
  }else if(typeof r.collectAdvancedMeasurements==="function"){
    const edited=(r.collectAdvancedMeasurements(false)||[]).filter(row=>row&&row.ghSync!==true);
    // The age reached 18 with the rows on the screen; they can have been edited.
    if(!kept.adult)rows=edited.length?edited:rows;
    // A measurement the doctor added to an open or saved visit has a new identifier and its intake copy.
    else table=edited.filter(row=>row.uid&&!rows?.some(item=>item.uid===row.uid)&&!kept.seen.has(row.uid)&&copiesOf(row.uid).length);
  }
  if(!rows)return;
  const points=ghPointsById(target.ghTherapyPoints);
  target.advanced.data={...data,measurements:[...de(rows).filter(row=>{
    // A mirror lives as long as its own GH point stays unchanged.
    if(row.ghSync===true)return kept.points.get(String(row.ghId))===points.get(String(row.ghId));
    const seen=kept.seen.get(row.uid);
    if(!seen)return true;
    const copies=copiesOf(row.uid),[copy]=copies;
    // While another copy of a removed row stays in the form, the measurement stays.
    if(kept.removed.has(row.uid)&&!(kept.adult&&copy))return false;
    if(copies.length!==1||copy.ghId||copy.ghSync)return true;
    const now=growthPoint(copy);
    if(now.months===null)now.months=seen[0].months;
    if(seen.some(point=>sameGrowthPoint(point,now)))return true;
    if(now.months!==growthPoint(row).months)Object.assign(row,{ageMonths:now.months,ageYears:now.months/12});
    Object.assign(row,{height:now.height,weight:now.weight});
    return now.height!==null||now.weight!==null||!!hasIndependentMeasurementData(row);
  }),...table]};
}
// Read-only: the rows a save of the open visit would keep, in the order they were added.
function visitGrowthRows(){
  const visit=currentGhVisit(),target={visit,advanced:{},ghTherapyPoints:r.ghTherapyPoints};
  if(!ownsGhVisit(visitGrowth,visit))return null;
  carryVisitGrowth(target);
  return target.advanced.data?.measurements||null;
}
function notifyVisitGhCalculation(){
  if(r.document?.dispatchEvent&&r.CustomEvent)r.document.dispatchEvent(new r.CustomEvent("vilda:visit-gh-calculation-changed"));
}
function restoreVisitGhCalculation(payload,fromSession){
  const visit=payload.visit,owner=r.VildaVault?.getCurrentUser?.()?.userId;
  const result=payload.ghCalculation&&typeof payload.ghCalculation==="object"?de(payload.ghCalculation):null;
  const previous=visitGhRecord,record=visit?.visitId&&visit.patientId&&owner?{visit,owner,vault:r.VildaVault,result,saved:fromSession?undefined:result}:null;
  visitGhRecord=record;
  if(previous?.result||record?.result)Promise.resolve().then(function(){
    if(visitGhRecord===record)notifyVisitGhCalculation();
  });
}
function ghCalculationForVisit(visit){
  return ownsGhVisit(visitGhRecord,visit)?visitGhRecord.result:null;
}
function currentGhVisit(){
  const patientId=mainSessionPatientId();
  return patientId?r.VildaVisitContext?.capture(null,{patientId,readOnly:true}):null;
}
function getVisitGhCalculation(){
  const result=ghCalculationForVisit(currentGhVisit());
  return result?.version===1?de(result):null;
}
function savedGhCalculation(record){
  if(record.saved!==undefined)return record.saved;
  // Session replay may represent an unsaved edit. Only the exact same visit's
  // save reference can mark that result saved or supply its rollback value.
  try{
    const fingerprint=r.VildaSaveStatusIndicator?.getReferenceFingerprint();
    const core=fingerprint&&JSON.parse(fingerprint).core;
    return sameIdentifiedVisit(record.visit,core?.visit)?core.ghCalculation||null:null;
  }catch{return null}
}
function equalGhCalculation(left,right){
  if(!left||!right)return left===right;
  const keys=Object.keys(left);
  return keys.length===Object.keys(right).length&&keys.every(key=>left[key]===right[key]);
}
function getVisitGhCalculationState(){
  if(!ghCalculationForVisit(currentGhVisit()))return null;
  return equalGhCalculation(visitGhRecord.result,savedGhCalculation(visitGhRecord))?"saved":"pending";
}
function setVisitGhCalculation(result){
  const visit=currentGhVisit(),writer=homeVisitWriter(),encounter=r.VildaHomeEncounter||writer?.encounter;
  if(!visit||!encounter?.canSave(visit.patientId)||encounter.state(visit.patientId).visitId!==visit.visitId||
    !getSaveReadiness().ready||["preparing","separate"].includes(getVisibleFormContext()))return false;
  if(result!==null&&(!result||result.version!==1||!["dobowy","tygodniowy","naPodanie"].includes(result.schedule)||
    !["program","drug","doseText"].every(key=>typeof result[key]==="string"&&result[key].trim())||
    !["weightKg","perDayMg","perWeekMg","mgKgDay","mgKgWeek"].every(key=>Number.isFinite(result[key])&&result[key]>0)||
    (Object.hasOwn(result,"days")||Object.hasOwn(result,"supplyText"))&&
      !(Number.isSafeInteger(result.days)&&result.days>0&&typeof result.supplyText==="string"&&result.supplyText.trim())))return false;
  if(!ownsGhVisit(visitGhRecord,visit))restoreVisitGhCalculation({visit},false);
  if(!ownsGhVisit(visitGhRecord,visit))return false;
  const next=result===null?savedGhCalculation(visitGhRecord):result;
  if(equalGhCalculation(visitGhRecord.result,next))return false;
  visitGhRecord.result=next?de(next):null;
  Pe();
  r.VildaSaveStatusIndicator?.notifyExternalChange?.();
  notifyVisitGhCalculation();
  return true;
}
// Sidebar, keyboard and public Save use the same encounter as the home page.
// Native receipts also serve the unsaved-changes guard and linked documents.
// Capture the active clinical pane before handing a new visit to the lab.
// The later submission reads only this complete, scoped copy. The inactive
// form never receives authority to write the shared browser session.
function captureOwnedVisitPayload(patientId,visitId,mode=CURRENT_USER_READONLY_CAPTURE){
  const owner=captureSaveReceiptScope(r.VildaVault,vildaApplyLoadedDataSequence),authority=captureMainSessionWriteAuthority();
  if(!owner||owner.patientId!==patientId||!mainSessionWriteAuthorityCurrent(authority)||!getSaveReadiness().ready)return null;
  const payload=Ee({},mode);
  if(payload.visit?.patientId!==patientId||payload.visit.visitId!==visitId||
    !prepareNativeSaveCarry(payload,owner)||!applyDocProVisitIntake(payload)||growthSourceConflict(payload)||
    !mainSessionWriteAuthorityCurrent(authority)||!saveReceiptScopeCurrent(owner))return null;
  return {owner,payload};
}
function intakeMeasurements(user){
  return [user?.sex,J(user?.age),J(user?.ageMonths)||0,J(user?.height),J(user?.weight)];
}
function intakeFormMeasurements(win){
  const values={};
  for(const id of ["sex","age","ageMonths","height","weight"])values[id]=win.document.getElementById(id)?.value;
  return intakeMeasurements(values);
}
// P-GH-USUNIECIE-SPOZYCIE: GH points of the restored visit that no current list
// keeps, with their measurement (key: months, height, weight). Deleting a point
// in the open visit also removes its mirror row from the intake calculator.
function removedGhPointMeasurements(source,lists){
  if(!Array.isArray(source?.ghTherapyPoints)||!lists.every(Array.isArray))return [];
  const kept=new Set(lists.flat().filter(point=>point&&point.id!=null).map(point=>String(point.id)));
  const removed=[];
  for(const point of source.ghTherapyPoints){
    const years=J(point?.ageYears);
    if(!point||point.id==null||kept.has(String(point.id))||years===null)continue;
    removed.push({id:String(point.id),uid:point.measurementUid||null,dateISO:point.dateISO||null,
      key:JSON.stringify([Math.round(years*12+(J(point.ageMonths)||0)),J(point.height),J(point.weight)])});
  }
  return removed;
}
// P-GH-EDYCJA-LUSTRO: the intake calculator keeps a mirror row of each GH
// point. Adding, deleting or re-measuring a point changes those rows even when
// the visit's own measurement stays the same. Key: id, months, height, weight.
function ghPointMeasurementKey(points){
  if(!Array.isArray(points))return null;
  return JSON.stringify(points.filter(point=>point&&typeof point==="object").map(point=>{
    const years=J(point.ageYears);
    return JSON.stringify([point.id==null?null:String(point.id),
      years===null?null:Math.round(years*12+(J(point.ageMonths)||0)),J(point.height),J(point.weight)]);
  }).sort());
}
function ghPointMeasurementsChanged(points,source){
  const live=ghPointMeasurementKey(points);
  return live!==null&&live!==ghPointMeasurementKey(Array.isArray(source?.ghTherapyPoints)?source.ghTherapyPoints:[]);
}
// In PRO the calculator keeps the identity of each measurement. An earlier one can
// equal today's, and a corrected row can leave its copy without an identifier. Equal
// numbers alone must then not restore an identity from a saved copy of the history.
function intakeKeepsIdentity(){return !!r.VildaGrowthMode?.pro()}
function intakeIdentity(row){
  const field=["uid","ghId","dateISO"].find(name=>typeof row[name]==="string"&&row[name].trim());
  return field?field+row[field]:"";
}
// Only the calculator says which point a measurement mirrors and on which day it was
// taken. A saved copy must not return a deleted point or a day removed in the form.
function withIntakeIdentity(observation,row){
  if(intakeKeepsIdentity())for(const name of ["uid","ghId","dateISO"]){
    if(row[name])observation[name]=row[name];else delete observation[name];
  }
  return observation;
}
// The calculator writes today's measurement with its numbers only.
function plainIntakeRow(row){
  return !!row&&typeof row==="object"&&Object.keys(row).every(key=>["ageMonths","ageYears","months","height","weight"].includes(key));
}
function retainIntakeObservations(calculated,source,removedGhPoints=[]){
  const original=source.intake?.history;
  if(!Array.isArray(original)||!original.length)return calculated;
  const result=calculated?de(calculated):[],used=new Set();
  const [,years,months,height,weight]=intakeMeasurements(source.user);
  const removed=[...removedGhPoints],mirrors=[];
  // In PRO a mirror names its point and has the UID and day of that point only.
  // Without any annotation the numbers alone tell which point the row copies.
  const mirroredPoint=(row,age)=>{
    const key=JSON.stringify([age,J(row.height),J(row.weight)]);
    return removed.findIndex(point=>intakeKeepsIdentity()&&row.ghId
      ?point.id===String(row.ghId)&&(!row.uid||row.uid===point.uid)&&(!row.dateISO||row.dateISO===point.dateISO)
      :plainIntakeRow(row)&&point.key===key);
  };
  const retain=(row,age)=>{
    const equal=[...result.keys()].filter(i=>!used.has(i)&&result[i].ageMonths===age&&
      result[i].height===J(row.height)&&result[i].weight===J(row.weight));
    if(!equal.length)return false;
    const own=equal.find(i=>intakeIdentity(result[i])===intakeIdentity(row)),index=own??equal[0];
    used.add(index);
    if(own!==undefined||!intakeKeepsIdentity())result[index]=withIntakeIdentity(Object.assign({},row,result[index]),result[index]);
    return true;
  };
  let current=false;
  for(const row of original){
    if(!row||typeof row!=="object")return null;
    const age=ze(row.ageMonths??row.months,row.ageYears);
    // The collector can include one unannotated copy of the old current row.
    // Two observations at the same age are still independent measurements.
    if(!current&&age===(years||0)*12+months&&height!==null&&weight!==null&&J(row.height)===height&&J(row.weight)===weight&&
      plainIntakeRow(row)){
      current=true;continue;
    }
    // A mirror of a deleted point is matched last, so an independent
    // observation with the same values keeps its own row.
    if(mirroredPoint(row,age)>=0){mirrors.push([row,age]);continue}
    if(!retain(row,age))return null;
  }
  // Each deleted point accounts for at most one row the calculator dropped.
  for(const [row,age] of mirrors){
    if(retain(row,age))continue;
    const at=mirroredPoint(row,age);
    if(at<0)return null;
    removed.splice(at,1);
  }
  return result;
}
// The intake calculator projects observations to numbers. Keep the complete
// archived observation only when this draft still contains that unique point.
// No removed point is inserted, even if its age matches another observation.
function archivedIntakeObservations(current,archive,working){
  if(!Array.isArray(current)||!Array.isArray(archive)||!Array.isArray(working))return current;
  const fields=["ageMonths","ageYears","months","height","weight"];
  const pointKey=row=>JSON.stringify([ze(row?.ageMonths??row?.months,row?.ageYears),J(row?.height),J(row?.weight)]);
  function indexRows(rows){
    const groups=new Map();
    for(const row of rows){
      if(!row)continue;
      const key=pointKey(row);
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push(row);
    }
    return groups;
  }
  const extra=row=>Object.keys(row).filter(field=>!fields.includes(field));
  const storedRows=indexRows(archive),draftRows=indexRows(working),currentRows=indexRows(current);
  const result=[];
  for(const row of current){
    const key=pointKey(row),mine=rows=>!intakeKeepsIdentity()?rows||[]:(rows||[]).filter(item=>intakeIdentity(item)===intakeIdentity(row));
    const stored=mine(storedRows.get(key)),draft=mine(draftRows.get(key));
    if(!stored.length||!draft.length){result.push(row);continue}
    if(stored.length!==1||draft.length!==1||mine(currentRows.get(key)).length!==1){
      if(stored.some(item=>extra(item).length)||draft.some(item=>extra(item).length))return null;
      result.push(row);continue;
    }
    const prior=stored[0],live=draft[0];
    if(["uid","ghId","visitId","snapshotId"].some(id=>live[id]&&live[id]!==prior[id])){
      result.push(withIntakeIdentity(de(live),row));continue;
    }
    const observation=de(prior);
    for(const field of extra(live))observation[field]=live[field];
    result.push(withIntakeIdentity(observation,row));
  }
  return result;
}
// Only the open chart has the full intake calculator, its PAL and its dated
// observations. DocPro owns the edited basics. Compare both live documents
// before borrowing the native calculator's result for their common visit.
function docProIntakeForVisit(visit,user,flush,carried,ghPoints,pending){
  if(!r.VildaDocproStatePersistence||!visit?.patientId||!visit.visitId)return;
  const writer=homeVisitWriter();
  if(!writer)return;
  const pid=visit.patientId, ref=restoredVisitReference, baseline=getRestoredVisitReference(pid);
  const source=baseline&&sameIdentifiedVisit(baseline.visit,visit)?baseline:r.lastLoadedData;
  if(!source||!sameIdentifiedVisit(source.visit,visit))return null;
  const home=writer.home, opened=writer.encounter.state(pid);
  const current=intakeMeasurements(user);
  const loaded=home.lastLoadedData;
  const chartSource=opened.mode==="edit"&&sameIdentifiedVisit(loaded?.visit,visit)?loaded:source;
  const committed=committedSaveWitness&&saveReceiptScopeCurrent(committedSaveWitness.scope,committedSaveWitness)
    ?JSON.parse(committedSaveWitness.payloadJSON):null;
  const previous=committed&&sameIdentifiedVisit(committed.visit,visit)?committed:source;
  if(baseline&&restoredVisitReference!==ref)return null;
  const archive=writer.encounter.archivedIntakeForVisit(visit,opened.snapshotId,opened.revision);
  // P-DOCPRO-ZAPISZ-ZAMKNIJ: nowa wizyta z pomiarem bierze historię spożycia
  // z kalkulatora Startu także po pierwszym zapisie (gdy ma już snapshotId).
  // Pytanie strażnika i zapis brały ją z kalkulatora, a kontrola po zapisie
  // szła wcześniejszą gałęzią do sesji głównej, której ukryty Start nie
  // odświeża: inna historia, alert „Formularz zmienił się”, karta otwarta,
  // a ponowny zapis gubił historię. Edycja (mode "edit") bez zmian.
  const newMeasurement=opened.mode==="new"&&current[3]!==null&&current[4]!==null;
  // An edited visit with a changed GH point list borrows the calculator's
  // history: DocPro's restored copy still has the old point mirrors.
  const ghChanged=ghPointMeasurementsChanged(ghPoints,baseline?JSON.parse(ref.applied):source);
  // P-DOCPRO-COFNIETY-WPIS: an entry corrected and then undone looks unchanged here, but the
  // main session already has the calculator's result for the interim value. Once this pane
  // took a result for the visit, only the calculator can supply the final one.
  const borrowed=sameIdentifiedVisit(borrowedIntakeVisit,visit);
  if(!newMeasurement&&!ghChanged&&!borrowed&&JSON.stringify(current)===JSON.stringify(intakeMeasurements(chartSource.user))&&
      JSON.stringify(current)===JSON.stringify(intakeMeasurements(previous.user))&&
      JSON.stringify(current)===JSON.stringify(intakeMeasurements(source.user))){
    if(!Array.isArray(archive)||!archive.some(row=>row&&(row.uid||row.dateISO||row.ghId||row.visitId||row.snapshotId)))return;
    const live=(baseline?JSON.parse(ref.applied):source).intake?.history,history=carried?carried.history:live;
    if(!Array.isArray(history))return live?.length?null:undefined;
    const retained=archivedIntakeObservations(history,archive,live);
    return retained?{history:retained}:null;
  }
  const sameScope=()=>{
    const state=writer.encounter.state(pid),other=home.VildaVisitContext?.capture(null,{patientId:pid,readOnly:true});
    return writer.isCurrent()&&sameIdentifiedVisit(visit,other)&&state.visitId===visit.visitId&&
      state.mode===opened.mode&&state.snapshotId===opened.snapshotId&&state.revision===opened.revision&&
      !home.VildaDataImportExport?.isMainSessionRestorePending()&&!home.VildaDobAge?.restorePending();
  };
  const expected=JSON.stringify(current);
  const aligned=()=>expected===JSON.stringify(intakeFormMeasurements(home));
  if(!sameScope()||!home.document.getElementById("intakeMeasurements")||!home.document.getElementById("intakeResults"))return null;
  if(!aligned()){
    // The mirror delivers input/change asynchronously. Only a mismatch between
    // two identified forms can defer a click, never an unverified intake result.
    if(pending&&flush&&!home.vildaGetIntakeRestoreReadiness?.()?.failed){
      const owner=captureSaveReceiptScope(r.VildaVault,vildaApplyLoadedDataSequence);
      const authority=captureMainSessionWriteAuthority();
      if(!owner||owner.patientId!==pid||!authority)return null;
      // Compare DocPro itself, before merging the history supplied by Start.
      const key=()=>visitArchiveKey(Ee({},VISIT_ARCHIVE_READONLY_CAPTURE));
      const original=key();
      pending.current=()=>sameScope()&&restoredVisitReference===ref&&saveReceiptScopeCurrent(owner)&&
        mainSessionWriteAuthorityCurrent(authority)&&getSaveReadiness().ready&&
        expected===JSON.stringify(intakeFormMeasurements(r))&&key()===original;
      pending.difference=()=>{
        const other=intakeFormMeasurements(home);
        return ["płeć","wiek","wiek w miesiącach","wzrost","masę ciała"].find((_,i)=>current[i]!==other[i]);
      };
    }
    return null;
  }
  if(flush&&home.vildaFlushPendingIntakeForVisit?.()!==true)return null;
  let history=home.intakeHistory;
  const rows=home.readIntakeRows?.(),readiness=home.vildaGetIntakeRestoreReadiness?.();
  if(!Array.isArray(rows)||readiness?.pending||readiness?.failed||!home.VildaEstimatedIntakeRuntime)return null;
  const [,years,months,height,weight]=current;
  const own=row=>row.ageMonths===(years||0)*12+months&&row.height===height&&row.weight===weight;
  // P-DOCPRO-PIERWSZY-POMIAR: without other measurements, Start does not calculate the intake of the open visit
  // in a closed calculator, but still saves the visit. DocPro then takes the history that Start would save, unless
  // the chart or Start's growth table still has a measurement that belongs to the calculator: it is not loaded yet.
  const measured=list=>Array.isArray(list)&&list.some(row=>J(row?.height)!==null&&J(row?.weight)!==null);
  const unused=()=>{
    if(history?.length||!rows.every(own))return false;
    // A saved version can list only its own measurement, which the doctor has replaced in the form.
    const replaced=!!opened.snapshotId&&[chartSource,previous].some(({user})=>retainIntakeObservations(null,{user,intake:{history:archive}}));
    // A chart without its own intake history gives the calculator the measurements of its growth table.
    // In a correction Start shows no growth table of an adult and saves the visit without that copy.
    const copies=opened.mode==="new"?writer.encounter.inheritedIntakeForVisit?.(visit):
      years>=18||chartSource.intake===null||Object.hasOwn(chartSource.intake||{},"history")?null:chartSource.advanced?.data?.measurements;
    return (replaced||!measured(archive))&&!measured(copies)&&
      (!!home.vildaCurrentGrowthHistoryRestore?.()?.presence?.intake||!measured(home.collectAdvancedMeasurements?.(false)));
  };
  if(unused())history??=home.VildaDataImportExport?.uncalculatedIntakeHistory?.(user);
  else if(JSON.stringify(home.VildaEstimatedIntakeRuntime.buildEstimatedIntakeWindowHistory(rows))!==JSON.stringify(history??[])||
    height!==null&&weight!==null&&!rows.some(own))return null;
  const estimate=home.intakeEstimatedKcalPerDay;
  if(!sameScope()||!aligned()||(estimate!=null&&!Number.isFinite(estimate)))return null;
  const pal=home.document.getElementById("intakePal")?.value;
  if(baseline&&restoredVisitReference!==ref)return null;
  const applied=baseline?JSON.parse(ref.applied):source;
  // Both this pane's list for the save and the calculator's own list.
  const kept=retainIntakeObservations(history,applied,removedGhPointMeasurements(applied,[ghPoints,home.ghTherapyPoints]));
  if(kept===null&&applied.intake?.history?.length)return null;
  const retained=archivedIntakeObservations(kept,archive,applied.intake?.history);
  if(kept&&retained===null)return null;
  borrowedIntakeVisit={patientId:pid,visitId:visit.visitId};
  return {history:retained?.length?retained:history??null,estKcalPerDay:estimate??null,pal:pal||null};
}
function applyDocProVisitIntake(payload){
  const intake=docProIntakeForVisit(payload.visit,payload.user,false,payload.intake,payload.ghTherapyPoints);
  if(intake) {
    // DocPro can replace the intake rows after collecting the form. Apply
    // the same correction to its detached submission, never to the calculator.
    payload.intake=Object.assign({},payload.intake,correctedHistory?de(intake):intake);
    carryCorrectedHistoryDates(payload);
  }
  return intake!==null;
}
// P-DOCPRO-COFNIETY-WPIS: a reload can come before Start receives the undone entry. The draft must
// not combine the original measurement with the interim result. Never used for a visit being saved.
function carryUndoneDocProIntake(payload){
  if(correctedHistory||!sameIdentifiedVisit(borrowedIntakeVisit,payload.visit)||!getRestoredVisitReference(payload.visit.patientId))return;
  const applied=JSON.parse(restoredVisitReference.applied),{user,intake}=applied;
  // The opened history can still have the row of a treatment point deleted since then.
  if(intake&&!ghPointMeasurementsChanged(payload.ghTherapyPoints,applied)&&JSON.stringify(intakeMeasurements(user))===JSON.stringify(intakeMeasurements(payload.user)))
    payload.intake=Object.assign({},payload.intake,intake);
}
// P-DOCPRO-SZYBKI-POWROT: a page without the calculator carries the history of the previous draft, in which today's
// measurement is the one of that draft. Before Start receives a new entry, the draft must not combine it with the new
// weight, height or age: Start would then restore the former value as a separate measurement. Today's row is the one
// generated from `formerUser`, the form saved in the same draft. A row with any identifier, day or note is never it.
// The first weight or height typed on such a page has no row yet. When an earlier visit of the same month left an equal
// plain row, add today's one next to it: the next entry then replaces today's row and the earlier measurement stays.
function moveCurrentIntakeRow(payload,formerUser){
  const history=payload.intake?.history;
  if(!Array.isArray(history))return false;
  const today=user=>{
    const years=J(user?.age),months=J(user?.ageMonths);
    return years===null&&months===null?null:Ae({ageMonths:(years||0)*12+(months||0),height:user.height,weight:user.weight});
  };
  const former=today(formerUser),current=today(payload.user);
  if(JSON.stringify(former)===JSON.stringify(current))return false;
  const plainIndex=point=>point?history.findIndex(row=>plainIntakeRow(row)&&J(row.height)===point.height&&
    J(row.weight)===point.weight&&ze(row.ageMonths??row.months,row.ageYears)===point.ageMonths):-1;
  const at=plainIndex(former);
  if(at<0&&plainIndex(current)<0)return false;
  const rows=history.filter((_,index)=>index!==at);
  if(current)rows.unshift({ageMonths:current.ageMonths,ageYears:current.ageMonths/12,height:current.height,weight:current.weight});
  rows.sort((a,b)=>ze(a?.ageMonths??a?.months,a?.ageYears)-ze(b?.ageMonths??b?.months,b?.ageYears));
  // The energy intake was calculated without this measurement.
  payload.intake=Object.assign({},payload.intake,{history:rows.length?rows:null,estKcalPerDay:null});
  return true;
}
const growthPairProblem="Dane tego samego pomiaru różnią się. W Gabinecie sprawdź „Pomiary i obliczenia” oraz „Szacowane spożycie energii”, popraw dane i zapisz ponownie.";
// A detached document may be saved by another pane. Only the native editor
// of this visit can attest to a broken link between its two mounted rows.
function liveGrowthPairConflict(visit){
  if(!r.VildaGrowthMode?.pro()||!visit?.visitId||typeof r.vildaHasGrowthHistoryPairConflict!=="function")return false;
  const patientId=mainSessionPatientId();
  return !!patientId&&patientId===visit.patientId&&
    sameIdentifiedVisit(visit,r.VildaVisitContext?.capture(null,{patientId,readOnly:true}))&&
    r.vildaHasGrowthHistoryPairConflict();
}
// Check the actual submission after carrying data from other panes, too.
// Only an unambiguous shared UID identifies a copy. Do not repair a mismatch
// by choosing one of the values or by merging similar historical rows.
function growthPairConflict(payload){
  if(!r.VildaGrowthMode?.pro())return false;
  const measurements=payload?.advanced?.data?.measurements,history=payload?.intake?.history;
  if(!Array.isArray(measurements)||!Array.isArray(history))return false;
  // After F5 a new visit owns a memory too. It has the growth rows of the draft, and a new correction reaches both copies.
  const kept=visitGrowth?.rows&&ownsGhVisit(visitGrowth,payload.visit)?visitGrowth:null,adult=payload.user?.age>=18;
  // A later save of an adult's visit has already given a new correction to both copies.
  if(kept&&adult)return false;
  // The form of an adult cannot show the difference of two stored copies. It passes
  // while both stay as they were stored; the first save of a new visit gets the
  // stored rows back from the vault. A correction made in this form does not pass.
  const stored=kept?.adult?kept:adult?storedVisitGrowth(r.lastLoadedData):null;
  const rows=manualRowsByUid(stored?.rows),intake=manualRowsByUid(history);
  for(const [id,row] of manualRowsByUid(measurements)){
    const copy=intake.get(id);
    if(!row||!copy||["visitId","snapshotId"].some(k=>row[k]&&copy[k]&&row[k]!==copy[k]))continue;
    const own=growthPoint(row),other=growthPoint(copy),before=rows.get(id),seen=stored?.seen.get(id);
    if(before&&seen?.some(point=>sameGrowthPoint(point,other))&&sameGrowthPoint(own,growthPoint(before)))continue;
    if(!sameGrowthPoint(own,other)||!stored&&(row.dateISO||null)!==(copy.dateISO||null))return true;
  }
  return false;
}
// P-SIATKA-ZAPIS. Porównujemy wybór zarejestrowany przez kalkulator, nie
// siatkę zastępczą używaną dla wybranych przedziałów wieku lub populacji.
const growthSourceProblem="Nie udało się potwierdzić siatki wzrostu. Sprawdź wybraną siatkę i zapisz ponownie.";
function growthSourceConflict(payload,priorJSON){
  if(!r.VildaAdvancedGrowth?.calculationSourceConflict?.(payload?.advanced?.data,payload?.zscore?.dataSource))return false;
  // Klirens bez edytora wzrostu może jedynie zachować niezmienioną sekcję
  // i pomiar z potwierdzonego szkicu tej wizyty. Nie przeliczamy tu siatek.
  const prior=!f("advMeasurements")&&priorJSON&&JSON.parse(priorJSON);
  return !prior||prior.zscore?.dataSource!==payload.zscore.dataSource||
    JSON.stringify(intakeMeasurements(prior.user))!==JSON.stringify(intakeMeasurements(payload.user))||
    JSON.stringify(prior.advanced?.data)!==JSON.stringify(payload.advanced.data);
}
// Podczas pierwszego zapisu wizyty sejf chroni historię pomiarów. Gdy
// w formularzu nie ma już żadnej obserwacji ani wzrostu rodziców, może
// przywrócić cały poprzedni blok advanced. VisitStage sprawdza isCurrent
// także po tej operacji, przed pierwszym zapisem w bazie.
function guardFirstVisitGrowth(payload,firstVisit){
  const submitted=payload.advanced?.data;
  if(!firstVisit)return;
  const checkSource=submitted?.calculationFingerprint&&!growthSourceConflict(payload);
  if(!checkSource&&!r.VildaGrowthMode?.pro())return;
  const current=firstVisit.isCurrent;
  firstVisit.isCurrent=()=>{
    if(!current())return false;
    if(growthPairConflict(payload))throw new Error(growthPairProblem);
    const merged=payload.advanced?.data;
    if(!checkSource||!merged||merged===submitted)return true;
    const changed=["currentAgeMonths","currentHeight","currentWeight"].some(key=>
      Number.isFinite(submitted[key])&&Number.isFinite(merged[key])&&submitted[key]!==merged[key]);
    if(changed||growthSourceConflict(payload)){
      throw new Error("Poprzedni wynik wzrastania zastąpiłby bieżący. Wróć do wizyty i sprawdź wcześniejsze pomiary w zakładce „Historia wizyt”. "+
        "W sekcji „Pomiary i obliczenia” wybierz „+ Dodaj pomiar” lub uzupełnij wzrost rodziców. "+
        "Wpisz tylko potwierdzone dane, kliknij „Zastosuj dane” i zapisz ponownie.");
    }
    return true;
  };
}
// Tylko przy przygotowaniu zapisu. Sam odczyt formularza, porównanie jego
// stanu ani sprawdzenie wcześniejszego potwierdzenia nie uruchamia obliczeń.
function prepareWorkingGrowthSource(expectedPatient,expectedVisit){
  try{
    const growth=r.VildaAdvancedGrowth;
    if(!growth?.calculationSourceConflict||!f("advMeasurements"))return;
    const selected=()=>r.document.querySelector('input[name="dataSource"]:checked')?.value;
    const source=selected();
    if(!growth.calculationSourceConflict(r.advancedGrowthData,source))return;
    const owner=captureSaveReceiptScope(r.VildaVault,vildaApplyLoadedDataSequence);
    const authority=captureMainSessionWriteAuthority();
    const visit=()=>r.VildaVisitContext?.capture(null,{patientId:owner?.patientId,readOnly:true})?.visitId;
    const visitId=visit();
    if(expectedPatient&&expectedPatient!==owner?.patientId||expectedVisit&&expectedVisit!==visitId)return growthSourceProblem;
    const current=()=>mainSessionWriteAuthorityCurrent(authority)&&saveReceiptScopeCurrent(owner)&&
      visitId===visit()&&growth===r.VildaAdvancedGrowth&&source===selected();
    if(!current())return growthSourceProblem;
    // Nie synchronizujemy ponownie tabel, nie zmieniamy ręcznego wyboru
    // i nie zlecamy kolejnego autozapisu z wnętrza bieżącego zapisu.
    r.calculateGrowthAdvanced({vildaPersistScheduleSave(){},refreshEstimatedIntakeVisibility(){}});
    if(growth.calculationSourceConflict(r.advancedGrowthData,source)||
       !growth.advGrowthPredictionsMatchCurrentInput()||!current())return growthSourceProblem;
  }catch(error){l("vilda_data_import_export:prepareWorkingGrowthSource",error);return growthSourceProblem}
}
function prepareWorkingVisitIntake(patientId,visitId,pending){
  const problem=prepareWorkingGrowthSource(patientId,visitId);
  if(problem){if(pending)pending.message=problem;return false}
  if(r.vildaFlushPendingIntakeForVisit?.()===false)return false;
  if(liveGrowthPairConflict({patientId,visitId})){
    if(pending)pending.message=growthPairProblem;
    return false;
  }
  if(!r.VildaDocproStatePersistence||!patientId||!visitId)return true;
  const visit={patientId,visitId},[sex,age,ageMonths,height,weight]=intakeFormMeasurements(r);
  return docProIntakeForVisit(visit,{sex,age,ageMonths,height,weight},true,undefined,r.ghTherapyPoints,pending)!==null;
}
function captureLabVisitDraft(patientId,visitId){
  if(prepareWorkingGrowthSource(patientId,visitId))return null;
  const capture=captureOwnedVisitPayload(patientId,visitId);
  if(!capture||liveGrowthPairConflict(capture.payload.visit)||growthPairConflict(capture.payload))return null;
  const json=JSON.stringify(capture.payload);
  return () => saveReceiptScopeCurrent(capture.owner)?JSON.parse(json):null;
}
// Compare the complete archive that this native pane would submit. The vault
// manages pin/merge metadata independently and the collector stamps each read.
function visitArchiveKey(payload){
  const content={...payload};
  delete content.timestampISO;
  delete content._pinned;
  delete content._pinnedState;
  delete content._contentAtISO;
  delete content._visitCorrection;
  // P-SLAD-USUNIECIA: the vault adds the traces of deleted measurements while saving.
  delete content.removedMeasurements;
  // P-ZAKONCZ-WIZYTE-ODCISK: the advanced growth fingerprint is a derived
  // marker of its inputs, as in keptVisitFormFacts. A recalculation after the
  // save (the visit gains its measurement date) must not count as a change.
  const growth=content.advanced?.data;
  if(growth&&typeof growth==="object"&&"calculationFingerprint" in growth){
    const data={...growth};
    delete data.calculationFingerprint;
    content.advanced={...content.advanced,data};
  }
  // The PRO form has no growth table from the age of 18. The rows kept with the
  // visit are compared apart from its content: see keptGrowthKey.
  if(content.advanced&&content.user?.age>=18&&!r.VildaGrowthMode?.free())content.advanced={...content.advanced,data:null};
  return JSON.stringify(content,function(key,value){
    if(!value||typeof value!=="object"||Array.isArray(value))return value;
    return Object.fromEntries(Object.keys(value).sort().map(field=>[field,value[field]]));
  });
}
const MENU_VISIT_WRITER=Symbol('menuVisitWriter');
// Rows kept with an adult's visit, in the fields a doctor can correct. The intake
// history skips a row with an empty field, so its correction is visible only here.
// Null: this copy has no rows, as in a new visit until its first save adds them.
const growthRowsKey=rows=>Array.isArray(rows)?rows.filter(row=>row&&typeof row==="object"&&row.ghSync!==true)
  .map(row=>JSON.stringify([row.uid||null,growthPoint(row)])).sort().join():null;
const keptGrowthKey=payload=>payload?.user?.age>=18&&!r.VildaGrowthMode?.free()?growthRowsKey(payload.advanced?.data?.measurements):null;
const sameKeptGrowth=(a,b)=>a===null||b===null||a===b;
const sameVisitArchive=(a,b)=>!!a&&!!b&&visitArchiveKey(a)===visitArchiveKey(b)&&sameKeptGrowth(keptGrowthKey(a),keptGrowthKey(b));
// The save status leaves these rows out of its fingerprint too. A correction made
// in the chart changes the loaded record and the form, but not its last saved key.
function keptGrowthChanged(payload,saved){
  const key=keptGrowthKey(payload),loaded=r.lastLoadedData;
  return !sameKeptGrowth(key,saved??null)&&
    !(sameIdentifiedVisit(loaded?.visit,payload.visit)&&key===growthRowsKey(loaded.advanced?.data?.measurements));
}
function captureVisitArchiveSubmission(patientId,visitId,menuTicket){
  let menuSource;
  const capture=()=>{
    let payload;
    try {
      const held=captureOwnedVisitPayload(patientId,visitId,VISIT_ARCHIVE_READONLY_CAPTURE);
      payload=held?.payload;
      if(menuTicket&&held)menuSource={owner:held.owner,json:JSON.stringify(payload)};
    }catch(_){return null}
    if(!payload)return null;
    // Normal Save removes the current measurement from the two historical
    // growth tables. Apply the same operation only to this detached copy.
    et(payload);
    return payload;
  };
  const submitted=capture();
  if(!submitted)return null;
  const key=visitArchiveKey(submitted),growth=keptGrowthKey(submitted);
  const same=payload=>!!payload&&visitArchiveKey(payload)===key&&sameKeptGrowth(keptGrowthKey(payload),growth);
  const archive={
    isCurrent(){return same(capture())},
    correctionPreview(){return JSON.parse(JSON.stringify(submitted))},
    sameSubmission(previous){return !!previous&&previous.matches(submitted)},
    showsDoctorResultsFor(previous){
      return !!previous&&submitted.zscore?.resultsMode===true&&
        previous.matches({...submitted,zscore:{...submitted.zscore,resultsMode:false}});
    },
    matches(archived){return same(archived)}
  };
  if(!menuTicket)return archive;
  const shell=r.parent.VildaShell,encounter=r.VildaHomeEncounter||homeVisitWriter()?.encounter;
  if(!shell?.isMenuReceiptCurrent||!encounter||menuTicket.patientId!==patientId||menuTicket.visitId!==visitId)return null;
  // The departing document supplies a sealed copy once. A hidden panel has
  // neither authority to collect a fresh submission nor a shared-session writer.
  function isCurrent(){
    const visit=r.VildaVisitContext?.capture(null,{patientId,readOnly:true});
    return visit?.visitId===visitId&&visit.patientId===patientId&&saveReceiptScopeCurrent(menuSource.owner);
  }
  const writer={encounter,menuTicket,isCurrent:()=>shell.isMenuSaveCurrent?.(menuTicket)&&menuTicket.submitting(),
    receiptCurrent:()=>shell.isMenuReceiptCurrent?.(menuTicket)&&menuTicket.submitting()};
  function save(){
    if(!writer.isCurrent())return null;
    return saveUserDataWithReceipt({
      [MENU_VISIT_WRITER]:writer,
      collectUserData:()=>JSON.parse(menuSource.json)
    });
  }
  return Object.freeze({...archive,isCurrent,save});
}
function homeVisitWriter(){
  if(r.__VILDA_HOME_GABINET_PREVIEW__!==true||r.VildaHomeEncounter||!r.parent||r.parent===r)return null;
  try{return r.parent.VildaShell?.captureHomeVisitWriter(r)||null}catch{return null}
}
function usesHomeVisitForm(){
  if(r.__VILDA_HOME_GABINET_PREVIEW__!==true)return false;
  if(r.VildaHomeGabinet)return !!r.VildaHomeGabinet.isAvailable?.() &&
    (r.VildaHomeGabinet.isRapidIntake?.() || !currentAnonymousFile());
  try{return !!(r.frameElement?.classList.contains('app-pane')&&r.frameElement.title==='DocPro'&&
    (mainSessionPatientId()||r.parent.VildaShell?.hasHomePatientNavigation()));}catch{return false}
}
// A window or a screen of this page lies over the form.
function formCovered(page,options){
  for(const layer of page?.querySelectorAll?.('#vilda-auth-ui-root, .vilda-edit2, dialog[open], [role="dialog"][aria-modal="true"]')||[]){
    if(layer.closest?.('[data-vilda-chrome-drawer]')||options?.documents&&
      (layer.id==="patientDocumentsDialog"||layer.matches?.('.patient-report-pdf-choice-dialog'))||
      options?.signOut&&layer.closest?.('[data-vilda-sign-out]'))continue;
    if(layer.id==="vilda-auth-ui-root"&&!layer.querySelector('.vilda-auth-screen,.vilda-auth-overlay,.vilda-auth-patients,.vilda-auth-patient-card'))continue;
    if(layer.getClientRects?.().length)return true;
  }
  return false;
}
// The last context announced to the actions, and whether an action has been
// painted from a different one since. A slow page can open and close a window
// between two frames, so the watcher itself may never see the window.
var announcedFormContext,paintedOtherContext=false;
// A session can retain a visit while a different task is on screen. Only the
// visible form may receive a manual Save or supply the patient's documents.
function getVisibleFormContext(options){
  const context=readVisibleFormContext(options);
  if(!options&&context!==announcedFormContext)paintedOtherContext=true;
  return context;
}
function readVisibleFormContext(options){
  if(r.__VILDA_HOME_GABINET_PREVIEW__!==true)return null;
  const doc=r.document;
  const context=r.VildaHomeGabinet?.getVisibleFormContext?.();
  if(context==="separate"||context==="preparing")return context;
  if(r.frameElement?.matches?.('iframe.app-pane[hidden]'))return "preparing";
  const documents=[doc];
  try{if(r.frameElement?.matches?.('iframe.app-pane')&&r.parent?.VildaShell)documents.push(r.parent.document)}catch{return "preparing"}
  if(documents.some(page=>formCovered(page,options)))return "separate";
  if(context)return context;
  const screen=doc?.querySelector?.('.main-content[data-vhome-screen]')?.dataset?.vhomeScreen;
  if(screen==="start"||screen==="office"||screen==="registration"||screen==="history")return "separate";
  if(screen==="loading"||screen&&!r.VildaHomeGabinet?.getVisibleFormContext)return "preparing";
  return null;
}
// The native form and the shell both mirror the action. Repaint after a
// directory or an independent editor opens/closes, even without a field edit.
if(r.__VILDA_HOME_GABINET_PREVIEW__===true&&r.MutationObserver){
  const doc=r.document;
  function watchActionContext(){
    let queued=false,authRoot=null;
    function queue(){
      if(queued)return;
      queued=true;
      r.requestAnimationFrame(function(){
        queued=false;
        const root=doc.getElementById("vilda-auth-ui-root");
        if(root&&root!==authRoot){
          authRoot=root;
          observer.observe(root,{childList:true,attributes:true,attributeFilter:["class","style","hidden"]});
        }
        const context=readVisibleFormContext();
        if(context===announcedFormContext&&!paintedOtherContext)return;
        announcedFormContext=context;
        paintedOtherContext=false;
        doc.dispatchEvent(new r.CustomEvent("vilda:form-action-overlay-changed"));
      });
    }
    const observer=new r.MutationObserver(queue);
    observer.observe(doc.body,{childList:true});
    doc.addEventListener("toggle",queue,true);
    doc.addEventListener("click",queue,true);
    doc.addEventListener("focusin",queue);
    queue();
  }
  // A window of the shell covers the form as well. A save started there (a note in a patient card)
  // repaints the action as unavailable, so repaint it again once the shell shows the form.
  function watchShellWindows(){
    let page=null,covered=false,queued=false,authRoot=null;
    try{if(r.frameElement?.matches?.('iframe.app-pane'))page=r.parent.document}catch{}
    if(!page?.body)return;
    function queue(){
      if(queued)return;
      queued=true;
      r.requestAnimationFrame(function(){
        queued=false;
        const root=page.getElementById("vilda-auth-ui-root");
        if(root&&root!==authRoot){
          authRoot=root;
          observer.observe(root,{childList:true,attributes:true,attributeFilter:["class","style","hidden"]});
        }
        const before=covered;
        covered=formCovered(page);
        if(covered||!before&&!paintedOtherContext)return;
        paintedOtherContext=false;
        doc.dispatchEvent(new r.CustomEvent("vilda:form-action-overlay-changed"));
      });
    }
    const observer=new r.MutationObserver(queue);
    observer.observe(page.body,{childList:true});
    page.addEventListener("toggle",queue,true);
    r.addEventListener("pagehide",function(event){
      if(event.persisted)return;
      observer.disconnect();
      page.removeEventListener("toggle",queue,true);
    });
    queue();
  }
  function watchForm(){watchActionContext();watchShellWindows()}
  if(doc.readyState==="loading")doc.addEventListener("DOMContentLoaded",watchForm,{once:true});
  else if(doc.body)watchForm();
}
// A restored encounter must not fall through to the independent calculator
// while the office or its encrypted intent is still being opened.
function unavailableEncounterAction(){
  if(r.__VILDA_HOME_GABINET_PREVIEW__!==true||!restoredVisitReference)return null;
  const patientId=mainSessionPatientId();
  if(!patientId||restoredVisitReference.scope.patientId!==patientId)return null;
  try{
    if(!getRestoredVisitReference(patientId)?._vildaVisitDraft&&
       r.sessionStorage.getItem("vildaHomeHistoricalEdit")!=="1"&&!r.VildaUiIntents?.peek?.("open-encounter"))return null;
  }catch(_){ /* A storage error does not transfer a restored visit to a different writer. */ }
  return {label:"Zapisz wizytę",visitId:null,patientId,
    reason:"Wróć do Gabinetu i sprawdź wersję wizyty przed zapisem."};
}
function getWorkingVisitSaveAction(){
  if(!usesHomeVisitForm())return unavailableEncounterAction();
  const home=r.VildaHomeGabinet;
  if(home?.isRapidIntake?.())return {label:"Zapisz pacjenta",patientId:null,visitId:null,
    reason:home.hasRapidDraft()?null:"Uzupełnij formularz Szybkiej ścieżki, aby zapisać pacjenta."};
  return homeVisitAction(homeVisitWriter(), true);
}
function getHomeVisitSaveAction(){
  if(r.__VILDA_HOME_GABINET_PREVIEW__===true&&r.document?.getElementById?.("clcrForm"))
    return {label:"Zapisz wizytę",reason:"Wynik Klirensu możesz zapisać w Badaniach pacjenta. Wizytę zapiszesz w jej formularzu."};
  const context=getVisibleFormContext();
  if(context==="preparing")return {label:"Zapisz wizytę",reason:"Trwa przygotowywanie formularza wizyty."};
  if(context==="separate")return {label:"Zapisz wizytę",reason:"Na tym ekranie nie zapiszesz wizyty. Wróć do jej formularza."};
  return getWorkingVisitSaveAction();
}
function homeVisitAction(writer, manual){
  const encounter=r.VildaHomeEncounter||writer?.encounter,patientId=mainSessionPatientId();
  const action={label:"Zapisz wizytę",reason:"Wybierz „Start” w menu, a następnie rozpocznij wizytę lub otwórz wizytę do edycji.",patientId,visitId:null};
  if(typeof encounter?.canSave!=="function"||typeof encounter.state!=="function")return action;
  action.reason="Aby zapisać dane, rozpocznij wizytę lub otwórz wizytę do edycji.";
  if(!patientId||!encounter.canSave(patientId))return action;
  const state=encounter.state(patientId);
  action.label="Zapisz zmiany";
  action.visitId=state.visitId;
  action.reason=state.busy?"Trwa aktualizacja wizyty.":manual&&encounter.manualSaveReason?encounter.manualSaveReason(patientId,r):null;
  return action;
}
function getWorkingVisitFinishAction(){
  if(!usesHomeVisitForm()||r.VildaHomeGabinet?.isRapidIntake?.())return null;
  const writer=homeVisitWriter(),action=homeVisitAction(writer,false);
  if(!action.visitId)return null;
  const visible=getVisibleFormContext();
  if(visible==="separate"||visible==="preparing")return null;
  const encounter=r.VildaHomeEncounter||writer?.encounter;
  const state=encounter?.state(action.patientId);
  const reason=action.reason||(!state?.snapshotId&&encounter?.manualSaveReason?.(action.patientId,r))||null;
  return {...action,label:"Zakończ wizytę",reason};
}
function finishWorkingVisit(){
  const action=getWorkingVisitFinishAction();
  if(!action||action.reason)return false;
  const writer=homeVisitWriter(),encounter=r.VildaHomeEncounter||writer?.encounter;
  return !!encounter?.canSave(action.patientId)&&encounter.state(action.patientId).visitId===action.visitId&&
    (writer?writer.encounter.finish(action.patientId,r):encounter.finish(action.patientId));
}
// The save question opens in this document. A hidden panel, or a panel under a window of the
// shell (reminders, a patient card opened there), cannot show it, so such a save must not wait.
// The sign-out question (P-WYLOGUJ-PYTANIE) steps aside for it, so it does not count as a cover.
function saveQuestionHidden(){
  try{
    const frame=r.frameElement;
    return !!frame&&(frame.hidden===true||formCovered(frame.ownerDocument,{signOut:true}));
  }catch{return false}
}
function saveFormAction(options){
  const visibleAction=getHomeVisitSaveAction();
  if(visibleAction?.reason){
    const {reason}=getSaveReadiness(EXPLICIT_SAVE_READINESS);
    if(reason==="guest"||reason==="vault-locked"){
      O(Bkotw(),saveReadinessMessage(reason),captureSaveFeedbackOptions(options),{ton:"uwaga"});
    }else O(Bkotw(),visibleAction.reason,options||{},{ton:"uwaga"});
    return null;
  }
  if(!usesHomeVisitForm())return qe(options);
  if(r.VildaHomeGabinet?.isRapidIntake?.())return r.VildaHomeGabinet.saveRapid();
  const writer=homeVisitWriter();
  if(!visibleAction?.visitId)return null;
  return writer?writer.encounter.save(visibleAction.patientId,r):r.VildaHomeEncounter?.save(visibleAction.patientId);
}
function saveUserDataWithReceipt(options){
  let operation;
  try{operation=qe(options)}catch(_){return Promise.resolve({saved:false,reason:"not-confirmed"})}
  if(!operation||typeof operation.then!=="function")return Promise.resolve({saved:false,reason:"not-started"});
  return Promise.resolve(operation).then(function(){
    const receipt=BsaveOperationReceipts.get(operation);
    return receipt?receipt():{saved:false,reason:"not-confirmed"};
  },function(){return {saved:false,reason:"not-confirmed"}});
}
function isSaveUserDataPending(){
  for(const operation of BsavePendingOperations)if(saveReceiptScopeCurrent(operation.scope,operation.outcome()))return true;
  return false;
}
function BsavePayloadKey(payload){
  // The collector refreshes this transport timestamp on every invocation.
  // Keep every other field, and capture the key before the vault merges into
  // the payload. New form/history data must reach the vault's existing queue.
  try{const comparable=Object.assign({},payload);delete comparable.timestampISO;return JSON.stringify(comparable)}catch{return null}
}
function BsaveFeedbackCurrent(options,result){
  const feedback=r.VildaSaveFeedback,scope=options&&options.__vildaSaveFeedbackScope;
  if(!scope||!feedback||typeof feedback.isCurrent!=="function")return!0;
  try{return feedback.isCurrent(scope,result||{})}catch{return!1}
}
function BsaveNotifyFailed(options,message){
  if(!BsaveFeedbackCurrent(options))return;
  const indicator=r.VildaSaveStatusIndicator;
  if(indicator&&typeof indicator.notifySaveFailed==="function")indicator.notifySaveFailed(message);
}
// Only the real own-save completion may explain the legacy zero-years fallback.
// This RAM witness is never a persisted baseline or general save authority.
let ownSaveBlankAgeWitness=null;
function saveBlankAgeBasis(){
  try{
    const age=f("age"),months=f("ageMonths");
    if(!age||String(age.value??"").trim()!==""||Bd0()||Bd2()!=null)return null;
    const monthValue=months?String(months.value??""):"",monthNumber=N(monthValue);
    if(monthNumber!==null&&monthNumber!==0)return null;
    return {age:age,months:months,ageValue:String(age.value??""),monthValue:monthValue};
  }catch(_){return null}
}
function sameSaveBlankAgeBasis(a,b){return !!(a&&b&&a.age===b.age&&a.months===b.months&&a.ageValue===b.ageValue&&a.monthValue===b.monthValue)}
function rememberOwnSaveBlankAge(start,scope,result,payload){
  ownSaveBlankAgeWitness=null;
  try{
    const user=payload&&payload.user;
    if(!sameSaveBlankAgeBasis(start,saveBlankAgeBasis())||!saveReceiptScopeCurrent(scope,result)||
      !result||!result.patientId||!user||user.age!==0||user.ageMonths!==0||user.dobISO||user.ageWeeks!=null)return;
    ownSaveBlankAgeWitness={scope:scope,result:{patientId:result.patientId},basis:start,
      loaded:r.lastLoadedData,marker:r.__vildaOstatniWlasnyZapis,selector:{patientId:result.patientId,snapshotId:result.snapshotId,applySequence:scope.applySequence}};
  }catch(_){ownSaveBlankAgeWitness=null}
}
function getOwnSaveBlankAgeComparison(){
  try{
    const witness=ownSaveBlankAgeWitness;
    if(!witness||!saveReceiptScopeCurrent(witness.scope,witness.result)||mainSessionPatientId()!==witness.result.patientId||
      r.lastLoadedData!==witness.loaded||r.__vildaOstatniWlasnyZapis!==witness.marker||
      !sameSaveBlankAgeBasis(witness.basis,saveBlankAgeBasis()))return null;
    const committed=getCommittedSaveWitness(witness.selector);
    return committed?{patientId:committed.patientId,sourcePatientId:committed.sourcePatientId,payload:committed.payload}:null;
  }catch(_){return null}
}
function captureSaveFeedbackOptions(e){
const t=Object.assign({},e&&typeof e==="object"?e:{});
// Readiness refusals use the same explicit-Save feedback as accepted saves.
// Capturing its UI scope does not collect or mutate patient data.
try{const feedback=r.VildaSaveFeedback;if(feedback&&typeof feedback.capture==="function")t.__vildaSaveFeedbackScope=feedback.capture()}catch{}
return t;
}
function qe(e){
const t=captureSaveFeedbackOptions(e);
const writer=t[MENU_VISIT_WRITER]||homeVisitWriter();
const labSubmission=t.documentSubmissionCurrent&&r.VildaHomeEncounter?.ownsLabDraft?.(t.collectUserData);
const visitAction=usesHomeVisitForm()||labSubmission||t[MENU_VISIT_WRITER]?homeVisitAction(writer):unavailableEncounterAction();
const homeEncounter=visitAction&&(r.VildaHomeEncounter||writer?.encounter);
function ownsVisit(){
  if(t.documentSubmissionCurrent&&!t.documentSubmissionCurrent())return false;
  if(!visitAction)return true;
  return !!(visitAction.visitId&&(!writer||writer.isCurrent())&&homeEncounter&&homeEncounter.canSave(visitAction.patientId)&&
    homeEncounter.state(visitAction.patientId).visitId===visitAction.visitId);
}
if(!ownsVisit()){O(Bkotw(),visitAction.reason,t,{ton:"uwaga"});return null}
t.__vildaSaveFeedbackRetry=function(){return ownsVisit()?saveFormAction(e):null};
const entryReadiness=getSaveReadiness(EXPLICIT_SAVE_READINESS);
if(!entryReadiness.ready){O(Bkotw(),saveReadinessMessage(entryReadiness.reason),t,{ton:entryReadiness.reason==="vault-unavailable"?"blad":"uwaga"});return null}
const saveBlankAgeStart=saveBlankAgeBasis();
const saveApplySequence=vildaApplyLoadedDataSequence;
const saveReceiptScope=captureSaveReceiptScope(r.VildaVault,saveApplySequence);
if(!saveReceiptScope||!saveReceiptScopeCurrent(saveReceiptScope)){O(Bkotw(),saveReadinessMessage("owner-unavailable"),t,{ton:"uwaga"});return null}
const saveWriterAuthority=captureMainSessionWriteAuthority(),captureSequence=nativeUserDataCaptureSequence;
// Custom document submissions already carry their own scoped clinical record.
// Only a native Save may finish a calculator job in the currently owned form.
const pending={};
if(typeof t.collectUserData!=="function"&&mainSessionWriteAuthorityCurrent(saveWriterAuthority)&&!prepareWorkingVisitIntake(visitAction?.patientId,visitAction?.visitId,pending)){
  O(Bkotw(),pending.message||"Nie udało się potwierdzić historii pomiarów. Sprawdź dane wizyty i zapisz ponownie.",t,{ton:"uwaga"});return null;
}
const a=typeof t.collectUserData=="function"?t.collectUserData():Ee(t),collectedSequence=nativeUserDataCaptureSequence;
if(visitAction&&(!a?.visit||a.visit.patientId!==visitAction.patientId||a.visit.visitId!==visitAction.visitId)){
  O(Bkotw(),"Formularz nie odpowiada otwartej wizycie.",t,{ton:"uwaga"});return null;
}
const o=Bkotw(),nativeSequence=nativeUserDataCaptures.get(a)||0,nativeSave=nativeSequence>captureSequence&&nativeSequence<=collectedSequence,nativeSaveCarryFence={};
if(nativeSave&&(!mainSessionWriteAuthorityCurrent(saveWriterAuthority)||!prepareNativeSaveCarry(a,saveReceiptScope,nativeSaveCarryFence)||!applyDocProVisitIntake(a))){
  O(o,"Nie można potwierdzić wszystkich danych tej wizyty. Wczytaj pacjenta ponownie przed zapisem.",t,{ton:"uwaga"});return null;
}
// In PRO a new person is saved in Gabinet, where the unsaved-data window already asks.
if(nativeSave&&!visitAction&&!settleRenalSpecimenForSave(a,nativeSaveCarryFence,saveReceiptScope,saveWriterAuthority)){
  O(o,"Nie można potwierdzić wszystkich danych tej wizyty. Wczytaj pacjenta ponownie przed zapisem.",t,{ton:"uwaga"});return null;
}
if(growthSourceConflict(a,nativeSaveCarryFence.payloadJSON)){
  O(o,growthSourceProblem,t,{ton:"uwaga"});return null;
}
if(growthPairConflict(a)||nativeSave&&liveGrowthPairConflict(a.visit)){
  O(o,growthPairProblem,t,{ton:"uwaga"});return null;
}
if(!acceptsGrowthWrite(a)){
  O(o,"Nie można potwierdzić źródła pomiarów. Otwórz ponownie właściwą wizytę.",t,{ton:"uwaga"});return null;
}
const savePayloadKey=BsavePayloadKey(a);
const submittedMergeHistory=nativeSave?{history:mergeHistoryState(),visitId:a.visit?.visitId,boneAge:de(a.advanced?.boneAgeContext),points:treatmentListsState()}:null;
const collectedReadiness=getSaveReadiness(EXPLICIT_SAVE_READINESS);
if(!collectedReadiness.ready||saveReceiptScope&&!saveReceiptScopeCurrent(saveReceiptScope)){O(o,saveReadinessMessage(collectedReadiness.reason||"owner-unavailable"),t,{ton:"uwaga"});return null}
if(t.__vildaSaveFeedbackScope&&savePayloadKey!==null&&BsaveInFlight&&BsaveInFlight.payloadKey===savePayloadKey&&(!BsaveInFlight.scope||saveReceiptScopeCurrent(BsaveInFlight.scope))&&BsaveFeedbackCurrent(BsaveInFlight.options))return BsaveInFlight.promise;
let visitEdit;
try{
  visitEdit=homeEncounter&&homeEncounter.revisionTarget(a,t.correctionReview);
  if(visitEdit&&writer){const original=visitEdit;visitEdit={...original,isCurrent:()=>writer.isCurrent()&&original.isCurrent()}}
}
catch(error){O(o,error.message,t,{ton:"uwaga"});return null}
const Bb=Bbraki(a).filter(function(field){return !homeEncounter||!homeEncounter.optionalField(a,field.id,r.document)});if(Bb.length)return O(o,Bkomunikat(Bb),t,{ton:"blad",pola:Bb}),Bwskaz(Bb),null;const n=r.VildaVault;if(r.VildaGuestMode===!0)return O(o,"Zaloguj si\u0119, aby zapisywa\u0107 dane pacjent\xF3w.",t,{ton:"uwaga"}),null;if(!n||typeof n.isUnlocked!="function")return O(o,"Brak modu\u0142u zapisu \u2014 od\u015Bwie\u017C stron\u0119.",t,{ton:"blad"}),null;if(!n.isUnlocked())return O(o,"Zaloguj si\u0119, aby zapisa\u0107 dane pacjent\xF3w.",t,{ton:"uwaga"}),null;try{et(a)}catch(s){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("vilda_data_import_export",s,{module:"saveUserData:k1v2-strip"})}if(t.__vildaSaveFeedbackScope)O(o,"Zapisywanie danych…",t,{ton:"info",pending:!0});
const sameVisit=homeEncounter&&homeEncounter.captureReceipt?.(visitAction.patientId,visitAction.visitId,
  !labSubmission&&!t[MENU_VISIT_WRITER]);
if(homeEncounter&&(typeof sameVisit!=="function"||typeof r.VildaVault.visitContentDigest!=="function"||
    writer&&typeof writer.receiptCurrent!=="function")){
  O(o,"Nie zapisano wizyty. Na stronie są różne wersje aplikacji. Sprawdź niezapisane zmiany przed odświeżeniem strony.",t,{ton:"uwaga"});
  return null;
}
const operationSequence=++saveOperationSequence;
let submittedSaveFailure=null,firstClcrSave=false,clcrRetry=false,acceptedHistory=false,savedStudyLists=false;
let saveReceipt={saved:false,reason:saveReceiptScope?"not-confirmed":"scope-unavailable"};
const saveOperation=Promise.resolve().then(async function(){
// A queued save still belongs to its captured owner, panel and patient.
if(!acceptsGrowthWrite(a)||saveReceiptScope&&!saveReceiptScopeCurrent(saveReceiptScope)||nativeSave&&!mainSessionWriteAuthorityCurrent(saveWriterAuthority)){const scopeError=new Error("Save session changed");scopeError.code="SESSION_CHANGED";throw scopeError}
const queuedReadiness=getSaveReadiness(EXPLICIT_SAVE_READINESS);
if(!queuedReadiness.ready){const readinessError=new Error(saveReadinessMessage(queuedReadiness.reason));readinessError.code="SAVE_NOT_READY";throw readinessError}
var Bb0={};
// P14. Glowny „Zapisz" nie zna wersji rekordu, na ktorej pracuje lekarz — zna za to
// TRESC wczytana do formularza. Sejf porownuje ja z glowa rekordu i pyta tylko wtedy,
// gdy w bazie siedzi pomiar, ktorego nie bylo ani w tej kopii, ani w zapisie.
try{r.lastLoadedData&&typeof r.lastLoadedData=="object"&&(Bb0=activeGrowthPayload(r.lastLoadedData))}catch(Bb1){l("vilda_data_import_export:saveUserData:baseline",Bb1)}
var Be3=BdupId(a,r),Be4={baselinePayload:Bb0,przyjeteZBazy:{patientId:Bb4,wiersze:Bb5},/* P-ZAPISY-DWIE-KARTY: zapis tego pacjenta trwa w innej karcie (albo panelu powloki) - sejf czeka na niego najwyzej 30 s */onLockWait:function(){if(saveReceiptScope&&!saveReceiptScopeCurrent(saveReceiptScope))return;O(o,"Czekam \u2014 ten pacjent jest zapisywany w innej karcie",t,{ton:"uwaga"})}};/* P-BRAMA-WIEK-DZIEN: formularza wizyty nie ma na ekranie, wiec nie ma gdzie zapytac ani dokad przyjac danych */if(labSubmission||t[MENU_VISIT_WRITER]||saveQuestionHidden())Be4.przyjeteZBazy.bezOkna=!0;/* P-ZAPIS-USUNIETEJ (A13): ponowienie po odmowie (ta sama baza formularza) — do karty docelowej scalenia z dopisaniem jej wierszy, bez pytania; po usunieciu albo przy nieznanym celu bez id odrzuconej karty; przy innej tozsamosci karty docelowej bez zapisu. Wersja z wlasnego ostatniego zapisu pomaga sejfowi wskazac karte docelowa. */var Bzu_k=Bzu_odm&&Bzu_odm.lld===r.lastLoadedData?Bzu_odm:null;if(Bzu_k){if(Bzu_k.y&&!Bzu_k.tenSam)throw Bzu_k.blad;Bzu_k.y?(Be3=Bzu_k.y,Be4.dolaczPoScaleniu=Bzu_k.x):Be3===Bzu_k.x&&(Be3=null)}try{var Bzu_w=r.__vildaOstatniWlasnyZapis;Be3&&Bzu_w&&Bzu_w.patientId===Be3&&typeof Bzu_w.snapshotId=="string"&&Bzu_w.snapshotId&&(Be4.znaneWersje=[Bzu_w.snapshotId])}catch(Bzu_x){}Be3&&(Be4.patientId=Be3);/* P-BRAMA-MIESIAC: pierwszy zapis nowej wizyty Gabinetu podaje sejfowi wersje (snapshotId, rev, updatedAtISO), z ktorej otwarto formularz. Sejf pomija porownanie tresci P14 tylko wtedy, gdy glowa rekordu jest wciaz dokladnie ta wersja (ten sam snapshotId, rev i chwila zmiany updatedAtISO). */try{var Bgz_zr=!visitEdit&&homeEncounter&&typeof homeEncounter.sourceVersion=="function"?homeEncounter.sourceVersion(a):null;Be3&&Bgz_zr&&Bgz_zr.patientId===Be3&&(Be4.zrodloWizyty={snapshotId:Bgz_zr.snapshotId,rev:Bgz_zr.rev,updatedAtISO:Bgz_zr.updatedAtISO,openedAtISO:Bgz_zr.openedAtISO,contentDigest:Bgz_zr.contentDigest,profileRevisionId:Bgz_zr.profileRevisionId})}catch(Bgz_x){l("vilda_data_import_export:saveUserData:sourceVersion",Bgz_x)}try{
if(visitAction&&(!ownsVisit()||Be3!==visitAction.patientId||a.visit?.patientId!==Be3||a.visit.visitId!==visitAction.visitId))throw new Error("Kontekst zapisywanej wizyty uległ zmianie.");
if(visitEdit&&(!visitEdit.isCurrent()||visitEdit.patientId!==Be3))throw new Error("Kontekst edytowanej wizyty uległ zmianie.");
// Unbound data (including an imported JSON file) must never be attached to a
// chart by name alone. An existing visit with a different owner is not a new one.
if(Bzu_k?.detachedVisitId&&(a.visit?.visitId!==Bzu_k.detachedVisitId||saveReceiptScope.patientId||a.visit.patientId||
     !compatibleMainSessionIdentity(a,Bb0,false))||
   !Bzu_k&&(conflictsWithPatient(a,Be3)||saveReceiptScope.patientId&&conflictsWithPatient(Bb0,saveReceiptScope.patientId))){
  throw new Error("Nie można potwierdzić kartoteki tej wizyty. Wczytaj pacjenta ponownie.");
}
if(nativeSave&&a.visit?.visitId&&r.VildaVisitContext&&
   r.VildaVisitContext.capture(null,{patientId:a.visit.patientId,readOnly:true})?.visitId!==a.visit.visitId){
  throw new Error("Nie można potwierdzić kartoteki tej wizyty. Wczytaj pacjenta ponownie.");
}
if(!Be3)Be4.requirePatientChoice=true;
if(nativeSave&&!homeEncounter&&nativeSaveCarryFence.payloadJSON){
  const prior=JSON.parse(nativeSaveCarryFence.payloadJSON);
  // Po scaleniu X z Y kopia sprzed autozapisu może jeszcze zawierać dowód
  // dla X. Nie wolno go użyć do Y. Ponowienie wymaga potwierdzonego
  // odpięcia z A13, tej samej kopii oraz zgodności tożsamości w sejfie.
  if(Bzu_k?.clcrMerge){
    const visitId=Bzu_k.detachedVisitId;
    const history=submittedMergeHistory.history;
    const isCurrent=()=>Bzu_odm===Bzu_k&&Bzu_k.lld===r.lastLoadedData&&
      mergeHistoryState()===history&&
      mainSessionWriteAuthorityCurrent(saveWriterAuthority)&&
      nativeMainCarryFenceCurrent(nativeSaveCarryFence,saveReceiptScope,nativeSaveCarryFence.adapter)&&
      r.VildaVisitContext.capture(null,{patientId:null,readOnly:true})?.visitId===visitId;
    if(!visitId||a.visit?.visitId!==visitId||saveReceiptScope.patientId||a.visit.patientId||
       !Bzu_k.clcrWitness||!Bzu_k.tenSam||!Bzu_k.y||Be3!==Bzu_k.y||Be4.dolaczPoScaleniu!==Bzu_k.x||
       (prior?._vildaClcrSource&&(Bzu_k.clcrWitness!==nativeSaveCarryFence.witness||prior.visit?.patientId!==Bzu_k.x))||
       !isCurrent())throw new Error("Sprawdź otwartą wizytę w Gabinecie.");
    Be4.firstVisit={patientId:Be3,visitId,isCurrent,clcrMerge:Bzu_k.blad};
    clcrRetry=true;
  }else if(prior?._vildaClcrSource&&!committedClcrVisit(a.visit)){
    if(!sameIdentifiedVisit(a.visit,prior.visit))throw new Error("Sprawdź otwartą wizytę w Gabinecie.");
    await bindFirstClcrSave(prior._vildaClcrSource,a.visit,saveReceiptScope,saveWriterAuthority,Be4);
    firstClcrSave=true;
  }
}
if(sameVisit&&!visitEdit){
  if(!Be4.zrodloWizyty||!sameVisit()||!ownsVisit())throw new Error("Otwórz ponownie kartę pacjenta przed zapisaniem nowej wizyty.");
  Be4.firstVisit={patientId:visitAction.patientId,visitId:visitAction.visitId,isCurrent:()=>sameVisit()&&ownsVisit()};
}
if(visitEdit?.resolveVisitConflict&&!t.correctionReview.matches(a))throw new Error("Formularz zmienił się. Porównaj korekty ponownie.");
if(growthPairConflict(a))throw new Error(growthPairProblem);
guardFirstVisitGrowth(a,Be4.firstVisit);
const write=visitEdit?n.updateSnapshotPayload(Be3,visitEdit.snapshotId,a,{expectedVisit:visitEdit,onLockWait:Be4.onLockWait}):n.savePatient(a,Be4);
return Promise.resolve(write).catch(function(error){submittedSaveFailure={error:error,patientId:Be3};throw error})}catch(error){submittedSaveFailure={error:error,patientId:Be3};throw error}}).then(function(s){
try{
// Durable completion from a previous owner must not publish into the new UI.
if(saveReceiptScope&&!saveReceiptScopeCurrent(saveReceiptScope,s))return;
if(sameVisit&&(!sameVisit()||writer&&!writer.receiptCurrent()))return;
if(s&&s.patientId&&saveReceiptScopeCurrent(saveReceiptScope,s)){
  saveReceipt={saved:true,patientId:s.patientId,snapshotId:s.snapshotId||null,referenceVerified:false};
  // A delayed older completion must not replace a newer own committed base.
  if(operationSequence<latestCommittedSaveSequence)return;
  latestCommittedSaveSequence=operationSequence;
  saveReceipt.referenceVerified=!!rememberCommittedSave(saveReceiptScope,s,operationSequence);
  acceptedHistory=!!(submittedMergeHistory&&s.przyjeteZBazy?.length);
  if(saveReceipt.referenceVerified&&r.VildaVisitContext){
    const committed=JSON.parse(committedSaveWitness.payloadJSON);
    if(acceptedHistory&&!acceptedVisitCurrent(submittedMergeHistory,committed,saveReceiptScope,s,saveWriterAuthority)){
      saveReceipt.referenceVerified=false;
    }
    if(saveReceipt.referenceVerified)committedVisitPublication={scope:saveReceiptScope,result:s,payload:committed};
    const visit=saveReceipt.referenceVerified&&r.VildaVisitContext.commit(committed,s.patientId);
    if(visit){
      rememberVisitGrowth(committed,visit);
      if(ownsGhVisit(visitGhRecord,visit)){
        visitGhRecord.saved=committed.ghCalculation||null;
        if(visitGhRecord.saved||visitGhRecord.result)notifyVisitGhCalculation();
      }
      a.visit=visit;
      if(!freeGrowth())savedStudyLists=r.VildaBoneAge?.keepSavedLists?.(committed.advanced?.boneAgeContext)===true;
      if(homeEncounter){
        const source = committedSaveWitness.committedSource;
        const digest = saveReceiptScope.vault.visitContentDigest?.(source).catch(() => null);
        homeEncounter.saved(s.patientId,s.snapshotId,visit.visitId,s.visitRevision,source,writer?.menuTicket,digest);
      }
    }
  }
  if(nativeSave&&saveReceipt.referenceVerified)continueNativeWriterAfterOwnSave(saveReceiptScope,s,saveWriterAuthority,nativeSaveCarryFence);
  if(acceptedHistory){
    let restored=false;
    try{
      restored=saveReceipt.referenceVerified&&committedVisitPublication&&
        restoreAcceptedMergeHistory(submittedMergeHistory,s,saveReceiptScope,saveWriterAuthority);
      if(restored){
        committedVisitPublication.acceptedHistory={
          authority:saveWriterAuthority,sections:new Set(s.przyjeteZBazy.map(item=>item.gdzie))
        };
        // A13 is now bound by this receipt. Never persist the new comparison
        // base while F5 could still recover a draft missing the accepted rows.
        Bzu_odm=null;
        restored=oe({force:true},saveWriterAuthority);
        if(restored)saveReceipt.acceptedHistory=true;
      }
    }
    catch(error){restored=false;l("vilda_data_import_export:accepted-merge-history",error)}
    if(!restored){
      // Announce the committed ID but never let the partial form publish a
      // draft or replace the comparison base until a fresh load or Clear.
      saveReceipt.referenceVerified=false;
      if(!saveReceiptScopeCurrent(saveReceiptScope,s)||!mainSessionWriteAuthorityCurrent(saveWriterAuthority)||
         latestCommittedSaveSequence!==operationSequence)return;
      committedSaveWitness=null;
      mainSessionOwnerConflict=true;
    }
  }
}
Bzu_odm=null;
// Accepted rows are now editable. The legacy fallback for absent rows must
// not silently resurrect one when the user explicitly deletes it later.
if(clcrRetry||acceptedHistory){Bb4=null;Bb5=[]}
else{
// Kontrola koncowa. Wiersze, ktore lekarz przyjal z bazy, trafily do rekordu, ale nie
// do formularza — formularz pokazuje stan sprzed przyjecia. Zapamietujemy je, zeby
// kolejny „Zapisz" w tej samej wizycie ani nie pytal o to samo drugi raz, ani nie
// potraktowal ich braku w formularzu jako swiadomego skasowania. Pamiec jest zwiazana
// z pacjentem, wiec wczytanie innego rekordu unieważnia ja sama z siebie.
try{if(s&&Array.isArray(s.przyjeteZBazy)&&s.przyjeteZBazy.length){s.patientId!==Bb4&&(Bb4=s.patientId,Bb5=[]);s.przyjeteZBazy.forEach(function(Bb7){const Bb8=Bb7&&Bb7.gdzie?(Bb7.usuniety?"-":"")+Bb7.gdzie+"|"+String(Bb7.pomiar&&Bb7.pomiar.ageMonths):"";if(Bb7&&Bb7.gdzie in TREATMENT_LISTS){/* P-GH-PUNKT-DWA-URZADZENIA: an accepted point is known by its ID. */Bb5=Bb5.filter(function(Bb9){return Bb9.gdzie!==Bb7.gdzie||String(Bb9.pomiar.id)!==String(Bb7.pomiar.id)});Bb5.push(Bb7);return}Bb8&&!Bb5.some(function(Bb9){return(Bb9.usuniety?"-":"")+Bb9.gdzie+"|"+String(Bb9.pomiar&&Bb9.pomiar.ageMonths)===Bb8})&&Bb5.push(Bb7)})}}catch(Bb3){l("vilda_data_import_export:saveUserData:pamiec-przyjetych",Bb3)}

}
if(!(clcrRetry||acceptedHistory)||saveReceipt.referenceVerified){
// P-ODSWIEZENIE (zgloszenie wlasciciela 2026-09-15), czesc 1: po WLASNYM zapisie linia bazowa
// (`lastLoadedData`) zostawala rekordem Z CHWILI WCZYTANIA. Nastepny „Zapisz" porownywal ja
// z glowa rekordu i pomiar, ktory lekarz sam dopisal w poprzednim zapisie, uchodzil za
// „dopisany gdzie indziej" — okno „Ktos inny zmienil ten rekord" u lekarza pracujacego
// samemu, a „Zapisz to, co w formularzu" kasowalo jego wlasny wiersz. Od teraz baza = zapisany
// payload (sejf modyfikuje `a` w miejscu: scalone wiersze i anti-clobber juz w nim sa), a kopia
// w persistence (`loadedComparisonData`) jest odswiezana od razu, zeby F5 nie wrocil do starej.
// P-ZAPIS-PRZED-ODTWORZENIEM (zlecenie wlasciciela 2026-10-28): udany zapis pacjenta zamyka startowe odtworzenie
// sesji tej strony (Ke), tak jak wczytanie pacjenta (P-SWIEZE-WCZYTANIE). Odtworzenie rusza dwie klatki animacji po
// DOMContentLoaded (pod obciazeniem, w karcie w tle albo pod zegarem testu — pozniej); gdy przyszlo dopiero po pierwszym
// zapisie nowego pacjenta, warunek „formularz wypelniony, a nikt nie jest wczytany” juz go nie zatrzymywal (zapis ustawia
// biezacego pacjenta) i migawka sesji sprzed zapisu (np. 38 kg / 133 cm) nadpisywala wpisany juz drugi pomiar (40 kg /
// 135 cm). Zapisany formularz jest pozniejszy niz kazda migawka sesji sprzed zapisu; od zapisu Gp_k nie blokuje juz
// zapisu sesji, wiec migawka idzie za formularzem. Tylko zapis z identyfikatorem pacjenta (ta sama galaz co
// success:true). Jawne vildaSession.restore() (Ke=!1) dziala jak dotad.
// Rejestr: docs/clinical/ALGORITHMS.md, P-ZAPIS-PRZED-ODTWORZENIEM.
try{if(s&&s.patientId){Ke=!0;cancelPendingMainSessionRestore();cancelMainSessionRestoreFinalizer();r.lastLoadedData=JSON.parse(JSON.stringify(a));/* P-FORMULARZ-BEZ-KARTY: zapisany plik jest juz karta, nie niezaleznym plikiem (wyjatek kwalifikatora „bez karty” i przycisk odtworzenia pliku wygasaja). */homeFileRestorePresentation(false);settleInitialMainSessionRestore(true,"superseded-save");BpotwierdzStanPoZapisie();r.__vildaOstatniWlasnyZapis={patientId:s.patientId,snapshotId:s.snapshotId||null,kiedy:Date.now()};try{typeof r.vildaPersistFlushNow=="function"&&r.vildaPersistFlushNow({force:!0})}catch(Bo1){l("vilda_data_import_export:saveUserData:baza-flush",Bo1)}}}catch(Bo0){l("vilda_data_import_export:saveUserData:baza-po-zapisie",Bo0)}

}
// P-TOZSAMOSC-PYTAJ (2026-09-14): ostrzezenie o imienniku nalezy sie TYLKO wtedy, gdy
// o zalozeniu nowego pacjenta zdecydowal automat. Gdy lekarz sam wybral w oknie „Ktory to
// pacjent?", przypominanie mu o tym jest strofowaniem, nie informacja — wiec meldujemy zapis
// i zaznaczamy, ze to byla jego decyzja.
const d=s&&s.header&&s.header.name?s.header.name:a.name,Bz5=s&&s.collision&&s.collision.ambiguous?s.collision:null,p=!!(s&&s.isNew&&Bz5&&!Bz5.rozstrzygniete),Bz6=!!(s&&s.isNew&&Bz5&&Bz5.rozstrzygniete&&Bz5.decyzja==="nowy"),h=s&&s.isNew?p?"Zapisano jako NOWY pacjent: "+d+". Uwaga: istnieje ju\u017C pacjent o tym nazwisku \u2014 rozr\xF3\u017Cnij ich dat\u0105 urodzenia, by unikn\u0105\u0107 pomy\u0142ki.":Bz6?"Zapisano jako nowego pacjenta: "+d+" \u2014 zgodnie z Twoim wyborem.":"Zapisano nowego pacjenta: "+d+".":(visitEdit && homeEncounter?.currentCorrectionMessage?.(s?.patientId)) || "Zapisano dane pacjenta "+d+".",Bs3=s&&s.isNew?p?"uwaga":"nowy":"ok";try{s&&s.patientId&&typeof r.CustomEvent=="function"&&r.document&&r.document.dispatchEvent(new r.CustomEvent("vilda:patient-loaded",{detail:{patientId:s.patientId,savedAtISO:s&&s.savedAtISO||null,snapshotCount:s&&s.snapshotCount||null,name:d,source:"save",snapshotId:s.snapshotId||null,referenceVerified:saveReceipt.referenceVerified===true,applySequence:saveApplySequence}}))}catch(S){l("vilda_data_import_export:saveUserData:dispatch-patient-loaded",S)}if(saveReceipt.saved&&!saveReceipt.referenceVerified){
  const verificationMessage="Dane zapisano, ale nie udało się zweryfikować zapisanego stanu. Otwórz pacjenta ponownie.";
  BsaveNotifyFailed(t,verificationMessage);O(o,verificationMessage,t,{ton:"blad",patientId:s.patientId});
}else{
  O(o,h,t,{ton:Bs3,success:!!(s&&s.patientId),patientId:s&&s.patientId||null,patientName:d,kiedy:s&&s.savedAtISO?new Date(s.savedAtISO):new Date()});
  if(saveReceipt.referenceVerified){adoptAcceptedPatientLoadAfterOwnSave(saveReceiptScope,s);adoptNativeSaveCarryAfterOwnSave(saveReceiptScope,s);rememberOwnSaveBlankAge(saveBlankAgeStart,saveReceiptScope,s,JSON.parse(committedSaveWitness.payloadJSON));}
  // P-WIEK-KOSTNY-ODCZYT: the record knew a study pointed out on another device. The open visit now counts it too.
  if(savedStudyLists&&!acceptedHistory)try{r.calculateGrowthAdvanced?.()}catch(error){l("vilda_data_import_export:saved-study-lists",error)}
  // Publish the new generation immediately, even when the last keystroke's
  // autosave has already run. Hidden menu and Lab sources must never write.
  if(nativeSave&&!acceptedHistory&&(homeEncounter?.draftForSession||firstClcrSave||clcrRetry)&&saveReceipt.referenceVerified&&
     saveReceiptScopeCurrent(saveReceiptScope,s)&&mainSessionWriteAuthorityCurrent(saveWriterAuthority)){
    try{oe({force:true},saveWriterAuthority)}
    catch(_){markUnconfirmedMainSessionWrite(saveWriterAuthority)}
  }
}
}finally{committedVisitPublication=null}
}).catch(function(s){saveReceipt={saved:false,reason:"not-confirmed"};if(saveReceiptScope&&!saveReceiptScopeCurrent(saveReceiptScope))return;/* P-SESJA-ZAPISU: zapis przerwany blokada sejfu albo zmiana konta nalezal do poprzedniej sesji — bez komunikatu i bez czerwonego wskaznika. */if(s&&s.code==="SESSION_CHANGED"){l("vilda_data_import_export:saveUserData:session-changed",s);return}if(s&&s.code==="VISIT_REVISION_CHANGED"){saveReceipt.reason="visit-revision-changed";BsaveNotifyFailed(t,s.message);O(o,s.message,t,{ton:"uwaga"});return}if(s&&s.code==="SAVE_NOT_READY"){saveReceipt.reason="not-ready";BsaveNotifyFailed(t,s.message);O(o,s.message,t,{ton:"uwaga"});return}if(s&&s.code==="MEASUREMENTS_CHANGED_ELSEWHERE"){saveReceipt.reason="measurements-changed";O(o,"Nie zapisano wizyty, bo pomiary lub leczenie tego pacjenta zmieniono w innym oknie, na innym urządzeniu albo przez synchronizację. Kliknij „Wróć do wizyty”, a potem „Zapisz zmiany”.",t,{ton:"uwaga"});return}if(s&&s.vildaSaveAborted===!0){saveReceipt.reason="cancelled";O(o,"Zapis anulowany \u2014 nic nie zmieniono.",t,{ton:"info"});return}/* P-ZAPISY-DWIE-KARTY: po 30 s czekania na zapis w innej karcie sejf niczego nie zapisal; formularz zostaje, chip przechodzi w blad. *//* P-ZAPIS-USUNIETEJ (A13): sejf odmowil zapisu do karty usunietej albo scalonej. Nic nie zapisano; formularz i baza zostaja. Okno przestaje celowac w te karte (klucze czyszczone tylko, gdy wskazuja wlasnie ja). Pamietamy odmowe dla tej samej bazy formularza: nastepny „Zapisz dane” trafi do karty docelowej scalenia (gdy tozsamosc sie zgadza), do zwyklego dopasowania (karta usunieta albo nieznany cel) albo nie zapisze nic (inna tozsamosc karty docelowej). */if(s&&s.code==="PATIENT_DELETED"){const saveFailureCurrent=BsaveFeedbackCurrent(t);const rejectedCarry=nativeSave?captureOwnRejectedSaveCarry(s,submittedSaveFailure,saveReceiptScope,saveWriterAuthority):null;Bzu_odm={x:s.patientId||null,y:s.mergedIntoPatientId||null,tenSam:s.mergedIntoSameIdentity===!0,lld:r.lastLoadedData,blad:s};
let patientSelectionRemoved=false;
try{
  if(s.patientId&&r._vildaCurrentPatientId===s.patientId)r._vildaCurrentPatientId=null;
  const Bzu_ss=r.sessionStorage;
  if(Bzu_ss&&s.patientId&&Bzu_ss.getItem("vildaCurrentPatientId")===s.patientId){
    Bzu_ss.removeItem("vildaCurrentPatientId");patientSelectionRemoved=true;
  }
}catch(Bzu_e){l("vilda_data_import_export:saveUserData:odmowa-klucze",Bzu_e)}
if(firstClcrSave&&Bzu_odm.y)Bzu_odm.clcrMerge=true;
continueOwnRejectedSaveCarry(rejectedCarry,firstClcrSave?nativeSaveCarryFence.payloadJSON:null);
if(patientSelectionRemoved)notifyPatientLoadPresentation();
try{const Bzu_si=r&&r.VildaSaveStatusIndicator;saveFailureCurrent&&Bzu_si&&typeof Bzu_si.notifySaveFailed=="function"&&Bzu_si.notifySaveFailed(s.mergedIntoPatientId?"pacjent scalony z inn\u0105 kart\u0105":"pacjent usuni\u0119ty")}catch(Bzu_e){l("vilda_data_import_export:saveUserData:status-odmowa",Bzu_e)}const Bzu_n=s.mergedIntoName||"bez nazwy";O(o,s.mergedIntoPatientId?s.mergedIntoSameIdentity===!0?"Nie zapisano \u2014 tego pacjenta scalono z kart\u0105 \u201E"+Bzu_n+"\u201D. Dane w formularzu zosta\u0142y. Kliknij \u201EZapisz dane\u201D jeszcze raz, aby dopisa\u0107 je do tamtej karty.":"Nie zapisano \u2014 tego pacjenta scalono z kart\u0105 \u201E"+Bzu_n+"\u201D, kt\u00F3ra ma inne nazwisko albo dat\u0119 urodzenia. Dane w formularzu zosta\u0142y. Otw\u00F3rz tamt\u0105 kart\u0119 z listy pacjent\u00F3w i wpisz w niej nowe dane.":"Nie zapisano \u2014 tego pacjenta usuni\u0119to albo scalono z inn\u0105 kart\u0105. Dane w formularzu zosta\u0142y. Kliknij \u201EZapisz dane\u201D jeszcze raz \u2014 aplikacja dobierze kart\u0119 tak jak przy ka\u017Cdym zapisie.",t,Object.assign({ton:"blad"},saveFailureCurrent?{patientId:null}:{}));return}if(s&&s.vildaSaveBusy===!0){try{BsaveNotifyFailed(t,"pacjent zapisywany w innej karcie")}catch(Bs7){l("vilda_data_import_export:saveUserData:status-busy",Bs7)}O(o,"Nie zapisano \u2014 ten pacjent jest nadal zapisywany w innej karcie. Doko\u0144cz tam zapis i kliknij \u201EZapisz dane\u201D ponownie.",t,{ton:"blad"});return}
// P-PASEK-STATUSU: chip „Pacjent" mial stan ERROR (czerwony gradient, tekst, pole na
// przyczyne), ale `c(i.ERROR)` nie bylo wolane ani razu w calym repozytorium — nieudany
// zapis nie zmienial nawet koloru. Tu jest jedyne miejsce, ktore o tej awarii wie.
l("vilda_data_import_export:saveUserData:vault",s),function(){try{BsaveNotifyFailed(t,s&&s.message?s.message:null)}catch(Bs5){l("vilda_data_import_export:saveUserData:status-error",Bs5)}}(),O(o,"Nie uda\u0142o si\u0119 zapisa\u0107 pacjenta: "+(s&&s.message?s.message:"b\u0142\u0105d"),t,{ton:"blad"})})
// P-ZAPIS-OBIETNICA (zlecenie wlasciciela 2026-09-14): dotad bylo `return <lancuch>, a` —
// przecinek odpalal zapis i NATYCHMIAST oddawal payload. `await saveUserData()` nie czekal
// wiec na nic; kto zaraz potem czytal sejf, scigal sie z zapisem. Potknal sie o to test
// tozsamosci pacjenta (rekord ze snapshotCount 1 przy komplecie danych w kolektorze), ale
// tak samo potknalby sie import, modul GH i kazdy automat — bez zadnego sposobu obejscia
// poza odpytywaniem sejfu.
//
// Teraz funkcja oddaje OBIETNICE rozwiazana tym samym payloadem, co wczesniej, dopiero gdy
// zapis sie domknie. Obietnica nigdy nie jest odrzucana: blad jest juz obsluzony wyzej
// (komunikat + czerwony chip), a odrzucenie byloby nowym trybem awarii dla wolajacych,
// ktorzy wyniku nie czytaja. Wczesne wyjscia nadal oddaja `null` synchronicznie — `await`
// radzi sobie z jednym i z drugim, wiec wolajacy ma jednolity sposob uzycia.
.then(function(){return a},function(){return a});
BsaveOperationReceipts.set(saveOperation,function(){return saveReceipt.saved&&saveReceiptScopeCurrent(saveReceiptScope,saveReceipt)?Object.assign({},saveReceipt):{saved:false,reason:saveReceipt.saved?"scope-changed":saveReceipt.reason}});
const pendingSaveOperation={scope:saveReceiptScope,outcome:function(){return saveReceipt}};
BsavePendingOperations.add(pendingSaveOperation);
// Pending state follows an accepted operation, including a save before the
// input debounce; an invalid click does not leave the indicator in SAVING.
try{const indicator=r.VildaSaveStatusIndicator;if(indicator&&typeof indicator.notifySaveStarted==="function")indicator.notifySaveStarted()}catch{}
function settlePendingSaveOperation(){
  BsavePendingOperations.delete(pendingSaveOperation);
  if(!saveReceipt.saved&&saveReceiptScopeCurrent(saveReceiptScope))try{
    const indicator=r.VildaSaveStatusIndicator;
    if(indicator&&typeof indicator.notifySaveCancelled==="function")indicator.notifySaveCancelled();
  }catch{}
}
saveOperation.then(settlePendingSaveOperation,settlePendingSaveOperation);
if(t.__vildaSaveFeedbackScope){
  const operation={options:t,payloadKey:savePayloadKey,promise:saveOperation,scope:saveReceiptScope};BsaveInFlight=operation;
  saveOperation.then(function(){if(BsaveInFlight===operation)BsaveInFlight=null});
}
return saveOperation;
}function vt(e,t){const a=t&&typeof t=="object"?t:{};if(a.file)return a.file;const o=e&&e.target?e.target:null;try{if(o&&o.files&&o.files[0])return o.files[0]}catch(n){l("vilda_data_import_export:getImportFileFromEvent",n)}return null}
function jsonImportLimit(options) {
  const max=r.VildaCrypto?.patientImportLimits?.formBytes||1024*1024;
  const requested=Number(options?.maxJsonImportBytes||options?.maxFileSizeBytes||max);
  return Number.isFinite(requested)&&requested>0?Math.min(requested,max):max;
}
function gt(e,t){const a=t&&typeof t=="object"?t:{};if(!e)return{ok:!1,reason:"missing-file",message:""};const o=typeof e.name=="string"?e.name:"",n=typeof e.type=="string"?e.type:"",i=o.toLowerCase();if(!(/\.json$/i.test(i)||/(^|\/)json($|;)/i.test(n)||n===""))return{ok:!1,reason:"file-type",message:"Wybierz plik JSON wygenerowany przez aplikacj\u0119.",fileName:o,fileType:n};const d=jsonImportLimit(a),p=e.size;return !Number.isSafeInteger(p)||p<0||p>d?{ok:!1,reason:"file-too-large",message:"Plik JSON jest zbyt du\u017Cy do bezpiecznego wczytania.",fileName:o,fileSize:p,maxBytes:d}:{ok:!0,reason:"ok"}}function me(e){const t=e&&e.target?e.target:e;if(!t)return!1;try{return t.value="",!0}catch(a){return l("vilda_data_import_export:resetFileInput",a,{elementId:t&&t.id}),!1}}function Me(e,t,a){const o=t&&typeof t=="object"?t:{},n=o.loadButton||f("loadDataBtn");a&&l("vilda_data_import_export:json-import-error",a,{message:e}),O(n,e||"Nieprawid\u0142owy plik JSON.",o,{ton:"blad"})}function _t(e,t){const a=t&&typeof t=="object"?t:{},raw=typeof e=="string"?e:String(e??"");r.VildaCrypto.checkPatientFormJson(raw);const n=raw.trim();if(!n){const s=new Error("Empty JSON import file");throw s.vildaInvalidJson=!0,s}let i;try{
const max=jsonImportLimit(a);if(n.length>max)throw new Error("Plik JSON jest zbyt duży.");
i=JSON.parse(n);r.VildaCrypto.checkPatientFormData(i)
}catch(s){throw s.vildaInvalidJson=!0,s}if(!i||typeof i!="object"||Array.isArray(i)){const s=new Error("JSON import root must be an object");throw s.vildaInvalidJson=!0,s}preflightPatientClinicalFormat(i);if(a.requireVildaPayload===!0&&!!!(i.user||i.advanced||freeGrowth()&&i.growthBasic||i.intake||i.foods||i.clcr||i.version||i.name)){const d=new Error("JSON import object does not look like Vilda export payload");throw d.vildaInvalidJson=!0,d}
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
}function St(e,t,a,o){const n=t&&typeof t=="object"?t:{},i=n.encoding||"utf-8";if(!e){const d=new Error("No JSON import file selected");return typeof o=="function"&&o(d),null}if(typeof n.readFileAsText=="function")try{const d=n.readFileAsText(e,i);return d&&typeof d.then=="function"?d.then(a).catch(o):typeof a=="function"&&a(d),d}catch(d){return typeof o=="function"&&o(d),null}if(typeof r.FileReader=="function")try{const d=new r.FileReader;return d.onload=function(){typeof a=="function"&&a(d.result)},d.onerror=function(){const h=d.error||new Error("FileReader error while reading JSON import file");typeof o=="function"&&o(h)},d.readAsText(e,i),d}catch(d){return typeof o=="function"&&o(d),null}if(e&&typeof e.text=="function")try{const d=e.text();return d.then(a).catch(o),d}catch(d){return typeof o=="function"&&o(d),null}const s=new Error("FileReader API is not available");return typeof o=="function"&&o(s),null}// Native JSON imports carry portable encounter identity, but never patient
// authority from the exporting device. The marker is private and object-bound;
// a field in arbitrary apply/session payloads cannot request rebinding.
const nativeJsonFileLoads=new WeakMap();
// An independent import can become a first Save only in its original unlocked
// document while the same anonymous form is still current. Neither JSON nor
// the appearance preference in sessionStorage can supply that authority.
let anonymousFile=null;
function currentAnonymousFile(){
  return anonymousFile && !mainSessionPatientId() && !r._vildaCurrentPatientId &&
    anonymousFile.source===r.lastLoadedData && saveReceiptScopeCurrent(anonymousFile.scope) ? anonymousFile : null;
}
// The preview routes chart work through the Gabinet. An independently
// imported file retains the native restore button, including after F5.
// Only a display preference is shared between the same tab's native panes.
const homeFileRestoreKey="vildaHomeIndependentFileRestore";
function homeFileRestorePresentation(file){
  if(r.__VILDA_HOME_GABINET_PREVIEW__!==true)return;
  let allowed=file===true;
  try{
    if(file===true)r.sessionStorage.setItem(homeFileRestoreKey,"1");
    else if(file===false)r.sessionStorage.removeItem(homeFileRestoreKey);
    else allowed=r.sessionStorage.getItem(homeFileRestoreKey)==="1";
  }catch(_){/* Use the source of the current apply if storage is unavailable. */}
  r.document?.documentElement?.toggleAttribute?.("data-home-file-restore",allowed);
}
if(r.__VILDA_HOME_GABINET_PREVIEW__===true){
  let fileRestoreVault=null;
  function bindFileRestoreLock(){
    const vault=r.VildaVault;
    if(!vault||vault===fileRestoreVault||typeof vault.onLock!=="function")return;
    fileRestoreVault=vault;
    vault.onLock(function(){
      anonymousFile=null;
      const hadGhResult=!!visitGhRecord?.result;
      visitGhRecord=visitGrowth=null;
      if(hadGhResult)notifyVisitGhCalculation();
      homeFileRestorePresentation(false);
    });
  }
  homeFileRestorePresentation();
  bindFileRestoreLock();
  r.addEventListener("storage",function(event){if(event.key===homeFileRestoreKey||event.key===null)homeFileRestorePresentation()});
  r.document.addEventListener("vilda:user-state-cleared",function(){anonymousFile=null;homeFileRestorePresentation(false)});
  // Session Bridge announces the already-open account on page startup too.
  r.document.addEventListener("vilda:auth-loaded",bindFileRestoreLock);
  r.document.addEventListener("vilda:session-changed",bindFileRestoreLock);
}
let nativeJsonFileLoadSerial=0;
function captureJsonFileLoadScope(){
  try{
    const vault=r.VildaVault,user=vault&&typeof vault.getCurrentUser==="function"?vault.getCurrentUser():null;
    const unlocked=!!(vault&&typeof vault.isUnlocked==="function"&&vault.isUnlocked());
    const token=unlocked&&typeof vault.captureSyncOperationSession==="function"?vault.captureSyncOperationSession():null;
    return {serial:++nativeJsonFileLoadSerial,authority:captureMainSessionWriteAuthority(),vault:vault,
      ownerId:user&&user.userId||null,unlocked:unlocked,token:token,patientId:mainSessionPatientId(),
      fallbackPatientId:r._vildaCurrentPatientId||null};
  }catch(_){return null}
}
function jsonFileLoadScopeCurrent(scope){
  try{
    if(!scope||scope.serial!==nativeJsonFileLoadSerial||!mainSessionWriteAuthorityCurrent(scope.authority)
      ||scope.vault!==r.VildaVault||scope.patientId!==mainSessionPatientId()
      ||scope.fallbackPatientId!==(r._vildaCurrentPatientId||null))return false;
    const vault=scope.vault,user=vault&&typeof vault.getCurrentUser==="function"?vault.getCurrentUser():null;
    if(scope.ownerId!==(user&&user.userId||null)
      ||scope.unlocked!==!!(vault&&typeof vault.isUnlocked==="function"&&vault.isUnlocked()))return false;
    if(scope.token){if(typeof vault.assertSyncOperationSession!=="function")return false;vault.assertSyncOperationSession(scope.token)}
    return true;
  }catch(_){return false}
}
function continueAnonymousFile(file,payload){
  if(!file || file.source!==payload || anonymousFile!==file)return;
  const scope={...file.scope,generation:file.scope.generation+1};
  if(saveReceiptScopeCurrent(scope))anonymousFile={scope,source:payload};
}
function Ye(e,t){const a=t&&typeof t=="object"?t:{},o=e&&e.target?e.target:null,n=vt(e,a);if(!n)return null;if(growthConflict()){Me(saveReadinessMessage("growth-plan-changed"),a);me(o);return null}const i=gt(n,a);if(!i.ok)return i.message&&Me(i.message,a,new Error(i.reason||"Invalid JSON import file")),me(o),null;const s=A(a,"applyLoadedData","applyLoadedData"),fileScope=captureJsonFileLoadScope();return typeof s!="function"?(Me("Brak funkcji importu danych.",a,new Error("Missing applyLoadedData callback")),me(o),null):St(n,a,h=>{try{if(!jsonFileLoadScopeCurrent(fileScope))return null;const S=_t(h,a);nativeJsonFileLoads.set(S,{scope:fileScope,target:BdupId({name:S.name,user:S.user},r)});if(s(S)===false)return null;if(typeof a.onLoaded=="function")try{a.onLoaded(S,n)}catch(g){l("vilda_data_import_export:handleFile:onLoaded",g)}return S}catch(S){const g=S.code==="IMPORT_LIMIT"||S.code==="GROWTH_REVIEW_REQUIRED"?S.message:a.invalidJsonMessage||"Nieprawid\u0142owy plik JSON.";if(Me(g,a,S),typeof a.onError=="function")try{a.onError(S,n)}catch(M){l("vilda_data_import_export:handleFile:onError",M)}return null}finally{me(o)}},h=>{if(!jsonFileLoadScopeCurrent(fileScope)){me(o);return null}const S=a.fileReadErrorMessage||"Nie uda\u0142o si\u0119 odczyta\u0107 pliku JSON.";if(Me(S,a,h),typeof a.onError=="function")try{a.onError(h,n)}catch(g){l("vilda_data_import_export:handleFile:onReadError",g)}return me(o),null})}function Je(e,t){if(!e||e.__vildaDataImportExportDisabledTooltipBound)return;e.__vildaDataImportExportDisabledTooltipBound="1";const a=t&&typeof t=="object"?t:{},o=()=>{if(!(e.disabled===!0||typeof e.hasAttribute=="function"&&e.hasAttribute("disabled")))return;const i=Se(e);i&&O(e,i,a,{dymek:!0})};e.addEventListener("mouseenter",o),e.addEventListener("touchstart",o,{passive:!0}),e.addEventListener("focus",o)}let wt=!1;function qt(e){if(wt)return;wt=!0;const t=e&&typeof e=="object"?e:{},a=f("loadDataBtn"),o=f("saveDataBtn"),n=f("fileInput"),i=A(t,"updateSaveBtnVisibility","updateSaveBtnVisibility"),s=A(t,"anyDataEntered","anyDataEntered"),d=A(t,"hideLoadDataMessage","hideLoadDataMessage"),p=typeof t.handleFile=="function"?t.handleFile:function(D){return Ye(D,t)},h=typeof t.saveUserData=="function"?t.saveUserData:function(){return saveFormAction(t)};le(a),le(o),a&&n&&(a.disabled=!1,a.removeAttribute("disabled"),a.removeAttribute("aria-disabled"),a.addEventListener("click",_=>{if(_.preventDefault(),a.disabled){const V=Se(a);V&&O(a,V,t,{dymek:!0});return}if(s?!!s():!1){O(a,"Wczytywanie danych jest mo\u017Cliwe tylko na pocz\u0105tku sesji (gdy formularz jest pusty).",t,{ton:"uwaga"});return}const G=r.VildaVault,H=r.VildaAuthUI;if(r.VildaGuestMode===!0){O(a,"Zaloguj si\u0119, aby wczyta\u0107 dane pacjent\xF3w.",t,{ton:"uwaga"});return}if(G&&typeof G.isUnlocked=="function"&&G.isUnlocked()){H&&typeof H.showPatientsList=="function"?H.showPatientsList(function(V){const Q=A(t,"applyLoadedData","applyLoadedData");if(typeof Q=="function"&&V)try{Q(V)}catch(te){l("vilda_data_import_export:loadFromVault:apply",te)}}):O(a,"Brak modu\u0142u listy pacjent\xF3w.",t,{ton:"blad"});return}O(a,"Zaloguj si\u0119, aby wczyta\u0107 dane pacjent\xF3w.",t,{ton:"uwaga"})}),p&&n.addEventListener("change",p)),o&&o.addEventListener("click",_=>{if(_.preventDefault(),o.disabled){const D=Se(o);D&&O(o,D,t,{dymek:!0});return}h()}),Je(o,t),Je(a,t);const S=f("name"),g=f("advName");S&&g&&(S.addEventListener("input",()=>we("name",{updateSaveBtnVisibility:i})),g.addEventListener("input",()=>we("adv",{updateSaveBtnVisibility:i})));const M=()=>{if(d)try{d()}catch(u){l("vilda_data_import_export:disableLoad:hideMessage",u)}const _=f("loadDataBtn");_&&(le(_),_.disabled=!0,_.setAttribute("disabled",""));const D=f("prevSummaryWrap"),G=f("prevSummaryCard");G&&(G.dataset&&G.dataset.loaded==="true"||D&&D.dataset&&D.dataset.loaded==="true"?(D&&(D.style.display="block"),G.style.display="block"):(D&&(D.style.display="none"),G.style.display="none"))};["name","advName","fullName","age","ageMonths","weight","height","advBoneAge","advMotherHeight","advFatherHeight","advTesticularVolume","advFamilyDelayedPuberty","advGrowthExclusion"].forEach(_=>{const D=f(_);D&&(D.addEventListener("input",M),D.addEventListener("change",M))});const C=f("clearBtn");if(C&&C.addEventListener("click",function(ev){if(!(ev&&ev.clcrClearPatient===!0))return;/* P-KLIRENS-WYCZYSC: przyciski wczytaj/zapisz zmieniają się tylko po pełnym czyszczeniu pacjenta. */const _=f("loadDataBtn");_&&(le(_),_.disabled=!1,_.removeAttribute("disabled"),_.removeAttribute("aria-disabled"));const D=f("loadDataBtnSidebar");D&&(D.disabled=!1,D.removeAttribute("disabled"),D.removeAttribute("aria-disabled"));const G=[],u=f("saveDataBtnSidebar");u&&G.push(u),G.forEach(V=>{V.disabled=!0,V.setAttribute("disabled",""),V.setAttribute("aria-disabled","true")})}),i)try{i()}catch(_){l("vilda_data_import_export:init:updateSaveBtnVisibility",_)}}const la="vildaMainSessionV1";let $=null,bt=!1,Ke=!1,ve=!1,ae=null,Ce={};
// The first main-session restore includes app-ready and both queued frames.
// Subscribers wait for the producer; this API never starts restore or reads data.
let initialMainSessionRestoreResult=null,initialMainSessionRestoreAttempted=false,initialMainSessionFormEdited=false,resolveInitialMainSessionRestore;
// Shared storage may already show an unlocked patient's measurements before the
// complete form is restored. Keep actual edits for this initial restore only.
let initialMeasurementEdits=null;
function rememberInitialMeasurementEdit(field){
  if(Ke||!["weight","height"].includes(field.id)||field!==f(field.id)||!mainSessionPatientId())return;
  if(!nativeRestoreCarrySourceCurrent(initialMeasurementEdits?.source)){
    const source=captureNativeRestoreCarrySource(Z());
    initialMeasurementEdits=source?{source:source,fields:new Map()}:null;
  }
  initialMeasurementEdits?.fields.set(field,field.value);
}
function reapplyInitialMeasurementEdits(edits,owner){
  if(!edits)return;
  for(const [field,value] of edits.fields){
    if(!nativeRestoreCarrySourceCurrent(edits.source,owner))return;
    if(field!==f(field.id)||field.value===value)continue;
    field.value=value;
    field.dispatchEvent(new r.Event("input",{bubbles:true}));
  }
}
const initialMainSessionRestorePromise=new Promise(function(resolve){resolveInitialMainSessionRestore=resolve});
// Presentation reads the native startup outcome without reopening restoration
// or treating a partially restored form as an empty patient.
function getInitialMainSessionRestoreState(){return initialMainSessionRestoreResult}
function notifyInitialMainSessionRestoreSettled(){
  try{r.document.dispatchEvent(new r.CustomEvent("vilda:initial-main-session-restore-settled"))}catch(_){}
}
function settleInitialMainSessionRestore(ready,reason){
  initialMeasurementEdits=null;
  const result=Object.freeze({ready:ready===true,reason:reason});
  if(initialMainSessionRestoreResult){
    // A later explicit successful action can recover a failed startup for NEW
    // requests. Previously resolved waiters are never replayed or reopened.
    if(!initialMainSessionRestoreResult.ready&&result.ready&&/^superseded-/.test(reason)){
      initialMainSessionRestoreResult=result;notifyInitialMainSessionRestoreSettled();
    }
    return;
  }
  initialMainSessionRestoreResult=result;
  resolveInitialMainSessionRestore(result);
  notifyInitialMainSessionRestoreSettled();
}
function whenInitialMainSessionRestoreSettled(){
  if(initialMainSessionRestoreResult)return Promise.resolve(Object.freeze({ready:initialMainSessionRestoreResult.ready,reason:initialMainSessionRestoreResult.reason,waited:false}));
  return initialMainSessionRestorePromise.then(function(result){return Object.freeze({ready:result.ready,reason:result.reason,waited:true})});
}
function initialMainSessionRestoreQueued(){return bt&&!initialMainSessionRestoreAttempted&&Gp_k(Ce)}
function Yt(e){return e&&typeof e=="object"&&(Ce=Object.assign({},Ce,e)),Ce}function pe(e){return Object.assign({},Ce,e&&typeof e=="object"?e:{})}function xe(e){const t=e&&typeof e=="object"?e:{},a=i=>{const s=f(i);return s?(s.value??"").trim().length>0:!1},o=i=>{const s=N(E(i));return s!==null&&s>0};let n=a("name")||a("advName")||freeGrowth()&&a("basicGrowthName")||a("fullName")||o("age")||o("ageMonths")||o("weight")||o("height")||o("advBoneAge")||o("advMotherHeight")||o("advFatherHeight")||a("advTesticularVolume")||a("advFamilyDelayedPuberty")||a("advGrowthExclusion");/* P-POKWITANIE-EDYCJA: typed entries are form data even without other fields. */if(!n&&r.VildaPubertyAssessmentState){const typed=r.VildaPubertyAssessmentState;n=typeof typed.hasFormData==="function"?typed.hasFormData():true;}if(!n)n=readCustomFoodRows().length>0;if(!n)try{const i=f("clcrForm");if(i&&typeof i.querySelectorAll=="function"){const s=i.querySelectorAll("input, select, textarea");for(const d of s){const p=(d.type||"").toLowerCase(),h=(d.tagName||"").toUpperCase();if(!(p==="button"||p==="submit"||p==="reset"||p==="file")){if(h==="SELECT"||p==="select-one"||p==="select-multiple"){const S=(d.value||"").trim();if(d.id==="formulaPicker"&&S!==""){n=!0;break}continue}if(p==="checkbox"||p==="radio"){if(d.checked){n=!0;break}}else if((d.value||"").trim()!==""){n=!0;break}}}}}catch(i){l("vilda_data_import_export:anyDataEntered:clcrForm",i,{source:t.source||"unknown"})}return!!n}function ke(e){const t=[],a=f("loadDataBtn"),o=f("loadDataBtnSidebar");if(a&&t.push(a),o&&t.push(o),t.length===0)return!1;t.forEach(i=>le(i));const n=xe(e);return t.forEach(i=>{i&&(n?i.disabled||(i.disabled=!0,i.setAttribute("disabled","")):(i.disabled=!1,i.removeAttribute("disabled"),i.removeAttribute("aria-disabled")))}),n}function We(e){const t=e&&typeof e=="object"?e:{},o=f("saveDataBtnSidebar");if(!o)return ke(t),!1;let n;if(r.lastLoadedData)n=!!r.hasUserModifiedAfterLoad;else{const s=N(E("age")),d=N(E("ageMonths")),p=s??(d!=null?0:null),h=N(E("weight")),S=N(E("height")),g=(E("name")||E("advName")||E("fullName")).trim().length>0;n=(pt("age")||pt("ageMonths"))&&ut(p)&&_e(h)&&_e(S)&&g}const action=getHomeVisitSaveAction();if(action)n=!action.reason;
/* P-FORMULARZ-BEZ-KARTY: formularz pacjenta z kartoteki bez otwartej karty — ten pisarz przycisku nie odblokowuje zapisu, ktory zablokowala bramka menu (custom-fixes). */
try{if(n&&r.VildaSaveStatusIndicator?.getUnboundForm?.())n=false}catch{}
const intake=intakeRestoreReadiness(),dob=r.VildaDobAge;
try{if(intake.pending||intake.failed||(typeof dob?.restorePending==="function"&&dob.restorePending()))n=false}
catch{n=false}
const i=[];return o&&i.push(o),i.forEach(s=>{s&&(n?(s.disabled=!1,s.removeAttribute("disabled"),s.removeAttribute("aria-disabled")):(s.disabled=!0,s.setAttribute("disabled",""),s.setAttribute("aria-disabled","true")))}),ke(t),n}function Z(){return ue()}function ge(e){try{const t=e&&e.persistence||Z();return!!(t&&typeof t.getStorage=="function"&&t.getStorage("session"))}catch(t){return l("vilda_data_import_export:hasMainSessionStorage",t),!1}}function Be(e){const t=pe(e);if(ve||t&&t.restoreInProgress||initialMainSessionRestoreQueued())return!0;try{if(r.__vildaPersistRestoring||r.__vildaLustroWpis)return!0;const a=Number(r.__vildaPersistPauseUntil||0);if(a&&Date.now()<a)return!0}catch(a){l("vilda_data_import_export:isMainSessionAutosavePaused",a)}return!1}function re(e){const wasConflict=mainSessionOwnerConflict;pendingAcceptedPatientLoad=null;restoredVisitReference=null;nativeSaveCarryWitness=null;pendingIncomingMainSessionCarry=null;pendingSynthesizedMainPlanPal=null;automaticMainSessionPalProof=null;pendingNewMeasurementBasicArchive=null;const authCancelled=!!pendingAuthMainSession;cancelPendingMainSessionRestore();try{$&&(clearTimeout($),$=null),ae&&(clearTimeout(ae),ae=null)}catch(t){l("vilda_data_import_export:clearMainSessionStorage:timers",t)}const deferSettlement=arguments[1]===true,cancelled=cancelMainSessionRestoreFinalizer()||authCancelled;let cleared=false;
try{
  if(!ge(e))return false;
  const adapter=Z();
  if(adapter&&typeof adapter.clearMainSession==="function"){
    cleared=adapter.clearMainSession()!==false;
    if(cleared){mainSessionOwnerConflict=false;failedMainSessionWrite=null;if(authCancelled)supersedeClearedMainSessionRestore()}
    return cleared;
  }
}catch(error){l("vilda_data_import_export:clearMainSessionStorage",error)}
finally{
  // Internal invalid/empty-session cleanup has no active owner to supersede.
  // Full Clear publishes only after its remaining synchronous cleanup finishes.
  if((cancelled||wasConflict)&&!deferSettlement&&!mainSessionRestoreOwner&&!pendingAuthMainSession)
    settleInitialMainSessionRestore(cleared,cleared?"superseded-session-clear":"session-clear-failed");
}
return false;}
function Jt(e){const t=pe(e);return typeof t.collectUserData=="function"?t.collectUserData:function(){return Ee(t)}}function Y(e){return typeof e=="string"&&e.trim().length>0}function P(e){if(e==null||e==="")return!1;const t=Number(e);return Number.isFinite(t)&&t>0}function At(e){return!e||typeof e!="object"?!1:P(e.ageMonths)||P(e.ageYears)||P(e.height)||P(e.weight)||P(e.boneAgeYears)||e.arrowEnabled===!0||Y(e.arrowComment)||e.ghSync===!0||Y(e.ghId)}function Dt(e){return!e||typeof e!="object"?!1:Array.isArray(e.measurements)&&e.measurements.some(At)?!0:P(e.currentAgeMonths)||P(e.currentHeight)||P(e.currentWeight)||P(e.boneAgeMonths)||e.currentArrowEnabled===!0||Y(e.currentArrowComment)}function It(e){return Array.isArray(e)&&e.some(t=>{if(!t||typeof t!="object")return!1;const a=Number(t.qty);return Y(t.key)&&Number.isFinite(a)&&a>0})}function Te(e,t){return t>5||e==null?!1:typeof e=="string"?e.trim().length>0:typeof e=="number"?Number.isFinite(e)&&e!==0:typeof e=="boolean"?e===!0:Array.isArray(e)?e.some(a=>Te(a,t+1)):typeof e=="object"?Object.keys(e).some(a=>a==="version"||a==="timestamp"||a==="timestampISO"?!1:Te(e[a],t+1)):!1}function Re(e){if(!e||typeof e!="object"||e.version!==1)return!1;if(Y(e.name))return!0;const t=e.user&&typeof e.user=="object"?e.user:null;if(t&&(Object.prototype.hasOwnProperty.call(t,"pubertyAssessment")||P(t.age)||P(t.ageMonths)||P(t.weight)||P(t.height)||P(t.waist)||P(t.hip)))return!0;const a=e.advanced&&typeof e.advanced=="object"?e.advanced:null;if(a&&(P(a.boneAgeYears)||P(a.motherHeight)||P(a.fatherHeight)||Y(a.testicularVolume)||Y(a.familyDelayedPuberty)||Y(a.growthExclusion)||Dt(a.data)))return!0;const o=freeGrowth()&&e.growthBasic&&typeof e.growthBasic=="object"?e.growthBasic:null;if(o&&Dt(o.data))return!0;const n=e.intake&&typeof e.intake=="object"?e.intake:null;if(n){if(Array.isArray(n.history)&&n.history.some(At)||P(n.estKcalPerDay))return!0;const F=Y(n.pal)?String(n.pal).trim():"";if(F&&F!=="1.4")return!0}const i=e.foods&&typeof e.foods=="object"?e.foods:null;if(i&&(It(i.snacks)||It(i.meals)||hasCustomFoods(i.custom)))return!0;const s=e.plan&&typeof e.plan=="object"?e.plan:null;if(s&&P(s.palFactor)&&Math.abs(Number(s.palFactor)-1.4)>1e-4||Array.isArray(e.ghTherapyPoints)&&e.ghTherapyPoints.length>0||Array.isArray(e.obesityTherapyPoints)&&e.obesityTherapyPoints.length>0)return!0;const d=e.bp&&typeof e.bp=="object"?e.bp:null;if(d&&(P(d.heartRate)||P(d.temperature)||P(d.systolic)||P(d.diastolic)))return!0;const p=e.adultVitals&&typeof e.adultVitals=="object"?e.adultVitals:null;if(p&&(P(p.heartRate)||P(p.systolic)||P(p.diastolic)||p.athlete===!0||p.betaBlocker===!0))return!0;const h=e.respiratory&&typeof e.respiratory=="object"?e.respiratory:null;if(h&&(P(h.rate)||P(h.temperature)))return!0;const S=e.circumference&&typeof e.circumference=="object"?e.circumference:null;if(S&&(P(S.head)||P(S.chest)||P(S.headDs)))return!0;const g=e.doctor&&typeof e.doctor=="object"?e.doctor:null;if(g&&(g.isDoctor===!0||Y(g.pwzNumber)))return!0;const M=e.bisphos&&typeof e.bisphos=="object"?e.bisphos:null;if(M&&(Y(M.indication)||Y(M.drug)||Y(M.doseNumber)))return!0;const B=e.zscore&&typeof e.zscore=="object"?e.zscore:null;return!!(B&&B.resultsMode===!0||e.bpDataToggle===!0||Te(e.clcr,0)||Te(e.steroid,0))}function Le(e){if(e==null)return!0;if(typeof e=="string")return e.trim()==="";if(Array.isArray(e))return e.length===0;if(typeof e=="boolean")return e===!1;if(typeof e=="number")return!1;if(typeof e=="object"){for(var t in e)if(Object.prototype.hasOwnProperty.call(e,t)&&!Le(e[t]))return!1;return!0}return!1}function Et(e,t){
  if(!t||typeof t!=="object"||!e||typeof e!=="object")return e;
  Object.keys(t).forEach(function(key){
    const source=t[key],current=Object.prototype.hasOwnProperty.call(e,key)?e[key]:undefined;
    const write=function(){Object.defineProperty(e,key,{value:source,writable:true,enumerable:true,configurable:true})};
    if(source&&typeof source==="object"&&!Array.isArray(source)){
      if(current&&typeof current==="object"&&!Array.isArray(current))Et(current,source);
      else if(Le(current))write();
    }else if(Le(current)&&!Le(source))write();
  });
  return e;
}// P-CHIP-LOAD-ORIGIN: a partial page owns only its controls and live models.
// Its first draft after an explicit load must carry unrendered fields from that
// incoming record, never the previous patient's draft. Later writes use only
// the current same-identity draft; the incoming record cannot revive a clear.
let pendingIncomingMainSessionCarry=null,pendingSynthesizedMainPlanPal=null,pendingNewMeasurementBasicArchive=null;
function rememberIncomingMainSessionCarry(payload,nativeDefaultVisit,defaultVisit,previousWriter=nativeSaveCarryWitness){
  pendingSynthesizedMainPlanPal=null;pendingNewMeasurementBasicArchive=null;automaticMainSessionPalProof=null;
  try{pendingIncomingMainSessionCarry={previousWriter,sequence:vildaApplyLoadedDataSequence,nativeDefaultVisit:!!nativeDefaultVisit,newVisit:!!defaultVisit,payload:normalizeIncomingMainSessionHistory(JSON.parse(JSON.stringify(payload)),!!defaultVisit)};
    // P-STRATEGIA-ZAPIS: an ordinary load starts a new visit with the default strategy, also on a page without its controls.
    if(defaultVisit)forgetStrategy(pendingIncomingMainSessionCarry.payload)}
  catch(error){pendingIncomingMainSessionCarry=null;l("vilda_data_import_export:incoming-session-carry",error)}
}
function normalizeIncomingMainSessionHistory(payload){
  const advanced=payload?.advanced?.data;
  if(Array.isArray(advanced?.measurements))advanced.measurements=be(advanced.measurements);
  return payload;
}
function currentVisitAgeFromPayload(payload){
  const user=payload&&payload.user,dob=r.VildaDobAge;
  if(!user||!dob)return null;
  try{
    if(user.dobISO)return typeof dob.ageFromDobISO==="function"?dob.ageFromDobISO(user.dobISO):null;
    if(user.ageWeeks!=null&&typeof dob.parseWeeksInput==="function"&&typeof dob.monthsFromWeeks==="function"){
      const weeks=dob.parseWeeksInput(user.ageWeeks),months=weeks&&weeks.status==="ok"?dob.monthsFromWeeks(weeks.weeks):null;
      if(Number.isFinite(months))return {years:0,ageMonths:months};
    }
  }catch(error){l("vilda_data_import_export:current-visit-age",error)}
  return null;
}
// The DOB model is also loaded on Klirens without mounting its inputs. Resolve
// the same DOB/manual-weeks age as Start before the first draft and reference.
function completeNativeCurrentVisitAge(payload){
  if(f("dobInput"))return;
  const age=currentVisitAgeFromPayload(payload);
  if(age&&Number.isFinite(age.years)&&Number.isFinite(age.ageMonths)){
    k(f("age"),age.years);k(f("ageMonths"),age.ageMonths);
  }
}
function headlessDobAgeWeeks(user){
  if(f("dobInput")||f("ageWeeks"))return {known:false};
  const record=r.lastLoadedData,subject=user||record&&record.user,dob=r.VildaDobAge;
  if(!subject||!subject.dobISO||!dob||typeof dob.ageFromDobISO!=="function"||typeof dob.weeksApplicable!=="function")return {known:false};
  try{
    const pending=pendingIncomingMainSessionCarry;
    const currentVisit=!!(pending&&pending.sequence===vildaApplyLoadedDataSequence&&pending.nativeDefaultVisit);
    let age;
    if(!currentVisit&&typeof dob.showsSavedMeasurement==="function"&&dob.showsSavedMeasurement()){
      if(!record||!record.user||record.user.dobISO!==subject.dobISO||typeof dob.ageAtMeasurement!=="function")return {known:false};
      age=dob.ageAtMeasurement(record,subject.dobISO);
    }else age=dob.ageFromDobISO(subject.dobISO);
    if(!age||!Number.isFinite(age.totalMonths))return {known:false};
    return {known:true,value:dob.weeksApplicable(age.totalMonths)&&typeof age.weeks==="number"&&Number.isFinite(age.weeks)?age.weeks:null};
  }catch(error){l("vilda_data_import_export:headless-dob-weeks",error);return {known:false}}
}
function compatibleMainSessionIdentity(current,source,anonymous){
  if(!current||!source||typeof source!=="object")return false;
  const left=Gt_tozsamosc(current),right=Gt_tozsamosc(source);
  if(left!==right)return false;
  const a=current.user&&current.user.dobISO,b=source.user&&source.user.dobISO;
  if(a&&b&&a!==b)return false;
  return !!(left||a&&b&&a===b||anonymous);
}
// Legacy exports can predate PAL fields. A page without the controls must
// establish the same initial values that Start would select, using its real
// public models. Existing values and manual-selection flags remain untouched.
function incomingMainSessionPalDefaults(source,current){
  const empty=value=>value==null||typeof value==="string"&&value.trim()==="";
  const planMissing=!f("palFactor")&&empty(source.plan&&source.plan.palFactor);
  const intakeMissing=!f("intakePal")&&empty(source.intake&&source.intake.pal);
  if(!planMissing&&!intakeMissing)return source;
  const visit=pendingIncomingMainSessionCarry;
  const user=visit&&visit.nativeDefaultVisit&&current&&current.user?current.user:source.user||{},months=empty(user.ageMonths)?0:Number(user.ageMonths);
  const years=empty(user.age)?0:Number(user.age),age=years+months/12;
  if((empty(user.age)&&empty(user.ageMonths))||!Number.isFinite(age)||!Number.isFinite(months))return source;
  const result=JSON.parse(JSON.stringify(source));
  let candidate=result.plan&&result.plan.palFactor,generatedPlan=false,generatedIntake=false;
  if(planMissing&&typeof r.energyDefaultPlanPal==="function")try{
    const value=r.energyDefaultPlanPal(age,months,{sex:user.sex,weightKg:user.weight,heightCm:user.height});
    if(value!=null&&Number.isFinite(Number(value))){
      result.plan=result.plan||{};result.plan.palFactor=Number(value);candidate=value;generatedPlan=true;
      if(result.plan.palWybrany!==true&&!(visit&&visit.nativeDefaultVisit)){
        const ready=!!(pendingSynthesizedMainPlanPal&&pendingSynthesizedMainPlanPal.ready);
        pendingSynthesizedMainPlanPal={sequence:vildaApplyLoadedDataSequence,identity:Gt_tozsamosc(source),dob:user.dobISO,value:Number(value),ready:ready};
      }
    }
  }catch(error){l("vilda_data_import_export:incoming-plan-pal",error)}
  if(intakeMissing&&!empty(candidate)&&typeof r.energyNormalizePal==="function")try{
    const normalized=r.energyNormalizePal(age,months,candidate,"clinical"),value=normalized&&normalized.pal;
    if(value!=null&&Number.isFinite(Number(value))){result.intake=result.intake||{};result.intake.pal=Number(value).toFixed(1);generatedIntake=true}
  }catch(error){l("vilda_data_import_export:incoming-intake-pal",error)}
  if(generatedPlan&&generatedIntake&&result.plan.palWybrany!==true){
    // Independent of the temporary new-measurement marker: native carry cleanup
    // may discard that marker after writing these exact generated defaults.
    const scope=captureSaveReceiptScope(r.VildaVault,vildaApplyLoadedDataSequence);
    if(scope)automaticMainSessionPalProof=Object.freeze({scope:scope,sequence:vildaApplyLoadedDataSequence,
      identity:Gt_tozsamosc(source),dob:user.dobISO||null,planPal:result.plan.palFactor,intakePal:result.intake.pal});
  }
  return result;
}
// Only the auto plan value synthesized above can follow a new measurement's
// cleared anthropometry. Real incoming PAL and intake selections are retained.
function currentSynthesizedMainPlanPal(current,source){
  const marker=pendingSynthesizedMainPlanPal;
  if(!source||!marker||!marker.ready||marker.sequence!==vildaApplyLoadedDataSequence||f("palFactor")
    ||Gt_tozsamosc(current)!==marker.identity||typeof r.energyDefaultPlanPal!=="function")return source;
  const user=current.user||{},plan=source.plan||{};
  if(marker.dob&&user.dobISO&&marker.dob!==user.dobISO||plan.palWybrany===true
    ||current.plan&&current.plan.palWybrany===true||Number(plan.palFactor)!==marker.value)return source;
  const years=user.age==null?0:Number(user.age),months=user.ageMonths==null?0:Number(user.ageMonths),age=years+months/12;
  if(user.age==null&&user.ageMonths==null||!Number.isFinite(age)||!Number.isFinite(months))return source;
  try{
    const value=r.energyDefaultPlanPal(age,months,{sex:user.sex,weightKg:user.weight,heightCm:user.height});
    if(value==null||!Number.isFinite(Number(value)))return source;
    const result=JSON.parse(JSON.stringify(source));result.plan.palFactor=Number(value);return result;
  }catch(error){l("vilda_data_import_export:new-measurement-plan-pal",error);return source}
}
// New explicitly archives the previous current measurement. On DocPro the
// basic editor is absent, so that operation needs one scoped write authority;
// startup-created globals still have no right to replace the shared history.
function prepareNewMeasurementBasicArchive(detail){
  if(!freeGrowth()||f("basicGrowthMeasurements")||mainSessionPanelIsStale())return false;
  const marker=pendingNewMeasurementBasicArchive;
  if(marker&&marker.sequence===vildaApplyLoadedDataSequence)return !marker.consumed&&marker.patientId===detail.patientId;
  const persistence=Z(),loaded=r.lastLoadedData;
  if(!persistence||typeof persistence.readMainSession!=="function"||!loaded||!loaded.user)return false;
  const previous=persistence.readMainSession(),basic=previous&&previous.growthBasic;
  if(conflictsWithPatient(previous,detail.patientId)||conflictsWithPatient(loaded,detail.patientId)
    ||previous?.visit?.visitId&&loaded?.visit?.visitId&&previous.visit.visitId!==loaded.visit.visitId
    ||!compatibleMainSessionIdentity(previous,loaded,false)||!basic||Array.isArray(basic)
    ||!basic.data||Array.isArray(basic.data)||!Array.isArray(basic.data.measurements))return false;
  const user=loaded.user;
  if(!(typeof user.height==="number"&&user.height>0||typeof user.weight==="number"&&user.weight>0))return false;
  const working=JSON.parse(JSON.stringify({user:user,advanced:loaded.advanced,growthBasic:basic,ghTherapyPoints:loaded.ghTherapyPoints}));
  // Reuse the existing archival rules and append only that measurement to the
  // latest basic model. Independent/GH rows and explicit empty lists survive.
  // Keep the Free editor’s archive identity, if already available.
  aa(working,loaded);
  const data=JSON.parse(JSON.stringify(working.growthBasic.data));
  pendingNewMeasurementBasicArchive={sequence:vildaApplyLoadedDataSequence,patientId:detail.patientId,
    identity:Gt_tozsamosc(previous),dob:previous.user&&previous.user.dobISO,base:JSON.stringify(basic.data),data:data,consumed:false};
  r.basicGrowthData=JSON.parse(JSON.stringify(data));
  return true;
}
// The new visit has its final age here. Reuse the plan's normal selector so
// an explicit setting is restored against that age's allowed options.
function restoreNewVisitPlanPal(){
  const plan=r.lastLoadedData?.plan, field=f("palFactor"), age=f("age");
  if(!field||!age||age.value===""||!vildaPalZapisuWybrany(plan)||
     typeof r.energyPopulatePlanPalSelect!=="function"||field.value===String(plan.palFactor))return false;
  r.energyPopulatePlanPalSelect(field,{ageYears:Number(age.value),ageMonthsOpt:Number(f("ageMonths")?.value)||0,value:String(plan.palFactor)});
  if(field.value!==String(plan.palFactor))return false;
  r.__vildaPlanPalTouched=true;
  r.__vildaPlanPalDefault=null;
  return true;
}
function ownsNewMeasurementBasicArchive(current,previous){
  const marker=pendingNewMeasurementBasicArchive;
  return !!(marker&&!marker.consumed&&marker.sequence===vildaApplyLoadedDataSequence
    &&marker.patientId===mainSessionPatientId()&&marker.identity===Gt_tozsamosc(current)
    &&marker.dob===(current.user&&current.user.dobISO)
    &&JSON.stringify(previous&&previous.growthBasic&&previous.growthBasic.data)===marker.base
    &&JSON.stringify(current.growthBasic&&current.growthBasic.data)===JSON.stringify(marker.data));
}
if(r.document&&typeof r.document.addEventListener==="function")r.document.addEventListener("vilda:load-choice-applied",function(event){
  const detail=event&&event.detail,marker=pendingSynthesizedMainPlanPal;
  if(!detail||detail.choice!=="new"||Number(detail.applySequence)!==vildaApplyLoadedDataSequence
    ||!detail.patientId||detail.patientId!==mainSessionPatientId()||mainSessionPanelIsStale())return;
  let write=restoreNewVisitPlanPal();
  const archive=r.VildaGrowthMode?.pro()&&measurementArchives.get(r.lastLoadedData);
  // One event publishes the completed advanced form before the save-status
  // listener. A replay must not re-submit a stale observation.
  if(archive&&!archive.published&&f("advMeasurements")&&!conflictsWithPatient(r.lastLoadedData,detail.patientId)){
    archive.published=true;
    write=true;
  }
  try{if(freeGrowth())write=prepareNewMeasurementBasicArchive(detail)||write}catch(error){l("vilda_data_import_export:new-measurement-basic-archive",error)}
  if(marker&&marker.sequence===vildaApplyLoadedDataSequence){marker.ready=true;write=true}
  if(write)oe({force:true});
},true);
function mainSessionMergeSource(current,previous){
  const incoming=pendingIncomingMainSessionCarry;
  if(incoming&&incoming.sequence===vildaApplyLoadedDataSequence){
    return {incoming:incoming,source:compatibleMainSessionIdentity(current,incoming.payload,true)?currentSynthesizedMainPlanPal(current,incomingMainSessionPalDefaults(incoming.payload,current)):null};
  }
  return {incoming:null,source:!Gt_obcaSesja(current,previous)&&compatibleMainSessionIdentity(current,previous,true)?currentSynthesizedMainPlanPal(current,previous):null};
}
const MAIN_SESSION_DOM_FIELDS=[
  ["name",["name","advName","fullName"]],
  ["user.age",["age"]],["user.ageMonths",["age","ageMonths"]],["user.sex",["sex"]],
  ["user.weight",["weight"]],["user.height",["height"]],
  ["user.waist",["waistCm"]],["user.hip",["hipCm"]],["user.tannerStage",["tannerStage"]],
  ["user.firstName",["firstName"]],["user.lastName",["lastName"]],
  ["user.dobISO",["dobInput"]],["user.ageWeeks",["ageWeeks","dobInput"]],
  ["user.measuredAtISO",["age","ageMonths","height","weight","dobInput"]],
  ["advanced.name",["advName","name","fullName"]],
  ["advanced.boneAgeYears",["advBoneAge"]],["advanced.motherHeight",["advMotherHeight"]],
  ["advanced.fatherHeight",["advFatherHeight"]],["advanced.testicularVolume",["advTesticularVolume"]],
  ["advanced.familyDelayedPuberty",["advFamilyDelayedPuberty"]],["advanced.growthExclusion",["advGrowthExclusion"]],
  ["growthBasic.name",["basicGrowthName","name","fullName"]],
  ["intake.pal",["intakePal"]],
  ["plan.palFactor",["palFactor"]],["plan.palWybrany",["palFactor"]],
  ["plan.dietLevel",["dietLevel"]],["plan.dietaWybrana",["dietLevel"]],["plan.customGoalKg",["customGoalKg"]],
  ["plan.strategia",["reduceToggle"]],["plan.wzrostZakonczony",["growthEndedFlag"]],
  ["bp.heartRate",["heartRate"]],["bp.temperature",["hrTemperature"]],["bp.population",["hrPopulation"]],
  ["bp.systolic",["bpSystolic"]],["bp.diastolic",["bpDiastolic"]],
  ["adultVitals.guideline",["adultBpGuidelineToggle"]],["adultVitals.heartRate",["adultHeartRate"]],
  ["adultVitals.systolic",["adultBpSystolic"]],["adultVitals.diastolic",["adultBpDiastolic"]],
  ["adultVitals.athlete",["adultHrAthlete","adultHrAthleteNo"]],
  ["adultVitals.betaBlocker",["adultHrBetaBlocker","adultHrBetaBlockerNo"]],
  ["respiratory.rate",["respiratoryRateInput"]],["respiratory.temperature",["respTemperature"]],
  ["respiratory.state",["respState"]],["respiratory.population",["respPopulation"]],
  ["circumference.head",["headCircumference"]],["circumference.chest",["chestCircumference"]],
  ["circumference.headDs",["headCircumDS"]],
  ["doctor.isDoctor",["isDoctor"]],["doctor.pwzNumber",["pwzNumber"]],
  ["bisphos.indication",["bisphosIndication"]],["bisphos.drug",["bisphosDrug"]],
  ["bisphos.doseNumber",["bisphosDoseNumber"]],["zscore.resultsMode",["resultsModeToggle"]],
  ["bpDataToggle",["bpDataToggle"]]
];
function sameFoodDraftVisit(visit,previous,writer){
  if(sameIdentifiedVisit(visit,previous))return true;
  // A first Save can assign the chart before the draft is written again.
  // Its private binding must cover the exact still-anonymous draft UUID.
  if(previous?.patientId!==null||previous.visitId!==visit.visitId||!sameIdentifiedVisit(visit,writer?.workingVisit))return false;
  const original=JSON.parse(writer.payloadJSON).visit;
  return original?.patientId===null&&original.visitId===previous.visitId;
}
function mergeMainSessionOwnedFields(target,source,previous,previousWriter,scope){
  if(!source)return;
  source=activeGrowthPayload(source);
  previous=activeGrowthPayload(previous);

  const incoming=JSON.parse(JSON.stringify(source)),own=(object,key)=>Object.prototype.hasOwnProperty.call(object,key);
  const foods=!!(f("foodRowsSection")||f("addFoodRowBtn")||r.document&&r.document.querySelector&&r.document.querySelector(".food-row"));
  const sourceFoods=source.foods,emptyFoodPlaceholder=!own(source,"foods")
    ||sourceFoods&&typeof sourceFoods==="object"&&!Array.isArray(sourceFoods)
      &&Object.keys(sourceFoods).every(key=>(key==="snacks"||key==="meals")&&Array.isArray(sourceFoods[key])&&sourceFoods[key].length===0);
  // The unavailable food editor can retain a pending draft only when all
  // three records belong to the exact selected visit, including legacy foods.
  const patientId=target.visit?.patientId;
  if(!foods&&emptyFoodPlaceholder&&Gt_tozsamosc(target)&&patientId&&patientId===mainSessionPatientId()
    &&previousWriter?.scope.patientId===patientId&&draftAccountCurrent(previousWriter,scope,Z())
    &&sameIdentifiedVisit(target.visit,source.visit)&&sameFoodDraftVisit(target.visit,previous?.visit,previousWriter)
    &&![target,source,previous].some(record=>conflictsWithPatient(record,patientId))
    &&compatibleMainSessionIdentity(target,source,false)&&compatibleMainSessionIdentity(target,previous,false)
    &&!Le(previous.foods))incoming.foods=JSON.parse(JSON.stringify(previous.foods));
  // The food editor owns the complete model, including legacy array carriers.
  if(foods)delete incoming.foods;
  // The live encounter owns this metadata, even on partial pages. An older
  // draft must never refill a cleared visit or combine two visit identities.
  if(r.VildaVisitContext)delete incoming.visit;
  // Browser-only metadata. Do not copy it into an archive or a comparison.
  delete incoming._vildaVisitDraft;
  delete incoming._vildaClcrSource;
  // Do not lend a promoted row identity or a review marker to a new visit.
  if(r.VildaGrowthMode?.pro()){
    if(incoming.user && typeof incoming.user==="object")delete incoming.user.measurementUid;
    delete incoming.growthHistoryReviewRequired;
    carryGrowthVisitMetadata(target,source);
  }
  // A live model can explicitly discard a pending result. A partial page
  // without that model may carry only this exact encounter's existing result.
  if(!ownsGhVisit(visitGhRecord,target.visit)&&sameIdentifiedVisit(target.visit,source.visit)&&
    !own(target,"ghCalculation")&&own(source,"ghCalculation"))target.ghCalculation=de(source.ghCalculation);
  delete incoming.ghCalculation;
  function path(root,keys){let node=root;for(const key of keys){if(!node||typeof node!=="object"||!own(node,key))return {present:false};node=node[key]}return {present:true,value:node}}
  function set(root,keys,value){let node=root;for(const key of keys.slice(0,-1)){if(!node[key]||typeof node[key]!=="object"||Array.isArray(node[key]))node[key]={};node=node[key]}node[keys[keys.length-1]]=JSON.parse(JSON.stringify(value))}
  function remove(root,keys){let node=root;for(const key of keys.slice(0,-1)){node=node&&node[key];if(!node||typeof node!=="object")return}delete node[keys[keys.length-1]]}
  function field(name,owned){const keys=name.split("."),entry=path(source,keys);if(owned)remove(incoming,keys);else if(entry.present&&entry.value!==undefined)set(target,keys,entry.value)}
  MAIN_SESSION_DOM_FIELDS.forEach(function(binding){if(binding[0]==="growthBasic.name"&&!freeGrowth())return;field(binding[0],binding[1].some(id=>!!f(id))||binding[0]==="user.ageWeeks"&&headlessDobAgeWeeks(target.user).known)});
  // P-POWROT-SZKIC: the same measurement of the same unsaved person keeps its day.
  if(!f("dobInput")&&f("clcrForm")&&!patientId&&source.user?.dobISO&&source.user.measuredAtISO&&target.user&&!target.user.measuredAtISO
    &&source.visit?.visitId&&source.visit.visitId===target.visit?.visitId
    &&["age","ageMonths","height","weight"].every(key=>target.user[key]===source.user[key]))target.user.measuredAtISO=source.user.measuredAtISO;
  field("zscore.dataSource",!!(r.document&&r.document.querySelector&&r.document.querySelector('input[name="dataSource"]')));
  const ownsIntake=!!f("intakeMeasurements")||recalculatedIntake===vildaApplyLoadedDataSequence&&!!target.intake?.history?.length;
  const live=[
    ["advanced.data",!!f("advMeasurements")],
    ...(freeGrowth()?[["growthBasic.data",!!f("basicGrowthMeasurements")||ownsNewMeasurementBasicArchive(target,previous)]]:[]),
    ["intake.history",ownsIntake],
    ["intake.estKcalPerDay",ownsIntake],
    ["advanced.boneAgeContext",!!f("advBoneAge")],
    ["chartCreator",!!(r.VildaPublicationCreator&&r.VildaPublicationCreator.__vildaPublicationCreator)],
    ["birth",!!(r.vildaSgaBirthPersistApi&&typeof r.vildaSgaBirthPersistApi.captureState==="function")
      ||!!(r.__VILDA_HOME_WORKSPACE_PREVIEW__===true&&r.VildaHomePerinatal
        &&typeof r.VildaHomePerinatal.ownsCurrentBirth==="function"&&r.VildaHomePerinatal.ownsCurrentBirth())]
  ];
  // Models also run on partial pages and can publish null/[] without a form.
  // Match the existing persist-runtime container guards: only the actual owner
  // can clear a history; pages without it carry the latest same-patient data.
  live.forEach(function(binding){field(binding[0],binding[1])});
  // Therapy monitors initialize window lists to [] even when storage has no
  // key. Keep their historical merge fallback; an explicit empty module and
  // empty collector together prove a real clear. GH has its existing module
  // authority immediately after this merge in saveMainSessionNow.
  /* P-GH-PUSTA-LISTA-WIZYTA (2026-12-08): GH ma ten sam dowod wyczyszczenia. Bez niego zapis wizyty (prepareNativeSaveCarry,
     projectCurrentOwnedFields) dopelnial pusta liste punktow GH lista z sesji glownej (Et) i usuniety ostatni punkt wracal
     do zapisanej wizyty - w Karcie (Gabinet) i w DocPro. Rejestr: docs/clinical/ALGORITHMS.md, P-GH-PUSTA-LISTA-WIZYTA. */
  const persistence=Z();
  if(persistence&&typeof persistence.readModuleJSON==="function"){
    [["ghTherapyPoints","GH_THERAPY_POINTS"],["obesityTherapyPoints","OBESITY_THERAPY_POINTS"],["bisphosTherapyPoints","BISPHOS_THERAPY_POINTS"]].forEach(function(binding){
      try{
        const points=persistence.readModuleJSON(binding[1],null),current=target[binding[0]];
        if(Array.isArray(points)&&points.length===0&&Array.isArray(current)&&current.length===0)remove(incoming,[binding[0]]);
      }catch(error){l("vilda_data_import_export:therapy-session-authority",error)}
    });
  }
  field("foods.snacks",foods);field("foods.meals",foods);field("foods.custom",foods);
  if(r.VildaPubertyAssessmentState)r.VildaPubertyAssessmentState.mergeSession(target,incoming,Et);
  else Et(target,incoming);
  if(sameIdentifiedVisit(target.visit,source.visit)){
    if(!ownsIntake)moveCurrentIntakeRow(target,source.user);
    if(!applyDocProVisitIntake(target))carryUndoneDocProIntake(target);
  }
  carryCorrectedHistoryDates(target);
}
// P-CHIP-KLIRENS: the dedicated draft is the current renal form, including
// explicit blanks. Filling it from an older nested main snapshot resurrected
// a deleted result on the next page. Keep the other main-session merge rules.
function readCurrentClcrCarrier(persistence){
  if(!persistence||typeof persistence.readClcrSession!=="function")return {known:false};
  try{
    const value=persistence.readClcrSession();
    if(value===null)return {known:true,value:null};
    if(value&&typeof value==="object"&&!Array.isArray(value))return {known:true,value:JSON.parse(JSON.stringify(value))};
  }catch(error){l("vilda_data_import_export:current-clcr-session",error)}
  return {known:false};
}
function preserveCurrentClcrInMainSession(payload,persistence){
  const current=readCurrentClcrCarrier(persistence);
  if(current.known)payload.clcr=current.value;
}
// A draft from a partial page can carry clinical inputs that shared.byId never
// saw. Restore only present own fields into existing controls before collection;
// absent legacy fields keep the destination's existing restore behavior.
function restoreMainSessionClinicalFields(payload){
  const own=(object,key)=>!!object&&Object.prototype.hasOwnProperty.call(object,key);
  function value(section,key,apply){
    const fields=own(payload,section)&&payload[section];
    if(fields&&typeof fields==="object"&&own(fields,key))apply(fields[key]);
  }
  function text(section,key,id,fallback){
    value(section,key,function(current){k(f(id),current==null?(fallback===undefined?"":fallback):current)});
  }
  [["heartRate","heartRate"],["temperature","hrTemperature"],["population","hrPopulation"],["systolic","bpSystolic"],["diastolic","bpDiastolic"]].forEach(function(binding){text("bp",binding[0],binding[1])});
  [["heartRate","adultHeartRate"],["systolic","adultBpSystolic"],["diastolic","adultBpDiastolic"]].forEach(function(binding){text("adultVitals",binding[0],binding[1])});
  value("adultVitals","guideline",function(current){ee(f("adultBpGuidelineToggle"),String(current||"").toUpperCase()!=="AHA")});
  [["athlete","adultHrAthlete","adultHrAthleteNo"],["betaBlocker","adultHrBetaBlocker","adultHrBetaBlockerNo"]].forEach(function(binding){value("adultVitals",binding[0],function(current){ee(f(binding[1]),!!current);ee(f(binding[2]),!current)})});
  text("respiratory","rate","respiratoryRateInput");
  text("respiratory","temperature","respTemperature");
  text("respiratory","state","respState","awake");
  text("respiratory","population","respPopulation","healthy");
  [["head","headCircumference"],["chest","chestCircumference"],["headDs","headCircumDS"]].forEach(function(binding){text("circumference",binding[0],binding[1])});
  value("doctor","isDoctor",function(current){
    const control=f("isDoctor");if(!control)return;
    ee(control,!!current);
    try{if(typeof control.onchange==="function")control.onchange(new r.Event("change"))}catch(error){l("vilda_data_import_export:main-session:doctor-change",error)}
  });
  text("doctor","pwzNumber","pwzNumber");
  [["indication","bisphosIndication"],["drug","bisphosDrug"],["doseNumber","bisphosDoseNumber"]].forEach(function(binding){text("bisphos",binding[0],binding[1])});
  if(own(payload,"bpDataToggle"))ee(f("bpDataToggle"),!!payload.bpDataToggle);
}
// Only an unselected, empty basic form can borrow current shared facts. Native
// control defaults define emptiness; a lab value (including zero), neonatal
// context, selected formula, recorded result or unknown extension retains its
// independent specimen context. The BSA line is the form's automatic summary.
function emptyClcrWorkingForm(renal, includeAdultSummary = false) {
  const object = value => value && typeof value === 'object' && !Array.isArray(value);
  const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
  const blank = value => value == null || value === '';
  if (!object(renal) || renal.version !== 2 || renal.currentVersion !== 'basic' || !blank(renal.selectedFormula)) return false;
  const metadata = new Set(['version', 'legacyVersion', 'source', 'savedAtISO', 'currentVersion',
    'selectedFormula', 'preserveAcrossVersions', 'inputs', 'preservedInputs', 'summary']);
  if (Object.keys(renal).some(key => !metadata.has(key))) return false;
  const common = new Set(['name', 'fullName', 'age', 'ageMonths', 'sex', 'weight', 'height']);
  // These dynamic selects set .value, but their builders do not set
  // defaultSelected. Values are copied from each UI builder, not a lab rule.
  const dynamicUnits = { CACR_DZM_calciumUnit: 'mmol/L', MGCA_calciumUnit: 'mmol/L', CACIT_citrateUnit: 'mg/dL' };
  const duration = r.ClcrCollectionDuration;
  const hours = new Set(duration?.HOURS_FIELDS || []);
  const confirmations = new Set([...hours].map(key => key === duration.HOURS_ID
    ? 'durationNeedsConfirmation' : key.split('_')[0] + '_durationNeedsConfirmation'));
  for (const group of ['inputs', 'preservedInputs']) {
    if (!object(renal[group])) return false;
    const values = renal[group];
    if (!blank(values.formulaPicker)) return false;
    for (const [key, value] of Object.entries(values)) {
      if (common.has(key)) {
        if (value != null && !['string', 'number'].includes(typeof value)) return false;
        continue;
      }
      if (key === 'currentVersion' && value === 'basic') continue;
      if (confirmations.has(key) && (value === false || value === 'false')) continue;
      const control = r.document?.getElementById(key);
      if (!control) return false;
      if (hours.has(key) && !blank(value)) {
        const source = duration.SOURCES[key];
        const resolved = duration.fromValues(values, {}, { fieldId: key, sourceId: source });
        if (String(value) !== '24' || values[source] !== 'assumed-24h' || resolved.assumed !== true) return false;
        continue;
      }
      if (control.type === 'checkbox' || control.type === 'radio') {
        if (value !== control.defaultChecked) return false;
      } else if (control.tagName === 'SELECT') {
        const options = Array.from(control.options || []);
        const initial = own(dynamicUnits, key) ? dynamicUnits[key]
          : (options.find(option => option.defaultSelected) || options[0])?.value;
        if (value !== initial || !options.some(option => option.value === value)) return false;
      } else if (value !== control.defaultValue) return false;
    }
  }
  return emptyClcrSummary(renal.summary, includeAdultSummary);
}
function emptyClcrSummary(summary, includeAdultSummary) {
  const object = value => value && typeof value === 'object' && !Array.isArray(value);
  if (!object(summary)) return false;
  const automaticSummary = includeAdultSummary
    ? /^Powierzchnia ciała \((?:Haycock|Du Bois)\) \d+(?:[.,]\d+)?\s*m²$/u
    : /^Powierzchnia ciała \(Haycock\) \d+(?:[.,]\d+)?\s*m²$/u;
  const noResult = row => object(row) && row.isOut === true && Object.keys(row).length === 2
    && /^(?:Wiek|Wiek noworodkowy|Brak właściwego wzoru|Nie obliczono): /u.test(row.text);
  for (const [key, values] of Object.entries(summary)) {
    if (!['clcr', 'elec', 'stone', 'ktv'].includes(key) || !Array.isArray(values)) return false;
    if (key !== 'clcr' && values.length) return false;
    // A form without results may also explain that nothing was calculated (P-POWROT-SZKIC).
    const rows = includeAdultSummary && key === 'clcr' ? values.filter(row => !noResult(row)) : values;
    if (key === 'clcr' && (rows.length > 1 || rows.some(row => !object(row)
      || Object.keys(row).some(field => !['text', 'isOut'].includes(field)) || row.isOut !== false
      || !automaticSummary.test(row.text)))) return false;
  }
  return true;
}

// The empty form's common controls are a mirror of the same working visit.
// Do not let an older dedicated carrier undo its newer shared measurement.
// Independent/anonymous calculators and explicit historical restores keep
// their own context. This operates on the detached carrier read below.
function currentPatientClcrWorkingContext(payload,renal){
  try{
    if(!emptyClcrWorkingForm(renal))return renal;
    const patientId=r.sessionStorage&&r.sessionStorage.getItem("vildaCurrentPatientId");
    const user=payload&&payload.user;
    if(!patientId||!user||typeof user!=="object")return renal;
    const name=String(payload.name||payload.fullName||[user.lastName,user.firstName].filter(Boolean).join(" ")).trim();
    const normalized=value=>String(value==null?"":value).trim().replace(/\s+/g," ").toLowerCase();
    if(!name)return renal;
    const own=(object,key)=>Object.prototype.hasOwnProperty.call(object,key);
    const groups=[renal.inputs,renal.preservedInputs].filter(value=>value&&typeof value==="object"&&!Array.isArray(value));
    let matchedName=false;
    for(const values of groups){
      if(own(values,"samePatientMode")&&![true,"true",1,"1"].includes(values.samePatientMode))return renal;
      for(const key of ["fullName","name"]){
        if(!own(values,key))continue;
        if(!normalized(values[key])||normalized(values[key])!==normalized(name))return renal;
        matchedName=true;
      }
    }
    if(!matchedName)return renal;
    const shared={name:name,fullName:name};
    for(const key of ["age","ageMonths","sex","weight","height"]){
      if(own(user,key))shared[key]=user[key]==null?"":String(user[key]);
    }
    const result=Object.assign({},renal);
    for(const key of ["inputs","preservedInputs"]){
      const values=renal[key];
      if(!values||typeof values!=="object"||Array.isArray(values))continue;
      const next=Object.assign({},values);
      for(const field of Object.keys(shared))if(own(next,field))next[field]=shared[field];
      result[key]=next;
    }
    return result;
  }catch{return renal}
}
// P-KLIRENS-NOWSZE-DANE: every page writes the main draft when it is left, hidden
// or refreshed. On return its person and measurements are therefore not older than
// their copy inside the renal draft (except after a crash of an open Klirens).
// Klirens applies them over that copy and keeps the specimen.
// Records loaded from a card, file or history keep their own saved context.
function workingPersonForClcr(payload,options){
  const user=payload&&payload.user;
  if(!options||options.isSessionRestore!==true||!user||typeof user!=="object")return null;
  const own=(object,key)=>Object.prototype.hasOwnProperty.call(object,key),person={};
  if(own(payload,"name"))person.fullName=payload.name==null?"":String(payload.name);
  for(const key of ["age","ageMonths","sex","weight","height"])if(own(user,key))person[key]=user[key]==null?"":String(user[key]);
  return person;
}
// P-KLIRENS-INNA-OSOBA: one question for Klirens and for the first save made on
// another page. Weight and height never raise it. An empty value is not a change.
const renalPersonText=value=>String(value??"").trim().replace(/\s+/g," ");
function renalPersonMonths(person){
  return renalPersonText(person.age)===""&&renalPersonText(person.ageMonths)===""?null
    :Number(person.age||0)*12+Number(person.ageMonths||0);
}
function renalPersonChanged(before,now,ageCounts){
  const differs=key=>!!renalPersonText(before[key])&&!!renalPersonText(now[key])
    &&renalPersonText(before[key]).toLowerCase()!==renalPersonText(now[key]).toLowerCase();
  const previous=renalPersonMonths(before),current=renalPersonMonths(now);
  return differs("fullName")||differs("sex")||!!ageCounts&&previous!==null&&!!current&&previous!==current;
}
function describeRenalPerson(person){
  const months=renalPersonMonths(person),years=Math.floor(months/12),rest=months%12;
  return [renalPersonText(person.fullName),{M:"mężczyzna",F:"kobieta"}[person.sex],
    months===null?"":[years||!rest?years+" l.":"",rest?rest+" mies.":""].filter(Boolean).join(" ")]
    .filter(Boolean).join(", ");
}
function confirmOtherRenalPerson(before,now){
  return r.confirm("Zmieniono dane osoby. W „Klirensie” są wyniki badań wpisane wcześniej.\n\n"
    +"Wcześniej: "+describeRenalPerson(before)+"\nTeraz: "+describeRenalPerson(now)+"\n\n"
    +"Czy wyczyścić te wyniki?\nOK – to inna osoba, wyczyść.\nAnuluj – to ta sama osoba, zostaw.");
}
// P-POWROT-SZKIC: the clinician answered in Klirens that the results belong to
// somebody else and the form is cleared. A draft already naming the new person may
// still hold that renal section. Give it the cleared form, only without a card and
// only when both name the same person. The rest of the draft stays as it was.
function replaceFormerRenalDraft(){
  try{
    const adapter=Z(),authority=captureMainSessionWriteAuthority(),scope=captureSaveReceiptScope(r.VildaVault,vildaApplyLoadedDataSequence);
    if(!f("clcrForm")||mainSessionPatientId()!==null||!mainSessionWriteAuthorityCurrent(authority)||!saveReceiptScopeCurrent(scope))return false;
    const main=adapter.readMainSession({strict:true}),own=adapter.readClcrSession();
    if(!main?.user||main.patientId||main.visit?.patientId!==null||!main.clcr||!own||hasRenalSpecimen(own)
      ||nativeSaveCarryWitness?.payloadJSON===JSON.stringify(main))return false;
    const person={fullName:main.name,sex:main.user.sex,age:main.user.age,ageMonths:main.user.ageMonths},shown=renalFields(own);
    const same=key=>!!renalPersonText(person[key])&&renalPersonText(person[key])===renalPersonText(shown[key]);
    if(!same("fullName")||!same("sex")||renalPersonMonths(person)===null||renalPersonMonths(person)!==renalPersonMonths(shown)
      ||!renalPersonChanged(renalFields(main.clcr),person,true))return false;
    return writeMainDraft(adapter,{...main,clcr:de(own)},authority,true,scope);
  }catch(error){l("vilda_data_import_export:former-renal-draft",error);return false}
}
const RENAL_PERSON_FIELDS=new Set(["fullName","name","age","ageMonths","sex","weight","height"]);
const renalFields=draft=>({...draft?.preservedInputs,...draft?.inputs});
// An empty renal form still has 24 h collection times. All its measurements are numbers.
const renalDefaultHours=(key,value)=>/hours$/i.test(key)&&String(value)==="24";
function hasRenalSpecimen(draft){
  return Object.entries(renalFields(draft)).some(([key,value])=>!RENAL_PERSON_FIELDS.has(key)&&key!=="ageDays"&&!renalDefaultHours(key,value)
    &&(typeof value==="number"||typeof value==="string"&&/^[<>≤≥~\s]*\d[\d\s.,]*$/.test(value)));
}
// Klirens always writes every field of its form. A field missing here therefore
// means its default value; Klirens resets the form before it applies such a draft.
function clearedRenalDraft(draft){
  const setting=/unit$|_entry_mode$|_inputMode$|^(?:formulaPicker|currentVersion)$/i;
  return {...draft,inputs:Object.fromEntries(Object.entries(renalFields(draft)).filter(([key])=>RENAL_PERSON_FIELDS.has(key)||setting.test(key))),
    preservedInputs:{},summary:{clcr:[],elec:[],stone:[],ktv:[]}};
}
// Start saves the renal draft without showing it. Ask before the first save under
// a changed person: the question in Klirens would come only after that visit.
// The answer stays in the draft, so Klirens and the next save do not ask again.
// With an open card a save under another name is refused anyway.
function settleRenalSpecimenForSave(payload,fence,scope,authority){
  const adapter=fence.adapter,draft=f("clcrForm")||mainSessionPatientId()?null:payload.clcr;
  if(!draft||!hasRenalSpecimen(draft))return true;
  const before=renalFields(draft),user=payload.user||{},now={fullName:payload.name,sex:user.sex,age:user.age,ageMonths:user.ageMonths,weight:user.weight,height:user.height};
  if(!renalPersonChanged(before,now,true))return true;
  const main=adapter.readMainSession();
  if(main&&JSON.stringify(main)!==fence.payloadJSON)return false;
  const other=confirmOtherRenalPerson(before,now);
  // Either way the draft now belongs to the person being saved. A result kept in it
  // was calculated for the previous data, so its text goes; the specimen may stay.
  const kept=other?clearedRenalDraft(draft):draft,inputs={...kept.inputs};
  for(const key of Object.keys(now))if(other||renalPersonText(now[key]))inputs[key]=String(now[key]??"");
  if(renalPersonMonths(before)!==renalPersonMonths(inputs)&&inputs.ageDays)inputs.ageDays="";
  const next={...kept,inputs,summary:{clcr:[],elec:[],stone:[],ktv:[]}};
  if(!adapter.writeClcrSession(next))return false;
  if(other){
    // The common draft copies every field. A change still waiting there carries the old copies.
    r.vildaPersistFlushNow?.({force:true});
    if(!adapter.updateShared((_shared,persisted)=>{
      for(const key of Object.keys(before))if(!Object.hasOwn(next.inputs,key))delete persisted?.byId?.[key];
    },{force:true}))return false;
  }
  payload.clcr=next;
  if(r.lastLoadedData?.clcr)r.lastLoadedData.clcr=de(next);
  if(!main)return true;
  // The save was just matched to the main draft. Change the renal section in that
  // draft and in its proof together, so the old specimen cannot be carried back.
  main.clcr=de(next);
  if(!writeMainDraft(adapter,main,authority,true,scope))return false;
  fence.payloadJSON=JSON.stringify(main);
  const witness=fence.witness;
  if(witness){
    witness.payloadJSON=fence.payloadJSON;
    if(witness.appliedPayloadJSON)witness.appliedPayloadJSON=JSON.stringify({...JSON.parse(witness.appliedPayloadJSON),clcr:next});
  }
  return true;
}
function currentClcrForSessionRestore(payload,options){
  if(!options||options.isSessionRestore!==true||!payload||typeof payload!=="object"||!payload.clcr||typeof payload.clcr!=="object")return payload;
  try{
    const getter=A(options,"getVildaPersistenceAdapter","getVildaPersistenceAdapter")||Z||ue;
    const current=readCurrentClcrCarrier(getter.call(r));
    // A missing dedicated draft still permits the historical main-only form
    // to restore. A present draft, even with only cleared inputs, is newer.
    if(current.known&&current.value!==null)return Object.assign({},payload,{clcr:currentPatientClcrWorkingContext(payload,current.value)});
  }catch(error){l("vilda_data_import_export:restore-current-clcr-session",error)}
  return payload;
}
// A current main draft can explicitly say that the renal draft was removed
// while this pane was hidden. Drop only that pane's obsolete preservation
// cache before restoration can collect it again. A present dedicated draft
// (including pending anonymous measurements) always retains its own authority.
function clearDiscardedClcrCarryOnSessionRestore(payload,options){
  if(!options||options.isSessionRestore!==true||!payload||
    !Object.prototype.hasOwnProperty.call(payload,"clcr")||payload.clcr!==null)return;
  try{
    const getter=A(options,"getVildaPersistenceAdapter","getVildaPersistenceAdapter")||Z||ue;
    const current=readCurrentClcrCarrier(getter.call(r));
    if(!current.known||current.value!==null)return;
    const runtime=r.VildaClcrSessionRuntime;
    if(runtime&&typeof runtime.clearVersionValueVault==="function")runtime.clearVersionValueVault();
    else if(typeof r.clcrClearVersionValueVault==="function")r.clcrClearVersionValueVault();
  }catch(error){l("vilda_data_import_export:restore-discarded-clcr-carry",error)}
}
function mainSessionPanelIsStale(){
  try{const panel=r.VildaPanelPacjent;return !!(panel&&typeof panel.nieaktualny==="function"&&panel.nieaktualny())}
  catch{return false}
}
// P-SESJA-AKTYWNY-AUTOR: debounce/load retries retain the document and visit
// that scheduled them. The shell flushes its outgoing source before transfer;
// browser-tab visibility is deliberately not part of write authorization.
function captureMainSessionWriteAuthority(){
  try{
    if(growthPending()||mainSessionPanelIsStale())return null;
    const panel=r.VildaPanelPacjent;
    const scoped=!!(panel&&typeof panel.captureWriteAuthority==="function");
    const ticket=scoped?panel.captureWriteAuthority():null;
    if(scoped&&!ticket)return null;
    return {growthGeneration:growthGeneration(),freeGrowth:freeGrowth(),panel:panel,ticket:ticket,scoped:scoped,sequence:vildaApplyLoadedDataSequence,generation:saveScopeGeneration};
  }catch{return null}
}
function mainSessionWriteAuthorityCurrent(authority,confirmedDraft=false){
  try{
    if(!authority||growthPending()||!confirmedDraft&&authority.growthGeneration!==growthGeneration()||authority.freeGrowth!==freeGrowth()||authority.sequence!==vildaApplyLoadedDataSequence||authority.generation!==saveScopeGeneration||mainSessionPanelIsStale())return false;
    return !authority.scoped||r.VildaPanelPacjent===authority.panel&&authority.panel.isWriteAuthorityCurrent(authority.ticket);
  }catch{return false}
}
// Only the internal accepted-load producer keeps its existing first-write
// contract. It has a separate, late PID publication; a natural Start writer
// must never use that path to bypass current carrier proof.
const ACCEPTED_LOAD_MAIN_WRITE=Object.freeze({});
// A false return from saveNow may mean an empty form, an inactive panel or
// a restore in progress. Only a failed write by the current document is a
// storage failure. Never carry the warning into a different account or form.
let failedMainSessionWrite=null,mainSessionOwnerConflict=false;
const mainSessionConflictMessage="Kopia robocza dotyczy innej karty pacjenta. Otwórz ponownie właściwą kartę z bazy przed zapisem.";
function currentDraftFailure(){
  return !!failedMainSessionWrite&&mainSessionWriteAuthorityCurrent(failedMainSessionWrite.authority);
}
function hasUnconfirmedMainSessionWrite(){
  // During the post-Clear delay the original document still owns the
  // scheduled retry. Do not park it before the new draft is readable.
  const load=pendingAcceptedPatientLoad;
  return currentDraftFailure()||!!(load?.phase==="completed"&&acceptedPatientLoadContextCurrent(load,true));
}
function warnMainSession(message){
  try{r.VildaDymek?.pokaz(message,{ton:"uwaga"})}catch(_){}
}
function markUnconfirmedMainSessionWrite(authority,confirmation){
  if(!mainSessionWriteAuthorityCurrent(authority))return;
  const first=!currentDraftFailure();
  failedMainSessionWrite={authority,confirmation:confirmation||(!first&&failedMainSessionWrite.confirmation)};
  if(first)warnMainSession("Nie udało się potwierdzić zapisu kopii roboczej. Nie odświeżaj strony. Sprawdź dane przed dalszą pracą.");
}
function retryDraftConfirmation(adapter){
  // If the write succeeded but the immediate read failed, admit that exact
  // payload only while its original writer, account and adapter are current.
  const failed=failedMainSessionWrite,attempt=failed?.confirmation;
  if(!attempt||attempt.adapter!==adapter||!currentDraftFailure()||!saveReceiptScopeCurrent(attempt.scope))return;
  const value=adapter.readMainSession();
  if(JSON.stringify(value)!==attempt.payloadJSON||failedMainSessionWrite!==failed||adapter!==Z())return;
  rememberNativeSaveCarry(value,adapter,failed.authority,attempt.scope);
}
function writeMainDraft(adapter,payload,authority,verify,scope){
  let written=false,confirmation=null;
  try{
    if(!acceptsGrowthWrite(payload)||!adapter.writeMainSession(payload))return false;
    // Confirm that the next page can read the payload before recording a new
    // native carry witness. A silent drop must not invalidate the old one.
    // Accepted loads have a dedicated read-back in finalizeAcceptedPatientLoadCarry.
    if(verify&&typeof adapter.readMainSession==="function"){
      confirmation={adapter,scope,payloadJSON:JSON.stringify(payload)};
      if(JSON.stringify(adapter.readMainSession())!==confirmation.payloadJSON)return false;
    }
    written=true;
    return true;
  }finally{
    if(mainSessionWriteAuthorityCurrent(authority)){
      if(written){failedMainSessionWrite=null;mainSessionOwnerConflict=false}
      else if(!(Number(r.__vildaPersistClearUntil)>Date.now()))markUnconfirmedMainSessionWrite(authority,confirmation);
    }
  }
}
// A locked DocPro page can display only its subscription banner. If startup
// refused to adopt an anonymous encounter, do not manufacture one on exit.
// This proof is for a no-op only. It cannot grant a restore or write.
let lockedDocProRead=null;
function discardLockedDocProRead(){
  const read=lockedDocProRead;
  lockedDocProRead=null;
  read?.observer?.disconnect();
}
function onlyDocProBanner(read){
  const root=r.document.documentElement,access=r.VildaProAccess;
  return access===read.access&&access.hasAccess()===false&&access.getDisplayState()==="free"
    &&root.classList.contains("vilda-pro-inactive")&&!root.classList.contains("vilda-pro-active")
    &&!root.classList.contains("vilda-pro-pending")&&read.banner===f("proGateBanner")
    &&read.container===r.document.querySelector(".main-content > .container")&&read.form===f("calcForm")
    &&read.form.parentElement===read.container&&r.getComputedStyle(read.container).display==="none"
    &&r.getComputedStyle(read.banner).display==="flex"&&read.banner.getClientRects().length>0;
}
function touchedDocProGate(records){
  return records.some(record=>record.target!==r.document.documentElement
    ||!record.oldValue?.split(/\s+/).includes("vilda-pro-inactive")
    ||/(?:^|\s)vilda-pro-(active|pending)(?:\s|$)/.test(record.oldValue));
}
// Restoring an absent puberty assessment changes only its technical
// mode in the calculation key. Keep all facts including the full key,
// allowing that one transition only after the actual producer reports it.
function noteEmptyAssessmentRestore(read){
  const before=JSON.parse(read.basis),data=before.advanced?.data;
  const absent='"assessmentContext":{"status":"absent","assessment":null,"legacy":null,"mode":null,"patientId":null,"visit":null,';
  if(typeof data?.calculationFingerprint!=="string"||!data.calculationFingerprint.includes(absent))return;
  data.calculationFingerprint=data.calculationFingerprint.replace(absent,absent.replace('"mode":null','"mode":"restored"'));
  read.restoredBasis=JSON.stringify(before);
}
function lockedDocProOwner(read){
  const {source,host}=read;
  if(!host)return source.shell.confirmsStartDraft(r,source.payloadJSON)===true;
  if(host!==source.parent.VildaVault||!host.isUnlocked()||host.getCurrentUser()?.userId!==source.scope.ownerId)return false;
  host.assertSyncOperationSession(read.hostToken);
  // The main draft has no renal section. Fence an orphan or a failed
  // read through exit. The normal reader alone maps parse errors to null.
  try{
    if(source.adapter.readClcrSession({fieldsOnly:true})!==null||source.adapter.readClcrSession()!==null)read.renalConflict=true;
  }catch{read.renalConflict=true}
  return true;
}
function lockedDocProCurrent(read,options){
  try{
    const {source,basis,storage,context}=read;
    if(!nativeRestoreCarrySourceCurrent(source)||read.edited||failedMainSessionWrite||nativeSaveCarryWitness
      ||pendingAcceptedPatientLoad||saveClearDepth||saveRestoreDepth||mainSessionOwnerConflict||Bwczytany0()
      ||r.VildaVisitContext!==context||context.capture(null,{patientId:null,readOnly:true})
      ||r.sessionStorage.getItem("vildaCurrentPatientId")!==null||storage!==source.adapter.getStorage("session")
      ||!onlyDocProBanner(read)||!lockedDocProOwner(read)
      ||JSON.stringify(source.adapter.readMainSession({strict:true}))!==source.payloadJSON)return false;
    const current=currentMainRestoreFormBasis(options);
    return current!==null&&(current===basis||current===read.restoredBasis)
      &&explicitMainRestoreCurrent(source,options,current)&&lockedDocProOwner(read)
      &&!read.edited&&!failedMainSessionWrite&&onlyDocProBanner(read)
      &&!touchedDocProGate(read.observer.takeRecords())&&nativeRestoreCarrySourceCurrent(source);
  }catch{return false}
}
function confirmedLockedStartDraftExit(){
  const read=lockedDocProRead;
  return !!(read&&!read.host&&lockedDocProCurrent(read,pe())&&!read.renalConflict&&read===lockedDocProRead);
}
function rememberLockedDocPro(source,options,basis,context,storage,current,saved){
  if(!source.shell||source.activation?.route!=="docpro"||!source.authority.scoped||source.scope.patientId!==null
    ||!source.scope.ownerId||!context.forMeasurement(saved,{historical:true})||current.patientId||saved.patientId
    ||!compatibleMainSessionIdentity(current,saved,true)||current.name!==saved.name
    ||current.zscore?.dataSource!==saved.zscore?.dataSource||!current.user||JSON.stringify(current.user)!==JSON.stringify(saved.user)
    ||!f("proGateBanner")||!f("calcForm"))return;
  const read={source,basis,context,storage,access:r.VildaProAccess,banner:f("proGateBanner"),
    container:r.document.querySelector(".main-content > .container"),form:f("calcForm")};
  if(!onlyDocProBanner(read))return;
  if(source.shell.confirmsStartDraft(r,source.payloadJSON)!==true){
    // A hard reload retires the old Start writer. Permit a read-only exit
    // only for the missing intake selector, never for differing results.
    if(source.parent.performance.getEntriesByType("navigation")[0]?.type!=="reload"||source.activation.epoch!==1
      ||typeof saved.intake?.pal!=="string"||!Number.isFinite(saved.plan?.palFactor))return;
    const user=current.user,months=user.ageMonths??0,age=(user.age??0)+months/12;
    const intake=r.energyNormalizePal?.(age,months,saved.plan.palFactor,"clinical")?.pal;
    const chosen=r.energyNormalizePal?.(age,months,Number(saved.intake.pal),"clinical")?.pal;
    if(current.clcr!==null||saved.clcr!==null||!Number.isFinite(intake)||!Number.isFinite(chosen)||chosen.toFixed(1)!==saved.intake.pal
      ||!sameKeptVisitForm(current,{...saved,intake:{...saved.intake,pal:intake.toFixed(1)}},source.shell))return;
    read.host=source.parent.VildaVault;
    read.hostToken=read.host.captureSyncOperationSession();
  }
  read.observer=new r.MutationObserver(records=>{
    if(read!==lockedDocProRead)return;
    if(r.frameElement?.hidden){discardLockedDocProRead();return}
    try{if(touchedDocProGate(records)||!onlyDocProBanner(read))read.edited=true}
    catch{read.edited=true}
  });
  try{
    read.observer.observe(r.document.documentElement,{attributes:true,attributeFilter:["class"],attributeOldValue:true});
    read.observer.observe(read.container,{attributes:true,attributeFilter:["class","style","hidden"]});
    read.observer.observe(read.banner,{attributes:true,attributeFilter:["class","style","hidden"]});
    read.observer.observe(r.frameElement,{attributes:true,attributeFilter:["hidden"]});
    if(!initialMainSessionFormEdited&&!initialMainSessionRestoreResult&&lockedDocProCurrent(read,options)){
      source.scope.vault.onLock(discardLockedDocProRead);
      lockedDocProRead=read;
    }
  }finally{if(read!==lockedDocProRead)read.observer.disconnect()}
}
function oe(e,scheduledAuthority,origin,acceptedOperation){if(pendingAcceptedPatientLoad&&acceptedOperation!==pendingAcceptedPatientLoad)return!1;const t=pe(e),a=!!(t&&t.force),authority=scheduledAuthority===undefined?captureMainSessionWriteAuthority():scheduledAuthority;if(!mainSessionWriteAuthorityCurrent(authority))return!1;if(Gp_r(t)||Gp_k(t)||!a&&Be(t))return!1;
if(mainSessionOwnerConflict&&origin!==ACCEPTED_LOAD_MAIN_WRITE)return false;
if(lockedDocProRead&&origin!==ACCEPTED_LOAD_MAIN_WRITE){
  const read=lockedDocProRead;
  if(!lockedDocProCurrent(read,t)||read.renalConflict||read!==lockedDocProRead)markUnconfirmedMainSessionWrite(authority);
  return false;
}
if(!ge(t)){
  // This document could previously save a working copy. A now unavailable
  // session store cannot be treated as an intentional no-op on a blank page.
  if(nativeSaveCarryWitness||t.persistence||Z()?.getStorage){
    try{if(Re(Jt(t)()))markUnconfirmedMainSessionWrite(authority)}catch(_){markUnconfirmedMainSessionWrite(authority)}
  }
  return false;
}
try{$&&(clearTimeout($),$=null)}catch(o){l("vilda_data_import_export:saveMainSessionNow:timer",o)}try{
if(prepareWorkingGrowthSource()){markUnconfirmedMainSessionWrite(authority);return false}
const saveScope=captureSaveReceiptScope(r.VildaVault,vildaApplyLoadedDataSequence),captureSequence=nativeUserDataCaptureSequence,o=Jt(t),n=o?o():null,collectedSequence=nativeUserDataCaptureSequence;if(!mainSessionWriteAuthorityCurrent(authority))return!1;if(!Re(n))return a?!1:(re(t),!1);if(n&&n.version===1){const i=Z();if(i&&typeof i.writeMainSession=="function"){
let nativeMainFence=null;
const nativeSequence=n&&nativeUserDataCaptures.get(n);
const acceptedWrite=origin===ACCEPTED_LOAD_MAIN_WRITE&&acceptedOperation;
const acceptedNative=acceptedWrite&&nativeSequence>captureSequence&&nativeSequence<=collectedSequence;
if(acceptedWrite&&i!==acceptedOperation.adapter)return!1;
if(!acceptedWrite)retryDraftConfirmation(i);
if(acceptedNative&&!prepareAcceptedPatientLoadCarry(n,acceptedOperation))return!1;
if(origin!==ACCEPTED_LOAD_MAIN_WRITE&&f("intakePal")&&nativeSequence>captureSequence&&nativeSequence<=collectedSequence
  &&(saveScope||nativeSaveCarryWitness)){
  nativeMainFence={};
  if(!prepareNativeSaveCarry(n,saveScope,nativeMainFence)){
    markUnconfirmedMainSessionWrite(authority);return false;
  }
}
if(!f("intakePal")&&typeof i.readMainSession==="function"){
  const previous=i.readMainSession(),carry=mainSessionMergeSource(n,previous);
  // A later autosave must not turn a rejected carrier into a trusted base
  // for the next explicit Save. Initial loads use their own incoming record.
  if(!carry.incoming&&!acceptedWrite){
    const witness=nativeSaveCarryWitness;
    if(nativeSequence>captureSequence&&nativeSequence<=collectedSequence&&witness){
      if(!draftAccountCurrent(witness,saveScope,i)||witness.scope.patientId!==saveScope.patientId||
        JSON.stringify(previous)!==witness.payloadJSON){markUnconfirmedMainSessionWrite(authority);return false;}
      nativeMainFence={adapter:i,witness:null,payloadJSON:witness.payloadJSON};
      // A fresh DocPro pane retained this anonymous visit on the strength
      // of two identical records. Its first autosave must not silently
      // replace the specimen if only the dedicated session has changed.
      if(witness.kind==="accepted-kept-visit"&&previous?.clcr!=null&&!f("clcrForm"))
        nativeMainFence.renalJSON=JSON.stringify(previous.clcr);
    }
    if(!canContinueDraft(n,previous,mainSessionPatientId(),nativeMainFence?witness:null)){
      // A partial page may already contain an edit that exists only here.
      // Refusing its write must also prevent the shell from parking the editor.
      if(nativeSequence>captureSequence&&nativeSequence<=collectedSequence&&saveScope)
        markUnconfirmedMainSessionWrite(authority);
      return false;
    }
  }
  mergeMainSessionOwnedFields(n,carry.source,previous,carry.incoming?.previousWriter,saveScope);
}
/* P-GH-SESJA-LISTA (2026-10-06): na stronach bez #intakePal (docpro, klirens) liste punktow terapii GH w sesji glownej wyznacza pamiec modulu GH_THERAPY_POINTS tej karty, gdy klucz istnieje (takze pusta lista): to ta sama lista, ktora pisza monitor GH, wczytanie pacjenta i mostek. Brak klucza - scalanie jak dotad (Et). Inne pola i listy bez zmian; strona z tabela spozycia bez zmian. Rejestr: docs/clinical/ALGORITHMS.md, P-GH-SESJA-LISTA. */try{const s=r.document;if(!(s&&s.getElementById&&s.getElementById("intakePal"))&&typeof i.readModuleJSON=="function"){const Gm=i.readModuleJSON("GH_THERAPY_POINTS",null);Array.isArray(Gm)&&(n.ghTherapyPoints=Gm)}}catch(Ge){l("vilda_data_import_export:saveMainSessionNow:gh-module",Ge)}
if(acceptedWrite&&acceptedOperation.renalSwitch)n.clcr=de(acceptedOperation.renalSwitch.next);
else preserveCurrentClcrInMainSession(n,i);
if(!acceptedWrite&&!carryAcceptedHistory(n,authority))return false;
if(!mainSessionWriteAuthorityCurrent(authority)||acceptedWrite&&!acceptedPatientLoadContextCurrent(acceptedOperation,true))return!1;
if(nativeMainFence&&(!nativeMainCarryFenceCurrent(nativeMainFence,saveScope,i)
  ||nativeMainFence.renalJSON&&JSON.stringify(n.clcr)!==nativeMainFence.renalJSON)){
  markUnconfirmedMainSessionWrite(authority);return false;
}
if(n.visit?.patientId&&r.__VILDA_HOME_GABINET_PREVIEW__===true){
  const encounter=r.VildaHomeEncounter||homeVisitWriter()?.encounter;
  const marker=encounter?.draftForSession?.(n.visit,!!acceptedWrite);
  // A partial page or a restoring editor can retain the generation it
  // received, never invent the generation of a more recent vault receipt.
  const prior=!marker&&!acceptedWrite&&nativeMainFence?.payloadJSON&&JSON.parse(nativeMainFence.payloadJSON);
  const retained=prior&&sameIdentifiedVisit(n.visit,prior.visit)&&prior._vildaVisitDraft;
  if(marker||retained)n._vildaVisitDraft=marker||retained;
  if(acceptedWrite&&acceptedOperation.measurement)n._vildaClcrSource=acceptedOperation.measurement.sealed;
  else if(prior?._vildaClcrSource&&sameIdentifiedVisit(n.visit,prior.visit)&&!committedClcrVisit(n.visit))
    n._vildaClcrSource=prior._vildaClcrSource;
}
if((f("advMeasurements")||nativeMainFence?.payloadJSON)&&growthSourceConflict(n,nativeMainFence?.payloadJSON)){
  markUnconfirmedMainSessionWrite(authority);return false;
}
// A draft handed to another pane would lose the in-memory evidence of a
// detached pair. Keep this editor open for correction. Loading stays passive.
if(!acceptedWrite&&nativeSequence>captureSequence&&nativeSequence<=collectedSequence&&liveGrowthPairConflict(n.visit)){
  markUnconfirmedMainSessionWrite(authority);return false;
}
const w=writeMainDraft(i,n,authority,!acceptedWrite,saveScope);
if(w&&acceptedWrite&&acceptedPatientLoadContextCurrent(acceptedOperation,true)){
  acceptedOperation.writtenJSON=JSON.stringify(n);
  if(acceptedOperation.phase==="completed"&&!finalizeAcceptedPatientLoadCarry(acceptedOperation)&&pendingAcceptedPatientLoad===acceptedOperation){
    markUnconfirmedMainSessionWrite(authority);return false;
  }
}
if(w)recalculatedIntake=null;
if(w&&!acceptedWrite)rememberNativeSaveCarry(n,i,authority,saveScope);
if(w)try{r.__vildaMainSessionPoWczytaniu=!1;pendingIncomingMainSessionCarry=null;if(pendingSynthesizedMainPlanPal&&pendingSynthesizedMainPlanPal.ready)pendingSynthesizedMainPlanPal=null;if(pendingNewMeasurementBasicArchive&&!pendingNewMeasurementBasicArchive.consumed){pendingNewMeasurementBasicArchive.consumed=true;pendingNewMeasurementBasicArchive.data=null}}catch{}return w}}}catch(o){markUnconfirmedMainSessionWrite(authority);l("vilda_data_import_export:saveMainSessionNow",o)}return!1}/* P-SESJA-OBCA (2026-09-30): na stronach bez #intakePal (docpro, klirens) nowa sesja glowna uzupelnia puste pola z poprzedniej (Et), zeby nie gubic pol innych stron. Zaraz po wczytaniu rekordu innej osoby bez „Wyczysc” (skok z notatki do punktu GH, autouzupelnianie nazwiska, „Odrzuc” w oknie niezapisanych zmian) poprzednia sesja nalezy do kogos innego: puste pola nowej wizyty (wiek, masa) dostawaly liczby poprzedniego, niezapisanego pacjenta, a po F5 i „Zapisz” trafialy do rekordu wczytanego. Pierwszy zapis po wczytaniu nie scala sesji, gdy imie i nazwisko albo data urodzenia sie roznia; dla tej samej osoby scala jak dotad. */function Gt_tozsamosc(e){try{const t=e&&e.user&&typeof e.user=="object"?e.user:{};let a=[t.lastName,t.firstName].filter(function(o){return typeof o=="string"&&o.trim()}).join(" ");return a||(a=e&&typeof e.name=="string"?e.name:""),String(a).toLowerCase().replace(/\s+/g," ").trim()}catch{return""}}function Gt_obcaSesja(e,t){try{if(!r.__vildaMainSessionPoWczytaniu)return!1}catch{return!1}if(Gt_tozsamosc(e)!==Gt_tozsamosc(t))return!0;const a=e&&e.user&&e.user.dobISO,o=t&&t.user&&t.user.dobISO;return!!(a&&o&&a!==o)}function Pe(e,t){const a=pe(t),authority=captureMainSessionWriteAuthority();if(!authority||!ge(a)||Be(a))return!1;if(e&&e.target)try{if(typeof e.target.matches=="function"&&!e.target.matches("input, select, textarea"))return!1}catch(o){l("vilda_data_import_export:scheduleMainSessionSave:target",o)}return $&&clearTimeout($),$=setTimeout(()=>{$=null,!Be(a)&&oe(a,authority)},300),!0}// A main-session restore owns both deferred handles and only its own flags.
// Explicit Clear/load cancels the producer, without publishing its old session.
let mainSessionRestoreOwner=null;
function releaseMainSessionRestoreOwner(owner,restoreFlags){
  if(!owner||mainSessionRestoreOwner!==owner)return false;
  mainSessionRestoreOwner=null;
  if(owner.frame!==null)try{
    if(typeof r.cancelAnimationFrame==="function")r.cancelAnimationFrame(owner.frame);
  }catch(error){l("vilda_data_import_export:main-session:cancel-frame",error)}
  if(owner.timer!==null)try{clearTimeout(owner.timer)}catch(error){l("vilda_data_import_export:main-session:cancel-timer",error)}
  if(ae===owner.timer)ae=null;
  owner.frame=null;owner.timer=null;
  if(restoreFlags&&owner.ownsRestoreFlags){
    ve=false;
    try{
      // A surrounding restore may have owned true before this producer began.
      if(r.__vildaPersistRestoring===true)r.__vildaPersistRestoring=owner.previousRestoring;
    }catch(error){l("vilda_data_import_export:main-session:release-flags",error)}
  }
  return true;
}
function cancelMainSessionRestoreFinalizer(){
  return releaseMainSessionRestoreOwner(mainSessionRestoreOwner,true);
}
function beginMainSessionRestoreOwner(previousRestoring){
  invalidateSaveScope();
  cancelMainSessionRestoreFinalizer();
  const owner={previousRestoring:previousRestoring===undefined?!!r.__vildaPersistRestoring:previousRestoring,
    sequence:vildaApplyLoadedDataSequence,frame:null,timer:null,ownsRestoreFlags:false};
  mainSessionRestoreOwner=owner;
  return owner;
}
function dispatchMainSessionRestored() {
  try {
    if (r.document && typeof r.document.dispatchEvent === "function" && typeof r.CustomEvent === "function")
      r.document.dispatchEvent(new r.CustomEvent("vilda:main-session-restored", { detail: { source: "main-session" } }));
  } catch (error) { l("vilda_data_import_export:main-session:restored-event", error); }
}
function Mt(e,t,initialOutcome){
  const a=pe(t);
  // The internal producer supplies its token; the public three-argument API
  // creates a fresh token and invalidates an older finalizer.
  const suppliedOwner=arguments[3],previousOwner=mainSessionRestoreOwner;
  if(!suppliedOwner&&!initialOutcome&&previousOwner)
    initialOutcome=previousOwner.outcome||{ready:false,reason:"superseded-finalizer-unknown"};
  const owner=suppliedOwner||beginMainSessionRestoreOwner(e);
  owner.outcome=initialOutcome||null;
  if(mainSessionRestoreOwner!==owner)return false;
  if(!suppliedOwner&&previousOwner&&previousOwner.ownsRestoreFlags){
    owner.ownsRestoreFlags=true;
    ve=true;
    try{r.__vildaPersistRestoring=true}catch(error){l("vilda_data_import_export:main-session:acquire-flags",error)}
  }
  owner.sequence=vildaApplyLoadedDataSequence;
  const o=()=>{
    if(mainSessionRestoreOwner!==owner)return;
    if(owner.sequence!==vildaApplyLoadedDataSequence){
      const released=releaseMainSessionRestoreOwner(owner,true);
      if(released&&owner.outcome)settleInitialMainSessionRestore(false,"superseded-restore-sequence");
      return;
    }
    rememberAcceptedMainRestoreCarry(owner);
    releaseMainSessionRestoreOwner(owner,false);
    ae=null;ve=!1;try{r.__vildaPersistRestoring=e}catch(i){l("vilda_data_import_export:finalizeMainSessionRestore:flag",i)}
    try{oe(a)}catch(i){l("vilda_data_import_export:finalizeMainSessionRestore:saveNow",i)}Gp_o(),dispatchMainSessionRestored();if(initialOutcome)settleInitialMainSessionRestore(initialOutcome.ready,initialOutcome.reason)};try{ae&&clearTimeout(ae)}catch(i){l("vilda_data_import_export:finalizeMainSessionRestore:clearTimer",i)}
  const n=()=>{
    if(mainSessionRestoreOwner!==owner)return;
    owner.frame=null;
    try{owner.timer=ae=setTimeout(o,0)}catch(error){
      const released=releaseMainSessionRestoreOwner(owner,true);
      if(released&&initialOutcome)settleInitialMainSessionRestore(false,"schedule-failed");
      throw error;
    }
  };
  try{if(typeof r.requestAnimationFrame==="function"){owner.frame=r.requestAnimationFrame(n);return true}}
  catch(error){l("vilda_data_import_export:finalizeMainSessionRestore:raf",error)}
  n();return true;
}// P-ODSWIEZENIE, czesc 2: z wczytanym pacjentem blob sesji jest JEDYNA pelna kopia formularza
// (sharedUserData celowo nie trzyma nazwiska, a `loadedComparisonData` to rekord sprzed edycji).
// Dotad restore sesji odpuszczal, gdy jakies pole mialo juz dane — po F5 zostawal formularz
// bez nazwiska albo bez daty i wieku, zaleznie od tego, ktora warstwa zdazyla pierwsza.
function Bwczytany0(){try{if(typeof r._vildaCurrentPatientId=="string"&&r._vildaCurrentPatientId)return!0}catch{}try{return!!(r.sessionStorage&&r.sessionStorage.getItem("vildaCurrentPatientId"))}catch{return!1}}
/* P-ODTWARZANIE-WYNIKOW: a saved patient's full form must not restore
 * against a vault still being resumed by AuthUI. The examination carrier correctly
 * rejects a locked owner; reading it during that interval would erase the freshly
 * restored examination. Keep Ke=false so the existing pre-restore write barrier
 * also protects the complete session. No patient payload is captured here.
 * Once boot settles (including failure), the original restore rules apply. */
let pendingAuthMainSession = null;
const mainSessionBoundVaults = new WeakSet();
function mainSessionPatientId() {
  try {
    if (r.sessionStorage && typeof r.sessionStorage.getItem === "function")
      return r.sessionStorage.getItem("vildaCurrentPatientId") || null;
  } catch (_) { /* Keep the existing window fallback when storage is unavailable. */ }
  return typeof r._vildaCurrentPatientId === "string" ? r._vildaCurrentPatientId || null : null;
}
function mainSessionPendingAuth() {
  try {
    const vault = r.VildaVault, auth = r.VildaAuthUI, patientId = mainSessionPatientId();
    if(vault&&r.VildaGrowthMode?.pending())return { patientId, vault };
    if(!vault||typeof vault.isUnlocked!=="function"||!auth
      ||typeof auth.isBootReady!=="function"||auth.isBootReady()!==false)return null;
    // The real non-guest bootstrap may still be unlocking its account. Wait
    // for its completion before capturing a carrier or an account/key ticket.
    const guest=!patientId&&typeof auth.isGuestMode==="function"?auth.isGuestMode():null;
    if(guest===true)return null;
    const owned=patientId||guest===false||vault.isUnlocked()&&typeof vault.getCurrentUser==="function"
      &&(vault.getCurrentUser()||{}).userId;
    return owned ? { patientId: patientId, vault: vault } : null;
  } catch (_) { return null; }
}
// A clear (e.g. choosing guest mode on the login screen) supersedes the startup
// restore still waiting for the plan. Once no draft is stored, nothing older is
// left for the pre-restore barrier (Gp_k) to protect from this tab's saves.
function supersedeClearedMainSessionRestore() {
  try {
    const adapter = Z();
    if (typeof adapter?.readRaw === "function" && adapter.readRaw("session", adapter.KEYS?.MAIN_SESSION || la) == null) Ke = !0;
  } catch (_) { /* A draft that cannot be checked stays protected. */ }
}
function cancelPendingMainSessionRestore() {
  const pending = pendingAuthMainSession;
  if (!pending) return;
  pendingAuthMainSession = null;
  pending.cleanup.forEach(function (cleanup) { try { cleanup(); } catch (_) {} });
  if (pending.frame !== null) {
    try {
      if (pending.usesFrame && typeof r.cancelAnimationFrame === "function") r.cancelAnimationFrame(pending.frame);
      else if (!pending.usesFrame && typeof r.clearTimeout === "function") r.clearTimeout(pending.frame);
    } catch (_) { /* The callback also verifies its token before doing any work. */ }
  }
}
function deferMainSessionUntilAuth(options) {
  const explicit=arguments[1]===true;
  const context = mainSessionPendingAuth();
  if (!context) return false;
  const doc = r.document;
  if (!doc || typeof doc.addEventListener !== "function") return false;
  if (pendingAuthMainSession && pendingAuthMainSession.vault === context.vault
      && pendingAuthMainSession.patientId === context.patientId
      && pendingAuthMainSession.sequence === vildaApplyLoadedDataSequence) {
    pendingAuthMainSession.options = options;
    pendingAuthMainSession.explicit = pendingAuthMainSession.explicit || explicit;
    return true;
  }
  cancelPendingMainSessionRestore();
  const pending = { vault: context.vault, patientId: context.patientId,
    sequence: vildaApplyLoadedDataSequence, options: options, explicit: explicit, cleanup: [], frame: null, usesFrame: false, suspended: false };
  pendingAuthMainSession = pending;
  function cancel() { if (pendingAuthMainSession === pending) cancelPendingMainSessionRestore(); }
  function cleared() {
    if (pendingAuthMainSession !== pending) return;
    cancel();
    supersedeClearedMainSessionRestore();
  }
  function resume() {
    pending.frame = null;
    if (pendingAuthMainSession !== pending || pending.suspended) return;
    if (Ke || r.VildaVault !== pending.vault || mainSessionPatientId() !== pending.patientId
        || vildaApplyLoadedDataSequence !== pending.sequence) { cancel(); return; }
    if (mainSessionPendingAuth()) return;
    const latestOptions = pending.options;
    cancel();
    // Read the current session only now. A newer load or clear always wins.
    Fe(latestOptions,pending.explicit);
  }
  function requestResume() {
    if (pendingAuthMainSession !== pending || pending.suspended || pending.frame !== null) return;
    pending.usesFrame = typeof r.requestAnimationFrame === "function";
    pending.frame = pending.usesFrame ? r.requestAnimationFrame(resume) : r.setTimeout(resume, 0);
  }
  pending.requestResume = requestResume;
  function listen(target, type, callback) {
    if (!target || typeof target.addEventListener !== "function") return;
    target.addEventListener(type, callback);
    pending.cleanup.push(function () {
      if (typeof target.removeEventListener === "function") target.removeEventListener(type, callback);
    });
  }
  try {
    listen(doc, "vilda:auth-boot-settled", requestResume);
    listen(doc, "vilda:growth-mode-changed", requestResume);
    listen(doc, "vilda:patient-loaded", cancel);
    listen(doc, "vilda:user-state-cleared", cleared);
    listen(r, "vilda:user-state-cleared", cleared);
    listen(r, "pagehide", function () {
      pending.suspended = true;
      if (pending.frame !== null) {
        if (pending.usesFrame && typeof r.cancelAnimationFrame === "function") r.cancelAnimationFrame(pending.frame);
        else if (!pending.usesFrame && typeof r.clearTimeout === "function") r.clearTimeout(pending.frame);
        pending.frame = null;
      }
    });
    listen(r, "pageshow", function () { pending.suspended = false; requestResume(); });
    // Vault subscriptions have no unsubscribe API. Bind once per vault and keep
    // only the current operation token, never the restored patient payload.
    if (!mainSessionBoundVaults.has(context.vault)) {
      mainSessionBoundVaults.add(context.vault);
      if (typeof context.vault.onUnlock === "function") context.vault.onUnlock(function () {
        const active = pendingAuthMainSession;
        if (active && active.vault === context.vault) active.requestResume();
      });
      if (typeof context.vault.onLock === "function") context.vault.onLock(function () {
        if (pendingAuthMainSession && pendingAuthMainSession.vault === context.vault)
          cancelPendingMainSessionRestore();
      });
    }
    // Covers an unlock/readiness change that happened while listeners attached.
    if (!mainSessionPendingAuth()) requestResume();
  } catch (error) {
    cancel();
    l("vilda_data_import_export:main-session:auth-wait", error);
    return false;
  }
  return true;
}
// Explicit route restoration owns the incoming main snapshot, including an
// anonymous working visit. A synchronous read must not consume a newer local
// edit made by a reentrant producer; the read-only collector has no save effects.
function currentMainRestoreFormBasis(options){
  try{
    const current=Ee(options,CURRENT_USER_READONLY_CAPTURE);
    delete current.timestampISO;
    // Klirens stempluje każdy odczyt. Pomijamy czas utworzenia kopii tylko
    // w porównaniu formularza, zachowując wyniki i daty pobrania.
    if(current.clcr){current.clcr={...current.clcr};delete current.clcr.savedAtISO}
    return JSON.stringify(current);
  }catch(_){return null}
}
function explicitMainRestoreCurrent(source,options,basis){
  try{
    if(!source||basis===null||!nativeRestoreCarrySourceCurrent(source))return false;
    if(JSON.stringify(source.adapter.readMainSession())!==source.payloadJSON||!nativeRestoreCarrySourceCurrent(source))return false;
    return currentMainRestoreFormBasis(options)===basis&&nativeRestoreCarrySourceCurrent(source);
  }catch(_){return false}
}
// Without the shell the closing page stores its renal copy once more after the
// draft. Then only the time of storing may differ, never a value.
function sameRenalCopy(copy,stored,alone){
  const facts=form=>JSON.stringify(alone&&form?{...form,savedAtISO:null}:form);
  return facts(copy)===facts(stored);
}
// Restoring its own copy at page start keeps each stored value a second time in
// preservedInputs, possibly in another field order (P-POWROT-SZKIC). A value
// that is new, missing or different is still a different specimen. The summary
// is calculated from these values, perhaps not yet or without the chosen formula.
// The stored form may itself keep a former value there, such as that formula.
function sameRenalSpecimen(renal,stored){
  // A formula not available at this age gives no result and is not chosen again.
  const unavailable=!renal.selectedFormula&&!!stored.selectedFormula&&emptyClcrSummary(stored.summary,true);
  const facts=form=>{
    const {savedAtISO,preserveAcrossVersions,preservedInputs,inputs,summary,...rest}=form;
    if(unavailable)delete rest.selectedFormula;
    return JSON.stringify([Object.entries(inputs||{}).filter(([key])=>!unavailable||key!=="formulaPicker").sort(([a],[b])=>a<b?-1:1),rest]);
  };
  const known={...stored.preservedInputs,...stored.inputs},shown={...renal.preservedInputs,...renal.inputs};
  return facts(renal)===facts(stored)
    &&Object.entries(renal.preservedInputs||{}).every(([key,value])=>value===known[key]||value===stored.preservedInputs?.[key])
    &&Object.keys(known).every(key=>shown[key]===known[key]||unavailable&&key==="formulaPicker");
}
// A new renal pane has its own (initially empty) specimen form. The
// dedicated copy and the visible controls must both agree with the draft.
// Compare detached copies only. No patient, visit or field is written here.
function keptRenalSpecimenMatches(visible,saved,adapter,alone){
  const renal=visible.clcr;
  if(!renal||typeof adapter?.readClcrSession!=="function")return false;
  const fields=adapter.readClcrSession({fieldsOnly:true});
  if(saved.clcr!=null&&!emptyClcrWorkingForm(saved.clcr,true)){
    if(!fields||!sameRenalCopy(adapter.readClcrSession(),saved.clcr,alone))return false;
    return sameRenalSpecimen(renal,saved.clcr);
  }
  // Klirens may store its own empty form before this comparison, also before
  // the shared fields arrive, and restoring any own copy at page start keeps the
  // default control values beside the visible ones. Accept those forms only
  // without any specimen data and with each person or measurement field blank or
  // equal to the visible one.
  const stored=fields===null?null:adapter.readClcrSession();
  if(!emptyClcrWorkingForm(renal,true)||fields!==null&&!emptyClcrWorkingForm(stored,true))return false;
  for(const values of [renal.preservedInputs,stored?.inputs,stored?.preservedInputs,saved.clcr?.inputs,saved.clcr?.preservedInputs]){
    for(const key of values?["fullName","name","age","ageMonths","sex","height","weight"]:[]){
      const value=String(values[key]??"").trim();
      if(value&&value!==String(renal.inputs[key]??"").trim())return false;
    }
  }
  const name=visible.name||"",user=visible.user;
  for(const key of ["fullName","name","age","ageMonths","sex","height","weight"]){
    if(!Object.prototype.hasOwnProperty.call(renal.inputs,key))continue;
    const expected=key==="name"||key==="fullName"?name:user[key];
    // With whole years present the common age collector represents the
    // unfilled optional month control as zero in both forms.
    if(key==="ageMonths"&&renal.inputs[key]===""&&expected===0&&Number.isFinite(user.age)
      &&saved.user?.age===user.age&&saved.user?.ageMonths===0)continue;
    if(String(renal.inputs[key]??"").trim()!==String(expected??"").trim())return false;
  }
  return true;
}
function isRenalDraftForm(current,saved){
  return !!(f("clcrForm")&&!f("advMeasurements")&&!f("advBoneAge")&&!f("intakePal")
    &&compatibleMainSessionIdentity(current,saved,true)&&saved.visit.visitId);
}
// P-POWROT-SZKIC: a page opened without the shell follows the previous one in the
// same tab. Its session holds one draft, read by this restore. As before, only
// the comparison of the person, measurements and results decides there.
function ownPageDraft(source){
  const same=(_win,payloadJSON)=>payloadJSON===source.payloadJSON;
  return {alone:true,confirmsRenalDraft:same,confirmsDocproDraft:same,confirmsReturnDraft:same,confirmsStartDraft:same};
}
function keptRenalVisitMatches(current,saved,source){
  return !!(isRenalDraftForm(current,saved)&&(source.shell||ownPageDraft(source)).confirmsRenalDraft?.(r,source.payloadJSON)===true
    &&keptRenalFieldsMatch(current,saved,source.adapter,!source.shell));
}
// P-POWROT-SZKIC: compare what the doctor entered. Growth results follow from the
// identity and measurements, which are compared exactly. Klirens calculates some
// of them its own way (whole months of age, other charts under 3 years) and a
// weight corrected there leaves the draft with results for the former one.
function dropGrowthResults(form){
  for(const section of ["advanced","growthBasic"]){
    const data=form[section]?.data;
    if(data)form[section].data=data.measurements?.length?{measurements:data.measurements}:null;
  }
}
function keptRenalFieldsMatch(current,saved,adapter,alone){
  if(!keptRenalSpecimenMatches(current,saved,adapter,alone))return false;
  const live=keptVisitFormFacts(current),base=keptVisitFormFacts(saved);
  delete live.clcr;delete base.clcr;
  borrowUnreadAssessment(live,base);
  // P-POWROT-SZKIC: without a date of birth control this page may not know the
  // day of the measurement yet. Two different days still differ.
  if(!f("dobInput")&&live.user&&base.user?.dobISO&&live.user.measuredAtISO==null)delete base.user.measuredAtISO;
  // Use exactly the projection that a subsequent save will use. Check
  // its changes against the raw renal form, not just the projected data.
  const projected=projectCurrentOwnedFields(de(live),base);
  if(!sameFormFacts(projected,base))return false;
  // The renal page exposes a single full name. Never infer identity
  // from it. Its split representation may only come from the proven
  // source and must compose exactly to the name already displayed.
  if(!f("firstName")&&!f("lastName")&&live.name&&live.name===projected.name
    &&[projected.user.lastName,projected.user.firstName].filter(Boolean).join(" ")===live.name){
    for(const key of ["firstName","lastName"]){
      if(live.user[key]==null){delete live.user[key];delete projected.user[key]}
    }
    if(live.advanced?.data?.name===""&&projected.advanced?.data?.name===live.name){
      delete live.advanced.data.name;delete projected.advanced.data.name;
    }
  }
  // A row of the draft with this very age and height is the former copy of the
  // current measurement, before its weight was corrected. Earlier rows must match.
  if(!live.advanced?.data?.measurements?.length&&projected.advanced?.data?.measurements){
    const months=(live.user?.age??0)*12+(live.user?.ageMonths??0);
    projected.advanced.data.measurements=projected.advanced.data.measurements.filter(row=>!(row?.ageMonths===months
      &&row.height===live.user?.height&&row.boneAgeYears==null&&!row.ghSync&&!row.ghId&&!row.arrowComment));
  }
  dropGrowthResults(live);dropGrowthResults(projected);
  // Rows of the intake table have no control here. The draft keeps them.
  if(live.intake&&projected.intake&&!live.intake.history?.length){delete live.intake.history;delete projected.intake.history}
  // A control absent here may only be blank. Any value it does have must match.
  // Without the plan controls the two marks of a choice are collected as false.
  const marks=["palWybrany","dietaWybrana"];
  const absent=MAIN_SESSION_DOM_FIELDS.filter(([,ids])=>!ids.some(id=>f(id))).map(([path])=>path);
  for(const path of [...absent,"advanced.boneAgeContext","zscore.dataSource"]){
    const keys=path.split("."),last=keys.pop();
    const parent=(form)=>keys.reduce((node,key)=>node?.[key],form);
    const left=parent(live),right=parent(projected);
    if(left&&right&&(left[last]==null||keys[0]==="plan"&&marks.includes(last)&&left[last]===false)){delete left[last];delete right[last]}
  }
  return sameFormFacts(live,projected);
}
// Shared state can hydrate the form before the main session gets its turn.
// Carry the saved encounter only for that initial, still unedited form, with
// the original native owner and the exact session read by this restore.
function restoreKeptFormVisit(source,options,basis,visitContext,storage){
  try{
    if(!basis||!visitContext||initialMainSessionRestoreResult||initialMainSessionFormEdited
      ||pendingAcceptedPatientLoad||saveClearDepth||Bwczytany0()||!nativeRestoreCarrySourceCurrent(source))return;
    const saved=JSON.parse(source.payloadJSON),current=JSON.parse(basis);
    if(saved?.visit?.patientId!==null||saved.visit.origin!=="explicit"||current.visit)return;
    // A locked banner directly confirmed by Start cannot edit even a matching
    // anonymous draft. Its hidden defaults must never replace Start's data.
    const alone=!source.shell&&!sameKeptVisitForm(current,saved,null);
    const matches=sameKeptVisitForm(current,saved,alone?ownPageDraft(source):source.shell)||keptRenalVisitMatches(current,saved,source);
    if(!matches||source.activation?.route==="docpro"&&r.VildaProAccess?.hasAccess?.()===false&&source.shell?.confirmsStartDraft?.(r,source.payloadJSON)===true){
      rememberLockedDocPro(source,options,basis,visitContext,storage,current,saved);
      if(!matches||lockedDocProRead)return;
    }
    if(source.adapter.getStorage("session")!==storage||!explicitMainRestoreCurrent(source,options,basis)
      ||r.VildaVisitContext!==visitContext||initialMainSessionRestoreResult||initialMainSessionFormEdited
      ||pendingAcceptedPatientLoad||saveClearDepth||Bwczytany0()
      ||visitContext.capture(current,{patientId:null,readOnly:true})
      ||!nativeRestoreCarrySourceCurrent(source))return;
    const accepted=visitContext.load(saved);
    // Keep the exact buffer as the fence for the first write. The next
    // projection can then retain the controls absent on this page.
    if((source.shell||alone&&f("intakePal"))&&accepted&&accepted.visitId===saved.visit.visitId&&accepted.patientId===null
      &&nativeRestoreCarrySourceCurrent(source)){
      rememberNativeSaveCarry(saved,source.adapter,source.authority,source.scope);
      if(nativeSaveCarryWitness)nativeSaveCarryWitness.kind="accepted-kept-visit";
    }
    if(accepted?.visitId===saved.visit.visitId&&hasUnreadAssessment(current,saved))r.VildaPubertyAssessmentState.load(saved,{restore:true});
  }catch(error){l("vilda_data_import_export:kept-form-visit",error)}
}
// The order of keys depends on which page wrote them and carries no meaning.
function sameFormFacts(left,right){
  const ordered=(_key,value)=>value&&typeof value==="object"&&!Array.isArray(value)
    ?Object.fromEntries(Object.entries(value).sort(([a],[b])=>a<b?-1:1)):value;
  return JSON.stringify(left,ordered)===JSON.stringify(right,ordered);
}
function keptVisitFormFacts(payload){
  // Work on a detached comparison only. Startup can calculate before the DOM
  // has the same row indexes as at save time or before intake is paired.
  const form=de(payload),growth=form.advanced?.data,user=form.user||{};
  delete form.timestampISO;
  delete form.visit;
  // Chart settings never opened on a page: an empty set equals none.
  if(form.chartCreator&&!Object.keys(form.chartCreator).length)form.chartCreator=null;
  const rows=Array.isArray(growth?.measurements)?growth.measurements:[];
  if(growth)delete growth.calculationFingerprint;
  for(const row of rows)if(row&&typeof row==="object")delete row.domIndex;
  if(form.intake){
    delete form.intake.estKcalPerDay;
    const currentAge=user.age!=null?(user.age*12+(user.ageMonths||0)):user.ageMonths;
    const observations=[...rows,{ageMonths:currentAge,height:user.height,weight:user.weight}];
    // Intake's calculated model may duplicate current and growth observations.
    // Keep any independent intake input, including rows with additional fields.
    // The copy of a growth row can carry its identifier and day. The same values
    // under them are still that one observation (P-SPOZYCIE-F5-WIERSZ).
    const isMirror=row=>row&&Object.keys(row).length===4+("uid" in row)+("dateISO" in row)
      &&[row.ageMonths,row.ageYears,row.height,row.weight].every(Number.isFinite)
      &&row.ageYears===row.ageMonths/12&&observations.some(point=>point
        &&point.ageMonths===row.ageMonths&&point.height===row.height&&point.weight===row.weight
        &&["uid","dateISO"].every(key=>!(key in row)||row[key]===point[key]));
    const history=form.intake.history;
    if(history===null||Array.isArray(history))form.intake.history=(history||[]).filter(row=>!isMirror(row));
  }
  return form;
}
// P-POWROT-SZKIC: a new page has not read the puberty assessment of the draft yet.
// Compare the rest, and load the assessment once this visit is accepted. A page
// which already has its own state, also a cleared one, keeps the exact comparison.
function hasUnreadAssessment(current,saved){
  return !!saved.user?.pubertyAssessment&&!!current.user&&!current.user.pubertyAssessment
    &&r.VildaPubertyAssessmentState?.captureForUserReadOnly?.(current.user)?.owned===false;
}
function borrowUnreadAssessment(current,saved){
  if(!hasUnreadAssessment(current,saved))return;
  for(const key of ["pubertyAssessment","pubertyAssessmentVisit"])if(key in saved.user)current.user[key]=saved.user[key];
  dropGrowthResults(current);dropGrowthResults(saved);
}
function sameKeptVisitForm(visible,persisted,shell){
  const current=keptVisitFormFacts(visible),saved=keptVisitFormFacts(persisted);
  if(saved.user?.pubertyAssessment)borrowUnreadAssessment(current,saved);
  // Right after a reload the plan has not filled its diet list yet, so the form has no diet. A diet
  // the doctor did not choose follows from the same inputs and is calculated again (P-SPOZYCIE-F5-PAL).
  if(f("dietLevel")&&current.plan?.dietLevel===null&&current.plan.dietaWybrana===false
    &&saved.plan?.dietaWybrana===false&&typeof saved.plan.dietLevel==="string")
    current.plan.dietLevel=saved.plan.dietLevel;
  // Shared startup restores the same form into two different sets of
  // controls. Compare only the known empty/default pairs on the detached
  // copies. Patient identity, measurements, histories and points stay exact.
  if(shell){
    // DocPro and Start have no renal form. Confirm the previous writer and the
    // separate specimen against the exact same saved draft before comparing.
    const onStart=!!f("intakePal");
    const renal=current.clcr===null&&saved.clcr!=null&&!f("clcrForm");
    if(renal){
      if(typeof saved.clcr!=="object"||Array.isArray(saved.clcr)
        ||shell[onStart?"confirmsReturnDraft":"confirmsDocproDraft"]?.(r,JSON.stringify(persisted))!==true)return false;
      current.clcr=saved.clcr;
      dropGrowthResults(current);dropGrowthResults(saved);
      // A copy of the current measurement made before it was corrected in Klirens.
      const months=(current.user?.age??0)*12+(current.user?.ageMonths??0);
      const formerCopy=row=>row?.ageMonths===months&&row.height===current.user?.height&&Object.keys(row).sort().join()==="ageMonths,ageYears,height,weight";
      if(current.intake?.history?.length===0&&saved.intake?.history)saved.intake.history=saved.intake.history.filter(row=>!formerCopy(row));
      // A draft written in Klirens has no value of the controls it lacks. Here they
      // show their initial one, and the day of a measurement corrected there.
      const context=current.advanced?.boneAgeContext;
      for(const path of ["user.measuredAtISO","intake.pal","plan.palFactor","plan.dietLevel","plan.customGoalKg",
        "zscore.resultsMode","zscore.dataSource",...(context?.current||context?.last?[]:["advanced.boneAgeContext"])]){
        const [section,key]=path.split(".");
        if(saved[section]&&saved[section][key]==null&&current[section])saved[section][key]=current[section][key]=current[section][key]??null;
      }
      if(saved.bpDataToggle==null)saved.bpDataToggle=current.bpDataToggle;
      // Klirens has no such checkbox and stores it as unticked.
      if(saved.doctor?.isDoctor===false&&current.doctor)saved.doctor.isDoctor=current.doctor.isDoctor;
    }
    function defaultControl(section,key,id,value){
      const live=current[section],stored=saved[section];
      if(!live||!stored)return;
      const present=!!f(id);
      if(!present&&live[key]===null&&stored[key]===value)live[key]=value;
      else if(present&&live[key]===value&&stored[key]===null)stored[key]=value;
    }
    const empty=(section,...fields)=>fields.every(key=>current[section]?.[key]===null&&saved[section]?.[key]===null);
    defaultControl("doctor","isDoctor","isDoctor",true);
    if(empty("bisphos","drug")&&!current.bisphosTherapyPoints?.length&&!saved.bisphosTherapyPoints?.length){
      defaultControl("bisphos","indication","bisphosIndication","oi");
      defaultControl("bisphos","doseNumber","bisphosDoseNumber","first");
    }
    if(empty("bp","heartRate","temperature","systolic","diastolic"))
      defaultControl("bp","population","hrPopulation","healthy");
    if(empty("respiratory","rate","temperature")){
      defaultControl("respiratory","state","respState","awake");
      defaultControl("respiratory","population","respPopulation","healthy");
    }
    if(empty("adultVitals","heartRate","systolic","diastolic")){
      defaultControl("adultVitals","guideline","adultBpGuidelineToggle","ESC");
      defaultControl("adultVitals","athlete","adultHrAthlete",false);
      defaultControl("adultVitals","betaBlocker","adultHrBetaBlocker",false);
    }
    if(f("resultsModeToggle")&&current.zscore?.resultsMode===false&&saved.zscore?.resultsMode===true)
      current.zscore.resultsMode=true;
    if(current.plan?.dietaWybrana===false&&saved.plan?.dietaWybrana===false&&empty("plan","customGoalKg"))
      defaultControl("plan","dietLevel","dietLevel","moderate");
    // DocPro has neither PAL control. Verify the automatic plan with
    // the model Start uses for the current inputs.
    if(!f("palFactor")&&!f("intakePal")&&current.plan?.palFactor===null&&current.intake?.pal===null
      &&saved.plan?.palWybrany===false&&Number.isFinite(saved.plan.palFactor)
      &&(current.user?.age!=null||current.user?.ageMonths!=null)){
      const user=current.user,months=user.ageMonths??0,age=(user.age??0)+months/12;
      const pal=r.energyDefaultPlanPal?.(age,months,{sex:user.sex,weightKg:user.weight,heightCm:user.height});
      if(pal===saved.plan.palFactor){
        const intake=r.energyNormalizePal?.(age,months,pal,"clinical")?.pal;
        if(!Number.isFinite(intake))return false;
        current.plan.palFactor=pal;
        current.intake.pal=intake.toFixed(1);
        // A separate intake selector may differ from the automatic plan.
        // Require the very same confirmed Start write, including its UUID.
        if(current.intake.pal!==saved.intake.pal&&typeof saved.intake.pal==="string"){
          const chosen=r.energyNormalizePal?.(age,months,Number(saved.intake.pal),"clinical")?.pal;
          if(Number.isFinite(chosen)&&chosen.toFixed(1)===saved.intake.pal
            &&(renal||shell.confirmsStartDraft?.(r,JSON.stringify(persisted))===true))current.intake.pal=saved.intake.pal;
        }
        // Start may select "light" as the recommendation or the only
        // available option. Confirm it with the plan UI's read-only model.
        if(!f("dietLevel")&&current.plan.dietLevel===null&&saved.plan.dietLevel==="light"
          &&current.plan.palWybrany===false&&current.plan.dietaWybrana===false
          &&saved.plan.dietaWybrana===false&&empty("plan","customGoalKg")
          &&Number.isFinite(age)&&Number.isFinite(months)&&["M","F"].includes(user.sex)
          &&Number.isFinite(user.weight)&&user.weight>0&&Number.isFinite(user.height)&&user.height>0){
          const model=r.energyBuildPlanReductionState?.({
            ageYears:age,ageMonthsOpt:months,sex:user.sex,weightKg:user.weight,heightCm:user.height,
            palInput:pal,history:de(persisted.intake.history),intakeKcalPerDay:persisted.intake.estKcalPerDay,
            renderRisk:false,customGoalKg:null,growthEnded:false
          });
          if(Array.isArray(model?.diets)){
            const choice=model.diets.length===1?model.diets[0]:model.diets.find(item=>item?.zalecana===true);
            if(choice?.key===saved.plan.dietLevel)current.plan.dietLevel=choice.key;
          }
        }
      }
    }
    // Re-read the independent session after the plan model has settled.
    if(renal&&!sameRenalCopy(Z().readClcrSession(),saved.clcr,shell.alone))return false;
  }
  return sameFormFacts(current,saved);
}
// The opted-in birth editor has no DOM mirror in sharedUserData. Recover only
// its never-initialized carry when anonymous startup keeps matching shared
// fields. Native account/key/panel/shell tickets, the exact unchanged session,
// all available patient facts and the editor's untouched startup are required.
// This does not apply the saved form or create/commit an encounter.
function restoreHomeStartupBirth(payload,source,options){
  try{
    const editor=r.__VILDA_HOME_WORKSPACE_PREVIEW__===true&&r.VildaHomePerinatal;
    if(!editor||typeof editor.allowsStartupBirthRestore!=="function"||!source
      ||!Object.prototype.hasOwnProperty.call(payload,"birth")||mainSessionPatientId()
      ||typeof r.vildaBirthData!=="undefined"||!nativeRestoreCarrySourceCurrent(source))return false;
    const basis=currentMainRestoreFormBasis(options);
    if(basis===null)return false;
    const current=JSON.parse(basis),savedUser=payload.user||{},user=current.user||{};
    if(!compatibleMainSessionIdentity(current,payload,true))return false;
    const clean=value=>String(value==null?"":value).trim();
    const sameNumber=(a,b)=>clean(a)===""||clean(b)===""?clean(a)===clean(b):N(a)===N(b);
    if(clean(user.sex)!==clean(savedUser.sex)||clean(user.dobISO)!==clean(savedUser.dobISO))return false;
    const measures=savedUser.dobISO?["height","weight"]:["age","ageMonths","height","weight"];
    if(measures.some(key=>!sameNumber(user[key],savedUser[key])))return false;
    if(!explicitMainRestoreCurrent(source,options,basis)||!editor.allowsStartupBirthRestore()
      ||!nativeRestoreCarrySourceCurrent(source))return false;
    const birth=payload.birth;
    if(birth!==null&&(!birth||typeof birth!=="object"||Array.isArray(birth)))return false;
    r.vildaBirthData=de(birth);
    return true;
  }catch(error){l("vilda_data_import_export:home-startup-birth",error);return false}
}
function Fe(e){
  const t=pe(e),explicit=arguments[1]===true;
  if(Ke)return!1;
  discardLockedDocProRead();
  initialMainSessionRestoreAttempted=true;
  // A newer explicit restore owns even an empty/error outcome. The older
  // finalizer cannot remain queued while this attempt reads its current input.
  cancelMainSessionRestoreFinalizer();
  if(explicit)cancelPendingMainSessionRestore();
  if(!ge(t)){settleInitialMainSessionRestore(false,"storage-unavailable");return!1}
  if(deferMainSessionUntilAuth(t,explicit))return!1;
  cancelPendingMainSessionRestore();Ke=!0;
  let a,o=!1,owner=null,outcome={ready:false,reason:"restore-failed"};
  try{
    const n=Z();let i=null;
    if(!n||typeof n.readMainSession!=="function"){outcome={ready:false,reason:"missing-reader"};return!1}
    const clinicalScope=r.__VILDA_HOME_GABINET_PREVIEW__===true?captureSaveReceiptScope(r.VildaVault,vildaApplyLoadedDataSequence):null;
    let carrySource=captureNativeRestoreCarrySource(n);
    const visitContext=!explicit&&!initialMainSessionRestoreResult&&!initialMainSessionFormEdited
      &&carrySource?.scope.patientId===null&&!Bwczytany0()?r.VildaVisitContext:null;
    // P-POWROT-SZKIC: Klirens restores its own form in a separate startup task,
    // possibly before the plan is known. Compare the form with its values back.
    if(visitContext&&f("clcrForm")&&n.readClcrSession?.())r.VildaClcrSessionRuntime?.restoreAutosavedSession?.();
    let visitStorage=null;
    if(visitContext)try{visitStorage=n.getStorage("session")}catch(_){/* No visit carry on an unavailable storage handle. */}
    const localBasis=explicit||visitStorage?currentMainRestoreFormBasis(t):null;
    i=activeGrowthPayload(n.readMainSession());
    if(carrySource&&nativeRestoreCarrySourceCurrent(carrySource))carrySource.payloadJSON=JSON.stringify(i);else carrySource=null;
    if(!i){outcome={ready:true,reason:"empty"};return!1}
    // A previous document may have published the selected chart before its
    // main draft could be stored. Reject the old record before ANY restore,
    // including the paths that keep visible fields but adopt hidden sections.
    const selected=mainSessionPatientId();
    if(conflictsWithPatient(i,selected)){
      mainSessionOwnerConflict=true;
      outcome={ready:false,reason:"main-session-owner-conflict"};
      warnMainSession(mainSessionConflictMessage);
      return false;
    }
    // A warm pane also goes through this reader on the way back from a
    // tool. Never re-label an older copy as the open editor's next autosave.
    const encounter=r.VildaHomeEncounter||homeVisitWriter()?.encounter;
    if(encounter?.acceptsSessionDraft?.(i)===false){
      mainSessionOwnerConflict=true;
      outcome={ready:false,reason:"main-session-owner-conflict"};
      warnMainSession("Kopia robocza pochodzi z innej wersji wizyty. Porównaj dane z historią i otwórz aktualny zapis.");
      return false;
    }
    mainSessionOwnerConflict=false;
    if(!Re(i)){outcome=i&&i.version!==1?{ready:false,reason:"unsupported-session"}:{ready:true,reason:"empty"};return re(t),!1}
    if(!i||i.version!==1){outcome={ready:false,reason:"unsupported-session"};return!1}
    const protectOwnedForm=(typeof t.anyDataEntered==="function"?!!t.anyDataEntered(t):xe(t))&&!Bwczytany0();
    const explicitCurrentRestore=explicit&&protectOwnedForm&&explicitMainRestoreCurrent(carrySource,t,localBasis);
    if(protectOwnedForm&&!explicitCurrentRestore){
      /* P-POKWITANIE-KONTRAKT: shared fields may restore before the full guest session.
       * Only the never-initialized hidden carrier may recover; other fields stay put. */
      /* P-SZKIC-F5-POKWITANIE: the saved visit holds the examination and the growth results that
       * follow from it. Bring the examination back first, then compare the recalculated form.
       * A form that no longer equals its first reading keeps the old basis, so it adopts nothing. */
      const assessment=r.VildaPubertyAssessmentState;
      let visitBasis=localBasis;
      if(visitBasis!==null&&i.user?.pubertyAssessment!==undefined&&explicitMainRestoreCurrent(carrySource,t,visitBasis)
        &&assessment?.restoreSessionIfUninitialized(i)===true)visitBasis=currentMainRestoreFormBasis(t);
      restoreKeptFormVisit(carrySource,t,visitBasis,visitContext,visitStorage);
      if(assessment?.restoreSessionIfUninitialized(i)===true&&lockedDocProRead)
        noteEmptyAssessmentRestore(lockedDocProRead);
      restoreHomeStartupBirth(i,carrySource,t);
      outcome={ready:true,reason:"kept-form"};return!1;
    }
    const d=A(t,"applyLoadedData","applyLoadedData");
    if(typeof d!=="function"){l("vilda_data_import_export:restoreMainSessionIfAny",new Error("Missing applyLoadedData callback"));outcome={ready:false,reason:"missing-apply"};return!1}
    if(explicitCurrentRestore&&!explicitMainRestoreCurrent(carrySource,t,localBasis)){
      outcome={ready:true,reason:"kept-form"};return!1;
    }
    if(carrySource&&!nativeRestoreCarrySourceCurrent(carrySource))carrySource=null;
    const edits=!explicit&&nativeRestoreCarrySourceCurrent(initialMeasurementEdits?.source)?initialMeasurementEdits:null;
    initialMeasurementEdits=null;
    owner=beginMainSessionRestoreOwner();
    if(edits)edits.source.owner=owner;
    if(clinicalScope?.patientId&&i.visit?.patientId===clinicalScope.patientId)
      owner.incomingVisit={before:clinicalScope,visitId:i.visit.visitId};
    if(carrySource)carrySource.owner=owner;
    owner.ownsRestoreFlags=true;
    a=owner.previousRestoring;
    try{r.__vildaPersistRestoring=!0}catch(p){l("vilda_data_import_export:restoreMainSessionIfAny:setFlag",p)}
    ve=!0;
    const applied=d(i,{isSessionRestore:!0});
    if(applied===true)reapplyInitialMeasurementEdits(edits,owner);
    // A synchronous clear/new load inside apply or a field listener supersedes this owner.
    if(mainSessionRestoreOwner!==owner){o=!0;return!1}
    if(applied===true&&clinicalScope)rememberRestoredVisitReference(owner,clinicalScope,n);
    if(applied===true&&carrySource&&typeof owner.nativeAppliedPayloadJSON==="string"&&nativeRestoreCarrySourceCurrent(carrySource,owner)){
      if(owner.nativeAppliedPayloadJSON===carrySource.payloadJSON)owner.nativeCarrySource=carrySource;
      else{
        carrySource.appliedPayloadJSON=owner.nativeAppliedPayloadJSON;
        owner.nativeNormalizedCarrySource=carrySource;
      }
    }
    outcome=applied===false?{ready:false,reason:"apply-refused"}:{ready:true,reason:explicit?"superseded-restored":"restored"};
    o=!0;Mt(a,t,outcome,owner);return!0;
  }catch(n){l("vilda_data_import_export:restoreMainSessionIfAny",n);outcome={ready:false,reason:"restore-failed"};return!1}
  finally{
    if(!o&&(owner?releaseMainSessionRestoreOwner(owner,true):!mainSessionRestoreOwner&&!pendingAuthMainSession))
      settleInitialMainSessionRestore(outcome.ready,explicit&&outcome.ready?"superseded-"+outcome.reason:outcome.reason);
  }
}function $e(e,t){const a=f(e);return!a||a.__vildaMainSessionClearBound?!1:(a.__vildaMainSessionClearBound="1",a.addEventListener("click",ev=>{/* P-KLIRENS-WYCZYSC (2026-11-12): przycisk Klirensu bez znacznika clcrClearPatient czyści tylko dane Klirensu - pacjenta, sesję i tożsamość czyści wyłącznie pełne „Wyczyść” (menu boczne, echo powłoki). Rejestr: docs/ZRODLA_ARTEFAKTOW.md. */if(e==="clearBtn"&&!(ev&&ev.clcrClearPatient===!0))return;re(t)},!0),!0)}/* P-POWLOKA-PANELE (zgloszenie wlasciciela 2026-09-28): przelaczanie paneli w powloce app.html (Start -> DocPro) nie wywoluje pagehide, a sesja glowna (jedyny kanal niosacy caly rekord: dane podstawowe, date urodzenia przez lastLoadedData, historie) byla zapisywana tylko z zdarzen input/change z debounce 300 ms, pomijanych w oknie zawieszenia po wczytaniu/odtworzeniu. W praktyce pierwszy zapis robilo lustro formularza dopiero ~3,9 s po "Odtworz zapis"; panel DocPro utworzony wczesniej startowal bez sesji i zostawal pusty albo dostawal tylko szesc pol lustra (bez daty urodzenia). Druga przyczyna (zmierzona sonda): wczytanie z Karty pacjenta zaczyna sie od czyszczenia, ktore uzbraja okno blokady zapisu __vildaPersistClearUntil (2,5 s); adapter VildaPersistence odmawia w nim KAZDEGO zapisu (writeMainSession, writeShared), takze wymuszonego, a po jego koncu nic zapisu nie ponawia. Naprawa: (0) Gp_b - wczytanie/odtworzenie pacjenta konczy okno blokady po czyszczeniu (nowe dane w formularzu uniewazniaja jego cel: ochrone przed wskrzeszeniem wyczyszczonych danych przez autozapis); (1) Gp_a - wymuszony zapis sesji glownej na koncu applyLoadedData i restoreLoadedState, przed pingiem vilda:sharedLoadSeq, pomijany przy odtwarzaniu sesji (dane pochodza z niej samej), z ponowieniem po koncu okna blokady, gdyby ktos je jeszcze uzbroil; (2) zdarzenie input/change w oknie zawieszenia jest pomijane jak dotad (Pe odmawia, timer porzuca zapis): pierwsza wersja tej naprawy ponawiala taki zapis po zdjeciu okna, a po F5 odtworzenie wspolnego stanu (vildaPersistRestoreAll) odpala input/change na czesciowym formularzu (bez nazwiska), sesja glowna odtwarza sie zas dopiero po vildaAppOnReady - ponowiony zapis nadpisywal wiec pelna sesje polowicznym formularzem i po odtworzeniu nazwisko bylo puste (czerwony E2E odlamek 3/3 w CI); (2b) Gp_k - zaden zapis, takze wymuszony, nie nadpisuje istniejacej sesji, zanim ta strona nie sprobowala jej odtworzyc (latka Ke), bo do tej chwili formularz moze byc czesciowy; (2c) Gp_o - po zakonczeniu odtwarzania sesji (Mt, po klatce i ticku, czyli po przeliczeniu glownego formularza zaplanowanym przez requestAnimationFrame) karta Podsumowanie wynikow jest odswiezana: applyLoadedData renderuje ja synchronicznie PRZED tym przeliczeniem, a dla dziecka nic jej potem nie odswieza - w panelu DocPro odtworzonym przez powloke komplet pol byl na ekranie, ale podsumowanie bez BMI (czerwony E2E odlamek 2/3 w CI); (3) pagehide zapisuje z force, jak flush persist; zapis z force NIGDY nie nadpisuje sesji w trakcie odtwarzania (Gp_r) i nie kasuje jej, gdy formularz jest w tej chwili pusty (pusty zrzut przy pagehide - np. po zablokowaniu sejfu w tle - zostawia poprzednia sesje, zamiast ja zniszczyc; kasowanie sesji przy pustym formularzu zostaje tylko na sciezce zwyklego autozapisu); (4) vildaSession.saveNow przyjmuje {force:true} dla powloki (vilda_shell.js: flush panelu zrodlowego przed przelaczeniem, ponowne odtworzenie w docelowym). Rejestr: docs/clinical/ALGORITHMS.md, P-POWLOKA-PANELE. */function Gp_o(){try{typeof r.updateProfessionalSummaryCard=="function"&&r.updateProfessionalSummaryCard()}catch(e){l("vilda_data_import_export:main-session:summary-refresh",e)}}function Gp_k(e){if(Ke)return!1;try{const t=e&&e.persistence||Z();return!!(t&&typeof t.readMainSession=="function"&&t.readMainSession())}catch{return!1}}function Gp_r(e){const t=e||{};try{if(ve||t.restoreInProgress||r.__vildaPersistRestoring)return!0}catch{}return!1}function Gp_b(){try{const e=Number(r.__vildaPersistClearUntil||0);if(e>Date.now())return r.__vildaPersistClearUntil=0,!0}catch(e){l("vilda_data_import_export:persist:end-clear-window",e)}return!1}function Gp_a(e,acceptedOperation){const t=pe(e),load=acceptedOperation||activeAcceptedPatientLoad;
if(load&&!load.nativeApplied){load.writeOptions=t;return!1}
const authority=captureMainSessionWriteAuthority();if(!authority||t&&t.isSessionRestore)return!1;let a=!1;try{a=!!oe(Object.assign({},t,{force:!0}),authority,ACCEPTED_LOAD_MAIN_WRITE,load)}catch(o){l("vilda_data_import_export:main-session:save-after-load",o)}if(!a)try{const o=Number(r.__vildaPersistClearUntil||0)-Date.now();o>0&&setTimeout(()=>{if(!mainSessionWriteAuthorityCurrent(authority))return;try{oe(Object.assign({},t,{force:!0}),authority,ACCEPTED_LOAD_MAIN_WRITE,load)}catch(n){l("vilda_data_import_export:main-session:save-after-load:retry",n)}try{typeof r.vildaPersistFlushNow=="function"&&r.vildaPersistFlushNow({force:!0})}catch(n){l("vilda_data_import_export:persist:flush-after-clear-window",n)}},o+50)}catch(o){l("vilda_data_import_export:main-session:save-after-load:schedule",o)}return a}function Kt(e){
  const t=Yt(e);if(bt)return!1;bt=!0;
  const a=r.document;
  if(!a||typeof a.addEventListener!=="function"){settleInitialMainSessionRestore(false,"missing-document");return!1}
  try{
    ["input","change"].forEach(i=>{a.addEventListener(i,s=>{
      if(lockedDocProRead&&s.isTrusted)lockedDocProRead.edited=true;
      if(!initialMainSessionRestoreResult&&s.isTrusted&&s.target?.matches?.("input, select, textarea")){
        initialMainSessionFormEdited=true;
        rememberInitialMeasurementEdit(s.target);
      }
      Pe(s,t);
    },!0)});
    try{r&&typeof r.addEventListener==="function"&&r.addEventListener("pagehide",()=>oe(Object.assign({},t,{force:!0})),{capture:!0})}catch(i){l("vilda_data_import_export:initMainSessionPersistence:pagehide",i)}
    try{a&&typeof a.addEventListener==="function"&&a.addEventListener("visibilitychange",()=>{try{(a.visibilityState==="hidden"||a.hidden===!0)&&oe(t)}catch(i){l("vilda_data_import_export:initMainSessionPersistence:visibilitychange",i)}},{capture:!0})}catch(i){l("vilda_data_import_export:initMainSessionPersistence:visibilitychange-attach",i)}
    const o=()=>{
      try{
        $e("clearAllDataBtn",t);$e("clearBtn",t);
        const i=()=>{try{Fe(t)}catch(s){settleInitialMainSessionRestore(false,"restore-failed");l("vilda_data_import_export:initMainSessionPersistence:restore",s)}};
        if(typeof r.requestAnimationFrame==="function")r.requestAnimationFrame(()=>{
          try{r.requestAnimationFrame(i)}catch(error){settleInitialMainSessionRestore(false,"schedule-failed");throw error}
        });
        else setTimeout(i,0);
      }catch(error){settleInitialMainSessionRestore(false,"schedule-failed");throw error}
    };
    const n=A(t,"vildaAppOnReady","vildaAppOnReady");
    if(typeof n==="function")n("app:main-session-restore-init",o);
    else if(a.readyState==="loading")a.addEventListener("DOMContentLoaded",o,{once:!0});
    else setTimeout(o,0);
    try{r.vildaSession={saveNow:i=>oe(Object.assign({},t,i&&typeof i==="object"?i:{})),schedule:i=>Pe(i,t),clear:()=>re(t),restore:()=>(Ke=!1,Fe(t,true))}}catch(i){l("vilda_data_import_export:initMainSessionPersistence:vildaSession",i)}
    return!0;
  }catch(error){settleInitialMainSessionRestore(false,"schedule-failed");throw error}
}function K(e,t){if(e){try{if(r&&typeof r.vildaAppClearHtml=="function"){r.vildaAppClearHtml(e);return}if(r&&r.VildaHtml&&typeof r.VildaHtml.clear=="function"){r.VildaHtml.clear(e);return}}catch(a){l(t||"vilda_data_import_export:clearElement",a)}try{e.textContent=""}catch(a){l(t||"vilda_data_import_export:clearElement:fallback",a)}}}function j(e,t,a,o,n){const i=A(e,t,o||t);if(typeof i=="function")try{return i.apply(r,Array.isArray(a)?a:[])}catch(s){l("vilda_data_import_export:"+t,s,n||{});return}}function fe(e){return f(e)}function Ze(e,t){const a=t&&typeof t=="object"?t:{};if(typeof e!="function")return;let o=!1,n=!1,i=0,s=!1;const d=Number.isFinite(Number(a.pauseMs))?Number(a.pauseMs):900;try{o=!!r.__vildaSuspendAdvIntakeSync,n=!!r.__vildaSuspendGrowthHistoryCrossSync,i=Number(r.__vildaPersistPauseUntil||0),s=!!r.__vildaSuspendIntakeUserReset,r.__vildaSuspendAdvIntakeSync=!0,r.__vildaSuspendGrowthHistoryCrossSync=!0,r.__vildaSuspendIntakeUserReset=!0,r.__vildaPersistPauseUntil=Math.max(i,Date.now()+d)}catch(p){l("vilda_data_import_export:withHistoryRestoreGuards:set",p)}try{return e()}finally{try{r.__vildaSuspendAdvIntakeSync=o,r.__vildaSuspendGrowthHistoryCrossSync=n,r.__vildaSuspendIntakeUserReset=s}catch(p){l("vilda_data_import_export:withHistoryRestoreGuards:restore",p)}}}/* P-GH-TOZSAMOSC rata 1 (decyzja wlasciciela 2026-09-28, opcja (a) w dwoch ratach). Wiersze punktow terapii GH (data-gh-sync / data-gh-id) naleza do monitora terapii, nie do modelu pomiarow recznych: be() i ht() celowo je odsiewaja. Dotad kazda przebudowa tabeli z modelu (Ne, Ct) czyscila kontener i punkt przepadal; po F5 drugi przebieg odtworzenia stanu kasowal wynik importu z pierwszego, a parowanie zaawansowane<->spozycie doklejalo z tabeli spozycia blizniaka 13 l. 1 mies. / 139,9 cm bez znacznika, ktorego import (ghReczny) uznawal za wiersz reczny. Regula: przebudowa z modelu nigdy nie kasuje wierszy GH - odlaczamy je przed czyszczeniem i doklejamy po zbudowaniu wierszy recznych. Rata 2: zdjecie flag zawieszenia po "Wyczysc" i tozsamosc GH w wierszu spozycia. */function Bgh0(e){const t=[];try{if(!e||typeof e.querySelectorAll!="function")return t;e.querySelectorAll('.measure-row[data-gh-sync="true"], .measure-row[data-gh-id]').forEach(a=>{a&&t.indexOf(a)===-1&&t.push(a)})}catch(a){l("vilda_data_import_export:rehydrate:gh-rows-detach",a)}return t}function Bgh1(e,t){if(!e||!Array.isArray(t)||!t.length)return 0;let a=0;return t.forEach(o=>{try{o&&!o.isConnected&&typeof e.appendChild=="function"&&(e.appendChild(o),a+=1)}catch(n){l("vilda_data_import_export:rehydrate:gh-rows-reattach",n)}}),a}function Ne(e){const t=e&&typeof e=="object"?e:{},a=!!t.skipRecalc,o=!!t.skipPairing,n=fe("advMeasurements");if(!n)return{rendered:!1,reason:"missing-advMeasurements"};const Bgh_n=Bgh0(n);K(n,"vilda_data_import_export:rehydrateAdvancedFromState:clear");const i=t.advancedGrowthData&&typeof t.advancedGrowthData=="object"?t.advancedGrowthData:r.advancedGrowthData,s=i&&Array.isArray(i.measurements)?be(i.measurements):[],d=A(t,"addAdvMeasurementRow","addAdvMeasurementRow"),p=A(t,"calculateGrowthAdvanced","calculateGrowthAdvanced");if(!s.length){if(d)try{d({skipInitialRecalc:!0})}catch(h){l("vilda_data_import_export:rehydrateAdvancedFromState:add-empty-row",h)}Bgh1(n,Bgh_n);if(!a&&p)try{p()}catch(h){l("vilda_data_import_export:rehydrateAdvancedFromState:calculate-empty",h)}return o||j(t,"ensureAdvancedIntakePairing",[],"vildaEnsureAdvancedIntakePairing"),{rendered:!0,rows:0}}if(s.forEach(h=>{if(!d)return;try{d({skipInitialRecalc:!0})}catch(C){l("vilda_data_import_export:rehydrateAdvancedFromState:add-row",C);return}const S=typeof n.querySelectorAll=="function"?n.querySelectorAll(".measure-row"):[],g=S[S.length-1];if(!g)return;mountManualMeasurementMetadata(g,h);try{h&&(h.ghSync||h.ghId)&&(g.setAttribute("data-gh-sync","true"),h.ghId!=null&&String(h.ghId)!==""&&g.setAttribute("data-gh-id",String(h.ghId)))}catch(C){l("vilda_data_import_export:rehydrateAdvancedFromState:gh-meta",C)}const M=(C,_)=>{const D=typeof g.querySelector=="function"?g.querySelector(C):null;D&&(D.value=_==null||Number.isNaN(_)?"":String(_))},B=typeof h.ageYears=="number"?h.ageYears:typeof h.ageMonths=="number"?h.ageMonths/12:null;if(typeof B=="number"){const C=Math.floor(B);let _=Math.round((B-C)*12);_===12&&(_=0),M(".adv-age-years",C),M(".adv-age-months",_)}else M(".adv-age-years",""),M(".adv-age-months","");M(".adv-height",typeof h.height=="number"?h.height:""),M(".adv-weight",typeof h.weight=="number"?h.weight:""),M(".adv-bone-age",typeof h.boneAgeYears=="number"?h.boneAgeYears:"");const F=typeof g.querySelector=="function"?g.querySelector(".adv-arrow-enable"):null,I=typeof g.querySelector=="function"?g.querySelector(".adv-arrow-comment"):null;F&&(F.checked=!!h.arrowEnabled),I&&(I.value=typeof h.arrowComment=="string"?h.arrowComment:"",I.style.display=F&&F.checked?"":"none")}),Bgh1(n,Bgh_n),j(t,"updateRemoveButtons",[],"updateRemoveButtons"),j(t,"updateAdvAgeMax",[],"updateAdvAgeMax"),j(t,"updateArrowInputsVisibility",[],"updateArrowInputsVisibility"),!a&&p)try{p()}catch(h){l("vilda_data_import_export:rehydrateAdvancedFromState:calculate",h)}return o||j(t,"ensureAdvancedIntakePairing",[],"vildaEnsureAdvancedIntakePairing"),{rendered:!0,rows:s.length}}function Ct(e,t){const a=t&&typeof t=="object"?t:{},o=!!a.skipRecalc,n=!!a.skipPairing,i=fe("advMeasurements");if(!i)return{rendered:!1,reason:"missing-advMeasurements"};const Bgh_i=Bgh0(i);K(i,"vilda_data_import_export:rehydrateAdvancedRowsUIFromState:clear");const s=ht(e),d=A(a,"addAdvMeasurementRow","addAdvMeasurementRow"),p=A(a,"calculateGrowthAdvanced","calculateGrowthAdvanced");if(!s.length){if(d)try{d({skipInitialRecalc:!0})}catch(h){l("vilda_data_import_export:rehydrateAdvancedRowsUIFromState:add-empty-row",h)}Bgh1(i,Bgh_i);if(!o&&p)try{p()}catch(h){l("vilda_data_import_export:rehydrateAdvancedRowsUIFromState:calculate-empty",h)}return n||j(a,"ensureAdvancedIntakePairing",[],"vildaEnsureAdvancedIntakePairing"),{rendered:!0,rows:0}}if(s.forEach(h=>{if(!d)return;try{d({skipInitialRecalc:!0})}catch(C){l("vilda_data_import_export:rehydrateAdvancedRowsUIFromState:add-row",C);return}const S=typeof i.querySelectorAll=="function"?i.querySelectorAll(".measure-row"):[],g=S[S.length-1];if(!g||!h)return;mountManualMeasurementMetadata(g,h);const M=(C,_)=>{const D=typeof g.querySelector=="function"?g.querySelector(C):null;D&&(D.value=_==null?"":String(_))},B=(C,_)=>{const D=typeof g.querySelector=="function"?g.querySelector(C):null;D&&(D.checked=!!_)};M(".adv-age-years",h.ageY),M(".adv-age-months",h.ageM),M(".adv-height",h.ht),M(".adv-weight",h.wt),M(".adv-bone-age",h.boneAge),B(".adv-arrow-enable",!!h.arrowEnabled),M(".adv-arrow-comment",h.arrowComment);const F=typeof g.querySelector=="function"?g.querySelector(".adv-arrow-enable"):null,I=typeof g.querySelector=="function"?g.querySelector(".adv-arrow-comment"):null;I&&(I.style.display=F&&F.checked?"":"none");try{h.ghSync?g.setAttribute("data-gh-sync","true"):g.removeAttribute("data-gh-sync"),h.ghId!=null&&String(h.ghId).trim()!==""?g.setAttribute("data-gh-id",String(h.ghId)):g.removeAttribute("data-gh-id")}catch(C){l("vilda_data_import_export:rehydrateAdvancedRowsUIFromState:gh-meta",C)}}),Bgh1(i,Bgh_i),j(a,"updateRemoveButtons",[],"updateRemoveButtons"),j(a,"updateAdvAgeMax",[],"updateAdvAgeMax"),j(a,"updateArrowInputsVisibility",[],"updateArrowInputsVisibility"),!o&&p)try{p()}catch(h){l("vilda_data_import_export:rehydrateAdvancedRowsUIFromState:calculate",h)}return n||j(a,"ensureAdvancedIntakePairing",[],"vildaEnsureAdvancedIntakePairing"),{rendered:!0,rows:s.length}}// intake.history is a calculated projection that includes the current observation.
// During F5 the age fields can temporarily use today's date before the visit date
// is restored. Identify the generated copy from the same stored payload.
function sessionIntakeRestoreOptions(payload){
  const intake=payload.intake;
  if(!intake||!Object.prototype.hasOwnProperty.call(intake,"history")||
      (intake.history!==null&&!Array.isArray(intake.history)))return;
  const user=payload.user||{},years=J(user.age),months=J(user.ageMonths);
  const savedCurrent=years===null&&months===null?null:Ae({
    ageMonths:(years||0)*12+(months||0),height:user.height,weight:user.weight
  });
  return {history:intake.history,savedCurrent};
}
function restoredSessionIntakeHistory(history,current){
  const archive=[];
  let consumed=false;
  for(const source of history||[]){
    const point=ce([source])[0];
    if(!point)continue;
    // The generated copy has no independent record identity. Consume it once;
    // a second identical occurrence in legacy data may be a real observation.
    if(current&&!consumed&&point.ageMonths===current.ageMonths&&point.height===current.height&&point.weight===current.weight&&
        !source.uid&&!source.ghId&&!source.dateISO&&!source.visitId&&!source.snapshotId){
      consumed=true;
    }else archive.push(point);
  }
  return archive.sort((a,b)=>a.ageMonths-b.ageMonths);
}
function Wt(e){const t=A(e,"hasCompleteIntakeCurrentBasics","hasCompleteIntakeCurrentBasics");let a=!1;if(t)try{a=!!t()}catch(n){l("vilda_data_import_export:rehydrateIntakeFromState:hasCompleteBasics",n)}if(!a)return null;const o=A(e,"getCurrentBasics","_getUserBasics")||A(e,"getUserBasics","getUserBasics");if(!o)return null;try{return Ae(o())}catch(n){return l("vilda_data_import_export:rehydrateIntakeFromState:getCurrentBasics",n),null}}function $t(e){const t=A(e,"getUserBasics","getUserBasics");if(t)try{return t()}catch(s){l("vilda_data_import_export:rehydrateIntakeFromState:getUserBasics",s)}const a=parseFloat((f("age")||{}).value),o=parseFloat((f("ageMonths")||{}).value),n=parseFloat((f("height")||{}).value),i=parseFloat((f("weight")||{}).value);return{ageMonths:(Number.isFinite(a)?a:0)*12+(Number.isFinite(o)?o:0),height:n,weight:i}}function je(e,t){const a=t&&typeof t=="object"?t:{},o=!!a.skipRecalc,n=!!a.skipPairing,i=fe("toggleIntakeCard"),s=fe("intakeCard"),d=fe("intakeMeasurements");if(!d)return{rendered:!1,reason:"missing-intakeMeasurements"};i&&(i.style.display="none"),s&&(s.style.display="none"),K(d,"vilda_data_import_export:rehydrateIntakeFromState:clear");const savedCurrent=Ae(a.savedCurrent),p=savedCurrent||Wt(a);
// Main-session restoration supplies its saved history explicitly. An earlier
// calculation can replace the global with the old shared current measurement;
// a saved null means empty history, while an omitted option keeps legacy fallback.
const suppliedHistory=Object.prototype.hasOwnProperty.call(a,"history")&&(a.history===null||Array.isArray(a.history))?a.history:r.intakeHistory;
const h=Object.prototype.hasOwnProperty.call(a,"savedCurrent")?restoredSessionIntakeHistory(suppliedHistory,savedCurrent):ce(Array.isArray(suppliedHistory)?suppliedHistory:[],{currentBasics:p,omitCurrentDuplicate:!!p}),S=h.length>0,g=!!p,M=A(a,"intakeAddRow","intakeAddRow"),B=(I,C,current)=>{if(!M)return!1;try{return current?M(I,{current:true}):M(I),!0}catch(_){if(l("vilda_data_import_export:rehydrateIntakeFromState:intakeAddRow",_,{fallbackOnError:!!C}),C)try{return current?M(void 0,{current:true}):M(),!0}catch(D){l("vilda_data_import_export:rehydrateIntakeFromState:intakeAddRowFallback",D)}}return!1};if(g)B({ageMonths:p.ageMonths,height:p.height,weight:p.weight},!0,!0);else if(!S&&M){const I=$t(a);I&&(Number.isFinite(Number(I.ageMonths))||Number.isFinite(Number(I.height))||Number.isFinite(Number(I.weight)))?B({ageMonths:I.ageMonths,height:I.height,weight:I.weight},!1,!0):B(void 0,!1)}h.forEach(I=>{B({ageMonths:I.ageMonths,height:I.height,weight:I.weight,...intakeMeasurementMetadata(I)},!1)});const F=fe("intakePal");return F&&(F.value=e||F.value||"1.4",j(a,"intakeUpdatePalDesc",[],"intakeUpdatePalDesc")),g&&j(a,"updateIntakeFirstRowFromUserBasics",[],"_updateIntakeFirstRowFromUserBasics"),n||j(a,"ensureAdvancedIntakePairing",[],"vildaEnsureAdvancedIntakePairing"),j(a,"updateIntakeRemoveButtons",[],"updateIntakeRemoveButtons"),o||j(a,"calcEstimatedIntake",[],"calcEstimatedIntake"),o||j(a,"refreshEstimatedIntakeVisibility",[{preserveRows:!0,recalcIfOpen:!0}],"refreshEstimatedIntakeVisibility"),{rendered:!0,currentBasics:g,historyRows:h.length}}function Qe(e){const t=e&&typeof e=="object"?e:{};try{r.__vildaSuspendAdvIntakeSync=!0,r.__vildaSuspendGrowthHistoryCrossSync=!0,r.__vildaSuspendIntakeUserReset=!0,r.__vildaPersistPauseUntil=Math.max(Number(r.__vildaPersistPauseUntil||0),Date.now()+1200),r.__vildaSuppressGhAdvancedImportUntil=Date.now()+4e3}catch(a){l("vilda_data_import_export:resetGrowthHistoryModulesAfterClear:flags",a)}try{const a=f("advMeasurements");a&&K(a,"vilda_data_import_export:resetGrowthHistoryModulesAfterClear:adv-clear"),a&&j(t,"addAdvMeasurementRow",[],"addAdvMeasurementRow")}catch(a){l("vilda_data_import_export:resetGrowthHistoryModulesAfterClear:advanced",a)}try{const a=freeGrowth()&&f("basicGrowthMeasurements");a&&K(a,"vilda_data_import_export:resetGrowthHistoryModulesAfterClear:basic-clear"),a&&j(t,"addBasicGrowthMeasurementRow",[],"addBasicGrowthMeasurementRow")}catch(a){l("vilda_data_import_export:resetGrowthHistoryModulesAfterClear:basic",a)}try{const a=f("intakeMeasurements");a&&K(a,"vilda_data_import_export:resetGrowthHistoryModulesAfterClear:intake-clear")}catch(a){l("vilda_data_import_export:resetGrowthHistoryModulesAfterClear:intake",a)}j(t,"updateRemoveButtons",[],"updateRemoveButtons"),j(t,"calculateGrowthAdvanced",[],"calculateGrowthAdvanced"),freeGrowth()&&j(t,"calculateBasicGrowth",[],"calculateBasicGrowth"),j(t,"updateIntakeRemoveButtons",[],"updateIntakeRemoveButtons"),j(t,"debouncedIntakeCalc",[],"debouncedIntakeCalc");/* P-GH-TOZSAMOSC rata 2 (decyzja wlasciciela 2026-09-28): to odroczenie zdejmuje flagi zawieszenia (__vildaSuspendAdvIntakeSync, __vildaSuspendGrowthHistoryCrossSync, __vildaSuspendIntakeUserReset) po wykasowaniu tabel historii i dopina parowanie zaawansowane<->spozycie oraz reconcile. Do 2026-09-28 wolalo nieistniejace `scheduleTimeout`, wiec nigdy nie dzialalo: po "Wyczysc" (a takze po czyszczeniu przy logowaniu i starcie karty) flagi wisialy do przeladowania albo odtworzenia stanu, a synchronizacja obu tabel w swiezej karcie stala. Tozsamosc punktow terapii GH przy parowaniu chroni teraz vilda_advanced_growth.js (P-GH-TOZSAMOSC rata 2), wiec "Wyczysc" -> "Wczytaj tego pacjenta" -> "Odtworz zapis" nie gubi znacznika. Rejestr: docs/clinical/ALGORITHMS.md. */try{setTimeout(()=>{try{r.__vildaSuspendAdvIntakeSync=!1,r.__vildaSuspendGrowthHistoryCrossSync=!1,r.__vildaSuspendIntakeUserReset=!1}catch(a){l("vilda_data_import_export:resetGrowthHistoryModulesAfterClear:restore-flags",a)}try{typeof r.vildaEnsureAdvancedIntakePairing=="function"&&r.vildaEnsureAdvancedIntakePairing()}catch(a){l("vilda_data_import_export:resetGrowthHistoryModulesAfterClear:pairing",a)}try{typeof r.reconcileGrowthHistoryModules=="function"&&r.reconcileGrowthHistoryModules("advanced")}catch(a){l("vilda_data_import_export:resetGrowthHistoryModulesAfterClear:reconcile",a)}},0)}catch(a){l("vilda_data_import_export:resetGrowthHistoryModulesAfterClear:timeout",a)}return!0}function xt(){try{["percSbp","percDbp","zSbp","zDbp","headCircPercentile","headCircSD","chestCircPercentile","chestCircSD"].forEach(e=>{try{r[e]=void 0}catch(t){l("vilda_data_import_export:clearAllData:reset-module-global",t,{key:e})}})}catch(e){l("vilda_data_import_export:clearAllData:reset-module-globals",e)}/* P-COLE-RESET (2026-10-13): Cole i rodzina BMI poprzedniego pacjenta znikaja synchronicznie, zanim formularz dostanie pierwsze zdarzenie (clearAllData, identityReset w applyLoadedData poza odtworzeniem sesji, blokada sejfu i logowanie). Liste kluczy trzyma wlasciciel tych wartosci, vilda_update_prep.js. */try{typeof r.vildaUpdatePrepZerujPochodneBmi=="function"&&r.vildaUpdatePrepZerujPochodneBmi()}catch(e){l("vilda_data_import_export:clearAllData:reset-bmi-derived",e)}/* P-NORMY-PACJENT (2026-12-01): ustawienia narzedzia "Normy zywieniowe" (PAL, masa do obliczen, podsumowanie wynikow, wariant zelaza 10-12 lat) przechodzily na nastepnego pacjenta: zyja tylko w stanie modulow i DOM, nie w rekordzie ani w kopii roboczej. Wynik energii B liczyl sie z PAL wybranego u A. Wczytanie i "Wyczysc" wracaja do stanu swiezej strony. Stan zeruja jego wlasciciele, nutrition_norms.js i nutrition_micros.js. Rejestr: docs/clinical/ALGORITHMS.md, P-NORMY-PACJENT. */try{typeof r.vildaNutritionNormsZerujUstawienia=="function"&&r.vildaNutritionNormsZerujUstawienia()}catch(e){l("vilda_data_import_export:clearAllData:reset-nutrition-norms",e)}try{typeof r.vildaNutritionMicrosZerujUstawienia=="function"&&r.vildaNutritionMicrosZerujUstawienia()}catch(e){l("vilda_data_import_export:clearAllData:reset-nutrition-micros",e)}}function kt(){["name","advName",...(freeGrowth()?["basicGrowthName"]:[]),"age","ageMonths","weight","height","waistCm","hipCm","advBoneAge","advMotherHeight","advFatherHeight","advTesticularVolume","advFamilyDelayedPuberty","advGrowthExclusion","tannerStage","pubertyOnsetAge","pubertyMenarcheAge","pubertyMenarcheHeight","pubertyMenarcheBoneAge","pubertyGnrhaStatus","pubertyGnrhaStartAge","pubertyGnrhaStopAge","pubertyCdgp","heartRate","hrTemperature","bpSystolic","bpDiastolic","adultHeartRate","adultBpSystolic","adultBpDiastolic","respiratoryRateInput","respTemperature","headCircumference","chestCircumference","headCircumDS",/* P-CEL-WLASNY-ZAPIS */"customGoalKg"].forEach(e=>{const t=f(e);if(t){try{t.disabled=!1}catch(a){l("vilda_data_import_export:clearAllData:field-disabled",a,{id:e})}try{t.value=""}catch(a){l("vilda_data_import_export:clearAllData:field-value",a,{id:e})}}})}function Bt(){const e=f("sex");if(e){try{e.disabled=!1}catch(_){l("vilda_data_import_export:clearAllData:sex-disabled",_)}try{e.value="M"}catch(_){l("vilda_data_import_export:clearAllData:sex-value",_)}try{typeof e.selectedIndex=="number"&&(e.selectedIndex=0)}catch(_){l("vilda_data_import_export:clearAllData:sex-index",_)}}const t=f("intakePal");t&&(t.value="1.4",/* P-SPOZYCIE-REE */globalThis.__vildaIntakePalTouched=!1,globalThis.__vildaIntakePalDefault=null),["advTesticularVolume","advFamilyDelayedPuberty","advGrowthExclusion"].forEach(_=>{const D=f(_);D&&(D.value="")});const a=f("palFactor");a&&(a.value="1.4",globalThis.__vildaPlanPalTouched=!1,globalThis.__vildaPlanPalDefault=null);/* P-DIETA-WYCZYSC (2026-10-14): wybor diety nalezy do pacjenta. Znaczniki diety zeruja sie w kazdej ramce, takze bez #palFactor (DocPro: dotad zostawal tam znacznik „dieta wybrana” poprzedniego pacjenta), a wartosc #dietLevel jak w identityReset (sa). Dotad „Wyczysc wszystkie pola” i blokada sejfu (clearAllData) zostawialy w selekcie diete poprzedniego pacjenta i collectUserData zapisywal ja w plan.dietLevel nastepnego. Opcje selecta zostaja: ich usuniecie gubi wybor lekarza przy wczytaniu zapisu tuz po „Wyczysc” (zmierzone). Rejestr: docs/clinical/ALGORITHMS.md, P-DIETA-WYCZYSC. */globalThis.__vildaDietStrategyTouched=!1;globalThis.__vildaStabilizationHeld=!1;/* P-CEL-WLASNY-ZAPIS */globalThis.__vildaDietGoalChoice=null;/* P-DIETA-AUDYT2 A1 */globalThis.__vildaDietLevelTouched=!1;globalThis.__vildaDietLevelDefault=null;const dl=f("dietLevel");if(dl)try{dl.value=""}catch(_){l("vilda_data_import_export:clearAllData:dietLevel",_)}const o=f("hrPopulation");o&&(o.value="healthy");const n=f("respState");n&&(n.value="awake");const i=f("respPopulation");i&&(i.value="healthy");const s=f("bpDataToggle");if(s){s.checked=!1;try{s.dataset&&Object.prototype.hasOwnProperty.call(s.dataset,"manual")&&delete s.dataset.manual}catch(_){l("vilda_data_import_export:clearAllData:bpDataToggle-manual",_)}}const d=f("adultBpGuidelineToggle");d&&(d.checked=!0);const p=f("adultHrAthlete");p&&(p.checked=!1);const h=f("adultHrAthleteNo");h&&(h.checked=!0);const S=f("adultHrBetaBlocker");S&&(S.checked=!1);const g=f("adultHrBetaBlockerNo");g&&(g.checked=!0);const M=f("bisphosIndication");if(M)try{typeof M.selectedIndex=="number"&&(M.selectedIndex=0)}catch(_){l("vilda_data_import_export:clearAllData:bisphosIndication",_)}const B=f("bisphosDoseNumber");if(B)try{typeof B.selectedIndex=="number"&&(B.selectedIndex=0)}catch(_){l("vilda_data_import_export:clearAllData:bisphosDoseNumber",_)}const F=f("bisphosDuration");if(F)try{F.value=""}catch(_){l("vilda_data_import_export:clearAllData:bisphosDuration",_)}const I=f("bisphosDrug");if(I){try{I.value="",typeof I.selectedIndex=="number"&&(I.selectedIndex=0)}catch(_){l("vilda_data_import_export:clearAllData:bisphosDrug",_)}try{var C=r&&r.Event||(typeof Event<"u"?Event:null);C&&I.dispatchEvent(new C("change",{bubbles:!0}))}catch(_){l("vilda_data_import_export:clearAllData:bisphosDrug-change",_)}}Tk_karty()}/* P-DOCPRO-PACJENT (2026-12-01): "Wyczysc" i reset tozsamosci przy wczytaniu rekordu (poza odtworzeniem sesji) zostawialy w zyjacym dokumencie DocPro pola kart bez wlasnego resetu (infekcje, otylosc, nadcisnienie, tarczyca, bisfosfoniany, formularz punktu wstecznego GH, gotowe zalecenia antybiotyku). Karty zna docpro_state_persist.js i wystawia ich reset; na stronach bez DocPro wywolanie jest puste. */function Tk_karty(){try{const e=r.vildaDocproKartyApi;e&&typeof e.resetFields=="function"&&e.resetFields()}catch(e){l("vilda_data_import_export:clearAllData:docpro-cards",e)}}function Tt(){try{const e=f("advMeasurements");e&&K(e,"vilda_data_import_export:clearAllData:advMeasurements");const t=freeGrowth()&&f("basicGrowthMeasurements");t&&K(t,"vilda_data_import_export:clearAllData:basicGrowthMeasurements");const a=f("intakeMeasurements");a&&K(a,"vilda_data_import_export:clearAllData:intakeMeasurements"),r.document&&typeof r.document.querySelectorAll=="function"&&r.document.querySelectorAll(".food-row").forEach(o=>{try{o.remove()}catch(n){l("vilda_data_import_export:clearAllData:remove-food-row",n)}})}catch(e){l("vilda_data_import_export:clearAllData:reset-dynamic-rows",e)}}function Zt(){try{const e=f("restoreStateBtn");if(e){e.style.display="none";try{e.setAttribute("aria-hidden","true")}catch(i){l("vilda_data_import_export:clearAllData:restore-aria",i)}}const t=f("prevSummaryWrap"),a=f("prevSummaryCard"),n=f("prevSummaryContent");[t,a].forEach(i=>{if(i){try{i.style.display="none"}catch(s){l("vilda_data_import_export:clearAllData:prev-summary-display",s)}try{i.dataset&&Object.prototype.hasOwnProperty.call(i.dataset,"loaded")&&delete i.dataset.loaded}catch(s){l("vilda_data_import_export:clearAllData:prev-summary-dataset",s)}}}),n&&K(n,"vilda_data_import_export:clearAllData:prev-summary-content"),r.lastLoadedData=null,r.prevMeasurementInfo=null,r.hasUserModifiedAfterLoad=!1;try{r.__vildaLastLoadedDataClearedAt=Date.now()}catch(i){l("vilda_data_import_export:clearAllData:last-loaded-clear-flag",i)}}catch(e){l("vilda_data_import_export:clearAllData:restore-state-button",e)}}function Qt(e){const t=e&&typeof e=="object"?e:{};try{const a=f("toggleIntakeCard");a&&(a.style.display="none");const o=f("intakeCard");o&&(o.style.display="none");try{const n=f("childConsultCard");n&&(n.style.display="none",K(n,"vilda_data_import_export:clearAllData:childConsultCard"));const i=f("planWarning");i&&(i.style.display="none",j(t,"clearPulse",[i],"clearPulse"));const s=f("planCard");s&&(s.style.display="none")}catch(n){l("vilda_data_import_export:clearAllData:hide-transient-nested",n)}}catch(a){l("vilda_data_import_export:clearAllData:hide-transient-cards",a)}}/* P-MINI-WYCZYSC (zgloszenie wlasciciela 2026-09-27). To odroczenie - `input`/`change` po polach wieku, masy, wzrostu i plci po ich programowym wykasowaniu - wolalo nieistniejace `scheduleTimeout`; ReferenceError lapal try/catch i szedl tylko do vildaLogSwallowedCatch, wiec nasluchy pol (m.in. mini-podsumowanie na pasku powloki z custom-fixes.js) nie widzialy wyczyszczenia i podsumowanie znikalo dopiero po 3,2 s, z timera lustra formularza. Zwykly setTimeout, jak w reszcie pliku. */function Xt(){try{setTimeout(()=>{try{["age","ageMonths","height","weight","sex","heartRate","hrTemperature","hrPopulation","bpSystolic","bpDiastolic","adultHeartRate","adultBpSystolic","adultBpDiastolic","adultBpGuidelineToggle","adultHrAthlete","adultHrAthleteNo","adultHrBetaBlocker","adultHrBetaBlockerNo","respiratoryRateInput","respTemperature","respState","respPopulation","headCircumference","chestCircumference","headCircumDS"].forEach(t=>{const a=f(t);if(a){try{a.dispatchEvent(new r.Event("input",{bubbles:!0}))}catch(o){l("vilda_data_import_export:clearAllData:dispatch-input",o,{id:t})}try{a.dispatchEvent(new r.Event("change",{bubbles:!0}))}catch(o){l("vilda_data_import_export:clearAllData:dispatch-change",o,{id:t})}}})}catch(e){l("vilda_data_import_export:clearAllData:dispatch-loop",e)}try{typeof r.updateProfessionalSummaryCard=="function"&&r.updateProfessionalSummaryCard()}catch(e){l("vilda_data_import_export:clearAllData:update-professional-summary",e)}},0)}catch(e){l("vilda_data_import_export:clearAllData:dispatch-timeout",e)}}function ea(e){const t=e&&typeof e=="object"?e:{};try{r.vildaGhIgfPersistApi&&typeof r.vildaGhIgfPersistApi.resetState=="function"&&r.vildaGhIgfPersistApi.resetState({hideCards:!0})}catch(a){l("vilda_data_import_export:clearAllData:gh-igf-reset",a)}try{r.vildaSgaBirthPersistApi&&typeof r.vildaSgaBirthPersistApi.resetState=="function"&&r.vildaSgaBirthPersistApi.resetState({hideCard:!0})}catch(a){l("vilda_data_import_export:clearAllData:sga-reset",a)}try{r.vildaKowdData=null}catch(a){l("vilda_data_import_export:clearAllData:kowd-carry",a)}try{r.vildaPubertyData=null;r.VildaPubertyAssessmentState&&r.VildaPubertyAssessmentState.clear()}catch(a){l("vilda_data_import_export:clearAllData:puberty-carry",a)}try{typeof r.vildaZwinDanePokwitaniowe=="function"&&r.vildaZwinDanePokwitaniowe()}catch(a){l("vilda_data_import_export:clearAllData:puberty-panel",a)}try{r.vildaBirthData=null}catch(a){l("vilda_data_import_export:clearAllData:birth-carry",a)}try{r.ghTherapyPoints=[],j(t,"clearGhTherapyPointsModuleStorage",[],"clearGhTherapyPointsModuleStorage");try{const a=typeof t.getGhTherapyBroadcastChannel=="function"?t.getGhTherapyBroadcastChannel():t.ghTherapyBroadcastChannel||r.ghTherapyBroadcastChannel||null;a&&typeof a.postMessage=="function"&&a.postMessage({type:"clear"})}catch(a){l("vilda_data_import_export:clearAllData:gh-monitor-broadcast",a)}try{const a=j(t,"clearTherapyPointsInDB",[],"clearTherapyPointsInDB");a&&typeof a.catch=="function"&&a.catch(o=>l("vilda_data_import_export:clearAllData:gh-monitor-clear-db-async",o))}catch(a){l("vilda_data_import_export:clearAllData:gh-monitor-clear-db",a)}if(typeof r.refreshGHTherapyMonitor=="function"&&r.refreshGHTherapyMonitor(),typeof r.ghActivateTab=="function")r.ghActivateTab("rec");else if(!f("ghTabMonPanel")){const a=f("ghTherapyMonitorCard");a&&(a.style.display="none")}}catch(a){l("vilda_data_import_export:clearAllData:gh-monitor-reset",a)}try{r.obesityTherapyPoints=[],typeof r.obesityTherapyMonitorSetPoints=="function"?r.obesityTherapyMonitorSetPoints([]):typeof r.refreshObesityMonitor=="function"&&r.refreshObesityMonitor()}catch(a){l("vilda_data_import_export:clearAllData:obesity-monitor-reset",a)}try{r.bisphosTherapyPoints=[],typeof r.bisphosTherapyMonitorSetPoints=="function"?r.bisphosTherapyMonitorSetPoints([]):typeof r.refreshBisphosMonitor=="function"&&r.refreshBisphosMonitor()}catch(a){l("vilda_data_import_export:clearAllData:bisphos-monitor-reset",a)}try{r.chartCreatorData={}}catch(a){l("vilda_data_import_export:clearAllData:chart-creator-reset",a)}}// P-DOB-CLR (2026-09-14): „Wyczysc wszystkie pola" zostawialo date urodzenia w formularzu.
// A2282 (rata 3 audytu notatek): sprostowanie. Wczesniejsza wersja tego komentarza twierdzila,
// ze glowny przycisk czyszczenia nie wysyla `vilda:user-state-cleared`. To byla nieprawda -
// zdarzenie leci, przez VildaPersistence.clearUserState, na `window`.
// Modul daty go nie dostaje z innego powodu: rejestruje nasluch na `document`, a wszyscy trzej
// nadawcy (adapter persistence, userData.js, vilda_persist_runtime.js) celuja w `window`.
// Dlatego wolamy modul wprost - i dlatego to wywolanie zostaje, dopoki tamten nasluch nie
// zostanie naprawiony (osobna decyzja, opisana w ALGORITHMS pod A2282).
function Bdob0(){try{var Bdob1=r.VildaDobAge;Bdob1&&typeof Bdob1.clearAll=="function"&&Bdob1.clearAll()}catch(Bdob2){l("vilda_data_import_export:clearAllData:dob-age",Bdob2)}}
function Rt(e){invalidateSaveScope();saveClearDepth+=1;try{beginGrowthHistoryRestore(null);vildaClearPendingDietRestore();if(r.VildaVisitContext)r.VildaVisitContext.clear();if(visitGhRecord){const hadResult=!!visitGhRecord.result;visitGhRecord=null;if(hadResult)notifyVisitGhCalculation()}const t=e&&typeof e=="object"?e:{};try{const o=Z();o&&typeof o.clearUserState=="function"?o.clearUserState({includeSessions:!0,source:"data-import-export.clearAllData",durationMs:2500}):(r.__vildaPersistClearUntil=Date.now()+2500,r.__vildaPersistPauseUntil=Math.max(Number(r.__vildaPersistPauseUntil||0),Date.now()+2500)),r.__vildaSuppressGhAdvancedImportUntil=Date.now()+4e3}catch(o){l("vilda_data_import_export:clearAllData:persistence-clear",o)}re(t,true);try{typeof r.vildaPersistClearAfterUserClear=="function"&&r.vildaPersistClearAfterUserClear("vilda_data_import_export.clearAllData")}catch(o){l("vilda_data_import_export:clearAllData:app-persist-clear",o)}kt(),Bt(),xt();try{r.advancedGrowthData={measurements:[]}}catch(o){l("vilda_data_import_export:clearAllData:advancedGrowthData",o)}try{if(freeGrowth())r.basicGrowthData={measurements:[]}}catch(o){l("vilda_data_import_export:clearAllData:basicGrowthData",o)}try{r.intakeHistory=[],r.intakeEstimatedKcalPerDay=null}catch(o){l("vilda_data_import_export:clearAllData:intakeGlobals",o)}
    try {
      if (r.VildaBoneAge && typeof r.VildaBoneAge.clear === "function") r.VildaBoneAge.clear();
    } catch (BaError) { l("vilda_data_import_export:clearAllData:bone-age", BaError); }
    Tt(),Qe(t),j(t,"hideLoadDataMessage",[],"hideLoadDataMessage");try{r.forceHideCompareInstruction=!1}catch(o){l("vilda_data_import_export:clearAllData:forceHideCompareInstruction",o)}const a=f("loadDataBtn");return a&&(a.disabled=!1,typeof a.removeAttribute=="function"&&a.removeAttribute("disabled")),Zt(),Qt(t),Xt(),Bdob0(),j(t,"debouncedUpdate",[],"debouncedUpdate"),We(t),ea(t),finishClearedPatientPanel(),settleInitialMainSessionRestore(true,"superseded-clear"),!0}finally{saveClearDepth-=1}}
function finishClearedPatientPanel(){
  try{
    const panel=r.VildaPanelPacjent;
    if(panel&&typeof panel.zakonczWyczyszczenie==="function")panel.zakonczWyczyszczenie();
  }catch(error){l("vilda_data_import_export:clearAllData:panel-completed",error)}
}
function hasExplicitUnspecifiedSex(user){
  return r.__VILDA_HOME_GABINET_PREVIEW__===true && r.__VILDA_HOME_WORKSPACE_PREVIEW__===true &&
    !!user && user.sex==="";
}
function Ge(e){const t=e&&typeof e=="object"&&!Array.isArray(e)?e:{},a=t._vildaPersist&&typeof t._vildaPersist=="object"&&!Array.isArray(t._vildaPersist)?t._vildaPersist:{};return a.v=1,a.byId=a.byId&&typeof a.byId=="object"&&!Array.isArray(a.byId)?a.byId:{},a.byName=a.byName&&typeof a.byName=="object"&&!Array.isArray(a.byName)?a.byName:{},a.radio=a.radio&&typeof a.radio=="object"&&!Array.isArray(a.radio)?a.radio:{},a.datasetById=a.datasetById&&typeof a.datasetById=="object"&&!Array.isArray(a.datasetById)?a.datasetById:{},a.globals=a.globals&&typeof a.globals=="object"&&!Array.isArray(a.globals)?a.globals:{},t._vildaPersist=a,a}function ta(e,t,a,o,options){const n=e&&typeof e=="object"&&!Array.isArray(e)?e:{},i=t&&typeof t=="object"&&!Array.isArray(t)?t:Ge(n);if(o&&(n.name=o,n.nameLocked=!0),a&&a.user&&typeof a.user=="object"&&(a.user.age!=null&&(n.age=a.user.age),a.user.ageMonths!=null&&(n.ageMonths=a.user.ageMonths),a.user.weight!=null&&(n.weight=a.user.weight),a.user.height!=null&&(n.height=a.user.height),a.user.waist!=null&&(n.waistCm=a.user.waist),a.user.hip!=null&&(n.hipCm=a.user.hip),n.tannerStage=a.user.tannerStage!=null&&a.user.tannerStage!==""?String(a.user.tannerStage):"",a.user.sex||hasExplicitUnspecifiedSex(a.user))){const s=hasExplicitUnspecifiedSex(a.user)?"":String(a.user.sex).toUpperCase()==="F"?"F":"M";n.sex=s,(!options||options.isSessionRestore!==!0||!!mainSessionPatientId()||!!Gt_tozsamosc(a))&&(n.sexLocked=!!s),i.byId=i.byId&&typeof i.byId=="object"&&!Array.isArray(i.byId)?i.byId:{},i.byId.sex=s}/* P-POWLOKA-OBCY (2026-10-06): wzrost rodzicow, wiek kostny, objetosc jader, opoznione dojrzewanie w rodzinie i wykluczenia z wczytanego rekordu ZAWSZE nadpisuja korzen stanu wspolnego - brak w rekordzie (takze rekord bez sekcji advanced) to "" (Ye i userData.js traktuja "" jak brak). Dotad zapisywane tylko przy != null, wiec po wczytaniu Y bez rodzicow w korzeniu zostawali rodzice poprzedniego pacjenta X, a vildaPersistRestoreAll (start strony, powloka) wpisywal je do pustych pol Y - rodzice X i wzrost docelowy w rekordzie Y. Rejestr: docs/clinical/ALGORITHMS.md, P-POWLOKA-OBCY. */if(a&&typeof a=="object"){const Gq5a=a.advanced&&typeof a.advanced=="object"?a.advanced:{};n.advMotherHeight=Gq5a.motherHeight!=null?Gq5a.motherHeight:"",n.advFatherHeight=Gq5a.fatherHeight!=null?Gq5a.fatherHeight:"",n.advTesticularVolume=Gq5a.testicularVolume!=null?Gq5a.testicularVolume:"",n.advFamilyDelayedPuberty=Gq5a.familyDelayedPuberty!=null?Gq5a.familyDelayedPuberty:"",n.advGrowthExclusion=Gq5a.growthExclusion!=null?Gq5a.growthExclusion:"",n.advBoneAge=Gq5a.boneAgeYears!=null?Gq5a.boneAgeYears:""}if(a&&a.advanced&&typeof a.advanced=="object"){const s=a.advanced.boneAgeYears!=null?a.advanced.boneAgeYears:"";n.advBoneAge=s,i.byId=i.byId&&typeof i.byId=="object"&&!Array.isArray(i.byId)?i.byId:{},i.byId.advBoneAge=s!==""?String(s):""}return n._vildaPersist=i,n}function Xe(e,t,a){if(!e||typeof e!="object")return null;const n=(a&&typeof a=="object"?a:{}).persistence||Z(),i=t!=null?String(t).trim():"",s=function(p,h){return ta(p,h,e,i,a)};try{if(n&&typeof n.updateShared=="function")return n.updateShared(s,{force:!0});if(n&&typeof n.readShared=="function"&&typeof n.writeShared=="function"){const d=n.readShared();return s(d,Ge(d)),n.writeShared(d,{force:!0}),d}}catch(d){return l("vilda_data_import_export:syncSharedUserDataFromLoadedData",d),null}return l("vilda_data_import_export:syncSharedUserDataFromLoadedData",new Error("Brak adaptera persistence.updateShared().")),null}
const plainMeasurementKeys=new Set([...Object.keys(measurementDefaults),...derivedMeasurementFields,"uid","dateISO"]);
function hasIndependentMeasurementData(row) {
  return row.ghId||row.ghSync||row.arrowEnabled||String(row.arrowComment||"").trim()||
    row.boneAgeYears!=null&&row.boneAgeYears!==""||
    Object.keys(row).some(key=>!plainMeasurementKeys.has(key)&&row[key]!=null&&row[key]!=="");
}
function monthlyArchiveSlot(rows,month) {
  // P-BRAMA-MIESIAC: the next visit keeps the latest routine measurement
  // in this month. Never choose between separate observations.
  const slots=rows.filter(row=>row&&ze(row.ageMonths,row.ageYears)===month);
  if(slots.length!==1||hasIndependentMeasurementData(slots[0]))return null;
  const row=slots[0];
  if(!row.uid&&!row.dateISO)return row;
  return typeof row.uid==="string"&&row.uid.startsWith("m-archive-")&&
    (!row.dateISO||validMeasurementDay(row.dateISO))?row:null;
}
function Lt(rows,user) {
  if(!Array.isArray(rows)||!rows.length)return rows||[];
  if(!user||typeof user!=="object")return rows;
  const years=Number.isFinite(user.age)?user.age:null,months=Number.isFinite(user.ageMonths)?user.ageMonths:null;
  const height=Number.isFinite(user.height)&&user.height>0?user.height:null;
  const weight=Number.isFinite(user.weight)&&user.weight>0?user.weight:null;
  if(years===null&&months===null||height===null&&weight===null)return rows;
  const age=Math.round((years||0)*12+(months||0));
  if(!Number.isFinite(age)||age<0)return rows;
  const match=(value,current)=>current===null?typeof value!=="number":Number.isFinite(value)&&Math.abs(value-current)<=.05;
  const candidates=rows.filter(row=>{
    if(!row||row.dateISO&&user.measuredAtISO&&row.dateISO!==user.measuredAtISO)return false;
    const at=Number.isFinite(row.ageMonths)?Math.round(row.ageMonths):Number.isFinite(row.ageYears)?Math.round(row.ageYears*12):null;
    return at===age&&match(row.height,height)&&match(row.weight,weight);
  });
  // A previous observation may have identical values in the same month.
  // Never pick among competing rows, even in a legacy table without IDs.
  if(candidates.length!==1)return rows;
  const copy=candidates[0];
  if(hasIndependentMeasurementData(copy))return rows;
  // Retain the single anonymous legacy mirror rule. Of identified rows,
  // only our generated copy of this exact dated current value is redundant.
  if(copy.uid||copy.dateISO) {
    if(typeof copy.uid!=="string"||!copy.uid.startsWith("m-archive-")||!validMeasurementDay(copy.dateISO)||
        copy.dateISO!==user.measuredAtISO||copy.height!==height||copy.weight!==weight)return rows;
  }
  return rows.filter(row=>row!==copy);
}
function et(e){
  // In PRO the current visit and every historical entry have separate
  // ownership, including two observations with identical values and day.
  if(r.VildaGrowthMode?.pro())return;
  if(!(!e||typeof e!="object")){var t=e.user||null;t&&(e.advanced&&e.advanced.data&&Array.isArray(e.advanced.data.measurements)&&(e.advanced.data.measurements=Lt(e.advanced.data.measurements,t)),freeGrowth()&&e.growthBasic&&e.growthBasic.data&&Array.isArray(e.growthBasic.data.measurements)&&(e.growthBasic.data.measurements=Lt(e.growthBasic.data.measurements,t)))}}
// Only an explicit New action can issue an identity for an archived observation.
// Looking at, comparing or reloading a record never allocates one.
const measurementArchives = new WeakMap();
function newMeasurementUid(prefix="m-") {
  const generator=r.crypto;
  if (typeof generator?.randomUUID==="function") return prefix+generator.randomUUID();
  if (typeof generator?.getRandomValues==="function") {
    const bytes=generator.getRandomValues(new Uint8Array(16));
    return prefix+Array.from(bytes,value=>value.toString(16).padStart(2,"0")).join("");
  }
  return null;
}
function validMeasurementDay(day) {
  if(typeof day!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(day))return false;
  // Validate the calendar components already supplied by the visit, without
  // converting a timestamp into a day in the computer's time zone.
  const [year,month,number]=day.split("-").map(Number);
  const date=new Date(day+"T00:00:00Z");
  return date.getUTCFullYear()===year&&date.getUTCMonth()+1===month&&date.getUTCDate()===number;
}
// A correction in the chart refreshes the baseline but leaves the open
// growth tables alone, including any unsaved height/weight edits. Their
// hidden date must follow a confirmed correction on subsequent captures.
function historyByUid(record) {
  const groups=new Map();
  for(const name of freeGrowth()?["growthBasic","intake"]:["advanced","intake"]) {
    const rows=name==="intake"?record?.intake?.history:record?.[name]?.data?.measurements;
    if(!Array.isArray(rows))continue;
    for(const row of rows) {
      const id=row?.uid;
      if(typeof id!=="string"||!id.trim()||name==="intake"&&(row.ghId||row.ghSync))continue;
      const months=ze(row.ageMonths,row.ageYears);
      const point=JSON.stringify([months,row.height,row.weight]);
      const group=groups.has(id)?groups.get(id):{point,rows:{}};
      // A repeated UID in one table or inconsistent copies in two tables
      // disqualify the entire group, not just the offending row.
      if(!group||group.rows[name]||point!==group.point||row.ghId||row.ghSync||row.visitId||row.snapshotId||
          months===null||row.height==null&&row.weight==null) {
        groups.set(id,null);
        continue;
      }
      group.rows[name]=row;
      groups.set(id,group);
    }
  }
  return groups;
}
function confirmedHistoryDay(group) {
  const dates=Object.values(group.rows).map(row=>row.dateISO||null);
  return dates.every(day=>day===dates[0])?dates[0]:false;
}
function rememberCorrectedHistoryDates(previous,updated) {
  const scope=captureSaveReceiptScope(r.VildaVault,vildaApplyLoadedDataSequence);
  if(!saveReceiptScopeCurrent(scope)||!scope.patientId||r.lastLoadedData!==updated||
     !sameIdentifiedVisit(previous?.visit,updated?.visit)||[previous,updated].some(p=>conflictsWithPatient(p,scope.patientId)))return;
  // The form may still contain the original date after several corrections
  // (A, B, then A again). Follow only a continuous sequence of saved versions.
  const prior=correctedHistory&&saveReceiptScopeCurrent(correctedHistory.scope)&&
    sameIdentifiedVisit(correctedHistory.visit,previous.visit)?correctedHistory.dates:null;
  const dates=new Map(),old=historyByUid(previous);
  for(const [id,group] of historyByUid(updated)) {
    const was=old.get(id);
    // Like the vault, recognize an intake copy only by its explicit shared
    // UID. A standalone intake entry never identifies a growth measurement.
    if(!group||!group.rows.advanced&&!group.rows.growthBasic||group.point!==was?.point||
       Object.keys(group.rows).some(name=>!was.rows[name]))continue;
    const day=confirmedHistoryDay(group),previousDay=confirmedHistoryDay(was);
    if(!validMeasurementDay(day)||previousDay!==null&&!validMeasurementDay(previousDay))continue;
    const earlier=prior?.get(id);
    const linked=earlier&&earlier.point===group.point&&earlier.day===previousDay;
    if(!linked&&previousDay===day)continue;
    const before=new Set(linked?earlier.before:[]);
    before.add(previousDay);
    dates.set(id,{point:group.point,before,day});
  }
  correctedHistory=dates.size?{scope,visit:{...updated.visit},dates}:null;
}
function carryCorrectedHistoryDates(payload) {
  const proof=correctedHistory;
  if(!proof||!saveReceiptScopeCurrent(proof.scope)||!sameIdentifiedVisit(proof.visit,payload?.visit)||
    !sameIdentifiedVisit(proof.visit,r.lastLoadedData?.visit)||
    [payload,r.lastLoadedData].some(p=>conflictsWithPatient(p,proof.scope.patientId)))return;
  const groups=historyByUid(payload),baseline=historyByUid(r.lastLoadedData);
  for(const [id,entry] of proof.dates) {
    const group=groups.get(id),saved=baseline.get(id);
    if(group?.point!==entry.point||saved?.point!==entry.point||confirmedHistoryDay(saved)!==entry.day)continue;
    if(Object.entries(group.rows).every(([name,row])=>saved.rows[name]&&
        (row.dateISO===entry.day||entry.before.has(row.dateISO||null)))) {
      for(const row of Object.values(group.rows))row.dateISO=entry.day;
    }
  }
}
function archiveObservation(payload,original,current) {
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
// Reading the current calculation must never create a visit or reuse the
// restored measurement UID after switching patient or starting a new visit.
function currentMeasurementUid(){
  if(!r.VildaGrowthMode?.pro())return null;
  const patientId=mainSessionPatientId();
  if(!patientId||r.VildaPanelPacjent?.nieaktualny?.()||r.VildaPanelPacjent?.wlasciciel?.()!==patientId)return null;
  const visit=r.VildaVisitContext?.capture?.(null,{patientId,readOnly:true});
  if(!visit?.visitId||visit.patientId!==patientId)return null;
  const source=getRestoredVisitReference(patientId)||r.lastLoadedData;
  return activeMeasurementId({visit,user:sameIdentifiedVisit(visit,source?.visit)?source.user:null});
}
function activeMeasurementId(payload){
  if(!r.VildaGrowthMode?.pro())return null;
  const uid=payload.user?.measurementUid;
  if(typeof uid==="string"&&uid.trim())return uid;
  const visit=payload.visit?.visitId;
  return typeof visit==="string"&&visit.trim()?"m-visit-"+visit:null;
}
function aa(e,original=e){if(!e||typeof e!="object"||growthPending())return;var t=e.user||{},a=typeof t.age=="number"&&Number.isFinite(t.age)?t.age:null,o=typeof t.ageMonths=="number"&&Number.isFinite(t.ageMonths)?t.ageMonths:null,n=typeof t.height=="number"&&Number.isFinite(t.height)&&t.height>0?t.height:null,i=typeof t.weight=="number"&&Number.isFinite(t.weight)&&t.weight>0?t.weight:null;if(a===null&&o===null||n===null&&i===null)return;var s,d;if(a!==null){var p=o!==null?o:0;s=Math.round(a*12+p),d=a+p/12}else s=Math.round(o),d=o/12;if(!Number.isFinite(s)||s<0)return;
    // P-WIEK-KOSTNY-WIZYTA: efektywne BA do prognoz nie jest nowym badaniem pomiaru.
    var h = null, BaAdvanced = e.advanced || {},
      BaContext = BaAdvanced.boneAgeContext || (BaAdvanced.data && BaAdvanced.data.boneAgeContext),
      BaVersioned = !!(BaContext && BaContext.version === 1);
    // P-WIEK-KOSTNY-ODCZYT: dawna wartość bez daty badania należy do pierwszego pomiaru, przy którym stoi.
    // Do wiersza historii trafia tylko wtedy, gdy jest nim ta wizyta. Jej kopii nie wpisujemy.
    if (!freeGrowth()) h = r.VildaBoneAge?.visitYearsFor?.(BaAdvanced, s) ?? r.VildaTempoWzrastania?.badaniaZapisu?.(e)?.doWiersza ?? null;
    else if (r.VildaBoneAge && typeof r.VildaBoneAge.currentYearsFor === "function")
      h = r.VildaBoneAge.currentYearsFor(BaAdvanced, s);
    else if (!BaVersioned && typeof BaAdvanced.boneAgeYears === "number" && Number.isFinite(BaAdvanced.boneAgeYears))
      h = BaAdvanced.boneAgeYears;
    if (h == null && freeGrowth() && !BaVersioned && BaAdvanced.data && typeof BaAdvanced.data.boneAgeMonths === "number" && Number.isFinite(BaAdvanced.data.boneAgeMonths))
      h = BaAdvanced.data.boneAgeMonths / 12;
    if (typeof h !== "number" || !Number.isFinite(h)) h = null;
    var S=e.advanced&&e.advanced.data?e.advanced.data:null,g=!!(S&&S.currentArrowEnabled),M=g&&S&&typeof S.currentArrowComment=="string"?S.currentArrowComment.trim():"";
    const observation={ageYears:d,ageMonths:s,height:n,weight:i};
    if(h!==null)observation.boneAgeYears=h;
    if(g){observation.arrowEnabled=true;observation.arrowComment=M}
    archiveObservation(e, original, observation);
    // P-GH-NOWY-POMIAR. Leave an existing GH point to the therapy
    // bridge instead of appending a second manual advanced row. Exception:
    // the point lacks this visit's bone age or has another one. Then only a
    // row can keep it, provided that the two still count as one measurement
    // (P-TEMPO-GH-KOPIA). A copy of an older undated value adds no row.
    const visitBoneAge=!freeGrowth()||BaVersioned&&BaContext.current?.source!=="legacy"?h:null;
    let ghCopy=false;
    const matchesGh=(function(){var L=e.ghTherapyPoints;if(!Array.isArray(L)||n===null)return!1;for(var x=0;x<L.length;x+=1){var q=L[x];if(!q||typeof q!="object")continue;var qm=Math.round((Number(q.ageYears)||0)*12+(Number(q.ageMonths)||0));if(qm!==s)continue;var qh=q.height!=null&&Number.isFinite(Number(q.height))?Number(q.height):null,qw=q.weight!=null&&Number.isFinite(Number(q.weight))?Number(q.weight):null;if(qh===null||Math.abs(qh-n)>.11)continue;if(qw!==null&&i!==null&&Math.abs(qw-i)>.11)continue;
      ghCopy=true;
      if(visitBoneAge!==null&&Number(String(q.boneAge??"").replace(",","."))!==visitBoneAge)continue;
      return!0}return!1})();
    function archiveIn(name) {
      if(!e[name] || typeof e[name]!=="object") e[name]={};
      if(!e[name].data || typeof e[name].data!=="object") e[name].data={};
      const data=e[name].data;
      if(!Array.isArray(data.measurements)) data.measurements=[];
      const rows=data.measurements;
      // Repeating the same archive must not replace another observation.
      const own=observation.uid&&rows.find(row=>row?.uid===observation.uid);
      if (own) {
        // P-WIEK-KOSTNY-ODCZYT: except this visit's own bone age, which counts before the one of its row.
        if(visitBoneAge!==null&&!freeGrowth()&&Math.round(Number(own.ageMonths))===s)own.boneAgeYears=visitBoneAge;
        return;
      }
      const previous=freeGrowth()?monthlyArchiveSlot(rows,s):null;
      if(previous) {
        rows[rows.indexOf(previous)]={...observation};
        return;
      }
      if(matchesGh&&name==="advanced")return;
      if(ghCopy&&name==="advanced"){
        const kept=r.VildaGrowthHistory?.boneAgeRow?.(e,observation);
        if(!kept)return;
        if(kept.replaces){rows[rows.indexOf(kept.replaces)]=kept.row;return}
      }
      rows.push({...observation});
      rows.sort((a,b)=>ze(a?.ageMonths,a?.ageYears)-ze(b?.ageMonths,b?.ageYears));
    }
    archiveIn(freeGrowth()?"growthBasic":"advanced");
}
/* DOB-AGE-1 (decyzja wlasciciela 2026-09-13): data urodzenia z formularza glownego do rekordu.
   Gniazdo user.dobISO istnialo od dawna (sejf, Karta Pacjenta), ale kolektor nigdy go nie
   wypelnial, bo pola w formularzu nie bylo. Gdy strona NIE MA tego pola (kalkulator klirensu
   dzieli ten kolektor), bierzemy date z ostatnio wczytanego rekordu — inaczej zapis z takiej
   strony skasowalby date urodzenia pacjentowi. */
// P-PERINATAL (zgloszenie wlasciciela 2026-09-14): „Dane okoloporodowe" z Karty Pacjenta
// znikaly przy pierwszym zapisie z formularza glownego.
//
// ZNALEZISKO. Kolektor buduje payload z NAZWANYCH sekcji (user, advanced, growthBasic, birth,
// puberty, chartCreator...). Sekcji `perinatal` na tej liscie nie bylo w ogole, wiec kazdy
// zapis z formularza glownego oddawal rekord bez niej — a `savePatient` zapisuje payload
// taki, jaki dostal. Zmierzone: perinatal w sejfie PRZED zapisem, „(BRAK W KOLEKTORZE)"
// w payloadzie, „(USUNIETE)" w sejfie PO zapisie.
//
// DLACZEGO TO BOLI. Karta zaawansowana czyta stamtad MASE URODZENIOWA do prognozy Bluma dla
// ISS (przez VildaPerinatalSource.biezace()), a ta sama sekcja jest trzecim zrodlem dla zdania
// o braku catch-upu (SGA) i dla sciagi B.64. Na index.html karty SGA nie ma wcale, wiec Karta
// Pacjenta jest tam JEDYNYM miejscem wpisu tych danych. Do tego zapis sam rozglasza
// vilda:patient-loaded, a VildaPerinatalSource na to zdarzenie przeladowuje dane z rekordu —
// czyli z nowego zapisu, w ktorym perinatal juz nie ma. Utrata jest natychmiastowa i cicha.
//
// POPRAWKA. Formularz glowny nie ma pol okoloporodowych, wiec nie ma czego czytac z DOM —
// sekcje po prostu PRZENOSIMY z wczytanego rekordu, tym samym wzorcem co dobISO i ageWeeks.
// Gdy lekarz skasuje te dane w Karcie Pacjenta, applyLoadedData odswieza lastLoadedData
// i przenoszenie samo przestaje dzialac. Sekcja `birth` takiego problemu nie miala, bo ma
// wlasny zapas (window.vildaBirthData) — perinatal nikt nie podpial.
function Bper0(){try{const e=r.lastLoadedData&&typeof r.lastLoadedData=="object"?r.lastLoadedData.perinatal:null;if(!e||typeof e!="object"||Array.isArray(e))return null;const t=de(e);return t&&typeof t=="object"&&Object.keys(t).length?t:null}catch(e){l("vilda_data_import_export:collectUserData:perinatal-carry",e);return null}}
function Bd0(){try{const e=r.VildaDobAge;if(e&&typeof e.readISO=="function"){const t=e.readISO();if(t)return t}}catch(e){l("vilda_data_import_export:collectUserData:dob",e)}try{const e=r.lastLoadedData&&r.lastLoadedData.user?r.lastLoadedData.user.dobISO:null;if(typeof e=="string"&&/^\d{4}-\d{2}-\d{2}$/.test(e.trim()))return e.trim()}catch(e){l("vilda_data_import_export:collectUserData:dob-carry",e)}return null}
/* DOB-AGE-2 (decyzja wlasciciela 2026-09-13): ukonczone tygodnie zycia jako OSOBNE, trwale
   pole rekordu obok miesiecy. Gdyby zyly tylko jako miesiace, precyzja ginelaby przy
   pierwszym przeliczeniu (6 tygodni -> 1 mies. -> 4 tygodnie). Ta sama ochrona co przy
   dacie: strona bez tego pola (kalkulator klirensu) nie kasuje wartosci z rekordu. */
function Bd2(){
  try{const api=r.VildaDobAge;if(api&&typeof api.readWeeks==="function"){const value=api.readWeeks();if(typeof value==="number"&&Number.isFinite(value))return value}}
  catch(error){l("vilda_data_import_export:collectUserData:weeks",error)}
  try{
    if(f("ageWeeks"))return null;
    const age=headlessDobAgeWeeks();if(age.known)return age.value;
    const value=r.lastLoadedData&&r.lastLoadedData.user?r.lastLoadedData.user.ageWeeks:null;
    if(typeof value==="number"&&Number.isFinite(value)&&value>=0)return Math.round(value);
  }catch(error){l("vilda_data_import_export:collectUserData:weeks-carry",error)}
  return null;
}
/* P-ODTWORZ-WIEK (zgloszenie wlasciciela 2026-10-08): data pomiaru (user.measuredAtISO) - tylko PEWNA.
   Kolektor zawsze daje swiezy timestampISO, wiec ponowny zapis odtworzonej wizyty przesuwal dobe pomiaru
   na dzien zapisu - tygodnie i dokladny wiek niemowlecia liczyly sie potem na inny dzien niz pomiar.
   Regule trzyma VildaDobAge.readMeasuredAtISO(): odtworzona, niezmieniona wizyta niesie swoja date
   (z rekordu albo dzien zapisu potwierdzony data urodzenia), dzisiejsza wizyta z wiekiem z daty urodzenia
   - dzisiejsza; wiek wpisany recznie daty nie dostaje. Strona bez tego modulu (kalkulator klirensu)
   przenosi date z rekordu przy wyborze "Odtworz" i masie oraz wzroscie jak w rekordzie - inaczej jej
   zapis gubilby date. To samo pole pisze Karta Pacjenta (pomiar z data wsteczna). */
function Bmz0(){try{const e=r.VildaDobAge;if(e&&typeof e.readMeasuredAtISO=="function"){const t=e.readMeasuredAtISO();return typeof t=="string"&&/^\d{4}-\d{2}-\d{2}$/.test(t)?t:null}}catch(e){l("vilda_data_import_export:collectUserData:measured-at",e);return null}try{const e=r.lastLoadedData&&r.lastLoadedData.user?r.lastLoadedData.user:null,t=e&&typeof e.measuredAtISO=="string"?e.measuredAtISO.trim():"";if(!/^\d{4}-\d{2}-\d{2}$/.test(t))return null;if(!r.sessionStorage||r.sessionStorage.getItem("vildaLoadChoiceV1")!=="restore"&&r.sessionStorage.getItem("vildaDobAgeZapisV1")!=="1")return null;const a=["weight","height"].every(function(o){if(!f(o))return!0;const n=N(E(o)),i=N(e[o]);return n===null||i===null?n===i:Math.abs(n-i)<1e-6});return a?t:null}catch(e){l("vilda_data_import_export:collectUserData:measured-at-carry",e)}return null}
/* P-ODTWORZ-WIEK-2 (G2): ponowny zapis ZAPISANEJ wizyty (odtworzonej albo zapisanej w tej karcie) bez zmian w masie i wzroscie,
   ktora nie ma pewnej daty pomiaru (bez daty urodzenia, stary rekord), zachowuje swoj timestampISO. Dotad dostawala swiezy,
   dzien pomiaru przesuwal sie na dzien zapisu, a pozniej dopisana data urodzenia przyjmowala go jako dzien pomiaru (sprawdzian
   miesieczny). Czytniki timestampISO przejrzane: sejf (kolejnosc wersji, konflikty, lista pacjentow) liczy na savedAtISO,
   lastSavedAtISO i rev; wskaznik zapisu go pomija. Przyszlego czasu (zegar innego urzadzenia) nie zachowujemy. */
function Bts0(){try{const L=r.lastLoadedData&&typeof r.lastLoadedData=="object"?r.lastLoadedData:null;if(!L||!L.user||typeof L.user!="object")return null;const t=typeof L.timestampISO=="string"?L.timestampISO.trim():"",m=Date.parse(t);if(!/^\d{4}-\d{2}-\d{2}T/.test(t)||!isFinite(m)||m>Date.now())return null;const e=r.VildaDobAge;if(e&&typeof e.showsSavedMeasurement=="function")return e.showsSavedMeasurement()?t:null;const s=r.sessionStorage;if(!s||s.getItem("vildaLoadChoiceV1")!=="restore"&&s.getItem("vildaDobAgeZapisV1")!=="1")return null;return["weight","height"].every(function(o){if(!f(o))return!0;const n=N(E(o)),a=N(L.user[o]);return n===null||a===null?n===a:Math.abs(n-a)<1e-6})?t:null}catch(e){l("vilda_data_import_export:collectUserData:timestamp-carry",e);return null}}
function ra(e){try{const t=r.VildaVault;if(t&&typeof t.calcAgeFromDOB=="function"){const a=t.calcAgeFromDOB(e);if(a&&(typeof a.years=="number"||typeof a.ageMonths=="number"))return{years:typeof a.years=="number"?a.years:0,months:typeof a.ageMonths=="number"?a.ageMonths:0}}}catch{}return null}function tt(){
  let posted=null;
  try{
    const storage=r.localStorage,key="vilda:sharedLoadSeq";
    if(!storage)return;
    let counter=0,tab="";
    try{counter=parseInt(String(storage.getItem(key)||"0").split(":").pop(),10)||0}catch{}
    try{tab=r.VildaPersistence?.getTabId?.()||r.sessionStorage?.getItem("vildaTabIdV1")||""}catch{}
    const marker=tab+":"+(counter+1);
    storage.setItem(key,marker);
    posted=marker;
  }catch{}finally{
    // Invalidate the previous visit synchronously, even if the notification
    // is overwritten or cannot be posted. A session restore skips this step.
    try{r.document.dispatchEvent(new r.CustomEvent("vilda:explicit-form-load",{detail:posted}))}catch{}
  }
}
const oa=["fullName","age","ageMonths","weight","height","sex"];function ia(e){const t=Object.create(null);try{e&&typeof e=="object"&&[e.inputs,e.preservedInputs].forEach(function(o){!o||typeof o!="object"||Object.keys(o).forEach(function(i){!i||i==="currentVersion"||oa.indexOf(i)===-1&&(t[i]=!0)})})}catch{}return Object.keys(t)}function Pt(e,t){let a=0;try{const o=e&&e._vildaPersist,n=o&&o.byId;if(!n||typeof n!="object"||!Array.isArray(t))return 0;t.forEach(function(d){Object.prototype.hasOwnProperty.call(n,d)&&(delete n[d],a+=1)});const i=o&&o.datasetById;i&&typeof i=="object"&&t.forEach(function(d){if(Object.prototype.hasOwnProperty.call(i,d))try{delete i[d]}catch{}})}catch{}return a}const na=["advBoneAge","advMotherHeight","advFatherHeight","advTesticularVolume","advFamilyDelayedPuberty","advGrowthExclusion","heartRate","hrTemperature","bpSystolic","bpDiastolic","adultHeartRate","adultBpSystolic","adultBpDiastolic","respiratoryRateInput","respTemperature","headCircumference","chestCircumference","headCircumDS","waistCm","hipCm","intakePal","palFactor","dietLevel",/* P-CEL-WLASNY-ZAPIS */"customGoalKg","hrPopulation","respState","respPopulation","bpDataToggle","adultBpGuidelineToggle","adultHrAthlete","adultHrAthleteNo","adultHrBetaBlocker","adultHrBetaBlockerNo","bisphosIndication","bisphosDoseNumber","bisphosDuration","bisphosDrug",/* P-DOCPRO-PACJENT (2026-12-01): pola robocze kart modulow (kalkulator i formularze monitora GH/IGF-1, antybiotyk, infekcje wirusowe, otylosc, nadcisnienie, tarczyca, monitor bisfosfonianow, karta SGA, pola dojrzewania, znacznik planu diety) naleza do wczytanego pacjenta. Wspolna kopia robocza karty przegladarki (vilda_persist_runtime.js, byId) trzyma wpisane pola kart i wpisuje je z powrotem przy starcie strony oraz przy pokazaniu panelu, wiec reset tozsamosci usuwa je razem z polami wizyty. Rejestr: docs/clinical/ALGORITHMS.md, P-DOCPRO-PACJENT. */"therProg","therDrug","therDailyDose","therDailyDoseAbs","therDoseKgPod","therCustomDays","manualControlDate","ghEditAge","ghEditAgeMonths","ghEditWeight","ghEditHeight","ghEditBoneAge","ghEditDrug","ghEditDose","ghEditIgf1","ghEditIgfDays","ghRetroType","ghRetroProg","ghRetroAge","ghRetroAgeMonths","ghRetroWeight","ghRetroHeight","ghRetroBoneAge","ghRetroDrug","ghRetroDose","ghRetroIgf1","ghRetroIgfDays","abxIndication","abxDrug","abxForm","abxDoseSlider","abxDoseInput","abxDuration","abxToggleAntipyretic","abxToggleSuspension","abxToggleSuppository","abxToggleTablet","abxToggleProbiotic","abxToggleAdditional","infectionSelect","fluDrug","fluBrand","fluRisk","fluProphylaxis","fluVaccination","varPreparation","varProphylaxis","varVaccination","varExposureVaccination","obesitySubstance","obesityBrand","obesityAge","obesityAgeMonths","obesityWeight","obesityHeight","obesityMonDrug","obesityDose","obesityDate","htnSbp","htnDbp","htnHighRisk","htnMonotherapyPref","htnBetaIndication","htnPregnancy","htnStage","htnCombo","thyNodTirads","thyNodBethesda","thyNodHot","thyNodNodes","thyPreBeth","thyPreCancerType","thyPreCalcitonin","thyPreCT","thyPreCN","thyTnmInput","thyPostHistology","thyPostPT","thyPostPN","thyPostPM","thyPostSurgery","thyPostETE","thyPostResection","thyPostNodeBurden","thyPostUptake","thyPostAggressive","thyPostVascular","thyPostHighTg","thyPostDxNoUptake","thyPostStimTg","thyPostI131","thyDynResponse","bisphosMonDate","bisphosMonAge","bisphosMonAgeMonths","bisphosMonWeight","bisphosMonIndication","bisphosMonDrug","bisphosMonDose","bisphosMonCycleDays","bisphosMonInfusion","bisphosMonLsZ","bisphosMonTblhZ","bisphosMonFractures","bisphosMonHeightSds","bisphosMonVas","sgaBirthWeeks","sgaBirthDays","sgaBirthWeight","sgaBirthLength","sgaBirthHead","pubertyOnsetAge","pubertyMenarcheAge","pubertyMenarcheHeight","pubertyMenarcheBoneAge","pubertyGnrhaStatus","pubertyGnrhaStartAge","pubertyGnrhaStopAge","pubertyCdgp","growthEndedFlag",/* P-SPOZYCIE-F5-DIETA */"reduceToggle","stabilizationToggle"];/* P-DOCPRO-PACJENT (2026-12-01): grupy pol bez id (przyciski radio i pola wyboru z nazwa) kopia robocza trzyma osobno - w radio i byName; Pt() ich nie siega. */const Tn_NAZWY=["sgaBirthSex","sgaBirthSource","thyCancerMode"];function Tn_czysc(e){try{const t=e&&e._vildaPersist;if(!t||typeof t!="object")return;["radio","byName"].forEach(function(a){const o=t[a];o&&typeof o=="object"&&Tn_NAZWY.forEach(function(n){Object.prototype.hasOwnProperty.call(o,n)&&delete o[n]})})}catch{}}/* P-SESJA-OBCA (2026-09-30): wspolny stan (sharedUserData) niesie tez imie i nazwisko, date urodzenia i pola wizyty (wiek, masa, wzrost), ktore userData.js i odtworzenie po F5 wpisuja do formularza. Wczytanie rekordu bez „Wyczysc” zostawialo je przy poprzedniej osobie: pola wizyty sa po wczytaniu puste (wybor „Odtworz zapis” / „Nowy pomiar”), a kopia robocza vilda_persist_runtime.js, pobrana zaraz po czyszczeniu, zapisywala je z powrotem po swiezym zapisie nowego pacjenta. Po F5 puste pola dostawaly wiek i mase poprzedniego, niezapisanego pacjenta. Te klucze nalezaly do poprzedniej osoby - wczytanie wypelnia je z rekordu i formularza na nowo. */const Gt_POLA_TOZSAMOSCI=["name","fullName","lastName","firstName","advName","basicGrowthName","dobInput","age","ageMonths","weight","height","sex","tannerStage"],Gt_KLUCZE_TOZSAMOSCI=["name","fullName","nameLocked","age","ageMonths","weight","height","sex","sexLocked","tannerStage","waistCm","hipCm"];function Gt_czyscTozsamosc(e){try{if(!e||typeof e!="object")return;Pt(e,freeGrowth()?Gt_POLA_TOZSAMOSCI:Gt_POLA_TOZSAMOSCI.filter(key=>key!=="basicGrowthName")),Gt_KLUCZE_TOZSAMOSCI.forEach(function(t){Object.prototype.hasOwnProperty.call(e,t)&&delete e[t]})}catch{}}/* P-POWLOKA-OBCY (2026-10-06): globals stanu wspolnego (pokarmy, spozycie, kcal, pomiary, punkty GH, wczytany rekord, kontekst wieku kostnego) przezywaly wczytanie innego pacjenta w ramce, ktora tych sekcji nie ma (DocPro nie ma pokarmow ani spozycia). Swiezy Start odtwarzal je przy starcie i dopisywal do nowego pacjenta. Wczytanie czysci je razem z polami; panel wczytujacy uzupelnia te, ktore ma, reszta przychodzi z migawki wczytanego pacjenta. */const Gq5_GLOBALS=["foodRows","intakeRowsUI","intakeHistory","intakeEstimatedKcalPerDay","basicGrowthData","advancedGrowthData","advancedGrowthRowsUI","ghTherapyPoints","loadedComparisonData","hasUserModifiedAfterLoad","boneAgeContext","wybranePal","wybranaDieta","strategiaWizyty"];function Gq5g(e){try{const t=e&&e._vildaPersist,a=t&&t.globals;if(!a||typeof a!="object")return;Gq5_GLOBALS.forEach(function(o){if(o==="basicGrowthData"&&!freeGrowth())return;Object.prototype.hasOwnProperty.call(a,o)&&delete a[o]})}catch{}}// SGA UI mirrors and the explicit Clear marker belong to one working visit.
// Accepted New/Restore uses the selected birth object/null, also without SGA DOM.
// Keep sibling UI preferences and do not touch ordinary session replay.
function clearIncomingSgaUiState(adapter){
  try{
    const authority=captureMainSessionWriteAuthority();
    if(!mainSessionWriteAuthorityCurrent(authority)||!adapter
      ||typeof adapter.readDocproUi!=="function"||typeof adapter.writeDocproUi!=="function")return false;
    const ui=adapter.readDocproUi(),modules=ui&&ui.moduleStates;
    if(!modules||typeof modules!=="object"||Array.isArray(modules)
      ||!["sgaBirth","sgaBirthUi"].some(key=>Object.prototype.hasOwnProperty.call(modules,key)))return false;
    const next=de(ui);delete next.moduleStates.sgaBirth;delete next.moduleStates.sgaBirthUi;
    if(!mainSessionWriteAuthorityCurrent(authority))return false;
    return adapter.writeDocproUi(next,{force:true})!==false;
  }catch(error){l("vilda_data_import_export:incoming-sga-ui",error);return false}
}
function sa(e){clearIncomingSgaUiState(e);vildaClearPendingDietRestore();Bdob0();/* P-SESJA-OBCA (2026-09-30): wczytanie rekordu (poza odtwarzaniem sesji) uzbraja jednorazowa kontrole tozsamosci przy najblizszym zapisie sesji glownej - patrz Gt_obcaSesja w saveMainSessionNow. */try{r.__vildaMainSessionPoWczytaniu=!0}catch{}try{kt()}catch(t){l("vilda_data_import_export:identityReset:fields",t)}try{Bt()}catch(t){l("vilda_data_import_export:identityReset:toggles",t)}try{const t=f("dietLevel");t&&(t.value="")}catch(t){l("vilda_data_import_export:identityReset:dietLevel",t)}try{xt()}catch(t){l("vilda_data_import_export:identityReset:module-globals",t)}try{r.advancedGrowthData={measurements:[]}}catch(t){l("vilda_data_import_export:identityReset:advancedGrowthData",t)}try{if(freeGrowth())r.basicGrowthData={measurements:[]}}catch(t){l("vilda_data_import_export:identityReset:basicGrowthData",t)}try{r.intakeHistory=[],r.intakeEstimatedKcalPerDay=null}catch(t){l("vilda_data_import_export:identityReset:intakeGlobals",t)}try{Tt()}catch(t){l("vilda_data_import_export:identityReset:dynamic-rows",t)}try{e&&typeof e.clearSteroidSession=="function"&&e.clearSteroidSession()}catch(t){l("vilda_data_import_export:identityReset:steroid-session",t)}try{r.vildaGhIgfPersistApi&&typeof r.vildaGhIgfPersistApi.resetState=="function"&&r.vildaGhIgfPersistApi.resetState({hideCards:!0})}catch(t){l("vilda_data_import_export:identityReset:gh-igf",t)}try{r.vildaSgaBirthPersistApi&&typeof r.vildaSgaBirthPersistApi.resetState=="function"&&r.vildaSgaBirthPersistApi.resetState({hideCard:!0})}catch(t){l("vilda_data_import_export:identityReset:sga",t)}try{r.vildaKowdData=null}catch(t){l("vilda_data_import_export:identityReset:kowd-carry",t)}try{r.vildaPubertyData=null;r.VildaPubertyAssessmentState&&r.VildaPubertyAssessmentState.clear()}catch(t){l("vilda_data_import_export:identityReset:puberty-carry",t)}try{r.vildaBirthData=null}catch(t){l("vilda_data_import_export:identityReset:birth-carry",t)}try{e&&typeof e.updateShared=="function"&&(e.updateShared(function(a){Pt(a,na),Tn_czysc(a),Gt_czyscTozsamosc(a),Gq5g(a)},{force:!0}),typeof r.__vildaPersistInvalidatePendingRoot=="function"&&(function(){/* P-SESJA-OBCA (2026-09-30): bylo safeCall(...), funkcji, ktorej nie ma w tym module ani nigdzie indziej - ReferenceError polykal catch nizej, wiec kopia robocza vilda_persist_runtime.js (pobrana przy zdarzeniach czyszczenia pol, jeszcze z danymi poprzedniej osoby) nie byla uniewazniana i jej zapis wskrzeszal wyczyszczone klucze. */try{r.__vildaPersistInvalidatePendingRoot()}catch(t){l("vilda_data_import_export:identityReset:invalidate-pendingroot",t)}})())}catch(t){l("vilda_data_import_export:identityReset:shared-scrub",t)}return!0}/* Reject only the reserved protected clinical format family. Existing V1
 * JSON (including schemaVersion 2) keeps its current parse/apply semantics. */
function preflightPatientClinicalFormat(value) {
  if (!value || typeof value !== 'object') return;
  const descriptor = Object.getOwnPropertyDescriptor(value, 'format');
  const format = descriptor && Object.prototype.hasOwnProperty.call(descriptor, 'value') ? descriptor.value : null;
  if (typeof format !== 'string' || !format.trim().toLowerCase().startsWith('vilda-clinical-vault')) return;
  const protocol = r.VildaVaultProtocol;
  const selected = protocol && typeof protocol.classifyProtectedFormat === 'function' ? protocol.classifyProtectedFormat(format) : null;
  const error = new Error('Ten format chronionych danych pacjentów wymaga nowszej obsługi. Oryginał pozostaje bez zmian.');
  error.code = selected && selected.code || 'CLINICAL_PROTOCOL_UNSUPPORTED';
  throw error;
}
// Basic hydration reads the source accepted by this operation. An earlier
// synchronous notification must not replace that source with an empty DOM model.
function basicHistoryRestoreOptions(payload,options){
  const section=payload&&payload.growthBasic;
  if(payload&&Object.prototype.hasOwnProperty.call(payload,"growthBasic")&&section===null)
    return Object.assign({},options||{},{data:null});
  if(section&&typeof section==="object"&&Object.prototype.hasOwnProperty.call(section,"data"))
    return Object.assign({},options||{},{data:de(section.data)});
  return options;
}
// Source presence is intent; source values remain in the existing hydrators.
// The app keeps independent explicit histories separate during passive replay.
function advancedHistoryRestoreOptions(owner){
  const options={skipRecalc:true,skipPairing:true};
  const state=r.vildaCurrentGrowthHistoryRestore?.();
  // A second pass must recreate a missing PRO table from this visit's
  // intake history. The calculation left by the first pass has no row links.
  if(owner&&state?.token===owner.token&&state.presence.intake&&!state.presence.advanced&&r.VildaGrowthMode?.pro()){
    options.advancedGrowthData={measurements:[]};
  }
  return options;
}
function beginGrowthHistoryRestore(payload,sessionRestore){
  try{
    rememberVisitGrowth(payload);
    const begin=r.vildaBeginGrowthHistoryRestore,commit=r.vildaCommitGrowthHistoryRestore;
    if(typeof begin!=="function"||typeof commit!=="function")return null;
    if(payload===null){begin(null);return null}
    const authority=captureMainSessionWriteAuthority();
    // A hidden Start replays the session draft without the right to write. Both of its
    // histories are still registered, in this document only. Otherwise pairing by position
    // would copy the rows of one table to the other.
    const passive=!authority&&sessionRestore===true&&!mainSessionPanelIsStale();
    if(!passive&&!mainSessionWriteAuthorityCurrent(authority))return null;
    const own=(object,key)=>!!object&&Object.prototype.hasOwnProperty.call(object,key);
    const present=(name,key)=>own(payload,name)&&(payload[name]===null
      ||typeof payload[name]!=="object"||Array.isArray(payload[name])||own(payload[name],key));
    // Without intake measurements in the draft, the hidden Start keeps its working copy of the
    // growth table. An empty intake table there would block the save of the visit in DocPro.
    const intake=present("intake","history")&&(!passive||payload.intake?.history?.length>0);
    const token=begin({advanced:present("advanced","data"),intake:intake,basic:freeGrowth()&&present("growthBasic","data")});
const owner=token?{token:token,commit:commit,authority:authority,passive:passive}:null;
    const load=activeAcceptedPatientLoad,adopt=r.vildaAdoptGrowthHistoryAcceptedLoadScope;
    if(owner&&load&&load.phase==="applying"&&load.payload===payload&&typeof adopt==="function"
      &&acceptedPatientLoadContextCurrent(load,true)){
      owner.adopt=adopt;load.growthRestoreOwner=owner;
    }
    return owner;
  }catch(error){l("vilda_data_import_export:history-restore-begin",error);return null}
}
// The exact accepted operation publishes its known target after hydration.
// Carry only its own history token across that publication; an unrelated PID
// event, later load or key transition cannot resume the old async finalizer.
function continueAcceptedGrowthHistoryRestore(load){
  const owner=load&&load.growthRestoreOwner;
  if(!owner)return true;
  try{
    if(!acceptedPatientLoadContextCurrent(load,true)||r.vildaAdoptGrowthHistoryAcceptedLoadScope!==owner.adopt
      ||owner.adopt(owner.token,load.target)!==true||!acceptedPatientLoadContextCurrent(load,true))return false;
    const authority=captureMainSessionWriteAuthority();
    if(!mainSessionWriteAuthorityCurrent(authority)||!acceptedPatientLoadContextCurrent(load,true))return false;
    owner.authority=authority;return true;
  }catch(error){l("vilda_data_import_export:history-accepted-load-continuation",error);return false}
}
function commitGrowthHistoryRestore(owner){
  if(!owner)return true;
  try{
    // A passive replay ends as before, also when a newer restore has replaced its histories.
    if(owner.passive){owner.commit(owner.token);return true}
    if(r.vildaCommitGrowthHistoryRestore!==owner.commit||!mainSessionWriteAuthorityCurrent(owner.authority))return false;
    return owner.commit(owner.token)===true&&mainSessionWriteAuthorityCurrent(owner.authority);
  }catch(error){l("vilda_data_import_export:history-restore-commit",error);return false}
}
function Ft(e,t){preflightPatientClinicalFormat(e);
  if(growthPending())return false;
  const fileLoad=e&&typeof e==="object"?nativeJsonFileLoads.get(e):null;
  if(fileLoad){
    nativeJsonFileLoads.delete(e);
    if(!jsonFileLoadScopeCurrent(fileLoad.scope))return false;
  }
  const fileVisit=fileLoad&&r.VildaVisitContext?r.VildaVisitContext.forImportedFile(e,fileLoad.target):null;
  const explicit=!!(e&&typeof e==="object"&&!(t&&t.isSessionRestore===true));
  const accepted=explicit&&activeAcceptedPatientLoad&&activeAcceptedPatientLoad.payload===e?activeAcceptedPatientLoad:null;
  if(accepted&&!isAcceptedPatientLoadCurrent(accepted.token))return false;
  let superseded=false;
  if(explicit){
    superseded=!!pendingAuthMainSession;
    cancelPendingMainSessionRestore();
    superseded=cancelMainSessionRestoreFinalizer()||superseded;
  }
  const restoreOwner=t&&t.isSessionRestore===true?mainSessionRestoreOwner:null;
  const nextApplySequence=vildaApplyLoadedDataSequence+1;
  if(fileVisit&&explicit&&fileLoad.target===fileLoad.scope.patientId)e.visit=fileVisit;
  let result;
  try{
    e=currentClcrForSessionRestore(activeGrowthPayload(e),t);
    const html=r.VildaHtml;
    result=t&&t.isSessionRestore===true&&html&&typeof html.withResultRefreshBatch==="function"
      ?html.withResultRefreshBatch(function(){return applyLoadedDataImmediately(e,t)})
      :applyLoadedDataImmediately(e,t);
    // Only the actual source accepted by this operation can prove carry.
    // A newer renal draft or legacy normalization may replace the raw carrier.
    if(result===true&&restoreOwner&&mainSessionRestoreOwner===restoreOwner)
      restoreOwner.nativeAppliedPayloadJSON=JSON.stringify(e);
  }catch(error){
    if(superseded&&!mainSessionRestoreOwner&&!pendingAuthMainSession)
      settleInitialMainSessionRestore(false,"superseded-load-failed");
    throw error;
  }
  if(accepted&&result===true&&acceptedPatientLoadContextCurrent(accepted,true)){
    restoreExplicitNameParts(e,true);
    accepted.nativeApplied=true;accepted.source=normalizeIncomingMainSessionHistory(de(e),true);
    accepted.writeOptions=accepted.writeOptions||t;
  }
  if(result===true&&explicit){
    if(vildaApplyLoadedDataSequence===nextApplySequence){
      anonymousFile=null;
      if(fileLoad && fileLoad.scope.unlocked && !fileLoad.scope.patientId && !fileLoad.scope.fallbackPatientId && !fileLoad.target){
        const scope=captureSaveReceiptScope(r.VildaVault,nextApplySequence);
        if(scope && saveReceiptScopeCurrent(scope))anonymousFile={scope,source:r.lastLoadedData};
      }
      homeFileRestorePresentation(!!fileLoad);
    }
    settleInitialMainSessionRestore(true,"superseded-load");
  }
  else if(superseded&&!mainSessionRestoreOwner&&!pendingAuthMainSession)
    settleInitialMainSessionRestore(false,"superseded-load-refused");
  return result;
}
// The canonical name control splits on whitespace. Restore the documented parts
// from the selected visit after that setter runs. A working session may also
// have one intentionally empty field (the collector omits its empty value).
function restoreExplicitNameParts(payload, savedVisit = false){
  const user=payload&&payload.user,name=f("name"),first=f("firstName"),last=f("lastName");
  if(!user||!name||!first||!last||typeof user.firstName!=="string"&&typeof user.lastName!=="string")return;
  const firstValue=typeof user.firstName==="string"?user.firstName.trim():"",
    lastValue=typeof user.lastName==="string"?user.lastName.trim():"";
  if(savedVisit&&(!firstValue||!lastValue))return;
  const normalize=value=>value.trim().replace(/\s+/g," ");
  const canonical=[lastValue,firstValue].filter(Boolean).join(" ");
  // A separately edited full name must not revive older carried parts. Saved
  // charts may display either order of the two recorded fields.
  if(typeof payload.name==="string"){
    const full=normalize(payload.name);
    if(full!==normalize(canonical)&&(!savedVisit||full!==normalize(firstValue+" "+lastValue)))return;
  }
  try{
    name.value=canonical;last.value=lastValue;first.value=firstValue;
    if(savedVisit&&typeof payload.name==="string"&&normalize(payload.name)!==normalize(canonical)){
      // Render the same label in the growth forms before the load captures a
      // baseline. Opening Analysis later synchronizes these same controls.
      for(const id of freeGrowth()?["advName","basicGrowthName"]:["advName"]){
        const mirror=f(id);
        if(mirror&&normalize(mirror.value)===normalize(payload.name))mirror.value=canonical;
      }
    }
  }
  catch(error){l("vilda_data_import_export:restore-explicit-name-parts",error)}
}
function applyLoadedDataImmediately(e,t){const a=t&&typeof t=="object"?t:{},o=r.document||null,n=typeof r.setTimeout=="function"?r.setTimeout.bind(r):function(v){return typeof v=="function"&&v(),0};if(!e||typeof e!="object")return!1;vildaResetIncomingDietRestore(e.plan);ownSaveBlankAgeWitness=null;const applySequence=++vildaApplyLoadedDataSequence;clearDiscardedClcrCarryOnSessionRestore(e,a);/* P-SWIEZE-WCZYTANIE (2026-10-05): kazde wczytanie pacjenta inne niz samo odtworzenie sesji (lista pacjentow, zamiar wczytania z innej strony, skok do punktu GH, plik, historia wersji) zamyka startowe odtworzenie sesji tej strony (Ke) - swiezo wczytany pacjent wygrywa z migawka sesji zapisana wczesniej. Odtworzenie startuje dopiero dwie klatki animacji po DOMContentLoaded (w karcie w tle duzo pozniej), wiec bez tej blokady potrafilo nalozyc migawke poprzedniego pacjenta na pacjenta wczytanego chwile wczesniej. Odswiezenie strony bez nowego wczytania (P-ODSWIEZENIE) i jawne vildaSession.restore() z powloki (Ke=!1) dzialaja jak dotad; po wczytaniu Gp_k nie blokuje juz zapisu sesji, wiec migawka nalezy do wczytanego pacjenta. Rejestr: docs/clinical/ALGORITHMS.md, P-SWIEZE-WCZYTANIE. */a.isSessionRestore!==!0&&(Ke=!0);try{r.__vildaLoadInFlightUntil=Date.now()+1200}catch{}try{et(e)}catch(c){l("vilda_data_import_export:applyLoadedData:k1v2-strip",c)}try{const c=e.user;if(c&&typeof c=="object"&&c.age==null&&c.ageMonths==null&&c.height==null&&c.weight==null&&c.dobISO){const v=ra(c.dobISO);v&&(c.age=v.years,c.ageMonths=v.months)}}catch(c){l("vilda_data_import_export:applyLoadedData:dob-age",c)}const i=A(a,"syncSharedUserDataFromLoadedData","syncSharedUserDataFromLoadedData")||Xe,s=A(a,"macroPracticeResolveFoodAliasKey","macroPracticeResolveFoodAliasKey")||function(v){return v},d=A(a,"addFoodRow","addFoodRow"),p=A(a,"updateSaveBtnVisibility","updateSaveBtnVisibility")||function(){},h=A(a,"debouncedUpdate","debouncedUpdate"),S=A(a,"showLoadDataMessage","showLoadDataMessage")||function(){},g=A(a,"showRestoreButton","showRestoreButton"),M=A(a,"withHistoryRestoreGuards","withHistoryRestoreGuards")||Ze,B=A(a,"rehydrateAdvancedFromState","vildaRehydrateAdvancedFromState")||Ne,F=A(a,"rehydrateIntakeFromState","vildaRehydrateIntakeFromState")||je,I=A(a,"getVildaPersistenceAdapter","getVildaPersistenceAdapter")||Z||ue,C=A(a,"writeGhTherapyPointsToModuleStorage","writeGhTherapyPointsToModuleStorage"),_=A(a,"clearGhTherapyPointsModuleStorage","clearGhTherapyPointsModuleStorage"),D=a.isSessionRestore?null:A(a,"renderPrevSummary","__renderPrevSummary"),G=a.isSessionRestore?null:A(a,"renderPrevClcrSummary","__renderPrevClcrSummary"),H=A(a,"pickLastMeasurement","__pickLastMeasurement"),u=A(a,"setAutoScrollDisabled","setAutoScrollDisabled"),V=A(a,"closeMenuTooltip","closeMenuTooltip"),Q=A(a,"applyResultsModeRestoreState","applyResultsModeRestoreState")||De,te=A(a,"applyDataSourceRestoreState","applyDataSourceRestoreState")||Ie,x=function(v,w,T,z){if(typeof w=="function")try{return w.apply(r,Array.isArray(T)?T:[])}catch(q){l("vilda_data_import_export:applyLoadedData:"+v,q,z||{});return}},W=function(v){try{return JSON.parse(JSON.stringify(v))}catch(w){return l("vilda_data_import_export:applyLoadedData:clone",w),v}},ie=function(v){const w=String(v??"").trim();return w?/^(f|k)/i.test(w)||/female|kobiet|dziewcz/i.test(w)?"F":"M":""},y=function(v,w){if(!(!v||typeof v.dispatchEvent!="function"))try{let T=null;typeof r.Event=="function"?T=new r.Event(w,{bubbles:!0}):o&&typeof o.createEvent=="function"&&(T=o.createEvent("Event"),T.initEvent(w,!0,!0)),T&&v.dispatchEvent(T)}catch(T){l("vilda_data_import_export:applyLoadedData:dispatch-"+w,T,{elementId:v&&v.id})}},R=function(v,w,T){const z=f(v);if(!z)return null;try{z.value=w==null?"":String(w)}catch(q){l("vilda_data_import_export:applyLoadedData:setField",q,Object.assign({id:v},T||{}))}return z},/* P-KLIRENS-WCZYTANIE (decyzja wlasciciela 2026-12-01): na stronie Klirensu rekord z sekcja clcr wczytuje sie jak na kazdej stronie - reset tozsamosci, dane i wiek pacjenta, nowy pomiar, kopia robocza, punkty terapii, kreator. Podgladem jest wylacznie ostatni wynik klirensu (Bkp): karta „Ostatni pomiar” i „Odtworz”. Jego stare wejscia nie wchodza do pol jako biezacy pomiar, a pola Klirensu czysci sie jak przy rekordzie bez klirensu. Dotad znacznik podgladu obejmowal cale wczytanie; m zostaje stala falszywa dla pozostalych sekcji. Rejestr: docs/clinical/ALGORITHMS.md, P-KLIRENS-WCZYTANIE. */Bkp=!!(f("clcrForm")&&e&&e.clcr&&typeof e.clcr=="object"&&a.clcrPreviewOnly!==!1&&!a.restoreInProgress&&!ve),m=!1;if(!m&&a.isSessionRestore!==!0)rememberIncomingMainSessionCarry(e,!f("dobInput"),true);if(a.isSessionRestore!==!0){const accepted=beginAcceptedPatientLoadApply(e);if(accepted===false)return!1;if(!m&&!accepted)try{const Gq5v=r.VildaPanelPacjent;Gq5v&&typeof Gq5v.wczytanie=="function"&&Gq5v.wczytanie()}catch{}}if(!m&&a.isSessionRestore!==!0)try{const c=I?x("get-persistence-identity-reset",I,[]):ue();sa(c)}catch(c){l("vilda_data_import_export:applyLoadedData:identity-reset",c)}if(!m&&r.VildaVisitContext){
  r.VildaVisitContext.load(e);
  restoreVisitGhCalculation(e,a.isSessionRestore===true);
}const growthRestoreOwner=!m?beginGrowthHistoryRestore(e,a.isSessionRestore===true):null;if(!m){try{Array.isArray(e.ghTherapyPoints)?(r.ghTherapyPoints=W(e.ghTherapyPoints),C&&x("write-gh-points",C,[e.ghTherapyPoints])):(r.ghTherapyPoints=[],_&&x("clear-gh-points",_,[]))}catch(c){l("vilda_data_import_export:applyLoadedData:gh-points",c);try{r.ghTherapyPoints=[]}catch(v){l("vilda_data_import_export:applyLoadedData:gh-points-reset",v)}_&&x("clear-gh-points-after-error",_,[])}typeof r.refreshGHTherapyMonitor=="function"&&x("refresh-gh-monitor",r.refreshGHTherapyMonitor,[]),Bf2(e,{sessionRestore:a.isSessionRestore===true}),Bk1(e),Bq0(e)}/* P-POWLOKA-OBCY (2026-10-06): odtworzenie sesji (F5, panel powloki przeladowany po zmianie pacjenta w innej ramce, powrot do panelu) przywraca punkty leczenia otylosci i bisfosfonianow z migawki, gdy ta je niesie. Dotad pomijane, wiec panel odtworzony z migawki mial pusta liste, a "Zapisz" kasowalo punkty pacjenta (kolektor bierze je z pamieci panelu). Migawka nalezy do pacjenta karty: nieaktualny panel nie zapisuje stanu karty (adapter, Gp5). Rejestr: docs/clinical/ALGORITHMS.md, P-POWLOKA-OBCY. */if(!m&&(a.isSessionRestore!==!0||Array.isArray(e.obesityTherapyPoints))){try{const c=Array.isArray(e.obesityTherapyPoints)?W(e.obesityTherapyPoints):[];if(typeof r.obesityTherapyMonitorSetPoints=="function")x("set-obesity-points",r.obesityTherapyMonitorSetPoints,[c]);else{r.obesityTherapyPoints=c;try{const v=I?I():null;v&&typeof v.writeModuleJSON=="function"&&v.writeModuleJSON("OBESITY_THERAPY_POINTS",c,{force:!0})}catch(v){l("vilda_data_import_export:applyLoadedData:obesity-points-persist",v)}}}catch(c){l("vilda_data_import_export:applyLoadedData:obesity-points",c);try{r.obesityTherapyPoints=[]}catch(v){l("vilda_data_import_export:applyLoadedData:obesity-points-reset",v)}}typeof r.refreshObesityMonitor=="function"&&x("refresh-obesity-monitor",r.refreshObesityMonitor,[])}if(!m&&(a.isSessionRestore!==!0||Array.isArray(e.bisphosTherapyPoints))){try{const c=Array.isArray(e.bisphosTherapyPoints)?W(e.bisphosTherapyPoints):[];if(typeof r.bisphosTherapyMonitorSetPoints=="function")x("set-bisphos-points",r.bisphosTherapyMonitorSetPoints,[c]);else{r.bisphosTherapyPoints=c;try{const v=I?I():null;v&&typeof v.writeModuleJSON=="function"&&v.writeModuleJSON("BISPHOS_THERAPY_POINTS",c,{force:!0})}catch(v){l("vilda_data_import_export:applyLoadedData:bisphos-points-persist",v)}}}catch(c){l("vilda_data_import_export:applyLoadedData:bisphos-points",c);try{r.bisphosTherapyPoints=[]}catch(v){l("vilda_data_import_export:applyLoadedData:bisphos-points-reset",v)}}typeof r.refreshBisphosMonitor=="function"&&x("refresh-bisphos-monitor",r.refreshBisphosMonitor,[])}/* P-KREATOR-WSPOLNE: pelne wczytanie, takze sesji, nalezy do wskazanego pacjenta. Starszy rekord bez chartCreator nie dziedziczy adnotacji poprzedniej osoby; sam podglad klirensu nie przejmuje stanu pacjenta. */if(!m)try{r.chartCreatorData=e.chartCreator&&typeof e.chartCreator=="object"?W(e.chartCreator)||e.chartCreator:{}}catch(c){l("vilda_data_import_export:applyLoadedData:chart-creator",c)}const L=(e.name||"").trim();if(!m&&L)["name","advName",...(freeGrowth()?["basicGrowthName"]:[]),"fullName"].forEach(function(v){const w=f(v);if(w){try{w.value=L}catch(T){l("vilda_data_import_export:applyLoadedData:name-value",T,{id:v})}try{w.disabled=!0}catch(T){l("vilda_data_import_export:applyLoadedData:name-disabled",T,{id:v})}(v==="advName"||v==="basicGrowthName")&&y(w,"input")}});if(!m&&a.isSessionRestore===true)restoreExplicitNameParts(e);if(!m&&e.user&&(e.user.sex||hasExplicitUnspecifiedSex(e.user))&&f("sex")){const c=f("sex"),v=hasExplicitUnspecifiedSex(e.user)?"":ie(e.user.sex)||"M";try{c.value=v}catch(w){l("vilda_data_import_export:applyLoadedData:sex-value",w)}try{(a.isSessionRestore!==!0||!!mainSessionPatientId()||!!Gt_tozsamosc(e))&&(c.disabled=!!v)}catch(w){l("vilda_data_import_export:applyLoadedData:sex-disabled",w)}y(c,"change")}if(!m&&e.user&&typeof e.user=="object"&&f("tannerStage")){const c=f("tannerStage"),v=e.user.tannerStage!=null&&e.user.tannerStage!==""?String(e.user.tannerStage):"";try{c.value=v}catch(w){l("vilda_data_import_export:applyLoadedData:tanner-value",w)}y(c,"change")}
// GROWTH-PUB-UI. Panel „Dojrzewanie plciowe" jest jedynym miejscem wpisu, wiec przy
// wczytaniu rekordu odtwarzamy tu komplet: etap (wyzej) oraz fakty trwale z sekcji
// `puberty`. Odslanianie panelu wolamy PO nich, zeby zobaczylo wpisane wartosci.
if(!m){var Bq2=e&&typeof e.puberty=="object"&&e.puberty?e.puberty:null;[["pubertyOnsetAge",Bq2?Bq2.onsetAgeYears:null,"input"],["pubertyMenarcheAge",Bq2?Bq2.menarcheAgeYears:null,"input"],["pubertyMenarcheHeight",Bq2?Bq2.heightAtMenarcheCm:null,"input"],["pubertyMenarcheBoneAge",Bq2?Bq2.boneAgeAtMenarcheYears:null,"input"],["pubertyGnrhaStatus",Bq2?Bq2.gnrhaStatus:null,"change"],["pubertyGnrhaStartAge",Bq2?Bq2.gnrhaStartAgeYears:null,"input"],["pubertyGnrhaStopAge",Bq2?Bq2.gnrhaStopAgeYears:null,"input"],["pubertyCdgp",Bq2?Bq2.cdgpDeclared:null,"change"]].forEach(function(Bq3){var Bq4=R(Bq3[0],Bq3[1]==null?"":Bq3[1]);Bq4&&y(Bq4,Bq3[2])});typeof r.updateTannerVisibility=="function"&&x("update-tanner-visibility",r.updateTannerVisibility,[])}if(!m&&!f("tannerStage")&&typeof r.updateTannerVisibility=="function")x("update-tanner-visibility",r.updateTannerVisibility,[]);if(m||x("sync-shared-user-data",i,[e,L,a]),!m&&e.advanced&&([["advMotherHeight",e.advanced.motherHeight,"input"],["advFatherHeight",e.advanced.fatherHeight,"input"],["advBoneAge",e.advanced.boneAgeYears,"input"],["advTesticularVolume",e.advanced.testicularVolume,"change"],["advFamilyDelayedPuberty",e.advanced.familyDelayedPuberty,"change"],["advGrowthExclusion",e.advanced.growthExclusion,"change"]].forEach(function(v){const w=v[0],T=v[1],z=v[2];if(T==null)return;const q=R(w,T);q&&y(q,z)}),e.advanced.data)){try{r.advancedGrowthData=W(e.advanced.data)}catch(c){l("vilda_data_import_export:applyLoadedData:advanced-data",c),r.advancedGrowthData=e.advanced.data}try{r.advancedGrowthData&&typeof r.advancedGrowthData=="object"&&(r.advancedGrowthData.measurements=be(r.advancedGrowthData.measurements))}catch(c){l("vilda_data_import_export:applyLoadedData:sanitize-advanced-measurements",c)}}if(!m&&freeGrowth()&&e.growthBasic){if(e.growthBasic.data)try{r.basicGrowthData=W(e.growthBasic.data)}catch(c){l("vilda_data_import_export:applyLoadedData:growth-basic-data",c),r.basicGrowthData=e.growthBasic.data}else try{r.basicGrowthData={measurements:[]}}catch(c){l("vilda_data_import_export:applyLoadedData:growth-basic-reset",c)}if(f("basicGrowthName")&&e.growthBasic.name!=null)R("basicGrowthName",e.growthBasic.name)}if(!m&&(!a.isSessionRestore||Bwczytany0()))try{M(function(){try{typeof B=="function"&&B(advancedHistoryRestoreOptions(growthRestoreOwner))}catch(v){l("vilda_data_import_export:applyLoadedData:rehydrate-advanced",v)}try{freeGrowth()&&typeof r.vildaRehydrateBasicGrowthFromState=="function"&&r.vildaRehydrateBasicGrowthFromState(basicHistoryRestoreOptions(e,{skipRecalc:!0}))}catch(v){l("vilda_data_import_export:applyLoadedData:rehydrate-basic",v)}})}catch(c){l("vilda_data_import_export:applyLoadedData:rebuild-history-tables",c)}if(!m&&e.intake){if(f("intakePal")&&e.intake.pal&&R("intakePal",e.intake.pal),Array.isArray(e.intake.history))try{r.intakeHistory=ce(e.intake.history)}catch(c){l("vilda_data_import_export:applyLoadedData:intake-history",c),r.intakeHistory=ce(e.intake.history||[])}typeof e.intake.estKcalPerDay=="number"&&(r.intakeEstimatedKcalPerDay=e.intake.estKcalPerDay)}let foodRowsChanged=false;if(!m)try{foodRowsChanged=clearCatalogueFoodRowsForRestore(e.foods);foodRowsChanged=restoreCatalogueFoodRows(e.foods,Oe().foods||{},s,d)||foodRowsChanged;foodRowsChanged=restoreCustomFoodRows(e.foods?.custom)||foodRowsChanged}catch(c){l("vilda_data_import_export:applyLoadedData:foods",c)}if(!m&&e.user){const c=e.user;a.isSessionRestore?(function(){/* P-ODSWIEZENIE, czesc 2: odswiezenie strony to NIE nowa wizyta — pola wracaja takie, jakie byly */[["age","age"],["ageMonths","ageMonths"],["weight","weight"],["height","height"],["waistCm","waist"],["hipCm","hip"]].forEach(function(Bs0){var Bs1=c[Bs0[1]];Object.prototype.hasOwnProperty.call(c,Bs0[1])&&R(Bs0[0],Bs1==null?"":Bs1)});try{var Bs2=r.VildaDobAge,Bs3=typeof c.dobISO=="string"&&c.dobISO?c.dobISO:null;if(Bs2&&typeof Bs2.setFromSession=="function"&&Bs3){var Bs4=!!(r.lastLoadedData&&r.lastLoadedData.user&&r.lastLoadedData.user.dobISO===Bs3);Bs2.setFromSession(Bs3,{zRekordu:Bs4})}else if(Bs2&&!Bs3&&c.ageWeeks!=null&&typeof Bs2.setWeeksFromRecord=="function")Bs2.setWeeksFromRecord(c.ageWeeks)}catch(Bs5){l("vilda_data_import_export:applyLoadedData:sesja-dob",Bs5)}typeof h=="function"&&x("session-recalc",h,[])})():(c.age!=null&&c.age>18?["age","ageMonths","weight","advBoneAge"]:["age","ageMonths","weight","height","advBoneAge"]).forEach(function(T){Bk0(T,e)&&R(T,"")&&Bkf5_pusty(I,T)}),["advTesticularVolume","advFamilyDelayedPuberty","advGrowthExclusion"].forEach(function(T){Bk0(T,e)&&R(T,"")}),c.age!=null&&c.age>18&&f("height")&&R("height",c.height!=null?c.height:"")}
    if(!m&&a.isSessionRestore!==true)completeNativeCurrentVisitAge(e);
    if(!m&&a.isSessionRestore===true)restoreMainSessionClinicalFields(e);
    if (!m) try {
      if (r.VildaBoneAge && typeof r.VildaBoneAge.load === "function")
        r.VildaBoneAge.load(e, { restore: a.isSessionRestore === true });
    } catch (BaError) { l("vilda_data_import_export:applyLoadedData:bone-age", BaError); }
    // P-POKWITANIE-KONTRAKT: replacing the form also replaces an absent assessment.
    if (!m && r.VildaPubertyAssessmentState)
      r.VildaPubertyAssessmentState.load(e, { restore: a.isSessionRestore === true });
    if(!m)if(u)x("set-autoscroll-disabled",u,[!0]);else try{r.autoScrollDisabled=!0}catch(c){l("vilda_data_import_export:applyLoadedData:auto-scroll-global",c)}if(!m)try{e&&e.zscore&&(e.zscore.resultsMode!=null&&x("apply-results-mode-restore",Q,[!!e.zscore.resultsMode,a]),e.zscore.dataSource&&x("apply-data-source-restore",te,[e.zscore.dataSource,a]))}catch(c){l("vilda_data_import_export:applyLoadedData:zscore-restore",c)}if(!m&&e.plan&&(f("palFactor")&&e.plan.palFactor&&(R("palFactor",String(e.plan.palFactor)),/* P-PAL-ZAPIS: dotad zawsze __vildaPlanPalTouched=!0 */vildaPalPoWczytaniu(f("palFactor"),e.plan)),f("dietLevel")&&e.plan.dietLevel&&R("dietLevel",e.plan.dietLevel),/* P-DIETA-AUDYT2 A1: dieta z zapisu zostaje tylko jako wybor lekarza (znacznik); zapis bez znacznika = wartosc domyslna, przeliczana */vildaDietaPoWczytaniu(e.plan)),!m&&(a.isSessionRestore!==!0||e.plan)&&restoreStrategy(a.isSessionRestore===!0?e.plan:null),/* P-CEL-WLASNY-ZAPIS: zwykle wczytanie zaczyna wizyte bez celu - cel wraca dopiero z „Odtworz zapis” (restoreLoadedState). Odtworzenia sesji (F5, powloka) nie ruszaja pola: wraca z autozapisu formularza jak dotad. */!m&&a.isSessionRestore!==!0&&vildaCelWlasnyPoWczytaniu(null),!m&&a.isSessionRestore!==!0)try{const c=I?x("get-persistence-clcr-reset",I,[]):ue(),v=activeAcceptedPatientLoad?.renalSwitch?.previous??c?.readClcrSession?.({fieldsOnly:true}),w=ia(v);w.length&&c&&typeof c.updateShared=="function"&&(c.updateShared(function(z){Pt(z,w)},{force:!0}),typeof r.__vildaPersistInvalidatePendingRoot=="function"&&x("invalidate-pendingroot-after-clcr-scrub",r.__vildaPersistInvalidatePendingRoot,[])),!Bkp&&e.clcr&&typeof e.clcr=="object"||(c&&typeof c.clearClcrSession=="function"&&c.clearClcrSession(),typeof r.clcrClearVersionValueVault=="function"&&x("clcr-clear-version-vault-on-load",r.clcrClearVersionValueVault,[]),typeof r.__vildaClcrRehydrate=="function"&&x("clcr-rehydrate-after-identity-change",r.__vildaClcrRehydrate,[]))}catch(c){l("vilda_data_import_export:applyLoadedData:clcr-identity-reset",c)}if(!Bkp&&e.clcr&&typeof e.clcr=="object"){try{const c=I?x("get-persistence",I,[]):ue();
      const handoff=activeAcceptedPatientLoad?.renalSwitch;
      if(handoff&&activeAcceptedPatientLoad.payload===e)handoff.next=de(e.clcr);
      else if(c&&typeof c.writeClcrSession=="function")x("write-clcr-session",c.writeClcrSession.bind(c),[e.clcr]);
    }catch(c){l("vilda_data_import_export:applyLoadedData:clcr-persistence",c)}try{let c=!1;const v=r.VildaClcrSessionRuntime;if(v&&typeof v.restoreFromSession=="function"?(x("clcr-apply-import-runtime",v.restoreFromSession,[e.clcr,{source:"json-import-apply",update:!0,hideLoadedSummary:!1,hideRestoreButton:!1,dispatchEvents:!1,workingPerson:workingPersonForClcr(e,a)}]),c=!0):typeof r.applyClcrSessionSnapshot=="function"&&(x("clcr-apply-import-runtime",r.applyClcrSessionSnapshot,[e.clcr,{source:"json-import-apply",update:!0,hideLoadedSummary:!1,hideRestoreButton:!1,dispatchEvents:!1,workingPerson:workingPersonForClcr(e,a)}]),c=!0),!c){const w=f("clcrForm");if(w&&e.clcr.inputs&&typeof e.clcr.inputs=="object"){const T=e.clcr.currentVersion||e.clcr.inputs.currentVersion||e.clcr.calculatorVersion||"";T&&typeof r.setVersion=="function"&&x("clcr-set-version-after-import",r.setVersion,[T]),Object.keys(e.clcr.inputs).forEach(function(q){if(q==="currentVersion")return;const X=f(q)||(w.elements&&typeof w.elements.namedItem=="function"?w.elements.namedItem(q):null);if(!X)return;const ne=e.clcr.inputs[q],se=(X.type||"").toLowerCase();se==="checkbox"||se==="radio"?X.checked=!!ne:X.value=ne==null?"":String(ne)}),typeof r.clcrUpdate=="function"?x("clcr-update-after-import",r.clcrUpdate,[]):typeof r.update=="function"&&x("clcr-update-after-import",r.update,[])}}}catch(c){l("vilda_data_import_export:applyLoadedData:clcr-ui",c)}}if(m||(x("suspend-pairing-until-gh-import",Ggh_a,["applyLoadedData"]),x("with-history-restore-guards",M,[function(){x("rehydrate-advanced-from-state",B,[]),freeGrowth()&&typeof r.vildaRehydrateBasicGrowthFromState=="function"&&x("rehydrate-basic-from-state",r.vildaRehydrateBasicGrowthFromState,[basicHistoryRestoreOptions(e)]),x("rehydrate-intake-from-state",F,[e&&e.intake&&e.intake.pal||null,
// Only an explicit supported carrier in this main session overrides the global.
a.isSessionRestore===true?sessionIntakeRestoreOptions(e):void 0]),freeGrowth()&&e.growthBasic&&e.growthBasic.name!=null&&y(f("basicGrowthName"),"input")}])),!m&&typeof r.vildaPersistScheduleSave=="function")try{n(function(){x("persist-schedule-save",r.vildaPersistScheduleSave,[])},950)}catch(c){l("vilda_data_import_export:applyLoadedData:persist-schedule-timeout",c)}const b=f("loadDataBtn");if(b)try{b.disabled=!0,b.setAttribute("disabled","")}catch(c){l("vilda_data_import_export:applyLoadedData:disable-load-button",c)}/* Odtworzenie samych ustawien widoku nie oznacza wczytania pacjenta. */let U=!1;try{const c=e&&e.user||{},v=e&&e.advanced&&e.advanced.data&&Array.isArray(e.advanced.data.measurements)?e.advanced.data.measurements.length:0,w=freeGrowth()&&e&&e.growthBasic&&e.growthBasic.data&&Array.isArray(e.growthBasic.data.measurements)?e.growthBasic.data.measurements.length:0;U=c.height==null&&c.weight==null&&v===0&&w===0&&(a.isSessionRestore!==!0||!!mainSessionPatientId()||!!Gt_tozsamosc(e))}catch{U=!1}x("show-load-data-message",S,[{noMeasurement:U}]),x("food-summary",refreshRestoredFoodSummary,[foodRowsChanged]),!m&&h&&x("debounced-update",h,[]),x("update-save-button-visibility",p,[]),x("render-prev-summary",D,[e]),x("render-prev-clcr-summary",G,[e]);try{const c=f("prevClcrPlaceholder");c&&(c.style.display="none")}catch(c){l("vilda_data_import_export:applyLoadedData:hide-prev-clcr-placeholder",c)}if(!a.isSessionRestore)try{r.prevMeasurementInfo=H?H(e):null}catch(c){l("vilda_data_import_export:applyLoadedData:prev-measurement-info",c),r.prevMeasurementInfo=null}if(typeof r.updatePrevSummaryDiff=="function"&&x("update-prev-summary-diff",r.updatePrevSummaryDiff,[]),!m)try{["sex","heartRate","hrTemperature","hrPopulation","bpSystolic","bpDiastolic","adultHeartRate","adultBpSystolic","adultBpDiastolic","adultBpGuidelineToggle","adultHrAthlete","adultHrAthleteNo","adultHrBetaBlocker","adultHrBetaBlockerNo","respiratoryRateInput","respTemperature","respState","respPopulation","headCircumference","chestCircumference","headCircumDS"].forEach(function(v){const w=f(v);w&&(y(w,"input"),y(w,"change"))})}catch(c){l("vilda_data_import_export:applyLoadedData:dispatch-module-fields",c)}try{const c=f("navToggle");c&&(c.checked=!1),V&&x("close-menu-tooltip",V,[])}catch(c){l("vilda_data_import_export:applyLoadedData:collapse-menu",c)}try{a.isSessionRestore||(r.lastLoadedData=W(e),r.hasUserModifiedAfterLoad=!1)}catch(c){l("vilda_data_import_export:applyLoadedData:last-loaded-data",c);try{a.isSessionRestore||(r.lastLoadedData=e)}catch(v){l("vilda_data_import_export:applyLoadedData:last-loaded-data-fallback",v)}}if(!m){Gp_b();try{typeof r.vildaPersistFlushNow=="function"&&r.vildaPersistFlushNow({force:!0})}catch(c){l("vilda_data_import_export:applyLoadedData:persist-flush",c)}if(Gp_a(a),a.isSessionRestore!==!0&&tt(),a.isSessionRestore!==!0)try{n(function(){try{typeof r.CustomEvent=="function"&&r.document&&r.document.dispatchEvent(new r.CustomEvent("vilda:json-imported",{detail:{name:e&&e.name||null,source:a.source||"json-import",applySequence:applySequence}}))}catch{}},0)}catch(c){l("vilda_data_import_export:applyLoadedData:persist-flush-timeout",c)}}/* P-TOZSAMOSC: odtworzenie sesji (F5, przejscie miedzy stronami) nie proponuje odtworzenia zapisu — o przycisku decyduje start persistence wg zapamietanego wyboru. */if(!a.isSessionRestore)try{r.sessionStorage&&(r.sessionStorage.removeItem("vildaLoadChoiceV1"),r.sessionStorage.removeItem("vildaDobAgeZapisV1"))}catch{}a.isSessionRestore||(g?x("show-restore-button",g,[]):x("show-restore-button-local",at,[a]));m||ghReimport(a,growthRestoreOwner)||Ggh_b("applyLoadedData:no-reimport",growthRestoreOwner);try{r.__vildaLoadInFlightUntil=0}catch{}return!0}/* P-ODTWORZ (zgloszenie wlasciciela 2026-09-27): po wczytaniu pacjenta i „Odtworz zapis" pod „Wyczysc wszystkie pola"
   wracal martwy przycisk „Odtworz zapisany stan". Zrodlo: mostek punktow GH (ghReimport) startuje w applyLoadedData
   z przyciskiem WIDOCZNYM i po asynchronicznym imporcie przywraca mu widocznosc — takze wtedy, gdy lekarz w miedzyczasie
   wybral „Odtworz zapis" i restoreLoadedState() juz go schowal (o tym, czy import konczy sie przed czy po kliknieciu,
   decyduje czas odczytu z sejfu, stad „nie raz"). Jedna regula zamiast lapania kazdego wyscigu: wybor po wczytaniu
   („restore" / „new" w sesji) jest dokonany — od tej chwili NIKT nie pokazuje tego przycisku, dopoki nowe wczytanie
   (applyLoadedData) nie skasuje wyboru. */function wyborPoWczytaniu(){try{const e=r.sessionStorage?r.sessionStorage.getItem("vildaLoadChoiceV1"):null;return e==="restore"||e==="new"}catch{return!1}}function at(e){const t=e&&typeof e=="object"?e:{},a=r,o=r.document||null,n=A(t,"hideLoadDataMessage","hideLoadDataMessage")||function(){},i=A(t,"updateSaveBtnVisibility","updateSaveBtnVisibility")||function(){},s=o.getElementById("restoreStateBtn");if(!s||wyborPoWczytaniu())return;s.removeAttribute("aria-hidden");if(s.style.display!=="none"&&s.style.display!=="")return;s.style.display="inline-block";try{typeof a<"u"&&a.dispatchEvent(new Event("resize"))}catch(p){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",p,{line:35964})}const d=function(ev){/* P-TOZSAMOSC: zdarzenia programowe (odtwarzanie sesji, synchronizacja pol, moduly) nie sa edycja lekarza */if(ev&&ev.isTrusted===!1)return;try{s.style.display="none"}catch(p){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",p,{line:35967})}try{n()}catch(p){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",p,{line:35968})}try{typeof a<"u"&&a.lastLoadedData&&(a.hasUserModifiedAfterLoad=!0)}catch(p){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",p,{line:35977})}o.removeEventListener("input",d,!0),o.removeEventListener("change",d,!0),i();try{typeof a<"u"&&a.dispatchEvent(new Event("resize"))}catch(p){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",p,{line:35998})}};o.addEventListener("input",d,!0),o.addEventListener("change",d,!0)}/* P-GH-TOZSAMOSC rata 2 (decyzja wlasciciela 2026-09-28): na sciezce wczytania pacjenta import punktow terapii GH ma pierwszenstwo przed parowaniem zaawansowane<->spozycie. Do 2026-09-28 applyLoadedData parowalo obie tabele zaraz po przebudowie, PRZED asynchronicznym importem punktow. Dopoki flagi zawieszenia wisialy po "Wyczysc" (martwe odroczenie w Qe), to parowanie i tak sie pomijalo; po ich zdjeciu (rata 2) dorabialo z wiersza spozycia - rekord pacjenta nie niesie data-gh-id - wiersz "reczny" o wartosciach punktu, a import (ghReczny) uznawal punkt za przykryty i znacznik ginal (e2e odtworz-zapisany-stan-wyscig, powolny import). Teraz: Ggh_a podnosi flagi przed przebudowa, a Ggh_b zdejmuje je dopiero po zakonczeniu importu (bezwarunkowo - __vildaPersistRestoring nie jest tu sygnalem, bo finalizeMainSessionRestore zdejmuje go z opoznieniem) i wtedy dopina parowanie oraz reconcile. Odtworzenie stanu po F5 (vilda_persist_runtime.js) ma wlasny, rownolegly mechanizm: import przed zdjeciem flag. */function Ggh_a(e){try{r.__vildaSuspendAdvIntakeSync=!0,r.__vildaSuspendGrowthHistoryCrossSync=!0}catch(t){l("vilda_data_import_export:"+(e||"load")+":suspend-pairing",t)}return!0}function Ggh_b(e,restoreOwner){if(!commitGrowthHistoryRestore(restoreOwner))return false;try{r.__vildaSuspendAdvIntakeSync=!1,r.__vildaSuspendGrowthHistoryCrossSync=!1}catch(a){l("vilda_data_import_export:"+(e||"load")+":resume-pairing",a)}try{typeof r.vildaEnsureAdvancedIntakePairing=="function"&&r.vildaEnsureAdvancedIntakePairing()}catch(a){l("vilda_data_import_export:"+(e||"load")+":pairing",a)}try{typeof r.reconcileGrowthHistoryModules=="function"&&r.reconcileGrowthHistoryModules("advanced")}catch(a){l("vilda_data_import_export:"+(e||"load")+":reconcile",a)}return!0}function ghReimport(e,restoreOwner){try{const t=A(e,"importTherapyPointsToAdvancedGrowth","importTherapyPointsToAdvancedGrowth");if(typeof t!="function")return!1;let n=!1,i=null,d=null;try{n=!!r.hasUserModifiedAfterLoad}catch(c){l("vilda_data_import_export:ghReimport:read-flag",c)}try{i=f("restoreStateBtn"),d=i&&i.style?i.style.display:null}catch(c){l("vilda_data_import_export:ghReimport:read-btn",c)}const u=function(){if(!commitGrowthHistoryRestore(restoreOwner))return;try{r.hasUserModifiedAfterLoad=n}catch(c){l("vilda_data_import_export:ghReimport:flag",c)}try{i&&d!=null&&i.style&&i.style.display!==d&&!(d!=="none"&&wyborPoWczytaniu())&&(i.style.display=d)}catch(c){l("vilda_data_import_export:ghReimport:btn",c)}Ggh_b("ghReimport",restoreOwner)};try{r.__vildaSuppressGhAdvancedImportUntil=0}catch(c){l("vilda_data_import_export:ghReimport:unsuppress",c)}const o=t();return o&&typeof o.then=="function"?o.then(u,function(c){u(),l("vilda_data_import_export:ghReimport:async",c)}):u(),!0}catch(t){return l("vilda_data_import_export:ghReimport",t),!1}}function rt(e){
  const presentationRestore=activePatientLoadChoiceRestore;
  const presentationContinuation=patientLoadPresentationCurrent(presentationRestore)&&presentationRestore.restore?presentationRestore:null;
  if(presentationContinuation)presentationContinuation.restoreDispatched=true;
  if(pendingAcceptedPatientLoad){retirePatientLoadPresentation(presentationContinuation);return}
  if(growthPending())return;
  const options=e&&typeof e==="object"?e:{},payload=activeGrowthPayload(options.data||r.lastLoadedData);
  if(!payload){retirePatientLoadPresentation(presentationContinuation);return}
  const token=captureAcceptedPatientLoad({patientId:mainSessionPatientId()},true),load=acceptedPatientLoads.get(token);
  if(!load){
    retirePatientLoadPresentation(presentationContinuation);
    // An unavailable legacy capability differs from a current scoped refusal.
    const panel=r.VildaPanelPacjent;
    if(mainSessionPatientId()&&panel&&typeof panel.captureAcceptedLoadAuthority==="function")return;
    return restoreLoadedStateImmediately(options);
  }
  const file=currentAnonymousFile();
  const previous=activeAcceptedPatientLoad;load.payload=payload;activeAcceptedPatientLoad=load;
  load.presentationContinuation=presentationContinuation;
  try{
    restoreLoadedStateImmediately(options);
    if(load.phase!=="applying"||!acceptedPatientLoadContextCurrent(load,true))return;
    load.nativeApplied=true;load.source=normalizeIncomingMainSessionHistory(de(payload),false);
    if(!load.panel.completeAcceptedLoadAuthority(load.authority,true))return;
    load.phase="completed";Gp_a(load.writeOptions||options,load);
    if(pendingAcceptedPatientLoad===load&&!finalizeAcceptedPatientLoadCarry(load))return;
    // Confirmed Restore advances the native writer generation exactly once.
    // Keep only this same source and the originally attested vault session.
    continueAnonymousFile(file,payload);
  }finally{activeAcceptedPatientLoad=previous;if(load.phase!=="completed")load.phase="failed";
    if(patientLoadPresentation&&patientLoadPresentation.load===load){
      if(load.phase==="failed")retirePatientLoadPresentation(patientLoadPresentation);else notifyPatientLoadPresentation();
    }else if(load.phase==="failed")retirePatientLoadPresentation(presentationContinuation);
  }
}
// Restore installs the saved age, weight and height silently. If the record's
// scheduled DOB callback has not run yet, its exact age must already be
// available to the first calculation, just as on a session restore. Keep the
// callback and the save barrier until the ordinary DOB lifecycle completes.
function restorePendingRecordDob(record,load){
  const dob=r.VildaDobAge,iso=record.user?.dobISO;
  if(!load||typeof iso!=="string"||!iso||!dob?.restorePending?.()||typeof dob.setFromSession!=="function"
    ||record!==r.lastLoadedData||f("dobInput")?.value!==""||load!==pendingAcceptedPatientLoad
    ||load.target!==mainSessionPatientId()||conflictsWithPatient(record,load.target)
    ||!dob.showsSavedMeasurement?.()||!acceptedPatientLoadContextCurrent(load,true))return;
  const context=r.VildaVisitContext;
  if(record.visit?.visitId&&!sameIdentifiedVisit(record.visit,context?.capture?.(null,{patientId:load.target,readOnly:true})))return;
  if(context?.homeEncounterState?.()?.mode==="new")return;
  dob.setFromSession(iso,{zRekordu:true});
}
function restoreLoadedStateImmediately(e){const t=e&&typeof e=="object"?e:{},a=r,o=r.document||null,n=r.Event,i=Oe().foods||{},s=A(t,"anyDataEntered","anyDataEntered")||function(){return!1},d=A(t,"hideLoadDataMessage","hideLoadDataMessage")||function(){},p=A(t,"macroPracticeResolveFoodAliasKey","macroPracticeResolveFoodAliasKey")||function(R){return R},h=A(t,"addFoodRow","addFoodRow")||function(){},S=A(t,"syncSharedUserDataFromLoadedData","syncSharedUserDataFromLoadedData")||function(){},g=A(t,"calculateGrowthAdvanced","calculateGrowthAdvanced")||function(){},M=A(t,"calcEstimatedIntake","calcEstimatedIntake")||function(){},B=A(t,"autoDisableFromStoredData","autoDisableFromStoredData")||function(){},F=A(t,"debouncedUpdate","debouncedUpdate")||null,I=A(t,"updateSaveBtnVisibility","updateSaveBtnVisibility")||function(){},C=A(t,"scheduleMainSessionSave","scheduleMainSessionSave")||function(){},_=A(t,"applyResultsModeRestoreState","applyResultsModeRestoreState")||function(R){return De(R,t)},D=A(t,"applyDataSourceRestoreState","applyDataSourceRestoreState")||function(R){return Ie(R,t)},G=A(t,"rehydrateAdvancedFromState","vildaRehydrateAdvancedFromState")||function(R){return Ne(R)},H=A(t,"rehydrateIntakeFromState","vildaRehydrateIntakeFromState")||function(R,m){return je(R,m)},u=activeGrowthPayload(t.data||(typeof a<"u"?a.lastLoadedData:null));if(!u)return;preflightPatientClinicalFormat(u);try{if(typeof s=="function"&&s()&&!(a.confirm&&a.confirm(`Masz wprowadzone nowe dane, kt\xF3re nie zosta\u0142y zapisane.
Czy na pewno chcesz przywr\xF3ci\u0107 zapisany stan?`)))return}catch(y){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",y,{line:36025})}const acceptedRestore=activeAcceptedPatientLoad&&activeAcceptedPatientLoad.advance===0&&activeAcceptedPatientLoad.payload===u?activeAcceptedPatientLoad:null;
if(acceptedRestore&&!isAcceptedPatientLoadCurrent(acceptedRestore.token))return;
const restoredFile=!acceptedRestore && currentAnonymousFile(),previousWriter=nativeSaveCarryWitness;
invalidateSaveScope();
if(acceptedRestore){acceptedRestore.scope.generation+=1;if(!acceptedRestore.panel.beginAcceptedLoadAuthority(acceptedRestore.authority))return;acceptedRestore.phase="applying";pendingAcceptedPatientLoad=acceptedRestore;beginPatientLoadPresentation(acceptedRestore,acceptedRestore.presentationContinuation)}
saveRestoreDepth+=1;try{
// Native Restore can reuse the same apply sequence. Invalidate every producer
// before it installs the restored visit, including shared-root/mirror queues.
try{const panel=a.VildaPanelPacjent;if(!acceptedRestore&&panel&&typeof panel.invalidateWriteAuthority==="function")panel.invalidateWriteAuthority()}catch(error){l("vilda_data_import_export:restore-write-authority",error)}
clearIncomingSgaUiState(Z());
try{const birth=a.vildaSgaBirthPersistApi;if(birth&&typeof birth.resetState==="function")birth.resetState({hideCard:true})}catch(error){l("vilda_data_import_export:restore-sga-reset",error)}
Bf2(u);
if(a.VildaVisitContext){a.VildaVisitContext.load(u);restoreVisitGhCalculation(u,false)}
const growthRestoreOwner=beginGrowthHistoryRestore(u);
vildaResetIncomingDietRestore(u.plan);rememberIncomingMainSessionCarry(u,false,false,previousWriter);/* P-ODTWORZ-WIEK: wybor "restore" od chwili potwierdzenia, nie dopiero na koncu. Przeliczenia ponizej czytaja wiek pomiaru z vilda_dob_age.js; bez tego przy kliknieciu samego przycisku (okno zamkniete Escape) liczyly sie jeszcze w wieku na dzis. Sciezka z okna ustawia wybor przed wywolaniem, wiec jest bez zmian. */try{a.sessionStorage&&a.sessionStorage.setItem("vildaLoadChoiceV1","restore")}catch{}try{const y=o.getElementById("prevSummaryWrap"),R=o.getElementById("prevSummaryCard");y&&(y.style.display="none",y.dataset&&delete y.dataset.loaded),R&&(R.style.display="none",R.dataset&&delete R.dataset.loaded);try{d();const L=o.getElementById("compareInstruction");L&&L.style&&(L.style.display="none");try{typeof a<"u"&&(a.forceHideCompareInstruction=!0)}catch(b){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",b,{line:36061})}}catch(L){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",L,{line:36062})}}catch(y){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",y,{line:36063})}let V=!1,Q=!1,te=!1,x=!1,W=0;try{typeof a<"u"&&(V=!!a.__vildaSuspendAdvIntakeSync,Q=!!a.__vildaSuspendGrowthHistoryCrossSync,te=!!a.__vildaSuspendIntakeUserReset,x=!!a.__vildaPersistRestoring,W=Number(a.__vildaPersistPauseUntil||0),a.__vildaSuspendAdvIntakeSync=!0,a.__vildaSuspendGrowthHistoryCrossSync=!0,a.__vildaSuspendIntakeUserReset=!0,a.__vildaPersistRestoring=!0,a.__vildaPersistPauseUntil=Math.max(W,Date.now()+1600))}catch(y){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",y,{line:36084})}try{const y=(u.name||"").trim(),R=!!(u.zscore&&u.zscore.resultsMode),m=u.zscore&&typeof u.zscore.dataSource=="string"?u.zscore.dataSource:"";y&&(k(o.getElementById("name"),y,{disabled:!0}),k(o.getElementById("advName"),y,{disabled:!0}),freeGrowth()&&k(o.getElementById("basicGrowthName"),y,{disabled:!0}),k(o.getElementById("fullName"),y,{disabled:!0}));
      if(acceptedRestore)restoreExplicitNameParts(u,true);
      try{et(u)}catch(b){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("vilda_data_import_export",b,{module:"restoreLoadedState:k1v2-strip"})}if(u.user){var ie=(function(b){return b=String(b??"").trim(),b?/^(f|k)/i.test(b)||/female|kobiet|dziewcz/i.test(b)?"F":"M":""})(u.user.sex);k(o.getElementById("sex"),ie,{disabled:!!ie}),k(o.getElementById("age"),u.user.age!=null?u.user.age:""),k(o.getElementById("ageMonths"),u.user.ageMonths!=null?u.user.ageMonths:""),k(o.getElementById("weight"),u.user.weight!=null?u.user.weight:""),k(o.getElementById("height"),u.user.height!=null?u.user.height:""),k(o.getElementById("waistCm"),u.user.waist!=null?u.user.waist:""),k(o.getElementById("hipCm"),u.user.hip!=null?u.user.hip:""),k(o.getElementById("tannerStage"),u.user.tannerStage!=null&&u.user.tannerStage!==""?String(u.user.tannerStage):"");
restorePendingRecordDob(u,acceptedRestore);
}if(u.advanced)if(k(o.getElementById("advBoneAge"),u.advanced.boneAgeYears!=null?u.advanced.boneAgeYears:""),k(o.getElementById("advMotherHeight"),u.advanced.motherHeight!=null?u.advanced.motherHeight:""),k(o.getElementById("advFatherHeight"),u.advanced.fatherHeight!=null?u.advanced.fatherHeight:""),k(o.getElementById("advTesticularVolume"),u.advanced.testicularVolume!=null?u.advanced.testicularVolume:""),k(o.getElementById("advFamilyDelayedPuberty"),u.advanced.familyDelayedPuberty!=null?u.advanced.familyDelayedPuberty:""),k(o.getElementById("advGrowthExclusion"),u.advanced.growthExclusion!=null?u.advanced.growthExclusion:""),u.advanced.data){try{a.advancedGrowthData=JSON.parse(JSON.stringify(u.advanced.data))}catch{a.advancedGrowthData=u.advanced.data}try{a.advancedGrowthData&&typeof a.advancedGrowthData=="object"&&(a.advancedGrowthData.measurements=be(a.advancedGrowthData.measurements))}catch(b){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",b,{line:36125})}}else a.advancedGrowthData={measurements:[]};if(freeGrowth()&&u.growthBasic)if(u.growthBasic.data)try{a.basicGrowthData=JSON.parse(JSON.stringify(u.growthBasic.data))}catch{a.basicGrowthData=u.growthBasic.data}else a.basicGrowthData={measurements:[]};if(u.intake){k(o.getElementById("intakePal"),u.intake.pal||"");try{Array.isArray(u.intake.history)?a.intakeHistory=ce(JSON.parse(JSON.stringify(u.intake.history))):a.intakeHistory=[]}catch{a.intakeHistory=ce(u.intake.history||[])}typeof u.intake.estKcalPerDay=="number"?a.intakeEstimatedKcalPerDay=u.intake.estKcalPerDay:a.intakeEstimatedKcalPerDay=null}let customFoodChanged=false;try{o.querySelectorAll(".food-row").forEach(b=>{customFoodChanged=true;b.remove()})}catch(b){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",b,{line:36161})}if(u.foods)try{customFoodChanged=restoreCatalogueFoodRows(u.foods,i,p,h)||customFoodChanged;customFoodChanged=restoreCustomFoodRows(u.foods.custom)||customFoodChanged}catch(b){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",b,{line:36191})}if(u.plan&&(k(o.getElementById("palFactor"),u.plan.palFactor?String(u.plan.palFactor):""),/* P-PAL-ZAPIS: dotad kazdy zapisany PAL = wybor lekarza */u.plan.palFactor&&vildaPalPoWczytaniu(o.getElementById("palFactor"),u.plan),k(o.getElementById("dietLevel"),u.plan.dietLevel||""),vildaDietaPoWczytaniu(u.plan),/* P-CEL-WLASNY-ZAPIS */vildaCelWlasnyPoWczytaniu(u.plan)),restoreStrategy(u.plan),u.clcr&&typeof u.clcr=="object"){try{const b=Z();b&&typeof b.writeClcrSession=="function"&&b.writeClcrSession(u.clcr)}catch(b){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",b,{line:36207})}try{let b=!1;const U=a.VildaClcrSessionRuntime;if(U&&typeof U.restoreFromSession=="function"?(a.VildaClcrSessionRuntime.restoreFromSession(u.clcr,{source:"json-restore",update:!0,hideLoadedSummary:!0,showPlaceholder:!1,hideRestoreButton:!0,dispatchEvents:!1,writeSession:!0}),b=!0):typeof a.applyClcrSessionSnapshot=="function"&&(a.applyClcrSessionSnapshot(u.clcr,{source:"json-restore",update:!0,hideLoadedSummary:!0,showPlaceholder:!1,hideRestoreButton:!0,dispatchEvents:!1,writeSession:!0}),b=!0),!b){const c=o.getElementById("clcrForm");if(c&&u.clcr.inputs&&typeof u.clcr.inputs=="object"){const v=u.clcr.currentVersion||u.clcr.inputs.currentVersion||u.clcr.calculatorVersion||"";if(v&&typeof a.setVersion=="function")try{a.setVersion(v)}catch{}if(Object.keys(u.clcr.inputs).forEach(function(w){if(w==="currentVersion")return;const T=o.getElementById(w)||c.elements.namedItem(w);if(!T)return;const z=u.clcr.inputs[w],q=(T.type||"").toLowerCase();q==="checkbox"||q==="radio"?T.checked=!!z:T.value=z==null?"":String(z)}),typeof a.hideLoadedClcrSummaryCard=="function")try{a.hideLoadedClcrSummaryCard({showPlaceholder:!1})}catch{}if(typeof a.clcrUpdate=="function")try{a.clcrUpdate()}catch(w){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",w,{line:36223})}else if(typeof a.update=="function")try{a.update()}catch(w){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",w,{line:36224})}}}}catch(b){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",b,{line:36226})}}u.bp&&(k(o.getElementById("heartRate"),u.bp.heartRate!=null?u.bp.heartRate:""),k(o.getElementById("hrTemperature"),u.bp.temperature!=null?u.bp.temperature:""),k(o.getElementById("hrPopulation"),u.bp.population!=null?u.bp.population:""),k(o.getElementById("bpSystolic"),u.bp.systolic!=null?u.bp.systolic:""),k(o.getElementById("bpDiastolic"),u.bp.diastolic!=null?u.bp.diastolic:""));const L=u.adultVitals||(function(){const b=u&&u.user?Number(u.user.age):NaN,U=u&&u.user?Number(u.user.ageMonths):NaN;return!(Number.isFinite(b)&&b+(Number.isFinite(U)?U:0)/12>=18)||!u.bp?null:{guideline:"ESC",heartRate:u.bp.heartRate!=null?u.bp.heartRate:null,systolic:u.bp.systolic!=null?u.bp.systolic:null,diastolic:u.bp.diastolic!=null?u.bp.diastolic:null,athlete:!1,betaBlocker:!1}})();if(L&&(ee(o.getElementById("adultBpGuidelineToggle"),String(L.guideline||"").toUpperCase()!=="AHA"),k(o.getElementById("adultHeartRate"),L.heartRate!=null?L.heartRate:""),k(o.getElementById("adultBpSystolic"),L.systolic!=null?L.systolic:""),k(o.getElementById("adultBpDiastolic"),L.diastolic!=null?L.diastolic:""),ee(o.getElementById("adultHrAthlete"),!!L.athlete),ee(o.getElementById("adultHrAthleteNo"),!L.athlete),ee(o.getElementById("adultHrBetaBlocker"),!!L.betaBlocker),ee(o.getElementById("adultHrBetaBlockerNo"),!L.betaBlocker)),u.respiratory&&(k(o.getElementById("respiratoryRateInput"),u.respiratory.rate!=null?u.respiratory.rate:""),k(o.getElementById("respTemperature"),u.respiratory.temperature!=null?u.respiratory.temperature:""),k(o.getElementById("respState"),u.respiratory.state!=null?u.respiratory.state:"awake"),k(o.getElementById("respPopulation"),u.respiratory.population!=null?u.respiratory.population:"healthy")),u.circumference&&(k(o.getElementById("headCircumference"),u.circumference.head!=null?u.circumference.head:""),k(o.getElementById("chestCircumference"),u.circumference.chest!=null?u.circumference.chest:""),k(o.getElementById("headCircumDS"),u.circumference.headDs!=null?u.circumference.headDs:"")),u.bpDataToggle!=null&&ee(o.getElementById("bpDataToggle"),!!u.bpDataToggle),u.doctor){const b=o.getElementById("isDoctor");if(b&&u.doctor.isDoctor!=null){b.checked=!!u.doctor.isDoctor;try{typeof b.onchange=="function"&&b.onchange(new n("change"))}catch(U){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",U,{line:36287})}}k(o.getElementById("pwzNumber"),u.doctor.pwzNumber!=null?u.doctor.pwzNumber:"")}u.bisphos&&(k(o.getElementById("bisphosIndication"),u.bisphos.indication!=null?u.bisphos.indication:""),k(o.getElementById("bisphosDrug"),u.bisphos.drug!=null?u.bisphos.drug:""),k(o.getElementById("bisphosDoseNumber"),u.bisphos.doseNumber!=null?u.bisphos.doseNumber:""));try{const b=o.getElementById("resultsModeToggle");b&&(b.checked=R)}catch(b){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",b,{line:36305})}_(R),D(m),S(u,y);
      try{freeGrowth()&&typeof a<"u"&&typeof a.vildaRehydrateBasicGrowthFromState=="function"&&a.vildaRehydrateBasicGrowthFromState(basicHistoryRestoreOptions(u,{skipRecalc:!0}))}catch(b){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",b,{line:36319})}
      if (a.VildaBoneAge && typeof a.VildaBoneAge.load === "function")
        a.VildaBoneAge.load(u, { restore: true });
      if (a.VildaPubertyAssessmentState)
        a.VildaPubertyAssessmentState.load(u, { restore: true });
      try{typeof G=="function"&&G(advancedHistoryRestoreOptions(growthRestoreOwner))}catch(b){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",b,{line:36314})}try{typeof H=="function"&&H(u.intake?u.intake.pal:null,{skipRecalc:!0,skipPairing:!0})}catch(b){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",b,{line:36320})}}catch(y){try{console.error("restoreLoadedState error",y)}catch(R){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",R,{line:36322})}}finally{try{typeof a<"u"&&(a.__vildaSuspendAdvIntakeSync=V,a.__vildaSuspendGrowthHistoryCrossSync=Q,a.__vildaSuspendIntakeUserReset=te,a.__vildaPersistRestoring=x)}catch(y){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",y,{line:36331})}}if(!commitGrowthHistoryRestore(growthRestoreOwner))return;try{typeof a<"u"&&typeof a.vildaEnsureAdvancedIntakePairing=="function"&&a.vildaEnsureAdvancedIntakePairing()}catch(y){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",y,{line:36338})}try{typeof g=="function"&&g()}catch(y){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",y,{line:36339})}try{typeof a<"u"&&typeof a.reconcileGrowthHistoryModules=="function"&&a.reconcileGrowthHistoryModules("advanced")}catch(y){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",y,{line:36344})}try{freeGrowth()&&typeof a<"u"&&typeof a.calculateBasicGrowth=="function"&&a.calculateBasicGrowth()}catch(y){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",y,{line:36349})}try{typeof M=="function"&&M()}catch(y){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",y,{line:36350})}try{typeof a<"u"&&typeof a.refreshEstimatedIntakeVisibility=="function"&&a.refreshEstimatedIntakeVisibility({preserveRows:!0,recalcIfOpen:!0})}catch(y){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",y,{line:36355})}try{typeof a<"u"&&(a.__vildaPersistPauseUntil=Date.now()-1)}catch(y){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",y,{line:36367})}try{["sex","heartRate","hrTemperature","hrPopulation","bpSystolic","bpDiastolic","adultHeartRate","adultBpSystolic","adultBpDiastolic","adultBpGuidelineToggle","adultHrAthlete","adultHrAthleteNo","adultHrBetaBlocker","adultHrBetaBlockerNo","respiratoryRateInput","respTemperature","respState","respPopulation","headCircumference","chestCircumference","headCircumDS","waistCm","hipCm","bpDataToggle","intakePal","palFactor","dietLevel",/* P-CEL-WLASNY-ZAPIS */"customGoalKg","pwzNumber","bisphosIndication","bisphosDrug","bisphosDoseNumber"].forEach(function(R){const m=o.getElementById(R);if(m){try{m.dispatchEvent(new n("input",{bubbles:!0}))}catch(L){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",L,{line:36413})}try{m.dispatchEvent(new n("change",{bubbles:!0}))}catch(L){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",L,{line:36414})}}})}catch(y){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",y,{line:36417})}try{const y=o.querySelector('input[name="dataSource"]:checked');y&&y.dispatchEvent(new n("change",{bubbles:!0}))}catch(y){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",y,{line:36423})}try{typeof B=="function"&&B()}catch(y){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",y,{line:36430})}try{refreshRestoredFoodSummary(customFoodChanged);typeof F=="function"?F():typeof a.update=="function"&&a.update()}catch(y){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",y,{line:36439})}try{typeof I=="function"&&I()}catch(y){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",y,{line:36440})}try{typeof C=="function"&&C()}catch(y){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",y,{line:36441})}/* P-TOZSAMOSC: odtworzenie zapisu NIE zdejmuje bazy wczytanego pacjenta (lastLoadedData). Bez niej po F5 i na docpro znikala blokada daty urodzenia, a przycisk „Odtworz zapisany stan" wracal martwy. Wybor zapamietany w sesji, zeby F5 go nie cofnal. */try{a.sessionStorage&&a.sessionStorage.setItem("vildaLoadChoiceV1","restore")}catch{}try{a.prevMeasurementInfo=null}catch(y){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",y,{line:36445})}try{a.hasUserModifiedAfterLoad=!1}catch(y){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",y,{line:36446})}try{typeof a<"u"&&typeof a.vildaPersistScheduleSave=="function"&&a.vildaPersistScheduleSave()}catch(y){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",y,{line:36451})}try{if(typeof a<"u"&&typeof a.vildaPersistFlushNow=="function")try{a.vildaPersistFlushNow({force:!0})}catch(y){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",y,{line:36455})}try{Gp_b(),Gp_a(t),tt()}catch{}}catch(y){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",y,{line:36458})}try{const y=o.getElementById("restoreStateBtn");if(y){y.style.display="none";try{typeof a<"u"&&a.dispatchEvent(new n("resize"))}catch(R){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",R,{line:36469})}}try{typeof a<"u"&&typeof a.CustomEvent=="function"&&o&&o.dispatchEvent(new a.CustomEvent("vilda:state-restored",{detail:{source:"restoreLoadedState"}}))}catch{}}catch(y){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",y,{line:36471})}ghReimport(t,growthRestoreOwner);continueAnonymousFile(restoredFile,u)}finally{saveRestoreDepth-=1}}function Nt(e){const t=e&&typeof e=="object"?e:{},a=A(t,"restoreLoadedState","restoreLoadedState")||function(){return rt(t)},o=f("restoreStateBtn");return!o||o.__vildaRestoreStateButtonBound?!1:(o.__vildaRestoreStateButtonBound=!0,o.addEventListener("click",function(i){i&&typeof i.preventDefault=="function"&&i.preventDefault();var presentationRestore=activePatientLoadChoiceRestore;if(patientLoadPresentationCurrent(presentationRestore))presentationRestore.restoreDispatched=true;var s=0;(function d(){var p=0;try{p=r&&r.__vildaLoadInFlightUntil||0}catch{p=0}if(p&&Date.now()<p&&s<12){s++;try{r.setTimeout(d,50);return}catch{}}runPatientLoadRestorePresentation(presentationRestore,a)})()}),!0)}const ot={__vildaDataImportExport:!0,version:he,q:f,num:N,val:E,getTip:Se,migrateTitleToDataTip:le,syncNames:we,normalizePersistNumber:J,normalizeAgeMonthsValue:ze,newMeasurementUid,currentMeasurementUid,confirmManualMeasurementDay,manualMeasurementMetadata,manualMeasurementDraftMetadata,mountManualMeasurementMetadata,rememberCorrectedHistoryDates,refreshVisitGrowth,forgetVisitGrowthRow,visitGrowthRows,preserveMeasurementFields,sanitizeAdvancedMeasurementEntries:be,sanitizeAdvancedRowsUI:ht,normalizeIntakeCurrentBasics:Ae,intakeHistoryEntryMatchesCurrentBasics:yt,sanitizeIntakeHistoryEntries:ce,sanitizeIntakeRowsUI:Ut,setFieldValueSilently:k,setCheckboxValueSilently:ee,applyResultsModeRestoreState:De,applyDataSourceRestoreState:Ie,withHistoryRestoreGuards:Ze,rehydrateAdvancedFromState:Ne,rehydrateAdvancedRowsUIFromState:Ct,rehydrateIntakeFromState:je,anyDataEntered:xe,updateSaveBtnVisibility:We,maybeDisableLoadIfNeeded:ke,getVildaPersistenceAdapter:Z,hasMainSessionStorage:ge,isMainSessionAutosavePaused:Be,clearMainSessionStorage:re,saveMainSessionNow:oe,scheduleMainSessionSave:Pe,finalizeMainSessionRestore:Mt,restoreMainSessionIfAny:Fe,isMainSessionRestorePending:function(){return pendingAuthMainSession!==null||initialMainSessionRestoreQueued()||intakeRestoreReadiness().pending},whenInitialMainSessionRestoreSettled:whenInitialMainSessionRestoreSettled,getInitialMainSessionRestoreState:getInitialMainSessionRestoreState,hasMeaningfulMainSessionData:Re,attachMainSessionClearHandler:$e,initMainSessionPersistence:Kt,resetGrowthHistoryModulesAfterClear:Qe,clearAllData:Rt,normalizeSharedPersistRoot:Ge,syncSharedUserDataFromLoadedData:Xe,bumpSharedLoadSeq:tt,applyLoadedData:Ft,getPatientLoadPresentation:getPatientLoadPresentation,getRestoredVisitReference:getRestoredVisitReference,recalculateRestoredIntake:recalculateRestoredIntake,capturePatientLoadChoicePresentation:capturePatientLoadChoicePresentation,isPatientLoadChoicePresentationCurrent:isPatientLoadChoicePresentationCurrent,finishPatientLoadChoicePresentation:finishPatientLoadChoicePresentation,runPatientLoadChoiceRestorePresentation:runPatientLoadChoiceRestorePresentation,captureAcceptedPatientLoad:captureAcceptedPatientLoad,isAcceptedPatientLoadCurrent:isAcceptedPatientLoadCurrent,runAcceptedPatientLoad:runAcceptedPatientLoad,pageHoldsEntries:pageHoldsEntries,growthConflictContent:growthConflictContent,keptDraftMayHoldData:keptDraftMayHoldData,openEntries:openEntries,detachEmptyForms:detachEmptyForms,releaseEmptyGrowthConflict:releaseEmptyGrowthConflict,waitingPatientLoad:waitingPatientLoad,discardGrowthConflict:discardGrowthConflict,getApplyLoadedDataSequence:getApplyLoadedDataSequence,showRestoreButton:at,restoreLoadedState:rt,initRestoreStateButton:Nt,getImportFileFromEvent:vt,validateJsonImportFile:gt,resetFileInput:me,parseJsonImportText:_t,readImportFileAsText:St,handleFile:Ye,collectUserData:Ee,captureCurrentUserDataReadOnly:captureCurrentUserDataReadOnly,renalPerson:Object.freeze({changed:renalPersonChanged,confirmOther:confirmOtherRenalPerson,replaceDraft:replaceFormerRenalDraft}),uncalculatedIntakeHistory:uncalculatedIntakeHistory,captureLabVisitDraft:captureLabVisitDraft,captureVisitArchiveSubmission,prepareWorkingVisitIntake,prepareWorkingGrowthSource,sameVisitArchiveContent:sameVisitArchive,keptGrowthKey,keptGrowthChanged,restoredLabVisitDraft:restoredLabVisitDraft,takePendingManualDiet:vildaTakePendingManualDiet,keepChosenDiet,dietForSave:()=>vildaDietPlanForCapture(true),getOwnSaveBlankAgeComparison:getOwnSaveBlankAgeComparison,getOwnSaveAutomaticPalComparison:getOwnSaveAutomaticPalComparison,sanitizeFilename:mt,saveUserData:saveFormAction,getHomeVisitSaveAction:getHomeVisitSaveAction,getWorkingVisitSaveAction:getWorkingVisitSaveAction,getWorkingVisitFinishAction,finishWorkingVisit,getVisitGhCalculation,getVisitGhCalculationState,setVisitGhCalculation,getVisibleFormContext:getVisibleFormContext,usesHomeVisitForm:usesHomeVisitForm,isCurrentAnonymousFile:function(){return !!currentAnonymousFile()},/* P-FORMULARZ-BEZ-KARTY: po odmowie A13 (karta usunieta albo scalona z ta sama tozsamoscia) ponowny „Zapisz dane” na tej samej bazie formularza ma swoja trase; formularz nie jest wtedy „bez karty”. */hasRejectedSaveRetry:function(){return !!(Bzu_odm&&Bzu_odm.lld&&Bzu_odm.lld===r.lastLoadedData&&!(Bzu_odm.y&&!Bzu_odm.tenSam))},saveUserDataWithReceipt:saveUserDataWithReceipt,getSaveReadiness:getSaveReadiness,saveReadinessMessage:saveReadinessMessage,hasUnconfirmedMainSessionWrite:hasUnconfirmedMainSessionWrite,confirmedDraftSource:confirmedDraftSource,confirmedLockedStartDraftExit:confirmedLockedStartDraftExit,getCommittedSaveWitness:getCommittedSaveWitness,isSaveUserDataPending:isSaveUserDataPending,addDisabledTooltip:Je,initJsonDataImportExport:qt,getFinalAudit:ct,getApiSurfaceStatus:Ve,dumpFinalAudit:dt,_ensureCurrentMeasurementInHistory:aa,_reimportGhTherapyPoints:ghReimport,versionInfo:()=>({version:he})};lt=ot,r.VildaDataImportExport=ot,r.vildaDataImportExport=ot,r.vildaDataImportExportVersion=function(){return he},r.vildaDataImportExportFinalAudit=function(){return ct()},r.vildaDataImportExportStatus=function(){return Ve()},r.vildaDumpDataImportExportFinalAudit=function(){return dt()},r.syncNames=function(t){return we(t)},r.setFieldValueSilently=r.setFieldValueSilently||function(t,a,o){return k(t,a,o)},r.setCheckboxValueSilently=r.setCheckboxValueSilently||function(t,a){return ee(t,a)},r.applyResultsModeRestoreState=r.applyResultsModeRestoreState||function(t,a){return De(t,a)},r.applyDataSourceRestoreState=r.applyDataSourceRestoreState||function(t,a){return Ie(t,a)},r.withHistoryRestoreGuards=r.withHistoryRestoreGuards||function(t,a){return Ze(t,a)},r.vildaRehydrateAdvancedFromState=r.vildaRehydrateAdvancedFromState||function(t){return Ne(t)},r.vildaRehydrateAdvancedRowsUI=r.vildaRehydrateAdvancedRowsUI||function(t,a){return Ct(t,a)},r.vildaRehydrateIntakeFromState=r.vildaRehydrateIntakeFromState||function(t,a){return je(t,a)},r.anyDataEntered=r.anyDataEntered||function(t){return xe(t)},r.updateSaveBtnVisibility=r.updateSaveBtnVisibility||function(t){return We(t)},r.maybeDisableLoadIfNeeded=r.maybeDisableLoadIfNeeded||function(t){return ke(t)},r.getVildaPersistenceAdapter=r.getVildaPersistenceAdapter||function(){return Z()},r.clearMainSessionStorage=r.clearMainSessionStorage||function(t){return re(t)},r.saveMainSessionNow=r.saveMainSessionNow||function(t){return oe(t)},r.scheduleMainSessionSave=r.scheduleMainSessionSave||function(t,a){return Pe(t,a)},r.restoreMainSessionIfAny=r.restoreMainSessionIfAny||function(t){return Fe(t)},r.hasMeaningfulMainSessionData=r.hasMeaningfulMainSessionData||function(t){return Re(t)},r.resetGrowthHistoryModulesAfterClear=r.resetGrowthHistoryModulesAfterClear||function(t){return Qe(t)},r.clearAllData=r.clearAllData||function(t){return Rt(t)},r.normalizeSharedPersistRoot=r.normalizeSharedPersistRoot||function(t){return Ge(t)},r.syncSharedUserDataFromLoadedData=r.syncSharedUserDataFromLoadedData||function(t,a,o){return Xe(t,a,o)},r.showRestoreButton=r.showRestoreButton||function(t){return at(t)},r.restoreLoadedState=r.restoreLoadedState||function(t){return rt(t)},r.initRestoreStateButton=r.initRestoreStateButton||function(t){return Nt(t)},r.handleFile=r.handleFile||function(t,a){return Ye(t,a)},r.applyLoadedData=r.applyLoadedData||function(t,a){return Ft(t,a)},r.collectUserData=r.collectUserData||function(t){return Ee(t)},r.saveUserData=r.saveUserData||function(t){return saveFormAction(t)},r.sanitizeFilename=r.sanitizeFilename||function(t){return mt(t)}})(typeof window<"u"?window:typeof globalThis<"u"?globalThis:this);
