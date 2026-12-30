import { beforeAll, describe, expect, it, vi } from 'vitest';
import { appSrc, funkcjaZ, zrodlo } from '../support/silnik-bmi.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

let script, signed;
const slot = '1'.repeat(64);
beforeAll(async () => {
  const keys = await crypto.subtle.generateKey({name:'ECDSA', namedCurve:'P-256'}, true, ['sign','verify']);
  const root = Buffer.from(await crypto.subtle.exportKey('raw', keys.publicKey)).toString('base64url');
  script = zrodlo('vilda_pro_access.js').replace(/const PUBLIC_KEY='[^']+';/, "const PUBLIC_KEY='" + root + "';");
  const body = Buffer.from(JSON.stringify({plan:'pro', slotId:slot, exp:Math.floor(Date.now()/1000)+3600})).toString('base64url');
  const signature = await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'}, keys.privateKey, new TextEncoder().encode(body));
  signed = body + '.' + Buffer.from(signature).toString('base64url');
});

function fixture({start=true, pro=false}={}) {
  const store = new Map(), scripts = [], forms = [], modes = [], locks = [];
  const state = {ready:false, guest:false, user:'fictional-growth-a', generation:1};
  const key = 'vilda-pro-token-v1:' + state.user;
  if (pro) store.set(key,signed);
  const marker = {
    dataset: {src:'growth-basic-module.js?v=1'},
    content: {firstElementChild:{cloneNode:()=>({remove:vi.fn()})}},
    after:form=>forms.push(form),
  };
  const doc = Object.assign(new EventTarget(), {
    getElementById:id=>start && id==='vildaGrowthFree' ? marker : null,
    createElement:()=>({remove:vi.fn()}), head:{appendChild:node=>scripts.push(node)},
  });
  const win = Object.assign(new EventTarget(), {
    document:doc, crypto, atob, btoa, repositionSingleColumnResults:vi.fn(),
    setTimeout:vi.fn(()=>42), clearTimeout:vi.fn(),
    localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},
    VildaAuthUI:{isGuestMode:()=>state.guest,isBootReady:()=>state.ready},
    VildaVault:{
      isUnlocked:()=>!!state.user, getCurrentUser:()=>({userId:state.user}), getEntitlementSlotId:async()=>slot,
      captureSyncOperationSession:()=>state.generation, assertSyncOperationSession:id=>state.generation===id,
      onLock:fn=>locks.push(fn),
    },
    VildaSyncIntegration:{serverContactAllowed:()=>false},
    fetch:vi.fn(),
  });
  doc.addEventListener('vilda:growth-mode-changed', e=>modes.push(e.detail.mode));
  new Function('window',script)(win);
  const emit = type => doc.dispatchEvent(new CustomEvent(type));
  const run = script => {
    doc.currentScript = script;
    new Function('window','document',zrodlo('growth-basic-module.js'))(win,doc);
    doc.currentScript = null;
  };
  function boot() {state.ready=true;emit('vilda:auth-boot-settled');}
  function lock() {state.generation++;state.user=null;locks.forEach(fn=>fn());}
  return {win,api:win.VildaGrowthMode,state,emit,run,boot,lock,forms,scripts,modes,key,store};
}

