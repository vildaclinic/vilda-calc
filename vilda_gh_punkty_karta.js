/* vilda_gh_punkty_karta.js — blok „Punkty leczenia” w sekcji GH Karty pacjenta (VildaGhPunktyKarta, wersja 2).
 *
 * P-GH-DO-KARTY etap 4a, rata 2 (P-GH-PUNKTY-KARTA; decyzje właściciela z 2026-12-02 w docs/GH_DO_KARTY_PLAN.md, Etap 4;
 * makieta R1–R8). Blok pokazuje listę punktów leczenia GH (3 najnowsze, „pokaż wszystkie”) i przycisk „Dodaj punkt z tej
 * wizyty”; u pacjenta bez punktów — „Włącz leczenie z tej wizyty”. Okno ma dwa kroki (rodzaj punktu → program, preparat
 * i dawka podawana); Włączenie u pacjenta bez punktów od razu krok z polami. Pomiar (wiek, wzrost, masa, wiek kostny)
 * bierze się z otwartej wizyty (VildaDataImportExport.captureCurrentUserDataReadOnly). Punkt powstaje wyłącznie przez
 * reguły VildaGhPunkty — te same co punkt wsteczny monitora DocPro i panel wiersza na Starcie: sprawdzRodzaj z wiekiem
 * pomiaru → polaZPodawanej('wsteczny') → punkt(noweId()) → zapisz (VildaGhPunktZWiersza.przygotujPunkt). Jeden punkt na
 * miesiąc wieku (decyzja 4). Po zapisie listy aktor tego modułu zapisuje WIZYTĘ (VildaHomeEncounter.save, jak „Zapisz
 * zmiany”) i zostawia w bloku komunikat (decyzja 5).
 *
 * Moduł nie liczy dawek ani wskaźników i nie ma własnych wzorów: teksty dawki — VildaGhDawka.opisDawkiPunktu, opisPola,
 * zakresProgramu; dawka domyślna — VildaGhPunkty.podawanaZPunktu (rata 1). Nie wystawia nazw monitora DocPro.
 * Ładuje go vilda_patient_treatment_ui.js przy pierwszym pokazaniu sekcji GH; listę efektywną (robocza / pokazana) podaje
 * gospodarz w ctx.points(). Style: klasy vpt-ghp-* w vilda_patient_treatment_ui.css (bez stylów wpisanych w elementy).
 *
 * API: renderInto(slot, ctx) → { destroy, isEditing, requestClose }; zamknijOkno(patientId?); model (funkcje czyste dla
 * testów). Rejestr: docs/clinical/ALGORITHMS.md, P-GH-PUNKTY-KARTA.
 *
 * Wersja 2 (P-GH-DO-KARTY etap 4a, rata 3; decyzje właściciela 2026-12-03 — wszystkie warianty zalecane; makieta R1,
 * R5, R9–R12): punkt wsteczny, edycja i usuwanie punktu, także w „Tylko odczyt” najnowszej wizyty. Model (bez DOM):
 * pomiarZPol (przecinek dziesiętny przez VildaGhPunktZWiersza.liczba, zanim wartość trafi do VildaGhPunkty), rodzajeWsteczne,
 * domyslneWstecznego, domyslneEdycji i programEdycji (reguły programu monitora DocPro 1:1, P-GH-PROGRAM-EDYCJA), ocenWstecznego
 * (sprawdzRodzaj), ocenEdycji (sprawdzRodzaj z pomin + sprawdzZmiane), ocenUsuniecia (sprawdzUsuniecie), jeden punkt na
 * miesiąc wieku (decyzja 4), odcisk punktu i równość list (jak gospodarz), wierszPacjenta i zbudujPoprawke (ładunek poprawki
 * najnowszej wizyty: zmienia się wyłącznie ghTherapyPoints), wierszeHistorii („Wybierz z historii pomiarów” z zapisanych
 * wizyt pacjenta), komunikatPoZmianie, tekstPotwierdzenia, tekstyWstecznego; stanDzialan dokłada stan „zmian” (wsteczny,
 * „Edytuj”, usuwanie) i kanał zapisu ('wizyta' | 'poprawka'). Bez nowych wzorów i progów.
 */
