(function(e){"use strict";if(!e||e.VildaProUi&&e.VildaProUi.__vildaProUi)return;
// Stan bramki PRO na <html>: "pro" -> vilda-pro-active (treść), "free" -> vilda-pro-inactive
// (baner), "unknown" -> vilda-pro-pending (ekran ładowania): plan zapamiętany na urządzeniu,
// ale podpis jeszcze niezweryfikowany. Ekran ładowania tylko na stronach, które go mają
// (#proGateLoading, DocPro); inne strony traktują "unknown" jak dawniej, czyli jak "free".
// Po LIMIT ms bez rozstrzygnięcia strona pokazuje baner i nie wraca już do ładowania,
// dopóki plan nie zostanie potwierdzony (P-DOCPRO-PRO-LADOWANIE).
var LIMIT=8000,timer=0,poddano=!1;
function klasy(){var t=e.document&&e.document.documentElement;return t&&t.classList}
function stan(){var t=e.VildaProAccess;if(!t)return"free";if(typeof t.hasAccess=="function"&&t.hasAccess())return"pro";
try{if(typeof t.getDisplayState=="function"&&t.getDisplayState()==="unknown")return"unknown"}catch{}return"free"}
function maLadowanie(){return!!(e.document&&e.document.getElementById("proGateLoading"))}
function c(t){try{var i=klasy();if(!i)return;
if(t==="unknown"&&!poddano&&maLadowanie()){i.add("vilda-pro-pending"),i.remove("vilda-pro-active","vilda-pro-inactive");
timer||(timer=setTimeout(function(){
  timer=0;
  // Limit pierwszego wejścia nie może w trakcie odnowienia wyłączyć
  // trybu profesjonalnego. Zawartość pozostaje zasłonięta do weryfikacji.
  if(stan()==="unknown"&&!e.VildaProAccess?.isRenewing?.())poddano=!0;
  n();
},LIMIT));return}
timer&&(clearTimeout(timer),timer=0);i.remove("vilda-pro-pending");
if(t==="pro")poddano=!1,i.add("vilda-pro-active"),i.remove("vilda-pro-inactive");else{i.add("vilda-pro-inactive"),i.remove("vilda-pro-active");try{e.document&&e.document.dispatchEvent(new CustomEvent("vilda:pro-gate-active",{bubbles:!1}))}catch{}}}catch{}}
function n(){var t;try{t=stan()}catch{t="free"}c(t)}
// A session notification can paint the loading state during renewal.
// A confirmed PRO-to-PRO replacement emits no plan-change notification.
function d(){
  n();
  e.document.addEventListener("vildaProAccessChanged",n);
  e.document.addEventListener("vilda:session-changed",n);
  if(maLadowanie())e.document.addEventListener("vildaProRenewalChanged",function(){
    if(!e.VildaProAccess?.isRenewing?.())n();
  });
}
try{e.document&&(e.document.readyState==="loading"?e.document.addEventListener("DOMContentLoaded",d,{once:!0}):d())}catch{}
e.VildaProUi={__vildaProUi:!0,refresh:n}})(typeof window<"u"?window:this);
