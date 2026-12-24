// P-OTYLOSC-DO-KARTY, etap 3, krok 1 (docs/OTYLOSC_DO_KARTY_PLAN.md — plan w szkicu PR #1288): siatka przypadków
// monitora leczenia otyłości w DocPro (obesity_therapy_monitor.js) z zamrożonym wynikiem — dodanie, poprawka i usunięcie
// punktu, rysunek tabeli cykli z redukcjami, baner porządkowania, „Uzupełnij z formularza” i zapis w dzienniku leczenia.
//
// Monitor działa w PRAWDZIWYM docpro.html (wszystkie skrypty strony w jej kolejności): korzysta z modułu cykli
// (vilda_cykle_leczenia.js), kryteriów ChPL (rozpoznanie leku), silnika BMI-SDS, listy leków z obesity_therapy.js i sejfu,
// a brak któregoś z nich zmieniłby wynik po cichu. Lekarz działa tak jak w aplikacji: pola formularza monitora ze zdarzeniem
// „input”/„change”, przyciski rodzaju wizyty (onclick → window.obesityAddTherapyPoint), ołówek ✎ i ✕ w tabeli, przyciski
// banera, komunikatu i podpowiedzi dawek, „Uzupełnij z formularza”. Karta modułu bez dostępu PRO jest ukryta, więc
// przyciski naciskamy przez element.click() w stronie, a tekst czytamy z textContent. Trzy wywołania globalnego API
// monitora wchodzą do siatki wprost: obesityTherapyMonitorSetPoints (stan wyjściowy, jak lista z zapisanej wizyty),
// obesityTherapyMonitorAssignDrug (przypisanie leku punktom bez leku, jak przycisk „Ustaw” z obesity_therapy.js)
// i obesityTherapyMonitorSkok (usunięty wpis z Karty pacjenta: „Dodaj ponownie w DocPro →”).
// Okna confirm/alert odbiera Playwright: treść i udzielona odpowiedź (z przypadku) trafiają do wyniku.
//
// Dwa tryby. „Formularz” — bez pacjenta: lista żyje w formularzu i w VildaPersistence. „Dziennik” — fikcyjne konto
// sejfu, zapisana i wczytana („Odtwórz zapis”) pacjentka albo pacjent: lista monitora to projekcja dziennika leczenia,
// a każda zmiana zapisuje wersję wpisu (notatka `leczenie-otylosci`). Zapasowy odczyt listy z sejfu (O — gdy lista jest
// pusta, a pacjent wczytany) nie ma nic do roboty po „Odtwórz zapis” ani po „Nowy pomiar” (listę ustawia applyLoadedData);
// po przeładowaniu strony ściga się z przywróceniem sesji (wynik zależy od chwili). Siatka sprawdza go deterministycznie:
// inna ramka tej karty zapisuje pustą listę w sessionStorage (prawdziwe zdarzenie storage), a w sejfie są dwie wizyty.
//
// Zrzut po każdej akcji: lista punktów (wszystkie pola) i jej zapis w VildaPersistence, komunikat w miejscu przycisków,
// pasek edycji, baner porządkowania, podpowiedź braku Włączenia, przydział do cyklu, zdanie „Lek z wpisu: …” pod listą
// leków (lek, który trafi do wpisu, choć lista stoi na „– wybierz –”), stan przycisków rodzaju wizyty
// z powodami, liczniki, bloki cykli (nagłówek z wynikiem, kolumny, wiersze z redukcjami i klasą wyróżnienia, zwinięcie),
// przerwy między cyklami, pola formularza monitora i płeć w formularzu głównym, pola oznaczone jako błędne, fokus,
// „Ostatni wzrost”, podpowiedzi dawek, liczba zdarzeń `vilda:therapy-points-changed` z monitora i powody, z którymi
// strona oznaczyła wizytę jako zmienioną (VildaSaveStatusIndicator.notifyExternalChange — w siatce jedyna droga, bo
// wskaźnik zapisu pomija niezaufane zdarzenia pól); w trybie dziennika także tytuły notatek dziennika i projekcja
// VildaDziennikOtylosci.zloz(notatki, []).punkty. Po wpisaniu pól (bez akcji) — zrzut podglądu: przydział, przyciski,
// „Ostatni wzrost”, podpowiedzi dawek, „Lek z wpisu: …”.
//
// Fokus: bez dostępu PRO karta jest ukryta (display:none), więc focus() monitora nic nie robi i pole `fokus` jest null.
// Dlatego przypadki „karta widoczna (PRO)” zakładają fikcyjne konto sejfu z dostępem PRO (jak tryb dziennika, ale bez
// pacjenta), otwierają kartę „Leczenie otyłości” na zakładce monitora i zamrażają, gdzie trafia fokus po komunikatach
// o błędzie (Hf: brak daty, brak albo błędny wzrost; CyZ i druga ścieżka R6: data wizyty kończącej cykl).
//
// Deterministyczność: własna chwila DZIS (page.clock.install + resume — czas płynie, ale „dziś” stoi; 12:00 daleko od
// północy), strefa Europe/Warsaw i język pl-PL w kontekście, świeży kontekst na przypadek (stan modułu monitora: płeć
// z sejfu, edycja, zwinięcie cykli, kopia migawki — nie przecieka), czekanie na koniec pracy sejfu zamiast stałego czasu,
// identyfikatory nadawane losowo (punkt formularza: czas + dopisek; wpis i wersja dziennika) zamienione na id-1, id-2…
// w kolejności pierwszego pojawienia się w wyniku. Źródło BMI-SDS: domyślne strony (OLAF). Przypadki z polem `dzis`
// (godzina zawsze w id) idą tuż po północy: data lokalna różni się wtedy od daty UTC (zimą 00:00–01:00, latem
// 00:00–02:00), więc liczenie „dziś” albo daty wizyty w UTC zamiast lokalnie zmienia wynik. O 23:30 obie daty są równe —
// takie przypadki nic by nie wnosiły.
//
// Limity: każde czekanie i akcja Playwrighta — LIMIT_KROKU, cały przypadek — LIMIT_PRZYPADKU; po PRZERWIJ_PO błędach
// przypadków siatka kończy się od razu (zepsuty monitor nie czeka po kolei pełnego limitu w każdym przypadku). Błąd
// przypadku niesie w jednej linii jego id, etap (kontekst, otwieranie, zrzut startu, krok n, cisza albo zrzut po kroku
// n), to, na co czekano, i błędy strony; błąd ciszy albo zrzutu w trakcie pracy sejfu — otwarte i ostatnie wywołanie
// sejfu z ramkami stosu.
//
// Moduł importuje wyłącznie node:* — listę PLIKI ma czytać reguła CI (tests/support/odlamki-e2e.mjs, etap 0 planu; jak
// listę z gh-kalkulator-siatka.mjs), także w Vitest i w konfiguracji WebKit. Wzorce czyta się leniwie (wczytajWzorzec),
// nigdy przy imporcie. Dane wyłącznie fikcyjne.
import { readFileSync, writeFileSync } from 'node:fs';

const KORZEN = new URL('../../', import.meta.url);
export const PLIK_WZORCA = new URL('../fixtures/otylosc-monitor-wzorzec.json', import.meta.url);
export const PLIK_WZORCA_DZIENNIKA = new URL('../fixtures/otylosc-monitor-dziennik-wzorzec.json', import.meta.url);
export const ADRES = 'http://127.0.0.1:4173/docpro.html';

// Pliki repozytorium, od których zależy wynik siatki: monitor i moduły, które liczą lub rozstrzygają za niego — cykle
// i dziennik (vilda_cykle_leczenia.js), rozpoznanie leku (obesity_response_criteria.js), BMI-SDS i dane LMS
// (vilda_bmi.js), lista leków z dawkami ChPL (obesity_therapy.js i jego tabela vilda_otylosc_leki_dane.js), formularz
// główny (app.js), data pomiaru wizyty (vilda_dob_age.js), zapis listy (vilda_persistence_adapter.js). Dla trybu
// dziennika także: sejf (vilda_vault.js), karta pacjenta z „Wczytaj tego pacjenta” (vilda_auth_ui.js), okno „Co chcesz
// zrobić?” z „Odtwórz zapis” (custom-fixes.js) i samo odtworzenie zapisu — applyLoadedData: lista punktów, płeć w #sex
// z zamianą „K” → „F” (vilda_data_import_export.js; app.js tylko przekazuje do niego wywołanie). Strona testowa to cały
// docpro.html (nic z niego nie wycinamy); jego zmianę poza numerami ?v= wykrywa reguła CI osobno (dokumentyBezWersji),
// więc nie ma go na liście. Błąd strony z innego skryptu docpro.html (ok. 220 plików) też czerwieni siatkę, ale takich
// plików lista nie obejmuje — wykrywa je nocna regresja.
export const PLIKI = ['obesity_therapy_monitor.js', 'vilda_cykle_leczenia.js', 'obesity_response_criteria.js', 'obesity_therapy.js',
  'vilda_otylosc_leki_dane.js', 'vilda_bmi.js', 'app.js', 'vilda_dob_age.js', 'vilda_persistence_adapter.js', 'vilda_vault.js',
  'vilda_auth_ui.js', 'custom-fixes.js', 'vilda_data_import_export.js'];

// Znacznik <script> pliku w docpro.html (adres z ?v=) — do sprawdzenia, że strona ładuje te pliki, bez wpisywania wersji.
export function wersjaWDocPro(plik) {
  const html = readFileSync(new URL('docpro.html', KORZEN), 'utf8');
  const m = new RegExp('<script\\b[^>]*\\bsrc="' + plik.replace(/\./g, '\\.') + '(\\?v=[^"]*)?"').exec(html);
  if (!m) throw new Error('docpro.html nie ładuje: ' + plik);
  return plik + (m[1] || '');
}

// Środa 18.11.2026, 12:00 czasu polskiego.
export const DZIS = '2026-11-18T12:00:00+01:00';
// Ten sam dzień tuż po północy (czas zimowy: 23:30 UTC poprzedniego dnia) i środa 15.07.2026 tuż po północy w czasie
// letnim (22:30 UTC poprzedniego dnia; o tej porze inna jest też data liczona ze stałym przesunięciem +1 h).
const POLNOC_ZIMA = '2026-11-18T00:30:00+01:00';
const POLNOC_LATO = '2026-07-15T00:30:00+02:00';
const LIMIT_KROKU = 30_000;
const LIMIT_PRZYPADKU = 3 * 60_000;
const PRZERWIJ_PO = 3;
export const WEGOVY = 'Wegovy (semaglutyd) – s.c. 1×/tydz.';
export const SAXENDA = 'Saxenda (liraglutyd) – s.c. 1×/dobę';
export const MOUNJARO = 'Mounjaro (tirzepatyd) – s.c. 1×/tydz.';
// Substancja z atrybutu data-substance listy leku (z twardym łącznikiem w „GLP‑1”).
export const SEMAGLUTYD = 'Semaglutyd (agonista receptora GLP‑1)';
const HASLO = 'E2e#SiatkaMonitora!26';

// Punkt w zapisie wizyty. Wzrost null = punkt bez wzrostu; reszta pól w `inne`.
const P = (id, type, data, lata, mies, masa, wzrost, lek, dawka = '', inne = {}) => ({
  id, type, dateISO: data, ageYears: lata, ageMonths: mies, weight: masa, height: wzrost, drug: lek, substance: '', dose: dawka, ...inne,
});

// ── Stany wyjściowe ─────────────────────────────────────────────────────────────────────────────────────────────────

