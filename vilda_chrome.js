(function(r){"use strict";if(!r||r.VildaChrome&&r.VildaChrome.__vildaChrome)return;var q="1.0.0",b=[{title:"Pacjent",hideDrawerTitle:!0,items:[{id:"saveDataBtnSidebar",label:"Zapisz dane",icon:"save",role:"button",ariaDisabled:!0,tip:"Aby zapisa\u0107 dane, wprowad\u017A imi\u0119, wiek, wzrost i wag\u0119."},{id:"addVisitNoteBtnSidebar",label:"Dodaj notatk\u0119 do wizyty",icon:"sticky-note",role:"button",authOnly:!0,ariaDisabled:!0,tip:'Aby doda\u0107 notatk\u0119 do wizyty, najpierw wczytaj pacjenta z listy \u201EPacjenci\u201D lub zapisz nowego pacjenta (\u201EZapisz dane\u201D). Notatka kotwiczy si\u0119 do konkretnej osoby w bazie.'},{id:"patientDocumentsBtnSidebar",label:"Dokumenty pacjenta",icon:"files",role:"button",ariaDisabled:!0,tip:"Dokumenty pacjenta s\u0105 dost\u0119pne na stronie Start i DocPro."},{id:"patientsListBtnSidebar",label:"Pacjenci",icon:"users",role:"button",authOnly:!0,tip:"Zaloguj si\u0119, aby przegl\u0105da\u0107 baz\u0119 pacjent\xF3w."}]},{title:"Narz\u0119dzia",items:[{href:"index.html",label:"Start",icon:"home"},{href:"docpro.html",label:"DocPro",icon:"stethoscope",cls:"pro-link"},{href:"kalkulator-gh.html",label:"Dawka GH / IGF-1",icon:"syringe"},{href:"homa-ir.html",label:"HOMA-IR",icon:"calculator"},{href:"kalkulator-klirens.html",label:"Klirens",icon:"droplets"},{href:"steroidy.html",label:"Steroidy",icon:"pill"},{href:"przelicznik-jednostek.html",label:"Jednostki lab.",icon:"flask-conical"},{href:"materialy-edukacyjne.html",label:"Wiedza",icon:"book-open"}]},{title:"Konto",items:[{href:"notatki.html",label:"Notatki",icon:"file-text",cls:"pro-link"},{href:"terminarz.html",label:"Terminarz",icon:"calendar",cls:"pro-link"},{href:"ustawienia.html",label:"Ustawienia",icon:"settings"}]}],W=["ngenla-instrukcja.html","genotropin-instrukcja.html","omnitrope-instrukcja.html","przelicznik-doposilkowy-instrukcja.html","cukrzyca.html"],o=r.document;if(!o)return;var V="vilda-vt-dir";function U(){try{var e=r.sessionStorage&&r.sessionStorage.getItem(V);if(!e)return null;var t=JSON.parse(e);return!t||t.d!=="forward"&&t.d!=="back"||typeof t.t!="number"||Date.now()-t.t>4e3?null:t.d==="forward"?"vilda-forward":"vilda-back"}catch{return null}}function z(){try{r.sessionStorage&&r.sessionStorage.removeItem(V)}catch{}}function G(e,t){try{t&&e&&e.types&&typeof e.types.add=="function"&&e.types.add(t)}catch{}}try{r.addEventListener&&(r.addEventListener("pageswap",function(e){try{if(!e||!e.viewTransition)return;if(he()){typeof e.viewTransition.skipTransition=="function"&&e.viewTransition.skipTransition();return}G(e.viewTransition,U())}catch{}}),r.addEventListener("pagereveal",function(e){try{var t=U();if(!e||!e.viewTransition){z();return}if(he()){typeof e.viewTransition.skipTransition=="function"&&e.viewTransition.skipTransition(),z();return}o.body&&o.body.classList&&o.body.classList.remove("js-loading"),G(e.viewTransition,t),z()}catch{z()}}))}catch{}var Y=!1,K=!1,Z=!1,X="";function g(e){return e==null?"":String(e).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}function ge(){try{var e=r.location&&r.location.pathname||"",t=e.lastIndexOf("/"),a=t>=0?e.substring(t+1):e;return a||"index.html"}catch{return"index.html"}}function we(e){return e==="materialy-edukacyjne.html"?!0:W.indexOf(e)!==-1}function J(e){if(!e)return"?";for(var t=String(e).trim().split(/\s+/),a="",n=0;n<t.length&&a.length<2;n++)t[n].length&&(a+=t[n].charAt(0).toUpperCase());return a||"?"}var Se='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 0 0-16 0"/></svg>',Fe='<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="8.5" cy="10.5" r="1.9"/><path d="M5.6 15.5c.3-1.2 1.5-2 2.9-2s2.6.8 2.9 2"/><path d="M13.5 10.5h4"/><path d="M13.5 14h4"/></svg>';function B(e){try{if(r.lucide&&typeof r.lucide.createIcons=="function")return r.lucide.createIcons({root:e||o}),!0}catch{}return!1}function We(){var e=0,t=20;function a(){B()||e++>=t||setTimeout(a,150)}o.readyState==="loading"?o.addEventListener("DOMContentLoaded",a):a(),r.addEventListener&&r.addEventListener("load",function(){B()},{once:!0})}var be="vildaChromeAuthOnlyVisible";function $(){try{return r.sessionStorage&&r.sessionStorage.getItem(be)==="1"}catch{return!1}}var ie="vildaChromeUiSnapV1";function ke(){try{var e=r.sessionStorage&&r.sessionStorage.getItem(ie);return e?JSON.parse(e):null}catch{return null}}function Q(e){try{var t=ke()||{};for(var a in e)Object.prototype.hasOwnProperty.call(e,a)&&(t[a]=e[a]);r.sessionStorage.setItem(ie,JSON.stringify(t))}catch{}}function oe(){try{r.sessionStorage.removeItem(ie)}catch{}}var D=!1,xe=null;function Ge(){xe||(xe=setTimeout(function(){D||(D=!0,_())},4e3))}function Ee(){return o.querySelector("aside[data-vilda-chrome-sidebar]")||o.querySelector("aside.sidebar")}function Ye(e){var t=[];e.id&&t.push('id="'+g(e.id)+'"'),t.push('href="'+g(e.href||"#")+'"');var a=["sidebar-link"];e.cls&&a.push(e.cls),e.authOnly&&a.push("auth-only-item"),t.push('class="'+a.join(" ")+'"'),e.role&&t.push('role="'+g(e.role)+'"'),e.ariaDisabled&&t.push('aria-disabled="true"'),e.authOnly&&t.push('data-auth-only="true"'),e.authOnly&&!$()&&t.push('style="display:none"'),e.tip&&t.push('data-tip="'+g(e.tip)+'"');var n=["<li>","  <a "+t.join(" ")+">",'    <span class="sidebar-icon" data-lucide="'+g(e.icon||"circle")+'" aria-hidden="true"></span>','    <span class="sidebar-label">'+g(e.label)+"</span>","  </a>",e.extraHTML||"","</li>"].join("");return n}/* P-HEADER-MENU-SEARCH: the header opens the existing Reminders Search.
   Drafts live only in memory, belong to one unlocked account, and follow the
   same privacy mask. Native chips remain hidden state carriers for the shell. */
var Ch_statusAnchor=null,Ch_searchDraft="",Ch_searchOwner=null,Ch_searchSequence=0,Ch_searchPending=false,Ch_searchReturn=null;
var Ch_privacyApi=null,Ch_privacyUnsubscribe=null,Ch_bound=false,Ch_vaults=[];
var Ch_saveDocument=null,Ch_saveChip=null,Ch_saveObserver=null,Ch_saveCleanup=[],Ch_saveRefreshTimer=null;
var Ch_startupChecked=false,Ch_startupView=null;
function Ch_searchIcon(size){size=size===18?18:20;return '<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.8 4.8"/></svg>'}
function Ch_searchMarkup(){return '<div id="vildaHeaderSearch" class="chrome-header-search"><button type="button" id="vildaHeaderSearchBtn" class="chrome-header-search-btn" aria-label="Szukaj" aria-haspopup="dialog">'+Ch_searchIcon()+'</button></div>'}
function Ch_saveMarkup(){
  return '<button type="button" id="vildaHeaderSaveStatus" class="chrome-header-save-status" data-header-save-status data-menu-save-status data-save-state="hidden" aria-haspopup="dialog" aria-expanded="false" aria-hidden="true" hidden>'+
    '<span class="chrome-menu-save-dot" data-header-save-icon aria-hidden="true"></span>'+
    '<span class="chrome-header-save-lines">'+
      '<span class="chrome-header-name"><span class="chrome-header-patient-line" data-header-patient-line hidden></span><span data-header-surname hidden></span></span>'+
      '<span class="chrome-header-meta"><span class="chrome-header-birth" data-header-birth hidden><span class="chrome-header-prefix">ur. </span><span data-header-date></span></span>'+
      '<span data-menu-save-label data-header-save-label aria-live="polite"></span><span data-header-brief aria-hidden="true"></span></span>'+
    '</span></button>';
}
function Ch_attr(node,name,value){if(node&&node.getAttribute(name)!==String(value))node.setAttribute(name,String(value))}
function Ch_sameOwner(left,right){return !!(left&&right&&left.vault===right.vault&&left.userId===right.userId)}
function Ch_resetSearch(){
  Ch_searchDraft="";Ch_searchOwner=null;Ch_searchSequence++;Ch_searchPending=false;Ch_searchReturn=null;
  if(typeof Ch_openSearch.cancelPending==="function")Ch_openSearch.cancelPending();
}
function Ch_privacyHidden(){
  try{if(r.VildaRemindersPrivacy&&typeof r.VildaRemindersPrivacy.isHidden==="function")return !!r.VildaRemindersPrivacy.isHidden()}catch{}
  return !!(o.documentElement&&o.documentElement.classList.contains("vilda-reminders-private"));
}
function Ch_bindPrivacy(){
  var api=r.VildaRemindersPrivacy;if(api===Ch_privacyApi)return;
  if(typeof Ch_privacyUnsubscribe==="function")Ch_privacyUnsubscribe();Ch_privacyUnsubscribe=null;Ch_privacyApi=api;
  if(api&&typeof api.subscribe==="function")Ch_privacyUnsubscribe=api.subscribe(Ch_refreshSearch);
}
function Ch_refreshSearch(){
  var owner=Cm_menuOwner();
  if(!Ch_sameOwner(owner,Ch_searchOwner)){Ch_resetSearch();Ch_searchOwner=owner}
  var button=o.getElementById("vildaHeaderSearchBtn"),masked=Ch_privacyHidden();if(!button)return;
  Ch_attr(button,"data-private",masked);
  Ch_attr(button,"title",!owner?"Zaloguj si\u0119, aby wyszukiwa\u0107 wpisy pacjent\u00f3w.":masked?"Otw\u00f3rz Szukaj, aby zmieni\u0107 widoczno\u015b\u0107 danych.":"Szukaj we wszystkich wpisach");
}
function Ch_searchControl(){
  return o.getElementById("vildaHeaderSearchBtn");
}
/* Native search replaces its dialog during a patient/calendar handoff. Keep
   the header origin until the final search closes; never focus through a new
   dialog or the patient card that is being opened. */
function Ch_restoreSearchFocus(){
  var origin=Ch_searchReturn;if(!origin)return;
  var restore=function(){
    if(Ch_searchReturn!==origin||!Cm_sameMenuOwner(origin.owner))return;
    if(o.documentElement.classList.contains("vilda-auth-locked")||o.body.classList.contains("chrome-drawer-open"))return;
    var overlays=o.querySelectorAll('#vilda-auth-ui-root,.vilda-logout-overlay,.ww-onboarding-overlay.is-open,[aria-modal="true"],.vilda-reminders-modal-overlay,dialog[open]');
    if(Array.prototype.some.call(overlays,Cm_visible))return;
    var control=Ch_searchControl();Ch_searchReturn=null;
    if(control&&control.isConnected)control.focus({preventScroll:true});
  };
  if(typeof r.requestAnimationFrame==="function")r.requestAnimationFrame(restore);else setTimeout(restore,0);
}
function Ch_waitSearchBoot(ui,owner,sequence,href,target){
  if(typeof ui.isBootReady!=="function"||ui.isBootReady())return Promise.resolve(true);
  return new Promise(function(resolve){
    var done=false,doc=target.document;
    function finish(ready){if(done)return;done=true;doc.removeEventListener("vilda:auth-boot-settled",check);o.removeEventListener("vilda:session-changed",check);r.removeEventListener("pagehide",cancel);if(Ch_openSearch.cancelPending===cancel)Ch_openSearch.cancelPending=null;resolve(ready)}
    function cancel(){finish(false)}
    function check(){
      if(sequence!==Ch_searchSequence||ui!==target.VildaAuthUI||!Cm_sameMenuOwner(owner)||String(r.location&&r.location.href||"")!==href){finish(false);return}
      try{if(ui.isBootReady())finish(true)}catch{finish(false)}
    }
    Ch_openSearch.cancelPending=cancel;doc.addEventListener("vilda:auth-boot-settled",check);o.addEventListener("vilda:session-changed",check);r.addEventListener("pagehide",cancel);check();
  });
}
async function Ch_openSearch(opener){
  Ch_refreshSearch();var owner=Cm_menuOwner();if(!owner){F(opener,"Zaloguj si\u0119, aby wyszukiwa\u0107 wpisy pacjent\u00f3w.");return false}
  if(Ch_searchPending)return false;
  var sequence=++Ch_searchSequence,href=String(r.location&&r.location.href||""),target=r;Ch_searchPending=true;
  try{
    try{if(r.top&&r.top.VildaAuthUI)target=r.top}catch{}
    if(!target.VildaAuthUI||typeof target.VildaAuthUI.maybeShowReminders!=="function"){
      var session=target.VildaSession;if(!session||typeof session.ensureAuthLoaded!=="function"){F(opener,Cm_unavailable);return false}
      await session.ensureAuthLoaded();
    }
    if(sequence!==Ch_searchSequence||!Cm_sameMenuOwner(owner)||String(r.location&&r.location.href||"")!==href)return false;
    var ui=target.VildaAuthUI;if(!ui||typeof ui.maybeShowReminders!=="function"){F(opener,Cm_unavailable);return false}
    if(!await Ch_waitSearchBoot(ui,owner,sequence,href,target))return false;
    if(sequence!==Ch_searchSequence||!Cm_sameMenuOwner(owner))return false;
    Ch_bindPrivacy();Ch_refreshSearch();
    var origin={owner:owner};Ch_searchReturn=origin;
    var opened=await ui.maybeShowReminders({force:true,globalSearch:{query:Ch_privacyHidden()?"":Ch_searchDraft,focus:"query"}});
    if(!opened&&Ch_searchReturn===origin)Ch_searchReturn=null;
    return !!opened;
  }catch{if(Cm_sameMenuOwner(owner))F(opener,"Nie uda\u0142o si\u0119 otworzy\u0107 wyszukiwania. Spr\u00f3buj ponownie.");return false}
  finally{if(sequence===Ch_searchSequence)Ch_searchPending=false}
}
/* The indicator owns patient context and save state. In the shell, the visible
   pane alone owns this projection; the shell's legacy proxy may intentionally
   keep an older pane for other consumers. No form data is read or published. */
function Ch_saveContext(){
  try{
    var win=r,doc=o,panes=o.getElementById("appPanes");
    if(panes){
      var frame=panes.querySelector("iframe.app-pane:not([hidden])");
      if(!frame||frame.isConnected===false)return null;
      win=frame.contentWindow;doc=frame.contentDocument;if(!win||!doc||win.document!==doc)return null;
    }
    return {win:win,doc:doc,chip:doc.getElementById("vildaPatientChip")};
  }catch{return null}
}
/* Current directory identity is presentation only. The selected start pane's
   guarded reader owns it; historical inputs and the legacy session stay intact. */
function Cm_homePatientPresentation(patientId){
  try{
    var owner=Cm_menuOwner(),context=Ch_saveContext(),win=context&&context.win;
    if(!owner||!owner.userId||!patientId||!win||win.__VILDA_HOME_WORKSPACE_PREVIEW__!==true||win.__VILDA_HOME_GABINET_PREVIEW__!==true)return null;
    var host=Cm_shell();
    if(host){
      if(typeof host.shell.getCurrentRoute!=="function"||host.shell.getCurrentRoute()!=="start")return null;
      var panes=host.win.document.getElementById("appPanes"),frame=panes&&panes.querySelector("iframe.app-pane:not([hidden])");
      if(!frame||frame.isConnected===false||frame.contentWindow!==win||frame.contentDocument!==context.doc)return null;
    }else if(win!==r||r.frameElement)return null;
    var vault=win.VildaVault,user=vault&&vault.isUnlocked()&&vault.getCurrentUser();
    if(!user||user.userId!==owner.userId||win.sessionStorage.getItem("vildaCurrentPatientId")!==patientId)return null;
    var value=win.VildaHomePatient?.getPatientPresentation?.(patientId);
    if(!value||value.patientId!==patientId)return null;
    var age=value.dobISO&&win.VildaDobAge?.ageFromDobISO(value.dobISO,new Date());
    return {name:value.name,sex:value.sex,age:age?.years,ageMonths:age?.ageMonths};
  }catch{return null}
}
function Ch_homeGabinet(action,patientId){
  var context=Ch_saveContext(),win=context&&context.win;
  var gabinet=win&&win.__VILDA_HOME_GABINET_PREVIEW__===true&&win.VildaHomeGabinet;
  if(!gabinet||typeof gabinet[action]!=="function"||patientId&&win.sessionStorage.getItem("vildaCurrentPatientId")!==patientId)return false;
  // The directory is an account-wide screen above the previous patient.
  // Its header bell must open the account's reminders.
  if(action==="openReminders"&&context.doc.querySelector(".vilda-auth-root.vilda-auth-database")?.getClientRects().length)return false;
  if(gabinet[action]()===true)return true;
  // A native editor can refuse to leave. Keep its sheet and pending fields.
  if(action==="showStart")return !!context.doc.querySelector("[data-vhome-screen]");
  return (action==="openOverview"||action==="openReminders")&&!!context.doc.querySelector('[data-vhome-screen="overview"]')&&!!win.VildaHomePatient?.isInlineOpen();
}
function Ch_saveSource(context){
  var owner=Cm_menuOwner(),source=context||Ch_saveContext();if(!owner||!source||r.VildaShell?.isStartUnavailable?.())return null;
  try{
    var win=source.win,doc=source.doc;
    var api=win.VildaSaveStatusIndicator,vault=win.VildaVault,panel=win.VildaPanelPacjent;
    if(!api||typeof api.getState!=="function"||win.VildaGuestMode===true)return null;
    if(vault&&typeof vault.isUnlocked==="function"&&!vault.isUnlocked())return null;
    var user=vault&&typeof vault.getCurrentUser==="function"?vault.getCurrentUser():null;
    if(owner.userId&&user&&user.userId&&owner.userId!==user.userId)return null;
    if(panel&&typeof panel.nieaktualny==="function"&&panel.nieaktualny())return null;
    var ready=typeof api.isReadyForSharedReference!=="function"||api.isReadyForSharedReference();
    var encounter=win.VildaHomeEncounter,patient=win.sessionStorage?.getItem("vildaCurrentPatientId");
    var writer=!encounter&&win.frameElement?.title==="DocPro"?r.VildaShell?.captureHomeVisitWriter?.(win):null;
    var visit=patient&&(encounter||writer?.encounter)?.state?.(patient);
    var finish=writer&&visit?.visitId&&doc.getElementById("docproFinishVisit");
    // Use the same visible patient and visit as the actual Save command. A
    // retained visit in the background already has its own Return link.
    var caption=null;
    if(ready&&visit?.visitId&&["new","edit"].includes(visit.mode)){
      var action=win.VildaDataImportExport?.getHomeVisitSaveAction?.();
      if(action?.patientId===patient&&action.visitId===visit.visitId&&(!writer||writer.isCurrent())){
        caption=visit.dateCertain&&/^\d{4}-\d{2}-\d{2}$/.test(visit.date)?"Wizyta \u00B7 "+visit.date.split("-").reverse().join("."):"Wizyta \u00B7 data nieustalona";
      }
    }
    // P-FORMULARZ-BEZ-KARTY: a kartoteka form without an open card stays new_patient;
    // the qualifier only changes what the status says, never the decision.
    return {win:win,doc:doc,api:api,chip:source.chip,ready:ready,caption:caption,
      docproFinish:finish?.hasAttribute("data-visit-active")?{button:finish,writer,patientId:patient,visitId:visit.visitId}:null,
      unbound:api.getUnboundForm?.()||null,
      ...api.getSavedVisitPresentation?.(visit)};
  }catch{return null}
}
function Ch_bindSaveSource(context){
  var doc=context&&context.doc||null,chip=context&&context.chip||null;
  Ch_bindHomeSource(context);
  if(context?.win?.VildaVault)Ch_observeDelivery(context.win);
  if(doc===Ch_saveDocument&&chip===Ch_saveChip)return;
  if(Ch_saveObserver)Ch_saveObserver.disconnect();Ch_saveObserver=null;
  clearTimeout(Ch_saveRefreshTimer);Ch_saveRefreshTimer=null;
  // Okno panelu, ktory sie nie wczytal (strona bledu przegladarki), odmawia dostepu; to nie moze zatrzymac menu.
  Ch_saveCleanup.forEach(function(remove){try{remove()}catch{}});Ch_saveCleanup=[];Ch_saveDocument=doc;Ch_saveChip=chip;
  if(!context)return;
  function listen(target,type){
    var refresh=function(event){
      Ch_startupBoundary(event);
      if(type==="vilda:patient-profile-presentation-ready")Promise.resolve().then(C);
      if(type==="vilda:patient-loaded"||type==="vilda:patient-load-presentation"||type==="vilda:main-session-restored")Promise.resolve().then(Cm_refreshMenuPatient);
      Promise.resolve().then(["vilda:patient-load-presentation","vilda:home-screen-changed","vilda:home-encounter-changed"].includes(type)?Cm_refreshMenuActions:Ch_refreshSaveState);
      clearTimeout(Ch_saveRefreshTimer);Ch_saveRefreshTimer=setTimeout(Ch_refreshSaveState,220);
    };
    target.addEventListener(type,refresh);Ch_saveCleanup.push(function(){target.removeEventListener(type,refresh)});
  }
  ["vilda:patient-load-presentation","vilda:patient-profile-presentation-ready","vilda:patient-loaded","vilda:persist-restored","vilda:main-session-restored","vilda:initial-main-session-restore-settled","vilda:intake-restore-readiness","vilda:state-restored","vilda:json-imported","vilda:load-choice-applied","vilda:auth-loaded","vilda:auth-state-settled","vilda:auth-boot-settled","vilda:session-changed","vilda:guest-mode-changed","vilda:dob-restored","vilda:user-state-cleared"].forEach(function(type){listen(doc,type)});
  listen(context.win,"vilda:user-state-cleared");
  listen(doc,"vilda:home-screen-changed");
  listen(doc,"vilda:home-encounter-changed");
  listen(doc,"vilda:docpro-finish-changed");
  ["input","change"].forEach(function(type){doc.addEventListener(type,Ch_startupBoundary,true);Ch_saveCleanup.push(function(){doc.removeEventListener(type,Ch_startupBoundary,true)})});
  if(chip&&typeof r.MutationObserver==="function"){
    Ch_saveObserver=new r.MutationObserver(Ch_refreshSaveState);
    Ch_saveObserver.observe(chip,{attributes:true,attributeFilter:["class","title"]});
  }
}
/* P-NAGLOWEK-SZYBKI-POWROT: pigulka na kazdej trasie pokazuje karte otwarta na Starcie
   (VildaShell.getHeaderPatient). Start po powrocie konczy przywracanie w tle, takze gdy
   lekarz jest juz na innym panelu, wiec naglowek slucha wtedy rowniez jego zdarzen; bez
   tego pigulka czekala na przypadkowe odswiezenie. Tylko odswiezenie prezentacji. */
var Ch_homeDocument=null,Ch_homeCleanup=[],Ch_homeRefreshTimer=null;
function Ch_bindHomeSource(context){
  var doc=null;
  try{
    var panes=o.getElementById("appPanes"),frame=panes&&panes.querySelector('iframe.app-pane[title="Start"]');
    doc=frame&&frame.contentDocument;
    if(!doc||doc===(context&&context.doc)||frame.contentWindow.document!==doc)doc=null;
  }catch{doc=null}
  if(doc===Ch_homeDocument)return;
  Ch_homeCleanup.forEach(function(remove){remove()});Ch_homeCleanup=[];Ch_homeDocument=doc;
  clearTimeout(Ch_homeRefreshTimer);Ch_homeRefreshTimer=null;
  if(!doc)return;
  var refresh=function(event){
    if(event?.type==="vilda:patient-profile-presentation-ready")Promise.resolve().then(C);
    Promise.resolve().then(Ch_refreshSaveState);
    clearTimeout(Ch_homeRefreshTimer);Ch_homeRefreshTimer=setTimeout(Ch_refreshSaveState,220);
  };
  ["vilda:persist-restored","vilda:main-session-restored","vilda:intake-restore-readiness","vilda:home-screen-changed",
    "vilda:home-encounter-changed","vilda:patient-profile-presentation-ready"].forEach(function(type){
    doc.addEventListener(type,refresh);Ch_homeCleanup.push(function(){doc.removeEventListener(type,refresh)});
  });
}
/* A fresh document has not yet established whether its selected patient's
   session is Saved or Dirty. The bootstrap label is RAM-only and acknowledges
   neither data nor authentication: a session key merely permits an attempt.
   The native initial restore and current indicator decide its final outcome. */
function Ch_retireStartup(){Ch_startupChecked=true;Ch_startupView=null}
function Ch_startupHref(){
  var href=String(r.location&&r.location.href||"");
  // The shell selects Start with replaceState after Chrome mounts. This one
  // default-route normalization is still the same initial document.
  return ge()==="app.html"&&!String(r.location&&r.location.hash||"")?href.replace(/#$/,"")+"#/start":href;
}
function Ch_startupBoundary(event){
  if(!Ch_startupView||!event)return;
  if((event.type==="input"||event.type==="change")&&!event.isTrusted)return;
  if(event.type==="vilda:guest-mode-changed"&&event.detail&&event.detail.guest===false)return;
  if(["input","change","vilda:patient-loaded","vilda:state-restored","vilda:json-imported","vilda:load-choice-applied","vilda:user-state-cleared","vilda:guest-mode-changed"].indexOf(event.type)!==-1)Ch_retireStartup();
}
function Ch_startupOwner(win,view,key){
  var vault=win.VildaVault,auth=win.VildaAuthUI,session=win.VildaSession,account=view[key];
  if(key==="account"&&!session&&!account&&win.document.readyState!=="complete")return win.VildaGuestMode!==true;
  if(win.VildaGuestMode===true||auth&&typeof auth.isGuestMode==="function"&&auth.isGuestMode()||
    !session||typeof session.hasSessionKey!=="function"||!session.hasSessionKey())return false;
  if((!auth||typeof auth.isBootReady!=="function")&&win.document.readyState==="complete")return false;
  if(account){
    if(vault!==account.vault||auth!==account.auth||session!==account.session||!vault.isUnlocked())return false;
    vault.assertSyncOperationSession(account.token);
    return (vault.getCurrentUser()||{}).userId===account.userId;
  }
  if(key==="account"&&vault&&!view.sourceVault){
    view.sourceVault=vault;
    if(typeof vault.onLock==="function")vault.onLock(function(){if(Ch_startupView===view){Ch_retireStartup();Ch_refreshSaveState()}});
  }
  if(auth&&typeof auth.isBootReady==="function"&&auth.isBootReady()){
    if(!vault||!vault.isUnlocked()||typeof vault.getCurrentUser!=="function"||
      typeof vault.captureSyncOperationSession!=="function"||typeof vault.assertSyncOperationSession!=="function")return false;
    var user=vault.getCurrentUser(),token=vault.captureSyncOperationSession();
    if(!user||!user.userId||!token)return false;
    vault.assertSyncOperationSession(token);
    view[key]={vault:vault,auth:auth,session:session,userId:user.userId,token:token};
  }
  return true;
}
function Ch_startupPresentation(){
  try{
    if(!Ch_startupChecked){
      Ch_startupChecked=true;
      var page=ge(),route=String(r.location&&r.location.hash||"");
      var clinical=page==="index.html"||page==="docpro.html"||page==="kalkulator-klirens.html"||page==="app.html"&&(!route||/^#\/(start|docpro|klirens)$/.test(route));
      var tool=page==="app.html"&&/^#\/(cukrzyca|notatki|terminarz|lab|homa|gh|steroidy|edu|ustawienia)$/.test(route);
      var session=r.VildaSession,patient=Ce();
      if((clinical||tool)&&patient&&session&&typeof session.hasSessionKey==="function"&&session.hasSessionKey())
        Ch_startupView={patient:patient,href:Ch_startupHref(),source:null,host:null,account:null,tool:tool};
    }
    var view=Ch_startupView;if(!view)return null;
    if(Ce()!==view.patient||Ch_startupHref()!==view.href||!Ch_startupOwner(r,view,"host")){Ch_retireStartup();return null}
    var context=Ch_saveContext(),win=context&&context.win,doc=context&&context.doc;
    if(view.tool){
      // Tools display their own indicator. Only reserve its empty label until
      // the frame is ready or the host finishes loading, even on a failed load.
      // Never enter the pending action state for Save, Documents or Clear.
      if(o.readyState==="complete"||context&&Ch_saveSource(context)?.ready)Ch_retireStartup();
      return null;
    }
    // The shell creates its first iframe after Chrome mounts. An about:blank
    // document is not its clinical owner and cannot become the pinned source.
    if(context&&win&&doc&&win.document===doc&&(!o.getElementById("appPanes")||win.location&&/\/(index|docpro|kalkulator-klirens)\.html$/.test(win.location.pathname))){
      if(!view.source)view.source={win:win,doc:doc};
      if(view.source.win!==win||view.source.doc!==doc||!Ch_startupOwner(win,view,"account")||
        view.host&&view.account&&view.host.userId!==view.account.userId){Ch_retireStartup();return null}
      var panel=win.VildaPanelPacjent;
      if(panel&&typeof panel.nieaktualny==="function"&&panel.nieaktualny()){Ch_retireStartup();return null}
      var api=win.VildaSaveStatusIndicator,data=win.VildaDataImportExport,cached=api&&api.getState();
      if(cached==="saving"||cached==="error"){
        // Do not turn an actual save/error back into Hidden on the next paint
        // while the normal status source still waits for its readiness gate.
        if(view.host&&view.account&&typeof api.isReadyForSharedReference==="function"&&api.isReadyForSharedReference())Ch_retireStartup();
        return {state:cached,title:typeof api._buildTitleAttr==="function"?api._buildTitleAttr(cached):"",save:null,documents:null,clear:null};
      }
      var intake=typeof win.vildaGetIntakeRestoreReadiness==="function"?win.vildaGetIntakeRestoreReadiness():null;
      if(intake&&intake.failed===true){Ch_retireStartup();return null}
      var outcome=data&&typeof data.getInitialMainSessionRestoreState==="function"?data.getInitialMainSessionRestoreState():null;
      if(outcome&&(!outcome.ready||/(^|-)empty$/.test(outcome.reason))){Ch_retireStartup();return null}
      if(outcome&&outcome.ready&&view.host&&view.account&&api&&typeof api.getCurrentDecision==="function"&&
        typeof api.isReadyForSharedReference==="function"&&api.isReadyForSharedReference()){
        var decision=api.getCurrentDecision();
        if(decision&&decision.ready&&decision.state===cached){Ch_retireStartup();return null}
      }
      // P-PRO-HISTORY: a plan change is not a restoration in progress.
      if(win.VildaPersistence?.isGrowthSessionBlocked?.()===true&&api?.getCurrentDecision?.()?.planConflict){Ch_retireStartup();return null}
      if(doc.readyState==="complete"&&(!data||typeof data.getInitialMainSessionRestoreState!=="function")){Ch_retireStartup();return null}
    }else if(view.source){Ch_retireStartup();return null}
    return {state:"loading",title:"Trwa przywracanie sesji pacjenta",loading:true,save:null,documents:null,clear:null};
  }catch{Ch_retireStartup();return null}
}
function Cm_navigationPresentation(){
  // A new patient never borrows the previous patient's Saved label. The
  // native loader alone can attest this short, presentation-only phase.
  try{
    var context=Ch_saveContext(),owner=Cm_menuOwner(),win=context&&context.win;
    var vault=win&&win.VildaVault,user=vault&&typeof vault.getCurrentUser==="function"&&vault.getCurrentUser();
    var data=win&&win.VildaDataImportExport;
    if(owner&&context.doc===win.document&&win.VildaGuestMode!==true&&vault&&vault.isUnlocked()&&
      user&&user.userId===owner.userId&&data&&typeof data.getPatientLoadPresentation==="function"){
      var loading=data.getPatientLoadPresentation();
      if(loading&&loading.state==="loading"){Ch_retireStartup();return {state:"loading",title:"Trwa wczytywanie danych pacjenta",loading:true,save:null,documents:null,clear:null}}
    }
  }catch{}
  var startup=Ch_startupPresentation();if(startup)return startup;
  try{var shell=r.VildaShell;return shell&&typeof shell.getSidebarPresentation==="function"?shell.getSidebarPresentation():null}catch{return null}
}
function Cm_paintPreparation(button,value,loading){
  if(!button)return;
  if(loading)Ch_attr(button,"data-menu-load-pending","true");else button.removeAttribute("data-menu-load-pending");
  if(value===null||value===undefined){button.removeAttribute("data-menu-preparing");button.removeAttribute("data-menu-was-enabled");return}
  Ch_attr(button,"data-menu-preparing","true");Ch_attr(button,"data-menu-was-enabled",!!value);
}
function Cm_refreshNavigationActions(presentation){
  var view=arguments.length?presentation:Cm_navigationPresentation();
  [["saveDataBtnSidebar","save"],["patientDocumentsBtnSidebar","documents"]].forEach(function(pair){
    var buttons=o.querySelectorAll('#'+pair[0]+',[data-drawer-btn="'+pair[0]+'"]'+(pair[1]==="save"?',[data-header-menu-save]':''));
    for(var index=0;index<buttons.length;index++)Cm_paintPreparation(buttons[index],view?view[pair[1]]:null,view&&view.loading);
  });
}
/* The phone header shows the verified patient and visit status.
   Portrait also includes the date of birth. Screen readers get the full name. */
function Ch_headerPatient(){
  try{
    if(!Cm_hasGabinetAccess())return null;
    var id=Ce();if(!id)return null;
    var host=Cm_shell(),value=host?host.shell.getHeaderPatient?.():r.frameElement?null:r.VildaHomeGabinet?.getHeaderPatient?.();
    return value&&value.patientId===id?value:null;
  }catch{return null}
}
function Ch_shortDate(iso){return /^\d{4}-\d{2}-\d{2}$/.test(iso||"")?iso.slice(8,10)+"."+iso.slice(5,7):""}
function Ch_fullDate(iso){return /^\d{4}-\d{2}-\d{2}$/.test(iso||"")?iso.split("-").reverse().join("."):""}
function Ch_patientShortName(value){
  var first=String(value.firstName||"").trim(),last=String(value.lastName||"").trim();
  return first?first+(last?" "+last.charAt(0).toLocaleUpperCase("pl")+".":""):String(value.displayName||"Pacjent");
}
/* Makieta T6: tylko odczyt - oko; wizyta odlozona na czas rejestracji - pauza. */
var Ch_pillIcons={read:'<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',parked:'<path d="M9 6v12M15 6v12"/>'};
function Ch_pillLines(value,state,label){
  if(!value||["loading","new","unbound"].includes(state))return null;
  var open=value.mode==="new"||value.mode==="edit",day=Ch_shortDate(value.date),line;
  var noun=value.mode==="edit"?"Edycja":"Wizyta",visit=noun+(day?" "+day:""),kind="";
  if(state==="saving")line="Zapisywanie\u2026";
  else if(state==="error")line="B\u0142\u0105d zapisu \u2014 dotknij";
  else if(state==="dirty")line="Niezapisane zmiany";
  else if(!open){line="Tylko odczyt";kind="read"}
  else if(value.parked){line=visit+" \u00B7 w tle";kind="parked"}
  else if(state==="draft"||value.draft)line="Szkic wizyty"+(day?" "+day:"");
  else line=visit+" \u00B7 zapisano";
  var first=String(value.firstName||"").trim(),last=String(value.lastName||"").trim();
  var patient=(first||last||Ch_patientShortName(value))+(value.ageShort?" \u00B7 "+value.ageShort:"");
  var birthday=Ch_fullDate(value.dobISO),birth=birthday?"ur. "+birthday:"";
  var full=[value.displayName||[first,last].filter(Boolean).join(" ")||Ch_patientShortName(value),birth,value.ageLabel].filter(Boolean).join(", ");
  var brief=state==="dirty"?"Do zapisu":state==="saving"?"Trwa zapis":state==="error"?"B\u0142\u0105d zapisu":
    !open?line:value.parked?"W tle":state==="draft"||value.draft?"Szkic":"Zapisano";
  return {patient:patient,first:first,surname:first?last:"",age:value.ageShort||"",birth:birthday,state:line,brief:brief,kind:kind,
    aria:full+(/\.$/.test(full)?" ":". ")+line+". Poka\u017C szczeg\u00F3\u0142y"};
}
function Ch_paintHeaderIdentity(button,lines){
  function paint(selector,text){
    var node=button.querySelector(selector);
    if(node&&node.textContent!==text)node.textContent=text;
    if(node&&node.hidden!==!text)node.hidden=!text;
    return node;
  }
  var patient=paint("[data-header-patient-line]",lines?lines.patient:"");
  var family=lines?lines.surname:"",surname=paint("[data-header-surname]",family);
  paint("[data-header-brief]",lines?lines.brief:"");
  var date=paint("[data-header-date]",lines?lines.birth:"");
  if(date&&date.parentElement.hidden!==date.hidden)date.parentElement.hidden=date.hidden;
  if(!patient||!surname)return;
  var name=patient.parentElement;
  Ch_attr(name,"data-initial",lines&&lines.first?lines.first.charAt(0)+".":"");
  var age=lines&&lines.age?" \u00B7 "+lines.age:"";
  Ch_attr(name,"data-age",age);
  if(date)Ch_attr(date.parentElement,"data-age",family?age:"");
  // Only a two-part surname needs a second layout. The full line keeps its
  // width even when visually collapsed, so resizing cannot flip the layout.
  var parts=family.split("-");
  if(parts.length===2&&parts[0]&&parts[1]&&r.ResizeObserver){
    var changed=name.getAttribute("data-lower")!==parts[1]||name.getAttribute("data-upper")!==lines.first+" "+parts[0]+"-";
    Ch_attr(name,"data-upper",lines.first+" "+parts[0]+"-");
    Ch_attr(name,"data-lower",parts[1]);
    if(!name.__surnameObserver){
      name.__surnameObserver=new r.ResizeObserver(function(){
        name.toggleAttribute("data-wrap",surname.clientWidth>0&&surname.scrollWidth>surname.clientWidth);
      });
    }
    if(changed){
      name.__surnameObserver.disconnect();
      name.__surnameObserver.observe(surname);
    }
  }else if(name.__surnameObserver){
    name.__surnameObserver.disconnect();name.__surnameObserver=null;
    name.removeAttribute("data-wrap");name.removeAttribute("data-upper");name.removeAttribute("data-lower");
  }
}
function Ch_refreshSaveState(){
  var context=Ch_saveContext(),source=Ch_saveSource(context),previous=Ch_saveDocument,state="hidden",title="";
  Ch_bindSaveSource(context);
  if(O&&previous!==Ch_saveDocument){te();return}
  // Pending comparison can display progress only for the owner of the save.
  if(source?.confirmingSave??source?.ready)try{
    var value=source.confirmingSave?"saving":source.api.getState();
    if(["saved","dirty","new_patient","saving","error"].indexOf(value)!==-1)state=value==="new_patient"?"new":value;
    title=typeof source.api._buildTitleAttr==="function"?source.api._buildTitleAttr(value):source.chip&&source.chip.getAttribute("title")||"";
  }catch{}
  var presentation=Cm_navigationPresentation();
  if(presentation&&presentation.state){state=presentation.state==="new_patient"?"new":presentation.state;title=presentation.title}
  if(state==="hidden"&&Ch_startupView?.tool){
    state="loading";title="Trwa przywracanie sesji pacjenta";
  }
  // A passive or still-loading pane can display the previous form's verified
  // outcome. The storage location belongs to the same source as that outcome.
  // P-FORMULARZ-BEZ-KARTY: a passive or loading pane carries the captured qualifier (name only).
  var statusSource=presentation?.state?presentation.savedVisit||(presentation.unbound?{unbound:presentation.unbound}:null):source;
  // A tool such as Notes can report the saved chart but has no visit editor.
  // The same verified patient as in the header still owns the open draft.
  var patient=Ch_headerPatient();
  if(state==="saved"&&(statusSource?.draft||patient?.visitId&&patient.draft))state="draft";
  if(state==="new"&&statusSource?.unbound)state="unbound";
  var locationLabel=statusSource?.sessionOnly===true?"Zapisano w tej sesji":statusSource?.sessionOnly===false?"Zapisano na urz\u0105dzeniu":"Zapisano";
  if(state==="saved"&&statusSource?.hasRecord===false)locationLabel="Bez nowych zmian";
  var labels={draft:"Szkic wizyty",saved:locationLabel,dirty:"Niezapisane zmiany",new:"Nowy pacjent",unbound:"Formularz bez karty",saving:"Zapisywanie\u2026",loading:"Wczytywanie\u2026",error:"B\u0142\u0105d zapisu",hidden:"Brak danych"};
  // A return label supplies text only. Menus and popovers require live ownership.
  var paintPatient=patient||presentation?.returnPatient&&Cm_hasGabinetAccess()&&
    presentation.returnPatient.patientId===Ce()&&presentation.returnPatient;
  var controls=o.querySelectorAll("[data-menu-save-status]"),pill=Ch_pillLines(paintPatient,state,labels[state]);
  Cm_refreshMenuPatientMeta(paintPatient);
  for(var index=0;index<controls.length;index++){
    var button=controls[index],header=button.hasAttribute("data-header-save-status"),label=button.querySelector("[data-menu-save-label]"),text=header&&state==="dirty"?"Niezapisane":header&&state==="unbound"?"Bez karty":header&&state==="saved"&&locationLabel!=="Bez nowych zmian"?"Zapisano":labels[state];
    var lines=header&&pill;
    if(lines)text=lines.state;
    if(label&&label.textContent!==text)label.textContent=text;
    var caption=!presentation?.loading&&source?.caption||"";
    var linkCaption=button.closest?.(".chrome-menu-actions")?.querySelector("[data-menu-visit-caption]");
    if(linkCaption){var line=(caption||"Karta pacjenta")+" \u2197";if(linkCaption.textContent!==line)linkCaption.textContent=line}
    if(header){
      Ch_paintHeaderIdentity(button,lines);
      button.hidden=state==="hidden"&&!lines;Ch_attr(button,"aria-hidden",button.hidden);Ch_attr(button,"aria-label",lines?lines.aria:state==="unbound"&&title?title:caption?caption+". "+labels[state]:labels[state]);
      if(lines)Ch_attr(button,"data-header-patient","");else button.removeAttribute("data-header-patient");
      if(lines&&lines.kind)Ch_attr(button,"data-header-kind",lines.kind);else button.removeAttribute("data-header-kind");
      var iconKey=lines&&lines.kind||state,icon=button.querySelector("[data-header-save-icon]"),definition=Ch_pillIcons[iconKey]?{icon:Ch_pillIcons[iconKey]}:de[state==="new"?"new_patient":state];
      if(icon&&icon.getAttribute("data-save-icon")!==iconKey){icon.innerHTML=definition?'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+definition.icon+'</svg>':"";Ch_attr(icon,"data-save-icon",iconKey)}
    }
    Ch_attr(button,"data-save-state",state);Ch_attr(button,"aria-expanded",!!O&&button===Ch_statusAnchor);
    Ch_attr(button,"aria-busy",state==="loading");Ch_attr(button,"aria-disabled",state==="loading");
    Ch_attr(button,"title",state==="draft"||state==="saved"?labels[state]:title||labels[state]);
  }
  Cm_refreshNavigationActions(presentation);
  var finish=!presentation?.loading&&Ch_docproFinish(source,patient);
  Cm_paintDocproMenu(finish);
  if(state==="hidden"&&O&&Ch_statusAnchor&&Ch_statusAnchor.hasAttribute("data-header-save-status"))te();
  if(state==="loading"&&O)te();
  else if(O&&h?.__vildaPatient===true)Ch_paintPatientPopover(state,finish);
  else if(O&&Ch_statusAnchor?.hasAttribute("data-header-save-status")&&patient)Ch_showArrivedPatient();
  else if(O&&h?.querySelector("[data-visit-hero]"))Ch_paintVisitDetail(statusSource,state,labels[state]);
  Cm_refreshClear(presentation);
}
function Ch_refreshMenuPro(){
  var source=o.getElementById("vildaProBadge"),owner=Cm_menuOwner(),state=source&&source.getAttribute("data-pro-state");
  var visible=!!(owner&&source&&source.style.display!=="none"&&!source.hidden&&state);
  var controls=o.querySelectorAll("[data-menu-pro]");for(var index=0;index<controls.length;index++){
    var node=controls[index],label=state==="active"?"PRO":"Poznaj PRO";node.hidden=!visible;Ch_attr(node,"data-pro-state",state||"");
    if(node.textContent!==label)node.textContent=label;Ch_attr(node,"aria-label",state==="active"?"Aktywna subskrypcja PRO":"Poznaj subskrypcj\u0119 PRO");
  }
}
// A transfer receipt belongs to its unlocked account and to the writes that
// existed when the transfer began. A successful pull can also mean "no slot".
var Ch_deliveryOwner=null,Ch_deliveryRevision=0,Ch_deliveryState="idle",Ch_deliveryChannel=null,Ch_deliveryStale=false,Ch_deliveryRelink=false,Ch_relinkRevision=0,Ch_deliveryConflict=false,Ch_deliveryAt=null;
var Ch_deliveryPullError=false;
var Ch_latestEpochWrite=null;
var Ch_deliveryVaults=new WeakSet(),Ch_deliveryTransports=new WeakMap(),Ch_deliveryDocuments=new WeakMap();
function Ch_setDelivery(state){
  // Local edits and retries cannot resolve an existing conflict. Only a new
  // account session or a receipt covering its current writes can clear it.
  if(state==="conflict"){Ch_deliveryRevision++;Ch_deliveryConflict=true;}
  if(state==="ok")Ch_deliveryConflict=false;
  Ch_deliveryPullError=false;
  Ch_deliveryState=Ch_deliveryConflict?"conflict":state;
}
function Ch_resetDelivery(owner){
  if(Ch_deliveryChannel)Ch_deliveryChannel.close();
  Ch_deliveryChannel=null;
  Ch_deliveryOwner=owner;
  Ch_deliveryRevision++;
  Ch_deliveryState="idle";
  Ch_deliveryPullError=false;
  Ch_deliveryStale=false;
  Ch_deliveryRelink=false;Ch_relinkRevision++;
  Ch_deliveryConflict=false;
  Ch_deliveryAt=null;
  Ch_latestEpochWrite=null;
  if(!owner||typeof r.BroadcastChannel!=="function")return;
  try{
    var channel=new r.BroadcastChannel("vilda-visit-upload-v1:"+owner.userId);Ch_deliveryChannel=channel;
    channel.onmessage=function(event){
      if(event.data!=="write"||channel!==Ch_deliveryChannel||!Ch_sameOwner(owner,Cm_menuOwner()))return;
      Ch_deliveryRevision++;Ch_setDelivery("pending");Ch_refreshSync();
    };
  }catch{}
}
function Ch_deliveryAccount(win){
  var vault=win.VildaVault,user=vault?.isUnlocked?.()&&vault.getCurrentUser?.(),owner=Cm_menuOwner();
  if(!user||!owner||user.userId!==owner.userId||win.VildaGuestMode===true)return null;
  if(win!==r&&(!win.frameElement?.isConnected||win.frameElement.contentWindow!==win))return null;
  if(!Ch_sameOwner(Ch_deliveryOwner,owner))Ch_resetDelivery(owner);
  return Ch_deliveryOwner;
}
function Ch_observeDelivery(win){
  if(!win||r.frameElement)return;
  var vault=win.VildaVault,sync=win.VildaSync,doc=win.document;
  if(!vault)return;
  function sourceAccount(){
    return win.document===doc&&win.VildaVault===vault?Ch_deliveryAccount(win):null;
  }
  function written(detail){
    if(!sourceAccount()||detail?.userId&&detail.userId!==Ch_deliveryOwner.userId)return;
    if(String(detail?.action||"").startsWith("merge"))return;
    Ch_deliveryRevision++;Ch_setDelivery("pending");
    try{Ch_deliveryChannel?.postMessage("write")}catch{}
    Ch_refreshSync();
  }
  if(vault&&!Ch_deliveryVaults.has(vault)){
    Ch_deliveryVaults.add(vault);
    ["onPatientSaved","onPatientDeleted","onPatientNoteChanged","onNoteChanged","onPatientListChanged"].forEach(function(name){
      if(typeof vault[name]==="function")vault[name](written);
    });
  }
  if(doc&&Ch_deliveryDocuments.get(doc)!==vault){
    Ch_deliveryDocuments.set(doc,vault);
    doc.addEventListener("vilda:sync-relink-required",function(event){
      var owner=sourceAccount();
      if(owner && owner.userId===event.detail?.userId){Ch_relinkRevision++;Ch_deliveryRelink=true;Ch_refreshSync()}
    });
    doc.addEventListener("vilda:patient-workspace-changed",function(event){written(event.detail)});
  }
  if(!sync||Ch_deliveryTransports.get(sync)===vault)return;
  Ch_deliveryTransports.set(sync,vault);
  // Legacy push is serialized by its transport. Workspace has a single flight.
  // Each iframe can have its own transport while sharing the tab's revision.
  var attempts=new Map();
  sync.onSyncStart?.(function(event){
    var owner=sourceAccount();
    if(!owner||win.VildaSync!==sync||!event)return;
    var epochWrite=event.epochWriteAttempt;
    if(event.operation!=="push"&&!event.patientWorkspace&&!(event.operation==="full"&&epochWrite))return;
    if(epochWrite)Ch_latestEpochWrite=epochWrite;
    attempts.set(event.operation,{epochWrite:epochWrite,owner:owner,revision:Ch_deliveryRevision,token:vault?.captureSyncOperationSession?.()});
    Ch_setDelivery("syncing");Ch_refreshSync();
  });
  function finish(event,failed){
    var attempt=attempts.get(event?.operation);
    if(!attempt||attempt.epochWrite!==event.epochWriteAttempt)return;
    attempts.delete(event.operation);
    // Another V4 write can be waiting for the same lock, even in another frame.
    if(attempt.epochWrite&&attempt.epochWrite!==Ch_latestEpochWrite)return;
    if(attempt.owner!==sourceAccount()||attempt.revision!==Ch_deliveryRevision||win.VildaSync!==sync)return;
    try{if(attempt.token)vault.assertSyncOperationSession(attempt.token)}catch{return}
    var result=event.result,status=result?.status,code=event.error?.code;
    if(failed){
      if(code==="SESSION_CHANGED")return;
      Ch_setDelivery(code==="CLINICAL_WORKSPACE_CONFLICT"||code==="MERGE_BUSY"?"conflict":code==="CLINICAL_WORKSPACE_PENDING"?"pending":"error");
    }else if(result?.patientWorkspace===true){
      Ch_setDelivery(status?.conflictCount>0?"conflict":status?.pendingCount>0?"pending":
        status?.status==="synced"&&status.pendingCount===0&&status.conflictCount===0&&status.bootstrapRequired===false&&status.remoteHeadSeq>0?"ok":"idle");
    }else if(attempt.epochWrite&&event.operation==="full"){
      var push=result?.push;
      Ch_setDelivery(push?.action==="uploaded"&&typeof push.etag==="string"&&/^[a-f0-9]{64}$/.test(push.etag)?"ok":"pending");
    }else{
      Ch_setDelivery(event.operation==="push"&&["registered","uploaded"].includes(result?.action)&&!!result.etag?"ok":"idle");
    }
    if(Ch_deliveryState==="ok")Ch_deliveryAt=new Date();
    Ch_refreshSync();
  }
  sync.onSyncComplete?.(function(event){finish(event,false)});
  sync.onSyncError?.(function(event){finish(event,true)});
}

function Ch_syncStatusChanged(event){
  var detail=event.detail||{},owner=Ch_deliveryAccount(r);
  if(owner){
    // Keep the delivery receipt, pending writes or upload error underneath a read warning.
    if(detail.state==="error"&&detail.operation==="pull"&&!detail.patientWorkspace)Ch_deliveryPullError=true;
    else if(detail.state==="ok"&&detail.resolvedPullError===true&&!detail.patientWorkspace)Ch_deliveryPullError=false;
    // V4 write errors also arrive through the paired transport callbacks above.
    else if(!(detail.epochWriteAttempt&&detail.state==="error")&&["pending","conflict","error","disabled"].includes(detail.state)){
      if(detail.state==="disabled"||detail.state==="pending")Ch_deliveryRevision++;
      Ch_setDelivery(detail.state==="disabled"?"idle":detail.state);
    }
  }
  Promise.resolve().then(Ch_refreshSync);
}

function Ch_refreshSync(){
  var source=o.getElementById("vildaSyncBtn");if(!source)return;
  var owner=Cm_menuOwner(),enabled=!!(owner&&(r.VildaSyncIntegration?.isSyncEnabled?.()??source.classList.contains("is-enabled"))),offline=!!(owner&&(enabled||source.getAttribute("data-cloud-only")==="true")&&r.navigator&&r.navigator.onLine===false);
  var sameOwner=Ch_sameOwner(owner,Ch_deliveryOwner),current=sameOwner?Ch_deliveryState:"idle";
  if(sameOwner&&Ch_deliveryPullError&&current!=="conflict")current="error";
  var relink=sameOwner&&Ch_deliveryRelink;
  var warning=!!(owner&&(relink||enabled&&(Ch_deliveryStale||current==="conflict"||current==="error")||offline));
  var effective=!owner?"disabled":relink?"relink":offline?"offline":!enabled?"disabled":Ch_deliveryStale?"stale":current;
  var labels={relink:"Powi\u0105\u017c ponownie urz\u0105dzenie, aby wznowi\u0107 synchronizacj\u0119",pending:"Zmiany czekaj\u0105 na wysy\u0142k\u0119",conflict:"Zmiany wymagaj\u0105 uzgodnienia",disabled:"Synchronizacja wy\u0142\u0105czona",idle:"Synchronizacja w\u0142\u0105czona",ok:"Wysy\u0142ka potwierdzona",syncing:"Synchronizowanie\u2026",error:"B\u0142\u0105d synchronizacji",stale:"Sprawd\u017a synchronizacj\u0119",offline:"Brak po\u0142\u0105czenia"};
  // With no cross-tab channel a successful upload remains a dated receipt.
  // A write in another tab could already have superseded it.
  if(effective==="ok"&&!Ch_deliveryChannel)effective=Ch_deliveryAt?"history":"idle";
  var label=effective==="history"?"Ostatnia wysy\u0142ka \u00B7 "+Ch_deliveryAt.toLocaleTimeString("pl-PL",{hour:"2-digit",minute:"2-digit"}):labels[effective]||labels.idle;
  var detail=O&&h&&h.querySelector("[data-visit-sync-detail]");
  if(detail){
    Ch_attr(detail,"data-sync-state",effective);
    var description=label;
    if(effective==="pending")description="Gdy serwer odbierze najnowsze zmiany, pojawi si\u0119 potwierdzenie wysy\u0142ki.";
    if(effective==="idle")description="Brak potwierdzenia wysy\u0142ki w tej sesji.";
    if((effective==="ok"||effective==="history")&&Ch_deliveryAt){
      description="Serwer potwierdzi\u0142 wysy\u0142k\u0119 danych konta. "+Ch_deliveryAt.toLocaleString("pl-PL",{dateStyle:"short",timeStyle:"short"});
      if(effective==="history")description+=". Brak informacji o p\u00F3\u017Aniejszych zmianach w innych kartach.";
    }
    if(effective==="offline"&&current==="conflict")description="Brak po\u0142\u0105czenia. Zapisane wersje wymagaj\u0105 uzgodnienia.";
    if(detail.textContent!==description)detail.textContent=description;
  }
  Ch_attr(source,"data-header-sync-warning",warning);Ch_attr(source,"aria-hidden",!warning);Ch_attr(source,"tabindex",warning?"0":"-1");
  if(warning){Ch_attr(source,"aria-label",label+". Otw\u00f3rz ustawienia synchronizacji.");if(effective!=="stale")Ch_attr(source,"title",label+". Otw\u00f3rz ustawienia synchronizacji.")}
  var controls=o.querySelectorAll("[data-menu-sync]");for(var index=0;index<controls.length;index++){
    var node=controls[index],text=node.querySelector("[data-menu-sync-label]");if(text&&text.textContent!==label)text.textContent=label;
    Ch_attr(node,"data-sync-state",effective);Ch_attr(node,"data-offline",offline);Ch_attr(node,"title",label+". Otw\u00f3rz ustawienia synchronizacji.");Ch_attr(node,"aria-label",label+". Otw\u00f3rz ustawienia synchronizacji.");
  }
}
function Ch_bindVault(){
  Ch_observeDelivery(r);
  if(!Ch_deliveryAccount(r)&&Ch_deliveryOwner&&!Cm_menuOwner())Ch_resetDelivery(null);
  var vault=r.VildaVault;if(!vault||Ch_vaults.indexOf(vault)!==-1)return;Ch_vaults.push(vault);
  if(typeof vault.onLock==="function")vault.onLock(function(){Ch_retireStartup();Ch_resetDelivery(null);Ch_resetSearch();Ch_refreshHeader()});
  function readDeviceStatus(){
    var owner=Ch_deliveryAccount(r);
    if(!owner || vault!==r.VildaVault || typeof vault.getSyncEpochStatus!=="function")return;
    var revision=++Ch_relinkRevision;
    Promise.resolve(vault.getSyncEpochStatus()).then(function(state){
      if(revision!==Ch_relinkRevision || owner!==Ch_deliveryAccount(r))return;
      Ch_deliveryRelink=state?.relinkRequired===true;Ch_refreshSync();
    }).catch(function(){});
  }
  if(typeof vault.onUnlock==="function")vault.onUnlock(function(){Ch_refreshHeader();readDeviceStatus()});
  r.addEventListener("vilda:sync-epoch-required",readDeviceStatus);
  r.addEventListener("vilda:sync-relink-changed",readDeviceStatus);
  readDeviceStatus();
}
function Ch_refreshHeader(){Cm_refreshSaveLabel();Cm_refreshVisitReturn();Ch_bindVault();Ch_bindPrivacy();Ch_refreshSearch();Ch_refreshSaveState();Ch_refreshMenuPro();Ch_refreshSync()}
function Ch_saveShortcut(event){
  if(event.defaultPrevented||event.isComposing||event.altKey||event.shiftKey||
      (!event.ctrlKey&&!event.metaKey)||String(event.key).toLowerCase()!=="s")return;
  const context=Ch_saveContext();
  if(!Cm_hasGabinetAccess())return;
  event.preventDefault();
  if(event.repeat)return;
  let menu=o;
  if(r.frameElement?.matches("iframe.app-pane")){
    if(r.frameElement.hidden||!r.frameElement.isConnected)return;
    menu=r.parent.document;
  }
  const button=menu.getElementById("saveDataBtnSidebar");
  if(!button)return;
  // A modal may hold uncommitted draft fields. Its own submit remains in charge.
  for(const doc of new Set([menu,context?.doc].filter(Boolean))){
    if(Array.from(doc.querySelectorAll('dialog[open],[role="dialog"][aria-modal="true"]')).some(dialog=>dialog.getClientRects().length)){
      F(button,"Doko\u0144cz lub zamknij otwarte okno przed zapisaniem wizyty.");return;
    }
  }
  const visitAction=context?.win?.VildaDataImportExport?.getHomeVisitSaveAction?.();
  if(visitAction?.reason&&!menu.defaultView?.VildaShell?.canSaveMenuVisit?.()){F(button,visitAction.reason);return}
  if(button.hasAttribute("disabled")||button.getAttribute("aria-disabled")==="true"){
    F(button,button.getAttribute("data-tip")||"Aby zapisa\u0107 dane, rozpocznij wizyt\u0119 lub otw\u00F3rz wizyt\u0119 do edycji.");return;
  }
  button.click();
}
function Ch_bindHeader(){
  if(Ch_bound){Ch_refreshHeader();return}Ch_bound=true;
  o.addEventListener("keydown",Ch_saveShortcut);
  // One command owner for the drawer, keyboard shortcut and phone shortcut.
  // Read its live state again, even if the mirror has not repainted yet.
  var save=o.querySelector("[data-header-menu-save]");
  if(save)save.addEventListener("click",function(){
    var action=o.getElementById("saveDataBtnSidebar");
    if(!action||action.hasAttribute("disabled")||action.getAttribute("aria-disabled")==="true"){
      F(save,action?.getAttribute("data-tip")||Cm_unavailable);return;
    }
    action.click();
  });
  if(!r.frameElement&&typeof r.setInterval==="function")r.setInterval(function(){
    if(o.visibilityState!=="hidden")Cm_refreshVisitReturn();
  },1000);
  var button=o.getElementById("vildaHeaderSearchBtn");
  if(button)button.addEventListener("click",function(){Ch_openSearch(button)});
  o.addEventListener("click",function(event){
    var node=event.target&&event.target.closest?event.target.closest('#vildaRemindersBtn,[data-vilda-chrome-menu-btn],[data-header-menu-save],.chrome-brand,.sidebar-inner a,.sidebar-inner button,.chrome-drawer-panel a,.chrome-drawer-panel button'):null;
    if(node)Ch_searchReturn=null;
  },true);
  if(typeof r.MutationObserver==="function"){
    var patient=o.getElementById("vildaPatientChip"),pro=o.getElementById("vildaProBadge"),sync=o.getElementById("vildaSyncBtn");
    if(patient)new r.MutationObserver(Ch_refreshSaveState).observe(patient,{attributes:true,attributeFilter:["class","title","aria-expanded"]});
    if(pro)new r.MutationObserver(Ch_refreshMenuPro).observe(pro,{attributes:true,attributeFilter:["style","hidden","data-pro-state"],childList:true,characterData:true,subtree:true});
    if(sync)new r.MutationObserver(Ch_refreshSync).observe(sync,{attributes:true,attributeFilter:["class","data-sync-state","data-offline","data-cloud-only"]});
    var panes=o.getElementById("appPanes");
    if(panes){
      new r.MutationObserver(Ch_refreshSaveState).observe(panes,{childList:true,subtree:true,attributes:true,attributeFilter:["hidden"]});
      panes.addEventListener("load",Ch_refreshSaveState,true);
    }
    new r.MutationObserver(Ch_refreshSearch).observe(o.documentElement,{attributes:true,attributeFilter:["class"]});
    new r.MutationObserver(function(records){
      if(!Ch_searchReturn)return;
      if(records.some(function(record){return Array.prototype.some.call(record.removedNodes,function(node){return node.nodeType===1&&node.matches(".vilda-reminders-modal-overlay")})}))Ch_restoreSearchFocus();
    }).observe(o.body,{childList:true});
  }
  ["vilda:auth-loaded","vilda:auth-state-settled","vilda:auth-boot-settled","vilda:session-changed","vilda:guest-mode-changed","vildaProAccessChanged"].forEach(function(name){o.addEventListener(name,Ch_refreshHeader)});
  o.addEventListener("vilda:user-state-cleared",function(){Ch_retireStartup();Ch_resetSearch();Ch_refreshHeader()});
  o.addEventListener("vilda:sync-status-changed",Ch_syncStatusChanged);
  r.addEventListener("focus",function(){
    if(!Ch_deliveryChannel&&Ch_deliveryState==="ok"){Ch_deliveryRevision++;Ch_deliveryState="idle";Ch_refreshSync()}
  });
  o.addEventListener("vilda:sync-stale-device",function(event){Ch_deliveryStale=!!(Ch_deliveryAccount(r)&&event.detail?.warn);Promise.resolve().then(Ch_refreshSync)});
  r.addEventListener("load",Ch_refreshSaveState,{once:true});
  r.addEventListener("online",Ch_refreshSync);r.addEventListener("offline",Ch_refreshSync);r.addEventListener("pagehide",function(){Ch_retireStartup();Ch_resetDelivery(null);Ch_resetSearch()});
  Ch_refreshHeader();
}

/* P-MENU-NAVIGATION: shared task groups; form actions keep their source IDs. */
// Clear belongs to the visible, live form, not the shell's legacy save proxy.
// The drawer masks that form with inert/aria-hidden while open, so this visual
// check deliberately leaves those drawer-owned attributes to Cm_closeDrawer.
function Cm_clearDisplayed(node,win){
  if(!node||node.isConnected===false||node.hidden||node.closest&&node.closest("[hidden]"))return false;
  try{var style=win.getComputedStyle(node);if(style.display==="none"||style.visibility==="hidden")return false}catch{return false}
  return !!(node.getClientRects&&node.getClientRects().length);
}
function Cm_clearOwner(win){
  try{
    var vault=win.VildaVault,ui=win.VildaAuthUI,session=win.VildaSession;
    var guest=win.VildaGuestMode===true||!!(ui&&typeof ui.isGuestMode==="function"&&ui.isGuestMode());
    var unlocked=!!(vault&&typeof vault.isUnlocked==="function"&&vault.isUnlocked());
    if(!guest&&vault&&!unlocked)return null;
    if(!guest&&ui&&typeof ui.isLoggedIn==="function"&&!ui.isLoggedIn())return null;
    if(!guest&&session&&typeof session.isLoggedIn==="function"&&!session.isLoggedIn())return null;
    if(ui&&typeof ui.isBootReady==="function"&&!ui.isBootReady())return null;
    var user=vault&&typeof vault.getCurrentUser==="function"?vault.getCurrentUser():null;
    return {vault:vault,userId:user&&user.userId||null,guest:guest,unlocked:unlocked};
  }catch{return null}
}
function Cm_clearBlocked(doc,win){
  try{
    if(doc.documentElement.classList.contains("vilda-auth-locked"))return true;
    var auth=doc.getElementById("vilda-auth-ui-root");
    if(auth&&Cm_clearDisplayed(auth,win)&&auth.querySelector(".vilda-auth-screen,.vilda-auth-patients,.vilda-auth-patient-card,.vilda-auth-overlay"))return true;
    var dialogs=doc.querySelectorAll('dialog[open],[aria-modal="true"],[role="dialog"]');
    for(var index=0;index<dialogs.length;index++){
      var dialog=dialogs[index];
      // The status popover fades for 180 ms after te() closes it. Its
      // hidden attribute changes later, without a second menu refresh.
      if(dialog===h&&!O)continue;
      if(dialog.closest&&dialog.closest("[data-vilda-chrome-drawer]"))continue;
      if(Cm_clearDisplayed(dialog,win))return true;
    }
    return false;
  }catch{return true}
}
// The native decision verifies a first automatic visit allocation. An already
// identified encounter must stay the same through every handoff.
function Cm_closeVisitId(win,patientId){
  return win.VildaVisitContext?.capture?.(null,{patientId:patientId,readOnly:true})?.visitId||null;
}
function Cm_clearContext(ownSave){
  var source=Ch_saveContext();if(!source)return null;
  try{
    var win=source.win,doc=source.doc,clcr=!!doc.getElementById("clcrForm");
    var form=doc.getElementById(clcr?"clcrForm":"calcForm"),button=doc.getElementById(clcr?"clearBtn":"clearAllDataBtn");
    var rapid=win.VildaHomeGabinet?.captureRapidClear?.();
    var patientId=win.sessionStorage?.getItem("vildaCurrentPatientId")||null;
    var workspace=doc.querySelector("[data-vhome-screen]"),card=win.VildaHomeGabinet?.capturePatientClose?.();
    var closePatient=!!(patientId&&win.__VILDA_HOME_GABINET_PREVIEW__===true&&win.VildaProAccess?.hasAccess());
    // Start, the office and registration can cover an entirely different
    // working patient. Only a visible owned chart or the rapid form can act.
    if(workspace&&!card&&!rapid)return null;
    if(closePatient&&(rapid||win.VildaPanelPacjent?.wlasciciel?.()!==patientId||!win.VildaSaveStatusIndicator?.getCurrentDecision))return null;
    var surface=card?doc.getElementById("vhomeGabinetHeader"):rapid?doc.querySelector("[data-rapid-save]"):clcr?form:button;
    // P-KLIRENS-WYCZYSC: on Klirens the page button clears only Klirens data and hides
    // while no formula is active; the menu ends the work with the patient, so there it
    // needs the displayed Klirens form, not the visible page button.
    if(!form||!button||doc.readyState==="loading"||button.disabled||button.getAttribute("aria-disabled")==="true"||button.getAttribute("aria-busy")==="true"||typeof button.click!=="function"||!Cm_clearDisplayed(surface,win))return null;
    var owner=Cm_clearOwner(win),host=Cm_clearOwner(r),panel=win.VildaPanelPacjent,guard=win.VildaUnsavedGuard;
    if(!owner||!host||owner.userId!==host.userId||owner.guest!==host.guest||owner.unlocked!==host.unlocked)return null;
    if(win.__vildaPersistRestoring===true||win.__vildaLustroWpis===true||panel&&typeof panel.nieaktualny==="function"&&panel.nieaktualny())return null;
    var data=win.VildaDataImportExport,dob=win.VildaDobAge;
    if(data&&typeof data.isMainSessionRestorePending==="function"&&data.isMainSessionRestorePending()||dob&&typeof dob.restorePending==="function"&&dob.restorePending())return null;
    if(Cm_clearBlocked(o,r)||doc!==o&&Cm_clearBlocked(doc,win))return null;
    if(!guard||typeof guard.run!=="function"||win.VildaClearRecovery?.ready()===false)return null;
    var indicator=win.VildaSaveStatusIndicator;
    var saving=data&&typeof data.isSaveUserDataPending==="function"?data.isSaveUserDataPending():null;
    if(saving===true)return null;
    if(indicator&&typeof indicator.getState==="function"&&indicator.getState()==="saving"){
      // The guard can confirm its exact receipt before the cached label paints.
      // Only a completed real operation and a fresh ready decision explain that
      // presentation lag; absent APIs and active/unready saves stay blocked.
      if(saving!==false)return null;
      var ready=typeof indicator.getCurrentDecision==="function"&&indicator.getCurrentDecision().ready===true;
      var receipt=ownSave&&ownSave.receipt;
      var confirmed=!!(ownSave&&ownSave.indicator===indicator&&receipt&&receipt.saved===true&&receipt.referenceVerified===true&&
        typeof receipt.snapshotId==="string"&&receipt.snapshotId&&typeof indicator.isCurrentDecisionAfterSave==="function"&&
        indicator.isCurrentDecisionAfterSave(ownSave.scope,receipt)===true);
      if(!ready&&!confirmed||data.isSaveUserDataPending()!==false)return null;
    }
    return {win:win,doc:doc,button:button,clcr:clcr,rapid:rapid,card:card,closePatient:closePatient,patientId:patientId,visitId:closePatient?Cm_closeVisitId(win,patientId):null,guard:guard,owner:owner,host:host,href:String(win.location.href),hostHref:String(r.location.href)};
  }catch{return null}
}
// P-WYCZYSC-START: after a reload (an app update, or the iPhone app reopened) a
// visit that could not be reopened leaves Start or the office above the
// session's patient. The status then warns of unsaved data, yet no visible form
// can act. Clear reopens that patient's card and asks the card's close question
// there, so the clinician sees whose data it concerns. A saved chart uses
// the same verified return as the tools.
function Cm_clearReopenContext(){
  var source=Ch_saveContext();if(!source)return null;
  try{
    var win=source.win,doc=source.doc,gabinet=win.VildaHomeGabinet,panel=win.VildaPanelPacjent;
    var patientId=win.sessionStorage?.getItem("vildaCurrentPatientId")||null;
    var screen=doc.querySelector("[data-vhome-screen]")?.getAttribute("data-vhome-screen");
    if(!patientId||screen!=="start"&&screen!=="office"||doc.readyState==="loading"||win.VildaClearRecovery?.ready()===false)return null;
    if(win.__VILDA_HOME_GABINET_PREVIEW__!==true||!win.VildaProAccess?.hasAccess()||typeof gabinet?.openOverview!=="function")return null;
    if(gabinet.captureRapidClear?.()||gabinet.capturePatientClose?.()||panel?.wlasciciel?.()!==patientId||panel.nieaktualny?.())return null;
    var owner=Cm_clearOwner(win),host=Cm_clearOwner(r);
    if(!owner||!host||owner.guest||owner.userId!==host.userId||owner.guest!==host.guest||owner.unlocked!==host.unlocked)return null;
    if(win.__vildaPersistRestoring===true||win.__vildaLustroWpis===true)return null;
    var data=win.VildaDataImportExport,dob=win.VildaDobAge,indicator=win.VildaSaveStatusIndicator;
    if(data?.isMainSessionRestorePending?.()||dob?.restorePending?.()||data?.isSaveUserDataPending?.()===true)return null;
    var decision=indicator?.getCurrentDecision?.();
    if(decision?.ready!==true||decision.state!=="dirty"&&decision.state!=="error"||indicator.getState?.()==="saving")return null;
    if(Cm_clearBlocked(o,r)||doc!==o&&Cm_clearBlocked(doc,win))return null;
    return {win:win,doc:doc,patientId:patientId,owner:owner};
  }catch{return null}
}
// P-FORMULARZ-BEZ-KARTY (owner decision 2026-12-02): the form holds a kartoteka
// patient's data, yet no card is open (the patient was deleted, or the card's ID
// was lost). It cannot be saved, and Start shows no form to clear. Clear asks the
// guard's discard question for that form and then runs the form's own Clear. It
// never binds the patient; a saved or a typed new patient keeps the rule above.
function Cm_clearUnboundContext(){
  var source=Ch_saveContext();if(!source)return null;
  try{
    var win=source.win,doc=source.doc,indicator=win.VildaSaveStatusIndicator;
    var unbound=typeof indicator?.getUnboundForm==="function"?indicator.getUnboundForm():null;
    // P-PRO-HISTORY: Start covers data of another plan. They can only be discarded.
    var plan=win.VildaPersistence?.isGrowthSessionBlocked?.()===true&&indicator?.getCurrentDecision?.()?.planConflict==="draft";
    var patientId=win.sessionStorage?.getItem("vildaCurrentPatientId")||null;
    if(!unbound&&!plan||doc.readyState==="loading"||!plan&&patientId)return null;
    // Start keeps its native form, and its Clear button, below the workspace.
    var button=doc.getElementById("clearAllDataBtn");
    if(!button||button.disabled||button.getAttribute("aria-disabled")==="true"||button.getAttribute("aria-busy")==="true"||typeof button.click!=="function")return null;
    var owner=Cm_clearOwner(win),host=Cm_clearOwner(r),guard=win.VildaUnsavedGuard;
    if(!owner||!host||owner.guest||owner.userId!==host.userId||owner.guest!==host.guest||owner.unlocked!==host.unlocked)return null;
    if(win.__vildaPersistRestoring===true||win.__vildaLustroWpis===true)return null;
    var data=win.VildaDataImportExport,dob=win.VildaDobAge;
    if(data?.isMainSessionRestorePending?.()||dob?.restorePending?.()||data?.isSaveUserDataPending?.()===true)return null;
    var decision=indicator.getCurrentDecision?.();
    if(plan?decision?.planConflict!=="draft":decision?.ready!==true||decision.state!=="new_patient"||indicator.getState?.()==="saving")return null;
    if(Cm_clearBlocked(o,r)||doc!==o&&Cm_clearBlocked(doc,win))return null;
    if(!guard||typeof guard.run!=="function"||win.VildaClearRecovery?.ready()===false)return null;
    return {win:win,doc:doc,button:button,unbound:unbound,plan:plan,patientId:patientId,guard:guard,owner:owner,host:host,href:String(win.location.href),hostHref:String(r.location.href)};
  }catch{return null}
}
function Cm_clearUnbound(context,opener){
  Cm_closeDrawer({reason:"handoff"});
  function current(){
    if(!Cm_clearPendingCurrent(context))return false;
    if(context.plan)try{return (context.win.sessionStorage.getItem("vildaCurrentPatientId")||null)===context.patientId&&context.win.VildaPersistence.isGrowthSessionBlocked()===true}catch{return false}
    try{return context.win.sessionStorage.getItem("vildaCurrentPatientId")===null&&context.win.VildaSaveStatusIndicator.getUnboundForm()?.patientId===context.unbound.patientId}catch{return false}
  }
  if(!current()){Cm_refreshClear();return false}
  var request={context:context};Cm_clearCurrent.pending=request;Cm_refreshClear();
  var settled=false;
  function finish(proceed){
    if(settled)return;settled=true;
    if(Cm_clearCurrent.pending!==request)return;
    var still=current();Cm_clearCurrent.pending=false;
    try{if(proceed&&still&&!Cm_labBlocksClear(opener))Cm_clearPatientClick(context.button)}
    finally{Cm_refreshClear()}
    if(!proceed&&still&&Cm_visible(opener))Cm_focus(opener);
  }
  try{
    context.guard.run({reason:"clear",patientLabel:context.unbound?.name,isCurrent:current,
      onProceed:function(){finish(true)},onCancel:function(){finish(false)}});
  }catch{finish(false)}
  return true;
}
function Cm_clearReopen(reopen,opener){
  Cm_closeDrawer({reason:"handoff"});
  if(!Ch_homeGabinet("openOverview",reopen.patientId)){Cm_refreshClear();return false}
  var sequence=(Cm_clearReopen.sequence||0)+1,tries=0;Cm_clearReopen.sequence=sequence;
  // The card renders synchronously; its form controls can settle a few ticks later.
  (function ask(){
    if(sequence!==Cm_clearReopen.sequence||Cm_clearCurrent.pending)return;
    var source=Ch_saveContext(),owner=source&&Cm_clearOwner(source.win);
    if(!source||source.win!==reopen.win||source.doc!==reopen.doc||!owner||owner.userId!==reopen.owner.userId||
      reopen.win.sessionStorage.getItem("vildaCurrentPatientId")!==reopen.patientId)return;
    var context=Cm_clearContext();
    if(context&&context.closePatient&&context.card&&context.patientId===reopen.patientId){Cm_clearCurrent(opener);return}
    if(++tries<40)r.setTimeout(ask,50);else Cm_refreshClear();
  })();
  return true;
}
function Cm_sameClearContext(context,ownSave){
  var current=Cm_clearContext(ownSave);if(!context||!current)return false;
  function same(a,b){return a.vault===b.vault&&a.userId===b.userId&&a.guest===b.guest&&a.unlocked===b.unlocked}
  return (!context.closePatient||current.closePatient&&context.patientId===current.patientId&&(!context.visitId||context.visitId===current.visitId)&&
    (!context.card||context.card.current(ownSave?.receipt)))&&(!context.rapid||context.rapid.current())&&!!context.rapid===!!current.rapid&&context.win===current.win&&context.doc===current.doc&&context.button===current.button&&context.guard===current.guard&&context.href===current.href&&context.hostHref===current.hostHref&&same(context.owner,current.owner)&&same(context.host,current.host);
}
function Cm_clearPendingCurrent(context){
  var source=Ch_saveContext();if(!source||source.win!==context.win||source.doc!==context.doc||context.button.isConnected===false||context.rapid&&!context.rapid.current())return false;
  try{
    var owner=Cm_clearOwner(source.win),host=Cm_clearOwner(r);
    function same(a,b){return !!(a&&b&&a.vault===b.vault&&a.userId===b.userId&&a.guest===b.guest&&a.unlocked===b.unlocked)}
    if(context.closePatient&&(source.win.sessionStorage?.getItem("vildaCurrentPatientId")!==context.patientId||
        source.win.VildaPanelPacjent?.wlasciciel?.()!==context.patientId||context.visitId&&Cm_closeVisitId(source.win,context.patientId)!==context.visitId))return false;
    return context.href===String(source.win.location.href)&&context.hostHref===String(r.location.href)&&same(context.owner,owner)&&same(context.host,host);
  }catch{return false}
}
/* P-KLIRENS-WYCZYSC (owner decision 2026-11-12): a plain click of the Klirens page
   button clears only the Klirens data. The menu and the shell echo end the work with
   the patient, so they carry an explicit clcrClearPatient event flag; without it the
   session, identity and echo modules stay out. Start and DocPro are unchanged. */
function Cm_clearPatientClick(button){
  var win=button&&button.ownerDocument&&button.ownerDocument.defaultView;
  if(button&&button.id==="clearBtn"&&win&&typeof win.MouseEvent==="function"){
    var event=new win.MouseEvent("click",{bubbles:true,cancelable:true,view:win});
    event.clcrClearPatient=true;button.dispatchEvent(event);return;
  }
  button.click();
}
/* A verified, visible form owns the only destructive action. Tools return
   to the current chart for confirmation, including in read-only mode. */
// Keep a normal handoff inert. A failed document or a partial initialization
// that never signals readiness must still offer recovery after the shell timeout.
let Cm_clearWait=null;
function Cm_clearWaiting(source,presentation){
  const route=r.VildaShell?.getCurrentRoute?.(),doc=source?.doc;
  const waiting=!!presentation?.loading||presentation?.clear!=null;
  if(Cm_clearWait&&(!waiting||Cm_clearWait.route!==route||Cm_clearWait.doc!==doc)){
    r.clearTimeout(Cm_clearWait.timer);Cm_clearWait=null;
  }
  if(!waiting)return false;
  if(!Cm_clearWait){
    const wait=Cm_clearWait={route,doc,expired:false};
    wait.timer=r.setTimeout(function(){
      if(wait===Cm_clearWait){wait.expired=true;Cm_refreshClear()}
    },8000);
  }
  return !Cm_clearWait.expired;
}
// Only the visible calculator can reset its own inputs. No patient Clear
// event: it would also invalidate calculations in the other panels.
function Cm_localClear(source){
  try{
    if(!source||r.frameElement)return null;
    const {win,doc}=source,shell=r.VildaShell;
    const pages={"homa-ir.html":"homa","steroidy.html":"steroidy","przelicznik-jednostek.html":"lab","cukrzyca.html":"cukrzyca","kalkulator-gh.html":"gh"};
    const route=pages[win.location.pathname.split("/").pop()];
    if(!route||doc.readyState!=="complete"||win.document!==doc||
       (shell?shell.getCurrentRoute()!==route:win!==r))return null;
    const host=Cm_clearOwner(r),session=win.VildaSession;
    if(!host||!session||!host.guest&&(!host.userId||!host.unlocked))return null;
    const generation=shell?.getPatientContextToken(),ticket=shell?.captureSessionWriter(win);
    const byId=id=>doc.getElementById(id);
    function selection(){
      const active=Ch_saveContext(),now=Cm_clearOwner(r);
      if(active?.win!==win||active.doc!==doc||r.VildaShell!==shell||!now||
         host.vault!==now.vault||host.userId!==now.userId||host.guest!==now.guest||host.unlocked!==now.unlocked||
         win.VildaSession!==session||win.sessionStorage.getItem("vildaCurrentPatientId")||win._vildaCurrentPatientId||
         Ch_headerPatient()||Cm_clearBlocked(o,r)||doc!==o&&Cm_clearBlocked(doc,win))return null;
      if(shell&&(!ticket||shell.getCurrentRoute()!==route||!shell.isSessionWriterCurrent(ticket,win)||
          shell.getPatientContextToken()!==generation||shell.getHeaderPatient()||shell.isMenuSaving()))return null;
      // Some reference tools have only a session bridge, no vault in the frame.
      if(host.guest?session.hasSessionKey()||session.isLoggedIn():
          !session.isLoggedIn()||!session.hasSessionKey()||
          win.VildaVault&&win.VildaVault.getCurrentUser()?.userId!==host.userId)return null;
      if(win.VildaAuthUI?.isBootReady?.()===false)return null;
      function local(id,label,action){
        const button=byId(id);
        if(!Cm_clearDisplayed(button,win)||button.disabled||button.getAttribute("aria-disabled")==="true"||
           button.getAttribute("aria-busy")==="true")return null;
        return {key:id,button,label,action};
      }
      if(route==="homa"&&typeof win.resetHoma==="function")return local("resetBtn","pola i wynik HOMA-IR");
      if(route==="gh")return local("ghKalkWyczysc","pola i wynik kalkulatora dawki GH / IGF-1");
      if(route==="steroidy"&&typeof win.vildaClearSteroidCalculation==="function")
        return local("calcForm","pola i wyniki kalkulatora Steroidy",win.vildaClearSteroidCalculation);
      if(route==="lab"&&win.VildaLabConverterRuntime&&!byId("labPinOverlay")){
        const card=byId("labPackageCard");
        if(card?.hidden&&byId("labModeSingle")?.getAttribute("aria-selected")==="true")
          return local("labClearBtn","pola pojedynczego badania");
        // A locked package, its creator or a hidden entry form has no local reset.
        if(card&&!card.hidden&&byId("labModePackage")?.getAttribute("aria-selected")==="true")
          return local("labPkgClear","pola bie\u017c\u0105cego pakietu bada\u0144");
      }
      if(route==="cukrzyca"&&win.vildaDiabetesPersistence){
        // The launcher removes all saved calculations. The daily calculator
        // also deletes its table. Neither is a field reset.
        if(Cm_clearDisplayed(byId("macroContent"),win))return local("clearMacroFormBtn","sk\u0142adniki i wynik posi\u0142ku");
        if(Cm_clearDisplayed(byId("doseContent"),win))return local("doseClearBtn","pola i wynik kalkulatora dawki");
      }
      return null;
    }
    const selected=selection();
    if(!selected)return null;
    return {mode:"local",key:selected.key,title:"Wyczy\u015b\u0107 "+selected.label,run(){
      try{
        const token=host.guest?null:host.vault.captureSyncOperationSession();
        function current(){
          const item=selection();
          if(!item||item.button!==selected.button||item.action!==selected.action)return false;
          if(!host.guest)host.vault.assertSyncOperationSession(token);
          const main=win.VildaPersistence.readMainSession();
          return !main?.patientId&&!main?.visit?.patientId;
        }
        // Macro already asks about discarding ingredients in its native handler.
        if(!current()||selected.key!=="clearMacroFormBtn"&&!r.confirm("Wyczy\u015bci\u0107 "+selected.label+"?")||!current())return false;
        if(selected.action)return selected.action();
        selected.button.click();
        return true;
      }catch{return false}
    }};
  }catch{return null}
}

function Cm_clearMode(presentation){
  const source=Ch_saveContext(),win=source?.win,doc=source?.doc;
  if(Cm_clearCurrent.pending||Cm_clearVisit.pending||r.VildaShell?.isMenuSaving?.()||
      Cm_clearBlocked(o,r)||Cm_clearWaiting(source,presentation))return {mode:"blocked"};
  try{
    if(win?.__VILDA_HOME_GABINET_PREVIEW__===true&&win.VildaProAccess?.isRenewing?.()&&
        win.sessionStorage.getItem("vildaCurrentPatientId")&&doc?.querySelector("[data-docpro-clear-label]"))return {mode:"blocked"};
    if(doc&&doc!==o&&Cm_clearBlocked(doc,win)||
        win?.VildaDataImportExport?.isSaveUserDataPending?.()||
        doc?.querySelector('[data-vhome-screen="registration"]')||win?.VildaHomePatientNative?.hasOpenInlineEditor?.())return {mode:"blocked"};
    if(Cm_clearWait?.expired||doc?.readyState==="complete"&&
        (doc.getElementById("clearAllDataBtn")||doc.getElementById("clcrForm"))&&
        (win.VildaClearRecovery?.ready()===false||!win.VildaUnsavedGuard?.run))return {mode:"recovery"};
    const context=Cm_clearContext();
    if(context)return {mode:context.closePatient?"patient":win.VildaSaveStatusIndicator?.getUnboundForm?.()?"unbound":"calculation",context};
    if(win?.VildaSaveStatusIndicator?.getState?.()==="saving")return {mode:"blocked"};
    const reopen=Cm_clearReopenContext();
    if(reopen)return {mode:"patient",reopen};
    const unbound=Cm_clearUnboundContext();
    if(unbound)return {mode:"unbound",unbound,title:unbound.plan?"Odrzu\u0107 dane z innego planu lub sprzed zalogowania i wyczy\u015b\u0107 formularz":undefined};
    const route=r.VildaShell?.getCurrentRoute?.();
    if(route!=="docpro"&&route!=="klirens"&&(route||win?.VildaHomeGabinet)){
      const header=Ch_headerPatient();
      if(header&&!header.parked&&!header.busy){
        const browse=header.mode==="browse";
        const visit=browse?(r.VildaShell||win.VildaHomeGabinet)?.captureCardReturn?.():Cm_visitReturn();
        if(visit&&header.patientId===visit.patientId&&header.visitId===visit.visitId&&visit.isCurrent())
          return {mode:browse?"card":"visit",visit};
      }
    }
    if(!Ce()&&!presentation?.unbound){
      const local=Cm_localClear(source);
      if(local)return local;
    }
    return {mode:"blocked",title:Ce()?"Otw\u00f3rz kart\u0119 pacjenta, aby zako\u0144czy\u0107 prac\u0119.":"Brak aktywnego formularza do wyczyszczenia."};
  }catch{ /* Unreadable or partially loaded panels never authorize a clear. */ }
  return {mode:"blocked"};
}
// Closing the chart resets the lab pane too, including a hidden tab or
// package. Read the actual inputs on click and after the close question.
function Cm_labBlocksClear(opener){
  if(!r.VildaShell?.getLabClearState)return false;
  let state;
  try{state=r.VildaShell.getLabClearState()}catch{}
  if(state==="ready")return false;
  const text=state==="pending"?"W Jednostkach lab. s\u0105 niezapisane wyniki. Zapisz je lub wyczy\u015b\u0107 pola badania.":
    "Nie mo\u017cna teraz sprawdzi\u0107 wynik\u00f3w. Doko\u0144cz prac\u0119 w Jednostkach lab. i spr\u00f3buj ponownie.";
  const notice=Ch_saveContext()?.win.VildaDymek||r.VildaDymek;
  if(opener?.closest?.("[data-vilda-chrome-drawer]"))F(opener,text);
  else if(notice?.pokaz)notice.pokaz(text,{ton:"uwaga"});
  else if(opener)F(opener,text);
  return true;
}
async function Cm_clearVisit(visit,opener){
  try{
    const home=r.VildaShell?o.querySelector('#appPanes iframe.app-pane[title="Start"]')?.contentWindow:r;
    if(!home||!visit.isCurrent())return;
    Cm_closeDrawer({reason:"handoff"});
    Cm_clearVisit.pending=true;Cm_refreshClear();
    if(!await visit.open()||!(visit.ownerCurrent||visit.isCurrent)())return;
    const current=Cm_clearContext();
    if(!current?.card||!current.closePatient||current.win!==home||current.patientId!==visit.patientId||
        visit.visitId&&current.visitId!==visit.visitId||!current.card.current())return;
    Cm_clearCurrent(opener,false,current);
  }catch{ /* A cancelled return cannot be retried on a later patient. */ }
  finally{Cm_clearVisit.pending=false;Cm_refreshClear()}
}
function Cm_clearMenu(opener){
  const action=Cm_clearMode(Cm_navigationPresentation());
  // A click intended to open help must never delete anything if the form
  // happened to finish loading since the previous paint.
  if(action.mode!==opener.getAttribute("data-clear-mode")||action.key&&action.key!==opener.getAttribute("data-clear-key")){Cm_refreshClear();return}
  if(action.mode==="blocked")return;
  if(action.mode==="local"){Cm_closeDrawer({reason:"handoff"});action.run();Cm_refreshClear();return}
  if(action.mode==="recovery"){
    Cm_closeDrawer({reason:"handoff"});
    r.VildaClearRecovery?.open();
  }else if((action.visit||action.reopen||action.unbound)&&Cm_labBlocksClear(opener))return;
  else if(action.visit)Cm_clearVisit(action.visit,opener);
  else if(action.reopen)Cm_clearReopen(action.reopen,opener);
  else if(action.unbound)Cm_clearUnbound(action.unbound,opener);
  else if(action.context)Cm_clearCurrent(opener);
}
// P-WYLOGUJ-PYTANIE (decyzja wlasciciela 2026-12-23): wylogowanie klikniete przez
// lekarza pyta o niezapisane zmiany. Strony kalkulatorow, ktore nie laduja okna,
// pobieraja je dopiero tutaj. Gdy sie nie wczyta, o niezapisana prace pyta przegladarka.
function Cm_signOut(vault,load){
  if(Cm_signOut.pending)return;
  function leave(){Cm_signOut.pending=false;try{vault.lock("manual")}catch{}}
  function plain(){
    Cm_signOut.pending=false;
    if(!vault.isUnlocked())return;
    var work;
    try{
      var store=r.sessionStorage,saved=JSON.parse(store.getItem("vilda-save-ref-v1")||"null");
      var open=store.getItem("vildaCurrentPatientId"),session=open?null:r.VildaPersistence.readMainSession(),user=session?.user||{};
      var now=r.VildaSaveStatusIndicator?.getCurrentDecision?.();
      work=!!(now&&(now.ready?/^(dirty|new_patient)$/.test(now.state):open)||saved?.dirty===true||
        open&&!now&&!saved?.fp||r.VildaSession?.getUnsentWindows?.().length||session?.name||user.firstName||user.lastName||user.weight||user.height);
    }catch{work=true}
    if(!work||r.confirm("Nie mo\u017cna potwierdzi\u0107, \u017ce dane pacjenta s\u0105 zapisane w karcie. Wylogowa\u0107 si\u0119 mimo to? Niezapisane dane przepadn\u0105."))leave();
  }
  function ask(){
    Cm_signOut.pending=false;
    if(!vault.isUnlocked())return;
    var guard=r.VildaUnsavedGuard;
    if(!guard||typeof guard.signOut!=="function"){plain();return}
    guard.signOut({vault:vault,onProceed:leave,onCancel:function(){
      Cm_focus(Array.prototype.find.call(o.querySelectorAll(".chrome-menu-logout,[data-vilda-chrome-menu-btn]"),Cm_visible));
    }});
  }
  if(r.VildaUnsavedGuard){ask();return}
  Cm_signOut.pending=true;r.__vildaGuardSignOutOnly=true;
  var late=r.setTimeout(function(){late=null;plain()},4000);
  function loaded(next){return function(){if(late===null)return;r.clearTimeout(late);next()}}
  load({type:"script",href:"vilda_unsaved_guard.js?v=31",test:function(){return !!r.VildaUnsavedGuard}}).then(loaded(ask),function(){
    // Nieudany znacznik skryptu zablokowalby ponowne pobranie przy nastepnym kliknieciu.
    var failed=o.querySelector('script[src*="vilda_unsaved_guard.js"]');if(failed)failed.remove();
    loaded(plain)();
  });
}
// P-WYLOGUJ-PYTANIE: okna z wlasnym zapisem (notatka, termin, rozpoznanie). Pierwszy ruch lekarza w oknie zapamietuje
// stan jego pol (tylko w pamieci strony). Po nim VildaUnsavedGuard rozpoznaje zmiane, a tego, co aplikacja wypelnila
// przy otwarciu, nie bierze za wpis. Zamkniete okno moze otworzyc sie z inna trescia, wiec zapomina swoj stan.
var Cm_editors='dialog[open],.vilda-edit2,[data-vhome-screen="registration"],#noteEditorOverlay.is-open,#tzNewTermOverlay,#tzWlOverlay,#tzEpOverlay,'+
  '#tzWlBatchOverlay,#tzNoteEditorOverlay,#tzNewListOverlay,#tzSchedOverlay,#tzGhVisitOverlay,#vilda-epicrisis-overlay,.vilda-patient-note-editor-overlay,'+
  '.vilda-kr-nakladka,.vilda-quick-measure-overlay,.vilda-pl-overlay,.vdo-dialog,.vb22-reminder-form,.pt-group-form,.pubc-edytor,#labPinOverlay,'+
  '#labPkgCreator,#ghTherapyEditContainer,#ghTherapyRetroContainer,#ghZWierszaPanel,'+
  '#obesityMonitorSection,#bisphosMonitorSection',Cm_editorsTouched=[];
function Cm_touchEditor(event){
  Cm_editorsTouched=Cm_editorsTouched.filter(function(editor){
    if(editor.isConnected&&editor.matches(Cm_editors))return true;
    delete editor.vildaTouched;return false;
  });
  var target=event.target,editor=target&&target.closest?target.closest(Cm_editors):null;
  if(!editor||editor.vildaTouched)return;
  editor.vildaTouched=true;Cm_editorsTouched.push(editor);
  editor.querySelectorAll("input,select,textarea").forEach(function(field){
    // Zmiana bez wczesniejszego ruchu (np. dyktowanie): poprzednia wartosc jest nieznana.
    field.vildaOpened=field===target&&/^(input|change)$/.test(event.type)?null:/^(checkbox|radio)$/.test(field.type)?field.checked:field.value;
  });
}
["pointerdown","keydown","beforeinput","input","change"].forEach(function(type){r.addEventListener(type,Cm_touchEditor,true)});
function Cm_requestPatientClose(opener){return Cm_clearCurrent(opener,true)}
function Cm_clearCurrent(opener,patientOnly,returned){
  if(Cm_clearCurrent.pending||r.VildaShell?.isMenuSaving?.())return false;
  var context=returned||Cm_clearContext();
  if(!context||patientOnly&&(!context.closePatient||opener?.ownerDocument!==context.doc)){Cm_refreshClear();return false}
  if(context.closePatient&&Cm_labBlocksClear(opener))return false;
  Cm_closeDrawer({reason:"handoff"});
  if(!Cm_sameClearContext(context)){Cm_refreshClear();return false}
  var request={context:context};Cm_clearCurrent.pending=request;Cm_refreshClear();
  var settled=false;
  function finish(proceed,ownSave,keepFormFocus){
    if(settled)return;settled=true;
    if(Cm_clearCurrent.pending!==request)return;
    // Save-new may legitimately assign a patient ID. The unsaved guard owns
    // that receipt; this check protects the window, route and account instead.
    var current=context.rapid&&ownSave ? Cm_clearPendingCurrent(context) : Cm_sameClearContext(context,ownSave);
    Cm_clearCurrent.pending=false;
    try{
      if(proceed&&current&&(!context.closePatient||!Cm_labBlocksClear(opener))){
        if(context.rapid)context.rapid.clear(ownSave);
        else {
          Cm_clearPatientClick(context.button);
          if(context.closePatient&&!context.win.sessionStorage.getItem("vildaCurrentPatientId")){
            var shell=Cm_shell();
            if(shell)shell.shell.openStart({office:true});
            else if(context.card)context.win.VildaHomeGabinet.showStart("office",true);
            else {
              // Closing a standalone form retires its patient and opens the office.
              // Its outgoing transition can otherwise suspend the new document's first frame.
              Cm_prepareStandaloneSwap("index.html#gabinet",true);
              context.win.location.assign("index.html#gabinet");
            }
          }
        }
      }
    }finally{Cm_refreshClear()}
    if(!proceed&&current&&!keepFormFocus){
      // On a phone the card's close action sits in Options: return to whichever is visible.
      var cardButton=context.card&&Array.prototype.find.call(context.doc.querySelectorAll("#vhomeGabinetHeader [data-close-patient], #vhomeGabinetHeader [data-visit-actions]"),Cm_visible);
      Cm_focus(Cm_visible(opener)?opener:cardButton||context.button);
    }
  }
  try{
    // Every page, Klirens included (P-KLIRENS-WYCZYSC), asks through the explicit
    // guard: the synthetic patient-clear click skips its capture.
    context.guard.run({confirmClean:!!returned,reason:context.closePatient?"closePatient":"clear",patientLabel:context.card?.patientLabel,
      isCurrent:function(){return Cm_clearPendingCurrent(context)&&(!context.closePatient||context.win.VildaProAccess?.hasAccess())&&(!context.card||context.card.current())},
      rapidClear:context.rapid,onRapidSave:function(){
      if(!context.rapid||!Cm_sameClearContext(context)){finish(false);return}
      context.rapid.save().then(function(receipt){finish(!!receipt,receipt,true)},function(){finish(false,null,true)});
    },onProceed:function(ownSave){finish(true,ownSave)},onCancel:function(){finish(false)}});
  }catch{finish(false)}
  return true;
}
function Cm_scheduleClear(){
  if(Cm_scheduleClear.pending)return;Cm_scheduleClear.pending=true;
  r.setTimeout(function(){Cm_scheduleClear.pending=false;Cm_refreshClear()},0);
}
function Cm_bindClear(source){
  var docs=[o];if(source&&source.doc!==o)docs.push(source.doc);
  var previous=Cm_bindClear.sources||[],same=previous.length===docs.length&&previous.every(function(item,index){return item.doc===docs[index]&&item.auth===docs[index].getElementById("vilda-auth-ui-root")});
  if(same)return;
  previous.forEach(function(item){item.cleanup.forEach(function(remove){remove()})});
  Cm_bindClear.sources=docs.map(function(doc){
    var item={doc:doc,auth:doc.getElementById("vilda-auth-ui-root"),cleanup:[]};
    ["DOMContentLoaded","readystatechange","vildaProAccessChanged","vilda:auth-loaded","vilda:auth-state-settled","vilda:auth-boot-settled","vilda:session-changed","vilda:guest-mode-changed","vilda:patient-loaded","vilda:persist-restored","vilda:main-session-restored","vilda:dob-restored","vilda:user-state-cleared","vilda:home-encounter-changed"].forEach(function(type){
      doc.addEventListener(type,Cm_scheduleClear);item.cleanup.push(function(){doc.removeEventListener(type,Cm_scheduleClear)});
    });
    if(doc.querySelector?.("[data-docpro-clear-label]")){
      doc.addEventListener("vildaProRenewalChanged",Cm_scheduleClear);
      item.cleanup.push(function(){doc.removeEventListener("vildaProRenewalChanged",Cm_scheduleClear)});
    }
    if(typeof r.MutationObserver==="function"){
      var observer=new r.MutationObserver(Cm_scheduleClear);
      if(doc.documentElement)observer.observe(doc.documentElement,{attributes:true,attributeFilter:["class"]});
      if(doc.body)observer.observe(doc.body,{childList:true});
      if(item.auth)observer.observe(item.auth,{childList:true,subtree:true,attributes:true,attributeFilter:["hidden","style","class"]});
      var button=doc.getElementById("clearAllDataBtn")||doc.getElementById("clearBtn");
      if(button)observer.observe(button,{attributes:true,attributeFilter:["hidden","disabled","aria-disabled","aria-busy"]});
      for(const id of ["macroContent","doseContent","labPackageCard","labModeSingle","labModePackage","labPkgClear"]){
        const node=doc.getElementById(id);
        if(node)observer.observe(node,{attributes:true,attributeFilter:["hidden","aria-selected","disabled"]});
      }
      item.cleanup.push(function(){observer.disconnect()});
    }
    return item;
  });
}
function Cm_refreshClear(){
  // External refreshes enter the common renderer; its explicit snapshot calls
  // this function's render-only branch, so status/actions cannot diverge.
  if(!arguments.length){Ch_refreshSaveState();return}
  var source=Ch_saveContext();Cm_bindClear(source);
  var pending=Cm_clearCurrent.pending;
  if(pending&&!Cm_clearPendingCurrent(pending.context))Cm_clearCurrent.pending=false;
  const presentation=arguments[0],action=Cm_clearMode(presentation),mode=action.mode;
  // P-FORMULARZ-BEZ-KARTY: whichever path clears it, the form has no open card.
  var unboundForm=null;try{unboundForm=source?.win.VildaSaveStatusIndicator?.getUnboundForm?.()||null}catch{}
  var nativeLabel=source?.doc.querySelector?.("[data-docpro-clear-label]");
  if(nativeLabel){
    var docpro=source.win,assigned=Ce();
    // Keep routing clicks to the patient guard. Cm_clearContext still
    // requires actual access before it can start a close operation.
    var nativeClose=!!(assigned&&docpro.__VILDA_HOME_GABINET_PREVIEW__===true&&
      (docpro.VildaProAccess?.hasAccess()||docpro.VildaProAccess?.isRenewing?.()));
    var localLabel=nativeClose?"Zamknij kart\u0119 pacjenta":assigned?"Wyczy\u015b\u0107 wszystkie pola":unboundForm?"Wyczy\u015b\u0107 formularz":"Wyczy\u015b\u0107 obliczenie";
    nativeLabel.parentElement.toggleAttribute("data-close-patient",nativeClose);
    if(nativeLabel.textContent!==localLabel)nativeLabel.textContent=localLabel;
  }
  const controls=o.querySelectorAll("[data-menu-clear]");
  const title=action.title||(mode==="patient"?"Zako\u0144cz prac\u0119 z tym pacjentem i wr\u00f3\u0107 do Gabinetu":
    mode==="card"?"Wr\u00f3\u0107 do karty pacjenta, aby potwierdzi\u0107 jej zamkni\u0119cie":
    mode==="unbound"?"Wyczy\u015b\u0107 formularz pacjenta"+(unboundForm?.name?" "+unboundForm.name:"")+" (karta pacjenta nie jest otwarta)":
    mode==="visit"?"Wr\u00f3\u0107 do otwartej wizyty, aby potwierdzi\u0107 zamkni\u0119cie karty":
    mode==="recovery"?"Otw\u00f3rz Start w nowej karcie bez zamykania bie\u017c\u0105cego okna":
    mode==="blocked"&&Cm_clearWait&&!Cm_clearWait.expired?"Trwa wczytywanie formularza\u2026":
    mode==="blocked"?"Doko\u0144cz bie\u017c\u0105c\u0105 czynno\u015b\u0107 przed wyczyszczeniem":"Wyczy\u015b\u0107 wszystkie pola bie\u017c\u0105cego formularza");
  for(const button of controls){
    const disabled=mode==="blocked";
    Cm_paintPreparation(button,disabled?presentation?.clear:null,disabled&&presentation?.loading);
    if(button.disabled!==disabled)button.disabled=disabled;
    Ch_attr(button,"aria-disabled",disabled);
    Ch_attr(button,"aria-busy",!!(Cm_clearCurrent.pending||Cm_clearVisit.pending||disabled&&Cm_clearWait));
    Ch_attr(button,"data-clear-mode",mode);
    if(action.key)Ch_attr(button,"data-clear-key",action.key);else button.removeAttribute("data-clear-key");
    Ch_attr(button,"title",title);
  }
}
function Cm_menuItem(key){
  for(var group=0;group<b.length;group++)for(var index=0;index<b[group].items.length;index++){
    var item=b[group].items[index];if(item.id===key||item.href===key)return item;
  }
  return null;
}
function Cm_menuRow(key,mobile,label){
  var original=Cm_menuItem(key);if(!original)return "";
  var item=Object.assign({},original);if(label)item.label=label;
  if(!mobile)return Ye(item);
  var attrs=item.role==="button"?'type="button" data-drawer-btn="'+g(item.id)+'"':'href="'+g(item.href)+'"';
  var tag=item.role==="button"?"button":"a",classes=item.role==="button"?"chrome-drawer-btn":"";
  if(item.cls)classes+=" "+item.cls;if(item.authOnly)classes+=" auth-only-item";
  if(classes)attrs+=' class="'+g(classes.trim())+'"';
  if(item.authOnly)attrs+=' data-auth-only="true"'+(!$()?' style="display:none"':"");
  return '<li><'+tag+' '+attrs+'><span class="chrome-drawer-icon" data-lucide="'+g(item.icon)+'" aria-hidden="true"></span><span class="chrome-drawer-label">'+g(item.label)+'</span></'+tag+'></li>';
}
function Cm_patientMarkup(mobile){
  return '<div class="chrome-menu-patient"><button type="button" class="chrome-menu-patient-open" data-menu-patient-card><span class="'+(mobile?'chrome-drawer-icon':'sidebar-icon')+'" aria-hidden="true">'+Fe+'</span><span class="chrome-menu-patient-copy"><strong class="chrome-menu-patient-name" data-menu-patient-name>Wybierz pacjenta</strong><small class="chrome-menu-patient-meta" data-menu-patient-meta hidden></small><small data-menu-visit-caption>Karta pacjenta \u2197</small></span></button><button type="button" class="chrome-menu-visit-return" data-menu-visit-return hidden><strong>Wr\u00f3\u0107 do wizyty</strong><small></small></button></div>';
}
function Cm_menuNavigation(mobile){
  var nav=mobile?"chrome-drawer-nav":"sidebar-nav",section=mobile?"chrome-drawer-section":"sidebar-section",title=mobile?"chrome-drawer-section-title":"sidebar-section-title";
  var controlId=mobile?"chrome-drawer-calculators":"chrome-sidebar-calculators";
  var html='<nav class="'+nav+'" aria-label="'+(mobile?'Menu mobilne':'Nawigacja boczna')+'"><div class="'+section+' chrome-menu-office"><div class="'+title+'">Gabinet</div><ul>';
  html+=Cm_menuRow("patientsListBtnSidebar",mobile,"Baza pacjent\u00f3w")+Cm_menuRow("terminarz.html",mobile)+Cm_menuRow("notatki.html",mobile,"Notatnik");
  html+='</ul></div><div class="'+section+' chrome-menu-clinical"><div class="'+title+'">Narz\u0119dzia kliniczne</div><ul>';
  html+=Cm_menuRow("index.html",mobile)+Cm_menuRow("docpro.html",mobile)+Cm_menuRow("przelicznik-jednostek.html",mobile);
  html+='<li class="chrome-menu-calculators"><button type="button" class="chrome-menu-calculators-toggle" aria-expanded="false" aria-controls="'+controlId+'"><span class="'+(mobile?'chrome-drawer-icon':'sidebar-icon')+'" data-lucide="calculator" aria-hidden="true"></span><span>Pozosta\u0142e kalkulatory</span><span data-lucide="chevron-down" aria-hidden="true"></span></button><div class="chrome-menu-calculators-items" id="'+controlId+'" hidden><ul>';
  html+=Cm_menuRow("kalkulator-gh.html",mobile)+Cm_menuRow("homa-ir.html",mobile)+Cm_menuRow("kalkulator-klirens.html",mobile)+Cm_menuRow("steroidy.html",mobile);
  return html+'</ul></div></li>'+Cm_menuRow("materialy-edukacyjne.html",mobile)+'</ul></div></nav>';
}
function Cm_menuActions(mobile){
  var html='<div class="chrome-menu-actions">'+Cm_patientMarkup(mobile)+'<button type="button" class="chrome-menu-save-status" data-menu-save-status data-save-state="hidden" aria-haspopup="dialog" aria-expanded="false"><span class="chrome-menu-save-dot" aria-hidden="true"></span><span data-menu-save-label aria-live="polite">Brak danych</span></button><div class="chrome-menu-action-buttons">';
  [["saveDataBtnSidebar","Zapisz dane","save","chrome-menu-save","Zapisz dane bie\u017c\u0105cego formularza"],["patientDocumentsBtnSidebar","Dokumenty","files","chrome-menu-documents","Dokumenty pacjenta z bie\u017c\u0105cego formularza"]].forEach(function(item){
    if(item[0]==="saveDataBtnSidebar"&&Cm_hasGabinetAccess())item[1]=item[4]="Zapisz zmiany";
    var attrs=mobile?'type="button" data-drawer-btn="'+item[0]+'"':'id="'+item[0]+'" href="#" role="button"';
    var split=!mobile&&item[0]==="saveDataBtnSidebar";
    if(split)html+='<div class="chrome-menu-save-line">';
    html+='<'+(mobile?'button':'a')+' '+attrs+' class="'+item[3]+' '+(mobile?'chrome-drawer-btn':'sidebar-link')+'" aria-label="'+item[4]+'" aria-disabled="true"><span class="'+(mobile?'chrome-drawer-icon':'sidebar-icon')+'" data-lucide="'+item[2]+'" aria-hidden="true"></span><span>'+item[1]+'</span></'+(mobile?'button':'a')+'>';
    if(split)html+='<button type="button" id="docproVisitToggleSidebar" aria-label="Wi\u0119cej dzia\u0142a\u0144 wizyty" aria-controls="docproVisitMenuSidebar" aria-expanded="false" title="Wi\u0119cej dzia\u0142a\u0144 wizyty" hidden>'+Ch_vspIcon("down")+'</button>'+
      '<div id="docproVisitMenuSidebar" hidden><button type="button" id="docproFinishVisitSidebar" aria-label="Zako\u0144cz wizyt\u0119" aria-describedby="docproFinishHintSidebar" disabled>'+Ch_vspIcon("finish")+
      '<span>Zako\u0144cz wizyt\u0119<small id="docproFinishHintSidebar"></small></span></button></div></div>';
  });
  return html+'<button type="button" class="chrome-menu-clear-button" data-menu-clear disabled aria-disabled="true"><span class="'+(mobile?'chrome-drawer-icon':'sidebar-icon')+'" data-lucide="eraser" aria-hidden="true"></span><span data-menu-clear-label>Wyczy\u015b\u0107</span></button></div></div>';
}
function Cm_menuFooter(){
  return '<div class="chrome-menu-footer" data-vilda-chrome-drawer-account><div class="chrome-menu-account-row"><button type="button" class="chrome-menu-account" data-menu-account aria-label="Konto"><span class="chrome-menu-avatar chrome-drawer-account-avatar" data-vilda-chrome-drawer-avatar aria-hidden="true">\u2026</span><span class="chrome-menu-account-copy"><span class="chrome-drawer-account-value" data-vilda-chrome-drawer-user-value>\u2026</span></span></button><a href="subskrypcja.html" class="chrome-menu-pro" data-menu-pro hidden aria-label="Subskrypcja PRO">PRO</a></div><div class="chrome-menu-account-tools"><a href="ustawienia.html#settings-section-sync" class="chrome-menu-sync" data-menu-sync><span data-lucide="cloud" aria-hidden="true"></span><span data-menu-sync-label>Synchronizacja</span></a><a class="chrome-menu-settings" href="ustawienia.html" aria-label="Ustawienia" title="Ustawienia"><span data-lucide="settings" aria-hidden="true"></span></a><button type="button" class="chrome-menu-logout" data-menu-logout data-vilda-chrome-drawer-user-action aria-label="Zaloguj si\u0119" title="Zaloguj si\u0119"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" data-vilda-chrome-drawer-action-icon><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"></path><path d="m10 17 5-5-5-5M15 12H3"></path></svg><span data-vilda-chrome-drawer-action-label hidden>Zaloguj si\u0119</span></button></div></div>';
}
function Cm_menuLegacy(mobile){
  return '<div class="chrome-menu-legacy" hidden aria-hidden="true">'+Cm_menuRow("addVisitNoteBtnSidebar",mobile)+'</div>';
}

function Cm_menuOwner(){
  try{
    var vault=r.VildaVault,ui=r.VildaAuthUI,session=r.VildaSession;
    if(!vault||typeof vault.isUnlocked!=="function"||!vault.isUnlocked()||r.VildaGuestMode===true)return null;
    if(ui&&typeof ui.isGuestMode==="function"&&ui.isGuestMode())return null;
    if(ui&&typeof ui.isLoggedIn==="function"&&!ui.isLoggedIn())return null;
    if(session&&typeof session.isLoggedIn==="function"&&!session.isLoggedIn())return null;
    var user=typeof vault.getCurrentUser==="function"?vault.getCurrentUser():null;
    return {vault:vault,userId:user&&user.userId||null};
  }catch{return null}
}
// Both menus delegate to the visible DocPro form. Keep the writer from opening
// the menu so a later click cannot finish a replacement visit or another pane.
function Ch_docproFinish(source,patient){
  const action=source?.docproFinish;
  return action&&patient?.patientId===action.patientId&&patient.visitId===action.visitId?action:null;
}
function Ch_finishDocpro(opened,anchor){
  const current=Ch_docproFinish(Ch_saveSource(),Ch_headerPatient());
  if(current&&current.button===opened.button&&current.patientId===opened.patientId&&current.visitId===opened.visitId&&
    opened.writer.isCurrent()&&!current.button.disabled){
    current.button.click();
    return;
  }
  F(anchor,current?.button.disabled?current.button.title:"Sprawd\u017A, czy nadal edytujesz t\u0119 sam\u0105 wizyt\u0119.");
  Ch_refreshSaveState();
}
function Cm_paintDocproMenu(action){
  const toggle=o.getElementById("docproVisitToggleSidebar");
  if(!toggle)return;
  if(toggle.hidden!==!action)toggle.hidden=!action;
  if(!action&&!toggle._visitMenu)return;
  if(!toggle._visitMenu)toggle._visitMenu=Cm_bindDocproMenu(toggle);
  toggle._visitMenu(action);
}
function Cm_bindDocproMenu(toggle){
  const menu=o.getElementById("docproVisitMenuSidebar"),finish=o.getElementById("docproFinishVisitSidebar");
  const hint=o.getElementById("docproFinishHintSidebar");
  let action=null,opened=null,events=null;
  function close(){
    if(!opened)return;
    events.abort();events=null;opened=null;
    menu.hidden=true;toggle.setAttribute("aria-expanded","false");
  }
  function outside(event){
    if(!toggle.contains(event.target)&&!menu.contains(event.target))close();
  }
  toggle.addEventListener("click",function(){
    if(opened){close();return}
    if(!action?.writer.isCurrent()){Ch_refreshSaveState();return}
    opened=action;events=new r.AbortController();
    const options={capture:true,signal:events.signal};
    for(const doc of [o,opened.button.ownerDocument]){
      doc.addEventListener("pointerdown",outside,options);
      doc.addEventListener("focusin",outside,options);
    }
    r.addEventListener("resize",close,options);
    o.addEventListener("keydown",function(event){
      if(event.key==="Escape"){event.preventDefault();event.stopPropagation();close();toggle.focus()}
    },options);
    menu.hidden=false;toggle.setAttribute("aria-expanded","true");
    if(!finish.disabled)finish.focus();
  });
  finish.addEventListener("click",function(){
    if(!opened||finish.disabled)return;
    const visit=opened;
    close();toggle.focus();Ch_finishDocpro(visit,toggle);
  });
  return function(next){
    action=next;
    if(opened&&(!action||!opened.writer.isCurrent()))close();
    if(!action)return;
    const button=action.button;
    if(finish.disabled!==button.disabled)finish.disabled=button.disabled;
    if(finish.title!==button.title)finish.title=hint.textContent=button.title;
    if(button.disabled)Ch_attr(toggle,"aria-describedby",hint.id);
    else toggle.removeAttribute("aria-describedby");
  };
}
function Cm_hasGabinetAccess(){
  try{return r.__VILDA_HOME_GABINET_PREVIEW__===true && !!Cm_menuOwner() && r.VildaProAccess?.hasAccess()===true}catch{return false}
}
function Cm_refreshSaveLabel(){
  const active=Cm_hasGabinetAccess();
  const form=Ch_saveContext()?.win?.VildaDataImportExport;
  const action=active?form?.getHomeVisitSaveAction?.():null;
  // The menu command has one name across all Gabinet screens, even when
  // the new panel has not loaded its own form yet.
  const text=active?"Zapisz zmiany":"Zapisz dane";
  o.querySelectorAll(".chrome-menu-save,[data-header-menu-save]").forEach(function(button){
    var label=button.lastElementChild;
    if(label&&label.textContent!==text)label.textContent=text;
    Ch_attr(button,"data-save-visit",active);
    Ch_attr(button,"aria-label",active?text:"Zapisz dane bie\u017c\u0105cego formularza");
    if(action?.label==="Zapisz pacjenta"&&!action.reason)Ch_attr(button,"title",action.label);
    else if(button.getAttribute("title")==="Zapisz pacjenta")button.removeAttribute("title");
  });
  const shortcut=o.querySelector("[data-header-menu-save]");
  if(!shortcut)return;
  const source=o.getElementById("saveDataBtnSidebar");
  Ch_attr(shortcut,"aria-disabled",!source||source.hasAttribute("disabled")||source.getAttribute("aria-disabled")==="true");
  Ch_attr(shortcut,"aria-busy",source?.getAttribute("aria-busy")==="true");
  const tip=source?.getAttribute("data-tip");
  if(tip)Ch_attr(shortcut,"data-tip",tip);
  else shortcut.removeAttribute("data-tip");
}
function Cm_visitReturn(){
  try{
    if(r.frameElement||!Cm_hasGabinetAccess())return null;
    if(r.VildaShell)return r.VildaShell.captureVisitReturn?.()||null;
    return r.VildaHomeGabinet?.captureVisitReturn?.()||null;
  }catch{return null}
}
const Cm_visitReturns=new WeakMap();
function Cm_refreshVisitReturn(){
  const buttons=o.querySelectorAll("[data-menu-visit-return]");
  if(!buttons.length)return;
  const visit=Cm_visitReturn();
  for(const button of buttons){
    if(visit)Cm_visitReturns.set(button,visit);else Cm_visitReturns.delete(button);
    button.hidden=!visit;
    const label=button.querySelector("small");
    const text=visit?(Ch_fullDate(visit.date)||"Data nieustalona"):"";
    if(label.textContent!==text)label.textContent=text;
    if(visit)Ch_attr(button,"aria-label","Wr\u00f3\u0107 do wizyty "+visit.name+" \u00b7 "+text);
    else button.removeAttribute("aria-label");
  }
}
function Cm_returnToVisit(button){
  const visit=Cm_visitReturns.get(button);
  if(!visit||!visit.isCurrent()){Cm_refreshVisitReturn();return}
  Cm_closeDrawer({reason:"handoff"});
  Promise.resolve(visit.open()).finally(Cm_refreshVisitReturn);
}
function Cm_sameMenuOwner(owner){
  var current=Cm_menuOwner();return !!(owner&&current&&owner.vault===current.vault&&owner.userId===current.userId);
}
// Only a confirmed card can supply a name while another patient is loading.
// A cold route may have no ready Start at all. In that case read the directory
// under this account and selection, never an unbound name from shared inputs.
var Cm_directory=null;
function Cm_selectedPatient(id){
  // No delayed directory read may restore a name over a failed Start screen.
  if(r.VildaShell?.isStartUnavailable?.()){Cm_directory=null;return null}
  if(!id||!r.VildaShell?.getPatientContextToken){
    return Cm_homePatientPresentation(id)||(r.VildaSession?.getPatient?.()||Ae());
  }
  var owner=Cm_menuOwner();
  if(!owner){Cm_directory=null;return null}
  var verified=Cm_homePatientPresentation(id);
  if(verified){Cm_directory=null;return verified}
  var header=Ch_headerPatient();
  if(header?.patientId===id){
    Cm_directory=null;
    return {name:[header.lastName,header.firstName].filter(Boolean).join(" ")||header.displayName,sex:header.sex};
  }
  var token=r.VildaShell.getPatientContextToken();
  if(Cm_directory&&Cm_directory.token===token&&Cm_directory.id===id&&Cm_directory.vault===owner.vault&&
      Cm_directory.account===owner.userId){
    try{owner.vault.assertSyncOperationSession(Cm_directory.session);return Cm_directory.patient}catch{Cm_directory=null}
  }
  if(!owner.userId||!owner.vault.getPatient||!owner.vault.captureSyncOperationSession)return null;
  var session;
  try{session=owner.vault.captureSyncOperationSession()}catch{Cm_directory=null;return null}
  var request={token:token,id:id,vault:owner.vault,account:owner.userId,session:session,patient:null};
  Cm_directory=request;
  Promise.resolve().then(function(){return owner.vault.getPatient(id)}).then(function(record){
    if(Cm_directory!==request||record?.patientId!==id||Ce()!==id||!Cm_sameMenuOwner(owner)||
      r.VildaShell.getPatientContextToken()!==token)return;
    owner.vault.assertSyncOperationSession(request.session);
    var profile=record.header,name=profile?.name||[profile?.lastName,profile?.firstName].filter(Boolean).join(" ");
    if(name){request.patient={name:name,sex:profile.sex};C()}
  }).catch(function(){if(Cm_directory===request)Cm_directory=null});
  return null;
}
function Cm_refreshMenuPatient(){
  var owner=Cm_menuOwner(),id=owner?Ce():null,patient=null;
  if(!id)Cm_directory=null;
  else try{patient=Cm_selectedPatient(id)}catch{}
  var header=Ch_headerPatient();
  if(!header&&id&&Cm_hasGabinetAccess()){
    var returning=Cm_navigationPresentation()?.returnPatient;
    if(returning?.patientId===id){
      header=returning;
      if(!patient)patient={name:[header.lastName,header.firstName].filter(Boolean).join(" ")||header.displayName};
    }
  }
  var name=id&&patient&&patient.name?String(patient.name):id?"Wybrany pacjent":"Wybierz pacjenta";
  var controls=o.querySelectorAll(".chrome-menu-patient");
  for(var i=0;i<controls.length;i++){
    var node=controls[i],value=node.querySelector("[data-menu-patient-name]"),open=node.querySelector("[data-menu-patient-card]"),change=node.querySelector("[data-menu-patient-change]");
    // Preserve the text node and a live selection when refresh has no new name.
    if(value&&value.textContent!==name)value.textContent=name;
    if(open)Ch_attr(open,"title",name);
    if(open)open.setAttribute("aria-label",id?"Karta pacjenta \u2014 "+name:"Karta pacjenta \u2014 wybierz pacjenta");
    if(change){var changeLabel=id?"Zmie\u0144":"Wybierz";if(change.textContent!==changeLabel)change.textContent=changeLabel}
    [open,change].forEach(function(button){if(!button)return;if(owner){button.removeAttribute("aria-disabled");button.removeAttribute("data-tip")}else{button.setAttribute("aria-disabled","true");button.setAttribute("data-tip","Zaloguj si\u0119, aby przegl\u0105da\u0107 kart\u0119 i baz\u0119 pacjent\u00f3w.")}});
  }
  Cm_refreshMenuPatientMeta(header);
}
/* P-WIZYTA-ZMIANA-PACJENTA (makieta E1/E2): wiek i data urodzenia pod nazwiskiem w menu. */
function Cm_refreshMenuPatientMeta(patient){
  var day=patient&&Ch_fullDate(patient.dobISO);
  var text=patient?[patient.ageLabel,day?"ur. "+day:""].filter(Boolean).join(" \u00B7 "):"";
  var nodes=o.querySelectorAll("[data-menu-patient-meta]");
  for(var i=0;i<nodes.length;i++){if(nodes[i].textContent!==text)nodes[i].textContent=text;nodes[i].hidden=!text}
}
function Cm_waitMenuAuthBoot(ui,owner,sequence,patientId,href){
  if(typeof ui.isBootReady!=="function"||ui.isBootReady())return Promise.resolve(true);
  return new Promise(function(resolve){
    var done=false;
    function finish(ready){
      if(done)return;done=true;
      o.removeEventListener("vilda:auth-boot-settled",check);o.removeEventListener("vilda:session-changed",check);r.removeEventListener("pagehide",cancel);
      if(Cm_openMenuPatient.cancelPending===cancel)Cm_openMenuPatient.cancelPending=null;
      resolve(ready);
    }
    function cancel(){finish(false)}
    function check(){
      if(ui!==r.VildaAuthUI||sequence!==Cm_openMenuPatient.sequence||!Cm_sameMenuOwner(owner)||Ce()!==patientId||String(r.location&&r.location.href||"")!==href){finish(false);return}
      try{if(ui.isBootReady())finish(true)}catch{finish(false)}
    }
    Cm_openMenuPatient.cancelPending=cancel;
    o.addEventListener("vilda:auth-boot-settled",check);o.addEventListener("vilda:session-changed",check);r.addEventListener("pagehide",cancel);
    check();
  });
}
async function Cm_openMenuPatient(change,opener){
  if(typeof Cm_openMenuPatient.cancelPending==="function")Cm_openMenuPatient.cancelPending();
  var owner=Cm_menuOwner(),sequence=(Cm_openMenuPatient.sequence||0)+1;Cm_openMenuPatient.sequence=sequence;
  if(!owner){F(opener,"Zaloguj si\u0119, aby przegl\u0105da\u0107 kart\u0119 i baz\u0119 pacjent\u00f3w.");return false}
  var patientId=Ce(),host=Cm_shell();
  if(change||!patientId){
    var list=o.getElementById("patientsListBtnSidebar");
    if(!list||typeof list.click!=="function"){F(opener,Cm_unavailable);return false}
    Cm_closeDrawer({reason:"handoff"});list.click();return true;
  }
  if(Ch_homeGabinet("openOverview",patientId)){Cm_closeDrawer({reason:"handoff"});return true}
  if(host&&typeof host.shell.openPatientCardInStart==="function"){
    Cm_closeDrawer({reason:"handoff"});host.shell.openPatientCardInStart(patientId);return true;
  }
  var href=String(r.location&&r.location.href||"");
  try{
    if(!r.VildaAuthUI||typeof r.VildaAuthUI.showPatientCard!=="function"){
      var session=r.VildaSession;
      if(!session||typeof session.ensureAuthLoaded!=="function"){F(opener,Cm_unavailable);return false}
      await session.ensureAuthLoaded();
    }
    if(sequence!==Cm_openMenuPatient.sequence||!Cm_sameMenuOwner(owner)||Ce()!==patientId||String(r.location&&r.location.href||"")!==href)return false;
    var ui=r.VildaAuthUI;if(!ui||typeof ui.showPatientCard!=="function"){F(opener,Cm_unavailable);return false}
    if(!await Cm_waitMenuAuthBoot(ui,owner,sequence,patientId,href))return false;
    if(!Cm_sameMenuOwner(owner)||Ce()!==patientId||sequence!==Cm_openMenuPatient.sequence||String(r.location&&r.location.href||"")!==href)return false;
    Cm_closeDrawer({reason:"handoff"});ui.showPatientCard(patientId);return true;
  }catch{if(Cm_sameMenuOwner(owner))F(opener,"Nie uda\u0142o si\u0119 otworzy\u0107 karty pacjenta. Spr\u00f3buj ponownie.");return false}
}
function Cm_refreshMenuActions(){
  Cm_refreshSaveLabel();Cm_refreshVisitReturn();
  Qdm(o.querySelector("[data-vilda-chrome-drawer]"));
  Ch_refreshSaveState();
}
// Account/patient names remain copyable. A drag that selected a name must not
// turn its following pointer click into navigation; keyboard and plain clicks
// still work even when an earlier selection remains in the document.
function Cm_menuNameDrag(button,event,origin){
  if(!origin||!event||!(event.detail>0))return false;
  var dx=event.clientX-origin.x,dy=event.clientY-origin.y;
  if(!(dx*dx+dy*dy>=9))return false;
  try{
    var name=button.querySelector("[data-menu-patient-name],.chrome-drawer-account-value"),selection=typeof r.getSelection==="function"&&r.getSelection();
    return !!(name&&selection&&!selection.isCollapsed&&selection.rangeCount&&(name.contains(selection.anchorNode)||name.contains(selection.focusNode)));
  }catch{return false}
}
function Cm_bindMenuControls(root){
  var controls=root.querySelectorAll("[data-menu-patient-card],[data-menu-patient-change],.chrome-menu-calculators-toggle,[data-menu-account],[data-menu-logout],[data-menu-save-status],[data-menu-clear],[data-menu-visit-return]");
  for(var i=0;i<controls.length;i++)(function(button){
    if(button._vildaMenuBound)return;button._vildaMenuBound=true;
    var namePointer=null;
    if(button.hasAttribute("data-menu-patient-card")||button.hasAttribute("data-menu-account")){
      button.addEventListener("pointerdown",function(event){
        var name=button.querySelector("[data-menu-patient-name],.chrome-drawer-account-value");
        namePointer=event.button===0&&name&&name.contains(event.target)?{x:event.clientX,y:event.clientY}:null;
      });
      button.addEventListener("pointercancel",function(){namePointer=null});
    }
    button.addEventListener("click",function(event){
      var selected=Cm_menuNameDrag(button,event,namePointer);namePointer=null;
      event.preventDefault();
      if(selected){event.stopPropagation();return}
      if(button.hasAttribute("data-menu-visit-return")){event.stopPropagation();Cm_returnToVisit(button);return}
      if(button.hasAttribute("data-menu-clear")){event.stopPropagation();Cm_clearMenu(button);return}
      if(button.hasAttribute("data-menu-save-status")){event.stopPropagation();Ch_statusAnchor=button;_e();return}
      if(button.hasAttribute("data-menu-patient-card")||button.hasAttribute("data-menu-patient-change")){Cm_openMenuPatient(button.hasAttribute("data-menu-patient-change"),button);return}
      if(button.classList.contains("chrome-menu-calculators-toggle")){
        var panel=o.getElementById(button.getAttribute("aria-controls")),expanded=button.getAttribute("aria-expanded")!=="true";
        button.setAttribute("aria-expanded",String(expanded));if(panel)panel.hidden=!expanded;return;
      }
      if(button.hasAttribute("data-menu-account")&&Cm_menuOwner()){Cm_account();return}
      Cm_closeDrawer({reason:"handoff"});var account=o.getElementById("vildaUserAction");if(account&&typeof account.click==="function")account.click();
    });
  })(controls[i]);
  ["saveDataBtnSidebar","patientDocumentsBtnSidebar"].forEach(function(id){
    var action=o.getElementById(id);if(!action||action._vildaMenuObserved||typeof r.MutationObserver!=="function")return;
    action._vildaMenuObserved=true;new r.MutationObserver(Cm_refreshMenuActions).observe(action,{attributes:true,attributeFilter:["aria-disabled","disabled","aria-busy","data-tip"]});
  });
  Cm_refreshMenuActions();Cm_refreshMenuPatient();Ch_refreshMenuPro();Ch_refreshSync();Cm_bindSidebarPosition();
}
function Cm_sidebarPosition(){
  var sidebar=Ee(),header=Xe();
  if(!sidebar||!header||o.documentElement.classList.contains("vilda-embedded")||o.documentElement.classList.contains("vilda-shell-embedded")||!sidebar.getClientRects().length)return;
  var style=r.getComputedStyle&&r.getComputedStyle(sidebar);if(style&&style.display==="none")return;
  var headerStyle=r.getComputedStyle&&r.getComputedStyle(header),headerTop=header.offsetTop;
  // Sticky offsetTop follows scrolling; its inset describes the stable layout edge.
  if(headerStyle&&(headerStyle.position==="sticky"||headerStyle.position==="fixed"))headerTop=Math.max(0,parseFloat(headerStyle.top)||0);
  var left=Math.max(0,sidebar.getBoundingClientRect().left),top=Math.max(0,headerTop+header.getBoundingClientRect().height);
  [["--chrome-sidebar-left",left+"px"],["--chrome-sidebar-top",top+"px"]].forEach(function(pair){if(sidebar.style.getPropertyValue(pair[0])!==pair[1])sidebar.style.setProperty(pair[0],pair[1])});
}
function Cm_scheduleSidebarPosition(){
  if(Cm_scheduleSidebarPosition.pending)return;Cm_scheduleSidebarPosition.pending=true;
  var callback=function(){Cm_scheduleSidebarPosition.pending=false;Cm_sidebarPosition()};
  if(typeof r.requestAnimationFrame==="function")r.requestAnimationFrame(callback);else r.setTimeout(callback,0);
}
function Cm_bindSidebarPosition(){
  if(!Cm_bindSidebarPosition.bound){
    Cm_bindSidebarPosition.bound=true;r.addEventListener("resize",Cm_scheduleSidebarPosition,{passive:true});r.addEventListener("scroll",Cm_scheduleSidebarPosition,{passive:true});
    if(typeof r.ResizeObserver==="function"){
      var observer=new r.ResizeObserver(Cm_scheduleSidebarPosition),header=Xe(),sidebar=Ee();
      if(header)observer.observe(header);if(sidebar)observer.observe(sidebar);
    }
  }
  Cm_scheduleSidebarPosition();
}

function Ke(){return '<div class="sidebar-inner">'+Cm_menuActions(false)+'<div class="chrome-menu-scroll">'+Cm_menuNavigation(false)+'<div class="sidebar-extras" data-vilda-chrome-extras></div>'+Cm_menuLegacy(false)+'</div>'+Cm_menuFooter()+'</div>'}function Ze(){var e=Ee();if(!e)return!1;if(e.getAttribute("data-vilda-chrome-mounted")==="1")return se(e),Cm_bindMenuControls(e),!0;var t=[],a=e.querySelector("#miniSummary");a&&t.push(a);var n=e.querySelector(".steroid-summary:not(.mini-summary .steroid-summary)");n&&t.indexOf(n)===-1&&t.push(n),e.classList.add("sidebar","sidebar-v2"),e.innerHTML=Ke(),e.setAttribute("data-vilda-chrome-mounted","1");var s=e.querySelector("[data-vilda-chrome-extras]");return s&&t.length&&t.forEach(function(i){s.appendChild(i)}),B(e),se(e),Cm_bindMenuControls(e),!0}function se(e){var t=e||Ee();if(t){for(var a=ge(),n=t.querySelectorAll(".sidebar-nav a[href],.chrome-menu-footer a[href]"),s=0;s<n.length;s++){var i=n[s],d=i.getAttribute("href")||"",c=d.lastIndexOf("/"),u=c>=0?d.substring(c+1):d,l=u===a||u==="materialy-edukacyjne.html"&&we(a);l?(i.setAttribute("aria-current","page"),i.classList.add("is-active")):(i.removeAttribute("aria-current"),i.classList.remove("is-active"))}for(var v=o.querySelectorAll("[data-vilda-chrome-drawer] a[href]"),p=0;p<v.length;p++){var y=v[p],w=y.getAttribute("href")||"",x=w.lastIndexOf("/"),k=x>=0?w.substring(x+1):w;k===a||k==="materialy-edukacyjne.html"&&we(a)?(y.setAttribute("aria-current","page"),y.classList.add("is-active")):(y.removeAttribute("aria-current"),y.classList.remove("is-active"))}}}function Xe(){return o.querySelector("header[data-vilda-chrome-header]")||o.querySelector("header")}function Je(){
  var snapshot=ke()||{},signed=$(),pro=signed&&(snapshot.pro==="active"||snapshot.pro==="upgrade")?snapshot.pro:null,patient=!!(signed&&snapshot.hasPatient===true),label=signed&&snapshot.accountLabel?String(snapshot.accountLabel):null;
  return ['<div class="chrome-strip" data-vilda-chrome-strip>',
    '<button type="button" class="chrome-mobile-menu-btn" aria-label="Otw\u00f3rz menu" aria-haspopup="dialog" aria-expanded="false" data-vilda-chrome-menu-btn><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h18"/></svg></button>',
    '<a href="index.html" class="chrome-brand"><img src="logo_znak.webp" alt="" width="38" height="38" class="chrome-brand-logo"><span class="chrome-brand-text"><span class="chrome-brand-name">wagaiwzrost.pl</span><span class="chrome-brand-tagline">Vilda Clinic</span></span></a>',
    '<div class="chrome-header-record"><button type="button" class="chrome-header-save" data-header-menu-save aria-disabled="true" aria-describedby="vildaHeaderSaveStatus"><span data-lucide="save" aria-hidden="true"></span><span>Zapisz zmiany</span></button>',Ch_saveMarkup(),'</div>',
    '<div class="chrome-chips">',wt(),Ch_searchMarkup(),bt(),'</div></div>',
    // These IDs remain the state/command bridge for the existing auth, PRO and save modules.
    '<div class="chrome-legacy-state" hidden aria-hidden="true" inert>',
    '<a href="subskrypcja.html" class="chrome-pro-badge" id="vildaProBadge"'+(pro?' data-pro-state="'+pro+'" style="display:inline-flex"':'')+' title="Status planu PRO" aria-label="Status planu PRO">'+(pro==="upgrade"?'\u2191 PRO':'PRO')+'</a>',
    '<div class="chrome-chip chrome-patient-chip '+(patient?'has-patient':'is-empty')+'" id="vildaPatientChip" role="button" tabindex="-1" aria-haspopup="dialog" aria-expanded="false" title="Status zapisu"><span class="chip-icon" aria-hidden="true">'+Se+'</span><span class="chip-content"><span class="chip-label">Pacjent</span><span class="chip-value" id="vildaPatientValue">'+(signed?patient?'\u2026':'Brak':'\u2014')+'</span></span><span class="chrome-chip-card" aria-hidden="true">'+Fe+'</span></div>',
    '<div class="chrome-chip chrome-user-chip '+(label?'is-logged-in':'is-loading')+'" id="vildaUserChip"><span class="chip-avatar" id="vildaUserAvatar" aria-hidden="true">'+(label?g(J(label)):'\u2026')+'</span><span class="chip-content"><span class="chip-label">Konto</span><span class="chip-value" id="vildaUserValue">'+(label?g(label):'\u2026')+'</span></span><button type="button" class="chip-action" id="vildaUserAction" title="Wyloguj si\u0119" aria-label="Wyloguj si\u0119"><span data-lucide="log-out" aria-hidden="true"></span></button></div></div>',
    '<div class="chrome-drawer" data-vilda-chrome-drawer hidden aria-hidden="true"><div class="chrome-drawer-backdrop" data-vilda-chrome-drawer-close></div><div class="chrome-drawer-panel" role="dialog" aria-label="Menu" tabindex="-1"><div class="chrome-drawer-head"><button type="button" class="chrome-drawer-close" data-vilda-chrome-drawer-close aria-label="Zamknij menu"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m18 6-12 12M6 6l12 12"/></svg></button></div><div class="chrome-drawer-body" data-vilda-chrome-drawer-body></div></div></div>'
  ].join('');
}function $e(){return Cm_menuActions(true)+'<div class="chrome-menu-scroll">'+Cm_menuNavigation(true)+Cm_menuLegacy(true)+'</div>'+Cm_menuFooter()}function Qe(){var e=Xe();if(!e)return!1;if(e.getAttribute("data-vilda-chrome-mounted")!=="1"){var t=e.querySelector(":scope > .container");t&&(t.style.display="none");var a=e.querySelector(":scope > .main-nav");a&&(a.style.display="none");var n=o.createElement("div");n.setAttribute("data-vilda-chrome-wrap",""),n.innerHTML=Je(),e.appendChild(n),e.setAttribute("data-vilda-chrome-mounted","1"),o.body.classList.add("has-vilda-chrome","vilda-header-menu");var i=n.querySelector("[data-vilda-chrome-drawer]");i&&i.parentElement!==o.body&&o.body.appendChild(i)}var s=o.querySelector("[data-vilda-chrome-drawer-body]");s&&!s.firstChild&&(s.innerHTML=$e(),et(s)),tt(e),B(e);var i=o.querySelector("[data-vilda-chrome-drawer]");return i&&B(i),Cm_bindMenuControls(o),Ch_bindHeader(),!0}/* P-NOTATKI-2 (G19): przycisk w szufladzie mobilnej wygladal na aktywny i przekazywal klik do
   ukrytego (display:none) przycisku paska bocznego. Dymek odmowy rodzil sie wtedy na prostokacie
   0x0 w lewym gornym rogu ekranu, oderwany od tego, co lekarz dotknal. Teraz szuflada lustruje
   aria-disabled/data-tip i przy wylaczonym przycisku pokazuje dymek NA SOBIE, bez zamykania. */
function Qdm(e){try{for(var t=e?e.querySelectorAll("[data-drawer-btn]"):[],a=0;a<t.length;a++){var n=t[a],s=o.getElementById(n.getAttribute("data-drawer-btn")||"");if(!s)continue;var i=s.getAttribute("aria-disabled")==="true"||s.hasAttribute("disabled");i?n.setAttribute("aria-disabled","true"):n.removeAttribute("aria-disabled");if(s.getAttribute("aria-busy")==="true")n.setAttribute("aria-busy","true");else n.removeAttribute("aria-busy");var d=s.getAttribute("data-tip");d?n.setAttribute("data-tip",d):n.removeAttribute("data-tip")}}catch{}}
function et(e){for(var t=e?e.querySelectorAll("[data-drawer-btn]"):[],a=0;a<t.length;a++)(function(n){n.addEventListener("click",function(){var s=n.getAttribute("data-drawer-btn");if(s){var d=o.getElementById(s);if(d&&(d.getAttribute("aria-disabled")==="true"||d.hasAttribute("disabled"))){F(n,d.getAttribute("data-tip")||n.getAttribute("data-tip")||Cm_unavailable);return}if(!d||typeof d.click!=="function"){F(n,Cm_unavailable);return}var i=o.querySelector("[data-vilda-chrome-drawer]");i&&ee(i,{reason:"handoff"});if(s==="patientDocumentsBtnSidebar"){d._vildaDocumentsOpener=n;try{d.click()}finally{delete d._vildaDocumentsOpener}}else d.click()}})})(t[a])}function tt(e){if(K)return;K=!0;var t=e.querySelector(".chrome-brand");t&&t.addEventListener("click",function(f){try{if(!Cm_plainClick(f,t))return;var m=null,S=null;try{r.VildaShell&&typeof r.VildaShell.navigate=="function"?(m=r,S=r.VildaShell):r.parent&&r.parent!==r&&r.parent.VildaShell?(m=r.parent,S=r.parent.VildaShell):r.top&&r.top!==r&&r.top.VildaShell&&(m=r.top,S=r.top.VildaShell)}catch{m=null,S=null}if(!S||typeof S.navigate!="function")return;f.preventDefault();var A=!1;try{A=String(m.location.hash||"")==="#/start"}catch{A=!1}S.navigate("start",!A)}catch{}});var a=e.querySelector("[data-vilda-chrome-menu-btn]"),n=o.querySelector("[data-vilda-chrome-drawer]");if(a&&n){a.setAttribute("aria-expanded","false");a.addEventListener("click",function(){var drawer=o.querySelector("[data-vilda-chrome-drawer]");drawer&&nt(drawer,a)});n.addEventListener("click",function(event){var close=event.target&&event.target.closest?event.target.closest("[data-vilda-chrome-drawer-close]"):null;if(close&&n.contains(close))ee(n,{reason:"dismiss"})})}var d=[{type:"css",href:"vilda_auth_ui.css?v=122",test:function(){return!1}},{type:"script",href:"vilda_crypto.js?v=20",test:function(){return!!r.VildaCrypto}},{type:"script",href:"vilda_lab_testosterone_units.js?v=1",test:function(){return!!r.VildaLabTestosteroneUnits}},{type:"script",href:"vilda_lab_snapshot.js?v=10",test:function(){return!!r.VildaLabSnapshot}},{type:"script",href:"vilda_hormone_reference_snapshot.js?v=1",test:function(){return!!r.VildaHormoneReferenceSnapshot}},{type:"script",href:"vilda_lab_range_snapshot.js?v=2",test:function(){return!!r.VildaLabRangeSnapshot}},{type:"css",href:"vilda_lab_assessment_ui.css?v=14",test:function(){return!1}},{type:"script",href:"vilda_lab_assessment_ui.js?v=19",test:function(){return!!r.VildaLabAssessmentUI}},{type:"script",href:"vilda_hormone_reference_ui.js?v=1",test:function(){return!!r.VildaHormoneReferenceUI}},{type:"script",href:"vilda_lab_history.js?v=9",test:function(){return!!r.VildaLabHistory}},{type:"css",href:"vilda_lab_history_tab.css?v=14",test:function(){return!1}},{type:"script",href:"vilda_lab_result_presentation.js?v=5",test:function(){return!!r.VildaLabResultPresentation}},{type:"script",href:"vilda_lab_result_chart.js?v=4",test:function(){return!!r.VildaLabResultChart&&!!r.VildaResultDetailsDialog}},{type:"script",href:"vilda_lab_history_tab.js?v=47",test:function(){return!!r.VildaLabHistoryTab}},{type:"script",href:"vilda_care_plan_model.js?v=3",test:function(){return!!r.VildaCarePlanModel}},{type:"script",href:"vilda_clinical_crypto.js?v=2",test:function(){return!!r.VildaClinicalCrypto}},{type:"script",href:"vilda_patient_checkpoint_store.js?v=1",test:function(){return!!r.VildaPatientCheckpointStore}},{type:"script",href:"vilda_patient_checkpoint.js?v=1",test:function(){return!!r.VildaPatientCheckpoint}},{type:"script",href:"vilda_vault_protocol.js?v=1",test:function(){return!!r.VildaVaultProtocol}},{type:"script",href:"vilda_patient_identity_protocol.js?v=1",test:function(){return!!r.VildaPatientIdentityProtocol}},{type:"script",href:"vilda_patient_identity_transport.js?v=1",test:function(){return!!r.VildaPatientIdentityTransport}},{type:"script",href:"vilda_sync_epoch.js?v=5",test:function(){return!!r.VildaSyncEpoch}},{type:"script",href:"vilda_patient_record_crypto.js?v=1",test:function(){return!!r.VildaPatientRecordCrypto}},{type:"script",href:"vilda_patient_record_history.js?v=1",test:function(){return!!r.VildaPatientRecordHistory}},{type:"script",href:"vilda_vault.js?v=349",test:function(){return!!r.VildaVault}},{type:"script",href:"vilda_puberty_assessment.js?v=3",test:function(){return!!r.VildaPubertyAssessment}},{type:"css",href:"vilda_care_plans.css?v=14",test:function(){return!1}},{type:"script",href:"vilda_care_plans.js?v=22",test:function(){return!!r.VildaCarePlans}},{type:"script",href:"vilda_reminders_privacy.js?v=1",test:function(){return!!r.VildaRemindersPrivacy}},{type:"css",href:"vilda_reminders.css?v=10",test:function(){return!1}},{type:"css",href:"vilda_global_search.css?v=2",test:function(){return!1}},{type:"script",href:"vilda_global_search.js?v=8",test:function(){return!!r.VildaGlobalSearch}},{type:"script",href:"vilda_global_search_view.js?v=7",test:function(){return!!r.VildaGlobalSearchView}},{type:"script",href:"vilda_search_navigation.js?v=2",test:function(){return!!r.VildaSearchNavigation}},{type:"script",href:"vilda_ui_intents.js?v=9",test:function(){return!!r.VildaUiIntents}},{type:"css",href:"vilda_patients_list.css?v=17",test:function(){return!1}},{type:"script",href:"vilda_patients_list.js?v=25",test:function(){return!!r.VildaPatientsList}},{type:"css",href:"vilda_patient_sga_ui.css?v=1",test:function(){return!1}},{type:"script",href:"vilda_birth_assessment.js?v=1",test:function(){return!!r.VildaBirthAssessment}},{type:"script",href:"vilda_patient_sga_model.js?v=2",test:function(){return!!r.VildaPatientSgaModel}},{type:"script",href:"vilda_patient_sga_ui.js?v=2",test:function(){return!!r.VildaPatientSgaUI}},{type:"script",href:"vilda_visit_context.js?v=8",test:function(){return!!r.VildaVisitContext}},{type:"css",href:"vilda_visit_history_ui.css?v=1"},{type:"script",href:"vilda_visit_history_ui.js?v=5",test:function(){return!!r.VildaVisitHistory}},...((function(){try{return r.localStorage.getItem("vilda-nowe-wejscie")!=="0"}catch{return!0}})()?[{type:"css",href:"vilda_wejscie.css?v=5",test:function(){return!!r.VildaAuthUI}},{type:"script",href:"vilda_wejscie.js?v=5",test:function(){return!!(r.VildaWejscie||r.VildaAuthUI)}}]:[]),{type:"script",href:"vilda_auth_ui.js?v=674",test:function(){return!!r.VildaAuthUI}},{type:"script",href:"vilda_pro_access.js?v=19",test:function(){return!!r.VildaProAccess}}];function c(f){return new Promise(function(m,S){try{if(f.test&&f.test()){m();return}var A=f.type==="css"?'link[rel="stylesheet"][href*="'+f.href.split("?")[0]+'"]':'script[src*="'+f.href.split("?")[0]+'"]',j=o.querySelector(A);if(j){if(f.type==="script"){if(f.test&&f.test()){m();return}j.addEventListener("load",function(){m()},{once:!0}),j.addEventListener("error",function(){S(new Error("load-error"))},{once:!0});return}m();return}var I;f.type==="css"?(I=o.createElement("link"),I.rel="stylesheet",I.href=f.href):(I=o.createElement("script"),I.src=f.href,I.async=!1),I.addEventListener("load",function(){m()},{once:!0}),I.addEventListener("error",function(){S(new Error("load-error"))},{once:!0}),o.head.appendChild(I)}catch(qt){S(qt)}})}function u(){return r.VildaLabSnapshot&&r.VildaLabTestosteroneUnits&&r.VildaLabAssessmentUI&&r.VildaSyncEpoch&&r.VildaHormoneReferenceSnapshot&&r.VildaLabRangeSnapshot&&r.VildaHormoneReferenceUI&&r.VildaLabHistory&&r.VildaLabResultPresentation&&r.VildaLabResultChart&&r.VildaResultDetailsDialog&&r.VildaLabHistoryTab&&r.VildaPubertyAssessment&&r.VildaCarePlans&&r.VildaRemindersPrivacy&&r.VildaGlobalSearch&&r.VildaGlobalSearchView&&r.VildaSearchNavigation&&r.VildaUiIntents&&r.VildaPatientsList&&r.VildaBirthAssessment&&r.VildaPatientSgaModel&&r.VildaPatientSgaUI&&r.VildaAuthUI&&r.VildaCarePlanModel&&r.VildaClinicalCrypto&&r.VildaPatientCheckpointStore&&r.VildaPatientCheckpoint&&r.VildaVaultProtocol&&r.VildaPatientIdentityProtocol&&r.VildaPatientIdentityTransport&&r.VildaVault?Promise.resolve():d.reduce(function(f,m){return f.then(function(){return c(m)})},Promise.resolve())}function l(){var f=r.VildaAuthUI;if(!f)return!1;try{if(typeof f.isGuestMode=="function"&&f.isGuestMode()&&typeof f.exitGuestMode=="function")return f.exitGuestMode(),!0;if(typeof f.showStartupScreen=="function")return f.showStartupScreen(),!0;if(typeof f.show=="function")return f.show(),!0;if(typeof f.setup=="function")return f.setup({force:!0}),!0}catch{}return!1}function v(){var f=r.VildaVault,m=f&&typeof f.isUnlocked=="function"&&f.isUnlocked();if(m){if(typeof f.lock=="function")Cm_signOut(f,c);return}u().then(function(){var S=0;function A(){if(!l()){if(S++>=15){try{r.location.href="index.html"}catch{}return}setTimeout(A,100)}}A()}).catch(function(){try{r.location.href="index.html"}catch{}})}var p=e.querySelector("#vildaUserAction");p&&p.addEventListener("click",v);function y(){var f=r.VildaVault,m=r.VildaGuestMode===!0,S=f&&typeof f.getCurrentUser=="function"?f.getCurrentUser():null;if(S&&!m)try{Cm_account()}catch{}}var w=e.querySelector("#vildaPatientChip");w&&(w.addEventListener("click",function(f){f.stopPropagation(),_e()}),w.addEventListener("keydown",function(f){(f.key==="Enter"||f.key===" "||f.key==="Spacebar")&&(f.preventDefault(),_e())})),o.addEventListener("click",function(f){if(O&&!Cm_programmaticDownload(f)&&!(h&&h.contains(f.target))){var m=o.getElementById("vildaPatientChip");m&&m.contains(f.target)||te()}}),o.addEventListener("keydown",function(f){((f.key==="Escape"||f.key==="Esc")&&O)&&(f.preventDefault(),f.stopImmediatePropagation(),te(),Ch_statusAnchor&&Ch_statusAnchor.focus({preventScroll:true}))}),r.addEventListener("resize",function(){O&&le()}),r.addEventListener("scroll",function(){O&&le()},!0);var x=e.querySelector("#vildaUserAvatar"),k=e.querySelector("#vildaUserValue");x&&(x.addEventListener("click",y),x.addEventListener("keydown",function(f){(f.key==="Enter"||f.key===" "||f.key==="Spacebar")&&(f.preventDefault(),y())})),k&&(k.addEventListener("click",y),k.addEventListener("keydown",function(f){(f.key==="Enter"||f.key===" "||f.key==="Spacebar")&&(f.preventDefault(),y())}));Cm_bindMenuControls(o)}/* P-CHROME-MENU: jedna granica menu, klawiatury i tla. Kazdy snapshot
   wraca przy zamknieciu; nawigacja oraz nowy modal zachowuja wlasny focus. */
var Cm_drawer=null;
var Cm_pendingSwap=null;
var Cm_unavailable="Ta opcja jest teraz niedost\u0119pna.";
var Cm_focusSelector='a[href],button,input,select,textarea,summary,[tabindex],[contenteditable="true"]';
var Cm_backgroundSelector=Cm_focusSelector+',iframe';
function Cm_shell(){
  try{if(r.VildaShell&&typeof r.VildaShell.navigate==="function")return {win:r,shell:r.VildaShell};
    if(r.parent&&r.parent!==r&&r.parent.VildaShell&&typeof r.parent.VildaShell.navigate==="function")return {win:r.parent,shell:r.parent.VildaShell};
  }catch{}
  return null;
}
function Cm_cancelFocus(){var host=Cm_shell();if(host&&typeof host.shell.cancelPendingPaneFocus==="function")host.shell.cancelPendingPaneFocus()}
function Cm_plainClick(event,anchor){
  if(!event||event.defaultPrevented||event.button!=null&&event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return false;
  if(!anchor||anchor.hasAttribute("download"))return false;
  var target=anchor.getAttribute("target"),doc=anchor.ownerDocument||o,win=doc.defaultView||r;
  if(target===null){var base=doc.querySelector&&doc.querySelector("base[target]");target=base&&base.getAttribute("target")||""}
  target=String(target||"");
  if(!target||target.toLowerCase()==="_self")return true;
  if(target.toLowerCase()==="_parent")return win.parent===win;
  if(target.toLowerCase()==="_top")return win.top===win;
  return !!(win.name&&target===win.name);
}
// A programmatic export click preserves the patient popup and still reaches the browser.
function Cm_programmaticDownload(event){
  var target=event&&event.target;
  return !!(event&&event.isTrusted===false&&target&&typeof target.closest==="function"&&target.closest("a[download]"));
}
function Cm_focus(el){try{el&&typeof el.focus==="function"&&el.focus({preventScroll:true})}catch{}}
function Cm_visible(el){
  if(!el||el.hidden||el.disabled||el.closest&&el.closest('[hidden],[aria-hidden="true"],[inert]'))return false;
  try{var style=r.getComputedStyle(el);if(style.display==="none"||style.visibility==="hidden")return false}catch{}
  return !!(el.getClientRects&&el.getClientRects().length);
}
function Cm_tabbables(state){
  return Array.prototype.filter.call(state.panel.querySelectorAll(Cm_focusSelector),function(el){
    var value=el.getAttribute("tabindex");
    return (value===null||Number(value)>=0)&&Cm_visible(el);
  });
}
function Cm_focusFirst(state,last){var items=Cm_tabbables(state);Cm_focus(items.length?items[last?items.length-1:0]:state.panel)}
function Cm_listen(state,target,type,fn){
  target.addEventListener(type,fn,true);
  state.listeners.push(function(){target.removeEventListener(type,fn,true)});
}
function Cm_key(event){
  var state=Cm_drawer;if(!state||event.defaultPrevented)return;
  if(event.key==="Escape"||event.key==="Esc"){event.preventDefault();event.stopPropagation();if(O){te();if(Ch_statusAnchor)Ch_statusAnchor.focus({preventScroll:true});return}ee(state.element,{reason:"dismiss"});return}
  if(event.key!=="Tab")return;
  event.preventDefault();event.stopPropagation();
  var items=Cm_tabbables(state),at=items.indexOf(o.activeElement);
  if(!items.length){Cm_focus(state.panel);return}
  var next=at<0?(event.shiftKey?items.length-1:0):(at+(event.shiftKey?-1:1)+items.length)%items.length;
  Cm_focus(items[next]);
}
function Cm_guardFocus(event){
  var state=Cm_drawer;if(!state||state.element.contains(event.target))return;
  Cm_focusFirst(state);
}
function Cm_guardPointer(event){
  var state=Cm_drawer;if(!state||state.element.contains(event.target)||Cm_programmaticDownload(event))return;
  event.preventDefault();event.stopPropagation();
}
function Cm_frame(state,frame){
  if(!state.frames.has(frame)){
    state.frames.add(frame);Cm_listen(state,frame,"load",function(){if(Cm_drawer===state)Cm_frame(state,frame)});
  }
  try{var doc=frame.contentDocument;
    if(!doc||state.docs.has(doc))return;
    state.docs.add(doc);
    Cm_listen(state,doc,"focusin",function(event){if(!state.element.contains(frame))Cm_guardFocus(event)});Cm_listen(state,doc,"keydown",Cm_key);Cm_listen(state,doc,"pointerdown",function(event){if(!state.element.contains(frame))Cm_guardPointer(event)});Cm_listen(state,doc,"click",function(event){if(!state.element.contains(frame))Cm_guardPointer(event)});
  }catch{}
}
function Cm_snapshotTab(state,el){
  if(state.tabs.has(el))return;
  state.tabs.set(el,el.getAttribute("tabindex"));el.setAttribute("tabindex","-1");
}
function Cm_block(state,node){
  if(!state.blocks.has(node)){
    state.blocks.set(node,{inert:node.getAttribute("inert"),aria:node.getAttribute("aria-hidden"),fallback:node.classList.contains("chrome-drawer-inert-fallback")});
    node.setAttribute("inert","");node.setAttribute("aria-hidden","true");
    if(!state.nativeInert)node.classList.add("chrome-drawer-inert-fallback");
  }
  if(!state.nativeInert){
    if(node.matches&&node.matches(Cm_backgroundSelector))Cm_snapshotTab(state,node);
    Array.prototype.forEach.call(node.querySelectorAll(Cm_backgroundSelector),function(el){Cm_snapshotTab(state,el)});
  }
  if(node.tagName==="IFRAME")Cm_frame(state,node);
  Array.prototype.forEach.call(node.querySelectorAll("iframe"),function(frame){Cm_frame(state,frame)});
}
function Cm_background(state){
  if(Cm_drawer!==state)return;
  state.blocks.forEach(function(saved,node){
    if(state.element.contains(node)||node.contains(state.element)){Cm_restoreBlock(saved,node);state.blocks.delete(node)}
  });
  state.tabs.forEach(function(value,node){
    if(state.element.contains(node)){Cm_attr(node,"tabindex",value);state.tabs.delete(node)}
  });
  function visit(parent){
    Array.prototype.forEach.call(parent.children,function(node){
      if(node===state.element||/^(SCRIPT|STYLE|LINK|META|TEMPLATE)$/.test(node.tagName))return;
      if(node.contains(state.element)){visit(node);return}
      Cm_block(state,node);
    });
  }
  visit(o.body);
}
function Cm_attr(el,key,value){if(value===null)el.removeAttribute(key);else el.setAttribute(key,value)}
function Cm_restoreBlock(saved,node){
  Cm_attr(node,"inert",saved.inert);Cm_attr(node,"aria-hidden",saved.aria);
  if(!saved.fallback)node.classList.remove("chrome-drawer-inert-fallback");
}
function Cm_release(state){
  if(state.observer)state.observer.disconnect();
  state.listeners.forEach(function(remove){remove()});
  state.blocks.forEach(Cm_restoreBlock);
  state.tabs.forEach(function(value,el){Cm_attr(el,"tabindex",value)});
}
function Cm_closeDrawer(options){
  var element=Cm_drawer?Cm_drawer.element:o.querySelector("[data-vilda-chrome-drawer]");
  return element?ee(element,options):false;
}
function Cm_prepareStandaloneSwap(href,closingPatient){
  // Only a completed patient close and the standalone HOMA account link skip their source snapshot.
  // The handler expires on pageswap and a later attempt replaces a cancelled one.
  try{
    if(Cm_pendingSwap){r.removeEventListener("pageswap",Cm_pendingSwap);Cm_pendingSwap=null}
    var base=r.location.href;
    if(closingPatient ? href!=="index.html#gabinet" : !/\/homa-ir\.html$/.test(new r.URL(base).pathname))return;
    var expected=new r.URL(href,base).href;
    var listener=function(event){
      r.removeEventListener("pageswap",listener);if(Cm_pendingSwap===listener)Cm_pendingSwap=null;
      try{
        var target=event&&event.activation&&event.activation.entry&&event.activation.entry.url;
        if(!target||new r.URL(target,base).href!==expected)return;
        var transition=event&&event.viewTransition;
        if(transition&&typeof transition.skipTransition==="function")transition.skipTransition();
      }catch{}
    };
    r.addEventListener("pageswap",listener,{once:true});Cm_pendingSwap=listener;
  }catch{}
}
function Cm_account(){
  var host=Cm_shell(),href="ustawienia.html#settings-section-account";
  if(host){var same=false;try{same=String(host.win.location.hash||"")==="#/ustawienia"}catch{}
    Cm_closeDrawer({reason:"navigation"});host.shell.navigate("ustawienia",!same,href);return;
  }
  Cm_closeDrawer({reason:"navigation"});Cm_prepareStandaloneSwap(href);r.VildaSession?.noteAppNavigation?.();r.location.href=href;
}
function nt(element,trigger){
  Cm_cancelFocus();
  if(Cm_drawer&&Cm_drawer.element===element){Cm_focusFirst(Cm_drawer);return}
  if(Cm_drawer)ee(Cm_drawer.element,{reason:"handoff"});
  Cm_drawerLeaveStop(element);
  Qdm(element);element.hidden=false;element.setAttribute("aria-hidden","false");
  o.body.classList.add("chrome-drawer-open");B(element);
  var panel=element.querySelector('[role="dialog"]')||element;
  panel.setAttribute("aria-modal","true");if(!panel.hasAttribute("tabindex"))panel.setAttribute("tabindex","-1");
  var button=trigger||o.querySelector("[data-vilda-chrome-menu-btn]");
  var state={element:element,panel:panel,trigger:trigger||o.activeElement,button:button,blocks:new Map(),tabs:new Map(),frames:new Set(),docs:new Set(),listeners:[],nativeInert:"inert" in o.createElement("div")};
  Cm_drawer=state;
  if(button)button.setAttribute("aria-expanded","true");
  Cm_listen(state,o,"keydown",Cm_key);Cm_listen(state,o,"focusin",Cm_guardFocus);Cm_listen(state,o,"pointerdown",Cm_guardPointer);Cm_listen(state,o,"click",Cm_guardPointer);
  Cm_focusFirst(state);
  Cm_background(state);
  if(typeof r.MutationObserver==="function"){
    state.observer=new r.MutationObserver(function(){Cm_background(state)});state.observer.observe(o.body,{childList:true,subtree:true});
  }
}
/* P-MENU-WYJSCIE (decyzja wlasciciela 2026-12-12): menu chowa sie tym samym ruchem, ktorym sie pokazuje.
   Stan (aria-hidden, fokus, inert tla) zmienia sie od razu; tylko obraz wyjezdza, a [hidden] przychodzi po
   animacji. Bez animacji (reduced motion, brak Web Animations) albo przy niedokonczonym wejsciu menu znika od razu. */
function Cm_drawerParts(element){
  return [element.querySelector(".chrome-drawer-panel"),element.querySelector(".chrome-drawer-backdrop")].filter(Boolean);
}
function Cm_drawerLeave(element){
  try{
    var parts=Cm_drawerParts(element);if(!parts.length)return false;
    for(var index=0;index<parts.length;index++){
      if(typeof parts[index].getAnimations!=="function")return false;
      if(parts[index].getAnimations().some(function(animation){return animation.playState!=="finished"}))return false;
    }
    return true;
  }catch{return false}
}
function Cm_drawerLeaveStart(element){
  element.classList.add("is-closing");
  var animations=[];
  try{Cm_drawerParts(element).forEach(function(part){animations=animations.concat(part.getAnimations())})}catch{animations=[]}
  var token={};element.__vildaLeaving=token;
  function done(){
    if(element.__vildaLeaving!==token)return;
    Cm_drawerLeaveStop(element);element.hidden=true;
  }
  if(!animations.length){done();return}
  element.__vildaCloseTimer=setTimeout(done,1000);
  Promise.all(animations.map(function(animation){return animation.finished})).then(done,done);
}
function Cm_drawerLeaveStop(element){
  if(element.__vildaCloseTimer){clearTimeout(element.__vildaCloseTimer);element.__vildaCloseTimer=null}
  if(element.__vildaLeaving){element.__vildaLeaving=null;if(element.classList)element.classList.remove("is-closing")}
}
function ee(element,options){
  Cm_openMenuPatient.sequence=(Cm_openMenuPatient.sequence||0)+1;
  if(typeof Cm_openMenuPatient.cancelPending==="function")Cm_openMenuPatient.cancelPending();
  var reason=options&&options.reason||"dismiss",state=Cm_drawer&&Cm_drawer.element===element?Cm_drawer:null;
  var opened=!!state||element.getAttribute("aria-hidden")==="false"&&!element.hidden;
  if(reason==="handoff")Cm_cancelFocus();
  if(state){Cm_drawer=null;Cm_release(state)}
  if(O&&h&&element.contains(h))te();
  if(M&&element.contains(M)){if(typeof M.__vildaTipCleanup==="function")M.__vildaTipCleanup();M.remove();M=null}
  Cm_drawerLeaveStop(element);
  var active=o.activeElement;
  if(active&&element.contains(active)&&typeof active.blur==="function")active.blur();
  var panel=state&&state.panel||element.querySelector('[role="dialog"]');if(panel)panel.removeAttribute("aria-modal");
  var leaving=opened&&Cm_drawerLeave(element);
  element.setAttribute("aria-hidden","true");if(!leaving)element.hidden=true;o.body.classList.remove("chrome-drawer-open");
  if(leaving)Cm_drawerLeaveStart(element);
  var button=state&&state.button||o.querySelector("[data-vilda-chrome-menu-btn]");if(button)button.setAttribute("aria-expanded","false");
  if(state&&reason==="dismiss"&&state.trigger&&state.trigger.isConnected)Cm_focus(state.trigger);
  return opened;
}
var de={draft:{c1:"#365d73",c2:"#427994",heroBg:"#edf4f7",icon:'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>'},loading:{c1:"#6b7c82",c2:"#6b7c82",heroBg:"#edf1f2",icon:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'},saved:{c1:"#15803d",c2:"#22c55e",heroBg:"linear-gradient(135deg, rgba(34,197,94,0.14), rgba(21,128,61,0.05))",icon:'<polyline points="20 6 9 17 4 12"/>'},dirty:{c1:"#b45309",c2:"#f59e0b",heroBg:"linear-gradient(135deg, rgba(245,158,11,0.16), rgba(180,83,9,0.05))",icon:'<path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>'},new_patient:{c1:"#6d28d9",c2:"#a855f7",heroBg:"linear-gradient(135deg, rgba(168,85,247,0.16), rgba(109,40,217,0.05))",icon:'<path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="23" y1="11" x2="17" y2="11"/>'},/* P-FORMULARZ-BEZ-KARTY: barwy jak dirty (bursztyn), do odbioru wlasciciela */unbound:{c1:"#b45309",c2:"#f59e0b",heroBg:"linear-gradient(135deg, rgba(245,158,11,0.16), rgba(180,83,9,0.05))",icon:'<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M13 9h4M7 16h6"/><line x1="2" y1="2" x2="22" y2="22"/>'},saving:{c1:"#1d4ed8",c2:"#3b82f6",heroBg:"linear-gradient(135deg, rgba(59,130,246,0.16), rgba(29,78,216,0.05))",icon:'<path d="M21 12a9 9 0 1 1-6.219-8.56"/>'},error:{c1:"#b91c1c",c2:"#ef4444",heroBg:"linear-gradient(135deg, rgba(239,68,68,0.16), rgba(185,28,28,0.05))",icon:'<circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>'},hidden:{c1:"#5f7274",c2:"#9eb8bb",heroBg:"linear-gradient(135deg, rgba(158,184,187,0.18), rgba(95,114,116,0.05))",icon:'<circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 0 0-16 0"/>'}},h=null,O=!1;function Ce(){try{return r.sessionStorage&&r.sessionStorage.getItem("vildaCurrentPatientId")||null}catch{return null}}function Ch_popoverIdentity(value){
  var initials=(String(value.firstName||"").charAt(0)+String(value.lastName||"").charAt(0)).toLocaleUpperCase("pl")||"\u2022";
  var years=/^(\d+) l\.$/.exec(value.ageShort||""),adult=!!years&&Number(years[1])>=18;
  var sex=value.sex==="M"?(adult?"m\u0119\u017Cczyzna":"ch\u0142opiec"):value.sex==="F"||value.sex==="K"?(adult?"kobieta":"dziewczynka"):"";
  var born=Ch_fullDate(value.dobISO),meta=[value.ageLabel,sex,born?"ur. "+born:""].filter(Boolean).join(" \u00B7 ");
  return '<div class="vsp-identity"><span class="vsp-identity-avatar" aria-hidden="true">'+g(initials)+'</span><span class="vsp-identity-txt"><span class="vsp-identity-name">'+g(value.displayName||Ch_patientShortName(value))+'</span>'+(meta?'<span class="vsp-identity-meta">'+g(meta)+'</span>':'')+'<span class="vsp-identity-context" data-vsp-context hidden></span></span></div>';
}
/* P-OKIENKO-PACJENTA-A (decyzja wlasciciela 2026-12-12, makieta "Okienko pacjenta w naglowku", wariant A).
   Telefon: stan zapisu pokazuje pigulka, wiec okienko go nie powtarza. Okienko dodaje wizyte z godzina
   otwarcia i zapisu, powod bledu oraz dzialania zalezne od stanu. Kazde dzialanie uruchamia istniejacy
   przycisk menu bocznego, naglowka karty albo "Opcji". Synchronizacja konta tylko przy problemie. */
var Ch_vspIcons={
  down:'<path d="m6 9 6 6 6-6"/>',
  save:'<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/>',
  retry:'<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  edit:'<path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>',
  finish:'<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>',
  docs:'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>',
  close:'<path d="M18 6 6 18M6 6l12 12"/>',
  card:'<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M13 9h4M13 13h4M7 16h10"/>',
  back:'<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  alert:'<circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>'
};
function Ch_vspIcon(name,size){size=size||18;return '<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+Ch_vspIcons[name]+'</svg>'}
function Ch_clock(iso){try{var at=iso?new Date(iso):null;return at&&!isNaN(at)?at.toLocaleTimeString("pl-PL",{hour:"2-digit",minute:"2-digit"}):""}catch{return ""}}
function Ch_patientContext(value,state,source){
  var parts=[];
  if(value.mode==="new"||value.mode==="edit"){
    parts.push((value.mode==="edit"?"Edycja wizyty":"Nowa wizyta")+(value.date?" "+Ch_fullDate(value.date):""));
    var opened=Ch_clock(value.openedAtISO);if(opened)parts.push("od "+opened);
    if(value.parked)parts.push("czeka w tle podczas rejestracji");
    var saved=state==="saved"&&typeof source?.api?.getLastSavedAtISO==="function"?source.api.getLastSavedAtISO():null;
    if(saved&&value.openedAtISO&&new Date(saved).getTime()>=new Date(value.openedAtISO).getTime()){var at=Ch_clock(saved);if(at)parts.push("zapisano "+at)}
  }else if(value.date)parts.push("Wizyta "+Ch_fullDate(value.date));
  return parts.join(" \u00B7 ");
}
function Ch_saveCaption(){
  var label=o.querySelector(".chrome-menu-save")?.lastElementChild?.textContent||"";
  return /^Zapisz /.test(label)&&label!=="Zapisz dane"?label:"Zapisz zmiany";
}
function Ch_patientPopoverModel(value,state,docproFinish){
  var open=value.mode==="new"||value.mode==="edit",visit=Cm_visitReturn(),back=!!(visit&&visit.patientId===value.patientId);
  var host=Cm_shell(),away=!!(host&&typeof host.shell.getCurrentRoute==="function"&&host.shell.getCurrentRoute()!=="start");
  var card=null;if(!away)try{card=typeof value.cardActions==="function"?value.cardActions():null}catch{}
  var unsaved=state==="dirty"||state==="error",primary=null,rows=[];
  var docs={key:"documents",icon:"docs",label:"Dokumenty"};
  var close={key:"close",icon:"close",label:"Zamknij kart\u0119 pacjenta",sub:unsaved?"zapyta, co zrobi\u0107 z niezapisanymi zmianami":""};
  if(!card||!card.onCard){
    primary=back?{key:"return",icon:"back",label:"Wr\u00F3\u0107 do wizyty"}:{key:"card",icon:"card",label:"Otw\u00F3rz kart\u0119 pacjenta"};
    if(docproFinish)rows.push({key:"finish",icon:"finish",label:"Zako\u0144cz wizyt\u0119",disabled:docproFinish.button.disabled,sub:docproFinish.button.title});
    rows.push(docs);
  }else if(open){
    // P-ZAKONCZ-AKTYWNY: during a save of this open visit the finish waits for it, as the chart header's button does.
    var reason=value.finishAfterSave===true?"":value.finishReason||(value.busy?"Poczekaj na zako\u0144czenie bie\u017C\u0105cej operacji.":"");
    var finish={key:"finish",icon:"finish",label:"Zako\u0144cz wizyt\u0119",disabled:!!reason,sub:reason};
    if(unsaved||state==="draft"||state==="saving"){
      primary={key:"save",icon:state==="error"?"retry":"save",label:state==="error"?"Spr\u00F3buj zapisa\u0107 ponownie":state==="saving"?"Zapisywanie\u2026":Ch_saveCaption(),disabled:state==="saving"};
      // The popover mirrors the side menu's save: an empty new visit cannot be saved yet.
      var drawer=o.getElementById("saveDataBtnSidebar");
      if(state!=="saving"&&drawer&&(drawer.disabled||drawer.getAttribute("aria-disabled")==="true")){primary.disabled=true;primary.sub=drawer.getAttribute("data-tip")||""}
      if(!reason)finish.sub="zapisze zmiany i zamknie wizyt\u0119";else if(primary.sub===reason)finish.sub="";
      if(state!=="error")rows.push(finish);
    }else primary=finish;
    rows.push(docs);if(card.close)rows.push(close);
  }else{
    if(card.start)primary={key:"start",icon:"plus",label:"Nowa wizyta"};
    if(card.edit)rows.push({key:"edit",icon:"edit",label:card.edit});
    rows.push(docs);if(card.close)rows.push(close);
  }
  return {primary:primary,rows:rows};
}
function Ch_patientActionsHtml(model){
  var main=model.primary,html="";
  if(main)html+='<button type="button" class="vsp-main-btn" data-vsp-action="'+main.key+'"'+(main.disabled?" disabled":"")+'>'+Ch_vspIcon(main.icon,19)+'<span>'+g(main.label)+'</span></button>'+
    (main.sub?'<div class="vsp-visit-note" data-vsp-visit-note>'+g(main.sub)+'</div>':"");
  if(model.rows.length)html+='<div class="vsp-rows">'+model.rows.map(function(row){
    return '<button type="button" class="vsp-row-btn" data-vsp-action="'+row.key+'"'+(row.disabled?" disabled":"")+'>'+Ch_vspIcon(row.icon)+
      '<span class="vsp-row-txt"><span class="vsp-row-title">'+g(row.label)+'</span>'+(row.sub?'<span class="vsp-row-sub">'+g(row.sub)+'</span>':"")+'</span></button>';
  }).join("")+'</div>';
  return html;
}
function Ch_popoverPatient(value){
  return Ch_popoverIdentity(value)+
    '<div class="vsp-error" data-vsp-error role="alert" hidden>'+Ch_vspIcon("alert",16)+'<span data-vsp-error-text></span></div>'+
    '<div class="vsp-actions" data-vsp-actions></div>'+
    '<div class="vsp-sync" data-vsp-sync data-visit-sync-detail aria-live="polite">Brak potwierdzenia wysy\u0142ki w tej sesji.</div>';
}
function Ch_paintPatientPopover(state,docproFinish){
  if(!h||!O||h.__vildaPatient!==true)return;
  var value=Ch_headerPatient();if(!value){te();return}
  var source=Ch_saveSource(),context=h.querySelector("[data-vsp-context]"),text=Ch_patientContext(value,state,source);
  if(context){if(context.textContent!==text)context.textContent=text;context.hidden=!text}
  var error=h.querySelector("[data-vsp-error]"),message=state==="error"?source?.win?.__vildaSaveStatusState?.lastError||"Sprawd\u017A komunikat zapisu. Dane pozostaj\u0105 w otwartym formularzu.":"";
  if(error){var line=error.querySelector("[data-vsp-error-text]");if(line.textContent!==message)line.textContent=message;error.hidden=!message}
  var actions=h.querySelector("[data-vsp-actions]"),model=Ch_patientPopoverModel(value,state,docproFinish),key=JSON.stringify(model);
  if(actions?._docproFinish&&!actions._docproFinish.writer.isCurrent()){te();return}
  if(actions&&actions.__vildaModel!==key){
    var focused=o.activeElement&&actions.contains(o.activeElement)?o.activeElement.getAttribute("data-vsp-action"):null;
    actions.__vildaModel=key;actions.innerHTML=Ch_patientActionsHtml(model);
    actions._docproFinish=docproFinish;
    var again=focused&&actions.querySelector('[data-vsp-action="'+focused+'"]');if(again)again.focus({preventScroll:true});
  }
  Ch_refreshSync();
}
function Ch_runPatientAction(button){
  var key=button.getAttribute("data-vsp-action"),value=Ch_headerPatient(),anchor=Ch_statusAnchor;
  if(!value||button.disabled){Ch_refreshSaveState();return}
  if(key==="save"||key==="documents"){
    var target=o.getElementById(key==="save"?"saveDataBtnSidebar":"patientDocumentsBtnSidebar");
    if(!target||typeof target.click!=="function"){F(button,Cm_unavailable);return}
    if(target.getAttribute("aria-disabled")==="true"||target.hasAttribute("disabled")){F(button,target.getAttribute("data-tip")||Cm_unavailable);return}
    te();
    if(key==="documents"){target._vildaDocumentsOpener=anchor||button;try{target.click()}finally{delete target._vildaDocumentsOpener}}else target.click();
    return;
  }
  if(key==="card"){te();Cm_openMenuPatient(false,anchor||button);return}
  if(key==="return"){
    var visit=Cm_visitReturn();te();
    if(!visit||visit.patientId!==value.patientId||!visit.isCurrent()){Ch_refreshSaveState();return}
    Promise.resolve(visit.open()).finally(Cm_refreshVisitReturn);return;
  }
  if(key==="finish"){
    const docpro=button.closest("[data-vsp-actions]")?._docproFinish;
    if(docpro){te();anchor.focus({preventScroll:true});Ch_finishDocpro(docpro,anchor);return}
    te();
    var ret=Cm_visitReturn(),shell=Cm_shell(),inStart=!shell||typeof shell.shell.getCurrentRoute!=="function"||shell.shell.getCurrentRoute()==="start";
    if(!inStart&&!(ret&&ret.patientId===value.patientId))return;
    Promise.resolve(ret&&ret.patientId===value.patientId?ret.open():true).then(function(opened){
      var fresh=opened?Ch_headerPatient():null;
      if(fresh&&fresh.patientId===value.patientId&&fresh.visitId===value.visitId)return fresh.finish();
    }).catch(function(){}).finally(Cm_refreshVisitReturn);
    return;
  }
  if(key==="start"||key==="edit"||key==="close"){
    // The chart's own guards refuse while a dialog is displayed, the fading popover included.
    te();if(h)h.hidden=true;
    if(typeof value.runCardAction==="function")Promise.resolve(value.runCardAction(key)).catch(function(){}).finally(Cm_refreshVisitReturn);
  }
}
function rt(value){
  if(value)return Ch_popoverPatient(value);
  var card=Ce()?'<button type="button" class="vsp-action" data-vilda-open-card><span class="vsp-action-ic"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M13 9h4M13 13h4M7 16h10"/></svg></span><span class="vsp-action-txt"><span class="vsp-action-title">Otw\xF3rz Kart\u0119 pacjenta</span><span class="vsp-action-sub">wczytany pacjent</span></span><span class="vsp-action-go" aria-hidden="true">\u203A</span></button>':"";
  return card+'<div class="vsp-hero" data-visit-hero><span class="vsp-hero-ic" aria-hidden="true"></span><span class="vsp-hero-txt"><span class="vsp-hero-title"></span><span class="vsp-hero-sub"></span></span></div><div class="vsp-legend-head">Synchronizacja konta</div><div class="vsp-row"><span class="vsp-name" data-visit-sync-detail aria-live="polite">Brak potwierdzenia wysy\u0142ki w tej sesji.</span></div>';
}
function Ch_paintVisitDetail(source,state,label){
  var hero=h.querySelector("[data-visit-hero]"),type=state==="new"?"new_patient":state,style=de[type]||de.hidden;
  var savedDescription="Bie\u017C\u0105ce dane s\u0105 zgodne z zapisem pacjenta.";
  if(source?.hasRecord===false)savedDescription="W tym formularzu nie ma zmian oczekuj\u0105cych na zapis.";
  else if(source?.sessionOnly===true)savedDescription="Zapis jest dost\u0119pny w tej sesji. Przed wylogowaniem sprawd\u017A potwierdzenie wysy\u0142ki poni\u017Cej.";
  else if(source?.sessionOnly===false)savedDescription="Dane znajduj\u0105 si\u0119 w historii pacjenta na tym urz\u0105dzeniu.";
  var descriptions={
    saved:savedDescription,
    draft:"Nowa wizyta czeka na pierwszy zapis w historii pacjenta.",
    dirty:"Bie\u017C\u0105ce zmiany czekaj\u0105 na zapis w historii pacjenta.",
    new:"Uzupe\u0142nij dane i zapisz pacjenta, aby utworzy\u0107 kartotek\u0119.",
    unbound:"W formularzu s\u0105 dane pacjenta"+(source?.unbound?.name?" "+source.unbound.name:"")+", ale jego karta nie jest otwarta. Bez karty nie zapiszesz tych danych.",
    saving:"Trwa zapisywanie bie\u017C\u0105cych danych pacjenta.",
    error:source?.win?.__vildaSaveStatusState?.lastError||"Sprawd\u017A komunikat zapisu. Dane pozostaj\u0105 w otwartym formularzu.",
    hidden:"Otw\u00F3rz kart\u0119 pacjenta, aby sprawdzi\u0107 zapis."
  };
  // The vault-confirmed offer belongs to one form's patient; it goes when that form does.
  var offer=h.querySelector("[data-vilda-open-unbound-card]");
  if(offer&&(state!=="unbound"||offer.__vildaPatientId!==source?.unbound?.patientId))offer.remove();
  var title=hero.querySelector(".vsp-hero-title"),subtitle=hero.querySelector(".vsp-hero-sub"),icon=hero.querySelector(".vsp-hero-ic");
  if(hero.getAttribute("data-visit-state")!==state){
    Ch_attr(hero,"data-visit-state",state);hero.style.background=style.heroBg;title.style.color=style.c1;
    icon.style.background="linear-gradient(135deg,"+style.c1+","+style.c2+")";
    icon.innerHTML='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+style.icon+'</svg>';
  }
  var description=descriptions[state]||"";
  if(title.textContent!==label)title.textContent=label;
  if(subtitle.textContent!==description)subtitle.textContent=description;
  Ch_refreshSync();
}
function at(){
  if(!h){h=o.createElement("div");h.className="vilda-save-popover";h.setAttribute("role","dialog");h.setAttribute("aria-label","Status zapisu danych pacjenta");h.tabIndex=-1;h.hidden=true}
  var panel=Ch_statusAnchor&&Ch_statusAnchor.closest(".chrome-drawer-panel"),parent=panel||o.body;
  if(h.parentNode!==parent)parent.appendChild(h);
}function le(){
  var anchor=Ch_statusAnchor&&Ch_statusAnchor.isConnected?Ch_statusAnchor:o.getElementById("vildaPatientChip");if(!anchor||!h)return;
  if(O&&!anchor.getClientRects().length){te();return}
  var panel=anchor.closest(".chrome-drawer-panel"),bounds=panel?panel.getBoundingClientRect():{left:0,top:0,width:r.innerWidth||360,height:r.innerHeight||600},rect=anchor.getBoundingClientRect();
  h.style.position=panel?"absolute":"fixed";h.style.maxWidth=Math.max(0,bounds.width-16)+"px";
  var width=h.offsetWidth||290,left=Math.max(8,Math.min(rect.left-bounds.left,bounds.width-width-8)),top=rect.bottom-bounds.top+8;
  h.style.left=left+"px";h.style.right="auto";h.style.top=top+"px";h.style.maxHeight=Math.max(80,bounds.height-top-8)+"px";h.style.overflowY="auto";
}function it(){
  at();if(!h)return;
  var patient=Ch_statusAnchor&&Ch_statusAnchor.hasAttribute("data-header-save-status")?Ch_headerPatient():null;
  h.innerHTML=rt(patient);h.classList[patient?"add":"remove"]("vsp-patient");var card=h.querySelector("[data-vilda-open-card]");
  if(patient||h.__vildaPatient)h.setAttribute("aria-label",patient?"Pacjent i wizyta":"Status zapisu danych pacjenta");h.__vildaPatient=!!patient;
  if(card)card.addEventListener("click",function(event){event.stopPropagation();var anchor=Ch_statusAnchor;te();Cm_openMenuPatient(false,anchor||card)});
  var actions=patient&&h.querySelector("[data-vsp-actions]");
  if(actions)actions.addEventListener("click",function(event){var button=event.target.closest?.("[data-vsp-action]");if(!button||!actions.contains(button))return;event.stopPropagation();Ch_runPatientAction(button)});
  h.hidden=false;le();if(typeof r.requestAnimationFrame==="function")r.requestAnimationFrame(function(){if(h&&!h.hidden)h.classList.add("is-visible")});else h.classList.add("is-visible");
  O=true;Ch_watchOutside();var carrier=o.getElementById("vildaPatientChip");if(carrier)carrier.setAttribute("aria-expanded","true");Ch_refreshSaveState();
  var first=card||actions&&actions.querySelector("[data-vsp-action]:not([disabled])");
  if(first)first.focus({preventScroll:true});else h.focus({preventScroll:true});
  Ch_offerUnboundCard();
}
/* P-OKIENKO-PO-OTWARCIU: Start publikuje dane pacjenta dla naglowka dopiero po odczycie karty
   (na telefonie po doladowaniu czytnikow, np. zapisow Klirensu). Dotkniecie pigulki przed ta
   chwila otwieralo okienko ogolne; pigulka uzupelniala sie potem o pacjenta, a okienko nie.
   Otwarte okienko z pigulki staje sie wtedy okienkiem "Pacjent i wizyta", jak po ponownym
   dotknieciu. Fokus wraca tam, gdzie byl, jesli lekarz wyszedl juz z okienka. Tylko prezentacja. */
function Ch_showArrivedPatient(){
  var focus=o.activeElement,inside=!focus||focus===o.body||focus===h||!!h&&h.contains(focus);
  it();
  if(!inside&&focus.isConnected&&typeof focus.focus==="function")focus.focus({preventScroll:true});
}
/* P-FORMULARZ-BEZ-KARTY: a form without an open card may still belong to a
   patient in the kartoteka. Offer that patient's card only once the vault, for
   the same account session, has confirmed the record exists. The card's own
   load asks the guard, which discards this form; nothing here binds a patient. */
function Ch_offerUnboundCard(){
  var source=Ch_saveSource(),unbound=source&&source.unbound,vault=source&&source.win.VildaVault;
  var sequence=(Ch_offerUnboundCard.sequence||0)+1;Ch_offerUnboundCard.sequence=sequence;
  if(!h||!O||Ce()||!unbound||!vault||typeof vault.getPatient!=="function"||
    typeof vault.captureSyncOperationSession!=="function"||typeof vault.assertSyncOperationSession!=="function")return;
  var token;try{token=vault.captureSyncOperationSession()}catch{return}
  Promise.resolve().then(function(){return vault.getPatient(unbound.patientId)}).then(function(record){
    vault.assertSyncOperationSession(token);
    var now=Ch_saveSource();
    if(!record||sequence!==Ch_offerUnboundCard.sequence||!h||!O||Ce()||!now||now.win!==source.win||now.unbound?.patientId!==unbound.patientId||h.querySelector("[data-vilda-open-unbound-card]"))return;
    var sub=(unbound.name?unbound.name+" \u00b7 ":"")+"z kartoteki";
    h.insertAdjacentHTML("afterbegin",'<button type="button" class="vsp-action" data-vilda-open-unbound-card><span class="vsp-action-ic"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M13 9h4M13 13h4M7 16h10"/></svg></span><span class="vsp-action-txt"><span class="vsp-action-title">Otw\u00f3rz kart\u0119 pacjenta</span><span class="vsp-action-sub"></span></span><span class="vsp-action-go" aria-hidden="true">\u203A</span></button>');
    var button=h.querySelector("[data-vilda-open-unbound-card]");button.querySelector(".vsp-action-sub").textContent=sub;
    button.__vildaPatientId=unbound.patientId;
    Ch_watchUnboundOffer(vault);
    // The record and the form can change while the popover is open: check both again on click.
    button.addEventListener("click",function(event){
      event.stopPropagation();if(button.__vildaChecking)return;button.__vildaChecking=true;
      var anchor=Ch_statusAnchor;
      function same(){var current=Ch_saveSource();vault.assertSyncOperationSession(token);return !Ce()&&!!current&&current.win===source.win&&current.unbound?.patientId===unbound.patientId}
      Promise.resolve().then(function(){if(!same())throw 0;return vault.getPatient(unbound.patientId)}).then(function(found){
        if(!found||!same())throw 0;
        te();Cm_openUnboundCard(unbound.patientId,anchor||button);
      }).catch(function(){button.remove();if(O)F(anchor||h,"Tej karty pacjenta nie ma ju\u017c w kartotece albo formularz si\u0119 zmieni\u0142.")});
    });
  }).catch(function(){});
}
// A deletion while the popover is open withdraws the offer for that record.
var Ch_unboundOfferVaults=typeof WeakSet==="function"?new WeakSet():null;
function Ch_watchUnboundOffer(vault){
  if(!Ch_unboundOfferVaults||Ch_unboundOfferVaults.has(vault)||typeof vault.onPatientDeleted!=="function")return;
  Ch_unboundOfferVaults.add(vault);
  vault.onPatientDeleted(function(){
    var offer=h&&h.querySelector("[data-vilda-open-unbound-card]"),id=offer&&offer.__vildaPatientId;
    if(!id)return;
    Promise.resolve().then(function(){return vault.getPatient(id)}).then(function(found){if(!found)offer.remove()},function(){offer.remove()});
  });
}
function Cm_openUnboundCard(patientId,opener){
  var host=Cm_shell();
  if(!Cm_menuOwner()){F(opener,"Zaloguj si\u0119, aby przegl\u0105da\u0107 kart\u0119 i baz\u0119 pacjent\u00f3w.");return false}
  if(host&&typeof host.shell.openPatientCardInStart==="function"){Cm_closeDrawer({reason:"handoff"});host.shell.openPatientCardInStart(patientId);return true}
  var ui=r.VildaAuthUI;
  if(ui&&typeof ui.showPatientCard==="function"&&(typeof ui.isBootReady!=="function"||ui.isBootReady())){Cm_closeDrawer({reason:"handoff"});ui.showPatientCard(patientId);return true}
  F(opener,Cm_unavailable);return false;
}
/* P-OKIENKO-POZA (decyzja wlasciciela 2026-12-12): dotkniecie poza okienkiem zamyka je takze wtedy,
   gdy trafia w tresc panelu (ramka tej samej domeny), a nie tylko w naglowek powloki. */
var Ch_outsideDocs=[];
function Ch_outsideTap(){if(O)te()}
function Ch_watchOutside(){
  Ch_unwatchOutside();
  var seen=[];
  (function collect(doc,depth){
    var frames;try{frames=doc.querySelectorAll("iframe")}catch{return}
    for(var index=0;index<frames.length;index++){
      var inner=null;try{inner=frames[index].contentDocument}catch{}
      if(!inner||seen.indexOf(inner)>=0)continue;
      seen.push(inner);if(depth<2)collect(inner,depth+1);
    }
  })(o,0);
  seen.forEach(function(doc){try{doc.addEventListener("pointerdown",Ch_outsideTap,true);Ch_outsideDocs.push(doc)}catch{}});
}
function Ch_unwatchOutside(){
  Ch_outsideDocs.forEach(function(doc){try{doc.removeEventListener("pointerdown",Ch_outsideTap,true)}catch{}});
  Ch_outsideDocs=[];
}
function te(){
  Ch_unwatchOutside();
  const actions=h?.querySelector("[data-vsp-actions]");
  if(actions)actions._docproFinish=null;
  if(!h)return;h.classList.remove("is-visible");O=false;var carrier=o.getElementById("vildaPatientChip");if(carrier)carrier.setAttribute("aria-expanded","false");Ch_refreshSaveState();
  setTimeout(function(){if(h&&!O)h.hidden=true},180);
}function _e(){
  var presentation=Cm_navigationPresentation();
  if(presentation?.loading||Ch_statusAnchor?.getAttribute("data-save-state")==="loading")return;
  O?te():it();
}function _(){var e=o.getElementById("vildaUserChip");if(e){var t=o.getElementById("vildaUserValue"),a=o.getElementById("vildaUserAvatar"),n=o.getElementById("vildaUserAction");if(!(!t||!a||!n)){var s=r.VildaVault,i=r.VildaGuestMode===!0,d=s&&typeof s.getCurrentUser=="function"?s.getCurrentUser():null;if(!d&&!i&&!D&&$()){var c=!0;try{var u=r.VildaSession;u&&typeof u.hasSessionKey=="function"&&(c=!!u.hasSessionKey())}catch{}if(c){Ge();return}}(d||i)&&(D=!0),e.classList.remove("is-loading");var l;d&&!i?(e.classList.remove("is-guest"),e.classList.add("is-logged-in"),l=d.label||"U\u017Cytkownik",Q({accountLabel:l}),t.textContent=l,a.textContent=J(l),t.setAttribute("role","link"),t.setAttribute("tabindex","0"),t.setAttribute("title","Przejd\u017A do ustawie\u0144 konta"),a.removeAttribute("aria-hidden"),a.setAttribute("role","link"),a.setAttribute("tabindex","0"),a.setAttribute("aria-label",t.getAttribute("title")),n.title="Wyloguj si\u0119",n.setAttribute("aria-label","Wyloguj si\u0119"),n.innerHTML='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path><polyline points="16 17 21 12 16 7"></polyline><line x1="21" y1="12" x2="9" y2="12"></line></svg>'):(e.classList.remove("is-logged-in"),e.classList.add("is-guest"),oe(),t.textContent=i?"Tryb go\u015Bcia":"Niezalogowany",t.removeAttribute("role"),t.removeAttribute("tabindex"),t.removeAttribute("title"),a.setAttribute("aria-hidden","true"),a.removeAttribute("role"),a.removeAttribute("tabindex"),a.removeAttribute("aria-label"),a.innerHTML='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="5"></circle><path d="M20 21a8 8 0 0 0-16 0"></path></svg>',n.title="Zaloguj si\u0119",n.setAttribute("aria-label","Zaloguj si\u0119"),n.innerHTML='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"></path><polyline points="10 17 15 12 10 7"></polyline><line x1="15" y1="12" x2="3" y2="12"></line></svg>'),B(e),st(d,i,l);var v=!!(d&&!i);ot(v)}}}function ot(e){try{r.sessionStorage&&r.sessionStorage.setItem(be,e?"1":"0")}catch{}for(var t=o.querySelectorAll('[data-auth-only="true"]'),a=0;a<t.length;a++){var n=t[a];n.style.display=e?"":"none"}}function st(user,guest,label){
  var footers=o.querySelectorAll('.chrome-menu-footer');
  for(var index=0;index<footers.length;index++){
    var footer=footers[index],avatar=footer.querySelector('[data-vilda-chrome-drawer-avatar]'),value=footer.querySelector('[data-vilda-chrome-drawer-user-value]'),icon=footer.querySelector('[data-vilda-chrome-drawer-action-icon]'),action=footer.querySelector('[data-menu-logout]'),account=footer.querySelector('[data-menu-account]'),actionLabel=footer.querySelector('[data-vilda-chrome-drawer-action-label]');
    var logged=!!(user&&!guest),name=logged?String(label||user.label||'U\u017cytkownik'):guest?'Tryb go\u015bcia':'Niezalogowany',actionText=logged?'Wyloguj si\u0119':'Zaloguj si\u0119';
    if(logged&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(name))name='Moje konto';
    if(avatar){avatar.textContent=logged?J(name):'\u2022';avatar.classList.toggle('is-logged-in',logged);avatar.classList.toggle('is-guest',!logged)}
    if(value)value.textContent=name;if(action){action.setAttribute('aria-label',actionText);action.setAttribute('title',actionText)}if(actionLabel)actionLabel.textContent=actionText;
    if(account)account.setAttribute('aria-label',logged?'Konto \u2014 '+name:actionText);
    if(icon)icon.outerHTML='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" data-vilda-chrome-drawer-action-icon>'+ (logged?'<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"></path>':'<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3"></path>')+'</svg>';
  }
  Cm_refreshMenuPatient();Ch_refreshHeader();Cm_scheduleSidebarPosition();
}function Ae(){for(var e=["name","fullName",r.VildaGrowthMode?.free()?"basicGrowthName":"advName"],t="",a=0;a<e.length;a++){var n=o.getElementById(e[a]);if(n&&n.value&&(t=String(n.value).trim(),t))break}if(!t)return null;var s=o.getElementById("age"),i=o.getElementById("ageMonths"),d=o.getElementById("sex"),c=s&&s.value?parseInt(s.value,10):null,u=i&&i.value?parseInt(i.value,10):null,l=d&&d.value?String(d.value):"";return{name:t,age:isFinite(c)?c:null,ageMonths:isFinite(u)?u:null,sex:l||null}}function dt(e,t){return e==null&&!t?"":e!=null&&e>=1?t&&t>0?e+" l. "+t+" mies.":e+" l.":e===0&&t&&t>0?t+" mies.":e!=null?e+" l.":""}function R(){var e=Te(),t=r.VildaVault,a=t&&typeof t.isCloudOnlyMode=="function"&&typeof t.isUnlocked=="function"&&t.isUnlocked()&&!t.isCloudOnlyMode(),n=e&&!a,s=o.getElementById("vildaUserChip");if(s){var i=s.querySelector(".chrome-cloud-only-badge");i&&i.remove()}var d=o.getElementById("vildaSyncBtn");if(d){if(!n){d.removeAttribute("data-cloud-only"),d.removeAttribute("data-offline"),d.setAttribute("title","Synchronizacja mi\u0119dzy urz\u0105dzeniami"),d.setAttribute("aria-label","Status synchronizacji");return}var c=typeof navigator<"u"&&navigator&&navigator.onLine===!1;d.setAttribute("data-cloud-only","true"),c?(d.setAttribute("data-offline","true"),d.setAttribute("title","Tryb chmurowy + brak internetu. Zapisy nie trafi\u0105 do chmury, a ponowne zalogowanie nie powiedzie si\u0119 dop\xF3ki nie wr\xF3cisz online."),d.setAttribute("aria-label","Tryb chmurowy \u2014 offline")):(d.removeAttribute("data-offline"),d.setAttribute("title","Tryb chmurowy aktywny \u2014 dane pacjent\xF3w w chmurze. Otw\u00f3rz ustawienia synchronizacji."),d.setAttribute("aria-label","Tryb chmurowy aktywny"))}}var Ie=!1;function ct(){if(!Ie){Ie=!0;try{r.addEventListener&&r.addEventListener("online",R),r.addEventListener&&r.addEventListener("offline",R)}catch{}}}var T="idle",P=null;function lt(){return T}function H(){return T==="pulling"}function ut(){return new Promise(function(e,t){if(T==="complete"||T==="idle"){e("complete");return}if(T==="failed"){t(P||new Error("cloud-only sync failed"));return}function a(){s(),e("complete")}function n(i){s();var d=i&&i.detail,c=new Error(d&&d.message||"cloud-only sync failed");d&&d.code&&(c.code=d.code),t(c)}function s(){o.removeEventListener("vilda:cloud-only-sync-complete",a),o.removeEventListener("vilda:cloud-only-sync-failed",n)}o.addEventListener("vilda:cloud-only-sync-complete",a,{once:!0}),o.addEventListener("vilda:cloud-only-sync-failed",n,{once:!0})})}function ft(){if(o.getElementById("vildaCloudOnlyLoading"))return;if(!o.getElementById("vilda-cloud-only-loading-style")){var e=o.createElement("style");e.id="vilda-cloud-only-loading-style",e.textContent="@keyframes vilda-co-spin{to{transform:rotate(360deg)}}@keyframes vildaCoBannerIn{from{transform:translateY(20px);opacity:0}to{transform:translateY(0);opacity:1}}",(o.head||o.documentElement).appendChild(e)}var t=o.createElement("div");t.id="vildaCloudOnlyLoading",t.style.cssText='position:fixed;inset:0;z-index:2000005;display:none;align-items:center;justify-content:center;background:rgba(15,43,51,0.65);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);padding:16px;font-family:Inter,"Segoe UI",system-ui,-apple-system,sans-serif;',t.innerHTML='<div style="background:#fff;border-radius:18px;padding:28px 32px;max-width:400px;width:100%;text-align:center;box-shadow:0 18px 60px rgba(0,0,0,0.25);"><div id="vildaCloudOnlyLoadingSpinner" style="display:inline-block;width:44px;height:44px;border:4px solid #cfe8eb;border-top-color:#00838d;border-radius:50%;animation:vilda-co-spin 0.9s linear infinite;margin-bottom:16px;"></div><div id="vildaCloudOnlyLoadingTitle" style="font-weight:700;font-size:18px;color:#0f2b33;margin-bottom:6px;">Synchronizacja z chmur\u0105\u2026</div><div id="vildaCloudOnlyLoadingDesc" style="font-size:13.5px;color:#5b6672;line-height:1.5;"></div><div id="vildaCloudOnlyLoadingProgress" style="display:none;margin-top:14px;"><div style="background:#e8eff1;height:8px;border-radius:999px;overflow:hidden;margin-bottom:8px;"><div id="vildaCloudOnlyProgressBar" style="background:#00838d;height:100%;width:0%;border-radius:999px;transition:width 0.2s ease;"></div></div><div style="display:flex;justify-content:space-between;font-size:12.5px;color:#5b6672;"><span id="vildaCloudOnlyProgressCounter">Pobrano <strong style="color:#0f2b33;">0</strong> z 0</span><span id="vildaCloudOnlyProgressPercent"><strong style="color:#00838d;">0%</strong></span></div></div><div id="vildaCloudOnlyLoadingError" style="display:none;margin-top:14px;padding:10px 14px;background:#fef2f3;border:1px solid #f5b3bb;border-radius:10px;color:#9a213a;font-size:13px;text-align:left;line-height:1.45;"></div><div id="vildaCloudOnlyLoadingActions" style="display:none;margin-top:18px;gap:10px;justify-content:center;flex-wrap:wrap;"><button type="button" id="vildaCloudOnlyRetry" style="padding:8px 18px;border:1px solid #00838d;border-radius:10px;background:#00838d;color:#fff;font-weight:600;font-size:13px;cursor:pointer;">Spr\xF3buj ponownie</button><button type="button" id="vildaCloudOnlyLogout" style="padding:8px 18px;border:1px solid #d7e9ec;border-radius:10px;background:#fff;color:#5b6672;font-weight:600;font-size:13px;cursor:pointer;">Wyloguj si\u0119</button></div></div>',o.body.appendChild(t);function a(){t.querySelector("#vildaCloudOnlyLoadingSpinner").style.display="",t.querySelector("#vildaCloudOnlyLoadingTitle").textContent="Synchronizacja z chmur\u0105\u2026",t.querySelector("#vildaCloudOnlyLoadingDesc").textContent="",t.querySelector("#vildaCloudOnlyLoadingError").style.display="none",t.querySelector("#vildaCloudOnlyLoadingActions").style.display="none";var l=t.querySelector("#vildaCloudOnlyLoadingProgress");l&&(l.style.display="none");var v=t.querySelector("#vildaCloudOnlyProgressBar");v&&(v.style.width="0%"),t.style.display="flex"}function n(l){if(!(!l||typeof l!="object")){var v=typeof l.current=="number"&&l.current>=0?l.current:0,p=typeof l.total=="number"&&l.total>0?l.total:0,y=l.phase||"patients";if(!(p<=0)){if(y==="done"){var w=t.querySelector("#vildaCloudOnlyLoadingProgress");w&&(w.style.display="none");return}var x=Math.min(100,Math.max(0,Math.round(v/p*100))),k=t.querySelector("#vildaCloudOnlyLoadingProgress"),L=t.querySelector("#vildaCloudOnlyProgressBar"),f=t.querySelector("#vildaCloudOnlyProgressCounter"),m=t.querySelector("#vildaCloudOnlyProgressPercent");k&&(k.style.display="block"),L&&(L.style.width=x+"%"),f&&(f.innerHTML='Pobrano <strong style="color:#0f2b33;">'+v+"</strong> z "+p),m&&(m.innerHTML='<strong style="color:#00838d;">'+x+"%</strong>")}}}o.addEventListener("vilda:vault-merge-progress",function(l){try{n(l&&l.detail)}catch{}});function s(l){t.querySelector("#vildaCloudOnlyLoadingSpinner").style.display="none",t.querySelector("#vildaCloudOnlyLoadingTitle").textContent="Nie uda\u0142o si\u0119 pobra\u0107 danych";var v=t.querySelector("#vildaCloudOnlyLoadingDesc"),p=l&&l.code;p==="CLOUD_ONLY_NO_SYNC"?v.textContent="Tryb chmurowy wymaga aktywnej synchronizacji.":p==="CLOUD_ONLY_NO_API"?v.textContent="Modu\u0142 synchronizacji niedost\u0119pny \u2014 od\u015Bwie\u017C stron\u0119.":v.textContent="Sprawd\u017A po\u0142\u0105czenie z internetem i spr\xF3buj ponownie.";var y=t.querySelector("#vildaCloudOnlyLoadingError");y.textContent=l&&l.message||"Nieznany b\u0142\u0105d.",y.style.display="",t.querySelector("#vildaCloudOnlyLoadingActions").style.display="flex",t.style.display="flex"}function i(){t.style.display="none"}t.querySelector("#vildaCloudOnlyRetry").addEventListener("click",function(){var l=r.VildaSyncIntegration;!l||typeof l.forcePullForCloudOnly!="function"||(a(),l.forcePullForCloudOnly().then(function(){i()}).catch(function(v){s({code:v&&v.code,message:v&&v.message})}))}),t.querySelector("#vildaCloudOnlyLogout").addEventListener("click",function(){try{r.VildaVault&&typeof r.VildaVault.lock=="function"&&r.VildaVault.lock("user")}catch{}i()}),t._showLoading=a,t._showError=s,t._hide=i;var d=o.createElement("div");d.id="vildaCloudOnlySyncBanner",d.className="vilda-dol-kotwica",d.style.cssText='position:fixed;left:50%;transform:translateX(-50%);z-index:2000004;display:none;align-items:center;gap:10px;padding:10px 14px;background:#fff;border:1px solid #f5b3bb;border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,0.18);font-family:Inter,"Segoe UI",system-ui,-apple-system,sans-serif;font-size:13px;color:#9a213a;max-width:480px;animation:vildaCoBannerIn 0.25s ease-out;',d.innerHTML='<span style="font-size:18px;line-height:1;">\u26A0\uFE0F</span><span id="vildaCloudOnlySyncBannerText" style="flex:1 1 auto;line-height:1.4;color:#0f2b33;">Sync z chmur\u0105 nie powi\xF3d\u0142 si\u0119.</span><button type="button" id="vildaCloudOnlySyncBannerRetry" style="padding:6px 12px;border:1px solid #00838d;border-radius:8px;background:#00838d;color:#fff;font-weight:600;font-size:12.5px;cursor:pointer;">Spr\xF3buj ponownie</button><button type="button" id="vildaCloudOnlySyncBannerDetails" style="padding:6px 12px;border:1px solid #d7e9ec;border-radius:8px;background:#fff;color:#5b6672;font-weight:500;font-size:12.5px;cursor:pointer;">Szczeg\xF3\u0142y</button><button type="button" id="vildaCloudOnlySyncBannerClose" aria-label="Zamknij" style="padding:4px 8px;border:0;background:transparent;color:#5b6672;font-size:18px;line-height:1;cursor:pointer;">\xD7</button>',o.body.appendChild(d);function c(l){var v=l&&l.message||"Sync z chmur\u0105 nie powi\xF3d\u0142 si\u0119.";d.querySelector("#vildaCloudOnlySyncBannerText").textContent=v,d.style.display="flex"}function u(){d.style.display="none"}d.querySelector("#vildaCloudOnlySyncBannerRetry").addEventListener("click",function(){var l=r.VildaSyncIntegration;!l||typeof l.forcePullForCloudOnly!="function"||(u(),l.forcePullForCloudOnly().catch(function(){}))}),d.querySelector("#vildaCloudOnlySyncBannerDetails").addEventListener("click",function(){u(),s(P||{})}),d.querySelector("#vildaCloudOnlySyncBannerClose").addEventListener("click",u),o.addEventListener("vilda:cloud-only-sync-pulling",function(){T="pulling",P=null,u(),E()}),o.addEventListener("vilda:cloud-only-sync-complete",function(){T="complete",P=null,u(),i(),E()}),o.addEventListener("vilda:cloud-only-sync-failed",function(l){T="failed",P=l&&l.detail||{},t.style.display==="flex"?s(P):c(P),E()})}/* P-MENU-CHIP-BEZ-ZMIAN (2026-12-10): chip pacjenta zapisuje DOM tylko wtedy, gdy cos sie zmienia.
   classList.add/remove zapisuje atrybut class takze bez zmiany, a obserwatory klasy chipu
   (naglowek powloki, zrodlo zapisu w ramce) uruchamiaja wtedy pelne Ch_refreshSaveState
   z wymuszonym ukladem. Gdy wynik bylby inny, biegnie dawna sciezka bez zmian, z tymi
   samymi zapisami i powiadomieniami. Gdy bylby taki sam, nic sie nie zapisuje. */
function Cm_chipEmptyIcon(){
  if(Cm_chipEmptyIcon.value==null){var holder=o.createElement("span");holder.innerHTML=Se;Cm_chipEmptyIcon.value=holder.innerHTML}
  return Cm_chipEmptyIcon.value;
}
function Cm_patientChipRefresh(){var e=o.getElementById("vildaPatientChip");if(e){var t=o.getElementById("vildaPatientValue");if(t){var a=e.querySelector(".chip-label"),display=r.VildaGuestMode===!0?"none":"";a&&a.style.display!==display&&(a.style.display=display);var n=o.querySelector("[data-vilda-chrome-drawer-patient-value]"),i=Cm_selectedPatient(Ce());if(!i||!i.name){Q({hasPatient:!1});var d=e.querySelector(".chip-icon");if(!(e.classList.contains("is-empty")&&!e.classList.contains("has-patient")&&(!d||d.innerHTML===Cm_chipEmptyIcon())&&t.textContent==="Brak"&&(!n||n.textContent==="\u2014")&&X==="")){e.classList.add("is-empty"),e.classList.remove("has-patient");d&&(d.innerHTML=Se),t.textContent="Brak",n&&(n.textContent="\u2014")}X="";return}Q({hasPatient:!0});var c=e.querySelector(".chip-icon"),initials=J(i.name);var u=dt(i.age,i.ageMonths),l=i.sex==="M"?"\u2642":i.sex==="F"?"\u2640":"",v=[];v.push(i.name),u&&v.push(u),l&&v.push(l);var p=v.join(" \xB7 "),key=v.join("|");if(!(e.classList.contains("has-patient")&&!e.classList.contains("is-empty")&&(!c||c.textContent===initials)&&t.textContent===i.name&&(!n||n.textContent===p)&&X===key)){e.classList.remove("is-empty"),e.classList.add("has-patient");c&&(c.textContent=initials);t.textContent=i.name,n&&(n.textContent=p)}X=key}}}
function C(){try{Cm_patientChipRefresh()}finally{Cm_refreshMenuPatient();Cm_scheduleSidebarPosition()}}var Be=null,vt="vilda-sync-enabled-v1";function Oe(){var e=o.getElementById("vildaSyncBtn");if(e){var t=!1;try{t=!!(r.localStorage&&r.localStorage.getItem(vt)==="true")}catch{}t?e.classList.add("is-enabled"):(e.classList.remove("is-enabled"),e.removeAttribute("data-sync-state"))}}function pt(){o.addEventListener("vilda:sync-stale-device",function(e){try{var t=o.getElementById("vildaSyncBtn");if(t){var a=e&&e.detail;a&&a.warn===!0?(t.classList.add("is-enabled"),t.setAttribute("data-sync-state","stale"),t.setAttribute("title","To urz\u0105dzenie nie synchronizowa\u0142o si\u0119 ponad rok \u2014 otw\u00F3rz ustawienia synchronizacji i sprawd\u017A, czy nie wr\u00F3ci\u0142y usuni\u0119te wpisy.")):t.getAttribute("data-sync-state")==="stale"&&t.removeAttribute("data-sync-state")}}catch{}}),o.addEventListener("vilda:sync-status-changed",function(e){var t=o.getElementById("vildaSyncBtn");if(t){var a=e&&e.detail||{},n=a.state||"idle";if(n==="disabled"){t.classList.remove("is-enabled"),t.removeAttribute("data-sync-state");return}t.classList.add("is-enabled"),n==="error"?(clearTimeout(Be),t.setAttribute("data-sync-state","error")):n==="ok"&&(clearTimeout(Be),t.getAttribute("data-sync-state")!=="stale"&&t.removeAttribute("data-sync-state"))}}),Oe()}var yt="vilda-sync-enabled-v1",ht="vilda-cloud-only-session-v1";function mt(){try{return r.localStorage&&r.localStorage.getItem(yt)==="true"}catch{return!1}}function Te(){try{return!!(r.sessionStorage&&r.sessionStorage.getItem(ht))}catch{return!1}}function gt(){try{return typeof navigator<"u"&&navigator&&navigator.onLine===!1}catch{return!1}}function wt(){var e=mt(),t=Te(),a=t&&gt(),n="chrome-sync-btn";e&&(n+=" is-enabled");var s=' class="'+n+'" id="vildaSyncBtn"';t&&(s+=' data-cloud-only="true"'),a&&(s+=' data-offline="true"');var i,d;return t&&a?(i="Tryb chmurowy + brak internetu. Zapisy nie trafi\u0105 do chmury, a ponowne zalogowanie nie powiedzie si\u0119 dop\xF3ki nie wr\xF3cisz online.",d="Tryb chmurowy \u2014 offline"):t?(i="Tryb chmurowy aktywny \u2014 dane pacjent\xF3w w chmurze. Otw\u00f3rz ustawienia synchronizacji.",d="Tryb chmurowy aktywny"):(i="Synchronizacja mi\u0119dzy urz\u0105dzeniami",d="Status synchronizacji"),s+=' title="'+i+'" aria-label="'+d+'"','    <a href="ustawienia.html#settings-section-sync"'+s+'><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="16 16 12 12 8 16"/><line x1="12" y1="12" x2="12" y2="21"/><path d="M20.39 18.39A5 5 0 0 0 18 9h-1.26A8 8 0 1 0 3 16.3"/></svg>    </a>'}var ze=null,ue="vilda-reminders-count-v1";function fe(){var e=new Date;return e.getFullYear()+"-"+String(e.getMonth()+1).padStart(2,"0")+"-"+String(e.getDate()).padStart(2,"0")}function St(){try{var e=r.sessionStorage&&r.sessionStorage.getItem(ue);if(!e)return null;var t=JSON.parse(e);return!t||typeof t.count!="number"||t.count<0||t.dayKey&&t.dayKey!==fe()||t.count>0&&(!t.userId||t.userId!==RemOwner(r.VildaVault))?null:t}catch{return null}}function ve(e,t){try{if(!r.sessionStorage)return;r.sessionStorage.setItem(ue,JSON.stringify({count:e,state:t,dayKey:fe(),userId:RemOwner(r.VildaVault),updatedAtISO:new Date().toISOString()}))}catch{}}function bt(){var e=St(),t=!1;try{t=typeof H=="function"&&H()}catch{}var a,n,s,i;return t?(a="loading",n=e&&e.count||0,s="",i="Wczytywanie przypomnie\u0144\u2026"):e&&e.count>0?(a=e.state||"today",n=e.count,s=n>9?"9+":String(n),i="Przypomnienia"):(a="empty",n=0,s="",i="Brak przypomnie\u0144"),'    <button type="button" class="chrome-reminders-btn" id="vildaRemindersBtn" data-count="'+n+'" data-state="'+a+'" title="Otw\u00f3rz przypomnienia" aria-label="'+i+'"><span class="chrome-reminders-inner"><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg></span><span class="chrome-reminders-badge" id="vildaRemindersBadge" aria-hidden="true">'+s+"</span>    </button>"}
/* The shell owns the reminder bell, its session count and its expiry timer.
 * App panes receive only the aggregate for the account unlocked in both realms. */
var RemBadgeSequence = 0, RemBadgeReader = null, RemBadgeView = null, RemBadgeSuspended = false;
function RemOwner(vault) {
  return vault?.isUnlocked?.() && vault.getCurrentUser?.()?.userId || null;
}
function RemBadgeParent() {
  try {
    if (r.frameElement?.matches('iframe.app-pane') && r.parent?.VildaShell &&
        typeof r.parent.VildaChrome?.getReminderBadgePresentation === 'function') return r.parent;
  } catch (_) {}
  return null;
}
function RemPresentation(owner) {
  if (!owner || RemBadgeSuspended || !RemBadgeView || RemBadgeView.owner !== owner ||
      RemBadgeView.vault !== r.VildaVault || RemOwner(r.VildaVault) !== owner) return null;
  if (H()) return {state: 'loading', count: 0};
  return {state: RemBadgeView.state, count: RemBadgeView.count};
}
function RemPaint(state, count) {
  var button = o.getElementById('vildaRemindersBtn'), badge = o.getElementById('vildaRemindersBadge');
  if (!button || !badge) return;
  var label = 'Brak przypomnie\u0144', text = '';
  if (state === 'loading') label = 'Wczytywanie przypomnie\u0144\u2026';
  else if (state === 'error') {
    label = 'Nie uda\u0142o si\u0119 wczyta\u0107 przypomnie\u0144. Kliknij, aby spr\u00f3bowa\u0107 ponownie.';
    text = '?';
  } else if (count) {
    label = count + ' ' + Nq(count) + ' do sprawdzenia';
    text = count > 9 ? '9+' : String(count);
  }
  button.hidden = state === 'locked';
  button.setAttribute('data-state', button.hidden ? 'empty' : state);
  button.setAttribute('data-count', String(count));
  button.setAttribute('aria-label', label);
  button.setAttribute('title', 'Otw\u00f3rz przypomnienia');
  badge.textContent = text;
}
function RemMirror() {
  var parent = RemBadgeParent();
  if (!parent || RemBadgeSuspended) return;
  var owner = RemOwner(r.VildaVault);
  if (!owner) { RemPaint('locked', 0); return; }
  var view = parent.VildaChrome.getReminderBadgePresentation(owner);
  if (!view || H()) { RemPaint('loading', 0); return; }
  RemPaint(view.state, view.count);
}
function RemPublish(owner, state, count) {
  RemBadgeView = {owner: owner, vault: r.VildaVault, state: state, count: count};
  RemPaint(state, count);
  if (state !== 'error' && state !== 'loading') ve(count, state === 'locked' ? 'empty' : state);
  if (r.VildaShell) {
    for (var pane of o.querySelectorAll('iframe.app-pane')) {
      var doc = pane.contentDocument;
      if (doc?.defaultView) doc.dispatchEvent(new doc.defaultView.Event('vilda:chrome-reminder-badge'));
    }
  }
}
function RemCancelRead() {
  RemBadgeSequence++;
  clearTimeout(ze);
  if (RemBadgeReader) { RemBadgeReader.dispose(); RemBadgeReader = null; }
}
function E() {
  RemCancelRead();
  if (RemBadgeSuspended) return;
  if (RemBadgeParent()) { RemMirror(); return; }
  ze = setTimeout(function () { kt().catch(function () {}); }, 250);
}
function RemRequestRefresh() {
  var parent = RemBadgeParent();
  if (!parent) { E(); return; }
  var owner = RemOwner(r.VildaVault);
  if (owner && !RemBadgeSuspended && RemOwner(parent.VildaVault) === owner) parent.VildaChrome.refreshRemindersBtn();
  RemMirror();
}
function RemIdentityChanged() {
  RemCancelRead();
  if (RemBadgeSuspended) return;
  if (RemBadgeParent()) { RemMirror(); return; }
  _t([]);
  var owner = RemOwner(r.VildaVault);
  if (!owner) { RemPublish(null, 'locked', 0); return; }
  if (RemBadgeView && RemBadgeView.owner !== owner) ve(0, 'empty');
  RemPublish(owner, 'loading', 0);
  E();
}
async function kt() {
  RemCancelRead();
  if (RemBadgeSuspended) return;
  if (RemBadgeParent()) { RemMirror(); return; }
  if (!o.getElementById('vildaRemindersBtn')) return;
  var vault = r.VildaVault, owner = RemOwner(vault), sequence = RemBadgeSequence;
  if (!owner) { _t([]); RemPublish(null, 'locked', 0); return; }
  if (H()) { RemPublish(owner, 'loading', 0); return; }
  function isCurrent() {
    return sequence === RemBadgeSequence && vault === r.VildaVault && RemOwner(vault) === owner && !H();
  }
  var reader, groups;
  try {
    if (typeof vault.createCalendarReader === 'function') {
      RemBadgeReader = reader = vault.createCalendarReader({isCurrent: isCurrent});
      groups = await reader.listPatientNotesDueByDate();
    } else {
      groups = await vault.listPatientNotesDueByDate();
    }
  } catch (_) {
    if (isCurrent()) {
      var button = o.getElementById('vildaRemindersBtn');
      var previous = !RemBadgeView || RemBadgeView.owner === owner ? Number(button?.getAttribute('data-count')) || 0 : 0;
      RemPublish(owner, 'error', previous);
    }
    return;
  } finally {
    if (reader && RemBadgeReader === reader) { reader.dispose(); RemBadgeReader = null; }
  }
  if (!isCurrent()) return;
  _t(groups);
  var count = 0, overdue = false, day = fe();
  for (var group of groups) {
    var notes = group.notes || [];
    count += notes.length;
    if (!overdue) overdue = notes.some(function (note) { return note.dueDateISO && note.dueDateISO.slice(0, 10) < day; });
  }
  RemPublish(owner, count === 0 ? 'empty' : overdue ? 'overdue' : 'today', count);
}
function Nq(P){if(P===1)return "przypomnienie";var Q=P%10,Z=P%100;return Q>=2&&Q<=4&&(Z<10||Z>=20)?"przypomnienia":"przypomnie\u0144"}function xt(){var e=o.getElementById("vildaRemindersBtn");e&&e.addEventListener("click",function(t){t&&typeof t.preventDefault==="function"&&t.preventDefault();try{if(Ch_homeGabinet("openReminders"))return;RemRequestRefresh();var a=r.VildaAuthUI;a&&typeof a.maybeShowReminders==="function"&&a.maybeShowReminders({force:!0}).catch(function(){})}catch{}})}var Pe=!1,Me=null;function pe(){try{clearTimeout(Me)}catch{}var e=new Date,t=new Date(e.getFullYear(),e.getMonth(),e.getDate()+1,0,0,5,0),a=Math.max(1e3,t.getTime()-e.getTime());Me=setTimeout(function(){E(),pe()},a)}function je(){var e=null;try{var t=r.sessionStorage&&r.sessionStorage.getItem(ue);e=t?JSON.parse(t):null}catch{e=null}(!e||e.dayKey!==fe())&&E()}function Et(){if(!Pe){Pe=!0;if(!RemBadgeParent())pe();try{o.addEventListener("visibilitychange",function(){o.visibilityState==="visible"&&!RemBadgeParent()&&(je(),De(),pe())})}catch{}try{r.addEventListener("pagehide",function(){RemBadgeSuspended=true;RemCancelRead();clearTimeout(Me);_t([])});r.addEventListener("pageshow",function(event){RemBadgeSuspended=false;if(event.persisted){E();if(!RemBadgeParent())pe()}else if(!RemBadgeParent()){je();De()}})}catch{}}}var Ve=null,ne=0,Lt={duty:1,clinic:1,"clinic-nfz":1};function Ct(){var e={type:"note-changed",ts:Date.now(),sender:"reminders-expiry",action:"recount"};try{if(typeof r.BroadcastChannel=="function"){var t=new r.BroadcastChannel("vilda-notes");t.postMessage(e);try{t.close()}catch{}}}catch{}try{r.localStorage&&r.localStorage.setItem("vilda-note-changed-ping-v1",JSON.stringify(e))}catch{}}function _t(e){try{clearTimeout(Ve)}catch{}if(ne=0,!(!e||!e.length)){for(var t=new Date,a=t.getFullYear(),n=t.getMonth(),s=t.getDate(),i=a+"-"+String(n+1).padStart(2,"0")+"-"+String(s).padStart(2,"0"),d=t.getTime(),c=0,u=0;u<e.length;u++)for(var l=e[u].notes||[],v=0;v<l.length;v++){var p=l[v];if(!(!p||!p.dueTime||!Lt[p.category])&&String(p.dueDateISO||"").slice(0,10)===i){var y=String(p.dueTime).split(":"),w=+y[0]*60+ +y[1]+(p.durationMin>0?p.durationMin:0),x=new Date(a,n,s,0,0,0,0);x.setMinutes(w);var k=x.getTime();k>d&&(c===0||k<c)&&(c=k)}}if(c!==0){ne=c;var L=Math.min(6*3600*1e3,Math.max(1e3,c-d+2e3));Ve=setTimeout(function(){E(),Ct()},L)}}}function De(){ne&&Date.now()>=ne&&E()}function At(){var e=!1;function t(){if(e)return!0;var i=r.VildaVault;if(!i)return!1;e=!0,typeof i.onUnlock=="function"&&(i.onUnlock(_),i.onUnlock(R),i.onUnlock(RemIdentityChanged)),typeof i.onLock=="function"&&(i.onLock(function(){D=!0,oe(),_()}),i.onLock(R),i.onLock(RemIdentityChanged)),typeof i.onPatientSaved=="function"&&i.onPatientSaved(C),typeof i.onPatientNoteChanged=="function"&&i.onPatientNoteChanged(RemRequestRefresh),xt(),_(),R(),E();try{ft()}catch{}try{ct()}catch{}return!0}o.addEventListener("vilda:guest-mode-changed",_),o.addEventListener("vilda:sync-merged",RemRequestRefresh);o.addEventListener("vilda:chrome-reminder-badge",RemMirror);try{if(typeof r.BroadcastChannel=="function"){var a=new r.BroadcastChannel("vilda-notes");a.onmessage=function(i){i&&i.data&&i.data.type==="note-changed"&&E()}}}catch{}if(r.addEventListener("storage",function(i){i&&i.key==="vilda-note-changed-ping-v1"&&i.newValue&&E()}),o.addEventListener("vilda:auth-state-settled",function(){D=!0,_()}),o.addEventListener("vilda:auth-loaded",function(){t(),_();try{r.VildaAuthUI&&typeof r.VildaAuthUI.updateProBadge=="function"&&r.VildaAuthUI.updateProBadge()}catch{}}),o.addEventListener("vilda:session-changed",function(){_(),C()}),r.addEventListener("storage",function(i){if(i&&(i.key==="sharedUserData"||i.key==="vildaCurrentPatientId"))try{C()}catch{}}),Et(),!t())var n=0,s=setInterval(function(){(t()||++n>=100)&&clearInterval(s)},100)}function It(){if(!Z){Z=!0;
  // Standalone tools can finish loading the session before plan verification
  // makes the shared name available. They have no patient fields to observe.
  o.addEventListener("vilda:growth-mode-changed",C);
  var e=["name","age","ageMonths","sex","fullName",r.VildaGrowthMode?.free()?"basicGrowthName":"advName"];e.forEach(function(t){var a=o.getElementById(t);a&&(a.addEventListener("input",C),a.addEventListener("change",C))}),C(),setTimeout(C,300),setTimeout(C,1500),typeof r.setInterval=="function"&&r.setInterval(function(){var t=Ae(),a=t?[t.name,t.age,t.ageMonths,t.sex].join("|"):"";a!==X&&C()},1500)}}var M=null;
/* A drawer tooltip uses the same safe viewport as its panel. Geometry stays
   live while it is shown, including rotation with a disabled action focused. */
function Cm_positionTip(tip,trigger,drawer){
  var rect=trigger.getBoundingClientRect(),width=tip.offsetWidth||220,height=tip.offsetHeight||40;
  var left=rect.right+8,top=rect.top+(rect.height-height)/2;
  var minLeft=8,maxRight=r.innerWidth-8,minTop=4,maxBottom=r.innerHeight-4,phone=false;
  try{
    var style=r.getComputedStyle(o.documentElement);
    var safeTop=parseFloat(style.getPropertyValue("--vilda-safe-top"));
    if(isFinite(safeTop)&&safeTop>0)minTop+=safeTop;
    phone=!!(drawer&&o.documentElement.classList.contains("vilda-phone"));
    if(phone){
      var safeLeft=parseFloat(style.getPropertyValue("--vilda-safe-left"));
      var safeRight=parseFloat(style.getPropertyValue("--vilda-safe-right"));
      var safeBottom=parseFloat(style.getPropertyValue("--vilda-safe-bottom"));
      if(isFinite(safeLeft)&&safeLeft>0)minLeft+=safeLeft;
      if(isFinite(safeRight)&&safeRight>0)maxRight-=safeRight;
      if(isFinite(safeBottom)&&safeBottom>0)maxBottom-=safeBottom;
    }
  }catch{}
  if(left+width>maxRight)left=rect.left-width-8;
  if(phone)left=Math.max(minLeft,Math.min(left,maxRight-width));
  if(top<minTop)top=minTop;
  if(top+height>maxBottom)top=maxBottom-height;
  if(phone)top=Math.max(minTop,top);
  tip.style.left=Math.round(left)+"px";
  tip.style.top=Math.round(top)+"px";
}
function F(e,t){
  var menu=Cm_drawer&&Cm_drawer.element.contains(e)?Cm_drawer.element:null;
  if(!menu&&typeof r.showTooltip==="function")try{r.showTooltip(e,t);return}catch{}
  try{
    if(M){
      var previous=M;
      if(typeof previous.__vildaTipCleanup==="function")previous.__vildaTipCleanup();
      previous.classList.remove("vilda-tip--in");
      r.setTimeout(function(){previous.parentNode&&previous.remove()},200);
      M=null;
    }
    var tip=o.createElement("div");
    tip.className="vilda-tip";tip.textContent=t;tip.setAttribute("role","status");tip.setAttribute("aria-live","polite");
    (menu||o.body).appendChild(tip);M=tip;
    var reposition=function(){if(M===tip)Cm_positionTip(tip,e,menu)};
    reposition();
    r.requestAnimationFrame(function(){if(M===tip)tip.classList.add("vilda-tip--in")});
    var dismiss=function(){
      tip.__vildaTipCleanup();
      if(M===tip){
        tip.classList.remove("vilda-tip--in");
        r.setTimeout(function(){tip.parentNode&&tip.remove();if(M===tip)M=null},200);
      }
    };
    tip.__vildaTipCleanup=function(){
      o.removeEventListener("click",dismiss,true);
      if(menu){r.removeEventListener("resize",reposition);menu.removeEventListener("scroll",reposition,true)}
    };
    if(menu){r.addEventListener("resize",reposition);menu.addEventListener("scroll",reposition,true)}
    r.setTimeout(dismiss,3000);
    r.setTimeout(function(){if(M===tip)o.addEventListener("click",dismiss,true)},0);
    return;
  }catch{}
  if(typeof r.alert==="function")r.alert(t);
}
/* P-DOKUMENTY-PACJENTA: one menu action; availability belongs to the documents module.
   The app shell owns forwarding; standalone pages open the same controller directly. */
function Cm_documentsState(){
  var api=r.VildaPatientDocuments;
  if(api&&typeof api.getState==="function")try{return api.getState()}catch{}
  var file=ge();
  return {disabled:true,busy:false,reason:file==="index.html"||file==="docpro.html"?
    "Trwa przygotowywanie dokument\u00f3w pacjenta.":"Dokumenty pacjenta s\u0105 dost\u0119pne na stronie Start i DocPro."};
}
function Cm_documentsRefresh(){
  var button=o.getElementById("patientDocumentsBtnSidebar");
  if(!button)return;
  if(button._cfBound){Qdm(o.querySelector("[data-vilda-chrome-drawer]"));Ch_refreshSaveState();return}
  var state=Cm_documentsState(),disabled=!!(state.disabled||state.busy);
  if(disabled)button.setAttribute("aria-disabled","true");else button.removeAttribute("aria-disabled");
  if(state.busy)button.setAttribute("aria-busy","true");else button.removeAttribute("aria-busy");
  if(disabled&&state.reason){button.setAttribute("data-tip",state.reason);button.setAttribute("title",state.reason)}
  else{button.removeAttribute("data-tip");button.removeAttribute("title")}
  Qdm(o.querySelector("[data-vilda-chrome-drawer]"));
}
function Cm_documentsBind(){
  var button=o.getElementById("patientDocumentsBtnSidebar");
  if(!button||button._vildaDocumentsBound)return;
  button._vildaDocumentsBound=true;
  button.addEventListener("click",function(event){
    event.preventDefault();if(button._cfBound)return;
    Cm_documentsRefresh();
    var opener=button._vildaDocumentsOpener||button,state=Cm_documentsState(),api=r.VildaPatientDocuments;
    if(state.disabled||state.busy||!api||typeof api.open!=="function"){
      F(opener,state.reason||"Dokumenty pacjenta s\u0105 teraz niedost\u0119pne.");return;
    }
    try{Promise.resolve(api.open({opener:opener})).catch(function(){
      F(opener,"Nie uda\u0142o si\u0119 otworzy\u0107 dokument\u00f3w pacjenta. Spr\u00f3buj ponownie.");
    }).finally(Cm_documentsRefresh)}catch{F(opener,"Nie uda\u0142o si\u0119 otworzy\u0107 dokument\u00f3w pacjenta. Spr\u00f3buj ponownie.")}
  });
  o.addEventListener("vilda:patient-documents-state",Cm_documentsRefresh);
  Cm_documentsRefresh();
}
function Cm_saveRestoringTip(){
  return !Cm_hasGabinetAccess()&&r.VildaSession?.isRestoringLogin?.()?"Trwa przywracanie danych pacjenta. Poczekaj chwil\u0119 i zapisz ponownie.":"";
}
function Bt(){var e=o.getElementById("saveDataBtnSidebar");e&&e.addEventListener("click",function(n){if(n.preventDefault(),!e._cfBound){var restoring=Cm_saveRestoringTip();if(restoring){F(e,restoring);return}var s=r.VildaVault,i=!!(s&&typeof s.isUnlocked=="function"&&s.isUnlocked());F(e,Cm_hasGabinetAccess()?"Zapis wizyty jest dost\u0119pny w Gabinecie.":i?"Zapisywanie danych jest dost\u0119pne w formularzu pacjenta.":"Zapisywanie danych jest zarezerwowane dla zalogowanych u\u017Cytkownik\xF3w.")}});/* P-NOTATKI-2 (G20, decyzja wlasciciela D11): custom-fixes.js (bramka notatki) jest wpiety tylko
   na stronach z formularzem pacjenta. Na terminarzu, w ustawieniach czy w modulach wisial tam tekst
   o polach, ktorych na tej stronie nie ma. Pozycja menu zostaje, ale mowi, gdzie z niej skorzystac. */
function Qvn(){var e=r.VildaSession&&r.VildaSession.TOOLTIPS&&r.VildaSession.TOOLTIPS.visitNote||{};return o.getElementById("age")||o.getElementById("ageMonths")?e.noPatient||'Aby doda\u0107 notatk\u0119 do wizyty, najpierw wczytaj pacjenta z listy \u201EPacjenci\u201D lub zapisz nowego pacjenta (\u201EZapisz dane\u201D).':e.notOnThisPage||"Dodawanie notatki do wizyty jest dost\u0119pne na stronie Start i DocPro."}
var t=o.getElementById("addVisitNoteBtnSidebar");if(t&&!t._cfBound)try{t.setAttribute("aria-disabled","true"),t.setAttribute("data-tip",Qvn())}catch{}t&&t.addEventListener("click",function(n){if(n.preventDefault(),!t._cfBound){F(t,t.getAttribute("data-tip")||Qvn())}});var a=o.getElementById("patientsListBtnSidebar");a&&a.addEventListener("click",function(n){if(n.preventDefault(),a._cfBound)return;var s=r.VildaVault;if(!(s&&typeof s.isUnlocked=="function"&&s.isUnlocked())){F(a,"Zaloguj si\u0119, aby przegl\u0105da\u0107 baz\u0119 pacjent\xF3w.");return}function i(){var c=r.VildaAuthUI;if(!c||typeof c.showPatientsList!="function"){F(a,"Modu\u0142 pacjent\xF3w niedost\u0119pny \u2014 od\u015Bwie\u017C stron\u0119.");return}var u=typeof r.applyLoadedData=="function";var patientPick=function(l,v,publication){if(u){if(l)try{r.applyLoadedData(l)}catch{}var p=r.VildaChrome;p&&typeof p.refreshPatientChip=="function"&&p.refreshPatientChip()}else{
  if(!publication||publication.version!==1||typeof publication.afterPublished!=="function"||typeof publication.isCurrent!=="function"){
    F(a,"Od\u015bwie\u017c stron\u0119, aby bezpiecznie wczyta\u0107 pacjenta.");return;
  }
  var activate=async function(closeForNavigation){
  if(!publication.isCurrent())return;
  if(typeof closeForNavigation!=="function"){F(a,"Od\u015bwie\u017c stron\u0119, aby bezpiecznie wczyta\u0107 pacjenta.");return;}
  var transport=r.VildaUiIntents,scope=null,receipt=null;
  try{
    if(!transport||transport.version!==1)throw new Error("Modu\u0142 bezpiecznej nawigacji niedost\u0119pny. Od\u015bwie\u017c stron\u0119.");
    scope=transport.captureCallerScope();
    receipt=await transport.prepare("pending-patient-load",{patientId:String(v||"")},scope);
    if(publication.isCurrent()&&receipt.current()&&closeForNavigation()&&publication.isCurrent()&&receipt.current())r.location.assign("index.html");else receipt.discardExact();
  }catch(error){if(receipt)try{receipt.discardExact()}catch{}if(!scope||scope.isCurrent())F(a,error&&error.message||"Nie uda\u0142o si\u0119 przekaza\u0107 zamiaru. Spr\u00f3buj ponownie.")}
  finally{if(scope)scope.dispose()}
  };
  publication.afterPublished(activate);
}};
if(!u)patientPick.uiIntentPublicationVersion=1;
c.showPatientsList(patientPick)}var d=r.VildaShell;if(d&&typeof d.openPatientsInStart=="function"){d.openPatientsInStart(i);return}i()})}
/* P-NOTATKI-3 (G32): pozycje menu bocznego to <a href="#" role="button">. Enter dziala natywnie
   (aktywacja odnosnika), ale spacja tylko przewija strone - a dla role=button klawiatura i czytnik
   ekranu oczekuja OBU klawiszy. Skladamy wiec spacje w click(), tym samym wzorcem, co chip pacjenta.
   Enter celowo zostaje natywny: dolozony tutaj dalby dwa klikniecia na jedno nacisniecie.
   Drugi brak: powod wylaczenia pozycji bylo widac dopiero PO kliknieciu. Teraz dymek odzywa sie takze
   przy najechaniu i przy fokusie - z tego samego tekstu, co klik, zadnych nowych napisow.
   Dla "Zapisz dane" na stronach bez bramki (custom-fixes.js jest tylko na Start i DocPro) statyczny
   data-tip z menu mowi o polach, ktorych tam nie ma - liczymy wiec ten sam tekst, co handler kliku. */
function Qg32t(k){if(!k)return"";var d=k.id||"";if(!k._cfBound){var restoring=d==="saveDataBtnSidebar"&&Cm_saveRestoringTip();if(restoring)return restoring;if(d==="saveDataBtnSidebar"){var v=r.VildaVault,u=!!(v&&typeof v.isUnlocked=="function"&&v.isUnlocked());return Cm_hasGabinetAccess()?"Zapis wizyty jest dost\u0119pny w Gabinecie.":u?"Zapisywanie danych jest dost\u0119pne w formularzu pacjenta.":"Zapisywanie danych jest zarezerwowane dla zalogowanych u\u017Cytkownik\xF3w."}if(d==="addVisitNoteBtnSidebar")return Qvn()}return k.getAttribute("data-tip")||""}
function Qg32h(k){if(k.getAttribute("aria-disabled")!=="true"&&!k.hasAttribute("disabled"))return;var q=Qg32t(k);q&&F(k,q)}
try{["saveDataBtnSidebar","addVisitNoteBtnSidebar","patientDocumentsBtnSidebar","patientsListBtnSidebar"].forEach(function(id){var k=o.getElementById(id);if(!k||k._g32||k.getAttribute("role")!=="button")return;k._g32=!0;k.addEventListener("keydown",function(n){n.repeat||(n.key!==" "&&n.key!=="Spacebar"||(n.preventDefault(),k.click()))});k.addEventListener("mouseenter",function(){Qg32h(k)});k.addEventListener("focus",function(){Qg32h(k)})})}catch{}/* P-SWIEZE-WCZYTANIE (2026-10-05): zamiar wczytania pacjenta z innej strony (vilda:pendingPatientLoad) wykonujemy dopiero po zakonczeniu DOMContentLoaded. Wczesniej (wolne pobranie app.js, vilda:auth-hidden przed DCL) pacjent trafial do formularza, zanim strona zarejestrowala sluchacze vilda:patient-loaded i zanim inicjalizacja przy DCL odtworzyla identyfikator pacjenta z sessionStorage - formularz pokazywal nowego pacjenta, a identyfikator zostawal po poprzednim. Proby przed DCL nie zuzywaja limitu ponowien. Rejestr: docs/clinical/ALGORITHMS.md, P-SWIEZE-WCZYTANIE. */function Gv_dclDone(){try{var e=r.performance&&typeof r.performance.getEntriesByType=="function"?r.performance.getEntriesByType("navigation")[0]:null;if(e&&typeof e.domContentLoadedEventEnd=="number")return e.domContentLoadedEventEnd>0}catch{}try{return!o||o.readyState==="complete"}catch{return!0}}var re=!1,Gv_initialWait=null,Gv_initialSettledApi=null;
// The cross-page intent is older than this document's startup restoration.
// Finish that producer before capturing the fresh accepted-load operation;
// its ordinary apply-sequence fence must never be waived or recaptured later.
function Gv_finishInitialWait(wait){
  if(Gv_initialWait!==wait)return false;
  Gv_initialWait=null;
  wait.cleanup.forEach(function(remove){try{remove()}catch{}});
  return true;
}
function Gv_discardInitialIntent(wait){
  try{
    if(wait.doc===r.document&&wait.storage===r.sessionStorage&&wait.storage.getItem("vilda:pendingPatientLoad")===wait.intent)
      wait.storage.removeItem("vilda:pendingPatientLoad");
  }catch{}
}
function Gv_initialTabId(){
  try{var persistence=r.VildaPersistence,tab=persistence&&typeof persistence.getTabId==="function"&&persistence.getTabId();if(tab)return String(tab)}catch{}
  try{return r.sessionStorage.getItem("vildaTabIdV1")||""}catch{return""}
}
function Gv_initialVisitCurrent(wait,value){
  if(value===wait.visit)return true;
  // This origin-wide notification can belong to another browser tab. Only a
  // well-formed foreign marker is unrelated; legacy/unknown owners fail closed.
  const notice=r.VildaPersistence?.sessionLoadNotice?.(value);
  return !!(wait.isolated&&notice?.foreign&&notice.tab===wait.tabId);
}
function Gv_initialScopeCurrent(wait){
  try{
    var vault=r.VildaVault,user=vault&&vault.getCurrentUser(),auth=r.VildaAuthUI;
    return wait.doc===r.document&&wait.api===r.VildaDataImportExport&&wait.storage===r.sessionStorage&&vault===wait.vault&&
      vault.isUnlocked()&&user&&user.userId===wait.userId&&r.VildaGuestMode!==true&&
      !(auth&&typeof auth.isGuestMode==="function"&&auth.isGuestMode())&&
      !(auth&&typeof auth.isBootReady==="function"&&!auth.isBootReady())&&
      wait.patient===wait.storage.getItem("vildaCurrentPatientId")&&wait.tabId===Gv_initialTabId()&&
      Gv_initialVisitCurrent(wait,r.localStorage&&r.localStorage.getItem("vilda:sharedLoadSeq"))&&
      (vault.assertSyncOperationSession(wait.key),true);
  }catch{return false}
}
function Gv_waitForInitialSession(api,storage,intent,vault){
  if(!api||typeof api.whenInitialMainSessionRestoreSettled!=="function")return true;
  try{
    var auth=r.VildaAuthUI;
    if(auth&&typeof auth.isBootReady==="function"&&!auth.isBootReady())return false;
    if(Gv_initialSettledApi===api)return true;
    if(Gv_initialWait&&Gv_initialWait.api===api&&Gv_initialWait.intent===intent)return false;
    if(Gv_initialWait)Gv_finishInitialWait(Gv_initialWait);
    var user=vault.getCurrentUser(),key=vault.captureSyncOperationSession();vault.assertSyncOperationSession(key);
    if(!user||!user.userId||r.VildaGuestMode===true||auth&&typeof auth.isGuestMode==="function"&&auth.isGuestMode())return false;
    var wait={api:api,storage:storage,intent:intent,vault:vault,userId:user.userId,key:key,doc:r.document,
      patient:storage.getItem("vildaCurrentPatientId"),tabId:Gv_initialTabId(),isolated:!!r.VildaPersistence?.sessionLoadNotice?.(),
      visit:r.localStorage&&r.localStorage.getItem("vilda:sharedLoadSeq"),cleanup:[]};
    Gv_initialWait=wait;
    function cancel(){if(Gv_finishInitialWait(wait)){Gv_discardInitialIntent(wait);re=true}}
    function listen(target,type,callback){
      if(!target||typeof target.addEventListener!=="function")return;
      target.addEventListener(type,callback,true);
      wait.cleanup.push(function(){target.removeEventListener(type,callback,true)});
    }
    ["vilda:patient-loaded","vilda:json-imported","vilda:load-choice-applied","vilda:state-restored","vilda:user-state-cleared"].forEach(function(type){listen(o,type,cancel)});
    listen(r,"vilda:user-state-cleared",cancel);
    listen(r,"storage",function(event){if(event&&event.key==="vilda:sharedLoadSeq"&&!Gv_initialVisitCurrent(wait,event.newValue))cancel()});
    listen(r,"pagehide",function(){if(Gv_finishInitialWait(wait))re=true});
    ["input","change"].forEach(function(type){listen(o,type,function(event){if(event.isTrusted)cancel()})});
    listen(o,"vilda:puberty-assessment-changed",function(event){if(event.detail&&event.detail.reason==="edit")cancel()});
    Promise.resolve().then(function(){return api.whenInitialMainSessionRestoreSettled()}).then(function(result){
      if(!Gv_finishInitialWait(wait))return;
      if(!result||typeof result.ready!=="boolean"){re=true;return}
      if(!Gv_initialScopeCurrent(wait)){Gv_discardInitialIntent(wait);re=true;return}
      // ready:false still means this older attempt has finished. It grants no
      // load authority; Ot re-reads the current intent and captures a fresh one.
      Gv_initialSettledApi=api;ae();
    },function(){if(Gv_finishInitialWait(wait))re=true});
  }catch{if(Gv_initialWait)Gv_finishInitialWait(Gv_initialWait)}
  return false;
}
var Gv_decrypting=null;
// P-PRO-HISTORY: this page still holds data of another plan. A patient picked on
// another page is loaded only after the question about discarding them.
function Gv_planBlocked(){
  return r.VildaPersistence?.isGrowthSessionBlocked?.()===true&&typeof r.VildaUnsavedGuard?.run==="function";
}
async function Gv_planDiscarded(isCurrent){
  const proceed=await new Promise(function(resolve){
    r.VildaUnsavedGuard.run({reason:"load",onProceed:function(){resolve(true)},onCancel:function(){resolve(false)}});
  });
  if(!proceed)return false;
  if(isCurrent())return true;
  r.alert("Dane odrzucono. Wybierz pacjenta ponownie.");
  return false;
}
function Ot(){
  if(re)return true;if(!Gv_dclDone())return false;
  var e=null;try{e=r.sessionStorage}catch{}if(!e)return re=true,true;
  var raw=null;try{raw=e.getItem("vilda:pendingPatientLoad")}catch{}
  if(!raw)return re=true,true;
  if(typeof r.applyLoadedData!=="function")return false;
  var a=r.VildaVault;if(!a||typeof a.isUnlocked!=="function"||!a.isUnlocked()||typeof a.getPatient!=="function")return false;
  var loadApi=r.VildaDataImportExport;if(!Gv_waitForInitialSession(loadApi,e,raw,a))return false;
  if(Gv_decrypting&&Gv_decrypting.raw===raw)return true;
  var transport=r.VildaUiIntents;if(!transport||transport.version!==1)return false;
  var stage={raw:raw,lease:null,accepted:false,doc:r.document,api:loadApi,apply:r.applyLoadedData};
  Gv_decrypting=stage;
  var scope=transport.captureCallerScope();
  function current(){return Gv_decrypting===stage&&stage.doc===r.document&&stage.api===r.VildaDataImportExport&&stage.apply===r.applyLoadedData&&(stage.accepted||scope.isCurrent())}
  Promise.resolve().then(async function(){
    var lease=await transport.open("pending-patient-load",raw,current);
    if(!current()){if(lease)lease.discardExact();return;}
    if(!lease){re=true;return}
    stage.lease=lease;
    var t=lease.value.patientId;
    var scopedLoad=!!(loadApi&&typeof loadApi.captureAcceptedPatientLoad==="function"),acceptedLoad=scopedLoad?loadApi.captureAcceptedPatientLoad({patientId:t}):null;
    if(scopedLoad&&!acceptedLoad){lease.discardExact();re=true;return}
    if(!lease.consumeExact()){try{lease.discardExact()}catch{}re=true;return}
    // From this point the accepted-load owner replaces the producer UI scope.
    stage.accepted=true;scope.dispose();
    re=!0;return a.getPatient(t).then(async function(n){
      if(!lease.current())return;
      if(acceptedLoad?.prepareMeasurement&&!await acceptedLoad.prepareMeasurement(n))return;
      if(!lease.current()||scopedLoad&&(!loadApi.isAcceptedPatientLoadCurrent(acceptedLoad)||e.getItem("vilda:pendingPatientLoad")!==null))return;var s=n&&Array.isArray(n.snapshots)&&n.snapshots.length?n.snapshots[0]:null;if(!(!s||!s.payload)){var apply=function(value){return r.applyLoadedData(value||s.payload)},publish=function(operationDetail){try{typeof r.CustomEvent=="function"&&o&&o.dispatchEvent(new r.CustomEvent("vilda:patient-loaded",{detail:{patientId:t,savedAtISO:s.savedAtISO||null,snapshotCount:n&&n.snapshotCount||n.snapshots.length||null,name:s.payload&&s.payload.name||null,source:"pick",...operationDetail}}))}catch{}};if(scopedLoad){if(Gv_planBlocked()&&!await Gv_planDiscarded(function(){return lease.current()&&loadApi.isAcceptedPatientLoadCurrent(acceptedLoad)})||!loadApi.runAcceptedPatientLoad(acceptedLoad,s.payload,{apply:apply,publish:publish}))return}else{try{apply()}catch{}publish({})}var i=r.VildaChrome;i&&typeof i.refreshPatientChip=="function"&&i.refreshPatientChip();try{var d=e.getItem("vilda:postLoadScroll");d==="advancedGrowth"&&(e.removeItem("vilda:postLoadScroll"),setTimeout(function(){var c=o.getElementById("toggleAdvancedGrowth"),u=o.getElementById("advancedGrowthSection");if(u){var l="";try{l=u.style&&u.style.display||""}catch{}if((l===""||l==="none")&&c)try{c.click()}catch{}try{u.scrollIntoView({behavior:"smooth",block:"start"})}catch{}}},300))}catch{}}}).catch(function(){});
  }).catch(function(){}).finally(function(){scope.dispose();if(Gv_decrypting===stage)Gv_decrypting=null});
  return true;
}var Ne=0;function ae(){Ot()||(Gv_dclDone()&&Ne++,Ne<48&&r.setTimeout(ae,250))}o&&(o.addEventListener("vilda:auth-hidden",function(){ae()}),o.addEventListener("vilda:auth-boot-settled",function(){ae()}),o.readyState==="loading"?o.addEventListener("DOMContentLoaded",function(){r.setTimeout(ae,200)},{once:!0}):r.setTimeout(ae,200));function Tt(){if(o.documentElement.classList.contains("vilda-embedded")||o.documentElement.classList.contains("vilda-dokument")||o.getElementById("consent-banner"))return;var e=o.createElement("div");e.id="consent-banner",e.className="cookie-banner",e.innerHTML='<p><strong>Vilda Clinic</strong> korzysta z Google Analytics (GA4) do tworzenia anonimowych statystyk odwiedzin. Adres IP jest anonimizowany. Zgoda jest dobrowolna i mo\u017Cesz j\u0105 wycofa\u0107 w dowolnym momencie w <a href="ustawienia.html">Ustawieniach</a>. Wi\u0119cej informacji w <a href="polityka-prywatnosci.html">Polityce prywatno\u015Bci</a>.</p><div class="cookie-buttons"><button id="consent-accept">Akceptuj\u0119 analityk\u0119</button><button id="consent-decline">Nie zgadzam si\u0119</button></div>',o.body.appendChild(e);function t(){try{var c=r.VildaPersistence;return c&&typeof c.readPreferenceRaw=="function"?c.readPreferenceRaw("ANALYTICS_CONSENT",null):null}catch{return null}}function a(c){try{var u=r.VildaPersistence;u&&typeof u.writePreferenceRaw=="function"&&u.writePreferenceRaw("ANALYTICS_CONSENT",c,{force:!0})}catch{}}function n(){r.dataLayer=r.dataLayer||[];function c(){r.dataLayer.push(arguments)}c("consent","update",{analytics_storage:"granted"});var u=o.createElement("script");u.src="https://www.googletagmanager.com/gtag/js?id=G-EZZTNV8W07",u.async=!0,o.head.appendChild(u),c("js",new Date);var l=!!o.getElementById("appPanes");if(c("config","G-EZZTNV8W07",l?{anonymize_ip:!0,send_page_view:!1}:{anonymize_ip:!0}),l)try{r.__vildaGaReady=!0,r.dispatchEvent(new CustomEvent("vilda:ga-ready"))}catch{}}function s(){r.dataLayer=r.dataLayer||[];function c(){r.dataLayer.push(arguments)}c("consent","update",{analytics_storage:"denied"})}function i(c){function u(){var l=r.requestIdleCallback||function(v){return setTimeout(v,1)};try{l(c,{timeout:3e3})}catch{setTimeout(c,1)}}o.readyState==="complete"?u():r.addEventListener("load",u,{once:!0})}var d=t();d?d==="granted"?i(n):s():e.style.display="block",o.getElementById("consent-accept").addEventListener("click",function(){a("granted"),e.style.display="none",n()}),o.getElementById("consent-decline").addEventListener("click",function(){a("denied"),e.style.display="none",s()})}var qe={"index.html":"start","terminarz.html":"terminarz","przelicznik-jednostek.html":"lab","kalkulator-klirens.html":"klirens","docpro.html":"docpro"};function zt(){try{return r.localStorage.getItem("vilda-spa-shell-v1")!=="off"}catch{return!0}}function Ue(e){var t=String(e||"").replace(/[?#].*$/,"").replace(/^.*\//,"");return Object.prototype.hasOwnProperty.call(qe,t)?qe[t]:null}function Pt(e){try{
  if(o.getElementById("appPanes"))return;
  var t=e.target,a=t&&t.closest?t.closest("a[href]"):null;
  if(!a||!Cm_plainClick(e,a))return;
  var drawer=a.closest("[data-vilda-chrome-drawer]"),n=a.getAttribute("href")||"";
  if(n==="index.html"&&a.closest(".sidebar-nav, .chrome-drawer-nav")&&Ch_homeGabinet("showStart")){
    e.preventDefault();e.stopPropagation();if(drawer)Cm_closeDrawer({reason:"navigation"});return;
  }
  if(o.documentElement.classList.contains("vilda-embedded")){
    if(!n||/^(#|javascript:|mailto:|tel:|https?:\/\/)/i.test(n)||!/\.html(\?|#|$)/i.test(n))return;
    try{var s=new r.URL(n,o.location.href);if(s.hash&&s.pathname===o.location.pathname)return}catch{}
    var host=Cm_shell();if(!host)return;
    var d=typeof host.shell.keyForHref==="function"?host.shell.keyForHref(n):Ue(n);
    e.preventDefault();e.stopPropagation();
    var opened=drawer?Cm_closeDrawer({reason:"navigation"}):false;
    if(d){var same=false;try{same=String(host.win.location.hash||"")==="#/"+d}catch{}
      host.shell.navigate(d,!same,n,null,{focusPane:!!opened});
    }else try{r.top.location.href=n}catch{r.location.href=n}
    return;
  }
  if(n==="docpro.html"&&r.VildaHomeGabinet?.openStandaloneVisitInDocpro?.()){
    e.preventDefault();e.stopPropagation();if(drawer)Cm_closeDrawer({reason:"navigation"});return;
  }
  var u=a.closest(".sidebar-nav, .chrome-drawer-nav, .chrome-menu-footer");if(!u)return;
  var l=Ue(n);if(!l)return;
  if(drawer)Cm_closeDrawer({reason:"navigation"});
  if(!zt())return;
  /* P-POWLOKA-DOMYSLNA: Start follows this device's main-page choice (Settings) or this tab's (?standalone=1). With 'off'
     the link opens index.html itself, whose own script then keeps the standalone page. Other routes keep the handoff. */
  if(l==="start"){var Sd_off=false;try{Sd_off=r.localStorage.getItem("vilda-start-shell-v1")==="off"||r.sessionStorage.getItem("vilda-start-shell-v1")==="off"}catch{}if(Sd_off)return}
  e.preventDefault();r.location.href="app.html#/"+l;
}catch{}}
function Mt(){try{o.addEventListener("click",Pt,!0)}catch{}}
/* Full patient clear is one synchronous operation inside the current shell.
   A copied session may share its tabId with an independent window, so neither
   tabId nor a cross-window message authorizes clearing a working form. */
function jt(){
  if(!o.documentElement.classList.contains("vilda-embedded")||r.parent===r)return;
  var pending=new WeakMap();
  function sameOwner(owner,win){
    // In a guest shell the laboratory converter never loads the auth stack.
    if(owner.guest&&!win.VildaVault&&!win.VildaAuthUI)return true;
    var current=Cm_clearOwner(win);
    return current&&current.guest===owner.guest&&current.userId===owner.userId&&current.unlocked===owner.unlocked;
  }
  // A deleted chart leaves its former PID in the original panel and
  // no PID in a panel opened later. Never infer ownership from a null PID.
  // Both panels must identify the same unbound patient and the same visit.
  function unboundVisit(win){
    const form=win.VildaSaveStatusIndicator?.getUnboundForm?.("new_patient");
    if(!form)return null;
    const visit=win.lastLoadedData?.visit;
    return {patientId:form.patientId,visitId:visit?.patientId===form.patientId?visit?.visitId:null};
  }
  function samePanel(win,button,patient,unbound){
    const panel=win.VildaPanelPacjent;
    if(panel?.nieaktualny())return false;
    const owner=panel?.wlasciciel();
    if(button.id==="labClearBtn")return !panel||owner===patient;
    if(!unbound)return (!panel||owner===patient)&&(patient!==null||!unboundVisit(win));
    const target=unboundVisit(win);
    return (owner===null||owner===unbound.patientId)&&
      target?.patientId===unbound.patientId&&target.visitId===unbound.visitId;
  }
  // Inspect ownership before the native button removes the patient ID.
  // A stale sibling must stay stale so that showing it still triggers a reload.
  r.addEventListener("click",function(event){
    pending.delete(event);
    var button=event.target?.closest?.("#clearAllDataBtn, #clearBtn");
    if(!button||button.id==="clearBtn"&&event.clcrClearPatient!==true)return;
    try{
      var shell=r.parent.VildaShell,ticket=shell?.captureSessionWriter?.(r);
      if(!ticket||r.VildaPanelPacjent?.nieaktualny())return;
      var owner=Cm_clearOwner(r),patient=r.VildaPanelPacjent?.wlasciciel(),targets=[];
      if(!owner||!sameOwner(owner,r.parent))return;
      const unbound=unboundVisit(r);
      if(unbound&&(typeof unbound.patientId!=="string"||!unbound.patientId.trim()||
          typeof unbound.visitId!=="string"||!unbound.visitId.trim()||
          patient!==null&&patient!==unbound.patientId))return;
      for(var frame of r.parent.document.querySelectorAll("#appPanes > iframe.app-pane[hidden]")){
        var win=frame.contentWindow,doc=frame.contentDocument;
        if(!doc||!win||win===r||win.document!==doc||!doc.documentElement?.classList.contains("vilda-embedded"))continue;
        var clear=doc.getElementById("clearAllDataBtn")||doc.getElementById("clearBtn")||doc.getElementById("labClearBtn");
        if(!clear||!sameOwner(owner,win))continue;
        if(!samePanel(win,clear,patient,unbound))continue;
        targets.push({frame:frame,win:win,doc:doc,button:clear});
      }
      pending.set(event,{shell:shell,ticket:ticket,owner:owner,patient:patient,unbound:unbound,targets:targets});
    }catch{}
  },true);
  // A cancelled or guarded click never reaches the bubble listener. A replay
  // after confirmation captures its own fresh set of documents and owners.
  o.addEventListener("click",function(event){
    var request=pending.get(event);
    if(!request)return;
    pending.delete(event);
    for(var target of request.targets){
      try{
        if(r.parent.VildaShell!==request.shell||!request.shell.isSessionWriterCurrent(request.ticket,r)||
           !sameOwner(request.owner,r)||!sameOwner(request.owner,r.parent)||r.sessionStorage.getItem("vildaCurrentPatientId"))return;
        if(!target.frame.hidden||!target.frame.isConnected||target.frame.contentDocument!==target.doc||
           !target.button.isConnected||!sameOwner(request.owner,target.win))continue;
        if(!samePanel(target.win,target.button,request.patient,request.unbound))continue;
        if(target.button.id==="labClearBtn"){
          var persistence=target.win.VildaPersistence;
          if(persistence?.dispatchUserStateCleared)persistence.dispatchUserStateCleared({source:"shell.clear-all"});
          else target.win.dispatchEvent(new target.win.CustomEvent("vilda:user-state-cleared",{detail:{source:"shell.clear-all"}}));
        }else Cm_clearPatientClick(target.button);
      }catch{}
    }
  });
}
function ye(){if(!Y){Y=!0,Qe();try{var e=o.getElementById("vildaProBadge");e&&typeof MutationObserver=="function"&&new MutationObserver(function(){var t=e.getAttribute("data-pro-state"),a=e.style&&e.style.display!=="none";Q({pro:a&&(t==="active"||t==="upgrade")?t:null})}).observe(e,{attributes:!0,attributeFilter:["data-pro-state","style"]})}catch{}o.addEventListener("vilda:user-state-cleared",oe),Ze(),Bt(),Cm_documentsBind(),At(),It(),_(),C(),pt(),B(),We(),Tt(),me(),Mt(),jt()}}var N={EDGE_PX:28,MIN_RATIO:2,MAX_MS:600,MIN_FRAC:.12,MIN_PX:64};function Re(){for(var e=null,t=0;t<b.length;t++)if(b[t]&&b[t].title==="Narz\u0119dzia"){e=b[t].items;break}var a=[];if(e)for(var n=0;n<e.length;n++)e[n]&&e[n].href&&a.push(e[n].href);return a}function He(e){if(!e)return null;var t=e.dx,a=e.dy,n=e.dt,s=e.startX,i=e.viewportW||0;if(typeof t!="number"||typeof a!="number"||typeof n!="number"||!isFinite(t)||!isFinite(a)||!isFinite(n)||n>N.MAX_MS||s<N.EDGE_PX||s>i-N.EDGE_PX)return null;var d=Math.abs(t),c=Math.abs(a),u=Math.max(N.MIN_PX,i*N.MIN_FRAC);return d<u||d<c*N.MIN_RATIO?null:t<0?"next":"prev"}function Vt(e){for(var t=e,a=0;t&&t.nodeType===1&&a<40;){var n=(t.tagName||"").toLowerCase();if(n==="input"||n==="select"||n==="textarea"||n==="button"||n==="a"||n==="canvas"||n==="svg"||n==="video"||n==="iframe")return!0;try{if(t.getAttribute&&(t.getAttribute("role")==="slider"||t.getAttribute("contenteditable")==="true"||t.hasAttribute("data-no-swipe")))return!0}catch{}try{if(t.scrollWidth-t.clientWidth>4&&r.getComputedStyle){var s=r.getComputedStyle(t).overflowX||"";if(s==="auto"||s==="scroll")return!0}}catch{}t=t.parentNode,a++}return!1}function he(){try{var e=o.documentElement,t=o.body;if(e&&e.classList&&e.classList.contains("vilda-auth-locked")||t&&t.classList&&t.classList.contains("chrome-drawer-open"))return!0;var a=o.getElementById("vilda-auth-ui-root");if(a){var n="";try{n=a.style&&a.style.display||""}catch{}if(!n&&r.getComputedStyle)try{n=r.getComputedStyle(a).display||""}catch{}if(n&&n!=="none")return!0}if(o.querySelector('.vilda-logout-overlay, .ww-onboarding-overlay.is-open, [aria-modal="true"]'))return!0}catch{}return!1}function Dt(e){var t=Re();if(t.length){var a=ge(),n=t.indexOf(a);if(!(n<0)){var s=e==="next"?t[n+1]:t[n-1];if(!(!s||s===a)){try{r.sessionStorage&&r.sessionStorage.setItem(V,JSON.stringify({d:e==="next"?"forward":"back",t:Date.now()}))}catch{}try{r.VildaSession?.noteAppNavigation?.();r.location.assign(s)}catch{}}}}}function me(){if(me._bound)return;me._bound=!0;var e=0,t=0,a=0,n=!1;function s(d,c,u){if(Vt(u)||he()){n=!1;return}e=d,t=c,a=Date.now(),n=!0}function i(d,c){if(n){n=!1;var u=He({dx:d-e,dy:c-t,dt:Date.now()-a,startX:e,viewportW:r.innerWidth||o.documentElement&&o.documentElement.clientWidth||0});u&&Dt(u)}}r.PointerEvent?(o.addEventListener("pointerdown",function(d){if(d.pointerType!=="touch"||d.isPrimary===!1){n=!1;return}s(d.clientX,d.clientY,d.target)},{passive:!0}),o.addEventListener("pointerup",function(d){d.pointerType==="touch"&&i(d.clientX,d.clientY)},{passive:!0}),o.addEventListener("pointercancel",function(){n=!1},{passive:!0})):(o.addEventListener("touchstart",function(d){if(!d.touches||d.touches.length!==1){n=!1;return}var c=d.touches[0];s(c.clientX,c.clientY,d.target)},{passive:!0}),o.addEventListener("touchend",function(d){if(n){var c=d.changedTouches&&d.changedTouches[0]||null;if(!c){n=!1;return}i(c.clientX,c.clientY)}},{passive:!0}),o.addEventListener("touchcancel",function(){n=!1},{passive:!0}))}function Nt(){o.readyState==="loading"?o.addEventListener("DOMContentLoaded",ye):ye()}r.VildaChrome={__vildaChrome:!0,VERSION:q,init:ye,refreshUserChip:_,refreshPatientChip:C,refreshPatientDocumentsAction:Cm_documentsRefresh,refreshMenuActions:Cm_refreshMenuActions,requestPatientClose:Cm_requestPatientClose,editors:Cm_editors,refreshSyncBtn:Oe,refreshRemindersBtn:RemRequestRefresh,getReminderBadgePresentation:RemPresentation,highlightActiveLink:function(){se()},isPlainNavigationClick:Cm_plainClick,closeDrawer:Cm_closeDrawer,showTip:F,MENU:b,decideSwipe:He,swipeOrder:Re,getCloudOnlySyncPhase:lt,isCloudOnlySyncInProgress:H,waitForCloudOnlySync:ut,showCloudOnlySyncOverlay:function(){var e=o.getElementById("vildaCloudOnlyLoading");e&&typeof e._showLoading=="function"&&e._showLoading()},hideCloudOnlySyncOverlay:function(){var e=o.getElementById("vildaCloudOnlyLoading");e&&typeof e._hide=="function"&&e._hide()}},Nt()})(typeof window<"u"?window:null),(function(r){"use strict";r.vildaScrollTo=function(q,b,W){if(q){var o=typeof W=="number"?W:100,V=b&&b.behavior?b.behavior:"smooth",U=b&&b.block?b.block:"start";setTimeout(function(){try{if(r.innerWidth>=992&&U==="start"){var z=document.querySelector("header"),G=z?z.getBoundingClientRect().height:64,Y=12,K=q.getBoundingClientRect(),Z=Math.round(K.top+r.pageYOffset-G-Y);r.scrollTo({top:Z,behavior:V})}else q.scrollIntoView({behavior:V,block:U})}catch{}},o)}}})(typeof window<"u"?window:{});

/* P-HEADER-GEOMETRY: layout reads the rendered active form, independently of
 * the save-state owner. It never changes form values, vault data or routes. */
(function (win) {
  "use strict";
  var doc=win&&win.document;
  if(!doc||win.VildaHeaderLayout||typeof win.requestAnimationFrame!=="function")return;
  var scheduled=0,sourceDoc=null,sourceFrame=null,sourceAuthRoot=null,sourceCleanup=[],trackedFrames=[],targets=[],sizeObserver=null,footerRail=null;
  function embedded(){return doc.documentElement.classList.contains("vilda-embedded")||doc.documentElement.classList.contains("vilda-shell-embedded")}
  function compact(){return win.innerWidth<992||doc.documentElement.classList.contains("vilda-phone")}
  // Use the outer viewport for embedded pages. A desktop pane can be narrower
  // than a tablet, and a landscape phone can be wider than either one.
  function trailDevice(){return win.innerWidth>540&&!doc.documentElement.classList.contains("vilda-phone")}
  var trailPages={
    'index.html':'Start','docpro.html':'DocPro','terminarz.html':'Terminarz','notatki.html':'Notatnik',
    'przelicznik-jednostek.html':'Jednostki laboratoryjne','kalkulator-klirens.html':'Klirens',
    'kalkulator-gh.html':'Dawka GH / IGF-1','homa-ir.html':'HOMA-IR','steroidy.html':'Steroidy','ustawienia.html':'Ustawienia',
    'materialy-edukacyjne.html':'Wiedza','cukrzyca.html':'Cukrzyca','instrukcja.html':'Instrukcja',
    'kontakt.html':'Kontakt','o-aplikacji.html':'O aplikacji','subskrypcja.html':'Vilda PRO',
    'regulamin.html':'Regulamin','polityka-prywatnosci.html':'Polityka prywatno\u015bci'
  };
  function trailIcon(owner,home){
    var svg=owner.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
    var path=owner.createElementNS(svg.namespaceURI,'path');
    path.setAttribute('d',home?'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z':'m9 5 7 7-7 7');
    svg.appendChild(path);return svg;
  }
  function createTrail(owner,segments){
    var nav=owner.createElement('nav');nav.className='chrome-workspace-trail';
    nav.setAttribute('aria-label','\u015acie\u017cka nawigacji');
    segments.forEach(function(segment,index){
      if(index)nav.appendChild(trailIcon(owner,false));
      var current=index===segments.length-1;
      var item=owner.createElement(current?'span':segment.href?'a':'button');
      if(current){item.setAttribute('aria-current','page');item.textContent=segment.label}
      else{
        if(segment.href)item.setAttribute('href',segment.href);else item.type='button';
        if(segment.activate)item.addEventListener('click',function(event){
          if(segment.href&&(event.defaultPrevented||event.button!==0||event.ctrlKey||event.altKey||event.shiftKey||event.metaKey))return;
          event.preventDefault();segment.activate();
        });
        if(!index)item.appendChild(trailIcon(owner,true));
        var label=owner.createElement('span');label.textContent=segment.label;item.appendChild(label);
      }
      nav.appendChild(item);
    });
    return nav;
  }
  win.VildaWorkspaceTrail={create:createTrail};
  var pageTrail=null,trailSpacer=null,trailPage='',trailDestination=null;
  var trailHistoryKey='vilda-ui-trail-entries';
  function rememberTrailLink(event){
    trailDestination=null;
    if(!pageTrail||win.VildaShell||event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    var link=event.target.closest&&event.target.closest('a[href]');
    if(link&&pageTrail.contains(link)&&(!link.target||link.target==='_self'))trailDestination=link.href;
  }
  function leaveTrailDocument(event){
    var destination=trailDestination;
    trailDestination=null;
    var next=event.activation,transition=event.viewTransition;
    var viaTrail=!!destination&&next?.navigationType==='push'&&next.entry?.url===destination;
    var revisiting=matchTrailHistory(next,false,viaTrail);
    if(!transition||(!viaTrail&&!revisiting))return;
    // Do not carry the outgoing document's snapshot over the new workspace.
    // Chromium can otherwise display the previous film even after the address
    // and DOM change. The actual link and its browser history stay native.
    transition.ready.catch(function(){}); // An explicitly skipped snapshot rejects ready.
    transition.skipTransition();
  }
  // The destination receives its final history key only after committing.
  // An unfinished pair contains just the source. Only the matching arrival
  // can complete it, and any other departure discards it.
  function matchTrailHistory(activation,arriving,viaTrail){
    if(!win.navigation||win.top!==win||!activation)return false;
    var from=activation.from?.key;
    var to=activation.entry?.key;
    try{
      var pairs=JSON.parse(win.sessionStorage.getItem(trailHistoryKey));
      if(!Array.isArray(pairs))pairs=[];
      var pending=pairs[pairs.length-1],changed=false;
      if(Array.isArray(pending)&&pending.length===1){
        pairs.pop();changed=true;
        if(arriving&&pending[0]===from&&to&&from!==to&&to===win.navigation.currentEntry?.key&&activation.navigationType==='push'){
          pairs.push([from,to]);
        }
      }
      if(viaTrail&&from&&to){
        pairs.push([from]);changed=true;
      }
      if(changed){
        if(pairs.length)win.sessionStorage.setItem(trailHistoryKey,JSON.stringify(pairs.slice(-8)));
        else win.sessionStorage.removeItem(trailHistoryKey);
      }
      return !arriving&&activation.navigationType==='traverse'&&!!from&&!!to&&pairs.some(function(pair){
        return Array.isArray(pair)&&((pair[0]===from&&pair[1]===to)||(pair[1]===from&&pair[0]===to));
      });
    }catch{return false}
  }
  function enterTrailDocument(){
    matchTrailHistory(win.navigation?.activation,true,false);
    refreshNow();
  }
  function workspaceTrailPage(owner){
    var url=owner.defaultView.location;
    if(!url||!url.pathname||url.protocol==='about:')return null;
    var file=url.pathname.split('/').pop()||'index.html';
    if(Object.hasOwn(trailPages,file))return {file:file,label:trailPages[file],education:file==='cukrzyca.html'};
    var original=owner.querySelector('.edu-watch-page .breadcrumbs');
    var caption=original&&original.querySelector(':scope > span:last-child');
    return caption?{file:file,label:caption.textContent.trim(),education:true,diabetes:!!original.querySelector('a[href="cukrzyca.html"]')}:null;
  }
  var workspaceLayers=[],layerChanges=null;
  function workspaceModal(owner){
    // These older DocPro and Notatnik panels are modal even though their
    // markup predates <dialog>. Some are mounted outside the main content.
    var selector='dialog, [aria-modal="true"], .vilda-auth-root, .ww-onboarding-overlay, #professionalOverlay, #rememberPwzOverlay, #zscoreLoadingOverlay, #noteEditorOverlay';
    var windows=owner===doc?[doc]:[doc,owner];
    var layers=windows.flatMap(function(scope){return Array.from(scope.querySelectorAll(selector))});
    if(typeof win.MutationObserver==='function'&&(layers.length!==workspaceLayers.length||layers.some(function(node,i){return node!==workspaceLayers[i]}))){
      if(!layerChanges)layerChanges=new win.MutationObserver(schedule);
      layerChanges.disconnect();workspaceLayers=layers;
      layers.forEach(function(node){layerChanges.observe(node,{attributes:true,attributeFilter:['class','hidden','open','style','aria-hidden','aria-modal']})});
    }
    return windows.some(function(scope){return scope.body.classList.contains('chrome-drawer-open')})||layers.some(function(node){
      if(node.tagName==='DIALOG'&&!node.open)return false;
      if(node.classList.contains('ww-onboarding-overlay')&&!node.classList.contains('is-open'))return false;
      return !!rect(node)&&node.ownerDocument.defaultView.getComputedStyle(node).visibility!=='hidden';
    });
  }
  function renderWorkspaceTrail(page){
    if(pageTrail&&trailPage===page.file)return;
    var path=[],shell=win.VildaShell;
    if(page.file!=='index.html')path.push({label:'Start',href:'index.html',activate:shell?function(){shell.openStart({focusPane:true})}:null});
    if(page.education)path.push({label:'Wiedza',href:'materialy-edukacyjne.html',activate:shell?function(){shell.navigate('edu',true,'materialy-edukacyjne.html',null,{focusPane:true})}:null});
    if(page.diabetes)path.push({label:'Cukrzyca',href:'cukrzyca.html',activate:shell?function(){shell.navigate('cukrzyca',true,'cukrzyca.html',null,{focusPane:true})}:null});
    path.push({label:page.label});
    var next=createTrail(doc,path);next.id='vildaWorkspaceTrail';
    if(pageTrail)pageTrail.replaceWith(next);else doc.body.appendChild(next);
    pageTrail=next;trailPage=page.file;
  }
  function updateWorkspaceTrail(owner,frame,pinned,headerHeight){
    var device=trailDevice();
    var documents=owner===doc?[doc]:[doc,owner];
    documents.forEach(function(scope){
      marker(scope.documentElement,'vilda-workspace-trail-device',device);
      marker(scope.documentElement,'vilda-workspace-trail-wide',device&&!compact());
      property('--chrome-trail-header',pixels(headerHeight),scope);
    });
    marker(owner.documentElement,'vilda-workspace-trail-covered',device&&owner!==doc&&doc.documentElement.classList.contains('vilda-patient-database-open'));
    if(frame&&owner!==doc){
      var frameBox=frame.getBoundingClientRect();
      property('--chrome-trail-pane-x',pixels(frameBox.left),owner);
      property('--chrome-trail-pane-y',pixels(frameBox.top),owner);
    }
    // The embedded patient directory supplies its own fixed breadcrumb. A
    // spacer left by the previous tool would put that link above its iframe.
    var directoryTrail=frame&&owner.documentElement.classList.contains('vilda-patient-database-open');
    var page=device&&!pinned&&!directoryTrail&&workspaceTrailPage(owner);
    var content=page&&(frame?doc.querySelector('.app-shell-main'):doc.querySelector('body > .desktop-layout > .main-content'));
    marker(owner.documentElement,'vilda-workspace-trail-replaced',!!content);
    if(!content){
      if(pageTrail)pageTrail.hidden=true;
      if(layerChanges&&workspaceLayers.length){layerChanges.disconnect();workspaceLayers=[]}
      marker(doc.documentElement,'vilda-workspace-trail-reserved',false);
      return;
    }
    renderWorkspaceTrail(page);
    var blocked=workspaceModal(owner);
    // Keep the page at its scroll position when a dialog takes over. Its own
    // title and close control remain the active navigation until it closes.
    pageTrail.hidden=blocked;
    if(blocked)return;
    marker(doc.documentElement,'vilda-workspace-trail-reserved',true);
    var decor=rect(doc.querySelector('body > .desktop-layout > .decor-sidebar'));
    property('--chrome-trail-right',pixels(decor&&decor.left>win.innerWidth/2?win.innerWidth-decor.left+12:12));
    var anchor=content;
    if(!frame){
      if(!trailSpacer){trailSpacer=doc.createElement('div');trailSpacer.className='chrome-workspace-trail-space';trailSpacer.setAttribute('aria-hidden','true')}
      if(trailSpacer.parentNode!==content)content.prepend(trailSpacer);
      anchor=trailSpacer;
    }
    var trailBottom=pageTrail.getBoundingClientRect().bottom;
    var anchorTop=anchor.getBoundingClientRect().top+(win.scrollY||0);
    // DocPro and Klirens already provide their own 12px clearance inside a
    // hosted pane. On a standalone page the spacer sits inside that gutter.
    var gap=frame&&formDocument(owner)?0:12;
    property('--chrome-trail-occupied',pixels(trailBottom+12));
    property('--chrome-trail-reserve',pixels(Math.max(0,trailBottom+gap-anchorTop)));
  }
  function formDocument(owner){
    var location=owner&&owner.defaultView&&owner.defaultView.location;
    var pathname=location&&location.pathname||"",file=pathname.slice(pathname.lastIndexOf("/")+1);
    return file==="index.html"||file==="docpro.html"||file==="kalkulator-klirens.html"||!file&&!!pathname;
  }
  function formHost(owner,frame){
    if(formDocument(owner))return true;
    var sourceLocation=owner&&owner.defaultView&&owner.defaultView.location;
    if(frame&&owner!==doc&&sourceLocation&&sourceLocation.pathname&&sourceLocation.pathname!=="blank")return false;
    var location=win.location||{};
    return /(?:^|\/)app\.html$/.test(location.pathname||"")&&(!location.hash||/^#\/(?:start|docpro|klirens)(?:[/?]|$)/.test(location.hash));
  }
  function schedule(){if(!scheduled)scheduled=win.requestAnimationFrame(update)}
  function refreshNow(){
    if(scheduled&&typeof win.cancelAnimationFrame==="function")win.cancelAnimationFrame(scheduled);
    update();
  }
  function pageRevealed(event){
    // A cross-document view transition can suppress the initially scheduled
    // frame, particularly when reduced motion cancels the transition.
    refreshNow();
    var finished=event.viewTransition&&event.viewTransition.finished;
    if(finished)finished.then(refreshNow,refreshNow);
  }
  function property(name,value,owner){var html=(owner||doc).documentElement;if(html.style.getPropertyValue(name)!==value)html.style.setProperty(name,value)}
  function marker(html,name,enabled){if(html.classList.contains(name)!==enabled)html.classList.toggle(name,enabled)}
  function pixels(value){return (Math.round(value*100)/100)+"px"}
  function headerLayoutHeight(header,box){
    var style=win.getComputedStyle&&win.getComputedStyle(header),top=header.offsetTop||0;
    // A sticky header's offsetTop follows scroll; its inset is the stable
    // layout edge, as in the pinned menu's Cm_sidebarPosition measurement.
    if(style&&(style.position==="sticky"||style.position==="fixed"))top=Math.max(0,parseFloat(style.top)||0);
    return Math.max(0,top+box.height);
  }
  function rect(element){
    if(!element||!element.getBoundingClientRect||!element.getClientRects().length)return null;
    var box=element.getBoundingClientRect();return box.width>0&&box.height>0?box:null;
  }
  function firstVisible(owner,selectors){
    for(var index=0;index<selectors.length;index++){
      var node=owner.querySelector(selectors[index]);if(rect(node))return node;
    }
    return null;
  }
  function visibleBlocks(parent){
    return Array.prototype.filter.call(parent&&parent.children||[],function(node){
      return !/^(?:SCRIPT|STYLE|LINK)$/.test(node.tagName||"")&&!!rect(node);
    });
  }
  function fitForm(owner){
    var form=owner.getElementById("calcForm"),columns=visibleBlocks(form);
    // Results below the first row must not shrink it under an active pointer.
    // Extra rows inside the form (such as comparison) keep their natural flow.
    var fit=columns.length>=1&&columns.length<=2&&columns.every(function(node){return node.id==="userSection"||node.id==="doctorSection"});
    marker(owner.documentElement,"vilda-form-fit-viewport",fit);
    marker(owner.documentElement,"vilda-form-only-patient",fit&&columns.length===1&&columns[0].id==="userSection");
  }
  function listen(target,type,handler,options,cleanup){
    if(!target||!target.addEventListener)return;
    target.addEventListener(type,handler,options);
    if(cleanup)cleanup.push(function(){target.removeEventListener(type,handler,options)});
  }
  function scrollToGabinetStart(owner){
    var view=owner.defaultView;
    var trail=firstVisible(owner,["#gbWorkspaceHeader .gb-breadcrumb button:not([hidden])"]);
    if(trail)trail.focus({preventScroll:true});
    view.scrollTo({top:0,behavior:view.matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
  }
  function observeSource(owner,frame,authRoot){
    if(sourceDoc===owner&&sourceFrame===frame&&sourceAuthRoot===authRoot)return;
    sourceCleanup.forEach(function(remove){try{remove()}catch{}});sourceCleanup=[];
    sourceDoc=owner;sourceFrame=frame;sourceAuthRoot=authRoot;
    listen(owner.defaultView,"scroll",schedule,{passive:true},sourceCleanup);
    listen(owner.defaultView,"resize",schedule,null,sourceCleanup);
    listen(owner,"vilda:phone-layout-changed",schedule,null,sourceCleanup);
    listen(owner.querySelector("[data-vilda-footer-scroll-top]"),"click",function(){scrollToGabinetStart(owner)},null,sourceCleanup);
    if(typeof win.MutationObserver==="function"){
      var changes=new win.MutationObserver(schedule);
      var content=owner.querySelector(".main-content")||owner.body;
      if(content)changes.observe(content,{subtree:true,childList:true,attributes:true,attributeFilter:["hidden","open","class","style","data-vhome-screen"]});
      if(owner.documentElement)changes.observe(owner.documentElement,{attributes:true,attributeFilter:["class"]});
      if(owner.body)changes.observe(owner.body,{attributes:true,attributeFilter:["class"],childList:true});
      // Patient screens live outside .main-content. Their card can be replaced
      // without changing the body's open state (tabs, edit, list and return).
      if(authRoot)changes.observe(authRoot,{subtree:true,childList:true,attributes:true,attributeFilter:["hidden","class","style"]});
      sourceCleanup.push(function(){changes.disconnect()});
    }
    if(owner.fonts&&owner.fonts.ready)owner.fonts.ready.then(schedule).catch(function(){});
  }
  function watchSizes(nodes){
    nodes=nodes.filter(Boolean);
    if(nodes.length===targets.length&&nodes.every(function(node,index){return node===targets[index]}))return;
    targets=nodes;
    if(sizeObserver)sizeObserver.disconnect();
    if(typeof win.ResizeObserver!=="function")return;
    if(!sizeObserver)sizeObserver=new win.ResizeObserver(schedule);
    nodes.forEach(function(node){sizeObserver.observe(node)});
  }
  function syncGabinetFooterNavigation(owner,gabinet,footerInner){
    var html=doc.documentElement;
    var mobile=!!gabinet&&(win.innerWidth<700||html.classList.contains("vilda-phone"));
    var start=!!gabinet&&gabinet.dataset.vhomeScreen==="start";
    marker(html,"vilda-gabinet-start",start);
    marker(html,"vilda-gabinet-mobile-footer",mobile);
    var button=footerInner&&footerInner.querySelector("[data-vilda-footer-scroll-top]");
    if(!button)return mobile;
    var scroller=owner.scrollingElement;
    // Measure the workspace itself so adding a footer row cannot make a short view qualify.
    var length=mobile&&!start&&scroller
      ?gabinet.getBoundingClientRect().bottom+scroller.scrollTop
      :0;
    var hidden=!scroller||length<=scroller.clientHeight+1||doc.body.classList.contains("user-hides-nav-arrow");
    if(button.hidden!==hidden)button.hidden=hidden;
    return mobile;
  }
  function syncFooterRail(owner,frameBox,footer,footerBox,authVisible){
    var rail=doc.querySelector(".desktop-layout>.decor-sidebar"),railBox=rail&&rail.getBoundingClientRect();
    var eligible=win.innerWidth>=1400&&!compact()&&!authVisible&&!doc.documentElement.classList.contains("vilda-pane-auth-open")
      &&!doc.documentElement.classList.contains("vilda-auth-locked")&&railBox&&railBox.width>0&&footerBox
      &&win.getComputedStyle(rail).display!=="none";
    if(!eligible){if(footerRail)footerRail.hidden=true;return}
    var style=owner.defaultView.getComputedStyle(footer),offset=frameBox?frameBox.top:0;
    var originalTop=offset+footerBox.top,top=Math.max(0,originalTop,frameBox?frameBox.top:0);
    var bottom=Math.min(win.innerHeight,offset+footerBox.bottom,frameBox?frameBox.bottom:win.innerHeight);
    var left=(frameBox?frameBox.left:0)+footerBox.right,width=railBox.right-left;
    if(style.visibility==="hidden"||bottom<=top||width<=0){if(footerRail)footerRail.hidden=true;return}
    if(!footerRail){
      footerRail=doc.createElement("div");footerRail.id="vildaDecorFooter";
      footerRail.setAttribute("aria-hidden","true");
      // Paint below any real content of the sticky decorative sidebar.
      doc.body.insertBefore(footerRail,doc.querySelector(".desktop-layout"));
    }
    property("--chrome-footer-rail-left",pixels(left));property("--chrome-footer-rail-top",pixels(top));
    property("--chrome-footer-rail-width",pixels(width));property("--chrome-footer-rail-height",pixels(bottom-top));
    property("--chrome-footer-rail-background",style.backgroundColor);
    property("--chrome-footer-rail-border",top-originalTop<.5?style.borderTop:"0px none transparent");
    footerRail.hidden=false;
  }
  function frames(){
    var all=Array.prototype.slice.call(doc.querySelectorAll("#appPanes>iframe.app-pane"));
    trackedFrames.slice().forEach(function(frame){
      if(all.indexOf(frame)!==-1)return;
      frame.removeEventListener("load",schedule);trackedFrames.splice(trackedFrames.indexOf(frame),1);
    });
    all.forEach(function(frame){
      if(trackedFrames.indexOf(frame)===-1){trackedFrames.push(frame);frame.addEventListener("load",schedule)}
      try{var owner=frame.contentDocument,html=owner&&owner.documentElement;
        if(html){
          var form=formDocument(owner);
          marker(html,"vilda-form-layout",form);
          marker(html,"vilda-chrome-wide-host",!compact());
          marker(html,"vilda-form-host-desktop",form&&!compact());
        }
      }catch{/* A document in navigation will be measured after its load. */}
    });
    return doc.querySelector("#appPanes>iframe.app-pane:not([hidden])");
  }
  function update(){
    scheduled=0;
    if(embedded()||!doc.body||!doc.body.classList.contains("vilda-header-menu"))return;
    var strip=doc.querySelector(".chrome-strip"),search=doc.getElementById("vildaHeaderSearch"),actions=doc.querySelector(".chrome-chips");
    if(!strip||!search)return;
    if(strip.classList.contains("chrome-header-actions-before-search"))strip.classList.remove("chrome-header-actions-before-search");
    var header=doc.querySelector("body>header"),headerBox=rect(header);
    if(headerBox)property("--chrome-layout-header-height",pixels(headerLayoutHeight(header,headerBox)));
    var frame=frames(),owner=doc,offset=0,verticalOffset=0;
    if(frame)try{
      if(frame.contentDocument&&frame.contentDocument.body)owner=frame.contentDocument;
    }catch{return}
    var form=formHost(owner,frame);
    marker(doc.documentElement,"vilda-form-layout",form);
    // Embedded form gutters belong to the host. Only compensate the active
    // form's real scrollbar; changing the warning state never changes width.
    var rootBox=rect(owner.documentElement),viewport=owner.documentElement.clientWidth;
    // A stable gutter can already shrink the root's box before the page
    // overflows, while clientWidth still reports the whole iframe width.
    // Match the integer precision of clientWidth to avoid resizing the pane
    // in response to fractional rounding rather than a real scrollbar.
    if(rootBox)viewport=Math.min(viewport,Math.round(rootBox.width));
    var scrollbar=frame&&form&&!compact()&&viewport>0?Math.max(0,frame.clientWidth-viewport):0;
    property("--chrome-pane-scrollbar-width",pixels(scrollbar));
    var authRoot=owner.querySelector(".vilda-auth-root"),authVisible=authRoot&&rect(authRoot);
    if(authVisible&&owner.defaultView&&typeof owner.defaultView.getComputedStyle==="function")authVisible=owner.defaultView.getComputedStyle(authRoot).visibility!=="hidden";
    var authTarget=authVisible?firstVisible(owner,[".vilda-auth-root .vilda-auth-card"]):null;
    observeSource(owner,frame,authRoot);
    fitForm(owner);
    // Route markers and the scrollbar compensation can move the iframe.
    // Read its origin only after those writes, also on synchronous navigation.
    if(frame){var frameBox=frame.getBoundingClientRect();offset=frameBox.left;verticalOffset=frameBox.top}
    var workspaceHeader=authTarget?null:firstVisible(owner,[
      '.main-content:is([data-vhome-screen="overview"],[data-vhome-screen="analysis"],[data-vhome-screen="history"]) #vhomeGabinetHeader',
      '.main-content[data-vhome-screen="office"] #gbEntryHeader .gb-breadcrumb'
    ]);
    // The viewport owns the navigation; reserve its measured height in the
    // workspace below. On compact screens only the breadcrumb has a box.
    var gabinet=authTarget?null:firstVisible(owner,[".main-content[data-vhome-screen]"]);
    var pinnedNavigation=gabinet&&firstVisible(owner,[
      '.main-content[data-vhome-screen] > #gbWorkspaceHeader',
      '.main-content[data-vhome-screen] #vhomeGabinetHeader > .gb-header-top'
    ]);
    if(pinnedNavigation){
      var gabinetBox=gabinet.getBoundingClientRect();
      property("--gb-workspace-left",pixels(gabinetBox.left+(owner.defaultView.scrollX||0)),owner);
      property("--gb-workspace-width",pixels(gabinetBox.width),owner);
      property("--gb-workspace-header-height",pixels(pinnedNavigation.getBoundingClientRect().height),owner);
    }
    marker(owner.documentElement,"vilda-fixed-gabinet-header",!!pinnedNavigation);
    if(headerBox)updateWorkspaceTrail(owner,frame,pinnedNavigation,headerLayoutHeight(header,headerBox));
    var sectionNav=gabinet&&owner.querySelector("#vhomePatientOverview .vhome-b1-nav");
    var sectionNavBox=rect(sectionNav);
    if(sectionNavBox){
      property("--vhome-nav-content-height",pixels(sectionNav.scrollHeight),owner);
      // The site footer belongs to the scrolling column next to the fixed menu.
      property("--vhome-panel-left",pixels(sectionNavBox.right),owner);
    }
    var target=authTarget||firstVisible(owner,["#userSection fieldset.user-card","#clcrActivePanel","#clcrForm>.patient-card","#clcrForm","#userSection"]);
    var second=authTarget?null:firstVisible(owner,["#doctorSection","#clcrResultRail"]);
    var workspace=authTarget||firstVisible(owner,["#calcForm","#clcrWorkspace","#clcrForm"]);
    var fallback=firstVisible(owner,["#proGateBanner",".main-content>.container",".main-content","main"]);
    var footer=owner.querySelector("footer.site-footer"),footerInner=footer&&footer.querySelector(".site-footer__inner");
    var mobileFooterNavigation=syncGabinetFooterNavigation(owner,gabinet,footerInner);
    watchSizes([workspaceHeader,gabinet,pinnedNavigation,sectionNav,pageTrail,target,second,workspace,fallback,footer,footerInner,frame,header,strip,actions]);
    var footerBox=rect(footer),innerBox=rect(footerInner);
    syncFooterRail(owner,frame?frameBox:null,footer,footerBox,authVisible);
    if(footerBox&&!compact())property("--chrome-menu-footer-height",pixels(Math.max(96,footerBox.height)));
    else property("--chrome-menu-footer-height","96px");
    // CSS variables do not cross iframe documents. The form uses the actual
    // footer including an optional mobile dock reserve, not the menu minimum.
    property("--chrome-form-footer-height",pixels(footerBox?footerBox.height:0),owner);
    // Keep the floating arrow above visible footer links instead of adding a
    // second empty band. The dock still owns its independent bottom reserve.
    var arrowBottom=!mobileFooterNavigation&&innerBox?Math.max(0,win.innerHeight-(verticalOffset+innerBox.top)+10):0;
    property("--chrome-footer-arrow-bottom",pixels(Math.min(Math.max(0,win.innerHeight-64),arrowBottom)));
    if(compact())return;
    var stripBox=strip.getBoundingClientRect(),box=rect(target)||rect(fallback);
    var secondBox=rect(second),workspaceBox=rect(workspace)||rect(fallback)||box;
    var twoColumns=!!(target&&box&&secondBox&&secondBox.left>=box.right-2&&secondBox.left>box.left+1);
    var left=box?offset+box.left:stripBox.left+Math.min(300,win.innerWidth*.3);
    // Gabinet and the patient workspace use the same edge, even when the form is hidden.
    var workspaceHeaderBox=rect(workspaceHeader);
    var right=workspaceHeaderBox?offset+workspaceHeaderBox.right:twoColumns?offset+secondBox.right:workspaceBox?offset+workspaceBox.right:stripBox.right-16;
    // The centered patient card can start before the desktop brand at tablet
    // widths. Keep both live controls usable while the bell follows the card.
    if(authTarget){var brandBox=rect(doc.querySelector(".chrome-brand"));if(brandBox)left=Math.max(left,brandBox.right+12)}
    var width=box?box.width:Math.max(0,right-left-108);
    // Two columns match the complete first card. A genuinely full-width,
    // single-column form reserves sync44 + gap8 + bell44, then a 12px gap.
    // The slot is stable when a sync warning appears or disappears.
    if(!twoColumns)width=Math.max(0,Math.min(width,right-left-108));
    if(!target)width=Math.min(760,width);
    left=Math.max(0,left-stripBox.left);
    property("--chrome-actions-right",pixels(Math.max(0,stripBox.right-right)));
    property("--chrome-form-left",pixels(left));property("--chrome-form-width",pixels(width));
  }
  function boot(){
    if(embedded())return;
    if(typeof win.MutationObserver==="function"){
      var rootChanges=new win.MutationObserver(schedule);
      rootChanges.observe(doc.documentElement,{attributes:true,attributeFilter:["class"]});
      if(doc.body)rootChanges.observe(doc.body,{attributes:true,attributeFilter:["class"],childList:true});
      var panes=doc.getElementById("appPanes");
      if(panes)rootChanges.observe(panes,{subtree:true,childList:true,attributes:true,attributeFilter:["hidden"]});
      var header=doc.querySelector("body>header");if(header)rootChanges.observe(header,{childList:true,subtree:true});
    }
    listen(win,"resize",schedule);listen(win,"scroll",schedule,{passive:true});
    listen(doc,"click",rememberTrailLink);listen(win,"pageswap",leaveTrailDocument);
    listen(win.navigation,"navigateerror",function(){trailDestination=null});
    listen(win,"load",refreshNow);listen(win,"pageshow",enterTrailDocument);listen(win,"pagereveal",pageRevealed);
    listen(doc,"vilda:phone-layout-changed",schedule);
    // The links are already usable before images finish loading and pageshow fires.
    enterTrailDocument();
  }
  // The embedded document needs its own route marker before the host's next
  // layout pass. The host controls desktop mode, even in a narrow iframe.
  marker(doc.documentElement,"vilda-form-layout",formDocument(doc));
  function reserveAnalysisScroll(loading){
    property("--vilda-return-scroll-height",pixels(loading&&win.scrollY>0?win.scrollY+win.innerHeight:0));
  }
  win.VildaHeaderLayout={refresh:schedule,refreshNow:refreshNow,reserveAnalysisScroll:reserveAnalysisScroll};
  if(doc.readyState==="loading")doc.addEventListener("DOMContentLoaded",boot,{once:true});else boot();
})(typeof window!=="undefined"?window:null);

/* Prosty widok dokumentu: regulamin, polityka, zrodla, instrukcja i kontakt otwarte z ekranow wejscia ("#dokument", takze
   "#dokument-kotwica"). Bez menu aplikacji, bo osoba nie jest jeszcze zalogowana. Bez tej kotwicy nic sie nie zmienia. */
(function (w) {
  "use strict";
  if (!w || !w.document || !w.location) return;
  var d = w.document, STRONY = /^(regulamin|polityka-prywatnosci|o-aplikacji|instrukcja|kontakt)\.html$/;
  function kotwica() { var m = /^#dokument(?:-(.+))?$/.exec(w.location.hash); return m ? m[1] || "" : null; }
  function plik(adres) { return adres.pathname.split("/").pop(); }
  if (kotwica() === null || !STRONY.test(plik(w.location)) || w.parent !== w) return;
  d.documentElement.classList.add("vilda-dokument");
  function przewin() {
    var id = kotwica();
    if (id) d.getElementById(id)?.scrollIntoView({ behavior: "instant" });
  }
  function wroc() {
    w.close(); // karta otwarta z ekranu wejscia; gdy przegladarka odmowi, wracamy do niego w tej samej karcie
    w.setTimeout(function () { w.location.href = "index.html"; }, 200);
  }
  function start() {
    var pasek = d.createElement("div"), znak = d.createElement("img"), nazwa = d.createElement("strong"), przycisk = d.createElement("button");
    pasek.className = "vilda-dokument-pasek";
    znak.src = "logo_znak.webp"; znak.alt = ""; znak.width = 36; znak.height = 36;
    nazwa.textContent = "wagaiwzrost.pl";
    przycisk.type = "button"; przycisk.textContent = "Wr\u00f3\u0107"; przycisk.addEventListener("click", wroc);
    pasek.append(znak, nazwa, przycisk);
    d.body.prepend(pasek);
    d.querySelectorAll("a[href]").forEach(function (a) {
      var adres = new URL(a.getAttribute("href"), w.location.href);
      if (adres.origin === w.location.origin && STRONY.test(plik(adres)) && !/^#dokument/.test(adres.hash))
        a.setAttribute("href", plik(adres) + "#dokument" + (adres.hash ? "-" + adres.hash.slice(1) : ""));
    });
    w.addEventListener("hashchange", przewin);
    przewin();
  }
  if (d.readyState === "loading") d.addEventListener("DOMContentLoaded", start, { once: true }); else start();
})(typeof window !== "undefined" ? window : null);
