// P-GH-DO-KARTY etap 4a, rata 2 (P-GH-PUNKTY-KARTA): funkcje czyste bloku „Punkty leczenia” Karty pacjenta
// (VildaGhPunktyKarta.model) na prawdziwych plikach: VildaGhPunkty (reguła kursów, podawanaZPunktu), VildaGhDawka (teksty
// dawki), VildaGhProgramyDane, VildaTrajectoryAnalysis.ghKursy, VildaGhPunktZWiersza (wersja 2) i VildaBoneAge. Bez kopii
// reguł. Dane wyłącznie FIKCYJNE. Zachowanie okna i zapisu wizyty sprawdza tests/e2e/home-gabinet-gh-punkty.spec.mjs.
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

const PLIKI = ['vilda_gh_opakowania_dane.js', 'vilda_gh_dawka_dane.js', 'vilda_gh_dawka.js', 'vilda_gh_punkty.js',
  'vilda_trajectory_analysis.js', 'vilda_gh_programy_dane.js', 'vilda_gh_punkt_z_wiersza.js', 'vilda_bone_age.js'];
function okno(dodatki = {}) {
  const sluchacze = [];
  const w = {
    document: { readyState: 'complete', getElementById: () => null, querySelector: () => null,
      addEventListener: (n) => sluchacze.push(['document', n]) },
    addEventListener: (n) => sluchacze.push(['window', n]),
    ...dodatki,
  };
  for (const plik of PLIKI) loadBrowserScript(plik, w);
  const przed = sluchacze.length;
  loadBrowserScript('vilda_gh_punkty_karta.js', w);
  return { w, sluchacze, wlasne: sluchacze.slice(przed) };
}
const { w } = okno();
const K = w.VildaGhPunktyKarta, M = K.model, A = w.VildaGhPunkty, Z = w.VildaGhPunktZWiersza, T = M.TEKSTY;

const punkt = (id, type, ageYears, ageMonths, weight, height, mgDobe, extra = {}) => ({ id, type, ageYears, ageMonths, weight, height,
  boneAge: null, dose: mgDobe / weight, doseUnit: 'mg/kg/d', drug: 'Omnitrope 10 mg', program: 'SNP', igf1: null, igf1Unit: 'ng/mL',
  igf1DaysSinceDose: null, doseAbs: mgDobe, ...extra });
// Kurs otwarty z Włączeniem w 7 l. 0 mies. (makieta R1, dane fikcyjne).
const R1 = [
  punkt('r1-1', 'start', 7, 0, 21, 117, 0.5), punkt('r1-2', 'continue', 7, 6, 22, 119.5, 0.6),
  punkt('r1-3', 'continue', 8, 0, 23, 120, 0.6), punkt('r1-4', 'continue', 8, 3, 23.4, 121, 0.7),
  punkt('r1-5', 'continue', 8, 9, 24, 122.6, 0.7), punkt('r1-6', 'continue', 9, 3, 25.1, 125.9, 0.7),
  punkt('r1-7', 'continue', 9, 9, 26.4, 129, 0.8),
];
const ZAMKNIETY = [punkt('z-1', 'start', 7, 0, 21, 117, 0.5), punkt('z-2', 'continue', 8, 0, 23, 120, 0.6),
  punkt('z-3', 'end', 9, 0, 25, 125, 0.7, { drug: 'Genotropin 12 mg', program: 'ZT' })];
const pomiar = (lata, miesiace, wzrost = 132.1, masa = 27.9) => M.pomiarZSnapshotu({ user: { age: lata, ageMonths: miesiace, height: wzrost, weight: masa } });
const wiazanie = Object.freeze({ visitContext: { version: 1, visitId: 'fikc-wizyta', clinicalDateISO: '2026-12-03' } });
const we = (zmiany = {}) => ({ gotowe: true, lista: R1, zrodlo: 'wizyta', niespojna: false, prezentacja: 'gabinet', wiazanie,
  tryb: 'new', snapshotId: null, najnowsza: undefined, pomiar: pomiar(10, 5), zapisywanie: false, akcje: null,
  pokazanaNajnowsza: false, ...zmiany });

