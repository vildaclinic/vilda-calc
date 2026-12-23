# Rozpoznania i przebieg leczenia w Karcie pacjenta

Zaakceptowany wariant B1 rozdziela zapisane rozpoznanie od epizodu leczenia.
Jeden pacjent może mieć kilka rozpoznań i kilka metod leczenia jednego problemu.
Kod ICD-10 jest opcjonalny. Lekarz wybiera go z katalogu albo jawnie zatwierdza
kod ręczny. Aplikacja nie nadaje go z BMI, nazwy leku, programu GH ani
wcześniejszych notatek.

## Dane i własność

Każde rozpoznanie i każdy epizod jest niezależną zwykłą notatką pacjenta.
`note.id` jest identyfikatorem rekordu, a `note.patientId` określa właściciela.
Nowy opcjonalny `treatmentContext` znajduje się wyłącznie w zaszyfrowanym
`bodyCipher`; nie jest jawną kolumną, preferencją, danymi formularza pomiaru ani
nowym magazynem. Kategoria `treatment` pozwala odnaleźć wpis w istniejącej
historii. Pole `medication` **poza** kontekstem pozostaje puste: nowy zapis nie
tworzy zdarzenia start/change/stop dla dawnego monitora leków.

Kontekst rozpoznania, wersja 1:

```js
{
  schemaVersion: 1, kind: 'diagnosis',
  name: 'Fikcyjne rozpoznanie', code: '', codingSystem: 'ICD-10',
  status: 'active', // active | closed
  dateISO: '2026-11-03'
}
```

Kontekst epizodu, wersja 1:

```js
{
  schemaVersion: 1, kind: 'therapy', title: 'Fikcyjne postępowanie',
  method: 'other', // pharmacological | nonpharmacological | other
  status: 'active', // active | closed
  startDateISO: '', endDateISO: '', diagnosisIds: [],
  medication: '', dose: '', notes: '', nextDateISO: '',
  followups: [{ id: 'fikcyjna-kontrola', dateISO: '2026-11-03',
    kind: 'Kontrola', body: 'Fikcyjna dokumentacja kontroli.' }]
}
```

`diagnosisIds` zawiera identyfikatory notatek rozpoznań. Nie zawiera kopii nazwy,
kodu ani danych innego pacjenta. Nowe powiązanie musi wskazywać rozpoznanie
odczytane w tej karcie. Nieczytelne lub nieobecne dawne powiązanie pozostaje
zachowane; edycja nie usuwa go po cichu. Zakończenie epizodu zmienia tylko jego
notatkę, bez zmiany stanu rozpoznania.

`medication` i `dose` są zapisem lekarza, bez analizy dawki. Przy zmianie metody
nie kasujemy wcześniej zapisanych wartości. Ludzki opis pokazuje je dla
farmakoterapii. Data następnej kontroli jest dokumentacją epizodu; sam jej zapis
nie tworzy automatycznie przypomnienia ani planu opieki.

## API i zabezpieczenia zapisu

`VildaPatientTreatmentModel` udostępnia czyste `normalize`, `decode`, `project`
i `describe`. Wersja nieobsługiwana lub błędny kontekst daje `unsupported`,
a brak pola — `none`. Brak rozpoznania lub leczenia nie jest oceną kliniczną.

`VildaPatientTreatmentStore.createScope({ vault, patientId, isCurrent })`
przechwytuje bieżącą sesję sejfu i zwraca:

- `read()` → `{ patientId, diagnoses, episodes, unsupported }`;
- `createDiagnosis(values, binding)` / `updateDiagnosis(dto, values, binding)`;
- `removeDiagnosis(dto, binding)` → `{ id, removed: true }`;
- `createEpisode(values, binding)` / `updateEpisode(dto, values)`;
- `addFollowup(dto, values, binding)` / `updateFollowup(dto, id, values)`;
- `dispose()`.

DTO zawiera `id`, `patientId`, `rev`, `updatedAtISO`, odłączoną kopię `baseNote`
i `context`. Edycja używa istniejącego `updateExistingPatientNote` z przechwyconą
rewizją i widoczną wersją. Utworzenie używa `savePatientNoteOnce` z losowym ID.
Zmiana właściciela, blokada lub odtworzenie innej sesji kończy operację przed
kolejnym krokiem. Opcjonalny zaufany drugi argument `{ isCurrent }` tych dwóch
istniejących aktorów jest sprawdzany również w ich dotychczasowej kontroli
`beforeCommit`, po szyfrowaniu i przed przekazaniem wiersza adapterowi. Callback
nie jest częścią notatki i nie trafia do eksportu.

Edycja i usunięcie istniejącego rozpoznania z `visitContext` wymagają bindingu
otwartej tej samej wizyty. Porównujemy trwały `visitId`; poprawienie daty wizyty
nie zmienia pierwotnego pochodzenia rozpoznania ani nie blokuje jego edycji.
Brak właściwej otwartej wizyty lub przeniesienie jej równolegle do kosza daje
`TREATMENT_VISIT_READONLY`. Ogólne rozpoznanie pozostaje ogólne i ignoruje binding
innej otwartej wizyty. Istniejące operacje nie wywołują `ensureRecorded`.

`removeDiagnosis` sprawdza przechwyconą rewizję przez natywnego aktora
`removeExistingPatientNote` z opcjonalnym zaufanym `{ isCurrent }`. Zapis usuwa
wyłącznie ten rekord oraz tworzy zwykły nagrobek notatki do synchronizacji.
Scoped usunięcie i nagrobek mają jeden atomowy commit: transakcję IndexedDB,
podmianę obu map pamięci albo istniejący etap chronionego workspace.
Kontrola otwartej wizyty odbywa się pod tą samą blokadą pacjenta co kosz wizyt;
chroniony workspace zachowuje własną natywną granicę zatwierdzania sesji.
Konflikt rewizji daje `TREATMENT_CONFLICT`; utrata właściciela przed rozpoczęciem
zatwierdzania zatrzymuje operację. Usunięcie nie zamyka terapii, nie kasuje jej
`diagnosisIds`, nie zmienia pomiarów ani snapshotu wizyty. Dotychczasowe
odwołanie do usuniętego rozpoznania pozostaje „Rozpoznanie niedostępne”. Nie ma
osobnego przywracania rozpoznań z kosza wizyt.

Odczyty i otwieranie zakładki niczego nie zapisują. Nieobsługiwany kontekst jest
tylko do odczytu również w dawnych ścieżkach edycji notatek. Natywne przeniesienie
całego pacjenta zachowuje taki nieprzezroczysty dokument pod tym samym ID;
import i synchronizacja przenoszą go bez interpretowania jego pól.

Edytor rozpoznań i epizodów jest dostępny w nowej Karcie pacjenta na stronie
głównej. Dotychczasowa Karta ma własny edytor rozpoznań ogólnych. Wpisy
epizodów można w niej odczytać w „Notatkach”. Do edycji epizodu służy nowa
Karta pacjenta.

### Wybór rodzaju leczenia i sekcja GH (P-GH-DO-KARTY, etap 1)

Plan: `docs/GH_DO_KARTY_PLAN.md`. Decyzja właściciela z 2026-12-01: D1 = wariant B
(okno z opisami). „Dodaj leczenie” w czytelnym module Karty (`vilda_patient_treatment_ui.js`,
w Gabinecie i w Karcie w oknie) pyta rejestr modułów leczenia. Wpis rejestru ma
identyfikator, nazwę, opis zależny od pacjenta, warunek „pacjent ma to leczenie”
i funkcję otwarcia. Są trzy wpisy: `gh-igf` („Leczenie hormonem wzrostu / IGF-1”),
`otylosc` („Leczenie otyłości”, od 2026-12-23 — sekcja niżej) i `other` („Inne
leczenie” — dotychczasowy formularz bez zmian).
`VildaPatientTreatment.modules` podaje ich identyfikatory i nazwy tylko do odczytu.

Okno wyboru to `<dialog id="vhomePatientTreatmentChooser">` z nazwą
„Wybierz rodzaj leczenia”. Po otwarciu fokus jest na pierwszej pozycji, Tab
i Shift+Tab krążą w oknie, Esc i „Zamknij wybór leczenia” zamykają tylko to okno
i wracają na „Dodaj leczenie”. Po „Inne leczenie” formularz otwiera się tak, jakby
wywołał go „Dodaj leczenie”, więc po jego zamknięciu fokus wraca na ten przycisk.
W Karcie w Gabinecie „Dodaj leczenie” bywa pozycją menu „⋯” (P-LECZENIE-WARIANT-A,
niżej) — wtedy fokus wraca na „⋯”.
Na telefonie okno jest wyśrodkowane nad dolnym menu powłoki.

