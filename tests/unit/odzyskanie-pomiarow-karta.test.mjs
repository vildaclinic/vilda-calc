// P-PRO-HISTORY „Odzyskanie pomiarów z wcześniejszej wizyty” (EDM pkt 47): kiedy Karta czyta listę i jak długo ją trzyma.
// Prawdziwe headerState, renderAccount, findMissingGrowth, forgetMissingGrowth i recoverGrowth z vilda_home_gabinet.js;
// reszta to atrapy.
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { funkcjaZ, zrodlo } from '../support/silnik-bmi.mjs';

const plik = zrodlo('vilda_home_gabinet.js');
const element = () => {
  const node = { hidden: false, disabled: false, dataset: {}, textContent: '' };
  return new Proxy(node, { get: (t, k) => k in t ? t[k] : k === 'querySelector' ? element : k === 'querySelectorAll' ? () => [] : () => null });
};

function karta() {
  const button = element(), header = element(), odczyty = [], h = { odczyty, button, konto: 'fikcyjne-A', pro: true, okna: 0, odpowiedz: () => ({ ref: 'ref-' + odczyty.length, sources: [] }) };
  header.querySelector = selektor => selektor === '[data-missing-growth]' ? button : element();
  const w = {
    VildaHomeEncounter: { state: () => ({ mode: 'browse', visitId: 'w', snapshotId: 's', revision: 1, date: '2026-12-17', dateCertain: true }), growthReviewPending: () => false },
    VildaGrowthMode: { pro: () => true }, VildaHomeGabinetStart: { mount: () => ({}) }, location: { hash: '' },
    VildaVault: { getMissingGrowthHistory: async id => { odczyty.push(id); return h.odpowiedz(); } },
  };
  const okno = element(), d = { getElementById: () => null, addEventListener: () => {}, body: element(), createElement: tag => tag === 'dialog' ? okno : element() };
  okno.showModal = () => { h.okna += 1; };
  const nic = () => {}, k = vm.createContext({ w, d, access: () => h.pro ? h.konto : null, capturePatientScreen: () => () => true, header, account: h.konto, target: 'p', screen: 'overview', section: 'antro', sequence: 1, selecting: false, historyView: null, registration: null, rapid: null, resumedPatient: null, picker: null,
    ...Object.fromEntries(['analysis', 'landing', 'overview', 'rapidHeader', 'registrationHost', 'root', 'main'].map(name => [name, element()])),
    owns: id => !!id && id === k.target && !!h.konto && h.konto === k.account, planBlocked: () => false, bootDecided: () => false, detach: () => true, patientName: () => 'Joanna', ageInHeader: () => '', icon: () => '',
    ...Object.fromEntries(['setVisitMenu', 'schedule', 'dismissHistory', 'clearRegistration', 'destroyPicker', 'clearRapidUI', 'clearDirectoryReturn', 'showMessage', 'setScreen', 'resumeRapidDraft', 'isRapidIntake', 'selectPatient', 'openCardAction',
      'getHeaderPatient', 'openOfficeList', 'enterRapid', 'showRegistration', 'pickerEnded'].map(name => [name, nic])) });
  vm.runInContext(`let missingGrowth = {key: '', found: null}, displayedVisit, measurementAge, pendingPatientAction, pendingNote, pendingOfficeRecord, entryView, directoryReturn;
    ${['forgetMissingGrowth', 'findMissingGrowth', 'headerState', 'renderAccount'].map(name => funkcjaZ(plik, name)).join('\n')}
    async ${funkcjaZ(plik, 'recoverGrowth')}`, k);
  const pokaz = () => vm.runInContext('headerState()', k);
  h.rysuj = async () => { pokaz(); await new Promise(done => { setTimeout(done, 0); }); pokaz(); };
  // openPatient, a po blokadzie także powrót na Start zwiększają `sequence`.
  h.otworz = async () => { k.sequence += 1; k.target = 'p'; k.screen = 'overview'; await h.rysuj(); };
  h.konta = nowe => { h.konto = nowe; k.nowe = nowe; vm.runInContext('renderAccount(nowe)', k); };
  h.lista = () => vm.runInContext('missingGrowth', k);
  h.wybieranie = trwa => { k.selecting = trwa; };
  // Po odmowie zapisu zamknięcie okna czyta listę od nowa. Przycisk jest wtedy nadal na ekranie.
  h.ponow = () => vm.runInContext("findMissingGrowth(missingGrowth.key, 'p')", k);
  h.kliknij = () => vm.runInContext("recoverGrowth('p')", k);
  h.wskaz = id => { k.target = id; };
  return h;
}