describe('moduł: API, skutki ładowania', () => {
  it('wersja 1; zamrożone API; bez nazw monitora DocPro; tylko nasłuchy poziomu modułu', () => {
    const { w: x, wlasne } = okno();
    expect(x.VildaGhPunktyKarta.wersja).toBe(1);
    expect(Object.isFrozen(x.VildaGhPunktyKarta) && Object.isFrozen(x.VildaGhPunktyKarta.model)).toBe(true);
    expect(Object.keys(x.VildaGhPunktyKarta)).toEqual(['wersja', 'renderInto', 'zamknijOkno', 'model']);
    for (const nazwa of ['refreshGHTherapyMonitor', 'ghAddTherapyPoint', 'ghAddRetroPoint']) expect(x[nazwa]).toBeUndefined();
    // blur okna: fokus wyszedł z dokumentu do powłoki app.html albo innej ramki — działanie użytkownika poza blokiem; całe
    // okno przeglądarki w tle — nie, do powrotu fokusu do okna (focus).
    expect(wlasne.filter(([gdzie]) => gdzie === 'window').map(([, n]) => n).sort())
      .toEqual(['blur', 'change', 'focus', 'input', 'pagehide', 'storage', 'vilda:user-state-cleared'].sort());
    // focusin, pointerdown, keydown, wheel i touchmove (faza przechwytywania): działanie poza blokiem kończy pamięć fokusu
    // bloku; działanie użytkownika gdziekolwiek wyłącza przewijanie do komunikatu zapisu.
    expect(wlasne.filter(([gdzie]) => gdzie === 'document').map(([, n]) => n).sort()).toEqual(['change', 'focusin', 'input',
      'keydown', 'pointerdown', 'touchmove', 'wheel', 'vilda:dob-restored', 'vilda:gh-points-card-result', 'vilda:home-encounter-changed', 'vilda:intake-restore-readiness',
      'vilda:patient-loaded', 'vilda:persist-restored', 'vilda:state-restored', 'vilda:user-state-cleared'].sort());
  });

  it('drugie wykonanie pliku (spóźniony skrypt po ponowieniu) nie podmienia API ani nie dodaje nasłuchów', () => {
    const { w: x, sluchacze } = okno();
    const api = x.VildaGhPunktyKarta, ile = sluchacze.length;
    // Wykonanie pliku drugi raz w tym samym oknie (ładowarka testów by je pominęła, więc wprost).
    new Function('window', 'globalThis', fs.readFileSync(new URL('../../vilda_gh_punkty_karta.js', import.meta.url), 'utf8'))(x, x);
    expect(x.VildaGhPunktyKarta).toBe(api);
    expect(sluchacze).toHaveLength(ile);
  });

  it('mostek nie jest wołany przy ładowaniu (importDoKarty tylko po zapisie punktu)', () => {
    let wywolania = 0;
    okno({ importTherapyPointsToAdvancedGrowth: () => { wywolania += 1; } });
    expect(wywolania).toBe(0);
  });

  it('wymaga VildaGhPunktZWiersza w wersji 2 (eksporty raty 2)', () => {
    expect(Z.wersja).toBe(2);
  });
});

