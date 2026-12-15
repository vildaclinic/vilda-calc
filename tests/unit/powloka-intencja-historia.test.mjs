import fs from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

import { nasluchy, powloka } from '../support/powloka-harness.mjs';
import { authProductionReturnProgram } from '../support/search-return-auth-harness.mjs';

describe('Gabinet: ramka właściciela i powrót do modułu', () => {
  it('przekazuje jawny adres otwartego modułu tylko raz do właściwej ramki', () => {
    const h = powloka(null, win => {
      win.__VILDA_HOME_GABINET_PREVIEW__ = true;
      win.history.replaceState({shellView:'lab',homePreviewPaneTarget:'/przelicznik-jednostek.html?wskazanie=obesity_kids'},'', '/app.html#/lab');
    });
    const frame = [...h.ramki.values()].find(item => item.title === 'Jednostki laboratoryjne');
    const url = new URL(frame.src,h.win.location.href);
    expect(url.pathname).toBe('/przelicznik-jednostek.html');
    expect(url.searchParams.get('wskazanie')).toBe('obesity_kids');
    expect(url.searchParams.get('embedded')).toBe('1');
    expect(h.history.state.homePreviewPaneTarget).toBeUndefined();
  });
  function preview() {
    const h = powloka();
    const account = (userId = 'fikcyjne-konto') => ({ isUnlocked: () => true, getCurrentUser: () => ({userId}),
      captureSyncOperationSession: () => userId, assertSyncOperationSession: token => { if (token !== userId) throw Error(); } });
    h.win.__VILDA_HOME_GABINET_PREVIEW__ = true;
    h.win.VildaVault = account();
    h.win.VildaProAccess = {hasAccess: () => true};
    const source = h.load('docpro').contentWindow;
    source.VildaVault = account();
    function start() {
      const win = h.load('start').contentWindow;
      win.VildaVault = account();
      win.document.querySelector = selector => selector === '[data-vhome-screen]' ? {} : null;
      win.VildaHomeGabinet = {openPatient: vi.fn(async (_id, options) => options.isCurrent())};
      return win;
    }
    return {h, source, start, account};
  }
  it('otwiera pacjenta na wskazanej zakładce i zachowuje ciepły moduł źródłowy', async () => {
    const {h, source, start} = preview();
    const opened = h.shell.openHomePatient('fikcyjny', {intent:'browse', section:'notes', focusNoteId:'fikcyjna-notatka', sourceWindow:source});
    const target = start(); h.tick(150);
    await expect(opened).resolves.toBe(true);
    expect(target.VildaHomeGabinet.openPatient).toHaveBeenCalledWith('fikcyjny', expect.objectContaining({section:'notes',focusNoteId:'fikcyjna-notatka'}));
    expect(h.shell.peekPatientReturnRoute()).toBe('docpro');
    expect(h.shell.returnFromPatientCard()).toBe(true);
    expect(h.shell.getCurrentRoute()).toBe('docpro');
    expect(h.shell.peekPatientReturnRoute()).toBe(null);
  });
  it('po niepotwierdzonym zapisie zachowuje kartę i możliwość ponowienia powrotu do DocPro', async () => {
    const {h, source, start} = preview();
    const opened = h.shell.openHomePatient('fikcyjny', {intent:'browse', sourceWindow:source});
    const target = start(); h.tick(150);
    await expect(opened).resolves.toBe(true);
    let refused = true;
    target.vildaSession = {saveNow: vi.fn(() => !refused)};
    target.VildaDataImportExport = {hasUnconfirmedMainSessionWrite: () => refused};
    const fallback = vi.fn();
    expect(h.shell.returnFromPatientCard(fallback)).toBe(false);
    expect(fallback).not.toHaveBeenCalled();
    expect(h.shell.getCurrentRoute()).toBe('start');
    expect(h.shell.peekPatientReturnRoute()).toBe('docpro');
    refused = false;
    expect(h.shell.returnFromPatientCard(fallback)).toBe(true);
    expect(h.shell.getCurrentRoute()).toBe('docpro');
    expect(h.shell.peekPatientReturnRoute()).toBeNull();
    expect(target.vildaSession.saveNow).toHaveBeenCalledTimes(2);
  });
  // P-KARTA-Z-MENU: o pominięciu ponownego odczytu decyduje Gabinet (ta sama
  // otwarta karta); powłoka przekazuje tylko, że to prośba „otwórz kartę”.
  it('„otwórz kartę” prosi Gabinet o zachowanie otwartej karty; wybór z Bazy tego nie robi', async () => {
    const card = preview();
    const opened = card.h.shell.openPatientCardInStart('fikcyjny', {activeTab:'lab', sourceWindow:card.source});
    const chart = card.start(); card.h.tick(150);
    await expect(opened).resolves.toBe(true);
    expect(chart.VildaHomeGabinet.openPatient).toHaveBeenCalledWith('fikcyjny',
      expect.objectContaining({intent:'browse', section:'lab', keepOpenChart:true}));
    const pick = preview();
    const picked = pick.h.shell.openHomePatient('fikcyjny', {intent:'browse', sourceWindow:pick.source});
    const directory = pick.start(); pick.h.tick(150);
    await expect(picked).resolves.toBe(true);
    expect(directory.VildaHomeGabinet.openPatient).toHaveBeenCalledWith('fikcyjny',
      expect.objectContaining({intent:'browse', keepOpenChart:false}));
  });
  it('czeka na odtworzenie aktywnej edycji w ciepłej ramce Start', async () => {
    const {h, start} = preview();
    const opened = h.shell.openHomePatient('fikcyjny', {intent:'browse'});
    const target = start();
    target.__vildaPersistRestoring = true;
    h.tick(150);
    expect(target.VildaHomeGabinet.openPatient).not.toHaveBeenCalled();
    target.__vildaPersistRestoring = false;
    target.VildaDataImportExport = {isMainSessionRestorePending: () => true};
    h.tick(150);
    expect(target.VildaHomeGabinet.openPatient).not.toHaveBeenCalled();
    target.VildaDataImportExport.isMainSessionRestorePending = () => false;
    h.tick(150);
    await expect(opened).resolves.toBe(true);
    expect(target.VildaHomeGabinet.openPatient).toHaveBeenCalledOnce();
  });
  it('otwiera bazę po zakończeniu odtworzenia poprzedniego formularza Start', () => {
    const {h, start} = preview();
    h.shell.openPatientsInStart();
    const target = start();
    target.__vildaPersistRestoring = true;
    h.tick(150);
    expect(target.VildaAuthUI.showPatientsList).not.toHaveBeenCalled();
    target.__vildaPersistRestoring = false;
    target.VildaDataImportExport = {isMainSessionRestorePending: () => true};
    h.tick(150);
    expect(target.VildaAuthUI.showPatientsList).not.toHaveBeenCalled();
    target.VildaDataImportExport.isMainSessionRestorePending = () => false;
    h.tick(150);
    expect(target.VildaAuthUI.showPatientsList).toHaveBeenCalledTimes(1);
  });
  it.each([false,true])('tylko udany wybór z Bazy zachowuje cel powrotu (wybrano=%s)', async selected => {
    const {h, start} = preview();
    const opened = h.shell.openPatientsInStart();
    const target = start(); h.tick(150); await opened;
    if (selected) expect(h.shell.claimHomeDirectory(target)).toBe(true);
    target.document.dispatchEvent({type:'vilda:auth-hidden'});
    expect(h.shell.getCurrentRoute()).toBe(selected ? 'start' : 'docpro');
    expect(h.shell.peekPatientReturnRoute()).toBe(selected ? 'docpro' : null);
  });
  it('zamknięcie ponownie otwartej Bazy pozostawia bieżącą kartę i jej powrót', async () => {
    const {h, start} = preview();
    const opened = h.shell.openHomePatient('fikcyjny');
    const target = start(); h.tick(150); await opened;
    await expect(h.shell.openPatientsInStart()).resolves.toBe(true);
    target.document.dispatchEvent({type:'vilda:auth-hidden'});
    expect(h.shell.getCurrentRoute()).toBe('start');
    expect(h.shell.peekPatientReturnRoute()).toBe('docpro');
  });
  it('ręczny wybór Start usuwa powrót przypisany do poprzedniej karty', async () => {
    const {h, start} = preview();
    const opened = h.shell.openHomePatient('fikcyjny');
    start(); h.tick(150); await expect(opened).resolves.toBe(true);
    expect(h.shell.peekPatientReturnRoute()).toBe('docpro');
    h.shell.navigate('start');
    expect(h.shell.peekPatientReturnRoute()).toBeNull();
  });
  it('lekki kalkulator bez sejfu otwiera Kartę przez zalogowaną powłokę; zablokowana sesja odmawia', async () => {
    const {h, start, account} = preview();
    h.shell.navigate('homa');
    const lightweight = h.load('homa').contentWindow;
    delete lightweight.VildaVault;
    let guest = false;
    lightweight.VildaSession = {hasSessionKey: () => true, isLoggedIn: () => !guest, isGuestMode: () => guest};
    const opened = h.shell.openHomePatient('fikcyjny', {sourceWindow:lightweight});
    start(); h.tick(150); await expect(opened).resolves.toBe(true);
    expect(h.shell.returnFromPatientCard()).toBe(true);
    expect(h.shell.getCurrentRoute()).toBe('homa');
    guest = true;
    await expect(h.shell.openHomePatient('fikcyjny', {sourceWindow:lightweight})).resolves.toBe(false);
    guest = false;
    lightweight.VildaVault = account('inne-konto');
    await expect(h.shell.openHomePatient('fikcyjny', {sourceWindow:lightweight})).resolves.toBe(false);
    expect(h.shell.getCurrentRoute()).toBe('homa');
  });
  function chartBeingRead() {
    const {h, start, account} = preview();
    const opening = h.shell.openHomePatient('fikcyjny-A');
    const target = start();
    let finish;
    target.VildaHomeGabinet.openPatient.mockImplementationOnce(() => new Promise(done => { finish = done; }));
    h.tick(150);
    expect(target.VildaHomeGabinet.openPatient).toHaveBeenCalledOnce();
    return {h, target, account, opening, finish};
  }
  it('po odczycie Karty wykonuje wyłącznie ostatnie wybrane wyjście', async () => {
    const {h, opening, finish} = chartBeingRead();
    const leave = vi.fn(() => h.shell.returnFromPatientCard());
    expect(h.shell.deferPatientCardReturn(leave)).toBe(true);
    h.shell.navigate('lab');
    expect(h.shell.getCurrentRoute()).toBe('start');
    finish(true);
    await expect(opening).resolves.toBe(true);
    expect(h.shell.getCurrentRoute()).toBe('lab');
    expect(leave).not.toHaveBeenCalled();
  });
  it.each([false, true])('Wstecz podczas odczytu zachowuje dane Karty, a Dalej może zastąpić powrót (%s)', async forward => {
    const {h, opening, finish} = chartBeingRead();
    h.history.back(); h.tick(30);
    expect(h.win.location.hash).toBe('#/docpro');
    expect(h.shell.getCurrentRoute()).toBe('start');
    if (forward) {
      h.history.forward(); h.tick(30);
      expect(h.win.location.hash).toBe('#/start');
    }
    const pushes = h.history.pushState.mock.calls.length;
    finish(true);
    await expect(opening).resolves.toBe(true);
    expect(h.shell.getCurrentRoute()).toBe(forward ? 'start' : 'docpro');
    expect(h.history.pushState).toHaveBeenCalledTimes(pushes);
  });
  it('wybranie innej osoby podczas Wstecz zachowuje na ekranie i pod adresem jej Kartę', async () => {
    const {h, target, opening, finish} = chartBeingRead();
    h.history.back(); h.tick(30);
    expect(h.win.location.hash).toBe('#/docpro');
    const next = h.shell.openHomePatient('fikcyjny-B');
    finish(true);
    await expect(opening).resolves.toBe(false);
    await expect(next).resolves.toBe(true);
    expect(target.VildaHomeGabinet.openPatient.mock.calls.map(([id]) => id)).toEqual(['fikcyjny-A', 'fikcyjny-B']);
    expect(h.shell.getCurrentRoute()).toBe('start');
    expect(h.win.location.hash).toBe('#/start');
  });
  it('odrzucone odtworzenie po Wstecz zachowuje adres i widoczną Kartę', async () => {
    const {h, opening, finish} = chartBeingRead();
    h.history.back(); h.tick(30);
    expect(h.win.location.hash).toBe('#/docpro');
    finish(false);
    await expect(opening).resolves.toBe(false);
    expect(h.win.location.hash).toBe('#/start');
    expect(h.shell.getCurrentRoute()).toBe('start');
  });
  it('po zmianie konta odrzuca wyjście oczekujące na odczyt poprzedniej osoby', async () => {
    const {h, target, account, opening, finish} = chartBeingRead();
    const leave = vi.fn(() => h.shell.returnFromPatientCard());
    expect(h.shell.deferPatientCardReturn(leave)).toBe(true);
    h.win.VildaVault = target.VildaVault = account('fikcyjne-inne-konto');
    finish(true);
    await expect(opening).resolves.toBe(false);
    expect(leave).not.toHaveBeenCalled();
    expect(h.shell.peekPatientReturnRoute()).toBeNull();
    expect(h.shell.getCurrentRoute()).toBe('start');
  });
  it('po nieudanym odczycie nie przekazuje częściowo odtworzonego formularza do modułu', async () => {
    const {h, opening, finish} = chartBeingRead();
    h.shell.navigate('lab');
    const leave = vi.fn(() => h.shell.returnFromPatientCard());
    expect(h.shell.deferPatientCardReturn(leave)).toBe(true);
    finish(false);
    await expect(opening).resolves.toBe(false);
    expect(leave).not.toHaveBeenCalled();
    expect(h.shell.getCurrentRoute()).toBe('start');
    expect(h.shell.deferPatientCardReturn(leave)).toBe(false);
  });
  it('otwarcie Karty B unieważnia również zachowane wyjście z Karty A', async () => {
    const {h, target, opening, finish} = chartBeingRead();
    const leave = vi.fn(() => h.shell.returnFromPatientCard());
    expect(h.shell.deferPatientCardReturn(leave)).toBe(true);
    const next = h.shell.openHomePatient('fikcyjny-B');
    finish(true);
    await expect(opening).resolves.toBe(false);
    await expect(next).resolves.toBe(true);
    expect(target.VildaHomeGabinet.openPatient.mock.calls.map(([id]) => id)).toEqual(['fikcyjny-A', 'fikcyjny-B']);
    expect(leave).not.toHaveBeenCalled();
    expect(h.shell.getCurrentRoute()).toBe('start');
  });
  it('kolejna nawigacja lub inne konto w docelowej ramce anuluje przekazanie', async () => {
    const {h, source, start, account} = preview();
    const stale = h.shell.openHomePatient('fikcyjny', {sourceWindow:source});
    h.shell.navigate('docpro'); await expect(stale).resolves.toBe(false);
    const other = h.shell.openHomePatient('fikcyjny', {sourceWindow:source});
    const target = start(); target.VildaVault = account('inne-konto'); h.tick(150);
    await expect(other).resolves.toBe(false);
    expect(target.VildaHomeGabinet.openPatient).not.toHaveBeenCalled();
    expect(h.shell.getCurrentRoute()).toBe('docpro');
  });
});