describe('Wybór źródła historii wzrastania', () => {
  it('podczas rozruchu i sprawdzania podpisu offline nie pobiera Free, preferencja wyników nie przełącza planu', async () => {
    const {win,api,boot,scripts,forms,emit}=fixture({pro:true});
    expect(api.pending()).toBe(true);
    boot();
    expect(api.pending()).toBe(true);
    expect(await win.VildaProAccess.ensureEntitled()).toBe(true);
    expect(api.pro()).toBe(true);
    win.professionalMode=false;
    emit('vildaResultsModeChanged');
    expect(api.free()).toBe(false);
    expect(scripts).toEqual([]);
    expect(forms).toEqual([]);
    expect(win.repositionSingleColumnResults).not.toHaveBeenCalled();
    expect(win.fetch).not.toHaveBeenCalled();
    expect(win).not.toHaveProperty('basicGrowthData');
  });

  it('odłącza Free przed aktywacją PRO i unieważnia nawet wcześniej przechwyconą funkcję', async () => {
    const {win,api,boot,run,scripts,forms,modes}=fixture();
    boot();
    expect(api.pending()).toBe(true);
    run(scripts[0]);
    expect(api.free()).toBe(true);
    expect(forms).toHaveLength(1);
    const stale = win.calculateBasicGrowth;
    expect(typeof stale).toBe('function');
    win.basicGrowthData={measurements:[{height:123}]};
    win.VildaProAccess.storeEntitlementToken(signed);
    expect(api.free()).toBe(false);
    expect(await win.VildaProAccess.ensureEntitled()).toBe(true);
    expect(api.pro()).toBe(true);
    expect(forms[0].remove).toHaveBeenCalledOnce();
    expect(scripts[0].remove).toHaveBeenCalledOnce();
    expect(win).not.toHaveProperty('calculateBasicGrowth');
    expect(win).not.toHaveProperty('basicGrowthData');
    stale();
    expect(win).not.toHaveProperty('basicGrowthData');
    expect(modes.at(-1)).toBe('pro');
    win.VildaProAccess.clearEntitlementToken();
    expect(scripts).toHaveLength(2);
    run(scripts[1]);
    expect(api.free()).toBe(true);
    expect(win).not.toHaveProperty('basicGrowthData');
  });

  it('nie wykonuje spóźnionego ładowania po blokadzie, zmianie konta i zmianie sesji', () => {
    const {win,api,boot,run,scripts,forms,state,lock,emit}=fixture();
    boot();
    lock();
    run(scripts[0]);
    expect(api.pending()).toBe(true);
    expect(forms).toHaveLength(0);
    state.user='fictional-growth-b';
    emit('vilda:session-changed');
    state.generation++;
    run(scripts[1]);
    expect(forms).toHaveLength(0);
    emit('vilda:session-changed');
    run(scripts[2]);
    expect(api.free()).toBe(true);
    lock();
    expect(win).not.toHaveProperty('calculateBasicGrowth');
    state.guest=true;
    emit('vilda:guest-mode-changed');
    run(scripts[3]);
    expect(api.free()).toBe(true);
    expect(forms).toHaveLength(2);
  });

  it('odłącza szkic Free na czas weryfikacji i oddaje go tylko temu samemu kontu Free', async () => {
    const {win,api,boot,run,scripts,forms}=fixture();
    boot();
    run(scripts[0]);
    const original = win.basicGrowthData = { measurements: [{height:147}] };
    win.VildaProAccess.storeEntitlementToken('unknown');
    expect(api.pending()).toBe(true);
    expect(forms[0].remove).toHaveBeenCalledOnce();
    win.calculateBasicGrowth();
    expect(win.basicGrowthData).toBe(original);
    await win.VildaProAccess.ensureEntitled();
    win.VildaProAccess.clearEntitlementToken();
    expect(api.free()).toBe(true);
    expect(forms[1]).toBe(forms[0]);
    expect(win.repositionSingleColumnResults.mock.calls).toEqual([[true],[true]]);
    expect(win.basicGrowthData).toBe(original);
    expect(scripts).toHaveLength(1);
  });

  it('w osobnej ramce nie montuje formularza Free i czeka podczas odnowienia tokena', async () => {
    const {win,api,boot,store,key,scripts}=fixture({start:false,pro:true});
    boot();
    await win.VildaProAccess.ensureEntitled();
    expect(api.pro()).toBe(true);
    store.set(key,'unverified');
    expect(api.pending()).toBe(true);
    expect(api.free()).toBe(false);
    expect(await win.VildaProAccess.ensureEntitled()).toBe(false);
    expect(api.pending()).toBe(true);
    win.VildaProAccess.clearEntitlementToken();
    expect(api.free()).toBe(true);
    expect(scripts).toEqual([]);
  });

  it('pokazuje wskazówkę po przedłużonej weryfikacji bez przełączenia na Free', async () => {
    const {win,api,boot,key,store,scripts}=fixture();
    win.VildaDymek={pokaz:vi.fn()};
    store.set(key,'invalid');
    boot();
    await win.VildaProAccess.ensureEntitled();
    expect(win.VildaDymek.pokaz).not.toHaveBeenCalled();
    const [warn]=win.setTimeout.mock.calls.find(([,delay])=>delay===8000);
    warn();
    expect(win.VildaDymek.pokaz).toHaveBeenCalledOnce();
    expect(api.pending()).toBe(true);
    expect(scripts).toEqual([]);
    win.VildaProAccess.clearEntitlementToken();
    expect(scripts).toHaveLength(1);
    warn();
    expect(win.VildaDymek.pokaz).toHaveBeenCalledOnce();
  });

  it('zachowuje identyfikator i datę w lustrze spożycia, a niezależnego pomiaru o tych samych wartościach nie zmienia', () => {
    const win={VildaGrowthMode:{pro:()=>true}, document:{}};
    const row=(values,dataset={})=>({
      dataset, getAttribute:()=>null,
      querySelector:selector=>values[selector]??={value:''},
    });
    const data={'.adv-age-years':{value:'11'},'.adv-age-months':{value:'1'},
      '.adv-height':{value:'143'},'.adv-weight':{value:'39'}};
    const source=row(data,{measurementUid:'m-source',measurementDate:'2026-09-10'}), mirror=row({});
    loadBrowserScript('vilda_advanced_growth.js',win);
    const copy=win.VildaAdvancedGrowth.syncAdvancedIntakeAdvancedRowToHistoryRow;
    expect(copy(source,{targetRow:mirror,skipPairing:true})).toBe(true);
    expect(mirror.dataset).toEqual(source.dataset);
    win.vildaIntakeObservationMetadata=new Function('window',funkcjaZ(appSrc,'vildaIntakeObservationMetadata') +
      ';return vildaIntakeObservationMetadata;')(win);
    loadBrowserScript('vilda_estimated_intake.js',win);
    const [read]=win.VildaEstimatedIntake.readIntakeRows({document:{querySelectorAll:()=>[mirror]}});
    expect(read).toMatchObject({uid:'m-source',dateISO:'2026-09-10',height:143,weight:39});
    mirror.dataset.measurementUid='m-independent';
    expect(copy(source,{targetRow:mirror,skipPairing:true})).toBe(false);
    expect(mirror.dataset.measurementUid).toBe('m-independent');
    mirror.dataset.ghId='fictional-gh-1';
    expect(win.vildaIntakeObservationMetadata(mirror).ghId).toBe('fictional-gh-1');
    mirror.dataset.locked='true';
    expect(win.vildaIntakeObservationMetadata(mirror)).toEqual({});
  });

  it('identyczne wymiary bieżące nie usuwają odrębnego pomiaru PRO lub oznaczenia GH', () => {
    const win = { VildaGrowthMode: { pro: () => true }, document: {} };
    loadBrowserScript('vilda_advanced_growth.js', win);
    const api = win.VildaAdvancedGrowth;
    const current = { ageMonths: 108, height: 135, weight: 29.1 };
    const fields = { '.adv-age-years': '9', '.adv-age-months': '0', '.adv-height': '135', '.adv-weight': '29.1',
      '.intake-ageY': '9', '.intake-ageM': '0', '.intake-ht': '135', '.intake-wt': '29.1' };
    const row = { dataset: {}, getAttribute: () => null, querySelector: key => ({ value: fields[key] || '' }) };
    for (const duplicate of [api.advIntakeAdvancedHistoryRowDuplicatesCurrentBasics, api.advIntakeIntakeHistoryRowDuplicatesCurrentBasics]) {
      row.dataset = {};
      expect(duplicate(row, current)).toBe(true);
      row.dataset.measurementUid = 'm-other';
      expect(duplicate(row, current)).toBe(false);
      row.dataset = { measurementDate: '2022-06-17' };
      expect(duplicate(row, current)).toBe(false);
    }
    const restore = new Function('window', funkcjaZ(appSrc, 'vildaIntakeObservationMetadata') +
      funkcjaZ(appSrc, 'vildaRestoreIntakeObservation') + ';return vildaRestoreIntakeObservation;')(win);
    row.dataset = {};
    restore(row, { uid: 'm-therapy', ghSync: true, visitId: 'earlier', snapshotId: 'prior' });
    expect(row.dataset).toMatchObject({ measurementUid: 'm-therapy', ghSync: 'true', visitId: 'earlier', snapshotId: 'prior' });
  });

  it('pierwsza korekta starszego pomiaru aktualizuje wyłącznie jego własną kopię utworzoną podczas odtworzenia', () => {
    const restore = {token:{}, presence:{advanced:true, intake:false}};
    const win = {VildaGrowthMode:{pro:()=>true},document:{},vildaCurrentGrowthHistoryRestore:()=>restore};
    loadBrowserScript('vilda_advanced_growth.js',win);
    const {backfillAdvancedIntakeHistoryRowFromAdvancedRow:fill,
      syncAdvancedIntakeAdvancedRowToHistoryRow:sync}=win.VildaAdvancedGrowth;
    const row=(values={})=>({
      dataset:{advIntakeSyncId:'pair-1'},getAttribute:()=>null,
      querySelector:key=>values[key]??={value:''},
    });
    function restoreAndEdit() {
      const source=row({'.adv-age-years':{value:'9'},'.adv-age-months':{value:'0'},
        '.adv-height':{value:'128.6'},'.adv-weight':{value:'29.1'}});
      const mirror=row();
      expect(fill(source,mirror)).toBe(true);
      expect(mirror.dataset.measurementUid).toBeUndefined();
      expect(Number(mirror.querySelector('.intake-wt').value)).toBe(29.1);
      source.dataset.measurementUid='m-edit';
      source.querySelector('.adv-weight').value='20';
      return {source,mirror};
    }
    const {source,mirror}=restoreAndEdit();
    const independent=restoreAndEdit();
    const copy=(source,targetRow)=>sync(source,{targetRow,skipPairing:true});
    expect(copy(source,independent.mirror)).toBe(false);
    expect(copy(source,mirror)).toBe(true);
    expect(mirror.dataset.measurementUid).toBe('m-edit');
    expect(Number(mirror.querySelector('.intake-wt').value)).toBe(20);
    restore.token={};
    expect(copy(independent.source,independent.mirror)).toBe(false);
    expect(independent.mirror.dataset.measurementUid).toBeUndefined();
    expect(Number(independent.mirror.querySelector('.intake-wt').value)).toBe(29.1);
    restore.presence.intake=true;
    const separate=restoreAndEdit();
    expect(copy(separate.source,separate.mirror)).toBe(false);
  });

  it('wstrzymuje zależne wyniki i pozostawia metadane rzeczywistego pomiaru do przeglądu', () => {
    const results={textContent:'stare tempo',style:{}};
    const win={document:{getElementById:key=>key==='advResults'?results:null,querySelectorAll:()=>[]},VildaGrowthHistory:{pending:()=>true},
      advancedGrowthTrajectory:{velocity:{alarm:true}},advancedGrowthData:{growthVelocity:8}};
    const rows=[{ageMonths:133,height:142,weight:38,dateISO:'2026-09-11',uid:'fictional-measurement'}];
    loadBrowserScript('vilda_advanced_growth.js',win);
    const calculate=vi.fn();
    // P-STRATEGIA-DOMYSLNA: plan diety traci dawne tempo od razu, a ta sama niepełna historia nie zamawia następnego przeliczenia.
    win.debouncedUpdate=vi.fn();
    const oblicz=()=>win.VildaAdvancedGrowth.calculateGrowthAdvanced({global:win,resultsEl:results,
      collectAdvancedMeasurements:()=>rows,getAgeDecimal:()=>11,velocityCmPerYear:calculate});
    oblicz();
    oblicz();
    expect(win.debouncedUpdate).toHaveBeenCalledTimes(1);
    expect(calculate).not.toHaveBeenCalled();
    expect(win.advancedGrowthData).toEqual({measurements:rows,historyPending:true});
    expect(win.advancedGrowthTrajectory).toBeNull();
    expect(results.textContent).toContain('Historia pomiarów jest niepełna');
  });

  it('przydziela UID w edytorze natywnym wyłącznie po świadomym wpisaniu nowego pomiaru', () => {
    const next=vi.fn(()=>'fictional-uid');
    const win={VildaGrowthMode:{pro:()=>true},VildaDataImportExport:{newMeasurementUid:next}};
    const listeners={};
    const fields={'.adv-age-years':'11','.adv-age-months':'1'};
    const row={dataset:{},hasAttribute:()=>false,querySelector:key=>({value:fields[key]})};
    const bind=new Function('window', funkcjaZ(appSrc,'vildaBindNewGrowthObservation')+';return vildaBindNewGrowthObservation;')(win);
    bind({addEventListener:(name,fn)=>{listeners[name]=fn;}});
    const send=(type,isTrusted=true)=>listeners[type]({type,isTrusted,target:{closest:()=>row}});
    send('focusin');
    send('input');
    expect(next).not.toHaveBeenCalled();
    fields['.adv-height']='146';
    send('input',false);
    expect(next).not.toHaveBeenCalled();
    send('input');
    fields['.adv-weight']='34';
    send('change');
    expect(row.dataset.measurementUid).toEqual('fictional-uid');
    expect(next).toHaveBeenCalledOnce();
  });
});
