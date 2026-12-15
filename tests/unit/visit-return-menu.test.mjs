import fs from 'node:fs';
import vm from 'node:vm';
import { expect, it, vi } from 'vitest';
import { funkcjaZ } from '../support/silnik-bmi.mjs';
import { tabPersistence } from '../support/tab-load-notice.mjs';

const shell = fs.readFileSync(new URL('../../vilda_shell.js', import.meta.url), 'utf8');
const code = ['Sn_patientSourceAccount', 'Sn_captureVisitReturn', 'Sn_captureCardReturn', 'Sn_captureReturn',
  'Sm_labClearState'].map(name => funkcjaZ(shell, name)).join('\n');

function fixture() {
  const doc = { querySelectorAll: () => [] };
  const account = {userId:'konto-A'};
  const visit = {patientId:'A', visitId:'V', name:'Fikcyjna Anna', date:'2026-02-11',
    isCurrent:vi.fn(() => true), open:vi.fn(() => true)};
  const source = {document:doc, VildaVault:{}, account};
  const home = {document:doc, account, VildaHomeGabinet:{captureVisitReturn:vi.fn(() => visit)}};
  const pane = {loaded:true, frame:{isConnected:true, contentWindow:home, contentDocument:doc}};
  const state = vm.createContext({a:{account}, o:doc, c:'lab', l:{start:pane},
    Gp_w:() => source, Gp5_obcy:() => false, Sw_capture:() => ({}), Sw_current:() => true,
    Sn_hasHomeNavigation:() => true, Sp_account:win => win.account, Sp_loadSequence:() => '1',
    Sp_sameAccount:(win, owner) => win.account === owner, Ss_patientId:() => 'A',
    Sn_homePatient:vi.fn(() => true), Sn_homeNotice:vi.fn()});
  vm.runInContext(code, state);
  return {state, source, visit, home, capture:() => state.Sn_captureVisitReturn()};
}

it('returns to the exact existing visit from a tool without requesting a patient reload', () => {
  const {capture, state, source, visit} = fixture();
  const link = capture();
  expect(link.open()).toBe(true);
  expect(state.Sn_homePatient).toHaveBeenCalledWith('return', 'A', {sourceWindow:source, visitReturn:visit});
  expect(visit.open).not.toHaveBeenCalled();
});

it('keeps the other account’s name and date out of the menu and rejects a stale rendered action', () => {
  const {capture, source, home, state} = fixture();
  const link = capture();
  source.account = {userId:'konto-B'};
  expect(capture()).toBeNull();
  expect(home.VildaHomeGabinet.captureVisitReturn).toHaveBeenCalledTimes(1);
  expect(link.open()).toBe(false);
  expect(state.Sn_homePatient).not.toHaveBeenCalled();
});

it('leaves an open tool editor in place and refuses a replaced visit', () => {
  const {capture, source, visit, state} = fixture();
  const link = capture();
  source.document.querySelectorAll = () => [{closest:() => null, getClientRects:() => [{}]}];
  expect(link.open()).toBe(false);
  expect(state.Sn_homeNotice).toHaveBeenCalledOnce();
  visit.isCurrent.mockReturnValue(false);
  expect(link.isCurrent()).toBe(false);
  expect(state.Sn_homePatient).not.toHaveBeenCalled();
});

it('powrót do przeglądu nie używa edytora i wygasa przy ponownym wczytaniu tej samej osoby', () => {
  const {state, home, visit} = fixture();
  home.VildaHomeGabinet.captureCardReturn = vi.fn(() => visit);
  const link = state.Sn_captureCardReturn();
  expect(home.VildaHomeGabinet.captureVisitReturn).not.toHaveBeenCalled();
  expect(link.isCurrent()).toBe(true);
  state.Sw_current = () => false;
  expect(link.isCurrent()).toBe(false);
  expect(link.ownerCurrent()).toBe(true);
  state.Sp_loadSequence = () => '2';
  expect(link.ownerCurrent()).toBe(false);
  expect(link.open()).toBe(false);
  expect(state.Sn_homePatient).not.toHaveBeenCalled();
});

