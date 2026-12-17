import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

const source=name=>readFileSync(new URL('../../'+name,import.meta.url),'utf8');
const billingSlot='1'.repeat(64),otherSlot='2'.repeat(64);
let key,pin;
beforeAll(async()=>{
  key=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
  pin=Buffer.from(await crypto.subtle.exportKey('raw',key.publicKey)).toString('base64url');
});
async function grant(slot=billingSlot,exp=Math.floor(Date.now()/1000)+3600){
  const data=Buffer.from(JSON.stringify({slotId:slot,plan:'pro',exp})).toString('base64url');
  const sig=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key.privateKey,new TextEncoder().encode(data));
  return data+'.'+Buffer.from(sig).toString('base64url');
}
function storage(){const rows=new Map();return {getItem:k=>rows.get(k)??null,setItem:(k,v)=>rows.set(k,String(v)),removeItem:k=>rows.delete(k),get length(){return rows.size;},key:i=>[...rows.keys()][i]};}
function browser(localStorage=storage(),lockedAtBoot=false){
  const state={user:lockedAtBoot?null:'fictional-one',slot:billingSlot,generation:0},sessionStorage=storage();
  const onUnlock=[],onLock=[];let nativeHook=false;
  const document=Object.assign(new EventTarget(),{readyState:'loading',getElementById:vi.fn()});
  const timers=new Map();let timerId=0;
  const win=Object.assign(new EventTarget(),{crypto,atob,btoa,localStorage,sessionStorage,document,fetch:vi.fn(),
    setTimeout(task,delay){timers.set(++timerId,{task,delay});return timerId;},clearTimeout(id){timers.delete(id);},
    VildaVault:{isUnlocked:()=>!!state.user,getCurrentUser:()=>({userId:state.user}),getEntitlementSlotId:async()=>state.slot,
      onUnlock:callback=>onUnlock.push(callback),onLock:callback=>onLock.push(callback),
      captureSyncOperationSession(){
        if(!nativeHook){nativeHook=true;onUnlock.push(()=>{state.generation++;});onLock.push(()=>{state.generation++;});}
        return {user:state.user,slot:state.slot,generation:state.generation};
      },
      assertSyncOperationSession:captured=>captured.generation===state.generation && captured.user===state.user && captured.slot===state.slot,
      getSyncMaterial:async()=>({slotId:state.slot,authToken:'fictional-test-only'})}});
  const plans=[];
  document.addEventListener('vildaProAccessChanged',event=>plans.push(event.detail.plan));
  // Use a test-generated trust root in this VM; no key/plan switch ships in the browser API.
  const script=source('vilda_pro_access.js').replace(/const PUBLIC_KEY='[^']+';/,`const PUBLIC_KEY='${pin}';`);
  new Function('window',script)(win);
  return {state,win,plans,timers,onUnlock,onLock,access:win.VildaProAccess,cache:user=>'vilda-pro-token-v1:'+user};
}
function epicrisis(win){new Function('self',source('vilda_epicrisis.js'))(win);return ()=>win.VildaEpicrisis.generate({sex:'F',ageYears:10},{diagnosis:'iss'});}

