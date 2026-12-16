import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { atrapaDokumentu } from '../support/atrapa-dom-lekka.mjs';
const source = readFileSync(new URL('../../vilda_chrome.js', import.meta.url), 'utf8');
const refresh = source.slice(source.indexOf('function Ch_refreshSync('), source.indexOf('function Ch_bindVault('));
const sameOwner = source.slice(source.indexOf('function Ch_sameOwner('), source.indexOf('function Ch_resetSearch('));
function render(state, { owner = true, offline = false, channel = true, showDetail = false, relink = false, pullError = false } = {}) {
  const doc = atrapaDokumentu(), button = doc.createElement('button'), menu = doc.createElement('button'), label = doc.createElement('span');
  doc.querySelectorAll = selector => doc.body.querySelectorAll(selector);
  button.id = 'vildaSyncBtn'; button.classList.add('is-enabled'); button.setAttribute('data-sync-state', 'idle');
  menu.setAttribute('data-menu-sync', ''); label.setAttribute('data-menu-sync-label', ''); menu.appendChild(label); doc.body.appendChild(button); doc.body.appendChild(menu);
  const detail = doc.createElement('div');
  detail.setAttribute('data-visit-sync-detail', '');
  doc.body.appendChild(detail);
  const account = { vault: {}, userId: 'fictional-account' };
  vm.runInNewContext(sameOwner + refresh + '\nCh_refreshSync();', { o: doc, r: { navigator: { onLine: !offline } },
    O:showDetail, h:doc.body, Ch_deliveryChannel:channel ? {} : null, Ch_deliveryAt:new Date(2026, 8, 3, 11, 41),
    Cm_menuOwner: () => owner && account, Ch_deliveryOwner: account, Ch_deliveryState: state, Ch_deliveryPullError:pullError, Ch_deliveryRelink:relink, Ch_deliveryStale:false, Ch_attr: (element, key, value) => element.setAttribute(key, String(value)) });
  return { label: label.textContent, warning: button.getAttribute('data-header-sync-warning'), state: menu.getAttribute('data-sync-state'), ...(showDetail ? { detail: detail.textContent } : {}) };
}
describe('workspace sync presentation', () => {
  it('never presents locally pending changes as synchronized', () => {
    const pending = render('pending', { showDetail: true });
    expect(pending).toEqual({ label: 'Zmiany czekają na wysyłkę', warning: 'false', state: 'pending',
      detail: 'Gdy serwer odbierze najnowsze zmiany, pojawi się potwierdzenie wysyłki.' });
    expect(render('pending', { showDetail: true, offline: true }).detail).toBe('Brak połączenia');
    const acknowledged = render('ok', { showDetail: true });
    expect(acknowledged).toMatchObject({ label: 'Wysyłka potwierdzona', state: 'ok' });
    expect(acknowledged.detail).toContain('Serwer potwierdził wysyłkę danych konta.');
  });
  it('exposes a retained conflict and keeps offline precedence', () => {
    expect(render('conflict')).toEqual({ label: 'Zmiany wymagają uzgodnienia', warning: 'true', state: 'conflict' });
    expect(render('conflict', { offline: true }).state).toBe('offline');
  });
  it('keeps only a dated receipt when the browser cannot observe later writes in another tab', () => {
    const receipt = render('ok', { channel: false, showDetail: true });
    expect(receipt).toMatchObject({ state: 'history', label: 'Ostatnia wysyłka · 11:41', warning: 'false' });
    expect(receipt.detail).toContain('11:41');
    expect(receipt.detail).toContain('Brak informacji o późniejszych zmianach w innych kartach.');
    expect(render('ok').state).toBe('ok');
  });
  it('shows a persistent relink instruction after access is revoked', () => {
    expect(render('ok', { relink: true })).toMatchObject({
      state: 'relink', warning: 'true', label: 'Powiąż ponownie urządzenie, aby wznowić synchronizację'
    });
    expect(render('ok', { relink: true, owner: false }).state).toBe('disabled');
  });
  it('clears private status after lock', () => {
    expect(render('conflict', { owner: false })).toEqual({ label: 'Synchronizacja wyłączona', warning: 'false', state: 'disabled' });
  });
});