export const STANY = {
  S0: { opis: 'pusto', plec: 'M', punkty: () => [] },
  S1: { opis: 'cykl aktywny, chłopiec, Wegovy', plec: 'M', punkty: () => [
    P('a1', 'start', '2026-03-10', 13, 0, 92, 165, WEGOVY, '0,25 mg'),
    P('a2', 'continue', '2026-06-09', 13, 3, 88.5, 166, WEGOVY, '1,7 mg'),
    P('a3', 'continue', '2026-09-08', 13, 6, 86.2, null, WEGOVY, '2,4 mg')] },
  S2: { opis: 'cykl zakończony, dorosła, Saxenda', plec: 'F', punkty: () => [
    P('b1', 'start', '2025-01-14', 41, 2, 104, 168, SAXENDA, '0,6 mg / dobę'),
    P('b2', 'continue', '2025-04-15', 41, 5, 99.1, 168, SAXENDA, '3,0 mg / dobę'),
    P('b3', 'end', '2025-07-15', 41, 8, 96.4, 168, SAXENDA, '3,0 mg / dobę')] },
  S3: { opis: 'dwa cykle z przerwą, Saxenda → Wegovy, dorosły', plec: 'M', punkty: () => [
    P('c1', 'start', '2024-02-06', 45, 0, 118, 180, SAXENDA, '0,6 mg / dobę'),
    P('c2', 'continue', '2024-05-07', 45, 3, 112.5, 180, SAXENDA, '3,0 mg / dobę'),
    P('c3', 'end', '2024-08-06', 45, 6, 110, 180, SAXENDA, '3,0 mg / dobę'),
    P('c4', 'start', '2025-03-04', 46, 1, 114, 180, WEGOVY, '0,25 mg'),
    P('c5', 'continue', '2025-06-03', 46, 4, 106.8, null, WEGOVY, '1,7 mg')] },
  S3s: { opis: 'dwa cykle z przerwą, ten sam lek (Saxenda), dorosły', plec: 'M', punkty: () => [
    P('s1', 'start', '2024-02-06', 45, 0, 118, 180, SAXENDA, '0,6 mg / dobę'),
    P('s2', 'continue', '2024-05-07', 45, 3, 112.5, 180, SAXENDA, '3,0 mg / dobę'),
    P('s3', 'end', '2024-08-06', 45, 6, 110, 180, SAXENDA, '3,0 mg / dobę'),
    P('s4', 'start', '2025-03-04', 46, 1, 114, 180, SAXENDA, '0,6 mg / dobę'),
    P('s5', 'continue', '2025-06-03', 46, 4, 108.1, 180, SAXENDA, '3,0 mg / dobę')] },
  S4: { opis: 'cykl bez Włączenia, dziewczynka, Wegovy', plec: 'F', punkty: () => [
    P('d1', 'continue', '2026-02-03', 14, 1, 81, 162, WEGOVY, '1,0 mg'),
    P('d2', 'continue', '2026-05-05', 14, 4, 78.4, 163, WEGOVY, '2,4 mg')] },
  S5a: { opis: 'stary zapis: dwa Włączenia w jednym cyklu', plec: 'F', punkty: () => [
    P('e1', 'start', '2024-01-12', 40, 0, 104, 170, SAXENDA, '0,6 mg / dobę'),
    P('e2', 'start', '2024-04-12', 40, 3, 99, 170, SAXENDA, '3,0 mg / dobę'),
    P('e3', 'end', '2024-07-12', 40, 6, 97, 170, SAXENDA, '3,0 mg / dobę')] },
  S5b: { opis: 'stary zapis: zmiana substancji w cyklu (Saxenda → Wegovy)', plec: 'F', punkty: () => [
    P('f1', 'start', '2024-01-09', 40, 0, 102, 165, SAXENDA, '0,6 mg / dobę'),
    P('f2', 'continue', '2024-04-09', 40, 3, 98, 165, SAXENDA, '3,0 mg / dobę'),
    P('f3', 'continue', '2024-07-09', 40, 6, 96.5, 165, WEGOVY, '0,25 mg'),
    P('f4', 'continue', '2024-10-08', 40, 9, 94, 165, WEGOVY, '1,0 mg')] },
  S5c: { opis: 'stary zapis: Włączenie i Zakończenie bez daty', plec: 'F', punkty: () => [
    P('g1', 'start', '', 38, 0, 96, 172, SAXENDA, '0,6 mg / dobę'),
    P('g2', 'continue', '2024-05-14', 38, 4, 93, 172, SAXENDA, '3,0 mg / dobę'),
    P('g3', 'end', '', 38, 9, 91, 172, SAXENDA, '3,0 mg / dobę')] },
  S5d: { opis: 'stary zapis: wizyta przed Włączeniem', plec: 'F', punkty: () => [
    P('h1', 'continue', '2024-01-09', 40, 0, 101, 166, SAXENDA, '0,6 mg / dobę'),
    P('h2', 'start', '2024-02-06', 40, 1, 100, 166, SAXENDA, '1,2 mg / dobę'),
    P('h3', 'continue', '2024-05-07', 40, 4, 96, 166, SAXENDA, '3,0 mg / dobę')] },
  S5e: { opis: 'stary zapis: Zakończenie bez wizyt', plec: 'F', punkty: () => [
    P('i1', 'start', '2024-01-09', 40, 0, 101, 166, SAXENDA, '0,6 mg / dobę'),
    P('i2', 'end', '2024-06-04', 40, 5, 95, 166, SAXENDA, '3,0 mg / dobę'),
    P('i3', 'end', '2024-09-03', 40, 8, 94, 166, SAXENDA, '3,0 mg / dobę')] },
  S5f: { opis: 'stary zapis: Zakończenie z innym lekiem', plec: 'F', punkty: () => [
    P('j1', 'start', '2024-01-09', 40, 0, 101, 166, SAXENDA, '0,6 mg / dobę'),
    P('j2', 'continue', '2024-04-09', 40, 3, 97, 166, SAXENDA, '3,0 mg / dobę'),
    P('j3', 'end', '2024-07-09', 40, 6, 95, 166, WEGOVY, '1,0 mg')] },
  S5g: { opis: 'stary zapis: lek zmienia się w cyklu dwa razy', plec: 'F', punkty: () => [
    P('k1', 'start', '2024-01-09', 40, 0, 101, 166, SAXENDA, '0,6 mg / dobę'),
    P('k2', 'continue', '2024-04-09', 40, 3, 97, 166, WEGOVY, '1,0 mg'),
    P('k3', 'end', '2024-07-09', 40, 6, 95, 166, SAXENDA, '3,0 mg / dobę')] },
  S5h: { opis: 'stary zapis: drugie Włączenie z nową substancją', plec: 'F', punkty: () => [
    P('l1', 'start', '2024-01-09', 40, 0, 101, 166, SAXENDA, '0,6 mg / dobę'),
    P('l2', 'continue', '2024-04-09', 40, 3, 97, 166, SAXENDA, '3,0 mg / dobę'),
    P('l3', 'start', '2024-07-09', 40, 6, 95, 166, WEGOVY, '0,25 mg'),
    P('l4', 'continue', '2024-10-08', 40, 9, 93, 166, WEGOVY, '1,0 mg')] },
};

const TYPY = [['start', 'Włączenie'], ['continue', 'Kontynuacja'], ['end', 'Zakończenie']];
const dataPL = (iso) => iso.split('-').reverse().join('.');

// Grupa A (siatka): rodzaj wizyty × położenie daty względem cykli stanu wyjściowego. Wiek zgodny z datą, lek cyklu,
// w którym wypada data (po Zakończeniu — lek kolejnego cyklu), wzrost zawsze wpisany (R9 sprawdzają przypadki A+).
const POZYCJE = {
  S0: { pola: { masa: '90', wzrost: '167', lek: 'wegovy', dawka: '0,25 mg' }, miejsca: [['pierwszy punkt', '2026-11-10', 13, 8]] },
  S1: { pola: { masa: '85,4', wzrost: '167', lek: 'wegovy', dawka: '2,4 mg' },
    miejsca: [['przed Włączeniem', '2026-01-13', 12, 10], ['w trakcie cyklu', '2026-07-14', 13, 4], ['po ostatnim punkcie', '2026-11-10', 13, 8]] },
  S2: { pola: { masa: '95,2', wzrost: '168', lek: 'saxenda', dawka: '3,0 mg / dobę' },
    miejsca: [['przed Włączeniem', '2024-12-10', 41, 1], ['w trakcie cyklu', '2025-05-13', 41, 6], ['w dniu Zakończenia', '2025-07-15', 41, 8],
      ['po Zakończeniu', '2025-10-14', 41, 11]] },
  S3: { pola: { masa: '108,3', wzrost: '180', dawka: '1,7 mg' },
    miejsca: [['przed cyklem 1', '2024-01-09', 44, 11, 'saxenda'], ['w cyklu 1', '2024-06-04', 45, 4, 'saxenda'],
      ['w dniu Zakończenia cyklu 1', '2024-08-06', 45, 6, 'saxenda'], ['w przerwie', '2024-11-05', 45, 9, 'wegovy'],
      ['w cyklu 2', '2025-04-08', 46, 2, 'wegovy'], ['po ostatnim punkcie', '2025-09-02', 46, 7, 'wegovy']] },
  S4: { pola: { masa: '77,6', wzrost: '164', lek: 'wegovy', dawka: '2,4 mg' },
    miejsca: [['przed 1. punktem', '2026-01-06', 14, 0], ['w trakcie cyklu', '2026-03-31', 14, 3], ['po ostatnim punkcie', '2026-08-04', 14, 7]] },
  S5a: { pola: { masa: '96', wzrost: '170', lek: 'saxenda', dawka: '3,0 mg / dobę' }, miejsca: [['po Zakończeniu', '2024-09-10', 40, 8]] },
};

function przypadek(grupa, stan, opis, kroki, inne = {}) {
  const s = STANY[stan];
  return { id: [grupa, stan, opis].join(' | '), tryb: 'formularz', plec: s.plec, punkty: s.punkty(), kroki, ...inne };
}

// Jeden przypadek na położenie: trzy rodzaje wizyty po kolei, każdy od tego samego stanu wyjściowego (lista przywracana
// przez obesityTherapyMonitorSetPoints bez zrzutu — w tych krokach nie ma edycji ani podpowiedzi naprawy, które
// mogłyby przejść do następnego rodzaju). Stan wyjściowy sam w sobie zamrażają przypadki D.
export function przypadkiDodania() {
  const out = [];
  for (const [stan, { pola, miejsca }] of Object.entries(POZYCJE)) {
    for (const [miejsce, data, wiek, mies, lek] of miejsca) {
      const kroki = TYPY.flatMap(([typ], i) => [...(i ? [{ ustaw: STANY[stan].punkty(), bezZrzutu: true }] : []),
        { pola: { wiek, mies, ...pola, ...(lek ? { lek } : {}), data } }, { dodaj: typ }]);
      out.push(przypadek('A', stan, `${miejsce} (${dataPL(data)}): ${TYPY.map(([, nazwa]) => nazwa).join(', ')}`, kroki, { bezStartu: true }));
    }
  }
  return out;
}

// Pola dla Kontynuacji po ostatnim punkcie S1 — podstawa wariantów pól (A+).
const S1_PO = { wiek: 13, mies: 8, masa: '85,4', wzrost: '167', lek: 'wegovy', dawka: '2,4 mg', data: '2026-11-10' };
const S0_DZIECKO = { wiek: 13, mies: 8, masa: '90', wzrost: '167', lek: 'wegovy', dawka: '0,25 mg', data: '2026-11-10' };
const S0_DOROSLY = { wiek: 40, mies: 2, masa: '112', wzrost: '170', lek: 'saxenda', dawka: '0,6 mg / dobę', data: '2026-11-10' };
const S2_PO = { wiek: 41, mies: 11, masa: '95,2', wzrost: '168', lek: 'saxenda', dawka: '3,0 mg / dobę', data: '2025-10-14' };

// S1 z innym lekiem i dawką w Kontynuacji a2 — wpis bez leku, z lekiem spoza listy albo stary wpis z dawką bez leku.
const ORLISTAT = ['Orlistat', '120 mg 3× dziennie'];
const s1zLekiem = (lek, dawka) => STANY.S1.punkty().map((p) => (p.id === 'a2' ? { ...p, drug: lek, dose: dawka } : p));

export function przypadkiPol() {
  const A = (stan, opis, kroki, inne) => przypadek('A+', stan, opis, kroki, inne);
  const s1 = (zmiany) => ({ pola: { ...S1_PO, ...zmiany } });
  return [
    A('S1', 'Kontynuacja bez daty wizyty (R8)', [s1({ data: '' }), { dodaj: 'continue' }]),
    A('S1', 'Kontynuacja bez daty wizyty (R8), potem płeć „Kobieta” w formularzu głównym: oznaczenie pola „Data” zostaje (M6)',
      [s1({ data: '' }), { dodaj: 'continue' }, { plec: 'F' }]),
    A('S1', 'Kontynuacja z jutrzejszą datą 19.11.2026 — pytanie, tak', [s1({ data: '2026-11-19' }), { dodaj: 'continue' }]),
    A('S1', 'Kontynuacja z jutrzejszą datą 19.11.2026 — pytanie, nie', [s1({ data: '2026-11-19' }), { dodaj: 'continue', potwierdz: [false] }]),
    A('S1', 'Kontynuacja z dzisiejszą datą 18.11.2026 — bez pytania', [s1({ data: '2026-11-18' }), { dodaj: 'continue' }]),
    A('S1', 'o 00:30 (czas zimowy): Kontynuacja z dzisiejszą datą 18.11.2026 — bez pytania', [s1({ data: '2026-11-18' }), { dodaj: 'continue' }],
      { dzis: POLNOC_ZIMA }),
    A('S1', 'o 00:30 (czas zimowy): Kontynuacja z jutrzejszą datą 19.11.2026 — pytanie, tak', [s1({ data: '2026-11-19' }), { dodaj: 'continue' }],
      { dzis: POLNOC_ZIMA }),
    A('S2', 'Włączenie z datą z przyszłości 01.12.2026 — pytanie, nie', [{ pola: { ...S2_PO, data: '2026-12-01' } }, { dodaj: 'start', potwierdz: [false] }]),
    A('S0', 'Włączenie chłopca bez wzrostu (R9)', [{ pola: { ...S0_DZIECKO, wzrost: '' } }, { dodaj: 'start' }]),
    A('S0', 'Włączenie dorosłego bez wzrostu (R9)', [{ pola: { ...S0_DOROSLY, wzrost: '' } }, { dodaj: 'start' }]),
    A('S1', 'Zakończenie chłopca bez wzrostu (R9)', [s1({ wzrost: '' }), { dodaj: 'end' }]),
    A('S3', 'Zakończenie dorosłego bez wzrostu', [{ pola: { wiek: 46, mies: 7, masa: '104,9', wzrost: '', lek: 'wegovy', dawka: '2,4 mg', data: '2025-09-02' } },
      { dodaj: 'end' }]),
    A('S1', 'Kontynuacja bez wzrostu', [s1({ wzrost: '' }), { dodaj: 'continue' }]),
    A('S1', 'wzrost „abc”', [s1({ wzrost: 'abc' }), { dodaj: 'continue' }]),
    A('S1', 'wzrost „0”', [s1({ wzrost: '0' }), { dodaj: 'continue' }]),
    A('S1', 'wzrost z przecinkiem „167,4”', [s1({ wzrost: '167,4' }), { dodaj: 'continue' }]),
    A('S1', 'masa „0”', [s1({ masa: '0' }), { dodaj: 'continue' }]),
    A('S1', 'masa pusta', [s1({ masa: '' }), { dodaj: 'continue' }]),
    A('S1', 'masa „0,4”', [s1({ masa: '0,4' }), { dodaj: 'continue' }]),
    A('S1', 'masa z przecinkiem „85,45”', [s1({ masa: '85,45' }), { dodaj: 'continue' }]),
    A('S1', 'wiek 0 l. 0 mies.', [s1({ wiek: 0, mies: 0 }), { dodaj: 'continue' }]),
    A('S1', 'wiek 0 l. 1 mies.', [s1({ wiek: 0, mies: 1 }), { dodaj: 'continue' }]),
    A('S1', 'wiek i miesiące puste', [s1({ wiek: '', mies: '' }), { dodaj: 'continue' }]),
    A('S1', 'miesiące puste', [s1({ mies: '' }), { dodaj: 'continue' }]),
    A('S1', 'wiek „13,5” lat', [s1({ wiek: '13,5', mies: '' }), { dodaj: 'continue' }]),
    A('S1', 'miesiące „14”', [s1({ wiek: 13, mies: 14 }), { dodaj: 'continue' }]),
    A('S1', 'R6: Kontynuacja innym lekiem (Saxenda)', [s1({ lek: 'saxenda', dawka: '3,0 mg / dobę' }), { dodaj: 'continue' }]),
    A('S1', 'R6: Zakończenie innym lekiem (Saxenda)', [s1({ lek: 'saxenda', dawka: '3,0 mg / dobę' }), { dodaj: 'end' }]),
    A('S2', 'R6: Włączenie nowego cyklu innym lekiem (Wegovy) po Zakończeniu', [{ pola: { ...S2_PO, lek: 'wegovy', dawka: '0,25 mg' } }, { dodaj: 'start' }]),
    A('S1', 'Kontynuacja bez leku (lista „– wybierz –”)', [s1({ lek: '' }), { dodaj: 'continue' }]),
    // M12 (P-OTYLOSC-MONITOR-LEK): dawka bez leku — odmowa; bez dawki wizyta bez leku zapisuje się jak dotąd.
    ...[['S0', 'start', 'Włączenie', S0_DZIECKO], ['S1', 'continue', 'Kontynuacja', S1_PO], ['S1', 'end', 'Zakończenie', S1_PO]]
      .map(([stan, typ, nazwa, pola]) => A(stan, `M12: ${nazwa} z dawką bez leku, potem bez dawki`,
        [{ pola: { ...pola, lek: '' } }, { dodaj: typ }, { pola: { dawka: '' } }, { dodaj: typ }])),
    A('S1', 'M12: wszystkie wpisy z lekiem spoza listy (Orlistat), dawka bez leku — pacjent niezapisany, więc odmowa bez rady o Karcie, potem Kontynuacja bez dawki',
      [s1({ lek: '', dawka: ORLISTAT[1] }), { dodaj: 'continue' }, { dodaj: 'end' }, { pola: { dawka: '' } }, { dodaj: 'continue' }],
      { punkty: STANY.S1.punkty().map((p) => ({ ...p, drug: ORLISTAT[0], dose: ORLISTAT[1] })) }),
    A('S2', 'R4: Kontynuacja po Zakończeniu → „Zapisz jako Włączenie nowego cyklu”', [{ pola: S2_PO }, { dodaj: 'continue' },
      { komunikat: 'Zapisz jako Włączenie nowego cyklu' }]),
    A('S2', 'R4: Kontynuacja po Zakończeniu → „Cykl bez Włączenia…”', [{ pola: S2_PO }, { dodaj: 'continue' },
      { komunikat: 'Cykl bez Włączenia — leczenie rozpoczęte poza monitorowaniem' }]),
    A('S2', 'R4: Kontynuacja po Zakończeniu → „Anuluj”', [{ pola: S2_PO }, { dodaj: 'continue' }, { komunikat: 'Anuluj' }]),
    A('S0', 'R4: pierwszy punkt jako Kontynuacja → „Zapisz jako Włączenie”', [{ pola: S0_DZIECKO }, { dodaj: 'continue' },
      { komunikat: 'Zapisz jako Włączenie' }]),
    A('S0', 'R4: pierwszy punkt jako Kontynuacja → „Cykl bez Włączenia…”', [{ pola: S0_DZIECKO }, { dodaj: 'continue' },
      { komunikat: 'Cykl bez Włączenia — leczenie rozpoczęte poza monitorowaniem' }]),
    A('S1', 'dawka z kropką „0.25”', [s1({ dawka: '0.25' }), { dodaj: 'continue' }]),
    A('S1', 'dawka z podpowiedzi ChPL (1,7 mg) i zapis', [s1({ dawka: '' }), { dawka: '1,7 mg / tydz.' }, { dodaj: 'continue' }]),
    A('S0', 'podpowiedzi dawek każdego leku i zaznaczenie wpisanej dawki', [{ pola: { lek: 'wegovy' } }, { pola: { lek: 'saxenda', dawka: '1,8 mg / dobę' } },
      { pola: { lek: 'mysimba', dawka: '' } }, { pola: { lek: 'mounjaro', dawka: '5 mg' } }, { pola: { lek: '' } }]),
    A('S1', 'przydział do cyklu i powody wyłączenia podczas wpisywania', [{ pola: { wiek: '', mies: '', data: '' } }, { pola: { wiek: 13, mies: 2 } },
      { pola: { data: '2026-01-13' } }, { pola: { data: '2026-07-14' } }, { pola: { lek: 'saxenda' } }, { pola: { data: '2026-11-10', lek: 'wegovy' } },
      { pola: { wzrost: '' } }]),
    A('S3', 'Kontynuacja w dniu Włączenia cyklu 2 (remis daty)', [{ pola: { wiek: 46, mies: 1, masa: '113', wzrost: '180', lek: 'wegovy', dawka: '0,25 mg',
      data: '2025-03-04' } }, { dodaj: 'continue' }]),
    A('S1', 'karta widoczna (PRO): Kontynuacja bez daty wizyty (R8)', [s1({ data: '' }), { dodaj: 'continue' }], { karta: true }),
    A('S0', 'karta widoczna (PRO): Włączenie chłopca bez wzrostu (R9)', [{ pola: { ...S0_DZIECKO, wzrost: '' } }, { dodaj: 'start' }], { karta: true }),
    A('S1', 'karta widoczna (PRO): wzrost „abc”', [s1({ wzrost: 'abc' }), { dodaj: 'continue' }], { karta: true }),
    A('S1', 'karta widoczna (PRO): dawka bez leku (M12) — fokus na liście leków', [s1({ lek: '' }), { dodaj: 'continue' }], { karta: true }),
  ];
}

