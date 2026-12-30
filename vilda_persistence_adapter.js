(function(i){"use strict";if(!i||i.VildaPersistence&&i.VildaPersistence.__vildaPersistenceAdapter)return;const K="1.8.0",_="_vildaPersist",m=Object.create(null),P="veph:";let D=!1,g=null,h=null;/* P-JEDNORAZOWE-BEZ-PRZYWRACANIA (2026-10-19, polecenie wlasciciela): „Zaloguj jednorazowo” ma dzialac jak w opisie — po zamknieciu przegladarki bez wylogowania nic nie wraca. Dotad przegladarka przywracajaca karty odtwarzala sessionStorage, a z nim klucz sesji, kopie sejfu (veph:vault:adapter-v1) i stan formularzy (veph:*); sejf otwieral sie bez hasla. Sesja jednorazowa dostaje znacznik karty: losowa wartosc w sessionStorage (vilda-eph-tab-v1) i ta sama w window.name okna najwyzszego poziomu (ramki powloki czytaja top.name). window.name przezywa F5, przejscia i „Wstecz”, ale przegladarka nie przywraca go po ponownym uruchomieniu (sprawdzone w Chromium z --restore-last-session: sessionStorage wraca, window.name pusty). Przy kazdym ladowaniu strony, zanim cokolwiek odczyta sessionStorage: znacznik niezgodny albo ostatni znak zycia strony (vilda-eph-alive-v1: co 5 s oraz przy pagehide, pageshow i visibilitychange) starszy niz 2 min — czyscimy cale sessionStorage karty i stawiamy blokade logowania. Limit czasu to druga linia dla przegladarek, ktore przywracaja window.name. */const Bjr_F="vilda-ephemeral-session-v1",Bjr_T="vilda-eph-tab-v1",Bjr_Z="vilda-eph-alive-v1",Bjr_N="vilda-eph:",Bjr_LIMIT=120*1e3;function Bjr_okno(){try{if(i.top&&typeof i.top.name=="string")return i.top}catch{}return i}function Bjr_nazwa(){try{return String(Bjr_okno().name||"")}catch{return""}}function Bjr_zyje(){try{const t=i.sessionStorage;t&&t.getItem(Bjr_F)&&t.setItem(Bjr_Z,String(Date.now()))}catch{}}function Bjr_start(){try{const t=i.sessionStorage;if(!t)return;let e=t.getItem(Bjr_T);if(!e||Bjr_nazwa()!==Bjr_N+e){e=i.crypto&&typeof i.crypto.randomUUID=="function"?i.crypto.randomUUID():Date.now().toString(36)+"-"+Math.random().toString(36).slice(2);t.setItem(Bjr_T,e);try{Bjr_okno().name=Bjr_N+e}catch{}}t.setItem(Bjr_Z,String(Date.now()))}catch{}}function Bjr_koniec(){try{const t=i.sessionStorage;t&&(t.removeItem(Bjr_T),t.removeItem(Bjr_Z))}catch{}try{Bjr_nazwa().indexOf(Bjr_N)===0&&(Bjr_okno().name="")}catch{}}(function(){try{const t=i.sessionStorage;if(!t||!t.getItem(Bjr_F))return;const e=t.getItem(Bjr_T),r=parseInt(t.getItem(Bjr_Z)||"0",10)||0;if(e&&Bjr_nazwa()===Bjr_N+e&&r>0&&Date.now()-r<=Bjr_LIMIT)return;t.clear();i.__vildaEphemeralExpired=!0;try{i.document&&i.document.documentElement&&i.document.documentElement.classList.add("vilda-auth-locked")}catch{}}catch{}})();try{i.addEventListener&&(i.addEventListener("pagehide",Bjr_zyje),i.addEventListener("pageshow",Bjr_zyje)),i.document&&i.document.addEventListener&&i.document.addEventListener("visibilitychange",Bjr_zyje),typeof i.setInterval=="function"&&i.setInterval(Bjr_zyje,5e3)}catch{}Bjr_zyje();function Te(){let e=Object.create(null);return{__vildaMemoryStorage:!0,keys:function(){return Object.keys(e)},getItem:function(t){return t=String(t),Object.prototype.hasOwnProperty.call(e,t)?e[t]:null},setItem:function(t,r){e[String(t)]=String(r)},removeItem:function(t){delete e[String(t)]},clear:function(){e=Object.create(null)}}}function v(){try{const e=i.sessionStorage;if(!e)return;const t=[];for(let r=0;r<e.length;r++){const n=e.key(r);n&&n.indexOf(P)===0&&t.push(n)}t.forEach(function(r){try{e.removeItem(r)}catch(n){}})}catch(e){}}function J(e){let t=null;try{t=i.sessionStorage;const r=e+"__probe";t.setItem(r,"1"),t.removeItem(r)}catch{t=null}return t?{__vildaEphemeralSessionStorage:!0,keys:function(){return storageKeys(t).filter(function(r){return r.indexOf(e)===0}).map(function(r){return r.slice(e.length)})},getItem:function(r){return t.getItem(e+String(r))},setItem:function(r,n){t.setItem(e+String(r),String(n))},removeItem:function(r){t.removeItem(e+String(r))},clear:function(){v()}}:Te()}function Oe(e){return e==="session"?(h||(h=J(P+"s:")),h):(g||(g=J(P+"l:")),g)}let H=!1;function R(){return D||H}function pe(e){return D=!!e,g=null,h=null,R()||v(),D?Bjr_start():Bjr_koniec(),D}function ye(){return D}function Ne(e){return H=!!e,g=null,h=null,R()||v(),H}function Le(){return H}function M(){try{return!!(i.navigator&&i.navigator.standalone===!0)}catch{return!1}}function f(){return M()?"local":"session"}const Z="vildaTabIdV1";
function createTabIdentity(){
  try {
    return i.crypto && typeof i.crypto.randomUUID === "function"
      ? i.crypto.randomUUID()
      : "t-" + Math.random().toString(36).slice(2) + "-" + Date.now().toString(36);
  } catch {
    return "t-" + Math.random().toString(36).slice(2);
  }
}
function Re(){let e=null;try{e=i.sessionStorage?i.sessionStorage.getItem(Z):null}catch{e=null}if(e)return e;e=createTabIdentity();try{i.sessionStorage&&i.sessionStorage.setItem(Z,e)}catch(t){}return e}
// Only isolated working data can disregard another tab's explicit load.
// Without a value, capture the current tab without creating an identity.
function sessionLoadNotice(value) {
  try {
    if (f() !== "session") return null;
    const tab = i.sessionStorage.getItem(Z);
    if (!tab || !/^[A-Za-z0-9_-]+$/.test(tab)) return null;
    if (value == null) return { tab, counter: 0, foreign: false };
    const match = /^([A-Za-z0-9_-]+):([1-9]\d*)$/.exec(value);
    if (!match || !Number.isSafeInteger(Number(match[2]))) return null;
    return { tab, counter: Number(match[2]), foreign: match[1] !== tab };
  } catch { return null; }
}
// A same-origin window.open clones sessionStorage, including the tab ID. Split
// that ID once, before consumers subscribe to tab-scoped clear and state events.
// Same-tab frames retain their top-level identity; reloads retain the split ID.
(function isolateOpenerTabIdentity(){
  try {
    if (i.top && i.top !== i) return;
    const opener = i.opener;
    if (!opener || opener === i || opener.closed) return;
    const storage = i.sessionStorage;
    const copiedId = storage && storage.getItem(Z);
    if (!copiedId || !opener.sessionStorage || opener.sessionStorage.getItem(Z) !== copiedId) return;
    storage.setItem(Z, createTabIdentity());
  } catch {
    // Unavailable storage or a cross-origin opener must not block bootstrap.
  }
})();

// A cancelled restore may leave this frame in a different storage mode than
// the tab. Read the tab's flags without clearing another login's storage.
function refreshSessionModes(){
  try{
    const storage=i.sessionStorage;
    if(!storage)return;
    const temporary=!!storage.getItem(Bjr_F);
    const cloud=!!storage.getItem("vilda-cloud-only-session-v1");
    if(temporary===D && cloud===H)return;
    D=temporary; H=cloud; g=null; h=null;
  }catch{}
}
refreshSessionModes();
const a=Object.freeze({SHARED_USER_DATA:"sharedUserData",DOCPRO_UI:"wagaiwzrost:docproUi:v2",DOCPRO_LEGACY_STATE:"wagaiwzrost:docproState:v1",MAIN_SESSION:"vildaMainSessionV1",CLCR_SESSION:"vildaClcrSessionV1",STEROID_SESSION:"vildaSteroidsSessionV1"}),s=Object.freeze({LAB_CONV_SUBSTANCE:"LAB_CONV_SUBSTANCE",GH_THERAPY_POINTS:"ghTherapyPoints",OBESITY_THERAPY_POINTS:"OBESITY_THERAPY_POINTS",BISPHOS_THERAPY_POINTS:"BISPHOS_THERAPY_POINTS",ANTIBIOTIC_SHOW_IV:"showIVAntibiotics",RESULTS_MODE:"resultsMode",DIABETES_MEAL_RATIOS:"wagaiwzrost_cukrzyca_przeliczniki_doposilkowe_v1",DIABETES_MACRO_BT_DRAFT:"wagaiwzrost_cukrzyca_macro_bt_draft_v1",DIABETES_DOSE_SETTINGS:"wagaiwzrost_cukrzyca_dawka_do_posilku_settings_v2",DIABETES_DOSE_SETTINGS_LEGACY:"wagaiwzrost_cukrzyca_dawka_do_posilku_settings_v1",PULSE_DURATION_MODE:"pulseDurationMode",PAL_SMOOTH_PASSES:"palSmoothPasses",PAL_PDF_LAYOUT:"palPdfLayout",CARD_VISIBILITY:"cardVisibility",CARD_COLLAPSE_STATE:"cardCollapseState",PUBLICATION_CHARTS:"publicationCharts",CENTILE_CHART_LINE_STYLES:"centileChartLineStyles",CENTILE_CHART_LINE_DEFAULTS_MIGRATION:"centileChartLineStylesDefaults_v6",CENTILE_SHOW_HEIGHT_LABEL:"centileShowHeightLabel",CENTILE_SHOW_WEIGHT_LABEL:"centileShowWeightLabel",CENTILE_SHOW_BAND_REFERENCE:"centileShowBandReference",DIET_MYTH_RECENT_IDS:"dietRecommendationsRecentMythsV1",ANALYTICS_CONSENT:"analyticsConsent",PASSWORD_CHANGED_REMOTELY_AT:"passwordChangedRemotelyAt",DARK_BG_LEVEL:"darkBgLevel",GLASS_LEVEL:"glassLevel",HIGH_CONTRAST_ENABLED:"highContrastEnabled",HIGH_CONTRAST_LEVEL:"highContrastLevel",SHOW_MOBILE_DOCK:"showMobileDock",SHOW_NAVIGATION_ARROW:"showNavigationArrow",MOBILE_TOP_NAV_FONT_CACHE:"mobileTopNavFontCache",WAGAIWZROST_STATE:"wagaiwzrost_state",GH_THERAPY_VIEW_MODE:"ghTherapyViewMode",REMINDERS_LAST_SHOWN_DATE:"remindersLastShownDate",REMINDERS_COLLAPSED_CATEGORIES:"remindersCollapsedCategories",REMINDERS_OVERDUE_COLLAPSED:"remindersOverdueCollapsed",REMINDERS_PRIVACY_HIDDEN:"remindersPrivacyHidden",ADV_HISTORY_COLLAPSED:"advHistoryCollapsed",RECORD_CONSISTENCY_LAST_CHECK:"recordConsistencyLastCheck",LAB_ASSAY_PROFILES:"labAssayProfiles",LAB_PACKAGE_SETTINGS:"labPackageSettings",LAB_CUSTOM_PACKAGES:"labCustomPackages",ICD10_FAVORITES:"icd10Favorites"}),I=Object.freeze({[s.LAB_CONV_SUBSTANCE]:Object.freeze({scope:"lab",kind:"data",storage:"local"}),[s.GH_THERAPY_POINTS]:Object.freeze({scope:"gh",kind:"data",storage:"patient-scoped"}),[s.OBESITY_THERAPY_POINTS]:Object.freeze({scope:"obesity",kind:"data",storage:"patient-scoped"}),[s.BISPHOS_THERAPY_POINTS]:Object.freeze({scope:"bisphos",kind:"data",storage:"patient-scoped"}),[s.ANTIBIOTIC_SHOW_IV]:Object.freeze({scope:"antibiotic",kind:"preference",storage:"local"}),[s.RESULTS_MODE]:Object.freeze({scope:"ui",kind:"preference",storage:"local"}),[s.DIABETES_MEAL_RATIOS]:Object.freeze({scope:"diabetes",kind:"data",storage:"patient-scoped"}),[s.DIABETES_MACRO_BT_DRAFT]:Object.freeze({scope:"diabetes",kind:"data",storage:"patient-scoped"}),[s.DIABETES_DOSE_SETTINGS]:Object.freeze({scope:"diabetes",kind:"data",storage:"patient-scoped"}),[s.DIABETES_DOSE_SETTINGS_LEGACY]:Object.freeze({scope:"diabetes",kind:"data",storage:"patient-scoped",legacy:!0}),[s.PULSE_DURATION_MODE]:Object.freeze({scope:"ui",kind:"preference",storage:"local-persistent"}),[s.PAL_SMOOTH_PASSES]:Object.freeze({scope:"ui",kind:"preference",storage:"cloud-synced",perUser:!0,guest:!0,seed:"copy"}),[s.PAL_PDF_LAYOUT]:Object.freeze({scope:"ui",kind:"preference",storage:"cloud-synced",perUser:!0,guest:!0,seed:"copy"}),[s.CARD_VISIBILITY]:Object.freeze({scope:"ui",kind:"preference",storage:"cloud-synced",perUser:!0,guest:!0,seed:"copy"}),[s.CARD_COLLAPSE_STATE]:Object.freeze({scope:"ui",kind:"preference",storage:"cloud-synced",perUser:!0,guest:!0,seed:"copy"}),[s.PUBLICATION_CHARTS]:Object.freeze({scope:"ui",kind:"preference",storage:"cloud-synced",perUser:!0,guest:!0,seed:"copy"}),[s.CENTILE_CHART_LINE_STYLES]:Object.freeze({scope:"ui",kind:"preference",storage:"cloud-synced",perUser:!0,guest:!0,seed:"copy"}),[s.CENTILE_CHART_LINE_DEFAULTS_MIGRATION]:Object.freeze({scope:"ui",kind:"technical",storage:"local-persistent"}),[s.CENTILE_SHOW_HEIGHT_LABEL]:Object.freeze({scope:"ui",kind:"preference",storage:"cloud-synced",perUser:!0,guest:!0,seed:"copy"}),[s.CENTILE_SHOW_WEIGHT_LABEL]:Object.freeze({scope:"ui",kind:"preference",storage:"cloud-synced",perUser:!0,guest:!0,seed:"copy"}),[s.CENTILE_SHOW_BAND_REFERENCE]:Object.freeze({scope:"ui",kind:"preference",storage:"cloud-synced",perUser:!0,guest:!0,seed:"copy"}),[s.DIET_MYTH_RECENT_IDS]:Object.freeze({scope:"diet",kind:"technical",storage:"cloud-synced",perUser:!0,seed:"single"}),[s.ANALYTICS_CONSENT]:Object.freeze({scope:"analytics",kind:"preference",storage:"local-persistent"}),[s.PASSWORD_CHANGED_REMOTELY_AT]:Object.freeze({scope:"account",kind:"preference",storage:"local-persistent"}),[s.DARK_BG_LEVEL]:Object.freeze({scope:"appearance",kind:"preference",storage:"local-persistent"}),[s.GLASS_LEVEL]:Object.freeze({scope:"appearance",kind:"preference",storage:"local-persistent"}),[s.HIGH_CONTRAST_ENABLED]:Object.freeze({scope:"appearance",kind:"preference",storage:"local-persistent"}),[s.HIGH_CONTRAST_LEVEL]:Object.freeze({scope:"appearance",kind:"preference",storage:"local-persistent"}),[s.SHOW_MOBILE_DOCK]:Object.freeze({scope:"navigation",kind:"preference",storage:"local-persistent"}),[s.SHOW_NAVIGATION_ARROW]:Object.freeze({scope:"navigation",kind:"preference",storage:"local-persistent"}),[s.MOBILE_TOP_NAV_FONT_CACHE]:Object.freeze({scope:"navigation",kind:"technical",storage:"local-persistent"}),[s.WAGAIWZROST_STATE]:Object.freeze({scope:"ui",kind:"technical",storage:"local"}),[s.GH_THERAPY_VIEW_MODE]:Object.freeze({scope:"gh",kind:"preference",storage:"cloud-synced",perUser:!0,guest:!0,seed:"copy"}),[s.REMINDERS_LAST_SHOWN_DATE]:Object.freeze({scope:"reminders",kind:"technical",storage:"cloud-synced",perUser:!0,seed:"single"}),[s.REMINDERS_COLLAPSED_CATEGORIES]:Object.freeze({scope:"reminders",kind:"preference",storage:"cloud-synced",perUser:!0,guest:!0,seed:"copy"}),[s.REMINDERS_OVERDUE_COLLAPSED]:Object.freeze({scope:"reminders",kind:"preference",storage:"cloud-synced",perUser:!0,guest:!0,seed:"copy"}),[s.REMINDERS_PRIVACY_HIDDEN]:Object.freeze({scope:"reminders",kind:"preference",storage:"local-persistent"}),[s.ADV_HISTORY_COLLAPSED]:Object.freeze({scope:"ui",kind:"preference",storage:"cloud-synced",perUser:!0,seed:"single"}),[s.RECORD_CONSISTENCY_LAST_CHECK]:Object.freeze({scope:"account",kind:"preference",storage:"local-persistent"}),[s.LAB_ASSAY_PROFILES]:Object.freeze({scope:"laboratory",kind:"preference",storage:"local-persistent"}),[s.LAB_PACKAGE_SETTINGS]:Object.freeze({scope:"laboratory",kind:"preference",storage:"local-persistent"}),[s.LAB_CUSTOM_PACKAGES]:Object.freeze({scope:"laboratory",kind:"preference",storage:"cloud-synced",perUser:!0}),[s.ICD10_FAVORITES]:Object.freeze({scope:"diagnosis",kind:"preference",storage:"cloud-synced",perUser:!0})}),x=Object.freeze({GH_THERAPY_POINTS:s.GH_THERAPY_POINTS,ghTherapyPoints:s.GH_THERAPY_POINTS,OBESITY_THERAPY_POINTS:s.OBESITY_THERAPY_POINTS,obesityTherapyPoints:s.OBESITY_THERAPY_POINTS,BISPHOS_THERAPY_POINTS:s.BISPHOS_THERAPY_POINTS,bisphosTherapyPoints:s.BISPHOS_THERAPY_POINTS,ANTIBIOTIC_SHOW_IV:s.ANTIBIOTIC_SHOW_IV,showIVAntibiotics:s.ANTIBIOTIC_SHOW_IV,RESULTS_MODE:s.RESULTS_MODE,resultsMode:s.RESULTS_MODE,DIABETES_MEAL_RATIOS:s.DIABETES_MEAL_RATIOS,DIABETES_MACRO_BT_DRAFT:s.DIABETES_MACRO_BT_DRAFT,DIABETES_DOSE_SETTINGS:s.DIABETES_DOSE_SETTINGS,DIABETES_DOSE_SETTINGS_LEGACY:s.DIABETES_DOSE_SETTINGS_LEGACY,PULSE_DURATION_MODE:s.PULSE_DURATION_MODE,pulseDurationMode:s.PULSE_DURATION_MODE,PAL_SMOOTH_PASSES:s.PAL_SMOOTH_PASSES,palSmoothPasses:s.PAL_SMOOTH_PASSES,PAL_PDF_LAYOUT:s.PAL_PDF_LAYOUT,palPdfLayout:s.PAL_PDF_LAYOUT,CARD_VISIBILITY:s.CARD_VISIBILITY,cardVisibility:s.CARD_VISIBILITY,CARD_COLLAPSE_STATE:s.CARD_COLLAPSE_STATE,cardCollapseState:s.CARD_COLLAPSE_STATE,PUBLICATION_CHARTS:s.PUBLICATION_CHARTS,publicationCharts:s.PUBLICATION_CHARTS,CENTILE_CHART_LINE_STYLES:s.CENTILE_CHART_LINE_STYLES,centileChartLineStyles:s.CENTILE_CHART_LINE_STYLES,CENTILE_CHART_LINE_DEFAULTS_MIGRATION:s.CENTILE_CHART_LINE_DEFAULTS_MIGRATION,centileChartLineStylesDefaults_v6:s.CENTILE_CHART_LINE_DEFAULTS_MIGRATION,CENTILE_SHOW_HEIGHT_LABEL:s.CENTILE_SHOW_HEIGHT_LABEL,centileShowHeightLabel:s.CENTILE_SHOW_HEIGHT_LABEL,CENTILE_SHOW_WEIGHT_LABEL:s.CENTILE_SHOW_WEIGHT_LABEL,centileShowWeightLabel:s.CENTILE_SHOW_WEIGHT_LABEL,CENTILE_SHOW_BAND_REFERENCE:s.CENTILE_SHOW_BAND_REFERENCE,centileShowBandReference:s.CENTILE_SHOW_BAND_REFERENCE,DIET_MYTH_RECENT_IDS:s.DIET_MYTH_RECENT_IDS,dietRecommendationsRecentMythsV1:s.DIET_MYTH_RECENT_IDS,ANALYTICS_CONSENT:s.ANALYTICS_CONSENT,PASSWORD_CHANGED_REMOTELY_AT:s.PASSWORD_CHANGED_REMOTELY_AT,passwordChangedRemotelyAt:s.PASSWORD_CHANGED_REMOTELY_AT,analyticsConsent:s.ANALYTICS_CONSENT,DARK_BG_LEVEL:s.DARK_BG_LEVEL,darkBgLevel:s.DARK_BG_LEVEL,GLASS_LEVEL:s.GLASS_LEVEL,glassLevel:s.GLASS_LEVEL,HIGH_CONTRAST_ENABLED:s.HIGH_CONTRAST_ENABLED,highContrastEnabled:s.HIGH_CONTRAST_ENABLED,HIGH_CONTRAST_LEVEL:s.HIGH_CONTRAST_LEVEL,highContrastLevel:s.HIGH_CONTRAST_LEVEL,SHOW_MOBILE_DOCK:s.SHOW_MOBILE_DOCK,showMobileDock:s.SHOW_MOBILE_DOCK,SHOW_NAVIGATION_ARROW:s.SHOW_NAVIGATION_ARROW,showNavigationArrow:s.SHOW_NAVIGATION_ARROW,MOBILE_TOP_NAV_FONT_CACHE:s.MOBILE_TOP_NAV_FONT_CACHE,mobileTopNavFontCache:s.MOBILE_TOP_NAV_FONT_CACHE,WAGAIWZROST_STATE:s.WAGAIWZROST_STATE,wagaiwzrost_state:s.WAGAIWZROST_STATE,GH_THERAPY_VIEW_MODE:s.GH_THERAPY_VIEW_MODE,ghTherapyViewMode:s.GH_THERAPY_VIEW_MODE,REMINDERS_LAST_SHOWN_DATE:s.REMINDERS_LAST_SHOWN_DATE,remindersLastShownDate:s.REMINDERS_LAST_SHOWN_DATE,REMINDERS_COLLAPSED_CATEGORIES:s.REMINDERS_COLLAPSED_CATEGORIES,remindersCollapsedCategories:s.REMINDERS_COLLAPSED_CATEGORIES,REMINDERS_OVERDUE_COLLAPSED:s.REMINDERS_OVERDUE_COLLAPSED,remindersOverdueCollapsed:s.REMINDERS_OVERDUE_COLLAPSED,REMINDERS_PRIVACY_HIDDEN:s.REMINDERS_PRIVACY_HIDDEN,remindersPrivacyHidden:s.REMINDERS_PRIVACY_HIDDEN,ADV_HISTORY_COLLAPSED:s.ADV_HISTORY_COLLAPSED,advHistoryCollapsed:s.ADV_HISTORY_COLLAPSED,RECORD_CONSISTENCY_LAST_CHECK:s.RECORD_CONSISTENCY_LAST_CHECK,recordConsistencyLastCheck:s.RECORD_CONSISTENCY_LAST_CHECK,LAB_ASSAY_PROFILES:s.LAB_ASSAY_PROFILES,labAssayProfiles:s.LAB_ASSAY_PROFILES,LAB_PACKAGE_SETTINGS:s.LAB_PACKAGE_SETTINGS,labPackageSettings:s.LAB_PACKAGE_SETTINGS,LAB_CUSTOM_PACKAGES:s.LAB_CUSTOM_PACKAGES,labCustomPackages:s.LAB_CUSTOM_PACKAGES,ICD10_FAVORITES:s.ICD10_FAVORITES,icd10Favorites:s.ICD10_FAVORITES});function T(e){const t=e==="session"?"session":"local";if(Object.prototype.hasOwnProperty.call(m,t))return m[t];try{const r=t==="session"?i.sessionStorage:i.localStorage;if(!r)return m[t]=null,null;const n="__vildaPersistenceTest__";return r.setItem(n,"1"),r.removeItem(n),m[t]=r,r}catch{return m[t]=null,null}}function B(e){if(e==="local-persistent"||e==="cloud-synced")return T("local");const r=(e==="patient-scoped"?f():e)==="session"?"session":"local";return R()?Oe(r):T(r)}function O(e,t,r){try{const n=i.VildaLogger||i.vildaLogger||null;n&&typeof n.error=="function"&&n.error("vilda-persistence",e||"B\u0142\u0105d persistence",t,Object.assign({helper:"VildaPersistence"},r||{}),{dedupeMs:5e3})}catch(n){}}function X(e,t,r){if(e==null||e==="")return t??null;try{const n=JSON.parse(e);return n??t??null}catch(n){return O("Nie uda\u0142o si\u0119 sparsowa\u0107 danych JSON ze storage",n,r),t??null}}function j(e,t){try{return JSON.stringify(e)}catch(r){return O("Nie uda\u0142o si\u0119 serializowa\u0107 danych do storage",r,t),null}}function Ce(e){if(e==null)return e;try{return JSON.parse(JSON.stringify(e))}catch(t){return O("Nie uda\u0142o si\u0119 sklonowa\u0107 danych persistence",t),null}}function G(e,t){const r=B(e);if(!r||!t)return null;try{return r.getItem(t)}catch(n){return O("Nie uda\u0142o si\u0119 odczyta\u0107 warto\u015Bci ze storage",n,{storageType:e,key:t}),null}}function b(e,t,r){const n=B(e);if(!n||!t)return!1;try{return n.setItem(t,String(r)),!0}catch(o){return O("Nie uda\u0142o si\u0119 zapisa\u0107 warto\u015Bci do storage",o,{storageType:e,key:t}),!1}}function l(e,t){const r=B(e);if(!r||!t)return!1;try{return r.removeItem(t),!0}catch(n){return O("Nie uda\u0142o si\u0119 usun\u0105\u0107 warto\u015Bci ze storage",n,{storageType:e,key:t}),!1}}function y(e,t,r){const n=G(e,t);return X(n,r??null,{storageType:e,key:t})}function N(e,t,r){const n=j(r,{storageType:e,key:t});return n==null?!1:b(e,t,n)}function p(e){const t=String(e||"").trim();return t?I[t]?t:Object.prototype.hasOwnProperty.call(x,t)?x[t]:t:""}
// Converter choices are working data. Keep their existing local/ephemeral
// storage, and include the dynamic per-substance unit keys in the same reset.
function isLabConverterUnitKey(key) {
  return typeof key === "string" && key.indexOf("LAB_CONV_UNIT:") === 0;
}
function storageKeys(storage) {
  if (!storage) return [];
  if (typeof storage.keys === "function") return storage.keys();
  const keys = [];
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (key != null) keys.push(key);
  }
  return keys;
}
function C(e) {
  const key = p(e);
  return I[key] || (isLabConverterUnitKey(key) ? I[s.LAB_CONV_SUBSTANCE] :
    Object.freeze({ scope: "custom", kind: "data", storage: "local" }));
}
/* LAB-PAKIETY PR5 (2026-11-13, polecenie wlasciciela: kazdy widzi tylko swoje pakiety): preferencja z perUser ma na urzadzeniu osobna kopie dla kazdego konta — klucz magazynu „<klucz>::<userId>”. Konto: uzytkownik odblokowanego sejfu, a zanim sejf sie zaladuje — zapis sesji karty (vilda-vault-session-v2; sejf usuwa go przy wylogowaniu). Hak onPreferenceWrite i applyPreferenceFromCloud dalej uzywaja nazwy preferencji. P-USTAWIENIA-KONTA (2026-11-13, polecenie wlasciciela: pozostale ustawienia konta tez osobno dla kazdego konta). Cechy w rejestrze: guest — bez zalogowanego konta preferencja czyta i pisze kopie urzadzenia (sam klucz), jak dotad; bez guest (pakiety, klucze z danymi konta) bez konta nie ma odczytu ani zapisu. seed — co sie dzieje z dotychczasowa, wspolna kopia urzadzenia: „copy” konto dostaje jej kopie, „single” przechodzi na konto tylko wtedy, gdy na urzadzeniu jest jedno konto, i znika z kopii urzadzenia. Przejecie (Bpa) dzieje sie raz na konto, po odblokowaniu sejfu (onUnlock sejfu, zdarzenia sesji albo pierwszy odczyt), i stawia znacznik „vilda-pref-konta-v1::<userId>”; do tego czasu odczyt konta bez wlasnej kopii siega po kopie urzadzenia (Bpr), wiec nic sie nie zeruje, a po nim konto czyta juz tylko swoje. Sesja jednorazowa (cudze urzadzenie) nie siega po kopie urzadzenia, niczego nie przejmuje i niczego nie usuwa — dostaje sam znacznik. */const Bpm="vilda-pref-konta-v1::";let Bpb=null,Bpo=null;function Bpu(){try{const e=i.VildaVault,t=e&&typeof e.getCurrentUser=="function"?e.getCurrentUser():null;if(t&&t.userId)return String(t.userId);const r=i.sessionStorage?i.sessionStorage.getItem("vilda-vault-session-v2"):null,n=r?JSON.parse(r):null;return n&&typeof n.userId=="string"?n.userId:""}catch(e){return""}}function Bpk(e,t){if(!t||t.perUser!==!0)return e;const r=Bpu();return r?e+"::"+r:t.guest===!0?e:""}function Bpr(e,t){const r=Bpk(e,t);if(!t||!t.seed||!r||r===e)return r;try{const n=T("local"),o=Bpu();if(n&&o&&n.getItem(r)==null&&!n.getItem(Bpm+o)){Bpa();if(!D&&n.getItem(e)!=null)return e}}catch(n){}return r}function Bpa(){try{if(Bpb)return Bpb;const e=i.VildaVault;if(e&&Bpo!==e&&typeof e.onUnlock=="function"){Bpo=e;try{e.onUnlock(function(){Bpa()})}catch(t){}}if(!e||typeof e.isUnlocked!="function"||!e.isUnlocked()||typeof e.listUsers!="function")return Promise.resolve(!1);const t=Bpu(),r=T("local");if(!t||!r||r.getItem(Bpm+t))return Promise.resolve(!1);return Bpb=Promise.resolve().then(function(){return e.listUsers()}).then(function(n){if(Bpu()!==t||r.getItem(Bpm+t))return!1;const o=Array.isArray(n)&&n.length===1;D||Object.keys(I).forEach(function(c){const u=I[c];if(!u||u.perUser!==!0||!u.seed)return;let E=null;try{E=r.getItem(c)}catch(S){}if(E==null)return;const S=c+"::"+t;try{(u.seed==="copy"||o)&&r.getItem(S)==null&&r.setItem(S,E),u.seed==="single"&&r.removeItem(c)}catch(L){}});return r.setItem(Bpm+t,"1"),!0}).catch(function(){return!1}).then(function(n){return Bpb=null,n}),Bpb}catch(e){return Bpb=null,Promise.resolve(!1)}}try{const e=i.document;e&&typeof e.addEventListener=="function"&&["vilda:auth-loaded","vilda:session-changed","vilda:auth-state-settled"].forEach(function(t){e.addEventListener(t,Bpa)})}catch(e){}function q(e,t){const r=p(e);if(!r)return t??null;const n=C(r),o=G(n.storage||"local",Bpr(r,n));return o??t??null}const Q=[];let W=!1;function me(e){typeof e=="function"&&Q.push(e)}
function $(e,t,r){
  if(W)return;
  Q.forEach(function(listener){
    try{
      const completion=listener({key:e,value:t,meta:r||null});
      // Favorites retain their own account-scoped intent and retry after lock.
      if(e===s.ICD10_FAVORITES&&typeof completion?.catch==="function")completion.catch(function(){});
    }catch(_){}
  });
}
function ee(e,t,r){const n=r||{};if(A()&&n.force!==!0)return!1;const o=p(e);if(!o)return!1;const c=C(o);if(c.storage==="patient-scoped"&&Gp5())return!1;const u=b(c.storage||"local",Bpk(o,c),t);return u&&c.storage==="cloud-synced"&&$(o,String(t),c),u}function te(e,t){const r=p(e);if(!r)return t??null;const n=C(r);return y(n.storage||"local",Bpr(r,n),t??null)}function re(e,t,r){const n=r||{};if(A()&&n.force!==!0)return!1;const o=p(e);if(!o)return!1;const c=C(o);if(c.storage==="patient-scoped"&&Gp5())return!1;const u=N(c.storage||"local",Bpk(o,c),t);if(u&&c.storage==="cloud-synced")try{$(o,j(t,{storageType:"cloud-synced",key:o}),c)}catch(E){}return u}function De(e,t){const r=p(e);if(!r||C(r).storage!=="cloud-synced")return!1;W=!0;try{return b("cloud-synced",Bpk(r,C(r)),t)}finally{W=!1}}function z(e,t){return q(e,t)}function U(e,t,r){return ee(e,t,r)}function ge(e,t){return te(e,t)}function he(e,t,r){return re(e,t,r)}function He(e,t){const r=z(e,null);if(r==null||r==="")return!!t;const n=String(r).trim().toLowerCase();return["1","true","yes","on","granted"].includes(n)?!0:["0","false","no","off","denied"].includes(n)?!1:!!t}function Pe(e,t,r){return U(e,t?"true":"false",r)}function ve(e,t,r){const n=r||{},o=z(e,null);if(o==null||o==="")return t;const c=n.float===!0?parseFloat(o):parseInt(o,10);return!Number.isFinite(c)||Number.isFinite(n.min)&&c<n.min||Number.isFinite(n.max)&&c>n.max?t:c}function Me(e,t,r){const n=r||{},o=n.float===!0?parseFloat(t):parseInt(t,10);return Number.isFinite(o)?U(e,String(o),n):!1}function Be(e){const t=p(e);if(!t)return!1;const r=C(t),n=l(r.storage||"local",Bpk(t,r));if(r.storage==="patient-scoped"&&f()!=="local")try{l("local",t)}catch(o){}return n}function be(e,t){const r=String(t||"all").trim().toLowerCase()||"all";return r==="all"||r==="*"?!0:r==="preferences"||r==="preference"?e.kind==="preference":r==="data"?e.kind!=="preference":String(e.scope||"").toLowerCase()===r}function ne(e) {
  const options = e || {};
  const scope = options.scope || "all";
  const includePreferences = options.includePreferences === true;
  const removedKeys = [], skippedPreferenceKeys = [], failedKeys = [];
  const keys = Object.keys(I);
  if (be(I[s.LAB_CONV_SUBSTANCE], scope)) {
    try {
      // B("local") selects only the current normal, ephemeral or cloud-only
      // namespace. Never clear a different session's persistent choices.
      keys.push(...storageKeys(B("local")).filter(isLabConverterUnitKey));
    } catch (error) {
      failedKeys.push("LAB_CONV_UNIT:*");
      O("Nie udało się odczytać kluczy przelicznika laboratoryjnego", error);
    }
  }
  keys.forEach(function(key) {
    const meta = C(key);
    if (!be(meta, scope)) return;
    if (meta.kind === "preference" && !includePreferences) {
      skippedPreferenceKeys.push(key);
      return;
    }
    const storageKey = Bpk(key, meta);
    const removed = storageKey ? l(meta.storage || "local", storageKey) : true;
    if (meta.storage === "patient-scoped" && f() !== "local") {
      try { l("local", key); } catch (_) { /* Preserve existing legacy cleanup. */ }
    }
    (removed ? removedKeys : failedKeys).push(key);
  });
  const detail = {
    source: options.source || "adapter.clearModuleState", scope,
    includePreferences, removedKeys, skippedPreferenceKeys, failedKeys
  };
  if (options.dispatchEvent !== false) ae(detail);
  return Object.assign({ ok: failedKeys.length === 0 }, detail);
}
function se(e,t){try{const r=Number(t),n=Date.now()+(Number.isFinite(r)&&r>0?r:0),o=Number(i[e]||0);return i[e]=Math.max(o||0,n),i[e]}catch{return 0}}function oe(e){return se("__vildaPersistPauseUntil",e??900)}function w(e){return se("__vildaPersistClearUntil",e??1500)}function A(){try{return Number(i.__vildaPersistClearUntil||0)>Date.now()}catch{return!1}}function Y(){try{const e=Number(i.__vildaPersistPauseUntil||0);return A()||V()||Gp5l()||e>Date.now()}catch{return!1}}function V(){try{return!!i.__vildaPersistRestoring}catch{return!1}}/* P-POWLOKA-OBCY (2026-10-06): dokument panelu powloki, w ktorym INNA ramka tej karty wczytala INNEGO pacjenta (vilda_panel_pacjent.js), nie zapisuje stanu karty: migawki sesji, stanu wspolnego, sesji klirensu i sterydow, stanu kart DocPro ani magazynu punktow terapii (patient-scoped). Bez tego ukryty panel z X utrwalal hybryde (nazwisko Y z lustra, dane kliniczne X) - przy autozapisie, pagehide, visibilitychange i wymuszonym zapisie powloki. Gp5l: wpis z lustra formularza (custom-fixes.js) nie uruchamia autozapisu. Rejestr: docs/clinical/ALGORITHMS.md, P-POWLOKA-OBCY. */function Gp5(){
  // Working patient state belongs to the active shell document. A matching
  // patient ID alone does not authorize an older visit in a hidden panel.
  // Explicit clear/removal APIs keep their separate cleanup contract.
  try{
    const panel=i.VildaPanelPacjent;
    if(panel&&typeof panel.canWriteSession==="function")return !panel.canWriteSession();
    return !!(panel&&typeof panel.nieaktualny==="function"&&panel.nieaktualny());
  }catch{return true}
}function Gp5l(){try{return!!i.__vildaLustroWpis}catch{return!1}}function we(e){const t=V();try{return i.__vildaPersistRestoring=!0,typeof e=="function"?e():void 0}finally{try{i.__vildaPersistRestoring=t}catch(r){}}}function ie(e,t,r,n){try{if(!e||!i||typeof i.dispatchEvent!="function")return!1;const o=Date.now();if(r){const E=Number(i[r]||0),S=Number(n??150);if(E&&o-E<S)return!1;i[r]=o}const c=Object.assign({clearedAtISO:new Date(o).toISOString(),adapterVersion:K},t&&typeof t=="object"?t:{});let u=null;return typeof i.CustomEvent=="function"?u=new i.CustomEvent(e,{detail:c}):i.document&&typeof i.document.createEvent=="function"?(u=i.document.createEvent("CustomEvent"),u.initCustomEvent(e,!1,!1,c)):typeof i.Event=="function"&&(u=new i.Event(e),u.detail=c),u?(i.dispatchEvent(u),!0):!1}catch{return!1}}function ce(e){return ie("vilda:user-state-cleared",e,"__vildaLastUserStateClearedEventAt",150)}function ae(e){return ie("vilda:module-state-cleared",e,null,0)}function k(e){const t=e&&typeof e=="object"&&!Array.isArray(e)?e:{},r=t[_]&&typeof t[_]=="object"&&!Array.isArray(t[_])?t[_]:{};return r.v=1,r.byId=r.byId&&typeof r.byId=="object"&&!Array.isArray(r.byId)?r.byId:{},r.byName=r.byName&&typeof r.byName=="object"&&!Array.isArray(r.byName)?r.byName:{},r.radio=r.radio&&typeof r.radio=="object"&&!Array.isArray(r.radio)?r.radio:{},r.datasetById=r.datasetById&&typeof r.datasetById=="object"&&!Array.isArray(r.datasetById)?r.datasetById:{},r.globals=r.globals&&typeof r.globals=="object"&&!Array.isArray(r.globals)?r.globals:{},t[_]=r,t}function je(){try{if(M()||R())return!1;const e=T("local"),t=T("session");if(!e||!t)return!1;const r=e.getItem(a.SHARED_USER_DATA);return r==null||r===""?!1:(t.getItem(a.SHARED_USER_DATA)==null&&t.setItem(a.SHARED_USER_DATA,r),e.removeItem(a.SHARED_USER_DATA),!0)}catch{return!1}}je();function Ge(){try{if(M()||R())return!1;const e=T("local"),t=T("session");if(!e||!t)return!1;const r=Object.keys(I).filter(o=>(I[o]||{}).storage==="patient-scoped");r.push(a.DOCPRO_UI);let n=!1;return r.forEach(o=>{try{const c=e.getItem(o);if(c==null||c==="")return;t.getItem(o)==null&&t.setItem(o,c),e.removeItem(o),n=!0}catch(c){}}),n}catch{return!1}}Ge();
/* P-PRZERWANA-PRACA (2026-12-02, decyzja właściciela: „Zapytać po zalogowaniu”).
 * Dotyczy tylko aplikacji z ekranu początkowego iPhone'a (M()) w zwykłym trybie sejfu (!R()).
 * iOS zamyka aplikację w tle. Przy ponownym uruchomieniu sessionStorage jest pusty (brak rekordu
 * sesji sejfu, pacjenta karty i sesji formularza), a stan formularza w localStorage (f()==="local")
 * zostawał bez swojej karty.
 * 1. Bpp_odtworz: jednorazowe odtworzenie stanu karty po „Przywróć” (klucz restoreKey w
 *    sessionStorage zapisuje vilda_przerwana_praca.js tuż przed przeładowaniem). Tylko dokument
 *    najwyższego poziomu, tylko ta sama karta, to samo konto, ważny rekord sesji, ≤ 120 s.
 * 2. Bpp_nowyKontekst: pierwszy dokument nowego kontekstu przeglądania bez rekordu sesji sejfu
 *    usuwa stan formularza poprzedniego uruchomienia, zanim wystartują skrypty. Znacznik contextKey
 *    (sessionStorage) sprawia, że F5, aktualizacja i kolejne ramki niczego nie usuwają.
 * 3. Bpp_sprzatnij: usuwa wygasłe, uszkodzone i osierocone zaszyfrowane kopie („koperty”).
 * Zaszyfrowaną kopię (kluczem konta) pisze i proponuje po zalogowaniu vilda_przerwana_praca.js.
 * Poza aplikacją z ekranu początkowego oraz w pamięci karty („Zaloguj jednorazowo”, „Komputer w pracy”)
 * wszystkie trzy kroki kończą się przed dotknięciem magazynu.
 */
const Bpp_SESJA=Object.freeze(["vildaCurrentPatientId",a.MAIN_SESSION,a.CLCR_SESSION,a.STEROID_SESSION,
  "vilda-save-ref-v1","vildaLoadChoiceV1","vildaDobAgeZapisV1","vildaDobPomiaryV1",
  "vildaDobBisfosfonianyV1","vildaDobPoprawkaWiekuV1","vildaPrevSummaryPid","vildaPrevSummaryAnchor",
  "vildaHomeHistoricalEdit","vildaHomaIdentityRefV1"]);
const Bpp_LOKALNE=Object.freeze([a.SHARED_USER_DATA,a.DOCPRO_UI]
  .concat(Object.keys(I).filter(function(k){return (I[k]||{}).storage==="patient-scoped"})));
const Bpp_TAB_WORK=Object.freeze({session:Bpp_SESJA,scoped:Bpp_LOKALNE,purgeOnly:Object.freeze([a.DOCPRO_LEGACY_STATE])});
const Bpp_KLUCZE=Object.freeze({envelopePrefix:"vilda-przerwana-praca-v1::",restoreKey:"vilda-przerwana-praca-odtworz-v1",
  contextKey:"vilda-przerwana-praca-kontekst-v1",sessionRecordKey:"vilda-vault-session-v2",restoreMaxAgeMs:120000});
// Only the owner and the deadline of the tab's vault session; the key material is never copied.
function Bpp_rekord(){
  try{
    const s=i.sessionStorage,raw=s&&s.getItem(Bpp_KLUCZE.sessionRecordKey);
    if(!raw)return null;
    const r=JSON.parse(raw);
    if(!r||typeof r.userId!=="string"||!r.userId)return null;
    const t=r.expiresAtISO?Date.parse(r.expiresAtISO):NaN;
    return{userId:r.userId,expiresAt:Number.isFinite(t)?t:null};
  }catch{return null}
}
function Bpp_odtworz(){
  if(!M()||R()||i.top!==i)return false;
  const s=i.sessionStorage,l=T("local");
  if(!s||!l)return false;
  const raw=s.getItem(Bpp_KLUCZE.restoreKey);
  if(raw==null)return false;
  s.removeItem(Bpp_KLUCZE.restoreKey);
  let p;try{p=JSON.parse(raw)}catch{return false}
  const rec=Bpp_rekord(),now=Date.now(),created=p&&typeof p.createdAtISO==="string"?Date.parse(p.createdAtISO):NaN;
  if(!p||p.v!==1||!rec||p.userId!==rec.userId||typeof p.tabId!=="string"||p.tabId!==s.getItem(Z)
    ||!(rec.expiresAt>now)||!Number.isFinite(created)||now-created>Bpp_KLUCZE.restoreMaxAgeMs||created-now>5000
    ||typeof p.envelopeKey!=="string"||p.envelopeKey.indexOf(Bpp_KLUCZE.envelopePrefix+p.userId+"::")!==0)return false;
  let e;try{e=JSON.parse(l.getItem(p.envelopeKey))}catch{return false}
  if(!e||e.userId!==p.userId||e.capturedAtISO!==p.envelopeCapturedAtISO)return false;
  const sesja=p.session&&typeof p.session==="object"?p.session:{},lok=p.scoped&&typeof p.scoped==="object"?p.scoped:{};
  const zapisane=[];
  function wpisz(magazyn,k,v){
    if(typeof v==="string"){magazyn.setItem(k,v);if(magazyn.getItem(k)!==v)throw new Error("zapis")}
    else magazyn.removeItem(k);
    zapisane.push([magazyn,k]);
  }
  try{
    Bpp_SESJA.forEach(function(k){wpisz(s,k,Object.prototype.hasOwnProperty.call(sesja,k)?sesja[k]:null)});
    Bpp_LOKALNE.forEach(function(k){wpisz(l,k,Object.prototype.hasOwnProperty.call(lok,k)?lok[k]:null)});
    Bpp_TAB_WORK.purgeOnly.forEach(function(k){wpisz(l,k,null)});
  }catch{
    zapisane.forEach(function(x){try{x[0].removeItem(x[1])}catch{}});
    return false;
  }
  try{l.removeItem(p.envelopeKey)}catch{}
  return true;
}
function Bpp_nowyKontekst(){
  if(!M()||R())return false;
  const s=i.sessionStorage,l=T("local");
  if(!s||!l||s.getItem(Bpp_KLUCZE.contextKey))return false;
  let usuniete=false;
  if(!s.getItem(Bpp_KLUCZE.sessionRecordKey)&&s.getItem("VildaGuestMode")!=="1"){
    Bpp_LOKALNE.concat(Bpp_TAB_WORK.purgeOnly).forEach(function(k){
      try{if(l.getItem(k)!=null){l.removeItem(k);usuniete=true}}catch{}
    });
  }
  s.setItem(Bpp_KLUCZE.contextKey,new Date().toISOString());
  return usuniete;
}
function Bpp_sprzatnij(){
  if(!M()||R())return 0;
  const l=T("local");
  if(!l)return 0;
  let tab=null;try{tab=i.sessionStorage?i.sessionStorage.getItem(Z):null}catch{tab=null}
  const rec=Bpp_rekord(),now=Date.now(),prefix=Bpp_KLUCZE.envelopePrefix;
  let n=0;
  storageKeys(l).filter(function(k){return typeof k==="string"&&k.indexOf(prefix)===0}).forEach(function(k){
    let ok;
    try{
      const rest=k.slice(prefix.length),sep=rest.indexOf("::"),uid=sep>0?rest.slice(0,sep):"",tid=sep>0?rest.slice(sep+2):"";
      const e=JSON.parse(l.getItem(k)),exp=e&&typeof e.expiresAtISO==="string"?Date.parse(e.expiresAtISO):NaN;
      ok=!!(e&&e.v===1&&uid&&tid&&e.userId===uid&&e.sourceTabId===tid&&Number.isFinite(exp)&&exp>now
        &&typeof e.iv==="string"&&e.iv&&typeof e.data==="string"&&e.data);
      // The session of this very tab ended (lock, sign-out, expiry): its copy ends with it.
      if(ok&&tab&&tid===tab&&!rec)ok=false;
    }catch{ok=false}
    if(!ok){try{l.removeItem(k);n++}catch{}}
  });
  return n;
}
try{Bpp_odtworz()}catch{}try{Bpp_nowyKontekst()}catch{}try{Bpp_sprzatnij()}catch{}
// P-KARTY-PRZEKAZYWANIE: klucze chwilowego przekazywania pól między kartami (custom-fixes.js) nie są stanem
// aplikacji: strona zaczyna bez nich, a czyszczenie stanu użytkownika obejmuje także je. Inne klucze zostają.
function clearFieldRelay(){
  ["vilda-form-mirror-ping-v1","vilda-form-bulk-ping-v1"].forEach(function(key){
    try{i.localStorage.removeItem(key)}catch{}
  });
}
clearFieldRelay();
// Draft routing is local to the storage adapter. Neither the marker nor
// data from a different editor can enter the active clinical payload.
// A legacy draft has no marker and is read through the PRO projection.
let growthEditor=null, growthConflict=false, growthGeneration=0;
let growthSeen=null, growthMixed=false;
function growthPlan(){
  if(!i.VildaGrowthMode||i.VildaGrowthMode.pending())return null;
  return i.VildaGrowthMode.free()?"free":i.VildaGrowthMode.pro()?"pro":null;
}
function growthAccount(){
  try{return i.VildaVault?.getCurrentUser?.()?.userId||null}catch{return null}
}
// A guest's draft is not a draft of a Free account. After a reload only this
// marker tells them apart. A guest still reads an older draft marked "free".
function growthMarker(plan=growthPlan()){
  return plan==="free"&&!growthAccount()?"guest":plan;
}
function sameGrowthOwner(marker,plan){
  const own=growthMarker(plan);
  return marker===own||own==="guest"&&marker==="free";
}
// Values typed before the plan is confirmed belong to the first plan and account
// this page then sees, unless it has known another one since its form was empty.
function seeGrowthOwner(plan){
  const account=growthAccount(),was=growthSeen;
  if(was&&(was.plan&&plan&&was.plan!==plan||was.account!==account&&(was.account||was.plan)))growthMixed=true;
  growthSeen={plan:plan||was?.plan||null,account};
}
function isGrowthSessionBlocked(){
  const plan=growthPlan();
  seeGrowthOwner(plan);
  if(plan&&growthEditor&&(growthEditor.plan!==plan||growthEditor.account!==growthAccount()))growthConflict=true;
  return growthConflict;
}
function resetGrowthEditor(){
  growthGeneration++;
  growthEditor=growthSeen=null;
  growthConflict=growthMixed=false;
}
i.document?.addEventListener?.("vilda:user-state-cleared",resetGrowthEditor);
// Another panel can clear the shared session. This page then holds no draft of
// the previous plan, so its editor starts again. A draft that still exists, or
// one that cannot be checked, keeps the block. Registered while the adapter
// loads: a page's own listener already reads the current state.
function releaseClearedGrowthEditor(){
  try{if(B("session").getItem(a.MAIN_SESSION)!==null)return false}catch{return false}
  if(growthEditor||growthConflict)resetGrowthEditor();
  return true;
}
// The caller has checked that no form holds an entry, e.g. when the plan changed
// while the page was still starting. Only the stored draft keeps the block then.
function detachEmptyGrowthEditor(){
  if(!isGrowthSessionBlocked())return false;
  growthEditor=growthSeen=null;growthMixed=false;
  return true;
}
// After a reload the block comes only from the stored draft: this page's form
// never held the other plan's data. Return who wrote the draft and an id of
// this exact draft, account and plan, without any of its content. "fresh" says
// that this page has known no other plan or account, so its entries are new.
// When the two drafts come from different plans, the one that blocks is named.
function keptGrowthDraft(){
  const plan=growthPlan();
  if(!plan||!isGrowthSessionBlocked()||growthEditor&&(growthEditor.plan!==plan||growthEditor.account!==growthAccount()))return null;
  try{
    const main=readSessionDraft(a.MAIN_SESSION),shared=readStoredDraft(f(),a.SHARED_USER_DATA);
    const marks=[main,shared].map(draft=>draft?._vildaGrowthPlan).filter(Boolean);
    const from=marks.find(mark=>!sameGrowthOwner(mark,plan))||marks[0];
    const returned=!!from&&sameGrowthOwner(from,plan);
    return from&&!(returned&&growthEditor)?{from,returned,fresh:!growthMixed,
      id:JSON.stringify([growthAccount(),plan,from,main?.timestampISO||null,shared?.[_]?.updatedAtISO||null])}:null;
  }catch{return null}
}
i.addEventListener?.("vilda:user-state-cleared",releaseClearedGrowthEditor);
i.document?.addEventListener?.("vilda:growth-mode-changed",function(){
  growthGeneration++;
  isGrowthSessionBlocked();
});
function bindGrowthEditor(plan){
  if(plan&&!growthEditor)growthEditor={plan,account:growthAccount()};
}
// A page without the growth editor (e.g. Lab units) never gets a plan. With
// no account in this tab its draft can only come from a guest's Free editor.
// A PRO draft, or any draft while an account session exists, stays hidden.
function guestFreeDraft(marker){
  return (marker==="free"||marker==="guest")&&!i.VildaGrowthMode&&!Bpu();
}
function growthDraft(value) {
  if(!value||typeof value!=="object"||Array.isArray(value))return value;
  const plan=growthPlan();
  const marker=value._vildaGrowthPlan;
  if(marker){
    delete value._vildaGrowthPlan;
    if(!plan){if(!guestFreeDraft(marker))return null}
    else if(!sameGrowthOwner(marker,plan))growthConflict=true;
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
    if(i.VildaGrowthMode)return false;
    const marker=y(storage,key,null)?._vildaGrowthPlan;
    if(!marker)return N(storage,key,value);
    // The guest's Free draft keeps its marker for the Start editor.
    return guestFreeDraft(marker)&&N(storage,key,{...value,_vildaGrowthPlan:marker});
  }
  if(!growthMayWrite(value))return false;
  // A freshly opened tool may try to write before reading its own draft.
  const stored=y(storage,key,null);
  if(stored?._vildaGrowthPlan&&!sameGrowthOwner(stored._vildaGrowthPlan,plan)){growthConflict=true;return false}
  const tick=growthGeneration;
  const raw=j({...value,_vildaGrowthPlan:growthMarker(plan)},{storageType:storage,key});
  if(raw==null||tick!==growthGeneration||plan!==growthPlan()||!growthMayWrite(value))return false;
  bindGrowthEditor(plan);
  return b(storage,key,raw);
}
function F(e){const t=!(e&&e.ensurePersist===!1),r=growthDraft(y(f(),a.SHARED_USER_DATA,{})),n=r&&typeof r=="object"&&!Array.isArray(r)?r:{};return t?k(n):n}function We(e){const t=F(e||{ensurePersist:!1}),r=t&&t[_]&&typeof t[_]=="object"&&!Array.isArray(t[_])?t[_]:{};return{root:t,persist:r,byId:r.byId&&typeof r.byId=="object"&&!Array.isArray(r.byId)?r.byId:{},byName:r.byName&&typeof r.byName=="object"&&!Array.isArray(r.byName)?r.byName:{},radio:r.radio&&typeof r.radio=="object"&&!Array.isArray(r.radio)?r.radio:{},datasetById:r.datasetById&&typeof r.datasetById=="object"&&!Array.isArray(r.datasetById)?r.datasetById:{},globals:r.globals&&typeof r.globals=="object"&&!Array.isArray(r.globals)?r.globals:{}}}function ue(e,t){const r=t||{};if(A()||Gp5()||!growthMayWrite(e)||!r.force&&Y())return!1;const n=r.ensurePersist===!1?e&&typeof e=="object"&&!Array.isArray(e)?e:{}:k(e);if(r.touch!==!1&&n[_]&&typeof n[_]=="object")try{n[_].updatedAtISO=new Date().toISOString()}catch(o){}return writeGrowthDraft(f(),a.SHARED_USER_DATA,n)}function ze(e,t){const r=F();return typeof e=="function"&&e(r,r[_]),ue(r,t||{}),r}function le(e){const t=e||{};t.markClear!==!1&&w(t.durationMs==null?1500:t.durationMs);const r=l(f(),a.SHARED_USER_DATA);if(f()!=="local")try{l("local",a.SHARED_USER_DATA)}catch(n){}return r}function Ue(){const e=y("patient-scoped",a.DOCPRO_UI,null);return e&&typeof e=="object"&&!Array.isArray(e)?e:null}function Ye(e,t){const r=t||{};return A()||Gp5()||!r.force&&Y()||!e||typeof e!="object"||Array.isArray(e)?!1:N("patient-scoped",a.DOCPRO_UI,e)}function _e(e){const t=e||{};t.markClear&&w(t.durationMs==null?1500:t.durationMs);const r=l("patient-scoped",a.DOCPRO_UI);if(f()!=="local")try{l("local",a.DOCPRO_UI)}catch(n){}return t.includeLegacy!==!1&&(l("local",a.DOCPRO_LEGACY_STATE),l("session",a.DOCPRO_LEGACY_STATE)),r}function Ve(){const e=l("local",a.DOCPRO_LEGACY_STATE),t=l("session",a.DOCPRO_LEGACY_STATE);return e||t}function Fe(e){return A()||Gp5()||!growthMayWrite(e)||!e||typeof e!="object"?!1:writeGrowthDraft("session",a.MAIN_SESSION,e)}function Se(){return l("session",a.MAIN_SESSION)}
// For a cold link, an explicitly unspecified sex must block the two
// legacy editors even before plan verification. Return only the routing
// decision for the selected chart, never its draft or permission to write.
function blocksLegacyClinicalRoute(id){
  if(!id||i.sessionStorage?.getItem("vildaCurrentPatientId")!==id)return false;
  const draft=y("session",a.MAIN_SESSION,null);
  if(!draft||draft.patientId&&draft.patientId!==id||draft.visit?.patientId&&draft.visit.patientId!==id)return false;
  return (draft.visit?.patientId||draft.patientId)===id&&draft.user?.sex==="";
}
// Przy weryfikacji pacjenta i usuwaniu starego pomiaru tylko rzeczywisty
// brak klucza oznacza brak szkicu. Błąd odczytu musi zatrzymać operację.
function readSessionDraft(key){return readStoredDraft("session",key)}
function readStoredDraft(storage,key){
  const raw=B(storage).getItem(key);
  if(raw===null)return null;
  const value=JSON.parse(raw);
  if(!value||typeof value!=="object"||Array.isArray(value))throw new Error("Nieprawidłowy szkic sesji.");
  return value;
}
function ke(options){
  // Whose draft it is does not depend on the plan. These two identifiers are
  // available before the plan is confirmed and in a plan conflict. Nothing
  // else from the draft is, and reading them does not bind the growth editor.
  if(options?.ownerOnly){
    const draft=readSessionDraft(a.MAIN_SESSION);
    return draft&&{patientId:draft.patientId??null,visit:{patientId:draft.visit?.patientId??null}};
  }
  return growthDraft(options?.strict ? readSessionDraft(a.MAIN_SESSION) : y("session",a.MAIN_SESSION,null));
}
// The identifiers of the open visit are not growth data. Return only them,
// whether or not the plan for the draft itself has been confirmed.
function readMainSessionVisit(){
  const visit=y("session",a.MAIN_SESSION,null)?.visit;
  if(!visit||typeof visit!=="object"||Array.isArray(visit))return null;
  return {patientId:visit.patientId??null,visitId:visit.visitId??null};
}
function Ke(options){
  try{
    const draft=readSessionDraft(a.CLCR_SESSION);
    if(!draft)return null;
    if(options?.fieldsOnly){
      // Do czyszczenia stanu wspólnego wystarczają nazwy starych pól.
      const empty=values=>Object.fromEntries(Object.keys(values||{}).map(key=>[key,null]));
      return {inputs:empty(draft.inputs),preservedInputs:empty(draft.preservedInputs)};
    }
    const id=i.sessionStorage.getItem("vildaCurrentPatientId"),main=ke({ownerOnly:true});
    if(main?.patientId&&main.patientId!==id||main?.visit?.patientId&&main.visit.patientId!==id)return null;
    return draft;
  }catch(error){
    if(options?.fieldsOnly)throw error;
    return null;
  }
}
// P-PRO-HISTORY: values typed while the draft of another plan is kept must not
// join that draft. Klirens reads its own session next to the restored person.
function Je(e){return A()||Gp5()||isGrowthSessionBlocked()||!e||typeof e!="object"?!1:N("session",a.CLCR_SESSION,e)}function Ee(){return l("session",a.CLCR_SESSION)}function Ze(){return y("session",a.STEROID_SESSION,null)}function xe(e){return A()||Gp5()||!e||typeof e!="object"?!1:N("session",a.STEROID_SESSION,e)}function de(){return l("session",a.STEROID_SESSION)}function Xe(e){resetGrowthEditor();clearFieldRelay();const t=e||{},r=t.durationMs==null?2500:t.durationMs;t.markClear!==!1&&w(r),oe(r),le({markClear:!1}),_e({includeLegacy:!0,markClear:!1});let n=null;return t.includeModuleState!==!1&&(n=ne({scope:t.moduleScope||"all",includePreferences:t.includePreferences===!0,source:t.source||"adapter.clearUserState",dispatchEvent:!1})),t.includeSessions!==!1&&(Se(),Ee(),de()),t.dispatchEvent!==!1&&ce({source:t.source||"adapter.clearUserState",includeSessions:t.includeSessions!==!1,includeModuleState:t.includeModuleState!==!1,moduleScope:t.moduleScope||"all",includePreferences:t.includePreferences===!0,moduleRemovedKeys:n&&n.removedKeys?n.removedKeys:[],durationMs:r}),!0}const fe="__vilda_e5_migration_v1__";function Ie(){try{const e=T("local"),t=i.sessionStorage;if(!e||!t)return{migrated:0,skipped:0,alreadyDone:!1};try{if(e.getItem(fe))return{migrated:0,skipped:0,alreadyDone:!0}}catch(c){}let r=0,n=0;const o=P+"l:";Object.keys(I).forEach(function(c){const u=I[c];if(!u||u.storage!=="local-persistent"&&u.storage!=="cloud-synced")return;const E=o+c;let S=null;try{S=t.getItem(E)}catch(d){}if(S==null)return;let L=null;try{L=e.getItem(c)}catch(d){}if(L!=null){n++;try{t.removeItem(E)}catch(d){}return}try{e.setItem(c,S);try{t.removeItem(E)}catch(d){}r++}catch{n++}});try{e.setItem(fe,"1")}catch(c){}return r>0&&O("Migracja E5 uko\u0144czona: "+r+" kluczy ephemeral \u2192 localStorage"+(n>0?" (pomini\u0119to "+n+" z powodu konfliktu)":""),null,{migrated:r,skipped:n}),{migrated:r,skipped:n,alreadyDone:!1}}catch(e){return O("B\u0142\u0105d migracji E5 (legacy ephemeral preferences)",e,null),{migrated:0,skipped:0,error:!0}}}(function(){Ie()})();const Ae=Object.freeze({__vildaPersistenceAdapter:!0,version:K,KEYS:a,MODULE_KEYS:s,MODULE_KEY_META:I,PERSIST_KEY:_,refreshSessionModes,setEphemeralMode:pe,isEphemeralMode:ye,setCloudOnlyMode:Ne,isCloudOnlyMode:Le,isMemoryPersistenceActive:R,purgeEphemeralData:v,getStorage:B,safeParse:X,safeStringify:j,cloneJSON:Ce,readRaw:G,writeRaw:b,readJSON:y,writeJSON:N,removeKey:l,normalizeModuleKey:p,readModuleRaw:q,writeModuleRaw:ee,readModuleJSON:te,writeModuleJSON:re,removeModuleKey:Be,readPreferenceRaw:z,writePreferenceRaw:U,readPreferenceJSON:ge,writePreferenceJSON:he,readBooleanPreference:He,writeBooleanPreference:Pe,readNumberPreference:ve,writeNumberPreference:Me,onPreferenceWrite:me,applyPreferenceFromCloud:De,migrateLegacyEphemeralPreferences:Ie,clearModuleState:ne,pauseAutosave:oe,markClearInProgress:w,isAutosaveSuppressed:Y,isClearInProgress:A,isRestoring:V,withRestoring:we,dispatchUserStateCleared:ce,dispatchModuleStateCleared:ae,ensurePersistRoot:k,readShared:F,readSharedPersist:We,writeShared:ue,updateShared:ze,clearShared:le,readDocproUi:Ue,writeDocproUi:Ye,clearDocproUi:_e,clearLegacyDocproState:Ve,isGrowthSessionBlocked,releaseClearedGrowthEditor,detachEmptyGrowthEditor,keptGrowthDraft,growthGeneration:()=>growthGeneration,readMainSession:ke,writeMainSession:Fe,readMainSessionVisit,blocksLegacyClinicalRoute,clearMainSession:Se,readClcrSession:Ke,writeClcrSession:Je,clearClcrSession:Ee,readSteroidSession:Ze,writeSteroidSession:xe,clearSteroidSession:de,clearUserState:Xe,getTabId:Re,sessionLoadNotice,isIosStandalonePwa:M,patientScopedStorageType:f,TAB_WORK_KEYS:Bpp_TAB_WORK,DRAFT_KEYS:Bpp_KLUCZE});i.VildaPersistence=Ae,i.vildaPersistence=Ae})(typeof window<"u"?window:typeof globalThis<"u"?globalThis:this);
