(function(a){"use strict";var o=a.document,d={terminarz:{src:"terminarz.html?embedded=1",dockPath:"terminarz.html",title:"Terminarz",noScrollTopBtn:!0},lab:{src:"przelicznik-jednostek.html?embedded=1",dockPath:"przelicznik-jednostek.html",title:"Jednostki laboratoryjne"},klirens:{src:"kalkulator-klirens.html?embedded=1",dockPath:"kalkulator-klirens.html",title:"Kalkulator klirensu"},docpro:{src:"docpro.html?embedded=1",dockPath:"docpro.html",title:"DocPro"},start:{src:"index.html?embedded=1",dockPath:"index.html",title:"Start"},gh:{src:"kalkulator-gh.html?embedded=1",dockPath:"kalkulator-gh.html",title:"Dawka GH / IGF-1"},homa:{src:"homa-ir.html?embedded=1",dockPath:"homa-ir.html",title:"HOMA-IR"},steroidy:{src:"steroidy.html?embedded=1",dockPath:"steroidy.html",title:"Steroidy"},notatki:{src:"notatki.html?embedded=1",dockPath:"notatki.html",title:"Notatnik"},ustawienia:{src:"ustawienia.html?embedded=1",dockPath:"ustawienia.html",title:"Ustawienia"},edu:{src:"materialy-edukacyjne.html?embedded=1",dockPath:"materialy-edukacyjne.html",title:"Materia\u0142y edukacyjne"},cukrzyca:{src:"cukrzyca.html?embedded=1",dockPath:"cukrzyca.html",title:"Cukrzyca"}},Et=8e3,l=Object.create(null),c=null,b=null;function y(t){
  // Publiczna nazwa trasy zawsze staje sie jednym ze stalych kluczy ramki.
  // Nie przepuszczamy obiektu z wlasna konwersja klucza do dalszych operacji.
  switch(t){
    case "terminarz":return "terminarz";
    case "lab":return "lab";
    case "klirens":return "klirens";
    case "docpro":return "docpro";
    case "start":return "start";
    case "homa":return "homa";
    case "gh":return "gh";
    case "steroidy":return "steroidy";
    case "notatki":return "notatki";
    case "ustawienia":return "ustawienia";
    case "edu":return "edu";
    case "cukrzyca":return "cukrzyca";
    default:return "terminarz";
  }
}
/* P-PWA-PATIENT-SESSION: only the active document owns the final pre-reload
   flush. Quarantine all old frames afterwards so their unload handlers cannot
   replace it with an older same-patient form. The flag belongs to this host. */
var Su_updateReloadPending=false,Su_updateReloadPreparing=false;
function Su_canFlushForAppUpdate(){
  var entry=c&&l[c],frame=entry&&entry.frame;
  if(!entry||!entry.loaded||entry.stale||!frame||frame.hidden||frame.isConnected===false)return false;
  try{
    var win=frame.contentWindow,doc=frame.contentDocument;
    if(!win||!doc||win.document!==doc||win.__vildaPersistRestoring||Gp5_obcy(win))return false;
    if(win.VildaDobAge&&typeof win.VildaDobAge.restorePending==="function"&&win.VildaDobAge.restorePending())return false;
    if(win.VildaDataImportExport&&typeof win.VildaDataImportExport.isMainSessionRestorePending==="function"&&win.VildaDataImportExport.isMainSessionRestorePending())return false;
    var vault=win.VildaVault;
    return !(vault&&typeof vault.isUnlocked==="function"&&vault.isUnlocked()===false);
  }catch{return false}
}
// P-WYLOGUJ-PYTANIE: the last entry may still wait for its comparison with the saved visit.
function Su_finishPendingEdit(route){try{Gp_w(route).VildaSaveStatusIndicator?.finishPendingEdit?.()}catch{}}
function Su_prepareForAppReload(pagehide){
  if(Su_updateReloadPending||Su_updateReloadPreparing)return true;
  Su_updateReloadPreparing=true;
  try{
    // pagehide cannot be cancelled. A requested app update still can be.
    if(Su_canFlushForAppUpdate()){
      if(Gp_f(c)===false&&!pagehide)return false;
      Su_finishPendingEdit(c);
    }
    Sw_storeDraftProof();
    Su_updateReloadPending=true;
    return true;
  }finally{Su_updateReloadPreparing=false}
}
function Su_reloadForAppUpdate(){
  if(Su_updateReloadPending||Su_updateReloadPreparing)return true;
  try{
    if(a.VildaServiceWorkerClientLifecycle?.canReloadForUpdate?.()!==true)return false;
    // P-WYSLANIE-POTWIERDZONE: a reload keeps one copy of the account; first let the panels send theirs.
    if(a.VildaSession?.getUnsentWindows?.().length>1)return false;
    if(!Su_prepareForAppReload())return false;
    a.location.reload();
    return true;
  }catch{
    Su_updateReloadPending=false;
    return false;
  }
}
function Su_isAppUpdateReloadPending(){return Su_updateReloadPending}
// P-USUN-KONTO-KARTY (E2-PR3a1c): pasek #appShellRemoveWait (app.html) z tekstem czekania na usuniecie konta
// z ramki Ustawien; pusty tekst czysci pasek. Zmienia tylko tekst (wyglad: style.css).
function Bkr_czekanieUsuwania(t){
  try{
    var e=o.getElementById("appShellRemoveWait");
    if(e)e.textContent=typeof t==="string"&&t?t:"";
  }catch{}
}
// pagehide cannot be cancelled and runs before iframe pagehide handlers.
// beforeunload remains unblocked so cancelling navigation keeps the form live.
a.addEventListener("pagehide",Su_prepareForAppReload,true);
a.addEventListener("pageshow",function(event){
  if(event&&event.persisted){Su_updateReloadPending=false;Su_updateReloadPreparing=false}
},true);
function W(){var t=String(a.location.hash||"").match(/^#\/([a-z]+)/);return y(t&&t[1])}function O(t){return t=String(t||""),/#\/terminarz/.test(t)||/(^|\/)terminarz\.html(\?|#|$)/.test(t)?"terminarz":/#\/lab/.test(t)||/przelicznik-jednostek\.html(\?|#|$)/.test(t)?"lab":/#\/klirens/.test(t)||/kalkulator-klirens\.html(\?|#|$)/.test(t)?"klirens":/#\/docpro/.test(t)||/(^|\/)docpro\.html(\?|#|$)/.test(t)?"docpro":/#\/start/.test(t)||/(^|\/)index\.html(\?|#|$)/.test(t)?"start":/#\/gh/.test(t)||/(^|\/)kalkulator-gh\.html(\?|#|$)/.test(t)?"gh":/#\/homa/.test(t)||/(^|\/)homa-ir\.html(\?|#|$)/.test(t)?"homa":/#\/steroidy/.test(t)||/(^|\/)steroidy\.html(\?|#|$)/.test(t)?"steroidy":/#\/notatki/.test(t)||/(^|\/)notatki\.html(\?|#|$)/.test(t)?"notatki":/#\/ustawienia/.test(t)||/(^|\/)ustawienia\.html(\?|#|$)/.test(t)?"ustawienia":/#\/edu/.test(t)||/(^|\/)materialy-edukacyjne\.html(\?|#|$)/.test(t)?"edu":/#\/cukrzyca/.test(t)||/(^|\/)cukrzyca\.html(\?|#|$)/.test(t)?"cukrzyca":null}function F(viewHeight){try{var t=o.getElementById("mobileBottomDock");if(!t)return 0;var e=t.getBoundingClientRect();if(!e||!e.height)return 0;var r=viewHeight>0?viewHeight:a.visualViewport&&a.visualViewport.height||a.innerHeight||0;if(!r)return 0;var n=Math.round(r-e.top);return n>0&&n<r?n:0}catch{return 0}}
function U(){
  try{
    var pane=l[c],doc=pane&&pane.frame&&pane.frame.contentDocument;
    var field=doc&&doc.activeElement;
    // A document reports the shadow host while an input in its dialog has focus.
    while(field&&field.shadowRoot&&field.shadowRoot.activeElement)field=field.shadowRoot.activeElement;
    if(!field)return false;
    if(field.tagName==="TEXTAREA"||field.tagName==="SELECT"||field.isContentEditable)return true;
    if(field.tagName!=="INPUT")return false;
    var type=(field.getAttribute("type")||"text").toLowerCase();
    return !/^(checkbox|radio|button|submit|reset|image|range|color|file|hidden)$/.test(type);
  }catch{return false}
}
function q(t){var e=(t>0?t:0)+"px";/* P-DYMKI: dol zajety w powloce = dock + wiekszy z jej przyciskow (#appShellTermFab 54px, #appShellScrollTop 44px; oba stoja na dock+14px) + 4px luzu. Rezerwujemy zawsze, gdy dock ma wysokosc — z tego samego powodu, co w ios26-ui.js: stabilna pozycja zamiast skakania. */var Dw=t>0?Math.round(t)+14+54+4:0;Object.keys(l).forEach(function(r){try{var n=l[r],i=n.frame.contentDocument;if(!i||!i.body)return;var u=i.getElementById("vilda-shell-dock-spacer");u||(u=i.createElement("div"),u.id="vilda-shell-dock-spacer",u.setAttribute("aria-hidden","true"),u.style.cssText="width:100%;flex:0 0 auto;pointer-events:none;background:transparent;",i.body.appendChild(u),n._dockSpacerH=null),n._dockSpacerH!==e&&(u.style.height=e,i.documentElement&&(i.documentElement.style.setProperty("--vilda-shell-dock-h",e),Dw>0?i.documentElement.style.setProperty("--vilda-dol-wolny",Dw+"px"):i.documentElement.style.removeProperty("--vilda-dol-wolny")),n._dockSpacerH=e)}catch{}});/* P-DYMKI: ta sama zmienna na korzeniu powloki — baner synchronizacji (vilda_chrome.js) zyje w dokumencie nadrzednym, nie w ramce. */try{Dw>0?o.documentElement.style.setProperty("--vilda-dol-wolny",Dw+"px"):o.documentElement.style.removeProperty("--vilda-dol-wolny")}catch{}}var $=-1,V=-1,K=-1;
/* P-OBROT-TELEFONU: viewport, tryb telefonu i geometria chrome zmieniają się
   w niezależnych zdarzeniach. Czytamy ich bieżący stan raz przed malowaniem,
   zamiast dodawać ponowny pomiar 200 ms po obrocie. ResizeObserver dotyczy
   nagłówka, Docka i content-box body, nigdy wysokości panelu, którą zapisujemy. */
var Sl_frame=0,Sl_recover=false,Sl_allowFocusedResize=false,Sl_lastLandscape=null;
var Sl_observer=null,Sl_header=null,Sl_dock=null,Sl_body=null,Sl_focusedViewport=0,Sl_rotationViewport=null,Sl_lastViewport=null;
function Sl_isPhone(){
  return !!(o.documentElement&&o.documentElement.classList.contains("vilda-phone"));
}
function Sl_noteMode(){
  var landscape=!!(o.documentElement&&o.documentElement.classList.contains("vilda-phone-landscape"));
  if(Sl_isPhone()&&Sl_lastLandscape!==null&&landscape!==Sl_lastLandscape){
    Sl_allowFocusedResize=true;
    var viewport=a.visualViewport;
    // Chronimy tylko pomiar, który nadal jest taki sam jak odczytany
    // przed zmianą trybu. Już świeży VV (paski Safari / zoom) ma pierwszeństwo.
    Sl_rotationViewport=viewport&&Sl_lastViewport&&viewport.height===Sl_lastViewport.height&&(viewport.scale||1)===Sl_lastViewport.scale?{height:viewport.height,scale:viewport.scale||1}:null;
  }
  if(!Sl_isPhone())Sl_rotationViewport=null;
  Sl_lastLandscape=landscape;
}
var Sl_headerHeight=0;
function Sl_watchGeometry(){
  if(typeof a.ResizeObserver!=="function")return;
  if(!Sl_observer)Sl_observer=new a.ResizeObserver(function(){
    if(Sl_isPhone()){Sl_syncGeometry(false);return}
    // Pasek o odmowie chmury zmienia wysokość nagłówka także na komputerze, również podczas pisania w polu.
    var height=Sl_header?Sl_header.offsetHeight:0;
    if(height===Sl_headerHeight)return;
    Sl_headerHeight=height;Sl_allowFocusedResize=true;Sl_schedule();
  });
  var header=o.querySelector("header"),dock=o.getElementById("mobileBottomDock");
  // Body ma stałą wysokość i border-box. Jego content-box reaguje także na
  // późny safe-area padding, który przesuwa header bez zmiany jego rozmiaru.
  if(o.body!==Sl_body){
    if(Sl_body)Sl_observer.unobserve(Sl_body);
    Sl_body=o.body;if(Sl_body)Sl_observer.observe(Sl_body);
  }
  if(header!==Sl_header){
    if(Sl_header)Sl_observer.unobserve(Sl_header);
    Sl_header=header;if(header)Sl_observer.observe(header);
  }
  if(dock!==Sl_dock){
    if(Sl_dock)Sl_observer.unobserve(Sl_dock);
    Sl_dock=dock;if(dock)Sl_observer.observe(dock);
  }
}
function Sl_flush(){
  Sl_frame=0;Sl_watchGeometry();v();
  if(Sl_recover){Sl_recover=false;J()}
}
function Sl_schedule(recover){
  Sl_noteMode();if(recover===true)Sl_recover=true;
  if(Sl_frame)return;
  if(typeof a.requestAnimationFrame==="function")Sl_frame=a.requestAnimationFrame(Sl_flush);
  else Sl_flush();
}
function Sl_resize(){if(Sl_isPhone())Sl_schedule(true);else v()}
function Sl_viewportResize(){
  // Opóźnione odtworzenie po klawiaturze zostaje. Zwykły obrót telefonu
  // wyrównuje tylko ewentualnie przesuniętą powłokę, bez scrollowania iframe.
  if(!Sl_isPhone()){j(160);v();return}
  var focused=U();if(focused)j(160);
  Sl_schedule(!focused);
}
function Sl_orientation(){if(Sl_isPhone())Sl_schedule(true);else a.setTimeout(v,200)}
function Sl_syncGeometry(recover){
  // Mode-change jest po klasach wszystkich iframe, a ResizeObserver przed
  // malowaniem. Oba muszą uzgodnić panel w tej samej klatce, nie dopiero
  // w kolejnym rAF. Zapis panelu nie zmienia rozmiaru obserwowanych elementów.
  Sl_noteMode();
  if(Sl_frame&&typeof a.cancelAnimationFrame==="function")a.cancelAnimationFrame(Sl_frame);
  if(recover)Sl_recover=true;
  Sl_flush();
}
function Sl_phoneLayout(){Sl_syncGeometry(true)}
function Sl_focusOut(){if(Sl_isPhone())Sl_schedule(false)}
// A route can change the pane width as well as its height. Settle its layout
// in this task, before restoring scroll or delivering a navigation target.
function Sl_syncRouteGeometry(){
  try{if(a.VildaHeaderLayout&&typeof a.VildaHeaderLayout.refreshNow==="function")a.VildaHeaderLayout.refreshNow()}catch{}
  v();
}
// W PWA po wznowieniu zaniżony visualViewport może wracać przy każdym
// pomiarze w pionie, także po zmianie zakładki i obrocie. Sprawdzamy go
// względem położenia Docka, zanim przeliczymy panel i rezerwę w ramkach.
function Sl_portraitHeight(height,viewport){
  if(o.hidden||viewport?.scale!==1||height>=a.innerHeight||!Sl_isPhone()||
     o.documentElement.classList.contains("vilda-phone-landscape")||!jt()||Pl_editing(o))return height;
  var layout=o.documentElement.clientHeight;
  if(layout!==a.innerHeight)return height;
  var dock=o.getElementById("mobileBottomDock");
  if(!dock||dock.hidden||dock.classList.contains("is-keyboard-hidden")||dock.classList.contains("is-hidden"))return height;
  var rect=dock.getBoundingClientRect();
  var visibleBottom=height+(viewport.offsetTop||0);
  return rect.height>0&&rect.bottom<=layout&&visibleBottom<rect.top ? layout : height;
}
function v(){var t=o.querySelector(".app-shell-main");if(t){var e=0;try{e=a.visualViewport&&a.visualViewport.height||a.innerHeight||0}catch{e=a.innerHeight||0}
// Nie oddajemy panelu starej wysokości VV po uzgodnieniu nowego trybu.
// Pierwszy świeży pomiar (także zoom) kończy tę ochronę bez timera.
var viewport=a.visualViewport;
if(Sl_rotationViewport&&(!Sl_isPhone()||!viewport||viewport.height!==Sl_rotationViewport.height||(viewport.scale||1)!==Sl_rotationViewport.scale))Sl_rotationViewport=null;
// Odczyt zapisujemy także gdy wysokość panelu pozostaje bez zmian lub pole ma fokus.
Sl_lastViewport=viewport&&viewport.height>0?{height:viewport.height,scale:viewport.scale||1}:null;
var focused=U();if(!focused)Sl_focusedViewport=0;
if(e&&(!focused||Sl_allowFocusedResize||Sl_isPhone()&&Sl_focusedViewport>0)){
  // Tylko rzeczywista zmiana trybu telefonu unieważnia wysokość zamrożoną
  // podczas edycji. Layout viewport chroni tu przed pomiarem samego pasa
  // nad klawiaturą; dalsze resize samej klawiatury znowu zachowują wysokość.
  if(!focused&&Sl_rotationViewport)e=o.documentElement&&o.documentElement.clientHeight||a.innerHeight||e;
  else if(!focused)e=Sl_portraitHeight(e,viewport);
  if(focused){
    if(Sl_allowFocusedResize){
      // visualViewport może jeszcze opisywać poprzednią orientację.
      // Najpierw aktualny layout viewport; VV wyłącznie jako fallback.
      Sl_focusedViewport=o.documentElement&&o.documentElement.clientHeight||a.innerHeight||e;
      // Nowa szerokość ma własną bazę klawiatury, nie wysokość starego pionu.
      Kb_szer=a.innerWidth||0;Kb_wys=Sl_focusedViewport;
    }
    // Późny rozmiar chrome/safe-area może skorygować panel. Wysokość bazowa
    // pozostaje zamrożona aż do blur lub następnego rzeczywistego obrotu.
    e=Sl_focusedViewport;
  }
  Sl_allowFocusedResize=false;var r=0;try{var n=o.querySelector("header");/* P-KLAWIATURA: dolna krawedz naglowka liczona od gory dokumentu (offsetTop + wysokosc), nie sama wysokosc — body ma padding-top: env(safe-area-inset-top), wiec na iPhonie z wycieciem panel wystawal 59 px pod ekran, a cala powloka dawala sie przesunac. offsetTop nie zalezy od przewiniecia ani od transformacji naglowka. */n&&(r=Math.round((n.offsetTop||0)+n.getBoundingClientRect().height)||0)}catch{r=0}var i=F(e),u=Math.round(Math.max(e-r,240)),s=tt();if(!(u===$&&i===V&&s===K)){$=u,V=i,K=s,t.style.height=u+"px",q(i);try{o.documentElement.style.setProperty("--vilda-shell-dock-h",i+"px")}catch{}}}}}function Y(){var t=o.getElementById("mobileBottomDock");if(!(!t||t.hidden)&&!(t.classList.contains("is-hidden")||t.classList.contains("is-keyboard-hidden")))try{t.style.transform="translateZ(0)",a.requestAnimationFrame(function(){a.requestAnimationFrame(function(){t.style.transform=""})})}catch{}}var M=[".desktop-layout",".main-content",".app-shell-main","#appPanes"];/* P-KLAWIATURA-2: klawiatura liczona od najwiekszej wysokosci okna widzianej przy tej szerokosci (Kb_podstawa), nie od biezacego innerHeight. Gdyby iOS w PWA skracal przy klawiaturze takze innerHeight, St() uznawalby ja za schowana, a J() cofalby przesuniecie powloki, ktorym iOS odslonil pole — pole wracaloby pod klawiature. visualViewport podnosi podstawe tylko bez aktywnego pola; obrot ekranu (zmiana szerokosci o >4 px) liczy ja od nowa. Ten sam wzorzec co w vilda_klawiatura.js (nowaPodstawa) i ios26-ui.js. */var Kb_szer=-1,Kb_wys=0;function Kb_podstawa(t){var e=a.innerHeight||o.documentElement&&o.documentElement.clientHeight||0,r=a.innerWidth||0;Math.abs(r-Kb_szer)>4&&(Kb_szer=r,Kb_wys=0);Kb_wys=Math.max(Kb_wys,e,!U()&&t&&t.height||0);return Kb_wys}function St(){var t=null;try{t=a.visualViewport,Kb_podstawa(t)}catch{}if(!U())return!1;try{if(!t||!t.height)return!0;var e=Kb_podstawa(t);return e>0&&e-t.height>100}catch{return!0}}function wt(){var t=[0];try{t.push(a.scrollY||a.pageYOffset||0)}catch{}try{t.push(o.scrollingElement&&o.scrollingElement.scrollTop||0)}catch{}try{t.push(o.documentElement&&o.documentElement.scrollTop||0)}catch{}try{t.push(o.body&&o.body.scrollTop||0)}catch{}for(var e=0;e<M.length;e+=1)try{var r=o.querySelector(M[e]);r&&t.push(r.scrollTop||0,r.scrollLeft||0)}catch{}return Math.max.apply(null,t)}var G=0;function J(){if(!St()&&!(wt()<=0)){try{a.scrollTo({top:0,left:0,behavior:"instant"})}catch{try{a.scrollTo(0,0)}catch{}}[o.scrollingElement,o.documentElement,o.body].forEach(function(t){if(t)try{t.scrollTop&&(t.scrollTop=0),t.scrollLeft&&(t.scrollLeft=0)}catch{}}),M.forEach(function(t){try{var e=o.querySelector(t);e&&(e.scrollTop&&(e.scrollTop=0),e.scrollLeft&&(e.scrollLeft=0))}catch{}}),v()}}function j(t){a.clearTimeout(G),G=a.setTimeout(J,t||80)}function N(){return o.getElementById("appShellSkeleton")}function X(){var t=N();if(t&&(!Sn_target?.cover||Sn_target.cover!==l[c]))t.hidden=!0}function z(){var t=N();t&&(t.hidden=!1,t.className="app-shell-skeleton",t.textContent="\u0141adowanie\u2026")}function Lt(t,retry){var e=N();if(e){e.hidden=!1,e.className="app-shell-skeleton is-error",e.innerHTML='<div class="app-shell-error"><p class="app-shell-error__msg">Nie uda\u0142o si\u0119 za\u0142adowa\u0107 panelu. Najpewniej trwa aktualizacja aplikacji.</p><div class="app-shell-error__btns"><button type="button" id="appShellRetry">Spr\xF3buj ponownie</button><button type="button" id="appShellOpen">Otw\xF3rz bezpo\u015Brednio</button></div></div>';var r=o.getElementById("appShellRetry"),n=o.getElementById("appShellOpen");r&&r.addEventListener("click",retry||function(){B(c)}),n&&n.addEventListener("click",function(){try{var p=d[y(c)].dockPath;/* P-POWLOKA-DOMYSLNA: a bare index.html would send this tab straight back to the shell; ?standalone=1 stays standalone. */a.location.href=p==="index.html"?"index.html?standalone=1":p}catch{}})}}function g(t){var e=l[t];e&&(e.timer&&a.clearTimeout(e.timer),e.timer=a.setTimeout(function(){c===t&&!e.loaded&&Lt(t)},Et))}function Sw_embeddedDocument(frame){try{var doc=frame.contentDocument;return doc&&doc.documentElement&&doc.documentElement.classList.contains("vilda-embedded")?doc:null}catch{return null}}var Z=!1;function kt(){
  if(Z)return;
  Z=true;
  // A failed pane can request a download. Only an explicit user action can
  // activate it, through the same checks as a normal update.
  try{
    a.navigator?.serviceWorker?.getRegistration?.().then(reg=>reg?.update?.()).catch(()=>{});
  }catch{}
}
function Tt(t,e){if(t===c)Sp_invalidate();Sw_blockDocument(e);if(Sn_focusTarget&&Sn_focusTarget.route===t)Sn_cancelPaneFocus();if(t===c||t==="start")Sn_cancelRequest();Sn_quietClose(t);e.navigationGeneration+=1;e.loaded=!1,kt(),c===t&&(z(),e.retried||(e.retried=!0,a.setTimeout(function(){c===t&&l[t]===e&&!e.loaded&&B(t)},1500)),g(t))}function _(t){if(t=y(t),l[t])return l[t];var e=o.getElementById("appPanes");if(!e)return null;var r=o.createElement("iframe");r.className="app-pane",r.title=d[t].title,r.setAttribute("loading","eager"),r.setAttribute("referrerpolicy","same-origin"),r.hidden=!0;var n={frame:r,wasActive:false,patientToken:Sc_privateTools.includes(t)?Sc_token():null,loaded:!1,timer:0,retried:!1,navigationGeneration:0,loadedDocument:null};return r.addEventListener("load",function(){if(l[t]!==n)return;n.przewiniecie=null;var doc=Sw_embeddedDocument(r);if(!doc){Tt(t,n);return}if(doc===n.writerBlockedDocument)return;n.navigationGeneration=Sw_documentGeneration(n,doc),n.loadedDocument=doc,n.writerBlockedDocument=null,n.loaded=!0,Sn_target?.cover!==n&&(r.inert=false),Sm_bind(n),Sp_bind(n),c===t&&Dpd_invalidate(),n.sessionStamp=c===t?Gp_s():null,n.retried=!1,n.timer&&(a.clearTimeout(n.timer),n.timer=0),n._dockSpacerH=null,q(V>=0?V:F());try{doc.addEventListener("focusout",Sl_focusOut)}catch{}c===t&&(X(),Sl_syncRouteGeometry(),at(),ut(),dt(),vt()),Sn_tryFocusPane(),Sn_deliverTarget(),c===t&&Sf_arm(),Pt()}),r.src=Sn_initialPaneSrc(t),e.appendChild(r),l[t]=n,n}var At=3,Pl_task=null,Pl_generation=0;
function tt(){return Object.keys(l).length}
/* On the idle Start launcher, finish Lab's frame load before granting
   DocPro a separate, longer quiet window. Never start both in the same slot. */
var Pl_activityDocs=new WeakSet(),Pl_labQuietMs=2500,Pl_docproQuietMs=4500;
function Pl_startWarmRoute(){
  var connection=a.navigator.connection;
  if(c!=="start"||o.hidden||Su_updateReloadPending||!l.start?.loaded||tt()>=At||
    a.navigator.onLine===false||connection?.saveData||/^(slow-)?2g$/.test(connection?.effectiveType||""))return null;
  if(!l.lab)return "lab";
  if(l.lab.loaded&&!l.docpro&&l.lab.frame.contentDocument===l.lab.loadedDocument&&
    l.start.frame.contentDocument===l.start.loadedDocument&&l.start.frame.contentWindow?.VildaProAccess?.hasAccess?.())return "docpro";
  return null;
}
function Pl_editing(doc){
  var el=doc.activeElement;
  while(el?.shadowRoot?.activeElement)el=el.shadowRoot.activeElement;
  return !!el?.closest?.('input,textarea,select,[contenteditable]:not([contenteditable="false"])');
}
function Pl_startLauncherReady(entry,doc,route){
  if(Pl_startWarmRoute()!==route||l.start!==entry||entry.frame.hidden||entry.frame.contentDocument!==doc)return false;
  var win=entry.frame.contentWindow;
  if(!win?.VildaAuthUI?.isBootReady?.()||!win.VildaVault?.isUnlocked?.()||
    win.__vildaPersistRestoring||win.VildaDataImportExport?.isMainSessionRestorePending?.()||Ss_patientId())return false;
  if(o.body?.classList.contains("chrome-drawer-open")||o.documentElement.classList.contains("vilda-pane-modal-open")||
    o.documentElement.classList.contains("vilda-pane-auth-open")||Pl_editing(o)||Pl_editing(doc))return false;
  var surface=doc.querySelector("#vhomeGabinetStart .vhome-gabinet-start");
  var root=surface?.shadowRoot;
  if(o.querySelector("dialog[open]")||doc.querySelector("dialog[open]")||root?.querySelector("dialog[open]"))return false;
  var tile=root?.querySelector('[data-entry="office"]');
  return !!(tile&&!tile.disabled&&tile.getClientRects().length);
}
function Pl_bindActivity(doc){
  if(!doc||Pl_activityDocs.has(doc))return;
  Pl_activityDocs.add(doc);
  function stage(){
    if(doc!==o&&doc!==l.start?.loadedDocument)return;
    if(Pl_startWarmRoute())Pl_schedule();
  }
  ["pointerdown","keydown","input","focusin","focusout","wheel","touchmove","scroll"].forEach(function(type){
    doc.addEventListener(type,stage,{capture:true,passive:true});
  });
  doc.addEventListener("vilda:session-changed",stage);
}
function Pl_scheduleStart(generation){
  var route=Pl_startWarmRoute();
  if(!route)return;
  var entry=l.start,doc=entry.loadedDocument;
  Pl_bindActivity(doc);
  function current(){return generation===Pl_generation&&Pl_startWarmRoute()===route&&l.start===entry&&entry.frame.contentDocument===doc}
  function attempt(deadline){
    if(!current())return;
    Pl_task=null;
    if(deadline&&deadline.timeRemaining()<(route==="docpro"?20:12)){
      Pl_task={idle:false,id:a.setTimeout(queue,200)};
      return;
    }
    if(Pl_startLauncherReady(entry,doc,route))_(route);
  }
  function queue(){
    if(!current())return;
    Pl_task=null;
    if(typeof a.requestIdleCallback==="function"){
      // No timeout: never force Lab to initialize during a busy frame.
      Pl_task={idle:true,id:a.requestIdleCallback(attempt)};
    }else attempt();
  }
  Pl_task={idle:false,id:a.setTimeout(queue,route==="docpro"?Pl_docproQuietMs:Pl_labQuietMs)};
}
function Pl_cancel(){
  Pl_generation+=1;
  if(!Pl_task)return;
  try{if(Pl_task.idle&&typeof a.cancelIdleCallback==="function")a.cancelIdleCallback(Pl_task.id);else a.clearTimeout(Pl_task.id)}catch{}
  Pl_task=null;
}
function Pl_canPreload(){
  return c!=="start"&&!Su_updateReloadPending&&!o.hidden&&tt()<At&&l[c]?.loaded;
}
function Pl_calendarReady(){
  try{
    var frame=l.terminarz.frame,win=frame.contentWindow,doc=frame.contentDocument;
    if(!win.VildaAuthUI?.isBootReady?.()||!win.VildaVault?.isUnlocked?.())return false;
    var next=doc?.querySelector("#terminarzRoot #tzNext"),title=doc?.querySelector("#terminarzRoot .tz-title");
    return !!(next&&!next.disabled&&title?.textContent.trim()&&next.getClientRects().length&&title.getClientRects().length);
  }catch{return false}
}
function Pl_schedule(){
  Pl_cancel();
  if(c==="start"){Pl_scheduleStart(Pl_generation);return;}
  if(!Pl_canPreload())return;
  var generation=Pl_generation;
  function now(){return a.performance?.now?.()??Date.now()}
  var deadline=c==="terminarz"?now()+6000:0;
  function step(idle){
    if(generation!==Pl_generation)return;
    Pl_task=null;
    if(!Pl_canPreload())return;
    // The calendar's load event precedes session restoration and its first
    // toolbar. A background iframe can monopolize the same renderer during
    // that gap. A locked or failed calendar still releases this bounded wait.
    if(deadline){
      var remaining=deadline-now();
      if(remaining>0&&!Pl_calendarReady()){
        Pl_task={idle:false,id:a.setTimeout(step,Math.min(200,remaining))};
        return;
      }
    }
    if(!idle){
      var run=function(){step(true)};
      try{
        if(typeof a.requestIdleCallback==="function")Pl_task={idle:true,id:a.requestIdleCallback(run,{timeout:6000})};
        else Pl_task={idle:false,id:a.setTimeout(run,2500)};
      }catch{Pl_task={idle:false,id:a.setTimeout(run,2500)}}
      return;
    }
    var next=["start"].concat(Object.keys(d)).find(function(route){
      return route!=="terminarz"&&route!=="lab"&&!l[route];
    });
    // A speculative clinical document can still be restoring A when Start
    // switches to B. Start remains available for navigation and visit state.
    if((next==="klirens"||next==="docpro")&&Ss_patientId())return;
    if(next)_(next);
    // The new frame's load callback schedules the next slot. Its bootstrap
    // never competes with a second speculative bootstrap started in this task.
  }
  step(false);
}
function Pt(){Ss_refresh(true);Pl_schedule()}
function B(t){t=y(t);if(t===c)Sp_invalidate();if(t===c)Dpd_invalidate();if(Sn_focusTarget&&Sn_focusTarget.route===t)Sn_cancelPaneFocus();if(t===c||t==="start"){Sn_cancelRequest();b=null}var Sn_reloadOwned=Sn_auth&&Sn_auth.route===t&&Sn_isAuthHistoryCurrent(Sn_auth.win);Sn_quietClose(t);if(Sn_reloadOwned&&!Sn_pendingBack){Sn_pendingBack={navigation:null};try{a.history.back()}catch{Sn_pendingBack=null}}if(Sn_target&&Sn_target.route===t)Sn_target.delivered=false;var e=l[t];if(!e){_(t),z(),g(t);return}Sw_blockDocument(e);e.loaded=!1;e.navigationGeneration+=1;Dpd_mirror();var r=d[t].src.indexOf("?")>=0?"&":"?";e.frame.src=d[t].src+r+"_r="+Date.now(),z(),g(t)}/* P-POWLOKA-PANELE (zgloszenie wlasciciela 2026-09-28): przelaczenie paneli nie wywoluje pagehide, wiec panel docelowy startowal albo budzil sie bez aktualnej sesji glownej (pusty formularz DocPro po szybkim przejsciu ze Start, albo tylko szesc pol z lustra bez daty urodzenia). Teraz: przed przelaczeniem panel zrodlowy zapisuje wspolny stan i sesje glowna z force (Gp_f), a panel docelowy - jesli sesja glowna zmienila sie od jego ostatniego odtworzenia (odcisk Gp_s bez pola timestampISO) - odtwarza wspolny stan i sesje glowna ponownie (Gp_p); panel tworzony dopiero teraz startuje juz po zapisie. Po kazdym przelaczeniu panel docelowy odswieza karte Podsumowanie wynikow po dwu klatkach (Gp_u): przeliczenie glownego formularza idzie przez requestAnimationFrame, ktore w ukrytym panelu moze czekac na widocznosc, a karta byla renderowana przed nim i nic jej potem nie odswiezalo (czerwony E2E odlamek 2/3 w CI: komplet pol, ale podsumowanie bez BMI). Rejestr: docs/clinical/ALGORITHMS.md, P-POWLOKA-PANELE. */// P-SESJA-AUTOR: only the current shell document may publish working state.
// Browser-tab visibility is deliberately irrelevant: its active pane still
// owns the pagehide/visibility flush. The outgoing pane is flushed before w()
// advances this epoch; a later A -> B -> A return cannot revive its old timers.
var Sw_epoch=0,Sw_tickets=new WeakSet(),Sw_messages=new Map(),Sw_messageSerial=0;
var Sw_hostNonce=(function(){
  try{
    if(a.crypto&&typeof a.crypto.randomUUID==="function")return a.crypto.randomUUID();
    if(a.crypto&&typeof a.crypto.getRandomValues==="function"){
      var bytes=new Uint32Array(4);a.crypto.getRandomValues(bytes);return Array.from(bytes).join("-");
    }
  }catch{}
  return Date.now().toString(36)+"-"+Math.random().toString(36).slice(2);
})();
// Passive tools may separate two clinical panes. Remember only the route and
// activation counter, never the previous writer or its payload.
var Sw_lastClinicalExit=null;
function Sw_invalidate(target){
  // The preceding Start writer must still prove its exact draft to Klirens.
  // Never substitute a read-only subscription banner as a clinical writer.
  let readOnly=false;
  // A passive tool may be visited before Klirens. Document invalidation
  // has no navigation target and must always discard the previous exit.
  // Before the first exit after a reload, the remembered visit is the proof.
  if(c==="docpro"&&target&&(Sw_lastClinicalExit===null||(target==="klirens"||!Ss_routes.includes(target))&&Sw_lastClinicalExit.route==="start")){
    try{readOnly=Gp_w(c)?.VildaDataImportExport?.confirmedLockedStartDraftExit?.()===true}catch{}
  }
  if(target)Sw_rememberDraft();
  if(!readOnly&&Ss_routes?.includes(c))Sw_lastClinicalExit={route:c,epoch:Sw_epoch};
  Sw_epoch+=1;Sw_messages.clear();
}
function Sw_blockDocument(entry){
  if(entry===l[c])Sw_invalidate();
  try{entry.writerBlockedDocument=entry.frame.contentDocument}catch{entry.writerBlockedDocument=null}
  // The retired document must not remain focusable through the loading cover.
  entry.frame.inert=true;
  if(entry.writerBlockedDocument?.documentElement)entry.writerBlockedDocument.documentElement.inert=true;
}
// Assign the generation to the actual document before its first load event.
// Repeated load events for that document must not retire its writer tickets.
function Sw_documentGeneration(entry,doc){
  return entry.navigationGeneration+(entry.loaded&&entry.loadedDocument===doc?0:1);
}
function Sw_source(win,identityCleanup){
  var entry=l[c],frame=entry&&entry.frame;
  if(!entry||entry.stale||!frame||frame.hidden||frame.isConnected===false||!identityCleanup&&Su_isAppUpdateReloadPending())return null;
  try{
    var source=frame.contentWindow,doc=frame.contentDocument;
    if(!source||source!==win||!doc||source.document!==doc||entry.writerBlockedDocument===doc)return null;
    // A new active document may initialize before the iframe load event. Its
    // actual document identity, not loaded=true, distinguishes it from the
    // old document which has just been fenced for reload.
    var expected=new a.URL(d[c].src,a.location.href).pathname;
    if(source.location&&typeof source.location.pathname==="string"&&source.location.pathname!==expected)return null;
    return {route:c,entry:entry,frame:frame,win:source,doc:doc,generation:Sw_documentGeneration(entry,doc),epoch:Sw_epoch};
  }catch{return null}
}
// Locked-account pagehide cleanup removes only identity aliases. It remains
// valid for the active document after app-update quarantine, which blocks all
// normal writes. This selector cannot create or validate a writer ticket.
function Sw_identityCleanup(win){
  if(!Sw_source(win,true))return false;
  try{
    var panel=win.VildaPanelPacjent;
    if(panel&&typeof panel.isPatientOwnershipStale==="function")return !panel.isPatientOwnershipStale();
    return !(panel&&typeof panel.nieaktualny==="function"&&panel.nieaktualny());
  }catch{return false}
}
function Sw_capture(win){
  var ticket=Sw_source(win);if(!ticket)return null;
  Object.freeze(ticket);Sw_tickets.add(ticket);return ticket;
}
function Sw_current(ticket,win){
  if(!ticket||!Sw_tickets.has(ticket))return false;
  var current=Sw_source(win);
  return !!(current&&ticket.route===current.route&&ticket.entry===current.entry&&
    ticket.frame===current.frame&&ticket.win===current.win&&ticket.doc===current.doc&&
    ticket.generation===current.generation&&ticket.epoch===current.epoch);
}
// Prove the preceding clinical activation, never an older matching pane.
function Sw_confirmsStartDraft(win,payloadJSON){
  if(c==="docpro"&&Sw_lastClinicalExit===null)return Sw_confirmsReloadedDraft(win,payloadJSON);
  return c==="docpro"&&Sw_lastClinicalExit?.route==="start"&&Sw_confirmsDraft(win,payloadJSON);
}
function Sw_confirmsDocproDraft(win,payloadJSON){
  if(c==="docpro"&&Sw_lastClinicalExit===null)return Sw_confirmsReloadedDraft(win,payloadJSON);
  return c==="docpro"&&["start","klirens"].includes(Sw_lastClinicalExit?.route)&&Sw_confirmsDraft(win,payloadJSON);
}
function Sw_confirmsRenalDraft(win,payloadJSON){
  if(c==="klirens"&&Sw_lastClinicalExit===null)return Sw_confirmsReloadedDraft(win,payloadJSON);
  return c==="klirens"&&["start","docpro"].includes(Sw_lastClinicalExit?.route)&&Sw_confirmsDraft(win,payloadJSON);
}
// Start opened after a reload: from the pane just left or, with none left yet,
// from the visit remembered before the reload.
function Sw_confirmsReturnDraft(win,payloadJSON){
  if(c==="start"&&Sw_lastClinicalExit===null)return Sw_confirmsReloadedDraft(win,payloadJSON);
  return c==="start"&&["klirens","docpro"].includes(Sw_lastClinicalExit?.route)&&Sw_confirmsDraft(win,payloadJSON);
}
// P-POWROT-SZKIC: a reload destroys the pane that wrote the anonymous draft.
// While that pane still works, keep only which visit it held and for which
// account. This is no permission to write and carries no patient data.
// It is stored only while the page goes away and serves only the reload of this tab.
// A duplicated or reopened tab has a copy of sessionStorage, but it is not a reload.
var Sw_draftKey="vildaShellDraftVisitV1",Sw_draftProof=null;
try{
  if(a.performance.getEntriesByType("navigation")[0]?.type==="reload")Sw_draftProof=JSON.parse(a.sessionStorage.getItem(Sw_draftKey));
  a.sessionStorage.removeItem(Sw_draftKey);
}catch{}
function Sw_storeDraftProof(){
  Sw_rememberDraft();
  try{if(Sw_draftProof)a.sessionStorage.setItem(Sw_draftKey,JSON.stringify(Sw_draftProof))}catch{}
}
function Sw_rememberDraft(){
  try{
    if(!Ss_routes.includes(c)||a.sessionStorage.getItem("vildaCurrentPatientId")!==null)return;
    const win=Gp_w(c),account=Sp_account(win),host=Sp_account(a);
    const visit=win.VildaVisitContext.capture(null,{patientId:null,readOnly:true});
    const saved=win.VildaPersistence.readMainSession({strict:true})?.visit;
    if(host&&account?.userId===host.userId&&visit?.visitId&&visit.patientId===null&&saved?.patientId===null
      &&saved.visitId===visit.visitId&&!win.VildaDataImportExport.hasUnconfirmedMainSessionWrite())
      Sw_draftProof={userId:host.userId,visitId:visit.visitId};
  }catch{}
}
// Only before any clinical pane of this document has been left. The receiver
// still compares the identity, measurements and results of the draft itself.
function Sw_confirmsReloadedDraft(win,payloadJSON){
  try{
    if(!payloadJSON||a.sessionStorage.getItem("vildaCurrentPatientId")!==null)return false;
    const next=Sw_capture(win),host=Sp_account(a),receiver=Sp_account(win);
    const proof=Sw_draftProof,visit=JSON.parse(payloadJSON).visit;
    return !!(next&&host&&receiver?.userId===host.userId&&proof?.userId===host.userId
      &&visit?.visitId&&visit.patientId===null&&proof.visitId===visit.visitId
      &&JSON.stringify(win.VildaPersistence.readMainSession({strict:true}))===payloadJSON
      &&Sp_sameAccount(win,receiver)&&Sp_sameAccount(a,host)&&Sw_lastClinicalExit===null
      &&a.sessionStorage.getItem("vildaCurrentPatientId")===null&&Sw_current(next,win));
  }catch{return false}
}
function Sw_confirmsDraft(win,payloadJSON){
  try{
    if(!payloadJSON||a.sessionStorage.getItem("vildaCurrentPatientId")!==null)return false;
    const prior=Sw_lastClinicalExit,next=Sw_capture(win),entry=l[prior.route],frame=entry?.frame,from=frame?.contentWindow;
    const host=Sp_account(a),sender=Sp_account(from),receiver=Sp_account(win);
    if(!next||!host||sender?.userId!==host.userId||receiver?.userId!==host.userId
      ||!entry.loaded||entry.stale||!frame.hidden||frame.isConnected===false)return false;
    const previous=from.VildaDataImportExport?.confirmedDraftSource?.(payloadJSON,host.userId,next.route);
    return !!(Sw_tickets.has(previous)&&prior===Sw_lastClinicalExit&&previous.route===prior.route&&previous.epoch===prior.epoch
      &&previous.entry===entry&&previous.frame===frame&&previous.win===from&&previous.doc===from.document
      &&previous.doc===frame.contentDocument&&previous.doc===entry.loadedDocument&&entry.writerBlockedDocument!==previous.doc
      &&previous.generation===entry.navigationGeneration&&Sp_sameAccount(from,sender)&&Sp_sameAccount(win,receiver)
      &&Sp_sameAccount(a,host)&&a.sessionStorage.getItem("vildaCurrentPatientId")===null&&Sw_current(next,win));
  }catch{return false}
}
// Mirror packets cross BroadcastChannel/storage, so they carry only this
// bounded opaque token. The source's private panel ticket stays in the host.
function Sw_message(win,panelTicket){
  var source=Sw_source(win),panel=win&&win.VildaPanelPacjent;
  if(!source||!panel||typeof panel.isWriteAuthorityCurrent!=="function"||!panel.isWriteAuthorityCurrent(panelTicket))return null;
  for(var pair of Sw_messages){if(pair[1].win===win&&pair[1].ticket===panelTicket)return pair[0]}
  var id="writer:"+Sw_hostNonce+":"+Sw_epoch+":"+(++Sw_messageSerial);
  Sw_messages.set(id,{win:win,panel:panel,ticket:panelTicket});
  while(Sw_messages.size>32)Sw_messages.delete(Sw_messages.keys().next().value);
  return id;
}
function Sw_messageCurrent(id){
  var message=typeof id==="string"&&Sw_messages.get(id);
  if(!message||!Sw_source(message.win))return false;
  try{return message.win.VildaPanelPacjent===message.panel&&message.panel.isWriteAuthorityCurrent(message.ticket)}catch{return false}
}
function Gp_w(t){var e=t?l[t]:null;if(!e||!e.frame)return null;/* Panel, ktory sie nie wczytal (strona bledu przegladarki, np. bez sieci), jest obcym oknem. Nie ma czego zapisac ani o co zapytac, wiec dla powloki to brak okna. */try{var win=e.frame.contentWindow;if(win)void win.document;return win||null}catch{return null}}function Gp_s(){try{var t=Gp_w(c)||Gp_w("start"),e=t&&t.VildaPersistence;if(!e||typeof e.readMainSession!="function")return"";var r=e.readMainSession();if(!r||typeof r!="object")return"";var n=Object.assign({},r);delete n.timestampISO;var i=JSON.stringify(n),u=0,s;for(s=0;s<i.length;s+=1)u=u*31+i.charCodeAt(s)|0;return i.length+":"+u}catch{return""}}function Gp_f(t){var e=Gp_w(t);if(!e)return;/* P-SPOZYCIE-SESJA (A, decyzja wlasciciela 2026-12-14): przed zapisem panelu, ktory oddaje sterowanie, konczymy jego zaplanowane obliczenie szacowanego spozycia (to samo vildaFlushPendingIntakeForVisit, ktorego DocPro uzywa przed zapisem wizyty). Edycja pomiaru na Starcie zeruje historie spozycia i liczy ja od nowa z opoznieniem; bez tego zapis przy przejsciu utrwalal w sesji glownej intake.history:null, a ukryty Start nie ma juz prawa zapisu (P-SESJA-AKTYWNY-AUTOR). Obliczenie odtworzenia funkcja pomija jak dotad; panel obcy (Gp5_obcy) bez obliczenia. Rejestr: docs/clinical/ALGORITHMS.md, P-SPOZYCIE-SESJA. */try{!Gp5_obcy(e)&&typeof e.vildaFlushPendingIntakeForVisit=="function"&&e.vildaFlushPendingIntakeForVisit()}catch{}try{typeof e.vildaPersistFlushNow=="function"&&e.vildaPersistFlushNow({force:!0})}catch{}try{
  e.vildaSession&&typeof e.vildaSession.saveNow=="function"&&e.vildaSession.saveNow({force:!0});
  if(!e.VildaDataImportExport?.hasUnconfirmedMainSessionWrite?.())return true;
}catch{}
Sn_homeNotice("Nie udało się potwierdzić zapisu kopii roboczej. Pozostań na tej stronie i sprawdź zapis przed przejściem dalej.");
return false;
}
function Gp_u(n){try{if(!n||typeof n.requestAnimationFrame!="function")return;n.requestAnimationFrame(function(){n.requestAnimationFrame(function(){try{typeof n.updateProfessionalSummaryCard=="function"&&n.updateProfessionalSummaryCard()}catch{}})})}catch{}}/* P-POWLOKA-OBCY (2026-10-06): panel, w ktorym INNA ramka wczytala INNEGO pacjenta (vilda_panel_pacjent.js: dokument nieaktualny), nie przejmuje samego identyfikatora (P-POWLOKA-ID) ani nie naklada migawki sesji na formularz poprzedniego pacjenta. W tle jest bezczynny: odswiezanie paneli (It) go pomija, a jego zapisy odrzuca adapter. Przy pokazaniu (Gp_p) powloka przeladowuje ramke przez location.reload() - bez wpisu w historii, bez anulowania zadan trasy, z nakladka "Ladowanie" - i swiezy dokument startuje ze stanu karty jak panel otwierany pierwszy raz; niedoreczony cel trasy (Sn_target) idzie do niego po load. protokolPanelu w VildaShell mowi ramce, ze powloka to robi (starsza powloka - modul w ramce nieczynny). Rejestr: docs/clinical/ALGORITHMS.md, P-POWLOKA-OBCY. */function Gp5_obcy(n){try{var e=n&&n.VildaPanelPacjent;return!!(e&&typeof e.nieaktualny=="function"&&e.nieaktualny())}catch{return!1}}function Gp5_przeladuj(t,e,n){Sp_restoreReload(t,e);Sw_blockDocument(e);if(t===c)Dpd_invalidate();try{n.VildaPanelPacjent.utrwal()}catch{}if(Sn_target&&Sn_target.route===t)Sn_target.delivered=!1;e.loaded=!1;e.navigationGeneration+=1;e.sessionStamp=null;Dpd_mirror();z();g(t);try{n.location.reload()}catch{B(t)}}// A session stamp describes shared storage, not the hidden form. On leave,
// w() flushes its owner and requests a restore on reactivation even if storage
// stayed identical. Keep the stamp itself: unchanged warm navigation should
// not invalidate the mini-summary. Inactive load cannot attest to the visit.
function Gp_p(t,e){if(!e||!e.loaded)return;var n=Gp_w(t);if(!n)return;if(Gp5_obcy(n)){Gp5_przeladuj(t,e,n);return}var r=Gp_s();if(e.sessionRestoreRequired||r!==e.sessionStamp){e.sessionStamp=r;try{typeof n.vildaPersistRestoreAll=="function"&&n.vildaPersistRestoreAll()}catch{}try{n.vildaSession&&typeof n.vildaSession.restore=="function"&&n.vildaSession.restore()}catch{}e.sessionRestoreRequired=false}/* P-SPOZYCIE-POWROT (polecenie właściciela 2026-10-13): pokazywany panel kończy od razu, a nie w setTimeout(0), końcowy krok odtworzenia stanu (parowanie wierszy, przeliczenie; vilda_persist_runtime.js) — także zaległy po odświeżeniu w tle (It). Kolejność jak dotąd: stan wspólny, sesja, krok końcowy. Bez tego pierwsza klatka Start pokazywała kartę „Szacowane spożycie energii” bez wiersza historii, a treść pod nią skakała. */try{typeof n.vildaPersistRestoreFinishNow=="function"&&n.vildaPersistRestoreFinishNow()}catch{}Gp_u(n)}function It(){try{Object.keys(l).forEach(function(t){if(t!=="start"){var e=l[t];if(!(!e||!e.loaded||!e.frame)){var r=null;try{r=e.frame.contentWindow}catch{r=null}if(r){if(Gp5_obcy(r))return;try{if(typeof r.vildaPersistRestoreAll=="function"){r.vildaPersistRestoreAll();try{typeof r.__vildaClcrRehydrate=="function"&&r.__vildaClcrRehydrate()}catch{}return}}catch{}try{if(typeof r.__vildaHomaRehydrate=="function"){r.__vildaHomaRehydrate();return}}catch{}}}}})}catch{}}function et(t){var e=o.getElementById("mobileBottomDock");if(e)for(var r=e.querySelectorAll(".mobile-bottom-dock__item"),n=0;n<r.length;n+=1){var i=r[n],u=O(i.getAttribute("href")),s=u===t;i.classList.toggle("is-active",!!s),s?i.setAttribute("aria-current","page"):i.removeAttribute("aria-current")}}var Ot=160,E=null,m=null;function S(){var t=l[c];if(!t||!t.frame)return null;try{return{w:t.frame.contentWindow,d:t.frame.contentDocument}}catch{return null}}function rt(){var t=S();if(!t||!t.d)return null;try{var e=t.d.querySelector(".vilda-auth-root");if(!e)return null;var r=t.w.getComputedStyle(e).display;return r!=="none"?e:null}catch{return null}}function Vt(){var t=S();if(!t)return 0;var e=rt();if(e)try{return e.scrollTop||0}catch{return 0}var r=[0];try{r.push(t.w.scrollY||0)}catch{}try{r.push(t.d.scrollingElement&&t.d.scrollingElement.scrollTop||0)}catch{}try{r.push(t.d.documentElement&&t.d.documentElement.scrollTop||0)}catch{}try{r.push(t.d.body&&t.d.body.scrollTop||0)}catch{}return Math.max.apply(null,r)}function nt(){if(E){var t=d[c];if(t&&t.noScrollTopBtn){E.classList.remove("is-visible");return}E.classList.toggle("is-visible",Vt()>Ot)}}function zt(){var t=S();if(t){var e=rt();if(e){try{e.scrollTo?e.scrollTo({top:0,behavior:"smooth"}):e.scrollTop=0}catch{try{e.scrollTop=0}catch{}}return}try{t.w&&t.w.scrollTo&&t.w.scrollTo({top:0,behavior:"smooth"})}catch{try{t.w.scrollTo(0,0)}catch{}}[t.d&&t.d.scrollingElement,t.d&&t.d.documentElement,t.d&&t.d.body].forEach(function(r){if(r)try{r.scrollTo?r.scrollTo({top:0,behavior:"smooth"}):r.scrollTop=0}catch{try{r.scrollTop=0}catch{}}})}}function at(){if(m){try{m.doc&&m.doc.removeEventListener("scroll",m.handler,!0)}catch{}try{m.win&&m.win.removeEventListener("scroll",m.handler)}catch{}m=null}var t=o.getElementById("mobileBottomDock");t&&t.classList.remove("is-hidden");var e=S();if(e&&e.d&&e.w){var r=function(){nt()};try{e.d.addEventListener("scroll",r,!0)}catch{}try{e.w.addEventListener("scroll",r,{passive:!0})}catch{}m={win:e.w,doc:e.d,handler:r}}nt()}var x=null,H=0;function gt(){if(x||!o.body)return x;var t=o.createElement("button");return t.type="button",t.id="appShellTermFab",t.setAttribute("aria-label","Nowy termin"),t.textContent="+",t.addEventListener("click",function(){var e=S(),r=e&&e.d?e.d.querySelector("#tzFab, .tz-fab"):null;if(r)try{r.click()}catch{}}),o.body.appendChild(t),x=t,t}function it(){var t=gt();if(t){var e=!1;if(c==="terminarz")try{var r=S(),n=r&&r.d,i=n&&n.querySelector("#tzFab, .tz-fab"),u=!!(n&&n.getElementById("tzNewTermOverlay")),s=n&&n.querySelector(".vilda-auth-root"),f=!!(s&&a.getComputedStyle&&r.w.getComputedStyle(s).display!=="none");e=!!(i&&!u&&!f)}catch{e=!1}t.classList.toggle("is-visible",e)}}function Bt(){a.clearInterval(H),H=0,it(),c==="terminarz"&&(H=a.setInterval(it,600))}function Rt(){if(E||!o.body)return E;var t=o.createElement("button");return t.type="button",t.id="appShellScrollTop",t.setAttribute("aria-label","Przewi\u0144 na g\xF3r\u0119"),t.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5"/><path d="M6 11l6-6 6 6"/></svg>',t.addEventListener("click",zt),o.body.appendChild(t),E=t,t}function Ct(t){try{for(var e=o.querySelectorAll(".sidebar-nav a[href], .chrome-drawer-nav a[href], .chrome-menu-footer a[href]"),r=0;r<e.length;r+=1){var n=e[r],i=O(n.getAttribute("href"))===t;n.classList.toggle("is-active",!!i),i?n.setAttribute("aria-current","page"):n.removeAttribute("aria-current")}}catch{}}function ot(t){try{if(!a.__vildaGaReady)return;var e=a.gtag;if(typeof e!="function")return;e("event","page_view",{page_title:d[t]&&d[t].title?d[t].title+" \u2013 Waga i wzrost":o.title,page_path:"/"+t,page_location:String(a.location.href)})}catch{}}/* P-CHIP-POWLOKA: nagłówek korzysta z gotowego właściciela danych pacjenta.
   Trasy bez formularza nie mają własnego wskaźnika; ukryte ramki nigdy nie
   dostają wymuszonego stanu. Ich referencję odświeża wyłącznie protokół SSI. */
var Ss_routes=["start","docpro","klirens"],Ss_source=null,Ss_cache=null,Ss_patient=null,Ss_bound=Object.create(null),Ss_hostBound=false;
function Ss_patientId(){try{return a.sessionStorage&&a.sessionStorage.getItem("vildaCurrentPatientId")||null}catch{return null}}
// A route change alone does not change the owner of measurements. In contrast
// A -> B -> A and two anonymous intakes are distinct, even if all labels match.
// Only the opaque generation leaves this host. It is not a permission to save.
var Sc_owner=null,Sc_generation=0,Sc_pending=false;
var Sc_privateTools=["steroidy","homa","cukrzyca","gh"];
function Sc_account(){
  try{
    var record=a.sessionStorage.getItem("vilda-vault-session-v2");
    return record&&JSON.parse(record)?.userId||null;
  }catch{return null}
}
function Sc_notify(){
  if(Sc_pending)return;
  Sc_pending=true;
  Promise.resolve().then(function(){
    Sc_pending=false;
    Object.keys(l).forEach(function(route){
      try{
        var frame=l[route].frame,doc=frame.contentDocument;
        if(doc&&frame.contentWindow?.document===doc)doc.dispatchEvent(new a.CustomEvent("vilda:patient-context-changed"));
      }catch{ /* A navigating document cannot receive the notification. */ }
    });
  });
}
function Sc_sync(reset,source){
  var patient=Ss_patientId(),account=Sc_account(),visit=null;
  var changed=!Sc_owner||Sc_owner.patient!==patient||Sc_owner.account!==account;
  // Only the active clinical document can attest the visit. A passive panel
  // (or a hidden Start being restored) cannot replace it with an older one.
  if(patient&&source&&source===l[c]&&Ss_routes.includes(c)){
    try{
      var win=source.frame.contentWindow;
      if(Sw_source(win)&&!Gp5_obcy(win))visit=win.VildaVisitContext?.capture(null,{patientId:patient,readOnly:true})?.visitId||null;
    }catch{ /* The document may still be starting. */ }
  }
  if(changed||reset||visit&&Sc_owner.visit&&visit!==Sc_owner.visit){
    var notify=!!Sc_owner;
    Sm_visit=null;
    Sc_owner={patient:patient,account:account,visit:visit};
    ++Sc_generation;
    if(notify)Sc_notify();
  }else if(visit)Sc_owner.visit=visit;
  return Sw_hostNonce+":patient:"+Sc_generation;
}
function Sc_token(){return Sc_sync(false,null)}
// LAB-PAMIEC: otwarcie lub zamknięcie wizyty tego samego pacjenta. Nie zmienia
// uprawnień do zapisu (Sc_generation); Jednostki lab. czytają ten licznik, żeby
// ręczna korekta danych pacjenta nie przeszła do następnej wizyty.
var Sc_visitKey=null,Sc_visitEpoch=0;
function Sc_visitPhase(entry){
  if(entry!==l.start)return;
  try{
    var patient=Ss_patientId(),api=entry.frame.contentWindow?.VildaHomeEncounter,state=patient&&api?.state?.(patient);
    if(!state||state.busy)return;
    var open=state.mode==="new"||state.mode==="edit";
    var key=JSON.stringify([patient,open?state.visitId||state.openedAtISO||"open":null]);
    if(key===Sc_visitKey)return;
    var first=Sc_visitKey===null;
    Sc_visitKey=key;
    if(first)return;
    ++Sc_visitEpoch;
    l.lab?.frame.contentDocument?.dispatchEvent(new a.CustomEvent("vilda:lab-visit-changed"));
  }catch{ /* Start może się właśnie przeładowywać. */ }
}
function Sc_watch(entry,doc){
  function observe(){if(entry===l[c]&&entry.frame.contentDocument===doc)Sc_sync(false,entry)}
  function reset(){
    if(entry!==l[c]||entry.frame.contentDocument!==doc)return;
    // P-PRO-HISTORY: the cleared session also ends the shell's block after a plan change.
    a.VildaPersistence?.releaseClearedGrowthEditor?.();
    Sw_draftProof=null;
    Sc_sync(true,null);
  }
  // The shared counter may repeat or be overwritten before storage fires.
  // Revoke the old menu ticket synchronously, including a same-patient reload.
  doc.addEventListener("vilda:explicit-form-load",function(event){
    if(entry.frame.contentDocument!==doc)return;
    Sp_loadStamp=null;
    const notice=a.VildaPersistence?.sessionLoadNotice?.(event.detail);
    if(notice&&!notice.foreign)Sp_loadStamp={tab:notice.tab,counter:notice.counter};
  });
  ["vilda:patient-loaded","vilda:home-encounter-changed","vilda:main-session-restored",
   "vilda:session-changed","vilda:auth-boot-settled"].forEach(function(type){doc.addEventListener(type,observe)});
  doc.addEventListener("vilda:user-state-cleared",reset);
  entry.frame.contentWindow?.addEventListener?.("vilda:user-state-cleared",reset);
  observe();
}
function Sc_discard(route){
  var entry=l[route];
  if(!entry?.frame.hidden)return;
  Sw_blockDocument(entry);
  if(entry.timer)a.clearTimeout(entry.timer);
  if(entry.powrotTimer)a.clearTimeout(entry.powrotTimer);
  Ss_unbind(route);
  entry.sidebarCleanup?.forEach(function(remove){remove()});
  delete l[route];
  entry.frame.remove();
}
function Sc_prepare(route){
  var token=Sc_sync(false,l[c]);
  if(Sc_privateTools.includes(route)&&l[route]?.frame.hidden&&l[route].patientToken!==token)Sc_discard(route);
}
function Ss_sessionAvailable(){
  try{var session=a.VildaSession;
    return !(session&&typeof session.hasSessionKey==="function"&&!session.hasSessionKey())&&
      !(session&&typeof session.isGuestMode==="function"&&session.isGuestMode());
  }catch{return false}
}
function Ss_clearMirror(){
  var chip=o.getElementById("vildaPatientChip");if(!chip)return;
  var classes=(chip.className||"").split(/\s+/).filter(function(value){return value&&value.indexOf("vilda-save-state--")!==0});
  chip.className=classes.join(" ");chip.removeAttribute("title");
}
function Ss_invalidate(){Ss_source=null;Ss_cache=null;Ss_clearMirror()}
function Ss_syncPatient(){var patient=Ss_patientId();if(patient!==Ss_patient){Ss_patient=patient;Ss_invalidate()}}
function Ss_owner(route){
  if(Ss_routes.indexOf(route)===-1)return null;
  var entry=l[route],frame=entry&&entry.frame;
  if(!entry||!entry.loaded||entry.stale||!frame||frame.isConnected===false)return null;
  try{
    var win=frame.contentWindow,doc=frame.contentDocument,api=win&&win.VildaSaveStatusIndicator;
    if(!win||!doc||win.document!==doc||!api||Gp5_obcy(win)||
      typeof api.isReadyForSharedReference!=="function"||!api.isReadyForSharedReference())return null;
    return {route:route,entry:entry,win:win,doc:doc,api:api};
  }catch{return null}
}
function Ss_select(){
  var active=Ss_owner(c);if(active)return active;
  var previous=Ss_source&&Ss_owner(Ss_source.route);
  if(previous&&previous.doc===Ss_source.doc)return previous;
  for(var index=0;index<Ss_routes.length;index++){var owner=Ss_owner(Ss_routes[index]);if(owner)return owner}
  return null;
}
function Ss_view(owner){
  try{
    var api=owner.api,state=typeof api.getState==="function"?api.getState():"hidden";
    if(["hidden","new_patient","saved","dirty","saving","error"].indexOf(state)===-1)state="hidden";
    var chip=owner.doc.getElementById("vildaPatientChip"),title=typeof api._buildTitleAttr==="function"?api._buildTitleAttr(state):chip&&chip.getAttribute("title")||"";
    var snapshot={getState:function(){return state}};
    ["getLastSavedAtISO","getLastSnapshotCount","getLastPatientName","getReferenceFingerprint"].forEach(function(method){
      if(typeof api[method]!=="function")return;var value=api[method]();snapshot[method]=function(){return value};
    });
    if(typeof api._relativeTime==="function")snapshot._relativeTime=api._relativeTime.bind(api);
    snapshot._buildTitleAttr=function(){return title};
    return {state:state,title:title,api:snapshot};
  }catch{return null}
}
function Ss_mirror(view){
  var chip=o.getElementById("vildaPatientChip");if(!chip||!view)return;
  var classes=(chip.className||"").split(/\s+/).filter(function(value){return value&&value.indexOf("vilda-save-state--")!==0});
  classes.push("vilda-save-state--"+view.state);var next=classes.join(" ");
  if(chip.className!==next)chip.className=next;
  if(view.title){if(chip.getAttribute("title")!==view.title)chip.setAttribute("title",view.title)}else chip.removeAttribute("title");
}
function Ss_unbind(route){
  var previous=Ss_bound[route];
  if(!previous)return;
  if(previous.observer)previous.observer.disconnect();
  previous.cleanup.forEach(function(remove){remove()});
  delete Ss_bound[route];
}
// Rapid intake clears Start programmatically. A hidden copy of the main
// form (even one still loading) could otherwise republish the old patient
// on its next activation: restoring an empty session leaves DOM values intact.
function Ss_afterRapidClear(win){
  if(c!=="start"||!Sw_source(win)||Ss_patientId())return;
  Sc_sync(true,null);
  Ss_routes.forEach(Sc_discard);
  Ss_invalidate();
  Sp_invalidate();
  Sm_dirty();
}
function Ss_bind(){
  if(!Ss_hostBound&&typeof a.addEventListener==="function"){
    Ss_hostBound=true;
    a.addEventListener("storage",function(event){
      if(event&&(!event.key||event.key==="vildaCurrentPatientId"||event.key==="vilda-vault-session-v2"))Sc_token();
      if(event&&["vildaCurrentPatientId","vilda-save-ref-v1","vilda-vault-session-v2"].indexOf(event.key)!==-1)Ss_refresh(true);
    });
  }
  Ss_routes.forEach(function(route){
    var entry=l[route],frame=entry&&entry.frame;if(!frame||!entry.loaded)return;
    try{
      var win=frame.contentWindow,doc=frame.contentDocument,previous=Ss_bound[route];
      if(!win||!doc||win.document!==doc||previous&&previous.doc===doc)return;
      Ss_unbind(route);
      var binding={doc:doc,observer:null,cleanup:[]};Ss_bound[route]=binding;
      function listen(target,type,callback){
        if(!target||typeof target.addEventListener!=="function")return;
        target.addEventListener(type,callback);binding.cleanup.push(function(){target.removeEventListener(type,callback)});
      }
      var refresh=function(){Ss_refresh(true)},clear=function(){Ss_invalidate()};
      ["vilda:patient-loaded","vilda:persist-restored","vilda:main-session-restored","vilda:auth-boot-settled","vilda:dob-restored"].forEach(function(type){listen(doc,type,refresh)});
      listen(doc,"vilda:intake-restore-readiness",function(){Ss_refresh(false)});
      listen(win,"vilda:user-state-cleared",clear);listen(doc,"vilda:user-state-cleared",clear);
      var chip=doc.getElementById("vildaPatientChip");
      if(chip&&typeof a.MutationObserver==="function"){
        binding.observer=new a.MutationObserver(function(){Ss_refresh(false)});
        binding.observer.observe(chip,{attributes:true,attributeFilter:["class","title"]});
      }
    }catch{}
  });
}
function Ss_refresh(reconcile){
  Ss_syncPatient();Ss_bind();
  if(!Ss_sessionAvailable()){Ss_invalidate();return}
  var owner=Ss_select();
  if(owner){
    if(reconcile&&typeof owner.api.reconcileFromSharedReference==="function")owner.api.reconcileFromSharedReference();
    if(!Ss_owner(owner.route))return;
    var view=Ss_view(owner);if(!view)return;
    Ss_source=owner;Ss_cache={patientId:Ss_patient,view:view};Ss_mirror(view);return;
  }
  // Odtwarzanie tego samego pacjenta chwilowo blokuje wszystkie źródła.
  // Zachowaj wyłącznie ostatni odczyt, bez wywoływania metod niegotowej ramki.
  if(Ss_cache&&Ss_cache.patientId===Ss_patient)Ss_mirror(Ss_cache.view);
}
function Dt(){
  Ss_syncPatient();if(!Ss_sessionAvailable()){Ss_invalidate();return null}
  var owner=Ss_select();return owner?owner.api:Ss_cache&&Ss_cache.patientId===Ss_patient?Ss_cache.view.api:null;
}
function ct(){Ss_refresh(false)}function ut(){Ss_refresh(true)}/* P-DOKUMENTY-PACJENTA: the menu owns no patient snapshot. Only the active,
   ready Start/DocPro controller may open a document dialog in the shell. */
var Dpd_epoch=0,Dpd_document=null;
function Dpd_source(){
  if(c!=="start"&&c!=="docpro")return null;
  var entry=l[c],frame=entry&&entry.frame;
  if(!entry||!entry.loaded||entry.stale||!frame||frame.hidden||frame.isConnected===false)return null;
  try{
    var win=frame.contentWindow,doc=frame.contentDocument;
    if(!win||!doc||win.document!==doc||Gp5_obcy(win))return null;
    var expected=new a.URL(d[c].src,a.location.href).pathname;
    if(win.location.pathname!==expected)return null;
    return {route:c,entry:entry,frame:frame,win:win,doc:doc,generation:entry.navigationGeneration,epoch:Dpd_epoch};
  }catch{return null}
}
function Dpd_current(owner){
  var current=Dpd_source();
  return !!(owner&&current&&owner.route===current.route&&owner.entry===current.entry&&
    owner.frame===current.frame&&owner.win===current.win&&owner.doc===current.doc&&
    owner.generation===current.generation&&owner.epoch===current.epoch);
}
function Dpd_isSourceCurrent(win){var current=Dpd_source();return !!(current&&current.win===win)}
function Dpd_state(owner){
  if(c!=="start"&&c!=="docpro")return {disabled:true,reason:"Dokumenty pacjenta są dostępne na stronie Start i DocPro.",busy:false};
  var api=owner&&owner.win.VildaPatientDocuments;
  if(api&&typeof api.getState==="function")try{return api.getState()}catch{}
  return {disabled:true,reason:"Trwa przygotowywanie dokumentów pacjenta.",busy:false};
}
// Documents must be built by a live, visible form. From a tool the same
// click first brings back the identified chart, then opens the native dialog.
// No document contents are read or retained by the shell.
function Dpd_returnTarget(){
  try{
    if(!Sm_onTool()||Sm_saving||!Sn_hasHomeNavigation())return null;
    const active=Gp_w(c),home=Gp_w("start"),id=Ss_patientId(),host=Sp_account(a);
    if(!id||!active||!home||!host||!l[c]?.loaded||!Sw_source(active)||
      !Sn_patientSourceAccount(active,c,host)()||Sm_overlayOpen(active)||
      active.ClcrVisitSave?.hasUnsavedMeasurement?.()||active.VildaAuthUI?.isBootReady?.()===false||
      home.VildaHomeGabinet?.isRapidIntake?.()||Sn_startFormOpen())return null;
    const header=Sn_headerPatient();
    if(!header||header.parked||header.busy||header.patientId!==id)return null;
    const back=header.mode==="browse"?Sn_captureCardReturn():Sn_captureVisitReturn();
    return back?.visitId===header.visitId&&back?.patientId===id&&back.isCurrent()?back:null;
  }catch{return null}
}
async function Dpd_returnAndOpen(button,target){
  const host=Sp_account(a),context=Sc_token(),home=Gp_w("start"),doc=home?.document;
  if(!host||!doc)return;
  try{
    if(!await target.open())return;
    const owner=Dpd_source();
    if(!owner||owner.doc!==doc)return;
    const current=()=>{
      const card=Sn_headerPatient();
      return Dpd_current(owner)&&Sp_sameAccount(a,host)&&context===Sc_token()&&
        Ss_patientId()===target.patientId&&card?.patientId===target.patientId&&card.visitId===target.visitId;
    };
    // A restore can outlive the return. Wait only for this exact form.
    const deadline=Date.now()+5000;
    while(current()&&owner.win.VildaPatientDocuments?.getReadinessPhase?.()==="preparing"&&Date.now()<deadline)
      await new Promise(resolve=>{a.setTimeout(resolve,80)});
    if(!current())return;
    const state=Dpd_state(owner);
    if(state.disabled||state.busy||Sm_onTool()){Sn_homeNotice(state.reason||"Sprawdź dane w otwartej karcie.");return}
    Dpd_open(button);
  }catch{Sn_homeNotice("Nie udało się otworzyć dokumentów. Sprawdź kartę pacjenta.")}
}
function Dpd_mirror(){
  var button=o.getElementById("patientDocumentsBtnSidebar");if(!button)return;
  var state=Dpd_returnTarget()?{}:Dpd_state(Dpd_source()),disabled=!!(state.disabled||state.busy);
  if(disabled)button.setAttribute("aria-disabled","true");else button.removeAttribute("aria-disabled");
  button.removeAttribute("disabled");
  if(state.busy)button.setAttribute("aria-busy","true");else button.removeAttribute("aria-busy");
  if(disabled&&state.reason){button.setAttribute("data-tip",state.reason);button.setAttribute("title",state.reason)}
  else{button.removeAttribute("data-tip");button.removeAttribute("title")}
  if(a.VildaChrome&&typeof a.VildaChrome.refreshPatientDocumentsAction==="function")a.VildaChrome.refreshPatientDocumentsAction();
}
function Dpd_tip(button,reason){
  try{if(a.VildaChrome&&typeof a.VildaChrome.showTip==="function")a.VildaChrome.showTip(button,reason)}catch{}
}
function Dpd_open(button){
  const target=Dpd_returnTarget();
  if(target){void Dpd_returnAndOpen(button,target);return}
  var opener=button._vildaDocumentsOpener||button,owner=Dpd_source(),state=Dpd_state(owner);
  Dpd_mirror();
  if(!owner||state.disabled||state.busy){Dpd_tip(opener,state.reason||"Dokumenty pacjenta są teraz niedostępne.");return}
  var api=owner.win.VildaPatientDocuments;if(!api||typeof api.open!=="function")return;
  const patient=Ss_patientId(),host=patient&&Sp_account(a),source=patient&&Sp_account(owner.win);
  var isCurrent=function(){
    return Dpd_current(owner)&&patient===Ss_patientId()&&(!patient||
      host&&host.userId===source?.userId&&Sp_sameAccount(a,host)&&Sp_sameAccount(owner.win,source));
  };
  if(!isCurrent()){Dpd_tip(opener,"Sprawdź otwartą kartę pacjenta i spróbuj ponownie.");return}
  try{Promise.resolve(api.open({opener:opener,hostDocument:o,isCurrent:isCurrent})).catch(function(){
    if(isCurrent())Dpd_tip(opener,"Nie udało się otworzyć dokumentów pacjenta. Spróbuj ponownie.");
  }).finally(Dpd_mirror)}catch{if(isCurrent())Dpd_tip(opener,"Nie udało się otworzyć dokumentów pacjenta. Spróbuj ponownie.")}
}
function Dpd_connect(){
  if(Dpd_document)Dpd_document.removeEventListener("vilda:patient-documents-state",Dpd_mirror);
  var owner=Dpd_source();Dpd_document=owner&&owner.doc;
  if(Dpd_document)Dpd_document.addEventListener("vilda:patient-documents-state",Dpd_mirror);
  Dpd_mirror();
}
function Dpd_invalidate(){
  Dpd_epoch+=1;
  try{o.dispatchEvent(new a.CustomEvent("vilda:patient-documents-owner-change"))}catch{}
}
/* Sidebar handoff is presentation only. Native actions still resolve their
   active owner at the instant of invocation; this object contains no payload,
   action/controller or permission. An explicit load is a new visit even when
   its PID is unchanged. Ordinary session restoration does not advance that
   shared load sequence, so it can finish without painting "Brak danych". */
var Sp_view=null,Sp_navigation=0,Sp_boundary=0;
// The notification is origin-wide, but only the publishing tab loaded a
// different form. Keep this tab's generation in RAM. A queued own event still
// counts if another tab has already replaced the shared notification.
var Sp_loadStamp=null;
function Sp_loadSequence(event){
  try{
    if(event&&event.storageArea!==a.localStorage){Sp_loadStamp=null;return null}
    const raw=event?event.newValue:a.localStorage.getItem("vilda:sharedLoadSeq");
    const notice=a.VildaPersistence?.sessionLoadNotice?.(raw);
    // Older runtimes and standalone iOS can share the actual working data.
    if(!notice){
      if(a.VildaPersistence?.sessionLoadNotice?.()){Sp_loadStamp=null;return null}
      if(!Sp_loadStamp||Sp_loadStamp.raw!==raw)Sp_loadStamp={raw};
      return Sp_loadStamp;
    }
    const {tab,counter,foreign}=notice;
    if(Sp_loadStamp?.tab!==tab||(!counter&&(event||Sp_loadStamp.counter)))Sp_loadStamp={tab,counter:0};
    if(!foreign&&(counter>Sp_loadStamp.counter||(!event&&counter!==Sp_loadStamp.counter)))Sp_loadStamp={tab,counter};
    return Sp_loadStamp;
  }catch{Sp_loadStamp=null;return null}
}
a.addEventListener?.("storage",function(event){
  if(event.key==="vilda:sharedLoadSeq")Sp_loadSequence(event);
  else if(!event.key||(event.key==="vildaTabIdV1"&&event.newValue!==Sp_loadStamp?.tab))Sp_loadStamp=null;
});
function Sp_sessionUnavailable(win){
  var auth=win.VildaAuthUI,session=win.VildaSession;
  return win.VildaGuestMode===true||auth&&typeof auth.isGuestMode==="function"&&auth.isGuestMode()||
    session&&typeof session.isGuestMode==="function"&&session.isGuestMode()||
    auth&&typeof auth.isLoggedIn==="function"&&!auth.isLoggedIn()||
    session&&typeof session.isLoggedIn==="function"&&!session.isLoggedIn();
}
function Sp_account(win){
  try{
    var vault=win.VildaVault,user=vault&&typeof vault.getCurrentUser==="function"&&vault.getCurrentUser();
    if(!vault||typeof vault.isUnlocked!=="function"||!vault.isUnlocked()||Sp_sessionUnavailable(win)||!user||!user.userId||
      typeof vault.captureSyncOperationSession!=="function"||typeof vault.assertSyncOperationSession!=="function")return null;
    var token=vault.captureSyncOperationSession();vault.assertSyncOperationSession(token);
    return {vault:vault,userId:user.userId,token:token};
  }catch{return null}
}
function Sp_sameAccount(win,scope){
  try{
    var vault=win.VildaVault,user=vault&&typeof vault.getCurrentUser==="function"&&vault.getCurrentUser();
    if(!scope||vault!==scope.vault||!vault.isUnlocked()||Sp_sessionUnavailable(win)||!user||user.userId!==scope.userId)return false;
    vault.assertSyncOperationSession(scope.token);return true;
  }catch{return false}
}
function Sp_sourceCurrent(view){
  try{
    var source=view.source,entry=l[source.route],frame=entry&&entry.frame,panel=source.win.VildaPanelPacjent;
    return view.navigation===Sp_navigation&&view.route===c&&view.boundary===Sp_boundary&&view.patient===Ss_patientId()&&
      view.loadSequence===Sp_loadSequence()&&Sp_sameAccount(a,view.host)&&Sp_sameAccount(source.win,view.account)&&
      !!(entry&&entry.loaded&&!entry.stale&&frame===source.frame&&frame.isConnected!==false&&
      frame.contentWindow===source.win&&frame.contentDocument===source.doc&&source.win.document===source.doc)&&
      !(panel&&typeof panel.nieaktualny==="function"&&panel.nieaktualny());
  }catch{return false}
}
function Sp_restoreReload(route,entry){
  var view=Sp_view,target=view&&view.target;
  if(!view||route!==c||!target||target.entry!==entry||target.frame!==entry.frame||!Sp_sourceCurrent(view))return;
  // Only Gp5_przeladuj owns this one retirement and the following load. The
  // retired document is never used as the destination's account or form.
  view.target={entry:entry,frame:entry.frame,generation:entry.navigationGeneration+2,
    retired:entry.frame.contentDocument,reloading:true,doc:null,account:null};
}
function Sp_retire(){
  // refreshMenuActions redraws the status and age only. Retiring a borrowed
  // name must also repaint both menus and their accessible labels.
  const refreshName=!!Sp_view?.returnLabel;
  Sp_view=null;
  if(refreshName)Promise.resolve().then(function(){a.VildaChrome?.refreshPatientChip?.()});
  return null;
}
function Sp_current(){
  var view=Sp_view;if(!view)return null;
  try{
    var target=view.target;
    if(!Sp_sourceCurrent(view)||!target||l[c]!==target.entry||target.entry.frame!==target.frame||target.frame.isConnected===false||target.entry.stale||
      target.entry.navigationGeneration>target.generation||target.doc&&target.frame.contentDocument!==target.doc)return Sp_retire();
    if(target.reloading){
      var generation=target.entry.navigationGeneration;
      if(generation===target.generation-2&&target.frame.contentDocument===target.retired||
        generation===target.generation-1&&!target.entry.loaded)return view;
      if(generation!==target.generation||!target.entry.loaded||target.frame.contentDocument===target.retired)return Sp_retire();
      target.reloading=false;target.doc=target.frame.contentDocument;
    }
    var targetWin=target.frame.contentWindow,targetVault=targetWin&&targetWin.VildaVault;
    var targetUser=targetVault&&typeof targetVault.getCurrentUser==="function"&&targetVault.getCurrentUser();
    var targetAuth=targetWin&&targetWin.VildaAuthUI,targetSession=targetWin&&targetWin.VildaSession;
    var targetBootPending=!!(targetAuth&&typeof targetAuth.isBootReady==="function"&&!targetAuth.isBootReady());
    var targetGuest=targetWin&&targetWin.VildaGuestMode===true||targetAuth&&typeof targetAuth.isGuestMode==="function"&&targetAuth.isGuestMode()||
      targetSession&&typeof targetSession.isGuestMode==="function"&&targetSession.isGuestMode();
    if(Gp5_obcy(targetWin)||targetGuest||targetUser&&targetUser.userId&&
      (targetUser.userId!==view.host.userId||!targetBootPending&&(Sp_sessionUnavailable(targetWin)||!targetVault.isUnlocked()))||
      target.account&&!Sp_sameAccount(targetWin,target.account))return Sp_retire();
    // Bootstrap may establish/replace its key before AuthUI publishes ready.
    // Bind only that settled key; foreign accounts/guest mode reject above even
    // during bootstrap. After binding, replacement or lock always invalidates.
    if(!target.account&&!targetBootPending)target.account=Sp_account(targetWin);
    if(!target.doc&&target.entry.loaded)target.doc=target.frame.contentDocument;
  }catch{return Sp_retire()}
  return Sp_view;
}

function Sp_invalidate(){
  Sp_boundary+=1;Sp_retire();
  // Complete the current native operation first; this is a paint batch, not a
  // timeout that delays Dirty, Clear, account or explicit-load boundaries.
  Promise.resolve().then(function(){if(a.VildaChrome&&typeof a.VildaChrome.refreshMenuActions==="function")a.VildaChrome.refreshMenuActions()});
}
function Sp_sourceStatus(doc){
  var view=Sp_current();if(!view||view.source.doc!==doc)return;
  try{
    var api=view.source.win.VildaSaveStatusIndicator,state=api&&api.getState();
    // An empty form lends only Clear's appearance, never a later patient status.
    if(view.clearOnly){if(state!=="hidden")Sp_invalidate();return}
    var settled=!!(api&&typeof api.isReadyForSharedReference==="function"&&api.isReadyForSharedReference());
    if(view.confirmedSave&&!settled&&state!=="saving"&&state!=="error")return;
    if(state===view.nativeState&&!(view.confirmedSave&&settled))return;
    if(["saved","dirty","new_patient","saving","error"].indexOf(state)===-1){Sp_invalidate();return}
    view.confirmedSave=!!(view.confirmedSave&&!settled&&state!=="error");
    view.nativeState=state;view.state=state;
    view.title=typeof api._buildTitleAttr==="function"?api._buildTitleAttr(state):"";
    if(a.VildaChrome&&typeof a.VildaChrome.refreshMenuActions==="function")a.VildaChrome.refreshMenuActions();
  }catch{Sp_invalidate()}
}
function Sp_patientLoaded(doc,event){
  var view=Sp_current(),detail=event&&event.detail;
  try{
    var api=view&&view.source.win.VildaDataImportExport;
    if(view&&view.source.doc===doc&&detail&&detail.source==="save"&&detail.referenceVerified===true&&detail.patientId===view.patient&&
      api&&typeof api.getCommittedSaveWitness==="function"){
      var witness=api.getCommittedSaveWitness({patientId:detail.patientId,snapshotId:detail.snapshotId,applySequence:detail.applySequence});
      if(witness&&witness.patientId===view.patient&&witness.sourcePatientId===view.patient){view.confirmedSave=true;Sp_sourceStatus(doc);return}
    }
  }catch{}
  Sp_invalidate();
}
function Sp_bindStatusChip(entry,doc){
  var binding=entry.sidebarStatusBinding;
  if(!binding||binding.doc!==doc)return;
  var chip=typeof doc.getElementById==="function"&&doc.getElementById("vildaPatientChip");
  if(binding.chip===chip)return;
  if(binding.observer)binding.observer.disconnect();
  binding.chip=chip;binding.observer=null;
  if(chip&&typeof a.MutationObserver==="function"){
    binding.observer=new a.MutationObserver(function(){Sp_sourceStatus(doc)});
    binding.observer.observe(chip,{attributes:true,attributeFilter:["class","title"]});
  }
}
function Sp_bind(entry){
  var doc=entry&&entry.frame&&entry.frame.contentDocument;if(!doc)return;
  // Sp_target can see the document before lazy Chrome mounts its status chip.
  // The ordinary frame-load retry must still bind that later node, and detach
  // a replaced chip, without registering the document's listeners twice.
  if(entry.sidebarDocument===doc){Sp_bindStatusChip(entry,doc);return}
  if(entry.sidebarCleanup)entry.sidebarCleanup.forEach(function(remove){remove()});
  entry.sidebarDocument=doc;entry.sidebarCleanup=[];
  var binding=entry.sidebarStatusBinding={doc:doc,chip:null,observer:null};
  entry.sidebarCleanup.push(function(){if(binding.observer)binding.observer.disconnect()});
  function listen(target,type,callback,capture){
    target.addEventListener(type,callback,!!capture);
    entry.sidebarCleanup.push(function(){target.removeEventListener(type,callback,!!capture)});
  }
  function forgetDocpro(){Su_savedViews.delete(doc)}
  function invalidateForm(){forgetDocpro();Sp_invalidate()}
  listen(doc,"vilda:session-changed",function(){
    // Closing a card also announces a session change on the same account.
    var saved=Su_savedViews.get(doc);
    if(saved&&(!Sp_sameAccount(a,saved.host)||!Sp_sameAccount(doc.defaultView,saved.account)))forgetDocpro();
  });
  listen(entry.frame.contentWindow,"pagehide",forgetDocpro);
  ["vilda:state-restored","vilda:json-imported","vilda:load-choice-applied","vilda:user-state-cleared"].forEach(function(type){listen(doc,type,invalidateForm)});
  listen(doc,"vilda:guest-mode-changed",function(event){
    // Successful auth bootstrap also announces guest:false. It is readiness,
    // not a new visit; the live account/key fences still apply on the refresh.
    if(!event.detail||event.detail.guest!==false)invalidateForm();
    else if(a.VildaChrome&&typeof a.VildaChrome.refreshMenuActions==="function")a.VildaChrome.refreshMenuActions();
  });
  listen(doc,"vilda:patient-loaded",function(event){forgetDocpro();Sp_patientLoaded(doc,event)});
  ["vilda:patient-profile-changed","vilda:sync-merged"].forEach(function(type){
    listen(doc,type,function(){if(Sp_view?.returnLabel)Sp_invalidate()});
  });
  listen(entry.frame.contentWindow,"vilda:user-state-cleared",invalidateForm);
  ["input","change"].forEach(function(type){listen(doc,type,function(event){if(event.isTrusted)invalidateForm()},true)});
  listen(doc,"vilda:puberty-assessment-changed",function(event){if(event.detail&&event.detail.reason==="edit")invalidateForm()});
  Sp_bindStatusChip(entry,doc);
}

function Sp_enabled(button){return !!(button&&!button.disabled&&!button.hasAttribute("disabled")&&button.getAttribute("aria-disabled")!=="true")}
function Sp_saveHandoff(view,win,api){
  if(!view||!view.savingHandoff)return false;
  try{
    var source=view.source.win,sourceApi=source.VildaSaveStatusIndicator,sourceData=source.VildaDataImportExport,data=win&&win.VildaDataImportExport;
    // A new operation in the actual destination owns its native status.
    if(win!==source&&data&&typeof data.isSaveUserDataPending==="function"&&data.isSaveUserDataPending()){
      view.savingHandoff=false;view.statusRetired=true;return false;
    }
    var state=sourceApi&&sourceApi.getState();
    if(sourceData&&typeof sourceData.isSaveUserDataPending==="function"&&sourceData.isSaveUserDataPending()||
      state==="saving"||state==="error"||view.confirmedSave)return true;
    if(sourceApi&&typeof sourceApi.isReadyForSharedReference==="function"&&!sourceApi.isReadyForSharedReference())return true;
    // Target readiness alone can still compare the edited form with the old
    // pre-save reference. Wait only for adoption of the source's exact ref;
    // then expose the target's actual state, including a genuine Dirty result.
    // These getters are compared transiently; the view retains no patient data.
    if(sourceApi&&typeof sourceApi.getReferenceFingerprint==="function"&&
      (!api||typeof api.getReferenceFingerprint!=="function"||sourceApi.getReferenceFingerprint()!==api.getReferenceFingerprint()))return true;
  }catch{}
  view.savingHandoff=false;return false;
}
// The live save decision is available only while DocPro owns the visit.
// Remember a saved, read-only view for this document alone. The sidebar's
// carried label is never evidence that a hidden form is safe to remove.
var Su_savedViews=new WeakMap();
function Su_idlePane(win,patient){
  var data=win.VildaDataImportExport,doc=win.document;
  return !!patient&&win._vildaCurrentPatientId===patient&&win.VildaPanelPacjent.wlasciciel()===patient&&
    doc.readyState==="complete"&&
    !win.__vildaPersistRestoring&&!win.__vildaLustroWpis&&!win.VildaDobAge?.restorePending?.()&&
    !data.isCurrentAnonymousFile()&&!data.isMainSessionRestorePending()&&!data.isSaveUserDataPending()&&
    !data.hasRejectedSaveRetry()&&!data.hasUnconfirmedMainSessionWrite()&&
    !doc.querySelector('dialog[open],.vilda-edit2,[data-pne-dirty="1"],.vilda-patient-note-editor-overlay');
}
function Su_idleDocpro(win,patient){
  return Su_idlePane(win,patient)&&win.VildaDocproVisitGuard.isReadOnly()===true&&
    win.VildaDocproStatePersistence.isReady()===true&&!win.VildaDocproStatePersistence.isRestoring();
}
function Su_docproHistory(win){
  // The editable histories also have rows that are not mounted as fields.
  return JSON.stringify([win.advancedGrowthData?.measurements,
    win.ghTherapyPoints,win.obesityTherapyPoints,win.bisphosTherapyPoints]);
}
function Su_formValues(doc){
  return Array.from(doc.querySelectorAll(".main-content input,.main-content textarea,.main-content select,#ghZWierszaPanel input,#ghZWierszaPanel select"),
    function(field){return {field:field,value:field.value,checked:field.checked,index:field.selectedIndex}});
}
function Su_fieldChanged(old,current){
  if(old.field!==current.field)return true;
  // PRO initialization can change the results display preference in the background.
  if(old.checked!==current.checked&&current.field.id!=="resultsModeToggle")return true;
  if(old.value===current.value&&old.index===current.index)return false;
  // Switching patients resets these two unselected lists to their HTML
  // defaults. A real user edit already revoked the saved view in Sp_bind.
  return !(old.index===-1&&old.value===""&&current.index===0&&
    (current.field.id==="bisphosIndication"&&current.value==="oi"||
     current.field.id==="bisphosDoseNumber"&&current.value==="first"));
}
function Su_rememberDocpro(entry,win,host,account,patient){
  try{
    var doc=win.document;
    if(doc.documentElement.dataset.docproVisitMode!=="browse"||!Su_idleDocpro(win,patient))return;
    var reference=win.VildaSaveStatusIndicator.getReferenceFingerprint();
    var sequence=win.VildaDataImportExport.getApplyLoadedDataSequence();
    if(!reference||!Number.isSafeInteger(sequence))return;
    Su_savedViews.set(doc,{host:host,account:account,patient:patient,generation:entry.navigationGeneration,
      reference:reference,sequence:sequence,history:Su_docproHistory(win),values:Su_formValues(doc)});
  }catch{ /* Missing proof keeps the normal update veto. */ }
}
function Su_unchangedDocpro(entry,win,doc){
  var saved=Su_savedViews.get(doc);
  if(!saved||entry.navigationGeneration!==saved.generation||
    !Sp_sameAccount(a,saved.host)||!Sp_sameAccount(win,saved.account)||!Su_idleDocpro(win,saved.patient)||
    win.VildaDataImportExport.getApplyLoadedDataSequence()!==saved.sequence||
    win.VildaSaveStatusIndicator.getReferenceFingerprint()!==saved.reference||Su_docproHistory(win)!==saved.history)return false;
  var current=Su_formValues(doc);
  return current.length===saved.values.length&&current.every(function(value,index){
    return !Su_fieldChanged(saved.values[index],value);
  });
}
function Su_discardSavedPane(frame){
  try{
    var route=l.klirens?.frame===frame?"klirens":"docpro",entry=l[route];
    if(!entry||entry.frame!==frame||!entry.loaded||entry.stale||!frame.hidden||!frame.isConnected||c===route||
      a.sessionStorage.getItem("vildaCurrentPatientId")!==null)return false;
    var win=frame.contentWindow,doc=frame.contentDocument;
    // P-WYSLANIE-POTWIERDZONE: only this pane can still send what it has saved.
    if(win.VildaSession?.hasUnsentChanges?.()===true)return false;
    if(win.document!==doc||win.VildaPanelPacjent.isPatientOwnershipStale()!==true||
      win.VildaSaveStatusIndicator.getState()!=="saved")return false;
    if(entry.wasActive===false){
      // An idle preload can inherit A before the user switches to B. It
      // never had an interactive form or the shell's session write authority.
      var host=Sp_account(a),account=Sp_account(win);
      if(!host||!account||host.userId!==account.userId||doc!==entry.loadedDocument||
        !Su_idlePane(win,win._vildaCurrentPatientId))return false;
      if(route==="klirens"){
        if(win.ClcrVisitSave.hasUnsavedMeasurement()!==false)return false;
      }else if(!win.VildaDocproStatePersistence.isReady()||win.VildaDocproStatePersistence.isRestoring())return false;
    }else if(route!=="docpro"||!Su_unchangedDocpro(entry,win,doc))return false;
    // Fence pagehide writes before detaching, as on a normal stale-pane reload.
    if(win.VildaPanelPacjent.utrwal()!==true)return false;
    Su_savedViews.delete(doc);
    Sc_discard(route);
    return !frame.isConnected;
  }catch{return false}
}
function Sp_begin(route){
  var previous=Sp_current(),next=null,settled=false,entry=l[c],frame=entry&&entry.frame;
  try{
    if(c==="docpro"&&frame)Su_savedViews.delete(frame.contentDocument);
    if(entry&&entry.loaded&&!entry.stale&&frame&&!frame.hidden){
      Sp_bind(entry);
      var win=frame.contentWindow,doc=frame.contentDocument,api=win&&win.VildaSaveStatusIndicator;
      var host=Sp_account(a),account=Sp_account(win),sequence=Sp_loadSequence(),boundary=Sp_boundary;
      var decision=api&&typeof api.getCurrentDecision==="function"&&api.getCurrentDecision();
      var nativeState=api&&typeof api.getState==="function"?api.getState():decision&&decision.state;
      var data=win.VildaDataImportExport;
      // A real pending save deliberately makes the live comparison unready.
      // DIX proves that this operation still belongs to this exact source;
      // capturing its Saving label never grants access to any native action.
      var pendingSave=nativeState==="saving"&&data&&typeof data.isSaveUserDataPending==="function"&&data.isSaveUserDataPending()===true;
      var continuingSave=Sp_saveHandoff(previous,win,api);
      settled=!!(decision&&decision.ready)&&!continuingSave;
      var readyDecision=settled&&typeof api.isCurrentDecisionOwner==="function"&&api.isCurrentDecisionOwner(decision.scope)&&
        ["saved","dirty","new_patient","hidden"].indexOf(decision.state)!==-1;
      if(!continuingSave&&host&&account&&host.userId===account.userId&&sequence!==null&&(readyDecision||pendingSave)&&
        boundary===Sp_boundary&&sequence===Sp_loadSequence()&&win.document===doc&&!Gp5_obcy(win)){
        if(c==="docpro"&&readyDecision&&decision.state==="saved"&&nativeState==="saved")
          Su_rememberDocpro(entry,win,host,account,Ss_patientId());
        // A verified empty form still has a native Clear action. Preserve only
        // its paint across restore; Save, Documents and status stay native.
        var clearOnly=readyDecision&&decision.state==="hidden";
        var documents=!clearOnly&&win.VildaPatientDocuments,state=documents&&typeof documents.getState==="function"&&documents.getState();
        var visibleState=pendingSave?"saving":nativeState==="error"?"error":decision.state;
        // P-FORMULARZ-BEZ-KARTY: a passive route keeps saying "Bez karty" for this form; only the name travels.
        var unboundForm=!clearOnly&&visibleState==="new_patient"&&typeof api.getUnboundForm==="function"?api.getUnboundForm(visibleState):null;
        next={source:{route:c,frame:frame,win:win,doc:doc},host:host,account:account,patient:Ss_patientId(),
          boundary:boundary,loadSequence:sequence,state:visibleState,nativeState:nativeState,savingHandoff:!!pendingSave,clearOnly:clearOnly,
          title:!clearOnly&&typeof api._buildTitleAttr==="function"?api._buildTitleAttr(visibleState):"",
          unbound:unboundForm?Object.freeze({name:typeof unboundForm.name==="string"?unboundForm.name:""}):null,
          save:!clearOnly&&Sp_enabled(doc.getElementById("saveDataBtnSidebar")),documents:!!(state&&!state.disabled&&!state.busy),
          clear:Sp_enabled(o.querySelector('[data-menu-clear]'))||clearOnly&&Sp_rapidPaint===route};
      }
    }
  }catch{}
  Sp_navigation+=1;Sp_view=next||(!settled&&previous)||null;
  if(Sp_view){
    Sp_view.navigation=Sp_navigation;Sp_view.route=route;
    // A rapid second navigation may inherit a status, never a patient's label.
    Sp_view.returnLabel=next&&c==="docpro"&&route==="start"?Sm_captureReturnLabel(next):null;
  }
}
function Sp_target(entry){
  if(!Sp_view||Sp_view.route!==c)return;
  Sp_view.target={entry:entry,frame:entry.frame,generation:entry.navigationGeneration+(entry.loaded?0:1),doc:entry.loaded?entry.frame.contentDocument:null};
  Sp_bind(entry);
}
function Sp_presentation(){
  var entry=l[c];if(entry)Sp_bind(entry);
  var view=Sp_current();if(!view)return null;
  var clinical=c==="start"||c==="docpro"||c==="klirens",form=c==="start"||c==="docpro",ready=false,documentsPending=false,clearPending=false,savingHandoff=false,state=view.state,title=view.title;
  try{
    var frame=entry&&entry.frame,win=frame&&frame.contentWindow,api=win&&win.VildaSaveStatusIndicator;
    ready=!!(entry&&entry.loaded&&!entry.stale&&frame&&!frame.hidden&&frame.contentDocument===win.document&&!Gp5_obcy(win)&&
      api&&typeof api.isReadyForSharedReference==="function"&&api.isReadyForSharedReference());
    // P-PRO-HISTORY: after a plan change this form is not loading. Its own actions answer.
    if(clinical&&!ready&&entry?.loaded&&!entry.stale&&frame&&!frame.hidden&&frame.contentDocument===win.document&&
      win.VildaPersistence?.isGrowthSessionBlocked?.()===true&&api?.getCurrentDecision?.()?.planConflict)return Sp_retire();
    // The clinical save reference can settle one paint before Start's Analysis
    // form returns from its explicit loading screen. Keep Clear's presentation
    // until that screen finishes. Its native action still checks the live form.
    clearPending=clinical&&(!ready||c==="start"&&win.document.querySelector('[data-vhome-screen="loading"]'));
    var documents=win&&win.VildaPatientDocuments;
    documentsPending=!view.clearOnly&&form&&(!ready||!documents||typeof documents.getReadinessPhase==="function"&&documents.getReadinessPhase()==="preparing");
    savingHandoff=Sp_saveHandoff(view,win,api);
    if(clinical&&savingHandoff&&state==="saved"){
      // Source Saved cannot acknowledge a clinical target that has not yet
      // adopted that reference. Passive routes may display the source outcome.
      state="saving";title="";
      var sourceApi=view.source.win.VildaSaveStatusIndicator;
      if(sourceApi&&typeof sourceApi._buildTitleAttr==="function")title=sourceApi._buildTitleAttr(state);
    }
  }catch{}
  if(view.clearOnly)return clearPending?{state:null,title:"",save:null,documents:null,clear:view.clear}:null;
  var result={state:!view.statusRetired&&(!clinical||!ready||savingHandoff)?state:null,title:title,
    save:form&&!ready?view.save:null,documents:documentsPending?view.documents:null,clear:clearPending?view.clear:null};
  if(result.state==="new_patient"&&view.unbound)result.unbound=view.unbound;
  if(result.state==="saved"){
    try{result.savedVisit=view.source.win.VildaSaveStatusIndicator?.getSavedVisitPresentation?.()}catch{}
    if(Sp_current()!==view)return null;
  }
  return result;
}
/* Menu actions follow the visible, ready form. Other panels can only request
   submission of a specific visit prepared while its editor was visible. */
var T=null,R=["saveDataBtnSidebar","addVisitNoteBtnSidebar","patientDocumentsBtnSidebar"];
// DocPro owns its edited controls. The hidden Start pane owns the explicitly
// opened encounter. Neither a shared patient ID nor session storage grants Save.
function Sm_captureVisitWriter(win){
  try{
    var source=Dpd_source(),entry=l.start,frame=entry&&entry.frame,home=frame&&frame.contentWindow;
    if(a.__VILDA_HOME_GABINET_PREVIEW__!==true||!source||source.route!=="docpro"||source.win!==win||
        !entry.loaded||entry.stale||!frame.isConnected||!home||Gp5_obcy(home))return null;
    var encounter=home.VildaHomeEncounter,id=Ss_patientId(),api=win.VildaDataImportExport,status=win.VildaSaveStatusIndicator;
    if(!id||!encounter?.canSave(id)||!api||!status)return null;
    var visitId=encounter.state(id).visitId,hostOwner=Sp_account(a),sourceOwner=Sp_account(win),homeOwner=Sp_account(home);
    if(!visitId||!hostOwner||sourceOwner?.userId!==hostOwner.userId||homeOwner?.userId!==hostOwner.userId)return null;
    const homeDoc=home.document,sequence=Sp_loadSequence(),context=Sc_token();
    function receiptCurrent(){
      var visit=win.VildaVisitContext?.capture(null,{patientId:id,readOnly:true});
      return sequence===Sp_loadSequence()&&context===Sc_token()&&Sm_documentCurrent(source)&&
        entry===l.start&&entry.loaded&&!entry.stale&&frame.isConnected&&frame.contentWindow===home&&frame.contentDocument===homeDoc&&
        home.VildaHomeEncounter===encounter&&!Gp5_obcy(home)&&Sp_sameAccount(a,hostOwner)&&
        Sp_sameAccount(home,homeOwner)&&Sp_sameAccount(win,sourceOwner)&&win.VildaDataImportExport===api&&
        win.VildaSaveStatusIndicator===status&&Ss_patientId()===id&&encounter.canSave(id)&&
        encounter.state(id).visitId===visitId&&visit?.patientId===id&&visit.visitId===visitId;
    }
    // Acknowledging a committed revision cannot authorize the next write.
    function ownsSubmission(){return Dpd_current(source)&&receiptCurrent()}
    function isCurrent(){return ownsSubmission()&&[a,home,win].every(view=>view.VildaProAccess?.hasAccess?.()===true)}
    // A just-submitted native save can still be publishing the sidebar state.
    // Only this pane's committed receipt and unchanged form cover that interval.
    function showSavedHistory(receipt,submitted,savedRow,archiveCurrent,matchesSaved){
      function stillSubmitted(){
        var state=encounter.state(id);
        if(!isCurrent()||savedRow?.visitId!==visitId||!savedRow.snapshotId||savedRow.snapshotId!==state.snapshotId||
            savedRow.rev!==state.revision||!status.isSubmittedFormCurrent(submitted)||!archiveCurrent())return false;
        // A prior checkpoint can belong to Start or to the document before F5.
        // It has no own-save witness in this pane. Require its live clean reference;
        // the home encounter validates the requested revision against the vault.
        if(!receipt){
          var decision=status.getCurrentDecision();
          return decision.ready&&(decision.state==="saved"||matchesSaved===true);
        }
        if(receipt.referenceVerified!==true||receipt.patientId!==id||receipt.snapshotId!==savedRow.snapshotId)return false;
        var witness=api.getCommittedSaveWitness({patientId:id,snapshotId:receipt.snapshotId,applySequence:api.getApplyLoadedDataSequence()});
        return witness?.payload?.visit?.visitId===visitId;
      }
      return stillSubmitted()&&Sn_homePatient("card",id,{sourceWindow:win,savedRow:savedRow},stillSubmitted);
    }
    return isCurrent()?{win,home,encounter,status,isCurrent,receiptCurrent,ownsSubmission,showSavedHistory}:null;
  }catch{return null}
}
/* P-STALE-MENU: the visible editor alone can prepare a visit. Keep its
   capability in this tab, independently of the short-lived paint handoff.
   A patient ID, launch tile or hidden form cannot create a save request. */
var Sm_visit=null,Sm_saving=null;
// During the ordinary DocPro → Start restore the card intentionally withholds
// its header. Borrow only display fields for this one return. Never keep the
// header's callbacks or use the label to decide whether an action is allowed.
function Sm_captureReturnLabel(view){
  try{
    const v=Sm_visit,id=view.patient;
    if(!id||!v||v.source.doc!==view.source.doc||!Sm_visitOwnerCurrent(v.ticket,v))return null;
    const header=Sn_headerPatient(),state=v.encounter.state(id);
    if(header?.patientId!==id||header.busy||header.visitId!==v.ticket.visitId||
      state.visitId!==header.visitId||state.busy||state.visitConflict)return null;
    const {firstName,lastName,displayName,dobISO,ageLabel,ageShort,mode,visitId,date,draft,parked}=header;
    return {snapshotId:state.snapshotId,revision:state.revision,patient:Object.freeze({
      patientId:id,firstName,lastName,displayName,dobISO,ageLabel,ageShort,mode,visitId,date,draft,parked})};
  }catch{return null}
}
// A failed launch can outlive every loading flag. It ends only when the
// shell actually uncovers Start. A failing getter cannot attest readiness.
function Sm_startPhase(){
  if(c!=="start")return null;
  if(l.start?.homeLaunchFailed)return "failed";
  if(Sm_visit?.source.route!=="docpro")return null;
  try{
    const home=Gp_w(c);
    return !home||home.__vildaPersistRestoring||home.VildaDataImportExport?.isMainSessionRestorePending?.()||
      home.document.querySelector("[data-vhome-screen]")?.dataset.vhomeScreen==="loading"?"restoring":null;
  }catch{return "failed"}
}
function Sm_startUnavailable(){return Sm_startPhase()==="failed"}
function Sm_returnLabel(view,phase){
  const label=view.returnLabel,v=Sm_visit;
  if(!label)return null;
  try{
    const patient=label.patient;
    if(c==="start"&&v&&v.source.doc===view.source.doc&&v.ticket.visitId===patient.visitId&&
      Sm_visitOwnerCurrent(v.ticket,v)&&v.home.VildaPanelPacjent.wlasciciel()===patient.patientId&&
      v.home.VildaDataImportExport?.getPatientLoadPresentation?.()?.state!=="loading"){
      const state=v.encounter.state(patient.patientId);
      if(!state.busy&&!state.visitConflict&&state.visitId===patient.visitId&&state.mode===patient.mode&&
        state.date===v.ticket.date&&state.snapshotId===label.snapshotId&&state.revision===label.revision){
        if(phase==="restoring"){
          label.pending=true;
          return patient;
        }
        // The frame may be revealed just before the restore starts.
        if(label.pending||Sm_onTiles(v.home))view.returnLabel=null;
        return null;
      }
    }
  }catch{}
  // No label, status or active palette from the departed visit may cross a
  // change of owner, even when the new indicator is not ready yet.
  Sp_invalidate();
  return null;
}
function Sm_presentation(){
  const phase=Sm_startPhase();
  if(phase==="failed")return Sp_retire();
  const result=Sp_presentation();
  if(Sm_saving&&Sm_receiptCurrent(Sm_saving.ticket))return {state:"saving",title:"Zapisywanie…"};
  // Klirens has its own form and may still compare it with the older
  // reference. Report the confirmed visit only while this very editor owns
  // the receipt and there is no separate measurement waiting to be saved.
  if(c==="klirens"&&Sm_visit?.confirmed&&Sm_availableVisit()){
    const api=Sm_visit.source.win.VildaSaveStatusIndicator;
    const decision=api.getCurrentDecision?.();
    if(decision?.ready&&decision.state==="saved"&&api.isReadyForSharedReference()){
      return {...result,state:"saved",title:api._buildTitleAttr?.("saved")||"",
        savedVisit:api.getSavedVisitPresentation?.()};
    }
  }
  // Keep the last confirmed paint while the destination boots. The click
  // path always tests the actual document, even during this handoff.
  const view=Sp_view;
  const returning=result&&view&&Sm_returnLabel(view,phase);
  if(view!==Sp_view)return null;
  if(returning){
    result.returnPatient=returning;
    // The indicator can be ready one frame before the Start screen.
    result.save=view.save;
  }
  if(result&&view&&Sm_visit&&Sm_visit.ticket.patientId===view.patient&&
      (!l[c]?.loaded||Gp_w(c)?.VildaAuthUI?.isBootReady?.()===false)){
    result.save=view.save;
    result.documents=view.documents;
  }
  return result;
}
function Sm_isMenuSaving(win,patientId){
  if(!win)return !!Sm_saving;
  return !!(Sm_saving&&Sm_saving.owner?.source.win===win&&Sm_saving.ticket.patientId===patientId&&
    Sm_receiptCurrent(Sm_saving.ticket));
}
// Podpowiedź dla pakietu, nigdy zgoda na zapis. Oryginalne powiązanie
// nadal musi potwierdzić tę samą wizytę po zakończeniu kontroli.
function Sm_labVisitRenewing(win){
  return c==="lab"&&win===Gp_w("lab")&&Gp_w("start")?.VildaProAccess?.isRenewing?.()===true;
}
// Start may load Lab speculatively. Its initialization cannot represent an
// unfinished measurement until the user has actually opened this pane.
function Sm_labClearState(signOut){
  const entry=l.lab;
  if(!entry?.wasActive)return "ready";
  return Gp_w("lab")?.VildaLabClearState?.read(signOut)||"busy";
}
// Tylko rzeczywisty zapis musi zatrzymać nawigację. Szkic i otwarty
// formularz przypięcia wolno zostawić w tle, ale nie porzucić przy zmianie karty.
function Sm_leaveLab(){
  if(c!=="lab")return true;
  try{if(!Gp_w("lab")?.VildaLabClearState?.isSaving?.())return true}
  catch{Sn_homeNotice("Nie można sprawdzić zapisu wyników w Jednostkach lab.");return false}
  Sn_homeNotice("Trwa zapisywanie wyników. Poczekaj na zakończenie zapisu.");
  return false;
}
function Sm_canReplaceLabOwner(){
  let state;
  try{state=Sm_labClearState()}catch{state="busy"}
  if(state==="ready")return true;
  Sn_homeNotice(state==="pending"
    ?"W Jednostkach lab. są niezapisane wyniki. Zapisz je lub wyczyść pola badania."
    :"Dokończ pracę w Jednostkach lab. przed zmianą pacjenta lub wizyty.");
  return false;
}
function Sm_onTiles(win){
  const screen=win?.document.querySelector("[data-vhome-screen]")?.dataset.vhomeScreen;
  return screen==="start"||screen==="office";
}
function Sm_parkMenuVisit(win){
  if(!win||win!==Gp_w(c))return;
  try{
    if(c==="klirens"&&Sm_visit&&win.ClcrVisitSave?.hasUnsavedMeasurement?.())Sm_visit=null;
    if(c!=="start"&&c!=="docpro"||c==="start"&&Sm_onTiles(win))return;
    Sm_visit=null;
    const source=Dpd_source(),home=Gp_w("start"),id=Ss_patientId();
    if(!id||!source||!home||!Sn_hasHomeNavigation()||!Sw_source(win)||!win.VildaUnsavedGuard?.run)return;
    const action=win.VildaDataImportExport?.getHomeVisitSaveAction?.();
    if(action?.patientId!==id||!action.visitId||action.reason)return;
    const host=Sp_account(a),sourceOwner=Sp_account(win),homeOwner=Sp_account(home);
    if(!host||host.userId!==sourceOwner?.userId||host.userId!==homeOwner?.userId)return;
    const encounter=home.VildaHomeEncounter,sequence=Sp_loadSequence();
    const ticket=encounter?.captureMenuSave?.(id,win);
    if(!ticket||ticket.patientId!==id||ticket.visitId!==action.visitId||sequence===null)return;
    Sm_visit={ticket,source,sourceOwner,host,home,homeDoc:home.document,homeOwner,encounter,
      sequence,context:Sc_sync(false,l[c])};
  }catch{Sm_visit=null}
}
function Sm_onTool(){
  return c==="start"?Sm_onTiles(Gp_w(c)):c!=="docpro";
}
function Sm_documentCurrent(source){
  return l[source.route]===source.entry&&source.entry.loaded&&!source.entry.stale&&
    source.entry.frame===source.frame&&source.frame.isConnected&&source.entry.navigationGeneration===source.generation&&
    source.frame.contentWindow===source.win&&source.frame.contentDocument===source.doc&&!Gp5_obcy(source.win);
}
function Sm_visitOwnerCurrent(ticket,v){
  try{
    if(!ticket||v?.ticket!==ticket||!Sn_hasHomeNavigation()||
      ticket.patientId!==Ss_patientId()||v.sequence!==Sp_loadSequence()||v.context!==Sc_token())return false;
    const {source,home}=v,entry=l.start;
    return !!(entry?.loaded&&!entry.stale&&entry.frame.isConnected&&entry.frame.contentWindow===home&&
      entry.frame.contentDocument===v.homeDoc&&v.encounter===home.VildaHomeEncounter&&
      !Gp5_obcy(home)&&Sm_documentCurrent(source)&&
      Sp_sameAccount(a,v.host)&&Sp_sameAccount(source.win,v.sourceOwner)&&Sp_sameAccount(home,v.homeOwner));
  }catch{return false}
}
// Only an existing operation can receive its committed revision after navigation.
// Starting or committing a write still requires the original active tool.
function Sm_receiptCurrent(ticket){
  try{
    const request=Sm_saving;
    return !!(request&&request.ticket===ticket&&Sm_visitOwnerCurrent(ticket,request.owner)&&
      request.pane.frame.contentDocument===request.pane.doc&&request.accountCurrent());
  }catch{return false}
}
function Sm_visitCurrent(ticket){
  try{
    const active=Gp_w(c);
    return !!(!Sm_startUnavailable()&&Sm_onTool()&&Sm_visitOwnerCurrent(ticket,Sm_visit)&&!Gp5_obcy(active)&&
      l[c]?.loaded&&Sw_source(active)&&Sn_patientSourceAccount(active,c,Sm_visit.host)()&&
      (!Sm_saving||Sm_saving.ticket===ticket&&Sw_current(Sm_saving.pane,active)&&Sm_saving.accountCurrent()));
  }catch{return false}
}
// A hidden DocPro no longer owns writes. Its live comparison still needs
// the original consultation and measurement dates, including unknown dates.
function Sm_menuVisitState(win){
  try{
    const v=Sm_visit;
    if(v?.source.route!=="docpro"||v.source.win!==win||!Sm_visitCurrent(v.ticket)||!v.ticket.isCurrent())return null;
    const {patientId,visitId}=v.ticket;
    const state=v.encounter.state(patientId);
    if(state.visitId!==visitId||state.date!==v.ticket.date)return null;
    return Object.freeze({patientId,visitId,date:state.date,mode:state.mode,sourceMeasurementDate:state.sourceMeasurementDate});
  }catch{return null}
}
function Sm_overlayOpen(win){
  for(const doc of [o,win.document]){
    const layers=doc.querySelectorAll('dialog[open],[aria-modal="true"],.vilda-edit2,[data-pne-dirty="1"],#vilda-auth-ui-root');
    for(const node of layers){
      if(node.closest("[data-vilda-chrome-drawer],[data-vilda-sign-out]"))continue;
      if(node.id==="vilda-auth-ui-root"&&!node.querySelector(".vilda-auth-screen,.vilda-auth-overlay,.vilda-auth-patients,.vilda-auth-patient-card"))continue;
      if(node.getClientRects().length)return true;
    }
  }
  return false;
}
function Sm_availableVisit(){
  const ticket=Sm_visit?.ticket;
  if(!ticket||Sm_saving||!Sm_visitCurrent(ticket))return null;
  try{
    const active=Gp_w(c);
    if(active.VildaAuthUI?.isBootReady?.()===false||Sm_overlayOpen(active)||
      active.ClcrVisitSave?.hasUnsavedMeasurement?.()||active.__vildaPersistRestoring||
      active.VildaDataImportExport?.isMainSessionRestorePending?.()||!ticket.isCurrent())return null;
    const back=Sn_captureVisitReturn();
    return back?.patientId===ticket.patientId&&back.visitId===ticket.visitId&&back.isCurrent()?ticket:null;
  }catch{return null}
}
async function Sm_saveFromMenu(button){
  const ticket=Sm_availableVisit(),active=Gp_w(c);
  if(!ticket)return;
  const pane=Sw_capture(active);
  if(!pane)return;
  // Leaving DocPro/Start revokes the parked menu action. Keep its original
  // document and account only for this in-flight receipt, never another write.
  const request={ticket,pane,owner:Sm_visit,accountCurrent:Sn_patientSourceAccount(active,c,Sm_visit.host)};
  Sm_saving=request;
  let ok=false;
  try{
    st();
    if(Sm_visitCurrent(ticket))ok=await ticket.save();
  }catch{ok=false}
  finally{
    const current=Sm_visitCurrent(ticket),confirmed=ok&&Sm_receiptCurrent(ticket);
    Sm_saving=null;
    if(confirmed&&Sm_visit===request.owner){Sm_visit.confirmed=true;Sp_sourceStatus(Sm_visit.source.doc)}
    else if(current&&button)Dpd_tip(button,"Nie udało się potwierdzić zapisu. Sprawdź otwartą wizytę.");
    st();ut();
    ok=confirmed;
  }
  return ok;
}
// P-WYLOGUJ-PYTANIE: formularz, o którego zmiany pyta „Wyloguj się”, także gdy na
// wierzchu jest inny panel. Zapis z innego panelu to polecenie „Zapisz zmiany” z menu.
function Sm_signOutSource(){
  const visible=c==="start"||c==="docpro",last=Sm_visit?.source.route||Sw_lastClinicalExit?.route;
  const win=Gp_w(visible?c:last==="docpro"?last:"start");
  // Zapis wizyty z Gabinetu i z DocPro prowadzi Start, dłużej niż trwa sam zapis formularza.
  let busy=false;
  try{busy=Gp_w("start")?.VildaHomeEncounter?.state(null)?.busy===true}catch{}
  return {win:win&&Gp5_obcy(win)?null:win,visible,busy,klirens:c==="klirens"?Gp_w(c):null,
    save:Sm_availableVisit()?function(){return Sm_saveFromMenu(null)}:null};
}
function Sm_actionSource(id){
  var owner=Dpd_source();
  return owner&&owner.doc.getElementById(id);
}
// A document keeps the originating pane, unlocked account and chosen visit.
// A shared patient ID alone cannot give an inactive pane authority to write.
var Sm_blockedDocumentation=Object.freeze({blocked:true,
  message:"Nie można teraz potwierdzić otwartej wizyty. Otwórz formularz ponownie."});
// Lab can be restored before Start has authenticated and resumed the encrypted
// encounter. Keep the original pane and intent for the whole open result form.
function Sm_pendingLabBinding(win,patientId,raw){
  var pane=Sw_capture(win),host=Sp_account(a),source=Sp_account(win),intents=a.VildaUiIntents,binding=null;
  function current(){return pane&&Sw_current(pane,win)&&Ss_patientId()===patientId&&Sp_sameAccount(a,host)&&
    Sp_sameAccount(win,source)&&host.userId===source.userId;}
  function waiting(){return current()&&intents.peek("open-encounter")===raw;}
  return Object.freeze({
    get visitContext(){return binding?.visitContext},
    isCurrent:function(){return !!(binding?binding.isCurrent():waiting())},
    ensureRecorded:async function(){
      if(binding)return binding.isCurrent()&&binding.ensureRecorded();
      if(!waiting())return false;
      var ticket=await intents.open("open-encounter",raw,waiting);
      if(!ticket?.current()||ticket.value.patientId!==patientId)return false;
      var deadline=Date.now()+10000;
      do{
        if(!ticket.current())return false;
        var next=Sm_readyDocumentationBinding(win,patientId,ticket);
        if(next?.visitContext){
          if(next.visitContext.visitId!==ticket.value.visitId||!next.isCurrent())return false;
          binding=next;
          return binding.ensureRecorded();
        }
        await new Promise(resolve=>{a.setTimeout(resolve,100);});
      }while(Date.now()<deadline);
      return false;
    }
  });
}
// Ten odczyt nie uprawnia do zapisu. Pozwala jedynie poprosić o nowe
// uprawnienie po powrocie do tego samego dokumentu i tej samej wizyty.
// Nie wznawiamy rozpoczętego zapisu ani odtwarzania wizyty po F5.
function Sm_captureLabReturn(win,patientId){
  if(c!=="lab"||!patientId||Ss_patientId()!==patientId)return null;
  const source=Sw_source(win),entry=l.start,home=Gp_w("start"),encounter=home?.VildaHomeEncounter;
  const account=Sp_account(a),doctor=Sp_account(home),operator=Sp_account(win);
  if(!source||!entry?.loaded||entry.stale||!encounter?.state||!account||
    account.userId!==doctor?.userId||account.userId!==operator?.userId)return null;
  const doc=home.document,token=Sc_token(),visit=encounter.state(patientId);
  if(!visit||visit.busy||visit.requiresLatest)return null;
  const sameVersion=visit.mode!=="browse"&&encounter.captureLabVersion?.(patientId,visit.visitId);
  if(visit.mode!=="browse"&&!sameVersion)return null;
  return function(){
    try{
      const current=Sw_source(win);
      if(!current||current.entry!==source.entry||current.doc!==source.doc||
        current.generation!==source.generation||current.epoch===source.epoch||
        l.start!==entry||!entry.loaded||entry.stale||Gp_w("start")!==home||
        doc!==home.document||home.VildaHomeEncounter!==encounter||Gp5_obcy(home)||Gp5_obcy(win)||
        !Sp_sameAccount(a,account)||!Sp_sameAccount(home,doctor)||!Sp_sameAccount(win,operator)||
        token!==Sc_token()||Ss_patientId()!==patientId||sameVersion&&!sameVersion())return false;
      const next=encounter.state(patientId);
      // Pierwszy zapis z drugiej zakładki Lab utrwala ten sam szkic.
      // Funkcja sameVersion sprawdza jego potwierdzenie w Starcie.
      const first=visit.mode==="new"&&!visit.snapshotId&&next.snapshotId&&next.revision===0;
      return !next.busy&&!next.requiresLatest&&next.visitId===visit.visitId&&
        next.mode===visit.mode&&next.date===visit.date&&next.openedAtISO===visit.openedAtISO&&
        (first||next.snapshotId===visit.snapshotId&&next.revision===visit.revision);
    }catch{return false}
  };
}
function Sm_captureDocumentationBinding(win,patientId){
  var ready=Sm_readyDocumentationBinding(win,patientId,null);
  if(ready?.visitContext||c!=="lab"||!patientId||patientId!==Ss_patientId()||
    a.__VILDA_HOME_GABINET_PREVIEW__!==true||!Sw_capture(win))return ready;
  var raw=a.VildaUiIntents?.peek("open-encounter");
  return raw?Sm_pendingLabBinding(win,patientId,raw):ready;
}
function Sm_labOwnerMatches(home,patientId){
  try{
    const api=home?.VildaDataImportExport;
    if(api?.getSaveReadiness){
      const state=api.getSaveReadiness();
      if(!state||["main-session-owner-conflict","accepted-load-pending","readiness-unavailable","clear-in-progress"].includes(state.reason))return false;
    }
    const draft=a.VildaPersistence?.readMainSession?.({strict:true,ownerOnly:true});
    return (!draft?.patientId||draft.patientId===patientId)&&(!draft?.visit?.patientId||draft.visit.patientId===patientId);
  }catch{return false}
}
function Sm_readyDocumentationBinding(win,patientId,resumeTicket){
  if(a.__VILDA_HOME_GABINET_PREVIEW__!==true||!patientId||patientId!==Ss_patientId()
    ||!["start","docpro","lab"].includes(c))return null;
  try{
    var source=Sw_capture(win),entry=l.start,frame=entry?.frame,home=frame?.contentWindow,gabinet=home?.VildaHomeGabinet;
    if(!source)return Sm_blockedDocumentation;
    if(c==="lab"&&!Sm_labOwnerMatches(home,patientId))return Sm_blockedDocumentation;
    if(!entry)return null; // No Start pane has been opened in this shell.
    if(!entry.loaded||entry.stale||!gabinet?.captureDocumentationBinding)return Sm_blockedDocumentation;
    var hostOwner=Sp_account(a),sourceOwner=Sp_account(win),homeOwner=Sp_account(home);
    if(!hostOwner||sourceOwner?.userId!==hostOwner.userId||homeOwner?.userId!==hostOwner.userId)return Sm_blockedDocumentation;
    var startDoc=frame.contentDocument;
    function isCurrent(){
      return !!(Sw_current(source,win)&&entry===l.start&&entry.loaded&&!entry.stale&&
        frame.isConnected&&frame.contentWindow===home&&frame.contentDocument===startDoc&&
        home.VildaHomeGabinet===gabinet&&!Gp5_obcy(home)&&!Gp5_obcy(win)&&Ss_patientId()===patientId&&
        Sp_sameAccount(a,hostOwner)&&Sp_sameAccount(home,homeOwner)&&Sp_sameAccount(win,sourceOwner)&&
        (c!=="lab"||Sm_labOwnerMatches(home,patientId)));
    }
    var encounter=home.VildaHomeEncounter;
    if(c==="lab"&&encounter?.state?.(patientId).requiresLatest)return Sm_blockedDocumentation;
    if(c==="lab"&&(resumeTicket||encounter?.hasResumedVisit?.(patientId))){
      if(!encounter?.canSave(patientId)||resumeTicket&&(!resumeTicket.current()||resumeTicket.value.patientId!==patientId))return Sm_blockedDocumentation;
      // Start's clinical reader can restore the signed visit without mounting
      // its hidden overview. Only the foreground lab form submits the result.
      return encounter.captureDocumentationBinding(patientId,{isCurrent,lab:true});
    }
    const opened=gabinet.captureDocumentationBinding(patientId,{isCurrent,lab:c==="lab",sourceWindow:c==="docpro"?win:null});
    // A parked encounter is still the target after a detour through Start.
    // A blocked or pending binding cannot be downgraded to a general result.
    if(c==="lab"&&opened===null){
      const state=encounter?.state?.(patientId);
      if(state?.busy)return Sm_blockedDocumentation;
      if(state?.mode==="new"||state?.mode==="edit")return encounter.canSave(patientId)
        ?encounter.captureDocumentationBinding(patientId,{isCurrent,lab:true}):Sm_blockedDocumentation;
    }
    return opened;
  }catch{return Sm_blockedDocumentation}
}
// Shell-hosted patient dialogs write through the active Start document.
function Sm_captureActiveHomeDocumentationBinding(patientId){
  if(c!=="start")return null;
  try{return Sm_captureDocumentationBinding(l.start?.frame?.contentWindow,patientId)}
  catch{return Sm_blockedDocumentation}
}
// Presentation only: the DocPro adapter independently asks the existing native
// writer boundary about the visible document whenever encounter/pane state moves.
function Sm_refreshDocproVisitAccess(){
  try{l.docpro?.frame?.contentWindow?.VildaDocproVisitGuard?.refresh()}catch{}
}
o.addEventListener("vildaProRenewalChanged",Sm_refreshDocproVisitAccess);
o.addEventListener("vildaProAccessChanged",Sm_refreshDocproVisitAccess);
function st(){
  Sm_refreshDocproVisitAccess();
  Dpd_mirror();
  R.forEach(function(id){
    if(id==="patientDocumentsBtnSidebar")return;
    var button=o.getElementById(id);if(!button)return;
    if(id==="saveDataBtnSidebar"){
      // A click before restoration cannot authorize a later write. Tell the
      // user to retry; the next click must pass the normal live owner checks.
      const phase=Sm_startPhase();
      if(phase!=="restoring")button.removeAttribute("aria-busy");
      if(phase){
        const message=phase==="failed"
          ?"Nie można potwierdzić wizyty. Po otwarciu ekranu Start sprawdź pacjenta i ponownie kliknij „Zapisz zmiany”."
          :"Trwa wczytywanie wizyty. Po wczytaniu kliknij „Zapisz zmiany” ponownie.";
        button.setAttribute("aria-disabled","true");button.removeAttribute("disabled");
        if(phase==="restoring")button.setAttribute("aria-busy","true");
        button.setAttribute("data-tip",message);button.setAttribute("title",message);
        return;
      }
    }
    if(id==="saveDataBtnSidebar"&&Sm_onTool()&&(Sm_saving||Sm_availableVisit())){
      if(Sm_saving)button.setAttribute("aria-disabled","true");
      else button.removeAttribute("aria-disabled");
      button.removeAttribute("disabled");
      button.removeAttribute("data-tip");button.removeAttribute("title");
      return;
    }
    var source=Sm_actionSource(id);
    if(!source){
      var reason=c==="start"||c==="docpro"?"Trwa przygotowywanie formularza.":"Otwórz formularz pacjenta lub DocPro, aby zapisać dane.";
      if(Sn_hasHomeNavigation()&&id==="saveDataBtnSidebar"&&c!=="start"&&c!=="docpro")
        reason=Sn_headerPatient()?.mode==="browse"?"Aby zapisać zmiany, rozpocznij wizytę lub otwórz wizytę do edycji.":"Aby zapisać zmiany, wróć do otwartej wizyty w Karcie pacjenta lub DocPro.";
      button.setAttribute("aria-disabled","true");button.removeAttribute("disabled");
      button.setAttribute("data-tip",reason);button.setAttribute("title",reason);
      return;
    }
    ["aria-disabled","disabled","data-tip","title"].forEach(function(attribute){
      var value=source.getAttribute(attribute);
      if(value===null)button.removeAttribute(attribute);else button.setAttribute(attribute,value);
    });
  });
  if(a.VildaChrome&&typeof a.VildaChrome.refreshMenuActions==="function")a.VildaChrome.refreshMenuActions();
}
var lt=false;
function Mt(){
  if(lt)return;
  var count=0;
  R.forEach(function(id){
    var button=o.getElementById(id);if(!button)return;
    count+=1;
    if(button._vildaShellActionBound)return;
    button._vildaShellActionBound=true;button._cfBound=true;
    button.addEventListener("click",function(event){
      event.preventDefault();
      if(id==="patientDocumentsBtnSidebar"){Dpd_open(button);return}
      st();
      if(button.getAttribute("aria-disabled")==="true"||button.hasAttribute("disabled")){
        Dpd_tip(button,button.getAttribute("data-tip")||"Ta opcja jest teraz niedostępna.");return;
      }
      if(id==="saveDataBtnSidebar"&&Sm_onTool()&&Sm_visit){void Sm_saveFromMenu(button);return}
      var source=Sm_actionSource(id);
      if(source)source.click();
    });
  });
  lt=count===R.length;
}
function dt(){
  Dpd_connect();
  try{
    Mt();if(T){T.disconnect();T=null}st();
    var entry=c&&l[c],doc=entry&&entry.frame&&entry.frame.contentDocument;
    if(!doc||typeof a.MutationObserver!=="function")return;
    T=new a.MutationObserver(st);
    R.forEach(function(id){
      var button=doc.getElementById(id);
      if(button)T.observe(button,{attributes:true,attributeFilter:["aria-disabled","disabled","data-tip","title"]});
    });
  }catch{}
}
var Sf_generation=0,Sf_timers=[];
function Sf_cancel(){
  Sf_generation+=1;
  Sf_timers.forEach(function(timer){a.clearTimeout(timer)});
  Sf_timers=[];
}
function Sf_arm(){
  Sf_cancel();
  if(c!=="terminarz")return;
  var entry=l[c],frame=entry&&entry.frame;
  if(!entry||!entry.loaded||!frame||frame.hidden)return;
  var win=frame.contentWindow,doc=frame.contentDocument,generation=Sf_generation,navigation=entry.navigationGeneration,delivered=false;
  function refresh(){
    if(delivered||generation!==Sf_generation||c!=="terminarz"||l.terminarz!==entry||!entry.loaded||frame.hidden||entry.navigationGeneration!==navigation)return;
    try{if(frame.contentWindow===win&&frame.contentDocument===doc&&typeof win.__vildaSyncRefresh==="function"){delivered=true;win.__vildaSyncRefresh("shell-entry")}}catch{delivered=false}
  }
  refresh();
  if(!delivered)Sf_timers=[a.setTimeout(refresh,1200),a.setTimeout(refresh,3000)];
}
function ft(){
  try{var sync=a.VildaSyncIntegration;if(sync&&typeof sync.pullNow==="function")sync.pullNow()}catch{}
  Sf_arm();
}
/* Only a dirty mini-summary needs rebuilding while Start is hidden. The
   visible Start always reconciles; its normal input listeners remain owners. */
var Sm_summaryDirty=true;
function Sm_dirty(){Sm_summaryDirty=true}
function Sm_bind(entry){
  var doc=entry&&entry.frame&&entry.frame.contentDocument;
  if(!doc||entry.summaryDocument===doc||typeof doc.addEventListener!=="function")return;
  entry.summaryDocument=doc;
  Sc_watch(entry,doc);
  let queued=false;
  function refreshVisit(){
    if(queued||entry!==l[c]&&entry!==l.start&&entry!==Sm_visit?.source.entry)return;
    queued=true;
    Promise.resolve().then(function(){queued=false;st()});
  }
  function refreshMeasurement(){
    if(Sm_visit&&entry===l.klirens&&entry===l[c])refreshVisit();
  }
  doc.addEventListener("input",refreshMeasurement,true);
  doc.addEventListener("change",refreshMeasurement,true);
  // Zapis z menu aktualizuje wizytę w ukrytym Starcie. Lab sprawdza wtedy
  // własne powiązania, bez przekazywania danych pacjenta między formularzami.
  function refreshLabVisit(){
    if(c==="lab"&&entry===l.start&&entry.frame.contentDocument===doc){
      l.lab?.frame.contentDocument?.dispatchEvent(new a.CustomEvent("vilda:lab-visit-changed"));
    }
  }
  doc.addEventListener("vilda:home-encounter-changed",refreshLabVisit);
  doc.addEventListener("vilda:home-encounter-changed",function(){if(entry.frame.contentDocument===doc)Sc_visitPhase(entry)});
  // Zmiana podpisu w storage może chwilowo zablokować wynik. Po PRO → PRO
  // nie ma zmiany planu, a lokalna kontrola w Lab może skończyć się wcześniej.
  doc.addEventListener("vildaProRenewalChanged",function(){
    if(entry===l.start&&!entry.frame.contentWindow?.VildaProAccess?.isRenewing?.())refreshLabVisit();
  });
  // Calendar and other independent editors are mounted under body. The
  // shortcut and pointer both recheck the modal before every operation.
  if(doc.body&&typeof a.MutationObserver==="function"){
    const overlays=new a.MutationObserver(function(records){
      if(entry!==l[c]||!Sm_visit)return;
      const selector='dialog,[aria-modal="true"],.vilda-edit2,[data-pne-dirty="1"]';
      if(records.some(record=>[...record.addedNodes,...record.removedNodes].some(
        node=>node.nodeType===1&&(node.matches(selector)||node.querySelector(selector)))))refreshVisit();
    });
    overlays.observe(doc.body,{childList:true});
    doc.addEventListener("toggle",refreshVisit,true);
  }
  ["vilda:form-action-overlay-changed","vilda:home-screen-changed","vilda:home-encounter-changed",
    "vilda:patient-profile-presentation-ready","vildaProAccessChanged",
    "vilda:auth-boot-settled","vilda:main-session-restored","vilda:session-changed",
    "vilda:patient-loaded","vilda:user-state-cleared"].forEach(type=>doc.addEventListener(type,refreshVisit));
  doc.addEventListener("vilda:puberty-assessment-changed",function(event){
    // A tool can delegate the change to the original form. Its document
    // publishes the edit even when another panel is in the foreground.
    if(event.detail?.reason==="edit"&&Sm_visit&&
        (entry===l[c]||entry===l.start||entry===Sm_visit.source.entry)){
      refreshVisit();Sm_visit=null;
    }
  });
  ["vilda:home-encounter-changed","vilda:auth-boot-settled","vilda:session-changed",
    "vilda:patient-loaded","vilda:user-state-cleared","vilda:main-session-restored",
    "vildaProRenewalChanged","vildaProAccessChanged"].forEach(function(type){
    doc.addEventListener(type,Sm_refreshDocproVisitAccess,true);
  });
  ["input","change","vilda:patient-loaded","vilda:patient-cleared","vilda:user-state-cleared","vildaProAccessChanged"].forEach(function(type){doc.addEventListener(type,Sm_dirty,true)});
  Sm_dirty();
}
function Sm_refresh(force){
  try{
    var entry=l.start,win=entry&&entry.loaded&&entry.frame&&entry.frame.contentWindow;
    if(!win||typeof win.__vildaShellSummaryRefresh!=="function"||!force&&!Sm_summaryDirty)return;
    win.__vildaShellSummaryRefresh();
    if(!win.VildaAuthUI||typeof win.VildaAuthUI.isBootReady!=="function"||win.VildaAuthUI.isBootReady())Sm_summaryDirty=false;
  }catch{}
}

/* P-PANEL-POWROT (zgłoszenie właściciela 2026-10-12): przy zmianie panelu karta „Centyle i BMI”
   i przyciski „Podsumowanie wyników” / „Zalecenia dietetyczne” na Start skakały. Ukryty panel ma
   display:none, więc przeglądarka zdejmuje jego układ, a po ponownym pokazaniu od nowa uruchamia
   jednorazowe animacje CSS elementów, które odzyskują ramkę (wjazd .animate-in i ._enter, błysk
   .--pulse). Do tego odtworzenie sesji (Gp_p) przelicza wyniki: nowe kafelki wjeżdżają, a liczby
   odliczają się od zera. Na czas uspokojenia panel dostaje klasę vilda-panel-powrot, ZANIM ramka
   stanie się widoczna: style.css startuje w nim animacje wejścia i jednorazowe błyski jako już
   zakończone (zapętlone, np. pulsowanie ostrzeżeń, biegną dalej), a app.js nie odlicza liczb. Po oknie klasa znika, a
   jednorazowe animacje CSS, które jeszcze trwają, są kończone od razu — samo zdjęcie klasy
   przywróciłoby im opóźnienie i część z nich ruszyłaby od nowa. Dotyczy tylko wczytanego panelu
   pokazywanego zamiast innego; pierwsze otwarcie i przeładowanie panelu animują jak dotąd. */
var Pw_KLASA="vilda-panel-powrot",Pw_MS=2000;
function Pw_koniec(d){
  try{
    if(!d||!d.documentElement)return;
    d.documentElement.classList.remove(Pw_KLASA);
    if(typeof d.getAnimations!=="function")return;
    d.getAnimations().forEach(function(n){
      try{
        // Tylko biegnące animacje CSS na osi czasu dokumentu: wstrzymanych i sterowanych przewijaniem nie ruszamy.
        if(typeof n.animationName!=="string"||n.playState!=="running"||n.timeline!==d.timeline)return;
        var k=n.effect&&typeof n.effect.getComputedTiming==="function"?n.effect.getComputedTiming():null;
        if(k&&isFinite(k.endTime))n.finish();
      }catch{}
    });
  }catch{}
}
function Pw_start(e){
  try{
    var d=e&&e.loaded&&e.frame?e.frame.contentDocument:null;
    if(!d||!d.documentElement)return;
    d.documentElement.classList.add(Pw_KLASA);
    e.powrotTimer&&a.clearTimeout(e.powrotTimer);
    e.powrotTimer=a.setTimeout(function(){e.powrotTimer=0;try{e.frame.contentDocument===d&&Pw_koniec(d)}catch{}},Pw_MS);
  }catch{}
}
/* P-PANEL-PRZEWINIECIE (decyzja właściciela 2026-10-12): panel wraca tam, gdzie go zostawiono. Ukrycie ramki
   (display:none, jak wyżej) zdejmuje jej układ i zeruje przewinięcie dokumentu — zmierzone w Chromium na Start:
   scrollY 679 → 0 (1440×1000) i 513 → 0 (telefon), a tuż po hidden=true scrollY czyta już 0. Dlatego Pp_zapisz
   czyta przewinięcie okna panelu PRZED ukryciem, a Pp_odtworz ustawia je zaraz po pokazaniu, w tym samym zadaniu
   (przed pierwszym malowaniem), z behavior:"instant" (html ma scroll-behavior:smooth). Kolejność w w() ma znaczenie:
   po klasie trasy i synchronicznym uzgodnieniu geometrii (ramka ma już szerokość i wysokość tej trasy), a PRZED
   odtworzeniem sesji (Gp_p) i odświeżeniem
   podsumowania, które przebudowują część treści — np. wiersz historii w karcie szacowanego spożycia znika na jedno
   zadanie. Przewinięcie ustawione wcześniej przeglądarka trzyma przy treści (zakotwiczenie przewinięcia); ustawione
   później trafiało w skrócony dokument i widok tuż pod kartą stał 252 px dalej (telefon). Bez odtwarzania:
   nawigacja z celem (np. sekcja konta w Ustawieniach — cel ma pierwszeństwo; P() i Sn_historyEvent wpisują go do
   historii przed w(), a Sn_setTarget doręcza po w()) oraz nowy dokument w ramce (B, Gp5_przeladuj, stale — startuje
   od góry; load porzuca zapamiętaną pozycję). Lista i karta pacjenta otwierane z innego panelu (Sn_openPatient) mają
   własne przewijanie (.vilda-auth-root), a Start pod nimi wraca tam, gdzie go zostawiono, jak przy otwarciu listy
   na samym Start. Przewinięcie elementów wewnątrz ramki przeglądarka zachowuje sama. */
function Pp_zapisz(e){
  try{
    e.przewiniecie=null;
    var d=e.loaded&&!e.frame.hidden?e.frame.contentDocument:null,n=d&&e.frame.contentWindow;
    if(!n)return;
    var s=d.scrollingElement,y=Math.max(n.scrollY||n.pageYOffset||0,s&&s.scrollTop||0);
    if(y>0)e.przewiniecie={doc:d,y:y};
  }catch{}
}
function Pp_odtworz(t,e,restoreSource){
  var s=e.przewiniecie;
  e.przewiniecie=null;
  try{
    if(!s||!e.loaded||e.frame.contentDocument!==s.doc)return;
    var h=a.history.state;
    if(!restoreSource&&h&&h.shellView===t&&Sn_href(t,h.shellHref))return;
    var n=e.frame.contentWindow;
    try{n.scrollTo({top:s.y,behavior:"instant"})}catch{n.scrollTo(0,s.y)}
  }catch{}
}
function w(t,Sn_keepRequest,Sn_searchCalendarTransfer,beforeSwitch){Pl_cancel();t=y(t);var Sn_restoreSource=Sn_calendarPreserve(Sn_searchCalendarTransfer);Sn_restoreSource=!!(Sn_restoreSource&&Sn_restoreSource.sourceRoute===t&&Sn_restoreSource.phase!=="forward");if(Sn_focusTarget&&Sn_focusTarget.route!==t)Sn_cancelPaneFocus();var Gp_c=c;
if(c&&c!==t&&Gp_f(c)===false){Sn_cancelRequest();return false}
if(c&&c!==t)Su_finishPendingEdit(c);
if(beforeSwitch)beforeSwitch();
if(c&&c!==t)Dpd_invalidate();if(c&&c!==t){Sn_cancelRequest(Sn_keepRequest);Sn_clearTarget();Sn_quietClose(c,Sn_searchCalendarTransfer);b=null}if(c&&c!==t){Sm_parkMenuVisit(Gp_w(c));Sp_begin(t);if(l[c])l[c].sessionRestoreRequired=true}if(c!==t){Sc_prepare(t);Sw_invalidate(t)}var e=_(t);if(e){e.stale&&(e.stale=!1,B(t)),c&&c!==t&&l[c]&&(Pp_zapisz(l[c]),l[c].frame.hidden=!0),c&&c!==t&&Pw_start(e),Sn_closeFormulaSearch(t,"shell-route-entry"),e.wasActive=true,e.frame.hidden=!1,c=t;Gp_c!==t&&Sp_target(e);try{var r=o.documentElement;r.className=r.className.replace(/\bvilda-route-[a-z]+\b/g,"").replace(/\s{2,}/g," ").trim(),r.classList.add("vilda-route-"+t)}catch{}Sl_syncRouteGeometry();Gp_c&&Gp_c!==t&&Pp_odtworz(t,e,Sn_restoreSource);if(t==="start")try{var u=e.frame?e.frame.contentWindow:null;u&&typeof u.__vildaRemindersResync=="function"&&u.__vildaRemindersResync()}catch{}e.loaded?X():(z(),g(t));var Sm_previous=e.sessionStamp;Gp_c!==t&&Gp_p(t,e);Sm_previous!==e.sessionStamp&&Sm_dirty();Sm_refresh(t==="start");try{o.title=d[t].title+" \u2013 Waga i wzrost"}catch{}et(t),Ct(t),ot(t),at(),ut(),dt(),vt(),Bt(),Y(),ft(),Pl_schedule();try{a.performance&&a.performance.mark&&a.performance.mark("vilda-shell-show-"+t)}catch{}Sn_tryFocusPane()}}function jt(){try{return/iPhone|iPad|iPod/i.test(a.navigator.userAgent||"")?!!(a.matchMedia&&a.matchMedia("(display-mode: standalone)").matches||a.navigator.standalone===!0):!1}catch{return!1}}var A=null;/* P-MODALE (2026-09-17): modal otwarty WEWNATRZ iframe'a nie moze zaslonic docka ani przyciskow powloki — to elementy dokumentu-rodzica, zaden z-index w iframie ich nie przebije. Zmierzone na iPhonie: stopka epikryzy („Anuluj / Dalej") i dol paneli „Jak chronimy dane?" / „Sila szyfrowania" ladowaly pod dockiem. Rozwiazanie w JEDNYM miejscu: powloka patrzy na aktywny panel i gdy widoczna nakladka position:fixed (>=90% szerokosci, >=60% wysokosci okna) siega PONIZEJ gornej krawedzi docka, dodaje sobie klase vilda-pane-modal-open (CSS: dock, FAB i strzalka visibility:hidden — pudelko docka zostaje, wiec pomiary --vilda-shell-dock-h / --vilda-dol-wolny sie nie zmieniaja i nic nie skacze). Arkusze terminarza i ekrany auth koncza sie DOKLADNIE na krawedzi docka (same go mierza), wiec warunek ich nie lapie — ich dock zostaje widoczny, jak dotad. */var Mo=null,Mr=0;function Mw(){var n=!1;try{var t=c&&l[c],e=t&&t.frame?t.frame.contentDocument:null,w=t&&t.frame?t.frame.contentWindow:null,d=o.getElementById("mobileBottomDock");if(e&&e.body&&w&&d){var dr=d.getBoundingClientRect(),fr=t.frame.getBoundingClientRect();if(dr.height>0&&dr.top<fr.bottom){var W=w.innerWidth||0,H=w.innerHeight||0,els=e.querySelectorAll("body > *, body > * > *, dialog[open]");for(var i=0;i<els.length&&!n;i++){var el=els[i];
// M1 is a non-modal tooltip on a full-size transparent canvas. Its bounds
// must not hide shell navigation; real overlays still use the geometry check.
if(el.closest&&el.closest(".vilda-lab-point-preview"))continue;
var cs=w.getComputedStyle(el);if(cs.position==="fixed"&&cs.display!=="none"&&cs.visibility!=="hidden"&&(Number(cs.opacity)!==0||el.tagName==="DIALOG"&&el.open)){
// "Sprawdź pomiary" stays below 90% of a narrow phone, and the bar covered its
// confirm button. It owns the whole interaction as well.
if(el.tagName==="DIALOG"&&el.open&&el.id==="gbGrowthReview"){n=true;break}
// The results dialog owns the entire interaction as soon as it opens.
// Its scale animation can start below the width threshold. There is no
// further DOM mutation when the final width is reached.
if(el.tagName==="DIALOG"&&el.open&&el.id==="labResultDetailsDialog"){n=true;break}
var r=el.getBoundingClientRect();r.width>=W*.9&&(r.height>=H*.6||el.tagName==="DIALOG"&&el.open)&&fr.top+r.bottom>dr.top+1&&(n=!0)}}}}}catch{n=!1}try{o.documentElement.classList.toggle("vilda-pane-modal-open",n)}catch{}}function Mz(){Mr||(Mr=a.requestAnimationFrame(function(){Mr=0,Mw()}))}function vt(){try{A&&(A.disconnect(),A=null),Mo&&(Mo.disconnect(),Mo=null);var t=c&&l[c],e=null;try{e=t&&t.frame?t.frame.contentDocument:null}catch{e=null}var r=function(){var n=!1;try{n=!!(e&&e.body&&(e.body.classList.contains("vilda-auth-embedded-open")||e.body.classList.contains("vilda-reminders-open")))}catch{n=!1}try{o.documentElement.classList.toggle("vilda-pane-auth-open",n)}catch{}};if(!e||!e.body||typeof a.MutationObserver!="function"){r(),Mw();return}A=new a.MutationObserver(r),A.observe(e.body,{attributes:!0,attributeFilter:["class"]}),r(),Mo=new a.MutationObserver(Mz),Mo.observe(e.body,{childList:!0,subtree:!0,attributes:!0,attributeFilter:["class","style","hidden","open"]}),Mw()}catch{}}/* Historia osadzonych ekranów należy do powłoki. Żądania karty/listy
   i jawnego linku obowiązują tylko do następnej intencji nawigacji. */
var Sn_request=null,Sn_requestSerial=0,Sn_target=null,Sn_entry=null,Sn_navSerial=0;
var Sn_auth=null,Sn_authSerial=0,Sn_pendingBack=null;
// A single in-memory transfer belongs to the top AuthUI ticket. Neither the
// Search context nor the transfer descriptor is stored in browser history.
var Sn_calendarTransfer=null;
function Sn_calendarValid(descriptor){
  try{return !!(descriptor&&typeof descriptor==="object"&&typeof descriptor.token==="string"&&descriptor.token&&descriptor.targetRoute==="terminarz"&&typeof descriptor.sourceRoute==="string"&&Object.prototype.hasOwnProperty.call(d,descriptor.sourceRoute)&&a.VildaAuthUI&&typeof a.VildaAuthUI.isSearchCalendarTransferCurrent==="function"&&a.VildaAuthUI.isSearchCalendarTransferCurrent(descriptor)===true)}catch{return false}
}
function Sn_calendarCurrent(transfer){
  if(!transfer||Sn_calendarTransfer!==transfer||!Sn_calendarValid(transfer.descriptor))return false;
  try{return !transfer.sourceDoc||(l[transfer.sourceRoute]===transfer.sourcePane&&transfer.sourcePane.frame.isConnected!==false&&transfer.sourcePane.frame.contentWindow===transfer.sourceWin&&transfer.sourcePane.frame.contentDocument===transfer.sourceDoc&&transfer.sourceWin.document===transfer.sourceDoc&&transfer.sourcePane.navigationGeneration===transfer.sourceGeneration)}catch{return false}
}
function Sn_calendarPreserve(descriptor){
  var transfer=Sn_calendarTransfer;
  return transfer&&transfer.descriptor===descriptor&&Sn_calendarCurrent(transfer)?transfer:null;
}
function Sn_calendarHref(href,descriptor){
  try{var valid=Sn_href("terminarz",href);if(!valid)return false;
    var url=new a.URL(valid,a.location.href);url.search=url.hash.slice(1);
    var keys=Array.from(url.searchParams.keys());
    return keys.length===2&&keys.indexOf("vilda-event")>=0&&keys.indexOf("vilda-search-return")>=0&&!!url.searchParams.get("vilda-event")&&url.searchParams.get("vilda-search-return")===descriptor.token;
  }catch{return false}
}
function Sn_calendarNavigation(route,href,options){
  var descriptor=options&&options.searchCalendarTransfer,transfer=Sn_calendarPreserve(descriptor),returning=!!(options&&options.searchCalendarReturn);
  if(transfer&&returning&&route===transfer.sourceRoute&&c==="terminarz"){transfer.phase="returning";return transfer}
  if(!returning&&route==="terminarz"&&Sn_calendarValid(descriptor)&&Sn_calendarHref(href,descriptor)){
    if(transfer&&transfer.phase==="forward")return transfer;
    if(transfer){Sn_calendarTransfer=null;return null}
    if(descriptor.sourceRoute===c){
      var pane=l[c],state=Sn_entryState(c);
      transfer={descriptor:descriptor,sourceRoute:c,sourceEntry:state.shellNavId,sourceHref:Sn_href(c,state.shellHref),sourcePane:pane,sourceWin:pane&&pane.frame.contentWindow,
        sourceDoc:pane&&pane.loaded?pane.frame.contentDocument:null,sourceGeneration:pane&&pane.navigationGeneration,phase:"forward"};
      Sn_calendarTransfer=transfer;return transfer;
    }
  }
  Sn_calendarTransfer=null;return null;
}
function Sn_calendarResume(transfer){
  if(!Sn_calendarCurrent(transfer)||c!==transfer.sourceRoute)return false;
  Sn_calendarTransfer=null;
  try{var api=a.VildaAuthUI;
    if(!api||typeof api.resumeSearchCalendarTransfer!=="function")return false;
    Promise.resolve(api.resumeSearchCalendarTransfer(transfer.descriptor)).catch(function(){});return true;
  }catch{return false}
}
function Sn_returnFromSearchCalendar(descriptor){
  var transfer=Sn_calendarPreserve(descriptor);
  if(!transfer||transfer.phase!=="calendar"||c!=="terminarz")return false;
  P(transfer.sourceRoute,false,null,null,{searchCalendarTransfer:descriptor,searchCalendarReturn:true});return true;
}
/* Fokus po menu należy do jednej intencji, także gdy nawigacja czeka na Back
   lub load. Nowszy wybór użytkownika unieważnia również odroczoną intencję. */
var Sn_focusTarget=null,Sn_focusGeneration=0;
function Sn_cancelPaneFocus(){Sn_focusTarget=null;Sn_focusGeneration+=1}
function Sn_tryFocusPane(){
  var target=Sn_focusTarget,pane=target&&l[target.route];
  if(!target||target.route!==c||!pane||!pane.loaded||pane.frame.hidden||Sn_target?.launch&&Sn_target.route===c)return;
  if(o.body&&o.body.classList.contains("chrome-drawer-open")){Sn_cancelPaneFocus();return}
  Sn_focusTarget=null;
  try{pane.frame.focus({preventScroll:true})}catch{}
}
function Sn_plainClick(event,anchor){
  var chrome=a.VildaChrome;
  if(chrome&&typeof chrome.isPlainNavigationClick==="function")return chrome.isPlainNavigationClick(event,anchor);
  var target=String(anchor.getAttribute("target")||"").toLowerCase();
  return !event.defaultPrevented&&(event.button==null||event.button===0)&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey&&!anchor.hasAttribute("download")&&(!target||target==="_self");
}
function Sn_keepChartAddress(request){
  if(c==="start"&&request?.historyExit===a.location.href&&W()!==c)
    a.history.pushState({shellView:c,shellNavId:++Sn_navSerial},"","#/"+c);
}
function Sn_cancelRequest(keep){
  if(!Sn_request||Sn_request===keep)return;
  if(Sn_request.timer)a.clearTimeout(Sn_request.timer);
  Sn_keepChartAddress(Sn_request);
  if(Sn_request.resolve)Sn_request.resolve(false);
  Sn_request=null;
}
function Sn_closeFormulaSearch(route,reason){
  try{var pane=l[route],win=pane&&pane.frame.contentWindow;
    if(win&&win.ClcrUiWorkflow&&typeof win.ClcrUiWorkflow.closeSearch==="function")win.ClcrUiWorkflow.closeSearch(reason);
  }catch{}
}
function Sn_quietClose(route,descriptor){
  Sn_closeFormulaSearch(route,"shell-route-departure");
  // The expanded reminders workspace and cards opened from it live in top,
  // independently of the outgoing route's iframe.
  var transfer=Sn_calendarPreserve(descriptor);
  if(!transfer)Sn_calendarTransfer=null;
  try{if(a.VildaAuthUI&&typeof a.VildaAuthUI.closeSearchNavigation==="function")transfer?a.VildaAuthUI.closeSearchNavigation({searchCalendarTransfer:descriptor}):a.VildaAuthUI.closeSearchNavigation()}catch{}
  try{var pane=l[route],win=pane&&pane.frame.contentWindow;
    if(win&&win.VildaAuthUI&&typeof win.VildaAuthUI.hide==="function")win.VildaAuthUI.hide(transfer?{shellNavigation:true,searchCalendarTransfer:descriptor}:{shellNavigation:true});
  }catch{}
}
function Sn_href(route,href){
  if(!href)return null;
  try{var url=new a.URL(String(href),a.location.href);
    if(url.origin!==a.location.origin||O(url.pathname+url.search+url.hash)!==route||(!url.search&&!url.hash))return null;
    return url.pathname+url.search+url.hash;
  }catch{return null}
}
// The active Start iframe must retain layout and animation frames during restore.
// The opaque shell loader owns presentation and the covered iframe cannot take input.
function Sn_coverHome(target,pane,doc){
  if(target.cover!==pane){
    target.cover=pane;
    pane.frame.inert=true;
    z();
  }
  if(!doc||target.coverDocument===doc)return;
  target.coverListeners?.abort();
  target.coverDocument=doc;
  target.coverListeners=new a.AbortController();
  function ready(){
    // Rendering the home screen can itself announce a screen change.
    a.queueMicrotask(function(){if(Sn_target===target&&pane.frame.contentDocument===doc)Sn_deliverTarget()});
  }
  for(var event of ["vilda:home-screen-changed","vilda:main-session-restored","vilda:initial-main-session-restore-settled",
                    "vilda:auth-boot-settled","vilda:auth-hidden","vildaProAccessChanged","vilda:guest-mode-changed"]){
    doc.addEventListener(event,ready,{signal:target.coverListeners.signal});
  }
}
function Sn_retryHome(target){
  if(Sn_target!==target||c!==target.route)return;
  var owner=Sn_hasHomeNavigation()?Sp_account(a):null;
  if(owner)target.owner=owner;
  else Sn_clearTarget();
  B(target.route);
}
function Sn_failHome(target,pane,doc){
  if(pane.homeLaunchFailed&&target.failedDocument===doc&&target.cover===pane)return;
  Sn_coverHome(target,pane,doc);
  target.failedDocument=doc;
  pane.homeLaunchFailed=true;
  Sp_invalidate();
  Lt(target.route,function(){Sn_retryHome(target)});
  var message=N()?.querySelector(".app-shell-error__msg");
  if(message)message.textContent="Nie udało się przygotować ekranu Start.";
  st();a.VildaChrome?.refreshPatientChip?.();
}
function Sn_revealHome(target){
  var pane=target.cover;
  if(!pane)return;
  target.cover=null;target.coverDocument=null;
  target.coverListeners?.abort();
  pane.frame.inert=false;
  if(l[c]===pane&&pane.loaded)X();
  if(pane.homeLaunchFailed){
    pane.homeLaunchFailed=false;
    // showStart can still fail synchronously. Re-evaluate the live visit
    // after that attempt, without replaying any action from the error screen.
    Promise.resolve().then(function(){
      if(l[c]===pane&&pane.loaded&&!pane.homeLaunchFailed){st();a.VildaChrome?.refreshPatientChip?.()}
    });
  }
}
function Sn_clearTarget(){
  var previous=Sn_target;
  Sn_target=null;
  if(!previous)return;
  if(previous.timer)a.clearTimeout(previous.timer);
  Sn_revealHome(previous);
}
function Sn_deliverTarget(){
  var target=Sn_target,pane=target&&l[target.route];
  if(!target||target.delivered||target.route!==c||!pane||pane.frame.hidden)return;
  if(!pane.loaded){if(target.launch)Sn_coverHome(target,pane,null);return}
  try{var win=pane.frame.contentWindow,doc=pane.frame.contentDocument,generation=pane.navigationGeneration;
    function isCurrent(){
      try{return Sn_target===target&&target.route===c&&l[target.route]===pane&&pane.loaded&&!pane.frame.hidden&&pane.frame.isConnected!==false&&pane.navigationGeneration===generation&&pane.frame.contentWindow===win&&pane.frame.contentDocument===doc&&win.document===doc}catch{return false}
    }
    if(target.launch){
      var view=doc.querySelector("[data-vhome-screen]")?.dataset.vhomeScreen;
      var account=Sp_account(win),booted=win.VildaAuthUI?.isBootReady?.();
      var shellOwnsClick=Sp_sameAccount(a,target.owner);
      var sameOwner=shellOwnsClick&&(!account||account.userId===target.owner.userId);
      var authVisible=doc.body?.classList.contains("vilda-auth-embedded-open")&&
        (doc.documentElement.classList.contains("vilda-auth-locked")||sameOwner&&account);
      // hasAccess() can be false while a cold pane still verifies a Pro token.
      // A settled free account agrees in both documents, or sign-out ended the click.
      var freeAccount=sameOwner&&account&&win.VildaProAccess?.getDisplayState?.()==="free"&&
        a.VildaProAccess?.getDisplayState?.()==="free";
      var signedOut=!shellOwnsClick&&!Sp_account(a)&&(Sp_sessionUnavailable(win)||win.VildaVault?.isUnlocked?.()===false);
      if(authVisible||!view&&booted&&(signedOut||freeAccount)){
        Sn_clearTarget();Sn_tryFocusPane();return;
      }
      if(target.failedDocument&&target.failedDocument!==doc){target.failedDocument=null;target.deadline=Date.now()+ht}
      if(!sameOwner){
        // A delayed click from a previous account cannot reveal its old chart.
        Sn_failHome(target,pane,doc);return;
      }
      // Switching from the directory to the launcher only changes the two
      // landing panels. A chart or draft still needs its restored editor to
      // decide whether the user can leave it.
      var landingOnly=account&&!target.office&&(view==="office"||view==="start");
      if(!landingOnly&&(!account||!view||view==="loading"||win.__vildaPersistRestoring||win.VildaDataImportExport?.isMainSessionRestorePending?.())){
        if(Date.now()>=target.deadline){Sn_failHome(target,pane,doc);return}
        Sn_coverHome(target,pane,doc);
        if(!target.timer)target.timer=a.setTimeout(function(){
          target.timer=0;if(Sn_target===target)Sn_deliverTarget();
        },C);
        return;
      }
      // The editor may ask the user to keep its draft. Let that dialog own the
      // visible document; otherwise showStart commits the landing screen synchronously.
      Sn_revealHome(target);
      if(!target.office||!Ss_patientId())win.VildaHomeGabinet?.showStart(target.office?"office":"launch",target.office);
      if(Sn_target===target)Sn_clearTarget();
      Sn_tryFocusPane();return;
    }
    target.delivered=true;
    win.dispatchEvent(new (win.CustomEvent||a.CustomEvent)("vilda:shell-navigate-target",{detail:{href:target.href,isCurrent:isCurrent}}));
  }catch{if(target.launch&&Sn_target===target)Sn_failHome(target,pane,pane.loadedDocument);else target.delivered=false}
}
function Sn_setTarget(route,state,force,preservePane){
  var key=state?String(state.shellNavId)+"|"+route+"|"+(state.shellHref||""):null;
  // Returning to an activated source restores its live pane, not the old link
  // that originally opened it. Keep only its history key; no target is replayed.
  if(preservePane){Sn_entry=key;Sn_clearTarget();return}
  if(key===Sn_entry&&!force)return;
  Sn_entry=key;
  var href=state&&state.shellView===route?Sn_href(route,state.shellHref):null;
  Sn_clearTarget();
  if(href)Sn_target={route:route,href:href,delivered:false};
  Sn_deliverTarget();
}
function Sn_entryState(route){
  var state={};
  try{state=Object.assign({},a.history.state||{});
    if(state.shellView!==route||!state.shellNavId){state.shellView=route;state.shellNavId=++Sn_navSerial;a.history.replaceState(state,"",a.location.href)}
    Sn_navSerial=Math.max(Sn_navSerial,Number(state.shellNavId)||0);
  }catch{}
  return state;
}
function Sn_owner(win){
  var pane=c&&l[c];
  try{if(pane&&pane.loaded&&!pane.frame.hidden&&pane.frame.contentWindow===win)return{route:c,pane:pane,doc:pane.frame.contentDocument}}catch{}
  return null;
}
function Sn_validAuth(auth){
  var owner=auth&&Sn_owner(auth.win);
  return !!(owner&&owner.route===auth.route&&owner.doc===auth.doc&&owner.pane.navigationGeneration===auth.generation);
}
function Sn_isAuthHistoryCurrent(win){
  return !!(Sn_auth&&Sn_auth.win===win&&Sn_validAuth(Sn_auth)&&a.history.state&&a.history.state.shellAuthId===Sn_auth.id);
}
function Sn_ensureAuthHistory(win,onBack,doc){
  var owner=Sn_owner(win);
  if(!owner||owner.doc!==doc||typeof onBack!=="function")return false;
  if(Sn_isAuthHistoryCurrent(win)){Sn_auth.onBack=onBack;return true}
  var auth={id:"auth-"+Date.now()+"-"+(++Sn_authSerial),route:owner.route,win:win,doc:doc,generation:owner.pane.navigationGeneration,onBack:onBack};
  try{var state=Object.assign({},a.history.state||{});
    state.shellView=owner.route;state.shellAuthId=auth.id;state.shellAuthOwner=owner.route;
    a.history.pushState(state,"",a.location.href);Sn_auth=auth;return true;
  }catch{return false}
}
function Sn_releaseAuthHistory(win,options){
  var auth=Sn_auth;
  if(!auth||auth.win!==win)return;
  Sn_auth=null;
  var current=a.history.state&&a.history.state.shellAuthId===auth.id;
  if(!current)return;
  if(options&&options.quiet){
    try{var state=Object.assign({},a.history.state);delete state.shellAuthId;delete state.shellAuthOwner;a.history.replaceState(state,"",a.location.href)}catch{}
    return;
  }
  Sn_pendingBack={navigation:null};
  try{a.history.back()}catch{Sn_pendingBack=null}
}
// The other clinical panes rehydrate the shared main form when activated.
var Sp_rapidPaint=null;
function Sn_leaveRapid(route){
  if(route!==c&&!Sm_leaveLab())return false;
  Sp_rapidPaint=null;
  const clinical = a.VildaHomeLegacyClinical;
  if(clinical?.blocked(route,Gp_w(c))){
    clinical.explain(Gp_w(c));
    return false;
  }
  if(c!=="start"||route===c)return true;
  var win=Gp_w("start"),home=win?.__VILDA_HOME_GABINET_PREVIEW__===true&&win.VildaHomeGabinet;
  if(!home?.isRapidIntake?.())return true;
  // From the rapid receipt, Lab adds results to the visit just saved: Start
  // opens that visit for completion and then navigates to Lab itself.
  if(route==="lab"&&home.addRapidLabResults?.()===true)return false;
  const enabled=Sp_enabled(o.querySelector('[data-menu-clear]'));
  if(home.leaveRapidIntake()!==true)return false;
  // Leaving Rapid synchronously shows empty tiles. Carry only the previous
  // button's appearance while the destination is restoring.
  if(enabled)Sp_rapidPaint=route;
  return true;
}
function Sn_historyEvent(){
  var route=W();
  if(c==="start"&&route!==c&&Sn_request?.openingChart){
    // The browser has already moved its history cursor. Keep Start's form
    // active until it has finished restoring, then show that same entry.
    var href=a.location.href,entry=a.history.state?.shellNavId;
    Sn_request.historyExit=href;
    Sn_request.leaveAfterRestore=function(){
      if(a.location.href===href&&a.history.state?.shellNavId===entry)Sn_historyEvent();
    };
    return;
  }
  if(!Sn_leaveRapid(route)){
    // Back/hash already changed the address. Retain the active, unsaved form.
    a.history.pushState({shellView:c,shellNavId:++Sn_navSerial},"","#/"+c);
    return;
  }
  var state=Sn_entryState(route),auth=Sn_auth,pending=Sn_pendingBack;
  Sn_pendingBack=null;
  var left=auth&&state.shellAuthId!==auth.id;
  var transfer=Sn_calendarTransfer,returning=!!(Sn_calendarCurrent(transfer)&&transfer.phase==="calendar"&&c==="terminarz"&&route===transfer.sourceRoute&&state.shellNavId===transfer.sourceEntry);
  var queued=pending&&pending.navigation,descriptor=queued&&queued.options&&queued.options.searchCalendarTransfer;
  if(returning)descriptor=transfer.descriptor;
  else if(route!==(transfer&&transfer.sourceRoute)||!Sn_calendarPreserve(descriptor))descriptor=null;
  if(w(route,null,descriptor)===false){
    a.history.pushState({shellView:c,shellNavId:++Sn_navSerial},"","#/"+c);
    return;
  }
  Sn_setTarget(route,state,false,returning||!!(descriptor&&transfer&&route===transfer.sourceRoute));
  if(returning)Sn_calendarResume(transfer);
  if(!pending&&left&&Sn_auth===auth&&Sn_validAuth(auth)){
    Sn_auth=null;
    try{auth.onBack()}catch{}
    if(!Sn_auth){Sn_cancelRequest();b=null}
  }
  if(pending&&pending.navigation){
    var next=pending.navigation,focus=next.options&&next.options.focusPane&&next.options.focusGeneration===Sn_focusGeneration;
    P(next.route,next.push,next.href,next.request,{focusPane:!!focus,launchOwner:next.options?.launchOwner,office:next.options?.office,searchCalendarTransfer:next.options&&next.options.searchCalendarTransfer,searchCalendarReturn:next.options&&next.options.searchCalendarReturn});
  }else if(pending){Sn_cancelRequest();b=null}
  var current=a.history.state;
  if(current&&current.shellAuthId&&(!Sn_auth||!Sn_isAuthHistoryCurrent(Sn_auth.win))){
    try{var clean=Object.assign({},current);delete clean.shellAuthId;delete clean.shellAuthOwner;a.history.replaceState(clean,"",a.location.href)}catch{}
  }
}
// A standalone preview may arrive with its original deep link. Consume that
// already requested path once on the matching pane, before its native boot.
function Sn_initialPaneSrc(route){
  var normal=d[route].src;
  if(a.__VILDA_HOME_GABINET_PREVIEW__!==true)return normal;
  try{
    var state=a.history.state;
    if(state?.shellView!==route||typeof state.homePreviewPaneTarget!=="string")return normal;
    var url=new a.URL(state.homePreviewPaneTarget,a.location.href),expected=new a.URL(normal,a.location.href);
    var clean=Object.assign({},state);delete clean.homePreviewPaneTarget;
    a.history.replaceState(clean,"",a.location.href);
    if(url.origin!==expected.origin||url.pathname!==expected.pathname)return normal;
    url.searchParams.set("embedded","1");
    return url.pathname+url.search+url.hash;
  }catch{return normal}
}
// A standalone chart replaces its entry with Start. Only after the same
// encrypted visit is restored do we push DocPro, so Back stays in this shell.
function Sn_continueStandaloneVisit(reservation){
  const transport=a.VildaUiIntents,kind="docpro-visit",raw=transport?.peek(kind);
  function ownsReservation(){
    try{return a.sessionStorage.getItem(transport.reservationKey(kind))===reservation}catch{return false}
  }
  if(!raw||!ownsReservation())return;
  // A cold start unlocks the vault and restores the clinical form before it can
  // recover the visit. Mobile WebKit can take over a minute on this path.
  const entry=a.history.state?.shellNavId,deadline=Date.now()+90_000;
  const current=()=>c==="start"&&W()==="start"&&a.history.state?.shellNavId===entry&&ownsReservation();
  let ticket;
  function notice(){
    ticket?.discardExact();
    Sn_homeNotice("Nie udało się otworzyć DocPro dla tej wizyty. Sprawdź stan Karty pacjenta.");
  }
  async function resume(){
    if(!current())return;
    const win=Gp_w("start"),home=win?.VildaHomeGabinet;
    if(Date.now()>=deadline){notice();return}
    if(!win?.VildaAuthUI?.isBootReady()||!win.VildaVault?.isUnlocked()||!home?.isAvailable()||
        win.VildaDataImportExport?.isMainSessionRestorePending()||win.__vildaPersistRestoring){
      a.setTimeout(resume,C);return;
    }
    try{
      ticket??=await win.VildaUiIntents.open(kind,raw,current);
      if(!current())return;
      if(!ticket?.current()||Ss_patientId()!==ticket.value.patientId){notice();return}
      const visit=ticket.value,encounter=win.VildaHomeEncounter;
      if(visit.mode!=="browse"&&!encounter?.canSave(visit.patientId)){
        a.setTimeout(resume,C);return;
      }
      if(!await home.restoreDocproSource(visit,()=>current()&&ticket.current())||!current()){if(current())notice();return}
      if(ticket.consumeExact())P("docpro",true);
    }catch{if(current())notice()}
  }
  void resume();
}
function Sn_hasHomeNavigation(){
  if(a.__VILDA_HOME_GABINET_PREVIEW__!==true)return false;
  try{return !!(a.VildaProAccess?.hasAccess()||Gp_w("start")?.VildaHomeGabinet?.isAvailable?.())}catch{return false}
}
// A window open on Start (editor or dialog of the open chart) owns its draft
// and its Back entry. Chart actions from another document leave it alone.
function Sn_startFormOpen(){
  try{return Gp_w("start")?.VildaHomePatientNative?.hasOpenInlineEditor?.()===true}catch{return false}
}
var Sn_homeDirectory=null,Sn_homeReturn=null;
function Sn_forgetDirectory(){
  var directory=Sn_homeDirectory;
  Sn_homeDirectory=null;
  if(directory)directory.doc.removeEventListener("vilda:auth-hidden",directory.close);
}
function Sn_claimHomeDirectory(win){
  var directory=Sn_homeDirectory;
  if(!directory||c!=="start"||win!==Gp_w("start")||win.document!==directory.doc)return false;
  Sn_forgetDirectory();return true;
}
function Sn_watchHomeDirectory(win){
  Sn_forgetDirectory();
  var from=Sn_homeReturn;
  if(!from||from.route!==b)return;
  var directory={doc:win.document,close:function(){
    if(Sn_homeDirectory!==directory)return;
    Sn_forgetDirectory();
    if(c!=="start"||Sn_homeReturn!==from)return;
    Sn_homeReturn=null;b=null;
    if(Sp_sameAccount(a,from.owner))P(from.route,false);
  }};
  Sn_homeDirectory=directory;
  directory.doc.addEventListener("vilda:auth-hidden",directory.close);
}
function Sn_deferPatientCardReturn(leave){
  // Closing the chart itself cancels its active patient load. Hold the whole
  // breadcrumb action, including that close, until the chart has finished.
  if(c!=="start"||!Sn_request?.openingChart||!Ut()||typeof leave!=="function")return false;
  Sn_request.leaveAfterRestore=leave;return true;
}
function Sn_homeNotice(text){
  var win=Gp_w(c);
  try{(win?.VildaDymek||a.VildaDymek)?.pokaz(text,{ton:"uwaga"})}catch{}
}
// A directory is read-only. If the clinical form cannot safely leave the
// foreground, display the same directory there until the clinician picks a
// person. Only that later selection can replace a patient's working data.
function Sn_keepDirectoryHere(win){
  var indicator=win.VildaSaveStatusIndicator;
  if(c==="start"||!win.VildaUnsavedGuard||typeof indicator?.getCurrentDecision!=="function")return false;
  var decision=indicator.getCurrentDecision();
  return !decision?.ready||!["saved","hidden"].includes(decision.state)||win.ClcrVisitSave?.hasUnsavedMeasurement?.()===true;
}
function Sn_patientSourceAccount(source,route,owner){
  const account=source&&Sp_account(source);
  if(account)return ()=>account.userId===owner?.userId&&Sp_sameAccount(source,account);
  // Embedded reference tools can be authenticated through the session bridge.
  const bridge=!source?.VildaVault&&["homa","gh","steroidy","edu","cukrzyca"].includes(route)&&source?.VildaSession;
  return ()=>!!(owner&&bridge&&source.VildaSession===bridge&&!source.VildaVault&&
    bridge.hasSessionKey?.()&&bridge.isLoggedIn?.()&&!Sp_sessionUnavailable(source));
}
function Sn_captureVisitReturn(){
  return Sn_captureReturn(false);
}
function Sn_captureCardReturn(){
  return Sn_captureReturn(true);
}
function Sn_captureReturn(browse){
  if(!Sn_hasHomeNavigation())return null;
  const entry=l.start,home=entry?.frame?.contentWindow,doc=entry?.frame?.contentDocument;
  const source=Gp_w(c),pane=source&&Sw_capture(source),host=Sp_account(a),owner=home&&Sp_account(home);
  if(!entry?.loaded||entry.stale||!pane||!host||!owner||host.userId!==owner.userId||Gp5_obcy(home))return null;
  const sourceCurrent=Sn_patientSourceAccount(source,c,host);
  if(!sourceCurrent())return null;
  if(c==="docpro"&&Sm_captureVisitWriter(source))return null;
  const options={fromTool:c!=="start"};
  const visit=browse?home.VildaHomeGabinet?.captureCardReturn?.(options):home.VildaHomeGabinet?.captureVisitReturn?.(options);
  if(!visit||visit.patientId!==Ss_patientId())return null;
  // Changing the foreground consumes the pane ticket. The chart and account
  // must still match when the caller asks the visible form for confirmation.
  const sequence=Sp_loadSequence();
  function ownerCurrent(){
    return entry===l.start&&entry.loaded&&!entry.stale&&entry.frame.isConnected&&
      entry.frame.contentWindow===home&&entry.frame.contentDocument===doc&&
      sequence!==null&&sequence===Sp_loadSequence()&&sourceCurrent()&&Sp_sameAccount(a,host)&&Sp_sameAccount(home,owner)&&
      visit.patientId===Ss_patientId()&&visit.isCurrent();
  }
  function isCurrent(){return Sw_current(pane,source)&&ownerCurrent()}
  function open(){
    if(!isCurrent())return false;
    // Clinical dialogs own their drafts. Route navigation would close them.
    for(const document of new Set([o,source.document])){
      const dialogs=document.querySelectorAll('dialog[open],[aria-modal="true"],[data-pne-dirty="1"]');
      if(Array.from(dialogs).some(node=>!node.closest("[data-vilda-chrome-drawer]")&&node.getClientRects().length)){
        Sn_homeNotice("Dokończ lub zamknij otwarte okno przed powrotem do wizyty.");return false;
      }
    }
    return c==="start"?visit.open():Sn_homePatient("return",visit.patientId,{sourceWindow:source,visitReturn:visit});
  }
  return {patientId:visit.patientId,visitId:visit.visitId,name:visit.name,date:visit.date,isCurrent,ownerCurrent,open};
}
// P-WIZYTA-ZMIANA-PACJENTA (decyzja właściciela 2026-12-07): the phone header
// presents Start's open card on every route of the same patient and account.
function Sn_headerPatient(){
  try{
    if(Sm_startUnavailable())return null;
    const entry=l.start,home=entry?.loaded&&!entry.stale?entry.frame?.contentWindow:null;
    if(!home||Gp5_obcy(home))return null;
    const host=Sp_account(a),owner=Sp_account(home);
    if(!host||!owner||host.userId!==owner.userId)return null;
    const value=home.VildaHomeGabinet?.getHeaderPatient?.();
    return value&&value.patientId===Ss_patientId()?value:null;
  }catch{return null}
}
// P-WIZYTA-ZMIANA-PACJENTA (decyzja właściciela 2026-12-07): describes the
// visit open in Start for a question asked in another pane. Display data only.
function Sn_visitSwitch(id,intent,request){
  try{
    const entry=l.start,home=entry?.loaded&&!entry.stale?entry.frame?.contentWindow:null;
    const encounter=home&&!Gp5_obcy(home)?home.VildaHomeEncounter:null;
    if(typeof encounter?.describeVisitSwitch!=="function")return Promise.resolve(null);
    return Promise.resolve(encounter.describeVisitSwitch(id,{intent:intent==="new"?"new":"restore",
      onReturn:function(){request.returnToVisit=true}})).catch(function(){return null});
  }catch{return Promise.resolve(null)}
}
function Sn_homePatient(kind,id,options,ownSaveCurrent){
  if(!Sm_leaveLab())return Promise.resolve(false);
  options=options||{};
  if(!Sn_hasHomeNavigation()||kind!=="list"&&(typeof id!=="string"||!id))return Promise.resolve(false);
  var sourceRoute=c,source=Gp_w(c),owner=Sp_account(a),writer=source&&Sw_capture(source);
  var sourceCurrent=Sn_patientSourceAccount(source,sourceRoute,owner);
  if(!writer||!owner||!sourceCurrent()||options.sourceWindow&&options.sourceWindow!==a&&options.sourceWindow!==source){
    Sn_homeNotice("Nie można potwierdzić aktywnego konta i formularza.");
    return Promise.resolve(false);
  }
  var origin=c==="start"?b:c;
  Sn_cancelRequest();
  return new Promise(function(resolve){
    var request={origin:origin,timer:0,elapsed:0,activationReady:false,resolve:resolve,openingChart:!!ownSaveCurrent,homeSource:sourceRoute!=="start"?{route:sourceRoute,owner:owner}:null};
    Sn_request=request;
    function current(){
      return Sn_request===request&&Sp_sameAccount(a,owner)&&sourceCurrent()&&
        (!options.isCurrent||options.isCurrent()===true);
    }
    function finish(ok){
      if(Sn_request!==request)return;
      if(request.timer)a.clearTimeout(request.timer);
      if(!ok)Sn_keepChartAddress(request);
      Sn_request=null;
      if(!ok&&origin&&sourceRoute!=="start"&&request.activationReady&&c==="start"&&!request.returnToVisit){
        if(!Sp_sameAccount(a,owner)){b=null;Sn_homeReturn=null}
        else if(request.leaveAfterRestore)Sn_homeNotice("Nie udało się odtworzyć wizyty. Otwórz Kartę ponownie.");
        else Ft();
      }
      if(!ok&&request.planDiscarded)Sn_homeNotice("Dane odrzucono. Wybierz pacjenta ponownie.");
      resolve(ok);
      if(ok&&request.leaveAfterRestore&&c==="start"&&Sp_sameAccount(a,owner))request.leaveAfterRestore();
    }
    function arrive(){
      if(!current()){finish(false);return}
      if(!request.activationReady||Sn_pendingBack||c!=="start"){wait();return}
      var win=mt(),pane=win&&Sw_capture(win),scope=win&&Sp_account(win);
      if(win&&scope&&scope.userId!==owner.userId){finish(false);return}
      var screen=win&&win.document.querySelector("[data-vhome-screen]");
      // Restoring a warm frame may unwind its previous dialog history. Open
      // the directory only after that restore, just as for the selected chart.
      // With no session left to restore, the date of birth still settles later.
      if(!pane||!scope||typeof win.VildaHomeGabinet?.openPatient!=="function"||!screen||
        win.__vildaPersistRestoring||win.VildaDobAge?.restorePending?.()||win.VildaDataImportExport?.isMainSessionRestorePending?.()){wait();return}
      var isCurrent=function(){return current()&&Sw_current(pane,win)&&Sp_sameAccount(win,scope)};
      if(!isCurrent()){finish(false);return}
      if(kind==="list"){
        if(sourceRoute!=="start")Sn_watchHomeDirectory(win);
        win.VildaAuthUI.showPatientsList();finish(true);return;
      }
      if(kind==="return"){
        const visit=options.visitReturn;
        finish(visit.isCurrent()&&visit.open()===true);return;
      }
      // Before the native read begins another navigation can still cancel it.
      if(request.origin&&options.intent!=="new")request.openingChart=true;
      Promise.resolve(win.VildaHomeGabinet.openPatient(id,{intent:options.intent==="new"?"new":"browse",
        section:options.section,restoreLatest:options.restoreLatest===true,savedRow:ownSaveCurrent&&options.savedRow,focusNoteId:options.focusNoteId,keepOpenChart:options.keepOpenChart===true,onApply:options.onApply,isCurrent:isCurrent,
        visitEnd:request.visitEnd||null,onVisitReturn:function(){request.returnToVisit=true}})).then(function(ok){
          finish(ok===true&&isCurrent());
        }).catch(function(){finish(false)});
    }
    function wait(){
      request.elapsed+=C;
      if(request.elapsed>=ht){Sn_homeNotice("Nie udało się przygotować karty pacjenta. Spróbuj ponownie.");finish(false);return}
      request.timer=a.setTimeout(activate,C);
    }
    function activate(){
      try{arrive()}catch{finish(false)}
    }
    function navigate(){
      if(!current()||!Sw_current(writer,source)||ownSaveCurrent&&!ownSaveCurrent()){finish(false);return}
      if(sourceRoute==="start")request.activationReady=true;
      else P("start",true,null,request);
      activate();
    }
    try{
      if(kind==="list"&&source.VildaAuthUI?.showPatientsList&&Sn_keepDirectoryHere(source)){
        source.VildaAuthUI.showPatientsList();finish(true);return;
      }
      if(!ownSaveCurrent&&sourceRoute!=="start"&&kind!=="list"&&
        (id!==Ss_patientId()||options.intent==="new"||options.restoreLatest===true)&&Sn_keepDirectoryHere(source)){
        if(source.document.querySelector(".vug-backdrop")){finish(false);return}
        // P-WIZYTA-ZMIANA-PACJENTA: the visit open in Start is ended in this pane's
        // single question. Start then loads the next person without asking again.
        // A discard answered here is handed to Start too (decyzja właściciela 2026-12-08).
        Sn_visitSwitch(id,options.intent,request).then(function(visit){
          if(!current()||source.document.querySelector(".vug-backdrop")){finish(false);return}
          // P-PRO-HISTORY: data of another plan are gone before Start loads the person.
          const plan=source.VildaSaveStatusIndicator.getCurrentDecision()?.planConflict==="draft";
          source.VildaUnsavedGuard.run({reason:"load",openVisit:visit||void 0,
            onProceed:function(){if(visit)request.visitEnd=visit;navigate()},
            onDiscard:function(shown){request.planDiscarded=plan;if(visit){request.visitEnd=visit;try{visit.confirmDiscard?.(shown)}catch{}}navigate()},
            onCancel:function(){finish(false)}});
        },function(){finish(false)});
        return;
      }
      navigate();
    }catch{finish(false)}
  });
}
function Sn_openPatient(kind,id,onTimeout,tab){
  var origin=c&&c!=="start"?c:Sn_request?Sn_request.origin:null;
  Sn_cancelRequest();
  var request={id:++Sn_requestSerial,origin:origin,timer:0,elapsed:0,started:false,activationReady:false};
  Sn_request=request;
  P("start",c!=="start",null,request);
  function retry(){
    if(Sn_request!==request)return;
    request.timer=0;
    var win=request.activationReady&&!Sn_pendingBack&&c==="start"?mt():null;
    if(win)try{
      // P-POWLOKA-KARTA-ZAKLADKA (LAB-HISTORIA PR3): karta otwierana od razu na wskazanej zakładce
      // (pasek „Poprzednie wyniki” → „Badania”); bez zakładki wywołanie bez zmian (testy porównują argumenty).
      if(kind==="card"&&typeof win.VildaAuthUI.showPatientCard==="function")tab?win.VildaAuthUI.showPatientCard(String(id),null,null,{activeTab:tab}):win.VildaAuthUI.showPatientCard(String(id));
      else if(kind==="list"){var document=win.document;win.VildaAuthUI.showPatientsList(function(data){
        if(Sn_request!==request||c!=="start"||!l.start||l.start.frame.contentWindow!==win||l.start.frame.contentDocument!==document)return;
        if(data)try{win.applyLoadedData(data)}catch{}
        try{win.VildaChrome&&typeof win.VildaChrome.refreshPatientChip==="function"&&win.VildaChrome.refreshPatientChip()}catch{}
        a.setTimeout(function(){try{a.VildaChrome&&typeof a.VildaChrome.refreshPatientChip==="function"&&a.VildaChrome.refreshPatientChip()}catch{}},250);
      })}
      else throw new Error("patient API not ready");
      request.started=true;return;
    }catch{}
    request.elapsed+=C;
    if(request.elapsed>=ht){Sn_request=null;if(typeof onTimeout==="function")try{onTimeout()}catch{}return}
    request.timer=a.setTimeout(retry,C);
  }
  retry();
}

function Nt(t,descriptor){Sn_quietClose(y(t),descriptor)}
function P(t,e,href,request,options){
  t=y(t);
  // A chart opened from a tool or its own save reads the visit on Start. The
  // native restore briefly clears measurements before applying that snapshot.
  // Keep the latest menu choice until the chart owns its complete form.
  if(!request&&c==="start"&&t!==c&&Sn_request?.openingChart){
    var generation=Sn_focusGeneration;
    Sn_request.leaveAfterRestore=function(){
      P(t,e,href,null,Object.assign({},options,{focusPane:!!options?.focusPane&&Sn_focusGeneration===generation}));
    };
    return;
  }
  if(!Sn_leaveRapid(t))return;
  // A clinician may reach Lab through another tool. Preserve the last active
  // clinical form while its pane still owns it, including edits made in DocPro.
  if(t!==c&&(c==="start"||c==="docpro")){
    var source=Gp_w(c),home=l.start?.frame?.contentWindow?.VildaHomeGabinet;
    if(source&&home?.prepareLabEntry&&home.prepareLabEntry(source,t==="lab")===false&&t==="lab")return;
  }
  Sn_cancelRequest(request);Sn_cancelPaneFocus();
  var transfer=Sn_calendarNavigation(t,href,options),descriptor=transfer&&transfer.descriptor,returning=!!(transfer&&options&&options.searchCalendarReturn);
  Sn_clearTarget();
  var focusPane=!!(options&&options.focusPane);
  var next={route:t,push:e,href:href,request:request,options:{focusPane:focusPane,focusGeneration:Sn_focusGeneration,launchOwner:options?.launchOwner,office:options?.office,searchCalendarTransfer:descriptor,searchCalendarReturn:returning}};
  if(Sn_pendingBack){Sn_pendingBack.navigation=next;return}
  var owned=Sn_auth&&Sn_isAuthHistoryCurrent(Sn_auth.win),same=c===t;
  if(owned&&same){
    Sn_quietClose(c,descriptor);
    Sn_pendingBack={navigation:next};
    try{a.history.back();return}catch{Sn_pendingBack=null}
  }
  // Keep the address and active form until the outgoing writer succeeds.
  var state,target;
  if(w(t,request,descriptor,function(){
    Sn_forgetDirectory();
    if(!request&&Sn_homeReturn){Sn_homeReturn=null;b=null}
    if(c&&c!==t)Sn_quietClose(c,descriptor);
    Nt(t,descriptor);b=null;
    state=returning?{shellView:t,shellNavId:transfer.sourceEntry}:same?Object.assign({},a.history.state||{}):{};
    state.shellView=t;
    state.shellNavId=returning?transfer.sourceEntry:same&&!transfer&&state.shellNavId?state.shellNavId:++Sn_navSerial;
    delete state.shellHref;delete state.shellAuthId;delete state.shellAuthOwner;
    target=Sn_href(t,href);if(target)state.shellHref=target;else if(returning&&transfer.sourceHref)state.shellHref=transfer.sourceHref;
    // A same-route calendar transfer still needs its own Back boundary.
    var replaceEntry=e===false||owned||!transfer&&(same||jt());
    try{replaceEntry?a.history.replaceState(state,"","#/"+t):a.history.pushState(state,"","#/"+t)}catch{}
    if(focusPane&&!options?.launchOwner)Sn_focusTarget={route:t};
  })===false)return false;
  if(request&&Sn_request===request){request.activationReady=true;b=request.origin;if(request.homeSource)Sn_homeReturn=request.homeSource}
  Sn_setTarget(t,state,!!target,returning);
  if(t==="start"&&options?.launchOwner){
    // This request belongs only to this click. Back restores the live working
    // pane, so never store a launch command in the browser's history entry.
    Sn_target={route:t,launch:true,office:options.office===true,owner:options.launchOwner,deadline:Date.now()+ht,delivered:false};
    if(focusPane)Sn_focusTarget={route:t};
    Sn_deliverTarget();
  }
  if(transfer&&Sn_calendarCurrent(transfer)){
    if(returning)Sn_calendarResume(transfer);else transfer.phase="calendar";
  }
}
var ht=12e3,C=150;function mt(){try{var t=l.start;if(!t||!t.loaded||!t.frame)return null;var e=t.frame.contentWindow;if(!e)return null;var r=e.VildaAuthUI&&(typeof e.VildaAuthUI.isBootReady!=="function"||e.VildaAuthUI.isBootReady())&&typeof e.VildaAuthUI.showPatientsList=="function"&&typeof e.applyLoadedData=="function"&&e.VildaVault&&typeof e.VildaVault.isUnlocked=="function"&&e.VildaVault.isUnlocked();return r?e:null}catch{return null}}function xt(onTimeout,options){
  if(Sn_hasHomeNavigation())return Sn_homePatient("list",null,options);
  Sn_openPatient("list",null,onTimeout);
}
function Ht(id,options){
  if(!id)return;
  // P-KARTA-Z-MENU: "open the card" may return to the chart Start already
  // shows. Gabinet keeps that chart; a different patient still loads.
  if(Sn_hasHomeNavigation())return Sn_homePatient("card",id,{intent:"browse",section:options?.activeTab,
    focusNoteId:options?.focusNoteId,sourceWindow:options?.sourceWindow,keepOpenChart:true});
  Sn_openPatient("card",id,null,options&&typeof options.activeTab==="string"&&options.activeTab?options.activeTab:null);
}
function Sn_openStart(options){
  if(c==="start"&&Sn_target?.launch){
    Sn_target.office=options?.office===true;
    if(options?.focusPane)Sn_focusTarget={route:"start"};
    if(Sn_target.failedDocument)Sn_retryHome(Sn_target);
    else Sn_deliverTarget();
    return;
  }
  if(c==="start"&&Sn_request?.openingChart){
    Sn_request.leaveAfterRestore=function(){Sn_openStart(options)};
    return;
  }
  var active=c==="start"&&S(),win=active&&active.w;
  if(win?.__VILDA_HOME_GABINET_PREVIEW__===true&&active.d?.querySelector("[data-vhome-screen]")&&win.VildaHomeGabinet){
    if((!options?.office||!Ss_patientId())&&win.VildaHomeGabinet.showStart(options?.office?"office":"launch",options?.office)){
      Sn_cancelRequest();Sn_clearTarget();Sn_homeReturn=null;b=null;Sn_forgetDirectory();
      if(options?.focusPane)l.start.frame.focus({preventScroll:true});
    }
    return;
  }
  P("start",true,null,null,{focusPane:!!options?.focusPane,launchOwner:Sn_hasHomeNavigation()?Sp_account(a):null,office:options?.office});
}
function Wt(t){
  var e=t.target,r=e&&e.closest?e.closest("#mobileBottomDock .mobile-bottom-dock__item[href], .sidebar-nav a[href], .chrome-drawer-nav a[href], .chrome-menu-footer a[href]"):null;
  if(!r||!Sn_plainClick(t,r))return;
  var n=O(r.getAttribute("href"));if(!n)return;
  t.preventDefault();t.stopPropagation();
  var chrome=a.VildaChrome,wasOpen=false,drawer=!!r.closest(".chrome-drawer");
  if(chrome&&typeof chrome.closeDrawer==="function")wasOpen=chrome.closeDrawer({reason:"navigation"});
  if(n==="start"&&(c==="start"&&Sn_target?.launch||!Sl_isPhone()&&!r.closest("#mobileBottomDock"))){
    Sn_openStart({focusPane:drawer&&wasOpen});return;
  }
  if(n==="start"&&c==="start"){
    var active=S(),win=active&&active.w;
    if(win&&win.__VILDA_HOME_GABINET_PREVIEW__===true&&win.VildaHomeGabinet
      &&(win.VildaHomeGabinet.showStart()||active.d.querySelector("[data-vhome-screen]")))return;
  }
  P(n,true,r.getAttribute("href"),null,{focusPane:drawer&&wasOpen});
}function pt(){Pl_bindActivity(o);o.documentElement.classList.add("vilda-shell-host");if(a.__VILDA_HOME_GABINET_PREVIEW__===true)o.documentElement.classList.add("vilda-gabinet-shell");try{a.history&&"scrollRestoration"in a.history&&(a.history.scrollRestoration="manual")}catch{}J(),o.addEventListener("scroll",function(){j(80)},{passive:!0,capture:!0}),a.addEventListener("pageshow",function(){j(40)});try{o.body&&o.body.classList.remove("js-loading")}catch{}/* P-POWLOKA-DOMYSLNA: the shell booted, so index.html may send this tab here again (circuit breaker in index.html). */try{a.sessionStorage.removeItem("vilda-start-shell-boot-v1")}catch{}Rt();var t=/^#\//.test(String(a.location.hash||"")),e=t?W():"start";
var continuingDocpro=/^#\/start\/continue-docpro\/([a-f0-9-]{32,36})$/.exec(a.location.hash);
if(continuingDocpro){t=false;e="start"}
if(a.VildaHomeLegacyClinical?.blocked(e,null)){
  e="start";t=false;
  a.setTimeout(function(){a.VildaHomeLegacyClinical.explain()},0);
}
if(!t)try{a.history.replaceState({shellView:e},"","#/"+e)}catch{}w(e),Sn_setTarget(e,Sn_entryState(e)),v();if(continuingDocpro)Sn_continueStandaloneVisit(continuingDocpro[1]);Sl_noteMode();Sl_watchGeometry();o.addEventListener("vilda:phone-layout-changed",Sl_phoneLayout);a.addEventListener("pointerdown",Sn_cancelPaneFocus,!0),a.addEventListener("keydown",Sn_cancelPaneFocus,!0),o.addEventListener("click",Wt,!0),a.addEventListener("popstate",Sn_historyEvent),a.addEventListener("hashchange",function(){var i=String(a.location.hash||"").match(/^#\/([a-z]+)/);i&&Object.prototype.hasOwnProperty.call(d,i[1])&&Sn_historyEvent()}),a.addEventListener("vilda:ga-ready",function(){c&&ot(c)});try{typeof a.Proxy=="function"&&!a.VildaSaveStatusIndicator&&(a.VildaSaveStatusIndicator=new a.Proxy({},{get:function(i,u){var s=Dt();if(s!=null){var f=s[u];return typeof f=="function"?f.bind(s):f}if(u==="getState")return function(){return"hidden"}}}))}catch{}a.addEventListener("resize",Sl_resize),a.addEventListener("resize",Mz),a.addEventListener("orientationchange",Sl_orientation),a.visualViewport&&a.visualViewport.addEventListener&&a.visualViewport.addEventListener("resize",Sl_viewportResize),a.addEventListener("pageshow",function(){v(),c&&w(c)}),o.addEventListener("visibilitychange",function(){o.hidden||(v(),Y(),ft(),Pl_schedule())}),a.addEventListener("storage",function(i){try{if(i&&(i.key==="vildaCurrentPatientId"||i.key==="vilda:sharedLoadSeq"))Sm_dirty();if(!i||i.key!=="vilda:sharedLoadSeq")return;var u=String(i.newValue||""),s=u.lastIndexOf(":");if(s<=0)return;var f=u.slice(0,s),h="";try{var L=a.VildaPersistence;L&&typeof L.getTabId=="function"&&(h=L.getTabId()),!h&&a.sessionStorage&&(h=a.sessionStorage.getItem("vildaTabIdV1")||"")}catch{h=""}if(!h||f!==h)return;It()}catch{}});var r=0,n=a.setInterval(function(){et(c),Sl_watchGeometry(),v(),r+=1,r>12&&a.clearInterval(n)},150)}o.readyState==="loading"?o.addEventListener("DOMContentLoaded",pt):pt();function Ft(fallback){
  var route=Ut(),wasHome=!!Sn_homeReturn;
  if(route&&route!=="start"&&Object.hasOwn(d,route))return P(route,!wasHome)!==false;
  b=null;Sn_homeReturn=null;Sn_forgetDirectory();
  if(typeof fallback==="function")try{fallback()}catch{}
  return false;
}
function Ut(){
  if(Sn_homeReturn&&(c!=="start"||b!==Sn_homeReturn.route||!Sp_sameAccount(a,Sn_homeReturn.owner))){
    b=null;Sn_homeReturn=null;Sn_forgetDirectory();
  }
  return b||null;
}a.VildaShell={discardSavedPaneForUpdate:Su_discardSavedPane,getPatientContextToken:Sc_token,getVisitEpoch:function(){return Sc_visitEpoch},afterRapidClear:Ss_afterRapidClear,captureVisitReturn:Sn_captureVisitReturn,captureCardReturn:Sn_captureCardReturn,getLabClearState:Sm_labClearState,getSignOutSource:Sm_signOutSource,isLabVisitRenewing:Sm_labVisitRenewing,canReplaceLabOwner:Sm_canReplaceLabOwner,captureLabReturn:Sm_captureLabReturn,getHeaderPatient:Sn_headerPatient,captureHomeVisitWriter:Sm_captureVisitWriter,parkMenuVisit:Sm_parkMenuVisit,getMenuVisitState:Sm_menuVisitState,isMenuReceiptCurrent:Sm_receiptCurrent,isMenuSaveCurrent:function(ticket){return Sm_saving?.ticket===ticket&&Sm_visitCurrent(ticket)},isMenuSaving:Sm_isMenuSaving,canSaveMenuVisit:function(){return !!Sm_availableVisit()},captureDocumentationBinding:Sm_captureDocumentationBinding,captureActiveHomeDocumentationBinding:Sm_captureActiveHomeDocumentationBinding,getSidebarPresentation:Sm_presentation,isStartUnavailable:Sm_startUnavailable,canClearLockedSessionIdentity:Sw_identityCleanup,captureSessionWriter:Sw_capture,isSessionWriterCurrent:Sw_current,confirmsStartDraft:Sw_confirmsStartDraft,confirmsRenalDraft:Sw_confirmsRenalDraft,confirmsReturnDraft:Sw_confirmsReturnDraft,confirmsDocproDraft:Sw_confirmsDocproDraft,captureSessionWriterMessage:Sw_message,isSessionWriterMessageCurrent:Sw_messageCurrent,navigate:P,openStart:Sn_openStart,getCurrentRoute:function(){return c},returnFromSearchCalendar:Sn_returnFromSearchCalendar,reloadForAppUpdate:Su_reloadForAppUpdate,isAppUpdateReloadPending:Su_isAppUpdateReloadPending,isPatientDocumentsSourceCurrent:Dpd_isSourceCurrent,protokolPanelu:1,removeUserWaiting:Bkr_czekanieUsuwania,cancelPendingPaneFocus:Sn_cancelPaneFocus,show:w,reload:B,routes:d,claimHomeDirectory:Sn_claimHomeDirectory,hasHomePatientNavigation:Sn_hasHomeNavigation,hasOpenStartForm:Sn_startFormOpen,openHomePatient:function(id,options){return Sn_homePatient("card",id,options)},openPatientsInStart:xt,openPatientCardInStart:Ht,keyForHref:O,returnFromPatientCard:Ft,deferPatientCardReturn:Sn_deferPatientCardReturn,peekPatientReturnRoute:Ut,ensureAuthHistory:Sn_ensureAuthHistory,releaseAuthHistory:Sn_releaseAuthHistory,isAuthHistoryCurrent:Sn_isAuthHistoryCurrent}})(window);