export function przypadkiPoprawki() {
  const B = (stan, opis, kroki, inne) => przypadek('B', stan, opis, kroki, inne);
  return [
    B('S1', 'poprawka masy Kontynuacji', [{ olowek: 'a2' }, { pola: { masa: '87,9' } }, { zapisz: 'continue' }]),
    B('S1', 'poprawka wieku Kontynuacji (13 l. 5 mies.)', [{ olowek: 'a2' }, { pola: { wiek: 13, mies: 5 } }, { zapisz: 'continue' }]),
    B('S1', 'poprawka masy Włączenia — pytanie o punkt odniesienia: nie, tak', [{ olowek: 'a1' }, { pola: { masa: '92,6' } },
      { zapisz: 'start', potwierdz: [false] }, { zapisz: 'start' }]),
    B('S1', 'Kontynuacja → Włączenie (drugie w cyklu)', [{ olowek: 'a2' }, { zapisz: 'start' }]),
    B('S1', 'Włączenie → Kontynuacja: nie, tak', [{ olowek: 'a1' }, { zapisz: 'continue', potwierdz: [false] }, { zapisz: 'continue' }]),
    B('S2', 'Kontynuacja → Zakończenie (drugie w cyklu)', [{ olowek: 'b2' }, { zapisz: 'end' }]),
    B('S2', 'Zakończenie → Kontynuacja', [{ olowek: 'b3' }, { zapisz: 'continue' }]),
    B('S3', 'Zakończenie cyklu 1 → Kontynuacja (połączenie cykli)', [{ olowek: 'c3' }, { zapisz: 'continue' }]),
    B('S3s', 'data przenosi Kontynuację do cyklu 1: nie, tak', [{ olowek: 's5' }, { pola: { data: '2024-06-04' } }, { zapisz: 'continue', potwierdz: [false] },
      { zapisz: 'continue' }]),
    B('S3s', 'data wyprowadza Kontynuację poza cykl 2 (osobny cykl)', [{ olowek: 's5' }, { pola: { data: '2024-10-01' } }, { zapisz: 'continue' }]),
    B('S3', 'data Kontynuacji cyklu 2 w przerwie', [{ olowek: 'c5' }, { pola: { data: '2024-11-05' } }, { zapisz: 'continue' }]),
    B('S3', 'data Kontynuacji cyklu 1 w cyklu 2 (inny lek)', [{ olowek: 'c2' }, { pola: { data: '2025-04-08' } }, { zapisz: 'continue' }]),
    B('S1', 'lek Kontynuacji → Saxenda (R6)', [{ olowek: 'a2' }, { pola: { lek: 'saxenda' } }, { zapisz: 'continue' }]),
    B('S1', 'poprawka punktu bez wzrostu (bez dopisywania wzrostu)', [{ olowek: 'a3' }, { pola: { masa: '86' } }, { zapisz: 'continue' }]),
    B('S1', 'usunięcie wzrostu Kontynuacji: nie, tak', [{ olowek: 'a2' }, { pola: { wzrost: '' } }, { zapisz: 'continue', potwierdz: [false] },
      { zapisz: 'continue' }]),
    B('S1', 'usunięcie dawki: nie, tak', [{ olowek: 'a2' }, { pola: { dawka: '' } }, { zapisz: 'continue', potwierdz: [false] }, { zapisz: 'continue' }]),
    B('S1', 'usunięcie daty Kontynuacji: nie, tak', [{ olowek: 'a2' }, { pola: { data: '' } }, { zapisz: 'continue', potwierdz: [false] },
      { zapisz: 'continue' }]),
    B('S1', 'usunięcie dawki, wzrostu i daty naraz — jedno pytanie', [{ olowek: 'a2' }, { pola: { dawka: '', wzrost: '', data: '' } },
      { zapisz: 'continue' }]),
    B('S1', 'data z przyszłości przy poprawce: nie, tak', [{ olowek: 'a3' }, { pola: { data: '2026-11-19' } }, { zapisz: 'continue', potwierdz: [false] },
      { zapisz: 'continue' }]),
    B('S1', 'o 00:30 (czas zimowy): data dzisiejsza 18.11.2026 przy poprawce — bez pytania', [{ olowek: 'a3' }, { pola: { data: '2026-11-18' } },
      { zapisz: 'continue' }], { dzis: POLNOC_ZIMA }),
    B('S1', 'o 00:30 (czas zimowy): data z przyszłości 19.11.2026 przy poprawce: nie, tak', [{ olowek: 'a3' }, { pola: { data: '2026-11-19' } },
      { zapisz: 'continue', potwierdz: [false] }, { zapisz: 'continue' }], { dzis: POLNOC_ZIMA }),
    B('S1', 'anulowanie edycji', [{ olowek: 'a2' }, { pola: { masa: '80' } }, { anulujEdycje: true }]),
    B('S1', 'ołówek na innym punkcie w trakcie edycji', [{ olowek: 'a2' }, { olowek: 'a3' }]),
    B('S1', 'usunięcie wzrostu Włączenia (R9)', [{ olowek: 'a1' }, { pola: { wzrost: '' } }, { zapisz: 'start' }]),
    B('S2', 'usunięcie wzrostu Zakończenia dorosłej: tak', [{ olowek: 'b3' }, { pola: { wzrost: '' } }, { zapisz: 'end' }]),
    B('S1', 'poprawka z wiekiem 0 l. 0 mies.', [{ olowek: 'a2' }, { pola: { wiek: 0, mies: 0 } }, { zapisz: 'continue' }]),
    B('S1', 'poprawka ze wzrostem „abc”', [{ olowek: 'a2' }, { pola: { wzrost: 'abc' } }, { zapisz: 'continue' }]),
    B('S4', 'Kontynuacja → Włączenie w cyklu bez Włączenia: nie, tak', [{ olowek: 'd1' }, { zapisz: 'start', potwierdz: [false] }, { zapisz: 'start' }]),
    B('S5c', 'poprawka masy Włączenia bez daty (bez dopisywania daty)', [{ olowek: 'g1' }, { pola: { masa: '95,5' } }, { zapisz: 'start' }]),
    {
      ...przypadek('B', 'S1', 'lek nierozpoznany (Ozempic) zostaje przy poprawce masy', [{ olowek: 'a2' }, { pola: { masa: '88' } }, { zapisz: 'continue' }]),
      punkty: STANY.S1.punkty().map((p) => (p.id === 'a2' ? { ...p, drug: 'Ozempic (semaglutyd) – s.c. 1×/tydz.' } : p)),
    },
    {
      ...przypadek('B', 'S1', 'punkt z samą substancją: lista dobiera lek po substancji', [{ olowek: 'a2' }, { pola: { masa: '88' } }, { zapisz: 'continue' }]),
      punkty: STANY.S1.punkty().map((p) => (p.id === 'a2' ? { ...p, drug: '', substance: SEMAGLUTYD } : p)),
    },
    B('S1', 'karta widoczna (PRO): poprawka ze wzrostem „abc”', [{ olowek: 'a2' }, { pola: { wzrost: 'abc' } }, { zapisz: 'continue' }], { karta: true }),
    // P-OTYLOSC-MONITOR-LEK: lekarz ma na liście Saxendę z poprzedniej czynności, a poprawia wpis bez leku, z lekiem spoza
    // listy albo stary wpis z dawką bez leku. Lek wpisu zostaje, a po edycji wraca Saxenda.
    ...[['wpis bez leku', '', ''], ['lek spoza listy (Orlistat)', ...ORLISTAT]].flatMap(([opis, lek, dawka]) => [
      B('S1', `${opis} przy wybranej Saxendzie: poprawka masy`, [{ pola: { lek: 'saxenda' } }, { olowek: 'a2' }, { pola: { masa: '88' } },
        { zapisz: 'continue' }], { punkty: s1zLekiem(lek, dawka) }),
      B('S1', `${opis} przy wybranej Saxendzie: anulowanie edycji`, [{ pola: { lek: 'saxenda' } }, { olowek: 'a2' }, { anulujEdycje: true }],
        { punkty: s1zLekiem(lek, dawka) }),
    ]),
    B('S1', 'dwie edycje pod rząd (Wegovy, potem Orlistat) przy wybranej Saxendzie', [{ pola: { lek: 'saxenda' } }, { olowek: 'a1' }, { olowek: 'a2' },
      { anulujEdycje: true }], { punkty: s1zLekiem(...ORLISTAT) }),
    B('S1', 'stary wpis z dawką bez leku przy wybranej Saxendzie: poprawka masy', [{ pola: { lek: 'saxenda' } }, { olowek: 'a2' }, { pola: { masa: '88' } },
      { zapisz: 'continue' }], { punkty: s1zLekiem('', '1,7 mg') }),
    B('S1', 'stary wpis z dawką bez leku: zmiana dawki (M12), potem wybór leku', [{ olowek: 'a2' }, { pola: { dawka: '2,4 mg' } }, { zapisz: 'continue' },
      { pola: { lek: 'wegovy' } }, { zapisz: 'continue' }], { punkty: s1zLekiem('', '1,7 mg') }),
    // Lista cofnięta w edycji na „– wybierz –” nie usuwa leku z wpisu; mówi o tym zdanie pod listą.
    B('S1', '„– wybierz –” w edycji wpisu z lekiem z listy (Wegovy) i poprawka masy', [{ olowek: 'a2' }, { pola: { lek: '' } }, { pola: { masa: '88' } },
      { zapisz: 'continue' }]),
    // Lek wybrany przez lekarza w trakcie edycji zostaje na liście po zapisie; po anulowaniu i po przejściu do innego
    // wpisu wraca Saxenda sprzed edycji.
    ...[['zapis', { zapisz: 'continue' }], ['anulowanie edycji', { anulujEdycje: true }], ['ołówek przy innym wpisie i anulowanie', { olowek: 'a3' }, { anulujEdycje: true }]]
      .map(([opis, ...kroki]) => B('S1', `wpis bez leku przy wybranej Saxendzie: lekarz wybiera Wegovy, ${opis}`,
        [{ pola: { lek: 'saxenda' } }, { olowek: 'a2' }, { pola: { lek: 'wegovy' } }, ...kroki], { punkty: s1zLekiem('', '') })),
  ];
}

export function przypadkiUsuniecia() {
  const C = (stan, opis, kroki, inne) => przypadek('C', stan, opis, kroki, inne);
  return [
    C('S1', 'usunięcie Kontynuacji: nie, tak', [{ usun: 'a2', potwierdz: [false] }, { usun: 'a2' }]),
    C('S1', 'usunięcie Włączenia: nie, tak', [{ usun: 'a1', potwierdz: [false] }, { usun: 'a1' }]),
    C('S3', 'usunięcie Zakończenia między cyklami (połączenie cykli)', [{ usun: 'c3' }]),
    C('S2', 'usunięcie Zakończenia ostatniego cyklu', [{ usun: 'b3' }]),
    C('S3', 'usunięcie Włączenia cyklu 2', [{ usun: 'c4' }]),
    C('S1', 'usunięcie edytowanego punktu', [{ olowek: 'a2' }, { usun: 'a2' }]),
    C('S1', 'usunięcie innego punktu w trakcie edycji', [{ olowek: 'a2' }, { usun: 'a3' }]),
    { ...C('S0', 'usunięcie jedynego punktu', [{ usun: 'z1' }]), punkty: [P('z1', 'start', '2026-10-06', 13, 7, 90, 167, WEGOVY, '0,25 mg')] },
  ];
}