describe('lista: kolejność i wiersze', () => {
  it('najnowsze na górze; przy równym wieku Włączenie, Zakończenie, Kontynuacja, inne; bez wieku na końcu; wpisy bez danych pominięte', () => {
    const L = [punkt('a', 'continue', 9, 0, 25, 125, 0.7), null, punkt('b', 'start', 9, 0, 25, 125, 0.7),
      { id: 'c', type: 'continue' }, punkt('d', 'end', 9, 0, 25, 125, 0.7), punkt('e', 'note', 9, 0, 25, 125, 0.7), 7,
      punkt('f', 'continue', 9, 6, 26, 128, 0.8)];
    expect(M.porzadek(L).map((p) => p.id)).toEqual(['f', 'b', 'd', 'a', 'e', 'c']);
    expect(M.porzadek(R1).slice(0, 3).map((p) => p.id)).toEqual(['r1-7', 'r1-6', 'r1-5']);
    expect(M.porzadek(undefined)).toEqual([]);
  });

  it('wiersz R1: wiek, rodzaj (forma krótka), dawka i dawka na kg z opisDawkiPunktu, pomiar z co najmniej 1 miejscem', () => {
    expect(M.wierszListy(R1[6])).toEqual({ id: 'r1-7', wiek: '9 l. 9 mies.', wiekM: 117, rodzaj: 'Kontynuacja', dawka: '0,8 mg/d',
      naKg: '0,030 mg/kg/d', pomiar: '129,0 cm · 26,4 kg' });
    expect(M.wierszListy(R1[0]).rodzaj).toBe('Włączenie');
    expect(M.wierszListy(ZAMKNIETY[2]).rodzaj).toBe('Zakończenie');
  });

  it('pomiar bez obcinania: 26,45 kg zostaje 26,45; 129 → 129,0; brak → „—”', () => {
    expect(M.wierszListy(punkt('x', 'continue', 9, 9, 26.45, 129, 0.8)).pomiar).toBe('129,0 cm · 26,45 kg');
    expect(M.wierszListy({ id: 1, type: 'continue', ageYears: 9, ageMonths: 0 })).toMatchObject({ dawka: '—', naKg: '', pomiar: '—' });
    expect([M.miara(129), M.miara('132.10'), M.miara(26.45), M.miara(''), M.miara(null), M.miara('x')]).toEqual(['129,0', '132,1', '26,45', null, null, null]);
  });

  it('Ngenla (dawka tygodniowa) i Increlex (na podanie) — teksty jak monitor DocPro', () => {
    const ngenla = punkt('n', 'continue', 10, 0, 28, 133, 4.9 / 7, { drug: 'Ngenla 24 mg', doseUnit: 'mg/kg/tydz', dose: 4.9 / 28 });
    expect(M.wierszListy(ngenla)).toMatchObject({ dawka: '4,9 mg/tydz', naKg: '0,175 mg/kg/tydz' });
    const increlex = punkt('i', 'continue', 10, 0, 27.6, 133, 1.6, { drug: 'Increlex 40 mg', program: 'IGF-1' });
    expect(M.wierszListy(increlex)).toMatchObject({ dawka: '2 × 0,8 mg', naKg: '0,029 mg/kg na podanie' });
  });
});