describe('Powłoka: aktualna intencja listy i karty', () => {
  it('odblokowany Start czeka na koniec auth boot i dostarcza tylko najnowszą kartę', () => {
    const h = powloka(); h.shell.openPatientCardInStart('fikcyjny-a');
    const starszy = [...h.timery.values()].find((x) => x.ms === 150).fn;
    const f = h.load('start'); let ready = false;
    f.contentWindow.VildaAuthUI.isBootReady = () => ready;
    h.shell.openPatientCardInStart('fikcyjny-b'); h.tick(500);
    expect(f.contentWindow.VildaAuthUI.showPatientCard).not.toHaveBeenCalled();
    ready = true; h.tick(150); starszy();
    expect(f.contentWindow.VildaAuthUI.showPatientCard.mock.calls).toEqual([['fikcyjny-b']]);
  });
  it.each(['openPatientCardInStart', 'openPatientsInStart'])('odejście w trakcie auth boot anuluje %s', metoda => {
    const h = powloka(); h.shell[metoda]('fikcyjny-a'); const f = h.load('start');
    let ready = false; f.contentWindow.VildaAuthUI.isBootReady = () => ready;
    h.tick(300); h.shell.navigate('docpro'); ready = true; h.tick(500);
    expect(f.contentWindow.VildaAuthUI.showPatientCard).not.toHaveBeenCalled();
    expect(f.contentWindow.VildaAuthUI.showPatientsList).not.toHaveBeenCalled();
    expect(h.win.location.hash).toBe('#/docpro');
  });
  it('lista oczekująca na auth boot zachowuje docelowy callback wyboru', () => {
    const h = powloka(); h.shell.openPatientsInStart(); const f = h.load('start');
    let ready = false; f.contentWindow.VildaAuthUI.isBootReady = () => ready;
    h.tick(300); expect(f.contentWindow.VildaAuthUI.showPatientsList).not.toHaveBeenCalled();
    ready = true; h.tick(150);
    expect(f.contentWindow.VildaAuthUI.showPatientsList).toHaveBeenCalledOnce();
    const data = { name: 'Fikcyjny wybrany po inicjalizacji' };
    f.contentWindow.VildaAuthUI.showPatientsList.mock.calls[0][0](data);
    expect(f.contentWindow.applyLoadedData).toHaveBeenCalledExactlyOnceWith(data);
  });
  it('nowsza karta unieważnia nawet już zachowany callback starszego retry', () => {
    const h = powloka(); h.shell.openPatientCardInStart('fikcyjny-a');
    const starszy = [...h.timery.values()].find((x) => x.ms === 150).fn;
    const f = h.load('start'); h.shell.openPatientCardInStart('fikcyjny-b'); starszy(); h.tick(500);
    expect(f.contentWindow.VildaAuthUI.showPatientCard.mock.calls).toEqual([['fikcyjny-b']]);
    expect(h.clearTimeout).toHaveBeenCalled();
  });
  it('odejście przed gotowością Start anuluje kartę oraz listę', () => {
    for (const metoda of ['openPatientCardInStart', 'openPatientsInStart']) {
      const h = powloka(); h.shell[metoda]('fikcyjny-a'); h.shell.navigate('docpro'); const f = h.load('start'); h.tick(1000);
      expect(f.contentWindow.VildaAuthUI.showPatientCard).not.toHaveBeenCalled();
      expect(f.contentWindow.VildaAuthUI.showPatientsList).not.toHaveBeenCalled();
      expect(h.win.location.hash).toBe('#/docpro');
    }
  });
  it('reload Start unieważnia pending żądanie starego dokumentu', () => {
    const h = powloka(); h.shell.openPatientCardInStart('fikcyjny-a'); h.shell.reload('start'); const f = h.load('start'); h.tick(500);
    expect(f.contentWindow.VildaAuthUI.showPatientCard).not.toHaveBeenCalled();
  });
  it('nowa lista zastępuje kartę i zachowuje źródłową trasę powrotu', () => {
    const h = powloka(); h.shell.openPatientCardInStart('fikcyjny-a'); h.shell.openPatientsInStart(); const f = h.load('start'); h.tick(500);
    expect(f.contentWindow.VildaAuthUI.showPatientCard).not.toHaveBeenCalled();
    expect(f.contentWindow.VildaAuthUI.showPatientsList).toHaveBeenCalledOnce();
    expect(h.shell.peekPatientReturnRoute()).toBe('docpro');
  });
});