describe('potwierdzenie PRO w punkcie wykonania',()=>{
  it('wymaga ukończonej lokalnej weryfikacji podpisu i slotu przed generowaniem epikryzy, także offline',async()=>{
    const {state,win,access,cache}=browser();const generate=epicrisis(win);
    expect(access).not.toHaveProperty('__setTokenModeForTest');expect(access).not.toHaveProperty('__setPublicKeyForTest');
    access.setPlan('pro','2099-01-01');expect(access.getDisplayState()).toBe('unknown');
    expect(generate).toThrow(expect.objectContaining({code:'PRO_REQUIRED'}));
    new Function('window','document',source('vilda_epicrisis_ui.js'))(win,win.document);
    expect(win.VildaEpicrisisUI.show()).toBe(false);expect(win.document.getElementById).not.toHaveBeenCalled();
    const token=await grant();win.localStorage.setItem(cache(state.user),token);
    let release;win.VildaVault.getEntitlementSlotId=()=>new Promise(resolve=>{release=resolve;});
    const pending=access.ensureEntitled();expect(access.hasAccess()).toBe(false);expect(generate).toThrow();
    release(billingSlot);await expect(pending).resolves.toBe(true);expect(generate().text).toBeTruthy();expect(win.fetch).not.toHaveBeenCalled();
    const time=Date.now();const clock=vi.spyOn(Date,'now').mockReturnValue(time+3600001);
    try{expect(access.hasAccess()).toBe(false);expect(access.getDisplayState()).toBe('free');expect(generate).toThrow();}finally{clock.mockRestore();}
  });
  it('odrzuca obcy slot, wygasły podpis, brakujący plan oraz weryfikację ukończoną po zmianie konta',async()=>{
    const {state,win,access,cache}=browser();
    for(const token of [await grant(otherSlot),await grant(billingSlot,Math.floor(Date.now()/1000)-1),'']){
      win.localStorage.setItem(cache(state.user),token);expect(await access.ensureEntitled()).toBe(false);expect(access.hasAccess()).toBe(false);
    }
    win.localStorage.setItem(cache(state.user),await grant());let release;
    win.VildaVault.getEntitlementSlotId=()=>new Promise(resolve=>{release=resolve;});
    const pending=access.ensureEntitled();state.user='fictional-two';state.slot=otherSlot;release(billingSlot);
    expect(await pending).toBe(false);expect(access.hasAccess()).toBe(false);
  });
  it('stosuje serwerowe cofnięcie i nie przypisuje odpowiedzi z poprzedniej sesji nowemu użytkownikowi',async()=>{
    const {state,win,access,cache}=browser(),token=await grant();
    win.localStorage.setItem(cache(state.user),token);expect(await access.ensureEntitled()).toBe(true);
    win.fetch.mockResolvedValueOnce(Response.json({plan:'free'}));await expect(access.refreshEntitlement()).resolves.toEqual({ok:true,plan:'free'});
    expect(access.hasAccess()).toBe(false);expect(win.localStorage.getItem(cache(state.user))).toBe(null);
    let finish;win.fetch.mockImplementationOnce(()=> new Promise(resolve=>{finish=resolve;}));
    const pending=access.refreshEntitlement();await vi.waitFor(()=>expect(finish).toBeTypeOf('function'));
    state.user='fictional-two';state.slot=otherSlot;finish(Response.json({plan:'pro',token}));
    await expect(pending).resolves.toEqual({ok:false,plan:'unknown'});expect(win.localStorage.getItem(cache(state.user))).toBe(null);
  });
  it('powtarzane powiadomienia z tego samego pustego Gabinetu nie cofają praw i nie uruchamiają następnego odświeżenia',async()=>{
    const {state,win,plans,timers,access,cache}=browser();
    const token=await grant();win.localStorage.setItem(cache(state.user),token);
    expect(await access.ensureEntitled()).toBe(true);
    let finish;win.fetch.mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));
    const first=access.refreshEntitlement();
    const second=access.refreshEntitlement();
    await vi.waitFor(()=>expect(win.fetch).toHaveBeenCalledTimes(1));
    for(let i=0;i<3;i++)win.document.dispatchEvent(new Event('vilda:session-changed'));
    win.dispatchEvent(new Event('focus'));
    expect(access.hasAccess()).toBe(true);
    finish(Response.json({plan:'pro',token}));
    await expect(Promise.all([first,second])).resolves.toEqual([{ok:true,plan:'pro'},{ok:true,plan:'pro'}]);
    win.document.dispatchEvent(new Event('vilda:session-changed'));
    expect([...timers.values()]).toEqual([]);
    expect(plans).toEqual(['pro']);expect(win.fetch).toHaveBeenCalledTimes(1);
  });
  it('dwa aktywne okna sprawdzają odnowiony podpis tego samego konta bez pozornego cofnięcia lub wzajemnych pobrań',async()=>{
    const shared=storage(),a=browser(shared),b=browser(shared);
    const key=a.cache(a.state.user),first=await grant(),second=await grant();
    shared.setItem(key,first);
    expect(await Promise.all([a.access.ensureEntitled(),b.access.ensureEntitled()])).toEqual([true,true]);
    a.win.fetch.mockResolvedValueOnce(Response.json({plan:'pro',token:second}));
    expect(await a.access.refreshEntitlement()).toEqual({ok:true,plan:'pro'});expect(shared.getItem(key)).toBe(second);
    const storageEvent=()=>Object.assign(new Event('storage'),{key});
    let release;b.win.VildaVault.getEntitlementSlotId=()=>new Promise(resolve=>{release=resolve;});
    b.win.dispatchEvent(storageEvent());const checking=b.access.ensureEntitled();
    expect(b.access.hasAccess()).toBe(false);expect(b.access.getDisplayState()).toBe('unknown');
    release(billingSlot);await expect(checking).resolves.toBe(true);
    b.win.dispatchEvent(storageEvent());b.win.document.dispatchEvent(new Event('vilda:session-changed'));
    expect(a.plans).toEqual(['pro']);expect(b.plans).toEqual(['pro']);expect(b.win.fetch).not.toHaveBeenCalled();
    const wrong=await grant(otherSlot);shared.setItem(key,wrong);b.win.dispatchEvent(storageEvent());
    expect(b.access.hasAccess()).toBe(false);const invalid=b.access.ensureEntitled();release(billingSlot);
    await expect(invalid).resolves.toBe(false);expect(b.plans).toEqual(['pro',null]);
  });
  it('rozpoznaje zmianę przed storage i kończy pauzę tylko po zweryfikowaniu najnowszego podpisu',async()=>{
    const {state,win,plans,access,cache}=browser(),key=cache(state.user);
    const events=[];
    win.document.addEventListener('vildaProRenewalChanged',()=>events.push([access.isRenewing(),access.hasAccess()]));
    win.localStorage.setItem(key,await grant());
    expect(access.isRenewing()).toBe(false);
    expect(await access.ensureEntitled()).toBe(true);
    const first=Promise.withResolvers(),last=Promise.withResolvers();
    win.VildaVault.getEntitlementSlotId=vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(last.promise);
    win.localStorage.setItem(key,await grant());
    expect(access.hasAccess()).toBe(false);
    expect(access.isRenewing()).toBe(true);
    const stale=access.ensureEntitled();
    win.localStorage.setItem(key,await grant());
    const pending=access.ensureEntitled();
    first.resolve(billingSlot);
    expect(await stale).toBe(false);
    expect(events).toEqual([[true,false],[true,false]]);
    last.resolve(billingSlot);
    expect(await pending).toBe(true);
    expect(events.at(-1)).toEqual([false,true]);
    expect(plans).toEqual(['pro']);
  });
  it.each(['lock','remove','slot','error'])('nie wznawia po przerwaniu odnowienia (%s)',async reason=>{
    const {state,win,onLock,access,cache}=browser(),key=cache(state.user);
    win.localStorage.setItem(key,await grant());
    expect(await access.ensureEntitled()).toBe(true);
    const gate=Promise.withResolvers(),events=[];
    win.document.addEventListener('vildaProRenewalChanged',()=>events.push(access.isRenewing()));
    win.VildaVault.getEntitlementSlotId=()=>gate.promise;
    win.localStorage.setItem(key,await grant());
    const pending=access.ensureEntitled();
    expect(access.isRenewing()).toBe(true);
    if(reason==='lock'){state.user=null;onLock.forEach(fn=>fn());}
    if(reason==='remove'){win.localStorage.removeItem(key);win.dispatchEvent(Object.assign(new Event('storage'),{key}));}
    if(reason==='error')gate.reject(new Error('slot'));
    else gate.resolve(reason==='slot'?otherSlot:billingSlot);
    expect(await pending).toBe(false);
    expect(access.hasAccess()).toBe(false);
    expect(events).toEqual([true,false]);
  });
  it('rozstrzyga też powrót do tego samego potwierdzenia przed dostarczeniem zdarzeń storage',async()=>{
    const {state,win,access,cache}=browser(),key=cache(state.user),token=await grant();
    win.localStorage.setItem(key,token);
    expect(await access.ensureEntitled()).toBe(true);
    const end=vi.fn();
    win.document.addEventListener('vildaProRenewalChanged',end);
    win.localStorage.setItem(key,await grant());
    expect(access.isRenewing()).toBe(true);
    win.localStorage.setItem(key,token);
    win.dispatchEvent(Object.assign(new Event('storage'),{key}));
    expect(end).toHaveBeenCalledTimes(1);
    expect(access.hasAccess()).toBe(true);
    expect(access.isRenewing()).toBe(false);
  });
  it('jawne odświeżenie po zmianie tokenu w drugim oknie nie czeka na nieaktualne żądanie',async()=>{
    const {state,win,access,cache}=browser();const key=cache(state.user),first=await grant(),newer=await grant();
    win.localStorage.setItem(key,first);expect(await access.ensureEntitled()).toBe(true);
    let finish;win.fetch.mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));
    const stale=access.refreshEntitlement();await vi.waitFor(()=>expect(finish).toBeTypeOf('function'));
    win.localStorage.setItem(key,newer);win.dispatchEvent(Object.assign(new Event('storage'),{key}));
    win.fetch.mockResolvedValueOnce(Response.json({plan:'pro',token:newer}));
    expect(await access.refreshEntitlement()).toEqual({ok:true,plan:'pro'});
    finish(Response.json({plan:'free'}));expect(await stale).toEqual({ok:false,plan:'unknown'});
    expect(win.fetch).toHaveBeenCalledTimes(2);expect(access.hasAccess()).toBe(true);expect(win.localStorage.getItem(key)).toBe(newer);
  });
  it.each(['free','402'])('potwierdzone cofnięcie %s usuwa dawne wskazówki i odrzuca spóźnioną odpowiedź w drugim oknie',async denial=>{
    const shared=storage(),a=browser(shared),b=browser(shared),token=await grant();
    const key=a.cache(a.state.user);shared.setItem(key,token);a.access.setPlan('pro','2099-01-01');
    expect(await Promise.all([a.access.ensureEntitled(),b.access.ensureEntitled()])).toEqual([true,true]);
    let finish;b.win.fetch.mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));
    const pending=b.access.refreshEntitlement();await vi.waitFor(()=>expect(finish).toBeTypeOf('function'));
    a.win.fetch.mockResolvedValueOnce(denial==='free'?Response.json({plan:'free'}):new Response(null,{status:402}));
    expect(await a.access.refreshEntitlement()).toEqual({ok:true,plan:'free'});
    b.win.dispatchEvent(Object.assign(new Event('storage'),{key}));
    finish(Response.json({plan:'pro',token}));expect(await pending).toEqual({ok:false,plan:'unknown'});
    for(const device of [a,b]){expect(device.access.hasAccess()).toBe(false);expect(device.access.getDisplayState()).toBe('free');}
    expect(shared.getItem(key)).toBeNull();
  });
  it('na pierwszym i drugim odblokowaniu sprawdza ekran po podniesieniu generacji przez sejf, a odświeżenie dochodzi do serwera',async()=>{
    const {state,win,access,cache,onUnlock,onLock,timers}=browser(storage(),true);
    const user='fictional-one',token=await grant();win.localStorage.setItem(cache(user),token);
    expect(access.hasAccess()).toBe(false);expect(timers.size).toBe(0);
    for(let i=1;i<=2;i++){
      state.user=user;onUnlock.forEach(callback=>callback());
      await vi.waitFor(()=>expect(access.hasAccess()).toBe(true));
      const [id,timer]=[...timers][0];timers.delete(id);
      win.fetch.mockResolvedValueOnce(Response.json({plan:'pro',token}));timer.task();
      await vi.waitFor(()=>expect(win.fetch).toHaveBeenCalledTimes(i));
      expect(access.hasAccess()).toBe(true);
      state.user=null;onLock.forEach(callback=>callback());
      expect(access.hasAccess()).toBe(false);expect(await access.ensureEntitled()).toBe(false);expect(timers.size).toBe(0);
    }
  });
  it('ponowne użycie tego samego lokalnego id z innym slotem nie dziedziczy praw',async()=>{
    const {state,win,access,cache}=browser();win.localStorage.setItem(cache(state.user),await grant());
    expect(await access.ensureEntitled()).toBe(true);
    state.slot=otherSlot;expect(access.hasAccess()).toBe(false);
    win.document.dispatchEvent(new Event('vilda:session-changed'));
    expect(await access.ensureEntitled()).toBe(false);
  });
  it('publiczny sejf sprawdza właściciela trybu chmurowego, a po wygaśnięciu pozwala wrócić do trybu lokalnego',async()=>{
    const win={crypto,TextEncoder,TextDecoder,atob,btoa,localStorage:storage(),sessionStorage:storage(),setTimeout,clearTimeout,addEventListener(){},removeEventListener(){},document:{hidden:false,addEventListener(){},removeEventListener(){}}};
    win.self=win;win.top=win;win.window=win;
    loadBrowserScript('vilda_crypto.js',win);loadBrowserScript('vilda_vault.js',win);
    const vault=win.VildaVault,db=vault.createInMemoryAdapter();vault.setEphemeralMode(true);vault.setStorageAdapter(db);
    const options={iterations:1000,label:'Fikcyjna kartoteka PRO',deferServerContact:true};
    try{
      await expect(vault.createUser('Fictional#PRO!2026',{...options,storageMode:'cloud-only'})).rejects.toMatchObject({code:'PRO_REQUIRED'});
      expect(await db.listRegistry()).toEqual([]);
      const a=await vault.createUser('Fictional#PRO!2026',options);
      await expect(vault.setStorageMode(a.userId,'cloud-only')).rejects.toMatchObject({code:'PRO_REQUIRED'});
      expect(await vault.getStorageMode(a.userId)).toBe('local');
      win.VildaProAccess={hasAccess:()=>true};await vault.setStorageMode(a.userId,'cloud-only');
      expect(await vault.getStorageMode(a.userId)).toBe('cloud-only');
      await expect(vault.setStorageMode('fictional-other','cloud-only')).rejects.toMatchObject({code:'PRO_REQUIRED'});
      win.VildaProAccess={hasAccess:()=>false};await vault.setStorageMode(a.userId,'local');
      expect(await vault.getStorageMode(a.userId)).toBe('local');
    }finally{vault.lock();}
  });
});