describe('lista pomiarów w Karcie', () => {
  it('jest czytana raz na otwarcie karty, a następne otwarcie czyta ją od nowa', async () => {
    const h = karta(); await h.otworz(); await h.rysuj(); await h.rysuj();
    expect(h.odczyty).toEqual(['p']); expect(h.button.hidden).toBe(false);
    // Wcześniejsza wizyta mogła się zmienić, choć rewizja wyświetlonej jest ta sama.
    await h.otworz(); expect(h.odczyty).toHaveLength(2); expect(h.lista().found.ref).toBe('ref-2');
  });
  it('po chwilowym błędzie odczytu przycisk pojawia się po ponownym otwarciu karty', async () => {
    const h = karta(), dobra = h.odpowiedz; h.odpowiedz = () => { throw new Error('chwilowy błąd'); };
    await h.otworz(); await h.rysuj(); expect(h.odczyty).toHaveLength(1); expect(h.button.hidden).toBe(true);
    h.odpowiedz = dobra; await h.otworz(); expect(h.button.hidden).toBe(false);
  });
  it('po blokadzie nie zostaje w pamięci, a po odblokowaniu tego samego konta jest czytana od nowa', async () => {
    const h = karta(); await h.otworz(); expect(h.lista().found.ref).toBe('ref-1');
    h.konta(null); expect(JSON.parse(JSON.stringify(h.lista()))).toEqual({ key: '', found: null });
    h.konta('fikcyjne-A'); await h.otworz(); expect(h.odczyty).toHaveLength(2); expect(h.lista().found.ref).toBe('ref-2');
  });
  it('odczyt rozpoczęty przed blokadą nie wraca do pamięci po niej', async () => {
    const h = karta(); let oddaj; h.odpowiedz = () => new Promise(done => { oddaj = done; });
    await h.otworz(); h.konta(null); h.konta('fikcyjne-A'); h.wskaz('p'); oddaj({ ref: 'stara', sources: [] });
    await new Promise(done => { setTimeout(done, 0); }); expect(h.lista().found).toBeNull();
  });
  it('kliknięcie w trakcie ponownego odczytu czeka na nową listę, a po blokadzie albo utracie PRO okna nie otwiera', async () => {
    for (const [zdarzenie, okna] of [[() => {}, 1], [h => { h.konta(null); h.konta('fikcyjne-A'); h.wskaz('p'); }, 0], [h => { h.pro = false; }, 0]]) {
      const h = karta(); await h.otworz(); let oddaj; h.odpowiedz = () => new Promise(done => { oddaj = done; });
      h.ponow(); const klik = h.kliknij(); await new Promise(done => { setTimeout(done, 0); }); expect(h.okna).toBe(0);
      zdarzenie(h); oddaj({ ref: 'nowa', sources: [] }); await klik; expect(h.okna).toBe(okna);
    }
    const pusta = karta(); await pusta.otworz(); pusta.odpowiedz = () => null; pusta.ponow(); await pusta.kliknij(); expect(pusta.okna).toBe(0);
  });
  it('w trakcie otwierania innej wizyty nie jest czytana', async () => {
    const h = karta(); h.wybieranie(true); await h.otworz(); expect(h.odczyty).toEqual([]); expect(h.button.hidden).toBe(true);
    h.wybieranie(false); await h.rysuj(); expect(h.odczyty).toEqual(['p']); expect(h.button.hidden).toBe(false);
  });
});
