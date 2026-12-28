// P-GH-DO-KARTY etap 4a, rata 2 (P-GH-PUNKTY-KARTA): funkcje czyste bloku „Punkty leczenia” Karty pacjenta
// (VildaGhPunktyKarta.model) na prawdziwych plikach: VildaGhPunkty (reguła kursów, podawanaZPunktu), VildaGhDawka (teksty
// dawki), VildaGhProgramyDane, VildaTrajectoryAnalysis.ghKursy, VildaGhPunktZWiersza (wersja 2) i VildaBoneAge. Bez kopii
// reguł. Dane wyłącznie FIKCYJNE. Zachowanie okna i zapisu wizyty sprawdza tests/e2e/home-gabinet-gh-punkty.spec.mjs.
// Rata 3 (wersja 2 modułu): punkt wsteczny, edycja, usuwanie i „Tylko odczyt” — pomiarZPol (przecinek dziesiętny),
// rodzajeWsteczne, domyslneWstecznego, domyslneEdycji, programEdycji (test różnicowy z prawdziwym monitorem DocPro
// w atrapie, P-GH-PROGRAM-EDYCJA), ocenWstecznego, ocenEdycji, ocenUsuniecia, odciskPunktu i rownaLista (różnicowo
// z vilda_patient_treatment_ui.js), wierszPacjenta (różnicowo z vilda_home_visit_comparison_model.js), wierszeHistorii,
// zbudujPoprawke, komunikatPoZmianie, tekstPotwierdzenia i rozszerzony stanDzialan.
import fs from 'node:fs';
import vm from 'node:vm';
import { parse } from 'espree';
import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { utworzAtrapeMonitoraGh } from '../support/gh-monitor-atrapa.mjs';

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
  // P-WIEK-KOSTNY-ODCZYT: badanie tej wizyty ze znanym czasem oznaczenia (kontrakt VildaBoneAge.visitYearsFor).
  w.VildaBoneAge.visitYearsFor ||= (advanced, at) => (advanced?.boneAgeContext?.current?.source === 'legacy' ? null
    : w.VildaBoneAge.currentYearsFor(advanced, at));
  const przed = sluchacze.length;
  loadBrowserScript('vilda_gh_punkty_karta.js', w);
  return { w, sluchacze, wlasne: sluchacze.slice(przed) };
}
const { w } = okno();
const K = w.VildaGhPunktyKarta, M = K.model, A = w.VildaGhPunkty, Z = w.VildaGhPunktZWiersza, T = M.TEKSTY;
// Model wykonany ze źródła z jedną linią decyzji przestawioną na `wartosc`, w świeżym oknie (jak test P-8 niżej).
function modelZDecyzja(klucz, wartosc) {
  const zrodlo = fs.readFileSync(new URL('../../vilda_gh_punkty_karta.js', import.meta.url), 'utf8');
  const linia = new RegExp(`(\\n {4}${klucz}: )(true|false)`);
  if (!linia.test(zrodlo)) throw new Error('brak przełącznika ' + klucz);
  const { w: x } = okno();
  delete x.VildaGhPunktyKarta;
  new Function('window', 'globalThis', zrodlo.replace(linia, `$1${wartosc}`))(x, x);
  return x.VildaGhPunktyKarta.model;
}
// R-01 (zasady dokumentacji medycznej, decyzja właściciela 2026-12-07): bez otwartej wizyty lista punktów nie ma żadnych
// zmian. Zachowanie raty 3 bez otwartej wizyty (kanał „poprawka”) zostaje w kodzie, nieosiągalne z interfejsu (decyzja 3 A);
// jego testy działają na wariancie DECYZJE.zmianyPozaWizyta = true.
const M_POPRAWKA = modelZDecyzja('zmianyPozaWizyta', true);
// C3 (sonda K0, decyzja 11 A): do P-GH-PUSTA-LISTA-WIZYTA (2026-12-08) zapis wizyty gubił pustą listę, więc usunięcie
// jedynego punktu w otwartej wizycie było nieaktywne (DECYZJE.usuwanieOstatniegoWWizycie = false). Od naprawy zapisu
// przełącznik jest true; wariant false zostaje w kodzie i w tych testach.
const M_C3 = modelZDecyzja('usuwanieOstatniegoWWizycie', false);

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

// Decyzje M 1–12 (2026-12-11): droga naprawy uszkodzonych wpisów w otwartej wizycie w Gabinecie (przycisk pod ostrzeżeniem)
// i poza nią (Karta w Gabinecie, w otwartej wizycie — VildaGhPunktZWiersza.TEKSTY.naprawa).
const NAPRAWA_W = (n) => A.komunikatyUszkodzonych(n).tresc + (n === 1 ? ' Usuń go przyciskiem „Usuń uszkodzony wpis” pod ostrzeżeniem.'
  : ' Usuń je przyciskiem „Usuń uszkodzone wpisy (' + n + ')” pod ostrzeżeniem.');
const NAPRAWA_POZA = (n) => A.komunikatyUszkodzonych(n).tresc + (n === 1 ? ' Usuniesz go' : ' Usuniesz je') + ' w Karcie pacjenta w Gabinecie, w otwartej wizycie.';

describe('moduł: API, skutki ładowania', () => {
  it('wersja 2 (rata 3: nowy model i CSS okien — RW-22); zamrożone API; bez nazw monitora DocPro; tylko nasłuchy poziomu modułu', () => {
    const { w: x, wlasne } = okno();
    expect(x.VildaGhPunktyKarta.wersja).toBe(2);
    expect(Object.isFrozen(x.VildaGhPunktyKarta) && Object.isFrozen(x.VildaGhPunktyKarta.model)).toBe(true);
    // Rata 3 (KR-3, sonda K0 C2): rejestr własnych zmian listy roboczej dla gospodarza (sharesGhPoint).
    // V (decyzje właściciela 2026-12-10): punkt „ta wizyta” dla tabeli wskaźników karty GH (punktWizyty).
    // O 4 (decyzje właściciela 2026-12-12): linia „to unieważnienie nie obowiązuje” w Notatkach (liniaNotatki).
    // 5a (E5 8, E5 9): skok do punktu z Notatek i Terminarza (pokazPunkt), „Dodaj punkt GH w Karcie pacjenta” ze Startu
    // (otworzWsteczny).
    expect(Object.keys(x.VildaGhPunktyKarta)).toEqual(['wersja', 'renderInto', 'zamknijOkno', 'czekaFokus', 'pokazPunkt', 'otworzWsteczny',
      'punktWizyty', 'wlasneZmiany', 'liniaNotatki', 'model']);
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

  it('wersja modułu = GH_POINTS_VERSION gospodarza (vilda_patient_treatment_ui.js): zmieniają się razem (RW-22), inaczej Karta pokazuje „Odśwież aplikację”', () => {
    const wersjaGospodarza = Number(/\bGH_POINTS_VERSION = (\d+)/.exec(ZRODLO_T)[1]);
    expect(K.wersja).toBe(wersjaGospodarza);
    // Gospodarz przyjmuje tylko moduł tej wersji (ghPointsApi): prawdziwy moduł jest przyjęty.
    const kontekst = vm.createContext({ w: { VildaGhPunktyKarta: K }, GH_POINTS_VERSION: wersjaGospodarza });
    vm.runInContext(funkcjaT('ghPointsApi'), kontekst);
    expect(kontekst.ghPointsApi()).toBe(K);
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
      preparat: 'Omnitrope 10 mg', naKg: '0,030 mg/kg/d', pomiar: '129,0 cm · 26,4 kg', wiekKostny: '' });
    expect(M.wierszListy(R1[0]).rodzaj).toBe('Włączenie');
    expect(M.wierszListy(ZAMKNIETY[2]).rodzaj).toBe('Zakończenie');
  });

  it('preparat pochodzi z danego punktu, także przy jednym leku, zmianie i braku wpisu', () => {
    const preparaty = lista => lista.map(p => M.wierszListy(p).preparat);
    expect(preparaty(R1)).toEqual(R1.map(() => 'Omnitrope 10 mg'));
    expect(preparaty(ZAMKNIETY)).toEqual(['Omnitrope 10 mg', 'Omnitrope 10 mg', 'Genotropin 12 mg']);
    expect(preparaty([undefined, null, '', '  '].map(drug => ({ ...R1[0], drug })))).toEqual(['—', '—', '—', '—']);
    expect(M.wierszListy({ ...R1[0], drug: '  Genotropin 5,3 mg  ', boneAge: 7.5 }))
      .toMatchObject({ preparat: 'Genotropin 5,3 mg', wiekKostny: 'wiek kostny 7,5 l.' });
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
  // Notka bez linków wizyty (decyzja właściciela 2026-12-05): model nie ma pola linki i TEKSTY — napisu „Nowa wizyta”.
  it('1: brak modułów', () => {
    expect(M.stanDzialan(we({ gotowe: false }))).toMatchObject({ wiersz: 1, aktywny: false, powod: 'Aplikacja nie wczytała się w całości. Odśwież stronę.' });
  });
  it('2: uszkodzone wpisy listy — tekst odmowy API z drogą naprawy (M 9: przycisk pod ostrzeżeniem; poza wizytą — Karta w Gabinecie)', () => {
    const s = M.stanDzialan(we({ lista: [...R1, null] }));
    expect(s).toMatchObject({ wiersz: 2, aktywny: false, uszkodzone: 1,
      naprawa: { rodzaj: 'uszkodzone', widoczna: true, aktywna: true, oczekiwanie: false, powod: null } });
    expect(s.powod).toBe(NAPRAWA_W(1));
    expect(s.powod).toBe('Nie zapisano: lista punktów leczenia tego pacjenta zawiera 1 uszkodzony wpis bez danych. Usuń go, aby zapisywać punkty. Pozostałe punkty się nie zmienią. Usuń go przyciskiem „Usuń uszkodzony wpis” pod ostrzeżeniem.');
    const okno = M.stanDzialan(we({ lista: [...R1, null, 3], prezentacja: 'okno', wiazanie: null }));
    expect(okno).toMatchObject({ wiersz: 2, uszkodzone: 2, naprawa: { rodzaj: 'uszkodzone', widoczna: false, aktywna: false } });
    expect(okno.powod).toBe(NAPRAWA_POZA(2));
    expect(okno.zmiany.powod).toBe(NAPRAWA_POZA(2));
  });
  it('3: zapis wizyty w toku — bez powodu', () => {
    expect(M.stanDzialan(we({ zapisywanie: true }))).toMatchObject({ wiersz: 3, aktywny: false, powod: null, zapisywanie: true });
  });
  it('4: Karta w oknie (Q1) — przyciski nieaktywne, bez linków', () => {
    const s = M.stanDzialan(we({ prezentacja: 'okno', wiazanie: null, akcje: { start: { enabled: true }, edit: { enabled: true, label: 'Edytuj wizytę z 17.06.2026' } } }));
    // Rata 3 (decyzja właściciela 2026-12-03, T3): tekst obejmuje też wsteczny, edycję i usuwanie.
    expect(s).toMatchObject({ wiersz: 4, aktywny: false, powod: 'Punkty dodasz i poprawisz w Karcie pacjenta w Gabinecie.' });
    expect(s).not.toHaveProperty('linki');
  });
  it('5 (R-01, 2026-12-07): bez otwartej wizyty lista bez przycisku „Dodaj punkt z tej wizyty” i bez notki', () => {
    const akcje = { start: { enabled: true }, edit: { enabled: true, label: 'Edytuj wizytę z 17.06.2026' } };
    for (const pokazanaNajnowsza of [true, false]) {
      expect(M.stanDzialan(we({ wiazanie: null, zrodlo: 'pokazana', akcje, pokazanaNajnowsza }))).toMatchObject({ wiersz: 5,
        rodzaj: 'lista', aktywny: false, powod: null, bezPrzycisku: true });
    }
    expect(M.stanDzialan(we({ wiazanie: null, zrodlo: 'pokazana', akcje: null }))).toMatchObject({ powod: null, bezPrzycisku: true });
    // Otwarta wizyta: przycisk jak dotąd.
    expect(M.stanDzialan(we())).toMatchObject({ wiersz: 13, aktywny: true, bezPrzycisku: false });
  });
  it('5 (wariant raty 3, zmianyPozaWizyta = true): bez linków wizyty (2026-12-05); zdanie o edycji tylko przy pokazanej najnowszej', () => {
    const M = M_POPRAWKA;
    const akcje = { start: { enabled: true }, edit: { enabled: true, label: 'Edytuj wizytę z 17.06.2026' } };
    let s = M.stanDzialan(we({ wiazanie: null, zrodlo: 'pokazana', akcje, pokazanaNajnowsza: true }));
    expect(s).toMatchObject({ wiersz: 5, rodzaj: 'lista', powod: 'Punkt z tej wizyty dodasz w rozpoczętej lub edytowanej wizycie.' });
    expect(s).not.toHaveProperty('linki');
    s = M.stanDzialan(we({ wiazanie: null, zrodlo: 'pokazana', akcje, pokazanaNajnowsza: false }));
    expect(s.powod).toBe('Punkt z tej wizyty dodasz w rozpoczętej wizycie.');
    expect(s).not.toHaveProperty('linki');
    s = M.stanDzialan(we({ wiazanie: null, zrodlo: 'pokazana', akcje: null }));
    expect(s).not.toHaveProperty('linki');
    expect(T).not.toHaveProperty('linkNowa');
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
    // 5a (tabela E5-8): bez odesłania do DocPro.
    const innaLista = 'Lista punktów leczenia różni się od zapisanej w tej wizycie. Punkt dodasz po „Zakończ wizytę”.';
    expect(T.innaLista).toBe(innaLista);
    expect(M.stanDzialan(we({ niespojna: 'bez-wspolnego', zrodlo: 'pokazana' }))).toMatchObject({ wiersz: 6, aktywny: false, powod: innaLista });
    // Wiązanie z własnym powodem (zbierz) ma pierwszeństwo; inna niezgodność — dalej „Otwórz formularz ponownie.”.
    expect(M.stanDzialan(we({ niespojna: 'bez-wspolnego', zrodlo: 'pokazana', wiazanie: { blocked: true, message: innaLista } })).powod).toBe(innaLista);
    expect(M.stanDzialan(we({ niespojna: true, zrodlo: 'pokazana' })).powod).toBe(T.zablokowana);
  });
  it('7–8: edycja — najnowsza nieznana (oczekiwanie); edycja starszej (Q2); edycja najnowszej — aktywny', () => {
    expect(M.stanDzialan(we({ tryb: 'edit', snapshotId: 'v2', najnowsza: undefined }))).toMatchObject({ wiersz: 7, aktywny: false, oczekiwanie: true, powod: null });
    expect(M.stanDzialan(we({ tryb: 'edit', snapshotId: 'v1', najnowsza: 'v2' })))
      .toMatchObject({ wiersz: 8, aktywny: false, powod: 'Punkty dodasz i poprawisz w najnowszej albo nowej wizycie.' });
    expect(M.stanDzialan(we({ tryb: 'edit', snapshotId: 'v2', najnowsza: 'v2' }))).toMatchObject({ wiersz: 13, aktywny: true });
  });
  it('7: wizyta chwilowo zajęta (np. „Zapisz zmiany” w nagłówku) — oczekiwanie, nie wiersz 6 ani 5', () => {
    const blokada = { blocked: true, message: 'Nie można teraz potwierdzić otwartej wizyty. Otwórz formularz ponownie.' };
    expect(M.stanDzialan(we({ zajeta: true, wiazanie: blokada }))).toMatchObject({ wiersz: 7, aktywny: false, oczekiwanie: true, powod: null });
    const s7 = M.stanDzialan(we({ zajeta: true, wiazanie: null, zrodlo: 'pokazana' }));
    expect(s7).toMatchObject({ wiersz: 7, powod: null });
    expect(s7).not.toHaveProperty('linki');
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
  it('10: zajęty miesiąc wieku (decyzja 4) — tekst raty 3 (punkt poprawia się przez „Edytuj”, T1) tylko przy punkcie dodanym w tej wizycie (V)', () => {
    expect(M.stanDzialan(we({ pomiar: pomiar(9, 9), taWizyta: { stan: 'ok', id: 'r1-7' } })))
      .toMatchObject({ wiersz: 10, aktywny: false, zajety: true, powod: 'Ta wizyta ma już punkt leczenia — popraw go przez „Edytuj”.' });
    // V (makieta V3 p. 3): miesiąc zajęty przez punkt dodany wcześniej albo powiązanie nieznane (odczyt wizyt, błąd).
    // WK6 w. 4 (decyzja właściciela 2026-12-11): konkretny wiek pomiaru wizyty zamiast „w tym miesiącu wieku”.
    const wczesniej = 'W wieku 9 l. 9 mies. pacjent ma już punkt leczenia GH z wcześniejszej wizyty.';
    for (const taWizyta of [{ stan: 'ok', id: null }, { stan: 'czeka' }, { stan: 'blad' }, undefined]) {
      expect(M.stanDzialan(we({ pomiar: pomiar(9, 9), taWizyta })), JSON.stringify(taWizyta))
        .toMatchObject({ wiersz: 10, aktywny: false, zajety: true, powod: wczesniej });
    }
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
  it('zapis punktu GH przejmuje wyłącznie pewny dzień pomiaru, a poprawka dawki go nie kasuje', () => {
    const user = { age: 7, ageMonths: 3, height: 118.9, weight: 20.6, measuredAtISO: '2026-03-16', measurementUid: 'm-test-ghi' };
    const snap = { user, visit: { clinicalDateISO: '2026-03-22' }, timestampISO: '2026-04-04T00:00:00Z' };
    const pm = M.pomiarZSnapshotu(snap);
    const wybor = { typ: 'continue', program: 'SNP', preparat: 'Omnitrope 10 mg', podawana: 0.5, igf1: '', dniIgf: '' };
    const r = Z.przygotujPunkt(A, R1, pm, wybor);
    expect(r.punkt).toMatchObject({ dateISO: user.measuredAtISO, measurementUid: user.measurementUid });
    const lista = R1.concat([r.punkt]);
    const edit = (h) => M.ocenEdycji(lista, r.punkt.id, M.odciskPunktu(r.punkt), { ...pm.surowe, wzrost: h }, { ...wybor, podawana: '0,7' });
    expect(edit('118,9').punkt).toMatchObject({ dateISO: user.measuredAtISO, measurementUid: user.measurementUid });
    const korekta = edit('119,5');
    expect(korekta.ok).toBe(true);
    expect(korekta.punkt).not.toHaveProperty('dateISO');
    expect(korekta.punkt).not.toHaveProperty('measurementUid');
    for (const measuredAtISO of [null, '2026-02-29']) {
      const bezDnia = M.pomiarZSnapshotu({ ...snap, user: { ...user, measuredAtISO } });
      expect(bezDnia).not.toHaveProperty('dateISO');
      expect(M.kluczPomiaru(bezDnia)).not.toBe(M.kluczPomiaru(pm));
    }
  });

  it('pomiarZSnapshotu: wiek z lat i miesięcy, liczby, wiek kostny TEJ wizyty (VildaBoneAge.visitYearsFor)', () => {
    const snap = { user: { age: 13, ageMonths: 5, height: 160.4, weight: 47.6 },
      advanced: { boneAgeYears: 12.5, boneAgeContext: { version: 1, current: { years: 12.5, atAgeMonths: 161, source: 'measured' }, last: null } } };
    expect(M.pomiarZSnapshotu(snap)).toMatchObject({ gotowy: true, kompletny: true, wiekMies: 161, wzrost: 160.4, masa: 47.6, wiekKostny: 12.5 });
    const starsze = { ...snap, advanced: { boneAgeYears: 12, boneAgeContext: { version: 1, current: null, last: { years: 12, atAgeMonths: 150, source: 'measured' } } } };
    expect(M.pomiarZSnapshotu(starsze).wiekKostny).toBeNull();
    // P-WIEK-KOSTNY-ODCZYT: wartość bez czasu oznaczenia (source: legacy) nie trafia do punktu z tej wizyty.
    const bezCzasu = { ...snap, advanced: { boneAgeYears: 12, boneAgeContext: { version: 1, current: { years: 12, atAgeMonths: 161, source: 'legacy' }, last: null } } };
    expect(M.pomiarZSnapshotu(bezCzasu).wiekKostny).toBeNull();
    expect(M.pomiarZSnapshotu({ user: { age: 13, ageMonths: 5, height: null, weight: 47.6 } }).kompletny).toBe(false);
  });
  it('kluczPomiaru: zmiana masy zmienia klucz (S8)', () => {
    expect(M.kluczPomiaru(pomiar(10, 5))).toBe(M.kluczPomiaru(pomiar(10, 5)));
    expect(M.kluczPomiaru(pomiar(10, 5, 132.1, 28))).not.toBe(M.kluczPomiaru(pomiar(10, 5)));
  });
  it('komunikat po zapisie (decyzja 5; 4c-3 decyzja 4 — nowa wizyta jak edycja): nowa wizyta / edycja / błąd zapisu wizyty', () => {
    const p = punkt('n', 'continue', 10, 5, 27.9, 132.1, 0.8);
    expect(M.komunikatPoZapisie(p, 'new', true)).toEqual({ stan: 'ok',
      tekst: 'Zapisano punkt „Kontynuacja leczenia” (10 l. 5 mies., 0,8 mg/d). Wskaźniki przeliczone.' });
    expect(M.komunikatPoZapisie(p, 'edit', true).tekst).toBe('Zapisano punkt „Kontynuacja leczenia” (10 l. 5 mies., 0,8 mg/d). Wskaźniki przeliczone.');
    expect(M.komunikatPoZapisie(p, 'new', false)).toEqual({ stan: 'blad', tekst: 'Punkt jest w tej wizycie, ale wizyty nie zapisano. Użyj „Zapisz zmiany”.' });
  });
  it('kursBezWlaczenia (L 4, 2026-12-11): ostatni kurs bez „Włączenia leczenia” — pacjent leczony wcześniej', () => {
    const k = punkt('k', 'continue', 10, 5, 26, 128.5, 0.8);
    expect(M.kursBezWlaczenia([k])).toBe(true);
    expect(M.kursBezWlaczenia([punkt('k2', 'continue', 9, 5, 23.5, 123, 0.75), k])).toBe(true);
    // Po dopisaniu Włączenia wstecz — linii nie ma; punkt z tej wizyty zostaje Kontynuacją (L 6).
    expect(M.kursBezWlaczenia([punkt('w', 'start', 7, 5, 19, 112, 0.6), k])).toBe(false);
    expect(M.kursBezWlaczenia(R1)).toBe(false);
    expect(M.kursBezWlaczenia([])).toBe(false);
  });
  it('rozniSiePomiarem (Q8): punkt dodany w tej wizycie (V) z miesiąca pomiaru z innym wzrostem lub masą', () => {
    const L = [...R1, punkt('t', 'continue', 10, 5, 27.9, 132.1, 0.8)];
    expect(M.rozniSiePomiarem(L, pomiar(10, 5), 't')).toBe(false);
    expect(M.rozniSiePomiarem(L, pomiar(10, 5, 132.1, 28.1), 't')).toBe(true);
    expect(M.rozniSiePomiarem(R1, pomiar(10, 5, 132.1, 28.1), 't')).toBe(false);
    // V (makieta V3 p. 2): punkt z wcześniejszej wizyty albo powiązanie nieznane — bez ostrzeżenia.
    expect(M.rozniSiePomiarem(L, pomiar(10, 5, 132.1, 28.1), null)).toBe(false);
    expect(M.rozniSiePomiarem(L, pomiar(10, 5, 132.1, 28.1))).toBe(false);
    expect(M.rozniSiePomiarem(L, pomiar(10, 5, 132.1, 28.1), 'r1-7')).toBe(false); // id z innego miesiąca
  });
  it('teksty z makiety i rozstrzygnięć (jedno miejsce)', () => {
    expect([T.dodaj, T.dodajKrotko, T.wlacz, T.startOpis, T.zapiszPunkt, T.zapiszWlaczenie, T.wOknie, T.starsza])
      .toEqual(['Dodaj punkt z tej wizyty', 'Z tej wizyty', 'Włącz leczenie z tej wizyty',
        'Pierwszy punkt kursu to „Włączenie leczenia” z pomiarem tej wizyty.', 'Zapisz punkt', 'Zapisz Włączenie',
        'Punkty dodasz i poprawisz w Karcie pacjenta w Gabinecie.', 'Punkty dodasz i poprawisz w najnowszej albo nowej wizycie.']);
    // Rata 3: odpowiedzi właściciela z 2026-12-03 (wszystkie warianty zalecane) i wynik sondy K0 (C3).
    // Q5 na telefonie (decyzja właściciela 2026-12-04): okna raty 3 przy ≤ 600 px — pole „Program” z samym kodem.
    expect(M.DECYZJE).toEqual({ dodawanieWKarcieWOknie: false, punktWStarszejWizycie: false, programPelnaEtykieta: true,
      programKodNaTelefonie: true, ostrzezeniePolaDawki: true, wiekKostnyWPomiarze: true, ostrzezenieRoznegoPomiaru: true, zmianyWKarcieWOknie: false,
      zmianyWStarszejWizycie: false, dawkaWstecznegoPusta: true, notkaOtwartejWizyty: true, potwierdzenieNowejWizyty: false, przeliczanieOdRazu: true,
      wariantKursuZamknietego: true, igfRozwinietyPrzyWyniku: true, usuwanieOstatniegoWWizycie: true, zmianyPozaWizyta: false,
      uniewaznianieWczesniejszych: true, blokadaWstecznegoPrzedWlaczeniem: true, pierwszyPunktKontynuacja: true,
      wlaczenieNaKontynuacje: true, laczeniePunktowJednegoWieku: true, operacjeNaKursach: true, wczesniejszyKurs: true });
    // R-01 (2026-12-07): zmianyPozaWizyta; krok 3 (2026-12-08): unieważnianie i blokada punktu wstecznego; L (2026-12-11):
    // pierwszy punkt jako Kontynuacja; L 8 i WK 4 (2026-12-12); krok 5-0 A i B, C (2026-12-12) — ostatnie linie.
    expect(Object.keys(M.DECYZJE).slice(-9)).toEqual(['usuwanieOstatniegoWWizycie', 'zmianyPozaWizyta',
      'uniewaznianieWczesniejszych', 'blokadaWstecznegoPrzedWlaczeniem', 'pierwszyPunktKontynuacja', 'wlaczenieNaKontynuacje',
      'laczeniePunktowJednegoWieku', 'operacjeNaKursach', 'wczesniejszyKurs']);
    // Decyzje L 1–12 (2026-12-11; makieta etapu 4c, L2–L3): pacjent leczony wcześniej — teksty słowo w słowo.
    expect([T.startOpisZKontynuacja, T.kontynuuj, T.kontynuacjaPierwsza, T.kursBezWlaczenia, T.zapiszKontynuacje]).toEqual([
      'Pierwszy punkt kursu z pomiarem tej wizyty: „Włączenie leczenia” albo — gdy pacjent był już leczony wcześniej — „Kontynuacja leczenia”.',
      'Kontynuuj leczenie z tej wizyty',
      'Pacjent był leczony wcześniej (np. w innym ośrodku). Włączenie leczenia i wcześniejsze punkty dopiszesz potem przez „Dodaj punkt wsteczny”.',
      'Kurs bez „Włączenia leczenia”. Gdy znasz początek leczenia, dopisz go przez „Dodaj punkt wsteczny”.',
      'Zapisz Kontynuację']);
    // ZM 1 i WK6 w. 1 (2026-12-11): dopisek z wiekiem pomiaru tej wizyty.
    expect(T.kontynuacjaTenSamWiek('13 l. 5 mies.')).toBe('Jeśli leczenie włączono, gdy pacjent miał 13 l. 5 mies., czyli tyle samo co w tej wizycie, '
      + 'zamknij okno i wybierz „Włącz leczenie z tej wizyty”, a dawkę z innego ośrodka zapisz w notatce.');
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// Rata 3 (P-GH-PUNKTY-KARTA, rata 3; decyzje właściciela 2026-12-03 — wszystkie warianty zalecane). Dane FIKCYJNE.
// ---------------------------------------------------------------------------------------------------------------------

const zamroz = (x) => {
  if (x && typeof x === 'object' && !Object.isFrozen(x)) { Object.values(x).forEach(zamroz); Object.freeze(x); }
  return x;
};
const SNP = { program: 'SNP', preparat: 'Omnitrope 10 mg' };
const pola = (lata, miesiace, wzrost, masa, wiekKostny = '') => ({ lata, miesiace, wzrost, masa, wiekKostny });
const WARTOSCI = 'Upewnij się, że wprowadziłeś poprawne, dodatnie dane: wiek, wagę, wzrost oraz dawkę.';
// WK6 w. 3 (decyzja właściciela 2026-12-11): konkretny wiek zamiast „w tym miesiącu wieku” — ten sam tekst w Karcie i DocPro.
const ZAJETY_WIEK = (wiek) => `W wieku ${wiek} pacjent ma już punkt leczenia GH.`;
// Punkt makiety R10 (K 9;9, wiek kostny 8,5) na liście R1.
const R10 = { ...R1[6], boneAge: 8.5 };
const L10 = zamroz([...structuredClone(R1.slice(0, 6)), structuredClone(R10)]);
// Wznowienie (fikcyjne): W 7;0, K 8;0, Z 9;0, W 10;0, K 11;0.
const G = zamroz([punkt('g-w7', 'start', 7, 0, 21, 117, 0.5), punkt('g-k8', 'continue', 8, 0, 23, 120, 0.6),
  punkt('g-z9', 'end', 9, 0, 25, 125, 0.7), punkt('g-w10', 'start', 10, 0, 28, 133, 0.8), punkt('g-k11', 'continue', 11, 0, 31, 139, 0.9)]);
// Edycja z wartościami domyślnymi okna (domyslneEdycji) i nadpisanymi polami.
function edycja(L, id, zmianyPomiaru = {}, zmianyWyboru = {}, odcisk = null) {
  const p = L.find((x) => String(x.id) === String(id));
  const d = M.domyslneEdycji(p, L);
  return M.ocenEdycji(L, id, odcisk ?? M.odciskPunktu(p), M.pomiarZPol({ ...d, ...zmianyPomiaru }), { ...d, ...zmianyWyboru });
}

describe('rata 3 — API modelu (wersja 2) i teksty', () => {
  it('eksporty modelu w kolejności: raty 2 bez zmian, potem raty 3', () => {
    expect(Object.keys(M)).toEqual(['TEKSTY', 'DECYZJE', 'porzadek', 'wierszListy', 'miara', 'punktyLeczenia', 'stanDzialan',
      'rodzajeKroku1', 'domyslneFormularza', 'komunikatPoZapisie', 'kluczPomiaru', 'pomiarZSnapshotu', 'rozniSiePomiarem',
      'pomiarZPol', 'rodzajeWsteczne', 'domyslneWstecznego', 'domyslneEdycji', 'programEdycji', 'odciskPunktu', 'rownaLista',
      'ocenWstecznego', 'ocenEdycji', 'ocenUsuniecia', 'wierszPacjenta', 'wierszeHistorii', 'zbudujPoprawke',
      'komunikatPoZmianie', 'tekstPotwierdzenia', 'tekstyWstecznego', 'kolizjaPomiaru', 'tekstUsuniecia',
      // Decyzje właściciela 2026-12-04, 10 A (kopie pomiaru punktu).
      'kopiaPunktu', 'prawdziwyPomiar', 'planKopii', 'lustraPomiaru', 'zdanieKopii',
      // Decyzje właściciela 2026-12-08 (R-02: unieważnienie punktu z wcześniejszej wizyty).
      'wczesniejszePunkty', 'punktDodanyWWizycie', 'ocenUniewaznienia', 'tekstUniewaznienia', 'ocenPrzyczyne', 'idNotatkiUniewaznienia',
      'notatkaUniewaznienia', 'odczytajUniewaznienie', 'uniewaznioneNaLiscie', 'trescNotatkiUniewaznienia', 'tekstPrzyczyny',
      // Etap 3 (P-GH-WYDANIE-KARTA): program i preparat bieżącego kursu dla bloku „Dawka i wydanie leku”.
      'programPozaEdycji',
      // Etap 4c-3 (P-GH-WSKAZNIKI, decyzje 2026-12-10, 5–6): preparat i wiek kostny przy punkcie listy.
      'wielePreparatow', 'dopiskiWiersza',
      // Decyzje L 1–12 (2026-12-11): pacjent leczony wcześniej — ostatni kurs bez Włączenia.
      'kursBezWlaczenia',
      // Decyzje M 1–12 (2026-12-11): naprawa uszkodzonych wpisów i powtórzonych identyfikatorów w Karcie.
      'kanalNaprawy', 'naprawUszkodzone', 'naprawIdentyfikatory', 'idPrzedNaprawa', 'tekstNaprawy', 'punktyPowtorzone', 'tekstPowtorzonych',
      'trescUszkodzonych', 'ostrzezenieUszkodzonych',
      // Decyzje WK 4 / L 8 (2026-12-12): punkty w jednym wieku i Włączenie zmienione na Kontynuację w „Edytuj”.
      'grupyWieku', 'rodzajLaczenia', 'rodzajeGrupy', 'tekstGrupy', 'planLaczenia', 'tekstPoLaczeniu', 'wlaczenieNaKontynuacje',
      // Krok 5-0, A i B (decyzje K5 1–13, 2026-12-12): unieważnienie całego kursu i połączenie kursów.
      'kursZamknietyPunktu', 'zakresKursu', 'planUniewaznieniaKursu', 'planPolaczeniaKursow', 'planyKursu', 'punktyKursuKrotko',
      'tekstPoKursie', 'punktyCyfra', 'ocenOperacji',
      // 5D 4 (2026-12-23): usunięcie całego kursu dodanego w tej wizycie.
      'planUsunieciaKursu',
      // Decyzje O 1–4 (2026-12-12): notatki o unieważnieniu jednej próby zapisu i ich cofnięcie.
      'zapiszNotatkiProby', 'cofnijNotatki', 'tekstPoCofnieciu',
      // Krok 5-0, C (decyzje K5 6–10, 2026-12-12): wcześniejszy kurs leczenia.
      'obecneLeczenie', 'tekstZasadyKursu', 'ocenWczesniejszegoKursu', 'tekstPoKursieWczesniejszym',
      // Decyzja 5A13 12 (2026-12-14): bieżąca karta „Zaawansowane obliczenia wzrostowe” w regułach 10 A i 12 A; odczyt
      // bieżącej karty (przegląd poprawki E).
      'wierszeKartyStartu', 'kartaStartu',
      // P-WIEK-KOSTNY-ZAPIS (22.12.2026): wiek kostny zmieniony w „Edytuj” w wierszu historii tego pomiaru.
      'kostnyWiersza']);
    for (const k of Object.keys(M)) if (!['TEKSTY', 'DECYZJE'].includes(k)) expect(typeof M[k], k).toBe('function');
  });

  it('nowe teksty decyzji właściciela (P-6, ustalenia A9) dosłownie', () => {
    expect(T.zajetyWczesniej('13 l. 5 mies.')).toBe('W wieku 13 l. 5 mies. pacjent ma już punkt leczenia GH z wcześniejszej wizyty.');
    // ZM 2 i WK6 w. 2 (2026-12-11).
    expect(T.zajetyKontynuacja('13 l. 5 mies.', true)).toBe('W wieku 13 l. 5 mies. pacjent ma już Kontynuację z tej wizyty. '
      + 'Jeśli leczenie włączono w tym wieku, zmień ją na Włączenie: Edytuj › Rodzaj punktu.');
    expect(T.zajetyKontynuacja('13 l. 5 mies.', false)).toBe('W wieku 13 l. 5 mies. pacjent ma już Kontynuację z wcześniejszej wizyty. '
      + 'Jeśli leczenie włączono w tym wieku, zmień ją na Włączenie: Edytuj › Rodzaj punktu.');
    expect([T.zajety, T.pomiarRozny, T.wOknie, T.starsza, T.starszaOdczyt, T.zmienionaGdzieIndziej, T.bladNajnowszej]).toEqual([
      'Ta wizyta ma już punkt leczenia — popraw go przez „Edytuj”.',
      'Pomiar wizyty różni się od punktu leczenia z tej wizyty. Popraw punkt przez „Edytuj”.',
      'Punkty dodasz i poprawisz w Karcie pacjenta w Gabinecie.',
      'Punkty dodasz i poprawisz w najnowszej albo nowej wizycie.',
      'Punkt wsteczny i edycję zrobisz w najnowszej wizycie.',
      'Ta wizyta zmieniła się w innym miejscu. Otwórz ją ponownie z historii, aby dodać albo poprawić punkt.',
      'Nie można teraz sprawdzić, czy to najnowsza wizyta. Otwórz ją ponownie z historii.']);
    // M 4 (2026-12-11): tekst T8 („…zrobisz na razie w DocPro.”) zastąpiony ostrzeżeniem z wiekiem punktów.
    expect(T.powtorzoneId).toBeUndefined();
    expect(T.zapisanoZmiany('Kontynuacja leczenia', '9 l. 9 mies.', '0,8 mg/d')).toBe('Zapisano zmiany punktu „Kontynuacja leczenia” (9 l. 9 mies., 0,8 mg/d).');
    expect(T.usunieto('Kontynuacja leczenia', '9 l. 9 mies.')).toBe('Usunięto punkt „Kontynuacja leczenia” (9 l. 9 mies.).');
    expect(T.zapisanoKilka(2, 'Kontynuacja leczenia', '7 l. 6 mies.')).toBe('Zapisano 2 punkty leczenia (ostatni: „Kontynuacja leczenia”, 7 l. 6 mies.).');
    expect(T.zapisanoKilka(5, 'Zakończenie leczenia', '10 l. 0 mies.')).toBe('Zapisano 5 punktów leczenia (ostatni: „Zakończenie leczenia”, 10 l. 0 mies.).');
    expect([T.bladWizytyZmiana, T.bladWizytyUsuniecie, T.poprawkaRewizja, T.poprawkaBlokada, T.poprawkaLista, T.punktZmieniony,
      T.poprawkaBlad, T.innySchematEdycji, T.poprawkaBezOdswiezenia, T.brakHistorii]).toEqual([
      'Zmiana punktu jest w tej wizycie, ale wizyty nie zapisano. Użyj „Zapisz zmiany”.',
      'Usunięcie punktu jest w tej wizycie, ale wizyty nie zapisano. Użyj „Zapisz zmiany”.',
      'Nie zapisano: wizyta zmieniła się w innym miejscu (inna karta albo urządzenie). Zamknij okno i otwórz wizytę ponownie z historii.',
      'Nie zapisano: trwa inny zapis danych tego pacjenta. Spróbuj za chwilę.',
      'Nie zapisano: lista punktów zmieniła się od otwarcia okna. Zamknij okno i sprawdź listę.',
      'Nie zapisano: ten punkt zmienił się od otwarcia okna. Zamknij okno i otwórz edycję ponownie.',
      'Nie zapisano punktu leczenia. Spróbuj ponownie.',
      'Wpisz dawkę podawaną. Ten punkt ma inny albo nieznany schemat dawki niż wybrany preparat, więc jej nie przenosimy.',
      'Zapisano poprawkę. Otwórz wizytę ponownie, aby zobaczyć zmiany.',
      'Brak zapisanych pomiarów do wyboru.']);
    expect(T.zapisanyWPunkcie('XYZ')).toBe('XYZ (zapisany w punkcie)');
    // Sonda K0, C3 — decyzja 11 A (2026-12-04); od R-01 (2026-12-07) tekst bez odesłania do „Tylko odczyt”, do akceptacji
    // właściciela; P-4 — teksty okna wstecznego w otwartej wizycie.
    expect(T.ostatniWWizycie).toBe('Jedynego punktu na liście nie usuniesz. Możesz poprawić jego dane w tym oknie.');
    expect([T.podtytulWstecznyWizyta('Fikcyjny Antoni'), T.notkaWizyta, T.statusWizyta('Kontynuacja leczenia', '7 l. 6 mies.')]).toEqual([
      'Fikcyjny Antoni · uzupełnienie dokumentacji', 'Zapisze się z wizytą po zamknięciu okna.',
      'Dodano: Kontynuacja leczenia, 7 l. 6 mies. Wpisz kolejny punkt.']);
  });

  it('teksty z makiety R1, R5, R9–R12 dosłownie', () => {
    expect([T.dodajWsteczny, T.dodajWstecznyKrotko, T.zmianyTeraz, T.edytuj, T.oknoWstecznyTytul, T.podtytulWstecznyKrotko,
      T.sekcjaPomiar, T.sekcjaLeczenie, T.zHistorii, T.poleLata, T.poleMiesiace, T.poleWzrost, T.poleMasa, T.poleWiekKostny,
      T.przykladLata, T.przykladMiesiace, T.przykladOpcjonalne, T.przykladDawkiWstecznej, T.regulaRodzaju, T.notkaOdczyt,
      T.zapiszKolejny, T.zapiszKolejnyKrotko, T.oknoEdycjiTytul, T.usunPunkt, T.zapiszZmiany, T.nieUsuwaj,
      T.potwierdzUsuniecieEtykieta, T.kolumny.dzialania]).toEqual(['Dodaj punkt wsteczny', 'Punkt wsteczny',
      'Punkt wsteczny i edycję możesz zrobić teraz.', 'Edytuj', 'Dodaj punkt wsteczny', 'Uzupełnienie dokumentacji', 'Pomiar',
      'Leczenie', 'Wybierz z historii pomiarów', 'Wiek: lata', 'miesiące', 'Wzrost (cm)', 'Masa (kg)', 'Wiek kostny', 'lata',
      '0–11', 'opcjonalnie', 'np. 0,5', 'Rodzaj sprawdzany według wieku punktu.' /* 5a, tabela E5-8 */,
      'Zapisuje się od razu w karcie pacjenta.', 'Zapisz i dodaj kolejny', 'Zapisz i kolejny', 'Edytuj punkt leczenia',
      'Usuń punkt', 'Zapisz zmiany', 'Nie usuwaj', 'Potwierdź usunięcie', 'Działania']);
    expect(T.podtytulWstecznyOdczyt('Fikcyjny Antoni')).toBe('Fikcyjny Antoni · uzupełnienie dokumentacji, bez nowej wizyty');
    expect(T.podtytulEdycji('Fikcyjny Antoni', '9 l. 9 mies.')).toBe('Fikcyjny Antoni · punkt z 9 l. 9 mies.');
    expect(T.podtytulEdycjiKrotko('9 l. 9 mies.')).toBe('Punkt z 9 l. 9 mies.');
    expect(T.statusOdczyt('Kontynuacja leczenia', '7 l. 6 mies.')).toBe('Zapisano: Kontynuacja leczenia, 7 l. 6 mies. Wpisz kolejny punkt.');
    expect(T.edytujPunkt('Kontynuacja leczenia', '9 l. 9 mies.')).toBe('Edytuj punkt „Kontynuacja leczenia”, 9 l. 9 mies.');
    expect(T.dawkaKrotko).toEqual({ dobowy: 'Dawka mg/d', tygodniowy: 'Dawka mg/tydz.', naPodanie: 'Dawka mg/podanie' });
  });

  it('tekstyWstecznego: otwarta wizyta — decyzja P-4; „Tylko odczyt” — R9 dosłownie', () => {
    const wiz = M.tekstyWstecznego(true), odc = M.tekstyWstecznego(false);
    expect([wiz.podtytul('Fikcyjny Antoni'), wiz.notka, wiz.status('Kontynuacja leczenia', '7 l. 6 mies.')]).toEqual([
      'Fikcyjny Antoni · uzupełnienie dokumentacji', 'Zapisze się z wizytą po zamknięciu okna.',
      'Dodano: Kontynuacja leczenia, 7 l. 6 mies. Wpisz kolejny punkt.']);
    expect([odc.podtytul('Fikcyjny Antoni'), odc.notka, odc.status('Kontynuacja leczenia', '7 l. 6 mies.')]).toEqual([
      'Fikcyjny Antoni · uzupełnienie dokumentacji, bez nowej wizyty', 'Zapisuje się od razu w karcie pacjenta.',
      'Zapisano: Kontynuacja leczenia, 7 l. 6 mies. Wpisz kolejny punkt.']);
  });
});

describe('R-01 (2026-12-07) — bez otwartej wizyty żadnych zmian listy punktów (produkcyjny przełącznik)', () => {
  const AKCJE = { start: { enabled: true }, edit: { enabled: true, label: 'Edytuj wizytę z 17.06.2026' } };
  const odczyt = (zmiany = {}) => we({ wiazanie: null, zrodlo: 'pokazana', tryb: 'browse', snapshotId: 'fikc-s2', rewizja: 3,
    akcje: AKCJE, pokazanaNajnowsza: true, najnowszaWersja: { snapshotId: 'fikc-s2', rev: 3 }, pomiar: null, ...zmiany });
  const BEZ_ZMIAN = { widoczne: false, aktywne: false, powod: null, oczekiwanie: false };
  it('przełącznik w źródle: DECYZJE.zmianyPozaWizyta = false', () => {
    expect(M.DECYZJE.zmianyPozaWizyta).toBe(false);
    expect(M_POPRAWKA.DECYZJE.zmianyPozaWizyta).toBe(true);
  });
  it('„Tylko odczyt” najnowszej wizyty (dawne 5a) i każdy inny podstan (5b–5e, 5x): bez wstecznego, „Edytuj”, usuwania, przycisku i notki', () => {
    for (const zm of [{}, { najnowszaWersja: undefined, pokazanaNajnowsza: false }, { najnowszaWersja: { snapshotId: 'fikc-s3', rev: 1 } },
      { najnowszaWersja: { snapshotId: 'fikc-s2', rev: 4 } }, { najnowszaWersja: 'blad' }, { snapshotId: null }, { wymagaNajnowszej: true },
      { tryb: 'new' }, { lista: [...R1, R1[6]] }, { lista: [R1[0]] }]) {
      expect(M.stanDzialan(odczyt(zm)), JSON.stringify(zm)).toMatchObject({ wiersz: 5, rodzaj: 'lista', aktywny: false, powod: null,
        bezPrzycisku: true, zmiany: BEZ_ZMIAN, kanal: null, podstanOdczytu: null, edycjaWierszy: { aktywne: false, powod: null },
        usuwanie: { aktywne: false, powod: null } });
    }
  });
  it('pacjent bez punktów bez otwartej wizyty: jak dotąd (przycisk „Włącz leczenie z tej wizyty” nieaktywny ze zdaniem raty 2)', () => {
    expect(M.stanDzialan(odczyt({ lista: [] }))).toMatchObject({ wiersz: 5, rodzaj: 'start', bezPrzycisku: false,
      powod: 'Włączenie leczenia dodasz w rozpoczętej lub edytowanej wizycie.', zmiany: BEZ_ZMIAN, kanal: null });
  });
  it('otwarta wizyta (nowa i edycja najnowszej): wsteczny, „Edytuj” i usuwanie bez zmian (kanał „wizyta”)', () => {
    const AKTYWNE = { widoczne: true, aktywne: true, powod: null, oczekiwanie: false };
    expect(M.stanDzialan(we())).toMatchObject({ wiersz: 13, zmiany: AKTYWNE, kanal: 'wizyta', bezPrzycisku: false,
      usuwanie: { aktywne: true, powod: null } });
    expect(M.stanDzialan(we({ tryb: 'edit', snapshotId: 'v2', najnowsza: 'v2' }))).toMatchObject({ wiersz: 13, zmiany: AKTYWNE, kanal: 'wizyta' });
    // Edycja starszej wizyty i Karta w oknie — jak dotąd (nieaktywne z powodem).
    expect(M.stanDzialan(we({ tryb: 'edit', snapshotId: 'v1', najnowsza: 'v2' }))).toMatchObject({ wiersz: 8,
      zmiany: { widoczne: true, aktywne: false, powod: 'Punkty dodasz i poprawisz w najnowszej albo nowej wizycie.' } });
    expect(M.stanDzialan(we({ prezentacja: 'okno', wiazanie: null, akcje: AKCJE }))).toMatchObject({ wiersz: 4,
      zmiany: { widoczne: true, aktywne: false, powod: T.wOknie } });
  });
  it('z wyjątkiem przełącznika oba moduły liczą tak samo (open visit) — jedna reguła', () => {
    for (const zm of [{}, { tryb: 'edit', snapshotId: 'v2', najnowsza: 'v2' }, { pomiar: pomiar(9, 9) }, { zapisywanie: true }, { gotowe: false }]) {
      expect(M.stanDzialan(we(zm)), JSON.stringify(zm)).toEqual(M_POPRAWKA.stanDzialan(we(zm)));
    }
  });
});

describe('rata 3 — stan działań: wsteczny, „Edytuj”, usuwanie (tabela stanów raty 3; wariant zmianyPozaWizyta = true, R-01)', () => {
  // R-01: przypadki bez otwartej wizyty opisują zachowanie zostawione w kodzie (kanał „poprawka”) — na wariancie modułu.
  const M = M_POPRAWKA;
  const AKCJE = { start: { enabled: true }, edit: { enabled: true, label: 'Edytuj wizytę z 17.06.2026' } };
  const PIERWSZE = 'Punkt z tej wizyty dodasz w rozpoczętej lub edytowanej wizycie.';
  // „Tylko odczyt” najnowszej wizyty (R5): wersja pokazana fikc-s2, rewizja 3.
  const odczyt = (zmiany = {}) => we({ wiazanie: null, zrodlo: 'pokazana', tryb: 'browse', snapshotId: 'fikc-s2', rewizja: 3,
    akcje: AKCJE, pokazanaNajnowsza: true, najnowszaWersja: { snapshotId: 'fikc-s2', rev: 3 }, pomiar: null, ...zmiany });
  const nieaktywne = (powod, oczekiwanie = false) => ({ widoczne: true, aktywne: false, powod, oczekiwanie });
  const AKTYWNE = { widoczne: true, aktywne: true, powod: null, oczekiwanie: false };

  it('5a: „Tylko odczyt” najnowszej wizyty — wsteczny i „Edytuj” aktywne (kanał „poprawka”); notka R5 z drugim zdaniem', () => {
    const s = M.stanDzialan(odczyt());
    expect(s).toMatchObject({ wiersz: 5, aktywny: false, powod: `${PIERWSZE} Punkt wsteczny i edycję możesz zrobić teraz.`,
      zmiany: AKTYWNE, kanal: 'poprawka', podstanOdczytu: '5a', powtorzoneId: false,
      edycjaWierszy: { aktywne: true, powod: null }, usuwanie: { aktywne: true, powod: null } });
    expect(s).not.toHaveProperty('linki');
  });
  it('5a przy nieaktywnej edycji wizyty w nagłówku Gabinetu (KR-7c): pierwsze zdanie bezWizytyNowa, zmiany nadal aktywne', () => {
    const s = M.stanDzialan(odczyt({ pokazanaNajnowsza: false }));
    expect(s).toMatchObject({ powod: 'Punkt z tej wizyty dodasz w rozpoczętej wizycie. Punkt wsteczny i edycję możesz zrobić teraz.',
      zmiany: AKTYWNE, kanal: 'poprawka' });
    expect(s).not.toHaveProperty('linki');
  });
  it('5b–5e: najnowsza nieznana (oczekiwanie), starsza wizyta (T5), ta sama wersja innej rewizji (T6), błąd odczytu (T7)', () => {
    // Stany jak w bloku: pokazanaNajnowsza (edycja wizyty w nagłówku Gabinetu, rata 2) liczy się z tej samej pamięci najnowszej
    // wizyty co najnowszaWersja, po samym snapshotId — fałsz, gdy najnowsza nieznana, błędna albo inna (5b, 5c, 5e); prawda przy
    // tym samym snapshotId (5d). Bez edycji wizyty pierwsze zdanie notki to bezWizytyNowa. Żaden podstan nie ma linków wizyty.
    const NOWA = 'Punkt z tej wizyty dodasz w rozpoczętej wizycie.';
    const b = M.stanDzialan(odczyt({ najnowszaWersja: undefined, pokazanaNajnowsza: false }));
    expect(b).toMatchObject({ wiersz: 5, powod: NOWA, zmiany: nieaktywne(NOWA, true), kanal: null, podstanOdczytu: '5b',
      edycjaWierszy: { aktywne: false, powod: NOWA } });
    expect(b).not.toHaveProperty('linki');
    const c = `${NOWA} Punkt wsteczny i edycję zrobisz w najnowszej wizycie.`;
    const sc = M.stanDzialan(odczyt({ najnowszaWersja: { snapshotId: 'fikc-s3', rev: 1 }, pokazanaNajnowsza: false }));
    expect(sc).toMatchObject({ powod: c, zmiany: nieaktywne(c), kanal: null, podstanOdczytu: '5c', usuwanie: { aktywne: false, powod: c } });
    expect(sc.powod).toBe('Punkt z tej wizyty dodasz w rozpoczętej wizycie. Punkt wsteczny i edycję zrobisz w najnowszej wizycie.');
    // Notka bez linków wizyty (2026-12-05) — także przy starszej wizycie.
    expect(sc).not.toHaveProperty('linki');
    const dd = `${PIERWSZE} Ta wizyta zmieniła się w innym miejscu. Otwórz ją ponownie z historii, aby dodać albo poprawić punkt.`;
    const sd = M.stanDzialan(odczyt({ najnowszaWersja: { snapshotId: 'fikc-s2', rev: 4 } }));
    expect(sd).toMatchObject({ powod: dd, zmiany: nieaktywne(dd), podstanOdczytu: '5d' });
    expect(sd).not.toHaveProperty('linki');
    const e = `${NOWA} Nie można teraz sprawdzić, czy to najnowsza wizyta. Otwórz ją ponownie z historii.`;
    const se = M.stanDzialan(odczyt({ najnowszaWersja: 'blad', pokazanaNajnowsza: false }));
    expect(se).toMatchObject({ powod: e, zmiany: nieaktywne(e), podstanOdczytu: '5e' });
    expect(se).not.toHaveProperty('linki');
    expect(M.stanDzialan(odczyt({ najnowszaWersja: null, pokazanaNajnowsza: false }))).toMatchObject({ powod: e, podstanOdczytu: '5e' });
  });
  it('KR-7: przeglądanie bez zapisu wersji (snapshotId), requiresLatest, tryb inny niż przeglądanie — zmiany nieaktywne, notka raty 2', () => {
    for (const zm of [{ snapshotId: null }, { wymagaNajnowszej: true }, { tryb: 'new' }]) {
      expect(M.stanDzialan(odczyt(zm)), JSON.stringify(zm)).toMatchObject({ wiersz: 5, powod: PIERWSZE, zmiany: nieaktywne(PIERWSZE),
        kanal: null, podstanOdczytu: '5x' });
    }
  });
  it('5n i 12 (pacjent bez punktów, R6): bez wstecznego i bez „Edytuj” (RW-6, decyzja 7); notka raty 2 bez zmian', () => {
    const n = M.stanDzialan(odczyt({ lista: [] }));
    expect(n).toMatchObject({ wiersz: 5, rodzaj: 'start', powod: 'Włączenie leczenia dodasz w rozpoczętej lub edytowanej wizycie.',
      zmiany: { widoczne: false, aktywne: false, powod: null, oczekiwanie: false }, kanal: null, podstanOdczytu: null,
      edycjaWierszy: { aktywne: false, powod: null }, usuwanie: { aktywne: false, powod: null }, powtorzoneId: false });
    expect(M.stanDzialan(we({ lista: [] }))).toMatchObject({ wiersz: 12, aktywny: true, zmiany: { widoczne: false, aktywne: false }, kanal: null });
  });
  it('1–4, 6–8: zmiany nieaktywne z tym samym powodem co przycisk raty 2 (Karta w oknie — T3, starsza wizyta — T4)', () => {
    const p1 = M.stanDzialan(we({ gotowe: false }));
    expect(p1).toMatchObject({ wiersz: 1, zmiany: nieaktywne(T.brakModulow), kanal: null, edycjaWierszy: { aktywne: false, powod: T.brakModulow } });
    const p2 = M.stanDzialan(we({ lista: [...R1, null] }));
    expect(p2).toMatchObject({ wiersz: 2, zmiany: nieaktywne(p2.powod) });
    expect(M.stanDzialan(we({ zapisywanie: true }))).toMatchObject({ wiersz: 3, zmiany: nieaktywne(null), kanal: null });
    expect(M.stanDzialan(we({ prezentacja: 'okno', wiazanie: null, akcje: AKCJE })))
      .toMatchObject({ wiersz: 4, zmiany: nieaktywne('Punkty dodasz i poprawisz w Karcie pacjenta w Gabinecie.') });
    expect(M.stanDzialan(we({ zajeta: true, wiazanie: null, zrodlo: 'pokazana' }))).toMatchObject({ wiersz: 7, zmiany: nieaktywne(null, true) });
    const blokada = { blocked: true, message: T.zablokowana };
    expect(M.stanDzialan(we({ wiazanie: blokada }))).toMatchObject({ wiersz: 6, zmiany: nieaktywne(T.zablokowana) });
    expect(M.stanDzialan(we({ niespojna: 'bez-wspolnego', zrodlo: 'pokazana' }))).toMatchObject({ wiersz: 6, zmiany: nieaktywne(T.innaLista) });
    expect(M.stanDzialan(we({ tryb: 'edit', snapshotId: 'v2', najnowsza: undefined }))).toMatchObject({ wiersz: 7, zmiany: nieaktywne(null, true) });
    expect(M.stanDzialan(we({ tryb: 'edit', najnowsza: 'blad' }))).toMatchObject({ wiersz: 6, zmiany: nieaktywne(T.zablokowana) });
    expect(M.stanDzialan(we({ tryb: 'edit', snapshotId: 'v1', najnowsza: 'v2' })))
      .toMatchObject({ wiersz: 8, zmiany: nieaktywne('Punkty dodasz i poprawisz w najnowszej albo nowej wizycie.'), kanal: null });
    expect(M.stanDzialan(we({ tryb: 'edit', snapshotId: 'v2', najnowsza: 'v2' }))).toMatchObject({ wiersz: 13, zmiany: AKTYWNE, kanal: 'wizyta' });
  });
  it('9 rozdzielony (KR-6, C5): pomiar NIEGOTOWY — zmiany nieaktywne z oczekiwaniem; NIEKOMPLETNY — aktywne (kanał „wizyta”)', () => {
    expect(M.stanDzialan(we({ pomiar: { gotowy: false } })))
      .toMatchObject({ wiersz: 9, powod: T.pomiarNiegotowy, zmiany: nieaktywne(T.pomiarNiegotowy, true), kanal: null });
    expect(M.stanDzialan(we({ pomiar: null }))).toMatchObject({ wiersz: 9, zmiany: nieaktywne(T.pomiarNiegotowy, true) });
    const niekompletny = M.pomiarZSnapshotu({ user: { age: 10, ageMonths: 5, height: null, weight: 27.9 } });
    expect(M.stanDzialan(we({ pomiar: niekompletny })))
      .toMatchObject({ wiersz: 9, powod: T.pomiarBrak, zmiany: AKTYWNE, kanal: 'wizyta', edycjaWierszy: { aktywne: true, powod: null } });
  });
  it('10, 11, 13: zmiany aktywne w otwartej wizycie niezależnie od zajętego miesiąca i przerwy', () => {
    expect(M.stanDzialan(we({ pomiar: pomiar(9, 9) }))).toMatchObject({ wiersz: 10, zmiany: AKTYWNE, kanal: 'wizyta' });
    const L = [...ZAMKNIETY, punkt('w11', 'start', 11, 0, 30, 138, 0.9)];
    expect(M.stanDzialan(we({ lista: L, pomiar: pomiar(10, 0) }))).toMatchObject({ wiersz: 11, zmiany: AKTYWNE, kanal: 'wizyta' });
    expect(M.stanDzialan(we())).toMatchObject({ wiersz: 13, zmiany: AKTYWNE, kanal: 'wizyta', usuwanie: { aktywne: true, powod: null } });
  });
  it('powtórzone id na liście (M 4, dawniej T8): wsteczny aktywny, „Edytuj” i usuwanie nieaktywne z powodem — w obu kanałach', () => {
    const dup = [...R1, { ...R1[5], id: 'r1-7' }];
    // M 4 (decyzja 2026-12-11): ostrzeżenie z wiekiem obu punktów (najnowszy pierwszy) i naprawą w tej wizycie; ten napis
    // idzie do aria-describedby „Edytuj” i do ostrzeżenia nad tabelą. Poza otwartą wizytą — gdzie naprawić.
    const W = 'Dwa punkty na liście (9 l. 9 mies. i 9 l. 3 mies.) mają ten sam identyfikator, więc nie da się ich bezpiecznie edytować ani usuwać. Napraw identyfikatory — dane punktów się nie zmienią.';
    const POZA = 'Dwa punkty na liście (9 l. 9 mies. i 9 l. 3 mies.) mają ten sam identyfikator, więc nie da się ich bezpiecznie edytować ani usuwać. Naprawisz je w Karcie pacjenta w Gabinecie, w otwartej wizycie.';
    expect(M.stanDzialan(we({ lista: dup }))).toMatchObject({ wiersz: 13, zmiany: AKTYWNE, kanal: 'wizyta', powtorzoneId: true,
      edycjaWierszy: { aktywne: false, powod: W }, usuwanie: { aktywne: false, powod: W },
      naprawa: { rodzaj: 'identyfikatory', widoczna: true, aktywna: true } });
    expect(M.stanDzialan(odczyt({ lista: dup }))).toMatchObject({ kanal: 'poprawka', powtorzoneId: true, edycjaWierszy: { aktywne: false, powod: POZA },
      naprawa: { rodzaj: 'identyfikatory', widoczna: false, aktywna: false } });
    // Dwa punkty bez id (String(undefined)) — tak samo jak w VildaGhPunkty.sprawdzZmiane.
    const bezId = [{ ...R1[0], id: undefined }, { ...R1[1], id: undefined }];
    expect(M.stanDzialan(we({ lista: bezId })).powtorzoneId).toBe(true);
    expect(A.sprawdzZmiane(bezId, bezId).kod).toBe('powtorzone-id');
  });
  it('jeden klucz punktu (KR-18a): wierszListy.id = String(id) jak VildaGhPunkty i ocen* — id "" i brak id to różne wiersze; klucz wiersza wskazuje swój punkt', () => {
    const L = zamroz([punkt('', 'start', 7, 0, 20, 117, 0.5), punkt(null, 'continue', 7, 6, 21, 119, 0.5),
      punkt(undefined, 'continue', 7, 9, 21.5, 119.5, 0.5), punkt('p3', 'continue', 8, 0, 22, 121, 0.6)]);
    const klucze = L.map((p) => M.wierszListy(p).id);
    expect(klucze).toEqual(['', 'null', 'undefined', 'p3']);
    expect(new Set(klucze).size).toBe(L.length);
    expect(M.stanDzialan(we({ lista: L }))).toMatchObject({ powtorzoneId: false, edycjaWierszy: { aktywne: true, powod: null } });
    for (const p of L.slice(1)) {
      const r = M.ocenUsuniecia(L, M.wierszListy(p).id, M.odciskPunktu(p));
      expect(r.ok, String(p.id)).toBe(true);
      expect(r.punkt).toBe(p);
    }
    // Powtórzenie według VildaGhPunkty (String(id): napis "null" i null) — także powtórzenie w modelu (T8).
    const dup = [...L, punkt('null', 'continue', 8, 6, 22.5, 122, 0.6)];
    expect(M.stanDzialan(we({ lista: dup })).powtorzoneId).toBe(true);
    expect(A.sprawdzZmiane(dup, dup).kod).toBe('powtorzone-id');
  });
  it('C3 (sonda K0): w otwartej wizycie usunięcie ostatniego punktu aktywne (P-GH-PUSTA-LISTA-WIZYTA); wariant false — nieaktywne z powodem', () => {
    const jeden = [R1[0]];
    expect(M.stanDzialan(we({ lista: jeden }))).toMatchObject({ kanal: 'wizyta', edycjaWierszy: { aktywne: true, powod: null },
      usuwanie: { aktywne: true, powod: null } });
    expect(M_C3.stanDzialan(we({ lista: jeden }))).toMatchObject({ kanal: 'wizyta', edycjaWierszy: { aktywne: true, powod: null },
      usuwanie: { aktywne: false, powod: 'Jedynego punktu na liście nie usuniesz. Możesz poprawić jego dane w tym oknie.' } });
    // Dwa punkty — usuwanie aktywne w obu wariantach (lista po usunięciu nie jest pusta).
    for (const model of [M, M_C3]) {
      expect(model.stanDzialan(we({ lista: R1.slice(0, 2) })).usuwanie).toEqual({ aktywne: true, powod: null });
    }
    expect(M.stanDzialan(odczyt({ lista: jeden }))).toMatchObject({ kanal: 'poprawka', usuwanie: { aktywne: true, powod: null } });
  });
});

describe('rata 3 — pomiarZPol: przecinek dziesiętny przez VildaGhPunktZWiersza.liczba (sekcja 5.1, ustalenia B)', () => {
  it('„20,1” kg, „117,5” cm, „8,5” wiek kostny — liczby, nie obcięte; surowe niosą liczby', () => {
    const pm = M.pomiarZPol(pola('7', '3', '117,5', '20,1', '8,5'));
    expect(pm).toMatchObject({ lata: 7, miesiace: 3, wzrost: 117.5, masa: 20.1, wiekKostny: 8.5, kompletny: true, wiekMies: 87,
      niepoprawne: [], bledne: [] });
    expect(pm.surowe).toEqual({ lata: 7, miesiace: 3, wzrost: 117.5, masa: 20.1, wiekKostny: 8.5 });
    // Bez normalizacji VildaGhPunkty (parseFloat) ucięłaby wartości: tak liczy wiek i pola punktu.
    expect(A.polaZPodawanej({ typ: 'continue', lata: '7', miesiace: '3', masa: '20,1', wzrost: '117,5', wiekKostny: '8,5', podawana: '0,5', ...SNP }, 'wsteczny').ok).toBe(false);
    expect(A.polaZPodawanej({ typ: 'continue', ...pm.surowe, masa: pm.masa, podawana: 0.5, ...SNP }, 'wsteczny').pola)
      .toMatchObject({ weight: 20.1, height: 117.5, boneAge: 8.5, doseAbs: 0.5 });
  });
  it('„7,5” lat → 7 l. 6 mies.; spacje wokół liczby; pusty wiek kostny — null', () => {
    expect(M.pomiarZPol(pola('7,5', '', ' 118,9 ', '20,6'))).toMatchObject({ lata: 7.5, miesiace: 0, wzrost: 118.9, wiekKostny: null, wiekMies: 90, kompletny: true });
  });
  it('„1,2,3” i „12 kg” — niepoprawne, pomiar niekompletny (nie obcięty do 1,2 ani do 12); także w polu opcjonalnym', () => {
    const pm = M.pomiarZPol(pola('7', '3', '1,2,3', '12 kg'));
    expect(pm).toMatchObject({ kompletny: false, wiekMies: null, wzrost: null, masa: null, niepoprawne: ['wzrost', 'masa'], bledne: ['wzrost', 'masa'] });
    expect(M.pomiarZPol(pola('7', '3', '118,9', '20,6', '8.5.1'))).toMatchObject({ kompletny: false, niepoprawne: ['wiekKostny'], bledne: ['wiekKostny'] });
    expect(M.pomiarZPol(pola('abc', '3', '118,9', '20,6'))).toMatchObject({ kompletny: false, niepoprawne: ['lata'], bledne: ['lata'] });
  });
  it('pola wymagane puste albo niedodatnie — bledne do aria-invalid (wiek 0 l. 0 mies., masa 0, miesiące ujemne)', () => {
    expect(M.pomiarZPol(pola('', '', '', ''))).toMatchObject({ kompletny: false, niepoprawne: [], bledne: ['lata', 'wzrost', 'masa'] });
    expect(M.pomiarZPol(pola('0', '0', '118,9', '0'))).toMatchObject({ kompletny: false, bledne: ['lata', 'masa'] });
    expect(M.pomiarZPol(pola('7', '-1', '118,9', '20,6'))).toMatchObject({ kompletny: false, bledne: ['miesiace'] });
    // Znana różnica Karta ≠ DocPro (do opisu w ALGORITHMS.md i PR): VildaGhPunkty przyjmuje „7” l. „−1” mies. jako 6 l. 11 mies.
    expect(A.normalizujWiek(7, -1)).toEqual({ lata: 6, miesiace: 11 });
    expect(M.pomiarZPol(undefined)).toMatchObject({ kompletny: false, bledne: ['lata', 'wzrost', 'masa'] });
  });
  it('tylko zapis dziesiętny (KR-11): „0x14”, „0b11”, „0o7”, „1e1”, „Infinity” — niepoprawne, nie 20, 3, 7, 10; „,5”, „5.”, „+3” — liczby', () => {
    for (const napis of ['0x14', '0b11', '0o7', '1e1', 'Infinity', '-Infinity']) {
      expect(M.pomiarZPol(pola('7', '3', '118,9', napis)), napis).toMatchObject({ kompletny: false, masa: null, niepoprawne: ['masa'], bledne: ['masa'] });
      expect(M.ocenWstecznego(R1, M.pomiarZPol(pola('7', '3', '118,9', '20,6')), { typ: 'continue', ...SNP, podawana: napis, igf1: napis, dniIgf: napis }), napis)
        .toEqual({ ok: false, kod: 'wartosci', komunikat: WARTOSCI, pola: ['podawana', 'igf1', 'dniIgf'] });
    }
    // Panel wiersza (VildaGhPunktZWiersza.liczba, wersja 2 bez zmian) przyjąłby te napisy jako liczby; VildaGhPunkty
    // (parseFloat) czyta „0x14” jako 0.
    expect([Z.liczba('0x14'), Z.liczba('0b11'), Z.liczba('1e1')]).toEqual([20, 3, 10]);
    expect(M.pomiarZPol(pola(' 7 ', '+3', '118,', ',5'))).toMatchObject({ lata: 7, miesiace: 3, wzrost: 118, masa: 0.5, niepoprawne: [], kompletny: true });
    expect(M.pomiarZPol({ lata: 7, miesiace: 3, wzrost: 118.9, masa: 20.6, wiekKostny: 8.5 })).toMatchObject({ wiekMies: 87, wiekKostny: 8.5, niepoprawne: [] });
  });
});

describe('rata 3 — rodzaje i wartości domyślne okna punktu wstecznego', () => {
  it('rodzajeWsteczne (KR-5): kurs otwarty z Włączeniem — Kontynuacja domyślnie, Włączenie nieaktywne', () => {
    expect(M.rodzajeWsteczne(R1)).toEqual({ kolejnosc: ['start', 'continue', 'end'], start: { ok: false }, continue: { ok: true },
      end: { ok: true }, domyslny: 'continue' });
  });
  it('rodzajeWsteczne: kurs zamknięty — Włączenie dostępne, domyślnie Kontynuacja, Zakończenie nieaktywne (nie „domyślne Włączenie”)', () => {
    expect(M.rodzajeWsteczne(ZAMKNIETY)).toEqual({ kolejnosc: ['start', 'continue', 'end'], start: { ok: true }, continue: { ok: true },
      end: { ok: false }, domyslny: 'continue' });
    expect(M.rodzajeWsteczne(ZAMKNIETY)).toMatchObject({ start: { ok: !!A.dostepneRodzaje(ZAMKNIETY, { wsteczny: true }).start } });
  });
  it('rodzajeWsteczne: kurs bez Włączenia (dane dawne) — domyślnie Włączenie; pusta lista — Włączenie', () => {
    const bez = [punkt('b1', 'continue', 8, 0, 23, 120, 0.6), punkt('b2', 'continue', 8, 6, 24, 122, 0.6)];
    expect(M.rodzajeWsteczne(bez)).toMatchObject({ start: { ok: true }, end: { ok: true }, domyslny: 'start' });
    expect(M.rodzajeWsteczne([])).toMatchObject({ start: { ok: true }, continue: { ok: true }, end: { ok: false }, domyslny: 'start' });
  });
  it('domyslneWstecznego: program i preparat bieżący kursu, dawka zawsze pusta (P-3), także po „Zapisz i dodaj kolejny”', () => {
    expect(M.domyslneWstecznego(R1)).toEqual({ typ: 'continue', program: 'SNP', preparat: 'Omnitrope 10 mg', podawana: null });
    expect(M.domyslneWstecznego(ZAMKNIETY)).toEqual({ typ: 'continue', program: 'ZT', preparat: 'Genotropin 12 mg', podawana: null });
    expect(M.domyslneWstecznego([])).toEqual({ typ: 'start', program: 'SNP', preparat: 'Omnitrope 10 mg', podawana: null });
    const r = M.ocenWstecznego(R1, M.pomiarZPol(pola('7', '3', '118,9', '20,6')), { typ: 'continue', ...SNP, podawana: '0,5' });
    expect(M.domyslneWstecznego(r.lista).podawana).toBeNull();
    expect(M.DECYZJE.dawkaWstecznegoPusta).toBe(true);
  });
  it('domyslneWstecznego (KR-18b): punkt bez programu — program bieżący kursu jak DocPro, nie pierwszy program danych', () => {
    const L = [punkt('p-w', 'start', 7, 0, 21, 117, 0.5, { drug: 'Genotropin 12 mg', program: 'PWS' }),
      punkt('p-k', 'continue', 7, 6, 22, 119, 0.6, { drug: 'Genotropin 12 mg', program: null })];
    expect(M.domyslneWstecznego(L)).toMatchObject({ program: 'PWS', preparat: 'Genotropin 12 mg' });
    // Dawna reguła okna raty 2 (ostatni punkt kursu, program spoza danych → pierwszy program) dałaby SNP.
    expect(M.domyslneFormularza(L, 'continue').program).toBe('SNP');
  });
});

// 5a, poprawka B (decyzje właściciela 5A13 1–2, 2026-12-14; plansza 5A9): okno „Dodaj punkt wsteczny” otwarte ze Startu
// („Dodaj punkt GH w Karcie pacjenta”) z pomiarem wiersza — rodzaj domyślny według wieku TEGO pomiaru, ta sama funkcja co
// w oknie „Dodaj punkt z tej wizyty” (rodzajeKroku1). Pomiar = pola okna, jak je wpisuje Start (polaPomiaru: napisy
// z przecinkiem). Bez pomiaru — jak dotąd. Dane wyłącznie fikcyjne.
describe('poprawka B (5A13 1–2) — rodzaj domyślny okna punktu wstecznego z pomiarem ze Startu', () => {
  // Plansza 5A9: Włączenie 7 l. 6 mies., Kontynuacja 8 l. 6 mies., Zakończenie 9 l. 6 mies.
  const PO_Z = [punkt('b-w', 'start', 7, 6, 22, 119, 0.6), punkt('b-k', 'continue', 8, 6, 26, 126, 0.8),
    punkt('b-z', 'end', 9, 6, 30, 133, 0.9)];
  const zeStartu = (lata, miesiace, wzrost = '141,0', masa = '33,0') => ({ lata, miesiace, wzrost, masa, wiekKostny: '' });
  const typ = (lista, pm) => M.domyslneWstecznego(lista, pm).typ;
  const zapisRodzaju = (lista, pm, t) => M.ocenWstecznego(lista, M.pomiarZPol(pm), { typ: t, ...SNP, podawana: '0,9' });

  it('plansza 5A9: wiersz 10 l. 0 mies. po Zakończeniu → „Włączenie leczenia” (wznowienie), które przechodzi przy zapisie; bez pomiaru — Kontynuacja jak dotąd', () => {
    const pm = zeStartu('10', '0');
    expect(M.domyslneWstecznego(PO_Z, pm)).toEqual({ typ: 'start', program: 'SNP', preparat: 'Omnitrope 10 mg', podawana: null });
    expect(M.domyslneWstecznego(PO_Z)).toEqual({ typ: 'continue', program: 'SNP', preparat: 'Omnitrope 10 mg', podawana: null });
    expect(M.domyslneWstecznego(PO_Z, null).typ).toBe('continue');
    // Ta sama odpowiedź co okno „Dodaj punkt z tej wizyty” w tym wieku; zapis domyślnego rodzaju przechodzi, Kontynuacja —
    // dalej odmowa reguły kursów (sprawdzenie przy zapisie bez zmian).
    expect(M.rodzajeKroku1(PO_Z, 120).domyslny).toBe('start');
    expect(zapisRodzaju(PO_Z, pm, 'start')).toMatchObject({ ok: true, punkt: { type: 'start', ageYears: 10, ageMonths: 0, height: 141, weight: 33, doseAbs: 0.9 } });
    expect(zapisRodzaju(PO_Z, pm, 'continue')).toMatchObject({ ok: false, komunikat: A.KOMUNIKATY.kontynuacjaPoZakonczeniu, pola: ['typ'] });
    // Lista rodzajów okna bez zmian (Zakończenie nieaktywne po zamkniętym kursie).
    expect(M.rodzajeWsteczne(PO_Z)).toMatchObject({ start: { ok: true }, continue: { ok: true }, end: { ok: false } });
  });
  it('w trakcie kursu → „Kontynuacja leczenia”: kurs zakończony (9 l. 0 mies.) i kurs otwarty (10 l. 5 mies.)', () => {
    expect(typ(PO_Z, zeStartu('9', '0', '130,0', '29,0'))).toBe('continue');
    expect(zapisRodzaju(PO_Z, zeStartu('9', '0', '130,0', '29,0'), 'continue')).toMatchObject({ ok: true });
    expect(typ(R1, zeStartu('10', '5', '132,1', '27,9'))).toBe('continue');
  });
  // Poprawka B po przeglądzie: rodzaj z wieku pomiaru tylko w dwóch przypadkach z decyzji 5A13 1 (w trakcie kursu —
  // Kontynuacja, po Zakończeniu poza kursem — Włączenie); poza nimi rodzaj jak bez pomiaru (L 5 dla kursu bez Włączenia).
  it('przypadki brzegowe (po przeglądzie): przed kursem i Zakończenie z reguły — rodzaj jak bez pomiaru; w trakcie wcześniejszego kursu Kontynuacja, po drugim Zakończeniu Włączenie', () => {
    // Pomiar przed Włączeniem pierwszego kursu (7 l. 0 mies.): poza przypadkami 5A13 1 — rodzaj jak bez pomiaru, tu Kontynuacja
    // (ostatni kurs ma Włączenie); reguła kursów przyjmuje ją także sprzed Włączenia (ograniczenie 13).
    expect(typ(PO_Z, zeStartu('7', '0', '117,0', '21,0'))).toBe('continue');
    expect(M.domyslneWstecznego(PO_Z).typ).toBe('continue');
    // Kurs bez Włączenia (dane dawne): pomiar w trakcie kursu (9 l. 0 mies., za Kontynuacją 8 l. 6 mies.) — Kontynuacja
    // (5A13 1), jak „Kontynuuj leczenie z tej wizyty”; bez pomiaru dalej Włączenie (L 5).
    const bez = [punkt('b1', 'continue', 8, 0, 23, 120, 0.6), punkt('b2', 'continue', 8, 6, 24, 122, 0.6)];
    expect(typ(bez, zeStartu('9', '0', '125,0', '25,0'))).toBe('continue');
    expect(typ(bez, zeStartu('8', '3', '121,0', '23,5'))).toBe('continue');
    expect(M.domyslneWstecznego(bez).typ).toBe('start');
    // Ten sam kurs, pomiar sprzed jego pierwszego punktu („Włączenie sprzed lat”, L 4–5): „Włączenie leczenia” jak bez
    // pomiaru, choć reguła kursów przyjęłaby tam też Kontynuację; zapis dopisuje Włączenie i kurs przestaje być „bez
    // Włączenia” (linia L 4 znika). Przed poprawką po przeglądzie: Kontynuacja, a kurs zostawał bez Włączenia.
    for (const [l, m] of [['7', '0'], ['7', '6'], ['7', '11'], ['5', '0']]) {
      const pm = zeStartu(l, m, '117,0', '22,0');
      expect(M.rodzajeKroku1(bez, Number(l) * 12 + Number(m)).domyslny, `${l}/${m}`).toBe('continue');
      expect(typ(bez, pm), `${l}/${m}`).toBe('start');
      const zapis = zapisRodzaju(bez, pm, 'start');
      expect(zapis, `${l}/${m}`).toMatchObject({ ok: true, punkt: { type: 'start', ageYears: Number(l), ageMonths: Number(m) } });
      expect(M.kursBezWlaczenia(zapis.lista), `${l}/${m}`).toBe(false);
    }
    expect(M.kursBezWlaczenia(zapisRodzaju(bez, zeStartu('7', '0', '117,0', '22,0'), 'continue').lista)).toBe(true);
    // Pomiar w trakcie wcześniejszego, zakończonego kursu (6 l. 6 mies.) — Kontynuacja; po drugim Zakończeniu — Włączenie.
    const dwa = [punkt('d1', 'start', 6, 0, 20, 114, 0.5), punkt('d2', 'end', 7, 0, 22, 119, 0.6),
      punkt('d3', 'start', 8, 0, 24, 124, 0.7), punkt('d4', 'end', 9, 0, 27, 130, 0.8)];
    expect(typ(dwa, zeStartu('6', '6', '116,0', '21,0'))).toBe('continue');
    expect(typ(dwa, zeStartu('10', '0', '136,0', '30,0'))).toBe('start');
    // Kurs 2 bez Włączenia po Zakończeniu, pomiar za jego ostatnim punktem: reguła przyjmuje tam tylko Zakończenie
    // (rodzajeKroku1 → „end”), którego decyzja 5A13 1 nie wymienia — rodzaj jak bez pomiaru („Włączenie leczenia”), a zapis
    // dostaje odmowę z drogą naprawy (Włączenie na początku kursu); kurs nie kończy się jednym kliknięciem „Zapisz punkt”.
    const bezWl2 = [punkt('f1', 'continue', 6, 0, 20, 114, 0.5), punkt('f2', 'end', 7, 0, 22, 119, 0.6),
      punkt('f3', 'continue', 8, 0, 24, 124, 0.7), punkt('f4', 'continue', 9, 0, 27, 130, 0.8)];
    const pm10 = zeStartu('10', '0', '136,0', '30,0');
    expect(M.rodzajeKroku1(bezWl2, 120).domyslny).toBe('end');
    expect(typ(bezWl2, pm10)).toBe('start');
    expect(typ(bezWl2, pm10)).toBe(M.domyslneWstecznego(bezWl2).typ);
    expect(M.rodzajeWsteczne(bezWl2)).toMatchObject({ start: { ok: true }, continue: { ok: true }, end: { ok: true } });
    expect(zapisRodzaju(bezWl2, pm10, 'start')).toMatchObject({ ok: false, pola: ['typ'],
      komunikat: '„Włączenie leczenia” nie może być późniejsze niż pierwszy punkt tego kursu leczenia.' });
    expect(zapisRodzaju(bezWl2, pm10, 'end')).toMatchObject({ ok: true, punkt: { type: 'end' } });
    // Ten sam kurs 2, pomiar w przerwie po Zakończeniu 7 l. 0 mies., przed jego pierwszym punktem — Włączenie (5A13 1), które
    // przechodzi; przed pierwszym kursem (5 l. 0 mies.) — rodzaj jak bez pomiaru.
    expect(typ(bezWl2, zeStartu('7', '6', '121,0', '23,0'))).toBe('start');
    expect(zapisRodzaju(bezWl2, zeStartu('7', '6', '121,0', '23,0'), 'start')).toMatchObject({ ok: true });
    expect(M.rodzajeKroku1(bezWl2, 60).domyslny).toBe('continue');
    expect(typ(bezWl2, zeStartu('5', '0', '110,0', '18,0'))).toBe('start');
    // Pierwszy kurs z Włączeniem, obecny (drugi) bez Włączenia; pomiar przed pierwszym kursem (5 l. 0 mies.) — poza
    // przypadkami 5A13 1, więc rodzaj jak bez pomiaru i jak przed poprawką B: „Włączenie leczenia”, którego zapis dostaje
    // odmowę reguły kursów (w B okno proponowało Kontynuację sprzed Włączenia, przyjmowaną z ograniczeniem 13).
    const wlPotemBez = [punkt('g1', 'start', 6, 0, 20, 114, 0.5), punkt('g2', 'end', 7, 0, 22, 119, 0.6),
      punkt('g3', 'continue', 8, 0, 24, 124, 0.7)];
    const pm5 = zeStartu('5', '0', '110,0', '18,0');
    expect(M.rodzajeKroku1(wlPotemBez, 60).domyslny).toBe('continue');
    expect(M.domyslneWstecznego(wlPotemBez).typ).toBe('start');
    expect(typ(wlPotemBez, pm5)).toBe('start');
    expect(zapisRodzaju(wlPotemBez, pm5, 'start')).toMatchObject({ ok: false, pola: ['typ'],
      komunikat: 'Ten kurs leczenia ma już punkt „Włączenie leczenia”. Nowe Włączenie można dodać po „Zakończeniu leczenia”.' });
    // W przerwie po Zakończeniu 7 l. 0 mies. (7 l. 6 mies.) — Włączenie z decyzji 5A13 1, które przechodzi.
    expect(typ(wlPotemBez, zeStartu('7', '6', '121,0', '23,0'))).toBe('start');
    expect(zapisRodzaju(wlPotemBez, zeStartu('7', '6', '121,0', '23,0'), 'start')).toMatchObject({ ok: true });
  });
  it('bez jednoznacznej odpowiedzi reguły — rodzaj jak dziś: przerwa między kursami, wiek nieczytelny albo pusty', () => {
    const przerwa = [punkt('p1', 'start', 6, 0, 20, 114, 0.5), punkt('p2', 'end', 7, 0, 22, 119, 0.6),
      punkt('p3', 'start', 8, 0, 24, 124, 0.7), punkt('p4', 'continue', 9, 0, 27, 130, 0.8)];
    expect(M.rodzajeKroku1(przerwa, 90).domyslny).toBeNull();
    expect(typ(przerwa, zeStartu('7', '6', '121,0', '23,0'))).toBe(M.domyslneWstecznego(przerwa).typ);
    expect(typ(PO_Z, zeStartu('10 l', '0'))).toBe('continue');
    expect(typ(PO_Z, zeStartu('', ''))).toBe('continue');
    expect(typ(PO_Z, zeStartu('0', '0'))).toBe('continue');
  });
  // Wyrocznia: miejsce wieku względem kursów z reguły kursów (VildaTrajectoryAnalysis.ghKursy, inny moduł niż model).
  const miejsce = (L, m) => {
    const kursy = w.VildaTrajectoryAnalysis.ghKursy(L);
    if (kursy.some((k) => m >= k.a && (k.b == null || m <= k.b))) return 'kurs';
    return kursy.some((k) => k.b != null && m > k.b) ? 'poZakonczeniu' : 'przed';
  };
  it('jedna reguła z oknem „Dodaj punkt z tej wizyty” tylko w przypadkach 5A13 1: w każdym wieku rodzaj = rodzajeKroku1(...).domyslny, gdy to Kontynuacja w trakcie kursu albo Włączenie po Zakończeniu i jest aktywny na liście okna, inaczej rodzaj bez pomiaru', () => {
    const listy = {
      PO_Z, R1, ZAMKNIETY,
      bezJeden: [punkt('b1', 'continue', 8, 0, 23, 120, 0.6)],
      bezDwa: [punkt('b1', 'continue', 8, 0, 23, 120, 0.6), punkt('b2', 'continue', 8, 6, 24, 122, 0.6)],
      wznowienie: [punkt('d1', 'start', 6, 0, 20, 114, 0.5), punkt('d2', 'end', 7, 0, 22, 119, 0.6), punkt('d3', 'start', 8, 0, 24, 124, 0.7)],
      bezWl2: [punkt('f1', 'continue', 6, 0, 20, 114, 0.5), punkt('f2', 'end', 7, 0, 22, 119, 0.6),
        punkt('f3', 'continue', 8, 0, 24, 124, 0.7), punkt('f4', 'continue', 9, 0, 27, 130, 0.8)],
      wlPotemBez: [punkt('g1', 'start', 6, 0, 20, 114, 0.5), punkt('g2', 'end', 7, 0, 22, 119, 0.6), punkt('g3', 'continue', 8, 0, 24, 124, 0.7)],
      bezZakonczony: [punkt('h1', 'continue', 6, 0, 20, 114, 0.5), punkt('h2', 'end', 7, 0, 22, 119, 0.6)],
    };
    const zWieku = { kurs: 0, poZakonczeniu: 0 };
    for (const [nazwa, L] of Object.entries(listy)) {
      const rw = M.rodzajeWsteczne(L);
      for (let m = 48; m <= 132; m += 1) {
        const r = M.rodzajeKroku1(L, m).domyslny, gdzie = miejsce(L, m);
        const zDecyzji = (r === 'continue' && gdzie === 'kurs') || (r === 'start' && gdzie === 'poZakonczeniu');
        const oczekiwany = zDecyzji && rw[r].ok ? r : rw.domyslny;
        if (zDecyzji && rw[r].ok && r !== rw.domyslny) zWieku[gdzie] += 1;
        expect(typ(L, zeStartu(String(Math.floor(m / 12)), String(m % 12))), `${nazwa}, wiek ${m} mies.`).toBe(oczekiwany);
        // Rodzaj domyślny okna ze Startu nigdy nie jest Zakończeniem, którego bez pomiaru okno nie proponuje.
        if (rw.domyslny !== 'end') expect(typ(L, zeStartu(String(Math.floor(m / 12)), String(m % 12))), `${nazwa}, ${m}`).not.toBe('end');
      }
    }
    // Przegląd nie jest pusty: oba przypadki 5A13 1 zmieniają rodzaj względem okna bez pomiaru w wielu wiekach.
    expect(zWieku.kurs).toBeGreaterThan(20);
    expect(zWieku.poZakonczeniu).toBeGreaterThan(20);
  });
});

describe('rata 3 — ocenWstecznego (dodanie: sprawdzRodzaj, jeden punkt na miesiąc, przecinek)', () => {
  const R = zamroz(structuredClone(R1));
  const wsteczny = (lata, miesiace, typ = 'continue', wybor = {}, wzrost = '118,9', masa = '20,6', wiekKostny = '') =>
    M.ocenWstecznego(R, M.pomiarZPol(pola(lata, miesiace, wzrost, masa, wiekKostny)), { typ, ...SNP, podawana: '0,5', ...wybor });

  it('W1: K 7;3, „118,9” cm, „20,6” kg, „0,5” mg/d → punkt na końcu listy; lista wejściowa i jej punkty nietknięte', () => {
    const kopia = structuredClone(R);
    const r = wsteczny('7', '3');
    expect(r.ok).toBe(true);
    expect(r.punkt).toMatchObject({ type: 'continue', ageYears: 7, ageMonths: 3, height: 118.9, weight: 20.6, boneAge: null,
      doseAbs: 0.5, dose: 0.5 / 20.6, doseUnit: 'mg/kg/d', drug: 'Omnitrope 10 mg', program: 'SNP', igf1: null, igf1DaysSinceDose: null });
    expect(Object.keys(r.punkt)).toEqual(A.KLUCZE);
    expect(r.lista).toHaveLength(8);
    expect(r.lista[7]).toBe(r.punkt);
    r.lista.slice(0, 7).forEach((p, i) => expect(p).toBe(R[i]));
    expect(R).toEqual(kopia);
  });
  it('przecinek: dawka „0,4” → 0,4 mg/d, „1,2” → 1,2 mg/d; „20,1” kg, „117,5” cm, wiek kostny „8,5”, IGF-1 „245,5”', () => {
    const r = wsteczny('7', '3', 'continue', { podawana: '0,4', igf1: '245,5', dniIgf: '3' }, '117,5', '20,1', '8,5');
    expect(r.punkt).toMatchObject({ doseAbs: 0.4, dose: 0.4 / 20.1, weight: 20.1, height: 117.5, boneAge: 8.5, igf1: 245.5, igf1DaysSinceDose: 3 });
    expect(wsteczny('7', '3', 'continue', { podawana: '1,2' }).punkt.doseAbs).toBe(1.2);
  });
  it('napis niepoprawny blokuje zapis z polem do aria-invalid (KR-11), nie jest obcinany ani pomijany', () => {
    expect(wsteczny('7', '3', 'continue', {}, '1,2,3')).toEqual({ ok: false, kod: 'wartosci', komunikat: WARTOSCI, pola: ['wzrost'] });
    expect(wsteczny('7', '3', 'continue', {}, '118,9', '12 kg')).toEqual({ ok: false, kod: 'wartosci', komunikat: WARTOSCI, pola: ['masa'] });
    expect(wsteczny('7', '3', 'continue', { podawana: '1,2,3' })).toEqual({ ok: false, kod: 'wartosci', komunikat: WARTOSCI, pola: ['podawana'] });
    expect(wsteczny('7', '3', 'continue', { igf1: '3l0' })).toEqual({ ok: false, kod: 'wartosci', komunikat: WARTOSCI, pola: ['igf1'] });
    expect(wsteczny('7', '3', 'continue', { dniIgf: 'x' })).toEqual({ ok: false, kod: 'wartosci', komunikat: WARTOSCI, pola: ['dniIgf'] });
    expect(wsteczny('7', '3', 'continue', {}, '118,9', '20,6', '8.5.1')).toMatchObject({ ok: false, pola: ['wiekKostny'] });
  });
  it('pomiar niekompletny i pusta dawka — „wartosci” z polami', () => {
    expect(wsteczny('7', '3', 'continue', {}, '')).toEqual({ ok: false, kod: 'wartosci', komunikat: WARTOSCI, pola: ['wzrost'] });
    expect(wsteczny('0', '0')).toMatchObject({ ok: false, kod: 'wartosci', pola: ['lata'] });
    expect(wsteczny('7', '3', 'continue', { podawana: '' })).toEqual({ ok: false, kod: 'wartosci', komunikat: WARTOSCI, pola: ['podawana'] });
    expect(wsteczny('7', '3', 'continue', { podawana: '0' })).toMatchObject({ ok: false, kod: 'wartosci', pola: ['podawana'] });
    // Sam rodzaj poza listą (dawny punkt bez rodzaju) — własny tekst; z innym złym polem — „wartosci” z wszystkimi polami.
    expect(wsteczny('7', '3', '')).toEqual({ ok: false, kod: 'rodzaj-pusty', komunikat: 'Wybierz rodzaj punktu.', pola: ['typ'] });
    expect(wsteczny('7', '3', '', {}, '')).toEqual({ ok: false, kod: 'wartosci', komunikat: WARTOSCI, pola: ['wzrost', 'typ'] });
  });
  it('jedno kliknięcie pokazuje wszystkie złe pola naraz (KR-11), w kolejności pól okna — nie po jednym na kliknięcie', () => {
    expect(wsteczny('9', '0', 'continue', { podawana: '' }, '', '12 kg'))
      .toEqual({ ok: false, kod: 'wartosci', komunikat: WARTOSCI, pola: ['wzrost', 'masa', 'podawana'] });
    expect(wsteczny('', '-1', 'continue', { podawana: 'x', igf1: '3l0', dniIgf: 'y' }, '0', '20,6', '8.5.1'))
      .toEqual({ ok: false, kod: 'wartosci', komunikat: WARTOSCI, pola: ['lata', 'miesiace', 'wzrost', 'wiekKostny', 'podawana', 'igf1', 'dniIgf'] });
    // Złe pola mają pierwszeństwo przed regułami (zajęty miesiąc 7;0, rodzaj).
    expect(wsteczny('7', '0', 'start', { podawana: '' })).toEqual({ ok: false, kod: 'wartosci', komunikat: WARTOSCI, pola: ['podawana'] });
  });
  it('jeden punkt na miesiąc wieku (decyzja 4): 7;0 z danych R9/R12 (W2) i „6 l. 12 mies.” — odmowa przed regułą rodzaju', () => {
    const W2 = { ok: false, kod: 'zajety-miesiac', komunikat: ZAJETY_WIEK('7 l. 0 mies.'), pola: ['lata', 'miesiace'] };
    expect(wsteczny('7', '0', 'continue', {}, '117,0', '20,1')).toEqual(W2);
    expect(wsteczny('7', '0', 'start', {}, '117,0', '20,1')).toEqual(W2);
    expect(wsteczny('6', '12')).toEqual(W2);
  });
  // ZM 2 i WK6 w. 2 (decyzje właściciela 2026-12-11, makieta WK2–WK6): Włączenie w wieku, w którym jest już jedyna
  // Kontynuacja — odmowa podpowiada „Edytuj › Rodzaj punktu”, ale tylko gdy ta zmiana w „Edytuj” przejdzie (te same reguły
  // co ocenEdycji) i gdy wiadomo, z której wizyty jest Kontynuacja. W każdym innym przypadku tekst ogólny z wiekiem.
  describe('ZM 2: Włączenie w wieku jedynej Kontynuacji — odmowa z podpowiedzią „Edytuj › Rodzaj punktu”', () => {
    const pk = (id, type, y, m, wt, h, mg) => punkt(id, type, y, m, wt, h, mg);
    const L1 = zamroz([pk('zm-k1', 'continue', 13, 5, 47.6, 160.4, 1.4)]);
    const L2 = zamroz([pk('zm-w0', 'start', 10, 0, 30, 140, 1.0), pk('zm-k1', 'continue', 13, 5, 47.6, 160.4, 1.4)]);
    const L3 = zamroz([pk('zm-k0', 'continue', 12, 11, 45, 157, 1.3), pk('zm-k1', 'continue', 13, 5, 47.6, 160.4, 1.4)]);
    const pm = (y, m, h = '160,4', wt = '47,6') => M.pomiarZPol(pola(y, m, h, wt));
    const wst = (L, typ, wczesniejsze, y = '13', m = '5') => M.ocenWstecznego(L, pm(y, m), { typ, ...SNP, podawana: '1,4' }, undefined, wczesniejsze);
    const odm = (komunikat) => ({ ok: false, kod: 'zajety-miesiac', komunikat, pola: ['lata', 'miesiace'] });
    const PODP = (wiek, skad) => `W wieku ${wiek} pacjent ma już Kontynuację ${skad}. Jeśli leczenie włączono w tym wieku, zmień ją na Włączenie: Edytuj › Rodzaj punktu.`;
    const edytujNaW = (L, id, y, m, h, wt) => M.ocenEdycji(L, id, M.odciskPunktu(L.find(p => p.id === id)), pm(y, m, h, wt),
      { typ: 'start', ...SNP, podawana: '1,4' });

    it('Kontynuacja dodana w tej wizycie / z wcześniejszej wizyty — dwie wersje podpowiedzi; „Edytuj” na Włączenie przechodzi', () => {
      expect(wst(L1, 'start', [])).toEqual(odm(PODP('13 l. 5 mies.', 'z tej wizyty')));
      expect(wst(L1, 'start', ['zm-k1'])).toEqual(odm(PODP('13 l. 5 mies.', 'z wcześniejszej wizyty')));
      expect(edytujNaW(L1, 'zm-k1', '13', '5', '160,4', '47,6')).toMatchObject({ ok: true, punkt: { id: 'zm-k1', type: 'start' } });
      // Kurs bez Włączenia z dwiema Kontynuacjami: podpowiedź przy każdej z nich (Edytuj na Włączenie przechodzi).
      expect(wst(L3, 'start', ['zm-k0'])).toEqual(odm(PODP('13 l. 5 mies.', 'z tej wizyty')));
      expect(edytujNaW(L3, 'zm-k1', '13', '5', '160,4', '47,6')).toMatchObject({ ok: true });
      expect(M.ocenWstecznego(L3, pm('12', '11', '157', '45'), { typ: 'start', ...SNP, podawana: '1,4' }, undefined, ['zm-k0', 'zm-k1']))
        .toEqual(odm(PODP('12 l. 11 mies.', 'z wcześniejszej wizyty')));
      // Inny pomiar w oknie niż Kontynuacja — ta sama odmowa (najpierw wiek, potem pomiar).
      expect(M.ocenWstecznego(L1, pm('13', '5', '161,0', '47,6'), { typ: 'start', ...SNP, podawana: '1,4' }, undefined, []))
        .toEqual(odm(PODP('13 l. 5 mies.', 'z tej wizyty')));
    });
    it('kurs ma już Włączenie — „Edytuj” na Włączenie odmawia, więc tekst ogólny z wiekiem', () => {
      expect(edytujNaW(L2, 'zm-k1', '13', '5', '160,4', '47,6')).toMatchObject({ ok: false, kod: 'drugie-wlaczenie' });
      expect(wst(L2, 'start', [])).toEqual(odm(ZAJETY_WIEK('13 l. 5 mies.')));
      expect(wst(L2, 'start', ['zm-w0', 'zm-k1'])).toEqual(odm(ZAJETY_WIEK('13 l. 5 mies.')));
    });
    it('rodzaj inny niż Włączenie albo nieznane wcześniejsze punkty (historia wizyt niewczytana) — tekst ogólny z wiekiem', () => {
      expect(wst(L1, 'continue', [])).toEqual(odm(ZAJETY_WIEK('13 l. 5 mies.')));
      expect(wst(L1, 'end', [])).toEqual(odm(ZAJETY_WIEK('13 l. 5 mies.')));
      expect(wst(L1, 'start', undefined)).toEqual(odm(ZAJETY_WIEK('13 l. 5 mies.')));
      expect(wst(L1, 'start', null)).toEqual(odm(ZAJETY_WIEK('13 l. 5 mies.')));
    });
    it('zajęty wiek zajmuje Włączenie albo Zakończenie (nie Kontynuacja) — tekst ogólny z wiekiem', () => {
      const LW = zamroz([pk('zm-w1', 'start', 13, 5, 47.6, 160.4, 1.4)]);
      expect(wst(LW, 'start', [])).toEqual(odm(ZAJETY_WIEK('13 l. 5 mies.')));
      const LZ = zamroz([pk('zm-w2', 'start', 10, 0, 30, 140, 1.0), pk('zm-z1', 'end', 13, 5, 47.6, 160.4, 1.4)]);
      expect(wst(LZ, 'start', [])).toEqual(odm(ZAJETY_WIEK('13 l. 5 mies.')));
    });
  });
  it('rodzaj według wieku punktu (W3–W8): reguła kursów VildaGhPunkty dosłownie', () => {
    expect(wsteczny('6', '6', 'start')).toEqual({ ok: false, kod: 'rodzaj', komunikat: A.KOMUNIKATY.drugieWlaczenie, pola: ['typ'] });
    expect(wsteczny('6', '6').ok).toBe(true);
    expect(wsteczny('8', '1', 'end')).toMatchObject({ ok: false, komunikat: A.KOMUNIKATY.zakonczenieNieOstatnie });
    expect(wsteczny('10', '0', 'end').ok).toBe(true);
    const Z3 = zamroz(structuredClone(ZAMKNIETY));
    const pm = M.pomiarZPol(pola('10', '0', '133', '28'));
    expect(M.ocenWstecznego(Z3, pm, { typ: 'continue', ...SNP, podawana: '0,8' })).toMatchObject({ ok: false, komunikat: A.KOMUNIKATY.kontynuacjaPoZakonczeniu });
    expect(M.ocenWstecznego(Z3, pm, { typ: 'start', ...SNP, podawana: '0,8' }).ok).toBe(true);
  });
  it('W7c, W8, W13 (reguly-r3 §8): wizyta pominięta w kursie zamkniętym, przerwa po Zakończeniu, Increlex na podanie', () => {
    const Z3 = zamroz(structuredClone(ZAMKNIETY));
    // W7c: Z3, K 8;6 — przyjęty (wizyta przed Zakończeniem 9;0 w kursie zamkniętym).
    const w7c = M.ocenWstecznego(Z3, M.pomiarZPol(pola('8', '6', '122', '24')), { typ: 'continue', ...SNP, podawana: '0,6' });
    expect(w7c).toMatchObject({ ok: true, punkt: { type: 'continue', ageYears: 8, ageMonths: 6, height: 122, weight: 24 } });
    expect(w7c.lista).toHaveLength(4);
    // W8: G, K 9;6 — przerwa po Zakończeniu 9;0, przed Włączeniem 10;0: odmowa reguły kursów dosłownie.
    expect(M.ocenWstecznego(G, M.pomiarZPol(pola('9', '6', '126', '26')), { typ: 'continue', ...SNP, podawana: '0,7' })).toEqual({ ok: false,
      kod: 'rodzaj', komunikat: 'Po „Zakończeniu leczenia” dodaj najpierw „Włączenie leczenia” (wznowienie leczenia).', pola: ['typ'] });
    // W13: Increlex 40 mg (program IGF-1), 0,8 mg na podanie, 20 kg → doseAbs 1,6 mg/d, dose 0,08 mg/kg/d (VildaGhPunkty × 2).
    const IGF = zamroz([punkt('i-w7', 'start', 7, 0, 20.1, 117, 1.6, { drug: 'Increlex 40 mg', program: 'IGF-1' })]);
    const w13 = M.ocenWstecznego(IGF, M.pomiarZPol(pola('7', '6', '119', '20')),
      { typ: 'continue', program: 'IGF-1', preparat: 'Increlex 40 mg', podawana: '0,8' });
    expect(w13.punkt).toMatchObject({ drug: 'Increlex 40 mg', program: 'IGF-1', doseUnit: 'mg/kg/d', doseAbs: 1.6, weight: 20 });
    expect(w13.punkt.dose).toBeCloseTo(0.08, 12);
  });
  it('W12: Ngenla 24 mg/tydz z IGF-1 bez dni od dawki — mg/kg/tydz, doseAbs 24/7, dni 4 (VildaGhPunkty)', () => {
    const r = wsteczny('7', '3', 'continue', { preparat: 'Ngenla 24 mg', podawana: '24', igf1: '310', dniIgf: '' });
    expect(r.punkt).toMatchObject({ doseUnit: 'mg/kg/tydz', doseAbs: 24 / 7, igf1: 310, igf1DaysSinceDose: 4 });
  });
  it('program albo preparat pusty — „Wybierz program i preparat.” (nie tekst karty DocPro); uszkodzone wpisy — odmowa stanu 2', () => {
    expect(wsteczny('7', '3', 'continue', { program: '' })).toEqual({ ok: false, kod: 'program', komunikat: 'Wybierz program i preparat.',
      pola: ['program', 'preparat'] });
    const u = M.ocenWstecznego([...R1, null], M.pomiarZPol(pola('7', '3', '118,9', '20,6')), { typ: 'continue', ...SNP, podawana: '0,5' });
    expect(u).toEqual({ ok: false, kod: 'uszkodzone', komunikat: NAPRAWA_W(1), pola: [] });
  });
  it('pomiar podany surowo (bez pomiarZPol) normalizuje się tak samo', () => {
    const r = M.ocenWstecznego(R, { surowe: pola('7', '3', '118,9', '20,6') }, { typ: 'continue', ...SNP, podawana: '0,5' });
    expect(r.punkt).toMatchObject({ height: 118.9, weight: 20.6 });
  });
});

describe('rata 3 — domyslneEdycji (R10, RW-11, RW-12, T19) i programEdycji (P-GH-PROGRAM-EDYCJA)', () => {
  it('E1: wartości punktu R10 — 9, 9, „129,0”, „26,4”, „8,5”, Kontynuacja, SNP, Omnitrope 10 mg, 0,8', () => {
    expect(L10[6]).toEqual(R10);
    expect(M.domyslneEdycji(L10[6], L10)).toEqual({ lata: '9', miesiace: '9', wzrost: '129,0', masa: '26,4', wiekKostny: '8,5',
      typ: 'continue', program: 'SNP', preparat: 'Omnitrope 10 mg', dodatkowyProgram: null, dodatkowyPreparat: null, podawana: 0.8,
      powodPustej: null, igf1: '', dniIgf: '', igfRozwiniety: false });
  });
  it('wiek z miesiącami ≥ 12 (dane dawne) — normalizowany; IGF-1 z wynikiem — sekcja rozwinięta (RW-11)', () => {
    const p = { ...R1[6], ageYears: 8, ageMonths: 21, igf1: 245.5, igf1DaysSinceDose: 3 };
    expect(M.domyslneEdycji(p, [p])).toMatchObject({ lata: '9', miesiace: '9', igf1: '245,5', dniIgf: '3', igfRozwiniety: true });
  });
  it('E10: punkt IGF-1 bez preparatu — preparat programu, dawka pusta z powodem T19 (podawanaZPunktu → null)', () => {
    const L = [punkt('i-w', 'start', 8, 0, 25, 126, 1.6, { drug: 'Increlex 40 mg', program: 'IGF-1' }),
      punkt('i-k', 'continue', 9, 0, 27, 130, 1.6, { drug: null, program: 'IGF-1' })];
    expect(M.domyslneEdycji(L[1], L)).toMatchObject({ program: 'IGF-1', preparat: 'Increlex 40 mg', podawana: null,
      powodPustej: 'Wpisz dawkę podawaną. Ten punkt ma inny albo nieznany schemat dawki niż wybrany preparat, więc jej nie przenosimy.',
      dodatkowyPreparat: null });
  });
  it('RW-12: program i preparat spoza danych — wartość zapisana jako dodatkowa opcja „(zapisany w punkcie)”', () => {
    const p = punkt('x', 'continue', 9, 0, 27, 130, 0.8, { drug: 'Nieznany 1 mg', program: 'XYZ' });
    expect(M.domyslneEdycji(p, [p])).toMatchObject({ program: 'XYZ', preparat: 'Nieznany 1 mg', podawana: null,
      dodatkowyProgram: { wartosc: 'XYZ', etykieta: 'XYZ (zapisany w punkcie)' },
      dodatkowyPreparat: { wartosc: 'Nieznany 1 mg', etykieta: 'Nieznany 1 mg (zapisany w punkcie)' } });
    // Punkt niespójny z danych (Genotropin z programem IGF-1): program punktu (bez cichej poprawki), preparat jako opcja dodatkowa.
    const s1 = punkt('s1', 'continue', 9, 0, 27, 130, 0.8, { drug: 'Genotropin 12 mg', program: 'IGF-1' });
    expect(M.domyslneEdycji(s1, [s1])).toMatchObject({ program: 'IGF-1', preparat: 'Genotropin 12 mg', dodatkowyProgram: null,
      dodatkowyPreparat: { wartosc: 'Genotropin 12 mg', etykieta: 'Genotropin 12 mg (zapisany w punkcie)' } });
  });
  it('Ngenla (dawka tygodniowa) — dawka w mg/tydzień z punktu', () => {
    const p = punkt('n', 'continue', 10, 0, 28, 133, 24 / 7, { drug: 'Ngenla 24 mg', doseUnit: 'mg/kg/tydz', dose: 24 / 28 });
    expect(M.domyslneEdycji(p, [p])).toMatchObject({ preparat: 'Ngenla 24 mg', podawana: 24, powodPustej: null });
  });
  it('programEdycji: pkt 1 (program punktu), pkt 2 (program bieżący kursu z chwili punktu i z preparatu okna), pkt 3 (zapas)', () => {
    const INC = 'Increlex 40 mg', GEN = 'Genotropin 12 mg';
    const W = punkt('w', 'start', 7, 0, 21, 117, 1.6, { drug: INC, program: 'IGF-1' });
    const K1 = punkt('k1', 'continue', 7, 6, 22, 119, 0.6, { drug: GEN, program: 'SNP' });
    const K2 = punkt('k2', 'continue', 8, 0, 23, 120, 0.6, { drug: GEN, program: null });
    expect(M.programEdycji([W, K1, K2], K1, GEN)).toBe('SNP');
    expect(M.programEdycji([W, K1, K2], K2, GEN)).toBe('SNP');
    expect(M.programEdycji([W, K1, K2], K2, INC)).toBe('IGF-1');
    const K1bez = { ...K1, program: null };
    expect(M.programEdycji([W, K1bez], K1bez, GEN)).toBe('IGF-1');
    // Punktu nie ma na liście — program poza edycją (bieżący kursu).
    expect(M.programEdycji([W, K1], { id: 'brak' }, GEN)).toBe('SNP');
  });
  it('programEdycji i domyslneEdycji: obiekt spoza podanej listy o identycznym id nie dostaje programu punktu listy (program poza edycją, bez łączenia pól dwóch obiektów)', () => {
    const INC = 'Increlex 40 mg', GEN = 'Genotropin 12 mg';
    const W = punkt('w', 'start', 7, 0, 21, 117, 1.6, { drug: INC, program: 'IGF-1' });
    const K1 = punkt('k1', 'continue', 7, 6, 22, 119, 0.6, { drug: GEN, program: 'PWS' });
    const K2 = punkt('k2', 'continue', 8, 0, 23, 120, 0.6, { drug: GEN, program: 'SNP' });
    const L = zamroz([W, K1, K2]);
    // Ten sam obiekt na liście — jego program (pkt 1).
    expect(M.programEdycji(L, K1, GEN)).toBe('PWS');
    expect(M.domyslneEdycji(K1, L)).toMatchObject({ program: 'PWS', preparat: GEN, wzrost: '119,0' });
    // Inny obiekt o tym samym id (bez programu, z programem, sam id) — program poza edycją (ostatni punkt kursu: SNP),
    // nie program punktu listy „k1”.
    for (const obcy of [{ ...K1, program: null }, { ...K1 }, { ...K1, program: 'IGF-1' }, { id: 'k1' }, { id: 'k1', program: null }]) {
      expect(L.includes(obcy)).toBe(false);
      expect(M.programEdycji(L, obcy, GEN), JSON.stringify(obcy)).toBe('SNP');
    }
    // domyslneEdycji z obiektem spoza listy: pola z tego obiektu, program poza edycją.
    expect(M.domyslneEdycji({ ...K1, program: null, height: 119.4 }, L)).toMatchObject({ program: 'SNP', preparat: GEN, wzrost: '119,4',
      lata: '7', miesiace: '6' });
    // Punkt bez programu na liście (pkt 2) i jego kopia spoza listy: kopia nie dostaje programu z kursu punktu listy.
    const K1b = { ...K1, program: null }, L2 = zamroz([W, K1b, K2]);
    expect(M.programEdycji(L2, K1b, INC)).toBe('IGF-1');
    expect(M.programEdycji(L2, { ...K1b }, INC)).toBe('SNP');
  });
});

describe('rata 3 — domyslneEdycji: napisy w zapisanym punkcie (stare albo importowane dane) bez cichej utraty', () => {
  it('„8,5”, „245,5”, „3”, „121,5”, „23.0” — w polach jako liczby z przecinkiem; bez zmian bez zapisu; zmiana innego pola zapisuje je jako liczby', () => {
    const p = { ...punkt('k2', 'continue', 8, 0, 23, 121, 0.6), boneAge: '8,5', igf1: '245,5', igf1DaysSinceDose: '3', height: '121,5', weight: '23.0' };
    const L = zamroz([p]);
    expect(M.domyslneEdycji(p, L)).toMatchObject({ wiekKostny: '8,5', igf1: '245,5', dniIgf: '3', wzrost: '121,5', masa: '23,0', igfRozwiniety: true });
    expect(edycja(L, 'k2')).toMatchObject({ ok: true, bezZmian: true });
    expect(edycja(L, 'k2', { wzrost: '122' }).punkt).toMatchObject({ height: 122, weight: 23, boneAge: 8.5, igf1: 245.5, igf1DaysSinceDose: 3 });
  });
  it('napis nieczytelny w punkcie zostaje w polu dosłownie: bez zmian — bez zapisu; zmiana innego pola — odmowa z tym polem, nie cichy null', () => {
    const q = { ...punkt('k3', 'continue', 8, 0, 23, 121, 0.6), boneAge: '8 lat', igf1: '0x14' };
    const L = zamroz([q]);
    expect(M.domyslneEdycji(q, L)).toMatchObject({ wiekKostny: '8 lat', igf1: '0x14', igfRozwiniety: true });
    expect(edycja(L, 'k3')).toMatchObject({ ok: true, bezZmian: true });
    expect(edycja(L, 'k3', { wzrost: '122' })).toEqual({ ok: false, kod: 'wartosci', komunikat: WARTOSCI, pola: ['wiekKostny', 'igf1'] });
    expect(edycja(L, 'k3', { wzrost: '122', wiekKostny: '8' }, { igf1: '' }).punkt).toMatchObject({ height: 122, boneAge: 8, igf1: null });
  });
});

describe('rata 3 — programEdycji i program okna wstecznego: test różnicowy z prawdziwym monitorem DocPro (KR-4, KR-18b)', () => {
  const INC = 'Increlex 40 mg', GEN = 'Genotropin 12 mg';
  const Pm = (id, type, lata, mies, drug, program, extra = {}) => ({ id, type, ageYears: lata, ageMonths: mies,
    weight: 18 + 2 * (lata - 7), height: 110 + 5 * (lata - 7), boneAge: null, dose: drug === INC ? 0.08 : 0.033, doseUnit: 'mg/kg/d',
    drug, program, igf1: null, igf1Unit: 'ng/mL', igf1DaysSinceDose: null, doseAbs: (drug === INC ? 0.08 : 0.033) * (18 + 2 * (lata - 7)), ...extra });
  const bez = (p, ...klucze) => { const k = { ...p }; klucze.forEach((x) => { k[x] = null; }); return k; };
  const I_DO_G = [Pm('ig-w', 'start', 7, 0, INC, 'IGF-1'), Pm('ig-k1', 'continue', 7, 6, GEN, 'SNP'), Pm('ig-k2', 'continue', 8, 0, GEN, 'SNP')];
  const LISTY = {
    'I→G': I_DO_G,
    'I→G, Kontynuacje z programem IGF-1 (S1)': [I_DO_G[0], { ...I_DO_G[1], program: 'IGF-1' }, { ...I_DO_G[2], program: 'IGF-1' }],
    'I→G, ostatnia K bez programu': [I_DO_G[0], I_DO_G[1], bez(I_DO_G[2], 'program')],
    'I→G, K bez programu przed K z programem': [I_DO_G[0], bez(I_DO_G[1], 'program'), I_DO_G[2]],
    'I→G, K bez leku i programu': [...I_DO_G, bez(Pm('ig-k3', 'continue', 8, 6, GEN, 'SNP'), 'drug', 'program')],
    'wznowienie': [Pm('r-w1', 'start', 7, 0, INC, 'IGF-1'), Pm('r-z1', 'end', 8, 0, INC, 'IGF-1'), Pm('r-w2', 'start', 9, 0, GEN, 'SNP'),
      Pm('r-k2', 'continue', 10, 0, GEN, 'SNP')],
    'wznowienie z I→G w kursie 2': [Pm('q-w1', 'start', 7, 0, GEN, 'SNP'), bez(Pm('q-z1', 'end', 8, 0, GEN, 'SNP'), 'program'),
      Pm('q-w2', 'start', 9, 0, INC, 'IGF-1'), Pm('q-k1', 'continue', 9, 6, GEN, 'SNP'), bez(Pm('q-k2', 'continue', 10, 0, GEN, 'SNP'), 'program')],
    'G→I, K bez leku i programu': [Pm('gb-w', 'start', 7, 0, GEN, 'SNP'), Pm('gb-k1', 'continue', 7, 6, INC, 'IGF-1'),
      bez(Pm('gb-k2', 'continue', 8, 0, GEN, 'SNP'), 'drug', 'program')],
    'W2: kurs 2 bez Włączenia, pierwszy punkt bez programu': [Pm('w2-w1', 'start', 7, 0, INC, 'IGF-1'), Pm('w2-z1', 'end', 8, 0, INC, 'IGF-1'),
      bez(Pm('w2-k1', 'continue', 9, 0, GEN, 'SNP'), 'program'), Pm('w2-k2', 'continue', 9, 6, GEN, 'SNP')],
    'PWS, K bez programu': [Pm('p-w', 'start', 7, 0, GEN, 'PWS'), bez(Pm('p-k', 'continue', 7, 6, GEN, 'PWS'), 'program')],
    'kurs jednym programem (R1)': R1,
    'kurs zamknięty (ZT w Zakończeniu)': ZAMKNIETY,
  };
  it('programEdycji = pole „Program terapeutyczny” monitora przy edycji każdego punktu i przy każdym preparacie formularza edycji punktu bez programu', () => {
    let porownania = 0;
    for (const [nazwa, L] of Object.entries(LISTY)) {
      for (const p of L) {
        const a = utworzAtrapeMonitoraGh({ punkty: structuredClone(L) });
        a.edytuj(p.id);
        expect(a.stan().edycjaWidoczna, `${nazwa} ${p.id}`).toBe(true);
        expect(M.programEdycji(L, p, a.pole('ghEditDrug').value), `${nazwa} ${p.id}`).toBe(a.pole('therProg').value);
        porownania += 1;
        if (p.program) continue;
        for (const lek of a.pole('ghEditDrug').options.map((o) => o.value)) {
          a.ustaw('ghEditDrug', lek);
          expect(M.programEdycji(L, p, lek), `${nazwa} ${p.id} ${lek}`).toBe(a.pole('therProg').value);
          porownania += 1;
        }
      }
    }
    expect(porownania).toBeGreaterThan(60);
  });
  it('punkt bez leku i bez programu: Karta bierze program z reguły (lek pusty) i pierwszy preparat programu; DocPro — pierwszy preparat całej listy i program z niego (świadoma różnica wartości początkowej: lista preparatów Karty zależy od programu)', () => {
    const L = LISTY['G→I, K bez leku i programu'], p = L[2];
    expect(M.domyslneEdycji(p, L)).toMatchObject({ program: 'IGF-1', preparat: INC, podawana: null, dodatkowyPreparat: null });
    const a = utworzAtrapeMonitoraGh({ punkty: structuredClone(L) });
    a.edytuj(p.id);
    expect([a.pole('ghEditDrug').value, a.pole('therProg').value]).toEqual(['Omnitrope 5 mg', 'SNP']);
    // Ten sam preparat — ten sam program (reguła 1:1).
    expect(M.programEdycji(L, p, 'Omnitrope 5 mg')).toBe('SNP');
  });
  it('domyslneWstecznego.program = pole „Program terapeutyczny” monitora poza edycją (formularz wstecznego punktu je kopiuje)', () => {
    for (const [nazwa, L] of Object.entries(LISTY)) {
      const a = utworzAtrapeMonitoraGh({ punkty: structuredClone(L) });
      a.win.refreshGHTherapyMonitor();
      expect(M.domyslneWstecznego(L).program, nazwa).toBe(a.pole('therProg').value);
    }
  });
});

describe('rata 3 — ocenEdycji (reguła zmiany 2026-12-02, sekcja 5.3)', () => {
  it('RW-13: pola bez zmian (także wpisane inaczej: „129”, „26.40”, „8 l. 21 mies.”) — bez zapisu; lista wejściowa ta sama', () => {
    expect(edycja(L10, 'r1-7')).toEqual({ ok: true, bezZmian: true, punkt: L10[6], lista: L10 });
    expect(edycja(L10, 'r1-7', { wzrost: '129', masa: '26.40', lata: '8', miesiace: '21' })).toMatchObject({ ok: true, bezZmian: true });
  });
  it('RW-13: dawka zapisana z wieloma miejscami — bez zmian nie zapisuje (bez dryfu); poprawka wzrostu zapisuje dawkę pola (dryf jak DocPro)', () => {
    const p = punkt('d', 'continue', 9, 0, 27, 130, 0.8333333);
    expect(M.domyslneEdycji(p, [p]).podawana).toBe(0.833);
    expect(edycja([p], 'd')).toMatchObject({ ok: true, bezZmian: true });
    expect(edycja([p], 'd', { wzrost: '130,2' }).punkt).toMatchObject({ height: 130.2, doseAbs: 0.833 });
  });
  it('E2: wzrost „129,4” — ten sam id i pozycja, obce pola zostają, lista i punkt wejścia nietknięte', () => {
    const L = zamroz(structuredClone([...L10.slice(0, 6), { ...R10, obce: 'fikc' }]));
    const kopia = structuredClone(L);
    const r = edycja(L, 'r1-7', { wzrost: '129,4' });
    expect(r).toMatchObject({ ok: true, bezZmian: false });
    expect(r.punkt).toEqual({ ...L[6], height: 129.4, dose: 0.8 / 26.4, doseAbs: 0.8 });
    expect(Object.keys(r.punkt)).toEqual(Object.keys(L[6]));
    expect(r.lista).toHaveLength(7);
    expect(r.lista[6]).toBe(r.punkt);
    r.lista.slice(0, 6).forEach((p, i) => expect(p).toBe(L[i]));
    expect(L).toEqual(kopia);
  });
  it('E3–E5: zmiana wieku na zajęty miesiąc — odmowa; na wolny — zgoda; „8 l. 21 mies.” = 9;9 — bez sprawdzania miesiąca', () => {
    expect(edycja(L10, 'r1-7', { lata: '9', miesiace: '3' })).toEqual({ ok: false, kod: 'zajety-miesiac', komunikat: ZAJETY_WIEK('9 l. 3 mies.'), pola: ['lata', 'miesiace'] });
    expect(edycja(L10, 'r1-7', { lata: '9', miesiace: '8' }).punkt).toMatchObject({ ageYears: 9, ageMonths: 8 });
    expect(edycja(L10, 'r1-7', { lata: '8', miesiace: '21', wzrost: '129,2' }).punkt).toMatchObject({ ageYears: 9, ageMonths: 9, height: 129.2 });
  });
  it('E14: dawny dubel miesiąca z DocPro — poprawka wartości bez zmiany wieku przechodzi', () => {
    const L = zamroz([...structuredClone(R1), punkt('dub', 'continue', 9, 9, 26.5, 129.2, 0.8)]);
    expect(edycja(L, 'dub', { wzrost: '129,3' })).toMatchObject({ ok: true, punkt: { id: 'dub', height: 129.3 } });
  });
  it('E6–E9: reguła zmiany listy — teksty VildaGhPunkty dosłownie', () => {
    // L 8 (decyzja właściciela 2026-12-12, zmienia L 6): Włączenie na Kontynuację w kursie z innymi punktami — przyjęte, kurs
    // zostaje bez Włączenia (dopisuje się je wstecz); przy DECYZJE.wlaczenieNaKontynuacje = false — odmowa jak dotąd.
    expect(edycja(L10, 'r1-1', {}, { typ: 'continue' })).toMatchObject({ ok: true, naKontynuacje: true, punkt: { id: 'r1-1', type: 'continue' } });
    const M_L6 = modelZDecyzja('wlaczenieNaKontynuacje', false), d1 = M_L6.domyslneEdycji(L10[0], L10);
    expect(M_L6.ocenEdycji(L10, 'r1-1', M_L6.odciskPunktu(L10[0]), M_L6.pomiarZPol(d1), { ...d1, typ: 'continue' }))
      .toEqual({ ok: false, kod: 'kurs-bez-wlaczenia', komunikat: A.KOMUNIKATY.kursBezWlaczenia, pola: [] });
    expect(edycja(L10, 'r1-1', { lata: '9', miesiace: '6' })).toMatchObject({ ok: true, punkt: { id: 'r1-1', type: 'start', ageYears: 9, ageMonths: 6 } });
    expect(edycja(G, 'g-z9', {}, { typ: 'continue' })).toEqual({ ok: false, kod: 'kursy-sprzeczne', pola: [],
      komunikat: 'Nie zapisano: kursy leczenia stałyby się sprzeczne. Punkt „Włączenie leczenia” (7 l. 0 mies.): ' + A.KOMUNIKATY.drugieWlaczenie });
    expect(edycja(G, 'g-k11', {}, { typ: 'end' })).toMatchObject({ ok: true, punkt: { id: 'g-k11', type: 'end' } });
    // Reguła rodzaju edytowanego punktu (sprawdzRodzaj z pomin) idzie przed regułą zmiany.
    expect(edycja(L10, 'r1-7', {}, { typ: 'start' })).toMatchObject({ ok: false, kod: 'drugie-wlaczenie', komunikat: A.KOMUNIKATY.drugieWlaczenie, pola: ['typ'] });
  });
  it('E13, E16: powtórzone id, punkt zmieniony od otwarcia okna (T17), punktu brak', () => {
    const dup = [...R1, { ...R1[6], height: 130 }];
    const p = R1[6], d = M.domyslneEdycji(p, R1);
    expect(M.ocenEdycji(dup, 'r1-7', M.odciskPunktu(p), M.pomiarZPol(d), d)).toEqual({ ok: false, kod: 'powtorzone-id', komunikat: A.KOMUNIKATY.powtorzoneId, pola: [] });
    expect(edycja(L10, 'r1-7', { wzrost: '129,4' }, {}, M.odciskPunktu({ ...R10, weight: 26.5 })))
      .toEqual({ ok: false, kod: 'punkt-zmieniony', komunikat: 'Nie zapisano: ten punkt zmienił się od otwarcia okna. Zamknij okno i otwórz edycję ponownie.', pola: [] });
    expect(M.ocenEdycji(L10, 'brak', '', M.pomiarZPol(d), d)).toEqual({ ok: false, kod: 'brak-punktu', komunikat: A.KOMUNIKATY.brakPunktu, pola: [] });
    // Id liczbowe dopasowane po String (KR-18a).
    const liczbowe = [{ ...R1[0], id: 5 }];
    expect(edycja(liczbowe, '5', { wzrost: '117,4' })).toMatchObject({ ok: true, punkt: { id: 5, height: 117.4 } });
  });
  it('edycja z innym schematem dawki: punkt IGF-1 bez preparatu (T19) — bez zmian nie zapisuje; poprawka wymaga wpisania dawki', () => {
    const L = zamroz([punkt('i-w', 'start', 8, 0, 25, 126, 1.6, { drug: 'Increlex 40 mg', program: 'IGF-1' }),
      punkt('i-k', 'continue', 9, 0, 27, 130, 1.6, { drug: null, program: 'IGF-1' })]);
    expect(edycja(L, 'i-k')).toMatchObject({ ok: true, bezZmian: true });
    expect(edycja(L, 'i-k', { wzrost: '130,5' })).toEqual({ ok: false, kod: 'wartosci', komunikat: WARTOSCI, pola: ['podawana'] });
    expect(edycja(L, 'i-k', { wzrost: '130,5' }, { podawana: '0,8' }).punkt)
      .toMatchObject({ drug: 'Increlex 40 mg', program: 'IGF-1', doseAbs: 1.6, dose: 1.6 / 27, height: 130.5 });
  });
  it('edycja: zmiana preparatu na inny schemat (Omnitrope → Ngenla) — pusta dawka odmawia, wpisana zapisuje w mg/kg/tydz', () => {
    expect(edycja(L10, 'r1-7', {}, { preparat: 'Ngenla 24 mg', podawana: '' })).toMatchObject({ ok: false, kod: 'wartosci', pola: ['podawana'] });
    expect(edycja(L10, 'r1-7', {}, { preparat: 'Ngenla 24 mg', podawana: '24' }).punkt)
      .toMatchObject({ drug: 'Ngenla 24 mg', doseUnit: 'mg/kg/tydz', doseAbs: 24 / 7, program: 'SNP' });
  });
  it('RW-12: punkt z programem i preparatem spoza danych — poprawka wzrostu zachowuje program i preparat', () => {
    const p = punkt('x', 'continue', 9, 0, 27, 130, 0.8, { drug: 'Nieznany 1 mg', program: 'XYZ' });
    const r = edycja(zamroz([p]), 'x', { wzrost: '130,4' }, { podawana: '0,8' });
    expect(r.punkt).toMatchObject({ program: 'XYZ', drug: 'Nieznany 1 mg', height: 130.4, doseAbs: 0.8 });
    expect(edycja([p], 'x', {}, { program: '' })).toMatchObject({ ok: false, kod: 'program', komunikat: 'Wybierz program i preparat.' });
  });
  it('KR-18e: punkt tygodniowy z IGF-1 bez dni — poprawka innego pola zapisuje 4 dni (reguła VildaGhPunkty, znane ograniczenie)', () => {
    const p = punkt('n', 'continue', 10, 0, 28, 133, 24 / 7, { drug: 'Ngenla 24 mg', doseUnit: 'mg/kg/tydz', dose: 24 / 28, igf1: 300 });
    expect(edycja([p], 'n')).toMatchObject({ ok: true, bezZmian: true });
    expect(edycja([p], 'n', { wzrost: '133,2' }).punkt).toMatchObject({ igf1: 300, igf1DaysSinceDose: 4, height: 133.2 });
  });
  it('napisy niepoprawne i uszkodzone wpisy', () => {
    expect(edycja(L10, 'r1-7', { masa: '26,4 kg' })).toEqual({ ok: false, kod: 'wartosci', komunikat: WARTOSCI, pola: ['masa'] });
    expect(edycja(L10, 'r1-7', {}, { igf1: 'brak' })).toEqual({ ok: false, kod: 'wartosci', komunikat: WARTOSCI, pola: ['igf1'] });
    const U = [...R1, 7];
    expect(M.ocenEdycji(U, 'r1-7', M.odciskPunktu(R1[6]), M.pomiarZPol(pola('9', '9', '129', '26,4')), { typ: 'continue', ...SNP, podawana: 0.8 }))
      .toMatchObject({ ok: false, kod: 'uszkodzone' });
  });
});

describe('rata 3 — ocenEdycji: dane dawne i przypadki ALGORITHMS.md', () => {
  it('E12 (reguly-r3 §8): K 65, Z 83, W 96 (mies.) — poprawka wzrostu W 96 przyjęta (odmowa surowa Z 83 ta sama przed i po)', () => {
    const L = zamroz([punkt('e-k65', 'continue', 5, 5, 18, 108, 0.4), punkt('e-z83', 'end', 6, 11, 21, 116, 0.5),
      punkt('e-w96', 'start', 8, 0, 23, 120, 0.6)]);
    const r = edycja(L, 'e-w96', { wzrost: '120,4' });
    expect(r).toMatchObject({ ok: true, bezZmian: false, punkt: { id: 'e-w96', type: 'start', ageYears: 8, ageMonths: 0, height: 120.4 } });
    expect(A.sprawdzZmiane(L, r.lista)).toEqual({ ok: true });
  });
  it('punkt zapisany bez rodzaju W/K/Z (dawne dane): pusty rodzaj okna; bez zmian — bez zapisu; zmiana bez wyboru — „Wybierz rodzaj punktu.”', () => {
    const bez = punkt('x', 'continue', 7, 6, 21, 119, 0.5);
    delete bez.type;
    const L = zamroz([punkt('w', 'start', 7, 0, 20, 117, 0.5), bez]);
    expect(M.domyslneEdycji(L[1], L).typ).toBe('');
    expect(edycja(L, 'x')).toMatchObject({ ok: true, bezZmian: true });
    expect(edycja(L, 'x', { wzrost: '119,5' })).toEqual({ ok: false, kod: 'rodzaj-pusty', komunikat: 'Wybierz rodzaj punktu.', pola: ['typ'] });
    expect(edycja(L, 'x', { wzrost: '119,5' }, { typ: 'continue' }).punkt).toMatchObject({ id: 'x', type: 'continue', height: 119.5 });
    // Z innym złym polem — tekst wartości i wszystkie pola razem z rodzajem.
    expect(edycja(L, 'x', { wzrost: '' })).toEqual({ ok: false, kod: 'wartosci', komunikat: WARTOSCI, pola: ['wzrost', 'typ'] });
    // VildaGhPunkty przyjąłby inny rodzaj (sprawdzRodzaj: zgoda), ale DocPro zapisuje edycję tylko z rodzajem z przycisku W/K/Z.
    expect(A.sprawdzRodzaj(L, undefined, { pomin: 'x', wiekM: 90 })).toEqual({ ok: true });
    expect(T.wybierzRodzaj).toBe('Wybierz rodzaj punktu.');
  });
});

describe('rata 3 — ocenUsuniecia (sekcja 5.4; teksty P-7, P-8; C3)', () => {
  const us = (L, id, opcje) => M.ocenUsuniecia(L, id, M.odciskPunktu(punktyOId(L, id)), opcje);
  const punktyOId = (L, id) => L.find((p) => Object(p) === p && String(p.id) === String(id));
  it('D1: usunięcie Kontynuacji — lista bez punktu (nowa tablica), lista wejściowa nietknięta', () => {
    const R = zamroz(structuredClone(R1));
    const r = us(R, 'r1-7');
    expect(r).toEqual({ ok: true, punkt: R[6], lista: R.slice(0, 6) });
    expect(r.lista).not.toBe(R);
  });
  it('D2: jedyne Włączenie kursu z innymi punktami — tekst usunięcia (bez zdania o późniejszych kursach: kurs ostatni)', () => {
    expect(us(R1, 'r1-1')).toEqual({ ok: false, kod: 'kurs-bez-wlaczenia', pola: [],
      komunikat: 'Nie usunięto: to jedyne „Włączenie leczenia” kursu, który ma inne punkty. Popraw je w edycji albo najpierw usuń pozostałe punkty kursu.' });
  });
  it('D3, D6 (decyzja 6, P-7 + P-8): kurs zamknięty przed późniejszym kursem — „Nie usunięto:” i „Ten kurs usuniesz po usunięciu późniejszych kursów.”', () => {
    expect(us(G, 'g-z9')).toEqual({ ok: false, kod: 'kursy-sprzeczne', pola: [],
      komunikat: 'Nie usunięto: kursy leczenia stałyby się sprzeczne. Punkt „Włączenie leczenia” (7 l. 0 mies.): '
        + 'Ten kurs leczenia ma już punkt „Włączenie leczenia”. Nowe Włączenie można dodać po „Zakończeniu leczenia”. Ten kurs usuniesz po usunięciu późniejszych kursów.' });
    // Przykład z decyzji właściciela: W 7;0, Z 7;6, potem W 8;0.
    const L = zamroz([punkt('d-w', 'start', 7, 0, 21, 117, 0.5), punkt('d-z', 'end', 7, 6, 22, 119, 0.5), punkt('d-w2', 'start', 8, 0, 23, 120, 0.6)]);
    expect(us(L, 'd-w').komunikat).toBe('Nie usunięto: to jedyne „Włączenie leczenia” kursu, który ma inne punkty. Popraw je w edycji albo '
      + 'najpierw usuń pozostałe punkty kursu. Ten kurs usuniesz po usunięciu późniejszych kursów.');
    expect(us(L, 'd-z')).toMatchObject({ ok: false, kod: 'kursy-sprzeczne' });
    expect(us(L, 'd-z').komunikat.endsWith(' Ten kurs usuniesz po usunięciu późniejszych kursów.')).toBe(true);
    expect(us(L, 'd-w2')).toMatchObject({ ok: true, lista: [L[0], L[1]] });
    // Ostatni kurs (W 10;0 w G) — bez zdania o późniejszych kursach.
    expect(us(G, 'g-w10').komunikat).toBe('Nie usunięto: to jedyne „Włączenie leczenia” kursu, który ma inne punkty. Popraw je w edycji albo najpierw usuń pozostałe punkty kursu.');
  });
  it('DECYZJE.wariantKursuZamknietego (P-8) działa: false — te same odmowy bez zdania „Ten kurs usuniesz po usunięciu późniejszych kursów.”', () => {
    // Moduł wykonany ze źródła z przełącznikiem ustawionym na false (jedna linia decyzji), w świeżym oknie.
    const zrodlo = fs.readFileSync(new URL('../../vilda_gh_punkty_karta.js', import.meta.url), 'utf8');
    const linia = /(\n {4}wariantKursuZamknietego: )true,/;
    expect(linia.test(zrodlo)).toBe(true);
    const { w: x } = okno();
    delete x.VildaGhPunktyKarta;
    new Function('window', 'globalThis', zrodlo.replace(linia, '$1false,'))(x, x);
    const M2 = x.VildaGhPunktyKarta.model;
    expect(M2.DECYZJE.wariantKursuZamknietego).toBe(false);
    const L = zamroz([punkt('d-w', 'start', 7, 0, 21, 117, 0.5), punkt('d-z', 'end', 7, 6, 22, 119, 0.5), punkt('d-w2', 'start', 8, 0, 23, 120, 0.6)]);
    expect(M2.ocenUsuniecia(L, 'd-w', M2.odciskPunktu(L[0]))).toEqual({ ok: false, kod: 'kurs-bez-wlaczenia', pola: [],
      komunikat: 'Nie usunięto: to jedyne „Włączenie leczenia” kursu, który ma inne punkty. Popraw je w edycji albo najpierw usuń pozostałe punkty kursu.' });
    expect(M2.ocenUsuniecia(G, 'g-z9', M2.odciskPunktu(G[2])).komunikat).toBe('Nie usunięto: kursy leczenia stałyby się sprzeczne. Punkt '
      + '„Włączenie leczenia” (7 l. 0 mies.): Ten kurs leczenia ma już punkt „Włączenie leczenia”. Nowe Włączenie można dodać po „Zakończeniu leczenia”.');
    // VildaGhPunkty dopisuje zdanie zawsze (DocPro tej funkcji nie woła); przełącznik jest w Karcie.
    expect(x.VildaGhPunkty.sprawdzUsuniecie(L, 'd-w').komunikat.endsWith(' Ten kurs usuniesz po usunięciu późniejszych kursów.')).toBe(true);
    // Odmowy spoza kursu zamkniętego i zgody — bez zmian.
    for (const [lista, id] of [[R1, 'r1-1'], [R1, 'r1-7'], [G, 'g-w10'], [L, 'd-w2']]) {
      const pk = lista.find((c) => c.id === id);
      expect(M2.ocenUsuniecia(lista, id, M2.odciskPunktu(pk)), id).toEqual(M.ocenUsuniecia(lista, id, M.odciskPunktu(pk)));
    }
  });
  it('D5 i C3: jedyny punkt — zgoda także w kanale „wizyta” (P-GH-PUSTA-LISTA-WIZYTA); wariant false — odmowa (lista byłaby pusta)', () => {
    const L = zamroz([punkt('s', 'start', 7, 0, 21, 117, 0.5)]);
    expect(us(L, 's')).toEqual({ ok: true, punkt: L[0], lista: [] });
    expect(us(L, 's', { kanal: 'poprawka' })).toEqual({ ok: true, punkt: L[0], lista: [] });
    expect(us(L, 's', { kanal: 'wizyta' })).toEqual({ ok: true, punkt: L[0], lista: [] });
    // Wariant false: odmowa przy kliknięciu (decyzja P-7, A6) — „Nie usunięto:”; powód nieaktywnego „Usuń punkt”
    // (stanDzialan) bez przedrostka.
    expect(M_C3.ocenUsuniecia(L, 's', M_C3.odciskPunktu(L[0]), { kanal: 'wizyta' })).toEqual({ ok: false, kod: 'ostatni-w-wizycie',
      pola: [], komunikat: 'Nie usunięto: jedynego punktu na liście nie można usunąć.' });
    expect(us(R1, 'r1-7', { kanal: 'wizyta' }).ok).toBe(true);
    expect(M_C3.ocenUsuniecia(R1, 'r1-7', M_C3.odciskPunktu(R1[6]), { kanal: 'wizyta' }).ok).toBe(true);
  });
  it('D7–D8, odcisk, brak punktu, uszkodzone — wszystkie odmowy zaczynają się od „Nie usunięto:”', () => {
    const dup = [...R1, { ...R1[6], height: 130 }];
    expect(M.ocenUsuniecia(dup, 'r1-7', '')).toEqual({ ok: false, kod: 'powtorzone-id', pola: [],
      komunikat: 'Nie usunięto: dwa punkty na liście punktów leczenia mają ten sam identyfikator, więc nie da się bezpiecznie sprawdzić zmiany.' });
    expect(M.ocenUsuniecia(R1, 'r1-7', M.odciskPunktu({ ...R1[6], height: 129.5 }))).toEqual({ ok: false, kod: 'punkt-zmieniony', pola: [],
      komunikat: 'Nie usunięto: ten punkt zmienił się od otwarcia okna. Zamknij okno i otwórz edycję ponownie.' });
    expect(M.ocenUsuniecia(R1, 'brak', '')).toEqual({ ok: false, kod: 'brak-punktu', pola: [],
      komunikat: 'Nie usunięto: tego punktu nie ma już na liście punktów leczenia.' });
    const u = M.ocenUsuniecia([...R1, null], 'r1-7', M.odciskPunktu(R1[6]));
    expect(u).toMatchObject({ ok: false, kod: 'uszkodzone' });
    expect(u.komunikat).toBe('Nie usunięto:' + NAPRAWA_W(1).slice('Nie zapisano:'.length));
  });
});

// Ustalenia A6 (decyzja P-7): KAŻDA odmowa usunięcia widoczna dla lekarza zaczyna się od „Nie usunięto:” — także odmowy
// warstwy kanału (tożsamość okna, moduły, zapis listy, sejf), które przy zapisie mają „Nie zapisano:” albo mówią o dodawaniu.
// Okno stosuje tekstUsuniecia do każdej odmowy operacji usunięcia (odmowaZmiany, o.rodzajZapisu — test na źródle niżej).
describe('rata 3 — odmowy usunięcia zawsze „Nie usunięto:” (A6), teksty przerwanego zapisu, historii i blokady', () => {
  const U = T.odmowyUsuniecia;
  it('warianty tekstów kanałów dosłownie (teksty przyjęte 2026-12-04, ostatniWWizycie z 2026-12-07); każdy zaczyna się od „Nie usunięto:”', () => {
    expect(U).toEqual({
      blad: 'Nie usunięto: nie udało się zapisać zmiany. Spróbuj ponownie.',
      bladListy: 'Nie usunięto: przeglądarka nie zapisała listy punktów. Spróbuj ponownie.',
      innaLista: 'Nie usunięto: lista punktów tej wizyty zmieniła się w innym miejscu. Zamknij okno i sprawdź listę.',
      zablokowana: 'Nie usunięto: nie można teraz potwierdzić otwartej wizyty. Otwórz formularz ponownie.',
      brakModulow: 'Nie usunięto: aplikacja nie wczytała się w całości. Odśwież stronę.',
      ostatniWWizycie: 'Nie usunięto: jedynego punktu na liście nie można usunąć.' });
    expect(Object.isFrozen(U)).toBe(true);
    // Wariant listy zmienionej w innym miejscu nie mówi o dodawaniu punktu (tekst raty 2: „Punkt dodasz w DocPro…”).
    expect(T.innaLista).toContain('Punkt dodasz');
    expect(U.innaLista).not.toMatch(/dodasz|dodać/);
  });
  it('tekstUsuniecia: odmowy kanału „poprawka” (T13–T16), kanału „wizyta” (tożsamość, moduły, zapis listy) i modelu', () => {
    const kanalu = [
      [T.poprawkaRewizja, 'Nie usunięto: wizyta zmieniła się w innym miejscu (inna karta albo urządzenie). Zamknij okno i otwórz wizytę ponownie z historii.'],
      [T.poprawkaBlokada, 'Nie usunięto: trwa inny zapis danych tego pacjenta. Spróbuj za chwilę.'],
      [T.poprawkaLista, 'Nie usunięto: lista punktów zmieniła się od otwarcia okna. Zamknij okno i sprawdź listę.'],
      [T.punktZmieniony, 'Nie usunięto: ten punkt zmienił się od otwarcia okna. Zamknij okno i otwórz edycję ponownie.'],
      [T.poprawkaBlad, U.blad],
      [T.innaLista, U.innaLista],
      [T.zablokowana, U.zablokowana],
      [T.brakModulow, U.brakModulow],
      [T.ostatniWWizycie, U.ostatniWWizycie],
      [Z.TEKSTY.bladZapisu, U.bladListy],
      [A.KOMUNIKATY.odswiez, 'Nie usunięto: aplikacja nie wczytała się w całości. Odśwież stronę i spróbuj ponownie.'],
      [NAPRAWA_W(2), 'Nie usunięto:' + NAPRAWA_W(2).slice('Nie zapisano:'.length)],
      // 5D 4: „Usuń cały kurs” — odmowa wspólna z unieważnieniem kursu.
      [T.kursZmieniony, 'Nie usunięto: punkty tego kursu zmieniły się, gdy okno było otwarte. Zamknij okno i otwórz je ponownie.'],
    ];
    for (const [wejscie, wynik] of kanalu) {
      expect(M.tekstUsuniecia(wejscie), wejscie).toBe(wynik);
      expect(wynik.startsWith('Nie usunięto: '), wynik).toBe(true);
    }
    // Teksty, które już mają przedrostek (VildaGhPunkty.sprawdzUsuniecie, P-8) — bez zmian; brak tekstu — wariant błędu.
    const dawny = M.ocenUsuniecia(R1, 'brak', '').komunikat;
    expect(M.tekstUsuniecia(dawny)).toBe(dawny);
    expect(M.tekstUsuniecia('')).toBe(U.blad);
    expect(M.tekstUsuniecia(undefined)).toBe(U.blad);
    // Inny tekst (zabezpieczenie) — przedrostek i mała litera.
    expect(M.tekstUsuniecia('Fikcyjny powód odmowy.')).toBe('Nie usunięto: fikcyjny powód odmowy.');
    // Każda odmowa modelu ocenUsuniecia (oba kanały) zaczyna się od „Nie usunięto:” — bez zamiany w oknie.
    const L1 = zamroz([punkt('s', 'start', 7, 0, 21, 117, 0.5)]);
    for (const r of [M_C3.ocenUsuniecia(L1, 's', M_C3.odciskPunktu(L1[0]), { kanal: 'wizyta' }), M.ocenUsuniecia(R1, 'brak', ''),
      M.ocenUsuniecia([...R1, null], 'r1-7', M.odciskPunktu(R1[6])), M.ocenUsuniecia(R1, 'r1-7', M.odciskPunktu({ ...R1[6], height: 1 }))]) {
      expect(r.ok).toBe(false);
      expect(r.komunikat.startsWith('Nie usunięto:'), r.komunikat).toBe(true);
      expect(M.tekstUsuniecia(r.komunikat)).toBe(r.komunikat);
    }
  });
  it('teksty: przerwany zapis poprawki, błąd odczytu historii, czekanie na blokadę pacjenta (tekst aplikacji)', () => {
    expect([T.przerwanyNiezapisany, T.przerwanyNieusuniety, T.przerwanyNieWiadomo, T.bladHistorii, T.czekamNaZapis]).toEqual([
      'Nie zapisano punktu leczenia: widok karty odświeżył się w trakcie zapisu. Sprawdź listę i wprowadź zmianę ponownie.',
      'Nie usunięto: widok karty odświeżył się w trakcie zapisu. Sprawdź listę i usuń punkt ponownie.',
      'Nie wiadomo, czy zmiana punktu leczenia się zapisała: widok karty odświeżył się w trakcie zapisu. Sprawdź listę.',
      'Nie udało się odczytać historii pomiarów. Spróbuj ponownie.',
      'Czekam — ten pacjent jest zapisywany w innej karcie']);
    expect(T.bladHistorii).not.toBe(T.brakHistorii);
    // „Czekam — …” to ten sam tekst co przy zapisie formularza i edycji kartoteki (P-ZAPISY-DWIE-KARTY).
    const zrodla = ['vilda_data_import_export.js', 'vilda_auth_ui.js'].map(f => fs.readFileSync(new URL('../../' + f, import.meta.url), 'utf8'));
    expect(zrodla[0]).toContain('Czekam \\u2014 ten pacjent jest zapisywany w innej karcie');
    expect(zrodla[1]).toContain('Bzw_CZEKAM="Czekam \\u2014 ten pacjent jest zapisywany w innej karcie"');
  });
});

describe('rata 3 — potwierdzenie usunięcia i komunikat po zmianie (R11, P-5, decyzja 5)', () => {
  const nowy = punkt('n', 'continue', 7, 6, 20.6, 118.9, 0.5);
  it('tekstPotwierdzenia: R11 dosłownie, od 4c-3 także w nowej wizycie (P-5 wyłączone, decyzja 4 z 2026-12-10)', () => {
    expect(M.tekstPotwierdzenia(R10, 'edit')).toBe('Usunąć punkt „Kontynuacja leczenia”, 9 l. 9 mies.? Wskaźniki zostaną przeliczone.');
    expect(M.tekstPotwierdzenia(R10, 'browse')).toBe('Usunąć punkt „Kontynuacja leczenia”, 9 l. 9 mies.? Wskaźniki zostaną przeliczone.');
    expect(M.tekstPotwierdzenia(R10, 'new')).toBe('Usunąć punkt „Kontynuacja leczenia”, 9 l. 9 mies.? Wskaźniki zostaną przeliczone.');
  });
  it('jedno dodanie = komunikat raty 2 (komunikatPoZapisie) w trybach nowa / edycja / odczyt', () => {
    for (const tryb of ['new', 'edit', 'browse']) {
      expect(M.komunikatPoZmianie([{ rodzaj: 'dodano', punkt: nowy }], tryb, true), tryb).toEqual(M.komunikatPoZapisie(nowy, tryb, true));
    }
    expect(M.komunikatPoZmianie([{ rodzaj: 'dodano', punkt: nowy }], 'browse', true).tekst)
      .toBe('Zapisano punkt „Kontynuacja leczenia” (7 l. 6 mies., 0,5 mg/d). Wskaźniki przeliczone.');
  });
  it('kilka dodań („Zapisz i dodaj kolejny”, T11) w trybach nowa / edycja / odczyt', () => {
    const dwa = [{ rodzaj: 'dodano', punkt: R1[1] }, { rodzaj: 'dodano', punkt: nowy }];
    expect(M.komunikatPoZmianie(dwa, 'new', true)).toEqual({ stan: 'ok',
      tekst: 'Zapisano 2 punkty leczenia (ostatni: „Kontynuacja leczenia”, 7 l. 6 mies.). Wskaźniki przeliczone.' });
    expect(M.komunikatPoZmianie(dwa, 'edit', true).tekst).toBe('Zapisano 2 punkty leczenia (ostatni: „Kontynuacja leczenia”, 7 l. 6 mies.). Wskaźniki przeliczone.');
    const piec = Array.from({ length: 5 }, () => ({ rodzaj: 'dodano', punkt: G[4] }));
    expect(M.komunikatPoZmianie(piec, 'browse', true).tekst).toBe('Zapisano 5 punktów leczenia (ostatni: „Kontynuacja leczenia”, 11 l. 0 mies.). Wskaźniki przeliczone.');
  });
  it('edycja (T9) i usunięcie (T10) w trybach nowa / edycja / odczyt; mieszanka — tekst ostatniej zmiany', () => {
    expect(M.komunikatPoZmianie([{ rodzaj: 'zmieniono', punkt: R10 }], 'new', true)).toEqual({ stan: 'ok',
      tekst: 'Zapisano zmiany punktu „Kontynuacja leczenia” (9 l. 9 mies., 0,8 mg/d). Wskaźniki przeliczone.' });
    expect(M.komunikatPoZmianie([{ rodzaj: 'zmieniono', punkt: R10 }], 'edit', true).tekst)
      .toBe('Zapisano zmiany punktu „Kontynuacja leczenia” (9 l. 9 mies., 0,8 mg/d). Wskaźniki przeliczone.');
    expect(M.komunikatPoZmianie([{ rodzaj: 'usunieto', punkt: R10 }], 'new', true).tekst)
      .toBe('Usunięto punkt „Kontynuacja leczenia” (9 l. 9 mies.). Wskaźniki przeliczone.');
    expect(M.komunikatPoZmianie([{ rodzaj: 'usunieto', punkt: R10 }], 'browse', true).tekst)
      .toBe('Usunięto punkt „Kontynuacja leczenia” (9 l. 9 mies.). Wskaźniki przeliczone.');
    expect(M.komunikatPoZmianie([{ rodzaj: 'zmieniono', punkt: R10 }], 'browse', true)).toEqual({ stan: 'ok',
      tekst: 'Zapisano zmiany punktu „Kontynuacja leczenia” (9 l. 9 mies., 0,8 mg/d). Wskaźniki przeliczone.' });
    expect(M.komunikatPoZmianie([{ rodzaj: 'usunieto', punkt: R10 }], 'edit', true)).toEqual({ stan: 'ok',
      tekst: 'Usunięto punkt „Kontynuacja leczenia” (9 l. 9 mies.). Wskaźniki przeliczone.' });
    expect(M.komunikatPoZmianie([{ rodzaj: 'dodano', punkt: nowy }, { rodzaj: 'usunieto', punkt: R10 }], 'edit', true).tekst)
      .toBe('Usunięto punkt „Kontynuacja leczenia” (9 l. 9 mies.). Wskaźniki przeliczone.');
  });
  it('błąd: zapis wizyty według rodzaju zmiany (KR-10); „Tylko odczyt” — poprawka zapisana, widok nieodświeżony; bez zmian — null', () => {
    expect(M.komunikatPoZmianie([{ rodzaj: 'dodano', punkt: nowy }], 'new', false)).toEqual({ stan: 'blad', tekst: T.bladWizyty });
    // Kilka zmian z jednego okna (KR-10, tekst przyjęty przez właściciela 2026-12-04) — także mieszanka.
    expect(M.komunikatPoZmianie([{ rodzaj: 'dodano', punkt: nowy }, { rodzaj: 'dodano', punkt: nowy }], 'new', false)).toEqual({ stan: 'blad',
      tekst: 'Zmiany punktów są w tej wizycie, ale wizyty nie zapisano. Użyj „Zapisz zmiany”.' });
    expect(M.komunikatPoZmianie([{ rodzaj: 'dodano', punkt: nowy }, { rodzaj: 'zmieniono', punkt: R10 }], 'edit', false).tekst).toBe(T.bladWizytyKilka);
    expect(M.komunikatPoZmianie([{ rodzaj: 'dodano', punkt: nowy }, { rodzaj: 'dodano', punkt: nowy }], 'browse', false).tekst)
      .toBe('Zapisano poprawkę. Otwórz wizytę ponownie, aby zobaczyć zmiany.');
    expect(M.komunikatPoZmianie([{ rodzaj: 'dodano', punkt: nowy }], 'edit', false).tekst).toBe(T.bladWizyty);
    expect(M.komunikatPoZmianie([{ rodzaj: 'zmieniono', punkt: R10 }], 'edit', false)).toEqual({ stan: 'blad',
      tekst: 'Zmiana punktu jest w tej wizycie, ale wizyty nie zapisano. Użyj „Zapisz zmiany”.' });
    expect(M.komunikatPoZmianie([{ rodzaj: 'usunieto', punkt: R10 }], 'new', false)).toEqual({ stan: 'blad',
      tekst: 'Usunięcie punktu jest w tej wizycie, ale wizyty nie zapisano. Użyj „Zapisz zmiany”.' });
    expect(M.komunikatPoZmianie([{ rodzaj: 'zmieniono', punkt: R10 }], 'browse', false)).toEqual({ stan: 'blad',
      tekst: 'Zapisano poprawkę. Otwórz wizytę ponownie, aby zobaczyć zmiany.' });
    expect(M.komunikatPoZmianie([], 'new', true)).toBeNull();
    expect(M.komunikatPoZmianie(undefined, 'new', true)).toBeNull();
  });
});

// Funkcje gospodarza Karty wycięte z vilda_patient_treatment_ui.js (espree), jak w gh-punkty-karta-ladowanie.test.mjs.
const ZRODLO_T = fs.readFileSync(new URL('../../vilda_patient_treatment_ui.js', import.meta.url), 'utf8');
function funkcjaT(nazwa) {
  const drzewo = parse(ZRODLO_T, { ecmaVersion: 'latest', range: true }), znalezione = [];
  (function odwiedz(wezel) {
    if (!wezel || typeof wezel !== 'object') return;
    if (wezel.type === 'FunctionDeclaration' && wezel.id?.name === nazwa) znalezione.push(wezel);
    for (const v of Object.values(wezel)) { if (Array.isArray(v)) v.forEach(odwiedz); else if (v && typeof v === 'object') odwiedz(v); }
  })(drzewo);
  if (znalezione.length !== 1) throw new Error('Niejednoznaczna funkcja: ' + nazwa);
  return ZRODLO_T.slice(...znalezione[0].range);
}

describe('rata 3 — odciskPunktu i rownaLista = ghPointKey i sameGhList gospodarza (różnicowo)', () => {
  const kontekst = vm.createContext({});
  vm.runInContext(`${funkcjaT('ghPointKey')}\n${funkcjaT('sameGhList')}`, kontekst);
  const punkty = [R1[0], { ...R1[0] }, { doseAbs: 0.5, id: 'r1-1', ...R1[0] }, { ...R1[0], height: 117.1 }, { ...R1[0], id: 5 },
    { ...R1[0], id: '5' }, { ...R1[0], obce: { a: 1 } }, null, undefined, 7, 'napis', {}];
  it('odcisk: te same wyniki dla punktów, kolejności kluczy, wpisów niebędących obiektem', () => {
    for (const p of punkty) expect(M.odciskPunktu(p), JSON.stringify(p)).toBe(kontekst.ghPointKey(p));
    expect(M.odciskPunktu({ a: 1, b: 2 })).toBe(M.odciskPunktu({ b: 2, a: 1 }));
    expect(M.odciskPunktu(R1[0])).not.toBe(M.odciskPunktu({ ...R1[0], height: 117.1 }));
  });
  it('celowo (jak gospodarz; decyzja 2026-12-11, P-GH-ODCISK-PUNKTU): odcisk nie rozróżnia zagnieżdżonego obcego pola ani NaN/null; zmiana powstaje na świeżym punkcie, więc obce pole nie ginie', () => {
    const a = { ...R1[6], obce: { x: 1 } }, b = { ...R1[6], obce: { x: 2 } };
    expect(M.odciskPunktu(a)).toBe(M.odciskPunktu(b));
    expect(kontekst.ghPointKey(a)).toBe(kontekst.ghPointKey(b));
    expect(M.rownaLista([a], [b])).toBe(kontekst.sameGhList([a], [b]));
    expect(M.odciskPunktu({ ...R1[6], height: NaN })).toBe(M.odciskPunktu({ ...R1[6], height: null }));
    // Okno otwarte przy a, na liście już b (obce pole zmienione gdzie indziej): edycja zapisuje kopię ŚWIEŻEGO punktu b.
    const L = zamroz([...structuredClone(R1.slice(0, 6)), structuredClone(b)]);
    const d = M.domyslneEdycji(a, L);
    expect(M.ocenEdycji(L, 'r1-7', M.odciskPunktu(a), M.pomiarZPol({ ...d, wzrost: '129,4' }), d))
      .toMatchObject({ ok: true, punkt: { height: 129.4, obce: { x: 2 } } });
    // Pola punktu VildaGhPunkty (KLUCZE, płaskie) — każda różnica zmienia odcisk.
    for (const k of A.KLUCZE) expect(M.odciskPunktu({ ...R1[6], [k]: 'fikc-inna' }), k).not.toBe(M.odciskPunktu(R1[6]));
  });
  it('listy: długość, kolejność, id i odcisk — te same wyniki', () => {
    const listy = [R1, [...R1], R1.slice(1), [...R1].reverse(), [...R1.slice(0, 6), { ...R1[6], weight: 26.5 }],
      [...R1.slice(0, 6), { ...R1[6], id: 'inne' }], [null, ...R1], [], undefined, [{ ...R1[0], id: 5 }], [{ ...R1[0], id: '5' }]];
    let rowne = 0;
    for (const a of listy) for (const b of listy) {
      const wynik = M.rownaLista(a, b);
      expect(wynik).toBe(kontekst.sameGhList(a, b));
      if (wynik) rowne += 1;
    }
    expect(rowne).toBeGreaterThan(listy.length);
  });
});

// Fikcyjne wiersze sejfu dwóch pacjentów (kształt getPatientVisits: patientId, visitId, snapshotId, rev, payload.visit).
const PID_A = 'fikc-pacjent-A', PID_B = 'fikc-pacjent-B';
function wiersz(pid, visitId, rev, payload, extra = {}) {
  return { patientId: pid, visitId, snapshotId: `${visitId}-s`, rev, origin: 'explicit', clinicalDateISO: '2026-06-17', ...extra,
    payload: { visit: { version: 1, patientId: pid, visitId }, ...payload } };
}

describe('rata 3 — wierszPacjenta = belongs (vilda_home_visit_comparison_model.js) — różnicowo', () => {
  const x = okno({ __VILDA_HOME_GABINET_PREVIEW__: true }).w;
  loadBrowserScript('vilda_home_visit_comparison_model.js', x);
  const CMP = x.VildaHomeVisitComparisonModel;
  it('wiersz pacjenta, obcy, bez wizyty, z wizytą obcego, z inną wizytą, bez snapshotId', () => {
    const a = wiersz(PID_A, 'va', 1, {});
    const wiersze = [a, wiersz(PID_B, 'vb', 1, {}), { ...a, payload: {} }, { ...a, payload: { visit: { ...a.payload.visit, patientId: PID_B } } },
      { ...a, payload: { visit: { ...a.payload.visit, visitId: 'inna' } } }, { ...a, snapshotId: null }, { ...a, visitId: '' },
      { ...a, patientId: PID_B }];
    const wyniki = wiersze.map((r) => M.wierszPacjenta(r, PID_A));
    wiersze.forEach((r, i) => expect(wyniki[i], String(i)).toBe(CMP.latest(PID_A, [r]) === r));
    expect(wyniki).toEqual([true, false, false, false, false, false, false, false]);
    expect([M.wierszPacjenta(null, PID_A), M.wierszPacjenta(a, ''), M.wierszPacjenta(a, null)]).toEqual([false, false, false]);
  });
});

describe('rata 3 — zbudujPoprawke (kanał „poprawka”: operacja liczona na liście wiersza; tożsamość pacjenta G2)', () => {
  const PAYLOAD = () => ({ user: { age: 9, ageMonths: 9, height: 129, weight: 26.4, measuredAtISO: '2026-06-17' },
    advanced: { data: { measurements: [{ ageMonths: 90, height: 118.9, weight: 20.6 }] } },
    intake: { history: [{ ageMonths: 117, height: 129, weight: 26.4 }] },
    ghTherapyPoints: structuredClone(R1) });
  const rowA = zamroz(wiersz(PID_A, 'fikc-wizyta-A', 3, PAYLOAD()));
  const rowB = zamroz(wiersz(PID_B, 'fikc-wizyta-B', 1, PAYLOAD()));
  const LA = rowA.payload.ghTherapyPoints;
  const T16 = { ok: false, kod: 'lista-zmieniona', pola: [],
    komunikat: 'Nie zapisano: lista punktów zmieniła się od otwarcia okna. Zamknij okno i sprawdź listę.' };
  const usuniecie = (L, id) => ({ rodzaj: 'usuniecie', id, odcisk: M.odciskPunktu(L.find((p) => p.id === id)) });
  const wstecznyOp = (lata, miesiace, wybor = {}) => ({ rodzaj: 'wsteczny', pomiar: M.pomiarZPol(pola(lata, miesiace, '118,9', '20,6')),
    wybor: { typ: 'continue', ...SNP, podawana: '0,5', ...wybor } });
  const edycjaOp = (L, id, zmianyPomiaru = {}, zmianyWyboru = {}) => {
    const p = L.find((x) => x.id === id), d = M.domyslneEdycji(p, L);
    return { rodzaj: 'edycja', id, odcisk: M.odciskPunktu(p), pomiar: M.pomiarZPol({ ...d, ...zmianyPomiaru }), wybor: { ...d, ...zmianyWyboru } };
  };

  it('zmienia się WYŁĄCZNIE ghTherapyPoints (kopia listy „po” policzonej z listy wiersza); payload.visit i reszta głęboko równe; wiersz wejścia nietknięty', () => {
    const kopia = structuredClone(rowA);
    const r = M.zbudujPoprawke(rowA, PID_A, usuniecie(LA, 'r1-7'));
    const po = M.ocenUsuniecia(LA, 'r1-7', M.odciskPunktu(LA[6]), { kanal: 'poprawka' });
    expect(r.ok).toBe(true);
    expect(r.ocena).toEqual(po);
    expect(r.payload).not.toBe(rowA.payload);
    const { ghTherapyPoints, ...reszta } = r.payload;
    const { ghTherapyPoints: przed, ...resztaPrzed } = rowA.payload;
    expect(reszta).toEqual(resztaPrzed);
    expect(r.payload.visit).toEqual(rowA.payload.visit);
    expect(r.payload.visit).not.toBe(rowA.payload.visit);
    expect(ghTherapyPoints).toEqual(po.lista);
    expect(ghTherapyPoints).not.toBe(r.ocena.lista);
    expect(ghTherapyPoints[0]).not.toBe(LA[0]);
    expect(przed).toHaveLength(7);
    expect(rowA).toEqual(kopia);
    // 10 A: r1-7 (9 l. 9 mies., 129 cm, 26,4 kg) to pomiar zapisanej wizyty (prawdziwy pomiar) — wiersz w intake.history
    // zostaje bez zmian także po usunięciu punktu.
    expect(r.payload.intake).toEqual(rowA.payload.intake);
    expect(r.payload).not.toHaveProperty('growthBasic');
    expect(M.zbudujPoprawke(rowA, PID_A, usuniecie(LA, 'r1-7'), { przed: LA }).payload).toEqual(r.payload);
  });
  it('wsteczny i edycja: lista „po” z listy wiersza (ocenWstecznego, ocenEdycji); edycja bez zmian — ocena.bezZmian, lista bez zmian', () => {
    const wst = M.zbudujPoprawke(rowA, PID_A, wstecznyOp('7', '3'), { przed: LA });
    expect(wst).toMatchObject({ ok: true, ocena: { ok: true, punkt: { type: 'continue', ageYears: 7, ageMonths: 3, height: 118.9, weight: 20.6 } } });
    expect(wst.payload.ghTherapyPoints).toEqual([...LA, wst.ocena.punkt]);
    const ed = M.zbudujPoprawke(rowA, PID_A, edycjaOp(LA, 'r1-3', { wzrost: '120,4' }), { przed: LA });
    expect(ed.ocena).toMatchObject({ ok: true, bezZmian: false, punkt: { id: 'r1-3', height: 120.4, weight: 23 } });
    expect(ed.payload.ghTherapyPoints).toEqual(LA.map((p) => (p.id === 'r1-3' ? ed.ocena.punkt : p)));
    const bez = M.zbudujPoprawke(rowA, PID_A, edycjaOp(LA, 'r1-3'));
    expect(bez).toMatchObject({ ok: true, ocena: { ok: true, bezZmian: true } });
    expect(bez.payload.ghTherapyPoints).toEqual(LA);
  });
  it('odmowa oceny przechodzi bez zmian (kształt { ok:false, kod, komunikat, pola }); nieznana operacja — odmowa „operacja”', () => {
    const zajety = wstecznyOp('7', '0');
    expect(M.zbudujPoprawke(rowA, PID_A, zajety)).toEqual(M.ocenWstecznego(LA, zajety.pomiar, zajety.wybor));
    expect(M.zbudujPoprawke(rowA, PID_A, zajety)).toEqual({ ok: false, kod: 'zajety-miesiac', komunikat: ZAJETY_WIEK('7 l. 0 mies.'), pola: ['lata', 'miesiace'] });
    expect(M.zbudujPoprawke(rowA, PID_A, { ...usuniecie(LA, 'r1-7'), odcisk: M.odciskPunktu({ ...LA[6], height: 130 }) })).toEqual({ ok: false,
      kod: 'punkt-zmieniony', komunikat: 'Nie usunięto: ten punkt zmienił się od otwarcia okna. Zamknij okno i otwórz edycję ponownie.', pola: [] });
    expect(M.zbudujPoprawke(rowA, PID_A, { ...edycjaOp(LA, 'r1-3', { wzrost: '120,4' }), odcisk: 'fikc-inny' }))
      .toEqual({ ok: false, kod: 'punkt-zmieniony', komunikat: T.punktZmieniony, pola: [] });
    expect(M.zbudujPoprawke(rowA, PID_A, usuniecie(LA, 'r1-1'))).toMatchObject({ ok: false, kod: 'kurs-bez-wlaczenia', pola: [] });
    for (const op of [null, undefined, {}, { rodzaj: 'inna' }, 'usuniecie', { rodzaj: 'lista', lista: R1 }]) {
      expect(M.zbudujPoprawke(rowA, PID_A, op), JSON.stringify(op)).toEqual({ ok: false, kod: 'operacja', komunikat: T.poprawkaBlad, pola: [] });
    }
  });
  it('opcje.przed (lista pokazana albo ostatnia lista łańcucha) różna od listy wiersza → „lista-zmieniona” (T16), bez ładunku', () => {
    for (const przed of [LA.slice(0, 6), [...LA].reverse(), [...LA.slice(0, 6), { ...LA[6], weight: 26.5 }], [], null]) {
      expect(M.zbudujPoprawke(rowA, PID_A, usuniecie(LA, 'r1-7'), { przed }), JSON.stringify(przed)?.slice(0, 40)).toEqual(T16);
    }
    expect(M.zbudujPoprawke(rowA, PID_A, wstecznyOp('7', '3'), { przed: LA.slice(1) })).toEqual(T16);
    expect(M.zbudujPoprawke(rowA, PID_A, usuniecie(LA, 'r1-7'), { przed: structuredClone(LA) }).ok).toBe(true);
    expect(M.zbudujPoprawke(rowA, PID_A, usuniecie(LA, 'r1-7'), {}).ok).toBe(true);
  });
  it('lista wiersza: brak → [] (także w porównaniu z opcje.przed); wartość niebędąca tablicą → odmowa „lista” bez nadpisania; uszkodzony wpis → odmowa oceny „uszkodzone”', () => {
    const bezListy = zamroz(wiersz(PID_A, 'fikc-wizyta-A', 3, { ...PAYLOAD(), ghTherapyPoints: undefined }));
    const start = wstecznyOp('7', '0', { typ: 'start' });
    const r = M.zbudujPoprawke(bezListy, PID_A, start, { przed: [] });
    expect(r).toMatchObject({ ok: true, ocena: { ok: true, punkt: { type: 'start', ageYears: 7, ageMonths: 0 } } });
    expect(r.payload.ghTherapyPoints).toEqual([r.ocena.punkt]);
    expect(M.zbudujPoprawke(bezListy, PID_A, start, { przed: LA })).toEqual(T16);
    for (const zla of [{ 0: R1[0] }, 'fikc-napis', 7]) {
      const row = zamroz(wiersz(PID_A, 'fikc-wizyta-A', 3, { ...PAYLOAD(), ghTherapyPoints: zla }));
      expect(M.zbudujPoprawke(row, PID_A, start), String(zla)).toEqual({ ok: false, kod: 'lista', komunikat: T.poprawkaLista, pola: [] });
    }
    const uszk = zamroz(wiersz(PID_A, 'fikc-wizyta-A', 3, { ...PAYLOAD(), ghTherapyPoints: [...structuredClone(R1), null] }));
    expect(M.zbudujPoprawke(uszk, PID_A, wstecznyOp('7', '3'))).toEqual({ ok: false, kod: 'uszkodzone',
      komunikat: NAPRAWA_W(1), pola: [] });
  });
  it('wiersz innego pacjenta albo z wizytą innego pacjenta → { ok:false } bez ładunku', () => {
    const op = usuniecie(LA, 'r1-7');
    expect(M.zbudujPoprawke(rowB, PID_A, op)).toEqual({ ok: false, kod: 'obcy' });
    expect(M.zbudujPoprawke(rowA, PID_B, op)).toEqual({ ok: false, kod: 'obcy' });
    const mieszany = { ...rowA, payload: { ...rowA.payload, visit: { ...rowA.payload.visit, patientId: PID_B } } };
    expect(M.zbudujPoprawke(mieszany, PID_A, op)).toEqual({ ok: false, kod: 'obcy' });
    expect(M.zbudujPoprawke({ ...rowA, patientId: PID_B }, PID_B, op)).toEqual({ ok: false, kod: 'obcy' });
    expect(M.zbudujPoprawke(null, PID_A, op)).toEqual({ ok: false, kod: 'obcy' });
  });
  it('dwaj pacjenci z tymi samymi id punktów i inną treścią: operacja na wierszu A daje listę wyłącznie z wiersza A; opcje.przed z listy B → „lista-zmieniona”', () => {
    const LB = zamroz(R1.map((p) => punkt(p.id, p.type, p.ageYears, p.ageMonths, p.weight - 1, p.height - 3, p.doseAbs + 0.05)));
    const rowB2 = zamroz(wiersz(PID_B, 'fikc-wizyta-B', 1, { ...PAYLOAD(), ghTherapyPoints: structuredClone(LB) }));
    expect(LB.map((p) => p.id)).toEqual(LA.map((p) => p.id));
    LB.forEach((p, i) => expect(M.odciskPunktu(p), p.id).not.toBe(M.odciskPunktu(LA[i])));
    // Edycja „r1-3” przygotowana na liście A i zapisana na wierszu A: każdy inny punkt z wiersza A, żaden z B.
    const op = edycjaOp(LA, 'r1-3', { wzrost: '120,4' });
    const r = M.zbudujPoprawke(rowA, PID_A, op, { przed: LA });
    expect(r.ok).toBe(true);
    expect(r.payload.ghTherapyPoints).toHaveLength(LA.length);
    r.payload.ghTherapyPoints.forEach((p, i) => {
      if (p.id !== 'r1-3') expect(p, p.id).toEqual(LA[i]);
      expect(M.odciskPunktu(p), p.id).not.toBe(M.odciskPunktu(LB[i]));
    });
    expect(r.payload.ghTherapyPoints[2]).toMatchObject({ id: 'r1-3', height: 120.4, weight: LA[2].weight, doseAbs: LA[2].doseAbs });
    expect(r.payload.visit).toEqual(rowA.payload.visit);
    // Lista B jako lista „przed” przy zapisie na wierszu A — odmowa T16 dla każdej operacji.
    expect(M.zbudujPoprawke(rowA, PID_A, op, { przed: LB })).toEqual(T16);
    expect(M.zbudujPoprawke(rowA, PID_A, wstecznyOp('7', '3'), { przed: rowB2.payload.ghTherapyPoints })).toEqual(T16);
    expect(M.zbudujPoprawke(rowA, PID_A, usuniecie(LA, 'r1-7'), { przed: LB })).toEqual(T16);
    // Operacja przygotowana na punkcie B (odcisk B) na wierszu A — punkt zmieniony, bez ładunku.
    expect(M.zbudujPoprawke(rowA, PID_A, usuniecie(LB, 'r1-7'))).toMatchObject({ ok: false, kod: 'punkt-zmieniony' });
    expect(M.zbudujPoprawke(rowA, PID_A, edycjaOp(LB, 'r1-3', { wzrost: '120,4' }))).toMatchObject({ ok: false, kod: 'punkt-zmieniony' });
    // Wiersz B z identyfikatorem A — bez ładunku; na wierszu B (pid B) — lista wyłącznie z wiersza B.
    expect(M.zbudujPoprawke(rowB2, PID_A, op, { przed: LA })).toEqual({ ok: false, kod: 'obcy' });
    const rB = M.zbudujPoprawke(rowB2, PID_B, edycjaOp(LB, 'r1-3', { wzrost: '119,9' }), { przed: LB });
    expect(rB.ok).toBe(true);
    rB.payload.ghTherapyPoints.forEach((p, i) => { if (p.id !== 'r1-3') expect(p, p.id).toEqual(LB[i]); });
    expect(rB.payload.ghTherapyPoints[2]).toMatchObject({ id: 'r1-3', height: 119.9, weight: LB[2].weight });
  });
});

// Decyzje właściciela 2026-12-04 (P-GH-PUNKTY-KARTA, rata 3): 10 A — kopie pomiaru punktu w historii pomiarów
// (intake.history) poprawiane w tym samym zapisie co punkt; 12 A — punkt w miesiącu wieku
// z innym pomiarem odmawiany. Dane FIKCYJNE (jak sonda K0: punkty 9;3–12;3, wizyta 13;5, wiersze karty z fikstury e2e).
const LU = zamroz([punkt('lu-1', 'start', 9, 3, 26, 130, 0.8), punkt('lu-2', 'continue', 10, 3, 29, 136, 0.9),
  punkt('lu-3', 'continue', 11, 3, 33, 142, 1.0), punkt('lu-4', 'continue', 12, 3, 38, 149, 1.1)]);
// Historia wizyty: pomiary ręczne (7;0, 9;0, 10;0, 12;0), kopie punktów (9;3, 10;3, 11;3, 12;3) i pomiar wizyty (13;5).
const HIST_LU = [[84, 123.6, 23.9], [108, 135, 29.9], [111, 130, 26], [120, 141, 33], [123, 136, 29], [135, 142, 33], [144, 153, 40],
  [147, 149, 38], [161, 160.4, 47.6]];
const wierszeLU = () => HIST_LU.map(([m, h, wg]) => ({ ageMonths: m, ageYears: m / 12, height: h, weight: wg }));
const payloadLU = (punkty = LU) => ({ user: { age: 13, ageMonths: 5, height: 160.4, weight: 47.6, measuredAtISO: '2026-12-03' },
  advanced: { data: { measurements: [[84, 123.6, 23.9], [108, 135, 29.9], [120, 141, 33], [144, 153, 40]]
    .map(([m, h, wg]) => ({ ageMonths: m, height: h, weight: wg })) } },
  intake: { history: wierszeLU() }, growthBasic: { data: { measurements: wierszeLU().slice(0, -1) } }, ghTherapyPoints: structuredClone(punkty) });
const rowLU = zamroz(wiersz(PID_A, 'fikc-lu-wizyta', 2, payloadLU()));
// Kontekst danych kanału „poprawka” (jak zbudujPoprawke): lista historii z zapisanych wizyt i wiersze najnowszej wizyty.
const daneLU = (row = rowLU, lista = LU, dodatkowe = []) => ({ historia: M.wierszeHistorii([row], PID_A, lista), pominWizyte: null,
  pomiarOtwartej: null, wiersze: [...row.payload.intake.history, ...dodatkowe] });
const miesiaceWierszy = (L) => L.map((r) => [r.ageMonths, r.height, r.weight]);
const op = {
  usun: (L, id) => ({ rodzaj: 'usuniecie', id, odcisk: M.odciskPunktu(L.find((p) => p.id === id)) }),
  edytuj: (L, id, zmianyPomiaru = {}, zmianyWyboru = {}) => {
    const p = L.find((x) => x.id === id), d = M.domyslneEdycji(p, L);
    return { rodzaj: 'edycja', id, odcisk: M.odciskPunktu(p), pomiar: M.pomiarZPol({ ...d, ...zmianyPomiaru }), wybor: { ...d, ...zmianyWyboru } };
  },
  wsteczny: (lata, miesiace, wzrost, masa, wybor = {}) => ({ rodzaj: 'wsteczny', pomiar: M.pomiarZPol(pola(lata, miesiace, wzrost, masa)),
    wybor: { typ: 'continue', ...SNP, podawana: '0,9', ...wybor } }),
};
// WK6 w. 5–7 (decyzja właściciela 2026-12-11): konkretny wiek zamiast „w tym miesiącu wieku”.
const KOLIZJA_HISTORIA = (w, h, m) => `W wieku ${w} pacjent ma już pomiar ${h} cm, ${m} kg. Wybierz go z historii pomiarów albo zmień wiek.`;
const KOLIZJA_WPISZ = (w, h, m) => `W wieku ${w} pacjent ma już pomiar ${h} cm, ${m} kg. Wpisz te same wartości albo zmień wiek.`;
const KOLIZJA_ROZNE = (w, h1, m1, h2, m2) => `W wieku ${w} pacjent ma już dwa różne pomiary: ${h1} cm, ${m1} kg oraz ${h2} cm, ${m2} kg. Zmień wiek.`;
const POLA_KOLIZJI = ['lata', 'miesiace', 'wzrost', 'masa'];

describe('10 A — kopia pomiaru punktu (kopiaPunktu, prawdziwyPomiar)', () => {
  const lu3 = LU[2];
  it('kopia: miesiąc wieku punktu, wzrost i masa ±0,05; ręczny wiersz o tych wartościach też (skutek uboczny); nie: inny miesiąc, poza tolerancją, zablokowany, znacznik innego punktu', () => {
    const r = (m, h, wg, extra = {}) => ({ ageMonths: m, height: h, weight: wg, ...extra });
    expect(M.kopiaPunktu(r(135, 142, 33), lu3)).toBe(true);
    expect(M.kopiaPunktu(r(135, 142.05, 32.95), lu3)).toBe(true);
    expect(M.kopiaPunktu(r(135, 141.95, 33.05), lu3)).toBe(true);
    expect(M.kopiaPunktu(r(135, 142.06, 33), lu3)).toBe(false);
    expect(M.kopiaPunktu(r(135, 142, 33.06), lu3)).toBe(false);
    expect(M.kopiaPunktu(r(134, 142, 33), lu3)).toBe(false);
    expect(M.kopiaPunktu(r(136, 142, 33), lu3)).toBe(false);
    // Wiek tylko w latach (ageYears × 12), wartości jako napisy z wiersza tabeli spożycia (kropka albo przecinek).
    expect(M.kopiaPunktu({ ageYears: 11.25, height: '142', weight: '33,0' }, lu3)).toBe(true);
    expect(M.kopiaPunktu(r(135, 142, 33, { ghId: 'lu-3' }), lu3)).toBe(true);
    expect(M.kopiaPunktu(r(135, 142, 33, { ghId: 'lu-9' }), lu3)).toBe(false);
    expect(M.kopiaPunktu(r(135, 142, 33, { zablokowany: true }), lu3)).toBe(false);
    expect(M.kopiaPunktu(r(135, 142, null), lu3)).toBe(false);
    expect(M.kopiaPunktu(null, lu3)).toBe(false);
    expect(M.kopiaPunktu(r(135, 142, 33), { ...lu3, height: null })).toBe(false);
    // 129,4 − 129,35 = 0,05000000000001 w zapisie binarnym — nadal ten sam pomiar.
    expect(M.kopiaPunktu(r(117, 129.35, 26.4), punkt('x', 'continue', 9, 9, 26.4, 129.4, 0.8))).toBe(true);
  });
  it('prawdziwy pomiar: na liście historii (pomiar wizyty, wiersz karty) albo pomiar otwartej wizyty; punkt bez pokrycia — nie', () => {
    const dane = daneLU();
    expect(M.prawdziwyPomiar(lu3, dane)).toBe(false);
    expect(M.prawdziwyPomiar(punkt('lu-w', 'continue', 13, 5, 47.6, 160.4, 1.2), dane)).toBe(true);
    expect(M.prawdziwyPomiar(punkt('lu-k', 'continue', 10, 0, 33, 141, 0.9), dane)).toBe(true);
    expect(M.prawdziwyPomiar(punkt('lu-k', 'continue', 10, 0, 33.04, 141.05, 0.9), dane)).toBe(true);
    expect(M.prawdziwyPomiar(punkt('lu-k', 'continue', 10, 0, 33, 141.1, 0.9), dane)).toBe(false);
    // Kopie punktów (intake.history) nie są źródłem listy historii.
    expect(M.prawdziwyPomiar(lu3, { wiersze: wierszeLU() })).toBe(false);
    const otwarta = M.pomiarZSnapshotu({ user: { age: 11, ageMonths: 3, height: 142, weight: 33 } });
    expect(M.prawdziwyPomiar(lu3, { historia: [], pomiarOtwartej: otwarta })).toBe(true);
    expect(M.prawdziwyPomiar(lu3, { historia: [], pomiarOtwartej: { ...otwarta, kompletny: false } })).toBe(false);
    expect(M.prawdziwyPomiar(lu3, undefined)).toBe(false);
    // Kanał „wizyta”: zapisany wiersz otwartej wizyty się nie liczy (jego pomiar zastępuje formularz) — punkt z jego pomiaru
    // (13;5, 160,4 cm, 47,6 kg) po zmianie pomiaru w formularzu nie jest już prawdziwym pomiarem; formularz z tym samym — jest.
    const wizyta = punkt('lu-w', 'continue', 13, 5, 47.6, 160.4, 1.2);
    expect(M.prawdziwyPomiar(wizyta, { ...dane, pominWizyte: 'fikc-lu-wizyta' })).toBe(false);
    expect(M.prawdziwyPomiar(wizyta, { ...dane, pominWizyte: 'fikc-inna-wizyta' })).toBe(true);
    expect(M.prawdziwyPomiar(wizyta, { ...dane, pominWizyte: 'fikc-lu-wizyta',
      pomiarOtwartej: M.pomiarZSnapshotu({ user: { age: 13, ageMonths: 5, height: 161.2, weight: 48.3 } }) })).toBe(false);
    expect(M.prawdziwyPomiar(wizyta, { ...dane, pominWizyte: 'fikc-lu-wizyta',
      pomiarOtwartej: M.pomiarZSnapshotu({ user: { age: 13, ageMonths: 5, height: 160.4, weight: 47.6 } }) })).toBe(true);
    // Wiersze karty zaawansowanej tej samej (otwartej) wizyty liczą się jak inne — pomijany jest tylko jej pomiar.
    expect(M.prawdziwyPomiar(punkt('lu-k', 'continue', 10, 0, 33, 141, 0.9), { ...dane, pominWizyte: 'fikc-lu-wizyta' })).toBe(true);
  });
  it('kanał „wizyta”: zapisane pomiary z dwóch dni o tych samych wartościach pozostają rozdzielone na liście — pominięty jest tylko on, pomiar wcześniejszej wizyty zostaje prawdziwy (10 A) i jest „innym pomiarem” (12 A)', () => {
    // V1 (wcześniejsza, 20.11.2026) i V2 (otwarta, już zapisana przez aktora) — ten sam pomiar 13;5, 160,4 cm, 47,6 kg.
    const rowV = (visitId, dzien) => zamroz(wiersz(PID_A, visitId, 1, { user: { age: 13, ageMonths: 5, height: 160.4, weight: 47.6, measuredAtISO: dzien },
      advanced: { data: { measurements: [] } } }, { clinicalDateISO: dzien }));
    const V2 = rowV('fikc-v2', '2026-12-03'), V1 = rowV('fikc-v1', '2026-11-20');
    const PW = punkt('fikc-pw', 'continue', 13, 5, 47.6, 160.4, 1.2), L = [LU[0], PW];
    const historia = M.wierszeHistorii([V2, V1], PID_A, L);
    expect(historia.map((k) => [k.zrodlo, k.visitId, k.wiekMies, k.zrodla])).toEqual([
      ['wizyta', 'fikc-v2', 161, [{ zrodlo: 'wizyta', visitId: 'fikc-v2' }]],
      ['wizyta', 'fikc-v1', 161, [{ zrodlo: 'wizyta', visitId: 'fikc-v1' }]]]);
    expect(historia.map((k) => k.dateISO)).toEqual(['2026-12-03', '2026-11-20']);
    // Lekarz zmienia pomiar w formularzu otwartej wizyty V2 na 160,9 cm.
    const formularz = M.pomiarZSnapshotu({ user: { age: 13, ageMonths: 5, height: 160.9, weight: 47.6 } });
    const dane = { historia, pominWizyte: 'fikc-v2', pomiarOtwartej: formularz, wiersze: [] };
    expect(M.prawdziwyPomiar(PW, dane)).toBe(true);
    // Sama V2 na liście (bez V1) — pomiar pominięty, punkt nie jest prawdziwym pomiarem.
    expect(M.prawdziwyPomiar(PW, { ...dane, historia: M.wierszeHistorii([V2], PID_A, L) })).toBe(false);
    // Plan kopii przy usunięciu PW: wiersze zostają (prawdziwy pomiar), bez zdania w pasku.
    const wiersze = [{ ageMonths: 161, ageYears: 161 / 12, height: 160.4, weight: 47.6 }];
    expect(M.planKopii(wiersze, { stary: PW, nowy: null, prawdziwy: M.prawdziwyPomiar(PW, dane) })).toEqual([]);
    // 12 A: w 13;5 są dwa różne pomiary (V1 160,4 z listy i formularz 160,9) — źródło (a) bez wierszy okna.
    expect(M.kolizjaPomiaru([LU[0]], M.pomiarZPol(pola('13', '5', '160,9', '47,6')), { rodzaj: 'wsteczny', id: null, dane }))
      .toEqual({ kod: 'kolizja-pomiaru', komunikat: KOLIZJA_ROZNE('13 l. 5 mies.', '160,4', '47,6', '160,9', '47,6'), pola: POLA_KOLIZJI });
    // Wiersz bez pola zrodla (np. z innego wywołania) — jak dotąd: zrodlo i visitId.
    expect(M.prawdziwyPomiar(PW, { ...dane, historia: [{ zrodlo: 'wizyta', visitId: 'fikc-v2', wiekMies: 161, wzrost: 160.4, masa: 47.6 }] })).toBe(false);
  });
  it('12 A, kanał „wizyta”: punkt z pomiaru otwartej wizyty po poprawie pomiaru w formularzu (Q8) — edycja punktu do nowego pomiaru bez odmowy, stara kopia nie jest „innym pomiarem”', () => {
    const LW = zamroz([...structuredClone(LU), punkt('lu-w', 'continue', 13, 5, 47.6, 160.4, 1.2)]);
    const rowW = zamroz(wiersz(PID_A, 'fikc-lu-wizyta', 2, payloadLU(LW)));
    const otwarta = M.pomiarZSnapshotu({ user: { age: 13, ageMonths: 5, height: 161.2, weight: 48.3 } });
    const dane = { ...daneLU(rowW, LW), pominWizyte: 'fikc-lu-wizyta', pomiarOtwartej: otwarta,
      wiersze: [{ ageMonths: 161, height: '161.2', weight: '48.3', ghId: '', zablokowany: true }, { ageMonths: 161, height: '160.4', weight: '47.6', ghId: 'lu-w' }] };
    const p = LW[4], d = M.domyslneEdycji(p, LW);
    expect(M.kolizjaPomiaru(LW, M.pomiarZPol({ ...d, wzrost: '161,2', masa: '48,3' }), { rodzaj: 'edycja', id: 'lu-w', dane })).toBeNull();
    // Kopia starego pomiaru (lustro punktu w tabeli spożycia) — znika: w 13;5 jest już wiersz o nowych wartościach (bez dubla).
    expect(M.planKopii(dane.wiersze, { stary: p, nowy: { ...p, height: 161.2, weight: 48.3 }, prawdziwy: M.prawdziwyPomiar(p, dane) }))
      .toEqual([{ indeks: 1, akcja: 'usun' }]);
  });
});

describe('10 A — planKopii: jedna reguła „które wiersze i jak” dla obu kanałów', () => {
  const lu3 = LU[2], L = wierszeLU();
  const nowy = (zmiany) => ({ ...lu3, ...zmiany });
  it('usunięcie punktu bez pokrycia — kopia znika; prawdziwy pomiar albo brak rozstrzygnięcia — bez zmian', () => {
    expect(M.planKopii(L, { stary: lu3, nowy: null, prawdziwy: false })).toEqual([{ indeks: 5, akcja: 'usun' }]);
    expect(M.planKopii(L, { stary: lu3, nowy: null, prawdziwy: true })).toEqual([]);
    expect(M.planKopii(L, { stary: lu3, nowy: null })).toEqual([]);
    expect(M.planKopii(L, { stary: null, nowy: null, prawdziwy: false })).toEqual([]);
    expect(M.planKopii(L, { stary: LU[0], nowy: null, prawdziwy: false })).toEqual([{ indeks: 2, akcja: 'usun' }]);
    expect(M.planKopii([], { stary: lu3, nowy: null, prawdziwy: false })).toEqual([]);
    expect(M.planKopii(null, { stary: lu3, nowy: null, prawdziwy: false })).toEqual([]);
  });
  it('edycja wzrostu i masy — kopia dostaje nowe wartości; zmiana wieku — kopia przechodzi do nowego miesiąca; sama dawka — bez zmian', () => {
    expect(M.planKopii(L, { stary: lu3, nowy: nowy({ height: 143.7, weight: 34.6 }), prawdziwy: false })).toEqual([
      { indeks: 5, akcja: 'zmien', wartosci: { ageMonths: 135, ageYears: 11.25, height: 143.7, weight: 34.6 } }]);
    expect(M.planKopii(L, { stary: lu3, nowy: nowy({ ageMonths: 6 }), prawdziwy: false })).toEqual([
      { indeks: 5, akcja: 'zmien', wartosci: { ageMonths: 138, ageYears: 11.5, height: 142, weight: 33 } }]);
    expect(M.planKopii(L, { stary: lu3, nowy: nowy({ doseAbs: 1.2, dose: 1.2 / 33 }), prawdziwy: false })).toEqual([]);
    // Zmiana w granicach tolerancji też trafia do kopii (kopia = dokładnie pomiar punktu).
    expect(M.planKopii(L, { stary: lu3, nowy: nowy({ height: 142.03 }), prawdziwy: false })).toEqual([
      { indeks: 5, akcja: 'zmien', wartosci: { ageMonths: 135, ageYears: 11.25, height: 142.03, weight: 33 } }]);
    expect(M.planKopii(L, { stary: lu3, nowy: nowy({ height: 143.7 }), prawdziwy: true })).toEqual([]);
  });
  it('zmiana wieku do miesiąca z wierszem o tych samych wartościach (±0,05) — tylko usunięcie starej kopii, bez dubla', () => {
    // 10 l. 0 mies.: pomiar ręczny 141 cm, 33 kg.
    expect(M.planKopii(L, { stary: lu3, nowy: nowy({ ageYears: 10, ageMonths: 0, height: 141.03, weight: 33 }), prawdziwy: false }))
      .toEqual([{ indeks: 5, akcja: 'usun' }]);
    // Inne wartości w tym miesiącu — kopia przechodzi (odmowę daje reguła 12 A przed zapisem).
    expect(M.planKopii(L, { stary: lu3, nowy: nowy({ ageYears: 10, ageMonths: 0, height: 140, weight: 33 }), prawdziwy: false }))
      .toEqual([{ indeks: 5, akcja: 'zmien', wartosci: { ageMonths: 120, ageYears: 10, height: 140, weight: 33 } }]);
  });
  it('kopia i odrębny datowany pomiar o takich samych wartościach — poprawia wyłącznie kopię; zastosowanie przez lustraPomiaru nie zmienia wejścia', () => {
    const L2 = zamroz([...wierszeLU(), { ageMonths: 135, ageYears: 11.25, height: 142.02, weight: 33, dateISO: '2026-01-10' }]);
    expect(M.planKopii(L2, { stary: lu3, nowy: null, prawdziwy: false })).toEqual([{ indeks: 5, akcja: 'usun' }]);
    const p = zamroz({ intake: { history: L2, pal: '1.4' }, growthBasic: { name: 'x', data: { measurements: L2, sex: 'M' } }, user: { age: 13 } });
    const po = M.lustraPomiaru(p, { rodzaj: 'edycja', przed: LU, punkt: nowy({ height: 143.7 }), prawdziwy: false });
    expect(miesiaceWierszy(po.intake.history.filter((r) => r.ageMonths === 135))).toEqual([[135, 143.7, 33], [135, 142.02, 33]]);
    expect(po.intake.history[9].dateISO).toBe('2026-01-10');
    expect(po.intake.pal).toBe('1.4');
    expect(po).not.toHaveProperty('growthBasic');
    expect(p.growthBasic.data.measurements).toBe(L2);
    expect(po.user).toBe(p.user);
    expect(p.intake.history).toBe(L2);
    expect(L2[5].height).toBe(142);
    // Bez zmian w historii spożycia, z pominięciem nieaktywnej sekcji.
    const aktywne = {intake: p.intake, user: p.user};
    expect(M.lustraPomiaru(p, { rodzaj: 'wsteczny', przed: LU, punkt: nowy({ height: 143.7 }), prawdziwy: false })).toEqual(aktywne);
    expect(M.lustraPomiaru(p, { rodzaj: 'usuniecie', przed: LU, punkt: lu3, prawdziwy: true })).toEqual(aktywne);
    // Ładunek bez historii — bez zmian, bez błędu.
    const pusty = { user: { age: 13 } };
    expect(M.lustraPomiaru(pusty, { rodzaj: 'usuniecie', przed: LU, punkt: lu3, prawdziwy: false })).toBe(pusty);
  });
  it('prawdziwy pomiar w kanale „wizyta”: wiersz tabeli spożycia oznaczony jako lustro tego punktu — „odepnij” (zostaje jako zwykły pomiar) przy usunięciu i zmianie pomiaru; bez znacznika — bez zmian', () => {
    const dom = [{ ageMonths: 135, height: '142', weight: '33', ghId: 'lu-3' }, { ageMonths: 135, height: '142', weight: '33', ghId: '' },
      { ageMonths: 135, height: '142', weight: '33', ghId: 'lu-3', zablokowany: true }];
    expect(M.planKopii(dom, { stary: lu3, nowy: null, prawdziwy: true })).toEqual([{ indeks: 0, akcja: 'odepnij' }]);
    expect(M.planKopii(dom, { stary: lu3, nowy: nowy({ ageMonths: 6 }), prawdziwy: true })).toEqual([{ indeks: 0, akcja: 'odepnij' }]);
    expect(M.planKopii(dom, { stary: lu3, nowy: nowy({ doseAbs: 1.2 }), prawdziwy: true })).toEqual([]);
    expect(M.planKopii(L, { stary: lu3, nowy: null, prawdziwy: true })).toEqual([]);
    // Ładunek poprawki — rzeczywisty pomiar bez odwołania do usuniętego punktu.
    const aktywne = { intake: { history: dom } };
    const p = { ...aktywne, growthBasic: { data: { measurements: dom } } };
    const wynik = M.lustraPomiaru(p, { rodzaj: 'usuniecie', przed: LU, punkt: lu3, prawdziwy: true });
    expect(wynik).toEqual({intake: {history: [{ageMonths: 135, height: '142', weight: '33'}, dom[1], dom[2]]}});
    expect(dom[0].ghId).toBe('lu-3');
  });
  it('wiersz zablokowany (pomiar otwartej wizyty) i wiersz ze znacznikiem innego punktu — nigdy; wiersz bez wzrostu albo masy — nie jest kopią', () => {
    const dom = [{ ageMonths: 135, height: '142', weight: '33', ghId: 'lu-3' }, { ageMonths: 135, height: '142', weight: '33', ghId: '', zablokowany: true },
      { ageMonths: 135, height: '142', weight: '33', ghId: 'lu-2' }, { ageMonths: 135, height: '', weight: '33', ghId: '' }];
    expect(M.planKopii(dom, { stary: lu3, nowy: null, prawdziwy: false })).toEqual([{ indeks: 0, akcja: 'usun' }]);
  });
  it('zdanie paska potwierdzenia: tekstPotwierdzenia z kopią — dosłownie, liczby jak w liście punktów', () => {
    expect(M.zdanieKopii(lu3)).toBe('Pomiar 142,0 cm, 33,0 kg z 11 l. 3 mies. zniknie też z historii pomiarów.');
    expect(M.zdanieKopii(punkt('x', 'continue', 9, 9, 26.45, 129.4, 0.8))).toBe('Pomiar 129,4 cm, 26,45 kg z 9 l. 9 mies. zniknie też z historii pomiarów.');
    expect(M.tekstPotwierdzenia(lu3, 'browse', true)).toBe('Usunąć punkt „Kontynuacja leczenia”, 11 l. 3 mies.? Wskaźniki zostaną przeliczone. '
      + 'Pomiar 142,0 cm, 33,0 kg z 11 l. 3 mies. zniknie też z historii pomiarów.');
    expect(M.tekstPotwierdzenia(lu3, 'new', true)).toBe('Usunąć punkt „Kontynuacja leczenia”, 11 l. 3 mies.? Wskaźniki zostaną przeliczone. '
      + 'Pomiar 142,0 cm, 33,0 kg z 11 l. 3 mies. zniknie też z historii pomiarów.');
    expect(M.tekstPotwierdzenia(lu3, 'edit', false)).toBe('Usunąć punkt „Kontynuacja leczenia”, 11 l. 3 mies.? Wskaźniki zostaną przeliczone.');
    expect(T.pomiarZniknie('1', '2', '3')).toBe('Pomiar 1 cm, 2 kg z 3 zniknie też z historii pomiarów.');
    // Błąd odczytu wizyt okna przy prośbie o usunięcie (dane reguły 10 A) — odmowa „Nie usunięto: …”.
    expect(M.tekstUsuniecia(T.bladHistorii)).toBe('Nie usunięto: nie udało się odczytać historii pomiarów. Spróbuj ponownie.');
  });
});

describe('10 A — kanał „poprawka”: zbudujPoprawke poprawia kopię w tym samym ładunku', () => {
  const wiekKopii = (payload, m) => ({ intake: miesiaceWierszy(payload.intake.history.filter((r) => r.ageMonths === m)),
    basic: Object.hasOwn(payload, 'growthBasic') });
  it('(a) edycja wzrostu i masy punktu bez pokrycia — jedna kopia z nowymi wartościami w historii spożycia; reszta ładunku bez zmian', () => {
    const r = M.zbudujPoprawke(rowLU, PID_A, op.edytuj(LU, 'lu-3', { wzrost: '143,7', masa: '34,6' }), { przed: LU, wizyty: [rowLU] });
    expect(r.ok).toBe(true);
    expect(wiekKopii(r.payload, 135)).toEqual({ intake: [[135, 143.7, 34.6]], basic: false });
    expect(r.payload.intake.history.filter((r2) => r2.ageMonths === 135)[0]).toEqual({ ageMonths: 135, ageYears: 11.25, height: 143.7, weight: 34.6 });
    const bez = (p) => ({ ...p, ghTherapyPoints: null, intake: null, growthBasic: null });
    expect(bez(r.payload)).toEqual(bez(rowLU.payload));
    expect(r.payload.intake.history.filter((r2) => r2.ageMonths !== 135)).toEqual(rowLU.payload.intake.history.filter((r2) => r2.ageMonths !== 135));
    expect(rowLU.payload.intake.history[5].height).toBe(142);
  });
  it('(b) zmiana wieku — kopia w nowym miesiącu, w starym nic; (b′) do miesiąca z tym samym pomiarem — stara kopia znika, bez dubla', () => {
    const r = M.zbudujPoprawke(rowLU, PID_A, op.edytuj(LU, 'lu-3', { miesiace: '6' }), { przed: LU, wizyty: [rowLU] });
    expect(r.ok).toBe(true);
    expect(wiekKopii(r.payload, 135)).toEqual({ intake: [], basic: false });
    expect(wiekKopii(r.payload, 138)).toEqual({ intake: [[138, 142, 33]], basic: false });
    const r2 = M.zbudujPoprawke(rowLU, PID_A, op.edytuj(LU, 'lu-3', { lata: '10', miesiace: '0', wzrost: '141,0', masa: '33,0' }), { wizyty: [rowLU] });
    expect(r2.ok).toBe(true);
    expect(wiekKopii(r2.payload, 135)).toEqual({ intake: [], basic: false });
    expect(wiekKopii(r2.payload, 120)).toEqual({ intake: [[120, 141, 33]], basic: false });
    expect(r2.payload.intake.history).toHaveLength(rowLU.payload.intake.history.length - 1);
  });
  it('(c) usunięcie punktu bez pokrycia — kopia znika z historii spożycia; (d) usunięcie punktu z pomiaru wizyty — historia bez zmian', () => {
    const r = M.zbudujPoprawke(rowLU, PID_A, op.usun(LU, 'lu-3'), { przed: LU, wizyty: [rowLU] });
    expect(r.ok).toBe(true);
    expect(wiekKopii(r.payload, 135)).toEqual({ intake: [], basic: false });
    expect(r.payload.intake.history).toHaveLength(8);
    expect(r.payload).not.toHaveProperty('growthBasic');
    const LW = zamroz([...structuredClone(LU), punkt('lu-w', 'continue', 13, 5, 47.6, 160.4, 1.2)]);
    const rowW = zamroz(wiersz(PID_A, 'fikc-lu-wizyta', 2, payloadLU(LW)));
    const rw = M.zbudujPoprawke(rowW, PID_A, op.usun(LW, 'lu-w'), { przed: LW, wizyty: [rowW] });
    expect(rw.ok).toBe(true);
    expect(rw.payload.intake).toEqual(rowW.payload.intake);
    expect(rw.payload).not.toHaveProperty('growthBasic');
    // Punkt z wiersza karty zaawansowanej (10 l. 0 mies.) — też prawdziwy pomiar: wiersz zostaje jako zwykły pomiar.
    const LK = zamroz([...structuredClone(LU), punkt('lu-k', 'continue', 10, 0, 33, 141, 0.9)]);
    const rowK = zamroz(wiersz(PID_A, 'fikc-lu-wizyta', 2, payloadLU(LK)));
    const rk = M.zbudujPoprawke(rowK, PID_A, op.usun(LK, 'lu-k'), { przed: LK, wizyty: [rowK] });
    expect(rk.ok).toBe(true);
    expect(wiekKopii(rk.payload, 120)).toEqual({ intake: [[120, 141, 33]], basic: false });
  });
  it('(b″) zmiana wieku do miesiąca bieżącego pomiaru wizyty z tymi samymi wartościami — stara kopia znika z historii spożycia, bez dubla (growthBasic trzyma ten pomiar w polach bieżących, nie w measurements)', () => {
    expect(rowLU.payload.growthBasic.data.measurements.filter((r) => r.ageMonths === 161)).toEqual([]);
    const row = zamroz(wiersz(PID_A, 'fikc-lu-wizyta', 2, { ...payloadLU(), growthBasic: { data: {
      measurements: wierszeLU().slice(0, -1), currentAgeMonths: 161, currentHeight: 160.4, currentWeight: 47.6 } } }));
    const r = M.zbudujPoprawke(row, PID_A, op.edytuj(LU, 'lu-4', { lata: '13', miesiace: '5', wzrost: '160,4', masa: '47,6' }), { przed: LU, wizyty: [row] });
    expect(r.ok).toBe(true);
    expect(wiekKopii(r.payload, 147)).toEqual({ intake: [], basic: false });
    expect(wiekKopii(r.payload, 161)).toEqual({ intake: [[161, 160.4, 47.6]], basic: false });
    expect(r.payload.user).toMatchObject({age: 13, ageMonths: 5, height: 160.4, weight: 47.6});
    // Ta sama reguła w czystej funkcji dla dodatkowego pomiaru poza tablicą.
    const gb = wierszeLU().slice(0, -1), p = LU[3];
    expect(M.planKopii(gb, { stary: p, nowy: { ...p, ageYears: 13, ageMonths: 5, height: 160.4, weight: 47.6 }, prawdziwy: false,
      inne: [{ ageMonths: 161, height: 160.4, weight: 47.6 }] })).toEqual([{ indeks: 7, akcja: 'usun' }]);
    expect(M.planKopii(gb, { stary: p, nowy: { ...p, ageYears: 13, ageMonths: 5, height: 160.4, weight: 47.6 }, prawdziwy: false }))
      .toEqual([{ indeks: 7, akcja: 'zmien', wartosci: { ageMonths: 161, ageYears: 161 / 12, height: 160.4, weight: 47.6 } }]);
    // Bieżący pomiar o innych wartościach — kopia przechodzi (odmowę daje 12 A przed zapisem).
    expect(M.planKopii(gb, { stary: p, nowy: { ...p, ageYears: 13, ageMonths: 5, height: 160.4, weight: 47.6 }, prawdziwy: false,
      inne: [{ ageMonths: 161, height: 161.2, weight: 48.3 }] })[0].akcja).toBe('zmien');
  });
  it('punkt wsteczny — historia bez zmian (dodanie kopii nie tworzy)', () => {
    const r = M.zbudujPoprawke(rowLU, PID_A, op.wsteczny('11', '9', '144,6', '35,1'), { przed: LU, wizyty: [rowLU] });
    expect(r.ok).toBe(true);
    expect(r.payload.intake).toEqual(rowLU.payload.intake);
    expect(r.payload).not.toHaveProperty('growthBasic');
  });
});

describe('12 A — kolizjaPomiaru: punkt w miesiącu wieku z innym pomiarem', () => {
  const pm = (lata, miesiace, wzrost, masa) => M.pomiarZPol(pola(lata, miesiace, wzrost, masa));
  const wst = (lata, miesiace, wzrost, masa, dane = daneLU()) => M.kolizjaPomiaru(LU, pm(lata, miesiace, wzrost, masa), { rodzaj: 'wsteczny', id: null, dane });
  it('punkt wsteczny: inny pomiar z listy historii — tekst zatwierdzony; ten sam ±0,05 — bez odmowy; miesiąc bez pomiaru — bez odmowy', () => {
    expect(wst('10', '0', '140,0', '33,0')).toEqual({ kod: 'kolizja-pomiaru', komunikat: KOLIZJA_HISTORIA('10 l. 0 mies.', '141,0', '33,0'), pola: POLA_KOLIZJI });
    expect(wst('10', '0', '141,0', '32,9')).toEqual({ kod: 'kolizja-pomiaru', komunikat: KOLIZJA_HISTORIA('10 l. 0 mies.', '141,0', '33,0'), pola: POLA_KOLIZJI });
    expect(wst('13', '5', '161,0', '47,6')).toEqual({ kod: 'kolizja-pomiaru', komunikat: KOLIZJA_HISTORIA('13 l. 5 mies.', '160,4', '47,6'), pola: POLA_KOLIZJI });
    expect(wst('10', '0', '141,05', '32,95')).toBeNull();
    expect(wst('10', '0', '141,0', '33,0')).toBeNull();
    expect(wst('9', '6', '133,0', '28,0')).toBeNull();
    expect(wst('10', '0', '141,06', '33,0')).not.toBeNull();
  });
  it('punkt wsteczny: inny ręczny wiersz wzrastania spoza listy (intake.history) — wariant „Wpisz te same wartości…”', () => {
    const reczny = { ageMonths: 90, ageYears: 7.5, height: 119, weight: 22 };
    const dane = daneLU(rowLU, LU, [reczny]);
    expect(wst('7', '6', '120,0', '22,0', dane)).toEqual({ kod: 'kolizja-pomiaru', komunikat: KOLIZJA_WPISZ('7 l. 6 mies.', '119,0', '22,0'), pola: POLA_KOLIZJI });
    expect(wst('7', '6', '119,0', '22,0', dane)).toBeNull();
    // Wiersz bez wzrostu albo masy nie jest pomiarem do porównania.
    expect(wst('7', '6', '120,0', '22,0', daneLU(rowLU, LU, [{ ageMonths: 90, height: '', weight: 22 }]))).toBeNull();
    // Ten sam kolidujący pomiar na liście i w wierszu spoza listy (±0,05) — w tekście pomiar z listy.
    const tenSam = daneLU(rowLU, LU, [{ ageMonths: 120, height: 141.03, weight: 33 }]);
    expect(wst('10', '0', '140,0', '33,0', tenSam).komunikat).toBe(KOLIZJA_HISTORIA('10 l. 0 mies.', '141,0', '33,0'));
    // Dwa RÓŻNE pomiary w miesiącu (lista 141/33, wiersz spoza listy 139/33): każda wartość koliduje z którymś — wariant
    // „różne pomiary … Zmień wiek.” (pomiar z listy pierwszy), także dla wartości równej jednemu z nich (bez pętli
    // „Wybierz go z historii” ↔ drugi pomiar).
    const obie = daneLU(rowLU, LU, [{ ageMonths: 120, height: 139, weight: 33 }]);
    const ROZNE = { kod: 'kolizja-pomiaru', komunikat: KOLIZJA_ROZNE('10 l. 0 mies.', '141,0', '33,0', '139,0', '33,0'), pola: POLA_KOLIZJI };
    expect(wst('10', '0', '140,0', '33,0', obie)).toEqual(ROZNE);
    expect(wst('10', '0', '141,0', '33,0', obie)).toEqual(ROZNE);
    expect(wst('10', '0', '139,0', '33,0', obie)).toEqual(ROZNE);
  });
  it('dwa różne pomiary na liście „Wybierz z historii pomiarów” w jednym miesiącu (pomiar wizyty i wiersz karty) — wybór żadnego nie usuwa odmowy: wariant „różne pomiary”, nie „Wybierz go…”', () => {
    // 12;0: wiersz karty najnowszej wizyty 153/40 i pomiar wcześniejszej wizyty 152,4/39,5 (17.06.2025).
    const wczesniejsza = zamroz(wiersz(PID_A, 'fikc-lu-12', 1, { ...payloadLU(LU.slice(0, 1)),
      user: { age: 12, ageMonths: 0, height: 152.4, weight: 39.5, measuredAtISO: '2025-06-17' }, advanced: { data: { measurements: [] } } },
    { clinicalDateISO: '2025-06-17' }));
    const historia = M.wierszeHistorii([rowLU, wczesniejsza], PID_A, LU);
    expect(historia.filter((k) => k.wiekMies === 144).map((k) => k.tekst))
      .toEqual(['17.06.2025 · 12 l. 0 mies. · 152,4 cm · 39,5 kg', '12 l. 0 mies. · 153,0 cm · 40,0 kg']);
    const dane = { ...daneLU(), historia };
    const ROZNE = { kod: 'kolizja-pomiaru', komunikat: KOLIZJA_ROZNE('12 l. 0 mies.', '152,4', '39,5', '153,0', '40,0'), pola: POLA_KOLIZJI };
    expect(wst('12', '0', '153,0', '40,0', dane)).toEqual(ROZNE);
    expect(wst('12', '0', '152,4', '39,5', dane)).toEqual(ROZNE);
    expect(wst('12', '0', '150,0', '39,0', dane)).toEqual(ROZNE);
    // Przez zbudujPoprawke (kanał „poprawka”) — ten sam wynik.
    expect(M.zbudujPoprawke(rowLU, PID_A, op.wsteczny('12', '0', '153,0', '40,0'), { przed: LU, wizyty: [rowLU, wczesniejsza] }))
      .toEqual({ ok: false, ...ROZNE });
  });
  it('edycja: zmiana wzrostu i masy punktu bez pokrycia — bez odmowy (jego kopie nie są innym pomiarem); zmiana wieku do miesiąca z innym pomiarem — wariant', () => {
    const ed = (zmiany, dane = daneLU()) => {
      const p = LU[2], d = M.domyslneEdycji(p, LU);
      return M.kolizjaPomiaru(LU, M.pomiarZPol({ ...d, ...zmiany }), { rodzaj: 'edycja', id: 'lu-3', dane });
    };
    expect(ed({ wzrost: '143,7', masa: '34,6' })).toBeNull();
    expect(ed({ lata: '10', miesiace: '0', wzrost: '140,0' })).toEqual({ kod: 'kolizja-pomiaru', komunikat: KOLIZJA_WPISZ('10 l. 0 mies.', '141,0', '33,0'), pola: POLA_KOLIZJI });
    expect(ed({ lata: '10', miesiace: '0', wzrost: '141,0' })).toBeNull();
    // Inny pomiar w miesiącu punktu: zmiana wzrostu — odmowa; bez zmiany miesiąca, wzrostu i masy (np. dawka) — bez sprawdzenia.
    const zInnym = daneLU(rowLU, LU, [{ ageMonths: 135, height: 141, weight: 32 }]);
    expect(ed({ wzrost: '143,7' }, zInnym)).toEqual({ kod: 'kolizja-pomiaru', komunikat: KOLIZJA_WPISZ('11 l. 3 mies.', '141,0', '32,0'), pola: POLA_KOLIZJI });
    expect(ed({}, zInnym)).toBeNull();
    expect(ed({ podawana: '1,2' }, zInnym)).toBeNull();
  });
  it('edycja punktu z pomiaru wizyty (prawdziwy pomiar): zmiana wzrostu — odmowa z wariantem (pomiar wizyty zostaje innym pomiarem)', () => {
    const LW = zamroz([...structuredClone(LU), punkt('lu-w', 'continue', 13, 5, 47.6, 160.4, 1.2)]);
    const rowW = zamroz(wiersz(PID_A, 'fikc-lu-wizyta', 2, payloadLU(LW)));
    const p = LW[4], d = M.domyslneEdycji(p, LW);
    expect(M.kolizjaPomiaru(LW, M.pomiarZPol({ ...d, wzrost: '161,2' }), { rodzaj: 'edycja', id: 'lu-w', dane: daneLU(rowW, LW) }))
      .toEqual({ kod: 'kolizja-pomiaru', komunikat: KOLIZJA_WPISZ('13 l. 5 mies.', '160,4', '47,6'), pola: POLA_KOLIZJI });
  });
  it('kanał „wizyta”: zapisany wiersz otwartej wizyty pominięty, zamiast niego pomiar z formularza; bez danych — bez sprawdzenia', () => {
    const dane = { ...daneLU(), pominWizyte: 'fikc-lu-wizyta', wiersze: [] };
    // Pomiar zapisanej wizyty (13;5, 160,4) pominięty — bez innego pomiaru w 13;5.
    expect(wst('13', '5', '161,0', '47,6', dane)).toBeNull();
    const otwarta = M.pomiarZSnapshotu({ user: { age: 13, ageMonths: 5, height: 161.2, weight: 48.3 } });
    expect(wst('13', '5', '161,0', '47,6', { ...dane, pomiarOtwartej: otwarta }))
      .toEqual({ kod: 'kolizja-pomiaru', komunikat: KOLIZJA_WPISZ('13 l. 5 mies.', '161,2', '48,3'), pola: POLA_KOLIZJI });
    expect(wst('13', '5', '161,2', '48,3', { ...dane, pomiarOtwartej: otwarta })).toBeNull();
    expect(M.kolizjaPomiaru(LU, pm('13', '5', '161,0', '47,6'), { rodzaj: 'wsteczny', id: null, dane: undefined })).toBeNull();
    expect(M.kolizjaPomiaru(LU, pm('10', '0', '140,0', '33,0'), { rodzaj: 'wsteczny', id: null })).toBeNull();
    expect(M.kolizjaPomiaru()).toBeNull();
  });
  it('kolejność: w ocenWstecznego złe pola i zajęty miesiąc przed kolizją, kolizja przed programem i regułą rodzaju; w ocenEdycji program i preparat przed kolizją, kolizja przed regułą rodzaju', () => {
    const dane = daneLU();
    const ow = (lata, miesiace, wzrost, wybor = {}) => M.ocenWstecznego(LU, pm(lata, miesiace, wzrost, '33,0'), { typ: 'continue', ...SNP, podawana: '0,9', ...wybor }, dane);
    expect(ow('11', '3', '140,0')).toMatchObject({ ok: false, kod: 'zajety-miesiac' });
    expect(ow('10', '0', '')).toMatchObject({ ok: false, kod: 'wartosci' });
    const KOL = { ok: false, kod: 'kolizja-pomiaru', komunikat: KOLIZJA_HISTORIA('10 l. 0 mies.', '141,0', '33,0'), pola: POLA_KOLIZJI };
    expect(ow('10', '0', '140,0')).toEqual(KOL);
    expect(ow('10', '0', '140,0', { program: '' })).toEqual(KOL);
    expect(ow('10', '0', '140,0', { typ: 'start' })).toEqual(KOL);
    expect(ow('10', '0', '141,0')).toMatchObject({ ok: true, punkt: { ageYears: 10, ageMonths: 0, height: 141, weight: 33 } });
    // Bez kontekstu danych (np. ocena wstępna okna kanału „poprawka” przed odczytem sejfu) — bez sprawdzenia.
    expect(M.ocenWstecznego(LU, pm('10', '0', '140,0', '33,0'), { typ: 'continue', ...SNP, podawana: '0,9' })).toMatchObject({ ok: true });
    const oe = (zmiany, wybor = {}) => {
      const p = LU[2], d = M.domyslneEdycji(p, LU);
      return M.ocenEdycji(LU, 'lu-3', M.odciskPunktu(p), M.pomiarZPol({ ...d, ...zmiany }), { ...d, ...wybor }, dane);
    };
    expect(oe({ lata: '12', miesiace: '3' })).toMatchObject({ ok: false, kod: 'zajety-miesiac' });
    expect(oe({ lata: '10', miesiace: '0', wzrost: '140,0' })).toEqual({ ...KOL, komunikat: KOLIZJA_WPISZ('10 l. 0 mies.', '141,0', '33,0') });
    expect(oe({ lata: '10', miesiace: '0', wzrost: '140,0' }, { typ: 'start' })).toEqual({ ...KOL, komunikat: KOLIZJA_WPISZ('10 l. 0 mies.', '141,0', '33,0') });
    // Edycja: program i preparat sprawdzane tuż po „bez zmian” — przed kolizją (inaczej niż w punkcie wstecznym, K9′).
    expect(oe({ lata: '10', miesiace: '0', wzrost: '140,0' }, { program: '' })).toMatchObject({ ok: false, kod: 'program', pola: ['program', 'preparat'] });
    expect(oe({ wzrost: '143,7', masa: '34,6' })).toMatchObject({ ok: true, punkt: { id: 'lu-3', height: 143.7, weight: 34.6 } });
  });
  it('zbudujPoprawke: kontekst z opcje.wizyty (bez nich — sam wiersz najnowszej wizyty); odmowa przechodzi bez ładunku', () => {
    const KOL = { ok: false, kod: 'kolizja-pomiaru', komunikat: KOLIZJA_HISTORIA('10 l. 0 mies.', '141,0', '33,0'), pola: POLA_KOLIZJI };
    expect(M.zbudujPoprawke(rowLU, PID_A, op.wsteczny('10', '0', '140,0', '33,0'), { przed: LU, wizyty: [rowLU] })).toEqual(KOL);
    expect(M.zbudujPoprawke(rowLU, PID_A, op.wsteczny('10', '0', '140,0', '33,0'))).toEqual(KOL);
    // Starsza wizyta (inny pomiar 9 l. 6 mies.) w opcje.wizyty — też źródło listy historii.
    const starsza = zamroz(wiersz(PID_A, 'fikc-lu-starsza', 1, { ...payloadLU(LU.slice(0, 1)), user: { age: 9, ageMonths: 6, height: 133, weight: 28 },
      advanced: { data: { measurements: [] } } }, { clinicalDateISO: '2025-06-17' }));
    expect(M.zbudujPoprawke(rowLU, PID_A, op.wsteczny('9', '6', '134,0', '28,0'), { wizyty: [rowLU, starsza] }))
      .toEqual({ ...KOL, komunikat: KOLIZJA_HISTORIA('9 l. 6 mies.', '133,0', '28,0') });
    expect(M.zbudujPoprawke(rowLU, PID_A, op.wsteczny('9', '6', '134,0', '28,0')).ok).toBe(true);
    expect(M.zbudujPoprawke(rowLU, PID_A, op.wsteczny('9', '6', '133,0', '28,0'), { wizyty: [rowLU, starsza] }).ok).toBe(true);
    // Wiersz obcego pacjenta w opcje.wizyty nie jest źródłem.
    const obca = zamroz(wiersz(PID_B, 'fikc-lu-obca', 1, { ...payloadLU(LU), user: { age: 9, ageMonths: 6, height: 120, weight: 20 } }));
    expect(M.zbudujPoprawke(rowLU, PID_A, op.wsteczny('9', '6', '134,0', '28,0'), { wizyty: [rowLU, obca] }).ok).toBe(true);
  });
});

// Decyzja właściciela 5A13 12 (2026-12-14, plansza 5A11 — poprawka E): w otwartej wizycie zasada „jeden pomiar w jednym
// wieku” (12 A) i wyjątek „prawdziwy pomiar” (10 A) biorą kartę „Zaawansowane obliczenia wzrostowe” taką, jaka jest TERAZ na
// Starcie (dane.kartaBiezaca): zapisane wiersze karty tej wizyty i jej wizyty źródłowej (dane.kartaWizyt) ustępują bieżącej
// karcie — poprawiony wiersz liczy się nową wartością, usunięty nie blokuje. Prawdziwe kolizje — dalej odmowa. Lista
// „Wybierz z historii pomiarów” bez zmian (5A13 13). Dane FIKCYJNE jak w e2e gh-punkt-z-wiersza (Fikcyjna Zofia).
describe('5A13 12 — bieżąca karta Startu w regułach 10 A i 12 A (kanał „wizyta”, poprawka E)', () => {
  const PE = zamroz([punkt('fikc-e-1', 'start', 8, 0, 25, 122, 0.7), punkt('fikc-e-2', 'continue', 8, 6, 27, 125.5, 0.8)]);
  // Zapisana wizyta V: pomiar 9 l. 6 mies. (131,2 cm, 30,4 kg); w karcie zaawansowanej wiersz 9 l. 0 mies. 128,6 cm, 29,1 kg.
  const V = zamroz(wiersz(PID_A, 'fikc-e-v', 0, { user: { age: 9, ageMonths: 6, height: 131.2, weight: 30.4 },
    advanced: { data: { measurements: [{ ageMonths: 108, height: 128.6, weight: 29.1 }] } } }));
  const r = (m, h, wg) => ({ ageMonths: m, height: h, weight: wg, ghId: '', zablokowany: false });
  // Lekarz poprawił masę w wierszu 9 l. 0 mies. na Starcie: 29,1 → 20 kg („Zastosuj dane”); kopie wiersza (tabela spożycia,
  // tabela podstawowa, window.intakeHistory, window.basicGrowthData.measurements) — już 20 kg.
  const kopie = (masa) => [r(108, '128.6', String(masa)), r(108, '128.6', String(masa)), r(108, 128.6, masa), r(108, 128.6, masa)];
  const formularz = M.pomiarZSnapshotu({ user: { age: 9, ageMonths: 6, height: 131.2, weight: 30.4 } });
  // 'edit' — otwarta jest zapisana wizyta V; 'new' — nowa wizyta (jeszcze niezapisana) z wizytą źródłową V.
  const TRYBY = ['edit', 'new'];
  const dane = (tryb, zmiany = {}) => ({ historia: M.wierszeHistorii([V], PID_A, PE),
    pominWizyte: tryb === 'edit' ? V.visitId : 'fikc-e-nowa', pomiarOtwartej: formularz, startGotowy: true,
    kartaBiezaca: [r(108, 128.6, 20)], kartaWizyt: tryb === 'edit' ? [V.visitId] : ['fikc-e-nowa', V.visitId],
    wiersze: kopie(20), ...zmiany });
  const pm = (wzrost, masa) => M.pomiarZPol(pola('9', '0', wzrost, masa));
  const wst = (wzrost, masa, d) => M.kolizjaPomiaru(PE, pm(wzrost, masa), { rodzaj: 'wsteczny', id: null, dane: d });
  const WYBOR = { typ: 'continue', ...SNP, podawana: '0,9' };
  const ROZNE = (h2, m2) => ({ kod: 'kolizja-pomiaru', pola: POLA_KOLIZJI,
    komunikat: KOLIZJA_ROZNE('9 l. 0 mies.', '128,6', '29,1', h2, m2) });

  it('scenariusz 5A11: wiersz 9 l. 0 mies. poprawiony 29,1 → 20 kg — punkt 128,6 cm, 20 kg zapisuje się („edit” i „new”); inna masa — odmowa z bieżącą wartością 20,0', () => {
    for (const tryb of TRYBY) {
      expect(wst('128,6', '20,0', dane(tryb)), tryb).toBeNull();
      expect(M.ocenWstecznego(PE, pm('128,6', '20,0'), WYBOR, dane(tryb)), tryb)
        .toMatchObject({ ok: true, punkt: { type: 'continue', ageYears: 9, ageMonths: 0, height: 128.6, weight: 20, doseAbs: 0.9 } });
      expect(M.ocenOperacji(PE, { rodzaj: 'wsteczny', pomiar: pm('128,6', '20,0'), wybor: WYBOR, dane: dane(tryb) }, 'wizyta'), tryb)
        .toMatchObject({ ok: true });
      expect(wst('128,6', '25,0', dane(tryb)), tryb).toEqual({ kod: 'kolizja-pomiaru', pola: POLA_KOLIZJI,
        komunikat: KOLIZJA_WPISZ('9 l. 0 mies.', '128,6', '20,0') });
    }
  });
  it('wiersz usunięty z karty Startu (kopie zniknęły razem z nim) — nie blokuje', () => {
    for (const tryb of TRYBY) {
      expect(wst('128,6', '25,0', dane(tryb, { kartaBiezaca: [], wiersze: [] })), tryb).toBeNull();
      expect(M.ocenWstecznego(PE, pm('130,0', '25,0'), WYBOR, dane(tryb, { kartaBiezaca: [], wiersze: [] })).ok, tryb).toBe(true);
    }
  });
  it('dawne zachowanie bez bieżącej karty (kanał „poprawka”, formularz niegotowy) i dla karty wizyty spoza kartaWizyt — zapisany wiersz 29,1 zostaje: „dwa różne pomiary”', () => {
    for (const tryb of TRYBY) {
      expect(wst('128,6', '20,0', dane(tryb, { kartaBiezaca: null })), tryb).toEqual(ROZNE('128,6', '20,0'));
      expect(wst('128,6', '20,0', dane(tryb, { kartaWizyt: ['fikc-e-inna'] })), tryb).toEqual(ROZNE('128,6', '20,0'));
      expect(wst('128,6', '20,0', dane(tryb, { kartaWizyt: undefined })), tryb).toEqual(ROZNE('128,6', '20,0'));
    }
    // Nowa wizyta bez wizyty źródłowej w kartaWizyt (np. źródło nieodczytane) — jak dotąd.
    expect(wst('128,6', '20,0', dane('new', { kartaWizyt: ['fikc-e-nowa'] }))).toEqual(ROZNE('128,6', '20,0'));
  });
  it('prawdziwe kolizje dalej z odmową: pomiar innej zapisanej wizyty (także scalony na liście z wierszem karty tej wizyty), pomiar otwartej wizyty, inny wiersz w tym samym wieku', () => {
    // Wcześniejsza wizyta V0 zmierzyła w 9 l. 0 mies. 128,6 cm, 29,1 kg — na liście jeden wiersz o źródłach V0 i karty V.
    const V0 = zamroz(wiersz(PID_A, 'fikc-e-v0', 0, { user: { age: 9, ageMonths: 0, height: 128.6, weight: 29.1 },
      advanced: { data: { measurements: [] } } }, { clinicalDateISO: '2025-12-17' }));
    const historia = M.wierszeHistorii([V, V0], PID_A, PE);
    expect(historia.filter((k) => k.wiekMies === 108).map((k) => k.zrodla))
      .toEqual([[{ zrodlo: 'wizyta', visitId: 'fikc-e-v0' }, { zrodlo: 'karta', visitId: 'fikc-e-v' }]]);
    for (const tryb of TRYBY) {
      expect(wst('128,6', '20,0', dane(tryb, { historia })), tryb).toEqual(ROZNE('128,6', '20,0'));
      // Pomiar otwartej wizyty w tym wieku (formularz 9 l. 0 mies.) inny niż wiersz karty.
      const otwarta = M.pomiarZSnapshotu({ user: { age: 9, ageMonths: 0, height: 128.6, weight: 22 } });
      expect(wst('128,6', '20,0', dane(tryb, { pomiarOtwartej: otwarta })), tryb).toEqual({ kod: 'kolizja-pomiaru', pola: POLA_KOLIZJI,
        komunikat: KOLIZJA_ROZNE('9 l. 0 mies.', '128,6', '20,0', '128,6', '22,0') });
      // Drugi wiersz bieżącej karty w tym samym wieku.
      expect(wst('128,6', '20,0', dane(tryb, { kartaBiezaca: [r(108, 128.6, 20), r(108, 128.6, 22)] })), tryb)
        .toEqual({ kod: 'kolizja-pomiaru', pola: POLA_KOLIZJI, komunikat: KOLIZJA_ROZNE('9 l. 0 mies.', '128,6', '20,0', '128,6', '22,0') });
      // Wiersz historii spoza karty (np. ręczny wiersz tabeli spożycia) — przy usuniętym wierszu karty: „Wpisz te same…”.
      expect(wst('128,6', '20,0', dane(tryb, { kartaBiezaca: [], wiersze: [r(108, '128.6', '22')] })), tryb)
        .toEqual({ kod: 'kolizja-pomiaru', pola: POLA_KOLIZJI, komunikat: KOLIZJA_WPISZ('9 l. 0 mies.', '128,6', '22,0') });
    }
  });
  it('„Edytuj” punktu 20 → 21 po poprawie wiersza na 21 zapisuje się; przy wierszu 20 — odmowa z 20,0', () => {
    const PX = punkt('fikc-e-3', 'continue', 9, 0, 20, 128.6, 0.9), LX = zamroz([...PE, PX]);
    const daneX = (tryb, masa) => dane(tryb, { historia: M.wierszeHistorii([V], PID_A, LX), kartaBiezaca: [r(108, 128.6, masa)], wiersze: kopie(masa) });
    const d = M.domyslneEdycji(PX, LX), pomiar21 = M.pomiarZPol({ ...d, masa: '21,0' });
    for (const tryb of TRYBY) {
      expect(M.kolizjaPomiaru(LX, pomiar21, { rodzaj: 'edycja', id: PX.id, dane: daneX(tryb, 21) }), tryb).toBeNull();
      expect(M.ocenEdycji(LX, PX.id, M.odciskPunktu(PX), pomiar21, d, daneX(tryb, 21)), tryb)
        .toMatchObject({ ok: true, punkt: { id: PX.id, ageYears: 9, ageMonths: 0, height: 128.6, weight: 21 } });
      expect(M.kolizjaPomiaru(LX, pomiar21, { rodzaj: 'edycja', id: PX.id, dane: daneX(tryb, 20) }), tryb)
        .toEqual({ kod: 'kolizja-pomiaru', pola: POLA_KOLIZJI, komunikat: KOLIZJA_WPISZ('9 l. 0 mies.', '128,6', '20,0') });
    }
  });
  it('10 A: prawdziwy pomiar z bieżącej karty — punkt 29,1 (wartość sprzed poprawki) nie jest, punkt 20 jest; plan kopii przy usunięciu', () => {
    const P29 = punkt('fikc-e-29', 'continue', 9, 0, 29.1, 128.6, 0.9), P20 = punkt('fikc-e-20', 'continue', 9, 0, 20, 128.6, 0.9);
    for (const tryb of TRYBY) {
      expect(M.prawdziwyPomiar(P29, dane(tryb)), tryb).toBe(false);
      expect(M.prawdziwyPomiar(P20, dane(tryb)), tryb).toBe(true);
      // Bez bieżącej karty — jak dotąd (zapisany wiersz karty 29,1).
      expect(M.prawdziwyPomiar(P29, dane(tryb, { kartaBiezaca: null })), tryb).toBe(true);
      expect(M.prawdziwyPomiar(P20, dane(tryb, { kartaBiezaca: null })), tryb).toBe(false);
      expect(M.planKopii(kopie(29.1), { stary: P29, nowy: null, prawdziwy: M.prawdziwyPomiar(P29, dane(tryb)) }), tryb)
        .toEqual([0, 1, 2, 3].map((indeks) => ({ indeks, akcja: 'usun' })));
      expect(M.planKopii(kopie(20), { stary: P20, nowy: null, prawdziwy: M.prawdziwyPomiar(P20, dane(tryb)) }), tryb).toEqual([]);
    }
  });
  it('wierszeKartyStartu: wiersze karty (kolektor aplikacji albo pola) bez wierszy punktów GH (ghSync, ghId) i bez wieku; wiersz niepełny nie jest pomiarem', () => {
    const z = (m, h, wg) => ({ ageMonths: m, height: h, weight: wg, ghId: '', zablokowany: false });
    expect(M.wierszeKartyStartu([
      { ageYears: 9, ageMonths: 108, height: 128.6, weight: 20, boneAgeYears: null, ghSync: false, ghId: null, domIndex: 0 },
      { ageYears: 8, ageMonths: 96, height: 122, weight: 25, ghSync: true, ghId: 'fikc-e-1' },
      { ageYears: 8.5, ageMonths: 102, height: 125.5, weight: 27, ghSync: false, ghId: 'fikc-e-2' },
      { ageMonths: 104, height: 126, weight: 26, ghSync: true, ghId: '' },
      { ageMonths: null, height: '', weight: '' },
      { ageMonths: 110, height: '130.1', weight: '', ghSync: false, ghId: '' },
      { ageYears: 9.25, height: 129, weight: 21 },
      null, 'fikc',
    ])).toEqual([z(108, 128.6, 20), z(110, '130.1', ''), z(111, 129, 21)]);
    expect(M.wierszeKartyStartu(null)).toEqual([]);
    // Wiersz niepełny (bez masy) nie koliduje.
    expect(M.kolizjaPomiaru(PE, M.pomiarZPol(pola('9', '2', '131,0', '21,0')), { rodzaj: 'wsteczny', id: null,
      dane: dane('edit', { kartaBiezaca: M.wierszeKartyStartu([{ ageMonths: 110, height: 130.1, weight: null }]) }) })).toBeNull();
  });

  // Przegląd poprawki E (2026-12-14): odczyt bieżącej karty (kartaStartu) na prawdziwym module w oknie z atrapą dokumentu.
  // Źródło podstawowe — kolektor aplikacji collectAdvancedMeasurements(false) (app.js); zapas, gdy strony go nie ma — pola
  // wierszy '#advMeasurements .measure-row' (wierszKartyZaawansowanej): miesiąc wieku jak kolektor, bez wierszy punktów GH
  // (data-gh-id, data-gh-sync="true") i bez wierszy bez wieku. Brak karty w dokumencie albo błąd odczytu — null (zachowanie
  // sprzed poprawki: zapisane wiersze karty zostają).
  describe('kartaStartu — kolektor aplikacji, zapas z pól karty, brak karty i błąd odczytu', () => {
    // Atrapa wiersza karty: pola .adv-age-years, .adv-age-months, .adv-height, .adv-weight i atrybuty wiersza.
    const wierszDom = (lata, mies, wzrost, masa, atrybuty = {}) => {
      const pola = { '.adv-age-years': lata, '.adv-age-months': mies, '.adv-height': wzrost, '.adv-weight': masa };
      return { querySelector: (sel) => (sel in pola ? { value: pola[sel] } : null),
        getAttribute: (nazwa) => (nazwa in atrybuty ? atrybuty[nazwa] : null) };
    };
    // Świeży moduł w oknie z dokumentem, który po wczytaniu skryptów ma (albo nie ma) kartę; zapytania — selektory
    // querySelectorAll od chwili po wczytaniu (przy wczytaniu dokument jest pusty, jak w pozostałych testach pliku).
    const modulZKarta = (wierszeDom, { karta = true, blad = false, kolektor } = {}) => {
      const stan = { wczytany: false }, zapytania = [];
      const document = { readyState: 'complete', querySelector: () => null, addEventListener: () => {},
        getElementById: (id) => (stan.wczytany && karta && id === 'advMeasurements' ? { id } : null),
        querySelectorAll: (sel) => {
          if (!stan.wczytany) return [];
          zapytania.push(sel);
          if (blad) throw new Error('fikcyjny błąd odczytu');
          return sel === '#advMeasurements .measure-row' ? wierszeDom : [];
        } };
      const { w: x } = okno(kolektor ? { document, collectAdvancedMeasurements: kolektor } : { document });
      stan.wczytany = true;
      return { M2: x.VildaGhPunktyKarta.model, zapytania };
    };
    const z = (m, h, wg) => ({ ageMonths: m, height: h, weight: wg, ghId: '', zablokowany: false });
    const WIERSZE_DOM = [
      wierszDom('9', '0', '128.6', '20'),
      wierszDom('8', '0', '122', '25', { 'data-gh-id': 'fikc-e-1', 'data-gh-sync': 'true' }),
      wierszDom('8', '6', '125.5', '27', { 'data-gh-id': 'fikc-e-2' }),
      wierszDom('8', '8', '126', '26', { 'data-gh-sync': 'true' }),
      wierszDom('8', '10', '127', '26,5', { 'data-gh-sync': 'false' }),
      wierszDom('', '', '130', '28'),
      wierszDom('9', '2', '130,1', ''),
      wierszDom('', '7', '70', '8'),
      wierszDom('9', '13', '133', '31'),
    ];

    it('zapas bez kolektora: pola wierszy karty — miesiąc wieku jak kolektor, bez wierszy punktów GH i bez wieku', () => {
      const { M2, zapytania } = modulZKarta(WIERSZE_DOM);
      expect(M2.kartaStartu()).toEqual([z(108, '128.6', '20'), z(106, '127', '26,5'), z(110, '130,1', ''), z(7, '70', '8'),
        z(121, '133', '31')]);
      expect(zapytania).toContain('#advMeasurements .measure-row');
      // Wiersz z zapasu działa w regule 12 A jak wiersz z kolektora: poprawiony wiersz 9 l. 0 mies. (20 kg) — punkt
      // 128,6 cm, 20 kg bez odmowy, inna masa — odmowa z bieżącą wartością.
      for (const tryb of TRYBY) {
        expect(wst('128,6', '20,0', dane(tryb, { kartaBiezaca: M2.kartaStartu() })), tryb).toBeNull();
        expect(wst('128,6', '25,0', dane(tryb, { kartaBiezaca: M2.kartaStartu() })), tryb).toEqual({ kod: 'kolizja-pomiaru',
          pola: POLA_KOLIZJI, komunikat: KOLIZJA_WPISZ('9 l. 0 mies.', '128,6', '20,0') });
      }
    });
    it('kolektor aplikacji ma pierwszeństwo: wołany z false, pola wierszy nieczytane', () => {
      const wywolania = [];
      const kolektor = (...args) => {
        wywolania.push(args);
        return [{ ageYears: 9, ageMonths: 108, height: 128.6, weight: 20, ghSync: false, ghId: null, domIndex: 0 },
          { ageYears: 8, ageMonths: 96, height: 122, weight: 25, ghSync: true, ghId: 'fikc-e-1', domIndex: 1 }];
      };
      const { M2, zapytania } = modulZKarta(WIERSZE_DOM, { kolektor });
      expect(M2.kartaStartu()).toEqual([z(108, 128.6, 20)]);
      expect(wywolania).toEqual([[false]]);
      expect(zapytania).not.toContain('#advMeasurements .measure-row');
    });
    it('bez karty w dokumencie, przy błędzie odczytu albo wyniku kolektora innym niż tablica — null', () => {
      expect(modulZKarta(WIERSZE_DOM, { karta: false }).M2.kartaStartu()).toBeNull();
      expect(modulZKarta(WIERSZE_DOM, { karta: false, kolektor: () => [{ ageMonths: 108, height: 128.6, weight: 20 }] })
        .M2.kartaStartu()).toBeNull();
      expect(modulZKarta(WIERSZE_DOM, { blad: true }).M2.kartaStartu()).toBeNull();
      expect(modulZKarta(WIERSZE_DOM, { kolektor: () => { throw new Error('fikcyjny błąd kolektora'); } }).M2.kartaStartu()).toBeNull();
      expect(modulZKarta(WIERSZE_DOM, { kolektor: () => null }).M2.kartaStartu()).toBeNull();
      // Pusta karta (wszystkie wiersze usunięte) — pusta tablica, nie null: zapisane wiersze karty ustępują.
      expect(modulZKarta([]).M2.kartaStartu()).toEqual([]);
    });
  });
});

describe('rata 3 — wierszeHistorii („Wybierz z historii pomiarów”, decyzje P-1, P-2)', () => {
  const kontekstBk = (years, atAgeMonths) => ({ version: 1, current: { years, atAgeMonths, source: 'measured' }, last: null });
  const vA2 = wiersz(PID_A, 'fikc-a2', 2, {
    user: { age: 9, ageMonths: 9, height: 129, weight: 26.4, measuredAtISO: '2026-06-17' },
    advanced: { boneAgeContext: kontekstBk(8.5, 117), data: { measurements: [
      { ageMonths: 87, height: 118.9, weight: 20.6, boneAgeYears: 6.5, dateISO: '2025-03-17' },
      { ageMonths: 102, height: 123.5, weight: 24.1 },
      { ageMonths: 117, height: 129, weight: 26.4 },
      { ageMonths: 96, height: 120, weight: 23, ghSync: true, ghId: 'r1-3' },
      { ageMonths: 108, height: 127, weight: 25.5, ghId: 'fikc-gh' },
      { ageMonths: 0, height: 100, weight: 15 }, null,
      { ageYears: 9.25, height: 126, weight: 25 },
    ] } },
    intake: { history: [{ ageMonths: 93, height: 119.9, weight: 21.5 }] },
    growthBasic: { data: { measurements: [{ ageMonths: 81, height: 115, weight: 19 }] } },
  });
  const vA1 = wiersz(PID_A, 'fikc-a1', 1, { user: { age: 9, ageMonths: 3, height: 125.9, weight: 25.1 },
    advanced: { boneAgeContext: kontekstBk(7.9, 100) } }, { clinicalDateISO: '2025-12-17' });
  const vA0 = wiersz(PID_A, 'fikc-a0', 1, { user: { age: 8, ageMonths: 6, height: 123.5, weight: 24.1, measuredAtISO: '2025-06-17' } },
    { clinicalDateISO: '2025-06-17' });
  const kosz = wiersz(PID_A, 'fikc-kosz', 1, { _visitTrashGroup: 'g', user: { age: 8, ageMonths: 1, height: 121, weight: 23.5 } });
  const obcy = wiersz(PID_B, 'fikc-b1', 1, { user: { age: 7, ageMonths: 4, height: 117, weight: 20 } });
  const mieszany = { ...wiersz(PID_A, 'fikc-a9', 1, { user: { age: 7, ageMonths: 5, height: 117.5, weight: 20.2 } }) };
  mieszany.payload = { ...mieszany.payload, visit: { ...mieszany.payload.visit, patientId: PID_B } };
  const WIZYTY = zamroz([vA2, vA1, vA0, kosz, obcy, mieszany]);
  // Źródła scalonego wiersza (ten sam miesiąc, wzrost i masa z kilku miejsc) — w kolejności (reguła 10 A i 12 A).
  const Z = (zrodlo, visitId) => ({ zrodlo, visitId });
  const OCZEKIWANE = [
    { zrodlo: 'wizyta', visitId: 'fikc-a2', zrodla: [Z('wizyta', 'fikc-a2'), Z('karta', 'fikc-a2')], dataISO: '2026-06-17', dateISO: '2026-06-17', wiekMies: 117, wzrost: 129, masa: 26.4, wiekKostny: 8.5, zajety: true,
      powod: ZAJETY_WIEK('9 l. 9 mies.'), tekst: '17.06.2026 · 9 l. 9 mies. · 129,0 cm · 26,4 kg · wiek kostny 8,5 l.',
      pola: { lata: '9', miesiace: '9', wzrost: '129,0', masa: '26,4', wiekKostny: '8,5' } },
    { zrodlo: 'wizyta', visitId: 'fikc-a1', zrodla: [Z('wizyta', 'fikc-a1')], dataISO: '2025-12-17', wiekMies: 111, wzrost: 125.9, masa: 25.1, wiekKostny: null, zajety: true,
      powod: ZAJETY_WIEK('9 l. 3 mies.'), tekst: '17.12.2025 · 9 l. 3 mies. · 125,9 cm · 25,1 kg',
      pola: { lata: '9', miesiace: '3', wzrost: '125,9', masa: '25,1', wiekKostny: '' } },
    { zrodlo: 'karta', visitId: 'fikc-a2', zrodla: [Z('karta', 'fikc-a2')], dataISO: null, wiekMies: 111, wzrost: 126, masa: 25, wiekKostny: null, zajety: true,
      powod: ZAJETY_WIEK('9 l. 3 mies.'), tekst: '9 l. 3 mies. · 126,0 cm · 25,0 kg', pola: { lata: '9', miesiace: '3', wzrost: '126,0', masa: '25,0', wiekKostny: '' } },
    { zrodlo: 'wizyta', visitId: 'fikc-a0', zrodla: [Z('wizyta', 'fikc-a0'), Z('karta', 'fikc-a2')], dataISO: '2025-06-17', dateISO: '2025-06-17', wiekMies: 102, wzrost: 123.5, masa: 24.1, wiekKostny: null, zajety: false,
      powod: null, tekst: '17.06.2025 · 8 l. 6 mies. · 123,5 cm · 24,1 kg', pola: { lata: '8', miesiace: '6', wzrost: '123,5', masa: '24,1', wiekKostny: '' } },
    { zrodlo: 'karta', visitId: 'fikc-a2', zrodla: [Z('karta', 'fikc-a2')], dataISO: '2025-03-17', dateISO: '2025-03-17', wiekMies: 87, wzrost: 118.9, masa: 20.6, wiekKostny: 6.5, zajety: false,
      powod: null, tekst: '17.03.2025 · 7 l. 3 mies. · 118,9 cm · 20,6 kg · wiek kostny 6,5 l.', pola: { lata: '7', miesiace: '3', wzrost: '118,9', masa: '20,6', wiekKostny: '6,5' } },
  ];
  it('pomiary wizyt i wiersze karty zaawansowanej NAJNOWSZEJ wizyty; bez luster GH, kosza, obcego pacjenta i wizyty obcego', () => {
    expect(M.wierszeHistorii(WIZYTY, PID_A, R1)).toEqual(OCZEKIWANE);
  });
  it('to samo z modelem porównania wizyt (najnowsza = pierwsza z datą kliniczną), także gdy przed nią jest wizyta bez daty', () => {
    const x = okno({ __VILDA_HOME_GABINET_PREVIEW__: true }).w;
    loadBrowserScript('vilda_home_visit_comparison_model.js', x);
    expect(x.VildaGhPunktyKarta.model.wierszeHistorii(WIZYTY, PID_A, R1)).toEqual(OCZEKIWANE);
    const bezDaty = wiersz(PID_A, 'fikc-stara', 1, { user: { age: 6, ageMonths: 0, height: 112, weight: 18 },
      advanced: { data: { measurements: [{ ageMonths: 70, height: 111, weight: 17.5 }] } } }, { origin: 'legacy-inferred', clinicalDateISO: null });
    const wynik = x.VildaGhPunktyKarta.model.wierszeHistorii([bezDaty, ...WIZYTY], PID_A, R1);
    expect(wynik.map((r) => r.wiekMies)).toEqual([117, 111, 111, 102, 87, 72]);
    expect(wynik.some((r) => r.wiekMies === 70)).toBe(false);
  });
  it('wiersz obcego pacjenta w danych wejściowych — pominięty (także jedyny); pid pusty — nic', () => {
    expect(M.wierszeHistorii([obcy], PID_A, R1)).toEqual([]);
    expect(M.wierszeHistorii([mieszany], PID_A, R1)).toEqual([]);
    expect(M.wierszeHistorii(WIZYTY, '', R1)).toEqual([]);
    expect(M.wierszeHistorii(WIZYTY, PID_B, []).map((r) => r.tekst)).toEqual(['17.06.2026 · 7 l. 4 mies. · 117,0 cm · 20,0 kg']);
    expect(M.wierszeHistorii(null, PID_A, R1)).toEqual([]);
  });
  it('data wiersza: data pomiaru wizyty, a gdy jej nie ma albo nie jest dniem kalendarza — data wizyty; bez obu — bez daty', () => {
    const v = (measuredAtISO, clinicalDateISO) => wiersz(PID_A, 'fikc-d', 1, { user: { age: 7, ageMonths: 1, height: 116, weight: 19.5,
      measuredAtISO } }, { clinicalDateISO });
    expect(M.wierszeHistorii([v('2026-02-30', '2026-03-02')], PID_A, [])[0].tekst).toBe('02.03.2026 · 7 l. 1 mies. · 116,0 cm · 19,5 kg');
    expect(M.wierszeHistorii([v('2026-02-28', '2026-03-02')], PID_A, [])[0].dataISO).toBe('2026-02-28');
    expect(M.wierszeHistorii([v(null, '2026-13-01')], PID_A, [])[0]).toMatchObject({ dataISO: null, tekst: '7 l. 1 mies. · 116,0 cm · 19,5 kg' });
  });
  it('data wizyty jak model porównania wizyt: wizyta odtworzona z dawnych zapisów z datą zapisu danych — bez daty (nie data pomiaru)', () => {
    const x = okno({ __VILDA_HOME_GABINET_PREVIEW__: true }).w;
    loadBrowserScript('vilda_home_visit_comparison_model.js', x);
    const CMP = x.VildaHomeVisitComparisonModel;
    const v = (extra, user = {}) => wiersz(PID_A, 'fikc-l', 1, { user: { age: 6, ageMonths: 2, height: 113, weight: 18.4, ...user } },
      { clinicalDateISO: '2026-11-30', ...extra });
    const przypadki = [
      [v({ origin: 'legacy-inferred', dateSource: 'savedAt' }), null],
      [v({ origin: 'legacy-inferred', dateSource: 'timestamp' }), null],
      [v({ origin: 'legacy-inferred', dateSource: 'measuredAt' }), '2026-11-30'],
      [v({ origin: 'legacy-inferred', dateSource: 'savedAt' }, { measuredAtISO: '2020-04-01' }), '2020-04-01'],
      [v({ origin: 'explicit' }), '2026-11-30'],
      [v({ origin: 'explicit' }, { measuredAtISO: '2026-11-28' }), '2026-11-28'],
    ];
    for (const [row, data] of przypadki) {
      const r = M.wierszeHistorii([row], PID_A, [])[0];
      expect(r.dataISO, JSON.stringify([row.origin, row.dateSource, row.payload.user.measuredAtISO])).toBe(data);
      // Różnicowo z modelem porównania: data pomiaru, inaczej data wizyty potwierdzona albo z daty pomiaru (clinicalDate).
      expect(r.dataISO).toBe((/^\d{4}-\d\d-\d\d$/.test(row.payload.user.measuredAtISO || '') ? row.payload.user.measuredAtISO : null) || CMP.clinicalDate(row));
    }
    expect(M.wierszeHistorii([przypadki[0][0]], PID_A, [])[0].tekst).toBe('6 l. 2 mies. · 113,0 cm · 18,4 kg');
  });
  it('wiersze karty zaawansowanej z prawdziwym znacznikiem ghSync (1, „true”) — pominięte jak lustra GH (normalizatory aplikacji: !!ghSync)', () => {
    const v = wiersz(PID_A, 'fikc-g', 1, { user: { age: 9, ageMonths: 0, height: 128, weight: 26 },
      advanced: { data: { measurements: [{ ageMonths: 98, height: 120.4, weight: 23.2, ghSync: 1 },
        { ageMonths: 99, height: 120.6, weight: 23.3, ghSync: 'true' }, { ageMonths: 97, height: 120.2, weight: 23.1, ghSync: false },
        { ageMonths: 96, height: 120, weight: 23, ghSync: 0 }] } } });
    expect(M.wierszeHistorii([v], PID_A, []).map((r) => r.zrodlo + ':' + r.wiekMies)).toEqual(['wizyta:108', 'karta:97', 'karta:96']);
  });
  it('wiek kostny wizyty tylko z kontekstu badania z miesiąca pomiaru: dawny format (boneAgeYears bez kontekstu) — bez wieku kostnego', () => {
    const user = { age: 9, ageMonths: 0, height: 128, weight: 26 };
    const dawna = wiersz(PID_A, 'fikc-bk', 1, { user, advanced: { boneAgeYears: 6 } });
    expect(M.wierszeHistorii([dawna], PID_A, [])[0]).toMatchObject({ wiekMies: 108, wiekKostny: null, pola: { wiekKostny: '' } });
    // Pomiar OTWARTEJ wizyty — ta sama reguła (P-WIEK-KOSTNY-ODCZYT): wartość bez czasu oznaczenia nie jest badaniem tej wizyty.
    expect(M.pomiarZSnapshotu({ user, advanced: { boneAgeYears: 6 } }).wiekKostny).toBeNull();
    // Kontekst z miesiąca pomiaru — także zapisany w advanced.data.
    const zKontekstem = wiersz(PID_A, 'fikc-bk2', 1, { user, advanced: { boneAgeYears: 6, data: { boneAgeContext: kontekstBk(7.5, 108) } } });
    expect(M.wierszeHistorii([zKontekstem], PID_A, [])[0].wiekKostny).toBe(7.5);
    const innyMiesiac = wiersz(PID_A, 'fikc-bk3', 1, { user, advanced: { boneAgeYears: 6, boneAgeContext: kontekstBk(7.5, 102) } });
    expect(M.wierszeHistorii([innyMiesiac], PID_A, [])[0].wiekKostny).toBeNull();
  });
  it('zajęty miesiąc liczony na liście po zmianie z wyłączeniem edytowanego punktu (opcje.pomin)', () => {
    const r = M.wierszeHistorii(WIZYTY, PID_A, R1, { pomin: 'r1-7' });
    expect(r[0]).toMatchObject({ wiekMies: 117, zajety: false, powod: null });
    expect(M.wierszeHistorii(WIZYTY, PID_A, [])[0]).toMatchObject({ zajety: false });
  });
});

describe('rata 3 — gospodarz: wspólny punkt z wersją pokazaną a rejestr własnych zmian Karty (sharesGhPoint, sonda K0 C2)', () => {
  const kontekst = vm.createContext({});
  vm.runInContext(`${funkcjaT('ghPointKey')}\n${funkcjaT('sameGhList')}\n${funkcjaT('sharesGhPoint')}`, kontekst);
  const s = (working, shown, own) => kontekst.sharesGhPoint(working, shown, own);
  const P1 = R1[0], P2 = R1[1], P3 = R1[2];
  const obcy = id => punkt(id, 'continue', 8, 1, 23, 120, 0.6, { program: 'SNP' });
  it('bez rejestru — jak dotąd: co najmniej jeden wspólny punkt, wersja pokazana bez punktów nic nie wymaga', () => {
    expect(s([P1, P2], [P1, P2, P3])).toBe(true);
    expect(s([obcy('fikc-x')], [P1])).toBe(false);
    expect(s([], [P1])).toBe(false);
    expect(s([obcy('fikc-x')], [])).toBe(true);
    expect(s([obcy('fikc-x')], [{ ...P1, id: '' }, null])).toBe(true);
  });
  it('Karta usunęła jedyny punkt wersji pokazanej: lista robocza musi być DOKŁADNIE ostatnią listą Karty', () => {
    const own = { usuniete: [String(P1.id)], lista: [] };
    expect(s([], [P1], own)).toBe(true);
    // Obca lista z identyfikatorem usuniętego punktu albo z innym punktem — nadal brak wspólnego punktu (stan 6).
    expect(s([{ ...P1, weight: 99 }], [P1], own)).toBe(false);
    expect(s([P1], [P1], own)).toBe(false);
    expect(s([obcy('fikc-x')], [P1], own)).toBe(false);
    const own2 = { usuniete: [String(P1.id)], lista: [P2] };
    expect(s([P2], [P1], own2)).toBe(true);
    expect(s([{ ...P2, weight: 30 }], [P1], own2)).toBe(false);
    expect(s([P2, obcy('fikc-y')], [P1], own2)).toBe(false);
  });
  it('Karta usunęła część punktów: pozostałe punkty wersji pokazanej wymagają wspólnego punktu jak dotąd', () => {
    const own = { usuniete: [String(P1.id)], lista: [P2, P3] };
    expect(s([P2, P3], [P1, P2, P3], own)).toBe(true);
    expect(s([P3], [P1, P2, P3], own)).toBe(true);
    expect(s([obcy('fikc-x')], [P1, P2, P3], own)).toBe(false);
    // Obca lista z samym identyfikatorem usuniętego punktu — odrzucona (bez rejestru byłaby przyjęta).
    expect(s([{ ...P1, weight: 99 }], [P1, P2, P3], own)).toBe(false);
    expect(s([{ ...P1, weight: 99 }], [P1, P2, P3])).toBe(true);
  });
  it('rejestr bez listy albo bez usuniętych: brak wyjątku, zachowanie jak bez rejestru', () => {
    expect(s([P1], [P1], { usuniete: [], lista: [P1] })).toBe(true);
    expect(s([], [P1], { usuniete: undefined, lista: undefined })).toBe(false);
    expect(s([], [P1], { usuniete: [String(P1.id)] })).toBe(true);
  });
});

describe('rata 3 — rejestr własnych zmian modułu (wlasneZmiany): bez zmiany Karty — zawsze null', () => {
  it('nowy moduł, dowolny pacjent, wizyta, tryb i wersja — null (rejestr zapisuje wyłącznie zapis zmiany w oknie Karty)', () => {
    expect(typeof K.wlasneZmiany).toBe('function');
    for (const args of [['fikc-pacjent-A', 'fikc-wizyta', 'new', 'src:fikc'], ['fikc-pacjent-A', 'fikc-wizyta', 'edit', 'rev:0'], [null, null, null, null]]) {
      expect(K.wlasneZmiany(...args)).toBeNull();
    }
  });
});

// Recenzja raty 3: tożsamość (ustalenia D, G1–G8) i rozdział rodzaju operacji okna — każde w jednym miejscu źródła, żeby zmiana
// reguły nie ominęła żadnego kanału. Testy na źródle modułu (funkcje okna nie są eksportowane) i na eksporcie zbudujPoprawke.
describe('rata 3 — jedno miejsce reguł: tożsamość okna, kanałów i aktora; rozdział rodzaju operacji', () => {
  const zrodlo = fs.readFileSync(new URL('../../vilda_gh_punkty_karta.js', import.meta.url), 'utf8');
  const cialo = nazwa => {
    const start = zrodlo.indexOf('function ' + nazwa + '(');
    expect(start, nazwa).toBeGreaterThan(0);
    const koniec = zrodlo.indexOf('\n  }\n', start);
    return zrodlo.slice(start, koniec);
  };
  const ile = (tekst, wzor) => tekst.split(wzor).length - 1;
  it('sejf, konto i sesja synchronizacji sprawdzane wyłącznie w tenSamSejf; panel pacjenta wyłącznie w panelPacjenta (w try)', () => {
    expect(ile(zrodlo, 'assertSyncOperationSession(K.token)')).toBe(1);
    expect(cialo('tenSamSejf')).toContain('assertSyncOperationSession(K.token)');
    expect(ile(zrodlo, '.wlasciciel()')).toBe(1);
    expect(ile(zrodlo, '.nieaktualny()')).toBe(1);
    const panel = cialo('panelPacjenta');
    expect(panel).toMatch(/try \{[\s\S]*\.nieaktualny\(\)[\s\S]*\.wlasciciel\(\)[\s\S]*\} catch \(e\) \{ return null; \}/);
  });
  it('okno raty 2 i kanał „wizyta” (tozsamoscOkna), kanał „poprawka”, historia i przeładowanie (tenSamPacjent), aktor (tozsamoscAktoraStan) — przez wspólne funkcje', () => {
    expect(cialo('tenSamPacjent')).toMatch(/tenSamSejf\(K\)[\s\S]*pacjentKarty\(\) !== K\.pid[\s\S]*panelPacjenta\(K\.pid\) === true/);
    expect(cialo('tozsamoscOkna')).toContain('if (!tenSamPacjent(K, true)) return \'obcy\';');
    expect(cialo('tozsamoscPoprawki')).toContain('if (!tenSamPacjent(K, true)) return \'obcy\';');
    expect(cialo('tozsamoscHistorii')).toContain('return tenSamPacjent(o.K, true);');
    const aktor = cialo('tozsamoscAktoraStan');
    expect(aktor).toContain('if (!tenSamPacjent(K, false)) return \'obcy\';');
    expect(aktor).toContain('panelPacjenta(K.pid)');
    // Po await przeładowania (ustalenia D: po każdym await) — także panel pacjenta.
    expect(cialo('koniecPrzeladowania')).toContain('if (!tenSamPacjent(K, true)) return;');
    expect(cialo('koniecPrzeladowania')).not.toContain('tenSamPacjent(K, false)');
  });
  it('rodzaj operacji rozdzielany raz (ocenOperacji): ocena wstępna okna, zapis kanałem „wizyta” i zbudujPoprawke; wpis zmiany — rodzajZmiany', () => {
    expect(ile(zrodlo, "rodzaj === 'wsteczny') return ocenWstecznego(")).toBe(1);
    expect(ile(zrodlo, "op.rodzaj === 'usuniecie') return ocenUsuniecia(")).toBe(1);
    // Kontekst danych reguły 12 A (op.dane) dokładany do tej samej operacji okna — w obu kanałach.
    expect(cialo('zbudujPoprawke')).toContain("ocenOperacji(bazowa, Object.assign({}, op, { dane: dane }), 'poprawka')");
    expect(cialo('zapiszKanalemWizyty')).toContain("op = operacjaOkna(o, rodzaj);");
    expect(cialo('zapiszKanalemWizyty')).toMatch(/op\.dane = dane;\n[\s\S]*?\n    var r = ocenOperacji\(L, op, 'wizyta'\);/);
    expect(cialo('zapiszKanalemPoprawki')).toContain("ocenOperacji(przed, op, 'poprawka')");
    // ZM 2: lista punktów z wcześniejszych wizyt (podpowiedź „z tej / z wcześniejszej wizyty”) — w obu kanałach, przy dodaniu.
    expect(ile(zrodlo, "rodzaj === 'wsteczny') return ocenWstecznego(L, op.pomiar, op.wybor, op.dane, op.wczesniejsze);")).toBe(1);
    expect(cialo('zapiszKanalemWizyty')).toContain("if (rodzaj === 'wsteczny' && o.dane && o.dane.stan === 'ok') op.wczesniejsze = wczesniejszePunkty(o.dane.wizyty, o.K.pid, o.K.visitId, L);");
    expect(cialo('zapiszKanalemPoprawki')).toMatch(/if \(rodzaj === 'wsteczny' && o\.dane && o\.dane\.stan === 'ok'\) op\.wczesniejsze = wczesniejszePunkty\(/);
    expect(ile(zrodlo, "'dodano' : (rodzaj === 'edycja' ? 'zmieniono' : (rodzaj === 'uniewaznienie' ? 'uniewazniono' : 'usunieto'))")).toBe(1);
    // Krok 3: unieważnienie tylko w kanale „wizyta” — ocenUniewaznienia (lista „po” jak po usunięciu).
    expect(ile(zrodlo, "op.rodzaj === 'uniewaznienie' && kanal === 'wizyta') return ocenUniewaznienia(")).toBe(1);
    expect(ile(zrodlo, 'o.zmiany.push({ rodzaj: rodzajZmiany(rodzaj),')).toBe(2);
  });
  it('10 A i 12 A: jedna reguła kopii (planKopii) dla obu kanałów; dane okna Startu zmieniane tylko w lustraWizyty, synchronicznie w kroku zapisu listy, po tożsamości okna; kontekst 12 A w obu kanałach', () => {
    expect(ile(zrodlo, 'planKopii(t, { stary: pz.stary, nowy: pz.nowy, prawdziwy: zmiana.prawdziwy })')).toBe(2);
    expect(cialo('planyPayload')).toContain('historiaSpozycia(payload)');
    expect(cialo('planyStartu')).toContain('[start.dom, start.intake]');
    expect(cialo('planyPayload')).toContain('planKopii(t, {');
    expect(cialo('planyStartu')).toContain('planKopii(t, {');
    expect(cialo('lustraPomiaru')).toContain('var plany = planyPayload(payload, zmiana);');
    expect(cialo('lustraWizyty')).toContain('plany = planyStartu(start, zmiana);');
    expect(ile(zrodlo, "'#intakeMeasurements .measure-row-intake'")).toBe(1);
    expect(zrodlo).not.toContain('#basicGrowthMeasurements');
    expect(cialo('daneStartu')).toContain("dom: wierszeTabeli('#intakeMeasurements .measure-row-intake', wierszTabeliSpozycia)");
    expect(zrodlo).not.toContain('ustawWierszPodstawowy');
    expect(cialo('lustraWizyty')).not.toContain('podstawowe');
    expect(cialo('planyStartu')).not.toContain('start.gb');
    expect(zrodlo).not.toContain('w.basicGrowthData');
    expect(zrodlo.match(/(?<![\w.])w\.intakeHistory\b/g)).toHaveLength(2);
    expect(cialo('daneStartu')).not.toContain('w.basicGrowthData');
    expect(ile(zrodlo, 'planWMiejscu(start.')).toBe(1);
    expect(ile(zrodlo, 'ustawWierszSpozycia(r.el, x.wartosci)')).toBe(1);
    // WK 4 (2026-12-12): drugie miejsce wywołania — zapis połączenia punktów (zapiszListeLaczenia), też synchronicznie
    // w kroku zapisu listy, po tożsamości okna (ocenLaczenieOkna) i po zapisie listy.
    // Krok 5-0, A i B (2026-12-12): trzecie miejsce — zapis operacji na kursie (zapiszListeKursu), tak samo synchronicznie,
    // po tożsamości okna (ocenKursuOkna) i po zapisie listy.
    expect(ile(zrodlo, 'lustraWizyty({')).toBe(3);
    const zk = cialo('zapiszListeKursu');
    expect(zk).not.toMatch(/\.then\(|await |setTimeout|Promise/);
    expect(zk.indexOf('r = ocenKursuOkna(o)')).toBeGreaterThan(0);
    expect(zk.indexOf('r = ocenKursuOkna(o)')).toBeLessThan(zk.indexOf('var wynik = z.A.zapisz(r.lista);'));
    expect(zk.indexOf('var wynik = z.A.zapisz(r.lista);')).toBeLessThan(zk.indexOf('lustraWizyty({'));
    expect(cialo('ocenKursuOkna')).toContain('var z = zal(), t = tozsamoscOkna(o), k = o.kurs;');
    const zl = cialo('zapiszListeLaczenia');
    expect(zl).not.toMatch(/\.then\(|await |setTimeout|Promise/);
    expect(zl.indexOf('r = ocenLaczenieOkna(o)')).toBeGreaterThan(0);
    expect(zl.indexOf('r = ocenLaczenieOkna(o)')).toBeLessThan(zl.indexOf('var wynik = z.A.zapisz(r.lista);'));
    expect(zl.indexOf('var wynik = z.A.zapisz(r.lista);')).toBeLessThan(zl.indexOf('lustraWizyty({'));
    expect(cialo('ocenLaczenieOkna')).toContain('var z = zal(), t = tozsamoscOkna(o);');
    const zw = cialo('zapiszKanalemWizyty');
    expect(zw).not.toMatch(/\.then\(|await |setTimeout|Promise/);
    expect(zw.indexOf('var tozsamosc = tozsamoscOkna(o);')).toBeGreaterThan(0);
    expect(zw.indexOf('var tozsamosc = tozsamoscOkna(o);')).toBeLessThan(zw.indexOf('var wynik = z.A.zapisz(r.lista);'));
    expect(zw.indexOf('var wynik = z.A.zapisz(r.lista);')).toBeLessThan(zw.indexOf('lustraWizyty({'));
    // Krok 3: unieważnienie zmienia listę i kopie pomiaru jak usunięcie (rodzajListy).
    expect(zw).toContain('lustraWizyty({ rodzaj: rl, przed: L, po: r.lista, punkt: punkt, prawdziwy: prawdziwy, biezacy: dane.pomiarOtwartej,\n        startGotowy: dane.startGotowy });');
    expect(zw).toContain('var rl = rodzajListy(rodzaj);');
    // Obrona w głąb: dane okna Startu zmieniane i opisywane w pasku tylko przy formularzu gotowym i należącym do wizyty okna.
    expect(cialo('lustraWizyty')).toContain('if (!zmiana || zmiana.startGotowy !== true) return false;');
    expect(cialo('daneKanaluWizyty')).toContain('startGotowy: !!(pm && pm.gotowy)');
    expect(cialo('daneKanaluWizyty')).toContain('pm = pomiarWizyty(K.visitId)');
    expect(cialo('kopiaZnikaPrzyUsunieciu')).toContain('if (!dane.startGotowy) return false;');
    expect(zw).toContain('prawdziwy = pz ? prawdziwyPomiar(pz.stary, dane) : true;');
    expect(zw).toContain('try { dane = daneKanaluWizyty(o, L); }');
    expect(cialo('zbudujPoprawke')).toContain('prawdziwy: pz ? prawdziwyPomiar(pz.stary, dane) : true');
    expect(cialo('zbudujPoprawke')).toContain('var dane = daneWiersza(row, pid, Array.isArray(o.wizyty) ? o.wizyty : [row], bazowa);');
    expect(cialo('zapiszKanalemPoprawki')).toContain('zbudujPoprawke(row, K.pid, op, { przed: przed, wizyty: rows })');
    // Odczyt wizyt okna: wynik przyjęty tylko przy aktualnej tożsamości (po await); zapis kanałem „wizyta” i prośba
    // o usunięcie czekają na niego.
    expect(cialo('wczytajDaneOkna')).toContain('if (o.dane !== dane || !tozsamoscHistorii(o)) return false;');
    expect(cialo('wczytajDaneOkna')).toContain('K.vault.getPatientVisits(K.pid)');
    expect(cialo('wczytajDaneOkna')).toContain('rows.filter(function (r) { return wierszPacjenta(r, K.pid); })');
    expect(cialo('zapiszZmiane')).toContain("if (o.K.kanal === 'wizyta') poDanychOkna(o, function () {");
    expect(cialo('poDanychOkna')).toContain("if (!zastosowany || o.dane !== dane) { zamknijWymuszone(o, false, true); return; }");
    expect(cialo('poDanychOkna')).toContain('odmowaWOknie(o, { komunikat: TEKSTY.bladHistorii, pola: [] });');
    // Odczyt danych okna nie blokuje zamknięcia okna (nic nie jest w drodze do sejfu); przebudowa po odczycie.
    expect(cialo('prosbaZamkniecia')).toContain('if (o.zapisywanie && !o.czekaNaDane) return false;');
    expect(cialo('klawiszOkna')).toContain('if (o.zapisywanie && !o.czekaNaDane) return;');
    expect(cialo('przyciskiZmiany')).toContain('var zamykanie = o.czekaNaDane ? [o.lewy, x] : [];');
    expect(cialo('poDanychOkna')).toContain("{ zamknijWymuszone(o, false, true); return; }\n      przebudujOkno(o);");
    // Wymuszone zamknięcie okna czekającego tylko na odczyt danych: nic nie poszło do sejfu — zdanie „Nic nie zapisano.” zostaje.
    expect(cialo('zamknijWymuszone')).toContain('var bylyZmiany = !!(o.zmiany && o.zmiany.length || o.zapisywanie && !o.czekaNaDane);');
  });
  it('5A13 12: bieżąca karta Startu tylko w kanale „wizyta” przy gotowym formularzu tej wizyty; zastępuje zapisane wiersze karty tylko tej wizyty i jej wizyty źródłowej', () => {
    // Ta sama bramka co startGotowy (pm.gotowy: gotowość zapisu, bez odtwarzania, ta sama wizyta).
    expect(cialo('daneKanaluWizyty')).toContain('kartaBiezaca: pm && pm.gotowy ? kartaStartu() : null, kartaWizyt: kartaWizytOkna(o),');
    expect(ile(zrodlo, 'kartaStartu()')).toBe(2); // definicja i jedno wywołanie
    // Kanał „poprawka” (bez otwartej wizyty) — bez bieżącej karty.
    expect(cialo('daneWiersza')).not.toContain('kartaBiezaca');
    expect(cialo('daneWiersza')).not.toContain('kartaWizyt');
    // Zapisany wiersz karty pomijany tylko przy bieżącej karcie i tylko dla wizyt z kartaWizyt; pomiar wizyty — jak dotąd.
    const pw = cialo('pominietyWiersz');
    expect(pw).toContain("if (x.zrodlo === 'wizyta') return dane.pominWizyte != null && x.visitId === dane.pominWizyte;");
    expect(pw).toContain('return Array.isArray(dane.kartaBiezaca) && Array.isArray(dane.kartaWizyt) && dane.kartaWizyt.indexOf(x.visitId) >= 0;');
    expect(pw).not.toContain('if (dane.pominWizyte == null) return false;');
    // Odczyt karty: kolektor aplikacji (ten sam co zapis wizyty), zapas — pola wierszy; brak karty albo błąd — null.
    const ks = cialo('kartaStartu');
    expect(ks).toContain("if (!d.getElementById('advMeasurements')) return null;");
    expect(ks).toContain("typeof w.collectAdvancedMeasurements === 'function' ? w.collectAdvancedMeasurements(false)");
    expect(ks).toContain("d.querySelectorAll('#advMeasurements .measure-row'), wierszKartyZaawansowanej)");
    expect(ks).toContain('} catch (e) { return null; }');
    // Wizyta źródłowa tylko w nowej wizycie tej samej wizyty okna (sourceSnapshotId stanu wizyty).
    const kw = cialo('kartaWizytOkna');
    expect(kw).toContain('var K = o.K, out = [K.visitId], st = stanWizyty(K.pid);');
    expect(kw).toContain("st.mode === 'new' && st.visitId === K.visitId && st.sourceSnapshotId");
    expect(kw).toContain('row.snapshotId === st.sourceSnapshotId');
    // 10 A i 12 A: wiersze bieżącej karty w prawdziwyPomiar i jako kandydaci kolizjaPomiaru (bez pominięcia kopii).
    expect(cialo('prawdziwyPomiar')).toContain('(Array.isArray(x.kartaBiezaca) ? x.kartaBiezaca : []).some(');
    expect(cialo('kolizjaPomiaru')).toContain('(Array.isArray(dane.kartaBiezaca) ? dane.kartaBiezaca : []).forEach(function (r) { kandydaci.push(pomiarWierszaHistorii(r)); });');
  });
  it('sprawdzenie listy po „Zakończ wizytę” (koniecWizyty) ma timery w rejestrze i numer pokolenia: zatrzymajWszystko je zatrzymuje, spóźniony odczyt sejfu nie wpisuje uwagi', () => {
    const koniec = cialo('koniecWizyty'), stop = cialo('zatrzymajWszystko');
    expect(koniec).toContain('gen = pokolenie');
    expect(koniec).toContain('sprawdzeniaWizyty.add(t)');
    expect(koniec).toMatch(/function sprawdz\(\) \{\n\s+if \(gen !== pokolenie \|\| !tozsamoscAktora\(K\)\) return;/);
    expect(koniec).toMatch(/if \(gen !== pokolenie \|\| zgodna !== false \|\| !tozsamoscAktora\(K\)\) return;\n\s+uwagi\.set/);
    expect(koniec).not.toMatch(/w\.setTimeout\(sprawdz/);
    expect(stop).toContain('pokolenie += 1;');
    expect(stop).toContain('sprawdzeniaWizyty.forEach(function (t) { w.clearTimeout(t); });');
    expect(stop).toContain('sprawdzeniaWizyty.clear();');
  });
  it('wynik aktora: lista zapisanej wizyty inna niż lista Karty — błąd w uwagach pacjenta (przeżywa zakończenie wizyty); po wyniku false porównanie wiersza nowszego niż wizyta w chwili zmiany', () => {
    const koniec = cialo('koniecAktora'), po = cialo('poZapisie');
    expect(koniec).toMatch(/if \(zgodna === false\) \{\n\s+wyniki\.delete\(k\);\n\s+uwagi\.set\(a\.K\.pid, Object\.assign\(komunikatNowy\(TEKSTY\.zapisBezZmiany/);
    expect(po).toContain("var rewizjaPrzed = ok ? null : (Number.isInteger(a.rewizja) ? a.rewizja : -1);");
    expect(po).toContain('if (!ok && zgodna === true) { zapisAktoraWlasnych(a.K, false, true); koniecAktora(a, true, true); return; }');
    expect(po).not.toContain('if (!ok) { koniecAktora(a, false); return; }');
  });
  it('odmowa w oknie (oba kanały) w jednym miejscu: odmowaZmiany; przy usuwaniu (prośba i potwierdzenie) — tekstUsuniecia', () => {
    // O 1–3 (decyzje właściciela 2026-12-12): po przedrostku działania — dopisek o Notatkach po cofnięciu notatek próby.
    const alertOdmowy = "tekst = o.rodzajZapisu === 'usuniecie' ? tekstUsuniecia(tekst)\n      : (o.rodzajZapisu === 'uniewaznienie' ? tekstUniewaznienia(tekst) : tekst);\n"
      + "    // O 1–3: odmowa po cofnięciu notatek tej próby (odmowaPoNotatkach) — dopisek o Notatkach.\n"
      + "    if (r && r.cofniecie) tekst = tekstPoCofnieciu(tekst, r.cofniecie);\n    ustawAlert(o, tekst);";
    expect(cialo('odmowaZmiany')).toContain(alertOdmowy);
    // Jedyny tekst odmowy wpisywany do o.alert — z odmowaZmiany; pozostałe wywołania czyszczą komunikat.
    const wpisy = zrodlo.match(/(?<!function )ustawAlert\(o, [^\n]*?(\);|\n)/g);
    expect(wpisy.filter(x => x !== "ustawAlert(o, '');")).toEqual(['ustawAlert(o, tekst);']);
    // Krok 3: odmowa przyczyny unieważnienia też przez odmowaZmiany.
    expect(cialo('bladPrzyczyny')).toContain("o.rodzajZapisu = 'uniewaznienie';\n    odmowaZmiany(o, r);");
    expect(cialo('zapiszZmiane')).toContain('o.rodzajZapisu = rodzaj;');
    // Prośba o usunięcie czeka na dane okna (10 A: zdanie o kopii pomiaru liczone przed paskiem) — rodzaj ustawiony przed.
    expect(cialo('prosbaUsuniecia')).toMatch(/o\.rodzajZapisu = o\.wczesniejszy === true \? 'uniewaznienie' : 'usuniecie';\n\s+poDanychOkna\(o, function \(\) \{[\s\S]*o\.rodzajZapisu = 'usuniecie';\n\s+var r = ocenaUsunieciaOkna\(o\);/);
    expect(cialo('odmowaWOknie')).toContain('odmowaZmiany(o, r);');
    expect(cialo('odmowaPoprawki')).toContain('odmowaWOknie(o, r);');
  });
  it('kanał „poprawka”: onLockWait do sejfu (status „Czekam — …” tylko w bieżącym oknie tego pacjenta, w trakcie zapisu)', () => {
    expect(cialo('zapiszKanalemPoprawki')).toContain('onLockWait: function () { czekaNaZapis(o); }');
    expect(cialo('czekaNaZapis')).toContain('if (o.zamkniete || okno !== o || !o.zapisywanie || !tenSamPacjent(o.K, true) || !ramkaNaWierzchu()) return;');
    expect(cialo('czekaNaZapis')).toContain('wpiszStatus(o.gotowe, TEKSTY.czekamNaZapis, true);');
  });
  it('zapis poprawki przerwany zamknięciem okna: wynik z wiersza wizyty tylko dla tego samego pacjenta i pokolenia; zmiana pacjenta, czyszczenie stanu i blokada sejfu — bez wyniku', () => {
    expect(cialo('porzucPoprawke')).toMatch(/^function porzucPoprawke\(o\) \{\n\s+if \(o\.przerwany\) \{ ustalPrzerwana\(o\); return; \}/);
    expect(cialo('bladPoprawki')).toMatch(/^function bladPoprawki\(o, blad\) \{\n\s+if \(o\.przerwany\) \{ ustalPrzerwana\(o\); return; \}/);
    const zamk = cialo('zamknijOkno');
    // Okno czekające na dane okna (poDanychOkna, 10 A i 12 A) nie ma niczego w drodze do sejfu — to nie przerwany zapis.
    expect(zamk).toContain("if (o.tryb && o.K.kanal === 'poprawka' && o.zapisywanie && !o.czekaNaDane && !o.bezWyniku) {");
    expect(cialo('poDanychOkna')).toContain('o.zapisywanie = true; o.czekaNaDane = true; przyciskiZmiany(o);');
    expect(zamk).toContain('o.przerwany = { gen: pokolenie, ten: tenSamPacjent(o.K, false), ustalony: false };');
    expect(zamk).toContain('&& !o.przerwany');
    expect(cialo('zatrzymajWszystko')).toContain('if (okno) { okno.bezWyniku = true; zamknijWymuszone(okno, false, true); }');
    const ust = cialo('ustalPrzerwana');
    expect(ust).toContain('function aktualny() { return p.ten && p.gen === pokolenie && tenSamPacjent(K, true); }');
    expect(ust).toMatch(/if \(!aktualny\(\)\) return;\n\s+var oczekiwana/);
    expect(ust).toMatch(/\.then\(function \(rows\) \{\n\s+if \(!aktualny\(\)\) return;/);
    expect(ust).toContain('if (!wierszPacjenta(r, K.pid) || r.visitId !== K.visitId || r.deletedAtISO) return;');
    expect(ust).toContain('rownaLista(lista, oczekiwana)');
    // Przeładowanie po przerwanym zapisie: warunek 0 jak zawsze; niespełniony przy tym samym pacjencie — komunikat zamiast ciszy;
    // ramka Startu pod inną powierzchnią powłoki — bez przeładowania.
    const prz = cialo('przeladujPoPoprawce');
    expect(prz).toContain('if (op.przerwany || ta) bezOdswiezenia(K, snap, zmiany, od, blad);');
    expect(prz).toContain('if (!ramkaNaWierzchu()) { bezOdswiezenia(K, snap, zmiany, od, blad); return; }');
  });
  it('przeładowanie po poprawce: Karta tego pacjenta z tą wizytą poza ekranem (inny panel powłoki; powrót przyciskiem karty w menu bez wczytania wizyty) — wynik „Zapisano poprawkę…” z ponowieniem, nie cisza; inny pacjent — cisza', () => {
    expect(cialo('taSamaWizyta')).toContain("return st.mode === 'browse' && st.visitId === snap.visitId && st.snapshotId === snap.snapshotId;");
    const prz = cialo('przeladujPoPoprawce');
    // Kolejność: tożsamość (inny pacjent, sejf, konto, sesja — cisza) przed oceną ekranu i wizyty.
    expect(prz).toMatch(/if \(!tenSamPacjent\(K, true\)\) return;\n\s+var st = stanWizyty\(K\.pid\), ta = taSamaWizyta\(st, snap\);\n\s+if \(!ekranPacjenta\(naEkranie\) \|\| !ta\) \{/);
    const koniec = cialo('koniecPrzeladowania');
    expect(koniec).toMatch(/if \(!tenSamPacjent\(K, true\)\) return;[\s\S]*if \(!ekranPacjenta\(naEkranie\) && !taSamaWizyta\(st, snap\)\) return;\n\s+bezOdswiezenia\(K, snap, wpis\.zmiany, wpis\.od, wpis\.blad\);/);
    expect(koniec).not.toContain('if (!ekranPacjenta(naEkranie)) return;');
  });
  it('status bloku pod inną powierzchnią powłoki: tekst bez ogłaszania (aria-live="off"), ogłoszenie po powrocie ramki na wierzch', () => {
    expect(cialo('podPowierzchnia')).toContain('return !!(r && r.width && r.height) && !ramkaNaWierzchu();');
    const og = cialo('oglos');
    expect(og).toMatch(/var pod = podPowierzchnia\(\);\n\s+if \(pod\) \{ s\.setAttribute\('aria-live', 'off'\); s\.setAttribute\('role', 'status'\); \} else s\.removeAttribute\('aria-live'\);\n\s+wpiszStatus\(s, k\.tekst, blad\);\n\s+if \(!pod && slyszalny\(s\)\) dostarczony\(k\); else czekajNaWidok\(c, s, k, blad\);/);
    const cz = cialo('czekajNaWidok');
    expect(cz).toContain('var m = s.isConnected ? modalNad(s) : null, pod = !m && s.isConnected && podPowierzchnia();');
    expect(cz).toContain('else if (pod) { if (ramkaNaWierzchu()) { rozlaczWidok(c); rysuj(c); } }');
    expect(cz).toContain('var zegar = w.setInterval(sprawdz, WIERZCH_MS);');
    // 5a: rysuj() = rysujBlok() + dokończenie skoku do punktu i okna wstecznego ze Startu; status bloku rysuje rysujBlok.
    expect(cialo('rysuj')).toContain('rysujBlok(c);');
    const ry = cialo('rysujBlok');
    expect(ry).toContain('var cichy = !!tekstStatusu && podPowierzchnia();');
    expect(ry).toContain("status.setAttribute('role', blad && nowy && !fokusemNaStatus && !cichy ? 'alert' : 'status');");
    expect(ry).toContain("if (cichy) status.setAttribute('aria-live', 'off');");
  });
  it('wpis historii okna: zwolnienie przy zamknięciu, bez odraczania; cofnięcie tylko przy kursorze historii z chwili otwarcia, inaczej usunięcie w miejscu (retire); fokus poza ramką zostaje', () => {
    expect(cialo('oddajFokus')).toContain('if (!maFokus()) return;');
    const zamk = cialo('zamknijOkno');
    expect(zamk).toContain('var bezPowrotu = (!maFokus() ||');
    expect(zamk).toContain('if (releaseBack) { try { releaseBack(); } catch (e) { /* host już zwolnił powrót */ } }');
    expect(zrodlo).not.toContain('zwolnienieNaWierzchu');
    // Okna raty 2, raty 3, „Połącz punkty leczenia” (WK 4) i „Dodaj wcześniejszy kurs leczenia” (krok 5-0 C) — jeden wpis
    // historii: wpisHistorii.
    expect(ile(zrodlo, 'o.releaseBack = wpisHistorii(o);')).toBe(4);
    expect(ile(zrodlo, 'registerBack(')).toBe(1);
    const kursor = cialo('kursorHistorii');
    expect(kursor).toContain('var s = w.frameElement ? w.parent.history.state : null;');
    expect(kursor).toContain("return [w.history.length, s && s.shellNavId != null ? s.shellNavId : '', s && s.shellAuthId ? s.shellAuthId : ''].join('|');");
    const wpis = cialo('wpisHistorii');
    expect(wpis).toMatch(/wpis\.enter\(\);\n\s+var kursor = kursorHistorii\(\);/);
    expect(wpis).toContain('if (kursor !== null && kursorHistorii() === kursor) wpis.release(); else wpis.retire();');
  });
  it('nieznany rodzaj operacji — ta sama odmowa „operacja” niezależnie od listy (także pustej) i kanału zbudujPoprawke', () => {
    const row = zamroz(wiersz(PID_A, 'fikc-wizyta-A', 3, { ghTherapyPoints: structuredClone(R1) }));
    const pusty = zamroz(wiersz(PID_A, 'fikc-wizyta-A', 3, { ghTherapyPoints: [] }));
    for (const op of [{ rodzaj: 'usun' }, { rodzaj: 'Usuniecie', id: 'r1-7' }, { rodzaj: 'edycja ' }]) {
      expect(M.zbudujPoprawke(row, PID_A, op)).toEqual({ ok: false, kod: 'operacja', komunikat: T.poprawkaBlad, pola: [] });
      expect(M.zbudujPoprawke(pusty, PID_A, op)).toEqual({ ok: false, kod: 'operacja', komunikat: T.poprawkaBlad, pola: [] });
    }
  });
});

// ---- Krok 3 (R-02, decyzje właściciela 2026-12-08): unieważnienie punktu z wcześniejszej wizyty ----
describe('krok 3 — unieważnienie punktu z wcześniejszej wizyty (R-02)', () => {
  const UW = zamroz([punkt('a', 'start', 9, 3, 26, 130, 0.8), punkt('b', 'continue', 10, 3, 29, 136, 0.9),
    punkt('c', 'continue', 11, 3, 33, 142, 1.0)]);
  const K3 = { pid: PID_A, visitId: 'fikc-wizyta-2', dataISO: '2026-12-08' };
  const INNA = { ok: true, przyczyna: 'inna', opis: 'Dawki nie zmieniono' };

  it('teksty makiety (U1–U6, T1–T3) dosłownie', () => {
    expect([T.uniewaznijPunkt, T.nieUniewazniaj, T.przyczynaLegenda, T.przyczynaLegendaKrotko, T.opiszPrzyczyne, T.uniewazniony,
      T.zobaczWNotatkach]).toEqual(['Unieważnij punkt', 'Nie unieważniaj', 'Przyczyna unieważnienia (wymagana)', 'Przyczyna (wymagana)',
      'Opisz przyczynę', 'Unieważniony', 'zobacz w Notatkach']);
    expect(T.przyczyny).toEqual({ omylkowy: 'Wpis omyłkowy', zdublowany: 'Punkt zdublowany', inna: 'Inna przyczyna' });
    expect(T.potwierdzUniewaznij('Kontynuacja leczenia', '11 l. 3 mies.')).toBe('Unieważnić punkt „Kontynuacja leczenia”, 11 l. 3 mies.?');
    expect(T.uniewaznienieSkutek(true)).toBe('Punkt zostanie na liście przekreślony i przestanie liczyć się do wskaźników — przeliczą się po zakończeniu wizyty. Przyczyna zapisze się w Notatkach.');
    expect(T.uniewaznienieSkutek(false)).toBe('Punkt zostanie na liście przekreślony i przestanie liczyć się do wskaźników — zostaną przeliczone. Przyczyna zapisze się w Notatkach.');
    expect(T.wstecznyPrzedWlaczeniem).toBe('Punkt wsteczny byłby przed Włączeniem leczenia. Jeśli leczenie zaczęło się wcześniej, zmień ten punkt na Kontynuację przez „Edytuj” i dodaj wcześniejsze Włączenie.');
    expect([1, 2, 4, 5, 12, 22, 25].map(T.liczbaUniewaznionych)).toEqual(['1 unieważniony', '2 unieważnione', '4 unieważnione',
      '5 unieważnionych', '12 unieważnionych', '22 unieważnione', '25 unieważnionych']);
    for (const t of Object.values(T.odmowyUniewaznienia)) expect(t.startsWith('Nie unieważniono: ')).toBe(true);
  });

  it('wczesniejszePunkty: id punktów z innych zapisanych wizyt pacjenta (bez otwartej, obcych, kosza i samej tożsamości)', () => {
    const wiersze = [
      wiersz(PID_A, 'w1', 1, { ghTherapyPoints: [UW[0], UW[1]] }),
      wiersz(PID_A, 'w2', 1, { ghTherapyPoints: [UW[0], UW[1], { ...UW[2], id: 7 }, null, 'x'] }),
      wiersz(PID_A, 'otwarta', 1, { ghTherapyPoints: [{ ...UW[2], id: 'z-otwartej' }] }),
      wiersz(PID_B, 'obca', 1, { ghTherapyPoints: [{ ...UW[2], id: 'obcy' }] }),
      wiersz(PID_A, 'kosz', 1, { ghTherapyPoints: [{ ...UW[2], id: 'z-kosza' }] }, { deletedAtISO: '2026-12-01T10:00:00Z' }),
      wiersz(PID_A, 'kosz2', 1, { ghTherapyPoints: [{ ...UW[2], id: 'z-kosza2' }], _visitTrashGroup: 'g' }),
      wiersz(PID_A, 'tozsamosc', 1, { ghTherapyPoints: [{ ...UW[2], id: 'z-tozsamosci' }], _visitPatientIdentityOnly: true }),
      wiersz(PID_A, 'bez-listy', 1, { ghTherapyPoints: 'zła' }),
    ];
    expect(M.wczesniejszePunkty(wiersze, PID_A, 'otwarta')).toEqual(['a', 'b', '7']);
    expect(M.wczesniejszePunkty(wiersze, PID_A, 'w2')).toEqual(['a', 'b', 'z-otwartej']);
    expect(M.wczesniejszePunkty(null, PID_A, 'otwarta')).toEqual([]);
    expect(M.wczesniejszePunkty(wiersze, null, 'otwarta')).toEqual([]);
  });

  // V (decyzje właściciela 2026-12-10, makieta V1–V3; dane fikcyjne): punkt „ta wizyta” — dodany w tej wizycie (id nie ma
  // na liście żadnej wizyty zapisanej przed nią) i z miesiąca wieku jej pomiaru. UW: a 9;3 (111), b 10;3 (123), c 11;3 (135).
  it('punktDodanyWWizycie: nowa wizyta — punkt tej wizyty tak; punkt z wcześniejszej wizyty w tym samym miesiącu — nie (V1)', () => {
    const w1 = wiersz(PID_A, 'w1', 1, { ghTherapyPoints: [UW[0], UW[1]] }, { clinicalDateISO: '2026-06-17' });
    const w2 = wiersz(PID_A, 'w2', 1, { ghTherapyPoints: [...UW] }, { clinicalDateISO: '2026-11-20' });
    expect(M.punktDodanyWWizycie([w1], PID_A, 'nowa', '2026-12-08', UW, 135)).toBe('c');
    // Przypadek drugiego agenta: punkt 11;3 dodany w wizycie z 20.11, nowa wizyta w tym samym miesiącu wieku — bez odznaki.
    expect(M.punktDodanyWWizycie([w1, w2], PID_A, 'nowa', '2026-12-08', UW, 135)).toBeNull();
    // Zapisana już otwarta wizyta („Zapisz zmiany” w trakcie) nie liczy się jako wcześniejsza.
    const nowaZapisana = wiersz(PID_A, 'nowa', 1, { ghTherapyPoints: [...UW] }, { clinicalDateISO: '2026-12-08' });
    expect(M.punktDodanyWWizycie([w1, nowaZapisana], PID_A, 'nowa', '2026-12-08', UW, 135)).toBe('c');
    // Miesiąc bez punktu, wiek nieznany.
    expect(M.punktDodanyWWizycie([w1], PID_A, 'nowa', '2026-12-08', UW, 136)).toBeNull();
    expect(M.punktDodanyWWizycie([w1], PID_A, 'nowa', '2026-12-08', UW, 0)).toBeNull();
    expect(M.punktDodanyWWizycie([w1], PID_A, 'nowa', '2026-12-08', UW, null)).toBeNull();
  });
  it('punktDodanyWWizycie: „Tylko odczyt” i edycja starszej wizyty — wcześniejsze tylko wizyty z wcześniejszą datą pomiaru (V3 p. 4)', () => {
    const w1 = wiersz(PID_A, 'w1', 1, { ghTherapyPoints: [UW[0], UW[1]] }, { clinicalDateISO: '2026-06-17' });
    const w3 = wiersz(PID_A, 'w3', 1, { ghTherapyPoints: [...UW] }, { clinicalDateISO: '2026-12-08' });
    // Wizyta w2 (20.11) dodała c; późniejsza w3 ma c na liście, ale się nie liczy.
    expect(M.punktDodanyWWizycie([w1, w3], PID_A, 'w2', '2026-11-20', UW, 135)).toBe('c');
    // Data pomiaru z pola pomiaru (measuredAtISO) ma pierwszeństwo przed datą wizyty.
    const w3Pomiar = wiersz(PID_A, 'w3', 1, { ghTherapyPoints: [...UW], user: { measuredAtISO: '2026-11-01' } }, { clinicalDateISO: '2026-12-08' });
    expect(M.punktDodanyWWizycie([w1, w3Pomiar], PID_A, 'w2', '2026-11-20', UW, 135)).toBeNull();
    // Ten sam dzień liczy się jako wcześniej — bez odznaki.
    const tegoDnia = wiersz(PID_A, 'w3', 1, { ghTherapyPoints: [...UW] }, { clinicalDateISO: '2026-11-20' });
    expect(M.punktDodanyWWizycie([w1, tegoDnia], PID_A, 'w2', '2026-11-20', UW, 135)).toBeNull();
    // Wizyta bez daty pomiaru (data zapisu, nie pomiaru) liczy się jako wcześniejsza.
    const bezDaty = wiersz(PID_A, 'w3', 1, { ghTherapyPoints: [...UW] }, { origin: 'restored', dateSource: 'savedAt', clinicalDateISO: '2026-12-08' });
    expect(M.punktDodanyWWizycie([w1, bezDaty], PID_A, 'w2', '2026-11-20', UW, 135)).toBeNull();
    // Bez daty tej wizyty — każda inna wizyta jest wcześniejsza.
    expect(M.punktDodanyWWizycie([w1, w3], PID_A, 'w2', null, UW, 135)).toBeNull();
    expect(M.punktDodanyWWizycie([w1, w3], PID_A, 'w2', '2026-11-20T10:00:00.000Z', UW, 135)).toBe('c');
  });
  it('punktDodanyWWizycie: bez pewnego powiązania — null (dwa punkty w miesiącu, punkt bez id); obce wiersze i Kosz pomijane', () => {
    const w1 = wiersz(PID_A, 'w1', 1, { ghTherapyPoints: [UW[0], UW[1]] }, { clinicalDateISO: '2026-06-17' });
    const dubel = punkt('c2', 'continue', 11, 3, 33, 142, 1.0);
    expect(M.punktDodanyWWizycie([w1], PID_A, 'nowa', '2026-12-08', [...UW, dubel], 135)).toBeNull();
    expect(M.punktDodanyWWizycie([w1], PID_A, 'nowa', '2026-12-08', [UW[0], UW[1], { ...UW[2], id: null }], 135)).toBeNull();
    const obca = wiersz(PID_B, 'obca', 1, { ghTherapyPoints: [...UW] }, { clinicalDateISO: '2026-11-20' });
    const kosz = wiersz(PID_A, 'kosz', 1, { ghTherapyPoints: [...UW] }, { clinicalDateISO: '2026-11-20', deletedAtISO: '2026-12-01T10:00:00Z' });
    expect(M.punktDodanyWWizycie([w1, obca, kosz], PID_A, 'nowa', '2026-12-08', UW, 135)).toBe('c');
    expect(M.punktDodanyWWizycie(null, PID_A, 'nowa', '2026-12-08', UW, 135)).toBe('c');
  });

  it('ocenUsuniecia w otwartej wizycie: punkt z wcześniejszej wizyty — odmowa „wczesniejszy”; punkt z tej wizyty i inne kanały bez zmian', () => {
    const odm = { ok: false, kod: 'wczesniejszy', pola: [], komunikat: 'Nie usunięto: ten punkt jest z wcześniejszej wizyty — unieważnij go.' };
    expect(M.ocenUsuniecia(UW, 'c', M.odciskPunktu(UW[2]), { kanal: 'wizyta', wczesniejsze: ['a', 'b', 'c'] })).toEqual(odm);
    expect(M.ocenUsuniecia(UW, 'c', M.odciskPunktu(UW[2]), { kanal: 'wizyta', wczesniejsze: ['a', 'b'] }))
      .toEqual({ ok: true, punkt: UW[2], lista: UW.slice(0, 2) });
    expect(M.ocenUsuniecia(UW, 'c', M.odciskPunktu(UW[2]), { kanal: 'wizyta' })).toMatchObject({ ok: true });
    expect(M.ocenUsuniecia(UW, 'c', M.odciskPunktu(UW[2]), { kanal: 'poprawka', wczesniejsze: ['c'] })).toMatchObject({ ok: true });
    // Przełącznik decyzji: false — usuwanie jak przed krokiem 3.
    const M_BEZ = modelZDecyzja('uniewaznianieWczesniejszych', false);
    expect(M_BEZ.ocenUsuniecia(UW, 'c', M_BEZ.odciskPunktu(UW[2]), { kanal: 'wizyta', wczesniejsze: ['c'] })).toMatchObject({ ok: true });
  });

  it('ocenUniewaznienia: lista „po” jak usunięcie; odmowy reguły kursów z „Nie unieważniono:” i bez zdania o późniejszych kursach', () => {
    expect(M.ocenUniewaznienia(UW, 'c', M.odciskPunktu(UW[2]))).toEqual({ ok: true, punkt: UW[2], lista: UW.slice(0, 2) });
    expect(M.ocenUniewaznienia(UW, 'a', M.odciskPunktu(UW[0]))).toEqual({ ok: false, kod: 'kurs-bez-wlaczenia', pola: [],
      komunikat: 'Nie unieważniono: to jedyne „Włączenie leczenia” kursu, który ma inne punkty. Popraw je w edycji albo najpierw unieważnij pozostałe punkty kursu.' });
    // Kurs zamknięty przed późniejszym kursem (P-8 w usuwaniu) — bez „Ten kurs usuniesz po usunięciu późniejszych kursów.”.
    const r = M.ocenUniewaznienia(G, 'g-z9', M.odciskPunktu(G[2]));
    expect(r).toMatchObject({ ok: false, kod: 'kursy-sprzeczne' });
    expect(r.komunikat.startsWith('Nie unieważniono: kursy leczenia stałyby się sprzeczne.')).toBe(true);
    expect(r.komunikat).not.toContain('DocPro');
    // Punkt zmieniony od otwarcia okna i nieznany punkt.
    expect(M.ocenUniewaznienia(UW, 'c', 'inny-odcisk').komunikat.startsWith('Nie unieważniono: ')).toBe(true);
    expect(M.ocenUniewaznienia(UW, 'brak', null)).toMatchObject({ ok: false });
    expect(M.ocenUniewaznienia(UW, 'brak', null).komunikat.startsWith('Nie unieważniono: ')).toBe(true);
  });

  it('tekstUniewaznienia: przedrostek „Nie unieważniono:”, zdanie o późniejszych kursach zdjęte, tekst już z przedrostkiem bez zmian', () => {
    expect(M.tekstUniewaznienia('Nie zapisano: coś.')).toBe('Nie unieważniono: coś.');
    expect(M.tekstUniewaznienia('Nie usunięto: coś. ' + A.KOMUNIKATY.kursZamknietyUsuniecie)).toBe('Nie unieważniono: coś.');
    expect(M.tekstUniewaznienia(T.odmowyUniewaznienia.opis)).toBe(T.odmowyUniewaznienia.opis);
    expect(M.tekstUniewaznienia(null)).toBe('Nie unieważniono:' + T.odmowyUsuniecia.blad.slice('Nie usunięto:'.length));
  });

  it('ocenPrzyczyne: wymagany wybór; „Inna przyczyna” wymaga opisu (białe znaki zwinięte, najwyżej 300 znaków); inne bez opisu', () => {
    expect(M.ocenPrzyczyne({})).toEqual({ ok: false, kod: 'przyczyna', pola: ['przyczyna'], komunikat: T.odmowyUniewaznienia.przyczyna });
    expect(M.ocenPrzyczyne(null)).toMatchObject({ ok: false, kod: 'przyczyna' });
    expect(M.ocenPrzyczyne({ przyczyna: 'inna ' })).toMatchObject({ ok: false, kod: 'przyczyna' });
    expect(M.ocenPrzyczyne({ przyczyna: 'inna', opis: ' \n\t ' })).toEqual({ ok: false, kod: 'opis', pola: ['opis'],
      komunikat: T.odmowyUniewaznienia.opis });
    expect(M.ocenPrzyczyne({ przyczyna: 'inna', opis: '  Dawki\n nie   zmieniono  ' })).toEqual({ ok: true, przyczyna: 'inna', opis: 'Dawki nie zmieniono' });
    expect(M.ocenPrzyczyne({ przyczyna: 'inna', opis: 'x'.repeat(400) }).opis).toHaveLength(300);
    expect(M.ocenPrzyczyne({ przyczyna: 'omylkowy', opis: 'pominięty' })).toEqual({ ok: true, przyczyna: 'omylkowy', opis: '' });
    expect(M.ocenPrzyczyne({ przyczyna: 'zdublowany' })).toEqual({ ok: true, przyczyna: 'zdublowany', opis: '' });
  });

  it('notatka (U4): id z wizyty i punktu, kategoria „Leczenie”, trzy linie dla lekarza i linia-znacznik; odczyt odwrotny', () => {
    const n = M.notatkaUniewaznienia(UW[2], INNA, K3);
    expect(n).toMatchObject({ id: 'gh-uniewaznienie-fikc-wizyta-2-c', patientId: PID_A, category: 'treatment',
      title: 'Unieważniono punkt leczenia GH — 11 l. 3 mies.', clinicalDateISO: '2026-12-08' });
    const linie = n.body.split('\n');
    expect(linie.slice(0, 3)).toEqual([
      'Kontynuacja leczenia, 11 l. 3 mies.: Omnitrope 10 mg, 1,0 mg/d (0,030 mg/kg/d), program SNP; pomiar 142,0 cm · 33,0 kg.',
      'Przyczyna: Inna przyczyna — Dawki nie zmieniono.',
      'Unieważniono w wizycie 08.12.2026. Punkt nie liczy się do wskaźników leczenia; zostaje w zapisie wcześniejszej wizyty.']);
    expect(JSON.parse(linie[3])).toEqual({ vildaGhUniewaznienie: 1, visitId: 'fikc-wizyta-2', pointId: 'c', dataISO: '2026-12-08',
      przyczyna: 'inna', opis: 'Dawki nie zmieniono', punkt: UW[2] });
    // Deterministyczna (ponowienie zapisu = ta sama treść — savePatientNoteOnce oddaje wtedy istniejącą notatkę).
    expect(M.notatkaUniewaznienia(UW[2], INNA, K3)).toEqual(n);
    expect(M.notatkaUniewaznienia(UW[2], { ok: true, przyczyna: 'zdublowany', opis: '' }, K3).body.split('\n')[1])
      .toBe('Przyczyna: Punkt zdublowany.');
    expect(M.odczytajUniewaznienie(n)).toEqual({ noteId: n.id, patientId: PID_A, visitId: 'fikc-wizyta-2', pointId: 'c',
      dataISO: '2026-12-08', przyczyna: 'inna', opis: 'Dawki nie zmieniono', punkt: UW[2] });
    expect(M.trescNotatkiUniewaznienia(n)).toBe(linie.slice(0, 3).join('\n'));
  });

  it('odczytajUniewaznienie: inna notatka, zmieniony znacznik albo niezgodny punkt — null; trescNotatki zwykłej notatki bez zmian', () => {
    const n = M.notatkaUniewaznienia(UW[2], INNA, K3), linie = n.body.split('\n'), x = JSON.parse(linie[3]);
    const zZnacznikiem = (zm) => ({ ...n, body: [...linie.slice(0, 3), JSON.stringify({ ...x, ...zm })].join('\n') });
    expect(M.odczytajUniewaznienie({ ...n, id: 'notatka-1' })).toBeNull();
    expect(M.odczytajUniewaznienie({ ...n, body: linie.slice(0, 3).join('\n') })).toBeNull();
    expect(M.odczytajUniewaznienie(zZnacznikiem({ vildaGhUniewaznienie: 2 }))).toBeNull();
    expect(M.odczytajUniewaznienie(zZnacznikiem({ pointId: 'b' }))).toBeNull();
    expect(M.odczytajUniewaznienie(zZnacznikiem({ przyczyna: 'inny' }))).toBeNull();
    expect(M.odczytajUniewaznienie(zZnacznikiem({ dataISO: '8.12.2026' }))).toBeNull();
    expect(M.odczytajUniewaznienie(null)).toBeNull();
    const zwykla = { id: 'notatka-1', body: 'Linia 1\n{"a":1}' };
    expect(M.trescNotatkiUniewaznienia(zwykla)).toBe(zwykla.body);
  });

  it('idNotatkiUniewaznienia: znaki spoza [A-Za-z0-9_.-] zamienione na „_”', () => {
    expect(M.idNotatkiUniewaznienia('v 1/ż', 'p"1')).toBe('gh-uniewaznienie-v_1__-p_1');
    expect(M.idNotatkiUniewaznienia('v-1', 12)).toBe('gh-uniewaznienie-v-1-12');
  });

  it('uniewaznioneNaLiscie: pacjent, punkt nieobecny na liście, data do dnia pokazanej wizyty, jeden wiersz na punkt (najnowszy)', () => {
    const wpis = (punktX, visitId, dataISO, przyczyna = 'omylkowy', pid = PID_A) => M.odczytajUniewaznienie({
      ...M.notatkaUniewaznienia(punktX, { ok: true, przyczyna, opis: '' }, { pid, visitId, dataISO }), patientId: pid });
    const stary = wpis(UW[2], 'w-1', '2026-11-02', 'zdublowany'), nowy = wpis(UW[2], 'w-3', '2026-12-08');
    const b = wpis(UW[1], 'w-2', '2026-11-20'), obcy = wpis(UW[0], 'w-x', '2026-11-20', 'omylkowy', PID_B);
    const lista = [UW[0]];
    expect(M.uniewaznioneNaLiscie([stary, b, nowy, obcy], lista, PID_A, '2026-12-08').map((x) => [x.pointId, x.noteId]))
      .toEqual([['c', nowy.noteId], ['b', b.noteId]]);
    // Starsza wizyta nie pokazuje późniejszych unieważnień.
    expect(M.uniewaznioneNaLiscie([stary, b, nowy], lista, PID_A, '2026-11-10').map((x) => x.noteId)).toEqual([stary.noteId]);
    // Punkt wrócił na listę (wizyta z unieważnieniem w Koszu — decyzja C): bez wiersza przekreślonego.
    expect(M.uniewaznioneNaLiscie([nowy, b], [UW[0], UW[2]], PID_A, '2026-12-08').map((x) => x.pointId)).toEqual(['b']);
    expect(M.uniewaznioneNaLiscie([nowy, null], lista, PID_A, null).map((x) => x.pointId)).toEqual(['c']);
    expect(M.uniewaznioneNaLiscie(null, lista, PID_A, '2026-12-08')).toEqual([]);
  });

  it('tekstPrzyczyny i komunikatPoZmianie („uniewazniono”, także błąd zapisu wizyty)', () => {
    expect(['omylkowy', 'zdublowany'].map((p) => M.tekstPrzyczyny(p, ''))).toEqual(['Wpis omyłkowy', 'Punkt zdublowany']);
    expect(M.tekstPrzyczyny('inna', 'Dawki nie zmieniono')).toBe('Dawki nie zmieniono');
    expect(M.tekstPrzyczyny('inna', '')).toBe('Inna przyczyna');
    const z = [{ rodzaj: 'uniewazniono', punkt: UW[2] }];
    expect(M.komunikatPoZmianie(z, 'new', true)).toEqual({ stan: 'ok',
      tekst: 'Unieważniono punkt „Kontynuacja leczenia” (11 l. 3 mies.). Przyczyna zapisana w Notatkach. Wskaźniki przeliczone.' });
    expect(M.komunikatPoZmianie(z, 'edit', true).tekst).toBe('Unieważniono punkt „Kontynuacja leczenia” (11 l. 3 mies.). Przyczyna zapisana w Notatkach. Wskaźniki przeliczone.');
    expect(M.komunikatPoZmianie(z, 'new', false)).toEqual({ stan: 'blad',
      tekst: 'Unieważnienie punktu jest w tej wizycie, ale wizyty nie zapisano. Użyj „Zapisz zmiany”.' });
  });

  it('„Dodaj punkt wsteczny” (wariant węższy): nieaktywny przy jedynym Włączeniu z miesiąca pomiaru wizyty albo późniejszym', () => {
    const W = (lata, mies) => [punkt('w', 'start', lata, mies, 28, 133, 0.8)];
    const AKTYWNY = { aktywne: true, powod: null }, ZABLOKOWANY = { aktywne: false, powod: T.wstecznyPrzedWlaczeniem };
    expect(M.stanDzialan(we({ lista: W(10, 5), pomiar: pomiar(10, 5) })).wsteczny).toEqual(ZABLOKOWANY);
    expect(M.stanDzialan(we({ lista: W(10, 6), pomiar: pomiar(10, 5) })).wsteczny).toEqual(ZABLOKOWANY);
    // Włączenie z wcześniejszego miesiąca, kilka punktów, jedyny punkt inny niż Włączenie — aktywny.
    expect(M.stanDzialan(we({ lista: W(10, 4), pomiar: pomiar(10, 5) })).wsteczny).toEqual(AKTYWNY);
    expect(M.stanDzialan(we({ lista: [...W(10, 5), punkt('k', 'continue', 10, 8, 29, 135, 0.9)], pomiar: pomiar(10, 5) })).wsteczny).toEqual(AKTYWNY);
    expect(M.stanDzialan(we({ lista: [{ ...W(10, 5)[0], type: 'continue' }], pomiar: pomiar(10, 5) })).wsteczny).toEqual(AKTYWNY);
    // Bez pomiaru wizyty — powód stanu zmian (przygotowanie danych wizyty), nie blokada; „Edytuj” i usuwanie bez zmian.
    expect(M.stanDzialan(we({ lista: W(10, 5), pomiar: null })).wsteczny).toEqual({ aktywne: false,
      powod: M.stanDzialan(we({ lista: W(10, 5), pomiar: null })).zmiany.powod });
    expect(M.stanDzialan(we({ lista: W(10, 5), pomiar: null })).wsteczny.powod).not.toBe(T.wstecznyPrzedWlaczeniem);
    expect(M.stanDzialan(we({ lista: W(10, 5), pomiar: pomiar(10, 5) }))).toMatchObject({ edycjaWierszy: { aktywne: true },
      usuwanie: { aktywne: true } });
    // Przełącznik decyzji: false — aktywny.
    const M_BEZ = modelZDecyzja('blokadaWstecznegoPrzedWlaczeniem', false);
    expect(M_BEZ.stanDzialan(we({ lista: W(10, 5), pomiar: pomiar(10, 5) })).wsteczny).toEqual(AKTYWNY);
    // Bez otwartej wizyty — powód stanu zmian (R-01), nie blokada.
    expect(M.stanDzialan(we({ lista: R1 })).wsteczny).toEqual(AKTYWNY);
  });
});

// Zachowane API etapu 4c-3. Sama tabela zawsze pobiera preparat z wierszListy, niezależnie od grupowania kursów.
describe('etap 4c-3 — zgodność funkcji modelu wielePreparatow i dopiskiWiersza', () => {
  const zWskaznikami = () => {
    const { w: x } = okno();
    loadBrowserScript('vilda_gh_wskazniki.js', x);
    return x.VildaGhPunktyKarta.model;
  };
  const wiele = (Mx, lista) => { const m = Mx.wielePreparatow(lista); return lista.map((p) => m.get(p)); };

  it('rozpoznaje zmianę preparatu w kursie i respektuje jawny wybór dopisku', () => {
    expect(wiele(M, R1)).toEqual(R1.map(() => false));
    const zmiana = [...R1.slice(0, 5), punkt('r1-x', 'continue', 9, 3, 25.1, 125.9, 0.7, { drug: 'Genotropin 12 mg' })];
    expect(wiele(M, zmiana)).toEqual(zmiana.map(() => true));
    expect(M.dopiskiWiersza(zmiana[0], true)).toEqual({ preparat: 'Omnitrope 10 mg', wiekKostny: '' });
    expect(M.dopiskiWiersza(zmiana[5], true)).toEqual({ preparat: 'Genotropin 12 mg', wiekKostny: '' });
    expect(M.dopiskiWiersza(zmiana[5], false)).toEqual({ preparat: '', wiekKostny: '' });
  });

  it('kursy osobno (moduł wskaźników): kurs zakończony Omnitrope i wznowienie Genotropin — bez preparatu; bez modułu — jedna lista', () => {
    const DWA = [...ZAMKNIETY.slice(0, 2), punkt('z-3b', 'end', 9, 0, 25, 125, 0.7),
      punkt('n-1', 'start', 11, 0, 30, 134, 0.9, { drug: 'Genotropin 12 mg' }), punkt('n-2', 'continue', 11, 6, 31, 137, 0.9, { drug: 'Genotropin 12 mg' })];
    expect(wiele(zWskaznikami(), DWA)).toEqual([false, false, false, false, false]);
    expect(wiele(M, DWA)).toEqual([true, true, true, true, true]);
    // zmiana preparatu w kursie zakończonym (ZAMKNIETY: Omnitrope → Genotropin przy Zakończeniu) — tylko jego punkty
    const Mw = zWskaznikami();
    const TRZY = [...ZAMKNIETY, ...DWA.slice(3)];
    expect(wiele(Mw, TRZY)).toEqual([true, true, true, false, false]);
  });

  it('punkt bez preparatu w kursie z dwoma — bez dopisku preparatu; pusta lista i nie-obiekty bez błędu', () => {
    const lista = [punkt('a', 'start', 7, 0, 21, 117, 0.5), punkt('b', 'continue', 7, 6, 22, 119.5, 0.6, { drug: '' }),
      punkt('c', 'continue', 8, 0, 23, 120, 0.6, { drug: 'Genotropin 12 mg' })];
    expect(wiele(M, lista)).toEqual([true, true, true]);
    expect(M.dopiskiWiersza(lista[1], true).preparat).toBe('');
    expect(M.wielePreparatow([]).size).toBe(0);
    expect(M.wielePreparatow(null).size).toBe(0);
    expect(M.wielePreparatow([null, 1, lista[0]]).get(lista[0])).toBe(false);
  });

  it('wiek kostny: „wiek kostny 12,0 l.”, ułamek bez zmian; brak, pusty, zero i tekst — bez dopisku', () => {
    const z = (boneAge) => M.dopiskiWiersza(punkt('bk', 'continue', 12, 0, 40, 150, 1.2, { boneAge }), false).wiekKostny;
    expect(z(12)).toBe('wiek kostny 12,0 l.');
    expect(z(11.5)).toBe('wiek kostny 11,5 l.');
    expect(z('10.75')).toBe('wiek kostny 10,75 l.');
    expect([z(null), z(''), z('  '), z(0), z('abc'), z(undefined)]).toEqual(['', '', '', '', '', '']);
    expect(T.wiekKostnyPunktu('9,5')).toBe('wiek kostny 9,5 l.');
  });
});

// Decyzje M 1–12 (2026-12-11; makieta etapu 4c, M1–M5): naprawa listy punktów w Karcie zamiast w DocPro. Dane fikcyjne.
describe('M 1–12 — naprawa uszkodzonych wpisów i powtórzonych identyfikatorów w Karcie', () => {

  it('teksty makiety M2–M4 dosłownie', () => {
    expect([1, 3, 5, 12, 22].map(T.usunietoUszkodzone)).toEqual([
      'Usunięto 1 uszkodzony wpis bez danych. Pozostałe punkty się nie zmieniły.',
      'Usunięto 3 uszkodzone wpisy bez danych. Pozostałe punkty się nie zmieniły.',
      'Usunięto 5 uszkodzonych wpisów bez danych. Pozostałe punkty się nie zmieniły.',
      'Usunięto 12 uszkodzonych wpisów bez danych. Pozostałe punkty się nie zmieniły.',
      'Usunięto 22 uszkodzone wpisy bez danych. Pozostałe punkty się nie zmieniły.']);
    expect(T.usunPrzyciskiem(1, 'Usuń uszkodzony wpis')).toBe('Usuń go przyciskiem „Usuń uszkodzony wpis” pod ostrzeżeniem.');
    expect(Z.TEKSTY.naprawa(1)).toBe(' Usuniesz go w Karcie pacjenta w Gabinecie, w otwartej wizycie.');
    expect(Z.TEKSTY.naprawa(3)).toBe(' Usuniesz je w Karcie pacjenta w Gabinecie, w otwartej wizycie.');
    expect(M.ostrzezenieUszkodzonych(1, true)).toBe(A.komunikatyUszkodzonych(1).ostrzezenie);
    expect(M.ostrzezenieUszkodzonych(1, false)).toBe('Lista punktów zawiera 1 uszkodzony wpis bez danych. Nie jest pokazywany w tabeli. Usuniesz go w Karcie pacjenta w Gabinecie, w otwartej wizycie.');
    expect(M.ostrzezenieUszkodzonych(2, false)).toBe('Lista punktów zawiera 2 uszkodzone wpisy bez danych. Nie są pokazywane w tabeli. Usuniesz je w Karcie pacjenta w Gabinecie, w otwartej wizycie.');
    expect([M.trescUszkodzonych(1, true), M.trescUszkodzonych(2, false)]).toEqual([NAPRAWA_W(1), NAPRAWA_POZA(2)]);
    expect([T.naprawIdentyfikatory, T.tenSamId]).toEqual(['Napraw identyfikatory', 'ten sam identyfikator']);
    expect(T.powtorzoneOstrzezenie(['9 l. 6 mies.', '9 l. 0 mies.'], true)).toBe('Dwa punkty na liście (9 l. 6 mies. i 9 l. 0 mies.) mają ten sam identyfikator, więc nie da się ich bezpiecznie edytować ani usuwać. Napraw identyfikatory — dane punktów się nie zmienią.');
    expect(T.powtorzoneOstrzezenie(['9 l. 6 mies.', '9 l. 0 mies.', '8 l. 0 mies.'], false)).toBe('Punkty na liście (9 l. 6 mies., 9 l. 0 mies. i 8 l. 0 mies.) mają powtórzone identyfikatory, więc nie da się ich bezpiecznie edytować ani usuwać. Naprawisz je w Karcie pacjenta w Gabinecie, w otwartej wizycie.');
    expect(T.naprawionoId(['9 l. 0 mies.'], [])).toBe('Usunięto powtórzoną kopię punktu 9 l. 0 mies.');
    expect(T.naprawionoId([], ['9 l. 6 mies.'])).toBe('Naprawiono identyfikatory: punkt 9 l. 6 mies. ma nowy identyfikator. Dane punktów się nie zmieniły.');
    expect(T.naprawionoId(['9 l. 0 mies.', '8 l. 0 mies.'], ['9 l. 6 mies.', '8 l. 6 mies.'])).toBe('Usunięto powtórzone kopie punktów 9 l. 0 mies. i 8 l. 0 mies. Naprawiono identyfikatory: punkty 9 l. 6 mies. i 8 l. 6 mies. mają nowe identyfikatory. Dane punktów się nie zmieniły.');
    expect(T.bladWizytyNaprawa).toBe('Naprawa listy punktów jest w tej wizycie, ale wizyty nie zapisano. Użyj „Zapisz zmiany”.');
  });

  it('kanalNaprawy (M 8): tam, gdzie „Dodaj punkt wsteczny” — otwarta wizyta w Gabinecie; poza nią przycisku nie ma', () => {
    const AKT = { widoczna: true, aktywna: true, oczekiwanie: false, powod: null }, BRAK = { widoczna: false, aktywna: false, oczekiwanie: false, powod: null };
    expect(M.kanalNaprawy(we())).toEqual(AKT);
    expect(M.kanalNaprawy(we({ tryb: 'edit', snapshotId: 's1', najnowsza: 's1' }))).toEqual(AKT);
    expect(M.kanalNaprawy(we({ prezentacja: 'okno', wiazanie: null }))).toEqual(BRAK);
    expect(M.kanalNaprawy(we({ prezentacja: 'okno' }))).toEqual(BRAK);
    expect(M.kanalNaprawy(we({ wiazanie: null, tryb: 'browse', zrodlo: 'pokazana' }))).toEqual(BRAK);
    expect(M.kanalNaprawy(we({ gotowe: false }))).toEqual(BRAK);
    expect(M.kanalNaprawy(we({ zapisywanie: true }))).toEqual({ widoczna: true, aktywna: false, oczekiwanie: false, powod: null });
    expect(M.kanalNaprawy(we({ zajeta: true, wiazanie: { blocked: true } }))).toEqual({ widoczna: true, aktywna: false, oczekiwanie: true, powod: null });
    expect(M.kanalNaprawy(we({ wiazanie: { blocked: true, message: T.innaLista } }))).toMatchObject({ widoczna: true, aktywna: false, powod: T.innaLista });
    expect(M.kanalNaprawy(we({ tryb: 'edit', snapshotId: 's1', najnowsza: 's2' }))).toMatchObject({ widoczna: true, aktywna: false, powod: T.starsza });
    expect(M.kanalNaprawy(we({ tryb: 'edit', snapshotId: 's1', najnowsza: undefined }))).toMatchObject({ widoczna: true, oczekiwanie: true });
    expect(M.kanalNaprawy(we({ pomiar: { gotowy: false } }))).toMatchObject({ widoczna: true, aktywna: false, oczekiwanie: true, powod: T.pomiarNiegotowy });
  });

  it('naprawUszkodzone (M 1): z listy znikają tylko wpisy bez danych, punkty te same i w tej samej kolejności', () => {
    const L = zamroz([R1[0], null, R1[1], 'x', R1[2], 7]);
    const r = M.naprawUszkodzone(L);
    expect(r).toMatchObject({ ok: true, liczba: 3 });
    expect(r.lista).toEqual([R1[0], R1[1], R1[2]]);
    r.lista.forEach((p, i) => expect(p).toBe([R1[0], R1[1], R1[2]][i]));
    expect(M.naprawUszkodzone(R1)).toMatchObject({ ok: false, liczba: 0 });
    expect(M.naprawUszkodzone(R1).lista).toEqual(R1);
    expect(M.tekstNaprawy('uszkodzone', r)).toBe('Usunięto 3 uszkodzone wpisy bez danych. Pozostałe punkty się nie zmieniły.');
    // Lista z samymi uszkodzonymi wpisami (pacjent „bez punktów”): naprawa też jest dostępna.
    expect(M.stanDzialan(we({ lista: [null] }))).toMatchObject({ rodzaj: 'start', wiersz: 2, uszkodzone: 1,
      naprawa: { rodzaj: 'uszkodzone', widoczna: true, aktywna: true } });
  });

  it('naprawIdentyfikatory (M 5): dokładna kopia znika; punkt z innymi danymi dostaje identyfikator z naprawy („x~n1”) na początku rekordu; reszta bez zmian', () => {
    const a = punkt('x', 'continue', 9, 0, 25, 125, 0.7), b = punkt('x', 'continue', 9, 6, 26, 128, 0.8);
    const L = zamroz([R1[0], a, b, { ...a }]);
    // Przykład z ALGORITHMS.md, P-GH-NAPRAWA.
    expect(M.tekstPowtorzonych(L, true)).toBe('Punkty na liście (9 l. 6 mies., 9 l. 0 mies. i 9 l. 0 mies.) mają powtórzone '
      + 'identyfikatory, więc nie da się ich bezpiecznie edytować ani usuwać. Napraw identyfikatory — dane punktów się nie zmienią.');
    const r = M.naprawIdentyfikatory(L);
    expect(r.ok).toBe(true);
    expect(r.lista.map((p) => p.id)).toEqual(['r1-1', 'x', 'x~n1']);
    expect(r.lista[0]).toBe(R1[0]);
    expect(r.lista[1]).toBe(L[1]);
    expect(Object.keys(r.lista[2])).toEqual(Object.keys(b));
    expect({ ...r.lista[2], id: 'x' }).toEqual(b);
    expect(r.kopie).toEqual([L[3]]);
    expect(r.nowe).toEqual([{ punkt: r.lista[2], stareId: 'x' }]);
    expect(M.tekstNaprawy('identyfikatory', r)).toBe('Usunięto powtórzoną kopię punktu 9 l. 0 mies. Naprawiono identyfikatory: punkt 9 l. 6 mies. ma nowy identyfikator. Dane punktów się nie zmieniły.');
    // Po naprawie lista nie ma powtórzeń: reguła zmiany przyjmuje edycję, a Karta odblokowuje „Edytuj”.
    expect(M.punktyPowtorzone(r.lista)).toEqual([]);
    expect(A.sprawdzZmiane(r.lista, r.lista).ok).toBe(true);
    expect(M.stanDzialan(we({ lista: r.lista }))).toMatchObject({ powtorzoneId: false, edycjaWierszy: { aktywne: true }, naprawa: { rodzaj: null } });
    // Lista bez powtórzeń — bez zmian.
    expect(M.naprawIdentyfikatory(R1)).toMatchObject({ ok: false, kopie: [], nowe: [] });
  });

  it('naprawIdentyfikatory (uwaga z przeglądu 11.12): kopia tylko przy tych samych danych we wszystkich polach poza id, także zagnieżdżonych — punkty różne w polu zagnieżdżonym zostają oba', () => {
    const a = punkt('x', 'continue', 9, 0, 25, 125, 0.7);
    // Przed poprawką odcisk z JSON.stringify(p, klucze) gubił pola zagnieżdżone i każda z tych par była „kopią” — jeden punkt znikał.
    const pary = [
      [{ ...a, zrodlo: { osrodek: 'Fikcyjny A' } }, { ...a, zrodlo: { osrodek: 'Fikcyjny B' } }],
      [{ ...a, historia: [{ igf1: 210 }] }, { ...a, historia: [{ igf1: 340 }] }],
      [{ ...a, zrodlo: { osrodek: 'Fikcyjny A' } }, { ...a, zrodlo: { osrodek: 'Fikcyjny A', uwaga: 'x' } }],
      [{ ...a, igf1: NaN }, { ...a, igf1: null }],
      [{ ...a, igf1: undefined }, { ...a }],
      [{ ...a, dose: 0 }, { ...a, dose: -0 }],
    ];
    for (const [p, q] of pary) {
      const r = M.naprawIdentyfikatory(zamroz([p, q]));
      expect(r.kopie).toEqual([]);
      expect(r.lista.map((x) => x.id)).toEqual(['x', 'x~n1']);
      expect(r.lista[0]).toBe(p);
      expect({ ...r.lista[1], id: 'x' }).toEqual(q);
    }
    // Dokładna kopia (te same dane także w polach zagnieżdżonych, inna kolejność kluczy) — znika jak dotąd.
    const p = { ...a, zrodlo: { osrodek: 'Fikcyjny A', daty: ['2026-06-17'] } };
    const kopia = { zrodlo: { daty: ['2026-06-17'], osrodek: 'Fikcyjny A' }, ...a };
    const r = M.naprawIdentyfikatory(zamroz([p, kopia]));
    expect(r.kopie).toEqual([kopia]);
    expect(r.lista).toEqual([p]);
    // Obiekt w cyklu (nie z zapisu JSON) — bez zawieszenia; punkty uznane za różne.
    const c1 = { ...a }, c2 = { ...a };
    c1.ja = c1; c2.ja = c2;
    expect(M.naprawIdentyfikatory([c1, c2]).lista.map((x) => x.id)).toEqual(['x', 'x~n1']);
  });

  it('naprawIdentyfikatory: identyfikator z naprawy omija identyfikatory listy; trzy punkty o jednym id (kopia drugiego); punkty bez id; wpisy uszkodzone zostają; idPrzedNaprawa', () => {
    const p1 = punkt('k', 'start', 7, 0, 21, 117, 0.5), p2 = punkt('k', 'continue', 7, 6, 22, 119.5, 0.6);
    const p3 = punkt('k', 'continue', 8, 6, 24, 123, 0.6);
    const L = zamroz([p1, p2, { ...p2 }, punkt('k~n1', 'continue', 8, 0, 23, 120, 0.6), p3, null]);
    const r = M.naprawIdentyfikatory(L);
    expect(r.lista.map((p) => (p ? p.id : p))).toEqual(['k', 'k~n2', 'k~n1', 'k~n3', null]);
    expect(r.kopie).toEqual([L[2]]);
    expect(r.nowe.map((x) => [x.punkt.id, x.stareId])).toEqual([['k~n2', 'k'], ['k~n3', 'k']]);
    const bezId = zamroz([{ ...p1, id: undefined }, { ...p2, id: undefined }]);
    const rb = M.naprawIdentyfikatory(bezId);
    expect(rb.lista.map((p) => p.id)).toEqual([undefined, 'undefined~n1']);
    expect(Object.keys(rb.lista[1])[0]).toBe('id');
    // Liczbowy identyfikator (dawne dane DocPro) — identyfikator z naprawy jest napisem.
    expect(M.naprawIdentyfikatory([{ ...p1, id: 1700000000000 }, { ...p2, id: 1700000000000 }]).lista[1].id).toBe('1700000000000~n1');
    // idPrzedNaprawa: identyfikator sprzed ostatniej naprawy albo null.
    expect(['x~n1', 'x~n1~n2', 'fikc-"t8"[2]~n12', 'x', 'x~n', 'x~na', '~n1', 'x~n1y', 7].map(M.idPrzedNaprawa))
      .toEqual(['x', 'x~n1', 'fikc-"t8"[2]', null, null, null, '', null, null]);
  });

  it('wczesniejszePunkty z listą (M 6): punkt z identyfikatorem z naprawy jest z wcześniejszej wizyty, gdy jego pierwotne id było na jej liście — niezależnie od danych; punkt tej wizyty — nie', () => {
    const a = punkt('x', 'continue', 9, 0, 25, 125, 0.7), b = punkt('x', 'continue', 9, 6, 26, 128, 0.8);
    const w1 = wiersz(PID_A, 'w1', 1, { ghTherapyPoints: [a, b] }, { clinicalDateISO: '2026-06-17' });
    const naprawiona = M.naprawIdentyfikatory([a, b]).lista;
    const nowy = punkt('c', 'continue', 10, 0, 27, 131, 0.8);
    expect(M.wczesniejszePunkty([w1], PID_A, 'otwarta')).toEqual(['x']);
    expect(M.wczesniejszePunkty([w1], PID_A, 'otwarta', [...naprawiona, nowy])).toEqual(['x', 'x~n1']);
    // Punktu z pierwotnym identyfikatorem nie ma już na liście (np. unieważniony) — pochodzenie zostaje.
    expect(M.wczesniejszePunkty([w1], PID_A, 'otwarta', [naprawiona[1]])).toEqual(['x', 'x~n1']);
    // Po kolejnej naprawie („x~n1~n1”) — tak samo; identyfikator z naprawy bez pierwotnego na liście wcześniejszej wizyty — nie.
    expect(M.wczesniejszePunkty([w1], PID_A, 'otwarta', [{ ...b, id: 'x~n1~n1' }, { ...b, id: 'y~n1' }])).toEqual(['x', 'x~n1~n1']);
    // „ta wizyta”: punkt 9 l. 6 mies. z identyfikatorem z naprawy to wciąż punkt wcześniejszej wizyty — bez odznaki.
    expect(M.punktDodanyWWizycie([w1], PID_A, 'otwarta', '2026-12-08', naprawiona, 114)).toBeNull();
    expect(M.punktDodanyWWizycie([w1], PID_A, 'otwarta', '2026-12-08', [...naprawiona, nowy], 120)).toBe('c');
    // Usunięcie w otwartej wizycie: punkt z identyfikatorem z naprawy — odmowa „wczesniejszy” (tylko „Unieważnij punkt”).
    const wcz = M.wczesniejszePunkty([w1], PID_A, 'otwarta', naprawiona);
    const u = M.ocenUsuniecia(naprawiona, 'x~n1', M.odciskPunktu(naprawiona[1]), { kanal: 'wizyta', wczesniejsze: wcz });
    expect(u).toMatchObject({ ok: false, kod: 'wczesniejszy' });
  });

  it('M 6 po poprawce danych (uwaga przeglądu do PR #1260): zmiana dawki punktu z identyfikatorem z naprawy w tej wizycie nie czyni go punktem tej wizyty', () => {
    const a = punkt('x', 'start', 9, 0, 25, 125, 0.7), b = punkt('x', 'continue', 9, 6, 26, 128, 0.8);
    const w1 = wiersz(PID_A, 'w1', 1, { ghTherapyPoints: [a, b] }, { clinicalDateISO: '2026-06-17' });
    const naprawiona = M.naprawIdentyfikatory([a, b]).lista;
    const e = edycja(naprawiona, 'x~n1', {}, { podawana: '0,9' });
    expect(e.ok).toBe(true);
    const po = e.lista;
    expect(po.find((p) => p.id === 'x~n1').doseAbs).toBe(0.9);
    const wcz = M.wczesniejszePunkty([w1], PID_A, 'otwarta', po);
    expect(wcz).toContain('x~n1');
    const zmieniony = po.find((p) => p.id === 'x~n1');
    expect(M.ocenUsuniecia(po, 'x~n1', M.odciskPunktu(zmieniony), { kanal: 'wizyta', wczesniejsze: wcz }))
      .toMatchObject({ ok: false, kod: 'wczesniejszy' });
    expect(M.ocenUniewaznienia(po, 'x~n1', M.odciskPunktu(zmieniony)).ok).toBe(true);
    expect(M.punktDodanyWWizycie([w1], PID_A, 'otwarta', '2026-12-08', po, 114)).toBeNull();
  });

  it('komunikatPoZmianie: linia naprawy bez dopisku o wskaźnikach; błąd zapisu wizyty — własny tekst', () => {
    const zm = [{ rodzaj: 'naprawiono', punkt: {}, tekst: T.usunietoUszkodzone(1) }];
    expect(M.komunikatPoZmianie(zm, 'new', true)).toEqual({ stan: 'ok', tekst: 'Usunięto 1 uszkodzony wpis bez danych. Pozostałe punkty się nie zmieniły.' });
    expect(M.komunikatPoZmianie(zm, 'edit', false)).toEqual({ stan: 'blad', tekst: T.bladWizytyNaprawa });
  });

  it('ostrzeżenie o powtórzonym id wymienia tylko punkty z powtórzonym id; przy uszkodzonych wpisach najpierw ich naprawa', () => {
    const dup = [...R1, { ...R1[0], id: 'r1-7' }];
    expect(M.punktyPowtorzone(dup).map((p) => M.wierszListy(p).wiek)).toEqual(['9 l. 9 mies.', '7 l. 0 mies.']);
    expect(M.stanDzialan(we({ lista: [...dup, null] }))).toMatchObject({ uszkodzone: 1, naprawa: { rodzaj: 'uszkodzone' } });
  });
});

describe('O 1–4 (decyzje właściciela 2026-12-12) — notatki o unieważnieniu jednej próby i ich cofnięcie po nieudanym zapisie', () => {
  const UW = zamroz([punkt('a', 'start', 9, 3, 26, 130, 0.8), punkt('b', 'continue', 10, 3, 29, 136, 0.9)]);
  const K3 = { pid: PID_A, visitId: 'fikc-wizyta-o', dataISO: '2026-12-12' };
  const OMYL = { ok: true, przyczyna: 'omylkowy', opis: '' };
  // Atrapa sejfu: notatki i nagrobki w pamięci, jak savePatientNoteOnce / getPatientNote / removeExistingPatientNote.
  function sejf({ zepsujUsuwanie = false } = {}) {
    const notatki = new Map(), nagrobki = new Set(), wywolania = [];
    const v = {
      isUnlocked: () => true, getCurrentUser: () => ({ userId: 'fikc-uzytkownik' }), assertSyncOperationSession: () => {},
      async savePatientNoteOnce(n) {
        wywolania.push(['zapis', n.id]);
        if (nagrobki.has(n.id)) return { id: n.id, saved: false, reason: 'deleted' };
        const s = notatki.get(n.id);
        if (s) return s.body === n.body ? { id: n.id, saved: true, reused: true } : { id: n.id, saved: false, reason: 'conflict', conflict: true };
        notatki.set(n.id, { ...n, rev: 1, updatedAtISO: '2026-12-12T10:00:00.000Z' });
        return { id: n.id, saved: true, reused: false };
      },
      async getPatientNote(id) { return notatki.get(id) || null; },
      async removeExistingPatientNote(z, opcje) {
        wywolania.push(['usun', z.id, z.baseRev, typeof opcje.isCurrent]);
        if (zepsujUsuwanie) throw new Error('fikcyjny błąd usuwania');
        if (!notatki.has(z.id)) return { id: z.id, removed: false, reason: 'missing' };
        notatki.delete(z.id); nagrobki.add(z.id);
        return { id: z.id, removed: true };
      },
    };
    return { v, notatki, nagrobki, wywolania };
  }
  const zSejfem = async (s, f) => {
    const przed = w.VildaVault;
    w.VildaVault = s.v;
    try { return await f({ ...K3, vault: s.v, userId: 'fikc-uzytkownik', token: 't' }); } finally { w.VildaVault = przed; }
  };

  it('teksty odmów (makieta O3–O4, O 2 i O 3) dosłownie — unieważnienie, połączenie punktów i kursów', () => {
    const listaU = M.tekstUniewaznienia(Z.TEKSTY.bladZapisu);
    expect(listaU).toBe('Nie unieważniono: przeglądarka nie zapisała listy punktów. Spróbuj ponownie.');
    expect(M.tekstPoCofnieciu(listaU, { zostalo: 0, ponow: T.ponowUniewaznienie }))
      .toBe('Nie unieważniono: przeglądarka nie zapisała listy punktów. Notatki bez zmian. Spróbuj ponownie.');
    expect(M.tekstPoCofnieciu(listaU, { zostalo: 1, ponow: T.ponowUniewaznienie })).toBe('Nie unieważniono: przeglądarka nie zapisała '
      + 'listy punktów, a notatka o unieważnieniu została w Notatkach. Ponów unieważnienie z tą samą przyczyną.');
    expect(M.tekstPoCofnieciu(listaU, { zostalo: 3, ponow: T.ponowUniewaznienie })).toBe('Nie unieważniono: przeglądarka nie zapisała '
      + 'listy punktów, a notatki o unieważnieniu zostały w Notatkach. Ponów unieważnienie z tą samą przyczyną.');
    expect(M.tekstPoCofnieciu(T.polaczBladListy, { zostalo: 0, ponow: T.ponowPolaczenie }))
      .toBe('Nie połączono: przeglądarka nie zapisała listy punktów. Notatki bez zmian. Spróbuj ponownie.');
    expect(M.tekstPoCofnieciu(T.polaczBladListy, { zostalo: 1, ponow: T.ponowPolaczenie })).toBe('Nie połączono: przeglądarka nie '
      + 'zapisała listy punktów, a notatka o unieważnieniu została w Notatkach. Ponów połączenie z tym samym wyborem.');
    expect(M.tekstPoCofnieciu(T.polaczBladListy, { zostalo: 1, ponow: T.ponowPolaczenieKursow })).toMatch(/ Ponów połączenie z tą samą przyczyną\.$/);
    // Inne odmowy: dopisek przed ostatnim zdaniem; ostatnie zdanie inne niż „Spróbuj ponownie.” zostaje.
    expect(M.tekstPoCofnieciu(T.kursZmieniony, { zostalo: 0 })).toBe('Nie unieważniono: punkty tego kursu zmieniły się, gdy okno było '
      + 'otwarte. Notatki bez zmian. Zamknij okno i otwórz je ponownie.');
    expect(M.tekstPoCofnieciu(T.kursZmieniony, { zostalo: 1, ponow: T.ponowUniewaznienie })).toBe('Nie unieważniono: punkty tego kursu '
      + 'zmieniły się, gdy okno było otwarte, a notatka o unieważnieniu została w Notatkach. Zamknij okno i otwórz je ponownie.');
    // Konflikt: odmowa mówi o notatce z inną przyczyną — bez dopisku; gdy notatka tej próby została — zdanie „też”.
    expect(M.tekstPoCofnieciu(T.kursKonflikt, { zostalo: 0, konflikt: true })).toBe(T.kursKonflikt);
    expect(M.tekstPoCofnieciu(T.polaczKonflikt, { zostalo: 1, konflikt: true }))
      .toBe(T.polaczKonflikt + ' Notatka o unieważnieniu z tej próby też została w Notatkach.');
    expect(M.tekstPoCofnieciu(listaU, null)).toBe(listaU);
    expect(T.notatkaNieobowiazuje).toBe('Ten punkt jest na liście punktów leczenia — to unieważnienie nie obowiązuje.');
  });

  it('zapiszNotatkiProby: po kolei; nagrobek po cofnięciu — id z „~p2”, „~p3”; konflikt zatrzymuje; ta sama treść — bez drugiego wpisu', async () => {
    const s = sejf(), n1 = M.notatkaUniewaznienia(UW[0], OMYL, K3), n2 = M.notatkaUniewaznienia(UW[1], OMYL, K3);
    await zSejfem(s, async (KK) => {
      const a = await M.zapiszNotatkiProby(KK, [n1, n2], () => true);
      expect(a).toEqual({ saved: true, conflict: false, zapisane: [n1, n2] });
      // Ponowienie z tą samą treścią — notatki użyte ponownie, bez nowych wpisów.
      const b = await M.zapiszNotatkiProby(KK, [n1, n2], () => true);
      expect(b.saved).toBe(true);
      expect(s.notatki.size).toBe(2);
      // Cofnięcie, potem ponowna próba z inną przyczyną: id z nagrobkiem — przyrostek „~p2”.
      expect(await M.cofnijNotatki(KK, a.zapisane)).toBe(0);
      expect([...s.nagrobki].sort()).toEqual([n1.id, n2.id].sort());
      const inna = M.notatkaUniewaznienia(UW[0], { ok: true, przyczyna: 'inna', opis: 'Fikcyjny opis' }, K3);
      const c = await M.zapiszNotatkiProby(KK, [inna], () => true);
      expect(c.zapisane.map((x) => x.id)).toEqual([inna.id + '~p2']);
      expect(M.odczytajUniewaznienie(c.zapisane[0])).toMatchObject({ pointId: 'a', przyczyna: 'inna', noteId: inna.id + '~p2' });
      // Notatka z „~p2” zostaje (cofnięcie nieudane) — ponowienie z inną przyczyną: konflikt pod „~p2”, bez „~p3”.
      const d = await M.zapiszNotatkiProby(KK, [n1, n2], () => true);
      expect(d).toEqual({ saved: false, conflict: true, zapisane: [] });
      expect(s.notatki.has(n2.id + '~p2')).toBe(false);
    });
  });

  it('zapiszNotatkiProby: po dziewięciu cofniętych próbach (nagrobki od id do „~p9”) dziesiąta zapisuje pod „~p10” (uwaga Codex)', async () => {
    const s = sejf(), n1 = M.notatkaUniewaznienia(UW[0], OMYL, K3);
    await zSejfem(s, async (KK) => {
      for (let i = 1; i <= 9; i += 1) {
        const r = await M.zapiszNotatkiProby(KK, [n1], () => true);
        expect(r.zapisane.map((x) => x.id)).toEqual([i < 2 ? n1.id : n1.id + '~p' + i]);
        expect(await M.cofnijNotatki(KK, r.zapisane)).toBe(0);
      }
      expect(s.nagrobki.size).toBe(9);
      const dziesiata = await M.zapiszNotatkiProby(KK, [n1], () => true);
      expect(dziesiata).toMatchObject({ saved: true, conflict: false });
      expect(dziesiata.zapisane.map((x) => x.id)).toEqual([n1.id + '~p10']);
      expect(M.odczytajUniewaznienie(dziesiata.zapisane[0])).toMatchObject({ pointId: 'a', noteId: n1.id + '~p10' });
    });
  });

  it('cofnijNotatki: usuwa tylko notatki tej próby (znacznik), w tym samym sejfie; nieudane usunięcie — liczba notatek, które zostały', async () => {
    const n1 = M.notatkaUniewaznienia(UW[0], OMYL, K3), n2 = M.notatkaUniewaznienia(UW[1], OMYL, K3);
    const s = sejf();
    await zSejfem(s, async (KK) => {
      await M.zapiszNotatkiProby(KK, [n1, n2], () => true);
      // Pod id n2 jest teraz inna notatka (np. zmieniona gdzie indziej) — nie z tej próby, zostaje.
      s.notatki.set(n2.id, { ...s.notatki.get(n2.id), body: M.notatkaUniewaznienia(UW[1], { ok: true, przyczyna: 'zdublowany', opis: '' }, K3).body });
      expect(await M.cofnijNotatki(KK, [n1, n2])).toBe(1);
      expect(s.notatki.has(n1.id)).toBe(false);
      expect(s.notatki.has(n2.id)).toBe(true);
      expect(s.wywolania.filter((x) => x[0] === 'usun')).toEqual([['usun', n1.id, 1, 'function']]);
      // Notatki już nie ma — cofnięta.
      expect(await M.cofnijNotatki(KK, [n1])).toBe(0);
    });
    const z = sejf({ zepsujUsuwanie: true });
    await zSejfem(z, async (KK) => {
      await M.zapiszNotatkiProby(KK, [n1, n2], () => true);
      expect(await M.cofnijNotatki(KK, [n1, n2])).toBe(2);
      expect(z.notatki.size).toBe(2);
    });
    // Inny sejf niż w oknie (wylogowanie, inne konto) — bez usuwania, notatki zostają.
    const inny = sejf();
    await zSejfem(inny, async (KK) => {
      await M.zapiszNotatkiProby(KK, [n1], () => true);
      expect(await M.cofnijNotatki({ ...KK, userId: 'fikc-inny' }, [n1])).toBe(1);
      expect(inny.wywolania.filter((x) => x[0] === 'usun')).toEqual([]);
    });
  });

  it('liniaNotatki (O 4): tylko notatka unieważnienia tego pacjenta; bez pewnej listy (brak bloku Karty) — ukryta', () => {
    const n = M.notatkaUniewaznienia(UW[0], OMYL, K3);
    const el = { dataset: {}, hidden: false, className: '', textContent: '' };
    const przed = w.document.createElement;
    w.document.createElement = () => el;
    try {
      expect(K.liniaNotatki(PID_A, { id: 'notatka-1', patientId: PID_A, body: 'x' })).toBeNull();
      expect(K.liniaNotatki(PID_B, n)).toBeNull();
      const linia = K.liniaNotatki(PID_A, n);
      expect(linia).toBe(el);
      expect([el.className, el.textContent, el.hidden]).toEqual(['vilda-gh-uniew-nieobow', T.notatkaNieobowiazuje, true]);
    } finally { w.document.createElement = przed; }
  });
});
