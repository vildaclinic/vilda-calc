import { afterEach, describe, expect, it, vi } from 'vitest';
import { sprzatnij, urzadzenie, wytnijFunkcje, zrodlo } from './sesja-zapisu-uprzaz.mjs';

// P-WSTECZ-PO-WYLOGOWANIU: strona, którą „Wstecz” przywraca w całości z pamięci przeglądarki, może mieć otwarty
// sejf, choć w tej karcie ktoś się już wylogował albo pracuje inne konto. Prawdziwy vilda_vault.js przedłuża zapis
// sesji karty tylko wtedy, gdy należy on do logowania otwartego w dokumencie; po tej odpowiedzi produkcyjne funkcje
// vilda_auth_ui.js (wycięte po nazwie) zamykają stronę. Prawdziwy powrót z pamięci: tests/e2e/wstecz-po-wylogowaniu.spec.mjs. Dane fikcyjne.
const SESJA = 'vilda-vault-session-v2';
const CHWILOWA = 'vilda-ephemeral-session-v1';
const zrodloKonta = zrodlo('vilda_auth_ui.js');
const FUNKCJE = ['us', 'vildaTabPeers', 'vildaShellHostDocument', 'vildaReloadShellAtStart', 'vildaRetireRestoredPage'];
const wycinek = FUNKCJE.map(nazwa => wytnijFunkcje(zrodloKonta, nazwa)).join(';');

afterEach(sprzatnij);

describe('czy sesja karty należy do logowania otwartego w dokumencie (refreshPersistedSession)', () => {
  it('po zalogowaniu tak, po blokadzie nie', async () => {
    const d = await urzadzenie();
    const { loginId } = JSON.parse(d.win.sessionStorage.getItem(SESJA));
    expect(d.v.refreshPersistedSession(true)).toBe(true);
    expect(JSON.parse(d.win.sessionStorage.getItem(SESJA))).toMatchObject({ userId: d.A.userId, loginId });
    d.v.lock('manual');
    expect(d.v.refreshPersistedSession(true)).toBe(false);
    expect(d.win.sessionStorage.getItem(SESJA)).toBeNull();
  });

  const zmien = pola => ({ win }) => win.sessionStorage.setItem(SESJA, JSON.stringify({ ...JSON.parse(win.sessionStorage.getItem(SESJA)), ...pola }));
  for (const [opis, zmiana] of [
    ['wylogowanie na innej stronie tej karty', ({ win }) => win.sessionStorage.removeItem(SESJA)],
    ['nowe logowanie tego samego konta', zmien({ loginId: 'inne-logowanie' })],
    ['logowanie innego konta', d => zmien({ userId: d.B.userId, loginId: 'inne-logowanie' })(d)],
    ['zapis z innym kluczem', zmien({ keyB64: 'AAAA' })],
    ['logowanie jednorazowe w tej karcie', ({ win }) => win.sessionStorage.setItem(CHWILOWA, '1')],
    ['nieczytelny zapis', ({ win }) => win.sessionStorage.setItem(SESJA, '{')],
  ]) it('nie: ' + opis + '; zapis zostaje nietknięty', async () => {
    const d = await urzadzenie();
    zmiana(d);
    const zapis = d.win.sessionStorage.getItem(SESJA);
    expect(d.v.isUnlocked()).toBe(true);
    expect(d.v.refreshPersistedSession(true)).toBe(false);
    expect(d.win.sessionStorage.getItem(SESJA)).toBe(zapis);
  });
});

// Karta przeglądarki: strona główna (powłoka albo samodzielna) i opcjonalny panel w ramce. Wspólny dziennik kolejności;
// magazyny z prototypem jak w przeglądarce; sejf przy blokadzie próbuje pisać do magazynów wszystkich okien karty.
function karta({ powloka = false, sejf = {}, sejfPanelu = {}, blad = false } = {}) {
  const dziennik = [], ostrzezenia = [], okna = [];
  const okno = (nazwa, adres, stan) => {
    class Storage {
      setItem(klucz) { dziennik.push(nazwa + ': zapis ' + klucz); }
      removeItem(klucz) { dziennik.push(nazwa + ': usunięcie ' + klucz); }
      clear() { dziennik.push(nazwa + ': czyszczenie'); }
    }
    const win = { nasluchy: {}, bezczynnosc: vi.fn(), Storage, sessionStorage: new Storage(), localStorage: new Storage(), frames: [],
      document: { addEventListener: () => {}, body: { replaceChildren: () => dziennik.push(nazwa + ': pusta') }, documentElement: { classList: { contains: () => false } } },
      history: { replaceState: (_stan, _tytul, cel) => dziennik.push(nazwa + ': adres ' + cel) },
      location: { pathname: adres, search: '?x=1', reload: () => dziennik.push(nazwa + ': wczytanie') },
      addEventListener: (typ, fn, przechwycenie) => { (win.nasluchy[typ] ||= []).push({ fn, przechwycenie }); } };
    if (stan) win.VildaVault = { isUnlocked: () => stan.otwarty ?? true, refreshPersistedSession: od_razu => od_razu === true && (stan.biezaca ?? false),
      lock: powod => {
        dziennik.push(nazwa + ': blokada ' + powod);
        for (const { sessionStorage, localStorage } of okna) for (const magazyn of [sessionStorage, localStorage]) { magazyn.setItem('k', 'v'); magazyn.removeItem('k'); magazyn.clear(); }
        if (blad) throw new Error('fikcyjny błąd blokady');
      } };
    okna.push(win);
    return win;
  };
  const strona = okno('strona', '/app.html', sejf);
  const panel = powloka ? okno('panel', '/index.html', sejfPanelu) : null;
  if (powloka) Object.assign(strona, { VildaShell: {}, frames: [panel] });
  for (const win of okna) {
    win.top = strona;
    new Function('i', 'jt', 'Ot', 'lo', 'let Ri=false,vildaPageRetired=false;' + wycinek + ';us();')(
      win, () => win.VildaVault || null, (gdzie, error) => ostrzezenia.push(gdzie + ': ' + error.message), win.bezczynnosc);
  }
  const wroc = (win, persisted = true) => {
    const zdarzenie = { persisted, stopImmediatePropagation: vi.fn() };
    for (const { fn } of win.nasluchy.pageshow) fn(zdarzenie);
    return zdarzenie.stopImmediatePropagation.mock.calls.length;
  };
  return { dziennik, ostrzezenia, strona, panel, wroc };
}