describe('stan bloku (tabela P-GH-PUNKTY-KARTA, pierwszy spełniony wiersz)', () => {
  const linki = (s) => s.linki.map((l) => [l.akcja, l.tekst]);
  it('1: brak modułów', () => {
    expect(M.stanDzialan(we({ gotowe: false }))).toMatchObject({ wiersz: 1, aktywny: false, powod: 'Aplikacja nie wczytała się w całości. Odśwież stronę.' });
  });
  it('2: uszkodzone wpisy listy — tekst odmowy API z drogą naprawy', () => {
    const s = M.stanDzialan(we({ lista: [...R1, null] }));
    expect(s).toMatchObject({ wiersz: 2, aktywny: false, uszkodzone: 1 });
    expect(s.powod).toBe(A.komunikatyUszkodzonych(1).tresc + Z.TEKSTY.naprawa);
  });
  it('3: zapis wizyty w toku — bez powodu', () => {
    expect(M.stanDzialan(we({ zapisywanie: true }))).toMatchObject({ wiersz: 3, aktywny: false, powod: null, zapisywanie: true });
  });
  it('4: Karta w oknie (Q1) — przyciski nieaktywne, bez linków', () => {
    const s = M.stanDzialan(we({ prezentacja: 'okno', wiazanie: null, akcje: { start: { enabled: true }, edit: { enabled: true, label: 'Edytuj wizytę z 17.06.2026' } } }));
    expect(s).toMatchObject({ wiersz: 4, aktywny: false, powod: 'Punkt dodasz w Karcie pacjenta w Gabinecie.' });
    expect(s.linki).toEqual([]);
  });
  it('5: bez otwartej wizyty (tylko odczyt): linki z Gabinetu; edycja tylko przy pokazanej najnowszej', () => {
    const akcje = { start: { enabled: true }, edit: { enabled: true, label: 'Edytuj wizytę z 17.06.2026' } };
    let s = M.stanDzialan(we({ wiazanie: null, zrodlo: 'pokazana', akcje, pokazanaNajnowsza: true }));
    expect(s).toMatchObject({ wiersz: 5, rodzaj: 'lista', powod: 'Punkt z tej wizyty dodasz w rozpoczętej lub edytowanej wizycie.' });
    expect(linki(s)).toEqual([['gh-visit-start', 'Nowa wizyta'], ['gh-visit-edit', 'Edytuj wizytę z 17.06.2026']]);
    s = M.stanDzialan(we({ wiazanie: null, zrodlo: 'pokazana', akcje, pokazanaNajnowsza: false }));
    expect(s.powod).toBe('Punkt z tej wizyty dodasz w rozpoczętej wizycie.');
    expect(linki(s)).toEqual([['gh-visit-start', 'Nowa wizyta']]);
    s = M.stanDzialan(we({ wiazanie: null, zrodlo: 'pokazana', akcje: null }));
    expect(linki(s)).toEqual([]);
  });
  it('5n: pacjent bez punktów bez otwartej wizyty — „Włącz leczenie z tej wizyty” nieaktywny', () => {
    const akcje = { start: { enabled: true }, edit: { enabled: true, label: 'Edytuj wizytę z 17.06.2026' } };
    expect(M.stanDzialan(we({ lista: [], wiazanie: null, zrodlo: 'pokazana', akcje, pokazanaNajnowsza: true })))
      .toMatchObject({ wiersz: 5, rodzaj: 'start', powod: 'Włączenie leczenia dodasz w rozpoczętej lub edytowanej wizycie.' });
    expect(M.stanDzialan(we({ lista: [], wiazanie: null, zrodlo: 'pokazana' })).powod).toBe('Włączenie leczenia dodasz w rozpoczętej wizycie.');
  });
  it('6: wizyta zajęta, wiązanie zablokowane albo lista robocza niezgodna z dokumentem', () => {
    const tekst = 'Nie można teraz potwierdzić otwartej wizyty. Otwórz formularz ponownie.';
    expect(M.stanDzialan(we({ wiazanie: { blocked: true, message: tekst } }))).toMatchObject({ wiersz: 6, aktywny: false, powod: tekst });
    expect(M.stanDzialan(we({ niespojna: true, zrodlo: 'pokazana' }))).toMatchObject({ wiersz: 6, aktywny: false, powod: tekst });
    expect(M.stanDzialan(we({ tryb: 'edit', najnowsza: 'blad' }))).toMatchObject({ wiersz: 6, powod: tekst });
  });
  it('6: lista robocza bez wspólnego punktu z wersją pokazaną — własny powód (ponowne otwarcie formularza nie pomaga)', () => {
    const innaLista = 'Lista punktów leczenia różni się od zapisanej w tej wizycie. Punkt dodasz w DocPro albo po „Zakończ wizytę”.';
    expect(T.innaLista).toBe(innaLista);
    expect(M.stanDzialan(we({ niespojna: 'bez-wspolnego', zrodlo: 'pokazana' }))).toMatchObject({ wiersz: 6, aktywny: false, powod: innaLista });
    // Wiązanie z własnym powodem (zbierz) ma pierwszeństwo; inna niezgodność — dalej „Otwórz formularz ponownie.”.
    expect(M.stanDzialan(we({ niespojna: 'bez-wspolnego', zrodlo: 'pokazana', wiazanie: { blocked: true, message: innaLista } })).powod).toBe(innaLista);
    expect(M.stanDzialan(we({ niespojna: true, zrodlo: 'pokazana' })).powod).toBe(T.zablokowana);
  });
  it('7–8: edycja — najnowsza nieznana (oczekiwanie); edycja starszej (Q2); edycja najnowszej — aktywny', () => {
    expect(M.stanDzialan(we({ tryb: 'edit', snapshotId: 'v2', najnowsza: undefined }))).toMatchObject({ wiersz: 7, aktywny: false, oczekiwanie: true, powod: null });
    expect(M.stanDzialan(we({ tryb: 'edit', snapshotId: 'v1', najnowsza: 'v2' })))
      .toMatchObject({ wiersz: 8, aktywny: false, powod: 'Punkt z tej wizyty dodasz w najnowszej albo nowej wizycie.' });
    expect(M.stanDzialan(we({ tryb: 'edit', snapshotId: 'v2', najnowsza: 'v2' }))).toMatchObject({ wiersz: 13, aktywny: true });
  });
  it('7: wizyta chwilowo zajęta (np. „Zapisz zmiany” w nagłówku) — oczekiwanie, nie wiersz 6 ani 5', () => {
    const blokada = { blocked: true, message: 'Nie można teraz potwierdzić otwartej wizyty. Otwórz formularz ponownie.' };
    expect(M.stanDzialan(we({ zajeta: true, wiazanie: blokada }))).toMatchObject({ wiersz: 7, aktywny: false, oczekiwanie: true, powod: null });
    expect(M.stanDzialan(we({ zajeta: true, wiazanie: null, zrodlo: 'pokazana' }))).toMatchObject({ wiersz: 7, powod: null, linki: [] });
    // Zapis przez aktor modułu ma pierwszeństwo (status „Zapisywanie wizyty…”); wizyta niezajęta — dalej wiersz 6.
    expect(M.stanDzialan(we({ zajeta: true, zapisywanie: true, wiazanie: blokada }))).toMatchObject({ wiersz: 3 });
    expect(M.stanDzialan(we({ zajeta: false, wiazanie: blokada }))).toMatchObject({ wiersz: 6 });
    // Wiązanie aktywne mimo flagi — stan liczy się dalej zwykle.
    expect(M.stanDzialan(we({ zajeta: true }))).toMatchObject({ wiersz: 13, aktywny: true });
  });
  it('9: pomiar wizyty niegotowy albo niekompletny — osobne teksty', () => {
    expect(M.stanDzialan(we({ pomiar: { gotowy: false } }))).toMatchObject({ wiersz: 9, powod: 'Trwa przygotowanie danych wizyty. Spróbuj za chwilę.' });
    expect(M.stanDzialan(we({ pomiar: M.pomiarZSnapshotu({ user: { age: 10, ageMonths: 5, height: null, weight: 27.9 } }) })))
      .toMatchObject({ wiersz: 9, powod: 'Uzupełnij wzrost i masę w pomiarze tej wizyty (Analiza).' });
  });
  it('10: zajęty miesiąc wieku (decyzja 4) — tekst raty 2', () => {
    expect(M.stanDzialan(we({ pomiar: pomiar(9, 9) })))
      .toMatchObject({ wiersz: 10, aktywny: false, zajety: true, powod: 'Ta wizyta ma już punkt leczenia — poprawisz go w DocPro.' });
  });
  it('11: przerwa między kursami — tekst panelu wiersza dosłownie', () => {
    const L = [...ZAMKNIETY, punkt('w11', 'start', 11, 0, 30, 138, 0.9)];
    expect(M.stanDzialan(we({ lista: L, pomiar: pomiar(10, 0) }))).toMatchObject({ wiersz: 11, aktywny: false, powod: Z.TEKSTY.przerwa });
  });
  it('12–13: pacjent bez punktów w otwartej wizycie (R6) i kurs otwarty (R1) — aktywne', () => {
    expect(M.stanDzialan(we({ lista: [] }))).toMatchObject({ wiersz: 12, rodzaj: 'start', aktywny: true, powod: null });
    expect(M.stanDzialan(we())).toMatchObject({ wiersz: 13, rodzaj: 'lista', aktywny: true, powod: null });
    expect(M.stanDzialan(we({ lista: ZAMKNIETY, pomiar: pomiar(10, 0) }))).toMatchObject({ wiersz: 13, aktywny: true });
  });
  it('lista robocza niezgodna z dokumentem ma pierwszeństwo przed pomiarem i rodzajem', () => {
    expect(M.stanDzialan(we({ niespojna: true, zrodlo: 'pokazana', pomiar: { gotowy: false } })).wiersz).toBe(6);
  });
});

