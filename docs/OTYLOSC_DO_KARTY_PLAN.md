# Leczenie otyłości w Karcie pacjenta — plan przeniesienia z DocPro (P-OTYLOSC-DO-KARTY)

Stan na 2026-12-15: **plan do decyzji właściciela. Żaden etap zmieniający aplikację nie jest rozpoczęty, a ten
dokument niczego w aplikacji nie zmienia.** Z etapu 0 wykonano tylko wpisy R-11–R-13 w liście rozbieżności EDM i
pytanie prawne w instrukcji EDM § 5. Plan powstał na wzór `docs/GH_DO_KARTY_PLAN.md` (P-GH-DO-KARTY) i rozwija jego
etap 6 w części o otyłości.

Najpierw potrzebne są decyzje DO1–DO4 (magazyn danych, wpis poza wizytą, usuwanie, powiązanie wpisu z wizytą) oraz
DO13 i DO14 (kolejność wpisów z jednego dnia, przegląd istniejących danych). Od nich zależy kształt etapów 1 i 4–8.

Analizę i pomiary wykonano na `039e277f` (`audyt` z 2026-12-15, PWA 1.1.765). Późniejszy `c8da23f6` (#1287) nie
zmienia plików otyłości. Ustalenia pochodzą z kodu, dokumentacji i historii git oraz z uruchomienia produkcyjnych
funkcji i kodu sejfu na fikcyjnych danych, w kopii roboczej poza repozytorium. W przeglądarce uruchomiono tylko
prototyp przełącznika „tylko do odczytu” (etap 8a). Przed kodowaniem danego etapu pomiary trzeba powtórzyć na bieżącym
kodzie (sekcja „Czego nie sprawdzono”).

Powiązane dokumenty: `docs/GH_DO_KARTY_PLAN.md` (wzorzec; zasady, decyzje D1–D12, etap 6),
`docs/KARTA_LECZENIE_PLAN.md` (dzisiejsza karta otyłości „Przegląd | Wpisy | Analiza”; jego etap 4 i decyzja D5
dotyczą miejsca tej karty w Karcie w Gabinecie — etap 2 tego planu je zmienia), `docs/PATIENT_TREATMENT.md` (sekcja
„Leczenie” i rejestr modułów — etap 2 wymaga jego aktualizacji), `docs/clinical/EDM_AGENT_GUIDE.md` i
`docs/clinical/EDM_ROZBIEZNOSCI.md` (zasady dokumentacji medycznej; R-11–R-13 dopisane razem z tym planem),
`docs/PATIENT_VISITS.md` (wizyta, Kosz, #1120), `docs/SYNC_PRZYROSTOWA_PLAN.md` (wstrzymana kolejka E3-PR0),
`docs/ZRODLA_ARTEFAKTOW.md` (łatki artefaktów), `docs/clinical/ALGORITHMS.md` (P-OTYLOSC-CYKLE, P-OTYLOSC-WZROST,
P-OTYLOSC-DZIENNIK, P-POSTEPY-DZIENNIK, P-OTYLOSC-SKOK, P-OTYLOSC-LEK, P-OTYLOSC-DAWKA, P-CHPL, P-KOTWICA,
P-FARMAKOTERAPIA oraz wpisy konsumentów projekcji: P-TRAJEKTORIA-DZIENNIK, P-OTYLOSC-SIATKI, P-OTYLOSC-STRONA,
P-STATUS-DZIENNIK).

Oznaczenia: reguły cykli leczenia to R1–R9 (bez łącznika), rozbieżności EDM to R-01–R-13 (z łącznikiem). Warianty
magazynu danych to M1–M3, drogi czytelnego źródła to W1–W3 (jak w planie GH).

## Po co

Właściciel stopniowo rezygnuje z podstrony DocPro na rzecz Karty pacjenta. Leczenie GH / IGF-1 jest już prowadzone w
Karcie, a w DocPro jest tylko do odczytu (krok 5a planu GH, #1276). Leczenie otyłości jest następne: decyzja D3 planu
GH (2026-12-01) mówi, że do Karty przechodzą terapie prowadzone w czasie, a kierunek z 2026-12-14 — że DocPro ma
docelowo służyć tylko do liczenia i niczego nie zapisywać dla konkretnego pacjenta.

Dziś leczenie otyłości jednego pacjenta żyje w dwóch miejscach. Karta pokazuje przebieg, ocenę wg ChPL i dziennik
wpisów, ale dodać w niej można tylko Kontynuację, i tylko w trwającym cyklu. Włączenie, Zakończenie i zmianę leku
lekarz wpisuje w DocPro. Karta odsyła tam trzema przyciskami: „Włączenie w DocPro →” (gdy nie ma trwającego cyklu),
„Edytuj w DocPro →” (przy wpisie zmieniającym przebieg) i „Dodaj ponownie w DocPro →” (przy usuniętym wpisie tego
rodzaju). Pacjent bez żadnego wpisu nie ma w Karcie przycisku rozpoczęcia leczenia. Gdy ma notatkę o leku na otyłość,
Karta pokazuje kartę „Leczenie otyłości — lek (wg notatek)” z podpowiedzią, żeby Włączenie dodać w DocPro; bez takiej
notatki nie pokazuje nic.

Wniosek z analizy: to nie jest budowa modułu od zera, jak przy GH. Widok, ocena, dziennik i reguły cykli są już w
Karcie albo w czytelnym module wspólnym. Brakuje wpisu zdarzeń zmieniających przebieg leczenia, miejsca w rejestrze
modułów i kilku funkcji monitora. Przed pierwszym kodem trzeba jednak rozstrzygnąć dwie sprawy: dwa magazyny danych
(GH tego nie miał) i wpisy robione poza wizytą (w GH zakazane od 2026-12-07, R-01; w otyłości wprowadzone decyzją nr 2
z 2026-11-17/18).

## Najważniejsze ustalenia

1. **Źródłem prawdy o leczeniu otyłości jest już dziś dziennik** (notatki pacjenta), a nie lista w zapisie wizyty.
   Monitor DocPro u zapisanego pacjenta zapisuje do dziennika, a Karta, „Status”, „Postępy” i siatki czytają dziennik.
2. **Listy pacjentów czytają kopię.** Listy „Leczenie otyłości: aktualnie / kiedykolwiek / lek X” i oś czasu sejfu
   biorą listę punktów z jednego zapisu wizyty: tego, który został po raz pierwszy zapisany najpóźniej. Kopię odświeża
   dziś tylko zapis wizyty z DocPro.
3. **Trzy niezależne oceny wskazały ten sam wariant magazynu:** dziennik zostaje źródłem, a kopię w wizycie pisze
   Karta (M1) — z poprawkami, które ten plan przejmuje. To jedyny wariant, który nie odwraca żadnej zapisanej decyzji
   właściciela i w którym praca na dwóch urządzeniach nie niszczy źródła.
4. **Pomiary znalazły sześć usterek istniejących dziś**, niezależnych od przeniesienia (sekcja „Usterki istniejące
   dziś”). Dwie mogą już dotyczyć prawdziwych danych: zdublowane wpisy po pracy na dwóch urządzeniach i kolejność
   Zakończenia i Włączenia z tego samego dnia. Sprawdzić to może tylko właściciel, na własnym urządzeniu (DO14).
5. **Kolejność prac jest inna niż w GH:** najpierw uszczelnienie odczytu i kopii (etap 1, bez nowych funkcji), dopiero
   potem zapis z Karty. Poprawka odczytu musi być na wszystkich urządzeniach, zanim Karta pierwszy raz zapisze kopię.
6. **Monitora DocPro nie trzeba odtwarzać do czytelnego źródła.** Przełącznik „tylko do odczytu” mieści się w
   czytelnej części pliku (prototyp: 44 linie), a reguły cykli i zapis dziennika są już czytelne i przetestowane.

## Czym to przeniesienie różni się od GH

| Obszar | GH | Otyłość | Skutek dla planu |
|---|---|---|---|
| Magazyn danych | jeden: lista `ghTherapyPoints` w zapisie wizyty | dwa: lista `obesityTherapyPoints` w zapisie wizyty i dziennik w notatkach pacjenta | pierwsza decyzja (DO1) |
| Wpis poza wizytą | zakazany (R-01, 2026-12-07) | dziennik powstał właśnie po to (decyzja właściciela nr 2 z 2026-11-17/18) | wyjątek trzeba świadomie potwierdzić albo zmienić (DO2) |
| Usuwanie | punkt z bieżącej wizyty można usunąć; punkt z wcześniejszej dostaje unieważnienie z przyczyną, bez cofania (R-02) | „Usuń” bez przyczyny, z „Cofnij” i „Przywróć” | model do wyboru (DO3) |
| Równoległa praca na dwóch urządzeniach | późniejszy zapis tej samej wizyty wygrywa w całości — także lista punktów | każda wersja wpisu to osobna notatka; nic nie ginie, możliwy jest konflikt dwóch wersji, który rozstrzyga lekarz | powód, dla którego dziennik zostaje źródłem |
| Która wizyta jest „najnowsza” | wg dnia klinicznego (`VildaHomeVisitComparisonModel.latest`) | sejf liczy listy z wizyty zapisanej po raz pierwszy najpóźniej (`savedAtISO`) | reguła „nowa albo najpóźniej zapisana wizyta” (zasada 4, DO4) |
| Kalkulator dawki | duży, z programami lekowymi i opakowaniami | nie ma; dawka punktu to tekst, podpowiedzi z tabeli ChPL | nie ma odpowiednika etapu 3 GH; potrzebny katalog leków jako dane |
| Reguły i obliczenia | reguły punktów były już w czytelnym `vilda_gh_punkty.js`; obliczenia tylko w zminifikowanym kodzie (71 z 98 pozycji) | reguły cykli R1–R9 są w czytelnym `vilda_cykle_leczenia.js` (76 testów); 41 z 52 pozycji modułu DocPro tylko w zminifikowanym kodzie | mniej wyjmowania obliczeń |
| Data wpisu | punkt ma wiek, nie ma daty; „punkt wsteczny” to osobna funkcja | każdy nowy wpis ma własną datę (reguła R8); dawne punkty mogą jej nie mieć | wpis wsteczny to zwykły wpis z wcześniejszą datą |
| Widok w Karcie | panel tylko do odczytu, przebudowany | „Przegląd \| Wpisy \| Analiza” już jest; ocenę wg ChPL liczy tylko Karta | widok zostaje, dochodzą działania |
| Czytelne źródło | właściciel odnalazł pliki z 2026-07-07 | czytelnego przodka ma tylko `obesity_therapy.js`; monitor nigdy nie był czytelny | monitora nie odtwarzamy w całości (DO9) |
| Stan w DocPro | tylko do odczytu od 5a | pełna edycja; dodanie, poprawka i usunięcie punktu zapisują się od razu w dzienniku | potrzebny odpowiednik kroku 5a (etap 8a) |

## Stan dzisiejszy (zmierzony)

| Co | Wartość | Jak policzono |
|---|---|---|
| Skrypty `docpro.html` | 222 pliki, ok. 12,05 MB | lokalne `<script src>` i rozmiary plików |
| Skrypty `index.html` | 254 pliki, ok. 12,21 MB | jw. |
| Wspólne dla obu stron | 202 pliki, ok. 10,65 MB | część wspólna obu list |
| Znacznik tylko w `docpro.html` | 20 plików, ok. 1,40 MB; z tego otyłość: 2 pliki, 101 469 B | różnica list |
| Commity `audyt` wspominające otyłość | 56 z 3254 (od 2026-09-01: 55 z 1518) | `git log -i -E --grep='oty[łl]o\|obesity'` na `039e277f` |
| Pliki testów | 1095 jednostkowych, 904 przeglądarkowe | `tests/unit/*.test.mjs`, `tests/e2e/*.spec.mjs` |
| Pliki testów odwołujące się do plików albo API otyłości | 111 (45 jednostkowych, 48 przeglądarkowych, 18 pomocniczych i wzorców) | `grep -rlE` po pełnych nazwach `obesity_therapy`, `obesity_response_criteria`, `obesity_migration_assist`, `vilda_cykle_leczenia` i po API (`obesityTherapyPoints`, `VildaCykleLeczenia`, `VildaDziennikOtylosci`, `ObesityResponseCriteria`); załącznik B obejmuje więcej plików, dobranych także ręcznie |
| Budżet instalacji PWA | 600 z 600 żądań; 37,79 MB z 40 MB | replika rusztowania testu `tests/unit/sw-precache-stron.test.mjs` |
| Paczka interfejsu wizyt | 70 plików w 1 żądaniu, 3 590 938 B | `node tools/build-visit-ui-precache.mjs` (sama weryfikacja) |

MB = 1 000 000 bajtów.

Nazwy w tym dokumencie: **Karta** — zawsze Karta pacjenta; **Karta w Gabinecie** — Karta osadzona na stronie głównej
(„Przegląd › Leczenie”), **Karta w oknie** — ta sama sekcja w oknie, **klasyczna Karta** — starszy widok w
zminifikowanym `vilda_auth_ui.js`; **„Zalecenia”** — zakładka DocPro „💊 Zalecenia” (dobór leku, uwagi kwalifikacyjne,
tekst zaleceń); **monitor** — zakładka DocPro „📈 Monitorowanie leczenia” (tabela punktów, dodawanie, edycja); **wpis**
— jeden pomiar leczenia: Włączenie, Kontynuacja albo Zakończenie; **zdarzenie przebiegu** — wpis, od którego zależą
cykle i listy pacjentów: Włączenie, Zakończenie, zmiana leku i pierwszy wpis cyklu; **dziennik** — wpisy zapisane jako
notatki pacjenta; **lista w wizycie** — `obesityTherapyPoints` w zapisie wizyty; **lustro** — lista w wizycie będąca
kopią dziennika; **projekcja** — lista złożona przy odczycie z dziennika i listy w wizycie; **najpóźniej zapisana
wizyta** — zapis wizyty o najpóźniejszym `savedAtISO` (chwila pierwszego zapisu); z niego sejf liczy listy pacjentów;
**fakty list** — to, od czego zależą listy pacjentów: rodzaj i lek ostatniego punktu, leki wszystkich punktów,
istnienie jakiegokolwiek punktu.

### Moduł w DocPro

- **„Zalecenia”** (`obesity_therapy.js`, 32 956 B, w całości zminifikowany). Wybór substancji i preparatu (Wegovy,
  Saxenda, Mysimba, Mounjaro), lista podzielona wg wieku na „✅ Zgodne z ChPL” i „⚠️ Poza ChPL dla tego wieku”, uwagi
  kwalifikacyjne, tekst zaleceń dla pacjenta, „📋 Kopiuj zalecenia”, informacje o dawkowaniu i źródła. Czyta wiek, masę
  i wzrost z pól formularza. Niczego nie zapisuje dla pacjenta. Ten sam plik tworzy dwie rzeczy pokazywane na zakładce
  monitora: listę leków monitora i przycisk „Ustaw” przy podpowiedzi leku z notatek.
- **Monitor** (`obesity_therapy_monitor.js`, 68 513 B; linie 1–5 i 489–503 zminifikowane, linie 6–488 czytelne).
  Formularz punktu (wiek, masa, wzrost, lek, dawka, data), przyciski „Włączenie leczenia”, „Kontynuacja leczenia”,
  „Zakończenie leczenia”, „Uzupełnij z formularza”, podpowiedzi dawek. Tabela w blokach cykli ma 10 kolumn: „Rodzaj
  wizyty”, „Wiek”, „Masa (kg)”, „Wzrost (cm)”, „BMI”, „BMI-SDS”, „Dawka”, „Redukcja masy”, „Redukcja BMI”, „Akcje” (✎
  i ✕). Monitor pokazuje cykle i dopisek „(pacjent)” przy masie od pacjenta. Nie liczy dawki i nie wydaje oceny wg
  ChPL.
- Baner „Zapis wymaga uporządkowania.” ma przyciski dwóch rodzajów. Jedne po potwierdzeniu zmieniają zapis („Zmień …
  na Kontynuację”, „Usuń to Zakończenie”), inne tylko otwierają edycję („Edytuj wizytę …”, „Uzupełnij datę”, „Dopisz
  Zakończenie przed …”).
- Oba pliki ładuje tylko `docpro.html`. `obesity_migration_assist.js` (9 194 B) od 2026-07-05 nie ładuje żadna strona.
- Monitor nie sprawdza, czy jest wczytany pacjent. Bez pacjenta punkty zostają w formularzu. U wczytanego, zapisanego
  pacjenta, przy odblokowanym sejfie, dodanie, poprawka i usunięcie punktu zapisują się od razu w dzienniku (komunikat
  „Zapisano w dzienniku leczenia — wpis widać w Karcie pacjenta i na innych urządzeniach.”). Lista w wizycie zmienia
  się dopiero z zapisem wizyty: „Zapisz zmiany” (bez dostępu do Gabinetu polecenie nazywa się „Zapisz dane” — tej
  nazwy używają też komunikaty monitora), Ctrl+S albo „Zakończ wizytę”.
- Zapis do dziennika ma wyjątki. Trzy drogi zmieniają listę bez dziennika: naprawa z banera „Zmień … na Kontynuację”,
  „Ustaw” leku (po potwierdzeniu wpisuje lek wszystkim punktom bez leku) i funkcja `obesityTherapyMonitorSetPoints`.
  Dwie ostatnie omijają też reguły cykli. Czwarty przypadek: gdy dziennik nie jest jeszcze wczytany (pierwszy odczyt
  450–900 ms po wczytaniu pacjenta) albo odczyt się nie udał, zmiana zostaje tylko w formularzu, bez komunikatu. Przy
  konflikcie wersji albo błędzie zapisu monitor pokazuje komunikat, a zmiana też zostaje tylko w formularzu. Przy
  następnym odczycie dziennika monitor zastępuje listę formularza projekcją, więc taka zmiana może zniknąć (z kodu;
  nie sprawdzono w przeglądarce).
- W powłoce aplikacji w „Tylko odczyt” działania monitora blokuje `vilda_docpro_visit_guard.js` (7 pozycji otyłości na
  liście blokad; blokuje też pola formularza DocPro). Strażnik działa tylko przy włączonym nowym Gabinecie
  (`__VILDA_HOME_GABINET_PREVIEW__`), a bez wczytanego pacjenta niczego nie blokuje. W samodzielnie otwartym
  `docpro.html` tej blokady nie ma.

### Wspólne czytelne moduły

- `vilda_cykle_leczenia.js` (155 076 B, 2978 linii, ładowany na 8 stronach) niesie cztery API: `VildaCykleLeczenia`
  (reguły cykli R1–R9: `sprawdz`, `podziel`, `uporzadkuj`), `VildaDziennikOtylosci` (wpis ↔ notatka, składanie
  projekcji, plany zapisu), `VildaDziennikOtylosciUI` (sekcja „Wpisy” i okno wpisu w Karcie) i `VildaAdvDziennik`
  (wstawia pomiary z dziennika — od pacjenta i z gabinetu spoza wizyty — do „Poprzednich pomiarów” na stronie
  głównej).
- `obesity_response_criteria.js` (14 529 B, 8 stron): progi i okna oceny wg ChPL. Tablica `CRITERIA` (7 grup w 4
  lekach) i funkcja `evaluate` są w zminifikowanej linii 1; `punktOceny` i `tygodnieOceny` są czytelne.
- `vilda_farmakoterapia.js` (czytelny, 3 strony): drugi, niezależny silnik progów kwalifikacji; korzysta z niego tylko
  plan raportu (`vilda_raport_plan.js`).
- „Postępy” (`vilda_postepy_doroslego*.js`), werdykty trajektorii, siatki, „Status” i statystyki Bazy pacjentów
  czytają projekcję i nie są przedmiotem przeniesienia.

### Karta dziś

- Karta otyłości „Przegląd | Wpisy (N) | Analiza” (P-KARTA-LECZENIE, etap 2, #1017) powstaje w `vilda_auth_ui.js`
  (`Ob_dz`, `Ko_karta`) i w `vilda_cykle_leczenia.js`. To ten sam węzeł we wszystkich trzech prezentacjach Karty.
- **Dodać można tylko Kontynuację, i tylko gdy trwa cykl:** „+ Kontynuacja” otwiera okno „Nowy wpis leczenia —
  Kontynuacja” (data, masa ze źródłem „Gabinet” albo „Pacjent”, opcjonalny wzrost, dawka, komentarz). Lek jest tylko
  do odczytu: „Z ostatniego wpisu. Zmiana leku — w DocPro.” Wpis zapisuje się od razu, bez wizyty i bez wczytywania
  pacjenta — w każdej z trzech prezentacji. Bez trwającego cyklu przycisk jest nieaktywny, z ostrzeżeniem i
  przyciskiem „Włączenie w DocPro →”.
- „Popraw”, „Usuń”, „Cofnij” i „Przywróć” działają tylko dla Kontynuacji, która nie zmienia przebiegu leczenia. Wpisy
  zmieniające przebieg mają „Edytuj w DocPro →”, a usunięte wpisy tego rodzaju — „Dodaj ponownie w DocPro →”. „Wybierz
  wersję” (rozstrzygnięcie konfliktu dwóch wersji) działa dla każdego rodzaju wpisu.
- Granica „zmienia przebieg / nie zmienia” jest dziś tylko regułą interfejsu Karty (`zmianaPrzebiegu`, `wDocPro`).
  Reguły cykli i zapis dziennika w `vilda_cykle_leczenia.js` nie rozróżniają rodzajów wpisu: przyjmą Włączenie i
  Zakończenie tak samo jak Kontynuację.
- **Otyłości nie ma w rejestrze modułów leczenia.** Rejestr `therapyModules` w `vilda_patient_treatment_ui.js` ma dwa
  wpisy: GH i „Inne leczenie”. W Karcie w Gabinecie i w Karcie w oknie karta otyłości trafia do zakładki „Leczenie”
  jako gotowy panel (`legacyPanels`), do bloku pod treścią wybranego leczenia, poza przełącznikiem leczeń. Blok nie ma
  widocznego nagłówka — „Monitorowanie leczenia” to tylko jego etykieta dla czytnika ekranu. W klasycznej Karcie karta
  otyłości stoi bezpośrednio w zakładce „Leczenie”.
- W oknie „Wybierz rodzaj leczenia” (pokazuje się, gdy dostępne są co najmniej dwa moduły) jedyną drogą dla otyłości
  jest „Inne leczenie” — ręczny epizod, niepowiązany z wpisami leczenia. Na liście leczeń może więc stać ręczny epizod
  nazwany „Leczenie otyłości”, a niżej prawdziwa karta monitorowania.
- Klasyczna Karta nadal bywa pokazywana (starsza wersja aplikacji w pamięci urządzenia, praca bez PRO albo poza
  powłoką, wyjątki nawigacji).

### Dane: dwa magazyny

1. **Lista w wizycie** — tablica `obesityTherapyPoints` w zapisie wizyty. Dawny punkt ma identyfikator, rodzaj, wiek,
   masę, wzrost, BMI, lek, substancję, dawkę i datę; nie ma historii zmian, źródła pomiaru ani chwili zapisu. Punkt
   lustra (zapisany z projekcji) niesie dodatkowo źródło masy i wzrostu, komentarz i pole `dziennik` (identyfikator
   wpisu i wersji, znacznik konfliktu). W jednej liście mogą stać punkty obu rodzajów.
2. **Dziennik** (P-OTYLOSC-DZIENNIK; w `audyt` od 2026-11-19, #997) — notatki pacjenta kategorii `leczenie-otylosci`.
   Każda **wersja** wpisu to osobna notatka zapisana raz (`savePatientNoteOnce`). Wpis ma stały identyfikator, źródło
   masy i wzrostu („gabinet” albo „pacjent”) i komentarz; wersja ma chwilę zapisu i rodzaj urządzenia. Poprawka to
   nowa wersja, usunięcie to wersja „wycofana”, dwie równoległe poprawki dają konflikt, który rozstrzyga lekarz. Wpis
   nie jest powiązany z żadną wizytą. Wersje przeniesione z dawnych punktów nie mają chwili ani urządzenia — tylko
   chwilę przeniesienia na notatce.

Jak to dziś działa razem (z kodu):

- Przy odczycie oba magazyny składa `VildaDziennikOtylosci.zloz(notatki, lista w wizycie)`. Punkt z listy wchodzi do
  projekcji tylko wtedy, gdy nie ma go w dzienniku. Pierwszy zapis w dzienniku przenosi do niego dawne punkty — poza
  punktami bez masy albo bez rodzaju, które zostają tylko w liście wizyty. Punkt o nieznanym rodzaju nie pokazuje się
  w projekcji.
- Monitor DocPro u zapisanego pacjenta (sejf odblokowany, karta należy do pacjenta) pracuje na dzienniku: pokazuje
  projekcję, zmiany zapisuje jako wersje wpisu, a przy zapisie wizyty utrwala w niej **lustro**. Nie przywraca
  usuniętych wpisów i nie rozstrzyga konfliktów — to robi tylko Karta.
- **Projekcję czytają:** karta leczenia, „Status”, siatki, „Postępy”, werdykty i statystyki Bazy pacjentów; „Historia”
  — tylko u pacjenta, który ma wpisy dziennika.
- **Samą listę z zapisu wizyty czytają:** sejf (listy pacjentów „Reguła: otyłość · … · aktualnie leczeni /
  kiedykolwiek leczeni”, lista wg nazwy leku, oś czasu), porównanie kliniczne dwóch wizyt
  (`vilda_home_comparison_clinical.js`), trajektoria na stronach wzrostu (`growth-basic-module.js`,
  `vilda_advanced_growth.js`), opis leczenia na karcie Startu (`vilda_home_patient.js`), sekcja Startu „Monitorowanie
  w ostatniej zapisanej wizycie” (`vilda_home_visit_projection.js`) oraz kompletność karty i licznik w Bazie
  (`vilda_patients_list.js`).
- **Który zapis wizyty czyta sejf.** Listy pacjentów i oś czasu biorą listę z zapisu o najpóźniejszym `savedAtISO`,
  czyli z wizyty, którą po raz pierwszy zapisano najpóźniej (`vilda_vault.js:15508`, `:15826–15830`). To nie zawsze
  wizyta najnowsza klinicznie ani ostatnio poprawiana: poprawka wizyty zapisuje w tym samym wierszu i zachowuje
  `savedAtISO` (`vilda_vault.js:12870`, `vilda_data_import_export.js:1519`).
- **Od czego zależą listy.** „Aktualnie leczeni” — od rodzaju i leku ostatniego punktu. „Kiedykolwiek lek X” i lista
  wg nazwy leku — od tekstu leku albo substancji dowolnego punktu (i od notatek). „Kiedykolwiek leczeni” — od
  istnienia jakiegokolwiek punktu.
- **Kto dziś zmienia listę w wizycie:** zapis wizyty z dowolnej strony (przenosi listę z formularza), monitor DocPro
  (lustro), Szybka ścieżka (`retainPatientFacts` kopiuje listę z poprzedniej wizyty do pustej), nowa wizyta
  (dziedziczy listę ostatniej wizyty wg dnia klinicznego) i „Scal pacjentów”.
- Właściciel 2026-11-19 wybrał wariant „bez zmiany sejfu”: listy liczone z listy w wizycie, w Karcie „Popraw” i „Usuń”
  tylko przy Kontynuacji, a Włączenie i Zakończenie poprawia się w DocPro. Dlatego zdarzenia przebiegu zostały w
  DocPro, który jako jedyny odświeża lustro.
- Jedno kliknięcie w monitorze zapisuje wpis w dzienniku. Lustro to osobna czynność lekarza — zapis wizyty.

### Usterki istniejące dziś (zmierzone)

Pomiary wykonano na produkcyjnych funkcjach i kodzie sejfu, na fikcyjnych danych. Usterki nie zależą od przeniesienia;
etap 1 usuwa te, które da się usunąć bez nowej funkcji.

| Nr | Usterka | Skutek | Gdzie w planie |
|---|---|---|---|
| U1 | Lustro dociera przed notatkami: urządzenie ma zapis wizyty z lustrem, a nie ma jeszcze notatek dziennika. Punkty lustra są brane za dawne punkty i przy pierwszym zapisie przenoszone do dziennika jako nowe wpisy | pomiar: 5 punktów zamiast 3, źródło „pacjent” zamienione na „gabinet”, niezgodność „dwa Włączenia w cyklu” | etap 1; DO14 |
| U2 | Kolejność wpisów z tą samą datą zależy od kolejności notatek, a sejf oddaje notatki od najnowszej (`vilda_cykle_leczenia.js:197`) | Zakończenie i Włączenie jednego dnia (zmiana leku) mogą złożyć się w jeden cykl z niezgodnością „dwa Włączenia” albo „zmiana substancji” | etap 1; DO13 (zmiana kliniczna) |
| U3 | Zmiana zapisana w starszej, edytowanej wizycie nie trafia do list pacjentów, bo sejf czyta najpóźniej zapisaną wizytę | lista pacjentów pokazuje stan sprzed zmiany | zasada 4; etap 4 |
| U4 | Wizyta z lustrem trafia do Kosza; wpis dziennika zostaje | Karta pokazuje leczenie „zakończone”, lista pacjentów — „trwa”; przywrócenie wizyty z Kosza przywraca stare lustro | etap 4 (żółta linia); DO4 |
| U5 | Usunięcie notatki wersji na poziomie sejfu po cichu cofa wpis do poprzedniej wartości. Interfejs notatek ukrywa wpisy dziennika, ale starsza wersja aplikacji pokazuje je jak zwykłe notatki | wpis wraca do starej treści bez żadnego śladu | etap 1 (widoczny stan zamiast cichego cofnięcia) |
| U6 | Monitor: trzy drogi zmieniają listę bez dziennika, czwarta gubi zapis, gdy dziennik nie jest wczytany | zmiana istnieje tylko w formularzu jednej wizyty i może zniknąć przy następnym odczycie | etap 8a; R-13 |

### Czego brakuje w Karcie

| Funkcja w DocPro | W Karcie dziś |
|---|---|
| „Włączenie leczenia” (nowy cykl), także pierwsze i z datą wsteczną | nie ma — tylko „Włączenie w DocPro →”; okno wpisu ma na stałe rodzaj „Kontynuacja” |
| „Zakończenie leczenia” | nie ma |
| Zmiana leku | nie ma — lek w oknie wpisu jest tylko do odczytu; Karta nie ma katalogu leków |
| „Kontynuacja leczenia” | jest („+ Kontynuacja”), tylko w trwającym cyklu |
| Poprawka i usunięcie wpisu | tylko Kontynuacja bez zmiany przebiegu |
| Pacjent bez żadnego wpisu: rozpoczęcie leczenia | nie ma przycisku; sekcja „Wpisy” w ogóle nie powstaje. Z notatką o leku — karta „wg notatek” z odesłaniem do DocPro |
| Pomiar z bieżącej wizyty („Uzupełnij z formularza”) | nie ma — okno wpisu nie czyta wizyty |
| Wybór leku z listy i podpowiedzi dawek wg ChPL | nie ma — dawka podpowiadana tylko z ostatniego wpisu |
| Pytanie potwierdzające przy zmianie przebiegu; wybór „cykl bez Włączenia” | reguły zwracają pytanie, ale okno w Karcie go nie obsługuje |
| Sprawdzenie reguł cykli przy przywracaniu wpisu | „Przywróć” nie woła reguł cykli (dziś dotyczy tylko Kontynuacji) |
| Baner „Zapis wymaga uporządkowania.” z naprawą | komunikat i wstrzymana ocena; naprawa w DocPro |
| Tabela z kolumnami „Wiek”, „BMI-SDS”, „Redukcja masy”, „Redukcja BMI” na wiersz | częściowo — „Wpisy” mają datę, dawkę, masę, wzrost, BMI, komentarz |
| Podpowiedź leku z notatek („Ustaw”) | nie ma |
| „Zalecenia”: dobór leku, uwagi kwalifikacyjne, tekst zaleceń, kopiowanie | nie ma |
| Ocena wg ChPL, wykres dawki, wybór źródła siatek, wybór wersji, przywracanie usuniętych wpisów | **tylko w Karcie** |

## Sprawa do rozstrzygnięcia przed kodem: dwa magazyny i wpis poza wizytą

Plan GH zapisał: „Otyłość ma dziś dwa magazyny (punkty wizyty i notatki z Karty) — przed przeniesieniem trzeba osobno
zdecydować, jak je scalić.” Zderzają się tu trzy zapisane decyzje właściciela:

- 2026-11-17/18 (nr 2; `ALGORITHMS.md`, P-OTYLOSC-DZIENNIK, pierwszy akapit): masa przysłana przez pacjenta albo
  rodzica po wizycie „nie może być nową wersją ostatniej wizyty” — monitorowanie leczenia otyłości ma być oddzielone
  od wizyt w gabinecie;
- 2026-11-19: listy pacjentów „bez zmiany sejfu”, czyli liczone z listy w wizycie; w Karcie „Popraw” i „Usuń” tylko
  przy Kontynuacji, a Włączenie i Zakończenie poprawia się w DocPro;
- 2026-12-07 (R-01, instrukcja EDM § 2 pkt 1): punkty GH zmienia się tylko w rozpoczętej albo edytowanej wizycie, a
  „nowa funkcja zmieniająca zapisane dane pacjenta też działa w otwartej wizycie, chyba że właściciel zdecyduje
  inaczej”.

Rozważone warianty magazynu:

| Wariant | Na czym polega | Co spełnia | Czego wymaga albo co łamie | Oceny (0–10) |
|---|---|---|---|---|
| **M1 — dziennik źródłem, lista w wizycie lustrem** (propozycja) | Wszystkie wpisy zapisuje Karta do dziennika. Zdarzenia przebiegu wpisuje się tylko w otwartej wizycie w Karcie w Gabinecie. Kontynuacja z masą od pacjenta zostaje poza wizytą. Lustro w wizycie pisze Karta. | decyzję nr 2 w części o masie od pacjenta; „bez zmiany sejfu”; R-01 dla zdarzeń przebiegu; istniejące dane i widoki bez migracji | zapisanego wyjątku od R-01 dla pomiaru od pacjenta i od zasady 3 planu GH; zawęża drugie zdanie decyzji nr 2 (zdarzenia przebiegu wymagają wizyty); jednego, pilnowanego miejsca pisania lustra | 7 / 7 / 7 |
| M2 — wszystko w wizycie, jak GH | Jedynym magazynem jest lista w wizycie; dziennik zostaje wygaszony. | zasadę 3 planu GH dosłownie; R-01 bez wyjątku | zmiany decyzji nr 2 (pomiar od pacjenta musiałby być wizytą, np. „Poradą zdalną”); przeniesienia dziennika z powrotem do wizyt; źródło ginie przy równoległym zapisie tej samej wizyty | 4,5 / 3 / 3 |
| M3 — dwa magazyny o rozłącznych rolach | Zdarzenia przebiegu i pomiary z gabinetu są punktami wizyty jak w GH; dziennik przyjmuje tylko pomiary od pacjenta. | decyzję nr 2 w części o masie od pacjenta; R-01; brak lustra | odwrócenia tego, co działa od 2026-11-19 (#997: monitor zapisuje do dziennika każdy punkt); dwóch modeli poprawiania w jednej tabeli; najważniejsze wpisy trafiają do słabiej chronionego magazynu | 5,5 / 4 / 4,5 |

Trzy warianty opracowano niezależnie, a trzy niezależne oceny porównały je z trzech stron: zasad dokumentacji i
zapisanych decyzji, integralności danych przy pracy na kilku urządzeniach oraz pracy lekarza i kosztu. Wszystkie trzy
wskazały M1 z poprawkami. Rozstrzygnęły pomiary:

- **Dwa urządzenia, ta sama wizyta.** Przy zwykłym zapisie i synchronizacji późniejszy zapis tej samej wizyty wygrywa
  w całości; listy punktów sejf scala tylko po „Scal pacjentów”. Pomiar: Zakończenie dopisane na urządzeniu A znika po
  późniejszej poprawce tej samej wizyty na urządzeniu B. W M2 i M3 ginie wtedy źródło, a lista pacjentów dalej
  pokazuje, że leczenie trwa. W M1 ginie tylko kopia — wpis zostaje w dzienniku i projekcja jest pełna.
- **Poprawka wizyty zapisuje w tym samym wierszu.** „Edytuj wizytę” zapisuje przez `updateSnapshotPayload`: rośnie
  rewizja, a wersji sprzed poprawki nie ma (`docs/PATIENT_VISITS.md`, opis tej funkcji). W dzienniku każda wersja
  wpisu jest osobną notatką zapisaną raz. Przeniesienie zdarzeń przebiegu do listy wizyty (M2, M3) byłoby krokiem
  wstecz wobec instrukcji EDM § 2 pkt 6.
- **M2 wymaga zmiany decyzji nr 2** i przeniesienia dziennika z powrotem do wizyt. W pomiarze takie przeniesienie gubi
  pola (zapisane BMI punktu bez wzrostu, pola nieznane). Szacunek autora wariantu: 1,5–2 razy praca GH.
- **M2 i M3 nie znoszą starszej wersji aplikacji.** Po przełączeniu żadne urządzenie ze starszą wersją nie mogłoby
  niczego zapisać, a blokady starszych wersji w aplikacji nie ma (`docs/PATIENT_VISITS.md`, „Zgodność i wycofanie”).
  M1 nie zmienia formatu danych, więc każdy etap do 8a cofa jeden mały PR.
- **M1 w kształcie z pierwszego szkicu miał błąd.** Szkic zakładał, że zapis każdej edytowanej wizyty odświeża listy
  pacjentów. Nie odświeża, jeśli nie jest to najpóźniej zapisana wizyta (U3). Stąd zasada 4 i kolejność etapów.

Propozycja wykonawcy: **M1 z poprawkami** (zasady i etapy niżej). Uzasadnienie w skrócie:

- Dziennik jest źródłem prawdy już dziś. M1 nie zmienia kształtu danych ani sejfu i nie wymaga migracji.
- Podział „zdarzenie przebiegu / zwykła Kontynuacja” już istnieje w kodzie (`zmianaPrzebiegu`). Dziś decyduje, co
  wolno poprawić w Karcie, a co odsyła do DocPro. Po przeniesieniu ta sama granica decyduje, co wymaga otwartej
  wizyty.
- Listy pacjentów zależą od zdarzeń przebiegu. Jeżeli takie zdarzenia powstają wyłącznie w nowej albo najpóźniej
  zapisanej wizycie, jej zapis niesie świeże lustro i listy są aktualne bez zmiany sejfu. Kontynuacja wpisana poza
  wizytą list nie zmienia.
- Kolejność zapisu jest bezpieczna: najpierw wpis w dzienniku, potem lustro i zapis wizyty. Gdy zapis wizyty się nie
  uda, wpis nie ginie; nieaktualne są najwyżej listy pacjentów, a Karta to pokazuje.

Zasada 3 planu GH brzmi: „Bez drugiego magazynu. Nie powielamy rozwiązania z otyłości, gdzie wpisy z Karty są osobnymi
notatkami scalanymi z punktami wizyty.” Została napisana dla GH. M1 zostawia dla otyłości właśnie ten układ, więc
zasady 3 nie spełnia dosłownie. Zmienia tyle, że jest jedno źródło prawdy i jedna droga zapisu, a listy w wizycie nikt
nie edytuje. **To świadome odstępstwo, do potwierdzenia w DO1.** Jego koniec to etap 9: listy pacjentów czytają
dziennik, a lustro znika.

### Co ten plan robi z zapisanymi decyzjami

| Decyzja właściciela | Co mówi | W tym planie |
|---|---|---|
| 2026-11-17/18, nr 2 | masa od pacjenta nie może być nową wersją ostatniej wizyty; monitorowanie oddzielone od wizyt | **zostaje** dla pomiaru od pacjenta; **zawężona**: zdarzenia przebiegu wymagają otwartej wizyty (DO2) |
| 2026-11-17/18, nr 1 | poprawka to nowa wersja; usunięcie można cofnąć; przy konflikcie lekarz wybiera wersję | **zostaje**; do decyzji, czy cofanie obejmuje unieważnione zdarzenia przebiegu (DO3) |
| 2026-11-19, „bez zmiany sejfu” | listy pacjentów z listy w wizycie | **zostaje**; etap 9 zmieniłby ją osobną decyzją (DO1) |
| 2026-11-19, podział Karta – DocPro | w Karcie „Popraw” i „Usuń” tylko przy Kontynuacji; Włączenie i Zakończenie poprawia się w DocPro | **zmieniona** w etapach 5, 6 i 8a — wymaga wyraźnego potwierdzenia (DO1) |
| 2026-11-19, P-OTYLOSC-SKOK | przyciski „Edytuj / Dodaj ponownie / Włączenie w DocPro →”, okno „Nowy pomiar / Odtwórz zapis”, komunikat o listach po „Zapisz dane” | **zmieniona** w 8a (skok znika); komunikat o listach ma kontynuację — żółta linia w Karcie (DO11) |
| 2026-12-01, D3 planu GH | terapie prowadzone w czasie przechodzą do Karty | **wykonywana** |
| 2026-12-01, D2 planu GH | bez wczytanego pacjenta zostaje sam kalkulator; punkty leczenia tylko w Karcie | **przyjęta przez analogię** w 8a — do potwierdzenia (DO11) |
| 2026-12-01, D5, D8, D10, D12 planu GH | dowód równoważności; stałe 1:1 do plików danych; paczka interfejsu wizyt; tabele bez scalania | **przyjęte przez analogię** — do potwierdzenia (DO9, DO10) |
| 2026-12-07, R-01 (instrukcja EDM § 2 pkt 1) | zmiany zapisanych danych tylko w otwartej wizycie, chyba że właściciel zdecyduje inaczej | **zostaje** dla zdarzeń przebiegu; **zapisany wyjątek** dla pomiaru od pacjenta (DO2, R-11) |
| 2026-12-07/08, R-02 i decyzje A–F (P-GH-UNIEWAZNIENIE) | punkt z wcześniejszej wizyty: unieważnienie z przyczyną, bez cofania (B); Kosz wizyty przywraca punkt (C) | dotyczą punktów GH; **do decyzji**, czy i jak obejmują wpisy otyłości (DO3, DO4, R-12) |
| 2026-12-12, decyzje O 1–8 (P-GH-NOTATKI-COFNIECIE) | po nieudanym zapisie listy punktów GH notatka o unieważnieniu jest cofana | **świadoma różnica**: wpis otyłości po nieudanym zapisie wizyty zostaje (DO4) |
| 2026-12-13, „Pierwszy krok 5b” | odbiornik `vilda:gh-jump` do własnego pliku w pierwszym PR etapu 5b GH | **zostaje**; kolejność wobec 8b — sekcja „Zależności” |
| 2026-12-14, kierunek | DocPro tylko do liczenia | **wykonywana** w 8a i 8b |
| 2026-12-14, instrukcja EDM § 2 pkt 12 | „Zapisz zmiany” zapisuje tylko tę samą, jawnie rozpoczętą albo edytowaną wizytę | **zostaje**; lustro i zapis wizyty idą przez dotychczasowy moduł wizyty |
| 2026-11-19, D5 planu P-KARTA-LECZENIE | karty leczenia w bloku „Monitorowanie leczenia” karty B1 | **zmieniona** w etapie 2 (własna sekcja, jak GH po D9) — do potwierdzenia (DO7) |
| Zasada 3 planu GH | bez drugiego magazynu | **zapisany wyjątek** do etapu 9 (DO1) |

## Zasady docelowe (propozycja)

1. **Jedno miejsce wpisu: Karta pacjenta.** DocPro niczego nie zapisuje dla pacjenta (kierunek z 2026-12-14).
2. **Jedno źródło prawdy: dziennik.** Lista w wizycie jest lustrem — kopią dla list pacjentów, pisaną jedną funkcją;
   nikt jej nie edytuje. Widoki kliniczne czytają projekcję.
3. **Zdarzenia przebiegu tylko w otwartej wizycie**, w Karcie w Gabinecie: Włączenie, Zakończenie, zmiana leku,
   pierwszy wpis cyklu oraz ich poprawki i unieważnienia. Pilnuje tego sejf (oznaczenie wizyty na notatce), a nie sam
   przycisk.
4. **Tylko w nowej albo najpóźniej zapisanej wizycie.** W starszej edytowanej wizycie Karta nie przyjmuje zdarzeń
   przebiegu i nie odświeża lustra — taki zapis nie dotarłby do list pacjentów.
5. **Pomiar od pacjenta poza wizytą to zapisany wyjątek** (decyzja nr 2 z 2026-11-17/18): Kontynuacja ze źródłem
   „Pacjent”, bez zmiany leku. Ma systemową chwilę zapisu, własną datę pomiaru i źródło. Nigdy nie wywołuje zapisu
   wizyty.
6. **Jedna droga zapisu:** `VildaCykleLeczenia.sprawdz` (reguły cykli R1–R9) → plan `VildaDziennikOtylosci` → zapis.
   Żadna droga nie omija reguł cykli ani dziennika.
7. **Bez zmiany sejfu i bez zmiany dotychczasowych pól.** Nowe pola wpisu (oznaczenie wizyty, przyczyna unieważnienia)
   są tylko dodatkowe i wchodzą dopiero po decyzjach DO3 i DO4. Bez nowej wartości operacji — starsza wersja aplikacji
   musi dalej czytać każdą notatkę.
8. **Nic nie znika.** Poprawka to nowa wersja wpisu. Usunięcie to wersja „wycofana”, widoczna na liście. Plan nie
   dodaje żadnej drogi trwałego usuwania.
9. **Rozjazd jest widoczny.** Gdy listy pacjentów mogą nie zgadzać się z dziennikiem, Karta mówi to wprost.
10. **Czytnik przed pisarzem.** Poprawka odczytu jest na wszystkich urządzeniach, zanim Karta zacznie pisać lustro. W
    każdym etapie lustro składa jedna, wspólna funkcja.
11. **Rejestr modułów leczenia:** „Leczenie otyłości” jest kolejnym wpisem rejestru, z własną sekcją na liście leczeń.
12. **Ładowanie na żądanie** (zasada 7 planu GH) **i paczka interfejsu wizyt** dla nowych plików (decyzja D10 planu
    GH).
13. **Żadnego wzoru z domysłu.** Logikę z kodu zminifikowanego przenosi się 1:1, z testem porównującym wynik z obecnym
    kodem. Progi, dawki i listy leków są danymi z polem źródła (`AGENTS.md` § 2–3, decyzja D8 planu GH).
14. **Wygaszanie jak w GH:** najpierw DocPro tylko do odczytu, z drogą cofnięcia jednym małym PR; usunięcie po co
    najmniej 2 tygodniach pracy bez zgłoszeń i na słowo właściciela.
15. **Makieta przed kodem** (komputer i telefon) w każdym etapie zmieniającym układ; sekcja „Dokumentacja medyczna
    (EDM)” w każdym PR zmieniającym zapis; pełna regresja przed scaleniem.

## Etapy

| Etap | Zakres | Klasyfikacja zmiany | Zależności |
|---|---|---|---|
| 0 | Decyzje właściciela; wpisy R-11–R-13 i pytanie prawne (zrobione); reguła CI dla otyłości; pytanie o folder źródeł | brak (dokumenty i narzędzia testów) | ten plan |
| 1 | Uszczelnienie odczytu i lustra, bez nowych funkcji dla lekarza: raport stanu danych, punkt lustra nie jest dawnym punktem, powtórki pokazane lekarzowi, kolejność wpisów z jednego dnia, widoczny stan po usunięciu notatki, testy kilku urządzeń | funkcjonalna (odczyt i przenoszenie dawnych punktów); reguła kolejności — kliniczna | DO1, DO13, DO14 |
| 2 | „Leczenie otyłości” w rejestrze modułów: pozycja w oknie „Wybierz rodzaj leczenia”, pozycja na liście leczeń, własna sekcja z dzisiejszą kartą; przejścia do DocPro zostają | brak — bez zmiany zapisu i obliczeń; makieta | DO7 |
| 3 | Przygotowanie: testy zamrażające zachowanie monitora i „Zaleceń”; katalog leków i tabele dawek jako dane; czytelne funkcje wiersza tabeli i sprawdzania wpisu | testy; refaktoryzacja 1:1 z testem różnicowym | DO9, DO10 |
| 4 | Karta pisze lustro: projekcja wstawiana do otwieranej wizyty, Kontynuacja z pomiarem wizyty, żółta linia „listy pacjentów zobaczą zmianę…”, oznaczenie wizyty na wpisie | funkcjonalna (zapis); makieta | po 1 — na wszystkich urządzeniach; DO1, DO2, DO4, DO5, DO6 |
| 5 | Zdarzenia przebiegu w Karcie w otwartej wizycie: Włączenie (także pierwsze i z datą wsteczną), Zakończenie, zmiana leku | funkcjonalna: te same reguły R1–R9; makieta | po 2, 3 i 4; DO2, DO4, DO13, DO15 |
| 6 | Poprawianie i unieważnianie każdego rodzaju wpisu; naprawa zapisu „wymaga uporządkowania”; cykl bez Włączenia | funkcjonalna; makieta | po 5; DO3, DO4, DO15 |
| 7 | Tabela wpisów w blokach cykli z kolumnami monitora; podpowiedź leku z notatek | refaktoryzacja z testem różnicowym; makieta | po 3; DO8 |
| 8a | Otyłość w DocPro tylko do odczytu; przyciski „… w DocPro →” w Karcie zastąpione działaniami w Karcie | funkcjonalna (wyłączenie zapisu w DocPro) | po 5 i 6 oraz po co najmniej 2 tygodniach pracy w Karcie; DO6, DO8, DO11 |
| 8b | Monitor znika z DocPro; „Zalecenia” zostają narzędziem bez zapisu; porządki | brak | co najmniej 2 tygodnie po 8a, na słowo właściciela |
| 9 | Kierunek, osobna decyzja: listy pacjentów i oś czasu liczone z dziennika; lustro znika | zmiana sejfu | zmiana decyzji z 2026-11-19 (DO1) |

Każdy etap to osobny PR (albo kilka) do `audyt`. Etapy 1, 2 i 3 są od siebie niezależne i mogą iść równolegle; etap 7
może iść równolegle z 4–6. Bisfosfoniany są poza tym planem — osobna ocena po 8a (sekcja „Zależności”).

Między etapem 5 i 8a wszystkie rodzaje wpisu są dostępne i w Karcie, i w DocPro. U wczytanego, zapisanego pacjenta oba
miejsca piszą wtedy tą samą drogą (dziennik i te same reguły cykli); monitor zachowuje swoje wyjątki (U6) do 8a.

### Etap 0 — warunki wstępne

- **Decyzje.** Pierwsze: DO1–DO4, DO13 i DO14. Przed makietami etapów 2, 4 i 5: DO5–DO7 i DO15. Przed 8a: DO8 i DO11.
- **Dokumenty EDM.** Wpisy R-11, R-12 i R-13 w `docs/clinical/EDM_ROZBIEZNOSCI.md` oraz pytanie prawne w instrukcji
  EDM § 5 są dopisane razem z tym planem. Gdy właściciel podejmie decyzje DO2–DO4, trzeba dopisać je z datą do
  instrukcji EDM § 2 (wymóg § 4 pkt 5) i zmienić statusy R-11–R-13.
- **Reguła CI:** zmiana plików otyłości uruchamia w PR wybrane scenariusze otyłości (odpowiednik reguły
  `SIATKA_KALKULATORA_GH` w `tests/support/odlamki-e2e.mjs`). Dziś lista podstawowa PR nie zawiera żadnego testu
  przeglądarkowego otyłości. Reguła ma wejść przed pierwszym PR z kodem.
- **Pytanie o folder źródeł** z lipca 2026 (DO9).

### Etap 1 — uszczelnienie odczytu i lustra

Etap nie dodaje przycisków ani nowego zapisu z Karty. Usuwa usterki U1, U2 i U5 i przygotowuje grunt pod etap 4.
Zakres:

1. **Raport stanu danych** (DO14). Małe narzędzie tylko do odczytu, uruchamiane przez właściciela na własnym
   urządzeniu. Liczy: pary wpisów powstałe z U1, listy wizyt z punktami o identyfikatorach dziennika bez pola
   `dziennik`, pacjentów z niezgodnością po zmianie leku jednego dnia (U2), dawne punkty bez masy albo rodzaju, liczbę
   notatek na kartę wobec limitu importu. Wynik to liczby, bez danych pacjentów. Agent nie odblokowuje sejfu i nie
   ogląda danych (`AGENTS.md` § 4). Niczego nie naprawia — sposób naprawy zatwierdza właściciel.
2. **Punkt lustra nie jest dawnym punktem** (U1). Punkt listy wizyty z polem `dziennik.entryId` albo z identyfikatorem
   w postaci wpisu dziennika (`otyl-…`) lub wpisu przeniesionego (`otylm-…`) nigdy nie trafia do przenoszenia dawnych
   punktów. Drugi warunek obejmuje lustra zapisane bez pola `dziennik`; bez niego pomiar dawał 4 punkty zamiast 3.
3. **Powtórki już powstałe.** Parę „wpis przeniesiony, którego punkt źródłowy jest innym wpisem dziennika” Karta
   rozpoznaje także po poprawce i pokazuje lekarzowi do rozstrzygnięcia. Bez cichego ukrywania i bez automatycznej
   naprawy.
4. **Kolejność wpisów z tą samą datą** (U2): reguła zamiast kolejności notatek. Propozycja: Zakończenie przed
   Włączeniem, dalej wg chwili zapisu. To zmiana kliniczna (`AGENTS.md` § 3): osobny PR, wpis w `ALGORITHMS.md`,
   przypadek „wejście → wynik”, test na notatkach w kolejności, w jakiej oddaje je sejf, akceptacja właściciela
   (DO13).
5. **Usunięta notatka wersji** (U5). Znacznik usunięcia wersji staje się widocznym stanem „wersję usunięto”, a nie
   cichym powrotem do starej treści. Punkt lustra, którego notatek nie ma, nie zostaje na zawsze w stanie oczekiwania:
   lekarz dostaje jawną drogę przejęcia go jako wpisu (DO14).
6. **Reguły, których dziś brakuje w Karcie:** „Przywróć” sprawdza reguły cykli; okno wpisu obsługuje pytanie
   potwierdzające zwracane przez reguły.
7. **Przerwany zapis.** `zapisz` zapisuje wersje po kolei i przerywa na pierwszej odmowie, bez wycofania
   wcześniejszych. Etap opisuje i testuje stan „dawne punkty przeniesione, wpis nie” oraz bezpieczne ponowienie.
8. **Testy kilku urządzeń na produkcyjnym kodzie sejfu** jako stałe testy regresji: lustro przed notatkami, część
   notatek, Kosz, usunięta notatka, edycja starszej wizyty, dwie poprawki tej samej wizyty (ma ginąć tylko kopia,
   projekcja zostaje pełna).

Czego etap nie zmienia: kształtu wpisu, notatki i punktu, sejfu, okna „+ Kontynuacja”. Monitor składa projekcję tą
samą wspólną funkcją, więc dostaje poprawki razem z Kartą. Punkty 3 i 5 dodają komunikaty — wymagają makiety.

Warunek wyjścia: poprawka jest na wszystkich urządzeniach Gabinetu, zanim zacznie się etap 4. Blokady starszych wersji
w aplikacji nie ma, więc potwierdza to właściciel (DO11). Nowa wersja musi też znosić lustra zapisane przez starszą.

### Etap 2 — „Leczenie otyłości” w rejestrze modułów

Zakres (do narysowania w makiecie, komputer i telefon):

- W oknie „Wybierz rodzaj leczenia” dochodzi pozycja „Leczenie otyłości”.
- Na liście leczeń Karty w Gabinecie i Karty w oknie leczenie otyłości jest pozycją wyprowadzoną z wpisów (jak GH z
  punktów), bez nowego zapisu w rejestrze leczeń. Stan: „aktywne” albo „zakończone”.
- Dzisiejsza karta „Przegląd | Wpisy | Analiza” przechodzi z bloku gotowych paneli do własnej sekcji, pod nagłówkiem w
  stylu pozostałych sekcji. Treść karty i `vilda_auth_ui.js` zostają bez zmian.
- Pacjent bez wpisów: wybór „Leczenie otyłości” otwiera sekcję z informacją, że Włączenie dodaje się na razie w DocPro
  (do etapu 5), i z przejściem do DocPro.

Czego etap nie zmienia: zapisu, obliczeń, okna „+ Kontynuacja”, klasycznej Karty.

W kodzie: gospodarz sekcji „Leczenie” nie ma dziś ogólnego gniazda modułu — obsługa GH to osobny stan i funkcje `gh*`.
Etap dodaje małe ogólne gniazdo dla kolejnych modułów (otyłość, potem bisfosfoniany) i nie przepisuje działającej
sekcji GH. Gałęzie układu GH, które dziś reagują na obecność panelu otyłości w bloku gotowych paneli, trzeba
przejrzeć. Karta nie ma też funkcji otwierającej ją od razu na sekcji otyłości (odpowiednika `showGhPoints`); będzie
potrzebna w 8a.

Etap przejmuje dla otyłości etap 4 planu P-KARTA-LECZENIE („Uzgodnienie z kartą B1”, tam nadal „do zrobienia”). Tamten
etap i decyzja D5 z 2026-11-19 mówią o kartach leczenia w „Monitorowaniu leczenia” — i tak jest dziś. Etap 2 przenosi
kartę otyłości do własnej sekcji (jak etap 1 GH po decyzji D9), więc wymaga potwierdzenia właściciela (DO7). Do
aktualizacji: `docs/KARTA_LECZENIE_PLAN.md` (stan etapu 4), `docs/PATIENT_TREATMENT.md` („Są dwa wpisy”, „Panel
otyłości zostaje w „Monitorowaniu leczenia””) i test `tests/unit/leczenie-wybor-rodzaju.test.mjs`, który wymaga
dokładnie dwóch modułów.

### Etap 3 — przygotowanie: testy, dane, czytelne funkcje

Krok 1 — testy zamrażające obecne zachowanie (przed pierwszą zmianą kodu):

- monitor: siatka przypadków dodania, poprawki i usunięcia punktu z zamrożonym wynikiem (lista, komunikat, wiersz
  tabeli z redukcjami);
- „Zalecenia”: siatka wiek × masa × BMI × 4 preparaty z zamrożonym tekstem uwag kwalifikacyjnych i zaleceń. Dziś nie
  znaleziono żadnego testu progów tych uwag.

Krok 2 — dane:

- Katalog leków (4 preparaty) istnieje w całości tylko w zminifikowanym `obesity_therapy.js` i nie jest czystymi
  danymi: ma w sobie funkcje uwag kwalifikacyjnych. Do pliku danych przechodzi 1:1 tabela: klucz, nazwa, substancja,
  częstość, dawki, wiek minimalny — z polem źródła do uzupełnienia przez właściciela. Plik danych to plik już ładowany
  na obu stronach albo część paczki interfejsu wizyt (bez nowego żądania instalacji). `obesity_therapy.js` zostaje bez
  zmian, z testem równości obu tabel.
- Monitor czyta dawki i częstość z atrybutów opcji listy leków (`data-dawki`, `data-czestosc`). Częstość ma jeszcze
  dwie ręczne kopie: w `vilda_auth_ui.js` (bez Mysimby) i w osi czasu sejfu. Kopii nie scala się bez decyzji (DO10).
- Czytelne źródło `obesity_therapy.js`, żeby „Zalecenia” czytały ten sam plik danych (sekcja „Czytelne źródło plików
  otyłości”, droga W2).

Krok 3 — czytelne funkcje w module Karty, każda z testem różnicowym wobec monitora: wiersz tabeli (wiek, BMI, redukcja
masy i BMI od Włączenia cyklu), sprawdzenie pól wpisu, przydział wpisu do cyklu. Sondy pokazały różnice na brzegach —
np. wynik dokładnie −0,05% trzy miejsca piszą jako „0,0%”, „−0,1%” i „−0,0 %”, różnie traktowane jest też zapisane BMI
punktu bez wzrostu. Test różnicowy ma takie różnice nazwać, a nie wygładzić.

### Etap 4 — Karta pisze lustro; Kontynuacja z pomiarem wizyty

To pierwszy etap, w którym Karta zmienia listę w wizycie. Celowo zaczyna od najprostszego wpisu, żeby sprawdzić drogę
lustra w praktyce, zanim pójdą nią zdarzenia przebiegu. Zakres (makieta przed kodem):

- **Która wizyta.** Lustro i wpisy „w wizycie” są tylko w nowej (rozpoczętej) wizycie albo w edycji najpóźniej
  zapisanej wizyty. W starszej edytowanej wizycie Karta nie odświeża lustra i nie przyjmuje wpisów w wizycie (U3).
  Tekst odmowy wzorem GH: „Punkty dodasz i poprawisz w najnowszej albo nowej wizycie.” Różnicę trzeba nazwać i
  przetestować: GH wyznacza najnowszą wizytę po dniu klinicznym, sejf — po chwili pierwszego zapisu. Test obejmuje
  przypadek, w którym to dwie różne wizyty.
- **Lustro wstawiane przy otwarciu wizyty,** a nie zdarzeniem po fakcie. Projekcja trafia do ładunku wizyty przy jej
  wczytaniu (propozycja: w `loadVisit`, przed `applyLoadedData`, `vilda_home_encounter.js:468–478`), bez oznaczania
  formularza jako zmienionego. Listą bazową projekcji jest zawsze lista najpóźniej zapisanej wizyty — nie lista
  edytowanej wizyty i nie pusta. Test: pusta nowa wizyta pacjenta z dziennikiem zostaje pustym szkicem, a jej zapis
  niesie projekcję.
- **Para zapisu.** Lustro zawsze zapisuje jednocześnie `window.obesityTherapyPoints` i klucz modułu
  `OBESITY_THERAPY_POINTS`, z wymuszeniem. Inaczej przy pustej projekcji wraca stara lista albo zapis jest odrzucany
  (`mergeMainSessionOwnedFields`, `vilda_data_import_export.js:2060–2087`). Osobny test pustej projekcji (wszystkie
  wpisy wycofane).
- **Szybka ścieżka.** `retainPatientFacts` u pacjenta z dziennikiem bierze projekcję zamiast kopii z poprzedniej
  wizyty. Ta gałąź nie ma dziś testu.
- **Dawne punkty bez masy albo rodzaju** lustro przepisuje bez zmian. Nie wolno ich po cichu usunąć.
- **Kontynuacja w otwartej wizycie** z pomiarem tej wizyty (DO5), źródło „Gabinet”. Zapis: wpis do dziennika → lista i
  klucz modułu → zgłoszenie zmiany formularza. Wizytę zapisuje zwykłe „Zapisz zmiany” albo „Zakończ wizytę”; w tym
  etapie nie ma automatycznego zapisu wizyty.
- **Ochrona decyzji nr 2.** Kontynuacja ze źródłem „Pacjent” zostaje poza wizytą. Nie uruchamia zapisu wizyty i nie
  oznacza formularza jako zmienionego, także gdy akurat trwa edycja wizyty. Samo odświeżenie lustra też nigdy nie
  zapisuje wizyty — lustro jedzie tylko z zapisem, który lekarz i tak wykonuje. Test: wpis od pacjenta przy edytowanej
  wizycie nie podnosi jej rewizji.
- **Okno „+ Kontynuacja” poza wizytą** (DO2). Propozycja: zostaje w nim tylko źródło „Pacjent”. „Popraw”, „Usuń”,
  „Cofnij” i „Przywróć” zwykłej Kontynuacji oraz „Wybierz wersję” działają poza wizytą jak dziś.
- **Żółta linia.** Gdy fakty list w najpóźniej zapisanej wizycie różnią się od projekcji, Karta pokazuje stałą
  informację „Listy pacjentów zobaczą zmianę po zapisie wizyty.” Obejmuje to nieudany zapis wizyty, Kosz, przywrócenie
  z Kosza i zapis z urządzenia, które nie miało jeszcze cudzych notatek. Test zgodności woła prawdziwą regułę sejfu,
  nie jej kopię. To kontynuacja komunikatu z decyzji z 2026-11-19 (P-OTYLOSC-SKOK).
- **Oznaczenie wizyty na wpisie** (DO4). Wpis zrobiony w otwartej wizycie niesie jej identyfikator w treści, a notatka
  — `visitContext`. Sejf przyjmuje taką notatkę tylko przy otwartej wizycie (`requireActiveVisit`, po
  `ensureRecorded`), pod tą samą blokadą, z której korzysta Kosz.

Zastrzeżenia do oznaczenia wizyty (z kodu): `visitContext` wchodzi do porównania treści przy zapisie jednorazowym,
więc wersje przenoszonych dawnych punktów (`otylm-…`) muszą zostać bez niego — inaczej powtórny zapis da konflikt.
Szczegóły wizyty i historia pokazałyby notatki dziennika na surowo; potrzebny jest filtr albo czytelny opis
(`vilda_visit_history_ui.js`, `vilda_home_visit_history.js`). `ensureRecorded` zapisuje nową wizytę przed notatką.
Trzeba też sprawdzić, czy starsza wersja aplikacji i synchronizacja zachowują `visitContext`.

W kodzie: zdarzenie `vilda:therapy-points-changed` gospodarz sekcji obsługuje dziś tylko dla `source: 'gh'`; dziennik
wysyła `source: 'obesity-dziennik'`. Reguły własności sekcji (P-SESJA-AKTYWNY-AUTOR; dopełnianie trzech list punktów
leczenia z sesji w `vilda_data_import_export.js` — GH, otyłość, bisfosfoniany, P-GH-PUSTA-LISTA-WIZYTA;
`retainPatientFacts` w `vilda_home_encounter.js`) mają historię błędów — ich przegląd i testy są częścią etapu.

### Etap 5 — zdarzenia przebiegu w Karcie

Zakres (makieta przed kodem):

- **Jeden przełącznik w kodzie** (wzór: `DECYZJE` w `vilda_gh_punkty_karta.js`). Włączenie i wyłączenie etapu to jedna
  linia. Do 8a DocPro nadal przyjmuje te same wpisy.
- W sekcji otyłości Karty w Gabinecie, w nowej albo najpóźniej zapisanej (edytowanej) wizycie: „Włączenie leczenia”
  (także u pacjenta bez wpisów i z datą wsteczną — leczenie rozpoczęte wcześniej albo w innym ośrodku), „Zakończenie
  leczenia”, zmiana leku.
- Okno wpisu: wybór rodzaju wpisu, lek z katalogu, podpowiedzi dawek wg tabeli ChPL, data, masa i wzrost (pomiar z
  wizyty — DO5). Reguły te same co w monitorze, przez `VildaCykleLeczenia.sprawdz`: wzrost wymagany przy każdym
  Włączeniu (także dorosłego) i przy Zakończeniu cyklu dziecka (R9), zmiana substancji jako nowy cykl (R6), pytanie
  potwierdzające i wybór „cykl bez Włączenia” (R4).
- **Zapis:** wpis do dziennika z oznaczeniem wizyty → lista i klucz modułu → zapis wizyty od razu, z kontrolą
  zapisanej listy (jak w GH). Automatyczny zapis wizyty jest tylko dla zdarzeń przebiegu. Kod zapisu to kopia wzorca
  GH z przeniesionymi testami; wydzielenie wspólnego modułu dopiero po 5b GH.
- **Nieudany zapis wizyty:** wpis zostaje w dzienniku, nic nie jest usuwane, a Karta pokazuje żółtą linię (DO4). To
  świadoma różnica wobec GH, gdzie po nieudanym zapisie listy notatka o unieważnieniu jest cofana.
- **Zmiana leku jednego dnia** to dwa wpisy z tą samą datą: Zakończenie i Włączenie. Wymaga reguły kolejności z etapu
  1 (DO13).
- **Zdarzenie zdalne** (DO2): rodzic zgłasza odstawienie leku albo lekarz zmienia lek bez wizyty w gabinecie.
  Propozycja: rozpoczęta wizyta bez pomiarów. Przed etapem trzeba sprawdzić testem, czy taka wizyta się zapisuje i
  kończy oraz co pokazują „Status”, Start i porównanie wizyt, gdy najnowsza wizyta nie ma pomiarów (34 miejsca w 16
  plikach czytają pierwszy zapis z listy — do przeglądu).
- **„Tylko odczyt”:** przycisków zdarzeń przebiegu nie ma i nie ma notki — jak w bloku punktów GH po R-01. W Karcie w
  oknie i u pacjenta bez wpisów przycisk jest nieaktywny, a powód pokazuje dymek, wzorem GH („Punkty dodasz i
  poprawisz w Karcie pacjenta w Gabinecie.”, „Włączenie leczenia dodasz w rozpoczętej lub edytowanej wizycie.”).
  Brzmienie dla otyłości — w makiecie (DO15).
- **Zgodność wstecz:** bez nowej wartości operacji; nowe pola tylko dodatkowe. Monitor przy poprawce przepisuje 12
  stałych pól wpisu (`Dzdane`), więc nowe pole dodane w Karcie zniknęłoby po poprawce w DocPro. Albo `Dzdane`
  (czytelna część monitora) jest poprawione w tym samym PR, albo nowe pola wchodzą dopiero po 8a. Test: wpis z Karty
  poprawiony w DocPro i odwrotnie.
- Instrukcja EDM § 2 pkt 12: zapis wizyty i lustro idą przez dotychczasowy moduł wizyty i tylko dla jawnie rozpoczętej
  albo edytowanej wizyty tej samej kartoteki.

### Etap 6 — poprawianie, unieważnianie, naprawy

- **„Popraw”** dla każdego rodzaju wpisu w otwartej wizycie (nowej albo najpóźniej zapisanej). Poprawka zmieniająca
  przebieg przechodzi przez te same reguły cykli co nowy wpis, z pytaniem potwierdzającym. Przyczyny poprawki (R-03,
  odłożone) plan nie wprowadza.
- **Usuwanie według DO3.** Propozycja: zdarzenie przebiegu dodane w bieżącej wizycie można usunąć; wcześniejsze
  dostaje unieważnienie z wymaganą przyczyną (trzy przyczyny jak w GH) i zostaje widoczne, a „Przywróć” jest dla niego
  ukryte. Zwykła Kontynuacja zachowuje „Usuń” z „Cofnij” i „Przywróć”. Tabela wyraźnie oznacza, który wiersz można
  cofnąć, a który tylko unieważnić.
- **Zapis unieważnienia:** dzisiejsza wersja „wycofana” z dodatkowym polem przyczyny. Bez nowej wartości operacji, bo
  dzisiejszy czytnik odrzuca nieznaną (`odkoduj`, `vilda_cykle_leczenia.js:999–1000`) i notatka stałaby się
  nieczytelna dla starszej wersji aplikacji.
- **Czego nie da się wymusić danymi: „bez cofania”.** Starsza wersja aplikacji i monitor DocPro (do 8a) mogą
  unieważniony wpis przywrócić. Stąd warunek: wszystkie urządzenia zaktualizowane przed tym etapem (DO11).
- **Bez nowego trwałego usuwania.** GH po nieudanym zapisie listy usuwa notatkę o unieważnieniu (`cofnijNotatki`). Ten
  plan tego nie kopiuje (instrukcja EDM § 2 pkt 7).
- **Kosz** (DO4): przed przeniesieniem do Kosza wizyty, w której powstały zdarzenia przebiegu, Karta ostrzega. Wpis
  zostaje w dzienniku z oznaczeniem „wizyta w Koszu”. Wizyta przywrócona z Kosza wraca ze starym lustrem — naprawia je
  pierwsze otwarcie.
- **Naprawa zapisu „wymaga uporządkowania” w Karcie.** Są cztery rodzaje niezgodności (dwa Włączenia w cyklu,
  Włączenie nie pierwsze, Zakończenie bez wizyt, zmiana substancji w cyklu) oraz Włączenie albo Zakończenie bez daty.
  Naprawy te same co w banerze monitora, ale zawsze przez reguły cykli i dziennik.
- **Cykl bez Włączenia:** świadome potwierdzenie (R4), jak w monitorze.
- Konflikt wersji i „Wybierz wersję” zostają bez zmian.

### Etap 7 — tabela i podpowiedzi

- Widok „Wpisy” dostaje układ tabeli w blokach cykli z kolumnami monitora: „Wiek”, „BMI-SDS”, „Redukcja masy”,
  „Redukcja BMI”, z nagłówkiem cyklu i przerwami między cyklami. Liczby 1:1 z monitorem, z testem różnicowym. Redukcję
  liczą dziś co najmniej cztery miejsca (monitor; Karta — nagłówek cyklu i „Analiza”; „Postępy”; statystyki Bazy). Nie
  scalamy ich bez osobnej decyzji (DO10).
- Podpowiedź leku z notatek — według DO8. Dzisiejsze „Ustaw” po potwierdzeniu wpisuje lek wszystkim punktom bez leku,
  z pominięciem reguł cykli i dziennika. W Karcie taka zmiana musiałaby iść zwykłą drogą poprawki.

### Etap 8a — otyłość w DocPro tylko do odczytu

Najwcześniej po 2 tygodniach realnej pracy ze zdarzeniami przebiegu w Karcie i na słowo właściciela.

- **Monitor:** dodawanie, edycja, usuwanie, naprawy z banera, „Uzupełnij z formularza” i „Ustaw” leku są nieaktywne, z
  powodem w dymku i belką z przyciskiem „Otwórz Kartę pacjenta”. Także w samodzielnie otwartym `docpro.html` i bez
  wczytanego pacjenta (jak decyzja D2 w GH: punkty leczenia tylko w Karcie — DO11). Tabela, „Zalecenia” i kopiowanie
  działają.
- **Zamknięte drogi z U6** (treść R-13): zmiana rodzaju z banera, „Ustaw” leku i zapis poza dziennikiem.
- **Technika** (sprawdzona prototypem w przeglądarce: 44 dodane linie oraz belka i style w `docpro.html`):
  przechwycenie kliknięć i owinięcie funkcji `window.obesity…` w czytelnej części pliku monitora. Nie wolno blokować
  `obesityTherapyMonitorSetPoints` (wczytanie pacjenta), `refreshObesityMonitor` ani odczytu dziennika. Teksty
  budowane w zminifikowanych liniach ukrywa się klasą. „Ustaw” i listę leków monitora tworzy `obesity_therapy.js`,
  który zostaje. Jeżeli szczelna blokada wymagałaby większej zmiany w zminifikowanych liniach, najpierw powstaje
  czytelne źródło tego fragmentu (`AGENTS.md` § 2).
- **Strażnik powłoki** w „Tylko odczyt” wyłącza dziś także listy „Substancja czynna” i „Preparat” w „Zaleceniach”. Do
  przeglądu: odczyt i kopiowanie nie wymagają wizyty (instrukcja EDM § 2 pkt 3).
- **Karta:** „Edytuj w DocPro →”, „Dodaj ponownie w DocPro →” i „Włączenie w DocPro →” znikają — zastępują je
  działania z etapów 5–6. W klasycznej Karcie i w Karcie w oknie w ich miejscu jest informacja, że wpis robi się w
  Karcie w Gabinecie (DO6).
- **Teksty odsyłające do monitora DocPro** dostają nowe brzmienie: ocena i „Analiza”, karta „wg notatek”
  (`vilda_auth_ui.js`), sekcja „Wpisy” i jej ostrzeżenia (`vilda_cykle_leczenia.js`), ostrzeżenie w „Postępach”
  (`vilda_postepy_doroslego.js`), „Historia”, opis list pacjentów.
- **Decyzje z 2026-11-19 o skoku do DocPro** (P-OTYLOSC-SKOK) ten etap uchyla — potwierdzenie w DO11.
- **Testy:** 14 plików przeglądarkowych i 1 jednostkowy sterują monitorem i potrzebują trybu edycji przełącznikiem
  testowym (wzór: `tests/support/gh-docpro-tryb.mjs`), do czasu przeniesienia na Kartę. Każda zmiana `docpro.html`
  uruchamia w PR siatkę kalkulatora GH.
- **Droga cofnięcia:** jeden mały PR zmieniający przełącznik. Odbiornik skoku z Karty zostaje do 8b, bo jest częścią
  tej drogi.

### Etap 8b — wyłączenie monitora w DocPro

Najwcześniej po 2 tygodniach pracy w gabinecie bez zgłoszeń braków i tylko na słowo właściciela (jak E5 14 w GH).

- **Znika:** `obesity_therapy_monitor.js`; znaczniki monitora i trzy przyciski z `onclick` w `docpro.html`; dwa
  wywołania `obesityTherapyMonitorSetPoints` w `vilda_data_import_export.js`; 7 pozycji otyłości na liście blokad
  strażnika; skok z Karty (gałąź otyłości odbiornika `vilda:gh-jump`, `obesityTherapyMonitorSkok`); wpisy monitora w
  `eslint-suppressions.json` i `tests/fixtures/style-elementow.json`; nieładowany `obesity_migration_assist.js`.
- **Kod „Ustaw” i listy leków monitora** siedzi w zminifikowanym `obesity_therapy.js`, który zostaje. Jego usunięcie
  wymaga czytelnego źródła tego pliku (etap 3); bez niego zostaje martwy kod.
- **Pamięć offline.** Monitor ma w tablicach pamięci offline 35 wpisów (2 adresy bez wersji i `?v=1…33`). Żądanie
  instalacji zwalnia się tylko po usunięciu wszystkich, a historyczne adresy są chronione (`AGENTS.md` § 6). Potrzebna
  jest udokumentowana migracja i decyzja właściciela (DO11). `obesity_migration_assist.js` nie ma tam wpisów.
- **Testy:** 10 plików jednostkowych czyta albo wykonuje plik monitora (załącznik B). Testy logiki są już przeniesione
  na Kartę; te, które sprawdzały wyłącznie monitor, są wycofane z opisem.
- **„Zalecenia”** zostają jako narzędzie do liczenia i kopiowania, bez zapisu dla pacjenta (DO8).

### Etap 9 — kierunek: listy pacjentów liczone z dziennika

To nie jest część przeniesienia, tylko zapisany kierunek, który kończy wyjątek od zasady 3 planu GH. Sejf liczy listy
pacjentów i oś czasu z dziennika; lustro znika, a z nim usterki U3 i U4 oraz żółta linia.

Wymaga zmiany decyzji z 2026-11-19 („bez zmiany sejfu”) i przeliczenia bazy fragmentu natywnego sejfu (`AGENTS.md` §
2). Właściciel odrzucił tę drogę 2026-11-19 ze względu na zmianę obrazu sejfu i kolejkę E3-PR0, wstrzymaną decyzją z
2026-11-26 (`docs/SYNC_PRZYROSTOWA_PLAN.md`). Sam plik sejfu jest od tamtej pory zmieniany dalej — ponad 20 commitów
do 2026-12-15. Czy i kiedy wrócić do tej drogi, rozstrzyga DO1.

## Czytelne źródło plików otyłości

`AGENTS.md` § 2 zabrania większej zmiany bez czytelnego źródła albo jednoznacznego sposobu odtworzenia artefaktu. Stan
(zmierzony na pełnej historii `vilda-calc` i `vilda-source`; wartości z „ok.” to szacunki):

| Plik | Historia | Czytelny przodek | Kod bez czytelnego przodka | Z tego napisane w repozytorium po ostatnim wgraniu właściciela |
|---|---|---|---|---|
| `obesity_therapy.js` | 11 wersji; czytelny do `bca2a0fd` (2026-05-11; treść z 2026-04-26), zminifikowany od `f639cd2d` (2026-06-02) | tak — `esbuild --minify` wersji czytelnej daje bajt w bajt pierwsze zminifikowane wgranie | ok. jedna trzecia (ok. 10,7 z 31,8 KB kodu) | ok. 7% |
| `obesity_therapy_monitor.js` | 30 wersji: 10 wgrań właściciela (do 2026-07-14, jedna linia), potem 20 wersji zmienianych w repozytorium | nie — od pierwszego commita zminifikowany | całość | ok. 80% (od 2026-09-07) |
| `obesity_response_criteria.js` | 5 wersji | nie | całość | ok. 65% |
| `obesity_migration_assist.js` | 1 wersja, nieładowany | nie | całość | nic |

`vilda-source` nie pomoże: ma trzy starsze, zminifikowane kopie tych plików i identyczny
`obesity_migration_assist.js`, bez żadnej wersji spoza historii `vilda-calc`. Dzisiejszy monitor wszedł do `audyt`
2026-11-28 (#1100) i od tego dnia żaden plik otyłości się nie zmienił, więc nie trzeba ich zamrażać.

Narzędzie dowodu równoważności z GH (porównanie drzew składni po tej samej minifikacji) działa na plikach otyłości bez
zmian — sprawdzono na czterech dzisiejszych plikach. Nie jest plikiem w repozytorium, tylko listingiem w
`docs/ZRODLA_ARTEFAKTOW.md`, a esbuild nie jest zależnością repozytorium (zgodność bajt w bajt potwierdzono czterema
wersjami esbuild uruchomionymi z katalogu roboczego).

Możliwe drogi:

| Droga | Co daje | Czego wymaga |
|---|---|---|
| W1 — folder właściciela z lipca 2026 | prawdziwe nazwy i komentarze: dla `obesity_therapy.js` ok. 93% kodu, dla monitora ok. 20%, dla kryteriów ok. 35% (szacunki) | właściciel sprawdza, czy obok źródeł GH z 2026-07-07 są pliki otyłości (DO9) |
| W2 — odtworzenie z historii z dowodem maszynowym | czytelne źródło stanu bieżącego | decyzje jak D5 planu GH; nazwy i komentarze nadawane ręcznie; przegląd właściciela przy regułach |
| W3 — bez odtwarzania | zmiany tylko w czytelnych częściach plików i w czytelnych modułach wspólnych | nie znosi zakazu większych zmian w zminifikowanych liniach |

Propozycja wykonawcy — inaczej niż w GH:

- **`obesity_therapy.js`: W2** (z W1, jeśli folder się znajdzie). Plik zostaje na stałe jako „Zalecenia” i ma
  czytelnego przodka.
- **Monitor: W3 — nie odtwarzać.** Monitor ma zniknąć, nie ma przodka i jest ok. 14 razy większy niż
  `gh_therapy_segments.js` w chwili, gdy w GH przepisano go ręcznie (68,5 KB wobec 4,9 KB). Zamiast tego: testy
  zamrażające jego zachowanie (etap 3), nowy czytelny kod w Karcie z testami różnicowymi (etapy 3–7), przełącznik
  „tylko do odczytu” w czytelnej części pliku (8a), usunięcie (8b). Tak samo zrobiono z kalkulatorem GH w etapie 3:
  zamiast osadzać stary plik, napisano nowy blok z testem różnicowym.
- **`obesity_response_criteria.js`:** poza krytyczną ścieżką — plik zostaje i przeniesienie go nie zmienia. Wyjęcie
  tablicy `CRITERIA` do pliku danych (reguła „normy jako dane”) to osobna, mała praca z testem „te same wyniki”.

## Obliczenia i reguły istniejące tylko w zminifikowanym kodzie

Spis modułu DocPro ma 52 pozycje (podział porządkowy, nie mierzy rozmiaru): 41 tylko w zminifikowanym kodzie (w tym 2
w nieładowanym pliku), 7 w czytelnych częściach tych plików, 4 delegowane. Z delegowanych 3 idą do czytelnych modułów
(nr 15, 20, 24; nr 15 i 24 mają też własne warunki w zminifikowanym kodzie), a 1 — do zminifikowanej linii pliku
kryteriów (nr 9). Pełny spis — załącznik A. Najważniejsze grupy bez czytelnej wersji:

- katalog leków: 4 substancje, wiek minimalny 12 / 6 / 18 / 18 lat, tabele zwiększania dawki, pominięta dawka, źródła;
- uwagi kwalifikacyjne per lek: progi wieku, masy (≤ 60 kg u 12–17 lat; < 45 kg u 6–11 lat) i BMI (< 27; 27–29,9);
- teksty zaleceń dla pacjenta i tekst do schowka;
- w monitorze: BMI punktu, redukcja masy i BMI od Włączenia cyklu, czas cyklu i przerwy, sprawdzanie pól, edycja,
  baner porządkowania z naprawami, przypisanie leku punktom bez leku;
- w kryteriach: tablica progów i okien oceny (7 grup w 4 lekach) i funkcja oceny.

Spostrzeżenia (nie oceniano ich merytorycznie; te, które wymagają decyzji, mają numer DO):

- Progi kwalifikacji istnieją w co najmniej trzech miejscach: w „Zaleceniach” (`eligibility()` — tekst, wiek tylko w
  pełnych latach, bez centyla), w `vilda_farmakoterapia.js` (95. centyl, IOTF; dla 12–17 lat zwraca „nieocenione”, bo
  nie ma tablicy IOTF) i w stałym tekście w `lab_clinical_panels.js`. — DO10.
- Lista leków i wzorce nazw są powielone w co najmniej pięciu miejscach z różną zawartością (kryteria, katalog
  „Zaleceń”, „Postępy”, sejf, Karta). — DO10.
- Przeliczenie różnicy wieku na tygodnie leczenia ma dwie wartości w trzech miejscach: 4,345 (ocena i Karta) oraz
  30,4375 / 7 ≈ 4,348 („Postępy”; w statystykach Bazy zapisane jako 365,25 / 12 / 7). — DO10.
- Tekst zaleceń dla pacjenta ma dwa własne zdania o terminie oceny (Mysimba: po około 16 tygodniach; Mounjaro: po 6
  miesiącach), które nie pochodzą z pliku kryteriów. Kryteria dla Mounjaro mówią, że ChPL nie podaje terminu oceny. —
  DO10.
- Czas zwiększania dawki zapisany jest w trzech miejscach: w tablicy kryteriów, w tabelach dawek i w tekstach zaleceń.
- Wzór BMI ma 5 kopii obok silnika `VildaBmi` (4 w plikach otyłości i jedna w `vilda_auth_ui.js`); kolejność punktów
  liczą trzy miejsca (monitor, `uporzadkuj`, `vilda_auth_ui.js`).
- Rzeczywistej daty osiągnięcia dawki podtrzymującej nikt nie przekazuje do oceny. W grupach, których okno liczy się
  od dawki podtrzymującej (Wegovy 12–17 lat, Saxenda), okno liczy się więc od czasu nominalnego; w Mysimbie — od
  początku leczenia (otwarte od P-KOTWICA). Przeniesienie Włączenia do Karty tego nie zmienia; zmiana byłaby
  kliniczna.
- Tabele dawek Mysimby i Mounjaro oraz reguły pominiętej dawki nie mają własnego wpisu ze źródłem w `ALGORITHMS.md`;
  daty ChPL Mysimby i Mounjaro są tam oznaczone „do uzupełnienia”.
- Wiersz rejestru `OBESITY-RX` na początku `ALGORITHMS.md` jest nieaktualny („kontrola składni…”), choć istnieją testy
  kryteriów, kotwicy, cykli i dziennika.

## Dokumentacja medyczna (EDM)

Instrukcja EDM i lista rozbieżności nie wspominały dotąd o otyłości. Razem z tym planem dopisano trzy wpisy ze
statusem „do decyzji” i jedno pytanie prawne:

- **R-11** — wpisy dziennika leczenia otyłości powstają poza wizytą (Karta: „+ Kontynuacja”, „Popraw”, „Usuń”,
  „Cofnij”, „Przywróć”, „Wybierz wersję”).
- **R-12** — usunięcie wpisu dziennika nie wymaga przyczyny i można je cofnąć; poprawka nie pyta o przyczynę.
- **R-13** — monitor otyłości w DocPro zapisuje do dziennika poza zapisem wizyty, w samodzielnym `docpro.html` bez
  wizyty; usuwa punkt bez przyczyny; cztery drogi zmieniają listę bez śladu w dzienniku (U6).
- **Pytanie prawne** (instrukcja EDM § 5): czy zapis masy przysłanej przez pacjenta i decyzja o kontynuacji leczenia
  bez wizyty wymagają wpisu jako porada z własną datą. Plan tego nie rozstrzyga. Odpowiedź „tak” przemawia za M2,
  „nie” — za wyjątkiem R-11.

Jak dziennik ma się do zasad z § 2 instrukcji oraz do dwóch reguł spoza § 2 (opis, bez rozstrzygania):

| Zasada | Dziennik dziś |
|---|---|
| Zmiany tylko w wizycie (§ 2 pkt 1) | brak bramki wizyty w każdej prezentacji Karty — świadoma decyzja z 2026-11-17/18, starsza niż zasada |
| Unieważnienie zamiast usunięcia (pkt 2) | usunięcie to wersja „wycofana”, wpis zostaje na liście „Usunięte wpisy”; bez przyczyny, z cofnięciem |
| Odczyt i kopiowanie bez wizyty (pkt 3) | dotyczy „Zaleceń”: zostają dostępne bez wizyty, także po 8a i 8b |
| Przyczyna poprawki (pkt 4; R-03, odłożone) | poprawka wpisu nie pyta o przyczynę; plan tego nie zmienia |
| Czas systemowy, osobna data zdarzenia (pkt 5) | spełnione: chwila zapisu systemowa, osobna data pomiaru. Wyjątek: wersje przeniesione z dawnych punktów mają tylko chwilę przeniesienia; chwila zapisu pierwotnego punktu nie jest znana |
| Ślad zmiany (pkt 6) | spełnione w kodzie dziennika: poprawka i usunięcie to nowa notatka zapisana raz, poprzednie wersje zostają. Notatka wersji może jednak zniknąć poza dziennikiem (U5) |
| Bez trwałego usuwania (pkt 7) | dziennik nie dodaje własnej drogi trwałego usuwania; lustro zmienia się z każdym zapisem wizyty, a starsze wersje wizyty może usunąć retencja (R-04) |
| Zapis z innych podstron (pkt 12) | monitor DocPro zapisuje do dziennika niezależnie od wizyty (R-13); lustro z DocPro jedzie z zapisem wizyty |
| Oznaczenie osoby (instrukcja § 3; R-06) | tylko rodzaj urządzenia |
| Źródło danych od pacjenta (`EDM_ZRODLA.md` § 7 pkt 15) | źródło „pacjent” albo „gabinet”; bez pola informanta i sposobu przekazania |

Plan nie poprawia tych różnic „przy okazji” (instrukcja § 4 pkt 4). Etapy 4–6 i 8a zmieniają jednak zapis, poprawianie
i usuwanie: DO2 i DO4 są zarazem decyzją o R-11, DO3 — o R-12, a DO11 (etap 8a) — o R-13. Każdy PR tych etapów ma w
opisie sekcję „Dokumentacja medyczna (EDM)” (instrukcja § 4 pkt 2).

## Testy i ograniczenia

- Klasyfikacja wstępna (na poziomie pliku) obejmuje 66 plików przeglądarkowych i 76 jednostkowych — załącznik B. To
  szersze kryterium niż 48 i 45 plików z tabeli „Stan dzisiejszy”: dochodzą pliki dobrane ręcznie, bo dotyczą otyłości
  inną drogą. Lista nie jest zamknięta. Testy przenosi się na Kartę, nie kasuje.
- **Testy zapisu do dziennika zostają ważne:** 27 plików (9 jednostkowych i 18 przeglądarkowych) w M1 nie wymaga
  przepisania.
- **Testy czytające dosłowny tekst zminifikowanego kodu są najkruchsze:** 5 plików jednostkowych wycina funkcje
  monitora po krótkich nazwach, 6 czyta tekst `obesity_therapy.js`, co najmniej 13 czyta `vilda_auth_ui.js`. Dla etapu
  3 są gotową wyrocznią testów różnicowych; z monitorem odchodzą. Plik monitora czyta albo wykonuje łącznie 10 plików
  jednostkowych.
- **CI.** Testy jednostkowe idą w każdym PR w całości. Testów przeglądarkowych otyłości PR prawie nie uruchamia: lista
  podstawowa (19 plików) nie zawiera żadnego, a w WebKit stale idzie jeden scenariusz monitora
  (`home-docpro-readonly`). Każdy PR tego planu przechodzi przed scaleniem pełną regresję (`pelny_e2e`); reguła
  zależna z etapu 0 to zmniejsza, nie zastępuje. Każda zmiana `docpro.html` uruchamia w PR siatkę kalkulatora GH.
- **Budżet instalacji PWA:** 600 z 600 żądań i 37,79 MB z 40 MB. Nowy plik JS wchodzi do paczki interfejsu wizyt (D10
  planu GH) i ładuje się na żądanie (zasada 7 planu GH). Dopisanie kodu do istniejącego pliku to droga, której D10 nie
  wybrała; w GH użyto jej dla danych. Usunięcie monitora zwalnia żądanie dopiero po usunięciu wszystkich 35 wpisów
  pamięci offline (etap 8b).
- **Limity importu karty:** 512 notatek (liczone są wszystkie notatki pacjenta, także po scaleniu z istniejącą kartą),
  256 punktów na listę, 256 zapisów wizyt, 8 MiB na kartę. Każda wersja wpisu, poprawka i unieważnienie to notatka.
- Teksty „… w DocPro →” występują w `vilda_cykle_leczenia.js` 6 razy (3 etykiety przycisków, komunikat, podpowiedź,
  komentarz); w `vilda_auth_ui.js`, monitorze i `vilda_auth_ui.css` — tylko w komentarzach. Sprawdza je 11 plików
  testów.
- Każda zmiana `vilda_auth_ui.js` wymaga odtworzenia warstwy dowodowej (`tools/clinical-audit-auth-delta.mjs
  --write`); dwa wzorce testów odtwarzają dosłowne zamiany w panelu otyłości. Plan stara się tego pliku nie zmieniać
  poza tekstami w 8a.
- Liczba stylów wpisanych w kod nie może rosnąć; baseline ESLint nie może być rozszerzany.
- Plik testu o nazwie `karta-pacjenta-*` musi mieć wpis w `ALGORITHMS.md`. Propozycja nazw nowych testów:
  `home-gabinet-otylosc-*` (przeglądarkowe, jak `home-gabinet-gh-*`) i `otylosc-karta-*` (jednostkowe; w GH
  odpowiadają im `gh-punkty-karta-*`).

## Zależności: plan GH, #1120, P-KARTA-LECZENIE

- **Odbiornik skoku `vilda:gh-jump`** siedzi w `gh_therapy_monitor.js`. Dziś wysyła go już tylko skok do otyłości z
  Karty (skok do punktu GH od 5a idzie do Karty inną drogą); w odbiorniku zostały gałęzie punktu GH, których nic nie
  wywołuje. Plan GH przenosi odbiornik do osobnego pliku w pierwszym PR etapu 5b (decyzja właściciela z 2026-12-13).
  Jeżeli 5b GH będzie przed 8b tego planu, odbiornik przechodzi do własnego pliku i znika w 8b. Jeżeli wcześniej
  zakończy się 8b, przenosić nie będzie czego — to jednak zmienia decyzję z 2026-12-13 i wymaga słowa właściciela. Po
  samym 8a odbiornik zostaje, bo jest częścią drogi cofnięcia.
- **#1120 („Wizyta w toku”).** Skok z Karty do DocPro znika w 8a, a po 8b z listy blokad strażnika znika 7 pozycji
  otyłości i gałąź otyłości odbiornika. Ogólna droga „DocPro zapisuje do otwartej wizyty” (autor zapisu wizyty, pasek
  „Wizyta w toku”, przekazanie wizyty do DocPro) zostaje: korzystają z niej m.in. bisfosfoniany, spożycie, pomiary,
  SGA, Z-score, pokwitanie i cel własny. Zdanie planu GH z opisu etapu 6, że ta droga „jest potrzebna do końca tego
  etapu”, jest więc zbyt optymistyczne — zniknie dopiero, gdy DocPro nie będzie zapisywał niczego dla pacjenta.
- **P-KARTA-LECZENIE, etap 4** („Uzgodnienie z kartą B1”, do zrobienia): etap 2 tego planu przejmuje go dla otyłości i
  zmienia miejsce karty zapisane w decyzji D5 tamtego planu (DO7).
- **Etap 5b GH** czeka na słowo właściciela. Plan GH umieszcza otyłość „po etapie 5”; ten plan proponuje nie czekać na
  5b (DO12). Technicznie wspólny jest tylko odbiornik skoku.
- **Listy pacjentów GH** sejf liczy z tego samego, najpóźniej zapisanego zapisu wizyty, a Karta wyznacza „najnowszą
  wizytę” GH po dniu klinicznym. Czy u GH te dwie wizyty mogą się rozejść (U3), nie było przedmiotem tego planu — do
  sprawdzenia osobno.
- **Bisfosfoniany** są poza tym planem: osobna ocena po 8a. Ustalenia wstępne: `bisphos_therapy.js` ma czytelnego
  przodka z maja 2026, `bisphos_therapy_monitor.js` nie ma; rejestr algorytmów podaje „brak dedykowanej regresji
  dawkowania”. Nie badano, jak monitor bisfosfonianów zapisuje dane.
- **Otwarte PR.** W chwili pisania żaden otwarty PR do `audyt` nie dotyka modułów otyłości.

## Ryzyka

| Ryzyko | Ograniczenie |
|---|---|
| Lustro i dziennik rozchodzą się (nieudany zapis wizyty, Kosz, drugie urządzenie, starsza edytowana wizyta) | dziennik jest źródłem prawdy; lustro tylko w nowej albo najpóźniej zapisanej wizycie; żółta linia w Karcie; testy kilku urządzeń |
| Duplikaty wpisów, gdy lustro dociera przed notatkami (U1) — także te, które już powstały | etap 1 przed etapem 4; raport stanu danych; pary pokazane lekarzowi, bez automatycznej naprawy |
| Urządzenie ze starszą wersją aplikacji zapisuje wizytę albo przywraca unieważniony wpis | czytnik przed pisarzem; nowa wersja znosi lustra starszej; potwierdzenie aktualizacji urządzeń (DO11); bez zmiany formatu danych |
| Karta jako nowy autor listy na stronie głównej narusza reguły własności sekcji (obszar z historią błędów) | przegląd reguł i testów w etapie 4; jedna funkcja pisząca lustro; para zapisu; etap 4 zaczyna od najprostszego wpisu |
| Wpis od pacjenta albo odświeżenie lustra podnosi rewizję edytowanej wizyty, wbrew decyzji nr 2 | zasada 5; test rewizji w etapie 4 |
| Zmiana leku jednego dnia składa się w zły cykl (U2) | reguła kolejności przed etapem 5 (DO13) |
| Usunięta notatka po cichu cofa wpis (U5) | widoczny stan „wersję usunięto” w etapie 1 |
| Wszystkie rodzaje wpisu w dwóch miejscach między etapem 5 i 8a | jedna droga zapisu po obu stronach; przełącznik etapu 5; test, że nowe pola nie giną przy poprawce w DocPro |
| Zmiana wyniku przy przenoszeniu logiki z monitora (redukcje, zaokrąglenia BMI, kolejność) | testy zamrażające przed pierwszą zmianą; test różnicowy; bez scalania kopii wzorów |
| Dwa modele usuwania u jednego lekarza (GH i otyłość; w otyłości zdarzenia przebiegu i pomiary) | decyzja DO3 przed makietą etapu 6; wyraźne oznaczenie w tabeli wpisów |
| Wpis poza wizytą sprzeczny z zasadami dokumentacji | zapisany wyjątek z zakresem (DO2), wpis R-11, pytanie prawne w instrukcji EDM § 5 |
| Wizyta bez pomiarów (zdarzenie zdalne) psuje widoki czytające najnowszą wizytę | test przed etapem 5; przegląd miejsc czytających pierwszy zapis z listy |
| Notatki dziennika pokazane na surowo w szczegółach wizyty po dodaniu oznaczenia wizyty | filtr albo czytelny opis w etapie 4 |
| Zmiana tekstu nazwy leku zmienia listy pacjentów (lista wg nazwy leku dopasowuje tekst) | katalog leków przenoszony 1:1; test list na danych z katalogu |
| Regresja niewidoczna w CI | reguła zależna dla otyłości przed pierwszym PR z kodem; pełna regresja przed scaleniem każdego PR |
| Pojemność: limity importu karty (512 notatek, 256 punktów na listę) | raport stanu danych w etapie 1; ostrzeżenie przed progiem |
| Ręczne epizody „Inne leczenie” nazwane „Leczenie otyłości” obok prawdziwej sekcji | makieta etapu 2 pokazuje oba przypadki; bez automatycznego łączenia (DO7) |
| Utrata testów monitora | przenoszenie testów razem z funkcją; załącznik B |

## Decyzje do podjęcia przez właściciela

Pierwsze są DO1–DO4, DO13 i DO14. Każda decyzja ma propozycję wykonawcy; właściciel może ją przyjąć, zmienić albo
odrzucić.

- **DO1** — magazyn danych. Warianty M1–M3 z sekcji „Sprawa do rozstrzygnięcia przed kodem”. Propozycja: **M1**.
  Potrzebne są trzy wyraźne potwierdzenia: (a) wyjątek od zasady 3 planu GH — dziennik jest źródłem, lista w wizycie
  kopią, do czasu etapu 9; (b) z decyzji z 2026-11-19 zostaje część „bez zmiany sejfu”, a część „Włączenie i
  Zakończenie poprawia się w DocPro” ten plan zmienia; (c) czy i kiedy wrócić do etapu 9 (listy pacjentów liczone z
  dziennika).
- **DO2** — wpis poza wizytą. Propozycja: otwartej wizyty wymagają zdarzenia przebiegu (Włączenie, Zakończenie, zmiana
  leku, pierwszy wpis cyklu) oraz ich poprawki i unieważnienia. Poza wizytą zostaje tylko Kontynuacja ze źródłem
  „Pacjent”, bez zmiany leku, razem z jej „Popraw”, „Usuń”, „Cofnij” i „Przywróć” — jako zapisany wyjątek od zasady z
  2026-12-07 (R-11). Do rozstrzygnięcia także: (a) czy pomiar ze źródłem „Gabinet” znika z okna poza wizytą
  (propozycja: tak — pomiar z gabinetu to wizyta, a po fakcie służy do tego „Edytuj wizytę”); (b) czy przy masie od
  pacjenta wolno poza wizytą zmienić dawkę tego samego leku (tak jest dziś; propozycja: zostaje); (c) zdarzenie zdalne
  — rodzic zgłasza odstawienie leku albo lek zmienia się bez wizyty w gabinecie. Propozycja: rozpoczęta wizyta bez
  pomiarów. Inna możliwość: Zakończenie poza wizytą, ale listy pacjentów pokażą je dopiero po następnej wizycie; (d)
  pytanie prawne z instrukcji EDM § 5.
- **DO3** — poprawianie i usuwanie. Dziś w dzienniku: „Usuń” bez przyczyny, z „Cofnij” i „Przywróć” (decyzja nr 1 z
  2026-11-17/18). W GH: punkt dodany w bieżącej wizycie usuwa się, wcześniejszy dostaje unieważnienie z przyczyną, bez
  cofania (decyzja B z 2026-12-08, P-GH-UNIEWAZNIENIE). Propozycja — dwa modele wg rodzaju wpisu: zdarzenia przebiegu
  jak w GH; zwykła Kontynuacja (w tym pomiar od pacjenta) jak dziś. Alternatywa — jeden model dla wszystkich wpisów:
  przyczyna zawsze wymagana, cofnięcie zawsze możliwe jako nowa wersja ze śladem. Uwaga: „bez cofania” nie da się
  wymusić danymi (etap 6). Przyczyna poprawki pozostaje odłożona (R-03).
- **DO4** — powiązanie wpisu z wizytą, Kosz, nieudany zapis. Wpis dziennika nie jest dziś związany z wizytą, nawet gdy
  powstaje w jej trakcie. Propozycja: (a) wpis zrobiony w otwartej wizycie dostaje jej oznaczenie, a sejf pilnuje, że
  wizyta jest otwarta; (b) zdarzenia przebiegu tylko w nowej albo najpóźniej zapisanej wizycie, nie w starszej
  otwartej przez „Edytuj wizytę” (w GH: „w najnowszej albo nowej wizycie”); (c) wpis pozostaje samodzielny — Kosz
  wizyty go nie usuwa, Karta ostrzega przed przeniesieniem takiej wizyty do Kosza i oznacza wpis „wizyta w Koszu”. To
  inaczej niż w GH, gdzie punkt idzie do Kosza razem z wizytą (decyzja C). Do wyboru: ostrzegać czy blokować Kosz; (d)
  po nieudanym zapisie wizyty wpis zostaje, a Karta pokazuje żółtą linię do udanego zapisu. To inaczej niż decyzje O
  1–8 w GH.
- **DO5** — pomiar w oknie wpisu w otwartej wizycie. Propozycja: masa i wzrost pochodzą z pomiaru tej wizyty (jak
  „Dodaj punkt z tej wizyty” w GH), ze źródłem „Gabinet”; ręcznie wpisuje się tylko wpis z wcześniejszą datą.
- **DO6** — Karta w oknie i klasyczna Karta. Propozycja jak w GH: nowe działania tylko w Karcie w Gabinecie. Karta w
  oknie i klasyczna Karta pokazują dane i zachowują „+ Kontynuacja” dla pomiaru od pacjenta.
- **DO7** — nazwa i miejsce na liście leczeń: „Leczenie otyłości” jako pozycja rejestru i własna sekcja. To zmienia
  miejsce karty zapisane w decyzji D5 planu P-KARTA-LECZENIE (2026-11-19) — potrzebne potwierdzenie. Ręczne epizody
  „Inne leczenie” o tej samej nazwie — propozycja: zostają bez zmian, bez automatycznego łączenia.
- **DO8** — „Zalecenia” i podpowiedzi. Propozycja: „Zalecenia” (dobór leku, uwagi kwalifikacyjne, tekst zaleceń,
  kopiowanie) zostają w DocPro jako narzędzie bez zapisu, zgodnie z kierunkiem z 2026-12-14; przeniesienie do
  „Narzędzi klinicznych” razem z kalkulatorem GH albo później. Do rozstrzygnięcia: czy w oknie Włączenia w Karcie
  pokazywać uwagi kwalifikacyjne dla wybranego leku i czy przenosić podpowiedź leku z notatek.
- **DO9** — czytelne źródło. (a) Czy w folderze, z którego pochodzą źródła GH z 2026-07-07, są pliki otyłości
  (`obesity_therapy.js`, `obesity_therapy_monitor.js`, `obesity_response_criteria.js`, `obesity_migration_assist.js`)?
  (b) Czy decyzje D5 a–c planu GH obowiązują także tu? (c) Propozycja: odtworzyć tylko `obesity_therapy.js`, monitora
  nie odtwarzać. (d) Czy narzędzie dowodu równoważności ma wejść do `tools/` z własnym testem?
- **DO10** — stałe i kopie reguł. Propozycja jak D8 i D12 planu GH: katalog leków, tabele dawek i uwagi kwalifikacyjne
  przechodzą 1:1 do plików danych z polem źródła do uzupełnienia; kopii (silniki kwalifikacji, listy leków, stałe
  tygodni, miejsca liczenia redukcji, kopie częstości) nie scala się bez osobnej decyzji klinicznej. Do oceny
  właściciela: zdania o terminie oceny w tekście zaleceń (Mysimba, Mounjaro), które nie pochodzą z pliku kryteriów. Do
  uzupełnienia przez właściciela: daty ChPL Mysimby i Mounjaro.
- **DO11** — wdrożenie i wygaszanie w DocPro. (a) Potwierdzenie, że wszystkie urządzenia Gabinetu mają nową wersję —
  przed etapem 4 i przed etapem 6; blokady starszych wersji w aplikacji nie ma. (b) Jak długo DocPro przyjmuje wpisy
  równolegle z Kartą po etapie 5 — propozycja: co najmniej 2 tygodnie. (c) 8a: tylko do odczytu, z drogą cofnięcia;
  także samodzielny `docpro.html` i praca bez wczytanego pacjenta — bez punktów leczenia (jak D2 w GH). To uchyla
  decyzje z 2026-11-19 o skoku z Karty do DocPro. (d) 8b: najwcześniej po 2 tygodniach bez zgłoszeń i na słowo
  właściciela; `obesity_migration_assist.js` — usunąć. (e) 35 historycznych wpisów pamięci offline monitora: zostawić
  czy usunąć udokumentowaną migracją, żeby zwolnić żądanie instalacji.
- **DO12** — kolejność prac: czy otyłość idzie równolegle z etapem 5b GH i czy bisfosfoniany czekają do 8a tego planu
  (propozycja: tak w obu sprawach).
- **DO13** — kolejność wpisów z tą samą datą (zmiana kliniczna). Propozycja: Zakończenie przed Włączeniem — przy
  zmianie leku jednego dnia najpierw kończy się stary lek, potem zaczyna nowy — a dalej wg chwili zapisu. Wymaga
  akceptacji klinicznej właściciela.
- **DO14** — istniejące dane. (a) Czy przed etapem 4 uruchomić raport stanu danych na własnym urządzeniu (etap 1). (b)
  Kto zatwierdza sposób naprawy znalezionych powtórek. (c) Punkt widoczny tylko jako kopia, którego notatki usunięto:
  czy lekarz może go przejąć jako nowy wpis, czy zostaje tylko do odczytu. (d) Dawne punkty bez masy albo rodzaju:
  zostają tylko do odczytu, czy lekarz ma je uzupełnić albo unieważnić.
- **DO15** — słownik. W otyłości dziś: „wpis”, „Popraw”, „Usuń”. W GH: „punkt”, „Edytuj”, „Unieważnij punkt”,
  przyczyny „Wpis omyłkowy”, „Punkt zdublowany”, „Inna przyczyna”. Propozycja: w otyłości zostaje „wpis”; nazwy
  przycisków, przyczyn i teksty odmowy są ujednolicone z GH tam, gdzie znaczą to samo. Rozstrzygnięcie w makietach
  etapów 5 i 6.

Pytania pomocnicze (nie są decyzjami, ale zmieniają wagę ryzyk):

- Czy masy od rodziców wpisywane są zwykle na telefonie, a wizyty prowadzone na komputerze? Od tego zależy, jak często
  dochodzi do pracy na dwóch urządzeniach.
- Jak aktualne muszą być listy „Leczenie otyłości: aktualnie leczeni / lek X” — czy służą na przykład do recept?
  Jeżeli muszą być aktualne od razu, właściwą drogą jest etap 9, a nie M2.
- Czy u któregoś pacjenta po zmianie leku jednego dnia Karta pokazuje dziś „Zapis wymaga uporządkowania”? To
  potwierdziłoby usterkę U2. Sprawdzić może tylko właściciel.

## Rozstrzygnięcia wykonawcy (do przeglądu właściciela)

- Numeracja decyzji DO1–DO15, żeby nie myliły się z D1–D12 planu GH, D1–D8 projektu cykli i D1–D5 planu
  P-KARTA-LECZENIE. Warianty magazynu mają oznaczenia M1–M3, drogi czytelnego źródła — W1–W3.
- Kolejność etapów: najpierw uszczelnienie odczytu (etap 1), potem pierwszy zapis lustra z Karty na najprostszym
  wpisie (etap 4), dopiero potem zdarzenia przebiegu (etap 5).
- Etap 2 obejmuje czytelny moduł Karty; treść karty otyłości i `vilda_auth_ui.js` zostają bez zmian.
- Gospodarz sekcji „Leczenie” dostaje ogólne gniazdo dla nowych modułów; sekcja GH nie jest przepisywana.
- Monitora DocPro nie odtwarza się do czytelnego źródła; logika potrzebna w Karcie powstaje od nowa z testami
  różnicowymi.
- Nowy kod interfejsu Karty dla otyłości to osobny plik w paczce interfejsu wizyt, ładowany na żądanie. Czyste funkcje
  (reguły, projekcja, lustro) zostają w ładowanym już `vilda_cykle_leczenia.js`.
- Automatyczny zapis wizyty po zdarzeniu przebiegu to kopia wzorca GH z przeniesionymi testami; wspólny moduł dopiero
  po 5b GH.
- „Postępy”, siatki, „Status”, werdykty i statystyki są poza zakresem — czytają projekcję, której kształt się nie
  zmienia.
- Etap 9 jest zapisany jako kierunek bez terminu. Bisfosfoniany są poza etapami tego planu.
- Spis obliczeń i klasyfikacja testów są w repozytorium jako załączniki tego planu (w GH zostały poza nim).

## Odrzucone warianty

1. M2 (wszystko w wizycie) i M3 (rozłączne role magazynów) — sekcja „Sprawa do rozstrzygnięcia przed kodem”.
2. „Porada zdalna” dla każdej masy od pacjenta — zmienia decyzję nr 2 i najczęstszą czynność lekarza. Wizyta bez
   pomiarów zostaje tylko dla rzadkich zdarzeń zdalnych (DO2).
3. Zmiana sejfu jako warunek wstępny przeniesienia — sprzeczna z decyzją z 2026-11-19. Zapisana jako kierunek (etap
   9).
4. Odświeżanie lustra w każdej edytowanej wizycie (pierwszy szkic) — nie dociera do list pacjentów (U3) i nadpisuje
   stary zapis.
5. Dzisiejszy monitor załadowany na stronie głównej — ten sam powód co w GH (okna komunikatów, brak blokady w „Tylko
   odczyt”, brak ponownego montażu po przebudowie Karty).
6. Odtworzenie czytelnego źródła całego monitora jako warunek wstępny — praca porównywalna z GH dla pliku, który ma
   zniknąć.
7. Wyłączenie monitora w DocPro bez okresu „tylko do odczytu” — nie daje drogi cofnięcia.
8. Nowa wartość operacji dla unieważnienia — notatka stałaby się nieczytelna dla starszej wersji aplikacji.
9. Cofanie wpisu przez usunięcie jego notatki (wzór z GH) i automatyczna naprawa powtórek — obie drogi usuwają dane
   bez decyzji lekarza.

## Materiały analizy

Plan powstał w czterech krokach:

1. dziesięć równoległych analiz kodu (wzorzec GH, funkcje DocPro, dane, Karta dziś, moduł GH jako wzorzec kodu,
   konsumenci danych, wizyta i EDM, testy i CI, czytelne źródła, reguły kliniczne);
2. trzy niezależnie opracowane warianty magazynu, cztery sondy (zapis wizyty z Gabinetu, Kosz i wiązanie notatek z
   wizytą, przełącznik „tylko do odczytu”, braki Karty wobec monitora) i trzy niezależne oceny wariantów;
3. osiem niezależnych weryfikacji twierdzeń pierwszego szkicu w kodzie, dokumentach i historii git: 615 sprawdzonych
   twierdzeń, 124 uwagi — naniesione w tej wersji;
4. niezależny przegląd tej wersji.

Skrypty pomiarów i sond powstały w sesji roboczej i nie są w repozytorium. Sposób pomiaru mają liczby w tabeli „Stan
dzisiejszy”; wartości z „ok.” to szacunki. Testy kilku urządzeń z sond mają wejść do repozytorium w etapie 1.

## Czego nie sprawdzono

- W przeglądarce uruchomiono tylko prototyp przełącznika z 8a. Zachowanie monitora, Karty i strażnika opisano z kodu i
  z treści testów.
- Zachowania na prawdziwym telefonie (WebKit) i w powłoce `app.html`.
- Prawdziwych danych: czy usterki U1 i U2 już wystąpiły i ile notatek mają karty (DO14).
- Synchronizacji między prawdziwymi urządzeniami. Scenariusze kilku urządzeń zmierzono na produkcyjnym kodzie sejfu
  uruchomionym poza przeglądarką.
- Czy starsza wersja aplikacji i synchronizacja zachowują oznaczenie wizyty (`visitContext`) na notatce.
- Zachowania wskaźnika niezapisanych zmian po wstawieniu projekcji przy otwarciu wizyty (propozycja z etapu 4).
- Wizyty bez pomiarów (zdarzenie zdalne) w „Statusie”, na Starcie i w porównaniu wizyt.
- Co dzieje się z wpisami dziennika przy „Usuń pacjenta”, w Koszu kartoteki i po wygaśnięciu znaczników usunięcia
  notatek. „Scal pacjentów” przenosi notatki do karty docelowej (z kodu).
- Kiedy u właściciela strażnik DocPro nie działa (wyłączony przełącznik nowego Gabinetu).
- Jak zdanie instrukcji EDM § 2 pkt 10 („poprawka powstaje … jako nowa wersja zapisu”) ma się do pomiaru, że „Edytuj
  wizytę” zapisuje w tym samym wierszu z wyższą rewizją. Do wyjaśnienia poza tym planem (R-04).
- Merytoryki progów, dawek i tekstów zaleceń — nie porównywano ich z ChPL.
- Monitora bisfosfonianów.
- Czy czytelne źródło `obesity_therapy.js` da się złożyć z wersji czytelnej i późniejszych zmian bez niespodzianek —
  sprawdzono mechanikę dowodu, nie wykonano odtworzenia.
- Czasu pracy. Szacunek autora wariantu M1: 40–50% pracy GH, 12–18 PR; niepoparty pomiarem.

## Załącznik A — spis obliczeń i reguł modułu DocPro (52 pozycje)

Z = tylko w zminifikowanym kodzie, C = czytelna część pliku, D = delegowane do innego modułu (nr 15, 20, 24 —
czytelnego; nr 9 — do zminifikowanej linii `obesity_response_criteria.js`). Nazwy funkcji to krótkie nazwy z
artefaktu. Spis wykonano jednym przejściem. Drugie, niezależne przejście potwierdziło nazwy funkcji, pliki i sumy, a
poprawiło wiersze 6–8, 9, 10, 14, 19, 21–22, 25–27, 33–36, 39 i 43.

| Nr | Pozycja | Plik · funkcja | Kod |
|---|---|---|---|
| 1 | Katalog leków: 4 substancje, wiek minimalny, tabele zwiększania dawki, pominięta dawka, źródła | `obesity_therapy.js` · `C` | Z |
| 2 | BMI z pól formularza | `Y` | Z, kopia |
| 3 | Uwagi kwalifikacyjne: progi wieku, masy i BMI | `eligibility` | Z, częściowo zdublowane z `vilda_farmakoterapia.js` |
| 4–5 | Podział listy leków wg wieku; reguła „poza ChPL” z potwierdzeniem | `q`, `I` | Z |
| 6–8 | Tekst zaleceń (`ye`); tekst do schowka (`pe`, `me` — bez wiersza tytułu; kopiowanie przez `VildaSchowek.dlaSystemuSzpitalnego`); tabela dawkowania (`re`, `ue`) | `ye`, `pe`, `me`, `re`, `ue` | Z, schowek częściowo D |
| 9 | Zdania o ocenie odpowiedzi w uwagach kwalifikacyjnych i w informacjach o leku | `RZ`, `RZL` | D → kryteria, zminifikowana linia 1 (nr 43 i 47) |
| 10 | Lek z ostatniej notatki lekowej | `ie` | Z; ten sam wybór notatek co w nr 51 |
| 11–12 | Opcje listy leku z dawkami i częstością; widoczność przycisku modułu | `fe`, `ne` | Z |
| 13 | Formaty liczb, procent ze znakiem, SDS | monitor · `F`, `it`, `at` | Z |
| 14 | BMI punktu (`L`); zapis z 1 miejscem po przecinku przy dodaniu i edycji (`vt`, `Ed`) | `L`, `vt`, `Ed` | Z, kopia |
| 15 | BMI-SDS (poniżej 18 lat, znana płeć) | `ut` | D → `VildaBmi.policz` |
| 16 | Płeć z formularza albo z sejfu | `ot`, `U` | Z |
| 17 | Odczyt i sprawdzanie dat | `H`, `K`, `A` | Z, kopia |
| 18 | Wiek w miesiącach, zapis „X l. Y mies.” | `D`, `ct` | Z, kopia |
| 19 | Sprawdzenie pól przy dodaniu (masa, wiek, wzrost, data z przyszłości; bez modułu cykli także Włączenie bez daty) | `vt` | Z, wzrost częściowo C (`Hc`, `Hw`) |
| 20 | Reguły cykli przy dodaniu, edycji, usunięciu | `Ck` | D → `VildaCykleLeczenia.sprawdz` |
| 21–22 | Edycja z zachowaniem identyfikatora, przeliczenie BMI, ostrzeżenia | `Ed`, `Eb` | Z, częściowo C i D (`Hw`, `sprawdz`) |
| 23 | Kolejność punktów: po dacie, inaczej po wieku | `l`, `Eo` | Z, kopia `uporzadkuj` |
| 24 | Podział na cykle | `l` | D → `podziel` |
| 25–27 | Redukcja masy i BMI w % od Włączenia cyklu, a w cyklu bez Włączenia — od jego 1. punktu; wynik cyklu (zmiana masy od punktu odniesienia do ostatniego punktu) | `CyW`, `CyC` | Z |
| 28–29 | Czas cyklu; przerwa między cyklami | `CyC`, `CyG` | Z |
| 30 | Podpowiedź braku Włączenia | `l` | Z |
| 31–32 | Baner porządkowania wg kodów niezgodności; przydział wpisu do cyklu na żywo | `CyB`, `CyS` | Z, częściowo D |
| 33–36 | Lek z ostatniego punktu, który ma lek (`Eo`); dopasowanie listy do leku punktu i lek do zapisu przy edycji (`Eg`, `Eh`); przypisanie leku punktom bez leku (`AssignDrug`); tekst listy „– wybierz –” liczony jak brak leku (`f`) | `Eo`, `Eg`, `Eh`, `AssignDrug`, `f` | Z |
| 37–38 | Dzisiejsza data; zapasowy odczyt z sejfu | `Et`, `O` | Z |
| 39 | Dziennik: pacjent strony, wczytanie, zapis — nowy wpis ze źródłem „gabinet”, poprawka zachowuje źródło masy i wzrostu oraz komentarz poprzedniej wersji | `Dzp`, `Dzw`, `Dzdane`, `Dzz` | C, częściowo D |
| 40 | Skok z Karty: edytuj, dodaj ponownie, Włączenie | `obesityTherapyMonitorSkok` | C |
| 41 | Dawka z przecinkiem i podpowiedzi dawek | `Dwpl`, `Dwpodp` | C, częściowo D |
| 42 | Wzrost: odczyt, „Ostatni wzrost”, data pomiaru | `Hw`, `Hl`, `Hd` | C, częściowo D |
| 43 | Tablica kryteriów: 7 grup w 4 lekach, okno 12 / 16 tygodni (2 grupy dorosłych bez okna i bez progu — ocena kliniczna), kotwica, czas zwiększania dawki 16 / 4 tygodnie, próg 5 / 4 % | kryteria · `CRITERIA` | Z |
| 44–47 | Rozpoznanie leku, wybór grupy, kryterium; kotwica okna; ocena; zdania | kryteria | Z |
| 48–50 | Tygodnie oceny, punkt oceny dziecka, BMI / data / wiek | kryteria, linie 2–99 | C, kopia |
| 51–52 | Propozycje punktów z notatek; zapis listy | `obesity_migration_assist.js` | Z, nieładowany |

Poza spisem zostały drobniejsze reguły znalezione w drugim przejściu. Przy przenoszeniu trzeba je uwzględnić:

- monitor, zminifikowane: „Uzupełnij z formularza” (`Ep`: wiek, masa, wzrost z formularza głównego, data pomiaru albo
  dzisiejsza, lek z ostatniego punktu); lek do zapisu z listy monitora, a bez niej z list „Zaleceń” (`ht`, `Z`);
  odczyt i zapis listy w pamięci roboczej strony (`nt`, `rt`, `T`, `z`); wybór „Zapisz jako Włączenie (nowego cyklu)”
  / „Cykl bez Włączenia” (`Cw`); usuwanie z pytaniem z modułu cykli (`Cd`, `Q`); nadawanie identyfikatora punktu
  (`vt`); rozpoznanie płci z tekstu w sejfie (`U`);
- baner: własna pozycja „… bez daty wizyty … — uzupełnij datę” oraz dwustopniowa naprawa zmiany substancji (`CsB`,
  `CsW`, `CsP`, `CsU`, `CsZ`, `CsK`, `CyZ`);
- tabela monitora: dopisek „(pacjent)” przy masie, zwijanie zakończonych cykli, tekst „lek nie podany”;
- czytelne funkcje monitora spoza spisu: kopia listy z wizyty przekazywana do odczytu dziennika (`Dzstart`), dopisek o
  listach pacjentów (`Dzprzebieg`), wzrost nieobowiązkowy przy module cykli (`Hc`, `Hm`, `Hk`, `Hf`), zabezpieczenie
  przycisku „Wyczyść pola” po skoku;
- kryteria: `punktOceny` liczy też początek okna oceny; wiersz 43 nie wymienia rodzaju miary, granic wieku grup ani
  wzorców rozpoznania leku;
- tekst zaleceń (`ye`): własne zdania o czasie zwiększania dawki i o terminie oceny; inne zdanie o objawach z przewodu
  pokarmowego dla wieku ≥ 18 lat;
- `obesity_migration_assist.js`: parowanie notatki z pomiarem ± 7 dni, działa tylko na pustym monitorze, własna kopia
  wzoru BMI, zapis z pominięciem reguł cykli i dziennika;
- martwy kod w `obesity_therapy.js` (`xe`, `je`) — przy odtwarzaniu czytelnego źródła nie trzeba go przenosić.

## Załącznik B — pliki testów z klasyfikacją wstępną

BZ = bez zmian, PK = do przeniesienia na Kartę, WY = do wycofania przy wyłączeniu monitora, TXT = czyta dosłowny tekst
pliku produkcyjnego (zminifikowane linie albo czytelne funkcje wycięte z pliku). Klasyfikacja na poziomie pliku, z
nazw i tytułów testów. Załącznik obejmuje pliki z pomiaru w tabeli „Stan dzisiejszy” oraz pliki dobrane ręcznie, bo
dotyczą otyłości inną drogą (pliki pomocnicze testów, „Postępy”, werdykty, kwalifikacja, skok, statystyki Bazy). Lista
nie jest zamknięta.

Przeglądarkowe (`tests/e2e`, 66 plików):

| Grupa | Pliki | Klasyfikacja |
|---|---|---|
| Monitor DocPro (8) | `otylosc-cykle-rata-1`, `-rata-2`, `-rata-4`, `-rata-4-modul`, `otylosc-edycja-punktu`, `otylosc-dziennik-monitor`, `home-docpro-readonly`, `docpro-blokada-przed-odtworzeniem` | PK, potem WY; w 8a tryb edycji przełącznikiem testowym |
| Monitor i Karta w jednym pliku (4) | `otylosc-dawka`, `otylosc-wzrost-etap-1`, `-mobile`, `karta-otylosc-bez-punktu-wlaczenia` | podzielić: część monitora PK / WY, część Karty BZ |
| Skok Karta → DocPro (3 pliki w całości) | `otylosc-skok-docpro`, `otylosc-skok-lifetime`, `home-workspace-b1-obesity-point` | WY w 8a (skok znika); do tego po jednym teście w `cel-wlasny-zapis` i `sesja-bez-cudzych-danych` |
| „Zalecenia” i kwalifikacja (2) | `otylosc-kryteria-chpl`, `farmakoterapia-modul` | BZ |
| Klasyczna Karta — panel i ocena (9) | `karta-leczenie`, `-mobile`, `-etap2`, `-etap2-mobile`, `-etap3`, `karta-otylosc-cykle-rata-3`, `-rata-4`, `kotwica-okna-chpl`, `karta-rozpoznania` | BZ; teksty o DocPro do zmiany w 8a |
| Klasyczna Karta — dziennik (2) | `otylosc-dziennik-karta`, `-mobile` | zmiana z DO2–DO3 |
| Karta w Gabinecie (7) | `home-leczenie-wybor-rodzaju`, `-mobile`, `home-leczenie-wariant-a`, `-mobile`, `home-workspace-patient-b1`, `home-workspace-native-diary-lifetime`, `siatka-masa-bez-wzrostu` (w Gabinecie tylko jeden test; reszta to siatka wagi w klasycznej Karcie) | BZ i rozbudowa od etapu 2 |
| Konsumenci projekcji (18) | `postepy-doroslego-zakladka`, `postepy-doroslego-cykle`, `postepy-dziennik`, `trajektoria-dziennik`, `kursy-otylosci-cykle`, `werdykt-kursy-rata-6`, `porownanie-rata-7`, `porownanie-kontekst`, `otylosc-siatki`, `otylosc-strona`, `status-dziennik`, `-mobile`, `home-workspace-growth`, `baza-pacjentow-statystyki`, `-rozpoznania`, `-zakres`, `-grupy`, `-sekcje` | BZ; pojedyncze przypadki z DocPro do zmiany (`postepy-dziennik`, `porownanie-rata-7`) |
| Sesja i izolacja pacjenta (6) | `docpro-karty-zmiana-pacjenta`, `cel-wlasny-zapis`, `sesja-bez-cudzych-danych`, `powloka-panel-obcy-pacjent`, `powloka-moduly-przejecie`, `wyczysc-punkty-terapii` | BZ do etapu 4, potem przegląd (Karta pisze lustro); testy sterujące monitorem albo skokiem — zmiana w 8a / 8b |
| Wzmianki uboczne (7) | `dieta-dziecko-otylosc`, `klirens-ca-cit-offline`, `klirens-ph-dzm-offline`, `powloka-odnosniki-nowe-karty`, `powloka-wskazanie-kliniczne`, `przypomnienia-search-calendar`, `gh-kalkulator-zmiana-pacjenta` | BZ |

Jednostkowe (`tests/unit`, 76 plików):

| Grupa | Pliki | Klasyfikacja |
|---|---|---|
| Tekst monitora (7) | `monitor-otylosci-lek`, `monitor-otylosci-r6`, `otylosc-edycja-punktu`, `bmi-karta-monitor`, `format-sds-zero`, `otylosc-skok`, `otylosc-skok-lifetime` | TXT. Pięć pierwszych wycina funkcje o krótkich nazwach — wyrocznia etapu 3; logika PK, reszta WY. Dwa ostatnie dotyczą skoku — zmiana w 8a |
| Tekst `obesity_therapy.js` (4) | `otylosc-dawka`, `kryteria-odpowiedzi-chpl`, `kotwica-okna-chpl`, `schowek-his-przyciski` | TXT; do przepięcia przy czytelnym źródle — razem z pojedynczymi testami w `monitor-otylosci-lek` i `karta-leczenie` |
| Silniki przez API (10) | `cykle-leczenia` (76 testów), `farmakoterapia-kwalifikacja`, `baza-statystyki-otylosc`, `baza-statystyki-eksport`, `trajektoria-dziennik`, `otylosc-strona`, `werdykt-kursy-rata-6`, `werdykt-krotkie-okno-rata-7`, `postepy-doroslego-silnik`, `postepy-doroslego-cykle` | BZ; wyjątki: `postepy-doroslego-cykle` sprawdza ostrzeżenie odsyłające do monitora DocPro (zmiana tekstu w 8a), `otylosc-strona` ma też testy TXT |
| Statystyki Bazy — pozostałe (4) | `baza-statystyki-rozpoznania`, `baza-statystyki-sekcje`, `baza-statystyki-zakres`, `baza-statystyki-grupy` | BZ |
| Dziennik (2) | `dziennik-otylosci`, `postepy-listy-dziennik` | zmiana z DO1–DO3 (reguła „Włączenie i Zakończenie — w DocPro”) |
| Rejestr modułów leczenia (1) | `leczenie-wybor-rodzaju` | zmiana w etapie 2 (dziś wymaga dokładnie dwóch modułów) |
| Klasyczna Karta — tekst `vilda_auth_ui.js` (5) | `karta-leczenie` (149 wywołań `it(`, po rozwinięciu pętli 158 testów), `karta-otylosc-r6`, `otylosc-punkt-oceny`, `otylosc-siatki`, `status-dziennik` | TXT; BZ, dopóki panel się nie zmienia |
| Konsumenci z tekstem `vilda_auth_ui.js` (8) | `kursy-otylosci-cykle`, `kontekst-kliniczny`, `postepy-doroslego-widok`, `postepy-doroslego-wydruk`, `werdykt-silnik`, `home-patient-data`, `home-patient-native-diary-progress`, `home-patient-native-diary-boundary` | TXT; BZ |
| Import, eksport, sesja (13) | `main-session-owned-sections`, `gh-obesity-owned-import`, `persist-writer-authority`, `sesja-glowna-lista-gh`, `gh-punkty-rekord-pacjenta`, `patient-database-reads`, `docpro-karty-reset-tozsamosci`, `docpro-karty-zmiana-pacjenta`, `search-docpro-presentation`, `ui-intent-own-publication`, `baza-statystyki`, `home-visit-comparison-clinical`, `karta-pacjenta-historia-automat` | BZ; przegląd w etapie 4. Wyjątki: `main-session-owned-sections` wykonuje cały plik monitora (zmiana w 8b); `gh-obesity-owned-import` sprawdza odbiór skoku (zmiana w 8a); dwa pliki `docpro-karty-*` i `gh-punkty-rekord-pacjenta` używają identyfikatorów pól monitora (zmiana w 8b) |
| Skok i notatki dziennika (5) | `ui-intents`, `skok-gh-rozgloszenie`, `notatki-pacjenta-integralnosc`, `global-search`, `sejf-odczyt-najnowszej` | zmiana w 8a / 8b |
| Strażnicy repozytorium (7) | `sw-precache-stron`, `bmi-straznik`, `css-style-elementow`, `ui-intent-auth-integration`, `przyciski-kopiowania-wyglad`, `piny-wersji`, `css-sformatowany` | BZ, aktualizacja liczb i wersji; dwa ostatnie to strażnicy ogólni |
| Wzmianki uboczne (10) | `energy-dziecko-otylosc`, `gh-punkty-charakterystyka-monitor`, `gh-wznowienie-kursy`, `powloka-intencja-historia`, `powloka-klik-fokus`, `powloka-wskazanie-kliniczne`, `przelicznik-deeplink-badanie`, `shell-search-calendar-transfer`, `ton-werdyktu`, `home-preview-export` | BZ |