Sekcję GH karmi gospodarz Karty (`vilda_home_patient_native.js`) opcją
`ghTherapy: { points, panel }`: `ghTherapyPoints` tej samej wizyty, z której rysuje
się dzisiejszy panel GH, i sam węzeł panelu z bloku „Monitorowanie leczenia”.
Bez tej opcji GH nie jest dostępny, a „Dodaj leczenie” otwiera od razu formularz.
`VildaPatientTreatment.describeGh(points)` daje z punktów tylko nazwę terapii,
stan, program, liczbę punktów i wiek Włączenia — według tych samych reguł co
nagłówek dzisiejszego panelu (kursy z `VildaTrajectoryAnalysis.ghKursy`). Nie liczy
dawek i niczego nie zapisuje.

- Pacjent z punktami GH: sekcja jest widoczna od wejścia w „Leczenie”. Pod
  nagłówkiem sekcji stoi dzisiejszy panel bez przerysowania; jego własny nagłówek
  jest ukryty stylem. Zakładki panelu (decyzje właściciela 2026-12-09, makieta
  Z1–Z6): „Przegląd” · „Wydanie leku” · „Punkty leczenia” · „Trend dawki” ·
  „Analiza”. „Wydanie leku” ma blok „Dawka i wydanie leku” (etap 3, niżej; tylko
  w Karcie w Gabinecie), „Punkty leczenia” — blok „Punkty leczenia” (etap 4a,
  rata 2, niżej); oba bez tytułów nad treścią. Panel ma dla nich gniazda
  (`data-kg-gniazda`), a sekcja podaje bloki zdarzeniem `vilda-kg-gniazda`
  (`{ wydanie, punkty, pokaz }`; `null` — bez zakładki). Na start „Przegląd”, potem
  Karta pamięta zakładkę dla pacjenta, także przez przebudowę po zapisie wizyty
  (otwarcie to wczytanie pacjenta albo wyczyszczenie danych); blok punktów
  czekający z fokusem na przebudowę dostaje zakładkę „Punkty leczenia” (`pokaz`).
  Na telefonie pasek zakładek przewija się w bok tylko w sobie. Bez panelu z gniazdami (pierwsze punkty w otwartej wizycie, panel
  bez przełącznika) bloki stoją pod panelem, z tytułami. Od kroku 5a (P-GH-DO-KARTY-5A,
  2026-12-13) sekcja nie ma stopki „Przejdź do DocPro” ani zdania „Dawkę oblicza się w DocPro.”:
  w Karcie w oknie zakładka „Wydanie leku” pokazuje tylko do odczytu ostatnie obliczenie
  zapisane w wizycie (z „Kopiuj zalecenia”), a bez niego — „W zapisanych wizytach nie ma
  obliczenia dawki. Dawkę obliczysz w Karcie pacjenta w Gabinecie, w otwartej wizycie.”.
  Leczenie GH jest też pozycją listy leczeń (w Karcie w Gabinecie — przełącznika
  leczeń, „rhGH”), wyprowadzoną z punktów, bez zapisu w rejestrze leczeń. Panel otyłości ma od
  2026-12-23 własną sekcję (niżej).
- Pacjent bez punktów GH: wybór GH otwiera sekcję w stanie początkowym (nagłówek
  „Nie zapisano jeszcze punktów leczenia.”; w otwartej wizycie blok „Dawka i wydanie leku”
  z kalkulatorem nad „Włącz leczenie z tej wizyty” i „Kontynuuj leczenie z tej wizyty” —
  okno pierwszego punktu bierze program, preparat i dawkę z obliczenia (krok 5a, E5 5);
  stopka z „Anuluj”). Stan nie jest zapisywany; „Anuluj” (dopóki lista jest pusta) zamyka
  sekcję i wraca na „Dodaj leczenie”.
- Do kroku 5a stopka sekcji miała „Przejdź do DocPro” (zwykły odnośnik `docpro.html`). Od 5a
  GH w DocPro jest tylko do odczytu, a punkty, dawkę i wizytę kontrolną prowadzi się w Karcie
  (`docs/clinical/ALGORITHMS.md`, P-GH-DO-KARTY-5A).

Klasyczna Karta w `vilda_auth_ui.js` nie zmienia się.

### Sekcja „Leczenie otyłości” (P-OTYLOSC-DO-KARTY, etap 2)

Plan i przyjęte odpowiedzi właściciela (2026-12-23): `docs/OTYLOSC_DO_KARTY_PLAN.md`, „Etap 2”; przypadki:
`docs/clinical/ALGORITHMS.md`, P-OTYLOSC-SEKCJA. Zapis, obliczenia, okno „+ Kontynuacja”, treść karty otyłości i klasyczna
Karta są bez zmian.

- **Skąd stan.** `VildaDziennikOtylosciUI.leczenie(węzeł)` (`vilda_cykle_leczenia.js`) oddaje skrót stanu, z którego narysowała
  się karta pod nagłówkiem: stan ostatniego cyklu, lek, daty, liczbę wpisów i konfliktów. Lista leczeń, nagłówek sekcji,
  kafel w Karcie w oknie i opis w oknie wyboru biorą go z tego jednego miejsca. Nie ma osobnego odczytu ani zapisu.
  Karta „wg notatek” nie ma wpisów, więc jej lek i stan są brane z jej nagłówka.
- **Gniazdo modułu.** Wpis rejestru z polem `slot` ma sekcję z żywą kartą gospodarza. Sekcja stoi zaraz po `.vpt-content`
  i przechodzi przez każde rysowanie jako ten sam element, więc fokus, wykres i wybrany widok karty zostają. Kolejny moduł
  (bisfosfoniany) może użyć tego samego gniazda. Sekcja GH zachowuje swój kod.
- **Karta otyłości rysuje się sama** po zapisie wpisu. Lista i nagłówek idą za nią, gdy zmienił się skrót; otwarty formularz
  leczenia odkłada to do swojego zamknięcia.
- **Pacjent bez wpisów.** Sekcja otwarta z okna wyboru najpierw odczytuje dziennik i zapisane wizyty, dopiero potem pisze „Nie
  zapisano jeszcze wpisów leczenia.” Możliwe wyniki i teksty: P-OTYLOSC-SEKCJA (tak samo przy samych usuniętych wpisach). Gdy wpisy są w dzienniku, a Karta ich
  nie pokazuje, moduł raz prosi gospodarza o ponowny odczyt pacjenta (`onReload` w `vilda_home_patient_native.js`). Wynik
  dostaje też czytnik ekranu, w stałym elemencie `role="status"`.
- **Błąd odczytu dokumentacji leczenia.** Karta GH stoi w tym samym węźle gospodarza co karta otyłości, a swojej sekcji wtedy nie
  ma. Dostaje osobne miejsce z własnym nagłówkiem, nigdy pod nagłówkiem „Leczenie otyłości”. Po udanym „Spróbuj ponownie”
  moduł prosi gospodarza o ponowny odczyt pacjenta, bo karta otyłości powstaje z notatek, a te mogły się nie wczytać razem
  z dokumentacją.
- **Same usunięte wpisy to nie leczenie:** pozycja „Otyłość · usunięte wpisy” jest na liście, ale Karta otwiera się na niej
  tylko wtedy, gdy nie ma żadnego innego leczenia, także zakończonego.
- **Skok z Notatek** („Wpisy leczenia otyłości (n) — Leczenie →”) wybiera otyłość także wtedy, gdy ostatnio wybrane było GH.
  Karta w sekcji nie ma własnego pudełka (`display: contents`), więc do sekcji przewija moduł leczenia, nie `vilda_auth_ui.js`.
- **Starszy `vilda_cykle_leczenia.js`** w trakcie aktualizacji PWA (bez `leczenie`): modułu nie ma, a karta otyłości stoi jak
  dawniej pod treścią, zawsze widoczna.
- **Karta w oknie:** „Przebieg” przewija okno Karty, a nie stronę pod nim, a „Anuluj” pustej sekcji oddaje fokus przyciskowi
  widocznemu na ekranie. Oba działają tak także przy GH.

### Układ zakładki „Leczenie” w Karcie w Gabinecie (P-LECZENIE-WARIANT-A)

Decyzja właściciela z 2026-12-10: makieta „Wariant A” (komputer, telefon i plansza stanów;
plik makiety poza repozytorium) ze szczegółami 1–6 z zestawienia przed i po. Zmiana dotyczy
tylko układu kompaktowego modułu (`compact: true`, Karta w Gabinecie); Karta w oknie
i dotychczasowa Karta w `vilda_auth_ui.js` zostają bez zmian. Zapisy, okna edycji, sekcja GH
i jej panel są te same — zmienia się tylko, gdzie stoją.