describe('lista: „pokaż wszystkie N punktów leczenia” (nazwa dostępna)', () => {
  it('odmiana liczebnika jak nagłówek sekcji: 1 punkt, 2–4 i 22–24 punkty, 5–21 i 12–14 punktów', () => {
    const odmiana = [1, 2, 3, 4, 5, 7, 11, 12, 13, 14, 21, 22, 24, 25, 101, 102, 112, 0].map(M.punktyLeczenia);
    expect(odmiana).toEqual(['1 punkt leczenia', '2 punkty leczenia', '3 punkty leczenia', '4 punkty leczenia', '5 punktów leczenia',
      '7 punktów leczenia', '11 punktów leczenia', '12 punktów leczenia', '13 punktów leczenia', '14 punktów leczenia',
      '21 punktów leczenia', '22 punkty leczenia', '24 punkty leczenia', '25 punktów leczenia', '101 punktów leczenia',
      '102 punkty leczenia', '112 punktów leczenia', '0 punktów leczenia']);
  });
});

describe('krok 1: rodzaje w wieku pomiaru wizyty', () => {
  it('kurs otwarty: domyślnie Kontynuacja; Włączenie „Niedostępne — kurs trwa od …” (R2)', () => {
    const r = M.rodzajeKroku1(R1, 125);
    expect(r.kolejnosc).toEqual(['continue', 'end', 'start']);
    expect([r.continue.ok, r.end.ok, r.start.ok, r.domyslny]).toEqual([true, true, false, 'continue']);
    expect(r.continue.opis).toBe('Ta sama terapia, nowy pomiar i dawka.');
    expect(r.end.opis).toBe('Zamyka kurs. Dalej tylko nowe Włączenie (wznowienie).');
    expect(r.start.opis).toBe('Niedostępne — kurs trwa od 7 l. 0 mies.');
  });
  it('kurs zakończony: tylko Włączenie (wznowienie); Kontynuacja i Zakończenie „kurs zakończono w …”', () => {
    const r = M.rodzajeKroku1(ZAMKNIETY, 120);
    expect([r.continue.ok, r.end.ok, r.start.ok, r.domyslny]).toEqual([false, false, true, 'start']);
    expect(r.continue.opis).toBe('Niedostępne — kurs zakończono w 9 l. 0 mies.');
    expect(r.end.opis).toBe('Niedostępne — kurs zakończono w 9 l. 0 mies.');
    expect(r.start.opis).toBe('Początek kursu leczenia (także wznowienie po Zakończeniu).');
  });
  it('kurs bez Włączenia (dane dawne): Kontynuacja, gdy przechodzi; Zakończenie i Włączenie wg reguły kursów', () => {
    const bez = [punkt('b1', 'continue', 8, 0, 23, 120, 0.6), punkt('b2', 'continue', 8, 6, 24, 122, 0.6)];
    const r = M.rodzajeKroku1(bez, 110);
    expect([r.continue.ok, r.domyslny]).toEqual([true, 'continue']);
  });
  it('inny powód — „Niedostępne. ” + tekst reguły API dosłownie', () => {
    // Zakończenie przed ostatnim punktem kursu (pomiar w środku kursu, przed 9 l. 9 mies.).
    const r = M.rodzajeKroku1(R1, 116);
    expect(r.end.ok).toBe(false);
    expect(r.end.opis).toBe('Niedostępne. ' + A.KOMUNIKATY.zakonczenieNieOstatnie);
  });
});