describe('Powłoka: historia należy do aktywnej ramki', () => {
  it('sentinel zachowuje kontekst klinicznego href i nie dostarcza go drugi raz', () => {
    const h = powloka(); h.shell.navigate('lab', true, 'przelicznik-jednostek.html?wskazanie=obesity_kids'); const f = h.load('lab');
    const state = { ...h.history.state }; const back = vi.fn();
    expect(h.shell.ensureAuthHistory(f.contentWindow, back, f.contentDocument)).toBe(true);
    expect(h.history.state.shellHref).toBe(state.shellHref);
    expect(h.history.state.shellView).toBe('lab');
    h.win.dispatchEvent({ type: 'pageshow' });
    expect(f.contentWindow.__events).toEqual(['/przelicznik-jednostek.html?wskazanie=obesity_kids']);
  });
  it('ukryta lub przeładowana ramka nie może instalować sentinela', () => {
    const h = powloka(); h.shell.navigate('start'); const f = h.load('start'); const back = vi.fn();
    h.shell.navigate('docpro'); expect(h.shell.ensureAuthHistory(f.contentWindow, back, f.contentDocument)).toBe(false);
    h.shell.navigate('start'); h.shell.reload('start'); expect(h.shell.ensureAuthHistory(f.contentWindow, back, f.contentDocument)).toBe(false);
  });
  it('Back obsługuje auth, następny Back trasę, Forward nie wywołuje starego callbacku', () => {
    const h = powloka(); h.shell.navigate('start'); const f = h.load('start'); const back = vi.fn();
    h.shell.ensureAuthHistory(f.contentWindow, back, f.contentDocument);
    h.history.back(); h.tick(0); expect(back).toHaveBeenCalledOnce(); expect(h.win.location.hash).toBe('#/start');
    h.history.back(); h.tick(0); expect(h.win.location.hash).toBe('#/docpro');
    h.history.forward(); h.tick(0); h.history.forward(); h.tick(0); expect(h.win.location.hash).toBe('#/start'); expect(back).toHaveBeenCalledOnce();
  });
  it('nawigacja zamyka outgoing auth quiet przed nowym push', () => {
    const h = powloka(); h.shell.navigate('start'); const f = h.load('start');
    h.shell.ensureAuthHistory(f.contentWindow, vi.fn(), f.contentDocument);
    f.contentWindow.VildaAuthUI.hide.mockImplementation((options) => h.shell.releaseAuthHistory(f.contentWindow, { quiet: options?.shellNavigation === true }));
    h.shell.navigate('docpro'); h.tick(0);
    expect(h.win.location.hash).toBe('#/docpro'); expect(h.history.back).not.toHaveBeenCalled();
    expect(f.contentWindow.VildaAuthUI.hide).toHaveBeenCalledWith({ shellNavigation: true });
  });
  it('powrót do DocPro czeka na kończący się back sentinela i wygrywa po popstate', () => {
    const h = powloka(); h.shell.openPatientCardInStart('fikcyjny-a'); const f = h.load('start'); h.tick(150);
    h.shell.ensureAuthHistory(f.contentWindow, vi.fn(), f.contentDocument);
    h.shell.releaseAuthHistory(f.contentWindow); h.shell.returnFromPatientCard(); h.tick(0);
    expect(h.win.location.hash).toBe('#/docpro'); expect(h.shell.peekPatientReturnRoute()).toBe(null);
  });
});

