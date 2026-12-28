# Leczenie hormonem wzrostu / IGF-1 w Karcie pacjenta — plan przeniesienia z DocPro (P-GH-DO-KARTY)

Stan na 2026-12-22: **etapy 1–4, krok 5-0 i etap 5a są scalone (od #1139 do #1276; przebieg i decyzje — sekcja „Etapy”):
leczenie GH prowadzi się w Karcie pacjenta, a moduł GH w DocPro jest od 2026-12-14 tylko do odczytu. Etap 5b: kroki 1 i 2
wykonane 2026-12-22 (kalkulator dawki bez pacjenta w menu i odbiornik skoku do leczenia otyłości w osobnym pliku), krok 3
— wyłączenie GH w DocPro — czeka na osobne słowo właściciela; „Etap 5b: kolejność i stan” na końcu etapu 5.**
Dokument utrwala analizę, pomiary i proponowane etapy, żeby kolejne PR-y i inne wątki nie odtwarzały ich z rozmowy.
Decyzje właściciela z 2026-12-01: D1 = B; D9 = propozycja z planu (potwierdzone po przeglądzie etapu 1), odstępstwa
etapu 1 od makiety przyjęte; D2–D8, D10, D11 i reguła CI siatki — sekcja „Decyzje do podjęcia” (rozstrzygnięcia
zaznaczone przy każdej); D12 — odłożone.
Makieta etapu 1 (komputer i telefon, poza repozytorium, prywatna): <https://claude.ai/artifact/K7Voyd1ewFaCL32QoNk7MG>.

Analizę wstępną wykonano na `03b4ec97` (przed scaleniem #1120). Liczby w sekcji „Stan dzisiejszy” przeliczono na
`d2b75884` (po scaleniu #1120, PWA 1.1.620); po późniejszych scaleniach `audyt` nie były przeliczane. Pomiary
w przeglądarce dotyczą `03b4ec97`, chyba że przy pomiarze zaznaczono `d2b75884`; przed kodowaniem danego etapu trzeba je
powtórzyć na bieżącym kodzie.

Powiązane dokumenty: `docs/PATIENT_TREATMENT.md` (sekcja „Leczenie” i jej zapis — etap 1 zmienia „Dodaj leczenie”
i wymaga aktualizacji tego dokumentu), `docs/KARTA_LECZENIE_PLAN.md` (dzisiejszy panel GH; jego etap 4 dotyczy tych samych
kart w Karcie Gabinetu — do rozstrzygnięcia, czy ten plan go przejmuje), `docs/AUDYT-PRZEPLYW-GH.md` (kopie pomiaru
i reguły „ten sam pomiar”), `docs/PATIENT_VISITS.md` (#1120), `docs/ZRODLA_ARTEFAKTOW.md` (łatki artefaktów; tabela
commitów po ostatnim wgraniu podaje dla plików GH 3 i 7, a było ich 10 i 37 — do poprawienia w etapie 2).

## Po co

Właściciel chce stopniowo rezygnować z podstrony DocPro na rzecz Karty pacjenta. Pierwszym modułem ma być leczenie
hormonem wzrostu / IGF-1: lekarz w Karcie, w sekcji „Leczenie”, klika „Dodaj leczenie” i wybiera „Leczenie hormonem
wzrostu / IGF-1”. Później tą samą drogą dojdą kolejne moduły, np. „Leczenie otyłości”.

Powód: jedna wizyta żyje dziś w dwóch osobnych dokumentach — Karta i Analiza w `index.html`, leczenie GH
w `docpro.html` — które muszą się nawzajem odtwarzać. Przechodzenie między nimi jest źródłem błędów zapisu.

Wniosek z analizy: kierunek jest dobry, ale to nie jest „przeniesienie” gotowego ekranu, tylko budowa modułu GH
w Karcie etapami. Docelowo jest jedno miejsce wpisu zamiast dwóch stron, więc liczba miejsc, w których może powstać błąd
zapisu, spada (wniosek z budowy kodu, nie z pomiaru). W okresie przejściowym ryzyko rośnie: dziś poza DocPro da się dodać
tylko kolejny punkt przy pomiarze („Dodaj punkt GH”), a między etapem 4 i 5 wszystkie rodzaje wpisu będą dostępne
i w Karcie, i w DocPro.

## Stan dzisiejszy (zmierzony)

| Co | Wartość | Jak policzono |
|---|---|---|
| Skrypty `docpro.html` | 213 plików, ok. 11,2 MB | lokalne `<script src>` i rozmiary plików |
| Skrypty `index.html` | 245 plików, ok. 11,4 MB | jw. |
| Wspólne dla obu stron | 192 pliki, ok. 10,0 MB | część wspólna obu list |
| Znacznik tylko w `docpro.html` | 21 plików, ok. 1,2 MB | różnica list |
| Commity `audyt` wspominające DocPro | 157 z 3095 (w samym tytule: 61) | `git log -i --grep=docpro` |
| To samo od 2026-09-01 | 134 z 1359 (w tytule: 52) | jw. z `--since=2026-09-01T00:00` |
| Pliki testów | 1010 jednostkowych, 766 przeglądarkowych | `tests/unit/*.test.mjs`, `tests/e2e/*.spec.mjs` |
| Pliki testów wspominające DocPro | 170 przeglądarkowych, 133 jednostkowe | `grep -rli docpro` |
| Pliki testów odwołujące się do `gh_igf_therapy` lub `gh_therapy_monitor` | 39 (34 jednostkowe, 5 przeglądarkowych); z plikami pomocniczymi i wzorcami 46 | `grep -rlE` w `tests/` |

MB = 1 000 000 bajtów. DocPro to w praktyce druga kopia aplikacji: 192 z 213 skryptów to te same pliki co na stronie
głównej. Z 21 plików, które mają znacznik tylko w `docpro.html`, cztery strona główna i tak doładowuje na żądanie
(`gh_igf_therapy.js`, `antibiotic_therapy.js`, `vilda_diet_recommendations.js`, `vilda_patient_report.js`, razem
ok. 0,7 MB). Naprawdę własnych plików DocPro jest 17 (ok. 0,5 MB): grypa, nadciśnienie, rak tarczycy, otyłość,
bisfosfoniany, monitor GH, lista B.64 i pliki stanu DocPro.

Nazwy w tym dokumencie: **Karta** — zawsze Karta pacjenta; **strona główna** — `index.html` (w menu „Start”);
**kalkulator** — okno obliczania dawki (`#ghIgfTherapyCard`); **monitor** — tabela punktów leczenia i wskaźniki w DocPro;
**sekcja GH** — nowa część „Leczenia” w Karcie; **gospodarz** — czytelny kod Karty, który osadza kalkulator: pokazuje go,
chowa, podaje pomiary i odbiera wynik.

Stan modułu GH:

- **Kalkulator** (`gh_igf_therapy.js`, 91,7 KB). Czyta masę z pola `#weight` formularza (dla wizyty kontrolnej także
  `#height`, `#age`, `#ageMonths`). Jest już ładowany na żądanie także na `index.html` (`gh_igf_therapy.js?v=35`), ale
  jego wejście (`#igfButtonWrapper`) jest tam ukryte: pokazuje je `vilda_professional_module.js`, który bez pola
  `#isDoctor` kończy pracę, a `index.html` tego pola nie ma.
- **Monitor** (`gh_therapy_monitor.js`, 133 KB) — tabela punktów, wskaźniki, edycja i usuwanie. Ładowany tylko
  na `docpro.html`. Zawierał też odbiornik skoku `vilda:gh-jump`, z którego korzysta również skok do monitora otyłości
  (od 2026-12-22 osobny plik `vilda_skok_docpro.js`, etap 5b).
- **Odcinki dawki** (`gh_therapy_segments.js`, 4,9 KB) — dawki odniesienia i „% dawki zalecanej” na wykresie.
- **Czytelne moduły już wydzielone:** `vilda_gh_punkty.js` (reguły i zapis punktów, jedyna kopia reguł),
  `vilda_gh_dawka.js`, `vilda_gh_opakowania.js`, `vilda_gh_programy_dane.js`, `vilda_gh_response_b64.js`,
  `vilda_gh_punkt_z_wiersza.js`.
- **GH w Karcie dziś:** tylko odczyt („Przegląd | Trend dawki | Analiza”, P-KARTA-LECZENIE). Jedyny wpis poza DocPro
  to „Dodaj punkt GH” przy wierszu pomiaru w oknie „Zaawansowane obliczenia wzrostowe” (Analiza › „Pomiary
  i obliczenia”; `vilda_home_growth.js` i `vilda_gh_punkt_z_wiersza.js`) — tylko gdy pacjent ma już punkt „Włączenie
  leczenia” (decyzja właściciela z 2026-10-07); edycja i usuwanie są w DocPro.
- **Dane:** `ghTherapyPoints` to pole zapisu wizyty. Kształt danych się nie zmienia, więc nie trzeba migracji ani zmian
  synchronizacji.

Sekcja „Leczenie” ma dwie prezentacje tego samego czytelnego modułu `vilda_patient_treatment_ui.js`: Kartę osadzoną
w Gabinecie („Przegląd › Leczenie”, tryb zwarty; to ją pokazuje zwykły przepływ) i Kartę w oknie. „Dodaj leczenie”
otwiera dziś od razu formularz dowolnego leczenia. Dzisiejszy panel GH trafia do sekcji gotowy, drogą `legacyPanels`
(blok „Monitorowanie leczenia”). Klasyczna Karta w zminifikowanym `vilda_auth_ui.js` ma osobną zakładkę „Leczenie”
i nie jest objęta etapem 1.

## Zasady docelowe

1. **Jedno miejsce zapisu:** otwarta wizyta w Karcie i jej „Zapisz zmiany” / „Zakończ wizytę”.
2. **Bez zmiany kształtu danych:** punkty zostają w `ghTherapyPoints` zapisu wizyty.
3. **Bez drugiego magazynu.** Nie powielamy rozwiązania z otyłości, gdzie wpisy z Karty są osobnymi notatkami scalanymi
   z punktami wizyty. Otyłość ma od tej zasady wyjątek do czasu etapu 9 swojego planu (decyzja właściciela
   z 2026-12-15, DO1 w `docs/OTYLOSC_DO_KARTY_PLAN.md`).
4. **Jedna droga zapisu punktu:** `VildaGhPunkty` (sprawdzenie rodzaju → pola → punkt → zapis).
5. **Jawne wejścia zamiast kopii pól:** moduł dostaje pomiary z otwartej wizyty, a nie z ukrytych pól formularza.
   Jeśli kalkulator wejdzie do Karty na dzisiejszym pliku (D7), ta zasada jest spełniona dopiero po etapie 2.
6. **Rejestr modułów leczenia:** „Dodaj leczenie” pyta rejestr; GH jest pierwszym wpisem, „Inne leczenie” — dzisiejszym
   formularzem. Otyłość i bisfosfoniany dojdą jako kolejne wpisy.
7. **Ładowanie na żądanie:** kod modułu ładuje się dopiero po jego otwarciu (każdy plik i tak ma wpis w pamięci offline —
   patrz budżet instalacji PWA).
8. **Punkty zmienia się tylko w rozpoczętej lub edytowanej wizycie.** W trybie „Tylko odczyt” moduł pokazuje dane
   i co najwyżej podgląd obliczenia bez zapisu (do decyzji — D4).
9. **Żadnego wzoru z domysłu.** Obliczenia przenosi się 1:1 z testem porównującym wynik z obecnym kodem
   (`AGENTS.md` §2–§3).

## Etapy

| Etap | Zakres | Klasyfikacja zmiany | Zależności i stan |
|---|---|---|---|
| 0 | Warunki wstępne: scalenie #1120, makieta etapu 1, spis obliczeń bez czytelnego źródła, decyzje właściciela | brak | zakończony: #1120 scalony 2026-11-30; makieta gotowa; spis obliczeń i lista testów gotowe poza repozytorium; decyzje rozstrzygnięte 2026-12-01 (D12 odłożone) |
| 1 | „Dodaj leczenie” otwiera wybór rodzaju leczenia; rejestr modułów; sekcja GH w „Leczeniu” z dzisiejszym panelem i przejściem do DocPro | brak — bez zmiany zapisu i obliczeń | D1 = B, D9 potwierdzone, odstępstwa od makiety przyjęte (2026-12-01); scalony 2026-12-01 (#1139) — opis wykonania niżej |
| 2 | Zestaw testów kalkulatora; czytelne źródło obu plików GH; wyjęcie obliczeń do czytelnych modułów (także `gh_therapy_segments.js`) | refaktoryzacja: wyniki bez zmian, wykazane testem różnicowym; bez takiego dowodu zmiana kliniczna (§3) | krok 1 scalony (#1144); D5, D6, D8, D10 i CI rozstrzygnięte 2026-12-01; krok 2 scalony (#1147 kalkulator, #1151 monitor); krok 3 — tabela programów (#1162), przeliczenia jednostek (#1163), dawki (#1165), teksty (#1171), daty kontroli (#1173), notatka do Terminarza (#1176) i dawki odniesienia (#1180) — scalony |
| 3 | Kalkulator dawki i wydania leku w sekcji GH; wynik zapisany w otwartej wizycie | funkcjonalna: ten sam kod obliczeń, nowe miejsce i zapis w wizycie; makieta | po etapie 2 (D7: najpierw wyjęcie obliczeń); D2, D4, D10 rozstrzygnięte 2026-12-01; makieta (wariant B: blok „Dawka i wydanie leku”) zaakceptowana 2026-12-07, decyzje 1–8 z 2026-12-06 i A–D z 2026-12-07; scalony 2026-12-09 (#1238, #1241) |
| 4a | Wpis w Karcie: pierwsze Włączenie i punkt z pomiaru bieżącej wizyty | funkcjonalna: te same reguły `VildaGhPunkty`; makieta | po etapie 1; D11 = tak, z makietą do akceptacji (2026-12-01); makieta zaakceptowana 2026-12-01, decyzje 2026-12-02; rata 1 (reguły i dane) scalona (#1185); rata 2 (lista, „z tej wizyty”, Włączenie) scalona (#1189); rata 3 (punkt wsteczny, edycja, usuwanie, „Tylko odczyt”) scalona (#1205); notka bez linków wizyty (2026-12-05) scalona (#1209); R-01 — bez zmian punktów poza wizytą (2026-12-07) scalone (#1220) |
| 4b | Pozostałe działania na punktach z DocPro w Karcie (edycja, usuwanie i punkt wsteczny przeniesione do 4a 2026-12-01) | funkcjonalna | bez osobnego PR: działania z DocPro weszły w 4a, a późniejsze działania na punktach i kursach są scalone (#1236, #1259, #1260, #1261, #1263, krok 5-0: #1267, #1272) |
| 4c | Czytelna tabela punktów i wskaźniki | refaktoryzacja z testem różnicowym (§3) | po etapie 2; scalony 2026-12-10 (#1244, #1247, #1252) |
| 5 | Odnośniki z Karty przestają prowadzić do DocPro; GH w DocPro najpierw tylko do odczytu, potem wyłączone. Z przekazania wizyty Karta → DocPro (#1120) znika tylko część GH | brak | po etapie 4; 5a scalony 2026-12-14 (#1276); 5b: kroki 1 i 2 wykonane 2026-12-22, krok 3 czeka na słowo właściciela |
| 6 | Ten sam wzorzec dla leczenia otyłości, potem bisfosfonianów | osobna ocena | otyłość: równolegle z krokiem 5b; bisfosfoniany: po etapie 5 i po etapie 8a planu otyłości (DO12 w `docs/OTYLOSC_DO_KARTY_PLAN.md`, 2026-12-15) |

Każdy etap to osobny PR (albo kilka) do `audyt`, z własną makietą tam, gdzie zmienia się układ (`AGENTS.md` §5).

### Etap 1 — wybór rodzaju leczenia

Zakres (makieta: 9 plansz — komputer i telefon, dwa warianty wyboru, pacjent leczony i nieleczony):

- „Dodaj leczenie” otwiera wybór: **„Leczenie hormonem wzrostu / IGF-1”** albo **„Inne leczenie”**. Wariant A — lista
  pod przyciskiem (jak dzisiejsze „Opcje”); wariant B — okno z opisami. **D1 = B** (decyzja właściciela z 2026-12-01);
  wymagania z listy przełożone na okno — niżej, „Obsługa z klawiatury i czytnika ekranu”.
- „Inne leczenie” otwiera dzisiejszy formularz bez zmian.
- Pacjent **z punktami leczenia**: sekcja GH jest widoczna od wejścia w „Leczenie”, jak dziś — dzisiejszy panel
  („Przegląd | Trend dawki | Analiza”) pod nagłówkiem w stylu pozostałych sekcji „Leczenia” i ze stopką „Przejdź
  do DocPro”. Leczenie GH jest też pozycją na liście leczeń, obok leczeń wpisanych ręcznie. Pozycja GH na liście wyboru
  ma wtedy opis ze stanem („Aktywne · pokaż przebieg leczenia” albo „Zakończone · pokaż przebieg leczenia”) i prowadzi
  do sekcji.
- Pacjent **bez punktów leczenia**: wybór GH pokazuje sekcję w stanie początkowym — informacja, że punkt „Włączenie
  leczenia” dodaje się w DocPro, przyciski „Przejdź do DocPro” i „Anuluj”.
- Nazwy: na liście wyboru i w stanie początkowym nazwa modułu („Leczenie hormonem wzrostu / IGF-1”); u pacjenta
  z punktami — nazwa prowadzonej terapii, jak w dzisiejszym panelu („Leczenie hormonem wzrostu (rhGH)” albo „Leczenie
  IGF-1 (mekasermina)”). Teksty bezosobowe, jak w pozostałych sekcjach Karty.
- Rejestr modułów leczenia: wpis ma identyfikator, nazwę, opis, warunek „pacjent ma to leczenie” i funkcję otwarcia.
  W etapie 1 są dwa wpisy.

Czego etap 1 nie robi: nie zapisuje niczego inaczej niż dziś, nie zmienia obliczeń, nie dotyka plików GH ani
`vilda_auth_ui.js`, nie dodaje nowego pliku JS.

Koszt, który trzeba znać: w obu wariantach każde „Inne leczenie” wymaga o jedno kliknięcie więcej niż dziś, a pozycja GH
do etapów 3–4 prowadzi tylko do DocPro.

Pliki: `vilda_patient_treatment_ui.js`, `vilda_patient_treatment_ui.css`; ewentualnie miejsce montażu
w `vilda_home_patient_native.js`. Etap 1 wyjmuje panel GH z bloku „Monitorowanie leczenia” do nowej sekcji; panel
otyłości zostaje. Nagłówek dzisiejszego panelu GH (budowanego w `vilda_auth_ui.js`) ukrywa się stylem sekcji „Leczenie”,
bez zmiany `vilda_auth_ui.js`.

Testy: `tests/e2e/home-workspace-patient-b1.spec.mjs` klika `[data-treatment-action="new-therapy"]` w trzech miejscach
i oczekuje formularza — po etapie 1 dochodzi jeden krok wyboru. Analiza wstępna oznaczyła 14 plików testów, które
sprawdzają skład sekcji „Leczenie”; czy każdy z nich wymaga zmiany, okaże się przy kodowaniu. Nowe testy: wybór
z klawiatury, powrót fokusu, oba stany pacjenta, telefon.

Obsługa z klawiatury i czytnika ekranu (wymagania do kodu i testów):

- lista wyboru działa jak dzisiejsze „Opcje”: przycisk z `aria-expanded`, panel ze zwykłymi przyciskami; po otwarciu
  fokus jest na pierwszej pozycji, Esc zamyka listę i wraca na „Dodaj leczenie”, nie zamykając otaczającego okna;
- po wyborze „Inne leczenie” formularz otwiera się tak, jakby wywołał go przycisk „Dodaj leczenie” — po zamknięciu
  formularza fokus wraca na ten przycisk;
- po wyborze GH ekran przewija się do sekcji GH i fokus przechodzi na nią (także po kliknięciu i dotknięciu);
  „Anuluj” w stanie początkowym zamyka sekcję i wraca na „Dodaj leczenie”;
- na telefonie lista nie może wejść pod dolne menu.

Do potwierdzenia przy kodowaniu:

- skąd sekcja bierze stan („Aktywne”, „Zakończone”, punkty bez Włączenia), program i datę początku — z danych, nie
  z tekstu starego panelu;
- jakie przejście do DocPro wykorzystać (istniejący skok z pacjentem i jego komunikaty);
- co robi „Przejdź do DocPro” w trybie „Tylko odczyt”: DocPro blokuje wtedy przyciski punktów GH, dopóki lekarz nie
  rozpocznie wizyty, więc sekcja mówi to wprost albo przycisk działa dopiero w rozpoczętej wizycie.

Wykonanie etapu 1 (2026-12-01, scalone do `audyt` w #1139, gałąź `agent/gh-karta-etap1-wybor`; opis w
`docs/PATIENT_TREATMENT.md`, „Wybór rodzaju leczenia i sekcja GH”):

- **Okno (D1 = B):** `<dialog>` z nazwą „Wybierz rodzaj leczenia”, pozycje z opisami jak w makiecie (K2, T2). Fokus na
  pierwszej pozycji, Tab krąży w oknie, Esc zamyka tylko okno (także w Karcie w oknie) i wraca na „Dodaj leczenie”;
  „Inne leczenie” — formularz z fokusem powrotnym na „Dodaj leczenie”; wybór GH — przewinięcie i fokus na sekcji GH.
  Na telefonie okno jest wyśrodkowane w części ramki nad dolnym menu.
- **Stan, program, początek — z danych:** gospodarz Karty podaje `ghTherapyPoints` tej samej wizyty, z której rysuje się
  dzisiejszy panel; `describeGh` stosuje reguły nagłówka panelu (kursy `ghKursy`, bieżący kurs, Increlex czy rhGH).
  Punkty GH nie mają daty, więc „Od” pokazuje wiek Włączenia (makieta: data). Kurs bez Włączenia — „Brak punktu”.
- **DocPro:** zwykły odnośnik `docpro.html`, obsługiwany jak pozycja „DocPro” w menu (powłoka przełącza ramkę, samodzielna
  strona główna przekazuje otwartą wizytę albo pokazuje dotychczasowy komunikat).
- **„Tylko odczyt”:** tekst stanu początkowego mówi, że Włączenie dodaje się w DocPro w rozpoczętej wizycie; przycisk
  działa zawsze (DocPro sam blokuje punkty do rozpoczęcia wizyty).
- **D9:** dzisiejszy panel pod nagłówkiem sekcji, jego nagłówek ukryty stylem — potwierdzone przez właściciela 2026-12-01.
- **Odstępstwa od makiety** (wiek Włączenia zamiast daty w „Od”; okno na komputerze wyśrodkowane) — przyjęte przez
  właściciela 2026-12-01.
- Moduł działa w obu prezentacjach czytelnej Karty (Gabinet i Karta w oknie); klasyczna Karta bez zmian.

### Etap 2 — testy kalkulatora, czytelne źródło, wyjęcie obliczeń

Trzy kroki, każdy bez zmiany zachowania aplikacji:

1. **Zestaw testów kalkulatora** — nie czeka na decyzje i chroni też etap 3. Monitor ma atrapę strony, zamrożony wzorzec
   i siatkę 10 255 przypadków. Kalkulator nie ma niczego takiego: jego obliczenia wykonują wyłącznie testy przeglądarkowe
   (jedyny test jednostkowy ładujący plik, dodany w #1120, sprawdza tylko blok zapisu obliczenia). Powstaje siatka
   przypadków (program × preparat × masa × dawka × liczba dni × data) z zamrożonym wynikiem obecnego kodu, w tym gałęzie
   dziś niesprawdzane (lista niżej). Siatka zamraża także zawartość `payload.ghCalculation`.
2. **Czytelne źródło** `gh_igf_therapy.js` i `gh_therapy_monitor.js` — sekcja „Czytelne źródło plików GH”.
3. **Wyjęcie obliczeń** do czytelnych modułów, z danymi w osobnych plikach, po jednym obszarze: tabela programów,
   przeliczenia jednostek, ostrzeżenia zakresu, teksty zaleceń, daty kontroli, dawki odniesienia z
   `gh_therapy_segments.js`. Każde z testem porównującym wynik z kodem sprzed zmiany.

Wykonanie kroku 1 (2026-12-01, szkic PR do `audyt`, gałąź `agent/gh-kalkulator-siatka`; decyzja właściciela z 2026-12-01:
najpierw scalenie #1140, potem tylko krok 1, bez archiwum materiałów):

- **Gdzie liczy:** prawdziwy `gh_igf_therapy.js` w Chromium, na minimalnej stronie z tymi samymi znacznikami `<script>`
  (adres z `?v=`, kolejność, `defer`) co `docpro.html` dla plików karty (`vilda_html.js`, moduły opakowań i dawki,
  `vilda_schowek.js`). Atrapa DOM z testów jednostkowych nie wystarcza: zapis obliczenia w wizycie czyta wynik
  selektorami CSS. Lekarz działa prawdziwymi zdarzeniami; dzień jest zamrożony (osobny kontekst przeglądarki na
  pracownika, bo zegar Playwrighta należy do kontekstu). Strona zastępuje tylko odbiorców: zapis obliczenia w wizycie,
  schowek i dymki.
- **Siatka:** 570 przypadków głównych (program × preparat z listy karty × masa 8,5/15/33/62,5/107 kg × dawka: propozycja
  programu albo wpis lekarza w mg/kg, mg/kg na podanie lub mg/d × liczba dni bez/30/120/365, dzień 2026-12-01) i 81
  przypadków dat (9 dat dnia × Omnitrope 10 mg, Ngenla 24 mg, Increlex × ręczna data kontroli: brak, +45, +200 dni).
- **Co zamraża:** pola dawki i kotwicę, notki, ostrzeżenie zakresu, podsumowanie, ilości leku na 90/180/własną/ręczną
  liczbę dni, daty kontroli i teksty przycisków, teksty zaleceń skopiowane przyciskami „kliknij i skopiuj”,
  `ghTherapyCalc` i ostatni zapis obliczenia w wizycie (`payload.ghCalculation`); liczby co do bitu.
- **Gałęzie z listy „niewykonywane”:** objęte — ostrzeżenie zakresu GH (m.in. PNN, 15 kg, Omnitrope 10 mg), krok
  Omnitrope 5 mg, teksty Increlexu na 90 i 180 dni, daty dla Ngenli. Poza krokiem 1: tygodniowa dawka odniesienia
  w `gh_therapy_segments.js` (to nie kalkulator) i notatka wizyty kontrolnej do Terminarza (wymaga sejfu).
- **Pliki:** `tests/e2e/gh-kalkulator-siatka.spec.mjs` (test i generator wzorca), `tests/support/gh-kalkulator-siatka.mjs`,
  `tests/fixtures/gh-kalkulator-wzorzec.json` (ok. 2,1 MB, jeden przypadek na wiersz). Kontrola dodatnia: podmiana kroku
  wstrzykiwacza w kalkulatorze daje różnicę. Czas: ok. 1,3 min (4 równoległe konteksty).
- **CI (decyzja właściciela 2026-12-01):** siatka idzie w PR-ze, który zmienia pliki ładowane przez jej stronę testową,
  `docpro.html`, wzorzec albo pomocnik siatki (`SIATKA_KALKULATORA_GH` w `tests/support/odlamki-e2e.mjs`); inne PR-y
  jej nie uruchamiają.

Wykonanie kroku 2 dla kalkulatora (2026-12-01, #1147 scalony, gałąź `agent/gh-kalkulator-czytelny`; decyzje
właściciela D5 a–c, D7; po scaleniu #1142, który plików GH nie zmienił):

- `gh_igf_therapy.js` jest czytelnym plikiem wdrażanym wprost: źródło z 2026-07-07 i 15 późniejszych zmian z `audyt`,
  przeniesionych po kolei. Po `esbuild --minify` jest równoważny artefaktowi z `audyt` co do struktury, literałów
  i wiązań identyfikatorów; siatka 651 przypadków i 82 testy e2e GH przechodzą bez zmiany wzorca. Opis pochodzenia,
  skrypt porównania i tabela nazw (artefakt → czytelny plik): `docs/ZRODLA_ARTEFAKTOW.md`, sekcja
  „`gh_igf_therapy.js` — czytelne źródło zamiast artefaktu”.
- Testy, które szukały w pliku zminifikowanego tekstu albo wycinały funkcje po krótkich nazwach, szukają teraz
  odpowiedników w czytelnym pliku (to samo sprawdzenie, inne kotwice).
- Monitor (`gh_therapy_monitor.js`, 2026-12-01, gałąź `agent/gh-monitor-czytelny`): czytelny plik złożony w jednym
  przejściu ze źródła z 2026-07-07 i bieżącego artefaktu (dopasowanie drzew składni, 46 deklaracji dosłownie z lipca),
  równoważny artefaktowi; złota siatka punktów i testy e2e GH bez zmiany wzorca. Opis:
  `docs/ZRODLA_ARTEFAKTOW.md`, sekcja „`gh_therapy_monitor.js` — czytelne źródło zamiast artefaktu”.

Wykonanie kroku 3 (2026-12-01, gałąź `agent/gh-programy-dane`; polecenie właściciela „zaczynaj krok 3 etapu 2”):
obszary po kolei, każdy w osobnym PR, z siatką kalkulatora bez zmiany wzorca jako dowodem.

- **Tabela programów (pierwszy obszar):** `PROGRAMS`, `DEFAULT_DRUG_BY_PROGRAM` i `PROGRAM_ORDER` kalkulatora
  przeniesione 1:1 do istniejącego pliku `vilda_gh_programy_dane.js` (wersja 2) — bez nowego pliku, więc bez nowego
  wpisu w pamięci offline (budżet PWA, D10). Kalkulator buduje z danych tę samą tabelę; `docpro.html` ładuje plik
  przed kalkulatorem, strona testowa siatki też. Pole `zrodloKliniczne` czeka na właściciela (D8). Opis i przypadek:
  `docs/clinical/ALGORITHMS.md`, „Tabela programów kalkulatora GH/IGF-1 jako dane”.
  Scalony 2026-12-02 (#1162).
- **Przeliczenia jednostek (drugi obszar, gałąź `agent/gh-preparaty-dane`):** `DRUG_UNITS` kalkulatora zastąpione danymi
  z `vilda_gh_opakowania_dane.js` (wersja 2, pole `substancja`); przelicznik 1 mg = 3 j.m. jako `jmNaMg` programu
  w `vilda_gh_programy_dane.js` (wersja 3). Do właściciela: źródło przelicznika i czy dotyczy somatrogonu.
  Scalony 2026-12-02 (#1163).
- **Dawki (trzeci obszar, gałąź `agent/gh-dawki-dane`):** dawka zalecana Ngenla (0,66 mg/kg/tydz.) jako pole danych
  Ngenla w `vilda_gh_dawka_dane.js` (wersja 3, źródło do uzupełnienia przez właściciela); dawka początkowa IGF-1
  (0,08 mg/kg/d) liczona z danych Increlex (0,04 × 2, ChPL). Ostrzeżenia zakresu korzystały już z tabeli programów.
  Scalony 2026-12-02 (#1165).
- **Teksty (czwarty obszar, gałąź `agent/gh-zalecenia`; wariant A — decyzja właściciela 2026-12-02):** zdania zaleceń
  i notatek składa `VildaGhZalecenia`, osobna sekcja w `vilda_gh_dawka_dane.js` (bez nowego wpisu w pamięci offline);
  przy etapie 3 przechodzi z kalkulatorem do paczki interfejsu wizyt.
  Scalony 2026-12-02 (#1171).
- **Daty kontroli (piąty obszar, gałąź `agent/gh-daty-kontroli`; decyzje właściciela 2026-12-02: sekcja w pliku danych
  dawki, źródło doby kontroli Ngenla do uzupełnienia, kalendarz Terminarza osobno):** `VildaGhDaty` — dni wolne jako
  dane ze źródłem prawnym, reguły jako czyste funkcje z „dziś” jako argumentem; ręcznie ustalona data kontroli bez zmian
  (rozbudowa przy Terminarzu).
  Scalony 2026-12-02 (#1173).
- **Notatka do Terminarza (szósty obszar, gałąź `agent/gh-notatka-terminarz`; polecenie właściciela 2026-12-02):**
  `VildaGhTerminarz`, sekcja w pliku danych dawki — tytuł, treść, dawka i pola wpisu wizyty kontrolnej oraz zgodność
  punktu z kartą i dane wizyty z punktu albo z karty, 1:1. Zapis, okno i odczyt pól zostają w karcie. Dowód: wyrocznia
  (20 000 przypadków) i wzorzec okna oraz całego wpisu z prawdziwego DocPro.
  Scalony 2026-12-02 (#1176).
- **Dawki odniesienia (siódmy obszar, gałąź `agent/gh-dawki-odniesienia`; decyzje właściciela 2026-12-02: jeden PR,
  osobna tabela w pliku programów, własne liczby Ngenli i IGF-1):** `gh_therapy_segments.js` przepisany na czytelny
  plik (dotąd bez czytelnego przodka); dawki odniesienia jako `VildaGhProgramyDane.dawkiOdniesienia` (wersja 4), osobno
  od dawek domyślnych kalkulatora (D12). Dowód: test różnicowy z dosłowną kopią poprzedniego pliku.
- **Dalej:** krok 3 kończy się na tym obszarze; pasmo typowej dawki w zminifikowanym `vilda_auth_ui.js` (trzecia
  tabela D12) przejdzie z Kartą. Później: jeden kalendarz dni wolnych dla karty i Terminarza.

### Etap 3 — kalkulator w Karcie

**Układ (decyzja właściciela 2026-12-09, makieta Z1–Z6, „1–6 według rekomendacji”).** Blok dawki i blok punktów
nie stoją pod przełącznikiem karty GH w każdej zakładce: karta ma zakładki „Przegląd” · „Wydanie leku” · „Punkty
leczenia” · „Trend dawki” · „Analiza”; na start „Przegląd”, potem pamięć zakładki dla pacjenta; telefon — pasek
przewijany w bok tylko w sobie; kurs zakończony — „Wydanie leku” zostaje z blokiem zwiniętym; bez tytułów bloków nad
treścią zakładek. Opis: `docs/clinical/ALGORITHMS.md`, P-GH-WYDANIE-KARTA, „Zakładki karty leczenia GH”.

Analiza wstępna sprawdziła w przeglądarce, że zminifikowana część obecnego pliku kalkulatora działa osadzona
na `index.html` bez zmian: liczy dawkę, zapotrzebowanie na 90 i 180 dni i na własną liczbę dni, kopiuje zalecenia,
dodaje wizytę w Terminarzu. Do zrobienia jest czytelny gospodarz i zmiana w czytelnym bloku z #1120. Wymagania
z pomiarów:

- **Montaż:** `vildaGhIgfPersistApi.ensureMounted()`. Kalkulator przeniesiony do panelu „Leczenie” wygląda i liczy
  poprawnie na komputerze i telefonie (style i zachowanie są oparte na identyfikatorach).
- **Cykl życia:** Karta w Gabinecie usuwa całą swoją zawartość i czyści wpisane wartości m.in. przy odświeżeniu,
  po synchronizacji w tle, przy przejściu z „Przeglądu” do „Analizy”, przy zamknięciu, po wczytaniu innego pacjenta
  i po zapisie wizyty w Terminarzu z osadzonego kalkulatora (przełączanie sekcji wewnątrz Karty go nie usuwa).
  Kalkulator wtedy znika, a każda zmiana pola masy kończy się nieobsłużonym błędem skryptu, dopóki nie zostanie
  odtworzony. Ponowne `ensureMounted()` odtwarza go w dawnym miejscu pod formularzem, nie w Karcie, i bez wpisanych
  wartości; nasłuchów pola masy przy tym nie przybywa (zmierzone na `d2b75884`). Propozycja: gospodarz odtwarza
  kalkulator po każdej przebudowie Karty i przywraca wartości z otwartej wizyty. Trzymanie kalkulatora poza czyszczoną
  częścią zostawiałoby element z wartościami pacjenta poza czyszczeniem, które ma je usuwać (element umieszczony obok
  Karty też jest usuwany) — to byłaby decyzja właściciela. Kryterium: brak błędów strony po każdym z tych zdarzeń.
- **Zakładka „Monitorowanie” w kalkulatorze:** bez monitora jest martwa — pokazuje „Monitorowanie 0” także u pacjenta
  z punktami leczenia, a jej panel jest pusty. Gospodarz ją ukrywa.
- **Program i preparat pacjenta:** w DocPro program bieżącego kursu ustawia i blokuje monitor. Bez monitora kalkulator
  zawsze startuje od „SNP / Omnitrope 10 mg” i pozwala policzyć dawkę w innym programie niż leczenie pacjenta.
  Gospodarz ustawia program i preparat z bieżącego kursu tą samą regułą co DocPro; bez tego etap 3 nie wchodzi.
- **Źródło masy:** kalkulator czyta masę z formularza na ekranie „Analiza”, niewidocznego z „Przeglądu”. Sekcja GH
  pokazuje masę i datę pomiaru, z których liczy dawkę, a komunikat o braku masy wskazuje właściwe miejsce (dziś odsyła
  do „Dane użytkownika”).
- **Widoczność:** kalkulator sam chowa się i zeruje przy wczytaniu pacjenta, „Nowej wizycie” i wyczyszczeniu danych;
  gospodarz pokazuje go ponownie.
- **Tryb „Tylko odczyt”:** osadzony kalkulator nie ma dziś na `index.html` własnej blokady. Gospodarz korzysta
  z `VildaHomeGabinet.visitMeasurementsReadOnly()`; w trybie odczytu formularz zawiera pomiary ostatniej zapisanej
  wizyty, więc wynik może być najwyżej podglądem.
- **Zapis obliczenia w wizycie** (`payload.ghCalculation` z #1120) działa dziś tylko wtedy, gdy kalkulator jest otwarty
  w DocPro: funkcja wskazująca wizytę do zapisu (`VildaShell.captureHomeVisitWriter`) dla strony głównej zwraca `null`
  (sprawdzone w kodzie i pomiarem na `d2b75884`), a samodzielnie otwarty `index.html` nie ma powłoki. Kalkulator osadzony
  w Karcie niczego by nie zapisał. Trzeba to rozszerzyć o wizytę otwartą na stronie głównej.
- **Dotyk:** najmniejsza kontrolka osadzonego kalkulatora na telefonie ma 32 px; Karta wymaga 44 px.
- **Stan roboczy pól:** wpisane wartości kalkulatora należą do otwartej wizyty jednego pacjenta; sposób ich
  przechowywania i odtwarzania ustala się z właścicielem przed kodowaniem etapu 3. Jedno spostrzeżenie z tego obszaru
  wykonawca przekazał właścicielowi poza repozytorium (`SECURITY.md`).

**Wykonanie etapu 3 (2026-12-09, P-GH-WYDANIE-KARTA, przyjęte przez właściciela 2026-12-09).** Makieta zaakceptowana 2026-12-07
(wariant B, decyzje sD z 2026-12-06 oraz sQ i sE z 2026-12-07) zastąpiła osadzanie kalkulatora DocPro. Zamiast
`ensureMounted()` jest zwarty blok „Dawka i wydanie leku” pod kaflami: model `vilda_gh_wydanie.js` (bez DOM, przeniesione
1:1 reguły `gh_igf_therapy.js`; test różnicowy `tests/unit/gh-wydanie-siatka.test.mjs` odtwarza wszystkie 651 przypadków
zamrożonej siatki) i widok `vilda_gh_wydanie_karta.js` (paczka interfejsu wizyt, ładowany na żądanie). Wymagania
z pomiarów wyżej: cykl życia — wartości w pamięci strony, blok rysuje się na nowo po każdej przebudowie Karty i wraca do
pola z fokusem; zakładki „Monitorowanie” nie ma; program i preparat z bieżącego kursu (`programPozaEdycji` modułu
punktów, ta sama reguła co monitor DocPro); masa i data pomiaru w nagłówku bloku, komunikat o braku masy wskazuje
Analizę; „Tylko odczyt” — podgląd bez zapisu; zapis obliczenia w wizycie strony głównej (`setVisitGhCalculation`)
działa — sprawdza go E2E; cele dotyku 44 px. „Dodaj punkt z tej wizyty” → Kontynuacja bierze dawkę z obliczenia (E3).
Kalkulator DocPro zostaje bez zmian do etapu 5. Opis: `docs/PATIENT_TREATMENT.md`, rejestr: `docs/clinical/ALGORITHMS.md`,
P-GH-WYDANIE-KARTA.

**Odbiór wykonania (decyzja właściciela 2026-12-09, „A–D i 1–14 według rekomendacji”, płótno „Makieta GH etap 3”, plansze
W0–W12 i ZW1–ZW5).** Przyjęte bez zmian: notka zaokrąglenia do kroku 0,1 mg zostaje; okres wybrany datą wraca po ponownym
otwarciu wizyty jako liczba dni (dokładna data — ewentualnie osobny PR z zapisem daty w wizycie); komunikat o skopiowaniu
zaleceń w bloku, nie w dymku; ostrzeżenie dawki poza zakresem jako bursztynowa linia bez blokady; dwa teksty Ngenli
z DocPro 1:1; przy „Inny okres” bez wiersza proponowanej daty; okno „Dodaj wizytę kontrolną” z wierszami DocPro; w oknie
punktu jedna linia przeliczenia na kg; stopka „Dawkę oblicza się w DocPro.” tam, gdzie bloku nie ma — do etapu 5; cztery
komunikaty błędów „Inny okres”; blok bez chwilowego „braku masy” przy zapisie i wczytaniu; jeden „Spróbuj ponownie”;
telefon T1–T3. Zakładki (ZW5): A — Karta w oknie ma „Punkty leczenia” (tylko odczyt), bez „Wydania leku”, do etapu 5;
kierunek na etap 5 (makieta przed etapem): „Wydanie leku” w Karcie w oknie tylko do odczytu — ostatnie zapisane obliczenie
z datą wizyty i zdanie „Dawkę obliczysz w Karcie pacjenta w Gabinecie, w otwartej wizycie.”; B — zakładka zostaje po
zapisie punktu, „Zapisz zmiany” i „Zakończ wizytę”, „Przegląd” wraca przy ponownym otwarciu pacjenta; C — przy pierwszym
punkcie kursu Karta sama pokazuje „Punkty leczenia”; D — wykonanie zgodne z Z1–Z5.

**Pytanie 13 (W7) — osobny PR po #1238.** Okno „Dodaj wizytę kontrolną” dowiązuje ostatni punkt kursu, gdy zgadzają się
preparat, program i dawka na kg (`VildaGhTerminarz.punktZgodnyZKarta`, `vilda_gh_dawka_dane.js`, wspólne dla Karty
i DocPro). Przy tej samej dawce na kg i innej masie wpis w Terminarzu dostaje mg/d i masę starego punktu (np. 1,10 mg/d
przy 38 kg zamiast 1,4 mg/d przy 47,6 kg z obliczenia). Decyzja: punkt dowiązywany tylko, gdy zgadza się też dawka w mg/d
i masa, w Karcie i w DocPro naraz; makieta przed kodem. **Makieta P1–P3 przyjęta 2026-12-09 („13.1–13.5 według
rekomendacji”):** masa porównywana do 0,1 kg, dawka do 0,01 mg/d (Ngenla: dawka tygodniowa / 7, jak `doseAbs` punktu);
punkt bez zapisanej masy nie jest dowiązywany — wpis z obliczenia; wpis bez dowiązania zapisuje się jak dziś przy braku
zgodnego punktu (bez `ghPointId`; gdy ostatni punkt to Włączenie z inną masą, rodzaj leku we wpisie „zmiana dawki”);
wpisy już zapisane w Terminarzu bez zmian; PR po scaleniu #1238. DocPro ma ten sam błąd (wspólna funkcja) — zrzuty
przed/po na planszach P1–P2. **Wykonane (SW 1.1.723, `vilda_gh_dawka_dane.js` 7):** reguła
we wspólnej `punktZgodnyZKarta`, Karta i DocPro naraz — `docs/clinical/ALGORITHMS.md`, P-GH-KONTROLA-DOWIAZANIE.

### Etap 4 — punkty leczenia w Karcie

- **Nie ładujemy obecnego monitora na `index.html`.** Jego kopia wierszy pomiarów i mostek punktów na stronie głównej
  stosują różne reguły deduplikacji na tych samych wierszach. W eksperymencie samo dołączenie skryptu usunęło dwa wiersze
  GH z historii pomiarów i oznaczyło wizytę jako zmienioną. Konflikt zależy od danych (punkt GH i wiersz ręczny w tym
  samym miesiącu wieku z różnymi wartościami); jak często występuje w prawdziwych kartotekach — nie sprawdzono.
- **4a — wpis:** rozbudowa istniejącego czytelnego wpisu (`vilda_gh_punkt_z_wiersza.js`, „Dodaj punkt GH”) o wejście
  z sekcji GH, pierwsze Włączenie i punkt z pomiaru bieżącej wizyty, wszystko przez `VildaGhPunkty`. Pierwsze Włączenie
  poza DocPro zmienia decyzję właściciela z 2026-10-07 — D11. **Zmiana 2026-12-02 (decyzja właściciela):** wspólna logika
  formularza zostaje i rośnie w `vilda_gh_punkt_z_wiersza.js`, a widok Karty (lista, okna) jest w nowym pliku w paczce
  interfejsu wizyt (D10), ładowanym przy otwarciu sekcji GH (zasada 7).
- **Makieta 4a zaakceptowana 2026-12-01** (wariant B — okno w dwóch krokach; płótno „Makieta GH 4a — warianty
  i widok w Karcie”, rząd R). Decyzje właściciela:
  1. punkt zapisuje się od razu (nie przy „Zapisz wizytę”), bez „Cofnij”;
  2. przyciski przy liście punktów; krótka lista (3 ostatnie i „pokaż wszystkie”) wchodzi do Karty już w 4a;
  3. Kontynuacja domyślnie zaznaczona; w polu dawki ostatnia podawana; przy Włączeniu pole puste;
  4. wynik IGF-1 domyślnie zwinięty;
  5. stopka „Dawkę oblicza się w DocPro.” tylko do etapu 3, link do DocPro do etapu 5 (etap 3: stopka zostaje tylko
     tam, gdzie bloku dawki nie ma — Karta w oknie i pacjent bez punktów);
  6. dwa sposoby dodania: „z tej wizyty” (pomiar z otwartej wizyty) i „punkt wsteczny” (pomiar wpisany ręcznie,
     bez tworzenia wizyty, z „Zapisz i dodaj kolejny” i „Wybierz z historii pomiarów”);
  7. edycja każdego punktu (wszystkie pola, także wiek, wzrost i masa — punkt nie jest powiązany z wizytą)
     i usuwanie z potwierdzeniem — w 4a;
  8. wyjątek od D4: punkt wsteczny, edycja i usuwanie działają także w trybie „Tylko odczyt”; otwartej wizyty
     wymaga tylko punkt „z tej wizyty”.
  Reguły kursu (`VildaGhPunkty`) sprawdzają także edycję i usuwanie; odmowa — jeden komunikat w oknie.
- **Decyzje właściciela z 2026-12-02** (przed kodowaniem 4a; doprecyzowanie makiety):
  1. **Zapis punktu w otwartej wizycie** = zapis całej wizyty, jak „Zapisz zmiany” — razem z innymi niezapisanymi polami
     formularza; w nowej wizycie powstaje wtedy jej zapis. Przy „Zapisz i dodaj kolejny” wizyta zapisuje się raz, po
     zamknięciu okna (zapis przy otwartym oknie potrafi utknąć za komunikatem AuthUI o konflikcie — zmierzone).
     Osobny zapis samego punktu w otwartej wizycie wymagałby zmiany zminifikowanego wskaźnika zapisu.
  2. **Reguły kursów przy edycji i usuwaniu:** odmowa, gdy po zmianie kursy byłyby sprzeczne (np. usunięcie Zakończenia
     między dwoma kursami skleja je w jeden z dwoma Włączeniami), oraz zakaz usunięcia jedynego Włączenia, po którym są
     dalsze punkty kursu (Włączenie poprawia się w edycji). Wdrożenie (rata 1, do akceptacji przy PR): niezmiennik
     „kurs z innymi punktami nie traci Włączenia” — obejmuje też edycję (zmiana rodzaju albo wieku Włączenia) i punkty
     kursu sprzed Włączenia, nie tylko dalsze; szczegóły i przypadki: `docs/clinical/ALGORITHMS.md`, P-GH-PUNKTY-ZMIANA.
     Dodawanie punktu sprawdza dotychczasowa reguła rodzaju (`sprawdzRodzaj`), jak w DocPro i na Starcie. DocPro do
     etapu 5 tych reguł nie stosuje.
  3. **Krótka lista:** zawsze 3 najnowsze punkty i „pokaż wszystkie” — także po zapisie (plansza R4 z czterema wierszami
     to odstępstwo przyjęte); komunikat nad listą mówi, co zapisano.
  4. **Jeden punkt na miesiąc wieku:** po zapisie punktu z tej wizyty „Dodaj punkt z tej wizyty” jest nieaktywny
     z powodem (punkt poprawia się przez „Edytuj”); ta sama blokada dla punktu wstecznego i zmiany wieku w edycji
     (jak „Dodaj punkt GH” na Starcie; DocPro nie blokuje). Powód: punkt łączy się z wierszem pomiaru tylko miesiącem
     wieku.
  5. **Kafle wskaźników** (panel z AuthUI) w nowej wizycie liczą się z ostatniej zakończonej wizyty, więc zmieniają się
     dopiero po „Zakończ wizytę”. Właściciel chce przeliczenia od razu — wymaga to panelu napisanego od nowa (etap 4c,
     wymaganie zapisane tam). Do tego czasu komunikat po zapisie w nowej wizycie: „… Wskaźniki przeliczą się po
     zakończeniu wizyty.”; w edycji wizyty i w „Tylko odczyt” — „Wskaźniki przeliczone.” (R4).
  6. Widok Karty w nowym pliku (punkt „4a — wpis” wyżej).

  Rozstrzygnięcia wykonawcy przedstawione właścicielowi 2026-12-02 (bez sprzeciwu):
  - „Tylko odczyt”: punkt wsteczny, edycja i usunięcie zapisują się jako poprawka **najnowszej** wizyty (nowa rewizja —
    licznik rewizji wizyty, nie wersja do przywrócenia; bez tworzenia wizyty — jak zapis edytowanej wizyty
    (`revisionTarget`): `updateSnapshotPayload` w miejscu), z warunkiem rewizji (`expectedVisit`). Przy oglądaniu
    starszej wizyty z historii te działania są nieaktywne z powodem. Punkty nie mają nagrobków: przeniesienie najnowszej
    wizyty do kosza albo „Przywróć wersję” cofa też takie poprawki. Sprostowanie (rata 3, 2026-12-04, sprawdzone na
    prawdziwym sejfie): poprawka w miejscu nie tworzy wersji, więc wersji sprzed niej nie ma; „Przywróć tę wersję”
    starszej wizyty zapisuje nową wersję tamtej wizyty i nie zmienia najnowszej (poprawka zostaje); kosz najnowszej wizyty
    zabiera cały jej zapis razem z poprawką (`docs/clinical/ALGORITHMS.md`, P-GH-PUNKTY-KARTA, rata 3, ograniczenie (5)).
  - Dawka domyślna („ostatnia podawana”) tylko wtedy, gdy schemat dawki poprzedniego punktu jest znany i zgodny
    z preparatem w oknie; inaczej pole puste z powodem (bez tej reguły podpowiedź mogłaby podwoić dawkę Increlexu albo
    pomnożyć tygodniową ×7).
  - Trzy raty (osobne PR-y do `audyt`, po kolei): 1 — reguły i dane; 2 — lista punktów, „Dodaj punkt z tej wizyty”
    i Włączenie; 3 — punkt wsteczny, edycja, usuwanie, „Tylko odczyt” i „Wybierz z historii pomiarów”.
- **4a, rata 1 (scalona — #1185, 2026-12-03): reguły i dane, bez zmian widocznych dla użytkownika.** `VildaGhPunkty` wersja 5:
  reguła zmiany listy dla edycji i usuwania (`sprawdzZmiane`, `sprawdzUsuniecie`, `usun` — decyzja 2 wyżej; poprawka
  samych wartości nigdy nie jest odrzucana), dawka podawana z punktu (`podawanaZPunktu`, puste pole przy nieznanym albo
  innym schemacie dawki i przy wyniku niedodatnim); `VildaGhDawka`: `opisDawkiPunktu` i `zakresProgramu` (przeniesienia
  1:1 z monitora i kalkulatora, testy różnicowe). Bramki wersji monitora i panelu wiersza → 5. Reguły do akceptacji
  klinicznej właściciela: `docs/clinical/ALGORITHMS.md`, P-GH-PUNKTY-ZMIANA. `VildaGhPunktZWiersza` wersja 2 (eksporty,
  `zajetyMiesiac`) weszła w racie 2. Delegacja monitora do `VildaGhDawka.opisDawkiPunktu` i `KOMUNIKATY.programOkno`
  przechodzą do etapu 5 (rozstrzygnięcie wykonawcy raty 2, 2026-12-03: okno Karty ma zawsze wybrany program i preparat,
  więc odmowa „program i preparat” jest w nim nieosiągalna; zmiana monitora i `docpro.html` nie jest potrzebna Karcie,
  a równość tekstów pilnuje test różnicowy raty 1). DocPro i panel wiersza w racie 1 zmieniają tylko bramki.
- **4a, rata 2 (scalona — #1189, 2026-12-03): lista punktów, „Dodaj punkt z tej wizyty” i Włączenie.** Nowy plik
  `vilda_gh_punkty_karta.js` (`VildaGhPunktyKarta` wersja 1) w paczce interfejsu wizyt (61 członków po scaleniu #1186; budżet instalacji
  600/600 żądań bez zmian), ładowany na żądanie przez `vilda_patient_treatment_ui.js`, gdy sekcja GH ma wymiary
  (zasada 7 spełniona; błąd ładowania — „Spróbuj ponownie”, moduł innej wersji — „Odśwież aplikację”). W sekcji GH:
  blok „Punkty leczenia” (3 najnowsze i „pokaż wszystkie”, przycisk „Dodaj punkt z tej wizyty”, u pacjenta bez punktów
  „Włącz leczenie z tej wizyty”), okno w dwóch krokach (na telefonie arkusz dolny), Zakończenie i Włączenie (także
  wznowienie). Zapis punktu = zapis wizyty (decyzja 1) przez aktora modułu, z komunikatem w bloku (decyzja 5). Nagłówek
  i lista liczą się z listy roboczej otwartej wizyty (kafle AuthUI — z wersji pokazanej). Stopka „Dawkę oblicza się
  w DocPro.” z linkiem do DocPro. Gabinet wystawia `visitActions`/`runVisitAction` (linki „Nowa wizyta”, „Edytuj wizytę
  z …” w trybie „Tylko odczyt”; zachowanie nagłówka bez zmian; linki usunięte 2026-12-05 — niżej). Stany, teksty,
  ścieżka zapisu i ograniczenia (m.in. zakres programu bez źródła klinicznego — D12): `docs/clinical/ALGORITHMS.md`,
  P-GH-PUNKTY-KARTA. Pytania Q1–Q9
  (Karta w oknie, edycja starszej wizyty, zdanie nad kaflami w nowej wizycie, „Anuluj” przy pustej liście, pełna
  etykieta programu, ostrzeżenie pod polem dawki, wiek kostny w linii pomiaru, ostrzeżenie o różnym pomiarze, mg/kg/d
  w szerokościach pośrednich) — decyzja właściciela 2026-12-03: wszystkie warianty zalecane (Q1–Q8 każdy w jednej
  stałej modułu; Q9 = A: blok do 800 px poza telefonem pokazuje mg/kg/d na końcu drugiej linii). Rata 3: punkt
  wsteczny, edycja, usuwanie, „Tylko odczyt”.
- **4a, rata 3 (scalona — #1205, 2026-12-05): punkt wsteczny, edycja, usuwanie i „Tylko odczyt”.** SW 1.1.690; `VildaGhPunktyKarta` wersja 2
  (razem z `GH_POINTS_VERSION` gospodarza; `VildaGhPunkty` zostaje 5 — zmieniają się tylko teksty odmów usunięcia,
  decyzje P-7 i P-8). W bloku: „Dodaj punkt wsteczny” (okno R9, na telefonie arkusz R12; pomiar wpisany albo z „Wybierz
  z historii pomiarów” — zapisane wizyty tego pacjenta, bez luster punktów), „Edytuj” w każdym wierszu (okno R10, wszystkie
  pola punktu, także program) i „Usuń punkt” z potwierdzeniem w miejscu stopki (R11). Dwa kanały zapisu: otwarta wizyta
  — lista robocza i JEDEN zapis wizyty po zamknięciu okna (także po kilku „Zapisz i dodaj kolejny”); „Tylko odczyt”
  najnowszej wizyty — poprawka listy punktów w miejscu (`updateSnapshotPayload` z `expectedVisit`, bez nowej wizyty i bez
  nowej wersji), potem przeładowanie pokazanej wizyty. Reguła zmiany listy z raty 1 działa w Karcie; jeden punkt na
  miesiąc wieku obejmuje punkt wsteczny i zmianę wieku; każde pole liczbowe okna przyjmuje przecinek („1,2” mg/d = 1,2).
  Decyzje właściciela 2026-12-03 (A1–A9, „wszystkie zalecane”). Decyzje właściciela 2026-12-04: 10 A — Karta poprawia
  kopię pomiaru punktu w historii pomiarów (`intake.history`, `growthBasic`) w tym samym zapisie, w obu kanałach (zmiana
  wartości albo wieku — kopia za punktem, usunięcie — kopia znika ze zdaniem w pasku potwierdzenia; punkt z prawdziwego
  pomiaru — bez zmian; DocPro — kopie w historii spożycia po usunięciu punktu znikają od #1201/#1202, zmiana pomiaru punktu i `growthBasic` — osobne zadanie); 12 A — punkt wsteczny i zmiana punktu do miesiąca wieku z innym
  pomiarem (różnica wzrostu albo masy > 0,05) odmawiane, także zmiana wzrostu albo masy punktu w TYM SAMYM miesiącu, gdy
  jest w nim inny pomiar (taki punkt, np. z DocPro, da się poprawić co do dawki, programu, preparatu i IGF-1 albo przenieść
  do innego miesiąca); miesiąc z dwoma różnymi pomiarami nie przyjmie żadnego punktu (tekst „różne pomiary … Zmień wiek.”); 11 A — usunięcie ostatniego punktu w otwartej wizycie
  nieaktywne z powodem (w „Tylko odczyt” działa); telefon (≤ 600 px) — pole „Program” z samym kodem programu (komputer —
  pełna nazwa, Q5) i imię pacjenta w małym tekście nagłówka arkusza (odstępstwo od R12, z wielokropkiem przy braku
  miejsca); teksty robocze wykonawcy przyjęte (do akceptacji w PR zostają warianty 12 A „Wpisz te same wartości albo zmień
  wiek.” i „W tym miesiącu wieku są już różne pomiary: … oraz …. Zmień wiek.”); przyjęte ograniczenia: poprawka w „Tylko odczyt” bez wersji, komunikat „Zapisano poprawkę…” poza ekranem
  i jedno martwe Wstecz, utrata niezapisanych pól okna po powrocie z innego panelu, Kontynuacja wsteczna przed
  Włączeniem, usunięcie punktu bez ostrzeżenia (RW-18), opis wpływu na wartości pochodne; luka Włączenia sprzed lat —
  do etapu 5 (niżej). Stany, okna, ścieżki zapisu, przypadki i znane ograniczenia: `docs/clinical/ALGORITHMS.md`,
  P-GH-PUNKTY-KARTA, rata 3.
- **4a, notka bez linków wizyty (decyzja właściciela 2026-12-05; scalona — #1209).** Notka pod przyciskami bloku nie ma już linków
  „Nowa wizyta” i „Edytuj wizytę z …” (powielały przyciski nagłówka Gabinetu; zasada: jak najmniej powielonych etykiet
  w UI) — we wszystkich stanach, w których były: lista punktów w „Tylko odczyt” (stan 5, podstany 5a–5e) i pacjent bez
  punktów (R6). Tekst notki i dobór zdania (edycja wizyty dostępna albo nie) bez zmian. Świadome odstępstwo od makiety
  R5/R6. `VildaGhPunktyKarta` zostaje w wersji 2; `VildaHomeGabinet.runVisitAction` zostaje w API Gabinetu, ale nic go
  już nie wywołuje (do decyzji: usunąć w osobnym PR). `docs/clinical/ALGORITHMS.md`, P-GH-PUNKTY-KARTA, rata 3, podwpis
  z 2026-12-05.
- **4a, R-01 — bez zmian punktów poza wizytą (decyzja właściciela 2026-12-07; PR #1220).** Zasady dokumentacji medycznej
  (`docs/clinical/EDM_AGENT_GUIDE.md` § 2 pkt 1, rozbieżność R-01): punkty dodaje się, poprawia i usuwa tylko
  w rozpoczętej albo edytowanej wizycie. W „Tylko odczyt” blok nie ma „Dodaj punkt wsteczny”, „Dodaj punkt z tej wizyty”,
  „Edytuj” ani notki (makieta etapu 3, plansza E4). Przełącznik `DECYZJE.zmianyPozaWizyta = false`; kanał „poprawka”
  raty 3 zostaje w kodzie, nieosiągalny z interfejsu (decyzja 3 A: usunięcie kodu — osobna decyzja), a jego testy działają
  na wariancie modułu z przełącznikiem `true`. Pacjent bez punktów, otwarta wizyta, edycja starszej wizyty i Karta w oknie
  — bez zmian. `docs/clinical/ALGORITHMS.md`, P-GH-PUNKTY-KARTA, rata 3, podwpis z 2026-12-07.
- **4b — pozostałe działania na punktach** z DocPro w Karcie (edycja, usuwanie i punkt wsteczny są w 4a).
- **4c — tabela i wskaźniki** jako czytelny moduł na podstawie odtworzonego źródła (etap 2). Wymaganie właściciela
  z 2026-12-02: kafle wskaźników przeliczają się od razu po zapisie punktu, także w nowej wizycie (lista robocza
  wizyty, nie ostatnia zakończona wizyta).
  **Decyzje właściciela 2026-12-09** (makieta etapu 4c, plansze D1–D3, N1–N7, T1–T2, Q; odpowiedzi „1–14 według
  rekomendacji” ze zmianą pyt. 12, potem 9a, 12a i 12b):
  1. Tabela wskaźników każdego punktu w zakładce „Analiza”, pod kaflami „Wzrastanie” (N1); „Punkty leczenia” bez tabeli.
  2. Trzy widoki przełączane przyciskami: wartości, zmiana od włączenia, zmiana od poprzedniego punktu (N2).
  3. Najnowszy punkt na górze, wiersz „ta wizyta” zaznaczony.
  4. Zdanie B.64 słowo w słowo jak w DocPro — w „Przeglądzie” pod kaflami i w „Analizie” pod tabelą, czerwone poniżej
     progu (N4).
  5. Po zapisie, poprawie i usunięciu punktu od razu przeliczają się „Przegląd”, „Analiza”, zdanie B.64 i „Trend dawki”,
     bez linii „przeliczą się po zakończeniu wizyty” (N3).
  6. Prognoza wzrostu ostatecznego w 4c jak dziś, z własną linią „przeliczy się po zakończeniu wizyty”; przejście na dane
     z tej wizyty — osobny krok z makietą.
  7. Liczby te same co w DocPro, sprawdzone testem; zmienia się tylko zapis. Wyjątek: tempo (12b). DocPro bez zmian do
     etapu 5, poza 12a.
  8. „Zmiana tempa od włączenia” liczona od pierwszego tempa w leczeniu, jak w DocPro, z opisem pod tytułem tabeli.
  9. „Odpowiedź na leczenie wg preparatu” tylko przy co najmniej dwóch preparatach. **9a:** zostają dzisiejsze kafle
     Karty w „Analizie” (bez nowej tabeli); w 4c tylko przeliczają się od razu.
  10. W „Punktach leczenia” przy punkcie wiek kostny (gdy wpisany) i preparat (gdy kurs ma więcej niż jeden); IGF-1
      zostaje w „Trendzie dawki”.
  11. Kafle wyglądają jak dziś, przepisane do czytelnego kodu; tempo zawsze z jednym miejscem po przecinku („5,0”).
  12. Kolor kafla tempa — kolory wyników aplikacji: poniżej 2 cm/rok czerwony (`--danger`), od 2 do 3 cm/rok włącznie
      bursztynowy (`--warning`), powyżej 3 cm/rok turkusowy (`--primary`); bez tempa szary. **12a:** granice liczone na
      tempie zaokrąglonym do 0,1, czyli na liczbie widocznej (1,9 czerwony, 2,0–3,0 bursztynowy, 3,1 turkusowy); zdanie
      B.64 porównuje z progiem 2 cm/rok tę samą zaokrągloną liczbę, w Karcie i w DocPro naraz (dziś przy 1,95–1,99 pisze
      „2,0 cm/rok — poniżej progu”).
      **12b (N7):** tempo tylko z odstępu co najmniej 180 dni, wariant A — dla każdego punktu od niego wstecz do
      najbliższego wcześniejszego punktu tego samego kursu oddalonego o co najmniej 6 mies. (punkty mają wiek w pełnych
      miesiącach: 6 mies. to zawsze ≥ 181 dni, 5 mies. najwyżej 153). Kafel tempa, wiersz „ta wizyta” i zdanie B.64
      pokazują tę samą liczbę, zawsze z ostatnim pomiarem. Bez takiego punktu — bez tempa, także w tabeli: kafel „—”
      z dopiskiem „odstęp N mies. — tempo od 6 mies.”, bez zdania B.64. To zastępuje w Karcie zapasowe tempo „krótki
      odstęp” z P-TEMPO decyzji 1 (2026-09-15). Przy wizytach co co najmniej 6 mies. wynik jest ten sam co w DocPro;
      przy nieregularnych tabela Karty różni się od DocPro, który zostaje bez zmian do etapu 5.
  13. Telefon jak T1–T2.
  14. Trzy PR: **4c-1** czytelny moduł wskaźników z testem zgodności z DocPro, bez widocznej zmiany; **4c-2** tabela,
      przełącznik widoków, zdanie B.64, kolory kafla tempa oraz 12a i 12b; **4c-3** przeliczanie od razu i dopiski
      w liście punktów.
  **4c-1 (2026-12-09):** czytelny moduł `vilda_gh_wskazniki.js` (`VildaGhWskazniki`) z regułą tempa 12b i kolorem
  12/12a, jeszcze nieładowany przez żadną stronę; test różnicowy z prawdziwym monitorem DocPro
  `tests/unit/gh-wskazniki.test.mjs`. `docs/clinical/ALGORITHMS.md`, P-GH-WSKAZNIKI.
  **4c-2 (2026-12-09):** Karta liczy z modułu kafel tempa (12b, kolory 12/12a, zapis „7,0”), w „Analizie” tabelę
  „Wskaźniki w kolejnych punktach” z trzema widokami i zdanie B.64 (w „Przeglądzie” pod kaflami, w „Analizie” pod
  tabelą); 12a w zdaniu B.64 także w DocPro. Zrzuty z działającego kodu: makieta etapu 4c, plansze R1–R5; odbiór
  wykonania przyjęty 2026-12-09 („1–2 według rekomendacji”, plansza R6): wykonanie zgodne z makietą, wiersz „ta wizyta”
  przechodzi do 4c-3 (dopiero tam punkt tej wizyty jest w tabeli przed „Zakończ wizytę”). Kurs bez Włączenia: przycisk
  „Zmiana od 1. punktu” (reguła Karty „od 1. punktu” bez Włączenia). `docs/clinical/ALGORITHMS.md`, P-GH-WSKAZNIKI, „Na ekranie (4c-2)”.
  **4c-3 — decyzje właściciela 2026-12-10** (makieta etapu 4c, plansze S1–S7; odpowiedź „1–8 według rekomendacji”):
  1. W nowej wizycie po zapisie, poprawie, usunięciu i unieważnieniu punktu „Przegląd”, „Analiza” (kafle, tabela, zdanie
     B.64, kafle „wg preparatu”, nagłówek „ostatnia kontrola w wieku …”) i „Trend dawki” od razu uwzględniają punkt tej
     wizyty; linia „Wskaźniki z wizyty z … — przeliczą się po zakończeniu wizyty.” znika (S1–S2).
  2. Wiersz „ta wizyta” w tabeli „Wskaźniki w kolejnych punktach” wygląda jak w „Punktach leczenia” (tło i odznaka
     „ta wizyta”) i jest zaznaczony w każdej wizycie otwartej w Gabinecie: nowej, w edycji i „Tylko odczyt” (S3).
     W nowej wizycie i w edycji to ten sam punkt, który zaznacza lista punktów; w „Tylko odczyt” — punkt pokazanej
     wizyty (lista punktów nie ma wtedy odznaki, jak dotąd).
  3. Prognoza wzrostu ostatecznego zostaje z zapisanej wizyty; tylko w nowej wizycie pod jej kaflami linia „Prognoza
     z wizyty z DD.MM.RRRR — przeliczy się po zakończeniu wizyty.”. Bez zapisanej prognozy — bez linii (S2).
  4. Teksty w nowej wizycie jak dziś w edycji wizyty: po zmianie „Wskaźniki przeliczone.”, w paskach potwierdzenia
     „Wskaźniki zostaną przeliczone.” i „— zostaną przeliczone.” (S4).
  5. Komputer: preparat pod dawką na kilogram (tylko gdy kurs ma więcej niż jeden preparat), wiek kostny pod pomiarem
     („wiek kostny 12,0 l.”, tylko gdy wpisany) (S3).
  6. Telefon (dawka na kilogram ukryta): preparat i wiek kostny w trzeciej linii wiersza, np. „Genotropin 12 mg · wiek
     kostny 12,0 l.” (S6).
  7. Pierwsze Włączenie w nowej wizycie u pacjenta bez punktów: karta z zakładkami od razu, otwarta na „Punktach
     leczenia”, z komunikatem „… Wskaźniki przeliczone.” zamiast „Wskaźniki leczenia pojawią się po zakończeniu wizyty.” (S5).
  8. Jeden PR dla całego 4c-3.
  **4c-3 — odbiór i poprawka „ta wizyta” (decyzje właściciela 2026-12-10, „U5 1–3 i V 1–5 według rekomendacji”;
  makieta etapu 4c, plansze U1–U5 i V1–V3):**
  - U5: wykonanie U1–U4 zgodne z makietą S1–S6 (1); w „Tylko odczyt” lista „Punkty leczenia” bez odznaki „ta wizyta”,
    tabela w „Analizie” z odznaką (2); zielone „0,00” kafla „Odpowiedź (ΔhSDS)” przy jednym punkcie — osobny mały PR
    z makietą (3).
  - V (zgłoszenie innego agenta, potwierdzone na danych fikcyjnych): odznaka „ta wizyta” w liście i w tabeli tylko przy
    punkcie dodanym w tej wizycie i z jej miesiąca wieku — id punktu nie ma na liście żadnej wizyty zapisanej przed nią;
    bez pewnego powiązania (historia się wczytuje, błąd odczytu) — bez odznaki (1); ostrzeżenie o innym pomiarze tylko
    dla takiego punktu (2); dymek przycisku przy miesiącu zajętym przez punkt dodany wcześniej: „W tym miesiącu wieku
    jest już punkt leczenia — jeden punkt na miesiąc.”, przy punkcie dodanym w tej wizycie — jak dotąd (3); w „Tylko
    odczyt” i w edycji starszej wizyty wcześniejsze są tylko wizyty z wcześniejszą datą pomiaru (ten sam dzień — też
    wcześniej) (4); w PR 4c-3 (5).
  **4c-3 (2026-12-10):** sekcja GH Karty w Gabinecie (`vilda_patient_treatment_ui.js`) buduje kartę GH z listy roboczej
  otwartej wizyty przez `VildaKartaGh.zbuduj` (`vilda_auth_ui.js`; kontekst — płeć, siatka, zaawansowane obliczenia, data
  pokazanej wizyty — zapisany przy budowie Karty w Gabinecie) i zaznacza wiersz „ta wizyta” przez
  `VildaKartaGh.oznaczWizyte` (wersja 2: id punktu dodanego w tej wizycie z `VildaGhPunktyKarta.punktWizyty`; wiek
  wizyty z formularza otwartej wizyty albo z pokazanej wersji w „Tylko odczyt”). Reguła V: `punktDodanyWWizycie`.
  Teksty bloku punktów: `DECYZJE.przeliczanieOdRazu`; dopiski wiersza: `wielePreparatow`, `dopiskiWiersza`
  (`vilda_gh_punkty_karta.js`). Gdy karty z listy roboczej nie da się zbudować (brak API albo kontekstu), sekcja zostaje
  przy karcie zapisanej wizyty z dotychczasową linią „przeliczą się po zakończeniu wizyty”. `docs/clinical/ALGORITHMS.md`,
  P-GH-WSKAZNIKI, „Na ekranie (4c-3)”.
  **Po 4c-3 — zakładki i zapis punktu (decyzje właściciela 2026-12-10, „G 1–4 i F 1–5 według rekomendacji”; makieta
  etapu 4c, plansze G1–G3 i F1–F3):**
  - G (zakładki): zakładka nie podnosi się ani nie powiększa — po stuknięciu na telefonie i pod kursorem na komputerze
    (1); to samo w pozostałych przełącznikach `.vilda-oba-seg` — karta „Kontrola otyłości”, „Cykle leczenia”,
    przełącznik wykresu dawki otyłości; jedna reguła stylu (2); na komputerze, tylko przy myszy, zakładka pod kursorem
    (nie wybrana) dostaje jasne tło, jak zakładki karty pacjenta; na telefonie nic (3); jeden mały PR (4). Wykonanie:
    `vilda_auth_ui.css`, reguła po pasku zakładek karty GH.
  - F (sekcja „Leczenie” po zapisie w otwartej wizycie): sekcja zostaje na miejscu i zmienia się raz, gdy nowe dane są
    gotowe — bez „Wczytywanie dokumentacji leczenia…” i bez starej karty z zapisanej wizyty (1); strona się nie
    przewija, wybrana zakładka zostaje (2); fokus zostaje na linii stanu przez cały zapis („Zapisywanie wizyty…” →
    „Zapisano punkt…”), komunikat czytany raz (3); dotyczy każdego zapisu w otwartej wizycie — dodanie, poprawa,
    usunięcie i unieważnienie punktu, „Zapisz zmiany” — na komputerze i telefonie; „Zakończ wizytę” też bez migania
    (4); osobny PR po PR zakładek, test E2E na spowolnionym procesorze (5). Wykonanie:
    `docs/PATIENT_TREATMENT.md`, „Sekcja „Leczenie” po zapisie w otwartej wizycie” — moduł leczenia odświeża się bez
    „Wczytywanie” i przechodzi do nowej Karty (`park` / `adopt`), sekcja GH wymienia panel karty z blokami przeniesionymi
    `moveBefore`, linia stanu bloku punktów zostaje tym samym elementem, „Zakończ wizytę” zostawia Kartę tej samej wizyty
    na miejscu, a położenie strony przy przebudowie wraca w tym samym zadaniu (przewijanie na ten czas natychmiastowe);
    testy: `tests/e2e/home-gabinet-gh-zapis-bez-migania.spec.mjs` i `…-mobile.spec.mjs` (procesor ×4).
  **U5.3 — kafel „Odpowiedź (ΔhSDS)” przy jednym punkcie (decyzje właściciela 2026-12-11, „H 1–8 według rekomendacji”;
  makieta etapu 4c, plansze H1–H3):** przy jednym punkcie bieżącego kursu początek i koniec to ten sam punkt, więc
  ΔhSDS wychodził 0,00 i był zielony. Teraz „Odpowiedź (ΔhSDS)” w „Przeglądzie” i w „Analizie”, w Gabinecie i w Karcie
  w oknie: „—” w zwykłym kolorze (1) z podpisem „po następnej kontroli” (2); „Przyrost całkowity” („Przyrost od 1.
  punktu”) tak samo zamiast „0,0 cm” (3); pasek leczenia Karty w oknie bez części „ΔhSDS” (4); „Tempo wzrastania” jak
  dotąd — „—” bez podpisu, bo tempo ma własną regułę 6 mies. (5); to samo po wznowieniu, gdy nowy kurs ma jeden punkt;
  kurs W2 (Kontynuacja po Zakończeniu) zostaje przy „brak Włączenia po Zakończeniu” (6); DocPro bez zmian do etapu 5
  (7); osobny mały PR (8). Wykonanie: `vilda_auth_ui.js` (`kl`, `Gw_PO_KONTROLI`); `docs/clinical/ALGORITHMS.md`,
  P-GH-JEDEN-PUNKT.
  **L — pacjent leczony wcześniej: pierwszy punkt jako Kontynuacja (decyzje właściciela 2026-12-11, „L 1–12 według
  rekomendacji”; makieta etapu 4c, plansze L1–L3):** zamiast zamiany dotychczasowego Włączenia na Kontynuację (pierwsza
  propozycja L2 — odrzucona: punkt, który był Włączeniem, nie staje się potem Kontynuacją) Karta działa jak DocPro:
  pierwszy punkt z pomiarem tej wizyty może być Kontynuacją, a Włączenie i wcześniejsze punkty lekarz dopisuje potem
  wstecz. Pacjent bez punktów ma obok „Włącz leczenie z tej wizyty” drugorzędny przycisk „Kontynuuj leczenie z tej
  wizyty” (1–2); opis nad przyciskami „Pierwszy punkt kursu z pomiarem tej wizyty: „Włączenie leczenia” albo — gdy pacjent
  był już leczony wcześniej — „Kontynuacja leczenia”.”, okno „Kontynuacja leczenia” z podpowiedzią „Pacjent był leczony
  wcześniej (np. w innym ośrodku). Włączenie leczenia i wcześniejsze punkty dopiszesz potem przez „Dodaj punkt
  wsteczny”.” i przyciskiem „Zapisz Kontynuację” (3); dopóki bieżący kurs nie ma Włączenia, nad tabelą linia „Kurs bez
  „Włączenia leczenia”. Gdy znasz początek leczenia, dopisz go przez „Dodaj punkt wsteczny”.” — tylko tam, gdzie jest
  „Dodaj punkt wsteczny” (Gabinet, otwarta wizyta) (4); okno punktu wstecznego bez zmian — przy kursie bez Włączenia
  domyślnie „Włączenie leczenia”, „Zapisz i dodaj kolejny” do kolejnych punktów (5); żaden punkt nie zmienia rodzaju,
  „Edytuj” Włączenia na Kontynuację w kursie z innymi punktami zablokowane jak dotąd (6); pomyłka w tej samej wizycie
  (jedyny punkt to Włączenie z tej wizyty) — jak dotąd „Edytuj” na Kontynuację albo „Usuń punkt” i „Kontynuuj leczenie
  z tej wizyty”; dymek nieaktywnego „Dodaj punkt wsteczny” bez zmian (7); pacjenci, którym od 2026-12-03 Karta zapisała
  Włączenie zamiast Kontynuacji i którzy mają co najmniej 2 punkty — poprawka w DocPro (dwa kroki) do etapu 5; pytanie
  wraca przed etapem 5 (8); wcześniejszy zakończony kurs — osobny krok z makietą (9); DocPro bez zmian do etapu 5 (10);
  telefon — przyciski jeden pod drugim (11); jeden PR (12). Model punktów i reguły kursów bez zmian (Kontynuacja
  wsteczna sprzed Włączenia dalej przyjmowana — ograniczenie (13) z 2026-12-04). Wykonanie: `vilda_gh_punkty_karta.js`
  (`DECYZJE.pierwszyPunktKontynuacja`, `kursBezWlaczenia`), `vilda_patient_treatment_ui.css`,
  `vilda_home_patient_native.js` (fokus po przebudowie); `docs/clinical/ALGORITHMS.md`, P-GH-PIERWSZA-KONTYNUACJA.
  **M — naprawa uszkodzonych punktów w Karcie (decyzje właściciela 2026-12-11, „M 1–12 według rekomendacji”; makieta
  etapu 4c, plansze M1–M5):** Karta nie odsyła już z naprawą listy do DocPro. Uszkodzony wpis bez danych: pod
  ostrzeżeniem przycisk „Usuń uszkodzony wpis” („Usuń uszkodzone wpisy (n)”) (1), jedno kliknięcie bez paska
  potwierdzenia (2), linia „Usunięto 1 uszkodzony wpis bez danych. Pozostałe punkty się nie zmieniły.”, przyciski od
  razu aktywne (3). Powtórzony identyfikator: ostrzeżenie wymienia oba punkty („Dwa punkty na liście (9 l. 6 mies.
  i 9 l. 0 mies.) mają ten sam identyfikator, więc nie da się ich bezpiecznie edytować ani usuwać. Napraw
  identyfikatory — dane punktów się nie zmienią.”), wiersze mają dopisek „ten sam identyfikator”, pod ostrzeżeniem
  „Napraw identyfikatory” (4); naprawa: dokładna kopia innego punktu znika, punkt z innymi danymi dostaje nowy
  identyfikator, dane żadnego punktu się nie zmieniają (5) — kopia to te same dane we wszystkich zapisanych polach poza
  identyfikatorem, także zagnieżdżonych (poprawka po uwadze z przeglądu do PR #1260, 2026-12-11: wcześniej punkt różny
  tylko w polu zagnieżdżonym znikał jako kopia); pozostałe porównania punktów (okno „Edytuj” / „Usuń punkt”, sprawdzenie zapisu,
  przebudowa karty) celowo zostają bez pól zagnieżdżonych — decyzja właściciela 2026-12-11, uzasadnienie w
  `docs/clinical/ALGORITHMS.md` P-GH-ODCISK-PUNKTU; punkt z nowym identyfikatorem, który był w zapisanej
  wcześniejszej wizycie, dalej liczy się jako punkt z wcześniejszej wizyty (usuwa się tylko przez „Unieważnij punkt”) —
  rozpoznanie po identyfikatorze sprzed naprawy (nowy identyfikator to pierwotny z dopiskiem „~n1”), niezależne od
  danych, więc trwa także po poprawce dawki — poprawka po uwadze przeglądu do PR #1260 (6); obie naprawy bez notatki w Notatkach (7); naprawa tam, gdzie „Dodaj punkt
  wsteczny” (otwarta wizyta w Gabinecie), poza nią ostrzeżenie mówi, gdzie naprawić (8); dymki przycisków i panel
  „Zapisz jako punkt leczenia GH” na Starcie wskazują Kartę zamiast „Naprawa: DocPro → …” (9); DocPro: „Usuń” punktów
  z powtórzonym identyfikatorem nieaktywny z dymkiem „Dwa punkty mają ten sam identyfikator — napraw je w Karcie
  pacjenta.” (10); telefon jak M2–M3 (11); jeden PR (12). Wykonanie: `vilda_gh_punkty_karta.js` (`naprawListe`,
  `naprawUszkodzone`, `naprawIdentyfikatory`, `kanalNaprawy`, `wczesniejszePunkty` z listą, `idPrzedNaprawa`), `vilda_gh_punkt_z_wiersza.js`
  (`TEKSTY.naprawa`), `gh_therapy_monitor.js` (M 6, M 10), `vilda_patient_treatment_ui.css`;
  `docs/clinical/ALGORITHMS.md`, P-GH-NAPRAWA.
- **WK i ZM — jeden punkt na wiek (decyzje właściciela 2026-12-11; makieta etapu 4c, plansze WK1–WK6):** uwaga innego
  agenta — DocPro zapisał wcześniejsze Włączenie i późniejszą Kontynuację w jednym wieku (10 l. 5 mies.), a Karta odmówiła
  dopisania Włączenia. WK 1–4 „według rekomendacji”: reguła „jeden punkt leczenia na wiek w latach i miesiącach” zostaje
  w Karcie, także dla pary Włączenie i Kontynuacja (1); teksty Karty mówią, co zrobić, gdy leczenie zaczęło się w tym
  samym wieku — najpierw makieta (2); DocPro do etapu 5 odmawia punktu w zajętym wieku tym samym tekstem co Karta (3);
  wykrywanie i naprawa par już zapisanych w DocPro — makieta przed etapem 5, razem z L 8 (4). ZM 1–9 „według
  rekomendacji”: podpowiedź w oknie „Kontynuacja leczenia” (1); odmowa Włączenia wstecznego w wieku jedynej Kontynuacji
  z podpowiedzią „Edytuj › Rodzaj punktu”, w wersji „z tej wizyty” i „z wcześniejszej wizyty” (2); inne zajęte wieki —
  tekst ogólny (3); „Edytuj” Kontynuacji na Włączenie bez zmian (4); DocPro odmawia punktu wstecznego i przycisków
  Włączenie / Kontynuacja / Zakończenie w zajętym wieku (5) oraz „Edytuj” ze zmianą wieku na zajęty (6), tylko tekstem
  ogólnym (7); telefon jak WK4 (8); jeden PR po #1260 (9). Brzmienie: właściciel odrzucił zwrot „w tym miesiącu wieku”
  („brzmi nie po polsku”) — każdy tekst podaje konkretny wiek; siedem brzmień z planszy WK6 przyjętych „tak, wszystkie
  siedem w tym samym PR” (także cztery dotychczasowe komunikaty z tym zwrotem: dymek „Dodaj punkt z tej wizyty” i trzy
  komunikaty o innym pomiarze). Wykonanie: `vilda_gh_punkty_karta.js` (`tekstZajetegoWieku`), `vilda_gh_punkt_z_wiersza.js`
  (`TEKSTY.zajetyMiesiac`), `gh_therapy_monitor.js` (`ghZajetyWiek`, `ghTekstZajetegoWieku`); `docs/clinical/ALGORITHMS.md`,
  P-GH-JEDEN-WIEK.
- **WK 4 i L 8 — punkty w jednym wieku i Włączenie zapisane zamiast Kontynuacji (decyzje właściciela 2026-12-12;
  makieta etapu 4c, plansze WK7–WK13):** „WK4/L8 1–13 według rekomendacji”. Karta wykrywa dwa lub więcej aktywnych
  punktów w jednym wieku (pełne lata i miesiące): ostrzeżenie nad listą i dopisek „ten sam wiek” przy tych wierszach (1),
  w brzmieniu z planszy WK8 (2). Przycisk „Połącz punkty z {wiek}” otwiera okno „Połącz punkty leczenia” z wyborem, którego
  punktu dane zostają — bez wyboru domyślnego, wymagany (3). Rodzaj po połączeniu: Włączenie, gdy w grupie jest
  Włączenie; Zakończenie, gdy jest Zakończenie; inaczej Kontynuacja; grupa z Zakończeniem i Włączeniem (dwa kursy w jednym
  wieku) — bez przycisku, tylko zdanie, by zmienić wiek jednego punktu przez „Edytuj” (4). Pozostałe punkty grupy:
  z wcześniejszej wizyty — unieważnione z przyczyną „Punkt zdublowany” (notatka w Notatkach, wiersz przekreślony); dodane
  w tej wizycie — usunięte (5). Łączenie tylko w otwartej wizycie w Gabinecie; Karta w oknie pokazuje samo ostrzeżenie (6).
  Trzy i więcej punktów — to samo okno (7). DocPro bez zmian — od #1261 nie zapisuje nowej pary (8). L 8: „Edytuj”
  Włączenia na Kontynuację dozwolone także wtedy, gdy kurs ma inne punkty — zmiana decyzji L 6; w oknie bursztynowa linia,
  że kurs zostanie bez Włączenia i prawdziwy początek dopisuje się przez „Dodaj punkt wsteczny” (9); linia i komunikat po
  zapisie jak na WK11 (10). „Usuń” jedynego Włączenia kursu z innymi punktami zostaje zablokowane (11). Telefon jak WK12
  (12). Jeden PR (13). Wykonanie: `vilda_gh_punkty.js` (`sprawdzZmiane` — opcja `wlaczenieNaKontynuacje`),
  `vilda_gh_punkty_karta.js` (`grupyWieku`, `planLaczenia`, okno „Połącz punkty leczenia”, `ocenEdycji`),
  `vilda_patient_treatment_ui.css`; `docs/clinical/ALGORITHMS.md`, P-GH-JEDEN-WIEK-LACZENIE.
- **Warstwy:** Karta w oknie ma `z-index` 999999. Okna komunikatów nowego modułu muszą być nad nią; dzisiejsze okna
  monitora mają 10000 i w Karcie w oknie byłyby niewidoczne. (Okna samego kalkulatora są wyżej i działają.) Którą drogą
  użytkownik otwiera Kartę w oknie w Gabinecie, nie ustalono — w pomiarach otwierano ją programowo.
- W okresie przejściowym DocPro zachowuje edycję i usuwanie. Zgodność listy punktów w obie strony zmierzono raz, dla
  dwóch instancji monitora w powłoce; dla pary „wpis w Karcie — monitor w DocPro” etap 4 dodaje test w obu kierunkach.
- `tests/e2e/gh-punkty-api-start.spec.mjs` sprawdza dziś, że `index.html` nie ma funkcji monitora
  (`refreshGHTherapyMonitor`, `ghAddTherapyPoint`). Nowy moduł nie powinien wystawiać tych nazw — woła je sześć
  istniejących plików.

### Etap 5 — wygaszenie GH w DocPro

- **Kierunek właściciela (2026-12-14):** DocPro ma docelowo być stroną tylko do liczenia — lekarz może w nim coś
  policzyć, ale nie zapisuje niczego dla konkretnego pacjenta. Kolejne kroki planować w tę stronę (z makietą i decyzją).
- **Warunek przed etapem 5 (decyzja właściciela A7, 2026-12-03; luka przyjęta do etapu 5 — 2026-12-04):** pacjent bez punktów nie ma w Karcie „Dodaj punkt
  wsteczny” (makieta R6); pierwsze Włączenie w Karcie powstaje tylko z pomiaru otwartej wizyty („Włącz leczenie z tej
  wizyty”). Wcześniejszego Włączenia (sprzed lat, z innego ośrodka) nie da się potem dopisać punktem wstecznym — kurs ma
  już Włączenie, a wsteczne Zakończenie przed nim nie ma czego zamknąć. W Karcie jedyna droga działa tylko przy kursie
  z JEDNYM punktem: edycja tego Włączenia na Kontynuację, potem wsteczne Włączenie. Przy dwóch i więcej punktach zostaje
  DocPro. Zanim GH w DocPro stanie się tylko do odczytu, Karta musi pozwolić wpisać taką historię (wymaga makiety
  i decyzji). **Rozstrzygnięte 2026-12-11 (decyzje L 1–12, etap 4):** pierwszy punkt z tej wizyty może być
  Kontynuacją, Włączenie i wcześniejsze punkty dopisuje się wstecz — jak w DocPro. Pacjenci zapisani wcześniej
  z Włączeniem zamiast Kontynuacji (co najmniej 2 punkty) — rozstrzygnięte 2026-12-12 (L 8: „Edytuj” Włączenia na
  Kontynuację, potem Włączenie wstecz); pary punktów w jednym wieku z DocPro — „Połącz punkty” (WK 4). Zostaje:
  wcześniejszy zakończony kurs — osobny krok (L 9).
- Odnośniki („Zobacz w DocPro”, skok do punktu GH, Terminarz) prowadzą do Karty. Powstają m.in. w zminifikowanym
  `vilda_auth_ui.js`; ich zmiana to udokumentowana łatka artefaktu (`docs/ZRODLA_ARTEFAKTOW.md`).
- Kalkulator i monitor GH w DocPro najpierw tylko do odczytu ze wskazaniem Karty, potem wyłączone — poza tym, co zostaje
  według D2. Wyłączenie oznacza zdjęcie skryptów GH ze strony DocPro; historyczne adresy w pamięci offline zostają
  (`AGENTS.md` §6).
- Przed wyłączeniem monitora odbiornik skoku `vilda:gh-jump` przechodzi do osobnego czytelnego pliku — korzysta z niego
  skok do monitora otyłości (wykonane 2026-12-22: `vilda_skok_docpro.js`).
- Z rozwiązań #1120 znika tylko część GH (patrz sekcja o #1120).
- **Decyzje właściciela E5 1–16 (2026-12-12, makieta „Makieta GH etap 4c”, plansze E5-1 – E5-11; wszystkie według
  rekomendacji wykonawcy):**
  1. Kolejność: krok 5-0, potem 5a, potem 5b — każdy osobnym PR.
  2. **Krok 5-0 — operacje na kursach**, przed 5a, z własną makietą przed kodem: unieważnienie całego wcześniejszego
     kursu zamkniętego Zakończeniem (dziś Karta odmawia i Włączenia, i Zakończenia takiego kursu — „Taki kurs usuniesz
     na razie w DocPro.”; od 2026-12-23 inne zdanie, 5C 4), połączenie dwóch kursów przy omyłkowym Zakończeniu (usunięcie Zakończenia i zmiana
     następnego Włączenia na Kontynuację w jednym kroku) oraz dopisanie wcześniejszego zakończonego kursu (L 9).
  3. **5a, DocPro tylko do odczytu:** belka „Leczenie hormonem wzrostu prowadzisz w Karcie pacjenta…” z przyciskiem
     „Otwórz Kartę pacjenta”; lista punktów i wskaźniki widoczne; Włączenie, Kontynuacja, Zakończenie, Wsteczny
     punkt, Edytuj i Usuń nieaktywne z dymkiem „Punkty dodasz i poprawisz w Karcie pacjenta w Gabinecie.” — także
     w samodzielnie otwartym `docpro.html` (zamyka R-10).
  4. **5a, kalkulator DocPro** dalej liczy i kopiuje zalecenia; „Dodaj wizytę kontrolną do Terminarza” nieaktywne
     z dymkiem wskazującym „Wydanie leku” › „Zaplanuj kontrolę” w Karcie.
  5. **5a, pacjent bez punktów w otwartej wizycie:** kalkulator dawki w sekcji GH nad „Włącz leczenie z tej wizyty”
     i „Kontynuuj leczenie z tej wizyty”; okno pierwszego punktu bierze program, preparat i dawkę z obliczenia.
  6. **5a, Karta w oknie:** zakładka „Wydanie leku” tylko do odczytu — ostatnie obliczenie zapisane w wizycie (data
     wizyty, masa), „Kopiuj zalecenia”, bez pól i bez „Zaplanuj kontrolę”; stopka „Dawkę obliczysz w Karcie pacjenta
     w Gabinecie, w otwartej wizycie.”, bez „Przejdź do DocPro”.
  7. **5a, Start, wiersz punktu GH:** „Zobacz w Karcie pacjenta” (Karta na „Punktach leczenia”, wiersz podświetlony);
     etykieta bez „· poprawki w DocPro”.
  8. **5a, Start, wiersz ręczny:** zamiast panelu „Nowy punkt leczenia GH z tego pomiaru” — „Dodaj punkt GH w Karcie
     pacjenta”, które otwiera w Karcie „Dodaj punkt wsteczny” z tym pomiarem; bez otwartej wizyty nieaktywne
     z dymkiem (R-01). Punkty powstają tylko w Karcie.
  9. **5a, skoki** z Terminarza i Notatek do punktu GH otwierają Kartę na „Punktach leczenia” z podświetlonym
     wierszem; gdy punktu nie ma — linia stanu „Tego punktu leczenia nie ma już na liście — mógł zostać usunięty albo
     unieważniony.” Odbiornik skoku dla otyłości przechodzi do osobnego pliku bez zmiany zachowania.
  10. **5a, teksty** z tabeli E5-8 (dziewięć miejsc: stopka Karty w oknie, „Punkty leczenia”, okno punktu, „Analiza”,
      Notatki, Start ×2, listy pacjentów ×2) — przyjęte w brzmieniu z makiety.
  11. **5b, „Narzędzia kliniczne”:** kalkulator dawki GH bez pacjenta i bez zapisu (D2), masa wpisywana ręcznie,
      ten sam silnik obliczeń co Karta, bez Terminarza.
  12. **5b, DocPro:** w miejscu modułu GH karta-wskazówka z „Otwórz Kartę pacjenta” i „Kalkulator dawki (Narzędzia
      kliniczne)” — do etapu 6.
  13. **5b, dane:** przy wczytaniu kopii stary stan kalkulatora i monitora DocPro jest pomijany, punkty wczytują się
      jak dziś; część GH przekazania #1120 znika.
  14. **5b dopiero po 5a:** co najmniej 2 tygodnie pracy w gabinecie bez zgłoszeń braków w Karcie; wykonawca zaczyna
      5b wyłącznie na słowo właściciela. 5a da się cofnąć jednym małym PR, 5b nie.
  15. Testy stymulacyjne GH, OGTT, ACTH/TRH i ściąga kryteriów B.64 przy SGA zostają w DocPro bez zmian.
  16. Telefon jak na planszy E5-10.
- **Decyzje właściciela K5 1–13 — krok 5-0, operacje na kursach (2026-12-12, makieta „Makieta GH etap 4c”, plansze
  K5-1 – K5-8; wszystkie według rekomendacji wykonawcy):**
  1. **A, „Unieważnij cały kurs”:** gdy punktu zakończonego wcześniejszego kursu nie da się unieważnić osobno (jedyne
     Włączenie kursu, Zakończenie), pasek „Unieważnij punkt” proponuje unieważnienie całego kursu z listą jego punktów
     (K5-3).
  2. **A:** jedna przyczyna dla całego kursu, zapisana w Notatkach przy każdym punkcie (notatka na punkt, jak przy
     unieważnianiu); punkt kursu dodany w tej wizycie — usunięty, jak dziś.
  3. **B, „Połącz kursy”:** na Zakończeniu, po którym jest kolejny kurs, wybór „Przerwy w leczeniu nie było — połącz
     kursy” albo „Cały kurs … wpisano omyłkowo — unieważnij kurs”, bez wyboru domyślnego (K5-4).
  4. **B:** „Połącz kursy” w jednym zapisie unieważnia Zakończenie z przyczyną i zmienia Włączenie kolejnego kursu na
     Kontynuację (poprawka w tej wizycie, jak L 8).
  5. **B:** odmowa w „Edytuj” Włączenia kolejnego kursu (zmiana na Kontynuację) podpowiada drogę przez „Połącz kursy”.
  6. **C, wcześniejszy kurs:** osobne okno „Dodaj wcześniejszy kurs leczenia” z Włączeniem i Zakończeniem naraz,
     otwierane odnośnikiem z „Dodaj punkt wsteczny” (K5-5); bez trzeciego przycisku w „Punktach leczenia”.
  7. **C:** Kontynuacje wcześniejszego kursu dopisuje się potem zwykłym „Dodaj punkt wsteczny”.
  8. **C:** wcześniejszy kurs tylko przed pierwszym punktem obecnego leczenia albo w przerwie między kursami;
     Zakończenie co najmniej miesiąc po Włączeniu — te same reguły kursów co dziś.
  9. Wszystkie trzy działania tylko w otwartej wizycie w Gabinecie (R-01); Karta w oknie bez nich; DocPro bez zmian
     (od 5a tylko do odczytu).
  10. Teksty pasków i komunikaty po zapisie jak na K5-3 – K5-5.
  11. Telefon jak na K5-6.
  12. Dwa PR: najpierw A i B (zmiany istniejących kursów), potem C (wcześniejszy kurs).
  13. **K5-7, błąd wyglądu** (od #1236): globalny `legend` ze `style.css` ustawiał napis „Przyczyna unieważnienia
      (wymagana)” absolutnie, na pierwszej przyczynie; to samo w oknie „Połącz punkty”. Poprawka osobnym małym PR przed
      5-0: legenda grupy w zwykłym przepływie (`vilda_patient_treatment_ui.css`), test E2E w pasku unieważnienia
      (komputer i telefon) i w oknie „Połącz punkty”.
- **Wykonanie 5-0 A i B (2026-12-12):** opis w `docs/clinical/ALGORITHMS.md`, P-GH-KURSY-OPERACJE. Zgodnie z makietą
  K5-3, K5-4 i K5-6, z dwiema różnicami do odbioru: (1) w podpowiedzi K5 5 zostaje dzisiejszy tekst odmowy bez
  przedrostka „Nie zapisano:” (narysowany na K5-4 przez pomyłkę); (2) przy „Połącz kursy” opis skutku dopowiada, że pomiar
  unieważnianego Zakończenia zniknie z historii pomiarów (jak w wariancie A i przy „Połącz punkty”). Linia L 8 „To
  Włączenie stanie się Kontynuacją…” nie pokazuje się przy zmianie, którą reguła i tak odrzuci (Włączenie kolejnego
  kursu), jak na K5-4. Dopisek „zmieniono w tej wizycie” przy wierszu z K5-4 nie powstał — nie ma go też po L 8.
  **Odbiór KW 1–5 (właściciel, 2026-12-12, „KW 1–5 według rekomendacji”):** 1 — wykonanie KW1–KW3 zgodne z K5-3, K5-4
  i K5-6, przyjęte; 2 — w podpowiedzi K5 5 zostaje dzisiejszy tekst odmowy, bez „Nie zapisano:”; 3 — zdanie o pomiarze,
  który zniknie z historii pomiarów, zostaje w opcji „Połącz kursy”; 4 — bez dopisku „zmieniono w tej wizycie” w tym PR
  (ewentualny dopisek przy każdej zmianie rodzaju — osobny krok z makietą); 5 — linia L 8 nie pokazuje się przy zmianie,
  którą reguła odrzuci.
- **Decyzje właściciela O 1–8 — notatki o unieważnieniu przy nieudanym zapisie listy punktów (2026-12-12, po uwadze
  z przeglądu do #1263; makieta „Makieta GH etap 4c”, plansze O1–O4; wszystkie według rekomendacji wykonawcy):**
  1. W unieważnieniu punktu, „Połącz punkty”, „Unieważnij cały kurs” i „Połącz kursy” zostaje kolejność z decyzji D
     (najpierw notatka, potem lista). Gdy zapis listy się nie uda (albo odmowa przyjdzie po zapisie notatek), Karta od razu
     usuwa notatki zapisane w tej próbie — Notatki i lista zawsze mówią to samo.
  2. Odmowa: „Nie unieważniono: przeglądarka nie zapisała listy punktów. Notatki bez zmian. Spróbuj ponownie.”; przy
     „Połącz punkty” i „Połącz kursy” to samo z „Nie połączono:”.
  3. Gdy usunięcie notatki też się nie uda: „Nie unieważniono: przeglądarka nie zapisała listy punktów, a notatka
     o unieważnieniu została w Notatkach. Ponów unieważnienie z tą samą przyczyną.”
  4. W Notatkach notatka o unieważnieniu punktu, który jest na liście punktów leczenia, dostaje bursztynową linię „Ten
     punkt jest na liście punktów leczenia — to unieważnienie nie obowiązuje.” (zabezpieczenie na zamknięcie karty
     przeglądarki w trakcie zapisu i wizytę przeniesioną do Kosza).
  5. Jeden PR dla wszystkich czterech działań.
  6. #1267 (5-0 A i B) mógł być scalony przed tą poprawką — poprawka obejmuje też jego dwa działania.
  7. Przed etapem 5a.
  8. Test odbiorowy dla każdego z czterech działań na fikcyjnych danych: nieudany zapis → ponowne otwarcie okna →
     ponowienie z inną i z tą samą przyczyną (w „Połącz punkty” — inny wybór) → „Zakończ wizytę” i ponowne otwarcie strony;
     Notatki zgodne z listą, bez podwójnego wpisu.
- **Wykonanie O 1–8 (2026-12-12):** opis w `docs/clinical/ALGORITHMS.md`, P-GH-NOTATKI-COFNIECIE. Teksty wykonawcy
  (przyjęte 12.12.2026, „1-3”): dopisek ponowienia przy połączeniu — „Ponów połączenie z tym samym wyborem.” („Połącz
  punkty”) i „Ponów połączenie z tą samą przyczyną.” („Połącz kursy”); gdy przy odmowie z innego powodu notatka też
  została — zdanie „Notatka o unieważnieniu z tej próby też została w Notatkach.”; błąd zapisu listy w „Połącz punkty” i
  „Połącz kursy” zaczyna się teraz od „Nie połączono:” (dotąd „Nie zapisano punktu leczenia:” w „Połącz punkty” i „Nie
  unieważniono:” w „Połącz kursy”).
- **Wykonanie 5-0 C (2026-12-12):** opis w `docs/clinical/ALGORITHMS.md`, P-GH-KURS-WCZESNIEJSZY. Zgodnie z makietą
  K5-5 i K5-6; teksty wykonawcy i różnice (plansze wykonania C, **przyjęte 2026-12-13 — „KC 1–10 według
  rekomendacji”**; KC 2 w brzmieniu z KC6 4): odmowa przy obecnym leczeniu bez Włączenia;
  dopisek zasady „i nie może zachodzić na inne kursy” przy dwóch i więcej kursach; tekst błędu zapisu wizyty; komunikat
  pod dawkami po zmianie preparatu na inny schemat dawkowania; krótsze etykiety dawki („Dawka (mg/dobę)”); przycisk
  „Wybierz z historii pomiarów” na telefonie pod nagłówkiem sekcji; bez ostrzeżenia o dawce poza zakresem; puste miesiące
  liczone jako 0 (jak w oknie punktu wstecznego); na telefonie odnośnik jako „+ Wcześniejszy kurs” w jednym wierszu
  z „+ Wynik IGF-1” (R12).
- **KC6 1–5 (przyjęte 2026-12-13, makieta KC6).** Pytanie właściciela: czy odmowa przy obecnym leczeniu bez Włączenia
  nie kłóci się z L 1–12 (pacjent przeniesiony: pierwszy punkt Kontynuacja, potem Włączenie wstecz)? Nie kłóci się —
  okno kursu dotyczy tylko osobnego kursu zakończonego przerwą — ale pytanie przy odnośniku („…albo prowadzone w innym
  ośrodku?”) prowadziło przeniesionego pacjenta do odmowy. Decyzje: (1) reguła i odmowa w oknie kursu zostają;
  (2) odnośnik „Dodaj wcześniejszy kurs leczenia” (i „+ Wcześniejszy kurs” na telefonie) ukryty, dopóki obecne leczenie
  nie ma Włączenia — wraca po jego dopisaniu, także po „Zapisz i dodaj kolejny”; (3) pytanie: „Przed obecnym leczeniem
  był osobny kurs, zakończony przerwą?”; (4) odmowa: „Nie zapisano: obecne leczenie nie ma „Włączenia leczenia”, więc nie
  wiadomo, gdzie zaczyna się po przerwie. Najpierw dopisz je przez „Dodaj punkt wsteczny”, potem dodaj wcześniejszy
  kurs.”; (5) w tym samym PR (#1272), najpierw na makiecie.
- **Wykonanie 5a (2026-12-13):** opis w `docs/clinical/ALGORITHMS.md`, P-GH-DO-KARTY-5A; łatka `vilda_auth_ui.js`
  w `docs/ZRODLA_ARTEFAKTOW.md`, „Łatka P-GH-DO-KARTY-5A”. Zgodnie z makietą E5-5 – E5-10 (plansze wykonania 5A1–5A7).
  **Odbiór 5A 1–12 (właściciel, 2026-12-13, „5A 1–12 według rekomendacji”):** 1 — wykonanie zgodne z E5-5 – E5-10,
  przyjęte; 2 — kliknięcie nieaktywnego przycisku w DocPro pokazuje tylko dymek i nic nie zmienia; 3 — w trybie odczytu
  opis „Dodaj punkty…” w „Monitorowaniu” ukryty; 4 — telefon, DocPro: krótsza belka, tabela Rodzaj, Wiek, Dawka, od
  najstarszego, bez kolumny Edytuj/Usuń; 5 — „Dodaj punkt GH w Karcie pacjenta” na Starcie tylko u pacjenta, który ma już
  punkty, nieaktywny z dymkiem jak dotąd; 6 — po „Zamknij” w oknie punktu wstecznego otwartym ze Startu zostaje Karta na
  „Punktach leczenia”; 7 — w DocPro „Usuń uszkodzone wpisy”, „Napraw identyfikatory” i „＋ Zapisz jako punkt leczenia GH”
  też nieaktywne z dymkiem; 8 — skok do punktu, którego nie ma na liście: bursztynowa linia z ikoną „i”; 9 — notatka bez
  punktu zostaje z „↗ Trend dawki / punkt GH”; 10 — osobno otwarty `docpro.html`: „Otwórz Kartę pacjenta” otwiera Kartę
  w oknie, bez wybranego pacjenta przycisku nie ma (zamyka R-10); 11 — panel „Zapisz jako punkt leczenia GH” na Starcie
  nieotwierany, jego kod zostaje do 5b; 12 — jeden PR.
  **Różnica wobec E5 9 (decyzja właściciela 2026-12-13, „Pierwszy krok 5b”):** odbiornik skoku dla otyłości
  (`vilda:gh-jump` w `gh_therapy_monitor.js`) w 5a nie przechodzi do osobnego pliku — monitor GH w DocPro dalej się ładuje
  (tylko do odczytu), więc skok do leczenia otyłości działa jak dotąd. Przeniesienie (z testami, bez zmiany zachowania) to
  pierwszy PR etapu 5b, przed zdjęciem monitora ze strony.
  **Droga cofnięcia 5a:** logika edycji GH w DocPro zostaje w kodzie do 5b; jeden mały PR (`ghTylkoOdczyt()` w monitorze,
  `GH_TYLKO_ODCZYT` w kalkulatorze) przywraca przyciski. Testy E2E logiki edycji DocPro działają w trybie edycji
  (`test.use({ ghDocProTrybEdycji: true })`, `tests/support/gh-docpro-tryb.mjs`), a tryb produkcyjny sprawdzają
  `tests/unit/gh-docpro-tylko-odczyt.test.mjs` i `tests/e2e/gh-docpro-tylko-odczyt.spec.mjs`.
  **Odbiór 5A13 1–14 i 5A14 15 (właściciel, 2026-12-14, „5A13 1–14 i 5A14 15 według rekomendacji”; plansze 5A9–5A14):**
  (a) „Wyczyść wszystkie pola” i „Zamknij kartę pacjenta” w DocPro — bez zmian (czyszczą tylko roboczą listę strony,
  7 scenariuszy na danych fikcyjnych); (c) stare ukryte dymki „…edytuj w module „Monitorowanie…”” — nikt ich nie widzi.
  1 — (B) okno „Dodaj punkt wsteczny” otwarte ze Startu wybiera rodzaj według wieku pomiaru: w trakcie kursu „Kontynuacja
  leczenia”, po Zakończeniu „Włączenie leczenia” (5A9); 2 — rodzaj nie zmienia się sam po poprawie wieku albo wyborze
  innego pomiaru w oknie (reguła kursów sprawdza przy zapisie); 3 — ukryte stare dymki poprawić w 5b, nie w 5a;
  4 — (D) po udanym zapisie punktu otwartego przyciskiem „Dodaj punkt GH w Karcie pacjenta” wiersz ręczny znika, a w jego
  miejscu jest wiersz punktu z „Zobacz w Karcie pacjenta”, jak w D8 (5A10); 5 — punkt dodany w Karcie bez przycisku ze
  Startu (wpisany ręcznie, „Wybierz z historii pomiarów”) — bez zmian w 5a (osobny krok z makietą, jeśli właściciel
  zechce); 6 — wiersz ze strzałką z komentarzem na wykresie zostaje; 7 — gdy lekarz w oknie zmieni wiek albo pomiar,
  wiersz zostaje; 8 — dwa identyczne wiersze w tym samym wieku: znika jeden (kliknięty), drugi zostaje zapisem lekarza;
  9 — okno nie zapowiada zamiany wiersza; 10 — bez poprawiania podwójnych pomiarów z wersji roboczej 5a (tylko dane
  testowe); 11 — „Usuń punkt” takiego punktu usuwa pomiar razem z nim, pasek potwierdzenia uprzedza (jak w D8),
  przywracanie wiersza — do rozważenia w 5b; 12 — (E) w otwartej wizycie zasada „jeden pomiar w jednym wieku” bierze kartę
  „Zaawansowane obliczenia wzrostowe” taką, jaka jest teraz na Starcie: poprawiony wiersz liczy się nową wartością,
  usunięty nie blokuje (5A11); 13 — lista „Wybierz z historii pomiarów” bez zmian; 14 — B, D i E w PR 5a (#1276) jako
  osobne commity, z testami i wpisami w ALGORITHMS; 15 — Karta bez Gabinetu (strona otwarta osobno, poza powłoką):
  „↗ Pokaż punkt leczenia” prowadzi do „Leczenie › Analiza”, wiersz punktu w tabeli „Wskaźniki w kolejnych punktach”
  podświetlony 3 s, z fokusem; punktu nie ma na liście — bursztynowa linia „Tego punktu leczenia nie ma już na liście —
  mógł zostać usunięty albo unieważniony.”; punkt z wcześniejszego kursu — bursztynowa linia „Punkt 6 l. 0 mies. jest
  z wcześniejszego kursu leczenia — tabela pokazuje obecny kurs.” (wiek z punktu); w PR 5a jako osobny commit z testami
  (komputer i telefon). Notatka bez punktu („↗ Trend dawki / punkt GH”) i Karta w Gabinecie — bez zmian.
  **Odbiór 5A18 1–7 (właściciel, 2026-12-14, „5A18 1–7 według rekomendacji”; plansze 5A15–5A18, pytania po przeglądzie
  poprawek B, D, E i 15):** 1 — (B) kurs bez Włączenia, pomiar ze Startu sprzed pierwszego punktu kursu: okno proponuje
  „Włączenie leczenia”, zapis zdejmuje linię „Kurs bez Włączenia” (jak L 5) — bez zmian; 2 — kurs po Zakończeniu bez
  Włączenia, pomiar za jego ostatnim punktem: okno proponuje Włączenie, zapis dostaje odmowę z podpowiedzią (nie
  Zakończenie, które zapisałoby się bez komunikatu) — bez zmian; 3 — pomiar sprzed pierwszego kursu, który ma już
  Włączenie: Włączenie z odmową — bez zmian; 4 — (15) na liście nie ma żadnego punktu leczenia, a notatka wskazuje punkt:
  ta sama bursztynowa linia „Tego punktu leczenia nie ma już na liście — mógł zostać usunięty albo unieważniony.” na górze
  zakładki „Leczenie”, nad „Rozpoznaniami pacjenta”, odstęp jak między blokami zakładki, fokus na zakładce „Leczenie”;
  obejmuje cztery przypadki z 5A16 (usunięty albo unieważniony jedyny punkt lub kurs, pacjent bez punktów, same uszkodzone
  wpisy) i kartę GH, która się nie złożyła; Gabinet bez zmian; w PR 5a jako osobny commit z testami (komputer i telefon);
  5 — (E, K13) poprawa wiersza Startu w zapisanej wizycie zostawia stare kopie pomiaru w tabeli spożycia i w „Podstawowym
  wzrastaniu”: wariant A — w 5a reguła „jeden pomiar w jednym wieku” bez zmian, przyczynę naprawia osobny PR po 5a,
  z makietą („Zastosuj dane” przenosi poprawkę na jedyną kopię pomiaru; wymaga zmiany decyzji P-STAN-PRODUCENCI);
  6 — (D) wiersz Startu ze strzałką bez komentarza zostaje po zapisie punktu, jak wiersz ze strzałką z komentarzem;
  7 — (D) mała zmiana pomiaru w oknie (np. 128,6 → 128,65 cm) — wiersz Startu zostaje (decyzja 7, porównanie dokładne).
- **K13 (5A18 5), decyzje właściciela z 2026-12-21 („K13 1–10 według rekomendacji”) i 2026-12-22 (K13-5 1–4,
  „Przyjmuje.”; makieta etapu 4c, plansze K13-1–K13-5).** „Zastosuj dane” w oknie pomiarów Gabinetu obejmuje jedyną kopię
  poprawianego albo usuwanego pomiaru w „Szacowanym spożyciu energii”: 1 — też w historii pomiarów (wiek w miesiącach,
  wzrost i masa ±0,05); 2 — linia pod wierszem przed kliknięciem; 3 — kilka pomiarów w tym wieku albo punkt GH z tym
  pomiarem: historia bez zmian, inna linia; 4 — zmiana wieku przenosi kopię, bez dubla; wyczyszczony wzrost albo masa:
  historia bez zmian (wiersz już powiązany: oba widoki, jak od #1370); 5 — „×” usuwa też kopię, linia nad stopką; 6 — kcal/d, wykresy, tempo i ΔhSDS z poprawionej
  wartości, wzory bez zmian; 7 — tylko okno Gabinetu, zapisane wizyty bez zmian; 8 — „Wybierz z historii pomiarów” bez
  zmian do zapisu wizyty; 9 — telefon jak na planszach; 10 — jeden PR. K13-5: 1 — wiersz i kopia dostają trwały wspólny
  identyfikator (mechanizm z #1370), więc dalsze korekty, także ze „Spożycia”, obejmują oba; 2 — jedyny wyjątek od pkt 38
  `EDM_AGENT_GUIDE.md`; 3 — także pomiar poprzedniej wizyty z dniem; 4 — zapis wizyty z DocPro poprawić, jeśli test pokaże
  odmowę — pokazał ją przegląd, gdy poprawiony pomiar poprzedniej wizyty ma te same liczby co dzisiejszy; zapis
  z DocPro dobiera teraz dane po identyfikatorze pomiaru, nie po liczbach. Zasady i przykłady: sekcja „K13” przy P-PRO-HISTORY
  w `docs/clinical/ALGORITHMS.md`.
- **Etap 5b: kolejność i stan (właściciel, 2026-12-22, „Zacznij oba kroki” — zgoda na 1 i 2).**
  1. **Kalkulator dawki GH bez pacjenta w „Narzędziach klinicznych”** (E5 11) — wykonane. Decyzje właściciela 5B 1–3
     (2026-12-22, „5B według rekomendacji”, makieta etapu 4c, plansze 5B-1 – 5B-6): 1 — „Pozostałe kalkulatory” → „Dawka
     GH / IGF-1”, pierwsza pozycja, widoczna dla każdego; konto bez planu PRO widzi po kliknięciu kartę planu; 2 —
     wystarcza plan Vilda PRO, jak dla „Wydania leku” w Karcie, bez numeru PWZ i okna „Moduł profesjonalny” (jego tekst
     stoi na stałe na dole kalkulatora); 3 — wygląd i zachowanie z plansz 5B-2 – 5B-5: masa wpisywana ręcznie (2–300 kg),
     po zmianie masy mg zostają, z linią, dla jakiej masy je ustalono, wartości zostają po przejściu na inny ekran,
     a znikają przy zmianie karty pacjenta, nic się nie zapisuje. Strona `kalkulator-gh.html` rysuje blok „Wydanie leku”
     Karty w trybie `kalkulator`; reguły i testy: P-GH-KALKULATOR w `docs/clinical/ALGORITHMS.md`. DocPro bez zmian: do
     kroku 3 kalkulator jest w obu miejscach. Zakładki „Zalecenia” z leczenia otyłości ten krok nie obejmował (osobna
     decyzja, DO8 c w `docs/OTYLOSC_DO_KARTY_PLAN.md`).
  2. **Odbiornik skoku do leczenia otyłości w osobnym pliku** (decyzja 2026-12-13, „Pierwszy krok 5b”) — wykonane:
     `vilda_skok_docpro.js`, ładowany tylko na `docpro.html`, a offline w paczce interfejsu wizyt (D10). Funkcje
     odbiornika przeniesione z `gh_therapy_monitor.js` bez zmian (razem z gałęziami dawnego skoku do punktu GH, których
     od 5a nikt nie wywołuje); nowe są tylko nasłuchy zebrane w jednym miejscu. Monitor zostawia u siebie dojście do
     wiersza punktu (`window.ghTherapyMonitorSkok`).
     Skok do otyłości działa także wtedy, gdy pliku monitora GH nie ma na stronie (`tests/e2e/otylosc-skok-docpro.spec.mjs`,
     SK-6; `tests/unit/gh-obesity-owned-import.test.mjs`); co budzi odbiornik — `tests/unit/skok-docpro-odbiornik.test.mjs`.
     Dla lekarza nic się nie zmienia.
  3. **Wyłączenie GH w DocPro** (E5 12, 13) — jeszcze bez zgody: najwcześniej 2026-12-28 (2 tygodnie po scaleniu #1276,
     E5 14), bez zgłoszeń braków w Karcie i wyłącznie na osobne słowo właściciela. Razem z monitorem znikają gałęzie
     punktu GH w odbiorniku. Wygląd i zakres przyjęte (niżej, 5C 1–8); zgody na samo wyłączenie jeszcze nie ma.

- **Decyzje właściciela 5C 1–8 — wyłączenie GH w DocPro (2026-12-23, „5C według rekomendacji”, makieta etapu 4c, plansze
  5C-1 – 5C-7):**
  1. W miejscu modułu jedno zdanie („Leczenie hormonem wzrostu prowadzisz teraz w Karcie pacjenta: dawka, punkty leczenia,
     wskaźniki i wizyty kontrolne.”) i przyciski „Otwórz Kartę pacjenta” oraz „Kalkulator dawki” (krótka nazwa zamiast tej
     z E5 12).
  2. Przycisk „Leczenie hormonem wzrostu / IGF-1” zostaje na liście w DocPro do etapu 6, bez czerwonej liczby.
  3. Bez wybranego pacjenta tylko „Kalkulator dawki”.
  4. Teksty z planszy 5C-6 (Instrukcja, plan PRO, opis `docpro.html`) razem z wyłączeniem; zdanie Karty o usuwaniu kursu od
     razu.
  5. Przed wyłączeniem: w „Trendzie dawki” doba po dawce i „⚠” przy IGF-1 leku tygodniowego.
  6. Przed wyłączeniem: wynik IGF-1 z wizyty kontrolnej osobno, z datą, pod wynikiem punktu.
  7. Przed wyłączeniem: w „Wydaniu leku” linia z dawką z ostatniego punktu; dawka początkowa dalej z programu (7.12).
  8. Wskaźniki wcześniejszych kursów zostają w „Historii” i „Analizie trajektorii”, bez nowej tabeli.

  **Wykonane 2026-12-23:** punkty 5–7 i zdanie z punktu 4; reguły i testy: P-GH-IGF1-W-TRENDZIE w
  `docs/clinical/ALGORITHMS.md`. DocPro bez zmian.

  **Decyzje właściciela 5D 1–4 — trzy braki z przeglądu, przed wyłączeniem (2026-12-23, „5D według rekomendacji”, plansze 5D-1 –
  5D-4):**
  1. Notatka z kontroli Ngenla ma pole „IGF-1 (wynik z kontroli)” i wygląda jak przy leku dobowym (przyciski do Karty i punktu,
     dawka tylko do wglądu).
  2. Pod polem samo zdanie „Przy leku tygodniowym krew pobiera się w 3.–5. dobie po dawce.”, bez osobnego pola na dobę.
  3. Etykieta „Dni od dawki (Ngenla: puste = 4)”; reguła i zapisane punkty bez zmian.
  4. Wcześniejszy kurs dodany pomyłkowo w tej wizycie usuwa się w całości jednym przyciskiem, bez przyczyny i notatki. Kurs
     z punktami z wcześniejszych wizyt bez zmian („Unieważnij cały kurs” z przyczyną i notatką).

  **Wykonane 2026-12-23:** 5D 1–4; reguły i testy: P-GH-NGENLA-KONTROLA w `docs/clinical/ALGORITHMS.md`. To nie jest zgoda na
  wyłączenie GH w DocPro: ono czeka na osobne słowo właściciela, najwcześniej 28.12.2026.

  **Do zrobienia przy wyłączeniu** (sprawdzone na wersji próbnej): monitor dokłada w DocPro pomiary z punktów GH do obliczeń
  wzrastania i przelicza je po przywróceniu sesji. Bez tego DocPro liczy i zapisuje inne tempo, więc ta praca przechodzi do
  `vilda_advanced_growth.js` w tym samym PR, z testem porównującym całą zapisaną wizytę przed i po. Karta-wskazówka zachowuje
  identyfikator `ghIgfTherapyCard`. Pliki starego modułu zostają w repozytorium.

- **Leczenie GH na wąskich telefonach (właściciel, 2026-12-22, „Wszystkie poprawki GH” — makieta etapu 4c, plansze W1–W7,
  pytania 1–6 według rekomendacji).** Tylko układ; obliczenia, zasady i zapis bez zmian. 1 — „Wydanie leku” na telefonach do
  379 px jak na W2: „Kopiuj zalecenia” na całą szerokość, „Inny okres” według napisu, a na 320–359 px także pola dawki jedno
  pod drugim i cała data kontroli; 2 — w oknie „Dodaj wizytę kontrolną” cały napis „Dodaj do Terminarza” (W3); 3 — treść
  paska unieważnienia przewija się, a przyciski stoją zawsze pod nią na dole okna, z napisem w dwóch wierszach (W4), także na
  telefonie trzymanym poziomo; pole „Opisz przyczynę” samo wjeżdża w widok po wyborze „Inna przyczyna” i po odmowie; 4 — tabela
  „Wskaźniki w kolejnych punktach” z czterema kolumnami bez przewijania w bok, odznaka „ta wizyta” pod wiekiem (W5), także
  w Karcie otwartej w oknie i po „Zakończeniu” (na telefonie do 346 px słowo łamie się „Zakoń-czenie”), z zapasem co najmniej 8 px na każdej szerokości; 5 — „Program” i „Preparat” na całą szerokość w oknie wcześniejszego kursu, „nie uzupełniono”
  nie nachodzi na „Dodaj rozpoznanie” (W6; na telefonie do 380 px przycisk razem z „⋯” w drugim wierszu, szerzej jeden wiersz); 6 — wykres „Trend dawki” bez zmian, czeka na osobną makietę. Progi szerokości
  „Wydania leku” są wspólne dla Karty i strony `kalkulator-gh.html`. Testy: `home-gabinet-gh-waski-telefon-mobile.spec.mjs`
  (320–430 px i telefon poziomo; Chromium, Safari na iPhonie nie sprawdzono).

- **Wykres „Trend dawki” na telefonie i tablecie (właściciel, 2026-12-23, „TD według rekomendacji” — plansze TD1–TD6).**
  Tylko układ; obliczenia i zapis bez zmian. 1 — zamiast jednego zmniejszonego wykresu dwa, dawka i pod nią IGF-1; 2 — przy
  wielu punktach podpisana część wartości, pierwsza i ostatnia zawsze, wszystkie są w tabeli; 3 — w tabeli „% zalecanej” pod
  dawką i mniejszy tekst; 4 — linia IGF-1 przerwana między dwoma kursami leczenia, także na komputerze; 5 — tablet jak
  telefon (nowy układ, gdy na wykres jest mniej niż 560 px), komputer poza punktem 4 bez zmian (przy dawnych danych także
  kolejność: Zakończenie przed nowym Włączeniem z tego samego miesiąca). Szczegóły:
  `docs/clinical/ALGORITHMS.md`, „P-GH-TREND-TELEFON”. Testy: `karta-gh-trend-telefon-mobile.spec.mjs` (320–1280 px;
  Chromium, Safari na iPhonie nie sprawdzono).

### Etap 6 — kolejne moduły

Leczenie otyłości i bisfosfoniany wchodzą przez ten sam rejestr. Otyłość ma dziś dwa magazyny (punkty wizyty i notatki
z Karty) — o ich roli zdecydował właściciel 2026-12-15 (niżej). Ogólna droga „DocPro zapisuje do otwartej
wizyty” z #1120 jest potrzebna do końca tego etapu.

Plan dla leczenia otyłości: `docs/OTYLOSC_DO_KARTY_PLAN.md` (P-OTYLOSC-DO-KARTY, 2026-12-15). Decyzje właściciela z
2026-12-15: oba magazyny zostają do etapu 9 tamtego planu — dziennik jest źródłem, a lista w wizycie jego kopią
(pisze ją Karta, do etapu 8b także monitor DocPro; DO1); otyłość idzie równolegle z krokiem 5b, a bisfosfoniany
czekają do etapu 8a planu otyłości (DO12).

## Czytelne źródło plików GH

Problem: `gh_igf_therapy.js` i `gh_therapy_monitor.js` są zminifikowane, a `AGENTS.md` §2 zabrania większych zmian bez
czytelnego źródła. `docs/ZRODLA_ARTEFAKTOW.md` stwierdza, że w żadnym repozytorium nie ma aktualnego źródła.

**`vilda-source` tu nie pomoże.** Wykonawca ma do niego dostęp. We wszystkich 48 gałęziach (213 commitów) pliki GH
występują w jednej wersji, identycznej z artefaktami z `ad98909a` (2026-07-29). Nie ma tam źródeł tych plików, map
źródłowych ani narzędzia, które je buduje.

Ustalenia analizy wstępnej (każde potwierdzone niezależnym, drugim sprawdzeniem; dowód powtórzono na `d2b75884`):

- **Czytelne wersje są w historii `vilda-calc`:** `gh_igf_therapy.js` do `bca2a0fd` (2026-05-11),
  `gh_therapy_monitor.js` do `8552c1af` (2026-05-22).
- **Minifikator to `esbuild --minify`** uruchamiany na pojedynczym pliku. Zastosowany do tych czytelnych wersji daje
  bajt w bajt pierwsze zminifikowane wgranie `f639cd2d` (2026-06-02), dla obu plików, w wersjach esbuild od 0.25.7
  do 0.28.2. Czyli majowe pliki **są** źródłem pierwszego artefaktu.
- **Dla późniejszych wgrań da się automatycznie zbudować czytelny plik z dowodem równoważności.** Sprawdzono
  17 wgranych wersji (6 kalkulatora, 11 monitora): po minifikacji odtworzony plik i artefakt są tym samym programem
  z dokładnością do nazw zmiennych, a po podstawieniu tabeli nazw wynik ma tę samą sumę SHA-256 co artefakt. Zachodzi to
  wprost dla 16 z 17 wersji; dla wersji kalkulatora `dc388a1f` dopiero po znormalizowaniu obu stron (jedno miejsce,
  w którym minifikator nie jest idempotentny).
- **Plik bieżący** jest od sierpnia poprawiany ręcznie i nie jest już wynikiem minifikatora. Dowodem jest tu
  równoważność obu plików — odtworzonego i wdrażanego — po przepuszczeniu przez ten sam minifikator (także zgodność
  SHA-256 po tabeli nazw). Samego wdrażanego pliku nie da się z odtworzonego źródła zbudować bajt w bajt. Dowód zachodzi
  dla stanu `03b4ec97` i, po scaleniu #1120, dla `d2b75884` (oba pliki, dwa niezależne sprawdziany).
- **Sprawdzian wykrywa błędy:** na `d2b75884` wykrył 12 z 12 celowo wprowadzonych zmian (stała, operator, kolejność
  instrukcji, także w bloku z #1120). W 74 testach z 19 plików testów przeglądarkowych GH czytelny plik zachowuje się
  jak wdrażany (74 z 74 w obu przypadkach).
- **Dowód gwarantuje zachowanie, nie czytelność.** Funkcje przeniesione dosłownie z majowych plików są czytelne.
  Pozostały kod (funkcje nowe i zmienione) jest po automatycznym odtworzeniu sformatowany, ale ma krótkie nazwy:
  ok. 45 tys. znaków w kalkulatorze i ok. 42 tys. w monitorze (szacunek, niepotwierdzony co do tysiąca), ok. 700 nazw
  do nadania. Komentarzy dopisanych po maju automat nie przenosi: z 22 komentarzy dzisiejszego kalkulatora zostaje 5
  (blok z #1120), z 87 komentarzy monitora — żaden; znaczniki prac giną, a sprawdzian tego nie widzi. Nazwy
  i komentarze przy regułach dawkowania wymagają przeglądu właściciela.
- **Ograniczenia:** esbuild nie jest zależnością repozytorium (potrzebny tylko do sprawdzania — D5). Część testów
  jednostkowych sprawdza dosłowny tekst zminifikowanego pliku: po podmianie padają testy w 18 z 33 plików, gdy wdrażany
  plik jest ponownie zminifikowany, i w 16 z 33, gdy jest czytelny (razem 19 różnych plików; po #1120 takich plików
  jest 34). Jeśli źródło leży obok artefaktu, ESLint zgłasza w nim 60 błędów (głównie twarde spacje z majowych plików) —
  do poprawienia w źródle, bo `AGENTS.md` §7 nie pozwala rozszerzać listy wyjątków. Na czas odtwarzania oba pliki trzeba
  zamrozić (w listopadzie zmieniło je 16 commitów, w tym 2 scalenia). Narzędzie z analizy wstępnej nie obsługiwało pliku
  z drugim blokiem z #1120; rozszerzenie jest małe i zostało sprawdzone.
- **`gh_therapy_segments.js`** nie ma czytelnego przodka (od pierwszego commita jest jedną zminifikowaną linią).
  Jest mały; trzeba opisać jego obecne zachowanie testami i przepisać. Wykonane w kroku 3 (dawki odniesienia,
  2026-12-02): czytelny plik z testem różnicowym względem dosłownej kopii poprzedniego.

Możliwe drogi:

| Droga | Co daje | Czego wymaga |
|---|---|---|
| W1 — lokalny folder źródeł właściciela z czerwca–lipca 2026 | prawdziwe nazwy i komentarze dla wersji sprzed sierpnia | właściciel odnajduje folder lub kopię zapasową; każdą znalezioną wersję da się rozpoznać, minifikując ją i porównując z 17 wersjami w historii |
| W2 — odtworzenie z historii z dowodem maszynowym | czytelne źródło stanu bieżącego bez plików właściciela | decyzje D5; praca nad nazwami i komentarzami; przegląd właściciela |
| W3 — bez odtwarzania | etap 3 na dzisiejszym pliku kalkulatora (zmiana tylko w czytelnym bloku z #1120) | nie znosi zakazu większych zmian; etap 4c i tak potrzebuje czytelnej tabeli |

Wykonawca proponuje W2, uzupełnione o W1, jeśli folder się znajdzie. Szacunek pracy dla W2 z analizy wstępnej
(niesprawdzony): łącznie ok. 7–14 dni pracy wykonawcy i przegląd właściciela.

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

Spostrzeżenia (nie oceniano ich merytorycznie; te, które wymagają decyzji, mają numer D):

- Zakresy i dawki programów występują w trzech miejscach: w kalkulatorze, w `gh_therapy_segments.js` i w zminifikowanym
  `vilda_auth_ui.js` (pasmo typowej dawki na wykresie w Karcie). Dla SNP kalkulator ma dawkę domyślną 0,025 mg/kg/d,
  a odcinki dawkę odniesienia 0,034 mg/kg/d. Tabele pełnią różne role. Dla programów somatotropiny (SNP, PNN, ZT, PWS,
  SGA) żadna nie ma wpisu źródła w `ALGORITHMS.md`; część IGF-1 / Increlex ma (P-GH-INCRELEX-PODANIE). — D12.
- Zaokrąglanie do kroku wstrzykiwacza jest zdublowane: główne przeliczenie dawki w kalkulatorze ma własną tabelę kroków
  i własne zaokrąglanie, a `VildaGhDawka.zaokraglij` kalkulator woła tylko w obsłudze pól dawki i w ostrzeżeniach.
  Zgodność obu tabel pilnują tylko testy czytające tekst artefaktu. Kopie nie są identyczne co do ostatniego bitu
  wyniku, więc zastąpienie tabeli kalkulatora wywołaniem modułu nie jest przeniesieniem 1:1: wymaga wykazania równości
  na siatce przypadków albo jest zmianą reguły zaokrąglania (`AGENTS.md` §3).
- Żaden test nie sprawdza daty kontroli. Reguła dnia roboczego kalkulatora daje te same wyniki co Terminarz dla każdego
  dnia z lat 2020–2040 (0 różnic na 7671 dniach) — przy pustej liście nieobecności lekarza. Terminarz omija także dni
  nieobecności, kalkulator nie; oparcie obu na jednej implementacji zmieni daty u lekarza z wpisanymi nieobecnościami
  i wymaga decyzji.
- Gałęzie niewykonywane przez zmierzone testy: ostrzeżenie zakresu dla GH (osiągalne przy dawce domyślnej: PNN, 15 kg,
  Omnitrope 10 mg), krok Omnitrope 5 mg, tekst Increlexu na 90 i 180 dni, zapasowe daty dla Ngenli, tygodniowa dawka
  odniesienia w odcinkach.
- Zmierzone pokrycie instrukcji: kalkulator 73,9%, monitor 80,8%, odcinki 94,3% (66 plików testów przeglądarkowych GH
  i testy jednostkowe; pozostałych ok. 700 plików testów przeglądarkowych nie uruchamiano z pomiarem).

## Testy i ograniczenia

- Analiza wstępna sklasyfikowała 119 plików testów GH i DocPro (65 przeglądarkowych, 54 jednostkowe) według
  najwcześniejszego etapu, w którym plik trzeba ruszyć (zmienić sprawdzany tekst, przenieść albo wycofać): etap 2 — 30,
  etap 3 — 3, etap 4 — 2, etap 5 — 33, bez zmian — 51. Lista powstała przed #1120; trzeba do niej dopisać co najmniej
  `tests/e2e/docpro-visit-gh-checkpoint.spec.mjs` i `tests/unit/gh-visit-calculation-ui.test.mjs`. Testy przenosi się
  na Kartę, nie kasuje.
- **CI dla PR prawie nie uruchamia testów przeglądarkowych GH**, jeśli PR nie zmienia ich plików: w Chromium wybiera
  19 plików podstawowych i pliki zmienione; w WebKit stale idzie jeden scenariusz GH (zapis obliczenia w wizycie
  z DocPro). Każdy PR migracji musi więc przed scaleniem przejść pełną regresję (ręczne uruchomienie z `pelny_e2e`).
- **Budżet instalacji PWA** (≤ 600 żądań, < 40 MB): w przeglądzie tego planu zmierzono 600 z 600 żądań i 37,1 MB.
  Wolnych żądań nie ma; ładowanie na żądanie tego nie zmienia, bo każdy plik ma wpis w pamięci offline. Nowy plik JS
  (już od kroku 3 etapu 2) wchodzi jedną z dróg: do paczki interfejsu wizyt (cała paczka to jedno żądanie; tak weszły
  pliki ICD-10 i jest w niej `vilda_patient_treatment_ui.js`), jako kod dopisany do istniejącego pliku albo
  po podniesieniu limitu — D10.
- Plik testu o nazwie `karta-pacjenta-*` musi mieć wpis w `ALGORITHMS.md`.
- Pomiary w przeglądarce wykonano w Chromium; telefon to emulacja, nie WebKit.

## #1120 („Wizyta w toku”) — scalony 2026-11-30

Zmienił 90 plików (+2306 / −392; poza testami i HTML 23 pliki, +1097 / −145). Względem tego planu:

- **Zostaje na stałe:** osobne „Zapisz zmiany” i „Zakończ wizytę”; obliczenie GH zapisane w wizycie
  (`payload.ghCalculation`, wersja 1); blok `VildaGhVisitCalculationUI` w kalkulatorze. Ten blok zapisuje w wizycie
  nie tylko liczby, ale i tekst odczytany z okna kalkulatora (`doseText` z pola wyniku, `supplyText` z wiersza
  zapotrzebowania). Treść tych pól jest więc częścią zapisu wizyty; wyjęcie obliczeń i gospodarz z etapu 3 nie zmieniają
  jej bez zmiany wersji zapisu.
- **Do rozszerzenia w etapie 3:** zapis obliczenia w wizycie otwartej na stronie głównej (dziś tylko z ramki DocPro).
- **Do usunięcia w etapie 5 (tylko GH):** zapis obliczenia GH z ramki DocPro i pozycje GH na liście blokad
  `vilda_docpro_visit_guard.js`.
- **Zostaje do etapu 6 (zależnie od D3):** przekazanie otwartej wizyty z samodzielnie otwartej strony głównej do DocPro
  w powłoce (szyfrowany wpis `docpro-visit`, oczekiwanie na zimny start do 90 s, obejście dla WebKit), pasek działań
  wizyty w DocPro, pożyczanie wyniku spożycia energii — korzystają z nich także otyłość, bisfosfoniany i spożycie.

## Ryzyka

| Ryzyko | Ograniczenie |
|---|---|
| Wszystkie rodzaje wpisu punktów w dwóch miejscach między etapem 4 i 5 | jedna droga zapisu (`VildaGhPunkty`); test zgodności w obu kierunkach; etapy 4–5 możliwie blisko siebie |
| Zmiana wyniku dawki przy wyjmowaniu obliczeń | siatka przypadków z zamrożonym wynikiem przed pierwszą zmianą; akceptacja kliniczna właściciela (§3) |
| Kalkulator w Karcie liczy w innym programie niż leczenie pacjenta | gospodarz ustawia program i preparat z bieżącego kursu; warunek wejścia etapu 3 |
| Nazwa lub komentarz w odtworzonym źródle wprowadzający w błąd | przegląd właściciela fragmentów przy regułach dawkowania |
| Regresja niewidoczna w CI | pełna regresja przed scaleniem każdego PR migracji |
| Konflikt kopii wierszy monitora z historią pomiarów | monitor nie jest ładowany na `index.html` |
| Utrata testów DocPro | przenoszenie testów razem z funkcją; lista 119 plików |
| Ruchomy cel (pliki GH często zmieniane) | zamrożenie plików na czas odtwarzania źródła; jeden wątek na obszar (§9) |

## Decyzje do podjęcia przez właściciela

- **D1** — wybór rodzaju leczenia: wariant A (lista pod przyciskiem) czy B (okno). **Rozstrzygnięte 2026-12-01: B.**
- **D2** — praca bez wczytanego pacjenta. Dziś DocPro bez pacjenta (także samodzielny `docpro.html`) działa jak
  kalkulator: liczy dawkę i pozwala wpisywać punkty leczenia, których nie zapisuje w żadnej wizycie. Propozycja: po
  etapie 5 zostaje sam kalkulator dawki, bez zapisu i bez punktów; do wyboru miejsce — „Narzędzia kliniczne” na stronie
  głównej albo okrojone okno w DocPro. Punkty leczenia tylko w Karcie.
  **Rozstrzygnięte 2026-12-01:** po etapie 5 sam kalkulator dawki, bez zapisu i bez punktów, w „Narzędziach klinicznych” na stronie głównej; punkty leczenia tylko w Karcie.
- **D3** — zakres rezygnacji z DocPro: propozycja — do Karty przechodzą terapie prowadzone w czasie (GH, otyłość,
  bisfosfoniany); kalkulatory bez zapisu (antybiotyki, grypa, nadciśnienie, rak tarczycy) zostają jako narzędzia.
  **Rozstrzygnięte 2026-12-01:** jak w propozycji.
- **D4** — tryb „Tylko odczyt”: czy wolno w nim policzyć dawkę jako podgląd bez zapisu i czy wolno zaplanować wizytę
  kontrolną w Terminarzu. Punkty leczenia — tylko w rozpoczętej lub edytowanej wizycie.
  **Rozstrzygnięte 2026-12-01:** podgląd dawki bez zapisu — tak; wizyta kontrolna w Terminarzu i punkty leczenia — tylko w rozpoczętej lub edytowanej wizycie.
  **Zmiana 2026-12-01 (makieta 4a):** punkt wsteczny, edycja i usuwanie punktu — także w trybie „Tylko odczyt”; otwartej wizyty wymaga tylko punkt „z tej wizyty”.
- **D5** — czytelne źródło: (a) czy opisany dowód równoważności wystarcza jako „jednoznaczny sposób odtworzenia
  artefaktu” (`AGENTS.md` §2), mimo że bieżącego pliku nie da się odbudować bajt w bajt; (b) czy esbuild może być
  narzędziem deweloperskim wyłącznie do tego sprawdzania; (c) artefakt ze źródłem obok (każdą późniejszą zmianę
  wprowadza się w obu plikach, automat pilnuje zgodności, w źródle do poprawienia 60 błędów ESLint) czy plik czytelny
  wdrażany wprost (testy w 16–18 z 33 plików trzeba przepiąć z tekstu artefaktu na zachowanie; pliki rosną z ok. 92
  i 133 KB do ok. 150–170 KB).
  **Rozstrzygnięte 2026-12-01:** (a) tak, (b) tak — esbuild wyłącznie jako narzędzie sprawdzające, (c) czytelny plik wdrażany wprost.
- **D6** — czy istnieje lokalny folder źródeł z czerwca–lipca 2026 (albo jego kopia zapasowa).
  **Rozstrzygnięte 2026-12-01:** są czytelne źródła obu plików z 2026-07-07 (strukturalnie identyczne z artefaktami z `202a3154`); zapisane w gałęzi roboczej `agent/gh-zrodla-lipiec`, `zrodla/gh-2026-07-07/` z opisem sprawdzenia. Zmiany po 7.07 trzeba odtworzyć z historii `audyt`.
- **D7** — kolejność: kalkulator w Karcie na dzisiejszym pliku (szybciej; zminifikowana część bez zmian, zmienia się
  tylko czytelny blok z #1120; kalkulator nadal czyta masę z pól formularza) czy dopiero po wyjęciu obliczeń.
  **Rozstrzygnięte 2026-12-01:** najpierw wyjęcie obliczeń (etap 2), potem kalkulator w Karcie.
- **D8** — czy przeniesienie 1:1 stałych bez zapisanego źródła medycznego (tabela programów, przeliczenia, teksty
  zaleceń, daty kontroli) wystarczy opisać jako „przeniesione bez zmian” z testem różnicowym, czy każda tabela
  potrzebuje najpierw źródła i wpisu w `ALGORITHMS.md`. `AGENTS.md` §3 i `docs/ARCHITECTURE.md` wymagają przy
  modyfikacji modułu referencyjnego, żeby normy były w osobnym pliku danych z nazwanym źródłem. Propozycja: tabela
  programów przechodzi 1:1 do pliku danych (jak `vilda_gh_dawka_dane.js`) z polem źródła do uzupełnienia przez
  właściciela.
  **Rozstrzygnięte 2026-12-01:** przeniesienie 1:1 do plików danych z testem „te same wyniki” i polem źródła do uzupełnienia przez właściciela.
- **D9** — wygląd sekcji GH. Etap 1 pokazuje dzisiejszy panel GH (kafle i przełącznik „Przegląd | Trend dawki |
  Analiza”) pod nagłówkiem w stylu pozostałych sekcji „Leczenia”, bez zmiany `vilda_auth_ui.js`. Pełne przerysowanie
  panelu w stylu nowych sekcji wymaga napisania go od nowa w czytelnym kodzie i jest możliwe najwcześniej w etapie 4c.
  Do decyzji: czy takie przerysowanie robić. **2026-12-01: etap 1 bez przerysowania — potwierdzone przez właściciela.**
- **D10** — nowe pliki JS od etapu 2: paczka interfejsu wizyt (propozycja), dopisywanie do istniejących plików czy
  podniesienie limitu 600 żądań.
  **Rozstrzygnięte 2026-12-01:** paczka interfejsu wizyt.
- **D11** — pierwsze „Włączenie leczenia” poza DocPro. Decyzja z 2026-10-07 (P-GH-PUNKT-Z-WIERSZA) pozwala dodać punkt GH
  poza DocPro tylko wtedy, gdy pacjent ma już punkt Włączenia. Etap 4a to zmienia: Włączenie wpisuje się w Karcie.
  Potrzebne potwierdzenie i makieta.
  **Rozstrzygnięte 2026-12-01:** tak — Włączenie w Karcie w rozpoczętej wizycie; makieta do akceptacji przed kodowaniem (etap 4a).
- **D12** — trzy tabele dawek programów (kalkulator, `gh_therapy_segments.js`, pasmo w `vilda_auth_ui.js`): czy różnica
  dla SNP (0,025 i 0,034 mg/kg/d) jest zamierzona, która tabela jest wzorcem i jakie ma źródło. Do tej decyzji tabele
  przenosi się osobno, bez scalania.
  **2026-12-01: odłożone** — tabele przenoszone osobno, bez scalania, do decyzji klinicznej właściciela.

## Rozstrzygnięcia wykonawcy (do przeglądu właściciela)

- Etap 1 obejmuje wyłącznie czytelny moduł Karty w Gabinecie; klasyczna Karta zostaje bez zmian.
- Leczenie GH jest na liście leczeń pozycją wyprowadzoną z punktów wizyty — bez nowego zapisu w rejestrze leczeń.
- Sekcja GH dostaje nagłówek o nazwie z wyboru („Leczenie hormonem wzrostu / IGF-1”).
- W makiecie trzy elementy dzisiejszego wyglądu są ciemniejsze, bo dziś mają za słaby kontrast: etykiety kafli GH
  (ok. 3,7:1), wybrany przełącznik „Przegląd” (ok. 2,7:1 u góry gradientu) i tekst przycisku na jasnym tle (4,2:1).
  Poprawa tych miejsc w aplikacji to osobna, mała zmiana wyglądu.
- Numeracja etapów 0–6 jak w analizie przekazanej właścicielowi w rozmowie 2026-11-30; etap 2 rozbity na trzy kroki,
  etap 4 na trzy części.

## Odrzucone warianty

1. Dzisiejszy monitor załadowany na stronie głównej — konflikt z historią pomiarów, brak blokady w „Tylko odczyt”, okna
   komunikatów pod Kartą w oknie, brak ponownego montażu po przebudowie Karty.
2. Kalkulator zostawiony pod formularzem na ekranie „Analiza” z samym przyciskiem wejścia — najtańsze, ale nie jest
   „w Karcie”.
3. W3 (bez odtwarzania źródeł) jako stan docelowy — nie pozwala bezpiecznie wyjąć obliczeń ani zbudować tabeli punktów.

## Materiały analizy wstępnej

Spis 98 obliczeń, lista 119 plików testów z przypisaniem do etapów, narzędzie odtwarzające czytelne źródło z jego
sprawdzianami oraz skrypty pomiarów w przeglądarce powstały w sesji roboczej i **nie są w repozytorium**. Wykonawca
przekazał je właścicielowi jako archiwum. Przed etapem 2 wchodzą do repozytorium w uporządkowanej postaci: spis i lista
jako załączniki tego planu, narzędzie w `tools/` z własnym testem.

## Czego nie sprawdzono

- Czasów ładowania i działania. Plan nie obiecuje przyspieszenia; spodziewany zysk to mniej miejsc zapisu.
- Zachowania na prawdziwym iPhonie (WebKit) i Karty wewnątrz powłoki `app.html`.
- Większości pomiarów osadzenia po scaleniu #1120 — na `d2b75884` powtórzono tylko część (zapis obliczenia w wizycie, odświeżenie
  Karty, przejście „Przegląd” → „Analiza”, nasłuchy pola masy, dotyk, dowód równoważności źródeł).
- Poprawności samego #1120 — oceniano zakres, nie kod.
- Częstości konfliktu kopii wierszy monitora w prawdziwych danych.
- Klasycznej Karty (`vilda_auth_ui.js`) jako miejsca dla kalkulatora.
- Co pokazuje DocPro otwarty z Karty w trybie „Tylko odczyt” (ustalono z kodu, nie w przeglądarce).
