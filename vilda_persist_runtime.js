(function(U){"use strict";if(!U||U.VildaPersistRuntime&&U.VildaPersistRuntime.__vildaPersistRuntimeModule)return;const q="1.0.1",W="8Q-3b",qe=Object.freeze(["__pickLastMeasurement","__renderPrevSummary","_getUserBasics","_updateIntakeFirstRowFromUserBasics","hideLoadDataMessage","importTherapyPointsToAdvancedGrowth","macroPracticeResolveFoodAliasKey","showLoadDataMessage","showRestoreButton","updateProfessionalSummaryCard","updateSaveBtnVisibility","vildaAppClearHtml","vildaLogAppError","vildaLogAppWarn","writeGhTherapyPointsToModuleStorage"]),_={initialized:!1,initCalls:0,lastInitAtISO:null,lastOptionsKeys:[],lastDependencyStatus:{},autoPersistFlagSeen:!1};function oe(h,p){const m=typeof p=="number"?p:5;if(m<=0||h==null||typeof h!="object")return h;if(Array.isArray(h))return h.map(function(T){return oe(T,m-1)});const v={};return Object.keys(h).forEach(function(T){const k=h[T];v[T]=typeof k=="function"?"[function]":oe(k,m-1)}),v}function M(){return U||(typeof window<"u"?window:typeof globalThis<"u"?globalThis:null)}function We(h){try{if(h&&h.VildaFoodData&&h.VildaFoodData.foods&&typeof h.VildaFoodData.foods=="object")return h.VildaFoodData.foods}catch{}return{}}function Qe(h){const p=h&&typeof h=="object"?h:{},m=M(),v=Object.assign({},p.dependencies&&typeof p.dependencies=="object"?p.dependencies:{},p);return delete v.dependencies,v.foods=v.foods&&typeof v.foods=="object"?v.foods:We(m),v}function Je(h){const p=M(),m={};return qe.forEach(function(v){let T=h?h[v]:void 0;if((typeof T>"u"||T===null)&&p)try{T=p[v]}catch{T=void 0}m[v]=typeof T}),m.foods=h&&h.foods&&typeof h.foods=="object"?"object":"undefined",m}function he(h,p){if(h&&typeof h[p]<"u"&&h[p]!==null)return h[p];const m=M();try{return m?m[p]:void 0}catch{return}}function C(h,p,m,v){const T=he(h,p);if(typeof T=="function")try{return T.apply(M(),Array.prototype.slice.call(m||[]))}catch(k){const Q=he(h,"vildaLogAppError");if(typeof Q=="function")try{Q("persist-runtime:dependency-call","B\u0142\u0105d wywo\u0142ania zale\u017Cno\u015Bci "+p,k)}catch{}return v}return v}function ge(h){const p=Qe(h);_.initCalls+=1,_.lastInitAtISO=new Date().toISOString(),_.lastOptionsKeys=Object.keys(h&&typeof h=="object"?h:{}).sort(),_.lastDependencyStatus=Je(p);const m=function(t){return C(p,"__pickLastMeasurement",arguments,{sex:null,ageMonths:null,heightCm:null,weightKg:null,waistCm:null,hipCm:null})},v=function(t){return C(p,"__renderPrevSummary",arguments,null)},T=function(){return C(p,"_getUserBasics",arguments,null)},k=function(){return C(p,"_updateIntakeFirstRowFromUserBasics",arguments,null)},Q=function(){return C(p,"hideLoadDataMessage",arguments,null)},ie=function(){return C(p,"importTherapyPointsToAdvancedGrowth",arguments,null)},Xe=function(){return C(p,"macroPracticeResolveFoodAliasKey",arguments,arguments&&arguments.length?arguments[0]:null)},we=function(){return C(p,"showLoadDataMessage",arguments,null)},ye=function(){return C(p,"showRestoreButton",arguments,null)},be=function(){return C(p,"updateProfessionalSummaryCard",arguments,null)},ve=function(){return C(p,"updateSaveBtnVisibility",arguments,null)},le=function(){return C(p,"vildaAppClearHtml",arguments,null)},E=function(){return C(p,"vildaLogAppError",arguments,null)},Ze=function(){return C(p,"vildaLogAppWarn",arguments,null)},$e=function(){return C(p,"writeGhTherapyPointsToModuleStorage",arguments,null)},et=p.foods&&typeof p.foods=="object"?p.foods:{};try{if(typeof window<"u"){if(window.__vildaAutoPersistV1)return _.initialized=!0,_.autoPersistFlagSeen=!0,ne();window.__vildaAutoPersistV1=!0}}catch(e){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",e,{line:37616})}const b="_vildaPersist";function A(){try{if(typeof window<"u"&&window.VildaPersistence)return window.VildaPersistence}catch(e){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",e,{line:37623})}return null}function j(e){try{return JSON.parse(JSON.stringify(e))}catch{return null}}
function Pp_free(){return window.VildaGrowthMode?.free()===true}
function Pp_generation(){return window.VildaPersistence?.growthGeneration?.()||0}
function Pp_pending(){return window.VildaGrowthMode?.pending()===true||window.VildaPersistence?.isGrowthSessionBlocked?.()===true}
function Pp_growth(view){
  if(!view||!window.VildaGrowthMode||Pp_free())return view;
  if(!window.VildaGrowthHistory?.project)throw new Error("Brak weryfikacji historii pomiarów.");
  return window.VildaGrowthHistory.project(view);
}
function se(){try{const e=A();if(e&&typeof e.readShared=="function")return Pp_growth(e.readShared({ensurePersist:!1}))||{}}catch(e){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",e,{line:37636})}return{}}function tt(e,t){try{const o=A();o&&typeof o.writeShared=="function"&&o.writeShared(e||{},Object.assign({ensurePersist:!0},t||{}))}catch(o){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",o,{line:37645})}}function V(e){try{const t=A();if(t&&typeof t.ensurePersistRoot=="function")return t.ensurePersistRoot(e||{})}catch(t){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",t,{line:37653})}return(!e||typeof e!="object")&&(e={}),!e[b]||typeof e[b]!="object"?e[b]={v:1,byId:{},byName:{},radio:{},datasetById:{},globals:{},updatedAtISO:null}:(e[b].v=1,e[b].byId=e[b].byId&&typeof e[b].byId=="object"?e[b].byId:{},e[b].byName=e[b].byName&&typeof e[b].byName=="object"?e[b].byName:{},e[b].radio=e[b].radio&&typeof e[b].radio=="object"?e[b].radio:{},e[b].datasetById=e[b].datasetById&&typeof e[b].datasetById=="object"?e[b].datasetById:{},e[b].globals=e[b].globals&&typeof e[b].globals=="object"?e[b].globals:{}),e}function me(e){try{if(typeof CSS<"u"&&typeof CSS.escape=="function")return CSS.escape(e)}catch(t){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",t,{line:37672})}return String(e).replace(/[^a-zA-Z0-9_\-]/g,"\\$&")}const Se=new Set(["name","fullName","age","ageMonths","weight","height","sex","advMotherHeight","advFatherHeight","advBoneAge","advTesticularVolume","advFamilyDelayedPuberty","advGrowthExclusion"]),Te=["manual","userChoice","preferredSource"],Ce=()=>Pp_free()?["name","advName","basicGrowthName","fullName"]:["name","advName","fullName"];function at(e){try{return Array.isArray(e)?e.some(t=>{const o=document.getElementById(t);return!!(o&&o.disabled)}):!1}catch{return!1}}function re(e){if(!e||typeof e!="object")return e;try{(e.nameLocked||at(Ce()))&&(e.nameLocked=!0)}catch(t){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",t,{line:37702})}try{const t=document.getElementById("sex");(e.sexLocked||nativeSexDisabled(t))&&(e.sexLocked=!0)}catch(t){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",t,{line:37707})}return e}function Le(e){try{e&&e.nameLocked&&Ce().forEach(t=>{const o=document.getElementById(t);o&&(o.disabled=!0)})}catch(t){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",t,{line:37719})}try{if(e&&e.sexLocked){const t=document.getElementById("sex");t&&(t.disabled=!0)}}catch(t){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",t,{line:37725})}}function nativeSexDisabled(t){const g=window.VildaDocproVisitGuard;return!!t&&(typeof g?.nativeDisabled==="function"?g.nativeDisabled(t):!!t.disabled)}function _e(e){if(!e||typeof e!="object")return e;try{const t=document.getElementById("sex");if(!t)return e;const o=X(t);if(o==null)return e;const a=String(o).trim().toUpperCase()==="F"?"F":String(o).trim()!==""?"M":"";if(!a)return e;const n=V(e),i=n[b];return n.sex=a,i.byId.sex=a,nativeSexDisabled(t)&&(n.sexLocked=!0),n}catch{return e}}function Ee(){try{if(typeof T!="function")return null;const e=T();if(!e||typeof e!="object")return null;const t=S(e.ageMonths),o=S(e.height),a=S(e.weight);return t===null||o===null||a===null?null:{ageMonths:Math.round(t),height:o,weight:a}}catch{return null}}function S(e){if(e==null||typeof e=="string"&&e.trim()==="")return null;const t=Number(e);return Number.isFinite(t)?t:null}function Pe(e,t){const o=S(e);if(o!==null)return Math.round(o);const a=S(t);return a!==null?Math.round(a*12):null}function ot(e){if(!Array.isArray(e))return[];const t=[],o=new Set;return e.forEach(a=>{if(!a||typeof a!="object")return;const n=Pe(a.ageMonths,a.ageYears);if(n===null)return;const i=S(a.height),l=S(a.weight),r=S(a.boneAgeYears),d=!!a.arrowEnabled,f=typeof a.arrowComment=="string"?a.arrowComment.trim():"",w=!!a.ghSync,s=a.ghId!=null&&String(a.ghId).trim()!==""?String(a.ghId).trim():"";if(w||!(i!==null||l!==null||r!==null||d||!!f||w||!!s))return;const u=[n,i!==null?i.toFixed(3):"",l!==null?l.toFixed(3):"",r!==null?r.toFixed(3):"",d?"1":"0",f,w?"1":"0",s].join("|");o.has(u)||(o.add(u),t.push(Object.assign({},a,{ageMonths:n,ageYears:n/12,height:i,weight:l,boneAgeYears:r,arrowEnabled:d,arrowComment:f,ghSync:w,ghId:s||null})))}),t.sort((a,n)=>a.ageMonths-n.ageMonths),t}function Ae(e){if(globalThis.VildaDataImportExport?.sanitizeAdvancedRowsUI)return globalThis.VildaDataImportExport.sanitizeAdvancedRowsUI(e);return Array.isArray(e)?e.filter(t=>{if(!t||typeof t!="object"||t.ghSync)return!1;const a=[t.ageY,t.ageM,t.ht,t.wt,t.boneAge].some(i=>String(i??"").trim()!==""),n=!!t.arrowEnabled||!!(typeof t.arrowComment=="string"&&t.arrowComment.trim())||!!t.ghSync||t.ghId!=null&&String(t.ghId).trim()!=="";return a||n}).map(t=>({ageY:t.ageY??"",ageM:t.ageM??"",ht:t.ht??"",wt:t.wt??"",boneAge:t.boneAge??"",arrowEnabled:!!t.arrowEnabled,arrowComment:typeof t.arrowComment=="string"?t.arrowComment:"",ghSync:!!t.ghSync,ghId:t.ghId!=null?String(t.ghId):""})):[]}function J(e){if(!e||typeof e!="object")return null;const t=S(e.ageMonths),o=S(e.height),a=S(e.weight);return t===null||o===null||a===null?null:{ageMonths:Math.round(t),height:o,weight:a}}function je(e,t,o,a){const n=J(a);if(!n||e===null||Math.round(e)!==n.ageMonths)return!1;let i=0;return t!==null&&typeof n.height=="number"&&(i+=1,Math.abs(t-n.height)>.05)||o!==null&&typeof n.weight=="number"&&(i+=1,Math.abs(o-n.weight)>.05)?!1:i>0}function Ie(e,t){if(!e||typeof e!="object")return!1;const o=J(t);if(!o)return!1;const a=S(e.ageY),n=S(e.ageM);if(a===null&&n===null)return!1;const i=Math.round((a===null?0:a)*12+(n===null?0:n)),l=S(e.ht),r=S(e.wt);return je(i,l,r,o)}
function Pp_intakeLink(row){
  if(!window.VildaGrowthMode?.pro())return null;
  const uid=row.uid||row.getAttribute?.("data-measurement-uid");
  const dateISO=row.dateISO||row.getAttribute?.("data-measurement-date");
  return uid||dateISO?{...(uid?{uid}:{}),...(dateISO?{dateISO}:{})}:null;
}
function ke(e,t){
  const api=window.VildaDataImportExport;
  if(window.VildaGrowthMode?.pro()&&api?.sanitizeIntakeHistoryEntries)return api.sanitizeIntakeHistoryEntries(e,t);
  const o=t&&typeof t=="object"?t:{},a=J(o.currentBasics),n=!!o.omitCurrentDuplicate;if(!Array.isArray(e))return[];const i=[],l=new Set;return e.forEach(r=>{if(!r||typeof r!="object")return;const d=Pe(r.ageMonths,r.ageYears);if(d===null)return;const f=S(r.height),w=S(r.weight);if(f===null&&w===null||n&&je(d,f,w,a))return;const s=[d,f!==null?f.toFixed(3):"",w!==null?w.toFixed(3):""].join("|");l.has(s)||(l.add(s),i.push({ageMonths:d,ageYears:d/12,height:f,weight:w}))}),i.sort((r,d)=>r.ageMonths-d.ageMonths),i}function Me(e,t){const o=t&&typeof t=="object"?t:{},a=J(o.currentBasics),n=!!o.omitLockedCurrent,i=!!o.omitCurrentDuplicate;if(!Array.isArray(e))return[];const l=[],r=new Set;return e.forEach(d=>{if(!d||typeof d!="object"||![d.ageY,d.ageM,d.ht,d.wt].some(g=>String(g??"").trim()!==""))return;const s=!!d.locked,link=Pp_intakeLink(d),linked=link||d.ghId;if(!linked&&(n&&s&&Ie(d,a)||i&&!s&&Ie(d,a)))return;const c={...link,ageY:d.ageY??"",ageM:d.ageM??"",ht:d.ht??"",wt:d.wt??"",locked:s,disabled:{ageY:!!(d.disabled&&d.disabled.ageY),ageM:!!(d.disabled&&d.disabled.ageM),ht:!!(d.disabled&&d.disabled.ht),wt:!!(d.disabled&&d.disabled.wt)},ghId:typeof d.ghId=="string"?d.ghId.trim():""},u=[c.ageY,c.ageM,c.ht,c.wt,c.locked?"1":"0",c.disabled.ageY?"1":"0",c.disabled.ageM?"1":"0",c.disabled.ht?"1":"0",c.disabled.wt?"1":"0"].join("|");!linked&&r.has(u)||(linked||r.add(u),l.push(c))}),l}function X(e){if(!e)return null;const t=(e.type||"").toLowerCase();return t==="checkbox"?!!e.checked:t==="radio"?e.checked?e.value:null:typeof e.value=="string"?e.value:""}function nt(e){if(!e||!e.id||!e.dataset)return null;const t={};return Te.forEach(o=>{try{Object.prototype.hasOwnProperty.call(e.dataset,o)&&(t[o]=String(e.dataset[o]))}catch(a){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",a,{line:37999})}}),Object.keys(t).length?t:null}function z(e,t){if(!e||!e.datasetById||!t||!t.id)return;const o=nt(t);o?e.datasetById[t.id]=o:Object.prototype.hasOwnProperty.call(e.datasetById,t.id)&&delete e.datasetById[t.id]}function it(e,t){!e||!e.dataset||Te.forEach(o=>{try{t&&Object.prototype.hasOwnProperty.call(t,o)?e.dataset[o]=String(t[o]):Object.prototype.hasOwnProperty.call(e.dataset,o)&&delete e.dataset[o]}catch(a){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",a,{line:38023})}})}const De=250,Be=120;let F=null,N=null,D=null;const G=[];let L=null,B=!1,Pp_wlasciciel=null,Pp_rootAuthority=null;
