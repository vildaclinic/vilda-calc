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
function browser(){
  const state={user:'fictional-one',slot:billingSlot},localStorage=storage(),sessionStorage=storage();
  const win={crypto,atob,btoa,addEventListener(){},localStorage,sessionStorage,document:{readyState:'loading',addEventListener(){},dispatchEvent(){},getElementById:vi.fn()},fetch:vi.fn(),
    VildaVault:{isUnlocked:()=>!!state.user,getCurrentUser:()=>({userId:state.user}),getEntitlementSlotId:async()=>state.slot,
      getSyncMaterial:async()=>({slotId:state.slot,authToken:'fictional-test-only'})}};
  // Use a test-generated trust root in this VM; no key/plan switch ships in the browser API.
  const script=source('vilda_pro_access.js').replace(/const PUBLIC_KEY='[^']+';/,`const PUBLIC_KEY='${pin}';`);
  new Function('window',script)(win);
  return {state,win,access:win.VildaProAccess,cache:user=>'vilda-pro-token-v1:'+user};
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
    try{expect(access.hasAccess()).toBe(false);expect(generate).toThrow();}finally{clock.mockRestore();}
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