describe('powrót strony z pamięci przeglądarki (pageshow)', () => {
  it('wylogowana strona: blokada bez śladu w magazynach, od razu pusta, wczytanie od nowa; dalszy kod strony nie rusza', () => {
    const k = karta();
    expect(k.wroc(k.strona)).toBe(1);
    expect(k.dziennik).toEqual(['strona: blokada idle', 'strona: pusta', 'strona: wczytanie']);
    expect(k.strona.bezczynnosc).not.toHaveBeenCalled();
    expect(k.ostrzezenia).toEqual([]);
  });

  const POWLOKA = ['strona: blokada idle', 'strona: pusta', 'strona: adres /app.html?x=1#/start', 'strona: wczytanie'];
  it('powłoka: zamyka kartę razem z panelami (także im odbiera zapis) i wczytuje się na Starcie', () => {
    const k = karta({ powloka: true });
    expect(k.wroc(k.strona)).toBe(1);
    expect(k.dziennik).toEqual(POWLOKA);
  });

  it('panel powiadomiony przed powłoką tylko ustępuje; kartę zamyka powłoka', () => {
    const k = karta({ powloka: true });
    expect(k.wroc(k.panel)).toBe(1);
    expect(k.dziennik).toEqual([]);
    expect(k.panel.bezczynnosc).not.toHaveBeenCalled();
    k.wroc(k.strona);
    expect(k.dziennik).toEqual(POWLOKA);
  });

  it('wystarczy jeden panel z otwartym, już nieaktualnym kontem', () => {
    const k = karta({ powloka: true, sejf: { otwarty: false } });
    k.wroc(k.panel); k.wroc(k.strona);
    expect(k.dziennik).toEqual(POWLOKA);
  });

  it('błąd blokady nie zostawia strony otwartej', () => {
    const k = karta({ blad: true });
    k.wroc(k.strona);
    expect(k.dziennik).toEqual(['strona: blokada idle', 'strona: pusta', 'strona: wczytanie']);
    expect(k.ostrzezenia).toEqual(['retireRestoredPage: fikcyjny błąd blokady']);
  });

  it('zamykana strona nie pyta „Opuścić stronę?”', () => {
    const k = karta();
    k.wroc(k.strona);
    const [wyjscie] = k.strona.nasluchy.beforeunload, zdarzenie = { stopImmediatePropagation: vi.fn() };
    expect(wyjscie.przechwycenie).toBe(true);
    wyjscie.fn(zdarzenie);
    expect(zdarzenie.stopImmediatePropagation).toHaveBeenCalledOnce();
  });

  for (const [opis, opcje] of [
    ['bez wylogowania', { sejf: { biezaca: true } }], ['sejf zamknięty', { sejf: { otwarty: false } }], ['strona bez sejfu', { sejf: null }],
    ['powłoka i panel z bieżącym kontem', { powloka: true, sejf: { biezaca: true }, sejfPanelu: { biezaca: true } }],
  ]) it('jak dotąd: ' + opis + ' — tylko sprawdzenie bezczynności', () => {
    const k = karta(opcje);
    for (const win of [k.panel, k.strona].filter(Boolean)) {
      expect(k.wroc(win)).toBe(0);
      expect(win.bezczynnosc).toHaveBeenCalledOnce();
      expect(win.nasluchy.beforeunload).toBeUndefined();
    }
    expect(k.dziennik).toEqual([]);
  });

  it('zwykłe wczytanie strony niczego nie sprawdza', () => {
    const k = karta();
    expect(k.wroc(k.strona, false)).toBe(0);
    expect(k.dziennik).toEqual([]);
    expect(k.strona.bezczynnosc).not.toHaveBeenCalled();
  });
});