const tracker = source.slice(source.indexOf('var Ch_deliveryOwner='), source.indexOf('function Ch_refreshSync('));
function transfers({settingsFrame=false}={}) {
  let userId = 'fictional A', generation = 1;
  const callbacks = {}, doc = { addEventListener: () => {} };
  const vault = { isUnlocked: () => true, getCurrentUser: () => ({userId}),
    captureSyncOperationSession: () => generation, assertSyncOperationSession(value) { if(value !== generation) throw Error('old account'); },
    onPatientSaved(fn) { callbacks.write = fn; } };
  const sync = Object.fromEntries(['onSyncStart', 'onSyncComplete', 'onSyncError'].map(key => [key, fn => { callbacks[key] = fn; }]));
  const win = { VildaVault:vault, VildaSync:sync, document:doc };
  const shell=settingsFrame?{document:{},VildaVault:{...vault}}:win;
  if(settingsFrame)win.frameElement={isConnected:true,contentWindow:win};
  const ctx = vm.createContext({ r:shell, sourceWindow:win, Cm_menuOwner:() => ({userId, vault:shell.VildaVault}), Ch_refreshSync:() => {} });
  vm.runInContext(sameOwner + tracker + '\nCh_observeDelivery(sourceWindow);', ctx);
  return { callbacks, state:() => ctx.Ch_deliveryState,
    status:detail => ctx.Ch_syncStatusChanged({detail}), displayed:() => render(ctx.Ch_deliveryState,{pullError:ctx.Ch_deliveryPullError}).state,
    switchAccount() { generation++; userId='fictional B'; ctx.Ch_deliveryAccount(win); } };
}
const upload = { operation:'push', result:{ action:'uploaded', etag:'fictional etag' } };
const failedRead={state:'error',operation:'pull'}, resolvedRead={state:'ok',resolvedPullError:true};
it('clears only the confirmed read warning in its original account',()=>{
  const {status,displayed,switchAccount}=transfers();
  status(failedRead);expect(displayed()).toBe('error');
  status({state:'ok'});expect(displayed()).toBe('error');
  status({...resolvedRead,patientWorkspace:true});expect(displayed()).toBe('error');
  status(resolvedRead);expect(displayed()).toBe('idle');
  status(failedRead);switchAccount();expect(displayed()).toBe('idle');
  status({state:'error',operation:'push'});status(resolvedRead);expect(displayed()).toBe('error');
});
it.each([['error','push'],['pending','push'],['conflict','full']])('a recovered read preserves %s before or after its warning',(state,operation)=>{
  for(const first of [true,false]){
    const t=transfers();
    for(const detail of first?[{state,operation},failedRead]:[failedRead,{state,operation}])t.status(detail);
    t.status(resolvedRead);expect(t.displayed()).toBe(state);
  }
});
it('keeps an acknowledged upload visible after read recovery without granting an upload receipt for the read',()=>{
  for(const receiptFirst of [true,false]){
    const t=transfers();
    if(!receiptFirst)t.status(failedRead);
    t.callbacks.onSyncStart({operation:'push'});t.callbacks.onSyncComplete(upload);
    if(receiptFirst){t.status(failedRead);expect(t.displayed()).toBe('error');}
    else expect(t.displayed()).toBe('ok');
    t.status(resolvedRead);expect(t.displayed()).toBe('ok');
  }
});
it('requires a receipt for a transfer which began after the most recent local write', () => {
  const { callbacks, state } = transfers();
  callbacks.onSyncComplete(upload);
  callbacks.onSyncStart({operation:'pull'});
  callbacks.onSyncComplete({operation:'pull', result:{action:'up-to-date', etag:'older'}});
  expect(state()).toBe('idle');
  callbacks.onSyncStart({operation:'push'});
  callbacks.write({});
  callbacks.onSyncComplete(upload);
  expect(state()).toBe('pending');
  callbacks.onSyncStart({operation:'push'});
  callbacks.onSyncComplete(upload);
  expect(state()).toBe('ok');
  callbacks.write({});
  expect(state()).toBe('pending');
});

