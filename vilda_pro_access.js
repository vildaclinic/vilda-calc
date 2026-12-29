(function(r){"use strict";if(!r||r.VildaProAccess&&r.VildaProAccess.__vildaProAccess)return;var Y="vilda-pro-plan-v1:",O="vilda-pro-plan-v1",j="vilda-vault-session-v2";function c(){try{var e=r.VildaVault,t=e&&typeof e.getCurrentUser=="function"?e.getCurrentUser():null;if(t&&t.userId)return t.userId}catch{}try{var n=r.sessionStorage&&r.sessionStorage.getItem(j);if(n){var a=JSON.parse(n);if(a&&a.userId)return a.userId}}catch{}return null}function y(e){return e?Y+e:null}function M(){try{if(!r.localStorage)return;var e=r.localStorage.getItem(O);if(!e)return;try{var t=JSON.parse(e);if(t&&typeof t=="object"&&t.userId){var n=y(t.userId);n&&!r.localStorage.getItem(n)&&r.localStorage.setItem(n,e)}}catch{}r.localStorage.removeItem(O)}catch{}}function D(){try{var e=c(),t=y(e);if(!t)return null;var n=r.localStorage&&r.localStorage.getItem(t);if(!n)return null;var a=JSON.parse(n);return!a||typeof a!="object"?null:a}catch{return null}}function W(e){try{if(!r.localStorage)return;var t=y(e.userId);if(!t)return;var n={plan:e.plan||null,validUntil:e.validUntil||null,activatedAt:e.activatedAt||null,userId:e.userId,cachedAt:new Date().toISOString()};r.localStorage.setItem(t,JSON.stringify(n))}catch{}}function G(e){try{if(!r.localStorage)return;var t=e||c(),n=y(t);if(!n)return;r.localStorage.removeItem(n)}catch{}}var U="vilda-pro-ui-hint-v1:",Q=720*60*60*1e3;function K(e){return e?U+e:null}function p(e){try{if(!r.localStorage)return;var t=K(c());if(!t)return;e?r.localStorage.setItem(t,JSON.stringify({pro:!0,until:Date.now()+Q})):r.localStorage.removeItem(t)}catch{}}function N(){try{var e=K(c());if(!e||!r.localStorage)return!1;var t=r.localStorage.getItem(e);if(!t)return!1;var n=JSON.parse(t);return!!(n&&n.pro===!0&&typeof n.until=="number"&&n.until>Date.now())}catch{return!1}}function $(){return D()}function z(e,t,n){var a=c();W({plan:e,validUntil:t||null,activatedAt:n||new Date().toISOString(),userId:a});try{p(e==="pro")}catch{}try{r.document&&r.document.dispatchEvent(new CustomEvent("vildaProAccessChanged",{bubbles:!1,detail:{plan:e,validUntil:t||null}}))}catch{}}function q(e){G(e);try{r.document&&r.document.dispatchEvent(new CustomEvent("vildaProAccessChanged",{bubbles:!1,detail:{plan:null,validUntil:null}}))}catch{}}
// A plan hint may be displayed while the local P-256 proof is being checked.
// Executable access is bound to the unlocked account, its derived billing slot,
// the exact signed token and the signed expiry, including while offline.
const PUBLIC_KEY='BFkDQ-cH4kk9SpimL-fwKWyIWKg7vXxtatuDe2TmkP4X80ufE3cp721pVEmKj00f0nnTcOLN7XKyruWaXbrExlQ';
const tokenPrefix='vilda-pro-token-v1:';
let owner=null, confirmed=null, checking=null, denied=null, fetching=null, timer=null, lastFetch=0, lastDisplay='free';
let publicKey=null, cryptoReady, refreshGrowth;
function session(){
  try { const vault=r.VildaVault;return vault?.isUnlocked()===true && vault.getCurrentUser()?.userId || null; } catch { return null; }
}
function readToken(user){try{return user && r.localStorage.getItem(tokenPrefix+user)||null;}catch{return null;}}
function current(scope){
  if(!scope || scope!==owner || scope.vault!==r.VildaVault || scope.user!==session())return false;
  try{return !scope.native || scope.vault.assertSyncOperationSession(scope.native)===true;}catch{return false;}
}
function forgetSession(){
  owner=null;confirmed=null;checking=null;denied=null;fetching=null;lastFetch=0;
  if(timer)r.clearTimeout(timer);
  timer=null;
  finishRenewal();
}
function activeSession(){
  if(current(owner))return owner;
  forgetSession();
  const user=session(),vault=r.VildaVault;
  if(user){
    const native=typeof vault.captureSyncOperationSession==='function' && typeof vault.assertSyncOperationSession==='function';
    try{owner={user,vault,native:native?vault.captureSyncOperationSession():null,revision:0};}catch{return null;}
  }
  return owner;
}
// A storage write can be visible to observers before the storage event.
// Only an unexpired, previously verified grant of this exact vault session
// can pause a view. This signal never authorizes a read, write or export.
let renewal=null;
// A single pause can outlive several consecutive replacements. Do not bind a
// waiting form to the slot read of a superseded token: it may never return.
function expireRenewal(pending){
  if(renewal!==pending)return;
  const remaining=pending.until-Date.now();
  if(remaining>0){
    pending.timer=r.setTimeout(()=>expireRenewal(pending),Math.min(remaining,2147483647));
    return;
  }
  emit();
}
function isRenewing(){
  if(!confirmed || !current(confirmed.owner) || confirmed.until<=Date.now())return false;
  const token=readToken(confirmed.owner.user);
  if(!token || token===confirmed.token)return false;
  if(!renewal){
    const pending=renewal={owner:confirmed.owner,until:confirmed.until};
    pending.done=new Promise(resolve=>{pending.finish=resolve;});
    expireRenewal(pending);
  }
  return !!renewal;
}
function notifyRenewal(){
  r.document?.dispatchEvent?.(new CustomEvent('vildaProRenewalChanged'));
}
function finishRenewal(){
  if(!renewal || isRenewing())return;
  const pending=renewal;
  renewal=null;
  r.clearTimeout(pending.timer);
  pending.finish(current(pending.owner) && pending.until>Date.now() && T());
  notifyRenewal();
}
// Only a previously confirmed session may wait. No network request, new
// authority or replay of an action. The caller must still check its own
// patient, visit, form and current access immediately before continuing.
async function waitForRenewal(){
  const scope=owner;
  while(isRenewing()){
    const pending=renewal;
    ensureEntitled();
    if(!await pending.done || !current(scope))return false;
  }
  return current(scope) && T();
}
// Keep the same DOM and draft only in memory. The owner calls resume after
// validating the original patient/form, or resume(false) on a cleared node.
function pauseView(element){
  const doc=element.ownerDocument,style=element.style;
  const inert=element.inert,opacity=style.opacity,priority=style.getPropertyPriority('opacity');
  const active=element.contains(doc.activeElement) ? doc.activeElement : null;
  // The tools dialog edits a draft in its own local frame.
  const inner=active?.contentDocument;
  const field=inner?.activeElement || active;
  const selection=field && typeof field.selectionStart==='number'
    ? [field.selectionStart,field.selectionEnd,field.selectionDirection] : null;
  style.setProperty('opacity','0','important');
  element.inert=true;
  let paused=true;
  return function resume(restoreFocus=true){
    if(!paused)return;
    paused=false;
    style.setProperty('opacity',opacity,priority);
    element.inert=inert;
    if(restoreFocus && field)Promise.resolve().then(()=>{
      if(!T() || !field.isConnected || !element.contains(active) || active.closest('[inert]') ||
        (doc.activeElement!==doc.body && doc.activeElement!==active))return;
      if(inner && (active.contentDocument!==inner || field.closest('[inert]') ||
        (inner.activeElement!==inner.body && inner.activeElement!==field)))return;
      field.focus({preventScroll:true});
      if(selection && field.ownerDocument.activeElement===field)field.setSelectionRange(...selection);
    });
  };
}
// Attach to one lifetime of an already open editor. Its ownership checks
// still decide whether the same draft can resume. Polling may see a change
// before storage delivers the event, so both paths share the same wait.
function guardView(element,{isCurrent,onInvalid,onResume}){
  const doc=element.ownerDocument,scope=owner;
  const events=['beforeinput','click','keydown','cancel','submit'];
  let disposed=false,hold=null;
  function dispose(){
    if(disposed)return;
    disposed=true;
    doc.removeEventListener('vildaProRenewalChanged',inspect);
    doc.removeEventListener('vildaProAccessChanged',inspect);
    for(const name of events)element.removeEventListener(name,block,true);
    if(hold){
      hold.restore(false);
      hold.finish(false);
      hold=null;
    }
  }
  function retire(){
    if(disposed)return;
    dispose();
    onInvalid();
  }
  async function check(item){
    try{
      do{
        const valid=await waitForRenewal();
        if(disposed)return;
        if(!valid || !current(scope))return retire();
      }while(isRenewing());
      if(!T() || !element.isConnected || !isCurrent())return retire();
      if(disposed)return;
      hold=null;
      item.restore();
      item.finish(true);
      onResume?.();
    }catch{retire();}
  }
  function pending(){
    if(disposed)return null;
    if(hold)return hold.ready;
    if(!isRenewing())return null;
    const item={restore:pauseView(element)};
    item.ready=new Promise(resolve=>{item.finish=resolve;});
    hold=item;
    check(item);
    return item.ready;
  }
  function inspect(){
    if(!pending() && !r.VildaProAccess.hasAccess())retire();
  }
  function block(event){
    if(!pending() && r.VildaProAccess.hasAccess())return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if(!hold)retire();
  }
  doc.addEventListener('vildaProRenewalChanged',inspect);
  doc.addEventListener('vildaProAccessChanged',inspect);
  for(const name of events)element.addEventListener(name,block,true);
  pending();
  return {pending,dispose};
}
function emit(){
  finishRenewal();
  const state=display();if(state===lastDisplay){refreshGrowth?.();return;}
  lastDisplay=state;
  try{r.document.dispatchEvent(new CustomEvent('vildaProAccessChanged',{detail:{state,plan:state==='pro'?'pro':null,validUntil:state==='pro'?new Date(confirmed.until).toISOString():null}}));}catch{}
}
function T(){
  return !!confirmed && current(confirmed.owner) && confirmed.until>Date.now() && confirmed.token===readToken(confirmed.owner.user);
}
function writeToken(user,token){
  try{
    const key=tokenPrefix+user;
    if(readToken(user)!==token){if(token)r.localStorage.setItem(key,token);else r.localStorage.removeItem(key);}
    return readToken(user)===token;
  }catch{return false;}
}
function clearToken(user,authoritative){
  if(!user)return;
  writeToken(user,null);
  if(authoritative){G(user);try{r.localStorage.removeItem(K(user));}catch{}}
  const scope=activeSession();
  if(scope?.user!==user)return;
  scope.revision++;checking=null;confirmed=null;denied=authoritative?{owner:scope,token:readToken(user)}:null;emit();
}
function bytes(value){
  const raw=r.atob(value.replace(/-/g,'+').replace(/_/g,'/'));
  return Uint8Array.from(raw,char=>char.charCodeAt(0));
}
async function verifyToken(token,slot){
  try{
    const parts=typeof token==='string' && token.length<=8192 && token.split('.');
    if(!parts || parts.length!==2 || !parts[0] || !parts[1])return {valid:false,reason:'format'};
    const subtle=r.crypto?.subtle;if(!subtle)return {valid:false,reason:'no-subtle'};
    if(!publicKey)publicKey=subtle.importKey('raw',bytes(PUBLIC_KEY),{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
    if(!await subtle.verify({name:'ECDSA',hash:'SHA-256'},await publicKey,bytes(parts[1]),new TextEncoder().encode(parts[0])))return {valid:false,reason:'sig'};
    const payload=JSON.parse(new TextDecoder().decode(bytes(parts[0])));
    if(payload?.plan!=='pro')return {valid:false,reason:'plan'};
    if(typeof payload.slotId!=='string' || !payload.slotId || slot!=null && payload.slotId!==slot)return {valid:false,reason:'slot'};
    const until=expiry(payload);
    if(!until || until<=Date.now())return {valid:false,reason:'exp'};
    return {valid:true,payload};
  }catch{return {valid:false,reason:'error'};}
}
function expiry(payload){
  if(!Number.isFinite(payload?.exp))return 0;
  const time=payload.exp<1e12?payload.exp*1000:payload.exp;
  return Number.isSafeInteger(time) && time<=8640000000000000 ? time : 0;
}
function verifierReady(){
  if(!cryptoReady)cryptoReady=(async()=>{
    try{
      const sample=r.btoa(JSON.stringify({slotId:'test',plan:'pro',exp:4102444800})).replace(/=/g,'');
      const signature=r.btoa(String.fromCharCode(...new Uint8Array(64))).replace(/=/g,'');
      return (await verifyToken(sample+'.'+signature)).reason==='sig';
    }catch{return false;}
  })();
  return cryptoReady;
}
async function localSlot(vault){
  if(typeof vault.getEntitlementSlotId==='function')return vault.getEntitlementSlotId();
  return (await vault.getSyncMaterial()).slotId;
}
function ensureEntitled(expectedSlot){
  const scope=activeSession(),token=scope && readToken(scope.user);
  if(!scope||!token){checking=null;confirmed=null;emit();return Promise.resolve(false);}
  if(T()){
    // Two writes can restore the original proof before either notification.
    checking=null;finishRenewal();
    return Promise.resolve(T() && (expectedSlot==null || expectedSlot===confirmed.slot));
  }
  if(denied?.owner===scope && denied.token===token){emit();return Promise.resolve(false);}
  let task=checking;
  if(!task || task.token!==token || task.owner!==scope){
    const renewing=isRenewing();
    task={owner:scope,token};checking=task;
    // While a replacement is checked, hasAccess() already rejects the old proof.
    // Publish the actual result once, so renewing a valid grant leaves the UI open.
    task.done=(async()=>{
      try{
        const slot=await localSlot(scope.vault);
        if(typeof slot!=='string'||!slot||!await verifierReady())return false;
        const result=await verifyToken(token,slot);
        if(checking!==task||!current(scope)||readToken(scope.user)!==token)return false;
        if(!result.valid){confirmed=null;denied=result.reason==='exp'?{owner:scope,token}:null;emit();return false;}
        confirmed={owner:scope,token,slot,until:expiry(result.payload)};denied=null;emit();return T();
      }catch{return false;}finally{
        if(checking===task){
          checking=null;
          // A failed slot read must not leave the UI suspended indefinitely.
          if(renewing && confirmed && confirmed.token!==token && readToken(scope.user)===token){
            confirmed=null;emit();
          }else finishRenewal();
        }
      }
    })();
    if(renewing)notifyRenewal();
    else refreshGrowth?.();
  }
  return task.done.then(ok=>ok && T() && (expectedSlot==null || expectedSlot===confirmed.slot));
}
// A page marked vilda-sync-on-demand may reach the server only after its session bridge has
// attached the sync modules (PRO). Before that it must not check a plan on its own.
function serverAllowed(){
  try{
    const sync=r.VildaSyncIntegration;
    return sync?sync.serverContactAllowed?.()!==false:!r.document?.querySelector?.('meta[name="vilda-sync-on-demand"]');
  }catch{return false;}
}
// Only the shell and its own same-origin panes participate. No bearer,
// patient data or pending decision leaves this group of documents.
function shellWindow(){
  try{
    if(r.VildaShell)return r;
    if(r.frameElement?.matches('#appPanes > iframe.app-pane') && r.parent.VildaShell)return r.parent;
  }catch{ /* Standalone or foreign embed. */ }
  return null;
}
// Verify in the recipient's own session before the shared storage write.
// The returned closure does not grant anything until it sees the exact
// replacement in storage. It can only advance this one unexpired proof.
async function prepareReplacement(user,previous,next){
  const before=confirmed;
  if(!T() || before.owner.user!==user || before.token!==previous || previous===next)return;
  const scope=before.owner,revision=scope.revision;
  const slot=await localSlot(scope.vault);
  if(slot!==before.slot || !current(scope) || !await verifierReady())return;
  const result=await verifyToken(next,slot);
  if(!result.valid)return;
  const until=expiry(result.payload);
  return function accept(){
    if(confirmed!==before || !current(scope) || scope.revision!==revision ||
       before.until<=Date.now() || until<=Date.now() || readToken(user)!==next)return;
    checking=null;denied=null;
    confirmed={owner:scope,token:next,slot,until};
    emit();
  };
}
async function preparePanes(user,previous,next,until){
  const shell=shellWindow(),ready=[];
  if(!shell || !previous || next===previous)return ready;
  // Leave time to publish before either proof expires. A short remaining
  // lifetime must not be consumed waiting for a background tab.
  const deadline=Math.min(until,confirmed?.token===previous?confirmed.until:until)-250;
  if(deadline<=Date.now())return ready;
  const jobs=[];
  function prepare(peer){
    try{
      if(!peer || peer===r || !peer.VildaProAccess?.prepareReplacement ||
         peer.VildaVault?.getCurrentUser()?.userId!==user)return;
      jobs.push(Promise.resolve(peer.VildaProAccess.prepareReplacement(user,previous,next))
        .then(accept=>{if(typeof accept==='function')ready.push(accept);},()=>{}));
    }catch{ /* A navigating pane will independently handle the storage event. */ }
  }
  prepare(shell);
  for(const frame of shell.document.querySelectorAll('#appPanes > iframe.app-pane'))prepare(frame.contentWindow);
  if(jobs.length){
    // A suspended pane must not hold up the whole application. Slow or old
    // readers retain their fail-closed storage path, including draft protection.
    let timeout;
    try{
      const delay=Math.max(0,Math.min(3000,deadline-Date.now()));
      await Promise.race([Promise.all(jobs),new Promise(resolve=>{timeout=r.setTimeout(resolve,delay);})]);
    }finally{r.clearTimeout(timeout);}
  }
  return ready;
}
// Focus, visibility and background timers fire independently in each frame.
// Coalesce only scheduled requests for a proof already verified on both sides.
// A cold session, a manual request or a different account remains independent.
function scheduleForPane(user,token,delay,requestedAt){
  if(!r.VildaShell || !serverAllowed() || !T() || confirmed.owner.user!==user || confirmed.token!==token)return false;
  // A deferred startup timer may fire after the shell has already fetched
  // this grant. Do not convert that stale request into another timer.
  if(!lastFetch || lastFetch<requestedAt)schedule(delay);
  return true;
}
function delegated(delay,requestedAt){
  const shell=shellWindow();
  if(!shell || shell===r || !T() || !serverAllowed())return false;
  try{
    if(shell.VildaProAccess?.scheduleForPane?.(owner.user,confirmed.token,delay,requestedAt)){
      lastFetch=Date.now();
      return true;
    }
  }catch{ /* Shell was replaced. */ }
  return false;
}
function schedule(delay){
  const scope=activeSession(),requestedAt=Date.now();
  if(!scope || timer || fetching || delegated(delay,requestedAt))return;
  try{
    timer=r.setTimeout(()=>{
      timer=null;
      if(!serverAllowed() || scope.user!==session() || scope.vault!==r.VildaVault)return;
      if(!current(scope))ensureEntitled();
      if(!delegated(0,requestedAt))refreshEntitlement().catch(()=>{});
    },Math.max(delay,lastFetch+60000-Date.now()));
  }catch{}
}
function refreshEntitlement(){
  const scope=activeSession();
  if(!scope)return Promise.resolve({ok:false,plan:'unknown'});
  const token=readToken(scope.user);
  if(fetching?.owner===scope && fetching.revision===scope.revision && fetching.token===token)return fetching.done;
  const job={owner:scope,revision:scope.revision,token};fetching=job;
  if(timer)r.clearTimeout(timer);
  timer=null;
  job.done=fetchPlan(scope,job).finally(()=>{if(fetching===job)fetching=null;});
  return job.done;
}
async function fetchPlan(scope,job){
  const {user,vault}=scope;
  const unchanged=()=>fetching===job && current(scope) && scope.revision===job.revision && readToken(user)===job.token;
  const unknown={ok:false,plan:'unknown'};
  try{
    const wait=Number(r.localStorage.getItem('vilda-sync-rl-until-v1'))-Date.now();
    if(wait>0)await new Promise(resolve=>{r.setTimeout(resolve,wait+1200);});
    if(!unchanged())return unknown;
    const material=await vault.getSyncMaterial();if(!unchanged()||!material?.slotId||!material.authToken)return unknown;
    const base=String(r.VILDA_SYNC_WORKER_URL||'https://vilda-sync.maciej-4b9.workers.dev').replace(/\/$/,'');
    lastFetch=Date.now();
    const response=await r.fetch(base+'/v1/slots/'+material.slotId+'/entitlement',{headers:{Authorization:'Bearer '+material.authToken}});
    if(!unchanged())return unknown;
    if(response.status===402){clearToken(user,true);return {ok:true,plan:'free'};}
    if(!response.ok)return unknown;
    const data=r.VildaNetworkBody ? await r.VildaNetworkBody.json(response,r.VildaNetworkBody.limits.control) : await response.json();
    if(!unchanged())return unknown;
    if(data?.plan==='free'){clearToken(user,true);return {ok:true,plan:'free'};}
    if(data?.plan!=='pro'||typeof data.token!=='string'){clearToken(user,false);return unknown;}
    const verified=await verifyToken(data.token,material.slotId);
    if(!unchanged())return unknown;
    if(!verified.valid){clearToken(user,verified.reason==='exp');return unknown;}
    const until=expiry(verified.payload);
    const recipients=await preparePanes(user,job.token,data.token,until);
    if(!unchanged() || until<=Date.now() || !writeToken(user,data.token))return unknown;
    checking=null;denied=null;
    confirmed={owner:scope,token:data.token,slot:material.slotId,until};
    // Same task as setItem, before rendering or storage notifications.
    for(const accept of recipients){
      try{accept();}catch{ /* The regular verification path remains available. */ }
    }
    p(true);emit();return {ok:true,plan:'pro'};
  }catch{return unknown;}
}
// A legacy plan snapshot describes the subscription screen only. It never grants access.
function hasCurrentPlanHint(){const plan=$();return !!plan && plan.plan==='pro' && Date.parse(plan.validUntil)>Date.now();}
function display(){
  try{if(T())return 'pro';const user=c(),token=readToken(user);
    if(current(owner) && ((denied?.owner===owner && denied.token===token) ||
       (confirmed?.owner===owner && confirmed.token===token && confirmed.until<=Date.now())))return 'free';
    if(user)return N()||hasCurrentPlanHint()||token?'unknown':'free';
    for(let i=0;i<r.localStorage.length;i++){const key=r.localStorage.key(i)||'';if(key.startsWith(tokenPrefix)||key.startsWith(U))return 'unknown';}
  }catch{return 'unknown';}return 'free';
}
M();
r.VildaProAccess={__vildaProAccess:true,hasAccess:T,getSnapshot:$,hasCurrentPlanHint,setPlan:z,invalidateCache:q,proDisplayHint:N,getDisplayState:display,
  isRenewing,waitForRenewal,pauseView,guardView,ensureEntitled,refreshEntitlement,verifyToken,
  prepareReplacement,scheduleForPane,storeEntitlementToken(token){
    const scope=activeSession();if(!scope)return;
    if(!token || typeof token!=='string'){clearToken(scope.user,false);return;}
    if(token!==readToken(scope.user)){scope.revision++;denied=null;writeToken(scope.user,token);}
    ensureEntitled();
  },clearEntitlementToken(user){clearToken(user||session(),true);}};
const sync=()=>{ensureEntitled();schedule(0);};
const sessionChanged=()=>{
  const previous=owner,scope=activeSession();
  ensureEntitled();if(scope && (scope!==previous || !lastFetch))schedule(150);
};
try{
  // The vault advances its session generation in a separate synchronous unlock
  // listener. Capture the settled generation, independently of listener order.
  r.VildaVault?.onUnlock?.(()=>{Promise.resolve().then(sessionChanged).catch(()=>{});});
  r.VildaVault?.onLock?.(()=>{forgetSession();emit();});
  r.addEventListener?.('storage',event=>{if(!event.key||event.key===tokenPrefix+session())ensureEntitled();});
  r.addEventListener?.('focus',sync);r.document?.addEventListener?.('visibilitychange',()=>{if(!r.document.hidden)sync();});
  r.document?.addEventListener?.('vilda:session-changed',sessionChanged);r.setInterval?.(()=>schedule(0),1200000);
}catch{}
ensureEntitled();schedule(1500);
refreshGrowth = installGrowthMode(r, () => confirmed?.until);

// A results preference never selects the owner of the growth history. Start
// and standalone calculators use the same local proof, including offline.
function installGrowthMode(w, expires) {
  'use strict';
  const doc = w.document;
  if (!doc || w.VildaGrowthMode) return;
  const guest = {};
  let selected = 'pending', owner = null, view = null, previous = null;
  let expiryTimer = null, warningTimer = null, awaitingOwner = null;

  // A pane that started before the shell entered guest mode keeps its own
  // flag (see ios26-ui.js). With its vault locked it follows the shell.
  function shellGuest() {
    try { return w.top !== w && w.top.VildaGuestMode === true; } catch { return false; }
  }

  function account() {
    try {
      if (!w.VildaAuthUI?.isBootReady?.()) return null;
      const vault = w.VildaVault;
      if (!vault?.isUnlocked?.()) return w.VildaAuthUI.isGuestMode?.() === true || shellGuest() ? guest : null;
      const user = vault.getCurrentUser()?.userId;
      if (!user) return null;
      if (owner?.vault === vault && owner.user === user &&
          (!owner.scope || vault.assertSyncOperationSession(owner.scope) === true)) return owner;
      return {vault, user, scope: vault.captureSyncOperationSession?.()};
    } catch { return null; }
  }

  function plan(who) {
    if (!who) return 'pending';
    if (who === guest) return 'free';
    const access = w.VildaProAccess;
    try {
      if (access?.isRenewing?.()) return 'pending';
      if (access?.hasAccess?.() === true) return 'pro';
      return access?.getDisplayState?.() === 'free' ? 'free' : 'pending';
    } catch { return 'pending'; }
  }

  function mode() {
    const who = account();
    if (!who || who !== owner || selected !== plan(who)) return 'pending';
    return selected;
  }

  function notify() {
    if (previous?.mode === selected && previous.owner === owner) return;
    previous = {mode: selected, owner};
    if (typeof CustomEvent !== 'undefined') {
      doc.dispatchEvent?.(new CustomEvent('vilda:growth-mode-changed', {detail: {mode: selected}}));
    }
  }

  function unmount() {
    const old = view;
    view = null;
    if (!old) return;
    old.abort.abort();
    if (!old.paused) old.form?.remove();
    old.script.remove();
  }

  function attachFreeForm(marker, form) {
    marker.after(form);
    // On phones the initial layout has already moved the other cards out
    // of the hidden desktop column. Include this late card in the same pass.
    w.repositionSingleColumnResults?.(true);
  }

  function mount(marker) {
    const src = marker.dataset.src;
    if (!/^growth-basic-module\.js\?v=\d+$/.test(src)) return;
    const script = doc.createElement('script');
    const item = view = {script, abort: new AbortController()};
    // A delayed script from another account cannot initialize this form.
    script.mountVildaFree = start => {
      if (item !== view) return;
      if (account() !== owner || plan(owner) !== 'free') {
        unmount();
        refresh();
        return;
      }
      const form = marker.content.firstElementChild.cloneNode(true);
      attachFreeForm(marker, form);
      item.form = form;
      selected = 'free';
      try {
        start(() => view === item && mode() === 'free', item.abort.signal);
      } catch (error) {
        selected = 'pending';
        unmount();
        throw error;
      }
      if (item === view) notify();
    };
    script.onerror = () => {
      if (item !== view) return;
      unmount();
      w.VildaDymek?.pokaz?.('Nie udało się otworzyć obliczeń wzrostowych. Odśwież stronę.', {ton: 'blad'});
    };
    script.src = src;
    doc.head.appendChild(script);
  }

  function updatePlanWarning(who, next) {
    // Match the eight-second grace period of the DocPro gate. A delayed
    // check must never activate Free or authorize a write to an older draft.
    const waiting = next === 'pending' && who && !w.VildaProAccess?.isRenewing?.() ? who : null;
    if (waiting === awaitingOwner) return;
    if (warningTimer) w.clearTimeout(warningTimer);
    awaitingOwner = waiting;
    if (!waiting) return;
    warningTimer = w.setTimeout(() => {
      warningTimer = null;
      if (account() !== waiting || plan(waiting) !== 'pending' || w.VildaProAccess?.isRenewing?.()) return;
      if (doc.hidden || w.frameElement?.closest?.('[hidden]')) {
        awaitingOwner = null;
        return;
      }
      w.VildaDymek?.pokaz?.('Nie udało się potwierdzić planu konta. Sprawdź połączenie z internetem i odśwież stronę, aby wczytać historię wzrastania.',
        {ton:'info', czas:12000});
    }, 8000);
  }

  function refresh() {
    const who = account(), next = plan(who);
    updatePlanWarning(who, next);
    if (owner !== who || next === 'pro') {
      selected = 'pending';
      unmount();
    }
    owner = who;
    // Pending checks must not discard an existing Free draft. Its event
    // callbacks also re-check mode and ownership before touching any data.
    const marker = next === 'free' && doc.getElementById?.('vildaGrowthFree');
    if (next === 'pending' && view && !view.form) unmount();
    if (next === 'pending' && view?.form && !view.paused) {
      view.form.remove();
      view.paused = true;
    } else if (marker && view?.paused) {
      attachFreeForm(marker, view.form);
      view.paused = false;
    }
    selected = marker && !view?.form ? 'pending' : next;
    if (marker && !view) mount(marker);
    notify();
    if (expiryTimer) w.clearTimeout(expiryTimer);
    expiryTimer = null;
    const until = expires();
    if (who && next === 'pro' && until > Date.now()) {
      expiryTimer = w.setTimeout(refresh, Math.min(2147483647, until - Date.now() + 1));
    }
  }

  w.VildaGrowthMode = Object.freeze({
    free: () => mode() === 'free',
    pro: () => mode() === 'pro',
    pending: () => mode() === 'pending',
  });
  for (const name of ['vilda:auth-boot-settled', 'vilda:auth-hidden', 'vilda:auth-loaded',
    'vilda:guest-mode-changed', 'vilda:session-changed', 'vildaProAccessChanged', 'vildaProRenewalChanged']) {
    doc.addEventListener?.(name, refresh);
  }
  w.addEventListener?.('pageshow', refresh);
  w.addEventListener?.('focus', refresh);
  // The shell's guest choice reaches its panes as the tab's shared flag.
  w.addEventListener?.('storage', event => { if (!event.key || event.key === 'VildaGuestMode') refresh(); });
  w.addEventListener?.('online', refresh);
  w.VildaVault?.onLock?.(refresh);
  w.VildaVault?.onUnlock?.(() => Promise.resolve().then(refresh));
  refresh();
  return refresh;
}
})(typeof window!=='undefined'?window:this);
