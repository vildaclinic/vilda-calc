# Audyt: fałszywe pytanie bramy P14 przy dwóch pomiarach w jednym miesiącu wieku (P-BRAMA-MIESIAC, 2026-12-04)

**Zlecenie właściciela.** Przy zapisie nowej wizyty pojawia się okno „Ktoś inny zmienił ten rekord po wczytaniu
danych”, choć rekordu nikt nie zmieniał. Dzieje się tak, gdy wizyta, z której otwiera się nową, ma w historii drugi,
inny pomiar z tego samego miesiąca wieku. Zadanie badawcze: znaleźć porównanie, opisać warianty naprawy z wpływem na
ochronę przed prawdziwym konfliktem i dać test e2e. Wdrożenie wymaga decyzji właściciela.

**Stan kodu.** `audyt` `ae26e07`, potem `dcdaaf9c` (po scaleniu P-GH-EDYCJA-LUSTRO), `3d09ddf2` i `ca8bddcb` (po racie 3
P-GH-DO-KARTY). Objaw zgłoszono na `9c03dcaa`, a odtworzono na `ae26e07`, `dcdaaf9c`, `3d09ddf2` i `ca8bddcb`.
Numery linii dotyczą `ca8bddcb`.

**Stan po decyzji właściciela (2026-12-05).** Właściciel wybrał W1. Historia wzrastania zostaje na razie bez zmian,
a zmianę sejfu niesie delta publiczna. W1 jest wdrożony w tym samym PR, z tożsamością wzmocnioną o chwilę zmiany
`updatedAtISO` (§6). Rozdziały 1–5 opisują stan badania sprzed decyzji.

**Metoda.** Odczyt kodu i scenariusze w prawdziwym Chromium (Playwright, Gabinet w `index.html`, fikcyjny sejf
i pacjent). W chwili pytania test zrzucał głowę rekordu, `window.lastLoadedData` i `collectUserData()`. Dwa warianty
naprawy sprawdzono **prototypami poza repozytorium**. W fazie badania żaden plik produkcyjny nie był zmieniany.
W1 wdrożono dopiero po decyzji właściciela (§6). Oznaczenia:
**[pomiar]** — potwierdzone uruchomieniem, **[kod]** — tylko lektura kodu.

**Werdykt w skrócie.**

- Porównanie to funkcja `Bb6` w `vilda_vault.js` (linia 935). Tożsamością wiersza historii jest sam miesiąc wieku.
- Główny objaw ma inną przyczynę, niż zakładało zgłoszenie. „Nowy pomiar” przenosi bieżący pomiar wizyty źródłowej
  do historii. Wiersz z tego samego miesiąca **zastępuje** przy tym w samym `window.lastLoadedData`, czyli w bazie
  bramy. Brama bierze więc lokalną zmianę formularza za cudzą. **[pomiar]**
- Drugi objaw (dwa ręczne wiersze w miesiącu) wynika ze zwinięcia mapy „miesiąc → wiersz”. **[pomiar]**
- Wariant właściciela (W1) usuwa oba objawy, także po odświeżeniu strony. Ochrona przed prawdziwą zmianą z innej
  karty zostaje: z nową wersją rekordu i z poprawką w miejscu (nowy `rev`). **[pomiar, prototyp]**
- W1 zmienia `vilda_vault.js` poza blokiem natywnym. Bazy sejfu nie da się dziś przeliczyć samym narzędziem:
  potrzebna jest nowa delta publiczna albo droga przez `vilda-source` (§3.1). Właściciel wybrał deltę publiczną (§6).

Jedno dodatkowe ustalenie dotyczy integralności danych. Zgodnie z `SECURITY.md` przekazano je właścicielowi poza
repozytorium.

---

## 1. Gdzie jest porównanie