describe('Powłoka: jawny link kliniczny', () => {
  it('cold i warm dostają href, zwykłe wejście nie resetuje ciepłego formularza', () => {
    const h = powloka(); h.shell.navigate('lab', true, 'przelicznik-jednostek.html?wskazanie=obesity_kids'); const f = h.load('lab');
    h.shell.navigate('docpro'); h.shell.navigate('lab');
    expect(f.contentWindow.__events).toEqual(['/przelicznik-jednostek.html?wskazanie=obesity_kids']);
    h.shell.navigate('lab', true, 'przelicznik-jednostek.html?wskazanie=adrenal_insufficiency');
    expect(f.contentWindow.__events.at(-1)).toBe('/przelicznik-jednostek.html?wskazanie=adrenal_insufficiency');
  });
  it('Back/Forward ponownie dostarczają jawny href, hashchange nie dubluje eventu', () => {
    const h = powloka(); h.shell.navigate('lab', true, 'przelicznik-jednostek.html?wskazanie=obesity_kids'); const f = h.load('lab');
    h.shell.navigate('docpro'); h.history.back(); h.tick(0); h.history.forward(); h.tick(0); h.history.back(); h.tick(0);
    expect(f.contentWindow.__events).toEqual(Array(3).fill('/przelicznik-jednostek.html?wskazanie=obesity_kids'));
  });
  it.each(['https://obce.invalid/przelicznik-jednostek.html?wskazanie=obesity_kids', 'docpro.html?wskazanie=obesity_kids'])('odrzuca href spoza właściwej same-origin trasy: %s', (href) => {
    const h = powloka(); h.shell.navigate('lab', true, href); const f = h.load('lab'); expect(h.history.state.shellHref).toBeUndefined(); expect(f.contentWindow.__events).toEqual([]);
  });
});