// Grupa D: sam rysunek tabeli (stan wyjściowy i ewentualnie kolejne listy przez obesityTherapyMonitorSetPoints).
export function przypadkiBrzegow() {
  const D = (opis, plec, punkty, kroki = []) => ({ id: 'D | ' + opis, tryb: 'formularz', plec, punkty, kroki });
  const dzien = (i) => `2024-${String(1 + Math.floor(i / 2)).padStart(2, '0')}-${i % 2 ? '16' : '02'}`;
  const redukcje = [99.95, 99.9499, 100.05, 100, 95.05, 94.95, 104.95, 105.05];
  const dwa = (masa, typ2 = 'continue', typ1 = 'start') => [P('r1', typ1, '2024-01-02', 40, 0, 100, 170, SAXENDA), P('r2', typ2, '2024-04-02', 40, 3, masa, 170, SAXENDA)];
  const wiek = (id) => [['2016-03-10', 8, 0, 38, 130], ['2020-09-10', 12, 6, 61, 152], ['2026-02-10', 17, 11, 88, 171], ['2026-03-10', 18, 0, 88.4, 171.2]]
    .map(([data, l, m, masa, wzrost], i) => P(id + i, i ? 'continue' : 'start', data, l, m, masa, wzrost, WEGOVY, '1,0 mg'));
  const cykl = (pre, n, rok, typy, masa0, lek) => Array.from({ length: n }, (_, i) => P(pre + i, i === 0 ? typy[0] : i === n - 1 ? typy[1] : 'continue',
    `${rok + Math.floor(i / 12)}-${String(1 + (i % 12)).padStart(2, '0')}-05`, 30 + Math.floor(i / 12), i % 12, (masa0 * 10 - i * 4) / 10, 175, lek, ''));
  const stany = Object.entries(STANY).filter(([k]) => k !== 'S0')
    .map(([k, s]) => ({ id: `D | ${k} | stan wyjściowy: ${s.opis}`, tryb: 'formularz', plec: s.plec, punkty: s.punkty(), kroki: [] }));
  return [
    ...stany,
    D('płeć w formularzu głównym zmieniona po narysowaniu listy: „Kobieta”, potem „Mężczyzna” (M6)', 'M', STANY.S4.punkty(), [{ plec: 'F' }, { plec: 'M' }]),
    D('płeć w formularzu głównym usunięta po „Kobieta” (pole bez płci): BMI-SDS „—”, nie liczone z zapamiętaną płcią (M6)', 'M',
      STANY.S4.punkty(), [{ plec: 'F' }, { plec: '' }]),
    D('redukcja masy w wierszach na brzegach zaokrąglenia (−0,05 / −0,0501 / +0,05 / 0 / ±4,95 / ±5,05 %)', 'M',
      [P('r0', 'start', '2024-01-02', 40, 0, 100, 170, SAXENDA), ...redukcje.map((m, i) => P('r' + (i + 1), 'continue', dzien(i + 2), 40, 1 + i, m, 170, SAXENDA))]),
    D('wynik cyklu w nagłówku na brzegach zaokrąglenia; cykl zakończony i bez Włączenia', 'M', dwa(99.95), [
      { ustaw: dwa(99.9499) }, { ustaw: dwa(100.05) }, { ustaw: dwa(95.05) }, { ustaw: dwa(94.95) }, { ustaw: dwa(99.95, 'end') },
      { ustaw: dwa(99.95, 'continue', 'continue') }, { ustaw: dwa(95, 'end', 'continue') }]),
    D('redukcja BMI przy wzroście dziecka (masa rośnie, BMI spada)', 'F', [P('w1', 'start', '2025-09-02', 12, 0, 70, 150, WEGOVY, '0,25 mg'),
      P('w2', 'continue', '2026-03-03', 12, 6, 71, 155, WEGOVY, '1,7 mg'), P('w3', 'continue', '2026-09-01', 13, 0, 70.03, 150, WEGOVY, '2,4 mg')]),
    D('BMI-SDS chłopca: 8 l., 12,5 l., 17 l. 11 mies., 18 l.', 'M', wiek('m')),
    D('BMI-SDS dziewczynki: 8 l., 12,5 l., 17 l. 11 mies., 18 l.', 'F', wiek('k')),
    D('punkt bez wzrostu z zapisanym BMI (stary zapis)', 'M', [P('o1', 'start', '2024-01-02', 40, 0, 100, 170, SAXENDA),
      P('o2', 'continue', '2024-04-02', 40, 3, 98, null, SAXENDA, '', { bmi: 33.9 }), P('o3', 'continue', '2024-07-02', 40, 6, 97, 0, SAXENDA, '', { bmi: 33.6 })]),
    D('zaokrąglenia masy, wzrostu i BMI; dawka z kropką; masa od pacjenta', 'M', [P('z1', 'start', '2024-01-02', 40, 0, 99.95, 162.5, WEGOVY, '0.25 mg'),
      P('z2', 'continue', '2024-02-06', 40, 1, 99.9499, 162.49, WEGOVY, '0.5'), P('z3', 'continue', '2024-03-05', 40, 2, 70.05, 150, WEGOVY, '1,0 mg'),
      P('z4', 'continue', '2024-04-02', 40, 3, 88.25, 162.9, WEGOVY, '1.7 mg', { weightSource: 'pacjent' })]),
    // Drugi krok: same punkty bez dat, bieżący cykl bez Włączenia — podpowiedź zależy od kolejności po wieku.
    D('punkty bez dat: kolejność po wieku, przerwa i czas cyklu w miesiącach', 'F', [P('n1', 'continue', '2024-05-14', 38, 4, 93, 172, SAXENDA),
      P('n2', 'start', '', 38, 0, 96, 172, SAXENDA), P('n3', 'end', '', 38, 9, 91, 172, SAXENDA), P('n4', 'start', '', 39, 2, 92, 172, WEGOVY),
      P('n5', 'continue', '2025-04-01', 39, 5, 89.5, 172, WEGOVY)], [{ ustaw: [P('m1', 'start', '', 38, 0, 96, 172, SAXENDA),
      P('m2', 'continue', '', 38, 3, 94, 172, SAXENDA), P('m3', 'end', '', 38, 9, 91, 172, SAXENDA), P('m4', 'continue', '', 39, 2, 92, 172, WEGOVY)] }]),
    D('granice odczytu dat (format, rok 1900–2200, dzień miesiąca)', 'M', [P('t1', 'start', '1.2.2024', 40, 0, 100, 170, SAXENDA),
      P('t2', 'continue', '2024-02-29', 40, 1, 99, 170, SAXENDA), P('t3', 'continue', '12.04.2024', 40, 3, 98, 170, SAXENDA),
      P('t4', 'end', '2024-07-01', 40, 6, 97, 170, SAXENDA)], [{ ustaw: [
      P('u1', 'start', '1900-01-01', 30, 0, 100, 170, SAXENDA), P('u2', 'continue', '1899-12-31', 30, 1, 99.5, 170, SAXENDA),
      P('u3', 'continue', '2024-02-30', 30, 2, 99, 170, SAXENDA), P('u4', 'continue', '2024-13-01', 30, 3, 98.5, 170, SAXENDA),
      P('u5', 'continue', '2024-00-10', 30, 4, 98, 170, SAXENDA), P('u6', 'continue', '2024-01-32', 30, 5, 97.5, 170, SAXENDA),
      P('u7', 'continue', '2024-01-00', 30, 6, 97, 170, SAXENDA), P('u8', 'continue', '2200-12-31', 30, 7, 96.5, 170, SAXENDA),
      P('u9', 'continue', '2201-01-01', 30, 8, 96, 170, SAXENDA), P('u10', 'continue', '31.04.2024', 30, 9, 95.5, 170, SAXENDA)] }]),
    D('liczba punktów w nagłówku (4, 22, 12) i zwijanie zakończonych cykli', 'M', [...cykl('x', 4, 2018, ['start', 'end'], 120, SAXENDA),
      ...cykl('y', 22, 2020, ['start', 'end'], 118, SAXENDA), ...cykl('v', 12, 2023, ['start', 'continue'], 116, WEGOVY)],
    [{ rozwin: 2 }, { rozwin: 2 }]),
    D('przerwy: ten sam dzień, 1 dzień, 2 dni; zmiana czasu w trakcie cyklu', 'F', [
      P('q1', 'start', '2024-01-02', 40, 0, 100, 170, SAXENDA), P('q2', 'end', '2024-03-05', 40, 2, 97, 170, SAXENDA),
      P('q3', 'start', '2024-03-05', 40, 2, 97, 170, WEGOVY), P('q4', 'continue', '2024-04-02', 40, 3, 95.5, 170, WEGOVY),
      P('q5', 'end', '2024-06-04', 40, 5, 94, 170, WEGOVY), P('q6', 'start', '2024-06-05', 40, 5, 94, 170, SAXENDA),
      P('q7', 'end', '2024-10-29', 40, 9, 92, 170, SAXENDA), P('q8', 'start', '2024-10-31', 40, 9, 92, 170, MOUNJARO, '2,5 mg'),
      P('q9', 'continue', '2025-04-01', 41, 2, 88, 170, MOUNJARO, '5 mg')]),
    D('kolejność tablicy różna od dat przy równym wieku: podpowiedź braku Włączenia po sortowaniu', 'M', [
      P('p3', 'continue', '2025-02-04', 40, 0, 97, 170, SAXENDA), P('p1', 'start', '2024-01-09', 40, 0, 100, 170, SAXENDA),
      P('p2', 'end', '2024-06-04', 40, 0, 98, 170, SAXENDA)]),
    D('leki: etykieta z łącznikiem, sama substancja, „– wybierz –”, lek nierozpoznany; przypisanie leku punktom bez leku', 'M', [
      P('g1', 'start', '2022-01-04', 40, 0, 110, 175, 'Saxenda (liraglutyd) - s.c. 1x/dobę', '0,6 mg'), P('g2', 'end', '2022-06-07', 40, 5, 104, 175, 'Saxenda (liraglutyd) - s.c. 1x/dobę'),
      P('g3', 'start', '2023-01-03', 41, 0, 108, 175, '', '0,25 mg', { substance: SEMAGLUTYD }), P('g4', 'end', '2023-06-06', 41, 5, 101, 175, '', '', { substance: SEMAGLUTYD }),
      P('g5', 'start', '2024-01-02', 42, 0, 106, 175, '– wybierz –', '0,6 mg'), P('g6', 'end', '2024-06-04', 42, 5, 103, 175, ''),
      P('g7', 'start', '2025-01-07', 43, 0, 104, 175, 'Ozempic (semaglutyd) – s.c. 1×/tydz.', '0,25 mg'), P('g8', 'continue', '2025-04-01', 43, 3, 99, 175, '')],
    [{ przypisz: [WEGOVY, SEMAGLUTYD] }, { przypisz: [WEGOVY, SEMAGLUTYD] }]),
    D('przypisanie leku, gdy wszystkie punkty mają lek; pusty lek', 'M', STANY.S1.punkty(), [{ przypisz: [SAXENDA, ''] }, { przypisz: ['– wybierz –', ''] }]),
    D('lek cyklu z wizyty przed Włączeniem, gdy Włączenie i dalsze wizyty są bez leku', 'F', [
      P('h1', 'continue', '2024-01-09', 40, 0, 101, 166, SAXENDA, '0,6 mg / dobę'), P('h2', 'start', '2024-02-06', 40, 1, 100, 166, ''),
      P('h3', 'continue', '2024-05-07', 40, 4, 96, 166, '')]),
  ];
}

export function przypadkiBanera() {
  const E = (stan, opis, kroki, inne) => przypadek('E', stan, opis, kroki, inne);
  return [
    E('S5a', '„Zmień 12.04.2024 na Kontynuację”: nie, tak', [{ baner: 'Zmień 12.04.2024 na Kontynuację', potwierdz: [false] },
      { baner: 'Zmień 12.04.2024 na Kontynuację' }]),
    E('S5a', '„Dopisz Zakończenie przed 12.04.2024” i zapis Zakończenia', [{ baner: 'Dopisz Zakończenie przed 12.04.2024' },
      { pola: { wiek: 40, mies: 3, masa: '99,2', wzrost: '170', lek: 'saxenda', dawka: '3,0 mg / dobę', data: '2024-04-11' } }, { dodaj: 'end' }]),
    E('S5d', '„Edytuj wizytę 09.01.2024” i poprawka daty', [{ baner: 'Edytuj wizytę 09.01.2024' }, { pola: { data: '2024-02-13', mies: 1 } },
      { zapisz: 'continue' }]),
    E('S5e', '„Usuń to Zakończenie”: nie, tak', [{ baner: 'Usuń to Zakończenie', potwierdz: [false] }, { baner: 'Usuń to Zakończenie' }]),
    E('S5b', 'R6 w dwóch krokach: Zakończenie starego leku, potem Włączenie z ołówka', [{ baner: 'Dopisz Zakończenie przed 09.07.2024' },
      { pola: { wiek: 40, mies: 6, masa: '96,5', wzrost: '165', lek: 'saxenda', dawka: '3,0 mg / dobę', data: '2024-07-09' } }, { dodaj: 'end' },
      { komunikat: 'Edytuj wizytę 09.07.2024' }, { zapisz: 'start' }]),
    E('S5b', 'R6: „Edytuj wizytę 09.07.2024” i poprawka leku na Saxendę', [{ baner: 'Edytuj wizytę 09.07.2024' }, { pola: { lek: 'saxenda' } },
      { zapisz: 'continue' }]),
    E('S5f', 'Zakończenie z innym lekiem: „Edytuj wizytę 09.07.2024” i poprawka leku', [{ baner: 'Edytuj wizytę 09.07.2024' },
      { pola: { lek: 'saxenda', dawka: '3,0 mg / dobę' } }, { zapisz: 'end' }]),
    E('S5g', 'lek zmienia się dwa razy: „Edytuj wizytę 09.04.2024” i poprawka leku na Saxendę', [{ baner: 'Edytuj wizytę 09.04.2024' },
      { pola: { lek: 'saxenda', dawka: '3,0 mg / dobę' } }, { zapisz: 'continue' }]),
    E('S5h', 'drugie Włączenie z nową substancją: „Dopisz Zakończenie przed 09.07.2024”', [{ baner: 'Dopisz Zakończenie przed 09.07.2024' }]),
    E('S5c', '„Uzupełnij datę” Włączenia i zapis', [{ baner: 'Uzupełnij datę' }, { pola: { data: '2024-01-16' } }, { zapisz: 'start' }]),
    E('S5a', 'karta widoczna (PRO): „Dopisz Zakończenie przed 12.04.2024” i zapis Zakończenia', [{ baner: 'Dopisz Zakończenie przed 12.04.2024' },
      { pola: { wiek: 40, mies: 3, masa: '99,2', wzrost: '170', lek: 'saxenda', dawka: '3,0 mg / dobę', data: '2024-04-11' } }, { dodaj: 'end' }],
    { karta: true }),
    E('S5h', 'karta widoczna (PRO): drugie Włączenie z nową substancją: „Dopisz Zakończenie przed 09.07.2024”',
      [{ baner: 'Dopisz Zakończenie przed 09.07.2024' }], { karta: true }),
  ];
}

