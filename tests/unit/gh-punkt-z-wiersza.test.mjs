import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-GH-PUNKT-Z-WIERSZA (D8). Funkcje czyste modułu vilda_gh_punkt_z_wiersza.js na prawdziwych VildaGhPunkty
// i VildaGhDawka (bez DOM — zachowanie panelu na Start sprawdza tests/e2e/gh-punkt-z-wiersza.spec.mjs).
// Punkt powstaje regułami punktu wstecznego (VildaGhPunkty.polaZPodawanej('wsteczny')), więc przypadki
// „wejście → oczekiwany wynik” liczą dawkę tak jak formularz wsteczny monitora DocPro. Dane wyłącznie FIKCYJNE.

const w = { document: { readyState: 'complete', getElementById: () => null, addEventListener: () => {} } };
// P-GH-WZNOWIENIE, część 2: reguła rodzaju punktu liczy kursy z VildaTrajectoryAnalysis.ghKursy (na index.html ładowany
// obok vilda_gh_punkty.js), więc okno testu ma też moduł trajektorii.
for (const plik of ['vilda_gh_opakowania_dane.js', 'vilda_gh_dawka_dane.js', 'vilda_gh_dawka.js', 'vilda_gh_punkty.js',
  'vilda_trajectory_analysis.js', 'vilda_gh_programy_dane.js', 'vilda_gh_punkt_z_wiersza.js']) loadBrowserScript(plik, w);
const M = w.VildaGhPunktZWiersza;
const A = w.VildaGhPunkty;
const E = w.VildaGhDawka;
const D = w.VildaGhProgramyDane;

const punkt = (id, type, nadpisania = {}) => ({
  id, type, ageYears: 8, ageMonths: 0, weight: 25, height: 122, boneAge: null, dose: 0.028, doseUnit: 'mg/kg/d',
  drug: 'Omnitrope 10 mg', program: 'SNP', igf1: null, igf1Unit: 'ng/mL', igf1DaysSinceDose: null, doseAbs: 0.7,
  ...nadpisania,
});
const WLACZENIE = punkt('fikc-1', 'start');
const KONTYNUACJA = punkt('fikc-2', 'continue', { ageMonths: 6, weight: 27, height: 125.5, doseAbs: 0.8 });
const WIERSZ = { lata: '9', miesiace: '0', wzrost: '128.6', masa: '29.1', wiekKostny: '' };