| Miejsce | Co robi |
|---|---|
| `vilda_data_import_export.js:1459` (`saveUserData`) | `baselinePayload = window.lastLoadedData`. Zapis nie podaje sejfowi identyfikatora wersji, z której wczytano formularz. Komentarz P14 w linii 1456: „Glowny »Zapisz« nie zna wersji rekordu, na ktorej pracuje lekarz — zna za to TRESC wczytana do formularza”. |
| `vilda_vault.js:974–975` (sekcja `Bpz_sekcja` w `Bpz_zapisWSesji`, wykonywana pod blokadą pacjenta `Ap("pat:"+…)`, linia 984) | `Bc0 = await hr(s)` (głowa rekordu, linia 974). Gdy pacjent istnieje i jest `baselinePayload`: `Bc1 = await Bb6(...)` (linia 975). |
| `vilda_vault.js:931` `Bb7` | Klucz wiersza: `String(ageMonths)`, czyli sam miesiąc wieku. |
| `vilda_vault.js:932` `Bb4` | Treść wiersza: wzrost i masa. |
| `vilda_vault.js:933` `Bb3` | Mapa „miesiąc → wiersz”. Przy dwóch wierszach w miesiącu zostaje **ostatni**. |
| `vilda_vault.js:935` `Bb6` | Dla `advanced` i `growthBasic`, dla każdego wiersza głowy `w`: `z` = wiersz bazy, a `F` = wiersz zapisu z tego miesiąca (z map `Bb3`). Brak `z` i `F` daje „dopisany gdzie indziej”. Gdy `F` jest równe `w` albo go nie ma, wiersz jest pomijany. Gdy `F` jest równe `z`, a `w` jest inne, wynikiem jest „poprawiony gdzie indziej”. Odpowiedź „Przyjmij dane z bazy” przy pozycji „poprawiony” zastępuje **pierwszy** wiersz zapisu z tym miesiącem (bez wierszy GH). |
| `vilda_auth_ui.js:5835` `Gh2` | Okno z trzema przyciskami: „Przyjmij dane z bazy”, „Zapisz to, co w formularzu” i „Anuluj zapis”. |

**Czytelność (AGENTS.md §2).** Bramę opisują czytelne komentarze w kodzie (P14, „Kontrola koncowa audytu
Pacjenci”), ale sam kod jest zminifikowany: zmienne mają jedną literę, a czytelnego źródła nie ma w repozytorium.
Reguły opisane wyżej odczytano z kodu i potwierdzono pomiarem. To nie jest wzór medyczny. Naprawa zmienia warunek
wywołania bramy albo porównanie wierszy, a nie wynik kliniczny.

## 2. Mechanizm

### 2.1. „Nowy pomiar” zmienia bazę bramy (objaw 13 l. 5 mies.) [pomiar]

`custom-fixes.js:139` (`newVisit`) woła `VildaDataImportExport._ensureCurrentMeasurementInHistory(window.lastLoadedData)`
(`aa()` w `vilda_data_import_export.js:2691`). Ta funkcja dopisuje bieżący pomiar wczytanej wizyty do historii.
Wpis z tego samego miesiąca jest „nadpisywany jak dotad” (komentarz w linii 2703). Dzieje się to **na obiekcie
`lastLoadedData`**, który jest bazą bramy.

Scenariusz testu: urodzenie 2013-06-17, A i B 18.11.2026 (161 mies.), C 18.12.2026 (162 mies.). Wartości z chwili
okna przy zapisie C:

| | wiersz historii 161 mies. | bieżący pomiar |
|---|---|---|
| głowa = wizyta B (ta sama `snapshotId` i `rev`, z której otwarto C) | 160,4 / 47,6 | 161,2 / 48,3 |
| baza bramy (`lastLoadedData` po „Nowym pomiarze”) | **161,2 / 48,3** | — |
| zapis C (formularz) | 161,2 / 48,3 | 162 / 49 |

Wiersz głowy (160,4) różni się od zapisu, a zapis jest równy bazie. Brama zgłasza więc „poprawiony gdzie indziej:
wiek 13 lat 5 mies., wzrost 160.4 cm, masa 47.6 kg — w formularzu: … 161.2 cm, masa 48.3 kg” (dla obu sekcji).
Rewizja nie gra roli, bo głowa jest dokładnie źródłem wizyty.