export function przypadkiUzupelnienia() {
  const F = (stan, opis, kroki, inne) => przypadek('F', stan, opis, kroki, inne);
  return [
    F('S0', 'pusty formularz główny — okno z prośbą', [{ uzupelnij: true }]),
    F('S0', 'wiek, miesiące, masa i wzrost z formularza; data dzisiejsza', [{ uzupelnij: true }], { formularz: { age: 12, ageMonths: 4, weight: 70, height: 155 } }),
    F('S0', 'o 00:30 (czas zimowy): wiek, miesiące, masa i wzrost z formularza; data dzisiejsza', [{ uzupelnij: true }],
      { formularz: { age: 12, ageMonths: 4, weight: 70, height: 155 }, dzis: POLNOC_ZIMA }),
    F('S0', 'o 00:30 czasu letniego (15.07.2026): data dzisiejsza z formularza, potem Włączenie z tą datą', [{ uzupelnij: true }, { dodaj: 'start' }],
      { formularz: { age: 12, ageMonths: 4, weight: 70, height: 155 }, dzis: POLNOC_LATO }),
    F('S3', 'bez miesięcy; lek z ostatniego punktu z lekiem (Wegovy)', [{ uzupelnij: true }, { dodaj: 'continue' }],
      { formularz: { age: 46, ageMonths: '', weight: 104.5, height: 180 } }),
    {
      ...F('S1', 'lek z ostatniego punktu, który go ma (ostatni bez leku)', [{ uzupelnij: true }], { formularz: { age: 13, ageMonths: 8, weight: 85, height: 167 } }),
      punkty: STANY.S1.punkty().map((p) => (p.id === 'a3' ? { ...p, drug: '', substance: '' } : p)),
    },
    F('S1', 'tylko masa w formularzu głównym, potem Kontynuacja', [{ uzupelnij: true }, { dodaj: 'continue' }], { formularz: { weight: 84 } }),
    F('S0', 'Włączenie z datą z przyszłości po uzupełnieniu: nie', [{ uzupelnij: true }, { pola: { data: '2026-12-01' } }, { dodaj: 'start', potwierdz: [false] }],
      { formularz: { age: 12, ageMonths: 4, weight: 70, height: 155 } }),
    // P-OTYLOSC-MONITOR-LEK: w trakcie edycji przycisk przepisuje wiek, masę, wzrost i datę, a lek wpisu zostaje („lek
    // z poprzedniego punktu” dotyczy nowej wizyty). Data z formularza to dziś, więc przed zapisem wraca data wpisu.
    ...[['wpis bez leku', 'S1', 'a2', '2026-06-09', s1zLekiem('', '')], ['wpis z lekiem spoza listy (Orlistat)', 'S1', 'a2', '2026-06-09', s1zLekiem(...ORLISTAT)],
      ['wpis z innym lekiem z listy (Saxenda, ostatni wpis ma Wegovy)', 'S3', 'c2', '2024-05-07', STANY.S3.punkty()]]
      .map(([opis, stan, id, data, punkty]) => F(stan, `w trakcie edycji: ${opis}`, [{ olowek: id }, { uzupelnij: true }, { pola: { data } }, { zapisz: 'continue' }],
        { punkty, formularz: stan === 'S1' ? { age: 13, ageMonths: 3, weight: 87.5, height: 166.5 } : { age: 45, ageMonths: 3, weight: 112, height: 180 } })),
  ];
}

export function przypadkiFormularza() {
  return [...przypadkiDodania(), ...przypadkiPol(), ...przypadkiPoprawki(), ...przypadkiUsuniecia(), ...przypadkiBrzegow(), ...przypadkiBanera(),
    ...przypadkiUzupelnienia()];
}

// ── Grupa G: tryb dziennika ─────────────────────────────────────────────────────────────────────────────────────────

const WPIS_OD_PACJENTKI = { type: 'continue', dateISO: '2026-11-10', ageYears: 13, ageMonths: 6, weight: 74.6, weightSource: 'pacjent', height: 163.1,
  heightSource: 'pacjent', drug: WEGOVY, dose: '2,4 mg', comment: 'Fikcyjny komentarz testowy' };

export function przypadkiDziennika() {
  const G = (opis, plec, punkty, kroki, inne = {}) => ({ id: 'G | ' + opis, tryb: 'dziennik', plec, punkty, kroki, ...inne });
  const dziewczynka = () => [P('p-start', 'start', '2026-04-14', 13, 0, 80, 160, WEGOVY, '0,25 mg'),
    P('p-paz', 'continue', '2026-10-13', 13, 6, 75.2, 162.9, WEGOVY, '2,4 mg')];
  const chlopiec = () => [P('p-start', 'start', '2026-03-03', 14, 0, 90, 170, SAXENDA, '0,6 mg / dobę'),
    P('p-kont', 'continue', '2026-06-02', 14, 3, 87, 171, SAXENDA, '3,0 mg / dobę'), P('p-kont2', 'continue', '2026-09-01', 14, 6, 85.5, null, SAXENDA, '3,0 mg / dobę')];
  const zakonczony = () => [P('p-start', 'start', '2025-09-02', 13, 0, 82, 160, WEGOVY, '0,25 mg'),
    P('p-kont', 'continue', '2026-01-13', 13, 4, 78, 161, WEGOVY, '2,4 mg'), P('p-kon', 'end', '2026-06-02', 13, 9, 76.5, 162, WEGOVY, '2,4 mg')];
  const pola = (z) => ({ pola: { wiek: 13, mies: 7, masa: '74,3', wzrost: '163,4', lek: 'wegovy', dawka: '2,4 mg', data: '2026-11-17', ...z } });
  // P-OTYLOSC-MONITOR-LEK: Kontynuacja usunięta ✕, lekarz ma na liście Saxendę i wraca z Karty przez „Dodaj ponownie w DocPro →”.
  const zLekiem = (lek, dawka) => dziewczynka().map((p) => (p.id === 'p-paz' ? { ...p, drug: lek, dose: dawka } : p));
  const ponownie = [{ usun: '2026-10-13' }, { pola: { lek: 'saxenda' } }, { ponownie: '2026-10-13' }];
  return [
    G('wpis od pacjentki widoczny; Kontynuacja z monitora; drugie Włączenie odrzucone (R1)', 'F', dziewczynka(),
      [pola(), { dodaj: 'continue' }, pola({ masa: '74', data: '2026-11-18' }), { dodaj: 'start' }], { odPacjenta: [WPIS_OD_PACJENTKI] }),
    G('sama migawka: poprawka masy, usunięcie Kontynuacji, Zakończenie', 'M', chlopiec(),
      [{ olowek: 'p-kont' }, { pola: { masa: '86,5' } }, { zapisz: 'continue' }, { usun: '2026-09-01' },
        { pola: { wiek: 14, mies: 8, masa: '84', wzrost: '172', lek: 'saxenda', dawka: '3,0 mg / dobę', data: '2026-11-10' } }, { dodaj: 'end' }]),
    G('Włączenie nowego cyklu innym lekiem po Zakończeniu; Kontynuacja z lekiem poprzedniego cyklu odrzucona (R6)', 'F', zakonczony(),
      [pola({ lek: 'saxenda', dawka: '0,6 mg / dobę', data: '2026-09-01', mies: 0, masa: '77' }), { dodaj: 'start' },
        pola({ lek: 'wegovy', dawka: '2,4 mg', data: '2026-11-10', mies: 2, masa: '75,8', wzrost: '' }), { dodaj: 'continue' }]),
    G('Kontynuacja bez wzrostu, potem Zakończenie z datą dzisiejszą', 'F', dziewczynka(),
      [pola({ wzrost: '', data: '2026-11-03' }), { dodaj: 'continue' }, pola({ data: '2026-11-18', masa: '73,8' }), { dodaj: 'end' }]),
    G('poprawka i usunięcie wpisu od pacjentki (źródła masy i wzrostu, komentarz)', 'F', dziewczynka(),
      [{ olowek: '2026-11-10' }, { pola: { dawka: '1,7 mg' } }, { zapisz: 'continue' }, { usun: '2026-11-10', potwierdz: [false] }, { usun: '2026-11-10' }],
      { odPacjenta: [WPIS_OD_PACJENTKI] }),
    G('wpis z dwiema wersjami (konflikt): poprawka i usunięcie odrzucone', 'F', dziewczynka(),
      [{ olowek: '2026-11-10' }, { pola: { masa: '74,9' } }, { zapisz: 'continue' }, { usun: '2026-11-10' }],
      { odPacjenta: [WPIS_OD_PACJENTKI], konflikt: { masa: [74.4, 74.8] } }),
    G('baner „Zmień … na Kontynuację” zapisuje się w dzienniku; lista z obesityTherapyMonitorSetPoints; potem Kontynuacja', 'F',
      [P('p-a', 'start', '2026-01-13', 13, 0, 84, 160, WEGOVY, '0,25 mg'), P('p-b', 'start', '2026-04-14', 13, 3, 81, 161, WEGOVY, '1,0 mg'),
        P('p-c', 'continue', '2026-07-14', 13, 6, 79, 162, WEGOVY, '2,4 mg')],
      [{ baner: 'Zmień 14.04.2026 na Kontynuację' }, pola({ data: '2026-11-10', masa: '77,5' }), { dodaj: 'continue' },
        { ustaw: [P('p-x', 'start', '2026-05-05', 13, 4, 80, 161, WEGOVY, '0,25 mg')] }, pola({ data: '2026-11-17', masa: '77' }), { dodaj: 'continue' }]),
    G('„Uzupełnij z formularza” po „Odtwórz zapis”: data pomiaru zapisanej wizyty', 'F', dziewczynka(),
      [{ uzupelnij: true }, { dodaj: 'continue' }], { pomiar: '2026-11-12' }),
    G('Kontynuacja z jutrzejszą datą: tak; usunięcie Włączenia: nie', 'F', dziewczynka(),
      [pola({ data: '2026-11-19' }), { dodaj: 'continue' }, { usun: '2026-04-14', potwierdz: [false] }], { odPacjenta: [WPIS_OD_PACJENTKI] }),
    G('płeć „K” w zapisie sejfu: formularz główny dostaje „F”; BMI-SDS po „Odtwórz zapis” i po dodaniu punktu', 'F', dziewczynka(),
      [pola(), { dodaj: 'continue' }], { plecZapisu: 'K' }),
    G('„Nowy pomiar” zamiast „Odtwórz zapis”, bez wpisów w dzienniku: lista z zapisu wizyty', 'F', dziewczynka(), [], { wybor: 'nowy' }),
    // Zapis bez płci (sex: "" — płeć „Nie podano”); formularz DocPro dostaje wtedy pustą płeć, bo przełączniki
    // __VILDA_HOME_*_PREVIEW__ są włączone (zwykłe wejście; w siatce SW jest zablokowany). Pusta płeć na poziomie
    // przypadku, bo otworzDziennik bierze p.plecZapisu || p.plec. Stan do decyzji właściciela (M6).
    G('zapis bez płci („Nie podano”), „Odtwórz zapis”: BMI-SDS „—” (M6, do decyzji właściciela)', '', dziewczynka(), []),
    G('zapis bez płci („Nie podano”), „Nowy pomiar”: BMI-SDS „—” (M6, do decyzji właściciela)', '', dziewczynka(), [], { wybor: 'nowy' }),
    G('zapis bez płci, „Nowy pomiar” po pacjentce „F” wczytanej wcześniej w tej samej karcie: BMI-SDS „—”, nie liczone z jej płcią (M6)',
      '', dziewczynka(), [], { wybor: 'nowy', poprzedni: { plec: 'F', punkty: dziewczynka() } }),
    // Zapasowy odczyt monitora (O): lista pusta, pacjent wczytany — tu po zmianie listy w innej ramce tej karty. Dwie wizyty
    // w sejfie: O bierze listę z ostatniej (dwa punkty), a nie z wcześniejszej (samo Włączenie).
    G('inna ramka karty zapisuje pustą listę (zdarzenie storage): lista wraca z zapisu ostatniej z dwóch wizyt w sejfie', 'F', dziewczynka(),
      [{ ramka: [] }], { starszaWizyta: { pomiar: '2026-04-14', punkty: [P('p-start', 'start', '2026-04-14', 13, 0, 80, 160, WEGOVY, '0,25 mg')] } }),
    G('„Dodaj ponownie” wpisu bez leku przy wybranej Saxendzie i zapis', 'F', zLekiem('', ''), [...ponownie, { dodaj: 'continue' }]),
    G('„Dodaj ponownie” wpisu z lekiem spoza listy (Orlistat) i dawką przy wybranej Saxendzie i zapis', 'F', zLekiem(...ORLISTAT),
      [...ponownie, { dodaj: 'continue' }]),
    G('„Dodaj ponownie” wpisu z Orlistatem, „Wyczyść pola”, potem Kontynuacja z dawką bez leku (M12)', 'F', zLekiem(...ORLISTAT),
      [...ponownie, { komunikat: 'Wyczyść pola' }, pola({ lek: '', dawka: ORLISTAT[1] }), { dodaj: 'continue' }]),
    G('„Dodaj ponownie” wpisu z Orlistatem: odmowa reguły cyklu (R1) i ✕ innego wpisu z „Anuluj” nie zabierają zdania o leku; potem zapis', 'F',
      zLekiem(...ORLISTAT), [...ponownie, { dodaj: 'start' }, { usun: '2026-04-14', potwierdz: [false] }, { dodaj: 'continue' }]),
  ];
}

// ── Strona ──────────────────────────────────────────────────────────────────────────────────────────────────────────

// Kontekst przypadku: język i strefa jak u lekarza w Polsce, service worker zablokowany, ruch tylko do serwera testów.
// Zegar Playwrighta należy do kontekstu — każdy przypadek ma własny. Domyślny limit każdej akcji, czekania i nawigacji
// (w Playwright Test bez actionTimeout byłby nim dopiero limit całego testu).
export async function nowyKontekst(browser) {
  const context = await browser.newContext({ locale: 'pl-PL', timezoneId: 'Europe/Warsaw', serviceWorkers: 'block', viewport: { width: 1440, height: 1000 } });
  context.setDefaultTimeout(LIMIT_KROKU);
  context.setDefaultNavigationTimeout(LIMIT_KROKU);
  await context.route('**/*', (route) => (new URL(route.request().url()).hostname === '127.0.0.1' ? route.fallback() : route.abort()));
  return context;
}