const authKod = fs.readFileSync(new URL('../../vilda_auth_ui.js', import.meta.url), 'utf8');
const authSearchReturn = authProductionReturnProgram(authKod);
// Produkcyjny stos historii i jego listener. Renderery są zależnościami atrapy;
// nie kopiujemy reguł sentinela, cofania ani delegowania do rodzica.
const authHistoria = authKod.slice(authKod.indexOf('var mr=!1'), authKod.indexOf('// Rata D (P1+P4)'));
const authPop = authKod.slice(authKod.indexOf('function Ia(){'), authKod.indexOf('function ti(', authKod.indexOf('function Ia(){')));
function historiaAuth(shell) {
  const timery = [];
  const timer = (fn) => { timery.push(fn); return timery.length; };
  const doc = nasluchy({ querySelector: () => null });
  const win = nasluchy({ document: doc, navigator: { userAgent: 'UnitTest' }, matchMedia: () => ({ matches: false }), setTimeout: timer, requestAnimationFrame: timer });
  win.parent = shell ? { VildaShell: shell } : win;
  win.history = { state: null, pushState: vi.fn((state) => { win.history.state = state; }), back: vi.fn() };
  const renderList = vi.fn(), close = vi.fn();
  const root = { style: { display: 'block' }, querySelector: () => ({}) };
  const api = new Function('i', 'Rt', 'Gd7', 'Be', 'ze', 'se', 'ln', 'fi', '$t', 'Ot',
    `${authHistoria}\n${authSearchReturn}\n${authPop};return {enter:ia,release:Qn,popup:gr};`)(
    win, root, () => {}, renderList, () => {}, () => {}, () => {}, () => {}, close, () => {},
  );
  const settle = () => { for (let n = 0; timery.length && n < 30; n += 1) timery.shift()(); };
  return { win, api, settle, renderList, close };
}