- **Linia rozpoznań** zamiast sekcji „Rozpoznania” z przyciskami: etykieta „Rozpoznanie”
  (przy kilku „Rozpoznania”), chip na każde rozpoznanie (kod, nazwa, „· data”, przy
  zamkniętym „· zamknięte · data”) i przycisk „⋯” (44 × 44 px). Chip otwiera to samo okno
  co dawne „Edytuj” — edycja w wizycie z datą rozpoznania, jak dotąd. Bez rozpoznań:
  „nie uzupełniono” i widoczny przycisk „Dodaj rozpoznanie”. Pod linią — jak dotąd — zdanie
  o siatkach Zemel 2015, gdy rozpoznanie je wybiera.
- **Menu „⋯”** (`role="menu"`): „Dodaj rozpoznanie”, „Edytuj rozpoznanie …” z dopiskiem
  „zmiana w wizycie z …” dla każdego rozpoznania, separator, „Dodaj leczenie”. Strzałki,
  Home i End przechodzą po pozycjach, Esc zamyka menu (nie Kartę) i wraca na „⋯”, Tab i klik
  obok zamykają je bez przenoszenia fokusu. Okno otwarte z menu oddaje fokus „⋯”.
  Menu jest zawsze, gdy „Dodaj leczenie” nie stoi na widoku (są rozpoznania, leczenia albo
  panel „Monitorowania leczenia”); u pacjenta bez żadnych zapisów oba przyciski są widoczne.
- **Przełącznik leczeń** zamiast kafli z „Przebiegiem”, gdy leczeń jest co najmniej dwa
  (`role="tablist"`, strzałki w lewo i w prawo przenoszą fokus): aktywne mają własne
  pozycje z kropką stanu, zakończone — jedną „Zakończone (n)”, a przy n > 1 drugi rząd
  z ich nazwami. Leczenie GH ma w przełączniku nazwę „rhGH”, leczenie otyłości — nazwę leku,
  inne — swój tytuł (za długi skraca wielokropek). Kolejność wśród trwających i wśród
  zakończonych: GH, otyłość, wpisy ręczne (decyzja z 2026-12-23). Wybór zostaje przy przejściu na inną zakładkę Karty (jak dotąd
  `selectedTreatmentId`). Przy jednym leczeniu przełącznika nie ma.