// Błąd w jednej linii: pierwsza linia komunikatu i do dwóch linii „waiting for …” z dziennika wywołania Playwrighta
// (lokator albo warunek, na który czekano), bez kodów kolorów terminala.
const KOLORY = new RegExp(String.fromCharCode(27) + '\\[[0-9;]*m', 'g');
function jednaLinia(e) {
  const linie = String(e && e.message || e).replace(KOLORY, '').split('\n').map((l) => l.trim()).filter(Boolean);
  const czekanie = linie.slice(1).filter((l) => /waiting for/.test(l)).map((l) => l.replace(/^- /, '')).slice(0, 2);
  return [linie[0] || 'nieznany błąd', ...czekanie].join(' — ');
}

// Błąd strony doklejany do komunikatu przypadku — w jednej linii, żeby jednaLinia w wykonajWszystkie niczego nie ucięła.
const plasko = (b) => b.replace(/\s*\n\s*/g, ' ');

// waitForFunction z opisem tego, na co czekamy — przy przekroczeniu limitu komunikat mówi, który warunek nie przyszedł.
async function czekaj(page, opis, fn, arg = null, opcje = {}) {
  try {
    return await page.waitForFunction(fn, arg, { timeout: LIMIT_KROKU, ...opcje });
  } catch (e) {
    throw new Error('czekam na ' + opis + ': ' + jednaLinia(e), { cause: e });
  }
}

async function czekajNaMonitor(page) {
  await czekaj(page, 'gotowość monitora (API, dziennik, lista leków)', () => typeof window.obesityAddTherapyPoint === 'function'
    && typeof window.obesityTherapyMonitorSetPoints === 'function' && Boolean(window.VildaCykleLeczenia)
    && Boolean(window.VildaDziennikOtylosci) && document.getElementById('obesityMonDrug').options.length > 1);
}

// Obserwacja bez ingerencji: licznik trwających wywołań sejfu, z których korzystają dziennik i monitor (oryginalne metody
// wołane bez zmian; VildaDziennikOtylosci jest zamrożony, więc owijamy sejf), otwarte wywołania i ostatnie rozpoczęte
// (nazwa metody i trzy ramki stosu wołającego — do komunikatu, gdy sejf nie ucichnie), chwila ostatniej zmiany licznika,
// chwila vilda:patient-loaded, liczba zakończonych odczytów dziennika rozpoczętych przez monitor po wczytaniu pacjenta,
// liczba zdarzeń vilda:therapy-points-changed wysłanych przez monitor i powody przekazane do
// VildaSaveStatusIndicator.notifyExternalChange (też wołanej bez zmian). Zrzut powstaje po ciszy sejfu (250 ms bez
// wywołań), a nie po stałym czasie; gdy sejf zdążył znów ruszyć, zrzutPoCiszy czeka i próbuje jeszcze raz.
async function obserwuj(page) {
  await page.evaluate(() => {
    const v = window.VildaVault;
    const s = window.__siatka = { trwa: 0, odczytyMonitora: 0, zapisy: 0, wczytany: 0, ruch: 0, zmiany: 0, sygnaly: [],
      otwarte: new Map(), nr: 0, ostatnie: '' };
    document.addEventListener('vilda:patient-loaded', () => { s.wczytany = performance.now(); });
    document.addEventListener('vilda:therapy-points-changed', (e) => { if (e.detail && e.detail.source === 'obesity') s.zmiany += 1; });
    for (const nazwa of ['listPatientNotesForPatient', 'savePatientNoteOnce', 'getPatient']) {
      const oryg = v && v[nazwa];
      if (typeof oryg !== 'function') continue;
      v[nazwa] = function obserwowana() {
        // Odczyt dziennika przez monitor: Dzstart → Dzw → VildaDziennikOtylosci.wczytaj woła sejf synchronicznie, więc
        // plik monitora jest na stosie. Odczyt z vilda_cykle_leczenia.js (karta pacjenta) idzie z .then — bez monitora.
        const stos = new Error().stack || '';
        const monitora = nazwa === 'listPatientNotesForPatient' && s.wczytany > 0 && /obesity_therapy_monitor\.js/.test(stos);
        // Otwarte wywołanie: nazwa i trzy ramki stosu nad tą funkcją — do komunikatu, gdy sejf nie ucichnie.
        const nr = (s.nr += 1);
        s.ostatnie = nazwa + ' ← ' + stos.split('\n').slice(2, 5).map((l) => l.trim().replace(/^at /, '')).join(' ← ');
        s.otwarte.set(nr, s.ostatnie);
        s.trwa += 1; s.ruch = performance.now();
        const koniec = () => {
          s.otwarte.delete(nr);
          s.trwa -= 1; s.ruch = performance.now();
          if (nazwa === 'savePatientNoteOnce') s.zapisy += 1;
          if (monitora) s.odczytyMonitora += 1;
        };
        let wynik;
        try { wynik = oryg.apply(this, arguments); } catch (e) { koniec(); throw e; }
        Promise.resolve(wynik).then(koniec, koniec);
        return wynik;
      };
      if (v[nazwa] === oryg) throw new Error('Nie da się obserwować VildaVault.' + nazwa);
    }
    const wskaznik = window.VildaSaveStatusIndicator;
    const orygSygnal = wskaznik && wskaznik.notifyExternalChange;
    if (typeof orygSygnal !== 'function') throw new Error('Brak VildaSaveStatusIndicator.notifyExternalChange');
    wskaznik.notifyExternalChange = function obserwowany(powod) {
      s.sygnaly.push(String(powod));
      return orygSygnal.apply(this, arguments);
    };
    if (wskaznik.notifyExternalChange === orygSygnal) throw new Error('Nie da się obserwować VildaSaveStatusIndicator.notifyExternalChange');
  });
}

// Spokój: sejf od 250 ms nic nie robi, także po opróżnieniu zaległych timerów strony. Zegar Playwrighta przesuwa
// performance.now() bez uruchamiania timerów, więc warunek czasu może przejść przed zaległym timerem monitora (np.
// Dzstart) — setTimeout(0) uruchamia go wcześniej; gdy coś ruszyło sejf, czekamy od nowa.
async function cisza(page) {
  for (let proba = 1; ; proba += 1) {
    try {
      await czekaj(page, 'spokój sejfu (250 ms bez wywołań)', () => window.__siatka.trwa === 0
        && performance.now() - window.__siatka.ruch >= 250);
    } catch (e) {
      throw new Error(e.message + await stanSejfu(page), { cause: e });
    }
    const spokoj = await page.evaluate(() => new Promise((gotowe) => {
      const ruch = window.__siatka.ruch;
      setTimeout(() => gotowe(window.__siatka.trwa === 0 && window.__siatka.ruch === ruch), 0);
    }));
    if (spokoj) return;
    if (proba >= 20) throw new Error('Sejf nie ucichł po ' + proba + ' próbach' + await stanSejfu(page));
  }
}

// Do komunikatu, gdy sejf nie ucichł: otwarte wywołania i ostatnie rozpoczęte. Przy krótkich odczytach ponawianych co
// chwilę (np. co 150 ms) w chwili limitu zwykle nic nie jest otwarte — wtedy wołającego pokazuje ostatnie.
async function stanSejfu(page) {
  const s = await page.evaluate(() => ({ trwa: window.__siatka.trwa, otwarte: [...window.__siatka.otwarte.values()],
    ostatnie: window.__siatka.ostatnie, temu: Math.round(performance.now() - window.__siatka.ruch) })).catch(() => null);
  return s ? ' (trwa: ' + s.trwa + '; otwarte: ' + (s.otwarte.join(' | ') || 'brak') + '; ostatnie: ' + (s.ostatnie || 'brak')
    + '; ruch ' + s.temu + ' ms temu)' : '';
}

// Chwila zdarzenia load — monitor uruchamia przy starcie odczyty z opóźnieniem (600 i 900 ms); akcje zaczynamy po nich.
async function zapamietajLoad(page) {
  await page.addInitScript(() => { window.addEventListener('load', () => { window.__siatkaLoad = performance.now(); }); });
}

async function otworzFormularz(page, p) {
  await zapamietajLoad(page);
  if (p.karta) await wejdzZPro(page);
  else await page.goto(ADRES, { waitUntil: 'load' });
  await czekajNaMonitor(page);
  await obserwuj(page);
  await page.evaluate(({ pts, plec, glowny, karta }) => {
    const sex = document.getElementById('sex');
    sex.value = plec; sex.dispatchEvent(new Event('change', { bubbles: true }));
    window.obesityTherapyMonitorSetPoints(pts);
    // Formularz główny DocPro (sekcja „Dane użytkownika”) — dla „Uzupełnij z formularza”.
    for (const [id, v] of Object.entries(glowny || {})) {
      const e = document.getElementById(id); e.value = String(v); e.dispatchEvent(new Event('input', { bubbles: true }));
    }
    // Karta „Leczenie otyłości” (przycisk modułu) na zakładce monitora — jak tests/e2e/otylosc-cykle-rata-4.spec.mjs.
    if (karta) {
      const k = document.getElementById('obesityCard');
      if (!k || k.style.display === 'none' || !k.style.display) document.getElementById('toggleObesityTherapy').click();
      document.getElementById('obesityTabMonBtn').click();
    }
  }, { pts: p.punkty, plec: p.plec, glowny: p.formularz, karta: Boolean(p.karta) });
  if (p.karta) await page.locator('#obesityMonitorSection').waitFor({ state: 'visible' });
  // Przy pustej liście odczyt startowy monitora (600 ms po starcie) czyta ją jeszcze raz i czyści komunikat — pierwsza
  // akcja dopiero po nim. Przy liście niepustej ten odczyt nic nie robi.
  if (!p.punkty.length) await czekaj(page, 'odczyt startowy monitora (1 s po load)', () => window.__siatkaLoad > 0
    && performance.now() - window.__siatkaLoad > 1000);
  await cisza(page);
}

// Droga z tests/e2e/otylosc-dziennik-monitor.spec.mjs: fikcyjne konto sejfu (tylko w tej przeglądarce testowej),
// zgoda na regulamin, zapisany fikcyjny PWZ, moduł profesjonalny z dostępem PRO; okno „Moduł profesjonalny” i baner
// analityki zamykane jak przez użytkownika.
async function wejdzZPro(page) {
  await page.addInitScript(() => {
    // Tylko główna ramka: ramka z zapiszZRamki ma zapisać w storage wyłącznie listę punktów.
    if (window !== window.top) return;
    // The scenario opens an existing PRO session. Establish the plan before
    // restoring its draft, including the first load after registration.
    const activate = () => {
      if (!window.VildaVault?.isUnlocked() || !window.VildaProAccess) return;
      window.useFictionalPlan(window.VildaProAccess);
      window.VildaProAccess.setPlan('pro', '2099-12-31T23:59:59.000Z');
    };
    document.addEventListener('DOMContentLoaded', activate, { once: true });
    document.addEventListener('vilda:session-changed', activate);
    document.addEventListener('vilda:auth-boot-settled', activate, { once: true });
    try {
      window.localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
      // Fikcyjny numer z poprawną cyfrą kontrolną — jak PWZ lekarza zapisany po jego przyjęciu.
      window.localStorage.setItem('pwzNumber', '6000001');
    } catch (_) { /* brak storage */ }
  });
  await page.goto(ADRES, { waitUntil: 'load' });
  await czekaj(page, 'VildaVault i VildaProAccess', () => Boolean(window.VildaVault && window.VildaProAccess));
  await page.evaluate(async (pw) => {
    await window.VildaVault.createUser(pw, { label: 'e2e', iterations: 10000 });
    // Plan musi należeć do nowego konta już przed przeładowaniem. W przeciwnym
    // razie szybki start sejfu otworzy formularz Free przed DOMContentLoaded.
    const access = window.useFictionalPlan(window.VildaProAccess);
    access.setPlan('pro', '2099-12-31T23:59:59.000Z');
    if (!access.hasAccess()) throw new Error('Brak fikcyjnego planu PRO po rejestracji');
  }, HASLO);
  await page.reload({ waitUntil: 'load' });
  await czekaj(page, 'odblokowany sejf i VildaProAccess po przeładowaniu', () => Boolean(window.VildaVault)
    && window.VildaVault.isUnlocked() && Boolean(window.VildaProAccess));
  await czekajNaMonitor(page);
  await czekaj(page, 'zdjęcie blokady logowania (vilda-auth-locked)', () => !document.documentElement.classList.contains('vilda-auth-locked'));
  await czekaj(page, 'potwierdzony plan PRO', () => window.VildaGrowthMode.pro());
  await page.evaluate(() => {
    const tryb = document.getElementById('resultsModeToggle');
    if (tryb && !tryb.checked) { tryb.checked = true; tryb.dispatchEvent(new Event('change', { bubbles: true })); }
  });
  await page.waitForTimeout(1200);
  const potwierdzam = page.locator('#professionalConfirmBtn');
  if (await potwierdzam.isVisible()) await potwierdzam.click();
  const bezAnalityki = page.getByRole('button', { name: 'Nie zgadzam się', exact: true });
  if (await bezAnalityki.isVisible()) await bezAnalityki.click();
}

// Strażnik wczytania odrzuca kliknięcie także przy pierwszym pacjencie, gdy
// wciąż trwa odtwarzanie formularza. Sygnałem gotowości jest stan aplikacji,
// niezależnie od czasu, jaki zajęło wyświetlenie Karty.
async function wczytajZKarty(page, id) {
  await page.evaluate((pid) => window.VildaAuthUI.showPatientCard(pid, (rekord) => { if (rekord) window.applyLoadedData(rekord); }, null), id);
  await page.evaluate(() => window.VildaDataImportExport.whenInitialMainSessionRestoreSettled());
  await czekaj(page, 'gotowość do wczytania z Karty', () => window.VildaGrowthMode.pro()
    && window.VildaSaveStatusIndicator?.getCurrentDecision?.().ready === true
    && !window.VildaDobAge?.restorePending?.() && !window.VildaPersistence.isAutosaveSuppressed()
    && !window.VildaDataImportExport.isMainSessionRestorePending(), null, { polling: 100 });
  await page.getByRole('button', { name: 'Wczytaj tego pacjenta' }).click();
}

