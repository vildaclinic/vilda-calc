(function(s){"use strict";if(s){if(typeof s.vildaSafeInit!="function"){const A=Object.create(null);s.vildaSafeInit=function(a,S,i){const h=String(a||"anonymous-init");if(!((i||{}).once!==!1&&A[h])){A[h]=!0;try{return typeof S=="function"?S():void 0}catch(w){s.console&&typeof s.console.warn=="function"&&s.console.warn("[custom-fixes:init] "+h+" failed",w);return}}}}typeof s.vildaOnReady!="function"&&(s.vildaOnReady=function(A,a,S){const i=function(){return s.vildaSafeInit(A,a,S)};if(!s.document||s.document.readyState!=="loading")return i();s.document.addEventListener("DOMContentLoaded",i,{once:!0})})}})(typeof window<"u"?window:this);function vildaCustomSetTrustedHtml(s,A,a){if(!s)return!1;const S=A==null?"":String(A);try{return typeof window<"u"&&window.VildaHtml&&typeof window.VildaHtml.setTrustedHtml=="function"?window.VildaHtml.setTrustedHtml(s,S,{context:a||"custom-fixes"}):(s.textContent=S,!0)}catch(i){return typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("custom-fixes.js",i,{helper:"setTrustedHtml",context:a||""}),!1}}function vildaCustomClearHtml(s){if(!s)return!1;try{return typeof window<"u"&&window.VildaHtml&&typeof window.VildaHtml.clearHtml=="function"?window.VildaHtml.clearHtml(s):(s.textContent="",!0)}catch(A){return typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("custom-fixes.js",A,{helper:"clearHtml"}),!1}}function vildaCustomHasHtmlContent(s){if(!s)return!1;try{return typeof window<"u"&&window.VildaHtml&&typeof window.VildaHtml.hasHtmlContent=="function"?window.VildaHtml.hasHtmlContent(s):!!String(s.textContent||"").trim()}catch(A){return typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("custom-fixes.js",A,{helper:"hasHtmlContent"}),!1}}(function(){"use strict";/* P-OSTATNI-2a: scalanie kart Left/Right „Podsumowania wynikow" na telefonie usuniete — podzialu na dwie karty juz nie ma (jedna karta porownania na pelna szerokosc). */function hasPinnedGabinetHeader(element) {
  return document.documentElement.classList.contains("vilda-fixed-gabinet-header") &&
    element.closest(".main-content[data-vhome-screen]");
}
function A() {
  const prototype = Element.prototype;
  if (prototype._vildaOrigScrollIntoView) {
    if (window.innerWidth < 700 || window.innerWidth >= 992) return;
    prototype.scrollIntoView = prototype._vildaOrigScrollIntoView;
    delete prototype._vildaOrigScrollIntoView;
    return;
  }
  if (window.innerWidth >= 700 && window.innerWidth < 992) return;
  const nativeScroll = prototype._vildaOrigScrollIntoView = prototype.scrollIntoView;
  if (window.innerWidth < 700) {
    prototype.scrollIntoView = function (options) {
      if (hasPinnedGabinetHeader(this)) nativeScroll.call(this, options);
    };
    return;
  }
  prototype.scrollIntoView = function (options) {
    if (hasPinnedGabinetHeader(this)) return nativeScroll.call(this, options);
    const target = this;
    setTimeout(function () {
      try {
        if (options && typeof options === "object" && options.block && options.block !== "start") {
          nativeScroll.call(target, options);
          return;
        }
        const header = document.querySelector("header");
        const headerHeight = header ? header.getBoundingClientRect().height : 64;
        window.scrollTo({
          top: Math.round(target.getBoundingClientRect().top + window.pageYOffset - headerHeight - 12),
          behavior: options && options.behavior || "smooth"
        });
      } catch {}
    }, 100);
  };
}
window.vildaSafeInit("custom-fixes:auto-scroll-toggle",function(){A(),window.addEventListener("resize",A)});function a(){try{var w=document.getElementById("infoMessages"),d=document.querySelector("fieldset.user-card"),l=document.getElementById("errorBox"),E=document.getElementById("compareInstruction");if(!w||!d)return;var x=!1;if(l){var p=window.getComputedStyle(l);x=p.display!=="none"&&l.innerText.trim().length>0}var L=!1;if(E){var M=window.getComputedStyle(E);L=M.display!=="none"&&E.innerText.trim().length>0}if(!x&&!L){w.style.display="none",w.style.minHeight="";return}if(w.style.display="",x&&L&&window.innerWidth>=700){var j=d.offsetHeight;j&&j>0?w.style.minHeight=j+"px":w.style.minHeight=""}else w.style.minHeight=""}catch(F){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("custom-fixes.js",F,{line:186})}}function S(){var w=document.getElementById("errorBox"),d=document.getElementById("compareInstruction"),l={childList:!0,subtree:!0,attributes:!0,characterData:!0};if(w){var E=new MutationObserver(a);E.observe(w,l)}if(d){var x=new MutationObserver(a);x.observe(d,l)}}window.vildaOnReady("custom-fixes:info-card-height",function(){a(),S()}),window.vildaSafeInit("custom-fixes:info-card-resize-listener",function(){window.addEventListener("resize",a)}),(function(){const l=[0,1,2,3];function E(L,M,j,F){const I=parseInt(L,10);return isNaN(I)?F:Math.min(j,Math.max(M,I))}function x(L,M){if(L==null||L==="")return M;const j=String(L).trim().toLowerCase();return["1","true","yes","on"].includes(j)?!0:["0","false","no","off"].includes(j)?!1:M}function p(){try{const L=document.body;if(!L)return;let M=0,j=0,F=0;try{const I=typeof window<"u"?window.VildaPersistence:null,o=I&&typeof I.readPreferenceRaw=="function"?function(H,T){return I.readPreferenceRaw(H,T)}:function(H,T){return T},b=o("DARK_BG_LEVEL",null);b!==null&&(M=E(b,0,2,0));const n=o("GLASS_LEVEL",null);n!==null&&(j=E(n,0,4,0));const c=x(o("HIGH_CONTRAST_ENABLED",null),!1),z=E(o("HIGH_CONTRAST_LEVEL",null),1,3,2);F=c?z:0}catch(I){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("custom-fixes.js",I,{line:266})}M>0&&L.classList.remove("professional-bg"),L.classList.remove("dark-bg-level-0","dark-bg-level-1","dark-bg-level-2"),L.classList.remove("glass-level-0","glass-level-1","glass-level-2","glass-level-3","glass-level-4"),L.classList.remove(...l.map(I=>"high-contrast-level-"+I)),L.classList.add("dark-bg-level-"+M),L.classList.add("glass-level-"+j),L.classList.add("high-contrast-level-"+F)}catch(L){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("custom-fixes.js",L,{line:279})}}if(typeof window<"u")try{window.applyThemeCustom=p}catch(L){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("custom-fixes.js",L,{line:285})}window.vildaOnReady("custom-fixes:apply-theme-custom",p)})();function i(){if(!document.getElementById("shortcutStyleInjected")){var w=document.createElement("style");w.id="shortcutStyleInjected",w.textContent=`
      .mini-summary .shortcut-dropdown {
        max-height: 24rem !important;
      }
      .mini-summary .shortcut-option {
        padding: 0.7rem 1.2rem !important;
        line-height: 1.4 !important;
        white-space: normal !important;
        word-break: break-word !important;
        overflow-wrap: anywhere !important;
        text-overflow: unset !important;
        overflow: visible !important;
      }
    `,document.head.appendChild(w)}}function h(w,d){if(window.innerWidth<700)return;const l=document.getElementById(w),E=document.getElementById(d);if(!l||!E)return;const x=Array.from(l.querySelectorAll(".gh-test-card")),p=Array.from(E.querySelectorAll(".gh-test-card")),L=x.concat(p),M=L.length;if(!M)return;const j=Math.floor(M/2),F=M-j;vildaCustomClearHtml(l),vildaCustomClearHtml(E),L.forEach(I=>{I.style.flex="",I.style.flexGrow="",I.style.flexShrink="",I.style.flexBasis=""}),L.forEach((I,o)=>{o<j?l.appendChild(I):E.appendChild(I),I.style.flex="0 0 auto"}),l.style.paddingBottom="0",E.style.paddingBottom="0",l.style.height="auto",E.style.height="auto",requestAnimationFrame(()=>{const I=l.getBoundingClientRect().height,o=E.getBoundingClientRect().height;I<o?(l.style.paddingBottom=`${o-I}px`,E.style.paddingBottom="0"):o<I&&(E.style.paddingBottom=`${I-o}px`,l.style.paddingBottom="0")})}function u(){h("ghTestsLeft","ghTestsRight"),h("ogttTestsLeft","ogttTestsRight"),h("acthTestsLeft","acthTestsRight")}window.vildaOnReady("custom-fixes:adjust-test-cards",u),window.vildaSafeInit("custom-fixes:test-card-resize-listener",function(){window.addEventListener("resize",u)}),["toggleGhTests","toggleOgttTests","toggleActhTests"].forEach(w=>{const d=document.getElementById(w);d&&d.addEventListener("click",function(){setTimeout(u,0)})})})(),(function(){"use strict";let s=null;function A(){}window.vildaOnReady("custom-fixes:igf-endo-reposition-listeners",function(){const a=document.getElementById("toggleIgfTests"),S=document.getElementById("toggleEndoTests");a&&a.addEventListener("click",function(){requestAnimationFrame(()=>{const i=document.getElementById("ghIgfTherapyCard");i&&i.style.display!=="none"&&(s="igf")})},!1),S&&S.addEventListener("click",function(){requestAnimationFrame(()=>{const i=document.getElementById("ghButtonWrapper");i&&i.style.display!=="none"&&(s="endo")})},!1),window.addEventListener("resize",A)}),window.vildaOnReady("custom-fixes:zscore-toggle-override",function(){const a=document.getElementById("toggleZscore");a&&a.addEventListener("click",function(S){S.stopPropagation(),S.stopImmediatePropagation();const i=document.getElementById("zscoreCard");i&&i.style.display!=="none"&&i.style.display!==""?(i&&(i.style.display="none"),this.classList.remove("active-toggle")):(i&&(i.style.display="block"),this.classList.add("active-toggle"));try{typeof adjustTestButtonWidths=="function"&&requestAnimationFrame(()=>adjustTestButtonWidths())}catch(u){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("custom-fixes.js",u,{line:606})}},!0)})})(),(function(){function s(){try{var A=document.getElementById("scrollTopBtn");A&&(A.style.display="flex")}catch(a){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("custom-fixes.js",a,{line:629})}}window.vildaOnReady("custom-fixes:show-scroll-top-button",s)})(),(function(){function s(i,h){if(typeof showTooltip=="function")try{showTooltip(i,h);return}catch{}var u=window.VildaChrome;if(u&&typeof u.showTip=="function")try{u.showTip(i,h);return}catch{}typeof alert=="function"&&alert(h)}function A(){var i=window.VildaSession;if(i&&typeof i.isLoggedIn=="function")return i.isLoggedIn();var h=window.VildaAuthUI;if(h&&typeof h.isGuestMode=="function"&&h.isGuestMode())return!1;var u=window.VildaVault;return!!(u&&typeof u.isUnlocked=="function"&&u.isUnlocked())}/* P-MARTWE-PRZYCISKI (2026-09-14): #saveDataBtn nie istnieje w zadnej stronie — opcje zapisu
   przeniesiono do menu. Zostaje wylacznie #saveDataBtnSidebar, ktory naprawde tam jest. */
var restoringTip="Trwa przywracanie danych pacjenta. Poczekaj chwilę i zapisz ponownie.";
// Po F5 pola są puste, a sejf zamknięty, dopóki trwa odtwarzanie. To nie jest brak danych ani brak logowania.
function stillRestoring(){
  try{
    if(!A())return window.VildaSession?.isRestoringLogin?.()===true;
    var data=window.VildaDataImportExport;
    return data?.getInitialMainSessionRestoreState?.()===null&&
      ["auth-pending","main-session-restore-pending","restore-in-progress","growth-plan-pending","dob-restore-pending","docpro-restore-pending","intake-restore-pending"]
        .includes(data.getSaveReadiness?.().reason);
  }catch{return false}
}
function a(){var h=document.getElementById("saveDataBtnSidebar"),u=document.getElementById("addVisitNoteBtnSidebar"),w=A(),d=null;try{var l=document.getElementById("name")||document.getElementById("fullName"),E=document.getElementById("age"),x=document.getElementById("ageMonths"),p=document.getElementById("weight"),L=document.getElementById("height"),M=E?parseFloat(E.value):NaN,j=x?parseFloat(x.value):NaN,F=isFinite(M)&&M>=0||isFinite(j)&&j>=0,I=!!(p&&isFinite(parseFloat(p.value))&&parseFloat(p.value)>0),o=!!(L&&isFinite(parseFloat(L.value))&&parseFloat(L.value)>0),b=!!(l&&l.value&&l.value.trim().length);w?F&&I&&o?b||(d="Podaj \u201EImi\u0119 i Nazwisko\u201D przed zapisem."):d="Uzupe\u0142nij: wiek, wag\u0119 i wzrost przed zapisem.":d="Zaloguj si\u0119, aby zapisywa\u0107 dane pacjent\xF3w."}catch{d=null}
if(d&&stillRestoring())d=restoringTip;
var form=window.VildaDataImportExport,action=form?.getHomeVisitSaveAction?.();
if(action)d=action.reason;
else if(w && window.__VILDA_HOME_GABINET_PREVIEW__===true && typeof form?.getHomeVisitSaveAction!=="function")
  d=document.getElementById("calcForm")?"Trwa przygotowywanie wizyty.":"Wizytę możesz zapisać w jej formularzu.";
// P-FORMULARZ-BEZ-KARTY: a kartoteka form without an open card cannot be saved;
// a classic save would create a duplicate patient.
if(!d)try{var Bfb=window.VildaSaveStatusIndicator?.getUnboundForm?.();if(Bfb)d="Formularz pacjenta"+(Bfb.name?" "+Bfb.name:"")+" nie ma otwartej karty, więc nie można go zapisać. Wyczyść formularz albo wybierz pacjenta z listy."}catch{}
// DOB and intake are restored asynchronously. Either producer can still own
// the form after the vault has already published the saved snapshot.
if(!d)try{
  var intakeReady=typeof window.vildaGetIntakeRestoreReadiness==="function"?window.vildaGetIntakeRestoreReadiness():null;
  var dob=window.VildaDobAge;
  if(intakeReady?.failed===true)d="Nie udało się odtworzyć obliczeń do zapisu. Sprawdź dane formularza.";
  else if(intakeReady?.pending===true||(typeof dob?.restorePending==="function"&&dob.restorePending()))d=restoringTip;
}catch{d="Nie można potwierdzić gotowości formularza do zapisu."}
if(h)h.disabled=!!d;
if(h&&(d?(h.setAttribute("disabled",""),h.setAttribute("aria-disabled","true"),h.setAttribute("data-tip",d)):(h.removeAttribute("disabled"),h.removeAttribute("aria-disabled"),h.removeAttribute("data-tip"))),u){var n=(function(Gq5d){/* P-POWLOKA-OBCY: dokument nieaktualny celuje w pacjenta, ktorego dane trzyma */try{var Gq5v=window.VildaPanelPacjent;return Gq5v&&typeof Gq5v.cel=="function"?Gq5v.cel(Gq5d):Gq5d}catch{return Gq5d}})((function(){try{return window.sessionStorage&&window.sessionStorage.getItem("vildaCurrentPatientId")||null}catch{return null}})()||window._vildaCurrentPatientId/* P-POWLOKA-ID: sesja karty przed zmienna panelu */),c=document.getElementById("age"),z=document.getElementById("ageMonths"),H=document.getElementById("height"),T=document.getElementById("weight"),D=!!(c&&c.value||z&&z.value),$=!!(H&&parseFloat(H.value)>0||T&&parseFloat(T.value)>0),oe=w&&!!n&&D&&$;/* P-NOTATKI-2 (G20, decyzja wlasciciela D11): podpowiedz wylaczonego przycisku mowi, czego brakuje,
   i pochodzi z jednego zrodla (VildaSession.TOOLTIPS.visitNote). Do SW 1.0.985 bramka nigdy nie
   ustawiala data-tip, wiec na kazdej stronie — takze bez formularza — wisial jeden staly tekst. */
var Qt0=(window.VildaSession&&window.VildaSession.TOOLTIPS&&window.VildaSession.TOOLTIPS.visitNote||{}),Qt1=null;if(!oe)if(!c&&!z)Qt1=Qt0.notOnThisPage||"Dodawanie notatki do wizyty jest dost\u0119pne na stronie Start i DocPro.";else if(!w)Qt1=Qt0.notLoggedIn||"Zaloguj si\u0119, aby dodawa\u0107 notatki do wizyt.";else if(!n)Qt1=Qt0.noPatient||'Aby doda\u0107 notatk\u0119 do wizyty, najpierw wczytaj pacjenta z listy \u201EPacjenci\u201D lub zapisz nowego pacjenta (\u201EZapisz dane\u201D). Notatka kotwiczy si\u0119 do konkretnej osoby w bazie.';else if(!D)Qt1=Qt0.noAge||"Wpisz wiek pacjenta, aby zakotwiczy\u0107 notatk\u0119 do tej wizyty.";else Qt1=Qt0.noMeasure||"Wpisz wzrost lub mas\u0119 cia\u0142a, aby zakotwiczy\u0107 notatk\u0119 do tej wizyty.";oe?(u.removeAttribute("disabled"),u.removeAttribute("aria-disabled"),u.removeAttribute("data-tip")):(u.setAttribute("disabled",""),u.setAttribute("aria-disabled","true"),u.setAttribute("data-tip",Qt1))}}function S(){var i=document.getElementById("saveDataBtnSidebar"),h=document.getElementById("patientsListBtnSidebar"),u=document.getElementById("addVisitNoteBtnSidebar");i&&(i._cfBound=!0),h&&(h._cfBound=!0),u&&(u._cfBound=!0);/* Styl .vilda-save-soft-disabled dokladany byl wylacznie do usunietego wyzej #saveDataBtn,
   wiec razem z nim znika. */
  // The DOB listener may be registered after this menu. Read its pending
  // counter after the load event has reached all listeners, before next paint.
  ["vilda:patient-loaded","vilda:state-restored","vilda:persist-restored"].forEach(function(type){
    document.addEventListener(type,function(){Promise.resolve().then(a)});
  });
  ["vilda:dob-restored","vilda:auth-boot-settled","vilda:growth-mode-changed","vilda:initial-main-session-restore-settled"].forEach(function(type){
    document.addEventListener(type,a);
  });
  // Bez pliku logowania nie ma zdarzeń końca odtwarzania.
  window.addEventListener("load",a);
  document.addEventListener("vilda:unbound-form-changed",a);
  a(),i&&i.addEventListener("click",function(n){if(n.preventDefault(),!A()){var c=stillRestoring()?restoringTip:window.VildaSession&&window.VildaSession.TOOLTIPS.saveData.notLoggedIn||"Zapisywanie danych jest zarezerwowane dla zalogowanych u\u017Cytkownik\xF3w.";s(i,c);return}if(i.hasAttribute("disabled")){var z=i.getAttribute("data-tip")||"Aby zapisa\u0107 dane, uzupe\u0142nij wymagane pola.";s(i,z);return}if(window.vildaExport&&typeof window.vildaExport.saveUserData=="function"){/* P-ZAPIS-SIATKA: the overlay does not consume showTooltip. Avoid leaving
   the legacy one-shot tooltip wrapper installed after a successful save. */
if(window.VildaSaveFeedback&&typeof window.VildaSaveFeedback.capture==="function"){
  window.vildaExport.saveUserData();a();return;
}
var H=window.showTooltip;window.showTooltip=function(D,$){window.showTooltip=H,s(i,$)};try{window.vildaExport.saveUserData()}catch(T){throw window.showTooltip=H,T}a()}}),h&&h.addEventListener("click",function(n){if(n.preventDefault(),!A()){s(h,window.VildaSession&&window.VildaSession.TOOLTIPS.patients.notLoggedIn||"Zaloguj si\u0119, aby przegl\u0105da\u0107 baz\u0119 pacjent\xF3w.");return}var c=window.VildaAuthUI;if(!c||typeof c.showPatientsList!="function"){s(h,window.VildaSession&&window.VildaSession.TOOLTIPS.patients.unavailable||"Modu\u0142 pacjent\xF3w niedost\u0119pny \u2014 od\u015Bwie\u017C stron\u0119.");return}var z=typeof window.applyLoadedData=="function";c.showPatientsList(z?function(H){if(H&&typeof window.applyLoadedData=="function")try{window.applyLoadedData(H)}catch{}window.VildaChrome&&typeof window.VildaChrome.refreshPatientChip=="function"&&window.VildaChrome.refreshPatientChip()}:null)}),u&&u.addEventListener("click",function(n){if(n.preventDefault(),u.hasAttribute("disabled")||u.getAttribute("aria-disabled")==="true"){var c=u.getAttribute("data-tip")||'Aby doda\u0107 notatk\u0119 do wizyty, najpierw wczytaj pacjenta z listy \u201EPacjenci\u201D lub zapisz nowego pacjenta (\u201EZapisz dane\u201D). Notatka kotwiczy si\u0119 do konkretnej osoby w bazie.';s(u,c);return}if(!A()){s(u,(window.VildaSession&&window.VildaSession.TOOLTIPS&&window.VildaSession.TOOLTIPS.visitNote||{}).notLoggedIn||"Zaloguj si\u0119, aby dodawa\u0107 notatki do wizyt.");return}var z=(function(Gq5d){/* P-POWLOKA-OBCY: dokument nieaktualny celuje w pacjenta, ktorego dane trzyma */try{var Gq5v=window.VildaPanelPacjent;return Gq5v&&typeof Gq5v.cel=="function"?Gq5v.cel(Gq5d):Gq5d}catch{return Gq5d}})((function(){try{return window.sessionStorage&&window.sessionStorage.getItem("vildaCurrentPatientId")||null}catch{return null}})()||window._vildaCurrentPatientId/* P-POWLOKA-ID: sesja karty przed zmienna panelu */);if(!z){s(u,(window.VildaSession&&window.VildaSession.TOOLTIPS&&window.VildaSession.TOOLTIPS.visitNote||{}).noPatient||'Aby doda\u0107 notatk\u0119 do wizyty, najpierw wczytaj pacjenta z listy \u201EPacjenci\u201D lub zapisz nowego pacjenta (\u201EZapisz dane\u201D). Notatka kotwiczy si\u0119 do konkretnej osoby w bazie.');return}var H=document.getElementById("age"),T=document.getElementById("ageMonths"),D=document.getElementById("height"),$=document.getElementById("weight"),oe=H?parseFloat(H.value):NaN,U=T?parseFloat(T.value):NaN,Z=D?parseFloat(D.value):NaN,te=$?parseFloat($.value):NaN,ne=isFinite(oe)||isFinite(U),Ae=isFinite(Z)&&Z>0||isFinite(te)&&te>0;if(!ne||!Ae){/* P-NOTATKI-3 (G31): ostatni komunikat bramki, ktory omijal jedno zrodlo tekstow. */s(u,(window.VildaSession&&window.VildaSession.TOOLTIPS&&window.VildaSession.TOOLTIPS.visitNote||{}).noAgeOrMeasure||"Wpisz wiek oraz wzrost lub mas\u0119 cia\u0142a, aby zakotwiczy\u0107 notatk\u0119 do tej wizyty.");return}/* P-NOTATKI-2 (G8, decyzja wlasciciela D7): kotwica liczona TA SAMA formula co pomiar w sejfie
   (VildaVault.ageMonthsFromForm = Math.round(lata*12+miesiace)). parseInt("2.5") dawal 24 mies.
   zamiast 30 — notatka wisiala w Historii pod wiekiem, dla ktorego pomiaru nie bylo.
   G9 (D8): 0 mies. (noworodek) to poprawny wiek pomiaru, wiec odrzucamy dopiero wartosc ujemna. */
var Qf=window.VildaVault&&typeof window.VildaVault.ageMonthsFromForm=="function"?window.VildaVault.ageMonthsFromForm:function(Qa,Qb){var Qc=typeof Qa=="number"&&isFinite(Qa)?Qa:null,Qd=typeof Qb=="number"&&isFinite(Qb)?Qb:null;return Qc==null&&Qd==null?null:Math.round((Qc||0)*12+(Qd||0))},Ie=Qf(isFinite(oe)?oe:null,isFinite(U)?U:null);if(Ie==null||Ie<0||Ie>1200){s(u,(window.VildaSession&&window.VildaSession.TOOLTIPS&&window.VildaSession.TOOLTIPS.visitNote||{}).badAge||"Nieprawid\u0142owy wiek pacjenta.");return}var be=window.VildaAuthUI;if(!be||typeof be.showPatientNoteEditor!="function"){s(u,(window.VildaSession&&window.VildaSession.TOOLTIPS&&window.VildaSession.TOOLTIPS.visitNote||{}).unavailable||"Modu\u0142 notatek niedost\u0119pny \u2014 od\u015Bwie\u017C stron\u0119.");return}be.showPatientNoteEditor({patientId:z,note:null,suggestLinkedAge:Ie,/* P-NOTATKI-3 (G18): po zapisie arkusz znikal bez slowa, a jedyny slad, ze notatka istnieje,
   byl w Historii karty pacjenta - czyli na innym ekranie. Potwierdzenie idzie przez dymek
   aplikacji (VildaDymek), bo on stoi niezaleznie od paska bocznego, ktory na telefonie jest
   schowany. Bez nazwiska i bez tresci: dymek moze zobaczyc ktos poza gabinetem. */
onSaved:function(){try{window.VildaDymek&&typeof window.VildaDymek.pokaz=="function"&&window.VildaDymek.pokaz("Notatka zapisana.",{ton:"ok"})}catch{}}})}),document.addEventListener("vilda:patient-loaded",function(n){try{var c=n&&n.detail&&n.detail.patientId;if(typeof c=="string"&&c){window._vildaCurrentPatientId=c;try{window.sessionStorage.setItem("vildaCurrentPatientId",c)}catch{}try{a()}catch{}}}catch{}});try{if(!window._vildaCurrentPatientId&&window.sessionStorage){var l=window.sessionStorage.getItem("vildaCurrentPatientId");typeof l=="string"&&l&&(window._vildaCurrentPatientId=l)}}catch{}function E(n){return String(n??"").replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}var x=null;function p(){try{var n=document.getElementById("vildaLoadChoiceModal");n&&n.parentNode&&n.parentNode.removeChild(n),x&&(document.removeEventListener("keydown",x,!0),x=null)}catch{}}function L(){try{let D=function($,oe){var U=document.getElementById($);if(U){try{U.disabled=!1,U.readOnly=!1}catch{}U.value=String(oe);try{U.dispatchEvent(new Event("input",{bubbles:!0})),U.dispatchEvent(new Event("change",{bubbles:!0}))}catch{}}};var T=D,n=window.lastLoadedData,c=n&&n.user&&n.user.dobISO?n.user.dobISO:null,z=window.VildaVault;if(!c||!z||typeof z.calcAgeFromDOB!="function")return;var H=z.calcAgeFromDOB(c);if(!H||typeof H.years!="number")return;D("age",H.years),D("ageMonths",typeof H.ageMonths=="number"?H.ageMonths:0)}catch{}}
/* P-WIEK-NOWY-POMIAR (2026-11-15, decyzja właściciela): „Nowy pomiar” od razu zapisuje pola nowej wizyty
   (wiek, miesiące, masa, wzrost) do sesji wspólnej.
   Dotąd robiło to dopiero lustro pól niżej — 3,2 s po wczytaniu, zdarzeniem change, które userData.js
   zamienia na zapis. Zdarzenia z samego „Nowy pomiar” (L) przypadają na pauzę autozapisu i userData.js je
   pomija. Strony bez formularza (Jednostki lab., pasek historii, przypięcie wyniku) czytają pacjenta właśnie
   z sesji wspólnej (VildaSession.getPatient), więc przejście przed upływem 3,2 s dawało im pacjenta bez
   wieku; w powłoce przy drugim i kolejnym pacjencie w tej samej karcie przeglądarki lustro w ogóle nie
   startuje (F przechwytuje autora, zanim sesja wskaże nowego pacjenta — panel jest wtedy „nieaktualny”),
   więc wiek nie trafiał tam wcale. „Odtwórz zapisany stan” zapisuje te pola od razu; „Nowy pomiar” robi
   teraz to samo. Te same klucze i ta sama postać (tekst z pola), które zapisuje userData.js: najwyższy
   poziom i — gdy już istnieje — kopia byId. Gabinet czyści również obwody nowej wizyty.
   force: zapis jest częścią wczytania, jak syncSharedUserDataFromLoadedData; trwa jeszcze pauza autozapisu. */
function publishNewVisitFields(){
  try{
    var store=window.VildaPersistence;
    if(!store||typeof store.updateShared!="function")return;
    store.updateShared(function(shared,persisted){
      var byId=persisted&&typeof persisted=="object"&&!Array.isArray(persisted)
        &&persisted.byId&&typeof persisted.byId=="object"&&!Array.isArray(persisted.byId)?persisted.byId:null;
      var fields=["age","ageMonths","weight","height"];
      if(window.__VILDA_HOME_GABINET_PREVIEW__===true)fields.push("waistCm","hipCm");
      fields.forEach(function(id){
        var field=document.getElementById(id);
        if(!field)return;
        var value=field.value==null?"":String(field.value);
        shared[id]=value;
        if(byId&&Object.prototype.hasOwnProperty.call(byId,id))byId[id]=value;
      });
    },{force:!0});
  }catch{}
}
function finishLoadChoicePresentation(ticket){try{var api=window.VildaDataImportExport;if(api&&typeof api.finishPatientLoadChoicePresentation==="function")api.finishPatientLoadChoicePresentation(ticket)}catch{}}
function restoreLoadChoicePresentation(ticket,callback){var api=window.VildaDataImportExport;return api&&typeof api.runPatientLoadChoiceRestorePresentation==="function"?api.runPatientLoadChoiceRestorePresentation(ticket,callback):callback()}
function M(n,presentationTicket){try{var c=document.getElementById("restoreStateBtn"),z=document.getElementById("prevSummaryWrap");
var direct=window.VildaDataImportExport?.usesHomeVisitForm?.()===true;
var statusChoicePatientId=n&&n.patientId||window.sessionStorage.getItem("vildaCurrentPatientId"),
  statusChoiceAPI=window.VildaDataImportExport,
  statusChoiceSequence=statusChoiceAPI&&typeof statusChoiceAPI.getApplyLoadedDataSequence==="function"?statusChoiceAPI.getApplyLoadedDataSequence():null;
function statusChoiceCurrent(){try{return statusChoicePatientId===window.sessionStorage.getItem("vildaCurrentPatientId")&&
  Number.isSafeInteger(statusChoiceSequence)&&statusChoiceSequence===window.VildaDataImportExport.getApplyLoadedDataSequence()}catch{return false}}
function hideChoiceRestore(){if(c)c.style.display="none"}
function newVisit(){if(!statusChoiceCurrent()){if(!direct)p();finishLoadChoicePresentation(presentationTicket);return false}try{var U=window.VildaDataImportExport,Z=window.lastLoadedData,te=Z&&Z.user;if(U&&typeof U._ensureCurrentMeasurementInHistory=="function"&&te&&(typeof te.weight=="number"&&te.weight>0||typeof te.height=="number"&&te.height>0)&&(U._ensureCurrentMeasurementInHistory(Z),!window.VildaGrowthMode?.free()&&Z.advanced&&Z.advanced.data&&Array.isArray(Z.advanced.data.measurements)&&((!window.advancedGrowthData||typeof window.advancedGrowthData!="object")&&(window.advancedGrowthData={}),window.advancedGrowthData.measurements=Z.advanced.data.measurements.map(function(ne){return Object.assign({},ne)})),window.VildaGrowthMode?.free()&&Z.growthBasic&&Z.growthBasic.data&&Array.isArray(Z.growthBasic.data.measurements)&&((!window.basicGrowthData||typeof window.basicGrowthData!="object")&&(window.basicGrowthData={}),window.basicGrowthData.measurements=Z.growthBasic.data.measurements.map(function(ne){return Object.assign({},ne)}),
    // Recalculation reads the basic editor's rows. Publish this visit's archived
    // measurements there before any deferred change event recollects the form.
    window.vildaRehydrateBasicGrowthFromState?.({skipRecalc:true})),!window.VildaGrowthMode?.free()&&typeof window.vildaRehydrateAdvancedFromState=="function"))try{(window.vildaRebuildNewVisitGrowthHistory || window.vildaRehydrateAdvancedFromState)({advancedGrowthData:window.advancedGrowthData})}catch{}}catch{}try{var Ge=window.VildaDataImportExport;Ge&&typeof Ge._reimportGhTherapyPoints=="function"&&Ge._reimportGhTherapyPoints()}catch{}var visit=window.VildaVisitContext&&window.VildaVisitContext.beginNew({patientId:statusChoicePatientId});try{window.sessionStorage.setItem("vildaLoadChoiceV1","new")}catch{}L(),p();
// The classic adult load keeps height. A new consultation starts with all four
// measurements blank before any current fields are published to other panes.
if(direct&&visit&&statusChoiceCurrent()){
  // Clearing the previous measurements is not an edit by the clinician, so it
  // must not empty the intake history of the earlier visits. A row paired with
  // the growth table would also lose its copy, and such a visit cannot be saved.
  // Only the current intake row goes, because its measurements are gone.
  var intakeResetGuard=window.__vildaSuspendIntakeUserReset;
  window.__vildaSuspendIntakeUserReset=true;
  try{
    ["weight","height","waistCm","hipCm"].forEach(function(id){
      var field=document.getElementById(id);
      if(!field||field.value==="")return;
      field.value="";
      field.dispatchEvent(new Event("input",{bubbles:true}));
      field.dispatchEvent(new Event("change",{bubbles:true}));
      if(id==="weight"||id==="height")
        document.querySelector('#intakeMeasurements .measure-row-intake[data-locked="true"]')?.remove();
    });
  }finally{
    window.__vildaSuspendIntakeUserReset=intakeResetGuard;
  }
}
// P-WIEK-NOWY-POMIAR: pola nowej wizyty od razu w sesji wspólnej (opis przy publishNewVisitFields).
publishNewVisitFields();
// Older patient-card saves can contain growth measurements but no intake
// history. Pairing has already populated the intake rows. Capture those rows
// before marking the new encounter ready, just as the next calculation will.
if(direct&&visit&&statusChoiceCurrent()&&Z?.advanced?.data?.measurements?.length&&
   (!Object.hasOwn(Z,"intake")||Z.intake&&!Object.hasOwn(Z.intake,"history"))&&
   typeof window.calcEstimatedIntake==="function"){
  window.calcEstimatedIntake();
}
// A queued replay may have exposed Restore while the chooser was open.
// New owns its final button state after all synchronous age/history updates.
try{hideChoiceRestore()}catch{}
// P-CHIP-NAWIGACJA: nowa wizyta jest gotowa dopiero po archiwizacji
// poprzedniego pomiaru i aktualizacji wieku. To nadal część wczytania.
try{
  document.dispatchEvent(new CustomEvent("vilda:load-choice-applied",{detail:{choice:"new",
    patientId:statusChoicePatientId,applySequence:statusChoiceSequence}}));
}catch{}
finishLoadChoicePresentation(presentationTicket);
return !!(visit&&visit.patientId===statusChoicePatientId&&visit.origin==="explicit"&&statusChoiceCurrent());
}
function restoreVisit(){
  return restoreLoadChoicePresentation(presentationTicket,function(){
    if(!direct)try{window.sessionStorage.setItem("vildaLoadChoiceV1","restore")}catch{}
    p();
    var previousConfirm=window.confirm;
    try{
      if(typeof previousConfirm==="function")window.confirm=function(){return true};
      var button=document.getElementById("restoreStateBtn");
      if(button&&typeof button.click==="function"){
        if(!direct)button.style.display="inline-block";
        button.click();
      }else if(typeof window.restoreLoadedState==="function")window.restoreLoadedState();
    }catch(_){}finally{if(typeof previousConfirm==="function")window.confirm=previousConfirm}
  });
}
if(direct){
  var encounter=window.VildaHomeEncounter;
  function abandon(){finishLoadChoicePresentation(presentationTicket)}
  if(!presentationTicket||!encounter||typeof encounter.consumeChoice!=="function"){abandon();return}
  // The router waits for the DOB and native accepted-load work before dispatch.
  // Capture only the synchronous completion from this restore. A stale restore
  // button or a refused native operation cannot acknowledge the visit.
  function directCurrent(){
    return statusChoiceCurrent()&&statusChoiceAPI===window.VildaDataImportExport&&
      statusChoiceAPI.isPatientLoadChoicePresentationCurrent?.(presentationTicket)===true;
  }
  function directRestore(){
    if(!directCurrent()||Number(window.__vildaLoadInFlightUntil)>Date.now())return false;
    var restored=false;
    function completed(event){if(event.detail&&event.detail.source==="restoreLoadedState"&&statusChoiceCurrent())restored=true}
    document.addEventListener("vilda:state-restored",completed);
    try{restoreVisit();return restored&&statusChoiceCurrent()}
    finally{document.removeEventListener("vilda:state-restored",completed)}
  }
  function directNew(){
    if(!directCurrent()||!window.VildaVisitContext||typeof window.VildaVisitContext.beginNew!=="function")return false;
    return newVisit();
  }
  if(!encounter.consumeChoice(n,directNew,directRestore,directCurrent,abandon))abandon();
  return;
}
if(!c||!z||!c.style.display||c.style.display==="none"){finishLoadChoicePresentation(presentationTicket);return}
p(),hideChoiceRestore();var T=n&&n.name||window.lastLoadedData&&window.lastLoadedData.name||"",D=document.createElement("div");D.id="vildaLoadChoiceModal",D.setAttribute("role","dialog"),D.setAttribute("aria-modal","true"),D.setAttribute("aria-label","Co chcesz zrobi\u0107 z wczytanym pacjentem"),D.style.cssText="position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,0.45);display:flex;align-items:center;justify-content:center;padding:20px;",D.innerHTML='<div style="background:#fff;border-radius:16px;max-width:360px;width:100%;padding:22px 22px 18px;box-shadow:0 12px 40px rgba(0,60,80,0.25);"><h3 style="margin:0;font-size:18px;font-weight:600;color:#0f2b33;text-align:center;">Co chcesz zrobi\u0107?</h3>'+(T?'<p style="margin:6px 0 0;font-size:13px;color:#00838d;text-align:center;">'+E(T)+"</p>":"")+'<div style="display:flex;flex-direction:column;gap:10px;margin-top:18px;"><button type="button" id="vildaLcmNew" style="width:100%;background:#00838d !important;border:0 !important;color:#fff !important;border-radius:10px !important;padding:13px 16px;cursor:pointer;font-size:15px;font-weight:600;box-shadow:none !important;backdrop-filter:none !important;">Nowy pomiar</button><button type="button" id="vildaLcmRestore" style="width:100%;background:#fff !important;border:1px solid #00838d !important;color:#00838d !important;border-radius:10px !important;padding:13px 16px;cursor:pointer;font-size:15px;font-weight:600;box-shadow:none !important;backdrop-filter:none !important;">Odtw\xF3rz zapis</button></div></div>',document.body.appendChild(D);var $=D.querySelector("#vildaLcmNew"),oe=D.querySelector("#vildaLcmRestore");$&&$.addEventListener("click",newVisit),oe&&oe.addEventListener("click",restoreVisit),D.addEventListener("mousedown",function(U){if(U.target===D){p();finishLoadChoicePresentation(presentationTicket);try{c.style.display="inline-block"}catch{}}}),x=function(U){if(U.key==="Escape"||U.keyCode===27){p();finishLoadChoicePresentation(presentationTicket);try{c.style.display="inline-block"}catch{}}},document.addEventListener("keydown",x,!0);try{$&&typeof $.focus=="function"&&$.focus()}catch{}}catch{finishLoadChoicePresentation(presentationTicket)}}function j(){try{window.sessionStorage.setItem("vildaLoadChoiceV1","restore")}catch{}p();var n=null,c=!1;try{typeof window.confirm=="function"&&(n=window.confirm,window.confirm=function(){return!0},c=!0)}catch{}try{var z=document.getElementById("restoreStateBtn");z&&typeof z.click=="function"?(z.style.display="inline-block",z.click()):typeof window.restoreLoadedState=="function"&&window.restoreLoadedState()}catch{}finally{if(c)try{window.confirm=n}catch{}}try{var H=document.getElementById("restoreStateBtn");H&&(H.style.display="none")}catch{}}document.addEventListener("vilda:patient-loaded",function(n){/* P-ODTWORZ-NAWIGACJA: wlasny zapis odswieza baze pacjenta, zachowujac dokonany wybor wizyty. */if(n&&n.detail&&n.detail.source==="save")return;
var direct=window.VildaDataImportExport?.usesHomeVisitForm?.()===true;
function clearPriorChoice(){try{window.sessionStorage.removeItem("vildaLoadChoiceV1")}catch{}}
if(!direct||n&&n.detail&&(n.detail.source==="version-restore"||n.detail.skipLoadChoice===!0))clearPriorChoice();
if(n&&n.detail&&n.detail.source==="version-restore"){try{setTimeout(j,0)}catch{}return}/* P-NOTATKI-3 (G27b): skok do punktu GH rozglasza vilda:patient-loaded ze znacznikiem
   skipLoadChoice, bo lekarz wybral juz, co chce zrobic - kliknal konkretny punkt na siatce.
   Modal "Co chcesz zrobic?" (inset:0, z-index 99999) zaslonilby wiersz, ktory skok podswietla
   450 ms pozniej. Bramka jest waska z rozmyslem: wycisza tylko ten jeden nasluch i tylko dla
   zdarzenia, ktore SAMO o to prosi - zwykle wczytanie pacjenta z listy modal dostaje jak dotad. */if(n&&n.detail&&n.detail.skipLoadChoice===!0)return;
var presentationTicket=null;try{var presentationApi=window.VildaDataImportExport;if(presentationApi&&typeof presentationApi.capturePatientLoadChoicePresentation==="function")presentationTicket=presentationApi.capturePatientLoadChoicePresentation(n&&n.detail)}catch{}
// A native accepted load has already applied the payload and published its
// patient authority. Mount its choice before unrelated background tasks can
// starve a zero-delay timer; legacy events retain their deferred behavior.
if(direct&&!presentationTicket)return;
if(presentationTicket){if(direct)clearPriorChoice();M(n&&n.detail,presentationTicket)}
else try{setTimeout(function(){M(n&&n.detail,presentationTicket)},0)}catch{finishLoadChoicePresentation(presentationTicket)}}),document.addEventListener("vilda:user-state-cleared",function(){try{window.sessionStorage.removeItem("vildaLoadChoiceV1")}catch{}p()}),document.addEventListener("vilda:state-restored",p),window.__VILDA_HOME_GABINET_PREVIEW__===true&&["vilda:home-encounter-changed","vilda:home-screen-changed","vilda:form-action-overlay-changed","vilda:auth-hidden","vilda:auth-state-settled"].forEach(function(type){document.addEventListener(type,a)}),["input","change"].forEach(function(n){document.addEventListener(n,a,!0)});function F(){var n=window.VildaVault;return n?(typeof n.onUnlock=="function"&&n.onUnlock(a),typeof n.onLock=="function"&&n.onLock(function(){try{window._vildaCurrentPatientId=null}catch{}try{window.sessionStorage.removeItem("vildaCurrentPatientId")}catch{}a()}),/* P-NOTATKI-1 (G4, 2026-09-18): bramka „Dodaj notatke do wizyty" nie wiedziala o usunieciu (ani scaleniu) wczytanego pacjenta — przycisk zostawal aktywny, a notatka szla do nieistniejacego rekordu. */typeof n.onPatientDeleted=="function"&&n.onPatientDeleted(function(Qe){try{var Qp=Qe&&Qe.patientId;if(!Qp)return;var Qc=null;try{Qc=window._vildaCurrentPatientId||window.sessionStorage.getItem("vildaCurrentPatientId")}catch{Qc=window._vildaCurrentPatientId||null}Qc===Qp&&I()}catch{}}),a(),!0):!1}var I=function(){try{window._vildaCurrentPatientId=null}catch{}try{window.sessionStorage.removeItem("vildaCurrentPatientId")}catch{}try{a()}catch{}};if(document.addEventListener("vilda:user-state-cleared",I),window.addEventListener("vilda:user-state-cleared",I),!F())var o=0,b=setInterval(function(){(F()||++o>=100)&&clearInterval(b)},100);document.addEventListener("vilda:guest-mode-changed",a),document.addEventListener("vilda:intake-restore-readiness",a)}window.vildaOnReady("custom-fixes:sidebar-menu",S)})(),(function(){function s(a){if(!a)return"/";var S=a.indexOf("?");S!==-1&&(a=a.slice(0,S));var i=a.indexOf("#");return i!==-1&&(a=a.slice(0,i)),a==="/index.html"?"/":(a.length>1&&a.endsWith("/")&&(a=a.slice(0,-1)),a)}function A(){var a=document.querySelectorAll(".sidebar-nav a[href]");if(a.length){var S=s(window.location.pathname||"/");a.forEach(function(i){var h=i.getAttribute("href");if(h&&!(h.indexOf("http")===0||h.indexOf("mailto:")===0)){var u=s(h);u===S?(i.classList.add("is-active"),i.setAttribute("aria-current","page")):(i.classList.remove("is-active"),i.removeAttribute("aria-current"))}})}}window.vildaOnReady("custom-fixes:active-sidebar-link-basic",A)})(),(function(){"use strict";function s(a){if(!a)return"index";var S=a.indexOf("?");S!==-1&&(a=a.slice(0,S));var i=a.indexOf("#");i!==-1&&(a=a.slice(0,i)),a.length>1&&a.endsWith("/")&&(a=a.slice(0,-1));var h=a.lastIndexOf("/");return h!==-1&&(a=a.slice(h+1)),a===""||a.toLowerCase()==="index.html"?"index":(a.toLowerCase().endsWith(".html")&&(a=a.slice(0,-5)),a.toLowerCase())}function A(){var a=document.querySelectorAll(".sidebar-nav a[href]");if(a.length){var S=s(window.location.pathname||"/");a.forEach(function(i){var h=i.getAttribute("href");if(h&&i.getAttribute("role")!=="button"&&!(h==="#"||h.charAt(0)==="#")&&!(/^(https?:)?\/\//i.test(h)||h.indexOf("mailto:")===0)){var u=s(h);u===S?(i.classList.add("is-active"),i.setAttribute("aria-current","page")):(i.classList.remove("is-active"),i.removeAttribute("aria-current"))}})}}window.vildaOnReady("custom-fixes:active-sidebar-link-normalized",A)})(),(function(){"use strict";function s(e){return typeof window<"u"&&window.VildaHtml&&typeof window.VildaHtml.escapeHtml=="function"?window.VildaHtml.escapeHtml(arguments[0]):String(e).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#039;")}/* P-WIEK-POMIARU-2 (2026-10-13): `w` — jawny wiek pomiaru dla rdzenia ({wiekMies}). Undefined: pomiar z formularza Startu, jak dotad. */function A(e,t,r,f,y,w){try{var m=!1;typeof OLAF_DATA_MIN_AGE<"u"?m=y==="PALCZEWSKA"||y==="OLAF"&&r<OLAF_DATA_MIN_AGE:m=y==="PALCZEWSKA";var v;if(m&&f!=="HT"&&typeof calcPercentileStatsPal=="function"?v=calcPercentileStatsPal(e,t,r,f):typeof calcPercentileStats=="function"&&(v=calcPercentileStats(e,t,r,f,w)),v&&typeof v.percentile=="number")return v.percentile}catch(C){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("custom-fixes.js",C,{line:967})}return null}function a(e){if(e==null||isNaN(e))return"";if(typeof formatCentile=="function"&&typeof centylWord=="function"){var t=formatCentile(e),r=centylWord(t),f=t.replace(/&lt;/g,"<").replace(/&gt;/g,">");return f+" "+r}var y=Math.round(e);return y+" centyl"}function S(e,t){return e==null||isNaN(e)||t>=18?"":e<3||e>97?" status-alert":""}function i(e,t){return e==null||isNaN(e)||t>=18?"neutral":e<3||e>97?"alert":e<10||e>90?"borderline":"normal"}function h(){try{var e=window.location.pathname||"",t=e.substring(e.lastIndexOf("/")+1)||"";return t===""||t==="index.html"}catch{return!1}}function u(){try{return!document.documentElement.classList.contains("vilda-embedded")||window.parent===window||!h()?null:window.parent.document.getElementById("vildaShellDecor")}catch{return null}}function w(){var e=u();return e?window.parent.document:document}function d(){var e=u();return e||document.querySelector(".desktop-layout .decor-sidebar")}function l(){var e=u();try{return e?window.parent.innerWidth||0:window.innerWidth}catch{return window.innerWidth}}function E(){try{var e=window.VildaPersistence;if(e&&typeof e.readShared=="function")return e.readShared({ensurePersist:!1})||{}}catch{}return{}}function x(e){try{if(!u())return;window.parent.document.documentElement.classList.toggle("vilda-decor-has-content",!!e)}catch{}}function p(){var e=u(),t=w().getElementById("miniSummary");if(!t&&e){var r=window.parent.document;t=r.createElement("div"),t.id="miniSummary",t.className="mini-summary";var f=r.createElement("div");f.id="miniSummaryContent",t.appendChild(f),e.appendChild(t)}if(!t)return;var y=E();function m(Le){var Ue=parseFloat(Le);return isFinite(Ue)?Ue:0}/* P-POWLOKA-OBCY (2026-10-06): mini-podsumowanie powloki rysuje Start. Gdy Start jest nieaktualny (inna ramka wczytala innego pacjenta), jego formularz trzyma poprzedniego - wtedy wartosci ze stanu wspolnego karty. */var Gq5s=!1;try{var Gq5v=window.VildaPanelPacjent;Gq5s=!!(Gq5v&&typeof Gq5v.nieaktualny=="function"&&Gq5v.nieaktualny())}catch{}var Gq5d=Gq5s?{getElementById:function(){return null}}:document;var v=Gq5d.getElementById("name"),C=v?v.value.trim():String(y.name||y.fullName||"").trim(),B=Gq5d.getElementById("age"),q=Gq5d.getElementById("ageMonths"),V=Gq5d.getElementById("weight"),R=Gq5d.getElementById("height"),G=Gq5d.getElementById("sex"),W=G?G.value:y.sex===""&&window.__VILDA_HOME_GABINET_PREVIEW__===true?"":y.sex||"M",g=Math.floor(m(B?B.value:y.age)),_=Math.max(0,Math.min(11,m(q?q.value:y.ageMonths))),N=g+_/12,P=m(V?V.value:y.weight),K=m(R?R.value:y.height),X=document.querySelector('input[name="dataSource"]:checked'),se=X?X.value:typeof bmiSource<"u"?bmiSource:"OLAF",O=null,Y=null,J="",ce="",le=!Gq5s&&typeof window<"u"&&typeof window.vildaGetMainAnthroValidationSnapshot=="function"?window.vildaGetMainAnthroValidationSnapshot():null,Q=(W!==""||window.__VILDA_HOME_GABINET_PREVIEW__!==true)&&(le?le.complete:N>0&&P>0&&K>0);Q&&(O=A(P,W,N,"WT",se,Gq5s?{wiekMies:null}:void 0),Y=A(K,W,N,"HT",se,Gq5s?{wiekMies:null}:void 0),J=S(O,N),ce=S(Y,N));var ie="";if(g>0||_>0){var ae;g===1?ae="rok":g%10>=2&&g%10<=4&&(g%100<10||g%100>=20)?ae="lata":ae="lat";var de=Math.round(_),ue;de===1?ue="miesi\u0105c":de>=2&&de<=4?ue="miesi\u0105ce":ue="miesi\u0119cy",ie=g+" "+ae,de>0&&(ie+=" i "+de+" "+ue)}var me=null,ve=null,we="",Bk=null,Be;if(P>0&&K>0){if(me=P/Math.pow(K/100,2),Q&&N>0&&N<18)try{var Tb=typeof window<"u"&&window.VildaBmi;if(Tb&&typeof Tb.ocen=="function"){/* P-BMI-2: centyl i kolor plakietki BMI z silnika (niedowaga <5 c, alarm <3 c, olbrzymia SDS>=3 od 60 mies.). */var Bo=Tb.ocen({bmi:me,plec:W,wiekMies:N*12,zrodlo:se,dorosly:!1});typeof Bo.centyl=="number"&&isFinite(Bo.centyl)&&(ve=Bo.centyl),Bk=Bo.kategoria&&Bo.kategoria.kolor||null,Be=!0}}catch(Le){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("custom-fixes.js",Le,{line:1201})}we=ve!=null?a(ve):""}var Se=O!=null?a(O):"",Be=Y!=null?a(Y):"",ge="";ie&&(ge+='<div class="ms-patient-chip"><div class="ms-avatar-wiek">Wiek</div><span class="ms-patient-age">'+s(ie)+"</span></div>");var fe="";if(P>0){var De=i(O,N),Ve=Se?'<div class="ms-chip-badge">'+Se+"</div>":"";fe+='<div class="ms-chip ms-chip--'+De+'"><div class="ms-chip-icon">W</div><div class="ms-chip-main"><span class="ms-chip-label">Waga</span><span class="ms-chip-value">'+s(P.toFixed(1).replace(".",","))+"&thinsp;kg</span></div>"+Ve+"</div>"}if(K>0){var Me=i(Y,N),Ee=Be?'<div class="ms-chip-badge">'+Be+"</div>":"";fe+='<div class="ms-chip ms-chip--'+Me+'"><div class="ms-chip-icon">H</div><div class="ms-chip-main"><span class="ms-chip-label">Wzrost</span><span class="ms-chip-value">'+s(K.toFixed(1).replace(".",","))+"&thinsp;cm</span></div>"+Ee+"</div>"}if(me!=null){var Ce=Be===!0?Bk==="alert"?"alert":Bk==="improve"?"borderline":ve!=null?"normal":"neutral":i(ve,N),ke=we?'<div class="ms-chip-badge">'+we+"</div>":"";fe+='<div class="ms-chip ms-chip--'+Ce+'"><div class="ms-chip-icon">B</div><div class="ms-chip-main"><span class="ms-chip-label">BMI</span><span class="ms-chip-value">'+s(me.toFixed(1).replace(".",","))+"</span></div>"+ke+"</div>"}if(P>0&&K>0){var he=Math.sqrt(K*P/3600);if(!isNaN(he)){var je=he.toFixed(2).replace(".",",")+"\u2009m\xB2";fe+='<div class="ms-chip ms-chip--neutral"><div class="ms-chip-icon">S</div><div class="ms-chip-main"><span class="ms-chip-label">Pow. cia\u0142a</span><span class="ms-chip-value">'+s(je)+"</span></div></div>"}}fe&&(ge+='<div class="ms-chips">'+fe+"</div>");var Ne=w().getElementById("miniSummaryContent");Ne?vildaCustomSetTrustedHtml(Ne,ge,"custom-fixes:mini-summary-content"):vildaCustomSetTrustedHtml(t,ge,"custom-fixes:mini-summary");var ze=ge.length>0,re=d()||(typeof t.closest=="function"?t.closest(".decor-sidebar"):null);if(ze)t.style.display="block",re&&re.classList.add("decor-sidebar--has-content");else{var k=window.location.pathname||"",ee=k.substring(k.lastIndexOf("/")+1)||"";if(ee==="steroidy.html"){var pe=!1,Fe=document.getElementById("steroidSummary");Fe&&Fe.parentElement===t&&(pe=!0),pe?re&&re.classList.add("decor-sidebar--has-content"):(t.style.display="none",re&&re.classList.remove("decor-sidebar--has-content"))}else t.style.display="none",re&&re.classList.remove("decor-sidebar--has-content")}x(re&&re.classList.contains("decor-sidebar--has-content"));try{var Ye=t&&t.style?t.style.display:"";if(t&&Ye==="none"){var He=window.location.pathname||"",$e=He.substring(He.lastIndexOf("/")+1)||"";if($e==="steroidy.html"){var ye=document.getElementById("steroidSummary");if(ye&&ye.parentElement===t)if(typeof window.positionSteroidSummary=="function")window.positionSteroidSummary();else{var xe=document.querySelector(".desktop-layout .sidebar"),_e=document.querySelector(".desktop-layout .decor-sidebar"),qe=!1;if(_e){var We=window.getComputedStyle(_e);qe=We&&We.display!=="none"}if(qe&&_e)ye.parentElement!==_e&&_e.appendChild(ye);else if(xe){var Pe=document.getElementById("miniSummary");Pe&&Pe.parentElement===xe?(ye.parentElement!==xe||ye.nextSibling!==Pe)&&xe.insertBefore(ye,Pe):ye.parentElement!==xe&&xe.appendChild(ye)}}}}}catch(Le){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("custom-fixes.js",Le,{line:1192})}try{typeof Te=="function"&&Te()}catch(Le){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("custom-fixes.js",Le,{line:1204})}}function L(){try{var e=w().getElementById("miniSummary");if(!e)return;var t=d()||(typeof e.closest=="function"?e.closest(".decor-sidebar"):null);t&&t.classList.remove("decor-sidebar--has-content"),x(!1),e.parentElement&&e.parentElement.removeChild(e)}catch(r){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("custom-fixes.js",r,{fn:"teardownMiniSummary"})}}function M(){try{var e=typeof window<"u"?window.VildaProAccess:null,t=e&&typeof e.hasAccess=="function"&&e.hasAccess();t?F():L()}catch(r){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("custom-fixes.js",r,{fn:"handleProAccessChange"})}}function j(){try{L(),F();try{z(),T()}catch{}}catch(e){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("custom-fixes.js",e,{fn:"handleSessionChanged"})}}function F(){var e=typeof window<"u"?window.VildaProAccess:null;if(!e||typeof e.hasAccess!="function"||!e.hasAccess()){w().getElementById("miniSummary")&&L();return}try{var t=document.documentElement.classList.contains("vilda-embedded")&&window.parent!==window;if(t&&!h()){w().getElementById("miniSummary")&&L();return}}catch{}if(!(l()<1400)){if(u()){if(!window.__vildaMiniDelegBound){window.__vildaMiniDelegBound=!0;try{document.addEventListener("input",p,!0),document.addEventListener("change",p,!0)}catch{}/* P-POWLOKA-OBCY (2026-10-06): inna ramka powloki wczytuje innego pacjenta - podsumowanie przelicza sie od razu (ze stanu wspolnego karty, gdy Start jest nieaktualny), a nie dopiero przy nastepnym przelaczeniu panelu. */try{window.addEventListener("storage",function(Gq5e){try{Gq5e&&Gq5e.key==="vildaCurrentPatientId"&&p()}catch{}})}catch{}}try{window.__vildaShellSummaryRefresh=p}catch{}p();return}var r=document.querySelector(".desktop-layout .decor-sidebar");if(r&&!document.getElementById("miniSummary")){var f=document.createElement("div");f.id="miniSummary",f.className="mini-summary",r.appendChild(f);var y=document.createElement("div");y.id="miniSummaryContent",f.appendChild(y);var m=document.createElement("div");m.id="miniShortcutsContainer",m.className="mini-shortcuts",f.appendChild(m);var v=window.location.pathname||"",C=v.substring(v.lastIndexOf("/")+1)||"";if(C==="steroidy.html")m.style.display="none";else try{Xe()}catch(g){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("custom-fixes.js",g,{fn:"initShortcuts"})}p();var B=window.location.pathname||"",q=B.substring(B.lastIndexOf("/")+1)||"";if(q==="steroidy.html"){var V=document.getElementById("steroidSummary"),R=document.getElementById("miniSummary");V&&R&&V.parentElement!==R&&R.appendChild(V)}var G=["name","age","ageMonths","weight","height","sex"];G.forEach(function(g){var _=document.getElementById(g);_&&(_.addEventListener("input",p),_.addEventListener("change",p))});var W=document.querySelectorAll('input[name="dataSource"]');W.forEach(function(g){g.addEventListener("change",p)}),window.addEventListener("resize",function(){var g=document.getElementById("miniSummary");window.innerWidth<1400?g&&(g.style.display="none"):g?p():F()})}}}var I=3,o=[],b=3,n=[];function c(){var e=ne();return"vilda-shortcuts:"+(e||"")+":steroidy.html"}function z(){var e=c();n=[];try{var t=typeof window<"u"?window.VildaPersistence:null,r=t&&typeof t.readPreferenceJSON=="function"?t.readPreferenceJSON(e,[]):[];Array.isArray(r)&&(n=r)}catch{n=[]}}function H(){try{var e=c(),t=typeof window<"u"?window.VildaPersistence:null;t&&typeof t.writePreferenceJSON=="function"&&t.writePreferenceJSON(e,n||[],{force:!0})}catch(r){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("custom-fixes.js",r,{line:1437})}}function T(){var e=document.getElementById("steroidShortcutList"),t=document.getElementById("addSteroidShortcutBtn");if(!(!e||!t)){vildaCustomClearHtml(e),n.forEach(function(m){var v=m.src,C=m.tgt,B=typeof getDrug=="function"?getDrug(v):null,q=typeof getDrug=="function"?getDrug(C):null,V=B?B.label:v,R=q?q.label:C,G="z "+V+" na "+R,W=document.createElement("div");W.className="shortcut-row";var g=document.createElement("div");g.className="shortcut-link",g.textContent=G,g.addEventListener("click",function(N){$(m)});var _=document.createElement("button");_.type="button",_.className="shortcut-remove",_.textContent="\xD7",_.addEventListener("click",function(N){N.stopPropagation(),D(m.id)}),W.appendChild(g),W.appendChild(_),e.appendChild(W)});var r=e.children.length;r>=b?t.style.display="none":t.style.display="";try{var f=document.getElementById("steroidSummary");if(f){var y=f.querySelector(".shortcut-info");y&&(r>=b?y.style.display="none":y.style.display="")}}catch(m){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("custom-fixes.js",m,{line:1516})}}}function D(e){n=n.filter(function(t){return t.id!==e}),H(),T()}function $(e){if(e){var t=e.src,r=e.tgt,f=document.querySelectorAll(".dose-row");if(!f||f.length===0){var y=document.getElementById("addDoseBtn");y&&y.click(),f=document.querySelectorAll(".dose-row")}var m=document.querySelector("select.srcDrug");m&&(m.value=t,m.dispatchEvent(new Event("change",{bubbles:!0})));var v=document.getElementById("targetDrug");v&&setTimeout(function(){if(!m||!m.isConnected)return;v.value=r,v.dispatchEvent(new Event("change",{bubbles:!0}))},50);var C=document.getElementById("calcForm");C&&C.scrollIntoView({behavior:"smooth",block:"start"})}}function oe(){var e=document.getElementById("steroidSummary"),t=document.getElementById("addSteroidShortcutBtn");if(!e||!t||document.getElementById("steroidPairPanel"))return;var r=document.createElement("div");r.id="steroidPairPanel",r.className="steroid-dropdown";var f=document.createElement("div");f.className="pair-row";var y=document.createElement("label");y.textContent="Steryd \u017Ar\xF3d\u0142owy",y.setAttribute("for","selectSrcDrug");var m=document.createElement("select");m.id="selectSrcDrug",m.style.width="100%",f.appendChild(y),f.appendChild(m);var v=document.createElement("div");v.className="pair-row";var C=document.createElement("label");C.textContent="Steryd docelowy",C.setAttribute("for","selectTgtDrug");var B=document.createElement("select");B.id="selectTgtDrug",B.style.width="100%",v.appendChild(C),v.appendChild(B);function q(g,_){if(vildaCustomClearHtml(g),!(typeof DRUGS>"u")){var N={};DRUGS.forEach(function(P){if(!(_&&P.group!==_)){if(!N[P.group]){var K=document.createElement("optgroup");K.label=P.group,N[P.group]=K}var X=document.createElement("option");X.value=P.id,X.textContent=P.label,N[P.group].appendChild(X)}}),Object.values(N).forEach(function(P){g.appendChild(P)})}}q(m,null),m.addEventListener("change",function(){var g=m.value,_=typeof getDrug=="function"&&getDrug(g)?getDrug(g).group:null;q(B,_),B.options.length>0&&(B.selectedIndex=0)}),m.dispatchEvent(new Event("change"));var V=document.createElement("div");V.className="pair-actions";var R=document.createElement("button");R.type="button",R.className="add-row confirm-pair",R.textContent="Dodaj",R.addEventListener("click",function(){var g=m.value,_=B.value;if(!(!g||!_)){var N=g+"|"+_,P=n.some(function(X){return X.id===N});!P&&n.length<b&&(n.push({id:N,src:g,tgt:_}),H(),T()),r&&r.parentElement&&r.parentElement.removeChild(r);try{var K=n.length;K>=b?t.style.display="none":t.style.display=""}catch{t.style.display=n.length>=b?"none":""}document.removeEventListener("click",W,!0)}});var G=document.createElement("button");G.type="button",G.className="add-row cancel-pair",G.textContent="Anuluj",G.addEventListener("click",function(){r&&r.parentElement&&r.parentElement.removeChild(r);try{var g=n.length;g>=b?t.style.display="none":t.style.display=""}catch{t.style.display=n.length>=b?"none":""}document.removeEventListener("click",W,!0)}),V.appendChild(R),V.appendChild(G),r.appendChild(f),r.appendChild(v),r.appendChild(V),e.insertBefore(r,t.nextSibling),t.style.display="none";function W(g){if(!r||!r.parentElement){document.removeEventListener("click",W,!0);return}if(!r.contains(g.target)&&g.target!==t){r.parentElement&&r.parentElement.removeChild(r);try{var _=n.length;_>=b?t.style.display="none":t.style.display=""}catch{t.style.display=n.length>=b?"none":""}document.removeEventListener("click",W,!0)}}setTimeout(function(){document.addEventListener("click",W,!0)},0)}function U(){var e=window.location.pathname,t=e.substring(e.lastIndexOf("/")+1);if(t!=="steroidy.html"||window.innerWidth<992)return;var r=document.querySelector(".desktop-layout .sidebar");if(!r||document.getElementById("steroidSummary"))return;var f=document.createElement("div");f.id="steroidSummary",f.className="steroid-summary";var y=document.createElement("div");y.className="shortcut-info",y.textContent="Mo\u017Cna doda\u0107 maksymalnie 3 skr\xF3ty. Skr\xF3ty pozwalaj\u0105 szybko ustawi\u0107 przeliczenia steryd\xF3w (\u017Ar\xF3d\u0142owy \u2192 docelowy).",f.appendChild(y);var m=document.createElement("div");m.id="steroidShortcutList",m.className="steroid-shortcuts",f.appendChild(m);var v=document.createElement("button");v.type="button",v.id="addSteroidShortcutBtn",v.className="add-shortcut-btn",v.textContent="Dodaj skr\xF3t",v.addEventListener("click",oe),f.appendChild(v);var C=r.querySelector(".sidebar-nav");C&&C.parentElement===r?C.parentElement.appendChild(f):r.appendChild(f),z(),T();function B(){var q=document.getElementById("steroidSummary");if(q){var V=document.querySelector(".desktop-layout .decor-sidebar"),R=document.querySelector(".desktop-layout .sidebar"),G=!1;if(V){var W=window.getComputedStyle(V);G=W&&W.display!=="none"}if(G&&V)q.parentElement!==V&&V.appendChild(q);else if(R){var g=R.querySelector("[data-vilda-chrome-extras]")||R,_=document.getElementById("miniSummary");_&&_.parentElement===g?(q.parentElement!==g||q.nextSibling!==_)&&g.insertBefore(q,_):q.parentElement!==g&&g.appendChild(q)}}}B(),window.addEventListener("resize",B),window.positionSteroidSummary=B}function Z(){var e="steroidAutoToast",t=document.getElementById(e);t||(t=document.createElement("div"),t.id=e,t.className="auto-toast",t.style.position="fixed",t.style.top="1rem",t.style.left="50%",t.style.transform="translateX(-50%)",t.style.bottom="",t.style.right="",t.style.zIndex="9999",t.style.background="var(--card)",t.style.border="1px solid #d0dede",t.style.padding="0.5rem 1rem",t.style.borderRadius="var(--radius)",t.style.boxShadow="var(--shadow)",t.style.fontSize="0.9rem",t.style.color="#000",t.style.pointerEvents="none",document.body.appendChild(t)),t.textContent="Wynik zosta\u0142 zaktualizowany",t.style.opacity="1",t.style.transition="",setTimeout(function(){t&&(t.style.transition="opacity 0.5s",t.style.opacity="0")},2500)}function te(){var e=window.location.pathname,t=e.substring(e.lastIndexOf("/")+1);if(t!=="steroidy.html")return;var r=document.getElementById("calcForm");if(!r)return;var f=r.querySelector('button[type="submit"]');f&&(f.style.display="none");var y=null;r.addEventListener("reset",function(){clearTimeout(y)});function m(){y&&clearTimeout(y),y=setTimeout(function(){try{var v=new Event("submit",{bubbles:!0,cancelable:!0});r.dispatchEvent(v);var C=document.getElementById("results");C&&C.style.display!=="none"&&Z()}catch(B){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("custom-fixes.js",B,{line:1932})}},400)}r.addEventListener("input",m,!0),r.addEventListener("change",m,!0)}function ne(){try{var e=typeof window<"u"?window.VildaVault:null;if(e&&typeof e.getCurrentUser=="function"){var t=e.getCurrentUser();if(t&&t.userId)return String(t.userId)}}catch{}try{var r=typeof window<"u"&&window.sessionStorage?window.sessionStorage.getItem("vilda-vault-session-v2"):null;if(r){var f=JSON.parse(r);if(f&&f.userId)return String(f.userId)}}catch{}return null}function Ae(){var e=window.location.pathname,t=e.substring(e.lastIndexOf("/")+1)||"index.html",r=ne();return"vilda-shortcuts:"+(r||"")+":"+t}function Ie(){var e=Ae();try{var t=typeof window<"u"?window.VildaPersistence:null,r=t&&typeof t.readPreferenceJSON=="function"?t.readPreferenceJSON(e,[]):[];Array.isArray(r)&&(o=r)}catch(f){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("custom-fixes.js",f,{line:1961})}}function be(){var e=Ae();try{var t=typeof window<"u"?window.VildaPersistence:null;t&&typeof t.writePreferenceJSON=="function"&&t.writePreferenceJSON(e,o,{force:!0})}catch(r){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("custom-fixes.js",r,{line:1974})}}function Oe(){var e=[],t=window.location.pathname,r=t.substring(t.lastIndexOf("/")+1)||"index.html";function f(O){if(!O)return null;for(var Y={\u0105:"a",\u0107:"c",\u0119:"e",\u0142:"l",\u0144:"n",\u00F3:"o",\u015B:"s",\u017C:"z",\u017A:"z",\u0104:"a",\u0106:"c",\u0118:"e",\u0141:"l",\u0143:"n",\u00D3:"o",\u015A:"s",\u017B:"z",\u0179:"z"},J="",ce=0;ce<O.length;ce++){var le=O[ce];J+=Y[le]||le}return J=J.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,""),J||null}var y;if(r==="kalkulator-klirens.html")try{var m=[],v=null;if(Array.isArray(window.ALL_FORMS_SORTED)&&window.ALL_FORMS_SORTED.length?v=window.ALL_FORMS_SORTED:Array.isArray(window.FORMULAS)&&window.FORMULAS.length&&(v=window.FORMULAS),v){var C=v.slice().sort(function(O,Y){return(O.label||"").localeCompare(Y.label||"","pl",{sensitivity:"base"})});C.forEach(function(O){O&&O.id&&O.label&&m.push({id:O.id,title:O.label})})}else{var B=document.getElementById("formulaPicker");if(B&&B.options){for(var q=[],V=0;V<B.options.length;V++){var R=B.options[V],G=R.value,W=R.textContent||R.innerText;G&&!R.disabled&&W&&q.push({id:G,title:W.trim()})}q.sort(function(O,Y){return(O.title||"").localeCompare(Y.title||"","pl",{sensitivity:"base"})}),m=q}}return m}catch{return[]}if(r==="docpro.html"){y=Array.from(document.querySelectorAll(".gh-test-card"));var g=[],_=document.getElementById("bisphosCard");_&&g.push(_);var N=document.getElementById("obesityCard");N&&g.push(N);var P=document.getElementById("zscoreCard");P&&g.push(P);var K=document.getElementById("antibioticTherapyCard");if(!K){K=document.createElement("div"),K.id="antibioticTherapyCard";var X=document.createElement("strong");X.textContent="Antybiotykoterapia",K.appendChild(X)}g.push(K);var se=document.getElementById("toggleIgfTests");se&&g.push(se),y=y.concat(g)}else y=Array.from(document.querySelectorAll(".card, .plan-card, .result-card"));return y.forEach(function(O){if(!(O.closest&&O.closest(".sidebar"))&&!(r==="docpro.html"&&O.id&&/summarycard/i.test(O.id))){var Y=O.querySelector?O.querySelector("h1, h2, h3, h4, h5"):null;!Y&&r==="docpro.html"&&(Y=O.querySelector?O.querySelector("strong"):null);var J="";if(Y){var ce=Y.cloneNode(!0),le=ce.querySelectorAll("span.subhead");le.forEach(function(me){me.parentNode.removeChild(me)}),J=ce.textContent.trim()}else O.tagName&&O.tagName.toLowerCase()==="button"?J=O.textContent.trim():O.id==="antibioticTherapyCard"&&(J="Antybiotykoterapia");if(J){var Q=O.id;if(!Q){var ie=f(J);if(!ie)return;for(var ae=ie,de=1;document.getElementById(ae);)ae=ie+"-"+de,de++;O.id=ae,Q=ae}if(!(r==="docpro.html"&&Q==="professionalModule")){if(r==="index.html"){var ue=["Ostatni pomiar","Podsumowanie wynik\xF3w","Modu\u0142 profesjonalny","Wybrana dieta"];if(ue.indexOf(J)!==-1)return;if(Q==="circCard"){e.push({id:"toggleCircSection",title:J});return}if(Q==="wfhCard"){e.push({id:"toggleWfhSection",title:J});return}if(Q==="nutritionNormsCard"){e.push({id:"toggleNutritionNormsCard",title:J});return}if(Q==="nutritionMicrosCard"){e.push({id:"toggleNutritionMicrosCard",title:J});return}if(Q==="foodCard"){e.push({id:"toggleFoodCard",title:J});return}Q==="timesCard"?J="Spalanie kalorii":Q==="totalCard"&&(J="\u0141\u0105czna kaloryczno\u015B\u0107")}e.push({id:Q,title:J})}}}}),e}function Ge(e){if(e==="antibioticTherapyCard")return"toggleAbxTherapy";if(e==="zscoreCard")return"toggleZscore";if(e==="bisphosCard")return"toggleBisphos";if(e==="obesityCard")return"toggleObesityTherapy";if(e==="circCard"||e==="obwod-glowy-i-klatki-piersiowej")return"toggleCircSection";if(e==="wfhCard"||e==="proporcja-masy-do-wysokosci-ciala")return"toggleWfhSection";if(e==="nutritionNormsCard"||e==="normy-zywieniowe-bialko-tluszcz-weglowodany")return"toggleNutritionNormsCard";if(e==="nutritionMicrosCard"||e==="normy-zywieniowe-witaminy-i-skladniki-mineralne")return"toggleNutritionMicrosCard";if(e==="foodCard"||e==="kalorie-posilkow-i-czas-spalania")return"toggleFoodCard";if(/^toggle/.test(e))return null;var t=[],r=e.replace(/[-_](.)/g,function(C,B){return B.toUpperCase()}),f=r.charAt(0).toUpperCase()+r.slice(1);t.push("toggle"+f),["Card","Form","Section","Container","Box"].forEach(function(C){if(f.endsWith(C)){var B=f.slice(0,-C.length);B&&(t.push("toggle"+B),t.push("toggle"+B+"Card"))}}),t.push("toggle"+f+"Card");for(var y=0;y<t.length;y++){var m=t[y],v=document.getElementById(m);if(v&&v.tagName.toLowerCase()==="button")return m}return null}function Ke(e){var t=document.getElementById(e),r=window.location.pathname,f=r.substring(r.lastIndexOf("/")+1)||"index.html";if(!t&&f==="kalkulator-klirens.html")try{var y=null;if(Array.isArray(window.ALL_FORMS_SORTED)&&window.ALL_FORMS_SORTED.length?y=window.ALL_FORMS_SORTED:Array.isArray(window.FORMULAS)&&window.FORMULAS.length&&(y=window.FORMULAS),y){var m=y.find(function(k){return k&&k.id===e});if(m){if(typeof window.selectClcrFormula=="function")try{window.selectClcrFormula(m.id);return}catch(k){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("custom-fixes.js",k,{line:2342})}var v=m.version||"basic";m.id==="KTV"&&(v="pro");var C=!1;if(typeof window.applyVersion=="function")try{window.applyVersion(v),C=!0}catch{C=!1}if(!C)try{typeof window.setVersion=="function"&&(window.setVersion(v),C=!0)}catch{C=!1}if(!C){var B=document.querySelector('.version-option[data-version="'+v+'"]');if(B&&!B.classList.contains("selected"))try{B.click(),C=!0}catch(k){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("custom-fixes.js",k,{line:2374})}}if(m.id==="KTV"){var q=document.getElementById("ktvToggle");q&&!q.checked&&(q.checked=!0)}setTimeout(function(){try{typeof window.highlightFields=="function"&&window.highlightFields(m,!0)}catch(k){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("custom-fixes.js",k,{line:2390})}},100);return}}}catch(k){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("custom-fixes.js",k,{line:2395})}if(t){if(e==="downSyndromeCard"){var V=document.getElementById("downSyndromeSection");V&&V.style.display==="none"&&(V.style.display="block");var R=document.getElementById("downSyndromeCard"),G=document.getElementById("toggleDownSyndrome");if(R&&G){var W=window.getComputedStyle(R),g=W.display==="none"||R.offsetHeight===0;g&&G.click(),setTimeout(function(){try{R.scrollIntoView({behavior:"smooth",block:"start"})}catch{R.scrollIntoView(!0)}},150)}return}{var _=(e||"").toLowerCase(),N=!1;if((e==="circCard"||e==="obwod-glowy-i-klatki-piersiowej"||e==="toggleCircSection")&&(N=!0),!N&&(_.indexOf("circ")!==-1||_.indexOf("obwod")!==-1)&&(N=!0),N){var P=document.getElementById("toggleCircSection");if(P){try{P.scrollIntoView({behavior:"smooth",block:"start"})}catch{P.scrollIntoView(!0)}P.click()}setTimeout(function(){var k=document.getElementById("circCard");if(k)try{k.scrollIntoView({behavior:"smooth",block:"start"})}catch{k.scrollIntoView(!0)}else if(P)try{P.scrollIntoView({behavior:"smooth",block:"start"})}catch{P.scrollIntoView(!0)}},200);return}}{var K=(e||"").toLowerCase(),X=!1;if((e==="nutritionNormsCard"||e==="toggleNutritionNormsCard"||e==="normy-zywieniowe-bialko-tluszcz-weglowodany")&&(X=!0),!X&&K.indexOf("nutritionnorms")!==-1&&(X=!0),!X&&K.indexOf("normy-zywieniowe")!==-1&&(K.indexOf("bialko")!==-1||K.indexOf("tluszcz")!==-1||K.indexOf("weglowod")!==-1)&&(X=!0),X){var se=document.getElementById("toggleNutritionNormsCard"),O=document.getElementById("nutritionNormsCard"),Y=document.getElementById("nutritionNormsSection");if(Y&&(Y.style.display=""),se){try{se.scrollIntoView({behavior:"smooth",block:"start"})}catch{se.scrollIntoView(!0)}var J=!0;if(O)try{var ce=window.getComputedStyle(O);J=ce.display==="none"||O.offsetHeight===0}catch{J=!0}J&&se.click()}setTimeout(function(){var k=document.getElementById("nutritionNormsCard"),ee=document.getElementById("toggleNutritionNormsCard");if(k)try{k.scrollIntoView({behavior:"smooth",block:"start"})}catch{k.scrollIntoView(!0)}else if(ee)try{ee.scrollIntoView({behavior:"smooth",block:"start"})}catch{ee.scrollIntoView(!0)}},200);return}}{var le=(e||"").toLowerCase(),Q=!1;if((e==="nutritionMicrosCard"||e==="toggleNutritionMicrosCard"||e==="normy-zywieniowe-witaminy-i-skladniki-mineralne")&&(Q=!0),!Q&&(le.indexOf("nutritionmicros")!==-1||le.indexOf("witaminy")!==-1||le.indexOf("skladniki-mineralne")!==-1)&&(Q=!0),Q){var ie=document.getElementById("toggleNutritionMicrosCard"),ae=document.getElementById("nutritionMicrosCard"),de=document.getElementById("nutritionMicrosSection");if(de&&(de.style.display=""),ie){try{ie.scrollIntoView({behavior:"smooth",block:"start"})}catch{ie.scrollIntoView(!0)}var ue=!0;if(ae)try{var me=window.getComputedStyle(ae);ue=me.display==="none"||ae.offsetHeight===0}catch{ue=!0}ue&&ie.click()}setTimeout(function(){var k=document.getElementById("nutritionMicrosCard"),ee=document.getElementById("toggleNutritionMicrosCard");if(k)try{k.scrollIntoView({behavior:"smooth",block:"start"})}catch{k.scrollIntoView(!0)}else if(ee)try{ee.scrollIntoView({behavior:"smooth",block:"start"})}catch{ee.scrollIntoView(!0)}},200);return}}{var ve=(e||"").toLowerCase(),we=!1;if((e==="foodCard"||e==="toggleFoodCard"||e==="kalorie-posilkow-i-czas-spalania")&&(we=!0),!we&&(ve.indexOf("foodcard")!==-1||ve.indexOf("kalorie")!==-1&&(ve.indexOf("posilk")!==-1||ve.indexOf("spalania")!==-1))&&(we=!0),we){var Se=document.getElementById("toggleFoodCard"),Be=document.getElementById("foodCard"),ge=document.getElementById("foodSection");if(ge&&(ge.style.display=""),Se){try{Se.scrollIntoView({behavior:"smooth",block:"start"})}catch{Se.scrollIntoView(!0)}var fe=!0;if(Be)try{var De=window.getComputedStyle(Be);fe=De.display==="none"||Be.offsetHeight===0}catch{fe=!0}fe&&Se.click()}setTimeout(function(){var k=document.getElementById("foodCard"),ee=document.getElementById("toggleFoodCard");if(k)try{k.scrollIntoView({behavior:"smooth",block:"start"})}catch{k.scrollIntoView(!0)}else if(ee)try{ee.scrollIntoView({behavior:"smooth",block:"start"})}catch{ee.scrollIntoView(!0)}},200);return}}if(t.tagName&&t.tagName.toLowerCase()==="button"){try{t.scrollIntoView({behavior:"smooth",block:"start"})}catch{t.scrollIntoView(!0)}t.click(),e==="toggleCircSection"?setTimeout(function(){var k=document.getElementById("circCard");if(k)try{k.scrollIntoView({behavior:"smooth",block:"start"})}catch{k.scrollIntoView(!0)}else try{t.scrollIntoView({behavior:"smooth",block:"start"})}catch{t.scrollIntoView(!0)}},200):setTimeout(function(){try{t.scrollIntoView({behavior:"smooth",block:"start"})}catch{t.scrollIntoView(!0)}},100);return}var Ve=window.location.pathname,Me=Ve.substring(Ve.lastIndexOf("/")+1)||"index.html";if(Me==="docpro.html"&&t.classList.contains("gh-test-card")){var Ee=document.getElementById("toggleEndoTests");(Ee&&Ee.offsetParent===null||Ee)&&Ee.click();for(var Ce=null,ke=t.parentElement;ke;){var he=ke.id;if(he==="ghTestsLeft"||he==="ghTestsRight"){Ce=document.getElementById("toggleGhTests");break}if(he==="ogttTestsLeft"||he==="ogttTestsRight"){Ce=document.getElementById("toggleOgttTests");break}if(he==="acthTestsLeft"||he==="acthTestsRight"){Ce=document.getElementById("toggleActhTests");break}ke=ke.parentElement}Ce&&Ce.click()}var je=window.getComputedStyle(t),Ne=je.display==="none"||t.offsetHeight===0;if(Ne){var ze=Ge(e);if(ze){var re=document.getElementById(ze);re&&re.click()}}setTimeout(function(){try{t.scrollIntoView({behavior:"smooth",block:"start"})}catch{t.scrollIntoView(!0)}},150)}}function Te(){var e=document.getElementById("shortcutList");if(e){vildaCustomClearHtml(e);var t=Oe(),r={};t.forEach(function(V){r[V.id]=V});var f=0;try{var y=document.getElementById("age"),m=document.getElementById("ageMonths"),v=y&&parseFloat(y.value)||0,C=m&&parseFloat(m.value)||0;f=v+C/12}catch{f=0}o.forEach(function(V){V==="wflCard"&&(V="toggleWfhSection");var R=r[V]||{id:V,title:V==="toggleWfhSection"?"Proporcja masy do wysoko\u015Bci cia\u0142a":V},G=document.createElement("div");G.className="shortcut-row";var W=document.createElement("button");W.type="button",W.className="shortcut-link",W.textContent=R.title,G.appendChild(W);var N=document.createElement("button");N.type="button",N.className="shortcut-remove",N.setAttribute("aria-label","Usu\u0144 skr\xF3t"),N.textContent="\xD7",N.addEventListener("click",function(P){P.stopPropagation(),Je(V)}),G.appendChild(N),G.addEventListener("click",function(P){if(!(P.target&&P.target.classList.contains("shortcut-remove"))){var K=document.getElementById("miniShortcutsContainer");K&&K.classList.contains("is-editing")||g&&f>2||Ke(V)}}),e.appendChild(G)});var B=document.getElementById("miniShortcutsContainer");if(B&&B.classList.contains("is-editing")&&o.length>=I){var q=document.getElementById("shortcutDropdown");q&&q.parentElement.removeChild(q)}}}function Je(e){var t=o.indexOf(e);t>=0&&(o.splice(t,1),be(),Te())}function Ze(e){e&&(o.indexOf(e)>=0||o.length>=I||(o.push(e),be(),Te()))}function Re(){var e=document.getElementById("miniShortcutsContainer");if(e&&e.classList.contains("is-editing")&&!(o.length>=I)){var t=document.getElementById("shortcutDropdown");t&&t.parentElement.removeChild(t);var r=[];try{r=Oe()}catch{r=[]}var f=r.filter(function(v){return o.indexOf(v.id)===-1});if(f.length){var y=document.createElement("div");y.id="shortcutDropdown",y.className="shortcut-dropdown",y.style.background="#ffffff",y.style.backdropFilter="none",y.style.webkitBackdropFilter="none",f.forEach(function(v){var C=document.createElement("div");C.className="shortcut-option",C.textContent=v.title,C.dataset.id=v.id,C.style.whiteSpace="normal",C.style.wordBreak="break-word",C.addEventListener("click",function(){typeof m=="function"&&document.removeEventListener("click",m,!0);var B=document.getElementById("shortcutDropdown");B&&B.parentElement.removeChild(B),Ze(v.id),e.classList.contains("is-editing")&&o.length<I&&Re()}),y.appendChild(C)}),e.appendChild(y);var m;m=function(v){var C=document.getElementById("shortcutDropdown");if(!C){document.removeEventListener("click",m,!0);return}if(!C.contains(v.target)){var B=document.getElementById("editShortcutsBtn");B&&v.target===B||(C.parentElement.removeChild(C),document.removeEventListener("click",m,!0))}},setTimeout(function(){document.addEventListener("click",m,!0)},0)}}}function Xe(){var e=document.getElementById("miniShortcutsContainer");if(e){var t=document.createElement("div");t.className="shortcut-info",t.textContent="Skr\xF3ty",e.appendChild(t);var r=document.createElement("div");r.id="shortcutList",e.appendChild(r);var f=document.createElement("button");f.type="button",f.id="editShortcutsBtn",f.className="add-shortcut-btn shortcut-edit-btn",f.textContent="Edytuj",f.addEventListener("click",function(){var v=e.classList.toggle("is-editing");if(f.textContent=v?"Gotowe":"Edytuj",v)Re();else{var C=document.getElementById("shortcutDropdown");C&&C.parentElement.removeChild(C)}}),e.appendChild(f),Ie();try{var y=Oe(),m=y.map(function(v){return v.id});o=o.filter(function(v){return m.indexOf(v)!==-1}),be()}catch(v){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("custom-fixes.js",v,{line:3054})}try{Te()}catch(v){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("custom-fixes.js",v,{fn:"renderShortcuts-in-initShortcuts"})}}}window.vildaOnReady("custom-fixes:mini-summary",function(){function e(){F(),document.addEventListener("vildaProAccessChanged",M),document.addEventListener("vilda:session-changed",j)}if(window.__vildaAuthHidden){e();return}document.addEventListener("vilda:auth-hidden",function t(){document.removeEventListener("vilda:auth-hidden",t),e()})}),window.vildaOnReady("custom-fixes:steroid-shortcuts",U),window.vildaOnReady("custom-fixes:steroid-auto-calc",te)})(),(function(){if(typeof window>"u")return;var s=window.location.pathname||"";if(s.indexOf("kalkulator-klirens")===-1)return;var A="vildaClcrSessionV1",a=["fullName","age","ageMonths","weight","height","sex"];function S(d){if(!d)return 0;try{var l=Date.parse(d);return isNaN(l)?0:l}catch{return 0}}function i(d){try{var l=d&&d._vildaPersist;return l?S(l.updatedAtISO):0}catch{return 0}}function h(){try{var d=window.VildaPersistence;if(d&&typeof d.readClcrSession=="function"){var l=d.readClcrSession();if(l&&l.savedAtISO)return S(l.savedAtISO)}}catch{}try{var E=window.sessionStorage&&window.sessionStorage.getItem(A);if(E){var x=JSON.parse(E);if(x&&x.savedAtISO)return S(x.savedAtISO)}}catch{}return 0}function u(){try{var d=window.VildaPersistence;if(!d||typeof d.readShared!="function")return;var l=d.readShared({ensurePersist:!1});if(!l)return;var E=i(l),x=h();if(E<=x)return;var p={fullName:l.name,age:l.age!=null?String(l.age):"",ageMonths:l.ageMonths!=null?String(l.ageMonths):"",weight:l.weight!=null?String(l.weight):"",height:l.height!=null?String(l.height):"",sex:l.sex||""},L=!1;if(a.forEach(function(j){var F=p[j];if(!(F==null||F==="")){var I=document.getElementById(j);if(!(!I||I.value===F)){I.value=F,L=!0;try{I.dispatchEvent(new Event("input",{bubbles:!0}))}catch{}try{I.dispatchEvent(new Event("change",{bubbles:!0}))}catch{}}}}),L){if(typeof window.clcrUpdate=="function")try{window.clcrUpdate()}catch{}else if(typeof window.update=="function")try{window.update()}catch{}var M=window.VildaChrome;if(M&&typeof M.refreshPatientChip=="function")try{M.refreshPatientChip()}catch{}}}catch{}}function w(){setTimeout(u,50)}document.readyState==="loading"?document.addEventListener("DOMContentLoaded",w):w()})(),(function(){if(typeof window>"u")return;var s=window.location.pathname||"",A=/(^|\/)index\.html$/.test(s)||/\/vilda-calc\/?$/.test(s)||s.indexOf("docpro")!==-1||s.indexOf("kalkulator-klirens")!==-1;if(!A)return;var a={name:["name","fullName"],age:["age"],ageMonths:["ageMonths"],weight:["weight"],height:["height"],sex:["sex"]};function S(o){var b=a[o];if(!b)return null;for(var n=0;n<b.length;n++){var c=document.getElementById(b[n]);if(c)return c}return null}var i;try{i=new BroadcastChannel("vilda-form-mirror")}catch{i=null}var h="vilda-form-mirror-ping-v1",u=String(Date.now())+"-"+Math.random().toString(36).slice(2);function w(){try{var o=window.VildaPersistence;if(o&&typeof o.getTabId=="function")return o.getTabId()}catch{}try{return window.sessionStorage.getItem("vildaTabIdV1")||""}catch{return""}}var d=!1;/* P-POWLOKA-OBCY (2026-10-06): wiadomosc lustra niesie pacjenta karty z chwili wysylki (pacjent); odbiorca przyjmuje ja tylko, gdy biezacy pacjent karty jest ten sam i dokument nie jest nieaktualny (vilda_panel_pacjent.js: inna ramka wczytala innego pacjenta, a ten dokument trzyma poprzedniego). Nieaktualny dokument nie nadaje; pingi pojedynczych pol w trakcie wczytania (applyLoadedData) nie wychodza - paczka po vilda:patient-loaded niesie juz wlasciwego pacjenta. Wpis z lustra ustawia na czas zdarzen __vildaLustroWpis, wiec nie uruchamia autozapisu sesji i stanu wspolnego odbiorcy. Wiadomosc bez pola pacjent (stary format) - jak dotad. Rejestr: docs/clinical/ALGORITHMS.md, P-POWLOKA-OBCY. */function Gq5p(){try{return window.sessionStorage.getItem("vildaCurrentPatientId")||null}catch{return null}}function Gq5n(){try{var o=window.VildaPanelPacjent;return!!(o&&typeof o.nieaktualny=="function"&&o.nieaktualny())}catch{return!1}}function Gq5w(){try{return Number(window.__vildaLoadInFlightUntil||0)>Date.now()}catch{return!1}}// P-SESJA-AKTYWNY-PANEL: a matching patient ID does not authorize an old
// visit in a hidden pane. Keep a source/apply ticket across delayed sends and
// replay, and validate packets again after BroadcastChannel/storage delivery.
// Native Clear has its own shell broadcast; its obsolete mirror callbacks may
// expire with the cleared owner. Standalone and older shells retain the legacy
// mirror contract (including explicit blank-field messages).
function mirrorWriterShell(){
  try{var parent=window.parent,shell=parent&&parent!==window&&parent.VildaShell;
    return shell&&typeof shell.captureSessionWriterMessage==="function"&&typeof shell.isSessionWriterMessageCurrent==="function"?shell:null;
  }catch{return null}
}
function captureMirrorWriter(){
  if(Gq5n())return null;
  var shell=mirrorWriterShell();
  if(!shell)return {legacy:true};
  try{var panel=window.VildaPanelPacjent;
    if(!panel||typeof panel.captureWriteAuthority!=="function"||typeof panel.isWriteAuthorityCurrent!=="function")return null;
    var ticket=panel.captureWriteAuthority();
    if(!ticket)return null;
    var token=shell.captureSessionWriterMessage(window,ticket);
    return typeof token==="string"&&token?{panel:panel,ticket:ticket,shell:shell,token:token}:null;
  }catch{return null}
}
function mirrorWriterCurrent(owner){
  if(!owner||Gq5n())return false;
  if(owner.legacy)return !mirrorWriterShell();
  try{return window.VildaPanelPacjent===owner.panel&&mirrorWriterShell()===owner.shell
    &&owner.panel.isWriteAuthorityCurrent(owner.ticket)&&owner.shell.isSessionWriterMessageCurrent(owner.token);
  }catch{return false}
}
function mirrorMessageCurrent(message){
  var shell=mirrorWriterShell();
  if(!shell)return true;
  try{return typeof message.writerAuthority==="string"&&shell.isSessionWriterMessageCurrent(message.writerAuthority)}catch{return false}
}
function mirrorDeliveryCurrent(message){
  return !!message&&!Gq5n()&&mirrorMessageCurrent(message)
    &&!("pacjent"in message&&(message.pacjent||null)!==Gq5p());
}
// P-KARTY-PRZEKAZYWANIE: jedna wiadomość, jedna droga. Kanał BroadcastChannel dociera do ramek i kart tej samej
// strony; mają go wszystkie przeglądarki, w których działa kartoteka (Object.hasOwn, od Safari 15.4).
function l(b){try{i&&i.postMessage(b)}catch{}}function E(o,b,n,message){var c=S(o);if((!message||mirrorDeliveryCurrent(message))&&c&&c.value!==b&&!(o==="name"&&(b===""||b==null)&&c.value&&!n)){d=!0;var Gq5f=window.__vildaLustroWpis;window.__vildaLustroWpis=!0;try{c.value=b,c.dispatchEvent(new Event("input",{bubbles:!0})),(!message||mirrorDeliveryCurrent(message))&&c.dispatchEvent(new Event("change",{bubbles:!0}))}catch{}finally{window.__vildaLustroWpis=Gq5f}d=!1}}Object.keys(a).forEach(function(o){var b=S(o);if(b){var n=function(){/* P-ODTWORZ-ZYWO: panel odtwarzajacy wspolny stan (vildaPersistRestoreAll) nie odsyla echa — inne okna maja ten stan z tego samego zrodla */if(!d&&!window.__vildaPersistRestoring&&!Gq5n()&&!Gq5w()){var owner=captureMirrorWriter();if(!mirrorWriterCurrent(owner))return;var c={key:o,value:b.value,sender:u,tabId:w(),ts:Date.now(),pacjent:Gq5p()};if(owner.token)c.writerAuthority=owner.token;l(c)}};b.addEventListener("input",n),b.addEventListener("change",n)}});var x="vilda-form-bulk-ping-v1";function p(message){try{if(!mirrorDeliveryCurrent(message))return;var o=window.VildaPersistence;if(!o||typeof o.readShared!="function")return;var b=o.readShared({ensurePersist:!1})||{};Object.keys(a).forEach(function(n){if(!mirrorDeliveryCurrent(message))return;var c=b[n];E(n,c==null?"":String(c),false,message)})}catch{}}var L=[],M=0;function j(o,owner){if(!mirrorWriterCurrent(owner))return;var b={};Object.keys(a).forEach(function(c){var z=S(c);z&&(b[c]=z.value)});var n={type:"bulk",sender:u,tabId:w(),ts:Date.now(),fields:b,clear:!!o,pacjent:Gq5p()};if(owner.token)n.writerAuthority=owner.token;l(n)}function F(o){
  var b=!!o,owner=captureMirrorWriter();
  L.forEach(function(n){clearTimeout(n)});L=[];clearTimeout(M);M=0;
  if(!mirrorWriterCurrent(owner))return;
  L=[180,1e3,2600].map(function(n){return setTimeout(function(){j(b,owner)},n)});
  M=setTimeout(function(){
    if(!mirrorWriterCurrent(owner))return;
    d=!0;
    try{mirrorPresentOnce(function(){Object.keys(a).forEach(function(n){
      if(!mirrorWriterCurrent(owner))return;
      var c=S(n);c&&c.dispatchEvent(new Event("change",{bubbles:!0}));
    })})}catch{}finally{d=!1}
  },3200);
}
/* P-KARTA-LUSTRO-RAZ (2026-12-09): ponowienie „change” 3,2 s po wczytaniu to jedno synchroniczne
   przejście po sześciu polach pacjenta, każde z pełnym przeliczeniem. Każde z nich przerysowywało
   karty wyników i podsumowanie (z wymuszonym układem strony); na starszym urządzeniu to kilka sekund
   zamrożonej Karty pacjenta. Karty pokazujemy raz, po przejściu — jak przy wczytaniu wizyty
   (presentOnce, VildaHtml.withResultRefreshBatch). Obliczenia, zdarzenia, zapis sesji i ich kolejność
   bez zmian; nic nie przeżywa przejścia. Błąd rysowania karty po ukończonym przejściu dotyczy tylko jej. */
function mirrorPresentOnce(callback){
  var html=window.VildaHtml;
  if(!html||typeof html.withResultRefreshBatch!=="function")return callback();
  var completed=!1,value;
  try{return html.withResultRefreshBatch(function(){value=callback();completed=!0;return value})}
  catch(error){
    if(!completed)throw error;
    try{typeof window.vildaLogSwallowedCatch=="function"&&window.vildaLogSwallowedCatch("custom-fixes.js",error,{helper:"mirrorPresentOnce"})}catch{}
    return value;
  }
}document.addEventListener("vilda:patient-loaded",function(){F(!1)}),document.addEventListener("vilda:state-restored",function(){F(!1)}),document.addEventListener("click",function(o){var b=o.target,k=b&&b.closest&&b.closest("#clearAllDataBtn, #clearBtn");/* P-KLIRENS-WYCZYSC (2026-11-12): przycisk Klirensu bez znacznika clcrClearPatient czyści tylko dane Klirensu - pacjenta, sesję i tożsamość czyści wyłącznie pełne „Wyczyść” (menu boczne, echo powłoki). Rejestr: docs/ZRODLA_ARTEFAKTOW.md. */if(!k||k.id==="clearBtn"&&o.clcrClearPatient!==!0)return;F(!0)},!0);function I(o){if(o&&!(o.sender&&o.sender===u)&&!(!o.tabId||o.tabId!==w())&&mirrorDeliveryCurrent(o)){if(o.type==="bulk"){o.fields&&typeof o.fields=="object"?Object.keys(a).forEach(function(b){if(!mirrorDeliveryCurrent(o)||!(b in o.fields))return;var W=o.fields[b]==null?"":String(o.fields[b]);/* P-ODTWORZ-ZYWO (2026-09-16): paczka po wczytaniu/odtworzeniu (180/1000/2600 ms) to migawka pol NADAWCY, bywa sprzed jego odtworzenia — pusta wartosc nie kasuje wpisanej w tym oknie; jawne „Wyczysc" niesie clear i kasuje */if(W===""&&!o.clear)return;E(b,W,!!o.clear,o)}):p(o);return}typeof o.key!="string"||!a[o.key]||E(o.key,o.value==null?"":String(o.value),!1,o)}}i&&i.addEventListener("message",function(o){I(o&&o.data)}),window.addEventListener("storage",function(o){if(!(!o||o.key!==h&&o.key!==x||!o.newValue)){var b=null;try{b=JSON.parse(o.newValue)}catch{b=null}I(b)}});try{window.localStorage.removeItem(h)}catch{}try{window.localStorage.removeItem(x)}catch{}})(),
(function () {
  'use strict';
  if (typeof window === 'undefined') return;
  const path = window.location.pathname || '';
  const steroids = path.endsWith('/steroidy.html');
  if (!steroids && !path.endsWith('/homa-ir.html')) return;

  // Measurements have no identity of their own. Bind the whole calculator
  // to the selected account and visit, even for patients with identical names.
  // Never infer a named patient's data from the unowned shared form.
  function readContext() {
    try {
      const storage = window.sessionStorage;
      const pid = storage.getItem('vildaCurrentPatientId');
      const account = JSON.parse(storage.getItem('vilda-vault-session-v2'))?.userId || null;
      const userId = window.VildaSession?.getCurrentUser()?.userId || null;
      if (account !== userId || (pid && !userId) || (userId && !window.VildaSession.isLoggedIn())) return null;
      const adapter = window.VildaPersistence;
      const main = adapter.readMainSession({strict: true});
      // The adapter hides an account's draft while its plan is being confirmed.
      // The visit is still open: its identifiers name the owner now, and the
      // measurements follow with vilda:growth-mode-changed. A guest has no
      // plan to wait for.
      const plan = window.VildaGrowthMode;
      const waiting = userId && !main && !plan?.free() && !plan?.pro() && !adapter.isGrowthSessionBlocked?.()
        && adapter.readMainSessionVisit?.() || null;
      const visit = main?.visit || waiting;
      if ((visit?.patientId || main?.patientId || null) !== pid || (main?.patientId && main.patientId !== pid)) return null;
      const owner = JSON.stringify([userId, pid, visit?.visitId || null]);
      const token = window.parent.VildaShell?.getPatientContextToken?.();
      if (waiting) return { owner, token, user: null };
      const source = main?.user || (!pid && !userId && window.VildaPersistence.readShared({ensurePersist: false})) || {};
      const user = steroids
        ? { weight: String(source.weight ?? ''), height: String(source.height ?? '') }
        : homaSource(source);
      return { owner, token, user, restorable: !!visit?.visitId };
    } catch { return null; }
  }

  // P-POKWITANIE-KONSUMENCI: only a qualified G/Th observation determines
  // the stage. An existing typed assessment, even empty, takes precedence
  // over the legacy Tanner number. The clinical mapping is unchanged.
  const sexValues = { M: 'boy', F: 'girl' };
  const stages = { 1: 'pre', 2: 'pub', 3: 'pub', 4: 'pub', 5: 'full' };
  function Bhoma_etap(user) {
    try {
      const current = window.VildaPubertyAssessmentContext?.readActiveContext();
      const assessment = current?.assessmentContext;
      if (assessment && assessment.status !== 'absent') {
        const axis = current.growth;
        return axis?.usableForGrowth === true && (axis.kind === 'G' || axis.kind === 'Th') ? axis : null;
      }
    } catch { /* The assessment carrier can still be starting. */ }
    if (Object.hasOwn(user, 'pubertyAssessment')) return null;
    const stage = String(user.tannerStage ?? '').trim();
    return Object.hasOwn(stages, stage) ? { kind: 'Tanner', stage } : null;
  }
  function homaSource(user) {
    const age = parseInt(user.age, 10);
    const child = age >= 1 && age <= 18;
    // Keep the source stage too. G2 and G4 map to the same option, but
    // either may warrant checking an independent local selection.
    const assessment = child ? Bhoma_etap(user) : null;
    const stageCode = assessment ? (assessment.kind === 'Tanner' ? 'Tanner ' : assessment.kind) + assessment.stage : '';
    // Losing the age of a child must not switch the retained lab inputs to
    // adult interpretation. Without an age keep the existing group selection.
    const groupToggle = child ? true : age > 18 ? false : null;
    return { groupToggle, age: child ? String(age) : '', sex: child && sexValues[user.sex] || '',
      stage: stages[assessment?.stage] || '', stageCode };
  }

  const byId = id => document.getElementById(id);
  const fields = steroids ? ['weight', 'height'] : ['groupToggle', 'age', 'sex', 'stage'];
  const review = byId('calculationReview');
  function describe(values) {
    if (steroids) return [values.weight ? values.weight + ' kg' : 'brak masy',
      values.height ? values.height + ' cm' : 'brak wzrostu'].join(', ');
    if (values.groupToggle === null) return 'brak wieku z zakresu kalkulatora';
    if (!values.groupToggle) return 'tryb dla dorosłych';
    const option = id => Array.from(byId(id).options).find(o => o.value && o.value === values[id])?.textContent;
    const stage = option('stage');
    const years = values.age === '1' ? 'rok' : ['2', '3', '4'].includes(values.age) ? 'lata' : 'lat';
    return [option('sex') || 'Dziecko bez wybranej płci', values.age ? values.age + ' ' + years : 'brak wieku',
      stage ? stage.toLowerCase() + (values.stageCode ? ' (' + values.stageCode + ')' : '') : 'brak etapu dojrzewania'].join(', ');
  }

  // The owner token identifies a selection, not a particular set of inputs.
  // Keep the same object for delayed saves, replacing it only on owner change.
  function observe({reset, restore, compute, save}) {
    const form = document.querySelector(steroids ? '#calcForm' : '.homa-card');
    let current, vault, initialized = false, pendingReviewSave = false;

    function resetReview() {
      pendingReviewSave = false;
      if (current) {
        current.manual.clear();
        current.review = false;
      }
      hideReview();
    }
    function hideReview() {
      review.hidden = true;
      byId('calculationSource').textContent = '';
      byId('calculationLocal').textContent = '';
    }
    function localValue(id) { return id === 'groupToggle' ? byId(id).checked : byId(id).value; }
    function describeLocal() {
      const local = {};
      for (const id of fields) local[id] = localValue(id);
      byId('calculationLocal').textContent = 'W kalkulatorze — ' + describe(local) + '.';
    }
    function present() {
      for (const id of fields) {
        if (current.manual.has(id) || current.user[id] === null) continue;
        if (id === 'groupToggle') byId(id).checked = current.user[id];
        // Writing even an equal value would drop an unfinished "46." and move the caret.
        else if (byId(id).value !== current.user[id]) byId(id).value = current.user[id];
      }
      if (!steroids) byId('childFields').style.maxHeight = byId('groupToggle').checked ? '400px' : '0';
      if (current.review) {
        byId('calculationSource').textContent = 'Dane z wizyty — ' + describe(current.user) + '.';
        describeLocal();
        review.hidden = false;
      } else hideReview();
      compute();
    }
    function clear() {
      resetReview();
      const previous = current;
      current = null;
      reset(previous);
    }
    function refresh() {
      const next = readContext();
      if (current === undefined || current?.owner !== next?.owner || current?.token !== next?.token) {
        clear();
        if (next) current = {...next, user: null, manual: new Set(), touched: new Set(), review: false};
      }
      // Without confirmed measurements keep the fields and corrections of the same owner.
      if (next?.user && Object.keys(next.user).some(key => current.user?.[key] !== next.user[key])) {
        const early = current.user ? null : [...current.manual];
        current.user = next.user;
        current.restorable = next.restorable;
        if (early) {
          // The saved draft returns, except for what was typed before the
          // measurements arrived. An equal value needs no comparison.
          for (const id of early) if (localValue(id) === current.user[id]) current.manual.delete(id);
          if (!initialized) restore?.(current);
          if (early.some(id => current.manual.has(id))) current.review = true;
          pendingReviewSave = !!save && current.touched.size > 0;
        } else if (current.manual.size) {
          current.review = true;
          pendingReviewSave = !!save;
        }
        initialized = true;
        present();
      }
      // A second correction can restore the original measurements. Even
      // then a reload must not dismiss a review already shown to the user.
      // Never let a hidden pane write its draft.
      if (pendingReviewSave && !window.frameElement?.hidden) {
        pendingReviewSave = false;
        save(current);
      }
      const active = window.VildaVault;
      if (active && vault !== active && active.onLock) {
        vault = active;
        active.onLock(clear);
      }
      return current;
    }
    function confirm(useVisit) {
      // Do not confirm a correction that arrived after the comparison was shown.
      const shown = current?.user;
      if (!refresh()?.review || shown !== current.user || window.frameElement?.hidden) return;
      if (useVisit) current.manual.clear();
      current.review = false;
      present();
      save?.(current);
    }
    byId('useVisitData').addEventListener('click', () => confirm(true));
    byId('confirmLocalData').addEventListener('click', () => confirm(false));
    byId('resetBtn')?.addEventListener('click', resetReview);
    for (const type of ['vilda:patient-context-changed', 'vilda:auth-loaded', 'vilda:auth-boot-settled',
      'vilda:session-changed', 'vilda:patient-loaded', 'vilda:main-session-restored', 'vilda:growth-mode-changed']) document.addEventListener(type, refresh);
    window.addEventListener('vilda:user-state-cleared', clear);
    window.addEventListener('pageshow', refresh);
    window.addEventListener('focus', refresh);
    window.addEventListener('storage', event => {
      if (!event.key || ['vildaCurrentPatientId', 'vildaMainSessionV1', 'vilda-vault-session-v2'].includes(event.key)) refresh();
    });
    // The shell also reuses panes with an in-memory session (no storage event).
    const pane = window.frameElement;
    if (pane && window.MutationObserver) {
      const visibility = new window.MutationObserver(() => { if (!pane.hidden) refresh(); });
      visibility.observe(pane, {attributeFilter: ['hidden']});
      window.addEventListener('pagehide', event => { if (!event.persisted) visibility.disconnect(); });
    }
    for (const event of ['input', 'change']) {
      form.addEventListener(event, e => {
        const waiting = current && !current.user;
        // A mirrored measurement is not the clinician's correction.
        if (!waiting || window.__vildaLustroWpis !== true) {
          if (fields.includes(e.target.id)) current?.manual.add(e.target.id);
          if (waiting) current.touched.add(e.target.closest?.('.dose-row') ? 'sourceRows' : e.target.id);
        }
        if (refresh()?.review) describeLocal();
      }, true);
    }
    form.addEventListener('submit', refresh, true);
    refresh();
    return {refresh, resetReview};
  }

  if (steroids) {
    window.__vildaBindSteroidPatient = observe;
    return;
  }
  const homa = observe({reset: window.resetHoma, compute: () => window.computeHoma(true)});
  window.__vildaHomaRehydrate = homa.refresh;
})()
,(function(){"use strict";var s="vilda-online-sync-at-v1",A=6e4,a=2e3,S=null;function i(){try{return parseInt(window.localStorage.getItem(s)||"0",10)||0}catch{return 0}}function h(){try{window.localStorage.setItem(s,String(Date.now()))}catch{}}function u(){try{var d=window.VildaSyncIntegration,l=window.VildaVault;return!!(navigator.onLine&&d&&typeof d.pullNow=="function"&&(typeof d.isSyncEnabled!="function"||d.isSyncEnabled())&&l&&typeof l.isUnlocked=="function"&&l.isUnlocked())}catch{return!1}}function w(){if(u()){var d=Math.floor(Math.random()*500);setTimeout(function(){try{if(!u()||Date.now()-i()<A)return;h();var l=window.VildaSyncIntegration;Promise.resolve(l.pullNow()).then(function(){try{var E=window.VildaSync;if(E&&typeof E.syncPush=="function")return E.syncPush()}catch{}}).catch(function(){})}catch{}},d)}}try{window.addEventListener("online",function(){if(S)try{clearTimeout(S)}catch{}S=setTimeout(function(){S=null,w()},a)})}catch{}})();
