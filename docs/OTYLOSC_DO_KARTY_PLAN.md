# Leczenie otyłości w Karcie pacjenta — plan przeniesienia z DocPro (P-OTYLOSC-DO-KARTY)

Stan na 2026-12-15: **plan do decyzji właściciela. Żaden etap nie jest rozpoczęty, a ten dokument niczego nie zmienia
w aplikacji.** Powstał na wzór `docs/GH_DO_KARTY_PLAN.md` (P-GH-DO-KARTY) i rozwija jego etap 6 w części o otyłości.
Najpierw potrzebne są decyzje DO1–DO4 (magazyn danych i wpisy poza wizytą) — od nich zależy kształt etapów 3–6.

Analizę i pomiary wykonano na `039e277f` (`audyt` z 2026-12-14, PWA 1.1.765). Ustalenia pochodzą z kodu, dokumentacji,
historii git i z uruchomienia czystych funkcji na fikcyjnych danych. Aplikacji nie uruchamiano w przeglądarce (sekcja
„Czego nie sprawdzono”). Przed kodowaniem danego etapu pomiary trzeba powtórzyć na bieżącym kodzie.

Powiązane dokumenty: `docs/GH_DO_KARTY_PLAN.md` (wzorzec; zasady, decyzje D1–D12, etap 6), `docs/KARTA_LECZENIE_PLAN.md`
(dzisiejsza karta otyłości „Przegląd | Wpisy | Analiza”; jego etap 4 dotyczy tych samych kart w Karcie w Gabinecie),
`docs/PATIENT_TREATMENT.md` (sekcja „Leczenie” i rejestr modułów — etap 1 wymaga jego aktualizacji),
`docs/clinical/EDM_AGENT_GUIDE.md` i `docs/clinical/EDM_ROZBIEZNOSCI.md` (zasady dokumentacji medycznej; R-11–R-13
dopisane razem z tym planem), `docs/PATIENT_VISITS.md` (wizyta, Kosz, #1120), `docs/ZRODLA_ARTEFAKTOW.md` (łatki
artefaktów), `docs/clinical/ALGORITHMS.md` (P-OTYLOSC-CYKLE, P-OTYLOSC-DZIENNIK, P-POSTEPY-DZIENNIK, P-OTYLOSC-SKOK,
P-CHPL, P-KOTWICA, P-FARMAKOTERAPIA).

## Po co