describe('pomiarWiersza i stanPrzycisku', () => {
  it('kompletny pomiar: liczby z napisów pól, wiek w miesiącach; pusty miesiąc = 0', () => {
    expect(M.pomiarWiersza(WIERSZ)).toMatchObject({ lata: 9, miesiace: 0, wzrost: 128.6, masa: 29.1, wiekKostny: null, kompletny: true, wiekMies: 108 });
    expect(M.pomiarWiersza({ ...WIERSZ, miesiace: '' })).toMatchObject({ miesiace: 0, kompletny: true });
    expect(M.pomiarWiersza({ ...WIERSZ, wiekKostny: '9,5' }).wiekKostny).toBe(9.5);
  });

  it.each([
    ['brak wzrostu', { wzrost: '' }], ['masa 0', { masa: '0' }], ['wiek 0 l. 0 mies.', { lata: '0', miesiace: '0' }], ['brak wieku', { lata: '' }],
  ])('niekompletny pomiar (%s): przycisk widoczny, nieaktywny, z powodem', (_n, zmiana) => {
    const p = M.pomiarWiersza({ ...WIERSZ, ...zmiana });
    expect(p.kompletny).toBe(false);
    expect(M.stanPrzycisku([WLACZENIE], p, true)).toEqual({ widoczny: true, aktywny: false, powod: 'Uzupełnij wiek, wzrost i masę w tym wierszu.' });
  });

  it('bez punktów leczenia albo bez gotowych modułów — przycisku nie ma; kurs bez Włączenia (pierwszy punkt Kontynuacją) — jest (5a, decyzja 5A 5)', () => {
    const p = M.pomiarWiersza(WIERSZ);
    const brak = { widoczny: false, aktywny: false, powod: null };
    expect(M.stanPrzycisku([], p, true)).toEqual(brak);
    // 5a (5A 5, P-GH-PIERWSZA-KONTYNUACJA): pierwszy punkt kursu może być Kontynuacją — przycisk jest u każdego pacjenta
    // z punktami (dawniej, decyzja 2026-10-07: tylko przy punkcie Włączenia).
    expect(M.stanPrzycisku([KONTYNUACJA], p, true)).toEqual({ widoczny: true, aktywny: true, powod: null });
    expect(M.stanPrzycisku([WLACZENIE], p, false)).toEqual(brak);
    expect(M.stanPrzycisku([null, 5], p, true)).toEqual(brak);
    // Pusty wiersz (karta zawsze ma jeden do wpisania pomiaru) — bez przycisku.
    const pusty = M.pomiarWiersza({ lata: '', miesiace: '', wzrost: '', masa: '', wiekKostny: '' });
    expect(pusty.pusty).toBe(true);
    expect(M.stanPrzycisku([WLACZENIE], pusty, true)).toEqual(brak);
  });

  it('w tym samym wieku (lata i miesiące) jest już punkt — przycisk nieaktywny z wiekiem w powodzie (WK6 w. 3); inny wiek — aktywny', () => {
    expect(M.stanPrzycisku([WLACZENIE, KONTYNUACJA], M.pomiarWiersza({ ...WIERSZ, lata: '8', miesiace: '6' }), true))
      .toEqual({ widoczny: true, aktywny: false, powod: 'W wieku 8 l. 6 mies. pacjent ma już punkt leczenia GH.' });
    expect(M.TEKSTY.zajetyMiesiac(0)).toBe('W wieku 0 l. 0 mies. pacjent ma już punkt leczenia GH.');
    expect(M.TEKSTY.zajetyMiesiac(161)).toBe('W wieku 13 l. 5 mies. pacjent ma już punkt leczenia GH.');
    expect(M.stanPrzycisku([WLACZENIE, KONTYNUACJA], M.pomiarWiersza(WIERSZ), true)).toEqual({ widoczny: true, aktywny: true, powod: null });
  });
});

describe('tekstPomiaru — podsumowanie bieżącego pomiaru w panelu (P-GH-PUNKT-Z-WIERSZA-ZGODNOSC)', () => {
  it('kompletny pomiar: ten sam tekst co przy otwarciu panelu (przecinek dziesiętny, wiek kostny „—”)', () => {
    expect(M.tekstPomiaru(M.pomiarWiersza({ lata: '9', miesiace: '0', wzrost: '128.6', masa: '29.1', wiekKostny: '' })))
      .toBe('Wiek 9 l. 0 mies. · wzrost 128,6 cm · masa 29,1 kg · wiek kostny —');
    expect(M.tekstPomiaru(M.pomiarWiersza({ lata: '9', miesiace: '', wzrost: '128,6', masa: '20', wiekKostny: '9.5' })))
      .toBe('Wiek 9 l. 0 mies. · wzrost 128,6 cm · masa 20 kg · wiek kostny 9,5 l.');
  });

  it('brakujące pole jako „—” — panel pokazuje niekompletny wiersz, którego zapis jest zablokowany', () => {
    const pm = M.pomiarWiersza({ lata: '9', miesiace: '0', wzrost: '128.6', masa: '', wiekKostny: '' });
    expect(M.tekstPomiaru(pm)).toBe('Wiek 9 l. 0 mies. · wzrost 128,6 cm · masa — · wiek kostny —');
    expect(M.stanPrzycisku([{ id: 'a', type: 'start', ageYears: 8, ageMonths: 0 }], pm, true))
      .toEqual({ widoczny: true, aktywny: false, powod: M.TEKSTY.niekompletny });
    expect(M.tekstPomiaru(M.pomiarWiersza({}))).toBe('Wiek — · wzrost — · masa — · wiek kostny —');
  });

  it('komunikat odmowy, gdy wiersz różni się od pokazanego pomiaru', () => {
    expect(M.TEKSTY.pomiarZmieniony).toBe('Pomiar w wierszu się zmienił. Sprawdź dane w panelu i zapisz ponownie.');
  });
});