describe('AuthUI: rzeczywisty stos historii standalone i osadzony', () => {
  it('standalone zachowuje własny sentinel i back podczas zamknięcia', () => {
    const h = historiaAuth(); h.api.enter({ screen: 'list' }); h.settle();
    expect(h.win.history.pushState).toHaveBeenCalledOnce(); expect(h.win.history.state.vildaNavSentinel).toBe(true);
    h.api.release(); expect(h.win.history.back).toHaveBeenCalledOnce();
  });
  it('osadzony ekran deleguje sentinel i quiet release bez historii iframe', () => {
    const shell = { ensureAuthHistory: vi.fn(() => true), releaseAuthHistory: vi.fn(), isAuthHistoryCurrent: () => true };
    const h = historiaAuth(shell); h.api.enter({ screen: 'list' }); h.settle();
    expect(shell.ensureAuthHistory).toHaveBeenCalledExactlyOnceWith(h.win, expect.any(Function), h.win.document);
    h.api.release({ quiet: true });
    expect(shell.releaseAuthHistory).toHaveBeenCalledExactlyOnceWith(h.win, { quiet: true });
    expect(h.win.history.pushState).not.toHaveBeenCalled(); expect(h.win.history.back).not.toHaveBeenCalled();
  });
  it('odmowa właściciela ukrytej ramki nie uruchamia fallbacku iframe', () => {
    const shell = { ensureAuthHistory: () => false, releaseAuthHistory: vi.fn(), isAuthHistoryCurrent: () => false };
    const h = historiaAuth(shell); h.api.enter({ screen: 'list' }); h.settle(); h.api.release();
    expect(h.win.history.pushState).not.toHaveBeenCalled(); expect(h.win.history.back).not.toHaveBeenCalled(); expect(shell.releaseAuthHistory).not.toHaveBeenCalled();
  });
  it('kolejne Back zamykają popup, cofają kartę do listy i dopiero zamykają listę', () => {
    let current = false, onBack;
    const shell = { ensureAuthHistory: vi.fn((_win, callback) => { current = true; onBack = callback; return true; }), releaseAuthHistory: vi.fn(), isAuthHistoryCurrent: () => current };
    const h = historiaAuth(shell); h.api.enter({ screen: 'list' }); h.api.enter({ screen: 'card', patientId: 'fikcyjny-a' });
    const zamknij = vi.fn(); let usunPopup;
    usunPopup = h.api.popup(() => { zamknij(); usunPopup(); });
    current = false; onBack(); expect(zamknij).toHaveBeenCalledOnce(); expect(h.renderList).not.toHaveBeenCalled(); expect(h.close).not.toHaveBeenCalled();
    current = false; onBack(); expect(h.renderList).toHaveBeenCalledOnce(); expect(h.close).not.toHaveBeenCalled();
    current = false; onBack(); expect(h.close).toHaveBeenCalledOnce();
    current = true; onBack(); expect(h.close).toHaveBeenCalledOnce(); expect(h.renderList).toHaveBeenCalledOnce();
  });
});