Skutki [pomiar]:

- „Przyjmij dane z bazy” zapisuje C z wierszem `161: 160,4/47,6`, więc pomiar B znika z historii najnowszej wersji.
- „Zapisz to, co w formularzu” zapisuje `161: 161,2/48,3`, więc z historii znika pomiar A. Tak działa reguła `aa()`.
- Żadna odpowiedź nie zachowuje obu wierszy. Pomiar A zostaje w wersji wizyty A jako jej bieżący pomiar.
- Porównanie po pełnej treści (miesiąc, wzrost, masa) **nie usuwa** tego przypadku. Wiersza 160,4 nie ma ani w bazie,
  ani w zapisie, więc zostałby zgłoszony jako „dopisany”, a nie „poprawiony”.

### 2.2. Dwa wiersze w jednym miesiącu (objaw wraca przy każdej wizycie) [pomiar]

Historia ma w jednym miesiącu dwa wiersze, r1 i r2. `Bb3` zwija bazę i zapis do r2. Wiersz głowy r1 nie jest równy
r2, a zapis jest równy bazie, więc wynik to „poprawiony gdzie indziej”. Dzieje się tak przy każdym zapisie, bo
formularz i baza zawsze mają oba wiersze. „Przyjmij” podmienia pierwszy wiersz miesiąca na r1, czyli nic nie zmienia,
i okno wraca.

### 2.3. Istniejący test utrwala fałszywe okno [kod, pomiar]

`tests/e2e/visit-identity.spec.mjs`, „Gabinet zachowuje identyfikator i rewizję…”, woła
`saveVisit(..., { sameAgeHistoryConflict: true })`. Pomocnik `tests/support/visit-identity-fixture.mjs` ma komentarz:
„Jej istniejąca brama wymaga jawnego wyboru poprawionego wiersza”. To jest przypadek z §2.1. Pomiar fikstury
z miesiąca 156 zastępuje pomiar wizyty z tego samego dnia. Naprawa musi zmienić ten test. Sprawdzono: bez oczekiwania
okna jego pozostałe asercje przechodzą na prototypie W1. Test „dwa zapisy są jedną wizytą” w bloku
`withPreviousHomeRelease` serwuje pliki z `b401713f`, więc żadna naprawa go nie dotyczy.

## 3. Warianty naprawy

### 3.1. W1 — pominięcie porównania, gdy głowa jest źródłem wizyty (propozycja właściciela) [prototyp, pomiar]

**Zmiana (3 pliki, ok. 15 linii):**

- `vilda_home_encounter.js`: nowa funkcja `sourceVersion(payload)`. Zwraca `{patientId, snapshotId: baseSnapshotId,
  rev: baseRevision}` tylko dla wizyty `new` przed jej pierwszym zapisem (`!scope.snapshotId`), gdy formularz należy
  do tej wizyty. Gabinet zna te pola od otwarcia (`vilda_home_encounter.js:430` na `ca8bddcb`), a po F5 odtwarza je
  przy wznowieniu.
- `vilda_data_import_export.js` (`saveUserData`): gdy nie ma edycji wizyty, opcja `zrodloWizyty: {snapshotId, rev}`.
- `vilda_vault.js:975`, pod tą samą blokadą pacjenta:

  ```js
  const Bgz_glowaZrodlem = !!(Bc0 && n.zrodloWizyty && typeof n.zrodloWizyty.snapshotId == "string" &&
    n.zrodloWizyty.snapshotId && Bc0.snapshotId === n.zrodloWizyty.snapshotId &&
    (Bc0.rev || 0) === n.zrodloWizyty.rev);
  if (!i && !Bgz_glowaZrodlem && n.baselinePayload && typeof n.baselinePayload == "object") Bc1 = await Bb6(...);
  ```