/* Edycja użytkownika w pauzie po restore czeka na jej koniec, ale force musi już ją
   widzieć. Zdarzenia od restore/lustra nadal są pomijane; kolejka należy do pacjenta,
   przy którym powstała, i nie przeżywa kolejnego restore ani unieważnienia stanu. */
// A queued shared root belongs to one active document and one visit. Checking
// only its patient ID lets an older visit survive a panel round trip.
// Lock cleanup only deletes cleartext aliases. The current document may do
// this during the host's final reload quarantine; that grants no write ticket.
function Pp_canClearLockedIdentity(){
  try{
    const parent=window.parent,shell=parent&&parent!==window&&parent.VildaShell;
    if(shell&&typeof shell.canClearLockedSessionIdentity==="function")return shell.canClearLockedSessionIdentity(window);
    return Pp_canWrite();
  }catch{return false}
}
// The complete main draft is separate from shared form aliases. Account and
// display preferences alone are not a patient draft: restoring those defaults
// would lock the default sex on a blank form. Classify a detached view only;
// do not change the payload, save reference or the importer's global predicate.
function Pp_mainValuePresent(value){
  if(value==null)return false;
  if(typeof value==="string")return value.trim()!=="";
  if(typeof value==="object")return Object.keys(value).length>0;
  return true; // Preserve explicit zero/false in an unknown clinical extension.
}
function Pp_hasRestorableMainSession(){
  try{
    const persistence=A(),importer=window.VildaDataImportExport;
    if(!persistence||typeof persistence.readMainSession!=="function"||
      !importer||typeof importer.hasMeaningfulMainSessionData!=="function")return false;
    const original=persistence.readMainSession();
    if(!original||original.version!==1)return false;
    const view=Object.assign({},Pp_growth(original));
    delete view.doctor;delete view.zscore;delete view.bpDataToggle;
    if(importer.hasMeaningfulMainSessionData(view))return true;
    // The legacy predicate predates these clinical sections. Their absence in
    // shared aliases must not delete SGA, history, a dated examination or an
    // annotation. Nonempty unknown top-level extensions are preserved too.
    const user=view.user||{},advanced=view.advanced||{},plan=view.plan||{};
    const contexts=[advanced.boneAgeContext,advanced.data&&advanced.data.boneAgeContext];
    if([view.birth,view.perinatal,view.puberty,view.chartCreator,view.bisphosTherapyPoints,
      user.dobISO,user.firstName,user.lastName,user.ageWeeks,user.measuredAtISO,user.tannerStage,
      advanced.name,Pp_free()?view.growthBasic?.name:null,plan.customGoalKg].some(Pp_mainValuePresent)||
      user.age===0||user.age==="0"||plan.dietaWybrana===true||plan.palWybrany===true||
      contexts.some(context=>context&&(Pp_mainValuePresent(context.current)||Pp_mainValuePresent(context.last))))return true;
    // Visit identity is metadata; by itself it must not restore a blank clinical form.
    const known=["visit","version","timestampISO","timestamp","savedAtISO","source","name","user","advanced",
      "growthBasic","intake","foods","plan","clcr","bp","adultVitals","respiratory","circumference",
      "bisphos","ghTherapyPoints","obesityTherapyPoints","bisphosTherapyPoints","birth","perinatal",
      "puberty","chartCreator","steroid"];
    return Object.keys(view).some(key=>!known.includes(key)&&Pp_mainValuePresent(view[key]));
  }catch{return false}
}
function Pp_captureWriter(){
  try{
    if(Pp_pending())return null;
    const panel=window.VildaPanelPacjent;
    if(panel&&typeof panel.captureWriteAuthority==="function"&&typeof panel.isWriteAuthorityCurrent==="function"){
      const ticket=panel.captureWriteAuthority();
      return ticket?{panel:panel,ticket:ticket,epoch:Pp_generation(),free:Pp_free()}:null;
    }
    return Pp_canWrite()?{panel:null,epoch:Pp_generation(),free:Pp_free()}:null;
  }catch{return null}
}
function Pp_writerCurrent(owner){
  if(!owner||Pp_pending()||owner.epoch!==Pp_generation()||owner.free!==Pp_free())return false;
  try{
    if(owner.panel)return window.VildaPanelPacjent===owner.panel&&owner.panel.isWriteAuthorityCurrent(owner.ticket);
    return Pp_canWrite();
  }catch{return false}
}
function Pp_canWrite(){
  try{
    if(Pp_pending())return false;
    const panel=window.VildaPanelPacjent;
    if(panel&&typeof panel.canWriteSession==="function")return panel.canWriteSession();
    return !(panel&&typeof panel.nieaktualny==="function"&&panel.nieaktualny());
  }catch{return false}
}
// A vault visit inferred from an old record may have no top-level format
// version. A shell replay must not detach the visit the picker just loaded.
// Keep only the exact comparison this active editor already holds.
function Pp_currentLegacyComparison(record){
  try{
    const visit=record?.visit;
    if(!visit||Object.hasOwn(record,"version")||visit.version!==1||visit.origin!=="legacy-inferred"
      ||!visit.visitId||!visit.patientId||!record.user||typeof record.user!=="object"||Array.isArray(record.user)
      ||typeof record.name!=="string"||!record.name.trim())return false;
    if(window.parent===window||!window.parent?.VildaShell)return false;
    const writer=Pp_captureWriter(),patientId=visit.patientId;
    if(!writer?.panel||writer.panel.wlasciciel()!==patientId||window.sessionStorage.getItem("vildaCurrentPatientId")!==patientId
      ||(record.patientId&&record.patientId!==patientId)||!window.VildaVault.isUnlocked())return false;
    const draft=A().readMainSession(),active=window.VildaVisitContext.capture(null,{patientId,readOnly:true});
    return draft?.version===1&&(!draft.patientId||draft.patientId===patientId)&&draft.name===record.name
      &&[draft.visit,active].every(item=>item?.version===1&&item.origin===visit.origin
        &&item.patientId===patientId&&item.visitId===visit.visitId)
      &&JSON.stringify(Pp_growth(window.lastLoadedData))===JSON.stringify(record)&&Pp_writerCurrent(writer);
  }catch{return false}
}
function Pp_pacjent(){try{return window.sessionStorage.getItem("vildaCurrentPatientId")||window._vildaCurrentPatientId||null}catch{return null}}
function Pp_obcy(){if(!L)return!1;if(!Pp_writerCurrent(Pp_rootAuthority))return!0;const id=Pp_pacjent();if(Pp_wlasciciel===id)return!1;try{const p=window.VildaPanelPacjent;if(Pp_wlasciciel===null&&id&&p&&typeof p.nieaktualny=="function"&&typeof p.wlasciciel=="function"&&!p.nieaktualny()&&p.wlasciciel()===id){Pp_wlasciciel=id;return!1}}catch{}return!0}
function Pp_blokada(){if(B||Re()||!Pp_canWrite())return!0;try{const p=window.VildaPanelPacjent;return !!(window.__vildaPersistRestoring||window.__vildaLustroWpis||p&&typeof p.nieaktualny=="function"&&p.nieaktualny())}catch{return!0}}
function Pp_pauza(){try{return Math.max(0,Number(window.__vildaPersistPauseUntil||0)-Date.now())}catch{return 0}}
// P-PIERWSZY-WPIS: wiek z daty urodzenia i nazwisko z imieniem wpisuje kod, w trakcie obsługi prawdziwego
// zdarzenia (wpis, wybór albo kliknięcie). Taka wartość jest częścią wpisu lekarza i należy do niej ta sama
// kolejka. eventPhase wraca do 0 po obsłużeniu zdarzenia, więc późniejsze echa z kodu nadal są pomijane.
let Pp_wpis=null;
function Pp_zWpisu(e){return e.isTrusted===true||!!(Pp_wpis&&Pp_wpis.eventPhase>0)}
// „Wyczyść” na 2,5 s zamyka magazyn, żeby spóźniony zapis nie przywrócił usuniętych danych. Gdy czyszczenie
// już się wykonało i nie ma wybranej osoby, prawdziwy wpis w pole pacjenta to nowe dane, więc zamknięcie się
// kończy (tak samo robi wczytanie pacjenta). Zostaje pauza na resztę tego czasu: przyjmuje tylko wpisy lekarza.
const Pp_POLA=new Set([...Se,"firstName","lastName","dobInput","ageWeeks"]);
let Pp_wyczyszczono=false;
window.addEventListener?.("vilda:user-state-cleared",()=>{Pp_wyczyszczono=true});
function Pp_wpisPoWyczyszczeniu(e){
  if(!Pp_wyczyszczono)return;
  if(Re()){
    if(!Pp_POLA.has(e.target?.id)||Pp_pacjent()||window.__vildaPersistRestoring||window.__vildaLustroWpis||!Pp_canWrite())return;
    window.__vildaPersistPauseUntil=Math.max(Number(window.__vildaPersistPauseUntil||0),Number(window.__vildaPersistClearUntil||0));
    window.__vildaPersistClearUntil=0;
  }
  Pp_wyczyszczono=false;
}
["input","change","click"].forEach(type=>document.addEventListener(type,e=>{
  if(e.isTrusted!==true)return;
  Pp_wpis=e;
  if(type!=="click")Pp_wpisPoWyczyszczeniu(e);
},true));
function Pp_przyjmij(odUzytkownika){
  if(Pp_blokada())return false;
  // A genuinely current input starts from the current shared state after an
  // older same-patient queue expired. Never relabel that old queued root.
  if(L&&Pp_rootAuthority&&Pp_rootAuthority.panel&&!Pp_writerCurrent(Pp_rootAuthority))Ke();
  return !Pp_obcy()&&(!Z()||odUzytkownika&&Pp_pauza()>0);
}
function Re(){try{const e=A();return e&&typeof e.isClearInProgress=="function"?!!e.isClearInProgress():typeof window>"u"?!1:Number(window.__vildaPersistClearUntil||0)>Date.now()}catch{return!1}}function Z(){try{const e=A();if(e&&typeof e.isAutosaveSuppressed=="function")return!!e.isAutosaveSuppressed();if(typeof window>"u")return!1;const t=Date.now(),o=Number(window.__vildaPersistClearUntil||0),a=Number(window.__vildaPersistPauseUntil||0);return o>t||a>t}catch{return!1}}function lt(){const e=[];try{document.querySelectorAll("#advMeasurements .measure-row").forEach(t=>{const o=n=>{const i=t.querySelector(n);return i&&typeof i.value=="string"?i.value:""},a=n=>{const i=t.querySelector(n);return!!(i&&i.checked)};e.push({ageY:o(".adv-age-years"),ageM:o(".adv-age-months"),ht:o(".adv-height"),wt:o(".adv-weight"),boneAge:o(".adv-bone-age"),arrowEnabled:a(".adv-arrow-enable"),arrowComment:o(".adv-arrow-comment"),ghSync:t.getAttribute("data-gh-sync")==="true",ghId:t.getAttribute("data-gh-id")||"",...globalThis.VildaDataImportExport?.manualMeasurementDraftMetadata?.(t)})})}catch(t){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",t,{line:38084})}return Ae(e)}// P-CHIP-NAWIGACJA: brak bazy w jeszcze nieodtworzonym dokumencie nie jest
// poleceniem jej usunięcia. Kopia wspólna musi przetrwać start i pauzę odtworzenia.
let comparisonRestoreAttempted=false;
function comparisonRestorePending(){
  if(!comparisonRestoreAttempted)return true;
  try{
    const importer=window.VildaDataImportExport,dob=window.VildaDobAge;
    return window.__vildaPersistRestoring===true||
      !!(importer&&typeof importer.isMainSessionRestorePending==="function"&&importer.isMainSessionRestorePending())||
      !!(dob&&typeof dob.restorePending==="function"&&dob.restorePending());
  }catch{return true}
}
// P-SPOZYCIE-F5-PAL: PAL wybrany przez lekarza (karta „Szacowane spożycie energii”, „Zalecenia dietetyczne”, „Droga do normy”),
// gdy pacjent nie ma jeszcze karty w bazie. Bez tego śladu pierwsze przeliczenie po F5 brało go za wartość
// domyślną i podstawiało swoją. Pacjentowi z kartą PAL oddaje sesja wizyty, więc ślad go nie dotyczy.
// Kiedy PAL jest „wybrany”, rozstrzygają app.js (karta) i vilda_update_prep.js (plan); tu ta sama reguła.
const Pp_PAL=[["intakePal","__vildaIntakePalTouched","__vildaIntakePalDefault"],
  ["palFactor","__vildaPlanPalTouched","__vildaPlanPalDefault"]];
function Pp_zapiszWybranePal(stan){
  const globals=stan.globals,wybrane=Pp_pacjent()?{}:{...globals.wybranePal};
  if(!Pp_pacjent())for(const [id,wybor,domyslna] of Pp_PAL){
    const pole=document.getElementById(id);
    if(!pole)continue;
    const ostatnia=window[domyslna];
    if(pole.value&&(window[wybor]===true||typeof ostatnia==="string"&&pole.value!==ostatnia)){
      wybrane[id]=pole.value;
      // „Droga do normy” i zmiana wieku ustawiają pole bez zdarzenia, więc kopia pól może mieć dawną wartość.
      stan.byId={...stan.byId,[id]:pole.value};
    }else delete wybrane[id];
  }
  if(Object.keys(wybrane).length)globals.wybranePal=wybrane;
  else delete globals.wybranePal;
}
function Pp_przywrocWybranePal(globals,byId){
  if(Pp_pacjent())return;
  for(const [id,wybor,domyslna] of Pp_PAL){
    const pole=document.getElementById(id),pal=globals.wybranePal?.[id];
    if(!pole||typeof pal!=="string"||!pal||byId[id]!==pal)continue;
    // Listę PAL planu wypełnia dopiero pierwsze przeliczenie, dlatego tu powstaje dla odtworzonego wieku.
    const wiek=document.getElementById("age")?.value;
    if(id==="palFactor"&&pole.value!==pal&&wiek)window.energyPopulatePlanPalSelect?.(pole,{
      ageYears:Number(wiek),ageMonthsOpt:Number(document.getElementById("ageMonths")?.value||0),value:Number(pal)});
    if(pole.value!==pal)continue;
    window[wybor]=true;
    window[domyslna]=null;
  }
}
// P-SPOZYCIE-F5-DIETA: tak samo wracają dieta i strategia (redukcja albo stabilizacja) wybrane przez lekarza.
// Strategii nie ma w szkicu wizyty, a lista diet jest po F5 pusta do pierwszego przeliczenia planu.
const Pp_STRATEGIA={reduceToggle:"reduction",stabilizationToggle:"stabilization"};
function Pp_strategia(){
  const pola=Object.keys(Pp_STRATEGIA).map(id=>document.getElementById(id));
  if(!pola.every(Boolean))return null;
  return pola[0].checked===pola[1].checked?"":Pp_STRATEGIA[pola.find(pole=>pole.checked).id];
}
function Pp_zapiszWybranaDiete(stan){
  const globals=stan.globals,wybrana=Pp_pacjent()?{}:{...globals.wybranaDieta};
  if(!Pp_pacjent()&&document.getElementById("dietLevel")){
    delete wybrana.dietLevel;
    if(window.__vildaDietLevelTouched===true){
      // Pusta dieta: lekarz wybrał, ale dla obecnych danych plan nie ma żadnej.
      wybrana.dietLevel=window.VildaDataImportExport?.dietForSave?.().dietLevel||"";
      stan.byId={...stan.byId,dietLevel:wybrana.dietLevel};
    }
  }
  const strategia=Pp_pacjent()?null:Pp_strategia();
  if(strategia!==null){
    delete wybrana.strategia;
    if(strategia&&window.__vildaDietStrategyTouched===true){
      wybrana.strategia=strategia;
      stan.byId={...stan.byId,reduceToggle:strategia==="reduction",stabilizationToggle:strategia==="stabilization"};
    }
  }
  if(Object.keys(wybrana).length)globals.wybranaDieta=wybrana;
  else delete globals.wybranaDieta;
}
function Pp_przywrocWybranaDiete(globals,byId){
  if(Pp_pacjent())return;
  const {dietLevel,strategia}=globals.wybranaDieta||{},dieta=document.getElementById("dietLevel");
  if(dieta&&typeof dietLevel==="string"&&byId.dietLevel===dietLevel&&(!dieta.options.length||dieta.value===dietLevel))
    window.VildaDataImportExport?.keepChosenDiet?.(dietLevel);
  if(strategia&&Pp_strategia()===strategia)window.__vildaDietStrategyTouched=true;
}
// P-STRATEGIA-F5-WIZYTA: strategia wybrana w otwartej wizycie pacjenta z kartą. Zapis wizyty jej nie zawiera, więc ślad
// niesie identyfikatory pacjenta i wizyty. Wraca dopiero, gdy Gabinet potwierdzi wznowienie tej samej wizyty.
function Pp_otwartaWizyta(){
  const patientId=Pp_pacjent(),wizyta=patientId&&window.VildaHomeEncounter?.state?.(patientId);
  return wizyta&&wizyta.visitId&&(wizyta.mode==="new"||wizyta.mode==="edit")?{patientId,visitId:wizyta.visitId}:null;
}
function Pp_zapiszStrategieWizyty(stan){
  const globals=stan.globals,slad=globals.strategiaWizyty,wizyta=Pp_otwartaWizyta(),strategia=wizyta&&Pp_strategia();
  // Przed potwierdzeniem wznowienia i na stronie bez Gabinetu (DocPro, Klirens) ślad tego samego pacjenta czeka.
  if(slad&&(slad.patientId!==Pp_pacjent()||wizyta&&slad.visitId!==wizyta.visitId))delete globals.strategiaWizyty;
  if(!strategia||window.__vildaDietStrategyTouched!==true)return;
  globals.strategiaWizyty={...wizyta,strategia};
}
document.addEventListener("vilda:home-encounter-resumed",()=>{
  const wizyta=Pp_otwartaWizyta(),slad=se()[b]?.globals?.strategiaWizyty;
  if(!wizyta||!slad||slad.patientId!==wizyta.patientId||slad.visitId!==wizyta.visitId)return;
  // Wybór zrobiony już po odświeżeniu jest nowszy. Strategii niedostępnej dla obecnych danych nie przywracamy.
  if(window.__vildaDietStrategyTouched===true||Pp_strategia()===null)return;
  const pole=Object.keys(Pp_STRATEGIA).find(id=>Pp_STRATEGIA[id]===slad.strategia);
  if(!pole||document.getElementById(pole).disabled)return;
  for(const id of Object.keys(Pp_STRATEGIA))document.getElementById(id).checked=id===pole;
  window.__vildaDietStrategyTouched=true;
  window.debouncedUpdate?.();
});
function st(e){if(!(!e||typeof e!="object")){e.globals=e.globals&&typeof e.globals=="object"?e.globals:{};try{Pp_zapiszWybranePal(e);Pp_zapiszWybranaDiete(e);Pp_zapiszStrategieWizyty(e)}catch{}try{if(typeof window<"u"){const t=!!document.getElementById("advMeasurements"),o=Pp_free()&&!!document.getElementById("basicGrowthMeasurements"),a=!!document.getElementById("intakeMeasurements"),n=!!document.getElementById("foodRowsSection")||!!document.getElementById("addFoodRowBtn");if(t){const r=!!(window.advancedGrowthData&&typeof window.advancedGrowthData=="object"),d=lt(),f=r?ot(window.advancedGrowthData.measurements):[];r&&(e.globals.advancedGrowthData=j(window.advancedGrowthData)),d.length>0?e.globals.advancedGrowthRowsUI=d:f.length===0&&(e.globals.advancedGrowthRowsUI=[])}if(o&&(window.basicGrowthData&&typeof window.basicGrowthData=="object"?e.globals.basicGrowthData=j(window.basicGrowthData):e.globals.basicGrowthData=null),a){const r=Ee(),d=Array.isArray(window.intakeHistory)?ke(window.intakeHistory,{currentBasics:r,omitCurrentDuplicate:!!r}):[];e.globals.intakeHistory=d,typeof window.intakeEstimatedKcalPerDay=="number"&&isFinite(window.intakeEstimatedKcalPerDay)?e.globals.intakeEstimatedKcalPerDay=window.intakeEstimatedKcalPerDay:e.globals.intakeEstimatedKcalPerDay=null;try{const f=[];document.querySelectorAll("#intakeMeasurements .measure-row-intake").forEach(s=>{const c=g=>{const y=s.querySelector(g);return y&&typeof y.value=="string"?y.value:""},u=g=>{const y=s.querySelector(g);return!!(y&&y.disabled)};f.push({ageY:c(".intake-ageY"),ageM:c(".intake-ageM"),ht:c(".intake-ht"),wt:c(".intake-wt"),locked:s.dataset.locked==="true",disabled:{ageY:u(".intake-ageY"),ageM:u(".intake-ageM"),ht:u(".intake-ht"),wt:u(".intake-wt")},...Pp_intakeLink(s),ghId:String(typeof s.getAttribute=="function"&&s.getAttribute("data-gh-id")||"").trim()})});const w=Me(f,{currentBasics:r,omitLockedCurrent:!!r,omitCurrentDuplicate:!!r});w.length>0?e.globals.intakeRowsUI=w:d.length===0&&(e.globals.intakeRowsUI=[])}catch(f){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",f,{line:38188})}}const i=document.getElementById("dataToggleContainer");if(i&&z(e,i),n)try{const r=[],customIds=new Set();document.querySelectorAll(".food-row").forEach(d=>{
  if(d.dataset?.foodKind==="custom"){
    const item=window.VildaMacroPractice?.readCustomFoodRow?.(d);
    if(item&&!customIds.has(item.id)){r.push({kind:"custom",...item});customIds.add(item.id)}
    return;
  }
  const f=d.querySelector("select"),w=d.querySelector('input[type="number"]');
  if(f&&w)r.push({key:f.value||"",qty:(w.value||"").toString()});
}),e.globals.foodRows=r}catch(r){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",r,{line:38201})}if(window.VildaBoneAge&&typeof window.VildaBoneAge.capture=="function")e.globals.boneAgeContext=window.VildaBoneAge.capture();if(window.chartCreatorData&&typeof window.chartCreatorData=="object"&&(e.globals.chartCreatorData=j(window.chartCreatorData)),Array.isArray(window.ghTherapyPoints)&&(e.globals.ghTherapyPoints=j(window.ghTherapyPoints)),typeof window.currentVersion=="string"&&window.currentVersion?e.globals.clcrCurrentVersion=window.currentVersion:typeof window.currentVersion<"u"&&(e.globals.clcrCurrentVersion=String(window.currentVersion)),!!document.getElementById("prevSummaryWrap")||!!document.getElementById("prevSummaryCard")||!!document.getElementById("restoreStateBtn")){const r=window.lastLoadedData&&typeof window.lastLoadedData=="object"?j(Pp_growth(window.lastLoadedData))||Pp_growth(window.lastLoadedData):null;if(r)e.globals.loadedComparisonData=r,e.globals.hasUserModifiedAfterLoad=!!window.hasUserModifiedAfterLoad;else if(!comparisonRestorePending()){const d=document.getElementById("prevSummaryWrap"),f=document.getElementById("prevSummaryCard"),w=document.getElementById("restoreStateBtn"),s=!!(f&&f.dataset&&f.dataset.loaded==="true"||d&&d.dataset&&d.dataset.loaded==="true"),c=!!(w&&w.style&&w.style.display!=="none");!s&&!c&&(e.globals.loadedComparisonData=null,e.globals.hasUserModifiedAfterLoad=!1)}}}}catch(t){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",t,{line:38240})}}}function O(e){try{e==="save"&&F&&(clearTimeout(F),F=null),e==="force"&&N&&(clearTimeout(N),N=null),e==="element-refresh"&&D&&(clearTimeout(D),D=null)}catch(t){Ze("app:persistence","Nie uda\u0142o si\u0119 wyczy\u015Bci\u0107 timera autosave",t,{timerName:e})}}function $(e){const t=e||{};O("save"),O("force"),O("element-refresh"),t.dropQueuedElements!==!1&&(G.length=0)}function Ue(){
  O("element-refresh");
  G.splice(0).forEach(entry=>{
    if(!Pp_writerCurrent(entry.owner))return;
    try{ce(entry.element)}catch(error){E("app:persistence","Błąd scalenia opóźnionego autosave elementu",error)}
  });
}
function Fe(element){
  if(!element||!Pp_przyjmij(false))return false;
  const owner=Pp_captureWriter();if(!owner)return false;
  try{
    if(!G.some(entry=>entry.element===element))G.push({element:element,owner:owner});
    if(!D)D=setTimeout(()=>{D=null;Ue()},0);
    return true;
  }catch(error){E("app:persistence","Błąd kolejkowania opóźnionego autosave elementu",error);return false}
}
function de(reason){
  if(B||Re())return false;
  const owner=Pp_captureWriter();if(!owner)return false;
  O("force");
  N=setTimeout(()=>{
    N=null;if(!Pp_writerCurrent(owner))return;
    try{x({force:true,reason:reason||"coalesced-force-flush"})}
    catch(error){E("app:persistence","Błąd scalonego wymuszonego flush autosave",error,{reason:reason||null})}
  },Be);
  return true;
}
function rt(){return{step:"8Q-3",saveDebounceMs:De,forceFlushCoalesceMs:Be,hasPendingSaveTimer:!!F,hasPendingForceSaveTimer:!!N,hasPendingElementRefreshTimer:!!D,pendingElementRefreshCount:G.length}}/* P-POWLOKA-OBCY (2026-10-06): kopia stanu wspolnego zakolejkowana przy pierwszym zdarzeniu input (L) bywa starsza niz korzen zapisany pozniej przez inne moduly. Przy wczytaniu innego pacjenta wymuszony zapis x() oddawal wiec w korzeniu wzrost rodzicow (oraz wiek kostny i pola dojrzewania) POPRZEDNIEGO pacjenta, a vildaPersistRestoreAll wpisywal je do pustych pol nowego. Gq5r: dla szesciu kluczy dopelniania pustych pol (z wiekiem kostnym) bierzemy swiezy korzen, gdy zgadza sie on z polem w formularzu, a kopia z kolejki nie. Rejestr: docs/clinical/ALGORITHMS.md, P-POWLOKA-OBCY. */function Gq5r(a){try{const f=se();["advMotherHeight","advFatherHeight","advBoneAge","advTesticularVolume","advFamilyDelayedPuberty","advGrowthExclusion"].forEach(function(k){const el=document.getElementById(k);if(!el)return;const d=X(el),dv=d==null?"":String(d),fv=f[k]==null?"":String(f[k]),av=a[k]==null?"":String(a[k]);fv===dv&&av!==fv&&(a[k]=f[k]==null?"":f[k])})}catch{}}/* P-PERSIST-CURRENT-NAME: kolejka L moze poprzedzac pelny zapis formularza
   przez DOB/userData. Uzgadniamy wylacznie aliasy nazwy z tym samym aktualnym
   polem DOM; Pp_obcy() nadal odrzuca kolejke poprzedniej osoby przed tym krokiem.
   Nie kopiujemy innych danych ani nazwy z pamieci na stronie bez pola nazwy. */
function Pp_nazwa(a){
  try{
    const keys=["name","fullName"],byId=a[b]&&a[b].byId;
    const remove=function(k){delete a[k];if(byId)delete byId[k]};
    const vault=window.VildaVault;
    if(vault&&typeof vault.isUnlocked==="function"&&vault.isUnlocked()===false){keys.forEach(remove);return}
    const el=["name","fullName","advName",...(Pp_free()?["basicGrowthName"]:[])].map(function(id){return document.getElementById(id)}).find(Boolean);
    if(!el)return;
    const value=X(el);
    if(typeof value!=="string")return;
    const current=value.trim(),fresh=se();
    const cleared=current===""&&keys.every(function(k){return fresh[k]==null||typeof fresh[k]==="string"&&fresh[k].trim()===""});
    if(!cleared&&(!current||!keys.some(function(k){return typeof fresh[k]==="string"&&fresh[k].trim()===current})))return;
    keys.forEach(function(k){
      if(typeof fresh[k]==="string"&&fresh[k].trim()===current){a[k]=fresh[k];if(byId)byId[k]=fresh[k]}
      else remove(k);
    });
  }catch{}
}
/* P-PERSIST-CURRENT-AGE (2026-11-10): ta sama luka co P-PERSIST-CURRENT-NAME, dla wieku, miesiecy, masy
   i wzrostu. Kopia L powstaje przy pierwszym przyjetym zdarzeniu i poznaje wartosci tych pol tylko z
   przyjetych zdarzen. Pole ustawione z kodu, gdy autosave jest jeszcze wstrzymany (lata z daty urodzenia
   tuz przed koncem pauzy po wczytaniu pacjenta), trafia do DOM i przez userData do korzenia, ale nie do L.
   Zapis L (timer, pagehide) usuwal wtedy wiek z korzenia i przelicznik pokazywal "Uzupelnij wiek pacjenta".
   Uzgadniamy tylko klucze, ktorych L nie poznala z przyjetego zdarzenia (odziedziczone z migawki korzenia);
   przyjeta edycja uzytkownika zostaje, takze wobec pozniejszego echa w DOM. Bierzemy swiezy klucz i jego wpis
   byId tylko wtedy, gdy swiezy korzen go ma, zgadza sie on z aktualnym, NIEPUSTYM polem formularza, a kopia
   z kolejki nie. Pustej wartosci nie przenosimy: to zachowanie (kolejka moze dopisac starsza wartosc pola
   wyczyszczonego bez przyjetego zdarzenia) pozostaje jak dotad i jest opisane w rejestrze.
   Bez pola na stronie, przy zablokowanym sejfie i dla kolejki innej osoby (Pp_obcy wczesniej w x) nic nie
   zmieniamy; innych danych nie scalamy. Rejestr: docs/clinical/ALGORITHMS.md, P-PERSIST-CURRENT-AGE. */
var Pp_poznane=null;
function Pp_poznaj(k){
  try{
    if(!L)return;
    Pp_poznane||(Pp_poznane=new WeakMap());
    let known=Pp_poznane.get(L);
    if(!known){known=new Set();Pp_poznane.set(L,known)}
    known.add(k);
  }catch{}
}
function Pp_rdzen(a){
  try{
    const vault=window.VildaVault;
    if(vault&&typeof vault.isUnlocked==="function"&&vault.isUnlocked()===false)return;
    const known=Pp_poznane&&Pp_poznane.get(a);
    const fresh=se(),own=Object.prototype.hasOwnProperty;
    const freshById=fresh[b]&&typeof fresh[b]==="object"&&fresh[b].byId&&typeof fresh[b].byId==="object"?fresh[b].byId:{};
    const byId=a[b]&&a[b].byId;
    const text=function(v){return v==null?"":String(v)};
    ["age","ageMonths","weight","height"].forEach(function(k){
      if(known&&known.has(k))return;
      const el=document.getElementById(k);
      if(!el)return;
      const current=X(el);
      if(typeof current!=="string"||current==="")return;
      if(own.call(fresh,k)&&text(fresh[k])===current&&text(a[k])!==current)a[k]=fresh[k];
      if(byId&&own.call(freshById,k)&&text(freshById[k])===current&&text(byId[k])!==current)byId[k]=freshById[k];
    });
  }catch{}
}
function Pp_flushOwnedClcr(){
  if(!document.getElementById("clcrForm"))return;
  try{
    // This is an explicit writer boundary, never a presence/status read.
    const runtime=window.VildaClcrSessionRuntime,options={force:true,reason:"shared-state-flush"};
    if(runtime&&typeof runtime.saveNow==="function")return runtime.saveNow(options);
    if(typeof window.clcrSaveSessionNow==="function")return window.clcrSaveSessionNow(options);
    if(typeof window.saveClcrSession==="function")return window.saveClcrSession(options);
  }catch(error){E("app:persistence","Nie udało się zapisać bieżącej sesji Klirensu",error)}
}
function x(e){
  const force=!!(e&&e.force),owner=Pp_captureWriter();
  if(!owner||B||Re()||Pp_obcy()){Ke();return}
  if(Z()&&!force){L&&Pp_pauza()>0?ee():Ke();return}
  try{
    Ue();$({dropQueuedElements:false});
    // A queued element can invoke code that applies a different visit.
    if(!Pp_writerCurrent(owner)||Pp_obcy()){Ke();return}
    const queued=!!L,current=L||se();L=null;Pp_rootAuthority=null;
    const state=V(current);
    if(queued){Gq5r(state);Pp_nazwa(state);Pp_rdzen(state)}
    _e(state);re(state);const persisted=state[b];
    st(persisted);_e(state);re(state);
    if(!Pp_writerCurrent(owner))return;
    Pp_flushOwnedClcr();
    if(!Pp_writerCurrent(owner))return;
    const meaningful=ze(state);
    // Even read-only module hooks can re-enter and complete another visit.
    if(!Pp_writerCurrent(owner))return;
    // Unknown module data cannot authorize deleting the independent main draft.
    if(meaningful===false){Y();te("app:persistence-empty-autosave");return}
    persisted.updatedAtISO=new Date().toISOString();tt(state,{force:force});
  }catch(error){E("app:persistence","Nie udało się wykonać flushPersistNow",error,{force:force})}
}
function ee(){
  if(Pp_blokada()||Z()&&!(L&&Pp_pauza()>0))return;
  const owner=Pp_captureWriter();if(!owner)return;
  O("save");
  F=setTimeout(()=>{F=null;if(Pp_writerCurrent(owner))x()},Math.max(De,Pp_pauza()));
}
function ce(e,odUzytkownika){
  if(!e||!Pp_przyjmij(odUzytkownika))return;
  if(!Pp_free()&&[e.id,e.name].some(key=>/^(?:basicGrowth|growthBasic|growthCalculations|generateCentileChartBasic|toggleGrowthCalculations)/i.test(key)))return;
  const t=(e.tagName||"").toUpperCase();if(!(t==="INPUT"||t==="SELECT"||t==="TEXTAREA"))return;if(t==="INPUT"){const l=(e.type||"").toLowerCase();if(l==="button"||l==="submit"||l==="reset"||l==="file")return}const o=L||se();L||(Pp_wlasciciel=Pp_pacjent(),Pp_rootAuthority=Pp_captureWriter()),L=V(o),re(L);const a=L[b],n=(e.type||"").toLowerCase();if(n==="radio"){if(e.name){const l=X(e);if(l!==null&&(a.radio[e.name]=l),e.name==="dataSource"){const r=document.getElementById("dataToggleContainer");r&&z(a,r)}}e.id&&(a.byId[e.id]=!!e.checked,z(a,e)),ee();return}if(n==="checkbox"){const l=X(e);if(e.id)a.byId[e.id]=l,Se.has(e.id)&&(L[e.id]=l,Pp_poznaj(e.id)),z(a,e);else if(e.name){let r=null;try{r=document.querySelectorAll('input[type="checkbox"][name="'+me(e.name)+'"]')}catch{r=null}if(r&&r.length>1){const d=[];r.forEach(f=>{f&&f.checked&&d.push(f.value||"on")}),a.byName[e.name]=d}else a.byName[e.name]=l}ee();return}const i=X(e);e.id?(a.byId[e.id]=i,Se.has(e.id)&&(L[e.id]=i,Pp_poznaj(e.id)),e.id==="name"&&(L.fullName=i,a.byId.fullName=i),e.id==="fullName"&&(L.name=i,a.byId.name=i),z(a,e)):e.name&&(a.byName[e.name]=i),ee()}function Ne(e){try{if(!e||typeof e.closest!="function")return!1;if(e.closest("#advMeasurements"))return!0;const t=e.id||"";return t==="advMotherHeight"||t==="advFatherHeight"||t==="advBoneAge"||t==="advTesticularVolume"||t==="advFamilyDelayedPuberty"||t==="advGrowthExclusion"}catch{return!1}}document.addEventListener("input",function(e){const t=e.target;try{ce(t,Pp_zWpisu(e))}catch(o){E("app:persistence","B\u0142\u0105d autosave przy zdarzeniu input",o)}try{Fe(t),Ne(t)&&de("advanced-growth-critical-input")}catch(o){E("app:persistence","B\u0142\u0105d planowania autosave przy zdarzeniu input",o)}},!0),document.addEventListener("change",function(e){const t=e.target;try{ce(t,Pp_zWpisu(e))}catch(o){E("app:persistence","B\u0142\u0105d autosave przy zdarzeniu change",o)}try{Fe(t),Ne(t)&&de("advanced-growth-critical-change")}catch(o){E("app:persistence","B\u0142\u0105d planowania autosave przy zdarzeniu change",o)}},!0),document.addEventListener("click",function(e){try{const t=e.target;if(!t||typeof t.closest!="function")return;(t.closest("#advAddMeasurementBtn")||t.closest("#advMeasurements .remove-measure"))&&de("advanced-growth-measurement-list-click")}catch(t){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",t,{line:38402})}},!0);function ue(e){try{var t=typeof window<"u"?window.VildaVault:null,o=!!(t&&typeof t.isUnlocked=="function"&&t.isUnlocked());if(o||typeof window>"u"||!Pp_canClearLockedIdentity())return;["localStorage","sessionStorage"].forEach(function(a){try{var n=window[a];if(!n)return;var i=n.getItem("sharedUserData");if(!i)return;var l;try{l=JSON.parse(i)}catch{return}if(!l||typeof l!="object"||l.name==null&&l.fullName==null&&l.nameLocked==null)return;delete l.name,delete l.fullName,delete l.nameLocked;try{n.setItem("sharedUserData",JSON.stringify(l))}catch(r){E("app:persistence","B\u0142\u0105d usuni\u0119cia name z sharedUserData/"+a+" ("+(e||"")+")",r)}}catch{}})}catch(a){try{E("app:persistence","B\u0142\u0105d clearLockedNameInShared ("+(e||"")+")",a)}catch{}}}try{typeof window<"u"&&(window.vildaPersistScheduleSave=ee,window.vildaPersistFlushNow=x,window.vildaGetPersistAutosaveCoalescingSnapshot=rt,window.vildaPersistRestoreAll=Ye,window.vildaPersistRestoreFinishNow=Sp_dokoncz,window.__vildaPersistInvalidatePendingRoot=Ke,window.addEventListener("pagehide",function(){try{x({force:!0})}catch(e){E("app:persistence","B\u0142\u0105d flushPersistNow przy pagehide",e)}ue("pagehide")},!0),window.addEventListener("beforeunload",function(){try{x({force:!0})}catch(e){E("app:persistence","B\u0142\u0105d flushPersistNow przy beforeunload",e)}ue("beforeunload")},!0)),typeof document<"u"&&document.addEventListener("visibilitychange",function(){var e=!1;try{e=document.visibilityState==="hidden",e&&x({force:!0})}catch(t){E("app:persistence","B\u0142\u0105d flushPersistNow przy visibilitychange",t)}e&&ue("visibilitychange-hidden")},!0)}catch(e){E("app:persistence","Nie uda\u0142o si\u0119 podpi\u0105\u0107 awaryjnych listener\xF3w persistence",e)}function Ge(e,t,o){if(!e)return;const a=(e.tagName||"").toUpperCase();if(!(a==="INPUT"||a==="SELECT"||a==="TEXTAREA"))return;const n=(e.type||"").toLowerCase();if(n==="radio")return;if(n==="checkbox"){const l=t===!0||t==="true"||t===1||t==="1";e.checked!==l&&(e.checked=l,o.push(e));return}const i=t==null?"":String(t);e.value!==i&&(e.value=i,o.push(e))}
function Oe(e){
  if(Pp_currentLegacyComparison(e))return true;
  try{const t=typeof window<"u"?window.VildaDataImportExport:null;if(t&&typeof t.hasMeaningfulMainSessionData=="function")return!!t.hasMeaningfulMainSessionData(e)}catch{}try{if(!e||typeof e!="object"||e.version!==1)return!1;const t=f=>typeof f=="string"&&f.trim().length>0,o=f=>{if(f==null||f==="")return!1;const w=Number(f);return Number.isFinite(w)&&w>0};if(t(e.name))return!0;const a=e.user&&typeof e.user=="object"?e.user:{};if(o(a.age)||o(a.ageMonths)||o(a.weight)||o(a.height)||o(a.waist)||o(a.hip))return!0;const n=e.advanced&&typeof e.advanced=="object"?e.advanced:{};if(o(n.boneAgeYears)||o(n.motherHeight)||o(n.fatherHeight)||t(n.testicularVolume)||t(n.familyDelayedPuberty)||t(n.growthExclusion))return!0;const i=n.data&&typeof n.data=="object"?n.data:{};if(Array.isArray(i.measurements)&&i.measurements.length>0)return!0;const l=Pp_free()&&e.growthBasic&&e.growthBasic.data&&typeof e.growthBasic.data=="object"?e.growthBasic.data:{};if(Array.isArray(l.measurements)&&l.measurements.length>0)return!0;const r=e.intake&&typeof e.intake=="object"?e.intake:{};if(Array.isArray(r.history)&&r.history.length>0||o(r.estKcalPerDay))return!0;const d=e.foods&&typeof e.foods=="object"?e.foods:{};if(Array.isArray(d.snacks)&&d.snacks.length>0||Array.isArray(d.meals)&&d.meals.length>0||Array.isArray(d.custom)&&d.custom.some(isValidCustomFood)||Array.isArray(e.ghTherapyPoints)&&e.ghTherapyPoints.length>0)return!0}catch{return!1}return!1}function R(e){return typeof e=="string"&&e.trim().length>0}function P(e){if(e==null||e==="")return!1;const t=Number(e);return Number.isFinite(t)&&t>0}function dt(e){return Array.isArray(e)&&e.length>0}function xe(e){return Array.isArray(e)?e.some(t=>!t||typeof t!="object"?!1:P(t.ageMonths)||P(t.ageYears)||P(t.height)||P(t.weight)||P(t.boneAgeYears)||t.arrowEnabled===!0||R(t.arrowComment)||t.ghSync===!0||R(t.ghId)):!1}function He(e){return!e||typeof e!="object"?!1:xe(e.measurements)?!0:P(e.currentAgeMonths)||P(e.currentHeight)||P(e.currentWeight)||P(e.boneAgeMonths)||e.currentArrowEnabled===!0||R(e.currentArrowComment)}function isValidCustomFood(item){return !!M()?.VildaFoodSummary?.normalizeCustomFood?.(item)}
function ct(e){return Array.isArray(e)&&e.some(t=>{if(!t||typeof t!="object")return!1;if(t.kind==="custom")return isValidCustomFood(t);const o=Number(t.qty);return R(t.key)&&Number.isFinite(o)&&o>0})}function Ve(e,t){return Array.isArray(e)?e.some(o=>!o||typeof o!="object"?!1:(Array.isArray(t)?t:Object.keys(o)).some(n=>R(o[n])||P(o[n]))):!1}function ze(e,t){
  const o=t&&typeof t=="object"?t:{};let unavailable=false;
  if(!o.skipDomCollect){
    const api=typeof window<"u"?window.VildaDataImportExport:null;
    if(api&&typeof api.hasMeaningfulMainSessionData=="function"){
      // A presence check must not allocate visit identity or flush a module.
      if(typeof api.captureCurrentUserDataReadOnly=="function")try{
        const current=api.captureCurrentUserDataReadOnly();
        if(!current||typeof current!=="object")unavailable=true;
        else if(api.hasMeaningfulMainSessionData(current))return!0;
      }catch{unavailable=true}
      // Preserve the normal collector's independent renal-session check. An
      // owned renal form instead decides from its current read-only capture.
      try{
        const persistence=A();
        if(!document.getElementById("clcrForm")&&persistence&&typeof persistence.readClcrSession=="function"
          &&api.hasMeaningfulMainSessionData({version:1,clcr:persistence.readClcrSession()}))return!0;
      }catch{unavailable=true}
    }
  }
  try{const a=e&&typeof e=="object"?e:{},n=a[b]&&typeof a[b]=="object"?a[b]:{},i=n.byId&&typeof n.byId=="object"?n.byId:{},l=n.globals&&typeof n.globals=="object"?n.globals:{},r=d=>Object.prototype.hasOwnProperty.call(a,d)?a[d]:i[d];if(Ce().some(d=>R(r(d)))||["age","ageMonths","weight","height","waistCm","hipCm","advBoneAge","advMotherHeight","advFatherHeight","palFactor","heartRate","hrTemperature","bpSystolic","bpDiastolic","adultHeartRate","adultBpSystolic","adultBpDiastolic","respiratoryRateInput","respTemperature","headCircumference","chestCircumference","headCircumDS"].some(d=>P(r(d)))||["advTesticularVolume","advFamilyDelayedPuberty","advGrowthExclusion","pwzNumber","bisphosIndication","bisphosDrug","bisphosDoseNumber"].some(d=>R(r(d)))||He(l.advancedGrowthData)||Pp_free()&&He(l.basicGrowthData)||xe(l.intakeHistory)||Ve(l.advancedGrowthRowsUI,["ageY","ageM","ht","wt","boneAge","arrowComment"])||Ve(l.intakeRowsUI,["ageY","ageM","ht","wt"])||P(l.intakeEstimatedKcalPerDay)||ct(l.foodRows)||dt(l.ghTherapyPoints))return!0}catch{return unavailable?null:!1}return unavailable?null:!1
}
function te(e){$(),L=null;try{const t=A();if(t&&typeof t.clearShared=="function")t.clearShared({markClear:!1,source:e||"app:persistence-empty-shared"});else if(typeof window<"u"){try{window.sessionStorage&&window.sessionStorage.removeItem("sharedUserData")}catch{}try{window.localStorage&&window.localStorage.removeItem("sharedUserData")}catch{}}}catch(t){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",t,{feature:"persist:clear-shared-autosave-residue",source:e||"unknown"})}try{const t=A();t&&typeof t.clearMainSession=="function"?t.clearMainSession():typeof window<"u"&&window.sessionStorage&&window.sessionStorage.removeItem("vildaMainSessionV1")}catch(t){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",t,{feature:"persist:clear-main-session-autosave-residue",source:e||"unknown"})}}function Y(){try{window.lastLoadedData=null}catch{}try{window.prevMeasurementInfo=null}catch{}try{window.hasUserModifiedAfterLoad=!1}catch{}try{window.sessionStorage.removeItem("vildaPrevSummaryPid")}catch{}try{window.sessionStorage.removeItem("vildaPrevSummaryAnchor")}catch{}try{window.sessionStorage.removeItem("vildaLoadChoiceV1")}catch{}try{const e=document.getElementById("restoreStateBtn");e&&(e.style.display="none");const t=document.getElementById("prevSummaryWrap"),o=document.getElementById("prevSummaryCard"),n=document.getElementById("prevSummaryContent");[t,o].forEach(i=>{i&&(i.style.display="none",i.dataset&&Object.prototype.hasOwnProperty.call(i.dataset,"loaded")&&delete i.dataset.loaded)}),n&&(typeof le=="function"?le(n):n.innerHTML="")}catch(e){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",e,{feature:"persist:reset-loaded-comparison-ui-residue"})}}function ut(e,t,o){try{if(!o||typeof o!="object")return;const a=o.loadedComparisonData;if(!a||typeof a!="object"||Oe(a))return;o.loadedComparisonData=null,o.hasUserModifiedAfterLoad=!1,e&&typeof e=="object"&&e.sexLocked&&delete e.sexLocked,t&&t.byId&&typeof t.byId=="object"&&delete t.byId.sex;try{const n=document.getElementById("sex");n&&(n.disabled=!1)}catch{}}catch(a){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",a,{feature:"persist:normalize-empty-loaded-comparison"})}}/* P-SPOZYCIE-POWROT (polecenie wlasciciela 2026-10-13): koncowy krok odtworzenia (parowanie wierszy zaawansowane-spozycie, uzgodnienie historii wzrastania, przeliczenie, zaplanowanie zapisu) idzie jak dotad w setTimeout(0), ale przez kolejke. Panel powloki pokazywany zaraz po odtworzeniu malowal klatke miedzy odtworzeniem kart a tym krokiem: karta "Szacowane spozycie energii" bez wiersza historii (pusty wiersz dorabia dopiero parowanie), tresc pod nia podjezdzala na klatke w gore o 143 px na desktopie i 252 px na telefonie. vildaPersistRestoreFinishNow() wykonuje zakolejkowane kroki od razu: powloka wola ja przy pokazaniu panelu (Gp_p), po odtworzeniu sesji, wiec kolejnosc zostaje (stan wspolny, sesja, krok koncowy), a parowanie konczy sie przed pierwsza klatka. Kazdy krok wykonuje sie raz, timer potem nic nie robi. Start strony i odswiezanie ukrytych paneli w tle (It) bez zmian; krok zalegly po odswiezeniu w tle konczy sie od razu dopiero, gdy powloka pokazuje panel. Rejestr: docs/clinical/ALGORITHMS.md, P-SPOZYCIE-POWROT. */var Sp_kolejka=null;function Sp_odloz(f){let z=!1;const g=()=>{if(z)return;z=!0;const k=Sp_kolejka?Sp_kolejka.indexOf(g):-1;k>=0&&Sp_kolejka.splice(k,1);f()};(Sp_kolejka||(Sp_kolejka=[])).push(g);setTimeout(g,0)}function Sp_dokoncz(){Sp_kolejka&&Sp_kolejka.slice().forEach(g=>g())}function Ye(){
  const html = window.VildaHtml;
  return html && typeof html.withResultRefreshBatch === "function"
    ? html.withResultRefreshBatch(restoreSharedStateImmediately)
    : restoreSharedStateImmediately();
}

// Do not consume a shared draft before its account and plan are known.
// Re-read from storage on resume. A patient load or clear wins over startup.
let Pp_waiting=false;
function Pp_cancelWait(){
  if(!Pp_waiting)return;
  Pp_waiting=false;
  document.removeEventListener?.("vilda:growth-mode-changed",Pp_resume);
  document.removeEventListener?.("vilda:user-state-cleared",Pp_cancelWait);
  document.removeEventListener?.("vilda:patient-loaded",Pp_cancelWait);
  document.removeEventListener?.("vilda:growth-editor-released",Pp_cancelWait);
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
      document.addEventListener("vilda:growth-editor-released",Pp_cancelWait);
    }
    return;
  }
  Pp_cancelWait();
  /* P-POWLOKA-ID (2026-09-30): panel powloki trzymal wlasny window._vildaCurrentPatientId, ktory zostawal przy poprzednim pacjencie, gdy inny panel wczytal kolejnego - wspolna jest tylko sesja karty (sessionStorage vildaCurrentPatientId). Odtworzenie wspolnego stanu przyjmuje wiec pacjenta z sesji karty, zanim cokolwiek (porownanie, zapis, notatki) siegnie po identyfikator; pusta sesja niczego nie zeruje. Rejestr: docs/clinical/ALGORITHMS.md, P-POWLOKA-ID. */try{const Bp0=window.sessionStorage.getItem("vildaCurrentPatientId");typeof Bp0=="string"&&Bp0&&window._vildaCurrentPatientId!==Bp0&&(window._vildaCurrentPatientId=Bp0)}catch{}let e=V(se()),t=e[b]||{};const o=[];let a=t.globals&&typeof t.globals=="object"?t.globals:{};ut(e,t,a);
// A shared restore is a reader. An empty alias model must not delete a
// valid main draft, or another pane's load choice and comparison anchors.
if(!ze(e,{skipDomCollect:true})){
  if(!Pp_canWrite()||Pp_hasRestorableMainSession())return;
  // P-PRO-HISTORY: only that read shows a draft of another plan. Its data stay
  // until the doctor discards them. A preference-only draft is still removed.
  if(Pp_pending()&&window.VildaDataImportExport?.growthConflictContent?.()!=="empty")return;
  te("app:persistence-empty-restore");Y();e=V({});t=e[b]||{};a={};
}
// Ta sama zwalidowana baza, której poniżej używa podsumowanie, musi poprzedzić
// wpisy pól: ich input i rehydrate uruchamiają od razu wiek z daty urodzenia.
const restoredComparison=Oe(a.loadedComparisonData)?j(a.loadedComparisonData)||a.loadedComparisonData:null;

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
comparisonRestoreAttempted=true;
try{window.lastLoadedData=restoredComparison;window.hasUserModifiedAfterLoad=!!(restoredComparison&&a.hasUserModifiedAfterLoad)}catch{}
try{typeof window<"u"&&(window.__vildaSuspendAdvIntakeSync=!0,window.__vildaSuspendGrowthHistoryCrossSync=!0,window.__vildaPersistRestoring=!0,window.__vildaSuspendIntakeUserReset=!0)}catch(n){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",n,{line:38473})}B=!0,Ke();try{{const n=t.datasetById&&typeof t.datasetById=="object"?t.datasetById:{};Object.keys(n).forEach(s=>{const c=document.getElementById(s);c&&it(c,n[s])});const i=t.byId&&typeof t.byId=="object"?t.byId:{};Object.keys(i).forEach(s=>{const c=document.getElementById(s);c&&Ge(c,i[s],o)});
Pp_przywrocWybranePal(a,i);
Pp_przywrocWybranaDiete(a,i);
/* userData.js reads the shared name once, at DOMContentLoaded, before the plan
   is known. The saved controls keep it only under Start's "name" key, so fill
   the renal alias here, from the same accepted root. The root name is written
   at once and the saved control later, so the root goes first. ue() deletes the
   root name when the browser tab is hidden while this frame is still locked.
   The saved control stays, and Start restores its own field from it, so only
   then it is used, for a signed-in account. An earlier entry is replaced like
   the other shared fields: the name belongs to these values. */
if(!Object.prototype.hasOwnProperty.call(i,"fullName")){const c=document.getElementById("fullName"),n=Object.prototype.hasOwnProperty.call(e,"name")?e.name:window.VildaVault?.isUnlocked?.()===true?i.name:null;c&&typeof n==="string"&&n.trim()&&Ge(c,n,o)}
const l=t.radio&&typeof t.radio=="object"?t.radio:{};Object.keys(l).forEach(s=>{const c=l[s];if(c==null)return;let u=null;try{u=document.querySelectorAll('input[type="radio"][name="'+me(s)+'"]')}catch{u=null}!u||u.length===0||u.forEach(g=>{const y=g.value===String(c);g.checked!==y&&(g.checked=y,o.push(g))})});const r=t.byName&&typeof t.byName=="object"?t.byName:{};Object.keys(r).forEach(s=>{const c=document.getElementsByName(s);if(!c||!c.length)return;const u=r[s];if(Array.isArray(u))Array.from(c).forEach(g=>{if(!g||(g.type||"").toLowerCase()!=="checkbox")return;const y=u.includes(g.value||"on");g.checked!==y&&(g.checked=y,o.push(g))});else{const g=c[0];Ge(g,u,o)}});const d=Ae(a.advancedGrowthRowsUI);if(d.length&&typeof window.vildaRehydrateAdvancedRowsUI=="function")try{const s=window.vildaRehydrateAdvancedRowsUI;typeof s=="function"&&s(d)}catch(s){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",s,{line:38548})}else if(a.advancedGrowthData&&typeof a.advancedGrowthData=="object"){try{window.advancedGrowthData=j(a.advancedGrowthData)||a.advancedGrowthData}catch(s){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",s,{line:38550})}try{const s=window.vildaRehydrateAdvancedFromState;typeof s=="function"&&s()}catch(s){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",s,{line:38554})}}if(Pp_free()&&a.basicGrowthData&&typeof a.basicGrowthData=="object"){try{window.basicGrowthData=j(a.basicGrowthData)||a.basicGrowthData}catch(s){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",s,{line:38558})}try{const s=window.vildaRehydrateBasicGrowthFromState;typeof s=="function"&&s()}catch(s){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",s,{line:38562})}}const f=Ee(),w=Me(a.intakeRowsUI,{currentBasics:f,omitLockedCurrent:!!f,omitCurrentDuplicate:!!f});if(w.length&&typeof window.intakeAddRow=="function")try{const s=document.getElementById("intakeMeasurements");if(s&&le(s),f)try{window.intakeAddRow({ageMonths:f.ageMonths,height:f.height,weight:f.weight})}catch{window.intakeAddRow()}w.forEach(c=>{try{window.intakeAddRow();const u=document.querySelectorAll("#intakeMeasurements .measure-row-intake"),g=u[u.length-1];if(!g||!c)return;const y=(K,ae)=>{const H=g.querySelector(K);H&&(H.value=ae==null?"":String(ae),o.push(H))},I=(K,ae)=>{const H=g.querySelector(K);H&&(H.disabled=!!ae)},pt=K=>{K?g.dataset.locked="true":delete g.dataset.locked};y(".intake-ageY",c.ageY),y(".intake-ageM",c.ageM),y(".intake-ht",c.ht),y(".intake-wt",c.wt),c.disabled&&typeof c.disabled=="object"&&(I(".intake-ageY",c.disabled.ageY),I(".intake-ageM",c.disabled.ageM),I(".intake-ht",c.disabled.ht),I(".intake-wt",c.disabled.wt));/* P-GH-TOZSAMOSC rata 2: lustro punktu terapii GH w tabeli spozycia wraca ze swoja tozsamoscia, zeby parowanie zlaczylo je z wierszem GH po identyfikatorze, a nie dorobilo z niego wiersza recznego. */
const link=Pp_intakeLink(c);
if(link?.uid)g.setAttribute?.("data-measurement-uid",link.uid);
if(link?.dateISO)g.setAttribute?.("data-measurement-date",link.dateISO);
typeof c.ghId=="string"&&c.ghId.trim()&&typeof g.setAttribute=="function"&&(g.setAttribute("data-gh-id",c.ghId.trim()),g.setAttribute("data-gh-sync","true"));const wt=!f&&!!(c.locked||c.disabled&&c.disabled.ageY&&c.disabled.ageM&&c.disabled.ht&&c.disabled.wt);pt(wt)}catch(u){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",u,{line:38627})}}),f&&typeof k=="function"&&k(),typeof window.updateIntakeRemoveButtons=="function"&&window.updateIntakeRemoveButtons(),typeof window.calcEstimatedIntake=="function"&&window.calcEstimatedIntake()}catch(s){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",s,{line:38635})}else if(Array.isArray(a.intakeHistory)){try{window.intakeHistory=ke(j(a.intakeHistory)||a.intakeHistory,{currentBasics:f,omitCurrentDuplicate:!!f})}catch(s){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",s,{line:38642})}try{typeof a.intakeEstimatedKcalPerDay=="number"&&isFinite(a.intakeEstimatedKcalPerDay)&&(window.intakeEstimatedKcalPerDay=a.intakeEstimatedKcalPerDay)}catch(s){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",s,{line:38647})}try{const s=window.vildaRehydrateIntakeFromState;typeof s=="function"&&s((document.getElementById("intakePal")||{}).value||null)}catch(s){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",s,{line:38651})}}let customFoodChanged=false;if(Array.isArray(a.foodRows)){try{document.querySelectorAll(".food-row").forEach(s=>{customFoodChanged=true;s.remove()})}catch(s){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",s,{line:38658})}try{const customIds=new Set(),list=document.getElementById("foodList");
const create=window.VildaMacroPractice?.createFoodRow;
const target=list&&typeof create==="function"&&list.ownerDocument?.createDocumentFragment?list.ownerDocument.createDocumentFragment():list;
a.foodRows.forEach(s=>{
  if(!s||typeof s!="object")return;
  if(s.kind==="custom"){
    const item=window.VildaFoodSummary?.normalizeCustomFood?.(s);
    if(!list||!item||customIds.has(item.id))return;
    const row=window.VildaMacroPractice?.createCustomFoodRow?.(item);
    if(row){target.appendChild(row);customIds.add(item.id);customFoodChanged=true}
    return;
  }
  if(!list)return;
  const c=Xe(s.key||""),selected=et[c]?c:"snickers";
  let g;
  if(typeof create==="function"){
    g=create(selected);
    if(g)target.appendChild(g);
  }else if(typeof window.addFoodRow==="function"){
    const previous=list.lastElementChild;
    g=window.addFoodRow(c);
    if(typeof g?.querySelector!=="function")g=list.lastElementChild!==previous?list.lastElementChild:null;
  }
  if(!g)return;customFoodChanged=true;const y=g.querySelector("select"),I=g.querySelector('input[type="number"]');y&&(y.value=selected),I&&s.qty!=null&&(I.value=String(s.qty)),y&&o.push(y),I&&o.push(I)});if(target!==list&&target.childNodes.length)list.appendChild(target)}catch(s){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",s,{line:38676})}}if(a.clcrCurrentVersion&&typeof window.setVersion=="function")try{window.setVersion(a.clcrCurrentVersion)}catch(s){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",s,{line:38681})}if(a.chartCreatorData&&typeof a.chartCreatorData=="object")try{window.chartCreatorData=j(a.chartCreatorData)||a.chartCreatorData}catch{}if(Array.isArray(a.ghTherapyPoints))try{window.ghTherapyPoints=j(a.ghTherapyPoints)||a.ghTherapyPoints,$e(window.ghTherapyPoints),typeof window.refreshGHTherapyMonitor=="function"&&window.refreshGHTherapyMonitor()}catch(s){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",s,{line:38692})}}try{Le(e)}catch(n){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",n,{line:38697})}/* Wiek oznaczenia BA wraca po polach i globalach, przed obliczeniami; osobny kontekst nie zalezy od przeliczenia karty. */try{const BAK=window.VildaBoneAge;if(BAK&&typeof BAK.restoreContext=="function"){let BAKContext=a.boneAgeContext||a.advancedGrowthData&&a.advancedGrowthData.boneAgeContext;if(!BAKContext&&typeof BAK.readPayload=="function")BAKContext=BAK.readPayload({user:{age:(document.getElementById("age")||{}).value,ageMonths:(document.getElementById("ageMonths")||{}).value},advanced:{boneAgeYears:(document.getElementById("advBoneAge")||{}).value,data:a.advancedGrowthData}});BAK.restoreContext(BAKContext)}}catch{}try{o.forEach(n=>{try{n.dispatchEvent(new Event("input",{bubbles:!0}))}catch(i){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",i,{line:38702})}try{n.dispatchEvent(new Event("change",{bubbles:!0}))}catch(i){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",i,{line:38703})}})}catch(n){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",n,{line:38705})}try{if(customFoodChanged)window.VildaFoodSummary?.refreshCardOnly?.({preserveViewport:true});typeof window.debouncedUpdate=="function"?window.debouncedUpdate():typeof window.update=="function"&&window.update()}catch(n){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",n,{line:38714})}try{typeof window.calculateGrowthAdvanced=="function"&&window.calculateGrowthAdvanced()}catch(n){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",n,{line:38719})}try{const n=document.getElementById("name"),i=document.getElementById("advName");if(n&&i){const u=(i.value||"").trim(),g=(n.value||"").trim();if(!u&&g){i.value=g;try{(e&&typeof e.nameLocked<"u"?e.nameLocked:n.disabled)&&(i.disabled=!0)}catch(y){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",y,{line:38766})}try{i.dispatchEvent(new Event("input",{bubbles:!0}))}catch(y){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",y,{line:38767})}}else if(u&&!g){n.value=u;try{n.dispatchEvent(new Event("input",{bubbles:!0}))}catch(y){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",y,{line:38775})}}}const l=document.getElementById("sex");if(l){const u=e&&String(e.sex||"").toUpperCase()==="F"?"F":e&&String(e.sex||"").trim()!==""?"M":"";u&&l.value!==u&&(l.value=u);try{e&&e.sexLocked&&(l.disabled=!0)}catch(g){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",g,{line:38793})}}const r=document.getElementById("advMotherHeight");if(r&&(r.value===""||r.value==null)){const u=e.advMotherHeight;if(u!=null&&u!==""){r.value=String(u);try{r.dispatchEvent(new Event("input",{bubbles:!0}))}catch(g){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",g,{line:38801})}}}const d=document.getElementById("advFatherHeight");if(d&&(d.value===""||d.value==null)){const u=e.advFatherHeight;if(u!=null&&u!==""){d.value=String(u);try{d.dispatchEvent(new Event("input",{bubbles:!0}))}catch(g){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",g,{line:38809})}}}const f=document.getElementById("advTesticularVolume");if(f&&(f.value===""||f.value==null)){const u=e.advTesticularVolume;if(u!=null&&u!==""){f.value=String(u);try{f.dispatchEvent(new Event("change",{bubbles:!0}))}catch(g){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",g,{line:38817})}}}const w=document.getElementById("advFamilyDelayedPuberty");if(w&&(w.value===""||w.value==null)){const u=e.advFamilyDelayedPuberty;if(u!=null&&u!==""){w.value=String(u);try{w.dispatchEvent(new Event("change",{bubbles:!0}))}catch(g){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",g,{line:38825})}}}const s=document.getElementById("advGrowthExclusion");if(s&&(s.value===""||s.value==null)){const u=e.advGrowthExclusion;if(u!=null&&u!==""){s.value=String(u);try{s.dispatchEvent(new Event("change",{bubbles:!0}))}catch(g){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",g,{line:38833})}}}const c=document.getElementById("advBoneAge");if(c){const u=e&&e.advBoneAge!=null?String(e.advBoneAge).trim():"",g=(c.value||"").trim();if(u!==""&&g!==u){c.value=u;try{c.dispatchEvent(new Event("input",{bubbles:!0}))}catch(y){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",y,{line:38847})}try{c.dispatchEvent(new Event("change",{bubbles:!0}))}catch(y){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",y,{line:38848})}}}}catch(n){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",n,{line:38851})}try{Le(e)}catch(n){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",n,{line:38853})}try{const i=restoredComparison;/* P-TOZSAMOSC: po „Odtworz zapis" F5 nie wraca do stanu „nowa wizyta" (bez podsumowania poprzedniego pomiaru i bez przycisku odtworzenia) */let Bt0=null;try{Bt0=window.sessionStorage.getItem("vildaLoadChoiceV1")}catch{}if(i){try{window.lastLoadedData=i}catch(l){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",l,{line:38860})}try{window.hasUserModifiedAfterLoad=!!a.hasUserModifiedAfterLoad}catch(l){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",l,{line:38861})}try{Bt0!=="restore"&&typeof v=="function"&&v(null,!0)}catch(l){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",l,{line:38866})}try{typeof m=="function"&&Bt0!=="restore"?window.prevMeasurementInfo=m(i):window.prevMeasurementInfo=null}catch{try{window.prevMeasurementInfo=null}catch(r){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",r,{line:38874})}}try{let l=Bt0==="new";if(window.hasUserModifiedAfterLoad||Bt0==="restore"){Q();const r=document.getElementById("restoreStateBtn");r&&(r.style.display="none")}else if(l){we();const r=document.getElementById("restoreStateBtn");r&&(r.style.display="none")}else we(),typeof ye=="function"&&ye()}catch(l){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",l,{line:38887})}try{typeof window.updatePrevSummaryDiff=="function"&&window.updatePrevSummaryDiff()}catch(l){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",l,{line:38892})}try{typeof be=="function"&&be()}catch(l){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",l,{line:38897})}try{typeof window.adjustPrevSummaryHeight=="function"&&window.adjustPrevSummaryHeight(),typeof window.adjustSummaryCardsHeight=="function"&&window.adjustSummaryCardsHeight(),typeof window<"u"&&window.dispatchEvent(new Event("resize"))}catch(l){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",l,{line:38908})}try{typeof ve=="function"&&ve()}catch(l){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",l,{line:38913})}}else{try{window.lastLoadedData=null}catch(l){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",l,{line:38915})}try{window.prevMeasurementInfo=null}catch(l){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",l,{line:38916})}try{window.hasUserModifiedAfterLoad=!1}catch(l){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",l,{line:38917})}}}catch(n){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",n,{line:38919})}/* Wiek oznaczenia BA wraca po polach i globalach, przed obliczeniami; osobny kontekst nie zalezy od przeliczenia karty. */try{const BAK=window.VildaBoneAge;if(BAK&&typeof BAK.restoreContext=="function"){let BAKContext=a.boneAgeContext||a.advancedGrowthData&&a.advancedGrowthData.boneAgeContext;if(!BAKContext&&typeof BAK.readPayload=="function")BAKContext=BAK.readPayload({user:{age:(document.getElementById("age")||{}).value,ageMonths:(document.getElementById("ageMonths")||{}).value},advanced:{boneAgeYears:(document.getElementById("advBoneAge")||{}).value,data:a.advancedGrowthData}});BAK.restoreContext(BAKContext)}}catch{}try{typeof window<"u"&&Sp_odloz(()=>{const n=()=>{let intakeRestoreToken=null,intakeRestoreFailed=false;try{if(typeof window.vildaBeginIntakeRestoreCalculation==="function")intakeRestoreToken=window.vildaBeginIntakeRestoreCalculation()}catch{}try{window.__vildaSuspendAdvIntakeSync=!1}catch(i){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",i,{line:38925})}try{window.__vildaSuspendGrowthHistoryCrossSync=!1}catch(i){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",i,{line:38926})}try{typeof window.vildaEnsureAdvancedIntakePairing=="function"&&window.vildaEnsureAdvancedIntakePairing()}catch(i){intakeRestoreFailed=true;typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",i,{line:38931})}try{typeof window.reconcileGrowthHistoryModules=="function"&&window.reconcileGrowthHistoryModules("advanced")}catch(i){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",i,{line:38936})}try{Pp_free()&&typeof window.calculateBasicGrowth=="function"&&window.calculateBasicGrowth()}catch(i){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",i,{line:38941})}try{if(typeof window.vildaFinishIntakeRestoreCalculation==="function")window.vildaFinishIntakeRestoreCalculation(intakeRestoreToken,intakeRestoreFailed)}catch{}try{typeof window.vildaPersistScheduleSave=="function"&&window.vildaPersistScheduleSave()}catch(i){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",i,{line:38946})}};(async()=>{try{typeof ie=="function"&&await ie()}catch(i){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",i,{line:38954})}finally{n()}})()})}catch(n){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",n,{line:38962})}}finally{B=!1;try{typeof window<"u"&&(window.__vildaPersistRestoring=!1,window.__vildaSuspendIntakeUserReset=!1)}catch(n){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",n,{line:38970})}try{/* P-ODTWORZ-ZYWO (2026-09-16): odtworzenie „na zywo" (panel powloki przez vildaPersistRestoreAll, takze start strony) informuje moduly jednym zdarzeniem — data urodzenia i blokada tozsamosci czytaja z window.lastLoadedData, bo data celowo nie wedruje przez sharedUserData */typeof document<"u"&&typeof CustomEvent=="function"&&document.dispatchEvent(new CustomEvent("vilda:persist-restored",{detail:{source:"restore-all"}}))}catch{}}}window.vildaAppOnReady("app:persist-restore-all",function(){try{Ye()}catch(t){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",t,{line:38976})}});function Ke(){$(),L=null,Pp_wlasciciel=null,Pp_rootAuthority=null}function ft(e){try{if(typeof window>"u"||typeof window.dispatchEvent!="function")return;const t={source:e||"app.persistClearFallback",clearedAtISO:new Date().toISOString()};if(typeof window.CustomEvent=="function")window.dispatchEvent(new CustomEvent("vilda:user-state-cleared",{detail:t}));else{const o=new Event("vilda:user-state-cleared");o.detail=t,window.dispatchEvent(o)}}catch(t){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",t,{line:39e3})}}function ht(e){Ke();try{const t=A();if(t&&typeof t.clearUserState=="function"){t.clearUserState({includeSessions:!0,source:e||"app.attachClear",durationMs:2500}),Y();return}}catch(t){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",t,{line:39011})}try{typeof window<"u"&&(window.__vildaPersistClearUntil=Date.now()+2500,window.__vildaPersistPauseUntil=Math.max(Number(window.__vildaPersistPauseUntil||0),Date.now()+2500))}catch(t){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",t,{line:39017})}te(e||"app.attachClear"),Y(),ft(e)}try{typeof window<"u"&&(window.vildaPersistClearAfterUserClear=function(t){Ke(),te(t||"app:clearAllData"),Y();try{window.__vildaPersistClearUntil=Math.max(Number(window.__vildaPersistClearUntil||0),Date.now()+2500),window.__vildaPersistPauseUntil=Math.max(Number(window.__vildaPersistPauseUntil||0),Date.now()+2500)}catch{}return!0})}catch(e){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",e,{feature:"persist:expose-clear-after-user-clear"})}function gt(e,t){const o=t||{};try{const a=A();if(a&&typeof a.clearModuleState=="function")return a.clearModuleState({scope:o.scope||"all",includePreferences:o.includePreferences===!0,source:e||"app.attachModuleClear",dispatchEvent:!0}),!0}catch(a){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",a,{line:39034})}return!1}function fe(e,t){const o=document.getElementById(e);!o||o.__vildaPersistUnifiedClearBound||(o.__vildaPersistUnifiedClearBound="1",o.addEventListener("click",function(ev){if(t==="modules"){gt("app.attachClear:"+e,{scope:"all",includePreferences:!1});return}/* P-KLIRENS-WYCZYSC (2026-11-12): przycisk Klirensu bez znacznika clcrClearPatient czyści tylko dane Klirensu - pacjenta, sesję i tożsamość czyści wyłącznie pełne „Wyczyść” (menu boczne, echo powłoki). Rejestr: docs/ZRODLA_ARTEFAKTOW.md. */if(e==="clearBtn"&&!(ev&&ev.clcrClearPatient===!0))return;ht("app.attachClear:"+e)},!0))}window.vildaAppOnReady("app:persist-clear-buttons-init",function(){fe("clearAllDataBtn","user"),fe("clearBtn","user"),fe("clearAllModulesBtn","modules")}),_.initialized=!0;try{_.autoPersistFlagSeen=!!(M()&&M().__vildaAutoPersistV1)}catch{_.autoPersistFlagSeen=!1}return ne()}function ne(){const h=M();let p=!1;try{p=!!(h&&h.__vildaAutoPersistV1)}catch{p=!1}return Object.freeze({kind:"vilda-persist-runtime-snapshot",VERSION:q,version:q,STEP:W,step:W,readOnly:!0,moduleOnly:!0,didRenderDom:!1,didCallWindowUpdate:!1,didWriteStorage:!1,api:Object.freeze({scheduleSave:!!(h&&typeof h.vildaPersistScheduleSave=="function"),flushNow:!!(h&&typeof h.vildaPersistFlushNow=="function"),coalescingSnapshot:!!(h&&typeof h.vildaGetPersistAutosaveCoalescingSnapshot=="function"),clearAfterUserClear:!!(h&&typeof h.vildaPersistClearAfterUserClear=="function")}),initialized:!!_.initialized,initCalls:_.initCalls,lastInitAtISO:_.lastInitAtISO,lastOptionsKeys:_.lastOptionsKeys.slice(),lastDependencyStatus:oe(_.lastDependencyStatus,3),autoPersistFlag:p,extractedFromAppJs:!0,storageKeyPreserved:"sharedUserData",persistSchemaKeyPreserved:"_vildaPersist"})}const pe=Object.freeze({__vildaPersistRuntimeModule:!0,VERSION:q,version:q,STEP:W,step:W,init:ge,initPersistRuntime:ge,getSnapshot:ne});U.VildaPersistRuntime=pe,U.vildaGetPersistRuntimeSnapshot=function(){return pe.getSnapshot()}})(typeof window<"u"?window:typeof globalThis<"u"?globalThis:this);