describe('krok 2: wartości domyślne pól', () => {
  it('Kontynuacja: program i preparat ostatniego punktu bieżącego kursu; dawka = podawanaZPunktu', () => {
    expect(M.domyslneFormularza(R1, 'continue')).toEqual({ program: 'SNP', preparat: 'Omnitrope 10 mg', podawana: 0.8,
      ostatni: R1[6], powodPustej: null });
    expect(M.domyslneFormularza(R1, 'end').podawana).toBe(A.podawanaZPunktu(R1[6], 'Omnitrope 10 mg'));
  });
  it('preparat bez znanego schematu albo spoza programu → pole puste z powodem', () => {
    const L = [punkt('a', 'start', 8, 0, 23, 120, 0.6), punkt('b', 'continue', 8, 6, 24, 122, 0.7, { drug: null })];
    const d = M.domyslneFormularza(L, 'continue');
    expect(d).toMatchObject({ program: 'SNP', preparat: 'Omnitrope 10 mg' });
    expect(d.podawana).toBe(A.podawanaZPunktu(L[1], 'Omnitrope 10 mg'));
    const nieznany = [punkt('a', 'start', 8, 0, 23, 120, 0.6, { drug: 'Nieznany 1 mg', program: 'XYZ' })];
    expect(M.domyslneFormularza(nieznany, 'continue')).toMatchObject({ program: 'SNP', preparat: 'Omnitrope 10 mg', podawana: null,
      powodPustej: 'Wpisz dawkę podawaną. Ostatni punkt ma inny albo nieznany schemat dawki, więc jej nie przenosimy.' });
  });
  it('Ngenla i Increlex: dawka w schemacie preparatu (tydzień, na podanie)', () => {
    const ng = [punkt('n1', 'start', 9, 0, 27, 130, 4.9 / 7, { drug: 'Ngenla 24 mg', doseUnit: 'mg/kg/tydz', dose: 4.9 / 27 })];
    expect(M.domyslneFormularza(ng, 'continue')).toMatchObject({ preparat: 'Ngenla 24 mg', podawana: 4.9 });
    const inc = [punkt('i1', 'start', 9, 0, 27, 130, 1.6, { drug: 'Increlex 40 mg', program: 'IGF-1' })];
    expect(M.domyslneFormularza(inc, 'continue')).toMatchObject({ program: 'IGF-1', preparat: 'Increlex 40 mg', podawana: 0.8 });
  });
  it('Włączenie: dawka pusta; u pacjenta bez punktów pierwszy program i jego preparat domyślny (R6)', () => {
    expect(M.domyslneFormularza([], 'start')).toEqual({ program: 'SNP', preparat: 'Omnitrope 10 mg', podawana: null, ostatni: null, powodPustej: null });
  });
  it('Włączenie po zakończonym kursie (wznowienie): program i preparat ostatniego punktu poprzedniego kursu, dawka pusta', () => {
    expect(M.domyslneFormularza(ZAMKNIETY, 'start')).toEqual({ program: 'ZT', preparat: 'Genotropin 12 mg', podawana: null, ostatni: null, powodPustej: null });
  });
});

