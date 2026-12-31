import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// P-OTYLOSC-DO-KARTY, etap 4, PR B: sekcja leczenia Karty (vilda_patient_treatment_ui.js) odświeża kartę otyłości po zmianach wizyty
// i wpisów, odkłada rysunek przy otwartym oknie, oddaje fokus i ogłasza żółtą linię. Funkcje są wycięte z pliku produkcyjnego;
// atrapą są elementy strony, sejf i VildaKartaOtylosci.
const PLIK = readFileSync(new URL('../../vilda_patient_treatment_ui.js', import.meta.url), 'utf8');
function fragment(od, doTekstu) {
  const i = PLIK.indexOf(od), j = PLIK.indexOf(doTekstu, i + od.length);
  if (i < 0 || j < 0) throw new Error(`vilda_patient_treatment_ui.js: nie znaleziono ${od} … ${doTekstu}`);
  return PLIK.slice(i, j);
}
const KOD = [fragment('  function saySlot(', '  function slotHeading('), fragment('  function observeVault(', '  // F (decyzje właściciela 2026-12-10, F1–F4)'),
  fragment('  function obesityBusy(', '  // Skok z Notatek'), fragment('  function sayListsAfterClick(', '  function mount(')].join('\n');
const LINIA = 'Listy pacjentów zobaczą zmianę po zapisie tej wizyty.', INNA = 'Zapis tej wizyty nie zmieni list pacjentów.';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

/** Elementy tylko z tym, czego używają wycięte funkcje. */
function element(cechy = {}) {
  const el = { textContent: '', dataset: {}, atrybuty: {}, dzieci: [], rodzic: null, setAttribute(k, v) { el.atrybuty[k] = v; }, getAttribute: (k) => el.atrybuty[k] ?? null,
    appendChild(x) { x.rodzic = el; el.dzieci.push(x); return x; }, contains(x) { for (let y = x; y; y = y.rodzic) if (y === el) return true; return false; },
    closest(s) { for (let y = el; y; y = y.rodzic) if (s === '[data-entry]' && 'data-entry' in y.atrybuty) return y; return null; },
    querySelectorAll: (s) => { const w = el.dzieci.flatMap((x) => [x, ...x.querySelectorAll('*')]); return s === '*' ? w : w.filter((x) => (s === 'button' ? x.przycisk : s === '[data-entry]' && 'data-entry' in x.atrybuty)); }, ...cechy };
  return el;
}
function strona() {
  const zdarzenia = new EventTarget(), sejf = {}, kart = { odswiez: vi.fn(), przerysuj: vi.fn() }, S = { okno: false, widoczna: true, naLinii: '', komunikat: '', wpisyWidac: true, kart, sejf, widoki: new Set(), odswiezenia: [] };
  const d = { activeElement: null, addEventListener: zdarzenia.addEventListener.bind(zdarzenia), querySelector: (s) => (s === '.vdo-dialog' && S.okno ? {} : null) };
  const w = { VildaKartaOtylosci: kart, setTimeout: (...a) => setTimeout(...a), clearTimeout: (t) => clearTimeout(t), addEventListener: zdarzenia.addEventListener.bind(zdarzenia) };
  for (const nazwa of ['onPatientSaved', 'onPatientNoteChanged', 'onPatientDeleted']) sejf[nazwa] = (fn) => { S[nazwa] = fn; };
  const F = new Function('w', 'd', 'instances', 'S', `'use strict';
    var OBESITY_MODULE = 'otylosc', SLOT_WAIT_MS = 4000, OBESITY_READ_MS = 150, OBESITY_MEASURE_MS = 300, obesityMeasureTimer = 0, LISTS_SAY_MS = 300, listsSaid = new Map(), obesityTimer = 0, obesityChanged = new Set(),
      ghOpened = new Map(), slotOpened = new Map(), slotReloads = new Map(), ghJump = null, activeEditor = null, watchedVaults = new WeakSet();
    function node() { return S.element(); }
    function slotSection(view) { return view.sekcja; }
    function obesityPanel(view) { return view.panel; }
    function ghEditing(view) { return view.gh === true; }
    function current(view) { return !view.disposed; }
    function destroy(view) { view.disposed = true; }
    function requestRefresh() {}
    function keepPlace(znajdz, rysuj) { rysuj(); }
    ${KOD}
    return { sayLists, sayListsAfterClick, saySlot, observeVault, drawPendingObesity };`)(w, d, S.widoki, Object.assign(S, { element }));
  /** Karta pacjenta; dialog — Karta w oknie. */
  S.karta = (patientId = 'p', { dialog = false } = {}) => {
    const sekcja = element({ hidden: false, getClientRects: () => (S.widoczna ? [1] : []), querySelector: () => sekcja.dzieci.find((x) => x.className === 'live') || sekcja.dzieci[0] || null });
    const panel = element({ querySelector: (s) => (s.startsWith('.vdo-listy') ? (S.naLinii ? { textContent: S.naLinii, getClientRects: () => (S.liniaZaslonieta ? [] : [1]) } : null)
      : s.startsWith('[data-po-dzialaniu]') ? (S.komunikat ? { textContent: S.komunikat, getClientRects: () => (S.wpisyWidac ? [1] : []) } : null)
      : panel.querySelectorAll('*').find((x) => s.includes(`"${x.atrybuty['data-widok']}"`)) || null) });
    const view = { patientId, vault: sejf, disposed: false, parked: false, pendingObesity: false, listsTimer: 0, sekcja, panel, root: { closest: () => (dialog ? {} : null) } };
    S.widoki.add(view);
    return view;
  };
  S.wyslij = (typ, detail) => { const e = new Event(typ); e.detail = detail; zdarzenia.dispatchEvent(e); };
  S.wpisz = (id, typ = 'input') => { const e = new Event(typ); Object.defineProperty(e, 'target', { value: { id } }); zdarzenia.dispatchEvent(e); };
  S.live = (view) => view.sekcja.dzieci[0]?.textContent ?? null;
  return Object.assign(S, F, { d });
}