describe('wartości domyślne panelu i etykiety', () => {
  it('program i preparat ostatniego punktu (najstarszy wiek, nie ostatni na liście)', () => {
    const starszy = punkt('fikc-3', 'continue', { ageYears: 10, program: 'ZT', drug: 'Genotropin 12 mg' });
    expect(M.domyslne([WLACZENIE, starszy, KONTYNUACJA], D)).toMatchObject({ program: 'ZT', preparat: 'Genotropin 12 mg', punkt: starszy });
  });

  it('program spoza danych — pierwszy program (preparat zostaje, jeśli jest w tym programie); preparat spoza programu — pierwszy preparat programu', () => {
    expect(M.domyslne([punkt('x', 'start', { program: 'NIEZNANY' })], D)).toMatchObject({ program: 'SNP', preparat: 'Omnitrope 10 mg' });
    expect(M.domyslne([punkt('x', 'start', { program: 'NIEZNANY', drug: 'Increlex 40 mg' })], D)).toMatchObject({ program: 'SNP', preparat: 'Omnitrope 5 mg' });
    expect(M.domyslne([punkt('x', 'start', { program: 'IGF-1', drug: 'Omnitrope 10 mg' })], D)).toMatchObject({ program: 'IGF-1', preparat: 'Increlex 40 mg' });
    expect(M.domyslne([], D)).toMatchObject({ program: 'SNP', preparat: 'Omnitrope 5 mg', punkt: null });
  });

  it('pole dawki jak w formularzu wstecznym monitora: etykieta i przykład według schematu preparatu', () => {
    expect(M.poleDawki(M.schematPreparatu(E, 'Omnitrope 10 mg'))).toEqual({ etykieta: 'Dawka podawana (mg/dobę)', przyklad: 'np. 0,9' });
    expect(M.poleDawki(M.schematPreparatu(E, 'Ngenla 60 mg'))).toEqual({ etykieta: 'Dawka podawana (mg/tydzień)', przyklad: 'np. 4,9' });
    expect(M.poleDawki(M.schematPreparatu(E, 'Increlex 40 mg'))).toEqual({ etykieta: 'Dawka na podanie, 2× na dobę (mg)', przyklad: 'np. 0,8' });
    expect(M.schematPreparatu(null, 'Ngenla 60 mg')).toBe('dobowy');
  });

  it('etykieta wiersza punktu GH', () => {
    // 5a (E5 7): bez „· poprawki w DocPro” — punkty poprawia się w Karcie pacjenta.
    expect(M.etykietaWierszaGh(WLACZENIE)).toBe('Punkt leczenia GH · Włączenie leczenia');
    expect(M.etykietaWierszaGh(KONTYNUACJA)).toBe('Punkt leczenia GH · Kontynuacja leczenia');
    expect(M.etykietaWierszaGh({ type: 'end' })).toBe('Punkt leczenia GH · Zakończenie leczenia');
    expect(M.etykietaWierszaGh(null)).toBe('Punkt leczenia GH · punkt');
  });
});

