(function(e){"use strict";var k="vilda-auth",h="vilda-auth-ping-v1",c=String(Date.now())+"-"+Math.random().toString(36).slice(2),v=e.document;function l(){return e.VildaSession||null}function u(){return e.VildaVault||null}function w(){var n=l();return!!(n&&n.hasSessionKey&&n.hasSessionKey())}function p(){var n=u();return!!(n&&n.isUnlocked&&n.isUnlocked())}var r=null;try{typeof e.BroadcastChannel=="function"&&(r=new e.BroadcastChannel(k))}catch{r=null}function y(){var n={type:"auth-changed",ts:Date.now(),sender:c};if(r)try{r.postMessage(n)}catch{}try{e.localStorage&&e.localStorage.setItem(h,JSON.stringify(n))}catch{}}var f=0;function i(){f||(f=e.setTimeout(function(){f=0,y()},150))}var S=!1;function a(){if(!S){S=!0;try{e.location.reload()}catch{}}}function m(){var n=l();if(n&&n.notifySessionChanged)try{n.notifySessionChanged()}catch{}}/* P-START-PUSTY: one login reaches this document twice (BroadcastChannel and the storage ping). Two concurrent restores unlocked the vault twice and ended sessions captured in between; a second signal waits for the restore in flight and is checked again after it. */var Fs_przywracanie=null,Fs_ponownie=!1;function Fs_koniec(z){var x=Fs_ponownie;return Fs_przywracanie===z&&(Fs_przywracanie=null,Fs_ponownie=!1),x}/* P-START-PUSTY: the document's own auth boot (VildaAuthUI, Ei) restores the session itself. A restore started here meanwhile unlocked the vault a second time, or made the boot show the account screen over an unlocked vault. Wait for the boot (vilda:auth-boot-settled, or window load when the auth script never ran; at most 5 s) and check again. */var Fs_czekam=!1,Fs_wymus=!1;function Fs_startTrwa(){if(!v||Fs_wymus)return!1;try{var A=e.VildaAuthUI;if(A&&typeof A.isBootReady=="function")return!A.isBootReady();return v.readyState!=="complete"&&!!v.querySelector('script[src*="vilda_auth_ui.js"]')}catch{return!1}}function Fs_poStarcie(){if(Fs_czekam)return;Fs_czekam=!0;var k=0;function Fs_dalej(x){if(!Fs_czekam)return;Fs_czekam=!1;e.clearTimeout(k);v.removeEventListener("vilda:auth-boot-settled",Fs_dalej);e.removeEventListener("load",Fs_dalej);Fs_wymus=x===!0;try{_()}finally{Fs_wymus=!1}}v.addEventListener("vilda:auth-boot-settled",Fs_dalej);e.addEventListener("load",Fs_dalej);k=e.setTimeout(function(){Fs_dalej(!0)},5e3)}
// A cold lazy panel can finish rendering before the shell's password prompt.
// Join its authenticated same-tab session in place. Reloading this frame on
// the subsequent auth ping would discard the action the clinician just took.
function Fs_liveShellUser(){
  try{
    const host=e.parent, frame=e.frameElement;
    if(!host || host===e || host!==e.top || !(host.VildaShell?.protokolPanelu>=1) ||
       !frame?.matches?.("iframe.app-pane") || frame.ownerDocument!==host.document ||
       frame.contentWindow!==e || !frame.isConnected || frame.hidden || frame.getAttribute("aria-hidden")==="true" ||
       !host.VildaVault?.isUnlockSettled?.())return null;
    return host.VildaVault.getCurrentUser()?.userId || null;
  }catch{return null}
}
function Fs_joinLivePanel(){
  const session=l(), owner=Fs_liveShellUser();
  if(!owner || u() || !w() || typeof session?.ensureAuthLoaded!=="function")return false;
  if(Fs_przywracanie){Fs_ponownie=true;return true}
  const loading=Fs_przywracanie=Promise.resolve().then(()=>{
    if(Fs_liveShellUser()===owner)return session.ensureAuthLoaded();
  }).then(()=>{
    Fs_koniec(loading);
    if(Fs_liveShellUser()===owner && u())_();
  }).catch(()=>{Fs_koniec(loading)});
  return true;
}
// A verified password can install the local key before the native login
// publishes its tab hint. A sibling notification during that interval must
// be reconciled after this same document finishes unlocking or locking.
var Fs_pendingLocalUnlock=false;
function Fs_waitForLocalUnlock(){
  var vault=u();
  if(!o || vault?.isUnlockSettled?.()!==false ||
     typeof vault.onUnlock!=="function" || typeof vault.onLock!=="function")return false;
  Fs_pendingLocalUnlock=true;
  return true;
}
function Fs_recheckLocalUnlock(){
  if(!Fs_pendingLocalUnlock)return;
  Fs_pendingLocalUnlock=false;
  // The native marker becomes current after all synchronous listeners finish.
  Promise.resolve().then(_);
}
function _(){var n=w(),t=p();if(n===t){m();return}if(n&&!t){if(Fs_przywracanie){Fs_ponownie=!0;return}if(Fs_startTrwa()){Fs_poStarcie();return}var s=u();if(s&&s.tryRestoreSession)try{var z=Fs_przywracanie=Promise.resolve(s.tryRestoreSession()).then(function(){Fs_koniec(z)?_():m()}).catch(function(){Fs_koniec(z);a()});return}catch{Fs_przywracanie=null;a();return}if(!Fs_joinLivePanel())a()}else Fs_usuwa()||Fs_waitForLocalUnlock()||a()}function Fs_usuwa(){var s=u();try{return!!(s&&typeof s.isRemovingCurrentUser=="function"&&s.isRemovingCurrentUser())}catch{return!1}}function g(n){!n||n.type!=="auth-changed"||n.sender===c||_()}r&&(r.onmessage=function(n){g(n&&n.data)}),e.addEventListener("storage",function(n){if(!(!n||n.key!==h||!n.newValue)){var t=null;try{t=JSON.parse(n.newValue)}catch{t=null}g(t)}}),e.addEventListener("vilda:user-state-cleared",i),e.addEventListener("vilda:guest-mode-changed",i);var o=!1;function d(){if(!o){var n=u();if(n){o=!0;try{n.onUnlock&&n.onUnlock(function(t){Fs_recheckLocalUnlock();t&&t.trigger==="login"&&i()})}catch{}try{n.onLock&&n.onLock(function(){Fs_recheckLocalUnlock();i()})}catch{}}}}if(v?.readyState==="loading")v.addEventListener("DOMContentLoaded",Fs_joinLivePanel,{once:true});
else Fs_joinLivePanel();
if(d(),!o){v&&v.addEventListener("vilda:auth-loaded",d);var E=0,L=e.setInterval(function(){d(),(o||++E>40)&&e.clearInterval(L)},250)}e.VildaFrameSync={ping:y,resync:_,sender:c}})(typeof window<"u"?window:this);