describe('kiedy karta czyta dane', () => {
  it('zmiana wpisu, zapis wizyty, synchronizacja i „therapy-points-changed” z dziennika: jeden odczyt na serię; obce zdarzenia — żadnego', () => {
    const S = strona(), a = S.karta('a'), b = S.karta('b');
    S.observeVault(S.sejf);
    const ile = () => { vi.advanceTimersByTime(200); const n = S.kart.odswiez.mock.calls.map(([panel]) => (panel === a.panel ? 'a' : panel === b.panel ? 'b' : '?')).join(''); S.kart.odswiez.mockClear(); return n; };
    S.onPatientNoteChanged({ patientId: 'a' }); S.onPatientSaved({ patientId: 'a' });
    expect(ile()).toBe('a');
    S.onPatientSaved({ patientId: 'b' });
    expect(ile()).toBe('b');
    S.wyslij('vilda:sync-merged');
    expect(ile()).toBe('ab');
    S.wyslij('vilda:therapy-points-changed', { source: 'obesity-dziennik' });
    expect(ile()).toBe('ab');
    S.wyslij('vilda:therapy-points-changed', { source: 'gh' });
    S.onPatientNoteChanged({ patientId: 'inny' });
    expect(ile()).toBe('');
  });

  it('zmiana otwartej wizyty nie czyta danych; karta dostaje rysunek, który otwarte okno odkłada', () => {
    const S = strona(), a = S.karta(), rysuj = vi.fn();
    S.wyslij('vilda:home-encounter-changed');
    vi.advanceTimersByTime(200);
    expect(S.kart.przerysuj.mock.calls).toEqual([[a.panel, expect.any(Function)]]);
    expect(S.kart.odswiez).not.toHaveBeenCalled();
    const wRysunku = S.kart.przerysuj.mock.calls[0][1];
    S.okno = true;
    expect([wRysunku(rysuj), a.pendingObesity, rysuj.mock.calls.length]).toEqual([false, true, 0]);
    S.okno = false;
    S.drawPendingObesity(a);
    expect(S.kart.odswiez).toHaveBeenCalledTimes(1);
  });

  it('masa i wzrost w formularzu wizyty: jedno odświeżenie 300 ms po ostatniej zmianie; inne pola nic', () => {
    const S = strona(), a = S.karta(), ile = () => S.kart.przerysuj.mock.calls.length;
    S.wpisz('waist'); S.wpisz('vdoW', 'change');
    vi.advanceTimersByTime(1000);
    expect(ile()).toBe(0);
    S.wpisz('weight'); vi.advanceTimersByTime(299);
    S.wpisz('height', 'change'); vi.advanceTimersByTime(299);
    expect(ile()).toBe(0);
    vi.advanceTimersByTime(1);
    expect(S.kart.przerysuj.mock.calls).toEqual([[a.panel, expect.any(Function)]]);
    expect(S.kart.odswiez).not.toHaveBeenCalled();
  });
});