// Zapisany pacjent z punktami w migawce wizyty, wpisy od pacjenta w dzienniku, „Wczytaj tego pacjenta” → „Odtwórz zapis”
// (albo „Nowy pomiar”).
async function otworzDziennik(page, p) {
  await zapamietajLoad(page);
  await wejdzZPro(page);
  const pid = await page.evaluate(async ({ pts, plec, odPacjenta, konflikt, pomiar, starsza }) => {
    const user = { lastName: 'Testowa', firstName: 'Pacjentka', sex: plec, age: 13, ageMonths: 6, height: 162.9, weight: 75.2, dobISO: '2013-04-11' };
    if (pomiar) user.measuredAtISO = pomiar;
    // Wcześniejsza wizyta z inną listą: zapis tego samego pacjenta, potem właściwa wizyta (getPatient oddaje migawki od
    // najnowszej).
    const wczesniej = starsza ? (await window.VildaVault.savePatient({ name: 'Testowa Pacjentka', user: { ...user, measuredAtISO: starsza.pomiar },
      obesityTherapyPoints: starsza.punkty }, { dedup: false })).patientId : null;
    const id = (await window.VildaVault.savePatient({ name: 'Testowa Pacjentka', user, obesityTherapyPoints: pts },
      wczesniej ? { patientId: wczesniej } : { dedup: false })).patientId;
    const D = window.VildaDziennikOtylosci;
    const migawka = async () => (await window.VildaVault.getPatient(id)).snapshots[0].payload.obesityTherapyPoints;
    for (const d of odPacjenta || []) {
      const plan = D.planNowego(await D.wczytaj(id, await migawka()), id, d);
      await D.zapisz(id, plan.wersje);
      if (konflikt) {
        // Dwie poprawki tego samego wpisu z jednego stanu — jak na dwóch urządzeniach: dziennik ma dwie wersje-liście.
        // Odstęp między nimi: przy równej chwili utworzenia o kolejności wersji (i o widocznej) decydowałby losowy
        // identyfikator.
        const stan = await D.wczytaj(id, await migawka());
        const plany = [];
        for (const masa of konflikt.masa) {
          plany.push(D.planPoprawki(stan, id, plan.entryId, { ...d, weight: masa }));
          await new Promise((gotowe) => { setTimeout(gotowe, 20); });
        }
        for (const pl of plany) await D.zapisz(id, pl.wersje);
      }
    }
    return id;
  }, { pts: p.punkty, plec: p.plecZapisu || p.plec, odPacjenta: p.odPacjenta, konflikt: p.konflikt, pomiar: p.pomiar, starsza: p.starszaWizyta || null });
  if (p.poprzedni) await wczytajPoprzedniego(page, p.poprzedni);
  await obserwuj(page);
  await wczytajZKarty(page, pid);
  // „Co chcesz zrobić?”: „Odtwórz zapis” albo „Nowy pomiar” — w obu listę punktów z zapisu ostatniej wizyty ustawia
  // applyLoadedData (zapasowy odczyt monitora, O, nie ma tu czego uzupełniać).
  await page.locator(p.wybor === 'nowy' ? '#vildaLcmNew' : '#vildaLcmRestore').click();
  await page.waitForSelector('#vildaLoadChoiceModal', { state: 'detached', timeout: 10000 }).catch(() => {});
  await czekaj(page, 'wczytanie pacjenta (_vildaCurrentPatientId)', (id) => window._vildaCurrentPatientId === id, pid);
  // Monitor czyta płeć i zapasową listę z sejfu 350 ms po vilda:patient-loaded, a dziennik po 450 ms — czekamy na
  // zakończony odczyt dziennika rozpoczęty przez monitor (odczyty sejfu sprzed niego też muszą być wtedy zakończone),
  // nie na stały czas.
  await czekaj(page, 'zakończony odczyt dziennika przez monitor', () => window.__siatka.odczytyMonitora >= 1
    && window.__siatka.trwa === 0);
  await cisza(page);
  return pid;
}

// Inny pacjent wczytany wcześniej w tej samej karcie („Wczytaj tego pacjenta” → „Odtwórz zapis”), zanim siatka zacznie
// obserwować sejf. Monitor zapamiętuje jego płeć 350 ms po vilda:patient-loaded (U) — czekamy dłużej, żeby właściwy
// pacjent przyszedł po tym zapamiętaniu. Potem czekamy na gotowość strażnika wczytania: wcześniejsze „Wczytaj tego
// pacjenta” zostałoby odrzucone.
async function wczytajPoprzedniego(page, poprzedni) {
  const id = await page.evaluate(async ({ pts, plec }) => (await window.VildaVault.savePatient({ name: 'Testowa Poprzednia',
    user: { lastName: 'Testowa', firstName: 'Poprzednia', sex: plec, age: 13, ageMonths: 6, height: 162.9, weight: 75.2, dobISO: '2013-04-11' },
    obesityTherapyPoints: pts }, { dedup: false })).patientId, { pts: poprzedni.punkty, plec: poprzedni.plec });
  await wczytajZKarty(page, id);
  await page.locator('#vildaLcmRestore').click();
  await page.waitForSelector('#vildaLoadChoiceModal', { state: 'detached', timeout: 10000 }).catch(() => {});
  await czekaj(page, 'wczytanie poprzedniego pacjenta (_vildaCurrentPatientId)', (pid) => window._vildaCurrentPatientId === pid, id);
  await page.waitForTimeout(1000);
  // Strażnik niezapisanych zmian (vilda_unsaved_guard.js) odmawia następnego wczytania, dopóki
  // VildaSaveStatusIndicator.getCurrentDecision().ready nie jest true (decisionReady: odtworzenie sesji, zapis, data
  // urodzenia, publikacja statusu po wczytaniu i in.). Pokazuje wtedy window.alert „Trwa przygotowanie lub zapis
  // danych…” (przyjmuje go obsługa okien z wykonaj() i zapisuje w „okna”) i nie otwiera okna „Co chcesz zrobić?” —
  // przypadek padłby na wyborze „Odtwórz zapis”/„Nowy pomiar”. Najdłużej trwa przyjęcie daty urodzenia poprzedniego
  // pacjenta (VildaDobAge.restorePending do vilda:dob-restored), na wolnej maszynie kilka sekund po
  // vilda:state-restored. Czekamy na to samo, co czyta strażnik.
  await czekaj(page, 'gotowość strażnika wczytania po poprzednim pacjencie',
    () => window.VildaSaveStatusIndicator?.getCurrentDecision?.().ready === true
      && !window.VildaDobAge?.restorePending?.(),
    null, { polling: 100 });
}

// Zrzut wszystkiego, co monitor pokazuje i zapisuje (lekki — po samym wpisaniu pól: tylko to, co monitor liczy na żywo).
async function zrzut(page, pid, lekki) {
  return page.evaluate(async ({ pid, lekki }) => {
    // Po cisza() sejf zwykle nie pracuje. Gdy jednak zaczął (np. panel siatki centylowej przy „Nowy pomiar” ponawia
    // odczyt pacjenta co 150 ms), zrzut pokazałby stan w pół odczytu: znacznik zamiast wyniku, zanim cokolwiek się
    // wyzeruje — zrzutPoCiszy czeka i próbuje jeszcze raz.
    if (window.__siatka.trwa > 0) return { __zajety: window.__siatka.trwa, otwarte: [...window.__siatka.otwarte.values()] };
    const el = (id) => document.getElementById(id);
    const t = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : null);
    const widoczny = (e) => Boolean(e) && !e.hidden && e.style.display !== 'none';
    const tekstWidoczny = (id) => (widoczny(el(id)) ? t(el(id)) : null);
    // Wyróżnienie redukcji (dobra / zła / zero) jest tylko w klasie — dopisujemy ją do tekstu.
    const zKlasa = (e) => {
      const red = [...e.querySelectorAll('.obm-red')].map((s) => s.className);
      return t(e) + (red.length ? ' {' + red.join(';') + '}' : '');
    };
    const komorka = (td) => {
      const czesci = [...td.childNodes].map((n) => (n.textContent || '').replace(/\s+/g, ' ').trim()).filter(Boolean);
      const red = td.querySelector('.obm-red');
      return czesci.join(' / ') + (red ? ' {' + red.className + '}' : '');
    };
    const przyciski = (e) => [...e.querySelectorAll('button')].map((b) => ' [' + t(b) + ']').join('');
    const box = el('obesityDoseHints');
    const podglad = {
      przydzial: tekstWidoczny('obesityTherapyAssign'),
      // „Lek z wpisu: …” pod listą leków (P-OTYLOSC-MONITOR-LEK) — klucz tylko wtedy, gdy wiersz widać, więc przypadki bez
      // tego zdania mają we wzorcu te same wiersze co dotąd.
      ...(widoczny(el('obesityMonDrugInfo')) ? { lekWpisu: t(el('obesityMonDrugInfo')) } : {}),
      przyciski: ['start', 'continue', 'end'].map((typ) => {
        const b = document.querySelector(`#obesityMonitorSection .obm-visit button[data-typ="${typ}"]`);
        return typ + ': ' + (b.getAttribute('aria-disabled') === 'true' ? 'wyłączony — ' + tekstWidoczny('obesityWhy-' + typ) : 'aktywny');
      }),
      ostatniWzrost: tekstWidoczny('obesityHeightLast'),
      podpowiedziDawek: widoczny(box) ? [...box.children].map((e) => (e.classList.contains('obm-dawki-lista')
        ? [...e.querySelectorAll('button')].map((b) => b.textContent + (b.getAttribute('aria-pressed') === 'true' ? ' ✓' : '')
          + (b.title ? ' (' + b.title + ')' : '')).join(' | ')
        : t(e))) : null,
    };
    if (lekki) return podglad;
    const msg = el('obesityTherapyActionMsg');
    const baner = el('obesityTherapyFixBanner');
    const wrap = el('obesityTherapyTableWrap');
    const punkty = JSON.parse(JSON.stringify(window.obesityTherapyPoints || []));
    const P = window.VildaPersistence;
    const zapisModulu = P && typeof P.readModuleJSON === 'function' ? P.readModuleJSON('OBESITY_THERAPY_POINTS', null) : 'brak VildaPersistence';
    const aktywny = document.activeElement;
    const wynik = {
      punkty,
      zapisModulu: JSON.stringify(zapisModulu) === JSON.stringify(punkty) ? '= punkty' : zapisModulu,
      komunikat: widoczny(msg) ? msg.className + ': ' + t(msg.querySelector('.obm-msg-t')) + przyciski(msg) : null,
      edycja: window.obesityTherapyPointEditingId() || null,
      pasekEdycji: tekstWidoczny('obesityEditBar'),
      baner: widoczny(baner) ? [t(baner.querySelector('b')) + ' ' + t(baner.querySelector(':scope > span')),
        ...[...baner.querySelectorAll('li')].map((li) => t(li.querySelector(':scope > span')) + przyciski(li))] : null,
      podpowiedzStartu: tekstWidoczny('obesityTherapyStartHint'),
      ...podglad,
      licznik: t(el('obesityTherapyCount')) + '/' + t(el('obesityTabMonCount')),
      pusto: widoczny(el('obesityTherapyEmpty')),
      cykle: [...wrap.querySelectorAll(':scope > .obm-cycle')].map((c) => ({
        klasy: c.className,
        naglowek: [...c.querySelectorAll('.obm-chead > *')].map(zKlasa).join(' | '),
        ukryte: c.querySelector('.obm-ctable') ? c.querySelector('.obm-ctable').hidden : null,
        kolumny: [...c.querySelectorAll('thead th')].map(t).join(' | '),
        wiersze: [...c.querySelectorAll('tbody tr')].map((tr) => [...tr.children].slice(0, -1).map(komorka).join(' | ')),
      })),
      przerwy: [...wrap.querySelectorAll(':scope > .obm-gap')].map(t),
      inneTabele: wrap.querySelectorAll(':scope > .obm-ctable').length,
      pola: Object.fromEntries([['wiek', 'obesityAge'], ['mies', 'obesityAgeMonths'], ['masa', 'obesityWeight'], ['wzrost', 'obesityHeight'],
        ['lek', 'obesityMonDrug'], ['dawka', 'obesityDose'], ['data', 'obesityDate']].map(([k, id]) => [k, el(id).value])),
      // Płeć w formularzu głównym — od niej (albo od płci z sejfu) zależy BMI-SDS w tabeli.
      plecFormularza: el('sex').value,
      blednePola: [...document.querySelectorAll('#obesityMonitorSection [aria-invalid="true"]')].map((e) => e.id),
      fokus: aktywny && aktywny.id && aktywny.closest('#obesityMonitorSection') ? aktywny.id : null,
      zmianyPunktow: window.__siatka.zmiany,
      sygnalyZmiany: [...window.__siatka.sygnaly],
    };
    window.__siatka.zmiany = 0;
    window.__siatka.sygnaly = [];
    if (pid) {
      const notatki = (await window.VildaVault.listPatientNotesForPatient(pid)).filter((n) => n.category === 'leczenie-otylosci');
      const stan = window.VildaDziennikOtylosci.zloz(notatki, []);
      wynik.dziennik = {
        tytuly: notatki.map((n) => n.title).sort(),
        stany: stan.wpisy.map((w) => w.stan).sort().join(' '),
        projekcja: stan.punkty.map((p) => [p.id, p.type, p.dateISO, p.weight, p.weightSource || null, p.height ?? null, p.heightSource || null,
          p.drug, p.dose, p.comment || null]),
      };
    }
    return wynik;
  }, { pid: pid || null, lekki: Boolean(lekki) });
}

// Zrzut po spokoju sejfu: do PROB_ZRZUTU prób, między nimi cisza(). Nie filtrujemy wywołań po stosie i nie czekamy na
// konkretne moduły (to wiązałoby siatkę z obcym kodem) — czekamy, aż sejf naprawdę ucichnie.
const PROB_ZRZUTU = 5;
async function zrzutPoCiszy(page, pid, lekki) {
  let r;
  for (let proba = 1; proba <= PROB_ZRZUTU; proba += 1) {
    r = await zrzut(page, pid, lekki);
    if (!r || !r.__zajety) return r;
    if (proba < PROB_ZRZUTU) await cisza(page);
  }
  throw new Error('Zrzut w trakcie pracy sejfu po ' + PROB_ZRZUTU + ' próbach (trwa: ' + r.__zajety + '; otwarte: '
    + r.otwarte.join(' | ') + ')');
}

const POLA = { wiek: 'obesityAge', mies: 'obesityAgeMonths', masa: 'obesityWeight', wzrost: 'obesityHeight', dawka: 'obesityDose', data: 'obesityDate' };

// Punkt wskazany w kroku: identyfikator z przypadku albo data wizyty.
async function idPunktu(page, x) {
  const id = await page.evaluate((x) => {
    const pts = window.obesityTherapyPoints || [];
    const p = pts.find((q) => String(q.id) === x) || pts.find((q) => q.dateISO === x);
    return p ? String(p.id) : null;
  }, x);
  if (!id) throw new Error('Brak punktu ' + x);
  return id;
}

async function kliknij(page, selektor, tekst) {
  const ok = await page.evaluate(({ selektor, tekst }) => {
    const b = [...document.querySelectorAll(selektor)].find((e) => tekst == null || e.textContent.trim() === tekst);
    if (b) b.click();
    return Boolean(b);
  }, { selektor, tekst: tekst == null ? null : tekst });
  if (!ok) throw new Error('Brak przycisku ' + selektor + ' ' + (tekst || ''));
}

