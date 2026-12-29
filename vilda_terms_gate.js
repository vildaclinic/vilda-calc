(function(o){"use strict";if(!o||!o.document)return;var i=o.document,s=1,p="vilda-terms-accepted-v1",T={narzedzie:"Waga i wzrost to narz\u0119dzie informacyjno-edukacyjne. Wyniki kalkulator\xF3w i analiz nie stanowi\u0105 oceny klinicznej, rozpoznania, zalecenia terapeutycznego ani planu leczenia i nie zast\u0119puj\u0105 konsultacji lekarskiej. W razie w\u0105tpliwo\u015Bci zdrowotnych skonsultuj si\u0119 z lekarzem.",docpro:"Kalkulatory dawek i obliczenia kliniczne maj\u0105 charakter pomocniczy; wymagaj\u0105 weryfikacji z Charakterystyk\u0105 Produktu Leczniczego (ChPL) i aktualn\u0105 literatur\u0105. Ostateczna decyzja terapeutyczna nale\u017Cy zawsze do lekarza prowadz\u0105cego."};function h(){try{var e=o.localStorage?o.localStorage.getItem(p):null;if(!e)return!1;var a=JSON.parse(e);return!!(a&&Number(a.version)===s)}catch{return!1}}function v(){try{o.localStorage&&o.localStorage.setItem(p,JSON.stringify({version:s,acceptedAtISO:new Date().toISOString()}))}catch{}}function b(){try{return i.documentElement.classList.contains("vilda-embedded")}catch{return!1}}function r(e,a,d){var n=i.createElement(e);return a&&Object.keys(a).forEach(function(t){t==="style"?n.style.cssText=a[t]:t==="text"?n.textContent=a[t]:t==="class"?n.className=a[t]:n.setAttribute(t,a[t])}),d&&(Array.isArray(d)?d:[d]).forEach(function(t){t!=null&&n.appendChild(typeof t=="string"?i.createTextNode(t):t)}),n}function u(e,a){return r("a",{href:a,target:"_blank",rel:"noopener noreferrer",style:"color:#00838d;font-weight:600;text-decoration:none;margin-right:16px;white-space:nowrap;",text:e})}function x(e,a,d){var n=e==="warn",t=n?"#FFF7ED":"#EEF6FF",f=n?"#F3D6A8":"#CBE2F7",y=n?"#92560b":"#1d5a93",c=r("div",{style:"font-weight:700;color:"+y+";margin-bottom:4px;font-size:0.9rem;",text:a}),l=r("div",{style:"background:"+t+";border:1px solid "+f+";border-radius:12px;padding:12px 14px;margin-bottom:10px;font-size:0.86rem;line-height:1.5;color:#2a3940;"},[c]);return(d||[]).forEach(function(m){l.appendChild(m)}),l}function w(){var e=r("div",{id:"vilda-terms-gate",role:"dialog","aria-modal":"true","aria-label":"Akceptacja regulaminu",style:"position:fixed;inset:0;z-index:2147483600;background:rgba(12,40,45,0.55);display:flex;align-items:center;justify-content:center;padding:18px;-webkit-backdrop-filter:blur(2px);backdrop-filter:blur(2px);font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Inter,Arial,sans-serif;"}),a=r("div",{style:"background:#fff;max-width:560px;width:100%;max-height:92vh;overflow:auto;border-radius:18px;box-shadow:0 24px 60px rgba(0,40,45,0.32);"}),d=r("div",{style:"padding:22px 26px 4px;"},[r("h2",{style:"font-size:1.18rem;margin:0 0 2px;color:#0c3a3e;",text:"Zanim zaczniesz"}),r("p",{style:"margin:0;font-size:0.86rem;color:#6b8385;",text:"Zapoznaj si\u0119 z charakterem narz\u0119dzia i zaakceptuj regulamin."})]);a.appendChild(d);var n=r("div",{style:"padding:14px 26px 4px;"});n.appendChild(x("warn","Przeznaczenie i zastrze\u017Cenia",[r("div",{text:T.narzedzie})])),n.appendChild(x("pro","Modu\u0142 Profesjonalny (DocPro) \u2014 wy\u0142\u0105cznie dla lekarzy",[r("div",{text:T.docpro})])),n.appendChild(r("div",{style:"font-size:0.83rem;margin:6px 0 12px;"},[u("Pe\u0142ny regulamin \u2192","regulamin.html"),u("Polityka prywatno\u015Bci \u2192","polityka-prywatnosci.html"),u("\u0179r\xF3d\u0142a i metodologia \u2192","o-aplikacji.html")]));var t=r("input",{type:"checkbox",id:"vtg-chk",style:"margin-top:2px;width:18px;height:18px;flex:0 0 auto;accent-color:#00838d;cursor:pointer;"}),f=r("label",{for:"vtg-chk",style:"font-size:0.88rem;font-weight:600;color:#28363a;cursor:pointer;line-height:1.45;"},["Przeczyta\u0142em(-am) i akceptuj\u0119 Regulamin wraz z zastrze\u017Ceniami medycznymi oraz Polityk\u0119 prywatno\u015Bci."]),y=r("div",{style:"display:flex;gap:10px;align-items:flex-start;background:#f6fafa;border:1px solid #d8e6e7;border-radius:11px;padding:12px 14px;"},[t,f]);n.appendChild(y),a.appendChild(n);var c=r("button",{type:"button",id:"vtg-go",disabled:"disabled",style:"font:inherit;font-weight:700;font-size:0.92rem;border:none;border-radius:11px;padding:11px 22px;cursor:pointer;background:#bcd3d4;color:#fff;"},["Akceptuj\u0119 i przechodz\u0119 dalej"]),l=r("span",{style:"font-size:0.74rem;color:#94a6a8;",text:"Akceptacja zapisywana z dat\u0105 i wersj\u0105 regulaminu."}),m=r("div",{style:"padding:8px 26px 22px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;"},[l,c]);a.appendChild(m),e.appendChild(a);function E(){c.disabled=!t.checked,c.style.background=t.checked?"#00838d":"#bcd3d4",c.style.cursor=t.checked?"pointer":"not-allowed"}return t.addEventListener("change",E),c.addEventListener("click",function(){if(!c.disabled){v(),tgMem=!0,k(e);try{o.dispatchEvent(new o.CustomEvent("vilda:terms-accepted"))}catch{}}}),e}var z="";function k(e){try{e.parentNode&&e.parentNode.removeChild(e)}catch{}try{i.body&&(i.body.style.overflow=z)}catch{}}function j(){if(!i.getElementById("vilda-terms-gate")){try{z=i.body?i.body.style.overflow:"",i.body&&(i.body.style.overflow="hidden")}catch{}(i.body||i.documentElement).appendChild(w())}}
// P-NOWE-WEJSCIE. Przy wlaczonym wylaczniku (html.vilda-nowe-wejscie, ustawia vilda_wejscie.js) okno czeka, dopoki
// widac ekran wejscia, bo nowa osoba akceptuje regulamin przy zakladaniu konta albo przed wejsciem bez konta.
// Kazda inna droga do aplikacji bez zapisanej akceptacji konczy sie tym oknem. Lista ekranow jest zamknieta:
// ekran spoza niej, brak modulu logowania albo start dluzszy niz 10 s otwieraja okno. Nie opieraj warunku na
// html.vilda-auth-locked: zalozenie konta zdejmuje te klase, gdy kroki 3 i 4 kreatora sa jeszcze na ekranie.
var tgMem=!1,tgLate=!1,tgRoot=null,tgInert=[],tgBody=null;
var tgEntry=".vilda-auth-startup,.vilda-auth-picker,.vilda-auth-setup,.vilda-auth-login,.vilda-auth-recovery,.vilda-auth-restore";
function tgOn(){try{return i.documentElement.classList.contains("vilda-nowe-wejscie")}catch{return!1}}
function tgAccepted(){return tgMem||h()}
function tgEntryVisible(){
  var t=i.getElementById("vilda-auth-ui-root");
  return!!t&&o.getComputedStyle(t).display!=="none"&&!!t.querySelector(tgEntry);
}
function tgWait(){
  var a=o.VildaAuthUI;
  if(!a||typeof a.isBootReady!="function")return!1;
  return tgEntryVisible()||!a.isBootReady()&&!tgLate;
}
function tgRelease(){tgBody&&(tgBody.disconnect(),tgBody=null);tgInert.forEach(function(t){t.inert=!1});tgInert=[]}
function tgClose(){var t=i.getElementById("vilda-terms-gate");t&&k(t);tgRelease()}
function tgCover(n,t){n!==t&&n.nodeType===1&&!n.inert&&(n.inert=!0,tgInert.push(n))}
function tgOpen(){
  j();
  var t=i.getElementById("vilda-terms-gate");
  if(!t||tgInert.length||tgBody)return;
  Array.prototype.forEach.call(i.body.children,function(n){tgCover(n,t)});
  // Okna dokladane do <body> pozniej (np. pytanie o biometrie po zalogowaniu) tez nie moga dzialac za bramka.
  if(typeof o.MutationObserver=="function"){
    tgBody=new o.MutationObserver(function(m){m.forEach(function(x){Array.prototype.forEach.call(x.addedNodes,function(n){tgCover(n,t)})})});
    tgBody.observe(i.body,{childList:!0});
  }
  try{i.getElementById("vtg-chk").focus()}catch{}
}
function tgSync(){
  try{
    var t=i.getElementById("vilda-auth-ui-root");
    if(t&&t!==tgRoot&&typeof o.MutationObserver=="function"){
      tgRoot=t;
      new o.MutationObserver(tgSync).observe(t,{attributes:!0,attributeFilter:["style"],childList:!0});
    }
    if(tgAccepted()){tgClose();return}
    if(tgWait())return;
  }catch{}
  tgOpen();
}
function tgStart(){
  // Regulamin i polityka prywatnosci musza dac sie przeczytac przed akceptacja.
  if(b()&&o.top!==o||/\/(regulamin|polityka-prywatnosci)(\.html)?$/.test(o.location.pathname))return;
  ["vilda:auth-boot-settled","vilda:auth-hidden","vilda:guest-mode-changed"].forEach(function(t){i.addEventListener(t,tgSync)});
  o.addEventListener("storage",function(t){(!t.key||t.key===p)&&tgSync()});
  o.addEventListener("vilda:terms-accepted",tgSync);
  o.addEventListener("pageshow",tgSync);
  o.setTimeout(function(){tgLate=!0;tgSync()},1e4);
  tgSync();
}
function tgAccept(){
  v();tgMem=!0;
  try{o.dispatchEvent(new o.CustomEvent("vilda:terms-accepted"))}catch{}
}
function g(){if(tgOn()){tgStart();return}b()||h()||j()}
i.readyState==="loading"?i.addEventListener("DOMContentLoaded",g,{once:!0}):g();try{o.VildaTermsGate={VERSION:s,TRESC:T,isAccepted:tgAccepted,accept:tgAccept,reset:function(){tgMem=!1;try{o.localStorage.removeItem(p)}catch{}}}}catch{}})(typeof window<"u"?window:null);