describe('rysunek karty', () => {
  it('otwarte okno odkłada rysunek, a po jego zamknięciu karta czyta dane jeszcze raz', () => {
    const S = strona(), a = S.karta(), rysuj = vi.fn();
    S.wyslij('vilda:sync-merged'); vi.advanceTimersByTime(200);
    const wRysunku = S.kart.odswiez.mock.calls[0][1];
    for (const otworz of [(tak) => { S.okno = tak; }, (tak) => { a.gh = tak; }]) {
      S.kart.odswiez.mockClear(); rysuj.mockClear();
      otworz(true);
      expect(wRysunku(rysuj)).toBe(false);
      S.drawPendingObesity(a);
      expect([rysuj.mock.calls.length, S.kart.odswiez.mock.calls.length]).toEqual([0, 0]);
      otworz(false);
      S.drawPendingObesity(a); S.drawPendingObesity(a);
      expect(S.kart.odswiez).toHaveBeenCalledTimes(1);
      expect(wRysunku(rysuj)).toBe(true);
      expect(rysuj).toHaveBeenCalledTimes(1);
    }
  });

  it('fokus wraca na tę samą zakładkę albo na przycisk tego samego wpisu; fokusu spoza karty nie rusza', () => {
    const S = strona(), a = S.karta();
    S.wyslij('vilda:sync-merged'); vi.advanceTimersByTime(200);
    const wRysunku = S.kart.odswiez.mock.calls[0][1];
    const przycisk = (rodzic, tekst, atrybuty = {}) => { const p = rodzic.appendChild(element({ przycisk: true, textContent: tekst, focus: () => { S.d.activeElement = p; } })); p.atrybuty = atrybuty; return p; };
    let zakladka, popraw;
    const rysuj = () => {
      a.panel.dzieci.forEach((x) => { x.rodzic = null; }); a.panel.dzieci = [];
      zakladka = przycisk(a.panel, 'Wpisy', { 'data-widok': 'wpisy' });
      for (const nr of ['w1', 'w2']) { const wiersz = a.panel.appendChild(element()); wiersz.atrybuty = { 'data-entry': nr }; popraw = przycisk(wiersz, 'Popraw'); }
    };
    rysuj();
    const dawna = S.d.activeElement = zakladka;
    wRysunku(rysuj);
    expect(S.d.activeElement).toBe(zakladka); expect(zakladka).not.toBe(dawna);
    S.d.activeElement = popraw;
    wRysunku(rysuj);
    expect(S.d.activeElement).toBe(popraw);
    const obcy = S.d.activeElement = element();
    wRysunku(rysuj);
    expect(S.d.activeElement).toBe(obcy);
  });
});