const fullAck={pull:{action:'up-to-date',etag:'a'.repeat(64)},push:{action:'uploaded',etag:'b'.repeat(64)}};
it.each([true,false])('accepts a verified full V4 publication from this revision (settings iframe: %s)',settingsFrame=>{
  const {callbacks,state}=transfers({settingsFrame}), start={operation:'full',epochWriteAttempt:{}};
  callbacks.write({});
  callbacks.onSyncStart(start);
  callbacks.onSyncComplete({...start,result:fullAck});
  expect(state()).toBe('ok');
  callbacks.write({});
  callbacks.onSyncComplete({...start,result:fullAck});
  expect(state()).toBe('pending');
});
it.each([{}, {pull:fullAck.pull}, {push:{action:'uploaded'}}, {push:{action:'uploaded',etag:'invalid'}},
  {push:{action:'uploaded',etag:[fullAck.push.etag]}},
  {push:{action:'up-to-date',etag:fullAck.push.etag}}])('requires a V4 upload receipt, even when the pull succeeded',result=>{
  const {callbacks,state}=transfers(), start={operation:'full',epochWriteAttempt:{}};
  callbacks.write({}); callbacks.onSyncStart(start); callbacks.onSyncComplete({...start,result});
  expect(state()).toBe('pending');
});
it('does not treat an unmarked full completion as a V4 upload',()=>{
  const {callbacks,state}=transfers();
  callbacks.write({});callbacks.onSyncStart({operation:'full'});callbacks.onSyncComplete({operation:'full',result:fullAck});
  expect(state()).toBe('pending');
});
it('a V4 receipt from before a newer write or a switch of account cannot confirm it',()=>{
  const t=transfers({settingsFrame:true}), start={operation:'full',epochWriteAttempt:{}};
  t.callbacks.onSyncStart(start);t.callbacks.write({});t.callbacks.onSyncComplete({...start,result:fullAck});
  expect(t.state()).toBe('pending');
  t.callbacks.onSyncStart(start);t.switchAccount();t.callbacks.onSyncComplete({...start,result:fullAck});
  expect(t.state()).toBe('idle');
});
it.each(['full','push'])('an older full completion cannot claim a later %s attempt or erase its error',operation=>{
  const t=transfers(), older={operation:'full',epochWriteAttempt:{}}, later={operation,epochWriteAttempt:{}};
  t.callbacks.onSyncStart(older);t.callbacks.write({});t.callbacks.onSyncStart(later);
  t.callbacks.onSyncComplete({...older,result:fullAck});
  expect(t.state()).toBe('syncing');
  t.callbacks.onSyncError({...later,error:{code:'SYNC_EPOCH_HTTP'}});
  expect(t.state()).toBe('error');
  t.callbacks.onSyncComplete({...older,result:fullAck});
  expect(t.state()).toBe('error');
});
it.each(['full','push'])('a delayed V4 error and its DOM notification preserve the latest %s receipt',operation=>{
  const t=transfers(), older={operation:'full',epochWriteAttempt:{}}, later={operation,epochWriteAttempt:{}};
  t.callbacks.onSyncStart(older);t.callbacks.write({});t.callbacks.onSyncStart(later);
  t.callbacks.onSyncComplete({...later,result:operation==='full'?fullAck:fullAck.push});
  t.status({state:'error',...older});t.callbacks.onSyncError({...older,error:{code:'SYNC_EPOCH_HTTP'}});
  expect(t.state()).toBe('ok');
});
it('requires the acknowledged workspace to have no pending changes or conflict', () => {
  const { callbacks, state } = transfers();
  const start={operation:'full', patientWorkspace:true};
  const status={status:'synced', pendingCount:0, conflictCount:0, remoteHeadSeq:1, bootstrapRequired:false};
  function complete(extra) { callbacks.onSyncStart(start); callbacks.onSyncComplete({...start, result:{patientWorkspace:true,status:{...status,...extra}}}); }
  complete({remoteHeadSeq:0}); expect(state()).toBe('idle');
  complete({pendingCount:1}); expect(state()).toBe('pending');
  complete({conflictCount:1}); expect(state()).toBe('conflict');
  callbacks.write({}); expect(state()).toBe('conflict');
  callbacks.onSyncStart(start); expect(state()).toBe('conflict');
  callbacks.onSyncError({...start,error:{code:'WORKSPACE_CLIENT_NETWORK'}}); expect(state()).toBe('conflict');
  complete({}); expect(state()).toBe('ok');
});
it('a transfer started before a reported conflict cannot clear it', () => {
  const {callbacks,state}=transfers();
  callbacks.onSyncStart({operation:'push'});
  const concurrent={operation:'full',patientWorkspace:true};
  callbacks.onSyncStart(concurrent);
  callbacks.onSyncError({...concurrent,error:{code:'CLINICAL_WORKSPACE_CONFLICT'}});
  callbacks.onSyncComplete(upload);
  expect(state()).toBe('conflict');
  callbacks.onSyncStart({operation:'push'});
  callbacks.onSyncComplete(upload);
  expect(state()).toBe('ok');
});
it('drops a delayed receipt from the previous owner', () => {
  const { callbacks, state, switchAccount }=transfers();
  callbacks.onSyncStart({operation:'push'});
  switchAccount(); callbacks.onSyncComplete(upload);
  expect(state()).toBe('idle');
});

