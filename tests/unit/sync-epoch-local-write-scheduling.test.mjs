import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {loadBrowserScript} from '../support/load-browser-script.mjs';

const tick = ms => vi.advanceTimersByTimeAsync(ms);
const localEdit = {patientId:'fikcyjna-karta',snapshotId:'fikcyjna-wizyta',isUpdate:true};
function windowFixture({epoch = true, mode = 'local', protectedWorkspace = false} = {}) {
  const callbacks = {}, events = new EventTarget(), doc = new EventTarget();
  const state = {user:null, generation:0, revision:0};
  const storage = new Map([['vilda-sync-enabled-v1','true'],['vilda-probe-done-v1','1']]);
  const saved = [];
  const on = name => callback => { (callbacks[name] ||= []).push(callback); };
  const emit = (name, event) => (callbacks[name] || []).forEach(cb => cb(event));
  const store = {getItem:key=>storage.get(key) ?? null,setItem:(key,v)=>storage.set(key,v),removeItem:key=>storage.delete(key)};
  const route = {mode:protectedWorkspace ? 'protected-workspace' : 'legacy',writeAvailable:protectedWorkspace};
  const vault = {
    getCurrentUser:()=>state.user ? {userId:state.user} : null,isUnlocked:()=>!!state.user,
    epochSyncRequired:()=>epoch, isCloudOnlyMode:()=>mode==='cloud-only',isEphemeralMode:()=>mode==='ephemeral',
    isCloudOnlyAdapterActive:()=>false,
    selectPatientClinicalRoute:()=>route,preparePatientClinicalRoute:async()=>route,
    getPatientWorkspaceStatus:async()=>({status:'synced'}),
    captureSyncOperationSession:()=>state.generation,assertSyncOperationSession(generation){if(generation!==state.generation)throw Error('session');},
    onPatientSaved:on('saved'),onPatientDeleted:on('deleted'),onPatientNoteChanged:on('note'),onPatientListChanged:on('list'),
    onUnlock:on('unlock'),onLock:on('lock'),
  };
  const write = vi.fn(async () => ({action:'uploaded'}));
  const sync = {
    async syncPush(options) {
      saved.push({revision:state.revision,user:state.user,options});
      try {
        const result = await write(); emit('complete',{operation:'push',result});return result;
      } catch(error) {
        emit('error',{operation:'push',error});throw error;
      }
    },
    syncPull:async()=>({action:'up-to-date'}),syncFull:async()=>({}),isEventLogEnabled:()=>false,
    onSyncStart:on('start'),onSyncComplete:on('complete'),onSyncError:on('error'),
  };
  doc.hidden=false;doc.readyState='complete';
  const win = {VildaVault:vault,VildaSync:sync,VildaProAccess:{hasAccess:()=>true},document:doc,
    localStorage:store,sessionStorage:store,navigator:{onLine:true},location:{origin:'https://fikcyjne.invalid'},
    setTimeout,clearTimeout,setInterval,clearInterval,addEventListener:events.addEventListener.bind(events),
    removeEventListener:events.removeEventListener.bind(events)};
  win.window=win.top=win.self=win;
  loadBrowserScript('vilda_sync_integration.js',win);
  function unlock(user) { state.user=user; state.generation++; emit('unlock'); }
  function lock() { state.user=null; state.generation++; emit('lock'); }
  function change(kind='saved', detail=localEdit) { state.revision++; emit(kind,detail); }
  unlock('konto-A');
  return {state,write,saved,win,change,lock,unlock,emit,hide:()=>events.dispatchEvent(new Event('pagehide'))};
}
describe('automatyczna publikacja pełnej kartoteki V4',()=>{
  beforeEach(()=>vi.useFakeTimers());
  afterEach(()=>vi.useRealTimers());

  it('urządzenie tylko do odczytu nie ponawia wysyłki, a po potwierdzeniu wysyła samo',async()=>{
    const f=windowFixture(); let wolno=false;
    f.win.VildaEpochSync={publicationAllowed:()=>wolno};
    await tick(1000);
    f.write.mockRejectedValueOnce(Object.assign(new Error('odczyt'),{code:'SYNC_DEVICE_RESTRICTED',httpStatus:423}));
    f.change();await tick(2000);expect(f.saved).toHaveLength(1);
    for(let i=0;i<3;i++){f.emit('complete',{operation:'pull',result:{action:'up-to-date'}});await tick(65000);}
    expect(f.saved).toHaveLength(1);
    wolno=true;f.emit('complete',{operation:'pull',result:{action:'up-to-date'}});await tick(3000);
    expect(f.saved).toHaveLength(2);
  });
  it.each(['local','cloud-only','ephemeral'])('grupuje zwykłe zapisy w pierwszym oknie 2 s (%s)',async mode=>{
    const f=windowFixture({mode});await tick(1000);
    f.change();await tick(500);f.change('note',{action:'save',id:'n1'});await tick(500);f.change('list',{action:'save'});
    await tick(999);expect(f.saved).toEqual([]);
    await tick(1);expect(f.saved).toMatchObject([{revision:3,user:'konto-A'}]);
    await tick(65000);expect(f.saved).toHaveLength(1);
  });

  it('podczas powolnej wysyłki zachowuje wyłącznie najnowszą rewizję do kolejnego żądania',async()=>{
    const f=windowFixture();await tick(1000);
    let finish;f.write.mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));
    f.change();await tick(2000);expect(f.saved).toHaveLength(1);
    for(let i=0;i<8;i++){f.change();await tick(1000);}
    f.hide();await tick(50);expect(f.saved).toHaveLength(1);
    finish({action:'uploaded'});await tick(1);
    expect(f.saved.map(row=>row.revision)).toEqual([1,9]);
    await tick(65000);expect(f.saved).toHaveLength(2);
  });

  it('wyjście rozpoczyna oczekującą wysyłkę raz, a blokada nie wysyła danych w nowej sesji',async()=>{
    const f=windowFixture();await tick(1000);
    f.change('deleted',{patientId:'fikcyjna-karta'});await tick(100);
    f.hide();f.hide();await tick(1);expect(f.saved).toMatchObject([{options:{keepalive:true}}]);
    f.change();await tick(50);f.lock();f.unlock('konto-B');await tick(60000);
    expect(f.saved.map(row=>row.user)).toEqual(['konto-A']);
    f.change();await tick(2000);expect(f.saved.map(row=>row.user)).toEqual(['konto-A','konto-B']);
  });

  it('nowa edycja nie skraca pauzy po błędzie i ponowienie wysyła najnowszy stan',async()=>{
    const f=windowFixture();await tick(1000);
    f.write.mockRejectedValueOnce(Error('fictional-offline')).mockRejectedValueOnce(Error('fictional-offline'));
    f.change();await tick(2000);await tick(2000);
    expect(f.saved).toHaveLength(2);
    f.change();await tick(2000);expect(f.saved).toHaveLength(2);
    await tick(2000);expect(f.saved.map(row=>row.revision)).toEqual([1,1,2]);
  });

  it('po odmowie PRO zachowuje lokalne zmiany aż do potwierdzonego wznowienia dostępu',async()=>{
    const f=windowFixture();await tick(1000);
    f.write.mockRejectedValueOnce(Object.assign(Error('trial-ended'),{code:'PRO_REQUIRED'}));
    f.change();await tick(2000);f.change();f.hide();await tick(90000);
    expect(f.saved).toHaveLength(1);
    f.win.VildaProAccess.hasAccess=()=>false;
    f.win.document.dispatchEvent(new Event('vildaProAccessChanged'));await tick(2500);
    expect(f.saved).toHaveLength(1);
    f.win.VildaProAccess.hasAccess=()=>true;
    f.win.document.dispatchEvent(new Event('vildaProAccessChanged'));await tick(1);
    expect(f.saved.map(row=>row.revision)).toEqual([1,2]);
  });

  it.each([
    {code:'SYNC_EPOCH_HTTP',httpStatus:507},{code:'SYNC_EPOCH_PENDING'},{code:'SYNC_EPOCH_REPAIR_REQUIRED'}
  ])('po $code/$httpStatus nie ponawia przy ukryciu ani odbiorze; nowy zapis obejmuje zmiany z czasu odmowy',async failure=>{
    const f=windowFixture();await tick(1000);
    let refuse;f.write.mockImplementationOnce(()=>new Promise((_resolve,reject)=>{refuse=reject;}));
    f.change();await tick(2000);f.change();await tick(1000);
    refuse(Object.assign(Error('wymagana decyzja'),failure));await tick(1);
    f.hide();f.emit('complete',{operation:'pull',result:{action:'up-to-date'}});await tick(90000);
    expect(f.saved.map(x=>x.revision)).toEqual([1]);
    f.change();await tick(2000);expect(f.saved.map(x=>x.revision)).toEqual([1,3]);
  });

  it('pięć nieudanych prób czeka na udany odczyt tego samego konta',async()=>{
    const f=windowFixture();await tick(1000);
    for(let i=0;i<5;i++)f.write.mockRejectedValueOnce(Error('sieć'));
    f.change();await tick(35000);expect(f.saved).toHaveLength(5);
    f.hide();await tick(25000);expect(f.saved).toHaveLength(5);
    f.emit('complete',{operation:'pull',result:{action:'up-to-date'}});await tick(1500);
    expect(f.saved).toHaveLength(6);
  });

  it('odbiór cudzej notatki i listy nie wywołuje ponownej publikacji',async()=>{
    const f=windowFixture();await tick(1000);
    f.change('note',{action:'merge'});f.change('note',{action:'merge-delete'});
    f.change('list',{action:'merge'});await tick(65000);
    expect(f.saved).toEqual([]);
  });

  it('wyłączenie synchronizacji odwołuje oczekującą wysyłkę',async()=>{
    const f=windowFixture();await tick(1000);
    f.change();await tick(200);f.win.VildaSyncIntegration.setSyncEnabled(false);
    await tick(8000);f.hide();await tick(1);
    expect(f.saved).toEqual([]);
  });

  it('chroniona kartoteka pozostaje przy własnym potwierdzonym zdarzeniu i harmonogramie',async()=>{
    const f=windowFixture({protectedWorkspace:true});await tick(1000);
    f.change();await tick(2200);expect(f.saved).toEqual([]);
    const event=new Event('vilda:patient-workspace-changed');
    Object.assign(event,{detail:{userId:'konto-A'}});
    f.win.document.dispatchEvent(event);await tick(299);expect(f.saved).toEqual([]);
    await tick(1);expect(f.saved).toHaveLength(1);
  });

  it('zachowuje minutowy termin uzgodnienia zwykłej karty V1',async()=>{
    const f=windowFixture({epoch:false});await tick(1000);
    f.change();await tick(59999);expect(f.saved).toEqual([]);
    await tick(1);expect(f.saved).toHaveLength(1);
  });
});