- **Wybrane leczenie** stoi pod przełącznikiem. Leczenie inne niż GH: nagłówek z tytułem,
  stanem („Aktywne” / „Zakończone”), metodą, „od <data>” (zakończone: „<początek>–<koniec>”,
  a bez daty początku „do <koniec>” — osobnego wiersza „Zakończenie” tu nie ma; poprawka
  z przeglądu PR #1255) i liczbą wpisów (bez „0 wpisów”), dalej to, co dotąd otwierał „Przebieg”. Sekcja GH
  przy wyborze innego leczenia jest schowana (`hidden`), nie usunięta — jej panel, wybrana
  zakładka i wykres „Trend dawki” zostają (gdy na wykres jest mniej niż 560 px — telefon i tablet — dawka i IGF-1 mają
  osobne wykresy, P-GH-TREND-TELEFON). Nagłówek sekcji GH ma stan i dopisek
  „od <wiek Włączenia>” z dawnego kafla.
- **Pacjent bez leczenia** (bez panelu „Monitorowania leczenia”): „Nie zapisano jeszcze
  leczenia.” z widocznym „Dodaj leczenie”.
- **Telefon** (do 680 px): chip rozpoznania bez daty i bez etykiety, w jednym wierszu z „⋯”;
  przełącznik w jednym rzędzie przewijanym w bok tylko w sobie.

Pomiar przed i po (fikcyjny pacjent, jedno rozpoznanie i rhGH): na komputerze 1440 × 900
kafel GH zaczyna się 272 px wyżej (570 → 298 px od góry okna), na laptopie 1366 × 768
widać go w całości (było 63%), na telefonie połowę (było 0%); nad kaflem jeden przycisk
działań („⋯”) zamiast czterech; zakładka niższa o 40% (662 → 394 px). Testy:
`tests/e2e/home-leczenie-wariant-a.spec.mjs`, `home-leczenie-wariant-a-mobile.spec.mjs`;
pomocniki działań dla pozostałych testów: `tests/support/leczenie-dzialania.mjs`.

### Sekcja „Leczenie” po zapisie w otwartej wizycie (F, decyzje właściciela 2026-12-10)

Decyzje „F 1–5 według rekomendacji” (makieta etapu 4c, plansze F1–F3; `docs/GH_DO_KARTY_PLAN.md`, „Po 4c-3”).
Zapis w otwartej wizycie (punkt dodany, poprawiony, usunięty albo unieważniony, „Zapisz zmiany”, „Zakończ wizytę”)
przebudowuje Kartę kilka razy. Sekcja „Leczenie” nie jest przy tym budowana od nowa:

- **Odświeżenie bez „Wczytywanie”.** Moduł (`vilda_patient_treatment_ui.js`) przy ponownym odczycie dokumentacji
  zostawia dotychczasową treść: bez „Wczytywanie dokumentacji leczenia…” i bez `aria-busy`. Gdy odczytane dane są takie
  same jak pokazane, nic nie rysuje. Gdy się zmieniły, sekcja GH zostaje tym samym elementem: nowy panel karty GH staje
  przed starym, bloki „Punkty leczenia” i „Dawka i wydanie leku” przechodzą do niego (`moveBefore`, fokus w nich zostaje;
  zdarzenie `vilda-kg-gniazda`), a dopiero potem stary panel znika. Pozostałe bloki dostają `odswiez()`.
  W układzie Wariantu A (Karta w Gabinecie) reszta zakładki — linia rozpoznań, przełącznik leczeń, wybrane leczenie —
  buduje się od nowa przed zachowaną sekcją GH, a sekcja dostaje od nowa stan panelu przełącznika (`hidden`, `id`,
  `role="tabpanel"`).
- **Przebudowa Karty dla tego samego pacjenta.** Gospodarz (`vilda_home_patient_native.js`) przenosi moduł do nowej Karty
  zamiast montować go od nowa: `park()` na starej Karcie, `adopt(host, options, moved)` na nowej. Moduł odmawia
  (`false` — wtedy montaż od nowa, jak dotąd), gdy zmienił się pacjent, użytkownik, wczytany zapis
  (`getApplyLoadedDataSequence`), układ (Gabinet / okno, `compact`) albo gdy trwa edycja leczenia lub otwarty jest wybór
  rodzaju leczenia. Nowa Karta wchodzi do powłoki obok starej (`keepsPrevious()`, `vilda_auth_ui.js`), moduł przechodzi
  wprost do niej, a stara Karta znika w `moved` — przed jakimkolwiek odczytem układu. Element z fokusem nie stoi więc
  nigdzie indziej w dokumencie i przeglądarka nie przewija do niego strony (F2).
- **Pomiary paska zakładek w następnej klatce.** Wybór zakładki karty GH w czasie wymiany panelu (`vilda-kg-gniazda`) mierzy
  pasek zakładek i podpisy kafelków w następnej klatce. Pomiar w trakcie wymiany wymuszałby układ z dwoma panelami naraz,
  a wtedy zakotwiczenie przewijania przesuwa stronę (na telefonie o wysokość paska, ok. 60 px).
- **Linia stanu bloku punktów zostaje tym samym elementem** (`vilda_gh_punkty_karta.js`, `trzymaj`). Gdy fokus jest na linii
  stanu, przebudowa bloku wstawia nową treść wokół niej, a jej nowy tekst ogłasza region `status`. Ten wpis jest
  dostarczeniem komunikatu, więc komunikat nie wraca drugi raz, także gdy lekarz przeniesie fokus przed końcem spokoju.
  Region wyciszony albo niesłyszalny (ramka pod inną powierzchnią powłoki, okno modalne, okno przeglądarki w tle) — zwykłą
  drogą, jak dotąd.
- **Blok zachowany przy przebudowie czyta stan od nowa.** `odswiez()` bloku punktów czyta ponownie najnowszą wizytę
  pacjenta i notatki unieważnień (`czytajPonownie`, jak nowy blok), więc zmiana zrobiona w innym miejscu nie umyka.
- **„Zakończ wizytę”.** Zapis zakończonej wizyty zmienia jej stan źródłowy (`sourceSnapshotId`), ale wizyta jest ta sama
  (`visitId`). Karta Gabinetu (`vilda_home_patient.js`, `ownsInline` → `sameVisit`) zostaje wtedy na miejscu i czyta się od
  nowa, zamiast zniknąć z „Wczytywanie karty pacjenta…”; moduł leczenia przechodzi do nowej Karty jak przy każdej
  przebudowie. Inna wizyta, brak wizyty albo otwarty edytor — jak dotąd.
- **Kontekst zachowanych bloków czyta się na bieżąco.** Bloki „Punkty leczenia” i „Dawka i wydanie leku” zostają przy
  przeniesieniu modułu do nowej Karty, więc ich kontekst (`ghPointsContext`, `ghWydanieContext`) czyta to, co nowa Karta
  może zmienić — etykietę pacjenta, układ zakładek i datę pokazanej wizyty — w chwili użycia, nie montażu. Po „Zakończ
  wizytę” blok dawki podpisuje więc masę datą zakończonej wizyty i bierze jej stan „Tylko odczyt”, nie poprzedniej.
- **Plakietka „ta wizyta” zostaje przez zapis.** W trakcie zapisu wizyty formularz bywa chwilowo niegotowy, a Gabinet
  przez ok. 250 ms nie potwierdza otwartej wizyty (wiązanie zablokowane). Blok bierze wtedy do samego wyglądu (plakietka,
  ostrzeżenie o innym pomiarze, dymek zajętego miesiąca) ostatni gotowy pomiar tej samej wizyty (`pomiarDoWidoku`,
  `vilda_gh_punkty_karta.js`), więc wiersz nie traci plakietki, żeby zaraz ją odzyskać. Przyciski i okno punktu biorą
  pomiar tylko z gotowego formularza, jak dotąd.
- **Odmowa przeniesienia.** Gdy moduł odmówi `adopt` (np. wczytany nowy zapis), gospodarz niszczy go, zanim zniknie stara
  Karta, i dopiero potem ją usuwa (`retire`) — nowy moduł zastaje fokus „nigdzie” i przywraca go jak przed F.
- **Strona nie przewija się przy przebudowie (F2).** Przeglądarka przesuwa przewinięcie w trakcie przebudowy (kotwiczenie
  przewijania przy treści wymienianej nad i pod blokiem z fokusem, przeniesienie tego bloku do nowej karty). Strona ma
  płynne przewijanie (`scroll-behavior: smooth`), więc takie przesunięcie byłoby animacją, która rusza dopiero po
  przebudowie — pomiar w jej trakcie go nie widzi (telefon, unieważnienie punktu: strona zjeżdżała o 196 px). Dlatego:
  - przerysowanie sekcji GH po zapisie (`keepGhPlace`, `vilda_patient_treatment_ui.js`) zapamiętuje położenie sekcji widocznej
    na ekranie i przywraca je w tym samym zadaniu;
  - podmiana Karty przenosząca moduł (`vilda_auth_ui.js`, `keepsPrevious()`) przywraca położenie strony sprzed podmiany;
  - na czas obu `<html>` dostaje klasę `vpt-instant-scroll` (`vilda_patient_treatment_ui.css`: `scroll-behavior: auto`),
    więc przesunięcie jest natychmiastowe i wraca, zanim przeglądarka narysuje klatkę.
- **Telefon.** Strona przesuwa się najwyżej o tyle, ile trzeba, żeby linia stanu z fokusem wyszła spod nagłówka Gabinetu
  albo znad dolnego menu (`scroll-padding`, marginesy przewijania linii stanu), tak jak dotąd po zapisie punktu.
- **Testy** (`tests/e2e/home-gabinet-gh-zapis-bez-migania.spec.mjs` i `…-mobile.spec.mjs`, pomocnik
  `tests/support/gh-zapis-bez-migania.mjs`, procesor spowolniony 4×). Obserwator sprawdza każdą klatkę przed malowaniem:
  ta sama sekcja GH, bez „Wczytywanie”, ta sama zakładka, plakietka „ta wizyta” nie znika, by wrócić, fokus na linii stanu
  i komunikat czytany raz. Położenie sekcji
  liczy się bez wysokości przypiętego nagłówka Gabinetu (`--gb-workspace-header-height`: nagłówek rośnie z treścią, np.
  +4 px po „Zakończ wizytę”, a to nie przewinięcie). Dozwolone przesunięcie to 2 px na zaokrąglenia plus odsłonięcie linii
  stanu z fokusem spod nagłówka albo znad dolnego menu, liczone w każdej klatce z jej bieżącego położenia i wysokości.

### Punkty leczenia GH w Karcie (P-GH-DO-KARTY, etap 4a, raty 2 i 3 — P-GH-PUNKTY-KARTA)

Blok „Punkty leczenia” rysuje `vilda_gh_punkty_karta.js` (`VildaGhPunktyKarta`, paczka
interfejsu wizyt). Nie ma go w `index.html`: `vilda_patient_treatment_ui.js` ładuje go
przy pierwszym pokazaniu sekcji GH (ukryta zakładka niczego nie pobiera). Do czasu
wczytania sekcja pokazuje „Wczytywanie punktów leczenia…”; błąd — komunikat
i „Spróbuj ponownie”; moduł innej wersji — prośbę o odświeżenie aplikacji.

- **Lista efektywna.** W otwartej wizycie tego pacjenta (nowa albo edycja) nagłówek
  sekcji, pozycja GH na liście leczeń i blok liczą się z listy roboczej wizyty
  (`VildaGhPunkty.wczytaj()`, ta sama, którą zapisze wizyta); poza tym — z wersji
  pokazanej przez gospodarza. Lista robocza musi być zgodna z listą własnego dokumentu
  i — gdy wersja pokazana ma punkty — mieć z nią co najmniej jeden wspólny punkt,
  inaczej blok jest nieaktywny („Nie można teraz potwierdzić otwartej wizyty…”; bez
  wspólnego punktu, np. po usunięciu w DocPro wszystkich punktów — „Lista punktów
  leczenia różni się od zapisanej w tej wizycie…” do „Zakończ wizytę”).
  Kafle dzisiejszego panelu liczą się z wersji pokazanej; w nowej wizycie, gdy lista
  robocza różni się od pokazanej, nad nimi stoi „Wskaźniki z wizyty z DD.MM.RRRR —
  przeliczą się po zakończeniu wizyty.”.
- **Lista.** 3 najnowsze punkty i „pokaż wszystkie” (w miejscu; stan per pacjent).
  Układ przyjęty 2026-12-16 to wiek, preparat, dawka, dawka na kg, pomiar i rodzaj.
  Gdy można edytować punkt, „Edytuj” pozostaje na końcu. Wiek, dawka podawana oraz wzrost
  i masa w kolumnie „Pomiar” mają ten sam rozmiar, kolor i grubość pisma, także na telefonie.
  Dawka na kg i wiek kostny pozostają w zwykłym kroju. Każdy punkt pokazuje własną nazwę i moc preparatu (`drug`), także gdy
  przez cały kurs stosowano jeden lek. Brak wpisu oznaczamy „—”. Wiersz unieważniony
  korzysta z kopii punktu z notatki.
  Plakietka „ta wizyta” przy punkcie z miesiąca wieku pomiaru otwartej wizyty.
  Do 800 px szerokości bloku pierwszy wiersz zawiera wiek, rodzaj i dawkę, drugi pomiar
  i dawkę na kg (na telefonie pomijamy dawkę na kg), a trzeci preparat i ewentualny
  wiek kostny. W szerokiej tabeli wiek kostny jest pod pomiarem. Punkt bez własnego wieku
  kostnego pokazuje wartość swojego pomiaru ze źródłem („z historii pomiarów”, „z tej wizyty”),
  a gdy ten sam pomiar ma dwie różne wartości, nad listą i przy punkcie stoi ostrzeżenie
  (P-WIEK-KOSTNY-ODCZYT w `docs/clinical/ALGORITHMS.md`).
- **„Dodaj punkt z tej wizyty”** (tylko w Karcie w Gabinecie, w otwartej wizycie
  z kompletnym pomiarem, jeden punkt na miesiąc wieku): okno w dwóch krokach —
  rodzaj (Kontynuacja, Zakończenie, Włączenie wg reguły kursów), potem program,
  preparat, dawka podawana (domyślnie ostatnia podawana) i zwinięty IGF-1. U pacjenta
  bez punktów „Włącz leczenie z tej wizyty” otwiera od razu Włączenie (dawka pusta).
  Na telefonie okno jest arkuszem dolnym. Pola okna nie są polami formularza pacjenta
  (moduł przechwytuje ich zdarzenia).
- **Zapis.** Punkt trafia do listy roboczej, okno się zamyka, a moduł zapisuje wizytę
  (jak „Zapisz zmiany”, razem z innymi niezapisanymi polami). W bloku zostaje komunikat
  „Zapisano punkt „…” (…). Wskaźniki przeliczą się po zakończeniu wizyty.” (edycja:
  „Wskaźniki przeliczone.”) do „Zakończ wizytę”; przy niepowodzeniu — „Punkt jest
  w tej wizycie, ale wizyty nie zapisano. Użyj „Zapisz zmiany”.”. Każdy komunikat
  dociera do czytnika ekranu raz (fokus albo region `status`), dopiero gdy Karta
  przestanie się przebudowywać (komunikat urwany późną przebudową na wolniejszym
  urządzeniu — jeszcze raz, w całości, chyba że lekarz już przeszedł dalej; pod
  oknem modalnym Karty — po jego zamknięciu); przebudowa Karty zostawia fokus
  w bloku, na nagłówku, i przewija blok do widoku, chyba że lekarz sam przewinął
  lub kliknął. Gdy lekarz działa w powłoce `app.html` (nagłówek, menu,
  wyszukiwarka), blok nie zabiera fokusu do ramki. Gdy przejdzie do innego okna
  przeglądarki, fokus zostaje w bloku, a komunikat dociera po powrocie.
- **Bez otwartej wizyty** („Tylko odczyt”) przycisk jest nieaktywny z powodem. Od 2026-12-05
  powód nie ma linków „Nowa wizyta” / „Edytuj wizytę z …” (decyzja właściciela: powielały
  przyciski nagłówka Gabinetu; odstępstwo od makiety R5/R6) — wizytę rozpoczyna i edytuje
  nagłówek Gabinetu. Zdanie nadal zależy od tego, czy edycja pokazanej wizyty jest dostępna.
  W Karcie w oknie (AuthUI) przyciski są nieaktywne („Punkty dodasz i poprawisz w Karcie
  pacjenta w Gabinecie.”).
- **Powód nieaktywnego przycisku — w dymku** (decyzja właściciela 2026-12-08, krok 3 R-02):
  blok nie ma notki pod przyciskami. Powód „Dodaj punkt z tej wizyty” / „Włącz leczenie
  z tej wizyty”, „Dodaj punkt wsteczny” i „Edytuj” (np. „Ta wizyta ma już punkt leczenia —
  popraw go przez „Edytuj”.”) pokazuje dymek po najechaniu, przy fokusie klawiatury i po
  dotknięciu na telefonie; Escape chowa dymek. Nieaktywny przycisk z powodem ma
  `aria-disabled="true"` (zostaje w kolejności fokusu) i `aria-describedby` dymku.
- **Punkt wsteczny, edycja i usuwanie (rata 3).** U pacjenta z punktami blok ma „Dodaj
  punkt wsteczny” (przed „Dodaj punkt z tej wizyty”) i „Edytuj” w każdym wierszu (na
  wąskim bloku i telefonie — link na końcu drugiej linii). Pacjent bez punktów — bez
  punktu wstecznego (R6). Okno punktu wstecznego: pomiar (wiek, wzrost, masa, wiek kostny)
  wpisany albo z „Wybierz z historii pomiarów” (zapisane wizyty tego pacjenta i wiersze
  karty zaawansowanej najnowszej wizyty, bez luster punktów; miesiąc wieku z punktem —
  wiersz nieaktywny; błąd odczytu — „Nie udało się odczytać historii pomiarów. Spróbuj
  ponownie.”), rodzaj z listy rozwijalnej, program, preparat, dawka (pusta) i IGF-1;
  „Zapisz i dodaj kolejny” zostawia okno ze statusem. Okno edycji pokazuje wartości punktu
  (wszystkie pola, także program) i „Usuń punkt” albo — przy punkcie z wcześniejszej
  wizyty — „Unieważnij punkt” z potwierdzeniem w miejscu stopki. Każde
  pole liczbowe przyjmuje przecinek; napis nieczytelny blokuje zapis z oznaczeniem pola.
  Jeden punkt na miesiąc wieku obejmuje punkt wsteczny i zmianę wieku; edycję i usunięcie
  sprawdza reguła zmiany listy (P-GH-PUNKTY-ZMIANA). Każda odmowa usunięcia zaczyna się od
  „Nie usunięto:”. Na telefonie oba okna są arkuszem od 60 px od góry ekranu (w powłoce
  `app.html` — od górnej krawędzi ramki, pod paskiem aplikacji).
- **Gdzie działają zmiany.** W otwartej wizycie (nowej albo edycji najnowszej) zmiany trafiają
  do listy roboczej, a wizyta zapisuje się raz, po zamknięciu okna. **Od R-01 (zasady
  dokumentacji medycznej, decyzja właściciela 2026-12-07) tylko tam:** w „Tylko odczyt” blok
  nie ma „Dodaj punkt wsteczny”, „Dodaj punkt z tej wizyty”, „Edytuj” ani notki
  (`DECYZJE.zmianyPozaWizyta = false`; `docs/clinical/EDM_AGENT_GUIDE.md`). Dalsza część tego
  punktu opisuje kanał „poprawka”, który zostaje w kodzie, nieosiągalny z interfejsu (wariant
  `zmianyPozaWizyta = true`, decyzja 3 A). W „Tylko odczyt”
  najnowszej wizyty (notka: „… Punkt wsteczny i edycję możesz zrobić teraz.”) każda zmiana
  to poprawka tej wizyty w miejscu, bez nowej wizyty (`docs/PATIENT_VISITS.md`); po zamknięciu
  okna Karta przeładowuje pokazaną wizytę i pokazuje wynik („… Wskaźniki przeliczone.”);
  bez przeładowania (także po powrocie przyciskiem karty w menu powłoki) — „Zapisano
  poprawkę. Otwórz wizytę ponownie, aby zobaczyć zmiany.” z „Odśwież widok wizyty”.
  W „Tylko odczyt”, gdy ten pacjent jest właśnie zapisywany w innej karcie, okno pokazuje
  „Czekam — ten pacjent jest zapisywany w innej karcie”. Przy starszej wizycie, Karcie
  w oknie, edycji starszej wizyty, wizycie zmienionej w innym miejscu albo błędzie odczytu
  najnowszej wizyty zmiany są nieaktywne z powodem. Powtórzony identyfikator na liście
  blokuje „Edytuj” (naprawa w DocPro).
- Kopia pomiaru punktu w historii pomiarów (kalkulator spożycia, oś czasu i wykresy Karty)
  zmienia się razem z punktem albo znika z nim — w tym samym zapisie, w otwartej wizycie
  i w „Tylko odczyt”; pasek potwierdzenia usunięcia mówi wtedy „Pomiar … zniknie też
  z historii pomiarów.”. Punkt z prawdziwego pomiaru (wizyty albo wiersza karty) zostawia
  pomiar jako zwykły (decyzja właściciela 2026-12-04, 10 A).
- Punkt wsteczny albo zmiana punktu do miesiąca wieku z innym pomiarem jest odmawiana:
  „W tym miesiącu wieku jest już pomiar … Wybierz go z historii pomiarów albo zmień wiek.”
  (wariant „Wpisz te same wartości albo zmień wiek.” do akceptacji) — decyzja 12 A. Odmowa
  obejmuje też zmianę wzrostu albo masy punktu w tym samym miesiącu, gdy jest w nim inny
  pomiar: taki punkt da się poprawić co do dawki, programu, preparatu i IGF-1 albo przenieść
  do innego miesiąca. Miesiąc z dwoma różnymi pomiarami nie przyjmie żadnego punktu: „W tym
  miesiącu wieku są już różne pomiary: … oraz …. Zmień wiek.” (wariant do akceptacji).
- Usunięcie ostatniego punktu w otwartej wizycie działa jak usunięcie każdego innego punktu —
  w Karcie („Edytuj” → „Usuń punkt”) i w monitorze GH w DocPro („Usuń”). Zapisana i zakończona
  wizyta ma wtedy pustą listę punktów (P-GH-PUSTA-LISTA-WIZYTA, 2026-12-08). Przykład: omyłkowo
  włączone leczenie — „Włączenie leczenia” dodane w tej wizycie i usunięte w niej, w Karcie albo
  w DocPro. Do tej zmiany zapis wizyty dopełniał pustą listę punktem z sesji głównej, więc
  Karta miała to usunięcie nieaktywne (decyzja 11 A z 2026-12-04, przełącznik
  `DECYZJE.usuwanieOstatniegoWWizycie`), a DocPro przy otwartej wizycie od 2026-12-08 też
  (P-GH-JEDYNY-DOCPRO, zdjęte tą zmianą). Od kroku 3 (R-02, niżej) usuwa się tylko punkt
  dodany w tej wizycie; punkt z wcześniejszej wizyty się unieważnia.
- **Cały kurs dodany pomyłkowo w tej wizycie** (5D 4, decyzja właściciela 2026-12-23, P-GH-NGENLA-KONTROLA). Gdy „Usuń
  punkt” dałby odmowę, bo kurs zostałby bez Włączenia albo kursy stałyby się sprzeczne, a wszystkie punkty tego kursu
  dodano w otwartej wizycie, okno proponuje „Usuń cały kurs (2 punkty)” — bez przyczyny i bez notatki. Kurs z choć
  jednym punktem z wcześniejszej wizyty: odmowa przy „Usuń punkt”, „Unieważnij cały kurs” przy punkcie wcześniejszym.
- **Unieważnienie punktu z wcześniejszej wizyty** (R-02, decyzje właściciela 2026-12-08,
  P-GH-UNIEWAZNIENIE; `docs/clinical/EDM_AGENT_GUIDE.md`, § 2 pkt 2). W otwartej wizycie punkt,
  którego identyfikator jest na liście innej zapisanej wizyty tego pacjenta (nie w Koszu), ma
  w oknie edycji „Unieważnij punkt” zamiast „Usuń punkt”. Pasek potwierdzenia pyta
  „Unieważnić punkt „{rodzaj}”, {wiek}?” i wymaga przyczyny: „Wpis omyłkowy”, „Punkt
  zdublowany” albo „Inna przyczyna” z polem „Opisz przyczynę” (wymagane). Po „Unieważnij
  punkt” Karta zapisuje najpierw jedną notatkę w Notatkach (kategoria „Leczenie”, tylko do
  odczytu: rodzaj, wiek, leczenie i pomiar punktu, przyczyna, data wizyty), potem listę
  roboczą bez punktu i wizytę. Ponowienie po błędzie nie tworzy drugiej notatki; inna przyczyna
  przy ponowieniu w tej samej wizycie — odmowa („…Wybierz tę samą przyczynę.”). Punkt zostaje
  na liście przekreślony ze znaczkiem „Unieważniony” i drugą linią „Unieważniono {data} ·
  Przyczyna: … · zobacz w Notatkach”; metryka bloku podaje liczbę unieważnionych. Nie liczy się
  do wskaźników. Kopia pomiaru punktu znika jak przy usunięciu (decyzja A). Unieważnienia nie
  da się cofnąć (B); wizyta z unieważnieniem przeniesiona do Kosza przywraca punkt, a notatka
  zostaje (C). Reguła kursów jak przy usunięciu (np. jedyne Włączenie kursu z innymi punktami —
  odmowa). Monitor GH w DocPro w otwartej wizycie ma „Usuń” takiego punktu nieaktywne
  z dymkiem „Punkt z wcześniejszej wizyty. Unieważnisz go w Karcie pacjenta: Edytuj ›
  Unieważnij punkt.” (E). Starsza wizyta w „Tylko odczyt” nie pokazuje późniejszych
  unieważnień.
- **„Dodaj punkt wsteczny” przed jedynym Włączeniem** (prośba właściciela 2026-12-08, wariant
  węższy): w otwartej wizycie, gdy jedynym punktem listy jest „Włączenie leczenia” z miesiąca
  wieku pomiaru wizyty albo późniejszego, przycisk jest nieaktywny z dymkiem „Punkt wsteczny
  byłby przed Włączeniem leczenia. Jeśli leczenie zaczęło się wcześniej, zmień ten punkt na
  Kontynuację przez „Edytuj” i dodaj wcześniejsze Włączenie.”. Jedyne Włączenie z wcześniejszego
  miesiąca — przycisk aktywny (między nim a dziś mogą być prawdziwe Kontynuacje).
- Telefon (≤ 600 px): okna punktu wstecznego i edycji są arkuszem; pole „Program” pokazuje sam
  kod programu (np. „SNP”), a mały tekst nagłówka — imię pacjenta: „{pacjent} · uzupełnienie
  dokumentacji” albo „{pacjent} · punkt z {wiek}” (długie imię skrócone wielokropkiem).
  Obrót telefonu przez 600 px przebudowuje okno z zachowaniem wpisanych wartości (decyzje
  właściciela 2026-12-04).

Stany, teksty, ścieżki zapisu i ograniczenia: `docs/clinical/ALGORITHMS.md`, P-GH-PUNKTY-KARTA
(raty 2 i 3).

### Dawka i wydanie leku GH w Karcie (P-GH-DO-KARTY, etap 3 — P-GH-WYDANIE-KARTA)

Blok „Dawka i wydanie leku” stoi pod kaflami sekcji GH, nad punktami leczenia (makieta
etapu 3, decyzje właściciela 2026-12-06 i 2026-12-07). Liczy model
`vilda_gh_wydanie.js` (`VildaGhWydanie`, bez DOM, 1:1 z kalkulatorem DocPro), rysuje
`vilda_gh_wydanie_karta.js` (`VildaGhWydanieKarta`). Oba pliki są w paczce interfejsu
wizyt, nie w `index.html`: `vilda_patient_treatment_ui.js` ładuje je przy pokazaniu
sekcji, po module punktów (program i preparat bieżącego kursu).

- **Kiedy jest.** Tylko w Karcie w Gabinecie i tylko u pacjenta z punktami leczenia.
  Kurs zakończony — blok zwinięty („Kurs zakończono w …”, „Rozwiń”). Brak masy
  w pomiarze — komunikat z odnośnikiem do Analizy.
- **Ten sam blok poza Kartą.** `kalkulator-gh.html` („Dawka GH / IGF-1” w menu
  „Narzędzia kliniczne”, plan PRO, etap 5b) rysuje go w trybie `kalkulator`: bez
  pacjenta i bez wizyty, masę wpisuje lekarz, nic się nie zapisuje i nie ma
  „Zaplanuj kontrolę”. Reguły: P-GH-KALKULATOR w `docs/clinical/ALGORITHMS.md`.
- **Co pokazuje.** Preparat (z bieżącego kursu), „Dawka podawana” ⇄ „Dawka na kg”
  (na starcie propozycja programu), linia dawki, notki, „Wydanie leku”: 90 dni,
  180 dni, „Inny okres” (liczba dni ⇄ systemowe pole daty kontroli), zapotrzebowanie,
  proponowana data kontroli, „Kopiuj zalecenia”, „Zaplanuj kontrolę” (okno „Dodaj
  wizytę kontrolną” — wpis w Terminarzu, jak w DocPro).
- **Masa.** Z pomiaru otwartej wizyty; w „Tylko odczyt” — z wizyty pokazanej w Karcie
  (podgląd).
- **Zapis.** W otwartej wizycie obliczenie (preparat, dawka, okres) zapisuje się
  w wizycie (`payload.ghCalculation`, `setVisitGhCalculation`, ten sam kształt co
  DocPro) po zmianie w bloku, po kopiowaniu zaleceń i przed oknem kontroli — nie przy
  samym otwarciu. „Zakończ wizytę” zapisuje je w sejfie razem z wizytą; ponowne
  otwarcie wizyty odtwarza preparat, dawkę i okres. „Tylko odczyt” niczego nie zapisuje,
  „Zaplanuj kontrolę” jest tam nieaktywne, „Kopiuj zalecenia” działa.
- **Punkt z obliczenia.** „Dodaj punkt z tej wizyty” → Kontynuacja bierze program,
  preparat i dawkę z obliczenia tej wizyty (gdy pasuje do danych programów i schematu
  preparatu); bez obliczenia — jak dotąd z ostatniego punktu kursu.
- **Przebudowa Karty.** Wpisane wartości są w pamięci strony (pacjent i wizyta);
  odświeżenie Karty ich nie gubi, a fokus wraca do pola, w którym lekarz pisał.
  Podczas zapisu i wczytywania formularza blok zostaje przy ostatnim znanym pomiarze
  (bez chwilowego „nie ma masy”), a zmiana jego wysokości nie przesuwa elementu
  z fokusem w punktach leczenia.
- **Brak sieci.** Gdy nie wczyta się moduł punktów, blok się chowa; jedno „Spróbuj
  ponownie” w bloku punktów wczytuje oba.

Stany, teksty i ograniczenia: `docs/clinical/ALGORITHMS.md`, P-GH-WYDANIE-KARTA.

Bieżący formularz z niezapisanymi zmianami, trwającym zapisem lub niepewnym
wynikiem zapisu korzysta z natywnej ochrony `beforeunload`. Odmowa odświeżenia
zachowuje ten sam formularz. Zamknięcie, blokada i usunięcie widoku zwalniają
handler; ochrona nie zapisuje szkicu automatycznie.

## Rozpoznania w dotychczasowej Karcie pacjenta (`audyt`, P-ROZPOZNANIA rata 1)

Decyzją właściciela z 24.11.2026 zapis rozpoznań wszedł do `audyt` przed nową
stroną główną, żeby rozpoznania dało się wpisywać i liczyć od razu. W tamtym
wydaniu trafiły do `audyt` model i magazyn (`runtime/patient-treatment-v1/model.js`,
`store.js`), osiemnaście punktów włączenia w sejfie z fragmentem
`vault-fragment.js` w stanie sprzed dokumentacji wizyt, katalog ICD-10 z
wyszukiwarką i kontrolką wyboru kodu oraz testy tych części. Kształt zapisu,
identyfikatory i transport są te same, więc rozpoznanie wpisane w dotychczasowej
Karcie jest dla nowej Karty zwykłym, edytowalnym rozpoznaniem.

Dotychczasowa Karta (`vilda_auth_ui.js`, blok `Kr_`) ma w zakładce „Leczenie”
sekcję „Rozpoznania pacjenta” — pierwszy blok zakładki, nad kartami leczenia
GH i otyłości. Zakładka jest przez to u każdego pacjenta, także bez leczenia.
Sekcja pokazuje rozpoznania z notatek, które Karta i tak czyta, oraz przyciski
„Dodaj rozpoznanie” i „Edytuj”. Formularz ma te same pola co w nowej Karcie:
nazwę, kod ICD-10 (kontrolka `VildaICD10Picker`), stan i datę. Zapis i edycja
idą przez `VildaPatientTreatmentStore.createScope(...)`. Epizodów leczenia
w tej Karcie nie da się dodać ani zmienić; jeśli istnieją (z nowszej wersji
aplikacji), sekcja mówi, ile ich jest, a ich treść jest w „Notatkach”.

Na stronach bez wczytanego katalogu Karta doczytuje trzy pliki przy pierwszym
otwarciu formularza. Gdy pliku nie ma, formularz pokazuje zwykłe pole kodu
ręcznego (do 24 znaków). Do chwili, gdy pole kodu jest gotowe,
przycisk „Zapisz” jest wyłączony, żeby edycja nie zapisała rozpoznania bez
jego kodu. Pliki są w paczce precache interfejsu wizyt
(`tools/build-visit-ui-precache.mjs`), więc pierwsze otwarcie działa też bez sieci.

W dotychczasowej Karcie „Edytuj” w „Notatkach” otwiera dla rozpoznania
dedykowany formularz (`ga` → `Kr_zNotatki`). Inny zapis leczenia jest tu tylko
do odczytu. „Usuń” przy rozpoznaniu usuwa je tym samym mechanizmem co formularz
(niżej), a przy innym zapisie leczenia pokazuje informację o trybie odczytu.
Sekcja odświeża się po każdej zmianie notatki pacjenta zgłoszonej przez sejf
(`onPatientNoteChanged`).
Formularz znika przy zablokowaniu sejfu i przy zmianie pacjenta lub sesji;
niezapisane zmiany chroni pytanie przy zamknięciu i `beforeunload`.

Statystyki Bazy pacjentów (P-ROZPOZNANIA rata 2) czytają rozpoznania całej bazy
jednym odczytem `listPatientNotesByCategory('treatment')` i dekodują je tym
samym modelem (`VildaPatientTreatmentModel.decode`); zliczanie według kodu
i nazwy opisuje wpis „P-ROZPOZNANIA, rata 2” w `docs/clinical/ALGORITHMS.md`.
Statystyki niczego nie zapisują i nie zmieniają rozpoznań.

### Usuwanie rozpoznania (`audyt`, P-ROZPOZNANIA rata 3)

Prośba właściciela z 24.11.2026: w dotychczasowej Karcie rozpoznanie ma się dać
usunąć, a mechanizm ma być zgodny z nową Kartą pacjenta, żeby późniejsze
scalenie nowej strony głównej było proste.

**Co widzi lekarz.** Formularz „Edytuj rozpoznanie” (otwarty z sekcji albo
z „Notatek”) ma na końcu, pod „Anuluj”, przycisk „Usuń rozpoznanie”. Pytanie
przed usunięciem: „Usunąć to rozpoznanie z kartoteki pacjenta?”, z dopiskiem
o powiązanych zapisach leczenia (zostają bez zmian) i o odrzuceniu
niezapisanych zmian formularza. Po usunięciu sekcja pokazuje „Usunięto
rozpoznanie.”. Gdy rozpoznanie zmieniło się w innym miejscu, usunięcie odmawia
(komunikat o zmianie zapisu), a formularz można już tylko zamknąć — jak po
nieudanym zapisie. Formularz nowego rozpoznania nie ma przycisku. „Usuń” przy
wpisie rozpoznania w „Notatkach” pyta tak samo i usuwa tą samą drogą
(`CareDeleteCheckedNote` → `Kr_usunZNotatek`); zwykłe usuwanie notatki nie
dotyka zapisów leczenia.

**Mechanizm — ten sam, co w nowej Karcie.** Interfejs woła
`removeDiagnosis(dto)` magazynu leczenia. Magazyn przekazuje przechwyconą
rewizję i widoczną wersję aktorowi `removeExistingPatientNote` ze świadkiem
`{ isCurrent, diagnosisMutation: { visitContext: null } }`. Aktor sprawdza
sesję, nagrobek, pacjenta i rewizję jak przy każdej zmianie istniejącej
notatki, potwierdza, że zapis jest obsługiwanym rozpoznaniem
(`TREATMENT_UNSUPPORTED` w innym razie), i usuwa zapis razem z nagrobkiem
`{ id, deletedAtISO, rev }` w jednym niepodzielnym kroku
(`commitDiagnosisDeleteForUser`: jedna transakcja IndexedDB na sklepach notatek
i nagrobków, podmiana obu map w pamięci albo etap chronionego workspace).
Nieudane zatwierdzenie nie zostawia ani usuniętego zapisu, ani nagrobka, ani
zdarzenia zmiany. Świadek jest utrwalany w chwili wywołania aktora
(`DiagnosisMutationInstall`), zanim wywołanie trafi do kolejki — późniejsza
zmiana obiektu opcji niczego nie zmienia. Zwykłe `removeExistingPatientNote`
bez świadka działa jak dotąd.

**Warstwa sejfu.** `VILDA DIAGNOSIS MUTATION V1` — te same ścieżki, nazwa
i znaczniki co na gałęzi nowej strony głównej:
`runtime/diagnosis-mutation-v1/vault-fragment.js`, `manifest.json`,
`tools/diagnosis-mutation-vault-delta.mjs`. Rata 3 trafiła do `audyt` jako
**wydanie bez dokumentów wizyt** (dziesięć punktów włączenia), nałożone
bezpośrednio na obraz warstwy leczenia:

| Część | `audyt` | Pełna warstwa (gałąź nowej strony głównej) |
| --- | --- | --- |
| `removeDiagnosis` w magazynie, eksport w zakresie | jest (bez bindingu wizyty) | jest, z bindingiem wizyty |
| przekazanie opcji do aktora, kontrola rodzaju zapisu, niepodzielne usunięcie, most adaptera hybrydowego | ten sam tekst | ten sam tekst |
| `commitDiagnosisDeleteForUser` w adapterach IndexedDB i pamięci | ta sama metoda, inne miejsce wstawienia | obok kosza wizyt |
| funkcje fragmentu | te same poza `DiagnosisMutationOrigin` | — |
| pochodzenie z wizyty (`visitContext`) | brak czytnika: zapis albo świadek, który nazywa wizytę, jest odrzucany (`TREATMENT_VISIT_READONLY`) | sprawdzane, edycja i usunięcie tylko z otwartej tej samej wizyty |
| edycja rozpoznania przez świadka, blokada pacjenta wspólna z koszem wizyt | brak (edycja idzie jak w racie 1) | jest |

**Scalona gałąź integracyjna.** Wspólny magazyn używa pełnej warstwy
obsługującej dokumenty wizyt. Dotychczasowa Karta przekazuje
`removeDiagnosis(dto)` bez bindingu i rozumie `TREATMENT_VISIT_READONLY`.
Wpis ogólny można w niej zmienić lub usunąć. Do edycji i usunięcia wpisu
z zachowanym `visitContext` służy źródłowa wizyta w nowym Gabinecie.

**Ograniczenie wydania z ratą 3 w `audyt`.** Ten klient nie odczytywał
pochodzenia zapisu z wizyty. Jeśli rozpoznanie z wizyty trafiało do niego
przez synchronizację bez zachowanego `visitContext`, widział je jako ogólne
rozpoznanie pacjenta. Mechanizm odzyskiwania brakującego kontekstu po
aktualizacji opisano niżej.

## Wyszukiwanie kodu ICD-10

W polu „Kod ICD-10 · opcjonalnie” lekarz wyszukuje kod lub polską nazwę.
Lokalny katalog CeZ zawiera 12 010 pozycji, stan na 31.03.2021; data jest
widoczna przy polu. Źródło, licencja i ograniczenia:
[ICD10_CATALOGUE.md](clinical/ICD10_CATALOGUE.md). Wyszukiwanie ignoruje
wielkość liter i polskie znaki, uwzględnia wszystkie wpisane wyrazy oraz
osobny kontekst kategorii. Zapis `E119` odnajduje `E11.9`. Lista pokazuje
najwyżej 12 kodów i liczbę pozostałych dopasowań; dalsze pisanie ją zawęża.

Tekst wyszukiwania nie jest polem zapisywanego dokumentu. Kod ustala dopiero
wybór podpowiedzi lub jawne zatwierdzenie własnego kodu ręcznego (do 24 znaków).
Nierozstrzygnięte wyszukiwanie blokuje zapis formularza. Puste pole usuwa kod;
rozpoznanie nadal można zapisać bez niego. Brak w historycznym katalogu nie
oznacza nieprawidłowego kodu. Dotychczasowe ręczne kody pozostają dostępne.

Wybranie pozycji zachowuje źródłowy kod wraz z `†`/`*`. Pełna nazwa katalogowa
uzupełnia puste pole nazwy albo poprzednią automatyczną nazwę z tego samego
edytora. Własny opis lekarza i nazwa istniejącego rozpoznania nie są nadpisywane;
można jawnie użyć nazwy z katalogu. Kategoria nadrzędna jest prezentowana osobno,
bez doklejania ani skracania zapisywanej nazwy. Limity modelu pozostają bez zmian.

Strzałki wybierają podpowiedź, Enter zatwierdza wyłącznie aktywną pozycję;
sam Enter w polu wyszukiwania nie zapisuje formularza. Escape najpierw zamyka
listę. Zapytanie nie trafia do sieci, historii, sejfu ani localStorage. Zamknięcie,
blokada i utrata właściciela usuwają formularz oraz jego wyszukiwanie. Katalog
i moduły wyszukiwania są częścią zweryfikowanego precache PWA i działają offline.

W Gabinecie ten sam katalog jest dostępny w „Dodaj pacjenta”, „Szybkiej
ścieżce” i „Leczeniu”. Ulubione kody są współdzieloną preferencją konta.
Gwiazdka zmienia listę ulubionych, a wybrany kod trafia do szkicu dopiero po
poleceniu „Dodaj do formularza”. Rozpoznanie zapisuje formularz danej ścieżki.

## Transport i zgodność

`Ft` odczytuje opcjonalne pole, `Ad` zachowuje je przy pominięciu przez starszego
wywołującego, a porównanie treści, CAS oraz deduplikator uwzględniają kontekst.
`Le` zachowuje pole całej zwycięskiej treści; starszy przychodzący zapis bez
rozszerzenia nie usuwa istniejącego kontekstu. Nie łączymy osobno pól dwóch
równoległych epizodów.

### Urządzenie, które dostało zapis leczenia na starszej wersji aplikacji (P-ROZPOZNANIA rata 4)

Starszy klient mógł odebrać rozpoznanie lub epizod jako zwykłą notatkę
`treatment` i zapisać ją bez `treatmentContext`. Po aktualizacji ta sama
rewizja i chwila zapisu nie kwalifikowały się jako nowsza wersja. Wpis był
widoczny w „Notatkach”, a sekcja rozpoznań i statystyki go pomijały.
Takiego przypadku dotyczyło zgłoszenie właściciela z 24.11.2026. Klient
znający dokumentację leczenia, lecz bez modelu wizyt, mógł zachować
`treatmentContext` i pominąć `visitContext`.

Pełna synchronizacja i zaszyfrowana delta notatki mogą uzupełnić brakujące
pola z poprawnej kopii przez `TreatmentSyncHydrationCandidate` oraz
`TreatmentHydrateSyncRecord`. Rata 4 w `audyt` odzyskiwała
`treatmentContext`. Pełna warstwa w gałęzi integracyjnej może również
odzyskać poprawny `visitContext`.

Uzupełnienie wymaga zgodności identyfikatora notatki i pacjenta, rewizji,
chwili zapisu oraz pól odczytu poza uzupełnianymi polami i znacznikami zmian
treści i stanu. Wersja z ładunku musi należeć do kategorii `treatment` i mieć
`treatmentContext`. Odzyskać można brakujące `treatmentContext` i `visitContext`.
Istniejące wartości muszą zgadzać się z ładunkiem.
Powiązanie podlega walidacji formatu wizyty. Kontekst leczenia z nowszego
formatu pozostaje nieprzezroczysty. Rewizje kartoteki mają odrębny model
niezmiennych dokumentów i osobne zasady scalania `profileContext`.

Sejf wykonuje uzupełnienie po ponownym odczycie pod blokadą notatki i po
rozstrzygnięciu usunięć. Zapisuje nowy szyfrogram, zachowuje rewizję i czas
zapisu i emituje pojedyncze zdarzenie `merge`, po którym otwarta Karta
odświeża sekcję. Kolejne pobranie tej samej kopii nie wymaga zapisu.
Różnice rewizji lub treści podlegają zwykłym regułom scalania. Pełna
synchronizacja może przekazać kompletną kopię innemu urządzeniu, które
uzupełni brakujące dane po aktualizacji.

Czytelne źródło warstwy `VILDA TREATMENT SYNC HYDRATION V1` znajduje się w
`runtime/treatment-sync-hydration-v1/vault-fragment.js`. Jej manifest przypina
trzy punkty włączenia, w tym odczyt kandydata przed blokadą i uzupełnienie po
ponownym odczycie rekordu pod blokadą.

Eksport pacjenta, kopia konta i delty korzystają z istniejących ścieżek notatek.
Import pacjenta zachowuje ID notatek i zmienia wyłącznie zewnętrzny `patientId`
na docelowego pacjenta. Tak samo działa natywne scalenie kart, więc powiązania
między ich przeniesionymi rozpoznaniami i epizodami pozostają stabilne. Nowe
pole nie wymaga migracji istniejącego sejfu ani zmiany indeksów IndexedDB.

Dotychczasowe dane i obliczenia GH/IGF-1, otyłości, leków oraz plany opieki nie są
przepisywane do tego rejestru. Pozostają pod własnymi nazwami i w istniejących
modułach. Ta zmiana nie dodaje algorytmów medycznych, norm, progów, kodowania
automatycznego ani oceny skuteczności dowolnej terapii.

## Odtworzenie artefaktu

Czytelne źródła to `runtime/patient-treatment-v1/model.js`, `store.js` oraz
`vault-fragment.js`. Manifest przypina ich skróty i osiemnaście dokładnych
punktów włączenia. `tools/patient-treatment-vault-delta.mjs` sprawdza pełne
odwrócenie warstwy i odtworzenie jej bajtów; nie formatuje pozostałego sejfu.
Chroniony blok natywnego clinical workspace pozostaje bez zmian. Aktualną bazę
tego prywatnego składacza opisuje jego własny manifest granicy.

Warstwa leczenia używa obrazu wejściowego opisanego przez
`baseVaultSHA256` w `runtime/patient-treatment-v1/manifest.json`. Odwracanie
pozostałych warstw i bieżącego artefaktu weryfikuje polecenie kontrolne tego
narzędzia. Opcja `--rebuild` odtwarza warstwę z przypiętej bazy.

```bash
node tools/patient-treatment-vault-delta.mjs
node tools/patient-treatment-vault-delta.mjs --rebuild BAZA.js LECZENIE.js
```

Między obrazem warstwy leczenia a pełną warstwą edycji i usuwania rozpoznań
są warstwy dokumentacji wizyt. Bezpośrednią bazę edycji i usuwania przypina
`runtime/diagnosis-mutation-v1/manifest.json`. Nad nią leży warstwa
uzupełniania synchronizacji. Jej bezpośrednią bazą jest obraz po warstwie
edycji i usuwania, wskazany w `runtime/treatment-sync-hydration-v1/manifest.json`.
Polecenia odtwarzania przyjmują przypięte obrazy wejściowe.

```bash
node tools/diagnosis-mutation-vault-delta.mjs --build DOKUMENTACJA_WIZYT.js MUTACJA_ROZPOZNAN.js
node tools/treatment-sync-hydration-vault-delta.mjs --build MUTACJA_ROZPOZNAN.js vilda_vault.js
node tools/diagnosis-mutation-vault-delta.mjs
node tools/treatment-sync-hydration-vault-delta.mjs
```

Straż edycji i usuwania zdejmuje uzupełnianie przed sprawdzeniem własnego
obrazu. Przy zmianie wcześniejszej warstwy kolejne obrazy i przypięcia w
manifestach oraz stałych `BASE` narzędzi odtwarza się od najniższej
zmienionej warstwy. Aktualny skrót bazy składacza chronionego fragmentu
pozostaje w `runtime/clinical-workspace-v1/manifest.json`.
