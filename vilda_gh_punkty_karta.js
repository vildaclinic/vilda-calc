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
 * gospodarz w ctx.points(). W zakładce „Punkty leczenia” karty leczenia GH (ctx.zakladka; decyzje właściciela 2026-12-09,
 * makieta Z1–Z6) tytuł bloku jest tylko dla czytnika, a linia „N punktów leczenia · najnowsze na górze” — fokusem
 * zapasowym. Style: klasy vpt-ghp-* w vilda_patient_treatment_ui.css (bez stylów wpisanych w elementy).
 *
 * API: renderInto(slot, ctx) → { destroy, isEditing, requestClose }; zamknijOkno(patientId?); czekaFokus(patientId); model (funkcje czyste dla
 * testów). Rejestr: docs/clinical/ALGORITHMS.md, P-GH-PUNKTY-KARTA.
 *
 * Wersja 2 (P-GH-DO-KARTY etap 4a, rata 3; decyzje właściciela 2026-12-03 — wszystkie warianty zalecane; makieta R1,
 * R5, R9–R12): punkt wsteczny, edycja i usuwanie punktu, także w „Tylko odczyt” najnowszej wizyty. Model (bez DOM):
 * pomiarZPol (przecinek dziesiętny przez VildaGhPunktZWiersza.liczba, zanim wartość trafi do VildaGhPunkty), rodzajeWsteczne,
 * domyslneWstecznego, domyslneEdycji i programEdycji (reguły programu monitora DocPro 1:1, P-GH-PROGRAM-EDYCJA), ocenWstecznego
 * (sprawdzRodzaj), ocenEdycji (sprawdzRodzaj z pomin + sprawdzZmiane), ocenUsuniecia (sprawdzUsuniecie), jeden punkt na
 * miesiąc wieku (decyzja 4), odcisk punktu i równość list (jak gospodarz), wierszPacjenta i zbudujPoprawke (ładunek poprawki
 * najnowszej wizyty: operacja liczona na liście wiersza, zmienia się ghTherapyPoints i kopie pomiaru punktu), kolizjaPomiaru
 * (decyzja właściciela 2026-12-04, 12 A: punkt w miesiącu wieku z innym pomiarem — odmowa), kopiaPunktu, prawdziwyPomiar,
 * planKopii i lustraPomiaru (10 A: kopia pomiaru punktu w historii pomiarów — intake.history — poprawiana
 * w tym samym zapisie, jedna reguła dla obu kanałów), wierszeHistorii („Wybierz z historii pomiarów” z zapisanych
 * wizyt pacjenta), komunikatPoZmianie, tekstPotwierdzenia, tekstyWstecznego, tekstUsuniecia (każda odmowa usunięcia
 * — „Nie usunięto:”, decyzja P-7); stanDzialan dokłada stan „zmian” (wsteczny,
 * „Edytuj”, usuwanie) i kanał zapisu ('wizyta' | 'poprawka'). Bez nowych wzorów i progów.
 * Blok: „Dodaj punkt wsteczny” przed „Dodaj punkt z tej wizyty”, ostatnia kolumna z „Edytuj” (na wąskim bloku i telefonie
 * link na końcu drugiej linii), notka R5 (od 2026-12-05 bez linków „Nowa wizyta” / „Edytuj wizytę z …” — decyzja
 * właściciela: powielały przyciski nagłówka Gabinetu), ostrzeżenie o powtórzonym identyfikatorze; fokus po kluczu punktu (dataset, nie
 * selektor). Okno (ten sam dialog co rata 2): tryby 'wsteczny' (R9; telefon — arkusz R12) i 'edycja' (R10) z potwierdzeniem
 * usunięcia w miejscu stopki (R11); na telefonie (decyzje właściciela 2026-12-04) pole „Program” z samym kodem programu
 * i imię pacjenta w małym tekście nagłówka arkusza (przebudowa okna przy przejściu przez 600 px). Okno czyta przy
 * otwarciu zapisane wizyty pacjenta (dane reguł 10 A i 12 A; zapis i prośba o usunięcie czekają na nie z aria-busy,
 * a zamknięcie okna — nie). Kanał „wizyta”: lista robocza (VildaGhPunkty.zapisz), kopie pomiaru
 * w danych okna Startu (lustraWizyty, w tym samym kroku), rejestr własnych zmian dla
 * gospodarza (wlasneZmiany) i aktor zapisu wizyty z listą zmian rejestrowany przy zamknięciu okna; po zapisie wizyty lista
 * zapisanego wiersza porównywana z listą Karty. Kanał „poprawka” („Tylko odczyt” najnowszej wizyty): odczyt wizyt pacjenta
 * okna, ładunek z wiersza sejfu (zbudujPoprawke), VildaVault.updateSnapshotPayload z expectedVisit (poprawka w miejscu,
 * łańcuch rewizji przy „Zapisz i dodaj kolejny”; blokada pacjenta zajęta — „Czekam — …” w statusie okna), tożsamość okna
 * przed zapisem, po każdym await i pod blokadą sejfu; po zamknięciu okna przeładowanie pokazanej wizyty
 * (VildaHomeGabinet.openOverview('treatment') przed VildaHomeEncounter.load(…, 'restore', dokładna rewizja)) i wynik
 * w bloku; ponowienie wyłącznie po kliknięciu; okno zamknięte przez gospodarza w trakcie zapisu — wynik z odczytu wiersza
 * wizyty i komunikat w bloku tego samego pacjenta (ustalPrzerwana); Karta tej wizyty poza ekranem (inny panel powłoki) —
 * wynik z ponowieniem w bloku. „Wybierz z historii pomiarów” (okno punktu wstecznego, oba kanały): wiersze z zapisanych
 * wizyt pacjenta okna (wierszeHistorii); błąd odczytu — własny tekst. Powłoka app.html: wpis historii okna zwalniany bez
 * cofania nowszego wpisu powłoki (wpisHistorii), status bloku bez ogłaszania pod inną powierzchnią powłoki.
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
    // Pacjent leczony wcześniej (decyzje L 1–12, 2026-12-11; makieta etapu 4c, L2): pierwszy punkt z pomiarem tej wizyty może
    // być Kontynuacją — Włączenie i wcześniejsze punkty lekarz dopisuje potem przez „Dodaj punkt wsteczny” (jak w DocPro).
    startOpisZKontynuacja: 'Pierwszy punkt kursu z pomiarem tej wizyty: „Włączenie leczenia” albo — gdy pacjent był już leczony wcześniej — „Kontynuacja leczenia”.',
    kontynuuj: 'Kontynuuj leczenie z tej wizyty',
    kontynuacjaPierwsza: 'Pacjent był leczony wcześniej (np. w innym ośrodku). Włączenie leczenia i wcześniejsze punkty dopiszesz potem przez „Dodaj punkt wsteczny”.',
    // ZM 1 (decyzja właściciela 2026-12-11, makieta etapu 4c, WK2 i WK6 w. 1): dopisek do kontynuacjaPierwsza z wiekiem
    // pomiaru tej wizyty — jeden punkt na wiek, więc Włączenie w tym samym wieku to „Włącz leczenie z tej wizyty”.
    kontynuacjaTenSamWiek: function (wiek) {
      return 'Jeśli leczenie włączono, gdy pacjent miał ' + wiek + ', czyli tyle samo co w tej wizycie, zamknij okno i wybierz „Włącz leczenie z tej wizyty”, a dawkę z innego ośrodka zapisz w notatce.';
    },
    kursBezWlaczenia: 'Kurs bez „Włączenia leczenia”. Gdy znasz początek leczenia, dopisz go przez „Dodaj punkt wsteczny”.',
    // L 8 (decyzja właściciela 2026-12-12; makieta etapu 4c, WK11): „Edytuj” Włączenia kursu z innymi punktami na Kontynuację —
    // linia pod polem „Rodzaj punktu” i linia stanu po zapisie.
    wlaczenieNaKontynuacje: 'To Włączenie stanie się Kontynuacją, a kurs zostanie bez „Włączenia leczenia”. Prawdziwy początek leczenia dopisz potem przez „Dodaj punkt wsteczny”.',
    zapisanoNaKontynuacje: function (wiek) {
      return 'Zapisano zmianę punktu z ' + wiek + ': to teraz Kontynuacja leczenia. Dopisz Włączenie przez „Dodaj punkt wsteczny”.';
    },
    najnowsze: 'najnowsze na górze',
    pokazWszystkie: 'pokaż wszystkie',
    pokazMniej: 'pokaż mniej',
    // 4c-3 (decyzja 5): wiek kostny punktu pod pomiarem — „wiek kostny 12,0 l.”.
    wiekKostnyPunktu: function (lata) { return 'wiek kostny ' + lata + ' l.'; },
    // P-WIEK-KOSTNY-ODCZYT: wiek kostny pomiaru, którego punkt sam nie ma; odmowa okna; pomiar z punktem w „Wybierz z historii”.
    zrodloWieku: Object.freeze({ historia: 'z historii pomiarów', wizyta: 'z tej wizyty' }),
    wiekKostnyZakres: 'Wiek kostny musi być większy od 0 i nie większy niż 20 lat.',
    zajetyPomiar: function (wiek) { return 'Ten pomiar ma już punkt leczenia GH w wieku ' + wiek; },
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
    // V (decyzja właściciela 2026-12-10, makieta V3 p. 3): miesiąc wieku zajęty przez punkt dodany wcześniej (albo
    // powiązanie z wizytą nieznane) — przycisk „Dodaj punkt z tej wizyty” nieaktywny z tym powodem.
    // Brzmienie z konkretnym wiekiem (decyzja właściciela 2026-12-11, WK6 w. 4).
    zajetyWczesniej: function (wiek) { return 'W wieku ' + wiek + ' pacjent ma już punkt leczenia GH z wcześniejszej wizyty.'; },
    // ZM 2 (decyzja właściciela 2026-12-11, WK2 i WK6 w. 2): „Dodaj punkt wsteczny” z rodzajem Włączenie w wieku Kontynuacji,
    // która jest pierwszym punktem kursu — tylko w tym przypadku zmiana rodzaju tej Kontynuacji („Edytuj”) pomaga.
    zajetyKontynuacja: function (wiek, zTejWizyty) {
      return 'W wieku ' + wiek + ' pacjent ma już Kontynuację ' + (zTejWizyty ? 'z tej wizyty' : 'z wcześniejszej wizyty')
        + '. Jeśli leczenie włączono w tym wieku, zmień ją na Włączenie: Edytuj › Rodzaj punktu.';
    },
    pomiarRozny: 'Pomiar wizyty różni się od punktu leczenia z tej wizyty. Popraw punkt przez „Edytuj”.',
    zamknietoZmiana: 'Formularz punktu zamknięto, bo zmieniła się wizyta. Nic nie zapisano.',
    // 5a (decyzja E5 9, makieta E5-8): skok do punktu (Terminarz, Notatki, Start), którego nie ma już na liście bloku.
    skokBrak: 'Tego punktu leczenia nie ma już na liście — mógł zostać usunięty albo unieważniony.',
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
    zapiszKontynuacje: 'Zapisz Kontynuację',
    potwierdzZamkniecie: 'Masz niezapisane zmiany. Odrzucić je i zamknąć formularz?',
    pomiarZmieniony: 'Pomiar wizyty się zmienił. Sprawdź dane w oknie i zapisz ponownie.',
    // Wynik zapisu wizyty (decyzja 5).
    zapisano: function (nazwa, wiek, dawka) { return 'Zapisano punkt „' + nazwa + '” (' + wiek + (dawka ? ', ' + dawka : '') + ').'; },
    przelicza: ' Wskaźniki przeliczą się po zakończeniu wizyty.',
    przeliczone: ' Wskaźniki przeliczone.',
    bladWizyty: 'Punkt jest w tej wizycie, ale wizyty nie zapisano. Użyj „Zapisz zmiany”.',
    // Wiersz 6, gdy lista robocza nie ma żadnego punktu wersji pokazanej (np. w DocPro usunięto wszystkie jej punkty);
    // tekst wykonawcy przyjęty przez właściciela 2026-12-04.
    // 5a (decyzja E5 10, makieta E5-8): bez „w DocPro”.
    innaLista: 'Lista punktów leczenia różni się od zapisanej w tej wizycie. Punkt dodasz po „Zakończ wizytę”.',

    // ---- Rata 3 (P-GH-PUNKTY-KARTA, rata 3; makieta R1, R5, R9–R12; decyzje właściciela 2026-12-03, P-1…P-8) ----
    // Blok: „Tylko odczyt” (R5) i przyciski działań.
    dodajWsteczny: 'Dodaj punkt wsteczny',
    dodajWstecznyKrotko: 'Punkt wsteczny',
    zmianyTeraz: 'Punkt wsteczny i edycję możesz zrobić teraz.',
    starszaOdczyt: 'Punkt wsteczny i edycję zrobisz w najnowszej wizycie.',
    zmienionaGdzieIndziej: 'Ta wizyta zmieniła się w innym miejscu. Otwórz ją ponownie z historii, aby dodać albo poprawić punkt.',
    bladNajnowszej: 'Nie można teraz sprawdzić, czy to najnowsza wizyta. Otwórz ją ponownie z historii.',
    edytuj: 'Edytuj',
    edytujPunkt: function (nazwa, wiek) { return 'Edytuj punkt „' + nazwa + '”, ' + wiek; },
    // Okno punktu wstecznego (R9; telefon R12). Teksty otwartej wizyty — decyzja właściciela P-4. Telefon (decyzja
    // 2026-12-04): podtytuł z imieniem pacjenta — podtytulWstecznyWizyta w obu kanałach, edycja — podtytulEdycji.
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
    regulaRodzaju: 'Rodzaj sprawdzany według wieku punktu.',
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
    // Decyzja właściciela 2026-12-04, 10 A: zdanie paska potwierdzenia, gdy z punktem zniknie też kopia jego pomiaru
    // w historii pomiarów (intake.history) — liczby jak w liście punktów („142,0 cm”).
    pomiarZniknie: function (wzrost, masa, wiek) { return 'Pomiar ' + wzrost + ' cm, ' + masa + ' kg z ' + wiek + ' zniknie też z historii pomiarów.'; },
    // Decyzja właściciela 2026-12-04, 12 A: punkt w miesiącu wieku z innym pomiarem. Okno punktu wstecznego, pomiar z listy
    // „Wybierz z historii pomiarów” — tekst zatwierdzony; pozostałe przypadki (edycja, wiersze spoza listy) — wariant
    // wykonawcy do akceptacji właściciela w PR.
    // Brzmienie z konkretnym wiekiem (decyzja właściciela 2026-12-11, WK6 w. 5–7).
    kolizjaZHistorii: function (wiek, wzrost, masa) { return 'W wieku ' + wiek + ' pacjent ma już pomiar ' + wzrost + ' cm, ' + masa + ' kg. Wybierz go z historii pomiarów albo zmień wiek.'; },
    kolizjaWpisz: function (wiek, wzrost, masa) { return 'W wieku ' + wiek + ' pacjent ma już pomiar ' + wzrost + ' cm, ' + masa + ' kg. Wpisz te same wartości albo zmień wiek.'; },
    // 12 A: w miesiącu wieku są już co najmniej dwa różne pomiary — żaden wybór wartości nie usunie odmowy (wybór jednego
    // koliduje z drugim), zostaje zmiana wieku. Wariant wykonawcy do akceptacji właściciela w PR.
    kolizjaRozne: function (wiek, wzrost1, masa1, wzrost2, masa2) {
      return 'W wieku ' + wiek + ' pacjent ma już dwa różne pomiary: ' + wzrost1 + ' cm, ' + masa1 + ' kg oraz ' + wzrost2 + ' cm, ' + masa2 + ' kg. Zmień wiek.';
    },
    // Wartości punktu spoza danych programów (RW-12) i dawka edycji przy innym schemacie (T19).
    zapisanyWPunkcie: function (wartosc) { return wartosc + ' (zapisany w punkcie)'; },
    innySchematEdycji: 'Wpisz dawkę podawaną. Ten punkt ma inny albo nieznany schemat dawki niż wybrany preparat, więc jej nie przenosimy.',
    programPusty: 'Wybierz program i preparat.',
    // Edycja punktu zapisanego bez rodzaju W/K/Z (dawne dane): lista „Rodzaj punktu” bez wyboru, a inne pola poprawne.
    // DocPro też zapisuje edycję tylko z rodzajem z przycisku W/K/Z. Tekst wykonawcy przyjęty przez właściciela 2026-12-04.
    wybierzRodzaj: 'Wybierz rodzaj punktu.',
    // Wynik zmiany listy w bloku (decyzja 5): edycja, usunięcie, kilka punktów; błąd zapisu wizyty po edycji i usunięciu.
    zapisanoZmiany: function (nazwa, wiek, dawka) { return 'Zapisano zmiany punktu „' + nazwa + '” (' + wiek + (dawka ? ', ' + dawka : '') + ').'; },
    usunieto: function (nazwa, wiek) { return 'Usunięto punkt „' + nazwa + '” (' + wiek + ').'; },
    zapisanoKilka: function (n, nazwa, wiek) { return 'Zapisano ' + punktyLeczenia(n) + ' (ostatni: „' + nazwa + '”, ' + wiek + ').'; },
    bladWizytyZmiana: 'Zmiana punktu jest w tej wizycie, ale wizyty nie zapisano. Użyj „Zapisz zmiany”.',
    bladWizytyUsuniecie: 'Usunięcie punktu jest w tej wizycie, ale wizyty nie zapisano. Użyj „Zapisz zmiany”.',
    // Błąd zapisu wizyty po kilku zmianach z jednego okna („Zapisz i dodaj kolejny”; KR-10: wariant „dla kilku zmian”).
    // Tekst wykonawcy przyjęty przez właściciela 2026-12-04 (ustalenia A9 podają tylko warianty edycji i usunięcia).
    bladWizytyKilka: 'Zmiany punktów są w tej wizycie, ale wizyty nie zapisano. Użyj „Zapisz zmiany”.',
    // Kanał „poprawka” (Tylko odczyt najnowszej wizyty): odmowy w oknie i przeładowanie po zamknięciu okna (sonda K0, C1).
    poprawkaRewizja: 'Nie zapisano: wizyta zmieniła się w innym miejscu (inna karta albo urządzenie). Zamknij okno i otwórz wizytę ponownie z historii.',
    poprawkaBlokada: 'Nie zapisano: trwa inny zapis danych tego pacjenta. Spróbuj za chwilę.',
    poprawkaLista: 'Nie zapisano: lista punktów zmieniła się od otwarcia okna. Zamknij okno i sprawdź listę.',
    punktZmieniony: 'Nie zapisano: ten punkt zmienił się od otwarcia okna. Zamknij okno i otwórz edycję ponownie.',
    poprawkaBlad: 'Nie zapisano punktu leczenia. Spróbuj ponownie.',
    poprawkaBezOdswiezenia: 'Zapisano poprawkę. Otwórz wizytę ponownie, aby zobaczyć zmiany.',
    odswiezamWidok: 'Odświeżam widok wizyty…',
    // Ponowienie przeładowania widoku po poprawce zapisanej bez odświeżenia (C1 p. 6: wyłącznie po kliknięciu lekarza).
    // Tekst wykonawcy przyjęty przez właściciela 2026-12-04.
    odswiezWidok: 'Odśwież widok wizyty',
    // Usunięcie, po którym lista otwartej wizyty byłaby pusta (sonda K0, C3; decyzja właściciela 11 A z 2026-12-04 —
    // nieaktywne przy DECYZJE.usuwanieOstatniegoWWizycie = false; od P-GH-PUSTA-LISTA-WIZYTA przełącznik jest true, więc
    // tekst zostaje tylko dla wariantu false). Od R-01 (2026-12-07) „Tylko odczyt” nie ma zmian punktów, więc tekst nie odsyła
    // już tam (dawniej: „Ostatni punkt usuniesz po zakończeniu wizyty, w „Tylko odczyt”.”). Tekst wykonawcy z 2026-12-07.
    ostatniWWizycie: 'Jedynego punktu na liście nie usuniesz. Możesz poprawić jego dane w tym oknie.',
    // Zapisany wiersz wizyty ma inną listę punktów niż ostatnia lista zapisana przez Kartę w tej wizycie (sonda K0, C3;
    // decyzja 11 A z 2026-12-04). Tekst wykonawcy przyjęty przez właściciela 2026-12-04.
    zapisBezZmiany: 'Wizyta zapisała się bez zmiany punktów. Sprawdź listę i wprowadź zmianę ponownie.',
    // Odmowy usunięcia (decyzja właściciela P-7, ustalenia A6: KAŻDA odmowa usunięcia widoczna dla lekarza zaczyna się od
    // „Nie usunięto:”): warianty tekstów kanałów zapisu, które nie zaczynają się od „Nie zapisano:” albo mówią o dodawaniu
    // punktu (tekstUsuniecia). Teksty wykonawcy przyjęte przez właściciela 2026-12-04.
    odmowyUsuniecia: Object.freeze({
      blad: 'Nie usunięto: nie udało się zapisać zmiany. Spróbuj ponownie.',
      bladListy: 'Nie usunięto: przeglądarka nie zapisała listy punktów. Spróbuj ponownie.',
      innaLista: 'Nie usunięto: lista punktów tej wizyty zmieniła się w innym miejscu. Zamknij okno i sprawdź listę.',
      zablokowana: 'Nie usunięto: nie można teraz potwierdzić otwartej wizyty. Otwórz formularz ponownie.',
      brakModulow: 'Nie usunięto: aplikacja nie wczytała się w całości. Odśwież stronę.',
      // R-01 (2026-12-07): bez odesłania do „Tylko odczyt”; tekst wykonawcy do akceptacji właściciela w PR.
      ostatniWWizycie: 'Nie usunięto: jedynego punktu na liście nie można usunąć.'
    }),
    // Zapis poprawki („Tylko odczyt”) przerwany zamknięciem okna przez gospodarza (przebudowa Karty, odtworzenie wspólnego
    // stanu — np. przejście do bazy pacjentów z DocPro w powłoce): wynik ustala odczyt wiersza wizyty (ustalPrzerwana).
    // Teksty wykonawcy przyjęte przez właściciela 2026-12-04.
    przerwanyNiezapisany: 'Nie zapisano punktu leczenia: widok karty odświeżył się w trakcie zapisu. Sprawdź listę i wprowadź zmianę ponownie.',
    przerwanyNieusuniety: 'Nie usunięto: widok karty odświeżył się w trakcie zapisu. Sprawdź listę i usuń punkt ponownie.',
    przerwanyNieWiadomo: 'Nie wiadomo, czy zmiana punktu leczenia się zapisała: widok karty odświeżył się w trakcie zapisu. Sprawdź listę.',
    // „Wybierz z historii pomiarów”: błąd odczytu wizyt pacjenta (inny tekst niż brak pomiarów). Tekst wykonawcy przyjęty
    // przez właściciela 2026-12-04.
    bladHistorii: 'Nie udało się odczytać historii pomiarów. Spróbuj ponownie.',
    // Kanał „poprawka”: blokada pacjenta zajęta (zapis tego pacjenta w innej karcie albo panelu; sejf czeka najwyżej 30 s) —
    // istniejący tekst aplikacji (vilda_data_import_export.js i vilda_auth_ui.js, P-ZAPISY-DWIE-KARTY), w statusie okna.
    czekamNaZapis: 'Czekam — ten pacjent jest zapisywany w innej karcie',
    // Lista „Rodzaj punktu” w edycji punktu zapisanego bez rodzaju W/K/Z (dawne dane): opcja bez wyboru.
    rodzajBrak: '—',

    // ---- Krok 3 (R-02, decyzje właściciela 2026-12-08; makieta https://claude.ai/artifact/GAyoSwk8cXmsNwt125cxhZ, U1–U6,
    // T1–T3): punkt z wcześniejszej wizyty unieważnia się z wymaganą przyczyną, punkt z tej wizyty usuwa jak dotąd ----
    uniewaznijPunkt: 'Unieważnij punkt',
    nieUniewazniaj: 'Nie unieważniaj',
    potwierdzUniewaznienieEtykieta: 'Potwierdź unieważnienie',
    potwierdzUniewaznij: function (nazwa, wiek) { return 'Unieważnić punkt „' + nazwa + '”, ' + wiek + '?'; },
    // Zdanie paska (U2): w nowej wizycie „…przeliczą się po zakończeniu wizyty.”, w edycji wizyty „…zostaną przeliczone.”.
    uniewaznienieSkutek: function (poZakonczeniu) {
      return 'Punkt zostanie na liście przekreślony i przestanie liczyć się do wskaźników — '
        + (poZakonczeniu ? 'przeliczą się po zakończeniu wizyty.' : 'zostaną przeliczone.') + ' Przyczyna zapisze się w Notatkach.';
    },
    // Telefon (U2 telefon): krótsze zdanie paska.
    uniewaznienieSkutekKrotko: 'Zostanie na liście przekreślony i przestanie liczyć się do wskaźników. Przyczyna zapisze się w Notatkach.',
    // 10 A przy unieważnieniu (decyzja A z 2026-12-08: kopia pomiaru znika jak przy usunięciu).
    pomiarZniknieUniewaznienie: function (wzrost, masa, wiek) { return 'Pomiar ' + wzrost + ' cm, ' + masa + ' kg z ' + wiek + ' zniknie z historii pomiarów.'; },
    przyczynaLegenda: 'Przyczyna unieważnienia (wymagana)',
    przyczynaLegendaKrotko: 'Przyczyna (wymagana)',
    przyczyny: Object.freeze({ omylkowy: 'Wpis omyłkowy', zdublowany: 'Punkt zdublowany', inna: 'Inna przyczyna' }),
    opiszPrzyczyne: 'Opisz przyczynę',
    // Odmowy unieważnienia — każda zaczyna się od „Nie unieważniono:” (jak „Nie usunięto:”, decyzja P-7). Teksty wykonawcy
    // (pola przyczyny, zapis notatki, punkt z tej wizyty) do akceptacji właściciela w PR; konflikt — makieta (decyzja D).
    odmowyUniewaznienia: Object.freeze({
      przyczyna: 'Nie unieważniono: wybierz przyczynę unieważnienia.',
      opis: 'Nie unieważniono: opisz przyczynę unieważnienia.',
      konflikt: 'Nie unieważniono: w tej wizycie zapisano już unieważnienie tego punktu z inną przyczyną — jest w Notatkach. Wybierz tę samą przyczynę.',
      notatka: 'Nie unieważniono: nie udało się zapisać przyczyny w Notatkach. Spróbuj ponownie.',
      zTejWizyty: 'Nie unieważniono: ten punkt dodano w tej wizycie. Zamknij okno i otwórz edycję ponownie.',
      // Reguła kursów bez zmian (VildaGhPunkty.sprawdzUsuniecie, kurs bez Włączenia) — wariant tekstu dla unieważnienia.
      kursBezWlaczenia: 'Nie unieważniono: to jedyne „Włączenie leczenia” kursu, który ma inne punkty. Popraw je w edycji albo najpierw unieważnij pozostałe punkty kursu.'
    }),
    // Odmowa usunięcia punktu z wcześniejszej wizyty (obrona w głąb — przycisk okna jest wtedy „Unieważnij punkt”).
    usuniecieWczesniejszego: 'Nie usunięto: ten punkt jest z wcześniejszej wizyty — unieważnij go.',
    uniewazniono: function (nazwa, wiek) { return 'Unieważniono punkt „' + nazwa + '” (' + wiek + '). Przyczyna zapisana w Notatkach.'; },
    bladWizytyUniewaznienie: 'Unieważnienie punktu jest w tej wizycie, ale wizyty nie zapisano. Użyj „Zapisz zmiany”.',
    // Lista (U3, T2): wiersz przekreślony ze znaczkiem i druga linia; liczba w metryce.
    uniewazniony: 'Unieważniony',
    liczbaUniewaznionych: function (n) {
      var t = n % 100, j = n % 10;
      return n + (n === 1 ? ' unieważniony' : j >= 2 && j <= 4 && (t < 12 || t > 14) ? ' unieważnione' : ' unieważnionych');
    },
    liniaUniewaznienia: function (data) { return 'Unieważniono ' + data + ' · Przyczyna: '; },
    zobaczWNotatkach: 'zobacz w Notatkach',
    // Notatka (U4): tytuł, trzy linie dla lekarza, czwarta — znacznik dla programu (Notatki jej nie pokazują).
    notatkaTytul: function (wiek) { return 'Unieważniono punkt leczenia GH — ' + wiek; },
    notatkaWizyta: function (data) { return 'Unieważniono w wizycie ' + data + '. Punkt nie liczy się do wskaźników leczenia; zostaje w zapisie wcześniejszej wizyty.'; },
    // Naprawa listy punktów w Karcie (decyzje M 1–12, 2026-12-11; makieta etapu 4c, M2–M4). Uszkodzone wpisy: dymek
    // nieaktywnych przycisków w otwartej wizycie w Gabinecie (M 9; poza nią — VildaGhPunktZWiersza.TEKSTY.naprawa), ostrzeżenie
    // w Karcie w oknie i bez otwartej wizyty (M 8) i linia po usunięciu (M 3).
    usunPrzyciskiem: function (n, przycisk) { return 'Usuń ' + (n === 1 ? 'go' : 'je') + ' przyciskiem „' + przycisk + '” pod ostrzeżeniem.'; },
    usunietoUszkodzone: function (n) { return 'Usunięto ' + n + ' ' + formaWpisow(n) + ' bez danych. Pozostałe punkty się nie zmieniły.'; },
    // Powtórzony identyfikator (M 4–5): ostrzeżenie z wiekiem punktów (porządek listy — najnowsze na górze), dopisek w ich
    // wierszach, przycisk i linia po naprawie. wGabinecie — naprawa w tej wizycie; inaczej, gdzie ją zrobić (M 8).
    powtorzoneOstrzezenie: function (wieki, wGabinecie) {
      return (wieki.length === 2 ? 'Dwa punkty na liście (' + wieki[0] + ' i ' + wieki[1] + ') mają ten sam identyfikator'
        : 'Punkty na liście (' + listaWiekow(wieki) + ') mają powtórzone identyfikatory')
        + ', więc nie da się ich bezpiecznie edytować ani usuwać. '
        + (wGabinecie ? 'Napraw identyfikatory — dane punktów się nie zmienią.' : 'Naprawisz je w Karcie pacjenta w Gabinecie, w otwartej wizycie.');
    },
    naprawIdentyfikatory: 'Napraw identyfikatory',
    tenSamId: 'ten sam identyfikator',
    naprawionoId: function (kopie, nowe) {
      var zdania = [];
      if (kopie.length) zdania.push(kopie.length === 1 ? 'Usunięto powtórzoną kopię punktu ' + zKropka(kopie[0])
        : 'Usunięto powtórzone kopie punktów ' + zKropka(listaWiekow(kopie)));
      if (nowe.length) zdania.push('Naprawiono identyfikatory: ' + (nowe.length === 1 ? 'punkt ' + nowe[0] + ' ma nowy identyfikator.'
        : 'punkty ' + listaWiekow(nowe) + ' mają nowe identyfikatory.') + ' Dane punktów się nie zmieniły.');
      return zdania.join(' ');
    },
    // Błąd zapisu wizyty po naprawie (tekst wykonawcy — wzór bladWizytyUsuniecie).
    bladWizytyNaprawa: 'Naprawa listy punktów jest w tej wizycie, ale wizyty nie zapisano. Użyj „Zapisz zmiany”.',
    // WK 4 (decyzje właściciela 2026-12-12; makieta etapu 4c, WK8, WK9, WK12): punkty leczenia w jednym wieku — ostrzeżenie nad
    // listą, dopisek w wierszach, przycisk i okno „Połącz punkty leczenia”, linia stanu po połączeniu.
    tenSamWiek: 'ten sam wiek',
    laczenieOstrzezenie: function (wiek, liczba, rodzaje, dwaKursy, wGabinecie) {
      return 'W wieku ' + wiek + ' pacjent ma ' + liczba + ' leczenia GH: ' + rodzaje + '. '
        + (dwaKursy ? 'To dwa kursy w jednym wieku — zmień wiek jednego z punktów przez „Edytuj”.'
          : 'Karta pokazuje dawkę i preparat tylko z jednego z nich — połącz je w jeden punkt.')
        + (wGabinecie ? '' : (dwaKursy ? ' Poprawisz go w Karcie pacjenta w Gabinecie, w otwartej wizycie.'
          : ' Połączysz je w Karcie pacjenta w Gabinecie, w otwartej wizycie.'));
    },
    polaczPrzycisk: function (wiek) { return 'Połącz punkty z ' + wiek; },
    polaczTytul: 'Połącz punkty leczenia',
    polaczPodtytul: function (pacjent, wiek) { return pacjent + ' · punkty z ' + wiek; },
    polaczPodtytulKrotko: function (wiek) { return 'Punkty z ' + wiek; },
    polaczPodpowiedz: function (wiek, liczba, rodzaj) {
      return 'W wieku ' + wiek + ' są ' + liczba + ' leczenia GH. Zostanie jeden — „' + rodzaj + '” z danymi punktu, który wybierzesz.';
    },
    polaczLegenda: 'Którego punktu dane zostają? (wymagane)',
    polaczZapisz: 'Połącz punkty',
    polaczWybierz: 'Nie połączono: wybierz punkt, którego dane zostają.',
    polaczNieaktualne: 'Nie połączono: na liście nie ma już kilku punktów leczenia z tego wieku. Zamknij okno.',
    polaczZmienione: 'Nie połączono: punkty z tego wieku zmieniły się, gdy okno było otwarte. Zamknij okno i otwórz je ponownie.',
    polaczNotatka: 'Nie połączono: nie udało się zapisać przyczyny w Notatkach. Spróbuj ponownie.',
    polaczKonflikt: 'Nie połączono: w tej wizycie zapisano już unieważnienie jednego z tych punktów z inną przyczyną — jest w Notatkach.',
    polaczZostanie: function (rodzaj, wiek, dane) { return 'Zostanie: ' + rodzaj + ', ' + wiek + (dane ? ' — ' + dane : '') + '.'; },
    polaczInny: function (pierwszy, opis, uniewaznienie, pomiar) {
      var kto = (pierwszy ? 'Drugi punkt' : 'Punkt') + (opis ? ' (' + opis + ')' : '');
      return uniewaznienie
        ? kto + ' zostanie unieważniony jako zdublowany: przekreślony na liście, jego dane w Notatkach'
          + (pomiar ? ', a pomiar ' + pomiar + ' zniknie z historii pomiarów.' : '.')
        : kto + ' zostanie usunięty — dodano go w tej wizycie' + (pomiar ? ', a jego pomiar ' + pomiar + ' zniknie z historii pomiarów.' : '.');
    },
    polaczono: function (wiek, zostalo, opis, uniewaznione, usuniete) {
      var t = uniewaznione + usuniete, reszta;
      if (t === 1) reszta = uniewaznione ? 'Drugi punkt unieważniony — przyczyna w Notatkach.' : 'Drugi punkt usunięty.';
      else if (!usuniete) reszta = 'Pozostałe punkty unieważnione — przyczyna w Notatkach.';
      else if (!uniewaznione) reszta = 'Pozostałe punkty usunięte.';
      else reszta = 'Pozostałe punkty unieważnione (przyczyna w Notatkach) albo usunięte, gdy dodano je w tej wizycie.';
      return 'Połączono punkty z ' + wiek + ': ' + zostalo + (opis ? ' (' + opis + ')' : '') + '. ' + reszta;
    },
    bladWizytyLaczenie: 'Połączenie punktów jest w tej wizycie, ale wizyty nie zapisano. Użyj „Zapisz zmiany”.',
    // Krok 5-0, A i B (decyzje właściciela K5 1–13, 2026-12-12; makieta etapu 4c, K5-3, K5-4, K5-6): punkt kursu zamkniętego
    // Zakończeniem, po którym jest kolejny kurs, którego nie da się unieważnić osobno — pasek „Unieważnij cały kurs” (A), a na
    // Zakończeniu wybór „połącz kursy” albo „unieważnij kurs” (B), bez wyboru domyślnego.
    kursPytanie: function (zakres) { return 'Unieważnić cały kurs leczenia ' + zakres + '?'; },
    kursSkutek: function (bezWlaczenia, nastepny, usuniete, pomiary) {
      return 'Tego punktu nie da się unieważnić osobno — ' + (bezWlaczenia ? 'kurs zostałby bez „Włączenia leczenia”.'
        : 'kursy leczenia stałyby się sprzeczne.') + ' Można unieważnić cały kurs: jego punkty zostaną na liście przekreślone'
        + ' i przestaną liczyć się do wskaźników — zostaną przeliczone. Kurs od ' + nastepny + ' zostaje bez zmian.'
        + ' Przyczyna zapisze się w Notatkach przy każdym punkcie.'
        + (usuniete ? (usuniete === 1 ? ' Punkt dodany w tej wizycie zostanie usunięty.' : ' Punkty dodane w tej wizycie zostaną usunięte.') : '')
        + (pomiary ? ' Pomiary tych punktów znikną z historii pomiarów.' : '');
    },
    kursSkutekKrotko: 'Punkty kursu zostaną na liście przekreślone i przestaną liczyć się do wskaźników. Przyczyna zapisze się w Notatkach.',
    kursZakonczeniePytanie: 'Tego „Zakończenia leczenia” nie da się unieważnić osobno',
    kursZakonczenieSkutek: function (wiekWlaczenia) {
      return 'Po nim jest „Włączenie leczenia” (' + wiekWlaczenia + ') kolejnego kursu — bez Zakończenia oba Włączenia trafiłyby do jednego kursu.';
    },
    kursWybor: 'Wybierz, co się stało:',
    kursPolaczOpcja: 'Przerwy w leczeniu nie było — połącz kursy',
    kursPolaczOpcjaKrotko: 'Przerwy nie było — połącz kursy',
    kursPolaczOpis: function (wiekZ, wiekW, od, pomiar) {
      return 'Zakończenie ' + wiekZ + ' zostanie unieważnione, a Włączenie ' + wiekW + ' zmieni się na Kontynuację. Leczenie liczy się od '
        + zKropka(od) + (pomiar ? ' Pomiar ' + pomiar + ' zniknie z historii pomiarów.' : '');
    },
    kursUniewaznijOpcja: function (zakres) { return 'Cały kurs ' + zakres + ' wpisano omyłkowo — unieważnij kurs'; },
    kursUniewaznijOpcjaKrotko: function (zakres) { return 'Kurs ' + zakres + ' omyłkowy — unieważnij kurs'; },
    kursUniewaznijOpis: function (n, punkty, usuniete) {
      return (n === 1 ? 'Unieważniony zostanie 1 punkt: ' : 'Unieważnione zostaną ' + punktyCyfra(n) + ': ') + zKropka(punkty)
        + (usuniete ? (usuniete === 1 ? ' Punkt dodany w tej wizycie zostanie usunięty.' : ' Punkty dodane w tej wizycie zostaną usunięte.') : '');
    },
    kursUniewaznijPrzycisk: function (n) { return 'Unieważnij cały kurs (' + punktyCyfra(n) + ')'; },
    kursPolaczPrzycisk: 'Połącz kursy',
    kursUniewazniono: function (zakres, n) {
      return 'Unieważniono kurs leczenia ' + zakres + ' (' + punktyCyfra(n) + '). Przyczyna zapisana w Notatkach.';
    },
    kursyPolaczono: function (wiekZ, wiekW) {
      return 'Połączono kursy: unieważniono „Zakończenie leczenia” (' + wiekZ + '), punkt z ' + wiekW + ' jest teraz Kontynuacją.'
        + ' Przyczyna zapisana w Notatkach.';
    },
    // Odmowy i błąd zapisu wizyty (teksty wykonawcy — wzór odmów unieważnienia i połączenia punktów).
    kursWybierz: 'Nie unieważniono: wybierz, co się stało — połączyć kursy czy unieważnić cały kurs.',
    kursZmieniony: 'Nie unieważniono: punkty tego kursu zmieniły się, gdy okno było otwarte. Zamknij okno i otwórz je ponownie.',
    kursKonflikt: 'Nie unieważniono: w tej wizycie zapisano już unieważnienie jednego z punktów kursu z inną przyczyną — jest w Notatkach. Wybierz tę samą przyczynę.',
    // 5D 4 (decyzja właściciela 2026-12-23, plansza 5D-3): cały kurs dodany w tej wizycie — usunięcie bez przyczyny i notatki.
    kursUsunPytanie: function (zakres) { return 'Usunąć cały kurs leczenia ' + zakres + '?'; },
    kursUsunSkutek: function (bezWlaczenia, nastepny, pomiary) {
      return 'Tego punktu nie da się usunąć osobno — ' + (bezWlaczenia ? 'kurs zostałby bez „Włączenia leczenia”. Wszystkie jego punkty'
        : 'kursy leczenia stałyby się sprzeczne. Wszystkie punkty tego kursu') + ' dodano w tej wizycie, więc znikną z listy. Kurs od '
        + nastepny + ' zostaje bez zmian.' + (pomiary ? ' Pomiary tych punktów znikną z historii pomiarów.' : '');
    },
    kursUsunPrzycisk: function (n) { return 'Usuń cały kurs (' + punktyCyfra(n).replace(' ', '\u00a0') + ')'; },
    kursUsunieto: function (zakres, n) { return 'Usunięto kurs leczenia ' + zakres + ' (' + punktyCyfra(n) + ').'; },
    bladWizytyKursUsuniety: 'Usunięcie kursu jest w tej wizycie, ale wizyty nie zapisano. Użyj „Zapisz zmiany”.',
    bladWizytyKurs: 'Unieważnienie kursu jest w tej wizycie, ale wizyty nie zapisano. Użyj „Zapisz zmiany”.',
    bladWizytyKursy: 'Połączenie kursów jest w tej wizycie, ale wizyty nie zapisano. Użyj „Zapisz zmiany”.',
    // O 1–4 (decyzje właściciela 2026-12-12; makieta O3–O4): nieudany zapis po notatkach o unieważnieniu — notatki tej próby
    // usunięte (notatkiBezZmian); usunięcie też nieudane — zdanie notatkaZostala i „Ponów …” zamiast „Spróbuj ponownie.”.
    // Teksty „Ponów połączenie …”, notatkaZostalaTez (konflikt) i polaczBladListy bez przedrostka zapisu — wykonawcy, wzór O 2–O 3.
    notatkiBezZmian: 'Notatki bez zmian.',
    polaczBladListy: 'Nie połączono: przeglądarka nie zapisała listy punktów. Spróbuj ponownie.',
    notatkaZostala: function (n) {
      return n === 1 ? ', a notatka o unieważnieniu została w Notatkach.' : ', a notatki o unieważnieniu zostały w Notatkach.';
    },
    notatkaZostalaTez: function (n) {
      return n === 1 ? 'Notatka o unieważnieniu z tej próby też została w Notatkach.'
        : 'Notatki o unieważnieniu z tej próby też zostały w Notatkach.';
    },
    ponowUniewaznienie: 'Ponów unieważnienie z tą samą przyczyną.',
    ponowPolaczenie: 'Ponów połączenie z tym samym wyborem.',
    ponowPolaczenieKursow: 'Ponów połączenie z tą samą przyczyną.',
    // O 4: linia w Notatkach przy notatce o unieważnieniu punktu, który jest na liście punktów leczenia.
    notatkaNieobowiazuje: 'Ten punkt jest na liście punktów leczenia — to unieważnienie nie obowiązuje.',
    // K5 5: podpowiedź w odmowie „Edytuj” Włączenia kolejnego kursu na Kontynuację.
    podpowiedzPolaczenia: function (wiekZ) {
      return 'Jeśli przerwy w leczeniu nie było, otwórz „Zakończenie leczenia” (' + wiekZ + ') i wybierz „Unieważnij punkt” › „Połącz kursy”.';
    },
    // Blokada „Dodaj punkt wsteczny” (prośba właściciela 2026-12-08, wariant węższy; makieta U6, T3).
    wstecznyPrzedWlaczeniem: 'Punkt wsteczny byłby przed Włączeniem leczenia. Jeśli leczenie zaczęło się wcześniej, zmień ten punkt na Kontynuację przez „Edytuj” i dodaj wcześniejsze Włączenie.',
    // Krok 5-0, C (decyzje właściciela K5 6–10, 2026-12-12; makieta K5-5, K5-6): okno „Dodaj wcześniejszy kurs leczenia”.
    // KC6 3 (2026-12-13): pytanie tylko o osobny kurs z przerwą — leczenie w innym ośrodku bez przerwy dopisuje się zwykłym
    // punktem wstecznym (Włączenie), nie tym oknem.
    kursWczPytanie: 'Przed obecnym leczeniem był osobny kurs, zakończony przerwą?',
    kursWczOdnosnik: 'Dodaj wcześniejszy kurs leczenia',
    // Telefon (R12: arkusz bez przewijania): sam odnośnik w wierszu „+ Wynik IGF‑1”, bez pytania (tekst wykonawcy, do odbioru).
    kursWczOdnosnikKrotko: '+ Wcześniejszy kurs',
    kursWczTytul: 'Dodaj wcześniejszy kurs leczenia',
    kursWczOpis: 'Kurs zakończony przed obecnym leczeniem — np. leczenie w innym ośrodku, potem przerwa. Wpisz jego Włączenie'
      + ' i Zakończenie; Kontynuacje między nimi dopiszesz potem przez „Dodaj punkt wsteczny”.',
    kursWczOpisKrotko: 'Kontynuacje dopiszesz potem przez „Dodaj punkt wsteczny”.',
    kursWczSekcjaW: 'Włączenie leczenia',
    kursWczSekcjaZ: 'Zakończenie leczenia',
    kursWczLataKrotko: 'Lata',
    kursWczMiesiaceKrotko: 'Mies.',
    kursWczWzrostKrotko: 'Wzrost',
    kursWczMasaKrotko: 'Masa',
    // Etykieta dawki w sekcji kursu (pięć pól w wierszu — krócej niż „Dawka podawana (mg/dobę)” z poleDawki; makieta K5-5).
    kursWczDawka: Object.freeze({ dobowy: 'Dawka (mg/dobę)', tygodniowy: 'Dawka (mg/tydzień)', naPodanie: 'Dawka na podanie (mg)' }),
    // Zasada pod polami (i odmowa, gdy kurs jej nie spełnia): wiek — pierwszy punkt obecnego leczenia (jego Włączenie);
    // inneKursy — lista ma też wcześniejszy kurs (dopisek wykonawcy, do odbioru); bez obecnego leczenia — samo Zakończenie.
    kursWczZasada: function (wiek, inneKursy) {
      if (!wiek) return 'Zakończenie co najmniej miesiąc po Włączeniu.';
      return 'Wcześniejszy kurs musi się zakończyć przed pierwszym punktem obecnego leczenia (' + wiek + ')'
        + (inneKursy ? ' i nie może zachodzić na inne kursy' : '') + '; Zakończenie co najmniej miesiąc po Włączeniu.';
    },
    kursWczZapisz: 'Zapisz kurs',
    kursWczZapisano: function (wiekW, wiekZ) {
      // Wiek kończy się kropką skrótu („8 l. 0 mies.”) — ta sama kropka zamyka zdanie (makieta K5-5).
      return 'Zapisano wcześniejszy kurs leczenia: Włączenie ' + wiekW + ', Zakończenie ' + wiekZ
        + (/\.$/.test(wiekZ) ? '' : '.') + ' Kontynuacje między nimi dopiszesz przez „Dodaj punkt wsteczny”.';
    },
    // Obecne leczenie bez Włączenia (reguła kursów: po Zakończeniu musi stać Włączenie; KC6 4, 2026-12-13 — z powodem)
    // i błąd zapisu wizyty (KC 4).
    kursWczBezWlaczenia: 'Nie zapisano: obecne leczenie nie ma „Włączenia leczenia”, więc nie wiadomo, gdzie zaczyna się po'
      + ' przerwie. Najpierw dopisz je przez „Dodaj punkt wsteczny”, potem dodaj wcześniejszy kurs.',
    bladWizytyKursWcz: 'Wcześniejszy kurs jest w tej wizycie, ale wizyty nie zapisano. Użyj „Zapisz zmiany”.'
  });
  // Przykład w polu dawki: dla schematu dobowego jak makieta R3/R6; pozostałe z VildaGhPunktZWiersza.poleDawki.
  var PRZYKLAD_DAWKI = Object.freeze({ dobowy: 'np. 0,6' });
  // Rozstrzygnięcia właściciela — jedna linia na decyzję: rata 2 (Q1–Q8, wszystkie warianty zalecane), rata 3 (2026-12-03
  // i 2026-12-04, wszystkie warianty zalecane).
  var DECYZJE = Object.freeze({
    dodawanieWKarcieWOknie: false, // Q1: Karta w oknie — przyciski nieaktywne z powodem TEKSTY.wOknie
    punktWStarszejWizycie: false, // Q2: edycja starszej wizyty — przycisk nieaktywny z powodem TEKSTY.starsza
    programPelnaEtykieta: true, // Q5: pole „Program” z pełną etykietą programu (false: sam kod)
    // Q5 na telefonie (decyzja właściciela 2026-12-04): okna raty 3 (wsteczny, edycja) przy ≤ 600 px — pole „Program” i opcje
    // listy z samym kodem programu; okno przebudowuje się przy przejściu przez 600 px z zachowaniem wartości (przebudujOkno).
    programKodNaTelefonie: true,
    ostrzezeniePolaDawki: true, // Q6: ostrzeżenie VildaGhDawka.opisPola pod polem dawki
    wiekKostnyWPomiarze: true, // Q7: wiek kostny tej wizyty w linii pomiaru
    ostrzezenieRoznegoPomiaru: true, // Q8: ostrzeżenie, gdy punkt „ta wizyta” ma inny wzrost lub masę niż pomiar wizyty
    // Rata 3 (odpowiedzi właściciela 2026-12-03 — wszystkie warianty zalecane; ustalenia sondy K0).
    zmianyWKarcieWOknie: false, // RW-4: Karta w oknie — wsteczny, „Edytuj” i usuwanie nieaktywne z powodem TEKSTY.wOknie
    zmianyWStarszejWizycie: false, // RW-5: edycja starszej wizyty — nieaktywne z powodem TEKSTY.starsza
    dawkaWstecznegoPusta: true, // P-3: dawka punktu wstecznego pusta, także po „Zapisz i dodaj kolejny”
    notkaOtwartejWizyty: true, // P-4: okno wsteczne w otwartej wizycie — własny podtytuł, notka i status (false: R9 dosłownie)
    potwierdzenieNowejWizyty: false, // P-5: potwierdzenie usunięcia w nowej wizycie kończy się TEKSTY.przeliczaPoZakonczeniu; 4c-3 (decyzja 4, 2026-12-10): false — jak w edycji wizyty
    // P-GH-WSKAZNIKI, 4c-3 (decyzje właściciela 2026-12-10, makieta S4): karta GH przelicza się od razu po zmianie punktu także
    // w nowej wizycie, więc teksty nowej wizyty są te same co w edycji wizyty: „Wskaźniki przeliczone.” po zmianie
    // i „…zostaną przeliczone.” w pasku unieważnienia. false — dawne „…przeliczą się po zakończeniu wizyty.”.
    przeliczanieOdRazu: true,
    // P-8: odmowa usunięcia punktu kursu zamkniętego przed późniejszym kursem kończy się zdaniem
    // VildaGhPunkty.KOMUNIKATY.kursZamknietyUsuniecie („Ten kurs usuniesz po usunięciu późniejszych kursów.”); false — tekst bez tego zdania.
    wariantKursuZamknietego: true,
    igfRozwinietyPrzyWyniku: true, // RW-11: edycja punktu z wynikiem IGF-1 — sekcja IGF-1 rozwinięta
    // C3, decyzja 11 A (2026-12-04): usunięcie do pustej listy w otwartej wizycie — false: nieaktywne z powodem. Od
    // P-GH-PUSTA-LISTA-WIZYTA (2026-12-08; krok 2 decyzji o ostatnim punkcie) zapis wizyty utrwala pustą listę — true:
    // usunięcie jedynego punktu działa jak usunięcie każdego innego (zapis wizyty, porównanie zapisanego wiersza z listą Karty).
    usuwanieOstatniegoWWizycie: true,
    // R-01 (zasady dokumentacji medycznej, decyzja właściciela 2026-12-07; docs/clinical/EDM_AGENT_GUIDE.md § 2 pkt 1): punkty
    // dodaje się, poprawia i usuwa tylko w rozpoczętej albo edytowanej wizycie. Bez otwartej wizyty („Tylko odczyt”) lista bez
    // „Dodaj punkt wsteczny”, „Dodaj punkt z tej wizyty”, „Edytuj” i bez notki (makieta etapu 3, plansza E4). Kanał „poprawka”
    // zostaje w kodzie, nieosiągalny z interfejsu (decyzja 3 A z 2026-12-07); true — zachowanie raty 3 (testy tego kanału).
    zmianyPozaWizyta: false,
    // R-02 (decyzja właściciela 2026-12-08; EDM_AGENT_GUIDE § 2): w otwartej wizycie punkt z wcześniejszej wizyty (jego id jest
    // na liście innej zapisanej wizyty pacjenta) unieważnia się z wymaganą przyczyną zapisaną raz w Notatkach; punkt z tej
    // wizyty — „Usuń punkt” jak dotąd. false — każdy punkt usuwany jak w kroku 2 (wariant testów mechanizmu usuwania).
    uniewaznianieWczesniejszych: true,
    // Blokada „Dodaj punkt wsteczny” (prośba właściciela 2026-12-08, wariant węższy): jedynym punktem listy jest Włączenie
    // z miesiąca wieku pomiaru wizyty albo późniejsze — każdy punkt wsteczny wypadłby przed nim.
    blokadaWstecznegoPrzedWlaczeniem: true,
    // Decyzje L 1–12 (2026-12-11; makieta etapu 4c, L1–L3): pacjent bez punktów — drugi przycisk „Kontynuuj leczenie z tej
    // wizyty” (pierwszy punkt jako Kontynuacja z pomiarem tej wizyty), a w liście, dopóki bieżący kurs nie ma Włączenia i jest
    // „Dodaj punkt wsteczny”, linia TEKSTY.kursBezWlaczenia. Żaden punkt nie zmienia rodzaju (L 6). false — jak przed L.
    pierwszyPunktKontynuacja: true,
    // L 8 (decyzja właściciela 2026-12-12; zmienia L 6): „Edytuj” Włączenia na Kontynuację także wtedy, gdy kurs ma inne
    // punkty (pacjent leczony wcześniej, a Karta zapisała Włączenie zamiast Kontynuacji) — VildaGhPunkty.sprawdzZmiane
    // z opcją wlaczenieNaKontynuacje; w oknie linia TEKSTY.wlaczenieNaKontynuacje, po zapisie TEKSTY.zapisanoNaKontynuacje.
    // „Usuń” takiego Włączenia zostaje zablokowane (decyzja 11). false — odmowa „kurs-bez-wlaczenia” jak przed L 8.
    wlaczenieNaKontynuacje: true,
    // WK 4 (decyzje właściciela 2026-12-12): dwa lub więcej punktów w jednym wieku — ostrzeżenie, dopisek „ten sam wiek”
    // i „Połącz punkty z {wiek}” (otwarta wizyta w Gabinecie). false — lista bez ostrzeżenia, jak przed WK 4.
    laczeniePunktowJednegoWieku: true,
    // Krok 5-0, A i B (decyzje właściciela K5 1–13, 2026-12-12): punkt kursu zamkniętego Zakończeniem, po którym jest kolejny
    // kurs, którego nie da się unieważnić osobno — „Unieważnij cały kurs” albo, na Zakończeniu, „Połącz kursy” (pasek
    // unieważnienia, tylko otwarta wizyta w Gabinecie); w odmowie „Edytuj” Włączenia kolejnego kursu na Kontynuację —
    // TEKSTY.podpowiedzPolaczenia. false — odmowa jak przed 5-0.
    operacjeNaKursach: true,
    // Krok 5-0, C (K5 6–8): okno „Dodaj wcześniejszy kurs leczenia” — odnośnik w „Dodaj punkt wsteczny”, tylko kanał „wizyta”.
    wczesniejszyKurs: true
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
  // Status bloku pod inną powierzchnią powłoki: co tyle sprawdzane, czy ramka wróciła na wierzch (czekajNaWidok).
  var WIERZCH_MS = 500;
  // Wynik poprawki po przeładowaniu widoku wraca do widoku przy każdej przebudowie bloku przez PRZYWROCENIE_MS od powstania.
  var PRZYWROCENIE_MS = 10000;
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
  // Kanał „poprawka” (rata 3, KR-14): odczyt i zapis wizyt sejfu, najnowsza wizyta, przeładowanie pokazanej wizyty przez
  // Gabinet (capturePatientScreen, openOverview) i VildaHomeEncounter.load.
  function gotowyKanalPoprawki() {
    try {
      var V = w.VildaVault, M = w.VildaHomeVisitComparisonModel, G = w.VildaHomeGabinet, E = w.VildaHomeEncounter;
      return !!(V && typeof V.getPatientVisits === 'function' && typeof V.updateSnapshotPayload === 'function'
        && typeof V.visitContentDigest === 'function'
        && M && typeof M.latest === 'function' && G && typeof G.capturePatientScreen === 'function'
        && typeof G.openOverview === 'function' && E && typeof E.load === 'function' && typeof E.state === 'function');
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
  // „1 uszkodzony wpis / 2 uszkodzone wpisy / 5 uszkodzonych wpisów” — ta sama odmiana co VildaGhPunkty.komunikatyUszkodzonych.
  function formaWpisow(n) {
    var j = n % 10, t = n % 100;
    return n === 1 ? 'uszkodzony wpis' : j >= 2 && j <= 4 && (t < 12 || t > 14) ? 'uszkodzone wpisy' : 'uszkodzonych wpisów';
  }
  // „a i b”, „a, b i c”.
  function listaWiekow(wieki) {
    return wieki.length < 2 ? wieki.join('') : wieki.slice(0, -1).join(', ') + ' i ' + wieki[wieki.length - 1];
  }
  // „N punkt / punkty / punktów leczenia” — ta sama odmiana co nagłówek sekcji GH (pointsLabel w vilda_patient_treatment_ui.js).
  function punktyLeczenia(n) {
    var t = n % 100, j = n % 10;
    return n + (n === 1 ? ' punkt' : j >= 2 && j <= 4 && (t < 12 || t > 14) ? ' punkty' : ' punktów') + ' leczenia';
  }
  // Liczba z jednostką w komórce listy w jednej linii („149,0 cm”, „0,9 mg/d”); wiersz łamie się tylko przy „ · ”. Sam widok.
  function bezLamania(tekst) { return String(tekst).replace(/(\d) (?=[^\s\d·—])/g, '$1 '); }
  // Ostatni kurs listy (ghKursy) bez punktu „Włączenie leczenia” — pierwszy punkt zapisany jako Kontynuacja (L 4).
  function kursBezWlaczenia(lista) {
    var z = zal(), kursy;
    if (!z.G || typeof z.G.ghKursy !== 'function') return false;
    try { kursy = z.G.ghKursy(obiekty(lista)); } catch (e) { return false; }
    var ost = kursy.length ? kursy[kursy.length - 1] : null;
    return !!ost && !(ost.punkty || []).some(function (p) { return p && p.type === 'start'; });
  }
  function leczony(lista) {
    return obiekty(lista).some(function (p) { return RODZAJE.indexOf(p.type) >= 0; });
  }
  // L 8: zmiana punktu o String(id) z Włączenia na rodzaj typ to „Włączenie → Kontynuacja” kursu, który ma inne punkty
  // (ghKursy listy) — wtedy linia TEKSTY.wlaczenieNaKontynuacje w oknie i TEKSTY.zapisanoNaKontynuacje po zapisie. Kurs
  // z samym Włączeniem — false (taka zmiana przechodziła już przed L 8, bez linii).
  function wlaczenieNaKontynuacje(lista, id, typ) {
    if (!DECYZJE.wlaczenieNaKontynuacje || typ !== 'continue' || id == null) return false;
    var z = zal(), klucz = String(id), kursy;
    var ps = obiekty(lista).filter(function (p) { return String(p.id) === klucz; });
    if (ps.length !== 1 || ps[0].type !== 'start' || !z.G || typeof z.G.ghKursy !== 'function') return false;
    try { kursy = z.G.ghKursy(obiekty(lista)); } catch (e) { return false; }
    var wKursie = kursy.some(function (k) {
      var pk = k.punkty || [];
      return pk.indexOf(ps[0]) >= 0 && pk.length > 1;
    });
    if (!wKursie) return false;
    // Krok 5-0 (makieta K5-4, K5 5): linia tylko wtedy, gdy taka zmiana przejdzie regułę — Włączenie kolejnego kursu (po
    // Zakończeniu) dostaje przy zapisie odmowę z podpowiedzią „Połącz kursy”, więc linia „stanie się Kontynuacją” nie pojawia się.
    var A = z.A, L = Array.isArray(lista) ? lista : [];
    if (!A || typeof A.sprawdzRodzaj !== 'function' || typeof A.sprawdzZmiane !== 'function') return true;
    if (!A.sprawdzRodzaj(L, 'continue', { pomin: klucz, wiekM: wiekM(ps[0]) }).ok) return false;
    var nowy = Object.assign({}, ps[0], { type: 'continue' });
    return A.sprawdzZmiane(L, L.map(function (c) { return c === ps[0] ? nowy : c; }), { wlaczenieNaKontynuacje: klucz }).ok;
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

  // Funkcja publicznego modelu z etapu 4c-3. Widoczność kolumny „Preparat” już nie zależy od liczby leków w kursie.
  // Kursy jak we wskaźnikach Karty
  // (VildaGhWskazniki.grupyKursow: reguła kursów, punkty spoza kursów jak w monitorze); bez modułu — cała lista jako jeden kurs.
  // Zwraca Map punkt → true, gdy jego kurs ma więcej niż jeden preparat.
  function wielePreparatow(lista) {
    var mapa = new Map(), grupy = null;
    var punkty = (Array.isArray(lista) ? lista : []).filter(function (p) { return Object(p) === p; });
    try {
      var W = w.VildaGhWskazniki, TA = w.VildaTrajectoryAnalysis;
      if (W && typeof W.grupyKursow === 'function') grupy = W.grupyKursow(punkty, TA && typeof TA.ghKursy === 'function' ? TA.ghKursy : null).grupy;
    } catch (e) { grupy = null; }
    if (!Array.isArray(grupy)) grupy = [{ punkty: punkty }];
    grupy.forEach(function (g) {
      var leki = {}, pk = Array.isArray(g && g.punkty) ? g.punkty : [];
      pk.forEach(function (p) { if (Object(p) === p && !pustePole(p.drug)) leki[String(p.drug).trim()] = true; });
      var wiele = Object.keys(leki).length > 1;
      pk.forEach(function (p) { mapa.set(p, wiele); });
    });
    return mapa;
  }
  function dopiskiWiersza(p, pokazPreparat) {
    var bk = p && p.boneAge != null && String(p.boneAge).trim() !== '' ? Number(p.boneAge) : NaN;
    return { preparat: pokazPreparat && p && !pustePole(p.drug) ? String(p.drug).trim() : '',
      wiekKostny: isFinite(bk) && bk > 0 ? TEKSTY.wiekKostnyPunktu(miara(bk)) : '' };
  }

  function wierszListy(p) {
    var dop = dopiskiWiersza(p, true);
    var opis = w.VildaGhDawka.opisDawkiPunktu(p);
    var wzrost = miara(p.height), masa = miara(p.weight);
    var pomiar = wzrost == null && masa == null ? '—' : (wzrost == null ? '—' : wzrost + ' cm') + ' · ' + (masa == null ? '—' : masa + ' kg');
    // id = String(p.id) — ten sam klucz co VildaGhPunkty (sprawdzZmiane, sprawdzUsuniecie), maPowtorzoneId, punktyOId i ocen*
    // (punkt bez id: 'undefined' albo 'null', nie '' — inaczej punkt z id '' i punkt bez id miałyby jeden klucz wiersza).
    return { id: String(p.id), wiek: wiekPunktu(p), wiekM: wiekM(p), rodzaj: KROTKO[p.type] || '—',
      preparat: dop.preparat || '—', dawka: opis.dawka, naKg: opis.naKg, pomiar: pomiar, wiekKostny: dop.wiekKostny };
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
  // Etap 3 (E3, decyzja właściciela 2026-12-06): Kontynuacja bierze program, preparat i dawkę podawaną z obliczenia tej
  // wizyty (blok „Dawka i wydanie leku” albo karta DocPro — getVisitGhCalculation), gdy program i preparat są w danych,
  // a schemat obliczenia jest schematem preparatu; dawka — VildaGhWydanie.podawanaZObliczenia (ta sama jednostka co
  // podawanaZPunktu). Bez obliczenia albo bez modułu kalkulatora — jak dotąd (ostatni punkt kursu).
  function zObliczenia(o, P, z) {
    var Wy = w.VildaGhWydanie;
    if (!o || typeof o !== 'object' || o.version !== 1 || !Wy || typeof Wy.podawanaZObliczenia !== 'function') return null;
    if (!P.some(function (x) { return x.kod === o.program; }) || z.Z.preparatyProgramu(z.D, o.program).indexOf(o.drug) < 0) return null;
    var r = z.E && typeof z.E.preparat === 'function' ? z.E.preparat(o.drug) : null;
    if (!r || r.schemat !== o.schedule) return null;
    var podawana = Wy.podawanaZObliczenia(o);
    return podawana == null ? null : { program: o.program, preparat: o.drug, podawana: podawana };
  }
  function domyslneFormularza(lista, typ, obliczenie) {
    var z = zal(), L = obiekty(lista), P = z.D && Array.isArray(z.D.programy) ? z.D.programy : [];
    var kursy = z.G.ghKursy(L), ost = kursy.length ? kursy[kursy.length - 1] : null;
    var ostatni = ostatniKursu(L, ost);
    var prog = ostatni && P.some(function (x) { return x.kod === ostatni.program; }) ? ostatni.program : (P[0] ? P[0].kod : '');
    var dane = P.filter(function (x) { return x.kod === prog; })[0] || null;
    var leki = z.Z.preparatyProgramu(z.D, prog);
    var preparat = ostatni && leki.indexOf(ostatni.drug) >= 0 ? ostatni.drug
      : (dane && leki.indexOf(dane.preparatDomyslny) >= 0 ? dane.preparatDomyslny : (leki[0] || ''));
    var podawana = typ === 'start' || !ostatni ? null : z.A.podawanaZPunktu(ostatni, preparat);
    // Kontynuacja z tej wizyty bierze dawkę z obliczenia (etap 3, decyzja 3); od 5a (decyzja E5 5) także pierwszy punkt
    // pacjenta bez punktów — Włączenie albo Kontynuacja — bo pierwszą dawkę liczy kalkulator Karty nad przyciskami.
    var zw = typ === 'continue' || typ === 'start' && !L.length ? zObliczenia(obliczenie, P, z) : null;
    if (zw) return { program: zw.program, preparat: zw.preparat, podawana: zw.podawana, ostatni: ostatni, powodPustej: null, zObliczenia: true };
    return { program: prog, preparat: preparat, podawana: podawana, ostatni: typ === 'start' ? null : ostatni,
      powodPustej: typ !== 'start' && ostatni && podawana == null ? TEKSTY.innySchemat : null };
  }
  // Obliczenie dawki zapisane w otwartej wizycie (albo czekające na zapis) — null, gdy go nie ma.
  function obliczenieWizyty() {
    try {
      var X = w.VildaDataImportExport, o = X && typeof X.getVisitGhCalculation === 'function' ? X.getVisitGhCalculation() : null;
      return o && o.version === 1 ? o : null;
    } catch (e) { return null; }
  }

  // Pomiar wizyty ze zrzutu formularza (captureCurrentUserDataReadOnly): wiek, wzrost, masa i wiek kostny TEJ wizyty
  // (wiekKostnyWizyty — badanie z miesiąca wieku pomiaru, P-WIEK-KOSTNY-WIZYTA).
  function pomiarZSnapshotu(snap) {
    var u = snap && snap.user || {};
    var lata = Number(u.age), mies = Number(u.ageMonths) || 0;
    var wiek = isFinite(lata) ? Math.round(lata * 12 + mies) : null;
    var bk = snap ? wiekKostnyWizyty(snap.advanced, wiek) : null;
    var pm = w.VildaGhPunktZWiersza.pomiarWiersza({ lata: u.age, miesiace: u.ageMonths || 0, wzrost: u.height, masa: u.weight,
      wiekKostny: bk == null ? '' : bk, dateISO: u.measuredAtISO, measurementUid: u.measurementUid });
    pm.gotowy = true;
    return pm;
  }
  function kluczPomiaru(pm) { return w.VildaGhPunktZWiersza.kluczPomiaru(pm); }

  // Stan bloku — pierwszy spełniony wiersz wygrywa (tabela w ALGORITHMS.md, P-GH-PUNKTY-KARTA). we: { gotowe, lista,
  // zrodlo, niespojna (false, true albo 'bez-wspolnego'), prezentacja, wiazanie, tryb, snapshotId, najnowsza (undefined: nieznana, 'blad'), pomiar,
  // zapisywanie, zajeta (wizyta w trakcie zapisu albo wczytania), akcje, pokazanaNajnowsza }; od raty 3 także rewizja
  // (rewizja wersji pokazanej), wymagaNajnowszej (VildaHomeEncounter.state().requiresLatest) i najnowszaWersja
  // ({ snapshotId, rev } najnowszej wizyty pacjenta; undefined: nieznana, 'blad', null: brak) — „Tylko odczyt”; gotowePoprawki
  // (false — brak API kanału „poprawka”, KR-14; brak pola — gotowe) i poprawkaNieodswiezona (Karta poprawiła tę wersję, widoku
  // nie przeładowano — stanOdczytu).
  // Pola raty 2 (wiersz, aktywny, powod, …) dotyczą przycisku „Dodaj punkt z tej wizyty” / „Włącz leczenie…”. Notka bez
  // linków wizyty (decyzja właściciela 2026-12-05: „Nowa wizyta” i „Edytuj wizytę z …” są w nagłówku Gabinetu) — model nie
  // ma pola linki; we.akcje (VildaHomeGabinet.visitActions) wybiera tylko zdanie notki (edycja dostępna albo nie).
  // Rata 3 dokłada (stanZmian): zmiany { widoczne, aktywne, powod, oczekiwanie } — „Dodaj punkt wsteczny” i każde
  // „Edytuj”; kanal ('wizyta' — lista robocza otwartej wizyty, 'poprawka' — najnowsza wizyta w „Tylko odczyt”, null);
  // podstanOdczytu ('5a'…'5e', '5x', null); powtorzoneId; edycjaWierszy { aktywne, powod } — „Edytuj” w wierszach;
  // usuwanie { aktywne, powod } — „Usuń punkt” w oknie edycji.
  function stanDzialan(we) {
    var wynik = stanPrzycisku(we);
    var L = we.lista, start = wynik.rodzaj === 'start', zm = stanZmian(we, start), kn = kanalNaprawy(we);
    wynik.zmiany = zm.zmiany; wynik.kanal = zm.kanal; wynik.podstanOdczytu = zm.podstanOdczytu;
    wynik.powtorzoneId = !start && !!we.gotowe && maPowtorzoneId(L);
    // Naprawa listy (decyzje M 1–12, 2026-12-11): najpierw uszkodzone wpisy, potem powtórzony identyfikator (reguły kursów
    // pomijają uszkodzone wpisy, więc powtórzenie widać dopiero na liście bez nich). Przycisk naprawy — w otwartej wizycie
    // w Gabinecie (kanalNaprawy, M 8); ostrzeżenie — także poza nią, z informacją, gdzie naprawić.
    wynik.naprawa = { rodzaj: wynik.uszkodzone ? 'uszkodzone' : (wynik.powtorzoneId ? 'identyfikatory' : null),
      widoczna: kn.widoczna, aktywna: kn.aktywna, oczekiwanie: kn.oczekiwanie, powod: kn.powod };
    // WK 4: punkty w jednym wieku — tylko lista bez uszkodzonych wpisów i powtórzonych identyfikatorów (naprawa pierwsza);
    // przycisk „Połącz punkty” tam, gdzie naprawa (kanalNaprawy, WK 4 p. 6).
    var grupy = DECYZJE.laczeniePunktowJednegoWieku && !start && we.gotowe && !wynik.naprawa.rodzaj ? grupyWieku(L) : [];
    wynik.laczenie = { grupy: grupy, widoczna: kn.widoczna, aktywna: kn.aktywna, oczekiwanie: kn.oczekiwanie, powod: kn.powod };
    if (!zm.zmiany.aktywne) wynik.edycjaWierszy = { aktywne: false, powod: zm.zmiany.powod };
    // M 4 (zamiast T8): ostrzeżenie z wiekiem punktów o tym samym identyfikatorze; ten sam napis trafia do aria-describedby
    // „Edytuj” i do ostrzeżenia nad tabelą.
    else if (wynik.powtorzoneId) wynik.edycjaWierszy = { aktywne: false, powod: tekstPowtorzonych(L, kn.widoczna) };
    else wynik.edycjaWierszy = { aktywne: true, powod: null };
    // C3 (sonda K0): w otwartej wizycie usunięcie, po którym lista byłaby pusta, nie utrwalało się — przy
    // DECYZJE.usuwanieOstatniegoWWizycie = false nieaktywne z powodem (od P-GH-PUSTA-LISTA-WIZYTA przełącznik jest true).
    if (wynik.edycjaWierszy.aktywne && zm.kanal === 'wizyta' && !DECYZJE.usuwanieOstatniegoWWizycie && obiekty(L).length === 1) {
      wynik.usuwanie = { aktywne: false, powod: TEKSTY.ostatniWWizycie };
    } else wynik.usuwanie = { aktywne: wynik.edycjaWierszy.aktywne, powod: wynik.edycjaWierszy.powod };
    // Krok 3 (prośba właściciela 2026-12-08, wariant węższy): „Dodaj punkt wsteczny” — stan zmian; w otwartej wizycie przy
    // jedynym Włączeniu z miesiąca wieku pomiaru wizyty albo późniejszym — nieaktywny z powodem TEKSTY.wstecznyPrzedWlaczeniem.
    wynik.wsteczny = { aktywne: zm.zmiany.aktywne, powod: zm.zmiany.aktywne ? null : zm.zmiany.powod };
    if (zm.zmiany.aktywne && zm.kanal === 'wizyta' && DECYZJE.blokadaWstecznegoPrzedWlaczeniem && jedyneWlaczenieWizyty(L, we.pomiar)) {
      wynik.wsteczny = { aktywne: false, powod: TEKSTY.wstecznyPrzedWlaczeniem };
    }
    return wynik;
  }
  // Jedynym punktem listy jest Włączenie z miesiąca wieku pomiaru wizyty albo późniejsze (wiek pomiaru z formularza — także
  // przy pomiarze bez wzrostu albo masy). Jedyne Włączenie z wcześniejszego miesiąca — false: między nim a dziś mogą być
  // prawdziwe Kontynuacje (makieta, notka „Blokada punktu wstecznego”).
  function jedyneWlaczenieWizyty(lista, pm) {
    var P = obiekty(lista);
    if (P.length !== 1 || P[0].type !== 'start' || !pm || pm.lata == null || !isFinite(pm.lata)) return false;
    var wiek = Math.round(pm.lata * 12 + (Number(pm.miesiace) || 0)), m = wiekM(P[0]);
    return wiek > 0 && m > 0 && m >= wiek;
  }
  function stanPrzycisku(we) {
    var z = zal(), L = we.lista, A = z.A;
    var start = !leczony(L);
    var wynik = { wiersz: 0, rodzaj: start ? 'start' : 'lista', aktywny: false, powod: null, oczekiwanie: false,
      zapisywanie: false, uszkodzone: 0, zajety: false, bezPrzycisku: false };
    function stop(wiersz, powod) { wynik.wiersz = wiersz; wynik.powod = powod || null; return wynik; }
    if (!we.gotowe) return stop(1, TEKSTY.brakModulow);
    var n = A.uszkodzone(L).length;
    if (n) { wynik.uszkodzone = n; return stop(2, trescUszkodzonych(n, kanalNaprawy(we).widoczna)); }
    if (we.zapisywanie) { wynik.zapisywanie = true; return stop(3, null); }
    if (we.prezentacja !== 'gabinet' && !DECYZJE.dodawanieWKarcieWOknie) return stop(4, TEKSTY.wOknie);
    // Wizyta chwilowo zajęta (np. „Zapisz zmiany” w nagłówku): wiązanie jest wtedy zablokowane — to oczekiwanie, nie wiersz 6.
    if (we.zajeta && (!we.wiazanie || we.wiazanie.blocked)) { wynik.oczekiwanie = true; return stop(7, null); }
    if (!we.wiazanie) {
      var akcje = we.akcje || {}, edycja = !!(akcje.edit && akcje.edit.enabled && we.pokazanaNajnowsza);
      if (start) return stop(5, edycja ? TEKSTY.bezWizytyStart : TEKSTY.bezWizytyStartNowa);
      // R-01 (2026-12-07): lista bez otwartej wizyty — bez przycisku „Dodaj punkt z tej wizyty” i bez notki (plansza E4).
      if (!DECYZJE.zmianyPozaWizyta) { wynik.bezPrzycisku = true; return stop(5, null); }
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
    if (z.Z.zajetyMiesiac(L, pm.wiekMies)) {
      // V (makieta V3 p. 3): „Ta wizyta ma już punkt…” tylko, gdy miesiąc zajmuje punkt dodany w tej wizycie (we.taWizyta).
      wynik.zajety = true;
      return stop(10, we.taWizyta && we.taWizyta.stan === 'ok' && we.taWizyta.id != null ? TEKSTY.zajety
        : TEKSTY.zajetyWczesniej(wiekTekstM(pm.wiekMies)));
    }
    var r = rodzajeKroku1(L, pm.wiekMies);
    if (!RODZAJE.some(function (t) { return r[t].ok; })) return stop(11, z.Z.TEKSTY.przerwa);
    wynik.aktywny = true;
    return stop(start ? 12 : 13, null);
  }

  // „Tylko odczyt” bez otwartej wizyty (wiersz 5, lista z punktami): wsteczny i edycja poprawiają NAJNOWSZĄ wizytę
  // (kanał „poprawka”), więc działają tylko w Gabinecie, w trybie przeglądania wersji z zapisem (snapshotId), gdy pokazana
  // wersja jest najnowszą wizytą pacjenta (ten sam snapshotId i ta sama rewizja). pierwsze — zdanie raty 2 (bezWizyty
  // przy dostępnej edycji wizyty w nagłówku Gabinetu, inaczej bezWizytyNowa). Podstany: 5a aktywne; 5b najnowsza
  // nieznana (oczekiwanie); 5c pokazana starsza wizyta; 5d ten sam zapis, inna rewizja; 5e błąd albo brak odczytu najnowszej; 5x nie dotyczy
  // (Karta w oknie, tryb inny niż przeglądanie, wizyta bez zapisu, requiresLatest) — samo zdanie raty 2.
  // we.poprawkaNieodswiezona — tę wersję poprawiła Karta, a widoku nie udało się przeładować (status bloku mówi to sam:
  // TEKSTY.poprawkaBezOdswiezenia z ponowieniem): 5d bez zdania „zmieniła się w innym miejscu” (to nieprawda — KR-2).
  function stanOdczytu(we, pierwsze) {
    function wynik(podstan, drugie, aktywne, czeka) {
      return { podstan: podstan, aktywne: !!aktywne, oczekiwanie: !!czeka, powod: drugie ? pierwsze + ' ' + drugie : pierwsze };
    }
    if (we.prezentacja !== 'gabinet' || we.tryb !== 'browse' || we.wymagaNajnowszej || !we.snapshotId) return wynik('5x', null);
    var n = we.najnowszaWersja;
    if (n === undefined) return wynik('5b', null, false, true);
    if (!n || n === 'blad') return wynik('5e', TEKSTY.bladNajnowszej);
    if (n.snapshotId !== we.snapshotId) return wynik('5c', TEKSTY.starszaOdczyt);
    if (n.rev !== we.rewizja) return wynik('5d', we.poprawkaNieodswiezona ? null : TEKSTY.zmienionaGdzieIndziej);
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
    if (n) return nie(trescUszkodzonych(n, kanalNaprawy(we).widoczna));
    if (we.zapisywanie) return nie(null);
    if (we.prezentacja !== 'gabinet' && !DECYZJE.zmianyWKarcieWOknie) return nie(TEKSTY.wOknie);
    if (we.zajeta && (!we.wiazanie || we.wiazanie.blocked)) return nie(null, true);
    if (!we.wiazanie) {
      // R-01 (2026-12-07): bez otwartej wizyty żadnych zmian listy — wsteczny i „Edytuj” niewidoczne.
      if (!DECYZJE.zmianyPozaWizyta) { zmiany.widoczne = false; return out; }
      var akcje = we.akcje || {}, edycja = !!(akcje.edit && akcje.edit.enabled && we.pokazanaNajnowsza);
      var o = stanOdczytu(we, edycja ? TEKSTY.bezWizyty : TEKSTY.bezWizytyNowa);
      out.podstanOdczytu = o.podstan;
      if (!o.aktywne) return nie(o.powod, o.oczekiwanie);
      // KR-14: kanał „poprawka” potrzebuje odczytu i zapisu wizyt sejfu, wyboru najnowszej i przeładowania przez Gabinet —
      // brak któregoś (we.gotowePoprawki === false) to wiersz 1, nie odmowa przy zapisie.
      if (we.gotowePoprawki === false) return nie(TEKSTY.brakModulow);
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
  // każdej edycji i każdego usunięcia; naprawa — „Napraw identyfikatory”, M 4–5).
  function maPowtorzoneId(lista) {
    var byly = Object.create(null), jest = false;
    obiekty(lista).forEach(function (p) { var k = '#' + String(p.id); if (byly[k]) jest = true; byly[k] = true; });
    return jest;
  }
  // Punkty listy, których String(id) ma też inny punkt — w porządku listy (najnowsze na górze), z dopiskiem w wierszu (M 4).
  function punktyPowtorzone(lista) {
    var ile = Object.create(null), L = obiekty(lista);
    L.forEach(function (p) { var k = '#' + String(p.id); ile[k] = (ile[k] || 0) + 1; });
    return porzadek(L).filter(function (p) { return ile['#' + String(p.id)] > 1; });
  }
  function tekstPowtorzonych(lista, wGabinecie) {
    return TEKSTY.powtorzoneOstrzezenie(punktyPowtorzone(lista).map(wiekPunktu), !!wGabinecie);
  }
  // Treść o uszkodzonych wpisach (VildaGhPunkty.komunikatyUszkodzonych) z drogą naprawy (M 9): w otwartej wizycie w Gabinecie
  // — przycisk pod ostrzeżeniem; poza nią — Karta w Gabinecie, w otwartej wizycie (VildaGhPunktZWiersza.TEKSTY.naprawa).
  function trescUszkodzonych(n, wGabinecie) {
    var z = zal(), k = z.A.komunikatyUszkodzonych(n);
    return k.tresc + (wGabinecie ? ' ' + TEKSTY.usunPrzyciskiem(n, k.przycisk) : z.Z.TEKSTY.naprawa(n));
  }
  // Ostrzeżenie nad tabelą (M 2, M 8): w otwartej wizycie w Gabinecie jak dotąd (przycisk pod nim); poza nią dwa pierwsze
  // zdania i to, gdzie usunąć wpis.
  function ostrzezenieUszkodzonych(n, wGabinecie) {
    var z = zal(), t = z.A.komunikatyUszkodzonych(n).ostrzezenie, i = t.indexOf(' Zapisywanie i usuwanie');
    return wGabinecie || i < 0 ? t : t.slice(0, i) + z.Z.TEKSTY.naprawa(n);
  }
  // Gdzie działa naprawa listy (M 8): tam, gdzie „Dodaj punkt wsteczny” — kanał „wizyta”, otwarta wizyta w Gabinecie. Te same
  // warunki co stanZmian, bez uszkodzonych wpisów i pacjenta bez punktów (lista z samymi uszkodzonymi wpisami też się
  // naprawia). { widoczna — przycisk w bloku (otwarta wizyta, także chwilowo zajęta), aktywna, oczekiwanie (aria-busy), powod }.
  function kanalNaprawy(we) {
    var k = { widoczna: false, aktywna: false, oczekiwanie: false, powod: null };
    function nie(powod, czeka) { k.widoczna = true; k.powod = powod || null; k.oczekiwanie = !!czeka; return k; }
    if (!we.gotowe || we.prezentacja !== 'gabinet') return k;
    if (we.zapisywanie) return nie(null);
    if (we.zajeta && (!we.wiazanie || we.wiazanie.blocked)) return we.wiazanie ? nie(null, true) : k;
    if (!we.wiazanie) return k;
    if (we.wiazanie.blocked || we.niespojna || we.zrodlo !== 'wizyta') {
      return nie(we.wiazanie.message || (we.niespojna === 'bez-wspolnego' ? TEKSTY.innaLista : TEKSTY.zablokowana));
    }
    if (we.tryb === 'edit') {
      if (we.najnowsza === undefined) return nie(null, true);
      if (we.najnowsza === 'blad') return nie(TEKSTY.zablokowana);
      if (we.najnowsza !== we.snapshotId && !DECYZJE.zmianyWStarszejWizycie) return nie(TEKSTY.starsza);
    }
    if (!we.pomiar || !we.pomiar.gotowy) return nie(TEKSTY.pomiarNiegotowy, true);
    k.widoczna = true; k.aktywna = true;
    return k;
  }

  // ---------- naprawa listy (decyzje M 1–12; funkcje czyste) ----------
  // Usunięcie uszkodzonych wpisów (M 1): lista bez wpisów niebędących obiektem — punkty te same i w tej samej kolejności (jak
  // „Usuń uszkodzony wpis” w DocPro). { ok (były uszkodzone), liczba, lista }.
  function naprawUszkodzone(lista) {
    var A = zal().A, L = Array.isArray(lista) ? lista : [], n = A.uszkodzone(L).length;
    return { ok: n > 0, liczba: n, lista: n ? A.bezUszkodzonych(L) : L.slice() };
  }
  // Dane punktu bez identyfikatora w postaci kanonicznej — „dokładna kopia” to punkt o tych samych danych we WSZYSTKICH
  // polach poza id, także zagnieżdżonych (uwaga z przeglądu 11.12: JSON.stringify z tablicą kluczy przepuszcza na każdym
  // poziomie tylko klucze z poziomu punktu, więc punkty różne w polu zagnieżdżonym wyglądały jak kopia i jeden znikał).
  // Klucze posortowane na każdym poziomie; liczba po wartości (NaN, ±Infinity i -0 osobno); undefined, brak klucza i null
  // są różne; obiekt w cyklu — znacznik unikalny. W razie wątpliwości punkty są różne i oba zostają (M 5).
  var licznikCyklu = 0;
  function kanon(x, stos) {
    if (x === undefined) return 'u';
    if (x === null) return 'null';
    if (typeof x === 'number') return 'n' + (Object.is(x, -0) ? '-0' : String(x));
    if (typeof x === 'string') return JSON.stringify(x);
    if (typeof x === 'boolean') return x ? 'true' : 'false';
    if (typeof x !== 'object') return typeof x + ':' + String(x);
    if (stos.indexOf(x) >= 0) { licznikCyklu += 1; return '~cykl' + licznikCyklu; }
    stos.push(x);
    var t = Array.isArray(x)
      ? '[' + Array.prototype.map.call(x, function (v) { return kanon(v, stos); }).join(',') + ']'
      : '{' + Object.keys(x).sort().map(function (k) { return JSON.stringify(k) + ':' + kanon(x[k], stos); }).join(',') + '}';
    stos.pop();
    return t;
  }
  function odciskDanych(p) {
    var stos = [p];
    return '{' + Object.keys(p).filter(function (k) { return k !== 'id'; }).sort().map(function (k) {
      return JSON.stringify(k) + ':' + kanon(p[k], stos);
    }).join(',') + '}';
  }
  // Identyfikator z naprawy (M 5–6): pierwotny identyfikator + „~n” + numer, np. „x~n1” (po kolejnej naprawie „x~n1~n1”).
  // Pierwotny identyfikator zostaje w nowym, więc pochodzenie punktu (M 6, wczesniejszePunkty; DocPro ghZWczesniejszej)
  // nie zależy od jego danych — poprawka dawki czy pomiaru w tej wizycie go nie zmienia. idPrzedNaprawa — identyfikator
  // sprzed ostatniej naprawy albo null (zwykły identyfikator).
  var ID_NAPRAWY = /^([\s\S]*?)~n\d+$/;
  function idPrzedNaprawa(id) {
    var m = ID_NAPRAWY.exec(String(id));
    return m ? m[1] : null;
  }
  // Naprawa identyfikatorów (M 5): w każdej grupie punktów o tym samym String(id), w kolejności listy, pierwszy zostaje;
  // kolejny z danymi już widzianymi w tej grupie to dokładna kopia — znika; kolejny z innymi danymi dostaje identyfikator
  // z naprawy (pierwotny + „~n” + najmniejszy numer bez kolizji z identyfikatorami listy), reszta danych bez zmian, id na
  // początku rekordu. Wpisy niebędące obiektem zostają na miejscu (naprawia je naprawUszkodzone). { ok (była zmiana), lista,
  // kopie: [punkt usunięty], nowe: [{ punkt (z nowym id), stareId }] }.
  function naprawIdentyfikatory(lista) {
    var L = Array.isArray(lista) ? lista : [];
    var zajete = Object.create(null), grupy = Object.create(null), po = [], kopie = [], nowe = [];
    obiekty(L).forEach(function (p) { zajete['#' + String(p.id)] = true; });
    L.forEach(function (p) {
      if (Object(p) !== p) { po.push(p); return; }
      var k = '#' + String(p.id), od = odciskDanych(p);
      if (!grupy[k]) { grupy[k] = [od]; po.push(p); return; }
      if (grupy[k].indexOf(od) >= 0) { kopie.push(p); return; }
      grupy[k].push(od);
      var id, n = 0;
      do { n += 1; id = String(p.id) + '~n' + n; } while (zajete['#' + id]);
      zajete['#' + id] = true;
      var q = { id: id };
      Object.keys(p).forEach(function (x) { if (x !== 'id') q[x] = p[x]; });
      nowe.push({ punkt: q, stareId: String(p.id) });
      po.push(q);
    });
    return { ok: kopie.length + nowe.length > 0, lista: po, kopie: kopie, nowe: nowe };
  }
  // Linia po naprawie (M 3, M 5) — z wyniku naprawUszkodzone albo naprawIdentyfikatory.
  function tekstNaprawy(rodzaj, r) {
    return rodzaj === 'uszkodzone' ? TEKSTY.usunietoUszkodzone(r.liczba)
      : TEKSTY.naprawionoId(porzadek(r.kopie).map(wiekPunktu), porzadek(r.nowe.map(function (x) { return x.punkt; })).map(wiekPunktu));
  }

  // ---------- WK 4: punkty leczenia w jednym wieku (decyzje właściciela 2026-12-12; funkcje czyste) ----------
  // Grupy punktów listy (rodzaj Włączenie, Kontynuacja albo Zakończenie, wiek > 0) w jednym wieku w latach i miesiącach
  // (VildaGhPunktZWiersza.wiekMiesPunktu — ten sam wiek co reguła „jeden punkt na wiek”) — tylko grupy z co najmniej dwoma
  // punktami, od najmłodszego wieku; punkty grupy w porządku listy (porzadek). [{ wiekMies, punkty }].
  function grupyWieku(lista) {
    var wg = Object.create(null), wieki = [];
    obiekty(lista).forEach(function (p) {
      if (RODZAJE.indexOf(p.type) < 0) return;
      var m = wiekM(p);
      if (!(m > 0)) return;
      if (!wg[m]) { wg[m] = []; wieki.push(m); }
      wg[m].push(p);
    });
    return wieki.filter(function (m) { return wg[m].length > 1; }).sort(function (a, b) { return a - b; })
      .map(function (m) { return { wiekMies: m, punkty: porzadek(wg[m]) }; });
  }
  // Rodzaj punktu po połączeniu (WK 4 p. 4): Włączenie, gdy w grupie jest Włączenie; Zakończenie, gdy jest Zakończenie; inaczej
  // Kontynuacja. Zakończenie i Włączenie w jednej grupie (dwa kursy w jednym wieku) — null: bez łączenia.
  function rodzajLaczenia(punkty) {
    var t = (punkty || []).map(function (p) { return p && p.type; });
    var W = t.indexOf('start') >= 0, Z = t.indexOf('end') >= 0;
    if (W && Z) return null;
    return W ? 'start' : (Z ? 'end' : 'continue');
  }
  // „dwa punkty” / „trzy punkty” / „cztery punkty” / „5 punktów” (bez „leczenia”).
  function liczbaPunktow(n) {
    var slowa = { 2: 'dwa', 3: 'trzy', 4: 'cztery' };
    return (slowa[n] || String(n)) + (n >= 2 && n <= 4 ? ' punkty' : ' punktów');
  }
  // „1 punkt” / „3 punkty” / „5 punktów” / „22 punkty” (krok 5-0: przycisk i linia stanu jak na makiecie K5-3).
  function punktyCyfra(n) {
    var t = n % 100, j = n % 10;
    return n + (n === 1 ? ' punkt' : (j >= 2 && j <= 4 && (t < 12 || t > 14) ? ' punkty' : ' punktów'));
  }
  // Rodzaje punktów grupy w bierniku, z liczbą przy powtórzeniach: „Włączenie leczenia i Kontynuację leczenia”, „dwie
  // Kontynuacje leczenia”; kolejność pierwszych wystąpień w porządku listy.
  var BIERNIK = { start: 'Włączenie leczenia', continue: 'Kontynuację leczenia', end: 'Zakończenie leczenia' };
  var MNOGA = { start: ['dwa', 'Włączenia leczenia', 'Włączeń leczenia'], continue: ['dwie', 'Kontynuacje leczenia', 'Kontynuacji leczenia'],
    end: ['dwa', 'Zakończenia leczenia', 'Zakończeń leczenia'] };
  function rodzajeGrupy(punkty) {
    var ile = Object.create(null), kolejnosc = [];
    (punkty || []).forEach(function (p) { if (!ile[p.type]) { ile[p.type] = 0; kolejnosc.push(p.type); } ile[p.type] += 1; });
    var czesci = kolejnosc.map(function (t) {
      var n = ile[t], m = MNOGA[t];
      if (n === 1) return BIERNIK[t];
      if (n === 2) return m[0] + ' ' + m[1];
      if (n <= 4) return (n === 3 ? 'trzy' : 'cztery') + ' ' + m[1];
      return n + ' ' + m[2];
    });
    return czesci.length < 2 ? czesci.join('') : czesci.slice(0, -1).join(', ') + ' i ' + czesci[czesci.length - 1];
  }
  // Ostrzeżenie nad listą (WK 4 p. 1–2, 4, 6): wGabinecie — łączenie w tej wizycie; inaczej, gdzie je zrobić.
  function tekstGrupy(g, wGabinecie) {
    return TEKSTY.laczenieOstrzezenie(wiekTekstM(g.wiekMies), liczbaPunktow(g.punkty.length) + '', rodzajeGrupy(g.punkty),
      rodzajLaczenia(g.punkty) === null, !!wGabinecie);
  }
  // Preparat i dawka punktu w okienku łączenia: „Genotropin 12 mg, 0,9 mg/d”.
  function opisLeczenia(p) {
    return [pustePole(p.drug) ? null : String(p.drug), dawkaTekstu(p) || null].filter(function (x) { return x; }).join(', ');
  }
  // Dane karty wyboru: „Genotropin 12 mg · 0,9 mg/d (0,033 mg/kg/d) · 130,0 cm · 27,0 kg”.
  function opisKartyLaczenia(p) {
    var wl = wierszListy(p), dawka = wl.dawka && wl.dawka !== '—' ? wl.dawka + (wl.naKg && wl.naKg !== '—' ? ' (' + wl.naKg + ')' : '') : null;
    return [pustePole(p.drug) ? null : String(p.drug), dawka, wl.pomiar !== '—' ? wl.pomiar : null]
      .filter(function (x) { return x; }).join(' · ');
  }
  function pomiarTekstu(p) {
    var h = miara(dodatnia(p.height)), m = miara(dodatnia(p.weight));
    return h != null && m != null ? h + ' cm, ' + m + ' kg' : '';
  }
  // Plan połączenia (WK 4 p. 3–5, 7): lista (robocza), wiek grupy w miesiącach, String(id) wybranego punktu (jego dane zostają),
  // wczesniejsze — id punktów z wcześniejszych wizyt (wczesniejszePunkty; nie-tablica: każdy pozostały punkt unieważniony —
  // ślad w Notatkach zamiast cichego usunięcia). Wybrany punkt zostaje na swoim miejscu, z tym samym id i danymi, z rodzajem
  // rodzajLaczenia; pozostałe punkty grupy znikają z listy — z wcześniejszej wizyty: unieważnione (notatka „Punkt
  // zdublowany”), dodane w tej wizycie: usunięte. Lista „po” musi przejść regułę zmiany (VildaGhPunkty.sprawdzZmiane).
  // Wynik { ok, rodzaj, wiekMies, zostaje, wybrany, inne, uniewaznione, usuniete, lista } albo odmowa okna.
  function planLaczenia(lista, wiekMies, idWybranego, wczesniejsze) {
    var z = zal(), A = z.A, L = Array.isArray(lista) ? lista : [];
    var n = A.uszkodzone(L).length;
    if (n) return odmowaOkna('uszkodzone', trescUszkodzonych(n, true));
    if (maPowtorzoneId(L)) return odmowaOkna('powtorzone-id', A.KOMUNIKATY.powtorzoneId);
    var g = grupyWieku(L).filter(function (x) { return x.wiekMies === wiekMies; })[0];
    if (!g) return odmowaOkna('brak-grupy', TEKSTY.polaczNieaktualne);
    var rodzaj = rodzajLaczenia(g.punkty);
    if (!rodzaj) return odmowaOkna('dwa-kursy', tekstGrupy(g, true));
    var wybrany = idWybranego == null ? null : g.punkty.filter(function (p) { return String(p.id) === String(idWybranego); })[0];
    if (!wybrany) return odmowaOkna('wybor', TEKSTY.polaczWybierz, ['wybor']);
    var zostaje = Object.assign({}, wybrany, { type: rodzaj });
    var inne = g.punkty.filter(function (p) { return p !== wybrany; });
    var po = [];
    L.forEach(function (c) { if (c === wybrany) po.push(zostaje); else if (inne.indexOf(c) < 0) po.push(c); });
    var rz = A.sprawdzZmiane(L, po);
    if (!rz.ok) return odmowaOkna(rz.kod, rz.komunikat);
    var wcz = Array.isArray(wczesniejsze) ? wczesniejsze.map(String) : null;
    var uw = inne.filter(function (p) { return !wcz || wcz.indexOf(String(p.id)) >= 0; });
    return { ok: true, rodzaj: rodzaj, wiekMies: wiekMies, zostaje: zostaje, wybrany: wybrany, inne: inne, uniewaznione: uw,
      usuniete: inne.filter(function (p) { return uw.indexOf(p) < 0; }), lista: po };
  }
  // Linia stanu po połączeniu (WK 9): „Połączono punkty z 10 l. 0 mies.: zostało Włączenie leczenia (Genotropin 12 mg, 0,9 mg/d).
  // Drugi punkt unieważniony — przyczyna w Notatkach.” (dopisek o wskaźnikach — komunikatPoZmianie).
  function tekstPoLaczeniu(r) {
    var nazwa = w.VildaGhPunktZWiersza.NAZWY_RODZAJOW[r.rodzaj] || 'punkt';
    var zostalo = (r.rodzaj === 'continue' ? 'została ' : 'zostało ') + nazwa;
    return TEKSTY.polaczono(wiekTekstM(r.wiekMies), zostalo, opisLeczenia(r.zostaje), r.uniewaznione.length, r.usuniete.length);
  }

  // ---------- krok 5-0, A i B: operacje na kursach (decyzje właściciela K5 1–13, 2026-12-12; funkcje czyste) ----------
  // Kurs zamknięty Zakończeniem, po którym jest kolejny kurs (VildaTrajectoryAnalysis.ghKursy — te same obiekty punktów),
  // z punktem o String(id): { kurs, nastepny } albo null (punkt w ostatnim kursie, poza kursami, brak reguły kursów).
  function kursZamknietyPunktu(lista, id) {
    var G = w.VildaTrajectoryAnalysis;
    if (!G || typeof G.ghKursy !== 'function') return null;
    var kursy = G.ghKursy(obiekty(lista)), klucz = String(id);
    for (var i = 0; i < kursy.length - 1; i += 1) {
      var jest = kursy[i].punkty.some(function (p) { return String(p.id) === klucz; });
      if (jest) return kursy[i].b != null ? { kurs: kursy[i], nastepny: kursy[i + 1] } : null;
    }
    return null;
  }
  // „7 l. 0 mies. – 9 l. 0 mies.”
  function zakresKursu(k) { return wiekTekstM(k.a) + ' – ' + wiekTekstM(k.b); }
  // Wspólny początek planów: uszkodzone wpisy i powtórzone id — odmowa jak przy połączeniu punktów; kurs zamknięty z punktem.
  function kursDoPlanu(L, id) {
    var A = zal().A, n = A.uszkodzone(L).length;
    if (n) return odmowaOkna('uszkodzone', tekstUniewaznienia(trescUszkodzonych(n, true)));
    if (maPowtorzoneId(L)) return odmowaOkna('powtorzone-id', tekstUniewaznienia(A.KOMUNIKATY.powtorzoneId));
    var k = kursZamknietyPunktu(L, id);
    return k ? Object.assign({ ok: true }, k) : odmowaOkna('brak-kursu', TEKSTY.kursZmieniony);
  }
  // Punkty z wcześniejszych wizyt (wczesniejsze — wczesniejszePunkty; nie-tablica: każdy punkt jest z wcześniejszej wizyty,
  // ślad w Notatkach zamiast cichego usunięcia) — unieważnione; dodane w tej wizycie — usunięte (decyzja K5 2).
  function podzialWczesniejszych(punkty, wczesniejsze) {
    var wcz = Array.isArray(wczesniejsze) ? wczesniejsze.map(String) : null;
    var uw = punkty.filter(function (p) { return !wcz || wcz.indexOf(String(p.id)) >= 0; });
    return { uniewaznione: uw, usuniete: punkty.filter(function (p) { return uw.indexOf(p) < 0; }) };
  }
  // A (K5 1–2): „Unieważnij cały kurs” — lista „po” bez wszystkich punktów kursu z punktem id; reguła zmiany listy
  // (VildaGhPunkty.sprawdzZmiane) jak przy usunięciu. Wynik { ok, tryb: 'kurs', kurs, nastepny, punkty, uniewaznione,
  // usuniete, zmienione: [], lista } albo odmowa okna.
  function planUniewaznieniaKursu(lista, id, wczesniejsze) {
    var A = zal().A, L = Array.isArray(lista) ? lista : [];
    var k = kursDoPlanu(L, id);
    if (!k.ok) return k;
    var punkty = k.kurs.punkty.slice();
    var po = L.filter(function (c) { return punkty.indexOf(c) < 0; });
    var rz = A.sprawdzZmiane(L, po);
    if (!rz.ok) return odmowaOkna(rz.kod, tekstUniewaznienia(rz.komunikat));
    var d = podzialWczesniejszych(punkty, wczesniejsze);
    return { ok: true, tryb: 'kurs', kurs: k.kurs, nastepny: k.nastepny, punkty: punkty, uniewaznione: d.uniewaznione,
      usuniete: d.usuniete, zmienione: [], lista: po };
  }
  // B (K5 3–4): „Połącz kursy” — tylko na Zakończeniu kursu, gdy kolejny kurs ma Włączenie. Zakończenia kursu (zwykle jedno;
  // zdublowane Zakończenie — ghKursy — też) znikają z listy: z wcześniejszej wizyty unieważnione, dodane w tej wizycie
  // usunięte; Włączenie kolejnego kursu zostaje na swoim miejscu, z tym samym id i danymi, jako Kontynuacja (jak L 8 —
  // sprawdzZmiane z opcją wlaczenieNaKontynuacje). Wynik { ok, tryb: 'polacz', kurs, nastepny, punkty (Zakończenia),
  // uniewaznione, usuniete, zmienione: [{ przed, po }], wlaczenie (Kontynuacja), lista } albo odmowa okna.
  function planPolaczeniaKursow(lista, id, wczesniejsze) {
    var A = zal().A, L = Array.isArray(lista) ? lista : [];
    var k = kursDoPlanu(L, id);
    if (!k.ok) return k;
    var klucz = String(id), W = k.nastepny.wlaczenie;
    var punkt = k.kurs.punkty.filter(function (p) { return String(p.id) === klucz; })[0];
    if (!punkt || punkt.type !== 'end' || !W) return odmowaOkna('brak-kursu', TEKSTY.kursZmieniony);
    var konce = k.kurs.punkty.filter(function (p) { return p.type === 'end'; });
    var nowyW = Object.assign({}, W, { type: 'continue' });
    var po = [];
    L.forEach(function (c) { if (c === W) po.push(nowyW); else if (konce.indexOf(c) < 0) po.push(c); });
    var rz = A.sprawdzZmiane(L, po, { wlaczenieNaKontynuacje: String(W.id) });
    if (!rz.ok) return odmowaOkna(rz.kod, tekstUniewaznienia(rz.komunikat));
    var d = podzialWczesniejszych(konce, wczesniejsze);
    return { ok: true, tryb: 'polacz', kurs: k.kurs, nastepny: k.nastepny, punkty: konce, uniewaznione: d.uniewaznione,
      usuniete: d.usuniete, zmienione: [{ przed: W, po: nowyW }], wlaczenie: nowyW, lista: po };
  }
  // Plany paska dla punktu, którego nie da się unieważnić osobno (ocenUniewaznienia: 'kurs-bez-wlaczenia' albo
  // 'kursy-sprzeczne'): { kurs (A) albo null, polacz (B) albo null }; oba null — zostaje dzisiejsza odmowa.
  function planyKursu(lista, id, wczesniejsze, kodOdmowy) {
    if (!DECYZJE.operacjeNaKursach || (kodOdmowy !== 'kurs-bez-wlaczenia' && kodOdmowy !== 'kursy-sprzeczne')) return { kurs: null, polacz: null };
    var a = planUniewaznieniaKursu(lista, id, wczesniejsze), b = planPolaczeniaKursow(lista, id, wczesniejsze);
    return { kurs: a.ok ? a : null, polacz: b.ok ? b : null };
  }
  // 5D 4: plan usunięcia całego kursu, gdy punktu dodanego w tej wizycie nie da się usunąć osobno (te same dwa kody odmowy).
  // Tylko kurs, którego WSZYSTKIE punkty dodano w tej wizycie; bez listy wcześniejszych punktów albo z choć jednym
  // wcześniejszym punktem — null (zostaje odmowa). Także na Zakończeniu — bez wyboru „połącz kursy”.
  function planUsunieciaKursu(lista, id, wczesniejsze, kodOdmowy) {
    var pl = Array.isArray(wczesniejsze) ? planyKursu(lista, id, wczesniejsze, kodOdmowy).kurs : null;
    return pl && !pl.uniewaznione.length ? Object.assign(pl, { tryb: 'usun' }) : null;
  }
  // „Włączenie 7 l. 0 mies., Kontynuacja 8 l. 0 mies., Zakończenie 9 l. 0 mies.” (K5-4, opis opcji „unieważnij kurs”).
  function punktyKursuKrotko(punkty) {
    return porzadekRosnacy(punkty).map(function (p) { return (KROTKO[p.type] || 'Punkt') + ' ' + wiekPunktu(p); }).join(', ');
  }
  // Punkty od najmłodszego wieku (kolejność kursu), przy równym wieku — kolejność wejścia.
  function porzadekRosnacy(punkty) {
    return (punkty || []).map(function (p, i) { return { p: p, i: i, m: wiekM(p) }; })
      .sort(function (x, y) { return (x.m || 0) - (y.m || 0) || x.i - y.i; }).map(function (x) { return x.p; });
  }
  // Linia stanu po zapisie (K5-3, K5-4; dopisek o wskaźnikach — komunikatPoZmianie).
  function tekstPoKursie(plan) {
    if (plan.tryb === 'polacz') return TEKSTY.kursyPolaczono(wiekTekstM(plan.kurs.b), wiekPunktu(plan.wlaczenie));
    if (plan.tryb === 'usun') return TEKSTY.kursUsunieto(zakresKursu(plan.kurs), plan.punkty.length);
    return TEKSTY.kursUniewazniono(zakresKursu(plan.kurs), plan.punkty.length);
  }

  // ---- krok 5-0, C: wcześniejszy kurs leczenia (decyzje właściciela K5 6–10, 2026-12-12; makieta K5-5, K5-6) ----
  // Obecne leczenie: ostatni kurs listy (ghKursy) — wiek jego Włączenia, a kurs bez Włączenia — wiek pierwszego punktu;
  // liczba kursów listy. Pusta lista albo brak reguły kursów — null.
  function obecneLeczenie(lista) {
    var G = w.VildaTrajectoryAnalysis;
    if (!G || typeof G.ghKursy !== 'function') return null;
    var kursy = G.ghKursy(obiekty(lista)), k = kursy[kursy.length - 1];
    if (!k) return null;
    return { wiekMies: k.wlaczenie ? wiekM(k.wlaczenie) : k.a, kursy: kursy.length, wlaczenie: !!k.wlaczenie };
  }
  // Zasada wcześniejszego kursu pod polami okna (makieta K5-5) — to samo zdanie w odmowie, gdy kurs jej nie spełnia.
  function tekstZasadyKursu(lista) {
    var ob = obecneLeczenie(lista);
    return TEKSTY.kursWczZasada(ob ? wiekTekstM(ob.wiekMies) : null, !!ob && ob.kursy > 1);
  }
  var KOLEJNOSC_POL_KURSU = ['program', 'preparat', 'w-lata', 'w-miesiace', 'w-wzrost', 'w-masa', 'w-podawana',
    'z-lata', 'z-miesiace', 'z-wzrost', 'z-masa', 'z-podawana'];
  var POLA_WIEKU_KURSU = ['w-lata', 'w-miesiace', 'z-lata', 'z-miesiace'];
  // Wcześniejszy kurs (K5 6–8): Włączenie i Zakończenie dopisane naraz — tylko tak kurs jest od razu zgodny z regułą kursów
  // (każdy z tych punktów osobno dostałby odmowę). Reguły kursów te same co dziś (K5 8): na końcu VildaGhPunkty.sprawdzZmiane
  // listy z oboma punktami (dodanie bez dawnych odmów). Kolejność: uszkodzone wpisy → złe pola obu sekcji naraz (pomiar jak
  // pomiarZPol, dawka > 0; pola z przedrostkiem 'w-' / 'z-') → program i preparat → Zakończenie co najmniej miesiąc po
  // Włączeniu → wiek zajęty przez inny punkt (jeden punkt na wiek, tekst WK6) → punkt istniejący między Włączeniem
  // a Zakończeniem (kurs zachodzi na inny) → Zakończenie nie przed pierwszym punktem obecnego leczenia → kolizja pomiaru (12 A, jak punkt wsteczny) → punkty (polaZPodawanej
  // 'wsteczny', bez wieku kostnego i IGF-1) → sprawdzZmiane: odmowa przy kursie, który zaczyna się zaraz po Zakończeniu
  // od punktu innego niż Włączenie — TEKSTY.kursWczBezWlaczenia; inna — zasada kursu. pomiarW, pomiarZ — pola sekcji
  // (napisy jak w polach albo wynik pomiarZPol), wybor — { program, preparat, podawanaW, podawanaZ }, dane — jak
  // ocenWstecznego. Wynik { ok, wlaczenie, zakonczenie, lista: lista + oba punkty na końcu } albo odmowa okna.
  function ocenWczesniejszegoKursu(lista, pomiarW, pomiarZ, wybor, dane) {
    var z = zal(), A = z.A, L = Array.isArray(lista) ? lista : [], x = wybor || {};
    var n = A.uszkodzone(L).length;
    if (n) return odmowaOkna('uszkodzone', trescUszkodzonych(n, true));
    if (maPowtorzoneId(L)) return odmowaOkna('powtorzone-id', A.KOMUNIKATY.powtorzoneId);
    var sekcje = [{ s: 'w', typ: 'start', pm: pomiarOkna(pomiarW), dawka: x.podawanaW },
      { s: 'z', typ: 'end', pm: pomiarOkna(pomiarZ), dawka: x.podawanaZ }];
    var zle = [];
    sekcje.forEach(function (q) {
      q.podawana = liczbaPola(q.dawka);
      q.pm.bledne.forEach(function (k) { zle.push(q.s + '-' + k); });
      if (!(q.podawana > 0)) zle.push(q.s + '-podawana');
    });
    var pola = KOLEJNOSC_POL_KURSU.filter(function (k) { return zle.indexOf(k) >= 0; });
    if (pola.length) return odmowaOkna('wartosci', A.KOMUNIKATY.wartosci, pola);
    if (pustePole(x.program) || pustePole(x.preparat)) return odmowaOkna('program', TEKSTY.programPusty, ['program', 'preparat']);
    var mW = sekcje[0].pm.wiekMies, mZ = sekcje[1].pm.wiekMies, zasada = tekstZasadyKursu(L);
    if (!(mZ > mW)) return odmowaOkna('kurs-kolejnosc', zasada, ['z-lata', 'z-miesiace']);
    for (var i = 0; i < sekcje.length; i += 1) {
      var q = sekcje[i];
      if (z.Z.zajetyMiesiac(L, q.pm.wiekMies)) {
        return odmowaOkna('zajety-miesiac', z.Z.TEKSTY.zajetyMiesiac(q.pm.wiekMies), [q.s + '-lata', q.s + '-miesiace']);
      }
    }
    if (obiekty(L).some(function (p) { var m = wiekM(p); return m > mW && m < mZ; })) {
      return odmowaOkna('kurs-zachodzi', zasada, POLA_WIEKU_KURSU.slice());
    }
    // Kurs w całości po początku obecnego leczenia to nie wcześniejszy kurs (K5 8, zasada pod polami okna). Przy obecnym
    // leczeniu zakończonym (ostatni punkt — Zakończenie) reguła kursów przyjęłaby taki kurs jako nowe obecne leczenie,
    // więc sprawdzenie wprost: Zakończenie przed pierwszym punktem obecnego leczenia (uwaga przeglądu PR, 2026-12-13).
    var ob = obecneLeczenie(L);
    if (ob && !(mZ < ob.wiekMies)) return odmowaOkna('kurs-po-obecnym', zasada, POLA_WIEKU_KURSU.slice());
    for (var j = 0; j < sekcje.length; j += 1) {
      var k = kolizjaPomiaru(L, sekcje[j].pm, { rodzaj: 'wsteczny', id: null, dane: dane });
      if (k) return odmowaOkna(k.kod, k.komunikat, k.pola.map(function (f) { return sekcje[j].s + '-' + f; }));
    }
    var punkty = [];
    for (var m = 0; m < sekcje.length; m += 1) {
      var t = sekcje[m], su = t.pm.surowe;
      var r = A.polaZPodawanej({ typ: t.typ, lata: su.lata, miesiace: su.miesiace, masa: su.masa, wzrost: su.wzrost,
        wiekKostny: '', podawana: t.podawana, preparat: String(x.preparat), program: String(x.program), igf1: '', dniIgf: '' },
      'wsteczny');
      if (!r.ok) return odmowaOkna('wartosci', r.komunikat, [t.s + '-podawana']);
      var punkt = A.punkt(A.noweId(), r.pola);
      przeniesPomiar(punkt, t.pm, m === 0 ? pomiarW : pomiarZ);
      punkty.push(punkt);
    }
    var po = L.concat(punkty), rz = A.sprawdzZmiane(L, po);
    if (!rz.ok) {
      if (rz.kod === 'brak-modulu' || rz.kod === 'powtorzone-id') return odmowaOkna(rz.kod, rz.komunikat);
      // Kurs zaczynający się zaraz po Zakończeniu od punktu innego niż Włączenie (obecne leczenie bez Włączenia, L 1–12):
      // po Zakończeniu reguła wymaga Włączenia — najpierw trzeba je dopisać.
      var G = w.VildaTrajectoryAnalysis, kursy = G.ghKursy(obiekty(L));
      var dalej = obiekty(L).filter(function (p) { return wiekM(p) > mZ; })
        .sort(function (a, b) { return wiekM(a) - wiekM(b); })[0];
      var kursDalej = dalej ? kursy.filter(function (kk) { return kk.punkty.indexOf(dalej) >= 0; })[0] : null;
      if (kursDalej && !kursDalej.wlaczenie && kursDalej.punkty[0] === dalej) return odmowaOkna('kurs-bez-wlaczenia', TEKSTY.kursWczBezWlaczenia);
      return odmowaOkna('kursy-sprzeczne', zasada, POLA_WIEKU_KURSU.slice());
    }
    return { ok: true, wlaczenie: punkty[0], zakonczenie: punkty[1], lista: po };
  }
  function tekstPoKursieWczesniejszym(r) { return TEKSTY.kursWczZapisano(wiekPunktu(r.wlaczenie), wiekPunktu(r.zakonczenie)); }

  function komunikatPoZapisie(punkt, tryb, ok) {
    if (!ok) return { stan: 'blad', tekst: TEKSTY.bladWizyty };
    var dawka = w.VildaGhDawka.opisDawkiPunktu(punkt).dawka;
    return { stan: 'ok', tekst: TEKSTY.zapisano(w.VildaGhPunktZWiersza.NAZWY_RODZAJOW[punkt.type] || 'punkt', wiekPunktu(punkt),
      dawka && dawka !== '—' ? dawka : '') + (tryb === 'new' && !DECYZJE.przeliczanieOdRazu ? TEKSTY.przelicza : TEKSTY.przeliczone) };
  }

  // Punkt „ta wizyta” z innym wzrostem lub masą niż pomiar wizyty (Q8). V (decyzja właściciela 2026-12-10, makieta V3
  // p. 2): tylko punkt dodany w tej wizycie (idTej — punktDodanyWWizycie) z miesiąca wieku pomiaru; bez pewnego powiązania
  // (idTej null) — bez ostrzeżenia: inny pomiar kilka tygodni po wcześniejszej wizycie to nie błąd tamtej wizyty.
  function rozniSiePomiarem(lista, pm, idTej) {
    if (!pm || !pm.kompletny || idTej == null) return false;
    return obiekty(lista).some(function (p) {
      return String(p.id) === String(idTej) && wiekM(p) === pm.wiekMies && (Number(p.height) !== pm.wzrost || Number(p.weight) !== pm.masa);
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

  // P-WIEK-KOSTNY-ODCZYT: wiek kostny wpisany w oknie ma ten sam zakres co w każdym odczycie. Wartość zapisana wcześniej
  // w punkcie i niezmieniona w oknie nie zatrzymuje poprawki innego pola.
  function odmowaWiekuKostnego(pm, zapisany) {
    var bk = pm.wiekKostny;
    return bk == null || bk > 0 && bk <= 20 || bk === liczbaPola(zapisany) ? null
      : odmowaOkna('wiek-kostny', TEKSTY.wiekKostnyZakres, ['wiekKostny']);
  }

  // Odcisk punktu — ta sama reguła co ghPointKey w vilda_patient_treatment_ui.js: JSON z kluczami najwyższego poziomu
  // posortowanymi. To nie jest odcisk całej treści: JSON.stringify z listą kluczy filtruje nią także obiekty zagnieżdżone
  // (różnica tylko w obcym polu-obiekcie daje ten sam odcisk), a NaN i null dają to samo. Punkty VildaGhPunkty i monitora
  // DocPro są płaskie (KLUCZE: liczby, napisy, null), więc odcisk rozróżnia każdą ich zmianę; obce pola zagnieżdżone nie
  // giną, bo zmiana zawsze powstaje na świeżej liście (edycja: kopia świeżego punktu z nowymi polami, usunięcie: usun na
  // świeżej liście). Zmiana reguły — tylko razem z gospodarzem (różnicowy test z ghPointKey i sameGhList).
  // Edycja i usunięcie zapisują tylko punkt o tym samym odcisku co przy otwarciu okna (wzorzec P-GH-EDYCJA-ODCISK).
  // Celowo bez pól zagnieżdżonych (decyzja właściciela 2026-12-11, P-GH-ODCISK-PUNKTU): dokładniejszy odcisk dawałby tylko
  // fałszywe „punkt się zmienił” po zmianie, której lekarz nie widzi, i fałszywe „nie zapisano” po udanym zapisie
  // (rownaLista w sprawdzeniu przerwanego zapisu i w zapisanaLista); danych nie chroniłby lepiej.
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
  // Punkt = ten sam obiekt na liście (indexOf); obiekt spoza listy (także o tym samym id co punkt listy) — program poza
  // edycją (jak monitor dla punktu, którego nie ma), bez łączenia pól dwóch różnych obiektów. Brak programu — ''.
  function programEdycji(lista, punkt, preparat) {
    var L = obiekty(lista), p = Object(punkt) === punkt && L.indexOf(punkt) >= 0 ? punkt : null;
    if (!p) return programPozaEdycji(L).program;
    if (p.program) return String(p.program);
    var km = kursyMonitora(L);
    var wiersz = km ? km.wgPunktu.get(p) : null;
    var dotad = programDawny(km, L, wiersz && wiersz.kurs ? wiersz.kurs : (km ? km.biezacy : null));
    var kr = km && km.wiele ? km.wgPunktu.get(p) : null;
    var kurs = kr && kr.kurs ? kr.kurs.punkty : wgWieku(L);
    var i = kurs.indexOf(p);
    var edytowany = Object.assign({}, p, { drug: preparat || p.drug });
    return biezacy((i >= 0 ? kurs.slice(0, i) : []).concat([edytowany])).program || dotad;
  }

  // Poprawka B po przeglądzie (5A13 1): miejsce wieku (miesiące) względem kursów reguły kursów (ghKursy: a — wiek pierwszego
  // punktu kursu, b — wiek Zakończenia albo null): 'kurs' — w trakcie kursu (od pierwszego punktu do Zakończenia; kurs
  // otwarty — także po ostatnim punkcie); 'poZakonczeniu' — po Zakończeniu któregoś kursu, poza kursem; null — przed
  // pierwszym kursem albo bez kursów (moduł kursów niedostępny — też null, rodzaj jak bez pomiaru).
  function miejsceWKursach(L, wiek) {
    var G = zal().G, kursy;
    try { kursy = G && typeof G.ghKursy === 'function' ? G.ghKursy(L) : []; } catch (e) { kursy = []; }
    if (!Array.isArray(kursy)) return null;
    if (kursy.some(function (k) { return wiek >= k.a && (k.b == null || wiek <= k.b); })) return 'kurs';
    return kursy.some(function (k) { return k.b != null && wiek > k.b; }) ? 'poZakonczeniu' : null;
  }

  // Wartości domyślne okna punktu wstecznego: rodzaj — rodzajeWsteczne; program i preparat — bieżące kursu jak w DocPro
  // (programPozaEdycji; program spoza danych → pierwszy program danych; lek spoza programu → preparat domyślny programu,
  // inaczej pierwszy); dawka — pusta (decyzja właściciela P-3, DECYZJE.dawkaWstecznegoPusta), także po „Zapisz i dodaj kolejny”.
  // 5a, poprawka B (decyzja właściciela 5A13 1, plansza 5A9): pomiar — pola okna z pomiarem wiersza Startu („Dodaj punkt GH
  // w Karcie pacjenta”, polaPomiaru); wtedy rodzaj domyślny wynika z wieku TEGO pomiaru według reguły kursów — ta sama
  // funkcja co w oknie „Dodaj punkt z tej wizyty” (rodzajeKroku1(lista, wiek).domyslny), ale tylko w dwóch przypadkach
  // z decyzji (poprawka B po przeglądzie, miejsceWKursach): w trakcie kursu Kontynuacja, po Zakończeniu (poza kursem)
  // Włączenie. W pozostałych — pomiar przed pierwszym kursem (np. kurs bez Włączenia, „Włączenie sprzed lat”: L 5), reguła
  // dająca w tym wieku tylko Zakończenie, przerwa między kursami, wiek nieczytelny — albo gdy rodzaj jest nieaktywny na liście
  // okna (rodzajeWsteczne) — rodzaj jak bez pomiaru, czyli jak przed poprawką B (te przypadki decyzja 5A13 1 pomija; czekają
  // na decyzję właściciela). Lista rodzajów i sprawdzenie przy zapisie bez zmian; rodzaj liczy się raz, przy otwarciu okna —
  // późniejsza zmiana wieku albo pomiaru w oknie go nie zmienia (5A13 2).
  function domyslneWstecznego(lista, pomiar) {
    var z = zal(), L = obiekty(lista), P = z.D && Array.isArray(z.D.programy) ? z.D.programy : [];
    var rw = rodzajeWsteczne(L), typ = rw.domyslny, b = programPozaEdycji(L);
    if (Object(pomiar) === pomiar) {
      var wiek = pomiarZPol(pomiar).wiekMies;
      var wgWiekuPomiaru = wiek > 0 ? rodzajeKroku1(L, wiek).domyslny : null;
      var miejsce = wgWiekuPomiaru ? miejsceWKursach(L, wiek) : null;
      var zDecyzji = (wgWiekuPomiaru === 'continue' && miejsce === 'kurs') || (wgWiekuPomiaru === 'start' && miejsce === 'poZakonczeniu');
      if (zDecyzji && rw[wgWiekuPomiaru] && rw[wgWiekuPomiaru].ok) typ = wgWiekuPomiaru;
    }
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

  // ---- decyzje właściciela 2026-12-04: 10 A (kopie pomiaru punktu) i 12 A (punkt w miesiącu z innym pomiarem) ----
  // Ten sam pomiar = ten sam miesiąc wieku, wzrost i masa ±0,05 (jak lustro punktu, P-GH-TOZSAMOSC); zapas na zapis
  // binarny ułamków (129,4 − 129,35 = 0,05000000000001).
  var TOLERANCJA_POMIARU = 0.05, ZAPAS_TOLERANCJI = 1e-9;
  function bliskie(a, b) { return Math.abs(a - b) <= TOLERANCJA_POMIARU + ZAPAS_TOLERANCJI; }
  // Liczba dodatnia z wartości wiersza albo punktu (liczba albo napis z przecinkiem lub kropką — liczbaPola); inaczej null.
  function dodatnia(x) { var n = liczbaPola(x); return n != null && n > 0 ? n : null; }
  // Pomiar wiersza historii (payload.intake.history, ich odpowiedniki w oknie Startu
  // i wiersz tabeli spożycia sprowadzony do { ageMonths, height, weight, ghId, zablokowany }): miesiąc wieku — ageMonths
  // zaokrąglone, bez niego ageYears × 12 (jak wiersze karty w wierszeHistorii); wzrost i masa — dodatnie albo null.
  function pomiarWierszaHistorii(r) {
    if (Object(r) !== r) return { m: null, h: null, w: null };
    var am = liczbaPola(r.ageMonths), ay = liczbaPola(r.ageYears);
    return { m: am != null ? Math.round(am) : (ay != null ? Math.round(ay * 12) : null), h: dodatnia(r.height), w: dodatnia(r.weight) };
  }
  // Pomiar punktu: miesiąc wieku (pełne miesiące), wzrost i masa dodatnie; niepełny — null.
  function pomiarPunktu(p) {
    if (Object(p) !== p) return null;
    var m = wiekM(p), h = dodatnia(p.height), wg = dodatnia(p.weight);
    return m > 0 && h != null && wg != null ? { m: m, h: h, w: wg } : null;
  }
  function tenSamPomiar(x, m, h, wg) { return !!x && x.m === m && x.h != null && x.w != null && bliskie(x.h, h) && bliskie(x.w, wg); }
  // Kopia pomiaru punktu (10 A): wiersz historii w miesiącu wieku punktu, wzrost i masa ±0,05 względem punktu. Nie jest kopią
  // wiersz zablokowany (pomiar otwartej wizyty w tabeli spożycia) ani wiersz z identyfikatorem innego punktu (data-gh-id).
  // Samo podobieństwo nie wystarcza do zmiany datowanego lub oznaczonego
  // odrębnym identyfikatorem pomiaru. Zgodność liczb pozostaje wymagana.
  function kopiaPunktu(r, punkt) {
    var p = pomiarPunktu(punkt);
    if (!p || Object(r) !== r || r.zablokowany === true) return false;
    if (pustePole(r.ghId) && (r.uid || r.dateISO || r.visitId || r.snapshotId)) return false;
    if (!pustePole(r.ghId) && String(r.ghId) !== String(punkt.id)) return false;
    return tenSamPomiar(pomiarWierszaHistorii(r), p.m, p.h, p.w);
  }
  // Wiersz listy „Wybierz z historii pomiarów” (wierszeHistorii) albo pomiar otwartej wizyty (pomiarZSnapshotu) jako pomiar.
  function pomiarListy(k) { return k ? { m: k.wiekMies, h: dodatnia(k.wzrost), w: dodatnia(k.masa) } : null; }
  // Stary pomiar punktu jest prawdziwym pomiarem (wyjątek 10 A): jest na liście „Wybierz z historii pomiarów”
  // (dane.historia — wierszeHistorii: pomiar zapisanej wizyty pacjenta albo wiersz karty zaawansowanej najnowszej wizyty),
  // jest wierszem bieżącej karty „Zaawansowane obliczenia wzrostowe” na Starcie (dane.kartaBiezaca — kanał „wizyta”,
  // formularz gotowy; 5A13 12) albo jest pomiarem otwartej wizyty (dane.pomiarOtwartej — kanał „wizyta”, wartość
  // z formularza, gdy kompletna). Wiersz listy, którego zapis zastępuje formularz, się nie liczy (pominietyWiersz):
  // zapisany pomiar otwartej wizyty (dane.pominWizyte; źródło 'wizyta') — zastępuje go wartość z formularza (jak w 12 A;
  // zapis wizyty i tak go nadpisze); zapisany wiersz karty zaawansowanej TEJ wizyty albo jej wizyty źródłowej (źródło
  // 'karta', visitId z dane.kartaWizyt) — tylko gdy jest bieżąca karta Startu (dane.kartaBiezaca, także pusta), która go
  // zastępuje: poprawiony wiersz liczy się nową wartością, usunięty nie blokuje (decyzja właściciela 5A13 12, 2026-12-14).
  // Bez bieżącej karty (kanał „poprawka”, formularz niegotowy — odtwarzanie, zapis, synchronizacja) wiersze karty liczą się
  // jak dotąd: najwyżej fałszywa odmowa, nigdy fałszywa zgoda. Wiersz karty innej wizyty (np. nowszej, zapisanej na innym
  // urządzeniu) zostaje — punkt trafia do listy przed zapisem wizyty, więc bramka sejfu go nie ochroni. Wiersz listy scalony
  // z kilku źródeł (wierszeHistorii: ten sam miesiąc, wzrost i masa — np. pomiar wcześniejszej wizyty i zapisany pomiar
  // otwartej wizyty) jest pomijany tylko wtedy, gdy KAŻDE jego źródło jest zastąpione (zrodla; wiersz bez zrodla — jego
  // zrodlo i visitId). Ten sam pomiar: miesiąc wieku, wzrost i masa ±0,05. Punkt bez pełnego pomiaru — fałsz.
  function pominietyWiersz(k, dane) {
    var zrodla = Array.isArray(k.zrodla) && k.zrodla.length ? k.zrodla : [{ zrodlo: k.zrodlo, visitId: k.visitId }];
    return zrodla.every(function (x) {
      if (!x) return false;
      if (x.zrodlo === 'wizyta') return dane.pominWizyte != null && x.visitId === dane.pominWizyte;
      if (x.zrodlo === 'karta') {
        return Array.isArray(dane.kartaBiezaca) && Array.isArray(dane.kartaWizyt) && dane.kartaWizyt.indexOf(x.visitId) >= 0;
      }
      return false;
    });
  }
  function prawdziwyPomiar(punkt, dane) {
    var p = pomiarPunktu(punkt), x = dane || {};
    if (!p) return false;
    if ((Array.isArray(x.historia) ? x.historia : []).some(function (k) {
      return k && !pominietyWiersz(k, x) && tenSamPomiar(pomiarListy(k), p.m, p.h, p.w);
    })) return true;
    if ((Array.isArray(x.kartaBiezaca) ? x.kartaBiezaca : []).some(function (r) {
      return tenSamPomiar(pomiarWierszaHistorii(r), p.m, p.h, p.w);
    })) return true;
    var pm = x.pomiarOtwartej;
    return !!(pm && pm.kompletny && tenSamPomiar(pomiarListy(pm), p.m, p.h, p.w));
  }
  // Plan zmian kopii pomiaru punktu w JEDNEJ tablicy wierszy historii (10 A) — jedyne miejsce reguły „które wiersze i jak”,
  // wspólne dla kanału „poprawka” (payload.intake.history wiersza najnowszej wizyty)
  // i kanału „wizyta” (wiersze tabeli spożycia #intakeMeasurements, window.intakeHistory).
  // zmiana: { stary — punkt przed zmianą, nowy — punkt po edycji (usunięcie: null), prawdziwy — wynik prawdziwyPomiar dla
  // starego punktu (true — prawdziwy pomiar, false — nie; inna wartość — brak rozstrzygnięcia: bez zmian) }. Wynik:
  // [{ indeks, akcja: 'usun' } | { indeks, akcja: 'zmien', wartosci: { ageMonths, ageYears, height, weight } } |
  // { indeks, akcja: 'odepnij' }] w kolejności wierszy; bez zmian — []. Edycja bez zmiany miesiąca, wzrostu i masy — bez
  // zmian. Stary pomiar prawdziwy (wyjątek 10 A): wiersze zostają; jedynie wiersz tabeli spożycia oznaczony jako lustro tego
  // punktu (ghId = id punktu; tylko kanał „wizyta”) — 'odepnij': zostaje jako zwykły pomiar (bez znacznika mechanizm
  // tożsamości aplikacji, P-GH-TOZSAMOSC reguła 5, nie usunie go razem z punktem). Stary pomiar nieprawdziwy: usunięcie
  // punktu — każda kopia znika; edycja z inną wartością albo innym miesiącem — kopia dostaje miesiąc, wzrost i masę punktu po
  // zmianie (ageYears = miesiące / 12, jak w zapisanych wierszach); gdy w miesiącu docelowym tej tablicy jest już inny
  // wiersz (niebędący kopią) o tych wartościach ±0,05 — kopia znika (bez dubla). zmiana.inne — pomiary tego samego zbioru
  // danych spoza tablicy, liczone przy sprawdzeniu dubla.
  function planKopii(wiersze, zmiana) {
    var z = zmiana || {}, L = Array.isArray(wiersze) ? wiersze : [], inne = Array.isArray(z.inne) ? z.inne : [];
    if (typeof z.prawdziwy !== 'boolean' || !pomiarPunktu(z.stary)) return [];
    var kopie = [];
    L.forEach(function (r, i) { if (kopiaPunktu(r, z.stary)) kopie.push(i); });
    if (!kopie.length) return [];
    var s = pomiarPunktu(z.stary), n = z.nowy == null ? null : pomiarPunktu(z.nowy);
    if (z.nowy != null && (!n || n.m === s.m && n.h === s.h && n.w === s.w)) return [];
    if (z.prawdziwy) {
      return kopie.filter(function (i) { return !pustePole(L[i].ghId); }).map(function (i) { return { indeks: i, akcja: 'odepnij' }; });
    }
    if (z.nowy == null) return kopie.map(function (i) { return { indeks: i, akcja: 'usun' }; });
    var dubel = L.some(function (r, i) { return kopie.indexOf(i) < 0 && tenSamPomiar(pomiarWierszaHistorii(r), n.m, n.h, n.w); })
      || inne.some(function (r) { return tenSamPomiar(pomiarWierszaHistorii(r), n.m, n.h, n.w); });
    return kopie.map(function (i) {
      return dubel ? { indeks: i, akcja: 'usun' }
        : { indeks: i, akcja: 'zmien', wartosci: { ageMonths: n.m, ageYears: n.m / 12, height: n.h, weight: n.w } };
    });
  }
  // Po odpięciu zachowujemy pomiar bez nieaktualnych znaczników leczenia.
  function zastosujPlan(wiersze, plan) {
    var L = Array.isArray(wiersze) ? wiersze : [], wg = Object.create(null);
    (plan || []).forEach(function (x) { wg[x.indeks] = x; });
    var out = [];
    L.forEach(function (r, i) {
      var x = wg[i];
      if (!x) out.push(r);
      else if (x.akcja === 'odepnij') {
        var odpięty = Object.assign({}, r);
        delete odpięty.ghId;
        delete odpięty.ghSync;
        out.push(odpięty);
      }
      else if (x.akcja === 'zmien') out.push(Object.assign({}, r, x.wartosci));
    });
    return out;
  }
  function usuwaKopie(plany) {
    return (plany || []).some(function (p) { return (p || []).some(function (x) { return x.akcja === 'usun'; }); });
  }
  // Stary i nowy punkt zmiany listy ({ rodzaj, przed — lista przed zmianą, punkt — zmieniony albo usunięty }): edycja — punkt
  // o tym samym String(id) na liście „przed” (dokładnie jeden) i punkt po zmianie; usunięcie — usunięty punkt, nowy null;
  // inny rodzaj (punkt wsteczny nie ma kopii) — null.
  function punktyZmiany(zmiana) {
    var z = zmiana || {};
    if (Object(z.punkt) !== z.punkt) return null;
    if (z.rodzaj === 'usuniecie') return { stary: z.punkt, nowy: null };
    if (z.rodzaj !== 'edycja') return null;
    var ps = punktyOId(z.przed, z.punkt.id);
    return ps.length === 1 ? { stary: ps[0], nowy: z.punkt } : null;
  }
  // Jedyną dodatkową projekcją punktu GH jest w PRO tabela spożycia.
  // W samodzielnym modelu (bez sejfu) pomijamy nieaktywne klucze przed kopiowaniem.
  function danePro(payload) {
    if (w.VildaGrowthHistory?.project) return w.VildaGrowthHistory.project(payload);
    var keys = Object.keys(payload);
    if (!keys.some(key => /^(growthBasic|basicGrowth)/.test(key))) return payload;
    return Object.fromEntries(keys.filter(key => !/^(growthBasic|basicGrowth)/.test(key)).map(key => [key, payload[key]]));
  }
  function historiaSpozycia(payload) {
    return Array.isArray(payload?.intake?.history) ? payload.intake.history : [];
  }
  function planyPayload(payload, zmiana) {
    var pz = punktyZmiany(zmiana), t = historiaSpozycia(payload);
    return [pz ? planKopii(t, { stary: pz.stary, nowy: pz.nowy, prawdziwy: zmiana.prawdziwy }) : []];
  }
  // Zdanie paska potwierdzenia usunięcia, gdy kopia pomiaru punktu rzeczywiście zniknie (10 A): wzrost i masa jak w liście
  // punktów, wiek punktu.
  function zdanieKopii(punkt) {
    var p = Object(punkt) === punkt ? punkt : {};
    return TEKSTY.pomiarZniknie(miara(dodatnia(p.height)), miara(dodatnia(p.weight)), wiekPunktu(p));
  }

  // Punkt w miesiącu wieku z innym pomiarem (12 A; wołana zaraz po zajętym miesiącu, przed regułą rodzaju — w ocenWstecznego
  // także przed programem i preparatem, w ocenEdycji po nich: tam program i preparat sprawdzane są tuż po „bez zmian”,
  // przed złymi polami). lista — lista przed zmianą, pomiar — pomiar z pól okna (pomiarZPol), kontekst — { rodzaj:
  // 'wsteczny' | 'edycja', id (edytowany punkt; wsteczny — null), dane }. dane (z kanału): { historia — wierszeHistorii
  // zapisanych wizyt pacjenta, pominWizyte — visitId zapisanego wiersza otwartej wizyty (kanał „wizyta”: jego pomiar pomijany),
  // kartaBiezaca — wiersze bieżącej karty „Zaawansowane obliczenia wzrostowe” na Starcie (kanał „wizyta”, formularz gotowy;
  // null — brak: zapisane wiersze karty zostają), kartaWizyt — visitId wizyt, których zapisane wiersze karty zastępuje
  // bieżąca karta (ta wizyta i w nowej wizycie jej wizyta źródłowa; pominietyWiersz, 5A13 12), pomiarOtwartej — pomiar
  // z formularza otwartej wizyty (kanał „wizyta”), wiersze — pozostałe wiersze historii (kanał „poprawka”: intake.history
  // najnowszej wizyty; kanał „wizyta”: dane okna Startu) }. Wiersze bieżącej karty są
  // kandydatami jak lista historii (bez pominięcia kopii edytowanego punktu: wiersz karty równy jego staremu pomiarowi
  // czyni ten pomiar prawdziwym, więc kopii się wtedy i tak nie pomija); w tekście nie są „z listy historii”.
  // Bez danych — null (kanał dostarcza je zawsze; brak danych blokuje zapis w kanale). Miesiąc docelowy = miesiąc z pól; edycja
  // bez zmiany miesiąca, wzrostu i masy — bez sprawdzenia (np. sama dawka). Odmowa, gdy w miesiącu docelowym jest pomiar
  // (z wzrostem i masą) o wzroście LUB masie różnym o więcej niż 0,05; zgodny ±0,05 — ten sam pomiar, bez odmowy. Kopie
  // edytowanego punktu (planKopii — gdy jego stary pomiar nie jest prawdziwym pomiarem) nie są „innym pomiarem”. Tekst:
  // w miesiącu co najmniej dwa różne pomiary (każda wartość koliduje z którymś) — kolizjaRozne z dwoma pierwszymi (z listy
  // historii najpierw); jeden inny pomiar: okno punktu wstecznego (ma „Wybierz z historii pomiarów”) i pomiar z tej listy —
  // kolizjaZHistorii; inaczej kolizjaWpisz. Wynik: null albo { kod: 'kolizja-pomiaru', komunikat, pola: lata, miesiace,
  // wzrost, masa }.
  var POLA_KOLIZJI = ['lata', 'miesiace', 'wzrost', 'masa'];
  function kolizjaPomiaru(lista, pomiar, kontekst) {
    var k = kontekst || {}, dane = k.dane;
    if (Object(dane) !== dane || !pomiar || !pomiar.kompletny || !(pomiar.wiekMies > 0)) return null;
    var m = pomiar.wiekMies, h = dodatnia(pomiar.wzrost), wg = dodatnia(pomiar.masa), stary = null;
    if (h == null || wg == null) return null;
    if (k.rodzaj === 'edycja') {
      var ps = punktyOId(lista, k.id), s = ps.length === 1 ? pomiarPunktu(ps[0]) : null;
      stary = ps.length === 1 ? ps[0] : null;
      if (s && s.m === m && s.h === h && s.w === wg) return null;
    }
    var historia = Array.isArray(dane.historia) ? dane.historia : [];
    var pominKopie = !!stary && !prawdziwyPomiar(stary, dane);
    var kandydaci = historia.filter(function (x) { return x && !pominietyWiersz(x, dane); }).map(pomiarListy);
    (Array.isArray(dane.kartaBiezaca) ? dane.kartaBiezaca : []).forEach(function (r) { kandydaci.push(pomiarWierszaHistorii(r)); });
    if (dane.pomiarOtwartej && dane.pomiarOtwartej.kompletny) kandydaci.push(pomiarListy(dane.pomiarOtwartej));
    (Array.isArray(dane.wiersze) ? dane.wiersze : []).forEach(function (r) {
      if (!pominKopie || !kopiaPunktu(r, stary)) kandydaci.push(pomiarWierszaHistorii(r));
    });
    var wMiesiacu = kandydaci.filter(function (x) { return x && x.m === m && x.h != null && x.w != null; });
    var inne = wMiesiacu.filter(function (x) { return !tenSamPomiar(x, m, h, wg); });
    if (!inne.length) return null;
    function naLiscie(x) { return historia.some(function (y) { return tenSamPomiar(pomiarListy(y), x.m, x.h, x.w); }); }
    // Różne pomiary miesiąca (ten sam ±0,05 — jeden), te z listy historii pierwsze. Dwa i więcej: każda wartość koliduje
    // z którymś z nich — tekst bez „Wybierz…” i „Wpisz…” (inaczej lekarz krąży między pomiarami), tylko zmiana wieku.
    var rozne = [];
    wMiesiacu.filter(naLiscie).concat(wMiesiacu.filter(function (x) { return !naLiscie(x); })).forEach(function (x) {
      if (!rozne.some(function (y) { return tenSamPomiar(y, x.m, x.h, x.w); })) rozne.push(x);
    });
    if (rozne.length > 1) {
      return { kod: 'kolizja-pomiaru', pola: POLA_KOLIZJI.slice(),
        komunikat: TEKSTY.kolizjaRozne(wiekTekstM(m), miara(rozne[0].h), miara(rozne[0].w), miara(rozne[1].h), miara(rozne[1].w)) };
    }
    var wybrany = inne.filter(naLiscie)[0] || inne[0];
    var tekst = k.rodzaj === 'wsteczny' && naLiscie(wybrany) ? TEKSTY.kolizjaZHistorii : TEKSTY.kolizjaWpisz;
    return { kod: 'kolizja-pomiaru', komunikat: tekst(wiekTekstM(m), miara(wybrany.h), miara(wybrany.w)), pola: POLA_KOLIZJI.slice() };
  }
  function odmowaKolizji(lista, pm, kontekst) {
    var k = kolizjaPomiaru(lista, pm, kontekst);
    return k ? odmowaOkna(k.kod, k.komunikat, k.pola) : null;
  }

  // Odmowa „Dodaj punkt wsteczny” w wieku zajętym przez inny punkt (jeden punkt na wiek, decyzja 4). ZM 2 (decyzja właściciela
  // 2026-12-11, makieta etapu 4c, WK2 i WK6 w. 2): wybrany rodzaj Włączenie, a wiek zajmuje jedna Kontynuacja, którą wolno
  // zmienić na Włączenie (reguła kursów jak przy „Edytuj”: sprawdzRodzaj z pominięciem tego punktu) — podpowiedź „Edytuj ›
  // Rodzaj punktu”, z „z tej wizyty” albo „z wcześniejszej wizyty” wg listy identyfikatorów punktów z wcześniejszych wizyt
  // (wczesniejszePunkty). Bez tej listy (wizyty nieodczytane) i w każdym innym przypadku — tekst ogólny (ZM 3) z wiekiem.
  function tekstZajetegoWieku(A, Z, L, wiekMies, typ, wczesniejsze) {
    var ogolny = Z.TEKSTY.zajetyMiesiac(wiekMies);
    if (typ !== 'start' || !Array.isArray(wczesniejsze)) return ogolny;
    var tam = obiekty(L).filter(function (p) { return wiekM(p) === wiekMies; });
    if (tam.length !== 1 || tam[0].type !== 'continue' || punktyOId(L, tam[0].id).length !== 1) return ogolny;
    // Podpowiedź tylko wtedy, gdy „Edytuj › Rodzaj punktu” na Włączenie przejdzie: te same reguły co ocenEdycji
    // (sprawdzRodzaj z pominięciem tego punktu i sprawdzZmiane listy po zmianie rodzaju).
    var r = A.sprawdzRodzaj(L, 'start', { pomin: String(tam[0].id), wiekM: wiekMies });
    if (!r || !r.ok) return ogolny;
    var nowy = Object.assign({}, tam[0], { type: 'start' });
    var rz = A.sprawdzZmiane(L, L.map(function (c) { return c === tam[0] ? nowy : c; }));
    if (!rz || !rz.ok) return ogolny;
    return TEKSTY.zajetyKontynuacja(wiekTekstM(wiekMies), wczesniejsze.indexOf(String(tam[0].id)) < 0);
  }

  // Punkt wsteczny (dodanie: tylko sprawdzRodzaj — decyzja (c) 2026-12-02). Kolejność: uszkodzone wpisy → wszystkie złe
  // pola naraz (odmowaPol: napisy nieczytelne, pomiar niekompletny, rodzaj, dawka; pola do aria-invalid) → wiek kostny poza
  // zakresem (odmowaWiekuKostnego) → zajęty miesiąc
  // wieku (decyzja 4) → kolizjaPomiaru (12 A; dane — kontekst danych kanału, bez nich bez sprawdzenia) → program i preparat →
  // VildaGhPunktZWiersza.przygotujPunkt (sprawdzRodzaj z wiekiem z pól → polaZPodawanej('wsteczny') →
  // punkt(noweId())) → lista „po” = lista + punkt (na końcu, jak DocPro). Wynik { ok, punkt, lista } albo odmowa
  // { ok:false, kod, komunikat, pola }.
  function ocenWstecznego(lista, pomiar, wybor, dane, wczesniejsze) {
    var z = zal(), A = z.A, L = Array.isArray(lista) ? lista : [];
    var n = A.uszkodzone(L).length;
    if (n) return odmowaOkna('uszkodzone', trescUszkodzonych(n, true));
    var pm = pomiarOkna(pomiar), wb = wyborOkna(wybor), zlePola = odmowaPol(pm, wb) || odmowaWiekuKostnego(pm, null);
    if (zlePola) return zlePola;
    if (z.Z.zajetyMiesiac(L, pm.wiekMies)) return odmowaOkna('zajety-miesiac', tekstZajetegoWieku(A, z.Z, L, pm.wiekMies, wb.typ, wczesniejsze), ['lata', 'miesiace']);
    var kolizja = odmowaKolizji(L, pm, { rodzaj: 'wsteczny', id: null, dane: dane });
    if (kolizja) return kolizja;
    if (!wb.program || !wb.preparat) return odmowaOkna('program', TEKSTY.programPusty, ['program', 'preparat']);
    var r = z.Z.przygotujPunkt(A, L, pm, wb);
    if (!r.ok) {
      return r.komunikat === A.KOMUNIKATY.wartosci ? odmowaOkna('wartosci', r.komunikat, ['podawana']) : odmowaOkna('rodzaj', r.komunikat, ['typ']);
    }
    return { ok: true, punkt: r.punkt, lista: L.concat([r.punkt]) };
  }

  // Edycja punktu (reguła zmiany 2026-12-02, ALGORITHMS.md P-GH-PUNKTY-ZMIANA; projekt raty 3, sekcja 5.3). Kolejność:
  // uszkodzone → punkt o String(id): brak / powtórzony → odcisk ≠ odcisk z otwarcia okna (T17) → pola bez zmian (RW-13:
  // { ok:true, bezZmian:true }, bez zapisu) → program i preparat → wszystkie złe pola naraz (odmowaPol) → zmieniony wiek
  // kostny poza zakresem (odmowaWiekuKostnego) → zmiana
  // MIESIĄCA wieku: zajetyMiesiac na liście bez punktu (dawne duble z DocPro nie blokują poprawki wartości) →
  // kolizjaPomiaru (12 A; także bez zmiany miesiąca, gdy zmienia się wzrost albo masa; dane jak w ocenWstecznego) →
  // sprawdzRodzaj(…, { pomin, wiekM }) → polaZPodawanej('karta') → punkt = kopia z nowymi polami (id, pozycja i obce pola
  // zostają) → sprawdzZmiane(lista, lista po). Wynik { ok, punkt, lista, bezZmian } albo odmowa.
  function ocenEdycji(lista, id, odcisk, pomiar, wybor, dane) {
    var z = zal(), A = z.A, L = Array.isArray(lista) ? lista : [];
    var n = A.uszkodzone(L).length;
    if (n) return odmowaOkna('uszkodzone', trescUszkodzonych(n, true));
    var ps = punktyOId(L, id);
    if (!ps.length) return odmowaOkna('brak-punktu', A.KOMUNIKATY.brakPunktu);
    if (ps.length > 1) return odmowaOkna('powtorzone-id', A.KOMUNIKATY.powtorzoneId);
    var p = ps[0];
    if (odciskPunktu(p) !== odcisk) return odmowaOkna('punkt-zmieniony', TEKSTY.punktZmieniony);
    var pm = pomiarOkna(pomiar), wb = wyborOkna(wybor);
    if (bezZmianPol(p, L, pm, wb)) return { ok: true, bezZmian: true, punkt: p, lista: L };
    if (!wb.program || !wb.preparat) return odmowaOkna('program', TEKSTY.programPusty, ['program', 'preparat']);
    var zlePola = odmowaPol(pm, wb) || odmowaWiekuKostnego(pm, p.boneAge);
    if (zlePola) return zlePola;
    if (pm.wiekMies !== wiekM(p) && z.Z.zajetyMiesiac(A.usun(L, id), pm.wiekMies)) {
      return odmowaOkna('zajety-miesiac', z.Z.TEKSTY.zajetyMiesiac(pm.wiekMies), ['lata', 'miesiace']);
    }
    var kolizja = odmowaKolizji(L, pm, { rodzaj: 'edycja', id: String(id), dane: dane });
    if (kolizja) return kolizja;
    var r = A.sprawdzRodzaj(L, wb.typ, { pomin: String(id), wiekM: pm.wiekMies });
    if (!r.ok) return odmowaOkna(r.kod, r.komunikat, ['typ']);
    var pz = A.polaZPodawanej({ typ: wb.typ, lata: pm.lata, miesiace: pm.miesiace, masa: pm.masa, wzrost: pm.wzrost,
      wiekKostny: pm.wiekKostny == null ? '' : pm.wiekKostny, podawana: wb.podawana, preparat: wb.preparat, program: wb.program,
      igf1: wb.igf1, dniIgf: wb.dniIgf }, 'karta');
    if (!pz.ok) return odmowaOkna(pz.kod, pz.komunikat);
    var nowy = Object.assign({}, p, pz.pola);
    // Zmiana pomiaru w oknie bez pola daty zrywa powiązanie ze źródłem.
    if (wiekM(p) !== wiekM(nowy) || Number(p.height) !== nowy.height || Number(p.weight) !== nowy.weight) {
      delete nowy.dateISO;
      delete nowy.measurementUid;
    }
    var po = L.map(function (c) { return c === p ? nowy : c; });
    // L 8: Włączenie → Kontynuacja na wyraźny wybór lekarza w „Edytuj” — kurs może zostać bez Włączenia (reguła surowa
    // kursów zostaje: np. kurs po Zakończeniu bez Włączenia dostaje odmowę).
    var naK = DECYZJE.wlaczenieNaKontynuacje && p.type === 'start' && wb.typ === 'continue';
    var rz = A.sprawdzZmiane(L, po, naK ? { wlaczenieNaKontynuacje: String(id) } : undefined);
    if (!rz.ok) return odmowaOkna(rz.kod, rz.komunikat);
    return { ok: true, punkt: nowy, lista: po, bezZmian: odciskPunktu(nowy) === odcisk,
      naKontynuacje: wlaczenieNaKontynuacje(L, id, wb.typ) };
  }

  // Odmowy usunięcia zaczynają się od „Nie usunięto:” (decyzja właściciela P-7; teksty VildaGhPunkty.sprawdzUsuniecie
  // mają ten przedrostek same) — także odmowy modelu, które przy zapisie zaczynają się od „Nie zapisano:”.
  var PRZEDROSTEK_ZAPISU = 'Nie zapisano:', PRZEDROSTEK_USUNIECIA = 'Nie usunięto:';
  function naUsuniecie(tekst) {
    return tekst.indexOf(PRZEDROSTEK_ZAPISU) === 0 ? PRZEDROSTEK_USUNIECIA + tekst.slice(PRZEDROSTEK_ZAPISU.length) : tekst;
  }
  // Tekst odmowy przy USUWANIU w oknie (prośba o usunięcie i potwierdzenie, oba kanały; decyzja P-7, ustalenia A6): zawsze
  // „Nie usunięto:”. Tekst z tym przedrostkiem — bez zmian; teksty kanałów bez przedrostka „Nie zapisano:” albo o dodawaniu
  // punktu (poprawkaBlad, VildaGhPunktZWiersza.TEKSTY.bladZapisu, innaLista, zablokowana, brakModulow, ostatniWWizycie) —
  // warianty TEKSTY.odmowyUsuniecia; „Nie zapisano: …” — naUsuniecie; inny tekst — „Nie usunięto: ” i tekst od małej litery.
  function tekstUsuniecia(tekst) {
    var U = TEKSTY.odmowyUsuniecia, Z = w.VildaGhPunktZWiersza;
    if (typeof tekst !== 'string' || !tekst) return U.blad;
    if (tekst.indexOf(PRZEDROSTEK_USUNIECIA) === 0) return tekst;
    // 5D 4: wspólne odmowy operacji na kursie (ocenKursuOkna) mają przedrostek unieważnienia.
    if (tekst.indexOf(PRZEDROSTEK_UNIEWAZNIENIA) === 0) return PRZEDROSTEK_USUNIECIA + tekst.slice(PRZEDROSTEK_UNIEWAZNIENIA.length);
    var warianty = [[TEKSTY.poprawkaBlad, U.blad], [Z && Z.TEKSTY ? Z.TEKSTY.bladZapisu : null, U.bladListy],
      [TEKSTY.innaLista, U.innaLista], [TEKSTY.zablokowana, U.zablokowana], [TEKSTY.brakModulow, U.brakModulow],
      [TEKSTY.ostatniWWizycie, U.ostatniWWizycie]];
    for (var i = 0; i < warianty.length; i += 1) if (warianty[i][0] === tekst) return warianty[i][1];
    if (tekst.indexOf(PRZEDROSTEK_ZAPISU) === 0) return naUsuniecie(tekst);
    return PRZEDROSTEK_USUNIECIA + ' ' + tekst.charAt(0).toLowerCase() + tekst.slice(1);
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
  // którym lista byłaby pusta — przy DECYZJE.usuwanieOstatniegoWWizycie = false odmowa odmowyUsuniecia.ostatniWWizycie (sonda
  // K0, C3: w otwartej wizycie nie utrwalało się; decyzja 11 A; powód nieaktywnego „Usuń punkt” w oknie —
  // TEKSTY.ostatniWWizycie, stanDzialan). Od P-GH-PUSTA-LISTA-WIZYTA przełącznik jest true. Każda odmowa — „Nie usunięto:”.
  // Wynik { ok, punkt (usunięty), lista } albo odmowa.
  function ocenUsuniecia(lista, id, odcisk, opcje) {
    var z = zal(), A = z.A, L = Array.isArray(lista) ? lista : [], o = opcje || {};
    var n = A.uszkodzone(L).length;
    if (n) return odmowaOkna('uszkodzone', naUsuniecie(trescUszkodzonych(n, true)));
    var ps = punktyOId(L, id);
    if (ps.length === 1 && odciskPunktu(ps[0]) !== odcisk) return odmowaOkna('punkt-zmieniony', naUsuniecie(TEKSTY.punktZmieniony));
    // R-02 (krok 3): w otwartej wizycie punktu z wcześniejszej wizyty się nie usuwa — unieważnia (opcje.wczesniejsze —
    // wczesniejszePunkty zapisanych wizyt pacjenta; bez nich bez tej odmowy).
    if (o.kanal === 'wizyta' && DECYZJE.uniewaznianieWczesniejszych && Array.isArray(o.wczesniejsze)
      && o.wczesniejsze.indexOf(String(id)) >= 0) return odmowaOkna('wczesniejszy', TEKSTY.usuniecieWczesniejszego);
    var r = A.sprawdzUsuniecie(L, id);
    if (!r.ok) return odmowaOkna(r.kod, o.kanal === 'uniewaznienie' ? r.komunikat : wariantUsuniecia(r.komunikat));
    var po = A.usun(L, id);
    if (o.kanal === 'wizyta' && !DECYZJE.usuwanieOstatniegoWWizycie && !obiekty(po).length) {
      return odmowaOkna('ostatni-w-wizycie', TEKSTY.odmowyUsuniecia.ostatniWWizycie);
    }
    return { ok: true, punkt: ps[0], lista: po };
  }

  // ---------- krok 3: unieważnienie punktu z wcześniejszej wizyty (R-02; funkcje czyste) ----------
  // Bez nowych reguł klinicznych: lista „po” unieważnieniu to lista po usunięciu tego punktu (te same reguły kursów —
  // VildaGhPunkty.sprawdzUsuniecie, ta sama kopia pomiaru 10 A — decyzja A). Ślad: notatka kategorii „Leczenie” zapisana raz
  // (VildaVault.savePatientNoteOnce, id z wizyty i punktu — ponowienie nie zrobi drugiej notatki, decyzja D), z trzema
  // liniami dla lekarza i linią-znacznikiem (JSON) z kopią punktu — z niej lista rysuje wiersz przekreślony.

  var PRZYCZYNY = ['omylkowy', 'zdublowany', 'inna'];
  var PREFIKS_NOTATKI = 'gh-uniewaznienie-', ZNACZNIK_NOTATKI = 'vildaGhUniewaznienie', OPIS_MAX = 300;
  var PRZEDROSTEK_UNIEWAZNIENIA = 'Nie unieważniono:';
  // Identyfikatory (String(id)) punktów z list ghTherapyPoints zapisanych wizyt pacjenta pid innych niż visitId (otwarta
  // wizyta: nowa albo edytowana). Wiersz obcy, w koszu i sama tożsamość — pomijane (jak wierszeHistorii). Punkt, którego id
  // nie ma na żadnej z nich, dodano w tej wizycie.
  // M 6 (decyzja właściciela 2026-12-11): lista — bieżąca lista punktów. Punkt z identyfikatorem z naprawy („x~n1”,
  // idPrzedNaprawa) jest z wcześniejszej wizyty, gdy identyfikator sprzed naprawy (także po kilku naprawach) jest na liście
  // wcześniejszej wizyty — usuwa się go tylko przez „Unieważnij punkt”, także po poprawce jego danych w tej wizycie. Bez
  // listy — same identyfikatory.
  function wczesniejszePunkty(wizyty, pid, visitId, lista) {
    var byly = Object.create(null), wynik = [];
    (Array.isArray(wizyty) ? wizyty : []).forEach(function (row) {
      if (!wierszPacjenta(row, pid) || row.visitId === visitId || row.deletedAtISO || row.payload._visitTrashGroup
        || row.payload._visitPatientIdentityOnly === true || !Array.isArray(row.payload.ghTherapyPoints)) return;
      obiekty(row.payload.ghTherapyPoints).forEach(function (p) {
        var k = String(p.id);
        if (!byly['#' + k]) { byly['#' + k] = true; wynik.push(k); }
      });
    });
    obiekty(lista).forEach(function (p) {
      var k = String(p.id);
      if (byly['#' + k]) return;
      for (var b = idPrzedNaprawa(k); b != null; b = idPrzedNaprawa(b)) {
        if (byly['#' + b]) { byly['#' + k] = true; wynik.push(k); return; }
      }
    });
    return wynik;
  }
  // V (decyzje właściciela 2026-12-10, makieta V1–V3): punkt „ta wizyta” — dodany w tej wizycie (jego id nie ma na liście
  // żadnej wizyty pacjenta zapisanej przed nią) i z miesiąca wieku jej pomiaru (wiekMies). Przed nią (V3 p. 4) — wizyty inne
  // niż visitId z datą pomiaru (dataPomiaruWizyty) nie późniejszą niż dataISO tej wizyty albo bez daty pomiaru; ten sam dzień
  // liczy się jako wcześniej. Wizyty zapisane później (w „Tylko odczyt” i w edycji starszej wizyty) też mają ten punkt na
  // liście, więc się nie liczą. Bez daty tej wizyty — każda inna wizyta. Zwraca String(id) albo null (żaden punkt albo więcej
  // niż jeden w tym miesiącu, punkt bez id).
  function punktDodanyWWizycie(wizyty, pid, visitId, dataISO, lista, wiekMies) {
    if (!(wiekMies > 0)) return null;
    var data = dzien(typeof dataISO === 'string' ? dataISO.slice(0, 10) : null);
    var przed = (Array.isArray(wizyty) ? wizyty : []).filter(function (row) {
      if (!data || !wierszPacjenta(row, pid)) return true;
      var dp = dataPomiaruWizyty(row);
      return !dp || dp <= data;
    });
    var byly = Object.create(null);
    wczesniejszePunkty(przed, pid, visitId, lista).forEach(function (k) { byly['#' + k] = true; });
    var kandydaci = obiekty(lista).filter(function (p) { return wiekM(p) === wiekMies; });
    if (kandydaci.length !== 1 || kandydaci[0].id == null || kandydaci[0].id === '') return null;
    var id = String(kandydaci[0].id);
    return byly['#' + id] ? null : id;
  }
  // Unieważnienie (projekt jak ocenUsuniecia): uszkodzone → odcisk → sprawdzUsuniecie (reguła kursów) → lista „po” = usun.
  // Bez odmowy „ostatni w wizycie” i bez zdania P-8 o późniejszych kursach (w DocPro punktu z wcześniejszej wizyty się nie usuwa). Każda
  // odmowa — „Nie unieważniono:”.
  function ocenUniewaznienia(lista, id, odcisk) {
    var r = ocenUsuniecia(lista, id, odcisk, { kanal: 'uniewaznienie' });
    if (!r.ok) r.komunikat = r.kod === 'kurs-bez-wlaczenia' ? TEKSTY.odmowyUniewaznienia.kursBezWlaczenia : tekstUniewaznienia(r.komunikat);
    return r;
  }
  function tekstUniewaznienia(tekst) {
    if (typeof tekst === 'string' && tekst.indexOf(PRZEDROSTEK_UNIEWAZNIENIA) === 0) return tekst;
    var t = tekstUsuniecia(tekst), A = zal().A, zdanie = A && A.KOMUNIKATY ? ' ' + A.KOMUNIKATY.kursZamknietyUsuniecie : null;
    if (zdanie && t.slice(-zdanie.length) === zdanie) t = t.slice(0, -zdanie.length);
    return t.indexOf(PRZEDROSTEK_USUNIECIA) === 0 ? PRZEDROSTEK_UNIEWAZNIENIA + t.slice(PRZEDROSTEK_USUNIECIA.length) : t;
  }
  // Przyczyna z pól paska: { przyczyna, opis } → poprawna { ok, przyczyna, opis } albo odmowa (pole do aria-invalid).
  function ocenPrzyczyne(wybor) {
    var x = wybor || {}, p = PRZYCZYNY.indexOf(x.przyczyna) >= 0 ? x.przyczyna : null;
    var opis = typeof x.opis === 'string' ? x.opis.replace(/\s+/g, ' ').trim().slice(0, OPIS_MAX) : '';
    if (!p) return odmowaOkna('przyczyna', TEKSTY.odmowyUniewaznienia.przyczyna, ['przyczyna']);
    if (p === 'inna' && !opis) return odmowaOkna('opis', TEKSTY.odmowyUniewaznienia.opis, ['opis']);
    return { ok: true, przyczyna: p, opis: p === 'inna' ? opis : '' };
  }
  function idNotatkiUniewaznienia(visitId, pointId) {
    function bezpieczny(x) { return String(x).replace(/[^A-Za-z0-9_.-]/g, '_'); }
    return PREFIKS_NOTATKI + bezpieczny(visitId) + '-' + bezpieczny(pointId);
  }

  // ---- O 1–3 (decyzje właściciela 2026-12-12; makieta O1–O4): notatki jednej próby zapisu i ich cofnięcie ----
  // Kolejność z decyzji D zostaje: najpierw notatki o unieważnieniu (ślad przyczyny), potem lista punktów. Gdy zapis się nie
  // uda (lista, kolejna notatka, odmowa po ponownej ocenie) — od razu usunięcie notatek zapisanych w tej próbie, żeby Notatki
  // i lista punktów mówiły to samo; odmowa mówi „Notatki bez zmian.” albo, gdy usunięcie też się nie uda, że notatka została.
  var PRZEDROSTEK_LACZENIA = 'Nie połączono:', SPROBUJ_PONOWNIE = 'Spróbuj ponownie.', PROBY_ID_NOTATKI = 999;
  // Notatki o unieważnieniu jednej próby — po kolei, savePatientNoteOnce (ponowienie z tą samą przyczyną użyje notatki, która
  // została, bez drugiego wpisu; inna treść pod tym id — odmowa konflikt). Notatka usunięta przy cofnięciu wcześniejszej
  // próby zostawia nagrobek pod swoim id (reason 'deleted') — wtedy to samo id z przyrostkiem „~p2”, „~p3”… aż do wolnego id.
  // Każdy nagrobek to jedna wcześniejsza cofnięta próba, więc przejście jest skończone samo z siebie; PROBY_ID_NOTATKI to tylko
  // bezpiecznik na sejf, który zawsze odpowiadałby 'deleted' (uwaga Codex: dawny limit 9 blokował dziesiątą próbę w wizycie).
  // (odczytajUniewaznienie czyta znacznik, nie id; „~” nie występuje w id z idNotatkiUniewaznienia). Wynik: Promise →
  // { saved, conflict, zapisane } — zapisane: notatki tej próby (nowe i użyte ponownie) z id z sejfu, do cofnięcia.
  function zapiszNotatkiProby(K, notatki, czyAktualne) {
    var zapisane = [];
    function jedna(note, n) {
      var x = n < 2 ? note : Object.assign({}, note, { id: note.id + '~p' + n });
      return Promise.resolve().then(function () {
        return K.vault.savePatientNoteOnce(x, { isCurrent: czyAktualne });
      }).then(function (r) { return r || {}; }, function () { return { blad: true }; }).then(function (r) {
        if (r.saved) { zapisane.push(x); return r; }
        if (r.reason === 'deleted' && n < PROBY_ID_NOTATKI) return jedna(note, n < 2 ? 2 : n + 1);
        return r;
      });
    }
    var kolejka = Promise.resolve({ saved: true });
    (notatki || []).forEach(function (note) {
      kolejka = kolejka.then(function (poprz) { return poprz.saved ? jedna(note, 1) : poprz; });
    });
    return kolejka.then(function (r) { return { saved: !!r.saved, conflict: !!r.conflict, zapisane: zapisane }; });
  }
  // Cofnięcie notatek próby — po kolei, removeExistingPatientNote z wersją odczytaną tuż przed usunięciem; tylko notatka tej
  // próby (ten sam pacjent i znacznik: punkt, wizyta, przyczyna, opis) i tylko w tym samym sejfie (tenSamSejf). Notatki już
  // nie ma — cofnięta. Wynik: Promise → liczba notatek, które zostały w Notatkach. Ślady cofniętych znikają od razu.
  function cofnijNotatki(K, zapisane) {
    var zostalo = 0, usuniete = [], kolejka = Promise.resolve();
    (zapisane || []).forEach(function (note) {
      kolejka = kolejka.then(function () {
        if (!tenSamSejf(K) || typeof K.vault.getPatientNote !== 'function' || typeof K.vault.removeExistingPatientNote !== 'function') return false;
        return Promise.resolve(K.vault.getPatientNote(note.id)).then(function (x) {
          if (!x) return true;
          var a = odczytajUniewaznienie(x), b = odczytajUniewaznienie(note);
          if (!a || !b || x.patientId !== note.patientId || a.pointId !== b.pointId || a.visitId !== b.visitId
            || a.przyczyna !== b.przyczyna || a.opis !== b.opis) return false;
          var zadanie = { id: note.id, patientId: note.patientId, baseRev: Number.isSafeInteger(x.rev) && x.rev >= 0 ? x.rev : 0,
            baseUpdatedAtISO: typeof x.updatedAtISO === 'string' && x.updatedAtISO ? x.updatedAtISO : null };
          return Promise.resolve(K.vault.removeExistingPatientNote(zadanie, { isCurrent: function () { return tenSamSejf(K); } }))
            .then(function (r) { return !!r && (r.removed === true || r.reason === 'deleted' || r.reason === 'missing'); });
        });
      }).then(function (ok) { if (ok) usuniete.push(note.id); else zostalo += 1; }, function () { zostalo += 1; });
    });
    return kolejka.then(function () {
      if (usuniete.length) usunSlady(K.pid, usuniete);
      return zostalo;
    });
  }
  // Tekst odmowy po cofnięciu (c: { zostalo, ponow, konflikt }). Wszystkie usunięte — „Notatki bez zmian.” przed ostatnim
  // zdaniem; któraś została — zdanie notatkaZostala w miejscu kropki pierwszej części i c.ponow zamiast „Spróbuj ponownie.”.
  // Konflikt (notatka z inną przyczyną jest już w Notatkach i odmowa to mówi) — bez dopisku albo notatkaZostalaTez.
  function tekstPoCofnieciu(tekst, c) {
    if (typeof tekst !== 'string' || !tekst || !c) return tekst;
    if (c.konflikt) return c.zostalo ? tekst + ' ' + TEKSTY.notatkaZostalaTez(c.zostalo) : tekst;
    var i = tekst.lastIndexOf('. '), a = i < 0 ? tekst.replace(/\.$/, '') : tekst.slice(0, i), b = i < 0 ? '' : tekst.slice(i + 2);
    if (!c.zostalo) return a + '. ' + TEKSTY.notatkiBezZmian + (b ? ' ' + b : '');
    return a + TEKSTY.notatkaZostala(c.zostalo) + ' ' + (!b || b === SPROBUJ_PONOWNIE ? c.ponow : b);
  }
  // Odmowa w próbie, w której zapisano już notatki (proba: { notatki, ponow }) — najpierw ich cofnięcie (okno czeka:
  // o.zapisywanie), potem pokaz(r) z dopiskiem (r.cofniecie → odmowaZmiany). Bez notatek — od razu pokaz(r). Okno zamknięte
  // w trakcie cofnięcia — samo cofnięcie.
  function odmowaPoNotatkach(o, proba, r, pokaz) {
    var notatki = proba && proba.notatki || [];
    if (!notatki.length) { pokaz(r); return; }
    proba.notatki = [];
    o.zapisywanie = true; przyciskiZmiany(o);
    cofnijNotatki(o.K, notatki).then(function (zostalo) {
      if (o.zamkniete || okno !== o) return;
      o.zapisywanie = false;
      pokaz(Object.assign({}, r, { cofniecie: { zostalo: zostalo, ponow: proba.ponow, konflikt: !!(r && r.konflikt) } }));
    });
  }
  // Okno zamknięte przed zapisem listy (inny pacjent, sejf, przebudowa) — notatki próby cofnięte bez komunikatu; gdy usunięcie
  // się nie uda, zostaje linia w Notatkach (O 4).
  function cofnijPoZamknieciu(K, proba) {
    var notatki = proba && proba.notatki || [];
    if (proba) proba.notatki = [];
    if (notatki.length) cofnijNotatki(K, notatki);
  }
  // Tekst przyczyny: „Inna przyczyna” — opis lekarza, inne — nazwa przyczyny (lista, U3/T2).
  function tekstPrzyczyny(przyczyna, opis) { return przyczyna === 'inna' && opis ? opis : TEKSTY.przyczyny[przyczyna]; }
  // Notatka unieważnienia (U4) dla savePatientNoteOnce: punkt — punkt świeżej listy; przyczyna — ocenPrzyczyne; k — { pid,
  // visitId (otwarta wizyta), dataISO (data tej wizyty) }. Treść deterministyczna (ponowienie = ta sama treść).
  function notatkaUniewaznienia(punkt, przyczyna, k) {
    var p = punkt, wl = wierszListy(p), wiek = wiekPunktu(p), data = dataTekstu(k.dataISO);
    var dawka = wl.dawka && wl.dawka !== '—' ? wl.dawka + (wl.naKg && wl.naKg !== '—' ? ' (' + wl.naKg + ')' : '') : null;
    var leczenie = [pustePole(p.drug) ? null : String(p.drug), dawka, pustePole(p.program) ? null : 'program ' + p.program]
      .filter(function (x) { return x; }).join(', ');
    var linia1 = nazwaRodzaju(p) + ', ' + wiek + (leczenie ? ': ' + leczenie : '') + (wl.pomiar !== '—' ? '; pomiar ' + wl.pomiar : '');
    var linia2 = 'Przyczyna: ' + TEKSTY.przyczyny[przyczyna.przyczyna] + (przyczyna.opis ? ' — ' + przyczyna.opis : '');
    var znacznik = { visitId: String(k.visitId), pointId: String(p.id), dataISO: k.dataISO, przyczyna: przyczyna.przyczyna,
      opis: przyczyna.opis || '', punkt: kopiaDanych(p) };
    var json = JSON.stringify(Object.assign({}, (function () { var x = {}; x[ZNACZNIK_NOTATKI] = 1; return x; })(), znacznik));
    return { id: idNotatkiUniewaznienia(k.visitId, p.id), patientId: k.pid, category: 'treatment', title: TEKSTY.notatkaTytul(wiek),
      body: [zKropka(linia1), /[.!?…]$/.test(linia2) ? linia2 : linia2 + '.', TEKSTY.notatkaWizyta(data), json].join('\n'),
      clinicalDateISO: k.dataISO };
  }
  // Wpis unieważnienia z notatki (listPatientNotesForPatient): id z przedrostkiem i ostatnia linia-znacznik z kopią punktu.
  // Inna notatka albo uszkodzony znacznik — null.
  function odczytajUniewaznienie(note) {
    if (Object(note) !== note || typeof note.id !== 'string' || note.id.indexOf(PREFIKS_NOTATKI) !== 0 || typeof note.body !== 'string') return null;
    var linie = note.body.split('\n'), x;
    try { x = JSON.parse(linie[linie.length - 1]); } catch (e) { return null; }
    if (Object(x) !== x || x[ZNACZNIK_NOTATKI] !== 1 || typeof x.pointId !== 'string' || Object(x.punkt) !== x.punkt
      || String(x.punkt.id) !== x.pointId || PRZYCZYNY.indexOf(x.przyczyna) < 0 || !dzien(x.dataISO)) return null;
    return { noteId: note.id, patientId: note.patientId, visitId: typeof x.visitId === 'string' ? x.visitId : null,
      pointId: x.pointId, dataISO: x.dataISO, przyczyna: x.przyczyna, opis: typeof x.opis === 'string' ? x.opis : '', punkt: x.punkt };
  }
  // Wiersze przekreślone listy: wpisy (odczytajUniewaznienie) pacjenta pid, których punktu nie ma na liście; doDnia — data
  // pokazanej wizyty ('RRRR-MM-DD'): wpisy późniejsze pomijane (starsza wizyta nie pokazuje późniejszych unieważnień).
  // Jeden wiersz na punkt — najnowsze unieważnienie (punkt może wrócić, gdy wizyta z unieważnieniem trafi do Kosza — decyzja C
  // — i zostać unieważniony ponownie).
  function uniewaznioneNaLiscie(wpisy, lista, pid, doDnia) {
    var na = Object.create(null), byly = Object.create(null);
    obiekty(lista).forEach(function (p) { na['#' + String(p.id)] = true; });
    return (Array.isArray(wpisy) ? wpisy : []).filter(function (x) {
      return x && x.patientId === pid && !na['#' + x.pointId] && (!dzien(doDnia) || x.dataISO <= doDnia);
    }).sort(function (a, b) { return b.dataISO.localeCompare(a.dataISO) || a.noteId.localeCompare(b.noteId); })
      .filter(function (x) { if (byly['#' + x.pointId]) return false; byly['#' + x.pointId] = true; return true; });
  }
  // Treść notatki bez linii-znacznika (Notatki pokazują trzy linie; ta sama reguła w vilda_auth_ui.js).
  function trescNotatkiUniewaznienia(note) {
    if (!odczytajUniewaznienie(note)) return note && typeof note.body === 'string' ? note.body : '';
    var linie = note.body.split('\n');
    return linie.slice(0, -1).join('\n');
  }

  // Wiersz sejfu i jego payload.visit należą do pacjenta pid — ta sama reguła co belongs w
  // vilda_home_visit_comparison_model.js (moduł jej nie wystawia). Każdy wiersz czytany przez blok przechodzi przez nią.
  function wierszPacjenta(row, pid) {
    var v = row && row.payload ? row.payload.visit : null;
    return !!pid && !!row && row.patientId === pid && !!row.visitId && !!row.snapshotId && !!v && v.patientId === pid
      && v.visitId === row.visitId;
  }
  function kopiaDanych(x) { return typeof structuredClone === 'function' ? structuredClone(x) : JSON.parse(JSON.stringify(x)); }
  // „Nowy pomiar” nie dubluje pomiaru wizyty, który pokazuje już punkt GH.
  // Kiedy punkt przestaje go pokazywać, archiwizujemy pomiar z tamtej wizyty.
  // Źródłem jest zapis pacjenta z TYM punktem, nigdy sam punkt ani spożycie.
  function pomiaryPoOdpieciuGH(K, wizyty, przed, po, zajete) {
    const api = w.VildaDataImportExport;
    if (!w.VildaGrowthMode?.pro() || !api?._ensureCurrentMeasurementInHistory || !Array.isArray(wizyty)) return [];
    const odkryte = new Map();
    for (const punkt of przed) {
      const stary = pomiarPunktu(punkt);
      if (!stary || pustePole(punkt.id) || po.some(p => tenSamPomiar(pomiarPunktu(p), stary.m, stary.h, stary.w))) continue;
      if (punktyOId(przed, punkt.id).length === 1) odkryte.set(String(punkt.id), stary);
    }
    if (!odkryte.size) return [];
    // getPatientVisits zwraca jedną obowiązującą wersję każdej wizyty.
    // Nie rozstrzygamy konfliktu wersji ani dwóch źródeł tego samego UID.
    const wynik = [], zrodla = new Map(), wizytyZId = new Set(), niepewne = new Set();
    for (const row of wizyty) {
      if (!wierszPacjenta(row, K.pid) || row.visitId === K.visitId) continue;
      if (wizytyZId.has(row.visitId)) niepewne.add(row.visitId);
      wizytyZId.add(row.visitId);
      const uid = row.payload.user?.measurementUid || 'm-visit-' + row.visitId;
      zrodla.set(uid, zrodla.has(uid) ? null : row);
    }
    for (const [uid, row] of zrodla) {
      if (!row || niepewne.has(row.visitId) || zajete.has(uid) || row.deletedAtISO ||
          !Number.isSafeInteger(row.rev) || row.rev < 0 || K.dataISO && row.clinicalDateISO > K.dataISO) continue;
      const p = row.payload, u = p.user;
      if (!u || p._visitTrashGroup || p._visitPatientIdentityOnly || p.growthHistoryReviewRequired ||
          p._visitCorrection?.alternatives?.length || !Array.isArray(p.ghTherapyPoints)) continue;
      const wspolne = p.ghTherapyPoints.filter(punkt => {
        const stary = odkryte.get(String(punkt?.id));
        return stary && punktyOId(p.ghTherapyPoints, punkt.id).length === 1 &&
          tenSamPomiar(pomiarPunktu(punkt), stary.m, stary.h, stary.w);
      });
      if (!wspolne.length) continue;
      // Te same kryteria co w „Nowym pomiarze”. Tylko pomiar pominięty
      // ze względu na ten punkt może się pojawić po jego odłączeniu.
      // Pierwsza próba bez wieku kostnego: dawniej pomiar był pomijany
      // także wtedy, gdy punkt nie miał wieku kostnego tej wizyty.
      const archiwum = {visit: p.visit, user: u, ghTherapyPoints: wspolne,
        advanced: {data: {measurements: []}}};
      api._ensureCurrentMeasurementInHistory(archiwum);
      if (archiwum.advanced.data.measurements.length) continue;
      archiwum.ghTherapyPoints = po;
      archiwum.advanced = {...p.advanced, data: {...p.advanced?.data, measurements: []}};
      api._ensureCurrentMeasurementInHistory(archiwum);
      const wpis = archiwum.advanced.data.measurements[0];
      if (!wpis || wpis.uid !== uid) continue;
      // P-WIEK-KOSTNY-ODCZYT: czy dawna wartość bez daty jest z tej wizyty, widać tylko w całej jej historii pomiarów.
      const odczyt = w.VildaTempoWzrastania?.badaniaZapisu?.(p);
      if (odczyt && odczyt.wizyta?.zrodlo !== 'wizyta') delete wpis.boneAgeYears;
      wynik.push(wpis);
    }
    return wynik;
  }
  // P-WIEK-KOSTNY-ZAPIS: jeden pomiar ma jeden wiek kostny. Punkt GH i jego wiersz historii to jeden pomiar, a liczy się
  // wartość wiersza (zasada 3). Dlatego wiek kostny zmieniony w oknie punktu przechodzi do wiersza, który ma własny.
  // Wiersz bez własnego i tak czyta go z punktu. Gdy punkt i wiersz różniły się już przed zmianą, wiersz zostaje.
  // przed — lista punktów sprzed zmiany, nowy — punkt po zmianie. Wynik: null albo { indeks, wiekKostny, pomiar }; pomiar — opis dla P-WIEK-KOSTNY-ODCZYT.
  function kostnyWiersza(przed, nowy, wiersze) {
    const historia = w.VildaGrowthHistory, stare = punktyOId(przed, nowy?.id);
    if (stare.length !== 1 || !w.VildaGrowthMode?.pro() || !historia?.tempoMeasurements) return null;
    const lata = v => { const n = liczbaPola(v); return n > 0 && n <= 20 ? n : null; };
    const byl = lata(stare[0].boneAge), jest = lata(nowy.boneAge);
    if (byl === jest) return null;
    const kopie = new Map();
    historia.tempoMeasurements({ghTherapyPoints: przed, advanced: {data: {measurements: wiersze}}}, kopie);
    const pomiar = kopie.get(stare[0])?.row;
    if (!pomiar) return null;
    const pasuje = r => Object(r) === r && !r.ghSync && pustePole(r.ghId) && (pomiar.uid ? r.uid === pomiar.uid :
      pustePole(r.uid) && pomiarWierszaHistorii(r).m === pomiar.ageMonths && r.height === pomiar.height && r.weight === pomiar.weight);
    const indeks = wiersze.findIndex(pasuje);
    if (indeks < 0 || wiersze.filter(pasuje).length !== 1) return null;
    const wlasny = lata(wiersze[indeks].boneAgeYears);
    return wlasny === null || wlasny === jest || byl !== null && wlasny !== byl ? null
      : { indeks, wiekKostny: jest, pomiar: { years: jest, uid: pomiar.uid || null, atAgeMonths: pomiar.ageMonths } };
  }
  // Kopie pomiaru punktu w ładunku poprawki (decyzja właściciela 2026-12-04, 10 A; kanał „poprawka”, w zbudujPoprawke):
  // payload.intake.history według planKopii — ta sama reguła co kanał „wizyta”
  // (lustraWizyty w części okna). zmiana: { rodzaj, przed — lista bazowa wiersza, po — lista po zmianie, punkt — dodany,
  // zmieniony albo usunięty, prawdziwy — prawdziwyPomiar starego punktu }. Wynik — nowy ładunek (zmienione tablice i ich
  // obiekty nadrzędne skopiowane, reszta wspólna z wejściem); bez zmian — ładunek wejścia.
  function lustraPomiaru(payload, zmiana) {
    var plany = planyPayload(payload, zmiana);
    var wynik = danePro(payload);
    if (!plany[0].length) return wynik;
    var historia = zastosujPlan(historiaSpozycia(payload), plany[0]);
    return Object.assign({}, wynik, { intake: Object.assign({}, payload.intake, { history: historia }) });
  }
  // Ładunek poprawki najnowszej wizyty („Tylko odczyt”, kanał „poprawka”). Lista „po” powstaje WEWNĄTRZ z listy wiersza —
  // wywołujący nie podaje gotowej listy:
  // 1. wierszPacjenta(row, pid) — inaczej { ok:false, kod:'obcy' } (bez komunikatu: okno kończy zapis bez słowa);
  // 2. lista bazowa = row.payload.ghTherapyPoints (brak → []; wartość niebędąca tablicą — odmowa 'lista', bez nadpisania);
  // 3. opcje.przed (lista pokazana przy otwarciu okna albo ostatnia lista łańcucha poprawek), gdy podana: różna od bazowej
  //    (rownaLista) — odmowa 'lista-zmieniona' (TEKSTY.poprawkaLista);
  // 4. operacja na liście bazowej: { rodzaj:'wsteczny', pomiar, wybor } — ocenWstecznego; { rodzaj:'edycja', id, odcisk,
  //    pomiar, wybor } — ocenEdycji; { rodzaj:'usuniecie', id, odcisk } — ocenUsuniecia z kanałem 'poprawka'; inny
  //    rodzaj — odmowa 'operacja'; odmowa oceny przechodzi bez zmian ({ ok:false, kod, komunikat, pola }). Dane reguły
  //    12 A (kolizjaPomiaru, daneWiersza): lista historii z opcje.wizyty (zapisane wizyty pacjenta — wierszeHistorii; bez
  //    nich — sam wiersz) i wiersze intake.history tego wiersza;
  // 5. payload = kopia row.payload, w której zmienia się ghTherapyPoints (kopia listy „po”) i — po edycji albo usunięciu
  //    punktu, którego stary pomiar nie jest prawdziwym pomiarem (prawdziwyPomiar) — kopie jego pomiaru w intake.history
  //    (lustraPomiaru, 10 A); payload.visit i reszta nietknięte.
  // Wynik { ok:true, payload, ocena } — ocena: wynik oceny (punkt, lista „po”; edycja bez zmian — ocena.bezZmian, zapis
  // zbędny). Odmowy (poza 'obcy') mają kształt odmowaOkna: { ok:false, kod, komunikat, pola }.
  // Operacja okna na liście L (jedyny rozdział rodzaju operacji — kanał „poprawka”: ocena wstępna w oknie i zbudujPoprawke):
  // { rodzaj:'wsteczny', pomiar, wybor } — ocenWstecznego; { rodzaj:'edycja', id, odcisk, pomiar, wybor } — ocenEdycji;
  // { rodzaj:'usuniecie', id, odcisk } — ocenUsuniecia z kanałem; inny rodzaj — odmowa 'operacja' (TEKSTY.poprawkaBlad).
  // op.dane — kontekst danych reguły 12 A (kolizjaPomiaru) z kanału.
  function ocenOperacji(L, operacja, kanal) {
    var op = Object(operacja) === operacja ? operacja : {};
    if (op.rodzaj === 'wsteczny') return ocenWstecznego(L, op.pomiar, op.wybor, op.dane, op.wczesniejsze);
    if (op.rodzaj === 'edycja') {
      var re = ocenEdycji(L, op.id, op.odcisk, op.pomiar, op.wybor, op.dane);
      return re.ok || kanal !== 'wizyta' ? re : zPodpowiedziaPolaczenia(L, op, re);
    }
    if (op.rodzaj === 'usuniecie') return ocenUsuniecia(L, op.id, op.odcisk, { kanal: kanal, wczesniejsze: op.wczesniejsze });
    // Krok 3: unieważnienie tylko w otwartej wizycie (kanał „wizyta”) — lista „po” jak po usunięciu (ocenUniewaznienia).
    if (op.rodzaj === 'uniewaznienie' && kanal === 'wizyta') return ocenUniewaznienia(L, op.id, op.odcisk);
    return odmowaOkna('operacja', TEKSTY.poprawkaBlad);
  }
  // K5 5 (krok 5-0): odmowa reguły kursów w „Edytuj” Włączenia kursu, który zaczyna się po Zakończeniu poprzedniego kursu,
  // na Kontynuację — z podpowiedzią drogi przez „Połącz kursy” (otwarta wizyta w Gabinecie: kanał „wizyta”).
  function zPodpowiedziaPolaczenia(L, op, r) {
    if (!DECYZJE.operacjeNaKursach || !r || ['kontynuacja-po-zakonczeniu', 'kursy-sprzeczne', 'kurs-bez-wlaczenia'].indexOf(r.kod) < 0) return r;
    var G = w.VildaTrajectoryAnalysis, klucz = String(op.id), wb = wyborOkna(op.wybor);
    if (wb.typ !== 'continue' || !G || typeof G.ghKursy !== 'function') return r;
    var kursy = G.ghKursy(obiekty(L));
    for (var i = 1; i < kursy.length; i += 1) {
      var W = kursy[i].wlaczenie;
      if (W && String(W.id) === klucz && W.type === 'start' && kursy[i - 1].b != null && typeof r.komunikat === 'string') {
        r.komunikat += ' ' + TEKSTY.podpowiedzPolaczenia(wiekTekstM(kursy[i - 1].b));
        return r;
      }
    }
    return r;
  }
  // Wpis zmiany w oknie i komunikacie (komunikatPoZmianie) dla rodzaju operacji okna.
  function rodzajZmiany(rodzaj) {
    return rodzaj === 'wsteczny' ? 'dodano' : (rodzaj === 'edycja' ? 'zmieniono' : (rodzaj === 'uniewaznienie' ? 'uniewazniono' : 'usunieto'));
  }
  // Rodzaj zmiany LISTY (punktyZmiany, kopie pomiaru 10 A, rejestr własnych zmian): unieważnienie zmienia listę jak usunięcie.
  function rodzajListy(rodzaj) { return rodzaj === 'uniewaznienie' ? 'usuniecie' : rodzaj; }
  function zbudujPoprawke(row, pid, operacja, opcje) {
    if (!wierszPacjenta(row, pid)) return { ok: false, kod: 'obcy' };
    var o = opcje || {}, op = Object(operacja) === operacja ? operacja : {};
    var bazowa = row.payload.ghTherapyPoints == null ? [] : row.payload.ghTherapyPoints;
    if (!Array.isArray(bazowa)) return odmowaOkna('lista', TEKSTY.poprawkaLista);
    if (o.przed !== undefined && !rownaLista(bazowa, o.przed)) return odmowaOkna('lista-zmieniona', TEKSTY.poprawkaLista);
    var dane = daneWiersza(row, pid, Array.isArray(o.wizyty) ? o.wizyty : [row], bazowa);
    var ocena = ocenOperacji(bazowa, Object.assign({}, op, { dane: dane }), 'poprawka');
    if (!ocena.ok) return ocena;
    var payload, pz = punktyZmiany({ rodzaj: op.rodzaj, przed: bazowa, punkt: ocena.punkt });
    try { payload = kopiaDanych(danePro(row.payload)); payload.ghTherapyPoints = kopiaDanych(ocena.lista); }
    catch (e) { return odmowaOkna('kopia', TEKSTY.poprawkaBlad); }
    payload = lustraPomiaru(payload, { rodzaj: op.rodzaj, przed: bazowa, po: ocena.lista, punkt: ocena.punkt,
      prawdziwy: pz ? prawdziwyPomiar(pz.stary, dane) : true });
    let reczne = payload.advanced?.data?.measurements ?? [];
    if (!Array.isArray(reczne)) return odmowaOkna('dane', TEKSTY.poprawkaBlad);
    const kostny = op.rodzaj === 'edycja' && !payload.growthHistoryReviewRequired ? kostnyWiersza(bazowa, ocena.punkt, reczne) : null;
    if (kostny) payload.advanced.data.measurements = reczne =
      reczne.map((r, i) => i === kostny.indeks ? {...r, boneAgeYears: kostny.wiekKostny} : r);
    const brakujace = pomiaryPoOdpieciuGH({pid, visitId:row.visitId, dataISO:row.clinicalDateISO},
      o.wizyty, bazowa, ocena.lista, new Set([payload.user?.measurementUid, ...reczne.map(r => r?.uid)]));
    if (brakujace.length) {
      payload.advanced ??= {};
      payload.advanced.data ??= {};
      payload.advanced.data.measurements = [...reczne, ...brakujace].sort((a, b) => a?.ageMonths - b?.ageMonths);
    }
    // P-WIEK-KOSTNY-ODCZYT: przed zmianą punktu karta spisuje pomiary z dawną wartością bez daty, jak przy „Edytuj” w Historii.
    const kontekst = w.VildaBoneAge?.correctedPoints?.(row.payload, bazowa, ocena.lista, kostny && kostny.pomiar);
    if (kontekst) {
      payload.advanced ??= {};
      payload.advanced.data ??= {};
      payload.advanced.boneAgeContext = kontekst;
      payload.advanced.data.boneAgeContext = kopiaDanych(kontekst);
    }
    return { ok: true, payload: payload, ocena: ocena };
  }
  // Kontekst danych reguł 10 A i 12 A z zapisanych wizyt pacjenta pid (kanał „poprawka”; kanał „wizyta” — daneKanaluWizyty
  // w części okna): historia — wierszeHistorii(wizyty, pid, lista); wiersze — intake.history
  // wiersza row (najnowszej wizyty). Wiersz obcy — bez wierszy.
  function daneWiersza(row, pid, wizyty, lista) {
    var t = wierszPacjenta(row, pid) ? historiaSpozycia(row.payload) : [];
    return { historia: wierszeHistorii(wizyty, pid, lista), pominWizyte: null, pomiarOtwartej: null,
      wiersze: t.slice() };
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
  // Wiek kostny pomiaru wizyty — otwartej (pomiarZSnapshotu) i zapisanej — wyłącznie z kontekstu badania (boneAgeContext)
  // z miesiąca wieku pomiaru i ze znanym czasem oznaczenia (P-2, P-WIEK-KOSTNY-WIZYTA, P-WIEK-KOSTNY-ODCZYT:
  // VildaBoneAge.visitYearsFor). Dawna wartość bez daty mogła przejść z badania wcześniejszej wizyty, więc nie trafia do
  // punktu tej wizyty (pole opcjonalne zostaje puste).
  function wiekKostnyWizyty(advanced, wiek) {
    var B = w.VildaBoneAge, a = Object(advanced) === advanced ? advanced : null;
    var ctx = a ? (a.boneAgeContext || (Object(a.data) === a.data ? a.data.boneAgeContext : null)) : null;
    if (!ctx || !(wiek > 0) || !B || typeof B.visitYearsFor !== 'function') return null;
    try {
      var bk = B.visitYearsFor({ boneAgeContext: ctx }, wiek);
      return typeof bk === 'number' && isFinite(bk) ? bk : null;
    } catch (e) { return null; }
  }
  // „Wybierz z historii pomiarów” (decyzje właściciela P-1, P-2): pomiary do wyboru w oknie punktu wstecznego, tylko
  // z ZAPISANYCH wierszy sejfu pacjenta pid (każdy wiersz: wierszPacjenta; obcy, w koszu i sama tożsamość — pomijane):
  // pomiar każdej wizyty (payload.user: wiek, wzrost, masa; data — dataPomiaruWizyty; wiek kostny — wiekKostnyWizyty, tylko
  // badanie z miesiąca pomiaru) i wiersze karty zaawansowanej NAJNOWSZEJ wizyty (advanced.data.measurements, bez wierszy
  // punktów GH: ghSync prawdziwe — jak normalizatory aplikacji, !!ghSync — albo ghId; wiek kostny z tego wiersza). Lustra punktów (intake.history) nie są
  // źródłem. Wiersz bez wieku > 0, wzrostu albo masy > 0 — pominięty. Powtórzenia (ten sam miesiąc wieku, wzrost i masa)
  // — jeden wiersz (data i wiek kostny pierwszego, który je ma; zrodlo i visitId pierwszego, a zrodla — wszystkie scalone
  // źródła { zrodlo, visitId } w kolejności, potrzebne regule 10 A i 12 A: pominięcie zapisanego pomiaru otwartej wizyty
  // i zapisanych wierszy karty zastąpionych bieżącą kartą Startu — pominietyWiersz, 5A13 12 — nie może zabrać pomiaru
  // innej wizyty o tych samych wartościach; sama lista do wyboru zostaje bez zmian, 5A13 13). Miesiąc z punktem leczenia
  // na liście (opcje.pomin — String(id) punktu pominiętego) — wiersz nieaktywny z Z.TEKSTY.zajetyMiesiac. Najnowsze (wiek)
  // na górze. P-WIEK-KOSTNY-ODCZYT: pomiar z identyfikatorem, który ma też wiersz karty najnowszej wizyty, bierze wiek
  // kostny z tego wiersza, także pusty (późniejsza poprawka zastępuje wartość dawnej wizyty; pomiar samej najnowszej wizyty
  // zostaje przy swoim polu). Kopia dawnej wartości bez daty nie jest badaniem tego pomiaru, więc wiersz jej nie podaje.
  // Pomiar, którego identyfikator nosi punkt leczenia z listy, jest zajęty także w innym miesiącu
  // (TEKSTY.zajetyPomiar). Tekst wiersza kończy wiek kostny, gdy wybór go wpisze. Wiersz:
  // { zrodlo, visitId, zrodla, dataISO, wiekMies, wzrost, masa, wiekKostny, zajety, powod, tekst „DD.MM.RRRR · L l. M mies. ·
  // wzrost cm · masa kg[ · wiek kostny L l.]”, pola (napisy do pól okna) }.
  function punktPomiaru(lista, uid) {
    return pustePole(uid) ? null : obiekty(lista).filter(function (p) { return p.measurementUid === uid; })[0] || null;
  }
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
      if (byl && ((byl.dzien && k.dzien && byl.dzien !== k.dzien) ||
          (byl.uid && k.uid && byl.uid !== k.uid))) {
        klucz += '|' + (k.uid || '') + '|' + (k.dzien || '');
        byl = mapa[klucz];
      }
      if (byl) {
        if (byl.dataISO == null && k.dataISO) byl.dataISO = k.dataISO;
        if (byl.wiekKostny == null && k.wiekKostny != null) byl.wiekKostny = k.wiekKostny;
        byl.zrodla.push({ zrodlo: k.zrodlo, visitId: k.visitId });
        return;
      }
      k.zrodla = [{ zrodlo: k.zrodlo, visitId: k.visitId }];
      k.kolejnosc = kandydaci.length; mapa[klucz] = k; kandydaci.push(k);
    }
    wlasne.forEach(function (row) {
      var u = row.payload.user || {}, lata = Z.liczba(u.age), mies = Z.liczba(u.ageMonths);
      var wiek = lata == null ? null : Math.round(lata * 12 + (mies == null ? 0 : mies));
      dodaj({ zrodlo: 'wizyta', visitId: row.visitId, dataISO: dataPomiaruWizyty(row), wiekMies: wiek,
        dzien: dzien(u.measuredAtISO), uid: u.measurementUid,
        wzrost: Z.liczba(u.height), masa: Z.liczba(u.weight), wiekKostny: wiekKostnyWizyty(row.payload.advanced, wiek) });
    });
    var a = najnowsza && najnowsza.payload.advanced, dane = a && a.data;
    var wiersze = dane && Array.isArray(dane.measurements) ? dane.measurements : (Array.isArray(dane) ? dane : []);
    var kostneWierszy = new Map(), T = w.VildaTempoWzrastania;
    // Przy „Konflikcie korekt” lista bierze wiersze głównej wersji, więc kopie też z niej.
    var kopie = (najnowsza && T && T.badaniaZapisu ? T.badaniaZapisu(Object.assign({}, najnowsza.payload, { _visitCorrection: null })).kopie : null) || [];
    function kopia(uid, miesiac, lata) {
      var te = kopie.filter(function (k) { return k.lata === lata && (pustePole(uid) ? !k.uid && k.atAgeMonths === miesiac : k.uid === uid); });
      return te.length > 0 && !te.some(function (k) { return k.pierwsza; });
    }
    wiersze.forEach(function (r) {
      if (Object(r) !== r || r.ghSync || !pustePole(r.ghId)) return;
      var am = Z.liczba(r.ageMonths), ay = Z.liczba(r.ageYears), bk = Z.liczba(r.boneAgeYears);
      var wiek = am != null ? Math.round(am) : (ay != null ? Math.round(ay * 12) : null);
      bk = bk > 0 && bk <= 20 && !kopia(r.uid, wiek, bk) ? bk : null;
      // Dwa wiersze z jednym identyfikatorem nie wskazują jednego pomiaru.
      if (!pustePole(r.uid)) kostneWierszy.set(r.uid, kostneWierszy.has(r.uid) ? undefined : bk);
      dodaj({ zrodlo: 'karta', visitId: najnowsza.visitId, dataISO: dzien(r.dateISO), dzien: dzien(r.dateISO), uid: r.uid,
        wiekMies: wiek, wzrost: Z.liczba(r.height),
        masa: Z.liczba(r.weight), wiekKostny: bk });
    });
    kandydaci.forEach(function (k) {
      var bk = kostneWierszy.get(k.uid);
      if (bk !== undefined && !k.zrodla.some(function (x) { return x.zrodlo === 'wizyta' && x.visitId === najnowsza.visitId; })) k.wiekKostny = bk;
    });
    var zajete = obiekty(lista);
    if (Object.prototype.hasOwnProperty.call(o, 'pomin')) zajete = zajete.filter(function (p) { return String(p.id) !== String(o.pomin); });
    return kandydaci.slice().sort(function (x, y) {
      return y.wiekMies - x.wiekMies || (y.dataISO || '').localeCompare(x.dataISO || '') || x.kolejnosc - y.kolejnosc;
    }).map(function (k) {
      var zPunktem = punktPomiaru(zajete, k.uid);
      var powod = Z.zajetyMiesiac(zajete, k.wiekMies) ? Z.TEKSTY.zajetyMiesiac(k.wiekMies)
        : (zPunktem ? TEKSTY.zajetyPomiar(wiekPunktu(zPunktem)) : null);
      var pola = { lata: String(Math.floor(k.wiekMies / 12)), miesiace: String(k.wiekMies % 12), wzrost: miara(k.wzrost),
        masa: miara(k.masa), wiekKostny: tekstPola(k.wiekKostny) };
      var tekst = [k.dataISO ? dataTekstu(k.dataISO) : null, wiekTekstM(k.wiekMies), pola.wzrost + ' cm', pola.masa + ' kg',
        k.wiekKostny == null ? null : TEKSTY.wiekKostnyPunktu(miara(k.wiekKostny))]
        .filter(function (x) { return x != null; }).join(' · ');
      var wynik = { zrodlo: k.zrodlo, visitId: k.visitId, zrodla: k.zrodla, dataISO: k.dataISO, wiekMies: k.wiekMies, wzrost: k.wzrost, masa: k.masa,
        wiekKostny: k.wiekKostny, zajety: !!powod, powod: powod, tekst: tekst, pola: pola };
      // dataISO na etykiecie może oznaczać wizytę. Do obliczeń służy wyłącznie dzień pomiaru.
      if (k.dzien) wynik.dateISO = k.dzien;
      if (k.uid) wynik.measurementUid = k.uid;
      return wynik;
    });
  }

  // Komunikat w bloku po zmianie listy (decyzja 5): zmiany [{ rodzaj: 'dodano'|'zmieniono'|'usunieto'|'uniewazniono', punkt }]
  // w kolejności (unieważnienie — krok 3: TEKSTY.uniewazniono, błąd zapisu wizyty — bladWizytyUniewaznienie).
  // Jedno dodanie — tekst raty 2 (komunikatPoZapisie); edycja — zapisanoZmiany; usunięcie — usunieto; kilka dodań
  // („Zapisz i dodaj kolejny”) — zapisanoKilka z ostatnim punktem; inna mieszanka — tekst ostatniej zmiany. Zakończenie:
  // „Wskaźniki przeliczone.” (nowa wizyta od 4c-3, DECYZJE.przeliczanieOdRazu; bez niego — „Wskaźniki przeliczą się po
  // zakończeniu wizyty.”), edycja wizyty i „Tylko odczyt” ('browse', po przeładowaniu wizyty) — „Wskaźniki przeliczone.”. ok = false: w otwartej wizycie — błąd zapisu wizyty według rodzaju
  // jedynej zmiany, po kilku zmianach — bladWizytyKilka (KR-10); w „Tylko odczyt” — poprawka zapisana,
  // widok nieodświeżony. Bez zmian — null.
  function komunikatPoZmianie(zmiany, tryb, ok) {
    var lista = (Array.isArray(zmiany) ? zmiany : []).filter(function (x) { return x && Object(x.punkt) === x.punkt; });
    var ost = lista[lista.length - 1];
    if (!ost) return null;
    if (!ok) {
      if (tryb === 'browse') return { stan: 'blad', tekst: TEKSTY.poprawkaBezOdswiezenia };
      if (lista.length > 1) return { stan: 'blad', tekst: TEKSTY.bladWizytyKilka };
      return { stan: 'blad', tekst: ost.rodzaj === 'zmieniono' ? TEKSTY.bladWizytyZmiana
        : (ost.rodzaj === 'usunieto' ? TEKSTY.bladWizytyUsuniecie
          : (ost.rodzaj === 'uniewazniono' ? TEKSTY.bladWizytyUniewaznienie
            : (ost.rodzaj === 'naprawiono' ? TEKSTY.bladWizytyNaprawa
              : (ost.rodzaj === 'polaczono' ? TEKSTY.bladWizytyLaczenie
                : (ost.rodzaj === 'kurs' ? (ost.tryb === 'polacz' ? TEKSTY.bladWizytyKursy
                  : (ost.tryb === 'usun' ? TEKSTY.bladWizytyKursUsuniety : TEKSTY.bladWizytyKurs))
                  : (ost.rodzaj === 'kurs-wcz' ? TEKSTY.bladWizytyKursWcz : TEKSTY.bladWizyty)))))) };
    }
    // Naprawa listy (M 3, M 5): linia z chwili naprawy — bez dopisku o wskaźnikach (dane punktów się nie zmieniły).
    if (ost.rodzaj === 'naprawiono') return { stan: 'ok', tekst: String(ost.tekst || '') };
    var p = ost.punkt, sufiks = tryb === 'new' && !DECYZJE.przeliczanieOdRazu ? TEKSTY.przelicza : TEKSTY.przeliczone;
    // WK 4: połączenie punktów — linia z chwili połączenia (tekstPoLaczeniu) i dopisek o wskaźnikach.
    if (ost.rodzaj === 'polaczono') return { stan: 'ok', tekst: String(ost.tekst || '') + sufiks };
    // Krok 5-0, A i B: unieważnienie kursu, połączenie kursów — linia z chwili zapisu (tekstPoKursie) i dopisek o wskaźnikach.
    if (ost.rodzaj === 'kurs') return { stan: 'ok', tekst: String(ost.tekst || '') + sufiks };
    // Krok 5-0, C: wcześniejszy kurs — linia z chwili zapisu (makieta K5-5), bez dopisku o wskaźnikach: wskaźniki liczą
    // obecny kurs, który się nie zmienia.
    if (ost.rodzaj === 'kurs-wcz') return { stan: 'ok', tekst: String(ost.tekst || '') };
    if (lista.length > 1 && lista.every(function (x) { return x.rodzaj === 'dodano'; })) {
      return { stan: 'ok', tekst: TEKSTY.zapisanoKilka(lista.length, nazwaRodzaju(p), wiekPunktu(p)) + sufiks };
    }
    if (ost.rodzaj === 'zmieniono' && ost.naKontynuacje) return { stan: 'ok', tekst: TEKSTY.zapisanoNaKontynuacje(wiekPunktu(p)) + sufiks };
    if (ost.rodzaj === 'zmieniono') return { stan: 'ok', tekst: TEKSTY.zapisanoZmiany(nazwaRodzaju(p), wiekPunktu(p), dawkaTekstu(p)) + sufiks };
    if (ost.rodzaj === 'usunieto') return { stan: 'ok', tekst: TEKSTY.usunieto(nazwaRodzaju(p), wiekPunktu(p)) + sufiks };
    if (ost.rodzaj === 'uniewazniono') return { stan: 'ok', tekst: TEKSTY.uniewazniono(nazwaRodzaju(p), wiekPunktu(p)) + sufiks };
    return komunikatPoZapisie(p, tryb, true);
  }

  // Potwierdzenie usunięcia (R11): nazwa i wiek ZAPISANEGO punktu; R11 dosłownie („…zostaną przeliczone.”), od 4c-3 także
  // w nowej wizycie (decyzja P-5 przy DECYZJE.potwierdzenieNowejWizyty — „…przeliczą się po zakończeniu wizyty.”). kopia — z punktem zniknie też kopia jego pomiaru w historii pomiarów
  // (10 A; liczone przez kanał przed pokazaniem paska): na końcu zdanie zdanieKopii.
  function tekstPotwierdzenia(punkt, tryb, kopia) {
    return TEKSTY.potwierdzUsun(nazwaRodzaju(punkt), wiekPunktu(punkt))
      + (tryb === 'new' && DECYZJE.potwierdzenieNowejWizyty ? TEKSTY.przeliczaPoZakonczeniu : TEKSTY.zostanaPrzeliczone)
      + (kopia ? ' ' + zdanieKopii(punkt) : '');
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
  // 5a (decyzja E5 9, makieta E5-8): skok do punktu — pacjent → { id, waznyDo, zuzyty, podswietlDo }. Czeka na listę bloku
  // (najdłużej SKOK_MS), potem wiersz punktu dostaje podświetlenie na PODSWIETLENIE_MS i fokus; po tym czasie zostaje
  // samo tabIndex -1 wiersza (fokus na nim nie znika przy przerysowaniu).
  var skoki = new Map(), SKOK_MS = 20000, PODSWIETLENIE_MS = 3000;
  // 5a (decyzja E5 8, makieta E5-7): „Dodaj punkt GH w Karcie pacjenta” na Starcie — pacjent → { pomiar, waznyDo, zWiersza }.
  // Blok w otwartej wizycie otwiera wtedy „Dodaj punkt wsteczny” z tym pomiarem (wiek, wzrost, masa, wiek kostny).
  // zWiersza (poprawka D, 5A13 4) — kliknięty wiersz karty zaawansowanej (wierszZrodlowy) albo null.
  var wsteczneZPomiarem = new Map();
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
  // Przeładowanie pokazanej wizyty po poprawce w „Tylko odczyt” (sonda K0, C1): pacjent → { K, snap, zmiany, od, komunikat
  // („Odświeżam widok wizyty…”) }. Trwa od zamknięcia okna do wyniku VildaHomeEncounter.load; blok ma wtedy aria-busy.
  var przeladowania = new Map();
  var okno = null; // jedyne otwarte okno
  // Rejestr własnych zmian listy roboczej otwartej wizyty (sonda K0, C2; KR-3): ostatnia lista zapisana przez Kartę i id
  // punktów, które Karta w tej wizycie usunęła. Gospodarz (vilda_patient_treatment_ui.js, sharesGhPoint) pomija te id przy
  // sprawdzaniu wspólnego punktu z wersją pokazaną; gdy z wersji pokazanej nic nie zostaje — lista robocza musi być DOKŁADNIE
  // ostatnią listą Karty. Ważny tylko dla tego pacjenta karty, wizyty, trybu i wersji pokazanej (wersje — klucze wersji
  // przyjęte: wersja z chwili zmiany i rewizja po zapisie wizyty przez aktora tego modułu; w trakcie zapisu aktora — każda
  // rewizja tej wizyty w edycji). Czyszczą go: zmiana pacjenta, vilda:user-state-cleared, blokada sejfu.
  var wlasne = null; // { pid, visitId, mode, wersje: [klucz], lista (kopia), usuniete: [id], zapisAktora }
  // Klucz wersji pokazanej otwartej wizyty — ten sam, który podaje gospodarz: edycja — rewizja edytowanej wizyty, nowa
  // wizyta — zapis źródłowy (wersja, z której wizyta wyszła).
  function kluczWersji(st) { return st.mode === 'edit' ? 'rev:' + st.revision : 'src:' + st.sourceSnapshotId; }
  // Zapamiętanie listy „po” zmiany Karty — PRZED VildaGhPunkty.zapisz (zapis synchronicznie wysyła zdarzenie, a gospodarz
  // od razu liczy listę efektywną). Wynik — poprzedni stan rejestru (cofniecieWlasnych przy nieudanym zapisie listy).
  function zapamietajWlasne(K, po, usunieteIds) {
    var poprzedni = wlasne, st = stanWizyty(K.pid), klucz = kluczWersji(st), r = wlasne;
    if (!r || r.pid !== String(K.pid) || r.visitId !== K.visitId || r.mode !== K.mode || r.wersje.indexOf(klucz) < 0) {
      r = { pid: String(K.pid), visitId: K.visitId, mode: K.mode, wersje: [klucz], lista: [], usuniete: [], zapisAktora: false };
    } else r = { pid: r.pid, visitId: r.visitId, mode: r.mode, wersje: r.wersje.slice(), lista: r.lista, usuniete: r.usuniete.slice(),
      zapisAktora: r.zapisAktora };
    r.lista = kopiaDanych(po);
    (usunieteIds || []).forEach(function (x) { if (r.usuniete.indexOf(String(x)) < 0) r.usuniete.push(String(x)); });
    wlasne = r;
    return poprzedni;
  }
  function cofniecieWlasnych(poprzedni) { wlasne = poprzedni; }
  // Kanał „poprawka”: po zamknięciu okna z zapisanymi poprawkami — rejestr dla gospodarza w trybie 'browse' (sekcja GH zostaje
  // także po usunięciu ostatniego punktu: blok pokazuje stan pacjenta bez punktów i wynik poprawki). Wersje: rewizja pokazana
  // przy otwarciu okna (do przeładowania widoku) i ostatnia rewizja łańcucha poprawek (po przeładowaniu).
  function zapamietajPoprawke(K, lancuch, usuniete) {
    wlasne = { pid: String(K.pid), visitId: K.visitId, mode: 'browse', wersje: ['rev:' + K.revision, 'rev:' + lancuch.rev],
      lista: kopiaDanych(lancuch.lista), usuniete: (usuniete || []).map(String), zapisAktora: false };
  }
  function wlasneZmiany(pid, visitId, mode, wersja) {
    var r = wlasne;
    if (!r || r.pid !== String(pid) || r.visitId !== visitId || r.mode !== mode || pacjentKarty() !== r.pid) return null;
    var przyjeta = r.wersje.indexOf(wersja) >= 0 || r.zapisAktora && mode === 'edit' && /^rev:\d+$/.test(String(wersja));
    if (!przyjeta) return null;
    return Object.freeze({ lista: Object.freeze(kopiaDanych(r.lista)), usuniete: Object.freeze(r.usuniete.slice()) });
  }
  // Zapis wizyty przez aktora tego modułu: w trakcie — rejestr przyjmuje każdą rewizję tej wizyty w edycji (E.save podnosi ją,
  // zanim zakończy się zapis); po udanym zapisie — rewizję z pokwitowania (stan wizyty po zapisie), po nieudanym — bez zmian.
  function zapisAktoraWlasnych(K, wToku, ok) {
    var r = wlasne;
    if (!r || r.pid !== String(K.pid) || r.visitId !== K.visitId || r.mode !== K.mode) return;
    r.zapisAktora = !!wToku;
    if (!wToku && ok) {
      var st = stanWizyty(K.pid);
      if (st.visitId === K.visitId && st.mode === K.mode && r.wersje.indexOf(kluczWersji(st)) < 0) r.wersje.push(kluczWersji(st));
    }
  }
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
  // klucz — data-gh-point-key przycisku „Edytuj” (rata 3): fokus wraca na „Edytuj” tego samego punktu, nie pierwszego.
  // dymek — fokus był na nieaktywnym przycisku z dymkiem (celDostepny): wraca na ten przycisk także nieaktywny.
  function zapamietajFokus(pid, akcja, klucz, dymek) {
    var bylo = pamiecFokusu && pamiecFokusu.pid === pid ? pamiecFokusu : null;
    pamiecFokusu = { pid: pid, akcja: akcja || (bylo ? bylo.akcja : null),
      klucz: akcja ? (klucz == null ? null : String(klucz)) : (bylo ? bylo.klucz : null),
      dymek: akcja ? !!dymek : !!(bylo && bylo.dymek), do: Date.now() + PAMIEC_FOKUSU_MS };
  }
  // Przycisk akcji bloku po data-treatment-action (i kluczu punktu) — porównanie dataset, bez budowania selektora z napisu
  // (identyfikator punktu z importu może mieć cudzysłów albo nawias; projekt raty 3, 2.6).
  function przyciskAkcji(root, akcja, klucz) {
    if (!root || !akcja) return null;
    var lista = root.querySelectorAll('[data-treatment-action]');
    for (var i = 0; i < lista.length; i += 1) {
      var x = lista[i];
      if (x.dataset.treatmentAction === akcja && (klucz == null || x.dataset.ghPointKey === String(klucz))) return x;
    }
    return null;
  }
  function fokusDla(pid) {
    if (!pamiecFokusu || pamiecFokusu.pid !== pid || Date.now() > pamiecFokusu.do) return null;
    return pamiecFokusu;
  }
  // 5a (E5 9): skok pacjenta — oczekujący (nieużyty, w czasie SKOK_MS) albo użyty (wiersz już ma fokus); przeterminowany
  // nieużyty znika.
  function skokPacjenta(pid) {
    var s = skoki.get(pid);
    if (s && !s.zuzyty && Date.now() > s.waznyDo) { skoki.delete(pid); return null; }
    return s || null;
  }
  function skokCzeka(pid) { var s = skokPacjenta(pid); return !!(s && !s.zuzyty); }
  function wstecznyPacjenta(pid) {
    var x = wsteczneZPomiarem.get(pid);
    if (x && Date.now() > x.waznyDo) { wsteczneZPomiarem.delete(pid); return null; }
    return x || null;
  }
  // Pola okna z pomiaru wiersza Startu: wiek w latach i miesiącach (liczby całkowite), wzrost i masa jak w oknie (miaraPola),
  // wiek kostny (tekstPola). Napis nieczytelny zostaje dosłownie — okno odmówi zapisu swoim komunikatem.
  function polaPomiaru(p) {
    var lata = liczbaPola(p.lata), mies = liczbaPola(p.miesiace);
    return { lata: lata == null ? tekstPola(p.lata) : String(Math.trunc(lata)),
      miesiace: mies == null ? (lata == null ? '' : '0') : String(Math.trunc(mies)),
      wzrost: miaraPola(p.wzrost), masa: miaraPola(p.masa), wiekKostny: tekstPola(p.wiekKostny) };
  }
  // Po narysowaniu bloku: oczekujący „Dodaj punkt wsteczny” z pomiarem — okno, gdy przycisk jest aktywny; stan przejściowy
  // (formularz wizyty niegotowy, zapis w toku) — czeka; inaczej koniec z powodem w linii stanu.
  function dokonczWsteczny(c) {
    if (c.zniszczony || !c.ctx.isCurrent() || !c.root || !c.slot.isConnected || okno) return;
    var pid = c.ctx.patientId, x = wstecznyPacjenta(pid);
    if (!x) return;
    var we = zbierz(c);
    if (!we.gotowe) return;
    var stan = stanDzialan(we), b = c.root.querySelector('[data-treatment-action="gh-add-retro"]');
    if (stan.zmiany.widoczne && stan.wsteczny.aktywne && b && !b.disabled) {
      wsteczneZPomiarem.delete(pid);
      pokazZakladkeBloku(c.slot);
      otworzZmiane(c, 'wsteczny', b, null, x.pomiar, x.zWiersza);
      return;
    }
    if (stan.zmiany.oczekiwanie || stan.oczekiwanie) return;
    wsteczneZPomiarem.delete(pid);
    pokazZakladkeBloku(c.slot);
    var powod = stan.wsteczny && stan.wsteczny.powod || stan.zmiany.powod || null;
    if (powod) { uwagi.set(pid, komunikatNowy(powod, null, true)); rysujBlok(c); }
  }
  function wierszSkoku(root, id) {
    if (!root) return null;
    var wiersze = root.querySelectorAll('tr[data-gh-point-id]');
    for (var i = 0; i < wiersze.length; i += 1) if (wiersze[i].dataset.ghPointId === id) return wiersze[i];
    return null;
  }
  // Blok w ukrytej zakładce karty GH (Kg_karta): zakładka bloku wybrana jak kliknięciem lekarza.
  function pokazZakladkeBloku(slot) {
    var panel = slot && slot.closest ? slot.closest('[role="tabpanel"]') : null;
    if (!panel || !panel.hidden) return;
    var tab = d.getElementById(panel.getAttribute('aria-labelledby') || '');
    if (tab && tab.getAttribute('aria-selected') !== 'true' && !tab.hidden) tab.click();
  }
  // Po narysowaniu bloku: oczekujący skok z wierszem na liście — podświetlenie, zakładka „Punkty leczenia”, fokus na wierszu
  // i wiersz w widoku (następna klatka: zakładka już pokazana).
  function dokonczSkok(c) {
    if (c.zniszczony || !c.ctx.isCurrent() || !c.root || !c.slot.isConnected) return;
    var pid = c.ctx.patientId, skok = skokPacjenta(pid);
    if (!skok || skok.zuzyty || !wierszSkoku(c.root, skok.id)) return;
    skok.zuzyty = true; skok.podswietlDo = Date.now() + PODSWIETLENIE_MS;
    pokazZakladkeBloku(c.slot);
    nastepnaKlatka(function () {
      var r = wierszSkoku(c.root, skok.id);
      if (skoki.get(pid) !== skok || !r || !r.isConnected) return;
      try { r.focus({ preventScroll: true }); } catch (e) { /* wiersz bez fokusu — zostaje podświetlenie */ }
      try { r.scrollIntoView({ block: 'center' }); } catch (e) { /* stara przeglądarka — bez przewinięcia */ }
    });
    w.setTimeout(function () {
      if (skoki.get(pid) !== skok) return;
      bloki.forEach(function (x) {
        if (x.ctx.patientId !== pid || !x.root) return;
        Array.prototype.forEach.call(x.root.querySelectorAll('tr.is-jump'), function (t) { t.classList.remove('is-jump'); });
      });
    }, PODSWIETLENIE_MS);
  }
  function telefon() {
    try { return !!(w.matchMedia && w.matchMedia(TELEFON).matches); } catch (e) { return false; }
  }
  // Odległość góry ramki od góry ekranu (powłoka app.html: ramka pod paskiem aplikacji); strona samodzielna — 0.
  function goraRamki() {
    try { var f = w.frameElement; return f ? Math.max(0, Math.round(f.getBoundingClientRect().top)) : 0; } catch (e) { return 0; }
  }
  // Ramka Startu na wierzchu ekranu powłoki app.html: w punkcie środka widocznej części ramki dokument powłoki ma samą ramkę,
  // a nie inną powierzchnię powłoki (np. kartę otwartą z wyszukiwarki w nagłówku — capturePatientScreen mówi wtedy nadal
  // „na ekranie”). Ramka ukryta — fałsz. Strona samodzielna albo powłoka niedostępna — prawda.
  function ramkaNaWierzchu() {
    try {
      var f = w.frameElement;
      if (!f) return true;
      var dokument = f.ownerDocument, powloka = dokument.defaultView, r = f.getBoundingClientRect();
      if (!r.width || !r.height) return false;
      var x = Math.min(Math.max(r.left + r.width / 2, 0), powloka.innerWidth - 1);
      var y = Math.min(Math.max(r.top + r.height / 2, 0), powloka.innerHeight - 1);
      return dokument.elementFromPoint(x, y) === f;
    } catch (e) { return true; }
  }
  // ---- wpis historii okna (Wstecz zamyka okno) ----
  // Historia sesji jest wspólna dla powłoki app.html i ramki Startu. Kursor historii: długość historii i wpis powłoki
  // (shellNavId — panel, shellAuthId — powierzchnia powłoki z własnym wpisem, np. karta z wyszukiwarki w nagłówku); strona
  // samodzielna — sama długość; błąd odczytu — null.
  function kursorHistorii() {
    try {
      var s = w.frameElement ? w.parent.history.state : null;
      return [w.history.length, s && s.shellNavId != null ? s.shellNavId : '', s && s.shellAuthId ? s.shellAuthId : ''].join('|');
    } catch (e) { return null; }
  }
  // Wpis historii okna w koordynatorze VildaHomeDialogHistory (ten sam, którego używa VildaHomePatient.registerBack Karty;
  // bez koordynatora — registerBack gospodarza). Zwolnienie przy zamknięciu okna: kursor jak przy otwarciu (wpis okna jest
  // bieżący) — cofnięcie wpisu (release); inaczej nowszy wpis powłoki ma kursor (inny panel, powierzchnia powłoki nad ramką,
  // powrót przyciskiem karty w menu), a cofnięcie zdjęłoby właśnie ten wpis — wpis okna usuwa się w miejscu, bez ruchu
  // historii (retire, jak znacznik bazy pacjentów w VildaHomeGabinet); jedno późniejsze Wstecz przechodzi wtedy bez skutku.
  function wpisHistorii(o) {
    var H = w.VildaHomeDialogHistory;
    if (!H || typeof H.create !== 'function') {
      var back = o.ctx.registerBack(function () { return prosbaZamkniecia(o); });
      return typeof back === 'function' ? back : null;
    }
    var wpis = H.create({ isOpen: function () { return !o.zamkniete && !!o.dialog && o.dialog.open; },
      requestClose: function () { return prosbaZamkniecia(o); } });
    wpis.enter();
    var kursor = kursorHistorii();
    return function () {
      if (kursor !== null && kursorHistorii() === kursor) wpis.release(); else wpis.retire();
    };
  }
  // Element w widoku (najbliższa krawędź; marginesy przewijania w CSS omijają pasek, dolne menu i dymek zapisu powłoki).
  // Silnik bez wartości 'instant' odrzuca słownik (TypeError) — wtedy wariant domyślny.
  function widoczny(x) {
    try { x.scrollIntoView({ block: 'nearest', behavior: 'instant' }); }
    catch (e) { try { x.scrollIntoView({ block: 'nearest' }); } catch (e2) { /* element zniknął */ } }
  }
  // Status bloku (pusty — sam blok) w widoku po przeładowaniu widoku wizyty (C1 p. 5): gdy nie mieści się w widocznej części
  // ramki (z marginesami przewijania CSS — pasek, dolne menu), przewinięcie do środka; płynnie, chyba że użytkownik woli
  // ograniczony ruch (prefers-reduced-motion).
  function przywrocWidok(c) {
    var s = c.status, x = s && s.isConnected && s.getClientRects().length ? s : c.root;
    if (!x || !x.isConnected || !x.getClientRects().length) return;
    var r = x.getBoundingClientRect(), h = w.innerHeight || d.documentElement.clientHeight, marginesy = [0, 0];
    try { var cs = w.getComputedStyle(x); marginesy = [parseFloat(cs.scrollMarginTop) || 0, parseFloat(cs.scrollMarginBottom) || 0]; }
    catch (e) { /* bez marginesów przewijania */ }
    if (r.top >= marginesy[0] && r.bottom <= h - marginesy[1]) return;
    var plynnie;
    try { plynnie = !!w.matchMedia && !w.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { plynnie = false; }
    try { x.scrollIntoView({ block: 'center', behavior: plynnie ? 'smooth' : 'instant' }); }
    catch (e) { try { x.scrollIntoView({ block: 'center' }); } catch (e2) { /* element zniknął */ } }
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
  // Przycisk nieaktywny: disabled (bez powodu — np. zapis albo wczytanie w toku) albo aria-disabled (z powodem w dymku).
  function nieaktywny(b) { return !!b && (b.disabled || b.getAttribute('aria-disabled') === 'true'); }
  function zDymkiemNieaktywny(b) { return !!b && !b.disabled && b.getAttribute('aria-disabled') === 'true'; }
  // Cel fokusu po przebudowie bloku: przycisk aktywny; nieaktywny z dymkiem (aria-disabled) tylko wtedy, gdy fokus był już
  // na nieaktywnym przycisku (dymek: użytkownik sam na niego przeszedł, żeby przeczytać powód) — przebudowa nie zabiera mu
  // fokusu i dymku, a nowy komunikat dociera przez region status. Przycisk, który stał się nieaktywny pod fokusem (np. „Dodaj
  // punkt z tej wizyty” po zapisie punktu) — fokus zapasowy jak dotąd.
  function celDostepny(b, dymek) { return !!b && (!nieaktywny(b) || !!dymek && zDymkiemNieaktywny(b)); }
  // Powód nieaktywnego przycisku w dymku (decyzja właściciela 2026-12-08: jak najmniej etykiet — powód tylko w dymku, po
  // najechaniu, fokusie albo dotknięciu na telefonie; także „Ta wizyta ma już punkt leczenia…”). Przycisk zostaje w kolejności
  // fokusu (aria-disabled zamiast disabled — inaczej dymek nie pokaże się z klawiatury ani po dotknięciu), opis =
  // tekst dymku (aria-describedby). Klik nic nie robi poza pokazaniem/schowaniem dymku (slad dymków w renderInto);
  // Escape chowa dymek (WCAG 1.4.13). Stan dymku (c.dymek, c.dymekZamkniety) przeżywa przebudowę bloku.
  function zDymkiem(c, b, powod, tipId, klucz) {
    var wrap = el('span', 'vpt-ghp-tipwrap'), tip = el('span', 'vpt-ghp-tip', powod);
    tip.id = tipId; tip.setAttribute('role', 'tooltip');
    b.disabled = false;
    b.setAttribute('aria-disabled', 'true');
    b.setAttribute('aria-describedby', tipId);
    wrap.dataset.ghTip = klucz;
    if (c.dymek === klucz) wrap.classList.add('is-tip-open');
    if (c.dymekZamkniety === klucz) wrap.classList.add('is-tip-closed');
    wrap.append(b, tip);
    return wrap;
  }
  function dymkiBloku(c) {
    var sygnal = { signal: c.abort.signal }, slot = c.slot;
    function wrapy() { return c.root ? Array.prototype.slice.call(c.root.querySelectorAll('.vpt-ghp-tipwrap')) : []; }
    function zamknij() {
      c.dymek = null;
      wrapy().forEach(function (x) { x.classList.remove('is-tip-open'); });
    }
    // Klik (mysz, dotknięcie, Enter, spacja) w przycisk z dymkiem: pokaż/schowaj dymek; działanie przycisku nie rusza.
    slot.addEventListener('click', function (event) {
      var b = event.target && event.target.closest ? event.target.closest('button[aria-disabled="true"]') : null;
      var wrap = b && b.parentNode && b.parentNode.classList && b.parentNode.classList.contains('vpt-ghp-tipwrap') ? b.parentNode : null;
      if (!wrap || !slot.contains(wrap)) return;
      event.preventDefault(); event.stopImmediatePropagation();
      var klucz = wrap.dataset.ghTip, otwarty = c.dymek === klucz;
      zamknij();
      c.dymekZamkniety = null;
      wrap.classList.remove('is-tip-closed');
      if (!otwarty) { c.dymek = klucz; wrap.classList.add('is-tip-open'); }
    }, Object.assign({ capture: true }, sygnal));
    slot.addEventListener('keydown', function (event) {
      if (event.key !== 'Escape') return;
      var wrap = event.target && event.target.closest ? event.target.closest('.vpt-ghp-tipwrap') : null;
      if (!wrap || !slot.contains(wrap) || wrap.classList.contains('is-tip-closed')) return;
      event.preventDefault(); event.stopPropagation();
      zamknij();
      c.dymekZamkniety = wrap.dataset.ghTip;
      wrap.classList.add('is-tip-closed');
    }, sygnal);
    // Dymek schowany Escape wraca przy następnym najechaniu albo fokusie.
    function odnow(event) {
      var wrap = event.target && event.target.closest ? event.target.closest('.vpt-ghp-tipwrap.is-tip-closed') : null;
      if (!wrap || wrap.contains(event.relatedTarget)) return;
      wrap.classList.remove('is-tip-closed');
      if (c.dymekZamkniety === wrap.dataset.ghTip) c.dymekZamkniety = null;
    }
    slot.addEventListener('mouseout', odnow, sygnal);
    slot.addEventListener('focusout', odnow, sygnal);
    // Dotknięcie albo klik poza otwartym dymkiem chowa go.
    d.addEventListener('pointerdown', function (event) {
      if (!c.dymek) return;
      var wrap = event.target && event.target.closest ? event.target.closest('.vpt-ghp-tipwrap') : null;
      if (wrap && wrap.dataset.ghTip === c.dymek && slot.contains(wrap)) return;
      zamknij();
    }, Object.assign({ capture: true }, sygnal));
  }
  function wpiszStatus(status, tekst, blad) {
    // 5a (E5-8): linia informacyjna (is-info, np. skok do punktu spoza listy) — ikona „i” zamiast potwierdzenia.
    status.replaceChildren(ikona(blad || status.classList.contains('is-info') ? 'info' : 'ok'), el('span', '', tekst));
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
  // Ramka Startu widoczna (ma rozmiar), ale nie na wierzchu powłoki app.html — nad nią inna powierzchnia powłoki: region
  // statusu bloku nie ogłasza tekstu (aria-live="off"), bo czytnik przeczytałby go nad tym, co jest na ekranie; ogłoszenie,
  // gdy ramka wróci na wierzch (czekajNaWidok). Ramka ukryta — fałsz (status bez rozmiaru czeka jak dotąd). Liczone dla
  // ramki, nie dla statusu: pusty status (przed wpisem tekstu) nie ma rozmiaru.
  function podPowierzchnia() {
    try {
      var f = w.frameElement, r = f ? f.getBoundingClientRect() : null;
      return !!(r && r.width && r.height) && !ramkaNaWierzchu();
    } catch (e) { return false; }
  }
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
      var pod = podPowierzchnia();
      if (pod) { s.setAttribute('aria-live', 'off'); s.setAttribute('role', 'status'); } else s.removeAttribute('aria-live');
      wpiszStatus(s, k.tekst, blad);
      if (!pod && slyszalny(s)) dostarczony(k); else czekajNaWidok(c, s, k, blad);
    });
  }
  // Czekanie na status słyszalny: pierwszy niezerowy rozmiar (ResizeObserver; także wstawienie Karty do dokumentu) — wtedy
  // oglos od nowa; albo zamknięcie okna modalnego ('close'). Po zamknięciu okna gospodarz oddaje fokus i przerysowuje Kartę,
  // więc to liczy się jak przebudowa: komunikat dociera zwykłą drogą po okresie spokoju (rysuj). Widoczny status w oknie
  // przeglądarki w tle — oglos od nowa po powrocie fokusu do okna (zdarzenie 'focus' tej ramki albo dokumentu
  // szczytowego). Ramka pod inną powierzchnią powłoki (podPowierzchnia) — gdy ramka wróci na wierzch (sprawdzane co
  // WIERZCH_MS), rysuj od nowa: status z rolą (alert przy błędzie) i ogłoszenie. Rozłącza je przebudowa i zniszczenie bloku.
  function czekajNaWidok(c, s, k, blad) {
    rozlaczWidok(c);
    var m = s.isConnected ? modalNad(s) : null, pod = !m && s.isConnected && podPowierzchnia();
    var tlo = !m && !pod && s.isConnected && s.getClientRects().length > 0 && !szczytMaFokus();
    var sledz = null;
    function sprawdz() {
      if (c.widok !== sledz) return;
      if (c.zniszczony || c.status !== s || k.dostarczono) { rozlaczWidok(c); return; }
      if (m) { rozlaczWidok(c); k.utworzono = Date.now(); przebudowano(c.ctx.patientId); rysuj(c); }
      else if (pod) { if (ramkaNaWierzchu()) { rozlaczWidok(c); rysuj(c); } }
      else if (tlo ? szczytMaFokus() : s.getClientRects().length) oglos(c, s, k, blad);
    }
    if (pod) {
      var zegar = w.setInterval(sprawdz, WIERZCH_MS);
      sledz = { disconnect: function () { w.clearInterval(zegar); } };
    } else if (m || tlo) {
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
      akcje: null, pokazanaNajnowsza: false, rewizja: st.revision, wymagaNajnowszej: !!st.requiresLatest, najnowszaWersja: undefined };
    if (!we.gotowe) return we;
    if (b && !b.blocked) {
      we.pomiar = pomiarWizyty(b.visitContext.visitId);
      we.pomiarWidoku = pomiarDoWidoku(pid, b.visitContext.visitId, we.pomiar);
      if (st.mode === 'edit') we.najnowsza = najnowsza(c, st);
    } else if (b && st.visitId && (we.zapisywanie || we.zajeta)) {
      // F1: w trakcie zapisu wizyty Gabinet chwilowo nie potwierdza otwartej wizyty (wiązanie zablokowane) — wygląd z ostatniego
      // pomiaru tej samej wizyty (pomiarDoWidoku), bez działań.
      we.pomiarWidoku = pomiarDoWidoku(pid, st.visitId, null);
    } else if (!b && ctx.presentation === 'gabinet') {
      try { we.akcje = w.VildaHomeGabinet && typeof w.VildaHomeGabinet.visitActions === 'function' ? w.VildaHomeGabinet.visitActions(pid) : null; }
      catch (e) { we.akcje = null; }
      // „Tylko odczyt” (rata 3, kanał „poprawka”): najnowsza wizyta liczy się zawsze, gdy pokazana wersja ma zapis — nie tylko
      // przy dostępnej edycji wizyty w nagłówku Gabinetu (chwilowo nieaktywna edycja nie wyłącza punktu wstecznego i edycji
      // punktów). Zdanie notki raty 2 (bezWizyty / bezWizytyNowa) porównuje jak dotąd sam snapshotId.
      if (st.mode === 'browse' && st.snapshotId) {
        we.gotowePoprawki = gotowyKanalPoprawki();
        var bezOdswiezenia = st.visitId ? wyniki.get(kluczWizyty(pid, st.visitId)) : null;
        we.poprawkaNieodswiezona = !!(bezOdswiezenia && bezOdswiezenia.ponow && bezOdswiezenia.K.mode === 'browse');
        we.najnowszaWersja = najnowszaWersja(c, st);
        if (we.akcje && we.akcje.edit && we.akcje.edit.enabled) {
          var n = najnowsza(c, st);
          we.pokazanaNajnowsza = n !== undefined && n !== 'blad' && n === st.snapshotId;
        }
      }
    }
    // V (decyzje 2026-12-10): punkt dodany w tej wizycie z miesiąca wieku pomiaru — odznaka, Q8 i dymek zajętego miesiąca.
    var pw = we.pomiarWidoku;
    if (pw && pw.kompletny && we.zrodlo === 'wizyta' && !we.niespojna) we.taWizyta = taWizytaPacjenta(pid, st, we.lista, pw.wiekMies);
    return we;
  }

  // F1 (decyzje właściciela 2026-12-10): pomiar wizyty do samego wyglądu bloku (plakietka „ta wizyta”, ostrzeżenie Q8,
  // dymek zajętego miesiąca). Formularz chwilowo niegotowy (zapis albo wczytanie wizyty) albo wiązanie wizyty chwilowo
  // zablokowane w trakcie zapisu — ostatni gotowy pomiar tej samej wizyty pacjenta, żeby wiersz nie tracił plakietki na czas
  // zapisu; działania (przyciski, okno punktu) biorą tylko pomiar z gotowego formularza (we.pomiar).
  var pomiaryWidoku = new Map(); // pacjent → { visitId, pomiar }
  function pomiarDoWidoku(pid, visitId, pm) {
    if (pm && pm.gotowy) { pomiaryWidoku.set(pid, { visitId: visitId, pomiar: pm }); return pm; }
    var z = pomiaryWidoku.get(pid);
    return z && z.visitId === visitId ? z.pomiar : pm;
  }

  // Pomiar otwartej wizyty — tylko gdy formularz jest gotowy i należy do tej wizyty; inaczej { gotowy: false }.
  function pomiarWizyty(visitId) {
    try {
      var X = w.VildaDataImportExport;
      if (!X || typeof X.getSaveReadiness !== 'function' || !X.getSaveReadiness().ready || w.__vildaPersistRestoring) return { gotowy: false };
      if (w.VildaDobAge && typeof w.VildaDobAge.restorePending === 'function' && w.VildaDobAge.restorePending()) return { gotowy: false };
      var snap = X.captureCurrentUserDataReadOnly();
      if (!snap || !snap.visit || snap.visit.visitId !== visitId) return { gotowy: false };
      var pm = pomiarZSnapshotu(snap);
      if (!pm.measurementUid && pm.kompletny) {
        var uid = X.currentMeasurementUid?.();
        if (uid) pm.measurementUid = uid;
      }
      return pm;
    } catch (e) { return { gotowy: false }; }
  }

  // „Najnowsza wizyta” pacjenta (VildaHomeVisitComparisonModel.latest na getPatientVisits) — asynchronicznie, z pamięcią
  // per wersja wizyty; po odczycie przerysowanie bloku (strażnik ctx.isCurrent i tej samej wersji). najnowsza — snapshotId
  // najnowszej (rata 2: zdanie notki przy edycji wizyty, edycja starszej wizyty); najnowszaWersja — { snapshotId, rev }
  // najnowszej (rata 3: „Tylko odczyt” — ten sam zapis i ta sama rewizja), null: pacjent bez wizyt; obie: undefined —
  // nieznana, 'blad'.
  function najnowsza(c, st) {
    var x = wpisNajnowszej(c, st);
    return x && typeof x === 'object' ? x.snapshotId : x;
  }
  function najnowszaWersja(c, st) { return wpisNajnowszej(c, st); }
  function wartoscNajnowszej(rows, pid) {
    var M = w.VildaHomeVisitComparisonModel, row = M && Array.isArray(rows) ? M.latest(pid, rows) : null;
    return row && row.snapshotId ? { snapshotId: row.snapshotId, rev: row.rev || 0 } : null;
  }
  // Nowy blok pacjenta (gospodarz przebudował Kartę — np. po zapisie tego pacjenta w innej karcie albo po scaleniu
  // synchronizacji) czyta najnowszą wizytę ponownie, zachowując do odpowiedzi zapamiętaną wartość (bez chwilowego stanu 5b);
  // zmieniona wartość przerysowuje bloki pacjenta (np. 5a → 5d). Błąd ponownego odczytu zostawia wartość.
  function odswiezNajnowsza(pid, k, wpis) {
    wpis.stary = false; wpis.odswiezanie = true;
    Promise.resolve().then(function () { return w.VildaVault.getPatientVisits(pid); }).then(function (rows) {
      wpis.odswiezanie = false;
      if (najnowsze.get(k) !== wpis || wpis.stan !== 'ok') return;
      var wartosc = wartoscNajnowszej(rows, pid);
      if (JSON.stringify(wartosc) === JSON.stringify(wpis.wartosc)) return;
      wpis.wartosc = wartosc;
      bloki.forEach(function (x) { if (x.ctx.patientId === pid && x.ctx.isCurrent()) rysuj(x); });
    }, function () { wpis.odswiezanie = false; });
  }
  function wpisNajnowszej(c, st) {
    var pid = c.ctx.patientId, k = [pid, st.visitId, st.snapshotId, st.revision, st.mode].join('|'), wpis = najnowsze.get(k);
    if (wpis) {
      if (wpis.stary && wpis.stan === 'ok' && !wpis.odswiezanie) odswiezNajnowsza(pid, k, wpis);
      return wpis.stan === 'ok' ? wpis.wartosc : (wpis.stan === 'blad' ? 'blad' : undefined);
    }
    wpis = { stan: 'czeka', wartosc: undefined };
    najnowsze.set(k, wpis);
    // Limit czasu daje stan „błąd”, ale spóźniony odczyt nadal go poprawia (wynik odczytu jest ostateczny).
    var skonczono = false;
    function koniec(stan, wartosc, ostateczny) {
      if (skonczono) return; if (ostateczny) skonczono = true;
      if (najnowsze.get(k) !== wpis || wpis.stan === stan && JSON.stringify(wpis.wartosc) === JSON.stringify(wartosc)) return;
      wpis.stan = stan; wpis.wartosc = wartosc;
      bloki.forEach(function (x) { if (x.ctx.patientId === pid && x.ctx.isCurrent()) rysuj(x); });
    }
    w.setTimeout(function () { koniec('blad', undefined, false); }, LIMIT_NAJNOWSZEJ_MS);
    Promise.resolve().then(function () { return w.VildaVault.getPatientVisits(pid); }).then(function (rows) {
      koniec('ok', wartoscNajnowszej(rows, pid), true);
    }, function () { koniec('blad', undefined, true); });
    return undefined;
  }

  // Krok 3 (R-02): ślady unieważnień pacjenta — notatki unieważnień (odczytajUniewaznienie) i zapisane wizyty (punkty
  // z wcześniejszych wizyt — wstępna etykieta okna edycji; rozstrzyga odczyt danych okna) — asynchronicznie, z pamięcią per
  // pacjent. Notatki od nowa: nowy blok (renderInto), zmiana wizyty (vilda:home-encounter-changed) i zapis unieważnienia
  // (dodajSlad). Wizyty (pełny odczyt sejfu, kosztowny) — raz na otwartą wizytę bloku (wizytyDla), nie przy każdej
  // przebudowie Karty: seria przebudów po zapisie wizyty nie czeka na nie (komunikat zapisu dociera raz). Blok przerysowuje
  // się tylko, gdy zmienią się wpisy (podpisSladow; pierwszy odczyt bez wpisów nic nie przerysowuje). Błąd odczytu — bez
  // wierszy przekreślonych (lista punktów i wskaźniki bez zmian).
  var slady = new Map(); // pacjent → { stan: 'czeka'|'ok'|'blad', wizyty, wizytyDla, wizyta, wpisy, podpis, stary, odczyt }
  var BEZ_SLADOW = '[]';
  function sladyPacjenta(pid, visitId) {
    var s = slady.get(pid);
    if (!s) {
      s = { stan: 'czeka', wizyty: null, wizytyDla: undefined, wizytyBlad: false, wizyta: null, wpisy: [], podpis: null, stary: true, odczyt: null };
      slady.set(pid, s);
    }
    if (visitId !== undefined) { s.wizyta = visitId; if (s.wizytyDla !== visitId) s.stary = true; }
    if (s.stary && !s.odczyt) czytajSlady(pid, s);
    return s;
  }
  function podpisSladow(wpisy) {
    return JSON.stringify(wpisy.map(function (u) { return [u.noteId, u.dataISO, u.pointId, u.przyczyna, u.opis]; }));
  }
  function czytajSlady(pid, s) {
    var V = w.VildaVault, odczyt = {}, wizyta = s.wizyta, zWizytami = !s.wizyty || s.wizytyDla !== wizyta;
    s.stary = false; s.odczyt = odczyt;
    Promise.resolve().then(function () {
      return Promise.all([zWizytami ? V.getPatientVisits(pid) : null,
        typeof V.listPatientNotesForPatient === 'function' ? V.listPatientNotesForPatient(pid) : []]);
    }).then(function (x) {
      if (slady.get(pid) !== s || s.odczyt !== odczyt) return;
      s.odczyt = null;
      var wpisy = (Array.isArray(x[1]) ? x[1] : []).map(odczytajUniewaznienie)
        .filter(function (u) { return u && u.patientId === pid; });
      var podpis = podpisSladow(wpisy), zmiana = podpis !== (s.podpis == null ? BEZ_SLADOW : s.podpis);
      s.stan = 'ok'; s.podpis = podpis; s.wpisy = wpisy;
      if (zWizytami) {
        s.wizyty = (Array.isArray(x[0]) ? x[0] : []).filter(function (r) { return wierszPacjenta(r, pid); });
        s.wizytyDla = wizyta; s.wizytyBlad = false;
      }
      if (s.stary || s.wizytyDla !== s.wizyta) czytajSlady(pid, s);
      // V: bloki, które czekały na wizyty (punkt „ta wizyta”), rysują się raz — pozostałe bez przerysowania.
      if (zmiana) przerysujPacjenta(pid);
      else if (zWizytami) bloki.forEach(function (c) { if (c.ctx.patientId === pid && c.czekaTaWizyta && c.ctx.isCurrent()) rysuj(c); });
    }, function () {
      if (slady.get(pid) !== s || s.odczyt !== odczyt) return;
      s.odczyt = null;
      // Bez ponawiania przy każdym przerysowaniu: wizyty tej wizyty bloku — dopiero przy następnej zmianie wizyty.
      if (zWizytami) { s.wizytyDla = wizyta; s.wizytyBlad = true; }
      if (s.stan === 'czeka') s.stan = 'blad';
    });
  }
  function oznaczSlady(pid) {
    slady.forEach(function (s, k) { if (pid == null || k === pid) s.stary = true; });
  }
  // Zapisane unieważnienie — od razu w pamięci (wiersz przekreślony bez czekania na odczyt), potem odczyt od nowa.
  function dodajSlad(pid, note) {
    var u = odczytajUniewaznienie(note), s = sladyPacjenta(pid);
    if (!u || u.patientId !== pid) return;
    if (!s.wpisy.some(function (x) { return x.noteId === u.noteId; })) s.wpisy = s.wpisy.concat([u]);
    s.podpis = podpisSladow(s.wpisy);
    if (s.stan !== 'ok' && s.wizyty) s.stan = 'ok';
    s.stary = true;
  }
  // ---- O 4 (decyzje właściciela 2026-12-12; makieta O3): linia w Notatkach ----
  // Notatka o unieważnieniu punktu, który jest na liście punktów leczenia, dostaje bursztynową linię
  // TEKSTY.notatkaNieobowiazuje (rzadkie przypadki: karta przeglądarki zamknięta w trakcie zapisu, wizyta z unieważnieniem
  // w Koszu — decyzja C). Tylko z pewnej listy najnowszego stanu pacjenta (pewnaLista); bez niej linia ukryta. Element linii
  // tworzy liniaNotatki (Notatki, auth_ui); blok pacjenta odświeża linie przy każdym rysowaniu (rysuj).
  var linieNotatek = [];
  // Lista najnowszego stanu z bloku c: Gabinet z otwartą nową wizytą (lista robocza); edycja albo „Tylko odczyt” wizyty, która
  // jest najnowszą wizytą pacjenta (najnowsza — odczyt wizyt pacjenta); Karta w oknie bez otwartej wizyty tego pacjenta
  // (najnowsza zapisana wizyta). Inaczej (starsza wizyta, odczyt w toku, lista niespójna) — null.
  function listaNajnowszegoStanu(c) {
    var eff = c.ctx.points();
    if (!eff || eff.niespojna || !Array.isArray(eff.lista)) return null;
    var st = stanWizyty(c.ctx.patientId);
    if (!st || st.busy) return null;
    if (c.ctx.presentation !== 'gabinet') return st.mode === 'new' || st.mode === 'edit' ? null : eff.lista;
    if (st.mode === 'new') return eff.zrodlo === 'wizyta' ? eff.lista : null;
    if (!st.snapshotId || st.mode !== 'edit' && st.mode !== 'browse' || st.mode === 'edit' && eff.zrodlo !== 'wizyta') return null;
    return najnowsza(c, st) === st.snapshotId ? eff.lista : null;
  }
  // Pewna lista pacjenta z bloków tej strony — wszystkie bloki z listą najnowszego stanu muszą mówić to samo.
  function pewnaLista(pid) {
    if (!gotoweModuly()) return null;
    var wynik = null, sprzeczne = false;
    var klucz = function (L) { return obiekty(L).map(function (p) { return String(p.id); }).sort().join('|'); };
    bloki.forEach(function (c) {
      if (sprzeczne || c.zniszczony || c.ctx.patientId !== pid) return;
      var L = null;
      try { if (c.ctx.isCurrent()) L = listaNajnowszegoStanu(c); } catch (e) { L = null; }
      if (!L) return;
      if (wynik && klucz(wynik) !== klucz(L)) sprzeczne = true; else wynik = L;
    });
    return sprzeczne ? null : wynik;
  }
  function ustawLinieNotatki(x, lista) {
    var widoczna = !!lista && obiekty(lista).some(function (p) { return String(p.id) === x.pointId; });
    if (x.el.hidden !== !widoczna) x.el.hidden = !widoczna;
  }
  // Element linii dla karty notatki (auth_ui: GhUniewaznienieLinia) — null dla innej notatki albo innego pacjenta.
  function liniaNotatki(pid, note) {
    var u = odczytajUniewaznienie(note);
    if (!u || u.patientId !== pid) return null;
    var e = d.createElement('p');
    e.className = 'vilda-gh-uniew-nieobow';
    e.dataset.ghInvalidationActive = '';
    e.textContent = TEKSTY.notatkaNieobowiazuje;
    var x = { el: e, pid: pid, pointId: u.pointId, byla: false };
    linieNotatek.push(x);
    ustawLinieNotatki(x, pewnaLista(pid));
    return e;
  }
  // Linie pacjenta pid od nowa; linie odłączone od dokumentu (karta notatek przebudowana) — usunięte z rejestru.
  function odswiezLinieNotatek(pid) {
    var lista;
    linieNotatek = linieNotatek.filter(function (x) {
      if (x.el.isConnected) x.byla = true;
      else if (x.byla || linieNotatek.length > 200) return false;
      if (x.pid === pid) { if (lista === undefined) lista = pewnaLista(pid); ustawLinieNotatki(x, lista); }
      return true;
    });
  }

  // O 1: ślady notatek cofniętych po nieudanym zapisie znikają z pamięci od razu, potem odczyt od nowa.
  function usunSlady(pid, ids) {
    var s = slady.get(pid);
    if (!s) return;
    var przed = s.wpisy.length;
    s.wpisy = s.wpisy.filter(function (x) { return ids.indexOf(x.noteId) < 0; });
    if (s.wpisy.length !== przed) s.podpis = podpisSladow(s.wpisy);
    s.stary = true;
  }
  function przerysujPacjenta(pid) {
    bloki.forEach(function (x) { if (x.ctx.patientId === pid && x.ctx.isCurrent()) rysuj(x); });
  }
  // Wiersze przekreślone bloku: unieważnienia punktów spoza listy bloku do dnia pokazanej wizyty (uniewaznioneNaLiscie).
  function uniewaznioneBloku(pid, we) {
    if (!we.gotowe || !w.VildaVault) return [];
    var s = sladyPacjenta(pid, we.stanWizyty && we.stanWizyty.visitId || null);
    if (!s.wpisy.length) return [];
    try { return uniewaznioneNaLiscie(s.wpisy, we.lista, pid, we.stanWizyty && we.stanWizyty.date); } catch (e) { return []; }
  }
  // V (decyzje właściciela 2026-12-10): punkt „ta wizyta” wizyty st (VildaHomeEncounter.state) z listy lista i miesiąca
  // wieku wiekMies — z wizyt pacjenta wczytanych dla tej wizyty (sladyPacjenta, raz na otwartą wizytę). { stan: 'ok', id }
  // (id — String(id) punktu dodanego w tej wizycie albo null), { stan: 'czeka' } (odczyt wizyt w toku) albo
  // { stan: 'blad' } (błąd odczytu — do zmiany wizyty). Bez punktu w tym miesiącu albo bez wizyty — od razu { ok, null }.
  function taWizytaPacjenta(pid, st, lista, wiekMies) {
    if (!(wiekMies > 0) || !st || !st.visitId || !obiekty(lista).some(function (p) { return wiekM(p) === wiekMies; })) {
      return { stan: 'ok', id: null };
    }
    if (!w.VildaVault) return { stan: 'blad' };
    var s = sladyPacjenta(pid, st.visitId);
    if (s.wizytyDla !== st.visitId) return { stan: 'czeka' };
    if (s.wizytyBlad) return { stan: 'blad' };
    if (!s.wizyty) return { stan: 'czeka' };
    try { return { stan: 'ok', id: punktDodanyWWizycie(s.wizyty, pid, st.visitId, st.date, lista, wiekMies) }; }
    catch (e) { return { stan: 'blad' }; }
  }

  function wynikDlaBloku(pid, st) {
    var wynik = null;
    wyniki.forEach(function (x, k) {
      if (x.K.pid !== pid) return;
      if (st.visitId && k === kluczWizyty(pid, st.visitId) && x.K.mode === st.mode) wynik = x;
      else wyniki.delete(k);
    });
    // Poprawka zapisana bez odświeżenia widoku („Zapisano poprawkę. Otwórz wizytę ponownie…”), a pokazana jest już wersja
    // z nią (ta sama wizyta i zapis, rewizja łańcucha — np. Karta wczytana od nowa po powrocie z bazy pacjentów): wynik jak po
    // przeładowaniu, bez ponowienia; nowy komunikat — dociera raz.
    var p = wynik && wynik.ponow;
    if (p && p.snap.rev != null && !st.busy && st.mode === 'browse' && st.snapshotId === p.snap.snapshotId
      && st.revision === p.snap.rev && !przeladowania.has(pid)) {
      var kom = komunikatPoprawki(p.zmiany, true, p.blad);
      wynik = kom ? Object.assign(komunikatNowy(kom.tekst, null, false), { K: wynik.K, stan: kom.stan }) : null;
      if (wynik) wyniki.set(kluczWizyty(pid, st.visitId), wynik); else wyniki.delete(kluczWizyty(pid, st.visitId));
    }
    return wynik;
  }

  // F3: nowa treść bloku (nowy) w dotychczasowym korzeniu (stary) wokół dotychczasowej linii stanu (staryStatus) — korzeń
  // i linia stanu zostają tymi samymi elementami; atrybuty i tekst linii stanu z nowej (tekst tylko, gdy inny).
  function przepiszAtrybuty(z, na) {
    Array.from(na.attributes).forEach(function (a) { if (!z.hasAttribute(a.name)) na.removeAttribute(a.name); });
    Array.from(z.attributes).forEach(function (a) { if (na.getAttribute(a.name) !== a.value) na.setAttribute(a.name, a.value); });
  }
  function scalZachowujacStatus(stary, nowy, staryStatus, nowyStatus) {
    przepiszAtrybuty(nowy, stary);
    przepiszAtrybuty(nowyStatus, staryStatus);
    var taSamaTresc = staryStatus.childNodes.length === nowyStatus.childNodes.length
      && Array.from(staryStatus.childNodes).every(function (x, i) { return x.isEqualNode(nowyStatus.childNodes[i]); });
    if (!taSamaTresc) staryStatus.replaceChildren.apply(staryStatus, Array.from(nowyStatus.childNodes));
    var lista = Array.from(nowy.childNodes), i = lista.indexOf(nowyStatus);
    Array.from(stary.childNodes).forEach(function (x) { if (x !== staryStatus) stary.removeChild(x); });
    lista.slice(0, i).forEach(function (x) { stary.insertBefore(x, staryStatus); });
    lista.slice(i + 1).forEach(function (x) { stary.appendChild(x); });
    return !taSamaTresc;
  }
  function rysuj(c) {
    rysujBlok(c);
    try { dokonczSkok(c); } catch (e) { /* skok bez podświetlenia */ }
    try { dokonczWsteczny(c); } catch (e) { /* okno otworzy lekarz przyciskiem */ }
    dokonczPoWstawieniu(c);
  }
  // 5a (E5 8, E5 9): nowa Karta budowana przy wczytanym module rysuje blok (renderInto), zanim gospodarz wstawi gniazdo do
  // strony — oczekujący skok albo „Dodaj punkt wsteczny” kończy się wtedy w pierwszej klatce po wstawieniu, dopóki czeka
  // (SKOK_MS) i blok istnieje.
  function dokonczPoWstawieniu(c) {
    var pid = c.ctx.patientId;
    function czeka() { return !c.zniszczony && (skokCzeka(pid) || !!wstecznyPacjenta(pid)); }
    if (c.czekaNaWstawienie || c.slot.isConnected || !czeka()) return;
    c.czekaNaWstawienie = true;
    nastepnaKlatka(function krok() {
      if (!czeka()) { c.czekaNaWstawienie = false; return; }
      if (!c.slot.isConnected) { nastepnaKlatka(krok); return; }
      c.czekaNaWstawienie = false;
      try { dokonczSkok(c); } catch (e) { /* skok bez podświetlenia */ }
      try { dokonczWsteczny(c); } catch (e) { /* okno otworzy lekarz przyciskiem */ }
    });
  }
  function rysujBlok(c) {
    if (c.zniszczony || !c.ctx.isCurrent()) return;
    var ctx = c.ctx, pid = ctx.patientId, we = zbierz(c), stan = stanDzialan(we);
    // 5a (E5 9): oczekujący skok do punktu spoza listy — linia stanu TEKSTY.skokBrak (skok się kończy).
    var skok = we.gotowe ? skokPacjenta(pid) : null;
    if (skok && !skok.zuzyty && !obiekty(we.lista).some(function (p) { return String(p.id) === skok.id; })) {
      skoki.delete(pid); skok = null;
      var brak = komunikatNowy(TEKSTY.skokBrak, null, true);
      brak.stan = 'info';
      uwagi.set(pid, brak);
    }
    // O 4: linie w Notatkach tego pacjenta od nowa (lista bloku mogła się zmienić).
    if (linieNotatek.length) { try { odswiezLinieNotatek(pid); } catch (e) { /* linia zostaje bez zmian */ } }
    var aktywny = d.activeElement, mialFokus = maFokus() && !!(aktywny && c.slot.contains(aktywny));
    var akcjaFokusu = mialFokus && aktywny.dataset ? aktywny.dataset.treatmentAction || null : null;
    var kluczFokusu = akcjaFokusu && aktywny.dataset.ghPointKey != null ? aktywny.dataset.ghPointKey : null;
    var dymekFokusu = !!akcjaFokusu && zDymkiemNieaktywny(aktywny);
    var fokusNaStatusie = mialFokus && !akcjaFokusu;
    // Fokus poprzedniego bloku tego pacjenta (przebudowa Karty) albo przycisku, który był chwilowo nieaktywny.
    var pamiec = fokusDla(pid), zPamieci = false;
    if (pamiec && (fokusNaStatusie || !mialFokus && nigdzie())) {
      akcjaFokusu = pamiec.akcja; kluczFokusu = pamiec.akcja ? pamiec.klucz : null; fokusNaStatusie = !pamiec.akcja; zPamieci = !mialFokus;
      dymekFokusu = !!pamiec.akcja && !!pamiec.dymek;
    }
    // V: blok czeka na wizyty pacjenta (punkt „ta wizyta”) — rysuje się raz po ich wczytaniu (czytajSlady).
    c.czekaTaWizyta = !!(we.taWizyta && we.taWizyta.stan === 'czeka');
    var root = el('div', 'vpt-ghp'), n = c.id, whyId = 'vptGhpWhy-' + n, tableId = 'vptGhpList-' + n, titleId = 'vptGhpTitle-' + n;
    var dupId = 'vptGhpDup-' + n, wsteczny = null, kontynuacja = null;
    var roboczy = we.zrodlo === 'wizyta' && !we.niespojna;
    root.dataset.ghPoints = stan.rodzaj === 'start' ? (roboczy ? 'nieleczony' : 'nieleczony-odczyt') : (roboczy ? 'wizyta' : 'odczyt');
    root.dataset.ghPointsState = String(stan.wiersz);
    var glowny, uniewaznione = uniewaznioneBloku(pid, we);
    if (stan.rodzaj === 'start') {
      var zKontynuacja = DECYZJE.pierwszyPunktKontynuacja;
      var poczatek = el('div', 'vpt-ghp-start'), opisStartu = el('p', '', zKontynuacja ? TEKSTY.startOpisZKontynuacja : TEKSTY.startOpis);
      opisStartu.tabIndex = -1; opisStartu.dataset.ghPointsFocus = '';
      poczatek.appendChild(opisStartu);
      glowny = przycisk('vpt-button vpt-primary', TEKSTY.wlacz, 'gh-start');
      poczatek.appendChild(!stan.aktywny && stan.powod ? zDymkiem(c, glowny, stan.powod, whyId, 'glowny') : glowny);
      if (zKontynuacja) {
        // L 1–2: drugorzędny przycisk obok „Włącz leczenie…”, ten sam stan i powód (osobny dymek).
        poczatek.dataset.ghStartButtons = '2';
        kontynuacja = przycisk('vpt-button', TEKSTY.kontynuuj, 'gh-start-continue');
        kontynuacja.setAttribute('aria-haspopup', 'dialog');
        poczatek.appendChild(!stan.aktywny && stan.powod ? zDymkiem(c, kontynuacja, stan.powod, whyId + '-kontynuacja', 'kontynuacja') : kontynuacja);
        if (kontynuacja.getAttribute('aria-disabled') !== 'true') kontynuacja.disabled = !stan.aktywny;
        if (stan.oczekiwanie) kontynuacja.setAttribute('aria-busy', 'true');
        kontynuacja.addEventListener('click', function () { otworzZBloku(c, 'start', kontynuacja, 'continue'); }, { signal: c.abort.signal });
      }
      root.appendChild(poczatek);
      // Wszystkie punkty unieważnione: wiersze przekreślone pod „Włącz leczenie…” (ślad zostaje widoczny).
      if (uniewaznione.length) {
        var tytulUw = el('h5', 'vpt-ghp-title vpt-ghp-sr', TEKSTY.tytul);
        tytulUw.id = titleId;
        root.append(tytulUw, tabela(c, [], true, null, tableId, titleId, null, uniewaznione));
      }
    } else {
      // W zakładce „Punkty leczenia” (decyzja 2026-12-09, Z6 p. 5) tytuł tylko dla czytnika, a fokusem zapasowym jest
      // widoczna linia „N punktów leczenia · najnowsze na górze”.
      var wZakladce = !!ctx.zakladka;
      var head = el('div', 'vpt-ghp-head'), h = el('h5', wZakladce ? 'vpt-ghp-title vpt-ghp-sr' : 'vpt-ghp-title', TEKSTY.tytul);
      h.id = titleId;
      var lista = we.gotowe ? porzadek(we.lista) : obiekty(we.lista), ile = lista.length, wszystkie = pokazWszystkie.get(pid) === true;
      // 5a (E5 9): punkt skoku poza trzema pierwszymi wierszami — lista rozwinięta.
      if (skok && !skok.zuzyty && !wszystkie && lista.findIndex(function (p) { return String(p.id) === skok.id; }) >= 3) {
        pokazWszystkie.set(pid, true); wszystkie = true;
      }
      var meta = el('p', 'vpt-meta vpt-ghp-meta');
      (wZakladce ? meta : h).tabIndex = -1; (wZakladce ? meta : h).dataset.ghPointsFocus = '';
      meta.appendChild(el('span', 'vpt-ghp-long', (wZakladce ? punktyLeczenia(ile) : ile)
        + (uniewaznione.length ? ' · ' + TEKSTY.liczbaUniewaznionych(uniewaznione.length) : '')
        + ' · ' + TEKSTY.najnowsze + (ile > 3 ? ' · ' : '')));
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
      // Rata 3 (R1, R5, R7): „Dodaj punkt wsteczny” (drugorzędny, krótko „Punkt wsteczny”) PRZED „Dodaj punkt z tej wizyty”.
      // Stan liczy się od nowa w chwili kliknięcia (otworzZmiane); pacjent bez punktów (R6) — bez przycisku.
      if (stan.zmiany.widoczne) {
        // Krok 3: stan „Dodaj punkt wsteczny” — stan.wsteczny (stan zmian i blokada przy jedynym Włączeniu); powód w dymku.
        wsteczny = przycisk('vpt-button', TEKSTY.dodajWsteczny, 'gh-add-retro', TEKSTY.dodajWstecznyKrotko);
        wsteczny.setAttribute('aria-haspopup', 'dialog');
        wsteczny.disabled = !stan.wsteczny.aktywne;
        if (stan.zmiany.oczekiwanie) wsteczny.setAttribute('aria-busy', 'true');
        wsteczny.addEventListener('click', function () { otworzZmiane(c, 'wsteczny', wsteczny, null); }, { signal: c.abort.signal });
        akcje.appendChild(!stan.wsteczny.aktywne && stan.wsteczny.powod
          ? zDymkiem(c, wsteczny, stan.wsteczny.powod, whyId + '-wsteczny', 'wsteczny') : wsteczny);
      }
      glowny = przycisk('vpt-button vpt-primary', TEKSTY.dodaj, 'gh-add-visit', TEKSTY.dodajKrotko);
      // R-01: bez otwartej wizyty przycisk nie trafia do bloku (pusty kontener działań też nie).
      if (!stan.bezPrzycisku) akcje.appendChild(!stan.aktywny && stan.powod ? zDymkiem(c, glowny, stan.powod, whyId, 'glowny') : glowny);
      head.append(h, meta);
      if (akcje.childNodes.length) head.appendChild(akcje);
      root.appendChild(head);
    }
    glowny.setAttribute('aria-haspopup', 'dialog');
    if (glowny.getAttribute('aria-disabled') !== 'true') glowny.disabled = !stan.aktywny;
    if (stan.oczekiwanie) glowny.setAttribute('aria-busy', 'true');
    glowny.addEventListener('click', function () { otworzZBloku(c, stan.rodzaj === 'start' ? 'start' : 'lista', glowny); }, { signal: c.abort.signal });

    // Status: zapis w toku, wynik zapisu wizyty albo informacja o zamkniętym formularzu (rola niżej).
    var status = el('p', 'vpt-ghp-status');
    status.tabIndex = -1; status.dataset.ghPointsStatus = '';
    var st = we.stanWizyty, wynik = stan.zapisywanie ? null : wynikDlaBloku(pid, st), komunikat = null;
    // Przeładowanie widoku po poprawce w „Tylko odczyt” (C1 p. 7): blok aria-busy i status „Odświeżam widok wizyty…”.
    var przeladowanie = przeladowania.get(pid) || null;
    if (stan.zapisywanie) { var aktor = aktorzy.get(kluczWizyty(pid, st.visitId)); komunikat = aktor ? aktor.komunikat : null; }
    else if (przeladowanie) komunikat = przeladowanie.komunikat;
    else komunikat = wynik || uwagi.get(pid) || null;
    if (przeladowanie) root.setAttribute('aria-busy', 'true');
    // Błąd: wynik zapisu wizyty albo uwaga pacjenta z błędem (lista zapisanej wizyty inna niż lista Karty).
    var tekstStatusu = komunikat ? komunikat.tekst : '', blad = !stan.zapisywanie && !!komunikat && komunikat.stan === 'blad';
    if (blad) status.classList.add('is-error');
    else if (!stan.zapisywanie && komunikat && komunikat.stan === 'info') status.classList.add('is-info');
    if (stan.rodzaj === 'lista' || tekstStatusu) root.appendChild(status);
    // Poprawka zapisana, widok nieprzeładowany (C1 p. 6): ponowienie wyłącznie po kliknięciu, ze świeżym sprawdzeniem.
    var ponow = null;
    if (komunikat && komunikat === wynik && wynik.ponow) {
      ponow = el('p', 'vpt-ghp-retry');
      var ponowPrzycisk = przycisk('vpt-ghp-link', TEKSTY.odswiezWidok, 'gh-reload');
      ponowPrzycisk.addEventListener('click', function () { ponowPrzeladowanie(c); }, { signal: c.abort.signal });
      ponow.appendChild(ponowPrzycisk);
    }

    // Powody nieaktywnych przycisków — w dymkach przy przyciskach (decyzja właściciela 2026-12-08), bez notki w bloku.
    // „Edytuj” nieaktywne z powodem zmian — dymek przy każdym „Edytuj” (tabela).
    if (ponow) { if (status.parentNode === root) status.after(ponow); else root.appendChild(ponow); }
    // Lista z samymi uszkodzonymi wpisami (pacjent „bez punktów”): ostrzeżenie i „Usuń uszkodzony wpis” pod przyciskami (M 1).
    if (stan.rodzaj === 'start' && stan.uszkodzone) blokNaprawy(c, root, stan, we, dupId, whyId);
    if (stan.rodzaj === 'lista') {
      // M 1–5: uszkodzone wpisy albo powtórzony identyfikator — ostrzeżenie (z informacją, gdzie naprawić) i przycisk naprawy.
      if (stan.uszkodzone) blokNaprawy(c, root, stan, we, dupId, whyId);
      var pm = roboczy && we.pomiarWidoku && we.pomiarWidoku.kompletny ? we.pomiarWidoku : null;
      // V (decyzje 2026-12-10): odznaka i ostrzeżenie Q8 tylko przy punkcie dodanym w tej wizycie (we.taWizyta);
      // powiązanie nieznane (odczyt wizyt w toku, błąd) — bez odznaki i bez ostrzeżenia.
      var idTej = pm && we.taWizyta && we.taWizyta.stan === 'ok' ? we.taWizyta.id : null;
      if (DECYZJE.ostrzezenieRoznegoPomiaru && roboczy && rozniSiePomiarem(we.lista, pm, idTej)) {
        var rozny = el('p', 'vpt-ghp-warn', TEKSTY.pomiarRozny);
        rozny.dataset.ghPointsMeasureDiffers = '';
        root.appendChild(rozny);
      }
      // P-WIEK-KOSTNY-ODCZYT: dwa różne wieki kostne jednego pomiaru — nad tabelą, z wartościami i tą, która się liczy; dopisek
      // także przy punkcie (tabela). To tylko odczyt: niczego nie zmienia i nie zatrzymuje zapisu.
      var wieki = wiekiListy(we, pid);
      if (wieki) w.VildaGhPunkty.wiekKostny.rozbieznosci(wieki).forEach(function (k) {
        var roznyWiek = el('p', 'vpt-ghp-warn', w.VildaGhPunkty.wiekKostny.opis(k));
        roznyWiek.dataset.ghPointsBoneAgeDiffers = '';
        root.appendChild(roznyWiek);
      });
      // Stan „+” (projekt raty 3, sekcja 3): powtórzony identyfikator na liście — ostrzeżenie nad tabelą (M 4: z wiekiem
      // punktów; poza otwartą wizytą — gdzie naprawić), „Napraw identyfikatory” pod nim, „Edytuj” nieaktywne (przy aktywnych
      // zmianach opisane tym ostrzeżeniem), wsteczny aktywny; wiersze tych punktów z dopiskiem „ten sam identyfikator”.
      // Stany oczekiwania (wiersze 7, 5b, 9 „niegotowy” — C5): każde „Edytuj” nieaktywne z aria-busy, jak przycisk wsteczny.
      var edycja = { widoczne: stan.zmiany.widoczne, aktywne: stan.edycjaWierszy.aktywne, opisId: null, powod: null,
        oczekiwanie: !!stan.zmiany.oczekiwanie, tipId: whyId + '-edytuj' };
      var powtorzone = stan.naprawa.rodzaj === 'identyfikatory' ? punktyPowtorzone(we.lista) : [];
      if (powtorzone.length) blokNaprawy(c, root, stan, we, dupId, whyId);
      if (stan.zmiany.aktywne && stan.powtorzoneId) edycja.opisId = dupId;
      else if (!edycja.aktywne && stan.edycjaWierszy.powod) edycja.powod = stan.edycjaWierszy.powod;
      // L 4 (2026-12-11): dopóki bieżący kurs nie ma Włączenia — przypomnienie, tylko przy „Dodaj punkt wsteczny”.
      if (DECYZJE.pierwszyPunktKontynuacja && we.gotowe && wsteczny && kursBezWlaczenia(we.lista)) {
        var bezW = el('p', 'vpt-ghp-note', TEKSTY.kursBezWlaczenia);
        bezW.dataset.ghPointsNoStart = '';
        root.appendChild(bezW);
      }
      // WK 4: punkty w jednym wieku — ostrzeżenie (z informacją, gdzie połączyć) i „Połącz punkty z {wiek}” pod nim.
      var tenSamWiek = blokLaczenia(c, root, stan, whyId);
      if (we.gotowe) root.appendChild(tabela(c, lista, wszystkie, idTej, tableId, titleId, edycja, uniewaznione, powtorzone, tenSamWiek, wieki));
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
    // Wynik poprawki po przeładowaniu widoku (C1 p. 5): przebudowa Karty zostawia fokus poza blokiem (albo na niewidocznym
    // przycisku) i przewinięcie na górze strony — wynik dociera fokusem na statusie bloku, a blok wraca do widoku. Tylko gdy
    // użytkownik od zamknięcia okna niczego nie zrobił i fokus jest w tym dokumencie.
    var przywroc = !!(komunikat && komunikat.przywroc && !dzialalPo(komunikat.od) && teraz - komunikat.utworzono < PRZYWROCENIE_MS);
    if (nowy && przywroc && !mialFokus && maFokus()) { fokusNaStatusie = true; akcjaFokusu = null; kluczFokusu = null; zPamieci = false; }
    var celAkcji = przyciskAkcji(root, akcjaFokusu, kluczFokusu);
    var zapasowy = fokusNaStatusie || !!akcjaFokusu && !celDostepny(celAkcji, dymekFokusu);
    // Nowy komunikat dociera ALBO fokusem (status wstawiony od razu z tekstem, gdy fokus i tak idzie na status), ALBO —
    // gdy fokus zostaje gdzie indziej — wpisem do regionu w następnej klatce. Nigdy oba i nigdy drugi raz. Rola alert
    // (błąd zapisu wizyty) tylko przy wpisie do regionu: wstawiony alert z treścią i fokus na nim czytnik czyta osobno.
    var fokusemNaStatus = nowy && zapasowy;
    // Ramka pod inną powierzchnią powłoki — status z tekstem bez ogłaszania i bez roli alert (podPowierzchnia; po powrocie ramki
    // na wierzch czekajNaWidok rysuje blok od nowa i ogłasza komunikat).
    var cichy = !!tekstStatusu && podPowierzchnia();
    status.setAttribute('role', blad && nowy && !fokusemNaStatus && !cichy ? 'alert' : 'status');
    if (cichy) status.setAttribute('aria-live', 'off');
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
    // F3 (decyzje właściciela 2026-12-10, makieta F1–F3): fokus na linii stanu przy zmianie treści bloku zostaje — linia stanu
    // jest tym samym elementem (nowa treść bloku wokół niej, jej nowy tekst ogłasza region), fokus się nie rusza i komunikat
    // nie jest urywany ani czytany drugi raz.
    var trzymaj = !bezZmian && mialFokus && !zPamieci && !!c.status && aktywny === c.status && !!c.root && c.status.parentNode === c.root
      && c.slot.firstElementChild === c.root && status.parentNode === root;
    if (trzymaj) {
      rozlaczWidok(c);
      var wpisany = scalZachowujacStatus(c.root, root, c.status, status);
      root = c.root;
      // Nowy tekst w linii stanu z fokusem ogłasza jej region (rola status) — to jest dostarczenie komunikatu: także odroczony
      // nie wraca później drugi raz (np. gdy lekarz przeniesie fokus, zanim minie spokój). Region wyciszony albo niesłyszalny
      // (ramka pod inną powierzchnią, okno modalne, okno w tle) — dostarczenie zwykłą drogą.
      if (wpisany && tekstStatusu && !komunikat.dostarczono && !cichy && slyszalny(c.status)) {
        dostarczony(komunikat); odroczony = false; nowy = false; fokusemNaStatus = false;
        if (komunikat.K && mozePrzewinac(komunikat)) widoczny(c.status);
      }
    } else if (!bezZmian) {
      rozlaczWidok(c);
      // Zmiana treści z fokusem w bloku tuż po dostarczeniu komunikatu przenosi fokus — komunikat dotrze jeszcze raz.
      if (mialFokus && komunikat === c.komunikat && urwany(komunikat)) odroczony = true;
      c.slot.replaceChildren(root); c.root = root; c.status = status;
      if (mialFokus) przebudowano(pid);
    } else if (akcjaFokusu) celAkcji = przyciskAkcji(c.root, akcjaFokusu, kluczFokusu);
    var S = c.status;
    c.komunikat = komunikat; c.odroczony = odroczony;
    // Blok z wynikiem poprawki w widoku — po każdej przebudowie w tym czasie (w następnej klatce: fokus i układ już ustalone).
    if (przywroc) nastepnaKlatka(function () { if (!c.zniszczony && c.status === S && !dzialalPo(komunikat.od)) przywrocWidok(c); });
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
      if (zPamieci) fokusuj(); else if (akcjaFokusu && zapasowy) zapamietajFokus(pid, akcjaFokusu, kluczFokusu, dymekFokusu);
      return;
    }

    function fokusuj() {
      if (celDostepny(celAkcji, dymekFokusu)) {
        celAkcji.focus({ preventScroll: true });
        if (d.activeElement === celAkcji && pamiecFokusu && pamiecFokusu.pid === pid) pamiecFokusu = null;
      } else if (zapasowy) {
        fokusZapasowy(c);
        if (akcjaFokusu) zapamietajFokus(pid, akcjaFokusu, kluczFokusu, dymekFokusu);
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
    // F3: fokus został na tej samej linii stanu — nowy komunikat dociera jej tekstem (region), bez ruchu fokusu.
    if (trzymaj) { if (fokusemNaStatus) fokusuj(); poFokusie(); return; }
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
    else {
      // Gospodarz wstawia sekcję do dokumentu później niż w następnej klatce (np. Karta przebudowywana przy przeładowaniu
      // wizyty): nowy komunikat dociera przez region, gdy status dostanie rozmiar (czekajNaWidok), a nie przepada.
      Promise.resolve().then(function () {
        if (poWstawieniu() || c.zniszczony || c.root !== root) return;
        nastepnaKlatka(function () {
          if (poWstawieniu() || c.zniszczony || c.root !== root || !nowy || komunikat.dostarczono || c.status !== S) return;
          czekajNaWidok(c, S, komunikat, blad);
        });
      });
    }
  }

  // Klucz przycisku „Edytuj” (data-gh-point-key): String(id) i numer wystąpienia tego id na liście w porządku listy —
  // stały przy zmianie kolejności (edycja wieku), jednoznaczny także przy powtórzonym id. Punkt do edycji szuka się po kluczu
  // w ŚWIEŻEJ liście w chwili kliknięcia (punktKlucza), nigdy z domknięcia przycisku (przy równym DOM rysuj zostawia stare
  // przyciski i ich domknięcia).
  // Ostrzeżenie naprawy listy i przycisk pod nim (decyzje M 1–5, M 8): uszkodzone wpisy albo powtórzony identyfikator.
  // Przycisk tylko w otwartej wizycie w Gabinecie (stan.naprawa.widoczna); nieaktywny — z powodem w dymku albo z aria-busy.
  // Wynik — element ostrzeżenia (id dupId przy powtórzonym identyfikatorze: opis nieaktywnych „Edytuj”) albo null.
  function blokNaprawy(c, root, stan, we, dupId, whyId) {
    var nap = stan.naprawa, rodzaj = nap && nap.rodzaj;
    if (!rodzaj) return null;
    var A = zal().A, uszk = rodzaj === 'uszkodzone';
    var ostrz = el('p', 'vpt-ghp-warn', uszk ? ostrzezenieUszkodzonych(stan.uszkodzone, nap.widoczna) : tekstPowtorzonych(we.lista, nap.widoczna));
    if (uszk) ostrz.dataset.ghPointsDamaged = '';
    else { ostrz.id = dupId; ostrz.dataset.ghPointsDuplicateId = ''; }
    root.appendChild(ostrz);
    if (!nap.widoczna) return ostrz;
    var akcja = uszk ? 'gh-fix-damaged' : 'gh-fix-ids';
    var b = przycisk('vpt-button', uszk ? A.komunikatyUszkodzonych(stan.uszkodzone).przycisk : TEKSTY.naprawIdentyfikatory, akcja);
    var box = el('div', 'vpt-ghp-fix');
    if (!nap.aktywna && nap.powod) box.appendChild(zDymkiem(c, b, nap.powod, whyId + '-naprawa', 'naprawa'));
    else { b.disabled = !nap.aktywna; box.appendChild(b); }
    if (nap.oczekiwanie) b.setAttribute('aria-busy', 'true');
    b.addEventListener('click', function () { naprawListe(c, rodzaj); }, { signal: c.abort.signal });
    root.appendChild(box);
    return ostrz;
  }

  // WK 4: dla każdej grupy punktów w jednym wieku ostrzeżenie nad tabelą i — w otwartej wizycie w Gabinecie, gdy grupę da się
  // połączyć — „Połącz punkty z {wiek}” (nieaktywny z powodem jak przycisk naprawy). Wynik: punkty grup (dopisek w wierszach).
  function blokLaczenia(c, root, stan, whyId) {
    var lacz = stan.laczenie, punkty = [];
    if (!lacz || !lacz.grupy.length) return punkty;
    lacz.grupy.forEach(function (g) {
      punkty = punkty.concat(g.punkty);
      var ostrz = el('p', 'vpt-ghp-warn', tekstGrupy(g, lacz.widoczna));
      ostrz.dataset.ghPointsSameAge = String(g.wiekMies);
      root.appendChild(ostrz);
      if (!lacz.widoczna || rodzajLaczenia(g.punkty) === null) return;
      var b = przycisk('vpt-button', TEKSTY.polaczPrzycisk(wiekTekstM(g.wiekMies)), 'gh-merge');
      b.dataset.ghPointKey = String(g.wiekMies);
      b.setAttribute('aria-haspopup', 'dialog');
      var box = el('div', 'vpt-ghp-fix');
      if (!lacz.aktywna && lacz.powod) box.appendChild(zDymkiem(c, b, lacz.powod, whyId + '-laczenie-' + g.wiekMies, 'laczenie'));
      else { b.disabled = !lacz.aktywna; box.appendChild(b); }
      if (lacz.oczekiwanie) b.setAttribute('aria-busy', 'true');
      b.addEventListener('click', function () { otworzLaczenie(c, g.wiekMies, b); }, { signal: c.abort.signal });
      root.appendChild(box);
    });
    return punkty;
  }

  // Naprawa listy z bloku (M 1–7): stan liczy się od nowa w chwili kliknięcia; kanał „wizyta” jak okno punktu — świeża lista
  // robocza (VildaGhPunkty.wczytaj), rejestr własnych zmian PRZED zapisem listy, VildaGhPunkty.zapisz (nieudany — rejestr
  // i lista dokumentu cofnięte, błąd w statusie), mostek do karty zaawansowanej, wskaźnik zapisu formularza i aktor zapisu
  // wizyty z linią po naprawie (komunikatPoZmianie). Bez paska potwierdzenia (M 2), bez notatki (M 7), bez kopii pomiaru
  // (dane punktów się nie zmieniają). Fokus: przycisk znika z przebudową bloku — fokus zapasowy, linia stanu (M 2).
  function naprawListe(c, rodzaj) {
    if (c.zniszczony || !c.ctx.isCurrent()) return;
    var we = zbierz(c), stan = stanDzialan(we), nap = stan.naprawa;
    if (!nap.aktywna || nap.rodzaj !== rodzaj || okno) { rysuj(c); return; }
    var vault = w.VildaVault, user, token;
    try { user = vault.getCurrentUser(); token = vault.captureSyncOperationSession(); } catch (e) { return; }
    var st = we.stanWizyty, b = we.wiazanie, pid = c.ctx.patientId;
    if (!user || st.busy || !b || b.blocked || !b.visitContext || st.visitId !== b.visitContext.visitId) { rysuj(c); return; }
    var K = { pid: pid, kanal: 'wizyta', visitId: b.visitContext.visitId, mode: st.mode, revision: st.revision,
      snapshotId: st.snapshotId, userId: user.userId, token: token, vault: vault, dataISO: dzien(b.visitContext.clinicalDateISO) };
    var z = zal(), L = z.A.wczytaj();
    var r = rodzaj === 'uszkodzone' ? naprawUszkodzone(L) : naprawIdentyfikatory(L);
    if (!r.ok) { rysuj(c); return; }
    var tekst = tekstNaprawy(rodzaj, r);
    wyniki.delete(kluczWizyty(pid, K.visitId)); uwagi.delete(pid);
    var poprzedni = zapamietajWlasne(K, r.lista, []);
    var wynik = z.A.zapisz(r.lista);
    if (!wynik.modul) {
      cofniecieWlasnych(poprzedni);
      try { w.ghTherapyPoints = L; } catch (e) { /* okno tylko do odczytu */ }
      uwagi.set(pid, Object.assign(komunikatNowy(z.Z.TEKSTY.bladZapisu, Date.now(), true), { stan: 'blad' }));
      rysuj(c);
      return;
    }
    var zwloka = z.Z.importDoKarty();
    try {
      var S = w.VildaSaveStatusIndicator;
      if (S && typeof S.notifyExternalChange === 'function') S.notifyExternalChange('gh-point-saved');
    } catch (e) { /* wskaźnik sam przeliczy stan */ }
    zarejestruj(K, [{ rodzaj: 'naprawiono', punkt: {}, tekst: tekst }], r.lista,
      Date.now() + (zwloka == null ? 0 : zwloka) + ZAPAS_MOSTKA_MS);
    zaplanujRysowanie();
  }

  function kluczePunktow(lista) {
    var ile = Object.create(null);
    return lista.map(function (p) {
      var id = String(p.id), n = ile['#' + id] || 0;
      ile['#' + id] = n + 1;
      return n + ':' + id;
    });
  }
  function punktKlucza(lista, klucz) {
    var L = porzadek(lista), k = kluczePunktow(L), i = k.indexOf(String(klucz));
    return i >= 0 ? L[i] : null;
  }

  // Tę samą kolejność co nagłówek mają punkty aktywne i kopie z notatek o unieważnieniu.
  function komorkiPunktu(r, kolumny, wl) {
    var dane = { wiek: wl.wiek, preparat: wl.preparat, dawka: bezLamania(wl.dawka),
      nakg: bezLamania(wl.naKg), pomiar: bezLamania(wl.pomiar), rodzaj: wl.rodzaj };
    var komorki = {};
    kolumny.forEach(function (k) {
      var nazwa = k[0], td = el('td', 'vpt-ghp-c-' + nazwa, dane[nazwa]);
      td.setAttribute('role', 'cell');
      r.appendChild(td);
      komorki[nazwa] = td;
    });
    return komorki;
  }

  // Wieki kostne pomiarów punktów listy (VildaGhPunkty.wiekKostny): lista robocza — z otwartego formularza, więc ostrzeżenie
  // znika po poprawce; wersja pokazana — z zapisu, tym samym odczytem co kafel karty GH (VildaKartaGh). Null — tryb Free
  // albo bez modułu: lista jak dotąd, z wartościami zapisanymi w punktach.
  function wiekiListy(we, pid) {
    var A = w.VildaGhPunkty, K = w.VildaKartaGh;
    try {
      if (we.zrodlo === 'wizyta') return A.wiekKostny.listy(we.lista);
      return K && typeof K.wiekiKostne === 'function' ? K.wiekiKostne(pid) : null;
    } catch (e) { return null; }
  }

  // idTej — String(id) punktu „ta wizyta” (punktDodanyWWizycie; V, decyzje 2026-12-10) albo null: bez odznaki.
  // powtorzone — punkty o powtórzonym identyfikatorze (M 4): dopisek „ten sam identyfikator” pod wiekiem.
  // tenSamWiek — punkty w jednym wieku z innym punktem (WK 4): dopisek „ten sam wiek” pod wiekiem.
  // wieki — wiekiListy: wiek kostny pomiaru punktu i rozbieżność (P-WIEK-KOSTNY-ODCZYT) albo null.
  function tabela(c, lista, wszystkie, idTej, tableId, titleId, edycja, uniewaznione, powtorzone, tenSamWiek, wieki) {
    var t = el('table', 'vpt-ghp-table');
    t.id = tableId; t.setAttribute('aria-labelledby', titleId); t.setAttribute('role', 'table');
    var th = el('thead'), tr = el('tr');
    th.setAttribute('role', 'rowgroup'); tr.setAttribute('role', 'row');
    var kolumny = [['wiek', TEKSTY.kolumny.wiek], ['preparat', TEKSTY.preparat], ['dawka', TEKSTY.kolumny.dawka],
      ['nakg', null, TEKSTY.kolumny.naKg], ['pomiar', TEKSTY.kolumny.pomiar], ['rodzaj', TEKSTY.kolumny.rodzaj]];
    // Nagłówek działań tylko dla czytnika.
    var zAkcjami = !!(edycja && edycja.widoczne);
    if (zAkcjami) kolumny.push(['akcje', null, TEKSTY.kolumny.dzialania]);
    kolumny.forEach(function (k) {
      var x = el('th', 'vpt-ghp-c-' + k[0]);
      x.scope = 'col'; x.setAttribute('role', 'columnheader');
      if (k[1]) x.textContent = k[1]; else x.appendChild(el('span', 'vpt-ghp-sr', k[2]));
      tr.appendChild(x);
    });
    th.appendChild(tr); t.appendChild(th);
    var tb = el('tbody');
    tb.setAttribute('role', 'rowgroup');
    var klucze = kluczePunktow(lista), skokT = skokPacjenta(c.ctx.patientId);
    // Wiersze aktywne (porządek listy) i przekreślone (unieważnione — kopia punktu z notatki) według wieku: przekreślony przed
    // pierwszym aktywnym z młodszego miesiąca. Zwinięta lista: wszystkie wiersze, gdy aktywnych ≤ 3, inaczej do trzeciego
    // aktywnego (przekreślone pomiędzy — też).
    var wiersze = lista.map(function (p, i) { return { p: p, i: i }; });
    (Array.isArray(uniewaznione) ? uniewaznione : []).forEach(function (u) {
      var m = wiekM(u.punkt), k = wiersze.findIndex(function (x) { return m > 0 && !(wiekM(x.p) >= m); });
      wiersze.splice(k < 0 ? wiersze.length : k, 0, { u: u, p: u.punkt });
    });
    if (!wszystkie && lista.length > 3) {
      var aktywnych = 0;
      wiersze = wiersze.filter(function (x) { if (x.u) return aktywnych < 3; aktywnych += 1; return aktywnych <= 3; });
    }
    wiersze.forEach(function (x) {
      if (x.u) { wierszUniewaznienia(c, tb, x.u, kolumny); return; }
      var p = x.p, i = x.i;
      var wl = wierszListy(p), r = el('tr');
      r.setAttribute('role', 'row'); r.dataset.ghPointId = wl.id;
      // 5a (E5 9): wiersz punktu skoku — fokus programowy; podświetlenie przez PODSWIETLENIE_MS.
      if (skokT && skokT.id === String(wl.id)) {
        r.tabIndex = -1;
        if (!skokT.zuzyty || Date.now() < skokT.podswietlDo) r.classList.add('is-jump');
      }
      var komorki = komorkiPunktu(r, kolumny, wl), tw = komorki.wiek;
      if (idTej != null && wl.id === idTej) { r.classList.add('is-this-visit'); tw.appendChild(el('span', 'vpt-ghp-badge', TEKSTY.taWizyta)); }
      if (Array.isArray(powtorzone) && powtorzone.indexOf(p) >= 0) {
        r.dataset.ghPointDuplicate = '';
        tw.appendChild(el('span', 'vpt-ghp-dup', TEKSTY.tenSamId));
      }
      if (Array.isArray(tenSamWiek) && tenSamWiek.indexOf(p) >= 0) {
        r.dataset.ghPointSameAge = '';
        tw.appendChild(el('span', 'vpt-ghp-dup', TEKSTY.tenSamWiek));
      }
      // Wiek kostny pod pomiarem, na wąskim ekranie obok preparatu w trzeciej linii: własny punktu, a bez niego jego
      // pomiaru, ze źródłem. Różny w dwóch miejscach — także dopisek z drugą wartością.
      var wk = wieki && wieki.get(p), dopWieku = wl.wiekKostny || (wk && wk.lata != null
        ? TEKSTY.wiekKostnyPunktu(miara(wk.lata)) + (wk.skad ? ' (' + TEKSTY.zrodloWieku[wk.skad] + ')' : '') : '');
      var roznyWk = wk ? w.VildaGhPunkty.wiekKostny.dopisek(p, wk) : '';
      if (dopWieku) {
        komorki.pomiar.appendChild(el('span', 'vpt-ghp-dop' + (wl.wiekKostny ? '' : ' vpt-ghp-dop-long'), dopWieku));
        komorki.preparat.appendChild(el('span', 'vpt-ghp-c-dop', dopWieku));
      }
      if (roznyWk) {
        r.dataset.ghPointBoneAgeDiffers = '';
        komorki.pomiar.appendChild(el('span', 'vpt-ghp-dop vpt-ghp-dop-long vpt-ghp-dop-warn', roznyWk));
        komorki.preparat.appendChild(el('span', 'vpt-ghp-c-dop vpt-ghp-dop-warn', roznyWk));
      }
      if (zAkcjami) {
        // „Edytuj” (R1:92 — przycisk tekstowy; do 800 px bloku i na telefonie — link na końcu drugiej linii, R7:53). Nazwa
        // dostępna zaczyna się od widocznego tekstu (T21; WCAG 2.5.3), aria-haspopup jak pozostałe przyciski okien.
        var b = el('button', 'vpt-ghp-edit', TEKSTY.edytuj), klucz = klucze[i];
        b.type = 'button'; b.dataset.treatmentAction = 'gh-edit'; b.dataset.ghPointKey = klucz;
        b.setAttribute('aria-label', TEKSTY.edytujPunkt(nazwaRodzaju(p), wl.wiek));
        b.setAttribute('aria-haspopup', 'dialog');
        b.disabled = !edycja.aktywne;
        if (!edycja.aktywne && edycja.opisId) b.setAttribute('aria-describedby', edycja.opisId);
        if (!edycja.aktywne && edycja.oczekiwanie) b.setAttribute('aria-busy', 'true');
        b.addEventListener('click', function () { otworzZmiane(c, 'edycja', b, klucz); }, { signal: c.abort.signal });
        // Powód nieaktywnego „Edytuj” — w dymku (decyzja właściciela 2026-12-08); powtórzony id — ostrzeżenie nad tabelą.
        komorki.akcje.appendChild(!edycja.aktywne && edycja.powod && !edycja.opisId
          ? zDymkiem(c, b, edycja.powod, edycja.tipId + '-' + i, 'edytuj:' + klucz) : b);
      }
      tb.appendChild(r);
    });
    t.appendChild(tb);
    return t;
  }
  // Wiersz przekreślony (U3/T2): kopia punktu z notatki, chip „Unieważniony” (w kolumnie działań; bez niej — przy rodzaju)
  // i druga linia: data unieważnienia, przyczyna, „zobacz w Notatkach” (Gabinet › Notatki). Bez „Edytuj” — unieważnienia
  // się nie cofa (decyzja B).
  function wierszUniewaznienia(c, tb, u, kolumny) {
    var wl = wierszListy(u.punkt), r = el('tr', 'is-invalidated'), chip = el('span', 'vpt-ghp-chip', TEKSTY.uniewazniony);
    r.setAttribute('role', 'row'); r.dataset.ghInvalidatedId = String(u.pointId);
    var komorki = komorkiPunktu(r, kolumny, wl);
    if (komorki.akcje) komorki.akcje.appendChild(chip);
    else komorki.rodzaj.append(' ', chip);
    var r2 = el('tr', 'vpt-ghp-uw2'), td = el('td', 'vpt-ghp-uw-line'), data = dataTekstu(u.dataISO);
    r2.setAttribute('role', 'row'); r2.dataset.ghInvalidatedLine = String(u.pointId);
    td.colSpan = kolumny.length; td.setAttribute('role', 'cell');
    var link = el('button', 'vpt-ghp-link', TEKSTY.zobaczWNotatkach);
    link.type = 'button'; link.dataset.treatmentAction = 'gh-notes';
    link.addEventListener('click', function () {
      if (!c.ctx.isCurrent()) return;
      try { if (w.VildaHomeGabinet && typeof w.VildaHomeGabinet.openOverview === 'function') w.VildaHomeGabinet.openOverview('notes'); }
      catch (e) { /* Notatki bez Gabinetu — wiersz zostaje */ }
    }, { signal: c.abort.signal });
    td.append(el('span', 'vpt-ghp-long', TEKSTY.liniaUniewaznienia(data)), el('span', 'vpt-ghp-short', data + ' · '),
      tekstPrzyczyny(u.przyczyna, u.opis), ' · ', link);
    r2.appendChild(td);
    tb.append(r, r2);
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
      zapamietajFokus(c.ctx.patientId, a.dataset ? a.dataset.treatmentAction || null : null, a.dataset ? a.dataset.ghPointKey : null,
        zDymkiemNieaktywny(a));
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

  // Najnowsza wizyta pacjenta (odswiezNajnowsza) i ślady unieważnień czytane ponownie przy najbliższym rysowaniu bloku:
  // nowy blok (renderInto) albo blok zachowany przy przebudowie Karty (odswiez).
  function czytajPonownie(pid) {
    var prefiks = String(pid) + '|';
    najnowsze.forEach(function (x, k) { if (k.indexOf(prefiks) === 0) x.stary = true; });
    oznaczSlady(pid);
  }

  function renderInto(slot, ctx) {
    if (!slot || !ctx || typeof ctx.points !== 'function' || typeof ctx.isCurrent !== 'function') return null;
    obserwujSejf();
    czytajPonownie(ctx.patientId);
    var c = { slot: slot, ctx: ctx, id: ++serial, zniszczony: false, abort: new w.AbortController(), root: null, status: null,
      komunikat: null, odroczony: false, ponowienie: 0, ponowienia: 0, dostarczenie: 0, widok: null, dymek: null, dymekZamkniety: null,
      czekaNaWstawienie: false };
    bloki.add(c);
    dymkiBloku(c);
    przebudowano(ctx.patientId);
    rysuj(c);
    return Object.freeze({
      destroy: function () { zniszcz(c); },
      // F (2026-12-10): blok zostaje przy renderze sekcji GH gospodarza — gospodarz prosi o ponowne narysowanie (bez zmian — bez
      // zmiany w dokumencie). Jak nowy blok: najnowsza wizyta i notatki unieważnień czytane od nowa (zmiana w innym miejscu —
      // 5d, unieważnienie z innej karty); bez przebudowy elementów nie ma czego urwać, więc bez okresu spokoju.
      odswiez: function () { if (c.zniszczony) return; czytajPonownie(c.ctx.patientId); rysuj(c); },
      isEditing: function () { return !!(okno && okno.c === c && !okno.zamkniete); },
      requestClose: function () { return !okno || okno.c !== c || prosbaZamkniecia(okno); }
    });
  }

  // ---------- okno ----------

  function otworzZBloku(c, tryb, opener, typPierwszego) {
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
      typ: pierwszy ? (typPierwszego === 'continue' && DECYZJE.pierwszyPunktKontynuacja ? 'continue' : 'start') : null, pierwszy: pierwszy, opener: opener || null, zamkniete: false, zapisywanie: false,
      dirty: false, abort: new w.AbortController(), id: ++serial, release: null, releaseBack: null, igf: false,
      komunikatSchematu: '', zwlokaOstrzezenia: 0 };
    if (!pierwszy) o.typ = rodzajeKroku1(L0, o.pm.wiekMies).domyslny;
    var dialog = el('dialog', 'vpt-ghp-dialog');
    dialog.id = 'vhomeGhPointDialog';
    dialog.setAttribute('aria-modal', 'true');
    o.dialog = dialog;
    dialog.vildaUnsaved = function () { return niezapisane(o); };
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
      o.releaseBack = wpisHistorii(o);
      if (w.VildaHomeWorkspace && typeof w.VildaHomeWorkspace.fitDialog === 'function') w.VildaHomeWorkspace.fitDialog(dialog);
      dialog.showModal();
    } catch (e) { zamknijOkno(o, { fokus: false }); return; }
    o.ctx.onEditingChange(true);
    fokusOkna(o);
  }

  // ---------- okno punktu wstecznego i edycji punktu (rata 3; makieta R9, R10, R11, R12) ----------

  // Kanały zapisu zmiany listy (projekt raty 3, sekcja 4) — jedyne miejsce wyboru: 'wizyta' — lista robocza otwartej wizyty
  // i aktor zapisu wizyty (zapiszKanalemWizyty); 'poprawka' — poprawka najnowszej wizyty w „Tylko odczyt” (stan 5a):
  // updateSnapshotPayload z expectedVisit, łańcuch rewizji, przeładowanie widoku po zamknięciu okna (zapiszKanalemPoprawki).
  var KANALY = { wizyta: zapiszKanalemWizyty, poprawka: zapiszKanalemPoprawki };
  var POLA_ZMIANY = ['lata', 'miesiace', 'wzrost', 'masa', 'wiekKostny', 'typ', 'program', 'preparat', 'podawana', 'igf1', 'dniIgf'];

  // Otwarcie okna z bloku: stan liczy się od nowa w chwili kliknięcia (zbierz, stanDzialan), punkt edycji — po kluczu
  // w świeżej liście (punktKlucza), nie z domknięcia przycisku. K: JEDEN pid przechwycony teraz — ten sam do wszystkich
  // sprawdzeń i zapisów okna. zWiersza (poprawka D, 5A13 4) — wiersz Startu, z którego otwarto punkt wsteczny (wierszZrodlowy).
  function otworzZmiane(c, tryb, opener, klucz, pomiar, zWiersza) {
    if (c.zniszczony || !c.ctx.isCurrent()) return;
    var we = zbierz(c), stan = stanDzialan(we);
    if (!stan.zmiany.aktywne || !stan.kanal || tryb === 'edycja' && !stan.edycjaWierszy.aktywne
      || tryb === 'wsteczny' && !stan.wsteczny.aktywne) { rysuj(c); return; }
    var punkt = null;
    if (tryb === 'edycja') {
      punkt = punktKlucza(we.lista, klucz);
      if (!punkt || punktyOId(we.lista, punkt.id).length !== 1) { rysuj(c); return; }
    }
    if (okno && !prosbaZamkniecia(okno)) return;
    var vault = w.VildaVault, user, token;
    try { user = vault.getCurrentUser(); token = vault.captureSyncOperationSession(); } catch (e) { return; }
    var st = we.stanWizyty, pid = c.ctx.patientId, K;
    if (!user || st.busy) { rysuj(c); return; }
    if (stan.kanal === 'wizyta') {
      var b = we.wiazanie;
      if (!b || b.blocked || !b.visitContext || st.visitId !== b.visitContext.visitId) { rysuj(c); return; }
      K = { pid: pid, kanal: 'wizyta', visitId: b.visitContext.visitId, mode: st.mode, revision: st.revision,
        snapshotId: st.snapshotId, userId: user.userId, token: token, vault: vault, dataISO: dzien(b.visitContext.clinicalDateISO) };
    } else {
      if (st.mode !== 'browse' || !st.snapshotId || !st.visitId) { rysuj(c); return; }
      K = { pid: pid, kanal: 'poprawka', visitId: st.visitId, mode: 'browse', revision: st.revision, snapshotId: st.snapshotId,
        userId: user.userId, token: token, vault: vault };
    }
    wyniki.delete(kluczWizyty(pid, K.visitId)); uwagi.delete(pid);
    var L0 = Array.isArray(we.lista) ? we.lista.slice() : [];
    var o = { c: c, ctx: c.ctx, K: K, tryb: tryb, krok: 0, L0: L0, lista: L0, punkt: punkt ? kopiaDanych(punkt) : null,
      punktId: punkt ? String(punkt.id) : null, odcisk: punkt ? odciskPunktu(punkt) : null, klucz: klucz,
      opener: opener || null, zamkniete: false, zapisywanie: false, dirty: false, abort: new w.AbortController(), id: ++serial,
      release: null, releaseBack: null, komunikatSchematu: '', zwlokaOstrzezenia: 0, zmiany: [], listaZapamietana: null,
      mostekDo: 0, potwierdzenie: false, historia: false, programZmieniony: false, rodzajZapisu: null,
      usuwanie: stan.usuwanie || { aktywne: false, powod: null },
      // Kanał „poprawka”: lista pokazana przy otwarciu (kopia; zapis tylko, gdy lista najnowszej wizyty w sejfie jest jej
      // równa — T16) i łańcuch poprawek z tego okna { rev (z pokwitowania sejfu), lista } — tylko w obiekcie okna (G5).
      // wToku — zapis w drodze do sejfu ({ rodzaj, ocena }); przerwany — okno zamknięte w trakcie zapisu (ustalPrzerwana).
      pokazana: K.kanal === 'poprawka' ? kopiaDanych(L0) : null, lancuch: null, wToku: null, przerwany: null,
      // „Wybierz z historii pomiarów”: wiersze tylko w obiekcie okna, dopóki lista jest rozwinięta (G7).
      historiaWiersze: null, historiaOdczyt: 0,
      // Decyzje 10 A i 12 A: zapisane wizyty pacjenta okna (wczytajDaneOkna — przy otwarciu okna; tylko w obiekcie okna)
      // i rozstrzygnięcie paska potwierdzenia (z punktem zniknie też kopia jego pomiaru).
      dane: null, daneOdczyt: 0, czekaNaDane: false, kopiaZnika: false,
      // Krok 3 (R-02): punkt z wcześniejszej wizyty (true — „Unieważnij punkt”, false — „Usuń punkt”, null — jeszcze nieznane:
      // rozstrzyga odczyt danych okna), rodzaj paska potwierdzenia ('usuniecie' | 'uniewaznienie') i wybór przyczyny.
      wczesniejszy: false, pasekRodzaj: null, przyczynaWybor: { przyczyna: null, opis: '' },
      // Poprawka D (decyzje właściciela 5A13 4–8): wiersz ręczny Startu, z którego „Dodaj punkt GH w Karcie pacjenta” otworzył
      // to okno — tylko punkt wsteczny w kanale „wizyta” i ta sama wizyta co przy kliknięciu, z odciskiem pomiaru okna
      // z otwarcia (znacznikOkna). Zużyty (null) przy pierwszym zapisanym punkcie okna, także gdy wiersz został
      // (zapiszKanalemWizyty; po przeglądzie — decyzja 5A13 5: kolejny punkt po „Zapisz i dodaj kolejny” lekarz wpisuje sam).
      zWiersza: znacznikOkna(tryb, K, zWiersza, pomiar) };
    if (tryb === 'edycja' && K.kanal === 'wizyta' && DECYZJE.uniewaznianieWczesniejszych) {
      var sl = slady.get(pid);
      o.wczesniejszy = sl && sl.stan === 'ok' && sl.wizyty ? wczesniejszePunkty(sl.wizyty, pid, K.visitId, L0).indexOf(o.punktId) >= 0 : null;
    }
    // Poprawka B (5A13 1): z pomiarem ze Startu rodzaj domyślny według wieku tego pomiaru (bez pomiaru — jak dotąd).
    o.wartosci = tryb === 'edycja' ? wartosciEdycji(punkt, L0) : wartosciWstecznego(L0, tryb === 'wsteczny' ? pomiar : null);
    // 5a (E5 8): pomiar wiersza Startu w polach okna punktu wstecznego.
    if (tryb === 'wsteczny' && pomiar) Object.assign(o.wartosci, pomiar);
    o.igf = !!o.wartosci.igf;
    var dialog = el('dialog', 'vpt-ghp-dialog');
    dialog.id = 'vhomeGhPointDialog';
    dialog.setAttribute('aria-modal', 'true');
    o.dialog = dialog;
    dialog.vildaUnsaved = function () { return niezapisane(o); };
    zbudujOknoZmiany(o);
    var sygnal = { signal: o.abort.signal };
    dialog.addEventListener('cancel', function (event) { event.preventDefault(); prosbaZamkniecia(o); }, sygnal);
    dialog.addEventListener('keydown', function (event) { klawiszOkna(o, event); }, sygnal);
    dialog.addEventListener('click', function (event) { klikOkna(o, event); }, sygnal);
    dialog.addEventListener('close', function () { if (!o.zamkniete) zamknijOkno(o, { fokus: false }); }, sygnal);
    w.addEventListener('beforeunload', function (event) {
      if (o.zamkniete || !o.dirty) return;
      event.preventDefault(); event.returnValue = '';
    }, sygnal);
    // Telefon (≤ 600 px) ma inny porządek pól LECZENIE (R12: Program | Dawka, potem Preparat) i krótsze etykiety: przy zmianie
    // szerokości okno buduje się od nowa z zachowaniem wpisanych wartości (kolejność DOM = kolejność wizualna, RW-16).
    try {
      var mq = w.matchMedia ? w.matchMedia(TELEFON) : null;
      if (mq && typeof mq.addEventListener === 'function') mq.addEventListener('change', function () { przebudujOkno(o); }, sygnal);
    } catch (e) { /* bez matchMedia — układ z chwili otwarcia */ }
    d.body.appendChild(dialog);
    okno = o;
    try {
      var release = o.ctx.onDialog(dialog, { kind: 'gh-points', isOpen: function () { return !o.zamkniete && dialog.open; },
        requestClose: function () { return prosbaZamkniecia(o); }, dispose: function () { if (!o.zamkniete) zamknijOkno(o, { fokus: false }); } });
      if (typeof release === 'function') o.release = release;
      o.releaseBack = wpisHistorii(o);
      if (w.VildaHomeWorkspace && typeof w.VildaHomeWorkspace.fitDialog === 'function') w.VildaHomeWorkspace.fitDialog(dialog);
      dialog.showModal();
    } catch (e) { zamknijOkno(o, { fokus: false }); return; }
    o.ctx.onEditingChange(true);
    wczytajDaneOkna(o);
    fokusOkna(o);
  }

  // ---------- WK 4: okno „Połącz punkty leczenia” ----------
  // Ten sam cykl okna co „Edytuj” (okno modalne, wpis historii, onDialog, Escape, fokus, zapis wizyty po zamknięciu — aktor
  // z linią stanu), tryb 'laczenie', kanał „wizyta”. Wybór punktu wymagany, bez domyślnego (WK 4 p. 3). Zapis: najpierw
  // notatki unieważnienia (przyczyna „Punkt zdublowany”) punktów z wcześniejszych wizyt, potem lista robocza.
  function otworzLaczenie(c, wiekMies, opener) {
    if (c.zniszczony || !c.ctx.isCurrent()) return;
    var we = zbierz(c), stan = stanDzialan(we), lacz = stan.laczenie;
    var g = lacz && lacz.aktywna ? lacz.grupy.filter(function (x) { return x.wiekMies === wiekMies; })[0] : null;
    if (!g || rodzajLaczenia(g.punkty) === null) { rysuj(c); return; }
    if (okno && !prosbaZamkniecia(okno)) return;
    var vault = w.VildaVault, user, token;
    try { user = vault.getCurrentUser(); token = vault.captureSyncOperationSession(); } catch (e) { return; }
    var st = we.stanWizyty, pid = c.ctx.patientId, b = we.wiazanie;
    if (!user || st.busy || !b || b.blocked || !b.visitContext || st.visitId !== b.visitContext.visitId) { rysuj(c); return; }
    var K = { pid: pid, kanal: 'wizyta', visitId: b.visitContext.visitId, mode: st.mode, revision: st.revision,
      snapshotId: st.snapshotId, userId: user.userId, token: token, vault: vault, dataISO: dzien(b.visitContext.clinicalDateISO) };
    wyniki.delete(kluczWizyty(pid, K.visitId)); uwagi.delete(pid);
    var L0 = Array.isArray(we.lista) ? we.lista.slice() : [];
    var odciski = Object.create(null);
    g.punkty.forEach(function (p) { odciski['#' + String(p.id)] = odciskPunktu(p); });
    var o = { c: c, ctx: c.ctx, K: K, tryb: 'laczenie', krok: 0, L0: L0, lista: L0, punkt: null, punktId: null,
      wiekMies: wiekMies, grupa: g.punkty.map(kopiaDanych), odciski: odciski, wybor: null, klucz: String(wiekMies),
      opener: opener || null, zamkniete: false, zapisywanie: false, dirty: false, abort: new w.AbortController(), id: ++serial,
      release: null, releaseBack: null, zwlokaOstrzezenia: 0, zmiany: [], listaZapamietana: null, mostekDo: 0,
      potwierdzenie: false, rodzajZapisu: null, usuwanie: { aktywne: false, powod: null }, pola: null,
      dane: null, daneOdczyt: 0, czekaNaDane: false, wczesniejszy: false };
    var dialog = el('dialog', 'vpt-ghp-dialog');
    dialog.id = 'vhomeGhPointDialog';
    dialog.setAttribute('aria-modal', 'true');
    o.dialog = dialog;
    dialog.vildaUnsaved = function () { return niezapisane(o); };
    zbudujOknoLaczenia(o);
    var sygnal = { signal: o.abort.signal };
    dialog.addEventListener('cancel', function (event) { event.preventDefault(); prosbaZamkniecia(o); }, sygnal);
    dialog.addEventListener('keydown', function (event) { klawiszOkna(o, event); }, sygnal);
    dialog.addEventListener('click', function (event) { klikOkna(o, event); }, sygnal);
    dialog.addEventListener('close', function () { if (!o.zamkniete) zamknijOkno(o, { fokus: false }); }, sygnal);
    w.addEventListener('beforeunload', function (event) {
      if (o.zamkniete || !o.dirty) return;
      event.preventDefault(); event.returnValue = '';
    }, sygnal);
    try {
      var mq = w.matchMedia ? w.matchMedia(TELEFON) : null;
      if (mq && typeof mq.addEventListener === 'function') mq.addEventListener('change', function () { przebudujOkno(o); }, sygnal);
    } catch (e) { /* bez matchMedia — układ z chwili otwarcia */ }
    d.body.appendChild(dialog);
    okno = o;
    try {
      var release = o.ctx.onDialog(dialog, { kind: 'gh-points', isOpen: function () { return !o.zamkniete && dialog.open; },
        requestClose: function () { return prosbaZamkniecia(o); }, dispose: function () { if (!o.zamkniete) zamknijOkno(o, { fokus: false }); } });
      if (typeof release === 'function') o.release = release;
      o.releaseBack = wpisHistorii(o);
      if (w.VildaHomeWorkspace && typeof w.VildaHomeWorkspace.fitDialog === 'function') w.VildaHomeWorkspace.fitDialog(dialog);
      dialog.showModal();
    } catch (e) { zamknijOkno(o, { fokus: false }); return; }
    o.ctx.onEditingChange(true);
    wczytajDaneOkna(o).then(function () { if (!o.zamkniete && okno === o) syncLaczenia(o); });
    fokusOkna(o);
  }
  function zbudujOknoLaczenia(o) {
    var dialog = o.dialog, n = o.id, tel = telefon(), g = o.grupa, wiek = wiekTekstM(o.wiekMies);
    var rodzaj = rodzajLaczenia(g), nazwa = w.VildaGhPunktZWiersza.NAZWY_RODZAJOW[rodzaj] || 'punkt';
    o.telefon = tel;
    o.alertCzeka = null;
    dialog.replaceChildren();
    if (goraRamki() >= 60) dialog.dataset.ghUnderBar = ''; else delete dialog.dataset.ghUnderBar;
    delete dialog.dataset.step;
    dialog.dataset.ghPointDialog = 'laczenie';
    dialog.dataset.ghPointChannel = o.K.kanal;
    var titleId = 'vptGhpDlgTitle-' + n;
    dialog.setAttribute('aria-labelledby', titleId);
    var grip = el('div', 'vpt-ghp-grip');
    grip.setAttribute('aria-hidden', 'true');
    var head = el('div', 'vpt-ghp-dhead'), kopia = el('div', 'vpt-ghp-dcopy'), owner = el('p', 'vpt-ghp-owner');
    var etykieta = o.ctx.patientLabel;
    var podtytul = etykieta ? TEKSTY.polaczPodtytul(etykieta, wiek) : TEKSTY.polaczPodtytulKrotko(wiek);
    owner.append(el('span', 'vpt-ghp-long', podtytul), podtytulTelefonu(etykieta, podtytul));
    var h2 = el('h2', '', TEKSTY.polaczTytul);
    h2.id = titleId; h2.tabIndex = -1;
    kopia.append(owner, h2);
    var zamknij = el('button', 'vpt-ghp-close');
    zamknij.type = 'button'; zamknij.setAttribute('aria-label', TEKSTY.zamknij); zamknij.dataset.ghPointAction = 'close';
    zamknij.appendChild(ikona('x'));
    head.append(kopia, zamknij);
    var body = el('div', 'vpt-ghp-dbody vpt-ghp-merge');
    o.body = body;
    var hintId = 'vptGhp-' + n + '-polacz-opis';
    var hint = el('p', 'vpt-ghp-hint', TEKSTY.polaczPodpowiedz(wiek, liczbaPunktow(g.length), nazwa));
    hint.id = hintId;
    var fs = el('fieldset', 'vpt-ghp-reasons vpt-ghp-merge-choice'), lg = el('legend', '', TEKSTY.polaczLegenda);
    fs.setAttribute('aria-describedby', hintId);
    var radia = el('div', 'vpt-ghp-reason-list vpt-ghp-merge-list');
    o.radia = [];
    g.forEach(function (p) {
      var l = el('label', 'vpt-ghp-reason vpt-ghp-merge-card'), r = el('input'), tekst = el('span', 'vpt-ghp-merge-text');
      r.type = 'radio'; r.name = 'vptGhp-' + n + '-polacz'; r.value = String(p.id); r.dataset.ghMergeChoice = '';
      r.checked = o.wybor === String(p.id);
      tekst.append(el('strong', 'vpt-ghp-merge-kind', w.VildaGhPunktZWiersza.NAZWY_RODZAJOW[p.type] || 'punkt'),
        el('span', 'vpt-ghp-merge-data', opisKartyLaczenia(p)));
      l.append(r, tekst);
      o.radia.push(r);
      radia.appendChild(l);
    });
    fs.append(lg, radia);
    o.skutek = el('p', 'vpt-ghp-warn vpt-ghp-merge-effect');
    o.skutek.id = 'vptGhp-' + n + '-polacz-skutek';
    o.skutek.hidden = true;
    o.skutekLive = el('span', 'vpt-ghp-sr');
    o.skutekLive.setAttribute('role', 'status');
    body.append(hint, fs, o.skutek, o.skutekLive);
    o.gotowe = el('p', 'vpt-ghp-done');
    o.gotowe.setAttribute('role', 'status');
    o.alert = el('p', 'vpt-ghp-alert');
    o.alert.setAttribute('role', 'alert');
    o.stopka = el('div', 'vpt-ghp-dfoot vpt-ghp-zfoot');
    var anuluj = el('button', 'vpt-button', TEKSTY.anuluj);
    anuluj.type = 'button'; anuluj.dataset.ghPointAction = 'close';
    o.zapisz = el('button', 'vpt-button vpt-primary', TEKSTY.polaczZapisz);
    o.zapisz.type = 'button'; o.zapisz.dataset.ghPointAction = 'save';
    o.lewy = anuluj; o.kolejny = null; o.usun = null;
    o.stopka.append(anuluj, o.zapisz);
    dialog.append(grip, head, body, o.gotowe, o.alert, o.stopka);
    syncLaczenia(o);
    przyciskiZmiany(o);
  }
  // Wybór w oknie łączenia (przechwytPol) i linia skutku (WK 4 p. 3, 5): po wyborze — co zostaje i co stanie się z pozostałymi
  // punktami (unieważnienie albo usunięcie — gdy znane są zapisane wizyty; kopia pomiaru — kopiaZnikaPrzyUsunieciu).
  function wyborLaczenia(o, cel) {
    if (!cel || cel.dataset == null || cel.dataset.ghMergeChoice == null || !cel.checked) return;
    o.wybor = cel.value;
    o.dirty = true;
    o.radia.forEach(function (r) { r.removeAttribute('aria-invalid'); });
    if (alertOkna(o)) ustawAlert(o, '');
    syncLaczenia(o, true);
  }
  function syncLaczenia(o, ogloszenie) {
    if (o.zamkniete || !o.skutek) return;
    var tekst = '';
    var wybrany = o.wybor == null ? null : o.grupa.filter(function (p) { return String(p.id) === o.wybor; })[0];
    if (wybrany) {
      var rodzaj = rodzajLaczenia(o.grupa), nazwa = w.VildaGhPunktZWiersza.NAZWY_RODZAJOW[rodzaj] || 'punkt';
      var dane = [opisLeczenia(wybrany), pomiarTekstu(wybrany)].filter(function (x) { return x; }).join(', ');
      var zdania = [TEKSTY.polaczZostanie(nazwa, wiekTekstM(o.wiekMies), dane)];
      var znane = !!(o.dane && o.dane.stan === 'ok');
      var wcz = znane ? wczesniejszePunkty(o.dane.wizyty, o.K.pid, o.K.visitId, o.L0) : null;
      var inne = o.grupa.filter(function (p) { return p !== wybrany; });
      inne.forEach(function (p) {
        var uw = !wcz || wcz.indexOf(String(p.id)) >= 0, pomiar = '';
        if (znane && !tenSamPomiarPunktow(p, wybrany)) {
          try { if (kopiaZnikaPrzyUsunieciu(o, p, o.L0)) pomiar = pomiarTekstu(p); } catch (e) { pomiar = ''; }
        }
        zdania.push(TEKSTY.polaczInny(inne.length === 1, opisLeczenia(p), uw, pomiar));
      });
      tekst = zdania.join(' ');
    }
    if (o.skutek.textContent !== tekst) o.skutek.textContent = tekst;
    o.skutek.hidden = !tekst;
    if (!tekst) { if (o.skutekLive.textContent) o.skutekLive.textContent = ''; return; }
    if (ogloszenie && o.skutekLive.textContent !== tekst) o.skutekLive.textContent = tekst;
  }
  // Ten sam pomiar dwóch punktów (miesiąc wieku, wzrost i masa ±0,05) — kopii pomiaru punktu usuwanego przy połączeniu nie
  // ruszamy, gdy to też pomiar punktu, który zostaje.
  function tenSamPomiarPunktow(a, b) {
    var x = pomiarPunktu(a), y = pomiarPunktu(b);
    return !!x && !!y && x.m === y.m && Math.abs(x.h - y.h) < 0.05 && Math.abs(x.w - y.w) < 0.05;
  }
  function odmowaLaczenia(o, r) {
    o.rodzajZapisu = 'laczenie';
    odmowaZmiany(o, r);
    if ((r && r.pola || []).indexOf('wybor') >= 0 && o.radia && o.radia.length) {
      o.radia.forEach(function (x) { x.setAttribute('aria-invalid', 'true'); });
      o.radia[0].focus({ preventScroll: true });
    }
  }
  function zapiszLaczenie(o) {
    if (o.zamkniete || o.zapisywanie) return;
    o.rodzajZapisu = 'laczenie';
    if (o.wybor == null) { odmowaLaczenia(o, odmowaOkna('wybor', TEKSTY.polaczWybierz, ['wybor'])); return; }
    poDanychOkna(o, function () { if (!o.zamkniete && !o.zapisywanie) zapiszLaczenieDalej(o); });
  }
  // Ocena na świeżej liście roboczej: tożsamość okna, moduły, grupa bez zmian od otwarcia okna (odciski), plan.
  function ocenLaczenieOkna(o) {
    var z = zal(), t = tozsamoscOkna(o);
    if (t === 'obcy') return { obcy: true };
    if (t) return odmowaOkna('wizyta', t === 'innaLista' ? TEKSTY.innaLista : TEKSTY.zablokowana);
    if (!gotoweModuly()) return odmowaOkna('moduly', z.A && z.A.KOMUNIKATY ? z.A.KOMUNIKATY.odswiez : TEKSTY.brakModulow);
    var L = z.A.wczytaj();
    var g = grupyWieku(L).filter(function (x) { return x.wiekMies === o.wiekMies; })[0];
    var bez = !g || g.punkty.length !== o.grupa.length || g.punkty.some(function (p) {
      return o.odciski['#' + String(p.id)] !== odciskPunktu(p);
    });
    if (bez) return odmowaOkna('zmienione', g ? TEKSTY.polaczZmienione : TEKSTY.polaczNieaktualne);
    var r = planLaczenia(L, o.wiekMies, o.wybor, wczesniejszePunkty(o.dane.wizyty, o.K.pid, o.K.visitId, L));
    if (r.ok) r.przed = L;
    return r;
  }
  function zapiszLaczenieDalej(o) {
    var K = o.K, r = ocenLaczenieOkna(o), notatki;
    if (r.obcy) { zamknijWymuszone(o, false, true); return; }
    if (!r.ok) { odmowaLaczenia(o, r); return; }
    try {
      if (r.uniewaznione.length && (!K.dataISO || typeof K.vault.savePatientNoteOnce !== 'function')) throw new Error('notatka');
      notatki = r.uniewaznione.map(function (p) {
        return notatkaUniewaznienia(p, { przyczyna: 'zdublowany', opis: '' }, { pid: K.pid, visitId: K.visitId, dataISO: K.dataISO });
      });
    } catch (e) { odmowaLaczenia(o, odmowaOkna('notatka', TEKSTY.polaczNotatka)); return; }
    o.zapisywanie = true; przyciskiZmiany(o);
    // Notatki po kolei (zapiszNotatkiProby — ponowienie nie zrobi drugiej notatki); lista dopiero po wszystkich. O 1: odmowa
    // przed zapisem listy cofa notatki tej próby (odmowaPoNotatkach).
    zapiszNotatkiProby(K, notatki, function () { return tozsamoscOkna(o) === null; }).then(function (wynik) {
      var proba = { notatki: wynik.zapisane, ponow: TEKSTY.ponowPolaczenie };
      if (o.zamkniete || okno !== o) { cofnijPoZamknieciu(K, proba); return; }
      o.zapisywanie = false; przyciskiZmiany(o);
      if (!wynik.saved) {
        if (tozsamoscOkna(o) === 'obcy') { cofnijPoZamknieciu(K, proba); zamknijWymuszone(o, false, true); return; }
        var r0 = odmowaOkna('notatka', wynik.conflict ? TEKSTY.polaczKonflikt : TEKSTY.polaczNotatka);
        if (wynik.conflict) r0.konflikt = true;
        odmowaPoNotatkach(o, proba, r0, function (x) { odmowaLaczenia(o, x); });
        return;
      }
      proba.notatki.forEach(function (x) { dodajSlad(K.pid, x); });
      zapiszListeLaczenia(o, r, proba);
    });
  }
  function zapiszListeLaczenia(o, plan, proba) {
    var z = zal(), K = o.K, r = ocenLaczenieOkna(o), pokaz = function (x) { odmowaLaczenia(o, x); };
    if (r.obcy) { cofnijPoZamknieciu(K, proba); zamknijWymuszone(o, false, true); return; }
    if (!r.ok) { odmowaPoNotatkach(o, proba, r, pokaz); return; }
    // Notatki zapisano dla punktów planu sprzed zapisu — ten sam podział (inaczej odmowa i cofnięcie notatek; ponowienie
    // zapisze je od nowa).
    var ids = function (ps) { return ps.map(function (p) { return String(p.id); }).sort().join('|'); };
    if (ids(r.uniewaznione) !== ids(plan.uniewaznione)) { odmowaPoNotatkach(o, proba, odmowaOkna('zmienione', TEKSTY.polaczZmienione), pokaz); return; }
    var L = r.przed, dane;
    try { dane = daneKanaluWizyty(o, L); } catch (e) { odmowaPoNotatkach(o, proba, odmowaOkna('dane', TEKSTY.poprawkaBlad), pokaz); return; }
    o.zapisywanie = true; przyciskiZmiany(o);
    var poprzedni = zapamietajWlasne(K, r.lista, r.inne.map(function (p) { return String(p.id); }));
    var wynik = z.A.zapisz(r.lista);
    if (!wynik.modul) {
      cofniecieWlasnych(poprzedni);
      try { w.ghTherapyPoints = L; } catch (e) { /* okno tylko do odczytu */ }
      o.zapisywanie = false;
      // O 2: przedrostek „Nie połączono:” (dotąd tekst zapisu punktu).
      odmowaPoNotatkach(o, proba, odmowaOkna('zapis', TEKSTY.polaczBladListy), pokaz);
      return;
    }
    zachowajPomiaryWizyt(o, dane, L, r.lista);
    var zwloka = z.Z.importDoKarty();
    try {
      var S = w.VildaSaveStatusIndicator;
      if (S && typeof S.notifyExternalChange === 'function') S.notifyExternalChange('gh-point-saved');
    } catch (e) { /* wskaźnik sam przeliczy stan */ }
    // 10 A: kopie pomiaru usuniętych i unieważnionych punktów znikają jak przy „Usuń punkt” / „Unieważnij punkt” — chyba że to
    // też pomiar punktu, który zostaje.
    r.inne.forEach(function (p) {
      if (tenSamPomiarPunktow(p, r.zostaje)) return;
      try {
        lustraWizyty({ rodzaj: 'usuniecie', przed: L, po: r.lista, punkt: p, prawdziwy: prawdziwyPomiar(p, dane),
          biezacy: dane.pomiarOtwartej, startGotowy: dane.startGotowy });
      } catch (e) { /* błąd w danych okna Startu nie cofa zapisanej listy punktów */ }
    });
    o.zmiany.push({ rodzaj: 'polaczono', punkt: kopiaDanych(r.zostaje), tekst: tekstPoLaczeniu(r) });
    o.lista = r.lista;
    o.listaZapamietana = kopiaDanych(r.lista);
    o.mostekDo = Math.max(o.mostekDo, Date.now() + (zwloka == null ? 0 : zwloka) + ZAPAS_MOSTKA_MS);
    o.dirty = false; o.zapisywanie = false;
    zamknijOkno(o, { fokus: true, status: true });
  }

  // ---------- krok 5-0, C: okno „Dodaj wcześniejszy kurs leczenia” (decyzje K5 6–10, 2026-12-12; makieta K5-5, K5-6) ----------
  // Ten sam cykl okna co „Dodaj punkt wsteczny” (okno modalne, wpis historii, onDialog, Escape, fokus, zapis wizyty po
  // zamknięciu — aktor z linią stanu), tryb 'kurs-wcz', tylko kanał „wizyta” (K5 9). Wejście: odnośnik w oknie punktu
  // wstecznego (opener — przycisk „Dodaj punkt wsteczny” w bloku). Włączenie i Zakończenie zapisują się razem
  // (ocenWczesniejszegoKursu); Kontynuacje między nimi — potem przez „Dodaj punkt wsteczny” (K5 7).
  var SEKCJE_KURSU = ['w', 'z'];
  var POLA_SEKCJI_KURSU = ['lata', 'miesiace', 'wzrost', 'masa', 'podawana'];
  function otworzKursWczesniejszy(c, opener) {
    if (!DECYZJE.wczesniejszyKurs || c.zniszczony || !c.ctx.isCurrent()) return;
    var we = zbierz(c), stan = stanDzialan(we);
    if (!stan.zmiany.aktywne || stan.kanal !== 'wizyta' || !stan.wsteczny.aktywne) { rysuj(c); return; }
    if (okno && !prosbaZamkniecia(okno)) return;
    var vault = w.VildaVault, user, token;
    try { user = vault.getCurrentUser(); token = vault.captureSyncOperationSession(); } catch (e) { return; }
    var st = we.stanWizyty, pid = c.ctx.patientId, b = we.wiazanie;
    if (!user || st.busy || !b || b.blocked || !b.visitContext || st.visitId !== b.visitContext.visitId) { rysuj(c); return; }
    var K = { pid: pid, kanal: 'wizyta', visitId: b.visitContext.visitId, mode: st.mode, revision: st.revision,
      snapshotId: st.snapshotId, userId: user.userId, token: token, vault: vault, dataISO: dzien(b.visitContext.clinicalDateISO) };
    wyniki.delete(kluczWizyty(pid, K.visitId)); uwagi.delete(pid);
    var L0 = Array.isArray(we.lista) ? we.lista.slice() : [];
    // Program i preparat domyślne jak w „Dodaj punkt wsteczny” (domyslneWstecznego); pola pomiaru i dawki puste.
    var d0 = domyslneWstecznego(L0), wartosci = { program: d0.program, preparat: d0.preparat, dodatkowyProgram: null,
      dodatkowyPreparat: null };
    SEKCJE_KURSU.forEach(function (s) { POLA_SEKCJI_KURSU.forEach(function (k) { wartosci[s + '-' + k] = ''; }); });
    var o = { c: c, ctx: c.ctx, K: K, tryb: 'kurs-wcz', krok: 0, L0: L0, lista: L0, punkt: null, punktId: null, klucz: null,
      opener: opener || null, zamkniete: false, zapisywanie: false, dirty: false, abort: new w.AbortController(), id: ++serial,
      release: null, releaseBack: null, zwlokaOstrzezenia: 0, zmiany: [], listaZapamietana: null, mostekDo: 0,
      potwierdzenie: false, rodzajZapisu: null, usuwanie: { aktywne: false, powod: null }, pola: null, wartosci: wartosci,
      komunikatSchematu: '', dane: null, daneOdczyt: 0, czekaNaDane: false, wczesniejszy: false,
      // „Wybierz z historii pomiarów”: rozwinięta co najwyżej jedna sekcja ('w' | 'z' | null); wiersze tylko w obiekcie okna.
      historia: null, historiaLista: null, historiaListy: null, historiaWiersze: null, historiaOdczyt: 0 };
    var dialog = el('dialog', 'vpt-ghp-dialog');
    dialog.id = 'vhomeGhPointDialog';
    dialog.setAttribute('aria-modal', 'true');
    o.dialog = dialog;
    dialog.vildaUnsaved = function () { return niezapisane(o); };
    zbudujOknoKursu(o);
    var sygnal = { signal: o.abort.signal };
    dialog.addEventListener('cancel', function (event) { event.preventDefault(); prosbaZamkniecia(o); }, sygnal);
    dialog.addEventListener('keydown', function (event) { klawiszOkna(o, event); }, sygnal);
    dialog.addEventListener('click', function (event) { klikOkna(o, event); }, sygnal);
    dialog.addEventListener('close', function () { if (!o.zamkniete) zamknijOkno(o, { fokus: false }); }, sygnal);
    w.addEventListener('beforeunload', function (event) {
      if (o.zamkniete || !o.dirty) return;
      event.preventDefault(); event.returnValue = '';
    }, sygnal);
    try {
      var mq = w.matchMedia ? w.matchMedia(TELEFON) : null;
      if (mq && typeof mq.addEventListener === 'function') mq.addEventListener('change', function () { przebudujOkno(o); }, sygnal);
    } catch (e) { /* bez matchMedia — układ z chwili otwarcia */ }
    d.body.appendChild(dialog);
    okno = o;
    try {
      var release = o.ctx.onDialog(dialog, { kind: 'gh-points', isOpen: function () { return !o.zamkniete && dialog.open; },
        requestClose: function () { return prosbaZamkniecia(o); }, dispose: function () { if (!o.zamkniete) zamknijOkno(o, { fokus: false }); } });
      if (typeof release === 'function') o.release = release;
      o.releaseBack = wpisHistorii(o);
      if (w.VildaHomeWorkspace && typeof w.VildaHomeWorkspace.fitDialog === 'function') w.VildaHomeWorkspace.fitDialog(dialog);
      dialog.showModal();
    } catch (e) { zamknijOkno(o, { fokus: false }); return; }
    o.ctx.onEditingChange(true);
    wczytajDaneOkna(o);
    fokusOkna(o);
  }
  // Układ (makieta K5-5; telefon K5-6): opis, Program | Preparat, sekcje „Włączenie leczenia” i „Zakończenie leczenia” —
  // każda z „Wybierz z historii pomiarów” i polami wiek (lata, miesiące), wzrost, masa, dawka; zasada kursu; „Zamknij” |
  // „Zapisz kurs”. Telefon (≤ 600 px): krótki opis i krótkie etykiety, pola dwa w wierszu, nagłówki sekcji widoczne.
  function zbudujOknoKursu(o) {
    var dialog = o.dialog, z = zal(), n = o.id, tel = telefon();
    o.telefon = tel;
    o.pola = {};
    o.alertCzeka = null;
    o.historiaListy = {};
    o.dawkaEtykiety = {};
    dialog.replaceChildren();
    if (goraRamki() >= 60) dialog.dataset.ghUnderBar = ''; else delete dialog.dataset.ghUnderBar;
    delete dialog.dataset.step;
    dialog.dataset.ghPointDialog = 'kurs-wcz';
    dialog.dataset.ghPointChannel = o.K.kanal;
    var titleId = 'vptGhpDlgTitle-' + n;
    dialog.setAttribute('aria-labelledby', titleId);
    var grip = el('div', 'vpt-ghp-grip');
    grip.setAttribute('aria-hidden', 'true');
    var head = el('div', 'vpt-ghp-dhead'), kopia = el('div', 'vpt-ghp-dcopy'), owner = el('p', 'vpt-ghp-owner');
    var etykieta = o.ctx.patientLabel, tw = tekstyWstecznego(true);
    owner.append(el('span', 'vpt-ghp-long', etykieta ? tw.podtytul(etykieta) : TEKSTY.podtytulWstecznyKrotko),
      podtytulTelefonu(etykieta, etykieta ? TEKSTY.podtytulWstecznyWizyta(etykieta) : TEKSTY.podtytulWstecznyKrotko));
    var h2 = el('h2', '', TEKSTY.kursWczTytul);
    h2.id = titleId; h2.tabIndex = -1;
    kopia.append(owner, h2);
    var zamknij = el('button', 'vpt-ghp-close');
    zamknij.type = 'button'; zamknij.setAttribute('aria-label', TEKSTY.zamknij); zamknij.dataset.ghPointAction = 'close';
    zamknij.appendChild(ikona('x'));
    head.append(kopia, zamknij);

    var body = el('div', 'vpt-ghp-dbody vpt-ghp-zbody vpt-ghp-kurs');
    o.body = body;
    var opis = el('p', 'vpt-ghp-hint vpt-ghp-kurs-opis');
    opis.append(el('span', 'vpt-ghp-long', TEKSTY.kursWczOpis), el('span', 'vpt-ghp-short', TEKSTY.kursWczOpisKrotko));
    body.appendChild(opis);
    var leczenie = el('div', 'vpt-ghp-leczenie');
    leczenie.append(poleOkna(o, 'program', TEKSTY.program, el('select')), poleOkna(o, 'preparat', TEKSTY.preparat, el('select')));
    body.appendChild(leczenie);
    var zasadaId = 'vptGhp-' + n + '-kurs-zasada', podpowiedzId = 'vptGhp-' + n + '-kurs-dawka';
    SEKCJE_KURSU.forEach(function (s) {
      var hb = el('button', 'vpt-ghp-textbtn vpt-ghp-history-btn', TEKSTY.zHistorii);
      hb.type = 'button'; hb.dataset.ghPointAction = 'history'; hb.dataset.ghCourseSection = s;
      hb.setAttribute('aria-expanded', o.historia === s ? 'true' : 'false');
      hb.setAttribute('aria-controls', 'vptGhp-' + n + '-historia-' + s);
      var sekcja = sekcjaOkna(s === 'w' ? TEKSTY.kursWczSekcjaW : TEKSTY.kursWczSekcjaZ, hb);
      sekcja.dataset.ghCourseSection = s;
      // Nazwa przycisku historii z nazwą sekcji dla czytnika (dwa przyciski o tym samym tekście w jednym oknie).
      hb.setAttribute('aria-describedby', 'vptGhp-' + n + '-sekcja-' + s);
      sekcja.querySelector('h3').id = 'vptGhp-' + n + '-sekcja-' + s;
      body.appendChild(sekcja);
      var lista = el('div', 'vpt-ghp-history');
      lista.id = 'vptGhp-' + n + '-historia-' + s;
      lista.hidden = o.historia !== s;
      o.historiaListy[s] = lista;
      body.appendChild(lista);
      var grupa = el('div', 'vpt-ghp-pomiar vpt-ghp-kurs-pomiar');
      grupa.setAttribute('role', 'group');
      grupa.setAttribute('aria-labelledby', 'vptGhp-' + n + '-sekcja-' + s);
      var dawka = poleOkna(o, s + '-podawana', '', poleTekstowe('decimal'), tel ? 'vpt-ghp-full' : null);
      grupa.append(
        poleOkna(o, s + '-lata', tel ? TEKSTY.kursWczLataKrotko : TEKSTY.poleLata, poleTekstoweOkna('numeric', tel ? '' : TEKSTY.przykladLata)),
        poleOkna(o, s + '-miesiace', tel ? TEKSTY.kursWczMiesiaceKrotko : TEKSTY.poleMiesiace,
          poleTekstoweOkna('numeric', tel ? '' : TEKSTY.przykladMiesiace)),
        poleOkna(o, s + '-wzrost', tel ? TEKSTY.kursWczWzrostKrotko : TEKSTY.poleWzrost, poleTekstoweOkna('decimal', '')),
        poleOkna(o, s + '-masa', tel ? TEKSTY.kursWczMasaKrotko : TEKSTY.poleMasa, poleTekstoweOkna('decimal', '')),
        dawka);
      o.dawkaEtykiety[s] = dawka.querySelector('label');
      o.pola[s + '-lata'].setAttribute('aria-describedby', zasadaId);
      o.pola[s + '-miesiace'].setAttribute('aria-describedby', zasadaId);
      o.pola[s + '-podawana'].setAttribute('aria-describedby', podpowiedzId);
      body.appendChild(grupa);
    });
    // Komunikat zmiany schematu dawki (zmiana preparatu na inny schemat czyści obie dawki — jak „Dodaj punkt wsteczny”).
    o.podpowiedz = el('p', 'vpt-ghp-hint vpt-ghp-kurs-dawka');
    o.podpowiedz.id = podpowiedzId;
    o.zasada = el('p', 'vpt-ghp-hint vpt-ghp-kurs-zasada', tekstZasadyKursu(o.L0));
    o.zasada.id = zasadaId;
    body.append(o.podpowiedz, o.zasada);

    o.gotowe = el('p', 'vpt-ghp-done');
    o.gotowe.setAttribute('role', 'status');
    o.alert = el('p', 'vpt-ghp-alert');
    o.alert.setAttribute('role', 'alert');
    o.stopka = el('div', 'vpt-ghp-dfoot vpt-ghp-zfoot');
    var zamk = el('button', 'vpt-button vpt-ghp-foot-close', TEKSTY.zamknij);
    zamk.type = 'button'; zamk.dataset.ghPointAction = 'close';
    o.zapisz = el('button', 'vpt-button vpt-primary', TEKSTY.kursWczZapisz);
    o.zapisz.type = 'button'; o.zapisz.dataset.ghPointAction = 'save';
    o.lewy = zamk; o.kolejny = null; o.usun = null; o.pasek = null;
    o.stopka.append(zamk, o.zapisz);
    dialog.append(grip, head, body, o.gotowe, o.alert, o.stopka);

    var v = o.wartosci;
    Object.keys(o.pola).forEach(function (k) {
      if (k !== 'program' && k !== 'preparat') o.pola[k].value = v[k] == null ? '' : String(v[k]);
    });
    opcjeProgramu(o);
    opcjePreparatu(o, v.preparat);
    o.schemat = z.Z.schematPreparatu(z.E, o.pola.preparat.value);
    etykietyDawkiKursu(o);
    podpowiedzKursu(o);
    if (o.historia) { o.historiaLista = o.historiaListy[o.historia]; historiaPomiarow(o, o.historiaLista); }
    przyciskiZmiany(o);
  }
  function odczytajPolaKursu(o) {
    if (!o.pola) return;
    Object.keys(o.pola).forEach(function (k) { o.wartosci[k] = o.pola[k].value; });
  }
  function etykietyDawkiKursu(o) {
    var f = w.VildaGhPunktZWiersza.poleDawki(o.schemat);
    SEKCJE_KURSU.forEach(function (s) {
      o.dawkaEtykiety[s].textContent = TEKSTY.kursWczDawka[o.schemat] || f.etykieta;
      o.pola[s + '-podawana'].placeholder = o.telefon ? '' : (o.schemat === 'dobowy' ? TEKSTY.przykladDawkiWstecznej : f.przyklad);
    });
  }
  function podpowiedzKursu(o) {
    var t = o.komunikatSchematu || '';
    if (o.podpowiedz.textContent !== t) o.podpowiedz.textContent = t;
    o.podpowiedz.hidden = !t;
  }
  // Przechwyt pól okna (przechwytPol): pole poprawione — bez aria-invalid; zmiana programu — preparaty programu; zmiana
  // preparatu na inny schemat dawkowania — obie dawki puste z komunikatem (VildaGhDawka.komunikatZmianySchematu).
  function syncKursu(o, cel) {
    if (o.zamkniete || !o.pola) return;
    var z = zal();
    if (cel && cel.dataset && cel.dataset.ghField) cel.removeAttribute('aria-invalid');
    if (cel === o.pola.program) { odczytajPolaKursu(o); opcjePreparatu(o, o.pola.preparat.value); }
    if (cel === o.pola.program || cel === o.pola.preparat) {
      var schemat = z.Z.schematPreparatu(z.E, o.pola.preparat.value);
      if (schemat !== o.schemat) {
        var przed = SEKCJE_KURSU.map(function (s) { return liczbaPola(o.pola[s + '-podawana'].value); })
          .filter(function (x) { return x > 0; });
        SEKCJE_KURSU.forEach(function (s) { o.pola[s + '-podawana'].value = ''; });
        o.komunikatSchematu = typeof z.E.komunikatZmianySchematu === 'function'
          ? z.E.komunikatZmianySchematu(o.schemat, schemat, przed.length === 1 ? przed[0] : null) : '';
        o.schemat = schemat;
        etykietyDawkiKursu(o);
      }
    }
    if (cel === o.pola['w-podawana'] || cel === o.pola['z-podawana']) o.komunikatSchematu = '';
    podpowiedzKursu(o);
    odczytajPolaKursu(o);
  }
  // „Wybierz z historii pomiarów” w sekcji s: rozwinięta jest co najwyżej jedna lista (drugą zwija). Odczyt i wiersze jak
  // w „Dodaj punkt wsteczny” (historiaPomiarow, pokazHistorie — wiek z punktem nieaktywny, z dopiskiem).
  function przelaczHistorieKursu(o, s) {
    var poprz = o.historia;
    if (poprz) {
      var bp = przyciskHistoriiKursu(o, poprz), lp = o.historiaListy[poprz];
      if (bp) bp.setAttribute('aria-expanded', 'false');
      o.historiaOdczyt += 1; o.historiaWiersze = null; o.historia = null; o.historiaLista = null;
      if (lp) { lp.hidden = true; lp.removeAttribute('aria-busy'); lp.replaceChildren(); }
    }
    if (poprz === s) return;
    var b = przyciskHistoriiKursu(o, s);
    o.historia = s;
    o.historiaLista = o.historiaListy[s];
    if (b) b.setAttribute('aria-expanded', 'true');
    o.historiaLista.hidden = false;
    historiaPomiarow(o, o.historiaLista);
  }
  function przyciskHistoriiKursu(o, s) {
    return przyciskiOkna(o, 'history', false).filter(function (x) { return x.dataset.ghCourseSection === s; })[0] || null;
  }
  function wybierzZHistoriiKursu(o, b) {
    var s = o.historia, x = o.historiaWiersze ? o.historiaWiersze[Number(b.dataset.ghHistoryIndex)] : null;
    if (!s || !x || x.zajety || o.zapisywanie || !tozsamoscHistorii(o)) return;
    if (w.VildaGhPunktZWiersza.zajetyMiesiac(obiekty(o.lista), x.wiekMies) || punktPomiaru(o.lista, x.measurementUid)) return;
    if (!o.zHistoriiKursu) o.zHistoriiKursu = {};
    o.zHistoriiKursu[s] = x;
    ['lata', 'miesiace', 'wzrost', 'masa'].forEach(function (k) {
      var p = o.pola[s + '-' + k];
      p.value = x.pola[k] == null ? '' : String(x.pola[k]);
      p.removeAttribute('aria-invalid');
    });
    o.dirty = true;
    ustawAlert(o, '');
    przelaczHistorieKursu(o, s);
    odczytajPolaKursu(o);
    o.pola[s + '-lata'].focus({ preventScroll: true });
  }
  // Odmowa w oknie kursu: pola okna (w-…, z-…) są spoza POLA_ZMIANY — ich oznaczenia czyszczone tu; tekst, oznaczenie
  // pól z odmowy i przyciski przez odmowaZmiany (jedno miejsce odmowy w oknie; rodzaj 'kurs-wcz' — tekst bez przedrostka).
  function odmowaKursuWcz(o, r) {
    o.rodzajZapisu = 'kurs-wcz';
    Object.keys(o.pola || {}).forEach(function (k) { o.pola[k].removeAttribute('aria-invalid'); });
    odmowaZmiany(o, r);
  }
  function zapiszKursWcz(o) {
    if (o.zamkniete || o.zapisywanie) return;
    o.rodzajZapisu = 'kurs-wcz';
    // Reguła 12 A (kolizja pomiaru) potrzebuje zapisanych wizyt pacjenta — zapis czeka na odczyt z otwarcia okna.
    poDanychOkna(o, function () { if (!o.zamkniete && !o.zapisywanie) zapiszKursWczDalej(o); });
  }
  // Kanał „wizyta” jak zapiszKanalemWizyty: tożsamość okna → moduły → świeża lista robocza → ocena (ocenWczesniejszegoKursu,
  // z danymi okna do 12 A) → rejestr własnych zmian → VildaGhPunkty.zapisz (nieudany: cofnięcie, odmowa) → mostek do karty
  // zaawansowanej → wskaźnik zapisu formularza → zmiana w oknie (linia stanu tekstPoKursieWczesniejszym). Bez kopii pomiaru
  // w danych Startu (jak punkt wsteczny). Wizyta zapisuje się po zamknięciu okna (aktor).
  function zapiszKursWczDalej(o) {
    var z = zal(), K = o.K, t = tozsamoscOkna(o);
    if (t === 'obcy') { zamknijWymuszone(o, false, true); return; }
    if (t) { odmowaKursuWcz(o, odmowaOkna('wizyta', t === 'innaLista' ? TEKSTY.innaLista : TEKSTY.zablokowana)); return; }
    if (!gotoweModuly()) {
      odmowaKursuWcz(o, odmowaOkna('moduly', z.A && z.A.KOMUNIKATY ? z.A.KOMUNIKATY.odswiez : TEKSTY.brakModulow));
      return;
    }
    odczytajPolaKursu(o);
    var L = z.A.wczytaj(), dane, v = o.wartosci;
    try { dane = daneKanaluWizyty(o, L); } catch (e) { odmowaKursuWcz(o, odmowaOkna('dane', TEKSTY.poprawkaBlad)); return; }
    function pomiar(s) {
      var pm = pomiarZPol({ lata: v[s + '-lata'], miesiace: v[s + '-miesiace'], wzrost: v[s + '-wzrost'], masa: v[s + '-masa'], wiekKostny: '' });
      przeniesPomiar(pm, pm, o.zHistoriiKursu && o.zHistoriiKursu[s]);
      return pm;
    }
    var r = ocenWczesniejszegoKursu(L, pomiar('w'), pomiar('z'), { program: o.pola.program.value, preparat: o.pola.preparat.value,
      podawanaW: v['w-podawana'], podawanaZ: v['z-podawana'] }, dane);
    if (!r.ok) { odmowaKursuWcz(o, r); return; }
    o.zapisywanie = true; przyciskiZmiany(o);
    var poprzedni = zapamietajWlasne(K, r.lista, []);
    var wynik = z.A.zapisz(r.lista);
    if (!wynik.modul) {
      cofniecieWlasnych(poprzedni);
      try { w.ghTherapyPoints = L; } catch (e) { /* okno tylko do odczytu */ }
      o.zapisywanie = false;
      odmowaKursuWcz(o, odmowaOkna('zapis', z.Z.TEKSTY.bladZapisu));
      return;
    }
    var zwloka = z.Z.importDoKarty();
    try {
      var S = w.VildaSaveStatusIndicator;
      if (S && typeof S.notifyExternalChange === 'function') S.notifyExternalChange('gh-point-saved');
    } catch (e) { /* wskaźnik sam przeliczy stan */ }
    o.zmiany.push({ rodzaj: 'kurs-wcz', punkt: kopiaDanych(r.wlaczenie), tekst: tekstPoKursieWczesniejszym(r) });
    o.lista = r.lista;
    o.listaZapamietana = kopiaDanych(r.lista);
    o.mostekDo = Math.max(o.mostekDo, Date.now() + (zwloka == null ? 0 : zwloka) + ZAPAS_MOSTKA_MS);
    o.dirty = false; o.zapisywanie = false;
    zamknijOkno(o, { fokus: true, status: true });
  }
  // Przebudowa przy zmianie szerokości (przebudujOkno): wartości pól, złe pola, komunikat odmowy (bez ponownego ogłoszenia),
  // rozwinięta lista historii i fokus (pole, przycisk historii tej samej sekcji albo przycisk stopki, inaczej jak po otwarciu).
  function przebudujOknoKursu(o) {
    odczytajPolaKursu(o);
    var a = d.activeElement, wOknie = !!a && a !== o.dialog && o.dialog.contains(a);
    var pole = wOknie && a.dataset ? a.dataset.ghField || null : null;
    var akcja = wOknie && !pole && a.dataset ? a.dataset.ghPointAction || null : null;
    var sekcja = akcja === 'history' ? a.dataset.ghCourseSection : null, naglowek = wOknie && a.tagName === 'H2';
    var alert = alertOkna(o), dostarczony = !o.alertCzeka;
    var zle = Object.keys(o.pola).filter(function (k) { return o.pola[k].getAttribute('aria-invalid') === 'true'; });
    zbudujOknoKursu(o);
    if (alert && dostarczony) o.alert.removeAttribute('role');
    if (alert) o.alert.textContent = alert;
    zle.forEach(function (k) { if (o.pola[k]) o.pola[k].setAttribute('aria-invalid', 'true'); });
    var cel = pole && o.pola[pole] ? o.pola[pole] : (sekcja ? przyciskHistoriiKursu(o, sekcja)
      : (akcja ? przyciskiOkna(o, akcja, true)[0] || null : (naglowek ? o.dialog.querySelector('h2') : null)));
    if (cel) cel.focus({ preventScroll: true }); else fokusOkna(o);
  }
  // Odnośnik w oknie „Dodaj punkt wsteczny” (makieta K5-5, pytanie KC6 3: „Przed obecnym leczeniem był osobny kurs,
  // zakończony przerwą? Dodaj wcześniejszy kurs leczenia”) — tylko otwarta wizyta w Gabinecie (K5 9). KC6 2: bez odnośnika,
  // dopóki obecne leczenie nie ma Włączenia (L 1–12) — wtedy okno i tak domyślnie proponuje Włączenie (z pomiarem ze Startu
  // w trakcie kursu — Kontynuacja: poprawka B, 5A13 1; pomiar sprzed kursu albo reguła dająca tylko Zakończenie — dalej
  // Włączenie), a wcześniejszy kurs
  // dostałby odmowę (KC6 1); odnośnik wraca po dopisaniu Włączenia — także po „Zapisz i dodaj kolejny”, który okna nie
  // przebudowuje (poZapisieKolejnego → widocznoscOdnosnika).
  // Linia z odnośnikiem pod podpowiedzią okna punktu wstecznego — własna klasa (nie .vpt-ghp-hint): podpowiedzi okna znikają
  // na telefonie (R12) i są liczone jako jedna podpowiedź pola dawki; odnośnik zostaje widoczny. Na telefonie bez pytania,
  // z krótkim napisem, w jednym wierszu z „+ Wynik IGF‑1” (vpt-ghp-more-row) — arkusz R12 nie rośnie; nazwa dostępna ta sama.
  function odnosnikKursu(o) {
    if (!DECYZJE.wczesniejszyKurs || o.tryb !== 'wsteczny' || o.K.kanal !== 'wizyta') return null;
    var p = el('p', 'vpt-ghp-kurs-link'), b = el('button', 'vpt-ghp-textbtn');
    b.type = 'button'; b.dataset.ghPointAction = 'kurs-wcz';
    b.append(el('span', 'vpt-ghp-long', TEKSTY.kursWczOdnosnik), el('span', 'vpt-ghp-short', TEKSTY.kursWczOdnosnikKrotko));
    b.setAttribute('aria-label', TEKSTY.kursWczOdnosnik);
    p.append(el('span', 'vpt-ghp-long', TEKSTY.kursWczPytanie + ' '), b);
    o.odnosnikKursu = p;
    widocznoscOdnosnika(o);
    return p;
  }
  function widocznoscOdnosnika(o) {
    if (!o.odnosnikKursu) return;
    var ob = obecneLeczenie(o.lista || []);
    o.odnosnikKursu.hidden = !!ob && !ob.wlaczenie;
  }

  // Wartości pól okna (napisy jak w polach; dawka z przecinkiem). Wsteczny: puste pomiary, rodzaj/program/preparat
  // domyślne (domyslneWstecznego), dawka pusta (P-3). Edycja: wartości punktu (domyslneEdycji, R10).
  // Poprawka B (5A13 1): pomiar ze Startu (pola okna) — rodzaj według jego wieku (domyslneWstecznego); pola pomiaru wpisuje
  // otworzZmiane.
  function wartosciWstecznego(L, pomiar) {
    var d0 = domyslneWstecznego(L, pomiar);
    return { lata: '', miesiace: '', wzrost: '', masa: '', wiekKostny: '', typ: d0.typ || '', program: d0.program,
      preparat: d0.preparat, podawana: d0.podawana == null ? '' : lekKrotko(d0.podawana), igf1: '', dniIgf: '',
      dodatkowyProgram: null, dodatkowyPreparat: null, powodPustej: null, igf: false };
  }
  function wartosciEdycji(p, L) {
    var d0 = domyslneEdycji(p, L);
    return { lata: d0.lata, miesiace: d0.miesiace, wzrost: d0.wzrost, masa: d0.masa, wiekKostny: d0.wiekKostny, typ: d0.typ,
      program: d0.program, preparat: d0.preparat, podawana: d0.podawana == null ? '' : lekKrotko(d0.podawana),
      igf1: d0.igf1, dniIgf: d0.dniIgf, dodatkowyProgram: d0.dodatkowyProgram, dodatkowyPreparat: d0.dodatkowyPreparat,
      powodPustej: d0.powodPustej, igf: d0.igfRozwiniety };
  }
  // Wartości z pól okna (stan do przebudowy i do zapisu).
  function odczytajPola(o) {
    if (!o.pola) return;
    POLA_ZMIANY.forEach(function (k) { if (o.pola[k]) o.wartosci[k] = o.pola[k].value; });
  }

  function sekcjaOkna(tekst, dodatek) {
    var s = el('div', 'vpt-ghp-sect'), h = el('h3', '', tekst), linia = el('span', 'vpt-ghp-sect-line');
    linia.setAttribute('aria-hidden', 'true');
    s.append(h, linia);
    if (dodatek) s.appendChild(dodatek);
    return s;
  }
  function poleOkna(o, nazwa, etykieta, kontrolka, klasa) {
    kontrolka.dataset.ghField = nazwa;
    o.pola[nazwa] = kontrolka;
    var f = pole(o, nazwa, etykieta, kontrolka);
    if (klasa) f.classList.add(klasa);
    return f;
  }
  function poleTekstoweOkna(trybWpisu, przyklad) {
    var i = poleTekstowe(trybWpisu);
    if (przyklad) i.placeholder = przyklad;
    return i;
  }

  function zbudujOknoZmiany(o) {
    var dialog = o.dialog, z = zal(), n = o.id, tel = telefon(), wst = o.tryb === 'wsteczny';
    o.telefon = tel;
    o.pola = {};
    o.alertCzeka = null;
    dialog.replaceChildren();
    // Arkusz na telefonie od 60 px od góry ekranu (R12:55): ramka w powłoce app.html zaczyna się pod paskiem aplikacji (60 px
    // albo niżej) — arkusz od góry ramki (CSS, data-gh-under-bar); strona samodzielna — 60 px.
    if (goraRamki() >= 60) dialog.dataset.ghUnderBar = ''; else delete dialog.dataset.ghUnderBar;
    delete dialog.dataset.step;
    dialog.dataset.ghPointDialog = o.tryb;
    dialog.dataset.ghPointChannel = o.K.kanal;
    var titleId = 'vptGhpDlgTitle-' + n;
    dialog.setAttribute('aria-labelledby', titleId);
    var grip = el('div', 'vpt-ghp-grip');
    grip.setAttribute('aria-hidden', 'true');
    var head = el('div', 'vpt-ghp-dhead'), kopia = el('div', 'vpt-ghp-dcopy'), owner = el('p', 'vpt-ghp-owner');
    var etykieta = o.ctx.patientLabel, tw = tekstyWstecznego(o.K.kanal === 'wizyta');
    // Telefon (≤ 600 px; decyzja właściciela 2026-12-04, odstępstwo od R12): mały tekst nagłówka z imieniem pacjenta —
    // „{pacjent} · uzupełnienie dokumentacji” (oba kanały) albo „{pacjent} · punkt z {wiek}”; bez etykiety pacjenta —
    // krótkie teksty R12. Przy braku miejsca wielokropek skraca imię, reszta zostaje (podtytulTelefonu, CSS).
    if (wst) {
      owner.append(el('span', 'vpt-ghp-long', etykieta ? tw.podtytul(etykieta) : TEKSTY.podtytulWstecznyKrotko),
        podtytulTelefonu(etykieta, etykieta ? TEKSTY.podtytulWstecznyWizyta(etykieta) : TEKSTY.podtytulWstecznyKrotko));
    } else {
      var wiek = wiekPunktu(o.punkt);
      var podtytul = etykieta ? TEKSTY.podtytulEdycji(etykieta, wiek) : TEKSTY.podtytulEdycjiKrotko(wiek);
      owner.append(el('span', 'vpt-ghp-long', podtytul), podtytulTelefonu(etykieta, podtytul));
    }
    var h2 = el('h2', '', wst ? TEKSTY.oknoWstecznyTytul : TEKSTY.oknoEdycjiTytul);
    h2.id = titleId; h2.tabIndex = -1;
    kopia.append(owner, h2);
    var zamknij = el('button', 'vpt-ghp-close');
    zamknij.type = 'button'; zamknij.setAttribute('aria-label', TEKSTY.zamknij); zamknij.dataset.ghPointAction = 'close';
    zamknij.appendChild(ikona('x'));
    head.append(kopia, zamknij);

    var body = el('div', 'vpt-ghp-dbody vpt-ghp-zbody');
    o.body = body;
    // POMIAR (R9:101-103; telefon R12:59-61 — bez nagłówków sekcji, „Wybierz z historii pomiarów” pierwszy, do lewej).
    var historia = null;
    if (wst) {
      historia = el('button', 'vpt-ghp-textbtn vpt-ghp-history-btn', TEKSTY.zHistorii);
      historia.type = 'button'; historia.dataset.ghPointAction = 'history';
      historia.setAttribute('aria-expanded', o.historia ? 'true' : 'false');
      historia.setAttribute('aria-controls', 'vptGhp-' + n + '-historia');
    }
    body.appendChild(sekcjaOkna(TEKSTY.sekcjaPomiar, historia));
    if (wst) {
      o.historiaLista = el('div', 'vpt-ghp-history');
      o.historiaLista.id = 'vptGhp-' + n + '-historia';
      o.historiaLista.hidden = !o.historia;
      if (o.historia) historiaPomiarow(o, o.historiaLista);
      body.appendChild(o.historiaLista);
    }
    var pomiar = el('div', 'vpt-ghp-pomiar');
    pomiar.append(
      poleOkna(o, 'lata', TEKSTY.poleLata, poleTekstoweOkna('numeric', tel ? '' : TEKSTY.przykladLata)),
      poleOkna(o, 'miesiace', TEKSTY.poleMiesiace, poleTekstoweOkna('numeric', tel ? '' : TEKSTY.przykladMiesiace)),
      poleOkna(o, 'wzrost', TEKSTY.poleWzrost, poleTekstoweOkna('decimal', '')),
      poleOkna(o, 'masa', TEKSTY.poleMasa, poleTekstoweOkna('decimal', '')),
      poleOkna(o, 'wiekKostny', TEKSTY.poleWiekKostny, poleTekstoweOkna('decimal', TEKSTY.przykladOpcjonalne), 'vpt-ghp-full'));
    body.appendChild(pomiar);
    // LECZENIE (R9:105-108): rodzaj jako lista rozwijalna (RW-8), program, preparat, dawka; telefon R12:62-64.
    body.appendChild(sekcjaOkna(TEKSTY.sekcjaLeczenie, null));
    var rodzaj = el('select'), program = el('select'), preparat = el('select'), dawka = poleTekstowe('decimal');
    var leczenie = el('div', 'vpt-ghp-leczenie');
    var poleRodzaju = poleOkna(o, 'typ', TEKSTY.rodzajPunktu, rodzaj, 'vpt-ghp-full');
    // L 8: linia pod „Rodzaj punktu” przy zmianie Włączenia kursu z innymi punktami na Kontynuację (liniaRodzaju).
    o.liniaRodzaju = null;
    if (!wst) {
      o.liniaRodzaju = el('p', 'vpt-ghp-warn vpt-ghp-typ-warn');
      o.liniaRodzaju.id = rodzaj.id + '-skutek'; o.liniaRodzaju.hidden = true;
      o.liniaRodzajuLive = el('span', 'vpt-ghp-sr');
      o.liniaRodzajuLive.setAttribute('role', 'status');
      rodzaj.setAttribute('aria-describedby', o.liniaRodzaju.id);
      poleRodzaju.append(o.liniaRodzaju, o.liniaRodzajuLive);
    }
    var poleProgramu = poleOkna(o, 'program', TEKSTY.program, program);
    var polePreparatu = poleOkna(o, 'preparat', TEKSTY.preparat, preparat, tel ? 'vpt-ghp-full' : null);
    var poleDawkiOkna = poleOkna(o, 'podawana', '', dawka);
    if (tel) leczenie.append(poleRodzaju, poleProgramu, poleDawkiOkna, polePreparatu);
    else leczenie.append(poleRodzaju, poleProgramu, polePreparatu, poleDawkiOkna);
    body.appendChild(leczenie);
    o.dawkaEtykieta = poleDawkiOkna.querySelector('label');
    o.ostrzezenie = el('p', 'vpt-ghp-warn');
    o.ostrzezenie.id = dawka.id + '-uwaga'; o.ostrzezenie.hidden = true;
    o.ostrzezenieLive = el('span', 'vpt-ghp-sr');
    o.ostrzezenieLive.setAttribute('role', 'status');
    // Przebudowa okna: ostrzeżenie już ogłoszone stoi w regionie od wstawienia — syncZmiany nie ogłasza go drugi raz.
    if (o.ostrzezenieDostarczone) o.ostrzezenieLive.textContent = o.ostrzezenieDostarczone;
    poleDawkiOkna.append(o.ostrzezenie, o.ostrzezenieLive);
    o.podpowiedz = el('p', 'vpt-ghp-hint');
    o.podpowiedz.id = dawka.id + '-opis';
    dawka.setAttribute('aria-describedby', o.podpowiedz.id + ' ' + o.ostrzezenie.id);
    body.appendChild(o.podpowiedz);
    // Krok 5-0, C: odnośnik do okna „Dodaj wcześniejszy kurs leczenia” (tylko otwarta wizyta w Gabinecie) — w jednym
    // wierszu z „+ Wynik IGF‑1” (na komputerze wiersz bez własnego układu: display: contents).
    var odnosnik = odnosnikKursu(o);
    // IGF-1 (R9:111): zwinięty; edycja punktu z wynikiem — rozwinięty (RW-11).
    o.wiecej = el('button', 'vpt-ghp-more', o.igf ? TEKSTY.igfMniej : TEKSTY.igfWiecej);
    o.wiecej.type = 'button'; o.wiecej.dataset.ghPointAction = 'igf';
    o.wiecej.setAttribute('aria-expanded', String(!!o.igf));
    o.wiecej.setAttribute('aria-controls', 'vptGhp-' + n + '-igf');
    o.igfPola = el('div', 'vpt-ghp-grid vpt-ghp-igf');
    o.igfPola.id = 'vptGhp-' + n + '-igf'; o.igfPola.hidden = !o.igf;
    o.igfPola.append(poleOkna(o, 'igf1', z.Z.TEKSTY.igf, poleTekstowe('decimal')),
      poleOkna(o, 'dniIgf', z.Z.TEKSTY.dniIgf, poleTekstowe('numeric')));
    if (odnosnik) {
      var rzad = el('div', 'vpt-ghp-more-row');
      rzad.append(odnosnik, o.wiecej);
      body.append(rzad, o.igfPola);
    } else body.append(o.wiecej, o.igfPola);

    // Status w oknie (R9:112): po „Zapisz i dodaj kolejny”; pusty region, tekst w następnej klatce — jedno dostarczenie.
    o.gotowe = el('p', 'vpt-ghp-done');
    o.gotowe.setAttribute('role', 'status');
    o.alert = el('p', 'vpt-ghp-alert');
    o.alert.setAttribute('role', 'alert');
    o.stopka = el('div', 'vpt-ghp-dfoot vpt-ghp-zfoot');
    if (wst) {
      // R9:113 (telefon R12:66 — bez notki i bez „Zamknij”, „Zapisz i kolejny”). Nazwa dostępna = widoczny tekst.
      var notka = el('p', 'vpt-ghp-foot-note', tw.notka);
      var zamk = el('button', 'vpt-button vpt-ghp-foot-close', TEKSTY.zamknij);
      zamk.type = 'button'; zamk.dataset.ghPointAction = 'close';
      var kolejny = el('button', 'vpt-button vpt-ghp-save-next');
      kolejny.type = 'button'; kolejny.dataset.ghPointAction = 'save-next';
      kolejny.append(el('span', 'vpt-ghp-long', TEKSTY.zapiszKolejny), el('span', 'vpt-ghp-short', TEKSTY.zapiszKolejnyKrotko));
      o.zapisz = el('button', 'vpt-button vpt-primary', TEKSTY.zapiszPunkt);
      o.zapisz.type = 'button'; o.zapisz.dataset.ghPointAction = 'save';
      o.kolejny = kolejny; o.lewy = zamk;
      o.stopka.append(notka, zamk, kolejny, o.zapisz);
    } else {
      // R10:112; telefon (RW-14): „Usuń punkt” nad parą „Anuluj | Zapisz zmiany”.
      var usun = el('button', 'vpt-ghp-textbtn vpt-ghp-delete', TEKSTY.usunPunkt);
      usun.type = 'button'; usun.dataset.ghPointAction = 'delete';
      o.usun = usun;
      etykietaUsun(o);
      o.stopka.appendChild(usun);
      if (!o.usuwanie.aktywne) {
        usun.disabled = true;
        if (o.usuwanie.powod) {
          var dlaczego = el('p', 'vpt-ghp-foot-note vpt-ghp-delete-why', o.usuwanie.powod);
          dlaczego.id = 'vptGhp-' + n + '-usun-powod';
          usun.setAttribute('aria-describedby', dlaczego.id);
          o.stopka.appendChild(dlaczego);
        }
      }
      var anuluj = el('button', 'vpt-button vpt-ghp-foot-cancel', TEKSTY.anuluj);
      anuluj.type = 'button'; anuluj.dataset.ghPointAction = 'close';
      o.zapisz = el('button', 'vpt-button vpt-primary', TEKSTY.zapiszZmiany);
      o.zapisz.type = 'button'; o.zapisz.dataset.ghPointAction = 'save';
      o.lewy = anuluj; o.kolejny = null;
      o.stopka.append(anuluj, o.zapisz);
    }
    o.pasek = null;
    dialog.append(grip, head, body, o.gotowe, o.alert, o.stopka);

    // Wartości pól (z o.wartosci — także po przebudowie przy zmianie szerokości).
    var v = o.wartosci;
    ['lata', 'miesiace', 'wzrost', 'masa', 'wiekKostny', 'igf1', 'dniIgf', 'podawana'].forEach(function (k) { o.pola[k].value = v[k] == null ? '' : String(v[k]); });
    opcjeRodzaju(o);
    opcjeProgramu(o);
    opcjePreparatu(o, v.preparat);
    o.schemat = z.Z.schematPreparatu(z.E, o.pola.preparat.value);
    etykietaDawkiZmiany(o);
    syncZmiany(o, null);
    if (o.potwierdzenie) pokazPasek(o, false);
  }

  // Podtytuł okna na telefonie: imię pacjenta (skracane wielokropkiem — CSS .vpt-ghp-owner-name) i reszta tekstu bez
  // skracania (.vpt-ghp-owner-rest; spacja przed „·” niełamliwa, bo początkowa spacja elementu flex znika). Ten sam tekst
  // w textContent co pełny podtytuł.
  function podtytulTelefonu(pacjent, tekst) {
    var s = el('span', 'vpt-ghp-short vpt-ghp-owner-tel');
    if (!pacjent || tekst.indexOf(pacjent + ' ') !== 0) { s.textContent = tekst; return s; }
    s.append(el('span', 'vpt-ghp-owner-name', pacjent), el('span', 'vpt-ghp-owner-rest', '\u00a0' + tekst.slice(pacjent.length + 1)));
    return s;
  }

  // Lista „Rodzaj punktu” (RW-8): stała kolejność R9 (Włączenie, Kontynuacja, Zakończenie). Wsteczny — rodzaje niemożliwe
  // w żadnym wieku nieaktywne (rodzajeWsteczne na liście bieżącej okna); edycja — trzy aktywne, a punkt bez rodzaju W/K/Z
  // (dawne dane) — dodatkowa opcja bez wyboru na początku.
  function opcjeRodzaju(o) {
    var z = zal(), s = o.pola.typ, wst = o.tryb === 'wsteczny', r = wst ? rodzajeWsteczne(o.lista) : null;
    var wybrany = o.wartosci.typ;
    s.replaceChildren();
    if (!wst && RODZAJE.indexOf(wybrany) < 0) {
      var pusta = el('option', '', TEKSTY.rodzajBrak);
      pusta.value = '';
      s.appendChild(pusta);
    }
    RODZAJE.forEach(function (t) {
      var op = el('option', '', z.Z.NAZWY_RODZAJOW[t]);
      op.value = t;
      if (wst && !r[t].ok) op.disabled = true;
      s.appendChild(op);
    });
    if (wst && (RODZAJE.indexOf(wybrany) < 0 || !r[wybrany].ok)) wybrany = r.domyslny || '';
    s.value = wybrany;
    o.wartosci.typ = s.value;
  }
  // Program: lista programów z danych (pełna etykieta, Q5; telefon — sam kod, DECYZJE.programKodNaTelefonie); program
  // punktu spoza danych — dodatkowa opcja „{wartość} (zapisany w punkcie)” (RW-12).
  function opcjeProgramu(o) {
    var z = zal(), P = z.D.programy, s = o.pola.program, v = o.wartosci;
    var kod = !DECYZJE.programPelnaEtykieta || o.telefon && DECYZJE.programKodNaTelefonie;
    wypelnij(s, P.map(function (x) { return x.kod; }), P.map(function (x) { return kod ? x.kod : x.etykieta; }), null);
    var extra = v.dodatkowyProgram;
    if (extra && !P.some(function (x) { return x.kod === extra.wartosc; })) {
      var op = el('option', '', extra.etykieta);
      op.value = extra.wartosc;
      s.appendChild(op);
    }
    // Punkt bez programu, którego reguły programu nie ustalą (KR-4: T18 prawie nieosiągalny) — pusta opcja zamiast cichego
    // wyboru pierwszego programu; zapis wymaga wyboru (TEKSTY.programPusty).
    if (!v.program) {
      var brak = el('option', '', TEKSTY.rodzajBrak);
      brak.value = '';
      s.insertBefore(brak, s.firstChild);
    }
    s.value = v.program;
    if (s.value !== v.program && s.options.length) s.selectedIndex = 0;
    v.program = s.value;
  }
  // Preparat: preparaty programu; preparat punktu spoza nich — dodatkowa opcja (RW-12). Wybór: chciany, inaczej preparat
  // domyślny programu, inaczej pierwszy.
  function opcjePreparatu(o, chciany) {
    var z = zal(), s = o.pola.preparat, prog = o.pola.program.value, v = o.wartosci;
    var dane = z.D.programy.filter(function (x) { return x.kod === prog; })[0] || null;
    var leki = dane ? z.Z.preparatyProgramu(z.D, prog) : [];
    wypelnij(s, leki, null, null);
    var extra = v.dodatkowyPreparat;
    if (extra && leki.indexOf(extra.wartosc) < 0) {
      var op = el('option', '', extra.etykieta);
      op.value = extra.wartosc;
      s.appendChild(op);
    }
    var cel = chciany != null && Array.prototype.some.call(s.options, function (x) { return x.value === chciany; }) ? chciany
      : (dane && leki.indexOf(dane.preparatDomyslny) >= 0 ? dane.preparatDomyslny : (s.options[0] ? s.options[0].value : ''));
    s.value = cel;
    v.preparat = s.value;
  }
  function etykietaDawkiZmiany(o) {
    var f = w.VildaGhPunktZWiersza.poleDawki(o.schemat);
    o.dawkaEtykieta.textContent = o.telefon ? (TEKSTY.dawkaKrotko[o.schemat] || f.etykieta) : f.etykieta;
    o.pola.podawana.placeholder = o.telefon ? '' : (o.schemat === 'dobowy' ? TEKSTY.przykladDawkiWstecznej : f.przyklad);
  }

  // Pomiar i wybór z pól okna (napisy; normalizacja przecinka i odmowy — w modelu: pomiarZPol, wyborOkna).
  // Związku z pomiarem nie odtwarzamy z samego wieku, wartości ani daty wizyty.
  // Konieczny jest wybór konkretnego wiersza i zgodność z jego wartościami.
  function przeniesPomiar(cel, pm, wybrany) {
    if (!wybrany || pm.wiekMies !== wybrany.wiekMies || pm.wzrost !== wybrany.wzrost || pm.masa !== wybrany.masa) return;
    if (dzien(wybrany.dateISO)) cel.dateISO = wybrany.dateISO;
    if (typeof wybrany.measurementUid === 'string' && wybrany.measurementUid.trim()) cel.measurementUid = wybrany.measurementUid;
    else if (wybrany.zrodlo === 'wizyta' && wybrany.visitId) cel.measurementUid = 'm-visit-' + wybrany.visitId;
  }
  function pomiarOknaZmiany(o) {
    var pm = pomiarZPol({ lata: o.pola.lata.value, miesiace: o.pola.miesiace.value, wzrost: o.pola.wzrost.value,
      masa: o.pola.masa.value, wiekKostny: o.pola.wiekKostny.value });
    if (o.zHistorii) przeniesPomiar(pm, pm, o.zHistorii);
    var z = o.zWiersza;
    if (z && z.odciskOkna === odciskPomiaruOkna(pm) && z.wiersz?.isConnected) {
      var wybrany = pomiarWierszaKarty(z.wiersz, polaWierszaKarty(z.wiersz));
      if (kluczPomiaru(wybrany) === z.odcisk) przeniesPomiar(pm, pm, wybrany);
    }
    return pm;
  }
  function wyborOknaZmiany(o) {
    return { typ: o.pola.typ.value, program: o.pola.program.value, preparat: o.pola.preparat.value, podawana: o.pola.podawana.value,
      igf1: o.pola.igf1.value, dniIgf: o.pola.dniIgf.value };
  }
  // Szkic punktu do podpowiedzi „Dla … kg to …” i ostrzeżenia Q6: te same reguły co zapis (polaZPodawanej) na liczbach z pól.
  function szkicZmiany(o, pm) {
    var z = zal(), v = liczbaPola(o.pola.podawana.value), typ = o.pola.typ.value;
    if (v == null || !(v > 0) || !pm.kompletny || RODZAJE.indexOf(typ) < 0) return null;
    var r = z.A.polaZPodawanej({ typ: typ, lata: pm.lata, miesiace: pm.miesiace, masa: pm.masa, wzrost: pm.wzrost,
      wiekKostny: pm.wiekKostny == null ? '' : pm.wiekKostny, podawana: v, preparat: o.pola.preparat.value,
      program: o.pola.program.value }, 'wsteczny');
    return r.ok ? { wartosc: v, opis: z.E.opisDawkiPunktu(r.pola) } : null;
  }

  // Jedyny słuchacz pól okna to przechwyt modułu (faza capture na window) — tu przeliczenia okna punktu wstecznego/edycji.
  function syncZmiany(o, cel, odRazu) {
    if (o.zamkniete || !o.pola) return;
    var z = zal(), v = o.wartosci;
    if (cel && cel.dataset && cel.dataset.ghField) {
      cel.removeAttribute('aria-invalid');
      if (cel === o.pola.podawana && cel.value.trim() !== '') v.powodPustej = null;
    }
    if (cel === o.pola.program) {
      o.programZmieniony = true;
      odczytajPola(o);
      opcjePreparatu(o, o.pola.preparat.value);
    }
    // KR-4: punkt bez programu — zmiana preparatu liczy program od nowa (programEdycji, jak ghZmianaPreparatuEdycji
    // monitora), dopóki lekarz sam nie zmienił programu.
    if (cel === o.pola.preparat && o.tryb === 'edycja' && o.punkt && !o.punkt.program && !o.programZmieniony) {
      var naLiscie = punktyOId(o.L0, o.punktId)[0];
      var nowy = naLiscie ? programEdycji(o.L0, naLiscie, o.pola.preparat.value) : '';
      if (nowy && nowy !== o.pola.program.value) {
        var lek = o.pola.preparat.value;
        if (!zal().D.programy.some(function (x) { return x.kod === nowy; })) v.dodatkowyProgram = { wartosc: nowy, etykieta: TEKSTY.zapisanyWPunkcie(nowy) };
        v.program = nowy;
        opcjeProgramu(o);
        opcjePreparatu(o, lek);
      }
    }
    if (cel === o.pola.program || cel === o.pola.preparat) {
      var schemat = z.Z.schematPreparatu(z.E, o.pola.preparat.value);
      if (schemat !== o.schemat) {
        var przed = liczbaPola(o.pola.podawana.value);
        o.pola.podawana.value = '';
        o.komunikatSchematu = typeof z.E.komunikatZmianySchematu === 'function' ? z.E.komunikatZmianySchematu(o.schemat, schemat, przed) : '';
        o.schemat = schemat;
        v.powodPustej = null;
        etykietaDawkiZmiany(o);
      }
    }
    if (cel === o.pola.podawana) o.komunikatSchematu = '';
    odczytajPola(o);
    liniaRodzaju(o, cel === o.pola.typ);
    var pm = pomiarOknaZmiany(o), sz = szkicZmiany(o, pm);
    podpowiedzZmiany(o, sz, pm);
    var ostrz = '';
    if (DECYZJE.ostrzezeniePolaDawki && sz && pm.masa > 0) ostrz = z.E.opisPola(o.pola.preparat.value, sz.wartosc, pm.masa).ostrzezenie || '';
    o.ostrzezenie.textContent = ostrz;
    o.ostrzezenie.hidden = !ostrz;
    ogloszOstrzezenie(o, ostrz, odRazu);
    przyciskiZmiany(o);
  }

  // L 8: linia pod „Rodzaj punktu” w „Edytuj” — Włączenie kursu z innymi punktami zmieniane na Kontynuację (lista z chwili
  // otwarcia okna, o.L0). Ogłoszenie w regionie status przy zmianie pola rodzaju (ogloszenie); znikanie bez ogłoszenia.
  function liniaRodzaju(o, ogloszenie) {
    var p = o.liniaRodzaju;
    if (!p || o.tryb !== 'edycja') return;
    var tekst = o.pola.typ && wlaczenieNaKontynuacje(o.L0, o.punktId, o.pola.typ.value) ? TEKSTY.wlaczenieNaKontynuacje : '';
    if (p.textContent !== tekst) p.textContent = tekst;
    p.hidden = !tekst;
    var live = o.liniaRodzajuLive;
    if (!tekst) { if (live.textContent) live.textContent = ''; return; }
    if (ogloszenie && live.textContent !== tekst) live.textContent = tekst;
  }

  // Podpowiedź pod polami LECZENIE. Wsteczny (R9:110): „Dla {masa} kg to {mg/kg}. Rodzaj sprawdzany według wieku punktu —
  // jak dziś w DocPro.”, bez dawki — „Wpisz dawkę podawaną.” + to samo zdanie; edycja (R10:110): „Dla {masa} kg to {mg/kg}.”,
  // pusta dawka punktu o innym schemacie — T19. Po zmianie schematu — komunikat VildaGhDawka.komunikatZmianySchematu.
  // Telefon (R12, RW-17): bez wyliczenia mg/kg i bez zdania o regule rodzaju (data-gh-hint="mgkg" i vpt-ghp-long w CSS);
  // komunikat zmiany schematu i powód pustej dawki zostają.
  function podpowiedzZmiany(o, sz, pm) {
    var p = o.podpowiedz, wst = o.tryb === 'wsteczny', naKg = sz && sz.opis && sz.opis.naKg ? sz.opis.naKg : '';
    var pusta = o.pola.podawana.value.trim() === '';
    p.replaceChildren();
    function regula() { if (wst) p.append(el('span', 'vpt-ghp-long', ' ' + TEKSTY.regulaRodzaju)); }
    if (o.komunikatSchematu && !sz) { p.dataset.ghHint = 'schemat'; p.textContent = o.komunikatSchematu; return; }
    if (naKg) { p.dataset.ghHint = 'mgkg'; p.append('Dla ' + miara(pm.masa) + ' kg to ' + naKg + '.'); regula(); return; }
    if (pusta) { p.dataset.ghHint = 'powod'; p.append(o.wartosci.powodPustej || TEKSTY.wpiszDawke); regula(); return; }
    p.dataset.ghHint = 'mgkg';
    if (wst) p.append(TEKSTY.regulaRodzaju);
  }

  // Przyciski zapisu aktywne (walidacja przy kliknięciu — KR-11). W trakcie zapisu (kanał „poprawka” zapisuje asynchronicznie)
  // przyciski stopki, X i paska potwierdzenia są nieaktywne przez aria-disabled — klik i Escape nic nie robią (klikOkna,
  // prosbaZamkniecia, klawiszOkna), ale przyciski zostają w kolejności fokusu: fokus nie spada na <body> z przycisku, którym
  // lekarz zapisywał, a czytnik mówi „niedostępny”; przyciski zapisu (i „Usuń punkt” w pasku) z aria-busy. „Usuń punkt”
  // nieaktywny z powodem (o.usuwanie) — disabled jak dotąd.
  // „Usuń punkt” / „Unieważnij punkt” (krok 3, U1): punkt z wcześniejszej wizyty (o.wczesniejszy) — unieważnienie.
  function etykietaUsun(o) {
    if (!o.usun) return;
    var uw = o.wczesniejszy === true, tekst = uw ? TEKSTY.uniewaznijPunkt : TEKSTY.usunPunkt;
    if (o.usun.textContent !== tekst) o.usun.textContent = tekst;
    o.usun.dataset.ghPointDeleteKind = uw ? 'uniewaznienie' : 'usuniecie';
  }
  function przyciskiZmiany(o) {
    var zapis = !!o.zapisywanie;
    if (o.usun) o.usun.disabled = !o.usuwanie.aktywne;
    etykietaUsun(o);
    [o.zapisz, o.kolejny].forEach(function (b) { if (b) b.disabled = false; });
    var x = o.dialog.querySelector('.vpt-ghp-dhead [data-gh-point-action="close"]');
    var pasek = o.pasek ? Array.prototype.slice.call(o.pasek.querySelectorAll('button')) : [];
    // Pola przyczyny w pasku unieważnienia — nieaktywne w czasie zapisu notatki i listy.
    if (o.pasek) Array.prototype.forEach.call(o.pasek.querySelectorAll('input'), function (x) { x.disabled = zapis && !o.czekaNaDane; });
    // Odczyt danych okna (poDanychOkna, o.czekaNaDane) — zamknięcie okna („Anuluj”/„Zamknij” w stopce, X) zostaje aktywne.
    var zamykanie = o.czekaNaDane ? [o.lewy, x] : [];
    [o.zapisz, o.kolejny, o.usun, o.lewy, x].concat(pasek).forEach(function (b) {
      if (!b) return;
      if (zapis && !b.disabled && zamykanie.indexOf(b) < 0) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled');
      // Zajęty: zapis (oba przyciski zapisu, „Usuń punkt” w pasku); prośba o usunięcie czekająca na dane okna — „Usuń punkt”.
      var zajety = zapis && (b === o.zapisz || b === o.kolejny || b.dataset.ghPointAction === 'confirm-delete'
        || b.dataset.ghPointAction === 'confirm-invalidate' || b.dataset.ghPointAction === 'confirm-course'
        || b === o.usun && o.czekaNaDane && (o.rodzajZapisu === 'usuniecie' || o.rodzajZapisu === 'uniewaznienie'));
      if (zajety) b.setAttribute('aria-busy', 'true'); else b.removeAttribute('aria-busy');
    });
  }

  // Odmowa w oknie: jeden komunikat (o.alert), status po zapisie znika (KR-18d), pola z odmowy — aria-invalid (wszystkie
  // złe pola naraz, KR-11). Odmowa operacji usunięcia (o.rodzajZapisu — prośba o usunięcie i potwierdzenie, oba kanały, każda
  // warstwa: tożsamość, moduły, model, zapis) — tekst przez tekstUsuniecia: zawsze „Nie usunięto:” (decyzja P-7, A6).
  function odmowaZmiany(o, r) {
    o.gotowe.textContent = '';
    if (o.pola) POLA_ZMIANY.forEach(function (k) { if (o.pola[k]) o.pola[k].removeAttribute('aria-invalid'); });
    ((r && r.pola) || []).forEach(function (k) { if (o.pola && o.pola[k]) o.pola[k].setAttribute('aria-invalid', 'true'); });
    var tekst = r && r.komunikat ? r.komunikat : TEKSTY.poprawkaBlad;
    tekst = o.rodzajZapisu === 'usuniecie' ? tekstUsuniecia(tekst)
      : (o.rodzajZapisu === 'uniewaznienie' ? tekstUniewaznienia(tekst) : tekst);
    // O 1–3: odmowa po cofnięciu notatek tej próby (odmowaPoNotatkach) — dopisek o Notatkach.
    if (r && r.cofniecie) tekst = tekstPoCofnieciu(tekst, r.cofniecie);
    ustawAlert(o, tekst);
    przyciskiZmiany(o);
  }
  // Komunikat odmowy w oknie punktu wstecznego i edycji: region alert (o.alert). Po przebudowie okna (zmiana szerokości)
  // komunikat już dostarczony stoi w tym samym miejscu, ale w elemencie bez roli — widoczny, a czytnik nie ogłasza go drugi
  // raz. Kolejny komunikat (albo wyczyszczenie) przywraca rolę alert: region pusty, tekst w następnej klatce — czytnik go
  // ogłosi (wzorzec oglos); o.alertCzeka — tekst czekający na tę klatkę.
  function alertOkna(o) { return o.alertCzeka ? o.alertCzeka.tekst : (o.alert ? o.alert.textContent : ''); }
  function ustawAlert(o, tekst) {
    var a = o.alert;
    o.alertCzeka = null;
    if (a.getAttribute('role') === 'alert') { a.textContent = tekst || ''; return; }
    a.textContent = '';
    a.setAttribute('role', 'alert');
    if (!tekst) return;
    var czeka = o.alertCzeka = { tekst: tekst };
    nastepnaKlatka(function () {
      if (o.zamkniete || o.alert !== a || o.alertCzeka !== czeka) return;
      o.alertCzeka = null;
      a.textContent = tekst;
    });
  }

  // Odmowa zapisu albo usunięcia w oknie (oba kanały): pasek potwierdzenia usunięcia znika razem z przyciskiem, który miał
  // fokus — fokus wraca na „Usuń punkt” w stopce (jak odmowaPoprawki), a nie spada na <body> poza oknem modalnym (WCAG 2.4.3).
  function odmowaWOknie(o, r) {
    var bylPasek = o.potwierdzenie;
    if (bylPasek) ukryjPasek(o, false);
    odmowaZmiany(o, r);
    if (bylPasek && !o.zamkniete && o.usun && o.usun.isConnected && !o.usun.disabled) o.usun.focus({ preventScroll: true });
  }

  // Przebudowa okna przy zmianie szerokości (telefon ↔ komputer, np. obrót telefonu) z zachowaniem: wartości pól, potwierdzenia
  // usunięcia, złych pól (aria-invalid, KR-11), komunikatu odmowy (bez ponownego ogłoszenia — alertOkna), statusu i ostrzeżenia
  // pod dawką (bez ponownego ogłoszenia) oraz fokusu: pole (data-gh-field), przycisk (data-gh-point-action — ten sam albo,
  // gdy w nowym układzie go nie widać, pierwszy widoczny z tą akcją), nagłówek okna; inaczej fokus jak po otwarciu.
  function przebudujOkno(o) {
    if (o.zamkniete || o.zapisywanie || okno !== o || telefon() === o.telefon) return;
    if (o.tryb === 'kurs-wcz') { przebudujOknoKursu(o); return; }
    if (o.tryb === 'laczenie') {
      // WK 4: wybór zostaje (o.wybor); fokus — na wybranym punkcie albo na tym samym przycisku stopki, inaczej nagłówek.
      var a0 = d.activeElement, akcja0 = a0 && o.dialog.contains(a0) && a0.dataset ? a0.dataset.ghPointAction || null : null;
      var naRadiu = !!(a0 && o.dialog.contains(a0) && a0.dataset && a0.dataset.ghMergeChoice != null);
      var alert0 = alertOkna(o), dostarczony0 = !o.alertCzeka;
      zbudujOknoLaczenia(o);
      if (alert0 && dostarczony0) o.alert.removeAttribute('role');
      if (alert0) o.alert.textContent = alert0;
      var cel0 = naRadiu ? (o.radia.filter(function (r) { return r.checked; })[0] || o.radia[0])
        : (akcja0 ? o.dialog.querySelector('.vpt-ghp-dfoot [data-gh-point-action="' + akcja0 + '"]') : null);
      if (cel0) cel0.focus({ preventScroll: true }); else fokusOkna(o);
      return;
    }
    odczytajPola(o);
    var a = d.activeElement, wOknie = !!a && a !== o.dialog && o.dialog.contains(a);
    var pole = wOknie && a.dataset ? a.dataset.ghField || null : null;
    var akcja = wOknie && !pole && a.dataset ? a.dataset.ghPointAction || null : null;
    var indeks = akcja ? przyciskiOkna(o, akcja, false).indexOf(a) : -1, naglowek = wOknie && a.tagName === 'H2';
    var alert = alertOkna(o), alertDostarczony = !o.alertCzeka, status = o.gotowe.textContent;
    var zle = POLA_ZMIANY.filter(function (k) { return o.pola[k] && o.pola[k].getAttribute('aria-invalid') === 'true'; });
    o.ostrzezenieDostarczone = o.ostrzezenieLive ? o.ostrzezenieLive.textContent : '';
    zbudujOknoZmiany(o);
    o.ostrzezenieDostarczone = '';
    // Komunikat dostarczony — bez roli (nie drugi raz); jeszcze niedostarczony (czekał na klatkę) — w regionie alert.
    if (alert && alertDostarczony) o.alert.removeAttribute('role');
    if (alert) o.alert.textContent = alert;
    zle.forEach(function (k) { if (o.pola[k]) o.pola[k].setAttribute('aria-invalid', 'true'); });
    if (status) wpiszStatus(o.gotowe, status, false);
    var cel = null;
    if (pole && o.pola[pole]) cel = o.pola[pole];
    else if (akcja) {
      var widoczne = przyciskiOkna(o, akcja, true), wszystkie = przyciskiOkna(o, akcja, false);
      cel = indeks >= 0 && widoczne.indexOf(wszystkie[indeks]) >= 0 ? wszystkie[indeks] : (widoczne[0] || null);
    } else if (naglowek) cel = o.dialog.querySelector('h2');
    if (!cel && o.potwierdzenie && o.pasek) cel = o.pasek.querySelector('[data-gh-point-action="cancel-delete"]');
    if (cel) cel.focus({ preventScroll: true });
    else fokusOkna(o);
  }
  // Przyciski okna z akcją (porównanie dataset, bez budowania selektora z napisu); widoczne — tylko widoczne i aktywne.
  function przyciskiOkna(o, akcja, widoczne) {
    return Array.prototype.filter.call(o.dialog.querySelectorAll('[data-gh-point-action]'), function (x) {
      return x.dataset.ghPointAction === akcja && (!widoczne || !x.disabled && x.getClientRects().length > 0);
    });
  }

  // „Wybierz z historii pomiarów” (decyzje właściciela P-1, P-2): lista pod nagłówkiem „Pomiar” (telefon — w arkuszu, pod
  // przyciskiem), w obu kanałach. Wiersze wyłącznie z ZAPISANYCH wizyt pacjenta okna: getPatientVisits(K.pid) → wierszeHistorii
  // (wiersze tego pacjenta, pomiary wizyt i wiersze karty zaawansowanej najnowszej wizyty, bez luster punktów) z listą punktów
  // okna (po zmianach z tego okna) — najnowsze na górze; miesiąc wieku z punktem: wiersz widoczny, nieaktywny, z dopiskiem.
  // Tożsamość przy otwarciu listy, po odczycie i przy wyborze (G7); wiersze żyją tylko w obiekcie okna, dopóki lista jest
  // rozwinięta. Odczyt niezależny od formularza.
  function tozsamoscHistorii(o) {
    try { if (o.zamkniete || okno !== o || !o.ctx.isCurrent()) return false; } catch (e) { return false; }
    return tenSamPacjent(o.K, true);
  }
  function historiaPomiarow(o, kontener) {
    var n = ++o.historiaOdczyt, K = o.K;
    o.historiaWiersze = null;
    kontener.replaceChildren();
    if (!tozsamoscHistorii(o)) return;
    kontener.setAttribute('aria-busy', 'true');
    Promise.resolve().then(function () { return K.vault.getPatientVisits(K.pid); }).then(function (rows) { return rows; }, function () { return null; })
      .then(function (rows) {
        // Po odczycie: inna lista (zwinięta, przebudowana, nowy odczyt) albo tożsamość nieaktualna — porzucenie bez DOM.
        if (n !== o.historiaOdczyt || !o.historia || o.historiaLista !== kontener || !tozsamoscHistorii(o)) return;
        kontener.removeAttribute('aria-busy');
        // Błąd odczytu (albo odczyt bez listy wizyt) — null: własny tekst, nie „Brak zapisanych pomiarów do wyboru.”.
        var wiersze = null;
        if (Array.isArray(rows)) { try { wiersze = wierszeHistorii(rows, K.pid, o.lista); } catch (e) { wiersze = null; } }
        pokazHistorie(o, kontener, wiersze);
      });
  }
  function pokazHistorie(o, kontener, wiersze) {
    o.historiaWiersze = wiersze || [];
    // Odczyt nieudany: tekst błędu (ponowienie — zwinięcie i rozwinięcie listy); brak pomiarów — tekst P-1.
    if (!wiersze) { kontener.replaceChildren(el('p', 'vpt-ghp-history-empty', TEKSTY.bladHistorii)); return; }
    if (!wiersze.length) { kontener.replaceChildren(el('p', 'vpt-ghp-history-empty', TEKSTY.brakHistorii)); return; }
    var lista = el('ul', 'vpt-ghp-history-list');
    lista.setAttribute('role', 'list');
    lista.setAttribute('aria-label', TEKSTY.zHistorii);
    wiersze.forEach(function (x, i) {
      var li = el('li', 'vpt-ghp-history-item'), b = el('button', 'vpt-ghp-history-row', x.tekst);
      b.type = 'button'; b.dataset.ghPointAction = 'history-pick'; b.dataset.ghHistoryIndex = String(i);
      li.appendChild(b);
      if (x.zajety) {
        // Zajęty miesiąc wieku (decyzja 4): wiersz widoczny, nieaktywny, z dopiskiem (opis przycisku).
        b.disabled = true;
        var dlaczego = el('span', 'vpt-ghp-history-why', x.powod);
        dlaczego.id = 'vptGhp-' + o.id + '-historia-' + i;
        b.setAttribute('aria-describedby', dlaczego.id);
        li.classList.add('is-taken');
        li.appendChild(dlaczego);
      }
      lista.appendChild(li);
    });
    kontener.replaceChildren(lista);
  }
  function przelaczHistorie(o) {
    if (!o.historiaLista) return;
    o.historia = !o.historia;
    var b = o.dialog.querySelector('[data-gh-point-action="history"]');
    if (b) b.setAttribute('aria-expanded', String(o.historia));
    o.historiaLista.hidden = !o.historia;
    if (o.historia) { historiaPomiarow(o, o.historiaLista); return; }
    o.historiaOdczyt += 1; o.historiaWiersze = null;
    o.historiaLista.removeAttribute('aria-busy');
    o.historiaLista.replaceChildren();
  }
  // Wybór wiersza: tożsamość i zajęty miesiąc sprawdzane od nowa; wartości trafiają do pól pomiaru (dalej edytowalne; wiek
  // kostny tylko z badania z miesiąca wiersza, inaczej puste), lista się zwija, fokus na pierwszym polu pomiaru. Zapis i tak
  // przechodzi przez pomiarZPol i ocenę modelu.
  function wybierzZHistorii(o, b) {
    var x = o.historiaWiersze ? o.historiaWiersze[Number(b.dataset.ghHistoryIndex)] : null;
    if (!x || x.zajety || o.zapisywanie || o.potwierdzenie || !tozsamoscHistorii(o)) return;
    if (w.VildaGhPunktZWiersza.zajetyMiesiac(obiekty(o.lista), x.wiekMies) || punktPomiaru(o.lista, x.measurementUid)) return;
    o.zHistorii = x;
    o.zWiersza = null;
    POLA_POMIARU_OKNA.forEach(function (k) {
      o.pola[k].value = x.pola[k] == null ? '' : String(x.pola[k]);
      o.pola[k].removeAttribute('aria-invalid');
    });
    o.dirty = true;
    ustawAlert(o, '');
    przelaczHistorie(o);
    odczytajPola(o);
    syncZmiany(o, null);
    o.pola.lata.focus({ preventScroll: true });
  }

  // ---- dane okna do reguł 10 A i 12 A (decyzje właściciela 2026-12-04) ----
  // Zapisane wizyty pacjenta okna: getPatientVisits(K.pid) przy otwarciu okna (oba kanały), każdy wiersz wierszPacjenta;
  // po odczycie tożsamość jak historia (okno bieżące, Karta aktualna, ten sam pacjent karty, panel, sejf, konto i sesja) —
  // inaczej wynik porzucony. o.dane: { stan: 'czeka' | 'ok' | 'blad', wizyty, obietnica } (obietnica: true — odczyt
  // zastosowany, false — porzucony). Wiersze żyją tylko w obiekcie okna.
  function wczytajDaneOkna(o) {
    var K = o.K, dane = { stan: 'czeka', wizyty: null, obietnica: null };
    o.daneOdczyt += 1;
    o.dane = dane;
    dane.obietnica = Promise.resolve().then(function () { return K.vault.getPatientVisits(K.pid); })
      .then(function (rows) { return rows; }, function () { return null; })
      .then(function (rows) {
        if (o.dane !== dane || !tozsamoscHistorii(o)) return false;
        if (!Array.isArray(rows)) { dane.stan = 'blad'; return true; }
        dane.wizyty = rows.filter(function (r) { return wierszPacjenta(r, K.pid); });
        dane.stan = 'ok';
        ustalWczesniejszy(o);
        return true;
      });
    return dane.obietnica;
  }
  // Krok 3: punkt okna edycji z wcześniejszej wizyty — z zapisanych wizyt okna (o.dane; rozstrzyga etykietę przycisku
  // i rodzaj paska). Poza otwartą wizytą i przy wyłączonej decyzji — zawsze false (usuwanie jak w kroku 2).
  function ustalWczesniejszy(o) {
    if (o.tryb !== 'edycja' || o.K.kanal !== 'wizyta' || !DECYZJE.uniewaznianieWczesniejszych) { o.wczesniejszy = false; return false; }
    if (!o.dane || o.dane.stan !== 'ok') return o.wczesniejszy;
    o.wczesniejszy = wczesniejszePunkty(o.dane.wizyty, o.K.pid, o.K.visitId, o.L0).indexOf(o.punktId) >= 0;
    if (!o.zamkniete && !o.potwierdzenie) etykietaUsun(o);
    return o.wczesniejszy;
  }
  // Działanie okna, które potrzebuje danych (zapis w kanale „wizyta”, prośba o usunięcie): dane gotowe — od razu; w drodze
  // albo po błędzie odczytu (wtedy odczyt od nowa) — przyciski zapisu z aria-busy (o.zapisywanie) do końca odczytu, potem
  // `dalej` (samo sprawdza tożsamość okna synchronicznie przed zapisem). Odczyt porzucony (tożsamość nieaktualna) — okno
  // zamyka się bez słowa jak przy 'obcy'; błąd odczytu — odmowa TEKSTY.bladHistorii (usunięcie: „Nie usunięto: …”).
  // W czasie odczytu nic nie jest w drodze do sejfu (o.czekaNaDane): Esc, „Anuluj”, X, klik w tło i prośba gospodarza
  // zamykają okno jak zwykle (prosbaZamkniecia, klawiszOkna; przyciskiZmiany zostawia je aktywne) — czekające działanie
  // przepada. Zmiana szerokości w czasie odczytu (przebudujOkno pomija ją przy o.zapisywanie) — przebudowa po odczycie,
  // przed `dalej`.
  function poDanychOkna(o, dalej) {
    if (o.dane?.stan === 'ok' && wymagaOdczytuPomiaru(o)) wczytajDaneOkna(o);
    if (o.dane && o.dane.stan === 'ok') { dalej(); return; }
    var obietnica = o.dane && o.dane.stan === 'czeka' ? o.dane.obietnica : wczytajDaneOkna(o), dane = o.dane;
    // o.czekaNaDane: nic nie jest w drodze do sejfu — zamknięcie okna przez gospodarza w tej chwili nie jest przerwanym
    // zapisem poprawki (zamknijOkno, ustalPrzerwana).
    o.zapisywanie = true; o.czekaNaDane = true; przyciskiZmiany(o);
    obietnica.then(function (zastosowany) {
      if (o.zamkniete || okno !== o) return;
      o.zapisywanie = false; o.czekaNaDane = false; przyciskiZmiany(o);
      if (!zastosowany || o.dane !== dane) { zamknijWymuszone(o, false, true); return; }
      przebudujOkno(o);
      if (dane.stan !== 'ok') { odmowaWOknie(o, { komunikat: TEKSTY.bladHistorii, pola: [] }); return; }
      dalej();
    });
  }
  // Wiersz tabeli spożycia (#intakeMeasurements) jako wiersz historii: miesiąc wieku z pól lat i miesięcy, wzrost, masa,
  // identyfikator punktu (data-gh-id) i blokada (pomiar otwartej wizyty — data-locked).
  function wierszTabeliSpozycia(el) {
    function v(sel) { var x = el.querySelector(sel); return x ? x.value : ''; }
    var lata = liczbaPola(v('.intake-ageY')), mies = liczbaPola(v('.intake-ageM'));
    var m = lata == null ? (mies == null ? null : Math.round(mies)) : Math.round(lata * 12 + (mies == null ? 0 : mies));
    return { el: el, ageMonths: m, height: v('.intake-ht'), weight: v('.intake-wt'), ghId: el.getAttribute('data-gh-id') || '',
      uid: el.dataset?.measurementUid, dateISO: el.dataset?.measurementDate,
      zablokowany: !!(el.dataset && el.dataset.locked === 'true') };
  }
  function wierszeTabeli(selektor, opis) {
    try { return Array.prototype.map.call(d.querySelectorAll(selektor), opis); } catch (e) { return []; }
  }
  // Wiersze bieżącej karty „Zaawansowane obliczenia wzrostowe” jako wiersze historii (decyzja właściciela 5A13 12): bez
  // wierszy punktów GH (ghSync prawdziwe — jak w wierszeHistorii i normalizatorach aplikacji — albo ghId) i bez wierszy bez
  // wieku; { ageMonths, height, weight, ghId: '', zablokowany: false } (wzrost i masa jak w wierszu — pomiarWierszaHistorii
  // bierze tylko dodatnie). Funkcja czysta (testy jednostkowe).
  function wierszeKartyStartu(wiersze) {
    return (Array.isArray(wiersze) ? wiersze : []).filter(function (r) {
      return Object(r) === r && !r.ghSync && pustePole(r.ghId) && pomiarWierszaHistorii(r).m != null;
    }).map(function (r) {
      return { ageMonths: pomiarWierszaHistorii(r).m, height: r.height, weight: r.weight, ghId: '', zablokowany: false };
    });
  }
  // Wiersz karty „Zaawansowane obliczenia wzrostowe” (#advMeasurements) z pól — zapas, gdy nie ma kolektora aplikacji:
  // miesiąc wieku jak collectAdvancedMeasurements (Math.round((lata + miesiące / 12) · 12); bez obu pól — bez wieku).
  function wierszKartyZaawansowanej(el) {
    function v(sel) { var x = el.querySelector(sel); return x ? x.value : ''; }
    var lata = liczbaPola(v('.adv-age-years')), mies = liczbaPola(v('.adv-age-months'));
    return { ageMonths: lata == null && mies == null ? null : Math.round(((lata || 0) + (mies || 0) / 12) * 12),
      height: v('.adv-height'), weight: v('.adv-weight'), ghSync: el.getAttribute('data-gh-sync') === 'true',
      ghId: el.getAttribute('data-gh-id') || '' };
  }
  // Bieżąca karta „Zaawansowane obliczenia wzrostowe” na Starcie (kanał „wizyta”, 5A13 12) — tak, jak jest teraz (po
  // „Zastosuj dane”, poprawie albo usunięciu wiersza), zanim wizyta się zapisze. Źródło: kolektor aplikacji
  // collectAdvancedMeasurements(false) (app.js) — ten sam, którym zapis wizyty buduje advanced.data.measurements (te same
  // wiersze i miesiąc wieku, pomija wiersze bez wieku i bloki dziennika otyłości, zwinięta historia nie usuwa wierszy);
  // bez niego pola wierszy '#advMeasurements .measure-row'. Dokument bez karty (Karta bez Startu) albo błąd odczytu —
  // null: zapisane wiersze karty zostają (najwyżej fałszywa odmowa, nigdy fałszywa zgoda). Tylko odczyt.
  function kartaStartu() {
    try {
      if (!d.getElementById('advMeasurements')) return null;
      var wiersze = typeof w.collectAdvancedMeasurements === 'function' ? w.collectAdvancedMeasurements(false)
        : Array.prototype.map.call(d.querySelectorAll('#advMeasurements .measure-row'), wierszKartyZaawansowanej);
      return Array.isArray(wiersze) ? wierszeKartyStartu(wiersze) : null;
    } catch (e) { return null; }
  }
  // Wizyty, których zapisane wiersze karty zaawansowanej zastępuje bieżąca karta Startu (pominietyWiersz, 5A13 12): ta
  // wizyta, a w nowej wizycie także jej wizyta źródłowa (stanWizyty: sourceSnapshotId — wiersz o.dane.wizyty o tym
  // snapshotId; nowa wizyta zaczyna od jej karty — profileDraft w vilda_home_encounter.js). Inna wizyta (np. nowsza,
  // zapisana na innym urządzeniu) — nie: jej wiersze karty zostają kandydatami 12 A.
  function kartaWizytOkna(o) {
    var K = o.K, out = [K.visitId], st = stanWizyty(K.pid);
    if (st && st.mode === 'new' && st.visitId === K.visitId && st.sourceSnapshotId && o.dane && Array.isArray(o.dane.wizyty)) {
      o.dane.wizyty.forEach(function (row) {
        if (row && row.snapshotId === st.sourceSnapshotId && row.visitId != null && out.indexOf(row.visitId) < 0) out.push(row.visitId);
      });
    }
    return out;
  }
  // Historia spożycia jest oddzielna od ręcznych pomiarów PRO.
  function daneStartu() {
    return { dom: wierszeTabeli('#intakeMeasurements .measure-row-intake', wierszTabeliSpozycia),
      intake: Array.isArray(w.intakeHistory) ? w.intakeHistory : null };
  }
  // Kontekst danych reguł 10 A i 12 A w kanale „wizyta” (kolizjaPomiaru, prawdziwyPomiar): lista historii z zapisanych wizyt
  // (o.dane), z pominięciem zapisanego wiersza otwartej wizyty (pominWizyte — jego pomiar zastępuje pomiar z formularza),
  // bieżąca karta „Zaawansowane obliczenia wzrostowe” na Starcie (kartaBiezaca — zastępuje zapisane wiersze karty wizyt
  // z kartaWizyt, decyzja właściciela 5A13 12), pomiar otwartej wizyty z formularza (pomiarWizyty) i wiersze okna Startu
  // (daneStartu). Bramką jest gotowy formularz tej wizyty (pm.gotowy, jak startGotowy): w trakcie odtwarzania, zapisu
  // i synchronizacji kartaBiezaca = null — zapisane wiersze karty liczą się jak dotąd (najwyżej fałszywa odmowa).
  // startGotowy — formularz otwartej wizyty gotowy i należący do tej wizyty (pomiarWizyty: gotowość zapisu, bez odtwarzania
  // stanu, snap.visit.visitId === K.visitId); bez tego dane okna Startu nie są zmieniane (lustraWizyty) ani opisywane
  // w pasku potwierdzenia (kopiaZnikaPrzyUsunieciu).
  function daneKanaluWizyty(o, lista) {
    var K = o.K, start = daneStartu(), pm = pomiarWizyty(K.visitId);
    return { historia: wierszeHistorii(o.dane && o.dane.wizyty, K.pid, lista), pominWizyte: K.visitId,
      kartaBiezaca: pm && pm.gotowy ? kartaStartu() : null, kartaWizyt: kartaWizytOkna(o),
      pomiarOtwartej: pm && pm.gotowy && pm.kompletny ? pm : null, startGotowy: !!(pm && pm.gotowy),
      wiersze: start.dom.concat(start.intake || []) };
  }
  // Ta sama reguła w formularzu i w zapisanej wizycie.
  function planyStartu(start, zmiana) {
    var pz = punktyZmiany(zmiana);
    return [start.dom, start.intake].map(function (t) {
      return pz && t ? planKopii(t, { stary: pz.stary, nowy: pz.nowy, prawdziwy: zmiana.prawdziwy }) : [];
    });
  }
  // Wartości wiersza tabeli spożycia jak po wpisaniu (zdarzenia input i change — przeliczenie spożycia i tożsamość lustra
  // aplikacji; wzorzec sondy K0): lata, miesiące, wzrost, masa z kropką dziesiętną.
  function ustawWierszSpozycia(el, wartosci) {
    [['.intake-ageY', String(Math.floor(wartosci.ageMonths / 12))], ['.intake-ageM', String(wartosci.ageMonths % 12)],
      ['.intake-ht', String(wartosci.height)], ['.intake-wt', String(wartosci.weight)]].forEach(function (x) {
      var pole = el.querySelector(x[0]);
      if (!pole || pole.value === x[1]) return;
      pole.value = x[1];
      ['input', 'change'].forEach(function (typ) { pole.dispatchEvent(new w.Event(typ, { bubbles: true })); });
    });
  }
  // Tablica okna Startu według planu — w miejscu (ten sam obiekt czyta zapis wizyty).
  function planWMiejscu(t, plan) {
    var nowe = zastosujPlan(t, plan);
    t.length = 0;
    nowe.forEach(function (r) { t.push(r); });
  }
  // Kopie pomiaru punktu w kanale „wizyta” (10 A): wołane w kroku zapisu zmiany, SYNCHRONICZNIE zaraz po VildaGhPunkty.zapisz
  // i mostku do karty zaawansowanej — po tożsamości okna z początku tego kroku (pacjent Karty, panel, sejf, wiązanie wizyty),
  // bez await. zmiana: { rodzaj, przed — lista robocza przed zmianą, po, punkt — zmieniony albo usunięty, prawdziwy }.
  // Wiersze tabeli spożycia (zmiana — wartości ze zdarzeniami, usunięcie — wiersz znika, 'odepnij' — bez znaczników
  // data-gh-id i data-gh-sync: prawdziwy pomiar zostaje jako zwykły, blokadę pól zdejmuje P-GH-BLOKADA aplikacji),
  // window.intakeHistory w miejscu według planKopii. zmiana.startGotowy —
  // formularz gotowy i należący do wizyty okna (daneKanaluWizyty), inaczej bez zmian
  // (obrona w głąb: dane okna Startu nie niosą identyfikatora pacjenta ani wizyty). Wynik: true — któraś kopia zniknęła.
  function lustraWizyty(zmiana) {
    if (!zmiana || zmiana.startGotowy !== true) return false;
    var start = daneStartu(), plany = planyStartu(start, zmiana);
    plany[0].forEach(function (x) {
      var r = start.dom[x.indeks];
      if (x.akcja === 'usun') { if (r.el.parentNode) r.el.parentNode.removeChild(r.el); }
      else if (x.akcja === 'odepnij') { r.el.removeAttribute('data-gh-id'); r.el.removeAttribute('data-gh-sync'); }
      else ustawWierszSpozycia(r.el, x.wartosci);
    });
    if (plany[1].length) planWMiejscu(start.intake, plany[1]);
    return usuwaKopie(plany);
  }

  function odpinanePomiaryWizyt(o, przed, po) {
    const macierzyste = d.querySelectorAll('#advMeasurements .measure-row[data-measurement-uid]');
    const zajete = new Set(Array.from(macierzyste).filter(row => !row.dataset.ghId && row.dataset.ghSync !== 'true')
      .map(row => row.dataset.measurementUid));
    return pomiaryPoOdpieciuGH(o.K, o.dane?.wizyty, przed, po, zajete);
  }

  // Zapis okna jest synchroniczny. Wyłącznie przed przywróceniem
  // potwierdzonego pomiaru trzeba odczytać jego wizytę ponownie,
  // bo mogła zostać poprawiona lub usunięta w drugiej karcie.
  function wymagaOdczytuPomiaru(o) {
    if (o.K.kanal !== 'wizyta' || !w.VildaGrowthMode?.pro() || !gotoweModuly()) return false;
    if (o.tryb !== 'laczenie' && (o.tryb !== 'edycja' || !o.potwierdzenie && o.rodzajZapisu !== 'edycja')) return false;
    if (!o.dane.wizyty.some(r => r.visitId !== o.K.visitId && r.payload?.ghTherapyPoints?.length)) return false;
    const plan = o.tryb === 'laczenie' ? ocenLaczenieOkna(o)
      : o.potwierdzenie && o.pasekRodzaj === 'kurs' ? ocenKursuOkna(o)
      : ocenOperacji(o.L0, operacjaOkna(o, o.rodzajZapisu), 'wizyta');
    return plan.ok && !plan.bezZmian && odpinanePomiaryWizyt(o, plan.przed || o.L0, plan.lista).length > 0;
  }

  function zachowajPomiaryWizyt(o, dane, przed, po) {
    if (!dane.startGotowy || !w.VildaGrowthMode?.pro() || o.tryb === 'wsteczny') return;
    const pomiary = odpinanePomiaryWizyt(o, przed, po);
    for (const wpis of pomiary) {
      const row = w.addAdvMeasurementRow({skipInitialRecalc:true});
      w.VildaDataImportExport.mountManualMeasurementMetadata(row, wpis);
      const pola = {'.adv-age-years': Math.floor(wpis.ageMonths / 12), '.adv-age-months': wpis.ageMonths % 12,
        '.adv-height': wpis.height, '.adv-weight': wpis.weight, '.adv-bone-age': wpis.boneAgeYears,
        '.adv-arrow-comment': wpis.arrowComment};
      for (const [selector, value] of Object.entries(pola)) {
        const field = row.querySelector(selector);
        if (field && value != null) field.value = String(value);
      }
      const arrow = row.querySelector('.adv-arrow-enable');
      if (arrow) arrow.checked = !!wpis.arrowEnabled;
    }
    if (pomiary.length) w.calculateGrowthAdvanced();
  }

  // Wiek kostny zmieniony w oknie punktu w otwartej wizycie (kostnyWiersza). Zdarzenia jak przy wpisaniu w polu wiersza.
  function kostnyWierszaWizyty(dane, przed, nowy) {
    if (!dane.startGotowy || w.VildaGrowthHistory?.pending?.()) return;
    const karty = wierszeTabeli('#advMeasurements .measure-row', el => el)
      .filter(el => !el.dataset.ghId && el.dataset.ghSync !== 'true');
    const zmiana = kostnyWiersza(przed, nowy, karty.map(el => {
      const p = polaWierszaKarty(el), lata = liczbaPola(p.lata), mies = liczbaPola(p.miesiace);
      return { uid: el.dataset.measurementUid, dateISO: el.dataset.measurementDate,
        ageMonths: lata == null && mies == null ? null : Math.round((lata || 0) * 12 + (mies || 0)),
        height: liczbaPola(p.wzrost), weight: liczbaPola(p.masa), boneAgeYears: liczbaPola(p.wiekKostny) };
    }));
    const pole = zmiana && karty[zmiana.indeks].querySelector('.adv-bone-age');
    if (!pole) return;
    pole.value = zmiana.wiekKostny == null ? '' : String(zmiana.wiekKostny);
    for (const typ of ['input', 'change']) pole.dispatchEvent(new w.Event(typ, { bubbles: true }));
  }

  // ---- poprawka D (decyzje właściciela 5A13 4–11, 2026-12-14; plansza 5A10): wiersz ręczny Startu po zapisie punktu ----
  // „Dodaj punkt GH w Karcie pacjenta” przy wierszu ręcznym karty „Zaawansowane obliczenia wzrostowe” otwiera tu okno punktu
  // wstecznego z pomiarem wiersza. Po udanym zapisie punktu ten DOKŁADNIE wiersz znika razem z kopią w tabeli spożycia (te
  // same funkcje aplikacji co panel D8, vilda_gh_punkt_z_wiersza.js — bez gołego removeChild), a mostek pokazuje w jego
  // miejscu wiersz punktu GH: w zapisie wizyty pomiar jest raz. Wiersz zostaje (dzisiejszy stan, pomiar nigdy zero razy):
  // odmowa, błąd zapisu listy, zamknięte okno, jakakolwiek zmiana wieku, wzrostu, masy albo wieku kostnego w oknie (decyzja 7;
  // po przeglądzie: odcisk pól okna z chwili otwarcia, bez tolerancji), strzałka na wykresie (decyzja 6), wiersz zmieniony od
  // kliknięcia, wiersz GH, inna wizyta, formularz wizyty niegotowy, brak funkcji aplikacji (pliki różnych wersji). Drugi
  // identyczny wiersz zostaje (decyzja 8). Punkt dodany w Karcie bez przycisku ze Startu — bez zmian (decyzja 5); tak samo
  // kolejny punkt po „Zapisz i dodaj kolejny” (znacznik zużywa pierwszy zapisany punkt okna, plansza 5A10: „tylko punkt
  // otwarty przyciskiem”).

  // Wiersz źródłowy z argumentu otworzWsteczny (zrodlo: { wiersz, visitId } ze Startu): ten sam element (tylko w pamięci,
  // bez zapisu), wizyta kliknięcia i odcisk pomiaru z chwili kliknięcia — kluczPomiaru z napisów pól wiersza (pomiar — te
  // same napisy, które przyszły ze Startu, przed polaPomiaru; świeżość jak w D8). Bez elementu albo wizyty — null.
  function pomiarWierszaKarty(el, pola) {
    return w.VildaGhPunktZWiersza.pomiarWiersza(Object.assign({}, pola, {
      dateISO: el.dataset?.measurementDate, measurementUid: el.dataset?.measurementUid
    }));
  }
  function wierszZrodlowy(pomiar, zrodlo) {
    if (!zrodlo || !zrodlo.wiersz || zrodlo.wiersz.nodeType !== 1 || !zrodlo.visitId) return null;
    var p = Object(pomiar) === pomiar ? pomiar : {};
    var surowe = { lata: p.lata, miesiace: p.miesiace, wzrost: p.wzrost, masa: p.masa, wiekKostny: p.wiekKostny };
    return { wiersz: zrodlo.wiersz, visitId: String(zrodlo.visitId), odcisk: kluczPomiaru(pomiarWierszaKarty(zrodlo.wiersz, surowe)) };
  }
  // Pomiar pól okna jako liczby (wynik pomiarZPol): wiek w latach i miesiącach (puste miesiące = 0), wzrost, masa i wiek
  // kostny (puste = null). Napis nieczytelny w którymś polu — null (taki pomiar nigdy nie jest „tym samym”).
  function odciskPomiaruOkna(pm) {
    if (Object(pm) !== pm || Array.isArray(pm.niepoprawne) && pm.niepoprawne.length) return null;
    return JSON.stringify([pm.lata, pm.miesiace, pm.wzrost, pm.masa, pm.wiekKostny]);
  }
  // Znacznik wiersza źródłowego dla okna (otworzZmiane): tylko punkt wsteczny w kanale „wizyta” i ta sama wizyta co przy
  // kliknięciu (K.visitId okna = visitId z chwili kliknięcia); inaczej null — okno działa jak dotąd i nic nie usuwa.
  // odciskOkna (po przeglądzie, decyzja 5A13 7) — pomiar, którym okno startuje (pomiar wiersza po polaPomiaru: wiek, wzrost,
  // masa, wiek kostny); zapis porównuje z nim pomiar, z którego powstał punkt (usunWierszZrodlowy). Funkcja czysta.
  function znacznikOkna(tryb, K, zWiersza, pomiar) {
    if (tryb !== 'wsteczny' || Object(K) !== K || K.kanal !== 'wizyta' || !zWiersza || !zWiersza.wiersz || !zWiersza.visitId
      || zWiersza.visitId !== K.visitId || Object(pomiar) !== pomiar) return null;
    // Błąd w module pomiaru nie może zatrzymać otwarcia okna — wtedy bez znacznika (wiersz zostaje).
    var odciskOkna;
    try { odciskOkna = odciskPomiaruOkna(pomiarZPol(pomiar)); } catch (e) { odciskOkna = null; }
    return odciskOkna == null ? null
      : { wiersz: zWiersza.wiersz, visitId: zWiersza.visitId, odcisk: zWiersza.odcisk, odciskOkna: odciskOkna };
  }
  // Napisy pól wiersza karty zaawansowanej (jak wartosciWiersza panelu D8).
  function polaWierszaKarty(el) {
    function v(sel) { var x = el.querySelector(sel); return x ? x.value : ''; }
    return { lata: v('.adv-age-years'), miesiace: v('.adv-age-months'), wzrost: v('.adv-height'), masa: v('.adv-weight'),
      wiekKostny: v('.adv-bone-age') };
  }
  // Wiersz ręczny chowa punkt — reguła mostka (ghReczny w vilda_advanced_growth.js; ta sama w P-GH-NOWY-POMIAR): ten sam
  // miesiąc wieku (Math.round((lata + miesiące / 12) · 12) = ageYears · 12 + ageMonths), wzrost w obu i |Δ| ≤ 0,11, masa —
  // gdy jest w obu — |Δ| ≤ 0,11; bez zapasu zmiennoprzecinkowego (24,01 wobec 23,9 = 0,11000000000000298 — nie chowa).
  // Liczby z pól jak w mostku (parseFloat). pola — polaWierszaKarty. Funkcja czysta.
  function wierszChowaPunkt(pola, punkt) {
    function n(x) { var v = parseFloat(x); return isFinite(v) ? v : null; }
    if (Object(pola) !== pola || Object(punkt) !== punkt) return false;
    var lata = n(pola.lata), mies = n(pola.miesiace);
    if (lata == null && mies == null) return false;
    var mw = Math.round(((lata == null ? 0 : lata) + (mies == null ? 0 : mies) / 12) * 12);
    if (mw !== (Number(punkt.ageYears) || 0) * 12 + (Number(punkt.ageMonths) || 0)) return false;
    var hp = punkt.height != null && isFinite(punkt.height) ? Number(punkt.height) : null, hw = n(pola.wzrost);
    if (hp == null || hw == null || !(Math.abs(hp - hw) <= 0.11)) return false;
    var mp = punkt.weight != null && isFinite(punkt.weight) ? Number(punkt.weight) : null, mwg = n(pola.masa);
    return mp == null || mwg == null || Math.abs(mp - mwg) <= 0.11;
  }
  // Usunięcie wiersza źródłowego (zapiszKanalemWizyty: punkt wsteczny zapisany, modul: true, przed importDoKarty). zw —
  // znacznik okna (znacznikOkna), punkt — zapisany punkt, dane — daneKanaluWizyty tego zapisu, pomiarZapisu — pomiar pól
  // okna, z którego powstał punkt (op.pomiar). Wszystkie warunki naraz: formularz tej wizyty gotowy (startGotowy); pomiar
  // okna przy zapisie = pomiar z otwarcia okna (odciskOkna; decyzja 7 po przeglądzie: każda zmiana wieku, wzrostu, masy albo
  // wieku kostnego w oknie — także w granicy reguły 12 A albo mostka — zostawia wiersz, więc wiek kostny wiersza nie ginie);
  // element nadal w #advMeasurements, wiersz pomiaru (measure-row), bez data-gh-id i data-gh-sync (jak mostek); napisy pięciu
  // pól jak przy kliknięciu (odcisk); przełącznik „Dodaj strzałkę z komentarzem” wyłączony (decyzja 6: punkt nie ma pola na
  // strzałkę ani jej komentarz, a włączona strzałka jest rysowana na wykresie także bez wpisanego komentarza); mostek
  // schowałby punkt za tym wierszem (wierszChowaPunkt); funkcja usuwania aplikacji dostępna. Potem jak D8: parowanie z tabelą
  // spożycia, gdy wiersz nie ma jeszcze identyfikatora lustra, i usunięcie wiersza funkcją aplikacji (wiersz spożycia znika
  // razem z nim). Innych wierszy po wartościach nie szuka. Wynik: true — wiersza nie ma już w dokumencie.
  function usunWierszZrodlowy(zw, punkt, dane, pomiarZapisu) {
    if (!zw || !dane || dane.startGotowy !== true) return false;
    var odciskZapisu = odciskPomiaruOkna(pomiarZapisu);
    if (odciskZapisu == null || !zw.odciskOkna || odciskZapisu !== zw.odciskOkna) return false;
    var el = zw.wiersz, karta = d.getElementById('advMeasurements');
    if (!el || el.nodeType !== 1 || !el.isConnected || !karta || el === karta || !karta.contains(el)
      || !el.classList.contains('measure-row')) return false;
    var gid = el.getAttribute('data-gh-id');
    if (gid != null && String(gid) !== '' || el.getAttribute('data-gh-sync') === 'true') return false;
    var pola = polaWierszaKarty(el);
    if (kluczPomiaru(pomiarWierszaKarty(el, pola)) !== zw.odcisk) return false;
    var strzalka = el.querySelector('.adv-arrow-enable');
    if (strzalka && strzalka.checked) return false;
    if (!wierszChowaPunkt(pola, punkt) || typeof w.vildaHandleAdvancedMeasurementRowRemove !== 'function') return false;
    // Odtworzony wiersz może jeszcze nie mieć identyfikatora lustra w tabeli spożycia — bez parowania usunięcie wiersza
    // zostawiłoby lustro jako ręczny pomiar (jak w D8).
    if (!el.dataset.advIntakeSyncId && typeof w.vildaEnsureAdvancedIntakePairing === 'function') w.vildaEnsureAdvancedIntakePairing();
    if (!el.isConnected) return false;
    // K13: przy dwóch zapisanych historiach mostek nie dopisuje punktu do „Szacowanego spożycia energii” — zostaje tam
    // powiązana kopia wiersza jako nieoznaczona kopia punktu (reguła 10 A), więc pomiar jest w historii raz (5A13 4).
    if (typeof w.vildaReleaseGrowthHistoryCopy === 'function') w.vildaReleaseGrowthHistoryCopy(el);
    w.vildaHandleAdvancedMeasurementRowRemove(el);
    return !el.isConnected;
  }
  // Pasek potwierdzenia usunięcia (10 A): czy z punktem zniknie też kopia jego pomiaru — przed pokazaniem paska, z danych
  // kanału: „wizyta” — dane okna Startu i pomiar otwartej wizyty; „poprawka” — wiersz najnowszej wizyty z o.dane (ta wizyta
  // i zapis okna). punkt — punkt świeżej listy (ocena usunięcia).
  function kopiaZnikaPrzyUsunieciu(o, punkt, lista) {
    var K = o.K, zmiana = { rodzaj: 'usuniecie', punkt: punkt };
    if (K.kanal === 'wizyta') {
      var dane = daneKanaluWizyty(o, lista);
      if (!dane.startGotowy) return false;
      zmiana.prawdziwy = prawdziwyPomiar(punkt, dane);
      zmiana.biezacy = dane.pomiarOtwartej;
      return usuwaKopie(planyStartu(daneStartu(), zmiana));
    }
    var wizyty = o.dane && o.dane.wizyty || [], row;
    try { row = w.VildaHomeVisitComparisonModel.latest(K.pid, wizyty); } catch (e) { row = null; }
    if (!wierszPacjenta(row, K.pid) || row.visitId !== K.visitId || row.snapshotId !== K.snapshotId) return false;
    zmiana.prawdziwy = prawdziwyPomiar(punkt, daneWiersza(row, K.pid, wizyty, lista));
    return usuwaKopie(planyPayload(row.payload, zmiana));
  }

  // IGF-1: rozwinięcie i zwinięcie. Edycja (KR-12, ustalenia B): zwinięcie tylko ukrywa — wynik punktu zostaje (usunięcie
  // wyniku = wyczyszczenie pól). Punkt wsteczny — jak rata 2: zwinięty = bez wyniku (pola czyszczone).
  function przelaczIgf(o) {
    o.igf = !o.igf;
    o.igfPola.hidden = !o.igf;
    o.wiecej.setAttribute('aria-expanded', String(o.igf));
    o.wiecej.textContent = o.igf ? TEKSTY.igfMniej : TEKSTY.igfWiecej;
    o.wartosci.igf = o.igf;
    if (o.igf) { o.pola.igf1.focus({ preventScroll: true }); return; }
    if (o.tryb === 'wsteczny') {
      if (o.pola.igf1.value || o.pola.dniIgf.value) o.dirty = true;
      o.pola.igf1.value = ''; o.pola.dniIgf.value = '';
      odczytajPola(o);
    }
  }

  // „Zapisz i dodaj kolejny” (RW-9, P-3, P-4): status w oknie, czyszczone pomiar i IGF-1 z dniami (IGF zwinięty); zostają
  // program i preparat; rodzaj — domyślny dla nowej listy; dawka pusta; fokus na „Wiek: lata” (telefon — nagłówek).
  function poZapisieKolejnego(o, punkt) {
    o.zHistorii = null;
    var tw = tekstyWstecznego(o.K.kanal === 'wizyta'), tekst = tw.status(nazwaRodzaju(punkt), wiekPunktu(punkt));
    ustawAlert(o, '');
    POLA_ZMIANY.forEach(function (k) { if (o.pola[k]) o.pola[k].removeAttribute('aria-invalid'); });
    ['lata', 'miesiace', 'wzrost', 'masa', 'wiekKostny', 'igf1', 'dniIgf'].forEach(function (k) { o.pola[k].value = ''; });
    if (DECYZJE.dawkaWstecznegoPusta) o.pola.podawana.value = '';
    if (o.igf) { o.igf = false; o.igfPola.hidden = true; o.wiecej.setAttribute('aria-expanded', 'false'); o.wiecej.textContent = TEKSTY.igfWiecej; }
    odczytajPola(o);
    o.wartosci.typ = rodzajeWsteczne(o.lista).domyslny || '';
    o.wartosci.powodPustej = null; o.wartosci.igf = false;
    o.komunikatSchematu = '';
    opcjeRodzaju(o);
    widocznoscOdnosnika(o);
    syncZmiany(o, null);
    var s = o.gotowe;
    s.replaceChildren();
    nastepnaKlatka(function () { if (!o.zamkniete && o.gotowe === s) wpiszStatus(s, tekst, false); });
    if (o.historia) przelaczHistorie(o);
    fokusOkna(o);
  }

  function fokusOknaZmiany(o) {
    if (o.zamkniete) return;
    var cel = !telefon() && o.pola ? o.pola.lata : null;
    cel = cel || o.dialog.querySelector('h2');
    if (cel) cel.focus({ preventScroll: true });
  }

  // ---- usuwanie z potwierdzeniem (R11) ----
  // Najpierw ocena na świeżej liście kanału (odmowa — jeden komunikat w oknie, bez paska), potem pasek potwierdzenia w miejscu
  // stopki: alertdialog, ciało okna bezwładne i przygaszone, fokus na „Nie usuwaj”. Nazwa i wiek — punktu zapisanego (z chwili
  // otwarcia okna), nie z niezapisanych pól.
  function ocenaUsunieciaOkna(o) {
    if (o.K.kanal === 'wizyta') {
      var t = tozsamoscOkna(o);
      if (t === 'obcy') return { obcy: true };
      if (t) return { ok: false, komunikat: t === 'innaLista' ? TEKSTY.innaLista : TEKSTY.zablokowana, pola: [] };
      if (!gotoweModuly()) return { ok: false, komunikat: zal().A.KOMUNIKATY.odswiez, pola: [] };
      return ocenUsuniecia(zal().A.wczytaj(), o.punktId, o.odcisk, { kanal: 'wizyta' });
    }
    var tp = tozsamoscPoprawki(o);
    if (tp === 'obcy') return { obcy: true };
    if (tp) return { ok: false, komunikat: TEKSTY.poprawkaRewizja, pola: [] };
    return ocenUsuniecia(listaPoprawki(o), o.punktId, o.odcisk, { kanal: 'poprawka' });
  }
  // Zdanie o kopii pomiaru (10 A) liczone przed pokazaniem paska z danych kanału (kopiaZnikaPrzyUsunieciu) — po danych okna
  // (poDanychOkna: odczyt w drodze — „Usuń punkt” z aria-busy do jego końca).
  // Krok 3: punkt z wcześniejszej wizyty (ustalWczesniejszy po danych okna) — pasek unieważnienia z przyczyną zamiast paska
  // usunięcia; ocena na świeżej liście tymi samymi regułami (ocenUniewaznienia).
  function prosbaUsuniecia(o) {
    if (o.zamkniete || o.zapisywanie || o.potwierdzenie || !o.usuwanie.aktywne) return;
    o.rodzajZapisu = o.wczesniejszy === true ? 'uniewaznienie' : 'usuniecie';
    poDanychOkna(o, function () {
      if (o.zamkniete || o.zapisywanie || o.potwierdzenie) return;
      if (ustalWczesniejszy(o)) { prosbaUniewaznienia(o); return; }
      o.rodzajZapisu = 'usuniecie';
      var r = ocenaUsunieciaOkna(o);
      if (r.obcy) { zamknijWymuszone(o, false, true); return; }
      if (!r.ok) { if (!pokazOperacjeKursu(o, r)) odmowaZmiany(o, r); return; }
      try { o.kopiaZnika = kopiaZnikaPrzyUsunieciu(o, r.punkt, o.K.kanal === 'wizyta' ? zal().A.wczytaj() : listaPoprawki(o)); }
      catch (e) { o.kopiaZnika = false; }
      ustawAlert(o, '');
      o.gotowe.textContent = '';
      o.pasekRodzaj = 'usuniecie';
      pokazPasek(o, true);
    });
  }
  function ocenaUniewaznieniaOkna(o) {
    var t = tozsamoscOkna(o);
    if (t === 'obcy') return { obcy: true };
    if (t) return { ok: false, komunikat: t === 'innaLista' ? TEKSTY.innaLista : TEKSTY.zablokowana, pola: [] };
    if (!gotoweModuly()) return { ok: false, komunikat: zal().A.KOMUNIKATY.odswiez, pola: [] };
    return ocenUniewaznienia(zal().A.wczytaj(), o.punktId, o.odcisk);
  }
  function prosbaUniewaznienia(o) {
    o.rodzajZapisu = 'uniewaznienie';
    o.kurs = null;
    var r = ocenaUniewaznieniaOkna(o);
    if (r.obcy) { zamknijWymuszone(o, false, true); return; }
    if (!r.ok) { if (!pokazOperacjeKursu(o, r)) odmowaZmiany(o, r); return; }
    try { o.kopiaZnika = kopiaZnikaPrzyUsunieciu(o, r.punkt, zal().A.wczytaj()); } catch (e) { o.kopiaZnika = false; }
    ustawAlert(o, '');
    o.gotowe.textContent = '';
    o.pasekRodzaj = 'uniewaznienie';
    pokazPasek(o, true);
  }
  function pokazPasek(o, fokus) {
    if (o.pasekRodzaj === 'uniewaznienie') { pokazPasekUniewaznienia(o, fokus); return; }
    if (o.pasekRodzaj === 'kurs' && o.kurs) { pokazPasekKursu(o, fokus); return; }
    o.potwierdzenie = true;
    var n = o.id, tekstId = 'vptGhp-' + n + '-usun-tekst';
    var pasek = el('div', 'vpt-ghp-confirm'), tekst = el('span', 'vpt-ghp-confirm-text', tekstPotwierdzenia(o.punkt, o.K.mode, o.kopiaZnika));
    pasek.setAttribute('role', 'alertdialog');
    pasek.setAttribute('aria-label', TEKSTY.potwierdzUsuniecieEtykieta);
    tekst.id = tekstId;
    pasek.setAttribute('aria-describedby', tekstId);
    var nie = el('button', 'vpt-button', TEKSTY.nieUsuwaj), tak = el('button', 'vpt-button vpt-ghp-danger', TEKSTY.usunPunkt);
    nie.type = 'button'; nie.dataset.ghPointAction = 'cancel-delete';
    tak.type = 'button'; tak.dataset.ghPointAction = 'confirm-delete';
    var ik = ikona('info');
    ik.classList.add('vpt-ghp-confirm-icon');
    pasek.append(ik, tekst, nie, tak);
    if (o.pasek) o.pasek.remove();
    o.pasek = pasek;
    o.stopka.hidden = true;
    o.stopka.after(pasek);
    o.body.inert = true;
    if (fokus) nie.focus({ preventScroll: true });
  }
  // Pasek unieważnienia (U2; telefon — U2 telefon): pytanie z nazwą i wiekiem ZAPISANEGO punktu, skutek (nowa wizyta —
  // przeliczenie po zakończeniu), zdanie o kopii pomiaru (10 A), wymagana przyczyna (trzy możliwości; „Inna przyczyna” —
  // pole „Opisz przyczynę”), „Nie unieważniaj” i „Unieważnij punkt”. Wybór przyczyny trwa w o.przyczynaWybor (przebudowa okna,
  // odmowa i ponowne otwarcie paska w tym samym oknie). Fokus na „Nie unieważniaj” (jak „Nie usuwaj”).
  function pokazPasekUniewaznienia(o, fokus) {
    o.potwierdzenie = true;
    var n = o.id, tekstId = 'vptGhp-' + n + '-uw-tekst', p = o.punkt, wyb = o.przyczynaWybor;
    var pasek = el('div', 'vpt-ghp-confirm vpt-ghp-invalidate');
    pasek.setAttribute('role', 'alertdialog');
    pasek.setAttribute('aria-label', TEKSTY.potwierdzUniewaznienieEtykieta);
    pasek.setAttribute('aria-describedby', tekstId);
    var gora = el('div', 'vpt-ghp-inv-head'), ik = ikona('info'), opis = el('div', 'vpt-ghp-inv-text');
    ik.classList.add('vpt-ghp-confirm-icon');
    opis.id = tekstId;
    var skutek = el('span', 'vpt-ghp-inv-effect');
    skutek.append(el('span', 'vpt-ghp-long', TEKSTY.uniewaznienieSkutek(o.K.mode === 'new' && !DECYZJE.przeliczanieOdRazu)),
      el('span', 'vpt-ghp-short', TEKSTY.uniewaznienieSkutekKrotko));
    if (o.kopiaZnika) skutek.append(' ' + TEKSTY.pomiarZniknieUniewaznienie(miara(dodatnia(p.height)), miara(dodatnia(p.weight)), wiekPunktu(p)));
    opis.append(el('strong', 'vpt-ghp-inv-q', TEKSTY.potwierdzUniewaznij(nazwaRodzaju(p), wiekPunktu(p))), ' ', skutek);
    gora.append(ik, opis);
    var fp = polaPrzyczyny(o), fs = fp.fs, pole = fp.pole;
    var przyciski = el('div', 'vpt-ghp-inv-buttons');
    var nie = el('button', 'vpt-button', TEKSTY.nieUniewazniaj), tak = el('button', 'vpt-button vpt-ghp-danger', TEKSTY.uniewaznijPunkt);
    nie.type = 'button'; nie.dataset.ghPointAction = 'cancel-delete';
    tak.type = 'button'; tak.dataset.ghPointAction = 'confirm-invalidate';
    przyciski.append(nie, tak);
    pasek.append(trescPaska([gora, fs]), przyciski);
    if (o.pasek) o.pasek.remove();
    o.pasek = pasek; o.pasekPole = pole;
    o.stopka.hidden = true;
    o.stopka.after(pasek);
    o.body.inert = true;
    if (fokus) nie.focus({ preventScroll: true });
  }
  // Treść paska unieważnienia przewija się na niskim ekranie, para przycisków stoi pod nią (decyzja W 3, makieta W4).
  function trescPaska(czesci) {
    var tresc = el('div', 'vpt-ghp-inv-body');
    tresc.append.apply(tresc, czesci);
    return tresc;
  }
  // Pole paska w widocznej części treści: całe pole, a gdy jest miejsce, także jego etykieta. Przewinięcie wprost, bo
  // custom-fixes.js wyłącza scrollIntoView na telefonie poza ekranami Gabinetu (okno leży w <body>).
  function przewinPasek(o, cel) {
    var tresc = o.pasek && o.pasek.querySelector('.vpt-ghp-inv-body'), odstep = 8;
    if (!tresc || !cel) return;
    var ramka = tresc.getBoundingClientRect(), pole = cel.closest('.vpt-ghp-reason') || cel;
    var dol = pole.getBoundingClientRect().bottom - (ramka.bottom - odstep);
    var gora = (cel.closest('label') || cel).getBoundingClientRect().top - (ramka.top + odstep);
    if (dol > 0) tresc.scrollTop += dol;
    else if (gora < 0) tresc.scrollTop += Math.max(gora, dol);
  }
  function fokusPaska(o, cel) {
    cel.focus({ preventScroll: true });
    przewinPasek(o, cel);
  }
  // Przyczyna unieważnienia (wymagana; trzy możliwości, „Inna przyczyna” — pole „Opisz przyczynę”) — pasek unieważnienia
  // punktu i pasek kursu (krok 5-0). Wybór z o.przyczynaWybor. { fs, pole }.
  function polaPrzyczyny(o) {
    var n = o.id, wyb = o.przyczynaWybor;
    var fs = el('fieldset', 'vpt-ghp-reasons'), lg = el('legend'), radia = el('div', 'vpt-ghp-reason-list');
    lg.append(el('span', 'vpt-ghp-long', TEKSTY.przyczynaLegenda), el('span', 'vpt-ghp-short', TEKSTY.przyczynaLegendaKrotko));
    PRZYCZYNY.forEach(function (k) {
      var l = el('label', 'vpt-ghp-reason'), r = el('input');
      r.type = 'radio'; r.name = 'vptGhp-' + n + '-przyczyna'; r.value = k; r.dataset.ghReason = '';
      r.checked = wyb.przyczyna === k;
      l.append(r, el('span', '', TEKSTY.przyczyny[k]));
      if (r.checked) l.classList.add('is-checked');
      radia.appendChild(l);
    });
    var inna = el('label', 'vpt-ghp-reason-other'), pole = poleTekstowe('text');
    pole.dataset.ghReasonText = ''; pole.maxLength = OPIS_MAX; pole.value = wyb.opis || '';
    pole.setAttribute('autocomplete', 'off');
    inna.append(el('span', '', TEKSTY.opiszPrzyczyne), pole);
    inna.hidden = wyb.przyczyna !== 'inna';
    fs.append(lg, radia, inna);
    return { fs: fs, pole: pole };
  }

  // ---- krok 5-0, A i B: pasek kursu (decyzje właściciela K5 1–13, 2026-12-12; makieta K5-3, K5-4, K5-6) ----
  // Punkt kursu zamkniętego Zakończeniem, po którym jest kolejny kurs, którego nie da się unieważnić osobno
  // (ocenUniewaznienia: 'kurs-bez-wlaczenia', 'kursy-sprzeczne'): zamiast odmowy pasek „Unieważnij cały kurs” (A), a na
  // Zakończeniu z Włączeniem kolejnego kursu — wybór „połącz kursy” / „unieważnij kurs” bez wyboru domyślnego (B). Tylko
  // otwarta wizyta w Gabinecie (prosbaUniewaznienia — kanał „wizyta”, dane okna gotowe). false — zostaje odmowa.
  // 5D 4: „Usuń punkt” (prosbaUsuniecia — punkt dodany w tej wizycie) z tą samą odmową, gdy cały kurs dodano w tej wizycie:
  // pasek „Usuń cały kurs” (o.kurs.usun) — bez przyczyny, notatek i wyboru „połącz kursy”.
  function pokazOperacjeKursu(o, r) {
    if (!DECYZJE.operacjeNaKursach || o.K.kanal !== 'wizyta' || !o.dane || o.dane.stan !== 'ok' || !gotoweModuly()) return false;
    var L;
    try { L = zal().A.wczytaj(); } catch (e) { return false; }
    var wcz = wczesniejszePunkty(o.dane.wizyty, o.K.pid, o.K.visitId, L);
    var usun = o.wczesniejszy !== true;
    var pl = usun ? { kurs: planUsunieciaKursu(L, o.punktId, wcz, r && r.kod), polacz: null } : planyKursu(L, o.punktId, wcz, r && r.kod);
    if (!pl.kurs && !pl.polacz) return false;
    var oba = !!(pl.kurs && pl.polacz), plan = pl.polacz || pl.kurs, odciski = Object.create(null);
    plan.kurs.punkty.concat(plan.nastepny.wlaczenie ? [plan.nastepny.wlaczenie] : []).forEach(function (p) {
      odciski['#' + String(p.id)] = odciskPunktu(p);
    });
    var pomiary = false;
    (pl.kurs ? pl.kurs.punkty : []).forEach(function (p) {
      if (pomiary) return;
      try { pomiary = kopiaZnikaPrzyUsunieciu(o, p, L); } catch (e) { pomiary = false; }
    });
    var pomiarZ = null;
    if (pl.polacz) {
      var z0 = pl.polacz.punkty[0];
      try { if (kopiaZnikaPrzyUsunieciu(o, z0, L)) pomiarZ = pomiarTekstu(z0) || null; } catch (e) { pomiarZ = null; }
    }
    o.kurs = { plany: pl, usun: usun, oba: oba, wybor: oba ? null : (pl.polacz ? 'polacz' : 'kurs'), odciski: odciski,
      ids: plan.kurs.punkty.map(function (p) { return String(p.id); }), kod: r.kod, bezWlaczenia: r.kod === 'kurs-bez-wlaczenia',
      pomiary: pomiary, pomiarZ: pomiarZ };
    ustawAlert(o, '');
    o.gotowe.textContent = '';
    o.pasekRodzaj = 'kurs';
    pokazPasek(o, true);
    return true;
  }
  // Napis przycisku działania: „Połącz kursy” (B — także przed wyborem, makieta K5-4) albo „Unieważnij cały kurs (N punkty)”.
  function napisKursu(o) {
    var k = o.kurs, pl = k.plany;
    if (k.usun) return TEKSTY.kursUsunPrzycisk(pl.kurs.punkty.length);
    if (k.wybor === 'kurs' || (!k.wybor && !pl.polacz)) return TEKSTY.kursUniewaznijPrzycisk(pl.kurs.punkty.length);
    return TEKSTY.kursPolaczPrzycisk;
  }
  function pokazPasekKursu(o, fokus) {
    o.potwierdzenie = true;
    var n = o.id, k = o.kurs, pl = k.plany, tekstId = 'vptGhp-' + n + '-kurs-tekst';
    var plan = pl.polacz || pl.kurs, B = !!pl.polacz;
    var pasek = el('div', 'vpt-ghp-confirm vpt-ghp-invalidate vpt-ghp-course');
    pasek.setAttribute('role', 'alertdialog');
    pasek.setAttribute('aria-label', k.usun ? TEKSTY.potwierdzUsuniecieEtykieta : TEKSTY.potwierdzUniewaznienieEtykieta);
    pasek.setAttribute('aria-describedby', tekstId);
    var gora = el('div', 'vpt-ghp-inv-head'), ik = ikona('info'), opis = el('div', 'vpt-ghp-inv-text');
    ik.classList.add('vpt-ghp-confirm-icon');
    opis.id = tekstId;
    var skutek = el('span', 'vpt-ghp-inv-effect');
    if (B) {
      opis.append(el('strong', 'vpt-ghp-inv-q', TEKSTY.kursZakonczeniePytanie), ' ');
      skutek.append(el('span', 'vpt-ghp-long', TEKSTY.kursZakonczenieSkutek(wiekPunktu(plan.nastepny.wlaczenie))));
    } else if (k.usun) {
      opis.append(el('strong', 'vpt-ghp-inv-q', TEKSTY.kursUsunPytanie(zakresKursu(plan.kurs))), ' ');
      skutek.textContent = TEKSTY.kursUsunSkutek(k.bezWlaczenia, wiekTekstM(plan.nastepny.a), k.pomiary);
    } else {
      opis.append(el('strong', 'vpt-ghp-inv-q', TEKSTY.kursPytanie(zakresKursu(plan.kurs))), ' ');
      skutek.append(el('span', 'vpt-ghp-long', TEKSTY.kursSkutek(k.bezWlaczenia, wiekTekstM(plan.nastepny.a),
        pl.kurs.usuniete.length, k.pomiary)), el('span', 'vpt-ghp-short', TEKSTY.kursSkutekKrotko));
    }
    opis.appendChild(skutek);
    gora.append(ik, opis);
    var czesci = [gora];
    if (!B) {
      var ul = el('ul', 'vpt-ghp-course-points');
      porzadekRosnacy(pl.kurs.punkty).forEach(function (p) {
        ul.appendChild(el('li', '', [nazwaRodzaju(p), wiekPunktu(p), pomiarTekstu(p).replace(', ', ' · ').replace(/ (cm|kg)/g, '\u00a0$1')]
          .filter(function (x) { return x; }).join(' · ')));
      });
      czesci.push(ul);
    } else {
      var wyb = el('fieldset', 'vpt-ghp-reasons vpt-ghp-course-choice'), lw = el('legend', '', TEKSTY.kursWybor);
      var lista = el('div', 'vpt-ghp-course-options');
      var opcje = [['polacz', TEKSTY.kursPolaczOpcja, TEKSTY.kursPolaczOpcjaKrotko,
        TEKSTY.kursPolaczOpis(wiekTekstM(pl.polacz.kurs.b), wiekPunktu(pl.polacz.nastepny.wlaczenie), wiekTekstM(pl.polacz.kurs.a), k.pomiarZ)]];
      if (pl.kurs) {
        var zk = zakresKursu(pl.kurs.kurs);
        opcje.push(['kurs', TEKSTY.kursUniewaznijOpcja(zk), TEKSTY.kursUniewaznijOpcjaKrotko(zk),
          TEKSTY.kursUniewaznijOpis(pl.kurs.uniewaznione.length + pl.kurs.usuniete.length, punktyKursuKrotko(pl.kurs.punkty),
            pl.kurs.usuniete.length)]);
      }
      opcje.forEach(function (x) {
        var l = el('label', 'vpt-ghp-reason vpt-ghp-course-card'), r = el('input'), t = el('span', 'vpt-ghp-course-card-text');
        r.type = 'radio'; r.name = 'vptGhp-' + n + '-kurs'; r.value = x[0]; r.dataset.ghCourseChoice = '';
        r.checked = k.wybor === x[0];
        var tytul = el('span', 'vpt-ghp-course-card-title');
        tytul.append(el('span', 'vpt-ghp-long', x[1]), el('span', 'vpt-ghp-short', x[2]));
        t.append(tytul, el('span', 'vpt-ghp-course-card-detail vpt-ghp-long', x[3]));
        l.append(r, t);
        if (r.checked) l.classList.add('is-checked');
        lista.appendChild(l);
      });
      wyb.append(lw, lista);
      czesci.push(wyb);
    }
    var fp = k.usun ? null : polaPrzyczyny(o);
    if (fp) czesci.push(fp.fs);
    var przyciski = el('div', 'vpt-ghp-inv-buttons');
    var nie = el('button', 'vpt-button', k.usun ? TEKSTY.nieUsuwaj : TEKSTY.nieUniewazniaj);
    var tak = el('button', 'vpt-button vpt-ghp-danger', napisKursu(o));
    nie.type = 'button'; nie.dataset.ghPointAction = 'cancel-delete';
    tak.type = 'button'; tak.dataset.ghPointAction = 'confirm-course';
    przyciski.append(nie, tak);
    pasek.append(trescPaska(czesci), przyciski);
    if (o.pasek) o.pasek.remove();
    o.pasek = pasek; o.pasekPole = fp && fp.pole;
    o.stopka.hidden = true;
    o.stopka.after(pasek);
    o.body.inert = true;
    if (fokus) nie.focus({ preventScroll: true });
  }

  // Pola paska unieważnienia (przechwytPol): wybór przyczyny, pole „Opisz przyczynę” widoczne tylko przy „Inna przyczyna”;
  // w pasku kursu (krok 5-0 B) także wybór „połącz kursy” / „unieważnij kurs” — napis przycisku działania za wyborem.
  function polePaska(o, cel) {
    var wyb = o.przyczynaWybor, odsloniete = null;
    if (cel.dataset && cel.dataset.ghCourseChoice != null && cel.checked && o.kurs) {
      o.kurs.wybor = cel.value === 'kurs' ? 'kurs' : 'polacz';
      Array.prototype.forEach.call(o.pasek.querySelectorAll('.vpt-ghp-course-card'), function (l) {
        var r = l.querySelector('input');
        l.classList.toggle('is-checked', !!r && r.checked);
        if (r) r.removeAttribute('aria-invalid');
      });
      var tak = o.pasek.querySelector('[data-gh-point-action="confirm-course"]');
      if (tak) tak.textContent = napisKursu(o);
    } else if (cel.dataset && cel.dataset.ghReason != null && cel.checked) {
      wyb.przyczyna = cel.value;
      Array.prototype.forEach.call(o.pasek.querySelectorAll('.vpt-ghp-reason:not(.vpt-ghp-course-card)'), function (l) {
        var r = l.querySelector('input');
        l.classList.toggle('is-checked', !!r && r.checked);
        if (r) r.removeAttribute('aria-invalid');
      });
      var inna = o.pasek.querySelector('.vpt-ghp-reason-other');
      if (inna) {
        inna.hidden = wyb.przyczyna !== 'inna';
        if (!inna.hidden) odsloniete = inna.querySelector('[data-gh-reason-text]');
      }
    } else if (cel.dataset && cel.dataset.ghReasonText != null) {
      wyb.opis = cel.value;
      cel.removeAttribute('aria-invalid');
    }
    if (alertOkna(o)) ustawAlert(o, '');
    if (odsloniete) przewinPasek(o, odsloniete);
  }
  // Odmowa przyczyny (brak wyboru, pusty opis „Inna przyczyna”, konflikt notatki): komunikat okna (odmowaZmiany — jedno
  // miejsce odmów), pasek zostaje, pole z aria-invalid i fokus na nim.
  function bladPrzyczyny(o, r) {
    o.rodzajZapisu = 'uniewaznienie';
    odmowaZmiany(o, r);
    if (!o.pasek) return;
    var cel = r.pola.indexOf('opis') >= 0 ? o.pasek.querySelector('[data-gh-reason-text]') : null;
    if (r.pola.indexOf('przyczyna') >= 0) {
      Array.prototype.forEach.call(o.pasek.querySelectorAll('[data-gh-reason]'), function (x) { x.setAttribute('aria-invalid', 'true'); });
      cel = o.pasek.querySelector('[data-gh-reason]');
    } else if (cel) cel.setAttribute('aria-invalid', 'true');
    if (cel) fokusPaska(o, cel);
  }
  function ukryjPasek(o, fokus) {
    if (!o.potwierdzenie) return;
    o.potwierdzenie = false;
    o.pasekPole = null;
    if (o.pasek) { o.pasek.remove(); o.pasek = null; }
    o.stopka.hidden = false;
    o.body.inert = false;
    if (fokus && o.usun && !o.usun.disabled) o.usun.focus({ preventScroll: true });
  }
  function potwierdzUsuniecie(o) {
    if (o.zamkniete || o.zapisywanie || !o.potwierdzenie) return;
    zapiszZmiane(o, 'usuniecie', false);
  }

  // ---- unieważnianie (krok 3, R-02; decyzje właściciela 2026-12-08 A–F) ----
  // „Unieważnij punkt” w pasku: przyczyna (ocenPrzyczyne) → dane okna (poDanychOkna) → zapis notatki → lista i wizyta.
  function potwierdzUniewaznienie(o) {
    if (o.zamkniete || o.zapisywanie || !o.potwierdzenie || o.pasekRodzaj !== 'uniewaznienie') return;
    o.rodzajZapisu = 'uniewaznienie';
    var pr = ocenPrzyczyne(o.przyczynaWybor);
    if (!pr.ok) { bladPrzyczyny(o, pr); return; }
    poDanychOkna(o, function () { if (!o.zamkniete && !o.zapisywanie) zapiszNotatkeUniewaznienia(o, pr); });
  }
  // Decyzja D: najpierw notatka (ślad przyczyny), potem lista roboczna i zapis wizyty. Notatka: savePatientNoteOnce z id
  // z wizyty i punktu (idNotatkiUniewaznienia) — ponowienie po błędzie listy albo wizyty z tą samą przyczyną nie robi drugiej
  // notatki (reused), z inną przyczyną — odmowa konflikt (notatka w Notatkach zostaje jedyna). isCurrent sejfu — tożsamość
  // okna (pod blokadą pacjenta, tuż przed zapisem). Bez kontekstu wizyty w notatce: przy wizycie w Koszu notatka zostaje
  // (decyzja C). Po notatce — zapiszKanalemWizyty('uniewaznienie'): te same sprawdzenia synchronicznie, lista „po” jak przy
  // usunięciu, kopie pomiaru (10 A, decyzja A), okno zamyka się, aktor zapisuje wizytę.
  function zapiszNotatkeUniewaznienia(o, pr) {
    var z = zal(), K = o.K, t = tozsamoscOkna(o);
    if (t === 'obcy') { zamknijWymuszone(o, false, true); return; }
    if (t) { odmowaWOknie(o, { komunikat: t === 'innaLista' ? TEKSTY.innaLista : TEKSTY.zablokowana, pola: [] }); return; }
    if (!gotoweModuly()) { odmowaWOknie(o, { komunikat: z.A.KOMUNIKATY.odswiez, pola: [] }); return; }
    if (!ustalWczesniejszy(o)) { odmowaWOknie(o, { komunikat: TEKSTY.odmowyUniewaznienia.zTejWizyty, pola: [] }); return; }
    var r = ocenUniewaznienia(z.A.wczytaj(), o.punktId, o.odcisk), note;
    if (!r.ok) { odmowaWOknie(o, r); return; }
    try {
      if (!K.dataISO || typeof K.vault.savePatientNoteOnce !== 'function') throw new Error('notatka');
      note = notatkaUniewaznienia(r.punkt, pr, { pid: K.pid, visitId: K.visitId, dataISO: K.dataISO });
    } catch (e) { odmowaWOknie(o, { komunikat: TEKSTY.odmowyUniewaznienia.notatka, pola: [] }); return; }
    o.zapisywanie = true; przyciskiZmiany(o);
    // O 1: notatka tej próby (zapiszNotatkiProby) — przy odmowie przed zapisem listy cofnięta (zapiszKanalemWizyty, proba).
    zapiszNotatkiProby(K, [note], function () { return tozsamoscOkna(o) === null; }).then(function (wynik) {
      var proba = { notatki: wynik.zapisane, ponow: TEKSTY.ponowUniewaznienie };
      if (o.zamkniete || okno !== o) { cofnijPoZamknieciu(K, proba); return; }
      o.zapisywanie = false; przyciskiZmiany(o);
      if (!wynik.saved) {
        var t2 = tozsamoscOkna(o);
        if (t2 === 'obcy') { cofnijPoZamknieciu(K, proba); zamknijWymuszone(o, false, true); return; }
        bladPrzyczyny(o, odmowaOkna('notatka', wynik.conflict ? TEKSTY.odmowyUniewaznienia.konflikt
          : (t2 ? (t2 === 'innaLista' ? tekstUniewaznienia(TEKSTY.innaLista) : tekstUniewaznienia(TEKSTY.zablokowana))
            : TEKSTY.odmowyUniewaznienia.notatka), wynik.conflict ? ['przyczyna'] : []));
        return;
      }
      proba.notatki.forEach(function (x) { dodajSlad(K.pid, x); });
      zapiszKanalemWizyty(o, 'uniewaznienie', false, proba);
    });
  }

  // ---- krok 5-0, A i B: zapis operacji na kursie ----
  // „Unieważnij cały kurs” / „Połącz kursy”: wybór (B, bez domyślnego) → przyczyna → dane okna → notatki unieważnionych
  // punktów (po kolei, savePatientNoteOnce — ponowienie nie zrobi drugiej notatki; inna przyczyna przy już zapisanej
  // notatce punktu — odmowa kursKonflikt) → lista robocza i wizyta (zapiszListeKursu). Jedna przyczyna dla wszystkich punktów.
  function potwierdzKurs(o) {
    if (o.zamkniete || o.zapisywanie || !o.potwierdzenie || o.pasekRodzaj !== 'kurs' || !o.kurs) return;
    // 5D 4: kurs dodany w tej wizycie — bez przyczyny i notatek, od razu lista robocza i wizyta.
    if (o.kurs.usun) {
      o.rodzajZapisu = 'usuniecie';
      poDanychOkna(o, function () { if (!o.zamkniete && !o.zapisywanie) zapiszListeKursu(o, o.kurs.plany.kurs, { notatki: [] }); });
      return;
    }
    o.rodzajZapisu = 'uniewaznienie';
    if (!o.kurs.wybor) { bladWyboruKursu(o); return; }
    var pr = ocenPrzyczyne(o.przyczynaWybor);
    if (!pr.ok) { bladPrzyczyny(o, pr); return; }
    poDanychOkna(o, function () { if (!o.zamkniete && !o.zapisywanie) zapiszNotatkiKursu(o, pr); });
  }
  function bladWyboruKursu(o) {
    odmowaZmiany(o, odmowaOkna('wybor', TEKSTY.kursWybierz));
    if (!o.pasek) return;
    var radia = o.pasek.querySelectorAll('[data-gh-course-choice]');
    Array.prototype.forEach.call(radia, function (x) { x.setAttribute('aria-invalid', 'true'); });
    if (radia.length) fokusPaska(o, radia[0]);
  }
  // Odmowa w pasku kursu (pasek zostaje): kody 'przyczyna'/'notatka' z polami — jak bladPrzyczyny; inne — odmowaWOknie.
  function odmowaKursu(o, r) {
    // „Połącz kursy” — odmowy z przedrostkiem „Nie połączono:” (O 2) bez zamiany przedrostka (tekstUniewaznienia).
    o.rodzajZapisu = o.kurs && o.kurs.usun ? 'usuniecie'
      : (r && typeof r.komunikat === 'string' && r.komunikat.indexOf(PRZEDROSTEK_LACZENIA) === 0 ? 'laczenie' : 'uniewaznienie');
    if (r && (r.pola || []).indexOf('przyczyna') >= 0) { bladPrzyczyny(o, r); return; }
    odmowaZmiany(o, r);
  }
  // Ocena na świeżej liście roboczej: tożsamość okna, moduły, punkty kursu (i Włączenie kolejnego kursu) bez zmian od otwarcia
  // paska (odciski), plan wybrany w pasku. Wynik planu z przed (lista wejścia) albo odmowa / { obcy }.
  function ocenKursuOkna(o) {
    var z = zal(), t = tozsamoscOkna(o), k = o.kurs;
    if (t === 'obcy') return { obcy: true };
    if (t) return odmowaOkna('wizyta', tekstUniewaznienia(t === 'innaLista' ? TEKSTY.innaLista : TEKSTY.zablokowana));
    if (!gotoweModuly()) return odmowaOkna('moduly', z.A && z.A.KOMUNIKATY ? z.A.KOMUNIKATY.odswiez : TEKSTY.brakModulow);
    if (!k.usun && !ustalWczesniejszy(o)) return odmowaOkna('z-tej-wizyty', TEKSTY.odmowyUniewaznienia.zTejWizyty);
    var L = z.A.wczytaj(), wcz = wczesniejszePunkty(o.dane.wizyty, o.K.pid, o.K.visitId, L);
    var r = k.usun ? planUsunieciaKursu(L, o.punktId, wcz, k.kod)
      : (k.wybor === 'kurs' ? planUniewaznieniaKursu(L, o.punktId, wcz) : planPolaczeniaKursow(L, o.punktId, wcz));
    if (!r || !r.ok) return odmowaOkna(r && r.kod || 'kurs', TEKSTY.kursZmieniony);
    var teraz = r.kurs.punkty.concat(r.nastepny.wlaczenie ? [r.nastepny.wlaczenie] : []);
    var zmienione = r.kurs.punkty.map(function (p) { return String(p.id); }).join('|') !== k.ids.join('|')
      || teraz.length !== Object.keys(k.odciski).length
      || teraz.some(function (p) { return k.odciski['#' + String(p.id)] !== odciskPunktu(p); });
    if (zmienione) return odmowaOkna('zmienione', TEKSTY.kursZmieniony);
    r.przed = L;
    return r;
  }
  function zapiszNotatkiKursu(o, pr) {
    var K = o.K, r = ocenKursuOkna(o), notatki;
    if (r.obcy) { zamknijWymuszone(o, false, true); return; }
    if (!r.ok) { odmowaKursu(o, r); return; }
    try {
      if (r.uniewaznione.length && (!K.dataISO || typeof K.vault.savePatientNoteOnce !== 'function')) throw new Error('notatka');
      notatki = r.uniewaznione.map(function (p) {
        return notatkaUniewaznienia(p, pr, { pid: K.pid, visitId: K.visitId, dataISO: K.dataISO });
      });
    } catch (e) { odmowaKursu(o, odmowaOkna('notatka', TEKSTY.odmowyUniewaznienia.notatka)); return; }
    o.zapisywanie = true; przyciskiZmiany(o);
    // O 1: notatki tej próby (zapiszNotatkiProby) — odmowa przed zapisem listy je cofa (odmowaPoNotatkach).
    zapiszNotatkiProby(K, notatki, function () { return tozsamoscOkna(o) === null; }).then(function (wynik) {
      var proba = { notatki: wynik.zapisane, ponow: r.tryb === 'polacz' ? TEKSTY.ponowPolaczenieKursow : TEKSTY.ponowUniewaznienie };
      if (o.zamkniete || okno !== o) { cofnijPoZamknieciu(K, proba); return; }
      o.zapisywanie = false; przyciskiZmiany(o);
      if (!wynik.saved) {
        if (tozsamoscOkna(o) === 'obcy') { cofnijPoZamknieciu(K, proba); zamknijWymuszone(o, false, true); return; }
        var r0 = wynik.conflict ? odmowaOkna('notatka', TEKSTY.kursKonflikt, ['przyczyna'])
          : odmowaOkna('notatka', TEKSTY.odmowyUniewaznienia.notatka);
        if (wynik.conflict) r0.konflikt = true;
        odmowaPoNotatkach(o, proba, r0, function (x) { odmowaKursu(o, x); });
        return;
      }
      proba.notatki.forEach(function (x) { dodajSlad(K.pid, x); });
      zapiszListeKursu(o, r, proba);
    });
  }
  // Lista robocza po notatkach (wzór zapiszListeLaczenia): ten sam podział unieważnione/usunięte co w planie notatek,
  // rejestr własnych zmian, VildaGhPunkty.zapisz (nieudany — cofnięcie, odmowa), mostek do karty, wskaźnik zapisu, kopie
  // pomiaru usuniętych i unieważnionych punktów (10 A), zmiana w oknie (rodzaj 'kurs' — linia stanu tekstPoKursie).
  function zapiszListeKursu(o, plan, proba) {
    var z = zal(), K = o.K, r = ocenKursuOkna(o), pokaz = function (x) { odmowaKursu(o, x); };
    if (r.obcy) { cofnijPoZamknieciu(K, proba); zamknijWymuszone(o, false, true); return; }
    if (!r.ok) { odmowaPoNotatkach(o, proba, r, pokaz); return; }
    var ids = function (ps) { return ps.map(function (p) { return String(p.id); }).sort().join('|'); };
    if (r.tryb !== plan.tryb || ids(r.uniewaznione) !== ids(plan.uniewaznione)) {
      odmowaPoNotatkach(o, proba, odmowaOkna('zmienione', TEKSTY.kursZmieniony), pokaz);
      return;
    }
    var L = r.przed, dane;
    try { dane = daneKanaluWizyty(o, L); } catch (e) { odmowaPoNotatkach(o, proba, odmowaOkna('dane', TEKSTY.poprawkaBlad), pokaz); return; }
    o.zapisywanie = true; przyciskiZmiany(o);
    var poprzedni = zapamietajWlasne(K, r.lista, r.punkty.map(function (p) { return String(p.id); }));
    var wynik = z.A.zapisz(r.lista);
    if (!wynik.modul) {
      cofniecieWlasnych(poprzedni);
      try { w.ghTherapyPoints = L; } catch (e) { /* okno tylko do odczytu */ }
      o.zapisywanie = false;
      // O 2: „Połącz kursy” — przedrostek „Nie połączono:”; „Unieważnij cały kurs” — „Nie unieważniono:” (tekstUniewaznienia).
      odmowaPoNotatkach(o, proba, odmowaOkna('zapis', plan.tryb === 'polacz' ? TEKSTY.polaczBladListy : z.Z.TEKSTY.bladZapisu), pokaz);
      return;
    }
    zachowajPomiaryWizyt(o, dane, L, r.lista);
    var zwloka = z.Z.importDoKarty();
    try {
      var S = w.VildaSaveStatusIndicator;
      if (S && typeof S.notifyExternalChange === 'function') S.notifyExternalChange('gh-point-saved');
    } catch (e) { /* wskaźnik sam przeliczy stan */ }
    r.punkty.forEach(function (p) {
      try {
        lustraWizyty({ rodzaj: 'usuniecie', przed: L, po: r.lista, punkt: p, prawdziwy: prawdziwyPomiar(p, dane),
          biezacy: dane.pomiarOtwartej, startGotowy: dane.startGotowy });
      } catch (e) { /* błąd w danych okna Startu nie cofa zapisanej listy punktów */ }
    });
    o.zmiany.push({ rodzaj: 'kurs', punkt: kopiaDanych(r.tryb === 'polacz' ? r.wlaczenie : r.punkty[0]), tekst: tekstPoKursie(r),
      tryb: r.tryb });
    o.lista = r.lista;
    o.listaZapamietana = kopiaDanych(r.lista);
    o.mostekDo = Math.max(o.mostekDo, Date.now() + (zwloka == null ? 0 : zwloka) + ZAPAS_MOSTKA_MS);
    o.dirty = false; o.zapisywanie = false;
    zamknijOkno(o, { fokus: true, status: true });
  }

  // Zapis zmiany kanałem okna (K.kanal). rodzaj: 'wsteczny' | 'edycja' | 'usuniecie'; dalej — „Zapisz i dodaj kolejny”.
  function zapiszZmiane(o, rodzaj, dalej) {
    if (o.zamkniete || o.zapisywanie) return;
    if (rodzajListy(rodzaj) !== 'usuniecie' && o.potwierdzenie) return;
    // Rodzaj operacji dla tekstu odmowy (odmowaZmiany) — także odmów po await w kanale „poprawka”.
    o.rodzajZapisu = rodzaj;
    var kanal = KANALY[o.K.kanal];
    if (typeof kanal !== 'function') {
      odmowaWOknie(o, { komunikat: TEKSTY.poprawkaBlad, pola: [] });
      return;
    }
    // Kanał „wizyta” potrzebuje zapisanych wizyt pacjenta (reguły 10 A i 12 A) — zapis czeka na odczyt z otwarcia okna
    // (aria-busy); kanał „poprawka” czyta wizyty sam w kroku zapisu.
    if (o.K.kanal === 'wizyta') poDanychOkna(o, function () { if (!o.zamkniete && !o.zapisywanie) kanal(o, rodzaj, !!dalej); });
    else kanal(o, rodzaj, !!dalej);
  }

  // Kanał „wizyta” (projekt raty 3, 4.2): tożsamość okna → moduły → świeża lista robocza (VildaGhPunkty.wczytaj) → ocena
  // modelu (ocenWstecznego / ocenEdycji / ocenUsuniecia — kopie, lista wejścia nietknięta; reguła 12 A z kontekstem
  // daneKanaluWizyty) → rejestr własnych zmian (PRZED zapisem listy) → VildaGhPunkty.zapisz (nieudany: lista dokumentu
  // i rejestr cofnięte, odmowa) → mostek do karty zaawansowanej → wskaźnik zapisu formularza → kopie pomiaru punktu w danych
  // okna Startu (lustraWizyty, 10 A — w tym samym kroku, bez await) → zmiana w oknie. Wizyta zapisuje się raz, po zamknięciu
  // okna (aktor z listą zmian, decyzja 1).
  // proba (O 1–3, tylko 'uniewaznienie'): { notatki, ponow } — notatki zapisane przed listą; każda odmowa przed zapisem listy
  // najpierw je cofa (odmowaPoNotatkach), zamknięcie okna — cofnijPoZamknieciu.
  function zapiszKanalemWizyty(o, rodzaj, dalej, proba) {
    var z = zal();
    var pokaz = function (x) { odmowaWOknie(o, x); };
    var tozsamosc = tozsamoscOkna(o);
    if (tozsamosc === 'obcy') { cofnijPoZamknieciu(o.K, proba); zamknijWymuszone(o, false, true); return; }
    if (tozsamosc) {
      odmowaPoNotatkach(o, proba, { komunikat: tozsamosc === 'innaLista' ? TEKSTY.innaLista : TEKSTY.zablokowana, pola: [] }, pokaz);
      return;
    }
    if (!gotoweModuly()) {
      odmowaPoNotatkach(o, proba, { komunikat: z.A && z.A.KOMUNIKATY ? z.A.KOMUNIKATY.odswiez : TEKSTY.brakModulow, pola: [] }, pokaz);
      return;
    }
    var L = z.A.wczytaj(), dane, op = operacjaOkna(o, rodzaj);
    try { dane = daneKanaluWizyty(o, L); } catch (e) { odmowaPoNotatkach(o, proba, { komunikat: TEKSTY.poprawkaBlad, pola: [] }, pokaz); return; }
    op.dane = dane;
    // Krok 3 (obrona w głąb): punktu z wcześniejszej wizyty się nie usuwa (ocenUsuniecia — TEKSTY.usuniecieWczesniejszego).
    if (rodzaj === 'usuniecie' && DECYZJE.uniewaznianieWczesniejszych && o.dane && o.dane.stan === 'ok') {
      op.wczesniejsze = wczesniejszePunkty(o.dane.wizyty, o.K.pid, o.K.visitId, L);
    }
    // ZM 2: „z tej wizyty” / „z wcześniejszej wizyty” w odmowie punktu wstecznego (tekstZajetegoWieku).
    if (rodzaj === 'wsteczny' && o.dane && o.dane.stan === 'ok') op.wczesniejsze = wczesniejszePunkty(o.dane.wizyty, o.K.pid, o.K.visitId, L);
    var r = ocenOperacji(L, op, 'wizyta');
    if (!r.ok) {
      odmowaPoNotatkach(o, proba, r, pokaz);
      return;
    }
    // 10 A: stary pomiar punktu prawdziwym pomiarem (lista historii albo pomiar otwartej wizyty) — kopie zostają.
    var rl = rodzajListy(rodzaj);
    var pz = punktyZmiany({ rodzaj: rl, przed: L, punkt: r.punkt }), prawdziwy = pz ? prawdziwyPomiar(pz.stary, dane) : true;
    // RW-13: „Zapisz zmiany” bez żadnej zmiany — zamknięcie bez zapisu i bez komunikatu.
    if (rodzaj === 'edycja' && r.bezZmian) { o.dirty = false; zamknijOkno(o, { fokus: true }); return; }
    o.zapisywanie = true; przyciskiZmiany(o);
    var K = o.K, punkt = r.punkt;
    var poprzedni = zapamietajWlasne(K, r.lista, rl === 'usuniecie' ? [o.punktId] : []);
    var wynik = z.A.zapisz(r.lista);
    if (!wynik.modul) {
      cofniecieWlasnych(poprzedni);
      try { w.ghTherapyPoints = L; } catch (e) { /* okno tylko do odczytu */ }
      o.zapisywanie = false;
      odmowaPoNotatkach(o, proba, { komunikat: z.Z.TEKSTY.bladZapisu, pola: [] }, pokaz);
      return;
    }
    // Poprawka D (decyzje właściciela 5A13 4–8): punkt jest już trwały (modul: true), więc dopiero teraz — w tym samym kroku,
    // przed mostkiem (importDoKarty) — znika wiersz ręczny Startu, z którego otwarto okno (usunWierszZrodlowy, z pomiarem pól
    // okna, z którego powstał punkt — op.pomiar). Odmowy i błąd zapisu listy kończą się wyżej: wiersz zostaje, znacznik też.
    // Po przeglądzie (decyzja 5A13 5, plansza 5A10 „tylko punkt otwarty przyciskiem”): znacznik zużywa PIERWSZY zapisany punkt
    // okna, także gdy wiersz został (np. inny wiek w oknie) — kolejny punkt po „Zapisz i dodaj kolejny” lekarz wpisuje sam,
    // więc wiersza nie usuwa.
    if (rodzaj === 'wsteczny' && o.zWiersza) {
      var zrodlowy = o.zWiersza;
      o.zWiersza = null;
      try { usunWierszZrodlowy(zrodlowy, punkt, dane, op.pomiar); } catch (e) { /* wiersz zostaje — pomiar co najmniej raz */ }
    }
    zachowajPomiaryWizyt(o, dane, L, r.lista);
    if (rodzaj === 'edycja') kostnyWierszaWizyty(dane, L, punkt);
    var zwloka = z.Z.importDoKarty();
    try {
      var S = w.VildaSaveStatusIndicator;
      if (S && typeof S.notifyExternalChange === 'function') S.notifyExternalChange('gh-point-saved');
    } catch (e) { /* wskaźnik sam przeliczy stan */ }
    try {
      lustraWizyty({ rodzaj: rl, przed: L, po: r.lista, punkt: punkt, prawdziwy: prawdziwy, biezacy: dane.pomiarOtwartej,
        startGotowy: dane.startGotowy });
    } catch (e) { /* błąd w danych okna Startu nie cofa zapisanej listy punktów */ }
    o.zmiany.push({ rodzaj: rodzajZmiany(rodzaj), punkt: kopiaDanych(punkt) });
    // L 8: linia stanu „…to teraz Kontynuacja leczenia…” (komunikatPoZmianie).
    if (r.naKontynuacje) o.zmiany[o.zmiany.length - 1].naKontynuacje = true;
    o.lista = r.lista;
    o.listaZapamietana = kopiaDanych(r.lista);
    o.mostekDo = Math.max(o.mostekDo, Date.now() + (zwloka == null ? 0 : zwloka) + ZAPAS_MOSTKA_MS);
    o.dirty = false; o.zapisywanie = false;
    if (dalej) {
      przyciskiZmiany(o);
      poZapisieKolejnego(o, punkt);
      // Lista robocza w bloku pod oknem modalnym — od razu, bez ogłoszeń (modalNad).
      zaplanujRysowanie();
      return;
    }
    zamknijOkno(o, { fokus: true, status: true });
  }

  // Operacja okna dla ocenOperacji: punkt (id i odcisk z otwarcia okna) i wartości pól (pomiar, wybór) — bez pól przy usunięciu.
  function operacjaOkna(o, rodzaj) {
    var op = { rodzaj: rodzaj };
    if (rodzaj !== 'wsteczny') { op.id = o.punktId; op.odcisk = o.odcisk; }
    if (rodzajListy(rodzaj) !== 'usuniecie') { op.pomiar = pomiarOknaZmiany(o); op.wybor = wyborOknaZmiany(o); }
    return op;
  }

  // ---- kanał „poprawka” („Tylko odczyt” najnowszej wizyty, stan 5a; projekt raty 3, 4.3–4.4; ustalenia D, G1–G8) ----

  // Lista, którą zmienia kolejna poprawka z tego okna: ostatnia lista łańcucha poprawek, przed pierwszą — lista pokazana.
  function listaPoprawki(o) { return o.lancuch ? o.lancuch.lista : o.pokazana; }
  // Ten sam pacjent Karty i ten sam sejf (bez stanu wizyty): sejf odblokowany, konto, sesja synchronizacji z chwili otwarcia
  // okna (K.token), pacjent karty = K.pid; panel — także panel pacjenta aktualny i należący do K.pid. Wspólne warunki
  // tożsamości (ustalenia D, G1–G8) — jedyne miejsce: tenSamSejf, panelPacjenta; korzystają z nich okno raty 2 i kanał
  // „wizyta” (tozsamoscOkna), kanał „poprawka”, historia i przeładowanie (tenSamPacjent) oraz aktor zapisu wizyty
  // (tozsamoscAktoraStan).
  function tenSamPacjent(K, panel) {
    if (!tenSamSejf(K) || pacjentKarty() !== K.pid) return false;
    return !panel || panelPacjenta(K.pid) === true;
  }
  // Sejf okna (ten sam obiekt, odblokowany), to samo konto i sesja synchronizacji z chwili otwarcia; wyjątek — fałsz.
  function tenSamSejf(K) {
    try {
      if (w.VildaVault !== K.vault || !K.vault.isUnlocked() || K.vault.getCurrentUser().userId !== K.userId) return false;
      K.vault.assertSyncOperationSession(K.token);
      return true;
    } catch (e) { return false; }
  }
  // Panel pacjenta (VildaPanelPacjent): true — brak panelu albo panel aktualny i należący do pid; false — nieaktualny albo
  // innego pacjenta; null — wyjątek przy odczycie (wywołujący traktuje jak obcy).
  function panelPacjenta(pid) {
    try {
      var P = w.VildaPanelPacjent;
      if (!P) return true;
      if (typeof P.nieaktualny === 'function' && P.nieaktualny() === true) return false;
      return !(typeof P.wlasciciel === 'function' && P.wlasciciel() !== pid);
    } catch (e) { return null; }
  }
  // Tożsamość okna poprawki — synchronicznie przed zapisem, po każdym await i jako expectedVisit.isCurrent sejfu (pod blokadą
  // pacjenta, tuż przed zapisem). null — aktualne; 'obcy' — okno zamknięte albo nie jest bieżącym oknem, Karta nieaktualna albo
  // poza Gabinetem, inny pacjent karty, sejf, konto, sesja albo panel pacjenta; 'wizyta' — pokazana wersja inna niż przy
  // otwarciu okna (tryb, wizyta, zapis, rewizja POKAZANA: w łańcuchu widok nie jest przeładowany — KR-8) albo wizyta zajęta.
  function tozsamoscPoprawki(o) {
    var K = o.K;
    try { if (o.zamkniete || okno !== o || !o.ctx.isCurrent() || o.ctx.presentation !== 'gabinet') return 'obcy'; }
    catch (e) { return 'obcy'; }
    if (!tenSamPacjent(K, true)) return 'obcy';
    var st = stanWizyty(K.pid);
    if (st.mode !== 'browse' || st.visitId !== K.visitId || st.snapshotId !== K.snapshotId || st.revision !== K.revision || st.busy) return 'wizyta';
    return null;
  }
  // Odmowa w oknie poprawki. Przyciski w czasie odczytu i zapisu zostają w kolejności fokusu (aria-disabled, przyciskiZmiany);
  // gdy fokus mimo to wyszedł z okna albo zniknął z paskiem potwierdzenia — wraca na przycisk, którym lekarz zapisywał
  // („Usuń punkt” w stopce po pasku potwierdzenia).
  function odmowaPoprawki(o, r) {
    var a = d.activeElement, zgubiony = !a || a === d.body || !o.dialog.contains(a) || a.disabled;
    var bylPasek = o.potwierdzenie;
    o.zapisywanie = false; o.wToku = null;
    odmowaWOknie(o, r);
    if (!zgubiony || o.zamkniete) return;
    var cel = bylPasek ? o.usun : (o.przyciskZapisu || o.zapisz);
    if (cel && cel.isConnected && !cel.disabled) cel.focus({ preventScroll: true });
  }
  // Tożsamość nieaktualna po await (G3): bez zapisu, bez komunikatu i bez przeładowania; okno, które jeszcze stoi, zamyka się
  // bez słowa (jak odmowa 'obcy' przed zapisem). Okno zamknięte przez gospodarza w trakcie zapisu (o.przerwany) — wynik
  // ustala ustalPrzerwana (ten sam pacjent: komunikat w bloku; inny pacjent, sejf, konto, sesja — cisza).
  function porzucPoprawke(o) {
    if (o.przerwany) { ustalPrzerwana(o); return; }
    o.zapisywanie = false;
    if (!o.zamkniete) zamknijWymuszone(o, false, true);
  }
  // Zapis kanałem „poprawka” (projekt raty 3, 4.3): tożsamość → moduły → ocena na liście okna (pola i reguły bez odczytu sejfu;
  // „Zapisz zmiany” bez zmian — zamknięcie, RW-13) → przyciski aria-busy → odczyt wizyt K.pid → PO AWAIT tożsamość → najnowsza
  // wizyta (CMP.latest, wierszPacjenta): ta sama wizyta i zapis, rewizja = rewizja łańcucha albo pokazana, inaczej T13 →
  // zbudujPoprawke (lista bazowa z wiersza sejfu = lista okna, inaczej T16; operacja na niej; zmienia się wyłącznie
  // ghTherapyPoints) → updateSnapshotPayload z expectedVisit (isCurrent = tożsamość okna, wyjątek → fałsz) → PO AWAIT tożsamość
  // → łańcuch { rev z pokwitowania, lista }, zmiana w oknie; „Zapisz i dodaj kolejny” — status w oknie (R9), inaczej zamknięcie
  // okna i przeładowanie widoku. Bez VildaGhPunkty.zapisz, mostka do karty i wskaźnika zapisu formularza (formularz
  // przeglądanej wizyty zmienia dopiero przeładowanie). Błędy (4.4): VISIT_REVISION_CHANGED — T13, blokada pacjenta zajęta
  // (vildaSaveBusy) — T14, inny — T15.
  function zapiszKanalemPoprawki(o, rodzaj, dalej) {
    o.przyciskZapisu = dalej ? o.kolejny : o.zapisz;
    var t = tozsamoscPoprawki(o);
    if (t === 'obcy') { zamknijWymuszone(o, false, true); return; }
    if (t) { odmowaPoprawki(o, { komunikat: TEKSTY.poprawkaRewizja, pola: [] }); return; }
    var z = zal();
    if (!gotoweModuly() || !gotowyKanalPoprawki()) {
      odmowaPoprawki(o, { komunikat: z.A && z.A.KOMUNIKATY ? z.A.KOMUNIKATY.odswiez : TEKSTY.brakModulow, pola: [] });
      return;
    }
    var op = operacjaOkna(o, rodzaj);
    // ZM 2: „z tej wizyty” / „z wcześniejszej wizyty” w odmowie punktu wstecznego — gdy okno ma już odczytane wizyty.
    if (rodzaj === 'wsteczny' && o.dane && o.dane.stan === 'ok') op.wczesniejsze = wczesniejszePunkty(o.dane.wizyty, o.K.pid, o.K.visitId, listaPoprawki(o));
    // Ocena wstępna na liście okna (złe pola i reguły bez odczytu sejfu); zapis liczy ocenę od nowa na liście wiersza sejfu
    // (zbudujPoprawke) — punkt wsteczny dostaje wtedy nowy identyfikator, a okno przyjmuje wynik tej drugiej oceny.
    var przed = listaPoprawki(o), wstepna = ocenOperacji(przed, op, 'poprawka');
    if (!wstepna.ok) { odmowaPoprawki(o, wstepna); return; }
    if (rodzaj === 'edycja' && wstepna.bezZmian) { o.dirty = false; zamknijOkno(o, { fokus: true }); return; }
    var K = o.K, rev = o.lancuch ? o.lancuch.rev : K.revision;
    o.zapisywanie = true; przyciskiZmiany(o);
    Promise.resolve().then(function () { return K.vault.getPatientVisits(K.pid); }).then(function (rows) {
      var t1 = tozsamoscPoprawki(o);
      if (t1 === 'obcy') { porzucPoprawke(o); return; }
      if (t1) { odmowaPoprawki(o, { komunikat: TEKSTY.poprawkaRewizja, pola: [] }); return; }
      var row;
      try { row = Array.isArray(rows) ? w.VildaHomeVisitComparisonModel.latest(K.pid, rows) : null; } catch (e) { row = null; }
      if (!wierszPacjenta(row, K.pid) || row.visitId !== K.visitId || row.snapshotId !== K.snapshotId || row.rev !== rev) {
        odmowaPoprawki(o, { komunikat: TEKSTY.poprawkaRewizja, pola: [] });
        return;
      }
      var budowa = zbudujPoprawke(row, K.pid, op, { przed: przed, wizyty: rows });
      if (!budowa.ok) { if (budowa.kod === 'obcy') porzucPoprawke(o); else odmowaPoprawki(o, budowa); return; }
      if (rodzaj === 'edycja' && budowa.ocena.bezZmian) { o.zapisywanie = false; o.dirty = false; zamknijOkno(o, { fokus: true }); return; }
      var isCurrent = function () { try { return tozsamoscPoprawki(o) === null; } catch (e) { return false; } };
      // Zapis w drodze do sejfu: wynik ustala ustalPrzerwana, gdy gospodarz zamknie okno przed jego końcem.
      o.wToku = { rodzaj: rodzaj, ocena: budowa.ocena };
      return K.vault.updateSnapshotPayload(K.pid, row.snapshotId, budowa.payload,
        { expectedVisit: { patientId: K.pid, snapshotId: row.snapshotId, visitId: row.visitId, revision: row.rev,
            contentDigest: K.vault.visitContentDigest(row.payload).catch(function () { return null; }), isCurrent: isCurrent },
          onLockWait: function () { czekaNaZapis(o); } })
        .then(function (receipt) { poZapisiePoprawki(o, rodzaj, dalej, budowa.ocena, receipt); },
          function (blad) { bladPoprawki(o, blad); });
    }).catch(function (blad) { bladPoprawki(o, blad); });
  }
  // Blokada pacjenta zajęta (zapis tego pacjenta w innej karcie albo panelu powłoki; sejf czeka najwyżej 30 s, potem T14):
  // tekst aplikacji „Czekam — …” w statusie okna (wzorzec P-ZAPISY-DWIE-KARTY) — tylko w bieżącym oknie tego pacjenta,
  // w trakcie zapisu. Znika z wynikiem: odmowa czyści status, „Zapisz i dodaj kolejny” wpisuje swój, zapis zamyka okno.
  function czekaNaZapis(o) {
    if (o.zamkniete || okno !== o || !o.zapisywanie || !tenSamPacjent(o.K, true) || !ramkaNaWierzchu()) return;
    wpiszStatus(o.gotowe, TEKSTY.czekamNaZapis, true);
  }
  function bladPoprawki(o, blad) {
    if (o.przerwany) { ustalPrzerwana(o); return; }
    if (o.zamkniete || !o.zapisywanie) return;
    var t = tozsamoscPoprawki(o);
    if (t === 'obcy') { porzucPoprawke(o); return; }
    var tekst = t || blad && blad.code === 'VISIT_REVISION_CHANGED' ? TEKSTY.poprawkaRewizja
      : (blad && blad.vildaSaveBusy === true ? TEKSTY.poprawkaBlokada : TEKSTY.poprawkaBlad);
    odmowaPoprawki(o, { komunikat: tekst, pola: [] });
  }
  function poZapisiePoprawki(o, rodzaj, dalej, ocena, receipt) {
    // Poprawka jest już w sejfie. Okno zamknięte, inny pacjent karty, panel, sejf, konto albo sesja — bez komunikatu i bez
    // przeładowania (G3).
    var t = o.zamkniete ? 'obcy' : tozsamoscPoprawki(o);
    if (t === 'obcy') { porzucPoprawke(o); return; }
    var punkt = ocena.punkt;
    o.wToku = null;
    o.lancuch = { rev: receipt && Number.isInteger(receipt.visitRevision) ? receipt.visitRevision : null, lista: kopiaDanych(ocena.lista) };
    o.zmiany.push({ rodzaj: rodzajZmiany(rodzaj), punkt: kopiaDanych(punkt) });
    o.lista = ocena.lista;
    o.dirty = false; o.zapisywanie = false;
    // Ten sam pacjent, a pokazana wersja zmieniła się albo wizyta jest zajęta ('wizyta'): poprawka zapisana, kolejnej z tego
    // okna już nie będzie — okno zamyka się jak po „Zapisz punkt”, a przeładowanie po zamknięciu samo ocenia widok (zajęta
    // wizyta — komunikat o zapisanej poprawce z ponowieniem po kliknięciu; inna wizyta — bez komunikatu).
    if (dalej && !t) { przyciskiZmiany(o); poZapisieKolejnego(o, punkt); return; }
    zamknijOkno(o, { fokus: true, status: true });
  }

  // Zapis poprawki przerwany zamknięciem okna przez gospodarza (o.przerwany: przebudowa Karty albo odtworzenie wspólnego stanu
  // w trakcie zapisu — np. przejście do bazy pacjentów z DocPro w powłoce): po zakończeniu albo odrzuceniu zapisu (także
  // przed wywołaniem sejfu) wynik ustala odczyt wiersza tej wizyty (getPatientVisits(K.pid), wierszPacjenta, ten visitId,
  // najwyższa rewizja): lista punktów = lista oczekiwana zapisu (rownaLista) — poprawka zapisana; inna albo brak zapisu —
  // niezapisana; błąd odczytu — nie wiadomo. Wyłącznie ten sam pacjent karty, panel, sejf, konto i sesja — przy zamknięciu
  // okna, przed odczytem i po nim — i to samo pokolenie stanu modułu (zatrzymajWszystko); inaczej cisza, jak dziś. Zapisana:
  // rejestr i przeładowanie widoku (C1) tylko przy spełnionym warunku 0, inaczej „Zapisano poprawkę. Otwórz wizytę ponownie…”
  // (przeladujPoPoprawce z opcją przerwany). Niezapisana: wcześniejsze poprawki łańcucha z tego okna — jak zapisane, z tekstem
  // błędu zamiast wyniku; bez łańcucha — tekst błędu w uwagach pacjenta (przeżywa zmianę wizyty i przebudowę Karty).
  function ustalPrzerwana(o) {
    var p = o.przerwany;
    if (!p || p.ustalony) return;
    p.ustalony = true;
    o.zapisywanie = false;
    var K = o.K, wToku = o.wToku;
    o.wToku = null;
    function aktualny() { return p.ten && p.gen === pokolenie && tenSamPacjent(K, true); }
    if (!aktualny()) return;
    var oczekiwana = wToku && wToku.ocena ? wToku.ocena.lista : null;
    var odczyt = oczekiwana ? Promise.resolve().then(function () { return K.vault.getPatientVisits(K.pid); }) : Promise.resolve([]);
    odczyt.then(function (rows) { return rows; }, function () { return null; }).then(function (rows) {
      if (!aktualny()) return;
      var row = null;
      (Array.isArray(rows) ? rows : []).forEach(function (r) {
        if (!wierszPacjenta(r, K.pid) || r.visitId !== K.visitId || r.deletedAtISO) return;
        if (!row || (r.rev || 0) > (row.rev || 0)) row = r;
      });
      var lista = row && Array.isArray(row.payload.ghTherapyPoints) ? row.payload.ghTherapyPoints : [];
      if (oczekiwana && row && rownaLista(lista, oczekiwana)) {
        var zmiany = o.zmiany.concat([{ rodzaj: rodzajZmiany(wToku.rodzaj), punkt: kopiaDanych(wToku.ocena.punkt) }]);
        wynikPrzerwanej(K, { rev: row.rev, lista: kopiaDanych(oczekiwana) }, zmiany, null);
        return;
      }
      var tekst = !Array.isArray(rows) ? TEKSTY.przerwanyNieWiadomo
        : (wToku && wToku.rodzaj === 'usuniecie' || !wToku && o.rodzajZapisu === 'usuniecie' ? TEKSTY.przerwanyNieusuniety : TEKSTY.przerwanyNiezapisany);
      if (o.lancuch && o.zmiany.length) { wynikPrzerwanej(K, o.lancuch, o.zmiany.slice(), tekst); return; }
      uwagi.set(K.pid, Object.assign(komunikatNowy(tekst, null, false), { stan: 'blad' }));
      przebudowano(K.pid);
      zaplanujRysowanie();
    });
  }
  // Poprawki przerwanego okna zapisane w sejfie (lancuch: { rev, lista } — ostatnia zapisana): rejestr dla gospodarza i
  // przeładowanie widoku (blad — tekst zamiast wyniku, gdy ostatnia poprawka się nie zapisała).
  function wynikPrzerwanej(K, lancuch, zmiany, blad) {
    zapamietajPoprawke(K, lancuch, zmiany.filter(function (x) { return x.rodzaj === 'usunieto'; })
      .map(function (x) { return x.punkt && x.punkt.id; }));
    przeladujPoPoprawce(K, { visitId: K.visitId, snapshotId: K.snapshotId, rev: lancuch.rev }, zmiany, { przerwany: true, blad: blad });
  }

  // ---- przeładowanie pokazanej wizyty po poprawce (sonda K0, C1; KR-1, KR-2) ----
  // Bez przeładowania Karta pokazuje nową listę, ale formularz i Analiza starą, a „Edytuj wizytę z …” i porównanie nie
  // działają (VildaHomeEncounter zostaje przy starej rewizji). Sekwencja (C1): warunek wejścia → capturePatientScreen →
  // openOverview('treatment') PRZED wczytaniem → VildaHomeEncounter.load(…, 'restore', dokładnie ta rewizja, strażnik bez
  // stanu wizyty, onApply) → sukces tylko przy ok i stanie wizyty z tą rewizją. Ponowienie wyłącznie po kliknięciu.
  function zapomnijNajnowsza(pid) {
    var p = String(pid) + '|';
    Array.from(najnowsze.keys()).forEach(function (k) { if (k.indexOf(p) === 0) najnowsze.delete(k); });
  }
  function ekranPacjenta(naEkranie) { try { return !!naEkranie && naEkranie() === true; } catch (e) { return false; } }
  // Karta pokazuje nadal tę wizytę i zapis w trybie przeglądania (także poza ekranem — inny panel powłoki, ekran Gabinetu).
  function taSamaWizyta(st, snap) {
    return st.mode === 'browse' && st.visitId === snap.visitId && st.snapshotId === snap.snapshotId;
  }
  // opcje (zapis przerwany przez gospodarza — ustalPrzerwana): przerwany — warunek 0 niespełniony przy tym samym pacjencie
  // daje „Zapisano poprawkę. Otwórz wizytę ponownie…” (z ponowieniem po kliknięciu) zamiast ciszy; blad — tekst błędu zamiast
  // wyniku (ostatnia poprawka okna się nie zapisała).
  function przeladujPoPoprawce(K, snap, zmiany, opcje) {
    var od = Date.now(), naEkranie, op = opcje || {}, blad = op.blad || null;
    // 0. Warunek wejścia (raz, synchronicznie): ten sam pacjent karty, panel, sejf i sesja; Karta pacjenta na ekranie;
    //    pokazana ta sama wizyta i zapis. Inny pacjent albo zmieniony sejf, konto, sesja — cisza. Karta tego pacjenta z tą
    //    wizytą poza ekranem (inny panel powłoki): przycisk karty w menu powłoki wraca do otwartej Karty bez ponownego
    //    wczytania wizyty (keepOpenChart, P-KARTA-Z-MENU) — poprawka zapisana, widok nieodświeżony (wynik czeka w bloku,
    //    ponowienie po kliknięciu). Inna wizyta albo tryb — cisza (zapis przerwany — jak wyżej).
    try { naEkranie = w.VildaHomeGabinet.capturePatientScreen(K.pid); } catch (e) { naEkranie = null; }
    if (!tenSamPacjent(K, true)) return;
    var st = stanWizyty(K.pid), ta = taSamaWizyta(st, snap);
    if (!ekranPacjenta(naEkranie) || !ta) {
      if (op.przerwany || ta) bezOdswiezenia(K, snap, zmiany, od, blad);
      return;
    }
    // Karta na Starcie, ale pod inną powierzchnią powłoki: przeładowanie wyciągnęłoby Kartę na wierzch — poprawka zapisana,
    // widok nieodświeżony (ponowienie po kliknięciu).
    if (!ramkaNaWierzchu()) { bezOdswiezenia(K, snap, zmiany, od, blad); return; }
    // Pokazana ta sama wersja co przy otwarciu okna (STARA rewizja — KR-8), wizyta wolna. Już pokazana rewizja łańcucha —
    // jak po przeładowaniu. Inna rewizja albo wizyta zajęta — poprawka zapisana, widok nieprzeładowany (ponowienie po kliknięciu).
    if (!st.busy && st.revision === snap.rev) { poPrzeladowaniu(K, zmiany, od, blad); return; }
    if (st.revision !== K.revision || st.busy) { bezOdswiezenia(K, snap, zmiany, od, blad); return; }
    przeladuj(K, snap, zmiany, od, naEkranie, blad);
  }
  function przeladuj(K, snap, zmiany, od, naEkranie, blad) {
    var wpis = { K: K, snap: snap, zmiany: zmiany, od: od, blad: blad || null,
      komunikat: Object.assign(komunikatNowy(TEKSTY.odswiezamWidok, od, false), { odRazu: true }) };
    przeladowania.set(K.pid, wpis);
    wyniki.delete(kluczWizyty(K.pid, K.visitId));
    zapomnijNajnowsza(K.pid);
    // 1–2. Sekcja „Leczenie” PRZED wczytaniem (po wczytaniu Karta wraca do „antro”; nigdy po load).
    try { w.VildaHomeGabinet.openOverview('treatment'); } catch (e) { /* wczytanie i tak przebudowuje Kartę */ }
    zaplanujRysowanie();
    // 3. Dokładnie ta rewizja. Strażnik: sejf, konto, sesja, pacjent karty — bez VildaHomeEncounter.state (KR-1). Ekran
    //    pacjenta tylko do zastosowania danych (onApply — „Retire that surface check only at the accepted-load boundary”).
    var ekranDoZastosowania = true;
    var isCurrent = function () {
      try { return przeladowania.get(K.pid) === wpis && (!ekranDoZastosowania || ekranPacjenta(naEkranie)) && tenSamPacjent(K, false); }
      catch (e) { return false; }
    };
    // Wywołanie synchroniczne: wizyta jest zajęta (busy) od razu — blok nie pokaże w tym czasie stanu bez przeładowania.
    var wczytanie;
    try {
      wczytanie = w.VildaHomeEncounter.load(K.pid, 'restore', { visitId: snap.visitId, snapshotId: snap.snapshotId, rev: snap.rev },
        isCurrent, function () { ekranDoZastosowania = false; });
    } catch (e) { wczytanie = Promise.resolve(false); }
    Promise.resolve(wczytanie).then(function (ok) { koniecPrzeladowania(wpis, ok === true, naEkranie); },
      function () { koniecPrzeladowania(wpis, false, naEkranie); });
  }
  function koniecPrzeladowania(wpis, ok, naEkranie) {
    var K = wpis.K, snap = wpis.snap;
    // Zastąpione albo wyczyszczone (zmiana pacjenta, czyszczenie stanu, blokada sejfu) — bez śladu.
    if (przeladowania.get(K.pid) !== wpis) return;
    przeladowania.delete(K.pid);
    zaplanujRysowanie();
    // 6. Inny pacjent karty, sejf, konto, sesja albo panel pacjenta (ustalenia D: po każdym await) — cisza, bez ponowienia.
    if (!tenSamPacjent(K, true)) return;
    var st = stanWizyty(K.pid);
    // 4. Sukces: ok i stan wizyty „browse” tej wizyty z rewizją łańcucha — dopiero wtedy „ Wskaźniki przeliczone.”. Komunikat
    //    w wynikach bloku (przeżywa przebudowę Karty), z przywróceniem bloku do widoku (5).
    if (ok && st.mode === 'browse' && st.visitId === snap.visitId && st.snapshotId === snap.snapshotId && st.revision === snap.rev) {
      poPrzeladowaniu(K, wpis.zmiany, wpis.od, wpis.blad);
      return;
    }
    // 6. Nieudane: poprawka zapisana, widok nieodświeżony — przy Karcie pacjenta na ekranie albo przy Karcie z tą wizytą poza
    //    ekranem (inny panel powłoki; powrót przyciskiem karty w menu nie wczytuje wizyty — warunek 0). Lekarz poza Kartą
    //    z inną wizytą albo trybem — cisza.
    if (!ekranPacjenta(naEkranie) && !taSamaWizyta(st, snap)) return;
    bezOdswiezenia(K, snap, wpis.zmiany, wpis.od, wpis.blad);
  }
  // Wynik w bloku: komunikat po zmianie (komunikatPoZmianie); blad — tekst błędu przerwanego zapisu (ustalPrzerwana).
  function komunikatPoprawki(zmiany, ok, blad) { return blad ? { stan: 'blad', tekst: blad } : komunikatPoZmianie(zmiany, 'browse', ok); }
  function poPrzeladowaniu(K, zmiany, od, blad) {
    var kom = komunikatPoprawki(zmiany, true, blad);
    if (kom) {
      wyniki.set(kluczWizyty(K.pid, K.visitId), Object.assign(komunikatNowy(kom.tekst, od, true),
        { K: { pid: K.pid, visitId: K.visitId, mode: 'browse' }, stan: kom.stan, przywroc: true }));
    }
    przebudowano(K.pid);
    zaplanujRysowanie();
  }
  function bezOdswiezenia(K, snap, zmiany, od, blad) {
    var kom = komunikatPoprawki(zmiany, false, blad);
    if (!kom) return;
    wyniki.set(kluczWizyty(K.pid, K.visitId), Object.assign(komunikatNowy(kom.tekst, od, true),
      { K: { pid: K.pid, visitId: K.visitId, mode: 'browse' }, stan: kom.stan, ponow: { K: K, snap: snap, zmiany: zmiany, blad: blad || null } }));
    zapomnijNajnowsza(K.pid);
    przebudowano(K.pid);
    zaplanujRysowanie();
  }
  // „Odśwież widok wizyty” (C1 p. 6): ponowienie wyłącznie po kliknięciu lekarza i ze świeżym sprawdzeniem — ten sam pacjent
  // Karty, panel, sejf i sesja, Karta pacjenta na ekranie, pokazana ta sama wizyta i zapis, wizyta wolna.
  function ponowPrzeladowanie(c) {
    if (c.zniszczony || !c.ctx.isCurrent()) return;
    var pid = c.ctx.patientId, st = stanWizyty(pid), x = st.visitId ? wyniki.get(kluczWizyty(pid, st.visitId)) : null;
    if (!x || !x.ponow || przeladowania.has(pid)) { rysuj(c); return; }
    var K = x.ponow.K, snap = x.ponow.snap, naEkranie;
    try { naEkranie = w.VildaHomeGabinet.capturePatientScreen(K.pid); } catch (e) { naEkranie = null; }
    if (String(K.pid) !== String(pid) || !tenSamPacjent(K, true) || !ekranPacjenta(naEkranie) || st.mode !== 'browse'
      || st.visitId !== snap.visitId || st.snapshotId !== snap.snapshotId || st.busy) { rysuj(c); return; }
    przeladuj(K, snap, x.ponow.zmiany, Date.now(), naEkranie, x.ponow.blad);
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
    if (o.pierwszy && o.typ === 'continue') {
      // L 3: pierwszy punkt jako Kontynuacja — podpowiedź na górze okna, opis okna (aria-describedby).
      var pk = el('p', 'vpt-ghp-first-hint', TEKSTY.kontynuacjaPierwsza
        + (o.pm && o.pm.wiekMies > 0 ? ' ' + TEKSTY.kontynuacjaTenSamWiek(wiekTekstM(o.pm.wiekMies)) : ''));
      pk.id = 'vptGhpFirst-' + n;
      dialog.setAttribute('aria-describedby', pk.id);
      body.appendChild(pk);
    } else dialog.removeAttribute('aria-describedby');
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
    var dom = domyslneFormularza(o.L0, o.typ, obliczenieWizyty());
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
    o.zapisz = el('button', 'vpt-button vpt-primary', o.typ === 'start' ? TEKSTY.zapiszWlaczenie
      : (o.pierwszy && o.typ === 'continue' ? TEKSTY.zapiszKontynuacje : TEKSTY.zapiszPunkt));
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
    if (o.typ === 'start' || o.pierwszy) {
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
    if (o.tryb === 'laczenie') { var h = o.dialog.querySelector('h2'); if (h) h.focus({ preventScroll: true }); return; }
    // Krok 5-0, C: komputer — „Wiek: lata” Włączenia; telefon — nagłówek okna (jak „Dodaj punkt wsteczny”).
    if (o.tryb === 'kurs-wcz') {
      var k0 = !telefon() && o.pola ? o.pola['w-lata'] : null;
      k0 = k0 || o.dialog.querySelector('h2');
      if (k0) k0.focus({ preventScroll: true });
      return;
    }
    if (o.tryb) { fokusOknaZmiany(o); return; }
    var cel;
    if (o.krok === 1) cel = o.dialog.querySelector('input[type="radio"]:checked') || o.dialog.querySelector('input[type="radio"]:not(:disabled)');
    else if (!telefon()) cel = o.dawka;
    cel = cel || o.dialog.querySelector('h2');
    if (cel) cel.focus({ preventScroll: true });
  }

  function klawiszOkna(o, event) {
    if (event.key === 'Escape') {
      event.preventDefault(); event.stopPropagation();
      // Pasek potwierdzenia usunięcia (R11): Escape wraca do stopki edycji (fokus na „Usuń punkt”), nie zamyka okna; w czasie
      // zapisu — nic (odczyt danych okna, poDanychOkna — zamyka jak zwykle).
      if (o.zapisywanie && !o.czekaNaDane) return;
      if (o.potwierdzenie) ukryjPasek(o, true); else prosbaZamkniecia(o);
      return;
    }
    if (event.key !== 'Tab') return;
    // Pułapka Tab pomija elementy ciała bezwładnego w czasie potwierdzenia usunięcia ([inert]).
    var pola = Array.from(o.dialog.querySelectorAll('button, input, select')).filter(function (x) {
      return !x.disabled && x.getClientRects().length && !(x.type === 'radio' && !x.checked) && !x.closest('[inert]');
    });
    if (!pola.length) return;
    var pierwsze = pola[0], ostatnie = pola[pola.length - 1], a = d.activeElement;
    // Fokus na elemencie okna spoza listy (nagłówek h2 z tabIndex -1 — fokus po otwarciu i po „Zapisz i kolejny” na telefonie,
    // samo okno): przed pierwszym elementem listy Shift+Tab idzie na ostatni, za ostatnim Tab — na pierwszy; inaczej fokus
    // wyszedłby z okna modalnego do dokumentu pod nim albo do powłoki app.html (WCAG 2.4.3).
    var poza = !a || !o.dialog.contains(a), spoza = !poza && pola.indexOf(a) < 0;
    var przedPierwszym = spoza && (a === o.dialog || !!(a.compareDocumentPosition(pierwsze) & 4 /* FOLLOWING */));
    var zaOstatnim = spoza && a !== o.dialog && !!(a.compareDocumentPosition(ostatnie) & 2 /* PRECEDING */);
    if (event.shiftKey && (a === pierwsze || poza || przedPierwszym)) { event.preventDefault(); ostatnie.focus(); }
    else if (!event.shiftKey && (a === ostatnie || poza || zaOstatnim)) { event.preventDefault(); pierwsze.focus(); }
  }

  function klikOkna(o, event) {
    if (event.target === o.dialog) { prosbaZamkniecia(o); return; }
    var b = event.target.closest && event.target.closest('[data-gh-point-action]');
    if (!b || !o.dialog.contains(b) || b.disabled || b.getAttribute('aria-disabled') === 'true') return;
    var akcja = b.dataset.ghPointAction;
    if (o.tryb === 'laczenie') {
      if (akcja === 'close') prosbaZamkniecia(o);
      else if (akcja === 'save') zapiszLaczenie(o);
      return;
    }
    if (o.tryb === 'kurs-wcz') {
      if (akcja === 'close') prosbaZamkniecia(o);
      else if (akcja === 'save') zapiszKursWcz(o);
      else if (akcja === 'history') przelaczHistorieKursu(o, b.dataset.ghCourseSection === 'z' ? 'z' : 'w');
      else if (akcja === 'history-pick') wybierzZHistoriiKursu(o, b);
      return;
    }
    if (o.tryb) {
      if (akcja === 'close') prosbaZamkniecia(o);
      else if (akcja === 'save') zapiszZmiane(o, o.tryb, false);
      else if (akcja === 'save-next' && o.tryb === 'wsteczny') zapiszZmiane(o, 'wsteczny', true);
      else if (akcja === 'igf') przelaczIgf(o);
      else if (akcja === 'history') przelaczHistorie(o);
      else if (akcja === 'history-pick') wybierzZHistorii(o, b);
      else if (akcja === 'delete') prosbaUsuniecia(o);
      else if (akcja === 'cancel-delete') ukryjPasek(o, true);
      else if (akcja === 'confirm-delete') potwierdzUsuniecie(o);
      else if (akcja === 'confirm-invalidate') potwierdzUniewaznienie(o);
      else if (akcja === 'confirm-course') potwierdzKurs(o);
      // Krok 5-0, C: okno punktu wstecznego zamyka się (pytanie o niezapisane pola — prosbaZamkniecia), otwiera się okno
      // wcześniejszego kursu z tym samym przyciskiem otwierającym.
      else if (akcja === 'kurs-wcz' && o.tryb === 'wsteczny') otworzKursWczesniejszy(o.c, o.opener);
      return;
    }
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
    if (o.tryb === 'laczenie') { if (event.type === 'change') wyborLaczenia(o, event.target); return; }
    if (o.tryb === 'kurs-wcz') {
      o.dirty = true;
      if (alertOkna(o) && event.type === 'input') ustawAlert(o, '');
      syncKursu(o, event.target);
      return;
    }
    if (o.tryb && o.pasek && o.pasek.contains(event.target)) { polePaska(o, event.target); return; }
    if (o.tryb) {
      o.dirty = true;
      if (alertOkna(o) && event.type === 'input') ustawAlert(o, '');
      syncZmiany(o, event.target, event.type === 'change');
      return;
    }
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

  // P-WYLOGUJ-PYTANIE: „Wyloguj się” pyta jak prosbaZamkniecia. Zmiany czekające na zapis wizyty też jeszcze nie są w karcie.
  function niezapisane(o) {
    return !o.zamkniete && !!(o.dirty || o.zapisywanie && !o.czekaNaDane || o.K.kanal === 'wizyta' && o.zmiany && o.zmiany.length);
  }
  function prosbaZamkniecia(o) {
    if (!o || o.zamkniete) return true;
    // W czasie zapisu — nie; w czasie samego odczytu danych okna (poDanychOkna, o.czekaNaDane) — tak.
    if (o.zapisywanie && !o.czekaNaDane) return false;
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
    // Wpis historii okna: cofnięcie albo usunięcie w miejscu (wpisHistorii — od chwili zamknięcia, bez odraczania).
    if (releaseBack) { try { releaseBack(); } catch (e) { /* host już zwolnił powrót */ } }
    // Punkt usunięty z tego okna: zamknięcie okna modalnego przywraca fokus na element sprzed otwarcia — „Edytuj” usuniętego
    // punktu. Na czas zamknięcia ten przycisk jest bezwładny (bez fokusu); fokus ustawia oddajFokus (fokus zapasowy bloku).
    // Tak samo, gdy fokus jest poza tym dokumentem (powłoka app.html — nagłówek, menu, inna powierzchnia powłoki):
    // przywrócenie fokusu przez okno modalne przeniosłoby go do ramki i zamknęło powierzchnię powłoki, na której pracuje
    // użytkownik.
    var bezPowrotu = (!maFokus() || o.zmiany && o.zmiany.some(function (x) { return x.rodzaj === 'usunieto' || x.rodzaj === 'uniewazniono' || x.rodzaj === 'polaczono' || x.rodzaj === 'kurs'; })) && o.opener
      && o.opener.isConnected && !o.opener.inert ? o.opener : null;
    if (bezPowrotu) bezPowrotu.inert = true;
    if (o.dialog.open) { try { o.dialog.close(); } catch (e) { /* okno już zamknięte */ } }
    if (bezPowrotu) bezPowrotu.inert = false;
    if (release) { try { release(); } catch (e) { /* host już zwolnił okno */ } }
    o.dialog.querySelectorAll('input,select').forEach(function (f) { try { f.value = ''; } catch (e) { /* pole tylko do odczytu */ } });
    o.dialog.remove();
    o.dialog.replaceChildren();
    // Rata 3, kanał „wizyta”: zmiany listy roboczej z tego okna („Zapisz i dodaj kolejny”, zapis, usunięcie) zapisuje JEDEN
    // zapis wizyty po zamknięciu okna (decyzja 1; KR-9: aktor rejestrowany przy zamknięciu, limit gotowości liczy się od
    // zamknięcia). Rejestracja przed oddaniem widoku gospodarzowi — przebudowa Karty pokazuje od razu „Zapisywanie wizyty…”.
    // Zamknięcie przez zmianę pacjenta, czyszczenie stanu, blokadę sejfu i odtworzenie (bezAktora) — bez zapisu wizyty.
    if (o.tryb && o.K.kanal === 'wizyta' && o.zmiany.length && !(opcje && opcje.bezAktora)) {
      zarejestruj(o.K, o.zmiany, o.listaZapamietana, o.mostekDo);
    }
    // Kanał „poprawka”: poprawki z tego okna są już w sejfie — po zamknięciu (nie wymuszonym zmianą pacjenta, czyszczeniem,
    // blokadą sejfu albo odtworzeniem) przeładowanie pokazanej wizyty (C1). Rejestr dla gospodarza przed oddaniem widoku:
    // sekcja GH zostaje także po usunięciu ostatniego punktu. Okno zamknięte W TRAKCIE zapisu poprawki (gospodarz przebudował
    // Kartę, odtworzył wspólny stan albo zmienił wizytę) — wynik zapisu jeszcze nieznany: rejestr, przeładowanie i komunikat
    // (także dla wcześniejszych poprawek łańcucha) dopiero po zakończeniu zapisu (ustalPrzerwana). Zmiana pacjenta, czyszczenie
    // stanu i blokada sejfu (o.bezWyniku) — bez wyniku.
    if (o.tryb && o.K.kanal === 'poprawka' && o.zapisywanie && !o.czekaNaDane && !o.bezWyniku) {
      o.przerwany = { gen: pokolenie, ten: tenSamPacjent(o.K, false), ustalony: false };
    }
    var przeladuj = !!(o.tryb && o.K.kanal === 'poprawka' && o.lancuch && o.zmiany.length && !o.przerwany
      && !(opcje && opcje.bezAktora));
    if (przeladuj) {
      zapamietajPoprawke(o.K, o.lancuch, o.zmiany.filter(function (x) { return x.rodzaj === 'usunieto'; })
        .map(function (x) { return x.punkt && x.punkt.id; }));
    }
    try { o.ctx.onEditingChange(false); } catch (e) { /* widok gospodarza już zniknął */ }
    if (opcje && opcje.status) zaplanujRysowanie();
    oddajFokus(o, opcje);
    if (przeladuj) przeladujPoPoprawce(o.K, { visitId: o.K.visitId, snapshotId: o.K.snapshotId, rev: o.lancuch.rev }, o.zmiany.slice());
  }
  function oddajFokus(o, opcje) {
    var pid = o.K.pid, opener = o.opener;
    if (!opcje || !opcje.fokus || !o.ctx.isCurrent()) return;
    // Fokus poza tym dokumentem (powłoka app.html: nagłówek, menu, inna powierzchnia powłoki) — zostaje tam, gdzie jest:
    // fokus w ramce zabrałby go użytkownikowi i zamknąłby powierzchnię powłoki, na której pracuje (jak rysuj: maFokus).
    if (!maFokus()) return;
    // Punkt usunięty z tego okna: jego „Edytuj” (opener) stoi jeszcze w bloku do przebudowy (kanał „poprawka” — do
    // przeładowania widoku), ale punktu już nie ma — od razu fokus zapasowy bloku (status z wynikiem albo nagłówek), nigdy
    // „Edytuj” usuniętego punktu ani pierwsze „Edytuj” (projekt raty 3, 2.5).
    var usunieto = !!(o.zmiany && o.zmiany.some(function (x) { return x.rodzaj === 'usunieto' || x.rodzaj === 'uniewazniono' || x.rodzaj === 'polaczono' || x.rodzaj === 'kurs'; }));
    if (!usunieto && opener && opener.isConnected && !nieaktywny(opener)) { opener.focus({ preventScroll: true }); return; }
    // Przycisk otwierający zniknął z przebudową bloku: ten sam przycisk w nowym bloku (punkt wsteczny; „Edytuj” — po kluczu
    // punktu); nieaktywny — fokus zapasowy bloku i pamięć fokusu (wróci na przycisk, gdy się uaktywni).
    var akcja = o.tryb === 'wsteczny' || o.tryb === 'kurs-wcz' ? 'gh-add-retro'
      : (o.tryb === 'edycja' ? 'gh-edit' : (o.tryb === 'laczenie' ? 'gh-merge' : null));
    var kluczAkcji = o.tryb === 'edycja' || o.tryb === 'laczenie' ? o.klucz : null;
    bloki.forEach(function (c) {
      if (c.ctx.patientId !== pid || !c.slot || !c.slot.isConnected) return;
      // F3 (2026-12-10): blok już dał fokus linii stanu z nowym komunikatem (rysowanie przy zamknięciu okna) — fokus zostaje
      // na niej; przeniesienie na nagłówek kazałoby czytnikowi czytać dalej, a komunikat zapisu przyjdzie w tej samej linii.
      if (c.status && c.status.isConnected && d.activeElement === c.status && c.status.textContent) return;
      var cel = akcja ? (usunieto ? null : przyciskAkcji(c.slot, akcja, kluczAkcji))
        : (o.pierwszy && o.typ === 'continue' && c.slot.querySelector('[data-treatment-action="gh-start-continue"]'))
          || c.slot.querySelector('[data-treatment-action="gh-add-visit"],[data-treatment-action="gh-start"]');
      if (cel && !nieaktywny(cel)) cel.focus({ preventScroll: true });
      else {
        fokusZapasowy(c);
        if (akcja && cel) zapamietajFokus(pid, akcja, kluczAkcji);
      }
    });
  }

  // bezAktora: zamknięcie przez zmianę pacjenta, czyszczenie stanu, blokadę sejfu, odtworzenie stanu albo zamknięcie strony —
  // zmiany listy roboczej z okna nie uruchamiają zapisu wizyty.
  function zamknijWymuszone(o, info, bezAktora) {
    if (!o || o.zamkniete) return;
    // Kanał „poprawka”: zapis w toku mógł już trafić do sejfu — też bez zdania „Nic nie zapisano.”. Okno czekające
    // tylko na odczyt danych okna (czekaNaDane) niczego jeszcze nie wysłało — zdanie „Nic nie zapisano.” zostaje.
    var bylyZmiany = !!(o.zmiany && o.zmiany.length || o.zapisywanie && !o.czekaNaDane);
    zamknijOkno(o, { fokus: false, status: true, bezAktora: !!bezAktora });
    // Zmiana wizyty przebudowuje Kartę — komunikat czeka na koniec tej przebudowy. Okno ze zmianami już w liście roboczej
    // — bez zdania „Nic nie zapisano.” (wynik da aktor wizyty).
    if (info && !bylyZmiany) { uwagi.set(o.K.pid, komunikatNowy(TEKSTY.zamknietoZmiana, null, false)); przebudowano(o.K.pid); zaplanujRysowanie(); }
  }

  function odmowa(o, tekst) {
    o.alert.textContent = tekst;
    if (o.zapisz) o.zapisz.disabled = o.zapisywanie;
  }

  // S2: tożsamość konta, sesji sejfu, pacjenta karty i dokumentu, wizyty i listy roboczej — synchronicznie przed zapisem.
  function tozsamoscOkna(o) {
    var K = o.K;
    try { if (!o.ctx.isCurrent()) return 'obcy'; } catch (e) { return 'obcy'; }
    if (!tenSamPacjent(K, true)) return 'obcy';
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
    if (n) { odmowa(o, trescUszkodzonych(n, true)); return; }
    // S8: zapis = pomiar pokazany w oknie.
    var pm = pomiarWizyty(o.K.visitId);
    if (!pm.gotowy) { odmowa(o, TEKSTY.pomiarNiegotowy); return; }
    if (!pm.kompletny) { odmowa(o, TEKSTY.pomiarBrak); return; }
    if (kluczPomiaru(pm) !== o.kluczPm) {
      o.pm = pm; o.kluczPm = kluczPomiaru(pm); liniaPomiaru(o); syncOkno(o, null);
      odmowa(o, TEKSTY.pomiarZmieniony);
      return;
    }
    if (z.Z.zajetyMiesiac(L, pm.wiekMies)) { odmowa(o, z.Z.TEKSTY.zajetyMiesiac(pm.wiekMies)); return; }
    var wybor = { typ: o.typ, program: o.program.value, preparat: o.preparat.value, podawana: z.Z.liczba(o.dawka.value),
      igf1: z.Z.liczba(o.igf1.value) == null ? '' : z.Z.liczba(o.igf1.value),
      dniIgf: z.Z.liczba(o.dniIgf.value) == null ? '' : z.Z.liczba(o.dniIgf.value) };
    var r = z.Z.przygotujPunkt(z.A, L, pm, wybor);
    if (!r.ok) { odmowa(o, r.komunikat); return; }
    o.zapisywanie = true;
    o.zapisz.disabled = true; if (o.lewy) o.lewy.disabled = true;
    var po = L.concat([r.punkt]);
    // Rejestr własnych zmian (rata 3) — przed zapisem listy, cofany przy nieudanym zapisie.
    var poprzedni = zapamietajWlasne(o.K, po, []);
    var wynik = z.A.zapisz(po);
    if (!wynik.modul) {
      cofniecieWlasnych(poprzedni);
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
    zarejestruj(o.K, [{ rodzaj: 'dodano', punkt: r.punkt }], po, Date.now() + (zwloka == null ? 0 : zwloka) + ZAPAS_MOSTKA_MS);
    o.dirty = false; o.zapisywanie = false;
    zamknijOkno(o, { fokus: true, status: true });
  }

  // ---------- aktor zapisu wizyty (poziom modułu; przeżywa przebudowę Karty) ----------

  // Tożsamość aktora: pacjent karty, ten sam sejf, konto i sesja synchronizacji, właściciel panelu pacjenta (rata 3,
  // ustalenia D). Niezgodność — koniec bez zapisu i bez komunikatu.
  function tozsamoscAktora(K) { return tozsamoscAktoraStan(K) === 'ok'; }
  // 'ok'; 'obcy' — inny pacjent karty, sejf, konto albo sesja; 'panel' — panel pacjenta jeszcze nie należy do pacjenta
  // aktora (np. chwilowo w trakcie wczytywania): pętla czeka (w limicie gotowości), zapis i jego wynik wymagają 'ok'.
  function tozsamoscAktoraStan(K) {
    if (!tenSamPacjent(K, false)) return 'obcy';
    var panel = panelPacjenta(K.pid);
    return panel === true ? 'ok' : (panel === false ? 'panel' : 'obcy');
  }
  function gotowyDoZapisu(a, st) {
    var K = a.K;
    if (st.busy || okno || Date.now() < a.mostekDo) return false;
    try {
      // Gabinet nadal wiąże formularz z tą wizytą tego pacjenta (ekran pacjenta). Na starcie Gabinetu i w formularzu nowej
      // osoby wizyta i bieżący pacjent zostają jeszcze przy pacjencie aktora — aktor wtedy nie zapisuje wizyty (czeka w limicie
      // gotowości; po limicie komunikat o niezapisanej wizycie wraca z Kartą tego pacjenta).
      var G = w.VildaHomeGabinet, b = G && typeof G.captureVisitBinding === 'function' ? G.captureVisitBinding(K.pid) : null;
      if (!b || b.blocked || !b.visitContext || b.visitContext.visitId !== K.visitId) return false;
      if (w.VildaHomePatientNative && typeof w.VildaHomePatientNative.hasOpenInlineEditor === 'function' && w.VildaHomePatientNative.hasOpenInlineEditor()) return false;
      if (!w.VildaDataImportExport.getSaveReadiness().ready) return false;
      var S = w.VildaSaveStatusIndicator, decyzja = S && typeof S.getCurrentDecision === 'function' ? S.getCurrentDecision() : null;
      if (!decyzja || !decyzja.ready) return false;
      var E = w.VildaHomeEncounter;
      return E.manualSaveReason(K.pid) == null && E.canSave(K.pid) === true;
    } catch (e) { return false; }
  }
  // Aktor zapisu wizyty: zmiany [{ rodzaj, punkt }] z okien tej wizyty (komunikatPoZmianie), lista — kopia ostatniej listy
  // zapisanej przez Kartę (do porównania po zapisie wizyty), rewizja — rewizja wizyty w chwili zmiany.
  function zarejestruj(K, zmiany, lista, mostekDo) {
    var k = kluczWizyty(K.pid, K.visitId), a = aktorzy.get(k), teraz = Date.now();
    if (a) {
      a.zmiany = a.zmiany.concat(zmiany); a.lista = kopiaDanych(lista); a.mostekDo = Math.max(a.mostekDo, mostekDo); a.start = teraz;
      return;
    }
    a = { K: K, zmiany: zmiany.slice(), lista: kopiaDanych(lista), rewizja: stanWizyty(K.pid).revision, mostekDo: mostekDo,
      start: teraz, stop: false, timer: 0, zapis: false,
      komunikat: Object.assign(komunikatNowy(TEKSTY.zapisywanie, teraz, true), { odRazu: true }) };
    aktorzy.set(k, a);
    a.timer = w.setTimeout(function () { petla(a); }, KROK_AKTORA_MS);
  }
  function petla(a) {
    a.timer = 0;
    if (a.stop || a.zapis) return;
    var K = a.K, tozsamosc = tozsamoscAktoraStan(K);
    if (tozsamosc === 'obcy') { koniecAktora(a, null); return; }
    var st = stanWizyty(K.pid);
    if (tozsamosc === 'ok' && (st.visitId !== K.visitId || st.mode !== K.mode)) { koniecWizyty(a); return; }
    // Okno tej samej wizyty otwarte (kolejne zmiany): czekanie bez limitu — limit gotowości liczy się od zamknięcia okna.
    if (okno && okno.K.pid === K.pid && okno.K.visitId === K.visitId) {
      a.start = Date.now();
      a.timer = w.setTimeout(function () { petla(a); }, KROK_AKTORA_MS);
      return;
    }
    if (tozsamosc === 'ok' && gotowyDoZapisu(a, st)) {
      a.zapis = true;
      zapisAktoraWlasnych(K, true);
      var E = w.VildaHomeEncounter;
      Promise.resolve().then(function () { return E.save(K.pid); }).then(function (ok) { poZapisie(a, ok === true); }, function () { poZapisie(a, false); });
      return;
    }
    if (Date.now() - a.start > LIMIT_GOTOWOSCI_MS) { koniecAktora(a, false); return; }
    a.timer = w.setTimeout(function () { petla(a); }, KROK_AKTORA_MS);
  }
  function poZapisie(a, ok) {
    zapisAktoraWlasnych(a.K, false, ok);
    // Inny pacjent albo konto po zapisie — bez komunikatu (straż niezapisanych danych już zapytała).
    if (!tozsamoscAktora(a.K) || a.stop) { koniecAktora(a, null); return; }
    // Pytanie 11 / sonda K0 C3: zapisany wiersz wizyty ma mieć listę zapisaną przez Kartę (ta sama długość, kolejność, id
    // i treść — rownaLista) — inaczej widoczny błąd zamiast ciszy. Porównanie także po wyniku false: VildaHomeEncounter.save
    // zwraca false również wtedy, gdy sejf zapisał już wizytę, a sprawdzenie ekranu po zapisie nie przeszło (lekarz przeszedł
    // w tym czasie do DocPro albo na start Gabinetu). Wtedy liczy się tylko wiersz nowszy niż wizyta w chwili zmiany: z listą
    // Karty — zmiana jest w zapisanej wizycie (wynik jak po udanym zapisie), z inną listą — błąd zapisBezZmiany, bez nowego
    // wiersza — „wizyty nie zapisano”.
    var rewizjaPrzed = ok ? null : (Number.isInteger(a.rewizja) ? a.rewizja : -1);
    zapisanaLista(a.K, a.lista, rewizjaPrzed).then(function (zgodna) {
      if (a.stop || !tozsamoscAktora(a.K)) { koniecAktora(a, null); return; }
      if (!ok && zgodna === true) { zapisAktoraWlasnych(a.K, false, true); koniecAktora(a, true, true); return; }
      koniecAktora(a, ok, zgodna);
    });
  }
  // Porównanie listy punktów zapisanego wiersza wizyty K.visitId (getPatientVisits(K.pid), wiersz tego pacjenta — po
  // zakończeniu zapisu) z listą zapamiętaną przez Kartę w chwili zmiany (nie z VildaGhPunkty.wczytaj po zapisie). Wynik:
  // true — zgodna, false — inna, null — nie wiadomo (brak wiersza, wiersz sprzed zmiany: rewizja ≤ rewizjaPrzed, błąd odczytu,
  // inny pacjent albo konto po odczycie).
  function zapisanaLista(K, lista, rewizjaPrzed) {
    return Promise.resolve().then(function () { return K.vault.getPatientVisits(K.pid); }).then(function (rows) {
      if (!tozsamoscAktora(K)) return null;
      var row = null;
      (Array.isArray(rows) ? rows : []).forEach(function (r) {
        if (!wierszPacjenta(r, K.pid) || r.visitId !== K.visitId || r.deletedAtISO) return;
        if (!row || (r.rev || 0) > (row.rev || 0)) row = r;
      });
      if (!row) return null;
      if (rewizjaPrzed != null && !((row.rev || 0) > rewizjaPrzed)) return null;
      return rownaLista(Array.isArray(row.payload.ghTherapyPoints) ? row.payload.ghTherapyPoints : [], lista);
    }, function () { return null; });
  }
  // Wizyta zamknięta, zanim aktor zapisał (np. „Zakończ wizytę”, która sama zapisuje wizytę): aktor kończy się bez komunikatu,
  // a po zakończeniu zapisu wiersz tej wizyty porównuje się z listą Karty. Wiersz nowszy niż w chwili zmiany z inną listą —
  // widoczny błąd (uwagi pacjenta: przeżywa przejście do „Tylko odczyt”); wiersz bez nowej rewizji (wizyta odrzucona) — cisza.
  // Sprawdzenia po zamknięciu wizyty: łańcuch timerów każdego wywołania i numer pokolenia — zatrzymajWszystko (blokada sejfu,
  // vilda:user-state-cleared) zatrzymuje timery, a sprawdzenie albo odczyt sejfu z poprzedniego pokolenia kończy się bez skutku.
  var sprawdzeniaWizyty = new Set(), pokolenie = 0;
  function koniecWizyty(a) {
    koniecAktora(a, null);
    var K = a.K, lista = a.lista, rewizja = a.rewizja, od = Date.now(), gen = pokolenie;
    function zaplanuj(ms) {
      var t = w.setTimeout(function () { sprawdzeniaWizyty.delete(t); sprawdz(); }, ms);
      sprawdzeniaWizyty.add(t);
    }
    function sprawdz() {
      if (gen !== pokolenie || !tozsamoscAktora(K)) return;
      if (stanWizyty(K.pid).busy && Date.now() - od < LIMIT_GOTOWOSCI_MS * 2) { zaplanuj(KROK_AKTORA_MS * 4); return; }
      zapisanaLista(K, lista, Number.isInteger(rewizja) ? rewizja : -1).then(function (zgodna) {
        if (gen !== pokolenie || zgodna !== false || !tozsamoscAktora(K)) return;
        uwagi.set(K.pid, Object.assign(komunikatNowy(TEKSTY.zapisBezZmiany, null, false), { stan: 'blad' }));
        przebudowano(K.pid);
        zaplanujRysowanie();
      });
    }
    zaplanuj(KROK_AKTORA_MS);
  }
  function koniecAktora(a, ok, zgodna) {
    if (a.timer) { w.clearTimeout(a.timer); a.timer = 0; }
    var k = kluczWizyty(a.K.pid, a.K.visitId);
    if (aktorzy.get(k) === a) aktorzy.delete(k);
    if (ok !== null && !a.stop) {
      // Zapisany wiersz z inną listą niż lista Karty (decyzja 11 A): błąd w uwagach pacjenta, jak po „Zakończ wizytę”
      // (koniecWizyty) — przeżywa zakończenie wizyty i przejście do „Tylko odczyt”; wynik wizyty (wyniki) znika przy zmianie
      // trybu, a utraty zmiany nie wolno przemilczeć. Inne wyniki — w wynikach wizyty.
      if (zgodna === false) {
        wyniki.delete(k);
        uwagi.set(a.K.pid, Object.assign(komunikatNowy(TEKSTY.zapisBezZmiany, a.start, true), { K: a.K, stan: 'blad' }));
      } else {
        var kom = komunikatPoZmianie(a.zmiany, a.K.mode, ok);
        if (kom) wyniki.set(k, Object.assign(komunikatNowy(kom.tekst, a.start, true), { K: a.K, stan: kom.stan }));
      }
      // Po zapisie wizyty gospodarz przebudowuje Kartę (kilka razy w ciągu ok. 0,5 s) — wynik czeka na koniec tej serii.
      if (ok) przebudowano(a.K.pid);
    }
    try { d.dispatchEvent(new w.CustomEvent('vilda:gh-points-card-result', { detail: { patientId: a.K.pid, visitId: a.K.visitId } })); }
    catch (e) { /* bez zdarzenia blok odświeży się przy kolejnym rysowaniu */ }
  }
  function zatrzymajWszystko() {
    aktorzy.forEach(function (a) { a.stop = true; if (a.timer) { w.clearTimeout(a.timer); a.timer = 0; } });
    pokolenie += 1;
    sprawdzeniaWizyty.forEach(function (t) { w.clearTimeout(t); });
    sprawdzeniaWizyty.clear();
    aktorzy.clear(); wyniki.clear(); uwagi.clear(); pokazWszystkie.clear(); najnowsze.clear(); przebudowy.clear(); pamiecFokusu = null;
    przeladowania.clear(); slady.clear();
    wlasne = null;
    // Zapis poprawki w toku: bez wyniku (ustalPrzerwana) — blokada sejfu albo wyczyszczony stan.
    if (okno) { okno.bezWyniku = true; zamknijWymuszone(okno, false, true); }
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
    // Przeładowanie widoku po poprawce innego pacjenta — porzucone (jego wynik nie trafi do żadnego bloku).
    [pokazWszystkie, uwagi, przebudowy, przeladowania, slady].forEach(function (m) { Array.from(m.keys()).forEach(function (k) { if (k !== pid) m.delete(k); }); });
    if (pamiecFokusu && pamiecFokusu.pid !== pid) pamiecFokusu = null;
    if (wlasne && wlasne.pid !== pid) wlasne = null;
    Array.from(wyniki.keys()).forEach(function (k) { if (wyniki.get(k).K.pid !== pid) wyniki.delete(k); });
    if (okno) {
      // Inny pacjent: zapis poprawki w toku kończy się bez wyniku (ustalPrzerwana — cisza).
      if (!pid || String(okno.K.pid) !== pid) okno.bezWyniku = true;
      zamknijWymuszone(okno, false, true);
    }
  });
  ['vilda:state-restored', 'vilda:persist-restored'].forEach(function (nazwa) {
    d.addEventListener(nazwa, function () { if (okno) zamknijWymuszone(okno, false, true); });
  });
  d.addEventListener('vilda:home-encounter-changed', function () {
    // Ślady unieważnień (krok 3) — od nowa przy następnym rysowaniu (wizyta w Koszu, zapis wizyty, inna wizyta).
    oznaczSlady(null);
    // Odmowa albo limit odczytu najnowszej wizyty obowiązuje do zmiany wizyty: ponowne otwarcie (każda zmiana wysyła to
    // zdarzenie) czyta ją od nowa. Nie przy samym rysowaniu — trwała odmowa dałaby pętlę odczyt → odmowa → rysuj.
    var bylBlad = false;
    najnowsze.forEach(function (x, k) { if (x.stan === 'blad') { najnowsze.delete(k); bylBlad = true; } });
    // „Najnowsza wizyta” zapamiętana dla innej wersji niż otwarta teraz jest nieaktualna: po zakończeniu wizyty i zapisie
    // kolejnej powrót do tej samej wersji (ta sama wizyta, zapis, rewizja i tryb) czytałby starą odpowiedź — np. edycja
    // wizyty, która przestała być najnowsza, wyglądałaby jak edycja najnowszej. Zostaje tylko wpis wersji otwartej teraz.
    var biezace = new Set();
    bloki.forEach(function (c) {
      var st = stanWizyty(c.ctx.patientId);
      biezace.add([c.ctx.patientId, st.visitId, st.snapshotId, st.revision, st.mode].join('|'));
    });
    najnowsze.forEach(function (x, k) { if (!biezace.has(k)) najnowsze.delete(k); });
    if (bylBlad && bloki.size) zaplanujRysowanie();
    var o = okno;
    if (!o) return;
    var st = stanWizyty(o.K.pid);
    if (pacjentKarty() !== o.K.pid) zamknijWymuszone(o, false, true);
    else if (st.visitId !== o.K.visitId || st.mode !== o.K.mode || st.busy) zamknijWymuszone(o, true);
  });
  w.addEventListener('storage', function (event) {
    if (okno && (!event || event.key === 'vildaCurrentPatientId' || event.key === null) && pacjentKarty() !== okno.K.pid) zamknijWymuszone(okno, false, true);
  });
  w.addEventListener('pagehide', function () { if (okno) zamknijWymuszone(okno, false, true); });
  // Pomiar wizyty zmienia się w Analizie bez zdarzenia wizyty — stan bloku przelicza się przy polach pomiaru.
  var POLA_POMIARU = { height: 1, weight: 1, advBoneAge: 1, age: 1, ageMonths: 1 };
  // Wiersz historii pomiarów — ostrzeżenie o dwóch wiekach kostnych pomiaru punktu (P-WIEK-KOSTNY-ODCZYT).
  function zmianaPomiaru(event) {
    var t = event && event.target;
    if (t && bloki.size && (t.id && POLA_POMIARU[t.id] === 1 || typeof t.closest === 'function' && t.closest('#advMeasurements .measure-row'))) zaplanujRysowanie();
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
    // Fokus w bloku czeka na przebudowę Karty (pamiecFokusu tego pacjenta) — gospodarz pokazuje wtedy zakładkę
    // „Punkty leczenia” karty GH, żeby fokus i wynik zapisu nie trafiły do ukrytej zakładki (pierwszy punkt kursu).
    czekaFokus: function (patientId) { return !!fokusDla(patientId) || skokCzeka(patientId) || !!wstecznyPacjenta(patientId); },
    // 5a (decyzja E5 9): pokaż punkt id na liście pacjenta — wiersz podświetlony na 3 sekundy, fokus na nim; gdy punktu nie ma
    // już na liście — linia stanu TEKSTY.skokBrak. Gospodarz pokazuje wtedy zakładkę „Punkty leczenia” (czekaFokus).
    pokazPunkt: function (patientId, id) {
      if (typeof patientId !== 'string' || !patientId || id == null || String(id) === '') return false;
      skoki.set(patientId, { id: String(id), waznyDo: Date.now() + SKOK_MS, zuzyty: false, podswietlDo: 0 });
      przerysujPacjenta(patientId);
      return true;
    },
    // 5a (decyzja E5 8): otwórz „Dodaj punkt wsteczny” z pomiarem { lata, miesiace, wzrost, masa, wiekKostny } (napisy z pól
    // wiersza historii pomiarów na Starcie). Resztę (rodzaj, program, preparat, dawka) lekarz wybiera w oknie; rodzaj
    // domyślny — według wieku tego pomiaru w trakcie kursu albo po Zakończeniu (poprawka B, 5A13 1: domyslneWstecznego).
    // 5a, poprawka D (decyzje właściciela 5A13 4 i 8): zrodlo — { wiersz, visitId } ze Startu (kliknięty wiersz karty
    // „Zaawansowane obliczenia wzrostowe”, element tylko w pamięci); bez niego okno działa jak dotąd i nic nie usuwa.
    otworzWsteczny: function (patientId, pomiar, zrodlo) {
      if (typeof patientId !== 'string' || !patientId || Object(pomiar) !== pomiar) return false;
      var wpis = { pomiar: polaPomiaru(pomiar), waznyDo: Date.now() + SKOK_MS };
      try { wpis.zWiersza = wierszZrodlowy(pomiar, zrodlo); } catch (e) { wpis.zWiersza = null; }
      wsteczneZPomiarem.set(patientId, wpis);
      przerysujPacjenta(patientId);
      return true;
    },
    // V (decyzje właściciela 2026-12-10; makieta V1–V3): punkt „ta wizyta” wizyty otwartej teraz w Gabinecie (nowej, w edycji
    // albo w „Tylko odczyt”) dla tabeli wskaźników karty GH — lista punktów karty i wiek (miesiące) pomiaru tej wizyty.
    // { stan: 'ok', id: String|null }, { stan: 'czeka' } (wizyty pacjenta się wczytują — gospodarz pyta ponownie) albo
    // { stan: 'blad' }. Bez pewnego powiązania gospodarz nie zaznacza wiersza.
    punktWizyty: function (patientId, lista, wiekMies) {
      try { return taWizytaPacjenta(patientId, stanWizyty(patientId), lista, wiekMies); } catch (e) { return { stan: 'blad' }; }
    },
    // Rejestr własnych zmian listy roboczej (rata 3; gospodarz: sharesGhPoint) — null przy innym pacjencie karty, wizycie,
    // trybie albo wersji pokazanej; inaczej zamrożona kopia { lista, usuniete }.
    wlasneZmiany: wlasneZmiany,
    // O 4 (decyzje właściciela 2026-12-12): element linii „Ten punkt jest na liście punktów leczenia — to unieważnienie nie
    // obowiązuje.” dla karty notatki o unieważnieniu (Notatki) — ukryty bez pewnej listy; null dla innej notatki.
    liniaNotatki: function (patientId, note) {
      try { return liniaNotatki(patientId, note); } catch (e) { return null; }
    },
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
      tekstyWstecznego: tekstyWstecznego,
      kolizjaPomiaru: kolizjaPomiaru,
      tekstUsuniecia: tekstUsuniecia,
      // Decyzje właściciela 2026-12-04 (10 A — kopie pomiaru punktu; 12 A — kolizjaPomiaru wyżej).
      kopiaPunktu: kopiaPunktu,
      prawdziwyPomiar: prawdziwyPomiar,
      planKopii: planKopii,
      lustraPomiaru: lustraPomiaru,
      zdanieKopii: zdanieKopii,
      // Krok 3 (R-02, decyzje właściciela 2026-12-08): unieważnianie punktu z wcześniejszej wizyty.
      wczesniejszePunkty: wczesniejszePunkty,
      punktDodanyWWizycie: punktDodanyWWizycie,
      ocenUniewaznienia: ocenUniewaznienia,
      tekstUniewaznienia: tekstUniewaznienia,
      ocenPrzyczyne: ocenPrzyczyne,
      idNotatkiUniewaznienia: idNotatkiUniewaznienia,
      notatkaUniewaznienia: notatkaUniewaznienia,
      odczytajUniewaznienie: odczytajUniewaznienie,
      uniewaznioneNaLiscie: uniewaznioneNaLiscie,
      trescNotatkiUniewaznienia: trescNotatkiUniewaznienia,
      tekstPrzyczyny: tekstPrzyczyny,
      // Etap 3 (blok „Dawka i wydanie leku”): program i preparat bieżącego kursu poza edycją punktu.
      programPozaEdycji: programPozaEdycji,
      // Etap 4c-3 (decyzje właściciela 2026-12-10, 5–6): preparat i wiek kostny przy punkcie w „Punktach leczenia”.
      wielePreparatow: wielePreparatow,
      dopiskiWiersza: dopiskiWiersza,
      // Decyzje L 1–12 (2026-12-11): ostatni kurs bez Włączenia — linia TEKSTY.kursBezWlaczenia.
      kursBezWlaczenia: kursBezWlaczenia,
      // Decyzje M 1–12 (2026-12-11): naprawa uszkodzonych wpisów i powtórzonych identyfikatorów w Karcie.
      kanalNaprawy: kanalNaprawy,
      naprawUszkodzone: naprawUszkodzone,
      naprawIdentyfikatory: naprawIdentyfikatory,
      idPrzedNaprawa: idPrzedNaprawa,
      tekstNaprawy: tekstNaprawy,
      punktyPowtorzone: punktyPowtorzone,
      tekstPowtorzonych: tekstPowtorzonych,
      trescUszkodzonych: trescUszkodzonych,
      ostrzezenieUszkodzonych: ostrzezenieUszkodzonych,
      // Decyzje WK 4 / L 8 (2026-12-12): punkty leczenia w jednym wieku i Włączenie zmienione na Kontynuację w „Edytuj”.
      grupyWieku: grupyWieku,
      rodzajLaczenia: rodzajLaczenia,
      rodzajeGrupy: rodzajeGrupy,
      tekstGrupy: tekstGrupy,
      planLaczenia: planLaczenia,
      tekstPoLaczeniu: tekstPoLaczeniu,
      wlaczenieNaKontynuacje: wlaczenieNaKontynuacje,
      // Krok 5-0, A i B (decyzje K5 1–13, 2026-12-12): unieważnienie całego kursu i połączenie kursów.
      kursZamknietyPunktu: kursZamknietyPunktu,
      zakresKursu: zakresKursu,
      planUniewaznieniaKursu: planUniewaznieniaKursu,
      planPolaczeniaKursow: planPolaczeniaKursow,
      planyKursu: planyKursu,
      punktyKursuKrotko: punktyKursuKrotko,
      tekstPoKursie: tekstPoKursie,
      punktyCyfra: punktyCyfra,
      ocenOperacji: ocenOperacji,
      planUsunieciaKursu: planUsunieciaKursu, // 5D 4
      // Decyzje O 1–4 (2026-12-12): notatki o unieważnieniu jednej próby zapisu i ich cofnięcie po nieudanym zapisie.
      zapiszNotatkiProby: zapiszNotatkiProby,
      cofnijNotatki: cofnijNotatki,
      tekstPoCofnieciu: tekstPoCofnieciu,
      // Krok 5-0, C (decyzje K5 6–10, 2026-12-12): wcześniejszy kurs leczenia.
      obecneLeczenie: obecneLeczenie,
      tekstZasadyKursu: tekstZasadyKursu,
      ocenWczesniejszegoKursu: ocenWczesniejszegoKursu,
      tekstPoKursieWczesniejszym: tekstPoKursieWczesniejszym,
      // Decyzja właściciela 5A13 12 (2026-12-14): bieżąca karta „Zaawansowane obliczenia wzrostowe” w regułach 10 A i 12 A.
      wierszeKartyStartu: wierszeKartyStartu,
      // Odczyt bieżącej karty (kolektor aplikacji albo zapas z pól wierszy) — tylko odczyt; przegląd poprawki E (2026-12-14).
      kartaStartu: kartaStartu,
      // P-WIEK-KOSTNY-ZAPIS: wiek kostny zmieniony w „Edytuj” punktu w wierszu historii tego pomiaru.
      kostnyWiersza: kostnyWiersza
    })
  });
})(typeof window !== 'undefined' ? window : null);