describe('ogłoszenie żółtej linii czytnikowi ekranu', () => {
  const po = (S, ...widoki) => { widoki.forEach((x) => S.sayLists(x)); vi.advanceTimersByTime(300); };

  it('raz, w elemencie, który już stoi; po 4 s pustym; przebudowa Karty nie powtarza, inny tekst i nowe wczytanie pacjenta — tak', () => {
    const S = strona(), a = S.karta();
    S.saySlot(a, a.sekcja, { state: {} });
    const live = a.sekcja.dzieci[0];
    expect([live.atrybuty.role, live.textContent]).toEqual(['status', '']);
    S.naLinii = LINIA;
    S.sayLists(a);
    expect(live.textContent).toBe('');
    po(S, a);
    expect(live.textContent).toBe(LINIA);
    vi.advanceTimersByTime(4000);
    expect([live.textContent, a.sekcja.dzieci]).toEqual(['', [live]]);
    // Przebudowa: nowa Karta, a linia przez chwilę ukryta (odczyt).
    const b = S.karta();
    S.naLinii = ''; S.sayLists(b); vi.advanceTimersByTime(100); S.naLinii = LINIA; po(S, b);
    expect(S.live(b)).toBeNull();
    S.naLinii = INNA; po(S, b);
    expect(S.live(b)).toBe(INNA);
    S.naLinii = ''; po(S, b);
    expect(S.live(b)).toBe('');
    S.naLinii = LINIA; po(S, b);
    S.wyslij('vilda:patient-loaded', { source: 'save', patientId: 'p' });
    const c = S.karta(); po(S, c);
    expect(S.live(c), 'zapis wizyty').toBeNull();
    S.wyslij('vilda:patient-loaded', { patientId: 'inny' });
    po(S, c);
    expect(S.live(c)).toBe(LINIA);
  });

  it('linia zasłonięta w CSS przez komunikat o zapisie: czytany jest tylko komunikat', () => {
    const S = strona(), a = S.karta();
    Object.assign(S, { naLinii: LINIA, liniaZaslonieta: true, komunikat: 'Zapisywanie…', wpisyWidac: true });
    po(S, a);
    expect(S.live(a)).toBe('Zapisywanie…');
    Object.assign(S, { liniaZaslonieta: false, komunikat: '' });
    po(S, a);
    expect(S.live(a)).toBe(LINIA);
  });

  it('komunikat po dodaniu wpisu: raz, gdy karta pokaże „Wpisy”; nie powtarza żółtej linii, a ona jego', () => {
    const S = strona(), a = S.karta(), DODANO = 'Dodano wpis z 10.11.2026.';
    S.naLinii = LINIA; po(S, a);
    expect(S.live(a)).toBe(LINIA);
    S.komunikat = DODANO; S.wpisyWidac = false; po(S, a); // jeszcze „Przegląd”
    expect(S.live(a)).toBe(LINIA);
    const b = S.karta(); // przebudowa z widokiem „Wpisy”
    S.wpisyWidac = true; po(S, b);
    expect(S.live(b)).toBe(DODANO);
    po(S, S.karta()); vi.advanceTimersByTime(4000);
    S.komunikat = ''; po(S, b);
    expect(S.live(b)).toBe('');
    S.komunikat = DODANO; S.naLinii = INNA; po(S, b);
    expect(S.live(b)).toBe(`${INNA} ${DODANO}`);
  });

  it('linia zasłonięta przez zakładkę karty: ogłoszona raz, po kliknięciu, które ją odsłoni', () => {
    const S = strona(), a = S.karta(), w = { target: { closest: (s) => (s === '.vilda-ko-karta' ? {} : null) } }, poza = { target: { closest: () => null } };
    const klik = (ev) => { S.sayListsAfterClick(a, ev); vi.advanceTimersByTime(300); };
    Object.assign(S, { naLinii: LINIA, liniaZaslonieta: true });
    po(S, a); klik(w);
    expect(S.live(a), 'nadal zasłonięta').toBeNull();
    S.liniaZaslonieta = false;
    klik(poza); klik({ target: {} });
    expect(S.live(a), 'kliknięcie poza kartą').toBeNull();
    klik(w);
    expect(S.live(a)).toBe(LINIA);
    vi.advanceTimersByTime(4000);
    klik(w);
    S.liniaZaslonieta = true; klik(w); S.liniaZaslonieta = false; klik(w);
    expect(S.live(a), 'drugi raz').toBe('');
    const b = S.karta('q');
    b.disposed = true;
    S.sayListsAfterClick(b, w); vi.advanceTimersByTime(300);
    expect(S.live(b), 'zamknięta Karta').toBeNull();
    // Słuchacz jest na korzeniu widoku i znika razem z nim.
    expect(PLIK).toContain("root.addEventListener('click', function (event) { sayListsAfterClick(view, event); }, { signal: view.ownerAbort.signal });");
  });

  it('sekcja niewidoczna w chwili zmiany: bez ogłoszenia, także później', () => {
    const S = strona(), a = S.karta();
    S.widoczna = false; S.naLinii = LINIA; po(S, a);
    S.widoczna = true; po(S, a);
    expect(S.live(a)).toBeNull();
  });

  it('Karta w oknie nad Kartą w Gabinecie: każda ma swój tekst i mówi go raz', () => {
    const S = strona(), a = S.karta(), okno = S.karta('p', { dialog: true });
    S.naLinii = LINIA; po(S, a);
    S.naLinii = INNA; po(S, okno);
    expect([S.live(a), S.live(okno)]).toEqual([LINIA, INNA]);
    vi.advanceTimersByTime(4000);
    S.naLinii = LINIA; po(S, a);
    S.naLinii = INNA; po(S, okno);
    expect([S.live(a), S.live(okno)]).toEqual(['', '']);
  });
});