describe('przygotujPunkt — reguły punktu wstecznego z VildaGhPunkty (wejście → oczekiwany wynik)', () => {
  const L = [WLACZENIE, KONTYNUACJA];
  const pomiar = M.pomiarWiersza(WIERSZ);
  const wybor = (z) => ({ typ: 'continue', program: 'SNP', preparat: 'Omnitrope 10 mg', podawana: '0.9', igf1: '', dniIgf: '', ...z });

  it('Omnitrope 10 mg, 0,9 mg/d, 29,1 kg → dose 0,9/29,1 mg/kg/d, doseAbs 0,9 mg/d; pomiar z wiersza; rekord 15 kluczy', () => {
    const w1 = M.przygotujPunkt(A, L, pomiar, wybor());
    expect(w1.ok).toBe(true);
    expect(Object.keys(w1.punkt)).toEqual(A.KLUCZE);
    expect(w1.punkt).toMatchObject({
      type: 'continue', ageYears: 9, ageMonths: 0, weight: 29.1, height: 128.6, boneAge: null,
      dose: 0.9 / 29.1, doseUnit: 'mg/kg/d', drug: 'Omnitrope 10 mg', program: 'SNP', igf1: null, igf1Unit: 'ng/mL',
      igf1DaysSinceDose: null, doseAbs: 0.9,
    });
    expect(typeof w1.punkt.id).toBe('string');
  });

  it('Ngenla 60 mg, 20 mg/tydz, IGF-1 250 bez dni → dose 20/29,1 mg/kg/tydz, doseAbs 20/7 mg/d, 4 dni od dawki', () => {
    const w1 = M.przygotujPunkt(A, L, pomiar, wybor({ preparat: 'Ngenla 60 mg', podawana: '20', igf1: '250' }));
    expect(w1.punkt).toMatchObject({ dose: 20 / 29.1, doseUnit: 'mg/kg/tydz', doseAbs: 20 / 7, igf1: 250, igf1DaysSinceDose: 4 });
  });

  it('Increlex 40 mg (program IGF-1), 0,8 mg na podanie → dawka dobowa 2 × 0,8: dose 1,6/29,1 mg/kg/d, doseAbs 1,6 mg/d', () => {
    const w1 = M.przygotujPunkt(A, L, pomiar, wybor({ program: 'IGF-1', preparat: 'Increlex 40 mg', podawana: '0.8' }));
    expect(w1.punkt).toMatchObject({ dose: 1.6 / 29.1, doseUnit: 'mg/kg/d', doseAbs: 1.6, program: 'IGF-1' });
  });

  it('wiek kostny z wiersza trafia do punktu', () => {
    const w1 = M.przygotujPunkt(A, L, M.pomiarWiersza({ ...WIERSZ, wiekKostny: '8.5' }), wybor());
    expect(w1.punkt.boneAge).toBe(8.5);
  });

  // P-GH-WZNOWIENIE, część 2: odmowa drugiego Włączenia w kursie tekstem reguły kursów (dotąd „Punkt „Włączenie
  // leczenia” został już dodany.”).
  it.each([
    ['drugie Włączenie', { typ: 'start' }, 'Ten kurs leczenia ma już punkt „Włączenie leczenia”. Nowe Włączenie można dodać po „Zakończeniu leczenia”.'],
    ['pusta dawka', { podawana: '' }, 'Upewnij się, że wprowadziłeś poprawne, dodatnie dane: wiek, wagę, wzrost oraz dawkę.'],
    ['dawka 0', { podawana: '0' }, 'Upewnij się, że wprowadziłeś poprawne, dodatnie dane: wiek, wagę, wzrost oraz dawkę.'],
    ['pusty preparat', { preparat: '' }, 'Wybierz program i preparat w formularzu wstecznego punktu.'],
  ])('odmowa: %s — komunikat z VildaGhPunkty, bez punktu', (_n, z, komunikat) => {
    expect(M.przygotujPunkt(A, L, pomiar, wybor(z))).toEqual({ ok: false, komunikat });
  });

  it('drugie Zakończenie — odmowa (tekst reguły kursów, dotąd „Punkt „Zakończenie leczenia” został już dodany.”); pierwsze Zakończenie — punkt', () => {
    const koniec = punkt('fikc-9', 'end', { ageYears: 12 });
    expect(M.przygotujPunkt(A, [...L, koniec], pomiar, wybor({ typ: 'end' }))).toEqual({ ok: false, komunikat: 'Ten kurs leczenia ma już punkt „Zakończenie leczenia”.' });
    expect(M.przygotujPunkt(A, L, pomiar, wybor({ typ: 'end' })).punkt.type).toBe('end');
  });

  it('ten sam wynik co formularz wsteczny monitora (VildaGhPunkty.polaZPodawanej z polami jak w ghAddRetroPoint)', () => {
    const w1 = M.przygotujPunkt(A, L, pomiar, wybor({ igf1: '310', dniIgf: '2' }));
    const wsteczny = A.polaZPodawanej({ typ: 'continue', lata: '9', miesiace: '0', masa: '29.1', wzrost: '128.6', wiekKostny: '',
      podawana: '0.9', preparat: 'Omnitrope 10 mg', program: 'SNP', igf1: '310', dniIgf: '2' }, 'wsteczny');
    const { id: _id, ...bezId } = w1.punkt;
    expect(bezId).toEqual(wsteczny.pola);
  });
});

