(function(n){"use strict";
/* P-NOWE-WEJSCIE: ten plik jest na kazdej stronie, vilda_wejscie.js nie, wiec wybor ekranow z adresu zapisujemy tez tutaj. */
try{const wybor=new URLSearchParams(n.location.search).get("nowe-wejscie");if(wybor==="0")n.localStorage.setItem("vilda-nowe-wejscie","0");else if(wybor==="1")n.localStorage.removeItem("vilda-nowe-wejscie")}catch{/* bez pamieci przegladarki zostaja nowe ekrany */}
var S="vilda-vault-session-v2",V=[{type:"css",src:"vilda_auth_ui.css?v=121",ready:function(){return!1}},{type:"script",src:"vilda_crypto.js?v=20",ready:function(){return!!n.VildaCrypto}},{type:"script",src:"vilda_lab_testosterone_units.js?v=1",ready:function(){return!!n.VildaLabTestosteroneUnits}},{type:"script",src:"vilda_lab_snapshot.js?v=10",ready:function(){return!!n.VildaLabSnapshot}},{type:"script",src:"vilda_hormone_reference_snapshot.js?v=1",ready:function(){return!!n.VildaHormoneReferenceSnapshot}},{type:"script",src:"vilda_lab_range_snapshot.js?v=2",ready:function(){return!!n.VildaLabRangeSnapshot}},{type:"css",src:"vilda_lab_assessment_ui.css?v=14",ready:function(){return!1}},{type:"script",src:"vilda_lab_assessment_ui.js?v=19",ready:function(){return!!n.VildaLabAssessmentUI}},{type:"script",src:"vilda_hormone_reference_ui.js?v=1",ready:function(){return!!n.VildaHormoneReferenceUI}},{type:"script",src:"vilda_lab_history.js?v=9",ready:function(){return!!n.VildaLabHistory}},{type:"css",src:"vilda_lab_history_tab.css?v=14",ready:function(){return!1}},{type:"script",src:"vilda_lab_result_presentation.js?v=5",ready:function(){return!!n.VildaLabResultPresentation}},{type:"script",src:"vilda_lab_result_chart.js?v=4",ready:function(){return!!n.VildaLabResultChart&&!!n.VildaResultDetailsDialog}},{type:"script",src:"vilda_lab_history_tab.js?v=47",ready:function(){return!!n.VildaLabHistoryTab}},{type:"script",src:"vilda_care_plan_model.js?v=3",ready:function(){return!!n.VildaCarePlanModel}},{type:"script",src:"vilda_clinical_crypto.js?v=2",ready:function(){return!!n.VildaClinicalCrypto}},{type:"script",src:"vilda_patient_checkpoint_store.js?v=1",ready:function(){return!!n.VildaPatientCheckpointStore}},{type:"script",src:"vilda_patient_checkpoint.js?v=1",ready:function(){return!!n.VildaPatientCheckpoint}},{type:"script",src:"vilda_vault_protocol.js?v=1",ready:function(){return!!n.VildaVaultProtocol}},{type:"script",src:"vilda_patient_identity_protocol.js?v=1",ready:function(){return!!n.VildaPatientIdentityProtocol}},{type:"script",src:"vilda_patient_identity_transport.js?v=1",ready:function(){return!!n.VildaPatientIdentityTransport}},{type:"script",src:"vilda_sync_epoch.js?v=4",ready:function(){return!!n.VildaSyncEpoch}},{type:"script",src:"vilda_patient_record_crypto.js?v=1",ready:function(){return!!n.VildaPatientRecordCrypto}},{type:"script",src:"vilda_patient_record_history.js?v=1",ready:function(){return!!n.VildaPatientRecordHistory}},{type:"script",src:"vilda_vault.js?v=346",ready:function(){return!!n.VildaVault}},{type:"script",src:"vilda_puberty_assessment.js?v=3",ready:function(){return!!n.VildaPubertyAssessment}},{type:"css",src:"vilda_care_plans.css?v=14",ready:function(){return!1}},{type:"script",src:"vilda_care_plans.js?v=22",ready:function(){return!!n.VildaCarePlans}},{type:"script",src:"vilda_reminders_privacy.js?v=1",ready:function(){return!!n.VildaRemindersPrivacy}},{type:"css",src:"vilda_reminders.css?v=10",ready:function(){return!1}},{type:"css",src:"vilda_global_search.css?v=2",ready:function(){return!1}},{type:"script",src:"vilda_global_search.js?v=8",ready:function(){return!!n.VildaGlobalSearch}},{type:"script",src:"vilda_global_search_view.js?v=7",ready:function(){return!!n.VildaGlobalSearchView}},{type:"script",src:"vilda_search_navigation.js?v=2",ready:function(){return!!n.VildaSearchNavigation}},{type:"script",src:"vilda_ui_intents.js?v=9",ready:function(){return!!n.VildaUiIntents}},{type:"css",src:"vilda_patients_list.css?v=17",ready:function(){return!1}},{type:"script",src:"vilda_patients_list.js?v=25",ready:function(){return!!n.VildaPatientsList}},{type:"css",src:"vilda_patient_sga_ui.css?v=1",ready:function(){return!1}},{type:"script",src:"vilda_birth_assessment.js?v=1",ready:function(){return!!n.VildaBirthAssessment}},{type:"script",src:"vilda_patient_sga_model.js?v=2",ready:function(){return!!n.VildaPatientSgaModel}},{type:"script",src:"vilda_patient_sga_ui.js?v=2",ready:function(){return!!n.VildaPatientSgaUI}},{type:"script",src:"vilda_visit_context.js?v=8",ready:function(){return!!n.VildaVisitContext}},{type:"css",src:"vilda_visit_history_ui.css?v=1"},{type:"script",src:"vilda_visit_history_ui.js?v=5",ready:function(){return!!n.VildaVisitHistory}},...((function(){try{return n.localStorage.getItem("vilda-nowe-wejscie")!=="0"}catch{return!0}})()?[{type:"css",src:"vilda_wejscie.css?v=4",ready:function(){return!!n.VildaAuthUI}},{type:"script",src:"vilda_wejscie.js?v=4",ready:function(){return!!(n.VildaWejscie||n.VildaAuthUI)}}]:[]),{type:"script",src:"vilda_auth_ui.js?v=670",ready:function(){return!!n.VildaAuthUI}},{type:"script",src:"vilda_pro_access.js?v=19",ready:function(){return!!n.VildaProAccess}}],c={saveData:{notLoggedIn:"Zapisywanie danych jest zarezerwowane dla zalogowanych u\u017Cytkownik\xF3w.",missingFields:"Aby zapisa\u0107 dane, wprowad\u017A imi\u0119, wiek, wzrost i wag\u0119.",missingName:'Podaj \u201EImi\u0119 i Nazwisko\u201D przed zapisem.',notOnThisPage:"Zapisywanie danych jest dost\u0119pne w formularzu pacjenta.",saveError:"Nie uda\u0142o si\u0119 zapisa\u0107 pacjenta."},patients:{notLoggedIn:"Zaloguj si\u0119, aby przegl\u0105da\u0107 baz\u0119 pacjent\xF3w.",unavailable:"Modu\u0142 pacjent\xF3w niedost\u0119pny \u2014 od\u015Bwie\u017C stron\u0119."},visitNote:{notLoggedIn:"Zaloguj si\u0119, aby dodawa\u0107 notatki do wizyt.",noPatient:'Aby doda\u0107 notatk\u0119 do wizyty, najpierw wczytaj pacjenta z listy \u201EPacjenci\u201D lub zapisz nowego pacjenta (\u201EZapisz dane\u201D). Notatka kotwiczy si\u0119 do konkretnej osoby w bazie.',noAge:"Wpisz wiek pacjenta, aby zakotwiczy\u0107 notatk\u0119 do tej wizyty.",noMeasure:"Wpisz wzrost lub mas\u0119 cia\u0142a, aby zakotwiczy\u0107 notatk\u0119 do tej wizyty.",noAgeOrMeasure:"Wpisz wiek oraz wzrost lub mas\u0119 cia\u0142a, aby zakotwiczy\u0107 notatk\u0119 do tej wizyty.",notOnThisPage:"Dodawanie notatki do wizyty jest dost\u0119pne na stronie Start i DocPro.",badAge:"Nieprawid\u0142owy wiek pacjenta.",unavailable:"Modu\u0142 notatek niedost\u0119pny \u2014 od\u015Bwie\u017C stron\u0119."}};function l(){try{return!!(n.sessionStorage&&n.sessionStorage.getItem(S))}catch{return!1}}function v(){var e=n.VildaAuthUI;if(e&&typeof e.isGuestMode=="function"&&e.isGuestMode())return!1;var t=n.VildaVault;return t&&typeof t.isUnlocked=="function"?t.isUnlocked():l()}function E(){var e=n.VildaAuthUI;return!!(e&&typeof e.isGuestMode=="function"&&e.isGuestMode())}function L(){var e=n.VildaVault;return e&&typeof e.getCurrentUser=="function"?e.getCurrentUser():null}function u(e){var t=n.document&&n.document.getElementById(e);return t&&t.value?t.value:""}function m(e){var t=u(e),r=parseInt(t,10);return isFinite(r)?r:null}function p(){for(var e=["name","fullName","advName",...(n.VildaGrowthMode?.free()?["basicGrowthName"]:[])],t="",r=0;r<e.length;r++){var i=u(e[r]);if(i&&i.trim()){t=i.trim();break}}if(t)return{name:t,age:m("age"),ageMonths:m("ageMonths"),sex:u("sex"),source:"form"};var o=n.VildaPersistence;if(o&&typeof o.readShared=="function")try{var a=o.readShared({ensurePersist:!1}),d=a&&(a.name||a.fullName)||"";if(d&&d.trim())return{name:d.trim(),age:a.age!=null?parseInt(a.age,10):null,ageMonths:a.ageMonths!=null?parseInt(a.ageMonths,10):null,sex:a.sex||"",source:"shared"}}catch{}return null}function P(){if(!v())return{enabled:!1,tip:c.saveData.notLoggedIn};var e=n.document,t=!!(e&&(e.getElementById("name")||e.getElementById("fullName")));if(!t)return{enabled:!1,tip:c.saveData.notOnThisPage};var r=!!(u("name")||u("fullName")).trim(),i=!!u("age"),o=!!u("weight"),a=!!u("height");return r?!i||!o||!a?{enabled:!1,tip:c.saveData.missingFields}:{enabled:!0,tip:null}:{enabled:!1,tip:c.saveData.missingName}}function _(){return v()?{enabled:!0,tip:null}:{enabled:!1,tip:c.patients.notLoggedIn}}function y(e,t){var r=n.document;if(r)try{r.dispatchEvent(new CustomEvent(e,{bubbles:!1,detail:t||{}}))}catch{}}function g(){y("vilda:session-changed",{loggedIn:v(),patient:p()})}var f=null;function A(e){var t=n.document;return new Promise(function(r,i){try{if(e.ready&&e.ready()){r();return}var o=e.src.split("?")[0],a=e.type==="css"?'link[rel="stylesheet"][href*="'+o+'"]':'script[src*="'+o+'"]',d=t&&t.querySelector(a);if(d){if(e.ready&&e.ready()){r();return}if(e.type==="css"){r();return}d.addEventListener("load",r,{once:!0}),d.addEventListener("error",i,{once:!0});return}var s;e.type==="css"?(s=t.createElement("link"),s.rel="stylesheet",s.href=e.src):(s=t.createElement("script"),s.src=e.src,s.async=!1),s.addEventListener("load",r,{once:!0}),s.addEventListener("error",function(error){
  // A failed script cannot signal load again. Let the next explicit auth
  // request create a fresh tag. Existing tags use the separate branch above.
  if(e.type==="script"&&V.includes(e))s.remove?.();
  i(error);
},{once:!0}),t.head.appendChild(s)}catch(M){i(M)}})}function w(){return n.VildaLabSnapshot&&n.VildaLabTestosteroneUnits&&n.VildaLabAssessmentUI&&n.VildaSyncEpoch&&n.VildaHormoneReferenceSnapshot&&n.VildaLabRangeSnapshot&&n.VildaHormoneReferenceUI&&n.VildaLabHistory&&n.VildaLabResultPresentation&&n.VildaLabResultChart&&n.VildaResultDetailsDialog&&n.VildaLabHistoryTab&&n.VildaPubertyAssessment&&n.VildaCarePlans&&n.VildaRemindersPrivacy&&n.VildaGlobalSearch&&n.VildaGlobalSearchView&&n.VildaCarePlanModel&&n.VildaClinicalCrypto&&n.VildaPatientCheckpointStore&&n.VildaPatientCheckpoint&&n.VildaVaultProtocol&&n.VildaPatientIdentityProtocol&&n.VildaPatientIdentityTransport&&n.VildaVault&&n.VildaSearchNavigation&&n.VildaUiIntents&&n.VildaPatientsList&&n.VildaBirthAssessment&&n.VildaPatientSgaModel&&n.VildaPatientSgaUI&&n.VildaAuthUI&&n.VildaProAccess?Promise.resolve():f||loadAuthDependencies()}
// The successful promise stays cached in f. Frame sync may wait only for a
// download in progress, without starting one or retaining the tab's session.
var pendingAuthLoad=null;
function loadAuthDependencies(){
  pendingAuthLoad=f=V.reduce(function(chain,asset){
    return chain.then(function(){return A(asset)});
  },Promise.resolve()).then(function(){
    pendingAuthLoad=null;
    y("vilda:auth-loaded");
    g();
  }).catch(function(){
    pendingAuthLoad=f=null;
  });
  return f;
}
function getPendingAuthLoad(){return pendingAuthLoad}
// After F5 the vault is still locked while the tab's saved session is being
// reopened. This is not the same as having no login.
function isRestoringLogin(){
  if(!l()||E()||v())return false;
  var auth=n.VildaAuthUI;
  return auth?typeof auth.isBootReady==="function"&&!auth.isBootReady():!!pendingAuthLoad;
}
function I(){n.VildaLabSnapshot&&n.VildaLabTestosteroneUnits&&n.VildaLabAssessmentUI&&n.VildaSyncEpoch&&n.VildaHormoneReferenceSnapshot&&n.VildaLabRangeSnapshot&&n.VildaHormoneReferenceUI&&n.VildaLabHistory&&n.VildaLabResultPresentation&&n.VildaLabResultChart&&n.VildaResultDetailsDialog&&n.VildaLabHistoryTab&&n.VildaPubertyAssessment&&n.VildaCarePlans&&n.VildaRemindersPrivacy&&n.VildaGlobalSearch&&n.VildaGlobalSearchView&&n.VildaBirthAssessment&&n.VildaPatientSgaModel&&n.VildaPatientSgaUI&&n.VildaVault&&n.VildaProAccess||l()&&w()}// P-CHIP-STRONY: pages without a form read the same shared session as
// Start/DocPro/Klirens. Load the indicator after auth; the shell host
// keeps its own proxy and selection of the ready form owner.
var pageStatusLoading=null,pageStatusOwned=false;
function ensurePageSaveStatus(){
  var doc=n.document;
  if(!doc||doc.documentElement&&doc.documentElement.classList.contains("vilda-shell-host"))return Promise.resolve();
  if(n.VildaSaveStatusIndicator||!n.VildaVault||!n.VildaAuthUI)return Promise.resolve();
  if(pageStatusLoading)return pageStatusLoading;
  // Defer runs at readyState=interactive. A native SSI tag may still be
  // pending when an earlier auth script emits a notification.
  if(doc.querySelector('script[src*="vilda_save_status_indicator.js"]'))return Promise.resolve();
  pageStatusLoading=A({type:"css",src:"vilda_save_status_indicator.css?v=6"})
    // Canonical timed-urine quantities stay equal after a page/F5 change.
    // Reuse the calculator engine; do not duplicate conversion arithmetic.
    .then(function(){return A({type:"script",src:"clcr_sodium_dzm_data.js?v=1",ready:function(){return!!n.ClcrSodiumDzmReferenceData}})})
    .then(function(){return A({type:"script",src:"clcr_sodium_dzm.js?v=1",ready:function(){return!!n.VildaClcrSodiumDzm}})})
    .then(function(){return A({type:"script",src:"clcr_potassium_dzm_data.js?v=1",ready:function(){return!!n.ClcrPotassiumDzmReferenceData}})})
    .then(function(){return A({type:"script",src:"clcr_potassium_dzm.js?v=1",ready:function(){return!!n.VildaClcrPotassiumDzm}})})
    .then(function(){return A({type:"script",src:"clcr_urate_creatinine_data.js?v=1",ready:function(){return!!n.ClcrUrateCreatinineReferenceData}})})
    .then(function(){return A({type:"script",src:"clcr_urate_creatinine.js?v=1",ready:function(){return!!n.VildaClcrUrateCreatinine}})})
    .then(function(){
      if(n.VildaSaveStatusIndicator||doc.querySelector('script[src*="vilda_save_status_indicator.js"]'))return;
      n.__vildaSaveStatusReadOnly=true;
      return A({type:"script",src:"vilda_save_status_indicator.js?v=75",ready:function(){return!!n.VildaSaveStatusIndicator}})
        .then(function(){pageStatusOwned=true});
    })
    .catch(function(){pageStatusLoading=null});
  return pageStatusLoading;
}
function refreshPageSaveStatus(){
  return ensurePageSaveStatus().then(function(){
    var api=n.VildaSaveStatusIndicator;
    if(pageStatusOwned&&api&&typeof api.reconcileFromSharedReference==="function")api.reconcileFromSharedReference();
  });
}
function initPageSaveStatus(){
  refreshPageSaveStatus();
  ["vilda:auth-loaded","vilda:session-changed","vilda:auth-boot-settled"].forEach(function(type){
    n.document.addEventListener(type,refreshPageSaveStatus);
  });
  if(typeof n.addEventListener==="function")n.addEventListener("storage",function(event){
    if(event&&["vildaCurrentPatientId","vilda-save-ref-v1","vildaMainSessionV1","vildaClcrSessionV1"].indexOf(event.key)!==-1)refreshPageSaveStatus();
  });
}
// P-BEZCZYNNOSC-KARTA: a framed page whose own account module is not counting
// activity (it was opened before sign-in, so the module is not loaded, or its
// vault is not open) hands real input to the top document of the tab. Work on
// such a page then keeps the tab's session alive like work on any other panel.
function relayTabActivity(event){
  if(!event||event.isTrusted!==true)return;
  try{
    var own=n.VildaVault;
    if(n.VildaAuthUI&&own&&typeof own.isUnlocked==="function"&&own.isUnlocked())return;
    var top=n.top;
    if(!top||top===n)return;
    // Only while the tab holds a session record. Once the session of the tab
    // has ended, input on a page that is about to reload keeps nothing alive.
    if(!l())return;
    var auth=top.VildaAuthUI;
    if(auth&&typeof auth.recordActivity==="function")auth.recordActivity();
  }catch(_){}
}
if(n.document&&typeof n.document.addEventListener==="function")
  ["mousedown","keydown","touchstart","scroll","pointerdown"].forEach(function(type){
    try{n.document.addEventListener(type,relayTabActivity,{passive:true})}catch(_){}
  });
var h=n.document;h&&(h.readyState==="loading"?h.addEventListener("DOMContentLoaded",function(){I();initPageSaveStatus()},{once:!0}):(I(),initPageSaveStatus())),n.VildaSession={VERSION:1,TOOLTIPS:c,isLoggedIn:v,isGuestMode:E,getCurrentUser:L,hasSessionKey:l,getPatient:p,getSaveButtonState:P,getPatientsButtonState:_,notifySessionChanged:g,fireEvent:y,ensureAuthLoaded:w,getPendingAuthLoad:getPendingAuthLoad,isRestoringLogin:isRestoringLogin}})(typeof window<"u"?window:this);