**Wpływ na ochronę.** Brak osłabienia. Gdy głowa jest dokładnie wersją, z której otwarto formularz (ta sama
`snapshotId` i ten sam `rev`), nikt od tej chwili nie zapisał głowy. Każda pozycja, którą `Bb6` mógłby wtedy zgłosić,
jest więc zmianą lokalną. Porównanie dotyczy wyłącznie głowy, więc warunek nie pomija niczego, co `Bb6` mógłby
zobaczyć. Sprawdzono:

- nowa wersja zapisana w drugiej karcie (inna `snapshotId`): okno jest, „Przyjmij” zapisuje zmianę (test 3);
- poprawka w miejscu z drugiej karty (ta sama `snapshotId`, `rev` + 1): okno jest (test 4).

Bez porównania `rev` test 4 by przepadł.

Wdrożenie dokłada do tożsamości chwilę zmiany `updatedAtISO` (§6.1). Prototyp porównywał tylko `snapshotId` i `rev`.

**Granice.**

1. Działa tylko, gdy głowa jest źródłem. Przy prawdziwym konflikcie okno pokaże obok prawdziwej zmiany także
   fałszywe pozycje z §2.1 i §2.2, a „Przyjmij” nadal może zamienić wiersz miesiąca na starszy. Uzupełnieniem jest
   W2 z utrwaloną kopią albo W3.
2. Tylko droga Gabinetu (także DocPro przez `writer.encounter`). Inne wywołania `saveUserData` bez wizyty Gabinetu
   działają jak dziś.
3. Po naprawie historia najnowszej wersji ma w miesiącu jeden wiersz, nowszy (reguła `aa()`). Starszy pomiar zostaje
   tylko we własnej wersji wizyty A. To samo daje dziś „Zapisz to, co w formularzu”. Zachowanie obu wierszy to osobna
   decyzja (§5).

**Koszt wdrożenia.**

- Zmiana `vilda_vault.js` poza blokiem natywnym zmienia `baseVaultSHA256`. Prototyp pokazał, że
  `node tools/update-clinical-workspace-base.mjs` i `node tools/check_clinical_workspace_boundary.mjs` padają na
  łańcuchu delt publicznych („Backup visit fingerprint: unexpected input image”). Ręcznej podmiany w sejfie te
  narzędzia nie przyjmą. Potrzebna jest nowa delta publiczna na wzór `tools/*-vault-delta.mjs` albo zmiana przez
  `vilda-source`. W PR i podsumowaniu trzeba dodać zdanie z AGENTS.md §2 „Sejf się zmienił…”.
- Pin w `tests/unit/karta-pacjenta-zapis-z-kalkulatora.test.mjs:553`: ciąg wywołania `Bb6`.
- `tests/e2e/visit-identity.spec.mjs`: usunąć `sameAgeHistoryConflict: true` w teście Gabinetu (§2.3).
- `tests/e2e/brama-p14-miesiac-wieku.spec.mjs`: usunąć `test.fail()` w testach 1, 1b i 2.
- `npm run podbij-wersje`, wpis w `docs/clinical/ALGORITHMS.md` i pełna walidacja z AGENTS.md §7.

### 3.2. W2 — nietknięta kopia bazy dla bramy, bez zmiany sejfu [prototyp, pomiar]

`aa()` przed zmianą zapamiętuje kopię `lastLoadedData` (tylko dla tego obiektu). `saveUserData` podaje sejfowi tę
kopię jako `baselinePayload`, dopóki `lastLoadedData` jest tym samym obiektem. Zmiana dotyczy 2 linii
w `vilda_data_import_export.js`.

- Zamyka objaw z §2.1 przy każdym stanie głowy, także przy prawdziwym konflikcie: fałszywa pozycja znika,
  a „Przyjmij” nie cofa nowszego pomiaru. Ochrona zostaje (testy 3 i 4 przechodzą).
- **Nie zamyka** §2.2 (test 2).
- **Nie działa po F5** (test 1b). `lastLoadedData` jest utrwalana jako `loadedComparisonData` (`vilda_persist_runtime.js`)
  i po odświeżeniu wraca już zmieniona. Działanie po F5 wymagałoby utrwalenia kopii, czyli zmiany w zminifikowanym
  `vilda_persist_runtime.js`.
