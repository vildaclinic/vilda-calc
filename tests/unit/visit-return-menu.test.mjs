import fs from 'node:fs';
import vm from 'node:vm';
import { expect, it, vi } from 'vitest';
import { funkcjaZ } from '../support/silnik-bmi.mjs';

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
