# Leczenie otyłości w Karcie pacjenta — plan przeniesienia z DocPro (P-OTYLOSC-DO-KARTY)

Stan na 2026-12-23: **decyzje właściciela przyjęte 2026-12-15 i 2026-12-16, zmienione w części etapu 1 2026-12-22 (niżej);
brzmienia Z20–Z27 i miejsce zdania Z26 zaakceptowane klinicznie 2026-12-17 (PR #1343); otwarte: DO2 (d). W toku jest
etap 3.** Z etapu 0 wykonano wpisy
R-11–R-15 w liście rozbieżności EDM, pytanie prawne w instrukcji EDM § 5, zapis decyzji z 2026-12-15 i 2026-12-16
(instrukcja EDM § 2 pkt 28 i 29) oraz regułę CI dla otyłości — weszła z PR
#1295, scalonym do `audyt` 2026-12-16, razem z testami zamrażającymi z kroku 1 etapu 3. Plan powstał na wzór
`docs/GH_DO_KARTY_PLAN.md` (P-GH-DO-KARTY) i rozwija jego etap 6 w części o otyłości.

2026-12-15 właściciel przyjął według propozycji: DO1 (magazyn danych — M1), DO12 (kolejność prac), DO13 (kolejność
wpisów z jednego dnia — wariant A; akceptacja kliniczna samej reguły przy PR etapu 1) i DO14 (a) (raport stanu danych).
2026-12-16 przyjął według propozycji pozostałe decyzje z propozycją: DO2 (bez pytania prawnego d), DO3–DO7, DO8 (wariant
a, więc „Zalecenia” przechodzą do Karty — etap 7b), DO9 (b)–(d), DO10 (bez dat ChPL), DO11, DO14 (b)–(e) i DO15 (wariant
a). Tego samego dnia, w drugiej rundzie pytań, przyjął według propozycji Z10–Z19, DO16 i zapis dat ChPL (DO10). Tego
samego dnia, w trzeciej rundzie, przyjął według propozycji dopisane w przeglądzie PR #1321: DO17 (wariant b) i Z20–Z27,
a w PR #1321 zaakceptował klinicznie brzmienia Z1–Z3, Z5 i Z10–Z19 oraz zdanie Z10 dla Mysimby poniżej 18 lat bez progu
5% („Po 16 tygodniach, a następnie raz w roku lekarz oceni, czy kontynuować leczenie.”; Z10, Z27). Dnia 2026-12-17, w
PR #1343, zaakceptował klinicznie brzmienia Z20–Z27; tego dnia przyjął też, że zdanie Z26 pokazuje się także w ramce
„Kwalifikacja / uwagi wg ChPL” (tabela Z). DO9 (a) rozstrzygnął 2026-12-23: „Odtwórz z historii” (droga W2). Otwarte:
DO2 (d).

**2026-12-22 właściciel zmienił etap 1: „zrób to automatycznie, bez raportu”.** Raport stanu danych nie powstaje,
a aplikacja porządkuje wpisy sama, przy każdym odczycie. O nic nie pyta, poza jednym
przypadkiem: gdy ten sam wpis ma dwie różne treści, lekarz wybiera wersję w Karcie. Zmienia to DO14 (a)–(c), warunek „po
wyniku raportu” przy DO13 i przed etapem 4, podpowiedź leku z DO8 (d) i jeden punkt etapu 6. DO14 (d) i (e), DO11 (a)
i wybór wariantu A w DO13 zostają. Opis: „Etap 1” i zapis przy DO14.

**Tego samego dnia właściciel przyjął makietę etapu 1 i jego skutki kliniczne („Przyjmuję całość”):** plansze K1–K5
(komputer i telefon) oraz dziesięć przypadków „przed → po” PO-1…PO-10 (`ALGORITHMS.md`, P-OTYLOSC-PORZADEK). Ekrany K1–K3 są
w PR 1 etapu 1, a K4 i K5 w PR 3 (P-OTYLOSC-PRZYWROC).

**2026-12-23 właściciel przyjął makietę etapu 2 z sześcioma odpowiedziami („Przyjmuję całość”).** Zapis i stan prac: „Etap 2”.
Etapy 1 i 2 są w `audyt` (etap 2: PR #1411). Tego samego dnia właściciel polecił zacząć etap 3; kroki 2a i 2b są gotowe,
a krok 3 wykonano 2026-12-24.

Analizę i pomiary wykonano na `039e277f` (`audyt` z 2026-12-15, PWA 1.1.765). Późniejsze `c8da23f6` (#1287) i
`404d8c1d` (#1289) nie zmieniają plików otyłości. #1289 zmienia zapis wizyty (tożsamość wizyty przy zapisie;
`vilda_data_import_export.js`, `vilda_home_encounter.js`, `vilda_visit_context.js`) i dodaje odmowy zapisu przy
niezgodnej wizycie albo kartotece. Cytowane wiersze mają tę samą treść; numery w `vilda_data_import_export.js`
poprawiono, w `vilda_home_encounter.js` się nie zmieniły. Pomiarów zapisu wizyty po #1289 nie powtarzano. Ustalenia
pochodzą z kodu, dokumentacji i historii git oraz z uruchomienia produkcyjnych funkcji i kodu sejfu na fikcyjnych
danych, w kopii roboczej poza repozytorium. W przeglądarce uruchomiono tylko prototyp przełącznika „tylko do odczytu”
(etap 8a). Przed kodowaniem danego etapu pomiary trzeba powtórzyć na bieżącym kodzie (sekcja „Czego nie sprawdzono”).

Powiązane dokumenty: `docs/GH_DO_KARTY_PLAN.md` (wzorzec; zasady, decyzje D1–D12, etap 6),
`docs/KARTA_LECZENIE_PLAN.md` (dzisiejsza karta otyłości „Przegląd | Wpisy | Analiza”; jego etap 4 i decyzja D5
dotyczą miejsca tej karty w Karcie w Gabinecie — etap 2 tego planu je zmienia), `docs/PATIENT_TREATMENT.md` (sekcja
„Leczenie” i rejestr modułów — etap 2 wymaga jego aktualizacji), `docs/clinical/EDM_AGENT_GUIDE.md` i
`docs/clinical/EDM_ROZBIEZNOSCI.md` (zasady dokumentacji medycznej; R-11–R-15 dopisane razem z tym planem),
`docs/PATIENT_VISITS.md` (wizyta, Kosz, #1120), `docs/SYNC_PRZYROSTOWA_PLAN.md` (wstrzymana kolejka E3-PR0),
`docs/ZRODLA_ARTEFAKTOW.md` (łatki artefaktów), `docs/clinical/ALGORITHMS.md` (P-OTYLOSC-CYKLE, P-OTYLOSC-WZROST,
P-OTYLOSC-DZIENNIK, P-POSTEPY-DZIENNIK, P-OTYLOSC-SKOK, P-OTYLOSC-LEK, P-OTYLOSC-DAWKA, P-CHPL, P-KOTWICA,
P-FARMAKOTERAPIA oraz wpisy konsumentów projekcji: P-TRAJEKTORIA-DZIENNIK, P-OTYLOSC-SIATKI, P-OTYLOSC-STRONA,
P-STATUS-DZIENNIK).

Oznaczenia: reguły cykli leczenia to R1–R9 (bez łącznika), rozbieżności EDM to R-01–R-15 (z łącznikiem). Warianty
magazynu danych to M1–M3, drogi czytelnego źródła to W1–W3 (jak w planie GH).

Nazwy w tym dokumencie: **Karta** — zawsze Karta pacjenta; **Karta w Gabinecie** — Karta osadzona na stronie głównej
(„Przegląd › Leczenie”), **Karta w oknie** — ta sama sekcja w oknie, **klasyczna Karta** — starszy widok w
zminifikowanym `vilda_auth_ui.js`; **„Zalecenia”** — zakładka DocPro „💊 Zalecenia” (dobór leku, uwagi kwalifikacyjne,
tekst zaleceń); **monitor** — zakładka DocPro „📈 Monitorowanie leczenia” (tabela punktów, dodawanie, edycja); **wpis**
— jeden pomiar leczenia: Włączenie, Kontynuacja albo Zakończenie; **zdarzenie przebiegu** — wpis, od którego zależą
cykle i listy pacjentów: Włączenie, Zakończenie, zmiana leku i pierwszy wpis cyklu; **magazyn** — miejsce, w którym
aplikacja trzyma wpisy leczenia (dziś dwa: lista w wizycie i dziennik); **dziennik** — wpisy zapisane jako notatki
pacjenta; **lista w wizycie** — `obesityTherapyPoints` w zapisie wizyty; **lustro** (w skrócie: kopia) — lista w
wizycie będąca kopią dziennika; **projekcja** — lista złożona przy odczycie z dziennika i listy w wizycie; **punkt** —
nazwa wpisu w monitorze DocPro i pozycja listy w wizycie; **dawny punkt** — punkt listy w wizycie, którego nie ma w
dzienniku; **punkt lustra** — punkt zapisany z projekcji, czyli kopia wpisu dziennika: ma w polu `dziennik`
identyfikator wpisu (`dziennik.entryId`) albo — w lustrach zapisanych bez tego pola — identyfikator wpisu dziennika
(`otyl-…`, `otylm-…`); **najpóźniej zapisana wizyta** — zapis wizyty o najpóźniejszym `savedAtISO` (chwila utworzenia
tego zapisu; „Edytuj wizytę” jej nie zmienia); z niego sejf liczy listy pacjentów. Zwykle to ostatnia wizyta pacjenta;
wyjątek: wizyta zapisana dziś z wcześniejszą datą medyczną (np. uzupełnienie wizyty z marca) jest „najpóźniej
zapisana”, choć według daty nie jest najnowsza; **fakty list** — to, od czego zależą listy pacjentów: czy ostatni
punkt jest Zakończeniem, lek ostatniego punktu, leki wszystkich punktów, istnienie jakiegokolwiek punktu; **żółta
linia** — stała informacja w Karcie „Listy pacjentów zobaczą zmianę po zapisie wizyty.”, pokazywana, gdy fakty list w
najpóźniej zapisanej wizycie różnią się od projekcji (etap 4).

## Po co

Właściciel stopniowo rezygnuje z podstrony DocPro na rzecz Karty pacjenta. Leczenie GH / IGF-1 jest już prowadzone w
Karcie, a w DocPro jest tylko do odczytu (krok 5a planu GH, #1276). Leczenie otyłości jest następne: decyzja D3 planu
GH (2026-12-01) mówi, że do Karty przechodzą terapie prowadzone w czasie, a kierunek z 2026-12-14 — że DocPro ma
docelowo służyć tylko do liczenia i niczego nie zapisywać dla konkretnego pacjenta.

Karta „Leczenie otyłości” w DocPro ma dwie zakładki: „Zalecenia” (dobór leku, uwagi kwalifikacyjne, tekst zaleceń dla
pacjenta) i „Monitorowanie leczenia”. Etapy 1–8 tego planu przenoszą do Karty monitorowanie. Dla „Zaleceń” właściciel
2026-12-16 wybrał drogę wzorem GH (DO8 a): przy Włączeniu w Karcie lekarz widzi uwagi kwalifikacyjne i kopiuje tekst
zaleceń (etap 7b), a sama zakładka zostaje w DocPro jako narzędzie do liczenia i kopiowania, bez zapisu dla pacjenta.
Wariant „Zalecenia” tylko w DocPro odrzucono.

Dziś leczenie otyłości jednego pacjenta żyje w dwóch miejscach. Karta pokazuje przebieg, ocenę wg ChPL i dziennik
wpisów, ale dodać w niej można tylko Kontynuację, i tylko w trwającym cyklu. Włączenie, Zakończenie i zmianę leku
lekarz wpisuje w DocPro. Karta odsyła tam trzema przyciskami: „Włączenie w DocPro →” (gdy nie ma trwającego cyklu),
„Edytuj w DocPro →” (przy wpisie zmieniającym przebieg) i „Dodaj ponownie w DocPro →” (przy usuniętym wpisie tego
rodzaju). Pacjent bez żadnego wpisu nie ma w Karcie przycisku rozpoczęcia leczenia. Gdy ma notatkę o leku na otyłość,
Karta pokazuje kartę „Leczenie otyłości — lek (wg notatek)” z podpowiedzią, żeby Włączenie dodać w DocPro; bez takiej
notatki nie pokazuje nic.

Wniosek z analizy: to nie jest budowa modułu od zera, jak przy GH. Widok, ocena, dziennik i reguły cykli są już w Karcie
albo w czytelnym module wspólnym. Brakuje wpisu zdarzeń zmieniających przebieg leczenia, miejsca w rejestrze modułów i
kilku funkcji monitora. Przed pierwszym kodem trzeba jednak rozstrzygnąć dwie sprawy: dwa magazyny danych (GH tego nie
miał) i wpisy robione poza wizytą (w GH zakazane od 2026-12-07, R-01; w otyłości wprowadzone decyzją nr 2 z
2026-11-17/18). Magazyn danych rozstrzygnął właściciel 2026-12-15 (DO1: M1); wpisy poza wizytą rozstrzygnął 2026-12-16
(DO2; pytanie prawne z punktu d otwarte).

## Najważniejsze ustalenia

1. **Źródłem prawdy o leczeniu otyłości jest już dziś dziennik** (notatki pacjenta), a nie lista w zapisie wizyty.
   Monitor DocPro u zapisanego pacjenta zapisuje do dziennika, a Karta, „Status”, „Postępy” i siatki czytają dziennik.
2. **Listy pacjentów czytają kopię.** Listy „Leczenie otyłości: aktualnie / kiedykolwiek / lek X” i oś czasu sejfu
   biorą listę punktów z jednego zapisu wizyty: tego, który został po raz pierwszy zapisany najpóźniej. Kopię odświeża
   dziś tylko zapis wizyty z DocPro.
3. **Trzy osobne analizy wykonawcy — zasad dokumentacji, danych na kilku urządzeniach oraz pracy lekarza i kosztu —
   wskazały ten sam wariant magazynu:** dziennik zostaje źródłem, a kopię w wizycie pisze Karta (M1) — z poprawkami,
   które ten plan przejmuje. To jedyny wariant, który nie odwraca żadnej zapisanej decyzji właściciela i w którym praca
   na dwóch urządzeniach nie niszczy źródła. Kilka decyzji plan jednak zawęża albo zmienia — wymienia je tabela „Co ten
   plan robi z zapisanymi decyzjami”, przy większości z nich ze wskazaniem decyzji (DO), w której właściciel ma je
   potwierdzić. 2026-12-15 właściciel przyjął M1 razem z potwierdzeniami z DO1; potwierdzenia z pozostałych decyzji
   przyjął 2026-12-16.
4. **Pomiary znalazły sześć usterek istniejących dziś**, niezależnych od przeniesienia (sekcja „Usterki istniejące
   dziś”). Dwie mogą już dotyczyć prawdziwych danych: zdublowane wpisy, gdy zapis wizyty dotarł na drugie urządzenie
   bez notatek dziennika, i kolejność Zakończenia i Włączenia z tego samego dnia — po zmianie leku jednego dnia
   pacjent znika z list „aktualnie leczeni”. Raport, który miał to policzyć, nie powstaje (decyzja z 2026-12-22):
   aplikacja porządkuje takie wpisy sama, przy odczycie (etap 1).
5. **Kolejność prac jest inna niż w GH:** najpierw poprawki odczytu, dzięki którym żadne urządzenie nie zdubluje
   wpisów ani nie pomyli ich kolejności (etap 1, bez zdarzeń przebiegu w Karcie), dopiero potem zapis z Karty.
   Poprawka odczytu musi być na wszystkich urządzeniach, zanim Karta pierwszy raz zapisze kopię.
6. **Zakładkę monitora w DocPro da się przełączyć na „tylko do odczytu” bez przepisywania jej kodu** — sprawdzono to
   na prototypie w przeglądarce. Reguły cykli i zapis dziennika są już w czytelnych, przetestowanych plikach.

## Czym to przeniesienie różni się od GH

| Obszar | GH | Otyłość | Skutek dla planu |
|---|---|---|---|
| Magazyn danych | jeden: lista `ghTherapyPoints` w zapisie wizyty | dwa: lista `obesityTherapyPoints` w zapisie wizyty i dziennik w notatkach pacjenta | pierwsza decyzja (DO1) — przyjęta 2026-12-15: M1, dziennik źródłem, lista w wizycie kopią |
| Wpis poza wizytą | zakazany (R-01, 2026-12-07) | dziennik powstał właśnie po to (decyzja właściciela nr 2 z 2026-11-17/18) | wyjątek potwierdzony 2026-12-16 w zawężonym zakresie: poza wizytą tylko Kontynuacja z masą od pacjenta i „Wybierz wersję” (DO2; pytanie prawne DO2 d otwarte) |
| Usuwanie | punkt z bieżącej wizyty można usunąć; punkt z wcześniejszej dostaje unieważnienie z przyczyną, bez cofania (R-02) | „Usuń” bez przyczyny, z „Cofnij” i „Przywróć” | dwa modele wg rodzaju wpisu, przyjęte 2026-12-16 (DO3) |
| Równoległa praca na dwóch urządzeniach | późniejszy zapis tej samej wizyty wygrywa w całości — także lista punktów | każda wersja wpisu to osobna notatka; nic nie ginie, możliwy jest konflikt dwóch wersji, który rozstrzyga lekarz | powód, dla którego dziennik zostaje źródłem |
| Która wizyta jest „najnowsza” | wg dnia klinicznego (`VildaHomeVisitComparisonModel.latest`) | sejf liczy listy z wizyty zapisanej po raz pierwszy najpóźniej (`savedAtISO`) | reguła „nowa albo najpóźniej zapisana wizyta” (zasada 4, DO4) |
| Kalkulator dawki | duży, z programami lekowymi i opakowaniami | nie ma; dawka punktu to tekst, podpowiedzi z tabeli ChPL | kalkulator z etapu 3 GH nie ma odpowiednika; odpowiednikiem „Kopiuj zalecenia” z tego etapu jest etap 7b (DO8 a, przyjęta 2026-12-16); potrzebny katalog leków jako dane |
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

### Moduł w DocPro

- **„Zalecenia”** (`obesity_therapy.js`, 32 956 B, w całości zminifikowany; od 2026-12-23 czytelny). Wybór substancji i preparatu (Wegovy,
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
  na Kontynuację”, „Usuń to Zakończenie”), inne tylko przygotowują formularz: otwierają edycję („Edytuj wizytę …”,
  „Uzupełnij datę”) albo czyszczą pola nowego punktu i pokazują wskazówkę („Dopisz Zakończenie przed …”).
- Oba pliki ładuje tylko `docpro.html`. `obesity_migration_assist.js` (9 194 B) od 2026-07-05 nie ładuje żadna strona.
- Monitor nie sprawdza, czy jest wczytany pacjent. Bez pacjenta punkty zostają w formularzu. U wczytanego, zapisanego
  pacjenta, przy odblokowanym sejfie, dodanie, poprawka i usunięcie punktu zapisują się od razu w dzienniku (komunikat
  „Zapisano w dzienniku leczenia — wpis widać w Karcie pacjenta i na innych urządzeniach.”). Lista w wizycie zmienia
  się dopiero z zapisem wizyty: „Zapisz zmiany” (bez dostępu do Gabinetu polecenie nazywa się „Zapisz dane” — tej
  nazwy używają też komunikaty monitora), Ctrl+S albo „Zakończ wizytę”.
- Zapis do dziennika ma wyjątki. Trzy drogi zmieniają listę bez dziennika: naprawa z banera „Zmień … na Kontynuację”,
  „Ustaw” leku (po potwierdzeniu wpisuje lek wszystkim punktom bez leku) i funkcja `obesityTherapyMonitorSetPoints`.
  Dwie ostatnie omijają też reguły cykli. Czwarty przypadek: gdy dziennik nie jest jeszcze wczytany (pierwszy odczyt
  450–900 ms po wczytaniu pacjenta) albo odczyt się nie udał, zmiana zostaje tylko w formularzu, bez komunikatu, i
  znika przy następnym odczycie dziennika (monitor zastępuje wtedy listę formularza projekcją). Przy błędzie zapisu
  monitor pokazuje komunikat, a zmiana też zostaje tylko w formularzu do następnego odczytu. Przy konflikcie wersji (i
  każdej innej odmowie planu zapisu) monitor pokazuje komunikat i od razu ponownie czyta dziennik — u pacjenta z
  dziennikiem zmiana znika wtedy z formularza natychmiast, mimo komunikatu (z kodu; nie sprawdzono w przeglądarce).
  **Od etapu 1 (2026-12-22, M7)** naprawa z banera zapisuje się w dzienniku, a lista z `obesityTherapyMonitorSetPoints`
  jest listą, do której dziennik dokłada swoje wpisy. Z trzech dróg zostaje „Ustaw”. Czwarty przypadek też jest
  zamknięty: zmiana sprzed odczytu dziennika czeka na niego, a po błędzie zostaje na liście i jest ponawiana (etap 1,
  punkt 6).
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
- „Postępy” (`vilda_postepy_doroslego*.js`), werdykty trajektorii w Karcie, siatki, „Status” i statystyki Bazy
  pacjentów czytają projekcję; trajektoria na stronach wzrostu i porównanie kliniczne wizyt czytają listę w wizycie
  (sekcja „Dane: dwa magazyny”). Żadne z nich nie jest przedmiotem przeniesienia.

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
  punktami bez masy albo bez rodzaju, które zostają w liście wizyty. Punkt o nieznanym rodzaju nie pokazuje się w
  projekcji, więc lustro pisane z projekcji go pomija — zostaje tylko w starszych zapisach wizyt.
- Monitor DocPro u zapisanego pacjenta (sejf odblokowany, karta należy do pacjenta) pracuje na dzienniku: pokazuje
  projekcję, zmiany zapisuje jako wersje wpisu, a przy zapisie wizyty utrwala w niej **lustro**. Nie przywraca
  usuniętych wpisów i nie rozstrzyga konfliktów — to robi tylko Karta.
- **Projekcję czytają:** karta leczenia, „Status”, siatki, „Postępy”, werdykty i statystyki Bazy pacjentów; „Historia”
  — tylko u pacjenta, który ma wpisy dziennika.
- **Samą listę z zapisu wizyty czytają:** sejf (listy pacjentów „Reguła: otyłość · … · aktualnie leczeni /
  kiedykolwiek leczeni”, lista wg nazwy leku, oś czasu), porównanie kliniczne dwóch wizyt
  (`vilda_home_comparison_clinical.js`; leczenie z listy w wizycie, a masy od pacjenta między wizytami — z dziennika),
  trajektoria na stronach wzrostu (`growth-basic-module.js`, `vilda_advanced_growth.js`), opis leczenia na karcie
  Startu (`vilda_home_patient.js`), sekcja Startu „Monitorowanie w ostatniej zapisanej wizycie”
  (`vilda_home_visit_projection.js`), „Historia wersji” (`vilda_version_history_ui.js` — liczy punkty w wersji zapisu
  wizyty) oraz kompletność karty i licznik w Bazie (`vilda_patients_list.js`).
- **Który zapis wizyty czyta sejf.** Listy pacjentów i oś czasu biorą listę z zapisu o najpóźniejszym `savedAtISO`,
  czyli z wizyty, którą po raz pierwszy zapisano najpóźniej (`vilda_vault.js:15508`, `:15826–15830`). To nie zawsze
  wizyta najnowsza klinicznie ani ostatnio poprawiana: poprawka przez „Edytuj wizytę” zapisuje w tym samym wierszu i
  zachowuje `savedAtISO` (`vilda_vault.js:4238`, `:12870`; `vilda_data_import_export.js:1583`). Tak samo działa każde
  kolejne „Zapisz zmiany” w rozpoczętej wizycie, która ma już swój zapis (formularz Gabinetu i DocPro w powłoce
  aplikacji): ten sam wiersz, wyższa rewizja, `savedAtISO` bez zmiany (`revisionTarget`,
  `vilda_home_encounter.js:596–613`; `vilda_data_import_export.js:1550`, `:1583`; z kodu i z sondy na module, nie w
  przeglądarce). Wyjątki: ponowny zapis tej samej wizyty funkcją `savePatient` — tak zapisuje droga bez formularza
  wizyty Gabinetu, np. samodzielnie otwarty `docpro.html` (poza powłoką aplikacji)
  (`vilda_data_import_export.js:1514–1515`, `:1583`; z kodu) — tworzy nowy zapis z nową chwilą (pomiar na kodzie
  sejfu); „Przywróć tę wersję” w Historii wersji też tworzy nowy zapis z bieżącą chwilą, a edycja pomiaru w klasycznej
  Karcie nadaje bieżącą chwilę najnowszemu zapisowi (`vilda_auth_ui.js:7089`; ten zapis i tak był najpóźniejszy).
- **Od czego zależą listy.** „Aktualnie leczeni” — od tego, czy ostatni punkt jest Zakończeniem, i od jego leku.
  „Kiedykolwiek lek X” — od leku rozpoznanego w dowolnym punkcie. Lista wg nazwy leku — od tekstu leku albo substancji
  („kiedykolwiek”: dowolnego punktu; „aktualnie”: ostatniego punktu, jeśli nie jest Zakończeniem) oraz od notatek o
  leku. „Kiedykolwiek leczeni” — od istnienia jakiegokolwiek punktu.
- **Kto dziś zmienia listę w wizycie:** zapis wizyty z dowolnej strony (przenosi listę z formularza), monitor DocPro
  (lustro), Szybka ścieżka (`retainPatientFacts` kopiuje listę z poprzedniej wizyty do pustej), nowa wizyta
  (dziedziczy listę ostatniej wizyty wg dnia klinicznego), „Scal pacjentów” oraz „Przywróć tę wersję” w Historii
  wersji (zapisuje starą wersję wizyty jako nowy, najpóźniejszy zapis — razem ze starą listą; `restoreSnapshotAsNew`,
  `vilda_vault.js:12870`).
- Właściciel 2026-11-19 wybrał wariant „bez zmiany sejfu”: listy liczone z listy w wizycie, w Karcie „Popraw” i „Usuń”
  tylko przy Kontynuacji, a Włączenie i Zakończenie poprawia się w DocPro. Dlatego zdarzenia przebiegu zostały w
  DocPro, który jako jedyny odświeża lustro.
- Jedno kliknięcie w monitorze zapisuje wpis w dzienniku. Lustro to osobna czynność lekarza — zapis wizyty.

### Usterki istniejące dziś (zmierzone)

Pomiary wykonano na produkcyjnych funkcjach i kodzie sejfu, na fikcyjnych danych. Usterki nie zależą od przeniesienia;
etap 1 usuwa te, które da się usunąć bez zdarzeń przebiegu w Karcie.

| Nr | Usterka | Skutek | Gdzie w planie |
|---|---|---|---|
| U1 | Lustro dociera przed notatkami albo bez nich: urządzenie ma zapis wizyty z lustrem, a nie ma wszystkich notatek dziennika. Punkty lustra są wtedy brane za dawne punkty i przy pierwszym zapisie przenoszone do dziennika jako nowe wpisy. Pełna synchronizacja niesie wizyty i notatki razem i powtórek nie daje (pomiar). Stan powstaje, gdy zapis wizyty dotrze osobno. Kod synchronizacji ma też drogę pojedynczych zmian — zapis wizyty i każda notatka to osobne zdarzenie (`vilda_vault.js:16421`, `vilda_sync_integration.js:504–528`); gdy zdarzenie notatki dotrze później albo wcale, powstają powtórki (pomiar). To samo może dać scalanie urwane między wizytami a notatkami (`vilda_vault.js:16565`, `:16568`; z kodu, nie odtworzono). Nie wiadomo, którą drogą synchronizują się urządzenia właściciela ani jak często to się zdarza | pomiar (brak wszystkich notatek): 5 punktów zamiast 3 — obok każdego wpisu staje jego powtórka ze źródłem „gabinet” i bez komentarza; niezgodność „dwa Włączenia w cyklu”. Gdy brakuje jednej z dwóch notatek: 4 zamiast 3 | etap 1, punkty 1 i 2 (P-OTYLOSC-PORZADEK, 2026-12-22) |
| U2 | Wpisy z tą samą datą stoją w kolejności notatek, a sejf oddaje notatki od najnowszej (`vilda_vault.js:15342`, `:15434`; `vilda_cykle_leczenia.js:1101–1106`, `:197`). Wpis zapisany albo poprawiony później staje więc przed wcześniejszym | Zakończenie, a po nim Włączenie z tą samą datą (zmiana leku) od razu po zapisie składają się w jeden cykl z niezgodnością „dwa Włączenia”, a przy innym leku także „zmiana substancji” (pomiar). Późniejsza poprawka Zakończenia odwraca kolejność z powrotem, poprawka Włączenia znów ją psuje. To samo dzieje się z dawną parą z jednego dnia po pierwszym zapisie w dzienniku. Lustro zapisane z takiej projekcji kończy się Zakończeniem, więc pacjent znika z list „aktualnie leczeni” i „aktualnie lek X”, choć tego dnia włączono nowy lek (pomiar). Projekcja też pokazuje cykl jako zakończony, więc żółta linia z etapu 4 tego nie wykryje | etap 1; DO13 (zmiana kliniczna) |
| U3 | Zmiana zapisana w starszej, edytowanej wizycie nie trafia do list pacjentów, bo sejf czyta najpóźniej zapisaną wizytę | lista pacjentów pokazuje stan sprzed zmiany | zasada 4; etap 4 |
| U4 | Wizyta z lustrem trafia do Kosza; wpis dziennika zostaje. Podobnie działa „Przywróć tę wersję” w Historii wersji: zapisuje starą wersję wizyty ze starą listą jako nowy, najpóźniejszy zapis | Karta pokazuje leczenie „zakończone”, lista pacjentów — „trwa”; przywrócenie wizyty z Kosza przywraca stare lustro (pomiar w obu przypadkach) | etap 4 (żółta linia); DO4 |
| U5 | Usunięcie notatki wersji na poziomie sejfu zmienia wpis bez komunikatu: usunięcie najnowszej wersji cofa wpis do poprzedniej treści, usunięcie notatki wycofania przywraca usunięty wpis, usunięcie wersji środkowej daje stan „konflikt”, a usunięcie jedynej notatki usuwa wpis z dziennika (gdy jest lustro, punkt wraca jako dawny punkt i następny zapis przenosi go jako nowy wpis ze źródłem „gabinet”, bez komentarza). Interfejs notatek ukrywa wpisy dziennika, ale starsza wersja aplikacji pokazuje je jak zwykłe notatki | w Karcie nie ma śladu zmiany; w sejfie zostaje tylko znacznik usunięcia notatki (kasowany po 365 dniach) | etap 1, punkt 4 (P-OTYLOSC-PORZADEK, 2026-12-22): ocena wg ChPL czeka, gdy zapis wizyty zna wersję, której nie ma; DO14 (e); R-15 |
| U6 | Monitor: trzy drogi zmieniają listę bez dziennika, czwarta gubi zapis, gdy dziennik nie jest wczytany | zmiana istnieje tylko w formularzu jednej wizyty i może zniknąć przy następnym odczycie | etap 1, punkt 6 — naprawa z banera „Zmień … na Kontynuację” i `obesityTherapyMonitorSetPoints` (M7) oraz zmiana sprzed odczytu dziennika albo po błędzie zapisu (zrobione 2026-12-22); „Ustaw” — etap 8a; R-13 |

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
| Wiek wpisu podawany ręcznie (pola „Wiek (lata)” i „Wiek — mies.”) | nie ma — Karta liczy wiek z daty urodzenia albo z wcześniejszego wpisu; bez obu bierze wiek ostatniego wpisu albo zapisuje 0 |
| Wybór leku z listy i podpowiedzi dawek wg ChPL | nie ma — dawka podpowiadana tylko z ostatniego wpisu |
| Pytanie potwierdzające przy zmianie przebiegu; wybór „cykl bez Włączenia” | pytanie przy „Popraw” jest od 2026-12-22 (P-OTYLOSC-PRZYWROC); wyboru „cykl bez Włączenia” nie ma |
| Sprawdzenie reguł cykli przy przywracaniu wpisu | jest od 2026-12-22, z powodem przy wpisie (P-OTYLOSC-PRZYWROC; dotyczy tylko Kontynuacji) |
| Pytania przed zapisem poprawki: usunięcie dawki, usunięcie wzrostu, zmiana punktu odniesienia oceny (decyzje z 2026-09-13) | nie ma — są tylko w zminifikowanym kodzie monitora |
| Podpowiedź przy wpisie „Ta wizyta trafi do cyklu …” | nie ma |
| Baner „Zapis wymaga uporządkowania.” z naprawą | komunikat i wstrzymana ocena; naprawa w DocPro |
| Tabela z kolumnami „Wiek”, „BMI-SDS”, „Redukcja masy”, „Redukcja BMI” na wiersz | częściowo — „Wpisy” mają datę, dawkę, masę, wzrost, BMI, komentarz; nie ma też zwijania zakończonych cykli („Pokaż punkty (N)”) |
| Podpowiedź leku z notatek („Ustaw”) | nie ma |
| „Zalecenia”: dobór leku, uwagi kwalifikacyjne, tekst zaleceń, kopiowanie | nie ma (DO8, etap 7b) |
| Ocena wg ChPL, wykres dawki, wybór źródła siatek, wybór wersji, przywracanie usuniętych wpisów | **tylko w Karcie** |

## Sprawa do rozstrzygnięcia przed kodem: dwa magazyny i wpis poza wizytą

Magazyn danych rozstrzygnął właściciel 2026-12-15: wariant M1 (DO1). Wpis poza wizytą rozstrzygnął 2026-12-16 (DO2), bez
pytania prawnego z punktu (d).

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

| Wariant | Na czym polega | Co spełnia | Czego wymaga albo co łamie | Oceny 0–10: zasady i decyzje / dane na kilku urządzeniach / praca lekarza i koszt |
|---|---|---|---|---|
| **M1 — dziennik źródłem, lista w wizycie lustrem** (propozycja) | Wszystkie wpisy zapisuje Karta do dziennika. Zdarzenia przebiegu wpisuje się tylko w otwartej wizycie w Karcie w Gabinecie. Kontynuacja z masą od pacjenta zostaje poza wizytą. Lustro w wizycie pisze Karta. | decyzję nr 2 w części o masie od pacjenta; „bez zmiany sejfu”; R-01 dla zdarzeń przebiegu; istniejące dane i widoki bez nowej migracji (dawne punkty nadal przenosi pierwszy zapis w dzienniku) | zapisanego wyjątku od R-01 dla pomiaru od pacjenta i od zasady 3 planu GH; zawęża drugą część decyzji nr 2 („monitorowanie oddzielone od wizyt”): zdarzenia przebiegu wymagają wizyty; jednego, pilnowanego miejsca pisania lustra | 7 / 7 / 7 |
| M2 — wszystko w wizycie, jak GH | Jedynym magazynem jest lista w wizycie; dziennik zostaje wygaszony. | zasadę 3 planu GH dosłownie; R-01 bez wyjątku | zmiany decyzji nr 2 (pomiar od pacjenta musiałby być wizytą, np. „Poradą zdalną”); przeniesienia dziennika z powrotem do wizyt; źródło ginie przy równoległym zapisie tej samej wizyty | 4,5 / 3 / 3 |
| M3 — dwa magazyny o rozłącznych rolach | Zdarzenia przebiegu i pomiary z gabinetu są punktami wizyty jak w GH; dziennik przyjmuje tylko pomiary od pacjenta. | decyzję nr 2 w części o masie od pacjenta; R-01; brak lustra | odwrócenia tego, co działa od 2026-11-19 (#997: monitor zapisuje do dziennika każdy punkt); dwóch modeli poprawiania w jednej tabeli; najważniejsze wpisy trafiają do słabiej chronionego magazynu | 5,5 / 4 / 4,5 |

Trzy warianty opracowano osobno, a trzy osobne analizy wykonawcy (z tej samej sesji roboczej) porównały je z trzech
stron: zasad dokumentacji i zapisanych decyzji, integralności danych przy pracy na kilku urządzeniach oraz pracy
lekarza i kosztu. Wszystkie trzy wskazały M1 z poprawkami. Rozstrzygnęły pomiary:

- **Dwa urządzenia, ta sama wizyta.** Przy zwykłym zapisie i synchronizacji późniejszy zapis tej samej wizyty wygrywa
  w całości; listy punktów sejf scala tylko po „Scal pacjentów”. Pomiar: Zakończenie dopisane na urządzeniu A znika po
  późniejszej poprawce tej samej wizyty na urządzeniu B. W M2 i M3 ginie wtedy źródło, a lista pacjentów dalej
  pokazuje, że leczenie trwa. W M1 ginie tylko kopia — wpis zostaje w dzienniku i projekcja jest pełna. Lista
  pacjentów też pokazuje wtedy „trwa”, ale tylko do następnego zapisu lustra (stąd żółta linia w etapie 4).
- **Poprawka wizyty zapisuje w tym samym wierszu.** „Edytuj wizytę” i każdy kolejny zapis rozpoczętej wizyty, która ma
  już swój zapis, zapisują przez `updateSnapshotPayload`: rośnie rewizja, a wersji sprzed poprawki nie ma
  (`vilda_data_import_export.js:1583`, `vilda_vault.js:4224–4238`; pomiar; R-14). W dzienniku każda wersja wpisu jest
  osobną notatką zapisaną raz. Przeniesienie zdarzeń przebiegu do listy wizyty (M2, M3) byłoby krokiem wstecz wobec
  instrukcji EDM § 2 pkt 6.
- **M2 wymaga zmiany decyzji nr 2** i przeniesienia dziennika z powrotem do wizyt. Szacunek autora wariantu: 1,5–2
  razy praca GH. Uwaga wspólna dla wszystkich wariantów: dziennik nie przechowuje zapisanego BMI punktu bez wzrostu
  ani pól nieznanych. Gubi je już dzisiejsze przeniesienie dawnych punktów do dziennika (pomiar), a więc także
  projekcja i lustro.
- **M2 i M3 nie znoszą starszej wersji aplikacji.** Po przełączeniu żadne urządzenie ze starszą wersją nie mogłoby
  niczego zapisać, a blokady starszych wersji w aplikacji nie ma (`docs/PATIENT_VISITS.md`, „Zgodność i wycofanie”).
  M1 nie zmienia dotychczasowych pól ani sejfu — dodaje tylko pola wersji w metadanych notatki, które starsza wersja
  aplikacji pomija (zasada 7) — więc kod każdego etapu do 8a cofa jeden mały PR; wpisy już zapisane zostają.
- **M1 w kształcie z pierwszego szkicu miał błąd.** Szkic zakładał, że zapis każdej edytowanej wizyty odświeża listy
  pacjentów. Nie odświeża, jeśli nie jest to najpóźniej zapisana wizyta (U3). Stąd zasada 4 i kolejność etapów.

Propozycja wykonawcy: **M1 z poprawkami** (zasady i etapy niżej). Uzasadnienie w skrócie:

- Dziennik jest źródłem prawdy już dziś. M1 nie zmienia dotychczasowych pól ani sejfu (dochodzą tylko dodatkowe pola
  wersji — zasada 7) i nie wymaga nowej migracji (dawne punkty nadal przenosi pierwszy zapis w dzienniku).
- Podział „zdarzenie przebiegu / zwykła Kontynuacja” już istnieje w kodzie (`zmianaPrzebiegu`). Dziś decyduje, co
  wolno poprawić w Karcie, a co odsyła do DocPro. Po przeniesieniu ta sama granica decyduje, co wymaga nowej albo
  najpóźniej zapisanej wizyty i zapisu wizyty od razu. Otwartej wizyty wymaga ponadto każda Kontynuacja ze źródłem
  „Gabinet” (DO2 a, e).
- Listy pacjentów zależą od zdarzeń przebiegu. Jeżeli takie zdarzenia powstają wyłącznie w nowej albo najpóźniej
  zapisanej wizycie, jej zapis niesie świeże lustro i listy są aktualne bez zmiany sejfu. Kontynuacja wpisana poza
  wizytą list nie zmienia. Przypadki, w których listy mimo to czytają starą listę (Kosz, „Przywróć tę wersję”, zapis z
  urządzenia bez cudzych notatek, zapis innej wizyty po pierwszym zapisie rozpoczętej wizyty — etap 4, „Która
  wizyta”), pokazuje żółta linia.
- Kolejność zapisu jest bezpieczna: najpierw wpis w dzienniku, potem lustro i zapis wizyty. Gdy zapis wizyty się nie
  uda, wpis nie ginie; nieaktualne są najwyżej listy pacjentów, a Karta to pokazuje. W nowej, jeszcze niezapisanej
  wizycie przed pierwszym wpisem zapisuje się sama wizyta (etap 4, DO4 f).

Zasada 3 planu GH brzmi: „Bez drugiego magazynu. Nie powielamy rozwiązania z otyłości, gdzie wpisy z Karty są osobnymi
notatkami scalanymi z punktami wizyty.” Została napisana dla GH. M1 zostawia dla otyłości właśnie ten układ, więc
zasady 3 nie spełnia dosłownie. Zmienia tyle, że jest jedno źródło prawdy i jedna droga zapisu, a listy w wizycie nikt
nie edytuje. **To świadome odstępstwo, potwierdzone przez właściciela 2026-12-15 (DO1 a).** Jego koniec to etap 9:
listy pacjentów czytają dziennik, a lustro znika.

### Co ten plan robi z zapisanymi decyzjami

| Decyzja właściciela | Co mówi | W tym planie |
|---|---|---|
| 2026-09-13, OBESITY-EDIT-1 i -2 | pytanie przed zapisem poprawki, która usuwa dawkę albo wzrost albo zmienia punkt odniesienia oceny | **przeniesione** — etap 6 |
| 2026-09-13, OBESITY-PREFILL-1 | „Uzupełnij z formularza” nie podstawia dawki; lek przy Kontynuacji bierze z poprzedniego punktu | **nie przechodzi do Karty** — 2026-12-16 (DO5 b): okno wpisu w Karcie podpowiada dawkę z ostatniego wpisu, jak dziś; w monitorze bez zmian |
| 2026-09-30, projekt cykli (P-OTYLOSC-CYKLE rata 1): reguła R3 i „remisy w kolejności tablicy” | wpisy z tą samą datą stoją w kolejności tablicy; nowy punkt staje przed remisami, jeśli tak spełnia reguły; przypadek CY-8: Zakończenie przed Włączeniem | wynik CY-8 **zostaje**; zasada remisów **zmieniona** w etapie 1 — wariant A wybrany 2026-12-15 (DO13); zmiana kliniczna, akceptacja przy PR etapu 1 |
| 2026-11-17/18, nr 2 (zdanie o masie od pacjenta; ten sam wpis nazywa „decyzją nr 2” także wstrzymanie werdyktu przy konflikcie wersji) | masa od pacjenta nie może być nową wersją ostatniej wizyty; monitorowanie oddzielone od wizyt | **zostaje** dla pomiaru od pacjenta; **zawężona**: zdarzenia przebiegu wymagają otwartej wizyty, a pomiar ze źródłem „Gabinet” znika z okna poza wizytą — to zmienia przyjęte okno „+ Kontynuacja” z wyborem źródła (DO2, przyjęta 2026-12-16) |
| 2026-11-17/18, ustalenie (1) z listy „Przyjęte” (P-OTYLOSC-DZIENNIK) | poprawka to nowa wersja; usunięcie można cofnąć; przy konflikcie lekarz wybiera wersję | **zostaje** dla zwykłej Kontynuacji; zdarzenie przebiegu z wcześniejszej wizyty dostaje unieważnienie z przyczyną, a dodane w bieżącej wizycie usuwa się z możliwością cofnięcia (DO3, 2026-12-16) |
| 2026-11-19, „bez zmiany sejfu” | listy pacjentów z listy w wizycie | **zostaje** — potwierdzone 2026-12-15 (DO1 b); etap 9 zmieniłby ją osobną decyzją (DO1 c) |
| 2026-11-19, podział Karta – DocPro | w Karcie „Popraw” i „Usuń” tylko przy Kontynuacji; Włączenie i Zakończenie poprawia się w DocPro | **zmieniona** w etapach 5, 6 i 8a — potwierdzone 2026-12-15 (DO1 b) |
| 2026-11-19, P-OTYLOSC-SKOK | przyciski „Edytuj / Dodaj ponownie / Włączenie w DocPro →”, okno „Nowy pomiar / Odtwórz zapis”, komunikat o listach po „Zapisz dane” | **zmieniona**: przyciski skoku są w 8a ukryte przełącznikiem, kod skoku znika w 8b; komunikat o listach ma kontynuację — żółta linia w Karcie (DO11) |
| 2026-11-19, P-OTYLOSC-SKOK | powód nieaktywnego przycisku jest stale widoczny pod przyciskiem (dymka nie widać na telefonie) | **zostaje** — 2026-12-16 (DO15 a) |
| 2026-11-19, P-OTYLOSC-SKOK | sekcja „Wpisy leczenia” jak na makiecie: mniejszy „+ Kontynuacja”, małe przyciski | **zmieniona** w etapie 7 (tabela w blokach cykli) — nowa makieta |
| 2026-11-19, P-OTYLOSC-SIATKI, decyzja 2 | wpis zmierzony w gabinecie, dodany bez wizyty — czerwona kropka jak pomiar z wizyty | **zostaje** (rysowanie bez zmian); po DO2 (a) taki wpis powstaje tylko w otwartej wizycie |
| 2026-12-01 i 2026-12-02, makieta 4a planu GH (decyzje 1) | punkt GH zapisuje się od razu, bez „Cofnij”; zapis punktu w otwartej wizycie to zapis całej wizyty, razem z innymi niezapisanymi polami | **przyjęte przez analogię** — potwierdzone 2026-12-16: zapis od razu po wpisie tylko dla zdarzeń przebiegu (DO4 e), w drugiej rundzie tego dnia rozszerzony na poprawkę zmieniającą przebieg, usunięcie zdarzenia przebiegu, cofnięcie tego usunięcia i unieważnienie (DO16); zapis całej nowej wizyty przed jej pierwszym wpisem — dla każdego wpisu z oznaczeniem wizyty, także Kontynuacji z pomiarem wizyty (DO4 f) |
| 2026-12-01, D3 planu GH | terapie prowadzone w czasie przechodzą do Karty | **wykonywana** |
| 2026-12-01, D2 planu GH | bez wczytanego pacjenta zostaje sam kalkulator; punkty leczenia tylko w Karcie | **przyjęta przez analogię** w 8a — potwierdzona 2026-12-16 (DO11 c) |
| 2026-12-01, D5, D8, D10, D12 planu GH | dowód równoważności; stałe 1:1 do plików danych; paczka interfejsu wizyt; tabele bez scalania | **przyjęte przez analogię** — potwierdzone 2026-12-16: D5 w DO9 (b); D8, D12 i D10 w DO10 |
| 2026-12-07, R-01 (instrukcja EDM § 2 pkt 1) | zmiany zapisanych danych tylko w otwartej wizycie, chyba że właściciel zdecyduje inaczej | **zostaje** dla zdarzeń przebiegu; **zapisany wyjątek** dla pomiaru od pacjenta (DO2, R-11) |
| 2026-12-07/08, R-02 i decyzje A–F (P-GH-UNIEWAZNIENIE) | punkt z wcześniejszej wizyty: unieważnienie z przyczyną, bez cofania (B); Kosz wizyty przywraca punkt (C) | dotyczą punktów GH; dla wpisów otyłości rozstrzygnięte 2026-12-16: unieważnienie z przyczyną dla zdarzeń przebiegu z wcześniejszej wizyty, zdarzenie z bieżącej wizyty zostaje na liście usuniętych z „Cofnij”, zwykła Kontynuacja jak dziś (DO3, R-12); Kosz wizyty — **inaczej** niż C: wpis i zapisane w niej unieważnienie zostają (DO4 c); wobec F **świadoma różnica** — powód nieaktywnego przycisku stałym tekstem, nie w dymku (DO15 a) |
| 2026-12-12, decyzje O 1–8 (P-GH-NOTATKI-COFNIECIE) | po nieudanym zapisie listy punktów GH notatka o unieważnieniu jest cofana | **świadoma różnica** tylko dla kroku listy: gdy nie uda się zapis lustra, wpis dziennika zostaje (w GH notatka o unieważnieniu jest wtedy cofana). Po nieudanym zapisie wizyty — jak w GH: wpis zostaje (DO4) |
| 2026-12-13, „Pierwszy krok 5b” | odbiornik `vilda:gh-jump` do własnego pliku w pierwszym PR etapu 5b GH | **wykonana** 2026-12-22 (`vilda_skok_docpro.js`); 8b usuwa ten plik (sekcja „Zależności”, etap 8b) |
| 2026-12-14, kierunek | DocPro tylko do liczenia | **wykonywana** w 8a i 8b |
| 2026-12-14, instrukcja EDM § 2 pkt 12 | „Zapisz zmiany” zapisuje tylko tę samą, jawnie rozpoczętą albo edytowaną wizytę | **zostaje**; lustro i zapis wizyty idą przez dotychczasowy moduł wizyty |
| 2026-11-19, D5 planu P-KARTA-LECZENIE | karty leczenia w bloku „Monitorowanie leczenia” karty B1 | **zmieniona** w etapie 2 (własna sekcja, jak GH po D9) — potwierdzone 2026-12-16 (DO7) |
| Zasada 3 planu GH | bez drugiego magazynu | **zapisany wyjątek** do etapu 9 — potwierdzony 2026-12-15 (DO1 a) |

## Zasady docelowe

Zasadę 2 (dziennik źródłem, lista w wizycie kopią) i część „bez zmiany sejfu” zasady 7 właściciel przyjął 2026-12-15
(DO1 a, b). Decyzje z 2026-12-16 (DO2–DO4, DO7, DO11) przyjmują w brzmieniu propozycji zasady 3–5, 8, 9, 11 i 14. Zasada
1 to kierunek właściciela z 2026-12-14. Zasady 6, 12, 13 i 15 to zasady pracy przejęte z planu GH (12 i 13 opierają się
też na D10 i D8 planu GH, potwierdzonych dla otyłości 2026-12-16 w DO10). Propozycją wykonawcy pozostają zasada 10 (jej
warunek „wszystkie urządzenia” sprawdzają potwierdzenia z DO11 a) i część zasady 7 o miejscu nowych pól.

1. **Jedno miejsce wpisu: Karta pacjenta.** DocPro niczego nie zapisuje dla pacjenta (kierunek z 2026-12-14).
2. **Jedno źródło prawdy: dziennik.** Lista w wizycie jest lustrem — kopią dla list pacjentów, pisaną jedną funkcją;
   nikt jej nie edytuje. Do 8b drugim piszącym jest monitor DocPro (etap 4). Widoki kliniczne czytają projekcję;
   wyjątki — widoki, które dziś czytają samą listę w wizycie — wymienia sekcja „Dane: dwa magazyny”; plan ich nie
   przepina.
3. **Zdarzenia przebiegu tylko w otwartej wizycie**, w Karcie w Gabinecie: Włączenie, Zakończenie, zmiana leku, pierwszy
   wpis cyklu oraz ich poprawki i unieważnienia. Regułę stosuje kod Karty (funkcja `zmianaPrzebiegu`, która dziś odsyła
   do DocPro) — w jednym miejscu, z testem. Sejf sprawdza przy zapisie tylko to, o co Karta poprosi: że wskazana wizyta
   istnieje i nie leży w Koszu (istniejąca opcja `requireActiveVisit`, bez zmiany sejfu). Nie rozpoznaje rodzaju wpisu,
   nie wie, czy wizyta jest otwarta i najpóźniej zapisana, i przyjmuje notatkę bez oznaczenia — tak zapisze DocPro (do
   8a) i starsza wersja aplikacji (DO11). Wyjątek przyjęty 2026-12-16: „Wybierz wersję” działa także poza wizytą
   (DO2 f).
4. **Tylko w nowej albo najpóźniej zapisanej wizycie.** W starszej edytowanej wizycie Karta nie przyjmuje zdarzeń
   przebiegu i nie odświeża lustra — taki zapis nie dotarłby do list pacjentów. Zwykłą Kontynuację z pomiarem takiej
   wizyty Karta przyjmuje, bez odświeżania lustra (DO4 b).
5. **Pomiar od pacjenta poza wizytą to zapisany wyjątek** (decyzja nr 2 z 2026-11-17/18): Kontynuacja ze źródłem
   „Pacjent”, bez zmiany leku. Ma systemową chwilę zapisu, własną datę pomiaru i źródło. Nigdy nie wywołuje zapisu
   wizyty. Wyjątek (wniosek wykonawcy z zasad 3 i 4 oraz DO16, dopisany po przyjęciu tej zasady): poprawka, usunięcie,
   cofnięcie usunięcia albo unieważnienie takiego wpisu, które zmienia przebieg — jak każde takie działanie wymaga nowej
   albo najpóźniej zapisanej wizyty (zasada 4) i zapisuje ją od razu (DO16).
6. **Jedna droga zapisu:** `VildaCykleLeczenia.sprawdz` (reguły cykli R1–R9) → plan `VildaDziennikOtylosci` → zapis.
   Żadna droga nie omija reguł cykli ani dziennika.
7. **Bez zmiany sejfu i bez zmiany dotychczasowych pól.** Nowe pola (oznaczenie wizyty, przyczyna unieważnienia) są
   polami wersji w metadanych notatki, tylko dodatkowymi, i wchodzą w etapie 4, przyczyna unieważnienia w etapie 6. Same
   pola wynikają z DO3 i DO4, przyjętych 2026-12-16; ich miejsce w metadanych notatki to propozycja wykonawcy do
   potwierdzenia w PR etapu 4 („Zgodność wstecz nowych pól”). Wyjątek: pole `widziane` z etapu 1 (punkt 4), także tylko
   dodatkowe — wcześniejsza wersja aplikacji czyta notatkę z tym polem bez błędu. Bez nowej wartości operacji —
   starsza wersja aplikacji musi dalej czytać każdą notatkę.
8. **Nic nie znika.** Poprawka to nowa wersja wpisu. Usunięcie to wersja „wycofana”, widoczna na liście. Plan nie
   dodaje żadnej drogi trwałego usuwania.
9. **Rozjazd jest widoczny.** Gdy listy pacjentów mogą nie zgadzać się z dziennikiem, Karta mówi to wprost.
10. **Czytnik przed pisarzem.** Poprawka odczytu jest na wszystkich urządzeniach, zanim Karta zacznie pisać lustro. W
    każdym etapie projekcję składa jedna, wspólna funkcja (`zloz`). O tym, do której wizyty trafia lustro, do 8b
    decydują osobno Karta i monitor DocPro (etap 4).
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
| 0 | Decyzje właściciela (przyjęte 2026-12-15: DO1, DO12, DO13 — wariant A, DO14 a; 2026-12-16: pozostałe według propozycji, także Z10–Z19, DO16 i daty ChPL w DO10, a w trzeciej rundzie DO17 — wariant b i Z20–Z27; DO9 a rozstrzygnięte 2026-12-23; otwarte: DO2 d); wpisy R-11–R-15, pytanie prawne, pkt 28 i 29 w § 2 instrukcji EDM (zrobione); reguła CI dla otyłości (PR #1295); pytanie o folder źródeł | brak (dokumenty i narzędzia testów) | ten plan |
| 1 | Uszczelnienie odczytu i lustra, bez nowych rodzajów wpisu w Karcie (zakres z 2026-12-22, bez raportu): aplikacja sama porządkuje wpisy przy odczycie — lustro bez notatek działa jak zwykły wpis, powtórki liczą się raz, pytanie tylko przy dwóch różnych treściach tego samego wpisu; przerwany zapis; kolejność wpisów z jednego dnia; reguły przy „Przywróć” i pytanie potwierdzające; testy kilku urządzeń | porządek wpisów i kolejność z jednego dnia — kliniczne (mogą zmienić cykle, „Postępy” i ocenę wg ChPL), każde w osobnym PR; makieta (komunikat o dwóch wersjach, okno „Wybierz wersję”, „Połączone powtórki”, powód przy „Przywróć”, pytanie w oknie wpisu) | PR zmieniające wspólną funkcję projekcji — po kroku 1 etapu 3 (testy zamrażające; zrobione w #1295); DO1, DO13, DO14, DO15 |
| 2 | „Leczenie otyłości” w rejestrze modułów: pozycja w oknie „Wybierz rodzaj leczenia”, pozycja na liście leczeń, własna sekcja z dzisiejszą kartą; przejścia do DocPro zostają | brak — bez zmiany zapisu i obliczeń; makieta | DO7 |
| 3 | Przygotowanie: testy zamrażające zachowanie monitora i „Zaleceń”; katalog leków i tabele dawek jako dane; czytelne źródło `obesity_therapy.js` (krok 2b, według DO9); czytelne funkcje wiersza tabeli i sprawdzania wpisu | testy; refaktoryzacja 1:1 z testem różnicowym | DO10; DO9 dla kroków 2b i 3 |
| 4 | Karta pisze lustro: projekcja wstawiana do otwieranej wizyty, Kontynuacja z pomiarem wizyty, żółta linia „listy pacjentów zobaczą zmianę…”, oznaczenie wizyty na wpisie | funkcjonalna (zapis); do oceny klinicznej: lista w wizycie jest wejściem werdyktów trajektorii na stronach wzrostu i porównania wizyt — test różnicowy przed i po, a przy różnicy wyniku zmiana kliniczna (`AGENTS.md` § 3); makieta | po 1 — na wszystkich urządzeniach (DO11 a) — i po 2 (ten sam gospodarz sekcji i miejsce karty w makiecie); DO1, DO2, DO4, DO5, DO6, DO14 (d) |
| 5 | Zdarzenia przebiegu w Karcie w otwartej wizycie: Włączenie (także pierwsze i z datą wsteczną), Zakończenie, zmiana leku | funkcjonalna: te same reguły R1–R9; makieta | po 2, po krokach 1, 2a i 3 etapu 3 i po 4; DO2, DO4, DO5, DO8, DO13, DO15, DO16 |
| 6 | Poprawianie i unieważnianie każdego rodzaju wpisu; pytania przed zapisem poprawki; naprawa zapisu „wymaga uporządkowania”; cykl bez Włączenia po poprawce albo unieważnieniu; zapis wizyty od razu po poprawce zmieniającej przebieg, usunięciu, cofnięciu usunięcia i unieważnieniu (DO16) | funkcjonalna; makieta | po 5; DO2 (e)–(f), DO3, DO4, DO11 (a), DO15, DO16 |
| 7 | Tabela wpisów w blokach cykli z kolumnami monitora; podpowiedź leku z notatek — tylko na prośbę właściciela (raport, który miał o niej rozstrzygnąć, nie powstaje — 2026-12-22); „Ustaw” w dzisiejszej postaci nie przechodzi (DO8 d, 2026-12-16) | tabela — funkcjonalna: nowy widok wyników w Karcie, liczby 1:1 z monitorem poza poprawkami M3 i M5 (zaokrąglenia, wzrost do 0,1 cm — zmiana kliniczna), test różnicowy; różnica wobec nagłówka cyklu albo „Analizy” — obie liczby zostają, różnicę opisuje PR (DO10, 2026-12-16); podpowiedź leku — funkcjonalna, zmienia zapis (sekcja EDM); makieta | tabela: po kroku 3 etapu 3; podpowiedź leku: po 6 i DO8, osobny PR |
| 7b | „Zalecenia” przy Włączeniu w Karcie — DO8 (a), przyjęta 2026-12-16: uwagi kwalifikacyjne i tekst zaleceń z „Kopiuj zalecenia” dla wybranego leku | funkcjonalna: przeniesienie 1:1 z czytelnego źródła, test różnicowy wobec zamrożonych wyników „Zaleceń”; progi i teksty bez zmian; makieta | po 5 i po kroku 2b etapu 3; DO8, DO9, DO10 |
| 8a | Otyłość w DocPro tylko do odczytu; przyciski „… w DocPro →” w Karcie ukryte przełącznikiem — zastępują je działania w Karcie | funkcjonalna (wyłączenie zapisu w DocPro); makieta (belka w DocPro, informacja w Karcie) | po 5 i 6 (i po podpowiedzi leku z etapu 7, jeżeli ma przejść do Karty — DO8) oraz po co najmniej 2 tygodniach pracy w Karcie; DO6, DO8, DO11, DO15 |
| 8b | Monitor znika z DocPro; „Zalecenia” zostają narzędziem bez zapisu; teksty w `vilda_auth_ui.js`; porządki | funkcjonalna (zapis): znika drugi piszący lustro — po 8b nic w DocPro nie wstawia projekcji do listy formularza (test w opisie etapu); sekcja EDM w PR; makieta (widok po zniknięciu zakładki) | po 7 (Karta ma tabelę z kolumnami monitora); co najmniej 2 tygodnie po 8a, na słowo właściciela; DO11 (d)–(e) |
| 9 | Kierunek, osobna decyzja: listy pacjentów i oś czasu liczone z dziennika; lustro znika | zmiana sejfu | zmiana decyzji z 2026-11-19; bez terminu, osobną decyzją po 8b (DO1 c, 2026-12-15); DO16 (2026-12-16) zostawiła ten termin bez zmiany |

Każdy etap to osobny PR (albo kilka) do `audyt`. Etapy 1, 2 i 3 nie zależą od siebie logicznie — z jednym wyjątkiem:
krok 1 etapu 3 (testy zamrażające) idzie przed pierwszą zmianą kodu, czyli także przed tymi PR etapu 1, które
zmieniają wspólną funkcję projekcji używaną przez monitor. Etap 1, krok 3 etapu 3, etapy 4–6 oraz etapy 7 i 7b
zmieniają jednak ten sam obszar (`vilda_cykle_leczenia.js` i nowy plik Karty), więc idą jednym wątkiem, po kolei
(`AGENTS.md` § 9). Osobnym wątkiem mogą iść etap 2 oraz kroki 1–2 etapu 3. Etap 7 musi być skończony przed 8b. Każdy
PR z kodem kończy się krokami z `AGENTS.md` § 6 (`npm run podbij-wersje`, potem paczka interfejsu wizyt i, po zmianie
`vilda_auth_ui.js`, warstwa dowodowa). Bisfosfoniany są poza tym planem — osobna ocena po 8a (sekcja „Zależności”).

Między etapem 5 i 8a wszystkie rodzaje wpisu są dostępne i w Karcie, i w DocPro. U wczytanego, zapisanego pacjenta oba
miejsca piszą wtedy tą samą drogą (dziennik i te same reguły cykli); monitor zachowuje swoje wyjątki (U6) do 8a.
DocPro nie dodaje oznaczenia wizyty, więc zdarzenie przebiegu zapisane tam do 8a go nie ma.

### Etap 0 — warunki wstępne

- **Decyzje.** Przyjęte 2026-12-15: DO1, DO12, DO13 (wariant A) i DO14 (a). Przyjęte 2026-12-16 według propozycji: DO2
  (bez punktu d), DO3, DO4, DO5, DO6, DO7, DO8 (wariant a, z punktami c i d), DO9 (b)–(d), DO10 (bez dat ChPL), DO11,
  DO14 (b)–(e) i DO15 (wariant a), a w drugiej rundzie tego dnia: Z10–Z19 (zdania niezgodne z ChPL, sekcja „Osobliwości
  zamrożone w siatkach”), DO16 (aktualność list pacjentów) i zapis dat ChPL (DO10), a w trzeciej rundzie dopisane w
  przeglądzie PR #1321 DO17 (wariant b) i Z20–Z27; w PR #1321 właściciel zaakceptował klinicznie brzmienia Z1–Z3, Z5 i
  Z10–Z19, a 2026-12-17 w PR #1343 — brzmienia Z20–Z27. DO9 (a) rozstrzygnięte 2026-12-23: „Odtwórz z historii”.
  Otwarte: DO2 (d) — pytanie prawne. DO11 (a) to potwierdzenia właściciela przed etapem 4 (wersja z etapu 1), przed
  włączeniem unieważniania w etapie 6 (wersja z etapu 6) i po wdrożeniu 8a (wersja z 8a).
- **Dokumenty EDM.** Wpisy R-11–R-15 w `docs/clinical/EDM_ROZBIEZNOSCI.md` oraz pytanie prawne w instrukcji EDM § 5 są
  dopisane razem z tym planem. Punkt (d) DO1 (lustro zmienia listę w zapisanej wizycie bez zachowania poprzedniej listy,
  śladem jest dziennik) dopisano z datą 2026-12-15 do instrukcji EDM § 2 (pkt 28) i przy R-14. Decyzje DO2–DO4, DO11,
  DO14 (e) i DO16 z 2026-12-16 dopisano z datą do instrukcji EDM § 2 (pkt 29; wymóg § 4 pkt 5). Statusy R-11, R-12,
  R-13 i R-15 wskazują przyjęte decyzje i etap, w którym zmiana wchodzi. R-14 dotyczy zapisu wizyt w całej aplikacji;
  właściciel 2026-12-16 zlecił na nią osobny plan, poza tym.
- **Reguła CI:** zmiana plików otyłości uruchamia w PR wybrane scenariusze otyłości (odpowiednik reguły
  `SIATKA_KALKULATORA_GH` w `tests/support/odlamki-e2e.mjs`). Dziś lista podstawowa PR nie zawiera żadnego testu
  przeglądarkowego otyłości. Reguła ma wejść przed pierwszym PR z kodem. Weszła z PR #1295, scalonym 2026-12-16, razem z
  testami zamrażającymi z kroku 1 etapu 3; warunek jest spełniony. Rozstrzygnięcia tego PR właściciel przyjął 2026-12-16
  według rekomendacji: `vilda_auth_ui.js` i `vilda_patient_treatment_ui.js` zostają poza źródłami reguły; siatki
  monitora uruchamia zmiana 11 plików JS i `docpro.html`, a błąd w pozostałych ok. 220 skryptach wykryje dopiero nocna
  regresja, więc najpierw jej naprawa (sekcja „Zadania poza planem”); `otylosc-strona.spec.mjs` jest w grupie otyłości (usunięty 2026-12-30);
  `powloka-moduly-przejecie.spec.mjs` poza grupą, dopóki jest czerwony na `audyt`; siatki w osobnych odłamkach, liczone
  zachowawczo; limity 12 min na siatkę i 25 min razem; pełnego przebiegu E2E na gałęzi PR teraz się nie uruchamia —
  wraca się do niego po naprawie nocnej regresji.
- **Pytanie o folder źródeł** z lipca 2026 (DO9 a) — odpowiedź 2026-12-23: bez folderu, odtworzenie z historii (W2).

### Etap 1 — uszczelnienie odczytu i lustra

**Zakres zmieniony 2026-12-22.** Właściciel zdecydował, że raport stanu danych nie
powstaje, a wpisy porządkują się same („tak, zrób to automatycznie, bez raportu”). Porządek działa przy każdym odczycie,
tak samo na każdym urządzeniu. Żadna notatka nie jest przy tym zmieniana ani usuwana. U pacjenta bez powtórek, bez dwóch
wersji wpisu i bez wersji znanej tylko z zapisu wizyty nic się nie zmienia.

Etap nie dodaje zdarzeń przebiegu w Karcie. Usuwa usterki U1 i U2, w U5 przypadki, w których zapis wizyty zna brakującą
wersję, oraz U6 poza przyciskiem „Ustaw”, i przygotowuje grunt pod etap 4. Idzie w trzech PR-ach:

- **PR 1 — porządek wpisów** (P-OTYLOSC-PORZADEK; punkty 1–6). Zmiana kliniczna: u pacjenta z powtórkami, dwiema
  wersjami wpisu albo wersją znaną tylko z zapisu wizyty mogą się zmienić cykle, „Postępy” i ocena wg ChPL. Przypadki
  „przed → po” są w `ALGORITHMS.md`; właściciel przyjął je klinicznie 2026-12-22. Zawiera też ekrany K1–K3 z makiety.
- **PR 2 — kolejność wpisów z jednego dnia** (punkt 7; DO13, wariant A). Zmiana kliniczna; przypadki K-1…K-9
  i zasady kolejności właściciel przyjął klinicznie 2026-12-23. Kod i testy gotowe 2026-12-22 (P-OTYLOSC-JEDEN-DZIEN),
  potwierdzone na prawdziwej Karcie, razem z M11. PR 3 jest scalony (#1396).
- **PR 3 — „Przywróć” i pytanie w oknie wpisu** (P-OTYLOSC-PRZYWROC; punkt 8; plansze K4 i K5, przyjęte 2026-12-22),
  przed etapem 4. Nie zmienia obliczeń; opis w `ALGORITHMS.md`.

Zakres:

1. **Lustro nie jest dawnym punktem** (U1). Punkt listy wizyty z polem `dziennik.entryId` albo z identyfikatorem wpisu
   (`otyl-…`, `otylm-…`) nigdy nie trafia do przenoszenia dawnych punktów. Drugi warunek obejmuje lustra zapisane bez pola
   `dziennik`; bez niego pomiar dawał 4 punkty zamiast 3. Gdy na urządzeniu są notatki wpisu, decydują wyłącznie one. Gdy
   ich nie ma, punkt działa jak zwykły wpis: ma źródło masy i komentarz z lustra, a „Popraw” i „Usuń” zapisują następną
   wersję **tego samego** wpisu. Dopisek „czeka na notatki” i osobne przejęcie punktu (DO14 c) są więc niepotrzebne. Co
   wolno z Włączeniem i Zakończeniem, wyznaczają te same reguły co dziś (`zmianaPrzebiegu`: tylko w DocPro). Poprawka
   punktu znanego tylko z listy zapisuje w swojej notatce jego poprzednią treść („Poprzednio (z listy w zapisie wizyty):
   …”), bo odświeżona lista tę treść zastąpi (instrukcja EDM § 2 pkt 6). Ten sam dawny punkt powtórzony na liście po
   „Scal pacjentów” liczy się raz, a z inną treścią zostaje osobnym wpisem.
2. **Powtórki już powstałe liczą się raz.** Powtórka to wpis przeniesiony (`otylm-…`), którego punkt źródłowy jest innym
   wpisem dziennika, albo ten sam dawny punkt przeniesiony na dwóch kartach połączonych przez „Scal pacjentów”. Rozstrzyga
   pochodzenie zapisane w identyfikatorze, nigdy podobieństwo wartości. Powtórka i wpis są jednym wpisem, gdy mają tę samą
   datę i rodzaj:
   - powtórki nikt nie zmieniał — liczy się wpis z jego późniejszymi poprawkami; tylko gdy lekarz zdecydował o samym
     wpisie, a powtórka stała obok w osobnym wierszu („Przywróć” usuniętego wpisu), jest „Wybierz wersję”;
   - poprawiono tylko powtórkę — jej treść jest następną wersją wpisu;
   - oba poprawiono tak samo — jeden wpis, bez pytania;
   - oba poprawiono różnie — „Wybierz wersję”.

   Para niepewna zostaje dwoma wpisami, jak dotąd: inna data albo rodzaj (lekarz mógł przerobić jeden z dwóch widocznych
   wpisów na inną wizytę) oraz usunięty wpis przy żywej powtórce. Gdy oba są widoczne, przy jednym z nich stoi dopisek
   „Możliwa powtórka wpisu z …” (K3). Źródło masy i komentarz, których przeniesienie nie
   niosło, bierze się z wpisu pierwotnego.
3. **Dwie wersje wpisu to pytanie tylko wtedy, gdy różnią się treścią.** Dwie identyczne poprawki albo dwa usunięcia
   z dwóch urządzeń nie są konfliktem. Każda nowa wersja zastępuje wszystkie wersje, które urządzenie zna, więc wybór
   lekarza jest ostateczny także wtedy, gdy na innym urządzeniu brakuje wersji ze środka. Wymienia też z góry powtórkę,
   którą urządzenie ze starszą wersją aplikacji może dopiero zrobić ze starej listy, więc usunięty wpis nie wróci razem
   z nią. Werdykt wg ChPL czeka na wybór
   zawsze, gdy może on zmienić ocenę: Karta liczy ją na próbę z każdą wersją (dotąd sprawdzała tylko datę wersji
   pokazanej na liście).
4. **Wersja, której nie ma na urządzeniu** (U5; DO14 e). Gdy zapis wizyty wskazuje wersję wpisu, o której nie mówi żadna
   notatka, liczy się poprzednia zachowana wersja, a ocena wg ChPL jest wstrzymana ze zdaniem o przyczynie, na tych
   samych zasadach co przy dwóch wersjach wpisu. O brakującej wersji mówi zawsze dopisek przy wpisie (K1); gdy oceny nie
   zmienia, nic więcej się nie dzieje. Aplikacja nie rozróżnia „usunięto” i „nie dotarło”, bo z samych danych nie da się
   tego wiedzieć. Niczego przy tym nie zapisuje, więc
   nie ma ani nowego zapisu poza wizytą, ani terminu 365 dni. Stan mija, gdy notatka dotrze albo gdy lekarz sprawdzi
   wpis i go zapisze, także bez zmian (wersja niesie wtedy w polu `widziane` numer brakującej; gdyby ta jednak dotarła
   z inną treścią, będzie „Wybierz wersję”). Sam zapis wizyty stanu nie kończy: lista przenosi go dalej w polach
   `dziennik.brakuje` i `dziennik.inne`. Tak samo działa lista, która pod tym samym identyfikatorem ma inny pomiar niż
   dziennik. Granice: gdy po poprawce nikt nie zapisał wizyty, usunięcia wersji nie widać; nie widać też braku notatki
   usunięcia, bo lista wizyty nie zawiera usuniętych wpisów (R-15).
5. **Przerwany zapis.** Dodanie, poprawka i usunięcie to jeden plan: przeniesienie dawnych punktów i wersja wpisu.
   Ponowienie w tym samym oknie wpisu i w monitorze DocPro wysyła ten sam plan, więc niczego nie dubluje; pozostałe
   działania przygotowują nowy, co nic nie psuje, bo jednakowe wersje nie są konfliktem. Odmowa przeniesienia dawnego
   punktu (jego notatkę usunięto, np. przez „Usuń pacjenta” na drugim urządzeniu, albo ma ona inną treść) nie blokuje
   już zapisu wpisu lekarza.
6. **Monitor DocPro** (M7). Naprawa z banera „Zmień … na Kontynuację” zapisuje się w dzienniku. Lista ustawiona przez
   `obesityTherapyMonitorSetPoints` jest listą, do której dziennik dokłada swoje wpisy, więc jej punkty nie znikają przy
   następnym odczycie. Zmiana lekarza nie przepada i nie trafia w inny wiersz (recenzja 2026-12-22):
   - wpisana, zanim dziennik się wczytał, czeka i zapisuje się po odczycie; dziennik czyta się też po odtworzeniu
     pacjenta przez powłokę (dotąd bywał nieprzeczytany aż do zapisu wizyty, a zmiana ginęła bez komunikatu);
   - gdy odczyt albo zapis się nie uda, zostaje na liście i jest ponawiana co 20 s, przy następnej zmianie i po zapisie
     wizyty; komunikat prosi, żeby do udanego zapisu nie zamykać strony i nie otwierać innego pacjenta ani innej wizyty;
   - do innego pacjenta nie trafia nigdy, a monitor mówi, że u poprzedniego się nie zapisała (w powłoce DocPro ładuje się
     przy zmianie pacjenta od nowa, więc tam wystarczyć musi wcześniejsza prośba);
   - nowy punkt od razu ma na liście numer swojego wpisu, więc wizyta zapisana przed dziennikiem nie doda go drugi raz;
   - gdy lista na ekranie była starsza niż dziennik — np. po ponownym otwarciu tego samego pacjenta stoi na niej każdy
     powtórzony wpis dwa razy — nic się nie zapisuje, a lekarz widzi powód i aktualną listę. Bez tego ✕ przy powtórce
     usuwał jedyny prawdziwy pomiar.

   „Ustaw” leku nadal wpisuje lek tylko na listę i zostaje tak do etapu 8a. Odczyt dziennika tego leku już nie kasuje:
   zostaje przy wpisie, którego wersja się nie zmieniła i który leku nie ma (dotąd drugi zapis wizyty usuwał go z listy).
7. **Kolejność wpisów z tą samą datą** (U2): reguła zamiast kolejności notatek, według wariantu A (DO13, wybrany
   2026-12-15). Reguła ma dać ten sam podział na cykle, jaki reguły cykli przyjęły przy zapisie (tabela przypadków przy
   DO13), i działa przy odczycie, po połączeniu powtórek. Uzupełnienie z recenzji 2026-12-22 i przypadki K-1…K-8 są pod
   tabelą „Przypadki do DO13”. To zmiana kliniczna (`AGENTS.md` § 3): osobny PR, wpis w
   `ALGORITHMS.md`, przypadki „wejście → wynik” z tej tabeli, test na notatkach w kolejności, w jakiej oddaje je sejf,
   akceptacja właściciela (DO13). Razem z nią M11.
8. **Reguły, których dziś brakuje w Karcie:** „Przywróć” sprawdza reguły cykli; okno wpisu przy „Popraw” Kontynuacji
   pokazuje pytanie potwierdzające zwracane przez reguły (np. gdy nowa data przenosi wpis do innego cyklu). Wybór
   „cykl bez Włączenia” (R4) wchodzi dopiero w etapie 5; do tego czasu Karta odmawia daty, przy której wpis zostałby sam w
   nowym cyklu. Zrobione w PR 3 (P-OTYLOSC-PRZYWROC).
9. **Testy kilku urządzeń** jako stałe testy regresji. Na prawdziwym sejfie (`tests/support/flota-dziennika.mjs`): dwa
   urządzenia w `tests/unit/dziennik-otylosci-porzadek.test.mjs`, trzy, w tym starsza aplikacja, w
   `tests/unit/dziennik-otylosci.test.mjs`. Na samym module: lustro przed notatkami, część notatek, usunięta notatka,
   przerwany zapis, urządzenie z odtworzonym zachowaniem wcześniejszej wersji i losowe historie sprawdzane osobnym
   modelem: żaden niezastąpiony pomiar nie znika, pomiar usunięty w nowej wersji nie wraca, decyzja o jednym wierszu nie
   rusza innych, a każde urządzenie widzi to samo. Monitor: `tests/unit/monitor-otylosci-dziennik.test.mjs`. Kosz,
   „Przywróć tę wersję” i edycja starszej wizyty — z etapem 4, bo dotyczą zapisu lustra.

Co widzi lekarz (makieta przyjęta przez właściciela 2026-12-22, plansze K1–K5):

- **K1, PR 1** — przy dwóch różnych treściach tego samego wpisu jedno zdanie pod nagłówkiem karty leczenia, widoczne w
  „Przeglądzie”, „Wpisach” i „Analizie”, z przyciskiem „Wybierz wersję”; znika po wyborze. Nie ma okna przy starcie
  aplikacji ani listy pacjentów. Gdy na urządzeniu brakuje wersji, wybierać nie ma czego: paska nie ma, a przy wpisie stoi
  dopisek, co zrobić;
- **K2, PR 1** — okno „Wybierz wersję” z neutralnym tytułem „Ten wpis ma dwie różne wersje” i zaznaczonymi różnicami;
- **K3, PR 1** — we „Wpisach”, obok „Usunięte wpisy”, zwijany wiersz „Połączone powtórki (N)”: co zostało policzone raz.
  Dopisek „Możliwa powtórka wpisu z …”, gdy pewności nie ma. Stoi też przy wpisie innego pochodzenia, który ma ten sam
  rodzaj, dzień, masę i wzrost co inny (np. punkt dodany kiedyś w DocPro). Oceny to nie wstrzymuje;
- **K4, PR 3** — powód przy nieaktywnym „Przywróć” (punkt 8);
- **K5, PR 3** — pytanie w oknie wpisu (punkt 8).

Poza planszami PR 1 zmienia zdania o dwóch wersjach i o brakującej wersji w polu oceny Karty i w „Postępach” (także czym
wersje się różnią), dodaje wiersze „Rodzaj” i „Lek” w oknie „Wybierz wersję” oraz komunikaty monitora z punktu 6. Gdy ocena
czeka na wersję wpisu, karta leczenia nie zestawia niepewnej redukcji z progiem: zmiana „od włączenia” zostaje, a „Redukcja
do oceny” i „Próg ChPL” znikają do czasu wyboru, także w „Analizie” (`ALGORITHMS.md`, P-OTYLOSC-PORZADEK, reguła 5). Pełne
brzmienie jest w opisie PR.

Czego etap nie zmienia: sejfu i kształtu wpisu (poza polem `widziane` z punktu 4, które wcześniejsza wersja aplikacji
pomija); notatek już zapisanych; list pacjentów, porównania wizyt i trajektorii na stronach wzrostu, które czytają listę
z zapisu wizyty. Poprawi je zapis wizyty po otwarciu DocPro, bo dziś tylko jego monitor odświeża tę listę; od etapu 4
zrobi to Karta (DO1).
Monitor składa projekcję tą samą wspólną funkcją, więc dostaje poprawki razem z Kartą.

Warunek wyjścia: poprawka jest na wszystkich urządzeniach Gabinetu, zanim zacznie się etap 4. Blokady starszych wersji
w aplikacji nie ma, więc potwierdza to właściciel (DO11 a). Nowa wersja znosi lustra i powtórki zapisane
przez starszą.

### Etap 2 — „Leczenie otyłości” w rejestrze modułów

**Makieta (komputer i telefon, 10 plansz) przyjęta przez właściciela 2026-12-23; kod gotowy tego dnia (P-OTYLOSC-SEKCJA
w `ALGORITHMS.md`).** Przyjęte odpowiedzi:

1. Jeden nagłówek sekcji: nazwa i stan, pod nimi lek, data Włączenia i liczba wpisów; „+ Kontynuacja” obok. Przy kilku
   cyklach zamiast liczby wpisów jest „cykl n z m”.
2. Na liście leczeń stoi nazwa leku, np. „Wegovy”; „Otyłość” tylko wtedy, gdy wpis nie ma leku.
3. Kolejność: GH, leczenie otyłości, wpisy ręczne (także ręczny wpis nazwany „Leczenie otyłości”; nic nie łączy się
   automatycznie). Karta otwiera się na pierwszym trwającym leczeniu i pamięta wybór, dopóki jest otwarta.
4. Zakończone leczenie otyłości przy trwającym GH stoi pod „Zakończone (1)”.
5. Wpis z dwiema wersjami: czerwony znak i „sprawdź” na liście, także przy wybranym innym leczeniu.
6. Pasek oceny wg ChPL i „Szczegóły oceny” w Karcie w Gabinecie wyglądają jak w Karcie w oknie (sam styl).

Stany opisane w makiecie poza pytaniami: lek znany tylko z notatek ma na liście „wg notatek”; gdy wpisów nie da się
odczytać, sekcja tego nie przemilcza i nie prowadzi do Włączenia; gdy nie wczyta się dokumentacja leczenia, karta
otyłości zostaje widoczna także przy GH; „Włączenie w DocPro →” pacjenta bez wpisów jest nieaktywne w „Tylko odczyt”.

Zakres (do narysowania w makiecie, komputer i telefon):

- W oknie „Wybierz rodzaj leczenia” dochodzi pozycja „Leczenie otyłości”.
- Na liście leczeń Karty w Gabinecie i Karty w oknie leczenie otyłości jest pozycją wyprowadzoną z wpisów (jak GH z
  punktów), bez nowego zapisu w rejestrze leczeń. Stan: „aktywne” albo „zakończone”.
- Dzisiejsza karta „Przegląd | Wpisy | Analiza” przechodzi z bloku gotowych paneli do własnej sekcji, pod nagłówkiem w
  stylu pozostałych sekcji. Treść karty i `vilda_auth_ui.js` zostają bez zmian.
- Pacjent bez wpisów: wybór „Leczenie otyłości” otwiera sekcję z informacją, że Włączenie dodaje się na razie w DocPro
  (do etapu 5), i z przejściem do DocPro.
- Obsługa z klawiatury i czytnika ekranu — wymagania jak w etapie 1 planu GH (`docs/GH_DO_KARTY_PLAN.md`, „Obsługa z
  klawiatury i czytnika ekranu”): fokus po otwarciu okna, Esc i powrót fokusu na przycisk, który je otworzył, odmowy i
  ostrzeżenia czytane przez czytnik; na telefonie okno nie wchodzi pod dolne menu. Testy: klawiatura, powrót fokusu,
  telefon.

Czego etap nie zmienia: zapisu, obliczeń, okna „+ Kontynuacja”, klasycznej Karty.

W kodzie: gospodarz sekcji „Leczenie” ma od tego etapu małe ogólne gniazdo dla kolejnych modułów (otyłość, potem
bisfosfoniany). Działająca sekcja GH zachowała osobny stan i funkcje `gh*`. Karta nie ma jeszcze funkcji otwierającej ją
od razu na sekcji otyłości (odpowiednika `showGhPoints`); powstaje w 8a, razem z przyciskiem „Otwórz Kartę pacjenta”.

Etap przejął dla otyłości etap 4 planu P-KARTA-LECZENIE („Uzgodnienie z kartą B1”). Tamten etap i decyzja D5
z 2026-11-19 umieszczały karty leczenia w „Monitorowaniu leczenia”. Etap 2 przeniósł kartę otyłości do własnej sekcji
(jak etap 1 GH po decyzji D9), co właściciel potwierdził 2026-12-16 (DO7). Zapisane w `docs/KARTA_LECZENIE_PLAN.md` (D5,
etap 4) i `docs/PATIENT_TREATMENT.md`.

### Etap 3 — przygotowanie: testy, dane, czytelne funkcje

Krok 1 — testy zamrażające obecne zachowanie (przed pierwszą zmianą kodu):

- monitor: siatka przypadków dodania, poprawki i usunięcia punktu z zamrożonym wynikiem (lista, komunikat, wiersz
  tabeli z redukcjami);
- „Zalecenia”: siatka wiek × masa × BMI × 4 preparaty z zamrożonym tekstem uwag kwalifikacyjnych i zaleceń; także brak
  wieku oraz lek poza wskazaniem wiekowym — z potwierdzeniem i bez. Dziś nie znaleziono żadnego testu progów tych
  uwag.

Przygotowane w PR #1295 (scalony 2026-12-16): trzy siatki z zamrożonym wynikiem (monitor w formularzu, monitor z
zapisanym pacjentem i dziennikiem, „Zalecenia”), każda z testem kontrolnym, który psuje kod w kopii strony. Osobliwości
kliniczne zamrożone we wzorcach i decyzje właściciela z 2026-12-16 — sekcja „Osobliwości zamrożone w siatkach”.

Krok 2a — dane (nie wymaga DO9). **Gotowy 2026-12-23 (P-OTYLOSC-LEKI-DANE w `ALGORITHMS.md`):** tabela czterech leków
jest w `vilda_otylosc_leki_dane.js`, porównana w całości z ChPL; dawki się zgadzają, a ustalenia obok tabeli to Z28–Z34
(„Ustalenia z porównania z ChPL”). Pierwszym czytelnikiem jest `obesity_therapy.js` (krok 2b, część druga). Zakres kroku:

- Do kroku 2a katalog leków (4 preparaty) istniał w całości tylko w `obesity_therapy.js` i nie był czystymi danymi:
  miał w sobie funkcje uwag kwalifikacyjnych. Do pliku danych przechodzi 1:1 tabela: klucz, nazwa, substancja, częstość,
  dawki, wiek minimalny — z polem źródła: u Wegovy i Saxendy wersja dokumentu z `docs/clinical/ALGORITHMS.md`, u Mysimby
  i Mounjaro data dokumentu na stronie EMA i data pobrania (DO10, przyjęte 2026-12-16). Tabel dawek nie porównano w
  całości z ChPL (sekcja „Czego nie sprawdzono”), więc PR z plikiem danych porównuje je ze wskazanymi dokumentami i
  opisuje różnice; wartości przechodzą 1:1. Plik danych to plik już ładowany na obu stronach albo część paczki
  interfejsu wizyt (bez nowego żądania instalacji). Do kroku 2b `obesity_therapy.js` miał własną kopię tabeli, z testem
  równości obu.
- Monitor czyta dawki i częstość z atrybutów opcji listy leków (`data-dawki`, `data-czestosc`). Częstość ma jeszcze
  dwie ręczne kopie: w `vilda_auth_ui.js` (bez Mysimby) i w osi czasu sejfu. Kopii nie scala się bez decyzji (DO10).

Krok 2b — DO9 (a) rozstrzygnięte 2026-12-23 („Odtwórz z historii”), dwa osobne PR-y: najpierw czytelne źródło
`obesity_therapy.js` (sekcja „Czytelne źródło plików otyłości”, droga W2) z maszynowym dowodem równoważności, bez żadnej
zmiany zachowania; potem przepięcie „Zaleceń” na plik danych z kroku 2a. Do tego kroku `obesity_therapy.js`
zmieniają tylko małe poprawki tekstów Z1–Z3, Z5, Z10–Z16, Z18 i Z19 (sekcja „Osobliwości zamrożone w siatkach”) oraz
Z20–Z27 (przyjęte 2026-12-16, zrobione 2026-12-17 w PR #1343). Krok jest warunkiem etapu 7b i usunięcia kodu „Ustaw” w
8b.

**Krok 2b wykonany 2026-12-23.** Część pierwsza: czytelne źródło z dowodem. Część druga: „Zalecenia” i lista leków
monitora biorą nazwy, wiek, częstość i dawki z `vilda_otylosc_leki_dane.js`, a kopia w `obesity_therapy.js` zniknęła;
teksty i dawki bez zmian. Plik ładuje tylko `docpro.html`, a offline jest w paczce interfejsu wizyt. Bez tabeli
„Zalecenia” proszą o odświeżenie strony, a na liście monitora zostają leki ze znaczników strony. Opis i dowód:
`ALGORITHMS.md`, P-OTYLOSC-LEKI-DANE.

Krok 3 — czytelne funkcje w module Karty, każda z testem różnicowym wobec monitora: wiersz tabeli (wiek, BMI, redukcja
masy i BMI od Włączenia cyklu), sprawdzenie pól wpisu, przydział wpisu do cyklu. Test różnicowy ma różnice na brzegach
nazwać, a nie wygładzić.

**Krok 3 wykonany 2026-12-24 (P-OTYLOSC-WPISY-FUNKCJE w `ALGORITHMS.md`).** Funkcje `tabela`, `sprawdzWpis`
i `przydzial` są w nowym, czytelnym `vilda_otylosc_wpisy.js` (`VildaOtyloscWpisy`). Pliku nie ładowała wtedy żadna
strona (podłączyła go część pierwsza etapu 7, z funkcji `tabela`), a istniejące pliki aplikacji się nie zmieniły. Test uruchamia prawdziwy monitor i nie znajduje różnic; różnice
wobec nagłówka cyklu, „Analizy”, „Postępów” i okna „+ Kontynuacja” są nazwane, z wynikiem obu stron. Sprostowanie
wcześniejszego zdania tego planu: dokładnie −0,05% (125 → 124,9375 kg) monitor pisze „0,0%”, Karta „−0,1%”, a „Postępy”
„−0,1 %”; „−0,0 %” w „Postępach” wychodzi przy innym wyniku (200 → 199,9 kg).

Co zostaje na dalsze etapy (propozycje wykonawcy, do makiet):

- **Etap 4:** pierwsze podłączenie pliku (`?v=`, precache, strony) i zmiana testu, który pilnował, że nikt go nie
  ładuje — zrobione dopiero w części pierwszej etapu 7, bo etap 4 tych funkcji nie potrzebował. Okno Karty zostaje przy własnym odczycie liczb i granicach 500 kg i 260 cm: monitor przyjmuje „1 234” jako
  1 kg. Poprawione w etapie 4 (PR C): „0x50” zapisywało się jako 80 kg, a teraz dostaje odmowę. Okno podaje funkcji źródło masy
  („Gabinet” albo „Pacjent”), bo zależy od niego kolejność wpisów z jednego dnia i wynik cyklu, oraz numer nowego wpisu.
  Strona, która ładuje ten plik, musi mieć też `vilda_cykle_leczenia.js`, `vilda_bmi.js` i `obesity_response_criteria.js`.
- **Etap 5:** zdanie o przydziale dla wybranego rodzaju wpisu — w dniu Zakończenia monitor wskazuje inny cykl niż ten,
  który otworzy Włączenie. Zdanie dla Zakończenia wymaga w makiecie osobnego brzmienia, np. „Ta wizyta zakończy
  cykl 1.”: dzisiejszy wzór daje „trafi do cyklu 1 (zakończony …)”, choć przed zapisem cykl trwa. Pole wieku u pacjenta
  bez daty urodzenia przyjmuje pełne lata i miesiące: „13,5” monitor pokazuje jako 13 l. 6 mies., a dziennik zapisuje
  13 l. 0 mies. Odmowa dawki bez leku jak w monitorze, dopiero gdy okno ma wybór leku; w etapie 4
  zablokowałaby Kontynuację u pacjenta z wpisami bez leku.
- **Etap 6:** baner porządkowania z naprawami (załącznik A nr 31) i podpowiedź braku Włączenia (nr 30) nie mają jeszcze
  czytelnej wersji. Monitor działa do 8b, więc test różnicowy będzie wtedy możliwy. Usuwanie nie potrzebuje nowej funkcji:
  reguły i pytanie daje `VildaCykleLeczenia.sprawdz` z rodzajem 'usun', którego Karta już używa.
- **Etap 7:** rysowanie tabeli. Karta podaje funkcji płeć, siatkę i populację pokazywanego pacjenta; bez populacji
  `VildaBmi` weźmie ją od pacjenta wczytanego na stronie. Poprawki M3 i M5 to osobna zmiana kliniczna — funkcja oddaje
  już potrzebne wartości nieprzybliżone.

### Etap 4 — Karta pisze lustro; Kontynuacja z pomiarem wizyty

To pierwszy etap, w którym Karta zmienia listę w wizycie. Celowo zaczyna od najprostszego wpisu, żeby sprawdzić drogę
lustra w praktyce, zanim pójdą nią zdarzenia przebiegu. **Makieta przyjęta 2026-12-28** („ok, ale dawne wpisy mieszane zostają ale liczą się jako pomiary od pacjenta. reszta
ok.”). Tego samego dnia właściciel potwierdził DO11 (a) dla wersji z etapu 1: „Tak, wszystkie aktualne”. Ustalenia z
makiety; przy różnicy z dalszym opisem etapu obowiązują one:

1. **Jedno źródło na wpis** — wybór na górze okna: „Z tej wizyty”, „Od pacjenta”, „Wcześniejszy z gabinetu” (trzeciego
   nie ma w starszej edytowanej wizycie). **Dawny wpis mieszany** (inne źródło masy, inne wzrostu) zostaje bez zmian i
   liczy się jako pomiar od pacjenta: wystarczy, że jedna z wartości jest „pacjent”. „Popraw”, „Usuń”, „Cofnij” i
   „Przywróć” działają więc przy nim także poza wizytą, a wpis nie dostaje oznaczenia wizyty. Zapisane źródła masy i
   wzrostu się nie zmieniają, także po „Popraw”, i nadal widać je przy wartościach.
2. **Drugi wpis z pomiarem tej samej wizyty** jest zablokowany i odsyła do „Popraw”. Nie dotyczy to pomiaru od pacjenta
   ani wcześniejszego pomiaru z gabinetu.
3. **Lek i dawka** są podpowiadane z ostatniego wpisu przed datą pomiaru, także w starszej wizycie i przy pomiarze od
   pacjenta. Doprecyzowuje DO5 (b).
4. **Żółta linia** ma cztery treści (zapis otwartej wizyty zmieni listy, zapis otwartej ich nie zmieni, żadna wizyta nie
   jest otwarta, jedyna wizyta w koszu) i dwa rzadkie warianty (zegar innego urządzenia, dwie wizyty z tą samą datą).
   Stoi pod nagłówkiem karty w każdym widoku.
5. **„Zakończ wizytę” bez zmian w formularzu** zapisuje wizytę, gdy jej zapis naprawdę zmieni listy pacjentów. Powstaje
   nowa wersja wizyty z tymi samymi pomiarami. Pusta nowa wizyta nadal się nie zapisuje. To jedyny wyjątek od zdania
   „samo odświeżenie lustra nigdy nie zapisuje wizyty” („Ochrona decyzji nr 2”).
6. **Pomiar wizyty zmieniony po dodaniu wpisu:** ostrzeżenie z obiema wartościami, wpis nie zmienia się sam; „Popraw”
   podstawia nowy pomiar z wizyty.
7. **Znak przy wpisie** pochodzi od wizyty, w której wpis dodano, nie od wizyty poprawki: „ta wizyta” przy pomiarze z tej
   wizyty, „dodano w tej wizycie” przy wcześniejszej dacie. Wpisy z DocPro i od pacjenta znaku nie mają.
8. **Szczegóły wizyty** pokazują wpis w osobnej grupie „Leczenie otyłości”, czytelnie.
9. **Okno odrzucenia zmian wizyty** dostaje zdanie „Dodany wpis leczenia otyłości zostanie.”

Do projektu kodu właściciel przyjął tego samego dnia („Przyjmuję sześć”):

10. Lek i dawkę podpowiada też Włączenie z tego samego dnia co pomiar (wyjątek od ustalenia 3).
11. Lek ustawiony tylko przyciskiem „Ustaw” w DocPro nie przechodzi do Kontynuacji dodanej w Karcie, dopóki okno nie ma
    wyboru leku (etap 5). Pacjent zostaje na liście „aktualnie leczeni”, a po wybraniu leku z niej znika; przed zapisem
    pokazuje się żółta linia.
12. Gdy przy otwieraniu wizyty nie da się odczytać dziennika, wizyta otwiera się z dotychczasową listą, a odczyt jest
    ponawiany przed zapisem.
13. „Wybierz wersję” użyte w otwartej wizycie nie dostaje jej oznaczenia. Zawęża DO4 („każda wersja zrobiona w wizycie”).
14. Szczegóły dawnej wizyty pokazują wartość wpisu z tamtej wizyty, bez dopisku o późniejszej poprawce.
15. Masa skasowana w wizycie po dodaniu wpisu nie daje ostrzeżenia z ustalenia 6.

Kolejność PR: A (oznaczenie wizyty: odczyt i opis), B (listy z dziennika i żółta linia; akceptacja kliniczna na tabeli
przypadków), C (okno z pomiarem wizyty; akceptacja kliniczna podpowiedzi leku i dawki). Zapis wizyty nie może usunąć z
listy tego, czego dziennik nie zna: leku z „Ustaw”, wpisu nieprzyjętego jeszcze przez dziennik, treści brakującej wersji
ani dawnego punktu z wizyty, z której powstaje szkic.

**PR A przygotowany 2026-12-28** (gałąź `agent/otylosc-etap4-a`; czytnik przed pisarzem). Aplikacja nie zapisuje jeszcze żadnego wpisu z
oznaczeniem wizyty, więc jego skutki lekarz zobaczy dopiero po PR C. Wpisy bez wizyty i przeniesione dawne punkty (`otylm-…`) zapisują się
bajt w bajt jak dotąd. Gotowe są:

- pole `wizyta` w metadanych wersji i `visitContext` w notatce, z zapisem tylko do istniejącej wizyty (`requireActiveVisit`);
- znak przy wpisie z gabinetu: „wizyta w koszu”, „wizyta usunięta”, „wizyty nie ma na tym urządzeniu”; gdy stanu wizyty nie da się
  odczytać, znaku nie ma;
- grupa „Leczenie otyłości” w szczegółach wizyty (ustalenia 8 i 14), a na kartce historii notatka lekarza zamiast wpisu. Surowa treść
  notatki dziennika nie wychodzi także bez modułu dziennika i przy uszkodzonej notatce — wpisu wtedy w szczegółach nie widać;
- ostrzeżenie przed przeniesieniem wizyty do Kosza, gdy dodano w niej wpis, który nadal się liczy. Brzmienie dla jednego wpisu jest z
  makiety. Dwa teksty spoza makiety właściciel przyjął 2026-12-28 („akceptuję komunikaty”): dla kilku wpisów („W tej wizycie dodano wpisy leczenia
  otyłości: X i Y. Wpisy zostaną i nadal będą się liczyły. Jeśli któryś jest błędny, najpierw usuń go w tej wizycie.”) i dla nieudanego
  odczytu („Nie udało się sprawdzić, czy w tej wizycie dodano wpis leczenia otyłości. Jeśli tak, wpis zostanie i nadal będzie się
  liczył.”). Drugi może się pokazać już po PR A, bo przy nieudanym odczycie nie wiadomo, czy wpis jest. Pokazuje się też, gdy nie da się
  odczytać jednej z notatek dziennika, która może być z tej wizyty, nawet jeśli inny wpis z niej jest czytelny: lista byłaby niepełna.
  Przeniesienie wizyty zostaje możliwe.

**Znane ograniczenie, rozwiązane w PR C.** „Scal pacjentów” przenosi wpisy i wizyty, ale wizyta z Kosza zostaje pod dawną
kartą (tak działa sejf sprzed zmiany). Wpis z takiej wizyty dostanie po scaleniu znak „wizyty nie ma na tym urządzeniu”, choć wizyta
jest w Koszu tego urządzenia. Dane wpisu i ich liczenie są poprawne. Od PR C wersja wpisu pamięta numer swojej karty, a znak brzmi „wizyta
usunięta”. Zostaje rzadki przypadek kart łączonych dwa razy, gdy z karty pośredniej nie ma żadnego wpisu z wizytą.

Wpis przywrócony w wizycie ma w jej szczegółach tytuł „Przywrócono: …” (tekst spoza makiety, przyjęty przez właściciela 2026-12-28).

**Warunek przed PR C spełniony.** Właściciel potwierdził 2026-12-28, że wszystkie urządzenia mają wersję z PR A: „wszyscy mają najnowszą
wersję”. Pytanie wraca tylko wtedy, gdy dojdzie nowe urządzenie.

**PR B (#1469)**: właściciel zaakceptował klinicznie tabelę przypadków (`docs/clinical/ALGORITHMS.md`, P-OTYLOSC-LISTY)
i trzy pozostałe rekomendacje — „Przyjmuję wszystkie, scal 1469” (2026-12-29). Gotowe są:

- lista leczenia z dziennika w nowej i w najpóźniej zapisanej wizycie, przy zapisie i w szybkiej ścieżce, z regułami L1–L4: zostaje dawny
  punkt bez notatki, wpis nieprzyjęty przez dziennik, treść brakującej wersji i lek z „Ustaw” (także z formularza i z wizyty źródłowej);
- „Zakończ wizytę” bez zmian w formularzu (ustalenie 5) i wznowienie wizyty po odświeżeniu strony;
- żółta linia (ustalenie 4) w nowym pliku `vilda_otylosc_karta_ui.js`. Karta odświeża ją po zmianie wizyty, wpisów i zapisu;
- karta otyłości w Gabinecie zostaje na wybranym widoku po „Zapisz zmiany”. Otwarcie i zakończenie wizyty wczytuje pacjenta od nowa, więc
  karta zaczyna wtedy od „Przeglądu”, tak jak karta GH;
- wyłącznik `LISTA_WIZYTY_Z_DZIENNIKA`.

Okno „+ Kontynuacja” i „Popraw” działają jak dotąd (PR C). Przyjęte są też dwa warianty żółtej linii spoza makiety —
wizyta bez pewnej daty („…po zapisie wizyty zapisanej 24.11.2026 o 14:32 albo nowej wizyty.”) i zapis bez czytelnej chwili („…po zapisie
ostatnio zapisanej wizyty albo nowej wizyty.”).

**Znane ograniczenie.** Monitor DocPro nadal pisze listę po swojemu (do 8b): punkt o nieznanym rodzaju i treść brakującej wersji giną przy
zapisie wizyty z DocPro tak samo jak przed PR B.

**Znane ograniczenie L2.** Usunięcie wpisu w DocPro, którego dziennik jeszcze nie przyjął, cofa się przy zapisie wizyty na Start: wpis zostaje
na liście, zgodnie z Kartą, dopóki DocPro nie ponowi zapisu usunięcia. Lista nie odróżnia usunięcia od starszego formularza, więc aplikacja nie
zgaduje.

**Znane ograniczenie linii o Koszu.** Sejf nie podaje, co było na liście leczenia wizyty z Kosza. „Wróci na nie po … przywróceniu wizyty z kosza”
jest więc nieprawdą, gdy leczenie zna tylko dziennik: po przywróceniu wizyty linia prosi o jej zapis. Dokładny tekst wymagałby zmiany sejfu.

**PR C przygotowany 2026-12-29** (#1487, gałąź `agent/otylosc-etap4-c`). Właściciel zaakceptował klinicznie podpowiedź leku i dawki (tabela w
`docs/clinical/ALGORITHMS.md`, P-OTYLOSC-KONTYNUACJA), okna i teksty spoza makiety — „Przyjmuję całość PR C” (2026-12-29). Gotowe są:

- wybór „Skąd pomiar” zamiast dwóch pytań o źródło (ustalenie 1); pomiar otwartej wizyty jest w oknie tylko do odczytu. Okno otwarte, zanim wizyta się
  wczytała, bierze jej pomiar samo, gdy tylko będzie gotowy, o ile lekarz niczego nie zmienił;
- wpis z gabinetu dodaje się, poprawia, usuwa i przywraca tylko w otwartej wizycie; w nowej, niezapisanej wizycie zapisuje się razem z nią. Wpis od
  pacjenta i mieszany nigdy nie zapisuje wizyty;
- jeden wpis z pomiarem wizyty (ustalenie 2), ostrzeżenie o zmienionym pomiarze (6), znaki (7) i zdanie w oknie odrzucenia, także po odświeżeniu
  strony (9);
- lek i dawka z wpisu sprzed daty pomiaru albo z Włączenia z tego dnia (3 i 10);
- po dodaniu wpisu komunikat i widok „Wpisy”. Wpis trafia na listę leczenia w formularzu wizyty, a do zapisanej wizyty — z jej zwykłym zapisem;
- dawny punkt bez masy albo rodzaju jest w Karcie tylko do odczytu (DO14 d);
- okna wpisu i „Wybierz wersję” zgłaszają niezapisane zmiany (`element.vildaUnsaved`) dla pytania przy „Wyloguj się”; przy odświeżeniu strony pyta
  przeglądarka. Podczas zapisu okna nie da się zamknąć;
- „Usuń”, „Cofnij” i „Przywróć” blokują przyciski wpisów do końca zapisu, a „Zakończ wizytę”, „Zapisz zmiany” i „Zamknij kartę” na niego czekają.

**Decyzje właściciela przy PR C (2026-12-29):** okno mówi o innej dawce z tego samego dnia („Wpis z tego dnia ma dawkę …”, przypadek 4a w
`docs/clinical/ALGORITHMS.md`), a dawna wizyta bez dnia pomiaru ma nieaktywne „Z tej wizyty”.

**Znane ograniczenie.** Dwa okna tej samej przeglądarki mogą równocześnie dodać po wpisie z pomiarem tej samej wizyty: sejf nie zna tej reguły.

Zakres:

- **Która wizyta.** Lustro i zdarzenia przebiegu są tylko w nowej (rozpoczętej) wizycie albo w edycji najpóźniej
  zapisanej wizyty. W starszej edytowanej wizycie Karta nie odświeża lustra i nie przyjmuje zdarzeń przebiegu (U3,
  zasada 4). Kontynuację z pomiarem tej wizyty (źródło „Gabinet”) przyjmuje, bez odświeżania lustra — przyjęte
  2026-12-16 (DO4 b). Tekst odmowy roboczo, bez słowa „najnowszej” (w GH znaczy ono co innego): „Włączenie, Zakończenie
  i zmianę leku wpiszesz w nowej wizycie albo w wizycie założonej jako ostatnia.” Brzmienie — w makiecie. Różnicę wobec
  GH trzeba nazwać i przetestować: GH wyznacza najnowszą wizytę po dniu klinicznym, sejf — po chwili utworzenia zapisu
  wizyty (`savedAtISO`; „Edytuj wizytę” jej nie zmienia). Test obejmuje przypadek, w którym to dwie różne wizyty, oraz
  rozpoczętą wizytę, która po pierwszym zapisie przestała być najpóźniej zapisaną: jej kolejne zapisy idą w tym samym
  wierszu i nie zmieniają `savedAtISO`, więc późniejszy zapis innej wizyty tego pacjenta (np. z drugiego urządzenia)
  zostaje najpóźniejszy — listy czytają wtedy tamtą wizytę, a Karta pokazuje żółtą linię.
- **Lustro wstawiane przy otwarciu wizyty,** a nie zdarzeniem po fakcie. Projekcja trafia do ładunku wizyty przy jej
  wczytaniu (propozycja: w `loadVisit` w `vilda_home_encounter.js`, po bloku nowej wizyty — linie 457–479 — i przed
  `runAcceptedPatientLoad` / `applyLoadedData`, żeby objąć nową i edytowaną wizytę), bez oznaczania formularza jako
  zmienionego. Listą bazową projekcji jest zawsze lista najpóźniej zapisanej wizyty — nie lista edytowanej wizyty i
  nie pusta. Wiersz wyjściowy nowej wizyty to dziś wynik `model.latest` (najnowsza wg dnia klinicznego), więc listę
  wizyty o najpóźniejszym `savedAtISO` trzeba pobrać osobno. Test: pusta nowa wizyta pacjenta z dziennikiem zostaje
  pustym szkicem, a jej zapis niesie projekcję.
- **Para zapisu.** Lustro zawsze zapisuje jednocześnie `window.obesityTherapyPoints` i klucz modułu
  `OBESITY_THERAPY_POINTS`, z wymuszeniem. Inaczej przy pustej projekcji wraca stara lista albo zapis jest odrzucany
  (`mergeMainSessionOwnedFields`, `vilda_data_import_export.js:2144–2164`). Osobny test pustej projekcji (wszystkie
  wpisy wycofane).
- **Szybka ścieżka.** `retainPatientFacts` u pacjenta z dziennikiem bierze projekcję zamiast kopii z poprzedniej
  wizyty. Ta gałąź nie ma dziś testu.
- **Dawne punkty bez masy albo rodzaju** lustro przepisuje bez zmian. Nie wolno ich po cichu usunąć. Punkt o nieznanym
  rodzaju nie wchodzi dziś do projekcji, więc lustro bierze go z listy bazowej.
- **Monitor DocPro pisze lustro po swojemu do 8b.** Po każdym odczycie dziennika wstawia projekcję do listy formularza
  (`Dzw`) w każdej wczytanej wizycie, także starszej edytowanej, z listą bazową z tej wizyty; zapis wizyty z DocPro ją
  utrwala. Etap 8a tego nie blokuje. Propozycja: monitora nie zmieniać (znika w 8b), różnicę nazwać i przetestować —
  zapis starszej wizyty z DocPro zmienia jej listę, list pacjentów nie zmienia, a Karta pokazuje żółtą linię. Inna
  możliwość: `Dzw` (czytelna część pliku) dostaje reguły „która wizyta” z Karty.
- **Kontynuacja w otwartej wizycie** z pomiarem tej wizyty (DO5), źródło „Gabinet”. Zapis: wpis do dziennika → lista i
  klucz modułu → zgłoszenie zmiany formularza. Wizytę z nową listą zapisuje zwykłe „Zapisz zmiany” albo „Zakończ
  wizytę”. Wyjątek: w nowej, jeszcze niezapisanej wizycie pierwszy wpis najpierw zapisuje tę wizytę razem z innymi
  niezapisanymi polami formularza (`ensureRecorded`), bo sejf nie przyjmie notatki wskazującej wizytę, której nie ma w
  zapisach. W GH była to osobna decyzja właściciela (decyzja 1 z 2026-12-02) — tu DO4 (f). Ten pierwszy zapis niesie
  lustro sprzed wpisu; nowy wpis trafia do wizyty z jej następnym zapisem. Test: stan nowej wizyty i list pacjentów po
  pierwszym wpisie, przed „Zapisz zmiany” i po nim.
- **Ochrona decyzji nr 2.** Kontynuacja ze źródłem „Pacjent” zostaje poza wizytą. Nie uruchamia zapisu wizyty i nie
  oznacza formularza jako zmienionego, także gdy akurat trwa edycja wizyty. Samo odświeżenie lustra też nigdy nie
  zapisuje wizyty — lustro jedzie tylko z zapisem, który lekarz i tak wykonuje (wyjątek: ustalenie 5 z makiety). Test: wpis od pacjenta przy edytowanej
  wizycie nie podnosi jej rewizji.
- **Okno „+ Kontynuacja” poza wizytą** (DO2, przyjęta 2026-12-16). Zostaje w nim tylko źródło „Pacjent”. „Popraw”,
  „Usuń”, „Cofnij” i „Przywróć” działają poza wizytą tylko dla Kontynuacji ze źródłem „Pacjent”. Kontynuację ze źródłem
  „Gabinet” (dawną i tę z pomiarem wizyty) poprawia się i usuwa w otwartej wizycie — DO2 (e). „Wybierz wersję” zostaje
  poza wizytą jak dziś. Dawny wpis mieszany liczy się tu jako „Pacjent” (ustalenie 1 z makiety). To wyjątek od zasady 3: wybór wersji Włączenia albo Zakończenia może zmienić rodzaj albo lek
  wpisu, usunąć go albo przywrócić — DO2 (f).
- **Żółta linia.** Gdy fakty list w najpóźniej zapisanej wizycie różnią się od projekcji, Karta pokazuje stałą
  informację „Listy pacjentów zobaczą zmianę po zapisie wizyty.” Obejmuje to nieudany zapis wizyty, Kosz, przywrócenie
  z Kosza, „Przywróć tę wersję” w Historii wersji i zapis z urządzenia, które nie miało jeszcze cudzych notatek, a
  także zapis innej wizyty tego pacjenta (np. z drugiego urządzenia) po pierwszym zapisie rozpoczętej wizyty („Która
  wizyta”). W tym ostatnim przypadku zapis rozpoczętej wizyty list nie zmienia (ten sam wiersz, `savedAtISO` bez
  zmiany). Listy zmieni dopiero zapis tamtej, najpóźniej zapisanej wizyty albo zapis kolejnej nowej wizyty (sonda na
  kodzie sejfu, nie w przeglądarce). Żółta linia nie może więc wtedy obiecywać zmiany po zapisie otwartej wizyty —
  brzmienie w makiecie. Nie obejmuje usterki U2: po zmianie leku jednego dnia projekcja i lista zgodnie pokazują
  „zakończone” — przed tym chroni tylko reguła kolejności (DO13). Test zgodności woła prawdziwą regułę sejfu, nie jej
  kopię. To kontynuacja komunikatu z decyzji z 2026-11-19 (P-OTYLOSC-SKOK).
- **Oznaczenie wizyty na wpisie** (DO4). Wersja wpisu zrobiona w otwartej wizycie niesie jej identyfikator w
  metadanych notatki, a notatka — `visitContext`. Wyjątek: Kontynuacja ze źródłem „Pacjent” oznaczenia nie dostaje,
  także przy otwartej wizycie („Ochrona decyzji nr 2”). Sejf przyjmuje taką notatkę tylko wtedy, gdy wskazana wizyta
  jest w zapisach pacjenta i nie leży w Koszu (`requireActiveVisit`, po `ensureRecorded`; tę opcję musi przekazać
  funkcja `zapisz` dziennika, która dziś woła `savePatientNoteOnce` bez opcji — `vilda_cykle_leczenia.js:1608`), pod
  tą samą blokadą, z której korzysta Kosz. Tego, czy wizyta jest otwarta na ekranie, a przy zdarzeniu przebiegu także
  nowa albo najpóźniej zapisana (zasada 4), sejf nie sprawdza — pilnuje tego kod Karty.
- **Zgodność wstecz nowych pól.** Stałą listę 12 pól wpisu narzuca wspólny `vilda_cykle_leczenia.js` (`normalizuj`,
  `planPoprawki`, `odkoduj`), a nie tylko `Dzdane` monitora; `zakoduj` nie zna `visitContext`. Przyjęte 2026-12-16 razem
  z DO4: nowe pola (oznaczenie wizyty, w etapie 6 przyczyna unieważnienia) są polami wersji w metadanych notatki, obok
  `createdAtISO` i `urzadzenie`. Nie wchodzą do `dane` i poprawka ich nie kopiuje — każda wersja niesie własne. Wymaga
  to zmiany `wersja`, `zakoduj` i `odkoduj`; plik ładują obie strony, więc Karta i DocPro dostają zmianę razem, a
  `Dzdane` zostaje bez zmian. Wersja zapisana w DocPro albo w starszej wersji aplikacji tych pól nie ma; poprzednia
  wersja z oznaczeniem zostaje w historii wpisu. Bez nowej wartości operacji. Testy: wpis z Karty poprawiony w DocPro i
  odwrotnie; notatka z nowymi polami czytana dzisiejszym kodem.

Zastrzeżenia do oznaczenia wizyty (z kodu): `visitContext` i cała treść notatki (razem z linią metadanych) wchodzą do
porównania przy zapisie jednorazowym, więc wersje przenoszonych dawnych punktów (`otylm-…`) muszą zostać bez
`visitContext` i bez nowych pól metadanych — inaczej powtórny zapis da konflikt i przerwie zapis wpisu. Szczegóły
wizyty i historia pokazałyby notatki dziennika na surowo; potrzebny jest filtr albo czytelny opis
(`vilda_visit_history_ui.js`, `vilda_home_visit_history.js`). `ensureRecorded` zapisuje nową wizytę przed notatką.
Trzeba też sprawdzić, czy starsza wersja aplikacji i synchronizacja zachowują `visitContext`. Zgodności daty notatki
(data pomiaru) z dniem wizyty w `visitContext` sejf nie wymaga — porównuje tylko wizytę wskazaną w `visitContext` z
zapisami pacjenta (`vilda_vault.js:19646–19654`; sonda na kodzie sejfu, nie w przeglądarce). Ma to znaczenie dla
Kontynuacji z wcześniejszą datą pomiaru wpisanej w otwartej wizycie (DO2 a, DO5) i dla Włączenia z datą wsteczną (etap
5).

W kodzie: zdarzenie `vilda:therapy-points-changed` gospodarz sekcji obsługuje dziś tylko dla `source: 'gh'`; dziennik
wysyła `source: 'obesity-dziennik'`. Reguły własności sekcji (P-SESJA-AKTYWNY-AUTOR; dopełnianie trzech list punktów
leczenia z sesji w `vilda_data_import_export.js` — GH, otyłość, bisfosfoniany, P-GH-PUSTA-LISTA-WIZYTA;
`retainPatientFacts` w `vilda_home_encounter.js`) mają historię błędów — ich przegląd i testy są częścią etapu.

### Etap 5 — zdarzenia przebiegu w Karcie

**Makieta i siedem rekomendacji przyjęte 2026-12-30: „Przyjmuję etap 5”.** Dokładne układy, teksty, odmowy i podział na PR 5a–5d są w
`docs/OTYLOSC_ETAP5_USTALENIA.md`; przy różnicy z opisem niżej obowiązuje tamten dokument.

**Stan po PR 5a (2026-12-30).** Jest droga zapisu (`VildaDziennikOtylosciUI.zdarzenie`), dostęp według rodzaju wpisu, plan zmiany leku i odmowa nowego
wpisu bez wieku. Przełącznik `ZDARZENIA_W_KARCIE` jest wyłączony, więc lekarz nie widzi żadnej zmiany, a nowa droga jest niedostępna. Opis dla PR 5c
i 5d: `docs/ZRODLA_ARTEFAKTOW.md`, P-OTYLOSC-ZDARZENIA. Do wiadomości właściciela:

- gdy ostatni zapis ma chwilę z przyszłości (spieszy się zegar innego urządzenia), nowa wizyta nie zmieniłaby list pacjentów. Dlatego zdarzenie
  dostaje odmowę przed zapisem; tekst doda PR 5c;
- „Nie znam daty włączenia” z pomiarem wizyty, która ma już Kontynuację, to druga Kontynuacja, więc odmowa;
- od PR 5d nowa Kontynuacja u pacjenta bez daty urodzenia i bez wcześniejszego wpisu z wiekiem wymaga podania wieku. Dziś zapisuje 0 albo wiek
  późniejszego wpisu. Pola wieku musi dodać PR 5c;
- zmiana leku to dwa zapisy, bo sejf nie zapisuje dwóch notatek naraz. Zamknięcie strony między nimi zostawia samo Zakończenie, czyli poprawny stan;
- dwa okna, które zapisują w tej samej chwili, mogą dać dwa Zakończenia. Nic nie ginie, a wpis porządkuje się w DocPro.

**Stan PR 5b (2026-12-30): kod gotowy; tabela 17 przypadków przyjęta („Przyjmuję całość 5b”), trzy uzupełnienia spoza tabeli też („Przyjmuję uzupełnienia”).** Po wizycie bez pomiaru „Status” pokazuje ostatnie zmierzone wartości, każdą z
datą i wiekiem z dnia pomiaru. Tabela 17 przypadków: `docs/clinical/ALGORITHMS.md`, P-STATUS-OSTATNI-POMIAR. Przy wizycie z
samą masą albo samym wzrostem druga wartość jest z wcześniejszej wizyty (wiersze 11 i 12, przyjęte). Do wiadomości właściciela:

- nie ma limitu wieku pomiaru; stary pomiar ma po prostu starą datę;
- tempo wzrastania dalej znika do następnego pomiaru wzrostu;
- skopiowane podsumowanie nie zawiera dawnego pomiaru;
- wpis leczenia z wizyty przeniesionej do Kosza nadal się liczy.

**Stan PR 5c (2026-12-30): kod, testy jednostkowe i testy w przeglądarce (`tests/e2e/otylosc-zdarzenia-okna.spec.mjs`) gotowe, przełącznik nadal wyłączony.** Są przyciski „+ Włączenie” i „Więcej”, okna „Włączenie leczenia”,
„Dopisz Włączenie” i „Zakończ leczenie”, „+ Włączenie” w pustej sekcji, pole wieku także w „+ Kontynuacja” i „Ostatnia dawka” po zakończonym leczeniu.
Dopóki `ZDARZENIA_W_KARCIE` jest `false`, lekarz widzi to samo co po PR 5b (test porównuje 47 rysunków Karty z kodem sprzed zmiany). Zostaje PR 5d:
„Zmień lek”, teksty odsyłające do DocPro i włączenie przełącznika. Do decyzji właściciela przed PR 5d:

- **teksty, których ustalenia nie podają.** Zły zegar: „Ostatnia wizyta ma późniejszą godzinę zapisu niż ten komputer. Sprawdź datę i godzinę.” Niepewny zapis:
  „Nie wiadomo, czy wpis się zapisał. Spróbuj ponownie.” Brak danych leków: „Nie wczytano listy leków. Odśwież stronę.” Dawka: „Wpisz samą liczbę, np. 7,5.”
  Data sprzed urodzenia: „Data jest sprzed urodzenia pacjenta. Popraw ją.” Inny cykl: „Ten wpis trafiłby do innego leczenia. Popraw datę.” Zmieniony pomiar: „Pomiar wizyty się zmienił. Sprawdź
  dane w oknie i zapisz ponownie.” Pusta sekcja: „Nie udało się odczytać wpisów leczenia. Spróbuj ponownie.”;
- lek w „Zakończ leczenie” jest z ostatniego wpisu cyklu, który go ma, a w „Dopisz Włączenie” z pierwszego: w dawnym cyklu z różnymi
  lekami tylko taki przyjmą reguły. Bez leku okno pisze „lek nie zapisany”, a komunikat „Zakończono leczenie.”;
- gdy wizyty nie da się już zapisać (jest zamknięta albo istnieje nowsza), komunikat to samo „Wpis zapisano, ale wizyty nie.”, a żółta linia zostaje;
- „Nie znam daty włączenia”, gdy drugie okno zapisało w tym czasie Włączenie tego leczenia: Kontynuacja się zapisuje, a komunikat to samo
  „Zapisano Kontynuację.”, bez odesłania do „Dopisz Włączenie”;
- przy „Nie znam daty włączenia” ostrzeżenie o wieku mówi „W dniu pomiaru”, nie „W dniu włączenia”;
- wpis z dwiema wersjami nie blokuje „Więcej”.

**Przyjęte przez właściciela 2026-12-31 („Przyjmuje.”), wykonane w PR 5c:**

1. bez daty urodzenia i bez wieku w formularzu wizyty okno mówi „Nie zapisano. Uzupełnij wiek w formularzu wizyty i spróbuj ponownie.” Wiek podany
   w oknie nadal nie wystarcza do zapisania wizyty;
2. leczenie znane tylko z notatek o lekach ma „+ Włączenie” pod kartą „wg notatek”, gdy sprawdzono już, że Karta nie ukrywa wpisów;
3. podpowiedź „0 mg” albo „odstawiono” zostaje tylko w „+ Kontynuacja” i „Popraw”: Włączenie i Zakończenie nie są przerwą.

**Stan PR 5d (2026-12-31): kod i testy gotowe, przełącznik `ZDARZENIA_W_KARCIE` włączony. Przyjęte przez właściciela 2026-12-31 („Przyjmuję całość 5d”).** Doszło okno
„Zmień lek” (Zakończenie dotychczasowego i Włączenie nowego leku z tego samego dnia). Teksty o dodawaniu Włączenia, Zakończenia i zmianie leku
prowadzą teraz do Karty. Poprawianie istniejących Włączeń i Zakończeń, uzupełnianie ich danych i porządkowanie wpisów zostają w DocPro do etapu 6. Zakończonego
leczenia bez Włączenia nie da się uzupełnić w Karcie, więc tam rada też prowadzi do DocPro. Przyjęte ustalenia:

- odesłanie brzmi „w otwartej wizycie: „Więcej” › „Dopisz Włączenie””. Dopisek „w otwartej wizycie” nie jest w ustaleniach: bez niego tekst w Karcie
  otwartej z listy albo tylko do odczytu obiecywałby przycisk, którego tam nie ma;
- lista „Nowy lek” pomija leki z tą samą substancją. Zamiana dawnego Ozempicu na Wegovy to „Zakończ leczenie” i „+ Włączenie”;
- po zapisaniu samego Zakończenia przycisk zamknięcia okna nazywa się „Zamknij”, bo Zakończenia nie cofa (makieta miała „Anuluj”);
- „+ Kontynuacja” wymaga wieku, gdy aplikacja go nie zna;
- dopisku „możliwa powtórka” nie ma, gdy wpisy mają różne leki;
- „+ Kontynuacja” od pacjenta z datą sprzed pierwszego wpisu, bez Włączenia, zaczynałaby leczenie, więc Karta jej odmawia. W otwartej wizycie zdanie
  brzmi: „Ten wpis zaczyna leczenie albo zmienia lek. Użyj „Więcej” albo „+ Włączenie”.”

Zakres (makieta przed kodem):

- **Jeden przełącznik w kodzie** (wzór: `DECYZJE` w `vilda_gh_punkty_karta.js`). Włączenie i wyłączenie etapu to jedna
  linia. Do 8a DocPro nadal przyjmuje te same wpisy.
- W sekcji otyłości Karty w Gabinecie, w nowej albo najpóźniej zapisanej (edytowanej) wizycie: „Włączenie leczenia”
  (także u pacjenta bez wpisów i z datą wsteczną — leczenie rozpoczęte wcześniej albo w innym ośrodku), „Zakończenie
  leczenia”, zmiana leku.
- Okno wpisu: wybór rodzaju wpisu, lek z katalogu, podpowiedzi dawek wg tabeli ChPL, data, masa i wzrost (pomiar z
  wizyty — DO5). Okno pokazuje, do którego cyklu trafi wpis (w monitorze: „Ta wizyta trafi do cyklu …”) — ważne przy
  Włączeniu z datą wsteczną. Uwagi kwalifikacyjne dla wybranego leku i „Kopiuj zalecenia” — według DO8 (etap 7b).
  Reguły te same co w monitorze, przez `VildaCykleLeczenia.sprawdz`: wzrost wymagany przy każdym Włączeniu (także
  dorosłego) i przy Zakończeniu cyklu dziecka (R9), zmiana substancji jako nowy cykl (R6), pytanie potwierdzające i
  wybór „cykl bez Włączenia” (R4).
- **Wiek wpisu.** U pacjenta bez daty urodzenia pierwsze Włączenie i Włączenie wcześniejsze niż wszystkie wpisy
  dostałyby dziś wiek 0 albo wiek późniejszego wpisu (`vilda_cykle_leczenia.js:2300–2309`; dziennik przyjmuje wiek 0 bez
  błędu, bo `normalizuj` zamienia brak wieku na 0). Od wieku zależą grupa kryteriów ChPL, reguła R9 i BMI-SDS. Według
  DO5 (a), przyjętej 2026-12-16: pole wieku jak w monitorze, pokazywane tylko u pacjenta bez daty urodzenia; bez wieku
  odmowa. Testy: pacjent bez daty urodzenia i bez wpisów; ten sam pacjent z wpisem późniejszym; odmowa wpisu bez wieku
  na poziomie dziennika, nie tylko okna.
- **Zapis:** wpis do dziennika z oznaczeniem wizyty → lista i klucz modułu → zapis wizyty od razu, z kontrolą zapisanej
  listy (jak w GH). Zapis od razu, bez „Zapisz zmiany” i bez „Cofnij” — przyjęte 2026-12-16 (DO4 e). W nowej, jeszcze
  niezapisanej wizycie kolejność to: zapis wizyty (`ensureRecorded`) → wpis → lista i klucz modułu → drugi zapis wizyty
  (DO4 f). Test obejmuje nieudany drugi zapis. Zapis wizyty od razu po wpisie jest tylko dla zdarzeń przebiegu (także po
  poprawce zmieniającej przebieg, usunięciu, cofnięciu usunięcia i unieważnieniu — etap 6, DO16). Pierwszy zapis nowej,
  jeszcze niezapisanej wizyty przed wpisem (`ensureRecorded`) dotyczy każdego wpisu z oznaczeniem wizyty, także
  Kontynuacji z etapu 4 (DO4 f). Test: po Włączeniu, Zakończeniu i zmianie leku w Karcie listy „Leczenie otyłości:
  aktualnie leczeni / lek X” pokazują zmianę od razu (DO16, przyjęta 2026-12-16). Kod zapisu to kopia wzorca GH z
  przeniesionymi testami; wydzielenie wspólnego modułu dopiero po 5b GH.
- **Nieudany zapis listy albo wizyty:** wpis zostaje w dzienniku, nic nie jest usuwane, a Karta pokazuje żółtą linię
  (DO4). Różnica wobec GH dotyczy tylko kroku listy: GH cofa wtedy notatkę o unieważnieniu (decyzje O 1–8). Po
  nieudanym zapisie wizyty także w GH notatka zostaje.
- **Zmiana leku jednego dnia** to dwa wpisy z tą samą datą: Zakończenie i Włączenie. Wymaga reguły kolejności z etapu
  1 (DO13).
- **Zdarzenie zdalne** (DO2): rodzic zgłasza odstawienie leku albo lekarz zmienia lek bez wizyty w gabinecie. Przyjęte
  2026-12-16 (DO2 c): rozpoczęta wizyta bez pomiarów. Przed etapem trzeba sprawdzić testem, czy taka wizyta się zapisuje
  i kończy oraz co pokazują „Status”, Start i porównanie wizyt, gdy najnowsza wizyta nie ma pomiarów (34 miejsca w 16
  plikach czytają pierwszy zapis z listy — do przeglądu). Każdy wpis wymaga jednak masy, a każde Włączenie oraz
  Zakończenie cyklu dziecka — także wzrostu (R9). Wizyta bez pomiarów ich nie ma, a okno bierze masę i wzrost z pomiaru
  wizyty (DO5). Przy zdarzeniu zdalnym lekarz wpisuje ręcznie masę (i wzrost, gdy wymaga go R9) podaną przez rodzica, ze
  źródłem „Pacjent”; bez masy odmowa (DO5 c, 2026-12-16).
- **Bez otwartej wizyty („Tylko odczyt”)** w Karcie w Gabinecie: u pacjenta z wpisami przycisków zdarzeń przebiegu nie
  ma i nie ma notki — jak w bloku punktów GH po R-01. U pacjenta bez wpisów „Włączenie leczenia” jest widoczne, ale
  nieaktywne, z powodem (w GH: „Włączenie leczenia dodasz w rozpoczętej lub edytowanej wizycie.”) — tak jest w GH;
  makieta rozstrzyga, czy tak zostaje.
- **Karta w oknie** (także przy otwartej wizycie — DO6): przyciski zdarzeń przebiegu są nieaktywne, z powodem (w GH:
  „Punkty dodasz i poprawisz w Karcie pacjenta w Gabinecie.”). Klasyczna Karta — tak samo albo bez przycisków, do
  makiety. Powód pokazuje stały tekst pod przyciskiem (DO15 a, 2026-12-16, jak dziś w otyłości po decyzji z 2026-11-19);
  brzmienie w makiecie.
- **Zgodność wstecz:** jak w etapie 4 — nowe pola są polami wersji, bez nowej wartości operacji. Test: zdarzenie
  przebiegu z Karty poprawione w DocPro i odwrotnie.
- Obsługa z klawiatury i czytnika ekranu — wymagania jak w etapie 1 planu GH (`docs/GH_DO_KARTY_PLAN.md`, „Obsługa z
  klawiatury i czytnika ekranu”): fokus po otwarciu okna, Esc i powrót fokusu na przycisk, który je otworzył, odmowy i
  ostrzeżenia czytane przez czytnik; na telefonie okno nie wchodzi pod dolne menu. Testy: klawiatura, powrót fokusu,
  telefon.
- Instrukcja EDM § 2 pkt 12: zapis wizyty i lustro idą przez dotychczasowy moduł wizyty i tylko dla jawnie rozpoczętej
  albo edytowanej wizyty tej samej kartoteki.

### Etap 6 — poprawianie, unieważnianie, naprawy

**Makieta i sześć rekomendacji przyjęte 2026-12-31: „Przyjmuję etap 6”.** Dokładne okna, teksty, odmowy i podział na PR 6a–6d są w
`docs/OTYLOSC_ETAP6_USTALENIA.md`; przy różnicy z opisem niżej obowiązuje tamten dokument.

**Stan PR 6a (2026-12-31): kod i testy gotowe.** Dziennik umie zapisać i odczytać unieważnienie z przyczyną, liczy stan „unieważniony” ze wszystkich
wersji, nie poprawia usuniętego wpisu i nie przywraca unieważnionego. Droga zapisu z etapu 5 obsługuje też poprawkę, usunięcie, przywrócenie i
unieważnienie, także zmiany leku jako całości; żaden przycisk jeszcze z niej nie korzysta. Unieważnianie wyłącza przełącznik `UNIEWAZNIANIE_W_KARCIE`
(`false` do PR 6d). Lekarz widzi: nowe zdanie przed Koszem, „Zamknij” zamiast „Anuluj” po niepewnym zapisie zdarzenia („Zmiany nie zapisano.” po zamknięciu, gdy wpisu nie ma), a przy wpisie unieważnionym
(np. po włączeniu 6d na innym urządzeniu) dzień i przyczynę zamiast „Przywróć”. Czytnik ekranu ogłasza żółtą linię także po zmianie zakładki karty.
Dopisek „(przywrócone)” przed Koszem właściciel przyjął 2026-12-31 („Dodaj dopisek”). Scalone jako PR #1542.

**Stan PR 6b (2026-12-31): kod i testy gotowe.** „Popraw” to jedno okno dla Włączenia, Zakończenia i Kontynuacji, z polami z wpisu. Pytania stoją w jednej
ramce, odmowy przy polu. „Usuń” to małe okno; „Cofnij” i „Przywróć” działają dla zdarzeń dodanych i usuniętych w tej wizycie, także po odświeżeniu strony.
Zmiana leku usuwa się, wraca i zmienia datę lub pomiar jako całość. Zmiana przebiegu zapisuje od razu całą wizytę, więc listy pacjentów są aktualne.
Wcześniejsze zdarzenie ma „Popraw” i „Edytuj w DocPro →” (unieważnianie nadal wyłączone); poza nową albo najpóźniej zapisaną wizytą stoi jedno zdanie zamiast przycisków.

Dopowiedzenia do ustaleń, przyjęte przez właściciela 2026-12-31:

- „We wpisie jest jeszcze 74,6 kg. „Zapisz zmiany” wstawi pomiar z wizyty.” — gdy wpis z tej wizyty ma inny pomiar niż formularz (dzisiejsze zdanie);
- „Zapisze się też cała ta wizyta.” także w oknie „Usuń”; „Wpis przejdzie do innego leczenia.”, gdy numer cyklu się nie zmienia; „Powstanie cykl 2.”, gdy nowy cykl ma Włączenie;
- „Poprawiono tylko … . … jeszcze nie.” i „Przywrócono tylko …”, gdy zapisał się jeden z dwóch wpisów; „Nie wiadomo, czy zmiana się zapisała. Spróbuj ponownie.”;
- lista leku także przy dawnym wpisie bez zapisanego leku (DO8 d);
- „Najpierw wybierz wersję wpisu Włączenie Mounjaro.”, gdy drugi wpis zmiany leku ma dwie wersje; po niepewnym „Cofnij” albo „Przywróć” ten sam przycisk ponawia,
  a gdy Karta narysuje się od nowa i wpis już w niej jest, zostaje „Zmianę zapisano, ale wizyty nie. Użyj „Zapisz zmiany”…”;
- zdanie Analizy o brakującym leku wskazuje „Popraw” zamiast DocPro już teraz; pozostałe teksty Analizy zmienia PR 6c.

**Stan PR 6c (2026-12-31): kod i testy gotowe.** Pod nagłówkiem „Leczenie otyłości” stoi w każdej zakładce pasek porządkowania: jedno zdanie i jeden przycisk
(§ 4 ustaleń). Przycisk otwiera okno; niczego nie zapisuje sam. „Zapisz zmianę leku” zapisuje Zakończenie i Włączenie w tej kolejności, a po przerwaniu
prowadzi do drugiej części. Przy pasku nie ma dawnego baneru ani ramki o brakującym Włączeniu. Nagłówek cyklu pokazuje aktualny lek (M14). Monitor DocPro oznacza
wpis z dwiema wersjami i odmawia zmiany przed pytaniem (M13). Okno „Unieważnij” jest gotowe, ale wyłączone (`UNIEWAZNIANIE_W_KARCIE = false`) do PR 6d.

Dopowiedzenia (`docs/OTYLOSC_ETAP6_USTALENIA.md`, § 12): przyjęte przez właściciela 2027-01-01.

**Stan PR 6d (2027-01-01): unieważnianie włączone.** `UNIEWAZNIANIE_W_KARCIE = true`. Przy zdarzeniu z wcześniejszej wizyty stoi „Unieważnij” z wymaganą
przyczyną zamiast „Edytuj w DocPro →”, także w pasku porządkowania przy Zakończeniu bez leczenia. Właściciel potwierdził 2027-01-01, że wszystkie urządzenia
Gabinetu mają wersję z PR 6c. Na tym kończy się etap 6. Zostają osobno: trzy i więcej Włączeń oraz Zakończenie bez daty z za niskim wiekiem (mały PR do reguł).

- **„Popraw”** dla każdego rodzaju wpisu. Zdarzenie przebiegu i poprawka zmieniająca przebieg — tylko w nowej albo
  najpóźniej zapisanej wizycie (zasada 4). Zwykła Kontynuacja ze źródłem „Gabinet” — w otwartej wizycie (DO2 e), także w
  starszej edytowanej, gdy to Kontynuacja z pomiarem tej wizyty, bez odświeżania lustra (DO4 b, 2026-12-16). Kontynuacja
  ze źródłem „Pacjent” — także poza wizytą, jak dziś. Poprawka zmieniająca przebieg przechodzi przez te same reguły
  cykli co nowy wpis, z pytaniem potwierdzającym. Przyczyny poprawki (R-03, odłożone) plan nie wprowadza. Poprawka daty
  Włączenia u pacjenta bez daty urodzenia zachowuje dziś stary wiek wpisu — ta sama reguła wieku co w etapie 5.
- **Pytania przed zapisem poprawki** (decyzje z 2026-09-13, dziś tylko w zminifikowanym kodzie monitora): usunięcie
  dawki, usunięcie wzrostu, zmiana punktu odniesienia oceny. Te same warunki, z testem różnicowym; brzmienie w
  makiecie. Daty w Karcie usunąć się nie da.
- **Usuwanie według DO3** (przyjęta 2026-12-16): zdarzenie przebiegu dodane w bieżącej wizycie można usunąć — to wersja
  „wycofana” bez przyczyny, z „Cofnij”. Wcześniejsze dostaje unieważnienie — wersję „wycofaną” z wymaganą przyczyną
  (trzy przyczyny jak w GH), bez „Przywróć”. W obu przypadkach wpis zostaje na liście „Usunięte wpisy” (zasada 8).
  Zwykła Kontynuacja zachowuje „Usuń” z „Cofnij” i „Przywróć” (poza wizytą tylko ze źródłem „Pacjent” — DO2 e). Tabela
  wyraźnie oznacza, który wiersz można cofnąć, a który tylko unieważnić (zmienione 2026-12-31: bez osobnego oznaczenia, różnicę pokazuje nazwa przycisku).
- **Zapis unieważnienia:** dzisiejsza wersja „wycofana” z dodatkowym polem przyczyny. Bez nowej wartości operacji, bo
  dzisiejszy czytnik odrzuca nieznaną (`odkoduj`, `vilda_cykle_leczenia.js:999–1000`) i notatka stałaby się
  nieczytelna dla starszej wersji aplikacji.
- **Czego nie da się wymusić danymi: „bez cofania”.** Dzisiejsza Karta nie przywraca Włączenia ani Zakończenia
  („Przywróć” odmawia), a monitor nie ma przywracania. Starsza wersja aplikacji i monitor DocPro (do 8a) pozwalają
  jednak dodać taki wpis ponownie jako nowy; prowadzi tam z Karty przycisk „Dodaj ponownie w DocPro →”, który zostaje
  do 8a także w nowej wersji Karty. Wersja sprzed etapu 6 nie zna unieważnienia, więc aktualizacja urządzeń przed
  etapem nic tu nie daje. Dlatego etap wchodzi w dwóch krokach. Najpierw na wszystkie urządzenia Gabinetu trafia
  wersja, która rozpoznaje unieważnienie z przyczyną, ukrywa przy nim „Przywróć” i blokuje poprawkę wpisu wycofanego.
  Unieważnianie włącza przełącznik (jak w etapie 5) dopiero wtedy, gdy właściciel potwierdzi, że tę wersję mają
  wszystkie urządzenia (DO11 a). Drogi przez DocPro to nie zamyka — zamyka ją dopiero 8a. Są jeszcze dwie drogi.
  „Wybierz wersję” po konflikcie wersji może przywrócić unieważniony wpis (DO2 f). Plan poprawki przyjmuje dziś
  poprawkę wpisu wycofanego i ożywia go (`planPoprawki` nie sprawdza stanu „usunięty”; z sondy na module, nie w
  przeglądarce) — etap dodaje blokadę takiej poprawki, z testem.
- **Bez nowego trwałego usuwania.** GH po nieudanym zapisie listy usuwa notatkę o unieważnieniu (`cofnijNotatki`). Ten
  plan tego nie kopiuje (instrukcja EDM § 2 pkt 7).
- **Zapis wizyty od razu** (DO16, przyjęta 2026-12-16): poprawka zmieniająca przebieg, usunięcie zdarzenia przebiegu,
  cofnięcie tego usunięcia i unieważnienie — tylko w nowej albo najpóźniej zapisanej wizycie (zasada 4, jak „Popraw”
  wyżej) — zapisują wizytę od razu, tak jak nowy wpis w etapie 5: wersja wpisu z oznaczeniem wizyty (Kontynuacja ze
  źródłem „Pacjent” bez oznaczenia — DO4 a), lista i klucz modułu, potem zapis wizyty z kontrolą zapisanej listy; w
  nowej, jeszcze niezapisanej wizycie najpierw `ensureRecorded` (DO4 f). Dotyczy to także napraw z tego etapu, które są
  takimi działaniami. Nieudany zapis — jak w etapie 5: nic nie jest usuwane, a Karta pokazuje żółtą linię. Bez tego
  listy pacjentów czekałyby na „Zapisz zmiany” albo „Zakończ wizytę”. Test: po każdym z tych działań listy „Leczenie
  otyłości: aktualnie leczeni / lek X” pokazują zmianę od razu.
- **Kosz** (DO4): przed przeniesieniem do Kosza wizyty, w której powstały zdarzenia przebiegu, Karta ostrzega. Wpis
  zostaje w dzienniku z oznaczeniem „wizyta w Koszu”. Wizyta przywrócona z Kosza wraca ze starym lustrem. Naprawia je
  dopiero zapis: tej wizyty po otwarciu (jeśli jest najpóźniej zapisana) albo nowej wizyty; samo otwarcie niczego nie
  zapisuje (etap 4). Do tego czasu Karta pokazuje żółtą linię. Po wygaśnięciu treści Kosza (30 dni, R-05) wpis zostaje z
  opisem „wizyta usunięta”; Kosza Karta nie blokuje, tylko ostrzega (DO4 c, przyjęta 2026-12-16).
- **Naprawa zapisu „wymaga uporządkowania” w Karcie.** Są cztery rodzaje niezgodności (dwa Włączenia w cyklu,
  Włączenie nie pierwsze, Zakończenie bez wizyt, zmiana substancji w cyklu) oraz Włączenie albo Zakończenie bez daty.
  Naprawy te same co w banerze monitora, ale zawsze przez reguły cykli i dziennik. Naprawa, która usuwa zdarzenie
  przebiegu („Usuń to Zakończenie”), idzie zasadami DO3 — przy wpisie z wcześniejszej wizyty to unieważnienie z
  przyczyną. Naprawa zmieniająca rodzaj wpisu to poprawka, bez przyczyny (R-03, odłożone).
- **Cykl bez Włączenia po poprawce albo unieważnieniu:** gdy poprawka daty wyprowadza wpis do nowego cyklu bez
  Włączenia albo unieważniane jest Włączenie cyklu, Karta pyta o potwierdzenie tekstem z reguł cykli, jak monitor.
  Wybór „cykl bez Włączenia” (R4) przy nowym wpisie należy do etapu 5.
- **Włączenie i Zakończenie znane tylko z listy wizyty** nie wymagają osobnego przejęcia (DO14 c zmieniona 2026-12-22):
  od etapu 1 punkt bez notatek jest zwykłym wpisem, więc jego poprawka i unieważnienie idą tą samą drogą co pozostałe.
  Test: poprawka i unieważnienie takiego Włączenia i Zakończenia w otwartej wizycie; odmowa w starszej edytowanej wizycie.
- Konflikt wersji i „Wybierz wersję” zostają bez zmian, także poza wizytą; wybór wersji może przywrócić unieważniony
  wpis (DO2 f, przyjęta 2026-12-16).
- **Testy i warunek przyjęcia:** unieważnienie z przyczyną czytane dzisiejszym kodem (wpis widoczny jako usunięty);
  ukryte „Przywróć”; unieważniony wpis dodany ponownie w DocPro albo w starszej wersji aplikacji (stan opisany, do 8a);
  blokada poprawki wpisu wycofanego; ostrzeżenie przed Koszem i oznaczenie „wizyta w Koszu”; przywrócenie wizyty z Kosza
  i żółta linia; każda naprawa przechodzi przez reguły cykli i dziennik; dwie wersje wpisu po unieważnieniu; „Popraw”
  zmieniające przebieg z pytaniem potwierdzającym; zapis wizyty od razu i listy pacjentów aktualne od razu po poprawce
  zmieniającej przebieg, usunięciu, cofnięciu usunięcia i unieważnieniu (DO16).
- Obsługa z klawiatury i czytnika ekranu — wymagania jak w etapie 1 planu GH (`docs/GH_DO_KARTY_PLAN.md`, „Obsługa z
  klawiatury i czytnika ekranu”): fokus po otwarciu okna, Esc i powrót fokusu na przycisk, który je otworzył, odmowy i
  ostrzeżenia czytane przez czytnik; na telefonie okno nie wchodzi pod dolne menu. Testy: klawiatura, powrót fokusu,
  telefon.

### Etap 7 — tabela i podpowiedzi

**Część pierwsza przygotowana 2026-12-29: widok „Wpisy” (P-OTYLOSC-WPISY-WIDOK, gałąź `agent/otylosc-etap7-wpisy`).** Zaczęła się od słów
właściciela: „jak jest Karta leczenie otyłości to nie podoba mi się ta sekcja Wpisy, załączam zdjęcie, czy w planach jest jest przebudowa?”
i „Makieta Wpisów po PR C”. Pierwszą makietę, z kolumnami monitora, właściciel odrzucił: „Makieta jest dla mnie zbyt szczegółowa, zawiera za
dużo informacji przez co potrafią umknąć te najważniejsze.  Popraw ją.” Prostszą przyjął: „Przyjmuję prostszą makietę „Wpisów”” (2026-12-29).
Ustalenia z tej makiety; przy różnicy z dalszym opisem etapu obowiązują one:

1. **Jeden wpis to jedna linia** (na telefonie dwie): data, dawka, masa i zmiana masy od Włączenia w kg i procentach, u dziecka BMI-SDS, na końcu
   początek komentarza. Nazwa leku stoi raz, w nagłówku; przy różnych lekach albo braku leku — w każdym wierszu. „pacjent” jest tylko przy masie
   od pacjenta, a znaku „gabinet” nie ma.
2. **Reszta po dotknięciu wiersza**, jeden wpis naraz: cały komentarz, zmiana od poprzedniego wpisu, wzrost i BMI, źródło pomiaru, rodzaj, u dziecka
   wiek i zmiana BMI w procentach. Kolumn „Wiek” i „Redukcja BMI” w wierszu nie ma.
3. **„Popraw”, „Usuń” i „Edytuj w DocPro →” są dopiero w rozwinięciu.** Gdy przycisku nie ma, stoi tam powód. Reguły z PR C się nie zmieniły.
4. **Zawsze widoczne** zostają: pasek i „dwie wersje” w wierszu, „ta wizyta”, „wizyta w koszu”, „brakuje innej wersji”, „możliwa powtórka”
   i ostrzeżenie o innym pomiarze wizyty, teraz z przyciskiem „Popraw”. Dlatego wpis z otwartej wizyty, możliwa powtórka i wpis właśnie zapisany
   są na liście także poza 5 najnowszymi, a ich zakończony cykl zaczyna rozwinięty (lekarz może go zwinąć). „Wizyta w koszu” i „wizyta usunięta”
   ukrytego wpisu stoją przy nagłówku zwiniętego cyklu albo przy „Pokaż wszystkie wpisy”. Tych różnic nie było na makiecie; razem z układem
   telefonu na komputerze przy samym tekście powiększonym dwukrotnie właściciel przyjął je osobno: „Przyjmuję różnice” (2026-12-29).
5. **Na start 5 najnowszych wpisów i zawsze Włączenie.** Zakończone cykle są zwinięte do jednej linii z wynikiem (osobliwość M10 rozstrzygnięta
   tak jak w monitorze); czasu leczenia i przerw we „Wpisach” nie ma, bo czas pokazuje „Analiza”.
6. **Nowa liczba: zmiana masy w kg** od Włączenia i od poprzedniego wpisu, z mas zaokrąglonych do 0,1 kg. Może różnić się o 0,1 kg od „Analizy”.
   Reguła, przypadki i zakres akceptacji: `docs/clinical/ALGORITHMS.md`, P-OTYLOSC-WPISY-WIDOK. Procenty, BMI, BMI-SDS i podział na cykle daje
   `VildaOtyloscWpisy.tabela` — bez zmian, 1:1 z monitorem.
7. **M3 i M5 w Karcie:** masa ma zawsze jedno miejsce po przecinku („100,0 kg”), tygodni nie pokazujemy, wzrost jest z dokładnością do 0,1 cm. To
   zapis w widoku; monitor i funkcja `tabela` zostają, jak były.

Widok działa w Karcie w Gabinecie, w Karcie w oknie i w klasycznej Karcie. Zapis, synchronizacja, model danych, „Przegląd”, „Analiza” i leczenie
hormonem wzrostu się nie zmieniły. Z nagłówka sekcji zniknęła liczba wpisów, bo stoi na zakładce „Wpisy (N)”.

**Zostaje na później:**

- podpowiedź leku z notatek — tylko na prośbę właściciela, osobny PR po etapie 6 (niżej);
- populacja pacjenta (zespół Downa) — poprawione 2026-12-30 w całej sekcji: „Wpisy”, „Przegląd”, „Analiza” i wykres biorą ją z rekordu pacjenta, którego
  Karta jest otwarta (P-OTYLOSC-SDS-POPULACJA w `docs/clinical/ALGORITHMS.md`; zaakceptowane klinicznie 2026-12-30: „Akceptuję, scal 1503”). Status, GH i siatki Karty: P-KARTA-POPULACJA tamże;
- ujednolicenie zmian masy z „Analizą” i „Postępami” (DO10) — osobna zmiana kliniczna;
- etap 7b: „Zalecenia” w Karcie i blok o przeciwwskazaniach i ostrożności (Z33).

Opis etapu sprzed makiety:

- Widok „Wpisy” dostaje układ tabeli w blokach cykli z kolumnami monitora: „Wiek”, „BMI-SDS”, „Redukcja masy”, „Redukcja
  BMI”, z nagłówkiem cyklu i przerwami między cyklami. Makieta rozstrzyga, czy zakończone cykle są zwinięte jak w
  monitorze („Pokaż punkty (N)”). Liczby 1:1 z monitorem, z testem różnicowym; wyjątkiem są poprawki M3 i M5 (sekcja
  „Osobliwości zamrożone w siatkach”) — zmiana kliniczna, którą test różnicowy wymienia jawnie. Redukcję liczą dziś co
  najmniej cztery miejsca (monitor; Karta — nagłówek cyklu i „Analiza”; „Postępy”; statystyki Bazy). Nie scalamy ich bez
  osobnej decyzji (DO10). Nowe kolumny staną obok nagłówka cyklu i „Analizy”, które liczą redukcję inaczej na brzegach
  (etap 3). Makieta i opis PR pokazują przypadek, w którym liczby się różnią; obie zostają, a ujednolicenie to osobna
  zmiana kliniczna (DO10, przyjęta 2026-12-16).
- Zmiana obejmuje wszystkie trzy prezentacje Karty, bo „Wpisy” to jeden węzeł (Karta w Gabinecie, Karta w oknie,
  klasyczna Karta) — makieta pokazuje każdą z nich i telefon. Monitor mieści 10 kolumn dzięki przewijaniu tabeli w
  bok. W Karcie na telefonie ekran nie może przewijać się w bok (`AGENTS.md` § 6) — układ wąski rozstrzyga makieta.
  Nowy układ zmienia wygląd sekcji „Wpisy leczenia” przyjęty 2026-11-19 (P-OTYLOSC-SKOK).
- Podpowiedź leku z notatek — według DO8. Dzisiejsze „Ustaw” po potwierdzeniu wpisuje lek wszystkim punktom bez leku,
  z pominięciem reguł cykli i dziennika. W Karcie taka zmiana idzie zwykłą drogą poprawki: nowe wersje wpisów, przez
  reguły cykli. Zmiana leku Włączenia to zdarzenie przebiegu, więc tylko w otwartej wizycie i dopiero po etapie 6.
  Osobny PR z sekcją EDM.

### Etap 7b — „Zalecenia” w Karcie

**Kolejność (właściciel, 2026-12-31: „ok, zgadzam się”):** 7b zaraz po etapie 6, przed resztą etapu 7, zaczynając od prostej makiety. W tym czasie biegną co
najmniej 2 tygodnie pracy w Karcie wymagane przed 8a.

Właściciel wybrał 2026-12-16 drogę wzorowaną na GH (DO8 a), więc etap wchodzi do planu. W GH obliczenie dawki i „Kopiuj
zalecenia” przeszły do Karty w etapie 3 planu GH (PR #1238, przyjęte 2026-12-09); decyzje E5 5–6 (krok 5a) dodały
kalkulator u pacjenta bez punktów i „Wydanie leku” tylko do odczytu w Karcie w oknie. Kalkulator bez pacjenta ma przejść
do „Narzędzi klinicznych” w kroku 5b (decyzje D2 i E5 11); krok 5b nie jest jeszcze wykonany.

- **Zakres:** przy Włączeniu i zmianie leku w Karcie w Gabinecie lekarz widzi uwagi kwalifikacyjne dla wybranego leku
  i tekst zaleceń dla pacjenta z przyciskiem „Kopiuj zalecenia” — te same, które dziś daje zakładka „Zalecenia” w
  DocPro. Etap niczego nie zapisuje: zapisem jest samo Włączenie z etapu 5. Przeniesienie obejmuje też to, co zakładka
  robi przy leku poza wskazaniem wiekowym: pytanie o potwierdzenie przed pokazaniem zaleceń (bez potwierdzenia zaleceń
  nie ma) oraz zdanie „Stosowanie poza wskazaniami rejestracyjnymi ChPL dla wieku pacjenta — decyzja lekarza.” na
  początku tekstu i kopii. To ostrzeżenie: jego pominięcie albo zmiana to zmiana kliniczna (`AGENTS.md` § 3). Makieta
  rozstrzyga, jak Karta zadaje to pytanie (zakładka używa okna przeglądarki) oraz czy „Informacje o dawkowaniu”
  (tabela dawek i postępowanie przy pominięciu dawki), „Informacje dodatkowe” i „Źródła” są w Karcie, czy zostają
  tylko w DocPro.
- **Dane wejściowe:** wiek, masa i wzrost z otwartej wizyty — te same, które bierze okno wpisu (DO5). Zakładka w DocPro
  czyta je z pól formularza DocPro. Test pokazuje, że te same dane dają ten sam tekst. Wspólna funkcja zamienia na null
  każdy wiek, który nie jest liczbą skończoną (undefined, NaN, pusty tekst), zanim przekaże go do uwag kwalifikacyjnych,
  tekstu zaleceń i podziału listy leków. Zakładka DocPro dostaje dziś tylko null albo liczbę; przy undefined lub NaN
  uwagi kwalifikacyjne mówią „Dorośli…”, tekst zaleceń jest dla dzieci i młodzieży (poza zdaniem Z10 Mysimby — zdanie
  dorosłych, PR #1321), a podział leków daje pustą listę i nie pyta o stosowanie poza ChPL (przegląd PR #1321). Test:
  ageYears undefined i NaN dają ten sam wynik co null.
- **Skąd kod:** z czytelnego źródła `obesity_therapy.js` (krok 2b etapu 3, DO9). Warunek spełniony
  2026-12-23. Sam czytelny plik nie wystarczy: ładuje go dziś tylko `docpro.html`, nie wystawia żadnej funkcji, a wiek, masę i
  wzrost czyta z pól formularza DocPro. Etap wydziela więc funkcje uwag kwalifikacyjnych i tekstu zaleceń do jednego
  czytelnego pliku, z którego korzystają i Karta, i zakładka w DocPro (plik wybrany tak jak plik danych z kroku 2a
  etapu 3, bez nowego żądania instalacji). Drugiej kopii progów nie ma, a test woła tę samą funkcję, której używa
  aplikacja (`AGENTS.md` § 3 pkt 5).
- **Klasyfikacja:** funkcjonalna — przeniesienie 1:1. Test różnicowy wobec zamrożonej siatki „Zaleceń” z etapu 3 (wiek
  × masa × BMI × 4 preparaty; także brak wieku oraz lek poza wskazaniem wiekowym — z potwierdzeniem i bez). Zakładka
  bierze wiek tylko z pola „Wiek (lata)”, bez miesięcy — Karta podaje ten sam wiek w pełnych latach. Progi, teksty i
  katalog leków zostają bez zmian; każda różnica wyniku to zmiana kliniczna z osobną akceptacją (`AGENTS.md` § 3).
  Wyjątek do makiety: dwa teksty odsyłające do układu DocPro („Uzupełnij wiek w sekcji „Dane użytkownika”…” i
  „…Kwalifikację wg ChPL znajdziesz w ramce powyżej.”) dostają w Karcie brzmienie z makiety; test różnicowy wymienia
  je jawnie jako jedyne dopuszczone różnice.
- **Makieta przed kodem** (komputer i telefon): gdzie stoją uwagi i tekst zaleceń — w oknie Włączenia czy w sekcji
  otyłości po zapisie — i co widzi lekarz u pacjenta z trwającym leczeniem. Makieta rozstrzyga też dobór leku: czy
  lista leków w oknie Włączenia ma podział wg wieku („Zgodne z ChPL” / „Poza ChPL dla tego wieku”; załącznik A, nr
  4–5) — te same warunki co w „Zaleceniach”, z testem różnicowym — czy lista z takim podziałem zostaje tylko w
  zakładce DocPro. Pytanie o potwierdzenie przy leku poza wskazaniem wiekowym i zdanie ostrzegawcze Karta ma
  niezależnie od tego wyboru („Zakres”); pytanie pada raz, jak w zakładce. Od makiety zależy, czy pada już przy
  wyborze leku w oknie Włączenia, czy dopiero przed pokazaniem zaleceń.
- **Zakładka „Zalecenia” w DocPro** zostaje jako narzędzie do liczenia i kopiowania, bez zapisu dla pacjenta. Do
  „Narzędzi klinicznych” przechodzi razem z kalkulatorem GH z kroku 5b albo po nim; termin — osobną decyzją (DO8 c,
  przyjęta 2026-12-16).
- **Wariant (b) DO8** („Zalecenia” tylko w DocPro) właściciel odrzucił 2026-12-16. Strażnika powłoki, który w „Tylko
  odczyt” wyłącza w „Zaleceniach” listy leków, etap 8a poprawia niezależnie od tego.

### Etap 8a — otyłość w DocPro tylko do odczytu

Najwcześniej po 2 tygodniach realnej pracy ze zdarzeniami przebiegu w Karcie i na słowo właściciela.

Warunek wejścia (odpowiednik „Warunku przed etapem 5” w planie GH): każde działanie zmieniające zapis z tabeli „Czego
brakuje w Karcie” jest w Karcie albo ma zapisaną decyzję o rezygnacji; widoki (kolumny tabeli) muszą być w Karcie
przed 8b. Sprawdzono też, że Karta w Gabinecie jest dostępna na każdym urządzeniu i w każdym trybie pracy, w którym
dziś używa się monitora — w klasycznej Karcie i w Karcie w oknie zdarzenia przebiegu się nie wpisze (DO6).

Makieta przed kodem (komputer i telefon): belka, nieaktywne przyciski z powodem, informacja w Karcie w oknie i w
klasycznej Karcie, nowe brzmienie tekstów z listy niżej (w GH: decyzje E5 1–16).

- **Monitor:** dodawanie, edycja, usuwanie, naprawy z banera, „Uzupełnij z formularza” i „Ustaw” leku są nieaktywne;
  powód podaje stale widoczna belka z przyciskiem „Otwórz Kartę pacjenta” (sposób pokazania powodu przy samym
  przycisku — według DO15). Przycisk woła nową funkcję Karty, która otwiera ją od razu na sekcji otyłości (odpowiednik
  `showGhPoints`) — funkcja jest w zakresie tego etapu. Także w samodzielnie otwartym `docpro.html` i bez wczytanego
  pacjenta (jak decyzja D2 w GH: punkty leczenia tylko w Karcie — DO11). Tabela, „Zalecenia” i kopiowanie działają.
- **Zamknięta droga z U6** (treść R-13): „Ustaw” leku. Zmianę rodzaju z banera, `obesityTherapyMonitorSetPoints`
  i zmianę wpisaną, gdy dziennik nie jest wczytany, poprawia już etap 1 (M7, 2026-12-16; punkt 6, 2026-12-22).
- **Technika** (sprawdzona prototypem w przeglądarce: 44 dodane linie oraz belka i style w `docpro.html`):
  przechwycenie kliknięć i owinięcie funkcji `window.obesity…` w czytelnej części pliku monitora. Nie wolno blokować
  `obesityTherapyMonitorSetPoints` (wczytanie pacjenta), `refreshObesityMonitor` ani odczytu dziennika. Teksty
  budowane w zminifikowanych liniach ukrywa się klasą. „Ustaw” i listę leków monitora tworzy `obesity_therapy.js`,
  który zostaje. Jeżeli szczelna blokada wymagałaby większej zmiany w zminifikowanych liniach, najpierw powstaje
  czytelne źródło tego fragmentu (`AGENTS.md` § 2).
- **Strażnik powłoki** w „Tylko odczyt” wyłącza dziś także listy „Substancja czynna” i „Preparat” w „Zaleceniach”.
  Etap to poprawia, niezależnie od DO8: odczyt i kopiowanie nie wymagają wizyty (instrukcja EDM § 2 pkt 3). Test:
  listy leków w „Zaleceniach” działają w „Tylko odczyt”.
- **Karta:** „Edytuj w DocPro →”, „Dodaj ponownie w DocPro →” i „Włączenie w DocPro →” są ukryte przełącznikiem —
  zastępują je działania z etapów 5–6; ich kod znika w 8b. W klasycznej Karcie i w Karcie w oknie w ich miejscu jest
  informacja, że wpis robi się w Karcie w Gabinecie (DO6).
- **Teksty odsyłające do monitora DocPro** dostają nowe brzmienie: ocena i „Analiza”, karta „wg notatek”
  (`vilda_auth_ui.js`), sekcja „Wpisy” i jej ostrzeżenia (`vilda_cykle_leczenia.js`), ostrzeżenie w „Postępach”
  (`vilda_postepy_doroslego.js`), „Historia”, opis list pacjentów. Nowe teksty mają być prawdziwe w obu położeniach
  przełącznika; tekst, którego przełącznik nie cofa (`vilda_auth_ui.js`), zmienia się dopiero w 8b. Między 8a i 8b
  ocena, „Analiza” i karta „wg notatek” nadal odsyłają więc do monitora DocPro, który jest już tylko do odczytu; belka
  w monitorze kieruje z powrotem do Karty. Makieta 8a pokazuje ten stan.
- **Decyzje z 2026-11-19 o skoku do DocPro** (P-OTYLOSC-SKOK) ten etap uchyla — potwierdzone 2026-12-16 (DO11 c).
- **Testy:** 14 plików przeglądarkowych i 1 jednostkowy sterują monitorem i potrzebują trybu edycji przełącznikiem
  testowym (wzór: `tests/support/gh-docpro-tryb.mjs`), do czasu przeniesienia na Kartę. Wyszukiwanie po selektorach
  monitora daje 17 plików; czy trzy dodatkowe potrzebują trybu edycji, pokaże uruchomienie pod przełącznikiem. Każda
  zmiana `docpro.html` uruchamia w PR siatkę kalkulatora GH.
- **Droga cofnięcia:** jeden mały PR zmieniający przełącznik. Przełącznik obejmuje obie strony: blokadę w DocPro i
  trzy przyciski „… w DocPro →” w Karcie. Plik monitora ładuje tylko `docpro.html`, więc przełącznik mieszka w
  `vilda_cykle_leczenia.js` (ładują go obie strony), a monitor go czyta. Odbiornik skoku z Karty i testy skoku zostają
  do 8b, bo są częścią tej drogi.

### Etap 8b — wyłączenie monitora w DocPro

Najwcześniej po 2 tygodniach pracy w gabinecie bez zgłoszeń braków i tylko na słowo właściciela (jak E5 14 w GH). Nie
wcześniej niż po etapie 7: do tego czasu monitor jest jedynym miejscem z kolumnami „Wiek”, „BMI-SDS”, „Redukcja masy” i
„Redukcja BMI”, a testy różnicowe tabeli wobec monitora muszą być zakończone. W miejscu zakładki monitora lekarz widzi
po 8b kartę-wskazówkę z „Otwórz Kartę pacjenta”, jak w GH po kroku 5b (decyzja E5 12; krok 5b nie jest jeszcze wykonany)
— DO11 (d), przyjęta 2026-12-16; szczegóły w makiecie. 8a da się cofnąć jednym małym PR, 8b nie.

- **Znika:** `obesity_therapy_monitor.js`; znaczniki monitora i trzy przyciski z `onclick` w `docpro.html`; dwa
  wywołania `obesityTherapyMonitorSetPoints` w `vilda_data_import_export.js`; 7 pozycji otyłości na liście blokad
  strażnika; skok z Karty (cały odbiornik `vilda:gh-jump`, czyli plik `vilda_skok_docpro.js`, bo gałęzi punktu GH nic już
  nie wywołuje — sekcja „Zależności”; `obesityTherapyMonitorSkok`, kod trzech przycisków „… w
  DocPro →” i przełącznik z 8a); wpis monitora w `tests/fixtures/style-elementow.json`; nieładowany
  `obesity_migration_assist.js` razem z jego wpisami w `eslint-suppressions.json` i
  `tests/fixtures/style-elementow.json`. Znikają też zapamiętany stan zakładki monitora (`docpro_state_persist.js`) i
  licznik zakładki (`obesityTabMonCount`). Znika też plakietka liczby punktów na przycisku „Leczenie otyłości”
  (`vilda_module_monitor_badges.js`), bo w DocPro nie będzie już listy punktów (DO11 d, 2026-12-16).
- **Kod „Ustaw” i listy leków monitora** siedzi w `obesity_therapy.js`, który zostaje. Plik jest czytelny od
  2026-12-23 (krok 2b etapu 3), więc ten kod można usunąć.
- **Pamięć offline.** Monitor ma w tablicach pamięci offline 35 wpisów (2 adresy bez wersji i `?v=1…33`). Żądanie
  instalacji zwalnia się tylko po usunięciu wszystkich, a historyczne adresy są chronione (`AGENTS.md` § 6). Adresy
  zostają (DO11 e, przyjęta 2026-12-16). Ich usunięcie wymagałoby udokumentowanej migracji i decyzji właściciela.
  `obesity_migration_assist.js` nie ma tam wpisów.
- **Testy:** 10 plików jednostkowych czyta albo wykonuje plik monitora (załącznik B). Testy logiki są już przeniesione
  na Kartę; te, które sprawdzały wyłącznie monitor, są wycofane z opisem. Dochodzi test: zapis otwartej wizyty z
  DocPro po wpisie zrobionym w Karcie nie cofa lustra. Po usunięciu monitora nic w DocPro nie wstawia już projekcji do
  listy formularza (`Dzw`); jeżeli zapis lustro cofa, Karta pokazuje żółtą linię. Nie sprawdzono uruchomieniem, która
  lista dziś wygrywa.
- **Teksty w `vilda_auth_ui.js`** odsyłające do monitora DocPro (ocena i „Analiza”, karta „wg notatek”) dostają tu
  nowe brzmienie z makiety 8a — przełącznik z 8a ich nie obejmował. Zmiana tego pliku wymaga odtworzenia warstwy
  dowodowej (`node tools/clinical-audit-auth-delta.mjs --write`, `AGENTS.md` § 6) i poprawienia testów, które czytają
  jego tekst (załącznik B).
- **„Zalecenia”** zostają w DocPro jako narzędzie do liczenia i kopiowania, bez zapisu dla pacjenta. Do „Narzędzi
  klinicznych” przechodzą razem z kalkulatorem GH albo po nim; termin — osobną decyzją (DO8 c).

### Etap 9 — kierunek: listy pacjentów liczone z dziennika

To nie jest część przeniesienia, tylko zapisany kierunek, który kończy wyjątek od zasady 3 planu GH. Sejf liczy listy
pacjentów i oś czasu z dziennika; lustro znika, a z nim usterki U3 i U4 oraz żółta linia. Warunek: wcześniej trzeba
rozstrzygnąć, skąd biorą dane pozostali czytelnicy listy w wizycie (sekcja „Dane: dwa magazyny”: porównanie wizyt,
trajektoria na stronach wzrostu, Start, „Historia wersji”, kompletność karty i licznik w Bazie) — bez lustra lista w
wizycie przestaje nadążać za dziennikiem.

Wymaga zmiany decyzji z 2026-11-19 („bez zmiany sejfu”) i przeliczenia bazy fragmentu natywnego sejfu (`AGENTS.md` § 2).
Właściciel odrzucił tę drogę 2026-11-19 ze względu na zmianę obrazu sejfu i kolejkę E3-PR0, wstrzymaną decyzją z
2026-11-26 (`docs/SYNC_PRZYROSTOWA_PLAN.md`). Sam plik sejfu jest od tamtej pory zmieniany dalej — ponad 20 commitów do
2026-12-15. Czy i kiedy wrócić do tej drogi, właściciel rozstrzygnie osobną decyzją po 8b, bez terminu (DO1 c, przyjęta
2026-12-15). Po odpowiedzi właściciela z 2026-12-16, że listy muszą być aktualne od razu, termin wrócił do decyzji jako
DO16; tego samego dnia właściciel przyjął propozycję: bez zmiany terminu. Jeżeli żółta linia będzie się pojawiać w
praktyce, właściciel wraca do etapu 9 wcześniej.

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
zmian — sprawdzono na czterech dzisiejszych plikach. Od 2026-12-23 jest w repozytorium jako
`tools/rownowaznosc-js.mjs`, z własnym testem; esbuild nie jest zależnością repozytorium (zgodność bajt w bajt
potwierdzono czterema wersjami esbuild uruchomionymi z katalogu roboczego).

**2026-12-23 — krok 2b, część pierwsza:** `obesity_therapy.js` jest czytelnym źródłem, równoważnym artefaktowi
`0f7b47ccf` (z tekstami Z20–Z27). Pochodzenie, dowód i tabela nazw: `docs/ZRODLA_ARTEFAKTOW.md`. Tabela wyżej opisuje stan sprzed tej zmiany.
Dowód dotyczy wersji 16. Potem treść pliku zmieniły PR #1423 (zgoda na lek poza ChPL) i część druga (tabela leków z pliku danych).

Możliwe drogi:

| Droga | Co daje | Czego wymaga |
|---|---|---|
| W1 — folder właściciela z lipca 2026 | prawdziwe nazwy i komentarze: dla `obesity_therapy.js` ok. 93% kodu, dla monitora ok. 20%, dla kryteriów ok. 35% (szacunki) | właściciel sprawdza, czy obok źródeł GH z 2026-07-07 są pliki otyłości (DO9 a) |
| W2 — odtworzenie z historii z dowodem maszynowym | czytelne źródło stanu bieżącego | decyzje jak D5 planu GH; nazwy i komentarze nadawane ręcznie; przegląd właściciela przy regułach |
| W3 — bez odtwarzania | zmiany tylko w czytelnych częściach plików i w czytelnych modułach wspólnych | nie znosi zakazu większych zmian w zminifikowanych liniach |

Propozycja wykonawcy — inaczej niż w GH (DO9 b–d przyjęte 2026-12-16; DO9 a — W2 — 2026-12-23):

- **`obesity_therapy.js`: W2** (W1 odpadło 2026-12-23: przysłany przez właściciela plik z lipca okazał się
  zminifikowaną wersją, którą historia już ma, a właściciel wybrał odtworzenie z historii). Plik zostaje na stałe jako „Zalecenia” i ma
  czytelnego przodka. Z tego źródła bierze też kod etap 7b („Zalecenia” w Karcie).
- **Monitor: W3 — nie odtwarzać.** Monitor ma zniknąć, nie ma przodka i jest ok. 14 razy większy niż
  `gh_therapy_segments.js` w chwili, gdy w GH przepisano go ręcznie (68,5 KB wobec 4,9 KB). Zamiast tego: testy
  zamrażające jego zachowanie (etap 3), nowy czytelny kod w Karcie z testami różnicowymi (etapy 3–7), przełącznik
  „tylko do odczytu” w czytelnym kodzie (8a: stała we wspólnym module, blokada w czytelnej części monitora), usunięcie
  (8b). W GH blok kalkulatora też napisano od nowa z testem różnicowym (etap 3), ale reguły przenoszono tam z
  czytelnego źródła odtworzonego w etapie 2. Tu czytelnego źródła monitora nie będzie: reguły wiersza tabeli,
  sprawdzania pól i przydziału do cyklu czyta się ze zminifikowanych linii. Przed wzorem z domysłu (`AGENTS.md` § 2)
  chronią wtedy tylko siatki z etapu 3. Warunek: zanim powstanie kod w Karcie, siatka wykrywa celowo wprowadzoną
  zmianę w każdym wzorze i progu monitora (próba jak w GH: 12 z 12), a jej zamrożone wyniki zostają wzorcem także po
  8b. Bliższy wzór z GH to `gh_therapy_segments.js`: plik bez przodka, przepisany z testem względem dosłownej kopii.
- **`obesity_response_criteria.js`:** poza krytyczną ścieżką — plik zostaje i przeniesienie go nie zmienia. Wyjęcie
  tablicy `CRITERIA` do pliku danych (reguła „normy jako dane”) to osobna, mała praca z testem „te same wyniki”.

## Obliczenia i reguły istniejące tylko w zminifikowanym kodzie

Stan sprzed 2026-12-23. Trzy pierwsze grupy z listy niżej (katalog leków, uwagi kwalifikacyjne, teksty zaleceń) są w
`obesity_therapy.js`, który od tego dnia jest czytelny (krok 2b etapu 3). Nazwy, wiek, częstość i tabele dawek są od
części drugiej tego kroku w `vilda_otylosc_leki_dane.js`; pominięta dawka, źródła, uwagi i teksty — w
`obesity_therapy.js`. Reguły monitora nr 13–15, 17–22, 25–29 i 32 z załącznika A mają od 2026-12-24 czytelne odpowiedniki
w `vilda_otylosc_wpisy.js` (krok 3; od etapu 7 używa go widok „Wpisy”), ale monitor liczy je nadal własnym kodem. Kolejność wpisów (nr 23) i podział na
cykle (nr 24) moduł bierze z czytelnego `vilda_cykle_leczenia.js`. Nr 33–36 są zrobione częściowo: „– wybierz –” jako brak
leku (`nazwa`, `listaWpisow`) i lek zapisanego wpisu przy poprawce bez wyboru (`odczytajPola`); lek z ostatniego punktu
(`Eo`), ustawianie listy leków (`Eg`, `Lk…`) i `AssignDrug` nie mają czytelnej wersji. Nie mają jej też nr 16, 30, 31, 37
i 38.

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
- Przeliczenie różnicy wieku na tygodnie leczenia ma dwie wartości w czterech miejscach: 4,345 (ocena i Karta) oraz
  30,4375 / 7 ≈ 4,348 („Postępy”; w statystykach Bazy zapisane jako 365,25 / 12 / 7). — DO10.
- Tekst zaleceń dla pacjenta miał dwa własne zdania o terminie oceny (Mysimba: po około 16 tygodniach; Mounjaro: po 6
  miesiącach), które nie pochodziły z pliku kryteriów. Kryteria dla Mounjaro mówią, że ChPL nie podaje terminu oceny. —
  DO10. Rozwiązane w PR #1321: Z2 (zdanie Mounjaro usunięte), Z10 (zdanie Mysimby z modułu kryteriów, `zdaniePacjenta`).
- Czas zwiększania dawki zapisany jest w trzech miejscach: w tablicy kryteriów, w tabelach dawek i w tekstach zaleceń.
- Wzór BMI ma 5 kopii obok silnika `VildaBmi` (4 w plikach otyłości i jedna w `vilda_auth_ui.js`); kolejność punktów
  liczą trzy miejsca (monitor, `uporzadkuj`, `vilda_auth_ui.js`).
- Rzeczywistej daty osiągnięcia dawki podtrzymującej nikt nie przekazuje do oceny. W grupach, których okno liczy się
  od dawki podtrzymującej (Wegovy 12–17 lat, Saxenda), okno liczy się więc od czasu nominalnego; w Mysimbie — od
  początku leczenia (otwarte od P-KOTWICA). Przeniesienie Włączenia do Karty tego nie zmienia; zmiana byłaby
  kliniczna. *(Rozwiązane w Z32, P-OTYLOSC-OCENA-DAWKA: datę podają wpisy leczenia; PR #1435.)*
- Tabele dawek Mysimby i Mounjaro oraz reguły pominiętej dawki nie miały własnego wpisu ze źródłem w `ALGORITHMS.md`
  (jest od 2026-12-23: P-OTYLOSC-LEKI-DANE);
  daty ChPL Mysimby i Mounjaro były tam oznaczone „do uzupełnienia” — sposób zapisu wersji przyjęto 2026-12-16 (DO10);
  daty ChPL z EMA wpisano w PR #1321 (wpis P-CHPL i wpis „Zalecenia” w `ALGORITHMS.md`); wersji plików przekazanych do
  P-CHPL nie ustalono.
- Wiersz rejestru `OBESITY-RX` na początku `ALGORITHMS.md` był nieaktualny („kontrola składni…”), choć istnieją testy
  kryteriów, kotwicy, cykli i dziennika — poprawiony w PR #1321.

## Dokumentacja medyczna (EDM)

Instrukcja EDM i lista rozbieżności nie wspominały dotąd o otyłości. Razem z tym planem dopisano pięć wpisów ze
statusem „do decyzji” i jedno pytanie prawne:

- **R-11** — wpisy dziennika leczenia otyłości powstają poza wizytą (Karta: „+ Kontynuacja”, „Popraw”, „Usuń”,
  „Cofnij”, „Przywróć”, „Wybierz wersję”).
- **R-12** — usunięcie wpisu dziennika nie wymaga przyczyny i można je cofnąć; poprawka nie pyta o przyczynę.
- **R-13** — monitor otyłości w DocPro zapisuje do dziennika poza zapisem wizyty, w samodzielnym `docpro.html` bez
  wizyty; usuwa punkt bez przyczyny; trzy drogi zmieniają listę bez wpisu w dzienniku, a gdy dziennik nie jest wczytany,
  zmiana zostaje tylko w formularzu (U6). Od 2026-12-22 zostaje jedna droga: „Ustaw”.
- **R-14** — „Edytuj wizytę” zapisuje poprawkę w tym samym zapisie wizyty, bez treści sprzed poprawki. Dotyczy całej
  aplikacji, nie tylko otyłości (także list punktów GH); znalezione i zmierzone przy tym planie, bo na tym opiera się
  wybór M1. Do wyjaśnienia z właścicielem poza tym planem.
- **R-15** — notatkę wersji wpisu można usunąć poza dziennikiem (starsza wersja aplikacji pokazuje ją jak zwykłą
  notatkę), a wpis zmienia się wtedy bez śladu w Karcie (U5). Etap 1 naprawia to, gdy brakującą wersję zna zapis wizyty
  (DO14).
- **Pytanie prawne** (instrukcja EDM § 5): czy zapis masy przysłanej przez pacjenta i decyzja o kontynuacji leczenia
  bez wizyty wymagają wpisu jako porada z własną datą; to samo pytanie dla zmiany dawki przy masie od pacjenta (DO2 b)
  i dla Zakończenia zgłoszonego zdalnie, gdyby miało być wpisem poza wizytą (DO2 c). Plan tego nie rozstrzyga.
  Odpowiedź „nie” zostawia wyjątek R-11. Odpowiedź „tak” nie wymusza zmiany magazynu (M1 przyjmuje też wpisy robione w
  wizycie — etap 4), ale zmienia DO2 i decyzję nr 2: pomiar od pacjenta trzeba by wpisywać w rozpoczętej
  wizycie-poradzie. Wraca wtedy wariant odłożony w „Odrzuconych wariantach” pkt 2, a M1 traci jedną z przewag nad M2 —
  właściciel może wtedy wrócić do DO1.

Jak dziennik ma się do zasad z § 2 instrukcji oraz do dwóch reguł spoza § 2 (opis, bez rozstrzygania):

| Zasada | Dziennik dziś |
|---|---|
| Zmiany tylko w wizycie (§ 2 pkt 1) | brak bramki wizyty w każdej prezentacji Karty — świadoma decyzja z 2026-11-17/18, starsza niż zasada |
| Unieważnienie zamiast usunięcia (pkt 2) | usunięcie to wersja „wycofana”, wpis zostaje na liście „Usunięte wpisy”; bez przyczyny, z cofnięciem |
| Odczyt i kopiowanie bez wizyty (pkt 3) | dotyczy „Zaleceń”: mają być dostępne bez wizyty, także po 8a i 8b. Dziś w powłoce, przy wczytanym pacjencie, strażnik w „Tylko odczyt” wyłącza w nich listy „Substancja czynna” i „Preparat” — poprawia to etap 8a |
| Przyczyna poprawki (pkt 4; R-03, odłożone) | poprawka wpisu nie pyta o przyczynę; plan tego nie zmienia |
| Czas systemowy, osobna data zdarzenia (pkt 5) | chwila zapisu systemowa (zegar urządzenia), osobna data pomiaru. Wyjątek: wersje przeniesione z dawnych punktów mają tylko chwilę przeniesienia; chwila zapisu pierwotnego punktu nie jest znana |
| Ślad zmiany (pkt 6) | w kodzie dziennika: poprawka i usunięcie to nowa notatka zapisana raz, poprzednie wersje zostają. Notatka wersji może jednak zniknąć poza dziennikiem (U5, R-15) |
| Bez trwałego usuwania (pkt 7) | dziennik nie dodaje własnej drogi trwałego usuwania; lustro zmienia się z każdym zapisem wizyty, a starsze wersje wizyty może usunąć retencja (R-04) |
| „Edytuj wizytę” jako nowa wersja zapisu (pkt 10) | nie dotyczy dziennika; poprawka wizyty zapisuje w tym samym zapisie, bez treści sprzed poprawki (R-14) — tak zmienia się też lustro |
| Zapis z innych podstron (pkt 12) | pkt 12 dotyczy polecenia „Zapisz zmiany”: lustro z DocPro jedzie z tym zapisem. Zapis monitora do dziennika jest odrębnym zapisem poza wizytą — to sprawa pkt 1 (R-13) |
| Oznaczenie osoby (instrukcja § 3; R-06) | tylko rodzaj urządzenia |
| Źródło danych od pacjenta (`EDM_ZRODLA.md` § 7 pkt 15) | źródło „pacjent” albo „gabinet”; bez pola informanta i sposobu przekazania |

Plan nie poprawia tych różnic „przy okazji” (instrukcja § 4 pkt 4). Etapy 1, 4–6, 7 (podpowiedź leku), 8a i 8b
zmieniają jednak zapis, poprawianie albo usuwanie: DO2 i DO4 są zarazem decyzją o R-11, DO3 — o R-12, DO11 (etap 8a) —
o R-13, a etap 1 z DO14 — o R-15. R-14 jest poza tym planem, z wyjątkiem zmian, które w liście otyłości w zapisie
wizyty robi kopia (DO1 d, 2026-12-15; instrukcja EDM § 2 pkt 28). Każdy PR tych etapów ma w opisie sekcję
„Dokumentacja medyczna (EDM)” (instrukcja § 4 pkt 2).

Po tym planie (M1; DO2–DO4 i DO16 przyjęte 2026-12-16, pytanie prawne DO2 d otwarte): zdarzenia przebiegu oraz ich
poprawki i unieważnienia powstają tylko w otwartej wizycie (pkt 1). Poza wizytą zostaje Kontynuacja ze źródłem „Pacjent”
z jej „Popraw”, „Usuń”, „Cofnij” i „Przywróć” — zapisany wyjątek (R-11) — oraz „Wybierz wersję”, także gdy przywraca
unieważniony wpis (DO2 f). Unieważnienie zdarzenia przebiegu ma przyczynę (pkt 2, R-12). Wizytę po zdarzeniu przebiegu,
a także po poprawce zmieniającej przebieg, usunięciu zdarzenia przebiegu, cofnięciu tego usunięcia i unieważnieniu
(DO16), zapisuje od razu dotychczasowy moduł wizyty, tylko dla jawnie otwartej wizyty (pkt 12). Tą samą drogą nowa,
jeszcze niezapisana wizyta zapisuje się w całości przed swoim pierwszym wpisem z oznaczeniem wizyty — także przed zwykłą
Kontynuacją z pomiarem wizyty (DO4 f). Lustro zmienia listę w zapisanej wizycie bez zachowania poprzedniej listy; śladem
zmiany jest dziennik (pkt 6, R-14) — potwierdzone 2026-12-15 (DO1 d; instrukcja EDM § 2 pkt 28).

## Testy i ograniczenia

- Klasyfikacja wstępna (na poziomie pliku) obejmuje 66 plików przeglądarkowych i 76 jednostkowych — załącznik B. To
  szersze kryterium niż 48 i 45 plików z tabeli „Stan dzisiejszy”: dochodzą pliki dobrane ręcznie, bo dotyczą otyłości
  inną drogą. Lista nie jest zamknięta. Testy przenosi się na Kartę, nie kasuje.
- **Testy zapisu do dziennika zostają ważne:** 27 plików (9 jednostkowych i 18 przeglądarkowych) w M1 nie wymaga
  przepisania.
- **Testy czytające dosłowny tekst zminifikowanego kodu są najkruchsze:** 5 plików jednostkowych wycina funkcje
  monitora po krótkich nazwach, 6 czyta tekst `obesity_therapy.js`, co najmniej 13 czyta `vilda_auth_ui.js`. Dla etapu
  3 są gotową wyrocznią testów różnicowych; z monitorem odchodzą, a wzorcem po 8b zostają zamrożone wyniki siatek z
  etapu 3. Plik monitora czyta albo wykonuje łącznie 10 plików jednostkowych.
- **CI.** Testy jednostkowe idą w każdym PR w całości. Testów przeglądarkowych otyłości PR prawie nie uruchamia: lista
  podstawowa (19 plików) nie zawiera żadnego, a w WebKit stale idzie jeden scenariusz monitora (`home-docpro-readonly`).
  Każdy PR tego planu przechodzi przed scaleniem pełną regresję (`pelny_e2e`); reguła zależna z etapu 0 to zmniejsza,
  nie zastępuje. Wyjątek z 2026-12-16: dla PR #1295 pełnego przebiegu teraz się nie uruchamia, bo nocna regresja na
  `audyt` jest czerwona z innych powodów; wraca się do niego po jej naprawie. Każda zmiana `docpro.html` uruchamia w PR
  siatkę kalkulatora GH.
- **Budżet instalacji PWA:** 600 z 600 żądań i 37,79 MB z 40 MB. Nowy plik JS wchodzi do paczki interfejsu wizyt (D10
  planu GH) i ładuje się na żądanie (zasada 7 planu GH). Dopisanie kodu do istniejącego pliku to droga, której D10 nie
  wybrała; w GH użyto jej dla danych — przyjęte 2026-12-16 (DO10). Usunięcie monitora zwalnia żądanie dopiero po
  usunięciu wszystkich 35 wpisów pamięci offline (etap 8b).
- **Limity importu karty:** 512 notatek (liczone są wszystkie notatki pacjenta, także po scaleniu z istniejącą kartą),
  256 punktów na listę, 256 zapisów wizyt, 8 MiB na kartę. Każda wersja wpisu, poprawka i unieważnienie to notatka.
- Teksty „… w DocPro →” występują w `vilda_cykle_leczenia.js` 6 razy (3 etykiety przycisków, komunikat, podpowiedź,
  komentarz); w `vilda_auth_ui.js`, monitorze i `vilda_auth_ui.css` — tylko w komentarzach. Sprawdza je 11 plików
  testów.
- Każda zmiana `vilda_auth_ui.js` wymaga odtworzenia warstwy dowodowej (`tools/clinical-audit-auth-delta.mjs
  --write`); dwa wzorce testów odtwarzają dosłowne zamiany w panelu otyłości. Plan stara się tego pliku nie zmieniać
  poza tekstami w 8b.
- Każdy PR z kodem spełnia `AGENTS.md` § 1 i § 6–8 (m.in. `NIE SCALAĆ` do akceptacji, `npm run podbij-wersje` jako
  ostatni krok, scenariusz offline, telefon bez przewijania w bok). Swoiste dla tego planu: nowy plik Karty wymaga
  ręcznego `?v=` i wpisu precache, a po podbiciu wersji — `node tools/build-visit-ui-precache.mjs --write`.
- Liczba stylów wpisanych w kod nie może rosnąć; baseline ESLint nie może być rozszerzany.
- Plik testu o nazwie `karta-pacjenta-*` musi mieć wpis w `ALGORITHMS.md`. Propozycja nazw nowych testów:
  `home-gabinet-otylosc-*` (przeglądarkowe, jak `home-gabinet-gh-*`) i `otylosc-karta-*` (jednostkowe; w GH
  odpowiadają im `gh-punkty-karta-*`).

## Osobliwości zamrożone w siatkach

Siatki z kroku 1 etapu 3 (PR #1295) zamrażają dzisiejszy wynik aplikacji, także tam, gdzie wygląda on na błąd. Pełny
opis z przykładami przypadków jest w opisie PR #1295. Właściciel 2026-12-16 przyjął według rekomendacji klasyfikację
Z1–Z9 i M1–M15; Z10–Z19 znaleziono po tej decyzji, a właściciel przyjął je tego samego dnia, w drugiej rundzie, według
propozycji, a Z20–Z27 (znalezione w przeglądzie PR #1321) — w trzeciej rundzie, także według propozycji. Każda poprawka
to zmiana kliniczna (`AGENTS.md` § 3): osobny PR z tabelą przypadków „wejście → wynik”, a wzorzec siatki zmienia się w
tym samym PR. Poprawki tekstów w `obesity_therapy.js` (Z1–Z3, Z5, Z10–Z16, Z18 i Z19; Z20–Z27 — osobny mały PR,
PR #1343) i w `obesity_response_criteria.js` (Z17) to małe zmiany przed krokiem 2b etapu 3. Z10–Z19 idą w tym samym
małym PR co Z1 albo kolejnym małym PR zaraz po nim, na przykład gdy tabela przypadków byłaby za duża na jeden przegląd.
Dokładne brzmienia Z1–Z3, Z5 i Z10–Z19, w tym zakres Z1, Z11 i Z12 od 18 lat i przy nieznanym wieku, oraz zdanie Z10 dla
Mysimby poniżej 18 lat właściciel zaakceptował klinicznie 2026-12-16 w PR #1321, na tabeli przypadków. Z20–Z27 przyjął
tego dnia co do treści; teksty wprowadzono 2026-12-17 w PR #1343, a dokładne brzmienia właściciel zaakceptował
klinicznie 2026-12-17 w tym PR, na tabeli przypadków (Z26 z dopiskiem „, od 10 lat” i „(ChPL, pkt 4.2)”). Czytelne
źródło z kroku 2b odtwarza się już z poprawionej wersji.

Sprawdzenie z ChPL (2026-12-16, na prośbę właściciela przy Z2). Zdania „Zaleceń dla pacjenta” i „Informacji dodatkowych”
porównano z ChPL pobranymi z EMA: Mounjaro, Mysimba i Wegovy po polsku i po angielsku, Saxenda tylko po angielsku
(polskiej ChPL Saxendy nie było wśród pobranych plików). Wynik sprawdziła niezależna próba obalenia. Z2 się
potwierdziło. Znalazły się też inne zdania niezgodne z ChPL: Z1 dotyczy szerzej, niż opisano, a Z10–Z17 są nowe.
Kontrola zapisu tego samego dnia porównała też polską ChPL Saxendy z EMA (`saxenda-epar-product-information_pl.pdf`):
pkt 4.1 i 4.2 potwierdzają Z11 i Z14, a zmieniają opis Z17; znalazła też Z18 i Z19. Pole „Data zatwierdzenia tekstu”
(pkt 10) jest puste we wszystkich pobranych plikach (zob. DO10).

„Zalecenia”:

| Nr | Osobliwość | Decyzja | Kiedy |
|---|---|---|---|
| Z1 | Wegovy: tekst zaleceń mówi, że w 16 tygodni dochodzi się do dawki podtrzymującej 7,2 mg — u każdego, nie tylko u młodzieży (kod bierze ostatni wiersz tabeli dawek, „Opcjonalnie: 7,2 mg”). ChPL pkt 4.2: po 16 tygodniach 2,4 mg; 7,2 mg to opcja tylko u dorosłych z BMI ≥30 na początku, po co najmniej 4 tygodniach na 2,4 mg; u młodzieży 2,4 mg albo maksymalna dawka tolerowana, dawki >2,4 mg nie są zalecane | poprawić (decyzja 2026-12-16 dotyczyła opisu „Wegovy u młodzieży”); zakres u dorosłych i brzmienie z ChPL zaakceptowane klinicznie 2026-12-16 w PR #1321: dawka podtrzymująca 2,4 mg; u dorosłych zdanie o opcji 7,2 mg z ChPL, u młodzieży o maksymalnej dawce tolerowanej — zrobione w PR #1321 (SW 1.1.801, `obesity_therapy.js` 14, `obesity_response_criteria.js` 6, wpis w ALGORITHMS, wzorce siatek odtworzone); dokładne brzmienia Z1–Z3, Z5 i Z10–Z19 zaakceptowane klinicznie 2026-12-16 w PR #1321 | najpierw, małym PR po scaleniu #1295 (zrobione) |
| Z2 | Mounjaro: „Po 6 miesiącach leczenia lekarz oceni odpowiedź na leczenie…”, a karta mówi, że ChPL nie podaje terminu oceny | usunąć zdanie — ChPL Mounjaro (PL i EN: pkt 4.1, 4.2, 4.4, 5.1) nie podaje terminu ani progu oceny odpowiedzi; jedyne „6 miesięcy” w ChPL to badanie na myszach (pkt 5.3). Decyzja właściciela 2026-12-16, sprawdzone tego dnia — zrobione w PR #1321 | razem z Z1 (zrobione) |
| Z3 | podwójny nawias „(dawka podtrzymująca (docelowa))” u Saxendy | poprawić — zrobione w PR #1321 | razem z Z1 (zrobione) |
| Z4 | ujemny wiek wpisany ręcznie jest przyjmowany | poprawić: odmowa | osobny PR |
| Z5 | to samo zdanie dwa razy w „Informacjach dodatkowych” | poprawić — zrobione w PR #1321 | razem z Z1 (zrobione) |
| Z6 | „Informacje dodatkowe” pokazują zdania wszystkich grup wiekowych | poprawić: tylko grupa wiekowa pacjenta | osobny PR |
| Z7 | BMI 26,9965 i 29,9965 dostaje uwagę dla niższego przedziału, choć wszędzie widać 27,0 i 30,0 | poprawić: próg od tej samej wartości (do 0,1), którą widać | osobny PR |
| Z8 | brak masy albo wzrostu daje wynik jak spełnione kryterium | poprawić: komunikat, że bez masy albo wzrostu kwalifikacji nie da się ocenić | osobny PR |
| Z9 | treść schowanych sekcji i dymek po odmowie zdjęte ze wzorca | bez decyzji | — |
| Z10 | Mysimba, zalecenia: „Po około 16 tygodniach leczenia należy ocenić skuteczność terapii.” ChPL pkt 4.1 i 4.2: po 16 tygodniach odstawić, jeśli masa ciała nie zmniejszyła się o co najmniej 5%; potem weryfikacja raz w roku | przyjęte 2026-12-16 według propozycji: brzmienie z ChPL i ulotki — „Po 16 tygodniach, a następnie raz w roku lekarz oceni, czy kontynuować leczenie. Lek odstawia się, jeśli masa ciała nie zmniejszyła się o co najmniej 5% masy początkowej.”; poniżej 18 lat (Mysimba tylko po potwierdzeniu stosowania poza ChPL) bez progu, bo ChPL nie podaje tam kryterium: „Po 16 tygodniach, a następnie raz w roku lekarz oceni, czy kontynuować leczenie.” (decyzja 2026-12-16 w PR #1321) — zrobione w PR #1321 | razem z Z1 (zrobione) |
| Z11 | Saxenda, „Informacje dodatkowe” dla każdego wieku: „Jeśli dawka podtrzymująca (3,0 mg/d) nie jest tolerowana – leczenie należy przerwać.” ChPL pkt 4.2 (EN i PL): u dorosłych rozważyć przerwanie, jeśli kolejny krok dawki nie jest tolerowany przez dwa kolejne tygodnie; u dzieci 6–11 i młodzieży 12–17 lat dawkę zwiększa się do 3,0 mg albo do maksymalnej dawki tolerowanej — zdanie jest z tym sprzeczne | przyjęte 2026-12-16 według propozycji: zdanie zależne od wieku, w brzmieniu ChPL (zdanie dla dorosłych od 18 lat i przy nieznanym wieku — zaakceptowane 2026-12-16 w PR #1321) — zrobione w PR #1321 | razem z Z1 (zrobione) |
| Z12 | zdanie o poważnych objawach z przewodu pokarmowego jest w zaleceniach Wegovy, Saxendy i Mounjaro w dwóch wersjach: od 18 lat i bez wieku „…należy rozważyć opóźnienie zwiększenia dawki lub powrót do poprzedniej dawki…”, poniżej 18 lat „…należy rozważyć opóźnienie zwiększenia dawki lub powrót do maksymalnej dawki tolerowanej przez pacjenta.” Pierwsza pochodzi z ChPL Wegovy (pkt 4.2, część „Dorośli”), która mówi „można rozważyć”. Drugiej nie ma w żadnej ChPL: u młodzieży (Wegovy, Saxenda) i dzieci 6–11 lat (Saxenda) ChPL mówi tylko, że dawkę zwiększa się do dawki podtrzymującej albo do maksymalnej dawki tolerowanej. ChPL Mounjaro takiej rady nie ma, a ChPL Saxendy ma tylko regułę z Z11 | przyjęte 2026-12-16 według propozycji: tylko u dorosłych na Wegovy (od 18 lat i przy nieznanym wieku — zaakceptowane 2026-12-16 w PR #1321), ze słowami „można rozważyć”; poniżej 18 lat bez tego zdania (u Wegovy zostaje zdanie o maksymalnej dawce tolerowanej z Z1); u Saxendy zdanie z Z11; u Mounjaro bez tego zdania — zrobione w PR #1321 | razem z Z1 (zrobione) |
| Z13 | Wegovy, „Informacje dodatkowe”: „…można rozważyć opóźnienie kolejnego zwiększenia o 4 tygodnie.” ChPL nie podaje „o 4 tygodnie”; zdanie z ChPL (opóźnić zwiększenie albo wrócić do poprzedniej dawki) stoi już obok | przyjęte 2026-12-16 według propozycji: usunąć to zdanie — zrobione w PR #1321 | razem z Z1 (zrobione) |
| Z14 | Saxenda, „Informacje dodatkowe”: „W razie nietolerancji można rozważyć opóźnienie eskalacji o dodatkowy tydzień.” ChPL (EN i PL) tego nie podaje | przyjęte 2026-12-16 według propozycji: usunąć to zdanie (zostaje zdanie z Z11) — zrobione w PR #1321 | razem z Z1 (zrobione) |
| Z15 | Wegovy, pominięta dawka: brak zdania z ChPL pkt 4.2 „Jeżeli pominięto więcej dawek, należy rozważyć zmniejszenie dawki, którą ponownie rozpocznie się leczenie.” | przyjęte 2026-12-16 według propozycji: dopisać — zrobione w PR #1321 | razem z Z1 (zrobione) |
| Z16 | Mounjaro, miejsce wstrzyknięcia: w zaleceniach „podskórnie w brzuch, udo lub ramię”, w „Informacjach dodatkowych” „Podanie podskórne (brzuch/udo/ramię)”. ChPL pkt 4.2: w ramię (tylna powierzchnia górnej części) wstrzykuje inna osoba | przyjęte 2026-12-16 według propozycji: brzmienie z ChPL w obu miejscach — zrobione w PR #1321 | razem z Z1 (zrobione) |
| Z17 | `obesity_response_criteria.js`: u Mysimby brak reguły z ChPL pkt 4.2 „Leczenie produktem Mysimba należy przerwać po upływie roku, jeśli u pacjentów nie nastąpiła utrata co najmniej 5% początkowej masy ciała” — ani w polu `zdanie` („Zalecenia”, „Postępy”), ani w polu `rule`, które pokazuje werdykt Karty; u Saxendy 12–17 lat `zdanie` mówi „zmniejszenia BMI lub BMI o jedno odchylenie standardowe o co najmniej 4%”. To przeróbka polskiej ChPL pkt 4.1, niejasnej w tym miejscu („zmniejszenia wartości wskaźnika BMI lub BMI z jednym odchyleniem standardowym o co najmniej 4%”); ChPL EN: „BMI or BMI z score”, polska ChPL dla dzieci 6–11 lat: „BMI lub Z-score BMI” | przyjęte 2026-12-16 według propozycji: u Mysimby reguła po roku w brzmieniu ChPL, w `zdanie` i w `rule` — brzmienie „jeśli nie utrzymano utraty co najmniej 5% początkowej masy ciała” wybrał właściciel 2026-12-16 w PR #1321 (zdanie pkt 4.2 o corocznej ocenie, Aneks II, ulotka pkt 1, ChPL EN „not maintained”); u Saxendy 12–17 lat „BMI lub Z-score BMI”, jak polska ChPL dla 6–11 lat i ChPL EN; progi i terminy w pliku bez zmian — zrobione w PR #1321 | razem z Z1 (zrobione) |
| Z18 | Mounjaro: „Informacje dodatkowe” mówią „Brak wskazania pediatrycznego w UE (dorośli ≥18 r.ż.).”, a uwaga kwalifikacyjna poniżej 18 lat kończy się „(brak wskazania pediatrycznego w UE, wg ChPL)”. ChPL (PL i EN) pkt 4.1: Mounjaro jest wskazany w cukrzycy typu 2 także u dzieci i młodzieży od 10 lat, a w kontroli masy ciała tylko u dorosłych; pkt 4.2: poniżej 18 lat w kontroli masy ciała nie określono bezpieczeństwa ani skuteczności | przyjęte 2026-12-16 według propozycji: w „Informacjach dodatkowych” „Brak wskazania w kontroli masy ciała poniżej 18 lat (ChPL, pkt 4.1).”; w uwadze kwalifikacyjnej, która już mówi o leczeniu otyłości, nawias „(ChPL, pkt 4.1)” zamiast „(brak wskazania pediatrycznego w UE, wg ChPL)” — zrobione w PR #1321 | razem z Z1 (zrobione) |
| Z19 | Mysimba, zalecenia: „unikać posiłków wysokotłuszczowych w trakcie przyjmowania leku.” ChPL (PL i EN) takiej rady nie podaje: pkt 4.2 i 4.5 oraz ulotka — tabletki najlepiej przyjmować podczas posiłku; pkt 5.2 podaje tylko, że posiłek wysokotłuszczowy zwiększa stężenia obu substancji | przyjęte 2026-12-16 według propozycji: „tabletki najlepiej przyjmować podczas posiłku” zamiast tego zdania — zrobione w PR #1321 | razem z Z1 (zrobione) |
| Z20 | Mounjaro, „Informacje dodatkowe”: „Nie stosować równocześnie z innymi agonistami receptora GLP‑1.” Tego zdania nie ma w ChPL Mounjaro (u Wegovy i Saxendy jest, pod nagłówkiem dotyczącym cukrzycy typu 2) | przyjęte 2026-12-16 według propozycji (ustalone w przeglądzie PR #1321, stan sprzed tego PR): usunąć zdanie u Mounjaro | PR #1343 (zrobione 2026-12-17) |
| Z21 | „miejsce wstrzyknięcia można zmieniać” — słabiej niż ChPL Saxendy („Należy zawsze zmieniać miejsca wstrzyknięć…”) i Mounjaro („…należy zmieniać rotacyjnie”) | przyjęte 2026-12-16 według propozycji (ustalone w przeglądzie PR #1321, stan sprzed tego PR): brzmienie z ChPL każdego leku | PR #1343 (zrobione 2026-12-17) |
| Z22 | „Uwaga: BMI <27 kg/m² – poza wskazaniem ChPL (o ile brak szczególnych przesłanek).” — nawiasu nie ma w ChPL | przyjęte 2026-12-16 według propozycji (ustalone w przeglądzie PR #1321, stan sprzed tego PR): usunąć nawias | PR #1343 (zrobione 2026-12-17) |
| Z23 | Mysimba, pominięta dawka: brak „Pominiętej dawki nie przyjmować” z ulotki | przyjęte 2026-12-16 według propozycji (ustalone w przeglądzie PR #1321, stan sprzed tego PR): brzmienie z ChPL pkt 4.2 i ulotki | PR #1343 (zrobione 2026-12-17) |
| Z24 | Saxenda u dzieci i młodzieży: punkt o „diecie z deficytem kalorycznym”; ChPL mówi u nich o zdrowym sposobie odżywiania | przyjęte 2026-12-16 według propozycji (ustalone w przeglądzie PR #1321, stan sprzed tego PR): brzmienie z ChPL dla dzieci i młodzieży | PR #1343 (zrobione 2026-12-17) |
| Z25 | Saxenda, „Informacje dodatkowe”: „Zwiększanie dawki zwykle co tydzień (0,6 mg → 3,0 mg).” ChPL pkt 4.2: „o 0,6 mg na dobę w odstępach wynoszących co najmniej tydzień” — tydzień to minimum; ulotka pkt 3 (dorośli): „…zazwyczaj co tydzień…”, a tabela 3 w pkt 4.2 podaje po 1 tygodniu na krok, więc obecny tekst idzie za ulotką i tabelą 3, a od zdania pkt 4.2 różni się tym, że nie mówi o minimum | przyjęte 2026-12-16 według propozycji (ustalone w przeglądzie PR #1321, stan sprzed tego PR): „Zwiększanie dawki o 0,6 mg w odstępach co najmniej tygodniowych (0,6 mg → 3,0 mg) (ChPL, pkt 4.2).” | PR #1343 (zrobione 2026-12-17) |
| Z26 | Mounjaro poniżej 18 lat, po potwierdzeniu stosowania poza ChPL: „Zalecenia” podają dorosłe maksimum 15 mg. ChPL pkt 4.2: w kontroli masy ciała poniżej 18 lat nie określono bezpieczeństwa ani skuteczności; jedyne dawkowanie poniżej 18 lat (cukrzyca typu 2, od 10 lat) to maks. 10 mg, z ostrożnością przy 10 mg u dzieci <60 kg | przyjęte 2026-12-16 według propozycji (ustalone w przeglądzie PR #1321, stan sprzed tego PR): zdanie w „Informacjach dodatkowych” poniżej 18 lat: „Poniżej 18 lat ChPL podaje dawkowanie tylko w cukrzycy typu 2: maks. 10 mg (ostrożnie przy 10 mg u dzieci <60 kg).” | PR #1343 (zrobione 2026-12-17; w PR brzmienie z dopiskiem „, od 10 lat” i „(ChPL, pkt 4.2)”, zaakceptowane przez właściciela 2026-12-17; zdanie pokazuje się także w ramce „Kwalifikacja / uwagi wg ChPL”, od razu po wyborze leku, także przed potwierdzeniem stosowania poza ChPL i po odmowie — to miejsce właściciel przyjął 2026-12-17) |
| Z27 | Mysimba poniżej 18 lat: uwaga kwalifikacyjna „Mysimba nie jest zarejestrowana do stosowania < 18 r.ż. (wg ChPL).” jest słabsza niż ChPL pkt 4.2 („…nie należy stosować u dzieci i młodzieży w wieku poniżej 18 lat”; pkt 4.4: większe ryzyko zachowań samobójczych przy lekach przeciwdepresyjnych poniżej 25 lat); po potwierdzeniu stosowania poza ChPL „Zalecenia” zawierały w pierwszej wersji PR #1321 zdanie Z10 grupy dorosłych (próg 5% i odstawienie) | uwaga kwalifikacyjna (stan sprzed PR #1321) — przyjęte 2026-12-16 według propozycji: „Mysimba: ChPL — nie należy stosować poniżej 18 lat (pkt 4.2).”; zdanie Z10 poniżej 18 lat — rozstrzygnięte 2026-12-16 w PR #1321: „Po 16 tygodniach, a następnie raz w roku lekarz oceni, czy kontynuować leczenie.”, bez progu 5% (ChPL nie podaje kryterium poniżej 18 lat; przed PR stało tu dla każdego wieku „Po około 16 tygodniach leczenia należy ocenić skuteczność terapii.”) — zrobione w PR #1321 | uwaga — PR #1343 (zrobione 2026-12-17); zdanie Z10 — PR #1321 (zrobione) |

Monitor:

| Nr | Osobliwość | Decyzja | Kiedy |
|---|---|---|---|
| M1 | masa 0,4 kg i wiek 1 miesiąc przyjmowane (BMI-SDS −19711,30) | poprawić: zakresy masy i wieku, poza nimi odmowa | osobny PR |
| M2 | −4,95% pokazane jako „−5,0%” przy progu ChPL 5%; kolor niezgodny z pokazaną liczbą | poprawić: kolor i ocena od tej samej wartości, którą widać | osobny PR |
| M3 | 99,95 pokazane jako „100”; tygodnie cyklu raz z ułamkiem, raz bez | poprawić | w Karcie zrobione 2026-12-29 (etap 7, część pierwsza: „100,0 kg”, bez tygodni); monitor bez zmian |
| M4 | punkt bez wzrostu pokazuje stare zapisane BMI i wzrost „0” | poprawić: „—” zamiast 0 i bez starego BMI | osobny PR |
| M5 | wzrost w tabeli zaokrąglony do pełnych cm | poprawić: 0,1 cm | w Karcie zrobione 2026-12-29 (etap 7, część pierwsza); monitor bez zmian |
| M6 | u dziewczynki bez wpisów w dzienniku BMI-SDS liczone jak dla chłopca po wczytaniu pacjentki („Odtwórz zapis”, „Nowy pomiar”); w formularzu tabela nie przeliczała się po zmianie płci (w obie strony) | poprawić — zrobione w PR #1314 (SW 1.1.795, `obesity_therapy_monitor.js` 34, wpis w ALGORITHMS, wzorce odtworzone); pacjent bez płci: monitor „—”, a Karta osobnym PR, z własną akceptacją kliniczną, przestaje zakładać „F” (wariant (a), decyzja 2026-12-16; zob. „Zadania poza planem”) | najpierw (zrobione) |
| M7 | baner „Zapis wymaga uporządkowania” i `obesityTherapyMonitorSetPoints` zmieniają listę z pominięciem dziennika (U6) | poprawić — zrobione 2026-12-22 (P-OTYLOSC-PORZADEK) | etap 1, punkt 6 (zrobione) |
| M8 | zmiana daty nie przelicza wieku; wiek „13,5” lat i „14” miesięcy bez normalizacji | poprawić: wiek z daty urodzenia i daty wpisu | osobny PR |
| M9 | po dodaniu punktu czyszczą się masa, wzrost i data, a wiek, lek i dawka zostają | zostawić (DocPro wygaszany) | — |
| M10 | zakończony cykl zwija się od razu | zostawić; tak samo w Karcie (makieta przyjęta 2026-12-29) | etap 7 (zrobione) |
| M11 | Kontynuacja w dniu Włączenia daje −0,9%; wizyta przed Włączeniem +1,0% w złym kolorze | poprawić | razem z regułą kolejności (etap 1, DO13) |
| M12 | Kontynuacja bez leku, ale z dawką, przyjmowana | poprawić: odmowa — zrobione dla każdego rodzaju wizyty, razem z poprawką leku w monitorze (zgoda właściciela 2026-12-23: „Popraw lek w monitorze”; P-OTYLOSC-MONITOR-LEK w `ALGORITHMS.md`); przy poprawce starego wpisu odmowa tylko przy nowej albo zmienionej dawce; gdy w trwającym cyklu ostatni lek jest spoza listy (np. Orlistat), odmowa Kontynuacji kieruje do „+ Kontynuacja” w Karcie; zaakceptowane klinicznie 2026-12-24 (PR #1434) | osobny PR (gałąź `agent/otylosc-monitor-lek`) |
| M13 | konflikt dwóch wersji: brak oznaczenia, usunięcie pyta i odmawia, odrzucona zmiana oznacza wizytę jako zmienioną | poprawić | **zrobione** — etap 6, PR 6c |
| M14 | dwa Włączenia z nową substancją: brak przycisku naprawy; nagłówek cyklu pokazuje lek pierwszego punktu | poprawić: nagłówek z aktualnego leku, naprawa w Karcie | **zrobione** — etap 6, PR 6c |
| M15 | `obesityTherapyMonitorAssignDrug` zmienia listę bez oznaczenia wizyty jako zmienionej | nie poprawiać osobno — „Ustaw” nie przechodzi do Karty (DO8 d); od P-OTYLOSC-MONITOR-LEK samo „Ustaw” działa jak wybór z listy leków | 8a–8b |

### Ustalenia z porównania z ChPL (Z28–Z43, 2026-12-23, uzupełnione 2026-12-24)

Krok 2a etapu 3 porównał z ChPL całą tabelę dawek i zdania aplikacji o czterech lekach (wersje dokumentów:
`ALGORITHMS.md`, P-OTYLOSC-LEKI-DANE). Dawki się zgadzają. Właściciel przyjął 2026-12-23
wszystkie siedem propozycji Z28–Z34 zgodnie z rekomendacjami („przyjmuję wszystkie siedem propozycji zgodnie z
rekomendacjami”), a Z35 osobno tego samego dnia. To zgoda na przygotowanie zmian: dokładne brzmienia i przypadki
właściciel zatwierdza w PR z daną zmianą. Z28–Z31: P-OTYLOSC-CHPL-3 w `ALGORITHMS.md`. Z32 — osobny PR. Z33 — makieta w
etapie 7b. Z34 — na razie nie dodawać. **Z37 i Z38 właściciel przyjął
2026-12-24 („akceptuję to”): P-OTYLOSC-WIEK-WLACZENIA w `ALGORITHMS.md`. Z40 i Z42–Z46 właściciel przyjął 2026-12-30 („Przyjmuję wszystkie”): pierwszy PR (Z44 a i d, Z46) to P-OTYLOSC-OCENIA-LEKARZ, drugi (Z40, Z42, Z43, Z44 b, c, e, Z45) w przygotowaniu;
Z39 przyjęte 2026-12-28 („Przyjmuję wszystkie trzy”): P-OTYLOSC-PRZERWA; tą samą odpowiedzią właściciel przyjął propozycję z Z41: P-OTYLOSC-SAXENDA-18 (bez zdania o Wegovy, które jest teraz w Z45).
Tabele przypadków właściciel zatwierdza w PR z daną zmianą.**

| Nr | Ustalenie | Propozycja | Kiedy |
|---|---|---|---|
| Z28 | Mysimba: aplikacja podaje tylko „maks. 4 tabl./dobę”. ChPL pkt 4.2: przy umiarkowanych lub ciężkich zaburzeniach czynności nerek i przy lekkich zaburzeniach czynności wątroby maksimum to 2 tabl./dobę (1 rano + 1 wieczorem); schyłkowa niewydolność nerek i ciężkie zaburzenia czynności wątroby — przeciwwskazanie; umiarkowane zaburzenia czynności wątroby i wiek powyżej 75 lat — niezalecana. Osobie 80-letniej aplikacja pokazuje lek jako „Zgodne z ChPL” | dopisać te ograniczenia w „Informacjach dodatkowych” i krótkie zdanie w „Zaleceniach”; powyżej 75 lat uwaga przy kwalifikacji (tak samo Saxenda od 75 lat) | PR #1427, akceptacja kliniczna 2026-12-23 |
| Z29 | „Postępy”, drabinka ogólna: „Progu 25 % nie ma w żadnej ChPL.” ChPL Wegovy i Mounjaro podają odsetek pacjentów z redukcją ≥25% (pkt 5.1, STEP UP i SURMOUNT-5) | „ChPL nie ustala progu 25 %; ChPL Wegovy i Mounjaro podają tylko, jaki odsetek pacjentów go osiągnął w badaniach.” **[Sprostowanie 2026-12-23: ChPL Mounjaro nie podaje liczby, tylko przewagę nad semaglutydem; brzmienie poprawione w PR.]** | PR #1427, akceptacja kliniczna 2026-12-23 |
| Z30 | Panel badań „Otyłość” u dzieci (`lab_clinical_panels.js`): „przy braku redukcji BMI ≥ 5% rozważyć odstawienie” wspólnie dla Wegovy i Saxendy. ChPL Saxendy podaje 4% (BMI lub Z-score BMI), a obie mówią o przerwaniu leczenia i ponownej ocenie | osobno: Wegovy 5%, Saxenda 4%, w brzmieniu z ChPL pkt 4.1 | PR #1427, akceptacja kliniczna 2026-12-23 |
| Z31 | Uwaga „BMI <27 kg/m² – poza wskazaniem ChPL” liczy obecne BMI. Wskazanie dotyczy BMI na początku leczenia, więc u pacjenta, który schudł dzięki leczeniu, uwaga może sugerować odstawienie leku | dopisać, że wskazanie dotyczy BMI na początku leczenia | PR #1427, akceptacja kliniczna 2026-12-23 |
| Z32 | Ocena odpowiedzi liczy 12 tygodni od nominalnego końca zwiększania dawki (P-KOTWICA). Gdy dawkę zwiększano wolniej, wynik „odstawić” może paść za wcześnie: 14 lat, Wegovy, 28. tydzień, BMI −3%, na 2,4 mg od 4 tygodni → dotąd „odstawić”. Podobnie dorosły na Saxendzie, który nie doszedł do 3,0 mg (16. tydzień, masa −4%), choć kryterium ChPL dotyczy dawki 3,0 mg | brać datę pierwszego wpisu z dawką podtrzymującą z dziennika; gdy wpisy z dawkami jej nie zawierają, zamiast „odstawić” pokazać, że za wcześnie na ocenę | kierunek przyjęty 2026-12-23, trzy pytania rozstrzygnięte 2026-12-24 („Przyjmuję 3 rekomendacje”): po powrocie do pełnej dawki 12 tygodni liczy się od nowa; dziecko od 12 tygodni na tej samej niższej dawce — „ocenia lekarz”; Mysimba — „odstawić” dopiero po pełnych 112 dniach, w tym samym PR. **Stan: brzmienia i tabela przypadków zaakceptowane klinicznie 2026-12-24, razem z pięcioma rekomendacjami (PR #1435).** Po kontrolach z 2026-12-24 doszło: po zmniejszeniu dawki z pełnych 12 tygodni Karta podaje ich wynik i pisze „ocenia lekarz” (także gdy zmniejszono ją przed terminem ze schematu); „0 mg” to przerwa w leczeniu, z osobnym tytułem; gdy od nieczytelnej dawki albo brakującej daty zależy ocena, Karta prosi o ich poprawienie zamiast „odstawić” albo „za wcześnie”; dawka spoza ChPL (np. „30 mg”) ma własne zdanie; Mysimba po 112 dniach bez wpisu — „Czas na ocenę”. Pięć rekomendacji: szary pasek „zwiększanie dawki” na kartce dla pacjenta idzie według wpisów; puste pole dawki w „Przeglądzie” zostaje „—”; wyniku nie liczy się ze wzrostu zmierzonego po zmniejszeniu dawki; „0 mg” na wykresie dawki i tytuł w czasie przerwy przy osiągniętym progu — osobny mały PR zaraz po tym (P-OTYLOSC-PRZERWA). P-OTYLOSC-OCENA-DAWKA w `ALGORITHMS.md` |
| Z33 | Aplikacja nie podaje reguł ChPL o przerwaniu leczenia i ostrożności: zapalenie trzustki (Wegovy, Saxenda, Mounjaro), ciąża i planowanie ciąży, dodatkowa antykoncepcja przez 4 tygodnie po rozpoczęciu i każdym zwiększeniu dawki przy tabletkach antykoncepcyjnych (Mounjaro), eGFR lub klirens <30 (Wegovy, Saxenda — niezalecane), ciężkie zaburzenia czynności wątroby (Saxenda — niezalecana), oznaczenie eGFR przed leczeniem przy zwiększonym ryzyku, zwłaszcza w cukrzycy i podeszłym wieku (Mysimba, pkt 4.2), insulina i pochodne sulfonylomocznika, przeciwwskazania Mysimby (m.in. drgawki, niewyrównane nadciśnienie, bulimia lub jadłowstręt, opioidy, inhibitory MAO) | jeden krótki blok „Przeciwwskazania i ostrożność” dla lekarza i zdania dla pacjenta, najpierw na makiecie | etap 7b, z „Zaleceniami” w Karcie |
| Z34 | ChPL Wegovy obejmuje też tabletki raz na dobę (tylko dorośli; 1,5 → 4 → 9 → 25 mg). Aplikacja zna tylko wstrzyknięcia, więc „Wegovy” zawsze opisuje „1×/tydz.” | na razie nie dodawać; dodać jako osobny lek, gdy będzie potrzebny w praktyce | na życzenie właściciela |
| Z35 | (Nie z ChPL; znalezione przy kroku 2b.) Zgoda na lek poza ChPL w „Zaleceniach” DocPro jest pamiętana dla leku, nie dla pacjenta. Po „Wyczyść” albo „Zamknij kartę” i wczytaniu następnego dziecka, też poza wskazaniem, wybór tego samego leku nie pyta o zgodę (zmierzone: 10 lat → 9 lat, Wegovy). Przy przejściu wprost z „Bazy pacjentów” pyta w aplikacji, a na samodzielnej `docpro.html` nie pyta. Ramka „Kwalifikacja / uwagi wg ChPL” i zdanie „Stosowanie poza wskazaniami…” są zawsze. Tak było też przed krokiem 2b | zgoda znika, gdy wybór leku zostaje wyczyszczony, więc przy każdym następnym pacjencie aplikacja pyta od nowa; skutek uboczny: ponowny wybór tego samego leku u tego samego pacjenta też pyta | przyjęte 2026-12-23 („Przygotuj poprawkę zgody”); P-OTYLOSC-ZGODA-CHPL w `ALGORITHMS.md`, PR #1423, akceptacja kliniczna 2026-12-23 („Akceptuję, scal 1423”) |
| Z36 | (Znalezione przy kontroli PR #1427.) Panel badań „Otyłość” u dzieci podaje dla Saxendy w wieku 12–17 lat „BMI ≥ 95. percentyla, masa > 60 kg” (dwa miejsca). ChPL Saxendy pkt 4.1 i tabela 1 wymagają BMI odpowiadającego 30 kg/m² u dorosłych według IOTF; 95. percentyl dotyczy dzieci 6–11 lat i Wegovy. Karta ma próg IOTF, więc panel jej przeczy. Panel nie wspomina też o Saxendzie u dzieci 6–11 lat | „młodzież ≥ 12 r.ż. z BMI odpowiadającym ≥ 30 kg/m² u dorosłych (punkty odcięcia IOTF, ChPL, pkt 4.1), masa > 60 kg” (w obu miejscach); dzieci 6–11 lat osobno, w razie potrzeby | PR #1427, akceptacja kliniczna 2026-12-23 |
| Z37 | (Znalezione przy Z32.) Po 18. urodzinach Karta i „Postępy” mogą oceniać to samo leczenie według różnych zasad. Karta dobiera kryterium według wieku przy Włączeniu, „Postępy” według wieku obecnego. Przykład: Saxenda włączona w wieku 17 lat, pacjent ma już 18 → Karta: BMI lub Z-score BMI o ≥4%, „Postępy”: masa o ≥5%. Do tego Karta po 18. urodzinach nie liczy już Z-score BMI, więc na zwykłej wizycie pisze „odstawić” na podstawie samego BMI i nie mówi, że Z-score nie policzono | ChPL tego nie rozstrzyga. Propozycja: w obu miejscach wiek przy Włączeniu, bo od niego liczy się zmiana | przyjęte 2026-12-24 („akceptuję to”); P-OTYLOSC-WIEK-WLACZENIA w `ALGORITHMS.md`, ten PR. Akceptacja nie obejmuje niepoliczonego Z-score po 18. urodzinach: Z41 |
| Z38 | (Znalezione przy Z32.) U dorosłych Karta pisze „wg ChPL odstawić i ponownie ocenić”. ChPL Saxendy mówi u dorosłych tylko „przerwać leczenie”, a Mysimby „odstawić”; o ponownej ocenie mówi tylko przy dzieciach i młodzieży | u dorosłych „wg ChPL odstawić”, bez „ponownie ocenić”; u dzieci i młodzieży bez zmian | przyjęte 2026-12-24 („akceptuję to”); P-OTYLOSC-WIEK-WLACZENIA w `ALGORITHMS.md`, ten PR |
| Z39 | (Znalezione przy kontroli Z32; nie z ChPL.) Monitor DocPro ostrzega przy usuwaniu daty i dawki po staremu. Przy dacie: „okno oceny 12/16 tyg. policzy się w przybliżeniu z wieku”, choć od Z32 Karta może wtedy wstrzymać ocenę i poprosić o datę. Przy dawce mówi tylko o osi czasu Karty, a od dawki zależy teraz termin oceny | data: „Usunięcie daty przestawi sortowanie tabeli z dat na wiek. Czas do oceny wg ChPL policzy się w przybliżeniu z wieku, a gdy to nie wystarczy, Karta wstrzyma ocenę i poprosi o datę.”; dawka, dopisać na końcu: „Wegovy 12–17 l. i Saxenda: termin oceny wg ChPL może się przesunąć albo ocena się wstrzyma.” | przyjęte 2026-12-28 („Przyjmuję wszystkie trzy”); P-OTYLOSC-PRZERWA w `ALGORITHMS.md`, razem z „0 mg” na wykresie, tytułem w czasie przerwy, „odstawiono” i „0 tabl.” oraz Mysimbą w przerwie. Teksty słowo w słowo jak obok; te same dwa zdania są w `vilda_otylosc_wpisy.js` (`SKUTEK_USUNIECIA`) |
| Z40 | (Znalezione przy kontroli Z32; nie z ChPL.) Starsze zdania oceny, których Z32 nie zmienia. Gdy przy Włączeniu albo na wizycie brakuje masy, Karta pokazuje nazwę z programu: „brak metryki wiodącej (massPct). Uzupełnij daty wizyt i pomiary w monitorze DocPro.” Po Zakończeniu zostają też rady („Uzupełnij…”, „Sprawdź lek…”), choć zdanie przed nimi mówi „bez zaleceń na dziś”. Gdy w nowszym wpisie jest wzrost, a brakuje masy (dawne punkty albo import), cztery zdania mówią o braku wzrostu: „nowsze wpisy nie mają wzrostu”, „ostatni wpis nie ma wzrostu”, „brak pomiaru wzrostu z tego czasu”, „ostatni wpis bez wzrostu” | „Brakuje masy ciała przy Włączeniu albo na wizycie.” (u dziecka: „Brakuje masy ciała lub wzrostu…”); po Zakończeniu bez rad; „Ocena z wpisu 17.08.2026 — ostatniego z masą i wzrostem; w nowszych brakuje jednego z nich.” | przyjęte 2026-12-30 („Przyjmuję wszystkie”); P-OTYLOSC-ZDANIA-OCENY |
| Z41 | (Z wiersza Z37, znalezione przy Z32.) Saxenda włączona przed 18. urodzinami, wizyta po nich: ChPL dopuszcza BMI lub Z-score BMI, a Karta po 18. urodzinach Z-score nie liczy i ocenia samo BMI. Zmierzone przy BMI −3,0%: na wizycie w wieku 17 l. 11 mies. „ocena kliniczna”, a w wieku 18 l. 0 mies. „odstawić i ponownie ocenić” | bez zalecenia odstawienia: „Próg BMI nieosiągnięty, zmiany bmiSDS nie policzono — ocenia lekarz”. Pigułka: „ocenia lekarz” | przyjęte 2026-12-28 („Przyjmuję wszystkie trzy”); P-OTYLOSC-SAXENDA-18 w `ALGORITHMS.md`, osobny mały PR. Zgoda nie obejmuje zdania o dawkach Wegovy, które stało w tym wierszu: Z45 |
| Z42 | (Znalezione przy Z37.) Gdy leczenie włączono przed 18. urodzinami, „Postępy” nie wyjaśniają, skąd wynika to, co piszą o ocenie. (a) Dorosłemu pokazują „Młodzież 12–17 lat: …” bez słowa dlaczego i nie podają zmiany BMI w %, od której zależy ocena. Przykład: Saxenda, wzrost 172 → 175 cm: w Karcie „BMI −5,2%” i „kontynuować leczenie” (próg 4%), a w „Postępach” masa −1,8%, BMI −1,9 kg/m² i „Do pierwszego progu (−5 % masy, czyli 104,5 kg) brakuje jeszcze 3,5 kg”. Kartka do dokumentacji podaje wiek 18 l. i termin oceny, bez kryterium. (b) Przy niższej dawce branej co najmniej 12 tygodni mówią co innego niż Karta. Wegovy 1,7 mg od 21 tygodni: Karta przy BMI −5,0% pisze „Odpowiedź wystarczająca — kontynuować leczenie”, a przy −3,0% „Dawki 2,4 mg nie osiągnięto — ocenia lekarz”; „Postępy” i kartka do dokumentacji: „Punktu oceny wg ChPL nie postawiono: we wpisach nie ma dawki 2,4 mg (ostatnia: 1,7 mg). Ocena po 12 tyg. stosowania dawki 2,4 mg.” Przy Saxendzie było tak i dotąd, przy Wegovy jest dopiero od P-OTYLOSC-WIEK-WLACZENIA. (c) Mysimba i Mounjaro (poniżej 18 lat bez wskazania w otyłości): „Postępy” przestały podawać kryterium i nie mówią, dlaczego, a objaśnienie wykresu mówi, że kreska oceny „pojawia się tylko dla leków, dla których ChPL taki termin podaje” (przy Mysimbie podaje) | Zawsze tylko przy Włączeniu przed 18. urodzinami. (a) W „Dla tego pacjenta” i na kartce do dokumentacji: „Kryterium według wieku przy Włączeniu (17 l.).”; przy kafelku BMI także zmiana w %. (b) Zamiast „Ocena po 12 tyg. stosowania dawki 2,4 mg.” zdanie z danych Karty (`zdanieBezDawki`): „Jeśli niższa dawka jest maksymalną tolerowaną, ChPL każe ocenić leczenie po 12 tyg. jej stosowania — decyduje lekarz.” (c) „Przy Włączeniu pacjent miał 17 l., poza wskazaniem ChPL w otyłości — kryterium nie podano.” | przyjęte 2026-12-30 („Przyjmuję wszystkie”); P-OTYLOSC-ZDANIA-OCENY |
| Z43 | (Znalezione przy Z37.) Cykl bez Włączenia: Karta bierze wiek z pierwszego wpisu cyklu, a „Postępy” wiek obecny, więc po 18. urodzinach kryteria mogą się różnić. Włączenie bez wieku: Karta nie dobiera kryterium, a „Postępy” biorą wiek obecny | cykl bez Włączenia: w „Postępach” też wiek z pierwszego wpisu. Włączenie bez wieku: na razie zostawić, później liczyć wiek z daty urodzenia i daty Włączenia w obu miejscach | przyjęte 2026-12-30 („Przyjmuję wszystkie”); P-OTYLOSC-ZDANIA-OCENY |
| Z44 | (Znalezione przy P-OTYLOSC-PRZERWA; zgoda z 2026-12-28 tego nie obejmuje.) Przerwa w leczeniu, miejsca bez zmian. (a) Saxenda i Wegovy 12–17 lat: „0 mg” wpisane na wizycie oceny, próg nieosiągnięty → na tej wizycie „wg ChPL odstawić”. (b) Mysimba w przerwie przed upływem 16 tygodni: „Przed oknem oceny — oceń po 16 tyg.”, bez słowa o przerwie. (c) Przy „odstawiono” i „0 tabl.” Karta pisze „Dawka 0 mg we wpisach od …”. (d) Zapis złożony, np. „lek odstawiono” albo „0 mg (przerwa)”, nie jest przerwą, więc może wrócić „kontynuować leczenie”. (e) Kafelek dawki w przerwie podaje częstość: „0 mg · 1×/dobę” | (a) ten sam tytuł co przy Mysimbie: „Próg nieosiągnięty, leczenie przerwane — ocenia lekarz”. (b) dopisać „Dawka 0 mg we wpisach od DD.MM.RRRR.”. (c) dla każdego zapisu przerwy: „Leczenie przerwane we wpisach od DD.MM.RRRR.”. (d) przy „+ Kontynuacja” podpowiedź, że przerwę wpisuje się jako „0 mg” albo „odstawiono”. (e) w przerwie bez częstości | przyjęte 2026-12-30 („Przyjmuję wszystkie”); (a) i (d): P-OTYLOSC-OCENIA-LEKARZ, przy (d) Karta pisze też „Nie odczytano dawki — ocenia lekarz”; (b), (c), (e): P-OTYLOSC-ZDANIA-OCENY |
| Z45 | (Wydzielone z Z41; właściciel tego nie zatwierdzał.) Zdanie „ChPL nie zaleca u młodzieży dawek większych niż 2,4 mg na tydzień.” widzi w Karcie też dorosły na 7,2 mg, który zaczął Wegovy przed 18. urodzinami | to zdanie tylko wtedy, gdy przy ostatnim wpisie pacjent miał mniej niż 18 lat | przyjęte 2026-12-30 („Przyjmuję wszystkie”); P-OTYLOSC-ZDANIA-OCENY |
| Z46 | (Znalezione przy P-OTYLOSC-SAXENDA-18; zgoda z 2026-12-28 tego nie obejmuje.) Kryterium „BMI lub Z-score BMI” Saxendy, miejsca bez zmian. (a) Po 18. urodzinach Karta pisze „zmiany bmiSDS nie policzono”, ale nie mówi, dlaczego. (b) Przy niższej dawce („Dawki 3,0 mg nie osiągnięto — ocenia lekarz”) po 18. urodzinach nie mówi, że zmiany bmiSDS nie policzono. (c) Przed 18. urodzinami, gdy bmiSDS brakuje (nie wczytał się silnik BMI albo wpis nie ma wieku), Karta pisze „wg ChPL odstawić i ponownie ocenić” na podstawie samego BMI. (d) Gdy w kartotece nie ma płci, bmiSDS leczenia otyłości liczy się na siatce dziewcząt, bez słowa o tym | (a) dopisać w opisie: „Po 18. urodzinach aplikacja nie liczy bmiSDS.”. (b) w opisie po zmianie BMI: „zmiany bmiSDS nie policzono”. (c) ten sam tytuł co po 18. urodzinach. (d) bez płci nie liczyć bmiSDS i poprosić o jej uzupełnienie; przedtem sprawdzić inne miejsca, które korzystają z tego silnika | przyjęte 2026-12-30 („Przyjmuję wszystkie”); P-OTYLOSC-OCENIA-LEKARZ |

### Zadania poza planem (przyjęte 2026-12-16)

- Nocna pełna regresja na `audyt` jest czerwona na wszystkich 12 odłamkach (m.in. testy Powłoki) — pilnie; w tym
  ustalić, czy `powloka-moduly-przejecie.spec.mjs` ma błąd w teście, czy w aplikacji.
- `home-gabinet-rapid.spec.mjs` jest chwiejny (wzorzec tekstu trafia w losowy identyfikator).
- Po F5 przy pustej liście zapasowy odczyt punktów z sejfu ściga się z odtworzeniem sesji — przed etapem 4.
- Siatka GH (`tests/support/gh-kalkulator-siatka.mjs`) bez limitów czasu i przerwania po błędach.
- Odświeżenie tabeli czasów E2E i wyższy limit kroków planera odłamków — po naprawie nocnej regresji, jednym PR.
- R-14 („Edytuj wizytę” nadpisuje zapis wizyty bez poprzedniej treści) — osobny plan dla całej aplikacji.
- Sprawdzić, czy listy GH (zapis o najpóźniejszym `savedAtISO`) i Karta (wizyta z najpóźniejszą datą) pokazują tę samą
  wizytę.
- Skok z Karty do monitora (`obesityTherapyMonitorSkok`) bez siatki — bez osobnego zadania: w 8a przyciski skoku są
  ukryte przełącznikiem, a kod skoku znika w 8b.
- Pacjent bez płci w Karcie (M6, wariant (a)): Karta przestaje zakładać płeć żeńską — BMI-SDS „—” i brak ΔBMI-SDS dla
  ramienia z-score Saxendy; osobny PR kliniczny z własną akceptacją.
- Z20–Z27 (przyjęte 2026-12-16 według propozycji) — teksty „Zaleceń” wprowadzone 2026-12-17 w PR #1343; dokładne
  brzmienia właściciel zaakceptował klinicznie 2026-12-17 w tym PR, na tabeli przypadków.
- DO17 (wariant b, przyjęte 2026-12-16) — werdykt Mysimby w Karcie między 16. tygodniem a rokiem; osobny PR kliniczny z
  tabelą przypadków.
- Monitor GH (`gh_therapy_monitor.js`) — sprawdzić, czy ma wzorzec M6: SDS liczone z płcią z formularza sprzed
  wczytania pacjenta (po resecie „M”) i nieprzeliczane po `change` pola „Płeć”. BMI-SDS monitor GH nie liczy; płeć
  wchodzi w nim w hSDS punktów, mpSDS i wzrost docelowy, a pusta płeć liczy się jako „M”.

## Zależności: plan GH, #1120, P-KARTA-LECZENIE

- **Odbiornik skoku `vilda:gh-jump`** ma od 2026-12-22 własny plik `vilda_skok_docpro.js` (pierwszy PR etapu 5b GH,
  decyzja właściciela z 2026-12-13; wcześniej siedział w `gh_therapy_monitor.js`). Wysyła go już tylko skok do otyłości z
  Karty (skok do punktu GH od 5a idzie do Karty inną drogą); gałęzie punktu GH, których nic nie wywołuje, znikną z
  monitorem GH w etapie 5b. Etap 8b tego planu usuwa cały plik, jego wpis w `docpro.html` i pozycję w paczce
  interfejsu wizyt (historyczne adresy w pamięci offline zostają, `AGENTS.md` §6); nie zmienia to już decyzji
  z 2026-12-13. Po samym 8a odbiornik zostaje, bo jest częścią drogi cofnięcia.
- **#1120 („Wizyta w toku”).** Przyciski skoku w Karcie są w 8a ukryte przełącznikiem, kod skoku znika w 8b; po 8b z
  listy blokad strażnika znika też 7 pozycji otyłości, a odbiornik skoku znika w całości (etap 8b). Ogólna droga
  „DocPro zapisuje do otwartej wizyty” (autor zapisu wizyty, pasek „Wizyta w toku”, przekazanie wizyty do DocPro)
  zostaje: korzystają z niej m.in. bisfosfoniany, spożycie, pomiary, SGA, Z-score, pokwitanie i cel własny. Zdanie
  planu GH z opisu etapu 6, że ta droga „jest potrzebna do końca tego etapu”, jest więc zbyt optymistyczne — zniknie
  dopiero, gdy DocPro nie będzie zapisywał niczego dla pacjenta.
- **P-KARTA-LECZENIE, etap 4** („Uzgodnienie z kartą B1”): etap 2 tego planu przejął go dla otyłości i zmienił miejsce
  karty zapisane w decyzji D5 tamtego planu (DO7).
- **Etap 5b GH** jest w toku (kroki 1 i 2 mają zgodę właściciela z 2026-12-22); samo wyłączenie GH w DocPro czeka na
  jego osobne słowo. Plan GH umieszczał otyłość „po etapie 5”; właściciel przyjął 2026-12-15, że otyłość nie czeka na 5b (DO12). Technicznie wspólny jest tylko odbiornik skoku. „Zalecenia” przechodzą do „Narzędzi
  klinicznych” razem z kalkulatorem GH w 5b albo po nim; termin — osobną decyzją (DO8 c, przyjęta 2026-12-16).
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
| Duplikaty wpisów, gdy lustro dociera przed notatkami (U1) — także te, które już powstały | etap 1 przed etapem 4: powtórki liczą się raz przy odczycie, żadna notatka nie znika, para niepewna zostaje dwoma wpisami; losowa flota urządzeń z osobnym modelem w testach |
| Automatyczne połączenie powtórek zgubiłoby pomiar | łączy tylko wspólne pochodzenie zapisane w identyfikatorze, ta sama data i rodzaj; przy dwóch różnych treściach wybiera lekarz; „Połączone powtórki (N)” we „Wpisach” pokazują, co połączono |
| Urządzenie ze starszą wersją aplikacji zapisuje wizytę albo dodaje unieważniony wpis ponownie jako nowy | czytnik przed pisarzem; nowa wersja znosi lustra starszej; potwierdzenie aktualizacji urządzeń (DO11 a); bez zmiany dotychczasowych pól (nowe pola są tylko dodatkowe — zasada 7) |
| Karta jako nowy autor listy na stronie głównej narusza reguły własności sekcji (obszar z historią błędów) | przegląd reguł i testów w etapie 4; jedna funkcja pisząca lustro; para zapisu; etap 4 zaczyna od najprostszego wpisu |
| Wpis od pacjenta albo odświeżenie lustra podnosi rewizję edytowanej wizyty, wbrew decyzji nr 2 | zasada 5; test rewizji w etapie 4 |
| Zmiana leku jednego dnia składa się w zły cykl, a pacjent znika z list „aktualnie leczeni” (U2) | reguła kolejności przed etapem 5 (DO13); żółta linia tego nie wykrywa |
| Reguła kolejności (DO13) zmienia podział na cykle u pacjentów z już zapisanymi wpisami | osobny PR; przypadki „wejście → wynik” z tabeli przy DO13; akceptacja kliniczna (raport, który miał policzyć takich pacjentów, nie powstaje — 2026-12-22) |
| Usunięta notatka po cichu cofa, przywraca albo usuwa wpis (U5) | etap 1, punkt 4: gdy zapis wizyty zna wersję, której nie ma, liczy się poprzednia, a ocena wg ChPL czeka; bez trwałego zapisu tego stanu. Zostaje przypadek bez zapisu wizyty po poprawce (R-15) |
| Wszystkie rodzaje wpisu w dwóch miejscach między etapem 5 i 8a | jedna droga zapisu po obu stronach; przełącznik etapu 5; test, że po poprawce w DocPro wersja z oznaczeniem wizyty zostaje w historii wpisu (od etapu 4) |
| Zmiana wyniku przy przenoszeniu logiki z monitora (redukcje, zaokrąglenia BMI, kolejność) | testy zamrażające przed pierwszą zmianą; test różnicowy; bez scalania kopii wzorów |
| Dwa modele usuwania u jednego lekarza (GH i otyłość; w otyłości zdarzenia przebiegu i pomiary) | ryzyko przyjęte świadomie 2026-12-16 (DO3: dwa modele wg rodzaju wpisu); wyraźne oznaczenie w tabeli wpisów |
| Wpis poza wizytą sprzeczny z zasadami dokumentacji | zapisany wyjątek z zakresem (DO2), wpis R-11, pytanie prawne w instrukcji EDM § 5 |
| Wizyta bez pomiarów (zdarzenie zdalne) psuje widoki czytające najnowszą wizytę | test przed etapem 5; przegląd miejsc czytających pierwszy zapis z listy |
| Pierwszy wpis w nowej wizycie zapisuje całą wizytę z niedokończonym formularzem (DO4 f) | decyzja właściciela; komunikat w makiecie etapu 4; test stanu wizyty i list po pierwszym wpisie |
| „Zalecenia” w Karcie pokazują inny tekst niż zakładka DocPro, bo biorą wiek, masę i wzrost z innego miejsca (etap 7b) | test „te same dane → ten sam tekst” wobec zamrożonej siatki; progi i teksty bez zmian |
| Notatki dziennika pokazane na surowo w szczegółach wizyty po dodaniu oznaczenia wizyty | filtr albo czytelny opis w etapie 4 |
| Zmiana tekstu nazwy leku zmienia listy pacjentów (lista wg nazwy leku dopasowuje tekst) | katalog leków przenoszony 1:1; test list na danych z katalogu |
| Regresja niewidoczna w CI | reguła zależna dla otyłości przed pierwszym PR z kodem; pełna regresja przed scaleniem każdego PR |
| Pojemność: limity importu karty (512 notatek, 256 punktów na listę) | przyjęte bez ostrzeżeń (2026-12-22): import ponad limit odmawia z komunikatem, a pełna kopia konta działa bez tego limitu |
| Ręczne epizody „Inne leczenie” nazwane „Leczenie otyłości” obok prawdziwej sekcji | makieta etapu 2 pokazuje oba przypadki; bez automatycznego łączenia (DO7) |
| Utrata testów monitora | przenoszenie testów razem z funkcją; załącznik B |

## Decyzje do podjęcia przez właściciela

Przyjęte 2026-12-15, według propozycji: DO1, DO12, DO13 (wariant A) i DO14 (a). Przyjęte 2026-12-16, według propozycji:
wszystkie pozostałe decyzje z propozycją — zapis przy każdej z nich. Tego samego dnia, w drugiej rundzie, właściciel
przyjął według propozycji także daty ChPL w DO10, DO16 (dopisaną po odpowiedzi na pytanie pomocnicze) oraz Z10–Z19 —
zdania niezgodne z ChPL (sekcja „Osobliwości zamrożone w siatkach”). W trzeciej rundzie tego dnia przyjął według
propozycji dopisane w przeglądzie PR #1321: DO17 (wariant b) i Z20–Z27; dokładne brzmienia Z20–Z27 zaakceptował
klinicznie 2026-12-17 w PR #1343. Bez propozycji zostały dwa pytania: DO9 (a) — rozstrzygnięte 2026-12-23 — i DO2 (d).
Decyzje mają propozycję wykonawcy; właściciel może ją przyjąć, zmienić albo odrzucić. Zdania o terminie oceny
rozstrzygnięto 2026-12-16: w zaleceniach Mounjaro zdanie znika (Z2), a w zaleceniach Mysimby zastępuje je brzmienie z
ChPL (Z10). Na pytanie prawne z DO2 (d) odpowiada prawnik albo właściciel.

- **DO1** — magazyn danych. Warianty M1–M3 z sekcji „Sprawa do rozstrzygnięcia przed kodem”. Propozycja: **M1**, z
  wyraźnymi potwierdzeniami: (a) wyjątek od zasady 3 planu GH — dziennik jest źródłem, lista w wizycie kopią, do czasu
  etapu 9; (b) z decyzji z 2026-11-19 zostaje część „bez zmiany sejfu”, a część „Włączenie i Zakończenie poprawia się
  w DocPro” ten plan zmienia; (c) czy i kiedy wrócić do etapu 9 (listy pacjentów liczone z dziennika) — propozycja:
  bez terminu, osobną decyzją po 8b; (d) kopia zmienia listę w zapisanej wizycie bez zachowania poprzedniej listy —
  śladem zmiany jest dziennik (R-14). DO1 można podjąć przed odpowiedzią na pytanie prawne (DO2 d): czy masa przysłana
  przez pacjenta i decyzja o kontynuacji leczenia bez wizyty wymagają wpisu jako porada z własną datą. Odpowiedź „tak”
  nie wymusza zmiany magazynu ani przenoszenia danych: M1 przyjmuje też wpisy robione w wizycie (etap 4). Zmienia
  natomiast DO2 i decyzję nr 2 (pomiar od pacjenta jako wizyta-porada), a M1 traci wtedy jedną z przewag nad M2 —
  właściciel może wrócić do tej decyzji. Gdyby odpowiedź przyszła po etapie 4, zmieni się okno „+ Kontynuacja” poza
  wizytą, a nie dane. **Przyjęta 2026-12-15 według propozycji:** M1 z potwierdzeniami (a), (b) i (d); w (c) etap 9 bez
  terminu, osobną decyzją po 8b. Punkt (d) dopisano do instrukcji EDM § 2 (pkt 28) i przy R-14.
- **DO2** — wpis poza wizytą. Propozycja: otwartej wizyty wymagają zdarzenia przebiegu (Włączenie, Zakończenie, zmiana
  leku, pierwszy wpis cyklu) oraz ich poprawki i unieważnienia. Poza wizytą zostaje tylko Kontynuacja ze źródłem
  „Pacjent”, bez zmiany leku, razem z jej „Popraw”, „Usuń”, „Cofnij” i „Przywróć” — jako zapisany wyjątek od zasady z
  2026-12-07 (R-11). Do rozstrzygnięcia także: (a) czy pomiar ze źródłem „Gabinet” znika z okna poza wizytą (propozycja:
  tak — pomiar z gabinetu to wizyta. Pomiar dopisywany po fakcie wpisuje się w nowej wizycie albo w edycji najpóźniej
  zapisanej wizyty, z wcześniejszą datą pomiaru (DO5), albo w edycji tamtej dawnej wizyty, jeżeli właściciel przyjmie
  propozycję z DO4 b); (b) czy przy masie od pacjenta wolno poza wizytą zmienić dawkę tego samego leku (tak jest dziś;
  propozycja: zostaje); (c) zdarzenie zdalne — rodzic zgłasza odstawienie leku albo lek zmienia się bez wizyty w
  gabinecie. Propozycja: rozpoczęta wizyta bez pomiarów. Inna możliwość: Zakończenie poza wizytą, ale listy pacjentów
  pokażą je dopiero po następnej wizycie; (d) pytanie prawne z instrukcji EDM § 5: czy masa przysłana przez pacjenta i
  decyzja o kontynuacji leczenia bez wizyty wymagają wpisu jako porada z własną datą; obejmuje też punkty (b) i (c).
  Odpowiada prawnik albo właściciel; wykonawca go nie rozstrzyga i nie ma tu propozycji. Reszty DO2 nie trzeba
  wstrzymywać: odpowiedź „nie” zostawia wyjątek opisany wyżej (R-11), a odpowiedź „tak” zmienia DO2 i decyzję nr 2 —
  pomiar od pacjenta trzeba by wpisywać w rozpoczętej wizycie-poradzie (sekcja „Dokumentacja medyczna (EDM)”, DO1); (e)
  „Popraw”, „Usuń”, „Cofnij” i „Przywróć” Kontynuacji ze źródłem „Gabinet” — tylko w otwartej wizycie (propozycja) czy
  poza nią jak dziś; (f) „Wybierz wersję” przy dwóch wersjach Włączenia, Zakończenia albo zmiany leku — poza wizytą jak
  dziś (propozycja, zapisany wyjątek) czy tylko w otwartej wizycie; czy wybór wersji może przywrócić unieważniony wpis
  (DO3) — propozycja: tak, jak dziś: przy dwóch równoległych wersjach lekarz sam wskazuje właściwą, także gdy jedna z
  nich jest unieważnieniem (etap 6). **Przyjęta 2026-12-16 według propozycji** we wszystkich punktach poza (d), który
  czeka na odpowiedź prawnika albo właściciela; do tego czasu działa wyjątek opisany wyżej (R-11).
- **DO3** — poprawianie i usuwanie. Dziś w dzienniku: „Usuń” bez przyczyny, z „Cofnij” i „Przywróć” (ustalenie (1) z
  2026-11-17/18, P-OTYLOSC-DZIENNIK). W GH: punkt dodany w bieżącej wizycie usuwa się, wcześniejszy dostaje
  unieważnienie z przyczyną, bez cofania (decyzja B z 2026-12-08, P-GH-UNIEWAZNIENIE). Propozycja — dwa modele wg
  rodzaju wpisu: zdarzenia przebiegu jak w GH, z jedną różnicą: zdarzenie dodane w bieżącej wizycie po usunięciu nie
  znika — zostaje na liście „Usunięte wpisy” (zasada 8), a jego usunięcie można cofnąć („Cofnij” — etap 6); zwykła
  Kontynuacja (w tym pomiar od pacjenta) jak dziś. Alternatywa — jeden model dla wszystkich wpisów: przyczyna zawsze
  wymagana, cofnięcie zawsze możliwe jako nowa wersja ze śladem. Uwaga: aplikacja nie potrafi zablokować ponownego
  dodania unieważnionego wpisu na urządzeniu ze starszą wersją ani w DocPro (do 8a) — te miejsca nie znają nowej reguły
  (etap 6). Dlatego unieważnianie włącza się dopiero wtedy, gdy wersję z etapu 6 mają wszystkie urządzenia (DO11 a);
  drogę przez DocPro — monitor i przycisk „Dodaj ponownie w DocPro →”, który zostaje do 8a także w nowej wersji Karty —
  zamyka dopiero 8a. Przyczyna poprawki pozostaje odłożona (R-03). **Przyjęta 2026-12-16 według propozycji:** dwa modele
  wg rodzaju wpisu.
- **DO4** — powiązanie wpisu z wizytą, Kosz, nieudany zapis, zapis wizyty. Wpis dziennika nie jest dziś związany z
  wizytą, nawet gdy powstaje w jej trakcie. Propozycja: (a) wpis zrobiony w otwartej wizycie dostaje jej oznaczenie, a
  sejf sprawdza przy zapisie, że ta wizyta istnieje i nie leży w Koszu; tego, że jest otwarta, a przy zdarzeniu
  przebiegu także nowa albo najpóźniej zapisana (zasada 4), oraz rodzaju wpisu pilnuje Karta; Kontynuacja ze źródłem
  „Pacjent” oznaczenia nie dostaje, także gdy wizyta jest akurat otwarta — inaczej w nowej, niezapisanej wizycie
  wymusiłaby jej zapis (zasada 5); (b) zdarzenia przebiegu tylko w nowej albo najpóźniej zapisanej wizycie, nie w
  starszej otwartej przez „Edytuj wizytę” (w GH: „w najnowszej albo nowej wizycie”). Do rozstrzygnięcia: czy w starszej
  edytowanej wizycie wolno dodać, poprawić i usunąć zwykłą Kontynuację z pomiarem tej wizyty, bez odświeżania kopii
  (propozycja: tak); (c) wpis pozostaje samodzielny — Kosz wizyty go nie usuwa, Karta ostrzega przed przeniesieniem
  takiej wizyty do Kosza i oznacza wpis „wizyta w Koszu”. W GH jest inaczej: lista punktów jest częścią zapisu wizyty,
  więc punkt dodany w wizycie idzie do Kosza razem z nią (jeżeli później zapisano już następną wizytę, ta ma własną
  kopię listy i punkt w niej zostaje), a decyzja C z 2026-12-08 mówi, że Kosz wizyty z unieważnieniem przywraca punkt, a
  notatka zostaje. Do rozstrzygnięcia: czy unieważnienie wpisu zapisane w wizycie, która trafiła do Kosza, zostaje
  (propozycja: tak — Kosz wizyty niczego w dzienniku nie cofa); co pokazuje wpis po wygaśnięciu treści Kosza (30 dni,
  R-05) — propozycja: wpis zostaje, z opisem „wizyta usunięta”; ostrzegać czy blokować Kosz (propozycja: ostrzegać); (d)
  wpis raz zapisany w dzienniku zostaje także wtedy, gdy potem nie uda się zapis listy w wizycie albo zapis wizyty;
  Karta pokazuje żółtą linię do udanego zapisu. W GH jest inaczej tylko w pierwszym przypadku: po nieudanym zapisie
  listy notatka o unieważnieniu jest cofana (decyzje O 1–8). Błąd zapisu wizyty nie cofa notatek także w GH; (e) po
  Włączeniu, Zakończeniu i zmianie leku wizyta zapisuje się od razu, bez „Zapisz zmiany” i bez „Cofnij” (jak punkt GH —
  decyzja 1 z makiety 4a, 2026-12-01). Kontynuacja z pomiarem wizyty czeka na zwykły zapis wizyty (etap 4). Alternatywa:
  zdarzenie przebiegu też czeka na „Zapisz zmiany”, a do tego czasu Karta pokazuje żółtą linię. Propozycja: od razu; (f)
  w nowej, jeszcze niezapisanej wizycie pierwszy wpis najpierw zapisuje całą wizytę razem z innymi niezapisanymi polami
  formularza — jak punkt GH (decyzja 1 z 2026-12-02). Propozycja: tak. Inna możliwość, tylko do etapu 5, czyli dla
  Kontynuacji z pomiarem wizyty: pierwszy wpis nie zapisuje wizyty. Dostaje jej oznaczenie, ale sejf nie sprawdza wtedy,
  czy ta wizyta jest w zapisach pacjenta i nie leży w Koszu; wizytę zapisuje dopiero „Zapisz zmiany” albo „Zakończ
  wizytę”. **Przyjęta 2026-12-16 według propozycji** we wszystkich punktach: (b) — tak; (c) — unieważnienie zapisane w
  wizycie z Kosza zostaje, wpis po wygaśnięciu Kosza ma opis „wizyta usunięta”, Karta ostrzega przed Koszem, nie
  blokuje; (e) — od razu; (f) — tak.
- **DO5** — pomiar w oknie wpisu w otwartej wizycie. Propozycja: masa i wzrost pochodzą z pomiaru tej wizyty (jak „Dodaj
  punkt z tej wizyty” w GH), ze źródłem „Gabinet”; ręcznie wpisuje się tylko wpis z wcześniejszą datą. Do
  rozstrzygnięcia także: (a) skąd wiek wpisu u pacjenta bez daty urodzenia (etap 5) — propozycja: pole wieku jak w
  monitorze, pokazywane tylko u takiego pacjenta; bez wieku odmowa. Inne możliwości: wiek z otwartej wizyty albo odmowa
  do czasu uzupełnienia daty urodzenia; (b) czy okno w wizycie podpowiada dawkę z ostatniego wpisu (tak robi dziś okno
  Karty), czy jej nie podstawia (tak zdecydowano 2026-09-13 dla „Uzupełnij z formularza” w monitorze) — propozycja:
  podpowiada, jak dziś w Karcie; lekarz widzi dawkę przed zapisem; (c) skąd masa i wzrost wpisu w wizycie bez pomiarów
  (zdarzenie zdalne — DO2 c). Propozycja: lekarz wpisuje ręcznie masę (i wzrost, gdy wymaga go R9) podaną przez rodzica,
  ze źródłem „Pacjent”; bez masy odmowa, jak dziś. **Przyjęta 2026-12-16 według propozycji**, także w punktach (a)–(c).
- **DO6** — Karta w oknie i klasyczna Karta. Propozycja jak w GH: nowe działania tylko w Karcie w Gabinecie. Karta w
  oknie i klasyczna Karta pokazują dane i zachowują „+ Kontynuacja” dla pomiaru od pacjenta. **Przyjęta 2026-12-16
  według propozycji.**
- **DO7** — nazwa i miejsce na liście leczeń. Propozycja: „Leczenie otyłości” jest osobną pozycją na liście leczeń i w
  oknie „Wybierz rodzaj leczenia”, z własną sekcją — jak GH. Dziś karta otyłości stoi pod treścią wybranego leczenia,
  poza listą leczeń; tak zapisano w decyzji D5 planu P-KARTA-LECZENIE (2026-11-19, blok „Monitorowanie leczenia”), więc
  potrzebne jest potwierdzenie zmiany. Ręczne epizody „Inne leczenie” o tej samej nazwie — propozycja: zostają bez
  zmian, bez automatycznego łączenia. **Przyjęta 2026-12-16 według propozycji** (zmienia D5 planu P-KARTA-LECZENIE).
- **DO8** — „Zalecenia” i podpowiedzi. Zakładka „Zalecenia” (dobór leku, uwagi kwalifikacyjne, tekst zaleceń, „Kopiuj
  zalecenia”) niczego nie zapisuje. Do wyboru: (a) wzorem GH — przy Włączeniu w Karcie lekarz widzi uwagi kwalifikacyjne
  i kopiuje tekst zaleceń (etap 7b; wymaga czytelnego źródła `obesity_therapy.js` — DO9), a zakładka w DocPro zostaje
  jako narzędzie do liczenia i kopiowania, bez zapisu dla pacjenta; (b) „Zalecenia” zostają tylko w DocPro — po
  Włączeniu w Karcie lekarz przechodzi tam po uwagi kwalifikacyjne i tekst zaleceń; mniej pracy, ale dwa miejsca przy
  jednym Włączeniu. Propozycja: (a) — tak zrobiono w GH, gdzie obliczenie dawki i „Kopiuj zalecenia” są w Karcie (etap 3
  planu GH, PR #1238; decyzje E5 5–6 to późniejsze uzupełnienia z kroku 5a). Osobno: (c) czy i kiedy zakładka
  „Zalecenia” przechodzi z DocPro do „Narzędzi klinicznych”, jak kalkulator GH w kroku 5b planu GH (decyzje D2 i E5 11;
  krok jeszcze niewykonany) — propozycja: razem z kalkulatorem GH albo po nim, osobną decyzją; (d) podpowiedź leku z
  notatek („Ustaw”) — propozycja: nie przenosić jej w dzisiejszej postaci, bo wpisuje lek wielu punktom naraz z
  pominięciem reguł cykli i dziennika; brakujący lek uzupełnia się zwykłym „Popraw” (etap 6). Raport stanu danych (etap
  1) policzy wpisy bez leku; gdyby było ich dużo, podpowiedź wejdzie do Karty jako poprawki w otwartej wizycie (etap 7).
  **Przyjęta 2026-12-16 według propozycji:** wariant (a); (c) — razem z kalkulatorem GH albo po nim, osobną decyzją; (d)
  — „Ustaw” nie przechodzi do Karty w dzisiejszej postaci. **2026-12-22:** raport nie powstaje, więc podpowiedź leku
  wejdzie tylko wtedy, gdy właściciel o nią poprosi.
- **DO9** — czytelne źródło. (a) Czy w folderze, z którego pochodzą źródła GH z 2026-07-07, są pliki otyłości
  (`obesity_therapy.js`, `obesity_therapy_monitor.js`, `obesity_response_criteria.js`, `obesity_migration_assist.js`)?
  (b) Czy dla otyłości obowiązuje to, co właściciel przyjął dla GH 2026-12-01 (D5 a–c): dowód maszynowy wystarcza,
  esbuild służy tylko do sprawdzania, czytelny plik jest wdrażany wprost? Propozycja: tak. (c) Propozycja: odtworzyć
  tylko `obesity_therapy.js`, monitora nie odtwarzać — pod warunkiem siatki testów, która wykrywa celowo wprowadzone
  zmiany (sekcja „Czytelne źródło plików otyłości”). (d) Czy narzędzie dowodu równoważności ma wejść do `tools/` z
  własnym testem? Sprawa techniczna; propozycja: tak. **2026-12-16:** (b)–(d) przyjęte według propozycji; warunek z (c),
  siatka testów wykrywająca celowe zmiany, weszła z PR #1295 (scalony 2026-12-16). **2026-12-23:** (a) —
  właściciel przysłał plik `obesity_therapy.js` z lipca; to zminifikowana wersja z 2026-07-07, którą historia repozytorium
  już ma. Zapytany, czy szukać dalej, odpowiedział: „Odtwórz z historii” — droga W2.
- **DO10** — stałe, kopie reguł i pliki. Propozycja jak D8 i D12 planu GH: katalog leków i tabele dawek przechodzą 1:1
  do plików danych z polem źródła do uzupełnienia; uwagi kwalifikacyjne (funkcje z progami) zostają w
  `obesity_therapy.js`, pod testem zamrażającym z etapu 3, do czasu czytelnego źródła; kopii (silniki kwalifikacji,
  listy leków, stałe tygodni, miejsca liczenia redukcji, kopie częstości) nie scala się bez osobnej decyzji klinicznej.
  Nowe kolumny tabeli w Karcie (etap 7) mogą na brzegach pokazać inną liczbę niż nagłówek cyklu albo „Analiza” —
  propozycja: zostawić obie i opisać różnicę w PR; ujednolicenie to osobna zmiana kliniczna. Pliki (D10 planu GH): nowy
  kod interfejsu Karty to osobny plik w paczce interfejsu wizyt. Czyste funkcje (reguły, projekcja, lustro) zostają w
  `vilda_cykle_leczenia.js`, bo woła je też monitor DocPro i pozostałe strony ładujące ten plik — to dopisywanie do
  istniejącego pliku, którego D10 nie wybrała. Propozycja: tak. Alternatywa: nowy plik w paczce, dołączony do każdej z
  tych stron. Do oceny właściciela: zdania o terminie oceny w tekście zaleceń (Mysimba, Mounjaro), które nie pochodzą z
  pliku kryteriów. Do uzupełnienia przez właściciela: daty ChPL Mysimby i Mounjaro. **Przyjęta 2026-12-16 według
  propozycji.** W pobranych z EMA plikach ChPL pole „Data zatwierdzenia tekstu” (pkt 10) jest puste — także u Wegovy i
  Saxendy. Daty ChPL — **przyjęte tego samego dnia, w drugiej rundzie, według propozycji:** jako wersję źródła zapisuje
  się datę dokumentu na stronie EMA i datę pobrania. Pytanie dotyczyło dat Mysimby i Mounjaro, a rekomendacja mówiła o
  plikach ChPL pobranych z EMA — także o plikach Wegovy i Saxendy, na których opierają się poprawki Z1, Z11–Z15 i Z17.
  Wersje dokumentów Wegovy i Saxendy przekazanych przez właściciela, zapisane w `docs/clinical/ALGORITHMS.md`, zostają
  bez zmian. W pliku danych daty Mysimby i Mounjaro wpisuje PR z tym plikiem (krok 2a etapu 3). W
  `docs/clinical/ALGORITHMS.md`, gdzie daty ChPL Mysimby i Mounjaro są dziś „do uzupełnienia”, wpisze je pierwszy PR
  oparty na tych ChPL — PR z poprawkami Z1 i Z10–Z19 albo PR z plikami danych (`AGENTS.md` § 3: wersja dokumentu i wpis
  w `ALGORITHMS.md`). Zdania o terminie oceny: właściciel 2026-12-16 zdecydował, że zdanie w zaleceniach Mounjaro znika,
  jeżeli ChPL go nie podaje — wynik sprawdzenia w sekcji „Osobliwości zamrożone w siatkach” (Z2). W zaleceniach Mysimby
  zdanie o ocenie po 16 tygodniach zastępuje brzmienie z ChPL (Z10, przyjęte 2026-12-16). Daty Mysimby i Mounjaro w
  `ALGORITHMS.md` wpisał PR #1321 (Z1–Z3, Z5, Z10–Z19).
- **DO11** — wdrożenie i wygaszanie w DocPro. (a) Potwierdzenie, że wszystkie urządzenia Gabinetu mają nową wersję —
  przed etapem 4 (wersja z etapu 1), przed włączeniem unieważniania w etapie 6 (wersja z etapu 6) i po wdrożeniu 8a
  (wersja z 8a — urządzenie bez niej dalej zapisuje w DocPro); blokady starszych wersji w aplikacji nie ma. Sprawdzenie:
  na każdym urządzeniu w Ustawieniach, na dole strony, linia „Wersja aplikacji” — numer podaje opis PR. (b) Jak długo
  DocPro przyjmuje wpisy równolegle z Kartą po etapie 5 — propozycja: co najmniej 2 tygodnie. (c) 8a: tylko do odczytu,
  z drogą cofnięcia; także samodzielny `docpro.html` i praca bez wczytanego pacjenta — bez punktów leczenia (jak D2 w
  GH). To uchyla decyzje z 2026-11-19 o skoku z Karty do DocPro. (d) 8b: najwcześniej po 2 tygodniach bez zgłoszeń i na
  słowo właściciela; co lekarz widzi w DocPro w miejscu zakładki monitora — propozycja: karta-wskazówka z „Otwórz Kartę
  pacjenta”, jaka ma być w GH po kroku 5b (decyzja E5 12; krok jeszcze niewykonany); szczegóły w makiecie; czy zostaje
  plakietka liczby punktów na przycisku „Leczenie otyłości” — propozycja: znika, bo w DocPro nie będzie już listy
  punktów; `obesity_migration_assist.js` — usunąć. (e) 35 starych adresów pliku monitora w pamięci offline: zostawić
  (nic się nie zmienia, ale nie zwalnia się miejsce na nowy plik) albo usunąć opisaną migracją. Propozycja: zostawić,
  jak w GH (`AGENTS.md` § 6). **Przyjęta 2026-12-16 według propozycji** w punktach (b)–(e); punkt (a) to potwierdzenia
  właściciela w trzech momentach wdrożenia.
  **2026-12-29 właściciel potwierdził stan docelowy: „tak, w DocPro zostają tylko „Zalecenia” bez zapisu”** (pytanie zadane, bo
  docelowo w DocPro ma nie być głównego formularza). „Zalecenia” przy Włączeniu wchodzą też do Karty (etap 7b). Gdy
  formularz DocPro zniknie, „Zalecenia” dostaną własne pola na dane pacjenta — do makiety w tamtej pracy. Terminy 8a i 8b bez zmian.
- **DO12** — kolejność prac: czy otyłość idzie równolegle z etapem 5b GH i czy bisfosfoniany czekają do 8a tego planu
  (propozycja: tak w obu sprawach). **Przyjęta 2026-12-15:** tak w obu sprawach.
- **DO13** — kolejność wpisów z tą samą datą (zmiana kliniczna). Cel: przy zmianie leku jednego dnia najpierw kończy
  się stary lek, potem zaczyna nowy. Dziś kolejność takich wpisów zależy od kolejności notatek, a po zmianie leku
  jednego dnia pacjent może zniknąć z list „aktualnie leczeni” (U2). Sama reguła „Zakończenie przed Włączeniem, dalej
  wg chwili zapisu” nie wystarcza — reguły cykli przyjmują dziś także układy, które ona psuje (tabela „Przypadki do
  DO13” pod listą decyzji). Warianty: (A) reguła wg rodzaju wpisu i stanu leczenia przed tą datą. Gdy trwa cykl: jego
  Kontynuacje, jego Zakończenie, potem Włączenie, Kontynuacje i Zakończenie nowego cyklu. Gdy nie trwa: Włączenie,
  Kontynuacje, Zakończenie. Kontynuacja z dnia zmiany leku należy do cyklu swojego leku, a gdy leku nie da się
  rozpoznać albo oba cykle mają ten sam lek (Zakończenie i ponowne Włączenie tego samego leku jednego dnia) — wg
  chwili zapisu względem nowego Włączenia. (B) Miejsce wybrane przez reguły cykli przy zapisie zostaje we wpisie jako
  dodatkowe pole; wpisy bez pola idą regułą A. (C) Kolejność zostaje, a zmianę leku jednego dnia zapisuje jedno
  działanie. Propozycja: A, z testem całej tabeli. B wymaga nowego pola we wpisie i działa tylko dla wpisów zapisanych
  po zmianie — wszystkie dzisiejsze i tak idą regułą A. C nie zmienia kolejności wpisów już zapisanych, więc usterka
  U2 u nich zostaje. Wersje przeniesione z dawnych punktów nie mają chwili zapisu — PR ustala dla nich kryterium
  zastępcze (kolejność dawnej listy). Reguła A nie odróżni cyklu bez Włączenia zaczętego świadomie w dniu Zakończenia;
  to umie tylko wariant B. Skutek dla zapisanych danych: podział na cykle istniejących wpisów może się zmienić
  (raport z etapu 1 miał policzyć takich pacjentów; od 2026-12-22 nie powstaje). To zmienia zasadę remisów z projektu cykli z 2026-09-30
  (R3, „remisy w kolejności tablicy”); wynik przypadku CY-8 zostaje. Jeżeli właściciel nie przyjmie żadnego wariantu:
  kolejność wpisów z jednego dnia dalej zależy od kolejności notatek (U2 zostaje), a zmiana leku jednego dnia w Karcie
  (etap 5) wymaga innej reguły — to też zmiana kliniczna. Wymaga akceptacji klinicznej właściciela. **2026-12-15
  właściciel wybrał wariant A.** Akceptację kliniczną samej reguły (`AGENTS.md` § 3 pkt 7) da przy PR 2 etapu 1
  (punkt 7) — na tabeli przypadków „wejście → wynik”. Warunek „po wyniku raportu stanu danych” odpadł 2026-12-22 (DO14 a).
- **DO14** — istniejące dane. Numery punktów etapu 1 w tekście sprzed 2026-12-22: 1 raport, 2 lustro, 3 powtórki,
  4 kolejność, 5 usunięta notatka i przejęcie; dzisiejsze są w etapie 1. (a) Czy uruchomić raport stanu danych na własnym urządzeniu (etap 1, punkt 1; forma:
  pozycja w Ustawieniach, wynik to tabela liczb) — przed wdrożeniem reguły kolejności (etap 1, punkt 4) i przed etapem
  4. Tak: przed etapem 4 wiadomo, ilu pacjentów ma zdublowane wpisy albo niezgodność po zmianie leku. Nie: etap 4
  rusza bez tej wiedzy, a powtórki wychodzą pojedynczo w Kartach (etap 1, punkt 3); reguła kolejności (DO13) wchodzi
  wtedy bez liczby pacjentów, u których zmieni podział na cykle. (b) Kto zatwierdza sposób naprawy znalezionych
  powtórek. (c) Punkt widoczny tylko jako kopia, którego notatek nie ma (np. zapis wizyty dotarł z innego urządzenia bez
  notatek dziennika — usterka U1; Karta pokazuje taki punkt z dopiskiem, że czeka na notatki z innego urządzenia — etap
  1, punkt 2): czy lekarz może go przejąć jako nowy wpis (etap 1, punkt 5), czy zostaje tylko do odczytu. Przejęcie:
  punkt staje się zwykłym wpisem dziennika z dzisiejszą chwilą zapisu i można go poprawiać; punkt będący Włączeniem albo
  Zakończeniem — tylko w otwartej wizycie, od etapu 6. Tylko do odczytu: zostaje widoczny z dopiskiem i liczy się do
  oceny jak dziś, ale nie da się go poprawić ani unieważnić. (d) Dawne punkty bez masy albo rodzaju: zostają tylko do
  odczytu, czy lekarz ma je uzupełnić albo unieważnić. Dziś punkt bez masy nie jest przenoszony do dziennika — zostaje w
  liście wizyty i pokazuje się jako dawny punkt; punkt o nieznanym rodzaju nie pokazuje się w projekcji. (e) Stan
  „wersję usunięto” — notatkę z wersją wpisu usunięto poza dziennikiem, np. w starszej wersji aplikacji, która pokazuje
  ją jak zwykłą notatkę (usterka U5; etap 1, punkt 5): jaką treść wpisu biorą wtedy cykle, ocena wg ChPL, „Postępy” i
  kopia. Osobna sprawa to trwały zapis tego stanu (etap 1, punkt 5; znacznik usunięcia sejf kasuje po 365 dniach): byłby
  to nowy zapis w danych pacjenta, więc poza otwartą wizytą wymaga decyzji właściciela (instrukcja EDM § 2 pkt 1).
  Sposób zapisu przedstawi do akceptacji PR punktu 5 etapu 1. Propozycja: (a) tak; (b) właściciel, przypadek po
  przypadku w Karcie, bez naprawy automatycznej; (c) lekarz może go przejąć jako nowy wpis; (d) zostają tylko do
  odczytu, a kopia przepisuje je bez zmian (etap 4); (e) poprzednia zachowana wersja, a ocena wg ChPL jest wstrzymana
  jak przy konflikcie dwóch wersji (ustalenie (2) z 2026-11-17/18). **2026-12-15 przyjęto punkt (a), według
  propozycji:** raport stanu danych w Ustawieniach, wynik to tabela liczb; właściciel uruchamia go przed regułą
  kolejności (etap 1, punkt 4) i przed etapem 4. **2026-12-16 przyjęto punkty (b)–(e) według propozycji.**
  **2026-12-22 właściciel zmienił punkty (a)–(c):** „tak, zrób to automatycznie, bez raportu”.
  (a) Raport nie powstaje; odpadają oba warunki, które na nim
  wisiały (reguła kolejności i etap 4). (b) Powtórki łączą się same przy odczycie, bez usuwania danych; do lekarza trafia
  tylko wpis o dwóch różnych treściach („Wybierz wersję”). (c) Punkt bez notatek działa jak zwykły wpis, więc nie ma
  osobnego przejęcia ani dopisku „czeka na notatki”. (d) i (e) bez zmian; sposób wykonania (e) — etap 1, punkt 4.
- **DO15** — słownik i sposób pokazania powodu. W otyłości dziś: „wpis”, „Popraw”, „Usuń”. W GH: „punkt”, „Edytuj”,
  „Unieważnij punkt”, przyczyny „Wpis omyłkowy”, „Punkt zdublowany”, „Inna przyczyna”. Propozycja: w otyłości zostaje
  „wpis”; nazwy przycisków, przyczyn i teksty odmowy są ujednolicone z GH tam, gdzie znaczą to samo. Powód nieaktywnego
  przycisku: (a) stały tekst pod przyciskiem — jak w decyzji z 2026-11-19 (P-OTYLOSC-SKOK), bo dymka nie widać na
  telefonie; (b) dymek jak w GH (decyzja F z 2026-12-08) — mniej tekstu na ekranie, ale zmienia tamtą decyzję.
  Propozycja: (a). Rozstrzygnięcie w makietach etapów 1 (od 2026-12-22: zdanie o dwóch wersjach, „Połączone powtórki”,
  powód przy „Przywróć”), 5, 6 i 8a (belka, powody nieaktywnych działań, nowe teksty odsyłające). **Przyjęta 2026-12-16
  według propozycji:** „wpis”, nazwy ujednolicone z GH, wariant (a).
- **DO16** — aktualność list pacjentów (dopisana 2026-12-16). Właściciel odpowiedział na pytanie pomocnicze, że listy
  „Leczenie otyłości: aktualnie leczeni / lek X” muszą być aktualne od razu. Plan wiązał taką odpowiedź z powrotem do
  DO1 (c), czyli do etapu 9. Po decyzjach z 2026-12-16 zwykła droga daje jednak listy aktualne od razu: Włączenie,
  Zakończenie i zmiana leku powstają tylko w nowej albo najpóźniej zapisanej wizycie (DO4 b) i zapisują ją od razu
  (DO4 e), a listy czytają właśnie najpóźniej zapisaną wizytę. Pomiar od pacjenta poza wizytą nie zmienia przynależności
  do tych list. Nieaktualne listy zostają w przypadkach wyjątkowych, które Karta pokazuje żółtą linią: nieudany zapis
  wizyty (DO4 d), Kosz wizyty i „Przywróć tę wersję” (U4), zapis z urządzenia bez cudzych notatek (U1), zapis innej
  wizyty po pierwszym zapisie rozpoczętej wizyty (etap 4), „Wybierz wersję” poza wizytą, która może zmienić rodzaj albo
  lek wpisu, usunąć go albo przywrócić (DO2 f), a do 8a także zmiany z monitora DocPro (R-13). Propozycja: etap 9 bez
  zmiany terminu (DO1 c), a w etapie 5 test, że po Włączeniu, Zakończeniu i zmianie leku w Karcie listy pokazują zmianę
  od razu. Listy zmieniają też działania z etapu 6: poprawka zmieniająca przebieg, usunięcie zdarzenia przebiegu,
  cofnięcie tego usunięcia i unieważnienie. DO4 (e) i etap 5 mówią o zapisie wizyty od razu tylko przy nowym wpisie, a
  uzasadnienie M1 wiąże go z granicą `zmianaPrzebiegu`, która obejmuje też poprawki i usunięcia; propozycja: etap 6 mówi
  wprost, że po tych działaniach wizyta zapisuje się od razu, z tym samym testem list — inaczej listy czekają na „Zapisz
  zmiany” albo „Zakończ wizytę”, a do tego czasu Karta pokazuje żółtą linię; jeżeli żółta linia będzie się pojawiać w
  praktyce, właściciel wraca do etapu 9 wcześniej. Alternatywa: etap 9 zaraz po 8b albo wcześniej — wymaga zmiany sejfu
  i decyzji z 2026-11-19. **Przyjęta 2026-12-16, w drugiej rundzie, według propozycji:** etap 9 bez zmiany terminu
  (DO1 c); w etapie 6 wizyta zapisuje się od razu także po poprawce zmieniającej przebieg, usunięciu zdarzenia
  przebiegu, cofnięciu tego usunięcia i unieważnieniu; w etapach 5 i 6 test, że listy pokazują zmianę od razu.
- **DO17** — werdykt Mysimby w Karcie między 16. tygodniem a rokiem (dopisana 2026-12-16, przegląd PR #1321). Od 16.
  tygodnia Karta ocenia ostatni pomiar względem Włączenia progiem 5% z nakazem odstawienia („Odpowiedź niewystarczająca
  — wg ChPL odstawić i ponownie ocenić”; od P-OTYLOSC-WIEK-WLACZENIA „Odpowiedź niewystarczająca — wg ChPL
  odstawić”). Po roku to reguła z ChPL pkt 4.2 w brzmieniu przyjętym w PR #1321 („nie
  utrzymano utraty”). Werdykt zapada jednak także między 16. tygodniem a rokiem u pacjenta, który próg po 16 tygodniach
  spełnił, a potem przybrał; ChPL przewiduje w tym okresie weryfikację raz w roku, nie nakaz odstawienia. To działanie
  sprzed PR #1321, przez ten PR niezmienione (sprawdzone na module przed zmianą i po niej: 16 tyg./−6% → pass; 20, 30 i
  52 tyg./−4% → fail-stop). (a) Zostawić. (b) Między 16. tygodniem a rokiem werdykt informacyjny (np. „kolejna
  weryfikacja wg ChPL po roku leczenia”), gdy pierwszy pomiar od 16. tygodnia spełnił próg; twardy werdykt, gdy ten
  pomiar progu nie spełnił, i od roku leczenia — osobny PR kliniczny z tabelą przypadków (`AGENTS.md` § 3). Propozycja:
  (b). **Decyzja właściciela 2026-12-16:** (b), według propozycji; dokładne brzmienie werdyktu informacyjnego i tabela
  przypadków — do akceptacji w osobnym PR klinicznym DO17. Do jego scalenia Karta działa jak dotąd, także po scaleniu PR
  #1321.

Przypadki do DO13 — wpisy z jedną datą (sprawdzone na funkcjach `sprawdz` i `podziel` produkcyjnego modułu, na
fikcyjnych punktach):

| Wpisy z jedną datą | Podział przyjęty przy zapisie | Co dałaby sama reguła „Zakończenie przed Włączeniem, dalej wg chwili zapisu” |
|---|---|---|
| trwa cykl; Zakończenie, potem Włączenie nowego leku | dwa cykle, Zakończenie pierwsze | to samo |
| nie trwa cykl; Włączenie, potem Zakończenie | jeden cykl jednodniowy | Zakończenie bez wizyt i nowy cykl |
| cykl bez Włączenia; Włączenie dopisane z datą Kontynuacji | Włączenie przed Kontynuacją | Włączenie nie pierwsze |
| trwa cykl; Kontynuacja dopisana z datą Zakończenia | Kontynuacja przed Zakończeniem | nowy cykl bez Włączenia |

Wariant A daje w każdym z czterech wierszy wynik z kolumny „Podział przyjęty przy zapisie” (sonda na kodzie reguł
cykli, poza przeglądarką). Trzecia kolumna pokazuje, dlaczego prostsza reguła nie wystarcza.

**Uzupełnienie wariantu A z recenzji 2026-12-22 (wejście do PR 2 etapu 1).** Reguła sprawdzona na 28 002 układach
wpisów, które przyjmuje dzisiejsze sprawdzanie: 22 434 naprawia, 5 180 zostaje bez zmian, a 388 dzieli źle tak samo jak
dzisiejsza, ale każdy z nich z ostrzeżeniem o niezgodności. Do PR wchodzą jeszcze:

- *Dzień bez trwającego cyklu.* Gdy tego dnia jest Zakończenie i Włączenie, Zakończenie stoi pierwsze, jeżeli ma inną
  rozpoznaną substancję albo zapisano je wcześniej. W pozostałych przypadkach: Włączenie, Kontynuacje, Zakończenie. Bez tego
  samotne Zakończenie ze starej listy zamykałoby cykl, który dopiero się zaczyna (przypadek K-8).
- *Dwa pomiary jednego dnia — decyzja kliniczna właściciela.* Pomiar od pacjenta stoi przed pomiarem z gabinetu, więc
  ocenę liczy gabinet; przy tym samym źródle ostatni jest wpis zapisany później. Propozycja: tak. Od tego zależy wynik
  w przypadku K-5: −5,2% (wystarczająca) albo −4,6% (niewystarczająca).
- *Ta sama kolejność przy zapisie i odczycie.* Reguły cykli (`sprawdz`) biorą układ z tej samej funkcji, w tym samym PR.
  Inaczej część poprawek czytałaby się inaczej, niż pokazał ekran zapisu.
- *Sygnał dla lekarza*, gdy z dwóch urządzeń przyszły dwa Włączenia albo dwa Zakończenia z jedną datą (makieta).
- *Zakończenie dopisane z podpowiedzi banera* („Dopisz Zakończenie przed …”), żeby rozdzielić powtórzone Włączenie: po
  połączeniu powtórek jest zbędne i z regułą A dałoby cykl bez Włączenia. PR 2 musi je rozpoznać i poprosić o usunięcie.
- *Chwila zapisu z identyfikatora*: zdejmuje się wszystkie przedrostki `otylm-…-`, nie tylko pierwszy.
- `ALGORITHMS.md`: znane granice P-OTYLOSC-CYKLE (Włączenie przed Zakończeniem jednego dnia) i D5 z 2026-09-30.

Przypadki do akceptacji w PR 2 (dorosły 170 cm, dane fikcyjne; W — Włączenie, K — Kontynuacja, Z — Zakończenie; masy
w kg). Tabelę trzeba powtórzyć na końcowym kodzie.

| | Wejście | Dziś | Z regułą |
|---|---|---|---|
| K-1 | W 01.10.2025 112 Wegovy, K 07.01 106; 08.04 Z 104 Wegovy i W 104 Saxenda; K 12.08 99 | cykl bez Włączenia, ocena niedostępna | od 104: −4,8%, niewystarczająca |
| K-2 | to samo, ale Saxenda zakończona i włączona jednego dnia; K 12.08 98,5 | cykl bez Włączenia, ocena niedostępna | od 104: −5,3%, wystarczająca |
| K-3 | W 112, K 106; 08.04 K 104,4 i Z 104 | „aktywne”, na liście „aktualnie leczeni” | „zakończone”, −7,1%, na żadnej liście |
| K-4 | W 112 Wegovy, K 106; 08.04 K 104,4 bez leku, Z 104 Wegovy, W 104 Saxenda; K 12.08 98,5 | cykl bez Włączenia, ocena niedostępna | od 104: −5,3%, wystarczająca |
| K-5 | W 06.04 100, K 08.06 97; 10.08 gabinet 94,8 i dom 95,4 | −5,2% albo −4,6%, zależnie od kolejności zapisu | −5,2%, wystarczająca (liczy się gabinet) |
| K-6 | 10.08 K 98,4 (literówka), potem K 94,8, oba z gabinetu | −1,6%, niewystarczająca | −5,2%, wystarczająca |
| K-7 | 06.04 W 100 i K 99,6 z domu; K 10.08 94 | „zapis wymaga uporządkowania” | −6,0%, wystarczająca |
| K-8 | dawna lista: 08.04 Z 104 Wegovy i W 104 Saxenda; K 12.08 98,5 | −5,3%, wystarczająca | bez zmian |

Pytania pomocnicze (nie są decyzjami, ale zmieniają wagę ryzyk):

- Czy masy od rodziców wpisywane są zwykle na telefonie, a wizyty prowadzone na komputerze? Od tego zależy, jak często
  dochodzi do pracy na dwóch urządzeniach. **Odpowiedź właściciela 2026-12-16:** różnie, najczęściej na komputerze.
  Praca na dwóch urządzeniach zdarza się więc rzadziej; testy kilku urządzeń z etapu 1 zostają.
- Jak aktualne muszą być listy „Leczenie otyłości: aktualnie leczeni / lek X” — czy służą na przykład do recept? Jeżeli
  muszą być aktualne od razu, właściwą drogą jest etap 9, a nie M2 — wtedy trzeba wrócić do DO1 (c), gdzie 2026-12-15
  przyjęto etap 9 bez terminu, osobną decyzją po 8b. **Odpowiedź właściciela 2026-12-16:** tak, muszą być aktualne od
  razu — DO16, przyjęta tego samego dnia według propozycji.
- Czy u któregoś pacjenta po zmianie leku jednego dnia Karta pokazuje dziś „Zapis wymaga uporządkowania”? To
  potwierdziłoby usterkę U2. Sprawdzić może tylko właściciel. **Odpowiedź właściciela 2026-12-16:** takiego przypadku
  jeszcze nie było. U2 nie jest więc potwierdzona w danych; reguła kolejności (DO13, wariant A) zostaje. (Raport, który
  miał policzyć takich pacjentów, nie powstaje — 2026-12-22.)

## Rozstrzygnięcia wykonawcy (do przeglądu właściciela)

- Numeracja decyzji DO1–DO16, żeby nie myliły się z D1–D12 planu GH, D1–D8 projektu cykli i D1–D5 planu
  P-KARTA-LECZENIE. Warianty magazynu mają oznaczenia M1–M3, drogi czytelnego źródła — W1–W3.
- Kolejność etapów: najpierw uszczelnienie odczytu (etap 1), potem pierwszy zapis lustra z Karty na najprostszym
  wpisie (etap 4), dopiero potem zdarzenia przebiegu (etap 5).
- Etap 2 obejmuje czytelny moduł Karty; treść karty otyłości i `vilda_auth_ui.js` zostają bez zmian.
- Gospodarz sekcji „Leczenie” dostaje ogólne gniazdo dla nowych modułów; sekcja GH nie jest przepisywana.
- Monitora DocPro nie odtwarza się do czytelnego źródła; logika potrzebna w Karcie powstaje od nowa z testami
  różnicowymi — przyjęte 2026-12-16 (DO9 c).
- Nowy kod interfejsu Karty dla otyłości to osobny plik w paczce interfejsu wizyt, ładowany na żądanie. Czyste funkcje
  (reguły, projekcja, lustro) zostają w ładowanym już `vilda_cykle_leczenia.js` — przyjęte 2026-12-16 (DO10).
- Nowe pola (oznaczenie wizyty, przyczyna unieważnienia) są polami wersji w metadanych notatki, a nie polami wpisu (etap
  4) — propozycja wykonawcy z etapu 4 („Zgodność wstecz nowych pól”); pytanie DO4 z 2026-12-16 tego nie obejmowało, więc
  do potwierdzenia w PR etapu 4.
- Automatyczny zapis wizyty po zdarzeniu przebiegu to kopia wzorca GH z przeniesionymi testami; wspólny moduł dopiero po
  5b GH. Sam zapis od razu — przyjęty 2026-12-16 (DO4 e); tego samego dnia rozszerzony na poprawkę zmieniającą przebieg,
  usunięcie, cofnięcie usunięcia i unieważnienie (DO16).
- „Postępy”, siatki, „Status”, werdykty Karty i statystyki czytają projekcję. Jej kształt się nie zmienia, ale wyniki
  mogą zmienić porządek wpisów (etap 1, punkty 1–4) i reguła kolejności z DO13 (etap 1, punkt 7). Trajektoria na
  stronach wzrostu i porównanie kliniczne wizyt czytają listę z wizyty — dotyka ich etap 4 (lustro).
- Etap 9 jest kierunkiem bez terminu, do osobnej decyzji po 8b — przyjęto 2026-12-15 (DO1 c); DO16 (2026-12-16)
  zostawiła ten termin bez zmiany. Bisfosfoniany są poza etapami tego planu i czekają do 8a — przyjęto 2026-12-15
  (DO12).
- Etap 7b („Zalecenia” w Karcie) dopisano po drugim przeglądzie, wzorem GH; wchodzi, bo DO8 (wariant a) przyjęto
  2026-12-16.
- Spis obliczeń i klasyfikacja testów są w repozytorium jako załączniki tego planu (w GH zostały poza nim).

## Odrzucone warianty

1. M2 (wszystko w wizycie) i M3 (rozłączne role magazynów) — sekcja „Sprawa do rozstrzygnięcia przed kodem”.
2. „Porada zdalna” dla każdej masy od pacjenta — odłożona do odpowiedzi na pytanie prawne (instrukcja EDM § 5):
   zmienia decyzję nr 2 i najczęstszą czynność lekarza, więc bez odpowiedzi „tak” plan jej nie wybiera. Wizyta bez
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
   bez decyzji lekarza. (Łączenie powtórek przy odczycie, przyjęte 2026-12-22, niczego nie usuwa ani nie zapisuje.)

## Materiały analizy

Plan powstał w pięciu krokach (wszystkie wykonał wykonawca w sesji roboczej; „osobna” analiza to osobne przejście tej
samej pracy z innego punktu widzenia, nie opinia innej osoby):

1. dziesięć równoległych analiz kodu (wzorzec GH, funkcje DocPro, dane, Karta dziś, moduł GH jako wzorzec kodu,
   konsumenci danych, wizyta i EDM, testy i CI, czytelne źródła, reguły kliniczne);
2. trzy osobno opracowane warianty magazynu, cztery sondy (zapis wizyty z Gabinetu, Kosz i wiązanie notatek z wizytą,
   przełącznik „tylko do odczytu”, braki Karty wobec monitora) i trzy osobne oceny wariantów;
3. osiem osobnych weryfikacji twierdzeń pierwszego szkicu w kodzie, dokumentach i historii git: 615 sprawdzonych
   twierdzeń, 125 uwag — naniesione;
4. przegląd drugiej wersji: pięć osobnych analiz (dane i usterki, etapy i źródła, EDM i decyzje, spójność, kompletność
   i czytelność), a każdą uwagę sprawdziła potem z kodem osobna weryfikacja. Z 92 uwag 59 potwierdzono, 32
   potwierdzono częściowo, 1 odrzucono; potwierdzone naniesiono w tej wersji. Po tym przeglądzie doszły m.in.: etap
   7b, wpisy R-14 i R-15, tabela przypadków do DO13 oraz punkty DO2 (e)–(f), DO4 (e)–(f) i DO14 (e).
5. końcowa kontrola wersji po przeglądzie: pięć osobnych kontroli (naniesienie uwag z przeglądu — trzy przejścia,
   fakty nowych treści, spójność całości), każda uwaga sprawdzona potem z kodem osobną weryfikacją. Z 86 uwag 58
   potwierdzono, 28 potwierdzono częściowo, żadnej nie odrzucono; uwagi dotyczące tego samego miejsca scalono i
   naniesiono w tej wersji. Doszły m.in.: przejęcie punktu lustra w etapie 6, dwa kroki unieważniania w etapie 6,
   ostrzeżenie „poza ChPL” w etapie 7b, poprawka strażnika „Zaleceń” w 8a, teksty `vilda_auth_ui.js` w 8b, DO5 (c) i
   propozycje w DO2 (f), DO7 i DO11 (d). Ustalenia z sond kontroli i weryfikacji (drugi zapis rozpoczętej wizyty, data
   notatki a `visitContext`, wariant A reguły kolejności) pochodzą z kodu uruchomionego poza przeglądarką. Reguły A
   nie ma jeszcze w aplikacji: sonda układa wpisy według jej opisu w DO13, a podział na cykle liczy kod reguł cykli z
   aplikacji. Naniesioną zmianę sprawdziły jeszcze dwa osobne przejścia z weryfikacją (fakty scalonych tekstów,
   spójność): 16 uwag, 9 potwierdzonych, 6 częściowo, 1 odrzucona — naniesione.

Skrypty pomiarów i sond powstały w sesji roboczej i nie są w repozytorium. Sposób pomiaru mają liczby w tabeli „Stan
dzisiejszy”; wartości z „ok.” to szacunki. Testy kilku urządzeń z sond mają wejść do repozytorium w etapie 1.

## Czego nie sprawdzono

- W przeglądarce uruchomiono prototyp przełącznika z 8a, a 2026-12-22 — monitor i Kartę w powłoce `app.html` w
  przypadkach z PR 1 etapu 1 (Chromium). Pozostałe zachowanie monitora, Karty i strażnika opisano z kodu i z treści
  testów.
- Zachowania na prawdziwym telefonie (WebKit).
- Prawdziwych danych: czy usterki U1 i U2 już wystąpiły i ile notatek mają karty. Od 2026-12-22 nie jest to warunkiem
  żadnego etapu (DO14 a).
- Synchronizacji między prawdziwymi urządzeniami. Scenariusze kilku urządzeń zmierzono na produkcyjnym kodzie sejfu
  uruchomionym poza przeglądarką, na pełnej synchronizacji; U1 odtworzono też na drodze pojedynczych zdarzeń. Nie
  wiadomo, którą drogą synchronizują się urządzenia właściciela ani jak często zdarzenie notatki nie dociera.
- Czy starsza wersja aplikacji i synchronizacja zachowują oznaczenie wizyty (`visitContext`) na notatce.
- Zachowania wskaźnika niezapisanych zmian po wstawieniu projekcji przy otwarciu wizyty (propozycja z etapu 4).
- Wizyty bez pomiarów (zdarzenie zdalne) w „Statusie”, na Starcie i w porównaniu wizyt.
- Co dzieje się z wpisami dziennika przy „Usuń pacjenta”, w Koszu kartoteki i po wygaśnięciu znaczników usunięcia
  notatek. „Scal pacjentów” przenosi notatki do karty docelowej (z kodu).
- Kiedy u właściciela strażnik DocPro nie działa (wyłączony przełącznik nowego Gabinetu) — do sprawdzenia przed 8a
  (warunek wejścia).
- Jak zdanie instrukcji EDM § 2 pkt 10 („poprawka powstaje … jako nowa wersja zapisu”) ma się do pomiaru, że „Edytuj
  wizytę” zapisuje w tym samym wierszu z wyższą rewizją. Zapisane jako R-14 w liście rozbieżności; do wyjaśnienia z
  właścicielem poza tym planem.
- W przeglądarce: czy sejf wymaga zgodności daty notatki z dniem wizyty w `visitContext` — sonda na kodzie sejfu
  pokazała, że nie wymaga (Kontynuacja z wcześniejszą datą pomiaru wpisana w otwartej wizycie — etap 4; Włączenie z
  datą wsteczną — etap 5).
- Która lista wygrywa przy zapisie otwartej wizyty z DocPro po wpisie zrobionym w Karcie, gdy monitora już nie ma
  (8b).
- Czy i kiedy werdykt trajektorii na stronach wzrostu zmieni się po etapie 4 (lustro w ładunku wizyty).
- Drogi „poprawka wpisu wycofanego ożywia wpis” w przeglądarce — pokazała ją sonda na module (etap 6).
- Ile plików testów przeglądarkowych steruje monitorem: lista z sondy ma 14, wyszukiwanie po selektorach daje 17.
- Jak lekarz zakłada wizytę z wcześniejszą datą — przykład przy „najpóźniej zapisanej wizycie” opiera się na
  `docs/PATIENT_VISITS.md`.
- Skąd „Zalecenia” w Karcie wezmą wiek, masę i wzrost i czy da to ten sam tekst co zakładka DocPro (etap 7b) — nie
  porównano.
- Merytoryki progów — nie porównywano ich z ChPL w całości. Tabelę dawek porównano 2026-12-23 (krok 2a etapu 3). Zdania „Zaleceń dla pacjenta” i „Informacji
  dodatkowych” porównano z ChPL 2026-12-16 (sekcja „Osobliwości zamrożone w siatkach”: Z1, Z2 i Z10–Z19).
- Monitora bisfosfonianów.
- Czasu pracy. Szacunek autora wariantu M1: 40–50% pracy GH, 12–18 PR; niepoparty pomiarem.
- Pomiarów zapisu wizyty nie powtórzono po #1289 (`404d8c1d`, tożsamość wizyty przy zapisie); sprawdzono tylko, że
  cytowane wiersze kodu mają tę samą treść.

## Załącznik A — spis obliczeń i reguł modułu DocPro (52 pozycje)

Z = tylko w zminifikowanym kodzie, C = czytelna część pliku, D = delegowane do innego modułu (nr 15, 20, 24 —
czytelnego; nr 9 — do zminifikowanej linii `obesity_response_criteria.js`). Nazwy funkcji to krótkie nazwy z
artefaktu. Od 2026-12-23 `obesity_therapy.js` jest w całości czytelny, więc oznaczenia Z przy nim (wiersze 1–12)
opisują stan sprzed kroku 2b; dzisiejsze nazwy funkcji podaje tabela w `docs/ZRODLA_ARTEFAKTOW.md`. Spis wykonano jednym przejściem. Drugie, osobne przejście potwierdziło nazwy funkcji, pliki i sumy, a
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
| 16 | Płeć z formularza albo z sejfu; po zmianie płci w formularzu głównym zapamiętana płeć = płeć z formularza i tabela rysuje się od nowa (M6) | `ot`, `U`, nasłuch w `j` | Z |
| 17 | Odczyt i sprawdzanie dat | `H`, `K`, `A` | Z, kopia |
| 18 | Wiek w miesiącach, zapis „X l. Y mies.” | `D`, `ct` | Z, kopia |
| 19 | Sprawdzenie pól przy dodaniu (masa, wiek, wzrost, dawka bez leku — M12, data z przyszłości; bez modułu cykli także Włączenie bez daty) | `vt`, `Lkbrak` | Z, wzrost częściowo C (`Hc`, `Hw`) |
| 20 | Reguły cykli przy dodaniu, edycji, usunięciu | `Ck` | D → `VildaCykleLeczenia.sprawdz` |
| 21–22 | Edycja z zachowaniem identyfikatora, przeliczenie BMI, ostrzeżenia (pytania przed zapisem poprawki z 2026-09-13 — etap 6) | `Ed`, `Eb` | Z, częściowo C i D (`Hw`, `sprawdz`) |
| 23 | Kolejność punktów: po dacie, inaczej po wieku | `l`, `Eo` | Z, kopia `uporzadkuj` |
| 24 | Podział na cykle | `l` | D → `podziel` |
| 25–27 | Redukcja masy i BMI w % od Włączenia cyklu, a w cyklu bez Włączenia — od jego 1. punktu; wynik cyklu (zmiana masy od punktu odniesienia do ostatniego punktu) | `CyW`, `CyC` | Z |
| 28–29 | Czas cyklu; przerwa między cyklami | `CyC`, `CyG` | Z |
| 30 | Podpowiedź braku Włączenia | `l` | Z |
| 31–32 | Baner porządkowania wg kodów niezgodności; przydział wpisu do cyklu na żywo | `CyB`, `CyS` | Z, częściowo D |
| 33–36 | Lek z ostatniego punktu, który ma lek (`Eo`); dopasowanie listy do leku punktu i lek do zapisu przy edycji i „Dodaj ponownie” (`Eg`, `Eh`; od P-OTYLOSC-MONITOR-LEK także powrót wyboru sprzed edycji, lek spoza listy i wiersz pod listą leków, który mówi, co się zapisze, `Lk…`); przypisanie leku punktom bez leku (`AssignDrug`); tekst listy „– wybierz –” liczony jak brak leku (`f`) | `Eo`, `Eg`, `Eh`, `AssignDrug`, `f` | Z |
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

Przeglądarkowe (`tests/e2e`, 66 plików w chwili klasyfikacji). 2026-12-30 właściciel polecił usunąć jak najwięcej testów
przeglądarkowych leczenia otyłości. Usunięto 46 plików, także część wymienionych niżej. Spis: `docs/clinical/ALGORITHMS.md`,
P-OTYLOSC-MNIEJ-TESTOW.

| Grupa | Pliki | Klasyfikacja |
|---|---|---|
| Monitor DocPro (8) | `otylosc-cykle-rata-1`, `-rata-2`, `-rata-4`, `-rata-4-modul`, `otylosc-edycja-punktu`, `otylosc-dziennik-monitor`, `home-docpro-readonly`, `docpro-blokada-przed-odtworzeniem` | PK, potem WY; w 8a tryb edycji przełącznikiem testowym |
| Monitor i Karta w jednym pliku (4) | `otylosc-dawka`, `otylosc-wzrost-etap-1`, `-mobile`, `karta-otylosc-bez-punktu-wlaczenia` | podzielić: część monitora PK / WY, część Karty BZ |
| Skok Karta → DocPro (3 pliki w całości) | `otylosc-skok-docpro`, `otylosc-skok-lifetime`, `home-workspace-b1-obesity-point` | w 8a w trybie edycji przełącznikiem testowym; WY w 8b; do tego po jednym teście w `cel-wlasny-zapis` i `sesja-bez-cudzych-danych` |
| „Zalecenia” i kwalifikacja (2) | `otylosc-kryteria-chpl`, `farmakoterapia-modul` | BZ; rozbudowa w etapie 7b |
| Klasyczna Karta — panel i ocena (9) | `karta-leczenie`, `-mobile`, `-etap2`, `-etap2-mobile`, `-etap3`, `karta-otylosc-cykle-rata-3`, `-rata-4`, `kotwica-okna-chpl`, `karta-rozpoznania` | BZ; teksty o DocPro do zmiany w 8a, a tekst w `vilda_auth_ui.js` — w 8b |
| Klasyczna Karta — dziennik (2) | `otylosc-dziennik-karta`, `-mobile` | zmiana z DO2–DO3 |
| Karta w Gabinecie (7) | `home-leczenie-wybor-rodzaju`, `-mobile`, `home-leczenie-wariant-a`, `-mobile`, `home-workspace-patient-b1`, `home-workspace-native-diary-lifetime`, `siatka-masa-bez-wzrostu` (w Gabinecie tylko jeden test; reszta to siatka wagi w klasycznej Karcie) | BZ i rozbudowa od etapu 2 |
| Konsumenci projekcji (18) | `postepy-doroslego-zakladka`, `postepy-doroslego-cykle`, `postepy-dziennik`, `trajektoria-dziennik`, `kursy-otylosci-cykle`, `werdykt-kursy-rata-6`, `porownanie-rata-7`, `porownanie-kontekst`, `otylosc-siatki`, `otylosc-strona`, `status-dziennik`, `-mobile`, `home-workspace-growth`, `baza-pacjentow-statystyki`, `-rozpoznania`, `-zakres`, `-grupy`, `-sekcje` | BZ; pojedyncze przypadki z DocPro do zmiany (`postepy-dziennik`, `porownanie-rata-7`) |
| Sesja i izolacja pacjenta (6) | `docpro-karty-zmiana-pacjenta`, `cel-wlasny-zapis`, `sesja-bez-cudzych-danych`, `powloka-panel-obcy-pacjent`, `powloka-moduly-przejecie`, `wyczysc-punkty-terapii` | BZ do etapu 4, potem przegląd (Karta pisze lustro); testy sterujące monitorem albo skokiem — zmiana w 8a / 8b |
| Wzmianki uboczne (7) | `dieta-dziecko-otylosc`, `klirens-ca-cit-offline`, `klirens-ph-dzm-offline`, `powloka-odnosniki-nowe-karty`, `powloka-wskazanie-kliniczne`, `przypomnienia-search-calendar`, `gh-kalkulator-zmiana-pacjenta` | BZ |

Jednostkowe (`tests/unit`, 76 plików):

| Grupa | Pliki | Klasyfikacja |
|---|---|---|
| Tekst monitora (7) | `monitor-otylosci-lek`, `monitor-otylosci-r6`, `otylosc-edycja-punktu`, `bmi-karta-monitor`, `format-sds-zero`, `otylosc-skok`, `otylosc-skok-lifetime` | TXT. Pięć pierwszych wycina funkcje o krótkich nazwach — wyrocznia etapu 3; logika PK, reszta WY. Dwa ostatnie dotyczą skoku — w 8a tryb edycji przełącznikiem testowym, WY w 8b |
| Tekst `obesity_therapy.js` (4) | `otylosc-dawka`, `kryteria-odpowiedzi-chpl`, `kotwica-okna-chpl`, `schowek-his-przyciski` | TXT; przepięte 2026-12-23 (krok 2b, część pierwsza): `otylosc-dawka`, `kotwica-okna-chpl` i test częstości w `karta-leczenie` biorą katalog leków z pliku przez `tests/support/zalecenia-otylosci.mjs`. Tekst pliku nadal czytają `kryteria-odpowiedzi-chpl`, `schowek-his-przyciski` oraz pojedyncze asercje w `otylosc-dawka` i `monitor-otylosci-lek` |
| Silniki przez API (10) | `cykle-leczenia` (76 testów), `farmakoterapia-kwalifikacja`, `baza-statystyki-otylosc`, `baza-statystyki-eksport`, `trajektoria-dziennik`, `otylosc-strona`, `werdykt-kursy-rata-6`, `werdykt-krotkie-okno-rata-7`, `postepy-doroslego-silnik`, `postepy-doroslego-cykle` | BZ; wyjątki: `postepy-doroslego-cykle` sprawdza ostrzeżenie odsyłające do monitora DocPro (zmiana tekstu w 8a), `otylosc-strona` ma też testy TXT |
| Statystyki Bazy — pozostałe (4) | `baza-statystyki-rozpoznania`, `baza-statystyki-sekcje`, `baza-statystyki-zakres`, `baza-statystyki-grupy` | BZ |
| Dziennik (2) | `dziennik-otylosci`, `postepy-listy-dziennik` | zmiana z DO1–DO3 (reguła „Włączenie i Zakończenie — w DocPro”) |
| Rejestr modułów leczenia (1) | `leczenie-wybor-rodzaju` | zmiana w etapie 2 (dziś wymaga dokładnie dwóch modułów) |
| Klasyczna Karta — tekst `vilda_auth_ui.js` (5) | `karta-leczenie` (149 wywołań `it(`, po rozwinięciu pętli 158 testów), `karta-otylosc-r6`, `otylosc-punkt-oceny`, `otylosc-siatki`, `status-dziennik` | TXT; BZ, dopóki panel się nie zmienia |
| Konsumenci z tekstem `vilda_auth_ui.js` (8) | `kursy-otylosci-cykle`, `kontekst-kliniczny`, `postepy-doroslego-widok`, `postepy-doroslego-wydruk`, `werdykt-silnik`, `home-patient-data`, `home-patient-native-diary-progress`, `home-patient-native-diary-boundary` | TXT; BZ |
| Import, eksport, sesja (13) | `main-session-owned-sections`, `gh-obesity-owned-import`, `persist-writer-authority`, `sesja-glowna-lista-gh`, `gh-punkty-rekord-pacjenta`, `patient-database-reads`, `docpro-karty-reset-tozsamosci`, `docpro-karty-zmiana-pacjenta`, `search-docpro-presentation`, `ui-intent-own-publication`, `baza-statystyki`, `home-visit-comparison-clinical`, `karta-pacjenta-historia-automat` | BZ; przegląd w etapie 4. Wyjątki: `main-session-owned-sections` wykonuje cały plik monitora (zmiana w 8b); `gh-obesity-owned-import` sprawdza odbiór skoku (zmiana w 8b); dwa pliki `docpro-karty-*` i `gh-punkty-rekord-pacjenta` używają identyfikatorów pól monitora (zmiana w 8b) |
| Skok i notatki dziennika (5) | `ui-intents`, `skok-gh-rozgloszenie`, `notatki-pacjenta-integralnosc`, `global-search`, `sejf-odczyt-najnowszej` | zmiana w 8a / 8b |
| Strażnicy repozytorium (7) | `sw-precache-stron`, `bmi-straznik`, `css-style-elementow`, `ui-intent-auth-integration`, `przyciski-kopiowania-wyglad`, `piny-wersji`, `css-sformatowany` | BZ, aktualizacja liczb i wersji; dwa ostatnie to strażnicy ogólni |
| Wzmianki uboczne (10) | `energy-dziecko-otylosc`, `gh-punkty-charakterystyka-monitor`, `gh-wznowienie-kursy`, `powloka-intencja-historia`, `powloka-klik-fokus`, `powloka-wskazanie-kliniczne`, `przelicznik-deeplink-badanie`, `shell-search-calendar-transfer`, `ton-werdyktu`, `home-preview-export` | BZ |