- Nie zmienia sejfu.

### 3.3. W3 — tożsamość wiersza po pełnej treści w obrębie miesiąca [kod, bez prototypu]

Wariant zastępuje mapę `Bb3` dopasowaniem wielozbiorów w `Bb6`. Dla każdego miesiąca M:

1. Wiersze głowy z identycznym wierszem zapisu są pomijane (pary).
2. Pozostałe wiersze głowy z identycznym wierszem bazy są pomijane. To lokalna zmiana lekarza.
3. Pozostałe wiersze zapisu z identycznym wierszem bazy tworzą zbiór U, czyli wiersze, których lekarz nie ruszał.
4. Każdy pozostały wiersz głowy:
   - gdy U nie jest pusty, wynik to „poprawiony” w parze z konkretnym wierszem z U, który „Przyjmij” zastępuje;
   - gdy M nie występuje ani w bazie, ani w zapisie, wynik to „dopisany”;
   - w pozostałych przypadkach wiersz jest pomijany, czyli wygrywa lekarz, jak dziś.

Dla miesięcy z jednym wierszem wynik jest identyczny z dzisiejszym. Wariant zamyka §2.2 przy każdym stanie głowy,
a „Przyjmij” zastępuje właściwy wiersz. **Sam nie zamyka §2.1**: przy bazie zmienionej przez `aa()` wiersz 160,4 nadal
paruje się z 161,2 jako „poprawiony”. Ma ten sam koszt w sejfie co W1.

### 3.4. Porównanie

| | 1: A i B w miesiącu, potem C | 1b: to samo po F5 | 2: dwa ręczne wiersze | 3: nowa wersja z drugiej karty | 4: poprawka w miejscu (`rev`) | zmiana sejfu |
|---|---|---|---|---|---|---|
| `audyt` ae26e07–ca8bddcb | okno (błąd) | okno (błąd) | okno (błąd) | okno ✓ | okno ✓ | — |
| W1 [pomiar] | ✓ | ✓ | ✓ | okno ✓ | okno ✓ | tak |
| W2 [pomiar] | ✓ | okno (błąd) | okno (błąd) | okno ✓ | okno ✓ | nie |
| W3 [kod] | okno (błąd) | okno (błąd) | ✓ | okno ✓ | okno ✓ | tak |

**Rekomendacja.** W1 w zakresie Gabinetu. To jedyny wariant, który zamyka 1, 1b i 2 i nie osłabia ochrony. Fałszywe
pozycje przy prawdziwym konflikcie (granica 1) można usunąć później przez W3 albo W2 z utrwaloną kopią.

## 4. Test e2e

`tests/e2e/brama-p14-miesiac-wieku.spec.mjs` (desktop Chromium, fikcyjny sejf, zegar `2026-11-18T13:00:00Z`). Druga
karta to druga strona tego samego kontekstu przeglądarki: to samo konto i własna sesja sejfu. Zapisuje przez API
sejfu (`savePatient`, `updateSnapshotPayload`). `tests/support/centile-live-fixture.mjs` eksportuje fikcyjne hasło
sejfu (`FICTIONAL_VAULT_PASSWORD`) na potrzeby drugiej karty.

| Test | `audyt` ae26e07–ca8bddcb | prototyp W1 (na ae26e07) |
|---|---|---|
| 1. Dwie wizyty w jednym miesiącu wieku, kolejna nowa wizyta w innym miesiącu, zapis bez okna | `test.fail()`: pada na oknie z treścią ze zgłoszenia | przechodzi |
| 1b. To samo po F5 w trakcie nowej wizyty | `test.fail()`: pada na oknie | przechodzi |
| 2. Dwa wiersze w miesiącu, nowa wizyta bez okna, oba wiersze zostają | `test.fail()`: pada na oknie | przechodzi |
| 3. Nowa wersja z drugiej karty: okno, a „Przyjmij” zapisuje poprawkę masy | przechodzi | przechodzi |
| 4. Poprawka w miejscu z drugiej karty (`rev` + 1): okno, a „Przyjmij” zapisuje wiersz | przechodzi | przechodzi |