// P-GH-WZNOWIENIE, część 2: rodzaj punktu z wiersza sprawdza reguła kursów z WIEKIEM pomiaru wiersza; radio pokazuje
// rodzaje możliwe w tym wieku, przycisk w przerwie między kursami jest nieaktywny. Wiek lata;miesiące.
describe('rodzajeWWieku, stanPrzycisku i przygotujPunkt — reguła kursów (P-GH-WZNOWIENIE, część 2)', () => {
  const ZAKONCZENIE = punkt('fikc-z', 'end', { ageYears: 9, ageMonths: 6, weight: 30, height: 131, doseAbs: 0.9 });
  const ZAMKNIETY = [WLACZENIE, KONTYNUACJA, ZAKONCZENIE];
  const wiersz = (lata, mies) => M.pomiarWiersza({ ...WIERSZ, lata: String(lata), miesiace: String(mies) });
  const ok = (r) => ({ start: r.start.ok, continue: r.continue.ok, end: r.end.ok, domyslny: r.domyslny });
  const wybor = (z) => ({ typ: 'continue', program: 'SNP', preparat: 'Omnitrope 10 mg', podawana: '0.9', igf1: '', dniIgf: '', ...z });

  it('po Zakończeniu (wiersz 10;0): tylko Włączenie (wznowienie), domyślne Włączenie; Kontynuacja i Zakończenie z powodem', () => {
    const r = M.rodzajeWWieku(A, ZAMKNIETY, wiersz(10, 0));
    expect(ok(r)).toEqual({ start: true, continue: false, end: false, domyslny: 'start' });
    expect(r.continue.komunikat).toBe('Po „Zakończeniu leczenia” dodaj najpierw „Włączenie leczenia” (wznowienie leczenia).');
    expect(r.end.komunikat).toBe('Ten kurs leczenia ma już punkt „Zakończenie leczenia”.');
    expect(M.stanPrzycisku(ZAMKNIETY, wiersz(10, 0), true, r)).toEqual({ widoczny: true, aktywny: true, powod: null });
    // Zapis: Włączenie przyjęte, Kontynuacja odrzucona tekstem reguły kursów.
    expect(M.przygotujPunkt(A, ZAMKNIETY, wiersz(10, 0), wybor({ typ: 'start' })).punkt).toMatchObject({ type: 'start', ageYears: 10, ageMonths: 0 });
    expect(M.przygotujPunkt(A, ZAMKNIETY, wiersz(10, 0), wybor())).toEqual({ ok: false, komunikat: r.continue.komunikat });
  });

  it('w środku zamkniętego kursu (wiersz 9;0): Kontynuacja jak dotąd; Włączenie i Zakończenie — nie', () => {
    expect(ok(M.rodzajeWWieku(A, ZAMKNIETY, wiersz(9, 0)))).toEqual({ start: false, continue: true, end: false, domyslny: 'continue' });
  });

  it('kurs otwarty z Włączeniem (wiersz po ostatnim punkcie): Kontynuacja i Zakończenie, domyślnie Kontynuacja — jak dotąd', () => {
    expect(ok(M.rodzajeWWieku(A, [WLACZENIE, KONTYNUACJA], wiersz(9, 0)))).toEqual({ start: false, continue: true, end: true, domyslny: 'continue' });
    // Wiersz przed ostatnim punktem kursu: Zakończenie nie (musi być ostatnim punktem kursu).
    expect(ok(M.rodzajeWWieku(A, [WLACZENIE, punkt('fikc-k10', 'continue', { ageYears: 10 })], wiersz(9, 0))))
      .toEqual({ start: false, continue: true, end: false, domyslny: 'continue' });
  });

  it('przerwa między kursami (wiersz 10;0 przy Z 9;6 i wznowieniu 11;0): żaden rodzaj — przycisk nieaktywny z powodem', () => {
    const L = [...ZAMKNIETY, punkt('fikc-w11', 'start', { ageYears: 11, height: 138 })];
    const r = M.rodzajeWWieku(A, L, wiersz(10, 0));
    expect(ok(r)).toEqual({ start: false, continue: false, end: false, domyslny: 'continue' });
    expect(M.stanPrzycisku(L, wiersz(10, 0), true, r)).toEqual({ widoczny: true, aktywny: false, powod: M.TEKSTY.przerwa });
    // Bez rodzajów (dotychczasowe wywołanie) — jak dotąd aktywny; zajęty miesiąc ma pierwszeństwo.
    expect(M.stanPrzycisku(L, wiersz(10, 0), true)).toEqual({ widoczny: true, aktywny: true, powod: null });
    expect(M.stanPrzycisku(L, wiersz(9, 6), true, M.rodzajeWWieku(A, L, wiersz(9, 6))).powod).toBe(M.TEKSTY.zajetyMiesiac(114));
  });

  it('stary zapis W2 (Kontynuacja po Zakończeniu): wiersz przed pierwszym punktem kursu — Włączenie (dopisanie), domyślne Włączenie', () => {
    const W2 = [...ZAMKNIETY, punkt('fikc-k11', 'continue', { ageYears: 11, height: 138 })];
    expect(ok(M.rodzajeWWieku(A, W2, wiersz(10, 6)))).toEqual({ start: true, continue: false, end: false, domyslny: 'start' });
    expect(ok(M.rodzajeWWieku(A, W2, wiersz(11, 6)))).toEqual({ start: false, continue: false, end: true, domyslny: 'end' });
  });

  it('niekompletny pomiar albo brak API — bez rodzajów (null)', () => {
    expect(M.rodzajeWWieku(A, ZAMKNIETY, M.pomiarWiersza({ ...WIERSZ, wzrost: '' }))).toBeNull();
    expect(M.rodzajeWWieku(null, ZAMKNIETY, wiersz(10, 0))).toBeNull();
  });

  it('TEKSTY.przerwa', () => {
    expect(M.TEKSTY.przerwa).toBe('W tym wieku nie można dodać punktu leczenia GH: to przerwa po „Zakończeniu leczenia”, przed kolejnym „Włączeniem leczenia”.');
  });
});