Właściciel stopniowo rezygnuje z podstrony DocPro na rzecz Karty pacjenta. Leczenie GH / IGF-1 jest już prowadzone
w Karcie, a w DocPro jest tylko do odczytu (etap 5a planu GH, #1276). Leczenie otyłości jest następne: decyzja D3 planu
GH (2026-12-01) mówi, że do Karty przechodzą terapie prowadzone w czasie, a kierunek z 2026-12-14 — że DocPro ma
docelowo służyć tylko do liczenia i niczego nie zapisywać dla konkretnego pacjenta.

Dziś leczenie otyłości jednego pacjenta żyje w dwóch miejscach. Karta pokazuje przebieg, ocenę wg ChPL i dziennik
wpisów, ale zapisać w niej można tylko Kontynuację. Włączenie, Zakończenie i zmianę leku lekarz wpisuje w DocPro —
Karta odsyła tam przyciskami „Włączenie w DocPro →” i „Edytuj w DocPro →”. Pacjent, który nie ma jeszcze żadnego
wpisu, nie ma w Karcie żadnego elementu leczenia otyłości.

Wniosek z analizy: to nie jest budowa modułu od zera, jak przy GH. Widok, ocena, dziennik i reguły cykli są już
w Karcie albo w czytelnym module wspólnym. Brakuje wpisu zdarzeń zmieniających przebieg leczenia, miejsca w rejestrze
modułów i kilku funkcji monitora. Zanim powstanie kod, trzeba jednak rozstrzygnąć dwie sprawy, których GH nie miał:
dwa magazyny danych i wpisy robione poza wizytą.

## Czym to przeniesienie różni się od GH

| Obszar | GH | Otyłość | Skutek dla planu |
|---|---|---|---|
| Magazyn danych | jeden: lista `ghTherapyPoints` w zapisie wizyty | dwa: lista `obesityTherapyPoints` w zapisie wizyty i dziennik w notatkach pacjenta | pierwsza decyzja (DO1) |
| Wpis poza wizytą | zakazany (R-01, 2026-12-07) | dziennik powstał właśnie po to (decyzja właściciela nr 2 z 2026-11-17/18) | wyjątek trzeba świadomie potwierdzić albo zmienić (DO2) |
| Usuwanie | unieważnienie z przyczyną, bez cofania (R-02) | „Usuń” bez przyczyny, z „Cofnij” i „Przywróć” | jeden model do wyboru (DO3) |
| Kalkulator dawki | duży, z programami lekowymi i opakowaniami | nie ma; dawka punktu to tekst, podpowiedzi z tabeli ChPL | nie ma odpowiednika etapu 3 GH; potrzebny katalog leków jako dane |
| Reguły | były w zminifikowanym kodzie | R1–R9 są w czytelnym `vilda_cykle_leczenia.js` (76 testów) | mniej wyjmowania obliczeń |
| Data wpisu | punkt ma wiek, nie ma daty; „punkt wsteczny” to osobna funkcja | każdy wpis ma własną datę | wpis wsteczny to zwykły wpis z wcześniejszą datą |
| Widok w Karcie | panel tylko do odczytu, przebudowany | „Przegląd \| Wpisy \| Analiza” już jest; ocenę wg ChPL liczy tylko Karta | widok zostaje, dochodzą działania |
| Czytelne źródło | właściciel odnalazł pliki z 2026-07-07 | czytelnego przodka ma tylko `obesity_therapy.js`; monitor nigdy nie był czytelny | monitora nie odtwarzamy w całości (DO9) |
| Stan w DocPro | tylko do odczytu od 5a | pełna edycja; każda zmiana od razu trafia do dziennika | potrzebny odpowiednik kroku 5a |

## Stan dzisiejszy (zmierzony)

| Co | Wartość | Jak policzono |
|---|---|---|
| Skrypty `docpro.html` | 222 pliki, ok. 12,05 MB | lokalne `<script src>` i rozmiary plików |
| Skrypty `index.html` | 254 pliki, ok. 12,21 MB | jw. |
| Wspólne dla obu stron | 202 pliki, ok. 10,65 MB | część wspólna obu list |
| Znacznik tylko w `docpro.html` | 20 plików, ok. 1,40 MB; z tego otyłość: 2 pliki, 101 469 B | różnica list |
| Commity `audyt` wspominające otyłość | 56 z 3254 (od 2026-09-01: 55 z 1518) | `git log -i -E --grep='oty[łl]o\|obesity'` |
| Pliki testów | 1095 jednostkowych, 904 przeglądarkowe | `tests/unit/*.test.mjs`, `tests/e2e/*.spec.mjs` |
| Pliki testów odwołujące się do plików albo API otyłości | 111 (45 jednostkowych, 48 przeglądarkowych, 18 pomocniczych i wzorców) | `grep -rlE` po nazwach plików `obesity_*`, `vilda_cykle_leczenia` i API (`obesityTherapyPoints`, `VildaCykleLeczenia`, `VildaDziennikOtylosci`, `ObesityResponseCriteria`) |
| Budżet instalacji PWA | 600 z 600 żądań; 37,79 MB z 40 MB | replika rusztowania testu `tests/unit/sw-precache-stron.test.mjs` |
| Paczka interfejsu wizyt | 70 plików w 1 żądaniu, 3 590 938 B | `node tools/build-visit-ui-precache.mjs` (sama weryfikacja) |

MB = 1 000 000 bajtów.

Nazwy w tym dokumencie: **Karta** — zawsze Karta pacjenta; **Karta w Gabinecie** — Karta osadzona na stronie głównej
(„Przegląd › Leczenie”), **Karta w oknie** — ta sama sekcja w oknie, **klasyczna Karta** — starszy widok
w zminifikowanym `vilda_auth_ui.js`; **„Zalecenia”** — zakładka DocPro „💊 Zalecenia” (dobór leku, uwagi kwalifikacyjne,
tekst zaleceń); **monitor** — zakładka DocPro „📈 Monitorowanie leczenia” (tabela punktów, dodawanie, edycja);
**wpis** — jeden pomiar leczenia: Włączenie, Kontynuacja albo Zakończenie; **zdarzenie przebiegu** — wpis, od którego
zależą cykle i listy pacjentów: Włączenie, Zakończenie, zmiana leku i pierwszy wpis cyklu; **dziennik** — wpisy
zapisane jako notatki pacjenta; **lista w wizycie** — `obesityTherapyPoints` w zapisie wizyty; **lustro** — lista
w wizycie będąca kopią dziennika; **projekcja** — lista złożona przy odczycie z dziennika i listy w wizycie.

### Moduł w DocPro

- **„Zalecenia”** (`obesity_therapy.js`, 32 956 B, w całości zminifikowany). Wybór substancji i preparatu (Wegovy,
  Saxenda, Mysimba, Mounjaro), lista podzielona wg wieku na „✅ Zgodne z ChPL” i „⚠️ Poza ChPL dla tego wieku”, uwagi
  kwalifikacyjne, tekst zaleceń dla pacjenta, „📋 Kopiuj zalecenia”, informacje o dawkowaniu i źródła. Czyta wiek, masę
  i wzrost z pól formularza. Niczego nie zapisuje dla pacjenta — z jednym wyjątkiem: „Ustaw” przy podpowiedzi leku
  z notatek przypisuje lek punktom bez leku.
- **Monitor** (`obesity_therapy_monitor.js`, 68 513 B; linie 1–5 i 489–503 zminifikowane, linie 6–488 czytelne).
  Formularz punktu (wiek, masa, wzrost, lek, dawka, data), przyciski „Włączenie leczenia”, „Kontynuacja leczenia”,
  „Zakończenie leczenia”, tabela w blokach cykli z kolumnami „Wiek”, „BMI”, „BMI-SDS”, „Redukcja masy”, „Redukcja BMI”,
  edycja ✎ i usuwanie ✕, baner „Zapis wymaga uporządkowania.” z naprawami jednym kliknięciem, „Uzupełnij z formularza”,
  podpowiedzi dawek. Monitor nie liczy dawki i nie wydaje oceny wg ChPL.
- Oba pliki ładuje tylko `docpro.html`. `obesity_migration_assist.js` (9 194 B) od 2026-07-05 nie ładuje żadna strona.
- Monitor nie sprawdza, czy jest wczytany pacjent. Bez pacjenta punkty zostają w formularzu. U wczytanego, zapisanego
  pacjenta każda zmiana od razu zapisuje się w dzienniku (komunikat „Zapisano w dzienniku leczenia — wpis widać
  w Karcie pacjenta i na innych urządzeniach.”), a lista w wizycie zmienia się dopiero po „Zapisz zmiany”.
- W powłoce aplikacji w trybie „Tylko odczyt” działania monitora blokuje `vilda_docpro_visit_guard.js` (7 pozycji
  otyłości na liście blokad). W samodzielnie otwartym `docpro.html` tej blokady nie ma.

### Wspólne czytelne moduły

- `vilda_cykle_leczenia.js` (155 076 B, 2978 linii, ładowany na 8 stronach) niesie cztery API:
  `VildaCykleLeczenia` (reguły cykli R1–R9: `sprawdz`, `podziel`, `uporzadkuj`), `VildaDziennikOtylosci` (wpis ↔
  notatka, składanie projekcji, plany zapisu), `VildaDziennikOtylosciUI` (sekcja „Wpisy” i okno wpisu w Karcie)
  i `VildaAdvDziennik` (pomiary od pacjenta w „Poprzednich pomiarach”).
- `obesity_response_criteria.js` (14 529 B, 8 stron): progi i okna oceny wg ChPL. Tablica `CRITERIA` i funkcja
  `evaluate` są w zminifikowanej linii 1; `punktOceny` i `tygodnieOceny` są czytelne.
- `vilda_farmakoterapia.js` (czytelny): drugi, niezależny silnik progów kwalifikacji; korzysta z niego tylko raport.
- „Postępy” (`vilda_postepy_doroslego*.js`), werdykty trajektorii, siatki, „Status” i statystyki Bazy pacjentów
  czytają projekcję i nie są przedmiotem przeniesienia.

### Karta dziś

- Karta otyłości „Przegląd | Wpisy (N) | Analiza” (P-KARTA-LECZENIE, etap 2, #1017) powstaje w `vilda_auth_ui.js`
  (`Ob_dz`, `Ko_karta`) i w `vilda_cykle_leczenia.js`. Jest ten sam węzeł we wszystkich trzech prezentacjach Karty.
- **Zapisać można tylko Kontynuację:** „+ Kontynuacja” otwiera okno „Nowy wpis leczenia — Kontynuacja” (data, masa ze
  źródłem „Gabinet” albo „Pacjent”, opcjonalny wzrost, dawka, komentarz). Lek jest tylko do odczytu: „Z ostatniego
  wpisu. Zmiana leku — w DocPro.” Wpis zapisuje się od razu, bez wizyty i bez wczytywania pacjenta.
- „Popraw”, „Usuń”, „Cofnij”, „Przywróć” i „Wybierz wersję” działają tylko dla Kontynuacji, która nie zmienia przebiegu
  leczenia. Pozostałe wpisy mają „Edytuj w DocPro →”.
- **Otyłości nie ma w rejestrze modułów leczenia.** Rejestr `therapyModules` w `vilda_patient_treatment_ui.js` ma dwa
  wpisy: GH i „Inne leczenie”. Karta otyłości trafia do zakładki „Leczenie” jako gotowy panel (`legacyPanels`), do
  bloku „Monitorowanie leczenia” pod treścią wybranego leczenia, poza przełącznikiem leczeń.
- W oknie „Wybierz rodzaj leczenia” jedyną drogą dla otyłości jest „Inne leczenie” — ręczny epizod, niepowiązany
  z wpisami leczenia. Na liście leczeń może więc stać ręczny epizod nazwany „Leczenie otyłości”, a niżej prawdziwa
  karta monitorowania.

### Dane: dwa magazyny

1. **Lista w wizycie** — tablica `obesityTherapyPoints` w zapisie wizyty. Punkt ma rodzaj, wiek, masę, wzrost, BMI,
   lek, dawkę i datę. Nie ma historii zmian, źródła pomiaru ani chwili zapisu.
2. **Dziennik** (P-OTYLOSC-DZIENNIK, 2026-11-18) — notatki pacjenta kategorii `leczenie-otylosci`. Każda **wersja**
   wpisu to osobna notatka zapisana raz (`savePatientNoteOnce`). Wpis ma stały identyfikator, źródło masy i wzrostu
   („gabinet” albo „pacjent”), komentarz, chwilę zapisu i rodzaj urządzenia. Poprawka to nowa wersja, usunięcie to
   wersja „wycofana”, dwie równoległe poprawki dają konflikt, który rozstrzyga lekarz. Wpis nie jest powiązany z żadną
   wizytą.

Jak to dziś działa razem (z kodu):

- Przy odczycie oba magazyny składa `VildaDziennikOtylosci.zloz(notatki, lista w wizycie)`. Punkt z listy wchodzi do
  projekcji tylko wtedy, gdy nie ma go w dzienniku. Pierwszy zapis w dzienniku przenosi do niego dawne punkty.
- Monitor DocPro u zapisanego pacjenta pracuje już na dzienniku: pokazuje projekcję, każdą zmianę zapisuje jako wersję
  wpisu, a przy zapisie wizyty utrwala w niej **lustro** dziennika. W praktyce źródłem prawdy jest więc dziennik.
- **Widoki kliniczne czytają projekcję:** karta leczenia, „Status”, siatki, „Postępy”, porównanie, „Historia”,
  statystyki Bazy pacjentów.
- **Sejf czyta tylko listę z najnowszego zapisu wizyty:** listy pacjentów „Leczenie otyłości: trwa / kiedykolwiek /
  lek X”, oś czasu sejfu, kompletność karty, podsumowanie ostatniej wizyty na Starcie. Właściciel 2026-11-19 wybrał
  wariant „bez zmiany sejfu”; dlatego Włączenie, Zakończenie i zmiana leku zostały w DocPro, który jako jedyny
  odświeża lustro.
- Jedno kliknięcie w monitorze robi dziś dwa zapisy w różnych chwilach: wpis w dzienniku od razu, lustro dopiero przy
  zapisie wizyty.

### Czego brakuje w Karcie

| Funkcja w DocPro | W Karcie dziś |
|---|---|
| „Włączenie leczenia” (nowy cykl), także pierwsze i z datą wsteczną | nie ma — tylko „Włączenie w DocPro →” |
| „Zakończenie leczenia” | nie ma |
| Zmiana leku | nie ma — lek w oknie wpisu jest tylko do odczytu |
| „Kontynuacja leczenia” | jest („+ Kontynuacja”) |
| Poprawka i usunięcie wpisu | tylko Kontynuacja bez zmiany przebiegu |
| Pacjent bez żadnego wpisu: rozpoczęcie leczenia | nie ma żadnego elementu |
| Pomiar z bieżącej wizyty („Uzupełnij z formularza”) | nie ma — okno wpisu nie czyta wizyty |
| Wybór leku z listy i podpowiedzi dawek wg ChPL | nie ma — dawka podpowiadana tylko z ostatniego wpisu |
| Baner „Zapis wymaga uporządkowania.” z naprawą | komunikat i wstrzymana ocena; naprawa w DocPro |
| Tabela z kolumnami „Wiek”, „BMI-SDS”, „Redukcja masy”, „Redukcja BMI” na wiersz | częściowo — „Wpisy” mają datę, dawkę, masę, wzrost, BMI, komentarz |
| Podpowiedź leku z notatek („Ustaw”) | nie ma |
| „Zalecenia”: dobór leku, uwagi kwalifikacyjne, tekst zaleceń, kopiowanie | nie ma |
| Ocena wg ChPL, wykres dawki, cykle, źródło pomiaru, wersje wpisu | **tylko w Karcie** |

## Sprawa do rozstrzygnięcia przed kodem: dwa magazyny i wpis poza wizytą

Plan GH zapisał: „Otyłość ma dziś dwa magazyny (punkty wizyty i notatki z Karty) — przed przeniesieniem trzeba osobno
zdecydować, jak je scalić.” Zderzają się tu trzy zapisane decyzje właściciela:

- 2026-11-17/18 (nr 2): masa przysłana przez pacjenta albo rodzica po wizycie „nie może być nową wersją ostatniej
  wizyty” — monitorowanie leczenia otyłości ma być oddzielone od wizyt;
- 2026-11-19: listy pacjentów „bez zmiany sejfu”, czyli liczone z listy w wizycie;
- 2026-12-07 (R-01, instrukcja EDM § 2 pkt 1): punkty GH zmienia się tylko w rozpoczętej albo edytowanej wizycie,
  a „nowa funkcja zmieniająca zapisane dane pacjenta też działa w otwartej wizycie, chyba że właściciel zdecyduje
  inaczej”.

Rozważone warianty:

| Wariant | Na czym polega | Co spełnia | Czego wymaga albo co łamie |
|---|---|---|---|
| **W1 — dziennik źródłem, lista w wizycie lustrem** (propozycja) | Wszystkie wpisy zapisuje Karta do dziennika. Zdarzenia przebiegu wpisuje się tylko w rozpoczętej albo edytowanej wizycie w Karcie w Gabinecie. Kontynuacja z masą od pacjenta zostaje poza wizytą. Lustro w wizycie odświeża Karta przy zapisie wizyty. | decyzję nr 2; „bez zmiany sejfu”; R-01 dla zdarzeń przebiegu; istniejące dane i widoki bez migracji | zapisanego wyjątku od R-01 dla pomiaru od pacjenta; jednego, pilnowanego miejsca pisania lustra |
| W2 — wszystko w wizycie, jak GH | Jedynym magazynem jest lista w wizycie; dziennik zostaje wygaszony. | zasadę 3 planu GH dosłownie; R-01 bez wyjątku | zmiany decyzji nr 2 (pomiar od pacjenta musiałby być wizytą); przeniesienia dziennika z powrotem do wizyt; wraca ryzyko zgubienia punktu przy równoległym zapisie całej listy |
| W3 — dwa magazyny o rozłącznych rolach | Zdarzenia przebiegu i pomiary z gabinetu są punktami wizyty jak w GH; dziennik przyjmuje tylko pomiary od pacjenta. | decyzję nr 2; R-01; brak lustra | odwrócenia tego, co działa od 2026-11-18 (monitor zapisuje do dziennika każdy punkt); dwóch modeli poprawiania w jednej tabeli |

Propozycja wykonawcy: **W1**. Uzasadnienie:

- Dziennik jest źródłem prawdy już dziś. W1 nie zmienia kształtu danych ani sejfu i nie wymaga migracji.
- Podział „zdarzenie przebiegu / zwykła Kontynuacja” już istnieje w kodzie (`zmianaPrzebiegu`): dziś decyduje, co
  wolno poprawić w Karcie, a co odsyła do DocPro. Po przeniesieniu ta sama granica decyduje, co wymaga otwartej wizyty.
- Listy pacjentów zależą tylko od zdarzeń przebiegu (rodzaj ostatniego punktu i lek). Jeżeli takie zdarzenia powstają
  wyłącznie w otwartej wizycie, to jej zapis niesie świeże lustro i listy są aktualne bez zmiany sejfu. Kontynuacja
  wpisana poza wizytą list nie zmienia.
- Kolejność zapisu jest bezpieczna: najpierw wpis w dzienniku, potem lustro i zapis wizyty. Gdy zapis wizyty się nie
  uda, wpis nie ginie; nieaktualne są najwyżej listy pacjentów, do następnego zapisu wizyty.

Zasada 3 planu GH („Bez drugiego magazynu”) jest wtedy spełniona co do sensu: jest jedno źródło prawdy i jedna droga
zapisu, a lista w wizycie jest kopią pochodną, której nikt nie edytuje.

## Zasady docelowe (propozycja)

1. **Jedno miejsce wpisu: Karta pacjenta.** DocPro niczego nie zapisuje dla pacjenta (kierunek z 2026-12-14).
2. **Jedno źródło prawdy: dziennik.** Lista w wizycie jest lustrem pisanym w jednym miejscu kodu. Widoki kliniczne
   czytają projekcję, jak dziś.
3. **Zdarzenia przebiegu tylko w rozpoczętej albo edytowanej wizycie**, w Karcie w Gabinecie: Włączenie, Zakończenie,
   zmiana leku, pierwszy wpis cyklu oraz ich poprawki i unieważnienia.
4. **Pomiar od pacjenta poza wizytą to zapisany wyjątek** (decyzja nr 2 z 2026-11-17/18): Kontynuacja ze źródłem
   „Pacjent”, bez zmiany leku. Ma systemową chwilę zapisu, własną datę pomiaru i źródło.
5. **Jedna droga zapisu:** `VildaCykleLeczenia.sprawdz` (reguły R1–R9) → plan `VildaDziennikOtylosci` → zapis.
   Żadna droga nie omija reguł cykli ani dziennika.
6. **Bez zmiany kształtu danych i bez zmiany sejfu.** Kształt wpisu, notatki i punktu projekcji zostaje.
7. **Nic nie znika.** Poprawka to nowa wersja wpisu. Usunięcie to unieważnienie widoczne na liście (szczegóły — DO3).
8. **Rejestr modułów leczenia:** „Leczenie otyłości” jest kolejnym wpisem rejestru, z własną sekcją na liście leczeń.
9. **Ładowanie na żądanie i paczka interfejsu wizyt** dla nowych plików (decyzja D10 planu GH).
10. **Żadnego wzoru z domysłu.** Logikę z kodu zminifikowanego przenosi się 1:1, z testem porównującym wynik
    z obecnym kodem. Progi, dawki i listy leków są danymi z polem źródła (`AGENTS.md` § 2–3, decyzja D8 planu GH).
11. **Wygaszanie jak w GH:** najpierw DocPro tylko do odczytu, z drogą cofnięcia jednym małym PR; usunięcie po co
    najmniej 2 tygodniach pracy bez zgłoszeń i na słowo właściciela.
12. **Makieta przed kodem** (komputer i telefon) w każdym etapie zmieniającym układ; pełna regresja przed scaleniem.

## Etapy

| Etap | Zakres | Klasyfikacja zmiany | Zależności |
|---|---|---|---|
| 0 | Decyzje właściciela, wpisy R-11–R-13 w liście rozbieżności EDM, pytanie o folder źródeł, reguła CI dla otyłości | brak (dokumenty i narzędzia testów) | ten plan |
| 1 | „Leczenie otyłości” w rejestrze modułów: pozycja w oknie „Wybierz rodzaj leczenia”, pozycja na liście leczeń, własna sekcja z dzisiejszą kartą; przejścia do DocPro zostają | brak — bez zmiany zapisu i obliczeń; makieta | DO7 |
| 2 | Przygotowanie: testy zamrażające zachowanie monitora i „Zaleceń”; katalog leków i tabele dawek jako dane; czytelne funkcje wiersza tabeli i sprawdzania wpisu; uszczelnienie lustra | testy; refaktoryzacja 1:1 z testem różnicowym; uszczelnienie lustra — funkcjonalna | DO1, DO9, DO10 |
| 3 | Wpis w Karcie w otwartej wizycie: Włączenie (także pierwsze i z datą wsteczną), Zakończenie, zmiana leku, Kontynuacja z pomiarem wizyty; lustro pisze Karta | funkcjonalna: te same reguły R1–R9; makieta | po 1 i 2; DO1, DO2, DO4, DO5 |
| 4 | Poprawianie i unieważnianie każdego rodzaju wpisu w Karcie; naprawa zapisu „wymaga uporządkowania”; cykl bez Włączenia | funkcjonalna; makieta | po 3; DO3 |
| 5 | Tabela wpisów w blokach cykli z kolumnami monitora; podpowiedź leku z notatek | refaktoryzacja z testem różnicowym; makieta | po 2; DO8 |
| 6a | Otyłość w DocPro tylko do odczytu; przyciski „… w DocPro →” w Karcie zastąpione działaniami w Karcie | funkcjonalna (wyłączenie zapisu w DocPro) | po 3–5; DO11 |
| 6b | Monitor znika z DocPro; „Zalecenia” zostają narzędziem bez zapisu; porządki | brak | co najmniej 2 tygodnie po 6a, na słowo właściciela |
| 7 | Bisfosfoniany tym samym wzorcem | osobna ocena | po 6a |

Każdy etap to osobny PR (albo kilka) do `audyt`. Między etapem 3 i 6a wszystkie rodzaje wpisu są dostępne i w Karcie,
i w DocPro — oba miejsca piszą wtedy tą samą drogą (dziennik i te same reguły cykli), a etapy 3–6a powinny być
możliwie blisko siebie.

### Etap 0 — warunki wstępne

- Decyzje DO1–DO4 (magazyn, wpis poza wizytą, usuwanie, powiązanie z wizytą). Bez nich nie da się narysować makiety
  etapu 3.
- Wpisy R-11, R-12 i R-13 w `docs/clinical/EDM_ROZBIEZNOSCI.md` (dopisane razem z tym planem, status „do decyzji”).
- Pytanie do właściciela o folder źródeł z lipca 2026 (DO9).
- Reguła CI: zmiana plików otyłości uruchamia w PR wybrane scenariusze otyłości (odpowiednik reguły
  `SIATKA_KALKULATORA_GH` w `tests/support/odlamki-e2e.mjs`). Dziś lista podstawowa PR nie zawiera żadnego testu
  otyłości.

### Etap 1 — „Leczenie otyłości” w rejestrze modułów

Zakres (do narysowania w makiecie, komputer i telefon):

- W oknie „Wybierz rodzaj leczenia” dochodzi pozycja „Leczenie otyłości”.
- Na liście leczeń Karty w Gabinecie i Karty w oknie leczenie otyłości jest pozycją wyprowadzoną z wpisów (jak GH
  z punktów), bez nowego zapisu w rejestrze leczeń. Stan: „aktywne” albo „zakończone”.
- Dzisiejsza karta „Przegląd | Wpisy | Analiza” przechodzi z bloku „Monitorowanie leczenia” do własnej sekcji, pod
  nagłówkiem w stylu pozostałych sekcji. Treść karty i `vilda_auth_ui.js` zostają bez zmian.
- Pacjent bez wpisów: wybór „Leczenie otyłości” otwiera sekcję z informacją, że Włączenie dodaje się na razie w DocPro
  (do etapu 3), i z przejściem do DocPro.

Czego etap nie zmienia: zapisu, obliczeń, okna „+ Kontynuacja”, klasycznej Karty.

W kodzie: gospodarz sekcji „Leczenie” nie ma dziś ogólnego gniazda modułu — obsługa GH to osobny stan i funkcje
`gh*`. Etap 1 dodaje małe ogólne gniazdo dla kolejnych modułów (otyłość, potem bisfosfoniany) i nie przepisuje
działającej sekcji GH. Gałęzie układu GH, które dziś reagują na obecność panelu otyłości w bloku „Monitorowanie
leczenia”, trzeba przejrzeć. Dokument `docs/PATIENT_TREATMENT.md` wymaga aktualizacji.

Ten etap wykonuje dla otyłości etap 4 planu P-KARTA-LECZENIE („Uzgodnienie z kartą B1”).

### Etap 2 — przygotowanie: testy, dane, czytelne funkcje

Krok 1 — testy zamrażające obecne zachowanie (przed pierwszą zmianą kodu):

- monitor: siatka przypadków dodania, poprawki i usunięcia punktu z zamrożonym wynikiem (lista, komunikat, wiersz
  tabeli z redukcjami);
- „Zalecenia”: siatka wiek × masa × BMI × 4 preparaty z zamrożonym tekstem uwag kwalifikacyjnych i zaleceń. Dziś nie
  znaleziono żadnego testu progów tych uwag.

Krok 2 — dane:

- katalog leków (4 preparaty: substancja, nazwa, wiek minimalny, tabele zwiększania dawki, częstość) przechodzi 1:1
  do pliku danych z polem źródła do uzupełnienia przez właściciela. Karta potrzebuje go do wyboru leku przy Włączeniu
  i do podpowiedzi dawek. Dziś katalog jest tylko w zminifikowanym `obesity_therapy.js`, a monitor czyta go
  z elementów strony;
- czytelne źródło `obesity_therapy.js`, żeby „Zalecenia” czytały ten sam plik danych (droga W2 — sekcja „Czytelne
  źródło plików otyłości”).

Krok 3 — czytelne funkcje w module Karty, każda z testem różnicowym wobec monitora: wiersz tabeli (wiek, BMI,
redukcja masy i BMI od Włączenia cyklu), sprawdzenie pól wpisu, przydział wpisu do cyklu.

Krok 4 — uszczelnienie lustra. Zmierzono na czystych funkcjach: gdy urządzenie ma w zapisie wizyty lustro, a nie ma
jeszcze notatek dziennika, punkty lustra są traktowane jak dawne punkty i przy pierwszym zapisie przenoszone do
dziennika jako nowe wpisy; po dotarciu notatek projekcja ma duplikaty. Punkt lustra niesie identyfikator wpisu
(`dziennik.entryId`), ale składanie projekcji go nie czyta. Poprawka: punkt z takim identyfikatorem nie jest dawnym
punktem. To zmiana zapisu, nie refaktoryzacja.

### Etap 3 — wpis w Karcie w otwartej wizycie

Zakres (makieta przed kodem):

- W sekcji otyłości Karty w Gabinecie, w rozpoczętej albo edytowanej wizycie: „Włączenie leczenia” (także u pacjenta
  bez wpisów i z datą wsteczną — leczenie rozpoczęte wcześniej albo w innym ośrodku), „Zakończenie leczenia”, zmiana
  leku, Kontynuacja z pomiarem bieżącej wizyty.
- Okno wpisu: wybór leku z katalogu, podpowiedzi dawek wg tabeli ChPL, data, masa i wzrost. W otwartej wizycie pomiar
  pochodzi z tej wizyty (DO5). Reguły te same co w monitorze: R1–R9 przez `VildaCykleLeczenia.sprawdz`, w tym wzrost
  wymagany przy Włączeniu i Zakończeniu cyklu dziecka (R9) i zmiana substancji jako nowy cykl (R6).
- Zapis: wpis do dziennika → lista robocza strony staje się projekcją dziennika → zapis wizyty (jeden, po zamknięciu
  okna, jak w GH). Po nieudanym zapisie wizyty wpis zostaje w dzienniku, a Karta mówi, że listy pacjentów zobaczą
  zmianę po zapisie wizyty.
- W „Tylko odczyt” i w Karcie w oknie przycisków zdarzeń przebiegu nie ma; powód pokazuje dymek, tym samym tekstem co
  w GH. „+ Kontynuacja” z pomiarem od pacjenta zostaje dostępna jak dziś (DO2, DO6).

Miejsca wymagające szczególnej ostrożności (z kodu):

- Dziś na stronie głównej lista `obesityTherapyPoints` jest kopią z wczytania pacjenta i się nie zmienia; zapis wizyty
  z Gabinetu przenosi ją bez zmian. Karta jako pisarz lustra to nowa rola. Reguły własności sekcji
  (P-SESJA-AKTYWNY-AUTOR, „reguła trzech list”, `retainPatientFacts`) i ich testy mają historię błędów — przegląd
  i testy tej drogi są częścią etapu.
- Wzorzec GH (lista robocza w kluczu modułu, aktor zapisu wołający `VildaHomeEncounter.save`, potwierdzenie zapisu)
  jest dziś zamknięty w `vilda_gh_punkty_karta.js`. Etap wydziela go do wspólnego pliku albo powtarza — do
  rozstrzygnięcia przy projekcie etapu, z testem, że GH działa bez zmian.
- Zdarzenie `vilda:therapy-points-changed`: gospodarz sekcji odświeża się dziś tylko dla `source: 'gh'`.

### Etap 4 — poprawianie, unieważnianie, naprawy

- „Popraw” dla każdego rodzaju wpisu w otwartej wizycie; poprawka zmieniająca przebieg przechodzi przez te same reguły
  cykli co nowy wpis.
- Usunięcie według DO3. Propozycja: wpis dodany w bieżącej wizycie można usunąć; wcześniejszy wpis dostaje
  unieważnienie z wymaganą przyczyną („Wpis omyłkowy”, „Wpis zdublowany”, „Inna przyczyna”) i zostaje widoczny.
- Naprawa zapisu „wymaga uporządkowania” w Karcie (dwa Włączenia w cyklu, zmiana substancji w cyklu): te same naprawy
  co baner monitora, ale przez reguły cykli i dziennik. Dziś naprawa z banera („zmień rodzaj punktu”) zmienia listę bez
  zapisu w dzienniku.
- Cykl bez Włączenia: świadome potwierdzenie (reguła R4), jak w monitorze.
- Konflikt wersji i „Wybierz wersję” zostają bez zmian.

### Etap 5 — tabela i podpowiedzi

- Widok „Wpisy” dostaje układ tabeli w blokach cykli z kolumnami monitora: „Wiek”, „BMI-SDS”, „Redukcja masy”,
  „Redukcja BMI”, z nagłówkiem cyklu i przerwami między cyklami. Liczby 1:1 z monitorem, z testem różnicowym.
  Redukcję liczą dziś trzy miejsca (monitor, „Analiza” w Karcie, „Postępy”) — nie scalamy ich bez osobnej decyzji
  (DO10).
- Podpowiedź leku z notatek — według DO8. Dzisiejsze „Ustaw” przypisuje lek wielu punktom naraz z pominięciem reguł
  cykli i dziennika; w Karcie taka zmiana musiałaby iść zwykłą drogą poprawki.

### Etap 6a — otyłość w DocPro tylko do odczytu

- Monitor: dodawanie, edycja, usuwanie, naprawy z banera, „Uzupełnij z formularza”, „Ustaw” leku — nieaktywne,
  z powodem w dymku i belką z przyciskiem „Otwórz Kartę pacjenta”. Także w samodzielnie otwartym `docpro.html`.
  Tabela, „Zalecenia” i kopiowanie działają.
- Przełącznik w czytelnej części pliku monitora (linie 6–488) albo w osobnym czytelnym pliku: przechwycenie kliknięć
  i owinięcie funkcji `window.obesity…`. Jeżeli szczelna blokada wymagałaby większej zmiany w zminifikowanych liniach,
  najpierw powstaje czytelne źródło tego fragmentu (`AGENTS.md` § 2).
- Karta: „Edytuj w DocPro →”, „Dodaj ponownie w DocPro →” i „Włączenie w DocPro →” znikają — zastępują je działania
  z etapów 3–4. W klasycznej Karcie i w Karcie w oknie w ich miejscu jest informacja, że wpis robi się w Karcie
  w Gabinecie. Teksty odsyłające do monitora DocPro (ocena, „Analiza”, karta „wg notatek”, „Historia”, opis list
  pacjentów) dostają nowe brzmienie.
- Testy monitora działają dalej w trybie edycji dzięki przełącznikowi testowemu (wzór:
  `tests/support/gh-docpro-tryb.mjs`), do czasu przeniesienia na Kartę.
- Droga cofnięcia: jeden mały PR zmieniający przełącznik.

### Etap 6b — wyłączenie monitora w DocPro

Najwcześniej po 2 tygodniach pracy w gabinecie bez zgłoszeń braków i tylko na słowo właściciela (jak E5 14 w GH).

- Z DocPro znika monitor (`obesity_therapy_monitor.js`), jego pozycje na liście blokad strażnika (7), skok z Karty
  (gałąź otyłości odbiornika `vilda:gh-jump`, `obesityTherapyMonitorSkok`) i nieładowany `obesity_migration_assist.js`.
- „Zalecenia” zostają jako narzędzie do liczenia i kopiowania, bez zapisu dla pacjenta (DO8).
- Testy monitora są już przeniesione na Kartę; te, które sprawdzały wyłącznie monitor, są wycofane z opisem.
- Historyczne adresy pamięci offline zostają (`AGENTS.md` § 6).

### Etap 7 — bisfosfoniany

Osobna ocena po 6a. Ustalenia wstępne: `bisphos_therapy.js` ma czytelnego przodka z maja 2026,
`bisphos_therapy_monitor.js` nie ma; rejestr algorytmów podaje „brak dedykowanej regresji dawkowania”. Nie badano,
jak monitor bisfosfonianów zapisuje dane.

## Czytelne źródło plików otyłości

`AGENTS.md` § 2 zabrania większych zmian w zminifikowanym pliku bez czytelnego źródła. Stan (zmierzony na pełnej
historii `vilda-calc` i `vilda-source`):

| Plik | Historia | Czytelny przodek | Kod bez żadnego czytelnego źródła (szacunek) |
|---|---|---|---|
| `obesity_therapy.js` | 11 wersji; czytelny do `bca2a0fd` (2026-05-11), zminifikowany od `f639cd2d` (2026-06-02) | tak — `esbuild --minify` wersji z maja daje bajt w bajt pierwsze zminifikowane wgranie | ok. 10,7 KB z 31,8 KB (zmiany z lipca i 4 łatki) |
| `obesity_therapy_monitor.js` | 30 wersji: 10 wgrań właściciela (do 2026-07-14, jedna linia), potem 20 wersji zmienianych w repozytorium | nie — od pierwszego commita zminifikowany | ok. 80% — dopisane w repozytorium po 2026-09-07 |
| `obesity_response_criteria.js` | 5 wersji | nie | ok. 65% |
| `obesity_migration_assist.js` | 1 wersja, nieładowany | nie | całość |

`vilda-source` nie pomoże: ma tylko starsze, zminifikowane kopie tych plików (stan z lipca 2026) i żadnej wersji spoza
historii `vilda-calc`. Pliki otyłości nie zmieniły się od 2026-11-19, więc nie trzeba ich zamrażać.

Narzędzie dowodu równoważności z GH (porównanie drzew składni po tej samej minifikacji) działa na plikach otyłości bez
zmian — sprawdzono na czterech dzisiejszych plikach. Nie jest plikiem w repozytorium, tylko listingiem
w `docs/ZRODLA_ARTEFAKTOW.md`.

Możliwe drogi:

| Droga | Co daje | Czego wymaga |
|---|---|---|
| W1 — folder właściciela z lipca 2026 | prawdziwe nazwy i komentarze: dla `obesity_therapy.js` ok. 93% kodu, dla monitora ok. 20%, dla kryteriów ok. 35% | właściciel sprawdza, czy obok źródeł GH z 2026-07-07 są pliki otyłości (DO9) |
| W2 — odtworzenie z historii z dowodem maszynowym | czytelne źródło stanu bieżącego | decyzje jak D5 planu GH; nazwy i komentarze nadawane ręcznie; przegląd właściciela przy regułach |
| W3 — bez odtwarzania | zmiany tylko w czytelnych częściach plików i w czytelnych modułach wspólnych | nie znosi zakazu większych zmian w zminifikowanych liniach |

Propozycja wykonawcy — inaczej niż w GH:

- **`obesity_therapy.js`: W2** (z W1, jeśli folder się znajdzie). Plik zostaje na stałe jako „Zalecenia” i ma czytelnego
  przodka.
- **Monitor: W3 — nie odtwarzać.** Monitor ma zniknąć, nie ma przodka i jest ok. 4–5 razy większy niż
  `gh_therapy_segments.js`, który w GH przepisano ręcznie. Zamiast tego: testy zamrażające jego zachowanie (etap 2,
  krok 1), nowy czytelny kod w Karcie z testami różnicowymi (etapy 2–5), przełącznik „tylko do odczytu” w czytelnej
  części pliku (6a), usunięcie (6b). Tak samo zrobiono z kalkulatorem GH w etapie 3: zamiast osadzać stary plik,
  napisano nowy blok z testem różnicowym.
- **`obesity_response_criteria.js`:** poza krytyczną ścieżką — plik zostaje i przeniesienie go nie zmienia. Wyjęcie
  tablicy `CRITERIA` do pliku danych (reguła „normy jako dane”) to osobna, mała praca z testem „te same wyniki”.

## Obliczenia i reguły istniejące tylko w zminifikowanym kodzie

Spis modułu DocPro ma 52 pozycje (podział porządkowy, nie mierzy rozmiaru): 41 tylko w zminifikowanym kodzie (w tym
2 w nieładowanym pliku), 7 w czytelnych częściach tych plików, 4 delegowane w całości do czytelnych modułów. Pełny
spis — załącznik A. Najważniejsze grupy bez czytelnej wersji:

- katalog leków: 4 substancje, wiek minimalny 12 / 6 / 18 / 18 lat, tabele zwiększania dawki, pominięta dawka, źródła;
- uwagi kwalifikacyjne per lek: progi wieku, masy (≤ 60 kg u 12–17 lat; < 45 kg u 6–11 lat) i BMI (< 27; 27–29,9);
- teksty zaleceń dla pacjenta i tekst do schowka;
- w monitorze: BMI punktu, redukcja masy i BMI od Włączenia cyklu, czas cyklu i przerwy, sprawdzanie pól, edycja,
  baner porządkowania z naprawami, przypisanie leku punktom bez leku;
- w kryteriach: tablica progów i okien oceny (8 grup) i funkcja oceny.

Spostrzeżenia (nie oceniano ich merytorycznie; te, które wymagają decyzji, mają numer DO):

- Progi kwalifikacji istnieją w dwóch niezależnych miejscach: w „Zaleceniach” (`eligibility()` — tekst, wiek tylko
  w pełnych latach, bez centyla) i w `vilda_farmakoterapia.js` (95. centyl, IOTF; dla 12–17 lat zwraca „nieocenione”,
  bo nie ma tablicy IOTF). — DO10.
- Lista leków i wzorce nazw są powielone w co najmniej pięciu miejscach z różną zawartością (kryteria, katalog
  „Zaleceń”, „Postępy”, sejf, Karta). — DO10.
- Przeliczenie różnicy wieku na tygodnie leczenia ma dwie stałe: 4,345 (ocena i Karta) i 30,4375/7 („Postępy”). — DO10.
- Wzór BMI ma w tych plikach 4 kopie obok silnika `VildaBmi`; kolejność punktów jest liczona w monitorze
  i w `uporzadkuj`.
- Rzeczywistej daty osiągnięcia dawki podtrzymującej nikt nie przekazuje do oceny — okno zawsze liczy się od czasu
  nominalnego (otwarte od P-KOTWICA). Przeniesienie Włączenia do Karty tego nie zmienia; zmiana byłaby kliniczna.
- Tabele dawek Mysimby i Mounjaro oraz reguły pominiętej dawki nie mają własnego wpisu ze źródłem
  w `ALGORITHMS.md`; daty ChPL Mysimby i Mounjaro są tam oznaczone „do uzupełnienia”.
- Wiersz rejestru `OBESITY-RX` na początku `ALGORITHMS.md` jest nieaktualny („kontrola składni…”), choć istnieją
  testy kryteriów, kotwicy, cykli i dziennika.

## Dokumentacja medyczna (EDM)

Instrukcja EDM i lista rozbieżności nie wspominały dotąd o otyłości. Razem z tym planem dopisano trzy wpisy ze statusem
„do decyzji”:

- **R-11** — wpisy dziennika leczenia otyłości powstają poza wizytą (Karta: „+ Kontynuacja”, „Popraw”, „Usuń”).
- **R-12** — usunięcie wpisu dziennika nie wymaga przyczyny i można je cofnąć; poprawka nie pyta o przyczynę.
- **R-13** — monitor otyłości w DocPro zapisuje do dziennika poza zapisem wizyty, w samodzielnym `docpro.html` bez
  wizyty; usuwa punkt bez przyczyny; trzy drogi zmieniają listę bez śladu w dzienniku.

Jak dziennik ma się do zasad z § 2 instrukcji (opis, bez rozstrzygania):

| Zasada | Dziennik dziś |
|---|---|
| Zmiany tylko w wizycie (pkt 1) | brak bramki wizyty — świadoma decyzja z 2026-11-17/18, starsza niż zasada |
| Unieważnienie zamiast usunięcia (pkt 2) | usunięcie to wersja „wycofana”, wpis zostaje na liście „Usunięte wpisy”; bez przyczyny, z cofnięciem |
| Czas systemowy, osobna data zdarzenia (pkt 5) | spełnione: chwila zapisu systemowa, osobna data pomiaru; wyjątek — wersje przeniesione z dawnych punktów nie mają chwili zapisu |
| Ślad zmiany (pkt 6) | spełnione: każda wersja zostaje, zapis jednorazowy |
| Bez trwałego usuwania (pkt 7) | spełnione w dzienniku; lustro w wizycie jest nadpisywane nową wersją wizyty (R-04) |
| Oznaczenie osoby (R-06) | tylko rodzaj urządzenia |
| Dane od pacjenta | źródło „pacjent” albo „gabinet”; bez pola informanta i sposobu przekazania |

Plan nie poprawia tych różnic „przy okazji” (instrukcja § 4 pkt 4). Etapy 3, 4 i 6a zmieniają jednak zapis,
poprawianie i usuwanie, więc każda z decyzji DO2–DO4 jest zarazem decyzją o R-11–R-13.

## Testy i ograniczenia

- Klasyfikacja wstępna (na poziomie pliku) obejmuje 63 pliki przeglądarkowe i 71 jednostkowych — załącznik B. Testy
  przenosi się na Kartę, nie kasuje.
- **Testy czytające dosłowny tekst zminifikowanego kodu są najkruchsze:** 7 plików jednostkowych wycina funkcje
  monitora po krótkich nazwach, 4 czytają `obesity_therapy.js`, co najmniej 13 czyta `vilda_auth_ui.js`. Dla etapu 2
  są gotową wyrocznią testów różnicowych; z monitorem odchodzą.
- **CI dla PR prawie nie uruchamia testów otyłości.** Lista podstawowa (19 plików) nie zawiera żadnego; w WebKit
  stale idzie jeden scenariusz monitora (`home-docpro-readonly`). Każdy PR tego planu przechodzi przed scaleniem pełną
  regresję (`pelny_e2e`); reguła zależna z etapu 0 to zmniejsza, nie zastępuje.
- **Budżet instalacji PWA:** 600 z 600 żądań i 37,79 MB z 40 MB. Nowy plik JS wchodzi do paczki interfejsu wizyt
  i ładuje się na żądanie (D10 planu GH) albo jest dopisany do istniejącego pliku. Usunięcie monitora w 6b zwalnia
  jedno żądanie.
- Teksty „… w DocPro →” sprawdza 11 plików testów; w źródłach występują 6 razy w `vilda_cykle_leczenia.js` i raz
  w `vilda_auth_ui.js`.
- Każda zmiana `vilda_auth_ui.js` wymaga odtworzenia warstwy dowodowej (`tools/clinical-audit-auth-delta.mjs --write`);
  dwa wzorce testów odtwarzają dosłowne zamiany w panelu otyłości. Plan stara się tego pliku nie zmieniać poza
  tekstami w 6a.
- Liczba stylów wpisanych w kod nie może rosnąć; baseline ESLint nie może być rozszerzany.
- Plik testu o nazwie `karta-pacjenta-*` musi mieć wpis w `ALGORITHMS.md`. Propozycja nazw nowych testów:
  `home-gabinet-otylosc-*` (przeglądarkowe) i `otylosc-karta-*` (jednostkowe), jak w GH.

## Zależności: plan GH, #1120, P-KARTA-LECZENIE

- **Odbiornik skoku `vilda:gh-jump`** siedzi w `gh_therapy_monitor.js` i obsługuje dziś już tylko skok do otyłości
  (skok do punktu GH od 5a idzie do Karty). Plan GH przenosi go do osobnego pliku w pierwszym PR etapu 5b. Kolejność
  jest dowolna: jeżeli 5b GH będzie pierwsze, odbiornik przechodzi do własnego pliku i znika w 6b tego planu; jeżeli
  pierwsze będzie 6a tego planu, 5b nie musi go przenosić — wystarczy usunąć.
- **#1120 („Wizyta w toku”).** Po 6b z listy blokad strażnika znika 7 pozycji otyłości, a z Karty skok do DocPro.
  Ogólna droga „DocPro zapisuje do otwartej wizyty” (pisarz wizyty, pasek „Wizyta w toku”, przekazanie wizyty do
  DocPro) zostaje: korzystają z niej bisfosfoniany, spożycie oraz pomiary, SGA, pokwitanie i cel własny. Zdanie planu
  GH, że ta droga jest potrzebna „do końca etapu 6”, jest więc zbyt optymistyczne — zniknie dopiero, gdy DocPro nie
  będzie zapisywał niczego dla pacjenta.
- **P-KARTA-LECZENIE, etap 4** („Uzgodnienie z kartą B1”, do zrobienia): etap 1 tego planu wykonuje go dla otyłości.
- **Etap 5b GH** czeka na słowo właściciela; ten plan od niego nie zależy.

## Ryzyka

| Ryzyko | Ograniczenie |
|---|---|
| Lustro i dziennik rozchodzą się (nieudany zapis wizyty, wizyta w Koszu, drugie urządzenie) | dziennik jest źródłem prawdy; lustro odświeża każdy zapis wizyty; widoki kliniczne czytają projekcję; test na obie kolejności synchronizacji |
| Duplikaty wpisów, gdy lustro dociera przed notatkami | uszczelnienie lustra w etapie 2, krok 4, przed etapem 3 |
| Karta jako nowy pisarz listy na stronie głównej narusza reguły własności sekcji (obszar z historią błędów) | przegląd reguł i testów własności w etapie 3; jedna funkcja pisząca lustro |
| Wszystkie rodzaje wpisu w dwóch miejscach między etapem 3 i 6a | jedna droga zapisu (reguły cykli i dziennik) po obu stronach; etapy blisko siebie |
| Zmiana wyniku przy przenoszeniu logiki z monitora (redukcje, zaokrąglenia BMI, kolejność) | testy zamrażające przed pierwszą zmianą; test różnicowy; bez scalania kopii wzorów |
| Dwa modele usuwania u jednego lekarza (GH i otyłość) | decyzja DO3 przed makietą etapu 4 |
| Wpis poza wizytą sprzeczny z zasadami dokumentacji | zapisany wyjątek z zakresem (DO2) i wpis R-11 |
| Regresja niewidoczna w CI | reguła zależna dla otyłości; pełna regresja przed scaleniem każdego PR |
| Pojemność: każda wersja wpisu to notatka, a import jednej karty ma limit 512 notatek | pomiar na danych właściciela przed etapem 3; decyzja, jeśli limit jest blisko |
| Ręczne epizody „Inne leczenie” nazwane „Leczenie otyłości” obok prawdziwej sekcji | makieta etapu 1 pokazuje oba przypadki; bez automatycznego łączenia (DO7) |
| Utrata testów monitora | przenoszenie testów razem z funkcją; załącznik B |

## Decyzje do podjęcia przez właściciela

- **DO1** — magazyn danych. Warianty W1–W3 z sekcji „Sprawa do rozstrzygnięcia przed kodem”. Propozycja: **W1** —
  dziennik jest źródłem prawdy, lista w wizycie jest lustrem pisanym przez Kartę, sejf bez zmian (decyzja z 2026-11-19
  zostaje).
- **DO2** — wpis poza wizytą. Propozycja: otwartej wizyty wymagają zdarzenia przebiegu (Włączenie, Zakończenie, zmiana
  leku, pierwszy wpis cyklu) oraz ich poprawki i unieważnienia. Poza wizytą zostaje tylko Kontynuacja ze źródłem
  „Pacjent”, bez zmiany leku — jako zapisany wyjątek od zasady z 2026-12-07 (R-11). Do rozstrzygnięcia także:
  czy poza wizytą wolno wpisać Kontynuację ze źródłem „Gabinet” (propozycja: nie — pomiar z gabinetu to wizyta, a po
  fakcie służy do tego „Edytuj wizytę”).
- **DO3** — poprawianie i usuwanie. Dziś w dzienniku: „Usuń” bez przyczyny, z „Cofnij” i „Przywróć”. W GH:
  unieważnienie z przyczyną, bez cofania. Propozycja: jeden model dla obu leczeń — wpis dodany w bieżącej wizycie
  (albo przed chwilą, poza wizytą) można usunąć; wcześniejszy wpis dostaje unieważnienie z wymaganą przyczyną
  i zostaje widoczny. Do rozstrzygnięcia: czy „Przywróć” zostaje (decyzja nr 1 z 2026-11-17/18 mówi, że usunięcie
  można cofnąć; decyzja B dla GH — że unieważnienia się nie cofa). Przyczyna poprawki pozostaje odłożona (R-03).
- **DO4** — powiązanie wpisu z wizytą. Wpis dziennika nie jest dziś związany z wizytą, nawet gdy powstaje w jej
  trakcie; wizyta przeniesiona do Kosza zabiera lustro, a wpis zostaje. Propozycja: wpis zrobiony w otwartej wizycie
  dostaje jej oznaczenie (do pokazania w „Historii”), ale pozostaje samodzielny — Kosz wizyty go nie usuwa; usuwa się
  go jawnie (DO3).
- **DO5** — pomiar w oknie wpisu w otwartej wizycie. Propozycja: masa i wzrost pochodzą z pomiaru tej wizyty (jak
  „Dodaj punkt z tej wizyty” w GH), ze źródłem „Gabinet”; ręcznie wpisuje się tylko wpis z wcześniejszą datą.
- **DO6** — Karta w oknie i klasyczna Karta. Propozycja jak w GH: nowe działania tylko w Karcie w Gabinecie; Karta
  w oknie i klasyczna Karta pokazują dane i zachowują dzisiejsze „+ Kontynuacja” (pomiar od pacjenta).
- **DO7** — nazwa i miejsce na liście leczeń: „Leczenie otyłości” jako pozycja rejestru i własna sekcja. Ręczne
  epizody „Inne leczenie” o tej samej nazwie — propozycja: zostają bez zmian, bez automatycznego łączenia.
- **DO8** — „Zalecenia” i podpowiedzi. Propozycja: „Zalecenia” (dobór leku, uwagi kwalifikacyjne, tekst zaleceń,
  kopiowanie) zostają w DocPro jako narzędzie bez zapisu, zgodnie z kierunkiem z 2026-12-14; przeniesienie do
  „Narzędzi klinicznych” razem z kalkulatorem GH albo później. Do rozstrzygnięcia: czy w oknie Włączenia w Karcie
  pokazywać uwagi kwalifikacyjne dla wybranego leku i czy przenosić podpowiedź leku z notatek.
- **DO9** — czytelne źródło. (a) Czy w folderze, z którego pochodzą źródła GH z 2026-07-07, są pliki otyłości
  (`obesity_therapy.js`, `obesity_therapy_monitor.js`, `obesity_response_criteria.js`, `obesity_migration_assist.js`)?
  (b) Czy decyzje D5 a–c planu GH obowiązują także tu? (c) Propozycja: odtworzyć tylko `obesity_therapy.js`, monitora
  nie odtwarzać. (d) Czy narzędzie dowodu równoważności ma wejść do `tools/` z własnym testem?
- **DO10** — stałe i kopie reguł. Propozycja jak D8 i D12 planu GH: katalog leków, tabele dawek i uwagi kwalifikacyjne
  przechodzą 1:1 do plików danych z polem źródła do uzupełnienia; kopii (dwa silniki kwalifikacji, listy leków,
  dwie stałe tygodni, trzy miejsca liczenia redukcji) nie scala się bez osobnej decyzji klinicznej. Do uzupełnienia
  przez właściciela: daty ChPL Mysimby i Mounjaro.
- **DO11** — wygaszanie w DocPro. Propozycja: te same warunki co w GH — najpierw tylko do odczytu z drogą cofnięcia,
  usunięcie najwcześniej po 2 tygodniach bez zgłoszeń i na słowo właściciela. `obesity_migration_assist.js` —
  usunąć w 6b.
- **DO12** — kolejność prac: czy otyłość idzie równolegle z etapem 5b GH i czy bisfosfoniany czekają do 6a tego planu
  (propozycja: tak w obu sprawach).

## Rozstrzygnięcia wykonawcy (do przeglądu właściciela)

- Numeracja decyzji DO1–DO12, żeby nie myliły się z D1–D12 planu GH, D1–D8 projektu cykli i D1–D5 planu
  P-KARTA-LECZENIE.
- Etap 1 obejmuje czytelny moduł Karty; treść karty otyłości i `vilda_auth_ui.js` zostają bez zmian.
- Gospodarz sekcji „Leczenie” dostaje ogólne gniazdo dla nowych modułów; sekcja GH nie jest przepisywana.
- Monitora DocPro nie odtwarza się do czytelnego źródła; logika potrzebna w Karcie powstaje od nowa z testami
  różnicowymi.
- Nowy kod Karty dla otyłości to osobny plik w paczce interfejsu wizyt, ładowany na żądanie. Czytelny
  `vilda_cykle_leczenia.js` pozostaje wspólnym modułem reguł i dziennika.
- „Postępy”, siatki, „Status”, werdykty i statystyki są poza zakresem — czytają projekcję, której kształt się nie
  zmienia.
- Spis obliczeń i klasyfikacja testów są w repozytorium jako załączniki tego planu (w GH zostały poza nim).

## Odrzucone warianty

1. W2 (wszystko w wizycie) i W3 (rozłączne role magazynów) — sekcja „Sprawa do rozstrzygnięcia przed kodem”.
2. Zmiana sejfu, żeby listy pacjentów liczyły się z dziennika — sprzeczna z decyzją z 2026-11-19; kolejka zmian sejfu
   jest wstrzymana od 2026-11-26. Może wrócić osobną decyzją; wtedy lustro przestaje być potrzebne.
3. Dzisiejszy monitor załadowany na stronie głównej — ten sam powód co w GH (okna komunikatów, brak blokady w „Tylko
   odczyt”, brak ponownego montażu po przebudowie Karty).
4. Odtworzenie czytelnego źródła całego monitora jako warunek wstępny — praca porównywalna z GH dla pliku, który ma
   zniknąć.
5. Wyłączenie monitora w DocPro bez okresu „tylko do odczytu” — nie daje drogi cofnięcia.

## Materiały analizy

Plan powstał z dziesięciu równoległych analiz kodu (wzorzec GH, funkcje DocPro, dane, Karta dziś, moduł GH jako
wzorzec kodu, konsumenci danych, wizyta i EDM, testy i CI, czytelne źródła, reguły kliniczne), z niezależnej oceny
trzech wariantów magazynu i z weryfikacji twierdzeń tego dokumentu w kodzie. Skrypty pomiarów powstały w sesji roboczej
i nie są w repozytorium; liczby w tym dokumencie mają podany sposób pomiaru.

## Czego nie sprawdzono

- Niczego nie uruchomiono w przeglądarce. Zachowanie monitora, Karty i strażnika opisano z kodu i z treści testów.
- Zachowania na prawdziwym telefonie (WebKit) i w powłoce `app.html`.
- Synchronizacji: czy zapis wizyty z lustrem może dotrzeć na drugie urządzenie przed notatkami dziennika (scenariusz
  duplikatów zmierzono tylko na czystych funkcjach).
- Co dzieje się z wpisami dziennika przy „Scal pacjentów”, „Usuń pacjenta”, w Koszu kartoteki i po wygaśnięciu
  znaczników usunięcia notatek.
- Ile notatek dziennika mają dziś prawdziwi pacjenci (limit 512 notatek przy imporcie jednej karty).
- Merytoryki progów, dawek i tekstów zaleceń — nie porównywano ich z ChPL.
- Monitora bisfosfonianów.
- Czy czytelne źródło `obesity_therapy.js` da się złożyć z wersji majowej i późniejszych zmian bez niespodzianek —
  sprawdzono mechanikę dowodu, nie wykonano odtworzenia.
- Czasu pracy. Szacunek: mniej niż GH w części obliczeń, porównywalnie w części zapisu i wygaszania; niepoparty
  pomiarem.

## Załącznik A — spis obliczeń i reguł modułu DocPro (52 pozycje)

Z = tylko w zminifikowanym kodzie, C = czytelna część pliku, D = delegowane do czytelnego modułu. Nazwy funkcji to
krótkie nazwy z artefaktu. Spis wykonano jednym przejściem i nie był weryfikowany drugim, niezależnym.

| Nr | Pozycja | Plik · funkcja | Kod |
|---|---|---|---|
| 1 | Katalog leków: 4 substancje, wiek minimalny, tabele zwiększania dawki, pominięta dawka, źródła | `obesity_therapy.js` · `C` | Z |
| 2 | BMI z pól formularza | `Y` | Z, kopia |
| 3 | Uwagi kwalifikacyjne: progi wieku, masy i BMI | `eligibility` | Z, częściowo zdublowane z `vilda_farmakoterapia.js` |
| 4–5 | Podział listy leków wg wieku; reguła „poza ChPL” z potwierdzeniem | `q`, `I` | Z |
| 6–8 | Tekst zaleceń, tekst do schowka, tabela dawkowania | `ye`, `pe`, `re`, `ue` | Z |
| 9 | Zdania o ocenie odpowiedzi | `RZ`, `RZL` | D → kryteria |
| 10 | Lek z ostatniej notatki lekowej | `ie` | Z, kopia (nr 51) |
| 11–12 | Opcje listy leku z dawkami i częstością; widoczność przycisku modułu | `fe`, `ne` | Z |
| 13 | Formaty liczb, procent ze znakiem, SDS | monitor · `F`, `it`, `at` | Z |
| 14 | BMI punktu, zapis z 1 miejscem po przecinku | `L` | Z, kopia |
| 15 | BMI-SDS (poniżej 18 lat, znana płeć) | `ut` | D → `VildaBmi.policz` |
| 16 | Płeć z formularza albo z sejfu | `ot`, `U` | Z |
| 17 | Odczyt i sprawdzanie dat | `H`, `K`, `A` | Z, kopia |
| 18 | Wiek w miesiącach, zapis „X l. Y mies.” | `D`, `ct` | Z, kopia |
| 19 | Sprawdzenie pól przy dodaniu (masa, wiek, wzrost, data z przyszłości) | `vt` | Z |
| 20 | Reguły cykli przy dodaniu, edycji, usunięciu | `Ck` | D → `VildaCykleLeczenia.sprawdz` |
| 21–22 | Edycja z zachowaniem identyfikatora, przeliczenie BMI, ostrzeżenia | `Ed`, `Eb` | Z |
| 23 | Kolejność punktów: po dacie, inaczej po wieku | `l`, `Eo` | Z, kopia `uporzadkuj` |
| 24 | Podział na cykle | `l` | D → `podziel` |
| 25–27 | Redukcja masy i BMI w % od Włączenia cyklu; wynik cyklu | `CyW`, `CyC` | Z |
| 28–29 | Czas cyklu; przerwa między cyklami | `CyC`, `CyG` | Z |
| 30 | Podpowiedź braku Włączenia | `l` | Z |
| 31–32 | Baner porządkowania wg kodów niezgodności; przydział wpisu do cyklu na żywo | `CyB`, `CyS` | Z, częściowo D |
| 33–36 | Lek z poprzedniego punktu; dopasowanie do listy; przypisanie leku punktom bez leku | `Eo`, `Eg`, `Eh`, `AssignDrug`, `f` | Z |
| 37–38 | Dzisiejsza data; zapasowy odczyt z sejfu | `Et`, `O` | Z |
| 39 | Dziennik: pacjent strony, wczytanie, zapis ze źródłem „gabinet” | `Dzp`, `Dzw`, `Dzz` | C, częściowo D |
| 40 | Skok z Karty: edytuj, dodaj ponownie, Włączenie | `obesityTherapyMonitorSkok` | C |
| 41 | Dawka z przecinkiem i podpowiedzi dawek | `Dwpl`, `Dwpodp` | C, częściowo D |
| 42 | Wzrost: odczyt, „Ostatni wzrost”, data pomiaru | `Hw`, `Hl`, `Hd` | C, częściowo D |
| 43 | Tablica kryteriów: 8 grup, okno 12 / 16 tygodni, kotwica, czas titracji, próg 5 / 4 % | kryteria · `CRITERIA` | Z |
| 44–47 | Rozpoznanie leku, wybór grupy, kryterium; kotwica okna; ocena; zdania | kryteria | Z |
| 48–50 | Tygodnie oceny, punkt oceny dziecka, BMI / data / wiek | kryteria, linie 2–99 | C, kopia |
| 51–52 | Propozycje punktów z notatek; zapis listy | `obesity_migration_assist.js` | Z, nieładowany |

## Załącznik B — pliki testów z klasyfikacją wstępną

BZ = bez zmian, PK = do przeniesienia na Kartę, WY = do wycofania przy wyłączeniu monitora, TXT = czyta dosłowny tekst
zminifikowanego pliku. Klasyfikacja na poziomie pliku, z nazw i tytułów testów.

Przeglądarkowe (`tests/e2e`, 63 pliki):

| Grupa | Pliki | Klasyfikacja |
|---|---|---|
| Monitor DocPro (7) | `otylosc-cykle-rata-1`, `-rata-2`, `-rata-4`, `-rata-4-modul`, `otylosc-edycja-punktu`, `otylosc-dziennik-monitor`, `home-docpro-readonly` | PK, potem WY; w 6a tryb edycji przełącznikiem testowym |
| Monitor i Karta w jednym pliku (4) | `otylosc-dawka`, `otylosc-wzrost-etap-1`, `-mobile`, `karta-otylosc-bez-punktu-wlaczenia` | podzielić: część monitora PK / WY, część Karty BZ |
| Skok Karta → DocPro (3) | `otylosc-skok-docpro`, `otylosc-skok-lifetime`, `home-workspace-b1-obesity-point` | WY w 6a (skok znika) |
| „Zalecenia” i kwalifikacja (2) | `otylosc-kryteria-chpl`, `farmakoterapia-modul` | BZ |
| Klasyczna Karta — panel i ocena (8) | `karta-leczenie`, `-mobile`, `-etap2`, `-etap2-mobile`, `-etap3`, `karta-otylosc-cykle-rata-3`, `-rata-4`, `kotwica-okna-chpl` | BZ; teksty o DocPro do zmiany w 6a |
| Klasyczna Karta — dziennik (2) | `otylosc-dziennik-karta`, `-mobile` | zmiana z DO2–DO3 |
| Karta w Gabinecie (6) | `home-leczenie-wybor-rodzaju`, `home-leczenie-wariant-a`, `-mobile`, `home-workspace-patient-b1`, `home-workspace-native-diary-lifetime`, `siatka-masa-bez-wzrostu` | BZ i rozbudowa od etapu 1 |
| Konsumenci projekcji (15) | „Postępy”, trajektoria, kursy, werdykty, porównanie, siatki, „Status”, statystyki Bazy, wzrost na stronie głównej | BZ; pojedyncze przypadki z DocPro do zmiany |
| Sesja i izolacja pacjenta (8) | `docpro-karty-zmiana-pacjenta`, `cel-wlasny-zapis`, `sesja-bez-cudzych-danych`, `powloka-panel-obcy-pacjent`, `powloka-moduly-przejecie`, `wyczysc-punkty-terapii`, `gh-kalkulator-zmiana-pacjenta`, `karta-rozpoznania` | BZ do etapu 3, potem przegląd (Karta pisze lustro) |
| Wzmianki uboczne (8) | — | BZ |

Jednostkowe (`tests/unit`, 71 plików):

| Grupa | Pliki | Klasyfikacja |
|---|---|---|
| Tekst monitora (7) | `monitor-otylosci-lek`, `monitor-otylosci-r6`, `otylosc-edycja-punktu`, `otylosc-skok`, `otylosc-skok-lifetime`, `bmi-karta-monitor`, `format-sds-zero` | TXT; wyrocznia etapu 2; logika PK, reszta WY |
| Tekst `obesity_therapy.js` (4) | `otylosc-dawka`, `kryteria-odpowiedzi-chpl`, `kotwica-okna-chpl`, `schowek-his-przyciski` | TXT; do przepięcia przy czytelnym źródle |
| Silniki przez API (10) | `cykle-leczenia` (76 testów), `farmakoterapia-kwalifikacja`, `baza-statystyki-otylosc`, `baza-statystyki-eksport`, `trajektoria-dziennik`, `otylosc-strona`, `werdykt-kursy-rata-6`, `werdykt-krotkie-okno-rata-7`, `postepy-doroslego-silnik`, `postepy-doroslego-cykle` | BZ |
| Dziennik (2) | `dziennik-otylosci`, `postepy-listy-dziennik` | zmiana z DO1–DO3 (reguła „Włączenie i Zakończenie — w DocPro”) |
| Klasyczna Karta — tekst `vilda_auth_ui.js` (5) | `karta-leczenie` (149 testów), `karta-otylosc-r6`, `otylosc-punkt-oceny`, `otylosc-siatki`, `status-dziennik` | TXT; BZ, dopóki panel się nie zmienia |
| Konsumenci z tekstem `vilda_auth_ui.js` (8) | „Postępy”, wydruk, werdykt, kontekst kliniczny, dane Karty w Gabinecie | TXT; BZ |
| Import, eksport, sesja (13) | `main-session-owned-sections`, `gh-obesity-owned-import`, `persist-writer-authority`, `sesja-glowna-lista-gh` i inne | BZ; przegląd w etapie 3 |
| Skok i notatki dziennika (5) | `ui-intents`, `skok-gh-rozgloszenie`, `notatki-pacjenta-integralnosc`, `global-search`, `sejf-odczyt-najnowszej` | zmiana w 6a / 6b |
| Strażnicy repozytorium (5) | `sw-precache-stron`, `bmi-straznik`, `piny-wersji`, `css-sformatowany`, `ui-intent-auth-integration` | BZ, aktualizacja liczb i wersji |
| Wzmianki uboczne (12) | — | BZ |