it('wstępne ładowanie Lab nie blokuje karty, ale użyty formularz chroni wynik także w tle', () => {
  const {state, source} = fixture();
  state.l.lab = {frame: {hidden:true}};
  expect(state.Sm_labClearState()).toBe('ready');
  state.l.lab.wasActive = true;
  expect(state.Sm_labClearState()).toBe('busy');
  source.VildaLabClearState = {read:() => 'pending'};
  expect(state.Sm_labClearState()).toBe('pending');
});

// A tab retains the native ticket for a single visit while a tool is visible.
// Exercise the same three consumers of the load sequence as the actual menu.
function parked({stamp = 'fictional-a:3', storage = 'session'} = {}) {
  const values = new Map([['vilda:sharedLoadSeq', stamp]]);
  const host = new EventTarget();
  const account = {userId:'owner', key:1};
  const vault = {getCurrentUser: () => account, isUnlocked: () => true,
    captureSyncOperationSession: () => account.key,
    assertSyncOperationSession: value => { if (account.key !== value) throw Error('replaced account'); }};
  Object.assign(host, {VildaVault:vault,
    localStorage:{getItem:key => values.get(key) ?? null},
    sessionStorage:{getItem:key => key === 'vildaTabIdV1' ? 'fictional-a' : null}});
  host.VildaPersistence = tabPersistence(host.sessionStorage, storage === 'local');
  const doc = Object.assign(new EventTarget(), {querySelector:() => null, querySelectorAll:() => []});
  const ticket = {patientId:'fictional-1', visitId:'fictional-visit', isCurrent:vi.fn(() => true), save:vi.fn(async () => true)};
  const home = {document:doc, VildaVault:vault, VildaUnsavedGuard:{run:vi.fn()},
    VildaHomeEncounter:{captureMenuSave:() => ticket}, VildaHomeGabinet:{captureVisitReturn:() => ticket},
    VildaDataImportExport:{getHomeVisitSaveAction:() => ticket}};
  const tool = {document:doc,VildaVault:vault};
  const frame = {contentWindow:home,contentDocument:doc,isConnected:true};
  const entry = {loaded:true,frame,navigationGeneration:1};
  const ctx = vm.createContext({a:host,o:doc,l:{start:entry,terminarz:{loaded:true}},c:'start',
    Dpd_source:() => ({route:'start',entry,frame,generation:1,win:home,doc}),Gp_w:route => route === 'start' ? home : tool,
    Gp5_obcy:() => false,Sw_source:() => true,Sw_capture:() => ({doc,frame}),Sw_current:() => true,Sn_hasHomeNavigation:() => true,
    Sc_token:() => 1,Sc_sync:() => 1,Ss_patientId:() => ticket.patientId,st:vi.fn(),ut:vi.fn()});
  vm.runInContext(shell.slice(shell.indexOf('/* Sidebar handoff is presentation only.'),shell.indexOf('/* Menu actions follow the visible, ready form.'))
    + shell.slice(shell.indexOf('var Sm_visit='),shell.indexOf('function Sm_actionSource('))
    + ['Sc_watch','Sn_patientSourceAccount','Sn_captureVisitReturn','Sn_captureReturn'].map(name => funkcjaZ(shell,name)).join('\n'), ctx);
  ctx.Sc_watch(entry, doc);
  ctx.Sm_parkMenuVisit(home);
  ctx.c = 'terminarz';
  function signal(marker, posted = true) {
    if (posted) values.set('vilda:sharedLoadSeq',marker);
    host.dispatchEvent(Object.assign(new Event('storage'),{key:'vilda:sharedLoadSeq',newValue:marker,storageArea:host.localStorage}));
  }
  expect(ctx.Sm_availableVisit()).toBe(ticket);
  return {ctx,account,signal,ticket,values,doc,back:ctx.Sn_captureVisitReturn()};
}