describe('VildaGhProgramyDane', () => {
  it('sześć programów w kolejności pola „Program” karty; IGF-1 wyłącznie z mekaserminą; dane zamrożone', () => {
    expect(D.programy.map((p) => p.kod)).toEqual(['SNP', 'ZT', 'PWS', 'SGA', 'PNN', 'IGF-1']);
    expect(M.preparatyProgramu(D, 'IGF-1')).toEqual(['Increlex 40 mg']);
    expect(M.preparatyProgramu(D, 'SNP')).toEqual(['Omnitrope 5 mg', 'Omnitrope 10 mg', 'Genotropin 5,3 mg', 'Genotropin 12 mg', 'Ngenla 24 mg', 'Ngenla 60 mg']);
    expect(Object.isFrozen(D) && Object.isFrozen(D.programy) && Object.isFrozen(D.programy[0]) && Object.isFrozen(D.programy[0].preparaty)).toBe(true);
    // Każdy preparat programu ma dane dawkowania w VildaGhDawka (schemat, krok).
    for (const p of D.programy) for (const lek of p.preparaty) expect(E.preparat(lek), lek).toBeTruthy();
  });
});

// Recenzja raty 1 etapu 4a (P-GH-DO-KARTY): kontrola negatywna bramki wersji API panelu (`api()`: tylko VildaGhPunkty
// wersji 5). Dotąd bramkę panelu sprawdzała tylko droga pozytywna e2e — zmiana na np. `wersja >= 4` przeszłaby wszystkie
// testy. Atrapa DOM: kontener #advMeasurements z jednym wierszem ręcznym 9;0; prawdziwe odswiez() i obsługa kliknięcia.
describe('Bramka wersji API panelu wiersza (P-GH-DO-KARTY etap 4a, rata 1)', () => {
  function oknoZWierszem() {
    const element = (tag) => {
      const e = {
        tagName: tag, className: '', textContent: '', disabled: false, title: '', parentNode: null, dzieci: [], atrybuty: {}, klik: null,
        appendChild(c) { c.parentNode = e; e.dzieci.push(c); return c; },
        removeChild(c) { e.dzieci = e.dzieci.filter((x) => x !== c); c.parentNode = null; return c; },
        setAttribute(n, v) { e.atrybuty[n] = String(v); },
        removeAttribute(n) { delete e.atrybuty[n]; },
        getAttribute(n) { return Object.prototype.hasOwnProperty.call(e.atrybuty, n) ? e.atrybuty[n] : null; },
        addEventListener(typ, f) { if (typ === 'click') e.klik = f; },
      };
      return e;
    };
    const akcje = element('div');
    const pola = { '.adv-age-years': '9', '.adv-age-months': '0', '.adv-height': '128.6', '.adv-weight': '29.1', '.adv-bone-age': '' };
    const wiersz = {
      nextElementSibling: null, getAttribute: () => null, classList: { contains: (c) => c === 'measure-row' },
      querySelector: (sel) => {
        if (sel === '.adv-history-analysis-actions') return akcje;
        if (sel === '.gh-z-wiersza-btn') return akcje.dzieci.find((c) => c.className === 'gh-z-wiersza-btn') || null;
        return Object.prototype.hasOwnProperty.call(pola, sel) ? { value: pola[sel] } : null;
      },
    };
    const statusy = [];
    const kontener = {
      querySelectorAll: (sel) => (sel === '.measure-row' ? [wiersz] : []),
      parentNode: { insertBefore: (s) => statusy.push(s) },
    };
    let podlaczony = false; // przy ładowaniu bez kontenera: init() nie startuje (bez obserwatora i słuchaczy)
    const okno = {
      document: {
        readyState: 'complete', createElement: element, addEventListener() {},
        getElementById: (id) => (id === 'advMeasurements' && podlaczony ? kontener : null),
      },
      VildaPersistence: { readModuleJSON: () => [WLACZENIE, KONTYNUACJA], writeModuleJSON: () => true },
    };
    for (const plik of ['vilda_gh_opakowania_dane.js', 'vilda_gh_dawka_dane.js', 'vilda_gh_dawka.js', 'vilda_gh_punkty.js',
      'vilda_trajectory_analysis.js', 'vilda_gh_programy_dane.js', 'vilda_gh_punkt_z_wiersza.js']) loadBrowserScript(plik, okno);
    podlaczony = true;
    const przycisk = () => akcje.dzieci.find((c) => c.className === 'gh-z-wiersza-btn') || null;
    return { okno, przycisk, statusy };
  }

  it('API wersji 5 — przycisk przy wierszu ręcznym (kontrola atrapy)', () => {
    const { okno, przycisk } = oknoZWierszem();
    expect(okno.VildaGhPunkty.wersja).toBe(5);
    okno.VildaGhPunktZWiersza.odswiez();
    expect(przycisk()).not.toBeNull();
    // 5a (E5 3, 11): przycisk wiersza zawsze nieaktywny z dymkiem; stan pomiaru (gotowy) czyta przycisk Startu „Dodaj punkt GH
    // w Karcie pacjenta” z data-gh-stan / data-gh-powod.
    expect([przycisk().textContent, przycisk().disabled, przycisk().title]).toEqual([M.TEKSTY.przycisk, true, M.TEKSTY.tylkoKarta]);
    expect([przycisk().getAttribute('data-gh-stan'), przycisk().getAttribute('data-gh-powod')]).toEqual(['gotowy', '']);
    expect(M.TEKSTY.tylkoKarta).toBe('Punkty dodasz i poprawisz w Karcie pacjenta w Gabinecie.');
  });

  for (const wersja of [4, 6]) {
    it(`API wersji ${wersja} (np. plik z pamięci przeglądarki) — brak przycisku, kliknięcie dawnego: prośba o odświeżenie, bez zapisu`, () => {
      const { okno, przycisk, statusy } = oknoZWierszem();
      okno.VildaGhPunktZWiersza.odswiez();
      const dawny = przycisk();
      expect(dawny).not.toBeNull();
      const zapisy = [];
      okno.VildaPersistence.writeModuleJSON = (...a) => { zapisy.push(a); return true; };
      okno.VildaGhPunkty = Object.freeze({ ...okno.VildaGhPunkty, wersja });
      dawny.klik();
      expect(statusy.map((s) => s.textContent)).toEqual([M.TEKSTY.odswiez]);
      okno.VildaGhPunktZWiersza.odswiez();
      expect(przycisk()).toBeNull();
      expect(zapisy).toEqual([]);
    });
  }
});