(function (w) {
  'use strict';
  if (!w || !w.document || w.VildaGhPunktyKarta) return;
  var d = w.document;

  // ---------- teksty i rozstrzygnięcia (jedno miejsce) ----------

  var TEKSTY = Object.freeze({
    tytul: 'Punkty leczenia',
    dodaj: 'Dodaj punkt z tej wizyty',
    dodajKrotko: 'Z tej wizyty',
    wlacz: 'Włącz leczenie z tej wizyty',
    startOpis: 'Pierwszy punkt kursu to „Włączenie leczenia” z pomiarem tej wizyty.',
    najnowsze: 'najnowsze na górze',
    pokazWszystkie: 'pokaż wszystkie',
    pokazMniej: 'pokaż mniej',
    taWizyta: 'ta wizyta',
    kolumny: Object.freeze({ wiek: 'Wiek', rodzaj: 'Rodzaj', dawka: 'Dawka', naKg: 'Dawka na kilogram', pomiar: 'Pomiar',
      dzialania: 'Działania' }),
    // Powody nieaktywnego przycisku (tabela stanów, ALGORITHMS.md P-GH-PUNKTY-KARTA).
    brakModulow: 'Aplikacja nie wczytała się w całości. Odśwież stronę.',
    zapisywanie: 'Zapisywanie wizyty…',
    // Rata 3 (decyzja właściciela 2026-12-03, P-6): Karta w oknie — także wsteczny, edycja i usuwanie (T3).
    wOknie: 'Punkty dodasz i poprawisz w Karcie pacjenta w Gabinecie.',
    bezWizyty: 'Punkt z tej wizyty dodasz w rozpoczętej lub edytowanej wizycie.',
    bezWizytyNowa: 'Punkt z tej wizyty dodasz w rozpoczętej wizycie.',
    bezWizytyStart: 'Włączenie leczenia dodasz w rozpoczętej lub edytowanej wizycie.',
    bezWizytyStartNowa: 'Włączenie leczenia dodasz w rozpoczętej wizycie.',
    zablokowana: 'Nie można teraz potwierdzić otwartej wizyty. Otwórz formularz ponownie.',
    // Rata 3 (P-6, T4): edycja starszej wizyty — „z tej wizyty”, wsteczny, edycja i usuwanie nieaktywne.
    starsza: 'Punkty dodasz i poprawisz w najnowszej albo nowej wizycie.',
    pomiarBrak: 'Uzupełnij wzrost i masę w pomiarze tej wizyty (Analiza).',
    pomiarNiegotowy: 'Trwa przygotowanie danych wizyty. Spróbuj za chwilę.',
    zajety: 'Ta wizyta ma już punkt leczenia — popraw go przez „Edytuj”.',
    linkNowa: 'Nowa wizyta',
    pomiarRozny: 'Pomiar wizyty różni się od punktu leczenia z tej wizyty. Popraw punkt przez „Edytuj”.',
    zamknietoZmiana: 'Formularz punktu zamknięto, bo zmieniła się wizyta. Nic nie zapisano.',
    // Okno.
    oknoTytul: 'Dodaj punkt leczenia',
    krok: function (n) { return 'krok ' + n + ' z 2'; },
    pierwszyPunkt: 'pierwszy punkt kursu',
    zmienRodzaj: 'zmień rodzaj',
    zamknij: 'Zamknij',
    rodzajPunktu: 'Rodzaj punktu',
    pomiarZWizyty: 'Pomiar z tej wizyty: ',
    pomiarKrotko: 'Pomiar: ',
    opisy: Object.freeze({
      continue: 'Ta sama terapia, nowy pomiar i dawka.',
      end: 'Zamyka kurs. Dalej tylko nowe Włączenie (wznowienie).',
      start: 'Początek kursu leczenia (także wznowienie po Zakończeniu).'
    }),
    // Wiek kończy się „mies.”, więc bez drugiej kropki (makieta R2).
    kursTrwa: function (wiek) { return 'Niedostępne — kurs trwa od ' + wiek; },
    kursZakonczony: function (wiek) { return 'Niedostępne — kurs zakończono w ' + wiek; },
    niedostepne: 'Niedostępne. ',
    program: 'Program',
    preparat: 'Preparat',
    ostatnio: 'Ostatnio podawana: ',
    wpiszDawke: 'Wpisz dawkę podawaną.',
    innySchemat: 'Wpisz dawkę podawaną. Ostatni punkt ma inny albo nieznany schemat dawki, więc jej nie przenosimy.',
    zakres: function (kod, tekst) { return 'Zakres programu ' + kod + ': ' + tekst; },
    igfWiecej: '+ Wynik IGF‑1 (opcjonalnie)',
    igfMniej: '− Wynik IGF‑1',
    zapiszeszOdRazu: 'Zapiszesz od razu: ',
    trafi: '. Punkt trafi do karty i do tej wizyty.',
    zamykaKurs: 'Zamyka kurs. Dalej tylko nowe Włączenie (wznowienie).',
    anuluj: 'Anuluj',
    dalej: 'Dalej',
    wstecz: 'Wstecz',
    zapiszPunkt: 'Zapisz punkt',
    zapiszWlaczenie: 'Zapisz Włączenie',
    potwierdzZamkniecie: 'Masz niezapisane zmiany. Odrzucić je i zamknąć formularz?',
    pomiarZmieniony: 'Pomiar wizyty się zmienił. Sprawdź dane w oknie i zapisz ponownie.',
    // Wynik zapisu wizyty (decyzja 5).
    zapisano: function (nazwa, wiek, dawka) { return 'Zapisano punkt „' + nazwa + '” (' + wiek + (dawka ? ', ' + dawka : '') + ').'; },
    przelicza: ' Wskaźniki przeliczą się po zakończeniu wizyty.',
    przeliczone: ' Wskaźniki przeliczone.',
    bladWizyty: 'Punkt jest w tej wizycie, ale wizyty nie zapisano. Użyj „Zapisz zmiany”.',
    // Wiersz 6, gdy lista robocza nie ma żadnego punktu wersji pokazanej (np. w DocPro usunięto wszystkie jej punkty);
    // tekst wykonawcy do akceptacji właściciela.
    innaLista: 'Lista punktów leczenia różni się od zapisanej w tej wizycie. Punkt dodasz w DocPro albo po „Zakończ wizytę”.',

    // ---- Rata 3 (P-GH-PUNKTY-KARTA, rata 3; makieta R1, R5, R9–R12; decyzje właściciela 2026-12-03, P-1…P-8) ----
    // Blok: „Tylko odczyt” (R5) i przyciski działań.
    dodajWsteczny: 'Dodaj punkt wsteczny',
    dodajWstecznyKrotko: 'Punkt wsteczny',
    zmianyTeraz: 'Punkt wsteczny i edycję możesz zrobić teraz.',
    starszaOdczyt: 'Punkt wsteczny i edycję zrobisz w najnowszej wizycie.',
    zmienionaGdzieIndziej: 'Ta wizyta zmieniła się w innym miejscu. Otwórz ją ponownie z historii, aby dodać albo poprawić punkt.',
    bladNajnowszej: 'Nie można teraz sprawdzić, czy to najnowsza wizyta. Otwórz ją ponownie z historii.',
    powtorzoneId: 'Dwa punkty na liście mają ten sam identyfikator — edycję i usuwanie zrobisz na razie w DocPro.',
    edytuj: 'Edytuj',
    edytujPunkt: function (nazwa, wiek) { return 'Edytuj punkt „' + nazwa + '”, ' + wiek; },
    // Okno punktu wstecznego (R9; telefon R12). Teksty otwartej wizyty — decyzja właściciela P-4.
    oknoWstecznyTytul: 'Dodaj punkt wsteczny',
    podtytulWstecznyOdczyt: function (pacjent) { return pacjent + ' · uzupełnienie dokumentacji, bez nowej wizyty'; },
    podtytulWstecznyWizyta: function (pacjent) { return pacjent + ' · uzupełnienie dokumentacji'; },
    podtytulWstecznyKrotko: 'Uzupełnienie dokumentacji',
    sekcjaPomiar: 'Pomiar',
    sekcjaLeczenie: 'Leczenie',
    zHistorii: 'Wybierz z historii pomiarów',
    brakHistorii: 'Brak zapisanych pomiarów do wyboru.',
    poleLata: 'Wiek: lata',
    poleMiesiace: 'miesiące',
    poleWzrost: 'Wzrost (cm)',
    poleMasa: 'Masa (kg)',
    poleWiekKostny: 'Wiek kostny',
    przykladLata: 'lata',
    przykladMiesiace: '0–11',
    przykladOpcjonalne: 'opcjonalnie',
    przykladDawkiWstecznej: 'np. 0,5',
    dawkaKrotko: Object.freeze({ dobowy: 'Dawka mg/d', tygodniowy: 'Dawka mg/tydz.', naPodanie: 'Dawka mg/podanie' }),
    regulaRodzaju: 'Rodzaj sprawdzany według wieku punktu — jak dziś w DocPro.',
    // Wiek kończy się „mies.” — bez drugiej kropki (R9: „…, 7 l. 6 mies. Wpisz kolejny punkt.”).
    statusOdczyt: function (nazwa, wiek) { return 'Zapisano: ' + nazwa + ', ' + zKropka(wiek) + ' Wpisz kolejny punkt.'; },
    statusWizyta: function (nazwa, wiek) { return 'Dodano: ' + nazwa + ', ' + zKropka(wiek) + ' Wpisz kolejny punkt.'; },
    notkaOdczyt: 'Zapisuje się od razu w karcie pacjenta.',
    notkaWizyta: 'Zapisze się z wizytą po zamknięciu okna.',
    zapiszKolejny: 'Zapisz i dodaj kolejny',
    zapiszKolejnyKrotko: 'Zapisz i kolejny',
    // Okno edycji (R10) i potwierdzenie usunięcia (R11; w nowej wizycie — decyzja P-5).
    oknoEdycjiTytul: 'Edytuj punkt leczenia',
    podtytulEdycji: function (pacjent, wiek) { return pacjent + ' · punkt z ' + wiek; },
    podtytulEdycjiKrotko: function (wiek) { return 'Punkt z ' + wiek; },
    usunPunkt: 'Usuń punkt',
    zapiszZmiany: 'Zapisz zmiany',
    nieUsuwaj: 'Nie usuwaj',
    potwierdzUsuniecieEtykieta: 'Potwierdź usunięcie',
    potwierdzUsun: function (nazwa, wiek) { return 'Usunąć punkt „' + nazwa + '”, ' + wiek + '? '; },
    zostanaPrzeliczone: 'Wskaźniki zostaną przeliczone.',
    przeliczaPoZakonczeniu: 'Wskaźniki przeliczą się po zakończeniu wizyty.',
    // Wartości punktu spoza danych programów (RW-12) i dawka edycji przy innym schemacie (T19).
    zapisanyWPunkcie: function (wartosc) { return wartosc + ' (zapisany w punkcie)'; },
    innySchematEdycji: 'Wpisz dawkę podawaną. Ten punkt ma inny albo nieznany schemat dawki niż wybrany preparat, więc jej nie przenosimy.',
    programPusty: 'Wybierz program i preparat.',
    // Edycja punktu zapisanego bez rodzaju W/K/Z (dawne dane): lista „Rodzaj punktu” bez wyboru, a inne pola poprawne.
    // DocPro też zapisuje edycję tylko z rodzajem z przycisku W/K/Z. Tekst roboczy wykonawcy do akceptacji właściciela.
    wybierzRodzaj: 'Wybierz rodzaj punktu.',
    // Wynik zmiany listy w bloku (decyzja 5): edycja, usunięcie, kilka punktów; błąd zapisu wizyty po edycji i usunięciu.
    zapisanoZmiany: function (nazwa, wiek, dawka) { return 'Zapisano zmiany punktu „' + nazwa + '” (' + wiek + (dawka ? ', ' + dawka : '') + ').'; },
    usunieto: function (nazwa, wiek) { return 'Usunięto punkt „' + nazwa + '” (' + wiek + ').'; },
    zapisanoKilka: function (n, nazwa, wiek) { return 'Zapisano ' + punktyLeczenia(n) + ' (ostatni: „' + nazwa + '”, ' + wiek + ').'; },
    bladWizytyZmiana: 'Zmiana punktu jest w tej wizycie, ale wizyty nie zapisano. Użyj „Zapisz zmiany”.',
    bladWizytyUsuniecie: 'Usunięcie punktu jest w tej wizycie, ale wizyty nie zapisano. Użyj „Zapisz zmiany”.',
    // Błąd zapisu wizyty po kilku zmianach z jednego okna („Zapisz i dodaj kolejny”; KR-10: wariant „dla kilku zmian”).
    // Tekst roboczy wykonawcy do akceptacji właściciela (ustalenia A9 podają tylko warianty edycji i usunięcia).
    bladWizytyKilka: 'Zmiany punktów są w tej wizycie, ale wizyty nie zapisano. Użyj „Zapisz zmiany”.',
    // Kanał „poprawka” (Tylko odczyt najnowszej wizyty): odmowy w oknie i przeładowanie po zamknięciu okna (sonda K0, C1).
    poprawkaRewizja: 'Nie zapisano: wizyta zmieniła się w innym miejscu (inna karta albo urządzenie). Zamknij okno i otwórz wizytę ponownie z historii.',
    poprawkaBlokada: 'Nie zapisano: trwa inny zapis danych tego pacjenta. Spróbuj za chwilę.',
    poprawkaLista: 'Nie zapisano: lista punktów zmieniła się od otwarcia okna. Zamknij okno i sprawdź listę.',
    punktZmieniony: 'Nie zapisano: ten punkt zmienił się od otwarcia okna. Zamknij okno i otwórz edycję ponownie.',
    poprawkaBlad: 'Nie zapisano punktu leczenia. Spróbuj ponownie.',
    poprawkaBezOdswiezenia: 'Zapisano poprawkę. Otwórz wizytę ponownie, aby zobaczyć zmiany.',
    odswiezamWidok: 'Odświeżam widok wizyty…',
    // Usunięcie, po którym lista otwartej wizyty byłaby pusta (sonda K0, C3): tekst roboczy do decyzji właściciela.
    ostatniWWizycie: 'Ostatni punkt usuniesz po zakończeniu wizyty, w „Tylko odczyt”.'
  });
  // Przykład w polu dawki: dla schematu dobowego jak makieta R3/R6; pozostałe z VildaGhPunktZWiersza.poleDawki.
  var PRZYKLAD_DAWKI = Object.freeze({ dobowy: 'np. 0,6' });
  // Rozstrzygnięcia raty 2 czekające na odpowiedź właściciela (Q1–Q8) — jedna linia na decyzję.
  var DECYZJE = Object.freeze({
    dodawanieWKarcieWOknie: false, // Q1: Karta w oknie — przyciski nieaktywne z powodem TEKSTY.wOknie
    punktWStarszejWizycie: false, // Q2: edycja starszej wizyty — przycisk nieaktywny z powodem TEKSTY.starsza
    programPelnaEtykieta: true, // Q5: pole „Program” z pełną etykietą programu (false: sam kod)
    ostrzezeniePolaDawki: true, // Q6: ostrzeżenie VildaGhDawka.opisPola pod polem dawki
    wiekKostnyWPomiarze: true, // Q7: wiek kostny tej wizyty w linii pomiaru
    ostrzezenieRoznegoPomiaru: true, // Q8: ostrzeżenie, gdy punkt „ta wizyta” ma inny wzrost lub masę niż pomiar wizyty
    // Rata 3 (odpowiedzi właściciela 2026-12-03 — wszystkie warianty zalecane; ustalenia sondy K0).
    zmianyWKarcieWOknie: false, // RW-4: Karta w oknie — wsteczny, „Edytuj” i usuwanie nieaktywne z powodem TEKSTY.wOknie
    zmianyWStarszejWizycie: false, // RW-5: edycja starszej wizyty — nieaktywne z powodem TEKSTY.starsza
    dawkaWstecznegoPusta: true, // P-3: dawka punktu wstecznego pusta, także po „Zapisz i dodaj kolejny”
    notkaOtwartejWizyty: true, // P-4: okno wsteczne w otwartej wizycie — własny podtytuł, notka i status (false: R9 dosłownie)
    potwierdzenieNowejWizyty: true, // P-5: potwierdzenie usunięcia w nowej wizycie kończy się TEKSTY.przeliczaPoZakonczeniu
    // P-8: odmowa usunięcia punktu kursu zamkniętego przed późniejszym kursem kończy się zdaniem
    // VildaGhPunkty.KOMUNIKATY.kursZamknietyUsuniecie („Taki kurs usuniesz na razie w DocPro.”); false — tekst bez tego zdania.
    wariantKursuZamknietego: true,
    igfRozwinietyPrzyWyniku: true, // RW-11: edycja punktu z wynikiem IGF-1 — sekcja IGF-1 rozwinięta
    usuwanieOstatniegoWWizycie: false // C3 (pytanie 11): usunięcie do pustej listy w otwartej wizycie — nieaktywne z powodem
  });
  var KROTKO = Object.freeze({ start: 'Włączenie', continue: 'Kontynuacja', end: 'Zakończenie' });
  var RODZAJE = ['start', 'continue', 'end'];
  var KOLEJNOSC_KROKU1 = ['continue', 'end', 'start'];
  var RANGA_LISTY = { start: 0, end: 1, continue: 2 };
  var LIMIT_GOTOWOSCI_MS = 8000, KROK_AKTORA_MS = 50, ZAPAS_MOSTKA_MS = 350, LIMIT_NAJNOWSZEJ_MS = 5000, PONOWIENIE_POMIARU_MS = 300;
  // Nowy komunikat statusu czeka na SPOKOJ_MS bez przebudowy bloku (najdłużej LIMIT_ODROCZENIA_MS od powstania); komunikat
  // urwany przebudową z fokusem w bloku do URWANIE_MS po dostarczeniu dociera jeszcze raz (urwany); ostrzeżenie pola dawki
  // trafia do regionu ZWLOKA_OSTRZEZENIA_MS po ostatnim znaku (przy wyjściu z pola — od razu).
  var SPOKOJ_MS = 700, LIMIT_ODROCZENIA_MS = 6000, URWANIE_MS = 3000, ZWLOKA_OSTRZEZENIA_MS = 700;
  var TELEFON = '(max-width: 600px)';

  // ---------- zależności (czytane przy wywołaniu) ----------

  function zal() {
    return {
      A: w.VildaGhPunkty, Z: w.VildaGhPunktZWiersza, E: w.VildaGhDawka, D: w.VildaGhProgramyDane,
      G: w.VildaTrajectoryAnalysis
    };
  }
  // Moduły potrzebne blokowi; brak któregokolwiek → stan „brak modułów”.
  function gotoweModuly() {
    var z = zal();
    try {
      return !!(z.A && z.A.wersja === 5 && z.A.gotowe({ dawka: true, kursy: true }).ok && z.Z && z.Z.wersja === 2
        && z.E && typeof z.E.opisDawkiPunktu === 'function' && typeof z.E.zakresProgramu === 'function'
        && z.D && typeof z.D.wersja === 'number' && z.D.wersja >= 1 && Array.isArray(z.D.programy) && z.D.programy.length > 0
        && z.G && typeof z.G.ghKursy === 'function' && w.VildaHomeEncounter && w.VildaDataImportExport && w.VildaVault);
    } catch (e) { return false; }
  }

  // ---------- funkcje czyste (model) ----------

  function obiekty(lista) {
    return Array.isArray(lista) ? lista.filter(function (p) { return Object(p) === p; }) : [];
  }
  function wiekM(p) { return w.VildaGhPunktZWiersza.wiekMiesPunktu(p); }
  function wiekTekstM(m) { return Math.floor(m / 12) + ' l. ' + (m % 12) + ' mies.'; }
  function wiekPunktu(p) { var m = wiekM(p); return m > 0 ? wiekTekstM(m) : '—'; }
  // Wzrost i masa: wartość zapisana, co najmniej jedno miejsce po przecinku, bez zaokrąglania (129 → „129,0”, 26,45 → „26,45”).
  function miara(x) {
    if (x == null || x === '') return null;
    var n = Number(x);
    if (!isFinite(n)) return null;
    var s = String(n);
    if (/^-?\d+$/.test(s)) s += '.0';
    return s.replace('.', ',');
  }
  function lekKrotko(x) { return String(x).replace('.', ','); }
  // Zdanie zakończone kropką: tekst kończący się kropką (np. wiek „7 l. 6 mies.”) bez drugiej.
  function zKropka(tekst) { var t = String(tekst); return /\.$/.test(t) ? t : t + '.'; }
  // „N punkt / punkty / punktów leczenia” — ta sama odmiana co nagłówek sekcji GH (pointsLabel w vilda_patient_treatment_ui.js).
  function punktyLeczenia(n) {
    var t = n % 100, j = n % 10;
    return n + (n === 1 ? ' punkt' : j >= 2 && j <= 4 && (t < 12 || t > 14) ? ' punkty' : ' punktów') + ' leczenia';
  }
  // Liczba z jednostką w komórce listy w jednej linii („149,0 cm”, „0,9 mg/d”); wiersz łamie się tylko przy „ · ”. Sam widok.
  function bezLamania(tekst) { return String(tekst).replace(/(\d) (?=[^\s\d·—])/g, '$1 '); }
  function leczony(lista) {
    return obiekty(lista).some(function (p) { return RODZAJE.indexOf(p.type) >= 0; });
  }

  // Kolejność listy: wiek malejąco; przy równym wieku Włączenie, Zakończenie, Kontynuacja, inne; punkty bez wieku na
  // końcu; dalej kolejność na liście. Wpisy niebędące obiektem są pomijane (ostrzeżenie uszkodzonych wpisów osobno).
  function porzadek(lista) {
    return (Array.isArray(lista) ? lista : []).map(function (p, i) { return { p: p, i: i }; })
      .filter(function (x) { return Object(x.p) === x.p; })
      .map(function (x) { x.m = wiekM(x.p); x.r = Object.prototype.hasOwnProperty.call(RANGA_LISTY, x.p.type) ? RANGA_LISTY[x.p.type] : 3; return x; })
      .sort(function (a, b) { return (b.m > 0) - (a.m > 0) || b.m - a.m || a.r - b.r || a.i - b.i; })
      .map(function (x) { return x.p; });
  }

  function wierszListy(p) {
    var opis = w.VildaGhDawka.opisDawkiPunktu(p);
    var wzrost = miara(p.height), masa = miara(p.weight);
    var pomiar = wzrost == null && masa == null ? '—' : (wzrost == null ? '—' : wzrost + ' cm') + ' · ' + (masa == null ? '—' : masa + ' kg');
    // id = String(p.id) — ten sam klucz co VildaGhPunkty (sprawdzZmiane, sprawdzUsuniecie), maPowtorzoneId, punktyOId i ocen*
    // (punkt bez id: 'undefined' albo 'null', nie '' — inaczej punkt z id '' i punkt bez id miałyby jeden klucz wiersza).
    return { id: String(p.id), wiek: wiekPunktu(p), wiekM: wiekM(p), rodzaj: KROTKO[p.type] || '—',
      dawka: opis.dawka, naKg: opis.naKg, pomiar: pomiar };
  }

  // Rodzaje w kroku 1 dla wieku pomiaru wizyty: reguła kursów VildaGhPunkty.sprawdzRodzaj (bez nowych reguł). Powód
  // nieaktywnego rodzaju według stanu ostatniego kursu (ghKursy), nie według kodu odmowy (kod zależy od wieku).
  function rodzajeKroku1(lista, wiekMies) {
    var z = zal(), L = obiekty(lista);
    var kursy = z.G.ghKursy(L), ost = kursy.length ? kursy[kursy.length - 1] : null;
    var wynik = { kolejnosc: KOLEJNOSC_KROKU1.slice() };
    KOLEJNOSC_KROKU1.forEach(function (t) {
      var r = z.A.sprawdzRodzaj(L, t, { wiekM: wiekMies });
      var opis;
      if (r.ok) opis = TEKSTY.opisy[t];
      else if (t === 'start' && ost && ost.b == null && ost.wlaczenie) opis = TEKSTY.kursTrwa(wiekPunktu(ost.wlaczenie));
      else if (t !== 'start' && ost && ost.b != null) opis = TEKSTY.kursZakonczony(wiekTekstM(ost.b));
      else opis = TEKSTY.niedostepne + r.komunikat;
      wynik[t] = { ok: !!r.ok, opis: opis, komunikat: r.ok ? null : r.komunikat };
    });
    // Domyślnie Kontynuacja (decyzja 3); inaczej rodzaj proponowany przez API, gdy przechodzi; inaczej Włączenie, Zakończenie.
    var api = z.A.dostepneRodzaje(L).domyslny;
    wynik.domyslny = wynik.continue.ok ? 'continue' : (wynik[api] && wynik[api].ok ? api
      : ['start', 'end'].filter(function (t) { return wynik[t].ok; })[0] || null);
    return wynik;
  }

  // Ostatni punkt kursu: najstarszy wiek, przy remisie późniejszy na liście (VildaGhPunktZWiersza.ostatniPunkt).
  function ostatniKursu(L, kurs) {
    return kurs ? w.VildaGhPunktZWiersza.ostatniPunkt(L.filter(function (p) { return kurs.punkty.indexOf(p) >= 0; })) : null;
  }
  // Wartości domyślne pól kroku 2. Kontynuacja i Zakończenie: program i preparat ostatniego punktu bieżącego kursu,
  // dawka = VildaGhPunkty.podawanaZPunktu (null — pole puste, gdy schematu nie da się przenieść). Włączenie: dawka pusta
  // (decyzja 3); przy wznowieniu program i preparat ostatniego punktu poprzedniego kursu, u pacjenta bez punktów —
  // pierwszy program z danych i jego preparat domyślny.
  function domyslneFormularza(lista, typ) {
    var z = zal(), L = obiekty(lista), P = z.D && Array.isArray(z.D.programy) ? z.D.programy : [];
    var kursy = z.G.ghKursy(L), ost = kursy.length ? kursy[kursy.length - 1] : null;
    var ostatni = ostatniKursu(L, ost);
    var prog = ostatni && P.some(function (x) { return x.kod === ostatni.program; }) ? ostatni.program : (P[0] ? P[0].kod : '');
    var dane = P.filter(function (x) { return x.kod === prog; })[0] || null;
    var leki = z.Z.preparatyProgramu(z.D, prog);
    var preparat = ostatni && leki.indexOf(ostatni.drug) >= 0 ? ostatni.drug
      : (dane && leki.indexOf(dane.preparatDomyslny) >= 0 ? dane.preparatDomyslny : (leki[0] || ''));
    var podawana = typ === 'start' || !ostatni ? null : z.A.podawanaZPunktu(ostatni, preparat);
    return { program: prog, preparat: preparat, podawana: podawana, ostatni: typ === 'start' ? null : ostatni,
      powodPustej: typ !== 'start' && ostatni && podawana == null ? TEKSTY.innySchemat : null };
  }

  // Pomiar wizyty ze zrzutu formularza (captureCurrentUserDataReadOnly): wiek, wzrost, masa i wiek kostny TEJ wizyty
  // (VildaBoneAge.currentYearsFor — badanie z miesiąca wieku pomiaru, P-WIEK-KOSTNY-WIZYTA).
  function pomiarZSnapshotu(snap) {
    var u = snap && snap.user || {};
    var lata = Number(u.age), mies = Number(u.ageMonths) || 0;
    var wiek = isFinite(lata) ? Math.round(lata * 12 + mies) : null;
    var bk = null;
    try {
      var B = w.VildaBoneAge;
      if (wiek != null && B && typeof B.currentYearsFor === 'function') bk = B.currentYearsFor(snap.advanced || null, wiek);
    } catch (e) { bk = null; }
    var pm = w.VildaGhPunktZWiersza.pomiarWiersza({ lata: u.age, miesiace: u.ageMonths || 0, wzrost: u.height, masa: u.weight,
      wiekKostny: bk == null ? '' : bk });
    pm.gotowy = true;
    return pm;
  }
  function kluczPomiaru(pm) { return w.VildaGhPunktZWiersza.kluczPomiaru(pm); }

  // Stan bloku — pierwszy spełniony wiersz wygrywa (tabela w ALGORITHMS.md, P-GH-PUNKTY-KARTA). we: { gotowe, lista,
  // zrodlo, niespojna (false, true albo 'bez-wspolnego'), prezentacja, wiazanie, tryb, snapshotId, najnowsza (undefined: nieznana, 'blad'), pomiar,
  // zapisywanie, zajeta (wizyta w trakcie zapisu albo wczytania), akcje, pokazanaNajnowsza }; od raty 3 także rewizja
  // (rewizja wersji pokazanej), wymagaNajnowszej (VildaHomeEncounter.state().requiresLatest) i najnowszaWersja
  // ({ snapshotId, rev } najnowszej wizyty pacjenta; undefined: nieznana, 'blad', null: brak) — „Tylko odczyt”.
  // Pola raty 2 (wiersz, aktywny, powod, linki, …) dotyczą przycisku „Dodaj punkt z tej wizyty” / „Włącz leczenie…”.
  // Rata 3 dokłada (stanZmian): zmiany { widoczne, aktywne, powod, oczekiwanie } — „Dodaj punkt wsteczny” i każde
  // „Edytuj”; kanal ('wizyta' — lista robocza otwartej wizyty, 'poprawka' — najnowsza wizyta w „Tylko odczyt”, null);
  // podstanOdczytu ('5a'…'5e', '5x', null); powtorzoneId; edycjaWierszy { aktywne, powod } — „Edytuj” w wierszach;
  // usuwanie { aktywne, powod } — „Usuń punkt” w oknie edycji.
  function stanDzialan(we) {
    var wynik = stanPrzycisku(we);
    var L = we.lista, start = wynik.rodzaj === 'start', zm = stanZmian(we, start);
    wynik.zmiany = zm.zmiany; wynik.kanal = zm.kanal; wynik.podstanOdczytu = zm.podstanOdczytu;
    wynik.powtorzoneId = !start && !!we.gotowe && maPowtorzoneId(L);
    if (!zm.zmiany.aktywne) wynik.edycjaWierszy = { aktywne: false, powod: zm.zmiany.powod };
    // T8 (projekt raty 3, 2.7): tekst ustaleń A9 + droga naprawy VildaGhPunktZWiersza.TEKSTY.naprawa — jak ostrzeżenie
    // uszkodzonych wpisów (stan 2); ten sam napis trafia do aria-describedby „Edytuj” i do ostrzeżenia nad tabelą.
    else if (wynik.powtorzoneId) wynik.edycjaWierszy = { aktywne: false, powod: TEKSTY.powtorzoneId + zal().Z.TEKSTY.naprawa };
    else wynik.edycjaWierszy = { aktywne: true, powod: null };
    // C3 (sonda K0): w otwartej wizycie usunięcie, po którym lista byłaby pusta, nie utrwala się — nieaktywne z powodem.
    if (wynik.edycjaWierszy.aktywne && zm.kanal === 'wizyta' && !DECYZJE.usuwanieOstatniegoWWizycie && obiekty(L).length === 1) {
      wynik.usuwanie = { aktywne: false, powod: TEKSTY.ostatniWWizycie };
    } else wynik.usuwanie = { aktywne: wynik.edycjaWierszy.aktywne, powod: wynik.edycjaWierszy.powod };
    return wynik;
  }
  function stanPrzycisku(we) {
    var z = zal(), L = we.lista, A = z.A;
    var start = !leczony(L);
    var wynik = { wiersz: 0, rodzaj: start ? 'start' : 'lista', aktywny: false, powod: null, linki: [], oczekiwanie: false,
      zapisywanie: false, uszkodzone: 0, zajety: false };
    function stop(wiersz, powod) { wynik.wiersz = wiersz; wynik.powod = powod || null; return wynik; }
    if (!we.gotowe) return stop(1, TEKSTY.brakModulow);
    var n = A.uszkodzone(L).length;
    if (n) { wynik.uszkodzone = n; return stop(2, A.komunikatyUszkodzonych(n).tresc + z.Z.TEKSTY.naprawa); }
    if (we.zapisywanie) { wynik.zapisywanie = true; return stop(3, null); }
    if (we.prezentacja !== 'gabinet' && !DECYZJE.dodawanieWKarcieWOknie) return stop(4, TEKSTY.wOknie);
    // Wizyta chwilowo zajęta (np. „Zapisz zmiany” w nagłówku): wiązanie jest wtedy zablokowane — to oczekiwanie, nie wiersz 6.
    if (we.zajeta && (!we.wiazanie || we.wiazanie.blocked)) { wynik.oczekiwanie = true; return stop(7, null); }
    if (!we.wiazanie) {
      var akcje = we.akcje || {}, edycja = !!(akcje.edit && akcje.edit.enabled && we.pokazanaNajnowsza);
      if (akcje.start && akcje.start.enabled) wynik.linki.push({ akcja: 'gh-visit-start', tekst: TEKSTY.linkNowa });
      if (edycja) wynik.linki.push({ akcja: 'gh-visit-edit', tekst: akcje.edit.label });
      if (start) return stop(5, edycja ? TEKSTY.bezWizytyStart : TEKSTY.bezWizytyStartNowa);
      // Notka R5: zdanie raty 2 i — według wersji pokazanej — drugie zdanie o punkcie wstecznym i edycji (rata 3).
      return stop(5, stanOdczytu(we, edycja ? TEKSTY.bezWizyty : TEKSTY.bezWizytyNowa).powod);
    }
    if (we.wiazanie.blocked || we.niespojna || we.zrodlo !== 'wizyta') {
      return stop(6, we.wiazanie.message || (we.niespojna === 'bez-wspolnego' ? TEKSTY.innaLista : TEKSTY.zablokowana));
    }
    if (we.tryb === 'edit') {
      if (we.najnowsza === undefined) { wynik.oczekiwanie = true; return stop(7, null); }
      if (we.najnowsza === 'blad') return stop(6, TEKSTY.zablokowana);
      if (we.najnowsza !== we.snapshotId && !DECYZJE.punktWStarszejWizycie) return stop(8, TEKSTY.starsza);
    }
    var pm = we.pomiar;
    if (!pm || !pm.gotowy) return stop(9, TEKSTY.pomiarNiegotowy);
    if (!pm.kompletny) return stop(9, TEKSTY.pomiarBrak);
    if (z.Z.zajetyMiesiac(L, pm.wiekMies)) { wynik.zajety = true; return stop(10, TEKSTY.zajety); }
    var r = rodzajeKroku1(L, pm.wiekMies);
    if (!RODZAJE.some(function (t) { return r[t].ok; })) return stop(11, z.Z.TEKSTY.przerwa);
    wynik.aktywny = true;
    return stop(start ? 12 : 13, null);
  }

  // „Tylko odczyt” bez otwartej wizyty (wiersz 5, lista z punktami): wsteczny i edycja poprawiają NAJNOWSZĄ wizytę
  // (kanał „poprawka”), więc działają tylko w Gabinecie, w trybie przeglądania wersji z zapisem (snapshotId), gdy pokazana
  // wersja jest najnowszą wizytą pacjenta (ten sam snapshotId i ta sama rewizja). pierwsze — zdanie raty 2 (bezWizyty
  // przy aktywnym linku edycji, inaczej bezWizytyNowa). Podstany: 5a aktywne; 5b najnowsza nieznana (oczekiwanie);
  // 5c pokazana starsza wizyta; 5d ten sam zapis, inna rewizja; 5e błąd albo brak odczytu najnowszej; 5x nie dotyczy
  // (Karta w oknie, tryb inny niż przeglądanie, wizyta bez zapisu, requiresLatest) — samo zdanie raty 2.
  function stanOdczytu(we, pierwsze) {
    function wynik(podstan, drugie, aktywne, czeka) {
      return { podstan: podstan, aktywne: !!aktywne, oczekiwanie: !!czeka, powod: drugie ? pierwsze + ' ' + drugie : pierwsze };
    }
    if (we.prezentacja !== 'gabinet' || we.tryb !== 'browse' || we.wymagaNajnowszej || !we.snapshotId) return wynik('5x', null);
    var n = we.najnowszaWersja;
    if (n === undefined) return wynik('5b', null, false, true);
    if (!n || n === 'blad') return wynik('5e', TEKSTY.bladNajnowszej);
    if (n.snapshotId !== we.snapshotId) return wynik('5c', TEKSTY.starszaOdczyt);
    if (n.rev !== we.rewizja) return wynik('5d', TEKSTY.zmienionaGdzieIndziej);
    return wynik('5a', TEKSTY.zmianyTeraz, true);
  }

  // „Zmiany” (rata 3): „Dodaj punkt wsteczny”, każde „Edytuj” i „Usuń punkt” w oknie edycji — tabela stanów raty 3
  // (projekt sekcja 3 z poprawkami KR-6, KR-7). Pacjent bez punktów: niewidoczne (makieta R6). Kolejność jak wiersze
  // przycisku raty 2; inaczej niż on zmiany nie zależą od pomiaru wizyty, zajętego miesiąca ani przerwy (wiersze 9–11):
  // pomiar NIEGOTOWY (formularz w trakcie przygotowania albo odtwarzania) — nieaktywne z oczekiwaniem (aria-busy),
  // pomiar niekompletny — aktywne.
  function stanZmian(we, start) {
    var z = zal(), L = we.lista;
    var zmiany = { widoczne: !start, aktywne: false, powod: null, oczekiwanie: false };
    var out = { zmiany: zmiany, kanal: null, podstanOdczytu: null };
    function nie(powod, czeka) { zmiany.powod = powod || null; zmiany.oczekiwanie = !!czeka; return out; }
    if (start) return out;
    if (!we.gotowe) return nie(TEKSTY.brakModulow);
    var n = z.A.uszkodzone(L).length;
    if (n) return nie(z.A.komunikatyUszkodzonych(n).tresc + z.Z.TEKSTY.naprawa);
    if (we.zapisywanie) return nie(null);
    if (we.prezentacja !== 'gabinet' && !DECYZJE.zmianyWKarcieWOknie) return nie(TEKSTY.wOknie);
    if (we.zajeta && (!we.wiazanie || we.wiazanie.blocked)) return nie(null, true);
    if (!we.wiazanie) {
      var akcje = we.akcje || {}, edycja = !!(akcje.edit && akcje.edit.enabled && we.pokazanaNajnowsza);
      var o = stanOdczytu(we, edycja ? TEKSTY.bezWizyty : TEKSTY.bezWizytyNowa);
      out.podstanOdczytu = o.podstan;
      if (!o.aktywne) return nie(o.powod, o.oczekiwanie);
      zmiany.aktywne = true; out.kanal = 'poprawka';
      return out;
    }
    if (we.wiazanie.blocked || we.niespojna || we.zrodlo !== 'wizyta') {
      return nie(we.wiazanie.message || (we.niespojna === 'bez-wspolnego' ? TEKSTY.innaLista : TEKSTY.zablokowana));
    }
    if (we.tryb === 'edit') {
      if (we.najnowsza === undefined) return nie(null, true);
      if (we.najnowsza === 'blad') return nie(TEKSTY.zablokowana);
      if (we.najnowsza !== we.snapshotId && !DECYZJE.zmianyWStarszejWizycie) return nie(TEKSTY.starsza);
    }
    if (!we.pomiar || !we.pomiar.gotowy) return nie(TEKSTY.pomiarNiegotowy, true);
    zmiany.aktywne = true; out.kanal = 'wizyta';
    return out;
  }

  // Dwa punkty listy (obiekty) o tym samym String(id) — także dwa punkty bez id (jak VildaGhPunkty: reguła zmiany odmawia
  // każdej edycji i każdego usunięcia, naprawa w DocPro).
  function maPowtorzoneId(lista) {
    var byly = Object.create(null), jest = false;
    obiekty(lista).forEach(function (p) { var k = '#' + String(p.id); if (byly[k]) jest = true; byly[k] = true; });
    return jest;
  }

  function komunikatPoZapisie(punkt, tryb, ok) {
    if (!ok) return { stan: 'blad', tekst: TEKSTY.bladWizyty };
    var dawka = w.VildaGhDawka.opisDawkiPunktu(punkt).dawka;
    return { stan: 'ok', tekst: TEKSTY.zapisano(w.VildaGhPunktZWiersza.NAZWY_RODZAJOW[punkt.type] || 'punkt', wiekPunktu(punkt),
      dawka && dawka !== '—' ? dawka : '') + (tryb === 'new' ? TEKSTY.przelicza : TEKSTY.przeliczone) };
  }

  // Punkt „ta wizyta” (miesiąc wieku pomiaru) z innym wzrostem lub masą niż pomiar wizyty (Q8).
  function rozniSiePomiarem(lista, pm) {
    if (!pm || !pm.kompletny) return false;
    return obiekty(lista).some(function (p) {
      return wiekM(p) === pm.wiekMies && (Number(p.height) !== pm.wzrost || Number(p.weight) !== pm.masa);
    });
  }

  // ---------- rata 3: punkt wsteczny, edycja, usuwanie, „Tylko odczyt” (funkcje czyste) ----------
  // Bez nowych reguł klinicznych: rodzaj, wartości, dawka i reguła zmiany listy — VildaGhPunkty (sprawdzRodzaj,
  // polaZPodawanej, sprawdzZmiane, sprawdzUsuniecie, usun, podawanaZPunktu); jeden punkt na miesiąc wieku —
  // VildaGhPunktZWiersza.zajetyMiesiac (decyzja 4); program przy edycji i program bieżący — reguły monitora DocPro 1:1.
  // Żadna funkcja nie zmienia list ani punktów wejścia (listy „po” to nowe tablice, punkt zmieniony — kopia).

  function pustePole(x) { return x == null || String(x).trim() === ''; }
  // Liczba z pola okna (punkt wsteczny, edycja) albo z wartości zapisanej w punkcie: tylko zapis dziesiętny z przecinkiem
  // albo kropką („20,1”, „20.1”, „,5”, „-1”, spacje wokół), potem VildaGhPunktZWiersza.liczba. Napis w zapisie, który
  // przyjąłby sam Number („0x14”, „0b11”, „1e1”, „Infinity”), nie jest liczbą (KR-11: napis nieczytelny dla lekarza —
  // odmowa z aria-invalid, nie wartość; VildaGhPunkty czyta parseFloat i „0x14” też odrzuca). Liczba — gdy skończona.
  var ZAPIS_DZIESIETNY = /^[+-]?(\d+([.,]\d*)?|[.,]\d+)$/;
  function liczbaPola(x) {
    if (typeof x === 'number') return isFinite(x) ? x : null;
    var t = x == null ? '' : String(x).trim();
    return t !== '' && ZAPIS_DZIESIETNY.test(t) ? w.VildaGhPunktZWiersza.liczba(t) : null;
  }
  // Wartość zapisana w punkcie jako tekst pola okna: liczba (także napis „8,5” ze starych albo importowanych danych —
  // liczbaPola, nie Number) z przecinkiem; napis, którego liczbaPola nie odczyta, zostaje w polu dosłownie (pomiarZPol
  // i wyborOkna oznaczą go jako niepoprawny, więc zapis zmiany innego pola wymaga jego poprawy zamiast cicho zapisać null);
  // brak — ''.
  function tekstPola(x) {
    if (pustePole(x)) return '';
    var n = liczbaPola(x);
    return n == null ? String(x).trim() : lekKrotko(String(n));
  }
  // Wzrost i masa w polu okna — jak miara (co najmniej jedno miejsce po przecinku) z liczby liczbaPola; napis nieczytelny —
  // dosłownie (jak tekstPola).
  function miaraPola(x) {
    if (pustePole(x)) return '';
    var n = liczbaPola(x);
    return n == null ? String(x).trim() : miara(n);
  }
  function odmowaOkna(kod, komunikat, pola) { return { ok: false, kod: kod, komunikat: komunikat, pola: pola || [] }; }
  function punktyOId(lista, id) {
    var k = String(id);
    return obiekty(lista).filter(function (p) { return String(p.id) === k; });
  }
  function nazwaRodzaju(p) { return w.VildaGhPunktZWiersza.NAZWY_RODZAJOW[p && p.type] || 'punkt'; }
  function dawkaTekstu(p) { var x = w.VildaGhDawka.opisDawkiPunktu(p).dawka; return x && x !== '—' ? x : ''; }

  var POLA_POMIARU_OKNA = ['lata', 'miesiace', 'wzrost', 'masa', 'wiekKostny'];
  // Pomiar z pól okna (punkt wsteczny, edycja). Każde pole przez liczbaPola (zapis dziesiętny, przecinek → kropka,
  // nieskończone → null) ZANIM trafi do VildaGhPunkty — polaZPodawanej i wiekMiesZPol czytają parseFloat, który uciąłby
  // „20,1” do 20 (projekt raty 3, sekcja 5.1). Miesiące ujemne są błędem pola (jak panel wiersza VildaGhPunktZWiersza),
  // choć VildaGhPunkty.normalizujWiek przyjąłby „7” l. „−1” mies. jako 6 l. 11 mies. — znana różnica Karta ≠ DocPro. Do pomiarWiersza idą liczby (puste pole → ''), więc pm.surowe niesie
  // liczby, a przygotujPunkt, zajetyMiesiac, sprawdzRodzaj, polaZPodawanej i Q8 dostają tę samą wartość. Napis niepusty,
  // którego liczba nie przyjmie („1,2,3”, „12 kg”), nie jest cichą wartością ani obcięciem: pm.niepoprawne i kompletny:
  // false (także w polu opcjonalnym — wiek kostny). pm.bledne — pola do aria-invalid: niepoprawne albo wymagane puste lub
  // poza warunkiem pomiarWiersza (wiek > 0, miesiące ≥ 0, wzrost i masa > 0).
  function pomiarZPol(pola) {
    var Z = w.VildaGhPunktZWiersza, x = pola || {}, liczby = {}, niepoprawne = [];
    POLA_POMIARU_OKNA.forEach(function (k) {
      var n = liczbaPola(x[k]);
      if (n == null && !pustePole(x[k])) niepoprawne.push(k);
      liczby[k] = n == null ? '' : n;
    });
    var pm = Z.pomiarWiersza(liczby), bledne = niepoprawne.slice();
    function dodaj(k) { if (bledne.indexOf(k) < 0) bledne.push(k); }
    if (pm.lata == null || pm.lata < 0) dodaj('lata');
    if (pm.miesiace < 0) dodaj('miesiace');
    if (pm.lata != null && pm.lata >= 0 && pm.miesiace >= 0 && !(pm.lata * 12 + pm.miesiace > 0)) dodaj('lata');
    if (pm.wzrost == null || !(pm.wzrost > 0)) dodaj('wzrost');
    if (pm.masa == null || !(pm.masa > 0)) dodaj('masa');
    if (niepoprawne.length) { pm.kompletny = false; pm.wiekMies = null; }
    pm.niepoprawne = niepoprawne;
    pm.bledne = POLA_POMIARU_OKNA.filter(function (k) { return bledne.indexOf(k) >= 0; });
    return pm;
  }
  // Pomiar z pomiarZPol bez zmian; inny (np. surowe napisy z pól) — znormalizowany pomiarZPol.
  function pomiarOkna(pm) {
    return pm && Array.isArray(pm.niepoprawne) && Array.isArray(pm.bledne) ? pm : pomiarZPol(pm && pm.surowe ? pm.surowe : pm);
  }
  // Wybór w oknie: rodzaj, program, preparat, dawka podawana, IGF-1, dni od dawki. Liczby jak pomiarZPol: pusta dawka → null
  // (odmowa „wartosci” w VildaGhPunkty), puste IGF-1 i dni → '' (bez wyniku). niepoprawne — napis niepusty, którego liczba
  // nie przyjmie (np. „3l0” w IGF-1 nie znika po cichu — KR-11).
  function wyborOkna(wybor) {
    var x = wybor || {}, niepoprawne = [];
    function num(k) { var n = liczbaPola(x[k]); if (n == null && !pustePole(x[k])) niepoprawne.push(k); return n; }
    var podawana = num('podawana'), igf1 = num('igf1'), dni = num('dniIgf');
    return { typ: x.typ == null ? '' : String(x.typ), program: pustePole(x.program) ? '' : String(x.program),
      preparat: pustePole(x.preparat) ? '' : String(x.preparat), podawana: podawana, igf1: igf1 == null ? '' : igf1,
      dniIgf: dni == null ? '' : dni, niepoprawne: niepoprawne };
  }

  // Wszystkie pola do aria-invalid jednym kliknięciem (KR-11): pomiar (pm.bledne — napisy nieczytelne, pola wymagane puste
  // albo niedodatnie), rodzaj spoza listy, dawka pusta albo ≤ 0, napisy nieczytelne wyboru (dawka, IGF-1, dni) — w kolejności
  // pól okna. Odmowa: sam rodzaj — TEKSTY.wybierzRodzaj; inaczej VildaGhPunkty.KOMUNIKATY.wartosci z wszystkimi polami.
  var KOLEJNOSC_POL_OKNA = ['lata', 'miesiace', 'wzrost', 'masa', 'wiekKostny', 'typ', 'podawana', 'igf1', 'dniIgf'];
  function odmowaPol(pm, wb) {
    var zle = pm.bledne.concat(wb.niepoprawne);
    if (RODZAJE.indexOf(wb.typ) < 0) zle.push('typ');
    if (!(wb.podawana > 0)) zle.push('podawana');
    var pola = KOLEJNOSC_POL_OKNA.filter(function (k) { return zle.indexOf(k) >= 0; });
    if (!pola.length) return null;
    return pola.length === 1 && pola[0] === 'typ' ? odmowaOkna('rodzaj-pusty', TEKSTY.wybierzRodzaj, pola)
      : odmowaOkna('wartosci', zal().A.KOMUNIKATY.wartosci, pola);
  }

  // Odcisk punktu — ta sama reguła co ghPointKey w vilda_patient_treatment_ui.js: JSON z kluczami najwyższego poziomu
  // posortowanymi. To nie jest odcisk całej treści: JSON.stringify z listą kluczy filtruje nią także obiekty zagnieżdżone
  // (różnica tylko w obcym polu-obiekcie daje ten sam odcisk), a NaN i null dają to samo. Punkty VildaGhPunkty i monitora
  // DocPro są płaskie (KLUCZE: liczby, napisy, null), więc odcisk rozróżnia każdą ich zmianę; obce pola zagnieżdżone nie
  // giną, bo zmiana zawsze powstaje na świeżej liście (edycja: kopia świeżego punktu z nowymi polami, usunięcie: usun na
  // świeżej liście). Zmiana reguły — tylko razem z gospodarzem (różnicowy test z ghPointKey i sameGhList).
  // Edycja i usunięcie zapisują tylko punkt o tym samym odcisku co przy otwarciu okna (wzorzec P-GH-EDYCJA-ODCISK).
  function odciskPunktu(p) {
    if (Object(p) !== p) return JSON.stringify(p === undefined ? null : p);
    return JSON.stringify(p, Object.keys(p).sort());
  }
  // Te same listy — jak sameGhList w vilda_patient_treatment_ui.js: długość, kolejność, String(id) i odcisk każdego wpisu
  // (kanał „poprawka”: lista w sejfie = lista pokazana przy otwarciu okna albo ostatnia lista łańcucha poprawek).
  function rownaLista(a, b) {
    var l = Array.isArray(a) ? a : [], r = Array.isArray(b) ? b : [];
    if (l.length !== r.length) return false;
    for (var i = 0; i < l.length; i += 1) {
      var x = l[i], y = r[i];
      if ((Object(x) === x) !== (Object(y) === y)) return false;
      if (Object(x) === x && String(x.id) !== String(y.id)) return false;
      if (odciskPunktu(x) !== odciskPunktu(y)) return false;
    }
    return true;
  }

  // Rodzaje w oknie punktu wstecznego: VildaGhPunkty.dostepneRodzaje(lista, { wsteczny: true }) — rodzaje możliwe w JAKIMŚ
  // wieku, jak formularz wstecznego punktu DocPro; ostateczna ocena — sprawdzRodzaj z wiekiem z pól przy zapisie (R9:
  // „Rodzaj sprawdzany według wieku punktu”). Kolejność listy jak R9 (Włączenie, Kontynuacja, Zakończenie — RW-8); rodzaj
  // domyślny z API (kurs otwarty z Włączeniem — Kontynuacja; po zamkniętym kursie Zakończenie nieaktywne — KR-5).
  function rodzajeWsteczne(lista) {
    var r = zal().A.dostepneRodzaje(obiekty(lista), { wsteczny: true }), wynik = { kolejnosc: RODZAJE.slice() };
    RODZAJE.forEach(function (t) { wynik[t] = { ok: !!r[t] }; });
    wynik.domyslny = wynik[r.domyslny] && wynik[r.domyslny].ok ? r.domyslny
      : (RODZAJE.filter(function (t) { return wynik[t].ok; })[0] || null);
    if (r.brakModulu) wynik.brakModulu = true;
    return wynik;
  }

  // ---- program: reguły monitora DocPro (gh_therapy_monitor.js), przeniesione 1:1 (test różnicowy z monitorem) ----
  // ghRodzajPunktu: true — Increlex, false — rhGH, null — punkt bez leku i bez programu.
  function rodzajLeku(p) {
    return p ? (p.drug ? /^Increlex/.test(String(p.drug)) : (p.program ? /^IGF/.test(String(p.program)) : null)) : null;
  }
  // ghBiezacy (P-GH-PROGRAM-BIEZACY = Gp_biezacy Karty): rodzaj z ostatniego punktu z lekiem albo programem; lek i program
  // ostatniego punktu, a gdy pusty — ostatni wcześniejszy tego samego rodzaju; brak — ''.
  function biezacy(punkty) {
    var L = (Array.isArray(punkty) ? punkty : []).filter(function (p) { return p && RODZAJE.indexOf(p.type) >= 0; });
    var increlex = false;
    for (var i = L.length - 1; i >= 0; i -= 1) { var r = rodzajLeku(L[i]); if (r !== null) { increlex = r; break; } }
    var ost = L[L.length - 1] || null;
    function zgodny(pole, wzor) {
      for (var j = L.length - 1; j >= 0; j -= 1) { var x = L[j][pole]; if (x && wzor.test(String(x)) === increlex) return String(x); }
      return '';
    }
    return { lek: ost && ost.drug ? String(ost.drug) : zgodny('drug', /^Increlex/),
      program: ost && ost.program ? String(ost.program) : zgodny('program', /^IGF/), increlex: increlex };
  }
  function wiekSurowy(p) { return (p.ageYears || 0) * 12 + (p.ageMonths || 0); }
  // Lista wg wieku, stabilnie (ghPunktyBiezacegoKursu przy jednym kursie).
  function wgWieku(L) {
    return L.map(function (p, i) { return { p: p, i: i, m: wiekSurowy(p) }; })
      .sort(function (a, b) { return a.m - b.m || a.i - b.i; }).map(function (x) { return x.p; });
  }
  // ghKursyMonitora: kursy ghKursy i wiersze tabeli w kolejności kursów; wpis spoza kursów (wiek 0, inny rodzaj) — w miejscu
  // wg wieku, w kursie poprzedniego wiersza (przed pierwszym kursem — kurs 1). Bez modułu kursów — null.
  function kursyMonitora(L) {
    var G = zal().G, kursy;
    if (!G || typeof G.ghKursy !== 'function') return null;
    try { kursy = G.ghKursy(L); } catch (e) { return null; }
    if (!Array.isArray(kursy)) return null;
    var kursPunktu = new Map();
    kursy.forEach(function (k) { k.punkty.forEach(function (p) { kursPunktu.set(p, k); }); });
    var poza = L.map(function (p, j) { return { pk: p, j: j, m: wiekSurowy(p) }; })
      .filter(function (x) { return !kursPunktu.has(x.pk); })
      .sort(function (a, b) { return a.m - b.m || a.j - b.j; });
    var wiersze = [], z = 0, biez = kursy[0] || null;
    kursy.forEach(function (k) {
      k.punkty.forEach(function (p) {
        for (; z < poza.length && poza[z].m < wiekSurowy(p); z += 1) wiersze.push({ p: poza[z].pk, kurs: biez });
        biez = k;
        wiersze.push({ p: p, kurs: k });
      });
    });
    for (; z < poza.length; z += 1) wiersze.push({ p: poza[z].pk, kurs: biez });
    var wgPunktu = new Map();
    wiersze.forEach(function (r) { if (!wgPunktu.has(r.p)) wgPunktu.set(r.p, r); });
    return { kursy: kursy, wiersze: wiersze, wgPunktu: wgPunktu, wiele: kursy.length > 1,
      biezacy: kursy.length ? kursy[kursy.length - 1] : null };
  }
  // ghProgramKursu: program Włączenia kursu, bez niego pierwszego punktu kursu.
  function programKursu(kurs) {
    return kurs ? (kurs.wlaczenie && kurs.wlaczenie.program ? kurs.wlaczenie.program : (kurs.punkty[0] && kurs.punkty[0].program) || null) : null;
  }
  var RANGA_MONITORA = { start: 0, continue: 1, end: 2 };
  function rangaMonitora(p) { return Object.prototype.hasOwnProperty.call(RANGA_MONITORA, p.type) ? RANGA_MONITORA[p.type] : 1; }
  // Dawne wyrażenie pola „Program terapeutyczny” (zapas): pierwsze Włączenie z programem, inaczej program pierwszego
  // wiersza (wiersze kursów; bez modułu kursów — rodzaj, potem wiek); przy kilku kursach — program kursu `kurs`, gdy jest.
  function programDawny(km, L, kurs) {
    var ordered = km ? km.wiersze.map(function (r) { return r.p; })
      : L.slice().sort(function (a, b) { return rangaMonitora(a) - rangaMonitora(b) || wiekSurowy(a) - wiekSurowy(b); });
    var startP = ordered.filter(function (p) { return p.type === 'start'; })[0];
    var program = startP && startP.program ? startP.program : (ordered[0] && ordered[0].program) || '';
    if (km && km.wiele) program = programKursu(kurs) || program;
    return program ? String(program) : '';
  }
  // Program i lek bieżący poza edycją (ghProgramPozaEdycji, ghBiezacy): punkty bieżącego kursu (kilka kursów — ostatni;
  // inaczej cała lista wg wieku); bez programu bieżącego — dawne wyrażenie. Okno punktu wstecznego (KR-18b): DocPro
  // bierze program z pola karty, które pokazuje ten program.
  function programPozaEdycji(lista) {
    var L = obiekty(lista), km = kursyMonitora(L);
    var b = biezacy(km && km.wiele && km.biezacy ? km.biezacy.punkty : wgWieku(L));
    return { program: b.program || programDawny(km, L, km ? km.biezacy : null), lek: b.lek };
  }
  // Program punktu przy edycji — P-GH-PROGRAM-EDYCJA (decyzja właściciela 2026-11-23), ghProgramEdycji 1:1 (KR-4):
  // 1. program edytowanego punktu, gdy jest — także sprzeczny z lekiem (edycja nie poprawia danych po cichu);
  // 2. bez programu — program bieżący kursu z chwili punktu: biezacy() na punktach kursu punktu wg wieku do niego
  //    włącznie (kilka kursów — kurs punktu; jeden kurs albo bez modułu — cała lista wg wieku; punkt spoza kursów — sam
  //    punkt), edytowany punkt z lekiem `preparat` (wybranym w oknie; pusty — lek punktu);
  // 3. bez tego — dawne wyrażenie (przy kilku kursach program Włączenia kursu punktu, bez niego jego pierwszego punktu).
  // Punkt = pierwszy na liście o String(id); nie ma go — program poza edycją (jak monitor). Brak programu — ''.
  function programEdycji(lista, punkt, preparat) {
    var L = obiekty(lista), id = Object(punkt) === punkt ? String(punkt.id) : null;
    var p = id == null ? null : L.filter(function (c) { return String(c.id) === id; })[0];
    if (!p) return programPozaEdycji(L).program;
    if (p.program) return String(p.program);
    var km = kursyMonitora(L);
    var wiersz = km ? km.wiersze.filter(function (r) { return r.p && String(r.p.id) === id; })[0] : null;
    var dotad = programDawny(km, L, wiersz && wiersz.kurs ? wiersz.kurs : (km ? km.biezacy : null));
    var kr = km && km.wiele ? km.wgPunktu.get(p) : null;
    var kurs = kr && kr.kurs ? kr.kurs.punkty : wgWieku(L);
    var i = kurs.indexOf(p);
    var edytowany = Object.assign({}, p, { drug: preparat || p.drug });
    return biezacy((i >= 0 ? kurs.slice(0, i) : []).concat([edytowany])).program || dotad;
  }

  // Wartości domyślne okna punktu wstecznego: rodzaj — rodzajeWsteczne; program i preparat — bieżące kursu jak w DocPro
  // (programPozaEdycji; program spoza danych → pierwszy program danych; lek spoza programu → preparat domyślny programu,
  // inaczej pierwszy); dawka — pusta (decyzja właściciela P-3, DECYZJE.dawkaWstecznegoPusta), także po „Zapisz i dodaj kolejny”.
  function domyslneWstecznego(lista) {
    var z = zal(), L = obiekty(lista), P = z.D && Array.isArray(z.D.programy) ? z.D.programy : [];
    var typ = rodzajeWsteczne(L).domyslny, b = programPozaEdycji(L);
    var prog = P.some(function (x) { return x.kod === b.program; }) ? b.program : (P[0] ? P[0].kod : '');
    var dane = P.filter(function (x) { return x.kod === prog; })[0] || null, leki = z.Z.preparatyProgramu(z.D, prog);
    var preparat = b.lek && leki.indexOf(b.lek) >= 0 ? b.lek
      : (dane && leki.indexOf(dane.preparatDomyslny) >= 0 ? dane.preparatDomyslny : (leki[0] || ''));
    return { typ: typ, program: prog, preparat: preparat,
      podawana: DECYZJE.dawkaWstecznegoPusta ? null : domyslneFormularza(L, typ).podawana };
  }

  // Wartości pól okna edycji z zapisanego punktu (R10): wiek (lata, miesiące z pełnych miesięcy), wzrost i masa (miaraPola —
  // co najmniej jedno miejsce, przecinek), wiek kostny (tekstPola; napis „8,5” z dawnych danych → „8,5”, nie puste), rodzaj, program (programEdycji) i preparat punktu — wartość spoza
  // danych jako dodatkowa opcja „{wartość} (zapisany w punkcie)” (RW-12; bez leku — pierwszy preparat programu, jak lista
  // edycji DocPro); dawka = VildaGhPunkty.podawanaZPunktu(punkt, preparat) — null: pole puste z powodem innySchematEdycji
  // (reguła (d) raty 1); IGF-1 i dni od dawki z punktu; sekcja IGF-1 rozwinięta, gdy punkt ma wynik (RW-11).
  // Pola tekstowe — napisy z przecinkiem; podawana — liczba albo null.
  function domyslneEdycji(punkt, lista) {
    var z = zal(), p = Object(punkt) === punkt ? punkt : {}, L = obiekty(lista);
    var P = z.D && Array.isArray(z.D.programy) ? z.D.programy : [];
    var m = wiekM(p), lek = pustePole(p.drug) ? '' : String(p.drug);
    var program = programEdycji(L, p, lek);
    var wDanych = P.some(function (x) { return x.kod === program; });
    var leki = wDanych ? z.Z.preparatyProgramu(z.D, program) : [];
    var preparat = lek || leki[0] || '';
    var podawana = preparat ? z.A.podawanaZPunktu(p, preparat) : null;
    var igf1 = tekstPola(p.igf1), dni = tekstPola(p.igf1DaysSinceDose);
    return {
      lata: m > 0 ? String(Math.floor(m / 12)) : '', miesiace: m > 0 ? String(m % 12) : '',
      wzrost: miaraPola(p.height), masa: miaraPola(p.weight), wiekKostny: tekstPola(p.boneAge),
      typ: RODZAJE.indexOf(p.type) >= 0 ? p.type : '', program: program, preparat: preparat,
      dodatkowyProgram: program && !wDanych ? { wartosc: program, etykieta: TEKSTY.zapisanyWPunkcie(program) } : null,
      dodatkowyPreparat: preparat && leki.indexOf(preparat) < 0 ? { wartosc: preparat, etykieta: TEKSTY.zapisanyWPunkcie(preparat) } : null,
      podawana: podawana, powodPustej: podawana == null ? TEKSTY.innySchematEdycji : null, igf1: igf1, dniIgf: dni,
      igfRozwiniety: !!(DECYZJE.igfRozwinietyPrzyWyniku && igf1 !== '')
    };
  }
  // Pola okna sprowadzone do porównania: wiek w pełnych miesiącach, liczby, rodzaj, program, preparat, napisy niepoprawne.
  function kluczPol(pm, wb) {
    return JSON.stringify([pm.lata == null ? null : Math.round(pm.lata * 12 + pm.miesiace), pm.wzrost, pm.masa, pm.wiekKostny,
      wb.typ, wb.program, wb.preparat, wb.podawana, wb.igf1 === '' ? null : wb.igf1, wb.dniIgf === '' ? null : wb.dniIgf,
      pm.niepoprawne.concat(wb.niepoprawne)]);
  }
  // RW-13: pola okna = wartości domyślne punktu (lekarz niczego nie zmienił) — bez zapisu (bez dryfu dawki i dni IGF-1).
  function bezZmianPol(p, L, pm, wb) {
    var d = domyslneEdycji(p, L);
    return kluczPol(pm, wb) === kluczPol(pomiarZPol(d), wyborOkna({ typ: d.typ, program: d.program, preparat: d.preparat,
      podawana: d.podawana == null ? '' : d.podawana, igf1: d.igf1, dniIgf: d.dniIgf }));
  }

  // Punkt wsteczny (dodanie: tylko sprawdzRodzaj — decyzja (c) 2026-12-02). Kolejność: uszkodzone wpisy → wszystkie złe
  // pola naraz (odmowaPol: napisy nieczytelne, pomiar niekompletny, rodzaj, dawka; pola do aria-invalid) → zajęty miesiąc
  // wieku (decyzja 4) → program i preparat → VildaGhPunktZWiersza.przygotujPunkt (sprawdzRodzaj z wiekiem z pól → polaZPodawanej('wsteczny') →
  // punkt(noweId())) → lista „po” = lista + punkt (na końcu, jak DocPro). Wynik { ok, punkt, lista } albo odmowa
  // { ok:false, kod, komunikat, pola }.
  function ocenWstecznego(lista, pomiar, wybor) {
    var z = zal(), A = z.A, L = Array.isArray(lista) ? lista : [];
    var n = A.uszkodzone(L).length;
    if (n) return odmowaOkna('uszkodzone', A.komunikatyUszkodzonych(n).tresc + z.Z.TEKSTY.naprawa);
    var pm = pomiarOkna(pomiar), wb = wyborOkna(wybor), zlePola = odmowaPol(pm, wb);
    if (zlePola) return zlePola;
    if (z.Z.zajetyMiesiac(L, pm.wiekMies)) return odmowaOkna('zajety-miesiac', z.Z.TEKSTY.zajetyMiesiac, ['lata', 'miesiace']);
    if (!wb.program || !wb.preparat) return odmowaOkna('program', TEKSTY.programPusty, ['program', 'preparat']);
    var r = z.Z.przygotujPunkt(A, L, pm, wb);
    if (!r.ok) {
      return r.komunikat === A.KOMUNIKATY.wartosci ? odmowaOkna('wartosci', r.komunikat, ['podawana']) : odmowaOkna('rodzaj', r.komunikat, ['typ']);
    }
    return { ok: true, punkt: r.punkt, lista: L.concat([r.punkt]) };
  }

  // Edycja punktu (reguła zmiany 2026-12-02, ALGORITHMS.md P-GH-PUNKTY-ZMIANA; projekt raty 3, sekcja 5.3). Kolejność:
  // uszkodzone → punkt o String(id): brak / powtórzony → odcisk ≠ odcisk z otwarcia okna (T17) → pola bez zmian (RW-13:
  // { ok:true, bezZmian:true }, bez zapisu) → program i preparat → wszystkie złe pola naraz (odmowaPol) → zmiana
  // MIESIĄCA wieku: zajetyMiesiac na liście bez punktu (dawne duble z DocPro nie blokują poprawki wartości) →
  // sprawdzRodzaj(…, { pomin, wiekM }) → polaZPodawanej('karta') → punkt = kopia z nowymi polami (id, pozycja i obce pola
  // zostają) → sprawdzZmiane(lista, lista po). Wynik { ok, punkt, lista, bezZmian } albo odmowa.
  function ocenEdycji(lista, id, odcisk, pomiar, wybor) {
    var z = zal(), A = z.A, L = Array.isArray(lista) ? lista : [];
    var n = A.uszkodzone(L).length;
    if (n) return odmowaOkna('uszkodzone', A.komunikatyUszkodzonych(n).tresc + z.Z.TEKSTY.naprawa);
    var ps = punktyOId(L, id);
    if (!ps.length) return odmowaOkna('brak-punktu', A.KOMUNIKATY.brakPunktu);
    if (ps.length > 1) return odmowaOkna('powtorzone-id', A.KOMUNIKATY.powtorzoneId);
    var p = ps[0];
    if (odciskPunktu(p) !== odcisk) return odmowaOkna('punkt-zmieniony', TEKSTY.punktZmieniony);
    var pm = pomiarOkna(pomiar), wb = wyborOkna(wybor);
    if (bezZmianPol(p, L, pm, wb)) return { ok: true, bezZmian: true, punkt: p, lista: L };
    if (!wb.program || !wb.preparat) return odmowaOkna('program', TEKSTY.programPusty, ['program', 'preparat']);
    var zlePola = odmowaPol(pm, wb);
    if (zlePola) return zlePola;
    if (pm.wiekMies !== wiekM(p) && z.Z.zajetyMiesiac(A.usun(L, id), pm.wiekMies)) {
      return odmowaOkna('zajety-miesiac', z.Z.TEKSTY.zajetyMiesiac, ['lata', 'miesiace']);
    }
    var r = A.sprawdzRodzaj(L, wb.typ, { pomin: String(id), wiekM: pm.wiekMies });
    if (!r.ok) return odmowaOkna(r.kod, r.komunikat, ['typ']);
    var pz = A.polaZPodawanej({ typ: wb.typ, lata: pm.lata, miesiace: pm.miesiace, masa: pm.masa, wzrost: pm.wzrost,
      wiekKostny: pm.wiekKostny == null ? '' : pm.wiekKostny, podawana: wb.podawana, preparat: wb.preparat, program: wb.program,
      igf1: wb.igf1, dniIgf: wb.dniIgf }, 'karta');
    if (!pz.ok) return odmowaOkna(pz.kod, pz.komunikat);
    var nowy = Object.assign({}, p, pz.pola);
    var po = L.map(function (c) { return c === p ? nowy : c; });
    var rz = A.sprawdzZmiane(L, po);
    if (!rz.ok) return odmowaOkna(rz.kod, rz.komunikat);
    return { ok: true, punkt: nowy, lista: po, bezZmian: odciskPunktu(nowy) === odcisk };
  }

  // Odmowy usunięcia zaczynają się od „Nie usunięto:” (decyzja właściciela P-7; teksty VildaGhPunkty.sprawdzUsuniecie
  // mają ten przedrostek same) — także odmowy modelu, które przy zapisie zaczynają się od „Nie zapisano:”.
  var PRZEDROSTEK_ZAPISU = 'Nie zapisano:', PRZEDROSTEK_USUNIECIA = 'Nie usunięto:';
  function naUsuniecie(tekst) {
    return tekst.indexOf(PRZEDROSTEK_ZAPISU) === 0 ? PRZEDROSTEK_USUNIECIA + tekst.slice(PRZEDROSTEK_ZAPISU.length) : tekst;
  }
  // Odmowa usunięcia punktu kursu zamkniętego przed późniejszym kursem (P-8): VildaGhPunkty dopisuje zdanie
  // KOMUNIKATY.kursZamknietyUsuniecie; DECYZJE.wariantKursuZamknietego = false zdejmuje je (tekst sprzed decyzji).
  function wariantUsuniecia(tekst) {
    var zdanie = ' ' + zal().A.KOMUNIKATY.kursZamknietyUsuniecie;
    if (DECYZJE.wariantKursuZamknietego || typeof tekst !== 'string' || tekst.slice(-zdanie.length) !== zdanie) return tekst;
    return tekst.slice(0, -zdanie.length);
  }
  // Usunięcie punktu (projekt raty 3, sekcja 5.4): uszkodzone → odcisk (gdy punkt jest jeden) → sprawdzUsuniecie (brak,
  // powtórzone id, reguła zmiany; teksty P-7, P-8) → lista „po” = usun(lista, id). opcje.kanal 'wizyta': usunięcie, po
  // którym lista byłaby pusta — odmowa ostatniWWizycie (sonda K0, C3: w otwartej wizycie nie utrwala się; do decyzji).
  // Wynik { ok, punkt (usunięty), lista } albo odmowa.
  function ocenUsuniecia(lista, id, odcisk, opcje) {
    var z = zal(), A = z.A, L = Array.isArray(lista) ? lista : [], o = opcje || {};
    var n = A.uszkodzone(L).length;
    if (n) return odmowaOkna('uszkodzone', naUsuniecie(A.komunikatyUszkodzonych(n).tresc + z.Z.TEKSTY.naprawa));
    var ps = punktyOId(L, id);
    if (ps.length === 1 && odciskPunktu(ps[0]) !== odcisk) return odmowaOkna('punkt-zmieniony', naUsuniecie(TEKSTY.punktZmieniony));
    var r = A.sprawdzUsuniecie(L, id);
    if (!r.ok) return odmowaOkna(r.kod, wariantUsuniecia(r.komunikat));
    var po = A.usun(L, id);
    if (o.kanal === 'wizyta' && !DECYZJE.usuwanieOstatniegoWWizycie && !obiekty(po).length) {
      return odmowaOkna('ostatni-w-wizycie', TEKSTY.ostatniWWizycie);
    }
    return { ok: true, punkt: ps[0], lista: po };
  }

  // Wiersz sejfu i jego payload.visit należą do pacjenta pid — ta sama reguła co belongs w
  // vilda_home_visit_comparison_model.js (moduł jej nie wystawia). Każdy wiersz czytany przez blok przechodzi przez nią.
  function wierszPacjenta(row, pid) {
    var v = row && row.payload ? row.payload.visit : null;
    return !!pid && !!row && row.patientId === pid && !!row.visitId && !!row.snapshotId && !!v && v.patientId === pid
      && v.visitId === row.visitId;
  }
  function kopiaDanych(x) { return typeof structuredClone === 'function' ? structuredClone(x) : JSON.parse(JSON.stringify(x)); }
  // C4 (sonda K0, pytanie 10 do właściciela): jedno miejsce na sprzątanie luster pomiaru punktu (intake.history,
  // growthBasic.data.measurements) po edycji albo usunięciu punktu. Do decyzji — dziś ładunek bez zmian.
  function lustraPomiaru(payload) { return payload; }
  // Ładunek poprawki najnowszej wizyty („Tylko odczyt”, kanał „poprawka”): wiersz sejfu pacjenta pid (wierszPacjenta;
  // inaczej { ok:false, kod:'obcy' }), kopia jego payload, w której zmienia się WYŁĄCZNIE ghTherapyPoints (kopia listy „po”;
  // uszkodzone wpisy albo nie-tablica — kod 'lista'); payload.visit i reszta nietknięte. opcje — dla sprzątania luster (C4).
  function zbudujPoprawke(row, pid, listaPo, opcje) {
    if (!wierszPacjenta(row, pid)) return { ok: false, kod: 'obcy' };
    if (!Array.isArray(listaPo) || zal().A.uszkodzone(listaPo).length) return { ok: false, kod: 'lista' };
    var payload;
    try { payload = kopiaDanych(row.payload); payload.ghTherapyPoints = kopiaDanych(listaPo); }
    catch (e) { return { ok: false, kod: 'kopia' }; }
    return { ok: true, payload: lustraPomiaru(payload, opcje || {}) };
  }

  var DZIEN = /^(\d{4})-(\d\d)-(\d\d)$/;
  // Dzień kalendarzowy 'RRRR-MM-DD' (jak day w vilda_home_visit_comparison_model.js: północ UTC tego dnia istnieje
  // i wraca w tym samym zapisie — odrzuca np. 2026-02-30); bez przeliczania strefy, napis zostaje bez zmian.
  function dzien(x) {
    if (typeof x !== 'string' || !DZIEN.test(x)) return null;
    var polnoc = x + 'T00:00:00.000Z', t = Date.parse(polnoc);
    return isFinite(t) && new Date(t).toISOString() === polnoc ? x : null;
  }
  function dataTekstu(iso) { var m = DZIEN.exec(iso); return m[3] + '.' + m[2] + '.' + m[1]; }
  // Data pomiaru wizyty w wierszu historii — jak vilda_home_visit_comparison_model.js (measurementDate, clinicalDate): data
  // pomiaru (payload.user.measuredAtISO), a bez niej data wizyty tylko wtedy, gdy jest potwierdzona (origin 'explicit')
  // albo wzięta z zapisanej daty pomiaru (dateSource 'measuredAt'). Wizyta odtworzona z dawnych zapisów z datą zapisu
  // danych (dateSource 'savedAt', 'timestamp') — bez daty: to dzień zapisu, nie pomiaru (historia wizyt pisze wtedy
  // „Faktyczna data wizyty nie jest potwierdzona”).
  function dataPomiaruWizyty(row) {
    var u = row.payload.user || {};
    return dzien(u.measuredAtISO) || (row.origin === 'explicit' || row.dateSource === 'measuredAt' ? dzien(row.clinicalDateISO) : null);
  }
  // Wiek kostny pomiaru wizyty w historii — wyłącznie z kontekstu badania (boneAgeContext) z miesiąca wieku pomiaru (P-2,
  // P-WIEK-KOSTNY-WIZYTA). Wizyta w dawnym formacie (bez kontekstu): advanced.boneAgeYears mogło przejść z badania
  // wcześniejszej wizyty, więc bez wieku kostnego (pole opcjonalne zostaje puste). Inaczej niż pomiarZSnapshotu otwartej
  // wizyty (VildaBoneAge.currentYearsFor z zapasem dawnego formatu, jak monitor DocPro).
  function wiekKostnyWizyty(advanced, wiek) {
    var B = w.VildaBoneAge, a = Object(advanced) === advanced ? advanced : null;
    var ctx = a ? (a.boneAgeContext || (Object(a.data) === a.data ? a.data.boneAgeContext : null)) : null;
    if (!ctx || !(wiek > 0) || !B || typeof B.currentYearsFor !== 'function') return null;
    try {
      var bk = B.currentYearsFor({ boneAgeContext: ctx }, wiek);
      return typeof bk === 'number' && isFinite(bk) ? bk : null;
    } catch (e) { return null; }
  }
  // „Wybierz z historii pomiarów” (decyzje właściciela P-1, P-2): pomiary do wyboru w oknie punktu wstecznego, tylko
  // z ZAPISANYCH wierszy sejfu pacjenta pid (każdy wiersz: wierszPacjenta; obcy, w koszu i sama tożsamość — pomijane):
  // pomiar każdej wizyty (payload.user: wiek, wzrost, masa; data — dataPomiaruWizyty; wiek kostny — wiekKostnyWizyty, tylko
  // badanie z miesiąca pomiaru) i wiersze karty zaawansowanej NAJNOWSZEJ wizyty (advanced.data.measurements, bez wierszy
  // punktów GH: ghSync prawdziwe — jak normalizatory aplikacji, !!ghSync — albo ghId; wiek kostny z tego wiersza). Lustra punktów (intake.history, growthBasic) nie są
  // źródłem. Wiersz bez wieku > 0, wzrostu albo masy > 0 — pominięty. Powtórzenia (ten sam miesiąc wieku, wzrost i masa)
  // — jeden wiersz (data i wiek kostny pierwszego, który je ma). Miesiąc z punktem leczenia na liście (opcje.pomin —
  // String(id) punktu pominiętego) — wiersz nieaktywny z Z.TEKSTY.zajetyMiesiac. Najnowsze (wiek) na górze. Wiersz:
  // { zrodlo, visitId, dataISO, wiekMies, wzrost, masa, wiekKostny, zajety, powod, tekst „DD.MM.RRRR · L l. M mies. ·
  // wzrost cm · masa kg”, pola (napisy do pól okna) }.
  function wierszeHistorii(wizyty, pid, lista, opcje) {
    var z = zal(), Z = z.Z, o = opcje || {}, wlasne = [], byly = Object.create(null);
    (Array.isArray(wizyty) ? wizyty : []).forEach(function (row) {
      if (!wierszPacjenta(row, pid) || row.deletedAtISO || row.payload._visitTrashGroup
        || row.payload._visitPatientIdentityOnly === true || byly['#' + row.visitId]) return;
      byly['#' + row.visitId] = true;
      wlasne.push(row);
    });
    var M = w.VildaHomeVisitComparisonModel, najnowsza;
    try { najnowsza = M && typeof M.latest === 'function' ? M.latest(pid, wlasne) : wlasne[0] || null; }
    catch (e) { najnowsza = wlasne[0] || null; }
    var kandydaci = [], mapa = Object.create(null);
    function dodaj(k) {
      if (!(k.wiekMies > 0) || !(k.wzrost > 0) || !(k.masa > 0)) return;
      var klucz = k.wiekMies + '|' + k.wzrost + '|' + k.masa, byl = mapa[klucz];
      if (byl) {
        if (byl.dataISO == null && k.dataISO) byl.dataISO = k.dataISO;
        if (byl.wiekKostny == null && k.wiekKostny != null) byl.wiekKostny = k.wiekKostny;
        return;
      }
      k.kolejnosc = kandydaci.length; mapa[klucz] = k; kandydaci.push(k);
    }
    wlasne.forEach(function (row) {
      var u = row.payload.user || {}, lata = Z.liczba(u.age), mies = Z.liczba(u.ageMonths);
      var wiek = lata == null ? null : Math.round(lata * 12 + (mies == null ? 0 : mies));
      dodaj({ zrodlo: 'wizyta', visitId: row.visitId, dataISO: dataPomiaruWizyty(row), wiekMies: wiek,
        wzrost: Z.liczba(u.height), masa: Z.liczba(u.weight), wiekKostny: wiekKostnyWizyty(row.payload.advanced, wiek) });
    });
    var a = najnowsza && najnowsza.payload.advanced, dane = a && a.data;
    var wiersze = dane && Array.isArray(dane.measurements) ? dane.measurements : (Array.isArray(dane) ? dane : []);
    wiersze.forEach(function (r) {
      if (Object(r) !== r || r.ghSync || !pustePole(r.ghId)) return;
      var am = Z.liczba(r.ageMonths), ay = Z.liczba(r.ageYears), bk = Z.liczba(r.boneAgeYears);
      dodaj({ zrodlo: 'karta', visitId: najnowsza.visitId, dataISO: dzien(r.dateISO),
        wiekMies: am != null ? Math.round(am) : (ay != null ? Math.round(ay * 12) : null), wzrost: Z.liczba(r.height),
        masa: Z.liczba(r.weight), wiekKostny: bk != null && bk > 0 ? bk : null });
    });
    var zajete = obiekty(lista);
    if (Object.prototype.hasOwnProperty.call(o, 'pomin')) zajete = zajete.filter(function (p) { return String(p.id) !== String(o.pomin); });
    return kandydaci.slice().sort(function (x, y) {
      return y.wiekMies - x.wiekMies || (y.dataISO || '').localeCompare(x.dataISO || '') || x.kolejnosc - y.kolejnosc;
    }).map(function (k) {
      var zajety = Z.zajetyMiesiac(zajete, k.wiekMies);
      var pola = { lata: String(Math.floor(k.wiekMies / 12)), miesiace: String(k.wiekMies % 12), wzrost: miara(k.wzrost),
        masa: miara(k.masa), wiekKostny: tekstPola(k.wiekKostny) };
      var tekst = [k.dataISO ? dataTekstu(k.dataISO) : null, wiekTekstM(k.wiekMies), pola.wzrost + ' cm', pola.masa + ' kg']
        .filter(function (x) { return x != null; }).join(' · ');
      return { zrodlo: k.zrodlo, visitId: k.visitId, dataISO: k.dataISO, wiekMies: k.wiekMies, wzrost: k.wzrost, masa: k.masa,
        wiekKostny: k.wiekKostny, zajety: zajety, powod: zajety ? Z.TEKSTY.zajetyMiesiac : null, tekst: tekst, pola: pola };
    });
  }

  // Komunikat w bloku po zmianie listy (decyzja 5): zmiany [{ rodzaj: 'dodano'|'zmieniono'|'usunieto', punkt }] w kolejności.
  // Jedno dodanie — tekst raty 2 (komunikatPoZapisie); edycja — zapisanoZmiany; usunięcie — usunieto; kilka dodań
  // („Zapisz i dodaj kolejny”) — zapisanoKilka z ostatnim punktem; inna mieszanka — tekst ostatniej zmiany. Zakończenie:
  // nowa wizyta (tryb 'new') — „Wskaźniki przeliczą się po zakończeniu wizyty.”, edycja wizyty i „Tylko odczyt” ('browse',
  // po przeładowaniu wizyty) — „Wskaźniki przeliczone.”. ok = false: w otwartej wizycie — błąd zapisu wizyty według rodzaju
  // jedynej zmiany, po kilku zmianach — bladWizytyKilka (KR-10; tekst roboczy); w „Tylko odczyt” — poprawka zapisana,
  // widok nieodświeżony. Bez zmian — null.
  function komunikatPoZmianie(zmiany, tryb, ok) {
    var lista = (Array.isArray(zmiany) ? zmiany : []).filter(function (x) { return x && Object(x.punkt) === x.punkt; });
    var ost = lista[lista.length - 1];
    if (!ost) return null;
    if (!ok) {
      if (tryb === 'browse') return { stan: 'blad', tekst: TEKSTY.poprawkaBezOdswiezenia };
      if (lista.length > 1) return { stan: 'blad', tekst: TEKSTY.bladWizytyKilka };
      return { stan: 'blad', tekst: ost.rodzaj === 'zmieniono' ? TEKSTY.bladWizytyZmiana
        : (ost.rodzaj === 'usunieto' ? TEKSTY.bladWizytyUsuniecie : TEKSTY.bladWizyty) };
    }
    var p = ost.punkt, sufiks = tryb === 'new' ? TEKSTY.przelicza : TEKSTY.przeliczone;
    if (lista.length > 1 && lista.every(function (x) { return x.rodzaj === 'dodano'; })) {
      return { stan: 'ok', tekst: TEKSTY.zapisanoKilka(lista.length, nazwaRodzaju(p), wiekPunktu(p)) + sufiks };
    }
    if (ost.rodzaj === 'zmieniono') return { stan: 'ok', tekst: TEKSTY.zapisanoZmiany(nazwaRodzaju(p), wiekPunktu(p), dawkaTekstu(p)) + sufiks };
    if (ost.rodzaj === 'usunieto') return { stan: 'ok', tekst: TEKSTY.usunieto(nazwaRodzaju(p), wiekPunktu(p)) + sufiks };
    return komunikatPoZapisie(p, tryb, true);
  }

  // Potwierdzenie usunięcia (R11): nazwa i wiek ZAPISANEGO punktu; w nowej wizycie (decyzja P-5) — „…przeliczą się
  // po zakończeniu wizyty.”, poza nią R11 dosłownie.
  function tekstPotwierdzenia(punkt, tryb) {
    return TEKSTY.potwierdzUsun(nazwaRodzaju(punkt), wiekPunktu(punkt))
      + (tryb === 'new' && DECYZJE.potwierdzenieNowejWizyty ? TEKSTY.przeliczaPoZakonczeniu : TEKSTY.zostanaPrzeliczone);
  }
  // Podtytuł, notka stopki i status po zapisie okna punktu wstecznego: otwarta wizyta (nowa, edycja) — decyzja P-4;
  // „Tylko odczyt” — R9 dosłownie.
  function tekstyWstecznego(otwarta) {
    var wizyta = !!otwarta && DECYZJE.notkaOtwartejWizyty;
    return { podtytul: wizyta ? TEKSTY.podtytulWstecznyWizyta : TEKSTY.podtytulWstecznyOdczyt,
      notka: wizyta ? TEKSTY.notkaWizyta : TEKSTY.notkaOdczyt, status: wizyta ? TEKSTY.statusWizyta : TEKSTY.statusOdczyt };
  }

  // ---------- stan modułu ----------

  var bloki = new Set();
  var pokazWszystkie = new Map(); // pacjent → true
  // Komunikaty statusu bloku: { tekst, dostarczono, dostarczonoO, ponowione, od, utworzono, przewijaj, odRazu }. „dostarczono”
  // = tekst dotarł do czytnika — fokusem na statusie z tym tekstem albo wpisem do regionu status (alert), który czytnik słyszy
  // (slyszalny); „dostarczonoO” = kiedy. Kolejne przebudowy pokazują tekst bez ponownego ogłoszenia; wyjątek — komunikat
  // urwany zaraz po dostarczeniu (urwany, „ponowione”: najwyżej raz). „od” = początek działania (klik „Zapisz punkt”),
  // „utworzono” = powstanie komunikatu, „przewijaj” = komunikat zapisu (wolno przewinąć do niego, dopóki użytkownik po „od”
  // nic nie zrobił), „odRazu” = bez czekania na koniec przebudów (postęp zapisu: odpowiedź na kliknięcie).
  var wyniki = new Map(); // 'pacjent|wizyta' → { K, stan, tekst, dostarczono, od, utworzono, przewijaj } (wynik zapisu wizyty)
  var uwagi = new Map(); // pacjent → komunikat (formularz zamknięty przez zmianę wizyty)
  var przebudowy = new Map(); // pacjent → czas ostatniej przebudowy bloku (gospodarz, przebudowa z fokusem, zapis wizyty)
  var ostatnieDzialanie = 0; // czas ostatniego klawisza, wskazania, kółka albo przesunięcia palcem użytkownika
  var najnowsze = new Map(); // klucz wersji → { stan: 'czeka'|'ok'|'blad', wartosc }
  var aktorzy = new Map(); // 'pacjent|wizyta' → aktor zapisu wizyty (z komunikatem „Zapisywanie wizyty…”)
  var okno = null; // jedyne otwarte okno
  // Fokus w bloku przeżywa przebudowę Karty i chwilową nieaktywność przycisku: { pid, akcja (data-treatment-action albo
  // null — status lub nagłówek bloku), do (czas) }. Znika po 20 s, gdy fokus wróci na przycisk, gdy gospodarz sam przywróci
  // fokus w nowym bloku, i przy działaniu użytkownika poza blokiem i oknem (focusin, pointerdown, keydown, wheel, touchmove)
  // albo poza dokumentem (blur okna: fokus w powłoce app.html albo innej ramce; nie gdy całe okno przeglądarki jest w tle).
  var pamiecFokusu = null;
  var PAMIEC_FOKUSU_MS = 20000;
  var serial = 0;
  var obserwowaneSejfy = new WeakSet();

  function pacjentKarty() {
    try { return w.sessionStorage.getItem('vildaCurrentPatientId'); } catch (e) { return null; }
  }
  function kluczWizyty(pid, visitId) { return String(pid) + '|' + String(visitId); }
  function stanWizyty(pid) {
    try { return w.VildaHomeEncounter.state(pid); } catch (e) { return { mode: 'browse', visitId: null, busy: true }; }
  }
  // Fokus w tym dokumencie. W powłoce app.html fokus bywa poza ramką (nagłówek, menu, wyszukiwarka) — wtedy activeElement
  // ramki to <body> albo ostatni element ramki, ale fokus należy do użytkownika w powłoce: blok go nie zabiera. Inaczej,
  // gdy całe okno przeglądarki jest w tle (inne okno na wierzchu, strona zostaje widoczna), a fokus był w tym dokumencie
  // (oknoWTle; dokument szczytowy też bez fokusu): blok zachowuje się jak przy fokusie w dokumencie — fokus ustawiony
  // w tle przeglądarka oddaje po powrocie do okna.
  var oknoWTle = false;
  function szczytMaFokus() {
    try { var t = w.top.document; return typeof t.hasFocus !== 'function' || t.hasFocus(); } catch (e) { return true; }
  }
  function maFokus() {
    try { if (typeof d.hasFocus !== 'function' || d.hasFocus()) return true; } catch (e) { return true; }
    return oknoWTle && !szczytMaFokus();
  }
  function nigdzie() {
    var a = d.activeElement;
    return maFokus() && (!a || a === d.body || a === d.documentElement || !a.isConnected);
  }
  function zapamietajFokus(pid, akcja) {
    pamiecFokusu = { pid: pid, akcja: akcja || (pamiecFokusu && pamiecFokusu.pid === pid ? pamiecFokusu.akcja : null),
      do: Date.now() + PAMIEC_FOKUSU_MS };
  }
  function fokusDla(pid) {
    if (!pamiecFokusu || pamiecFokusu.pid !== pid || Date.now() > pamiecFokusu.do) return null;
    return pamiecFokusu;
  }
  function telefon() {
    try { return !!(w.matchMedia && w.matchMedia(TELEFON).matches); } catch (e) { return false; }
  }
  // Element w widoku (najbliższa krawędź; marginesy przewijania w CSS omijają pasek, dolne menu i dymek zapisu powłoki).
  // Silnik bez wartości 'instant' odrzuca słownik (TypeError) — wtedy wariant domyślny.
  function widoczny(x) {
    try { x.scrollIntoView({ block: 'nearest', behavior: 'instant' }); }
    catch (e) { try { x.scrollIntoView({ block: 'nearest' }); } catch (e2) { /* element zniknął */ } }
  }
  // Przebudowa bloku pacjenta (nowy blok, zniszczenie, przebudowa z fokusem w bloku, zapis wizyty, po którym gospodarz
  // przebudowuje Kartę): fokus albo ogłoszenie tuż po niej przerwałaby kolejna przebudowa z tej samej serii.
  function przebudowano(pid) { przebudowy.set(pid, Date.now()); }
  function spokojDo(pid) { var t = przebudowy.get(pid); return t ? t + SPOKOJ_MS : 0; }
  function dzialalPo(t) { return ostatnieDzialanie > t; }
  // Przewinięcie do komunikatu zapisu — tylko gdy użytkownik od kliknięcia „Zapisz punkt” niczego nie zrobił (nie przewinął,
  // nie kliknął, nie nacisnął klawisza): jego własne przewinięcie wygrywa.
  function mozePrzewinac(k) { return !!(k && k.przewijaj && !dzialalPo(k.od)); }
  function dostarczony(k) { k.dostarczono = true; k.dostarczonoO = Date.now(); }
  // Przebudowa z fokusem w bloku (gospodarz przebudowuje Kartę albo blok zmienia treść) przenosi fokus do nowego bloku,
  // a czytnik urywa wtedy komunikat dostarczony przed chwilą — na wolniejszym urządzeniu przerwy w serii przebudów po zapisie
  // wizyty bywają dłuższe niż SPOKOJ_MS. Taki komunikat dociera jeszcze raz, po kolejnym okresie spokoju; najwyżej raz,
  // nie „Zapisywanie wizyty…” i nie po działaniu użytkownika (sam przeszedł dalej).
  function urwany(k) {
    if (!k || k.odRazu || !k.dostarczono || k.ponowione || Date.now() - k.dostarczonoO > URWANIE_MS || dzialalPo(k.dostarczonoO)) return false;
    k.dostarczono = false; k.ponowione = true; k.utworzono = Date.now();
    return true;
  }
  // Działanie użytkownika po urwaniu (urwany ustawia „utworzono” na chwilę urwania) kończy ponowienie bez ogłoszenia:
  // użytkownik sam przeszedł dalej. Tekst zostaje w statusie.
  function ponowienieZbedne(k) {
    if (!k || !k.ponowione || k.dostarczono || !dzialalPo(k.utworzono)) return false;
    dostarczony(k);
    return true;
  }
  function komunikatNowy(tekst, od, przewijaj) {
    var teraz = Date.now();
    return { tekst: tekst, dostarczono: false, od: od == null ? teraz : od, utworzono: teraz, przewijaj: !!przewijaj };
  }
  function nastepnaKlatka(f) { return (w.requestAnimationFrame || function (g) { return w.setTimeout(g, 16); })(f); }

  // ---------- elementy DOM ----------

  function el(tag, klasa, tekst) {
    var e = d.createElement(tag);
    if (klasa) e.className = klasa;
    if (tekst != null) e.textContent = String(tekst);
    return e;
  }
  var IKONY = { ok: ['m5 12 5 5 9-10'], info: ['M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z', 'M12 16v-4', 'M12 8h.01'],
    x: ['M18 6 6 18', 'M6 6l12 12'] };
  function ikona(nazwa) {
    var ns = 'http://www.w3.org/2000/svg', s = d.createElementNS(ns, 'svg');
    [['aria-hidden', 'true'], ['focusable', 'false'], ['width', 20], ['height', 20], ['viewBox', '0 0 24 24'], ['fill', 'none'],
      ['stroke', 'currentColor'], ['stroke-width', '1.8'], ['stroke-linecap', 'round'], ['stroke-linejoin', 'round']]
      .forEach(function (a) { s.setAttribute(a[0], String(a[1])); });
    IKONY[nazwa].forEach(function (p) { var l = d.createElementNS(ns, 'path'); l.setAttribute('d', p); s.appendChild(l); });
    return s;
  }
  function przycisk(klasa, tekst, akcja, krotki) {
    var b = el('button', klasa);
    b.type = 'button';
    if (akcja) b.dataset.treatmentAction = akcja;
    if (krotki) { b.append(el('span', 'vpt-ghp-long', tekst), el('span', 'vpt-ghp-short', krotki)); b.setAttribute('aria-label', tekst); }
    else b.textContent = tekst;
    return b;
  }
  function wpiszStatus(status, tekst, blad) {
    status.replaceChildren(ikona(blad ? 'info' : 'ok'), el('span', '', tekst));
  }
  // Fokus zapasowy bloku (przycisk nieaktywny albo fokus był na statusie lub nagłówku): status z komunikatem, który jeszcze
  // nie dotarł do czytnika i już nie czeka (c.odroczony); inaczej krótki, neutralny nagłówek bloku — ten sam tekst nie jest
  // czytany drugi raz (WCAG 2.4.3, 4.1.3). Wynik zapisu wizyty przy pierwszym pokazaniu przewija się do widoku, jeśli
  // użytkownik od „Zapisz punkt” niczego nie zrobił.
  function fokusZapasowy(c) {
    var k = c.komunikat, s = c.status;
    var x = s && s.isConnected && k && !k.dostarczono && !c.odroczony && s.textContent ? s
      : (c.root ? c.root.querySelector('[data-gh-points-focus]') : null);
    if (!x || !x.isConnected) return false;
    x.focus({ preventScroll: true });
    if (d.activeElement !== x) return false;
    if (x === s) { dostarczony(k); if (k.K && mozePrzewinac(k)) widoczny(s); }
    return true;
  }
  // Okno modalne Karty nad blokiem (inne niż status): blok jest pod nim bezwładny i poza drzewem dostępności — fokus na
  // status się nie uda, a wpisu do regionu czytnik nie usłyszy. Silnik bez :modal — jak bez okna.
  function modalNad(s) {
    var m;
    try { m = d.querySelector('dialog:modal'); } catch (e) { m = null; }
    return m && !m.contains(s) ? m : null;
  }
  // Regionów okna przeglądarki bez fokusu (inne okno na wierzchu) czytnik nie ogłasza — wpis nie jest dostarczeniem.
  function slyszalny(s) { return s.isConnected && s.getClientRects().length > 0 && !modalNad(s) && szczytMaFokus(); }
  function rozlaczWidok(c) {
    if (!c.widok) return;
    try { c.widok.disconnect(); } catch (e) { /* obserwator już odłączony */ }
    c.widok = null;
  }
  // Komunikat przez region statusu (rola status albo alert); fokus się nie rusza. Pusty region, tekst w następnej klatce —
  // czytnik ogłasza zmianę. Status, którego czytnik nie usłyszy (ukryta zakładka Karty, Karta jeszcze poza dokumentem,
  // okno modalne nad blokiem, okno przeglądarki w tle): tekst stoi, a wpis powtarza się, gdy status się pokaże
  // (czekajNaWidok).
  function oglos(c, s, k, blad) {
    rozlaczWidok(c);
    if (ponowienieZbedne(k)) return;
    s.replaceChildren();
    nastepnaKlatka(function () {
      if (c.zniszczony || c.status !== s || k.dostarczono) return;
      wpiszStatus(s, k.tekst, blad);
      if (slyszalny(s)) dostarczony(k); else czekajNaWidok(c, s, k, blad);
    });
  }
  // Czekanie na status słyszalny: pierwszy niezerowy rozmiar (ResizeObserver; także wstawienie Karty do dokumentu) — wtedy
  // oglos od nowa; albo zamknięcie okna modalnego ('close'). Po zamknięciu okna gospodarz oddaje fokus i przerysowuje Kartę,
  // więc to liczy się jak przebudowa: komunikat dociera zwykłą drogą po okresie spokoju (rysuj). Widoczny status w oknie
  // przeglądarki w tle — oglos od nowa po powrocie fokusu do okna (zdarzenie 'focus' tej ramki albo dokumentu
  // szczytowego). Rozłącza je przebudowa i zniszczenie bloku.
  function czekajNaWidok(c, s, k, blad) {
    rozlaczWidok(c);
    var m = s.isConnected ? modalNad(s) : null, tlo = !m && s.isConnected && s.getClientRects().length > 0 && !szczytMaFokus();
    var sledz = null;
    function sprawdz() {
      if (c.widok !== sledz) return;
      if (c.zniszczony || c.status !== s || k.dostarczono) { rozlaczWidok(c); return; }
      if (m) { rozlaczWidok(c); k.utworzono = Date.now(); przebudowano(c.ctx.patientId); rysuj(c); }
      else if (tlo ? szczytMaFokus() : s.getClientRects().length) oglos(c, s, k, blad);
    }
    if (m || tlo) {
      var koniec = new w.AbortController();
      if (m) m.addEventListener('close', sprawdz, { signal: koniec.signal });
      else [w, w.top].forEach(function (x) {
        try { x.addEventListener('focus', sprawdz, { capture: true, signal: koniec.signal }); } catch (e) { /* inne źródło */ }
      });
      sledz = { disconnect: function () { koniec.abort(); } };
    } else if (typeof w.ResizeObserver === 'function') {
      sledz = new w.ResizeObserver(sprawdz);
      sledz.observe(s);
    }
    c.widok = sledz;
  }

  // ---------- blok ----------

  function zbierz(c) {
    var ctx = c.ctx, pid = ctx.patientId;
    var eff = ctx.points() || { lista: [], zrodlo: 'pokazana', niespojna: false };
    var st = stanWizyty(pid);
    var b;
    try { b = ctx.captureVisitBinding(pid) || null; } catch (e) { b = { blocked: true }; }
    // Lista robocza bez wspólnego punktu z wersją pokazaną (gospodarz: niespojna 'bez-wspolnego') — własny powód, bo
    // ponowne otwarcie formularza tego nie zmienia; inne niezgodności — „Otwórz formularz ponownie.”.
    if (b && !b.blocked && (eff.zrodlo !== 'wizyta' || !b.visitContext)) {
      b = { blocked: true, message: eff.niespojna === 'bez-wspolnego' ? TEKSTY.innaLista : TEKSTY.zablokowana };
    }
    var we = { gotowe: gotoweModuly(), lista: eff.lista || [], zrodlo: eff.zrodlo, niespojna: eff.niespojna || false,
      prezentacja: ctx.presentation, wiazanie: b, tryb: st.mode, snapshotId: st.snapshotId, stanWizyty: st,
      zapisywanie: !!(st.visitId && aktorzy.has(kluczWizyty(pid, st.visitId))), zajeta: !!st.busy, pomiar: null, najnowsza: undefined,
      akcje: null, pokazanaNajnowsza: false };
    if (!we.gotowe) return we;
    if (b && !b.blocked) {
      we.pomiar = pomiarWizyty(b.visitContext.visitId);
      if (st.mode === 'edit') we.najnowsza = najnowsza(c, st);
    } else if (!b && ctx.presentation === 'gabinet') {
      try { we.akcje = w.VildaHomeGabinet && typeof w.VildaHomeGabinet.visitActions === 'function' ? w.VildaHomeGabinet.visitActions(pid) : null; }
      catch (e) { we.akcje = null; }
      if (we.akcje && we.akcje.edit && we.akcje.edit.enabled && st.mode === 'browse' && st.snapshotId) {
        var n = najnowsza(c, st);
        we.pokazanaNajnowsza = n !== undefined && n !== 'blad' && n === st.snapshotId;
      }
    }
    return we;
  }

  // Pomiar otwartej wizyty — tylko gdy formularz jest gotowy i należy do tej wizyty; inaczej { gotowy: false }.
  function pomiarWizyty(visitId) {
    try {
      var X = w.VildaDataImportExport;
      if (!X || typeof X.getSaveReadiness !== 'function' || !X.getSaveReadiness().ready || w.__vildaPersistRestoring) return { gotowy: false };
      if (w.VildaDobAge && typeof w.VildaDobAge.restorePending === 'function' && w.VildaDobAge.restorePending()) return { gotowy: false };
      var snap = X.captureCurrentUserDataReadOnly();
      if (!snap || !snap.visit || snap.visit.visitId !== visitId) return { gotowy: false };
      return pomiarZSnapshotu(snap);
    } catch (e) { return { gotowy: false }; }
  }

  // „Najnowsza wizyta” pacjenta (VildaHomeVisitComparisonModel.latest na getPatientVisits) — asynchronicznie, z pamięcią
  // per wersja wizyty; po odczycie przerysowanie bloku (strażnik ctx.isCurrent i tej samej wersji).
  function najnowsza(c, st) {
    var pid = c.ctx.patientId, k = [pid, st.visitId, st.snapshotId, st.revision, st.mode].join('|'), wpis = najnowsze.get(k);
    if (wpis) return wpis.stan === 'ok' ? wpis.wartosc : (wpis.stan === 'blad' ? 'blad' : undefined);
    wpis = { stan: 'czeka', wartosc: undefined };
    najnowsze.set(k, wpis);
    // Limit czasu daje stan „błąd”, ale spóźniony odczyt nadal go poprawia (wynik odczytu jest ostateczny).
    var skonczono = false;
    function koniec(stan, wartosc, ostateczny) {
      if (skonczono) return; if (ostateczny) skonczono = true;
      if (najnowsze.get(k) !== wpis || wpis.stan === stan && wpis.wartosc === wartosc) return;
      wpis.stan = stan; wpis.wartosc = wartosc;
      bloki.forEach(function (x) { if (x.ctx.patientId === pid && x.ctx.isCurrent()) rysuj(x); });
    }
    w.setTimeout(function () { koniec('blad', undefined, false); }, LIMIT_NAJNOWSZEJ_MS);
    Promise.resolve().then(function () { return w.VildaVault.getPatientVisits(pid); }).then(function (rows) {
      var M = w.VildaHomeVisitComparisonModel, row = M && Array.isArray(rows) ? M.latest(pid, rows) : null;
      koniec('ok', row && row.snapshotId || null, true);
    }, function () { koniec('blad', undefined, true); });
    return undefined;
  }

  function wynikDlaBloku(pid, st) {
    var wynik = null;
    wyniki.forEach(function (x, k) {
      if (x.K.pid !== pid) return;
      if (st.visitId && k === kluczWizyty(pid, st.visitId) && x.K.mode === st.mode) wynik = x;
      else wyniki.delete(k);
    });
    return wynik;
  }

  function rysuj(c) {
    if (c.zniszczony || !c.ctx.isCurrent()) return;
    var ctx = c.ctx, pid = ctx.patientId, we = zbierz(c), stan = stanDzialan(we);
    var aktywny = d.activeElement, mialFokus = maFokus() && !!(aktywny && c.slot.contains(aktywny));
    var akcjaFokusu = mialFokus && aktywny.dataset ? aktywny.dataset.treatmentAction || null : null;
    var fokusNaStatusie = mialFokus && !akcjaFokusu;
    // Fokus poprzedniego bloku tego pacjenta (przebudowa Karty) albo przycisku, który był chwilowo nieaktywny.
    var pamiec = fokusDla(pid), zPamieci = false;
    if (pamiec && (fokusNaStatusie || !mialFokus && nigdzie())) { akcjaFokusu = pamiec.akcja; fokusNaStatusie = !pamiec.akcja; zPamieci = !mialFokus; }
    var root = el('div', 'vpt-ghp'), n = c.id, whyId = 'vptGhpWhy-' + n, tableId = 'vptGhpList-' + n, titleId = 'vptGhpTitle-' + n;
    var roboczy = we.zrodlo === 'wizyta' && !we.niespojna;
    root.dataset.ghPoints = stan.rodzaj === 'start' ? (roboczy ? 'nieleczony' : 'nieleczony-odczyt') : (roboczy ? 'wizyta' : 'odczyt');
    root.dataset.ghPointsState = String(stan.wiersz);
    var glowny;
    if (stan.rodzaj === 'start') {
      var poczatek = el('div', 'vpt-ghp-start'), opisStartu = el('p', '', TEKSTY.startOpis);
      opisStartu.tabIndex = -1; opisStartu.dataset.ghPointsFocus = '';
      poczatek.appendChild(opisStartu);
      glowny = przycisk('vpt-button vpt-primary', TEKSTY.wlacz, 'gh-start');
      poczatek.appendChild(glowny);
      root.appendChild(poczatek);
    } else {
      var head = el('div', 'vpt-ghp-head'), h = el('h5', 'vpt-ghp-title', TEKSTY.tytul);
      h.id = titleId; h.tabIndex = -1; h.dataset.ghPointsFocus = '';
      var lista = we.gotowe ? porzadek(we.lista) : obiekty(we.lista), ile = lista.length, wszystkie = pokazWszystkie.get(pid) === true;
      var meta = el('p', 'vpt-meta vpt-ghp-meta');
      meta.appendChild(el('span', 'vpt-ghp-long', ile + ' · ' + TEKSTY.najnowsze + (ile > 3 ? ' · ' : '')));
      if (ile > 3) {
        var all = el('button', 'vpt-ghp-link');
        all.type = 'button'; all.dataset.treatmentAction = 'gh-show-all';
        all.setAttribute('aria-expanded', wszystkie ? 'true' : 'false'); all.setAttribute('aria-controls', tableId);
        all.setAttribute('aria-label', wszystkie ? 'Pokaż mniej punktów leczenia' : 'Pokaż wszystkie ' + punktyLeczenia(ile));
        all.append(el('span', 'vpt-ghp-long', wszystkie ? TEKSTY.pokazMniej : TEKSTY.pokazWszystkie),
          el('span', 'vpt-ghp-short', wszystkie ? TEKSTY.pokazMniej : 'wszystkie ' + ile));
        all.addEventListener('click', function () {
          if (!ctx.isCurrent()) return;
          if (pokazWszystkie.get(pid) === true) pokazWszystkie.delete(pid); else pokazWszystkie.set(pid, true);
          rysuj(c);
        }, { signal: c.abort.signal });
        meta.appendChild(all);
      }
      var akcje = el('div', 'vpt-ghp-actions');
      glowny = przycisk('vpt-button vpt-primary', TEKSTY.dodaj, 'gh-add-visit', TEKSTY.dodajKrotko);
      akcje.appendChild(glowny);
      head.append(h, meta, akcje);
      root.appendChild(head);
    }
    glowny.setAttribute('aria-haspopup', 'dialog');
    glowny.disabled = !stan.aktywny;
    if (stan.oczekiwanie) glowny.setAttribute('aria-busy', 'true');
    glowny.addEventListener('click', function () { otworzZBloku(c, stan.rodzaj === 'start' ? 'start' : 'lista', glowny); }, { signal: c.abort.signal });

    // Status: zapis w toku, wynik zapisu wizyty albo informacja o zamkniętym formularzu (rola niżej).
    var status = el('p', 'vpt-ghp-status');
    status.tabIndex = -1; status.dataset.ghPointsStatus = '';
    var st = we.stanWizyty, wynik = stan.zapisywanie ? null : wynikDlaBloku(pid, st), komunikat = null;
    if (stan.zapisywanie) { var aktor = aktorzy.get(kluczWizyty(pid, st.visitId)); komunikat = aktor ? aktor.komunikat : null; }
    else komunikat = wynik || uwagi.get(pid) || null;
    var tekstStatusu = komunikat ? komunikat.tekst : '', blad = !!wynik && wynik.stan === 'blad';
    if (blad) status.classList.add('is-error');
    if (stan.rodzaj === 'lista' || tekstStatusu) root.appendChild(status);

    if (stan.powod) {
      // Opis przycisku = sam powód (bez nazw linków wizyty).
      var nota = el('div', 'vpt-ghp-note'), powod = el('span', '', stan.powod);
      powod.id = whyId;
      nota.append(ikona('info'), powod);
      stan.linki.forEach(function (l) {
        var link = el('button', 'vpt-ghp-link', l.tekst);
        link.type = 'button'; link.dataset.treatmentAction = l.akcja;
        link.addEventListener('click', function () { akcjaWizyty(c, l.akcja === 'gh-visit-edit' ? 'edit' : 'start'); }, { signal: c.abort.signal });
        nota.appendChild(link);
      });
      glowny.setAttribute('aria-describedby', whyId);
      if (stan.rodzaj === 'start') root.appendChild(nota);
      else root.insertBefore(nota, status.nextSibling);
    }
    if (stan.rodzaj === 'lista') {
      var A = w.VildaGhPunkty;
      if (stan.uszkodzone) root.appendChild(el('p', 'vpt-ghp-warn', A.komunikatyUszkodzonych(stan.uszkodzone).ostrzezenie));
      var pm = roboczy && we.pomiar && we.pomiar.kompletny ? we.pomiar : null;
      if (DECYZJE.ostrzezenieRoznegoPomiaru && roboczy && rozniSiePomiarem(we.lista, pm)) {
        var rozny = el('p', 'vpt-ghp-warn', TEKSTY.pomiarRozny);
        rozny.dataset.ghPointsMeasureDiffers = '';
        root.appendChild(rozny);
      }
      if (we.gotowe) root.appendChild(tabela(lista, wszystkie, pm, tableId, titleId));
    }

    // Nowy komunikat czeka, aż blok przestanie się przebudowywać (SPOKOJ_MS bez przebudowy pacjenta) i wyjdzie ze stanu
    // przejściowego (oczekiwanie w wierszu 7, pomiar niegotowy w wierszu 9 — zmieni się sam za chwilę): fokus albo ogłoszenie
    // przerwałaby kolejna przebudowa i czytnik urwałby zdanie po 1–2 słowach. Tekst stoi w statusie, fokus — na nagłówku.
    // Najdłużej LIMIT_ODROCZENIA_MS od powstania komunikatu. Krótki „Zapisywanie wizyty…” (odRazu) — od razu po kliknięciu.
    // Komunikat urwany, a po urwaniu użytkownik zadziałał — bez ponowienia (ponowienieZbedne).
    ponowienieZbedne(komunikat);
    var teraz = Date.now(), czeka = !!tekstStatusu && !komunikat.dostarczono;
    var przejsciowy = stan.oczekiwanie || stan.wiersz === 9 && !!we.pomiar && !we.pomiar.gotowy;
    var odroczony = czeka && !komunikat.odRazu && teraz < komunikat.utworzono + LIMIT_ODROCZENIA_MS
      && (przejsciowy || teraz < spokojDo(pid));
    var nowy = czeka && !odroczony;
    // Dokąd wraca fokus: przycisk (z fokusu albo pamięci), a gdy jest nieaktywny albo fokus był na statusie lub nagłówku —
    // fokus zapasowy (fokusZapasowy). Fokus „nigdzie” (body) przy nowym komunikacie też trafia do bloku — chyba że
    // użytkownik od początku działania coś zrobił (np. kliknął poza blokiem albo przewinął stronę).
    if (nowy && !akcjaFokusu && !fokusNaStatusie && !mialFokus && nigdzie() && !dzialalPo(komunikat.od)) fokusNaStatusie = true;
    var celAkcji = akcjaFokusu ? root.querySelector('[data-treatment-action="' + akcjaFokusu + '"]') : null;
    var zapasowy = fokusNaStatusie || !!akcjaFokusu && !(celAkcji && !celAkcji.disabled);
    // Nowy komunikat dociera ALBO fokusem (status wstawiony od razu z tekstem, gdy fokus i tak idzie na status), ALBO —
    // gdy fokus zostaje gdzie indziej — wpisem do regionu w następnej klatce. Nigdy oba i nigdy drugi raz. Rola alert
    // (błąd zapisu wizyty) tylko przy wpisie do regionu: wstawiony alert z treścią i fokus na nim czytnik czyta osobno.
    var fokusemNaStatus = nowy && zapasowy;
    status.setAttribute('role', blad && nowy && !fokusemNaStatus ? 'alert' : 'status');
    if (tekstStatusu) wpiszStatus(status, tekstStatusu, blad);
    // Przerysowanie bez zmian nie przebudowuje bloku: fokus i czytnik zostają, gdzie były, nowy komunikat dociera przez
    // istniejący status, a fokus z pamięci wraca do istniejącego bloku. Sama rola już dostarczonego statusu nie przebudowuje.
    var stary = c.slot.firstElementChild, rowny = false;
    if (stary && stary === c.root) {
      var rola = status.getAttribute('role'), rolaStara = c.status && c.status.getAttribute('role');
      if (!nowy && rolaStara) status.setAttribute('role', rolaStara);
      rowny = stary.isEqualNode(root);
      status.setAttribute('role', rola);
    }
    var bezZmian = rowny;
    if (!bezZmian) {
      rozlaczWidok(c);
      // Zmiana treści z fokusem w bloku tuż po dostarczeniu komunikatu przenosi fokus — komunikat dotrze jeszcze raz.
      if (mialFokus && komunikat === c.komunikat && urwany(komunikat)) odroczony = true;
      c.slot.replaceChildren(root); c.root = root; c.status = status;
      if (mialFokus) przebudowano(pid);
    } else if (akcjaFokusu) celAkcji = c.root.querySelector('[data-treatment-action="' + akcjaFokusu + '"]');
    var S = c.status;
    c.komunikat = komunikat; c.odroczony = odroczony;
    // Formularz wizyty chwilowo niegotowy (np. tuż po zapisie wizyty) nie zawsze wysyła zdarzenie — blok sprawdza go ponownie.
    if (c.ponowienie) { w.clearTimeout(c.ponowienie); c.ponowienie = 0; }
    if (stan.wiersz === 9 && we.pomiar && !we.pomiar.gotowy || stan.wiersz === 7 && we.zajeta) {
      c.ponowienia += 1;
      if (c.ponowienia <= 40) c.ponowienie = w.setTimeout(function () { c.ponowienie = 0; rysuj(c); }, PONOWIENIE_POMIARU_MS);
    } else c.ponowienia = 0;
    // Odroczony komunikat: kolejne rysowanie po końcu spokoju (w stanie przejściowym co PONOWIENIE_POMIARU_MS), najpóźniej
    // na limicie.
    if (c.dostarczenie) { w.clearTimeout(c.dostarczenie); c.dostarczenie = 0; }
    if (odroczony) {
      var za = Math.min(komunikat.utworzono + LIMIT_ODROCZENIA_MS, przejsciowy ? teraz + PONOWIENIE_POMIARU_MS : spokojDo(pid)) - teraz;
      c.dostarczenie = w.setTimeout(function () { c.dostarczenie = 0; rysuj(c); }, Math.max(0, za) + 20);
    }
    if (bezZmian && !nowy) {
      // Fokus z pamięci wraca do istniejącego bloku; przycisk nadal nieaktywny — fokus wróci na niego, gdy się uaktywni.
      if (zPamieci) fokusuj(); else if (akcjaFokusu && zapasowy) zapamietajFokus(pid, akcjaFokusu);
      return;
    }

    function fokusuj() {
      if (celAkcji && !celAkcji.disabled) {
        celAkcji.focus({ preventScroll: true });
        if (d.activeElement === celAkcji && pamiecFokusu && pamiecFokusu.pid === pid) pamiecFokusu = null;
      } else if (zapasowy) {
        fokusZapasowy(c);
        if (akcjaFokusu) zapamietajFokus(pid, akcjaFokusu);
      }
      // Fokus wrócił z pamięci do nowego bloku (przebudowa Karty po zapisie mogła przewinąć stronę): blok z komunikatem
      // zapisu w widoku — tylko gdy użytkownik od „Zapisz punkt” niczego nie zrobił.
      if (zPamieci && mozePrzewinac(komunikat) && c.root.contains(d.activeElement)) widoczny(S.isConnected && S.textContent ? S : d.activeElement);
    }
    // Komunikat, który nie dotarł fokusem (fokus przywrócił gdzie indziej gospodarz, okno modalne nad blokiem), ogłasza
    // region status.
    function poFokusie() { if (nowy && !komunikat.dostarczono) oglos(c, S, komunikat, blad); }
    if (!akcjaFokusu && !fokusNaStatusie) { if (nowy) oglos(c, S, komunikat, blad); return; }
    // Bez zmian w bloku: fokus w bloku przenosi się tylko na status z nowym komunikatem; fokus „nigdzie” wraca jak zwykle.
    if (bezZmian) { if (fokusemNaStatus || !mialFokus && nigdzie()) fokusuj(); poFokusie(); return; }
    // Gospodarz montuje blok przed wstawieniem sekcji do dokumentu — wtedy fokus po wstawieniu (mikrozadanie). Gdy gospodarz
    // sam przywrócił fokus w nowym bloku (focusHint), pamięć fokusu jest zbędna.
    function poWstawieniu() {
      if (c.zniszczony || c.root !== root || !root.isConnected) return false;
      if (nigdzie()) fokusuj();
      else if (root.contains(d.activeElement) && pamiecFokusu && pamiecFokusu.pid === pid) pamiecFokusu = null;
      poFokusie();
      return true;
    }
    if (c.slot.isConnected) { fokusuj(); poFokusie(); }
    else Promise.resolve().then(function () { if (!poWstawieniu() && !c.zniszczony && c.root === root) nastepnaKlatka(poWstawieniu); });
  }

  function tabela(lista, wszystkie, pm, tableId, titleId) {
    var t = el('table', 'vpt-ghp-table');
    t.id = tableId; t.setAttribute('aria-labelledby', titleId); t.setAttribute('role', 'table');
    var th = el('thead'), tr = el('tr');
    th.setAttribute('role', 'rowgroup'); tr.setAttribute('role', 'row');
    [['wiek', TEKSTY.kolumny.wiek], ['rodzaj', TEKSTY.kolumny.rodzaj], ['dawka', TEKSTY.kolumny.dawka], ['nakg', null],
      ['pomiar', TEKSTY.kolumny.pomiar]].forEach(function (k) {
      var x = el('th', 'vpt-ghp-c-' + k[0]);
      x.scope = 'col'; x.setAttribute('role', 'columnheader');
      if (k[1]) x.textContent = k[1]; else x.appendChild(el('span', 'vpt-ghp-sr', TEKSTY.kolumny.naKg));
      tr.appendChild(x);
    });
    th.appendChild(tr); t.appendChild(th);
    var tb = el('tbody');
    tb.setAttribute('role', 'rowgroup');
    (wszystkie ? lista : lista.slice(0, 3)).forEach(function (p) {
      var wl = wierszListy(p), r = el('tr');
      r.setAttribute('role', 'row'); r.dataset.ghPointId = wl.id;
      var tw = el('td', 'vpt-ghp-c-wiek', wl.wiek);
      if (pm && wl.wiekM === pm.wiekMies) { r.classList.add('is-this-visit'); tw.appendChild(el('span', 'vpt-ghp-badge', TEKSTY.taWizyta)); }
      [tw, el('td', 'vpt-ghp-c-rodzaj', wl.rodzaj), el('td', 'vpt-ghp-c-dawka', bezLamania(wl.dawka)),
        el('td', 'vpt-ghp-c-nakg', bezLamania(wl.naKg)), el('td', 'vpt-ghp-c-pomiar', bezLamania(wl.pomiar))]
        .forEach(function (x) { x.setAttribute('role', 'cell'); r.appendChild(x); });
      tb.appendChild(r);
    });
    t.appendChild(tb);
    return t;
  }

  function akcjaWizyty(c, rodzaj) {
    var G = w.VildaHomeGabinet;
    if (!c.ctx.isCurrent() || !G || typeof G.runVisitAction !== 'function') return;
    G.runVisitAction(c.ctx.patientId, rodzaj, { screen: 'treatment' });
  }

  var zaplanowane = false;
  function zaplanujRysowanie() {
    if (zaplanowane) return;
    zaplanowane = true;
    (w.requestAnimationFrame || function (f) { return w.setTimeout(f, 16); })(function () {
      zaplanowane = false;
      bloki.forEach(function (c) { rysuj(c); });
    });
  }

  function zniszcz(c) {
    if (c.zniszczony) return;
    var a = d.activeElement;
    // Fokus w bloku wróci do nowego bloku gospodarza (pamięć) — komunikat dostarczony przed chwilą czytnik urwie (urwany).
    if (maFokus() && c.slot && a && c.slot.contains(a)) {
      zapamietajFokus(c.ctx.patientId, a.dataset ? a.dataset.treatmentAction || null : null);
      urwany(c.komunikat);
    }
    c.zniszczony = true;
    c.abort.abort();
    if (c.ponowienie) { w.clearTimeout(c.ponowienie); c.ponowienie = 0; }
    if (c.dostarczenie) { w.clearTimeout(c.dostarczenie); c.dostarczenie = 0; }
    rozlaczWidok(c);
    przebudowano(c.ctx.patientId);
    bloki.delete(c);
    // Wymuszone zamknięcie okna (S12): blok znika razem z Kartą, okno nie zapisuje.
    if (okno && okno.c === c) zamknijOkno(okno, { fokus: false });
    c.slot = null; c.root = null; c.status = null; c.komunikat = null;
  }

  function renderInto(slot, ctx) {
    if (!slot || !ctx || typeof ctx.points !== 'function' || typeof ctx.isCurrent !== 'function') return null;
    obserwujSejf();
    var c = { slot: slot, ctx: ctx, id: ++serial, zniszczony: false, abort: new w.AbortController(), root: null, status: null,
      komunikat: null, odroczony: false, ponowienie: 0, ponowienia: 0, dostarczenie: 0, widok: null };
    bloki.add(c);
    przebudowano(ctx.patientId);
    rysuj(c);
    return Object.freeze({
      destroy: function () { zniszcz(c); },
      isEditing: function () { return !!(okno && okno.c === c && !okno.zamkniete); },
      requestClose: function () { return !okno || okno.c !== c || prosbaZamkniecia(okno); }
    });
  }

  // ---------- okno ----------

  function otworzZBloku(c, tryb, opener) {
    if (c.zniszczony || !c.ctx.isCurrent()) return;
    var we = zbierz(c), stan = stanDzialan(we);
    if (!stan.aktywny) { rysuj(c); return; }
    if (okno && !prosbaZamkniecia(okno)) return;
    var vault = w.VildaVault, user, token;
    try { user = vault.getCurrentUser(); token = vault.captureSyncOperationSession(); } catch (e) { return; }
    var st = we.stanWizyty, b = we.wiazanie, pid = c.ctx.patientId;
    if (!user || st.busy || st.visitId !== b.visitContext.visitId) { rysuj(c); return; }
    var K = { pid: pid, visitId: b.visitContext.visitId, mode: st.mode, revision: st.revision, userId: user.userId,
      token: token, vault: vault };
    // Komunikat po zapisie znika przy otwarciu kolejnego okna.
    wyniki.delete(kluczWizyty(pid, K.visitId)); uwagi.delete(pid);
    var L0 = we.lista, pierwszy = !leczony(L0);
    var o = { c: c, ctx: c.ctx, K: K, pm: we.pomiar, kluczPm: kluczPomiaru(we.pomiar), L0: L0, krok: pierwszy ? 2 : 1,
      typ: pierwszy ? 'start' : null, pierwszy: pierwszy, opener: opener || null, zamkniete: false, zapisywanie: false,
      dirty: false, abort: new w.AbortController(), id: ++serial, release: null, releaseBack: null, igf: false,
      komunikatSchematu: '', zwlokaOstrzezenia: 0 };
    if (!pierwszy) o.typ = rodzajeKroku1(L0, o.pm.wiekMies).domyslny;
    var dialog = el('dialog', 'vpt-ghp-dialog');
    dialog.id = 'vhomeGhPointDialog';
    dialog.setAttribute('aria-modal', 'true');
    o.dialog = dialog;
    zbudujOkno(o);
    var sygnal = { signal: o.abort.signal };
    dialog.addEventListener('cancel', function (event) { event.preventDefault(); prosbaZamkniecia(o); }, sygnal);
    dialog.addEventListener('keydown', function (event) { klawiszOkna(o, event); }, sygnal);
    dialog.addEventListener('click', function (event) { klikOkna(o, event); }, sygnal);
    dialog.addEventListener('close', function () { if (!o.zamkniete) zamknijOkno(o, { fokus: false }); }, sygnal);
    w.addEventListener('beforeunload', function (event) {
      if (o.zamkniete || !o.dirty) return;
      event.preventDefault(); event.returnValue = '';
    }, sygnal);
    d.body.appendChild(dialog);
    okno = o;
    try {
      var release = o.ctx.onDialog(dialog, { kind: 'gh-points', isOpen: function () { return !o.zamkniete && dialog.open; },
        requestClose: function () { return prosbaZamkniecia(o); }, dispose: function () { if (!o.zamkniete) zamknijOkno(o, { fokus: false }); } });
      if (typeof release === 'function') o.release = release;
      var back = o.ctx.registerBack(function () { return prosbaZamkniecia(o); });
      if (typeof back === 'function') o.releaseBack = back;
      if (w.VildaHomeWorkspace && typeof w.VildaHomeWorkspace.fitDialog === 'function') w.VildaHomeWorkspace.fitDialog(dialog);
      dialog.showModal();
    } catch (e) { zamknijOkno(o, { fokus: false }); return; }
    o.ctx.onEditingChange(true);
    fokusOkna(o);
  }

  function zbudujOkno(o) {
    var dialog = o.dialog, z = zal(), n = o.id;
    dialog.replaceChildren();
    dialog.dataset.step = String(o.krok);
    dialog.dataset.ghPointDialog = o.krok === 1 ? 'rodzaj' : o.typ;
    var titleId = 'vptGhpDlgTitle-' + n;
    dialog.setAttribute('aria-labelledby', titleId);
    var grip = el('div', 'vpt-ghp-grip');
    grip.setAttribute('aria-hidden', 'true');
    var head = el('div', 'vpt-ghp-dhead'), kopia = el('div', 'vpt-ghp-dcopy'), owner = el('p', 'vpt-ghp-owner');
    if (o.ctx.patientLabel) owner.appendChild(el('span', 'vpt-ghp-long', o.ctx.patientLabel + ' · '));
    owner.appendChild(el('span', 'vpt-ghp-step', o.pierwszy ? TEKSTY.pierwszyPunkt : TEKSTY.krok(o.krok)));
    if (o.krok === 2 && !o.pierwszy) {
      owner.appendChild(d.createTextNode(' · '));
      var zmien = el('button', 'vpt-ghp-link', TEKSTY.zmienRodzaj);
      zmien.type = 'button'; zmien.dataset.ghPointAction = 'back';
      owner.appendChild(zmien);
    }
    var h2 = el('h2', '', o.krok === 1 ? TEKSTY.oknoTytul : z.Z.NAZWY_RODZAJOW[o.typ]);
    h2.id = titleId; h2.tabIndex = -1;
    kopia.append(owner, h2);
    var zamknij = el('button', 'vpt-ghp-close');
    zamknij.type = 'button'; zamknij.setAttribute('aria-label', TEKSTY.zamknij); zamknij.dataset.ghPointAction = 'close';
    zamknij.appendChild(ikona('x'));
    head.append(kopia, zamknij);
    var body = el('div', 'vpt-ghp-dbody');
    o.linia = el('p', 'vpt-ghp-measure');
    liniaPomiaru(o);
    body.appendChild(o.linia);
    var stopka = el('div', 'vpt-ghp-dfoot');
    o.alert = el('p', 'vpt-ghp-alert');
    o.alert.setAttribute('role', 'alert');
    if (o.krok === 1) {
      var r = rodzajeKroku1(o.L0, o.pm.wiekMies);
      var grupa = el('div', 'vpt-ghp-kinds');
      grupa.setAttribute('role', 'radiogroup'); grupa.setAttribute('aria-label', TEKSTY.rodzajPunktu);
      r.kolejnosc.forEach(function (t) {
        var lab = el('label', 'vpt-ghp-kind'), inp = el('input'), descId = 'vptGhpKind-' + n + '-' + t;
        inp.type = 'radio'; inp.name = 'vptGhpKind-' + n; inp.value = t;
        inp.checked = t === o.typ; inp.disabled = !r[t].ok;
        // Nazwa dostępna = sam rodzaj, opis tylko w aria-describedby (bez powtórzenia); klik w opis nadal zaznacza (label).
        var txt = el('span', 'vpt-ghp-kind-text'), nazwa = el('span', 'vpt-ghp-kind-name', z.Z.NAZWY_RODZAJOW[t]);
        var opis = el('span', 'vpt-ghp-kind-desc', r[t].opis);
        nazwa.id = descId + '-nazwa'; opis.id = descId;
        inp.setAttribute('aria-labelledby', nazwa.id);
        inp.setAttribute('aria-describedby', descId);
        txt.append(nazwa, opis);
        lab.append(inp, txt);
        grupa.appendChild(lab);
      });
      body.appendChild(grupa);
      var an = el('button', 'vpt-button vpt-text', TEKSTY.anuluj), da = el('button', 'vpt-button vpt-primary', TEKSTY.dalej);
      an.type = 'button'; da.type = 'button'; an.dataset.ghPointAction = 'close'; da.dataset.ghPointAction = 'next';
      da.disabled = !o.typ;
      o.dalej = da;
      stopka.append(an, da);
      dialog.append(grip, head, body, o.alert, stopka);
      return;
    }
    zbudujPola(o, body, stopka);
    dialog.append(grip, head, body, o.alert, stopka);
    syncOkno(o, null);
  }

  function liniaPomiaru(o) {
    var pm = o.pm, tekst = wiekTekstM(pm.wiekMies) + ' · ' + miara(pm.wzrost) + ' cm · ' + miara(pm.masa) + ' kg';
    if (DECYZJE.wiekKostnyWPomiarze && pm.wiekKostny != null) tekst += ' · wiek kostny ' + lekKrotko(pm.wiekKostny) + ' l.';
    o.linia.replaceChildren(el('span', 'vpt-ghp-long', TEKSTY.pomiarZWizyty), el('span', 'vpt-ghp-short', TEKSTY.pomiarKrotko), el('strong', '', tekst));
  }

  function pole(o, nazwa, etykieta, kontrolka) {
    var f = el('div', 'vpt-ghp-field'), l = el('label', '', etykieta);
    kontrolka.id = 'vptGhp-' + o.id + '-' + nazwa;
    l.htmlFor = kontrolka.id;
    f.append(l, kontrolka);
    return f;
  }
  function wypelnij(select, wartosci, etykiety, wybrana) {
    select.replaceChildren();
    wartosci.forEach(function (v, i) {
      var op = el('option', '', etykiety ? etykiety[i] : v);
      op.value = v;
      select.appendChild(op);
    });
    if (wybrana != null) select.value = wybrana;
  }
  function poleTekstowe(trybWpisu) {
    var i = el('input');
    i.type = 'text'; i.inputMode = trybWpisu || 'decimal'; i.autocomplete = 'off'; i.spellcheck = false;
    return i;
  }

  function zbudujPola(o, body, stopka) {
    var z = zal(), D = z.D, programy = D.programy;
    var dom = domyslneFormularza(o.L0, o.typ);
    o.ostatni = dom.ostatni; o.przeniesiona = dom.podawana; o.powodPustej = dom.powodPustej;
    var grid = el('div', 'vpt-ghp-grid');
    o.program = el('select');
    wypelnij(o.program, programy.map(function (x) { return x.kod; }),
      programy.map(function (x) { return DECYZJE.programPelnaEtykieta ? x.etykieta : x.kod; }), dom.program);
    o.preparat = el('select');
    wypelnij(o.preparat, z.Z.preparatyProgramu(D, dom.program), null, dom.preparat);
    grid.append(pole(o, 'program', TEKSTY.program, o.program), pole(o, 'preparat', TEKSTY.preparat, o.preparat));
    body.appendChild(grid);
    o.schemat = z.Z.schematPreparatu(z.E, o.preparat.value);
    o.dawka = poleTekstowe('decimal');
    o.dawka.className = 'vpt-ghp-dose';
    o.dawka.value = dom.podawana == null ? '' : lekKrotko(dom.podawana);
    var poleDawki = pole(o, 'dawka', '', o.dawka);
    o.dawkaEtykieta = poleDawki.querySelector('label');
    o.podpowiedz = el('p', 'vpt-ghp-hint');
    o.podpowiedz.id = o.dawka.id + '-opis';
    o.ostrzezenie = el('p', 'vpt-ghp-warn');
    o.ostrzezenie.id = o.dawka.id + '-uwaga';
    o.dawka.setAttribute('aria-describedby', o.podpowiedz.id + ' ' + o.ostrzezenie.id);
    // Ostrzeżenie ogłasza stały, niewidoczny region status (widoczne p przełącza hidden); tekst z opóźnieniem po ostatniej
    // zmianie pola (ogloszOstrzezenie).
    o.ostrzezenieLive = el('span', 'vpt-ghp-sr');
    o.ostrzezenieLive.setAttribute('role', 'status');
    poleDawki.append(o.podpowiedz, o.ostrzezenie, o.ostrzezenieLive);
    body.appendChild(poleDawki);
    etykietaDawki(o);
    o.wiecej = el('button', 'vpt-ghp-more', TEKSTY.igfWiecej);
    o.wiecej.type = 'button'; o.wiecej.dataset.ghPointAction = 'igf';
    o.wiecej.setAttribute('aria-expanded', 'false');
    var igfId = 'vptGhp-' + o.id + '-igf';
    o.wiecej.setAttribute('aria-controls', igfId);
    o.igfPola = el('div', 'vpt-ghp-grid vpt-ghp-igf');
    o.igfPola.id = igfId; o.igfPola.hidden = true;
    o.igf1 = poleTekstowe('decimal'); o.dniIgf = poleTekstowe('numeric');
    o.igfPola.append(pole(o, 'igf1', z.Z.TEKSTY.igf, o.igf1), pole(o, 'dni', z.Z.TEKSTY.dniIgf, o.dniIgf));
    body.append(o.wiecej, o.igfPola);
    o.podsumowanie = el('p', 'vpt-ghp-summary');
    stopka.appendChild(o.podsumowanie);
    if (o.typ === 'end') stopka.appendChild(el('p', 'vpt-ghp-summary-note', TEKSTY.zamykaKurs));
    var lewy = el('button', 'vpt-button vpt-text', o.pierwszy ? TEKSTY.anuluj : TEKSTY.wstecz);
    lewy.type = 'button'; lewy.dataset.ghPointAction = o.pierwszy ? 'close' : 'back';
    o.zapisz = el('button', 'vpt-button vpt-primary', o.typ === 'start' ? TEKSTY.zapiszWlaczenie : TEKSTY.zapiszPunkt);
    o.zapisz.type = 'button'; o.zapisz.dataset.ghPointAction = 'save';
    o.lewy = lewy;
    stopka.append(lewy, o.zapisz);
  }

  function etykietaDawki(o) {
    var f = w.VildaGhPunktZWiersza.poleDawki(o.schemat);
    o.dawkaEtykieta.textContent = f.etykieta;
    o.dawka.placeholder = PRZYKLAD_DAWKI[o.schemat] || f.przyklad;
  }

  // Szkic punktu z bieżących pól (te same reguły co zapis) — do tekstów „dla … kg to …” i podsumowania.
  function szkic(o) {
    var z = zal(), v = z.Z.liczba(o.dawka.value);
    if (v == null || !(v > 0)) return null;
    var s = o.pm.surowe;
    var r = z.A.polaZPodawanej({ typ: o.typ, lata: s.lata, miesiace: s.miesiace, masa: s.masa, wzrost: s.wzrost,
      wiekKostny: s.wiekKostny, podawana: v, preparat: o.preparat.value, program: o.program.value }, 'wsteczny');
    return r.ok ? { wartosc: v, pola: r.pola, opis: z.E.opisDawkiPunktu(r.pola) } : null;
  }

  // Jedyny słuchacz pól okna to przechwyt modułu (fazy capture na window) — tu lokalne przeliczenia.
  function syncOkno(o, cel, odRazu) {
    if (o.zamkniete || o.krok !== 2) return;
    var z = zal();
    if (cel === o.program) {
      var leki = z.Z.preparatyProgramu(z.D, o.program.value);
      var prog = z.D.programy.filter(function (x) { return x.kod === o.program.value; })[0];
      var wybrany = leki.indexOf(o.preparat.value) >= 0 ? o.preparat.value
        : (prog && leki.indexOf(prog.preparatDomyslny) >= 0 ? prog.preparatDomyslny : leki[0]);
      wypelnij(o.preparat, leki, null, wybrany);
    }
    if (cel === o.program || cel === o.preparat) {
      var nowy = z.Z.schematPreparatu(z.E, o.preparat.value);
      if (nowy !== o.schemat) {
        var przed = z.Z.liczba(o.dawka.value);
        o.dawka.value = '';
        o.komunikatSchematu = typeof z.E.komunikatZmianySchematu === 'function' ? z.E.komunikatZmianySchematu(o.schemat, nowy, przed) : '';
        o.schemat = nowy;
        etykietaDawki(o);
      }
    }
    if (cel === o.dawka) o.komunikatSchematu = '';
    var sz = szkic(o);
    podpowiedz(o, sz);
    var ostrz = '';
    if (DECYZJE.ostrzezeniePolaDawki && sz) ostrz = z.E.opisPola(o.preparat.value, sz.wartosc, o.pm.masa).ostrzezenie || '';
    o.ostrzezenie.textContent = ostrz;
    o.ostrzezenie.hidden = !ostrz;
    ogloszOstrzezenie(o, ostrz, odRazu);
    podsumuj(o, sz);
    o.zapisz.disabled = o.zapisywanie || !(z.Z.liczba(o.dawka.value) > 0);
  }

  // Region ostrzeżenia dostaje tekst ZWLOKA_OSTRZEZENIA_MS po ostatnim znaku (tekst zawiera wpisaną wartość, więc przy
  // każdym znaku byłoby nowe zdanie: „0,95 mg…”, „0,955 mg…”), a przy zatwierdzeniu pola ('change': wyjście z pola, wybór
  // z listy) — od razu, zanim użytkownik zdąży zapisać punkt; zniknięcie ostrzeżenia czyści region od razu.
  function ogloszOstrzezenie(o, ostrz, odRazu) {
    if (o.zwlokaOstrzezenia) { w.clearTimeout(o.zwlokaOstrzezenia); o.zwlokaOstrzezenia = 0; }
    var live = o.ostrzezenieLive;
    if (!ostrz) { if (live.textContent) live.textContent = ''; return; }
    if (live.textContent === ostrz) return;
    if (odRazu) { live.textContent = ostrz; return; }
    o.zwlokaOstrzezenia = w.setTimeout(function () {
      o.zwlokaOstrzezenia = 0;
      if (!o.zamkniete && o.ostrzezenieLive === live && live.textContent !== ostrz) live.textContent = ostrz;
    }, ZWLOKA_OSTRZEZENIA_MS);
  }

  function podpowiedz(o, sz) {
    var z = zal(), p = o.podpowiedz, dla = sz && sz.opis && sz.opis.naKg ? sz.opis.naKg : '';
    var masa = miara(o.pm.masa);
    p.replaceChildren();
    if (o.komunikatSchematu && !sz) { p.textContent = o.komunikatSchematu; return; }
    if (o.typ === 'start') {
      var zk = z.E.zakresProgramu(o.program.value, o.preparat.value);
      if (zk) {
        p.append(TEKSTY.wpiszDawke + ' ' + TEKSTY.zakres(o.program.value, zk.tekst));
        if (dla) p.append(' · ', el('span', 'vpt-ghp-long', 'dla ' + masa + ' kg to '), dla);
        p.append('.');
      } else {
        p.append(TEKSTY.wpiszDawke);
        if (dla) p.append(' ', el('span', 'vpt-ghp-long', 'Dla ' + masa + ' kg to '), dla, el('span', 'vpt-ghp-long', '.'));
      }
      return;
    }
    if (o.ostatni && o.przeniesiona != null) {
      p.append(TEKSTY.ostatnio + z.E.opisDawkiPunktu(o.ostatni).dawka, el('span', 'vpt-ghp-long', ' od ' + wiekPunktu(o.ostatni)));
      if (dla) p.append(' · ', el('span', 'vpt-ghp-long', 'dla ' + masa + ' kg to '), dla);
      p.append(el('span', 'vpt-ghp-long', '.'));
      return;
    }
    p.append(o.powodPustej || TEKSTY.wpiszDawke);
    if (dla) p.append(' ', el('span', 'vpt-ghp-long', 'Dla ' + masa + ' kg to '), dla, el('span', 'vpt-ghp-long', '.'));
  }

  function podsumuj(o, sz) {
    var z = zal(), mocno = el('strong'), wiek = wiekTekstM(o.pm.wiekMies);
    mocno.append(el('span', 'vpt-ghp-long', z.Z.NAZWY_RODZAJOW[o.typ]), el('span', 'vpt-ghp-short', KROTKO[o.typ]), ', ' + wiek,
      el('span', 'vpt-ghp-long', ', ' + o.preparat.value));
    if (sz && sz.opis.dawka && sz.opis.dawka !== '—') mocno.append(el('span', 'vpt-ghp-long', ' ' + sz.opis.dawka), el('span', 'vpt-ghp-short', ', ' + sz.opis.dawka));
    o.podsumowanie.replaceChildren(TEKSTY.zapiszeszOdRazu, mocno, el('span', 'vpt-ghp-long', TEKSTY.trafi));
  }

  function fokusOkna(o) {
    if (o.zamkniete) return;
    var cel;
    if (o.krok === 1) cel = o.dialog.querySelector('input[type="radio"]:checked') || o.dialog.querySelector('input[type="radio"]:not(:disabled)');
    else if (!telefon()) cel = o.dawka;
    cel = cel || o.dialog.querySelector('h2');
    if (cel) cel.focus({ preventScroll: true });
  }

  function klawiszOkna(o, event) {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); prosbaZamkniecia(o); return; }
    if (event.key !== 'Tab') return;
    var pola = Array.from(o.dialog.querySelectorAll('button, input, select')).filter(function (x) {
      return !x.disabled && x.getClientRects().length && !(x.type === 'radio' && !x.checked);
    });
    if (!pola.length) return;
    var pierwsze = pola[0], ostatnie = pola[pola.length - 1];
    if (event.shiftKey && (d.activeElement === pierwsze || !o.dialog.contains(d.activeElement))) { event.preventDefault(); ostatnie.focus(); }
    else if (!event.shiftKey && d.activeElement === ostatnie) { event.preventDefault(); pierwsze.focus(); }
  }

  function klikOkna(o, event) {
    if (event.target === o.dialog) { prosbaZamkniecia(o); return; }
    var b = event.target.closest && event.target.closest('[data-gh-point-action]');
    if (!b || !o.dialog.contains(b) || b.disabled) return;
    var akcja = b.dataset.ghPointAction;
    if (akcja === 'close') prosbaZamkniecia(o);
    else if (akcja === 'next') {
      var wybrany = o.dialog.querySelector('input[type="radio"]:checked');
      if (!wybrany || wybrany.disabled) return;
      o.typ = wybrany.value; o.krok = 2; o.komunikatSchematu = '';
      zbudujOkno(o); fokusOkna(o);
    } else if (akcja === 'back') {
      if (o.zapisywanie || o.pierwszy) return;
      o.krok = 1; zbudujOkno(o); fokusOkna(o);
    } else if (akcja === 'igf') {
      o.igf = !o.igf;
      o.igfPola.hidden = !o.igf;
      o.wiecej.setAttribute('aria-expanded', String(o.igf));
      o.wiecej.textContent = o.igf ? TEKSTY.igfMniej : TEKSTY.igfWiecej;
      if (!o.igf) { o.igf1.value = ''; o.dniIgf.value = ''; } else o.igf1.focus({ preventScroll: true });
    } else if (akcja === 'save') zapiszOkno(o);
  }

  // Przechwyt pól okna przed zapisem formularza pacjenta (inaczej trwałość i wskaźnik zapisu uznałyby je za pola pacjenta).
  function przechwytPol(event) {
    var o = okno;
    if (!o || o.zamkniete || !event.target || !o.dialog.contains(event.target)) return;
    event.stopImmediatePropagation();
    if (o.zapisywanie) return;
    if (o.krok === 1) {
      var wybrany = o.dialog.querySelector('input[type="radio"]:checked');
      if (wybrany && !wybrany.disabled) { o.typ = wybrany.value; if (o.dalej) o.dalej.disabled = false; }
      return;
    }
    o.dirty = true;
    if (o.alert.textContent && event.type === 'input') o.alert.textContent = '';
    syncOkno(o, event.target, event.type === 'change');
  }
  w.addEventListener('input', przechwytPol, true);
  w.addEventListener('change', przechwytPol, true);

  function prosbaZamkniecia(o) {
    if (!o || o.zamkniete) return true;
    if (o.zapisywanie) return false;
    if (o.dirty && !w.confirm(TEKSTY.potwierdzZamkniecie)) return false;
    zamknijOkno(o, { fokus: true });
    return true;
  }

  function zamknijOkno(o, opcje) {
    if (!o || o.zamkniete) return;
    o.zamkniete = true;
    if (okno === o) okno = null;
    o.abort.abort();
    if (o.zwlokaOstrzezenia) { w.clearTimeout(o.zwlokaOstrzezenia); o.zwlokaOstrzezenia = 0; }
    var releaseBack = o.releaseBack, release = o.release;
    o.releaseBack = null; o.release = null;
    if (releaseBack) { try { releaseBack(); } catch (e) { /* host już zwolnił powrót */ } }
    if (o.dialog.open) { try { o.dialog.close(); } catch (e) { /* okno już zamknięte */ } }
    if (release) { try { release(); } catch (e) { /* host już zwolnił okno */ } }
    o.dialog.querySelectorAll('input,select').forEach(function (f) { try { f.value = ''; } catch (e) { /* pole tylko do odczytu */ } });
    o.dialog.remove();
    o.dialog.replaceChildren();
    var pid = o.K.pid, opener = o.opener;
    try { o.ctx.onEditingChange(false); } catch (e) { /* widok gospodarza już zniknął */ }
    if (opcje && opcje.status) zaplanujRysowanie();
    if (!opcje || !opcje.fokus || !o.ctx.isCurrent()) return;
    if (opener && opener.isConnected && !opener.disabled) { opener.focus({ preventScroll: true }); return; }
    bloki.forEach(function (c) {
      if (c.ctx.patientId !== pid || !c.slot || !c.slot.isConnected) return;
      var cel = c.slot.querySelector('[data-treatment-action="gh-add-visit"],[data-treatment-action="gh-start"]');
      if (cel && !cel.disabled) cel.focus({ preventScroll: true });
      else fokusZapasowy(c);
    });
  }

  function zamknijWymuszone(o, info) {
    if (!o || o.zamkniete) return;
    zamknijOkno(o, { fokus: false, status: true });
    // Zmiana wizyty przebudowuje Kartę — komunikat czeka na koniec tej przebudowy.
    if (info) { uwagi.set(o.K.pid, komunikatNowy(TEKSTY.zamknietoZmiana, null, false)); przebudowano(o.K.pid); zaplanujRysowanie(); }
  }

  function odmowa(o, tekst) {
    o.alert.textContent = tekst;
    if (o.zapisz) o.zapisz.disabled = o.zapisywanie;
  }

  // S2: tożsamość konta, sesji sejfu, pacjenta karty i dokumentu, wizyty i listy roboczej — synchronicznie przed zapisem.
  function tozsamoscOkna(o) {
    var K = o.K;
    try {
      if (!o.ctx.isCurrent() || w.VildaVault !== K.vault || !K.vault.isUnlocked() || K.vault.getCurrentUser().userId !== K.userId) return 'obcy';
      K.vault.assertSyncOperationSession(K.token);
    } catch (e) { return 'obcy'; }
    if (pacjentKarty() !== K.pid) return 'obcy';
    var P = w.VildaPanelPacjent;
    if (P && (P.nieaktualny && P.nieaktualny() === true || typeof P.wlasciciel === 'function' && P.wlasciciel() !== K.pid)) return 'obcy';
    var st = stanWizyty(K.pid);
    if (st.visitId !== K.visitId || st.mode !== K.mode || st.busy) return 'wizyta';
    var b;
    try { b = o.ctx.captureVisitBinding(K.pid); } catch (e) { b = null; }
    if (!b || b.blocked || !b.visitContext || b.visitContext.visitId !== K.visitId) return 'wizyta';
    var eff = o.ctx.points();
    if (eff && eff.niespojna === 'bez-wspolnego') return 'innaLista';
    if (!eff || eff.zrodlo !== 'wizyta' || eff.niespojna) return 'wizyta';
    return null;
  }

  function zapiszOkno(o) {
    if (o.zamkniete || o.zapisywanie || o.krok !== 2) return;
    var z = zal();
    var tozsamosc = tozsamoscOkna(o);
    if (tozsamosc === 'obcy') { zamknijWymuszone(o, false); return; }
    if (tozsamosc) { odmowa(o, tozsamosc === 'innaLista' ? TEKSTY.innaLista : TEKSTY.zablokowana); return; }
    if (!gotoweModuly()) { odmowa(o, z.A && z.A.KOMUNIKATY ? z.A.KOMUNIKATY.odswiez : TEKSTY.brakModulow); return; }
    var L = z.A.wczytaj(), n = z.A.uszkodzone(L).length;
    if (n) { odmowa(o, z.A.komunikatyUszkodzonych(n).tresc + z.Z.TEKSTY.naprawa); return; }
    // S8: zapis = pomiar pokazany w oknie.
    var pm = pomiarWizyty(o.K.visitId);
    if (!pm.gotowy) { odmowa(o, TEKSTY.pomiarNiegotowy); return; }
    if (!pm.kompletny) { odmowa(o, TEKSTY.pomiarBrak); return; }
    if (kluczPomiaru(pm) !== o.kluczPm) {
      o.pm = pm; o.kluczPm = kluczPomiaru(pm); liniaPomiaru(o); syncOkno(o, null);
      odmowa(o, TEKSTY.pomiarZmieniony);
      return;
    }
    if (z.Z.zajetyMiesiac(L, pm.wiekMies)) { odmowa(o, z.Z.TEKSTY.zajetyMiesiac); return; }
    var wybor = { typ: o.typ, program: o.program.value, preparat: o.preparat.value, podawana: z.Z.liczba(o.dawka.value),
      igf1: z.Z.liczba(o.igf1.value) == null ? '' : z.Z.liczba(o.igf1.value),
      dniIgf: z.Z.liczba(o.dniIgf.value) == null ? '' : z.Z.liczba(o.dniIgf.value) };
    var r = z.Z.przygotujPunkt(z.A, L, pm, wybor);
    if (!r.ok) { odmowa(o, r.komunikat); return; }
    o.zapisywanie = true;
    o.zapisz.disabled = true; if (o.lewy) o.lewy.disabled = true;
    var wynik = z.A.zapisz(L.concat([r.punkt]));
    if (!wynik.modul) {
      try { w.ghTherapyPoints = L; } catch (e) { /* okno tylko do odczytu */ }
      o.zapisywanie = false; if (o.lewy) o.lewy.disabled = false;
      odmowa(o, z.Z.TEKSTY.bladZapisu);
      syncOkno(o, null);
      return;
    }
    var zwloka = z.Z.importDoKarty();
    try {
      var S = w.VildaSaveStatusIndicator;
      if (S && typeof S.notifyExternalChange === 'function') S.notifyExternalChange('gh-point-saved');
    } catch (e) { /* wskaźnik sam przeliczy stan */ }
    zarejestruj(o.K, r.punkt, Date.now() + (zwloka == null ? 0 : zwloka) + ZAPAS_MOSTKA_MS);
    o.dirty = false; o.zapisywanie = false;
    zamknijOkno(o, { fokus: true, status: true });
  }

  // ---------- aktor zapisu wizyty (poziom modułu; przeżywa przebudowę Karty) ----------

  function tozsamoscAktora(K) {
    try {
      if (pacjentKarty() !== K.pid || w.VildaVault !== K.vault || !K.vault.isUnlocked() || K.vault.getCurrentUser().userId !== K.userId) return false;
      K.vault.assertSyncOperationSession(K.token);
      return true;
    } catch (e) { return false; }
  }
  function gotowyDoZapisu(a, st) {
    var K = a.K;
    if (st.busy || okno || Date.now() < a.mostekDo) return false;
    try {
      if (w.VildaHomePatientNative && typeof w.VildaHomePatientNative.hasOpenInlineEditor === 'function' && w.VildaHomePatientNative.hasOpenInlineEditor()) return false;
      if (!w.VildaDataImportExport.getSaveReadiness().ready) return false;
      var S = w.VildaSaveStatusIndicator, decyzja = S && typeof S.getCurrentDecision === 'function' ? S.getCurrentDecision() : null;
      if (!decyzja || !decyzja.ready) return false;
      var E = w.VildaHomeEncounter;
      return E.manualSaveReason(K.pid) == null && E.canSave(K.pid) === true;
    } catch (e) { return false; }
  }
  function zarejestruj(K, punkt, mostekDo) {
    var k = kluczWizyty(K.pid, K.visitId), a = aktorzy.get(k);
    if (a) { a.punkty.push(punkt); a.mostekDo = Math.max(a.mostekDo, mostekDo); return; }
    var teraz = Date.now();
    a = { K: K, punkty: [punkt], mostekDo: mostekDo, start: teraz, stop: false, timer: 0, zapis: false,
      komunikat: Object.assign(komunikatNowy(TEKSTY.zapisywanie, teraz, true), { odRazu: true }) };
    aktorzy.set(k, a);
    a.timer = w.setTimeout(function () { petla(a); }, KROK_AKTORA_MS);
  }
  function petla(a) {
    a.timer = 0;
    if (a.stop || a.zapis) return;
    var K = a.K;
    if (!tozsamoscAktora(K)) { koniecAktora(a, null); return; }
    var st = stanWizyty(K.pid);
    if (st.visitId !== K.visitId || st.mode !== K.mode) { koniecAktora(a, null); return; }
    if (gotowyDoZapisu(a, st)) {
      a.zapis = true;
      var E = w.VildaHomeEncounter;
      Promise.resolve().then(function () { return E.save(K.pid); }).then(function (ok) { poZapisie(a, ok === true); }, function () { poZapisie(a, false); });
      return;
    }
    if (Date.now() - a.start > LIMIT_GOTOWOSCI_MS) { koniecAktora(a, false); return; }
    a.timer = w.setTimeout(function () { petla(a); }, KROK_AKTORA_MS);
  }
  function poZapisie(a, ok) {
    // Inny pacjent albo konto po zapisie — bez komunikatu (straż niezapisanych danych już zapytała).
    koniecAktora(a, tozsamoscAktora(a.K) && !a.stop ? ok : null);
  }
  function koniecAktora(a, ok) {
    if (a.timer) { w.clearTimeout(a.timer); a.timer = 0; }
    var k = kluczWizyty(a.K.pid, a.K.visitId);
    if (aktorzy.get(k) === a) aktorzy.delete(k);
    if (ok !== null && !a.stop) {
      var kom = komunikatPoZapisie(a.punkty[a.punkty.length - 1], a.K.mode, ok);
      wyniki.set(k, Object.assign(komunikatNowy(kom.tekst, a.start, true), { K: a.K, stan: kom.stan }));
      // Po zapisie wizyty gospodarz przebudowuje Kartę (kilka razy w ciągu ok. 0,5 s) — wynik czeka na koniec tej serii.
      if (ok) przebudowano(a.K.pid);
    }
    try { d.dispatchEvent(new w.CustomEvent('vilda:gh-points-card-result', { detail: { patientId: a.K.pid, visitId: a.K.visitId } })); }
    catch (e) { /* bez zdarzenia blok odświeży się przy kolejnym rysowaniu */ }
  }
  function zatrzymajWszystko() {
    aktorzy.forEach(function (a) { a.stop = true; if (a.timer) { w.clearTimeout(a.timer); a.timer = 0; } });
    aktorzy.clear(); wyniki.clear(); uwagi.clear(); pokazWszystkie.clear(); najnowsze.clear(); przebudowy.clear(); pamiecFokusu = null;
    if (okno) zamknijWymuszone(okno, false);
  }

  // ---------- nasłuchy poziomu modułu ----------

  d.addEventListener('vilda:gh-points-card-result', function (event) {
    var pid = event && event.detail ? event.detail.patientId : null;
    bloki.forEach(function (c) { if (c.ctx.patientId === pid) rysuj(c); });
  });
  // Działanie użytkownika poza blokiem i oknem punktu kończy pamięć fokusu bloku (jak rememberFocusHint gospodarza):
  // fokus, wskazanie, klawisz, kółko i przesunięcie palcem. Klik w tekst zostawia fokus na body bez focusin — stąd też
  // pointerdown i keydown. Każde działanie użytkownika (gdziekolwiek) zapisuje też swój czas: po nim blok nie przewija
  // strony, nie zabiera fokusu z <body> i nie powtarza urwanego komunikatu (mozePrzewinac, rysuj, urwany, ponowienieZbedne).
  // Wyjście fokusu z dokumentu do powłoki app.html albo innej ramki (blur okna, gdy dokument szczytowy ma fokus) liczy się
  // tak samo. Całe okno przeglądarki w tle (blur okna, dokument szczytowy bez fokusu) — nie: to nie działanie na stronie;
  // oknoWTle trwa do powrotu fokusu do okna (maFokus, slyszalny).
  function dzialaniePoza(event) {
    if (event.type !== 'focusin' && event.isTrusted !== false) ostatnieDzialanie = Date.now();
    if (!pamiecFokusu) return;
    var t = event.target, wBloku = false;
    bloki.forEach(function (c) { if (c.slot && c.slot.contains(t)) wBloku = true; });
    if (!wBloku && !(okno && okno.dialog.contains(t))) pamiecFokusu = null;
  }
  ['focusin', 'pointerdown', 'keydown'].forEach(function (nazwa) { d.addEventListener(nazwa, dzialaniePoza, true); });
  ['wheel', 'touchmove'].forEach(function (nazwa) { d.addEventListener(nazwa, dzialaniePoza, { capture: true, passive: true }); });
  w.addEventListener('blur', function (event) {
    if (event.target !== w) return;
    if (szczytMaFokus()) { oknoWTle = false; ostatnieDzialanie = Date.now(); pamiecFokusu = null; }
    else oknoWTle = true;
  });
  w.addEventListener('focus', function (event) { if (event.target === w) oknoWTle = false; });
  w.addEventListener('vilda:user-state-cleared', zatrzymajWszystko);
  d.addEventListener('vilda:user-state-cleared', zatrzymajWszystko);
  function obserwujSejf() {
    var V = w.VildaVault;
    if (!V || typeof V.onLock !== 'function' || obserwowaneSejfy.has(V)) return;
    obserwowaneSejfy.add(V);
    try { V.onLock(zatrzymajWszystko); } catch (e) { obserwowaneSejfy.delete(V); }
  }
  // Zmiana pacjenta: stan innych pacjentów znika, otwarte okno zamyka się bez zapisu (S12).
  d.addEventListener('vilda:patient-loaded', function (event) {
    var det = event && event.detail, pid = det && det.patientId ? String(det.patientId) : null;
    if (det && det.source === 'save' && (!pid || !okno || pid === okno.K.pid)) return;
    [pokazWszystkie, uwagi, przebudowy].forEach(function (m) { Array.from(m.keys()).forEach(function (k) { if (k !== pid) m.delete(k); }); });
    if (pamiecFokusu && pamiecFokusu.pid !== pid) pamiecFokusu = null;
    Array.from(wyniki.keys()).forEach(function (k) { if (wyniki.get(k).K.pid !== pid) wyniki.delete(k); });
    if (okno) zamknijWymuszone(okno, false);
  });
  ['vilda:state-restored', 'vilda:persist-restored'].forEach(function (nazwa) {
    d.addEventListener(nazwa, function () { if (okno) zamknijWymuszone(okno, false); });
  });
  d.addEventListener('vilda:home-encounter-changed', function () {
    // Odmowa albo limit odczytu najnowszej wizyty obowiązuje do zmiany wizyty: ponowne otwarcie (każda zmiana wysyła to
    // zdarzenie) czyta ją od nowa. Nie przy samym rysowaniu — trwała odmowa dałaby pętlę odczyt → odmowa → rysuj.
    var bylBlad = false;
    najnowsze.forEach(function (x, k) { if (x.stan === 'blad') { najnowsze.delete(k); bylBlad = true; } });
    if (bylBlad && bloki.size) zaplanujRysowanie();
    var o = okno;
    if (!o) return;
    var st = stanWizyty(o.K.pid);
    if (pacjentKarty() !== o.K.pid) zamknijWymuszone(o, false);
    else if (st.visitId !== o.K.visitId || st.mode !== o.K.mode || st.busy) zamknijWymuszone(o, true);
  });
  w.addEventListener('storage', function (event) {
    if (okno && (!event || event.key === 'vildaCurrentPatientId' || event.key === null) && pacjentKarty() !== okno.K.pid) zamknijWymuszone(okno, false);
  });
  w.addEventListener('pagehide', function () { if (okno) zamknijWymuszone(okno, false); });
  // Pomiar wizyty zmienia się w Analizie bez zdarzenia wizyty — stan bloku przelicza się przy polach pomiaru.
  var POLA_POMIARU = { height: 1, weight: 1, advBoneAge: 1, age: 1, ageMonths: 1 };
  function zmianaPomiaru(event) {
    var t = event && event.target;
    if (t && t.id && POLA_POMIARU[t.id] === 1 && bloki.size) zaplanujRysowanie();
  }
  d.addEventListener('input', zmianaPomiaru, true);
  d.addEventListener('change', zmianaPomiaru, true);
  ['vilda:intake-restore-readiness', 'vilda:dob-restored'].forEach(function (nazwa) {
    d.addEventListener(nazwa, function () { if (bloki.size) zaplanujRysowanie(); });
  });

  function zamknijOknoPubliczne(patientId) {
    if (!okno || patientId != null && okno.K.pid !== patientId) return;
    zamknijWymuszone(okno, false);
  }

  w.VildaGhPunktyKarta = Object.freeze({
    wersja: 2,
    renderInto: renderInto,
    zamknijOkno: zamknijOknoPubliczne,
    model: Object.freeze({
      TEKSTY: TEKSTY,
      DECYZJE: DECYZJE,
      porzadek: porzadek,
      wierszListy: wierszListy,
      miara: miara,
      punktyLeczenia: punktyLeczenia,
      stanDzialan: stanDzialan,
      rodzajeKroku1: rodzajeKroku1,
      domyslneFormularza: domyslneFormularza,
      komunikatPoZapisie: komunikatPoZapisie,
      kluczPomiaru: kluczPomiaru,
      pomiarZSnapshotu: pomiarZSnapshotu,
      rozniSiePomiarem: rozniSiePomiarem,
      // Rata 3 (wersja 2).
      pomiarZPol: pomiarZPol,
      rodzajeWsteczne: rodzajeWsteczne,
      domyslneWstecznego: domyslneWstecznego,
      domyslneEdycji: domyslneEdycji,
      programEdycji: programEdycji,
      odciskPunktu: odciskPunktu,
      rownaLista: rownaLista,
      ocenWstecznego: ocenWstecznego,
      ocenEdycji: ocenEdycji,
      ocenUsuniecia: ocenUsuniecia,
      wierszPacjenta: wierszPacjenta,
      wierszeHistorii: wierszeHistorii,
      zbudujPoprawke: zbudujPoprawke,
      komunikatPoZmianie: komunikatPoZmianie,
      tekstPotwierdzenia: tekstPotwierdzenia,
      tekstyWstecznego: tekstyWstecznego
    })
  });
})(typeof window !== 'undefined' ? window : null);
