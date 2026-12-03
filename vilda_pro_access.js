(function(r){"use strict";if(!r||r.VildaProAccess&&r.VildaProAccess.__vildaProAccess)return;var Y="vilda-pro-plan-v1:",O="vilda-pro-plan-v1",j="vilda-vault-session-v2";function c(){try{var e=r.VildaVault,t=e&&typeof e.getCurrentUser=="function"?e.getCurrentUser():null;if(t&&t.userId)return t.userId}catch{}try{var n=r.sessionStorage&&r.sessionStorage.getItem(j);if(n){var a=JSON.parse(n);if(a&&a.userId)return a.userId}}catch{}return null}function y(e){return e?Y+e:null}function M(){try{if(!r.localStorage)return;var e=r.localStorage.getItem(O);if(!e)return;try{var t=JSON.parse(e);if(t&&typeof t=="object"&&t.userId){var n=y(t.userId);n&&!r.localStorage.getItem(n)&&r.localStorage.setItem(n,e)}}catch{}r.localStorage.removeItem(O)}catch{}}function D(){try{var e=c(),t=y(e);if(!t)return null;var n=r.localStorage&&r.localStorage.getItem(t);if(!n)return null;var a=JSON.parse(n);return!a||typeof a!="object"?null:a}catch{return null}}function W(e){try{if(!r.localStorage)return;var t=y(e.userId);if(!t)return;var n={plan:e.plan||null,validUntil:e.validUntil||null,activatedAt:e.activatedAt||null,userId:e.userId,cachedAt:new Date().toISOString()};r.localStorage.setItem(t,JSON.stringify(n))}catch{}}function G(e){try{if(!r.localStorage)return;var t=e||c(),n=y(t);if(!n)return;r.localStorage.removeItem(n)}catch{}}var U="vilda-pro-ui-hint-v1:",Q=720*60*60*1e3;function K(e){return e?U+e:null}function p(e){try{if(!r.localStorage)return;var t=K(c());if(!t)return;e?r.localStorage.setItem(t,JSON.stringify({pro:!0,until:Date.now()+Q})):r.localStorage.removeItem(t)}catch{}}function N(){try{var e=K(c());if(!e||!r.localStorage)return!1;var t=r.localStorage.getItem(e);if(!t)return!1;var n=JSON.parse(t);return!!(n&&n.pro===!0&&typeof n.until=="number"&&n.until>Date.now())}catch{return!1}}function $(){return D()}function z(e,t,n){var a=c();W({plan:e,validUntil:t||null,activatedAt:n||new Date().toISOString(),userId:a});try{p(e==="pro")}catch{}try{r.document&&r.document.dispatchEvent(new CustomEvent("vildaProAccessChanged",{bubbles:!1,detail:{plan:e,validUntil:t||null}}))}catch{}}function q(e){G(e);try{r.document&&r.document.dispatchEvent(new CustomEvent("vildaProAccessChanged",{bubbles:!1,detail:{plan:null,validUntil:null}}))}catch{}}
// A plan hint may be displayed while the local P-256 proof is being checked.
// Executable access is bound to the unlocked account, its derived billing slot,
// the exact signed token and the signed expiry, including while offline.
const PUBLIC_KEY='BFkDQ-cH4kk9SpimL-fwKWyIWKg7vXxtatuDe2TmkP4X80ufE3cp721pVEmKj00f0nnTcOLN7XKyruWaXbrExlQ';
const tokenPrefix='vilda-pro-token-v1:';
let confirmed=null, checking=null, generation=0, timer=null, lastFetch=0, lastDisplay=false;
let publicKey=null, cryptoReady;
function session(){
  try { const vault=r.VildaVault;return vault?.isUnlocked()===true && vault.getCurrentUser()?.userId || null; } catch { return null; }
}
function readToken(user){try{return user && r.localStorage.getItem(tokenPrefix+user)||null;}catch{return null;}}
function emit(){
  const access=T();if(access===lastDisplay)return;
  lastDisplay=access;
  try{r.document.dispatchEvent(new CustomEvent('vildaProAccessChanged',{detail:{plan:access?'pro':null,validUntil:access?new Date(confirmed.until).toISOString():null}}));}catch{}
}
function T(){
  return !!confirmed && confirmed.vault===r.VildaVault && confirmed.user===session() && confirmed.until>Date.now() && confirmed.token===readToken(confirmed.user);
}
function invalidate(){generation++;checking=null;confirmed=null;emit();}
function changeToken(user,token){
  if(!user)return;
  try{if(token)r.localStorage.setItem(tokenPrefix+user,token);else r.localStorage.removeItem(tokenPrefix+user);}catch{}
  if(user===session())invalidate();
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
  const user=session(),token=readToken(user),vault=r.VildaVault,version=generation;
  if(!user||!token){confirmed=null;emit();return Promise.resolve(false);}
  if(T())return Promise.resolve(expectedSlot==null || expectedSlot===confirmed.slot);
  if(!checking || checking.token!==token || checking.user!==user){
    confirmed=null;emit();
    const task={user,token};checking=task;
    task.done=(async()=>{
      try{
        const slot=await localSlot(vault);
        if(typeof slot!=='string'||!slot||!await verifierReady())return false;
        const result=await verifyToken(token,slot);
        if(!result.valid||generation!==version||checking!==task||session()!==user||r.VildaVault!==vault||readToken(user)!==token)return false;
        confirmed={user,token,slot,vault,until:expiry(result.payload)};emit();return T();
      }catch{return false;}finally{if(checking===task)checking=null;}
    })();
  }
  return checking.done.then(ok=>ok && T() && (expectedSlot==null || expectedSlot===confirmed.slot));
}
function serverAllowed(){try{return r.VildaSyncIntegration?.serverContactAllowed?.()!==false;}catch{return false;}}
function schedule(delay,force){
  if(timer && !force)return;
  if(timer)r.clearTimeout(timer);
  try{timer=r.setTimeout(()=>{timer=null;if(serverAllowed())refreshEntitlement().catch(()=>{});},Math.max(delay,force?0:lastFetch+60000-Date.now()));}catch{}
}
async function refreshEntitlement(){
  const user=session(),vault=r.VildaVault,version=generation;
  const current=()=>user && session()===user && r.VildaVault===vault && version===generation;
  const unknown={ok:false,plan:'unknown'};
  try{
    if(!current())return unknown;
    const wait=Number(r.localStorage.getItem('vilda-sync-rl-until-v1'))-Date.now();
    if(wait>0)await new Promise(resolve=>{r.setTimeout(resolve,wait+1200);});
    if(!current())return unknown;
    const material=await vault.getSyncMaterial();if(!current()||!material?.slotId||!material.authToken)return unknown;
    const base=String(r.VILDA_SYNC_WORKER_URL||'https://vilda-sync.maciej-4b9.workers.dev').replace(/\/$/,'');
    lastFetch=Date.now();
    const response=await r.fetch(base+'/v1/slots/'+material.slotId+'/entitlement',{headers:{Authorization:'Bearer '+material.authToken}});
    if(!current()||!response.ok)return unknown;
    const data=r.VildaNetworkBody ? await r.VildaNetworkBody.json(response,r.VildaNetworkBody.limits.control) : await response.json();
    if(!current())return unknown;
    if(data?.plan==='free'){changeToken(user,null);p(false);return {ok:true,plan:'free'};}
    if(data?.plan!=='pro'||typeof data.token!=='string'){changeToken(user,null);p(false);return unknown;}
    const verified=await verifyToken(data.token,material.slotId);
    if(!current())return unknown;
    if(!verified.valid){changeToken(user,null);p(false);return {ok:false,plan:'free'};}
    changeToken(user,data.token);
    if(!await ensureEntitled(material.slotId))return unknown;
    p(true);return {ok:true,plan:'pro'};
  }catch{return unknown;}
}
// A legacy plan snapshot describes the subscription screen only. It never grants access.
function hasCurrentPlanHint(){const plan=$();return !!plan && plan.plan==='pro' && Date.parse(plan.validUntil)>Date.now();}
function display(){
  try{if(T())return 'pro';const user=c();if(user)return N()||hasCurrentPlanHint()||readToken(user)?'unknown':'free';
    for(let i=0;i<r.localStorage.length;i++){const key=r.localStorage.key(i)||'';if(key.startsWith(tokenPrefix)||key.startsWith(U))return 'unknown';}
  }catch{return 'unknown';}return 'free';
}
M();
r.VildaProAccess={__vildaProAccess:true,hasAccess:T,getSnapshot:$,hasCurrentPlanHint,setPlan:z,invalidateCache:q,proDisplayHint:N,getDisplayState:display,
  ensureEntitled,refreshEntitlement,verifyToken,storeEntitlementToken(token){changeToken(session(),typeof token==='string'?token:null);ensureEntitled();},
  clearEntitlementToken(user){changeToken(user||session(),null);}};
const sync=()=>{ensureEntitled();schedule(0,false);};
const sessionChanged=()=>{invalidate();ensureEntitled();schedule(150,!T());};
try{r.VildaVault?.onUnlock?.(sessionChanged);r.VildaVault?.onLock?.(invalidate);
  r.addEventListener?.('storage',event=>{if(!event.key||event.key===tokenPrefix+session()){invalidate();ensureEntitled();}});
  r.addEventListener?.('focus',sync);r.document?.addEventListener?.('visibilitychange',()=>{if(!r.document.hidden)sync();});
  r.document?.addEventListener?.('vilda:session-changed',sessionChanged);r.setInterval?.(()=>schedule(0,false),1200000);
}catch{}
ensureEntitled();schedule(1500,false);
})(typeof window!=='undefined'?window:this);