// P-GH-DO-KARTY etap 4a, rata 2 (P-GH-PUNKTY-KARTA): wersja 2 udostępnia blokowi „Punkty leczenia” Karty te same reguły
// (eksport, nie kopia). Zachowanie panelu wiersza bez zmian — powyższe przypadki przechodzą na wersji 2.
describe('wersja 2: eksporty dla bloku punktów Karty', () => {
  it('wersja 2; nazwy rodzajów zamrożone; liczba z przecinkiem; wiek w miesiącach i tekst wieku', () => {
    expect(M.wersja).toBe(2);
    expect(M.NAZWY_RODZAJOW).toEqual({ start: 'Włączenie leczenia', continue: 'Kontynuacja leczenia', end: 'Zakończenie leczenia' });
    expect(Object.isFrozen(M.NAZWY_RODZAJOW)).toBe(true);
    expect([M.liczba('27,9'), M.liczba(' 0.8 '), M.liczba(''), M.liczba('x'), M.liczba(null)]).toEqual([27.9, 0.8, null, null, null]);
    expect(M.liczba('27,9')).not.toBe(27);
    expect(M.wiekMiesPunktu({ ageYears: 9, ageMonths: 9 })).toBe(117);
    expect(M.wiekMiesPunktu({})).toBe(0);
    expect(M.wiekTekst(10, 5)).toBe('10 l. 5 mies.');
  });

  it('zajetyMiesiac: punkt (obiekt) w tym samym miesiącu wieku; stanPrzycisku korzysta z tej samej reguły', () => {
    expect(M.zajetyMiesiac([WLACZENIE, KONTYNUACJA], 102)).toBe(true);
    expect(M.zajetyMiesiac([WLACZENIE, KONTYNUACJA], 103)).toBe(false);
    expect(M.zajetyMiesiac([null, 5, 'x'], 0)).toBe(false);
    expect(M.zajetyMiesiac(undefined, 96)).toBe(false);
  });

  it('kluczPomiaru: ten sam pomiar = ten sam klucz; zmiana masy albo wieku kostnego zmienia klucz', () => {
    const k = M.kluczPomiaru(M.pomiarWiersza(WIERSZ));
    expect(M.kluczPomiaru(M.pomiarWiersza({ ...WIERSZ }))).toBe(k);
    expect(M.kluczPomiaru(M.pomiarWiersza({ ...WIERSZ, masa: '29.2' }))).not.toBe(k);
    expect(M.kluczPomiaru(M.pomiarWiersza({ ...WIERSZ, wiekKostny: '9' }))).not.toBe(k);
  });

  it('importDoKarty: bez mostka — null i nic nie planuje; z mostkiem — zwłoka po oknie blokady (+60 ms), wywołanie przez setTimeout', () => {
    const okno = { document: { readyState: 'complete', getElementById: () => null, addEventListener: () => {} } };
    for (const plik of ['vilda_gh_opakowania_dane.js', 'vilda_gh_dawka_dane.js', 'vilda_gh_dawka.js', 'vilda_gh_punkty.js',
      'vilda_trajectory_analysis.js', 'vilda_gh_programy_dane.js', 'vilda_gh_punkt_z_wiersza.js']) loadBrowserScript(plik, okno);
    const zaplanowane = [];
    okno.setTimeout = (f, ms) => { zaplanowane.push(ms); f(); return 1; };
    expect(okno.VildaGhPunktZWiersza.importDoKarty()).toBeNull();
    expect(zaplanowane).toEqual([]);
    let wywolania = 0;
    okno.importTherapyPointsToAdvancedGrowth = () => { wywolania += 1; };
    expect(okno.VildaGhPunktZWiersza.importDoKarty()).toBe(0);
    okno.__vildaSuppressGhAdvancedImportUntil = Date.now() + 1000;
    const zwloka = okno.VildaGhPunktZWiersza.importDoKarty();
    expect(zwloka).toBeGreaterThan(1000);
    expect(zwloka).toBeLessThanOrEqual(1060);
    expect(zaplanowane).toEqual([0, zwloka]);
    expect(wywolania).toBe(2);
  });
});