describe('pomiar wizyty i komunikaty', () => {
  it('pomiarZSnapshotu: wiek z lat i miesięcy, liczby, wiek kostny TEJ wizyty (VildaBoneAge.currentYearsFor)', () => {
    const snap = { user: { age: 13, ageMonths: 5, height: 160.4, weight: 47.6 },
      advanced: { boneAgeYears: 12.5, boneAgeContext: { version: 1, current: { years: 12.5, atAgeMonths: 161, source: 'measured' }, last: null } } };
    expect(M.pomiarZSnapshotu(snap)).toMatchObject({ gotowy: true, kompletny: true, wiekMies: 161, wzrost: 160.4, masa: 47.6, wiekKostny: 12.5 });
    const starsze = { ...snap, advanced: { boneAgeYears: 12, boneAgeContext: { version: 1, current: null, last: { years: 12, atAgeMonths: 150, source: 'measured' } } } };
    expect(M.pomiarZSnapshotu(starsze).wiekKostny).toBeNull();
    expect(M.pomiarZSnapshotu({ user: { age: 13, ageMonths: 5, height: null, weight: 47.6 } }).kompletny).toBe(false);
  });
  it('kluczPomiaru: zmiana masy zmienia klucz (S8)', () => {
    expect(M.kluczPomiaru(pomiar(10, 5))).toBe(M.kluczPomiaru(pomiar(10, 5)));
    expect(M.kluczPomiaru(pomiar(10, 5, 132.1, 28))).not.toBe(M.kluczPomiaru(pomiar(10, 5)));
  });
  it('komunikat po zapisie (decyzja 5): nowa wizyta / edycja / błąd zapisu wizyty', () => {
    const p = punkt('n', 'continue', 10, 5, 27.9, 132.1, 0.8);
    expect(M.komunikatPoZapisie(p, 'new', true)).toEqual({ stan: 'ok',
      tekst: 'Zapisano punkt „Kontynuacja leczenia” (10 l. 5 mies., 0,8 mg/d). Wskaźniki przeliczą się po zakończeniu wizyty.' });
    expect(M.komunikatPoZapisie(p, 'edit', true).tekst).toBe('Zapisano punkt „Kontynuacja leczenia” (10 l. 5 mies., 0,8 mg/d). Wskaźniki przeliczone.');
    expect(M.komunikatPoZapisie(p, 'new', false)).toEqual({ stan: 'blad', tekst: 'Punkt jest w tej wizycie, ale wizyty nie zapisano. Użyj „Zapisz zmiany”.' });
  });
  it('rozniSiePomiarem (Q8): punkt z miesiąca pomiaru z innym wzrostem lub masą', () => {
    const L = [...R1, punkt('t', 'continue', 10, 5, 27.9, 132.1, 0.8)];
    expect(M.rozniSiePomiarem(L, pomiar(10, 5))).toBe(false);
    expect(M.rozniSiePomiarem(L, pomiar(10, 5, 132.1, 28.1))).toBe(true);
    expect(M.rozniSiePomiarem(R1, pomiar(10, 5, 132.1, 28.1))).toBe(false);
  });
  it('teksty z makiety i rozstrzygnięć (jedno miejsce)', () => {
    expect([T.dodaj, T.dodajKrotko, T.wlacz, T.startOpis, T.zapiszPunkt, T.zapiszWlaczenie, T.wOknie, T.starsza])
      .toEqual(['Dodaj punkt z tej wizyty', 'Z tej wizyty', 'Włącz leczenie z tej wizyty',
        'Pierwszy punkt kursu to „Włączenie leczenia” z pomiarem tej wizyty.', 'Zapisz punkt', 'Zapisz Włączenie',
        'Punkt dodasz w Karcie pacjenta w Gabinecie.', 'Punkt z tej wizyty dodasz w najnowszej albo nowej wizycie.']);
    expect(M.DECYZJE).toEqual({ dodawanieWKarcieWOknie: false, punktWStarszejWizycie: false, programPelnaEtykieta: true,
      ostrzezeniePolaDawki: true, wiekKostnyWPomiarze: true, ostrzezenieRoznegoPomiaru: true });
  });
});
