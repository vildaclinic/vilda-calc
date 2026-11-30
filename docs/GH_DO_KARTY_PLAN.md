# Leczenie hormonem wzrostu / IGF-1 w Karcie pacjenta — plan przeniesienia z DocPro (P-GH-DO-KARTY)

Stan na 2026-11-30: **plan, bez zmian w kodzie**. Dokument utrwala analizę, pomiary i proponowane etapy, żeby kolejne PR-y
i inne wątki nie odtwarzały ich z rozmowy. Decyzji właściciela jeszcze nie ma — lista jest w sekcji „Decyzje do podjęcia”.
Makieta etapu 1 (komputer i telefon, poza repozytorium, prywatna): <https://claude.ai/artifact/K7Voyd1ewFaCL32QoNk7MG>.

Rozpoznanie wykonano na `03b4ec97` (przed scaleniem #1120). Liczby w sekcji „Stan dzisiejszy” przeliczono na `d2b75884`
(po scaleniu #1120, PWA 1.1.620). Wyniki eksperymentów w przeglądarce i odtwarzania źródeł dotyczą `03b4ec97`
i trzeba je powtórzyć na bieżącym kodzie przed kodowaniem danego etapu.

## Po co

Właściciel chce stopniowo rezygnować z podstrony DocPro na rzecz Karty pacjenta. Pierwszym modułem ma być leczenie
hormonem wzrostu / IGF-1: lekarz w Karcie, w sekcji „Leczenie”, klika „Dodaj leczenie” i wybiera „Leczenie hormonem
wzrostu / IGF-1”. Później tą samą drogą dojdą kolejne moduły, np. „Leczenie otyłości”.

Powód: jedna wizyta żyje dziś w dwóch osobnych dokumentach — Karta i Analiza w `index.html`, leczenie GH
w `docpro.html` — które muszą się nawzajem odtwarzać. Przechodzenie między nimi jest źródłem błędów zapisu.

Wniosek z analizy: kierunek jest dobry, ale to nie jest „przeniesienie” gotowego ekranu, tylko budowa modułu GH
w Karcie etapami. Docelowo liczba miejsc, w których może powstać błąd zapisu, wyraźnie spada. W okresie przejściowym
ryzyko rośnie, bo przez pewien czas istnieją dwa miejsca wpisywania punktów leczenia.

## Stan dzisiejszy (zmierzony)

| Co | Wartość | Jak policzono |
|---|---|---|
| Skrypty `docpro.html` | 213 plików, ok. 10,96 MB | lokalne `<script src>` i rozmiary plików |
| Skrypty `index.html` | 245 plików, ok. 11,11 MB | jw. |
| Wspólne dla obu stron | 192 pliki, ok. 9,79 MB | część wspólna obu list |
| Tylko w DocPro | 21 plików, ok. 1,17 MB | różnica list |
| Commity `audyt` wspominające DocPro | 157 z 3095 (w samym tytule: 61) | `git log -i --grep=docpro` |
| To samo od 2026-09-01 | 132 z 1352 (w tytule: 52) | jw. z `--since` |
| Pliki testów | 1010 jednostkowych, 766 przeglądarkowych | `tests/unit/*.test.mjs`, `tests/e2e/*.spec.mjs` |
| Testy wspominające DocPro | 170 przeglądarkowych, 133 jednostkowe | `grep -rli docpro` |
| Testy odwołujące się do `gh_igf_therapy` lub `gh_therapy_monitor` | 42 pliki | `grep -rlE` w `tests/` |

DocPro to w praktyce druga kopia aplikacji: 192 z 213 skryptów to te same pliki co na stronie głównej. Tylko 21 plików
jest własnych; wśród nich antybiotyki, grypa, nadciśnienie, rak tarczycy, otyłość, bisfosfoniany i oba pliki GH.

Stan modułu GH:

- **Kalkulator** (`gh_igf_therapy.js`, 91,7 KB) — karta `#ghIgfTherapyCard`. Czyta `#weight`, `#height`, `#age`,
  `#ageMonths` z formularza. Jest już ładowany leniwie także na `index.html` (`gh_igf_therapy.js?v=35`), ale jego wejście
  (`#igfButtonWrapper`) jest tam ukryte: pokazuje je `vilda_professional_module.js`, który bez pola `#isDoctor` kończy
  pracę, a `index.html` tego pola nie ma.
- **Monitor punktów** (`gh_therapy_monitor.js`, 133 KB) — tabela punktów, wskaźniki, edycja i usuwanie. Ładowany tylko
  na `docpro.html`. Zawiera też odbiornik skoku `vilda:gh-jump`, z którego korzysta również skok do monitora otyłości.
- **Odcinki dawki** (`gh_therapy_segments.js`, 4,9 KB) — dawki odniesienia i „% dawki zalecanej” na wykresie.
- **Czytelne moduły już wydzielone:** `vilda_gh_punkty.js` (reguły i zapis punktów, jedyna kopia reguł),
  `vilda_gh_dawka.js`, `vilda_gh_opakowania.js`, `vilda_gh_programy_dane.js`, `vilda_gh_response_b64.js`,
  `vilda_gh_punkt_z_wiersza.js`.
- **GH w Karcie dziś:** tylko odczyt („Przegląd | Trend dawki | Analiza”, P-KARTA-LECZENIE). Jedyny wpis poza DocPro
  to „Dodaj punkt GH” przy wierszu pomiaru w „Analiza › Wzrastanie” (`vilda_home_growth.js` i
  `vilda_gh_punkt_z_wiersza.js`) — tylko gdy pacjent ma już punkt „Włączenie leczenia”; edycja i usuwanie są w DocPro.
- **Dane:** `ghTherapyPoints` to pole zapisu wizyty. Kształt danych się nie zmienia, więc nie trzeba migracji ani zmian
  synchronizacji.

Sekcja „Leczenie” ma dwie prezentacje tego samego czytelnego modułu `vilda_patient_treatment_ui.js`: kartę osadzoną
w Gabinecie („Przegląd › Leczenie”, tryb zwarty; to ją pokazuje zwykły przepływ) i kartę w oknie. „Dodaj leczenie”
otwiera dziś od razu formularz dowolnego leczenia. Klasyczna Karta w zminifikowanym `vilda_auth_ui.js` ma osobną
zakładkę „Leczenie” i nie jest objęta etapem 1.

## Zasady docelowe

1. **Jedno miejsce zapisu:** otwarta wizyta w Karcie i jej „Zapisz zmiany” / „Zakończ wizytę”.
2. **Bez zmiany kształtu danych:** punkty zostają w `ghTherapyPoints` zapisu wizyty.
3. **Bez drugiego magazynu.** Nie powielamy wzoru z otyłości, gdzie wpisy z Karty są osobnymi notatkami scalanymi
   z punktami wizyty.
4. **Jedna droga zapisu punktu:** `VildaGhPunkty` (sprawdzenie rodzaju → pola → punkt → zapis).
5. **Jawne wejścia zamiast lustra pól:** moduł dostaje pomiary z otwartej wizyty, a nie z ukrytych kopii formularza.
6. **Rejestr modułów leczenia:** „Dodaj leczenie” pyta rejestr; GH jest pierwszym wpisem, „Inne leczenie” — dzisiejszym
   formularzem. Otyłość i bisfosfoniany dojdą jako kolejne wpisy.
7. **Ładowanie na żądanie:** kod modułu ładuje się dopiero po jego otwarciu.
8. **Punkty zmienia się tylko w rozpoczętej lub edytowanej wizycie.** W trybie „Tylko odczyt” moduł pokazuje dane
   i co najwyżej podgląd obliczenia bez zapisu (do decyzji — D4).
9. **Żadnego wzoru z domysłu.** Obliczenia przenosi się 1:1 z testem porównującym wynik z obecnym kodem
   (`AGENTS.md` §2–§3).

## Etapy

| Etap | Zakres | Ryzyko kliniczne | Stan |
|---|---|---|---|
| 0 | Warunki wstępne: scalenie #1120, makieta etapu 1, spis obliczeń bez czytelnego źródła, decyzje właściciela | brak | #1120 scalony 2026-11-30; makieta i spis gotowe; decyzje otwarte |
| 1 | „Dodaj leczenie” otwiera wybór rodzaju leczenia; rejestr modułów; sekcja GH w „Leczeniu” z dzisiejszą analizą i przejściem do DocPro | brak — bez zmiany zapisu i obliczeń | czeka na akceptację makiety |
| 2 | Czytelne źródło obu plików GH odtworzone z historii z dowodem maszynowym; zestaw testów kalkulatora; wyjęcie pozostałych obliczeń do czytelnych modułów | bez zmiany zachowania; wymaga akceptacji właściciela | czeka na decyzje D5–D8 |
| 3 | Kalkulator dawki i wydania leku w sekcji GH Karty; wynik zapisany w otwartej wizycie | wymaga akceptacji | po etapie 1; kolejność względem etapu 2 — D7 |
| 4 | Punkty leczenia w Karcie: pierwsze Włączenie, Kontynuacja, Zakończenie, punkt wsteczny, edycja, usuwanie; czytelna tabela i wskaźniki | wymaga akceptacji | po etapie 3 |
| 5 | Odnośniki z Karty przestają prowadzić do DocPro; GH w DocPro tylko do odczytu, potem usunięte razem z mostem Karta → DocPro | brak | po etapie 4 |
| 6 | Ten sam wzorzec dla leczenia otyłości, potem bisfosfonianów | osobna ocena | po etapie 5 |

Każdy etap to osobny PR (albo kilka) do `audyt`, z własną makietą tam, gdzie zmienia się układ (`AGENTS.md` §5).

### Etap 1 — wybór rodzaju leczenia

Zakres (makieta: 8 plansz — komputer i telefon, dwa warianty wyboru, pacjent leczony i nieleczony):

- „Dodaj leczenie” otwiera wybór: **„Leczenie hormonem wzrostu / IGF-1”** albo **„Inne leczenie”**. Wariant A — lista
  pod przyciskiem (jak dzisiejsze „Opcje”); wariant B — okno z opisami. Do decyzji (D1); wykonawca proponuje A.
- „Inne leczenie” otwiera dzisiejszy formularz bez zmian.
- Wybór GH u pacjenta **leczonego** pokazuje sekcję „Leczenie hormonem wzrostu / IGF-1”: dzisiejsza analiza („Przegląd
  | Trend dawki | Analiza”) z natywnym nagłówkiem i przyciskiem „Otwórz w DocPro”. Leczenie GH jest też kartą na liście
  leczeń, obok leczeń wpisanych ręcznie.
- Wybór GH u pacjenta **bez punktów leczenia** pokazuje tę samą sekcję w stanie początkowym: informacja, że Włączenie
  wpisuje się na razie w DocPro, i przycisk „Otwórz w DocPro”.
- Rejestr modułów leczenia: wpis ma identyfikator, nazwę, opis, warunek „pacjent ma to leczenie” i funkcję otwarcia.
  W etapie 1 są dwa wpisy.

Czego etap 1 nie robi: nie zapisuje niczego inaczej niż dziś, nie zmienia obliczeń, nie dotyka plików GH ani
`vilda_auth_ui.js`, nie dodaje nowego pliku JS (budżet instalacji PWA — patrz „Testy i ograniczenia”).

Pliki: `vilda_patient_treatment_ui.js`, `vilda_patient_treatment_ui.css`; ewentualnie miejsce montażu
w `vilda_home_patient_native.js`. Nagłówek dzisiejszej karty GH (budowanej w `vilda_auth_ui.js`) ukrywa styl gospodarza.

Testy: `tests/e2e/home-workspace-patient-b1.spec.mjs` klika `[data-treatment-action="new-therapy"]` w trzech miejscach
i oczekuje formularza — po etapie 1 dochodzi jeden krok wyboru. Rozpoznanie oznaczyło 14 plików testów, które sprawdzają
skład sekcji „Leczenie”; czy każdy z nich wymaga zmiany, okaże się przy kodowaniu. Nowe testy: wybór z klawiatury,
powrót fokusu, oba stany pacjenta, telefon.

Do potwierdzenia przy kodowaniu: skąd sekcja bierze stan „aktywne / zakończone” i program (z danych, nie z tekstu starej
karty); jakie przejście do DocPro wykorzystać (istniejący skok z pacjentem).

### Etap 2 — czytelne źródło i testy kalkulatora

Trzy kroki, każdy bez zmiany zachowania aplikacji:

1. **Czytelne źródło** `gh_igf_therapy.js` i `gh_therapy_monitor.js` — sekcja „Czytelne źródło plików GH”.
2. **Zestaw testów kalkulatora.** Monitor ma atrapę strony, zamrożony wzorzec i siatkę 10 255 przypadków. Kalkulator
   nie ma niczego takiego: wykonują go wyłącznie testy przeglądarkowe. Najpierw powstaje siatka przypadków
   (program × preparat × masa × dawka × liczba dni × data) z zamrożonym wynikiem obecnego kodu, w tym gałęzie dziś
   niesprawdzane (lista niżej).
3. **Wyjęcie obliczeń** do czytelnych modułów, po jednym obszarze: tabela programów, przeliczenia jednostek,
   ostrzeżenia zakresu, teksty zaleceń, daty kontroli. Każde z testem porównującym wynik z kodem sprzed zmiany.

### Etap 3 — kalkulator w Karcie

Rozpoznanie sprawdziło w przeglądarce, że obecny plik kalkulatora działa osadzony na `index.html` bez żadnej zmiany
w nim samym (dawka, zapotrzebowanie na 90 i 180 dni i na własną liczbę dni, kopiowanie, wizyta w Terminarzu).
Potrzebna jest czytelna warstwa gospodarza. Wymagania z pomiarów:

- **Montaż:** `vildaGhIgfPersistApi.ensureMounted()`. Karta przeniesiona do panelu „Leczenie” wygląda i liczy
  poprawnie na komputerze i telefonie (style i zachowanie są oparte na identyfikatorach).
- **Cykl życia:** natywna Karta czyści swoje poddrzewo przy odświeżeniu, po scaleniu synchronizacji, przy zmianie
  zakładki, zamknięciu i po zapisie wizyty w Terminarzu z osadzonej karty. Karta kalkulatora wtedy znika. Ponowne
  `ensureMounted()` ją odtwarza, ale traci wpisane wartości i dokłada kolejne nasłuchy pola masy. Gospodarz musi więc
  albo trzymać kartę poza czyszczonym poddrzewem, albo świadomie ją odtwarzać.
- **Tryb „Tylko odczyt”:** osadzona karta GH nie ma dziś na `index.html` własnej blokady. Gospodarz korzysta
  z `VildaHomeGabinet.visitMeasurementsReadOnly()`; w trybie odczytu formularz zawiera pomiary ostatniej zapisanej
  wizyty, więc wynik może być najwyżej podglądem.
- **Zapis obliczenia w wizycie** (`payload.ghCalculation` z #1120): pisarz wizyty jest dziś związany z ramką DocPro —
  `VildaShell.captureHomeVisitWriter` zwraca `null` dla dokumentu Start. Karta osadzona w Karcie niczego by nie
  zapisała. Trzeba dopuścić własną wizytę dokumentu Start jako pisarza.
- **Warstwy:** Karta w oknie ma `z-index` 999999, a okna komunikatów monitora 10000 — w Karcie w oknie byłyby
  niewidoczne. Okno wizyty w Terminarzu jest wyżej i działa.
- **Dotyk:** najmniejsza kontrolka osadzonej karty na telefonie ma 32 px; Karta wymaga 44 px.
- **Stan roboczy pól** nie może przechodzić między pacjentami; gospodarz nie używa odtwarzania stanu bez wskazania
  pacjenta. Szczegóły jednego spostrzeżenia z tego obszaru przekazano właścicielowi poza repozytorium (`SECURITY.md`).

### Etap 4 — punkty leczenia w Karcie

- **Nie ładujemy obecnego monitora na `index.html`.** Jego lustro wierszy i most strony Start stosują różne reguły
  deduplikacji na tych samych wierszach pomiarów. W eksperymencie samo dołączenie skryptu usunęło dwa wiersze GH
  z historii pomiarów i oznaczyło wizytę jako zmienioną. Konflikt zależy od danych (punkt GH i wiersz ręczny w tym samym
  miesiącu wieku z różnymi wartościami); jak często występuje w prawdziwych kartotekach — nie sprawdzono.
- **Droga:** rozbudowa istniejącego czytelnego wpisu (`vilda_gh_punkt_z_wiersza.js`, „Dodaj punkt GH”) o pierwsze
  Włączenie i punkt z pomiaru bieżącej wizyty, potem edycja i usuwanie, wszystko przez `VildaGhPunkty`. Tabela
  i wskaźniki monitora powstają jako czytelny moduł na podstawie odtworzonego źródła (etap 2).
- W tym czasie DocPro zachowuje edycję i usuwanie; dwie kopie listy punktów synchronizują się w obie strony
  (sprawdzone dla dwóch instancji monitora).
- Przed usunięciem monitora z DocPro trzeba przenieść odbiornik `vilda:gh-jump`, bo korzysta z niego skok do monitora
  otyłości.
- `tests/e2e/gh-punkty-api-start.spec.mjs` sprawdza dziś, że `index.html` nie ma funkcji monitora — do aktualizacji.

### Etap 5 — wygaszenie GH w DocPro

Odnośniki („Zobacz w DocPro”, skok do punktu GH, Terminarz) prowadzą do Karty. Karta GH w DocPro najpierw tylko do
odczytu ze wskazaniem Karty, potem usunięta. Z mostu Karta → DocPro wprowadzonego w #1120 usuwa się część dotyczącą GH;
los ogólnej drogi „DocPro zapisuje do otwartej wizyty” zależy od tego, które moduły zostają w DocPro (D3).

### Etap 6 — kolejne moduły

Leczenie otyłości i bisfosfoniany wchodzą przez ten sam rejestr. Otyłość ma dziś dwa magazyny (punkty wizyty i notatki
z Karty) — przed przeniesieniem trzeba osobno zdecydować, jak je scalić.

## Czytelne źródło plików GH

Problem: `gh_igf_therapy.js` i `gh_therapy_monitor.js` są zminifikowane, a `AGENTS.md` §2 zabrania większych zmian bez
czytelnego źródła. `docs/ZRODLA_ARTEFAKTOW.md` stwierdza, że w żadnym repozytorium nie ma aktualnego źródła.

**Dostęp do `vilda-source` nie jest przeszkodą i nie pomoże.** Repozytorium jest dostępne dla wykonawcy. We wszystkich
48 gałęziach (213 commitów) pliki GH występują w jednej wersji, identycznej z artefaktami z `ad98909a` (2026-07-29).
Nie ma tam źródeł, map źródłowych ani narzędzia budującego.

Ustalenia rozpoznania (każde potwierdzone niezależnym, drugim sprawdzeniem):

- **Czytelne wersje są w historii `vilda-calc`:** `gh_igf_therapy.js` do `bca2a0fd` (2026-05-11),
  `gh_therapy_monitor.js` do `8552c1af` (2026-05-22).
- **Minifikator to `esbuild --minify`** uruchamiany na pojedynczym pliku. Zastosowany do tych czytelnych wersji daje
  bajt w bajt pierwsze zminifikowane wgranie `f639cd2d` (2026-06-02), dla obu plików, w wersjach esbuild od 0.25.7
  do 0.28.2. Czyli majowe pliki **są** źródłem pierwszego artefaktu.
- **Dla każdej późniejszej wersji da się automatycznie zbudować czytelny plik z dowodem równoważności.** Sprawdzono
  17 wgranych wersji (6 kalkulatora, 11 monitora) oraz stan z `03b4ec97`. Dowód ma dwie postaci: po minifikacji oba
  programy są identyczne z dokładnością do nazw zmiennych; po podstawieniu tabeli nazw wynik ma tę samą sumę SHA-256 co
  artefakt. Sprawdzian wykrywa celowo wprowadzone błędy (zmieniona stała, operator, zamienione instrukcje).
  W 79 testach przeglądarkowych GH czytelny plik zachowuje się jak artefakt (75 zalicza, 4 nie zaliczają w obu
  przypadkach z powodu środowiska testu).
- **Dowód gwarantuje zachowanie, nie czytelność.** Część napisana po maju jest po automatycznym odtworzeniu sformatowana,
  ale ma krótkie nazwy: ok. 45 tys. znaków kodu w kalkulatorze i ok. 42 tys. w monitorze (szacunek), ok. 700 nazw do
  nadania. Komentarze z dzisiejszych plików (17 w kalkulatorze, 87 w monitorze, w tym znaczniki prac) trzeba przenieść
  osobno — automat je pomija, a sprawdzian tego nie widzi. Nazwy i komentarze przy regułach dawkowania wymagają
  przeglądu właściciela.
- **Ograniczenia:** esbuild nie jest zależnością repozytorium (potrzebny tylko do sprawdzania — decyzja D5).
  18 z 33 plików testów jednostkowych przypina się do tekstu artefaktu; jeśli wdrażany plik stanie się czytelny,
  trzeba je przepiąć. Jeśli źródło leży obok artefaktu, ESLint zgłasza w nim 60 błędów (głównie twarde spacje
  z majowych plików) — do poprawienia w źródle, bo `AGENTS.md` §7 nie pozwala rozszerzać listy wyjątków.
  Na czas odtwarzania oba pliki trzeba zamrozić (w listopadzie zmieniło je 14 commitów). #1120 dodał do kalkulatora
  drugi, czytelny blok — narzędzie trzeba o to rozszerzyć i sprawdzian powtórzyć.
- **`gh_therapy_segments.js`** nie ma czytelnego przodka (od pierwszego commita jest jedną zminifikowaną linią).
  Jest mały; wymaga osobnej charakteryzacji testami i przepisania.

Możliwe drogi:

| Droga | Co daje | Czego wymaga |
|---|---|---|
| W1 — lokalny folder źródeł właściciela z czerwca–lipca 2026 | prawdziwe nazwy i komentarze dla wersji sprzed sierpnia | właściciel odnajduje folder lub kopię zapasową; każdą znalezioną wersję da się rozpoznać, minifikując ją i porównując z 17 wersjami w historii |
| W2 — odtworzenie z historii z dowodem maszynowym | czytelne źródło stanu bieżącego bez plików właściciela | decyzje D5; praca nad nazwami i komentarzami; przegląd właściciela |
| W3 — bez odtwarzania | etap 3 na niezmienionym pliku kalkulatora | nie znosi zakazu większych zmian; etap 4 i tak potrzebuje czytelnej tabeli |

Wykonawca proponuje W2, uzupełnione o W1, jeśli folder się znajdzie.

## Obliczenia istniejące tylko w zminifikowanym kodzie

Spis ma 98 pozycji: 23 delegowane do czytelnych modułów, 4 zdublowane, 71 tylko w zminifikowanym kodzie (podział na
pozycje jest porządkowy, nie mierzy rozmiaru). Najważniejsze grupy bez czytelnej wersji:

- tabela programów lekowych (dawki domyślne, zakresy), przeliczenia mg/kg/d ↔ mg/kg/tydz. ↔ mg/d ↔ j.m.;
- ostrzeżenia „dawka poza zakresem programu”;
- wszystkie linie tekstu zaleceń dla trzech klas leków;
- daty kontroli: Wielkanoc, dni ustawowo wolne, przesunięcie na dzień roboczy, reguła 4. dnia po ostatniej iniekcji
  dla Ngenli;
- notatka wizyty kontrolnej do Terminarza;
- w monitorze: odczyt i składanie dawki, komórka dawki, znacznik okna 3–5 dni dla IGF-1, punkty odniesienia wskaźników;
- w `gh_therapy_segments.js`: dawki odniesienia i „% dawki zalecanej”.

Spostrzeżenia do decyzji właściciela (nie oceniano ich merytorycznie):

- Zakresy i dawki programów występują w trzech miejscach: w kalkulatorze, w `gh_therapy_segments.js` i w zminifikowanym
  `vilda_auth_ui.js` (pasmo typowej dawki na wykresie w Karcie). Dla SNP kalkulator ma dawkę domyślną 0,025 mg/kg/d,
  a odcinki dawkę odniesienia 0,034 mg/kg/d. Tabele pełnią różne role; żadna nie ma wpisu źródła w `ALGORITHMS.md`.
- Zaokrąglanie do kroku wstrzykiwacza jest zdublowane: kalkulator ma własną tabelę i nie woła `VildaGhDawka.zaokraglij`;
  zgodność obu kopii pilnują tylko testy czytające tekst artefaktu.
- Żaden test nie sprawdza daty kontroli. Reguła dnia roboczego kalkulatora daje te same wyniki co Terminarz
  dla każdego dnia z lat 2020–2040 (0 różnic), więc można ją później oprzeć na jednej implementacji.
- Gałęzie niewykonywane przez zmierzone testy: ostrzeżenie zakresu dla GH (osiągalne przy dawce domyślnej: PNN, 15 kg,
  Omnitrope 10 mg), krok Omnitrope 5 mg, tekst Increlexu na 90 i 180 dni, zapasowe daty dla Ngenli, tygodniowa dawka
  odniesienia w odcinkach.
- Zmierzone pokrycie instrukcji: kalkulator 73,9%, monitor 80,8%, odcinki 94,3% (66 testów przeglądarkowych GH
  i testy jednostkowe; pozostałych ok. 700 testów przeglądarkowych nie uruchamiano z pomiarem).

## Testy i ograniczenia

- Rozpoznanie sklasyfikowało 119 plików testów GH i DocPro (65 przeglądarkowych, 54 jednostkowe) według etapu, który
  wymusza ich przeniesienie albo wycofanie: etap 2 — 30, etap 3 — 3, etap 4 — 2, etap 5 — 33, bez zmian — 51.
  Testy przenosi się na Kartę, nie kasuje.
- **CI dla PR nie uruchamia testów przeglądarkowych GH**, jeśli PR nie zmienia ich plików: wybiera 19 testów
  podstawowych i testy zmienione. Każdy PR migracji musi więc przed scaleniem przejść pełną regresję (ręczne
  uruchomienie z `pelny_e2e`).
- **Budżet instalacji PWA** (≤ 600 żądań, < 40 MB) był 2026-11-13 opisany jako wyczerpany; bieżącego zapasu nie
  sprawdzono. Nowy plik JS od etapu 3 wymaga decyzji właściciela (D10).
- Plik testu o nazwie `karta-pacjenta-*` musi mieć wpis w `ALGORITHMS.md`.
- Pomiary w przeglądarce wykonano w Chromium; telefon to emulacja, nie WebKit.

## #1120 („Wizyta w toku”) — scalony 2026-11-30

Zmienił 90 plików (+2306 / −392; poza testami i HTML 23 pliki, +1097 / −145). Względem tego planu:

- **Zostaje na stałe:** osobne „Zapisz zmiany” i „Zakończ wizytę”; obliczenie GH zapisane w wizycie
  (`payload.ghCalculation`, wersja 1); blok `VildaGhVisitCalculationUI` w kalkulatorze.
- **Most do usunięcia w etapie 5 (część GH):** przekazanie rozpoczętej wizyty z Karty do DocPro (szyfrowany wpis
  `docpro-visit`, oczekiwanie na zimny start, obejście dla WebKit), pożyczanie wyniku spożycia energii z ramki Start,
  pasek działań wizyty w DocPro.
- **Do rozszerzenia w etapie 3:** pisarz wizyty dla dokumentu Start (dziś tylko ramka DocPro).

## Ryzyka

| Ryzyko | Ograniczenie |
|---|---|
| Dwa miejsca wpisu punktów w okresie przejściowym | jedna droga zapisu (`VildaGhPunkty`); etapy 3–5 możliwie blisko siebie |
| Zmiana wyniku dawki przy wyjmowaniu obliczeń | siatka przypadków z zamrożonym wynikiem przed pierwszą zmianą; akceptacja kliniczna właściciela (§3) |
| Nazwa lub komentarz w odtworzonym źródle wprowadzający w błąd | przegląd właściciela fragmentów przy regułach dawkowania |
| Regresja niewidoczna w CI | pełna regresja przed scaleniem każdego PR migracji |
| Konflikt lustra monitora z historią pomiarów | monitor nie jest ładowany na `index.html` |
| Utrata testów DocPro | przenoszenie testów razem z funkcją; lista 119 plików |
| Ruchomy cel (pliki GH często zmieniane) | zamrożenie plików na czas odtwarzania źródła; jeden wątek na obszar (§9) |

## Decyzje do podjęcia przez właściciela

- **D1** — wybór rodzaju leczenia: wariant A (lista pod przyciskiem) czy B (okno).
- **D2** — kalkulator bez wczytanego pacjenta: propozycja — zostaje jako osobne narzędzie na tym samym silniku, bez
  zapisu.
- **D3** — zakres rezygnacji z DocPro: propozycja — do Karty przechodzą terapie prowadzone w czasie (GH, otyłość,
  bisfosfoniany); kalkulatory bez zapisu (antybiotyki, grypa, nadciśnienie, rak tarczycy) zostają jako narzędzia.
- **D4** — tryb „Tylko odczyt”: czy wolno w nim policzyć dawkę jako podgląd bez zapisu i czy wolno zaplanować wizytę
  kontrolną w Terminarzu. Punkty leczenia — tylko w rozpoczętej lub edytowanej wizycie.
- **D5** — czytelne źródło: (a) czy równoważność po minifikacji i zgodność SHA-256 po tabeli nazw jest „jednoznacznym
  sposobem odtworzenia artefaktu” w rozumieniu `AGENTS.md` §2; (b) czy esbuild może być narzędziem deweloperskim
  wyłącznie do tego sprawdzania; (c) czy wdrażany plik zostaje artefaktem ze źródłem obok, czy staje się plikiem
  czytelnym.
- **D6** — czy istnieje lokalny folder źródeł z czerwca–lipca 2026 (albo jego kopia zapasowa).
- **D7** — kolejność: kalkulator w Karcie na niezmienionym pliku (szybciej) czy dopiero po wyjęciu obliczeń.
- **D8** — czy przeniesienie 1:1 stałych bez zapisanego źródła medycznego (tabela programów, przeliczenia, teksty
  zaleceń, daty kontroli) wystarczy opisać jako „przeniesione bez zmian” z testem różnicowym, czy każda tabela
  potrzebuje najpierw źródła i wpisu w `ALGORITHMS.md`.
- **D9** — wygląd sekcji GH: dzisiejszy wygląd karty GH czy wygląd natywnych sekcji „Leczenia”.
- **D10** — zgoda na nowe pliki JS w instalacji PWA od etapu 3.

## Rozstrzygnięcia wykonawcy (do przeglądu właściciela)

- Etap 1 obejmuje wyłącznie czytelny moduł Karty w Gabinecie; klasyczna Karta zostaje bez zmian.
- Leczenie GH jest na liście leczeń kartą wyprowadzoną z punktów wizyty — bez nowego zapisu w rejestrze leczeń.
- Sekcja GH dostaje natywny nagłówek o nazwie z wyboru („Leczenie hormonem wzrostu / IGF-1”).
- W makiecie etykiety kafli GH są ciemniejsze niż dziś (dzisiejszy kontrast to ok. 3,7:1).
- Numeracja etapów 0–6 jak w analizie z 2026-11-30; etap 2 rozbity na trzy kroki.

## Czego nie sprawdzono

- Czasów ładowania i działania — wniosek o szybszej pracy z GH wynika z budowy kodu, nie z pomiaru.
- Zachowania na prawdziwym iPhonie (WebKit) i Karty wewnątrz powłoki `app.html`.
- Stanu po scaleniu #1120 dla eksperymentów osadzenia i odtwarzania źródeł.
- Poprawności samego #1120 — oceniano zakres, nie kod.
- Częstości konfliktu lustra monitora w prawdziwych danych.
- Bieżącego zapasu budżetu instalacji PWA.
- Klasycznej Karty (`vilda_auth_ui.js`) jako miejsca dla kalkulatora.