it.each(['account','source','patient','load','tool'].flatMap(reason => [false,true].map(retired => ({reason, retired}))))(
  'a delayed receipt survives a tool switch but not a change of $reason (retired=$retired)', ({reason, retired}) => {
  const {ctx,ticket,doc,account,signal} = parked();
  const pane = {doc,frame:{contentDocument:doc}};
  ctx.Sm_saving = {ticket,pane,accountCurrent:() => true};
  expect(ctx.Sm_receiptCurrent(ticket)).toBe(false);
  ctx.Sm_saving.owner = ctx.Sm_visit;
  // Leaving the editor retires the action even for another tool.
  if (retired) ctx.Sm_visit = null;
  ctx.Sw_current = () => false;
  expect(ctx.Sm_visitCurrent(ticket)).toBe(false);
  expect(ctx.Sm_receiptCurrent(ticket)).toBe(true);
  expect(ctx.Sm_receiptCurrent({...ticket})).toBe(false);
  if (reason === 'account') account.key++;
  if (reason === 'source') ctx.l.start.navigationGeneration++;
  if (reason === 'patient') ctx.Ss_patientId = () => 'fictional-2';
  if (reason === 'load') signal('fictional-a:4');
  if (reason === 'tool') pane.frame.contentDocument = {};
  expect(ctx.Sm_receiptCurrent(ticket)).toBe(false);
});

it.each(['repeated','overwritten','blocked'])('revokes the menu synchronously when a local load notification is %s', reason => {
  const {ctx, ticket, values, doc, back, signal} = parked();
  const source = fs.readFileSync(new URL('../../vilda_data_import_export.js', import.meta.url), 'utf8');
  const r = {document:doc, CustomEvent, VildaPersistence:{getTabId:() => 'fictional-a'}, localStorage:{
    getItem:() => reason === 'repeated' ? 'fictional-b:2' : 'fictional-a:3',
    setItem:(key, value) => {
      if (reason === 'blocked') throw Error('unavailable');
      values.set(key, value);
    },
  }};
  vm.runInNewContext(funkcjaZ(source, 'tt') + '\ntt()', {r});
  if (reason === 'overwritten') values.set('vilda:sharedLoadSeq','fictional-b:5');
  expect(back.isCurrent()).toBe(false);
  expect(ctx.Sm_availableVisit()).toBeNull();
  expect(ticket.save).not.toHaveBeenCalled();
  if (reason === 'overwritten') {
    ctx.c = 'start';
    ctx.Sm_parkMenuVisit(ctx.Gp_w('start'));
    ctx.c = 'terminarz';
    signal('fictional-a:4', false);
    expect(ctx.Sm_availableVisit()).toBe(ticket);
    expect(back.isCurrent()).toBe(false);
  }
});

it.each(['fictional-a:3','fictional-b:4',null])('keeps the original return and save after another tab loads a patient (initial %s)', async stamp => {
  const {ctx,signal,ticket,back} = parked({stamp});
  signal('fictional-b:5');
  signal('fictional-c:6');
  expect(back.isCurrent()).toBe(true);
  expect(ctx.Sm_availableVisit()).toBe(ticket);
  await ctx.Sm_saveFromMenu({});
  expect(ticket.save).toHaveBeenCalledOnce();
});

it('does not let queued older notices undo a new visit or revoke a fresh ticket', () => {
  const {ctx,signal,ticket,back} = parked();
  signal('fictional-a:2',false);
  signal('fictional-a:3',false);
  expect(ctx.Sm_availableVisit()).toBe(ticket);
  signal('fictional-a:4');
  signal('fictional-a:3',false);
  signal('fictional-b:5');
  expect(back.isCurrent()).toBe(false);
  expect(ctx.Sm_availableVisit()).toBeNull();
});

it.each(['own','overwritten','unknown','cleared','account','revision','local'])('rejects a stale menu write after %s', async reason => {
  const {ctx,signal,account,ticket,back} = parked({storage:reason === 'local' ? 'local' : 'session'});
  if (reason === 'own') signal('fictional-a:4');
  if (reason === 'unknown') signal('no-owner');
  if (reason === 'cleared') signal(null);
  if (reason === 'account') account.key++;
  if (reason === 'revision') ticket.isCurrent.mockReturnValue(false);
  if (reason !== 'cleared') signal('fictional-b:5');
  // The host can receive an own-tab storage event after the global key was replaced.
  if (reason === 'overwritten') signal('fictional-a:4', false);
  expect(back.isCurrent()).toBe(false);
  expect(ctx.Sm_availableVisit()).toBeNull();
  await ctx.Sm_saveFromMenu({});
  expect(ticket.save).not.toHaveBeenCalled();
});