/* The redesign allows a named chart with expressly unspecified sex. Two older
 * clinical editors cannot safely interpret or round-trip that chart yet. */
(function (w) {
  'use strict';
  if (w.__VILDA_HOME_GABINET_PREVIEW__ !== true || w.__VILDA_HOME_WORKSPACE_PREVIEW__ !== true) return;
  const notice = 'Uzupe\u0142nij p\u0142e\u0107 w Karcie pacjenta (Dzia\u0142ania \u2192 Edytuj pacjenta), aby u\u017cy\u0107 tego narz\u0119dzia.';
  function blocked(route, source) {
    if (route !== 'docpro' && route !== 'klirens') return false;
    const id = w.sessionStorage.getItem('vildaCurrentPatientId');
    if (!id) return false;
    // A loaded chart takes precedence over a delayed main-session flush;
    // on a cold deep link only a session bound to this exact patient counts.
    const bound = record => (record?.visit?.patientId || record?.patientId) === id && !!record?.user;
    const loaded = source?.lastLoadedData;
    if (bound(loaded)) return loaded.user.sex === '';
    if (typeof w.VildaPersistence?.blocksLegacyClinicalRoute === 'function')
      return w.VildaPersistence.blocksLegacyClinicalRoute(id);
    const session = w.VildaPersistence?.readMainSession?.();
    return bound(session) && session.user.sex === '';
  }
  function explain(source) {
    const toast = source?.VildaDymek || w.VildaDymek;
    if (toast?.pokaz) toast.pokaz(notice, {ton:'uwaga'});
    else w.alert(notice);
  }
  w.VildaHomeLegacyClinical = Object.freeze({blocked, explain});
  const file = w.location.pathname.split('/').pop();
  const route = {'docpro.html':'docpro','kalkulator-klirens.html':'klirens'}[file];
  if (!route || w.parent !== w) return;
  let redirecting = false;
  function guardStandalone() {
    if (redirecting || !blocked(route, w)) return;
    redirecting = true;
    // A direct document link has no shell route to intercept.
    w.document.documentElement.hidden = true;
    w.alert(notice);
    w.location.replace('app.html#/start');
  }
  guardStandalone();
  w.document.addEventListener('vilda:data-applied', guardStandalone);
  w.document.addEventListener('vilda:main-session-restored', guardStandalone);
})(window);
