import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {loadBrowserScript} from '../support/load-browser-script.mjs';

const start = Date.parse('2026-12-01T10:00:00Z');
const advance = ms => vi.advanceTimersByTimeAsync(ms);
function events() {
  const listeners = new Map();
  return {
    addEventListener(type,fn) { if (!listeners.has(type)) listeners.set(type,[]); listeners.get(type).push(fn); },
    emit(type,fields={}) { for (const fn of listeners.get(type) || []) fn({type,...fields}); },
    dispatchEvent(event) { this.emit(event.type,event); },
  };
}
function fixture({status=async()=>({active:true}),epoch=true,mode='local',protectedWorkspace=false,embedded=false}={}) {
  const session={user:'fikcyjny-odbiorca',epoch,protectedWorkspace}, hooks=events(), child=events();
  const doc=Object.assign(events(),{readyState:'complete',hidden:false,querySelectorAll:()=>[{tagName:'IFRAME',contentDocument:child}]});
  const store=new Map([['vilda-sync-enabled-v1','true']]);
  const storage={getItem:k=>store.get(k) ?? null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
  const vault={
    getCurrentUser:()=>({userId:session.user}),isUnlocked:()=>!!session.user,
    epochSyncRequired:()=>session.epoch,getSyncEpochStatus:vi.fn(status),
    isEphemeralMode:()=>mode==='ephemeral',isCloudOnlyMode:()=>mode==='cloud-only',
    selectPatientClinicalRoute:()=>({mode:session.protectedWorkspace?'protected-workspace':'legacy',writeAvailable:session.protectedWorkspace}),
    onLock:fn=>hooks.addEventListener('lock',fn),onUnlock:fn=>hooks.addEventListener('unlock',fn),
  };
  const pulls=[],library=vi.fn(),receive=vi.fn(async()=>({action:'up-to-date'}));
  const sync={syncPull(options){pulls.push({time:Date.now()-start,fast:!!options?.personalEpochPoll});return receive(options);},
    syncFull:async()=>({}),continueTemplateLibrarySync:library,onSyncStart(){},onSyncComplete(){},onSyncError(){}};
  const win=Object.assign(events(),{document:doc,localStorage:storage,sessionStorage:storage,navigator:{onLine:true},
    VildaVault:vault,VildaSync:sync,VildaNoweUrzadzenie:{przejmujeStart:()=>true},setInterval,clearInterval,setTimeout,clearTimeout});
  win.self=win;win.top=embedded ? {} : win;
  loadBrowserScript('vilda_sync_integration.js',win);
  return {win,child,doc,vault,session,hooks,store,library,pulls,receive,fast:()=>pulls.filter(x=>x.fast).map(x=>x.time)};
}
describe('odbiór osobistej kartoteki V4',()=>{
  beforeEach(()=>{vi.useFakeTimers();vi.setSystemTime(start);});
  afterEach(()=>vi.useRealTimers());

  it.each(['settings','storage','lock'])('po wyłączeniu nie wznawia dawnego odczytu (%s)',async source=>{
    const f=fixture();
    await advance(5000);
    const old=f.receive.mock.calls[0][0].automaticPullCurrent;
    expect(old()).toBe(true);
    if(source==='settings'){
      f.win.VildaSyncIntegration.setSyncEnabled(false);
      expect(old()).toBe(false);
      f.win.VildaSyncIntegration.setSyncEnabled(true);
    } else if(source==='storage'){
      const key='vilda-sync-enabled-v1';
      f.store.set(key,'false');
      expect(old()).toBe(false);
      f.store.set(key,'true');
      f.win.emit('storage',{key,newValue:'false'});
      f.win.emit('storage',{key,newValue:'true'});
    } else {
      f.hooks.emit('lock');
      f.hooks.emit('unlock');
    }
    expect(old()).toBe(false);
    await advance(10000);
    expect(f.receive.mock.calls.length).toBeGreaterThan(1);
    expect(f.receive.mock.calls.at(-1)[0].automaticPullCurrent()).toBe(true);
  });

  it.each(['local','cloud-only','ephemeral'])('co 5 s, po dwóch minutach bez czynności co 20 s (%s)',async mode=>{
    const f=fixture({mode});
    await advance(155000);
    expect(f.fast()).toEqual([...Array.from({length:23},(_,i)=>(i+1)*5000),135000,155000]);
    expect(f.vault.getSyncEpochStatus).toHaveBeenCalledTimes(1);
    expect(f.library).toHaveBeenCalledTimes(15);
    expect(f.pulls.filter(x=>!x.fast)).toHaveLength(mode==='cloud-only'?1:0);
  });

  it('uwzględnia pracę w bieżącej i nowo wczytanej ramce, bez sztucznej aktywności',async()=>{
    const f=fixture();
    await advance(136000);
    f.doc.emit('input',{isTrusted:false});
    f.child.emit('keydown',{isTrusted:false});
    await advance(5000);
    expect(f.fast().at(-1)).toBe(135000);
    f.child.emit('keydown',{isTrusted:true});
    await advance(5000);
    expect(f.fast().slice(-2)).toEqual([141000,146000]);
    await advance(131000);
    const frame=events();
    f.doc.emit('load',{target:{tagName:'IFRAME',contentDocument:frame}});
    const before=f.fast().length;
    frame.emit('pointerdown',{isTrusted:true});
    await advance(5000);
    expect(f.fast().length).toBeGreaterThan(before);
  });

  it('wznawia natychmiast po fokusie i widoczności, wyrównuje zegar po pobraniu w innej chwili',async()=>{
    const f=fixture();
    await advance(5001);
    f.win.emit('focus');
    await advance(4999);
    expect(f.pulls).toEqual([{time:5000,fast:true},{time:5001,fast:false}]);
    await advance(1);
    expect(f.fast()).toEqual([5000,10001]);
    f.doc.hidden=true;f.doc.emit('visibilitychange');
    await advance(21000);
    expect(f.pulls).toHaveLength(3);
    f.doc.hidden=false;f.doc.emit('visibilitychange');
    await advance(5000);
    expect(f.pulls.slice(-2)).toEqual([{time:31001,fast:false},{time:36001,fast:true}]);
  });

  it('przestrzega blokady, braku połączenia, wyłączenia sync i terminu 429',async()=>{
    const f=fixture();
    await advance(5000);
    f.win.navigator.onLine=false;f.win.emit('offline');f.win.emit('focus');
    await advance(21000);
    expect(f.pulls).toHaveLength(1);
    f.win.navigator.onLine=true;f.win.emit('online');
    f.store.set('vilda-sync-rl-until-v1',String(Date.now()+11700));
    await advance(11699);
    expect(f.pulls).toHaveLength(1);
    await advance(1);
    expect(f.fast().at(-1)).toBe(37700);
    f.win.VildaSyncIntegration.setSyncEnabled(false);
    await advance(20000);
    expect(f.pulls).toHaveLength(2);
    f.win.VildaSyncIntegration.setSyncEnabled(true);
    await advance(5000);
    expect(f.fast()).toHaveLength(3);
    f.session.user=null;f.hooks.emit('lock');
    await advance(30000);
    expect(f.pulls).toHaveLength(3);
  });

  it.each([{active:false},{active:true,erased:true},{active:true,relinkRequired:true}])(
    'bez aktualnego uprawnienia zachowuje podstawowy rytm (%j)',async status=>{
      const f=fixture({status:async()=>status});
      await advance(41000);
      expect(f.fast()).toEqual([]);
      expect(f.pulls.map(x=>x.time)).toEqual([10000,30000]);
      expect(f.vault.getSyncEpochStatus).toHaveBeenCalledTimes(1);
    });

  it.each(['retirementPending','started','temporary-read-failure'])('po zakończeniu przejścia lub przejściowej awarii wykrywa gotowy grant (%s)',async condition=>{
    const f=fixture();
    if (condition==='temporary-read-failure') f.vault.getSyncEpochStatus.mockRejectedValueOnce(Error('fikcyjny błąd pamięci'));
    else f.vault.getSyncEpochStatus.mockResolvedValueOnce({active:true,[condition]:true});
    await advance(41000);
    expect(f.vault.getSyncEpochStatus).toHaveBeenCalledTimes(2);
    expect(f.pulls[0]).toEqual({time:10000,fast:false});
    expect(f.fast()).toEqual([25000,30000,35000,40000]);
  });

  it.each(['hidden','disabled','offline','lock'])('po czekaniu na blokadę innej karty sonda rezygnuje cicho (%s)',async condition=>{
    const f=fixture();
    loadBrowserScript('vilda_sync.js',f.win);
    const sync=f.win.VildaSync, starts=[],completed=[],errors=[];
    sync.onSyncStart(e=>starts.push(e));sync.onSyncComplete(e=>completed.push(e));sync.onSyncError(e=>errors.push(e));
    f.win.fetch=vi.fn(()=>{throw Error('nieoczekiwany odczyt sieci');});
    f.vault.getEpochSyncContext=async()=>({slotId:'a'.repeat(64),assertCurrent(){}});
    let release;
    f.win.navigator.locks={request:(_slot,_options,job)=>new Promise(resolve=>{release=()=>resolve(Promise.resolve().then(job));})};
    await advance(5100);
    expect(typeof release).toBe('function');
    if(condition==='hidden') { f.doc.hidden=true; f.doc.emit('visibilitychange'); }
    if(condition==='disabled') f.win.VildaSyncIntegration.setSyncEnabled(false);
    if(condition==='offline') {f.win.navigator.onLine=false; f.win.emit('offline');}
    if(condition==='lock') {f.session.user=null; f.hooks.emit('lock');}
    release();await advance(100);
    expect(f.win.fetch).not.toHaveBeenCalled();
    expect([starts,completed,errors]).toEqual([[],[],[]]);
  });

  it('odmowa odczytu zatrzymuje szybkie próby; nowy grant je wznawia',async()=>{
    const f=fixture();
    f.receive.mockRejectedValueOnce(Object.assign(new Error('fikcyjny'),{code:'SYNC_EPOCH_REPAIR_REQUIRED'}));
    await advance(41000);
    expect(f.fast()).toEqual([5000]);
    f.win.emit('vilda:sync-epoch-required');
    await advance(5000);
    expect(f.fast()).toEqual([5000,46000]);
  });

  it('spóźniona odpowiedź o gotowości innego konta nie ustawia nowego zegara',async()=>{
    let finish;
    const f=fixture({status:()=>new Promise(resolve=>{finish=resolve;})});
    await advance(100);
    f.session.user=null;f.hooks.emit('lock');
    f.vault.getSyncEpochStatus.mockResolvedValue({active:false});
    f.session.user='inne-konto';f.hooks.emit('unlock');
    finish({active:true});
    await advance(31000);
    expect(f.fast()).toEqual([]);
    expect(f.pulls.filter(x=>!x.fast)).toHaveLength(2);
  });

  it.each([{epoch:false},{protectedWorkspace:true},{embedded:true}])('pozostałe zegary nie dostają częstych pobrań (%j)',async options=>{
    const f=fixture(options);
    await advance(41000);
    expect(f.fast()).toEqual([]);
    expect(f.vault.getSyncEpochStatus).not.toHaveBeenCalled();
  });

  it('publiczny transport krótkiego odczytu sprawdza trasę i sesję po przygotowaniu',async()=>{
    const f=fixture();
    loadBrowserScript('vilda_sync.js',f.win);
    const run=vi.fn(async()=>({action:'up-to-date'}));
    f.win.VildaEpochSync={run};
    f.vault.preparePatientClinicalRoute=async()=>f.vault.selectPatientClinicalRoute();
    const poll=()=>f.win.VildaSync.syncPull({personalEpochPoll:()=>true});
    await poll();
    expect(run).toHaveBeenCalledTimes(1);
    f.session.epoch=false;
    await poll();
    f.session.epoch=true;f.session.protectedWorkspace=true;
    f.vault.syncPatientWorkspace=vi.fn();f.vault.getPatientWorkspaceStatus=vi.fn();
    await poll();
    expect(f.vault.syncPatientWorkspace).not.toHaveBeenCalled();
    f.session.protectedWorkspace=false;
    let unblock;
    f.vault.preparePatientClinicalRoute=()=>new Promise(resolve=>{unblock=resolve;});
    const pending=poll();f.session.user='inna-osoba';unblock({mode:'legacy'});
    await expect(pending).rejects.toMatchObject({code:'SESSION_CHANGED'});
    expect(run).toHaveBeenCalledTimes(1);
  });
});