Uruchomienia lokalne (preinstalowany Chromium przez `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`) i CI:

- `npx playwright test tests/e2e/brama-p14-miesiac-wieku.spec.mjs --project=desktop-chromium`: na `audyt` ae26e07,
  dcdaaf9c, 3d09ddf2 i ca8bddcb 5 passed (3 jako oczekiwane porażki). W CI (odłamek E2E 2/3) wynik jest ten sam;
- ten sam plik bez `test.fail()`: na `audyt` padają 1, 1b i 2 (każdy na oknie), na prototypie W1 jest 5/5;
- `tests/e2e/visit-identity.spec.mjs` na prototypie W1: 7/8, pada tylko test opisany w §2.3.

## 5. Decyzje właściciela

Pytania postawione w badaniu i odpowiedzi właściciela z 2026-12-05:

1. Wariant naprawy: W1 (rekomendacja) albo W1 z W3 lub W2 dla przypadku konfliktu. **Odpowiedź: W1.**
2. Czy historia wzrastania ma zachowywać oba pomiary z jednego miesiąca wieku. Dziś `aa()` zastępuje starszy.
   To zmiana funkcjonalna, osobna od bramy, i dotyczy siatek. **Odpowiedź: na razie bez zmian.**
3. Zgoda na zmianę istniejącego testu e2e, który utrwalał fałszywe okno (§2.3). **Zmieniono razem z W1 (§6.3).**
4. Droga zmiany sejfu: nowa delta publiczna albo `vilda-source` (§3.1, koszt). **Odpowiedź: delta publiczna.**
5. P-GH-EDYCJA-LUSTRO, który zmienia `vilda_data_import_export.js`, jest już w `audyt` (`dcdaaf9c`). Prototypy W1
   i W2 powstały na `ae26e07`, więc przy wdrożeniu trzeba je nanieść na nowszy plik. **W1 naniesiono na `ca8bddcb`.**

Ustalenie przekazane poza repozytorium właściciel skierował do osobnego wątku.

## 6. Wdrożenie W1 (decyzja właściciela z 2026-12-05)

### 6.1. Reguła

Pierwszy zapis nowej wizyty Gabinetu podaje sejfowi opcję `zrodloWizyty: {snapshotId, rev, updatedAtISO}`. To wersja
rekordu, z której otwarto formularz. Sejf czyta głowę rekordu pod blokadą pacjenta (`vilda_vault.js:974`). Porównanie
P14 (`Bb6`) pomija tylko wtedy, gdy głowa jest dokładnie tą wersją: zgodne są `snapshotId`, `rev` (brak liczy się jako 0)
i `updatedAtISO`. Każda inna głowa idzie do porównania jak dotąd. Brak którejkolwiek części tożsamości także daje
pełne porównanie.

**Dlaczego `updatedAtISO`.** Prototyp porównywał tylko `snapshotId` i `rev`. Scalenie synchronizacji przy remisie
`rev` zostawia jednak w całości późniejszy rekord. Ten sam `snapshotId` i `rev` może wtedy przyjść z innego urządzenia
z inną treścią, ale zawsze z inną chwilą zmiany. Poprawka w miejscu (`updateSnapshotPayload`) zmienia i `rev`, i chwilę
zmiany. Dodatkowe pole niczego nie pomija: w najgorszym razie zwraca dawne pytanie.

Wersję źródła zwraca `VildaHomeEncounter.sourceVersion(payload)`. Warunki:

- wizyta w trybie `new`, bez zapisanego jeszcze `snapshotId`;
- poza trybem wizyty historycznej;
- zapis dotyczy otwartej wizyty tego pacjenta;
- znane są wszystkie trzy pola źródła.