const saveSource = source.slice(source.indexOf('function Ch_saveSource('),source.indexOf('function Ch_bindSaveSource('));
it('shows the checked encounter date on Start and DocPro only when the visible save target matches',()=>{
  let dateCertain=true, visible=true, currentWriter=true;
  const patientId='fictional-patient',visitId='fictional-visit';
  const vault={isUnlocked:()=>true,getCurrentUser:()=>({userId:'fictional-account'})};
  const encounter={state:()=>({mode:'edit',visitId,snapshotId:'fictional-snapshot',date:'2026-09-17',dateCertain})};
  const win={VildaVault:vault,sessionStorage:{getItem:()=>patientId},VildaSaveStatusIndicator:{getState:()=>'saved'},
    VildaHomeEncounter:encounter,VildaDataImportExport:{getHomeVisitSaveAction:()=>visible?{patientId,visitId}:{}}};
  const ctx=vm.createContext({Cm_menuOwner:()=>({vault,userId:'fictional-account'}),
    r:{VildaShell:{captureHomeVisitWriter:()=>({encounter,isCurrent:()=>currentWriter})}}});
  vm.runInContext(saveSource,ctx);
  const finish={hasAttribute:key=>key==='data-visit-active'};
  const doc={getElementById:id=>id==='docproFinishVisit'?finish:null};
  const source=()=>ctx.Ch_saveSource({win,doc});
  const caption=()=>source().caption;
  expect(source().docproFinish).toBeNull();
  expect(caption()).toBe('Wizyta · 17.09.2026');
  delete win.VildaHomeEncounter;win.frameElement={title:'DocPro'};
  expect(source().docproFinish).toMatchObject({button:finish,patientId,visitId});
  expect(caption()).toBe('Wizyta · 17.09.2026');
  dateCertain=false;expect(caption()).toBe('Wizyta · data nieustalona');
  currentWriter=false;expect(caption()).toBeNull();
  currentWriter=true;visible=false;expect(caption()).toBeNull();
});

it('the native status does not promise durable storage for a session-only account or a new draft',()=>{
  const indicator=readFileSync(new URL('../../vilda_save_status_indicator.js',import.meta.url),'utf8');
  const title=indicator.slice(indicator.indexOf('function getSavedVisitPresentation('),indicator.indexOf('function c(e){',indicator.indexOf('function H(state){')));
  const scope={mode:'edit',visitId:'fictional-visit',snapshotId:'fictional-snapshot'};
  const vault={isCloudOnlyMode:()=>false,isEphemeralMode:()=>false};
  const ctx=vm.createContext({s:'saved',i:{SAVED:'saved',SAVING:'saving'},statusPatientId:()=>'fictional-patient',l:null,
    n:{VildaVault:vault,VildaHomeEncounter:{state:()=>scope}}});
  vm.runInContext(title,ctx);
  expect(ctx.H('saved')).toContain('zapisane na urządzeniu');
  vault.isCloudOnlyMode=()=>true;expect(ctx.H('saved')).toContain('zapisane w tej sesji');
  vault.isCloudOnlyMode=()=>false;vault.isEphemeralMode=()=>true;expect(ctx.H('saved')).toContain('zapisane w tej sesji');
  scope.mode='new';scope.snapshotId=null;expect(ctx.H('saved')).toContain('Szkic wizyty');
  scope.mode='browse';expect(ctx.H('saved')).toBe('Bez nowych zmian');
  scope.snapshotId='fictional-snapshot';delete vault.isEphemeralMode;
  expect(ctx.getSavedVisitPresentation()).toEqual({draft:false,hasRecord:true,sessionOnly:null});
  expect(ctx.H('saved')).toBe('Dane pacjenta zapisane');
});