// Inna ramka tej samej karty (np. powłoka aplikacji z DocPro w ramce) zapisuje listę punktów w sessionStorage — ta
// sama przestrzeń sessionStorage, więc przeglądarka wysyła do strony prawdziwe zdarzenie storage z kluczem listy. Tylko
// to jedno: skrypt startowy wejdzZPro nie działa w ramkach podrzędnych (jego zapis zgody na regulamin dałby drugie
// zdarzenie, na które monitor reaguje tak samo, i zasłoniłby sprawdzanie klucza). Monitor czyta wtedy listę od nowa,
// a pustą po 350 ms uzupełnia zapasowym odczytem z sejfu (O); czekamy dłużej niż te 350 ms, odczyt sejfu kończy cisza().
async function zapiszZRamki(page, lista) {
  await page.evaluate((json) => {
    const ramka = document.createElement('iframe');
    ramka.hidden = true;
    document.body.appendChild(ramka);
    window.__siatkaRamka = performance.now();
    ramka.contentWindow.sessionStorage.setItem('OBESITY_THERAPY_POINTS', json);
    ramka.remove();
  }, JSON.stringify(lista));
  await czekaj(page, '700 ms po zapisie listy z ramki', () => performance.now() - window.__siatkaRamka > 700);
}

// „Dodaj ponownie w DocPro →”: Karta pacjenta wskazuje usunięty wpis (tu po dacie wizyty), a docpro.html przekazuje go
// monitorowi. Siatka woła tę samą funkcję monitora wprost; dane wpisu monitor czyta z dziennika w sejfie.
async function dodajPonownie(page, data) {
  await page.evaluate(async (dateISO) => {
    const patientId = window._vildaCurrentPatientId;
    const { wpisy } = await window.VildaDziennikOtylosci.wczytaj(patientId, []);
    const w = wpisy.find((x) => !x.punkt && x.biezaca && x.biezaca.dane && x.biezaca.dane.dateISO === dateISO);
    if (!w) throw new Error('Brak usuniętego wpisu ' + dateISO);
    window.obesityTherapyMonitorSkok({ patientId, tryb: 'ponownie', entryId: w.entryId, poWczytaniu: false });
  }, data);
  await czekaj(page, 'komunikat „Uzupełniono z usuniętego wpisu”',
    () => document.getElementById('obesityTherapyActionMsg').textContent.startsWith('Uzupełniono z usuniętego wpisu'));
}

// Wykonuje krok; oddaje 'lekki' (same pola), 'pelny' (akcja) albo wynik wywołania API.
async function krok(page, k) {
  if (k.pola) {
    await page.evaluate(({ pola, POLA }) => {
      for (const [k, id] of Object.entries(POLA)) {
        if (!(k in pola)) continue;
        const e = document.getElementById(id); e.value = String(pola[k]); e.dispatchEvent(new Event('input', { bubbles: true }));
      }
      if ('lek' in pola) {
        const s = document.getElementById('obesityMonDrug');
        s.value = pola.lek; s.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }, { pola: k.pola, POLA });
    return 'lekki';
  }
  if (k.dodaj || k.zapisz) await kliknij(page, `#obesityMonitorSection .obm-visit button[data-typ="${k.dodaj || k.zapisz}"]`);
  else if (k.olowek) await kliknij(page, `#obesityTherapyTableWrap .obm-edit[data-id="${await idPunktu(page, k.olowek)}"]`);
  else if (k.usun) await kliknij(page, `#obesityTherapyTableWrap .obm-del[data-id="${await idPunktu(page, k.usun)}"]`);
  else if (k.uzupelnij) await kliknij(page, '#obesityPrefillBtn');
  else if (k.baner) await kliknij(page, '#obesityTherapyFixBanner button', k.baner);
  else if (k.komunikat) await kliknij(page, '#obesityTherapyActionMsg button', k.komunikat);
  else if (k.anulujEdycje) await kliknij(page, '#obesityEditBar button', 'Anuluj edycję');
  else if (k.dawka) await kliknij(page, '#obesityDoseHints button[data-dawka]', k.dawka);
  else if (k.rozwin) await kliknij(page, `#obesityTherapyTableWrap .obm-cycle[data-cykl="${k.rozwin}"] .obm-ctoggle`);
  else if (k.ustaw) await page.evaluate((pts) => window.obesityTherapyMonitorSetPoints(pts), k.ustaw);
  else if (k.przypisz) return { przypisano: await page.evaluate(([lek, subst]) => window.obesityTherapyMonitorAssignDrug(lek, subst), k.przypisz) };
  else if (k.ramka) await zapiszZRamki(page, k.ramka);
  else if (k.ponownie) await dodajPonownie(page, k.ponownie);
  // Płeć w formularzu głównym zmieniona po narysowaniu listy (wybór lekarza: input i change na #sex). Pusta płeć ('') —
  // jak applyLoadedData przy zapisie bez płci: pole bez wybranej opcji.
  else if ('plec' in k) await page.evaluate((v) => { const s = document.getElementById('sex'); s.value = v; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); }, k.plec);
  else throw new Error('Nieznany krok: ' + JSON.stringify(k));
  return 'pelny';
}

// Identyfikatory zmienne między przebiegami: nowy punkt formularza (czas + losowy dopisek), wpis i wersja dziennika
// (czas + losowy dopisek; punkt przeniesiony z migawki — skrót zależny od identyfikatora pacjenta). Zastępujemy je
// etykietami „id-1”, „id-2”… w kolejności pierwszego pojawienia się w wyniku — także wewnątrz tekstów. Identyfikatory
// punktów podane w przypadku zostają, dopóki monitor ich nie zmienia. Numery pozostałych wersji wpisu z dwiema wersjami
// (`dziennik.inne` na liście punktów) dostają etykiety na końcu, bo nie ma ich nigdzie indziej w wyniku.
const KLUCZE_ID = new Set(['id', 'entryId', 'versionId', 'edycja']);
export function normalizujId(wynik, znane) {
  const mapa = new Map(), inneWersje = [];
  const dodaj = (id) => { if (id && !znane.has(id) && !mapa.has(id)) mapa.set(id, 'id-' + (mapa.size + 1)); };
  const zbierz = (w) => {
    if (Array.isArray(w)) { w.forEach(zbierz); return; }
    if (!w || typeof w !== 'object') return;
    for (const [k, v] of Object.entries(w)) {
      if (k === 'projekcja') v.forEach((r) => dodaj(String(r[0])));
      else if (KLUCZE_ID.has(k) && typeof v === 'string') dodaj(v);
      else if (k === 'inne') inneWersje.push(...v);
      else zbierz(v);
    }
  };
  zbierz(wynik);
  inneWersje.forEach(dodaj);
  const tokeny = [...mapa.keys()].sort((x, y) => y.length - x.length);
  const zamien = (s) => tokeny.reduce((acc, tok) => (acc.includes(tok) ? acc.split(tok).join(mapa.get(tok)) : acc), s);
  const przejdz = (w) => {
    if (typeof w === 'string') return zamien(w);
    if (Array.isArray(w)) return w.map(przejdz);
    if (w && typeof w === 'object') return Object.fromEntries(Object.entries(w).map(([k, v]) => [k, przejdz(v)]));
    return w;
  };
  return przejdz(wynik);
}

// Jeden przypadek na świeżej stronie (kontekst z nowyKontekst): stan wyjściowy, kroki, zrzut po każdym kroku. `stan.etap`
// mówi, co przypadek właśnie robi — do komunikatu błędu (także limitu całego przypadku w wykonajWszystkie).
export async function wykonaj(page, p, stan = {}) {
  const okna = [];
  const odpowiedzi = [];
  page.on('dialog', async (d) => {
    const odpowiedz = d.type() === 'confirm' ? (odpowiedzi.length ? odpowiedzi.shift() : true) : null;
    okna.push({ typ: d.type(), tekst: d.message(), odpowiedz });
    if (odpowiedz === false) await d.dismiss(); else await d.accept();
  });
  const bledy = [];
  page.on('pageerror', (e) => bledy.push(String(e && e.message)));
  const kroki = [];
  try {
    // Ustalony punkt startu zegara, czas płynie dalej (jak tests/support/test-czas.mjs): data „dziś” stoi przez cały
    // przypadek, a wpisy dziennika z tej samej milisekundy nie dostają remisu znaczników czasu. Pole `dzis` przypadku —
    // inna chwila (północ).
    stan.etap = 'otwieranie';
    await page.clock.install({ time: new Date(p.dzis || DZIS) });
    await page.clock.resume();
    const pid = p.tryb === 'dziennik' ? await otworzDziennik(page, p) : (await otworzFormularz(page, p), null);
    // Bez zrzutu startu (i po kroku bez zrzutu) liczniki zdarzeń zaczynają się od zera — jak po zrzucie.
    const zeruj = () => page.evaluate(() => { window.__siatka.zmiany = 0; window.__siatka.sygnaly = []; });
    stan.etap = 'zrzut startu';
    if (p.bezStartu) await zeruj();
    else kroki.push({ krok: 'start', okna: okna.splice(0), stan: await zrzutPoCiszy(page, pid) });
    for (const [i, k] of p.kroki.entries()) {
      const n = i + 1;
      odpowiedzi.splice(0, odpowiedzi.length, ...(k.potwierdz || []));
      stan.etap = 'krok ' + n + ': ' + JSON.stringify(k).slice(0, 120);
      const rodzaj = await krok(page, k);
      stan.etap = 'cisza po kroku ' + n;
      await cisza(page);
      if (k.bezZrzutu) { await zeruj(); continue; }
      stan.etap = 'zrzut po kroku ' + n;
      const wynik = await zrzutPoCiszy(page, pid, rodzaj === 'lekki');
      kroki.push({ krok: k, okna: okna.splice(0), ...(typeof rodzaj === 'object' ? rodzaj : {}), stan: wynik });
    }
  } catch (e) {
    // Etap, błąd w jednej linii (z tym, na co Playwright czekał) i błędy strony — zepsuty skrypt strony widać od razu
    // w liście błędów przypadków.
    throw new Error('[' + stan.etap + '] ' + jednaLinia(e) + (bledy.length ? ' — błędy strony: ' + bledy.map(plasko).join(' | ') : ''),
      { cause: e });
  }
  const znane = new Set(p.punkty.map((x) => String(x.id)));
  for (const k of p.kroki) for (const x of k.ustaw || []) znane.add(String(x.id));
  return { kroki: normalizujId(kroki, znane), bledyStrony: bledy };
}

// Wszystkie przypadki: `rownolegle` pracowników, każdy przypadek w świeżym kontekście. `przygotuj(context, p)` dokłada
// trasy (kontrola dodatnia), `dosc(id, wynik)` kończy wcześniej (próba mutacyjna). Siatka zajmuje do `rownolegle`
// rdzeni: w odłamku CI dzieli je z pozostałymi workerami Playwrighta, a czas z tabeli czasów E2E (suma czasów testów)
// tego obciążenia nie oddaje.
export async function wykonajWszystkie(browser, przypadki, { rownolegle = 4, przygotuj = null, dosc = null, przygotujPro } = {}) {
  const wyniki = new Map(), czasy = {}, bledy = [];
  let nastepny = 0, koniec = false, przerwano = false;
  async function pracownik() {
    while (!koniec && nastepny < przypadki.length) {
      const p = przypadki[nastepny++];
      const t0 = Date.now();
      const context = await nowyKontekst(browser);
      const bledyStrony = [];
      const stan = { etap: 'kontekst' };
      let zegar = null;
      try {
        // Konfigurację fikcyjnego konta dostarcza scenariusz przeglądarkowy.
        // Planer odłamków wczytuje ten moduł w Node bez zależności od testów.
        if (p.karta || p.tryb === 'dziennik') await przygotujPro(context);
        if (przygotuj) await przygotuj(context, p);
        const page = await context.newPage();
        page.on('pageerror', (e) => bledyStrony.push(String(e && e.message)));
        // Limit całego przypadku — także na page.evaluate (bez własnego limitu); po nim kontekst się zamyka.
        const limit = new Promise((_, odrzuc) => {
          zegar = setTimeout(() => odrzuc(new Error('[' + stan.etap + '] przekroczony limit ' + LIMIT_PRZYPADKU / 60_000
            + ' min na przypadek' + (bledyStrony.length ? ' — błędy strony: ' + bledyStrony.map(plasko).join(' | ') : ''))),
          LIMIT_PRZYPADKU);
        });
        wyniki.set(p.id, await Promise.race([wykonaj(page, p, stan), limit]));
      } catch (e) {
        // Błąd przypadku nie przerywa od razu pozostałych — lista błędów na końcu; po PRZERWIJ_PO błędach siatka kończy
        // się (zepsuta strona dałaby ten sam błąd w każdym przypadku).
        // Etap 'kontekst' zostaje tylko przy błędzie przygotuj() albo newPage(): wykonaj ustawia własny etap od razu.
        bledy.push(p.id + ': ' + (stan.etap === 'kontekst' ? '[kontekst] ' : '') + jednaLinia(e));
        if (bledy.length >= PRZERWIJ_PO) { koniec = true; przerwano = true; }
      } finally {
        clearTimeout(zegar);
        await context.close();
      }
      czasy[p.id] = Date.now() - t0;
      if (dosc && wyniki.has(p.id) && dosc(p.id, wyniki.get(p.id))) koniec = true;
    }
  }
  await Promise.all(Array.from({ length: rownolegle }, pracownik));
  if (bledy.length) {
    throw new Error('Przypadki przerwane błędem (' + bledy.length + (przerwano ? '; przerwano po ' + bledy.length + ' błędach, nie uruchomiono '
      + (przypadki.length - nastepny) + ' z ' + przypadki.length : '') + '):\n' + bledy.join('\n'));
  }
  return { wyniki: Object.fromEntries(przypadki.filter((p) => wyniki.has(p.id)).map((p) => [p.id, wyniki.get(p.id)])), czasy };
}

export function wczytajWzorzec(plik) { return JSON.parse(readFileSync(plik, 'utf8')); }

// Jeden przypadek na wiersz: różnica we wzorcu wskazuje w git diff dokładnie zmienione przypadki.
export function zapiszWzorzec(plik, opis, wyniki) {
  const pary = Object.entries(wyniki);
  const wiersze = ['{', ` "opis": ${JSON.stringify(opis)},`, ` "dzis": ${JSON.stringify(DZIS)},`, ' "przypadki": {',
    ...pary.map(([id, w], i) => `  ${JSON.stringify(id)}: ${JSON.stringify(w)}${i < pary.length - 1 ? ',' : ''}`), ' }', '}'];
  writeFileSync(plik, wiersze.join('\n') + '\n');
}

// Pierwszy różny przypadek i liczba różnic (porównanie tekstu JSON: liczby co do bitu, teksty dosłownie).
export function roznice(wyniki, wzorzec) {
  return Object.keys(wzorzec.przypadki).filter((id) => JSON.stringify(wyniki[id]) !== JSON.stringify(wzorzec.przypadki[id]));
}