describe('Powłoka: granice kolejki historii i życia dokumentu', () => {
  it('zamknięcie karty przez same-route navigate nie zostawia dodatkowego Start', () => {
    const h = powloka(); h.shell.navigate('homa'); h.shell.navigate('start'); const f = h.load('start');
    h.shell.ensureAuthHistory(f.contentWindow, vi.fn(), f.contentDocument);
    f.contentWindow.VildaAuthUI.hide.mockImplementation((options) => h.shell.releaseAuthHistory(f.contentWindow, { quiet: options?.shellNavigation === true }));
    h.shell.navigate('start'); h.tick(0); expect(h.win.location.hash).toBe('#/start');
    h.history.back(); h.tick(0); expect(h.win.location.hash).toBe('#/homa');
  });
  it('warm B wysłane podczas release czeka na native back i pozostaje uzbrojone', () => {
    const h = powloka(); h.shell.openPatientCardInStart('fikcyjny-a'); const f = h.load('start'); h.tick(150);
    const back = vi.fn(); h.shell.ensureAuthHistory(f.contentWindow, back, f.contentDocument);
    f.contentWindow.VildaAuthUI.showPatientCard.mockImplementation(() => h.shell.ensureAuthHistory(f.contentWindow, back, f.contentDocument));
    h.shell.releaseAuthHistory(f.contentWindow); h.shell.openPatientCardInStart('fikcyjny-b');
    expect(f.contentWindow.VildaAuthUI.showPatientCard.mock.calls).toEqual([['fikcyjny-a']]);
    h.tick(150); expect(f.contentWindow.VildaAuthUI.showPatientCard.mock.calls).toEqual([['fikcyjny-a'], ['fikcyjny-b']]);
    expect(h.shell.isAuthHistoryCurrent(f.contentWindow)).toBe(true);
  });
  it('normalny settled close kończy dawny flow i usuwa trasę powrotną', () => {
    const h = powloka(); h.shell.openPatientCardInStart('fikcyjny-a'); const f = h.load('start'); h.tick(150);
    h.shell.ensureAuthHistory(f.contentWindow, vi.fn(), f.contentDocument);
    h.shell.releaseAuthHistory(f.contentWindow); h.tick(0); expect(h.shell.peekPatientReturnRoute()).toBe(null);
    h.shell.openPatientCardInStart('fikcyjny-b'); expect(h.shell.peekPatientReturnRoute()).toBe(null);
  });
  it('awaria background prefetch nie anuluje oczekiwania na kartę Start', () => {
    let idle = null;
    const h = powloka(null, win => {
      win.requestIdleCallback = vi.fn(callback => { idle = callback; return 1; });
      win.cancelIdleCallback = vi.fn(() => { idle = null; });
    });
    const runIdle = () => { const callback = idle; idle = null; expect(callback).toBeTypeOf('function'); callback({ didTimeout: false, timeRemaining: () => 20 }); };
    h.load('docpro'); runIdle(); // The production idle preloader creates Start.
    const f = h.ramki.get('index.html'); let ready = false;
    f.contentWindow.VildaAuthUI.isBootReady = () => ready;
    h.load('start'); runIdle(); // DocPro still owns the next idle slot.
    const background = h.ramki.get('kalkulator-klirens.html'); expect(background).toBeTruthy();
    h.shell.openPatientCardInStart('fikcyjny-a');
    expect(f.contentWindow.VildaAuthUI.showPatientCard).not.toHaveBeenCalled();
    background.contentDocument.documentElement.classList.remove('vilda-embedded'); background.dispatchEvent({ type: 'load' });
    ready = true; h.tick(150);
    expect(f.contentWindow.VildaAuthUI.showPatientCard).toHaveBeenCalledExactlyOnceWith('fikcyjny-a');
  });
  it('navigate false zapisuje nowe href w tym samym entry, bez push', () => {
    const h = powloka(); h.shell.navigate('lab', true, 'przelicznik-jednostek.html?wskazanie=obesity_kids'); const f = h.load('lab');
    const id = h.history.state.shellNavId, pushes = h.history.pushState.mock.calls.length;
    h.shell.navigate('lab', false, 'przelicznik-jednostek.html?wskazanie=adrenal_insufficiency');
    expect(h.history.state.shellNavId).toBe(id); expect(h.history.pushState.mock.calls.length).toBe(pushes);
    expect(h.history.state.shellHref).toBe('/przelicznik-jednostek.html?wskazanie=adrenal_insufficiency');
    expect(f.contentWindow.__events).toEqual(['/przelicznik-jednostek.html?wskazanie=obesity_kids', '/przelicznik-jednostek.html?wskazanie=adrenal_insufficiency']);
  });
  it('callback listy po odejściu lub nowej intencji nie wczytuje starego pacjenta', () => {
    for (const zmien of [(h) => h.shell.navigate('docpro'), (h) => h.shell.openPatientCardInStart('fikcyjny-b')]) {
      const h = powloka(); h.shell.openPatientsInStart(); const f = h.load('start'); h.tick(150);
      const pick = f.contentWindow.VildaAuthUI.showPatientsList.mock.calls[0][0]; zmien(h); pick({ name: 'Fikcyjny stary' });
      expect(f.contentWindow.applyLoadedData).not.toHaveBeenCalled();
    }
  });
  it('callback wyboru podczas normalnego close działa przed końcem native back', () => {
    const h = powloka(); h.shell.openPatientsInStart(); const f = h.load('start'); h.tick(150);
    const pick = f.contentWindow.VildaAuthUI.showPatientsList.mock.calls[0][0];
    h.shell.ensureAuthHistory(f.contentWindow, vi.fn(), f.contentDocument); h.shell.releaseAuthHistory(f.contentWindow);
    const dane = { name: 'Fikcyjny wybrany' }; pick(dane);
    expect(f.contentWindow.applyLoadedData).toHaveBeenCalledExactlyOnceWith(dane);
    h.tick(0); pick({ name: 'Fikcyjny spóźniony' }); expect(f.contentWindow.applyLoadedData).toHaveBeenCalledOnce();
  });
});

describe('Powłoka: ponowna jawna intencja klinicznego linku', () => {
  it('ten sam href zastosowany ponownie dostarcza target, pageshow nie resetuje formularza', () => {
    const h = powloka(); const href = 'przelicznik-jednostek.html?wskazanie=obesity_kids';
    h.shell.navigate('lab', true, href); const f = h.load('lab');
    h.shell.navigate('lab', false, href); h.win.dispatchEvent({ type: 'pageshow' });
    expect(f.contentWindow.__events).toEqual(Array(2).fill('/przelicznik-jednostek.html?wskazanie=obesity_kids'));
  });
});