Gabinet zapamiętuje chwilę zmiany źródła przy otwarciu (`loadVisit`) i w intencji otwartej wizyty (`sourceUpdatedAtISO`,
`vilda_ui_intents.js`), więc wersja przeżywa F5. Szkic zapisany przez starsze wydanie nie ma tego pola i dostaje dawne
porównanie.

### 6.2. Zmiana sejfu (delta publiczna)

Zmianę `vilda_vault.js` niesie warstwa `tests/fixtures/brama-zrodlo-wizyty-source-delta.json`. To jedna podmiana bajtów
nad sejfem z `audyt` `ca8bddcb` (`baseSHA256` `97b2143b…`). Warstwa jest ostatnia na liście `revisions`
w `tools/sync-import-source-delta.mjs`, więc kontrole granicy sejfu zdejmują ją przed swoimi sprawdzeniami. Blok
natywny się nie zmienia. `runtime/clinical-workspace-v1/manifest.json` przeliczono przez
`node tools/update-clinical-workspace-base.mjs --write` (`baseVaultSHA256` `c6f28011…`). Szczegóły kotwic:
`docs/ZRODLA_ARTEFAKTOW.md`, „Wersja źródła nowej wizyty Gabinetu dla bramy P14”.

### 6.3. Testy

- `tests/e2e/brama-p14-miesiac-wieku.spec.mjs`: bez `test.fail()`. Testy 1, 1b i 2 sprawdzają brak okna, a 3 i 4
  sprawdzają okno przy prawdziwej zmianie z drugiej karty.
- `tests/e2e/visit-identity.spec.mjs`: test Gabinetu zapisuje kolejną wizytę bez `sameAgeHistoryConflict` i sprawdza,
  że okna nie ma (§2.3).
- `tests/unit/karta-pacjenta-zapis-z-kalkulatora.test.mjs`, opis „P-BRAMA-MIESIAC”, na prawdziwym sejfie:
  - bez wersji źródła jest pytanie;
  - przy głowie równej źródłu nie ma pytania;
  - poprawka w miejscu (`rev` 1) daje pytanie;
  - inne `updatedAtISO`, brak `updatedAtISO`, inny `rev` i inny `snapshotId` dają pytanie.

  Na sejfie sprzed zmiany 2 testy są czerwone.
- `tests/unit/home-encounter-resume.test.mjs`: wersja źródła po wznowieniu. Brak dla szkicu bez chwili zmiany,
  dla poprawki wizyty i dla zapisu tymczasowego.
- `tests/unit/ui-intents.test.mjs`: `sourceUpdatedAtISO` w intencji otwartej wizyty.
- `tests/unit/treatment-sync-hydration-vault-boundary.test.mjs`: warstwa daje opublikowany sejf.

Wyniki uruchomień (lokalnie, Chromium desktop, 2026-12-05):

- `npm test`: 1066 plików, 35 530 testów zielonych (17 pominiętych), PRO 44/44.
- `brama-p14-miesiac-wieku.spec.mjs` i `visit-identity.spec.mjs`: 13 passed.
- Dziesięć plików e2e z zapisem w Gabinecie, wznowieniem wizyty, trybem offline, aktualizacją PWA i oknami zapisu
  z dwiema kartami: 48 passed i 1 failed. Pada `baner-aktualizacji-bramka.spec.mjs:51`, czyli okno pierwszego
  pobrania. Pada też na czystym `audyt` `ca8bddcb` w tym samym środowisku, więc nie wynika z W1.

### 6.4. Co zostaje

1. Przy prawdziwym konflikcie okno nadal może pokazać obok prawdziwej zmiany fałszywe pozycje z §2.1 i §2.2 (granica 1
   z §3.1). Uzupełnieniem byłby W3 albo W2 z utrwaloną kopią. To osobna decyzja.
2. Tylko droga Gabinetu. „Zapisz dane” poza Gabinetem i poprawki zapisanych wizyt działają jak dotąd.
3. Historia wzrastania trzyma jeden pomiar na miesiąc wieku (reguła `aa()`, decyzja „na razie bez zmian”).
