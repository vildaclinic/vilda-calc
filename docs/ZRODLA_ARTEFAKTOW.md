# Źródła zminifikowanych artefaktów

Stan na 2026-09-29 (`audyt` `d79d9d8`). Ustalenia z przeglądu pełnej historii `vilda-calc` (`audyt`, `main` i 73 gałęzie) oraz prywatnych repozytoriów właściciela dostępnych przez GitHub (P-ZRODLA, polecenie właściciela 2026-09-29).

## Wejście kodem z oczekiwaniem w sejfie (31.12.2026)

Najbardziej zewnętrzna warstwa łańcucha to `tools/recovery-wait-vault-delta.mjs` (P-ODZYSKIWANIE-Z-OCZEKIWANIEM).
Działa po odzyskaniu pomiarów z wcześniejszej wizyty (baza `7f681962…`); nakłada ją i zdejmuje
`tools/session-restore-vault-delta.mjs`. Czytelnym źródłem funkcji jest `tools/recovery-wait-vault.fragment.txt`.
Zmienia tylko żądania `recovery` i `recover` oraz `importSyncCode`; dodaje `requestRecovery` i `recoveryWaits`.
Po zmianie fragmentu trzeba policzyć `integrated` i uruchomić `node tools/update-clinical-workspace-base.mjs --write`.
Blok natywny bez zmian. Opis działania: `docs/ARCHITECTURE.md`. Testy: `tests/unit/oczekiwanie-kodu-vault-boundary.test.mjs`
i `tests/e2e/odzyskiwanie-z-oczekiwaniem.spec.mjs`.
Ta sama warstwa (P-OSTRZEZENIE-KODU) dodaje `SyncEpochFullDevice`: urządzenie z ograniczonymi prawami dostaje odmowę przed
przygotowaniem nowego kodu i przed użyciem klucza epoki. W `vilda_auth_ui.js` hak `podlacz` przekazuje dodatkowo `znak: Wo`.
Zmiany w `vilda_sync_integration.js`, `inline_ustawienia_04.js` i `vilda_epoch_sync.js` opisuje `tests/fixtures/recovery-notice-source-delta.json`
(ostatni wpis w `tools/sync-import-source-delta.mjs`).

Ta sama warstwa (P-PONOWNE-POLACZENIE) dodaje `QrContinuityRelink` i `QrRelinkNeeded`: nowe uprawnienia dla profilu, który jest otwarty.

## P-BISFO-DAWKA-ROCZNA i P-ZOLEDRONIAN-PIERWSZY-ROK w DocPro (30.12.2026)

**`bisphos_therapy_monitor.js` (wersja 10).** Zmiana wprost w pliku; czytelnym źródłem jest sam plik, bez kroku budowania.
Funkcje są zapisane czytelnie i z komentarzami: `rocznaDawka` (limity leku i wskazania, na początku
pliku) oraz blok `P-BISFO-DAWKA-ROCZNA`: `numerDnia`, `sumaRoczna` (okno 365 dni, podania niepełne,
drugi lek) i `ocenaRoczna` (tekst, ostrzeżenie, uwagi). Tabela wywołuje tylko `ocenaRoczna`. Pozostała, zminifikowana część
pliku daje im `Lb` (pole niepuste i liczbowe), `b` (poprawna data), `A` (data DD.MM.RRRR), `w` (liczba z przecinkiem)
i `k` (nazwy leków). Dalsze zmiany dawek rocznych wprowadzaj w tych funkcjach.

**`bisphos_therapy.js` (wersja 9).** Bez nowego algorytmu: zmienione wartości i teksty w istniejących gałęziach. Zmienna `i` to dawka
w mg/kg, `o` odstęp w miesiącach, `a` etap leczenia, `e` wiek, `m` lek, `n` wskazanie. Miejsca zmian:

- OI i osteoporoza: `a==="first"?(i=…,o=…)` w gałęziach wieku (`e<2`, `e<5`, od 5 lat); osteoporoza bez wieku prosi o wiek;
- CRMO: etap `a==="second"?(i=.025,o=3)`; opcję „Druga dawka” (`value="second"` w `docpro.html`) włącza `$()`;
- opis wyniku: `f.push(…)` z uwagą dla wieku 2–3 lata i ze „Zwykłą pełną dawką roczną” oraz lista źródeł.

Wartości wzorcowe są w tabeli reguły P-ZOLEDRONIAN-PIERWSZY-ROK w `docs/clinical/ALGORITHMS.md`; nie odtwarzaj ich z kodu.
Testy: `tests/unit/bisfosfoniany-dawka-roczna.test.mjs`, `tests/unit/bisfosfoniany-zoledronian-schemat.test.mjs`,
`tests/e2e/bisfosfoniany-dawka-roczna.spec.mjs`.

## Odzyskanie pomiarów z wcześniejszej wizyty w sejfie (23.12.2026)

Warstwa `tools/growth-recovery-vault-delta.mjs` leży tuż pod wejściem kodem z oczekiwaniem. Działa po P-GH-PUNKT-DWA-URZADZENIA
(baza `e3c2cbf8…`); nakłada ją i zdejmuje `tools/session-restore-vault-delta.mjs`. Dodaje odczyt `getMissingGrowthHistory`, zapis
`recoverGrowthHistory` i jedno wywołanie w `GrowthCorrection`, które dopisuje decyzję do dziennika. Czytelnym źródłem
funkcji jest `tools/growth-recovery-vault.fragment.txt`. Warstwa odtwarza poprzedni obraz bajt w bajt. Po zmianie
fragmentu trzeba policzyć `integrated`, a po dodaniu warstwy pod spodem także `base`; polecenia zapisu i kontroli są te
same co przy P-WIEK-KOSTNY-ODCZYT niżej. Blok natywny bez zmian. Reguła: P-PRO-HISTORY „Odzyskanie pomiarów
z wcześniejszej wizyty” w `docs/clinical/ALGORITHMS.md`. Test: `tests/unit/odzyskanie-pomiarow-sejf.test.mjs`.

## P-GH-PUNKT-DWA-URZADZENIA w sejfie (29.12.2026)

Warstwa `tools/gh-punkt-dwa-urzadzenia-vault-delta.mjs` leży tuż pod odzyskaniem pomiarów z wcześniejszej
wizyty. Działa po P-SLAD-USUNIECIA (baza `510b2d0d…`); nakłada ją i zdejmuje
`tools/session-restore-vault-delta.mjs`. Czytelnym źródłem jej funkcji (`TreatmentPoint*`)
jest `tools/gh-punkt-dwa-urzadzenia-vault.fragment.txt`. Podstawienia w narzędziu zmieniają
tylko bramę zapisu (`Bb6`) i jedno miejsce zapisu wizyty. Ta sama warstwa ma P-PUNKTY-LECZENIA-DWA-URZADZENIA
(`TreatmentEntry*`): punkty leczenia otyłości i bisfosfonianem. Testy: `tests/unit/gh-punkt-dwa-urzadzenia*.test.mjs`,
`tests/unit/punkty-leczenia-dwa-urzadzenia.test.mjs`.

## P-SLAD-USUNIECIA w sejfie (29.12.2026)

Warstwa `tools/slad-usuniecia-vault-delta.mjs` leży tuż pod P-GH-PUNKT-DWA-URZADZENIA.
Działa po P-BRAMA-DWA-OKNA (baza `1351697a…`); nakłada ją i zdejmuje
`tools/session-restore-vault-delta.mjs`. Czytelnym źródłem jej funkcji
(`MeasurementTrace*`, `MeasurementKeepTraces`, `MeasurementDeletedRows` i pomocnicze)
jest `tools/slad-usuniecia-vault.fragment.txt`. Podstawienia w narzędziu zmieniają
bramę zapisu (`Bb6`), zapis wizyty i jej poprawki, usuwanie pomiaru, `BpaKopie`
i `MeasurementStudyAccept`. Po zmianie policz na nowo `integrated`, a potem uruchom
`node tools/update-clinical-workspace-base.mjs --write` i te same polecenia co przy
P-WIEK-KOSTNY-ODCZYT niżej. Blok natywny bez zmian.
Testy: `tests/unit/slad-usuniecia-*.test.mjs`. Reguła: P-SLAD-USUNIECIA
w `docs/clinical/ALGORITHMS.md`.

## P-BRAMA-DWA-OKNA w sejfie (24.12.2026)

Warstwa `tools/measurement-two-windows-vault-delta.mjs` leży tuż pod P-SLAD-USUNIECIA.
Działa po P-GH-KOREKTA-WIZYTY. Jej baza ma SHA-256
`6fad99c20b45844bd5e363eaaaedccce534df1f6869a0be9f574f91ce7ab47d8`.
Nakłada ją i zdejmuje `tools/session-restore-vault-delta.mjs`.
Nowe funkcje działają tylko w PRO (decyzja właściciela 2026-12-28). `Bb6` liczy warunek `pro` raz
i używa go w trzech miejscach. Najważniejsze to wczesne `if(pro)`: PRO woła `MeasurementQuestion`,
a Free idzie dawnym, niezmienionym kodem pod nim. Osobnego kodu dla Free nie ma. Pilnuje tego `tests/unit/brama-free-jak-audyt.test.mjs`.
Czytelnym źródłem jest `tools/measurement-two-windows-vault.fragment.txt`: `MeasurementVersions`
wskazuje trzy wersje pomiaru (rekord, wczytana, formularz), a `MeasurementCertain` mówi, czy to na
pewno jeden pomiar. `MeasurementUnanswered` pilnuje wartości lekarza, gdy okno nie dało odpowiedzi: bez wspólnego
identyfikatora zostawia oba pomiary. `MeasurementStudyBoth` rozpoznaje wiek kostny poprawiony inaczej w obu oknach (30.12.2026).
`MeasurementTyped` rozpoznaje po identyfikatorze nowy wpis z tego samego miesiąca, a trzy podstawienia nadają poprawianemu
dawnemu pomiarowi `m-earlier-…` (P-POMIAR-NOWY-W-MIESIACU, 31.12.2026).
Fragment używa funkcji warstwy P-BRAMA-WIEK-DZIEN i żadnej nie zmienia. Podstawienia w `Bb6`
i `MeasurementStudyAccept` (badanie idzie za wierszem, który okno nazwało) są zapisane wprost
w narzędziu. Warstwa odtwarza poprzedni obraz bajt w bajt. Polecenia zapisu i kontroli są te same
co niżej. Blok natywny bez zmian. Tekst okna jest w `conflictDetails()` w `vilda_auth_ui.js`.
Reguła: P-BRAMA-DWA-OKNA w `docs/clinical/ALGORITHMS.md`. Testy:
`tests/unit/brama-dwa-okna.test.mjs`, `tests/unit/brama-usuniety-jak-audyt.test.mjs`
i `tests/e2e/brama-p14-dwa-okna.spec.mjs`.

## P-GH-KOREKTA-WIZYTY w sejfie (28.12.2026)

Warstwa `tools/gh-korekta-wizyty-vault-delta.mjs` działa po P-WIEK-KOSTNY-ODCZYT
(baza `21260adf…`), a nad nią leżą P-BRAMA-DWA-OKNA, P-SLAD-USUNIECIA i odzyskanie pomiarów; nakłada ją i zdejmuje
`tools/session-restore-vault-delta.mjs`. Czytelnym źródłem jej funkcji
(`MeasurementVisitRows`, `MeasurementVisitPointList`, `MeasurementVisitYears`,
`MeasurementVisitFacts`, `MeasurementVisitShown`,
`MeasurementVisitCorrected`, `MeasurementVisitStudied`) jest `tools/gh-korekta-wizyty-vault.fragment.txt`. Podstawienia
w narzędziu zmieniają bramę zapisu (`Bb6`) i `MeasurementStudyAccept`. Po zmianie policz
na nowo `integrated` i uruchom te same polecenia co przy P-WIEK-KOSTNY-ODCZYT niżej.
Blok natywny bez zmian. Testy: `tests/unit/gh-korekta-wizyty-vault-boundary.test.mjs`
i `tests/unit/gh-korekta-dwa-urzadzenia.test.mjs`. Reguła: P-GH-KOREKTA-WIZYTY
w `docs/clinical/ALGORITHMS.md`.

## P-WIEK-KOSTNY-ODCZYT w sejfie (23.12.2026)

Warstwa `tools/wiek-kostny-odczyt-vault-delta.mjs` leży tuż pod P-GH-KOREKTA-WIZYTY.
Działa po P-ODCZYT-PLAN (baza `cc2f56e8…`); nakłada ją i zdejmuje
`tools/session-restore-vault-delta.mjs`. Czytelnym źródłem jej funkcji (`MeasurementStudies`,
`MeasurementStudyNotes`, `MeasurementStudyFollow`, `MeasurementStudyAccept` i pomocnicze)
jest `tools/wiek-kostny-odczyt-vault.fragment.txt`. Pozostałe podstawienia są zapisane
wprost w narzędziu. Zmieniają one:
- wiersze osi czasu Historii (`MeasurementTimeline` i `listPatientTimelineEvents`)
  i kropkę wykresu;
- obserwację „Spowolnienie wzrastania” (`Vr`);
- „Edytuj” i „Usuń pomiar” (`MeasurementEdit`, `MeasurementRemove`);
- przyjęcie danych z bazy w bramie zapisu P14, także wyniku usuniętego z wizyty,
  z której otwarto formularz (`BbaWizyta`);
- „Scal pacjentów” w PRO (`MeasurementStudyMerge`), po połączeniu wierszy przez P-LACZENIE-POMIAROW.

Sejf nie ma własnej reguły wieku kostnego. Woła `badaniaZapisu`
z `vilda_tempo_wzrastania.js`, wykonywanego bezpośrednio. Ten sam moduł prowadzi pole
`undated` w `boneAgeContext` (`zachowajBezDaty`, `zapamietajKopie`, `poprawionyPomiar`,
`potwierdzBadanie`, `zeWszystkimi`); sejf tylko je zapisuje i łączy.

Po zmianie fragmentu albo podstawienia policz na nowo `integrated` w narzędziu, a potem uruchom:

```sh
node tools/pro-measurement-history-vault-delta.mjs --write
node tools/update-clinical-workspace-base.mjs --write
```

Kontrola bez zapisu:

```sh
node tools/pro-measurement-history-vault-delta.mjs
node tools/update-clinical-workspace-base.mjs
node tools/check_clinical_workspace_boundary.mjs
```

Warstwa odtwarza poprzedni obraz bajt w bajt. Blok natywny bez zmian. Testy:
`tests/unit/wiek-kostny-odczyt-sejf.test.mjs`
i `tests/unit/wiek-kostny-odczyt-przyjete.test.mjs`. Reguła: P-WIEK-KOSTNY-ODCZYT
w `docs/clinical/ALGORITHMS.md`.

## P-ODCZYT-PLAN w sejfie (24.12.2026)

Warstwa `tools/odczyt-plan-vault-delta.mjs` leży tuż pod P-WIEK-KOSTNY-ODCZYT.
Działa po P-LACZENIE-POMIAROW (baza `e22659f8…`); nakłada ją i zdejmuje
`tools/session-restore-vault-delta.mjs`. W odczycie karty (`ct`) przenosi rzut wersji
na plan konta (`GrowthClinical`) za ostatnie oczekiwanie. Karta czytana razem z profilem
(`ProfileReadCard` i `ProfilePublicPatient`) robi ten rzut dopiero po odczycie profilu. Odczyty na potrzeby zapisu
(`Bpz_czytaj`, `Bzw_przypnij`) same sprawdzają, czy plan się nie zmienił.
Podstawienia są zapisane wprost w narzędziu. Warstwa odtwarza poprzedni obraz bajt
w bajt. Polecenia zapisu i kontroli są te same co niżej. Blok natywny bez zmian.
Reguła: P-ODCZYT-PLAN w `docs/clinical/ALGORITHMS.md`. Test:
`tests/unit/odczyt-plan-sejf.test.mjs`.

## P-LACZENIE-POMIAROW w sejfie (24.12.2026)

Warstwa `tools/laczenie-pomiarow-vault-delta.mjs` działa po P-BRAMA-WIEK-DZIEN,
a nad nią leżą P-ODCZYT-PLAN, P-WIEK-KOSTNY-ODCZYT, P-GH-KOREKTA-WIZYTY,
P-BRAMA-DWA-OKNA i P-SLAD-USUNIECIA. Jej baza ma SHA-256
`1d59720cccaa23b32260100bd3d5f601a4411b339f3dc7a3876ea5128486a1c6`.
Nakłada ją i zdejmuje `tools/session-restore-vault-delta.mjs`.
Czytelnym źródłem reguły (`GrowthMissingRows` i `GrowthSameRow`) jest
`tools/laczenie-pomiarow-vault.fragment.txt`. Zastępuje ona w PRO funkcję `GrowthMergeKey`
w dwóch miejscach: przy łączeniu kart pacjenta (`Bsc2`) i w ochronie wcześniejszych pomiarów
przy zapisie (`BAK_legacyNo`). `GrowthRelinked` przenosi wskazania na pomiar, który został
(`Bsc1` i zapis w `Bpz_zapisWSesji`), a `GrowthRejoin` stosuje regułę przy ponowieniu zapisu po scaleniu (`Bb6`, przed
`Bdo_dopisz`, która w PRO nie odrzuca już dawnych wierszy po miesiącu, wzroście i masie).
`GrowthRejoinRow` godzi wtedy pomiar o tym samym identyfikatorze. Klucze Free są bez zmian. Podstawienia w tych funkcjach są zapisane wprost
w narzędziu. Warstwa odtwarza poprzedni obraz bajt w bajt.
Polecenia zapisu i kontroli są te same co wyżej. Blok natywny bez zmian.
Reguła: P-LACZENIE-POMIAROW w `docs/clinical/ALGORITHMS.md`. Testy:
`tests/unit/laczenie-pomiarow.test.mjs`
i `tests/e2e/scalanie-duplikatow.spec.mjs`.

## P-BRAMA-WIEK-DZIEN w sejfie (23.12.2026)

Warstwa `tools/measurement-age-day-vault-delta.mjs` działa po P-ZGODNA-KOPIA,
a nad nią leżą P-LACZENIE-POMIAROW,
P-ODCZYT-PLAN, P-WIEK-KOSTNY-ODCZYT, P-GH-KOREKTA-WIZYTY,
P-BRAMA-DWA-OKNA i P-SLAD-USUNIECIA. Jej baza ma SHA-256
`1477a8f3d50b6040fbd6299dc8cddcaef5750c5f260a4a1b9507667077783cc4`.
Nakłada ją i zdejmuje `tools/session-restore-vault-delta.mjs`.
Czytelnym źródłem wszystkich funkcji `Measurement…`, których używa brama zapisu P14
(`Bb6`), jest `tools/measurement-age-day-vault.fragment.txt`. O tym, czy dwa wiersze to na
pewno jeden pomiar, rozstrzygają `MeasurementContinues` i `MeasurementSame`.
Podstawienia w `Bb6` i trzy w `BpaKopie` (dawny wiersz szukany po wersji z formularza,
kopia przejmuje identyfikator pomiaru z rekordu) są zapisane wprost w narzędziu.
Warstwa odtwarza poprzedni obraz bajt w bajt. Polecenia zapisu i kontroli są te same co
niżej. Blok natywny bez zmian. Teksty okna są w czytelnym bloku `vilda_auth_ui.js` przed
`Gh4()`. Reguła: P-BRAMA-WIEK-DZIEN w `docs/clinical/ALGORITHMS.md`. Testy:
`tests/unit/brama-wiek-dzien.test.mjs` i `tests/e2e/brama-p14-wiek-dzien.spec.mjs`.

## P-ZGODNA-KOPIA w sejfie (24.12.2026)

Warstwa `tools/zgodna-kopia-vault-delta.mjs` działa po P-PARA-POMIARU (baza
`8f3666a0…`), a nad nią leżą P-BRAMA-WIEK-DZIEN, P-LACZENIE-POMIAROW,
P-ODCZYT-PLAN, P-WIEK-KOSTNY-ODCZYT, P-GH-KOREKTA-WIZYTY,
P-BRAMA-DWA-OKNA i P-SLAD-USUNIECIA. Nakłada ją i zdejmuje
`tools/session-restore-vault-delta.mjs`. Zmienia tylko przegląd „Sprawdź pomiary”
i identyfikatory rozpoznanych wierszy (`VildaGrowthHistory`: `review` i `clinical`)
oraz ich rozpoznanie w bramie zapisu (`BbaDawny`).
Podstawienia są zapisane wprost w narzędziu.
Warstwa odtwarza poprzedni obraz bajt w bajt. Polecenia zapisu i kontroli są te
same co niżej. Blok natywny bez zmian. Testy: `tests/unit/zgodna-kopia-pomiaru.test.mjs`
i `tests/unit/zgodna-kopia-dwie-karty.test.mjs`.

## P-PARA-POMIARU w sejfie (23.12.2026)

Warstwa `tools/para-pomiaru-vault-delta.mjs` działa po P-WIEK-KOSTNY-ZAPIS
(baza `c52cbcc9…`), a nad nią leżą P-ZGODNA-KOPIA, P-BRAMA-WIEK-DZIEN,
P-LACZENIE-POMIAROW,
P-ODCZYT-PLAN, P-WIEK-KOSTNY-ODCZYT, P-GH-KOREKTA-WIZYTY,
P-BRAMA-DWA-OKNA i P-SLAD-USUNIECIA.
Wszystkie nakłada i zdejmuje
`tools/session-restore-vault-delta.mjs`. W bramie zapisu P14 (`Bb6`) dodaje jedno wywołanie funkcji `BpaKopie`
i przekazuje jej decyzję formularzowi w polu `kopia` przyjętego pomiaru. O kopii rozstrzyga `MeasurementIntakeCopy`
z warstwy „Kopia pomiaru w spożyciu przy korekcie w Karcie”.
Czytelnym źródłem `BpaKopie` jest `tools/para-pomiaru-vault.fragment.txt`. Warstwa
odtwarza poprzedni obraz bajt w bajt. Polecenia zapisu i kontroli są te same co
niżej. Blok natywny bez zmian. Test: `tests/unit/para-pomiaru-sejf.test.mjs`.

## P-WIEK-KOSTNY-ZAPIS w sejfie (22.12.2026)

Warstwa `tools/wiek-kostny-zapis-vault-delta.mjs` działa po „Kopii pomiaru w spożyciu
przy korekcie w Karcie” (baza `61c5fb1c…`), a nad nią leżą P-PARA-POMIARU, P-ZGODNA-KOPIA,
P-BRAMA-WIEK-DZIEN, P-LACZENIE-POMIAROW,
P-ODCZYT-PLAN, P-WIEK-KOSTNY-ODCZYT, P-GH-KOREKTA-WIZYTY,
P-BRAMA-DWA-OKNA i P-SLAD-USUNIECIA. Wszystkie nakłada i zdejmuje
`tools/session-restore-vault-delta.mjs`. Zmienia bramę zapisu P14
(`Bb6`), przegląd „Sprawdź pomiary” (`VildaGrowthHistory.review` i `resolve`)
i dodaje funkcje `BbaLata`, `BbaZ`, `BbaJeden`, `BbaDawny` i `BbaWizyta`,
których czytelnym źródłem jest `tools/wiek-kostny-zapis-vault.fragment.txt`.
Pozostałe podstawienia są zapisane wprost w narzędziu. Warstwa odtwarza
poprzedni obraz bajt w bajt. Polecenia zapisu i kontroli są te same co niżej.
Blok natywny bez zmian. Testy: `tests/unit/wiek-kostny-zapis-*.test.mjs`.

## P-TEMPO-GH-KOPIA w sejfie (21–22.12.2026)

Czytelnym źródłem aktualnej funkcji `VildaGrowthHistory.tempoMeasurements`
w `vilda_vault.js` jest `tools/tempo-gh-kopia-vault.fragment.txt`. Narzędzie
`tools/tempo-gh-kopia-vault-delta.mjs` nakłada warstwę, nad którą leżą kolejno
„Kopia pomiaru w spożyciu przy korekcie w Karcie”, P-WIEK-KOSTNY-ZAPIS,
P-PARA-POMIARU, P-ZGODNA-KOPIA, P-BRAMA-WIEK-DZIEN, P-LACZENIE-POMIAROW,
P-ODCZYT-PLAN, P-WIEK-KOSTNY-ODCZYT, P-GH-KOREKTA-WIZYTY,
P-BRAMA-DWA-OKNA i P-SLAD-USUNIECIA. Warstwa
działa po warstwie przywracania sesji (baza `aef299c5…`), zastępuje
fragment z `tools/tempo-vault-history.fragment.txt`, wiersze osi czasu
Historii (`MeasurementTimeline`, `MeasurementTimelineVelocity`
i `clinicalMeasurements`) i dwa miejsca wpisów o leczeniu
w `listPatientTimelineEvents`, które stawiają dawkę przy wierszu swojego punktu
(`_ghPointAgeMonths`). Podstawienia poza funkcją są zapisane wprost w narzędziu.
Warstwa odtwarza poprzedni obraz bajt w bajt. Starszego fragmentu nie edytuj: to zamrożony
obraz historyczny, od którego zależą przesunięcia bajtów warstwy sesji.
Plik sejfu odtwarzaj poleceniem
`node tools/pro-measurement-history-vault-delta.mjs --write`, a potem
`node tools/update-clinical-workspace-base.mjs --write`. Kontrola bez zapisu:

```sh
node tools/pro-measurement-history-vault-delta.mjs
node tools/update-clinical-workspace-base.mjs
node tools/check_clinical_workspace_boundary.mjs
```

Blok natywny bez zmian. Test: `tests/unit/tempo-gh-kopia-sejf.test.mjs`.

## Kopia pomiaru w spożyciu przy korekcie w Karcie, w sejfie (22.12.2026)

Czytelnym źródłem funkcji `MeasurementIntakeCopy` w `vilda_vault.js` jest
`tools/intake-copy-correction-vault.fragment.txt`. Narzędzie
`tools/intake-copy-correction-vault-delta.mjs` nakłada się na wynik warstwy P-TEMPO-GH-KOPIA (baza `9130a999…`, wynik
`61c5fb1c…`), a nad nią leżą P-WIEK-KOSTNY-ZAPIS,
P-PARA-POMIARU, P-ZGODNA-KOPIA, P-BRAMA-WIEK-DZIEN, P-LACZENIE-POMIAROW,
P-ODCZYT-PLAN, P-WIEK-KOSTNY-ODCZYT, P-GH-KOREKTA-WIZYTY,
P-BRAMA-DWA-OKNA i P-SLAD-USUNIECIA. Zmienia też wskazanie kopii
w osi czasu (`intakeCopy`) oraz `MeasurementMutation`, `MeasurementEdit`
i `MeasurementRemove`. Reguła: „K13 w Karcie pacjenta” w `docs/clinical/ALGORITHMS.md`.

Po zmianie fragmentu trzeba policzyć `integrated`, a potem uruchomić
`node tools/update-clinical-workspace-base.mjs --write`
i `node tools/check_clinical_workspace_boundary.mjs`. Testy:
`tests/unit/karta-kopia-spozycia.test.mjs` i `tests/e2e/karta-kopia-spozycia.spec.mjs`.

## P-TEMPO-DATY i przełącznik porównania w PRO (18.12.2026)

Baza to `audyt` na `656a99374a90d3501875de582ee39529f507686c`.
Źródłem obliczeń jest bezpośrednio wykonywany `vilda_tempo_wzrastania.js`.
Dobór źródeł i interfejs korzystają z `vilda_home_visit_comparison_model.js`,
`vilda_home_comparison_clinical.js`, `vilda_home_visit_comparison.js` i arkusza
o tej samej nazwie. Źródła wierszy historii i osi czasu sejfu są w
`tools/tempo-vault-history.fragment.txt` i `tools/tempo-vault-timeline.fragment.txt`.
Od P-TEMPO-GH-KOPIA aktualną funkcję `tempoMeasurements` zawiera
`tools/tempo-gh-kopia-vault.fragment.txt`, a pierwszy z tych plików
jest zamrożonym obrazem historycznym.
`tools/tempo-vault-delta.mjs` stosuje odwracalne podstawienia na poprzedniej
bazie i sprawdza jej SHA-256. Odtworzenie całego łańcucha przebiega przez
`node tools/pro-measurement-history-vault-delta.mjs --write`. Sprawdzenie bez
zapisu wykonaj bez argumentu `--write`.

W plikach z fragmentami skompresowanymi zmieniają się miejsca przekazania
punktów do obliczeń i opisu wyniku. Obliczenia zaawansowane i Free
przekazują do silnika odrębne dane. Prezentacja korzysta z modelu w
`vilda_summary_cards.js` (m.in. `qHvSdsInput` i `vildaPorownanieZPoprzednim`),
`vilda_patient_summary_copy.js`, `vilda_patient_report.js`, `vilda_epicrisis_ui.js`
i `vilda_epicrisis.js`. Dokładną różnicę wraz z wersjami odtwórz na czystej
kopii powyższej bazy poleceniami poniżej, ustawiając `wydanie` na SHA
scalenia P-TEMPO-DATY. Nie uruchamiaj starszych podstawień ponownie na nowych plikach.

```sh
git diff --binary 656a99374a90d3501875de582ee39529f507686c "$wydanie" -- . | git apply --index
node tools/pro-measurement-history-vault-delta.mjs
node tools/check_clinical_workspace_boundary.mjs
node tools/build-visit-ui-precache.mjs
node tools/clinical-audit-auth-delta.mjs
```

Po następnych zmianach kodu odtwórz numery i obie warstwy zależne od
wersji zgodnie z § 6 AGENTS.md. Wycofanie wydania wymaga nowej wersji
zasobów i pamięci podręcznej. Nie cofaj zawartości kartoteki.

## Pomiary wzrastania w PRO i Free (17.12.2026)

Baza zmian to `audyt` w wersji `6804f26edec18a84560f7e923c4e5d96747df40f`.
Nowe funkcje interfejsu są w plikach wykonywanych przez aplikację.
Przy odtwarzaniu zmian w skompresowanych fragmentach użyj
`node tools/apply-growth-consumers.mjs --write` i
`node tools/apply-growth-persistence.mjs --write`. Bez opcji zapisu oba
programy sprawdzają wynik. `node tools/growth-runtime-delta.mjs` porównuje
starsze fragmenty kodu obliczeń z bazą. Funkcja `applyProGrowthAuth`
z `tools/apply-pro-growth-auth.mjs` działa na bazowej wersji AuthUI przed
podniesieniem numerów zasobów. Pełną różnicę po nadaniu wersji utrwala
`node tools/clinical-audit-auth-delta.mjs --write`.

Źródła zmian w sejfie to `tools/pro-measurement-history-vault.fragment.txt`,
`tools/pro-growth-history.fragment.txt` i `tools/pro-growth-vault.fragment.txt`.
`node tools/pro-measurement-history-vault-delta.mjs --write` składa na bazie
obie warstwy w kolejności stosowanej przez łańcuch odtwarzania sejfu.
Uruchomienie bez opcji zapisu weryfikuje odwracalność. Po zmianie sejfu
zaktualizuj oba skróty w manifeście przestrzeni klinicznej, a po nadaniu
wersji zasobów odbuduj też pakiet interfejsu wizyty.

**Cukrzyca i identyfikator wizyty (21.12.2026).** Baza: `audyt`
`7c5d62d7f860981d52007dba6c02f7f0bed5c2ed`. Czytelny fragment
`vilda_persistence_adapter.js` za `ke()` dostał `readMainSessionVisit()`,
który zwraca tylko `{patientId, visitId}` otwartej wizyty. Funkcja jest
w obiekcie API tuż za `writeMainSession:Fe`, więc wzorce
`tools/apply-growth-persistence.mjs` dla adaptera pozostają bez zmian.
Blok na początku `cukrzyca.js` bierze stąd właściciela obliczeń. Masa
w komunikacie hipoglikemii nadal pochodzi z `readMainSession()`. Komunikat
odświeża się też po `vilda:growth-mode-changed`. Próby: nowe przypadki
w `tests/unit/cukrzyca-kontekst.test.mjs`.

**Steroidy i HOMA-IR podczas odnowienia planu (22.12.2026).** Baza: `audyt`
`0460ccc9d17c072ac1db68ce88c7030e1398d150`. Łatka dotyczy czytelnego bloku
obu kalkulatorów w `custom-fixes.js`, przed `window.__vildaHomaRehydrate`.
`readContext()` bierze właściciela z `readMainSessionVisit()`, gdy adapter
czeka na potwierdzenie planu konta, i nie zwraca wtedy pomiarów. Gość nie
ma planu, więc jego dane kalkulator odczytuje jak dotąd. `refresh()` osobno
sprawdza właściciela i pomiary. Nasłuch pól zapamiętuje w `touched` wpisy
sprzed potwierdzenia, a lista zdarzeń obejmuje `vilda:growth-mode-changed`.
W `steroidy.html` te wpisy uwzględnia `restoreSteroidSession()`,
a `resetSteroids()` usuwa szkic tego samego właściciela także wtedy, gdy
szkic czeka jeszcze na dane wizyty.
Artefaktu nie przebudowano. Próby:
`tests/unit/kalkulatory-odnowienie-planu.test.mjs`
i `tests/e2e/kalkulatory-odnowienie-pro.spec.mjs`.

**Zmiana planu w otwartej karcie (22.12.2026).** Baza: `audyt`
`950340d6` z PR #1379 (`7c8699b2`). Zmiany są czytelnymi fragmentami
wpisanymi ręcznie. Nie odtwarza ich `tools/apply-growth-persistence.mjs`.

- `releaseClearedGrowthEditor()` w `vilda_persistence_adapter.js`: po „Wyczyść”
  zdejmuje blokadę tylko wtedy, gdy w pamięci karty przeglądarki nie ma już
  szkicu. Okno powłoki wywołuje ją po „Wyczyść” w otwartym panelu.
- `growthConflictContent()` w `vilda_data_import_export.js`: podaje, czy są dane
  do odrzucenia (`draft`), czy ich nie ma (`empty`). Gdy nie da się tego ocenić,
  podaje `draft`. W powłoce pyta też pozostałe panele przez `pageHoldsEntries()`,
  bo „Wyczyść” obejmuje je wszystkie, a w blokadzie ich pola nie trafiają do
  wspólnego szkicu. Bieżące pola strony ocenia ta sama reguła co szkic
  (`payloadMayHoldData()`), więc liczy się też samo ciśnienie albo obwód.
  Wartości domyślne pustego Klirensu i karty bisfosfonianów się nie liczą.
  `discardGrowthConflict()` działa tylko przy ustalonym planie.
  Czyści stronę jej własnym „Wyczyść” i odnawia wybór pacjenta, który czekał na
  odpowiedź. Nieaktualny wybór niczego nie usuwa.
- `restoreSharedStateImmediately()` w `vilda_persist_runtime.js`: panel otwarty po
  zmianie planu nie usuwa szkicu z innego planu. Usuwa tylko szkic bez danych pacjenta.
- `getCurrentDecision()` w `vilda_save_status_indicator.js`: w konflikcie nadal
  `ready:false`, z dodatkowym polem `planConflict`.
- `VildaGuardDiscardPlanDraft()` w `vilda_unsaved_guard.js`: teksty i przebieg okna.
- `saveReadinessMessage()` w `vilda_data_import_export.js`: powód, dla którego nie
  można zapisać danych. Nowa wizyta (`manualSaveReason()`) podaje w konflikcie ten
  sam tekst zamiast prośby o czekanie.
- Pacjent wybrany w Klirensie lub DocPro otwiera się na stronie Start. Po
  odrzuceniu danych `Sn_homePatient()` w `vilda_shell.js` czeka, aż Start odtworzy
  datę urodzenia. „Wyczyść” w jednym panelu każe pozostałym sprawdzić logowanie.
  `bindPatientLoadPresentation()` w `vilda_data_import_export.js` przerywa z tego
  powodu wczytywanie tylko po zmianie konta lub sesji.
- `keptGrowthDraft()` w `vilda_persistence_adapter.js`: mówi, że blokuje sam zachowany
  szkic, a nie dane wpisane na tej stronie. Podaje oznaczenie szkicu, który blokuje, i identyfikator
  (konto, plan, oznaczenie, czas zapisu) bez jego treści. Pole `fresh` mówi, że strona nie
  znała innego planu ani konta. Szkic gościa ma oznaczenie `guest`. W blokadzie
  `writeClcrSession()` nie zapisuje też szkicu Klirensu.
- `VildaGuardCheckPlanDraft()` w `vilda_unsaved_guard.js`: pytanie po otwarciu strony.
  „Zostaw” zapisuje ten identyfikator w `sessionStorage` pod `vilda:planDraftKept`.
  `VildaGuardCalmAnswer()` odróżnia odpowiedź od pisania i przypadkowego dotyku.
- `releaseEmptyGrowthConflict()` w `vilda_data_import_export.js`: zdejmuje blokadę bez
  danych we wszystkich panelach i w powłoce. Zdarzenie `vilda:growth-editor-released`
  wysyła tylko ta funkcja. Pole `touched` mówi, że lekarz dotknął pola albo ma w nim kursor, więc Start
  się nie przeładowuje. „Wyczyść” i wczytanie pacjenta go nie wysyłają, bo Start
  mógłby przeładować stronę w trakcie wczytywania.
- `storedToolsMayHoldData()` w `vilda_data_import_export.js`: czy w pamięci karty przeglądarki
  czekają dane kalkulatorów, także bez otwartego panelu. Klucze modułów bierze z
  `MODULE_KEY_META` w `vilda_persistence_adapter.js` (`kind: "data"`, `patient-scoped`), więc nowy
  moduł z takim wpisem jest objęty od razu. Wartości domyślne nowego modułu trzeba dopisać,
  inaczej aplikacja zapyta o nie bez potrzeby. Korzystają z niej `openEntries()` (tekst okna)
  i `keptDraftMayHoldData()` (czy blokada jest pusta).
- Próby: `tests/unit/zmiana-planu-*.test.mjs`, `tests/e2e/zmiana-planu-*.spec.mjs`
  i `tests/e2e/stary-szkic-pytanie.spec.mjs`.

## Uprawnienia edytora szablonów Notatnika

Czytelne źródło kontroli zapisu, przypięcia i usunięcia szablonu oraz punkty
włączenia w istniejącym edytorze zawiera `tools/patch-notebook-write-access.mjs`.
Uruchom `node tools/patch-notebook-write-access.mjs`, aby odtworzyć ten fragment
`inline_notatki_00.js`. Kolejne uruchomienie daje identyczny plik.

Sejf przyjmuje zmianę szablonu dla bieżącej sesji. Transakcja IndexedDB
sprawdza uprawnienie po uzyskaniu dostępu do magazynów i zapisuje wiersz oraz
nagrobek razem. W chronionej przestrzeni V1 sejf sprawdza PRO i tożsamość sesji
przed przekazaniem zmiany do szeregowanego zapisu. Przyjęte wiersze trafiają do
jednej lokalnej rewizji przestrzeni i jej kolejki wysyłki. Zmiana rewizji
bazowej przerywa zapis. Kolejne żądanie edycji znów wymaga bieżącego PRO.
Czytelny fragment znajduje się w
`tools/notebook-vault-mutation.fragment.txt`. Polecenie
`node tools/notebook-vault-delta.mjs --write` odtwarza zmianę w dokładnej
wersji sejfu z gałęzi bazowej. Polecenie bez opcji sprawdza jej odwracalność.
Po zmianie obrazu sejfu uruchom `node tools/update-clinical-workspace-base.mjs --write`.

## Powrót do karty na Starcie i wyjście z Szybkiej ścieżki

W `vilda_home_gabinet_start.js` funkcja `refreshOpenCard` odświeża panel po
odtworzeniu formularza. W `vilda_home_gabinet.js` funkcja `openCardAction`
wywołuje zamknięcie z nagłówka, a `clearRapidForm` po wyczyszczeniu przekazuje
powłoce okno Startu. W `vilda_shell.js` funkcja `Ss_afterRapidClear` usuwa
ukryte kopie formularza. Obsługa `load` i ponownej próby w `Tt` sprawdza
tożsamość ramki w rejestrze. W `vilda_chrome.js` funkcja `Ch_refreshSaveState`
uwzględnia otwarty szkic z nagłówka przy wyświetlaniu stanu zapisu w menu.
Zmiany są zapisane bezpośrednio w tych plikach.

## Formularz wizyty przekazywany do Jednostek lab.

Czytelna część `vilda_data_import_export.js` udostępnia `captureLabVisitDraft`
dla aktualnego formularza oraz `restoredLabVisitDraft` dla kopii przyjętej
przez natywne odtworzenie po F5. `vilda_home_encounter.js` wiąże odczyt z
kontem, pacjentem i wizytą. W `vilda_shell.js` funkcje
`Sm_captureDocumentationBinding` i `Sm_pendingLabBinding` weryfikują aktywną
ramkę Lab oraz tożsamość otwartej wizyty przed zleceniem zapisu.
`vilda_home_gabinet.js` przygotowuje ten odczyt przed opuszczeniem
aktywnej Karty albo DocPro. Wariant F5 korzysta z istniejącego natywnego szkicu
sesji i szyfrowanego zamiaru wznowienia w tej samej karcie.

## Gabinet jako zwykłe wejście, PR 2

W `vilda_home_gabinet_start.js` odblokowana sesja Gabinetu przechowuje w pamięci
pola potrzebne do wyświetlenia kartoteki i gotową listę trzech ostatnich pacjentów.
Zakres tego wyniku wyznaczają konto, instancja sejfu, dokument i dzień.
Sekcje planów i terminarza mają odrębne odczyty. Zmiany kartotek, wizyt i import
unieważniają odpowiedni wynik. Zachowanie przy powrocie i przy bezpośrednim
imporcie sprawdzają `tests/e2e/home-gabinet-directory.spec.mjs` oraz
`tests/e2e/home-gabinet-overview.spec.mjs`.

W `vilda_vault.js` import zaszyfrowanej koperty pacjenta i migracja nazwisk
powiadamiają odbiorców przez `onPatientDirectoryChanged`, również po częściowym
zapisie. Sygnał nie zawiera danych pacjenta. Odtworzenie tej zmiany względem
poprzedniego artefaktu sprawdza `node tools/patient-directory-change-vault-delta.mjs`.
Testy udanego zapisu, błędu i operacji bez zmian są w `tests/unit/blokada-importu.test.mjs`.

Przy ustalaniu ostatnich pacjentów Gabinet może korzystać z lokalnego,
zaszyfrowanego indeksu dat wizyt. Czytelny kod projekcji i obsługi magazynu
znajduje się w `tools/recent-visit-persistent-index-vault-fragment.txt` oraz
`tools/recent-visit-index-storage-vault-fragment.txt`. Odtworzenie tej warstwy
sprawdza `node tools/persistent-recent-visit-index-vault-delta.mjs`.
Indeks powstaje podczas pełnego odczytu kartoteki w obsługiwanym lokalnym
sejfie. Po następnym odblokowaniu sejf porównuje skrót całego szyfrogramu
oraz metadane zapisanej wersji ze źródłem. Dla brakującego lub nieaktualnego
wpisu korzysta bezpośrednio z zapisu wizyty. Wersja schematu indeksu
identyfikuje także reguły wyprowadzania dat i tożsamości wizyty. Zmiana
tych reguł wymaga odrzucenia wpisów z poprzednią interpretacją.

Indeks ma własną lokalną bazę IndexedDB dla danego konta, tworzoną przy
pierwszym zapisie gotowego indeksu. Zwykła synchronizacja, eksport pacjenta
i konta oraz punkt odzyskiwania bazy klinicznej pomijają dane pochodne.
Usunięcie lokalnego konta obejmuje też jego indeks. Tryb chmurowy, sejf
sesyjny i chroniony obszar kliniczny korzystają z odczytu dostępnego w danym
trybie.

W lokalnym sejfie Gabinet odczytuje do 32 kart w ramach jednej blokady
współdzielonej. Czytnik sprawdza jednocześnie najwyżej dwie karty. Po 96 ms
kończy rozpoczęte odczyty i oddaje blokadę, aby dopuścić oczekujące operacje.
Każda następna partia ponownie sprawdza, który magazyn aktualnie obsługuje konto.
Czytelne źródło jest w `tools/batched-recent-visit-reader-vault-fragment.txt`.
Zgodność z obrazem sejfu sprawdza `node tools/batched-recent-visit-reader-vault-delta.mjs`.

W natywnym lokalnym sejfie czytnik pobiera nagłówki i zapisane wersje dwóch
kart w jednej transakcji IndexedDB do odczytu. Weryfikacja szyfrogramów
i obliczenie dat następują po zamknięciu transakcji. Po błędzie transakcji
czytnik ponawia odczyt każdej karty osobno. Źródło znajduje się w
`tools/grouped-recent-visit-sources-vault-fragment.txt`, a odtworzenie
i zgodność z poprzednim obrazem sprawdza
`node tools/grouped-recent-visit-sources-vault-delta.mjs`.

Przy eksporcie kopii konta sejf zachowuje treść wizyty z poprawną tożsamością
i zgodnym identyfikatorem pacjenta. Odtworzenie tej zmiany na poprzednim obrazie
sejfu i zgodność wynikowych bajtów sprawdza
`node tools/backup-visit-fingerprint-vault-delta.mjs`.

W `vilda_data_import_export.js` producent pierwszego odtworzenia sesji (`Fe`)
odtwarza pełny formularz i uwzględnia wpisaną w międzyczasie masę lub wzrost.
Źródłem wpisu jest zaufane zdarzenie pola pomiaru, a źródłem odwzorowania
poprzedniej wizyty nadal jest jej oryginalna migawka z sejfu. Przed przyjęciem
zmiany producent sprawdza konto, kartotekę, dokument i aktywny panel wraz
z uprawnieniem do zapisu. Po zmianie kartoteki dane wczytuje jej własny
producent. Przykład 62 → 63 kg w dniu urodzin i osobne daty obu zapisów opisuje
G4 w `docs/clinical/ALGORITHMS.md`.

W `app.js` jawny nasłuch `vilda:dob-restored` należy do głównego kalkulatora.
Po przyjęciu daty porównuje SDS z wynikiem `calcPercentileStats` dla aktualnych
pól. Rozbieżność usuwa synchronicznie przez `calculateGrowthAdvanced`, zanim
można wyeksportować lub zapisać wizytę. Uzupełnienie P-DOB-WYNIK-ODTWORZENIE
w `docs/clinical/ALGORITHMS.md` zawiera wejścia datowe, wyniki i źródła wieku.
Przypadki z datą urodzenia i z ręcznie podanym wiekiem są w
`tests/e2e/compact-start-autocomplete.spec.mjs`.

Podpowiedzi pacjentów w polach imienia i nazwiska obsługuje
`showPatientSuggestions` w `vilda_auth_ui.js`. Pierwsze wyszukiwanie odczytuje
kartotekę, a kolejne zapytania korzystają z wyniku w pamięci otwartej strony.
`clearPatientSuggestions` usuwa wynik przy zmianie danych lub sesji.
Warstwę bieżącą odtwarza `node tools/clinical-audit-auth-delta.mjs --write`
po nadaniu wersji zasobów. Zachowanie listy przy blokadzie i zmianie pacjenta
sprawdza też `tests/e2e/podpowiedz-pacjenta-zablokowane-pole.spec.mjs`.

Prefill danych urodzeniowych w `sga_birth_module.js` korzysta z tego samego
odczytu kartoteki albo wybranej wizyty co `vilda_perinatal_source.js`. Łatka
obejmuje wybór źródła w funkcji `de`. Przypadki konta podstawowego, starszego
zapisu i konfliktu opisuje `tests/unit/zrodla-przejecie-pacjenta.test.mjs`.

Po użyciu „Opisz wynik” w zakładce „Badania” moduł `vilda_lab_history_tab.js`
przechowuje potwierdzenie w otwartym widoku po zakończeniu `saveReminderOutcome`.
Przy ponownym odczycie karty `vilda_auth_ui.js` zachowuje ten widok, jeśli kartoteka
i ustawienia są te same, a sejf nadal zwraca dla tego pacjenta zamknięte zlecenie
powiązane z dokładnie tym zapisanym wynikiem. `vilda_home_patient_native.js` usuwa
komunikat przy opuszczeniu „Badań” i zwalnia widok po zmianie pacjenta, wizyty
lub sesji sejfu. Przebieg zapisu, anulowanie oraz zmianę pacjenta i zakładki
sprawdza `tests/e2e/oczekujacy-wynik-badania.spec.mjs`. Zmianę w `vilda_auth_ui.js`
odtwarza warstwa bieżąca opisana w sekcji „Łańcuch dowodowy”.

Przełącznik „Tabela / Wykresy” w `vilda_lab_history_tab.js` mierzy brakujące
miejsce pod wynikami po przeliczeniu stopki przez `VildaHeaderLayout.refreshNow`
z `vilda_chrome.js`. Na telefonie krótka tabela chowa w stopce przycisk powrotu
na górę. Pozycję paska badań i widoczność przycisku po obu przełączeniach
sprawdza `tests/e2e/mobile-lab-layout-mobile.spec.mjs`.

Odczyt katalogu w `vilda_vault.js` zachowuje nazwę ze starszego nagłówka wizyty
obok nazwiska z kartoteki. Oba pola służą do prezentacji po odszyfrowaniu.
Statystyki Bazy otrzymują również identyfikator rewizji oraz informację, czy
kartoteka zawiera wzrost obojga rodziców i masę urodzeniową. Wartości z kartoteki
nie są dopisywane do pomiaru z historycznej wizyty.
Zapisane migawki, kopie i pakiety synchronizacji zachowują swój format.
Dokładną, odwracalną podmianę w `VaultPatientHeaders` odtwarza
`tools/visit-header-name-delta.mjs`. Wejście jest przypięte do sejfu z PR 1.
Ten sam plik odtwarza kolejną zmianę przez `applyDirectoryVisitHistoryDelta`.
Po odczytaniu katalogu w trybie ścisłym Gabinet wywołuje
`getPatientVisits(id, {includeProfile:false, directoryEntry})`, aby pominąć ponowne
odczytanie profilu. Sejf wykorzystuje potwierdzenie odszyfrowania nagłówka
tylko dla tego samego wiersza, szyfrogramu, pacjenta i sesji.
Sejf nadal grupuje wersje wizyt według tych samych zasad. Odczyt
bez dodatkowej opcji zachowuje dotychczasowy przebieg.
Po zmianie pliku `node tools/update-clinical-workspace-base.mjs --write`
wylicza bazę wykorzystywaną przy następnej pracy w `vilda-source`.
Zmiany widoku Karty w `vilda_auth_ui.js` obejmuje bieżąca warstwa dowodowa
opisana w dalszej części dokumentu. Skrypt należy wykonać po przeliczeniu wersji.

## Najważniejsze

- **Artefakty w tym repozytorium są dziś jedynym aktualnym stanem kodu.** Ostatnie wgranie plików zbudowanych poza GitHubem to `ad98909a` (2026-07-29, #22 „Add files via upload”; wcześniej `265e9812`, 2026-07-24, „release: wdrożenie zmian lokalnych z 24.07.2026”). Od tego czasu 59 zminifikowanych plików, które istniały w chwili tego wgrania, zmieniło się tu w 616 commitach, a 6 doszło (5 bibliotek zewnętrznych i `vilda_centile_charts.js`) — tabela niżej.
- **Lokalne czytelne źródła, jeżeli istnieją, są nieaktualne.** Zbudowanie z nich artefaktów i wgranie cofnęłoby zmiany z tabeli, także kliniczne. Przed takim buildem każdą zmianę trzeba najpierw przenieść do źródła.
- **Wyjątek: `gh_therapy_monitor.js` (monitor GH) jest od 2026-12-01 czytelnym źródłem publikowanym wprost** — sekcja „`gh_therapy_monitor.js` — czytelne źródło zamiast artefaktu” na końcu dokumentu.
- **Wyjątek: `gh_igf_therapy.js` (kalkulator GH/IGF-1) jest od 2026-12-01 czytelnym źródłem publikowanym wprost** — odtworzenie i jego sprawdzenie: sekcja „`gh_igf_therapy.js` — czytelne źródło zamiast artefaktu” na końcu tego dokumentu.
- **W żadnym dostępnym repozytorium GitHub nie ma aktualnego czytelnego źródła.** `vilda-calc`: czytelne wersje tylko w dawnej historii (np. `ios26-ui.js` do 2026-05-29). Prywatne `vilda-source`: kopia artefaktów, nie źródło (jego `ios26-ui.js` to bajt w bajt wersja z `f73cae2a`, 2026-06-29). Prywatne `vildaclinic`: puste.

## `ios26-ui.js`

| Okres | Postać w repozytorium |
|---|---|
| do `e5106bbf` (2026-05-29) | czytelny, ostatnio 2993 linie |
| `621c4cd5` (2026-06-02) – `265e9812` (2026-07-24) | zminifikowany, wgrywany z lokalnego źródła (7 wersji, 52 → 67 kB) |
| `4e3ed7e9` (2026-09-17, #344 P-DYMKI) | zmiana wprost w artefakcie: publikacja `--vilda-dol-wolny` |
| `f632fe0` (2026-09-29, #476 P-SW-PIERWSZA-WIZYTA) | zmiana wprost w artefakcie: bez przeładowania przy pierwszym przejęciu strony przez SW |
| 2026-10-12, P-AKTUALIZACJA-BRAMKA | zmiana wprost w artefakcie: bramka banera aktualizacji (łatka niżej, „Łatka P-AKTUALIZACJA-BRAMKA”) |
| 2026-12-15, P-AKTUALIZACJA-BEZ-PACJENTA | Czytelny blok w `ios26-ui.js` od `// BEGIN VILDA UPDATE WORK` do funkcji `Ze` zastępuje wcześniejszą bramkę. Przy odtwarzaniu przenieś także obsługę kliknięcia w `zn`, usuwania okienka w `Dn` i kontrolę w `reloadForServiceWorkerUpdate`. Kontrakt wspólny z powłoką, Ustawieniami i workerem opisuje `docs/ARCHITECTURE.md`. |
| 2026-12-17, ponawianie aktualizacji | Przenieś ten sam blok wraz z odczytem wersji, stanem odmowy i potwierdzeniem po wczytaniu. W `zn` i `Dn` zachowaj pola `data-update-versions` i `data-update-explanation`, w `Dn` wywołanie `renderUpdateFeedback`, w `zn` kontrolę tożsamości workera przed zapasowym przeładowaniem. Style banera i okienka są w `Pn` i `Tt`. Sekcja w `inline_ustawienia_07.js` korzysta z `updateRetryMessage()`. Próbę dwóch kart odtwarza `tests/e2e/baner-aktualizacji-bramka.spec.mjs`. |

Poniżej obie zmiany w czytelnej postaci, jako łatki względem ostatniej czytelnej wersji (`git show e5106bbf:ios26-ui.js`). Nałożone razem dają poprawny składniowo JS (`patch -p1` bez konfliktów, `node --check`).

**Jak zostały sprawdzone.** Każdą łatkę przygotował osobny agent, a dwóch niezależnych recenzentów próbowało ją obalić (zgodność działania oraz przełożenie nazw i miejsca wstawienia). Żaden nie obalił łatki; poprawiono tylko opisy.
- #476: symulacja słuchacza w 6 scenariuszach (start bez i z kontrolerem, 0–3 zdarzenia `controllerchange`, wyjątek migracji, utrata kontrolera) daje te same wywołania migracji i przeładowania oraz te same migawki stanu co artefakt. Trzy łatane funkcje (stan, migawka, słuchacz) mają tę samą strukturę w wersji z 2026-05-29 i we wszystkich buildach do 2026-07-24, więc łatka powinna wejść w lokalne źródło bez konfliktu treści.
- #344: funkcja `updateDockMetrics` ma identyczną strukturę we wszystkich buildach od 2026-06-02 do 2026-07-24. Sprawdzenie ramki powłoki (w artefakcie `Me()`, `?embedded=1`) powstało dopiero 2026-06-25 i jego czytelnej nazwy nie ma w żadnej wersji z historii. W łatce stoi nazwa robocza `isEmbeddedShellFrame()` — przy nakładaniu trzeba ją zamienić na nazwę z lokalnego źródła. Inaczej `ReferenceError` zostanie połknięty przez `try/catch`, a zmienna nigdy się nie opublikuje.

**Po zbudowaniu `ios26-ui.js` z lokalnego źródła z tymi łatkami:**
1. Podbij `?v=` na wszystkich stronach, `SW_VERSION` i precache (AGENTS.md § 6). Zrównaj też tokeny `ios26-ui.js?v=` w `vilda_gh_therapy_resource_audit.js` (strażnik `piny-wersji`).
2. Uruchom `tests/e2e/pwa-pierwsza-wizyta.spec.mjs` (#476) i `tests/e2e/dymki-mobile.spec.mjs` (#344).
3. `tests/unit/dymki.test.mjs` sprawdza dosłowne fragmenty zminifikowanego pliku (np. `if(!Me()){const Sb=document.getElementById("scrollTopBtn")`). Po nowym buildzie nazwy będą inne, więc ten strażnik trzeba przepisać na zachowanie, a nie wyłączyć.

**Ryzyko resztkowe (#476).** Build z 2026-07-24 ma w banerze „Aktualizuj” zapasowe przeładowanie po 2,5 s, gdy nie przyszło przeładowanie z `controllerchange`. Na stronie bez kontrolera (np. po twardym odświeżeniu) z czekającym SW kliknięcie „Aktualizuj” przeładuje więc stronę dopiero po 2,5 s, a nie od razu.

### Łatka #476 (P-SW-PIERWSZA-WIZYTA)

```diff
--- a/ios26-czytelny-2026-05-29.js
+++ b/ios26-czytelny-2026-05-29.js
@@ -2815,6 +2815,8 @@
         controllerchangeListenerRegistered: false,
         controllerchangeHandledCount: 0,
         reloadedAfterControllerChange: false,
+        controllerchangeFirstClaimCount: 0,
+        controllerchangeHadControllerAtStart: null,
         updatefoundRegistrations: createSWClientLifecycleTracker(),
         statechangeWorkers: createSWClientLifecycleTracker(),
         promptedWorkers: createSWClientLifecycleTracker()
@@ -2860,6 +2862,9 @@
       controllerchangeListenerRegistered: !!state.controllerchangeListenerRegistered,
       controllerchangeHandledCount: state.controllerchangeHandledCount || 0,
       reloadedAfterControllerChange: !!state.reloadedAfterControllerChange,
+      controllerchangeFirstClaimCount: state.controllerchangeFirstClaimCount || 0,
+      controllerchangeHadControllerAtStart: state.controllerchangeHadControllerAtStart == null ? null : !!state.controllerchangeHadControllerAtStart,
+      controllerchangeFirstClaimNoReloadGuard: true,
       singletonRegistrationGuard: true,
       duplicateUpdatefoundListenerGuard: true,
       duplicateStatechangeListenerGuard: true,
@@ -2939,8 +2944,24 @@
     const state = getSWClientLifecycleState();
     if (state.controllerchangeListenerRegistered) return;
     state.controllerchangeListenerRegistered = true;
+    // P-SW-PIERWSZA-WIZYTA (#476): pamiętamy, czy strona ma kontrolera. Przejęcie strony,
+    // która kontrolera nie miała (clients.claim() przy pierwszej wizycie, po wyczyszczeniu
+    // danych albo po jego utracie), nie przeładowuje strony — dokument i tak przyszedł
+    // z sieci, a przeładowanie trafiałoby w pracę użytkownika.
+    let hasController = !!container.controller;
+    state.controllerchangeHadControllerAtStart = hasController;
     container.addEventListener('controllerchange', () => {
+      const hadControllerBeforeChange = hasController;
+      hasController = !!container.controller;
       state.controllerchangeHandledCount += 1;
+      if (!hadControllerBeforeChange) {
+        // Bez kontrolera → kontroler: tylko migracja stanu, bez przeładowania.
+        state.controllerchangeFirstClaimCount = (state.controllerchangeFirstClaimCount || 0) + 1;
+        try { migrateIfNeeded(); } catch (error) { state.lastError = error && error.message ? error.message : String(error || 'migration-error'); }
+        return;
+      }
+      // Kontroler → nowy kontroler (np. po „Aktualizuj”): migracja i jedno
+      // przeładowanie, jak dotąd.
       if (state.reloadedAfterControllerChange) return;
       state.reloadedAfterControllerChange = true;
       try { migrateIfNeeded(); } catch (error) { state.lastError = error && error.message ? error.message : String(error || 'migration-error'); }
```

### Łatka #344 (P-DYMKI)

```diff
--- a/ios26-czytelny-2026-05-29.js
+++ b/ios26-czytelny-2026-05-29.js
@@ -2276,6 +2276,35 @@
       document.body.classList.toggle('has-mobile-bottom-dock-visible', canMeasureDock && nextVisibleLift > 0);
       rootStyle.setProperty('--mobile-dock-visible-lift', `${Math.max(0, nextVisibleLift)}px`);
       rootStyle.setProperty('--scroll-top-btn-bottom', `${Math.max(0, nextScrollTopBottom)}px`);
+
+      // P-DYMKI: jeden dół dla dymków. Publikujemy, ile pikseli od dołu okna zajmują pasek
+      // bezpieczeństwa, dock i strzałka "na górę" — dymki (.vilda-dymek w style.css) stawiają się
+      // tuż nad tą linią. Strzałkę rezerwujemy ZAWSZE, gdy jej ustawienie jest włączone i przycisk
+      // istnieje (nie tylko, gdy akurat widać): inaczej dymek skakałby przy każdym
+      // pokazaniu/schowaniu strzałki, a przez chwilę przed odświeżeniem geometrii i tak by pod nią
+      // wjeżdżał. Poza trybem docka zmienna znika — na komputerze dymek stoi tam, gdzie stał.
+      // W ramce powłoki (embedded=1) nie publikujemy: tam dół zna vilda_shell.js.
+      try {
+        if (!isEmbeddedShellFrame()) {
+          const scrollTopButton = document.getElementById('scrollTopBtn');
+          const reservedArrowHeight = shouldShowNavigationArrowByPreference() && scrollTopButton
+            ? Math.max(scrollTopButton.offsetHeight || 0, 4 * getRemSizeInPx())
+            : 0;
+          const freeBottomOffset = enabled
+            ? Math.max(0, nextScrollTopBottom) + (reservedArrowHeight > 0 ? reservedArrowHeight + 4 : 0)
+            : 0;
+
+          if (freeBottomOffset > 0) {
+            rootStyle.setProperty('--vilda-dol-wolny', `${Math.round(freeBottomOffset)}px`);
+          } else {
+            rootStyle.removeProperty('--vilda-dol-wolny');
+          }
+        }
+      } catch (e) {
+        if (typeof globalThis !== 'undefined' && typeof globalThis.vildaLogSwallowedCatch === 'function') {
+          globalThis.vildaLogSwallowedCatch('ios26-ui.js', e, { feature: 'dymki:dol-wolny' });
+        }
+      }
     }
 
     function bindScrollTarget(target) {
```

## Zminifikowane pliki zmienione po ostatnim wgraniu (2026-07-29)

Plik uznany za zminifikowany, gdy ma ponad 4 kB i średnio ponad 300 znaków na linię. Część pozycji to moduły z danymi (np. `bayley_pinneau_data.js`, `rwt_data.js`), a biblioteki zewnętrzne nie pochodzą z lokalnego źródła. „Commity” liczą każdy commit na `audyt` od `ad98909a` zmieniający plik (także podbicia wersji i scalenia).

| Plik | Commity po wgraniu | Rozmiar | W chwili wgrania | PR-y (pierwsze) |
|---|---:|---:|---|---|
| `vilda_auth_ui.js` | 102 | 585 KB | istniał | #25, #35, #36, #37, #38, #42, #43, #44, #45, #46, #48, #49 … |
| `vilda_advanced_growth.js` | 57 | 175 KB | istniał | #32, #33, #34, #40, #64, #65, #66, #68, #69, #71, #75, #80 … |
| `app.js` | 39 | 335 KB | istniał | #61, #62, #98, #111, #120, #121, #122, #125, #247, #248, #282, #295 … |
| `vilda_diet_plan_ui.js` | 38 | 115 KB | istniał | #119, #126, #127, #128, #129, #130, #135, #261, #262, #263, #274, #275 … |
| `vilda_data_import_export.js` | 37 | 142 KB | istniał | #92, #135, #208, #209, #222, #229, #232, #233, #237, #244, #245, #263 … |
| `vilda_summary_cards.js` | 35 | 62 KB | istniał | #33, #60, #61, #62, #133, #136, #138, #139, #140, #147, #151, #152 … |
| `vilda_vault.js` | 29 | 219 KB | istniał | #24, #166, #170, #171, #172, #175, #176, #184, #196, #197, #199, #201 … |
| `vilda_update_prep.js` | 25 | 218 KB | istniał | #120, #121, #122, #123, #127, #131, #135, #152, #276, #318, #319, #326 … |
| `vilda_epicrisis.js` | 17 | 34 KB | istniał | #72, #73, #75, #76, #144, #218, #219, #220, #312, #318, #327, #331 … |
| `vilda_epicrisis_ui.js` | 16 | 52 KB | istniał | #72, #74, #75, #77, #186, #220, #312, #318, #319, #327, #330, #336 … |
| `custom-fixes.js` | 13 | 70 KB | istniał | #152, #244, #299, #318, #324, #327, #330, #347, #352, #353, #354, #355 … |
| `vilda_terminarz.js` | 12 | 315 KB | istniał | #166, #167, #168, #169, #170, #171, #172, #173, #174, #252, #344, #356 |
| `inline_index_03.js` | 11 | 25 KB | istniał | #88, #93, #94, #95, #96, #97, #98, #99, #100, #317, #319 |
| `vilda_patient_summary_copy.js` | 11 | 11 KB | istniał | #304, #312, #316, #318, #319, #327, #330, #331, #336, #337, #349 |
| `growth-basic-module.js` | 10 | 30 KB | istniał | #62, #64, #66, #68, #69, #219, #311, #318, #348, #431 |
| `inline_index_07.js` | 9 | 20 KB | istniał | #80, #88, #89, #92, #93, #94, #96, #97, #98 |
| `vilda_growth_prediction_validation.js` | 9 | 39 KB | istniał | #24, #31, #41, #219, #306, #307, #310, #344, #451 |
| `nutrition_norms.js` | 8 | 75 KB | istniał | #115, #116, #118, #119, #248, #418, #433, #475 |
| `vilda_chrome.js` | 8 | 64 KB | istniał | #175, #177, #178, #344, #353, #354, #467, #468 |
| `gh_therapy_monitor.js` | 7 | 76 KB | istniał | #226, #314, #318, #349, #352, #357, #443 |
| `obesity_therapy_monitor.js` | 7 | 21 KB | istniał | #219, #288, #289, #328, #330, #364, #443 |
| `vilda_professional_module.js` | 7 | 31 KB | istniał | #186, #319, #329, #330, #331, #336, #337 |
| `vilda_sync_integration.js` | 7 | 16 KB | istniał | #194, #195, #196, #197, #201, #202, #353 |
| `bp_module.js` | 6 | 19 KB | istniał | #159, #161, #162, #163, #164, #319 |
| `inline_index_04.js` | 6 | 36 KB | istniał | #94, #95, #96, #97, #98, #99 |
| `vilda_deps.js` | 6 | 183 KB | istniał | #319, #320, #330, #333, #344, #410 |
| `inline_notatki_00.js` | 5 | 11 KB | istniał | #189, #190, #191, #192, #193 |
| `vilda_persist_runtime.js` | 5 | 50 KB | istniał | #92, #320, #324, #347, #452 |
| `circumference_module.js` | 4 | 45 KB | istniał | #146, #148, #151, #340 |
| `hypertension_therapy.js` | 4 | 45 KB | istniał | #248, #319, #329, #330 |
| `inline_index_05.js` | 4 | 4 KB | istniał | #98, #99, #155, #338 |
| `inline_ustawienia_04.js` | 4 | 45 KB | istniał | #175, #199, #202, #358 |
| `vilda_session_bridge.js` | 4 | 4 KB | istniał | #353, #354, #467, #468 |
| `vilda_shell.js` | 4 | 25 KB | istniał | #344, #345, #353, #454 |
| `advanced_growth_kowd.js` | 3 | 25 KB | istniał | #257, #260, #453 |
| `gh_igf_therapy.js` | 3 | 68 KB | istniał | #212, #299, #344 |
| `obesity_response_criteria.js` | 3 | 9 KB | istniał | #328, #373, #376 |
| `vilda_anorexia_risk.js` | 3 | 8 KB | istniał | #329, #330, #402 |
| `vilda_persistence_adapter.js` | 3 | 22 KB | istniał | #182, #199, #200 |
| `vilda_sync.js` | 3 | 17 KB | istniał | #175, #195, #358 |
| `flu_therapy.js` | 2 | 29 KB | istniał | #153, #460 |
| `inline_docpro_03.js` | 2 | 4 KB | istniał | #155, #338 |
| `ios26-ui.js` | 2 | 67 KB | istniał | #344, #476 |
| `nutrition_micros.js` | 2 | 288 KB | istniał | #329, #330 |
| `vilda_estimated_intake_ui.js` | 2 | 4 KB | istniał | #473, #475 |
| `vilda_gh_therapy_resource_audit.js` | 2 | 86 KB | istniał | #467, #476 |
| `vilda_save_status_indicator.js` | 2 | 11 KB | istniał | #299, #302 |
| `bayley_pinneau_data.js` | 1 | 56 KB | istniał | #259 |
| `bisphos_therapy_monitor.js` | 1 | 9 KB | istniał | #219 |
| `cukrzyca.js` | 1 | 140 KB | istniał | #299 |
| `html2canvas.min.js` (biblioteka zewnętrzna) | 1 | 194 KB | nowy po lipcu | #410 |
| `inline_docpro_05.js` | 1 | 21 KB | istniał | #99 |
| `jspdf.umd.min.js` (biblioteka zewnętrzna) | 1 | 355 KB | nowy po lipcu | #410 |
| `jszip.min.js` (biblioteka zewnętrzna) | 1 | 95 KB | nowy po lipcu | #74 |
| `lab_clinical_panels.js` | 1 | 1141 KB | istniał | #453 |
| `obesity_therapy.js` | 1 | 30 KB | istniał | #373 |
| `pdfmake.min.js` (biblioteka zewnętrzna) | 1 | 1355 KB | nowy po lipcu | #283 |
| `pdfmake_vfs_fonts.js` (biblioteka zewnętrzna) | 1 | 765 KB | nowy po lipcu | #283 |
| `reinehr_cdgp_data.js` | 1 | 5 KB | istniał | #260 |
| `rwt_data.js` | 1 | 19 KB | istniał | #259 |
| `sga_birth_module.js` | 1 | 36 KB | istniał | #223 |
| `vilda_app_helpers.js` | 1 | 22 KB | istniał | #344 |
| `vilda_centile_charts.js` | 1 | 20 KB | nowy po lipcu | #100 |
| `vilda_file_export.js` | 1 | 11 KB | istniał | #186 |
| `vilda_unsaved_guard.js` | 1 | 12 KB | istniał | #299 |

## Łatka P-GH-EDYCJA-LISTA (`gh_therapy_monitor.js` 49 → 50, 2026-10-06)

Zmiana wprost w artefakcie, opisana tu w czytelnej postaci do przeniesienia do lokalnego źródła. Nazwy w nawiasach to nazwy z artefaktu (`x` — id edytowanego punktu, `q()` — usunięcie notki edycji, `D()` — wczytanie listy z pamięci modułu, `F()` — tabela, `B()` — komunikat, `O()` — otwarcie edycji, `He()` — zapis W/K/Z, `re()` — usunięcie, `Ve()`/`Ue()` — `captureState`/`restoreState`). Wszystkie miejsca mają komentarz `P-GH-EDYCJA-LISTA`; opis działania: `docs/clinical/ALGORITHMS.md`, wpis o tej samej nazwie.

```js
let edycjaPacjent = null;                       // (Gep) znacznik pacjenta przy otwarciu edycji
function biezacyPacjent() {                     // (Gpid) jak w P-PRZEJECIE-MODULY
  try { return sessionStorage.getItem('vildaCurrentPatientId') || window._vildaCurrentPatientId || null; }
  catch { return window._vildaCurrentPatientId || null; }
}
function edycjaAktualna() {                     // (Gea)
  if (x == null) return true;
  const lista = Array.isArray(window.ghTherapyPoints) ? window.ghTherapyPoints : [];
  if (!lista.some((p) => p && String(p.id) === String(x))) return false;
  const teraz = biezacyPacjent();
  return !(edycjaPacjent && teraz && String(edycjaPacjent) !== String(teraz));
}
function koniecEdycji() {                       // (Gek) tylko stan edycji: bez listy, modułu, kanału i bazy
  x = null; edycjaPacjent = null;
  q();
  schowajFormularzEdycji();                     // (Gsch) ta sama funkcja chowa formularz po udanym zapisie edycji w He()
  zamknijNakladke('#ghEditOverlay');            // przycisk „Rozumiem”, potem usunięcie węzła
}

// D(): po wczytaniu listy
edycjaAktualna() || koniecEdycji();
// re(id): po filter + L() + F() + J('gh-point-deleted')
edycjaAktualna() || koniecEdycji();
// O(id): przy x = id
edycjaPacjent = biezacyPacjent();
// He(typ): na początku
const byla = x != null;
D();
if (byla && x == null) { F(); B(NIE_ZAPISANO); return; }
// He(typ), gałąź edycji: brak punktu o id x na liście (zamiast dopisania nowego obiektu)
else { koniecEdycji(); F(); B(NIE_ZAPISANO); return; }
// Ve(): po dotychczasowym warunku widoczności formularza
if (!edycjaAktualna()) return null;
// Ue(stan): po O(stan.currentEditingId)
if (x == null || String(x) !== String(stan.currentEditingId)) return true;   // wynik jak dotąd, bez wpisywania pól

const NIE_ZAPISANO = 'Nie zapisano zmian: edytowany punkt nie należy do bieżącej listy punktów. Otwórz edycję ponownie.';
```

Uzupełnienie P-GH-EDYCJA-PACJENT (`gh_therapy_monitor.js` 50 → 51): w nasłuchu `storage` monitora, zaraz po obsłudze `vilda:gh-jump`:

```js
if (klucz === 'vildaCurrentPatientId') { edycjaAktualna() || koniecEdycji(); return; }   // (Gea / Gek)
```

## Łatka P-GH-PUNKTY-API rata 2 (`gh_therapy_monitor.js`, 2026-10-07)

Klej monitora do czytelnego modułu `vilda_gh_punkty.js` (`window.VildaGhPunkty`). Zmiana wprost w artefakcie, w czytelnej postaci do przeniesienia do lokalnego źródła; miejsca mają komentarz `P-GH-PUNKTY-API rata 2`. Nazwy z artefaktu jak wyżej, a ponadto: `L()` — zapis listy, `Y()` — komunikat kanału `gh-therapy-sync` z `tabId`, `J()` — wskaźnik zapisu, `p()` — dziennik diagnostyczny, `Gsch()` — schowanie formularza edycji. Bez modułu, przy innej wersji API niż 2 (np. plik raty 1 z pamięci przeglądarki) albo przy module dawki bez funkcji `preparat` każde miejsce wykonuje **dosłownie stary kod**. Opis działania i dowód braku zmiany: `docs/clinical/ALGORITHMS.md`, P-GH-PUNKTY-API rata 2. Skrypt nałożenia łatki z kotwicami występującymi raz trzymamy poza repozytorium; łatkę nakłada się na wersję 52. *(Od raty 3 zapasu nie ma — sekcja niżej.)*

```js
function apiPunktow() {                         // (Gpa) bramka przy każdym zapisie
  try {
    const A = window.VildaGhPunkty, E = window.VildaGhDawka;
    return A && A.wersja === 2 && !(E && typeof E.preparat !== 'function') ? A : null;
  } catch { return null; }
}
function wartosc(id, zapas) {                   // (Gpv)
  const el = document.getElementById(id); return el ? el.value : zapas;
}

// He(typ) — zapis W/K/Z. Pierwszy krok bez zmian: blok P-GH-EDYCJA-LISTA (D(), edycja zakończona → F(), komunikat).
const A = apiPunktow();
if (A) {
  const r = A.sprawdzRodzaj(window.ghTherapyPoints, typ, { pomin: x });   // klucz pomin zawsze, także przy x == null
  if (!r.ok) { B(r.komunikat); return; }
  if (x) { edycjaPrzezApi(typ, A); return; }
} else { /* dotychczasowe dwa sprawdzenia some(...) */ }
// ... nowy punkt z karty: odczyty pól, wynik karty i Gmcalc bez zmian, a z modułem:
s = A ? A.jednostkaDawki(lek) : (dotychczasowe /^Ngenla/);
if (A) {
  dni = A.dniIgf(igf1, dni, s);
  ({ lata, miesiace } = A.normalizujWiek(lata, miesiace));
  const w = A.sprawdzWartosci({ lata, miesiace, masa, wzrost, dawka, preparat, program }, 'karta');
  if (!w.ok) { B(w.komunikat); return; }
} else { /* dotychczasowa normalizacja wieku i oba sprawdzenia */ }

function edycjaPrzezApi(typ, A) {               // (Gph) pola formularza edycji czytane jak w starym kodzie
  const w = A.polaZPodawanej({ typ, lata: wartosc('ghEditAge'), miesiace: wartosc('ghEditAgeMonths'),
    masa: wartosc('ghEditWeight'), wzrost: wartosc('ghEditHeight'), wiekKostny: wartosc('ghEditBoneAge', ''),
    podawana: wartosc('ghEditDose'), preparat: wartosc('ghEditDrug', null), program: wartosc('therProg', null),
    igf1: wartosc('ghEditIgf1'), dniIgf: wartosc('ghEditIgfDays') }, 'karta');
  if (!w.ok) { B(w.komunikat); return; }
  if (!A.zmienWMiejscu(window.ghTherapyPoints, x, w.pola).ok) {   // = dotychczasowa gałąź else
    koniecEdycji(); F(); B(NIE_ZAPISANO); return;
  }
  x = null; q(); Gsch(); L(); F(); J('gh-point-saved');
}

// ghAddRetroPoint — po D() i odczycie rodzaju z #ghRetroType:
const A = apiPunktow();
if (A) {
  const r = A.sprawdzRodzaj(window.ghTherapyPoints, rodzaj);       // bez klucza pomin, jak dotąd
  if (!r.ok) { B(r.komunikat); return; }
  const w = A.polaZPodawanej({ typ: rodzaj, /* pola #ghRetro* jak w starym kodzie, lek i program „|| null” */ }, 'wsteczny');
  if (!w.ok) { B(w.komunikat); return; }
  window.ghTherapyPoints.push(A.punkt(String(Date.now() + Math.random()), w.pola));   // id nadaje monitor, jak dotąd
  L(); F(); J('gh-retro-point-added'); window.ghCancelRetroForm();
  return;
}

// L() — zapis listy:
const A = apiPunktow();
if (A) {
  A.zapisz(window.ghTherapyPoints, { nadaj: (m) => Y(m, 'saveTherapyPoints:update'), blad: (e) => p(OSTRZEZENIE, e) });
  return;
}
```

Bez zmian: `D()`, `F()`, `O()`, `re()` (filtr bez zmian, zapis przez `L()`), `Q()`, nakładki, `Ve()`/`Ue()`, nasłuch `storage`.

## Łatka P-GH-PUNKTY-API rata 3, D5 (`gh_therapy_monitor.js` 53 → 54, 2026-10-07)

Koniec zapasu z raty 2: stary kod reguł punktu usunięty, a bez zgodnego modułu monitor odmawia zapisu. Zmiana wprost w artefakcie, miejsca mają komentarz `P-GH-PUNKTY-API rata 3 (D5)`. Bramka `apiPunktow()` (`Gpa`), `wartosc()` (`Gpv`) i `edycjaPrzezApi()` (`Gph`) bez zmian względem raty 2. Usunięte: gałęzie `else` z raty 2 (stary kod zapisu W/K/Z i edycji w `He`, punktu wstecznego i `L()`) oraz funkcje `Gmt` (dawka dobowa z podawanej; zastępuje ją `polaZPodawanej` w API) i `ve` (zapis do pamięci modułu; zastępuje go `zapisz`). Monitor sprzed API (wersja 52) zostaje w repozytorium jako wyrocznia testów: `tests/fixtures/gh-monitor-przed-api.js.txt`. Opis działania: `docs/clinical/ALGORITHMS.md`, P-GH-PUNKTY-API rata 3. Łatkę nakłada się na wersję 53.

```js
function odmowaBezModulu() {                    // (Gpn)
  B('Nie zapisano: aplikacja nie wczytała się w całości. Odśwież stronę i spróbuj ponownie.');
}

// He(typ) — zapis W/K/Z. Pierwszy krok bez zmian: blok P-GH-EDYCJA-LISTA (także bez modułu).
const A = apiPunktow();
if (!A) { odmowaBezModulu(); return; }
const r = A.sprawdzRodzaj(window.ghTherapyPoints, typ, { pomin: x });
if (!r.ok) { B(r.komunikat); return; }
if (x) { edycjaPrzezApi(typ, A); return; }
// ... nowy punkt z karty: odczyty pól, wynik karty i Gmcalc bez zmian; reguły wyłącznie z API:
s = A.jednostkaDawki(lek);
dni = A.dniIgf(igf1, dni, s);
({ lata, miesiace } = A.normalizujWiek(lata, miesiace));
const w = A.sprawdzWartosci({ lata, miesiace, masa, wzrost, dawka, preparat, program }, 'karta');
if (!w.ok) { B(w.komunikat); return; }

// ghAddRetroPoint — po D() i odczycie rodzaju z #ghRetroType:
const A = apiPunktow();
if (!A) { odmowaBezModulu(); return; }
// ... dalej jak w racie 2 (sprawdzRodzaj → polaZPodawanej('wsteczny') → punkt(id) → L(), F(), J, ghCancelRetroForm)

// re(id) — usunięcie, przed filtrem listy:
if (!apiPunktow()) { odmowaBezModulu(); return; }

// L() — zapis listy wyłącznie przez API (każde miejsce, które woła L(), sprawdziło bramkę wcześniej):
const A = apiPunktow();
if (A) A.zapisz(window.ghTherapyPoints, { nadaj: (m) => Y(m, 'saveTherapyPoints:update'), blad: (e) => p(OSTRZEZENIE, e) });
```

Bez zmian: `D()`, `F()`, `O()`, `Gmpod` (etykiety i tabela), `Gmcalc`, `Q()`, nakładki, `Ve()`/`Ue()`, nasłuch `storage`.

## Łatka P-GH-PUNKTY-USZKODZONE (`gh_therapy_monitor.js` 54 → 55, 2026-10-07)

Uszkodzony wpis listy punktów (nie obiekt: null, liczba, napis, true/false). Zmiana wprost w artefakcie, miejsca mają komentarz `P-GH-PUNKTY-USZKODZONE`. Bramka `apiPunktow()` (`Gpa`) wymaga teraz `wersja === 3`. Lista w oknie zostaje surowa (zapis stanu DocPro odtwarza z niej pamięć modułu); pomijają ją tylko widoki. Opis działania: `docs/clinical/ALGORITHMS.md`, P-GH-PUNKTY-USZKODZONE. Łatkę nakłada się na wersję 54.

```js
function punktyDoWidoku() {                     // (Gpo) to samo kryterium co VildaGhPunkty.uszkodzone
  return Array.isArray(window.ghTherapyPoints) ? window.ghTherapyPoints.filter((c) => Object(c) === c) : [];
}
function wstrzymajPrzyUszkodzonych(A) {         // (Gpg) true = odmowa pokazana
  const n = A.uszkodzone(window.ghTherapyPoints).length;
  if (n) komunikatUszkodzonych(A, n);
  return n > 0;
}
function komunikatUszkodzonych(A, n) {          // (Gpz) komunikat monitora B() z dodatkowym przyciskiem
  const k = A.komunikatyUszkodzonych(n);       // naglowek, tresc, przycisk
  B(k.tresc, k.naglowek);                       // #ghInfoOverlay; jego „OK” staje się „Anuluj” (bez btn-accent)
  // + <button id="ghDamagedRemoveBtn" class="gh-uszkodzone-napraw">k.przycisk</button>: zamyka (klik „Anuluj”)
  //   i woła naprawUszkodzone(). Style w klasach inline_docpro_00.css, bez stylów wpisanych w elementy.
}
function naprawUszkodzone() {                   // (Gpx)
  const A = apiPunktow();
  if (!A) { odmowaBezModulu(); return; }
  D();                                          // lista z pamięci modułu na nowo (zmiany z innej ramki zostają)
  window.ghTherapyPoints = A.bezUszkodzonych(window.ghTherapyPoints);
  L(); F(); J('gh-damaged-entries-removed');
}
function ostrzezenieNadTabela(tbody) {          // (Gpu) #ghTherapyDamagedNote przed .gh-monitor-tablewrap
  const n = (window.ghTherapyPoints || []).length - punktyDoWidoku().length;
  // n > 0 i zgodne API: <div class="gh-uszkodzone-ostrzezenie" role="status"> z "⚠ " + A.komunikatyUszkodzonych(n).ostrzezenie;
  // inaczej usunięty
}

// He (W/K/Z i edycja), ghAddRetroPoint, re (usunięcie) — zaraz za bramką modułu z PR-5:
if (!A) { odmowaBezModulu(); return; }
if (wstrzymajPrzyUszkodzonych(A)) return;

// Widoki: F (licznik, ostrzeżenie, pusta lista, wiersze), ae i Pe (wyniki monitorowania), ue (lustro w karcie
// zaawansowanej), O (otwarcie edycji) — window.ghTherapyPoints zastąpione przez punktyDoWidoku().
```

## Łatka P-GH-DAWKA-BEZ-MODULU, D6 (`gh_therapy_monitor.js` 55 → 56, 2026-10-07)

Zmiana kliniczna: bez modułu dawki (`window.VildaGhDawka` z funkcją `preparat`) monitor nie zapisuje żadnego punktu i prosi o odświeżenie strony. Dotąd brak modułu przepuszczał zapis (Increlex z połową dawki, nowy punkt Ngenla z karty z dawką tygodniową jako dobową). Zmiana wprost w artefakcie, miejsce ma komentarz `P-GH-DAWKA-BEZ-MODULU`. Opis działania i przypadki: `docs/clinical/ALGORITHMS.md`, P-GH-DAWKA-BEZ-MODULU. Łatkę nakłada się na wersję 55.

```js
function apiPunktowBezWarunkuDawki() {          // (Gpb) dawna bramka Gpa; korzysta z niej tylko ostrzeżenie Gpu
  try {
    const A = window.VildaGhPunkty, E = window.VildaGhDawka;
    return A && A.wersja === 3 && !(E && typeof E.preparat !== 'function') ? A : null;
  } catch { return null; }
}
function apiPunktow() {                         // (Gpa) bramka każdego zapisu: dochodzi warunek modułu dawki
  try {
    const A = apiPunktowBezWarunkuDawki(), E = window.VildaGhDawka;
    return A && E && typeof E.preparat === 'function' ? A : null;
  } catch { return null; }
}

// ostrzezenieNadTabela (Gpu): apiPunktow() → apiPunktowBezWarunkuDawki() (ostrzeżenie niczego nie zapisuje).
```

Bez zmian: miejsca wołające `apiPunktow()` (He, ghAddRetroPoint, re, naprawUszkodzone, L) i `odmowaBezModulu()` — bez modułu dawki dostają `null` i pokazują komunikat z PR-5.

## Łatka P-GH-EDYCJA-ODCISK (`gh_therapy_monitor.js` 56 → 57, 2026-10-07)

Uzupełnienie P-GH-EDYCJA-LISTA: przy pustym znaczniku pacjenta sesji karty (przy otwarciu edycji albo przy wczytaniu listy) edycja trwa tylko przy niezmienionym punkcie. Zmiana wprost w artefakcie, miejsca mają komentarz `P-GH-EDYCJA-ODCISK`. Opis działania: `docs/clinical/ALGORITHMS.md`, P-GH-EDYCJA-ODCISK. Łatkę nakłada się na wersję 56.

```js
let odciskEdycji = null;                        // (Gefp) obok znacznika pacjenta edycji (Gep)
function odcisk(punkt) {                        // (Gpfp) JSON z kluczami posortowanymi (także w obiektach zagnieżdżonych)
  try {
    return punkt && typeof punkt === 'object'
      ? JSON.stringify(punkt, (k, v) => (v && typeof v === 'object' && !Array.isArray(v)
        ? Object.keys(v).sort().reduce((o, K) => { o[K] = v[K]; return o; }, {}) : v))
      : null;
  } catch { return null; }
}

function edycjaAktualna() {                     // (Gea) wołane w D() i przy zapisie edycji
  if (x == null) return true;
  const lista = Array.isArray(window.ghTherapyPoints) ? window.ghTherapyPoints : [];
  if (!lista.some((t) => t && String(t.id) === String(x))) return false;      // P-GH-EDYCJA-LISTA
  const teraz = znacznikPacjenta();                                            // (Gpid)
  if (Gep && teraz) return String(Gep) === String(teraz);                     // jak dotąd
  if (odciskEdycji == null) return true;                                       // P-GH-EDYCJA-ODCISK
  return odcisk(lista.find((t) => t && String(t.id) === String(x))) === odciskEdycji;
}

// O(id) — otwarcie edycji (także z restoreState):  x = id; Gep = znacznikPacjenta(); odciskEdycji = odcisk(punkt);
// Gek() — koniec edycji:                           x = null; Gep = null; odciskEdycji = null;
```

## Łatka P-GH-NOWE-ID-MONITOR (`gh_therapy_monitor.js` 59 → 60, 2026-10-21)

Id nowego punktu z `VildaGhPunkty.noweId()` (P-GH-NOWE-ID) zamiast własnego wzoru monitora, w obu miejscach tworzenia punktu. Zmiana wprost w artefakcie, miejsca mają komentarz `P-GH-NOWE-ID-MONITOR`. `A` (w artefakcie `Gpk`) to moduł z bramki `apiPunktow()` (`Gpa`), sprawdzonej wcześniej w obu miejscach. Opis działania: `docs/clinical/ALGORITHMS.md`, P-GH-NOWE-ID-MONITOR. Łatkę nakłada się na wersję 59.

```js
// He(typ) — nowy punkt z karty, rekord u (reszta rekordu bez zmian):
const u = { id: A.noweId(), type: typ, /* … */ };              // było: id: String(Date.now() + Math.random())

// ghAddRetroPoint — po polaZPodawanej(…, 'wsteczny'):
window.ghTherapyPoints.push(A.punkt(A.noweId(), w.pola));      // było: A.punkt(String(Date.now() + Math.random()), w.pola)
```

## Łatka P-GH-SESJA-LISTA (`vilda_data_import_export.js` 98 → 99, 2026-10-06)

Zmiana wprost w artefakcie, w czytelnej postaci do przeniesienia do lokalnego źródła. W `saveMainSessionNow` (w artefakcie `oe`), zaraz po bloku scalania z poprzednią sesją (`Et`, P-SESJA-OBCA) i przed `writeMainSession`. Nazwy z artefaktu: `r` — okno, `i` — adapter `VildaPersistence`, `n` — zapisywana sesja, `l` — log połkniętego błędu. Opis działania: `docs/clinical/ALGORITHMS.md`, wpis o tej samej nazwie.

```js
// P-GH-SESJA-LISTA: na stronie bez #intakePal listę punktów GH w sesji wyznacza pamięć modułu, gdy klucz istnieje
try {
  const doc = window.document;
  const tabelaSpozycia = doc && doc.getElementById && doc.getElementById('intakePal');
  if (!tabelaSpozycia && typeof persistence.readModuleJSON === 'function') {
    const zModulu = persistence.readModuleJSON('GH_THERAPY_POINTS', null);
    if (Array.isArray(zModulu)) sesja.ghTherapyPoints = zModulu;   // także []
  }
} catch (e) { logBledu('vilda_data_import_export:saveMainSessionNow:gh-module', e); }
```

## Łatka P-NOWE-URZADZENIE (`vilda_sync_integration.js` 47 → 48, 2026-10-12)

Zmiana wprost w artefakcie, w czytelnej postaci do przeniesienia do lokalnego źródła. Dotyczy słuchacza odblokowania w `bindVault` (w artefakcie `G()` → wewnętrzne `r()`), pobrania w trybie chmurowym (`J()`) i eksportu `VildaSyncIntegration`. Nazwy z artefaktu: `n` — okno, `e` — `VildaSync`, `c` — wstrzymanie po błędzie uwierzytelnienia, `q` — klucz `vilda-new-device-restore-shown-v1`, `f()` — synchronizacja włączona, `lt` — 600 ms. Opis działania: `docs/clinical/ALGORITHMS.md`, wpis P-NOWE-URZADZENIE.

```js
// P-NOWE-URZADZENIE: licznik kroków startu synchronizacji (bramka banera aktualizacji czyta isStartupSyncInProgress)
let krokiStartu = 0, ostatniKrok = 0;
function startKrok() { krokiStartu++; ostatniKrok = Date.now(); }
function koniecKroku() { if (krokiStartu > 0) krokiStartu--; }
function trzymajDo(obietnica) {                 // w artefakcie Qn3
  startKrok();
  return Promise.resolve(obietnica).then((v) => { koniecKroku(); return v; }, (e) => { koniecKroku(); throw e; });
}
function isStartupSyncInProgress() {            // w artefakcie Qn4; sufit 5 min od ostatniego kroku
  return krokiStartu > 0 && Date.now() - ostatniKrok < 300000;
}

// w słuchaczu odblokowania (tryb lokalny, dokument najwyższego poziomu):
if (!isEmbeddedShellFrame()) {                  // w artefakcie T()
  startKrok();
  setTimeout(() => {
    try {
      if (authFailed) return;                   // c
      /* … odstęp po 429 bez zmian … */
      if (session.getItem(KLUCZ_ODPOWIEDZI)) { if (syncEnabled()) trzymajDo(sync.syncFull()).catch(() => {}); return; }
      if (session.getItem('vilda-probe-done-v1') || typeof sync.probeNewDevice !== 'function') {
        if (syncEnabled()) trzymajDo(sync.syncFull()).catch(() => {});
        return;
      }
      // DAWNIEJ: session.setItem('vilda-probe-done-v1', '1') tutaj, przed sondą
      trzymajDo(sync.probeNewDevice().then((wynik) => {
        if (authFailed) return;
        if (wynik && wynik.isNewDevice) {
          // DAWNIEJ: session.setItem(KLUCZ_ODPOWIEDZI, '1') tutaj — teraz stawia go okno po odpowiedzi
          document.dispatchEvent(new CustomEvent('vilda:new-device-restore-available', { detail: { lastModified: wynik.lastModified || null } }));
        } else {
          // tylko pewne „nie” odhacza sondę; wynik z inconclusive (błąd sieci, przerwane żądanie) — nie
          if (!(wynik && wynik.inconclusive)) session.setItem('vilda-probe-done-v1', '1');
          if (syncEnabled() && !authFailed) trzymajDo(sync.syncFull()).catch(() => {});
        }
      })).catch(() => { if (syncEnabled() && !authFailed) trzymajDo(sync.syncFull()).catch(() => {}); });
    } finally { koniecKroku(); }
  }, 600);
}

// tryb chmurowy (J): startKrok() na wejściu; pobranie (forcePullForCloudOnly) owinięte w trzymajDo;
// odstęp po 429 trzyma krok do ponownego wejścia; łańcuch canWarmStartCloudOnly kończy się .then(koniecKroku, koniecKroku).

// eksport: VildaSyncIntegration.isStartupSyncInProgress = isStartupSyncInProgress
```

## Łatka P-NOWE-URZADZENIE w sondzie (`vilda_sync.js` 37 → 38, 2026-10-12)

Zmiana wprost w artefakcie, tylko w `probeNewDevice` (w artefakcie `Xt`). Pewne „nie” zostaje bez zmian; wynik bez rozstrzygnięcia dostaje pole `inconclusive: true`, żeby integracja nie odhaczała sondy (`vilda-probe-done-v1`) po błędzie. Nazwy z artefaktu: `I()` — odblokowany sejf (rzuca `VAULT_LOCKED`), `m(slot)` — stan slotu w magazynie, `Brv_jest` — znacznik slotu obróconego w innej karcie, `f` — `fetch` z limitem czasu, `j()` — adres workera. Opis działania: `docs/clinical/ALGORITHMS.md`, wpis P-NOWE-URZADZENIE.

```js
async function probeNewDevice() {
  const niepewny = { isNewDevice: false, lastModified: null, inconclusive: true };   // w artefakcie Pn0
  let vault, material;
  try { vault = requireUnlockedVault(); } catch { return niepewny; }                // DAWNIEJ: pewne „nie”
  try { material = await vault.getSyncMaterial(); } catch { return niepewny; }     // DAWNIEJ: pewne „nie”
  const slot = material.slotId;
  if (loadSyncState(slot).registered || isRevokedSlot(slot)) return { isNewDevice: false, lastModified: null };
  try {
    const odp = await fetchWithTimeout(`${workerUrl()}/v1/slots/${slot}/status`, { method: 'GET', headers: { Authorization: `Bearer ${material.authToken}` } });
    if (odp.status === 404) return { isNewDevice: false, lastModified: null };     // serwer nie ma slotu — pewne „nie”
    if (!odp.ok) return niepewny;                                                   // DAWNIEJ: każde !ok = pewne „nie”
    const st = await odp.json();
    return { isNewDevice: true, lastModified: st.lastModified || st.updatedAt || null };
  } catch { return niepewny; }   // sieć, timeout, żądanie przerwane (przeładowanie karty) — DAWNIEJ: pewne „nie”
}
```

## Łatka P-NOWE-URZADZENIE etap 2 w pobieraniu (`vilda_sync.js` 38 → 39, 2026-10-13)

Zmiana wprost w artefakcie, w `syncPull` (w artefakcie `Y()`) i nowych funkcjach pomocniczych przed nim (`Bnd_*`). Blob jest czytany strumieniem z postępem i limitem czasu bez postępu, a wynik `not-registered` niesie kod HTTP. Bajty, odszyfrowanie, rozpakowanie i scalanie się nie zmieniają. Nazwy z artefaktu: `o` — okno, `Mt` — 30 000 ms, `A` — odpowiedź `GET /blob`, `w` — JSON z `/status`, `ut` — odszyfrowanie, `l` — odpowiedź `/status` urządzenia bez slotu, `P()` — znacznik pobrania w sesji. Opis działania: `docs/clinical/ALGORITHMS.md`, wpis P-NOWE-URZADZENIE etap 2.

```js
function zglosPostep(detail) {                                  // Bnd_zglos
  document.dispatchEvent(new CustomEvent('vilda:sync-download-progress', { detail, bubbles: false }));
}
function opisBajtow(n) {                                        // Bnd_mb (jak komunikat TIMEOUT w f())
  return n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.ceil(n / 1024) + ' kB';
}
function nastepnaPorcja(czytnik, pobrano, razem) {              // Bnd_krok: limit bez postępu = Mt (30 s)
  return new Promise((ok, blad) => {
    const zegar = setTimeout(() => {
      czytnik.cancel().catch(() => {});
      const e = new Error(`VildaSync: timeout pobierania danych — brak postępu przez 30 s (pobrano ${opisBajtow(pobrano)}${razem > 0 ? ' z ' + opisBajtow(razem) : ''}).`);
      e.code = 'TIMEOUT'; e.loaded = pobrano; e.total = razem;
      blad(e);
    }, 30000);
    czytnik.read().then((r) => { clearTimeout(zegar); ok(r); }, (e) => { clearTimeout(zegar); blad(e); });
  });
}
async function czytajBlob(odpowiedz, rozmiarZeStatusu) {         // Bnd_czytaj
  let razem;
  try { razem = parseInt(odpowiedz.headers.get('Content-Length'), 10) || 0; } catch { razem = 0; }
  if (!(razem > 0)) razem = rozmiarZeStatusu > 0 ? rozmiarZeStatusu : 0;
  let czytnik;
  try { czytnik = odpowiedz.body && typeof odpowiedz.body.getReader === 'function' ? odpowiedz.body.getReader() : null; } catch { czytnik = null; }
  if (!czytnik) {                                               // bez strumieni: jak dotąd
    const caly = await odpowiedz.arrayBuffer();
    zglosPostep({ phase: 'download', loaded: caly.byteLength, total: Math.max(razem, caly.byteLength) });
    return caly;
  }
  const porcje = []; let pobrano = 0, ostatnio = 0;
  zglosPostep({ phase: 'download', loaded: 0, total: razem });
  for (;;) {
    const { done, value } = await nastepnaPorcja(czytnik, pobrano, razem);
    if (done) break;
    if (!value || !value.byteLength) continue;
    porcje.push(value); pobrano += value.byteLength;
    if (Date.now() - ostatnio >= 100) { ostatnio = Date.now(); zglosPostep({ phase: 'download', loaded: pobrano, total: Math.max(razem, pobrano) }); }
  }
  zglosPostep({ phase: 'download', loaded: pobrano, total: Math.max(razem, pobrano) });
  const wynik = new Uint8Array(pobrano); let przesuniecie = 0;
  for (const p of porcje) { wynik.set(p, przesuniecie); przesuniecie += p.byteLength; }
  return wynik.buffer;
}

// w syncPull, urządzenie bez slotu, /status !ok:
//   DAWNIEJ: { action: 'not-registered' }
const wynik = { action: 'not-registered', httpStatus: odpowiedzStatusu.status };
// w syncPull, po sprawdzeniu odpowiedzi GET /blob:
//   DAWNIEJ: const bajty = await odpowiedzBloba.arrayBuffer();
const bajty = await czytajBlob(odpowiedzBloba, typeof stanSlotu.size === 'number' ? stanSlotu.size : 0);
zglosPostep({ phase: 'decrypt' });
// dalej bez zmian: odszyfrowanie, rozpakowanie gzip, JSON, mergeSyncPayload z vilda:vault-merge-progress
```

Wyłączność pierwszego pobrania (czerwony E2E odłamek 1/3 w CI #652). Dawne ciało `Y()` przeszło bez zmian do `Bpw_pull()`, a `Y` (eksport `syncPull`, wołane też przez `syncFull`, wysyłkę i `restorePrevBlob`) jest teraz opakowaniem. Kolejność kroków samego pobrania się nie zmienia.

```js
const NAZWA = 'vilda-sync-pierwsze-pobranie-v1';                // Bpw_N
let pierwszeWDokumencie = null;                                 // Bpw_w: obietnica trwającego pierwszego pobrania
function blokady() {                                            // Bpw_lk: Web Locks albo null
  try { const l = window.navigator && window.navigator.locks; return l && typeof l.request === 'function' ? l : null; } catch { return null; }
}
function wylacznie(pobierz) {                                   // Bpw_wylacznie
  const l = blokady();
  let ruszylo = false;
  const start = () => { ruszylo = true; return pobierz(); };
  const p = Promise.resolve(l
    ? Promise.resolve().then(() => l.request(NAZWA, { mode: 'exclusive' }, start))
      .catch((e) => { if (ruszylo) throw e; return pobierz(); }) // błąd samej blokady: pobranie i tak rusza
    : start());
  pierwszeWDokumencie = p;
  const sprzataj = () => { if (pierwszeWDokumencie === p) pierwszeWDokumencie = null; };
  p.then(sprzataj, sprzataj);
  return p;
}
function bariera(l) {                                           // Bpw_bariera: czeka tylko na pierwsze pobranie
  const tutaj = pierwszeWDokumencie ? pierwszeWDokumencie.then(() => {}, () => {}) : Promise.resolve();
  return l ? tutaj.then(() => l.request(NAZWA, { mode: 'shared' }, () => {})).then(() => {}, () => {}) : tutaj;
}
function syncPull(opcje) {                                      // Y
  if (opcje && opcje.pierwszePobranie === true) return wylacznie(pobierzTeraz);
  const l = blokady();
  return !pierwszeWDokumencie && !l ? pobierzTeraz() : bariera(l).then(pobierzTeraz);
}
async function pobierzTeraz() { /* Bpw_pull: dawne ciało Y() bez zmian */ }
```

W integracji `pullForNewDevice` (niżej) woła `sync.syncPull({ pierwszePobranie: true })` zamiast `sync.syncPull()`.

## Łatka P-NOWE-URZADZENIE etap 2 w integracji (`vilda_sync_integration.js` 48 → 49, 2026-10-13)

Zmiana wprost w artefakcie. Start po odblokowaniu (w artefakcie wewnętrzne `r()` w `G()`) najpierw pyta moduł nowego urządzenia, a eksport dostaje `pullForNewDevice`. Nazwy z artefaktu: `n` — okno, `h()` — `VildaSync`, `p` — flaga trwającego pobrania integracji (sprawdzają ją `U()`, `S()` i `ot()`), `O` — czas ostatniego pobrania (interwał tła pobiera najwcześniej 12 s po nim), `c` — wstrzymanie po błędzie uwierzytelnienia, `y()` — pozostały odstęp po 429. Opis działania: `docs/clinical/ALGORITHMS.md`, wpis P-NOWE-URZADZENIE etap 2.

```js
function modulPrzejmujeStart() {                                 // Qd2
  try {
    const m = window.VildaNoweUrzadzenie;
    return !!(m && typeof m.przejmujeStart === 'function' && m.przejmujeStart());
  } catch { return false; }                                      // wyjątek modułu: start jak dotąd
}

function pullForNewDevice() {                                    // Qd0
  const sync = window.VildaSync;
  if (!sync || typeof sync.syncPull !== 'function') {
    const e = new Error('Moduł synchronizacji niedostępny.'); e.code = 'SYNC_NO_API';
    return Promise.reject(e);
  }
  return new Promise((ok, blad) => {
    (function sprobuj() {
      if (pobieranieWToku) { setTimeout(sprobuj, 250); return; } // czeka na pobranie integracji już w toku (p)
      pobieranieWToku = true; ostatniePobranie = Date.now();     // p = true, O = teraz: U/S/ot nie pobierają równolegle
      // { pierwszePobranie: true }: vilda_sync.js trzyma blokadę wyłączną — inne pobrania (arkusz przypomnień,
      // ramki paneli, inne karty) czekają na koniec tego pobrania.
      Promise.resolve().then(() => sync.syncPull({ pierwszePobranie: true })).then(
        (w) => { pobieranieWToku = false; ostatniePobranie = Date.now(); ok(w); },
        (e) => { pobieranieWToku = false; ostatniePobranie = Date.now(); blad(e); },
      );
    })();
  });
}

// w słuchaczu odblokowania (tryb lokalny, dokument najwyższego poziomu), w setTimeout(…, 600):
if (!authFailed) {
  if (modulPrzejmujeStart()) return;            // NOWE: czeka pierwsze pobranie tego konta — sondę i syncFull pomija
  /* … dalej bez zmian: odstęp po 429, znacznik odpowiedzi, znacznik sondy, sonda, syncFull … */
}

// eksport: VildaSyncIntegration.pullForNewDevice = pullForNewDevice
```

## Łatka P-AKTUALIZACJA-BRAMKA (`ios26-ui.js` 44 → 45, 2026-10-12)

Zmiana wprost w artefakcie. W funkcji, która pokazuje baner czekającego SW (w artefakcie `Mt(registration, worker, reason)`), wywołanie banera (`zn(...)`) idzie przez bramkę; reszta bez zmian. Nazwy z artefaktu: `D()` — stan `window.__vildaServiceWorkerClientLifecycle`, `zn` — budowa banera, `At` — `SKIP_WAITING`. Opis działania: `docs/clinical/ALGORITHMS.md`, wpis P-NOWE-URZADZENIE.

```js
// P-AKTUALIZACJA-BRAMKA
const LIMIT = 600000, SPOKOJ = 1500, TAKT = 1000;
let pokaz = null, pokazany = false, wymuszony = false, wolneOd = 0, zamknieteOd = 0, zegar = 0;

function widoczny(el) { try { return !!el && getComputedStyle(el).display !== 'none'; } catch { return false; } }
function powodyWstrzymania() {
  const p = [];
  const html = document.documentElement;
  if (html.classList.contains('vilda-auth-locked') || widoczny(document.querySelector('.vilda-auth-root'))) p.push('logowanie');
  else for (const ramka of Array.from(window.frames)) {          // ramki powłoki (same-origin)
    try { if (ramka.document.body.classList.contains('vilda-auth-embedded-open')) { p.push('logowanie'); break; } } catch {}
  }
  if (window.VildaSyncIntegration?.isStartupSyncInProgress?.()) p.push('start-synchronizacji');
  if (window.VildaNoweUrzadzenie?.czyAktywne?.()) p.push('nowe-urzadzenie');
  if (widoczny(document.getElementById('vildaCloudOnlyLoading'))) p.push('tryb-chmurowy');
  return p;
}
function stop() { clearInterval(zegar); zegar = 0; pokaz = null; pokazany = false; wymuszony = false; wolneOd = 0; zamknieteOd = 0; }
function krok() {
  const stan = getSWClientLifecycleState(), teraz = Date.now(), p = powodyWstrzymania();
  const baner = document.getElementById('sw-update-banner');
  stan.updateBannerDeferReasons = p.slice();
  if (p.length) { wolneOd = 0; zamknieteOd ||= teraz; } else { zamknieteOd = 0; wymuszony = false; wolneOd ||= teraz; }
  if (pokazany) {
    if (!baner || stan.updateBannerPendingReload) return stop();        // „Później” albo „Aktualizuj”
    if (p.length && !wymuszony) {                                        // proces ruszył — schowaj, wróci po nim
      baner.remove(); stan.updateBannerActive = false;
      stan.updateBannerDeferredHideCount = (stan.updateBannerDeferredHideCount || 0) + 1; pokazany = false;
    }
    return;
  }
  if (!pokaz) return stop();
  if (p.length) {
    if (teraz - zamknieteOd < LIMIT) return;
    wymuszony = true; stan.updateBannerDeferLimitCount = (stan.updateBannerDeferLimitCount || 0) + 1;
  } else if (teraz - wolneOd < SPOKOJ) return;
  try { pokaz(); } catch (e) { stan.lastError = e?.message || String(e); }
  pokazany = !!document.getElementById('sw-update-banner');
  if (!pokazany) stop();
}
function zglosBaner(fn) {                                                // w artefakcie Bab_zglos
  const stan = getSWClientLifecycleState();
  pokaz = fn; stan.updateBannerGateRequestCount = (stan.updateBannerGateRequestCount || 0) + 1;
  if (powodyWstrzymania().length) stan.updateBannerDeferredCount = (stan.updateBannerDeferredCount || 0) + 1;
  if (pokazany && document.getElementById('sw-update-banner')) return;
  pokazany = false; krok();
  if (!zegar && pokaz) zegar = setInterval(krok, TAKT);
}
window.VildaServiceWorkerClientLifecycle.updateBannerGateReasons = powodyWstrzymania;

// w Mt, zamiast bezpośredniego showUpdateBanner(...):
zglosBaner(() => showUpdateBanner(() => postSkipWaiting(registration, reason), { reason, notes }, onDismissShowIndicator));
```

## Przypomnienia B2.2 (2026-10-28)

Źródłem prezentacji jest czytelny blok `P-PRZYPOMNIENIA-B22` bezpośrednio
w `vilda_auth_ui.js`, od `remB22Views` do `remB22Styles`, oraz sformatowany
`vilda_reminders.css`. Nie ma osobnego generatora ani kroku minifikacji.
`Mr`, `Br` i `tn` delegują do tego widoku, zachowując dotychczasowe bramki PRO,
widoczności i aktualności odczytu. Stary renderer pozostaje w artefakcie jako
kod historyczny; aktualny kontrakt filtrów zastępuje zwijanie kategorii.
Nie usuwamy dawnych preferencji kategorii z kopii i synchronizacji.

W `vilda_vault.js` czytelny blok `P-PRZYPOMNIENIA-B22` zawiera
`RemB22Context`, `RemB22CheckCommit`, adaptery atomowego zapisu i
`RemB22SaveOutcome` (publiczne `saveReminderOutcome`). Wąskie punkty wpięcia:
`Ad` zachowuje kontekst i wspiera wewnętrzne przygotowanie rekordu bez zapisu;
`Ft` odczytuje kontekst; `Le` przenosi go przy scalaniu synchronizacji;
`VildaOnceClinicalPayload` porównuje termin/czas wyłącznie nowych przypomnień
`reminderContext.kind === 'reminder'`. Publiczne kontrakty zapisów klinicznych
pozostają bez zmian. Adaptery IndexedDB, pamięciowy i hybrydowy udostępniają
`commitReminderForUser`. Nie zmienia się schemat sejfu ani kolejność skryptów.
`tools/patch-vault-existing-note.mjs` uwzględnia wspólny punkt przygotowania rekordu,
porównanie terminu nowych przypomnień i położenie istniejącego bloku przed B2.2;
test odtworzenia nadal wymaga identycznych bajtów artefaktu i idempotencji łatki.
Od E3-PR0b2a (P-KONFLIKT-ZAPISU-NOTATKI) blok niesie też warunek konfliktu po chwili
zapisu (`baseUpdatedAtISO`); łatka i sejf zmieniają się razem, bajt w bajt.

Test `reminders-outcome-vault.test.mjs` uruchamia rzeczywisty sejf i kryptografię;
testy `przypomnienia-b22*` sprawdzają natywną aplikację desktop/mobile, awarię
drugiego zapisu IndexedDB, Kartę Pacjenta i zimny restart PWA offline.

## Blok P-PRZYPOMNIENIA-STAN (2026-10-28)

Czytelne źródło jest bezpośrednio w artefakcie `vilda_auth_ui.js`, od komentarza
`P-PRZYPOMNIENIA-STAN`: funkcje `remReadOwner`, `remReadCurrent`,
`remInlineState`, `remInlineReserved`, `remInlineAllowed`, `remInvalidateInline`,
`remInlineHide`, `remInlineLayout`, `remBadgeRecover` i renderery błędu.
Granice odczytu `Br`, `tn` oraz `H` wewnątrz `Mr` używają tych funkcji, zachowując
natywny renderer wierszy/kategorii. `Rr`, `xe` i `remOdswiez` pozostają punktem
montowania i harmonogramem. Nasłuchy geometrii w `Wr` wywołują
`remInlineLayout`, a zdarzenia danych nadal wywołują `xe`.

W `vilda_chrome.js` powłoka odczytuje przypomnienia dla dzwonka przez
`createCalendarReader` w funkcji `kt`. Strona otwarta samodzielnie wykonuje
ten sam odczyt. Osadzony panel pobiera od powłoki stan i liczbę przypomnień
dla bieżącego konta przez `getReminderBadgePresentation`. `RemCancelRead`
unieważnia żądanie i zwalnia czytnik, a `kt` sprawdza numer żądania, konto
i sejf przed publikacją wyniku. Testy `reminders-read-state.test.mjs` wykonują
te funkcje z artefaktu. Test `header-bell-states.spec.mjs` sprawdza współpracę
powłoki i panelu w przeglądarce. Powiązany wpis w ALGORITHMS.md nosi nazwę
P-PRZYPOMNIENIA-STAN.

## Łatka P-PRZYPOMNIENIA-ECHO (`vilda_auth_ui.js` 485 → 486, 2026-10-13)

Zmiana wprost w artefakcie, jedno wyrażenie w funkcji podpinającej kartę „Przypomnienia” (w artefakcie `Wr()`). Nasłuch kanału `vilda-notes` używa obiektu, którym karta wysyła ping samonaprawy licznika. Nazwy z artefaktu: `kn` — kanał nadawczy modułu, `Tr` — ping samonaprawy po renderze, `xe` — przebudowa karty w następnej klatce. Opis działania: `docs/clinical/ALGORITHMS.md`, wpis P-PRZYPOMNIENIA-ECHO.

```js
// P-PRZYPOMNIENIA-ECHO, w Wr():
// było: const nasluch = new BroadcastChannel('vilda-notes');
const nasluch = kanalNadawczy || new BroadcastChannel('vilda-notes');   // kn: ten sam obiekt, którym Tr() wysyła ping
nasluch.onmessage = (e) => {                                            // bez zmian
  if (e && e.data && e.data.type === 'note-changed') przebudujWNastepnejKlatce();   // xe()
};
```

## Łatka P-WIEK-POMIARU-2 (wołający rdzenia centyli, 2026-10-14)

Zmiana wprost w artefaktach: same wywołania rdzenia, `app.js` bez zmian. Kontrakt rdzenia dał P-WIEK-POMIARU (#671): ostatni argument `{wiekMies}` — liczba to dokładny wiek pomiaru w miesiącach, `null` to pełne miesiące, a brak obiektu oznacza pomiar z formularza (bramka DOB-AGE-4). Rejestr: `docs/clinical/ALGORITHMS.md`, P-WIEK-POMIARU-2.

```js
// gh_therapy_monitor.js — r(): hSDS punktu GH (punkt nie ma dnia pomiaru)
calcPercentileStats(wzrost, plec, wiekLat, 'HT', { wiekMies: null });

// vilda_auth_ui.js — Karta pacjenta
En(wzrost, plec, wiekLat, 'HT', zrodlo, { wiekMies: null });            // ci(): żetony hSDS punktów GH
En(wzrostDocelowy, plec, 18, 'HT', zrodlo, { wiekMies: null });          // MPH na 18 lat
getChildLMS(plec, miesiac / 12, 'HT' /* i 'WT' */, { wiekMies: null });  // krzywe odniesienia wykresów

// vilda_growth_prediction_validation_model.js — hSds() punktu walidacji (czytelne źródło)
f(wzrost, plec, wiekLat, 'HT', { wiekMies: null });

// vilda_professional_module.js — wiersz wsadu; Ce = doby od urodzenia do daty pomiaru wiersza / 30,4375
calcPercentileStats(masa, plec, wiekLat, 'WT', { wiekMies: Ce });
calcPercentileStats(wzrost, plec, wiekLat, 'HT', { wiekMies: null });   // zapas, gdy silnik nie policzy wieku dokładnego (np. 216,016 mies.)

// custom-fixes.js — mini-podsumowanie powłoki; A(…, w) przekazuje w do calcPercentileStats
A(masa, plec, wiekLat, 'WT', zrodlo, ramkaNieaktualna ? { wiekMies: null } : undefined);   // Gq5s

// inline_index_04.js, inline_index_07.js — wzrost rodziców na 18 lat
calcPercentileStats(wzrostDocelowy, plec, 18, 'HT', { wiekMies: null });
```

## Łatka P-WIEK-POMIARU-3 (karta porównania, masa poniżej 3 lat przy OLAF, wiek kostny, 2026-10-14)

Zmiana wprost w artefaktach. Rejestr: `docs/clinical/ALGORITHMS.md`, P-WIEK-POMIARU-3. Nazwy z artefaktów: `q` — `__pickLastMeasurement`, `Se` — budowa kolumny „Poprzednio”, `En` — centyl kafelka Karty, `I` — centyl wiersza schowka.

```js
// vilda_summary_cards.js — karta porównania
function q(rekord) { /* … */ info.wiekMies = Sw_wiekPomiaru(rekord, info.ageMonths); return info; }   // wiek z doby pomiaru albo null
function Sw_wiekDzis(wiekLat) { return lmsNiemowleWiek(Math.round(wiekLat * 12)); }                  // bramka DOB-AGE-4 formularza; null = pełne miesiące
function Sw_masaPal(wiekLat) { return bmiSource === 'PALCZEWSKA' || (bmiSource === 'OLAF' && wiekLat < OLAF_DATA_MIN_AGE); }
masa = Sw_masaPal(r) ? calcPercentileStatsPal(kg, plec, r, 'WT') : calcPercentileStats(kg, plec, r, 'WT', { wiekMies: Pw });  // Se()
vildaPorownanieZPoprzednim({ ...poprzedni, wiekMies: prevMeasurementInfo.wiekMies },
  { ageMonths: A * 12, wiekMies: Sw_wiekDzis(A), /* … */ }, opt);                                     // updatePrevSummaryDiff()
// w modelu: wA, wB = wiek dokładny albo pełne miesiące
stat('HT', wzrost, wA); oc(bmi, wA); B.cole({ /* … */ wiekMies: wA });
statW(masa, aM, wA);   // pełne miesiące; na siatce WHO poniżej 36 mies. — wiek dokładny

// app.js — advHistoryGetChildLMSForSource(): masa WHO 0–35 mies.
lmsNiemowle(LMS_INFANT_WEIGHT_X, Math.round(wiekLat * 12), { wiekMies: Math.round(wiekLat * 12 * 1e3) / 1e3 });  // było: wiersz [Math.round(…)]

// vilda_auth_ui.js — En(); vilda_patient_summary_copy.js — I()
var zr = zrodloZapisu || bmiSource;
if (param !== 'HT' && (zr === 'PALCZEWSKA' || (zr === 'OLAF' && wiekLat < 3))) return calcPercentileStatsPal(wartosc, plec, wiekLat, param);

// vilda_advanced_growth.js — heightSdsForBoneAge (u = calcPercentileStats)
calcPercentileStats(wzrost, plec, wiekKostnyLat, 'HT', { wiekMies: null });
```

## Łatka P-GRANICA-URODZIN (granice pełnych miesięcy, 2026-10-14)

Zmiana wprost w artefaktach `app.js` i `vilda_professional_module.js`. Silniki (`vilda_sds_wzrostu.js`, `vilda_bmi.js`: dane `GRANICE`) i karta zespołu Downa (`vilda_down_syndrome.js`) są czytelnymi źródłami i zmieniły się wprost w nich. Reguła: siatkę wybierają pełne miesiące, wiek dokładny tylko interpoluje; noworodek według dób. Rejestr: `docs/clinical/ALGORITHMS.md`, P-GRANICA-URODZIN.

```js
// app.js — nowa funkcja przed lmsNiemowleWiek (w artefakcie jedna linia)
function vildaWiekDoSiatek(wiek, pelne, populacja) {
  if (typeof wiek !== 'number' || !isFinite(wiek) || wiek < 0) return wiek;
  const p = pelne == null || pelne === '' ? NaN : Number(pelne);
  if (!isFinite(p) || p < 0 || Math.floor(p) !== p) return wiek;      // brak pełnych miesięcy: bez zmian
  const r = wiek - p;
  if (!(r > -0.5 && r < 1.5)) return wiek;                             // para nie z tego samego dnia: bez zmian
  const W = typeof window !== 'undefined' ? window : globalThis;
  let lo = -Infinity, hi = Infinity;
  [W.VildaSdsWzrostu, W.VildaBmi].forEach(function (S) {
    if (!S || !S.GRANICE) return;
    let pop;
    try { pop = populacja != null ? S.normPopulacja(populacja) : S.populacjaZOpcji({}); } catch (e) { pop = 'OGOLNA'; }
    const g = S.GRANICE[pop];
    if (!g) return;
    g.od.forEach(function (b) { if (b <= p) lo = Math.max(lo, b); else hi = Math.min(hi, b - 1e-6); });
    g.do.forEach(function (b) { if (b >= p) hi = Math.min(hi, b); });
  });
  return Math.min(Math.max(wiek, lo), hi);
}

// app.js — lmsNiemowleWiek(a, wp), ścieżka formularza (DOB-AGE-4); a = pełne miesiące formularza
return t >= 0 ? (typeof vildaWiekDoSiatek === 'function' ? vildaWiekDoSiatek(t, a) : t) : null;

// app.js — vildaWiekPomiaruMies(r, iso, pelne); pełne miesiące z dnia pomiaru
return m >= 0 ? (typeof vildaWiekDoSiatek === 'function' ? vildaWiekDoSiatek(m, w.totalMonths) : m) : null;

// vilda_professional_module.js — wiersz wsadu; p: data urodzenia, dpD/dpOk: data pomiaru, Ce = doby / 30,4375, re = Ce / 12
const Pm = VildaDobAge.ageFromDobISO(lokalnaDataISO(p), dpOk ? dpD : new Date()).totalMonths;   // null bez modułu albo przy |Ce − Pm| ≥ 1,5
const Cs = Pm != null ? vildaWiekDoSiatek(Ce, Pm, 'OGOLNA') : Ce;
const Rp = Pm != null ? Pm / 12 : re;
// Palczewska: masa calcPercentileStatsPal(P, r, Rp, 'WT'); wzrost Zw(ae, r, Cs / 12, 'PALCZEWSKA'),
//             zapas calcPercentileStatsPal(ae, r, Rp, 'HT'); BMI Zb(Je, r, Cs, 'PALCZEWSKA')
// OLAF/WHO:   masa calcPercentileStats(P, r, Rp, 'WT', { wiekMies: Cs }); wzrost Zw(ae, r, Cs / 12, t),
//             zapas calcPercentileStats(ae, r, Rp, 'HT', { wiekMies: null }); BMI Zb(Je, r, Cs, t)
```

## Łatka P-LAB-TREND-CONVERT (`vilda_auth_ui.js` 491 → 492, 2026-10-14)

Zmiana wprost w artefakcie, w funkcji, która z serii sejfu buduje punkty wykresu wyników (w artefakcie `yi()`). Wołają ją „Trend wyników” w Historii (`Jl()`), nakładki wyników na siatkach centylowych i eksport siatek do PDF (`Gl()`). Nazwy z artefaktu: `t` — seria z `listPatientLabSeries`, `r` — jednostka serii (najczęstsza w serii), `s` — `window.LabUnitConverter`, `point()` — budowa punktu wykresu. Opis działania: `docs/clinical/ALGORITHMS.md`, wpis LAB-TREND-CONVERT.

```js
// P-LAB-TREND-CONVERT, w yi(); konwerter = window.LabUnitConverter, seria = t, wpis = punkt serii
// było: if (konwerter && seria.testKey && typeof konwerter.convert === 'function' && wpis.unit) {
//         const wynik = konwerter.convert(seria.testKey, wpis.valueNum, wpis.unit);   // zawsze „Nie znaleziono substancji.”
if (konwerter && seria.testKey && typeof konwerter.convertAll === 'function' && wpis.unit) {
  const wynik = konwerter.convertAll({ substanceId: seria.testKey, value: wpis.valueNum, fromUnit: wpis.unit });
  // dalej bez zmian: wartość z wynik.results o symbolu równym jednostce serii; brak takiej → „pominięto”
}

// point(wpis, wartosc, przeliczony)
// było: norm: wpis.norm || null
norm: przeliczony ? null : (wpis.norm || null),   // tekstowa norma wpisu jest w jednostce zapisu, nie serii
```

Część 2: żadna strona z kartą pacjenta nie ładuje `lab_unit_converter.js` statycznie. Start (`index.html`) doładowuje go w czasie bezczynności albo przy pierwszym dotknięciu lub klawiszu, pozostałe (DocPro, Notatki, Terminarz, Ustawienia, Klirens, Subskrypcja, powłoka) dopiero przez `ja()` (sprostowanie z P-LAB-TREND-CONVERT-2; pierwotny opis wyłączał Start). „Trend wyników” (`Jl()`) i nakładki na siatki (`Kl()`) wołały `yi()` przed jego doładowaniem, a późniejszy render odświeżał tylko strzałki, więc punkt w innej jednostce nadal znikał. Nowe funkcje stoją tuż za `yi()`; obie strony wołają `await LtcCzekajNaKonwerter(serie)` zaraz po odczycie serii z sejfu. Eksport siatek do PDF (`Yl()` → `Gl()`) czekał na `ja()` już wcześniej.

```js
// P-LAB-TREND-CONVERT, część 2 (nazwy z artefaktu: ja — leniwe ładowanie konwertera, i — window)
function LtcSeriaWielujednostkowa(serie) {          // czy któraś seria ma wpisy w więcej niż jednej jednostce
  return (serie || []).some((s) => new Set(((s && s.points) || []).map((p) => (p && p.unit) || '?')).size > 1);
}
async function LtcCzekajNaKonwerter(serie) {
  if (!LtcSeriaWielujednostkowa(serie) || typeof ja !== 'function'
      || (window.LabUnitConverter && typeof window.LabUnitConverter.convertAll === 'function')) return;
  try {
    await Promise.race([new Promise((gotowe) => ja(() => gotowe())), new Promise((gotowe) => setTimeout(gotowe, 5000))]);
  } catch {}
}
// Jl(): po `o = await r.listPatientLabSeries(a)` → await LtcCzekajNaKonwerter(o);
// Kl(): po odczycie serii i okresów leczenia → await LtcCzekajNaKonwerter(d);
```

## Łatka P-LAB-TREND-CONVERT-2 (`vilda_auth_ui.js` 492 → 493, 2026-10-14)

Poprawka po scaleniu P-LAB-TREND-CONVERT (przegląd PR0); wyniki, jednostki i strzałki bez zmian. Dwie zmiany w artefakcie, opis w `docs/clinical/ALGORITHMS.md`, wpis P-LAB-TREND-CONVERT-2.

Pierwsza: `LtcSeriaWielujednostkowa()` liczy jednostki tylko dokładnych wyników (skończone `valueNum`, niepusta jednostka) i pomija serie z kluczem zawierającym „:” (klirens `clcr:…`, którego konwerter nie zna). Dawniej czekanie uruchamiały też wpis bez jednostki (`'?'`), wpis bez liczby i seria klirensu w kilku jednostkach, choć `yi()` i tak by ich nie przeliczyło.

```js
// P-LAB-TREND-CONVERT-2; było: new Set(((s && s.points) || []).map((p) => (p && p.unit) || '?')).size > 1
function LtcSeriaWielujednostkowa(serie) {   // seria z dokładnymi wynikami w więcej niż jednej jednostce
  return (serie || []).some((s) => {
    if (!s || String(s.testKey || '').includes(':')) return false;
    const jednostki = new Set();
    (s.points || []).forEach((p) => {
      if (p && typeof p.valueNum === 'number' && isFinite(p.valueNum) && p.unit) jednostki.add(p.unit);
    });
    return jednostki.size > 1;
  });
}
```

Druga: znacznik pokolenia na kontenerze w `Kl()` (nakładki na siatki, kontener `Qt`, ponownie wołane przez `we()`) i w `Xl()` (Historia, która czeka na `Jl()`; kontener `ca`, ponownie wołane przez `Ue()`). Czekanie na konwerter (do 5 s) poszerzyło okno, w którym drugie wywołanie czyści kontener i rysuje od nowa, a pierwsze po przebudzeniu dopisywało swoją sekcję: dwa wiersze chipów nakładek albo dwie listy „Historia pacjenta”. `Xl()` sprawdza znacznik także po odczycie zdarzeń osi czasu i pacjenta, bo za nim dopisuje listę zdarzeń wprost do kontenera; to krótsze okno istniało przed P-LAB-TREND-CONVERT.

```js
// P-LAB-TREND-CONVERT-2
// Kl(t, …): const pokolenie = t ? (t._vildaLtcGenKl = (t._vildaLtcGenKl || 0) + 1) : 0;
//           … po await LtcCzekajNaKonwerter(d): if (t && t._vildaLtcGenKl !== pokolenie) return;
// Xl(t, …): const pokolenie = t ? (t._vildaLtcGenXl = (t._vildaLtcGenXl || 0) + 1) : 0;
//           … po try { await Jl(d, a, n) } catch { oe(d) }: if (t && t._vildaLtcGenXl !== pokolenie) return;
//           … po odczycie zdarzeń (await l.listPatientTimelineEvents) i pacjenta (await l.getPatient),
//             czyli po `} catch { z = null }`, przed listą .vilda-patient-timeline-list: ten sam warunek
```

## Łatka P-LAB-WARTOSC-BEZ-JEDNOSTKI (`vilda_vault.js` 211 → 212, 2026-10-14)

Zmiana wprost w artefakcie: funkcja `vo()`, która w `listPatientLabSeries` (w artefakcie `Po()`) czyta liczbę i jednostkę z tekstu `labResult.value` notatki bez `valueNum` (punkt `legacy: true`). W artefakcie stoi teraz w czytelnej postaci z komentarzem, tuż przed `Cr()`. Opis działania: `docs/clinical/ALGORITHMS.md`, wpis P-LAB-WARTOSC-BEZ-JEDNOSTKI.

```js
// było: var e = /^\s*(\d+(?:[.,]\d+)?)\s*([^\s=]+)/.exec(String(t || ""));   // „15” → 1 i „5”
//       … return { num: n, unit: e[2] };
function vo(t) {
  var tekst = String(t || "");
  var liczba = /^\s*(\d+(?:[.,]\d+)?)/.exec(tekst);                     // zachłannie: cała liczba, bez cofania
  if (!liczba) return null;
  var n = parseFloat(liczba[1].replace(",", "."));
  if (!isFinite(n) || n < 0) return null;
  var jednostka = /^\s*([^\s=]*)/.exec(tekst.slice(liczba[0].length))[1];   // może być pusta
  return { num: n, unit: jednostka || null };                              // Po(): unit = lab.unit || parsed.unit (bez zmian)
}
```

## Łatki P-BADANIA (`vilda_auth_ui.js` 493 → 494, `vilda_auth_ui.css` 78 → 79, 2026-10-14)

Piąta zakładka karty pacjenta „Badania” (LAB-HISTORIA PR2). Widok rysuje czytelny moduł `vilda_lab_history_tab.js` (+ `vilda_lab_history_tab.css`) na modelu `vilda_lab_history.js`; w artefakcie są tylko punkty wpięcia. Opis działania: `docs/clinical/ALGORITHMS.md`, wpis „LAB-HISTORIA PR2”; projekt: `docs/LAB_HISTORIA_WYNIKOW_PLAN.md`, 3.2. Nazwy z artefaktu: `se()` — karta pacjenta, `t` — id pacjenta, `e()` — budowa elementu, `at()` — ikona z etykietą zakładki, `ua()` — przełączenie zakładki, `ia()` — wpis nawigacji, `ga()` — edytor notatki, `Mr()` — arkusz przypomnień, `Xo`/`da()` — Notatki, `Xl`/`Ue()` — Historia, `ue`/`Ae` — flagi „narysowane”, `xa` — pamięć karty.

Strażnik kolizji (plan 3.2, K16): nowe nazwy w `se()` mają prefiks `Gd`. Przed edycją żadna nie występowała w pliku:

```bash
git show origin/audyt:vilda_auth_ui.js | grep -o -w -E 'GdLabTab|GdLabHost|GdLabOnce|GdLabRender|GdIkonaKolby|GdModul|GdO|GdData|GdLista|__vildaLabTrend' | sort | uniq -c   # pusto
```

```js
// P-BADANIA, w se(): ikona kolby i przycisk piątej zakładki, dopisane na końcu listy
GdIkonaKolby = '<path d="M9 3h6"/>…';                          // obok ikon _t, It, Pt, Mt
GdLabTab = e('button', { class: 'vilda-patient-tab', type: 'button', html: at(GdIkonaKolby, 'Badania'), 'data-tab': 'lab' });
Ft = e('div', { class: 'vilda-patient-tabs', role: 'tablist' }, [Et, Bt, pt, kt, GdLabTab]);   // było: [Et, Bt, pt, kt]

// kontener i leniwy render (za Ue(), jak Notatki i Historia)
var GdLabHost = e('div', { class: 'vilda-patient-tab-content vilda-patient-tab-content--hidden vilda-patient-lab-section', 'data-tab': 'lab' });
var GdLabOnce = false;
function GdLabRender() {
  var modul = window.VildaLabHistoryTab;
  if (!modul) { /* „Zakładka Badania nie jest dostępna — odśwież stronę.” */ return; }
  modul.render(GdLabHost, t, {
    openEditor(o) {                         // + Dodaj wynik (do 2026-11-15, P-BADANIA-WEJSCIE), Wpisz wynik, klik w wartość
      ga({ patientId: t, note: o.note || null, template: o.template, anchor: o.anchor, onSaved: o.onSaved });
      if (o.anchor === 'date') document.querySelector('.b3-clinical-date')?.focus();   // tylko widoczne pole
    },
    openReminders(lista) { Mr(lista, {}); },
    onChanged() { ue ? da() : (Ae = false); },   // Notatki od nowa; Historia przy następnym otwarciu
  });
}
// ua(): [Et, Bt, pt, kt, GdLabTab] i [Nt, Ct, sa, ca, GdLabHost]
// klik: GdLabTab → ua('lab'), ia({ screen: 'card', patientId: t, tab: 'lab' }), GdLabOnce || (GdLabOnce = true, GdLabRender())
// r.activeTab === 'lab': render i ua('lab'); „lab” w białej liście; xa.restoreTab('lab') tak samo
// lista dzieci karty (Cs): …, sa, ca, GdLabHost, e('div', { class: 'vilda-auth-actions vilda-patient-actions' }, …)
```

```js
// P-BADANIA-EDYTOR, w ga(t): szablon i kotwica na życzenie wołającego (zakładka „Badania”)
// za wyborem szablonu z zapisanej notatki (w = 'none' | 'med-…' | 'lab'):
if (t && t.template === 'lab' && w === 'none') w = 'lab';        // szablon „Wynik badania”, kategoria Badanie
// za wyborem kotwicy (Bt = 'date' | 'visit' | 'general'):
if (t && t.anchor === 'date' && Bt === 'general') Bt = 'date';   // „Wpisz datę zdarzenia”; wizyta i data zostają
```

```js
// P-BADANIA-TREND-HISTORIA, w Xl(): bez „Trendu wyników” (decyzja 6.12)
// było: var d = e('div', { class: 'vilda-lab-trend-host' }); t.appendChild(d);
//       try { await Jl(d, a, n) } catch { oe(d) }
//       if (t && t._vildaLtcGenXl !== LtcGen) return;
var d = e('div', { class: 'vilda-lab-trend-host' }); t.appendChild(d);   // bez await Jl; Jl() zostaje w pliku bez zmian
// … po odczycie zdarzeń i pacjenta, za znacznikiem pokolenia z P-LAB-TREND-CONVERT-2:
if ((S || []).some((f) => f && f.type === 'note' && f.labResult && (f.labResult.test || f.labResult.value) && !f.medication && f.category !== 'wynik-klirens')) {
  d.appendChild(e('p', { class: 'vilda-lab-trend-link' }, [e('button', {
    type: 'button', class: 'vilda-auth-btn vilda-auth-btn-small vilda-auth-btn-ghost',
    text: 'Trend i porównanie wyników są w zakładce Badania →',
    onclick() { document.querySelector('.vilda-auth-patient-card button[data-tab="lab"]')?.click(); },
  })]));
}
```

```js
// P-BADANIA-EKSPORT, w IIFE tuż przed `i.VildaAuthUI = zs` — poza zakresami wycinanymi przez testy
window.__vildaLabTrend = Object.freeze({ render: Nl, assessments: Lh3TrendAssessments, parseNorm: Dl, formatAge: eo, loadConverter: ja });
// celowo bez vi() i Jl(): dzisiejsze normy nie dostają nowych konsumentów
```

Plan 3.2 wymieniał w eksporcie także `wa`, `In` i `Tl`; zakładka ich nie używa (własne chipy, data z modelu), więc eksport jest węższy.

`vilda_auth_ui.css`: w `@media(max-width:1024px)` piąta zakładka zajmuje obie kolumny siatki (`.vilda-patient-tabs>.vilda-patient-tab:nth-child(5){grid-column:1/-1}`), a w `@media(max-width:1200px)` zakładki w wierszu mają szerokość wg treści (`flex:1 1 auto`). W oknie 1025–1200 px karta ma ok. 675 px i przy równych szerokościach „Siatki centylowe” się ucinały (K24); do 1024 px zakładki stoją w siatce, więc reguła działa tylko w wierszu. Bez nowego progu.

## Łatki P-BADANIA-CHROME (`vilda_session_bridge.js` 66 → 67, `vilda_chrome.js` 142 → 143, 2026-10-14)

Oba leniwe stosy auth (lista `V` mostu sesji i lista `d` w `vilda_chrome.js`) dostały trzy wpisy za `vilda_hormone_reference_ui.js`, a warunki „wszystko już jest” (`w()`, `I()` w moście, `u()` w chrome) — dwa globale. Strony z tagami statycznymi (osiem stron z kartą) nic nie doładowują; strona bez tagów (np. przelicznik po `ensureAuthLoaded`) dostaje moduły razem z kartą. Zgodność obu list pilnuje `tests/unit/lab-history-tab-loading.test.mjs`.

```js
// za {type:"script",src:"vilda_hormone_reference_ui.js?v=1",…}
{ type: 'script', src: 'vilda_lab_history.js?v=1', ready: () => !!window.VildaLabHistory },
{ type: 'css',    src: 'vilda_lab_history_tab.css?v=1', ready: () => false },
{ type: 'script', src: 'vilda_lab_history_tab.js?v=1', ready: () => !!window.VildaLabHistoryTab },
// w(), I() (most) i u() (chrome): … && VildaHormoneReferenceUI && VildaLabHistory && VildaLabHistoryTab && …
```

## Łatki P-POKWITANIE-KONTRAKT (`vilda_data_import_export.js`, 2026-10-14)

Logika nowego pola jest czytelna w `vilda_puberty_assessment.js` (odczyt schematu)
i `vilda_puberty_assessment_state.js` (kopia aktywnego formularza). Artefakt nie
został przebudowany ze starszych źródeł ani ponownie zminifikowany. Dodano siedem
wąskich punktów integracji, bez zmiany dotychczasowych pól i funkcji obliczeń.

Czytelny odpowiednik hooków (nazwy lokalne odpowiadają bieżącemu artefaktowi):

```js
// collectUserData: po zbudowaniu user=S i kontekstu wieku kostnego, przed payloadem.
if (r.VildaPubertyAssessmentState)
  r.VildaPubertyAssessmentState.applyToUser(S);

// saveMainSessionNow: dotychczasowe Et(n,p) scala brakujące pola sesji DocPro/klirensu.
// JSON oceny jest atomowy; stara sesja nie może uzupełnić świadomie pustego G/Th/P
// ani przywrócić całego klucza nieobecnego w aktualnym kolektorze.
if (r.VildaPubertyAssessmentState)
  r.VildaPubertyAssessmentState.mergeSession(n, p, Et);
else Et(n, p);

// restoreMainSessionIfAny (Fe): po sprawdzeniu formatu sesji i wersji 1,
// w istniejącej gałęzi early-exit dla wypełnionego formularza bez wybranego pacjenta.
// Jednorazowo, przed rzeczywistą edycją, z niezmienionej sesji tej samej karty
// odczytanej przy starcie. Bez wymaganego nazwiska; dostępne pola wetują sprzeczność.
// Nie nadpisuje zainicjalizowanego carrier ani jawnego czyszczenia.
// Gdy szkic ma ocenę, to samo wywołanie poprzedza restoreKeptFormVisit, a formularz
// jest czytany od nowa (P-SZKIC-F5-POKWITANIE).
if (r.VildaPubertyAssessmentState)
  r.VildaPubertyAssessmentState.restoreSessionIfUninitialized(i);

// clearAllData oraz początek jawnego applyLoadedData: wyczyść starą kopię
// w tym samym miejscu co dotychczasowe dane pokwitania formularza.
if (r.VildaPubertyAssessmentState) r.VildaPubertyAssessmentState.clear();

// applyLoadedData: po odtworzeniu pól, przed kolejnym przeliczeniem.
// m oznacza porównanie; samo oglądanie porównania nie zmienia aktywnej oceny.
if (!m && r.VildaPubertyAssessmentState)
  r.VildaPubertyAssessmentState.load(e, { restore: a.isSessionRestore === true });

// restoreLoadedState: jawne odtworzenie zapisanej wizyty, przy hooku wieku kostnego.
if (a.VildaPubertyAssessmentState)
  a.VildaPubertyAssessmentState.load(u, { restore: true });
```

Należy zachować ich położenie wewnątrz rzeczywistych funkcji; samo opakowanie
`window.collectUserData` pomijałoby wewnętrznych klientów kolektora. Nowe skrypty
są ładowane przed importerem. Regresje wywołują produkcyjne collect/apply/restore,
zapis sesji i odczyt w drugim panelu, także dla pustego i nieobsługiwanego JSON.

## Łatka P-POWLOKA-KARTA-ZAKLADKA (`vilda_shell.js` 63 → 64, 2026-10-14)

Karta pacjenta otwierana z powłoki od razu na wskazanej zakładce (LAB-HISTORIA PR3, plan 3.4, decyzja 6.15): pasek „Poprzednie wyniki” w przeliczniku wywołuje `VildaShell.openPatientCardInStart(pid, { activeTab: 'lab' })`. Nazwy z artefaktu: `Ht` — `openPatientCardInStart`, `Sn_openPatient` — czytelny dopisek (#454) czekający na gotową ramkę Start, `win.VildaAuthUI.showPatientCard` — `se()` z `vilda_auth_ui.js` (czwarty argument `{activeTab}` istniał wcześniej; biała lista zakładek z P-BADANIA zawiera „lab”).

```js
// było: function Ht(t){if(t)Sn_openPatient("card",t)}
function Ht(t, opts) { if (t) Sn_openPatient('card', t, null, opts && typeof opts.activeTab === 'string' && opts.activeTab ? opts.activeTab : null); }
// Sn_openPatient(kind, id, onTimeout, tab) — nowy czwarty parametr; w retry():
// było: showPatientCard(String(id))
tab ? win.VildaAuthUI.showPatientCard(String(id), null, null, { activeTab: tab }) : win.VildaAuthUI.showPatientCard(String(id));
```

Wywołanie bez zakładki jest dosłownie takie jak dotąd, więc testy powłoki porównujące tablice argumentów `showPatientCard` (`powloka-intencja-historia.test.mjs`, `chip-karta-pacjenta.test.mjs`) zostają bez zmian; wariant z zakładką sprawdza `tests/unit/powloka-karta-zakladka.test.mjs`. Starsza powłoka z cache SW zignoruje drugi argument i otworzy kartę na zakładce domyślnej.

Przelicznik (`przelicznik-jednostek.html`, czytelny skrypt strony) dostał w tym samym PR hook `window.VildaLabConverterRuntime = { getSubstanceId }` i zdarzenie `vilda:lab-substance-changed` z `applySubstance()` (decyzja 6.16) — poza zakresami wycinanymi przez testy (`powloka-wskazanie-kliniczne`, `lab-inhibin-b-ui`, `lab-puberty-*`, `hormone-lifespan-converter-adapter`).

## Łatki P-POKWITANIE-PANEL (2026-10-15)

Czytelne źródła tej partii: `vilda_puberty_assessment.js` (kwalifikacja osi),
`vilda_puberty_assessment_state.js` (aktywny wpis i znacznik wizyty),
`vilda_puberty_assessment_context.js` (chroniony odczyt między kartami),
`vilda_puberty_assessment_ui.js/.css` (wspólny edytor). Nie przebudowano
artefaktów ze starszych źródeł i nie zminifikowano ich ponownie.

Wąskie punkty integracji:

- `vilda_data_import_export.js`: istniejące hooki#687 przenoszą ocenę i znacznik
  atomowo. `xe()`/`Re()` uwzględniają obecny carrier jako dane formularza/sesji;
  wpis bez nazwiska, antropometrii i ogólnego Tannera nie ginie przy F5.
- `inline_index_02.js`: ta sama istniejąca sekcja i przycisk; ogólny
  `#tannerStage` pozostaje ukrytym nośnikiem legacy. Nowe osie nie są do niego
  przepisywane. Wiersze/ściągi tworzy czytelny moduł UI, a wywiad jest opcjonalny.
- `growth-basic-module.js`: `Bba(rows)` pobiera `VildaPubertalStatus.kontekstWzrastania()`
  i dodaje dotychczasowy kontekstBA; usunięto dwa bezpośrednie odczyty scalara.
- `vilda_advanced_growth.js`: `Ka()` przekazuje profilowi `etapRodzaj`, wiek
  obserwacji oraz jawne `gonadalCurrent`; kontekst trajektorii pochodzi z tego
  samego adaptera. Nasłuch wspólnej zmiany invaliduje istniejący cache.
- `vilda_auth_ui.js`: w istniejącym hooku karty `_cx9` stary `parseInt(m.tannerStage)`
  zastępuje `VildaPubertyAssessment.gonadalContext(m,{sex,currentAgeMonths,measuredAtISO,scope:'growth'})`.
  Rodzaj i wiek są z konkretnej obserwacji, a pełne `readUser(m)` służy narracji.
  Części edycji/scalania notatek i list pozostają w swojej dotychczasowej logice.
- `vilda_summary_cards.js`: czytelny helper `qGonadalGrowth()` zastępuje odczyt
  ogólnego Tannera z DOM. Jawny brak osi w produkcyjnym kontekście nie wraca do
  `opt.tanner`. Niskopoziomowe funkcje zachowują deklarowany przez caller numer
  dla zgodności, a jawnyP/unspecified lub niezgodna płeć są odrzucane.
- `vilda_chrome.js` oraz `vilda_session_bridge.js`: oba leniwe stosy auth ładują
  model przed `vilda_auth_ui.js`; odpowiadające warunki gotowości wymagają modelu.
  Dzięki temu karta otwarta poza formularzem też czyta typowane obserwacje.

Czytelne moduły statusu/profilu/tempa/trajektorii i narracji zachowują wzory,
progi oraz dane referencyjne; zmieniono kwalifikację rodzaju i czasu obserwacji.
Przelicznik montuje ten sam komponent edytora przez istniejące `VildaLabPubertyUI`.
Kontrakt `buildInput` dla dawnych próbek pozostaje; tabele/silniki hormonów nie
zostały scalone z rendererem ani zmienione. Wpływ kliniczny i źródła:
`docs/clinical/ALGORITHMS.md`, P-POKWITANIE-PANEL.

## Odświeżanie obliczeń po korekcie wizyty (P-KALKULATORY-KOREKTA, 15.12.2026)

- W `custom-fixes.js` wspólny blok stron Steroidy i HOMA-IR przed
  `window.__vildaHomaRehydrate` jest źródłem obsługi danych z wizyty i wpisów ręcznych.
  `Bhoma_etap` czyta zakwalifikowaną ocenę, a `homaSource` mapuje jej numer na etap.
  `homa-ir.html` i `steroidy.html` zawierają porównanie pól oraz blokadę wyniku.
  Szkic `vildaSteroidsSessionV1` ma wersję 3. Pola `source`, `manual` i `review`
  rozróżniają ostatnie pomiary z wizyty, ręczne pola i oczekujące potwierdzenie.
- W `cukrzyca.js` pierwszy blok `vildaDiabetesPersistence` sprawdza właściciela,
  a w funkcji `Je` modułu dawki po inicjalizacji `V` jest czytelna łatka
  `onWeightChange`. Ponownie wywołuje `Mt()` i `Ae` dla komunikatu
  `#doseHypoCarbsAlert`. Wzór i treść komunikatu są w dotychczasowej funkcji `Mt`.

## Łatki P-POKWITANIE-KONSUMENCI — konsumenci starego numeru Tannera (2026-10-15)

Czytelne: `przelicznik-jednostek.html` (skrypt strony: `readTypedGonadal()`,
`stageLabel()`, zmiany w `readPatientFromShared()`, `getEffectivePatient()`,
`renderTannerOverrideState()`, `describePatient()`), `homa-ir.html` (dwa dodatkowe
tagi `<script>` przed `custom-fixes.js`). Artefaktów nie przebudowano; trzy
czytelne łatki w zminifikowanych plikach:

- `custom-fixes.js`, IIFE strony HOMA-IR (po mapach `A` i `a`): funkcja
  `Bhoma_etap(u)` — typowana oś z `VildaPubertyAssessmentContext.readActiveContext().growth`
  (`usableForGrowth`, `kind` G/Th) mapowana mapą `a`; bez typowanej oceny stary
  `u.tannerStage` jak dotąd. W `S(i)` wyrażenie `z=…,H=z?a[z]:""` zastąpione
  `H=Bhoma_etap(u)`. Dodany nasłuch `vilda:auth-loaded` → `S(!1)` (wypełnia tylko
  puste pole).
- `vilda_epicrisis_ui.js`, `Le()`: przed dotychczasowym odczytem `#tannerStage`
  blok `Bep_typ` — gdy `assessmentContext.status !== 'absent'`, G/Th z `growth`
  i P z `axisStates.P.growthUsable` trafiają do `y.answers.clinical`, a stara
  ścieżka (`t9`, `he2`) jest pomijana.
- `vilda_auth_ui.js`, ekran edycji pacjenta, sekcja „Dojrzewanie płciowe”: zmienna
  `Bp6` (tekst z `VildaPubertyAssessment.readUser(c.user)`) i pierwszy element
  `Bp2` — `ve-note` tylko do odczytu. Edycja oceny nadal wyłącznie w panelu formularza.

Testy: e2e `tests/e2e/pokwitanie-konsumenci.spec.mjs`. Wpływ kliniczny i decyzje:
`docs/clinical/ALGORITHMS.md`, P-POKWITANIE-KONSUMENCI.

## Łatka P-POKWITANIE-WIZYTA — ocena z tej wizyty i wskaźnik zapisu (2026-10-15)

Czytelne źródła: `vilda_puberty_assessment.js` (ta sama wizyta = ten sam ukończony
miesiąc wieku) i `vilda_puberty_assessment_state.js` (`anchorToVisit()`,
`ageInMonths()`; obserwacje z `currentAxes` o źródle `clinician-entry` dostają wiek
i datę wizyty przy `capture()` i w `applyToUser()`). Artefaktów nie przebudowano.

Jedyna zmiana w artefakcie: `vilda_save_status_indicator.js`, funkcja `se()`
(rejestracja nasłuchów), bezpośrednio po nasłuchu `vilda:state-restored`:

```js
n.document.addEventListener("vilda:puberty-assessment-changed", function (r) {
  try { r && r.detail && r.detail.reason === "edit" && w({ isTrusted: !0 }); } catch {}
});
```

`w(e)` to istniejący odroczony handler zmiany pola (400 ms → `J()` → `B()`), który
przelicza odcisk formularza z `collectUserData()`; przekazany obiekt omija wyłącznie
jego warunek `isTrusted === false`. Powody `load`/`clear`/`identity`/`visit-change`
nie uruchamiają przeliczenia: wczytanie i zmiana pacjenta mają własne nasłuchy.
Nie zmieniono strażnika niezapisanych zmian (czyta `getState()` wskaźnika) ani
importera. Test produkcyjnego wskaźnika: `tests/unit/save-status-pokwitanie.test.mjs`.
Wpływ kliniczny: `docs/clinical/ALGORITHMS.md`, P-POKWITANIE-WIZYTA.

## Łatka P-IMPORT-STATUS — kolejność importu i wskaźnika zapisu (2026-10-15)

`vilda_data_import_export.js` i `vilda_save_status_indicator.js` zachowują istniejący
model globalnych skryptów. Wąska, czytelna część wskaźnika zastępuje 500 ms
rozpoznawaniem konkretnej operacji:

- `getApplyLoadedDataSequence()` zwraca rosnący licznik RAM dokumentu. Każde
  poprawne `applyLoadedData()` zwiększa go; błędny argument nie zwiększa.
- Istniejące asynchroniczne `vilda:json-imported` dostaje `detail.applySequence`.
  Odtworzenie sesji zwiększa granicę operacji, ale nadal nie emituje importu JSON.
- Istniejące `vilda:patient-loaded` z `source:'save'` dostaje numer uchwycony
  na wejściu `saveUserData()`. Zakończenie wcześniejszego zapisu nie potwierdza
  nowszego importu. Wczytanie z kartoteki potwierdza bieżącą operację także wtedy,
  gdy wywołujący nie podał opcji `applyLoadedData`.
- Wskaźnik ignoruje zdarzenia potwierdzone, unieważnione przez clear/lock albo
  zastąpione nowszym apply. Jego odroczone publikacje wymagają zgodnej generacji,
  numeru operacji i docelowego PID. Unlock nie potwierdza importu.

Numer jest metadanymi wyłącznie zdarzenia i nie trafia do rekordu, eksportu,
`sharedUserData`, sesji ani innego magazynu. Nie zmieniono modułu sejfu,
autoryzacji ani strażnika niezapisanych zmian. Odtwarzalny test produkcyjnego
importera i wskaźnika: `tests/unit/save-status-import-order.test.mjs`.
Opis odtworzenia CI/CPU i zakresu: `docs/clinical/ALGORITHMS.md`, P-IMPORT-STATUS.

## Integracja LAB-TT-MAYO — testosteron całkowity, etap 3 (2026-10-15)

Nowe czytelne moduły `vilda_lab_testosterone_data.js` (źródła/polityki),
`vilda_lab_testosterone.js` (czysta ocena) i `vilda_lab_testosterone_units.js`
(niezmienny rejestr dotychczasowych konwersji) nie pochodzą z dawnego buildu.
Nie przebudowano z nieaktualnych źródeł żadnego artefaktu.

Wąskie punkty integracji w istniejących plikach:

- `lab_units_data.js`: tylko rekord `testosterone_total` jest zapisany czytelnie.
  Usunięto męskie wiersze, ogólny męski fallback oraz dawną notę przypisującą
  samemu progowi rozpoznanie LOH. Żeńskie wiersze i wszystkie jednostki/faktory
  pozostają dotychczasowe. Nowe męskie tabele żyją wyłącznie w nowym module danych.
- `lab_unit_converter.js`: `U()`/`selectRange()` zwraca brak zakresu dla TT
  bez jawnej płci F. Pozostałe anality i konwersje nie zmieniają się.
- `vilda_auth_ui.js`: `vi()` nie oblicza dzisiejszego zakresu dla historycznego
  `testosterone_total`, analogicznie do istniejącego AMH. Jawna norma wpisu
  i liczba pozostają. Nie zmieniono edycji, scalania ani układu historii/trendu.
- `vilda_chrome.js` i `vilda_session_bridge.js`: mały rejestr Units ładuje się
  przed Snapshot; warunki gotowości wymagają obu. Normy ani silnik TT nie są
  zależnością odczytu historii. Statyczne entrypointy zachowują tę samą kolejność.

`przelicznik-jednostek.html` kieruje M/nieznaną płeć TT do wspólnego formularza
i nowego silnika, F do dotychczasowych zakresów. Resolver wspólnego formularza
rozstrzyga płeć również po jej zmianie bez ponownego wyboru analitu. Zapisana
ocena jest kanoniczna; wyświetlanie w innej jednostce projektuje osobny widok.
Snapshot i przypięcie zachowują oryginalną parę wartość–jednostka. Wszystkie
te hooki mają regresje wykonujące rzeczywiste funkcje produkcyjne; szczegóły
kliniczne i syntetyczne przypadki w `docs/clinical/TESTOSTERONE.md` oraz
`docs/clinical/ALGORITHMS.md`, LAB-TT-MAYO.

## Łatki LAB-HISTORIA 6.3 — zakres zapisany przy przypięciu (`lab_pin_result.js` 8 → 9, `vilda_vault.js` 214 → 215, `vilda_session_bridge.js` 75 → 76, `vilda_chrome.js` 151 → 152, 2026-10-15)

Nowy czytelny moduł `vilda_lab_range_snapshot.js` (schemat, unieważnianie, opis dla widoków) nie pochodzi z dawnego buildu. W artefaktach są tylko punkty wpięcia, wszystkie w postaci czytelnej, na wzór odniesienia AMH (#677). Opis działania: `docs/clinical/ALGORITHMS.md`, „LAB-HISTORIA 6.3”; projekt: `docs/LAB_HISTORIA_WYNIKOW_PLAN.md`, „Uzupełnienie z wdrożenia 6.3”.

`lab_pin_result.js` — czytelny blok `Rr*` przed `/* PR3: modal shows the same detached assessment…`; w zminifikowanej części trzy wywołania:

```js
var RrRangeProvider = null;                     // a.VildaLabPinResult.setRangeProvider(fn) — ustawia przelicznik
function RrCaptureRange(result) { … }           // kopia z dostawcy → result.range; result.valueNum = range.measurement.sourceValue
function RrPinRange(result, host) { … }         // #labPinRange („Zapisze się z wynikiem: …”) i #labPinRangeDateNote (data ≠ dziś)
// V():  Lh2CaptureAssessment(t), HrCaptureReference(t,e), RrCaptureRange(t), t.sampleDateISO = …
// V():  … HrPinReference(t,o), RrPinRange(t,o), s.addEventListener("click", …)
// A():  … hormoneReference …, Object.prototype.hasOwnProperty.call(t,"range") && a.VildaLabRangeSnapshot
//         && (p.labResult.range = a.VildaLabRangeSnapshot.normalize(t.range)), …
```

Wygląd linii i uwagi: klasy `vilda-lab-pin-range*` w `vilda_lab_assessment_ui.css` (bez stylów wpisywanych na elementy).

`vilda_vault.js` — czytelna część przy `LhHasAssessment`/`HrHasReference`: `RrHasRange`, `RrMissingRange`, `RrNormalizeRange`, `RrReconcileRange`; `LabReconcileSnapshots` woła kolejno ocenę, odniesienie AMH i zakres; `kt()` sanityzuje `labResult.range`; `listPatientLabSeries` kopiuje `point.range` z `forSeries`. Brak modułu przy zapisie notatki z zakresem — błąd z prośbą o odświeżenie; przy odczycie — `range_transport_unavailable` (wpis bez oceny).

`vilda_session_bridge.js` (lista `V`) i `vilda_chrome.js` (lista `d`): wpis za `vilda_hormone_reference_snapshot.js`, a w warunkach „wszystko już jest” (`w()`, `I()` w moście, `u()` w chrome) — globalny `VildaLabRangeSnapshot`:

```js
{ type: 'script', src: 'vilda_lab_range_snapshot.js?v=1', ready: () => !!window.VildaLabRangeSnapshot },
// w(), I(), u(): … && VildaHormoneReferenceSnapshot && VildaLabRangeSnapshot && VildaHormoneReferenceUI && …
```

Tag statyczny `vilda_lab_range_snapshot.js?v=1` obok `vilda_hormone_reference_snapshot.js` na ośmiu stronach z kartą i w `przelicznik-jednostek.html`; wpis precache w `service-worker-kalorii.js`. `przelicznik-jednostek.html` (czytelny skrypt strony): `captureLabRange` i `setRangeProvider` za rejestracją dostawcy odniesienia AMH. Zgodność list pilnuje `tests/unit/hormone-reference-loading.test.mjs` i `lab-history-tab-loading.test.mjs`.

## Łatka LAB-HISTORIA 6.30 — zakres ogólny u dziecka bez oceny (`lab_pin_result.js` 9 → 10, 2026-10-15)

Zmiana tylko w czytelnym bloku `Rr*` w `lab_pin_result.js` (`RrPinRange`): dla opisu `status: 'general'` z `VildaLabRangeSnapshot.describe` (wiersz domyślny przelicznika przy etapie życia dziecka) linia okna brzmi „Zapisze się z wynikiem: zakres ogólny {granice} — bez oceny dla dziecka”, a kontekst „bez zakresu dla: {dla kogo}” zamiast „dobrano dla: …”. Zminifikowana część bez zmian. Reguła i opis działania: `vilda_lab_range_snapshot.js` 1.1.0 (`describe`), `docs/clinical/ALGORITHMS.md`, „LAB-HISTORIA 6.30”.

## Jak odtworzyć

```bash
git fetch --depth=5000 origin audyt main
git log origin/audyt --format='%h %ad %s' --date=short -- ios26-ui.js     # wersje pliku
git log origin/audyt --format='%h %s' ad98909a..origin/audyt -- <plik>     # zmiany po ostatnim wgraniu
```


### Dobowe wydalanie wapnia — 28.10.2026

Czytelne źródła bez bundlera: `clcr_ca_dzm.js` (dokładny producent), `clcr_ca_dzm_reference_data.js` (wersjonowane dane), `clcr_ca_dzm_ui.js`/`.css` (formularz i kartaB), `clcr_ca_dzm_persistence.js` (zamrożona ocena, jawna edycja). Integracja pozostaje w czytelnych inline02/inline04, `clcr_ui_workflow.js` i adapterach zapisu. Klinika: `docs/clinical/CA_DZM.md`.

Producent fragmentu sesji: `tools/patch-klirens-ca-dzm-session.mjs`; `node tools/patch-klirens-ca-dzm-session.mjs inline_kalkulator_klirens_07.js` wstawia lub sprawdza dokładny fragment `KLIRENS-CA-DZM-SESSION` i jednoznaczne haki. Poprzednie patchery pozostają idempotentne. Wersje końcowe ustawia `npm run podbij-wersje`.

### Dobowe wydalanie magnezu i wspólny czas zbiórki — 28.10.2026

Czytelne źródła bez bundlera: `clcr_mg_dzm.js` (producent wyniku),
`clcr_mg_dzm_reference_data.js` (wersjonowane źródła i polityka),
`clcr_mg_dzm_ui.js`/`.css` (kontrolki, formularz i karta wyniku) oraz
`clcr_mg_dzm_persistence.js` (odczyt zamrożonej oceny). Wspólny liczbowy czas
zbiórki i pochodzenie 24 h są w `clcr_collection_duration.js`/`.css`.
Integracja kalkulatora pozostaje w czytelnych fragmentach
`inline_kalkulator_klirens_02.js`, `inline_kalkulator_klirens_04.js`,
`clcr_ui_workflow.js` oraz istniejących adapterach zapisu, historii i edycji.
Nie odtwarzano wzoru z dawnego zminifikowanego buildu. Klinika i ograniczenia:
`docs/clinical/MG_DZM.md`, `docs/clinical/DZM_COLLECTION_DURATION.md`.

Producent fragmentu sesji to `tools/patch-klirens-mg-dzm-session.mjs`:

```bash
node tools/patch-klirens-mg-dzm-session.mjs inline_kalkulator_klirens_07.js
```

Polecenie wstawia lub sprawdza dokładny, czytelny fragment
`KLIRENS-MG-DZM-SESSION` i pojedynczy hook materializacji kontrolek przy
przechwytywaniu sesji. Eksportowany `patchMgDzmSessionHooks(source)` odrzuca
niejednoznaczny punkt wpięcia albo rozbieżność z producentem. Adapter dodaje
obsługę Mg, pochodzenia czasu i resetu, zachowując wcześniejsze łatki sesji.
Liczbowy czas dawnej zbiórki pozostaje utrwalonym czasem; niejednoznaczne stare
daty nie są ponownie interpretowane w strefie urządzenia ani zastępowane 24 h.
Regresje uruchamiają rzeczywisty adapter:
`tests/unit/klirens-mg-dzm-session.test.mjs`.

### Czytelne wyniki Klirensu w Notatkach — 28.10.2026

Czytelne źródła bez bundlera: `clcr_notes_view.js`/`.css`. Widok korzysta z
istniejących `ClcrSavedResults.projectPatientNotes` i
`ClcrSavedCalculation.readSaved`; nie przelicza historycznych pomiarów ani nie
zmienia treści zapisanych notatek. `clcr_record_resources.js` udostępnia leniwe
`ensureNotes()`; silniki i edytor są ładowane dopiero po jawnej akcji otwarcia
szczegółów. Kontrakt widoku, komentarzy i kanonicznej edycji/usuwania:
`docs/clinical/KLIRENS_NOTES.md`.

Wąskie podpięcie do zachowanego artefaktu auth odtwarza:

```bash
node tools/patch-klirens-notes-view.mjs
```

Skrypt dotyczy wyłącznie `vilda_auth_ui.js`. Wstawia czytelny blok oznaczony
`KLIRENS-NOTES-VIEW` oraz trzy jednoznaczne warunki dla kategorii
`wynik-klirens`: tytuł `Jo`, karta notatki `h` w `Xo` i wejście ogólnego edytora
`ga`. Pozostałe notatki, przypomnienia i istniejący kod auth pozostają
dotychczasowe. Ponowne wywołanie nie dodaje drugiego bloku ani hooka;
niejednoznaczny lub zmieniony punkt wpięcia zgłasza błąd. Wynik pomiaru trafia
do istniejących `ClcrResultDetails` oraz transakcji tego samego identyfikatora,
bez edytora tekstowego technicznej koperty.

Regresje: `tests/unit/klirens-notes-view.test.mjs`,
`tests/unit/klirens-notes-resources.test.mjs` i
`tests/e2e/klirens-notes-view.spec.mjs`. Dane są jednoznacznie fikcyjne;
załączniki właściciela i dane realnego sejfu nie są źródłem fixture.
Nowe zasoby wymagają jawnych wpisów ładowania/precache; końcowe wersje znanych
zasobów ustawia `npm run podbij-wersje`, bez przebudowy artefaktów z dawnych
źródeł.

## Łatka P-CHIP-NAWIGACJA — odcisk wejść po wczytaniu pacjenta (2026-10-28)

Zmiany są czytelnymi blokami w `vilda_save_status_indicator.js` i w obsłudze
przycisku `#vildaLcmNew` w `custom-fixes.js`; bez ponownej minifikacji artefaktów.

- `normalizeStatusInputs` usuwa z kopii porównawczej wyliczone
  `intake.estKcalPerDay` oraz zwykłe wiersze `intake.history` powtarzające pełną
  krotkę wieku w miesiącach, wzrostu i masy z `user`, `advanced` lub `growthBasic`.
  Niezależne wiersze i dodatkowa treść pozostają porównywane. Rekurencyjna
  normalizacja `M` sortuje klucze obiektów, zachowując kolejność tablic.
- `te` stosuje tę projekcję przed usuwaniem pustych wartości, a `k` przepuszcza
  przez nią również zapisaną referencję starszej wersji. Projekcja nie zapisuje
  zmienionego payloadu do sesji, eksportu ani sejfu.
- Obsługa „Nowy pomiar” po archiwizacji poprzedniego pomiaru, odtworzeniu historii
  i aktualizacji wieku emituje `vilda:load-choice-applied`. Identyfikator pacjenta
  i sekwencja importu pochodzą z chwili otwarcia okna wyboru, a ich aktualność jest
  sprawdzana przed zmianą danych. Wskaźnik przyjmuje tylko `choice: 'new'` z
  bieżącym identyfikatorem i sekwencją, ustanawiając bazę synchronicznie przed
  pierwszą edycją lekarza i zachowując czas oraz numer zapisu.

Regresje wykonujące kod produkcyjny: `tests/unit/save-status-navigation.test.mjs`
i `tests/e2e/patient-chip-navigation.spec.mjs`. Scenariusze przeglądarkowe korzystają
wyłącznie z fikcyjnego sejfu i obejmują oba wybory wczytania, samodzielne strony,
powłokę, nawigację oraz F5 po rzeczywistej edycji.

Kontekst odtworzonej wizyty zachowuje `vilda_persist_runtime.js`:
`comparisonRestorePending` chroni istniejące `loadedComparisonData` przed
usunięciem przy pustym `lastLoadedData` przed pierwszą próbą odtworzenia i podczas
trwających odtworzeń. `restoreSharedStateImmediately` przyjmuje raz zwalidowaną,
sklonowaną bazę przed wpisywaniem pól i wywoływaniem obliczeń; istniejący blok
podsumowania korzysta z tej samej bazy. Dzięki temu wpisanie daty urodzenia przy
starcie strony nie zastępuje wieku i daty dawnej wizyty bieżącym dniem. Jawne
czyszczenie i ochrona przed zapisem kolejki innego pacjenta zachowują swoje reguły.
Test produkcyjnego adaptera, runtime i modułu daty:
`tests/unit/persist-loaded-comparison-order.test.mjs`.

## Łatka P-CHIP-POWLOKA / P-CHIP-KLIRENS (2026-10-29)

Zmiany w `vilda_save_status_indicator.js` i `vilda_shell.js` pozostają
czytelnymi blokami bez ponownej minifikacji pozostałej części artefaktów.

- `normalizeClcrStatusInputs` normalizuje wyłącznie kopie do porównania:
  domyślne kontrolki pustych kalkulatorów i domyślną 24-godzinną zbiórkę
  z pochodzeniem `assumed-24h`. Odmienny lub ręcznie podany czas, pochodzenie
  i wartości badań nadal uczestniczą w porównaniu. Bieżący odcisk i starsza
  referencja przechodzą tę samą projekcję w `te`.
- Protokół referencji rozdziela publikację po zapisie/wczytaniu od odczytu po
  odtworzeniu. `reconcileFromSharedReference` nie zapisuje formularza ani
  magazynu. Publikacja w pamięci wiąże pacjenta, sekwencję i generację,
  a późna ramka w stanie `hidden` nie usuwa referencji. Osobny timer
  uzgodnienia nie anuluje obsługi rzeczywistej
  edycji; gotowość obejmuje odtworzenie, odblokowanie i publikację bazy.
- Powłoka wybiera gotowe źródło stanu właściwego pacjenta również na trasach
  bez własnego wskaźnika. Nagłówek i proxy korzystają z tego samego źródła.
  Usunięto narzucanie `_forceTransition` ukrytym ramkom bez ich referencji.
- `vilda_session_bridge.js` doładowuje wskaźnik na pozostałych stronach po
  modułach auth. Wskaźnik przejmuje tryb tylko do odczytu przed inicjalizacją;
  nie publikuje ani nie usuwa referencji i nie zatwierdza wspólnych edycji po
  zapisie karty. Sprawdzanie istnienia natywnego wskaźnika i klasy hosta
  zachowuje istniejące formularze oraz proxy powłoki.
- `vilda_data_import_export.js`: `readCurrentClcrCarrier` odczytuje i klonuje
  bieżący szkic, `preserveCurrentClcrInMainSession` zachowuje całą jego sekcję
  po scalaniu sesji głównej, a `currentClcrForSessionRestore` wybiera istniejący
  szkic wyłącznie przy odtwarzaniu sesji. Jawny import pacjenta i odtworzenie
  zapisanego rekordu zachowują dotychczasową drogę. Regresje producenta sesji,
  jawnego importu, starszego zapisu i odtworzenia wykonują rzeczywisty importer
  w `tests/unit/main-session-klirens-authority.test.mjs`.
- Importer zachowuje czytelny blok własności pól sesji: kopia świeżo wczytanego
  rekordu jest przypisana do operacji i konsumowana po udanym zapisie.
  Uzupełniane są tylko pola nieposiadane przez stronę; jawne puste wartości
  formularza nie są zastępowane. Blok zachowuje częściowe sekcje, historie,
  wrapper pokwitania i własne pola rozszerzeń. Brakujący PAL starszego rekordu
  korzysta z istniejących API; uzgodnienie po „Nowym pomiarze” obejmuje tylko
  wartość wytworzoną przez tę operację. Regresje:
  `tests/unit/main-session-owned-sections.test.mjs`.
- Reset DOB jawnego importu używa istniejącego `Bdob0`; odtworzenie sesji
  czyści własne skalary przy `null` lub pustym tekście, zachowując brakujące
  klucze starszego formatu i zero. Rzeczywisty moduł DOB oraz importer sprawdza
  `tests/unit/patient-load-dob-reset.test.mjs`.
- Projekcja SSI pomija dokładne ustawienia domyślne pustych kart Start oraz
  trzy techniczne pola rekordu sejfu. Działa symetrycznie na kopiach bieżącej
  sesji i starszej referencji; nie normalizuje PAL i nie zmienia zapisu.
  Regresje: `tests/unit/save-status-main-ui-defaults.test.mjs` oraz
  `tests/e2e/patient-chip-load-origin.spec.mjs` (DocPro → Start → F5).
- `restoreMainSessionClinicalFields` odtwarza obecne własne pola sekcji do
  istniejących kontrolek przed pierwszym zapisem sesji. Zachowuje settery i
  wartości domyślne istniejącego `restoreLoadedState`, bez wywoływania jego
  operacji wizyty i referencji. Osobne testy:
  `tests/unit/main-session-clinical-fields-restore.test.mjs`.
- Własność runtime historii odpowiada kontenerom edytorów oraz istniejącym
  API danych urodzeniowych/adnotacji, a nie samym globalnym `null`/`[]`.
  Regresje rzeczywistego kolektora:
  `tests/unit/main-session-runtime-placeholder.test.mjs`.
- `normalizeIncomingMainSessionHistory` pracuje wyłącznie na klonie świeżego
  rekordu. Używa istniejącego sanitizera obserwacji oraz materializuje brakujący
  widok podstawowy zgodnie z obecną regułą parowania profesjonalnego formularza;
  wymaga braku `growthBasic` lub własnego `data`, `zscore.resultsMode === true`,
  niepustych obserwacji zaawansowanych i skończonego wieku poniżej 18 lat.
  Nie zastępuje jawnie pustych ani niezależnych historii.
- `completeNativeCurrentVisitAge` i `headlessDobAgeWeeks` delegują do istniejących
  publicznych metod DOB. Bieżąca i historyczna wizyta zachowują swoje odrębne
  ścieżki; brakujących pól formularza nie zastępuje nowy wzór ani próg.
- SSI normalizuje na klonach dokładny pusty model BA, automatyczną dietę zgodnie
  z istniejącym kontraktem sejfu oraz indeks DOM równy pozycji obserwacji.
  Nie pomija historii podstawowej. Ręczna dieta, badanie BA i rzeczywista edycja
  pomiaru nadal zmieniają odcisk. Próby pickera Klirensu i istniejącego Restore:
  `tests/e2e/patient-chip-klirens-load-origin.spec.mjs`.
- Autosave sprawdza aktualność panelu przed ścieżką pustego formularza
  prowadzącą do `clearMainSession`. Jest to ten sam kontrakt co istniejąca
  odmowa zapisu przez adapter; sam adapter oraz jawny/globalny reset nie
  otrzymują nowej blokady. Regresja rzeczywistego importera, adaptera i protokołu:
  `tests/unit/main-session-clear-owner.test.mjs`.
- `prepareNewMeasurementBasicArchive` używa najnowszego modelu sesji i istniejącego
  `ensureCurrentMeasurementInHistory` na odłączonej kopii. Jego jednorazowy zapis
  po zwalidowanym wyborze New kończy się przed referencją SSI. Sprawdza także
  niezmienność podstawy transakcji, aby ponowienie po błędzie nie przywróciło
  historii wyczyszczonej w międzyczasie. Test produkcyjnego kolektora, archiwizacji
  i zdarzenia: `tests/unit/new-measurement-basic-archive.test.mjs`.
- `custom-fixes.js`: archiwum podstawowe aktualizuje `window.basicGrowthData`,
  czyli model czytany przez kolektor. Poprzedni alias `growthBasicData` nie był
  jego źródłem; zmianę ograniczono do tego bloku, bez ponownej minifikacji.

Szczegóły diagnozy i rozdzielenie obserwacji przeglądarkowych od deterministycznej
regresji wyścigu: `docs/PATIENT_CHIP_NAVIGATION_AUDIT.md`.

## Łatka P-CHIP-AKTUALIZACJA (2026-10-29)

Czytelne źródła nowych bloków znajdują się bezpośrednio w plikach wdrożeniowych;
nie minifikowano ponownie pozostałej treści. Przy odtwarzaniu z zewnętrznych
źródeł należy przenieść następujące funkcje i punkty wywołania:

- `ios26-ui.js`: `reloadForServiceWorkerUpdate(reason)` wybiera koordynator
  własnego hosta albo nadrzędnej powłoki; samodzielna strona zachowuje reload.
  Słuchacz `In` wywołuje go po zmianie istniejącego kontrolera, a funkcja
  zapasowego przeładowania `b` wewnątrz `zn` używa go po czasie oczekiwania.
  Pierwszy claim nadal kończy się przed przeładowaniem. Nieudane żądanie
  pozwala ponowić zapasowe przeładowanie.
- `vilda_shell.js`: `Su_canFlushForAppUpdate`, `Su_reloadForAppUpdate` i
  `Su_isAppUpdateReloadPending` oraz publiczne aliasy
  `reloadForAppUpdate`/`isAppUpdateReloadPending`. Istniejący `Gp_f(c)` zapisuje
  aktywny dokument przed tymczasową blokadą zapisów starych ramek.
  Osobne przygotowanie `Su_prepareForAppReload` służy też `host.pagehide`;
  `pageshow.persisted` resetuje blokadę przed dotychczasowym pokazaniem panelu.
  Nie dodano blokady w `beforeunload`, którą anulowana nawigacja zostawiałaby
  w działającej aplikacji.
- `vilda_panel_pacjent.js`: osobna ocena własności `ocenPacjenta` oraz
  tymczasowa blokada z pamięci rodzica. Własność pacjenta jest oceniana także
  podczas blokady i zachowuje dotychczasowe reguły po jej zdjęciu.
- `vilda_save_status_indicator.js`: `normalizeClcrStatusInputs` obsługuje
  osierocone domyślne pochodzenie czasu starego odcisku, bez zmiany payloadu
  ani utworzenia bieżącej referencji.

`patient-status-pwa-update-lifecycle.test.mjs` odczytuje rzeczywiste funkcje
kontrolera i watchdog z AST oraz wykonuje pełną powłokę i moduły zapisu.
Mała fixture `save-status-pre-823-duration.json` utrwala wynik starych wydanych
modułów wraz z SHA256; test migracji wykonuje obecny model czasu, serializer
i SSI. Zachowanie przeglądarki sprawdza `patient-status-pwa-update.spec.mjs`
z pełnym produkcyjnym service workerem.

## Łatki P-WYNIKI-BADAN — wynik badania ma jedno miejsce pełnej treści (2026-11-11)

Decyzja właściciela z 2026-11-11 (makieta https://claude.ai/artifact/YRYrYpHeZpy1EqT8ctwkDT). Opis działania: `docs/LAB_HISTORIA_WYNIKOW_PLAN.md`, „Uzupełnienie z wdrożenia 6.32”. Czytelne moduły: `vilda_lab_history.js` 1.4.0 (`isResultNote`, `recordedWarning`) i `vilda_lab_history_tab.js` 2.2.0 (opcje `focusNoteId`, `deleteNote`; klasy `.vilda-lab-hist-detail-actions`, `.vilda-lab-hist-delete-result` w `vilda_lab_history_tab.css`). W `vilda_auth_ui.js` czytelny blok `Wb*` stoi tuż przed `function Jo(t)` (w wycinku `function Lh3HasAssessment(` … `async function Xo(` czytanym przez testy), a w zminifikowanej części są punkty wpięcia:

```js
// blok przed Jo: WbJestWynikiem (VildaLabHistory.isResultNote), WbSkrot, WbWartosc, WbKomentarz, WbOstrzezenie,
// WbOtworzBadania, WbNotatkiNaglowek (Notatki), WbWynikPomiarowy, WbHistoriaGrupuj, WbHistoriaPigulka,
// WbHistoriaWyniki (Historia; krótki wiersz tylko dla wyniku z liczbą albo zapisaną oceną, wynik opisowy bez zmian)
// Xo (Notatki): „+ Dodaj notatkę” i „Edytuj” — onSaved: t._wbPoZapisie = t._wbStan || null; n()
// Xo: po filtrze ghPointId — WbNotatkiNaglowek(t, c, WbPrzed), t._wbStan = {ids, widoczne}, c bez WbJestWynikiem
//     (całość pod typeof — wycinek Xo w care-plan-auth-ui-boundary.test.mjs nie ma funkcji Wb*)
// $r:  }else if(t.type==="note"){if(t._wbWyniki)return WbHistoriaWyniki(t,a),a; …
// ot, ht (Xl): pigułka kategorii przez WbHistoriaPigulka(pigułka, f) — dopisek „N wyników” (pod typeof)
// Xl: po odnośniku P-BADANIA-TREND-HISTORIA — S = WbHistoriaGrupuj(S, id => mt({type:"note", noteId:id})) (pod typeof)
// se(): po rozstrzygnięciu CareFocus — focusNoteId wyniku → {activeTab:"lab", labFocusNoteId, focusNoteId:null}
// GdLabRender: render(…, {focusNoteId: r.labFocusNoteId (zużywany raz), deleteNote: ({note}) =>
//     CareDeleteCheckedNote(note, t, null, () => GdLabHost.isConnected && remReadCurrent(CareReadOwner)), …})
```

Bez modułu `VildaLabHistory` (stary zasób w pamięci podręcznej) `WbJestWynikiem` zwraca `false`, więc Notatki, Historia i linki działają jak przed zmianą. Edytor notatki (`CareOpenLegacyNoteEditor`) — od 2026-11-12 (P-WYNIKI-BADAN-EDYTOR) jedna zmiana: opis kotwicy „Notatka ogólna” to `x._wbOpis` (`x` — pole kategorii), odświeżany przez `WbOdswiezOpisOgolnej(x)` na końcu `Wt()` (zmiana szablonu) i w nasłuchu `change` pola kategorii; przy „wynik-badania” tekst `WbOpisOgolnegoWyniku`, inaczej dotychczasowy. Odcisk SHA treści edytora w `care-plan-auth-ui-boundary.test.mjs` odświeżony świadomie. Testy: `tests/unit/lab-result-notes-projection.test.mjs` (prawdziwy sejf, zgodność z widokiem Badań), e2e `tests/e2e/wyniki-badan-karta.spec.mjs`.

## Łatka P-GH-PROGRAM-ODBLOKUJ (`gh_therapy_monitor.js` 62 → 63, 2026-11-12)

Pole „Program terapeutyczny” (`#therProg`) w karcie leczenia GH/IGF-1 jest zablokowane, gdy monitor ma punkty leczenia (program wynika z punktu „Włączenie”). Odblokowanie stało na końcu funkcji rysującej listę punktów (`F` w artefakcie, `renderGHTherapyTable`): `else o.disabled=!1`. Przy pustej liście `F` kończy się wcześniej (wiersz „Brak zapisanych punktów leczenia.”), więc ta gałąź nie wykonywała się nigdy. Po „Wyczyść wszystkie pola” (`clearAllData` → `refreshGHTherapyMonitor()` = `D(); F()`), usunięciu ostatniego punktu albo wczytaniu pacjenta bez punktów GH pole zostawało zablokowane do przeładowania strony. Zmiana wprost w artefakcie, w gałęzi pustej listy przed `return`, z komentarzem `P-GH-PROGRAM-ODBLOKUJ`:

```js
// F(), gałąź Gpo().length === 0, po odświeżeniu lustra karty zaawansowanej (ue) i przed return:
try { const program = document.getElementById('therProg'); program && (program.disabled = false); } catch (e) { p('Zignorowany błąd…', e); }
```

Wartość programu, preparat, dawki i obliczenia bez zmian; blokada przy istniejących punktach i przy edycji punktu (`O`) bez zmian. Test: e2e `tests/e2e/gh-program-odblokowanie.spec.mjs` (DocPro: punkt SNP → pole zablokowane → „Wyczyść wszystkie pola” albo usunięcie ostatniego punktu → pole odblokowane).

## Łatka P-KLIRENS-WYCZYSC (2026-11-12, decyzja właściciela)

Przycisk Klirensu `#clearBtn` jest wspólnym sygnałem dla kilkudziesięciu modułów obliczeń. Każdy z nich na jego kliknięciu czyści własne pola i przywraca zachowany kontekst wzoru (`event.clcrPreserved*`). Te listenery zostają bez zmian. Zmiana rozdziela dwa tryby tego samego zdarzenia:

- **zwykłe kliknięcie** (myszą lub klawiaturą) to „Wyczyść dane Klirensu”: czyści badanie i wynik, a pacjent i wzór zostają;
- **pełne czyszczenie pacjenta** niesie znacznik zdarzenia `event.clcrClearPatient === true`. Nadaje go wyłącznie `Cm_clearPatientClick` w `vilda_chrome.js`: menu boczne po decyzji strażnika i echo „clear-all” z innej ramki powłoki. Zdarzenie to syntetyczny `MouseEvent` z realmu ramki.

Czytelne zmiany:
- `inline_kalkulator_klirens_04.js`: listener `#clearBtn` woła `resetApp(false, { keepPatient: !clearPatient })`. Przy pełnym czyszczeniu `clcrResetPatientMemory()` zeruje dane globalne przed `resetApp`, a `clcrResetPatientMemory(true)` czyści moduły po nim (`VildaBoneAge.clear`, `resetState` GH/IGF i SGA), gdy pola są już puste. Po `keepPatient` jest sygnał `VildaSaveStatusIndicator.notifyExternalChange()`, bo wskaźnik pomija programowe zdarzenia pól. `resetApp(e, options)`: `keepPatient` zachowuje `CLCR_PATIENT_IDENTITY_IDS` (pola `#patientSet`), wzór, wersję i kartę poprzedniego wyniku. Wartości wracają dokładnie, także puste. Pozostałe pola, w tym fakty pomiaru, czyści dotychczasowy reset i reguły poszczególnych wzorów.
- `clcr_ui_workflow.js`:
  - bez znacznika pełnego czyszczenia listener `#clearBtn` zawsze przywraca wyczyszczony wzór (`selectFormula(..., { guide:false })`); przy pełnym czyszczeniu zostaje dotychczasowa lista wzorów;
  - `ClcrVisitSave` na kliknięciu `#clearBtn` zdejmuje blokadę pomiaru sprzed zmiany pacjenta, gdy nie ma już wartości pomiaru (ta sama reguła co w `refresh()`; dotąd zdejmowało ją dopiero pełne czyszczenie);
  - `measurementInputControls()` pomija `ktvUrrDurationMinutes`. To tylko widok URR pola `ktvDurationMinutes` (`proxyField` w `clcr_ktv_ui.js`) i po zapisie eKt/V dawało fałszywe „niezapisane obliczenie”, także przy wczytywaniu pacjenta.
- `vilda_unsaved_guard.js`: `VildaGuardRunDecision` ma opcję `clcrOnly` (pyta tylko o niezapisane obliczenie Klirensu, bez zapisu danych pacjenta, tekst z `VildaKlirensGuardCopy(reason, false)`). Przechwycenie `#clearBtn` w Klirensie: znacznik pełnego czyszczenia lub obejście `__vugClearBypass` → przepuść. Kliknięcie nie z ręki użytkownika (`isTrusted === false`), gość lub zamknięty sejf → przepuść bez okna. Niezapisane obliczenie (`VildaKlirensGuardHasPending`) → okno; po „Odrzuć obliczenie i wyczyść” kliknięcie jest ponawiane z obejściem.
- `vilda_chrome.js`: `Cm_clearPatientClick(button)`; `Cm_clearContext` wymaga strażnika także w Klirensie. W Klirensie warunkiem widoczności jest formularz `#clcrForm`, a nie przycisk na stronie, bo workflow chowa przycisk, gdy nie ma wybranego obliczenia, a menu i tak czyści pacjenta (jak na Starcie przy pustym formularzu); `Cm_clearCurrent` zawsze woła `guard.run({reason:"clear"})`. Echo powłoki (`jt`): odbiorca czyści przez `Cm_clearPatientClick`; nadawca pomija `#clearBtn` bez znacznika.
- `kalkulator-klirens.html`, `clcr_tmp_gfr_ui.js`, `clcr_uag_ui.js`: etykieta i odwołania w komunikatach „Wyczyść dane Klirensu”.

Łatki w artefaktach zminifikowanych (każda z komentarzem `P-KLIRENS-WYCZYSC`; warunek `e==="clearBtn"&&!(ev&&ev.clcrClearPatient===!0)` dotyczy tylko `#clearBtn`, który istnieje wyłącznie w Klirensie):

```js
// vilda_persist_runtime.js, fe(e,t) — listener z fazą przechwytywania:
o.addEventListener("click", function (ev) { if (t === "modules") { …; return }
  if (e === "clearBtn" && !(ev && ev.clcrClearPatient === true)) return;   // bez clearUserState
  ht("app.attachClear:" + e) }, true)

// vilda_data_import_export.js, $e(e,t) — czyszczenie sesji głównej:
a.addEventListener("click", ev => { if (e === "clearBtn" && !(ev && ev.clcrClearPatient === true)) return; re(t) }, true)
// vilda_data_import_export.js, init — przyciski wczytaj/zapisz po czyszczeniu:
C.addEventListener("click", function (ev) { if (!(ev && ev.clcrClearPatient === true)) return; … })

// userData.js — czyszczenie pól tożsamości:
r.addEventListener("click", function (ev) { if (e === "clearBtn" && !(ev && ev.clcrClearPatient === true)) return; U() })

// custom-fixes.js — rozgłoszenie lustra pól z clear:true:
var k = b && b.closest && b.closest("#clearAllDataBtn, #clearBtn");
if (!k || k.id === "clearBtn" && o.clcrClearPatient !== true) return; F(true)

// inline_kalkulator_klirens_07.js, listener #clearBtn — wczytany rekord do porównania:
if (event.clcrClearPatient !== true); else /* resetLoadedComparisonUiResidue() albo lastLoadedData = null */
```

Start i DocPro (`#clearAllDataBtn`) bez zmian. Testy: e2e `tests/e2e/klirens-wyczysc-zakres.spec.mjs`, `tests/e2e/sidebar-clear.spec.mjs` (test menu Klirensu).

## Łatka LAB-PAKIETY PR1 — preferencja `labPackageSettings` (`vilda_persistence_adapter.js`, 2026-11-12)

Pakiet badań (`vilda_lab_packages.js`, czytelne źródło) pamięta na urządzeniu jednostki wybrane przy ostatnim zapisie. Adapter przyjmuje tylko klucze z własnego rejestru, więc zminifikowany `vilda_persistence_adapter.js` dostał jeden nowy klucz w trzech miejscach rejestru, tuż za `LAB_ASSAY_PROFILES` (ten sam zakres i klasa):

```js
// MODULE_KEYS (s)
LAB_ASSAY_PROFILES:"labAssayProfiles",LAB_PACKAGE_SETTINGS:"labPackageSettings"
// MODULE_KEY_META (I)
[s.LAB_PACKAGE_SETTINGS]:Object.freeze({scope:"laboratory",kind:"preference",storage:"local-persistent"})
// aliasy nazw (x)
LAB_PACKAGE_SETTINGS:s.LAB_PACKAGE_SETTINGS,labPackageSettings:s.LAB_PACKAGE_SETTINGS
```

Klasa `local-persistent`: preferencja urządzenia, bez synchronizacji z kontem i bez danych pacjenta. Odczyt i zapis, wersja adaptera (`1.7.2`) i pozostałe klucze bez zmian. Test: `tests/unit/lab-pakiety.test.mjs` („klucz jest zarejestrowany w adapterze…”, zapis i odczyt przez prawdziwy adapter).

## Łatka LAB-PAKIETY PR4 — preferencja `labCustomPackages` (`vilda_persistence_adapter.js`, 2026-11-13)

Kreator pakietów (`vilda_lab_packages.js`, czytelne źródło) zapisuje własne pakiety lekarza na koncie. Zminifikowany `vilda_persistence_adapter.js` dostał drugi klucz laboratoryjny w tych samych trzech miejscach rejestru, tuż za `LAB_PACKAGE_SETTINGS`:

```js
// MODULE_KEYS (s)
LAB_PACKAGE_SETTINGS:"labPackageSettings",LAB_CUSTOM_PACKAGES:"labCustomPackages"
// MODULE_KEY_META (I)
[s.LAB_CUSTOM_PACKAGES]:Object.freeze({scope:"laboratory",kind:"preference",storage:"cloud-synced"})
// aliasy nazw (x)
LAB_CUSTOM_PACKAGES:s.LAB_CUSTOM_PACKAGES,labCustomPackages:s.LAB_CUSTOM_PACKAGES
```

Klasa `cloud-synced`: adapter po zapisie zawiadamia sejf (`onPreferenceWrite`), który trzyma wartość w preferencjach konta i wysyła ją w synchronizacji; z drugiej strony sejf wpisuje nowszą wartość przez `applyPreferenceFromCloud`. Żadna z tych dróg nie została zmieniona — klucz korzysta z istniejącego mechanizmu, a `vilda_vault.js` jest nietknięty. Wartość to lista pakietów (nazwa i identyfikatory badań), bez danych pacjenta. Wersja adaptera (`1.7.2`), odczyt, zapis i pozostałe klucze bez zmian. Test: `tests/unit/lab-pakiety-kreator.test.mjs` („klucz jest zarejestrowany w adapterze jako preferencja konta”, zapis i odczyt przez prawdziwy adapter, przejście między dwoma urządzeniami jednego konta przez prawdziwy sejf).

## Łatka LAB-PAKIETY PR5 — osobna kopia preferencji dla każdego konta (`vilda_persistence_adapter.js`, 2026-11-13)

Polecenie właściciela: każde konto widzi tylko swoje pakiety badań. Adapter trzymał kopię tej preferencji pod jednym kluczem dla całego urządzenia. Zminifikowany `vilda_persistence_adapter.js` dostał cechę `perUser` w rejestrze i wybór klucza magazynu dla takiej preferencji:

```js
// MODULE_KEY_META (I): cecha perUser
[s.LAB_CUSTOM_PACKAGES]:Object.freeze({scope:"laboratory",kind:"preference",storage:"cloud-synced",perUser:!0})

// przed readModuleRaw (q): konto i klucz magazynu
function Bpu(){try{const e=i.VildaVault,t=e&&typeof e.getCurrentUser=="function"?e.getCurrentUser():null;
  if(t&&t.userId)return String(t.userId);
  const r=i.sessionStorage?i.sessionStorage.getItem("vilda-vault-session-v2"):null,n=r?JSON.parse(r):null;
  return n&&typeof n.userId=="string"?n.userId:""}catch(e){return""}}
function Bpk(e,t){if(!t||t.perUser!==!0)return e;const r=Bpu();return r?e+"::"+r:""}
```

`Bpk(klucz, meta)` zastępuje sam klucz w sześciu wywołaniach magazynu: `readModuleRaw` (`q`), `writeModuleRaw` (`ee`), `readModuleJSON` (`te`), `writeModuleJSON` (`re`), `applyPreferenceFromCloud` (`De`) i `removeModuleKey` (`Be`). Dla preferencji bez `perUser` zwraca klucz bez zmian, więc pozostałe klucze czytają i piszą dokładnie jak dotąd. Pusty wynik (brak zalogowanego konta) trafia w istniejącą obsługę pustego klucza: odczyt daje wartość domyślną, zapis zwraca `false`.

Konto: użytkownik odblokowanego sejfu (`VildaVault.getCurrentUser()`), a w ramce, w której sejf jeszcze się nie załadował — `userId` z zapisu sesji karty `vilda-vault-session-v2` (ten sam zapis, po którym `vilda_session_bridge.js` poznaje zalogowanie; sejf usuwa go przy wylogowaniu). Hak `onPreferenceWrite` i `applyPreferenceFromCloud` dalej posługują się nazwą preferencji — sejf i format synchronizacji są bez zmian, `vilda_vault.js` nietknięty. `clearModuleState` nie usuwa kopii kont. Wersja adaptera (`1.7.2`) bez zmian. Testy: `tests/unit/lab-pakiety-kreator.test.mjs` („każde konto widzi tylko swoje pakiety”).


## Łatka P-USTAWIENIA-KONTA — pozostałe ustawienia konta osobno dla każdego konta (`vilda_persistence_adapter.js`, 2026-11-13)

Polecenie właściciela (po LAB-PAKIETY PR5): pozostałych 15 preferencji synchronizowanych z kontem ma mieć na urządzeniu osobną kopię dla każdego konta, tak jak pakiety badań. Wszystkie czyta i zapisuje wyłącznie adapter (`readPreference*`, `writePreference*`, `readModuleRaw`, `writeModuleRaw`), więc zmiana jest w jednym pliku. Łatka rozszerza łatkę PR5.

**Rejestr (`MODULE_KEY_META`).** Każda preferencja `cloud-synced` ma `perUser:!0`. Dwie dodatkowe cechy:

| Cecha | Znaczenie | Klucze |
|---|---|---|
| `guest:!0`, `seed:"copy"` | ustawienie widoku: bez konta czyta i pisze kopię urządzenia (sam klucz, jak dotąd); konto przejmuje kopię dotychczasowej wartości urządzenia | `palSmoothPasses`, `palPdfLayout`, `cardVisibility`, `cardCollapseState`, `publicationCharts`, `centileChartLineStyles`, `centileShowHeightLabel`, `centileShowWeightLabel`, `centileShowBandReference`, `ghTherapyViewMode`, `remindersCollapsedCategories`, `remindersOverdueCollapsed` |
| `seed:"single"` (bez `guest`) | klucz z danymi konta: bez konta nie ma odczytu ani zapisu; dotychczasowa wspólna kopia przechodzi na konto tylko wtedy, gdy na urządzeniu jest jedno konto, i znika z kopii urządzenia | `advHistoryCollapsed` (mapa po identyfikatorach pacjentów), `remindersLastShownDate`, `dietRecommendationsRecentMythsV1` |
| sam `perUser` | bez gościa i bez przejęcia w adapterze — starą kopię rozstrzyga sejf (`vilda_lab_packages.js`, `adoptLegacy`) | `labCustomPackages` |

**Kod (czytelny odpowiednik fragmentu przed `readModuleRaw`).**

```js
const Bpm = "vilda-pref-konta-v1::";            // znacznik: konto przejęło ustawienia urządzenia
let Bpb = null, Bpo = null;                      // przejęcie w toku; sejf, u którego zapisano onUnlock
function Bpu() { /* konto: VildaVault.getCurrentUser().userId, a przed załadowaniem sejfu
                    userId z zapisu sesji karty vilda-vault-session-v2; brak konta → "" */ }
// Klucz zapisu: konto → "<klucz>::<userId>"; bez konta kopia urządzenia tylko dla guest, inaczej "".
function Bpk(key, meta) {
  if (!meta || meta.perUser !== true) return key;
  const uid = Bpu();
  return uid ? key + "::" + uid : meta.guest === true ? key : "";
}
// Klucz odczytu: jak Bpk, ale konto bez własnej kopii, które jeszcze nie przejęło ustawień urządzenia,
// czyta kopię urządzenia (nic się nie zeruje). Nie dotyczy sesji jednorazowej (D).
function Bpr(key, meta) {
  const own = Bpk(key, meta);
  if (!meta || !meta.seed || !own || own === key) return own;
  const ls = T("local"), uid = Bpu();
  if (ls && uid && ls.getItem(own) == null && !ls.getItem(Bpm + uid)) {
    Bpa();                                        // sejf odblokowany → przejęcie rusza przy pierwszym odczycie
    if (!D && ls.getItem(key) != null) return key;   // sesja jednorazowa nie sięga po kopię urządzenia
  }
  return own;
}
// Przejęcie: raz na konto, po odblokowaniu sejfu. Zwraca Promise<boolean> (wewnętrznie).
function Bpa() {
  // rejestruje VildaVault.onUnlock(Bpa); bez odblokowanego sejfu albo ze znacznikiem → false
  // n = (await VildaVault.listUsers()).length; konto zmienione w trakcie → false, bez zapisu
  // dla każdego klucza perUser z seed, którego kopia urządzenia istnieje (pomijane w sesji jednorazowej):
  //   seed "copy"  albo n === 1  → gdy konto nie ma własnej kopii: kopia urządzenia → kopia konta
  //   seed "single"              → kopia urządzenia jest usuwana
  // na końcu znacznik Bpm + userId = "1"
}
// zdarzenia dokumentu vilda:auth-loaded, vilda:session-changed, vilda:auth-state-settled → Bpa
```

`Bpr` zastępuje `Bpk` w dwóch odczytach (`readModuleRaw` — `q`, `readModuleJSON` — `te`); zapisy, `applyPreferenceFromCloud`, `removeModuleKey` i `clearModuleState` (`ne`) używają `Bpk`. Publiczne API adaptera jest bez zmian: końcówka pliku od `function le(e){` (czyszczenie danych i eksport API) musi zostać bajt w bajt taka jak w wersji bazowej — pilnuje tego `tests/e2e/header-patient-status-offline.spec.mjs` — więc przejęcie nie ma osobnej funkcji publicznej; rusza samo (`onUnlock` sejfu, zdarzenia sesji, pierwszy odczyt). Preferencje `local-persistent`, dane formularza i dane pacjenta czytają i piszą jak dotąd. Wersja adaptera (`1.7.2`) bez zmian; `vilda_vault.js` nietknięty — hak `onPreferenceWrite` i `applyPreferenceFromCloud` dalej posługują się nazwą preferencji.

Skutki, o których warto pamiętać:

- Przejęcie jest kopią na urządzeniu: niczego nie dopisuje do konta w sejfie ani do synchronizacji.
- Po przejęciu konto czyta już tylko własne kopie; późniejsza zmiana gościa go nie dotyczy, a zmiana konta nie zmienia kopii urządzenia (gość widzi ustawienia urządzenia z chwili aktualizacji i własne późniejsze zmiany).
- Nowe konto założone później zaczyna od ustawień urządzenia (gościa), nie od ustawień innego konta.
- Na urządzeniu, na którym przed aktualizacją logowało się kilka kont, zwinięcia historii pacjentów i data pokazania przypomnień zaczynają od nowa (wspólnej kopii nie da się przypisać).
- Kopie usuniętego konta zostają w pamięci przeglądarki jako nieużywane klucze.

Testy: `tests/unit/ustawienia-konta-na-urzadzeniu.test.mjs` (prawdziwy adapter i sejf: rejestr, gość, przejęcie, dwa konta, sesja jednorazowa, synchronizacja między urządzeniami), e2e `tests/e2e/ustawienia-konta.spec.mjs` (gość, lekarz A, lekarz B i trzecie konto w jednej przeglądarce: „Widoczność kart” w Ustawieniach i jej skutek na stronie głównej).

## Łatka P-BADANIA-WEJSCIE — jedna droga dodawania wyników (`vilda_auth_ui.js`, `vilda_terminarz.js`, 2026-11-15, decyzja właściciela)

Opis działania: `docs/LAB_HISTORIA_WYNIKOW_PLAN.md`, decyzja 6.34 i „Uzupełnienie z wdrożenia 6.34”; `docs/clinical/ALGORITHMS.md`, „LAB-HISTORIA 6.34”. Czytelny moduł: `vilda_lab_history_tab.js` 2.5.0. Poniżej czytelne bloki wstawione do artefaktów, bez ponownej minifikacji.

```js
// vilda_auth_ui.js, w se() przed GdLabHost — jedna droga wczytania pacjenta z karty
var BdWczytajPacjenta = function (BdZastosuj, BdPo) { /* dotychczasowa obsługa „Wczytaj tego pacjenta”, 1:1:
  patientLoadCapture(t) → wo(t, nazwa, Lt) → o.getPatient(t) → patientLoadRun(…, apply, publish);
  apply = BdZastosuj(value, t); publish: vilda:patient-loaded, $t(), a na końcu BdPo() */ };
var BdZastosujNaStronie = function (dane) { applyLoadedData(dane); /* + odświeżenie chipa w ramce i w powłoce */ };
var BdLabWczytaj = typeof i.applyLoadedData == 'function'
  ? function (cel) { BdWczytajPacjenta(typeof a == 'function' ? a : BdZastosujNaStronie,
      function () { BdPrzejdzPoWczytaniu(t, cel && cel.href || null); }); }
  : null;
// przycisk karty:  onclick: function () { BdWczytajPacjenta(a, null) }
// GdLabRender:     render(…, { …, loadPatient: BdLabWczytaj })

// vilda_auth_ui.js, przed patientLoadCapture — przejście do przelicznika po wczytaniu
BdPrzejdzPoWczytaniu(patientId, href)   // bilet {patientId, href, okno, wczytano, od}; pierwsze sprawdzenie po 80 ms
BdPrzejscieSprawdz(bilet)               // co 150 ms: inny pacjent → koniec; #vildaLoadChoiceModal → czekaj;
                                        // getPatientLoadPresentation() loading → czekaj (limit 15 s);
                                        // okno było i vildaLoadChoiceV1 ∉ {new, restore} → koniec (rezygnacja);
                                        // BdSesjaZgodna() → BdOtworzPrzelicznik(href); inaczej czekaj (limit 6 s)
BdSesjaZgodna()                         // readShared().age/ageMonths === wartości pól #age/#ageMonths
BdSesjaOdswiez()                        // raz, po 3,4 s od wczytania i po pauzie autozapisu: change na #age
BdOtworzPrzelicznik(href)               // powłoka: VildaShell.navigate('lab', true[, href]); inaczej location.assign

// vilda_auth_ui.js, w ga(): szablon „Wynik badania” tylko tam, gdzie edytor otwarto z nim
S = [none, med-start, med-change, med-stop];  w === 'lab' && S.push({ value: 'lab', label: 'Wynik badania' });

// vilda_terminarz.js, za wyborem szablonu z zapisanego wpisu (de = #tzNtTpl)
(function () { if (!de || de.value === 'lab') return; /* usuń option[value="lab"] */ })();
```

**Dlaczego przejście czeka na sesję wspólną.** Przelicznik czyta pacjenta z sesji wspólnej (`VildaSession.getPatient()`, klucze `age` i `ageMonths` najwyższego poziomu). Dopisuje je `userData.js` przy zdarzeniu `input`/`change` pól pacjenta, ale nie podczas pauzy autozapisu — a na nią przypadają zdarzenia z wczytania i z „Nowy pomiar”. Zapis następuje, gdy lustro pól w `custom-fixes.js` (`F`) 3,2 s po `vilda:patient-loaded` ponowi `change`. Przejście wcześniej otwierało przelicznik bez wieku. Odtworzenie zapisu („Odtwórz zapisany stan”) wpisuje wiek od razu, więc tam czekania nie ma.

**Znany błąd aplikacji, poza tą łatką — naprawiony 2026-11-15 przez P-WIEK-NOWY-POMIAR (niżej); obejście `BdSesjaOdswiez` usunięte, opis zostaje jako historia** (potwierdzony sondą na `audyt` `28ee1c3e` i na `743dba9a`): w powłoce przy drugim i kolejnym pacjencie wczytanym w tej samej karcie przeglądarki lustro nie ponawia `change` po „Nowy pomiar”, więc wiek nie trafia do sesji wspólnej, dopóki lekarz nie zmieni pola pacjenta; ręczne przejście do Jednostek lab. w ciągu ok. 3,2 s po „Nowy pomiar” ma ten sam skutek także przy pierwszym pacjencie. Droga z zakładki „Badania” obchodzi to jednym zdarzeniem `change` na `#age` (`BdSesjaOdswiez`) — tym samym, które wysyła lustro, w tej samej chwili (po 3,4 s od wczytania); wysłane wcześniej (ok. 1 s po wyborze) w jednym z trzech przebiegów sondy oznaczało pacjenta jako zmienionego, po 3,4 s w sześciu z sześciu nie. Po naprawie przyczyny obejście można usunąć; samo czekanie (`BdSesjaZgodna`) może zostać.

**Granice.** Przycisk „Wczytaj tego pacjenta” działa bez zmian (to samo ciało funkcji, `BdPo = null`). Karta otwarta bez funkcji listy (chip, wyszukiwarka, Terminarz) nadal nie ma tego przycisku; zakładka „Badania” wczytuje wtedy przez `applyLoadedData` — tak jak listy pacjentów w `vilda_chrome.js` i `custom-fixes.js`. Na stronie bez `applyLoadedData` zakładka dostaje `loadPatient: null`. Nic poza zdarzeniem `change` nie zapisuje danych; sejf, synchronizacja i eksport bez zmian. Testy: `tests/unit/lab-history-tab.test.mjs`, `tests/unit/badania-przejscie-po-wczytaniu.test.mjs` (wycinek produkcyjnego bloku przejścia), `tests/unit/auth-patient-load-authority.test.mjs` (wycinek `BdWczytajPacjenta`), `tests/unit/care-plan-auth-ui-boundary.test.mjs` (odcisk treści edytora odświeżony świadomie), e2e `tests/e2e/badania-wczytaj-i-dodaj.spec.mjs`, `tests/e2e/badania-wczytaj-i-dodaj-mobile.spec.mjs`, `tests/e2e/wyniki-badan-karta.spec.mjs`, `tests/e2e/karta-pacjenta-porzadki.spec.mjs`, `tests/e2e/lab-snapshot.spec.mjs`.

## Łatka P-WIEK-NOWY-POMIAR — „Nowy pomiar” zapisuje pola wizyty do sesji od razu (`custom-fixes.js`, `vilda_auth_ui.js`, `przelicznik-jednostek.html`, 2026-11-15, decyzja właściciela)

Opis działania i przypadki: `docs/clinical/ALGORITHMS.md`, „P-WIEK-NOWY-POMIAR”. Czytelne bloki, bez ponownej minifikacji.

```js
// custom-fixes.js — przed finishLoadChoicePresentation
function publishNewVisitFields() {
  // VildaPersistence.updateShared((shared, persisted) => { dla age, ageMonths, weight, height:
  //   shared[id] = String(pole.value); gdy persisted.byId ma już ten klucz — także byId[id] }, { force: true })
}
// obsługa #vildaLcmNew:  …; L(), p();  publishNewVisitFields();  …; dispatch vilda:load-choice-applied

// vilda_auth_ui.js — blok przejścia po wczytaniu (P-BADANIA-WEJSCIE): usunięte BdSesjaOdswiez i BD_PRZEJSCIE_LUSTRO_MS;
// BD_PRZEJSCIE_SESJA_MS 6 s → 3 s; BdSesjaZgodna zostaje jako strażnik.

// przelicznik-jednostek.html — przed readPatientFromShared
function readLoadedPatientAge() { /* tylko dla wczytanego pacjenta: wiek wizyty (VildaPubertyAssessmentContext albo
  sesja formularza z visit.patientId tego pacjenta), inaczej wiek z daty urodzenia na dziś (packageAgeAt) */ }
// readPatientFromShared: wiek z sesji wspólnej ma pierwszeństwo; bez niego readLoadedPatientAge(); wynik niesie ageSource
// getEffectivePatient / getPackagePatient: p._age_missing; describePatient: „brak wieku”; buildClinicalHint: AGE_MISSING_HINT
```

**Przyczyna, ustalona sondami na kodzie produkcyjnym.** Pola pacjenta w sesji wspólnej (`age`, `ageMonths`, `weight`, `height` na najwyższym poziomie) zapisuje `userData.js` przy zdarzeniu `input`/`change` tych pól — ale nie podczas pauzy autozapisu. Po wczytaniu z listy sesja wspólna dostaje nazwisko i płeć; pola wizyty dopisuje dopiero wybór: „Odtwórz zapisany stan” synchronicznie (odtworzenie zapisuje sesję), a „Nowy pomiar” nie zapisywał nic — jego zdarzenia (`L`) przypadają na pauzę. Zapis następował, gdy lustro pól (`F`) 3,2 s po `vilda:patient-loaded` ponawiało `change`.

**Dlaczego przy drugim pacjencie w powłoce lustro nie startuje.** `F` jest wołane na `vilda:patient-loaded`, zanim inny nasłuch `custom-fixes.js` wpisze nowy identyfikator do `vildaCurrentPatientId`. W tej chwili sesja wskazuje jeszcze poprzedniego pacjenta, więc `VildaPanelPacjent.nieaktualny()` jest prawdą, `captureMirrorWriter()` zwraca `null`, a `F` kasuje timery i kończy — bez paczek 180/1000/2600 ms i bez ponowienia po 3,2 s. Przy pierwszym pacjencie w karcie identyfikatora jeszcze nie ma, panel nie jest „nieaktualny” i lustro działa. Lustra **nie zmieniono**: po tej łatce nie ma znanego skutku jego braku (pola wizyty zapisuje wybór, a DocPro i Klirens przejmują pacjenta z sesji formularza — sprawdzone sondą dla obu wyborów), a włączenie paczek dla kolejnych pacjentów zmieniłoby zachowanie między ramkami, na którym opierają się testy przejęcia pacjenta. To osobna decyzja.

**Skutki uboczne sprawdzone.** Zapis do sesji w „Nowy pomiar” nie zmienia stanu wskaźnika zapisu („zapisane” w sondzie i w `tests/e2e/wiek-po-nowym-pomiarze.spec.mjs`; `tests/e2e/patient-chip-navigation.spec.mjs` bez zmian). `force: true` jak w `syncSharedUserDataFromLoadedData`: zapis jest częścią wczytania. Przelicznik niczego nie zapisuje — tylko czyta wiek z dodatkowych źródeł.

**Poza łatką (zgłoszone osobno).** Na stronie samodzielnej pakiet badań nie zna daty urodzenia pacjenta bez znacznika oceny pokwitania (`readPubertyPatientContext` czyta ją z kontekstu oceny albo z `shared.dobISO`, a jest w sesji formularza), więc przy dacie pobrania wstecz zostaje w trybie „bez daty urodzenia”. W powłoce działa.

## Łatka P-OCZEKUJACE-WYNIKI — oczekujący wynik przez Jednostki lab. (`lab_pin_result.js`, 2026-11-15, decyzje właściciela)

Opis działania i przypadki: `docs/clinical/ALGORITHMS.md`, „LAB-HISTORIA 6.35”. Zmiany w czytelnych źródłach (`vilda_lab_history.js` 1.5.0 — `pendingItem`; `vilda_lab_history_tab.js` 2.6.0; `vilda_lab_packages.js` — `drawPending`, `closePending`; pasek `#labPendingStrip` w `przelicznik-jednostek.html`; style w `inline_przelicznik_jednostek_00.css` i `vilda_lab_history_tab.css`) nie wymagają opisu łatki. Łatką jest tylko zminifikowana część `lab_pin_result.js` — trzy podmiany dokładnych ciągów, bez ponownej minifikacji:

```js
// 1. budowa okna (funkcja V): znacznik po podglądach oceny i zakresu
//    było:  RrPinRange(t,o),s.addEventListener("click",…),…,u("labPinSave").addEventListener("click",function(){A(t,e,i)})}}
//    jest:  RrPinRange(t,o);var OwChoice=OwPinChoice(t,o);s.addEventListener("click",…),…,…function(){A(t,e,i,OwChoice)})}}
// 2. nagłówek funkcji zapisu:  function A(t,e,n){…  →  function A(t,e,n,OwChoice){…
// 3. po zapisaniu wyniku:  await r.savePatientNote(p),g();  +
//    if(OwChoice&&a.VildaLabPendingResult&&typeof a.VildaLabPendingResult.commit=="function")try{await a.VildaLabPendingResult.commit(OwChoice,r)}catch{}
```

Czytelne dodatki w tym samym pliku: `OwPinChoice(result, host)` (przed blokiem „PR3: modal shows…”) rysuje znacznik nad datą badania przez `VildaLabPendingResult.choice`; na końcu pliku drugi moduł (własne IIFE) `window.VildaLabPendingResult` — podpięty wpis, pasek, znacznik, zamknięcie i cofnięcie.

**Dlaczego moduł jest w pliku okna przypięcia, a nie w osobnym pliku.** Nowy plik to dodatkowe żądanie przy instalacji aplikacji (budżet żądań service workera, `FRESH_STATIC_ALIAS_PATHS`); ten sam wzorzec co `VildaResultDetailsDialog` w `vilda_lab_result_chart.js` i pakiet badań w jednym pliku.

**Dlaczego wywołanie zamknięcia jest wewnątrz funkcji zapisu `A`.** Testy `search-note-producers`, `lab-snapshot-ui` i `lab-testosterone-snapshot-vault` uruchamiają wycinek `async function A(` … `function I(){` z wolnymi zmiennymi `a, u, T, D, g, h`. Funkcja musi więc zostać samodzielna: bez znacznika (`OwChoice` niezdefiniowane) działa dokładnie jak dotąd, a zapisywana notatka wyniku nie zmienia postaci.

**Granice.** Sejf bez zmian: zamknięcie to istniejące `completePatientNote` / `uncompletePatientNote`, opis słowny — istniejące `saveReminderOutcome` (action „result”), odczyt — `getPatientNote`. Edytor karty (`vilda_auth_ui.js`) i Terminarz bez zmian; zakładka przestała otwierać edytor z szablonem „Wynik badania” przy oczekującym wyniku, więc szablon jest osiągalny tylko przez edycję zapisanego wyniku. W ramce powłoki cel przychodzi zdarzeniem `vilda:shell-navigate-target` (jak `?badanie=` i `?pakiet=`); adres strony samodzielnej traci `oczekujacy` po odpięciu albo zamknięciu (`history.replaceState`), żeby odświeżenie nie podpinało wpisu ponownie.

**Etap 2 (LAB-HISTORIA 6.36, 2026-11-15) — bez nowej łatki.** Lista oczekujących wyników przy wyniku wpisanym bez wejścia z „Badań” zmienia tylko czytelne źródła: drugi moduł `lab_pin_result.js` (`VildaLabPendingResult` 1.1.0 — `listChoice`, `listDefault`, `listVisible`, `listPending`, nasłuch `onPatientNoteChanged`), `vilda_lab_history.js` 1.6.0 (`pendingItems`), `vilda_lab_packages.js` (`drawPending`) i style w `inline_przelicznik_jednostek_00.css`. Trzy podmiany w zminifikowanej części `lab_pin_result.js` zostają bez zmian: `OwPinChoice` woła to samo `choice`, a `A` to samo `commit`. Sejf nadal bez zmian — dochodzi tylko odczyt `listPatientNotesForPatient`.

**Znalezione przy okazji, bez zmiany.** „Dodaj wynik do kartoteki” w Przypomnieniach nie podaje sejfowi nazwy badania, więc dla wpisu „Wynik: Biopsja…” (Terminarz po procedurze) wynik opisowy dostaje tytuł „Wynik: Wynik: Biopsja…”. „Opisz wynik” w zakładce „Badania” podaje nazwę bez prefiksu. Do decyzji właściciela, czy wyrównać Przypomnienia.

## Łatka P-KLIRENS-NOTATKI — wynik Klirensu poza Notatkami (`vilda_auth_ui.js`, 2026-11-15, decyzja właściciela)

Opis działania i przypadki: `docs/clinical/ALGORITHMS.md`, „LAB-HISTORIA 6.37”; `docs/clinical/KLIRENS_NOTES.md`. Zmiany w czytelnych źródłach (`vilda_lab_history.js` — `isClcrResultNote`; `vilda_lab_history_tab.js` 2.7.0 — `focusRequested` dla zapisów Klirensu) nie wymagają opisu łatki. W `vilda_auth_ui.js` zmienia się czytelny blok P-WYNIKI-BADAN i dwa dokładne ciągi w części zminifikowanej, bez ponownej minifikacji:

```js
// Czytelny blok P-WYNIKI-BADAN: dwa nowe predykaty po WbJestWynikiem
function WbJestKlirensem(note) { /* VildaLabHistory.isClcrResultNote, błąd → false */ }
function WbWBadaniach(note) { return WbJestWynikiem(note) || WbJestKlirensem(note); }
// WbNotatkiNaglowek: wyniki = notatki.filter(WbWBadaniach); komunikat po zapisie nadal tylko dla WbJestWynikiem.

// 1. lista Notatek (funkcja Xo), dopisek P-WYNIKI-BADAN-NOTATKI — dwa wystąpienia w jednej instrukcji:
//    było:  c.filter(function(S){return!WbJestWynikiem(S)})
//    jest:  c.filter(function(S){return!WbWBadaniach(S)})
// 2. rozstrzygnięcie linku (showPatientCard), dopisek P-WYNIKI-BADAN-LINK:
//    było:  if(WbCel&&WbJestWynikiem(WbCel))r=Object.assign({},r,{activeTab:"lab",labFocusNoteId:WbCel.id,focusNoteId:null});
//    jest:  if(WbCel&&WbWBadaniach(WbCel))r=Object.assign({},r,{activeTab:"lab",labFocusNoteId:WbCel.id,focusNoteId:null});
```

**Granice.** Punkty podpięcia zwartej karty Klirensu (`ClcrNotesCard`, `ClcrNotesTitle`, `ClcrOpenNoteResult`; `tools/patch-klirens-notes-view.mjs`) zostają bez zmian: karta rysuje się dla zapisu „wynik-klirens” bez pola wyniku, tytuły w Historii i szczegóły z ogólnego edytora działają jak dotąd. Grupowanie wyników w Historii (`WbHistoriaGrupuj`) nadal dotyczy tylko wyników badań — wpis Klirensu w Historii się nie zmienia. Sejf, wyszukiwarka i strona Klirens bez zmian.

## Łatka P-PRZYPIETY-WYNIK — przypięty wynik i blokada duplikatu (`lab_pin_result.js`, 2026-11-17, decyzja właściciela)

Opis działania i przypadki: `docs/clinical/ALGORITHMS.md`, „LAB-HISTORIA 6.38”; `docs/LAB_HISTORIA_WYNIKOW_PLAN.md`, decyzja 6.38 i „Uzupełnienie z wdrożenia 6.38”. Zmiany w czytelnych źródłach (`lab_history_strip.js` 1.4.0 — `pinnedFor` czyta `VildaLabPinResult.pinned()`, `markPinned` usunięte; style w `lab_history_strip.css` i `inline_przelicznik_jednostek_00.css`) nie wymagają opisu łatki. W zminifikowanej części `lab_pin_result.js` są dwie podmiany dokładnych ciągów i jedno wstawienie czytelnego bloku, bez ponownej minifikacji:

```js
// 1. budowa okna (funkcja V): ostrzeżenie o duplikacie po znaczniku oczekującego wyniku
//    było:  var OwChoice=OwPinChoice(t,o);
//    jest:  var OwChoice=OwPinChoice(t,o);PpDialog(t,e,o);
// 2. zapis (funkcja A): świeże sprawdzenie karty tuż przed savePatientNote
//    było:  n&&(p.linkedAgeMonths=n),await r.savePatientNote(p),g();
//    jest:  n&&(p.linkedAgeMonths=n);var Pb=typeof PpBlocked=="function"?await PpBlocked(r,p):null;if(Pb){h(Pb);return}await r.savePatientNote(p),g();
// 3. koniec pierwszego IIFE: czytelny blok między końcem I() a jej uruchomieniem (od nowej linii)
//    było:  …c(),setTimeout(c,1200)}l.readyState==="loading"?l.addEventListener("DOMContentLoaded",I):I()})(window);
//    jest:  …c(),setTimeout(c,1200)}
//           /* Przypięty wynik (P-PRZYPIETY-WYNIK, LAB-HISTORIA 6.38; …) */
//           var PP_PIN_TEXT = …; … function PpStart() { … }
//           a.VildaLabPinResult.pinned = …; a.VildaLabPinResult._internal = Object.freeze({ … });
//           if (l.readyState === "loading") l.addEventListener("DOMContentLoaded", PpStart); else PpStart();
//           l.readyState==="loading"?l.addEventListener("DOMContentLoaded",I):I()})(window);
```

Czytelny blok leży w tym samym domknięciu co część zminifikowana i korzysta z jej `a`, `l`, `u`, `L`, `E`, `D` i `N`: stałe tekstów, stan `PpState`, czyste funkcje reguły (`PpParse`, `PpNums`, `PpNormUnit`, `PpRawIs`, `PpSame`, `PpHolds`, `PpResolve`, `PpDuplicates`), odświeżanie (`PpStart`, `PpRefresh`, `PpApply`, `PpWatch`, `PpClaim`), okno (`PpDialog`, `PpDialogSync`) i sprawdzenie zapisu (`PpBlocked`). Na końcu dopisuje `pinned` i zamrożone `_internal` do obiektu `window.VildaLabPinResult`, który część zminifikowana tworzy z `setAssessmentProvider`.

**Dlaczego sprawdzenie w `A` ma strażnika `typeof`.** Testy `search-note-producers`, `lab-snapshot-ui` i `lab-testosterone-snapshot-vault` uruchamiają wycinek `async function A(` … `function I(){` z wolnymi zmiennymi (jak przy P-OCZEKUJACE-WYNIKI). `PpBlocked` leży poza wycinkiem, więc bez niego zapis działa dokładnie jak dotąd, a zapisywana notatka wyniku nie zmienia postaci.

**Dlaczego blok stoi za `I()`.** Jest poza każdym wycinkiem testów na tym pliku (`var Lh2AssessmentProvider=` … `var s=null;` albo `/* AMH educational reference`, `async function A(` … `function I(){`). `tests/unit/lab-pin-pinned-state.test.mjs` pilnuje, że blok zaczyna się po `I()` i kończy przed jej uruchomieniem, że znaczniki wycinków `A` i `I` są nadal jednoznaczne oraz że `PpDialog` i `PpBlocked` są w części zminifikowanej wołane dokładnie raz.

**Granice.** Bez nowych stylów ustawianych wprost na elementach: ostrzeżenie, komunikat pod datą i stan przycisku mają klasy z arkuszy, więc liczba dla `lab_pin_result.js` w `tests/fixtures/style-elementow.json` zostaje 17. Ciągi kontraktu z `tests/unit/lab-pending-result.test.mjs` (`RrPinRange(t,o);var OwChoice=OwPinChoice(t,o);`, `function(){A(t,e,i,OwChoice)}`, zamknięcie oczekującego wyniku zaraz po `await r.savePatientNote(p),g();`, notatka bez śladu oczekującego wyniku) są bez zmian. Sejf bez zmian: blok tylko czyta (`listPatientNotesForPatient`, `getPatientNote`) i korzysta z istniejących nasłuchów `onPatientNoteChanged` i `onLock` oraz z sygnału sejfu dla innych kart (`BroadcastChannel` „vilda-notes”, klucz `storage` „vilda-note-changed-ping-v1”). Pakiet badań (`vilda_lab_packages.js`) zapisuje wyniki własną drogą i nie jest blokowany.

## Łatka P-PASEK-WARIANT-A — krótszy podpis wiersza przypięcia (`lab_pin_result.js`, 2026-11-17, decyzja właściciela)

Opis: `docs/clinical/ALGORITHMS.md`, „LAB-HISTORIA 6.39”; `docs/LAB_HISTORIA_WYNIKOW_PLAN.md`, decyzja 6.39. Zmiany w czytelnych źródłach (`lab_history_strip.js` 1.5.0, `lab_history_strip.css`, blok `Pp*` w `lab_pin_result.js`: `PP_PIN_SUB` i podpis w `PpApply`) nie wymagają opisu łatki. W zminifikowanej części `lab_pin_result.js` jest jedna podmiana dokładnego ciągu, bez ponownej minifikacji:

```js
// tekst początkowy podpisu wiersza przypięcia (funkcja N)
//    było:  n.id="labPinSub",n.textContent="wynik trafi do karty pacjenta"
//    jest:  n.id="labPinSub",n.textContent="Jeszcze nie w karcie"
```

Tekst jest ten sam co `PP_PIN_SUB` w czytelnym bloku, więc wiersz nie zmienia podpisu, zanim blok go odświeży. `tests/unit/lab-pin-pinned-state.test.mjs` pilnuje, że oba ciągi występują dokładnie raz, a dawnego tekstu nie ma. Bez nowych stylów ustawianych wprost na elementach (liczba dla `lab_pin_result.js` w `tests/fixtures/style-elementow.json` zostaje 17); znaczniki wycinków testów (`var Lh2AssessmentProvider=`, `var s=null;`, `async function A(`, `function I(){`) bez zmian.

## Łatka P-BEZCZYNNOSC-KARTA — bezczynność i koniec sesji liczone dla całej karty (`vilda_auth_ui.js` 567 → 568, `vilda_session_bridge.js` 217 → 218, 2026-11-18, polecenie właściciela)

Opis działania i walidacja: `docs/clinical/ALGORITHMS.md`, „Bezczynność i koniec sesji liczone dla całej karty”. Czytelne bloki wstawione wprost do artefaktów, bez ponownej minifikacji; w części zminifikowanej `vilda_auth_ui.js` zmieniają się trzy dokładne ciągi.

```js
// vilda_auth_ui.js — czytelny blok aktywności (nad „var authBootReady=false;”)
function vildaRecordActivity(event) { /* jak dotąd: Bn = teraz, resetIdleTimer(), refreshPersistedSession();
  nowe: zdarzenie niezaufane zostaje lokalne, a w pozostałych dokumentach karty wołane jest recordPeerActivity() */ }
function vildaRecordPeerActivity() { /* Bn = teraz, resetIdleTimer(); bez zapisu sesji i bez dalszego rozsyłania */ }

// vilda_auth_ui.js — między „function isAuthBootReady(){return authBootReady}” a „async function Ei(){”
function vildaTabPeers() { /* dokument główny (i.top) i jego bezpośrednie ramki, bez własnego okna;
  tylko ten sam origin, każdy dostęp w try/catch */ }
function vildaClearTabWorkState() { /* gdy karta nie ma zapisu sesji sejfu:
  VildaPersistence.clearUserState({ includeSessions: true, source: "auth.tabSessionEnded", dispatchEvent: false })
  i znaczniki wczytanego pacjenta; znacznik pacjenta panelu HOMA-IR (vildaHomaIdentityRefV1) jest opróżniany,
  nie usuwany — pusty nie pasuje do żadnego pacjenta, więc panel nadal czyści swoje pola przy zmianie pacjenta */ }
function vildaEndTabSession(reason) { /* vildaClearTabWorkState(); dla "idle" i "manual": lock(reason)
  w pozostałych odblokowanych dokumentach karty; "manual" zaczęte w ramce: VildaFrameSync.resync() dokumentu głównego */ }

// vilda_auth_ui.js, część zminifikowana — dokładne ciągi, każdy występuje raz:
// 1. nasłuch onLock w Ei
//    było:  var n=dn;dn=null;try{qa("on-lock")}catch{}
//    jest:  var n=dn;dn=null;try{qa("on-lock")}catch{}try{vildaEndTabSession(a)}catch{}
// 2. start zablokowanej strony w Ei
//    było:  if(Io()){Aa(!0,{skipReset:!0}),$t();return}Aa(!1);let Bkr_s=null;
//    jest:  if(Io()){Aa(!0,{skipReset:!0}),$t();return}if(authNeedsCleanup)vildaClearTabWorkState();Aa(!1);let Bkr_s=null;
// 3. publiczne API VildaAuthUI
//    było:  recordActivity:vildaRecordActivity,
//    jest:  recordActivity:vildaRecordActivity,recordPeerActivity:vildaRecordPeerActivity,

// vilda_session_bridge.js — czytelny blok przed „var h=n.document;h&&(h.readyState==="loading"?”
function relayTabActivity(event) { /* zaufane zdarzenie wejścia na stronie w ramce bez czynnego własnego
  modułu konta → top.VildaAuthUI.recordActivity(); tylko gdy karta ma zapis sesji sejfu (l() mostu) */ }
// nasłuch na document: mousedown, keydown, touchstart, scroll, pointerdown (passive)
```

Nazwy z artefaktu użyte w nowym kodzie: `i` — okno, `jt()` — sejf (`VildaVault`), `Bn` — znacznik ostatniej aktywności, `Ot` — zapis błędu modułu konta; w `vilda_session_bridge.js`: `n` — okno, `l()` — czy karta ma zapis sesji sejfu (`hasSessionKey`).

**Granice.** Pomocnicy `vildaTabPeers`, `vildaClearTabWorkState` i `vildaEndTabSession` zostają w wycinku od `var authBootReady=false;` do `function uo(` — ten fragment wycinają uprzęże `tests/unit/auth-boot-readiness.test.mjs` i `tests/unit/sejf-usun-konto-karty-2.test.mjs`. Miejsca wywołań przypina `tests/unit/bezczynnosc-karta.test.mjs` („okablowanie końca sesji karty w plikach produkcyjnych”). `vilda_vault.js`, `vilda_frame_sync.js`, `vilda_shell.js` i kolejność skryptów bez zmian; `vilda_chrome.js` 299 → 300 i lista w `vilda_session_bridge.js` zmieniają tylko `?v=` wstrzykiwanego `vilda_auth_ui.js` (`npm run podbij-wersje`).

## Łatka P-OTYLOSC-WZROST — Kontynuacja bez wzrostu, data każdego punktu, ocena dziecka z ostatniego punktu ze wzrostem (`obesity_therapy_monitor.js` 27 → 28, `vilda_auth_ui.js` 566 → 567, `obesity_response_criteria.js` 4 → 5, 2026-11-18, decyzje właściciela)

Opis działania i przypadki: `docs/clinical/ALGORITHMS.md`, „Leczenie otyłości — etap 1” (P-OTYLOSC-WZROST). Zmiany w czytelnych źródłach (`vilda_cykle_leczenia.js` VERSION 3 — R8, R9, `wzrostWymagany`; `docpro.html`; style w `inline_docpro_01.css`) nie wymagają opisu łatki. W trzech plikach zminifikowanych są podmiany dokładnych ciągów i wstawione czytelne bloki, bez ponownej minifikacji:

```js
// obesity_response_criteria.js — czytelny blok przed obiektem modułu (od nowej linii)
//    było:  …zdanieGrupy(nazwa,wiek){…}var g={CRITERIA:d,…,zdaniaLeku:zdaniaLeku,zdanieGrupy:zdanieGrupy};
//    jest:  …zdanieGrupy(nazwa,wiek){…}
//           /* P-OTYLOSC-WZROST … */ function Pw_ms(t){…} function Pw_mies(p){…} function Pw_bmi(p){…}
//           function tygodnieOceny(start,p){…} function Pw_okno(grupa,tygodnie){…} function punktOceny(kryterium,punkty){…}
//           var g={CRITERIA:d,…,zdanieGrupy:zdanieGrupy,punktOceny:punktOceny,tygodnieOceny:tygodnieOceny};

// obesity_therapy_monitor.js
// 1. vt: wiek i masa obowiązkowe; wzrost opcjonalny przy module cykli, wpisany zły — błąd przy polu
//    było:  if(!isFinite(o)||!(o>0)||!isFinite(r)||!(r>0)||!(s>0)){Cm("err","Uzupe\u0142nij co najmniej wiek, mas\u0119 i wzrost, aby doda\u0107 punkt leczenia.");return}
//    jest:  if(!isFinite(o)||!(o>0)||!(s>0)||!Hc()&&!(isFinite(r)&&r>0)){Cm("err",Hm("doda\u0107 punkt leczenia"));return}var Hz=Hw(J("obesityHeight"));if(Hz.blad){Cm("err",Hz.blad),Hf("obesityHeight");return}r=Hz.wzrost;
// 2. vt: odmowa modułu cykli wskazuje pole
//    było:  Cr.wybor?Cw(Cr):Cm("err",Cr.komunikat);return}
//    jest:  Cr.wybor?Cw(Cr):(Cm("err",Cr.komunikat),Hk(Cr.kod));return}
// 3. Ed (czysta): wzrost opcjonalny, gdy jest moduł cykli (4. argument albo window); bez modułu — „braki” jak dotąd
//    było:  var b=Number(u.weight),p=Number(u.height),M=Math.round(Number(u.ageMonthsTotal));if(!isFinite(b)||!(b>0)||!isFinite(p)||!(p>0)||!isFinite(M)||!(M>0))return{ok:!1,reason:"braki"};
//    jest:  var b=Number(u.weight),p=u.height==null?NaN:Number(u.height),M=…,Hv=arguments.length>3?arguments[3]:typeof window<"u"?window.VildaCykleLeczenia:null;/* … */isFinite(p)&&p>0||(p=null);if(!isFinite(b)||!(b>0)||!isFinite(M)||!(M>0)||p==null&&!(Hv&&typeof Hv.sprawdz=="function"))return{ok:!1,reason:"braki"};
// 4. Eb: wpisany zły wzrost — błąd przy polu
//    było:  if(!Es)return!1;Cc();
//    jest:  if(!Es)return!1;Cc();var Hz=Hw(J("obesityHeight"));if(Hz.blad){Cm("err",Hz.blad),Hf("obesityHeight");return!1}
// 5. Eb: komunikat braków i wskazanie pola
//    było:  b.reason==="braki"?"Uzupe\u0142nij co najmniej wiek, mas\u0119 i wzrost, aby zapisa\u0107 zmiany.":   …   Cm("err",p);return!1}
//    jest:  b.reason==="braki"?Hm("zapisa\u0107 zmiany"):   …   Cm("err",p),Hk(b.reason);return!1}
// 6. Eb: pytanie przy usunięciu wzrostu, który był (obok dawki i daty, OBESITY-EDIT-2)
//    było:  f(Em.dateISO)&&!f(a)&&En.push(
//    jest:  Number(Em.height)>0&&!(Hz.wzrost>0)&&En.push("Usuni\u0119cie wzrostu: …");f(Em.dateISO)&&!f(a)&&En.push(
// 7. Ep: data pomiaru tej wizyty, a gdy nie jest pewna — dzisiejsza
//    było:  Ek("obesityHeight",s),Ek("obesityDate",Et())
//    jest:  Ek("obesityHeight",s),Ek("obesityDate",Hd()||Et())
// 8. podgląd przycisków (CyS, CyE) z wzrostem z formularza, odświeżenie podpowiedzi wzrostu, nasłuch pola wzrostu
//    było:  weight:1,height:1,dateISO:r          jest:  weight:1,height:x("obesityHeight"),dateISO:r
//    było:  n.type=t.type,n.ageYears=t.ageYears,n.ageMonths=t.ageMonths,n.dateISO=t.dateISO
//    jest:  n.type=t.type,n.ageYears=t.ageYears,n.ageMonths=t.ageMonths,n.height=t.height,n.dateISO=t.dateISO
//    było:  function CyS(){                      jest:  function CyS(){typeof Hl=="function"&&Hl();
//    było:  ["obesityDate","obesityAge","obesityAgeMonths"].forEach(…
//    jest:  ["obesityDate","obesityAge","obesityAgeMonths","obesityHeight"].forEach(…
// 9. teksty podpowiedzi Zakończenia (CyZ, CsZ): „masę i wzrost” → „masę (u dziecka także wzrost)”
// 10. czytelny blok przed Ep (od nowej linii): Hc, Hm, Hw, Hf, Hk, Hd, Hl

// vilda_auth_ui.js (Ob_b w Ml)
// 1. wejście oceny z punktu oceny
//    było:  var mt=x!=null&&k!=null&&!s?k-x:null,f=$.evaluate(it,{weeks:Q,massPct:N,bmiPct:H,bmiSdsDelta:mt}),K=null,P="";
//    jest:  var Ob_po=typeof Ob_pkt=="function"?Ob_pkt($,it,o,l,c,a,n,Ob_g,Ob_m,N,u):null;Ob_po&&Ob_po.inny&&(Q=Ob_po.weeks,_=Ob_po.zWieku,H=Ob_po.bmiPct);var mt=Ob_po&&Ob_po.inny?Ob_po.bmiSdsDelta:x!=null&&k!=null&&!s?k-x:null,f=Ob_po&&Ob_po.wstrzymaj?null:$.evaluate(…),K=null,P="";
// 2. kafelek „Wzrost do oceny” za „Próg ChPL”
//    było:  ht.thresholdPct!=null?"%":"",ht.label));var KT=
//    jest:  ht.thresholdPct!=null?"%":"",ht.label)),Ob_po&&Ob_po.kafelek&&ot.push(Ob_po.kafelek);var KT=
// 3. stan wstrzymania albo dopisek o punkcie oceny — po wyborze werdyktu, przed notą o kotwicy nominalnej
//    było:  :gt={cls:"wait",ic:"\u2139\uFE0F",title:"Ocena niedost\u0119pna",desc:""};try{if(gt&&f&&f.anchorMode==="nominalna"
//    jest:  :gt={…};Ob_po&&(Ob_po.wstrzymaj&&Ob_po.stan?gt=Ob_po.stan:Ob_po.inny&&gt&&Ob_po.dopisek&&(gt.desc=(gt.desc?gt.desc+" ":"")+Ob_po.dopisek));try{if(gt&&f&&f.anchorMode==="nominalna"
// 4. kafelek „Redukcja BMI”: podpis, gdy ostatni wpis nie ma wzrostu
//    było:  s?"dodaj punkt kontrolny":null));var V=
//    jest:  s?"dodaj punkt kontrolny":v==null?"ostatni wpis bez wzrostu":null));var V=
// 5. czytelny blok Ob_pkt przed function Ob_css( (od nowej linii)
```

**Dlaczego strażnicy `typeof`.** `tests/unit/monitor-otylosci-r6.test.mjs` uruchamia wycinek monitora z `CyS` bez czytelnego bloku — `CyS` woła `Hl` tylko, gdy istnieje. W `Ob_b` `Ob_pkt` jest wołane przez `typeof`, a przy jego braku albo przy module kryteriów bez `punktOceny` (starsza wersja w pamięci) `Ob_po` jest `null`, czyli ocena jak przed etapem 1.

**Dlaczego `Ed` bez pomocników.** `tests/unit/otylosc-edycja-punktu.test.mjs` wycina `function Ed(t,e,n)` … `function Q(t)` razem z `L` i `f` — reguła wzrostu jest więc w samym `Ed` (moduł cykli z 4. argumentu albo z `window`, jak dotąd w `Cv`).

**Granice.** Znaczniki wycinków testów bez zmian: w monitorze `function L(t,e)`, `var g=""`, `var ft="`, `function R(t)`, `function Ed(t,e,n)`, `function Q(t)`, `function Eh()`, `function Ee(t)`, `function Eo(t)`, `function Et(t)`, `function Ek(t,e)`, `function CyB(t)`, `function z()`, `function CyL(t)`, `function CyG(t,e)`; w Karcie `function Ye(`, `function An(`, `function Ob_ks(`, `function Ob_css(`, `if(Ob_m.bad&&Ob_m.bad.length){`, `/* Zakonczony cykl`. Czytelny blok `Ob_pkt` leży w wycinku `function Ob_ks(` … `function Ob_css(` testów Karty — tylko jako deklaracja, której te testy nie wołają. Bez nowych stylów ustawianych wprost na elementach. Sejf, eksport i import bez zmian.

## Łatka P-OTYLOSC-DZIENNIK — dziennik leczenia otyłości w Karcie i monitorze (`vilda_auth_ui.js` 568 → 569 — po scaleniu z P-BEZCZYNNOSC-KARTA, które zajęło 568; `obesity_therapy_monitor.js` 28 → 29, 2026-11-18, decyzje właściciela)

Opis działania i przypadki: `docs/clinical/ALGORITHMS.md`, „Leczenie otyłości — etapy 3 i 4” (P-OTYLOSC-DZIENNIK). Zmiany w czytelnych źródłach — moduły `VildaDziennikOtylosci` i `VildaDziennikOtylosciUI` dopisane do `vilda_cykle_leczenia.js`, styl sekcji w `vilda_auth_ui.css`, filtr w `vilda_global_search.js`, tekst w `docpro.html` — nie wymagają opisu łatki. **Sejf (`vilda_vault.js`) bez zmian.** W dwóch plikach zminifikowanych są podmiany dokładnych ciągów i wstawione czytelne bloki, bez ponownej minifikacji:

```js
// vilda_auth_ui.js
// 1. Karta: kafelek, sekcja „Wpisy leczenia”, panel i porównanie z dziennika
//    było:  function(){try{return Cl(s.obesityTherapyPoints)}catch{return null}}(),function(){try{return Ml(s.obesityTherapyPoints,S,h)}catch{return null}}(),function(){try{return jl(t,s.obesityTherapyPoints)}catch{return null}}()
//    jest:  function(){try{return Ob_dz(t,s,S,h,GdNotatki,m)}catch(Ob_dzE){Ot("karta dziennik otylosci",Ob_dzE);return null}}()
// 2. panel dostaje stan dziennika (konflikty)
//    było:  function Ml(t,a,n){          jest:  function Ml(t,a,n,Ob_dzs){
// 3. werdykt wstrzymany przy konflikcie w oknie oceny — za blokiem wstrzymania D5, przed zakończonym cyklem
//    było:  /* Zakonczony cykl: … */if(Ob_m.end&&gt){
//    jest:  /* Zakonczony cykl: … */Ob_dzs&&typeof Ob_dzk=="function"&&(gt=Ob_dzk(Ob_dzs,Ob_m,it)||gt);if(Ob_m.end&&gt){
//    (od P-OTYLOSC-PORZADEK, 2026-12-22, wynik Ob_dzk trzyma zmienna Ob_cz — patrz łatka na końcu pliku)
// 4. Notatki: wersje wpisów dziennika schowane za jedną linią
//    po:    c=(c||[]).filter(function(S){return!(S&&S.ghPointId)||!!(options&&options.focusNoteId===S.id)});
//    dochodzi linia:  if(typeof Ob_dzNotatki=="function")c=Ob_dzNotatki(t,c);
// 5. Historia: wpisy „Leczenie otyłości” z dziennika zamiast z migawki
//    było:  var S=[];try{S=await l.listPatientTimelineEvents(a)}catch(f){Ot("listPatientTimelineEvents",f)}
//    jest:  …catch(f){Ot("listPatientTimelineEvents",f)}try{typeof Ob_dzOs=="function"&&(S=await Ob_dzOs(S,a,l))}catch(Ob_dzOsE){Ot("Historia: dziennik leczenia otylosci",Ob_dzOsE)}
// 6. wiersz Historii: masa ze źródłem i podpis dziennika
//    było:  return p&&d.appendChild(s("Dawka",p)),t._prevObDrug
//    jest:  return p&&d.appendChild(s("Dawka",p)),t._obMasa&&d.appendChild(s("Masa",t._obMasa)),t._prevObDrug
//    było:  text:"\u{1F512} z monitora DocPro \u2014 edycja w karcie monitorowania"
//    jest:  text:t._obZDziennika?"\u{1F512} z dziennika leczenia \u2014 poprawka w \u201EWpisy leczenia\u201D":"\u{1F512} z monitora DocPro \u2014 edycja w karcie monitorowania"
// 7. czytelne bloki: Ob_dz, Ob_dzk przed function Ob_pkt(; Ob_dzOs, Ob_dzNotatki przed function WbOtworzBadania(

// obesity_therapy_monitor.js
// 1. vt: po dodaniu punktu — wersja wpisu w dzienniku
//    było:  …:I().push(Cp),T(),l(),q("obesity-point-added"),
//    jest:  …:I().push(Cp),T(),l(),q("obesity-point-added"),typeof Dzz=="function"&&Dzz({rodzaj:"dodaj",dane:Cp}),
// 2. Eb: po poprawce
//    było:  window.obesityTherapyPoints=b.points;T();Ec();l();q("obesity-point-edited");return!0}
//    jest:  …q("obesity-point-edited");typeof Dzz=="function"&&Dzz({rodzaj:"popraw",id:b.point.id,dane:b.point});return!0}
// 3. Q: po usunięciu
//    było:  q("obesity-point-deleted")}     jest:  q("obesity-point-deleted"),typeof Dzz=="function"&&Dzz({rodzaj:"usun",id:t})}
// 4. CyW: masa od pacjenta oznaczona w tabeli
//    było:  P(F(i.weight,1)),              jest:  P(F(i.weight,1)+(i.weightSource==="pacjent"?" (pacjent)":"")),
// 5. czytelny blok Dzs, Dzpid, Dzmig, Dzp, Dzw, Dzstart, Dzdane, Dzz (+ słuchacz vilda:patient-loaded) przed blokiem P-OTYLOSC-WZROST
```

**Dlaczego strażnicy `typeof`.** Testy wycinają fragmenty `Ob_b`, monitora (`Ed`…`Q`, `CyS`) i Notatek; wywołania czytelnych bloków przez `typeof` nie zmieniają działania wycinków bez nich. Wstawka w `Ob_b` stoi za komentarzem „Zakonczony cykl”, czyli poza wycinkiem `if(Ob_m.bad&&Ob_m.bad.length){` … `/* Zakonczony cykl` (`karta-otylosc-r6`).

**Granice.** Znaczniki wycinków testów bez zmian (lista w łatce P-OTYLOSC-WZROST). Nowe style ustawiane wprost na elementach: brak (wiersz Historii używa istniejącego pomocnika `s`). Lint: bez nowych naruszeń w `vilda_auth_ui.js` (limit `no-useless-assignment` z `eslint-suppressions.json` bez zmian).

## Łatka P-PWZ-ODTWORZENIE — odtworzony pacjent nie chowa modułów profesjonalnych (`vilda_professional_module.js` 13 → 14, 2026-11-19)

**Błąd (był już na `audyt` 04fbc4fc).** „Odtwórz zapis” w DocPro (`restoreLoadedStateImmediately`, `vilda_data_import_export.js`) wpisuje do pola PWZ wartość z zapisu (`doctor.pwzNumber`, zwykle `null` — PWZ lekarza leży w `localStorage`, a pole jest puste po jego przyjęciu) i wysyła na nim `input`. Obsługa pola (`Ke`) traktowała puste pole jak niepoprawny PWZ i chowała moduły profesjonalne, w tym pasek `#abxButtonWrapper`. Sekundowe sprawdzenie w `obesity_therapy.js` (`ne`; podobne w `hypertension_therapy.js`) zamykało wtedy otwartą kartę „Leczenie otyłości” — po wczytaniu pacjenta karta zamykała się sama w ciągu sekundy od otwarcia. Wykrył to test DZM-0 (`tests/e2e/otylosc-dziennik-monitor.spec.mjs`, usunięty 2026-12-30); te same kroki na `audyt` bez zmian: karta widoczna zaraz po kliknięciu, po 2,5 s — zamknięta.

```js
// vilda_professional_module.js
//    było:  function Ke(){const n=j.value.trim();if(st(n)){
//    jest:  function Ke(){const n=j.value.trim();/* P-PWZ-ODTWORZENIE … */if(!n&&st(String(fe(X.pwzNumber)||"").trim()))return;if(st(n)){
```

**Granice.** Zmienia się tylko przypadek „puste pole przy zapisanym poprawnym PWZ” (PWZ trafia do `localStorage` dopiero po przyjęciu poprawnego numeru). Wpisywanie numeru, niepoprawny PWZ w polu i brak zapisanego PWZ działają jak dotąd.

## Łatka P-POSTEPY-DZIENNIK — „Postępy” dorosłego z dziennika leczenia (`vilda_auth_ui.js` 569 → 570, 2026-11-19, decyzja właściciela)

Opis działania i przypadki: `docs/clinical/ALGORITHMS.md`, „Postępy dorosłego i listy pacjentów zgodne z dziennikiem leczenia” (P-POSTEPY-DZIENNIK). Zmiany w czytelnych źródłach: `vilda_postepy_doroslego.js` (konflikt wersji wpisu wstrzymuje punkt oceny wg ChPL) i `vilda_cykle_leczenia.js` (`zmianaPrzebiegu`, `POWODY_DOCPRO`, „Poprawka w DocPro” w „Wpisy leczenia”).

```js
// vilda_auth_ui.js
// 1. montaż panelu „Postępy”: punkty z dziennika i rysunek ponawiany po zapisie wpisu
//    było:  …typeof _pdE.scalSerie=="function"){var _pdSer=_pdE.scalSerie({…,punktyLeczenia:s.obesityTherapyPoints}),_pdM=_pdE.analizuj({…,punktyLeczenia:s.obesityTherapyPoints});_pdOk=!!_pdU.renderPanel(Ct,_pdM,{…})}}catch(ct){…}
//    jest:  …typeof _pdE.scalSerie=="function"){/* P-POSTEPY-DZIENNIK … */var _pdRys=function(_pdPkt){var _pdSer=_pdE.scalSerie({…,punktyLeczenia:_pdPkt}),_pdM=_pdE.analizuj({…,punktyLeczenia:_pdPkt});return _pdU.renderPanel(Ct,_pdM,{…})},_pdHost=_pdRys(typeof Ob_dzPunkty=="function"?Ob_dzPunkty(s,GdNotatki):s.obesityTherapyPoints);_pdOk=!!_pdHost;typeof Ob_dzPostepy=="function"&&Ob_dzPostepy(t,Ct,_pdHost,_pdRys)}}catch(ct){…}
// 2. Ob_dz (czytelny blok P-OTYLOSC-DZIENNIK): po ponownym odczycie notatek — powiadomienie słuchaczy
//    było:  rysuj(Dz.zloz(n, migawka));
//    jest:  var nowy = Dz.zloz(n, migawka); rysuj(nowy); Ob_dzPowiadom(t, nowy);
// 3. czytelny blok Ob_dzSluchacze, Ob_dzPunkty, Ob_dzPostepy, Ob_dzPowiadom — za Ob_dz, przed komentarzem Ob_dzk
```

**Granice.** Napisy `_pdE.scalSerie(` i `_pdU.renderPanel(Ct,_pdM,` zostają (pilnuje ich `postepy-doroslego-widok.test.mjs`). Słuchacze zamkniętej karty (kontener odpięty od dokumentu) wypadają przy następnym powiadomieniu. Lint: bez nowych naruszeń (`no-useless-assignment` w limicie).

## Łatka P-TRAJEKTORIA-DZIENNIK — kursy leczenia otyłości z dziennika (`vilda_auth_ui.js` 570 → 571, `vilda_summary_cards.js` 64 → 65, 2026-11-19, decyzja właściciela)

Opis działania i przypadki: `docs/clinical/ALGORITHMS.md`, „Analiza trajektorii i karta porównania z dziennika leczenia” (P-TRAJEKTORIA-DZIENNIK). Czytelne źródło: `vilda_cykle_leczenia.js` (`VildaDziennikOtylosci.punktyWczytanego`, `odswiezWczytanego`, odświeżenie po `zapisz`).

```js
// vilda_auth_ui.js
// 1. pas leczenia otyłości na siatkach Karty
//    było:  ke=function(){var pe=Lt(s.obesityTherapyPoints,"oty\u0142o\u015B\u0107","#b5731a");if(!pe)return null;try{for(var Ga=s.obesityTherapyPoints.filter(
//    jest:  ke=function(){/* P-TRAJEKTORIA-DZIENNIK … */var _dzP=typeof Ob_dzPunkty=="function"?Ob_dzPunkty(s,GdNotatki):s.obesityTherapyPoints,pe=Lt(_dzP,"oty\u0142o\u015B\u0107","#b5731a");if(!pe)return null;try{for(var Ga=_dzP.filter(
// 2. kontekst trajektorii Karty (panel „Analiza trajektorii”, porównanie)
//    było:  _J.buildClinicalContext({ghTherapyPoints:s.ghTherapyPoints,obesityTherapyPoints:s.obesityTherapyPoints,motherHeightCm:_adv.motherHeight
//    jest:  _J.buildClinicalContext({ghTherapyPoints:s.ghTherapyPoints,obesityTherapyPoints:typeof Ob_dzPunkty=="function"?Ob_dzPunkty(s,GdNotatki):s.obesityTherapyPoints,motherHeightCm:_adv.motherHeight

// vilda_summary_cards.js — karta „Porównanie z poprzednim pomiarem”
//    było:  return J.buildClinicalContext({ghTherapyPoints:a.ghTherapyPoints,obesityTherapyPoints:a.obesityTherapyPoints,motherHeightCm:mh?parseFloat(mh.value):NaN,
//    jest:  /* P-TRAJEKTORIA-DZIENNIK … */const _dzP=(function(){try{const Dz=a.VildaDziennikOtylosci;return Dz&&typeof Dz.punktyWczytanego=="function"?Dz.punktyWczytanego():null}catch(e){return null}})();return J.buildClinicalContext({ghTherapyPoints:a.ghTherapyPoints,obesityTherapyPoints:_dzP||a.obesityTherapyPoints,motherHeightCm:mh?parseFloat(mh.value):NaN,
```

**Granice.** `Ob_dzPunkty` i `GdNotatki` — z łatki P-POSTEPY-DZIENNIK (ta sama funkcja Karty). Wywołania przez strażników `typeof`. `window.obesityTherapyPoints` bez zmian.

## Łatka P-WIZYTA-PRZYDZIAL — nadanie wizyty przy otwartym oknie „Niezapisane zmiany” nie jest zmianą formularza (`vilda_save_status_indicator.js` 49 → 50, 2026-11-19)

**Objaw.** Skok z Terminarza do punktu GH pacjenta w DocPro (test `tests/e2e/powloka-panel-obcy-pacjent.spec.mjs`,
„Start z X → skok GH do Y”) co kilka przebiegów kończył się bez wczytania pacjenta. Lekarz odpowiadał w oknie
strażnika „Odrzuć”, a zamiast skoku dostawał „Formularz zmienił się. Wykonaj tę czynność ponownie.”, choć niczego
nie zmieniał.

**Przyczyna.** Decyzja strażnika (`readCurrentDecision`) czyta formularz bez skutków ubocznych
(`captureCurrentUserDataReadOnly`) i nie nadaje wizyty. Autozapis sesji (`vilda_persist_runtime.js`) i sprawdzenia
wskaźnika zapisu wołają zwykłe `collectUserData`, a ono przez `VildaVisitContext.capture` nadaje formularzowi
z danymi pacjenta pierwszą wizytę (`payload.visit`). Gdy to nadanie wypadło po otwarciu okna, odcisk formularza
przy kliknięciu miał dodatkowe `core.visit`. Dokładne porównanie w `isCurrentDecision` uznawało to za zmianę
formularza i strażnik anulował czynność. W DocPro po odtworzeniu sesji nadana wizyta nie ma jeszcze
`patientId`, bo formularz nie jest związany z wczytanym rekordem.

**Zmiana** (czytelny blok, bez ponownej minifikacji): `readCurrentDecision` zapamiętuje chwilę odczytu (`readAt`).
Nowa funkcja `decisionOnlyAllocatedVisit` przyjmuje jedną różnicę i tylko przy spełnieniu wszystkich warunków:

- w decyzji nie było `core.visit`;
- teraz jest wizyta o poprawnym kształcie, `origin: "explicit"`;
- wizyta nie ma pacjenta albo ma pacjenta decyzji;
- wizyta powstała nie wcześniej niż odczyt decyzji;
- po jej usunięciu odcisk jest identyczny.

Używają jej `isCurrentDecision` oraz pierwszy warunek `decisionContentAfterSave`. Pozostałe warunki obu funkcji są
bez zmian: ten sam właściciel, generacja i referencja, a po zapisie — referencja równa bieżącemu odciskowi.
Zmianą formularza pozostają:

- wizyta wczytana (starsza niż decyzja) albo podmieniona;
- wizyta innego pacjenta lub `legacy-inferred`;
- każda edycja pola;
- zmiana konta.

Wyniki, zapis, sesja i sejf bez zmian. Zmienia się tylko to, czy kliknięcie w oknie strażnika jest wykonane, czy
anulowane.

**Regresje.** `tests/unit/save-status-current-decision.test.mjs` uruchamia produkcyjny moduł. Blok
„first visit allocated while the unsaved-changes decision is open” sprawdza:

- przyjęcie nowej wizyty, także bez pacjenta;
- odrzucenie edycji, starszej, obcej i `legacy-inferred` wizyty, podmienionej wizyty, wizyty z pacjentem,
  którego formularz nie ma, oraz zmiany konta;
- zapis z okna po nadaniu.

Bez zmiany trzy przypadki przyjęcia padają. `tests/e2e/powloka-panel-obcy-pacjent.spec.mjs` („skok GH do Y”)
przeszedł lokalnie 48/48 przy 6 równoległych przebiegach. Przed zmianą 2–3 na 12 przebiegów kończyło się
komunikatem „Formularz zmienił się”.

## Łatka P-OTYLOSC-SKOK — z Karty pacjenta prosto do monitora DocPro (`gh_therapy_monitor.js` 63 → 64, `obesity_therapy_monitor.js` 29 → 30, `vilda_cykle_leczenia.js` 7 → 8, `vilda_auth_ui.css` 84 → 85, `inline_docpro_01.css` 5 → 6, 2026-11-19, decyzje właściciela)

Opis działania i przypadki: `docs/clinical/ALGORITHMS.md`, „Leczenie otyłości — etap 2: z Karty pacjenta prosto do
monitora DocPro” (P-OTYLOSC-SKOK). Czytelne źródło Karty: `vilda_cykle_leczenia.js` (`POWODY_KROTKIE`, `powodKrotki`,
`celSkoku`, `doDocPro`; przyciski w `sekcja`). Bez ponownej minifikacji artefaktów.

```js
// gh_therapy_monitor.js — obsługa wpisu vilda:gh-jump (N), czytelne linie
// 1. nowe funkcje przed async function N(): ghJumpObesity(n), ghJumpAsksLoadChoice(n), ghJumpLand(n,loaded)
//    oraz window.vildaGhJumpConsumeSoon=function(){try{setTimeout(N,700)}catch(_){}};
// 2. było:  if(!n||!n.ghPointId){removeExact();return}
//    jest:  if(!n||!n.ghPointId&&!ghJumpObesity(n)){removeExact();return}
// 3. było:  if(!n.patientId){pe(n.ghPointId);removeExact();return}
//    jest:  if(!n.patientId){if(n.ghPointId)pe(n.ghPointId);removeExact();return}
// 4. było:  source:"pick",skipLoadChoice:!0,...operationDetail}
//    jest:  source:"pick",skipLoadChoice:!ghJumpAsksLoadChoice(n),...operationDetail}
// 5. było:  refreshGHTherapyMonitor()}catch{}pe(n.ghPointId)},450)
//    jest:  refreshGHTherapyMonitor()}catch{}ghJumpLand(n,true)},450)
// 6. było:  if(ghJumpCurrent(claim,false))pe(n.ghPointId);
//    jest:  if(ghJumpCurrent(claim,false))ghJumpLand(n,false);

// obesity_therapy_monitor.js — czytelny blok P-OTYLOSC-DZIENNIK
// 1. nowa funkcja Dzprzebieg(id) przed Dzz; w Dzz komunikat po zapisie:
//    było:  Cm("", "Zapisano w dzienniku leczenia — wpis widać w Karcie pacjenta i na innych urządzeniach.");
//    jest:  … + (listy ? " Listy pacjentów zobaczą zmianę po „Zapisz dane”." : "")
// 2. nowy czytelny blok P-OTYLOSC-SKOK przed blokiem P-OTYLOSC-WZROST: Skotworz, Skczekaj, Skpodswietl, Skwypelnij
//    i window.obesityTherapyMonitorSkok(cel) — używa Ee/Ec/Ek/Eg/Cm/Cc/CyS z tego samego zakresu.
```

CSS: w `vilda_auth_ui.css` sekcja `.vdo` (białe tło `--bg`, `.vdo-head > :first-child`, `.vdo .vdo-btn*` z `!important`
przy szczegółowości 0-2-0 — ta sama broń co przyciski Karty przeciw `.liquid-ios26 button` i `.vilda-auth-root
.vilda-auth-btn-*`; odznaki `.vdo-src` i `.vdo-src-pacjent`; telefon ≤ 560 px, przyciski 44 px). W `inline_docpro_01.css`
reguły `.obm-msg.info` i `tr.obm-row-skok` (podświetlenie wiersza klasą, nie stylem na elemencie — P-STYLE krok 5b).
Literały zastąpione tokenami (`--text-strong`, `--line-teal`, `--space-12px`, `--space-14px`; strażnik `css-tokeny`).

**Granice.** Wpis „vilda:gh-jump” bez pola `obesity` działa dokładnie jak dotąd (skok do punktu GH): wyciszone okno
wyboru i `pe(ghPointId)`. Pole `obesity` niesie wyłącznie `{tryb, entryId}` — bez danych klinicznych (zwykły
`sessionStorage` nie przechowuje treści pacjenta; dane usuniętego wpisu monitor czyta z dziennika po `entryId`).
Identyfikator pacjenta w tym wpisie — jak w dotychczasowym skoku do punktu GH (alert CodeQL „Clear text storage”
w PR vildaclinic/vilda-calc#1003 — do decyzji właściciela). Karta na innej stronie niż DocPro zostaje otwarta (jak przy skoku GH); nad DocPro — zamyka się
(`VildaAuthUI.hide`), a skok rusza po `popstate` z jej `history.back()` albo po 600 ms. Sejf i dziennik bez zmian;
`window.obesityTherapyPoints` zmienia się tylko przez zapis lekarza w monitorze.

## Łatka P-OTYLOSC-LEK — Karta porównuje lek jak listy pacjentów (`vilda_cykle_leczenia.js` 8 → 9, `obesity_therapy_monitor.js` 30 → 31, 2026-11-19, decyzja właściciela)

Czytelne źródło: `vilda_cykle_leczenia.js` — `kluczLeku` rozpoznaje lek przez `ObesityResponseCriteria.resolveDrug`
(jak `drugKey` list w sejfie i kryteria ChPL); bez modułu kryteriów — dawny tekst leku i substancji. `zmianaPrzebiegu`
traci parametr `opcje` (i `kluczNazwyLeku`). Opis reguły: `docs/clinical/ALGORITHMS.md`, wpis P-OTYLOSC-LEK.

```
// obesity_therapy_monitor.js — czytelny blok P-OTYLOSC-DZIENNIK, funkcja Dzprzebieg(id)
// było:  return w ? D.zmianaPrzebiegu(Dzs, w, { lekPoNazwie: true }) : null;
// jest:  return w ? D.zmianaPrzebiegu(Dzs, w) : null;
```

**Granice.** Sejf, dziennik i zapis bez zmian. Wersje `?v=`, precache i `SW_VERSION` ustawił `npm run podbij-wersje`.

## Łatka P-OTYLOSC-DAWKA — dawka z przecinkiem i podpowiedzi z ChPL (`vilda_cykle_leczenia.js` 9 → 10, `obesity_therapy_monitor.js` 31 → 32, `obesity_therapy.js` 12 → 13, `vilda_auth_ui.js` 572 → 573, `inline_docpro_01.css` 6 → 7, `docpro.html`, 2026-11-19, decyzja właściciela)

Czytelne źródło: `vilda_cykle_leczenia.js` — `dawkaPL` i `podpowiedziDawek` (eksport `VildaDziennikOtylosci`),
wiersze „Wpisy leczenia”, okno wersji i podstawienie dawki w oknie „+ Kontynuacja”. Opis: `docs/clinical/ALGORITHMS.md`,
wpis P-OTYLOSC-DAWKA.

```
// obesity_therapy.js — fe() (lista leku w monitorze): opcja niesie tabelę zwiększania dawki i częstość
// było:  d.setAttribute("data-substance",s.substanceLabel),g.appendChild(d)
// jest:  d.setAttribute("data-substance",s.substanceLabel),d.setAttribute("data-dawki",JSON.stringify((r.dosing&&
//        r.dosing.escalation||[]).map(function(x){return{label:x.label||"",dose:x.dose||"",note:x.note||""}}))),
//        d.setAttribute("data-czestosc",r.frequency||""),g.appendChild(d)

// obesity_therapy_monitor.js
// 1. nowy czytelny blok P-OTYLOSC-DAWKA przed blokiem P-OTYLOSC-WZROST: Dwpl, Dwzaznacz, Dwinit, Dwpodp;
// 2. było:  function CyS(){typeof Hl=="function"&&Hl();
//    jest:  function CyS(){typeof Hl=="function"&&Hl();typeof Dwpodp=="function"&&Dwpodp();
// 3. kolumna „Dawka” w tabeli punktów — było: P(i.dose?String(i.dose):"\u2014")  jest: P(i.dose?Dwpl(i.dose):"\u2014")

// vilda_auth_ui.js — podsumowanie „Leczenie otyłości” (funkcja Cl)
// 1. przed function Cl(t){…} nowa funkcja Ob_dawka(t) (VildaDziennikOtylosci.dawkaPL, bez modułu — tekst bez zmian);
// 2. było:  p=d.dose!=null&&String(d.dose).trim()!==""?String(d.dose):"\u2014"
//    jest:  p=d.dose!=null&&String(d.dose).trim()!==""?Ob_dawka(d.dose):"\u2014"
```

`docpro.html`: pod siatką pól monitora `<div id="obesityDoseHints" class="obm-dawki" role="group" aria-label="Podpowiedzi
dawki" hidden>`. `inline_docpro_01.css`: reguły `.obm-dawki*` — przyciski z `!important` przy szczegółowości 1-2-0
przeciw `.liquid-ios26 button {…!important}` i regułom przycisków na telefonie (≤ 560 px: 44 px).

**Granice.** Zapis dawki, sejf i dziennik bez zmian; bez stylów ustawianych wprost na elementach (`hidden`, klasy,
`aria-pressed`). Wersje `?v=`, precache i `SW_VERSION` ustawił `npm run podbij-wersje`.

## Łatka P-OTYLOSC-SIATKI — pomiary z dziennika na siatkach i w analizie trajektorii Karty (`vilda_cykle_leczenia.js` 10 → 11, `vilda_trajectory_analysis.js` 45 → 46, `vilda_auth_ui.js` 573 → 574, `vilda_auth_ui.css` 85 → 86, 2026-11-19, decyzje właściciela)

Czytelne źródła: `vilda_cykle_leczenia.js` — `pomiaryDoSiatek` (eksport `VildaDziennikOtylosci`);
`vilda_trajectory_analysis.js` — `buildPoints` (źródło masy i wzrostu punktu), `analyzeMetric` (`odPacjenta`),
`metaStripHtml` (żeton), `patientMetricCardHtml` (podpis), style `.vtap-pac*`; `vilda_auth_ui.js` — czytelny blok
P-OTYLOSC-SIATKI po `Ob_dzPowiadom`: `Ob_dzSiatki`, `Ob_zrMetryki`, `Ob_dzMaPacjenta`, `Ob_dzRysujPunkty`,
`Ob_dzLegendaPac`, `Ob_dzLegenda`, `Ob_dzSiatkiSluchaj`. Opis: `docs/clinical/ALGORITHMS.md`, wpis P-OTYLOSC-SIATKI.

```
// vilda_auth_ui.js — showPatientCard (zakładka „Siatki centylowe”)
// 1. po liście pomiarów H:  …H=(k.measurements||[]).filter(…)} + var GdHWizyty=H,GdDzPunktyAkt=null,GdHSiatki=H;
// 2. było:  function we(){oe(ae),Ht=0;
//    jest:  function we(){var H=…Ob_dzSiatki(GdHWizyty,GdDzPunktyAkt||Ob_dzPunkty(s,GdNotatki),{ageMonths:I,weight:M,
//           height:D,sex:it})…;GdHSiatki=H;Ob_dzLegenda(Ct,H);oe(ae),Ht=0;      (lokalne H — wszystkie użycia w we())
// 3. wiek bieżącego pomiaru: var On=(H||[]).map(…Ma…) → var On=(GdHWizyty||[]).map(…Ma…)
// 4. przed ae._vildaAgeWin=…: Ob_dzSiatkiSluchaj(t,Ct,function(Gs){GdDzPunktyAkt=Gs.punkty;we()});
// 5. _tjm (wejście analizy): …weight:pe.weight} → …weight:pe.weight,zrodloMasy:pe.zrodloMasy,zrodloWzrostu:pe.zrodloWzrostu}
// 6. legenda: " pomiary pacjenta" → " pomiary w gabinecie" + Ob_dzLegendaPac(GdHSiatki)
// vilda_auth_ui.js — yn (siatka)
// 7. H.push({age:E,val:g}) → H.push({age:E,val:g,zr:Ob_zrMetryki(j,t)})
// 8. var ut=Yo(H,y,x)… ut.forEach(zakres) → Yo(H bez „pacjent”)… ut.concat(wt).forEach(zakres)
// 9. return wt.forEach(function(j,E){…circle…}) → return Ob_dzRysujPunkty(f,wt,Q,mt,u)
// 10. _vildaScale.pts: {x,val} → {x,val,zr}
// vilda_auth_ui.js — vildaSiatkaCrosshair (dymek i porównanie)
// 11. po visitVal: nowe visitZr(it,vbx) i pacCmp(a,b); wiersz dymka + odznaka .vilda-tip-pac; nagłówek „◇ od pacjenta”
// 12. statAt: punkt od pacjenta bez tej metryki → null („— brak pomiaru w tym punkcie”, bez wartości z linii)
// 13. panel.innerHTML=head+ctxH+… → head+ctxH+pacCmp(a,b)+…; style .vilda-tip-pac, .vilda-cmp-ctx.vilda-cmp-pac
```

`vilda_auth_ui.css`: `.vilda-patient-legend-item.vilda-legend-pac[hidden]` i odstęp rombu w legendzie.

**Granice.** `H` poza `we()` zostaje listą wizyt: kafelek tempa w „Status” (`hvSdsKafelek`) i PDF siatek bez zmian.
Sejf, dziennik i zapis bez zmian. Wersje `?v=`, precache i `SW_VERSION` ustawił `npm run podbij-wersje`.

## Łatka P-OTYLOSC-STRONA — pomiary od pacjenta w całej aplikacji (temat D; `vilda_cykle_leczenia.js` 11 → 12, `vilda_centile_live_data.js` 8 → 9, `vilda_centile_live_render.js` 5 → 6, `vilda_centile_live_view.js` 5 → 6, `vilda_centile_live_colors.js` 2 → 3, `vilda_centile_live_preview.js` 3 → 4, `vilda_centile_live_panel.css` 7 → 8, `vilda_professional_summary.js` 2 → 3, `vilda_professional_summary.css` 3 → 4, `vilda_adv_history_collapse.js` 2 → 3, `vilda_trajectory_analysis.js` 47 → 48, `vilda_advanced_growth.js` 82 → 83, `vilda_summary_cards.js` 65 → 66, `inline_index_04.js` 29 → 30, `inline_index_00.css` 3 → 4, `style.css` 96 → 97, `index.html`, 2026-11-20, makieta zaakceptowana przez właściciela)

Opis działania, przypadki i wpływ kliniczny: `docs/clinical/ALGORITHMS.md`, wpis P-OTYLOSC-STRONA. Zmiany wprost
w artefaktach; nic nie przebudowano ani nie minifikowano ponownie.

Czytelne źródła:
- `vilda_cykle_leczenia.js` (eksport `VildaDziennikOtylosci`): `pomiaryStrony` (dziennik pacjenta strony →
  `pomiaryDoSiatek`, opcje `patientId`, `doWiekuMies`), `zrodloMetryki`, `pomiaryOdcinka`, `opisMasyOdPacjenta`,
  `opisOdcinka`, `rysujPdf` (romby, kropki i legenda na stronie PDF);
- `vilda_centile_live_data.js` — `reportedMeasurements` (pole migawki `reportedMeasurements`, tylko do rysowania),
  nasłuch `vilda:therapy-points-changed` (`source: 'obesity-dziennik'`);
- `vilda_centile_live_render.js` — `reportedFor` (pole `reported` siatki), `probe` czyta punkt z dziennika w jego wieku;
- `vilda_centile_live_colors.js` — `drawReported`, warstwa pełnoekranowa (`fullLayer`) rysuje romby i omija je etykietą;
- `vilda_centile_live_preview.js` — romby w podglądzie, przeszkody dla etykiety bieżącego pomiaru;
- `vilda_centile_live_view.js` — legenda „dane z gabinetu” / „dane od pacjenta” (licznik ustępuje miejsca), dymek
  „◇ od pacjenta · wiek”, „Waga 74,6 kg”, data; kursor i strzałki przeskakują także na pomiary z dziennika;
- `vilda_professional_summary.js` — `laterPatientWeight`, `reportedWeightNode` (linijka w wierszu „Waga”), odświeżenie
  karty po zmianie dziennika;
- `vilda_cykle_leczenia.js` — trzecia część pliku, `window.VildaAdvDziennik`: bloki tylko do odczytu `.adv-dz-row`
  w `#advMeasurements` (tylko lista z nagłówkiem `#advHistoryToggle`, strona główna). Nie osobny plik: nowy wpis
  precache przekroczyłby budżet instalacji SW (600 żądań, `tests/unit/sw-precache-stron.test.mjs`);
  `vilda_adv_history_collapse.js` — `blokiDziennika` (liczy bloki do nagłówka, ich nie tworzy);
- `vilda_trajectory_analysis.js` — `zDziennikiemStrony`, `analyze` przy `input.dziennikStrony`.

Wstawki w plikach zminifikowanych:

```
// vilda_advanced_growth.js — wejście analizy trajektorii karty zaawansowanej
//    było:  TJ9=window.VildaTrajectoryAnalysis.analyze({measurements:or,
//    jest:  TJ9=window.VildaTrajectoryAnalysis.analyze({dziennikStrony:!0,measurements:or,
// vilda_summary_cards.js — karta „Porównanie z poprzednim pomiarem”
// 1. żetony:  …'<span id="porownanieKontekst" …></span>');
//      jest:  …'<span id="porownanieKontekst" …></span>','<span id="porownaniePacjent" class="porownanie-chip porownanie-chip--pacjent" hidden></span>');
// 2. updatePrevSummaryDiff: kEl=…("porownanieKontekst"),pEl=…("porownaniePacjent"),…;pEl&&(pEl.hidden=!0,pEl.textContent="");
// 3. po pasku „kontekst:”: const Sd_dzOdc=Dz.pomiaryOdcinka([{ageMonths:t.ageMonths,weight:t.weightKg},{ageMonths:A*12,weight:s}],t.ageMonths,A*12),
//    Sd_romb=…; żeton: romb + Dz.opisOdcinka(n)
// 4. wiersz: po podpisie „Dziś” — w.klucz==="masa": span.pt-s.pt-pacjent (romb + Dz.opisMasyOdPacjenta(ostatni))
// inline_index_04.js — buildCentilePageCanvas / generateCentileChart
// 1. parametry:  …legacyLayout:__legacyLayout}){  →  …legacyLayout:__legacyLayout,pomiaryDziennika:__dz04}){
// 2. po serii wagi (przed „wagaiwzrost.pl”): (function(){if(__dz04!==!0)return;…Dz.rysujPdf(n,{minX:e,maxX:t,
//    height:{px:220,py:me+80,pw:ce-220,ph:ue-160,minY:w,maxY:A},weight:{px:220,py:Ge+80,pw:ce-220,ph:Ae-160,minY:M,maxY:u},
//    legend:{x:oe/2,y:le-24},current:{ageMonths:_,weight:X,height:ne},measurements:advancedGrowthData.measurements})})(),
// 3. generateCentileChart: …suppressSummaryBox:!!t}) → …suppressSummaryBox:!!t,pomiaryDziennika:!t})
//    (siatka „zewnętrzna” — inne dane niż pacjent strony — i producenci modelOnly nie rysują dziennika)
```

`index.html`: `<span id="advHistoryPatient" class="porownanie-chip adv-history-patient" hidden>` obok licznika
„Poprzednich pomiarów”. CSS: `vilda_centile_live_panel.css` (klucz kropki i rombu,
data w dymku), `vilda_professional_summary.css` (`.professional-summary-reported`), `inline_index_00.css` (`.adv-dz-*`,
`.adv-history-patient`, `#advResults .vtap-pac-l` schowany jak na makiecie), `style.css` (`.porownanie-chip--pacjent`,
`.vilda-romb-pacjent`, `.pt-s.pt-pacjent`).

**Granice.** Sejf, dziennik, zapis wizyty, autozapis i `collectAdvancedMeasurements()` bez zmian — pomiary z dziennika
są tylko rysowane i pokazywane. Bez zmian: Karta pacjenta (temat C), strona „standardowa” PDF, karta „Obliczenia
wzrostowe” (tryb podstawowy). Wersje `?v=`, precache i `SW_VERSION` ustawił `npm run podbij-wersje`. Sprostowanie
(2026-11-23): DocPro ładuje te same pliki, więc zmiany działają także tam (poza blokami „Poprzednich pomiarów”) — patrz
łatka P-OTYLOSC-STRONA-2 niżej; siatki Palczewskiej (własny przycisk) dostały romby w P-OTYLOSC-STRONA-2.

## Łatka P-OTYLOSC-STRONA-2 — romby i legenda w PDF siatek Palczewskiej; DocPro (`vilda_cykle_leczenia.js` 13 → 14, `inline_index_07.js` 16 → 17, `vilda_centile_landscape.js` 2 → 3, 2026-11-23, polecenie właściciela)

Przy źródle Palczewska PDF tworzy osobny przycisk (`generatePalczewskaCentileCharts`, `Re` w `inline_index_07.js`), nie
`generateCentileChart`, więc łatka P-OTYLOSC-STRONA go nie obejmowała — ani 0–3 lata, ani 1–18 lat. Czytelne źródła:
`vilda_cykle_leczenia.js` — `rysujLegendePdf` wydzielona z `rysujPdf` (eksport `VildaDziennikOtylosci`);
`vilda_centile_landscape.js` — `buildPage` rysuje legendę pod stopką strony poziomej, gdy któryś wykres narysował romby.

```
// inline_index_07.js
// 1. Fe (jeden wykres 1–18 lat):  …modelOnly:__modelOnly}){  →  …modelOnly:__modelOnly,pomiaryDziennika:__dz07}){
// 2. Fe, po serii pomiarów, przed blokiem samego wzrostu (o==="height"&&…; adnotacje Kreatora zostają tuż po nim —
//    pilnuje tests/unit/publication-creator.test.mjs): (function(){if(__dz07!==!0||S)return;…Dz.rysujPdf(e,{minX:12,maxX:216,[o]:{px:te+120,
//    py:ne+80,pw:Z-220,ph:U-160,minY:F,maxY:R},legend (tylko strona pionowa):{x:Y/2,y:xe-175},current:{ageMonths:ve,
//    weight:l,height:f},measurements:advancedGrowthData.measurements});Me.dataset.vildaRomby=String(n)})(),
// 3. ze: destrukturyzacja …,pomiaryDziennika:__dzZ},__lay) i przekazanie do obu wywołań Fe (…layout:__lay,pomiaryDziennika:__dzZ})
// 4. Ie (0–3 lata): …userHeight:l,pomiaryDziennika:__dzI}) i do buildCentilePageCanvas …userHeight:l,pomiaryDziennika:__dzI===!0,
// 5. Re (przycisk strony): __a={…,pomiaryDziennika:!0} (1–18 lat, pion i poziom) oraz Ie({…,pomiaryDziennika:!0})
```

Siatki publikacyjne (`window.publicationCharts`), raport pacjenta i Kreator nie podają flagi — bez rombów. **DocPro**:
sprawdzone na prawdziwej stronie (e2e ST-8) — linijka pod „Waga”, romby na siatce „Podsumowania wyników” i analiza
trajektorii karty zaawansowanej z wpisami działają jak na stronie głównej (te same pliki); bloków „pomiar od pacjenta”
w „Poprzednich pomiarach” DocPro nie ma (`VildaAdvDziennik` tylko przy `#advHistoryToggle`). Decyzja właściciela 2026-11-23: DocPro
zostaje jak strona główna (analiza z masami od pacjenta).


## Łatka P-E2-MENARCHE — estradiol poniżej 18 lat: zakresy dorosłych po 5 latach od menarche (`lab_units_data.js` 42 → 43, `lab_unit_converter.js` 10 → 11, `vilda_lab_packages.js` 10 → 11, `inline_przelicznik_jednostek_00.css` 17 → 18, `przelicznik-jednostek.html`, 2026-11-19, decyzje właściciela)

Opis działania, przypadki, dowody i ograniczenia: `docs/clinical/ALGORITHMS.md`, wpis „LAB-E2-MENARCHE”. Zmiany wprowadzono wprost w artefaktach, czytelnymi blokami; żadnego pliku nie przebudowano z dawnych źródeł ani nie minifikowano ponownie.

`lab_units_data.js` — tylko czytelny blok polityki w deskryptorze estradiolu (plik poza nim pozostaje zminifikowany i bez zmian):

```js
reference_selection_policy: {
  id: 'estradiol-matched-reference-only',
  version: '2026-11-19.1',               // było '2026-10-28.1'
  // require_matched, chronological_age, context_pl, adult_female_context — bez zmian
  gynecological_age: {                    // nowy blok: próg, zakres wieku menarche, wybory i teksty jako dane
    id: 'e2-gynecological-age-qualification', when: { sex: 'F' }, menarche_key: 'menarche_age_years',
    menarche_min_years: 2, menarche_max_years: 20, adult_context_after_years: 5,
    adult_context_min_menarche_years: 8,  // R9 (decyzja nr 5): najniższy wiek menarche, od którego reguła działa — osobno od zakresu wpisu 2–20
    contexts_not_applicable_below_adult_age: ['postmenopause'],
    pregnancy_contexts: ['pregnancy_t1', 'pregnancy_t2', 'pregnancy_t3'],
    context_pl: '…', basis_pl: 'Od menarche: {years} lat (≥\u00a0{threshold}) — …', source_note: '…'
  }
}
```

Wiersze `reference_ranges_si`, jednostki, `default_range_si` i `LabUnitsData.version` (2.0.2) są nietknięte — pilnuje tego skrót danych w `tests/fixtures/lab-selection-inne-badania-baza.json`.

`lab_unit_converter.js` — czytelne funkcje dopisane przed `copyContextReference` (część czytelna pliku): `listed`, `knownBelowAdultAge`, `yearsDownText`, `gynecologicalAge`, `gynecologicalBasisText`, `qualifyGynecologicalAge`, `markGynecologicalBasis`, `copyReferenceBasis`, `sharedPhasePolicy`, `referenceContext`; `selectContextReference` dostał trzeci argument `minor`. Stan reguły (`gynecologicalAge`) ma pole `early` — menarche poniżej `adult_context_min_menarche_years` nie kwalifikuje; `referenceContext` oddaje tę granicę i powód braku kwalifikacji (`not_qualified_reason`: `menarche_not_recorded`, `below_gynecological_age`, `menarche_before_min_age`). W zminifikowanym wierszu cztery wstawki:

```js
// U() = selectRange:
//    było:  e=qualifiedAge.patient;var qualifiedContext=selectContextReference(r,e);
//    jest:  e=qualifiedAge.patient;var gynecological=qualifyGynecologicalAge(r,e);e=gynecological.patient;var qualifiedContext=selectContextReference(r,e,gynecological.minor);
// $() = evaluate:
//    było:  copyContextReference(l,o);return o?(
//    jest:  copyContextReference(l,o);copyReferenceBasis(l,o);return o?(
// obiekt API:
//    było:  selectRange:U,rangesForOverride:C,                       …version:"2.0.3"
//    jest:  selectRange:U,referenceContext:referenceContext,rangesForOverride:C,   …version:"2.0.4"
```

Dla każdego badania poza estradiolem `selectRange` i `evaluate` dają wyniki identyczne jak przed zmianą (macierz 33 badań × 4992 kontekstów, `tests/unit/lab-e2-menarche.test.mjs`).

`vilda_lab_packages.js` (czytelne źródło, model 1.7.0 → 1.8.0, widok 1.9.0 → 1.10.0): `evaluateRow` zapamiętuje w `row.contextBasis` zdanie silnika `evaluation.reference_basis_pl`, gdy wynik wymaga kontekstu badania; `drawCard` rysuje je drugą notą `.lab-pkg-card-note` pod zdaniem o kontekście i uwzględnia w podpisie przerysowania karty. Gałąź `if (!view.lab) { … }` dostała klamry, żeby `else if (view.replaced)` nadal należało do niej (nota o zastąpionym badaniu bez zmian).

`przelicznik-jednostek.html` (czytelny skrypt strony):

```js
// markup panelu „zmień”: <label id="labOverrideMenarcheWrap" hidden>Wiek menarche [lata] <input type="text" id="labOverrideMenarcheAge" inputmode="decimal" …>
//                        <p id="labOverrideMenarcheNote" class="lab-override-note" role="status" hidden>
// readPubertyPatientContext: context.menarcheAgeYears — tylko gdy wiek menarche jest wpisany (ta sama kolejność źródeł co początek pokwitania)
// applyMenarcheAge(p, source, local): p.menarche_age_years (pole lokalne > dane), p._shared_menarche, p._menarche_overridden;
//    local: null = pole puste, liczba = wpis, NaN = wpis, który nie jest zwykłą liczbą dziesiętną (zastępuje dane, silnik go nie przyjmie);
//    wołane w bloku estradiolu getEffectivePatient (z localOverride.menarche) i getPackagePatient (bez wpisu lokalnego)
// referenceContextFor(pacjent) → LabUnitConverter.referenceContext(wybrane badanie, pacjent)
// applyReferenceAvailability(p) — ostatni krok getEffectivePatient, jedno miejsce dla wszystkich odbiorców pacjenta:
//    wybór fazy niedostępny wg silnika → p.cycle_phase = null (zapamiętany localOverride.cycle_phase zostaje);
//    p._menarche_applied (wpis dotyczy badania i pacjentki i silnik go przyjął) oraz p._has_override
// localOverride.menarche: czyszczone w resetLocalPatientOverride, przy zmianie płci w updateLifespan i dla płci M w onOverrideChange
// describePatient: CYCLE_PHASE_SUMMARY (ciąża słowami); „menarche 11,0” (formatMenarcheAge) tylko przy p._menarche_applied
// buildClinicalHint: wiersz reference.basis_pl (+ dopisek o „Zmień ▼" przy nieznanej fazie)
// przed renderPatientSummary: overrideNumberTyping, commitCyclePhaseAvailability, renderCyclePhaseOptions, renderMenarcheOverrideState
//    (nota R9 „…menarche przed ukończeniem 8 lat (3,0)…” wybierana po reference.not_qualified_reason; liczba 8 z odpowiedzi silnika)
// renderPatientSummary: commitCyclePhaseAvailability() PRZED wcześniejszym powrotem dla badań z własnym formularzem
//    (LH, FSH, inhibina B, testosteron) — poza odświeżeniem w trakcie wpisywania liczby
// onOverrideChange(event): wpis pola — po obcięciu spacji /^\d+(?:[.,]\d{0,2})?$/ (sam separator na końcu = niedokończony zapis liczby całkowitej), inaczej NaN; zdarzenie „input”
//    ustawia overrideNumberTyping na czas odświeżenia (zapamiętany wybór fazy i jego opcja zostają)
// onOverrideNumberCommitted: „change” i „blur” pól wieku, miesięcy i wieku menarche → tylko renderPatientSummary()
//    (zatwierdza wybór i odświeża opis; nie rysuje wyniku, żeby kliknięcie w wynik po wyjściu z pola nie ginęło)
```

Strona nie ma kopii reguły: próg, granicę wieku, zakres wieku menarche i listę niedostępnych wyborów bierze z odpowiedzi `LabUnitConverter.referenceContext`.

`inline_przelicznik_jednostek_00.css` — jedna reguła, bo etykieta panelu ma własne `display`:

```css
.lab-patient-override label[hidden],
.lab-patient-override .lab-override-note[hidden] { display: none; }
```

**Granice.** Bez nowych stylów ustawianych wprost na elementach (`tests/fixtures/style-elementow.json` bez zmian: nowe pole i nota chowają się atrybutem `hidden`). `vilda_lab_range_snapshot.js` i `vilda_vault.js` bez zmian — format zapisanego zakresu się nie zmienił, a dawne zapisy nie są przeliczane. Wersje `?v=`, precache i `SW_VERSION` ustawił `npm run podbij-wersje`.

## Łatka P-KARTA-LECZENIE, etap 1 — zakładka „Leczenie” i pasek leczenia (`vilda_auth_ui.js` 574 → 575, `vilda_auth_ui.css` 86 → 87, 2026-11-20, decyzje właściciela)

Czytelne źródło: `vilda_auth_ui.js` — nowy czytelny blok P-KARTA-LECZENIE zaraz po funkcji `jl` (przed `function Pl(`):
`Kl_IKONA`, `Kl_zakladka` (biała lista: „leczenie” bez zakładki → „antro”), `Kl_daneGh`, `Kl_daneOb` (części paska
z obiektów wyjściowych bloków), `Kl_kolejnosc` (D2), `Kl_ustaw`/`Kl_miesci`/`Kl_krok`/`Kl_dopasuj` (jedna/dwie linie,
stopnie tekstu klasami `vilda-kl-pasek--r1…r3`, odrzucanie ostatnich części), `Kl_pasek` (przycisk), `Kl_przewin`
(przewinięcie kontenera Karty) i `Kl_leczenie` (zakładka, treść, paski; obserwator rozmiaru pasków). Czytelna `Ob_dz`
dostaje 7. argument `Kl_po`. Gdy blok rzuci wyjątek (`czesci` w `Ob_dz`, `wl`/`kl` w `Kl_leczenie`), jego obiekt
wyjściowy jest czyszczony — pasek nie pokazuje wartości ani oceny bloku, który się nie narysował (`Ob_b` wypełnia
wyjście przed wykresem). Opis: `docs/clinical/ALGORITHMS.md`, wpis P-KARTA-LECZENIE; plan: `docs/KARTA_LECZENIE_PLAN.md`.

```
// vilda_auth_ui.js — wl (podsumowanie GH): obiekt wyjściowy
// 1. function wl(t){ → function wl(t,Kl_wy){
// 2. przed v=e("div",{class:"vilda-gh-summary-head"},…): Kl_odz=s?"Leczony IGF-1 (mekasermina)":"Leczony hormonem wzrostu (rhGH)",
//    Kl_st=o?"leczenie zako\u0144czone":"aktywne", — odznaka i znacznik stanu używają Kl_odz i Kl_st (teksty bez zmian)
// 3. return e("div",{class:"vilda-gh-summary"},…) → return Kl_wy&&(Kl_wy.odznaka=Kl_odz,Kl_wy.stan=Kl_st,
//    Kl_wy.zakonczone=!!o,Kl_wy.dawka=u==="\u2014"?"":u),e("div",{class:"vilda-gh-summary"},…)
// vilda_auth_ui.js — kl (Dane analityczne GH)
// 4. function kl(t,a,n,r,o){ → function kl(t,a,n,r,o,Kl_wy){
// 5. po var z=y!=null&&x!=null?x-y:null; : Kl_wy&&(Kl_wy.czas=Gk&&W>0?W+" mies.":"",
//    Kl_wy.tempo=F!=null&&!(Fo&&Fo.krotki)?qt(F,1)+" cm/rok":"",Kl_wy.dhsds=z!=null?be(z,"",2):"");
// vilda_auth_ui.js — Cl (podsumowanie otyłości)
// 6. function Cl(t){ → function Cl(t,Kl_wy){; Kl_odz/Kl_st przed y=e("div",{class:"vilda-gh-summary-head"},…) jak w 2.;
//    return …[y,x,Ob_h,Ob_z,Ob_u]) → return Kl_wy&&(…,Kl_wy.dawka=p==="\u2014"?"":p),e(…)
// vilda_auth_ui.js — Ml / Ob_b (Dane analityczne — otyłość)
// 7. function Ml(t,a,n,Ob_dzs){ → function Ml(t,a,n,Ob_dzs,Kl_wy){; function Ob_b(Ob_m){var o=… →
//    function Ob_b(Ob_m,Kl_out){var Kl_red=null,Kl_rv,Kl_k,o=…
// 8. kafelek „Redukcja do oceny”: wartość zapamiętana (…"Redukcja do oceny",Kl_rv=K!=null?…), po nim
//    ,Kl_red=ot[ot.length-1],ot.push(fe("","Pr\xF3g ChPL",… (liczba ot.push(fe( bez zmian — strażnik R6)
// 9. werdykty „przed oknem”, „wystarczająca”, „niewystarczająca”: krotko:Kl_k="oce\u0144 po "+L,
//    title:"Przed oknem oceny \u2014 "+Kl_k (analogicznie „kontynuowa\u0107 leczenie”,
//    „wg ChPL odstawi\u0107 i ponownie oceni\u0107”) — tytuły bez zmian, budowane z krótkiej formy
// 10. przed var lt=ot.slice(); : Kl_out&&(Kl_out.czas=Ob_g&&D!=="\u2014"?D+" "+M:"",
//     Kl_out.redukcja=Kl_red&&ot.indexOf(Kl_red)>=0&&K!=null?{miara:P,tekst:Kl_rv}:null,
//     Kl_out.ocena=!Ob_m.end&&gt&&gt.krotko?{cls:gt.cls,ic:gt.ic,tekst:gt.krotko}:null);
// 11. Ob_b(Ob_C[Ob_C.length-1]) → Ob_b(Ob_C[Ob_C.length-1],Kl_wy) (przełącznik cykli woła Ob_b(l) bez wyjścia)
// vilda_auth_ui.js — jl (karta „wg notatek”)
// 12. function jl(t,a){ → function jl(t,a,Kl_n,Kl_wy){; z tablicą notatek Kl_n karta powstaje od razu (wewnętrzna
//     Kl_buduj — dawne ciało .then(function(l){…})), bez niej — jak dotąd po odczycie notatek z sejfu;
//     Kl_odz/Kl_st przed h=e("div",{class:"vilda-gh-summary-head"},…); wyjście: odznaka, stan, zakonczone=!p, dawka
// vilda_auth_ui.js — showPatientCard (se)
// 13. przed Ft=e("div",{class:"vilda-patient-tabs",…}): KlL=Kl_leczenie({patientId:t,rekord:s,plec:S,zaawansowane:y,
//     siatka:h,notatki:GdNotatki,user:m,zakladka:at(Kl_IKONA,"Leczenie")}); lista zakładek [Et,KlL?KlL.zakladka:null,Bt,…]
// 14. ua(): [Et,KlL&&KlL.zakladka,Bt,…].filter(Boolean) i [Nt,KlL&&KlL.tresc,Ct,…].filter(Boolean)
// 15. przed CarePatientTab.addEventListener(…): KlL&&KlL.zakladka.addEventListener("click",function(){ua("leczenie");
//     ia({screen:"card",patientId:t,tab:"leczenie"})});
// 16. biała lista activeTab: …==="antro"||r.activeTab==="leczenie"&&KlL||…; Ka.tab: Kl_zakladka(r&&r.activeTab,KlL)||"antro";
//     xa.restoreTab: ua(Kl_zakladka(ct,KlL)||"antro")
// 17. Cs: trzy wywołania wl/kl/Ob_dz nad Ft → KlL?KlL.paski:null,Ft,Nt,KlL?KlL.tresc:null,Ct,…
// vilda_auth_ui.js — Ob_dzNotatki (czytelne)
// 18. button[data-tab="antro"] → button[data-tab="leczenie"] (zapas: "antro"); sekcja.scrollIntoView(…) → Kl_przewin(sekcja)
```

`vilda_auth_ui.css`: rozdział „P-KARTA-LECZENIE, etap 1” na końcu pliku — `.vilda-kl-paski`/`.vilda-kl-gh`
(`display: contents`), `.vilda-kl-tresc` (kolumna z odstępem 18 px jak Karta), `.vilda-kl-pasek*` i `.vilda-kl-pigulka*`
(kolory podsumowania i pola oceny; `!important` przy szczegółowości 0-2-0 jak `.vilda-gha-btn`), `--dwie` (dwie linie),
`--r1…--r3` (stopnie tekstu), siedem zakładek z zawijaniem w wierszu (`.vilda-patient-tabs:has(>…[data-tab=leczenie])`).

**Granice.** Bez nowego pliku ładowanego przez strony; `vilda_cykle_leczenia.js` i `obesity_response_criteria.js` bez
zmian; sejf, dziennik, zapis i synchronizacja bez zmian; style tylko klasami (bez stylów wpisanych w elementy). Klasy,
których szukają testy i moduły (`.vdo`, `.vilda-gha-btn`, `.vilda-gh-summary`, `.vilda-oba-verdict`, `.vilda-ob-dz`),
bez zmian; pasek ma własne klasy (`.vilda-kl-*`), żeby lokatory bloków nie trafiały w pasek. Wersje `?v=`, precache
i `SW_VERSION` ustawił `npm run podbij-wersje`.

## Łatka P-GH-WZNOWIENIE, część 1 — kursy GH od wznowienia w Karcie (`vilda_auth_ui.js` 575 → 576, `growth-basic-module.js` 24 → 25, 2026-11-20, decyzje właściciela)

Czytelne źródło reguły: `vilda_trajectory_analysis.js` — `ghKursy` (eksport `VildaTrajectoryAnalysis.ghKursy`; z niej
`therapyIntervals`), `kursyZPrzerwa` (dawna reguła, już tylko zapas kursów otyłości). W `vilda_auth_ui.js` nowy czytelny
blok P-GH-WZNOWIENIE zaraz po funkcji `jl` (przed blokiem P-KARTA-LECZENIE): `Gw_BEZ_WLACZENIA`, `Gw_kursy` (kursy
z modułu trajektorii; bez modułu — null), `Gw_biezacy` (bieżący kurs przy > 1 kursie, inaczej null — Karta liczy jak
dotąd), `Gw_znacznik` („kurs k z N”, wygląd „cykl k z N” z `Ob_css`), `Gw_infoW2` (treść ramki W2), `Gw_wgWieku`
(punkty wg wieku, stabilnie), `Gw_pasy` (pas na kurs; jeden kurs — z punktów wg wieku), `Gw_numerKursu` (numer kursu
punktu trendu), `Gw_punktyProgramu` (program trendu z bieżącego kursu; jeden kurs — z punktów wg wieku). Opis:
`docs/clinical/ALGORITHMS.md`, wpis P-GH-WZNOWIENIE, część 1.

```
// vilda_auth_ui.js — wl (podsumowanie GH)
// 1. pętla Włączenia/Zakończenia po posortowanych n (było: po tablicy a); po niej:
//    var Gw=Gw_biezacy(a),Gw_p=Gw?Gw.kurs.punkty:n;Gw&&(r=Gw.kurs.wlaczenie,o=Gw.kurs.b!=null?Gw_p[Gw_p.length-1]:null);
//    var Gs=r;r||(r=Gw_p[0]);                                         (było: var Gs=r;r||(r=n[0]);)
// 2. znacznik stanu: …text:Kl_st})]) → …text:Kl_st}),Gw?Gw_znacznik(Gw):null])
// 3. h("Punkty kontrolne",String(a.length)) → h("Punkty kontrolne",Gw?Gw_p.length+" w kursie ("+a.length+" łącznie)":String(a.length))
// 4. ramka P-GH-BEZ-STARTU: text:"Brak punktu włączenia…" → text:Gw?Gw_infoW2(Gw):"Brak punktu włączenia…"
// vilda_auth_ui.js — kl (Dane analityczne GH)
// 5. pętla Włączenia po posortowanych d (było: po tablicy l); po niej:
//    var Gw=Gw_biezacy(l),Gw_d=d,Gw_w2=!!Gw&&Gw.bezWlaczenia;Gw&&(d=Gw.kurs.punkty.slice(),l=d,c=Gw.kurs.wlaczenie);
// 6. var w=u!=null&&h!=null?h-u:null → var w=!Gw_w2&&u!=null&&h!=null?h-u:null; etykieta „Przyrost od Włączenia”
//    i podpis Gw_BEZ_WLACZENIA przy W2
// 7. var z=y!=null&&x!=null?x-y:null; → var z=!Gw_w2&&y!=null&&x!=null?x-y:null; podpis ΔhSDS Gw_BEZ_WLACZENIA przy W2
// 8. „Wiek kostny (ost.)”: pętla po Gw_d (cała historia, jak dotąd) zamiast d
// 9. createTextNode("Wzrastanie") → createTextNode("Wzrastanie"+(Gw?" — kurs "+Gw.numer+" z "+Gw.liczba:""))
// vilda_auth_ui.js — Pl (Trend leczenia GH), ml i gl (wykresy)
// 10. var l=[] → var l=[],Gw_nr=Gw_numerKursu(a); w punkcie trendu: var Gw_n=Gw_nr(u);Gw_n!==void 0&&(h.Gw_kurs=Gw_n)
// 11. program: pętla po Gw_punktyProgramu(a) zamiast a
// 12. ml: else if(P.Gw_kurs!==t[L-1].Gw_kurs)K+=" M "+… (linia dawki przerwana między kursami)
// 13. gl: if(!(P==null||L==null)) → if(!(P==null||L==null||f.Gw_kurs!==K.Gw_kurs)) (bez odcinka między kursami)
// vilda_auth_ui.js — showPatientCard (siatki)
// 14. Yt=Lt(s.ghTherapyPoints,"GH","#0F6E56") → Yt=Gw_pasy(s.ghTherapyPoints,function(pe){return Lt(pe,"GH","#0F6E56")})
// 15. Ne=[Yt,ke].filter(Boolean) → Ne=[].concat(Yt||[],ke||[])
// 16. _cx9: …,redKursy:ae._vildaCmpCtx.redKursy} → …,redKursy:ae._vildaCmpCtx.redKursy,ghKursy:ae._vildaCmpCtx.ghKursy}
// vilda_auth_ui.js — panel „Porównanie pomiarów” (renderPanel)
// 17. nowa function ctxGhKursy(cx,ovlM) przed renderPanel (suma pokryć cx.ghKursy; bez listy — koperta cx.gh)
// 18. var ghM=cx?ovlM(cx.gh):0, → var ghM=ctxGhKursy(cx,ovlM),

// growth-basic-module.js — kontekst analizy trajektorii (z)
//    było:  k9&&(k9.gh&&(c9.gh=k9.gh),k9.red&&(c9.red=k9.red),typeof k9.mpSds=="number"
//    jest:  k9&&(k9.gh&&(c9.gh=k9.gh),k9.red&&(c9.red=k9.red),/* P-GH-WZNOWIENIE … */k9.ghKursy&&(c9.ghKursy=k9.ghKursy),
//           k9.redKursy&&(c9.redKursy=k9.redKursy),typeof k9.mpSds=="number"      (jak vilda_advanced_growth.js)
```

**Granice.** Jeden kurs (albo brak `VildaTrajectoryAnalysis.ghKursy`) — `Gw_biezacy` daje null i wszystkie gałęzie liczą
jak dotąd; jedyna zmiana przy jednym kursie: „Włączenie” = pierwsze „start” wg wieku, nie wg kolejności tablicy (wynik inny
tylko przy dwóch Włączeniach w otwartym kursie — scalone duplikaty). Punkty trendu jednego kursu nie dostają pola
`Gw_kurs`. Bez nowego pliku ładowanego przez strony i bez nowych stylów (znacznik i ramka mają dotychczasowy wygląd);
DocPro (`gh_therapy_monitor.js`, `vilda_gh_punkty.js`, odcinki, B.64), sejf, Terminarz i Historia bez zmian (część 2).
Wersje `?v=`, precache i `SW_VERSION` ustawił `npm run podbij-wersje`.

## Łatki P-GH-WZNOWIENIE, część 2 — wznowienie leczenia GH w DocPro (`gh_therapy_monitor.js` 64 → 65, `gh_therapy_segments.js` 5 → 6, `gh_igf_therapy.js` 33 → 34, `vilda_auth_ui.js` 576 → 577; czytelne `vilda_gh_punkty.js` 6 → 7, `vilda_gh_punkt_z_wiersza.js` 3 → 4; 2026-11-20, decyzje właściciela)

Czytelne źródło reguły wpisu: `vilda_gh_punkty.js` (wersja 4: `sprawdzRodzaj` z `opcje.wiekM`, `dostepneRodzaje` z kluczem
`continue` i wariantem `{ wsteczny: true }`, `wiekMiesZPol`, `gotowe({ kursy: true })`) i `vilda_gh_punkt_z_wiersza.js`
(`rodzajeWWieku`, `stanPrzycisku` z rodzajami, `przygotujPunkt` z wiekiem wiersza). Reguła kursów: `ghKursy` w
`vilda_trajectory_analysis.js` (część 1, bez zmian). Opis: `docs/clinical/ALGORITHMS.md`, P-GH-WZNOWIENIE, część 2.
Zminifikowane pliki zmienione wprost w artefakcie kotwicami występującymi dokładnie raz (skrypty łatek odtwarzają wynik
z `origin/audyt` 8350126); bez ponownej minifikacji.

```
// gh_therapy_monitor.js — czytelny blok przed function F() (renderGHTherapyTable): GH_PODPOWIEDZ_BEZ_STARTU,
//   GH_PODPOWIEDZ_WZNOWIENIE, ghKursyMonitora (kursy z VildaTrajectoryAnalysis.ghKursy i wiersze tabeli w ich kolejności;
//   wpis spoza kursów w miejscu wg wieku; null bez modułu), ghWiekKursuTekst, ghOpisKursu („Kurs k — wznowienie w wieku …”
//   / „Kurs k — bez Włączenia (…)”), ghWierszKursu (tr.gh-kurs-row), ghSeparatorKursu, ghProgramKursu, ghKursProgramu
//   (przy edycji — kurs edytowanego punktu), ghPodpowiedzKursu, ghGrupyKursow, ghOznaczKurs (Gw_kurs, Gw_naglowek),
//   ghSeparatorMetryki, ghMetrykiBiezacegoKursu, ghWiekNowegoPunktu, ghRodzajeWsteczne (bramka Gpb)
// 1. Gpb:   A&&A.wersja===3&&                      → A&&A.wersja===4&&
// 2. He:    sprawdzRodzaj(window.ghTherapyPoints,e,{pomin:x})  → …,{pomin:x,wiekM:ghWiekNowegoPunktu(Gpk,x)})
// 3. ghAddRetroPoint: sprawdzRodzaj(window.ghTherapyPoints,o) → …,o,{wiekM:Gpk.wiekMiesZPol(#ghRetroAge,#ghRetroAgeMonths)})
// 4. ghRetroSyncTypeOptions (i): przed dawnymi opcjami if(ghRodzajeWsteczne(a,o))return;
// 5. F(): const r={start:0,continue:1,end:2},i=Gpo().sort(…) → const Gwk=ghKursyMonitora(Gpo()),r=…,i=Gwk?Gwk.wiersze.map(…):Gpo().sort(…)
// 6. F(): wiersz programu: …break}Gwk&&Gwk.wiele&&(o=ghProgramKursu(Gwk.biezacy));if(!o&&i[0]…
// 7. F(): i.forEach(o=>{ghSeparatorKursu(t,Gwk,o)&&(a=null);if(a!=null&&o.drug…   (zmiana preparatu w obrębie kursu)
// 8. F(): #therProg: …(l=i[0].program),Gwk&&Gwk.wiele&&(l=ghProgramKursu(ghKursProgramu(Gwk))||l),l&&(o.value=l)…
// 9. F(): #ghTherapyStartHint: tekst i widoczność z ghPodpowiedzKursu (bez modułu — dawny warunek i dawny tekst)
// 10. ae(): po sortowaniu const Gwk=ghKursyMonitora(e),Gwg=Gwk&&Gwk.wiele?ghGrupyKursow(Gwk):[e];
//     baza (e.find start) i pętla metryk w for(const Gwe of Gwg){…Gwe.find…Gwe.forEach(…),Gwk&&Gwk.wiele&&ghOznaczKurs(n,Gwe)}
//     (jeden kurs albo brak modułu — jedna grupa = cała lista, ta sama ścieżka co dotąd)
// 11. de(): e.forEach((i,Gwi)=>{ghSeparatorMetryki(n,i,e[Gwi-1]);…   Bg1(e) → Bg1(ghMetrykiBiezacegoKursu(e))
// 12. arkusz w znaczniku Re(): #ghTherapyMonitorCard tr.gh-kurs-row > td{…} (bez stylów wpisanych w elementy)

// gh_therapy_segments.js — ghSegmentByDrug (_):
//   po filtrze punktów: var Kw=e.poKursach===!1?null:kursyOdcinkow(a);if(Kw)return odcinkiKursow(Kw,r);
//   dawna treść (sortowanie, grupowanie po pełnej nazwie preparatu, tempo z VildaTempoWzrastania.odcinek) przeniesiona
//   bez zmian do function odcinkiPunktow(a,r); nowe kursyOdcinkow (≥ 2 kursy z ghKursy, punkty bez wieku na początek
//   kursu 1) i odcinkiKursow (odcinki każdego kursu, pole kurs, zmiany preparatu w obrębie kursu)

// gh_igf_therapy.js — Qe (wizyta kontrolna):
//   było:  return Array.isArray(e)&&e.length?e[e.length-1]:null
//   jest:  return Array.isArray(e)&&e.length?ghOstatniPunktWgWieku(e):null
//   nowa function ghOstatniPunktWgWieku(e): ostatni punkt ostatniego kursu ghKursy; bez modułu albo kursów — e[e.length-1]

// vilda_auth_ui.js — czytelny blok P-GH-WZNOWIENIE (część 1):
//   Gw_infoW2: „… Czas leczenia, przyrost i ΔhSDS od wznowienia liczymy od punktu „Włączenie leczenia”, którego ten kurs
//   nie ma.” → „… Dopisz punkt „Włączenie leczenia” w DocPro (monitor terapii), by liczyć czas leczenia, przyrost i ΔhSDS
//   od wznowienia.”; komentarz bloku zaktualizowany
//   wl (podsumowanie GH): x.ghSegmentByDrug(a) → x.ghSegmentByDrug(a,{poKursach:!1})  (łańcuch „Preparaty (historia)”
//   z całej historii, jak dotąd)
```

**Granice.** Jeden kurs (albo brak `VildaTrajectoryAnalysis.ghKursy`): metryki, B.64, odcinki i program monitora idą dawną
ścieżką kodu; bez modułu kursów tabela i podpowiedź jak dotąd, a `VildaGhPunkty.sprawdzRodzaj` odmawia zapisu z prośbą
o odświeżenie strony (bez powrotu do dawnej reguły). Nowe pola: wiersze metryk przy ≥ 2 kursach (`Gw_kurs`, `Gw_naglowek`),
odcinki przy ≥ 2 kursach (`kurs`). Bez nowego pliku ładowanego przez strony; style w arkuszu karty monitora (znacznik `Re`),
bez nowych zapisów stylu w elementach. Sejf, Historia, edytor notatki i lista pacjentów bez zmian. Wersje `?v=`, precache
i `SW_VERSION` ustawił `npm run podbij-wersje`.

## Łatka P-KARTA-LECZENIE, etap 2 — karta leczenia otyłości z przełącznikiem (`vilda_auth_ui.js` 577 → 578, `vilda_auth_ui.css` 87 → 88, czytelne `vilda_cykle_leczenia.js` 12 → 13, 2026-11-21, makieta zaakceptowana przez właściciela)

Czytelne źródło: `vilda_auth_ui.js` — nowy czytelny blok P-KARTA-LECZENIE, etap 2 zaraz po bloku etapu 1 (po
`Kl_leczenie`, przed `function Pl(`): `Ko_licznik`, `Ko_widoki` (wybrany widok karty per pacjent), `Ko_CZESTOSC`
(częstość leku jak `products[…].frequency` katalogu `obesity_therapy.js`), `Ko_zapomnij`, `Ko_czestosc` (lek rozpoznany
przez `ObesityResponseCriteria.resolveDrug`), `Ko_dawkaOd` („od DD.MM.RRRR” dawki), `Ko_pierwszeZdanie` (pierwsze zdanie
opisu oceny), `Ko_punkty`, `Ko_kafel`, `Ko_podpisy` (łamanie podpisu kafelka na granicy części), `Ko_kafelki`,
`Ko_bezBmi` (ostatni wpis bez wzrostu przy ocenie z BMI/ΔbmiSDS),
`Ko_werdykt` (linia oceny) i `Ko_karta` (nagłówek z akcjami sekcji, przełącznik, widoki, „Szczegóły oceny”). Czytelne
`Ob_dz`, `Kl_leczenie` i `Ob_dzNotatki` zmienione w miejscu (opis niżej). `vilda_cykle_leczenia.js` (czytelny):
`sekcja(opcje)` z opcją `uklad: 'karta'` i `wyjscie` — addytywnie, bez opcji ten sam DOM co dotąd. Opis:
`docs/clinical/ALGORITHMS.md`, wpis „P-KARTA-LECZENIE, etap 2”; plan: `docs/KARTA_LECZENIE_PLAN.md`. Zminifikowane
miejsca zmienione kotwicami występującymi dokładnie raz; skrypty łatek (Python, `zamien` z licznikiem kotwicy) odtwarzają
wynik z `origin/audyt` e3efa99; bez ponownej minifikacji.

```
// vilda_auth_ui.js — Cl (podsumowanie otyłości): dane „Przeglądu” i „Analizy”; tryb karty bez siatki pól
// 1. return Kl_wy&&(…,Kl_wy.dawka=p==="—"?"":p),e("div",{class:"vilda-gh-summary"},[y,x,Ob_h,Ob_z,Ob_u])
//    → …,Kl_wy.dawka=…,Kl_wy.lek=c,Kl_wy.substancja=s,Kl_wy.punkty=Ob_k.pts.length,Kl_wy.punktyRazem=a.length,
//      Kl_wy.cykle=Ob_C.length,Kl_wy.dawkaOd=Ko_dawkaOd(Ob_k.pts),Kl_wy.glowa=y),
//      e("div",{class:"vilda-gh-summary"},[y,Kl_wy&&Kl_wy.karta?null:x,Ob_h,Ob_z,Ob_u])
// vilda_auth_ui.js — Ml / Ob_b (Dane analityczne — otyłość)
// 2. function Ob_b(Ob_m,Kl_out){var Kl_red=null,Kl_rv,Kl_k,o=… → …Kl_k,Ko_H,Ko_prog=null,o=…
// 3. H=Z!=null&&h>0?Z/h*100:null;T.push( → …:null;Ko_H=H;T.push(   („Redukcja BMI” z kafelka — H nadpisuje potem Ob_pkt)
// 4. ot.push(fe("","Pr\xF3g ChPL",…,ht.label)), → …,ht.label)),Ko_prog=ot[ot.length-1],
// 5. Kl_out.ocena=…:null);var lt=ot.slice(); → Kl_out.ocena=…:null,Kl_out.przeglad={czasK,czasV:D,czasJ:M,
//    wlData:Ob_g?_n(l.dateISO):"",wlWiek:Ob_g?ra(l):"",masaV:u!=null?qt(u,1):"—",masaJ,
//    redMasa:C!=null&&N!=null?be(C,"",1)+" kg ("+be(N,"%",1)+")":"",redMasaCls:z(C),od:Ob_g?"od włączenia":"od 1. punktu",
//    bmiV:v!=null?qt(v,1):"—",redBmi:Ko_H!=null?be(Ko_H,"%",1):"",
//    prog:Ko_prog&&ot.indexOf(Ko_prog)>=0&&ht.thresholdPct!=null?{miara:P,tekst:"≥"+ht.thresholdPct+"%"}:null,
//    werdykt:$&&gt?{cls:gt.cls,ic:gt.ic,tytul:gt.title,opis:gt.desc||""}:null,miara:P||"",bmiBrak:v==null,
//    ocena:Kl_out.redukcja,ocenaZ:Ob_po&&Ob_po.inny&&Ob_po.punkt?_n(Ob_po.punkt.dateISO)||"z wiekiem "+Ye(Ob_po.punkt)+" mies.":""});
//    var lt=ot.slice();   (ocenaZ — wpis z kafelka „Wzrost do oceny”, gdy ocena idzie z wpisu innego niż ostatni)
//    (te same zmienne, z których powstają kafelki i pole oceny; liczba ot.push(fe( bez zmian — strażnik R6)
// 6. st=e("div",{class:"vilda-gha-panel",style:"display:none;"},…) → st=e("div",Kl_wy&&Kl_wy.karta?{class:"vilda-gha-panel"}
//    :{class:"vilda-gha-panel",style:"display:none;"},…)
// 7. return rt.addEventListener(…),e("div",{style:"margin:2px 0 2px;"},[rt,st])} → return Kl_wy&&Kl_wy.karta?st:(…)}
//    (tryb karty: panel bez belki, rozwinięty — widok „Analiza”; przełącznik cykli bez zmian)
// vilda_auth_ui.js — Ob_seg (przełącznik cykli panelu)
// 7a. "aria-selected":l===o?"true":"false",text:"Cykl "… → …,"data-biezacy":l===o?"true":"false",text:"Cykl "…
//     („Szczegóły oceny” wraca nim do bieżącego cyklu, który opisuje linia „Przeglądu”)
// vilda_auth_ui.js — Ob_dz (czytelne)
// 8. Ko_uklad, Ko_jest(punkty); czesci(): Cl i Ml z flagą karta, Ko_karta({podsumowanie,sekcja,panel,wy,patientId});
//    karta się nie złożyła (wyjątek, podsumowanie bez rysunku) → null → Ko_uklad=false i rysunek jak w etapie 1
// 9. rysuj(): wy.sekcja; Ui.sekcja({…, uklad: ko ? "karta" : void 0, wyjscie: ko ? wy.sekcja : void 0})
// vilda_auth_ui.js — Kl_leczenie (czytelne): if (o && !o.tlo) Ko_zapomnij(o.patientId);
// vilda_auth_ui.js — showPatientCard (se): Kl_leczenie({…,zakladka:at(Kl_IKONA,"Leczenie")}) → …,tlo:GdTlo})
//    (odświeżenie po synchronizacji tej samej Karty zostawia widok karty leczenia)
// vilda_auth_ui.js — Ob_dzNotatki (czytelne): przed przewinięciem do .vdo — klik „Wpisy” karty leczenia
//    (.vilda-ko-seg [data-widok="wpisy"]), Kl_przewin(karta), fokus na „Wpisy”; bez karty — jak dotąd

// vilda_cykle_leczenia.js — sekcja(opcje), uklad: 'karta' (czytelne, addytywnie)
//    jakRozwiniete (stan łącza per pacjent); msgDodaj (komunikat „+ Kontynuacja”; bez opcji = msg); dawne (akapit
//    „Wpisy z dawnych wizyt…” — w karcie pod łączem); wstep / akcje / podpowiedz jako zmienne (ten sam DOM);
//    karta: o.wyjscie = { akcje (.vdo-head-actions.vdo-zewn), komunikat, liczba }, sekcja .vdo.vdo-karta
//    (aria-label „Wpisy leczenia”) bez .vdo-head, z jakDziala(patientId, [wstep, podpowiedz, dawne]) na początku
```

`vilda_auth_ui.css`: reguły przycisków sekcji (`.vdo .vdo-btn`, `:hover`, `:focus-visible`, `-docpro`, `-add`,
`-add:hover`, telefon 44 px) dostają drugi selektor `.vdo-zewn .vdo-btn…` (akcje nagłówka sekcji oddane karcie stoją
poza `.vdo`); rozdział „P-KARTA-LECZENIE, etap 2” na końcu pliku — nagłówek karty, przełącznik (`.vilda-ko-seg`, wygląd
`.vilda-oba-seg`), kafelki `.vilda-ko-kafel*` (wartości stylu `.vilda-gha-tile`; komputer 1 × 4, telefon ≤ 560 px 2 × 2),
podpisy (`.vilda-ko-sub--stos`), linia oceny `.vilda-ko-werdykt*` (kolory pola oceny), przyciski-łącza `.vilda-ko-link`
i `.vdo-jak` (`!important` przy szczegółowości 0-2-0 jak `.vilda-gha-btn`; telefon — cel dotyku 44 px), `.vdo.vdo-karta`
(sekcja bez własnego pudełka), `.vdo-jak*`, `.vilda-ko-cicha`, panel w „Analizie” bez pudełka.

**Granice.** Bez nowego pliku ładowanego przez strony; `obesity_response_criteria.js`, sejf, dziennik, zapis
i synchronizacja bez zmian; style tylko klasami (`tests/fixtures/style-elementow.json` bez zmian: widoki chowa atrybut
`hidden`). Kafelki i linia mają własne klasy (`.vilda-ko-*`), żeby lokatory kafelków panelu (`.vilda-gha-tile`) i pola
oceny (`.vilda-oba-verdict`) nie trafiały w „Przegląd”. GH, karta „wg notatek” (`jl`) i pacjent bez leczenia otyłości —
bez zmian. Wersje `?v=`, precache i `SW_VERSION` ustawił `npm run podbij-wersje`.

## Łatka P-KARTA-LECZENIE, etap 3 — karta leczenia GH z przełącznikiem (`vilda_auth_ui.js` 578 → 579, `vilda_auth_ui.css` 88 → 89, 2026-11-21, makieta zaakceptowana przez właściciela)

Czytelne źródło: `vilda_auth_ui.js` — nowy czytelny blok P-KARTA-LECZENIE, etap 3 zaraz po bloku etapu 2 (po
`Ko_karta`, przed `function Pl(`): `Kg_licznik`, `Kg_widoki` (wybrany widok karty GH per pacjent, osobno od `Ko_widoki`),
`Kg_zapomnij`, `Kg_punktyTrendu` (filtr punktów trendu — jeden dla `Pl` i karty), `Kg_maTrend` (karta ma „Trend dawki”
dokładnie wtedy, gdy `Pl` rysuje trend z punktów GH), `Kg_dawkaCz` (liczba, jednostka i podpis kafelka „Preparat
i dawka” z gałęzi, z których `wl` składa „Aktualną dawkę”), `Kg_cichyNaglowek`, `Kg_cichaAnaliza`, `Kg_kolor`,
`Kg_kafelki` (kafelki etapu 2: `Ko_kafel`, `Ko_podpisy`, `Ko_punkty`), `Kg_karta` (nagłówek, przełącznik, widoki,
`pokaz(widok)`), `Kg_grupa` (karta albo — po wyjątku — bloki jak w etapie 1), `Kg_opcjeKarty` i `Kg_poOtwarciu` (otwarcie
Karty z notatki GH). Czytelne `Kl_leczenie` zmienione w miejscu (opis niżej). Opis: `docs/clinical/ALGORITHMS.md`, wpis
„P-KARTA-LECZENIE, etap 3”; plan: `docs/KARTA_LECZENIE_PLAN.md`. Zminifikowane miejsca zmienione kotwicami
występującymi dokładnie raz; skrypty łatek (Python, `zamien` z licznikiem kotwicy: `patch_auth.py` + `kg_blok.js`,
`patch_css.py` + `kg_style.css`) odtwarzają wynik z `origin/audyt` 19fd027e; bez ponownej minifikacji.

```
// vilda_auth_ui.js — Gwl_inc (Increlex, dawka na podanie): części tekstu dla kafelka (tekst bez zmian)
// 1. function Gwl_inc(d){ → function Gwl_inc(d,Kg_cz){; przed return: Kg_cz&&(Kg_cz.dobowa=A!=null?"2 × "+qt(A/2,2)+" mg":"",
//    Kg_cz.podanie=K||"",Kg_cz.podanieV=K?qt(d.dose/2,3):"")   (wszystkie dotychczasowe wywołania — jeden argument)
// vilda_auth_ui.js — wl (podsumowanie GH): dane nagłówka, „Przeglądu” i „Analizy”; tryb karty bez siatki pól
// 2. u=s&&!/tydz/i.test(p)?Gwl_inc(d):… → Kg_ib=s&&!/tydz/i.test(p),Kg_inc={},u=Kg_ib?Gwl_inc(d,Kg_inc):…
// 3. return Kl_wy&&(…,Kl_wy.dawka=…),e("div",{class:"vilda-gh-summary"},[v,m,y,Gh].filter(Boolean))
//    → …,Kl_wy.dawkaCz=Kg_dawkaCz(Kg_ib,Kg_inc,d,p),Kl_wy.program=c,Kl_wy.programPelny=c?bl(c):"",
//      Kl_wy.preparat=d.drug||r.drug||"",Kl_wy.punkty=Gw?Gw_p.length:a.length,Kl_wy.punktyRazem=a.length,
//      Kl_wy.kursy=Gw?Gw.liczba:1,Kl_wy.ostatnia=ra(d)==="—"?"":ra(d),Kl_wy.glowa=v),
//      e("div",{class:"vilda-gh-summary"},[v,Kl_wy&&Kl_wy.karta?null:m,y,Gh].filter(Boolean))
//    (te same zmienne co pola Program, Preparat, Aktualna dawka, Punkty kontrolne, Ostatnia kontrola)
// vilda_auth_ui.js — kl (Dane analityczne GH)
// 4. Kl_wy&&(Kl_wy.czas=…,Kl_wy.tempo=…,Kl_wy.dhsds=…); → …,Kl_wy.przeglad={czasK,czasV:W,czasJ:"mies.",czasOd:"od "+ra(c)
//    (W2 — Gw_BEZ_WLACZENIA),tempoV:qt(F,1),tempoJ,tempoSub:S,tempoCls,dhsdsV:be(z,"",2),dhsdsCls,
//    dhsdsSds:Ur(y)+" → "+Ur(x) bez „hSDS ”,dhsdsOd:!Gk,dhsdsSub}   (te same zmienne co kafelki „Przyrost…”, „Tempo
//    wzrastania”, „Odpowiedź (ΔhSDS)”, „Wzrost przy włączeniu/w 1. punkcie”, „Wzrost ostatni”; liczba fe( bez zmian)
// 5. it=e("div",{class:"vilda-gha-panel",style:"display:none;"},C) → it=e("div",Kl_wy&&Kl_wy.karta?{class:"vilda-gha-panel"}:{…},C)
// 6. return ht.addEventListener(…),e("div",{style:"margin:2px 0 2px;"},[ht,it])} → return Kl_wy&&Kl_wy.karta?it:(…)}
//    (tryb karty: panel bez belki, rozwinięty — widok „Analiza”)
// vilda_auth_ui.js — Pl (Trend leczenia GH): tryb karty (trzeci argument, zgodnie wstecz) i nazwany filtr punktów
// 7. function Pl(t,a){var n=e("div",{style:"margin-top:18px;"}),… → function Pl(t,a,Kg_o){var Kg_k=!!(Kg_o&&Kg_o.karta),
//    n=e("div",Kg_k?{class:"vilda-kg-trend"}:{style:"margin-top:18px;"}),…
// 8. n.appendChild(e("p",{class:"vilda-patient-section-h",text:"Trend leczenia GH"})); → Kg_k||n.appendChild(…);
// 9. l=a.filter(function(u){return u&&(u.type==="start"||…)&&typeof u.dose=="number"&&isFinite(u.dose)}).map( → l=Kg_punktyTrendu(a).map(
// 9a. koniec rysunku: S(),n.appendChild(W),n.appendChild(xl(u,h))} → …,n.appendChild(xl(u,h)),Kg_k&&typeof Kg_o.poRysunku=="function"&&Kg_o.poRysunku()}
//     (tryb karty: zgłoszenie po narysowaniu — przewinięcie z notatki GH powtarza się, gdy trend czekał na odczyt notatek)
// vilda_auth_ui.js — Kl_leczenie (czytelne)
// 10. if (o && !o.tlo) Ko_zapomnij(…) → if (o && !o.tlo) { Ko_zapomnij(o.patientId); Kg_zapomnij(o.patientId); }
// 11. ghPods/ghPanel + wl/kl + lista.push({el:div.vilda-kl-gh [wl, kl]}) → var gh = Kg_grupa(o, s); lista.push({el: gh.el, …})
// 12. return {…} → {…, trendGh: !!(gh && gh.trend), pokazGh: gh && gh.pokaz ? gh.pokaz : null}
// vilda_auth_ui.js — showPatientCard (se)
// 13. Kl_leczenie({…,user:m,zakladka:…,tlo:GdTlo}) → Kl_leczenie({…,user:m,widokGh:r&&r.widokGh,zakladka:…,tlo:GdTlo}),
//     Kg_opcje=r=Kg_opcjeKarty(r,KlL)   (widokGh „trend” bez karty GH z „Trendem dawki” → activeTab „traj”, jak dotąd)
// 14. try{Ct.appendChild(Pl(t,s.ghTherapyPoints))}catch{} → try{KlL&&KlL.trendGh||Ct.appendChild(Pl(t,s.ghTherapyPoints))}catch{}
//     (Siatki centylowe bez trendu, gdy ma go karta GH — Pl woła się raz)
// 15. po xa={…restoreTab…}: Kg_poOtwarciu(KlL,r);   (przewinięcie do karty GH i fokus na „Trend dawki”, 60 ms po montażu)
// vilda_auth_ui.js — arkusz notatki GH (CareOpenLegacyNoteEditor)
// 16. text:"↗ Siatki / punkt GH" → text:"↗ Trend dawki / punkt GH";
//     …:se(h,null,null,{activeTab:"traj"}) → …:se(h,null,null,{activeTab:"leczenie",widokGh:"trend"})  (z ghPointId — Gr, bez zmian)
```

`vilda_auth_ui.css`: rozdział „P-KARTA-LECZENIE, etap 3” na końcu pliku — cichy tekst nagłówka `.vilda-kg-cichy` (po
prawej; telefon ≤ 560 px — w osobnej linii pod znacznikiem), odstępy przełącznika `.vilda-kg-seg` (wygląd
`.vilda-oba-seg`), kolor wartości kafelków `.vilda-kg-kafel--good/--bad` (jak `.vilda-gha-tile.good/.bad`), biała ramka
wykresu `.vilda-kg-ramka` (wartości `.vilda-oba-chartbox`), nagłówek tabeli trendu w ramce (przezroczyste tło zamiast
`th { background: var(--secondary) }` motywu, ciemny tekst `var(--text-strong)` z `!important` wobec stylu wpisanego
przez `Pl`), panel „Analizy” bez pudełka (`.vilda-kg-widok--analiza .vilda-gha-panel`). Kafelki — klasy etapu 2
(`.vilda-ko-kafelki`, `.vilda-ko-kafel*`; komputer 1 × 4, telefon 2 × 2).

**Granice.** Bez nowego pliku ładowanego przez strony; style tylko klasami (`tests/fixtures/style-elementow.json` bez
zmian: widoki chowa atrybut `hidden`, `Pl` bez opcji ma ten sam atrybut `style`). Karta GH ma własne klasy (`.vilda-kg-*`),
żeby lokatory karty otyłości (`.vilda-ko-karta`, `.vilda-ko-seg`) nie trafiały w kartę GH; karta otyłości, `Ko_*` i jej
DOM bez zmian. `Pl` bez trzeciego argumentu rysuje jak dotąd (nagłówek i margines; także trend z wpisów Terminarza
w „Siatkach”). Sejf, dane, obliczenia, progi, teksty kafelków panelu i DocPro bez zmian. Strażnik treści edytora notatki
(`tests/unit/care-plan-auth-ui-boundary.test.mjs`) dostał nowy odcisk z opisem zmiany (etykieta i opcja otwarcia Karty).
Wersje `?v=`, precache i `SW_VERSION` ustawił `npm run podbij-wersje`.

## Łatka P-GH-PREPARAT-BIEZACY — Karta: Increlex czy rhGH wg bieżącego preparatu (`vilda_auth_ui.js` 581 → 582, 2026-11-23, decyzja właściciela)

Czytelne źródło reguły: `vilda_auth_ui.js` — nowy czytelny blok P-GH-PREPARAT-BIEZACY zaraz po `Gw_punktyProgramu`
(koniec bloku P-GH-WZNOWIENIE, przed blokiem P-KARTA-LECZENIE, etap 1): `Gp_rodzajPunktu` (rodzaj punktu: Increlex,
rhGH albo nieznany — lek decyduje, bez leku program `/^IGF/`), `Gp_program` (program bieżący kursu, jak w `Gp_biezacy`),
`Gp_increlexPunktu` (punkt pojedynczy: lek decyduje, bez leku — program punktu `/^IGF/`, jak dotąd), `Gp_biezacy` (stan
bieżący podsumowania: Increlex czy rhGH z ostatniego punktu z lekiem albo programem; lek i program ostatniego punktu,
a gdy pusty — ostatni wcześniejszy tego samego rodzaju). Opis:
`docs/clinical/ALGORITHMS.md`, wpis P-GH-PREPARAT-BIEZACY. Zminifikowane miejsca zmienione kotwicami występującymi
dokładnie raz; skrypt łatki (Python, `zamien` z licznikiem kotwicy: `patch_auth.py` + `gp_blok.js`) odtwarza wynik
z `origin/audyt` a7b2920b; bez ponownej minifikacji.

```
// vilda_auth_ui.js — Gwl_isInc (punkt pojedynczy: wiersz trendu xl, legenda Gwl_all, odcinki w kl, Historia/edytor Gwl_hist)
// 1. function Gwl_isInc(d,p){return/^Increlex/.test(String(d||""))||/^IGF/.test(String(p||""))}
//    → function Gwl_isInc(d,p){/* P-GH-PREPARAT-BIEZACY … */return Gp_increlexPunktu(d,p)}
// vilda_auth_ui.js — wl (podsumowanie GH)
// 2. var d=n[n.length-1],c=r.program||d.program||"",s=c==="IGF-1"||/^Increlex/.test(String(d.drug||r.drug||"")),
//    → var d=n[n.length-1];/* P-GH-PREPARAT-BIEZACY … */var Gp_s=Gp_biezacy(Gw_p),c=Gp_s.program,s=Gp_s.increlex,
//    (Gw_p — punkty bieżącego kursu wg wieku; jeden kurs — wszystkie punkty wg wieku; c i s zasilają jak dotąd znacznik,
//    pole/cichy tekst „Program”, dymek, Gwl_inc/Kg_dawkaCz, Kl_wy.odznaka/dawka/dawkaCz/program/programPelny)
// 3. h("Preparat",d.drug||r.drug||"—") → h("Preparat",Gp_s.lek||"—")
// 4. Kl_wy.preparat=d.drug||r.drug||"" → Kl_wy.preparat=Gp_s.lek   (podpis kafelka „Preparat i dawka”, linia „Analizy”)
// vilda_auth_ui.js — Pl (Trend leczenia GH): program pasa „Pokaż typowy zakres dawki”
// 5. var d="",Gw_pp=Gw_punktyProgramu(a);if(Array.isArray(Gw_pp))for(var c=0;c<Gw_pp.length;c+=1){var s=Gw_pp[c];
//    if(s&&s.program&&(d=s.program,s.type==="start"))break}
//    → /* P-GH-PREPARAT-BIEZACY … */var d=Gp_program(Gw_punktyProgramu(a));
// vilda_auth_ui.js — komentarz P-GH-INCRELEX-WIDOKI przed Gwl_isInc (dopisek, bez zmiany kodu)
// 6. Increlex = preparat Increlex albo program IGF-1; → … albo program IGF-1 [od P-GH-PREPARAT-BIEZACY (2026-11-23): …];
```

**Granice.** Bez nowego pliku ładowanego przez strony i bez stylów (`tests/fixtures/style-elementow.json` bez zmian).
Kurs jednym preparatem z jednym programem w każdym punkcie — rysunek Karty (DOM), pasek i trend identyczne z `origin/audyt`
(porównanie drzew DOM 18 przypadków × 3 konfiguracje modułów, poza repozytorium). Różnica tylko przy zmianie preparatu
Increlex ↔ rhGH, punkcie bez leku lub programu i zmianie programu w kursie. `gh_therapy_monitor.js`, `gh_igf_therapy.js`,
`gh_therapy_segments.js`, `vilda_vault.js`, sejf, zapis punktów i wpisów — bez zmian. Wersje `?v=`, precache
i `SW_VERSION` ustawił `npm run podbij-wersje`.

## Łatka P-GH-PROGRAM-BIEZACY — DocPro: program w formularzu monitora wg bieżącego preparatu (`gh_therapy_monitor.js` 65 → 66, 2026-11-23, decyzja właściciela)

Czytelne źródło reguły: `gh_therapy_monitor.js`, czytelna część na górze pliku — nowy blok P-GH-PROGRAM-BIEZACY zaraz po
`ghKursProgramu` (blok P-GH-WZNOWIENIE, część 2): `ghRodzajPunktu` (Increlex, rhGH albo nieznany — lek decyduje, bez leku
program `/^IGF/`, jak `Gp_rodzajPunktu` Karty), `ghBiezacy` (`{ lek, program, increlex }` — ta sama reguła co
`Gp_biezacy` w `vilda_auth_ui.js`: rodzaj z ostatniego punktu z lekiem albo programem, lek i program ostatniego punktu,
a gdy pusty — ostatni wcześniejszy tego samego rodzaju), `ghProgramBiezacy` (= `ghBiezacy(…).program`),
`ghPunktyBiezacegoKursu` (kilka kursów — ostatni kurs `ghKursy`; jeden kurs albo brak modułu — cała lista wg wieku, jak
`Gw_punktyProgramu` Karty), `ghProgramWiersza`, `ghProgramPola` (przy edycji — jak dotąd), `ghPrzywrocDateKarty`,
`ghPreparatyKarty` (lista preparatów karty za programem pola). Spójność z Kartą (lek, program, rodzaj) pilnuje test
jednostkowy `tests/unit/gh-program-biezacy.test.mjs` (funkcje wycięte z obu plików, ten sam zbiór przypadków). Opis:
`docs/clinical/ALGORITHMS.md`, wpis P-GH-PROGRAM-BIEZACY. Zminifikowane ciało (`F()`, `renderGHTherapyTable`) zmienione
kotwicami występującymi dokładnie raz; skrypt łatki (Python, `zamien` z licznikiem kotwicy: `patch_monitor.py`
+ `gp_monitor_blok.js`, poza repozytorium) odtwarza wynik z `origin/audyt` e163b85a; bez ponownej minifikacji.

```
// gh_therapy_monitor.js — czytelna część: blok P-GH-PROGRAM-BIEZACY po function ghKursProgramu (funkcje wyżej),
//   komentarz ghProgramKursu (od tej łatki: edycja punktu i zapas) i dopisek w komentarzu bloku P-GH-WZNOWIENIE, część 2
// 1. F(), wiersz „Program terapeutyczny: …” nad tabelą:
//    Gwk&&Gwk.wiele&&(o=ghProgramKursu(Gwk.biezacy));if(!o&&i[0]&&(o=i[0].program),o){
//    → Gwk&&Gwk.wiele&&(o=ghProgramKursu(Gwk.biezacy));/* P-GH-PROGRAM-BIEZACY */o=ghProgramWiersza(Gwk,o);if(!o&&…
// 2. F(), #therProg (lista z punktami):
//    Gwk&&Gwk.wiele&&(l=ghProgramKursu(ghKursProgramu(Gwk))||l),l&&(o.value=l),o.disabled=!0}else o.disabled=!1}
//    → …||l),/* P-GH-PROGRAM-BIEZACY */l=ghProgramPola(Gwk,l),l&&(o.value=l),o.disabled=!0,ghPreparatyKarty(o,l,Gwk)}else o.disabled=!1}
//    (dawne wyrażenie zostaje jako zapas: program bieżący pusty → program jak dotąd; edycja punktu → jak dotąd)
// ghPreparatyKarty: tylko poza edycją, tylko gdy wybrany preparat #therDrug nie należy do programu pola (R — preparaty
//   programu, jak w edycji i punkcie wstecznym) i tylko gdy program pola zgadza się z rodzajem bieżącego preparatu
//   (/^IGF/.test(program) === ghBiezacy(…).increlex): zdarzenie change pola (gh_igf_therapy.js: u — ręczna data kontroli
//   i własna liczba dni czyszczone, De — lista i preparat domyślny, pe — dawka zalecana i podpowiedź, T — kalkulator),
//   potem — gdy lek bieżący (ghBiezacy(…).lek) jest na nowej liście — jego wybór i zdarzenie change preparatu (u, pe, Gdpo,
//   T); na końcu ghPrzywrocDateKarty: ręczna data kontroli i własna liczba dni sprzed przeliczenia wracają przez
//   vildaGhIgfPersistApi.restoreState (stan po przeliczeniu, dawka w trybie pola, które lekarz wypełnia; bez zdarzeń).
//   Sprzeczność rodzaju albo preparat z programu — bez zdarzeń (jak dotąd).
```

**Granice.** Bez nowego pliku ładowanego przez strony i bez stylów (`tests/fixtures/style-elementow.json` bez zmian).
`vilda_gh_punkty.js` (`VildaGhPunkty`) bez zmian: monitor i panel wiersza przyjmują tylko API wersji 4 (bramka zapisu
`A.wersja===4`), więc nowa funkcja w API oznaczałaby nową wersję i zmianę obu bramek; reguła mieszka w czytelnej części
monitora, a Karta zostaje przy `Gp_biezacy`. `vilda_auth_ui.js`, `gh_igf_therapy.js` (Terminarz `Je()` czyta pole),
`vilda_gh_punkt_z_wiersza.js`, zapis punktów, walidacja (`sprawdzRodzaj`), kursy i sejf — bez zmian. Kurs jednym
programem — pole, wiersz, tabela, preparat, lista i dawka karty identyczne jak dotąd (test jednostkowy: monitor
z wywołaniami łatki usuniętymi = „jak dotąd”); wyjątek — kurs Increlex przy karcie z listą rhGH (lista idzie za polem).
Zdarzenia change karty przy przeliczeniu zapisuje autozapis stanu strony (`therProg`, `therDrug`, jak po ręcznej zmianie);
wskaźnik zapisu pacjenta je pomija. Złota siatka punktów (`tests/fixtures/gh-punkty-wzorzec.json`) bez zmian pliku: przypadki nowego punktu z karty
na listach z innym programem ostatniego punktu mają dziś program bieżący (`wplywProgramuBiezacego`, `zProgramemNowego`
w `tests/scripts/gh-punkty-wzorzec.mjs`), a skrót z programem cofniętym do programu Włączenia = skrót BAZA. Wersje `?v=`,
precache i `SW_VERSION` ustawił `npm run podbij-wersje`.

## Łatka P-GH-PROGRAM-EDYCJA — DocPro: edycja punktu GH zachowuje program punktu (`gh_therapy_monitor.js` 66 → 67, 2026-11-23, decyzja właściciela, pytanie 17)

Czytelne źródło reguły: `gh_therapy_monitor.js`, czytelna część na górze pliku — nowy blok P-GH-PROGRAM-EDYCJA (komentarz
i funkcja `ghProgramEdycji(Gwk, dotad)`) zaraz po `ghProgramPola` (blok P-GH-PROGRAM-BIEZACY). `ghProgramPola` przy edycji
punktu (`x != null`) woła `ghProgramEdycji` zamiast zwracać dawne wyrażenie: program edytowanego punktu (pierwszy
o równym `String(id)` na liście, jak `O()`), bez programu — `ghProgramBiezacy` na punktach kursu punktu wg wieku do
niego włącznie (kilka kursów — kurs z `Gwk.wgPunktu`; jeden kurs albo brak modułu kursów — `ghPunktyBiezacegoKursu(null,
lista)`; punkt spoza kursów — sam punkt; edytowany punkt z lekiem z formularza edycji, `Gpv("ghEditDrug")`), bez tego
— `dotad` (dawne wyrażenie); punktu nie ma na liście (usunięty w trakcie edycji) — `ghProgramWiersza`, jak poza edycją.
Po przeglądzie w tym samym bloku: `ghZmianaPreparatuEdycji` (słuchacz `change` na dokumencie, instalowany raz przy
starcie skryptu z flagą `window.__ghProgramEdycjiBound`, jak inne słuchacze monitora: zmiana `#ghEditDrug` w trakcie
edycji punktu bez programu → `F()`), `ghPoKoncuEdycji` (`F()` po zakończeniu edycji tam, gdzie dotąd po `Gek()` nie
było `F()`) i `ghWstecznyZKarty` z `ghProgramPozaEdycji` (formularz wsteczny w trakcie edycji — program, który pole pokazuje poza
edycją, i lek bieżący kursu). Dopiski
w komentarzach P-GH-WZNOWIENIE (część 2), `ghProgramKursu`, `ghKursProgramu` i P-GH-PROGRAM-BIEZACY („Edycja punktu —
bez zmian”). Opis: `docs/clinical/ALGORITHMS.md`, wpis P-GH-PROGRAM-EDYCJA. Zminifikowane ciało: `F()` od
P-GH-PROGRAM-BIEZACY woła już `ghProgramPola` (bez nowej kotwicy); po przeglądzie cztery kotwice występujące dokładnie
raz (niżej). Skrypt łatki (Python, `zamien` z licznikiem kotwicy: `patch_monitor.py` + `ge_monitor_blok.js`, poza
repozytorium) odtwarza wynik z `origin/audyt` 77cb60dc; bez ponownej minifikacji.

```
// gh_therapy_monitor.js — czytelna część:
// 1. ghProgramPola: return x != null ? dotad : ghProgramWiersza(Gwk, dotad);
//    → return x != null ? ghProgramEdycji(Gwk, dotad) : ghProgramWiersza(Gwk, dotad);
//    a zaraz po funkcji blok P-GH-PROGRAM-EDYCJA (komentarz + ghProgramEdycji)
// 1a. zdarzenie storage vildaCurrentPatientId: try{Gea()||Gek()}… → try{Gea()||(Gek(),/* P-GH-PROGRAM-EDYCJA */ghPoKoncuEdycji())}…
//     i() (formularz wsteczny): …if(a){try{D()}catch{} → …if(a){const Gxe=x!=null;try{D()}catch{}Gxe&&x==null&&ghPoKoncuEdycji();
//     ghAddRetroPoint: function(){D(); → function(){const Gxe=x!=null;D();Gxe&&x==null&&ghPoKoncuEdycji();
// 1b. ghOpenRetroForm: o.value=d.value||"" → o.value=ghWstecznyZKarty("program",d.value||"");
//     n(o?o.value:"",l?l.value:null) → n(o?o.value:"",ghWstecznyZKarty("lek",l?l.value:null))
// 2.–5. dopiski [od P-GH-PROGRAM-EDYCJA (2026-11-23): …] w komentarzach P-GH-WZNOWIENIE (część 2), ghProgramKursu,
//    ghKursProgramu i P-GH-PROGRAM-BIEZACY
// Kontrola: tests/unit/gh-program-edycja.test.mjs cofa wszystkie wpięcia (ZAMIANY_PRZED, zachowanie 77cb60dc), kontrola
//   negatywna złotej siatki — 'x != null ? ghProgramEdycji(Gwk, dotad) :' → 'x != null ? dotad :'.
```

**Granice.** Bez nowego pliku ładowanego przez strony i bez stylów (`tests/fixtures/style-elementow.json` bez zmian).
`vilda_gh_punkty.js` (zapis i walidacja), `vilda_auth_ui.js` (Karta), `gh_igf_therapy.js`, `vilda_gh_punkt_z_wiersza.js`
(panel wiersza), lista preparatów formularza edycji (`O()`), `ghPreparatyKarty`, blokada pola, kursy i sejf — bez zmian.
Złota siatka punktów (`tests/fixtures/gh-punkty-wzorzec.json`) bez zmian pliku: zapisy edycji punktu o innym programie
niż Włączenie mają dziś program edytowanego punktu (`wplywProgramuEdycji`, `zProgramemEdytowanego` w
`tests/scripts/gh-punkty-wzorzec.mjs`), a skrót z programem cofniętym do programu Włączenia = skrót BAZA. Wersje `?v=`,
precache i `SW_VERSION` ustawił `npm run podbij-wersje`.

## Eksport grafiku, listy oczekujących i walidacji prognoz do arkusza

Czytelny plik `vilda_spreadsheet_export.js` jest źródłem serializacji. Terminarz przekazuje
wiersze grafiku i listy oczekujących oraz wskazuje kolumny dat i godzin. Walidacja prognoz
przekazuje te same wiersze do SheetJS lub do zapisu CSV, także po błędzie tworzenia XLSX.
Identyfikatory i etykiety są tekstem. Pomiary, błędy, korekty i wartości konsensusu są
liczbami. Eksport przekształca wyłącznie wartości wpisywane do pliku.

W CSV separatorem jest średnik, separatorem dziesiętnym przecinek, a kodowaniem UTF-8
z BOM. Tekst, który arkusz może obliczyć lub automatycznie przekonwertować, otrzymuje
początkowy apostrof. W zależności od importera apostrof może być widoczny. XLSX zachowuje
oryginalną treść etykiet i jawne typy komórek. Normalne pobrania sprawdzają
`walidacja-eksport-kolumny.test.mjs` i `terminarz-prezentacja.spec.mjs`.

## Łatka P-STATUS-KAFLE-ROWNE — Karta pacjenta: kafelki „Statusu” jednego rozmiaru (`vilda_auth_ui.js` 582 → 583, `vilda_growth_prediction_validation.js` 14 → 15, 2026-11-23, makieta zaakceptowana przez właściciela)

Opis reguły: `docs/clinical/ALGORITHMS.md`, wpis P-STATUS-KAFLE-ROWNE. Czytelne części tej samej zmiany są w plikach
czytelnych: `vilda_height_velocity.js` (`OPIS_POWODU_KROTKI`, pole `opisPowoduKrotki`), `vilda_trajectory_analysis.js`
(`hvSdsKafelek`: krótki powód, `linie` i `szczegoly` odmowy) i `vilda_auth_ui.css` (siatka). Zminifikowane miejsca
zmienione kotwicami występującymi dokładnie raz (skrypt Python z licznikiem kotwicy, poza repozytorium; odtwarza wynik
z `origin/audyt` 9662e33b); bez ponownej minifikacji.

```
// vilda_auth_ui.js — showPatientCard, kafelek „Tempo wzrastania”
// 1. Ie=Ee?"improve":null,Tw=Tf?Tf.wartosc+(Tf.odstep?" ("+Tf.odstep+(Tf.pozaOknem?", poza oknem oceny normy":"")+")":""):St(ut)+" cm/rok";
//    ce.push(xt("Tempo wzrastania",Tw,Ee,Ie))}
//    → Ie=Ee?"improve":null,/* P-STATUS-KAFLE-ROWNE … */Tw=Tf?Tf.wartosc:St(ut)+" cm/rok",
//      TwS=Tf&&Tf.odstep?Tf.odstep+(Tf.pozaOknem?" \xB7 poza oknem oceny normy":""):null,TwK=xt("Tempo wzrastania",Tw,TwS||Ee,Ie);
//      TwS&&Ee&&TwK.appendChild(e("div",{class:"vilda-patient-stat-extra",text:Ee}));ce.push(TwK)}
// vilda_auth_ui.js — showPatientCard, kafelek „SDS tempa” (blok GROWTH-HV-STATUS)
// 2. if(Bh0.wartosc==null)ce.push(e("div",{class:"vilda-patient-stat",style:"opacity:.78"},Bh3));
//    else{Bh3.push(e("div",{class:"vilda-patient-stat-sub",style:"margin-top:3px;",text:"kliknij, aby rozwin\u0105\u0107"}));
//    var Bh4=…;var Bh5=e("div",{class:"vilda-patient-stat vilda-patient-stat--ok vhv-tile",role:"button",tabindex:"0"},Bh4);
//    → // P-STATUS-KAFLE-ROWNE …
//      var BhOdm=Bh0.wartosc==null,BhMa=(Bh0.linie&&Bh0.linie.length)||(Bh0.szczegoly&&Bh0.szczegoly.length);
//      if(!BhMa)ce.push(e("div",{class:"vilda-patient-stat",style:"opacity:.78"},Bh3));
//      else{var Bh4=…;var Bh5=e("div",{class:BhOdm?"vilda-patient-stat vhv-tile vhv-odm":"vilda-patient-stat
//      vilda-patient-stat--ok vhv-tile",role:"button",tabindex:"0","aria-expanded":"false"},Bh4);
//    oraz w arkuszu wstrzykiwanym przez blok (vhv-style), po regule .vhv-tile.vhv-open .vhv-cev:
//      ".vhv-tile.vhv-odm{opacity:.78}",   (przygaszenie odmowy klasą, nie stylem na elemencie — P-STYLE krok 5b)
// 3. try{Bh5.classList.toggle("vhv-open",!Bh9)}catch(Bha){}};
//    → try{Bh5.classList.toggle("vhv-open",!Bh9);Bh5.setAttribute("aria-expanded",Bh9?"false":"true")}catch(Bha){}};
// vilda_growth_prediction_validation.js — Pe() (buildStatusSection), podpis kafelka „Walidacja prognoz”
// 4. r("div",{class:"vilda-patient-stat-sub",text:a.points.length+" punkt\xF3w \xB7 kliknij, aby rozwin\u0105\u0107"})
//    → /* P-STATUS-KAFLE-ROWNE … */r("div",{class:"vilda-patient-stat-sub",text:(function(_k){var _d=_k%10,_s=_k%100;
//      return _k+(_k===1?" punkt":_d>=2&&_d<=4&&!(_s>=12&&_s<=14)?" punkty":" punkt\xF3w")})(a.points.length)})
```

**Granice.** Bez nowego pliku ładowanego przez strony. Zapis pacjenta, sejf, model tempa, silnik SDS tempa (liczby),
panel trajektorii, opis pacjenta, podsumowanie i schowek — bez zmian. Wersje `?v=`, precache i `SW_VERSION` ustawił
`npm run podbij-wersje`.

## Łatka P-WALIDACJA-KAFEL-KROTKO — krótki podpis kafla „Walidacja prognoz” bez prognoz (`vilda_growth_prediction_validation.js` 15 → 16, 2026-11-23, decyzja właściciela)

Opis: `docs/clinical/ALGORITHMS.md`, wpis P-WALIDACJA-KAFEL-KROTKO. Jedna kotwica występująca dokładnie raz, bez ponownej
minifikacji.

```
// vilda_growth_prediction_validation.js — Pe() (buildStatusSection), kafel bez prognoz (i===0)
// r("div",{class:"vilda-patient-stat-sub",text:"za mało danych do prognoz — uzupełnij wiek kostny i/lub wzrost rodziców"})
// → /* P-WALIDACJA-KAFEL-KROTKO … */r("div",{class:"vilda-patient-stat-sub",text:"uzupełnij wiek kostny lub wzrost rodziców"})
```

## Łatka P-BAZA-SZYBKIE — sejf: odczyt najnowszej wersji karty i notatek jednej kategorii (`vilda_vault.js` 285 → 286, 2026-11-24, decyzja właściciela „zrób A i B razem”)

Artefakt `vilda_vault.js` jest zminifikowany; zmiana to dwie dopisane funkcje tylko do odczytu i dwa wpisy mapy eksportu.
Nic istniejącego nie zostało zmienione. Opis i uzasadnienie: `docs/clinical/ALGORITHMS.md`, wpis P-BAZA-SZYBKIE.

1. Kotwica (jednoznaczna, poza blokiem natywnym i poza blokiem trwałych wizyt):
   `async function hr(t){const e=await ct(t);return!e||!e.snapshots.length?null:e.snapshots[0]}` — bezpośrednio po niej,
   w nowych liniach, komentarz i funkcje `Bnw_najnowsza(t, opcje)` oraz `Bnw_notatki(kategoria, opcje)`.
   - `Bnw_najnowsza`: koperty wersji pacjenta (`listSnapshotsForUser`) porządkuje tym samym `yr`, co `ct` (pola jawne
     koperty: `savedAtISO`, `updatedAtISO`, `rev`, `seq`, `snapshotId`), odszyfrowuje tylko pierwszą i przepuszcza ją
     przez `Bvisit_read`; wynik ma kształt elementu `getLatestSnapshot`. Nie czyta nagłówka i nie woła `Bzu_zapamietaj`.
   - `Bnw_notatki`: koperty notatek konta filtruje po jawnej kategorii (`Un(koperta.category)`) i odszyfrowuje tylko
     pasujące (`Ft`), w porządku `Fr` — jak `listAllPatientNotes`.
   - Obie honorują odczyt ścisły (`VaultStrictReadSession` / `VaultStrictReadAssert`).
2. Kotwica w mapie eksportu: `listPatientTreatmentPeriods:Ao,` → dopisane
   `getNewestSnapshot:Bnw_najnowsza,listPatientNotesByCategory:Bnw_notatki,`. Wpisu nie wolno stawiać przy
   `getLatestSnapshot:hr,` — ten fragment mapy jest tekstem haka `41-Bvisit_list` warstwy trwałych wizyt.
3. Przeliczone skróty (7 wartości w 5 plikach, jak przy każdej zmianie sejfu poza blokiem natywnym):
   `runtime/durable-visits-v1/manifest.json` (`baseVaultSHA256`, `integratedVaultSHA256`), `tools/visits-vault-delta.mjs`
   (`BASE`), `runtime/clinical-workspace-v1/manifest.json`
   (`baseVaultSHA256`, `integratedVaultSHA256`), `tools/check_clinical_workspace_boundary.mjs` (`BASE`). Wartości niżej,
   w akapitach „Od P-BAZA-SZYBKIE”. Kontrola: `node tools/visits-vault-delta.mjs`,
   `node tools/check_clinical_workspace_boundary.mjs`.
4. Lint: nowy kod nie dokłada naruszeń do `eslint-suppressions.json` (zmienna ładunku bez zbędnego przypisania).

Strażnik: `tests/unit/sejf-odczyt-najnowszej.test.mjs` (prawdziwy sejf: ten sam wynik, co `getLatestSnapshot`, jedno
odszyfrowanie zamiast sześciu; zgodność po poprawce, przypięciu i przywróceniu wersji; odczyt ścisły; blokada).

## Łatka P-ROZPOZNANIA, rata 1 — zapis rozpoznań w sejfie i sekcja „Rozpoznania pacjenta” w Karcie (`vilda_vault.js`, `vilda_auth_ui.js`, `service-worker-kalorii.js`, 2026-11-24, decyzja właściciela „rób teraz dwa PR-y”)

Opis działania i przypadki: `docs/clinical/ALGORITHMS.md`, wpis P-ROZPOZNANIA rata 1; kontrakt zapisu:
`docs/PATIENT_TREATMENT.md`; katalog: `docs/clinical/ICD10_CATALOGUE.md`. Zapis rozpoznań, katalog ICD-10 i ich testy
pochodzą z gałęzi `agent/nowa-strona-glowna` (PR-y vildaclinic/vilda-calc#992, #993, #999) i są z nią zgodne bajt
w bajt tam, gdzie to możliwe — po to, żeby rozpoznanie wpisane w dotychczasowej Karcie było tym samym zapisem, którego
używa nowa Karta pacjenta.

**1. Sejf (`vilda_vault.js`) — warstwa `VILDA PATIENT TREATMENT V1`.** Czytelne źródła:
`runtime/patient-treatment-v1/model.js`, `store.js`, `vault-fragment.js` (stan z commita `20a9b1b7`, czyli sama
warstwa leczenia, bez późniejszych haków dokumentacji wizyt). `runtime/patient-treatment-v1/manifest.json` przypina
skróty źródeł, skrót złożonego fragmentu (`83656ce1…`, ten sam co na tamtej gałęzi) i osiemnaście nazwanych podmian
(`before` → `after`) ze skrótami. Względem tamtej gałęzi w manifeście różnią się tylko dwie wartości —
`baseVaultSHA256` i `integratedVaultSHA256` — bo baza w `audyt` jest inna (P-BAZA-SZYBKIE, E3-PR0e2a). W narzędziu
`tools/patient-treatment-vault-delta.mjs` różni się stała `BASE`.

- Warstwa jest zewnętrzna: jej bazą jest cały sejf sprzed warstwy (`3bebcc8e…`, `audyt` po E3-PR0e2a), wynikiem — `4f625ec4…`.
  `reduceClinicalWorkspaceVault` zdejmuje ją jako pierwszą, przed trwałymi wizytami i KtV, więc siedem dotychczas
  przypiętych skrótów (wizyty trwałe, blok natywny) **nie zmienia się** i obraz bazy dla repozytorium źródeł modułu
  zostaje ten sam. `node tools/visits-vault-delta.mjs` (wywołanie bez argumentów) też zdejmuje ją przed swoją kontrolą.
- Odtworzenie: `node tools/patient-treatment-vault-delta.mjs --rebuild BAZA.js WYNIK.js`; kontrola bieżącego pliku:
  `node tools/patient-treatment-vault-delta.mjs`. Po każdej zmianie sejfu pod warstwą (także po nowym bloku natywnym)
  warstwę nakłada się ponownie i przypina nową parę skrótów w manifeście oraz `BASE` w narzędziu.
- Trzy dotychczasowe testy granic czytają teraz sejf po zdjęciu warstwy (`visits-vault-boundary`,
  `klirens-ktv-vault-boundary`, `klirens-existing-note-update-vault`) i dodatkowo sprawdzają, że pełny plik redukuje
  się do tej samej bazy.
- Lint: warstwa nie dokłada naruszeń do `eslint-suppressions.json`.

Od E3-PR0e3 (P-SYNC-WLASCICIEL, scalenie z `audyt` `65955ed4`, 2026-11-25; zmiana sejfu pod warstwą, teksty
osiemnastu podmian i czytelne źródła bez zmian) bazą warstwy jest obraz trwałych wizyt po E3-PR0e3: SHA-256
`119b941358b9256ec15d0e87298707510e98524e1aad67f8979cc26ffb4e4faf`, a wynikiem —
`722d8ee00fbc7ff5d916ad40744a3760bcf90e5cb431ccfe85f5062dd195206b` (manifest warstwy i `BASE` w narzędziu). Obrazy
`3bebcc8e…` i `4f625ec4…` odpowiadają stanowi sprzed E3-PR0e3 (`audyt` `65955ed4`).

Od E3-PR0e2b (P-SYNC-WLASCICIEL, drugie wydanie chwili przypisania wersji do karty, 2026-11-25; zmiana sejfu pod
warstwą, teksty osiemnastu podmian i czytelne źródła bez zmian) bazą warstwy jest obraz trwałych wizyt po E3-PR0e2b:
SHA-256 `efa04516546c0070d4b8240ba6b48baec40f804568360d785a8a059e11fe69cf`, a wynikiem —
`08169375dae9f2076f5b6e81cd9f87af76fd2012529843c8942d80f84e245b0d` (manifest warstwy i `BASE` w narzędziu). Obrazy
`119b9413…` i `722d8ee0…` odpowiadają stanowi sprzed E3-PR0e2b (`audyt` `d6434893` i `30008d8f`).

**2. Karta (`vilda_auth_ui.js`) — blok `Kr_` i trzy podmiany.** Plik jest zminifikowany; zmiany po unikalnych
kotwicach, bez ponownej minifikacji:

```js
// a) przed `function Kl_leczenie(o) {` — czytelny blok: Kr_KATALOG, Kr_data, Kr_dzis, Kr_etykieta, Kr_komunikat,
//    Kr_katalog (doczytanie trzech plików katalogu), Kr_obserwuj (onPatientNoteChanged), Kr_formularz, Kr_sekcja,
//    Kr_zNotatki.
// b) Kl_leczenie — zakładka „Leczenie” istnieje także bez leczenia GH/otyłości:
//    było:  if (!lista.length) return null;
//    jest:  var rozp = null; try { rozp = Kr_sekcja({ patientId: o.patientId, nazwa: (s && s.name) || "", notatki: o.notatki }); } catch (x) { … }
//           if (!lista.length && !rozp) return null;   // …i zaraz po utworzeniu `tresc`: if (rozp) tresc.appendChild(rozp.el);
// c) Kl_leczenie → uloz(): sekcja rozpoznań nie bierze udziału w porządkowaniu bloków leczenia
//    było:  var jest = Array.prototype.slice.call(tresc.children);
//    jest:  var jest = Array.prototype.slice.call(tresc.children).filter(function (x) { return !rozp || x !== rozp.el; });
// d) ga(options) — pierwsza instrukcja funkcji: zapis leczenia nie trafia do zwykłego edytora notatki
//    if (options && options.note && options.note.id && Object.prototype.hasOwnProperty.call(options.note, "treatmentContext")) return Kr_zNotatki(options);
```

Style sekcji i formularza są w czytelnym `vilda_auth_ui.css` (sekcja „P-ROZPOZNANIA, rata 1”); klasy `vpt-icd10*`
nadaje `vilda_icd10_picker.js`, dlatego ich reguły są zawężone do arkusza `.vilda-kr-arkusz`. Arkusz jest dzieckiem
`<body>`, więc przyciski mają własności skórki szkła nadpisane z `!important` (jak `.vilda-kl-pasek`).

**3. Katalog ICD-10 w PWA.** `vilda_icd10_pl_data.js`, `vilda_icd10_search.js`, `vilda_icd10_picker.js` są czytelnymi
plikami (generator: `python3 tools/build-icd10-pl.py`, kontrola: `--check`). Nie mają znacznika `<script>` na żadnej
stronie — Karta wstawia je przy pierwszym otwarciu formularza (`Kr_katalog`). Limit żądań instalacji service workera
był wyczerpany (600 z 600), dlatego trzy pliki weszły do paczki interfejsu wizyt, która idzie jednym żądaniem:

- `tools/build-visit-ui-precache.mjs` — `FILES` z trzema nowymi plikami; po zmianie wersji któregokolwiek pliku
  paczki: `node tools/build-visit-ui-precache.mjs --write` (nowe archiwum, poprzednie zostaje jako historyczne);
- `service-worker-kalorii.js` — trzy adresy `?v=1` w `CORE_SHELL_URLS` i trzy wpisy mapy typów w
  `createVisitUIPrecacheState`; blok `VISIT_UI_PRECACHE_PACK` zapisuje narzędzie;
- `tests/support/static-server.mjs` — testowy service worker oczekuje sześciu zasobów paczki.

Arkusz `vilda_icd10_picker.css` z tamtej gałęzi nie wszedł do `audyt`: jego reguły są zawężone do nowej strony głównej.

## Łatka P-ROZPOZNANIA, rata 3 — usuwanie rozpoznania: warstwa sejfu i przycisk w Karcie (`vilda_vault.js`, `vilda_auth_ui.js`, `vilda_auth_ui.css`, 2026-11-24, prośba właściciela „tutaj też taka opcja usunięcia rozpoznania musi być, ale mechanizm powinien być zgodny”)

Opis działania: `docs/clinical/ALGORITHMS.md`, wpis P-ROZPOZNANIA rata 3; kontrakt i porównanie z pełną warstwą:
`docs/PATIENT_TREATMENT.md`, „Usuwanie rozpoznania”. Mechanizm pochodzi z gałęzi `agent/nowa-strona-glowna`
(vildaclinic/vilda-calc#1061, commit `d5f77cbb`).

**1. Sejf (`vilda_vault.js`) — warstwa `VILDA DIAGNOSIS MUTATION V1`, wydanie bez dokumentów wizyt.** Te same ścieżki
i znaczniki co na tamtej gałęzi: czytelne źródło `runtime/diagnosis-mutation-v1/vault-fragment.js`, manifest
`runtime/diagnosis-mutation-v1/manifest.json`, narzędzie `tools/diagnosis-mutation-vault-delta.mjs`.

- Fragment: tekst z tamtej gałęzi z trzema różnicami — nagłówek, funkcja `DiagnosisMutationOrigin` (tam czyta
  `visitContext` czytnikiem dokumentów wizyt, którego tu nie ma; tu zapis nazywający wizytę jest odrzucany) i brak
  `DiagnosisMutationLock` (blokada pacjenta wspólna z koszem wizyt). Pozostałe funkcje bajt w bajt.
- Dziesięć nazwanych podmian (`before` → `after`, skróty w manifeście). Ten sam tekst co na tamtej gałęzi:
  `diagnosis-native-check`, `diagnosis-atomic-removal`, `diagnosis-remove-owner-options`, `diagnosis-hybrid-commit`.
  Ta sama wstawka w innym miejscu (tam obok metod kosza wizyt, tu przed `commitCarePlanForUser` danego adaptera):
  `diagnosis-idb-commit`, `diagnosis-memory-commit`. Własne kotwice tego obrazu: `diagnosis-remove-scope`
  (`removeDiagnosis` w magazynie leczenia, przed `followup`), `diagnosis-public-scope` (eksport w zakresie),
  `diagnosis-capture-before-queue` (`DiagnosisMutationInstall($s)` po `PatientWorkspaceInstall($s)` — owijka
  zewnętrzna, żeby świadek był utrwalony przed kolejką workspace), `diagnosis-readable-source` (fragment po
  `/* END VILDA PATIENT TREATMENT V1 */`). Bez podmian tamtej gałęzi dla edycji (`diagnosis-bind-origin`,
  `diagnosis-update-options`) i blokady (`diagnosis-native-lock`).
- Warstwa jest najbardziej zewnętrzna. Baza: obraz warstwy leczenia `4f625ec4…` (bez zmian od raty 1); wynik:
  `46535d45…`. `restorePatientTreatmentBaseline` zdejmuje ją jako pierwszą (`restoreDiagnosisMutationBaseline`), więc
  skróty warstwy leczenia, trwałych wizyt i bloku natywnego **nie zmieniają się**, a obraz bazy dla repozytorium źródeł
  modułu zostaje ten sam. Blok natywny bez zmian (sprawdza `node tools/check_clinical_workspace_boundary.mjs`).
- Odtworzenie: `node tools/diagnosis-mutation-vault-delta.mjs --build LECZENIE.js vilda_vault.js` (zapisuje też
  manifest); kontrola bieżącego pliku: `node tools/diagnosis-mutation-vault-delta.mjs`. Po zmianie sejfu pod spodem
  najpierw `node tools/patient-treatment-vault-delta.mjs --rebuild`, potem nowy skrót do stałej `BASE` narzędzia tej
  warstwy i `--build`.
- Zmienione straże: `tools/patient-treatment-vault-delta.mjs` (zdejmuje warstwę zewnętrzną przed swoją),
  `tests/unit/klirens-existing-note-update-vault.test.mjs` (czyta i odtwarza sejf przez obie warstwy).
- Scalenie z gałęzią nowej strony głównej: tamtejsze pliki tych samych ścieżek zastępują tutejsze w całości (tutejsze
  wydanie jest podzbiorem), a jej łańcuch warstw nakłada się na obraz warstwy leczenia.
- Lint: warstwa nie dokłada naruszeń do `eslint-suppressions.json`.

Od E3-PR0e3 (P-SYNC-WLASCICIEL, scalenie z `audyt` `65955ed4`, 2026-11-25; zmiana sejfu pod warstwą, teksty
dziesięciu podmian i czytelne źródło bez zmian) bazą warstwy jest obraz warstwy leczenia `722d8ee0…`, a wynikiem —
`81de091bece15acf7d632bb44ba5411c5165d13efd90ea527594d01c577c9ee1` (manifest warstwy i `BASE` w narzędziu). Obrazy
`4f625ec4…` i `46535d45…` odpowiadają stanowi sprzed E3-PR0e3 (`audyt` `65955ed4`).

Od E3-PR0e2b (P-SYNC-WLASCICIEL, 2026-11-25; zmiana sejfu pod warstwą, teksty dziesięciu podmian i czytelne źródło bez
zmian) bazą warstwy jest obraz warstwy leczenia `08169375…`, a wynikiem —
`5e2be9ebe716a9bb8965eee5537628871898d19dd5b6781e20420752273e2485` (manifest warstwy i `BASE` w narzędziu). Obrazy
`722d8ee0…` i `81de091b…` odpowiadają stanowi sprzed E3-PR0e2b (`audyt` `d6434893` i `30008d8f`).

**2. Karta (`vilda_auth_ui.js`) — blok `Kr_` i jedna podmiana poza nim.** Zmiany po unikalnych kotwicach
(skrypt łatki: każda kotwica dokładnie raz), bez ponownej minifikacji:

- `Kr_komunikat`: komunikat dla `TREATMENT_VISIT_READONLY` (odpowiedź pełnej warstwy po scaleniu).
- Nowe `Kr_pytanieUsun(dane, id, zmienione)` i `Kr_usun(zakres, dto, patientId)` (wywołanie `removeDiagnosis`
  i wpis `note.delete` w dzienniku działań) przed `Kr_katalog`.
- `Kr_formularz`: przycisk `[data-kr="usun"]` „Usuń rozpoznanie” w `.vilda-kr-usuwanie` na końcu formularza (tylko
  edycja i tylko gdy magazyn ma `removeDiagnosis`), obsługa kliknięcia (pytanie, praca, wynik niepewny po błędzie),
  zmienna `kodGotowy` — „Zapisz” po nieudanym usunięciu nie odblokuje się przed wczytaniem pola kodu.
- `Kr_sekcja` (`mozeUsunac`, pola `usun`, `pytanieUsun`, `poUsunieciu` formularza) i `Kr_zNotatki` (te same pola).
- Nowe `Kr_usunZNotatek` przed `Kl_leczenie`; kotwica poza blokiem: początek `CareDeleteCheckedNote` — wpis
  z własnym `treatmentContext` idzie do `Kr_usunZNotatek` (rozpoznanie: pytanie i `removeDiagnosis`; inny zapis
  leczenia: informacja „tylko do odczytu”), zamiast zwykłego `removePatientNote`.

**3. Style (`vilda_auth_ui.css`)** — sekcja „P-ROZPOZNANIA, rata 3”: `.vilda-kr-usuwanie`, `.vilda-kr-arkusz .vilda-kr-usun`.

Strażnicy: `tests/unit/diagnosis-mutation-vault.test.mjs`,
`tests/unit/patient-treatment-vault.test.mjs` (przypadek synchronizacji z tamtej gałęzi, bez zmian),
`tests/e2e/karta-rozpoznania-usuwanie.spec.mjs`.

## Łatka P-ROZPOZNANIA, rata 4 — synchronizacja: zapis leczenia bez kontekstu przejmuje go z tej samej wersji (`vilda_vault.js`, 2026-11-24, zgłoszenie właściciela: rozpoznania wpisane na komputerze niewidoczne na telefonie)

Opis i przypadki: `docs/clinical/ALGORITHMS.md`, wpis P-ROZPOZNANIA rata 4; reguła: `docs/PATIENT_TREATMENT.md`,
„Urządzenie, które dostało zapis leczenia na starszej wersji aplikacji”.

**Sejf (`vilda_vault.js`) — warstwa `VILDA TREATMENT SYNC HYDRATION V1`.** Czytelne źródło
`runtime/treatment-sync-hydration-v1/vault-fragment.js` (dwie funkcje: `TreatmentSyncHydrationCandidate`,
`TreatmentHydrateSyncRecord`), manifest `runtime/treatment-sync-hydration-v1/manifest.json`, narzędzie
`tools/treatment-sync-hydration-vault-delta.mjs`. Trzy nazwane podmiany (`before` → `after`, skróty w manifeście),
wszystkie w scalaniu notatek pacjenta (`Le`), obok istniejącego uzupełniania planów opieki:

1. `hydration-admit-pair` — filtr wstępny pary notatek: `&&!CareMvpMayMerge&&!CareMvpSyncHydrationCandidate(Ej,g)){`
   dostaje `&&!TreatmentSyncHydrationCandidate(Ej,g)`, żeby para z tą samą wersją i kontekstem w ładunku doszła do
   blokady notatki, mimo że ładunek nie jest „nowszy”.
2. `hydration-under-lock` — pod blokadą notatki, na świeżo odczytanym rekordzie, tuż po bloku `CareMvpRecovered`: gdy
   ładunek nie wygrywa, a para jest kandydatem, `TreatmentHydrateSyncRecord` zwraca tutejszy rekord z treścią
   zaszyfrowaną ponownie z kontekstem z ładunku (reszta rekordu bez zmian) — zapis, wpis na listę zmian
   (`action:"merge"`), licznik i koniec obsługi pary. Te same sprawdzenia sesji (`Bses_pilnuj`) co w bloku planów.
3. `hydration-readable-source` — fragment po `/* END VILDA DIAGNOSIS MUTATION V1 */`.

- Warstwa jest najbardziej zewnętrzna. Baza: obraz warstwy usuwania rozpoznania `46535d45…` (bez zmian od raty 3);
  wynik: `d9efa2e5…`. `restoreDiagnosisMutationBaseline` zdejmuje ją jako pierwszą, więc skróty warstw pod nią i obraz
  bazy dla repozytorium źródeł modułu **nie zmieniają się**; blok natywny bez zmian.
- Odtworzenie: `node tools/treatment-sync-hydration-vault-delta.mjs --build USUWANIE.js vilda_vault.js`; kontrola:
  `node tools/treatment-sync-hydration-vault-delta.mjs`.
- Zmienione straże: `tools/diagnosis-mutation-vault-delta.mjs` (zdejmuje nową warstwę przed swoją),
  `tests/unit/klirens-existing-note-update-vault.test.mjs`.
- Straż zapisów budowanych z poprzedniego rekordu (`tests/unit/notatka-pozniejsza-zapis.test.mjs`, E3-PR0b2b): zapis
  `Object.assign({}, stored, { bodyCipher })` z `TreatmentHydrateSyncRecord` jest na jej liście jawnie — przenosi pola
  chwil poprzedniego rekordu, więc wolno mu to tylko dlatego, że nie zmienia pól widocznych (równe pola odczytu poza
  `treatmentContext` i polami chwil), numeru wersji ani chwili zapisu. Straż sprawdza te trzy warunki w źródle funkcji.
- Kotwice 1–3 istnieją też w sejfie gałęzi `agent/nowa-strona-glowna`. Przeniesienie warstwy tam wymaga zmiany stałej
  `BASE` **i** rozszerzenia reguły (sprostowanie z 2026-11-24): tamte notatki niosą także `visitContext` i `profileContext`,
  więc ścisła równość pól odczytu poza `treatmentContext` nie uzupełni rozpoznania należącego do wizyty.
- Lint: warstwa nie dokłada naruszeń do `eslint-suppressions.json`.

Od E3-PR0e3 (P-SYNC-WLASCICIEL, scalenie z `audyt` `65955ed4`, 2026-11-25; zmiana sejfu pod warstwą, teksty trzech
podmian i czytelne źródło bez zmian) bazą warstwy jest obraz warstwy usuwania rozpoznania `81de091b…`, a wynikiem —
bieżący `vilda_vault.js` (`7f863902e113d80d585e07d18a5e591a6e61f2120fddbf96dfc02baeddcebc29`; manifest warstwy
i `BASE` w narzędziu). Obrazy `46535d45…` i `d9efa2e5…` odpowiadają stanowi sprzed E3-PR0e3 (`audyt` `65955ed4`).

Od E3-PR0e2b (P-SYNC-WLASCICIEL, 2026-11-25; zmiana sejfu pod warstwą, teksty trzech podmian i czytelne źródło bez
zmian) bazą warstwy jest obraz warstwy usuwania rozpoznania `5e2be9eb…`, a wynikiem — bieżący `vilda_vault.js`
(`872594ee8907635464d6e7e76c54f161fa3bf817ddca7933ea03987461e67839`; manifest warstwy i `BASE` w narzędziu). Obrazy
`81de091b…` i `7f863902…` odpowiadają stanowi sprzed E3-PR0e2b (`audyt` `d6434893` i `30008d8f`).

Strażnik: `tests/unit/treatment-sync-hydration-vault.test.mjs`.

## Trwała tożsamość wizyt — źródło i granica artefaktu sejfu

Zmiana funkcjonalna `P-TRWALE-WIZYTY` ma bazę `audyt` z commita
`40d742d38f4d2924d3ba85a50d746790d0de6644`. Bazowy `vilda_vault.js` ma SHA-256
`4a545ca00de1a48d7c59036a1433be3513d52815dec3a3a78b7f6b5828c2e7a6`.
Reguły tożsamości i zachowania pełnego stanu wizyty opisuje [PATIENT_VISITS.md](PATIENT_VISITS.md).

Czytelny blok funkcji sejfu znajduje się w
`runtime/durable-visits-v1/vault-fragment.js`. Jest włączony do `vilda_vault.js`
między jednoznacznymi znacznikami `BEGIN/END VILDA DURABLE VISITS V1`.
`runtime/durable-visits-v1/manifest.json` zawiera dokładne, nazwane podmiany
punktów wpięcia, skróty ich treści, skrót czytelnego źródła i całego wyniku.
To źródło odtworzenia artefaktu; nie wymaga dodawania skryptu ani biblioteki
do przeglądarki. Moduły kontekstu wizyty i jej widoku są osobnymi czytelnymi
plikami `vilda_visit_context.js` i `vilda_visit_history_ui.js`.

Odtworzenie sejfu z przypiętej bazy:

```bash
git show 40d742d38f4d2924d3ba85a50d746790d0de6644:vilda_vault.js > /tmp/vilda-vault-visits-base.js
node tools/visits-vault-delta.mjs --rebuild /tmp/vilda-vault-visits-base.js /tmp/vilda-vault-visits-built.js
cmp vilda_vault.js /tmp/vilda-vault-visits-built.js
node tools/visits-vault-delta.mjs
```

Od E3-PR0b2a (P-KONFLIKT-ZAPISU-NOTATKI, pierwsza zmiana sejfu po tej integracji)
bazą delty jest obraz sejfu po tej zmianie bez bloku trwałych wizyt: SHA-256
`5d77d03694150d19957de8d42a35083d59dae24391f8b575d679c29bf754f49b`
(`tools/visits-vault-delta.mjs`, manifest). Przepis wyżej z `40d742d3` odtwarza stan
sprzed E3-PR0b2a narzędziem z tamtego stanu (`audyt` `214a44c7`); bieżące narzędzie
odrzuca tamtą bazę („unexpected input artifact”). Bieżącą bazę daje odwrócenie delty
z `vilda_vault.js`:

```bash
node --input-type=module -e "import { readFileSync, writeFileSync } from 'node:fs'; import { restoreDurableVisitsBaseline } from './tools/visits-vault-delta.mjs'; writeFileSync('/tmp/vilda-vault-visits-base.js', restoreDurableVisitsBaseline(readFileSync('vilda_vault.js', 'utf8')));"
node tools/visits-vault-delta.mjs --rebuild /tmp/vilda-vault-visits-base.js /tmp/vilda-vault-visits-built.js
cmp vilda_vault.js /tmp/vilda-vault-visits-built.js
```

Od E3-PR0b2b (P-NOTATKA-POZNIEJSZA) bazą delty jest obraz sejfu po tej zmianie bez bloku trwałych
wizyt: SHA-256 `a9672e38d4890b2516d3afd2f184006ad72ec4443cad8df7663d42abbb5731c4`. Baza z E3-PR0b2a
(`5d77d036…`) odpowiada stanowi sprzed E3-PR0b2b (`audyt` `3c1fc748`); bieżącą bazę daje to samo
odwrócenie delty co wyżej.

Od 2c (P-DOWOD-KROKU, 2026-11-18: nowy blok natywny z repozytorium źródeł modułu i bez haka
`40-visit-metadata`) bazą delty jest SHA-256
`fe4fad0b1119e4e6ee6fdaaca793f12d76614e4cac418328fc38756895c6fe2c`, a wynikiem — bieżący
`vilda_vault.js` (`175fb1ab57b47cf4b58d19369536722edc1177c1c3d7f83311e63727298bff9b`). Bazę daje to
samo odwrócenie delty co wyżej.

Od E3-PR0c (P-ZBIEZNOSC-ZDARZEN, odsyłanie poprawionych wizyt; zmiana tylko w bloku P-DZIENNIK-ZDARZEN) bazą
delty jest obraz sejfu po tej zmianie bez bloku trwałych wizyt: SHA-256
`22f7d1f27f71ea7cb01304cc048b885159d04cc237431d842064ddd3d199e86f`, a wynikiem — bieżący `vilda_vault.js`
(`4ca270bc7461e33d50b791242cd9298da710cfd651ffe1a099b059f80c4acd7a`). Baza z 2c (`fe4fad0b…`) odpowiada
stanowi sprzed E3-PR0c (`audyt` `64fa29dc`); bieżącą bazę daje to samo odwrócenie delty co wyżej.

Od E3-PR0d (P-ZBIEZNOSC-ZDARZEN, odsyłanie wpisów Kosza; zmiana tylko w bloku P-DZIENNIK-ZDARZEN) bazą delty jest
obraz sejfu po tej zmianie bez bloku trwałych wizyt: SHA-256
`417ac2f4df8debc5dcaa7b4cec452397a161f0803f9d4fdaf852ebf48d26115e`, a wynikiem — bieżący `vilda_vault.js`
(`ed2f7832ac7a4c06df08d36029e5700c24603587eb5828311bdc65546c3fabd1`). Baza z E3-PR0c (`22f7d1f2…`) odpowiada
stanowi sprzed E3-PR0d (`audyt` `4bff32aa`); bieżącą bazę daje to samo odwrócenie delty co wyżej.

Od E3-PR0d2 (P-ZBIEZNOSC-ZDARZEN, odsyłanie ukrytego wpisu Kosza karty usuniętej; zmiana tylko w bloku
P-DZIENNIK-ZDARZEN) bazą delty jest obraz sejfu po tej zmianie bez bloku trwałych wizyt: SHA-256
`5318fe8f57be1ed3a7cb093cfa8affea151007195519e042a81b96dc754a8620`, a wynikiem — bieżący `vilda_vault.js`
(`5f5ec15f783375b99066288f80bf653d825f4591255af5c0149c1838f0c0afde`). Baza z E3-PR0d (`417ac2f4…`) odpowiada
stanowi sprzed E3-PR0d2 (`audyt` `119f0225`); bieżącą bazę daje to samo odwrócenie delty co wyżej.

Od E3-PR0e1 (P-SYNC-WLASCICIEL, karta opróżniona przy „Scal pacjentów” zachowuje znany nagrobek scalenia; zmiana
poza blokiem P-DZIENNIK-ZDARZEN i poza blokiem trwałych wizyt) bazą delty jest obraz sejfu po tej zmianie bez bloku
trwałych wizyt: SHA-256 `3e7bcd5a4ef38b482c00d318db8cf9c126b50d024dcc182e65bb111a2f1aa2c8`, a wynikiem — bieżący
`vilda_vault.js` (`3f647b800629fd9118689af6d61f34e67a467c0f698dce68785fcb99e28cfe36`). Baza `a11b41b3…` (po
vildaclinic/vilda-calc#1026) odpowiada stanowi sprzed E3-PR0e1 (`audyt` `a7b2920b`); bieżącą bazę daje to samo
odwrócenie delty co wyżej.

Od P-BAZA-SZYBKIE (dwa odczyty dla statystyk Bazy pacjentów: `getNewestSnapshot` i `listPatientNotesByCategory`;
zmiana poza blokiem trwałych wizyt i poza blokiem natywnym) bazą delty jest obraz sejfu po tej zmianie bez bloku
trwałych wizyt: SHA-256 `776c4c6907f52c48a16a321d40599a9d8a0505ecd82bfe4a0eab4f41118e9b14`, a wynikiem — bieżący
`vilda_vault.js` (`63deb8c33eed2d17647803b985862c7efc7e1b7f9e7bdf930565fd6d9a04c97d`). Baza `3e7bcd5a…` odpowiada stanowi
sprzed P-BAZA-SZYBKIE (`audyt` `8f4f3cf8`); bieżącą bazę daje to samo odwrócenie delty co wyżej.

Od E3-PR0e2a (P-SYNC-WLASCICIEL, chwila przypisania wersji do karty — pierwsze wydanie nowego pola; zmiana poza blokiem
trwałych wizyt, w bloku P-DZIENNIK-ZDARZEN tylko kształt koperty i reguła pola odsyłania; wstawki w eksportach za końcem
tekstów haków, teksty 41 haków bez zmian) bazą delty jest obraz sejfu po tej zmianie bez bloku trwałych wizyt: SHA-256
`50063edfbe97d1174c95e6be489c81ae5294749bff2fe0860ec426a7c20a31f8`, a wynikiem — bieżący `vilda_vault.js`
(`3bebcc8ed48cd321ef5b2d2d5058fddebc40211d756f4978583a0f5d18cb9928`). Baza `776c4c69…` (po vildaclinic/vilda-calc#1058)
odpowiada stanowi sprzed E3-PR0e2a (`audyt` `ac0869f2`); bieżącą bazę daje to samo odwrócenie delty co wyżej.

Od E3-PR0e3 (P-SYNC-WLASCICIEL, zmiana wizyty po Koszu wraca do karty wpisu po „Scal pacjentów”; zmiana poza blokiem
trwałych wizyt i poza blokiem P-DZIENNIK-ZDARZEN, teksty 41 haków bez zmian) bazą delty jest obraz sejfu po tej zmianie
bez bloku trwałych wizyt: SHA-256 `16f6d3717292c6ca7dea3ea25a676b3690567103a38758c95244db8c890a1941`, a wynikiem —
obraz pod trzema warstwami P-ROZPOZNANIA (`119b941358b9256ec15d0e87298707510e98524e1aad67f8979cc26ffb4e4faf`;
warstwy i ich skróty — wyżej, łatki P-ROZPOZNANIA). Baza `50063edf…` (po vildaclinic/vilda-calc#1053) odpowiada
stanowi sprzed E3-PR0e3 (`audyt` `d2f1eded` i `65955ed4`); bieżącą bazę daje to samo odwrócenie delty co wyżej.

Od E3-PR0e2b (P-SYNC-WLASCICIEL, drugie wydanie chwili przypisania wersji do karty — zapis w „Scal pacjentów”, wpis Kosza
z tą chwilą, poprawka po Koszu w karcie scalonej; zmiana poza blokiem trwałych wizyt, w bloku P-DZIENNIK-ZDARZEN tylko
kształt koperty wpisu Kosza i reguła pola odsyłania Kosza, teksty 41 haków bez zmian) bazą delty jest obraz sejfu po tej
zmianie bez bloku trwałych wizyt: SHA-256 `ea18085ff297dad8805cc9e2c574a2173d39835b5189ac3b481fa322a8a4b10f`, a wynikiem —
obraz pod trzema warstwami P-ROZPOZNANIA (`efa04516546c0070d4b8240ba6b48baec40f804568360d785a8a059e11fe69cf`). Baza
`16f6d371…` (po vildaclinic/vilda-calc#1072) odpowiada stanowi sprzed E3-PR0e2b (`audyt` `d6434893` i `30008d8f`);
bieżącą bazę daje to samo odwrócenie delty co wyżej.

Każdy punkt wpięcia musi występować dokładnie raz. Narzędzie odrzuca inne
bajty bazy, zmianę źródła bez zgodnego manifestu, niejednoznaczny punkt wpięcia
i wynik różniący się od zapisanego skrótu. Odwrócenie delty musi odtworzyć
pełny plik bazowy bajt w bajt. Oryginalne skróty dowodu granicy natywnej
przestrzeni klinicznej pozostają bez zmian: `check_clinical_workspace_boundary.mjs`
najpierw odwraca dokładną deltę wizyt, następnie dotychczasową deltę Kt/V,
po czym wykonuje wcześniejszy dowód granicy natywnej przestrzeni klinicznej.
Nie usuwa dowolnych funkcji ani nie ignoruje zmian poza znanym blokiem.

Pełne odtworzenie i skróty sprawdzają `node tools/visits-vault-delta.mjs`
i `node tools/check_clinical_workspace_boundary.mjs`. Dotychczasowe asercje Kt/V nadal sprawdzają niezmienione
jednostki, nazwę badania, tożsamość i warunek podpisanej wartości URR.

### Szyfrowana tożsamość usuniętej wizyty w przestrzeni klinicznej

`snapshotTombstones[].visitCipher` mieści wyłącznie zaszyfrowany obiekt
`{version: 1, visitId}`. Nie przechowuje pomiarów, daty wizyty ani notatek.
Pozwala zachować identyfikację usuniętego zapisu po wygaśnięciu jego pełnej
treści klinicznej. Ten konkretny adres szyfru musi przechodzić przez kodek
przestrzeni klinicznej przy przechwyceniu, kopii i odtworzeniu.

Czytelne źródło rozszerzonego kodeka:
`runtime/durable-visits-v1/workspace-source-codec.mjs`. Jest kopią aktualnego
kodeka z rodziny `e410c8725541`, z ograniczoną zmianą: obsługą nowej ścieżki,
przechwyceniem jej szyfru i kontrolą minimalnego obiektu po odszyfrowaniu.
Inne nowe pola szyfrowane nadal są odrzucane. `visitCipher` nie może wskazywać
na cień pełnej dokumentacji medycznej ani przenosić dodatkowych pól.

`tools/build-visits-workspace-family.mjs` sprawdza pełny skrót bazowego drzewa
`e410c87255418a499356b314d4e2da79abbba5677fadbe5649e352eac0c5a34e`, kopiuje
51 modułów i zastępuje tylko wspomniany kodek. Używa dotychczasowego sposobu
obliczania adresu rodziny oraz formatu archiwum precache. Wynikiem jest rodzina
`67818dc1656f` z 51 modułami; 151 modułów z trzech wcześniejszych rodzin i ich
archiwa pozostają niezmiennymi zasobami historycznymi. Manifest wskazuje nowe
bieżące drzewo. Jego skróty pierwotnego fragmentu natywnego nadal opisują bazę
dowodu; dokładną zmianę adresu importu w sejfie obejmuje delta wizyt.

```bash
node tools/build-visits-workspace-family.mjs --write
node tools/build-visits-workspace-family.mjs
node tools/visits-vault-delta.mjs
```

Generator aktualizuje listę modułów i archiwum w manifeście, dopisuje adresy
nowej rodziny przed `END CLINICAL WORKSPACE PRECACHE V1` oraz odtwarza blok
`CLINICAL_WORKSPACE_PRECACHE_PACK`. Nie zmienia numeru SW ani wersji innych
zasobów. Testy `visits-workspace-codec.test.mjs` sprawdzają rzeczywiste
szyfrowanie, serializację źródła odzyskiwania i ponowne szyfrowanie tożsamości,
starsze dane, izolację sesji, odrzucenie dodatkowych pól i odtworzenie drzewa.
Test precache obejmuje wszystkie 202 adresy modułów, w tym 151 historycznych.

*(2026-11-18, 2c, P-DOWOD-KROKU.)* Kodek z tożsamością usuniętej wizyty ma teraz
źródło w repozytorium źródeł modułu (`vilda-source`,
`client/patient-clinical-workspace-source/codec.mjs`), a aktywną rodzinę modułów
buduje tamtejszy budowniczy (niżej, „Moduł planów z etapami — blok natywny sejfu
i rodzina modułów z repozytorium źródeł modułu”). Kopia
`runtime/durable-visits-v1/workspace-source-codec.mjs` zostaje: jest bajt w bajt
równa modułowi `codec.mjs` aktywnej rodziny (test w
`visits-workspace-codec.test.mjs`). `tools/build-visits-workspace-family.mjs`
zostaje dowodem historycznej rodziny `67818dc1656f`: domyślne uruchomienie
odtwarza ją z rodziny `e410c8725541` i czytelnego kodeka i sprawdza, że jej 51
modułów leży bajt w bajt wśród `historicalFiles`, a sejf jej nie wybiera
(„Visit workspace family: 67818dc1656f… (51 modules; historical bytes
retained).”); `--write` odmawia, gdy aktywna jest inna rodzina, więc nie
przywróci starej. Hak `40-visit-metadata` delty trwałych wizyt (zmiana adresu
importu rodziny wewnątrz fragmentu natywnego) jest usunięty — blok natywny
z budowniczego ma już adres aktywnej rodziny; delta ma 41 haków. Test precache
obejmuje 253 adresy modułów, w tym 202 historyczne. Zdanie wyżej, że skróty
pierwotnego fragmentu w manifeście opisują bazę dowodu, a zmianę adresu importu
obejmuje delta wizyt, dotyczy rodziny `67818dc1656f`. Od 2c `fragmentSHA256`
w manifeście opisuje blok natywny w `vilda_vault.js` taki, jaki jest, a delta
trwałych wizyt bloku nie zmienia.

### Wspólna prezentacja SGA w DocPro i nowym oknie danych

`sga_birth_module.js` zachowuje natywny silnik i dane norm. Narzędzie
`tools/extract-sga-presentation.mjs` mechanicznie wydziela istniejące funkcje
prezentacji, bez odtwarzania wzorów. Odtworzenie dokładnych bajtów:

```bash
git show 7f1f1ae052f9d22316a2a4fcffaef28978d8172e:sga_birth_module.js > /tmp/vilda-sga-original.js
node tools/extract-sga-presentation.mjs --input=/tmp/vilda-sga-original.js --output=/tmp/vilda-sga-extracted.js
cmp sga_birth_module.js /tmp/vilda-sga-extracted.js
node tools/build-sga-result-styles.mjs --check
```

Kompletne wyniki, komunikaty i HTML czternastu fikcyjnych przypadków
z oryginalnego kontrolera utrwala `tests/fixtures/sga-native-presentation.json`.
Test `sga-shared-presentation.test.mjs` wywołuje ten sam kod produkcyjny przez
DocPro oraz nowy czysty punkt wejścia. `vilda_sga_birth_results.css` pochodzi
wyłącznie z odpowiadających wynikowi reguł `inline_docpro_00.css`.

### Transport zasobów interfejsu wizyt i strony głównej w PWA

`vilda_visit_context.js`, `vilda_visit_history_ui.js`,
`vilda_visit_history_ui.css`, `vilda_home_workspace.js`,
`vilda_home_workspace.css`, `vilda_home_perinatal.js`,
`vilda_sga_birth_results.css` i `vilda_home_growth.js` oraz późniejsze moduły
prezentacji A2, zaleceń i Karty pacjenta pozostają niezależnymi źródłami
z oddzielnymi adresami offline z `?v=`. Pierwszy pakiet wizyt obejmował trzy
adresy. Po dodaniu Karty pacjenta pakiet obejmował dwadzieścia adresów.
Pierwsza instalacja pobiera ich dokładne treści w jednym archiwum JSON.
`tools/build-visit-ui-precache.mjs` odczytuje
bajty źródeł i bieżące wersje precache, zapisuje archiwum pod adresem z hashem,
manifest `runtime/visit-ui-precache/manifest.json` oraz konfigurację
`VISIT_UI_PRECACHE_PACK` w SW. Nie łączy wykonywanego kodu ani arkuszy stylów.

Przy aktualizacji worker szuka każdego zasobu w starszych pamięciach powłoki
pod kluczem przypiętym do pakietu i sprawdza SHA-256 jego treści. Gdy znajdzie
wszystkie, korzysta z tych kopii. Jeśli brakuje od jednego do trzech
zweryfikowanych zasobów, pobiera je z tego samego originu pod przypiętymi
adresami i sprawdza SHA-256 każdej odpowiedzi. Przy większej liczbie braków
lub błędzie któregokolwiek z tych pobrań worker pobiera pełne archiwum.

Worker weryfikuje pełne archiwum przez sprawdzenie jego SHA-256, listy członków
i SHA-256 wszystkich treści. W każdej ścieżce zapisuje odpowiedzi pod
oryginalnymi kluczami po zweryfikowaniu wszystkich zasobów pakietu, nadając
CSS typ `text/css`, a skryptom `text/javascript`. Manifest wizyt i strony
głównej oraz manifest przestrzeni klinicznej mają własne listy dozwolonych
zasobów i własne archiwa. Błąd weryfikacji pełnego archiwum przerywa instalację.

Po zmianie treści lub numeru `?v=` tych plików, **po** `npm run podbij-wersje`:

```bash
node tools/build-visit-ui-precache.mjs --write
node tools/build-visit-ui-precache.mjs
```

Poprzednie archiwa pozostają niezmienne i trafiają do `historicalPacks`.
Gałąź wydania nowej strony głównej (2026-11-28) zaczęła od manifestu z `audyt`:
116 archiwów z okresu integracji (137 MB) było publikowanych wyłącznie pod adresem
podglądu, więc nie weszło do `audyt`. `historicalPacks` zawiera archiwa opublikowane
w produkcji (`precache-f8becd2f7467.json`, `precache-63f051a1a9db.json`).
W pierwszym etapie integracji strony głównej jedno archiwum zastąpiło siedem
żądań. Dodatkowo jawna para bieżących adresów
`obesity_therapy.js` współdzieli świeżą odpowiedź zgodnie z istniejącym
mechanizmem aliasów. Budżety 600 żądań, 40 MB i model pięciu minut instalacji
pozostają bez zmian. Testy `visit-ui-precache-pack.test.mjs` sprawdzają
oryginalne treści, MIME, zakres `/vilda-calc/`, odrzucenie uszkodzeń i błędy
zapisu; `sw-precache-stron.test.mjs` nadal wykonuje rzeczywisty worker,
sprawdza wszystkie wymagane klucze oraz niezmienione budżety.

`vilda_gh_punkty_karta.js` (blok „Punkty leczenia” Karty pacjenta, P-GH-DO-KARTY
etap 4a rata 2) jest członkiem pakietu, ale nie ma go w `index.html`: ładuje go
`vilda_patient_treatment_ui.js` na żądanie, adresem zapisanym w napisie JS
(`GH_POINTS_SRC = 'vilda_gh_punkty_karta.js?v=…'`). Ten adres, wpis w `CORE_SHELL_URLS`
SW i członek pakietu mają ten sam `?v=`; `sw-precache-stron.test.mjs` sprawdza adres
doładowywany z pliku JS. Plik jest czytelnym źródłem (bez minifikacji). Instalacja
nie wykonuje dla niego osobnego żądania — przychodzi w archiwum pakietu.

### Nowe okno zaawansowanych obliczeń wzrostowych

`vilda_home_growth.js` jest czytelnym źródłem wykonywanym bez generowania.
Warstwa prezentacji i szkicu korzysta z kanonicznych pól, natywnych akcji
dodawania/usuwania pomiarów oraz `calculateGrowthAdvanced()`. Wyniki są
kopiami już wyrenderowanego `advResults`; nie odtwarza wzorów ani kwalifikacji
metod. `vilda_advanced_growth.js` i `vilda_growth_card_c.js` pozostają bajtowo
niezmienione. `vilda_trajectory_analysis.js` dodaje wyłącznie opt-in metadane
prezentacyjne już obliczonego modelu; bez flagi HTML pozostaje identyczny.

Regresje rzeczywistego zapisu i anulowania, tożsamości węzłów, metadanych,
blokad GH, zmiany pacjenta oraz F5 sprawdza `home-workspace-growth.spec.mjs`.
Odrębność formularza G/Th/P sprawdza `home-workspace-puberty.spec.mjs`.

Wariant A2 (2026-11-17): `vilda_home_growth_views.js` i
`vilda_home_growth_views.css` są bezpośrednimi, czytelnymi źródłami prezentacji.
Nie używają fikcyjnych modeli makiety Sites. Wykres wartości czyta natywne
`model.points` (również gotowe BMI), karty i opisy kopiuje z natywnego DOM.
Zakresy prognoz czytają `finalHeightPrediction.methods[].publikacjaCm` oraz
`errorHalfWidthCm`; wynik obcięty ma punkt bez wymyślonego symetrycznego zakresu.
Metadane modelu nie zawierają kontekstu konta/pacjenta i nie są zapisywane.

`vilda_gh_punkt_z_wiersza.js` dopuszcza opcjonalny host istniejącego formularza
we wspólnym dialogu opt-in. Pozostają ten sam aktor zapisu, dawki, jednostki,
sprawdzenie pokazanego pomiaru i import przez mostek. Dotychczasowy formularz
pod wierszem działa bez zmiany kontraktu poza podglądem.

`vilda_home_growth_charts.js` jest wspólnym wejściem do istniejących przycisków
PDF/kreatorów i szkicem kanonicznych adnotacji. Integracja Dokumentów dodaje
wyłącznie skrót do tego samego okna. Zasoby mają własne adresy i treści w
sprawdzanym po SHA pakiecie transportowym UI (11 zasobów). Dawne archiwa
pozostają niezmienione. Testy `trajectory-analysis` potwierdzają dokładność
metadanych i identyczny HTML bez flagi; `home-workspace-growth` sprawdzają
natywny GH, czyste anulowanie, prognozy, źródłowe węzły i geometrię mobile.

Wykresy zakresów używają procentowych współrzędnych SVG w rzeczywistym
widoku (bez rozciągania promienia punktów). Nie ustawiają stylów z JS. Nowy
arkusz korzysta z istniejących tokenów i wspólnej skórki; limity stylów inline
i instalacji PWA pozostają niezmienione.

### Karta pacjenta w nowej stronie głównej

`vilda_home_patient_data.js`, `vilda_home_patient.js`,
`vilda_home_patient.css`, `vilda_home_patient_note_host.js`,
`vilda_home_patient_note_host.css` i `vilda_home_dialog_history.js` są czytelnymi
źródłami wykonywanymi bez kompilacji. Wchodzą do tego samego transportu UI;
nie dodają zasobów do chronionej przestrzeni klinicznej.

Po F5 Baza może przykrywać Przegląd wznawianej wizyty przed pierwszym odczytem karty.
Wtedy `selectInline` przyjmuje wybraną zakładkę dla bieżącego pacjenta i migawki,
gdy w danym widoku nadal znajduje się jego początkowy komunikat ładowania.
Po zamknięciu Bazy zwykły odczyt otwiera tę zakładkę. W zamontowanym edytorze
decyzję o opuszczeniu zakładki nadal podejmuje jej natywny kontroler.

Adapter odczytuje istniejące API sejfu, modele planów i zapisane prezentacje
wyników badań. Nie wybiera dzisiejszej normy ani nie interpretuje wyniku
ponownie. Rozróżnienie wyników Klirensu i notatek wykorzystuje te same natywne
predykaty co aktualna Karta pacjenta. Błąd odczytu nie staje się pustą listą.

Czytelny most prezentacji w `vilda_auth_ui.js` otacza dotychczasową bramkę
`ga()`. Całe ciało `CareOpenLegacyNoteEditor` zachowuje pin z bazy `audyt`
(60dd540af147f7b4c2fec361bdf6758e899c66b4e20a6b87714061ac2399183d).
Host przenosi cały oryginalny węzeł edytora; nie rekonstruuje pól, transakcji,
konfliktów ani potwierdzeń. Natywne loadery Badania są wspólne dla widoku
i adaptera; publiczne `describeSummary` i `renderSummary` delegują do
dotychczasowych funkcji prezentacji Planu opieki i SGA.

Historia okien jest oddzielnym modułem stanu UI. Nie zapisuje dokumentacji
pacjenta. Odtwarzanie nieprzyjętego Wstecz zachowuje istniejący token,
a zamknięcie rodzica i dziecka rozlicza wspólne przejście historii.

## Moduł planów z etapami — blok natywny sejfu i rodzina modułów z repozytorium źródeł modułu (2c, 2026-11-18)

Fragment natywny w `vilda_vault.js` (tekst między `/* BEGIN VILDA CLINICAL WORKSPACE NATIVE V1 */`
a `/* END VILDA CLINICAL WORKSPACE NATIVE V1 */`), rodzinę modułów `runtime/clinical-workspace-v1/<12
znaków drzewa>/`, jej archiwum precache, `runtime/clinical-workspace-v1/manifest.json` oraz sekcje
`BEGIN/END CLINICAL WORKSPACE PRECACHE V1` i `CLINICAL_WORKSPACE_PRECACHE_PACK` w
`service-worker-kalorii.js` buduje `tools/build-clinical-workspace-runtime.mjs` w prywatnym
repozytorium źródeł modułu (`vilda-source`). Czytelne źródła są tam w
`client/patient-clinical-workspace*/`. Bieżące artefakty: commit
`f2130f8993aa9f07de8b4ef7970b2cf23127c8dc`, drzewo
`0278bf7106c27008499d80c14acf3e2d733cccb52f3b06debbd91c443874cb25` (51 modułów), `fragmentSHA256`
`f1605482c3466e86c9c7ff94e19859eeaea8a70b5e6ccb0fad4fa302f2101d78`, `integratedVaultSHA256`
`077c76e943710aff8712b87921fd288d12b24d8a30a5c7787a53e89f45c8fb97`, archiwum
`runtime/clinical-workspace-v1/0278bf7106c2/precache-3689c59590e5.json`. Baza sejfu bez zmian:
`44d82633d45bf9db1e964457c69d07f2009b683848a00d21315fc63fdd542499`.

Od E3-PR0c (P-ZBIEZNOSC-ZDARZEN; zmiana sejfu tylko poza blokiem natywnym, w bloku P-DZIENNIK-ZDARZEN) baza sejfu to
`06ea023197d3e70fc30e965d5b2b57744fbbcbc0f638f5baa798e5ce3e209031`, a `integratedVaultSHA256` (obraz pośredni) —
`76214599a49249fc762d29e4eb31f079440ef254149ffc8cde8ecf5e36b77bb2`. Blok natywny, haki natywne, rodzina modułów
`0278bf7106c2`, `fragmentSHA256` i archiwum bez zmian; bieżące wartości są w `runtime/clinical-workspace-v1/manifest.json`.

Od E3-PR0d (P-ZBIEZNOSC-ZDARZEN; zmiana sejfu tylko poza blokiem natywnym, w bloku P-DZIENNIK-ZDARZEN) baza sejfu to
`e0fdbf3504adef9db240a1584231e2f6b5e041172de3da9d39b37e90c9f0ea50`, a `integratedVaultSHA256` (obraz pośredni) —
`d9f5b5e9dc36b0f87f172f925d0235e7c9455fb9aafff0dfbe738d88a8b7e0b0`. Baza z E3-PR0c (`06ea0231…`) odpowiada stanowi
sprzed E3-PR0d (`audyt` `4bff32aa`). Blok natywny, haki natywne, rodzina modułów `0278bf7106c2`, `fragmentSHA256`
i archiwum bez zmian; bieżące wartości są w `runtime/clinical-workspace-v1/manifest.json`.

Od E3-PR0d2 (P-ZBIEZNOSC-ZDARZEN; zmiana sejfu tylko poza blokiem natywnym, w bloku P-DZIENNIK-ZDARZEN) baza sejfu to
`8855e4a1ff4b5225e233ad1bb8b9ab2808b0df75d42dcd043d9245e5709d9ff4`, a `integratedVaultSHA256` (obraz pośredni) —
`a54d9c62a128bdf7031a5a54257b10872b0913f33963747604ad772e33432e8f`. Baza z E3-PR0d (`e0fdbf35…`) odpowiada stanowi
sprzed E3-PR0d2 (`audyt` `119f0225`). Blok natywny, haki natywne, rodzina modułów `0278bf7106c2`, `fragmentSHA256`
i archiwum bez zmian; bieżące wartości są w `runtime/clinical-workspace-v1/manifest.json`.

W Terminarzu operacja zamknięcia zwykłej listy oczekujących sprawdza jej aktualny skład i zapisuje
usunięcie listy oraz terminu w metadanych sejfu. Przy ponownym budowaniu bloku natywnego należy
zachować kopiowanie argumentów `addWaitlistList` i `completeWaitlistBooking` oraz wyłączną
blokadę obszaru roboczego dla `completeWaitlistBooking` w ścieżce V1. Aktualne skróty obu warstw
sejfu są zapisane w ich manifestach.

Od E3-PR0e1 (P-SYNC-WLASCICIEL; zmiana sejfu tylko poza blokiem natywnym — `Bsw_przenies`, `Bsw_poOddaniu`
i komentarze) baza sejfu to `75fa66c9e580e9ac051c7300b621de8cb03ede637cad026afc0f15c7b1a0ec68`, a
`integratedVaultSHA256` (obraz pośredni) — `32f1087105a3d8efb4ba701ebdba608bac21bbc7bb9387e86b9e0f067b434115`.
Baza `1464cdf4…` (po vildaclinic/vilda-calc#1026) odpowiada stanowi sprzed E3-PR0e1 (`audyt` `a7b2920b`). Blok
natywny, haki natywne, rodzina modułów `0278bf7106c2`, `fragmentSHA256` i archiwum bez zmian; bieżące wartości
są w `runtime/clinical-workspace-v1/manifest.json`.

Od P-BAZA-SZYBKIE (zmiana sejfu tylko poza blokiem natywnym — funkcje `Bnw_najnowsza` i `Bnw_notatki` oraz dwa wpisy
mapy eksportu) baza sejfu to `8f8d3490c8b7178f07441a83f18d9a870f0dfeaa3f1d96977086b4027b57a6cc`, a
`integratedVaultSHA256` (obraz pośredni) — `5c395dd0d24f19a3b76116d93d416d956699bda31100d486f75ac0731e8d1d85`.
Baza `75fa66c9…` odpowiada stanowi sprzed P-BAZA-SZYBKIE (`audyt` `8f4f3cf8`). Blok natywny, haki natywne, rodzina
modułów `0278bf7106c2`, `fragmentSHA256` i archiwum bez zmian; bieżące wartości są w
`runtime/clinical-workspace-v1/manifest.json`.

Od E3-PR0e2a (P-SYNC-WLASCICIEL; zmiana sejfu tylko poza blokiem natywnym — chwila przypisania wersji do karty: łączenie
w drogach zapisu, eksporty, importy, porównanie właściciela wersji, kształt koperty i reguła pola odsyłania, komentarze)
baza sejfu to `989fec00e7cbcb8478c972b666cb2a97479e5eb0decf9364bb2cae58b03143c6`, a `integratedVaultSHA256` (obraz
pośredni) — `916382e1b0b0a5f4985b105d396f5c60a1f702ccf9298d7c0861aeabefa0d6d6`. Baza `8f8d3490…` (po
vildaclinic/vilda-calc#1058) odpowiada stanowi sprzed E3-PR0e2a (`audyt` `ac0869f2`). Blok natywny, haki natywne,
rodzina modułów `0278bf7106c2`, `fragmentSHA256` i archiwum bez zmian; bieżące wartości są w
`runtime/clinical-workspace-v1/manifest.json`.

Od E3-PR0e3 (P-SYNC-WLASCICIEL; zmiana sejfu tylko poza blokiem natywnym — decyzja i zapis wersji wracającej do karty
wpisu Kosza, wpisy Kosza w przeniesieniu wersji karty usuwanej, komentarze; blok P-DZIENNIK-ZDARZEN bez zmian) baza sejfu
to `a693e447bddeb0e021ee8b8187026956b9fddf87e477c9141f613e1152af0f11`, a `integratedVaultSHA256` (obraz pośredni) —
`81671471feccf5ae6c92d772728a32520f199a545f0fcdb118f3d81f9074c947`. Baza `989fec00…` (po vildaclinic/vilda-calc#1053)
odpowiada stanowi sprzed E3-PR0e3 (`audyt` `d2f1eded` i `65955ed4`). Blok natywny, haki natywne, rodzina modułów `0278bf7106c2`,
`fragmentSHA256` i archiwum bez zmian; bieżące wartości są w `runtime/clinical-workspace-v1/manifest.json`.

Od E3-PR0e2b (P-SYNC-WLASCICIEL; zmiana sejfu tylko poza blokiem natywnym — zapis chwili przypisania w „Scal pacjentów”
i gałęzi następcy, wpis Kosza z tą chwilą, reguła Kosza z decyzji z 2026-11-25, licznik zmienionej wersji, komentarze;
w bloku P-DZIENNIK-ZDARZEN tylko kształt koperty wpisu Kosza i reguła pola odsyłania Kosza) baza sejfu to
`732b860ff28846d8237a28a6f8d628c0224c4a7cacea8f3708c095d169b1aa07`, a `integratedVaultSHA256` (obraz pośredni) —
`270ee6d787236622c312953f73e0e8c65eab35563c0dabdff67822f6033ddc8f`. Baza `a693e447…` (po vildaclinic/vilda-calc#1072)
odpowiada stanowi sprzed E3-PR0e2b (`audyt` `d6434893` i `30008d8f`). Blok natywny, haki natywne, rodzina modułów
`0278bf7106c2`, `fragmentSHA256` i archiwum bez zmian; bieżące wartości są w `runtime/clinical-workspace-v1/manifest.json`.

Warstwy `vilda_vault.js` od środka: baza → blok natywny i 16 haków natywnych (manifest,
`nativeHooks`) → delta Kt/V (`tools/klirens-ktv-vault-delta.mjs`, poza blokiem) → delta trwałych
wizyt (`runtime/durable-visits-v1/`, `tools/visits-vault-delta.mjs`). Budowniczy zna tylko dwie
pierwsze. Jego `vilda_vault.js` nie ma delty Kt/V ani trwałych wizyt — **nie kopiować go do tego
repozytorium.**

Nowe artefakty (budowniczy uruchamiany tylko z `--output` na kopii tego repozytorium, nigdy na samym
repozytorium). Budowniczy importuje parser `acorn`, więc w checkoutcie repozytorium źródeł modułu najpierw
`npm ci`:

```bash
(cd <vilda-source> && npm ci)
node --input-type=module -e "import { readFileSync, writeFileSync } from 'node:fs'; import { reduceClinicalWorkspaceVault } from './tools/check_clinical_workspace_boundary.mjs'; writeFileSync('/tmp/vilda-baza-sejfu.js', reduceClinicalWorkspaceVault(readFileSync('vilda_vault.js', 'utf8')));"
sha256sum /tmp/vilda-baza-sejfu.js   # = baseVaultSHA256 z manifestu i BASE z kontroli granicy
mkdir -p /tmp/vilda-kopia && git archive HEAD | tar -x -C /tmp/vilda-kopia
node <vilda-source>/tools/build-clinical-workspace-runtime.mjs --source-vault /tmp/vilda-baza-sejfu.js --output /tmp/vilda-kopia
```

Z kopii do repozytorium:
1. Katalog nowej rodziny z archiwum precache i `runtime/clinical-workspace-v1/manifest.json` bez zmian.
   Dawne rodziny zostają (manifest przenosi je do `historicalFiles`).
2. W `service-worker-kalorii.js` tylko sekcja `BEGIN/END CLINICAL WORKSPACE PRECACHE V1` (dawne adresy
   zostają) i `CLINICAL_WORKSPACE_PRECACHE_PACK`.
3. W `vilda_vault.js` tylko tekst między znacznikami `BEGIN` i `END VILDA CLINICAL WORKSPACE NATIVE V1`
   — zastąpiony blokiem z `vilda_vault.js` kopii; poza blokiem bajt w bajt.

Kontrola warstw: `restoreKtvVaultBaseline(restoreDurableVisitsBaseline(vilda_vault.js))` ma skrót
`integratedVaultSHA256` z manifestu budowniczego, a budowniczy z `--check` na kopii, w której
`vilda_vault.js` zastąpiono tym obrazem pośrednim, kończy się „Checked 257 clinical workspace runtime
files.” (stan 2c):

```bash
node --input-type=module -e "import { readFileSync, writeFileSync } from 'node:fs'; import { restoreDurableVisitsBaseline } from './tools/visits-vault-delta.mjs'; import { restoreKtvVaultBaseline } from './tools/klirens-ktv-vault-delta.mjs'; writeFileSync('/tmp/vilda-obraz-posredni.js', restoreKtvVaultBaseline(restoreDurableVisitsBaseline(readFileSync('vilda_vault.js', 'utf8'))));"
sha256sum /tmp/vilda-obraz-posredni.js   # = integratedVaultSHA256 z runtime/clinical-workspace-v1/manifest.json
rm -rf /tmp/vilda-kontrola && mkdir -p /tmp/vilda-kontrola && git archive HEAD | tar -x -C /tmp/vilda-kontrola
cp /tmp/vilda-obraz-posredni.js /tmp/vilda-kontrola/vilda_vault.js
node <vilda-source>/tools/build-clinical-workspace-runtime.mjs --source-vault /tmp/vilda-baza-sejfu.js --output /tmp/vilda-kontrola --check
```

Polecenia czytają pliki zatwierdzone w `HEAD`; zmiany jeszcze niezatwierdzone trzeba najpierw zatwierdzić albo
skopiować do kopii.

Potem delta trwałych wizyt: hak, którego tekst zmienił się wewnątrz bloku, usunąć albo przepisać
(w 2c usunięty hak `40-visit-metadata`); bazę delty (odwrócenie delty wyżej, „Trwała tożsamość
wizyt”) zapisać w `runtime/durable-visits-v1/manifest.json` (`baseVaultSHA256`),
`tools/visits-vault-delta.mjs` (`BASE`), a
`integratedVaultSHA256` = skrót nowego `vilda_vault.js`. Na końcu `node tools/visits-vault-delta.mjs`,
`node tools/check_clinical_workspace_boundary.mjs` i testy rodziny i pamięci offline
(`visits-workspace-codec`, `clinical-workspace-precache-pack`, `sw-precache-stron`). Blok natywny
zmienia się tylko w środku, więc baza sejfu (`baseVaultSHA256`, `BASE`) zostaje, o ile nie zmieniły
się haki natywne.

Adres `vilda_care_plan_mutation.js?v=…` stoi wewnątrz bloku natywnego i ustawia go repozytorium
źródeł modułu; kontrola granicy wymaga, żeby ten adres był w pamięci offline. Po zmianie
`vilda_care_plan_mutation.js`, `vilda_care_plan_model.js` albo `vilda_care_template_model.js` tutaj trzeba
nowych kopii tych plików w testach repozytorium źródeł (pin SHA-256 wszystkich trzech) i nowych artefaktów.

`npm run podbij-wersje` daje zmienionemu `vilda_care_plan_mutation.js` numer o jeden większy niż najwyższy
w `audyt` i przepisuje ten adres we wszystkich skryptach korzenia, także w bloku natywnym. Numer we fragmencie
z repozytorium źródeł modułu musi więc być tym samym numerem (w 2c: `?v=3`, bo `audyt` `fe4f1754` ma najwyżej
`?v=2`). Gdy podbicie zmieni blok, `node tools/check_clinical_workspace_boundary.mjs` (także w `npm test`)
i `node tools/visits-vault-delta.mjs` kończą się błędem — wtedy nowy fragment z tym numerem z repozytorium
źródeł modułu, nie zmiana ręczna.

### Integracja aktualnej rodziny natywnej z rejestrem leczenia (2026-11-18)

Po przyjęciu `audyt` `64fa29dc` do integracji strony głównej rejestr leczenia
jest odtwarzany z dokładnego oficjalnego Vaulta
`175fb1ab57b47cf4b58d19369536722edc1177c1c3d7f83311e63727298bff9b`.
Te same osiemnaście publicznych haków z
`runtime/patient-treatment-v1/manifest.json` oraz niezmienione trzy źródła
modelu, magazynu i fragmentu dają obraz
`74c915fe38120adbd9be1158756853ae4bec0432c4c384c9e020f169d9714127`.
Wynik jest bajtowo identyczny z połączeniem obu zatwierdzonych zmian.
Chroniony fragment natywny pozostaje bajtowo zgodny z wydaniem `audyt`;
publiczna delta leczenia go nie modyfikuje.

Aktualne przypięcia wejścia/wyjścia warstwy leczenia zostały odświeżone.
Historyczna baza natywnej integracji `44d82633…`, definicje jej haków,
niezmienne rodziny modułów oraz opublikowane archiwa zachowują swoje dowody.
Po usunięciu bieżącego fragmentu natywnego i odwróceniu jego dokładnych haków
baza publiczna nadal wynosi
`e02ac735993506a4cc30a450524fce89b5fe1108a2e053e1838f1be90d0a0fc5`.
Weryfikują to `patient-treatment-vault-delta.mjs`,
`check_clinical_workspace_boundary.mjs` i testy granic źródła.


## Przypomnienia w kontekście wybranego pacjenta

`vilda_home_reminders.js` oraz `.css` są czytelnymi źródłami warstwy prezentacji.
Sam ich załadunek nie montuje karty, nie odczytuje danych i nie zmienia zakresu
przypomnień. Dekorator wymaga jawnej flagi podglądu oraz wywołania przez
natywny kontroler. Niezmienione węzły przycisków, formularzy, wyników, błędów
i paginacji zachowują swoje natywne procedury obsługi.

Dokładne haki w `vilda_auth_ui.js` odtwarza
`tools/home-reminders-auth-hooks.mjs`. Narzędzie sprawdza SHA256 bazowego
artefaktu B1, jednoznaczność par źródłowych oraz pełne odwrócenie i ponowne
zastosowanie zmian. Nie zastępuje reguł kategorii, dat, kwalifikacji ani
natywnych zapisów. Wyjątki od starego położenia karty wymagają oryginalnego
`#remindersInline` z jawnym znacznikiem wewnątrz `#vhomeMainCards`; blokady
konta i dostępu oraz osłona prywatności pozostają natywne.

```bash
node tools/home-reminders-auth-hooks.mjs --check
node tools/patient_b1_auth_hooks.mjs --check
```

Stan odczytu, pełne liczniki i sformatowane daty pochodzą od kontrolera.
Brak wyniku odczytu nie staje się liczbą zero. Osobne natywne formularze
oraz szczegóły zapisu spoza bieżącej listy są przekazywane bez kopiowania ich
pól lub reguł. Domyślne wejścia pozostają globalnym widokiem natywnym.
Czytelny `vilda_home_reminders_runtime.js` umieszcza oryginalny host i wiąże
jego kontekst z kontem, wybranym pacjentem oraz wizytą. Opcjonalne haki
kontrolera filtrują wszystkie wejścia do tego samego pacjenta i używają
natywnego odczytu również dla przyszłych terminów. Osobne globalne odczyty
nadal zasilają dzwonek. Po zmianie kontekstu nie są przyjmowane spóźnione
odpowiedzi ani nowe akcje zapisu z poprzedniego widoku; zapis już przekazany
sejfowi zachowuje pierwotne identyfikatory. Domyślne wejście globalne pozostaje
bez filtra pacjenta. Nowe źródła nie wprowadzają wzorów klinicznych ani nowego
sposobu utrwalania danych.

Przed przekazaniem zakresu do powłoki kontroler sprawdza jej obsługę kontekstu
pacjenta i kompletność prezentacji. Niepełna aktualizacja wymaga odświeżenia
całej karty. Zakres pozostaje związany z kontrolerem niezależnie od dostępności
dekoratora; wejścia do odczytu i okna sprawdzają zgodność przed wykonaniem.


Przy włączeniu `audyt` `04fbc4fcd62a22113f48793f11b760b3cd4343be`
(PR994) zachowano pełną bazę integracji z mostem prezentacji notatek.
Dokładne pięć zmian natywnego modułu leczenia otyłości przeniesiono z
`64fa29dc` bez modyfikowania haków B1 i Przypomnień. Odwrócenie samych
haków Przypomnień daje teraz SHA256
`05788f1bac66edfb60c8069c45db4c98ebce30ba770a0626d6d022456386f1b1`;
ponowne zastosowanie tych samych par odtwarza połączony artefakt bajtowo.
Nie odtwarzano ani nie zmieniano obliczeń klinicznych przy scalaniu.

## Dodatkowe narzędzia — prezentacja liczby oddechów, etap 7A

Czytelny respiratory_module.js jest źródłem wykonywanym bez kompilacji.
VildaRespiratory.buildResult(input, nativeEngine) zwraca html i severity.
Przyjmuje kontekst wieku, wypełnienie pól wieku, rrRaw, temperaturę, stan,
populację i tryb profesjonalny jako argumenty. Obliczenia deleguje do
przekazanego vitalSigns. Nie odczytuje DOM, konta, pacjenta ani persistence.
Jawny resolver silnika i leniwe gettery są używane wyłącznie przez natywny
wrapper, aby zachować pierwotną kolejność odczytów i walidacji.

Wspólny prywatny rdzeń zachowuje oryginalną prezentację. Funkcje classify,
percText, sourceNote, resetTone, applyTone, setTrustedHtml, ageFieldsFilled
i init są bajtowo identyczne z oryginałem. Natywny renderer zachowuje montaż,
inicjalizację i efekty; nowe okno narzędzia nie jest w tym przyroście aktywowane.

Oryginalny plik jest przypięty w tests/fixtures/respiratory-module-before-tools.js.txt,
z pochodzeniem w pliku .origin.json: commit 7de34c337d65658572d6889fea118ba63d5dc2b4,
Git blob bfff8fc89081ae1f12cbc5d12e352b30cf4fd980, SHA256
a17c0e0ec94f5e9654c8007ec22bcce5efcc8ecc9829de748db2f582ab3fd09c.
Fixture nie jest odtwarzany z nowej implementacji. Test
tests/unit/respiratory-presentation-parity.test.mjs uruchamia obie wersje
z rzeczywistym vitalSigns.js i porównuje wynik oraz uporządkowany ślad efektów.

Przy włączeniu audyt 00ec793aed5979bee58280ba7c4dd507f470758d (PR991)
zachowano dokładne zmiany natywnej obsługi bezczynności karty. Niezależne
odtworzenie pięciu par AuthUI i jednej pary SessionBridge jest bajtowo zgodne
z połączonym artefaktem. Haki B1 i Przypomnień oraz most prezentacji notatek
pozostają zachowane. Baza po odwróceniu haków Przypomnień ma teraz SHA256
f493d3850028758156fd78dbd96abef5a811b16324e5763afd8dc695838d5f50.
Sejf, manifesty kliniczne i pakiet transportu UI nie zmieniły się przy tym scaleniu.

## Zgodność B1 z dziennikiem leczenia otyłości (#997)

Włączenie `audyt` `d99ec4597824442f3e3917a3fb68d4e65fea7202` zachowuje
dziewięć dokładnych zmian natywnego AuthUI względem `00ec793a`. Adaptacja B1
kończy listę przenoszonych węzłów przed natywną nawigacją, a odnośnik dziennika
z Notatek wybiera Leczenie wyłącznie na karcie B1. Czytelny skrypt
`tools/patient_b1_auth_hooks.mjs` odtwarza opcjonalny kontekst Home w `Ob_dz`
i przekazanie go do `VildaDziennikOtylosciUI.sekcja`. Odwrócenie samych haków
Przypomnień daje SHA256
`6bdd0fe8ff72b4a2c9199155b2274351a1e80f7379e6d0d2e5d661029f253e33`;
ponowne nałożenie odtwarza artefakt bajtowo.

`vilda_cykle_leczenia.js` pozostaje czytelnym źródłem natywnego dziennika.
Opcjonalny `homeContext` wiąże wyłącznie jego aktora UI z dokładnym właścicielem
karty Home. `VildaHomePatient.captureOwner()` zachowuje istniejący predykat
konta, PRO, pacjenta, wczytania i wizyty; B1 sprawdza go synchronicznie.
Zamknięcie formularza lub utrata właściciela unieważnia zachowane akcje przed
nowym wywołaniem `Dz.zapisz`. Rozpoczęta partia może zakończyć zapis pierwotnego
pacjenta, lecz nie odświeża zastępczej karty. Rzeczywisty panel DIV korzysta
z B1 Back, zwalniania i rozmiaru 1000 × 820 przez jawne `isOpen`, `requestClose`
i `dispose`; nie jest traktowany jak `HTMLDialogElement`. Koordynator potwierdza
obsługę aktora przez `cleanup.actorLifetimeVersion = 1`; niepełny kontekst albo
stary koordynator nie otwierają aktywnego formularza. Jawny kontekst Home
wymaga też `actorLifetimeVersion = 1` przed każdą akcją sekcji, włącznie
z usunięciem i przywróceniem bez okna. Auth przyjmuje tylko prezentację B1
potwierdzającą ten kontrakt i obsługującą pełny odczyt właściciela Home.
Starszy składnik nie może udostępnić słabszego `isCurrent` nowemu dziennikowi.
Bez `homeContext`
pozostaje natywny przepływ. Silnik dziennika, DTO, reguły kliniczne, monitor
DocPro i sejf nie są zmienione przez tę adaptację.

Podgląd Notatek Home wyklucza całą kategorię `leczenie-otylosci`, tak jak
natywne `Ob_dzNotatki`; nie interpretuje treści JSON. Testy wywołują rzeczywiste
kodowanie dwóch wersji wpisu i natywne argumenty konstruktora karty.
Regresja `home-workspace-native-diary-lifetime.spec.mjs` (usunięta 30.12.2026) zachowywała oryginalny
moduł prezentacji B1 z `96c31d23` w `home-b1-before-diary-lifetime.js.txt`
z pochodzeniem i SHA256 w sąsiednim pliku `.origin.json`. Sprawdza również
bezpośrednie usunięcie i przywrócenie przy starszym koordynatorze, bez kopiowania
silnika klinicznego ani formatu zapisu.

## Zgodność B1 z Postępami z dziennika (#1000)

Włączenie `audyt` `4bff32aaec358310987ef78936cba75cd0b61248` zachowuje
natywną projekcję Postępów, flagi konfliktu i politykę poprawek w DocPro.
W `formularz`, `usun` i `przywroc` kontrola życia B1 poprzedza tę politykę.
Natywne wersje silnika i UI dziennika `2` są niezależne od kontraktu aktora
Home `actorLifetimeVersion = 1`.

`tools/patient_b1_auth_hooks.mjs` obejmuje nowe odświeżenie
`Ob_dz`: po odczycie sprawdza właściciela Home przed rysowaniem i powiadomieniem.
Nowy słuchacz Postępów sprawdza tego samego właściciela karty, a odbiorca Home
przyjmuje tylko powiadomienie z nadal aktualnej pierwotnej karty źródłowej
(`CareReadOwner` oraz jej `Eo`). Źródło nie przechwytuje nowego właściciela po
odczycie. Domyślni odbiorcy zachowują natywne działanie. Przekazywane są
oryginalne punkty dziennika, bez zmiany obliczeń, DTO i zapisu.

Po tej adaptacji odwrócenie 16 par zabezpieczeń Auth daje SHA256
`a87a1b6641f2077ebb37e388f6d48f962587bedf92fd283033c7dce2e4cc30a5`;
odwrócenie samych haków Przypomnień daje
`989b14df2fab607e390d3e45d230eb4b023103f51e182c5eb95ae64d4e97f5ab`.
Po odwróceniu obu zestawów bazą jest
`0d4e7c5f415c6dcaa07889969e971958b5dcb828367513a57622fc51da630c60`.
Ponowne nałożenie odtwarza artefakt bajtowo; kontrola silnika dziennika odnosi
się teraz do natywnego `4bff32aa`, a historyczna fikstura B1 pozostaje bez zmian.

## Zgodność z trajektorią dziennika (#1002) i lokalne decyzje o grupach

Scalenie `audyt` `fb98a88f0054a1299b417964b4025a04f26b924b` zachowuje
natywne `Ob_dzPunkty(s,GdNotatki)` w obu konstruktorach kontekstu Auth oraz
oryginalny silnik dziennika, karty podsumowania i regułę przypisania wizyty.
Nie zmienia obliczeń ani źródeł danych klinicznych. Po tej aktualizacji,
przed dołożeniem poniższego modułu, odwrócenie 16 par zabezpieczeń Auth daje
`40fa4dc05fac4e239c6a2bb574009edd81b6ce441932f5b6b47d535422db42f4`,
odwrócenie samych haków Przypomnień daje
`91e29536418022446f5d5d9ad2b3933cf7eff8f4c6ab75bd95fe47593f7e486b`,
a odwrócenie obu zestawów daje
`98d90618b877cdc696020f7e726b5d16deeff201deebdaffbdd97afe7fd2c9f3`.

Te skróty uwzględniają oficjalne wyrównanie wersji zasobów względem
historii publikacji. Między `75db10e2` i `f652cd58` jedyną zmianą w samym
Auth było `clcr_record_resources.js?v=27` → `?v=31`; po zastąpieniu wyłącznie
liczbowych tokenów `?v=` te dwa historyczne pliki są bajtowo identyczne.
Późniejsze ograniczone ponowienie zapisu opisane poniżej należy wyłącznie
do odwracalnego bloku Bsc. Skrót bazy po odwróceniu samej warstwy Bsc wynosi
`f22c3d7dd90990e02f5a527527857d3f207fe52a502e5fbdb8d310b39a873735`.

Czytelny blok `ACCOUNT DUPLICATE DISMISSALS V2` w `vilda_auth_ui.js` oraz
`tools/account-duplicate-dismissals-auth-hooks.mjs` stanowią źródło i dokładny
odwracalny przepis na ograniczoną zmianę funkcji „To różne dzieci”. Kontrola
`node tools/account-duplicate-dismissals-auth-hooks.mjs --check` odwraca
wyłącznie ten blok i jego haki do dokładnego artefaktu sprzed tej zmiany,
a następnie odtwarza wynik bajtowo. Dotychczasowe 16 par zabezpieczeń i haki
B1/Przypomnień pozostają odwracalne; ich kontrole najpierw odejmują nową,
niezależną warstwę. Nie ma nowego pliku ładowanego przez aplikację.

To decyzja interfejsu osobna dla konta oraz tej przeglądarki na urządzeniu.
Moduł używa wyłącznie publicznych `encryptPayloadForCurrentUser` i
`decryptPayloadForCurrentUser` sejfu oraz przechwyconego
`VildaPersistence.getStorage('local')`. Nie tworzy klucza szyfrującego i nie
zmienia sejfu. Tryb lokalny daje lokalną trwałość, a natywny adapter trybu
jednorazowego lub chmurowego daje tylko czas życia jego `sessionStorage`.
Nie ma synchronizacji, kopii zapasowej ani zapasu w jawnym storage lub RAM
udającym trwały zapis. Zewnętrzna wartość ma tylko `{iv,data}`; szyfrowany
ładunek ma `schema:2`, `purpose:'duplicate-groups-dismissed'`, `accountId`
i maksymalnie 200 oryginalnych sygnatur `Bsc3`. Nie normalizuje ani nie
skraca identyfikatorów. Ładunek ma limit 262144 bajtów UTF-8, a koperta
524288 bajtów; przekroczenie limitu pozostawia grupę widoczną i pokazuje
błąd.

Odczyt kończy się przed zbudowaniem natywnych grup listy. `Bsc4` pozostaje
synchronicznym odczytem RAM z kontrolą konta, biletu sejfu, adaptera, trybu
i życia dokumentu. Zapis pod rzeczywistym wyłącznym Web Lockiem odczytuje
najnowszą kopertę, odszyfrowuje, dołącza jedną sygnaturę, szyfruje i sprawdza
zapis w tym samym adapterze. Gdy przed pierwszym zapisem zmieni się surowa
koperta (również przy opóźnionym dostarczeniu zdarzenia storage w WebKit),
wykonuje cały odczyt, połączenie sygnatur i szyfrowanie najwyżej trzykrotnie
pod tą samą przyznaną blokadą i w tym samym limicie czasu. Nie ponawia
błędów odczytu, kryptografii, zapisu ani potwierdzenia po zapisie.
Blokada obejmuje również oczekiwanie na kryptografię.
Brak obsługi blokad, błąd zapisu i przekroczenie 8 sekund
kończą się widocznym niepowodzeniem. Osiem sekund jest liczone od danego
kliknięcia, łącznie z oczekiwaniem w kolejce dokumentu; zadanie przeterminowane
w kolejce nie żąda blokady ani nie odczytuje danych. Spóźniona operacja nie może zapisać ani
narysować wyniku; jej przyznana blokada pozostaje zajęta do rozstrzygnięcia
rzeczywistej operacji. Nie ma porównania surowej wartości udającego atomowy
CAS. Widok zmienia się dopiero po potwierdzonym zapisie, przez pełne
natywne odświeżenie `Gd7`/`Gd9`/`Be`, z zachowaniem wyszukiwania, filtrów,
przewinięcia oraz odraczania przy otwartych natywnych oknach. Generacja
żywego widoku jest przechwytywana po `Zt`, które celowo kończy bilet odczytu.

Dotychczasowe grupy nie mają wiarygodnego właściciela, więc zatwierdzona
migracja je zeruje. Stary klucz jest tylko usuwany, bez odczytu wartości,
importowania, haszowania, kopii lub logowania. Obsługiwane są też ponowne
zapisy starej karty zauważone przez zdarzenie storage lub odzyskanie fokusu.
Karta ze starą wersją aplikacji może ponownie utworzyć stary wpis po
zamknięciu wszystkich zaktualizowanych kart; pełna aktualizacja wymaga
normalnego odświeżenia wszystkich używanych kart. To ograniczenie mieszanych
wersji, bez przenoszenia starych decyzji do bieżącego konta.

Test `account-duplicate-dismissals.test.mjs` wykonuje rzeczywisty blok
produkcyjny z AES-GCM, opóźnianiem kryptografii i kontrolowanymi granicami
właściciela. Obejmuje błędne koperty i ładunki, zmianę konta i trybu,
ponowne odblokowanie, pagehide, nieaktualny widok, kolejkę i limit czasu,
limit 200, adapter sesyjny, brak Web Locks oraz rzeczywisty kod kliknięcia.
Regresje przeglądarkowe `scalanie-duplikatow*.spec.mjs` sprawdzają natywny
sejf, rzeczywiste Web Locks między dokumentami i pełną niezmienność rekordów
oraz notatek. Wyniki wykonania podaje PR; samo istnienie testu nie oznacza
jego przejścia.

## Włączenie natywnej zmiany estradiolu (#1001)

Scalenie `audyt` `2fb15ce2b4d5bb1724f8420d1588efd88f58b5f9` zachowuje
opublikowany silnik, deskryptor, stronę i testy reguły menarche bez własnej
zmiany obliczeń. W samym Auth jedyną zmianą względem `b0298129` jest
aktualizacja leniwych adresów `lab_units_data.js?v=42` → `?v=44`
i `lab_unit_converter.js?v=10` → `?v=12`: natywny PR wniósł wersje
43 i 11, a oficjalne narzędzie wersji nadało nowe adresy ponad chronioną
historią publikacji. Po usunięciu wyłącznie liczbowych tokenów `?v=`
Auth pozostaje bajtowo identyczny; cały blok Bsc pozostaje identyczny bez
żadnego przekształcenia. Istniejące 6 par Bsc, 16 par zabezpieczeń oraz
haki Home/B1 zachowują dokładne odwracanie i ponowne odtwarzanie.

Piny artefaktu `0ec46a2b`, obliczone przez rzeczywiste odwrócenia, wynoszą:

- po odwróceniu Bsc: `615ee925876c5197f03187d3064d97e4168afd7b034230525a1fae0cfff40248`;
- po odwróceniu zabezpieczeń i Bsc: `12c87b88789bb0e0de6f5ce31fa30adfe82d6952de12ae683e54f7bb4f517a2c`;
- po odwróceniu Przypomnień i Bsc: `dd05327967e81a71b70fd4fc8a7913fa9598ed3de3b38756d4d34b7845c2f479`;
- po odwróceniu obu ostatnich zestawów i Bsc: `c2deeccd66218ec110fd56ddde619d96d45986ede4f27f47cdaa679540542744`.

Historyczne skróty w poprzednich sekcjach opisują wskazane tam wcześniejsze
artefakty. Ochrona historii precache wskazuje dokładny opublikowany worker
`2fb15ce2` ze skrótem
`df3cc614b1d687b33e46495cb5afe002c5366f5d6bb0374bddd9b0bf2dd6025c`.

## Ponowienie siatki po Wyczyść i własne zamknięcie nawigacji

W `vilda_centile_live_panel.js` siatka żądana w trakcie natywnej bariery
po Wyczyść pozostaje ukryta do istniejącego absolutnego terminu
`window.__vildaPersistClearUntil`. Dla przyczyny `cleared` panel ustawia
jeden termin ponownego sprawdzenia i po jego upływie wywołuje zwykły,
świeży odczyt niezmienionego adaptera Data. Nie zachowuje poprzedniego
rysunku ani danych do późniejszego odtworzenia. Nie odpytuje cyklicznie,
nie dodaje arbitralnej zwłoki i nie skraca bariery. Życie tego żądania
sprawdza dotychczasową generację panelu, konto i opcjonalny natywny bilet,
tryb przechowywania, widok, dokument, ramkę i termin bariery. Wyczyść,
ukrycie, zmiana właściciela lub nawigacja unieważniają stare żądanie.
Anonimowy formularz zachowuje dotychczasowe uprawnienie Data, również bez
sejfu. Test wykonuje rzeczywiste Data i Panel: żądanie po 2400 ms przy
natywnym terminie 2500 ms nie rysuje wcześniej, a po upływie bariery
wykonuje jeden świeży odczyt nowego formularza bez dodatkowego zdarzenia.

W Auth/Chrome odbiorca bez lokalnego formularza nadal używa pierwotnego
zaakceptowanego wczytania i natywnego powiadomienia o pacjencie. Dopiero
po tej publikacji opcjonalny aktor Chrome przygotowuje zaszyfrowany zamiar,
gdy pierwotna karta wciąż jest zamontowana. Po potwierdzeniu szyfrogramu
jednorazowa funkcja sprawdza tę samą kartę, korzeń, generację historii
i uprawnienie konta, wywołuje istniejące `Qn({quiet:true})` oraz natywne
zamknięcie i `BdPo`, po czym Chrome ponownie sprawdza oba uprawnienia
i przechodzi dalej w tym samym obrocie. Zwykłe Wstecz nadal anuluje
przygotowanie. Błąd lub odmowa zamknięcia odrzuca wyłącznie dokładny
szyfrogram tego aktora, zachowując nowszy zamiar. Domyślne wywołanie
z dwoma argumentami i jego kolejność pozostają natywne; starszy Auth
bez prywatnej funkcji zamknięcia daje komunikat o odświeżeniu.

Te zmiany nie modyfikują Data, ogólnego modułu zamiarów, Bsc, sejfu,
obliczeń, norm, dokumentacji klinicznej pacjenta ani identyfikatorów.
W testach trzech konkretnych wariantów przygotowanie fikcyjnego konta
korzysta z istniejącego oczekiwania na rzeczywistą gotowość konta przed
zaplanowanym przeładowaniem. Test gościa czeka na przycisk lub potwierdzony
stan sesji. Zachowano wszystkie końcowe asercje i limity testów.

Oficjalne narzędzie wersji nadało panelowi adres `?v=10`, zachowując
wcześniejsze adresy cache i archiwa. Końcowe źródła Auth i Chrome są
bajtowo identyczne z ocenionymi źródłami obu funkcjonalnych poprawek.
Aktualne ścisłe piny po rzeczywistych odwróceniach wynoszą:

- Bsc: `7c002007d18d95425c6b674182d82bcfa67ff003ea887e1538a4091c7352058f`;
- zabezpieczenia i Bsc: `12c87b88789bb0e0de6f5ce31fa30adfe82d6952de12ae683e54f7bb4f517a2c`;
- Przypomnienia i Bsc: `2cf61af7dc6ee9bf7fd83f717d6edbf72f46a427c33d9238b2860376b23ecf24`;
- oba ostatnie zestawy i Bsc: `c2deeccd66218ec110fd56ddde619d96d45986ede4f27f47cdaa679540542744`.

Zmiana pinu Bsc/Przypomnień wynika wyłącznie z jawnej, odwracalnej pary
Auth obsługującej własne zamknięcie; odwrócenie 16 par zabezpieczeń nadal
daje tę samą bazę natywną. Wszystkie sześć par Bsc oraz haki Home/B1
odwracają się i odtwarzają dokładnie.

## Zgodność nawigacji leczenia otyłości z #1003

Zmiana `audyt` `bec8e182` jest włączona z zachowaniem natywnych pól,
trybów `edytuj`, `ponownie`, `wlaczenie` oraz asercji SK1–5. Zamiar
otwarcia wpisu korzysta z istniejącego szyfrowanego transportu `gh-jump`.
Walidator przyjmuje rozłącznie dotychczasowy punkt GH albo dokładny cel
otyłości. Identyfikatory pozostają niezmienione; nie ma powrotu do zapisu
celu jawnym tekstem. Natywne wywołanie monitora z jednym argumentem
zachowuje swój wynik logiczny i obsługę pól.

Nawigację z karty wiąże dodatkowa, siedemnasta jawna para Auth i trzy
odwracalne rozszerzenia dziewiątego argumentu B1. Oryginalna karta,
lokalny właściciel, bilet konta oraz własne ciche zamknięcie są sprawdzane
przez istniejące uprawnienie odbioru. Zwykłe Wstecz, zmiana pacjenta,
wylogowanie, Wyczyść lub nowszy zamiar nadal unieważniają stare zadanie.
Nowa gałąź otyłości zachowuje ten sam odebrany zamiar do zakończenia
natywnego opóźnienia 450 ms i oczekiwania na formularz. Odbiorca wymaga
znacznika `uiIntentLandingVersion: 1` na tej samej funkcji monitora;
starsza funkcja ignorująca opcjonalne zabezpieczenia nie jest wywoływana.

Przycisk „Wyczyść pola” po ponownym dodaniu leczenia jest osobnym,
jawnym działaniem użytkownika. Przechwytuje właściciela podczas tworzenia
komunikatu i kończy życie przy zmianie konta, wizyty, formularza lub DOM.
Zwykłe wpisywanie danych nie unieważnia tego przycisku. Żadna z tych
zmian nie dodaje zapisu pacjenta ani nie zmienia wzorów lub norm.

Piny warstw pośrednich są liczone przez rzeczywiste odwracanie i ponowne
odtwarzanie. Historyczny `c2deeccd` opisuje wcześniejszą zatwierdzoną
warstwę z ośmioma argumentami B1, a nie surowy natywny Auth. Odwrócenie
trzech nowych rozszerzeń nadal daje dokładnie ten skrót; starsza warstwa
hostowania notatek pozostaje identyczna z `4a6eecc2`.

Natywne wczytanie publikuje pacjenta synchronicznie, lecz jego własne
`vilda:json-imported` trafia do kolejki 0 ms. Odbiornik otyłości wiąże
wyłącznie to jedno zdarzenie z zakończonym zaakceptowanym wczytaniem:
przechwytuje oryginalne API, metodę licznika i nieprzezroczyste uprawnienie
panelu, a po potwierdzonym wyniku sprawdza ich tożsamość, numer operacji,
konto, dokument oraz docelowego pacjenta. Uprawnienie zdarzenia jest
jednorazowe i kończy się także przy pierwszym wywołaniu po 450 ms.
Nie ma ogólnego wyjątku dla fazy oczekiwania: inny import, numer operacji,
powtórzenie lub zmiana właściciela nadal anuluje stary zamiar. Data,
Panel i sejf pozostają bez zmian; świadek istnieje tylko w pamięci tego
oryginalnego odbioru.


## Zgodność z natywną obsługą leków i dawek #1005–1006

Scalenie `audyt` `af6a465c28c19c732d13d7d57dd4598d664c9b4f` zachowuje
zmiany właściciela: wspólne rozpoznawanie leku, wyświetlanie przecinka w dawce
oraz podpowiedzi z dotychczasowej tabeli ChPL. Dane produktów i schematy dawek
pochodzą wprost z tej bazy; integracja nie zmienia ich wartości ani reguł.
Zachowano również wszystkie zabezpieczenia pierwotnego odbioru, monitora
i późniejszego przycisku „Wyczyść pola”. Dodatkowe funkcje podpowiedzi są
umieszczone po niezmienionym eksporcie monitora i jego znaczniku wersji.

`tests/fixtures/obesity-dose-auth-view-delta.json` opisuje dokładnie dwie
natywne pary źródła Auth: komentarz z delegatem `Ob_dawka` i jedną gałąź
wyświetlania dawki w `Cl`. Test odwraca je wyłącznie przy porównaniu z dawnymi,
niezmiennymi skrótami warstw `c2deeccd` i `6a9726ac`, a potem odtwarza źródło
bajt w bajt. Wykonywany Auth zachowuje nową obsługę dawki. Trzy bieżące piny
narzędzi wynikają z odwrócenia rzeczywistych warstw aktualnego pliku; nie
zastępują historycznych punktów kontrolnych i nie ignorują innych zmian.


## Jedna natywna publikacja wybranego pacjenta

Odbiornik skoku GH i otyłości korzysta z istniejącego, synchronicznego
`vilda:patient-loaded`, tak jak natywny wybór pacjenta. Nie powtarza już
zapisu identyfikatora w oknie i sesji: oba konteksty ustawia dotychczasowy
nasłuch w `custom-fixes.js`. Przed pracą asynchroniczną przechwytuje oryginalny
dokument, moduł `VildaInit` i metodę `isInitialized`. Wczytanie innego pacjenta
wymaga gotowego `custom-fixes:sidebar-menu`, a zmiana tych tożsamości lub utrata
gotowości przed zastosowaniem i publikacją kończy próbę bez zastępczego zapisu.

Rekord zwrócony przez sejf musi mieć niepusty tekstowy `patientId` dokładnie
równy pierwotnemu celowi zamiaru. Po publikacji odbiornik sprawdza oba konteksty
wybranego pacjenta. Nie zmienia nasłuchu, natywnego sejfu ani formatu zdarzenia
z uprawnieniem zaakceptowanego wczytania. Regresja wykonuje rzeczywisty nasłuch
wydawcy i rzeczywisty odbiornik, w tym utratę właściciela i obce importy.
Istniejący klucz bieżącego pacjenta pozostaje jawnym, nieprzezroczystym
identyfikatorem nawigacyjnym; ta zmiana go nie szyfruje.


## Zgodność siatek i trajektorii z #1008

Natywna baza `dac2691f8bae57185898176107a1f3d49d0640d2` dodaje do karty
pomiary z dziennika leczenia wraz z oznaczeniem ich pochodzenia. Funkcje
siatek i trajektorii oraz projekcja dziennika są odziedziczone dokładnie
z tej bazy, z zachowaniem lokalnych zabezpieczeń i istniejącego hostowania
widoków. Odbiornik publikacji pacjenta pozostaje identyczny z zatwierdzoną
poprawką i nie otrzymuje dodatkowego zapisu identyfikatora.

`tests/fixtures/obesity-chart-auth-view-delta.json` zawiera siedem dokładnych
par natywnego źródła: trzy funkcje i cztery fragmenty integracji. Ich zastosowanie
do poprzedniego natywnego Auth odtwarza bazę #1008 bajt w bajt; zastosowanie do
lokalnego Auth zachowuje wszystkie własne haki. Test odwraca siedem par przed
dwiema wcześniejszymi parami obsługi dawki wyłącznie w porównaniach historycznych
skrótów `c2deeccd` i `6a9726ac`. Aktualny kod wykonuje wszystkie nowe funkcje.

## Identyfikator anonimowej wizyty po odświeżeniu

W `vilda_data_import_export.js` pierwsze automatyczne odtworzenie sesji może
pozostawić formularz, którego pola przywrócił już stan współdzielony. W tej
gałęzi brakujący identyfikator wizyty przechodzi do `VisitContext` pod tym samym
kontem, kluczem i uprawnieniem panelu, z tego samego nośnika sesji. Zmiana
nośnika, istniejąca wizyta, edycja formularza, nowsze wczytanie lub zmiana
właściciela unieważniają próbę.

Porównanie oddzielnych kopii pomija techniczny czas zapisu, indeksy wierszy
i pamięć obliczeń. W historii spożycia uznaje za równoważne tylko dokładne kopie
bieżącego pomiaru lub pomiarów wzrastania. Odrębne pomiary i ich metadane
pozostają w porównaniu. Odtworzenie identyfikatora nie zapisuje sesji ani nie
wywołuje pełnego odtworzenia formularza. Testy wykonują produkcyjny kod
odtwarzania i sprawdzają ten sam identyfikator po odświeżeniu w przeglądarce.

## Kosz całych wizyt

Czytelne źródło znajduje się w `runtime/visit-trash-v1/vault-fragment.js`.
Polecenie `node tools/visit-trash-vault-delta.mjs` sprawdza kod sejfu bajt po
bajcie. Opcja `--rebuild PLIK_BAZY PLIK_WYNIKOWY` odtwarza go z obrazu sejfu
sprzed dodania kosza. Weryfikator porównuje skróty wejścia, czytelnego źródła
i całego wynikowego pliku. Polecenie `node tools/check_clinical_workspace_boundary.mjs`
sprawdza również historyczny fragment natywny i aktualny skrót bazy publicznej.

## Rewizje kartoteki pacjenta

Źródła modelu i odczytu zaszyfrowanych rewizji znajdują się w
`runtime/patient-profile-v1/`. `node tools/patient-profile-vault-delta.mjs`
sprawdza odwracalność zmian i zgodność opublikowanego `vilda_vault.js` z tymi
źródłami. Opcja `--build PLIK_BAZY PLIK_WYNIKOWY` odtwarza artefakt i manifest z
obrazu sejfu poprzedzającego tę zmianę. Skrót obrazu podaje
`runtime/patient-profile-v1/manifest.json`.

`tools/patient-profile-auth-hooks.mjs` odtwarza zmiany edytora kartoteki w
`vilda_auth_ui.js` jako część warstw sprawdzanych przez
`node tools/patient_b1_auth_hooks.mjs --check`.

Warstwa `runtime/profile-trash-v1/` zachowuje kartotekę opartą na starszych
danych, gdy jej źródłowa wizyta trafia do kosza. `node tools/profile-trash-vault-delta.mjs`
sprawdza odtwarzalność bieżącego sejfu z bazy wskazanej w manifeście warstwy.

## Uzupełnianie kontekstu leczenia po synchronizacji

Poprawkę z PR [#1065](https://github.com/vildaclinic/vilda-calc/pull/1065)
nakładają `tools/treatment-sync-hydration-vault-delta.mjs` i źródło z
`runtime/treatment-sync-hydration-v1/`. Bazą jest obraz po warstwie
`diagnosis-mutation-v1`. Trzy przypięte punkty włączają sprawdzenie tej
samej wersji notatki przed jej blokadą, uzupełnienie po ponownym odczycie
pod blokadą oraz czytelny fragment na końcu łańcucha.

Przy odwracaniu straż usuwania rozpoznania najpierw zdejmuje tę warstwę.
Manifest warstwy przypina bazę, fragment i pełny wynik. Zmiana publicznej
bazy ma też przypięcie w `runtime/clinical-workspace-v1/manifest.json`.
Zakres wersji z wizytami opisuje [dokumentacja leczenia](PATIENT_TREATMENT.md).

## Łatka P-STATUS-DZIENNIK — Karta: „Status” i kafelek BMI „Przeglądu” z masą z dziennika leczenia (`vilda_auth_ui.js` 585 → 586, `vilda_auth_ui.css` 93 → 94, `vilda_cykle_leczenia.js` 14 → 15, 2026-11-28, makieta zaakceptowana przez właściciela)

Opis reguły i przypadki: `docs/clinical/ALGORITHMS.md`, wpis P-STATUS-DZIENNIK. Czytelne części zmiany:
`vilda_cykle_leczenia.js` (`REGULA_BMI_Z_OSTATNIEGO_WZROSTU`, `trybBmiZOstatniegoWzrostu`, `pomiarBiezacy`),
`vilda_auth_ui.css` (klasy `.vilda-patient-stat-zr*`, `.vilda-zr-src*`, `.vilda-patient-stat--szac`, `.vilda-szac`,
`.vilda-patient-stat-zm*`, `.vilda-ko-cz--mocne`) oraz w `vilda_auth_ui.js`:

- **czytelny blok `Sp_*`** wstawiony przed komentarzem „P-OTYLOSC-DZIENNIK: dwie wersje wpisu (konflikt)…” (po
  `Ob_dzSiatkiSluchaj`), zakończony znacznikiem `/* KONIEC P-STATUS-DZIENNIK */`: `Sp_dataPL`, `Sp_dataKrotka`,
  `Sp_dzien`, `Sp_dataWizyty`, `Sp_wiekDokladny`, `Sp_model`, `Sp_kiedy`, `Sp_para`, `Sp_linia`, `Sp_liniaZr`,
  `Sp_dodajZm`, `Sp_szac`, `Sp_kafelki`, `Sp_miesiecy`, `Sp_nota`, `Sp_sekcja`, `Sp_przegladBmi`;
- **czytelne funkcje `Ko_kafel` i `Ko_kafelki`** (karta leczenia otyłości): `Ko_kafel` ma piąty argument `szac`
  (znak „≈” przed wartością), `Ko_kafelki` składa kafelek BMI z `p.spBmi`, gdy `Ob_b` go poda.

Zminifikowane miejsca zmienione kotwicami występującymi dokładnie raz (skrypt Python z licznikiem kotwicy, poza
repozytorium; odtwarza wynik z `origin/audyt` `9d8aa36`); bez ponownej minifikacji.

```
// vilda_auth_ui.js — showPatientCard, sekcja „Pomiar” zakładki „Status”
// 1. At.length>0&&(Nt.appendChild(e("p",{class:"vilda-patient-section-h",text:"Pomiar"})),
//      Gb3&&Nt.appendChild(e("p",{class:"vilda-patient-age-note",text:Gb3})),
//      Nt.appendChild(e("div",{class:"vilda-patient-stats-grid"},At)));
//    → /* P-STATUS-DZIENNIK … */typeof Sp_sekcja=="function"&&Sp_sekcja({host:Nt,kafelki:At,nota:Gb3,patientId:t,
//      rekord:s,migawka:c,user:m,notatki:GdNotatki,wiekMies:I,wiekDokladny:Gw0,masa:M,wzrost:D,plec:it,zrodlo:h,bmi:Tb,
//      odniesienieDoroslego:SDo,vault:o,xt:xt,et:et,St:St,En:En})||At.length>0&&( …ta sama instrukcja co dotąd… );
//    Sp_sekcja zwraca false bez kafelków wizyty, modułu dziennika albo silnika BMI — wtedy działa gałąź po „||”.
// vilda_auth_ui.js — Ml → Ob_b, dane „Przeglądu” (Kl_out.przeglad)
// 2. bmiBrak:v==null,ocena:Kl_out.redukcja,
//    → bmiBrak:v==null,/* P-STATUS-DZIENNIK … */spBmi:v==null&&typeof Sp_przegladBmi=="function"
//      ?Sp_przegladBmi(o,c,h,be):null,ocena:Kl_out.redukcja,
//    (o — punkty cyklu, c — ostatni punkt, h — BMI punktu odniesienia, be — formater zmiany)
```

**Granice.** Bez nowego pliku ładowanego przez strony i bez nowego stylu na elemencie (P-STYLE krok 5b: nowe węzły
mają klasy z arkusza). Kafelki wizyty powstają tym samym kodem co dotąd (`xt`); blok `Sp_*` dokłada do nich linie
i wymienia zawartość siatki. Zapis pacjenta, sejf, synchronizacja, „Wpisy leczenia”, ocena wg ChPL, siatki, analiza
trajektorii, podsumowanie i schowek — bez zmian. Wersje `?v=`, precache i `SW_VERSION` ustawił
`npm run podbij-wersje`.

## Łatka P-STATUS-OSTATNI-POMIAR — Karta: „Status” po wizycie bez pomiaru (2026-12-30)

Reguły i tabela przypadków: `docs/clinical/ALGORITHMS.md`, wpis P-STATUS-OSTATNI-POMIAR. Czytelne części zmiany:

- `vilda_cykle_leczenia.js`: `POLOWA_POMIARU_Z_WCZESNIEJSZEJ_WIZYTY`, `zrodloPomiaru`, `pomiarStatusu`. `pomiarBiezacy` bez zmian;
- `vilda_auth_ui.js`, blok `Sp_*`: nowe `Sp_dzienWizyty`, `Sp_zrodlo`, `Sp_opisZrodla`, `Sp_odKiedy`, `Sp_surowy`; `Sp_model`, `Sp_kafelki`, `Sp_nota` i `Sp_sekcja`
  przyjmują źródło (`o.zrodloPomiaru`) i brak płci (`o.bezPlci`). Bez źródła idą dotychczasową drogą;
- `vilda_auth_ui.js` `Ob_dzSiatki` i `vilda_centile_live_data.js` `reportedMeasurements`: wizyta bez masy i wzrostu nie wchodzi na oś;
- `vilda_home_patient_native.js` `statusGroups`: nagłówek z datą i wiekiem źródła (`native.measurementSource`). Dawny pomiar nigdy
  nie jest pomiarem tej wizyty (`sameVisitDate`).

Zminifikowane miejsca w `showPatientCard`, każde z kotwicą występującą raz, bez ponownej minifikacji:

```
// 1. przed var H=[];try{var V=await o.listPatientTimelineEvents(t)
//    → PsZ=Sp_zrodlo(HomeVisitRows||await o.getPatientVisits(t),c,{…}) tylko dla najnowszej wizyty bez masy albo wzrostu;
//      PsUstaw(PsBaza) podstawia D, M, I, Gw0, Gw1, $, tt, ht ze źródła, PsUstaw(PsBiez) przywraca bieżącą wizytę.
// 2. PsUstaw(PsBaza) przed var $=null i przed kafelkami „Pomiar”; PsUstaw(PsBiez) po obliczeniach i po sekcji „Pomiar”.
//    Blok talii liczy się na bieżącej wizycie, a przy PsZ jej kafelek dostaje datę tej wizyty (Sp_dzienWizyty, Sp_liniaZr). Tempo, siatki, nagłówek i schowek są poza tymi odcinkami.
// 3. Gb3: przy źródle Sp_opisZrodla(PsZ.baza)
// 4. Sp_sekcja({host:Nt,kafelki:At,… → Sp_sekcja({host:Nt,zrodloPomiaru:PsZ,bezPlci:!!PsZ&&!S,kafelki:At,…
//    a warunek Gabinetu ["F","K","M"].includes(m.sex) → (PsZ||["F","K","M"].includes(m.sex))
// 5. przycisk „Skopiuj podsumowanie”: przy źródle liczy się bieżąca wizyta, a nie kafelki dawnego pomiaru
// 6. VildaHomePatientNative.decorate({… measurementSource:{dateISO,dateKind,ageLabel,currentMeasured} …})
```

`PsUstaw` bez źródła nic nie robi, więc pacjent z pełną ostatnią wizytą idzie dotychczasową drogą. Sejf, zapis i synchronizacja bez
zmian. Bez nowego pliku i stylu.

## Łańcuch dowodowy `vilda_auth_ui.js` i jego warstwa bieżąca (2026-11-28)

`tools/clinical-audit-auth-delta.mjs` odtwarza kolejne przejrzane obrazy `vilda_auth_ui.js` z okresu
integracji nowej strony głównej. Każdy obraz ma przypięty skrót SHA-256, a każda warstwa to lista
dokładnych zamian bajtów:

| Warstwa | Plik | Od → do |
|---|---|---|
| audyt kliniczny | `tests/fixtures/clinical-audit-auth-delta.json` | `BASE` → `INTEGRATED` |
| fokus duplikatów | stała w narzędziu | `INTEGRATED` → `FOCUS_CHECK` |
| Zemel 2015 | `tests/fixtures/zemel-auth-delta.json` | `FOCUS_CHECK` → `ZEMEL` |
| synchronizacja z `audyt` | `tests/fixtures/sync-home-auth-delta.json` | `ZEMEL` → `SYNC_HOME` |
| **bieżąca** | `tests/fixtures/current-auth-delta.json` | `SYNC_HOME` → plik w repozytorium |

Narzędzia haków (`tools/home-gabinet-auth-hooks.mjs`, `tools/account-duplicate-dismissals-auth-hooks.mjs`,
`tools/private-ui-intent-auth-hooks.mjs`) i testy `ui-intent-auth-integration.test.mjs`,
`karta-pacjenta-porzadki.test.mjs` cofają te warstwy, żeby sprawdzić wcześniejsze punkty kontrolne.
Wymagają więc, by plik w repozytorium był dokładnie ostatnim obrazem łańcucha.

Warstwy do `SYNC_HOME` są zamrożone. Warstwa bieżąca jest **generowana** i podąża za plikiem. Po każdej
zmianie `vilda_auth_ui.js` — także gdy `npm run podbij-wersje` przepisze w nim numer `?v=` wstrzykiwanego
pliku — uruchom:

```bash
node tools/clinical-audit-auth-delta.mjs --write   # odtwarza tests/fixtures/current-auth-delta.json
node tools/clinical-audit-auth-delta.mjs           # sprawdza cały łańcuch
```

Polecenie bierze obraz `SYNC_HOME` z dowolnej spójnej pary „plik + warstwa” (drzewo robocze, `HEAD`,
`MERGE_HEAD`, `ORIG_HEAD`, `origin/audyt`), porównuje go z plikiem przez `git diff --no-index` i zawęża
każdy zmieniony zakres do różniących się bajtów, bez dzielenia znaku UTF-8. Wynik musi odtworzyć plik
w obie strony, inaczej nic nie zapisuje. Pliku warstwy nie edytuj ręcznie; przy konflikcie scalania weź
dowolną stronę i uruchom polecenie ponownie. Bez odtworzenia warstwy oba testy kończą się komunikatem
z tym poleceniem. Pilnuje tego także `tests/unit/auth-current-delta.test.mjs`.

Pierwsza warstwa bieżąca (gałąź wydania nowej strony głównej) ma dwie zmiany: numery `?v=` plików
`lab_units_data.js`, `lab_unit_converter.js` i `vilda_icd10_picker.js` po przeliczeniu wersji względem `audyt`.

## Gabinet — powtórne włączenie trybu wyników i otwarta historia wzrastania

Punktem wyjścia dla tej zmiany jest publiczny `growth-basic-module.js` z rewizji `da087ff0`. Bezpośredni pomiar w Chromium na zapisanej wizycie wykazał, że ponowne zdarzenie `change` kontrolki `resultsModeToggle` wywołuje z `app.js` funkcję `reconcileGrowthHistoryModules('basic')`. W artefakcie jest to ścieżka `Q → J → Me`. Wymieniała sześć natywnych wierszy z identycznymi wartościami, przez co obserwator Gabinetu zamykał otwarty edytor.

Czytelny warunek `basicHistoryAlreadyDisplayed` w tym samym pliku porównuje kolejno wiek w latach i miesiącach, wzrost, masę i przekazany wiek kostny. Niejednoznaczne pomiary z tego samego miesiąca oraz dane z własnym identyfikatorem lub datą przechodzą pełną synchronizację. `Q` przekazuje do `J` zgodę na zachowanie zgodnych wierszy przy uzgadnianiu trybu wyników. Jawne wywołanie `syncBasicGrowthRowsToAdvanced()` zachowuje pełną przebudowę, a obie ścieżki przeliczają kartę zaawansowaną.

Przypadki Gabinetu w `tests/e2e/historia-pomiarow-zwijanie.spec.mjs` odtwarzają powtórne zdarzenie na niezmienionej wizycie oraz zmianę wzrostu z 101,5 do 102,5 cm w historii źródłowej. Sprawdzają trwałość węzłów przy identycznych danych, zamknięcie edytora po rzeczywistej zmianie i niezmieniony zapis wizyty w sejfie.

Na rewizji `90e0682e` monitor GH mógł zapisać punkty, gdy Gabinet czekał jeszcze na włączenie wyników lekarskich. W śladzie z wolniejszego Chromium polecenie `doctorResults()` włączało natywny przełącznik, po czym `reconcileGrowthHistoryModules("basic")` zastępowało 19 wierszy historii zaawansowanej siedmioma ręcznymi pomiarami. Wszystkie 12 punktów pozostawało w module monitora i w tabeli spożycia.

Łatka `basicHistoryWithTherapyRows` uzupełnia tabelę podstawową przed takim uzgodnieniem. Dołącza wyłącznie widoczne w historii zaawansowanej wiersze potwierdzone identyfikatorem, wiekiem, wzrostem i masą w bieżącym module monitora. Ręczny pomiar o tych samych wartościach zachowuje własny wiersz. Odrębne historie z zapisanej wizyty nadal chroni dotychczasowa kontrola źródła. Test `gh-odtworzenie-bez-przebudowy.spec.mjs` sprawdza zapis monitora przed zmianą trybu, zawartość wizyty w sejfie oraz odtworzenie tej wizyty przez Gabinet.

W śladzie wizyty z rewizji `22f606ba` karta podstawowa pokazywała punkty GH
z wieku 8 lat i 8 lat 6 miesięcy przed ręcznym pomiarem z wieku 9 lat. Karta
zaawansowana dołączyła oba punkty za pomiarem ręcznym. Ponowne uzgodnienie
trybu wyników wymieniło te trzy wiersze i zamknęło otwarte okno. W tej
sytuacji `basicHistoryAlreadyDisplayed` porównuje chronologiczną kartę
podstawową w dwóch grupach, zachowując kolejność pomiarów ręcznych i kolejność
punktów GH. Wymaga rozpoznanych, odrębnych identyfikatorów GH oraz zgodności
wieku i wartości każdego pomiaru. Zachowane wiersze przechowują też swoje
adnotacje. Przykłady zgodności, zmiany kolejności wewnątrz grupy, powtórzenia
tego samego pomiaru w obu źródłach i zmiany metadanych sprawdza
`tests/unit/growth-history-restore-intent.test.mjs`.

## Gabinet, dziennik masy i otwarcie cyklu w DocPro

W plikach `vilda_home_comparison_clinical.js` i `vilda_home_visit_comparison.js` źródłem opisów masy od pacjenta jest `VildaDziennikOtylosci` w `vilda_cykle_leczenia.js`, zgodnie z makietą z 20 listopada 2026 i przypadkiem ST-3. W `gh_therapy_monitor.js` przywrócono opisaną w SK-3 decyzję lekarza przy otwieraniu nowego cyklu z karty pacjenta w samodzielnym DocPro. DocPro osadzony w powłoce korzysta z wybranej wizyty Gabinetu przez tę samą bramkę formularza co zapis. Punktem wyjścia dla obu zmian jest kod publiczny PR 2 w rewizji `6c074aa6`.

W tym samym pliku `vilda_cykle_leczenia.js` funkcja `okno` ustawia początkowy
fokus formularza „Kontynuacja” na polu daty. Jeżeli w chwili wykonania tego
zadania lekarz wybrał już pole w otwartym oknie, fokus pozostaje na tym polu.
Obie kolejności sprawdzał test na telefonie, usunięty 2026-12-30.

### Powiązania pomiarów GH i spożycia w Gabinecie (2026-11-29)

Funkcja `retainManualMeasurementPairs` w wykonywanym bezpośrednio `vilda_advanced_growth.js`
korzysta z natywnego identyfikatora synchronizacji `ee` oraz porównania pomiaru `Ggh2`.
Czytelne źródła edytorów to `vilda_home_growth.js` i `vilda_home_tools_intake.js`.
Przebieg częściowego importu sprawdzają `gh-tozsamosc-parowanie.test.mjs` i `gh-tozsamosc-spozycie.spec.mjs`.

### Odświeżenie celu po zmianie historii masy

Bezpośrednimi źródłami są `vilda_home_tools_intake.js` (zatwierdzenie pomiarów
i ponowne przeliczenie w bieżącej wizycie) i `vilda_home_diet.js` (odczyt
dostępnego celu). Sprawdzenia w `home-workspace-diet.spec.mjs` oraz
`home-workspace-intake.spec.mjs` korzystają z tych samych plików co Start.
Po nadaniu wersji zasobów należy odtworzyć pakiet wizyt poleceniem
`node tools/build-visit-ui-precache.mjs --write`.

### Historia wzrostu po wyborze „Nowy pomiar”

W `custom-fixes.js` funkcja `newVisit` wywołuje `vildaRehydrateBasicGrowthFromState`
po skopiowaniu pomiarów poprzedniej wizyty do modelu podstawowej historii wzrastania.
Funkcja z `growth-basic-module.js` odtwarza wiersze tego edytora. Kolejne powiadomienie
o zmianie wieku odczytuje z nich archiwalny wzrost i masę także w nowej wizycie
z pustymi polami bieżącego pomiaru. `tests/e2e/name-fix.spec.mjs` sprawdza to podczas
potwierdzania czyszczenia formularza po korekcie nazwiska.

### Historia spożycia ze starszego pliku pacjenta

Punktem wyjścia jest `6c074aa6`. W `custom-fixes.js` wywołanie po `publishNewVisitFields()` uwzględnia już odtworzoną historię podczas ustalania stanu nowej wizyty pacjenta zaimportowanego z pliku bez osobnej historii spożycia. W `app.js` nasłuch w `wireAutosyncIntakeWithUserData()` odróżnia edycję wzrostu lub masy w tej wizycie od zmiany osoby, wieku albo płci. Korzysta z istniejącej kontroli sesji, identyfikatora pacjenta i numeru zastosowanego odczytu. W `tests/e2e/legacy-import-intake.spec.mjs` pełny import, ponowne otwarcie, korekta osobnego wiersza i zapis obejmują zarówno 390, jak i 1440 px.

### Wylogowanie z otwartego narzędzia w powłoce

W `vilda_auth_ui.js` punktem odniesienia jest `vildaEndTabSession` z `6c074aa6`. Po wylogowaniu z ramki i usunięciu wspólnej sesji karta przeglądarki zamyka także otwarty sejf powłoki, podczas gdy `VildaFrameSync.resync()` wczytuje ekran logowania. Przypadki w `bezczynnosc-karta-drogi.spec.mjs` i `bezczynnosc-karta.test.mjs` sprawdzają wylogowanie, blokadę po bezczynności i stan otwartych dokumentów.

### Wskaźnik zapisu po powrocie z DocPro

Podstawą porównania w `vilda_save_status_indicator.js` jest sposób zapisu aktualnego pomiaru przez `vilda_data_import_export.js`. Formularz może pokazać aktualny punkt także w tabeli historii. Przy porównaniu ze stanem zapisanym `normalizeStatusInputs` rozpoznaje identyczny wiek, wzrost i masę. Wiersz z odrębną datą, identyfikatorem lub notatką zachowuje własne znaczenie. Przykłady obejmują drugi zapis osobnej wizyty w DocPro oraz zmianę wzrostu lub masy o 0,01.

W `normalizeStatusMeasurementUi` pozycję ręcznego pomiaru w historii zaawansowanej potwierdzają
kolejność wyświetlonych wierszy oraz odczytane z tego wiersza wiek, wzrost i masa.
Punkty leczenia GH widoczne wcześniej w tej samej tabeli przesuwają numer jego wiersza.
Dzięki temu starsza wizyta może zakończyć odtwarzanie i pokazać „Zapisano”.
Przypadki w `save-status-main-ui-defaults.test.mjs` odróżniają to przesunięcie od błędnego indeksu oraz zmian wieku, wzrostu, masy i kolejności. Błędny indeks lub edycja danych nadal zmienia status.

### Otwieranie wyniku przypisanego do planu opieki

Punktem wejścia w `vilda_auth_ui.js` jest `showPatientCard` z parametrem `focusNoteId`. Odczyt sprawdza zgodność pacjenta, planu i dokumentu w sejfie. Kiedy ponowny odczyt tych samych danych zbiega się z otwieraniem wyniku, `vilda_care_plans.js` zachowuje identyfikator żądanego dokumentu do czasu jego wczytania. Zamontowana sekcja planów odświeża własny magazyn bez ponownego otwierania wizyty. Trwałość treści, powrót do właściwego kroku i brak zmiany zapisów sprawdza `care-plans-offline.spec.mjs` po wyłączeniu serwera.

### PAL i pola przenoszone między dokumentami

W publicznym `vilda_shell.js` funkcja `Sn_homePatient` prowadzi powrót
do Karty po zapisie z DocPro. Na podstawie potwierdzenia własnego zapisu
powłoka zachowuje wybór następnego ekranu wykonany w trakcie tego powrotu.
Funkcja `P` przechodzi do wskazanego ekranu po odtworzeniu wizyty i ponownym
sprawdzeniu konta. Odrzucony odczyt, zmiana konta lub wybór innej kartoteki
unieważnia odroczone przejście. Kotwicami zmiany względem `90e0682e` są
`Sn_homePatient`, jego zakończenie `finish` oraz początek funkcji `P`.
Przypadek w `tests/e2e/menu-navigation-layout.spec.mjs` zachowuje rzeczywistą
odpowiedź sejfu z masą 47,2 kg do chwili pojedynczego kliknięcia w DocPro.

Osobną drogą lekarz otwiera Kartę z DocPro, a następnie wybiera „Wróć do:
DocPro”. W `vilda_home_gabinet.js` funkcja `closePatientCard` pyta powłokę,
czy trwa odtwarzanie Karty. W takim wypadku `Sn_deferPatientCardReturn`
w `vilda_shell.js` zachowuje całą czynność powrotu. Przedwczesne zamknięcie
Karty unieważniało odczyt jej pomiarów. Ten sam przypadek przeglądarkowy
osobno wstrzymuje odczyt dla obu dróg i sprawdza zgodność pacjenta, wizyty
oraz migawki po każdym z dwóch przejść. Po odmowie dokończenia odczytu
powłoka pozostaje na Karcie. Nie przekazuje częściowego formularza do
modułu. Osobne próby obejmują zastąpienie wyboru, zmianę pacjenta i konta.

Przy „Wstecz” w przeglądarce `Sn_historyEvent` otrzymuje zdarzenie już
po zmianie adresu. Do końca odczytu zachowuje widoczną Kartę, a następnie
wyświetla zapisany cel o tym samym adresie i identyfikatorze historii.
„Dalej” może zastąpić ten zamiar. `Sn_keepChartAddress` po niepowodzeniu
lub przejęciu odczytu przez inną kartotekę przywraca adres widocznej Karty.

W `vilda_data_import_export.js` punktem wejścia jest końcowe zdarzenie nowej wizyty, gdy formularz ma już wiek pacjenta. Funkcja `restoreNewVisitPlanPal` korzysta z istniejącego kontrolera planu. Jawny wybór lekarza i zachowanie historycznych parametrów życiowych sprawdza `patient-chip-load-origin.spec.mjs`. Odpowiednie zasady i ograniczenie wcześniejszego odtwarzania opcji przy zmianie wieku opisano w `docs/clinical/ALGORITHMS.md`.

Przy nowej wizycie dorosłego formularz może pominąć tabele wzrostu, a kalkulator spożycia później odtworzyć ich treść. `inheritedIntakeForVisit` w `vilda_home_encounter.js` sprawdza bieżącego pacjenta oraz identyfikator nowej wizyty przed zwrotem liczb z jej wizyty źródłowej. Wskaźnik uznaje za automatycznie odtworzony tylko kompletny zestaw takich pomiarów, gdy źródło nie miało osobnej historii spożycia. Daty, własne opisy, inna wartość i korekta ręczna podlegają porównaniu. Przypadki graniczne zawierają `save-status-navigation.test.mjs`, `home-gabinet-adult-vitals.spec.mjs` oraz `legacy-import-intake.spec.mjs`.

### Klirens — otwarta lista wyników wyszukiwania

Czytelne źródło jest zarazem publikowanym plikiem `inline_kalkulator_klirens_02.js`.
Kotwicą jest `function c(e = "")` bezpośrednio po `activeWorkflowFormula()`.
Po zmianie wieku funkcja `S()` filtruje dostępne formuły i wywołuje `c("")`,
żeby odświeżyć opcje `#formulaPicker`. Przy `data-clcr-workflow-ui="1"` listą
podpowiedzi `#formulaLive` sterują `renderSearchResults` i `closeSearch`
w `clcr_ui_workflow.js`. W dotychczasowym formularzu podpowiedzi rysuje `c`.
W `tests/e2e/klirens-ktv.spec.mjs` zdarzenie pola wieku przypada między
wpisaniem „hemodializ” a wyborem Kt/V z otwartej listy.


### Szacowane spożycie energii — odtworzenie bieżącego pomiaru po F5

Źródło wykonawcze `vilda_data_import_export.js` odczytuje parametry bieżącej
obserwacji z zapisanego `user`, a wyliczoną listę z `intake.history` tej
samej sesji. Funkcje `sessionIntakeRestoreOptions` i
`restoredSessionIntakeHistory` wyodrębniają z listy jedną kopię odpowiadającą
bieżącemu wierszowi. Tabela zachowuje liczność pozostałych obserwacji.
Odczyt nie modyfikuje źródłowych punktów GH ani zaawansowanej historii
wzrastania. `VildaDobAge.ageFromDobISO` może obliczyć wiek na bieżącą datę
podczas rozruchu formularza. W tej operacji identyfikację kopii opieramy
na wieku zapisanym przy pomiarze. Regułę pokrywają
`tests/unit/main-session-intake-history.test.mjs` i próba zapisanej
trajektorii w `tests/e2e/home-workspace-growth.spec.mjs`.


### Odtworzenie ręcznego pomiaru poprawionego w Karcie pacjenta

Wspólne funkcje metadanych są w publikowanym `vilda_data_import_export.js`
przy `sanitizeAdvancedMeasurementEntries`. Rekordy z UID lub datą zachowują
te pola w tabeli zaawansowanej. Maska obecności opcjonalnych pól pozostaje
przy wierszu interfejsu i w szkicu tej tabeli. Kalkulator może odczytać
domyślne wartości techniczne i pozycję wiersza bez dodawania ich do danych
starszego pomiaru podczas serializacji. `collectAdvancedMeasurements` oraz
bezpośrednią aktualizację jego modelu zawiera `app.js`. Wspólny szkic
wierszy pobiera `vilda_persist_runtime.js`, a przebudowę tabeli sterowaną
historią podstawową wykonuje `growth-basic-module.js`.
Sprawdzenie zapisu w obu fikcyjnych kartotekach wykonuje
`tests/e2e/karta-dwie-korekty-historii.spec.mjs`.


### DocPro — pola robocze kart i układ strony po zmianie pacjenta (P-DOCPRO-PACJENT)

Zmiana jest wprowadzona bezpośrednio w dwóch publikowanych artefaktach,
kotwicami występującymi dokładnie raz, bez ponownej minifikacji.

W `vilda_data_import_export.js` lista `na` (jedyne użycie: `Pt(a,na)` w resecie
tożsamości `sa`) dostała identyfikatory pól roboczych kart modułów. Obok `Pt`
biegnie nowa funkcja `Tn_czysc` dla grup pól bez identyfikatora (`radio`,
`byName` kopii roboczej). `Bt()` — wspólny krok `clearAllData` i `sa` — kończy
się wywołaniem `Tk_karty()`, które woła `window.vildaDocproKartyApi.resetFields()`,
gdy strona je wystawia.

W `docpro_state_persist.js` funkcja `Tf` (filtr stanu przy starcie strony)
zwraca brak stanu i usuwa zapis, gdy znacznik pacjenta jest inny albo go nie
ma. `Tg` strzeże przebiegów odtwarzania w `F` (dwie pętle zegarów, końcowe
oczekiwanie na kartę SGA) i obserwatora `Y`. Przed `S` dodane są: `Tw`
(wartość domyślna jednego pola przez istniejące `W`), `Tr` (reset pól kart),
`Tv` (test otwarcia karty), `Tz` (reset układu), `Tu` z listą `Tq`
(przełączniki z chwili startu strony i ich odroczone ponowienie), `Ty` (dane
w formularzu głównym) oraz zamrożone `window.vildaDocproKartyApi`. W `S`
doszły: stan wyjściowy `Tb`, pacjent dokumentu `Tc`, nasłuch
`vilda:patient-loaded` na dokumencie i `vilda:user-state-cleared` na oknie,
ponowienie odroczonych przełączników w nasłuchu `click` oraz rozszerzona
obsługa zdarzenia `storage`.

Plik nie zyskał zapisów stylu elementów (strażnik `css-style-elementow`):
sekcję gotowych zaleceń antybiotyku reset usuwa z dokumentu, a moduł tworzy
ją na nowo w `setupRecommendationUI`; karty zamyka kliknięcie ich własnych
przycisków.

Testy: `tests/unit/docpro-karty-reset-tozsamosci.test.mjs` (prawdziwe
`applyLoadedData` i `clearAllData`), `tests/unit/docpro-karty-zmiana-pacjenta.test.mjs`
(cały kontroler ze sterowanymi zegarami), `tests/e2e/gh-kalkulator-zmiana-pacjenta.spec.mjs`,
`tests/e2e/docpro-karty-zmiana-pacjenta.spec.mjs`.
Reguły, przypadki i granice: `docs/clinical/ALGORITHMS.md`, P-DOCPRO-PACJENT.


### Klirens — wczytanie rekordu z wynikiem klirensu (P-KLIRENS-WCZYTANIE)

Zmiana jest wprowadzona bezpośrednio w publikowanym `vilda_data_import_export.js`,
w `applyLoadedDataImmediately`, trzema kotwicami występującymi dokładnie raz,
bez ponownej minifikacji. Decyzja właściciela z 2026-12-01.

- Dotychczasowe wyrażenie znacznika podglądu (`#clcrForm`, sekcja `clcr`
  w rekordzie, `clcrPreviewOnly!==false`, bez `restoreInProgress` i bez
  odtwarzania sesji `ve`) przypisuje się teraz do nowej stałej `Bkp`.
  Dotychczasowa stała `m` ma wartość `false`. Wszystkie jej warunki (`!m`,
  `m||…`, `!m?…:null`) wykonują się jak na każdej stronie, a kod sekcji poza
  klirensem nie zmienia się ani o znak.
- Reset sekcji klirensu przy zmianie pacjenta (`clcr-identity-reset`) czyści
  sesję Klirensu i odświeża jego pola także wtedy, gdy `Bkp` jest prawdziwe
  (`!Bkp&&e.clcr&&…||(clearClcrSession…)`), tak samo jak dla rekordu bez
  sekcji `clcr`.
- Zapis sekcji `clcr` rekordu do sesji Klirensu i do pól
  (`write-clcr-session`, `clcr-apply-import-runtime`) jest pominięty, gdy
  `Bkp` jest prawdziwe (`if(!Bkp&&e.clcr&&…)`). Ostatni wynik pokazuje
  dotychczasowe `render-prev-clcr-summary`, a „Odtwórz” odtwarza go z
  `lastLoadedData`.

Testy: `tests/e2e/klirens-podglad-pacjent.spec.mjs` (strony samodzielne,
„Baza pacjentów”, DocPro, F5, zapis i „Odtwórz”),
`tests/unit/creator-patient-isolation.test.mjs` (adnotacje kreatora),
`tests/unit/native-save-owned-carry.test.mjs` (przyjęte wczytanie i sesja główna),
`tests/unit/main-session-clinical-fields-restore.test.mjs` (świeże wczytanie).
Reguły, przypadki i granice: `docs/clinical/ALGORITHMS.md`, P-KLIRENS-WCZYTANIE.


### Klirens — F5 po wczytaniu z nowym pomiarem (P-KLIRENS-F5)

Zmiana jest wprowadzona bezpośrednio w publikowanym `vilda_data_import_export.js`,
dwiema kotwicami występującymi dokładnie raz, bez ponownej minifikacji.

- Przed `Bk0` dodana jest funkcja `Bkf5_pusty(adapter, id)`: dla `weight` i `height`
  wpisuje `""` do korzenia stanu wspólnego (`updateShared`, `force`) i do kopii
  `byId`, gdy ma ten klucz — te same klucze i postać co `publishNewVisitFields`
  w `custom-fixes.js`. Dla innych identyfikatorów nic nie robi.
- W `applyLoadedDataImmediately`, w czyszczeniu pól nowego pomiaru
  (`Bk0(T,e)&&R(T,"")`), po wyczyszczeniu pola wołane jest
  `Bkf5_pusty(I,T)` (`I` — dotychczasowy dostęp do adaptera trwałości).

Testy: `tests/e2e/klirens-f5-nowy-pomiar.spec.mjs`,
`tests/e2e/klirens-podglad-pacjent.spec.mjs`.
Reguły, przypadki i granice: `docs/clinical/ALGORITHMS.md`, P-KLIRENS-F5.

### Kalkulator GH — dawka domyślna niezależna od kolejności wpisania masy (P-GH-DAWKA-DOMYSLNA)

Zmiana jest wprowadzona bezpośrednio w publikowanych `gh_igf_therapy.js` i `gh_therapy_monitor.js`, kotwicami
występującymi dokładnie raz, bez ponownej minifikacji. Dwie części (2026-12-01).

Część 1 (`gh_igf_therapy.js` 36). Nowa zmienna `Gdkb` stoi obok `Gdq` (komentarz `P-GH-DAWKA-DOMYSLNA` przy
deklaracji). `Gdd()` w trybie „kg” zwraca `Gdkb` zamiast wartości pola `#therDailyDose`, więc `T()` w tym trybie liczy
z dawki programu. `Gdinkg` i `Gdintw` (Increlex, pole na podanie) ustawiają `Gdkb`, gdy masa nie jest znana; `Gdpe`
zeruje ją razem z `Gdq`. W `captureState` (`ft`) pole `dailyDoseAbs` jest wypełnione tylko w trybie „podawana”,
a `dailyDose` w trybie „kg” niesie tylko `Gdkb`. `restoreState` (`kt`) ustawia tryb według `dailyDoseAbs` jak dotąd,
a bez niego ustawia `Gdkb` z `dailyDose`. `Gdinabs` przy pustej dawce podawanej ustawia tryb „kg” i zeruje `Gdkb`.

Część 2 (`gh_igf_therapy.js` i `gh_therapy_monitor.js`, wersje w rejestrze). Zmienne `Gdkn` i `Gdkp` (program i lek,
dla których `pe()` policzyło propozycję) i funkcja `Gdks()`, wołana na początku `T()`: poza fokusem pól na kg (`ue`,
`Gdtw`), w trybie „kg” bez `Gdkb`, gdy program pola (rhGH, nie IGF-1) różni się od `Gdkn`, woła `pe()`. W `F()`
monitora zmienna `Gprp` (program pola przed ustawieniem programu kursu); po `ghPreparatyKarty` zmieniony program woła
`window.ghRecalcTherapy()`. Na końcu montażu karty (`Ce`, po `pe()`, `T()` i `VildaGhVisitCalculationUI.bind`) drugie
`window.refreshGHTherapyMonitor()` w `try`, bo pierwsze (przy przeniesieniu karty monitora do zakładki) idzie, zanim
pole „Program” ma opcje. W `captureState` pole `dailyDose` bez modułu `VildaGhDawka` jest wartością pola jak przed
częścią 1. W `Gdinabs` puste pole dawki podawanej wpisuje do pola na kg jego placeholder (dawkę programu z `pe()`)
zamiast pustego tekstu — gdy program i lek pola są równe `Gdkn` i `Gdkp`.

Pliki nie zyskały zapisów stylu; baza wyjątków ESLint bez zmian. Testy: `tests/unit/gh-dawka-domyslna.test.mjs`
(prawdziwe pliki karty i modułu dawki na atrapie dokumentu), `tests/e2e/gh-dawka-domyslna.spec.mjs` i test K3
w `tests/e2e/gh-kalkulator-zmiana-pacjenta.spec.mjs` (program kursu ustawiany przez monitor). Reguły, przypadki
i granice: `docs/clinical/ALGORITHMS.md`, P-GH-DAWKA-DOMYSLNA.

### Wzrastanie podstawowe i „Zakończ wizytę” — wiek kostny w ocenie tempa (P-TEMPO-WIEK-KOSTNY)

- `growth-basic-module.js` (zminifikowany; kotwica występująca dokładnie raz, bez
  ponownej minifikacji): po dotychczasowym wiązaniu przeliczenia `z`
  (`calculateBasicGrowth`) z polami `age`, `ageMonths`, `height`, `weight`, `sex`
  dodane jest wiązanie `z` ze zdarzeniami `input` i `change` pola `advBoneAge`.
- `vilda_home_encounter.js` (czytelny): w `submitVisit` gałąź po odczycie zapisanej
  wersji wizyty, która przy zmianie formularza kończyła się `return false` bez
  komunikatu, przy zakończeniu wizyty pokazuje ten sam komunikat co analogiczna
  gałąź po zapisie („Wizyta pozostaje otwarta. Sprawdź aktualne zmiany przed
  zakończeniem.”).

Testy: `tests/e2e/gabinet-wiek-kostny-tempo.spec.mjs`.
Reguły, przypadki i granice: `docs/clinical/ALGORITHMS.md`, P-TEMPO-WIEK-KOSTNY.

### Monitor GH — edycja punktu nie zapisuje leku ani dawki do karty terapii (P-GH-EDYCJA-KARTA)

Zmiana jest wprowadzona bezpośrednio w publikowanym `gh_therapy_monitor.js`, jedną kotwicą występującą dokładnie raz,
bez ponownej minifikacji (2026-12-01). W `O()` (otwarcie edycji punktu) po zapisie programu punktu do `#therProg`
i jego zablokowaniu usunięty jest blok, który wpisywał do karty `#therDrug`, `#therDailyDose` i `#therDailyDoseAbs`
(`Gma(punkt)`) z kotwicą `data-vilda-dawka="podawana"`; w jego miejscu komentarz `P-GH-EDYCJA-KARTA`. `Gma` zostaje
(pole dawki formularza edycji).

Testy porównujące z zamrożonym monitorem sprzed API punktów (`tests/fixtures/gh-monitor-przed-api.js.txt`, plik i jego
SHA bez zmian) stosują tę samą jedną zmianę do wyroczni w samym teście (`ZMIANY_WYROCZNI` w
`tests/unit/gh-punkty-monitor-tryby.test.mjs`, ta sama zamiana w `tests/e2e/gh-punkty-monitor-api.spec.mjs`). Nowe testy:
`tests/unit/gh-edycja-karta.test.mjs` (atrapa monitora) i `tests/e2e/gh-edycja-karta.spec.mjs` (DocPro w powłoce).
Reguły, przypadki i granice: `docs/clinical/ALGORITHMS.md`, P-GH-EDYCJA-KARTA.

## Jednostki lab. — uruchomienie konta przed pierwszym wejściem z Szybkiej ścieżki

Po kliknięciu „Dodaj wyniki badań” sygnał powłoki mógł dotrzeć do ramki
z już wczytanym sejfem, zanim pojawił się znacznik skryptu konta.
Synchronizacja odblokowywała sejf. Drugie przywrócenie przez moduł konta
zwracało `false` i pojawiał się wybór konta.

Zmiany w publikowanych plikach względem `f1f94a64` można odtworzyć bez minifikacji.

- W `vilda_session_bridge.js` końcową gałąź `f||(f=V.reduce(…)` w `w()`
  zastępuje `f||loadAuthDependencies()`. Czytelny blok przed `function I()` zachowuje
  kolejność listy `V` i pamięć zakończonego pobrania `f`. Nowe
  `VildaSession.getPendingAuthLoad()` zwraca obietnicę tylko w trakcie pobierania.
  Sam odczyt niczego nie ładuje. Przy sukcesie znacznik znika przed ogłoszeniem
  `vilda:auth-loaded`, przy błędzie znika razem z `f`.
- W obsłudze błędu `A(e)` usuwamy wyłącznie nowy znacznik skryptu utworzony
  przez mostek dla elementu listy `V`. Kolejne jawne `ensureAuthLoaded()` może
  pobrać skrypt na nowo. Zastane znaczniki i arkusze stylów pozostają na miejscu.
  Próby FSB8 i FSB9 sprawdzają ponowienie oraz ochronę zastanego skryptu.
- W `vilda_frame_sync.js` blok `Fs_waitForLoader()` przed `function _()` jest
  wywoływany między sprawdzeniami `Fs_przywracanie` i `Fs_startTrwa()`.
  Gdy brakuje `VildaAuthUI`, sygnały czekają na to samo pobieranie.
  Po jego zakończeniu `_()` sprawdza stan od początku, bez zachowywania klucza
  ani pacjenta. Wylogowanie, kontrola dostępu, pięciosekundowy limit startu
  istniejącego modułu pozostawały wtedy bez zmian. FS2 domknięto poniżej.

Próby FSB5–FSB7 w `tests/unit/frame-sync-jedno-przywrocenie.test.mjs`
odtwarzają oba sygnały podczas pobierania, wylogowanie i błąd pobrania.
Wykorzystują rzeczywisty mostek, synchronizację i sejf z danymi fikcyjnymi.

## Jednostki lab. — dane pacjenta po sprawdzeniu planu

Źródłami są czytelne pliki publikowane bez generowania i minifikacji.

- W `przelicznik-jednostek.html`, obok nasłuchu `vilda:patient-context-changed`,
  po rozstrzygnięciu `vilda:growth-mode-changed` wywołujemy
  `refreshPatientContext()` dla bieżącego pacjenta zalogowanego użytkownika.
- W `vilda_lab_packages.js` dołączamy to samo zdarzenie do wywołań `schedule()`.
  Gdy po starcie konta brakuje jeszcze nazwiska i trwa sprawdzanie planu,
  `context()` zwraca stan `preparing`. W `refresh()` istniejący wpis pozostaje
  w pamięci podczas tej przerwy tylko przy zgodności `sameOwner()`.
  `planPending()` uwzględnia też ostatnią część pobierania modułu konta,
  zanim powstanie `VildaGrowthMode`. `pausedPackage()` chroni wówczas
  rozpoczęty wpis przed zmianą składu pakietu, także z otwartego kreatora.
  Sprawdzenia `visitCurrent()`, uprawnień i właściciela nadal obowiązują.
- Próby przeglądarkowe w `tests/e2e/szybka-sciezka-wyniki-badan.spec.mjs`
  i `tests/e2e/podstrony-odnowienie-pro.spec.mjs` używają lokalnie podpisanego
  fikcyjnego planu. Pierwsza opóźnia kolejno pobranie zależności konta,
  skryptu sprawdzającego plan i odczyt potrzebnego do tego identyfikatora.
  Druga opóźnia ten sam odczyt przy odnowieniu z rozpoczętym pakietem.
- W `tests/unit/lab-pin-pinned-state.test.mjs` sprawdzamy również wznowienie
  po przekroczeniu pięciu sekund, zmianę pacjenta i zmianę kontekstu sesji
  oraz zachowanie wpisu i otwartego kreatora przy opóźnionych zdarzeniach.

**Tryb bez logowania (22.12.2026).** Baza: `audyt`
`0460ccc9`. Strona bez edytora wzrastania nie ma `VildaGrowthMode`, więc
nigdy nie ustala planu. Funkcja `guestFreeDraft()` w
`vilda_persistence_adapter.js` pozwala jej odczytać i zapisać szkic ze
znacznikiem `free` tylko wtedy, gdy karta przeglądarki nie ma sesji konta.
Znacznik zostaje przy zapisie. Szkicu `pro` taka strona nie czyta i nie
nadpisuje. Przy sesji konta szkic pozostaje ukryty do ustalenia planu.

- `shellGuest()` w `vilda_pro_access.js`: ramka z zablokowanym sejfem
  przyjmuje tryb bez logowania wybrany w oknie powłoki.
- `settleBootstrap()` w `vilda_puberty_assessment_state.js`: po ustaleniu planu
  ponawia odczyt oceny pokwitania z sesji, jeżeli zapis się nie zmienił.
- `supersedeClearedMainSessionRestore()` w `vilda_data_import_export.js`:
  wyczyszczenie danych przed ustaleniem planu kończy odroczone odtworzenie.
- Próby: `tests/unit/gosc-plan-wzrastania.test.mjs`
  i `tests/e2e/gosc-powloka-start.spec.mjs`.

## Powłoka i Start — jedno przywrócenie sesji w panelu, nowy ekran startowy po utracie ważności sesji (P-START-PUSTY; `vilda_frame_sync.js` 3 → 4, `vilda_home_gabinet_start.js` 19 → 20, `vilda_home_gabinet.js` 35 → 36, 2026-12-02)

Zgłoszenie z iPhone'a (PWA): po ponownym otwarciu aplikacji i zalogowaniu w powłoce Start pokazywał kafelki „Rozpocznij pracę”, a po przejściu do DocPro i z powrotem był pusty do przeładowania. Zablokowany panel dostawał sygnał tego samego logowania dwa razy (BroadcastChannel `vilda-auth` i zdarzenie `storage` klucza `vilda-auth-ping-v1`) i dwa razy wołał `VildaVault.tryRestoreSession()`. `_a()` w sejfie sprawdza `T()` przed pierwszym `await`, więc oba wywołania kończyły się `He("restore")`, a drugie odblokowanie unieważniało tokeny `captureSyncOperationSession()` pobrane między nimi. Ekran startowy Gabinetu zamontowany w tej chwili po ukryciu panelu sam się kończył, a Gabinet trzymał jego martwy uchwyt.

Zmiana `vilda_frame_sync.js` jest wprowadzona bezpośrednio w publikowanym artefakcie (jedna zminifikowana linia), kotwicami występującymi dokładnie raz w pliku z `audyt` `3aea9273`, bez ponownej minifikacji:

- Przed `function _(){` dodane są: komentarz `P-START-PUSTY`; zmienne `Fs_przywracanie` (obietnica przywracania w toku) i `Fs_ponownie` (sygnał, który przyszedł w trakcie); funkcja `Fs_koniec(z)`, która zwalnia lot `z` i zwraca, czy w trakcie przyszedł kolejny sygnał; zmienne `Fs_czekam` i `Fs_wymus`; funkcja `Fs_startTrwa()` — prawda, gdy start modułu konta tego dokumentu jeszcze trwa (`VildaAuthUI.isBootReady()` false albo, przed wykonaniem skryptu, strona się wczytuje i ma `<script>` `vilda_auth_ui.js`); funkcja `Fs_poStarcie()` — jedno czekanie na `vilda:auth-boot-settled` (dokument) albo `load` (okno, gdy skrypt modułu konta się nie wykonał), najwyżej 5 s; potem `_()` jeszcze raz (po 5 s z pominięciem czekania).
- W `_()` gałąź „klucz sesji jest, sejf zablokowany” (`if(n&&!t){`) zaczyna się od `if(Fs_przywracanie){Fs_ponownie=!0;return}if(Fs_startTrwa()){Fs_poStarcie();return}`.
- `Promise.resolve(s.tryRestoreSession()).then(m).catch(a)` zastępuje `var z=Fs_przywracanie=Promise.resolve(s.tryRestoreSession()).then(function(){Fs_koniec(z)?_():m()}).catch(function(){Fs_koniec(z);a()})`: po sygnale w trakcie stan jest sprawdzany ponownie (`_()`) zamiast samego powiadomienia `m()`; odrzucenie przeładowuje dokument jak dotąd (`a()`).
- Wyjątek synchroniczny (`catch{a();return}`) najpierw zeruje `Fs_przywracanie`.

Czekanie na start modułu konta zamyka dwa wyścigi z `Ei()` w `vilda_auth_ui.js`, który sam przywraca sesję karty: przywrócenie z FS w trakcie startu odblokowywało sejf drugi raz, a gdy FS zdążył przed modułem konta, start dostawał `false` (sejf już odblokowany) i pokazywał „Kto się loguje?” nad odblokowanym panelem. Gałąź `n===t` (`m()`), gałąź wylogowania (`Fs_usuwa()||a()`), nasłuchy kanału i zdarzenia `storage` oraz publiczne `window.VildaFrameSync` (`ping`, `resync`, `sender`) są bez zmian. Sygnał w innym stanie niż „klucz jest, sejf zablokowany” nie czeka (np. wylogowanie przy odblokowanym panelu przeładowuje go od razu).

Czytelne `vilda_home_gabinet_start.js` i `vilda_home_gabinet.js` zmieniają się wprost. `VildaHomeGabinetStart.mount()` przyjmuje `options.onDestroy(handle)`, wołane z `destroy()`, a uchwyt ma `isCurrent`. Akcje lekarza (`select`, `openAll`, `showView`, `openQuick`, `openEntry`) na ekranie z nieaktualną sesją sejfu kończą go (`live()`). Gabinet zeruje `picker` przed `destroy()` (`destroyPicker`), po zakończeniu bieżącego ekranu planuje `render()` (`pickerEnded`), a `render()` montuje nowy ekran w miejsce uchwytu z `isCurrent() === false`.

**Domknięcie FS2 (19.12.2026).** Właściciel zaakceptował spójne zakończenie
sesji także w panelach w trakcie startu. Sygnalizację w trakcie przywracania
obsługuje `vilda_frame_sync.js`, a ponowny start po zmianie logowania
`vilda_auth_ui.js`. Panel odczytuje aktualny tryb przechowywania z karty
bez usuwania danych nowej sesji (`vilda_persistence_adapter.js`).
Odnowienie czasu ważności w ramach tego samego logowania i odczyt
wcześniejszych sesji v2 pozostają dostępne. Nie zmieniono limitów czasu.

Czytelnym źródłem zmian obsługi sesji w `vilda_vault.js` jest
`tools/session-restore-vault.fragment.txt`. Narzędzie
`tools/session-restore-vault-delta.mjs` nakłada tę warstwę po warstwie
tempa wzrastania i odtwarza poprzedni obraz do kontroli historycznych.
Po niej działają kolejno warstwy P-TEMPO-GH-KOPIA (`tools/tempo-gh-kopia-vault-delta.mjs`),
kopii pomiaru w spożyciu (`tools/intake-copy-correction-vault-delta.mjs`),
P-WIEK-KOSTNY-ZAPIS (`tools/wiek-kostny-zapis-vault-delta.mjs`),
P-PARA-POMIARU (`tools/para-pomiaru-vault-delta.mjs`),
P-ZGODNA-KOPIA (`tools/zgodna-kopia-vault-delta.mjs`),
P-BRAMA-WIEK-DZIEN (`tools/measurement-age-day-vault-delta.mjs`),
P-LACZENIE-POMIAROW (`tools/laczenie-pomiarow-vault-delta.mjs`),
P-ODCZYT-PLAN (`tools/odczyt-plan-vault-delta.mjs`),
P-WIEK-KOSTNY-ODCZYT (`tools/wiek-kostny-odczyt-vault-delta.mjs`),
P-GH-KOREKTA-WIZYTY (`tools/gh-korekta-wizyty-vault-delta.mjs`),
P-BRAMA-DWA-OKNA (`tools/measurement-two-windows-vault-delta.mjs`)
P-SLAD-USUNIECIA (`tools/slad-usuniecia-vault-delta.mjs`)
i odzyskania pomiarów z wcześniejszej wizyty (`tools/growth-recovery-vault-delta.mjs`).
Sprawdzenie odtwarzalności: `node tools/pro-growth-vault-delta.mjs` oraz
`node tools/check_clinical_workspace_boundary.mjs`. Blok natywny bez zmian.
Kontrole FS2–FS2k, `auth-boot-readiness.test.mjs`, `przerwana-praca-adapter.test.mjs`
i `tests/e2e/sesja-pozny-start-panelu.spec.mjs` korzystają z fikcyjnych kont.

Testy: `tests/unit/frame-sync-jedno-przywrocenie.test.mjs` (prawdziwy sejf i `vilda_frame_sync.js` w powłoce i panelu, FS1–FS3 i FSB1–FSB4), `tests/e2e/home-gabinet-start-landing.spec.mjs` (logowanie w powłoce po ponownym otwarciu, Start → DocPro → Start; ekran startowy z nieaktualną sesją).

## `gh_igf_therapy.js` — czytelne źródło zamiast artefaktu (P-GH-DO-KARTY, etap 2, krok 2; 2026-12-01)

Decyzja właściciela z 2026-12-01 (D5 c: „czytelny wprost”): kalkulator GH/IGF-1 jest publikowany jako czytelny plik,
bez minifikacji. Od tej zmiany `gh_igf_therapy.js` w `audyt` jest źródłem — zmienia się go jak każdy czytelny plik.

**Pochodzenie.** Punkt wyjścia: czytelne źródło z 2026-07-07 dostarczone przez właściciela (po minifikacji esbuild
równoważne artefaktowi `202a3154` z 2026-07-07). Na nie przeniesiono ręcznie, w kolejności, wszystkie 15 zmian artefaktu
z `audyt` od tego dnia: `28747250` (porównanie dawki punktu `toFixed(3)`), `9286353e` (bez `igfTargetPerDose`),
`aa8b1193` (#212), `693b284b` (#299), `4e3ed7e9` (#344, P-DYMKI), `2e12e660` (#540, P-GH-WAZNOSC), `cff739c3` (#542,
P-GH-DAWKA-PODAWANA), `72f62e01` (#543, P-GH-INCRELEX-PODANIE), `db8f26c8` (#547, P-GH-INCRELEX-TYTUL), `6739a5d8`
(#549, P-GH-INIEKCJE-ZALECENIA), `8c2006b2` (#668, P-SCHOWEK-HIS-2), `e3efa991` (#1013, P-GH-WZNOWIENIE cz. 2),
`0e96c994` (#1120, zapis obliczenia w wizycie — czytelny nagłówek pliku przeniesiony bez zmian), `275d13f4` (#1137)
i `9ad80ef3` (#1140, P-GH-DAWKA-DOMYSLNA). Funkcje dopisane w artefakcie pod krótkimi nazwami (`Gd…`, `Gz…`) dostały
nazwy opisowe; komentarze rejestru (`P-…`) zostały przy kodzie.

**Sprawdzenie.** Po każdej z 15 zmian czytelny plik i artefakt tej wersji przeszły przez ten sam `esbuild --minify`
(0.21.5), a wynik porównano drzewem składni (espree): struktura, literały i operatory muszą być identyczne, a każdy
identyfikator musi wskazywać to samo wiązanie (deklarację) — nazwy lokalne mogą się różnić, nazwy globalne i klucze
właściwości nie. Każdą z 15 zmian sprawdzono tak zaraz po przeniesieniu; rozstrzyga porównanie końcowe: czytelny plik
jest równoważny `gh_igf_therapy.js` w `audyt` `ff2d0ff5`, a źródło z 2026-07-07 — artefaktowi `202a3154`.
Jedna zamierzona różnica (decyzja właściciela 2026-12-01, alert CodeQL w #1147): w ostrzeżeniu o zakresie dawki GH
nazwa programu z pola formularza idzie do HTML przez `_tzEsc(prog)` zamiast `${prog}`. Ta gałąź działa tylko dla
programów z zakresem GH (SNP, PNN, ZT, PWS, SGA) — dla nich tekst jest identyczny (229 przypadków siatki bez zmiany).
Bez tej jednej zmiany plik jest równoważny artefaktowi. Kontrola dodatnia: zamiana dwóch zmiennych w jednym wyrażeniu (`wartosc`/`waga`) i odwrócenie
granic zakresu Increlex są wykrywane. Osobno siatka 651 przypadków (`tests/e2e/gh-kalkulator-siatka.spec.mjs`) i testy
e2e GH przechodzą na czytelnym pliku bez zmiany wzorca. Skrypt porównania (Node, `espree` i `eslint-scope` z
`node_modules`, `esbuild` poza zależnościami repozytorium; od 2026-12-23 zastępuje go `tools/rownowaznosc-js.mjs`):

<details><summary>alfa.cjs — równoważność po minifikacji</summary>

```js
// Użycie: esbuild A.js --minify > a.min.js; esbuild B.js --minify > b.min.js; node alfa.cjs a.min.js b.min.js
// alfa.cjs <a.js> <b.js> : równoważność alfa — struktura jak w roznice.cjs, a każdy identyfikator zastąpiony
// numerem wiązania (deklaracji, do której się odwołuje); nazwy globalne i klucze właściwości zostają dosłownie.
const fs=require('fs'),{parse}=require('/home/user/vilda-calc/node_modules/espree'),scope=require('/home/user/vilda-calc/node_modules/eslint-scope');
function prep(src){
 const ast=parse(src,{ecmaVersion:'latest',range:true});
 const sm=scope.analyze(ast,{ecmaVersion:2022,sourceType:'script'});
 const bind=new Map(); // Identifier node -> Variable
 for(const s of sm.scopes){for(const v of s.variables){for(const id of v.identifiers)bind.set(id,v);for(const r of v.references)bind.set(r.identifier,v);}}
 return {ast,bind};
}
function fold(n){if(!n||typeof n!=='object')return n;for(const k of Object.keys(n)){const x=n[k];if(Array.isArray(x))n[k]=x.map(fold);else if(x&&typeof x==='object')n[k]=fold(x);}
 if(n.type==='BinaryExpression'&&n.left.type==='Literal'&&n.right.type==='Literal'&&typeof n.left.value==='number'&&typeof n.right.value==='number'&&['*','+','-','/'].includes(n.operator)){return {type:'Literal',value:eval(n.left.value+n.operator+n.right.value)};}
 // !!!x = !x (starsze esbuild nie skracało potrójnej negacji)
 if(n.type==='UnaryExpression'&&n.operator==='!'&&n.argument.type==='UnaryExpression'&&n.argument.operator==='!'&&n.argument.argument.type==='UnaryExpression'&&n.argument.argument.operator==='!')return n.argument.argument;
 if(n.type==='TemplateLiteral'&&n.expressions.length===0)return {type:'Literal',value:n.quasis[0].value.cooked};
 if(n.type==='IfStatement'){for(const k of ['consequent','alternate'])if(n[k]&&n[k].type==='BlockStatement'&&n[k].body.length===1)n[k]=n[k].body[0];}
 if(Array.isArray(n.body)&&(n.type==='BlockStatement'||n.type==='Program')&&n.body.some(b=>b.type==='BlockStatement'))n.body=n.body.flatMap(b=>b.type==='BlockStatement'?b.body:[b]);
 return n;}
function toks(src){const {ast,bind}=prep(src);const root=fold(ast);
 const order=new Map();let c=0;
 (function v(n){if(!n||typeof n!=='object')return;if(Array.isArray(n)){n.forEach(v);return;}if(typeof n.type!=='string')return;if(n.type==='Identifier')order.set(n,c++);
  for(const k of Object.keys(n).sort()){if(['type','range','start','end','loc'].includes(k))continue;const x=n[k];if(x&&typeof x==='object')v(x);}})(root);
 const out=[];
 (function v(n){if(!n||typeof n!=='object')return;if(Array.isArray(n)){out.push('[');n.forEach(v);out.push(']');return;}if(typeof n.type!=='string')return;out.push(n.type);
  if(n.type==='Identifier'){const b=bind.get(n);if(b&&b.scope.type!=='global'){const d=b.identifiers[0];out.push('#'+(order.has(d)?order.get(d):'?'+b.name));}else out.push('$'+n.name);}
  if(n.type==='Literal')out.push(JSON.stringify(n.value));if(n.type==='TemplateElement')out.push(JSON.stringify(n.value.cooked));if(n.operator)out.push(n.operator);if(n.kind)out.push(n.kind);
  for(const k of Object.keys(n).sort()){if(['type','start','end','range','loc','name','raw','operator','kind'].includes(k))continue;if(k==='value'&&(n.type==='Literal'||n.type==='TemplateElement'))continue;const x=n[k];if(x&&typeof x==='object')v(x);else if(typeof x==='boolean')out.push(k+':'+x);}})(root);
 return out;}
const A=toks(fs.readFileSync(process.argv[2],'utf8')),B=toks(fs.readFileSync(process.argv[3],'utf8'));
let r=0;const n=Math.min(A.length,B.length);
for(let i=0;i<n&&r<10;i++){if(A[i]!==B[i]){r++;console.log('ROZNICA @',i,'|',A.slice(i-12,i+6).join(' '),'||',B.slice(i-12,i+6).join(' '));}}
console.log(r||A.length!==B.length?'ROZNE ('+r+') '+A.length+'/'+B.length:'ALFA-ROWNOWAZNE',A.length);
```

</details>

**Nazwy.** Opisy łatek wyżej i wpisy w `docs/clinical/ALGORITHMS.md` sprzed tej zmiany używają nazw z artefaktu.
Odpowiedniki w czytelnym pliku (deklaracje modułu; nazwy lokalne funkcji pominięte):

| Artefakt | Czytelny plik |
| --- | --- |
| `K` | `ghIgfSetTrustedHtml` |
| `he` | `ghIgfClearHtml` |
| `St` | `logGhIgfError` |
| `w` | `logGhIgfWarn` |
| `de` | `GH_DRUGS` |
| `_e` | `IGF_DRUGS` |
| `Ke` | `DEFAULT_DRUG_BY_PROGRAM` |
| `ce` | `DRUG_UNITS` |
| `O` | `isDailySomatotropinDrug` |
| `ue` | `editingPerKg` |
| `X` | `editingPerDay` |
| `ge` | `mgPerDayDecimals` |
| `we` | `pluralizePL` |
| `Be` | `formatAmpoulesPL` |
| `ye` | `formatMonthsPL` |
| `Pe` | `formatPensPL` |
| `Ue` | `formatInjectionsPL` |
| `Ze` | `easterDate` |
| `Ve` | `getPolishHolidays` |
| `Oe` | `isWeekend` |
| `Fe` | `isHoliday` |
| `_` | `isWorkingDay` |
| `N` | `addDays` |
| `te` | `startOfDay` |
| `ae` | `parseLocalDateInput` |
| `Ie` | `dayNamePl` |
| `J` | `formatDatePl` |
| `oe` | `formatDateShort` |
| `Ee` | `findGhControlDate` |
| `be` | `findSomatrogonDates` |
| `Q` | `_tzFmtNum` |
| `Ge` | `_tzEsc` |
| `Ye` | `_tzToISODate` |
| `qe` | `_tzFmtDatePl` |
| `Ne` | `_tzControlDateForDays` |
| `$e` | `_tzCurrentPatientId` |
| `Xe` | `_tzCurrentAgeMonths` |
| `Te` | `_tzPatientName` |
| `Je` | `_tzCardState` |
| `Qe` | `_tzLatestPoint` |
| `et` | `_tzPointMatchesCard` |
| `tt` | `_tzVisitFromPoint` |
| `nt` | `_tzVisitFromCard` |
| `at` | `_tzEnoughToSave` |
| `ot` | `_tzSaveVisit` |
| `ie` | `_tzToast` |
| `ke` | `_tzCloseModal` |
| `ze` | `_tzOpenVisitModal` |
| `Ct` | `findStartForManual` |
| `it` | `findFirstInjectionStartForManual` |
| `rt` | `_igfVialsPL` |
| `Le` | `buildIgf1Lines` |
| `We` | `buildGhRecommendation` |
| `lt` | `buildSomatrogonRecommendation` |
| `st` | `buildSomatrogonManualRecommendation` |
| `dt` | `buildGhManualRecommendation` |
| `Se` | `copyRecommendationToClipboard` |
| `ct` | `showGhToast` |
| `U` | `PROGRAMS` |
| `v` | `fmt` |
| `ve` | `num` |
| `me` | `kg` |
| `ut` | `createCard` |
| `gt` | `PROGRAM_ORDER` |
| `Ce` | `mountCard` |
| `De` | `populateDrugs` |
| `pe` | `applyDefaults` |
| `yt` | `weekRangeDaily` |
| `Gdq` | `givenDoseRounding` |
| `Gdx` | `penNoteKeptKey` |
| `Gdh` | `penNoteLastHtml` |
| `Gdkb` | `doctorPerKgDose` |
| `Gdkn` | `proposalProg` |
| `Gdkp` | `proposalDrug` |
| `Gdc` | `igfLoweredDose` |
| `Gdtw` | `perDoseKgTyping` |
| `Gdpod` | `isPerDoseDrug` |
| `Gdkg` | `showPerDoseKgField` |
| `Gdinc` | `igfDailyFromGivenDose` |
| `Gdinw` | `syncIgfGivenDose` |
| `Gdintw` | `onPerDoseKgInput` |
| `Gdinz` | `igfDoseOutOfRange` |
| `Gdtwin` | `installPerDoseKgInput` |
| `Gzi` | `injectionsText` |
| `Gzl` | `pushDoseSplitLine` |
| `Gzd` | `givenDoseOf` |
| `Gzo` | `recommendationWarning` |
| `Gzt` | `showRecommendationWarning` |
| `Gdm` | `ghDoseModule` |
| `Gdo` | `hasGivenDoseRules` |
| `Gdw` | `givenDoseAnchor` |
| `Gds` | `setGivenDoseAnchor` |
| `Gdk` | `penNoteKey` |
| `Gdd` | `currentDosePerKg` |
| `Gdks` | `refreshProposalForProgram` |
| `Gdinkg` | `onPerKgInputGivenDose` |
| `Gdinabs` | `onGivenDoseInput` |
| `Gdpe` | `applyGivenDoseDefaults` |
| `Gdprzed` | `givenDoseBeforeDrugChange` |
| `Gdpo` | `keepGivenDoseAfterDrugChange` |
| `Gdzmien` | `switchDrug` |
| `Gdng` | `syncNgenlaGivenDose` |
| `Gdn66` | `ngenlaDoseDiffersFromRecommended` |
| `Gdngb` | `ngenlaSummaryBadges` |
| `Gdpanel` | `penNotePanelHtml` |
| `Gdui` | `updateGivenDoseNotes` |
| `Gdklik` | `onPenNoteClick` |
| `Gdtzp` | `_tzPerDoseParts` |
| `Gdtz` | `_tzDoseText` |
| `Gdtzm` | `_tzDoseLine` |
| `T` | `recalc` |
| `mt` | `hideOldIgfSubbuttons` |
| `pt` | `setupCustomDatePicker` |
| `ft` | `captureGhIgfPersistState` |
| `Ae` | `resetGhIgfManualControlUi` |
| `ht` | `resetGhIgfCustomDaysUi` |
| `Me` | `resetGhIgfPersistState` |
| `wt` | `readSharedPersistSnapshot` |
| `bt` | `readGhIgfPersistFallback` |
| `kt` | `restoreGhIgfPersistState` |
| `zt` | `handleGhIgfUserStateCleared` |
| `vt` | `handleGhIgfModuleStateCleared` |
| `je` | `setupGhIgfTherapyToggle` |
| `Dt` | `bootGhIgfTherapyModule` |

### Kalkulator GH — wpis Increlexu przy zmianie masy (P-GH-INCRELEX-MASA)

Zmiana w czytelnym `gh_igf_therapy.js` (2026-12-01, po P-GH-DO-KARTY etap 2 krok 2). Nowe zmienne modułu
`igfGivenEntry` (wpis lekarza dla Increlexu w mg na podanie) i `igfGivenEntryFromKg` (wpis pochodzi z pola mg/kg na
podanie) stoją obok `givenDoseRounding` (komentarz `P-GH-INCRELEX-MASA`). Ustawiają je `onGivenDoseInput` (pole na
podanie, tylko preparat „na podanie”), `onPerDoseKgInput` (mg/kg na podanie × masa, `zaokraglone` z `dawkaNaPodanie`)
i `restoreGhIgfPersistState`; zerują `applyGivenDoseDefaults`, puste pole dawki i `onPerDoseKgInput` bez masy.
`igfDailyFromGivenDose` w trybie „podawana” liczy limit z `igfGivenEntry`; `captureGhIgfPersistState` zapisuje go jako
`dailyDoseAbs` Increlexu; `komunikatObnizenia` dostaje `{pole:"podawana", wartosc: igfGivenEntry}`, gdy
`givenDoseRounding` jest puste, a wpis pochodzi z pola na podanie.

Testy: `tests/unit/gh-increlex-masa.test.mjs` (atrapa karty z prawdziwymi plikami, wspólna z `gh-dawka-domyslna` —
`tests/support/gh-karta-atrapa.mjs`) i `tests/e2e/gh-increlex-masa.spec.mjs` (DocPro, F5). Reguły, przypadki i granice:
`docs/clinical/ALGORITHMS.md`, P-GH-INCRELEX-MASA.

## `gh_therapy_monitor.js` — czytelne źródło zamiast artefaktu (P-GH-DO-KARTY, etap 2, krok 2; 2026-12-01)

Decyzja właściciela z 2026-12-01 (D5 c: „czytelny wprost”), ta sama co dla kalkulatora (sekcja wyżej). Od tej zmiany
`gh_therapy_monitor.js` w `audyt` jest źródłem — zmienia się go jak każdy czytelny plik.

**2026-12-22 (etap 5b):** odbiornik skoku z Karty pacjenta (`ghJump…`, `_consumeGhJump` i jego nasłuchy) przeszedł z tego
pliku do osobnego czytelnego źródła `vilda_skok_docpro.js`, bez zmian w funkcjach. Opisy łatek odbiornika w tym
dokumencie (P-OTYLOSC-SKOK i późniejsze) dotyczą dziś tamtego pliku. W `obesity_therapy_monitor.js`
i `vilda_cykle_leczenia.js` zmieniła się przy tym tylko nazwa pliku w komentarzu.

**Pochodzenie.** Punkt wyjścia: czytelne źródło z 2026-07-07 dostarczone przez właściciela (po `esbuild --minify`
równoważne artefaktowi `202a3154`). Od tego dnia monitor zmienił się w 45 commitach `audyt` (6 wgrań z 2026-07-08–14
przebudowanych przez właściciela i 39 łatek w artefakcie, ostatnia #1146). Zamiast przenosić je po kolei, czytelny plik
złożono w jednym przejściu względem artefaktu z `audyt` `1f84b28f` (bez zmian do `65c5eba2`):

1. Artefakt i źródło z 2026-07-07 przeszły przez `esbuild --minify-syntax` (bez skracania nazw; komentarze artefaktu
   zachowane), a ich drzewa składni dopasowano. Wiązania o krótkiej nazwie z minifikacji dostały nazwę ze źródła z
   2026-07-07, gdy dopasowanie było jednoznaczne; nazwy opisowe nadane w łatkach (`ghKursyMonitora`, `ghJumpCapture` …)
   zostały.
2. Idiomy minifikacji odwrócono mechanicznie (`a && b()` → `if`, sekwencje z przecinkami → osobne instrukcje,
   `!0` → `true`, `typeof x < "u"` → `!== 'undefined'`, `6e4` → `60000`), a kod sformatowano.
3. 46 deklaracji modułu niezmienionych od 2026-07-07 (np. `openTherapyDB`, `formatAge`, `computeDoseAbs`) wzięto
   dosłownie ze źródła z 2026-07-07, z jego komentarzami. Zmienionym deklaracjom dołożono ich komentarz nagłówkowy z
   lipca. Komentarze łatek (`P-…`) z artefaktu zostały przy kodzie; cztery zgubione przez minifikator wewnątrz wyrażeń
   wstawiono ręcznie, a odwołania w nich do dawnych krótkich nazw (np. „`O()` wpisuje…”) zamieniono na czytelne.
4. Pozostałym krótkim nazwom (np. `Gpb`, `Gmcalc`, `Ae`, `Ne`, zmienne lokalne `A2`, `pk`, `wr`) nadano nazwy ręcznie
   po przeczytaniu kodu; zostały zwyczajowe skróty (`pt`, `tr`, `td`, `el`, `ev`, `id`) i parametry funkcji porównujących.

**Sprawdzenie.** Jak dla kalkulatora: oba pliki przez ten sam `esbuild --minify` i porównanie drzew składni ze
strukturą, literałami i wiązaniami identyfikatorów (skrypt `alfa.cjs` wyżej, z regułą `!!!x = !x` — starsze esbuild nie
skracało potrójnej negacji). Wynik: czytelny plik jest równoważny artefaktowi z `audyt` (48 572 węzły); sprawdzane po
każdym kroku przemianowania i po każdej ręcznej poprawce. Ponieważ nazwy pochodzą z dopasowania, a nie z kodu,
dwie nazwy ze źródła z lipca trafiły do innych funkcji niż w lipcu (`renderTherapyTable` dostała funkcja powiadamiająca
o zmianie zapisu, `pts` — program kursu) — poprawione na `notifyGhPointsChanged`, `renderTherapyTable`
i `ghProgramKursu`; podobnie `deltaBaseG`/`deltaPrevG`/`tempoModule` w `computeTherapyMetrics` (dziś okno tempa
w latach, flaga krótkiego odstępu i wynik odcinka) → `gvWindowYears`, `gvShortGap`, `tempoSegment`. Osobno
złota siatka punktów (`tests/unit/gh-punkty-siatka.test.mjs`) i testy e2e GH przechodzą na czytelnym pliku bez zmiany
wzorca.

**Nazwy.** Opisy łatek wyżej i wpisy w `docs/clinical/ALGORITHMS.md` sprzed tej zmiany używają nazw z artefaktu.
Odpowiedniki w czytelnym pliku (wszystkie nazwane deklaracje funkcji; `a / b` — ta sama krótka nazwa w kilku miejscach):

| Artefakt | Czytelny plik |
| --- | --- |
| `fe` | `ghMonitorSetTrustedHtml` |
| `Z` | `ghMonitorClearHtml` |
| `Ke` | `logGhMonitorError` |
| `p` | `logGhMonitorWarn` |
| `P` | `getGhPersistenceAdapter` |
| `be` | `readGhTherapyPointsFromStorage` |
| `ze` | `clearGhTherapyPointsStorage` |
| `Ee` | `openTherapyDB` |
| `Ie` | `attachTherapyDBVersionChangeHandler` |
| `te` | `closeTherapyDBConnection` |
| `ne` | `saveTherapyPointsToDB` |
| `Se` | `isGHTherapyBroadcastChannelOpen` |
| `xe` | `closeGHTherapyBroadcastChannel` |
| `Y` | `postGHTherapyBroadcastMessage` |
| `Te` | `registerGHTherapyBroadcastChannelLifecycleCleanup` |
| `e` | `cleanup` |
| `$` | `attachOverlayA11y` |
| `i` | `onKey` / `_ghRetroSyncTypeOptions` |
| `a` | `close` |
| `B` | `showInfoOverlay` |
| `Ce` | `showDeleteConfirmOverlay` |
| `y` | `closeOverlay` / `ageText` |
| `Fe` | `showEditInfoOverlay` |
| `oe` | `highlightTherapyButton` |
| `Be` | `showEditNotice` |
| `q` | `hideEditNotice` |
| `Gpfp` | `pointFingerprint` |
| `Gpb` | `ghPointsApi` |
| `Gpa` | `ghPointsApiForSave` |
| `Gpv` | `editFieldValue` |
| `Gph` | `saveEditedPointWithApi` |
| `Gpn` | `showAppNotLoadedNotice` |
| `Gpo` | `validTherapyPoints` |
| `Gpg` | `blockIfDamagedPoints` |
| `Gpz` | `showDamagedPointsDialog` |
| `Gpx` | `removeDamagedPoints` |
| `Gpu` | `updateDamagedPointsNote` |
| `Gpid` | `currentSessionPatientId` |
| `Gea` | `editStillValid` |
| `Gsch` | `hideEditContainer` |
| `Gek` | `endPointEdit` |
| `Me` | `_ghLockRowAge` |
| `D` | `loadTherapyPoints` |
| `L` | `saveTherapyPoints` |
| `J` | `notifyGhPointsChanged` |
| `re` | `removeTherapyPoint` |
| `O` | `editTherapyPoint` |
| `ke` | `translateType` |
| `T` | `fmtNum` |
| `Sd` | `fmtSdsValue` |
| `De` | `readSharedPersistSnapshot` |
| `Gmdw` | `ghDoseModule` |
| `Gmpod` | `isPerDoseDrug` |
| `Gma` | `editDoseFieldValue` |
| `Gmi` | `updateDoseInfo` |
| `Gmwpis` | `onDoseFieldInput` |
| `Gmsch` | `setEditDoseSchedule` |
| `Gmcalc` | `applyCardCalculation` |
| `Gmtyg` | `formatWeeklyDose` |
| `Ge` | `formatDoseForDisplay` |
| `G` | `computeDoseAbs` |
| `ie` | `doseDecimals` |
| `Je` | `formatAge` |
| `Ae` | `igf1CellInfo` |
| `F` | `renderTherapyTable` |
| `h` | `appendTextCell` / `addCell` |
| `ae` | `computeTherapyMetrics` |
| `Pe` | `computeDrugSegments` |
| `Ne` | `renderDrugSegments` |
| `Bg1` | `renderB64ResponseNote` |
| `de` | `renderTherapyMetrics` |
| `le` | `updateTherapyMetricsDisplay` |
| `He` | `addTherapyPoint` |
| `se` | `getCurrentUserMeasurementBasics` |
| `ce` | `approxEqualMeasurement` |
| `_e` | `isTherapyPointCurrentMeasurement` |
| `ue` | `syncTherapyToAdvancedGrowth` |
| `g` | `setVal` |
| `Re` | `createCard` |
| `je` | `placeCard` |
| `ge` | `repositionCardIfNeeded` |
| `Qe` | `injectMonitorToggleButton` |
| `Le` | `getGHTherapyMonitorMutationObserverRoot` |
| `ye` | `disconnectGHTherapyMonitorDomObserver` |
| `Oe` | `registerGHTherapyMonitorMutationObserverLifecycleCleanup` |
| `We` | `scheduleGHTherapyMonitorRepositionFromObserver` |
| `Ze` | `startGHTherapyMonitorDomObserver` |
| `Ve` | `captureGhMonitorPersistState` |
| `t` | `getValue` / `setValue` / `_ghRetroUpdateDoseLabel` |
| `Ue` | `restoreGhMonitorPersistState` |
| `Q` | `resetGhMonitorPersistState` |
| `Ye` | `handleGhMonitorUserStateCleared` |
| `$e` | `handleGhMonitorModuleStateCleared` |
| `pe` | `_scrollToGhPoint` |
| `N` | `_consumeGhJump` (od 2026-12-22 w `vilda_skok_docpro.js`) |
| `o` | `proceed` |
| `X` | `init` |
| `n` | `_ghRetroFillDrugs` |
| `r` | `updateEditDoseLabel` |
| `qe` | `bootGhTherapyMonitorModule` |

## `gh_therapy_segments.js` — czytelne źródło zamiast artefaktu (P-GH-DO-KARTY, etap 2, krok 3: dawki odniesienia; 2026-12-02)

Decyzja właściciela z 2026-12-02: przepisanie na czytelny plik i przeniesienie dawek odniesienia do danych w jednym PR;
jak dla kalkulatora i monitora (D5 c) plik czytelny jest wdrażany wprost — od tej zmiany `gh_therapy_segments.js`
w `audyt` jest źródłem i zmienia się go jak każdy czytelny plik.

**Pochodzenie.** Plik od pierwszego commita był jedną zminifikowaną linią bez czytelnego przodka (ostatnia wersja:
`audyt` `e3049bce`, `?v=6`, sha256 `c5e8c9ce…`). Czytelny plik napisano ręcznie z tej wersji: te same funkcje i ta sama
kolejność operacji (także kolejność pól obiektów odcinków), nazwy opisowe z łatek (`odcinkiPunktow`, `kursyOdcinkow`,
`odcinkiKursow`) zostały, krótkim nazwom nadano nazwy po przeczytaniu kodu (`F` → `ghRecommendedDose`, `w` →
`ghDosePercent`, `_` → `ghSegmentByDrug`, `b` → `ghHasDrugSwitch`, `h` → `ghDrugBrand`, `E` → `czyNgenla`, `g` →
`wiekMiesiace`). Komentarze łatek (P-TEMPO, P-GH-WZNOWIENIE część 2) zostały przy kodzie, z polskimi znakami.
Jedyna zmiana poza budową: stałe `T`, `A` i `N` (dawki odniesienia) przeszły do `VildaGhProgramyDane.dawkiOdniesienia`
(`vilda_gh_programy_dane.js`, wersja 4); plik czyta tabelę przy każdym wywołaniu, a bez niej `ghRecommendedDose`
i `ghDosePercent` zwracają null.

**Sprawdzenie.** Bez esbuild: zamiast porównania drzew składni test różnicowy wykonuje obok siebie czytelny plik
i dosłowną kopię poprzedniego (`tests/fixtures/gh-therapy-segments-przed.txt`) z tymi samymi modułami pomocniczymi
i porównuje wszystkie funkcje API (`tests/unit/gh-odcinki-dawki-odniesienia.test.mjs`: 4 × 15 000 losowych list punktów
— z modułami kursów i tempa i bez nich, pliki w kolejności stron i odwrotnej — wynik, kolejność pól i niezmienione
wejście; każda para program × preparat × jednostka; kontrola dodatnia: 12 zmian w danych lub w kodzie, każda
wykryta). Do tego testy monitora (złota siatka
punktów, odcinki per kurs) i Karty pacjenta (% dawki zalecanej, odcinki leków) bez zmiany wzorców.

## Łatka P-GABINET-PODSUMOWANIE — Podsumowanie wyników obok karty „Zmiana od poprzedniej wizyty” (`vilda_patient_report.js` 50 → 51, `vilda_summary_tabs.js` 4 → 5, 2026-12-02, polecenie właściciela)

W Gabinecie, przy nowej wizycie, dawna karta „Porównanie z poprzednim pomiarem” ma styl w linii
`display:block`, ale chowa ją `vilda_home_visit_comparison.css`, gdy widać kartę „Zmiana od poprzedniej wizyty”.
`renderProfessionalSummaryCardImmediately` oceniał widoczność dawnej karty tylko po stylu w linii i przenosił do
niej wiersze Podsumowania (P-OSTATNI-2a). Gdy w dokumencie jest `#vhomeVisitComparison`, dawna karta nie liczy się
już jako widoczna. Wstawka w pliku zminifikowanym:

```
// vilda_patient_report.js — renderProfessionalSummaryCardImmediately
//    było:  u=!!(d&&dw&&host&&d.style.display!=="none"&&dw.style.display!=="none"),ustawHost=
//    jest:  u=!!(d&&dw&&host&&d.style.display!=="none"&&dw.style.display!=="none")/* P-GABINET-PODSUMOWANIE … */
//           &&!document.getElementById("vhomeVisitComparison"),ustawHost=
```

Czytelna część: `vilda_summary_tabs.js`, `awaitingComparison()` — przy `#vhomeVisitComparison` zakładki nie
rezerwują miejsca dla dawnego porównania (`vilda-summary-comparison-reserved`).

**Granice.** Klasyczny kalkulator (gość, konto bez PRO) i DocPro nie ładują karty `#vhomeVisitComparison`, więc
działają jak dotąd. Wiersze, progi i interpretacje Podsumowania bez zmian. Opis: `docs/clinical/ALGORITHMS.md`,
P-GABINET-PODSUMOWANIE. Testy: `tests/e2e/home-gabinet-podsumowanie-porownanie.spec.mjs`, wariant „start”
w `tests/e2e/centile-summary-flash.spec.mjs`, `tests/unit/summary-tabs.test.mjs`.

## Łatka P-PRZERWANA-PRACA — przerwana praca w aplikacji z ekranu początkowego (`vilda_persistence_adapter.js` 41 → 42, `ios26-ui.js` 48 → 49, `vilda_auth_ui.css` 95 → 96, nowy `vilda_przerwana_praca.js` 1, 2026-12-02)

Decyzja właściciela 2026-12-02 („Zapytać po zalogowaniu”). Opis działania: `docs/clinical/ALGORITHMS.md`, wpis P-PRZERWANA-PRACA.

**`vilda_persistence_adapter.js`.** Zmiana wprost w artefakcie, czytelny blok wstawiony między migracje startowe a `readShared`:

- kotwica: `…}),n}catch{return!1}}Ge();` ← tu blok → `function F(e){` (po `Ge()` — migracji kopii pacjenta do `sessionStorage` w zwykłej karcie; wszystkie użyte deklaracje — `Z`, `a`, `I`, `T`, `M`, `R`, `storageKeys` — są wcześniej, więc bez strefy martwej `const`);
- treść bloku jest czytelna w samym pliku (nagłówek `/* P-PRZERWANA-PRACA … */`): stałe `Bpp_SESJA`, `Bpp_LOKALNE`, `Bpp_TAB_WORK`, `Bpp_KLUCZE`, funkcje `Bpp_rekord`, `Bpp_odtworz`, `Bpp_nowyKontekst`, `Bpp_sprzatnij` i wywołanie `try{Bpp_odtworz()}catch{}try{Bpp_nowyKontekst()}catch{}try{Bpp_sprzatnij()}catch{}`;
- eksport: `…getTabId:Re,isIosStandalonePwa:M,patientScopedStorageType:f` + `,TAB_WORK_KEYS:Bpp_TAB_WORK,DRAFT_KEYS:Bpp_KLUCZE`;
- wersja adaptera `K="1.7.2"` → `"1.8.0"`.

`je()`, `Ge()`, `B()`, `ue()`, `F()` i rejestr kluczy bez zmian. Poza aplikacją z ekranu początkowego (`M()` fałsz) i w pamięci karty (`R()`) każdy z trzech kroków kończy się przed dotknięciem magazynu (`Bpp_odtworz`, `Bpp_nowyKontekst`: `!M()||R()…`; `Bpp_sprzatnij`: `if(!M()||R())return 0;`). Testy: `tests/unit/przerwana-praca-adapter.test.mjs`.

**`ios26-ui.js`.** Bramka banera aktualizacji (`Bab_powody()`, łatka P-AKTUALIZACJA-BRAMKA): po sprawdzeniu `VildaNoweUrzadzenie` jedna instrukcja więcej:

```js
try{var Bpp=window.VildaPrzerwanaPraca;Bpp&&typeof Bpp.czyAktywne=="function"&&Bpp.czyAktywne()&&e.push("przerwana-praca")}catch{}
```

Tokeny `ios26-ui.js?v=` w `vilda_gh_therapy_resource_audit.js` zrównane z nową wersją (strażnik `piny-wersji`).

**`vilda_przerwana_praca.js`.** Czytelne źródło bez artefaktu (jak `vilda_nowe_urzadzenie.js`); ładowane `defer` zaraz po `vilda_auth_ui.js` na 8 stronach z logowaniem. W service workerze stoi w rdzeniu (`CORE_SHELL_URLS`) i jedzie zweryfikowaną paczką `runtime/visit-ui-precache` (lista `FILES` w `tools/build-visit-ui-precache.mjs`, typ w `createVisitUIPrecacheState`), więc instalacja nadal mieści się w limicie 600 żądań; plik ma własny klucz offline jak pozostali członkowie paczki. Okno korzysta z istniejących stylów `.vilda-auth-overlay-sheet` / `.vilda-auth-sheet` z `vilda_auth_ui.css`. Poprawki modułu z przeglądów: (1) kolejna blokada zapomina konto (`poBlokadzie`: `konto = null`), a każda sesja zastępuje poprzednie konto także bez kopert (`poOdblokowaniu`); (2) czekanie na pytanie po 120 s trwa co 2 s tylko przy kopertach innej karty (`czekaj`, `kopertyInnychKart`, `CZEKAJ_RZADKO_MS`), a koperta jest czytana ponownie tuż przed pytaniem; (3) nieudane „Przywróć” zdejmuje flagę przywracania (`przywroc`, `finally`); (4) blokada `user` („Wyloguj się — ustawię hasło później”) usuwa wszystkie koperty konta jak `manual`. Testy: `tests/unit/przerwana-praca-modul.test.mjs`.

**`vilda_auth_ui.css`.** Na końcu pliku sekcja „P-PRZERWANA-PRACA”: przyciski okna leżą poza `.vilda-auth-root`, więc pod skórką szkła potrzebują reguł z `!important` (wzór: `.vilda-kr-arkusz`) — `.vilda-przerwana-praca-arkusz .vilda-auth-sheet-actions .vilda-auth-btn` (pełna szerokość, 46 px), wariant `-btn-primary` (`var(--primary)`), `:disabled`, `.vilda-przerwana-praca-blad` (`var(--danger)`) i `[hidden]`. Bez stylów wpisanych w JS (strażnik `css-style-elementow`).

## Łatka P-FORMULARZ-BEZ-KARTY — formularz pacjenta z kartoteki bez otwartej karty (`custom-fixes.js` 89 → 90, `vilda_chrome.js` 371 → 372, `vilda_chrome.css` 67 → 68, `vilda_data_import_export.js` 138 → 139, `vilda_patient_documents.js` 11 → 12, `vilda_save_status_indicator.js` 56 → 57, `vilda_shell.js` 98 → 99, `vilda_unsaved_guard.js` 16 → 17, 2026-12-02, decyzja właściciela)

Opis działania: `docs/clinical/ALGORITHMS.md`, wpis P-FORMULARZ-BEZ-KARTY.

Kwalifikator prezentacji na stanie `new_patient`. Decyzje, ich stany, `decisionScopes`, powłoka, `k()` strażnika i listy dozwolonych stanów w CSS bez zmian. Każde wstawienie ma komentarz `P-FORMULARZ-BEZ-KARTY`.

### `vilda_save_status_indicator.js` (artefakt zminifikowany z czytelnymi obszarami)

Wstawienia w czytelnym obszarze:

| Kotwica | Co wstawiono | Dlaczego |
|---|---|---|
| Po `function statusPatientId(){…}` | `function unboundRecordForm(state)` (warunki jak w ALGORITHMS) oraz `var unboundAnnounced` i `function announceUnboundForm()`. Ta druga ogłasza zmianę klucza `patientId\nname` zdarzeniem `vilda:unbound-form-changed` w mikrozadaniu. | Jedno źródło prawdy kwalifikatora dla chrome, strażnika, Dokumentów i klasycznego zapisu. Zdarzenie przemalowuje moduły, gdy zmienia się sam kwalifikator przy tym samym stanie. |
| `H(state)`, przed `if(state===i.NEW_PATIENT)return "Nowy pacjent…"` | `var unbound=unboundRecordForm(state);if(unbound)return "Formularz pacjenta "+…+"bez otwartej karty. Nie można go zapisać — wyczyść formularz albo wybierz pacjenta z listy.";` | Uczciwy tytuł zamiast „Nowy pacjent”; neutralny, bo rekord mógł zniknąć (propozycję karty daje dopiero okno szczegółów po sprawdzeniu w sejfie). |

Łatki w części zminifikowanej (każda kotwica jest w pliku dokładnie raz):

| Kotwica | Co wstawiono | Dlaczego |
|---|---|---|
| `function g(){try{n.__vildaSaveStatusState=` | `announceUnboundForm();` na początku `g()` | `g()` maluje chip po każdym przejściu stanu, więc to stałe miejsce na ogłoszenie zmiany kwalifikatora. |
| `typeof e.onPatientSaved=="function"&&e.onPatientSaved(function(t){W(t)}))}` | `,typeof e.onPatientDeleted=="function"&&e.onPatientDeleted(function(){scheduleSharedStatusReconcile()})` przed zamknięciem `)}` | Po usunięciu otwartej karty status przelicza się ze wspólnej referencji. Bez tego zostawało „Zapisano”. |
| `getState:function(){return s},` | `getUnboundForm:function(state){return unboundRecordForm(state)},` | Publiczne API. Opcjonalny `state` pozwala strażnikowi pytać o świeżą decyzję `new_patient`, a nie o stan z opóźnionego nagłówka. |

### `vilda_chrome.js` (czytelne obszary `Ch_`/`Cm_`; łatka w zminifikowanym `de`)

| Kotwica | Co wstawiono | Dlaczego |
|---|---|---|
| `Ch_saveSource`, `return {win:win,…,caption:caption,` | `unbound:api.getUnboundForm?.()\|\|null,` przed `...api.getSavedVisitPresentation?.(visit)` | Źródło stanu niesie kwalifikator. |
| `Ch_refreshSaveState`, `var statusSource=…` i po `if(state==="saved"&&statusSource?.draft)state="draft";` | `statusSource` bierze kwalifikator z prezentacji powłoki (`presentation.unbound`, tylko nazwa) albo ze źródła; `if(state==="new"&&statusSource?.unbound)state="unbound";` oraz `labels.unbound:"Formularz bez karty"`, nagłówek `header&&state==="unbound"?"Bez karty"`, `aria-label` nagłówka = tytuł | Stan prezentacji `unbound` istnieje tylko w chrome. Wskaźnik i decyzje zostają `new_patient`. Błąd i stan wczytywania mają pierwszeństwo. |
| `var de={…,new_patient:{…},` (zminifikowane) | `unbound:{c1:"#b45309",c2:"#f59e0b",heroBg:"linear-gradient(135deg, rgba(245,158,11,0.16), rgba(180,83,9,0.05))",icon:…}` (karta przekreślona) | Paleta okna szczegółów: kolory statusu „Niezapisane zmiany”, nowa ikona. |
| `Ch_paintVisitDetail`, obiekt `descriptions` | `unbound:"W formularzu są dane pacjenta…"` oraz usunięcie `[data-vilda-open-unbound-card]`, gdy stan nie jest `unbound` albo `__vildaPatientId` przycisku różni się od pacjenta kwalifikatora | Opis stanu. Propozycja karty znika, gdy formularz przestaje być „bez karty” albo dotyczy już innego pacjenta. |
| Między `Cm_clearReopenContext` a `Cm_clearReopen` | `function Cm_clearUnboundContext()` i `function Cm_clearUnbound(context,opener)` | Kontekst „Wyczyść” dla Startu bez widocznego formularza. Funkcje leżą w wycinku `Cm_clearDisplayed`…`Cm_menuItem`, który wykonuje `chip-karta-pacjenta.test.mjs`. |
| `Cm_clearCurrent`, po linii `Cm_clearReopenContext` | `if(!context&&!patientOnly){var unbound=Cm_clearUnboundContext();if(unbound)return Cm_clearUnbound(unbound,opener)}` | Kolejność: bieżący formularz → ponowne otwarcie karty (P-WYCZYSC-START) → formularz bez karty. |
| `Cm_refreshClear` | `available` obejmuje kontekst bez karty. Etykiety „Wyczyść formularz” (menu i `[data-docpro-clear-label]`). Tytuł „Wyczyść formularz pacjenta {imię} (karta pacjenta nie jest otwarta)”. | Uczciwy opis akcji. |
| Koniec `it()` (po ustawieniu fokusu); `}function te(){` rozdzielone | Wywołanie `Ch_offerUnboundCard();`. Funkcje `Ch_offerUnboundCard()` i `Cm_openUnboundCard(patientId,opener)` stoją między `it()` a `te()`. | Propozycja karty po potwierdzeniu rekordu w sejfie, z kontrolą sekwencji, tokenu sesji, źródła i braku otwartej karty. Kliknięcie sprawdza wszystko jeszcze raz (`same()` i ponowne `getPatient`); inaczej usuwa propozycję i pokazuje „Tej karty pacjenta nie ma już w kartotece albo formularz się zmienił.” `Ch_watchUnboundOffer(vault)` (raz na sejf, `WeakSet`) zdejmuje propozycję po `onPatientDeleted`, gdy rekordu już nie ma. Funkcje leżą w wycinku `it`…`te` testu chipa. |

Wszystkie nowe napisy w `vilda_chrome.js` są zapisane jako `\uXXXX`, bo plik musi zostać czystym ASCII (`tests/unit/higiena-edytora-notatki.test.mjs`, „pliki bramki zostają czystym ASCII”).

### `vilda_chrome.css`

| Kotwica | Co wstawiono | Dlaczego |
|---|---|---|
| Po regule `…[data-save-state=new]` (`background:#fff4df; color:#8b5d10`) | `.vilda-header-menu :is(.chrome-menu-save-status,.chrome-header-save-status)[data-save-state=unbound]{background:#fff4df!important;color:#8b5d10!important}` | Kolor statusu „Bez karty”: ten sam stonowany bursztyn co „Niezapisane zmiany” / „Nowy pacjent”. Nie fiolet. |

### `vilda_unsaved_guard.js` (czytelny)

| Kotwica | Co wstawiono | Dlaczego |
|---|---|---|
| Przed `function VildaGuardDecisionCurrent` | `function VildaGuardUnboundForm()`: `L().getUnboundForm("new_patient")` w try/catch | Kwalifikator świeżej decyzji. |
| `VildaGuardRunDecision`, przed `var saveBlocked` | `var unbound = isNew && !rapid && !clcrPending ? VildaGuardUnboundForm() : null;` plus nadpisanie `copy` (`variant:"dirty"`, `primary:""`, „Odrzuć formularz i wyczyść/wczytaj”) | Brak zapisu = brak duplikatu. `k()` i pozostałe powody bez zmian. |
| `var who = isNew ? …` | Gałąź dla `unbound`: „W formularzu: {imię} (bez otwartej karty)” | Uczciwa linia kontekstu. |
| Ikona nagłówka okna | `isNew && !unbound ? "＋" : "✎"` | Formularz bez karty to nie nowy pacjent. |

### `vilda_patient_documents.js` (czytelny)

| Kotwica | Co wstawiono | Dlaczego |
|---|---|---|
| Przed `function sameOwner(a, b)` | `function unboundForm()` (try/catch wokół `w.VildaSaveStatusIndicator.getUnboundForm()`) | — |
| `readiness()`, po gałęzi `visibleContext() === 'separate'`, **przed** `!(current = owner())` | `else if (unboundForm()) { reason = 'Dokumenty wymagają otwartej karty pacjenta.'; phase = 'unavailable'; }` | Przed kontrolą właściciela, bo `VildaPanelPacjent.wlasciciel()` może dalej wskazywać kartę, której już nie ma. |
| Po `d.addEventListener('vilda:professional-summary-updated', publish);` | Słuchacz `vilda:unbound-form-changed` → `invalidate()` dla nieaktualnego otwartego okna albo `publish()` | Powłoka (`Dpd_mirror`) dostaje nowy stan bez innego zdarzenia. |

### `custom-fixes.js` (artefakt zminifikowany, czytelny obszar bramki zapisu `a()`)

| Kotwica | Co wstawiono | Dlaczego |
|---|---|---|
| Między `else if(w && window.__VILDA_HOME_GABINET_PREVIEW__===true && …)d=…;` a `// DOB and intake are restored asynchronously.` | `if(!d)try{var Bfb=window.VildaSaveStatusIndicator?.getUnboundForm?.();if(Bfb)d="Formularz pacjenta…nie ma otwartej karty, więc nie można go zapisać. Wyczyść formularz albo wybierz pacjenta z listy."}catch{}` | Klasyczny zapis formularza bez karty utworzyłby duplikat pacjenta. |
| Po `document.addEventListener("vilda:dob-restored",a);` | `document.addEventListener("vilda:unbound-form-changed",a);` | Bramka przelicza się przy zmianie kwalifikatora. |

W `unboundRecordForm` po przeglądzie doszedł warunek ponowienia A13: `if(data&&typeof data.hasRejectedSaveRetry==="function"&&data.hasRejectedSaveRetry()===true)return null;` (po warunku anonimowego pliku JSON).

### `vilda_shell.js` (czytelny)

| Kotwica | Co wstawiono | Dlaczego |
|---|---|---|
| `Sp_begin`, po `var visibleState=…` | `var unboundForm=…api.getUnboundForm(visibleState)…` i w `next` pole `unbound:unboundForm?Object.freeze({name:…}):null` | Trasa bez formularza i ładujący się panel mówią dalej „Bez karty”. Z formularza przechodzi tylko imię i nazwisko (już obecne w tytule widoku). |
| `Sp_presentation`, po `var result={…}` | `if(result.state==="new_patient"&&view.unbound)result.unbound=view.unbound;` | Chrome czyta kwalifikator z prezentacji. |

### `vilda_data_import_export.js` (artefakt zminifikowany z czytelnymi obszarami)

| Kotwica | Co wstawiono | Dlaczego |
|---|---|---|
| API, po `isCurrentAnonymousFile:function(){…},` | `hasRejectedSaveRetry:function(){return !!(Bzu_odm&&Bzu_odm.lld&&Bzu_odm.lld===r.lastLoadedData&&!(Bzu_odm.y&&!Bzu_odm.tenSam))},` | Po odmowie A13 (karta usunięta albo scalona z kartą o tej samej tożsamości) formularz ma zaprojektowaną trasę ponowienia; kwalifikator jej nie blokuje. |
| `We()` (`updateSaveBtnVisibility`), po `const action=getHomeVisitSaveAction();if(action)n=!action.reason;` | `try{if(n&&r.VildaSaveStatusIndicator?.getUnboundForm?.())n=false}catch{}` | Druga funkcja malująca przycisk zapisu nie odblokowuje go po edycji pola. |
| Gałąź udanego własnego zapisu, po `r.lastLoadedData=JSON.parse(JSON.stringify(a));` | `homeFileRestorePresentation(false);` | Plik JSON zapisany jako karta przestaje być „niezależnym plikiem” we wszystkich ramkach karty przeglądarki (`vildaHomeIndependentFileRestore`). |

## Łatka P-KARTA-Z-MENU — przycisk karty pacjenta w menu na innym panelu powłoki: karta wczytuje się raz (`vilda_shell.js` 99 → 100, `vilda_home_gabinet.js` 38 → 39, 2026-12-03)

Przycisk karty w menu, naciśnięty na innym panelu niż Start, woła `VildaShell.openPatientCardInStart(id)`. Gabinet
czytał wtedy z sejfu drugi raz wizytę pacjenta, którego karta była już otwarta na Start. `vilda_home_gabinet.js` jest
czytelny i zmienia się wprost: `openPatient` przyjmuje `options.keepOpenChart` i pomija odczyt przeglądanej wizyty
tylko dla otwartej karty tego samego pacjenta (warunek i granice: `docs/clinical/ALGORITHMS.md`, P-KARTA-Z-MENU).

### `vilda_shell.js` (czytelny)

| Kotwica | Co wstawiono | Dlaczego |
|---|---|---|
| `function Ht(id,options)`, obiekt opcji `Sn_homePatient("card",id,{intent:"browse",…,sourceWindow:options?.sourceWindow` | `,keepOpenChart:true` (i komentarz P-KARTA-Z-MENU nad wywołaniem) | Tylko prośba „otwórz kartę” może zachować otwartą kartę. Wybór z Bazy (`openHomePatient`) jej nie niesie. |
| `Sn_homePatient` → `arrive()`, opcje `win.VildaHomeGabinet.openPatient(id,{…,focusNoteId:options.focusNoteId,` | `keepOpenChart:options.keepOpenChart===true,` | Przekazuje prośbę do Gabinetu; o pominięciu odczytu decyduje Gabinet. |

Testy: `tests/e2e/karta-z-menu.spec.mjs`, `tests/e2e/karta-z-menu-mobile.spec.mjs`,
`tests/unit/powloka-intencja-historia.test.mjs`.

### Przypisanie rekordu kartoteki w chronionym magazynie

`runtime/patient-record-v1/workspace-source-codec.mjs` przekazuje do szyfrowania i odczytu rodzaj rekordu oraz identyfikatory jego karty i wersji. Źródłem tych identyfikatorów jest wiersz magazynu. Kodek stosuje ten sam kontrakt przy odtwarzaniu migawki z kosza i przy odczycie wskazanego przez nią cienia. Identyfikator wizyty ma odrębny rodzaj rekordu. `runtime/patient-record-v1/workspace-native-adapter.mjs` przekazuje identyfikator pacjenta i dokumentu również przy operacjach na notatkach. Rewizja profilu `prf-*` podlega sprawdzeniu przypisania podczas odczytu i przenoszenia. Przy ponownym zaszyfrowaniu wskazanie cienia otrzymuje nowy IV, a identyfikatory karty i migawki pozostają te same.

Przy odczycie bazy klinicznej `workspace-native-capture.mjs` sprawdza układ magazynów dla wersji 5 i 6. W wersji 6 lokalny rejestr przypisań `patientRecordHistory` znajduje się poza zakresem transakcji eksportu. Obraz kliniczny zachowuje wersję bazy, kartoteki i odnośne metadane.

Bazę dla 51 modułów stanowi wydana rodzina `0278bf7106c2`. Odpowiada jej prywatna rewizja `vilda-source@f2130f8993aa9f07de8b4ef7970b2cf23127c8dc`. `runtime/patient-record-v1/workspace-native-delta.json` zawiera sprawdzone obie strony zmian w dwóch fragmentach `client/patient-clinical-workspace-native` oraz kontrolnej fikcyjnej kartotece prywatnego zestawu. Składacz zachowuje poprawki wprowadzone do publicznego sejfu od tej prywatnej rewizji, odtwarza wskazane fragmenty i włącza kodek oraz natywny adapter pod adresem wyprowadzonym z SHA-256 całej rodziny. Dotychczasowe adresy i bajty pozostają w archiwum precache.

Sprawdzenie z publicznego repozytorium i odtworzenie wydania z jego bazy wykonują kolejno `node tools/build-patient-record-workspace.mjs` oraz `node tools/build-patient-record-workspace.mjs --write`. `npm run test:repo` obejmuje pierwszą kontrolę. Po zmianie dowolnych bajtów sejfu zastosuj zwykłą procedurę odświeżenia `runtime/clinical-workspace-v1/manifest.json` na `audyt`.

Do odtworzenia źródeł prywatnych przygotuj odrębny katalog roboczy na wskazanej rewizji. Przykład zakłada dwa sąsiednie repozytoria i uruchomienie z publicznego `vilda-calc`.

```sh
git -C ../vilda-source worktree add --detach ../workspace-source-replay f2130f8993aa9f07de8b4ef7970b2cf23127c8dc
node tools/build-patient-record-workspace.mjs --prepare-private ../workspace-source-replay
node tools/build-patient-record-workspace.mjs --private-source ../workspace-source-replay
```

Pierwsze wywołanie Node sprawdza poprzednie skróty i zapisuje czytelny kodek, moduł natywnego adaptera, dwa fragmenty oraz odpowiadający im fikcyjny przypadek. Drugie weryfikuje bajty prywatnego źródła, plików publikowanych i obu stron zmian fragmentów. Przy włączaniu tych źródeł do późniejszej wersji prywatnej sprawdź zachowanie `visitCipher` i bieżące haki w publicznym manifeście.

## Łatka P-GH-USUNIECIE-SPOZYCIE — DocPro: zapis nowej wizyty po usunięciu punktu terapii GH (`vilda_data_import_export.js` 140 → 141, 2026-12-04)

Opis działania i przyczyny: `docs/clinical/ALGORITHMS.md`, wpis P-GH-USUNIECIE-SPOZYCIE. Zmiana wyłącznie w czytelnym
obszarze zapisu wizyty z DocPro; zminifikowana część pliku bez zmian. Każde wstawienie ma komentarz
`P-GH-USUNIECIE-SPOZYCIE`.

### `vilda_data_import_export.js` (artefakt zminifikowany z czytelnymi obszarami)

| Kotwica | Co wstawiono lub zmieniono | Dlaczego |
|---|---|---|
| Przed `function retainIntakeObservations(` | `function removedGhPointMeasurements(source,lists)` — pomiary [miesiące, wzrost, masa] punktów `source.ghTherapyPoints`, których identyfikatora nie ma na żadnej liście z `lists`; nie-tablica na liście → `[]` | Historia spożycia Startu po usunięciu punktu nie ma jego lustra, a historia odtworzona w DocPro je ma. |
| `retainIntakeObservations(calculated,source)` | Trzeci argument `removedGhPoints=[]`. Wiersz bez adnotacji o wartościach usuniętego punktu dopasowywany na końcu; bez odpowiednika zużywa jeden usunięty punkt zamiast zwracać `null` | Bez usuniętego punktu działanie jak dotąd; wiersze z adnotacjami (#1120) nadal muszą mieć odpowiednik. |
| `function docProIntakeForVisit(visit,user,flush,carried)` | Piąty argument `ghPoints`; wywołanie `retainIntakeObservations(history,applied,removedGhPointMeasurements(applied,[ghPoints,home.ghTherapyPoints]))` | Punkt jest usunięty, gdy nie ma go ani na liście zapisu DocPro, ani na liście Startu. |
| `applyDocProVisitIntake`, `prepareWorkingVisitIntake` | Przekazują listę punktów zapisu (`payload.ghTherapyPoints`, `r.ghTherapyPoints`) | Ta sama lista, która trafia do wiersza wizyty. |

Testy: `tests/e2e/gh-docpro-usuniecie-zapis-wizyty.spec.mjs`, `tests/unit/gh-usuniecie-spozycie.test.mjs`.

## Łatka P-GH-EDYCJA-LUSTRO — DocPro: edycja wizyty po zmianie punktów GH (`vilda_data_import_export.js` 141 → 142, 2026-12-04)

Opis działania i przyczyny: `docs/clinical/ALGORITHMS.md`, wpis P-GH-EDYCJA-LUSTRO. Zmiana wyłącznie w czytelnym
obszarze zapisu wizyty z DocPro, na podstawie łatki P-GH-USUNIECIE-SPOZYCIE (wyżej). Zminifikowana część pliku
i `vilda_advanced_growth.js` są bez zmian. Każde wstawienie ma komentarz `P-GH-EDYCJA-LUSTRO`.

### `vilda_data_import_export.js` (artefakt zminifikowany z czytelnymi obszarami)

| Kotwica | Co wstawiono lub zmieniono | Dlaczego |
|---|---|---|
| Po `function removedGhPointMeasurements(` | `ghPointMeasurementKey(points)` — posortowane [id, miesiące, wzrost, masa] punktów-obiektów, `null` dla nie-tablicy; `ghPointMeasurementsChanged(points,source)` — porównanie z `source.ghTherapyPoints` (brak listy = pusta) | Lustra w historii spożycia Startu zależą od tych czterech wartości punktów. |
| `docProIntakeForVisit`, wcześniejsza gałąź „pomiar bez zmian” | `const ghChanged=ghPointMeasurementsChanged(ghPoints,baseline?JSON.parse(ref.applied):source)`; warunek gałęzi zaczyna się od `!newMeasurement&&!ghChanged&&` | Po zmianie punktów edytowana wizyta bierze historię Startu drogą nowej wizyty zamiast historii odtworzonej w DocPro. |

Testy: `tests/e2e/gh-docpro-edycja-lustro-spozycia.spec.mjs`, `tests/unit/gh-edycja-lustro-spozycia.test.mjs`.

## Łatka P-GH-PUSTA-LISTA-WIZYTA — zapis wizyty utrwala pustą listę punktów GH (`vilda_data_import_export.js` 143 → 144, 2026-12-08)

Opis działania i przyczyny: `docs/clinical/ALGORITHMS.md`, wpis P-GH-PUSTA-LISTA-WIZYTA (podwpis P-GH-PUNKTY-KARTA).
Zmiana wyłącznie w czytelnym obszarze `mergeMainSessionOwnedFields` (scalanie formularza z sesją główną: rzut zapisu
wizyty `prepareNativeSaveCarry` → `projectCurrentOwnedFields` i `captureCurrentUserDataReadOnly` z `base`); zminifikowana
część pliku bez zmian. Wstawienie ma komentarz `P-GH-PUSTA-LISTA-WIZYTA`.

### `vilda_data_import_export.js` (artefakt zminifikowany z czytelnymi obszarami)

| Kotwica | Co wstawiono lub zmieniono | Dlaczego |
|---|---|---|
| `mergeMainSessionOwnedFields`, blok „Therapy monitors initialize window lists to [] …” | Na liście par lista–klucz modułu dopisana pierwsza para `["ghTherapyPoints","GH_THERAPY_POINTS"]` (obok otyłości i bisfosfonianów) | Pusta lista GH w formularzu i pusty klucz modułu to prawdziwe usunięcie: lista nie trafia do scalenia z sesją (`Et`), więc sesja nie dopełnia jej usuniętym punktem. Bez klucza modułu albo z punktami w module — dawne dopełnienie z sesji. |

```js
// mergeMainSessionOwnedFields(target, source, previous) — przed scaleniem `incoming` (kopia sesji) do `target` (formularz):
for (const [lista, klucz] of [['ghTherapyPoints', 'GH_THERAPY_POINTS'],          // P-GH-PUSTA-LISTA-WIZYTA
                              ['obesityTherapyPoints', 'OBESITY_THERAPY_POINTS'],
                              ['bisphosTherapyPoints', 'BISPHOS_THERAPY_POINTS']]) {
  const zModulu = persistence.readModuleJSON(klucz, null), wFormularzu = target[lista];
  if (Array.isArray(zModulu) && zModulu.length === 0 && Array.isArray(wFormularzu) && wFormularzu.length === 0) {
    delete incoming[lista];            // jawne usunięcie — bez dopełnienia z sesji
  }
}
```

Testy: `tests/unit/main-session-owned-sections.test.mjs` („visit-save projection of the GH list”),
`tests/e2e/home-gabinet-gh-punkty-edycja.spec.mjs` (rejestr własnych zmian, pacjent bez punktów),
`tests/e2e/gh-docpro-jedyny-punkt-wizyta.spec.mjs`.

## Łatka — zamknięcie okna Startu nie cofa nowszych wpisów powłoki (`vilda_home_dialog_history.js` 2 → 3, `vilda_home_gabinet.js` 39 → 40, `vilda_shell.js` 100 → 101, `vilda_auth_ui.js` 595 → 596, SW 1.1.689, 2026-12-04)

`vilda_home_dialog_history.js` i `vilda_home_gabinet.js` są czytelne i zmieniają się wprost. Koordynator zapamiętuje
przy otwarciu okna wpis powłoki (`shellNavId`, `shellAuthId`, `vildaNavSentinel`) i przy zamknięciu usuwa znacznik
okna w miejscu, gdy nad oknem stoi nowszy wpis powłoki. Dla pięciu okien z własną historią udostępnia `markShell()`
i `leaveOwnEntry(marker, mark)`; ich przełączenie to osobny PR. Gabinet nie przechowuje już własnego odczytu wpisu
powłoki w `clearDirectoryReturn` (reguła: `docs/clinical/ALGORITHMS.md`, „Zamknięcie okna Startu nie cofa nowszych
wpisów powłoki”).

### `vilda_shell.js` (czytelny)

| Kotwica | Co wstawiono | Dlaczego |
|---|---|---|
| Przed `var Sn_homeDirectory=null,Sn_homeReturn=null;` | `function Sn_startFormOpen(){try{return Gp_w("start")?.VildaHomePatientNative?.hasOpenInlineEditor?.()===true}catch{return false}}` | Karta w innym dokumencie pyta, czy na Starcie jest otwarte okno karty. |
| Obiekt `a.VildaShell`, po `hasHomePatientNavigation:Sn_hasHomeNavigation,` | `hasOpenStartForm:Sn_startFormOpen,` | Publiczne pytanie dla `vilda_auth_ui.js`; nie zmienia stanu. |

### `vilda_auth_ui.js` (artefakt zminifikowany z czytelnymi obszarami)

| Kotwica | Co wstawiono | Dlaczego |
|---|---|---|
| Przed `if (homePatientRoute()) {` z przyciskiem „Otwórz przegląd pacjenta” | `var HomeFormNotice=null;` i w gałęzi `HomeFormNotice=e("p",{class:"vilda-auth-banner vilda-patient-home-form-notice",role:"status"});HomeFormNotice.hidden=true;` | Komunikat przy przyciskach karty. |
| `onclick` przycisku „Otwórz przegląd pacjenta” | `homeStartFormBlocked(HomeFormNotice,"antro")\|\|` przed `openPatientInHome(t,"browse","antro")` | Przy otwartym oknie Startu przycisk pokazuje komunikat zamiast otwierać przegląd. |
| `onclick` przycisku „Historia wizyt” | `homeStartFormBlocked(HomeFormNotice,'visits')\|\|` przed `openPatientInHome(t,'browse','visits')` | Jak wyżej, z tekstem „…historię wizyt.”. |
| Lista dzieci `Cs`, po `CarePatientHost,` | `HomeFormNotice,` | Komunikat stoi bezpośrednio nad przyciskami. |
| Przed `function capturePatientDirectoryReturn()` | `function homeStartFormOpen(route)` i `function homeStartFormBlocked(notice, section)` | Pyta `hasOpenStartForm()` gospodarza Startu, a nie samego Gabinetu w tej samej ramce. |

Warstwę bieżącą łańcucha dowodowego odtwarza `node tools/clinical-audit-auth-delta.mjs --write`.

Testy: `tests/unit/home-dialog-history.test.mjs`, `tests/e2e/historia-okien-startu.spec.mjs`,
`tests/e2e/historia-okien-startu-mobile.spec.mjs`.

## Wersja źródła nowej wizyty Gabinetu dla bramy P14 (P-BRAMA-MIESIAC, W1, 2026-12-05)

Pierwszy zapis nowej wizyty Gabinetu podaje sejfowi wersję rekordu, z której otwarto formularz. Sejf pomija porównanie
treści P14 tylko wtedy, gdy głowa rekordu jest wciąż dokładnie tą wersją. Reguła i przypadki:
`docs/clinical/ALGORITHMS.md`, „Aktualizacja 2026-12-05 — kolejna nowa wizyta Gabinetu bez fałszywego okna…”. Raport:
`docs/AUDYT-BRAMA-P14-MIESIAC.md`.

### `vilda_vault.js` (artefakt zminifikowany, poza blokiem natywnym)

| Kotwica | Co zmieniono | Dlaczego |
|---|---|---|
| W `Bpz_sekcja`, po `Bc0=await hr(s)`: `let Bc1=null;if(!i&&n.baselinePayload&&…)Bc1=await Bb6(` | Komentarz `P-BRAMA-MIESIAC`, stała `Bgz_glowaZrodlem` (głowa `Bc0` ma `snapshotId`, `rev` i `updatedAtISO` z `n.zrodloWizyty`) i warunek `!Bgz_glowaZrodlem` przed `Bb6` | Gdy nikt nie zapisał głowy od otwarcia formularza, różnica treści jest zmianą tego formularza. Każda inna głowa idzie do porównania jak dotąd. |

Zmianę niesie publiczna warstwa `tests/fixtures/brama-zrodlo-wizyty-source-delta.json`:

- jedna podmiana bajtów (`offset`, `before`, `after`);
- `baseSHA256` to sejf z `audyt` ca8bddcb, `integratedSHA256` to sejf po zmianie.

Warstwa jest ostatnią pozycją listy `revisions` w `tools/sync-import-source-delta.mjs`. Dlatego
`priorSyncImportSource` i `tools/check_clinical_workspace_boundary.mjs` zdejmują ją przed swoimi kontrolami.
Warstwa ma spełniać dwa warunki:

- warstwa nałożona na obraz z `record-binding-source-delta.json` daje opublikowany sejf;
- blok natywny się nie zmienia.

Po zmianie warstwy uruchom `node tools/update-clinical-workspace-base.mjs --write`. Przelicza ono `baseVaultSHA256`
i `publicVaultSHA256` w `runtime/clinical-workspace-v1/manifest.json`. Kontrola: `npm run test:repo`.

### Pliki czytelne

| Plik i kotwica | Co dodano | Dlaczego |
|---|---|---|
| `vilda_home_encounter.js`: `rememberEncounter`, wznowienie i `loadVisit` | `baseUpdatedAtISO` w zakresie pracy i `sourceUpdatedAtISO` w zapamiętanej otwartej wizycie | Chwila zmiany wersji źródła przeżywa F5. |
| `vilda_home_encounter.js`: przed `getVisitBisphosBaseline` | `sourceVersion(payload)`, eksportowane w `VildaHomeEncounter` | Wersja źródła wyłącznie dla pierwszego zapisu nowej wizyty, poza trybem historycznym. |
| `vilda_ui_intents.js`: normalizacja otwartej wizyty | opcjonalne `sourceUpdatedAtISO` | Starszy szkic bez pola daje `null`, a pusty napis jest odrzucany. |
| `vilda_data_import_export.js`: `saveUserData`, po `Be3&&(Be4.patientId=Be3);` | `Be4.zrodloWizyty` z `homeEncounter.sourceVersion(a)`, tylko poza poprawką wizyty i dla tego samego pacjenta | Przekazanie wersji do `VildaVault.savePatient`. |

Testy:

- `tests/unit/karta-pacjenta-zapis-z-kalkulatora.test.mjs`;
- `tests/unit/home-encounter-resume.test.mjs`;
- `tests/unit/ui-intents.test.mjs`;
- `tests/e2e/brama-p14-miesiac-wieku.spec.mjs`;
- `tests/e2e/visit-identity.spec.mjs`.

## Parowanie QR w bieżącym kliencie Pages

Punktem odniesienia jest publiczny commit `71b2435e411bce8c77dea60e3f53e60afbc02d46` gałęzi `audyt`. Warstwa `tests/fixtures/qr-pairing-source-delta.json` zawiera dosłowne podmiany UTF-8 i skróty SHA-256 obu wersji sejfu i ustawień. Łańcuch w `tools/sync-import-source-delta.mjs` odtwarza pliki w obu kierunkach.

| Plik | Miejsce i zakres zmiany |
|---|---|
| `vilda_vault.js` | `QrPairingCancel`, `QrContinuityInitiate` i zakończenie odbioru w `QrContinuityDecrypt`. Klient rozróżnia odebraną przesyłkę, anulowanie i upływ terminu. Rozpoczęcie nowej próby lub opuszczenie strony usuwa lokalny klucz poprzedniej próby i wysyła żądanie jej zakończenia. |
| `inline_ustawienia_04.js` | `reviewQr` oraz obsługa kamery i zdjęć w ustawieniach. Wynik poprzedniego odczytu zdjęcia lub kamery nie zastąpi aktualnie przeglądanego kodu. |
| `vilda_auth_ui.js` | Widok logowania QR `Wa` wiąże oczekujący odczyt z otwartym oknem. Osobny generator `node tools/clinical-audit-auth-delta.mjs --write` odtwarza aktualną warstwę tego pliku również po aktualizacji numerów zasobów. |

Po zmianie sejfu `node tools/update-clinical-workspace-base.mjs --write` przelicza jego publiczną bazę w `runtime/clinical-workspace-v1/manifest.json`. Polecenie `node tools/check_clinical_workspace_boundary.mjs` odtwarza natywny fragment i sprawdza jego moduły. Ustawienia oraz widok logowania weryfikują odpowiednio `node tools/check_clinical_workspace_backup_boundary.mjs` i `node tools/clinical-audit-auth-delta.mjs`.

## Automatyczna synchronizacja kartoteki osobistej V4

Punktem odniesienia jest publiczne wydanie `c4618dbba96c1281bee1185855dd224c7bee4443`.
Warstwa `tests/fixtures/sync-cadence-source-delta.json` zawiera podmiany bajtów UTF-8
w pięciu plikach. `vilda_sync_integration.js` planuje zapis i sprawdzanie zmian,
`vilda_sync.js` rozpoznaje operacje osobistego sejfu V4, `vilda_epoch_sync.js`
ponownie sprawdza aktualność zaplanowanego odczytu, a `vilda_chrome.js` wiąże
potwierdzenie serwera z konkretną wysyłką i rewizją danych.
W `inline_ustawienia_04.js` status połączonego konta bez daty informuje o połączeniu z serwerem.

Pełne obrazy można odtworzyć bez sieci z lokalnej historii Git. Dla każdego pliku
wejściem do `transformSource` z `tools/source-byte-delta.mjs` jest treść z
`git show c4618dbb:<plik>`, kierunek `false` i wpis tego pliku z warstwy.
Funkcja weryfikuje SHA-256 wejścia i wyniku. Kierunek `true` odtwarza poprzednie
wydanie. Granicę obu transportów sprawdza `node tools/check_clinical_workspace_sync_boundary.mjs`.

### Ponowienie odczytu po zmianie wersji pełnej kopii

Warstwa `tests/fixtures/sync-newer-snapshot-source-delta.json` opisuje zmiany
`vilda_sync.js` od wydania `b4f2a307`. Odtwarza się ją w obu kierunkach z kontrolą
SHA-256, jak w sekcji powyżej.

Przed scaleniem `Bpw_pull` ma jedno wspólne ponowienie odczytu. Jeśli zmienił się ETag
w odpowiedzi na `/status` albo `/blob`, `LegacyPullChanged` wymaga świeżego potwierdzenia
wyższej rewizji tego samego slotu, zgodnego ETagu i dla pobranych bajtów zgodnego SHA-256.
Czytnik odrzuca tę odpowiedź i powtarza pobranie z kontrolą sesji i slotu. Testy obejmują
też przerwanie po zmianie konta, sprzecznej odpowiedzi i drugiej zmianie wersji.
Archiwum i migracja zachowują dotychczasowe warunki odczytu.

### Pierwszy import dziennika i podgląd kopii chronionej kartoteki

Źródłem rodziny `de2941385723` jest `vildaclinic/vilda-source` w rewizji
`ca8c264ef2b353a21a868758f7418fd04b93a960`. Składacz bierze opublikowany adapter,
przypisania rekordów i bazę sejfu z `vilda-calc@f4bbb0d1a97d05c11aa1cc991fb229a6e3a2a70f`.
W katalogu zawierającym osobne checkouty tych dwóch rewizji odtwórz wydanie na kopii bazy.

```sh
mkdir odtworzony-runtime
git -C vilda-calc archive HEAD | tar -x -C odtworzony-runtime
(cd vilda-source && npm ci)
node vilda-source/tools/build-clinical-workspace-runtime.mjs --public-base vilda-calc --output odtworzony-runtime
node vilda-source/tools/build-clinical-workspace-runtime.mjs --public-base vilda-calc --output odtworzony-runtime --check
```

Do publicznego PR wchodzą nowy katalog z pakietem precache, manifest, adres rodziny w sejfie
i konfiguracja precache workera. `tests/fixtures/workspace-recovery-source-delta.json` odtwarza
pełne bajty sejfu po zmianie jedynego adresu importu. Nad tym obrazem leży warstwa uprawnień
edytora szablonów Notatnika (`tools/notebook-vault-delta.mjs`, poza fragmentem natywnym), więc
opublikowany sejf powstaje z obu warstw po kolei. Od 2026-12-08 między nimi leży jeszcze warstwa
`przypomnienia-nieczytelna-kartoteka-source-delta.json` (opis w sekcji „Przypomnienia przy
nieczytelnej kartotece jednego pacjenta”). `node tools/build-patient-record-workspace.mjs`
weryfikuje teraz historyczną rodzinę `4e66d55ea4b2` i jej dokładny fragment sejfu.
`node tools/check_clinical_workspace_boundary.mjs` sprawdza bajty wszystkich 51 modułów bieżących,
304 historycznych, archiwum i bazę sejfu. Archiwum kliniczne w formacie 2 zawiera treść
dla pierwszego wystąpienia każdego SHA-256. Dalsze adresy o tym samym skrócie wskazują
te bajty przez pole `source: null`. Worker sprawdza skrót całego pakietu, każdy adres oraz
skrót pełnej treści, zanim zapisze którykolwiek moduł. Dotychczasowe wydania pobierają
swoje przypięte archiwa w formacie 1. Wersje nadaje `npm run podbij-wersje` względem `origin/audyt`.

## Przypomnienia przy nieczytelnej kartotece jednego pacjenta (P-PRZYPOMNIENIA-STAN, 2026-12-08, decyzja właściciela z 2026-12-07)

Opis działania, przypadki i walidacja: `docs/clinical/ALGORITHMS.md`, P-PRZYPOMNIENIA-STAN,
„Aktualizacja 2026-12-08 — nieczytelna kartoteka jednego pacjenta”. Wersje: `vilda_vault.js` 315,
`vilda_auth_ui.js` 599, `vilda_home_gabinet_start.js` 21, `vilda_home_reminders.css` 5, SW 1.1.704.

### `vilda_vault.js` (artefakt zminifikowany, poza blokiem natywnym)

Zmienia się wyłącznie czytelna funkcja `CalendarReadContext` (`VildaVault.createCalendarReader`).
Blok `BEGIN/END VILDA CLINICAL WORKSPACE NATIVE V1`, `Mo`, `_o`, natywny `readerFactory` i dawne
publiczne API zostają bajt w bajt.

| Kotwica w `CalendarReadContext` | Co zmieniono | Dlaczego |
|---|---|---|
| po `let disposed = false;` | stała `reportUnreadable` (opcja `reportUnreadablePatients === true`) i zbiór `unreadable` | Nowe zachowanie włącza tylko jawna opcja; dzwonek i Terminarz jej nie przekazują. |
| `const header = await PatientRecordOpenHeader(record);` w `context.patient` | `try/catch`: przy opcji i kodzie `PATIENT_RECORD_INVALID` albo `PATIENT_RECORD_UNBOUND` najpierw `assertCurrent()`, potem pacjent trafia do `unreadable`, a wynik to `null` | `null` traktują `Mo`, `_o` i `PatientPortableNamedRows` jak pacjenta usuniętego. Inne błędy i utrata sesji nadal kończą odczyt. |
| przed `assertCurrent(); return Object.freeze({` | funkcja `scoped()`: opakowanie `read.patient` liczące pominiętych w jednym wywołaniu i `done(rows)`, które po `copy(rows)` dodaje nieenumerowalne, zamrożone `unreadablePatientIds` | Natywne `Mo` i `PatientPortableNamedRows` pytają o nazwę przez `read.patient`, więc opakowanie widzi oba źródła. Bez opcji `scoped()` zwraca dotychczasowe `context` i `copy`. |
| `listPatientNotesInRange`, `listPatientNotesDueByDate` | `Mo(start, end, call.read)` / `_o(day, call.read)` i `call.done(rows)` | Liczba pominiętych jest liczona na wywołanie, nie na czytnik. |

Zmianę niesie publiczna warstwa `tests/fixtures/przypomnienia-nieczytelna-kartoteka-source-delta.json`:

- pięć podmian bajtów (`offset`, `before`, `after`); przesunięcia są liczone w **bajtach UTF-8 obrazu sprzed
  Notatnika**, a nie w pliku wdrożonym (fragment Notatnika jest wstawiony wcześniej w pliku);
- `baseSHA256` = `e7e32982…f0f5` (obraz z `workspace-recovery-source-delta.json`),
  `integratedSHA256` = `20ae52fe…2167`.

Warstwa jest ostatnią pozycją listy `revisions` w `tools/sync-import-source-delta.mjs`, więc
`priorSyncImportSource`, `reviewedSyncImportBase` i `tools/check_clinical_workspace_boundary.mjs` zdejmują ją
przed swoimi kontrolami. Nad nią leży warstwa Notatnika: `tools/notebook-vault-delta.mjs` ma nowe
`base` (= `integratedSHA256` tej warstwy) i `integrated` (= opublikowany sejf). Odtworzenie:

```sh
node tools/notebook-vault-delta.mjs              # sprawdza odwracalność warstwy Notatnika
node tools/update-clinical-workspace-base.mjs --write
npm run test:repo
```

`tools/update-clinical-workspace-base.mjs --write` przelicza `baseVaultSHA256` i `publicVaultSHA256` w
`runtime/clinical-workspace-v1/manifest.json`. `fragmentSHA256`, `sourceFragmentSHA256`,
`moduleTreeSHA256` i `nativeIntegrationBaseVaultSHA256` się nie zmieniają; `vilda-source` nie wymaga
przebudowy, ale przy następnej pracy w nim trzeba wziąć nową bazę sejfu z manifestu na `audyt`.
Warstwa nałożona na obraz z `workspace-recovery-source-delta.json` daje obraz pod Notatnikiem, wszystkie podmiany
leżą wewnątrz `CalendarReadContext`, a blok natywny się nie zmienia.

### Pliki z czytelnymi blokami

| Plik i kotwica | Co dodano | Dlaczego |
|---|---|---|
| `vilda_auth_ui.js`, `Br` (odczyt karty przypomnień) | `reportUnreadablePatients: true` przy `createCalendarReader`; `remBadgeRecover()` tylko po pełnym odczycie | Częściowy odczyt nie może przywrócić dzwonka, którego ścisły odczyt znów by się nie udał. |
| `vilda_auth_ui.js`, `remB22Inline` | liczba pominiętych przekazywana do widoku (`setUnreadablePatients`) przed `setGroups`; karta pacjenta liczy tylko własną kartotekę; `Tr(...)` tylko po pełnym odczycie | Bez pętli pingów „recount” między dokumentami i bez częściowego licznika w dzwonku. |
| `vilda_auth_ui.js`, `remB22Create` (`unreadableNotice`, `render`, kontroler `setUnreadablePatients`) i `remUnreadableText` | jeden wielokrotnie używany `p.vb22-error[role=status][data-reminders-unreadable]` nad wpisami zakładki „Do wykonania”; tekst pustej listy pomijany, gdy są pominięci pacjenci; liczba i rzeczownik połączone U+00A0 | Zdanie zamiast błędu całej listy. Klasa `vb22-error` ma istniejący styl i przechodzi do prezentacji domowej. |
| `vilda_auth_ui.js`, `remB22Create`, `HomeRemindersUpdate` | `total: null` dla prezentacji domowej, gdy w zakładce „Do wykonania” nie ma czytelnych wpisów, a są pominięci pacjenci | Licznik w nagłówku karty jest wtedy pusty jak po błędzie odczytu; „0” obok zdania czytałoby się jak „nic do zrobienia”. |
| `vilda_home_gabinet_start.js`, `unreadableCount`, `unreadableText`, `renderRelated`, `readOffice`, `scheduleRead` | opcja czytnika; `p.vgs-empty[data-unreadable-patients]` pod podglądem przypomnień albo zamiast pustej listy (liczba i rzeczownik połączone U+00A0); „Dzisiejsze wizyty” z pominiętym pacjentem dalej pokazują błąd odczytu | Start Gabinetu jest jedyną listą przypomnień całego konta w zwykłym wejściu. |
| `vilda_home_reminders.css`, po regule `.vhome-reminders-empty` karty pacjenta | `#vhomePatientRemindersSlot p.vb22-error[data-reminders-unreadable] { margin-inline: var(--vhr-overview-pad); }` | Zdanie na karcie pacjenta ma te same wcięcia boczne co wpisy (`.vhome-reminders-entry`) i treść nagłówka; inne komunikaty `vb22-error` się nie zmieniają. |

`vilda_chrome.js` (dzwonek) i `vilda_terminarz.js` zostają bez zmian treści; `vilda_chrome.js` i
`vilda_session_bridge.js` zmieniają tylko wstrzykiwane `?v=`. Warstwę bieżącą `vilda_auth_ui.js`
odtwarza `node tools/clinical-audit-auth-delta.mjs --write`, a pakiet precache wizyt (zawiera Start
Gabinetu i `vilda_home_reminders.css`) — `node tools/build-visit-ui-precache.mjs --write`, oba po `npm run podbij-wersje`.
Archiwum pośrednie zbudowane na tej gałęzi przed poprawką CSS nie było opublikowane, więc nie trafia do
`historicalPacks`; tam przechodzi tylko archiwum z `origin/audyt` (`precache-5114623e47c1.json`).

## Łatka P-WYJSCIE-W-APLIKACJI — „Wychodzę” w DocPro zostaje w aplikacji (`vilda_professional_module.js` 16 → 17, 2026-12-05, decyzja właściciela)

Opis działania i walidacja: `docs/clinical/ALGORITHMS.md`, „„Wychodzę” w DocPro i ikony stron zostają w aplikacji” (P-WYJSCIE-W-APLIKACJI). W artefakcie zmienia się jeden dokładny ciąg: obsługa przycisku `#professionalExitBtn` w oknie potwierdzenia (`$e`).

```js
// vilda_professional_module.js
//    było:  function f(){l();try{window.location.href="/"}catch{window.location.pathname="/"}}
//    jest:  function f(){/* P-WYJSCIE-W-APLIKACJI … */var h=null,s=null;try{var w=window.parent;w&&w!==window&&w.VildaShell&&typeof w.VildaShell.navigate=="function"&&(h=w,s=w.VildaShell)}catch{h=null,s=null}if(s){try{s.navigate("start",String(h.location.hash||"")!=="#/start");return}catch{}try{h.location.hash="/start"}catch{}return}l();try{window.location.href="index.html"}catch{}}
```

Nazwy z artefaktu: `l` — chowa okno potwierdzenia i zdejmuje nasłuchy przycisków, `f` — „Wychodzę”, `c` — „Potwierdzam”. Wywołanie `navigate("start", push)` jest tym samym, którego używa marka w `vilda_chrome.js`.

**Granice.** „Potwierdzam”, zapis daty potwierdzenia i warunek 30 dni bez zmian. W panelu powłoki okno potwierdzenia zostaje otwarte (bez `l()`), więc po powrocie do DocPro aplikacja pyta ponownie, a panel nie opuszcza swojego dokumentu. Przypina to `tests/unit/sciezki-wzgledne.test.mjs` i `tests/e2e/docpro-wychodze.spec.mjs`.

## Łatka P-BLOKADA-POWLOKI — blokada w powłoce zostawia kartę w app.html (`vilda_auth_ui.js` 597 → 598, 2026-12-03, decyzja właściciela)

Opis działania i walidacja: `docs/clinical/ALGORITHMS.md`, „Blokada w powłoce zostawia kartę w app.html”. Czytelny blok wstawiony wprost do artefaktu, bez ponownej minifikacji; w części zminifikowanej `vilda_auth_ui.js` zmienia się jeden dokładny ciąg.

```js
// vilda_auth_ui.js — czytelny blok między komentarzem nad „function vildaEndTabSession(reason){” a tą funkcją
function vildaShellHostDocument() { /* dokument główny (i.top === i) z API powłoki (i.VildaShell) albo z klasą
  vilda-shell-host na <html> (app.html dodaje ją synchronicznie w <head>); każdy dostęp w try/catch → false */ }
function vildaReloadShellAtStart(location) { /* i.history.replaceState(null, "", pathname + search + "#/start")
  (błąd pomijany), potem location.reload() — sama zmiana kotwicy nie tworzy nowego dokumentu */ }

// vilda_auth_ui.js, część zminifikowana — dokładny ciąg w nasłuchu onLock w Ei, występuje raz:
//    było:  if(a==="manual"||a==="idle"){var r=i.location;if(r&&r.pathname&&!r.pathname.endsWith("index.html")&&r.pathname!=="/"){r.replace("index.html");return}}
//    jest:  if(a==="manual"||a==="idle"){var r=i.location;if(vildaShellHostDocument()){vildaReloadShellAtStart(r);return}if(r&&r.pathname&&!r.pathname.endsWith("index.html")&&r.pathname!=="/"){r.replace("index.html");return}}
```

Nazwy z artefaktu użyte w nowym kodzie: `i` — okno, `a` — powód blokady, `r` — `i.location`.

**Granice.** Oba pomocniki zostają w wycinku od `var authBootReady=false;` do `function uo(` (jak pomocnicy P-BEZCZYNNOSC-KARTA; ten fragment wycinają uprzęże `tests/unit/auth-boot-readiness.test.mjs`, `tests/unit/sejf-usun-konto-karty-2.test.mjs` i `tests/unit/bezczynnosc-karta.test.mjs`). Miejsce wywołania i położenie pomocników przypina `tests/unit/blokada-powloki.test.mjs`. `vilda_shell.js`, `vilda_frame_sync.js`, `vilda_vault.js` i kolejność skryptów bez zmian; strony ładujące `vilda_auth_ui.js` i wpisy precache zmieniają tylko `?v=` (`npm run podbij-wersje`). Warstwa bieżąca łańcucha dowodowego Karty odtworzona przez `node tools/clinical-audit-auth-delta.mjs --write`.

## Łatka P-WSTECZ-PO-WYLOGOWANIU — strona z pamięci przeglądarki po „Wyloguj się” (`vilda_auth_ui.js` 626 → 627, 2026-12-22, decyzja właściciela)

Opis działania i walidacja: `docs/clinical/ALGORITHMS.md`, „„Wstecz” po „Wyloguj się” nie otwiera bazy pacjentów”. Czytelny blok wstawiony wprost do artefaktu, bez ponownej minifikacji; w części zminifikowanej zmieniają się trzy dokładne ciągi.

```js
// vilda_auth_ui.js — czytelny blok bezpośrednio przed „async function Ei()”
let vildaPageRetired=false;
function vildaRetireRestoredPage(){ /* okna karty: to okno i vildaTabPeers(). Żaden otwarty sejf nie odmawia
  refreshPersistedSession(true) → false. Panel przed powłoką → true bez działania. Inaczej: wszystkim oknom
  odebrany zapis do Storage i pytanie przy wyjściu (BeforeUnloadEvent), lock("idle"), pusta strona, nazwa okna bieżącej sesji
  jednorazowej (vilda-eph-tab-v1), wczytanie od nowa → true. Strona już opróżniona → tylko dwa ostatnie kroki */ }

// vilda_auth_ui.js, część zminifikowana — nasłuch w us():
//    było:  try{…"visibilitychange",function(){…==="visible"&&lo()})}catch{}try{i.addEventListener("pageshow",function(t){t&&t.persisted&&lo()})}catch{}
//    jest:  let stored=!1;try{…"visibilitychange",function(){…==="visible"&&!stored&&lo()})}catch{}
//           try{i.addEventListener("pagehide",function(t){stored=!!(t&&t.persisted)}),
//           i.addEventListener("pageshow",function(t){stored=!1;if(!t||!t.persisted)return;if(vildaRetireRestoredPage()){t.stopImmediatePropagation();return}lo()},!0)}catch{}
// us() wołane także na końcu modułu, przy wczytaniu:
//    było:  if(i.VildaAuthUI=zs,i.document)if(…    jest:  if(i.VildaAuthUI=zs,us(),i.document)if(…
// nasłuch onLock w Ei, przed „if(Vn()){Gn();return}”:
//    dodane: if(vildaPageRetired)return;
```

Nazwy z artefaktu: `i` — okno, `jt()` — sejf, `lo` — sprawdzenie bezczynności po powrocie, `Vn` — tryb gościa, `Gn` — odsłonięcie strony, `me` — ekran logowania.

**Granice.** Pomocnik zostaje w wycinku od `var authBootReady=false;` do `function uo(` (jak pomocnicy P-BEZCZYNNOSC-KARTA i P-BLOKADA-POWLOKI). Zapis do magazynów trzeba odebrać przed blokadą, bo zamknięcie sejfu uruchamia sprzątanie w każdym module strony. Odebranie działa na prototypie `Storage`, więc kod strony nie może pisać do magazynów przez przypisanie własności (dziś nigdzie tego nie robi). `vilda_vault.js`, `vilda_shell.js`, `vilda_frame_sync.js`, `vilda_tab_guard.js` i kolejność skryptów bez zmian. Warstwa bieżąca łańcucha dowodowego Karty odtworzona przez `node tools/clinical-audit-auth-delta.mjs --write`.

## Łatka P-POWLOKA-DOMYSLNA — strona główna otwiera się w powłoce (`vilda_shell.js` 103 → 104, `vilda_chrome.js` 387 → 388, `ios26-ui.js` 49 → 50, 2026-12-05, decyzja właściciela)

Opis działania i walidacja: `docs/clinical/ALGORITHMS.md`, „Strona główna otwiera się w powłoce aplikacji”. W trzech artefaktach zmieniają się dokładne ciągi opisane niżej, bez ponownej minifikacji.

```js
// vilda_shell.js — „Otwórz bezpośrednio” na ekranie błędu panelu (Lt):
//    było:  n&&n.addEventListener("click",function(){try{a.location.href=d[y(c)].dockPath}catch{}})
//    jest:  n&&n.addEventListener("click",function(){try{var p=d[y(c)].dockPath;/* P-POWLOKA-DOMYSLNA: … */a.location.href=p==="index.html"?"index.html?standalone=1":p}catch{}})
// vilda_shell.js — start powłoki (pt), zaraz po zdjęciu klasy js-loading:
//    dodane: /* P-POWLOKA-DOMYSLNA: … */try{a.sessionStorage.removeItem("vilda-start-shell-boot-v1")}catch{}
```

Nazwy z artefaktu: `Lt` — ekran błędu panelu, `d` — trasy powłoki z `dockPath`, `c` — bieżąca trasa, `pt` — start powłoki. Przypina to `tests/unit/powloka-domyslna.test.mjs`; zachowanie sprawdza `tests/e2e/powloka-domyslna.spec.mjs` (bezpiecznik).

```js
// vilda_chrome.js — przekazanie do powłoki z menu bocznego samodzielnej strony (Pt), po „if(!zt())return;”:
//    dodane: if(l==="start"){var Sd_off=false;try{Sd_off=r.localStorage.getItem("vilda-start-shell-v1")==="off"||r.sessionStorage.getItem("vilda-start-shell-v1")==="off"}catch{}if(Sd_off)return}
// ios26-ui.js — budowa dolnego docka (Ct):
//    było:  let o=!0;try{o=window.localStorage.getItem("vilda-spa-shell-v1")!=="off"}catch{o=!0}
//    jest:  let o=!0,Sd_off=!1;try{…bez zmian…}catch{o=!0}/* P-POWLOKA-DOMYSLNA: … */const Sd_read=()=>{let k,f;try{k=window.localStorage.getItem("vilda-spa-shell-v1")!=="off"}catch{k=!0}try{f=window.localStorage.getItem("vilda-start-shell-v1")==="off"||window.sessionStorage.getItem("vilda-start-shell-v1")==="off"}catch{f=!1}return k&&!f};Sd_off=!Sd_read();
//    było:  return o&&Object.prototype.hasOwnProperty.call(n,u)&&(L=n[u])
//    jest:  return o&&!(Sd_off&&u==="index.html")&&Object.prototype.hasOwnProperty.call(n,u)&&(L=n[u])
//    było:  u.className="mobile-bottom-dock__item",u.href=s.href,
//    jest:  u.className="mobile-bottom-dock__item",u.href=s.href,s.path==="index.html"&&o&&Object.prototype.hasOwnProperty.call(n,"index.html")&&(()=>{const Sd_plain=h(s.href)==="index.html"?s.href:"index.html",Sd_sync=()=>{u.setAttribute("href",Sd_read()?n["index.html"]:Sd_plain)};["pointerdown","focus","click","auxclick","contextmenu"].forEach(f=>u.addEventListener(f,Sd_sync,!0)),window.addEventListener("pageshow",Sd_sync),window.addEventListener("storage",f=>{(!f?.key||f.key==="vilda-start-shell-v1"||f.key==="vilda-spa-shell-v1")&&Sd_sync()})})(),
```

Nazwy z artefaktów: w `vilda_chrome.js` `Pt` — obsługa kliknięć w menu, `l` — trasa powłoki dla linku (`Ue`), `zt` — awaryjny wyłącznik powłoki, `r` — okno; w `ios26-ui.js` `o` — awaryjny wyłącznik, `n` — mapa stron na trasy powłoki, `u` — strona elementu docka, `L` — jego adres. `h` — ścieżka strony z adresu, `Sd_read` — odczyt wyboru (awaryjny wyłącznik, urządzenie, karta), `Sd_sync` — ustawienie adresu „Start” w docku. Przy wyborze samodzielnej strony „Start” zostaje zwykłym linkiem do `index.html`; inne trasy bez zmian. Menu czyta wybór przy każdym kliknięciu; dock — przy budowie i ponownie przy każdym użyciu „Start” (dotknięcie, kliknięcie, fokus, środkowy przycisk, menu kontekstowe), po przywróceniu strony z historii i po zmianie w innej karcie, więc zmiana w Ustawieniach działa bez przeładowania. W samej powłoce (`app.html`) „Start” w docku przy wyborze samodzielnej strony wskazuje `index.html`, a powłoka przejmuje ten link jak dotąd i przełącza na panel Start. Przypina to `tests/unit/powloka-domyslna.test.mjs`; zachowanie sprawdzają `tests/e2e/powloka-domyslna.spec.mjs` (menu) i `tests/e2e/powloka-domyslna-mobile.spec.mjs` (dock).

## Łatka P-KARTA-BEZ-PDF-SIATEK — Karta pacjenta bez eksportu PDF siatek (`vilda_auth_ui.js` 602 → 603, `vilda_home_patient_native.js` 26 → 27, `vilda_home_patient_native.css` 15 → 16, SW 1.1.713, 2026-12-08, decyzja właściciela)

Decyzja właściciela (2026-12-08): „usuń funkcję PDF siatek z Karty pacjenta”. Zakładka „Siatki centylowe” Karty (także w Gabinecie → Przegląd) nie ma już przycisku „⬇ Pobierz PDF (pełne siatki)” (w Gabinecie: „Pobierz pełne siatki (PDF)”) ani okna „Eksport siatek centylowych” (wyniki badań i leczenie na siatce, styl siatki). Pełne siatki i ich PDF zostają w głównym module wzrastania; dopisek pod siatkami Karty („Pełne siatki dostępne w głównym module wzrastania”) bez zmian. Zmiana wprost w artefaktach, bez ponownej minifikacji.

```js
// vilda_auth_ui.js, część zminifikowana — w se() po dopisku pod siatkami (…„w g\u0142\xF3wnym module wzrastania."})),In();):
//    było:  var ta=e("button",{type:"button",class:"vilda-siatka-pdf-btn",…});ta.addEventListener("click",function(){…Yl({…,measurements:H,patientId:t,…},ta)…}),Ct.appendChild(ta)
//    jest:  /* P-KARTA-BEZ-PDF-SIATEK: … */
// vilda_auth_ui.js — usunięte funkcje używane wyłącznie przez ten eksport (każda miała jedno wywołanie):
//    Vl (dane dla generateCentileChart), Gl (serie badań do okna), Zl (okresy leczenia do okna),
//    Yl (okno „Eksport siatek centylowych”), ql (generowanie i pobranie pliku) — w ich miejscu komentarz P-KARTA-BEZ-PDF-SIATEK.
// vilda_home_patient_native.js, presentCentileCharts — przycisk „Otwórz analizę trajektorii” stoi jak dotąd zaraz po dopisku:
//    było:  var pdf = panel.querySelector('.vilda-siatka-pdf-btn'); if (pdf) pdf.textContent = 'Pobierz pełne siatki (PDF)'; … panel.insertBefore(analysis, pdf);
//    jest:  panel.insertBefore(analysis, disclaimer ? disclaimer.nextSibling : null);
// vilda_home_patient_native.css — usunięte reguły i selektory .vilda-siatka-pdf-btn (trzy listy :is(), dwie reguły).
```

**Granice.** `window.generateCentileChart` i jego ścieżka `external`/`returnBlob` bez zmian — korzystają z nich siatki strony głównej (`vilda_home_growth_charts.js`), kreator publikacji i test `tests/unit/bone-age-chart-markers.test.mjs`. Pomocnicze funkcje okna używane także gdzie indziej (`ao`, `ja`, `In`, `yi`, `wa`, `vi`, `mi`) zostają. Brak przycisku przypinają `tests/unit/otylosc-siatki.test.mjs` i `tests/e2e/karta-bez-pdf-siatek.spec.mjs` (KP-1 Karta, KP-2 Gabinet: bez PDF, analiza trajektorii po dopisku). Wersje: `npm run podbij-wersje`; warstwa bieżąca łańcucha dowodowego Karty: `node tools/clinical-audit-auth-delta.mjs --write`; pakiet wizyt: `node tools/build-visit-ui-precache.mjs --write`.

## Łatka P-KARTA-SZYBCIEJ — krótsze zamrożenie Karty pacjenta po otwarciu (`custom-fixes.js` 90 → 91, `tutorial.js` 9 → 10, `vilda_patient_documents.js` 12 → 13, SW 1.1.726, 2026-12-09, polecenie właściciela)

Polecenie właściciela (2026-12-09): poprawić czas wczytywania Karty pacjenta, zwłaszcza na starszych urządzeniach, i przełączania jej zakładek. Refaktoryzacja wydajnościowa, **zmiana kliniczna: NIE** — wzory, progi, dane, zdarzenia i ich kolejność bez zmian; pomiar, przyczyna i dowód równoważności: `docs/clinical/ALGORITHMS.md`, P-KARTA-SZYBCIEJ. Zmiana wprost w artefaktach, bez ponownej minifikacji.

```js
// custom-fixes.js, lustro pól — F(): ponowienie „change” 3,2 s po wczytaniu (P-KARTA-LUSTRO-RAZ)
//    było:  try{Object.keys(a).forEach(function(n){…c.dispatchEvent(new Event("change",{bubbles:!0}));})}catch{}finally{d=!1}
//    jest:  try{mirrorPresentOnce(function(){Object.keys(a).forEach(function(n){…})})}catch{}finally{d=!1}
//    nowa funkcja w tym samym IIFE, za F(): mirrorPresentOnce(callback) — VildaHtml.withResultRefreshBatch
//    jak presentOnce w vilda_home_encounter.js; bez VildaHtml woła callback wprost; błąd karty po ukończonym
//    przejściu trafia do vildaLogSwallowedCatch("custom-fixes.js", …, {helper:"mirrorPresentOnce"}).
// tutorial.js, przycisk pomocy na stronie głównej (P-KARTA-POMOC-KLATKA)
//    było:  function v(){…window.clearTimeout(o.homeResultsSyncTimer),e(),window.requestAnimationFrame(e),…}
//           …t=document.getElementById("calcForm");if(t){const r=()=>{v()};…
//    jest:  function v(t){…window.clearTimeout(o.homeResultsSyncTimer),t!==!0&&e(),window.requestAnimationFrame(e),…}
//           …if(t){/* P-KARTA-POMOC-KLATKA … */const r=()=>{v(!0)};…
//    Tylko zdarzenia input/change formularza pomijają synchroniczne sprawdzenie; obserwator #results,
//    pageshow i pierwsze wywołanie działają jak dotąd. Klatka (rAF) i 140 ms zostają.
```

`vilda_patient_documents.js` jest czytelnym źródłem: `publish()` przechodzi przez `VildaHtml.refreshResult('patient-documents-state', …)` (dawna treść to `publishNow()`), a `readiness()` przekazuje odczytany kontekst widocznego formularza do `owner(false, context)`. Strażnicy: `tests/unit/patient-documents.test.mjs` (blok P-KARTA-DOKUMENTY-RAZ) i `tests/e2e/karta-lustro-raz.spec.mjs` (`app.html`, `index.html`). Wersje: `npm run podbij-wersje`. `vilda_auth_ui.js` bez zmian, więc warstwy łańcucha dowodowego Karty nie przelicza się.

## Łatka P-GH-WSKAZNIKI, etap 4c-2 — tabela wskaźników punktów GH, kolor kafla tempa i zdanie B.64 w Karcie (`vilda_auth_ui.js`, `vilda_auth_ui.css`, `vilda_gh_response_b64.js` 3, 2026-12-09, decyzje właściciela z makiety etapu 4c)

Decyzje właściciela (2026-12-09): „1–14 według rekomendacji” ze zmianą pyt. 12 (kolory kafla tempa), 9a, 12a, „12b według rekomendacji”; plan `docs/GH_DO_KARTY_PLAN.md`, „4c — tabela i wskaźniki”; opis kliniczny `docs/clinical/ALGORITHMS.md`, P-GH-WSKAZNIKI, „Na ekranie (4c-2)”. Karta liczy wskaźniki z czytelnego modułu `vilda_gh_wskazniki.js` (PR 4c-1), a zdanie B.64 z `vilda_gh_response_b64.js`. Zmiana wprost w artefakcie, bez ponownej minifikacji: skrypt łatki `patch_auth.py` z czytelnym blokiem `kw_blok.js` (na bazie `origin/audyt` f34f52d8), każda kotwica występuje dokładnie raz.

```js
// vilda_auth_ui.js — część zminifikowana, kl (panel „Analizy” GH):
// 1. kafel tempa:  było  var F=null,S=null,Tq=i.VildaTempoWzrastania; … k.push(fe(F!=null&&!(Fo&&Fo.krotki)?"good":"","Tempo wzrastania",…,S));
//                  jest  /* P-GH-WSKAZNIKI … */var Kw=Kw_policz(t,a,n,o),Kt=Kw_kafelTempa(Kw),F=Kt.v,S=Kt.sub;k.push(fe(Kt.cls,"Tempo wzrastania",Kt.tekst,F!=null?"cm/rok":"",S));
// 2. Kl_wy.tempo=F!=null?Kt.tekst+" cm/rok":""          (pasek leczenia — ta sama liczba co kafel)
// 3. tempoV:Kt.tekst                                     („Przegląd”)
// 4. tempoCls:Kt.cls,b64:Kw&&Kw.b64||null                (kolor kafla „Przeglądu” i zdanie B.64 pod kaflami)
// 5. po e("div",{class:"vilda-gha-grid"},k)];  →  C=C.concat(Kw_sekcja(Kw,Kl_wy&&Kl_wy.pid));   (tabela i zdanie pod „Wzrastaniem”)
// 6. notka panelu: „Tempo — od ostatniego punktu wstecz do najbliższego punktu oddalonego o co najmniej 6 mies. (180 dni
//    programu B.64); bez takiego punktu tempa nie ma.” (było: „…przy krótszym odstępie liczone z ostatniego odcinka…”)
// vilda_auth_ui.js — części czytelne:
// 7. Kg_grupa: panel: tryb ? { karta: true, pid: o.patientId } : { pid: o.patientId }   (pamięć widoku tabeli na pacjenta)
// 8. Kg_karta: var przeglad = e("div", {}, [Kg_kafelki(pods, prz), Kw_zdanie(prz && prz.b64)]);
// 9. Kg_zapomnij: także delete Kw_widoki[patientId]; Kg_nowePrzyjecie: także Kw_widoki = {};
// 10. nowy czytelny blok P-GH-WSKAZNIKI przed function Pl(t,a,Kg_o){ — Kw_WIDOKI, Kw_widoki, Kw_policz, Kw_tempo, Kw_sds,
//     Kw_odWiersza, Kw_kafelTempa, Kw_zdanie, Kw_punktow, Kw_opis, Kw_komorka, Kw_wiersze, Kw_sekcja, Kw_licznik.
//     Kurs bez punktu Włączenia: przycisk widoku „Zmiana od 1. punktu” zamiast „Zmiana od włączenia” (Kw_sekcja, maStart).
// vilda_auth_ui.css — nowy rozdział „P-GH-WSKAZNIKI, etap 4c-2”: kolory kafla tempa (.tempo-danger|warning|primary,
//    .vilda-kg-kafel--tempo-*), .vilda-kw-b64, .vilda-kw-* (przełącznik, tabela bez ramek i pasków motywu, telefon ≤ 560 px).
// vilda_gh_response_b64.js — VERSION '2' → '3'; ponizej = Number(v.toFixed(1)) < PROG_CM_ROK (12a, Karta i DocPro).
// Strony z Kartą (app, index, kalkulator-klirens, notatki, subskrypcja, terminarz, ustawienia): <script defer> dla
//    vilda_gh_wskazniki.js i vilda_gh_response_b64.js po vilda_trajectory_analysis.js; docpro.html — tylko vilda_gh_wskazniki.js.
```

**Granice.** Monitor DocPro (`gh_therapy_monitor.js`) bez zmian — liczy jak dotąd, z krótkimi odstępami; zmienia się w nim tylko zdanie B.64 (12a) przez wspólny moduł. Silnik tempa Karty dla innych kafli (`VildaTempoWzrastania` poza GH) bez zmian. Wiersz „ta wizyta” i przeliczanie od razu po zapisie punktu — PR 4c-3. Bez modułu wskaźników (strona bez skryptu) kafel tempa „—”, bez tabeli i zdania. Testy: `tests/unit/karta-leczenie.test.mjs` („P-GH-WSKAZNIKI (etap 4c-2)”), `tests/unit/tempo-gh-porownanie.test.mjs`, `tests/unit/gh-odpowiedz-b64.test.mjs`; E2E `karta-gh-tempo-krotki-odstep`, `karta-gh-bez-punktu-wlaczenia`, `karta-leczenie*`. Wersje: `npm run podbij-wersje`; warstwa bieżąca łańcucha dowodowego Karty: `node tools/update-clinical-workspace-base.mjs --write`; pakiet wizyt: `node tools/build-visit-ui-precache.mjs --write`.

## Łatka P-GH-WSKAZNIKI, etap 4c-3 — karta GH z listy roboczej otwartej wizyty i wiersz „ta wizyta” (`vilda_auth_ui.js`, `vilda_auth_ui.css`, 2026-12-10, decyzje właściciela z makiety etapu 4c, plansze S1–S7)

Decyzje właściciela (2026-12-10): „1–8 według rekomendacji”; plan `docs/GH_DO_KARTY_PLAN.md`, „4c-3”; opis `docs/clinical/ALGORITHMS.md`, P-GH-WSKAZNIKI, „Na ekranie (4c-3)”. Zmiana wprost w artefakcie, bez ponownej minifikacji; każda kotwica występuje dokładnie raz. Pliki czytelne tej zmiany (`vilda_patient_treatment_ui.js`, `vilda_gh_punkty_karta.js`, `vilda_home_patient_native.js` i ich CSS) nie są artefaktami.

```js
// vilda_auth_ui.js — część zminifikowana, kl (panel „Analizy” GH):
// 1. C=C.concat(Kw_sekcja(Kw,Kl_wy&&Kl_wy.pid));  →  C=C.concat(Kw_sekcja(Kw,Kl_wy&&Kl_wy.pid,Kl_wy&&Kl_wy.taWizyta));
// 2. prognoza:  było  bt.length&&r&&C.push(e("div",{class:"vilda-gha-sub",…,text:"Prognozy wg danych z "+zl(r)+"."}))
//               jest  bt.length&&Kl_wy&&Kl_wy.prognozaLinia?C.push(e("div",{class:"vilda-gha-sub","data-kg-prognoza-wizyta":"",
//                     style:"margin:8px 2px 0;",text:Kl_wy.prognozaLinia})):bt.length&&r&&C.push(…jak było…)
// vilda_auth_ui.js — części czytelne:
// 3. Kl_leczenie: przed Kg_grupa — if (o && o.homeContext) Kg_zapiszKontekst(o, s);
// 4. Kg_grupa (bloki): if (o.taWizyta != null) wy.panel.taWizyta = o.taWizyta; if (o.prognozaLinia) wy.panel.prognozaLinia = …;
// 5. Kg_nowePrzyjecie: przy vilda:user-state-cleared także Kg_konteksty = {};
// 6. Kw_wiersze(Kw, widok, ta): wiersz punktu o id ta (String(r.punkt.id) === ta; reguła V z 2026-12-10 — punkt dodany
//    w tej wizycie, nie wiek) — class "is-this-visit" i odznaka span.vilda-kw-ta „ta wizyta”;
//    Kw_sekcja(Kw, pid, taWizyta): id w tabeli, odświeżenie przez Kw_odswiez (WeakMap) bez przebudowy przy tym samym wierszu.
// 7. nowy czytelny blok po var Kw_licznik = 0; — Kw_idWizyty, Kw_odswiez, Kg_konteksty, Kg_zapiszKontekst
//    i window.VildaKartaGh = { wersja: 2, zbuduj(patientId, punkty, opcje), oznaczWizyte(panel, idPunktu) }.
// vilda_auth_ui.css — po .vilda-kw-rodzaj::before: tło wiersza .vilda-kw-tab tbody tr.is-this-visit i odznaka .vilda-kw-ta.
```

**Granice.** Karta w oknie bez zmian (karta zapisanej wersji, bez wiersza „ta wizyta”). Bez `VildaKartaGh` albo bez kontekstu Karty sekcja GH Gabinetu zostaje przy karcie zapisanej wizyty z dotychczasową linią „przeliczą się po zakończeniu wizyty”. Testy: `tests/unit/karta-leczenie.test.mjs` („P-GH-WSKAZNIKI (etap 4c-3)”), `tests/unit/gh-punkty-karta-model.test.mjs`, `tests/unit/home-patient-native-diary-boundary.test.mjs`; E2E `home-gabinet-gh-karta-od-razu*.spec.mjs`. Wersje: `npm run podbij-wersje`; łańcuch dowodowy Karty: `node tools/clinical-audit-auth-delta.mjs --write` i `node tools/update-clinical-workspace-base.mjs --write`; pakiet wizyt: `node tools/build-visit-ui-precache.mjs --write`.

## Łatka P-MENU-CHIP-BEZ-ZMIAN — chip pacjenta bez pozornych zapisów (`vilda_chrome.js` 399 → 400, SW 1.1.730, 2026-12-10, polecenie właściciela)

Polecenie właściciela (2026-12-10): „zrób odświeżanie menu przy otwarciu karty”, po zestawieniu zysku przed i po: „Wdrażaj.”. Refaktoryzacja wydajnościowa, **zmiana kliniczna: NIE**. Pomiar, przyczyna i dowód równoważności: `docs/clinical/ALGORITHMS.md`, P-MENU-CHIP-BEZ-ZMIAN. Zmiana wprost w artefakcie, bez ponownej minifikacji.

```js
// vilda_chrome.js — odświeżenie chipu pacjenta (Cm_patientChipRefresh, wołane z C()):
//    było:  var a=e.querySelector(".chip-label");a&&(a.style.display=r.VildaGuestMode===!0?"none":"");
//    jest:  var a=e.querySelector(".chip-label"),display=r.VildaGuestMode===!0?"none":"";a&&a.style.display!==display&&(a.style.display=display);
//    było:  if(!i||!i.name){Q({hasPatient:!1}),e.classList.add("is-empty"),e.classList.remove("has-patient");var d=e.querySelector(".chip-icon");
//           d&&(d.innerHTML=Se),t.textContent="Brak",n&&(n.textContent="—"),X="";return}
//    jest:  if(!i||!i.name){Q({hasPatient:!1});var d=e.querySelector(".chip-icon");if(!(e.classList.contains("is-empty")&&!e.classList.contains("has-patient")
//           &&(!d||d.innerHTML===Cm_chipEmptyIcon())&&t.textContent==="Brak"&&(!n||n.textContent==="—")&&X==="")){…dawne zapisy bez zmian…}X="";return}
//    było:  Q({hasPatient:!0}),e.classList.remove("is-empty"),e.classList.add("has-patient");var c=e.querySelector(".chip-icon");c&&(c.textContent=J(i.name));
//           …var p=v.join(" \xB7 ");t.textContent=i.name,n&&(n.textContent=p),X=v.join("|")
//    jest:  Q({hasPatient:!0});var c=e.querySelector(".chip-icon"),initials=J(i.name);…var p=v.join(" \xB7 "),key=v.join("|");
//           if(!(e.classList.contains("has-patient")&&!e.classList.contains("is-empty")&&(!c||c.textContent===initials)&&t.textContent===i.name
//           &&(!n||n.textContent===p)&&X===key)){e.classList.remove("is-empty"),e.classList.add("has-patient");c&&(c.textContent=initials);
//           t.textContent=i.name,n&&(n.textContent=p)}X=key
//    nowa funkcja tuż przed Cm_patientChipRefresh: Cm_chipEmptyIcon() — raz zapamiętany innerHTML ikony pustego chipu
//    po przejściu Se przez parser (przeglądarka zapisuje <path/> jako <path></path>), żeby porównanie było dokładne.
```

Nazwy z artefaktu: `e` — `#vildaPatientChip`, `t` — `#vildaPatientValue`, `n` — wartość pacjenta w szufladzie menu, `a` — etykieta chipu, `Q` — powiadomienie o stanie pacjenta (wołane jak dotąd przy każdym odświeżeniu), `J` — inicjały, `dt` — wiek tekstem, `Se` — ikona pustego chipu, `X` — klucz ostatniego pacjenta. Gdy coś się różni, biegnie dawna sekwencja zapisów w tej samej kolejności. Gdy wszystko jest już takie, jak byłoby po zapisie, nic się nie zapisuje, więc obserwatory klasy chipu (nagłówek powłoki i źródło zapisu w ramce) nie uruchamiają pełnego `Ch_refreshSaveState`. Cykliczne sprawdzanie co 1,5 s zostaje bez zmian. Strażnicy: `tests/unit/menu-chip-bez-zmian.test.mjs` (kod produkcyjny wycięty z artefaktu) i `tests/e2e/menu-chip-bez-zmian.spec.mjs` (`app.html`, `index.html`). Wersje: `npm run podbij-wersje`. `vilda_auth_ui.js` bez zmian, więc warstw łańcucha dowodowego Karty nie przelicza się.

## Łatka P-PLANY-ODCZYT — plany opieki, profil, serie badań i okresy leczenia czytają tylko jednego pacjenta; karta bez przebudowy po zmianie planu (`vilda_vault.js` 315 → 316, `vilda_auth_ui.js` 607 → 608, `vilda_care_plans.js` 19 → 20, `vilda_home_patient_native.js` 27 → 28, SW 1.1.731, 2026-12-10, polecenie właściciela)

Polecenie właściciela (2026-12-10): „zrób plany opieki przy kliknięciu zakładki, tak to się nie raz bardzo długo wczytuje a jeszcze dłużej trwa dodanie nowego przypomnienia w tej zakładce w karcie pacjenta”. Po zestawieniu zysku przed i po właściciel zgodził się na cały pakiet, ze zmianą sejfu. Refaktoryzacja wydajnościowa, **zmiana kliniczna: NIE**. Pomiar, przyczyna, dowód równoważności i przypadki: `docs/clinical/ALGORITHMS.md`, P-PLANY-ODCZYT. Zmiany wprost w artefaktach, bez ponownej minifikacji.

### `vilda_vault.js` (artefakt zminifikowany, poza blokiem natywnym)

Blok `BEGIN/END VILDA CLINICAL WORKSPACE NATIVE V1` i natywny adapter zostają bajt w bajt. Natywny adapter ignoruje drugi argument `listPatientNotesForUser` i zwraca wszystkie notatki, więc każdy zmieniony czytnik zachowuje własny filtr po `patientId`.

| Kotwica | Było | Jest | Dlaczego |
|---|---|---|---|
| `CareMvpList` (`listCarePlans`) | `listPatientNotesForUser(account)` i `listPatientsForUser(account)` | dla niepustego tekstowego `patientId`: `listPatientNotesForUser(account, patientId)` z filtrem `note.patientId === patientId` i `[getPatientForUser(account, patientId)]` z filtrem `patient.patientId === patientId`; w innym przypadku dawne pełne odczyty | Zakładka „Plany opieki” i odświeżenie po zapisie kroku nie czytają całej bazy. Dalszy filtr po `patientId` i kolejność wyniku bez zmian. |
| `Po` (`listPatientLabSeries`) | `I().listPatientNotesForUser(b)` | `I().listPatientNotesForUser(b, t)` | Tylko notatki pacjenta `t`; dawny filtr zostaje. |
| `Ao` (`listPatientTreatmentPeriods`) | `I().listPatientNotesForUser(b)` | `I().listPatientNotesForUser(b,t)` | Jak wyżej. |
| `ProfileRawNotes` (blok PATIENT PROFILE V1) | `index = index \|\| await ProfileHeaderIndex(check)` | nowe `ProfileOwnHeaderRows(patientId, check)` przed nim; `ProfileRawNotes` z gotowym indeksem bierze z indeksu, bez indeksu i z niepustym tekstowym `patientId` woła `ProfileOwnHeaderRows`, w innym przypadku dawny `ProfileHeaderIndex` | `ProfileOwnHeaderRows` sprawdza sesję tak jak `ProfileHeaderIndex` (`check()`, konto `b`, klucz `ot`, adapter `I()`, `Bses_blad()`) i zwraca te same wiersze `prf-` tego pacjenta w tej samej kolejności (indeks `byPatient` jest uporządkowany po `id`, jak pełny odczyt). Profil pacjenta czytany 4 razy na zapis kroku i 7 razy przy otwarciu karty nie buduje indeksu z całej bazy. |

Zmianę niesie publiczna warstwa `tests/fixtures/plany-odczyt-source-delta.json`:

- cztery podmiany bajtów (`offset`, `before`, `after`) na przesunięciach 1 013 004, 1 153 852, 1 157 188 i 1 582 477; przesunięcia są liczone w **bajtach UTF-8 obrazu sprzed Notatnika**, a nie w pliku wdrożonym;
- `baseSHA256` = `20ae52fe…2167` (obraz z `przypomnienia-nieczytelna-kartoteka-source-delta.json`), `integratedSHA256` = `39f8d49f6493f72618086e8e23039bfc69b5aee2fc79e662ea8f7378540da098`.

Warstwa jest ostatnią pozycją listy `revisions` w `tools/sync-import-source-delta.mjs`, więc `priorSyncImportSource`, `reviewedSyncImportBase` i `tools/check_clinical_workspace_boundary.mjs` zdejmują ją przed swoimi kontrolami. Nad nią leży warstwa Notatnika: `tools/notebook-vault-delta.mjs` ma nowe `base` (= `integratedSHA256` tej warstwy) i `integrated` = `89b1715ac42c1345a069643cdee43c3120061da4a6b13cb40c8e71922d3d9248` (opublikowany sejf). Odtworzenie:

```sh
node tools/notebook-vault-delta.mjs              # sprawdza odwracalność warstwy Notatnika
node tools/update-clinical-workspace-base.mjs --write
npm run test:repo
```

`tools/update-clinical-workspace-base.mjs --write` przelicza `baseVaultSHA256` (`7ed283bb…9bc1` → `caa7ab1f…839f`) i `publicVaultSHA256` (`527bb882…ee0b` → `89b1715a…d248`) w `runtime/clinical-workspace-v1/manifest.json`. `fragmentSHA256`, `sourceFragmentSHA256`, `moduleTreeSHA256` i `nativeIntegrationBaseVaultSHA256` się nie zmieniają; `vilda-source` nie wymaga przebudowy, ale przy następnej pracy w nim trzeba wziąć nową bazę sejfu z manifestu na `audyt`. Warstwa nałożona na obraz warstwy przypomnień daje obraz pod Notatnikiem i jest odwracalna, cztery podmiany leżą wyłącznie w `CareMvpList`, `Po`, `Ao` i `ProfileRawNotes` (każda z oznaczeniem `P-PLANY-ODCZYT`), a blok natywny się nie zmienia.

### Pliki z czytelnymi blokami

| Plik i kotwica | Co dodano | Dlaczego |
|---|---|---|
| `vilda_auth_ui.js`, przed `GdOdciskKarty` w renderowaniu karty | `GdOdciskBezPlanow(t, a)`: odcisk karty (`GdOdciskKarty`) z notatek bez notatek planów (kategoria `care-plan` albo `careContext.planId` tekstem) | Rozpoznaje odczyt, który różni się od wyrenderowanej karty tylko planami i ich przypomnieniami. |
| `vilda_auth_ui.js`, skrót „ten sam odcisk” | `HomeInline.refreshOtherTabs = HomeInline.refreshOtherTabs === 'care' ? 'care' : true` | Późniejszy odczyt bez zmian nie kasuje znacznika „przebuduj przy przejściu”. |
| `vilda_auth_ui.js`, nowy skrót po nim | przy `HomeInline.selected === 'care'`, `r.activeTab === 'care'`, zamontowanym widoku planów, bez nawigacji do rekordu (`HomeInlineFocus`, `r.carePlanId`), z tą samą wyrenderowaną kartą i tym samym `GdOdciskBezPlanow`: `refreshOtherTabs = 'care'` i koniec bez przebudowy | Widok planów odświeża się sam na te same zdarzenia sejfu (`observeVault` → `scheduleRefresh`); drugie odświeżenie stąd przerwałoby jego trwający odczyt. |
| `vilda_auth_ui.js`, po `HomeInline.notesFingerprint = GdOdcisk` | `HomeInline.otherNotesFingerprint = GdOdciskBezPlanow(l, GdNotatki)` | Punkt odniesienia dla skrótu. |
| `vilda_home_patient_native.js`, `select` | `retainedTab` przyjmuje też `'care'` | Przejście z „Planów opieki” na dowolną inną zakładkę przebudowuje kartę z aktualnymi notatkami, jak dotąd dla Notatek i Badań. |
| `vilda_care_plans.js`, `refresh` | `reusePatients = !!options.patientId && state.loaded`; wtedy `state.patients` zamiast `vault.listPatients()` | W Karcie jednego pacjenta pełny katalog (odszyfrowanie wszystkich rekordów) tylko przy pierwszym wczytaniu. Pełny widok planów bez zmian. |
| `vilda_care_plans.js`, `create` | przy `options.patientId` odczyt `vault.listPatients()` w tle przed `showEditor`, aktualizacja `state.patients` i `state.names`, gdy widok jest nadal bieżący; błąd zostawia poprzedni katalog | Okno „Dodaj plan opieki” otwiera się od razu, a wyszukiwarka pacjentów (czyta `state.patients` przy każdym wpisaniu) dostaje świeży katalog. |

Strażnicy: `tests/unit/plany-odczyt-vault.test.mjs` (prawdziwy sejf, adapter pamięciowy z trybem „cała baza”), `tests/unit/plany-odczyt-ui.test.mjs` (widok planów) i `tests/e2e/plany-odczyt.spec.mjs` (`app.html`). Warstwę bieżącą `vilda_auth_ui.js` odtwarza `node tools/clinical-audit-auth-delta.mjs --write` (po `npm run podbij-wersje`), a pakiet precache wizyt `node tools/build-visit-ui-precache.mjs`.

## Łatka P-PRZYPOMNIENIA-KARTA — „+ Dodaj przypomnienie” w Karcie czyta tylko tego pacjenta, a jego plany równolegle z katalogiem (`vilda_vault.js` 316 → 317, `vilda_auth_ui.js` 608 → 609, SW 1.1.733, 2026-12-10, polecenie właściciela)

Polecenie właściciela (2026-12-10): „w karcie pacjenta jest zakładka Przypomnienia i w niej jest przycisk "+ Dodaj przypomnienie" zbadaj dlaczego zwłaszcza na starszych kompach po kliknięciu tego przycisku trzeba dużo czekać żeby się coś pojawiło. Analizuj.” Po zestawieniu zysku przed i po właściciel zgodził się na obie poprawki („wdrażaj obie”), ze zmianą sejfu. Refaktoryzacja wydajnościowa, **zmiana kliniczna: NIE**. Pomiar, przyczyna, dowód równoważności i przypadki są w `docs/clinical/ALGORITHMS.md`, P-PRZYPOMNIENIA-KARTA. Zmiany wprowadzono wprost w artefaktach, bez ponownej minifikacji. `vilda_chrome.js` 401 → 402 i `vilda_session_bridge.js` 309 → 310 zmieniają tylko odwołania `?v=` do nowych wersji (`npm run podbij-wersje`).

### `vilda_vault.js` (artefakt zminifikowany, poza blokiem natywnym)

Blok `BEGIN/END VILDA CLINICAL WORKSPACE NATIVE V1` i natywny adapter zostają bajt w bajt. Nowa funkcja jest asynchroniczną metodą eksportu `$s`, więc natywna pętla owija ją tak samo jak pozostałe metody.

| Kotwica | Było | Jest | Dlaczego |
|---|---|---|---|
| przed `function CalendarReadContext(options) {` | — | `async function RemDueForPatient(patientId, day)`. Działa tak: blokada → „Zaloguj się…”; pusty albo nietekstowy `patientId` → błąd „brak patientId”; identyfikator aktywności (`se`) albo osoby spoza bazy (`jt`) → `_o(day)`, jak dotąd. W innym przypadku `_o(day, { notes: () => Fn(patientId), patient: id => id === patientId ? ct(id) (błąd → null) : null })`, a z wyniku zostaje grupa tego pacjenta (`patientId` zgodny, bez `isActivity` i `isExternal`). | Okno przypomnień z Karty pokazuje tylko tego pacjenta, a `_o` bez czytnika odszyfrowuje wszystkie notatki (`ht()`) i otwiera kartę (`ct`) każdego pacjenta z terminem. `Fn` to ten sam rzutowany odczyt notatek jednego pacjenta (indeks `byPatient`), którego używa reszta sejfu. Gdy rekord nie daje się odczytać, grupa jest pomijana, tak jak w `_o` bez czytnika. |
| eksport `$s` | `listPatientNotesDueByDate:_o,` | `listPatientNotesDueByDate:_o,listPatientNotesDueForPatient:RemDueForPatient,` | Nowa metoda publiczna. Starszy interfejs bez niej obsługuje `RemHomeDue` w `vilda_auth_ui.js`. |

Zmianę niesie publiczna warstwa `tests/fixtures/przypomnienia-karta-source-delta.json`:

- dwie podmiany bajtów (`offset`, `before`, `after`) na przesunięciach 1 177 254 i 1 627 131;
- przesunięcia są liczone w **bajtach UTF-8 obrazu sprzed Notatnika**, a nie w pliku wdrożonym;
- `baseSHA256` = `39f8d49f…a098` (obraz z `plany-odczyt-source-delta.json`), `integratedSHA256` = `994f15428ebafb1ecb47b6e7149a824e5043aebcda8204988f69a9867a0f57af`.

Warstwa jest ostatnią pozycją listy `revisions` w `tools/sync-import-source-delta.mjs`. Dzięki temu `priorSyncImportSource`, `reviewedSyncImportBase` i `tools/check_clinical_workspace_boundary.mjs` zdejmują ją przed swoimi kontrolami. Nad nią leży warstwa Notatnika: `tools/notebook-vault-delta.mjs` ma nowe `base` (= `integratedSHA256` tej warstwy) i nowe `integrated` = `ac0476aab65fac01a8bae0a7b4ea7f0b75c682ae887e7d5cfea0ea7bc5148b14` (opublikowany sejf). Odtworzenie:

```sh
node tools/notebook-vault-delta.mjs              # sprawdza odwracalność warstwy Notatnika
node tools/update-clinical-workspace-base.mjs --write
npm run test:repo
```

`tools/update-clinical-workspace-base.mjs --write` przelicza w `runtime/clinical-workspace-v1/manifest.json`:

- `baseVaultSHA256`: `caa7ab1f…839f` → `2c2b36ed…e735`;
- `publicVaultSHA256`: `89b1715a…d248` → `ac0476aa…8b14`.

`fragmentSHA256`, `sourceFragmentSHA256`, `moduleTreeSHA256` i `nativeIntegrationBaseVaultSHA256` się nie zmieniają. `vilda-source` nie wymaga przebudowy, ale przy następnej pracy w nim trzeba wziąć nową bazę sejfu z manifestu na `audyt`.

Warstwa ma spełniać warunki:

- warstwa nałożona na obraz warstwy planów daje obraz pod Notatnikiem i jest odwracalna;
- pierwsza podmiana leży przed `CalendarReadContext` i niesie oznaczenie `P-PRZYPOMNIENIA-KARTA`;
- druga podmiana jest w eksporcie;
- obie są poza blokiem natywnym, a blok natywny się nie zmienia.

### Pliki z czytelnymi blokami

| Plik i kotwica | Co dodano | Dlaczego |
|---|---|---|
| `vilda_auth_ui.js`, przed `function remB22Request(options) {` | `RemHomeDue(vault, patientId)`: `listPatientNotesDueForPatient(patientId, '9999-12-31T23:59:59.999Z')`, gdy sejf ją ma i `patientId` jest niepustym tekstem; w innym przypadku dawne `listPatientNotesDueByDate('9999-12-31T23:59:59.999Z')` | Jedno miejsce wyboru odczytu dla okna z Karty, ze zgodnością ze starszym sejfem. |
| `vilda_auth_ui.js`, `HomeRemindersReadGroups` | przy `HomeRemindersContext`: `RemHomeDue(vault, HomeRemindersContext.patientId)` | Odświeżenie okna z Karty po zapisie, wykonaniu albo usunięciu przypomnienia czyta tylko tego pacjenta. Okno całego konta czyta jak dotąd. |
| `vilda_auth_ui.js`, `tn` (otwarcie okna) | przy `homeContext`: `await RemHomeDue(vault, homeContext.patientId)` | Okno z Karty otwiera się po odczycie jednego pacjenta, a nie całej bazy. |
| `vilda_auth_ui.js`, `addReminder`, po deklaracji `patientHeaders` | `carePrefetch`: przy `HomeRemindersContext` od razu `vault.listCarePlans({ patientId })`; odrzucenie przechwycone, bez nieobsłużonego błędu | Plany pacjenta czytają się równolegle z `listPatients`, a nie dopiero po nim. |
| `vilda_auth_ui.js`, `loadCareChoices` | pierwszy wybór tego samego pacjenta bierze `carePrefetch.promise`, potem `carePrefetch = null`; inny pacjent i „Wczytaj plany ponownie” czytają od nowa | Ten sam odczyt i ta sama obsługa błędu, co wcześniej; zmienia się tylko chwila startu. |

Strażnicy:

- `tests/unit/przypomnienia-karta-vault.test.mjs` (prawdziwy sejf, adapter pamięciowy z dziennikiem odczytów);
- `tests/unit/home-reminders-patient-scope.test.mjs` i `tests/unit/reminders-a7-eligibility.test.mjs` (okno z Karty);
- `tests/e2e/przypomnienia-karta-odczyt.spec.mjs` (`app.html`).

Warstwę bieżącą `vilda_auth_ui.js` odtwarza `node tools/clinical-audit-auth-delta.mjs --write` (po `npm run podbij-wersje`). Pakiet precache wizyt sprawdzono przez `node tools/build-visit-ui-precache.mjs`; przebudowa nie była potrzebna.

## Łatka P-OKIENKO-PACJENTA-A — okienko pacjenta w nagłówku telefonu (`vilda_chrome.js` 406 → 407, `vilda_chrome.css` 69 → 70, `vilda_home_gabinet.js` 43 → 44, SW 1.1.747, 2026-12-12, decyzja właściciela)

Decyzje właściciela (2026-12-12, makieta „Okienko pacjenta w nagłówku”): wariant A, bez powtórzonego stanu zapisu, bez linii synchronizacji, „Zamknij kartę pacjenta” w okienku; „wdrażaj wariant A okienka pacjenta”. **Zmiana kliniczna: NIE.** Układ, stany, pomiar i odstępstwa: `docs/clinical/ALGORITHMS.md`, P-OKIENKO-PACJENTA-A. Zmiana wprost w artefakcie, bez ponownej minifikacji; nowy kod w `vilda_chrome.js` jest czytelny, polskie znaki w napisach jako `\uXXXX`, jak w reszcie pliku.

- `vilda_chrome.js`: `Ch_popoverIdentity` — dane pacjenta jako `div.vsp-identity` (bez przycisku „Otwórz kartę pacjenta”) z linią `[data-vsp-context]`. W miejsce `Ch_popoverVisit` nowe `Ch_vspIcons`, `Ch_vspIcon`, `Ch_clock`, `Ch_patientContext`, `Ch_saveCaption`, `Ch_patientPopoverModel`, `Ch_patientActionsHtml`, `Ch_popoverPatient`, `Ch_paintPatientPopover`, `Ch_runPatientAction`. `rt(value)` dla pacjenta zwraca `Ch_popoverPatient(value)`. `it()`: nazwa okna („Pacjent i wizyta” albo dawne „Status zapisu danych pacjenta”, ustawiana tylko przy zmianie wariantu), znacznik `h.__vildaPatient`, jeden delegowany `click` na `[data-vsp-actions]`, fokus na pierwszym aktywnym działaniu. `Ch_bindPopoverVisit` usunięte (jego „Wróć do wizyty” i „Zakończ wizytę” są w `Ch_runPatientAction`). `Ch_refreshSaveState`: przy otwartym okienku pacjenta woła `Ch_paintPatientPopover(state)` zamiast `Ch_paintVisitDetail`. Obszar `var Ch_deliveryOwner=` … `function Ch_bindVault(` (śledzenie wysyłki i `Ch_refreshSync`) bez zmian bajtowych.
- `vilda_chrome.css`: reguły `.vsp-identity*`, `.vsp-error`, `.vsp-actions`, `.vsp-main-btn`, `.vsp-rows`, `.vsp-row-*`, `.vsp-sync` (widoczna tylko przy `data-sync-state` `relink`, `offline`, `stale`, `conflict`, `error`) zamiast `.vsp-visit*` i `.vsp-identity-open`; nadpisania `.liquid-ios26` dla nowych przycisków. Martwe deklaracje bazowe usunięte `node tests/scripts/usun-martwe-css.mjs`.
- `vilda_home_gabinet.js` (plik czytelny): `getHeaderPatient()` dostaje `cardActions` i `runCardAction`; nowe `headerCardActions(id)` i `runHeaderCardAction(id, kind)`.

Wersje: `npm run podbij-wersje`; pakiet offline wizyt przebudowany `node tools/build-visit-ui-precache.mjs --write` (`precache-a8c2302fe046`; SW 1.1.746 zajął #1266). Strażnicy: `tests/e2e/okienko-pacjenta-mobile.spec.mjs`, `tests/unit/chip-karta-pacjenta.test.mjs` (wariant komputera bez zmian).

## Łatka P-OKIENKO-POZA i P-MENU-WYJSCIE — okienko pacjenta i menu boczne (`vilda_chrome.js` 408 → 409, `vilda_chrome.css` 70 → 71, SW 1.1.750, 2026-12-12, decyzja właściciela)

Polecenie właściciela (2026-12-12): dotknięcie poza okienkiem pacjenta ma je zamykać, menu boczne ma się chować tą samą animacją, którą się pokazuje; „tak wdrażaj”. **Zmiana kliniczna: NIE.** Przyczyny, pomiar i testy: `docs/clinical/ALGORITHMS.md`, P-OKIENKO-POZA i P-MENU-WYJSCIE. Zmiana wprost w artefakcie, bez ponownej minifikacji; plik pozostaje ASCII, region `var Ch_deliveryOwner=` … `function Ch_bindVault(` bez zmian.

- `vilda_chrome.js`: nowe `Ch_outsideDocs`, `Ch_outsideTap`, `Ch_watchOutside`, `Ch_unwatchOutside` przed `te()`; `it()` po `O=true` woła `Ch_watchOutside()`, `te()` zaczyna od `Ch_unwatchOutside()`. Nowe `Cm_drawerParts`, `Cm_drawerLeave`, `Cm_drawerLeaveStart`, `Cm_drawerLeaveStop` przed `ee()`; `nt()` i `ee()` zamiast czyszczenia `__vildaCloseTimer` wołają `Cm_drawerLeaveStop`; `ee()` ustawia `hidden` od razu tylko bez animacji wyjścia.
- `vilda_chrome.css`: `.chrome-drawer.is-closing`, `@keyframes chrome-drawer-leave` i `chrome-drawer-backdrop-leave`, reduced motion dla obu; `-webkit-tap-highlight-color: transparent` w `.chrome-drawer-backdrop` (także `design-system/src/partials/G11.css`).

Wersje: `npm run podbij-wersje` (`vilda_chrome.js` 408 i SW 1.1.749 zajął #1268, P-NAGLOWEK-SZYBKI-POWROT); pakiet precache wizyt sprawdzono przez `node tools/build-visit-ui-precache.mjs` — bez zmian. Strażnicy: `tests/e2e/okienko-poza-menu-wyjscie-mobile.spec.mjs`, `tests/unit/okienko-pacjenta-poza.test.mjs`, `tests/unit/chrome-menu-nawigacja-klawiatura.test.mjs` (P-MENU-WYJSCIE), `tests/e2e/menu-motion-mobile.spec.mjs`.

## Łatka P-NAGLOWKI-TELEFON-A — nagłówki Karty pacjenta i Bazy pacjentów na telefonie (`vilda_home_gabinet.js` 45 → 46, `vilda_home_gabinet.css` 23 → 24, `vilda_patients_list.js` 18 → 19, `vilda_patients_list.css` 16 → 17, SW 1.1.755, 2026-12-13, decyzja właściciela)

Decyzje właściciela (makieta „Nagłówki na telefonie”, 2026-12-12/13): wariant A dla Karty i Bazy, w Bazie bez przycisków „Wszyscy / Z bazy / Spoza bazy” z liczbami; „Gabinet” karty zostaje na telefonie jako strzałka „‹”; „wdrażaj”. **Zmiana kliniczna: NIE.** Przyczyny, pomiar i testy: `docs/clinical/ALGORITHMS.md`, P-NAGLOWKI-TELEFON-A.

- `vilda_home_gabinet.js` (plik czytelny): ikony `back` i `more`; przycisk ścieżki z `.gb-back-icon` i `.gb-back-label`, „Opcje” z `.gb-options-label` i `.gb-options-more`; `setVisitMenu` ustawia fokus na pierwszej widocznej pozycji; `ResizeObserver` nagłówka pisze `--gb-tabs-offset` (odległość zakładek od góry nagłówka, zaokrąglona w dół do 0,01 px) na `<html>` — jedyny nowy zapis stylu elementu (fixture P-STYLE 0 → 1).
- `vilda_home_gabinet.css`: w `@media (max-width:680px)` siatka nagłówka „‹ · imię · ⋯” nad zakładkami, `position: sticky` z `top` pomniejszonym o `--gb-tabs-offset`, `scroll-padding-top` od dołu przypiętych zakładek; ukryte na telefonie: „Nowa wizyta”/„Zakończ wizytę”, plakietka „Tylko odczyt”, „Edytuj wizytę”, „Zamknij kartę”, napis „Karta pacjenta”.
- `vilda_patients_list.js` (plik czytelny): ikony `chart`, `list`, `sort`; przełącznik widoku i sortowanie z ikonami (`.pt-view-label`, `.pt-sort-icon`, `.pt-sort-down`), `aria-label` „Sortowanie: …”; `phoneMedia` `(max-width:699px)` — wybór „Z bazy”/„Spoza bazy” przy rysowaniu na telefonie wraca do „Wszyscy”.
- `vilda_patients_list.css`: w widoku telefonu nagłówek w dwóch rzędach, ukryte `.pt-total` i `.pt-seg`, etykiety ikon tylko dla czytnika ekranu.

Wersje: `npm run podbij-wersje` (baza `audyt` 286059654, SW 1.1.754; 1.1.752–1.1.754 wydały wcześniej #1272, #1271 i #1274, który podniósł też `vilda_home_gabinet.js` do 45); `vilda_chrome.js` 411 i `vilda_session_bridge.js` 316 wstrzykują nowe `?v=`; piny `vilda_home_gabinet.*` w `tests/unit/sw-precache-stron.test.mjs` i `tests/unit/visit-ui-precache-pack.test.mjs`; pakiet offline wizyt przebudowany `node tools/build-visit-ui-precache.mjs --write` (`precache-b0552ca7236a`). Strażnicy: `tests/e2e/naglowki-telefon-mobile.spec.mjs` i testy dostosowane do nowego miejsca działań (lista w ALGORITHMS).

## Łatka P-PRZYPOMNIENIA-PO-PRZEBUDOWIE — Przypomnienia w Karcie po przebudowie dla tego samego pacjenta (`vilda_home_patient_native.js` 31 → 32, SW 1.1.755, 2026-12-13, decyzja właściciela)

Decyzja właściciela (2026-12-13, PR #1273): „3” — dodać poprawkę do PR nagłówków, żeby wymagane sprawdzenie „Testy przeglądarkowe i PWA” było zielone. **Zmiana kliniczna: NIE.** Przyczyna i testy: `docs/clinical/ALGORITHMS.md`, P-PRZYPOMNIENIA-PO-PRZEBUDOWIE.

- `vilda_home_patient_native.js` (plik czytelny): `select()` zapamiętuje w `view.reminderShadowed`, że przy wyborze „Przypomnień” w dokumencie był jeszcze slot poprzedniej Karty o tym samym `id`; `retire()` po usunięciu poprzedniej Karty wstawia wtedy Przypomnienia do nowej (`VildaHomeRemindersRuntime.mountOverview`), raz.
- Testy (bez zmiany aplikacji): `tests/e2e/legacy-import-intake.spec.mjs` po decyzji P-BRAMA-MIESIAC (#1204) oczekuje zapisu nowej wizyty bez okna konfliktu; `tests/support/chrome-menu-fixture.mjs` czeka na koniec wyjazdu menu telefonu (P-MENU-WYJSCIE, #1270).

Wersje: `npm run podbij-wersje` razem z P-NAGLOWKI-TELEFON-A (baza `audyt` 286059654); piny `vilda_home_patient_native.js` w `tests/unit/sw-precache-stron.test.mjs` i `tests/unit/visit-ui-precache-pack.test.mjs`; pakiet offline wizyt `precache-b0552ca7236a`. Strażnik: `tests/e2e/baza-pacjentow-nawigacja.spec.mjs:218`.

## Łatka P-ZAKONCZ-OKIENKO — „Zakończ wizytę” w okienku pacjenta na telefonie w czasie zapisu (`vilda_chrome.js` 411 → 412, `vilda_home_gabinet.js` 46 → 47, SW 1.1.756, 2026-12-13, decyzja właściciela)

Decyzja właściciela (2026-12-13, po scaleniu #1273): na telefonie „Zakończ wizytę” ma działać w czasie zapisu przez Kartę GH jak wariant B P-ZAKONCZ-AKTYWNY na komputerze; „tak”. **Zmiana kliniczna: NIE.** Przyczyna, przed i po, testy: `docs/clinical/ALGORITHMS.md`, P-ZAKONCZ-OKIENKO.

- `vilda_home_gabinet.js` (plik czytelny): `getHeaderPatient()` dostaje `finishAfterSave`; `finishOpenVisit` przepuszcza zajętą wizytę tylko przy `finishAfterSave === true`.
- `vilda_chrome.js`: `Ch_patientPopoverModel` nie wyłącza „Zakończ wizytę” przy `finishAfterSave === true`.
- Test (bez zmiany aplikacji): `tests/e2e/home-gabinet-zakoncz-aktywny-mobile.spec.mjs` dotyka „Zakończ wizytę” w okienku pacjenta zamiast ukrytego przycisku nagłówka.

Wersje: `npm run podbij-wersje` (baza `audyt` 17826d7cc, SW 1.1.755); piny `vilda_home_gabinet.js` w `tests/unit/sw-precache-stron.test.mjs` i `tests/unit/visit-ui-precache-pack.test.mjs`; pakiet offline wizyt `precache-200b91ecff4d` (`node tools/build-visit-ui-precache.mjs --write`). Strażnik: `tests/e2e/home-gabinet-zakoncz-aktywny-mobile.spec.mjs`.

## Łatka P-OKIENKO-PO-OTWARCIU — okienko pacjenta na telefonie uzupełnia się, gdy dane dochodzą po dotknięciu (`vilda_chrome.js` 412 → 413, SW 1.1.757, 2026-12-14, zgłoszenie właściciela)

Zgłoszenie właściciela (2026-12-14): okienko pod pigułką ma zawsze być „Pacjent i wizyta”, gdy pigułka pokazuje pacjenta, także gdy dane dochodzą po otwarciu. **Zmiana kliniczna: NIE.** Przyczyna, przed i po, testy: `docs/clinical/ALGORITHMS.md`, P-OKIENKO-PO-OTWARCIU. Zmiana wprost w artefakcie, bez ponownej minifikacji; plik pozostaje ASCII.

- `vilda_chrome.js`: w `Ch_refreshSaveState` nowa gałąź przed `Ch_paintVisitDetail` — otwarte okienko z pigułki nagłówka, które nie jest okienkiem pacjenta, przy `Ch_headerPatient()` różnym od `null` woła nowe `Ch_showArrivedPatient()` (za `it()`). Ono zapamiętuje element z fokusem, buduje okienko przez `it()` i oddaje fokus temu elementowi, jeśli był poza okienkiem.

Wersje: `npm run podbij-wersje` (baza `audyt` 051dbebb7, SW 1.1.756). Strażnik: `tests/e2e/okienko-pacjenta-po-otwarciu-mobile.spec.mjs`.

## Łatka P-DOCPRO-ZAPISZ-ZAMKNIJ — „Zapisz i zamknij” z DocPro po zapisie nowej wizyty (`vilda_data_import_export.js` 144 → 145, SW 1.1.758, 2026-12-14, zlecenie właściciela)

Zlecenie właściciela (2026-12-14): „Zapisz i zamknij” z DocPro w Gabinecie zamyka kartę dopiero za drugim razem, po
alercie „Formularz zmienił się…”, i zapisuje tę samą wizytę drugi raz. **Zmiana kliniczna: NIE** (integralność zapisu
wizyty). Przyczyna, reguła, przypadek i testy: `docs/clinical/ALGORITHMS.md`, P-DOCPRO-ZAPISZ-ZAMKNIJ. Zmiana wyłącznie
w czytelnym obszarze zapisu wizyty z DocPro; zminifikowana część pliku bez zmian. Wstawienie ma komentarz
`P-DOCPRO-ZAPISZ-ZAMKNIJ`. Akceptacja właściciela (2026-12-14, PR #1280): „tak, przyjmuję”.

### `vilda_data_import_export.js` (artefakt zminifikowany z czytelnymi obszarami)

| Kotwica | Co wstawiono lub zmieniono | Dlaczego |
|---|---|---|
| `docProIntakeForVisit`, `const newMeasurement=` | Było `opened.mode==="new"&&!opened.snapshotId&&current[3]!==null&&current[4]!==null`; jest `opened.mode==="new"&&current[3]!==null&&current[4]!==null` | Nowa wizyta z pomiarem bierze historię spożycia z kalkulatora Startu także po pierwszym zapisie. Kontrola strażnika po zapisie liczy wtedy odcisk tak samo jak pytanie i zapis, zamiast z sesji głównej. |

Testy: `tests/e2e/docpro-zapisz-i-zamknij.spec.mjs`, `tests/e2e/docpro-zapisz-i-zamknij-mobile.spec.mjs`
(pomocnik `tests/support/docpro-zapisz-i-zamknij.mjs`).

Wersje: `vilda_data_import_export.js` 144 → 145 (`index.html`, `docpro.html`, `kalkulator-klirens.html`, `vilda_smoke_tests.js`); precache (append-only); `SW_VERSION` 1.1.757 → 1.1.758 (+ pin w `tests/unit/klirens-ui-model.test.mjs`); `tests/fixtures/wersje-zasobow.json`. Wszystko z `npm run podbij-wersje` względem `audyt` `1840f4f`; po scaleniu `audyt` `c540882` (#1277, bez zasobów wersjonowanych) wersje bez zmian.

## Łatka P-SPOZYCIE-SESJA — sesja główna dostaje wynik obliczenia spożycia przy szybkim przejściu do innego panelu (`app.js` 245 → 246, `vilda_shell.js` 106 → 107, SW 1.1.759, 2026-12-14, decyzja właściciela)

Zlecenie właściciela (2026-12-14) po ustaleniu z P-DOCPRO-ZAPISZ-ZAMKNIJ: sesja główna zostawała z
`intake.history: null`, gdy lekarz przechodził do DocPro przed końcem obliczenia spożycia na Starcie. **Zmiana
kliniczna: NIE** (integralność sesji roboczej). Przyczyna, reguła A + B, ocena ryzyka, przypadek i testy:
`docs/clinical/ALGORITHMS.md`, P-SPOZYCIE-SESJA. Akceptacja właściciela (2026-12-14): „tak, przyjmuję regułę A + B —
wprowadź poprawkę”. Zmiany wprost w artefaktach, bez ponownej minifikacji. Oba pliki pozostają ASCII, a wstawienia mają
komentarz `P-SPOZYCIE-SESJA`.

### `app.js` (czytelny obszar kolejki obliczenia spożycia)

| Kotwica | Co wstawiono | Dlaczego |
|---|---|---|
| `vildaRunIntakeCalculationJob`, za blokiem `finally`, przed `return run.committed;` | `if(run.committed)vildaRefreshMainSessionIntake();` | Zatwierdzony wynik może przyjść po ostatnim zapisie sesji wywołanym zdarzeniem (B). |
| Za `vildaRunIntakeCalculationJob`, przed `vildaFlushPendingIntakeForVisit` | Nowa funkcja `vildaRefreshMainSessionIntake()`. Przy niepustej `window.intakeHistory` czyta sesję (`VildaPersistence.readMainSession`). Gdy sesja istnieje i jej `intake.history` albo `intake.estKcalPerDay` różni się od wyniku, woła `vildaSession.schedule(null)`. Błąd idzie do `vildaLogSwallowedCatch` (`feature: "intake-main-session-refresh"`) | Zwykły, niewymuszony zapis z dowodem aktywnego panelu brany w chwili planowania. Ukryty Start nic nie zapisuje (P-SESJA-AKTYWNY-AUTOR). |

### `vilda_shell.js` (artefakt zminifikowany)

| Kotwica | Co wstawiono | Dlaczego |
|---|---|---|
| `function Gp_f(t){var e=Gp_w(t);if(!e)return;` — przed `try{typeof e.vildaPersistFlushNow=="function"…` | `try{!Gp5_obcy(e)&&typeof e.vildaFlushPendingIntakeForVisit=="function"&&e.vildaFlushPendingIntakeForVisit()}catch{}` z komentarzem `P-SPOZYCIE-SESJA (A, …)` | Przed zapisem panelu, który oddaje sterowanie, kończy jego zaplanowane obliczenie spożycia (A). Dwa dotychczasowe zapisy wymuszone i ich kolejność bez zmian. |

Testy: `tests/e2e/spozycie-sesja-glowna*.spec.mjs`, `tests/unit/intake-restore-readiness.test.mjs` (opisy P-SPOZYCIE-SESJA)
oraz wariant „odtworzenie” w `tests/e2e/docpro-zapisz-i-zamknij*.spec.mjs`.

Wersje: `npm run podbij-wersje` względem `audyt` `5ece6e6`: `app.js` 246, `vilda_shell.js` 107, SW 1.1.758 → 1.1.759.

## Łatka P-SPOZYCIE-F5 — sesja zapisana przed końcem obliczenia spożycia ma wiersze z tabeli (`vilda_data_import_export.js` 175 → 176, SW 1.1.857, 2026-12-22, zlecenie właściciela)

Zlecenie właściciela (2026-12-22): F5 zaraz po wpisaniu pomiaru usuwało historię „Szacowanego spożycia energii”.
**Zmiana kliniczna: NIE** (integralność sesji roboczej). Przyczyna, reguła, przypadek, granice i testy:
`docs/clinical/ALGORITHMS.md`, P-SPOZYCIE-F5. Zmiana wprost w artefakcie, bez ponownej minifikacji.

### `vilda_data_import_export.js`

| Kotwica | Co wstawiono | Dlaczego |
|---|---|---|
| Przed `const CURRENT_USER_READONLY_CAPTURE=Object.freeze({});` (czytelny obszar kolektora) | Nowa funkcja `uncalculatedIntakeHistory(user)` z komentarzem `P-SPOZYCIE-F5`. Czyta niezablokowane wiersze tabeli przez `VildaEstimatedIntake.readIntakeRows`, bieżący pomiar przez `Ae` z zebranych danych `user`, a kształt nadaje `VildaEstimatedIntakeRuntime.buildEstimatedIntakeWindowHistory`. Brak tabeli, modułów albo błąd: `null` | Do końca obliczenia jedynym pełnym zapisem historii jest formularz |
| `const B={pal:…,history:Array.isArray(r.intakeHistory)?de(r.intakeHistory):` w `collectUserData` (`Ee`) | `null` → `uncalculatedIntakeHistory(S)` | Sesja główna i porównania stanu zapisu dostają te same wiersze, które zatwierdzi obliczenie |

Testy: `tests/unit/spozycie-f5-historia.test.mjs`, `tests/e2e/spozycie-f5-po-pomiarze.spec.mjs`; dostosowane pomocniki
`tests/support/spozycie-sesja-glowna.mjs` i `tests/support/docpro-zapisz-i-zamknij.mjs`.

Wersje: `npm run podbij-wersje` względem `audyt` `f80501b`: `vilda_data_import_export.js` 176, SW 1.1.856 → 1.1.857.

## Łatka P-SPOZYCIE-F5-WIERSZ — wynik spożycia sprzed usunięcia lub zmiany wiersza nie trafia do sesji (`app.js` 258 → 259, `vilda_data_import_export.js` 180 → 181, SW 1.1.875, 2026-12-23, zlecenie właściciela)

Zlecenie właściciela (2026-12-22): pomiar usunięty tuż przed F5 wracał w „Szacowanym spożyciu energii”.
**Zmiana kliniczna: NIE** (integralność sesji roboczej). Przyczyna, reguła, przypadki i testy:
`docs/clinical/ALGORITHMS.md`, P-SPOZYCIE-F5-WIERSZ. Zmiana wprost w czytelnych fragmentach, bez ponownej minifikacji.

| Plik i kotwica | Co wstawiono | Dlaczego |
|---|---|---|
| `app.js`, `debouncedIntakeCalc`, za sprawdzeniem `vildaHasIntakeCalculationDom()` | Tablica z `window.intakeHistory` trafia do `window.vildaOutdatedIntakeHistories` (`WeakSet`) | Od zmiany wiersza do końca obliczenia opisuje pomiary sprzed zmiany |
| `vilda_data_import_export.js`, za `uncalculatedIntakeHistory` | Nowa funkcja `intakeResultForCapture(user)`; `uncalculatedIntakeHistory` zwraca `undefined`, gdy tabeli nie da się odczytać | Historia i kcal/d wybierane razem; brak modułów nie usuwa historii |
| `collectUserData` (`Ee`), `const B={pal:…` | `history:…,estKcalPerDay:…` → `...intakeResultForCapture(S)` | Sesja główna i porównania stanu zapisu dostają te same wiersze |

Testy: `tests/e2e/spozycie-f5-po-pomiarze.spec.mjs`, `tests/unit/spozycie-f5-historia.test.mjs`,
`tests/unit/intake-restore-readiness.test.mjs`.

Wersje: `app.js` 258 → 259, `vilda_data_import_export.js` 180 → 181 (`index.html`, `docpro.html`, `kalkulator-klirens.html`, `vilda_smoke_tests.js`); precache append-only; `SW_VERSION` 1.1.874 → 1.1.875; `tests/fixtures/wersje-zasobow.json`. Wszystko z `npm run podbij-wersje` względem `audyt` `dd949d7`.

## Łatka P-ZAKONCZ-WIZYTE-ODCISK — porównanie archiwum wizyty pomija odcisk obliczeń zaawansowanego wzrastania (`vilda_data_import_export.js` 146 → 147, SW 1.1.763, 2026-12-14, decyzja właściciela)

Decyzja właściciela (2026-12-14): „ZW 1–2 według rekomendacji”. **Zmiana kliniczna: NIE.** Przyczyna, reguła, skutki
i testy: `docs/clinical/ALGORITHMS.md`, P-ZAKONCZ-WIZYTE-ODCISK. Zmiana wprost w czytelnym obszarze artefaktu, bez
ponownej minifikacji; wstawienie ma komentarz `P-ZAKONCZ-WIZYTE-ODCISK`.

### `vilda_data_import_export.js` (czytelny obszar porównania archiwum wizyty)

| Kotwica | Co wstawiono | Dlaczego |
|---|---|---|
| `function visitArchiveKey(payload)`, po `delete content._contentAtISO;`, przed `return JSON.stringify(content,` | Gdy `content.advanced.data` ma `calculationFingerprint`: płytka kopia `data` bez tego pola i nowe `content.advanced` z tą kopią | Odcisk to pochodny znacznik danych wejściowych obliczenia; przeliczenie po zapisie (data pomiaru wizyty) zmieniało tylko jego i „Zakończ wizytę” kończyło się bez komunikatu |

Testy: `tests/e2e/home-gabinet-zakoncz-wizyte-odcisk.spec.mjs`.

Wersje: `npm run podbij-wersje` względem `audyt` `8942efe` (po #1284): `vilda_data_import_export.js` 147, SW 1.1.762 → 1.1.763.

## Łatka P-GH-DO-KARTY-5A — GH w DocPro tylko do odczytu; skok do punktu GH prowadzi do Karty (`vilda_auth_ui.js` 613 → 614, SW 1.1.764, 2026-12-13, decyzje właściciela E5 3–10 i 5A 1–12)

Decyzje właściciela: E5 1–16 (2026-12-12, makieta etapu 4c, plansze E5-5 do E5-10) i odbiór wykonania „5A 1–12 według rekomendacji” (2026-12-13, plansze 5A1–5A8). Plan: `docs/GH_DO_KARTY_PLAN.md`, etap 5a; opis: `docs/clinical/ALGORITHMS.md`, P-GH-DO-KARTY-5A. Zmiana wprost w artefakcie, bez ponownej minifikacji; każda kotwica występuje dokładnie raz. Pliki czytelne tej zmiany (`gh_therapy_monitor.js`, `gh_igf_therapy.js`, `vilda_patient_treatment_ui.js`, `vilda_gh_punkty_karta.js`, `vilda_gh_wydanie_karta.js`, `vilda_gh_punkt_z_wiersza.js`, `vilda_home_growth.js`, `vilda_home_patient_native.js` i ich CSS) nie są artefaktami.

| Kotwica | Było | Jest | Dlaczego |
|---|---|---|---|
| lista notatek, wpis z `_ghFromPoint` | `text:"Wpis kontrolny z DocPro"` | `text:"Wpis kontrolny leczenia GH"/* P-GH-DO-KARTY 5a (E5 10) */` | Wpis kontrolny powstaje teraz w Karcie („Wydanie leku” › „Zaplanuj kontrolę”). |
| edytor notatki, przycisk skoku | `text:"↗ Trend dawki / punkt GH"` | `text:r&&r.ghPointId?"↗ Pokaż punkt leczenia":"↗ Trend dawki / punkt GH"/* P-GH-DO-KARTY 5a (E5 9) */` | Notatka z punktem prowadzi do wiersza punktu (5A 9: notatka bez punktu zostaje przy trendzie). |
| karta GH, kurs bez Włączenia | `Dopisz punkt „Włączenie leczenia” w DocPro (monitor terapii), by liczyć czas leczenia, ` | `Dopisz punkt „Włączenie leczenia” w „Punktach leczenia”, by liczyć czas leczenia, ` | Punkty zmienia się tylko w Karcie (E5 10). |
| `Gr(t,a)` (skok do punktu GH) | `async function Gr` — zamiar `gh-jump` przez `VildaUiIntents.prepare` i przejście do DocPro (mostek powłoki, hash albo `docpro.html`) | `function Gr` — dla okna, okna nadrzędnego i jego ramek (to samo pochodzenie; każde okno raz): `VildaPatientTreatment.showGhPoint(t, String(a))`, potem `se(t,null,null,{activeTab:"leczenie",widokGh:"punkty"})` | Skok kończy się w Karcie na „Punktach leczenia” z podświetlonym wierszem (E5 9, 5A 5). Wywołanie w pamięci, bez zapisu w `sessionStorage`; zamiar `gh-jump` zostaje dla skoku do leczenia otyłości w DocPro (`vilda_cykle_leczenia.js`). Zastępuje drogę opisaną w P-NOTATKI-3 (G27c). |
| `openPatientInHome(patientId, intent, section, focusNoteId)` (część czytelna) | — | na początku: `if (section === 'leczenie') section = 'treatment';` | Karta w Gabinecie nazywa sekcję leczenia `treatment`, Karta w oknie — `leczenie`; skok z Gabinetu otwiera właściwą sekcję. |

**Granice.** Natywny blok Karty i sejf bez zmian; `gh-jump` w `vilda_ui_intents.js` bez zmian. Gdy żadne okno nie ma `VildaPatientTreatment.showGhPoint`, `se()` i tak otwiera Kartę na „Leczeniu” (bez podświetlenia). Testy: `tests/unit/ui-intent-auth-integration.test.mjs`, `tests/unit/skok-gh-rozgloszenie.test.mjs`, `tests/unit/karta-pacjenta-notatki-historia.test.mjs`; E2E `tests/e2e/gh-docpro-tylko-odczyt.spec.mjs`. Wersje: `npm run podbij-wersje`; łańcuch dowodowy Karty: `node tools/clinical-audit-auth-delta.mjs --write` i `node tools/update-clinical-workspace-base.mjs --write`; pakiet wizyt: `node tools/build-visit-ui-precache.mjs --write`.

## Łatka P-GH-DO-KARTY-5A, poprawka 15 — skok z notatki do punktu GH w Karcie bez Gabinetu: „Analiza” ze wskazaniem punktu (`vilda_auth_ui.js` 613 → 614 i `vilda_auth_ui.css` 102 → 103 w tym samym PR 5a, numery nadaje `npm run podbij-wersje`; 2026-12-14, decyzja właściciela 5A14 15)

Decyzja właściciela: „5A13 1–14 i 5A14 15 według rekomendacji” (2026-12-14, plansza 5A14). Plan: `docs/GH_DO_KARTY_PLAN.md`, etap 5, „Odbiór 5A13 1–14 i 5A14 15”; opis: `docs/clinical/ALGORITHMS.md`, P-GH-DO-KARTY-5A, „Poprawka 15”. Zmiana wprost w artefakcie, w czytelnych blokach Karty (bez ponownej minifikacji); każda kotwica występuje dokładnie raz. Strona otwarta osobno (`docpro.html`, `notatki.html`, `terminarz.html`): Karta w oknie, karta GH bez gniazd Gabinetu, więc bez „Punktów leczenia” — skok z notatki kończy się w „Analizie”, w tabeli „Wskaźniki w kolejnych punktach” (obecny kurs).

| Kotwica | Było | Jest | Dlaczego |
|---|---|---|---|
| `Gr(t,a)` (skok do punktu GH) | `se(t,null,null,{activeTab:"leczenie",widokGh:"punkty"})` | `se(t,null,null,{activeTab:"leczenie",widokGh:"punkty",ghPointId:String(a)})` | Karta bez Gabinetu wie, który punkt wskazać. Gabinet otwiera Kartę po swojemu (`openPatientInHome`) i tej opcji nie czyta. |
| `Kg_poOtwarciu(kl, r)` | `kl.pokazGh(r.widokGh)` po 60 ms (bez `pokazGh` — nic) | `widokGh:"punkty"` z `ghPointId` i `kl.pokazPunktGh` → `kl.pokazPunktGh(String(id))` po 60 ms; poza tym jak dotąd | Notatka bez punktu („Trend dawki”) i Karta bez `pokazPunktGh` — bez zmian. |
| `Kl_leczenie` (wynik), `Kg_grupa` | `pokazGh` | dodatkowo `pokazPunktGh` (z `Kg_grupa` → `pokazPunkt`); `Kg_grupa` podaje `Kg_karta` listę punktów (`punkty: pts`) | Droga od otwarcia Karty do karty GH. W Gabinecie (`homeContext`) — `null`. |
| `Kg_karta(o)`, po `o.wyjscie.pokaz` | — | `if (o.wyjscie && !o.gniazda) o.wyjscie.pokazPunkt = function (idPunktu) {…}` | Stan skoku (`Kg_stanSkoku`): „jest” — „Analiza”, `Kw_skoki.get(kw).pokaz(id)`, w następnej klatce fokus na wierszu i `Kg_naSrodek`; „brak”/„wcześniejszy” — `Kg_liniaSkoku` i `o.wyjscie.pokaz("analiza")`; linia poprzedniego skoku znika. |
| po `Kg_poOtwarciu` | — | `Kg_SKOK_BRAK`, `Kg_stanSkoku`, `Kg_klatka`, `Kg_naSrodek`, `Kg_ikonaInfo`, `Kg_liniaSkoku` | Teksty i ikona jak w „Punktach leczenia” w Gabinecie (5A 8, `IKONY.info`). `Kg_naSrodek` liczy przesunięcie przewijanego przodka jak `Kl_przewin`: `Element.scrollIntoView` bywa podmieniony (`custom-fixes.js`; na telefonie nic nie robił). |
| `Kw_wiersze` | `tr` bez id punktu | `tr.setAttribute("data-kw-punkt", String(r.punkt.id))` | Wiersz wskazywany po id punktu, nie po wieku (także w Gabinecie — sam atrybut, bez widocznej zmiany). |
| `Kw_sekcja`, `pokaz(w)` i rejestracja | wiersze bez stanu skoku | `var skok = null`; wiersze punktu `skok.id` dostają `tabindex="-1"`, a do `skok.do` także `is-jump`; `Kw_skoki.set(kw, { wiersze: Kw.wiersze, pokaz(id) })` — podświetlenie na `Kw_PODSWIETLENIE_MS`, wynik: pierwszy wiersz punktu albo `null` | Podświetlenie przeżywa przełączenie widoku tabeli w ciągu 3 s; po 3 s znika (fokus i `tabindex` zostają). |
| po `var Kw_odswiez = …` | — | `var Kw_skoki = typeof WeakMap == "function" ? new WeakMap() : null; var Kw_PODSWIETLENIE_MS = 3000;` | 3 s jak `PODSWIETLENIE_MS` w `vilda_gh_punkty_karta.js`. |

`vilda_auth_ui.css` (czytelny, nie artefakt): `.vilda-kg-skok` (linia pod przełącznikiem: `var(--warning-bg)`, `#7a4b00`, ikona i tekst jak `.vpt-ghp-status.is-info`) oraz `.vilda-kw-tab tbody tr[tabindex]` (przejście tła), `tr.is-jump` (tło `var(--line-teal)`, także w wierszach nieparzystych i po najechaniu) i `tr[tabindex]:focus` (obrys `var(--border-pro)` w kolorze `var(--primary, #00838d)`, wcięty) — ten sam wygląd co `tr.is-jump` i fokus wiersza w `vilda_patient_treatment_ui.css`.

**Poprawka po przeglądzie (2026-12-14, 5A14 15).** Linia skoku stała w karcie GH między przełącznikiem a panelami widoków, poza nimi, więc zostawała widoczna w „Przeglądzie” i nad „Trendem dawki”. Teraz jest pierwszym elementem panelu widoku, w którym skok się kończy („Analiza”), i chowa się z nim — jak linia stanu w zakładce „Punkty leczenia” w Gabinecie (5A 8). Na ekranie stoi tam, gdzie dotąd (zaraz pod przełącznikiem). Bez zmiany CSS i bez nowego numeru wersji (ta sama łatka, ten sam PR 5a); każda kotwica występuje dokładnie raz.

| Kotwica | Było | Jest | Dlaczego |
|---|---|---|---|
| `Kg_karta(o)`, `o.wyjscie.pokazPunkt`, gałąź linii | `if (st.tekst) Kg_liniaSkoku(karta, seg, st.tekst); o.wyjscie.pokaz("analiza");` | `o.wyjscie.pokaz("analiza"); if (st.tekst) Kg_liniaSkoku(karta, panele.filter(function (p) { return !p.hidden; })[0] \|\| null, st.tekst);` | Najpierw wybór widoku („Analiza”; karta bez niej — „Przegląd”, jak dotąd), potem linia w jego panelu. |
| `Kg_liniaSkoku(karta, seg, tekst)` | `karta.insertBefore(linia, seg.nextSibling)` | `Kg_liniaSkoku(karta, widok, tekst)`: `if (!widok) return null; widok.insertBefore(linia, widok.firstChild)` | Linia należy do widoku i chowa się z nim; panele idą zaraz po przełączniku, a ukryte nie zajmują miejsca. |

Testy: `tests/unit/karta-leczenie.test.mjs` („punktu nie ma na liście …”, „linia skoku chowa się z „Analizą” …”), E2E `tests/e2e/gh-skok-karta-bez-gabinetu.spec.mjs` (komputer i telefon 390 px). Opis: `docs/clinical/ALGORITHMS.md`, P-GH-DO-KARTY-5A, „Poprawka 15 — po przeglądzie”.

**Pusta lista punktów (2026-12-14, decyzja właściciela 5A18 4, plansze 5A16 i 5A18).** Gdy zakładka „Leczenie” Karty bez Gabinetu nie ma karty GH z wyjściem skoku (na liście nie ma żadnego punktu, same uszkodzone wpisy albo karta GH się nie złożyła), skok z notatki pokazuje tę samą bursztynową linię na górze zakładki, nad „Rozpoznaniami pacjenta”, a fokus trafia na zakładkę „Leczenie”. Bez nowego numeru wersji (ta sama łatka, ten sam PR 5a); każda kotwica występuje dokładnie raz.

| Kotwica | Było | Jest | Dlaczego |
|---|---|---|---|
| `Kl_leczenie` (wynik) | `pokazPunktGh: gh && gh.pokazPunkt ? gh.pokazPunkt : null` | `pokazPunktGh: gh && gh.pokazPunkt ? gh.pokazPunkt : (o.homeContext ? null : Kg_skokBezKarty(tresc, zakladka, s.ghTherapyPoints))` | Skok ma dokąd trafić także bez karty GH; Gabinet bez zmian. |
| `Kl_leczenie`, `uloz()` | `jest` = dzieci treści bez `rozp.el` | dodatkowo bez elementu `className === "vilda-kg-skok"` | Linia skoku nie jest blokiem zakładki i nie wymusza przestawiania bloków. |
| przed blokiem P-GH-WSKAZNIKI (po `Kg_liniaSkoku`) | — | `function Kg_skokBezKarty(tresc, zakladka, punkty)` → `function (idPunktu)`: `Kg_stanSkoku(punkty, null, id)`; „brak” — `Kg_liniaSkoku(tresc, tresc, tekst)`, `Kl_przewin(zakladka.parentNode)`, `zakladka.focus({ preventScroll: true })`; inaczej `Kg_liniaSkoku(tresc, null, "")` (linia poprzedniego skoku znika) | Ta sama linia i te same teksty co w „Analizie” karty GH; treść zakładki poza dokumentem — nic. |

`vilda_auth_ui.css`: `.vilda-kl-tresc > .vilda-kg-skok { margin: 0; }` — odstęp pod linią daje `gap` treści zakładki (18 px), jak między blokami.

Testy: `tests/unit/karta-leczenie.test.mjs` („5A18 4 — zakładka „Leczenie” bez karty GH”), `tests/unit/home-patient-native-diary-boundary.test.mjs` (wynik `Kl_leczenie` z produkcyjnego kodu: Gabinet — `pokazPunktGh` null, Karta bez Gabinetu — skok z tą samą treścią, zakładką i listą punktów; atrapa `Kg_skokBezKarty` w kontekście testu), E2E `tests/e2e/gh-skok-karta-bez-gabinetu.spec.mjs` („5A18 4: pusta lista punktów …”, komputer i telefon 390 px). Opis: `docs/clinical/ALGORITHMS.md`, P-GH-DO-KARTY-5A, „Poprawka 15 — pusta lista punktów”.

**Granice.** Karta w Gabinecie (powłoka, Start), natywny blok Karty, sejf, zapis i synchronizacja bez zmian; notatka bez punktu — „Trend dawki” jak dotąd. Testy: `tests/unit/karta-leczenie.test.mjs` („P-GH-DO-KARTY 5a, poprawka 15 …”), `tests/unit/skok-gh-rozgloszenie.test.mjs`, `tests/unit/search-return-auth.test.mjs`, `tests/unit/ui-intent-auth-integration.test.mjs` (opcje `se()` z `ghPointId`); E2E `tests/e2e/gh-skok-karta-bez-gabinetu.spec.mjs` (komputer i telefon 390 px) i KG-10 w `tests/e2e/karta-leczenie-etap3.spec.mjs`. Po `npm run podbij-wersje`: `node tools/clinical-audit-auth-delta.mjs --write` (warstwa bieżąca Karty; po tej łatce odświeżona lokalnie) i `node tools/update-clinical-workspace-base.mjs`.

## P-TOZSAMOSC-ZAPISU (2026-12-15)

Źródłem są publikowane pliki. W `vilda_data_import_export.js` odrębne kontrole chronią wczytanie
(`runAcceptedPatientLoad`), zapis roboczy (`oe`, `mergeMainSessionOwnedFields`) i zapis w bazie
(`BdupId`, `prepareNativeSaveCarry`, `qe`). Przy imporcie pliku `Ye` przekazuje do porównania
lokalnego formularza nazwę i pola osoby. Identyfikator z pliku nadal obsługuje `forImportedFile`.
W `vilda_visit_context.js` moduł pamięta w RAM źródło jawnego przejścia przez „Nowy pomiar”.
W `vilda_home_encounter.js` Szybka ścieżka sprawdza nadal otwartą wizytę w procedurze zapisu.
Zmiany nie wymagają kompilacji. Po `npm run podbij-wersje` odtwórz pakiet poleceniem
`node tools/build-visit-ui-precache.mjs --write`.

## P-AWARIA-SZKICU (2026-12-15)

Źródłem są publikowane pliki. W `vilda_data_import_export.js` zapis kopii roboczej sprawdzają
`writeMainDraft` oraz `finalizeAcceptedPatientLoadCarry`. W odtworzeniu `Fe` najpierw sprawdza
właściciela kopii. W `vilda_shell.js` funkcja `Gp_f` informuje powłokę o odmowie, zanim `w`
odda formularz następnej stronie. Wersje ustala `npm run podbij-wersje`. Nie ma kroku kompilacji.

Znacznik wersji formularza powstaje w `vilda_home_encounter.js` (`draftForSession`).
`vilda_data_import_export.js` przenosi go w lokalnej kopii formularza.
`vilda_ui_intents.js` zachowuje identyfikator wersji w szyfrowanej sesji edycji.
`resumeEncounter` sprawdza kopię i wersję w sejfie. W `vilda_shell.js`
`Sm_receiptCurrent` sprawdza właściciela rozpoczętego zapisu także po zmianie strony.
Po `npm run podbij-wersje` odtwórz pakiet interfejsu wizyty poleceniem
`node tools/build-visit-ui-precache.mjs --write`.

### Odtwarzanie szkicu bez otwartej karty (2026-12-16)

Przy pierwszym odtworzeniu formularz może już zawierać dane ze wspólnych pól.
W `vilda_data_import_export.js` funkcja `restoreKeptFormVisit` sprawdza wtedy
bieżące konto, sesję, aktywny panel i niezmienioną kopię. Wyłącznie w powłoce
`sameKeptVisitForm` uwzględnia brak kontrolek dostępnych na drugiej stronie
i ich wartości domyślne. Porównanie odbywa się na kopiach. Dane osoby, pomiary,
samodzielne wpisy w historii i punkty leczenia nadal muszą się zgadzać.
Po edycji przed odtworzeniem nie wolno w ten sposób przejąć identyfikatora wizyty.

Dla planu automatycznego bez własnego celu DocPro sprawdza najpierw obie
wartości PAL. Jeśli w zapisie widnieje `light`, funkcja porównująca sprawdza
w `energyBuildPlanReductionState`, czy Start miał ten poziom jako rekomendowany
albo jedyny dostępny. Używa trybu podglądu bez zmian w interfejsie i zapisie.
Nie zmienia obliczeń ani zaleceń. Przejście przez menu i powrót z tym samym
identyfikatorem wizyty sprawdza `powloka-powrot-bez-animacji.spec.mjs`.
Tuż po F5 Start nie ma jeszcze żadnej diety, bo listę wypełnia pierwsze
przeliczenie planu. `sameKeptVisitForm` pomija wtedy dietę domyślną z sesji,
ale nie dietę wybraną przez lekarza (P-SPOZYCIE-F5-PAL w `ALGORITHMS.md`).
Dietę wybraną przez lekarza oddaje od razu wspólny stan (`keepChosenDiet`),
a kopia nazwiska w wynikach wzrastania ma w szkicu i w zapisie zawsze wartość
z pola (P-SPOZYCIE-F5-DIETA).
Po zmianie tego fragmentu aktualizujemy też wzorzec w
`tools/apply_restore_result_batching.mjs` i sprawdzamy go z opcją `--check`.

Przy osobno wybranym PAL spożycia formularz DocPro nie ma pola
`intakePal`. Dla szkicu bez kartoteki porównanie uwzględnia ten wybór
dopiero po potwierdzeniu całego zapisu Startu. W `vilda_shell.js`
`Sw_invalidate` pamięta rodzaj formularza klinicznego i licznik jego
poprzedniej aktywacji. Przejście przez Notatnik lub Jednostki lab.
zachowuje obie informacje. `Sw_confirmsStartDraft` sprawdza dla DocPro
źródło ze Startu. `Sw_confirmsRenalDraft` sprawdza dla Klirensu poprzedni
Start lub DocPro. Jeśli w kopii jest sekcja Klirensu, a DocPro nie ma
jej w formularzu, `Sw_confirmsDocproDraft` sprawdza poprzedni Start
lub Klirens. Wszystkie trzy funkcje przez `Sw_confirmsDraft` sprawdzają
oba dokumenty w tej samej powłoce, ich aktywacje i konto.
W `vilda_data_import_export.js` funkcje `confirmedDraftSource` i
`confirmedDraftFields` porównują zapis, jego ponowny odczyt, identyfikator
wizyty i pola poprzedniej strony. DocPro porównuje też kopię uzupełnioną
o pola, których nie ma w swoim formularzu. Jeśli zapis zawiera sekcję
`clcr` z wynikiem albo wyborem, wymagana jest identyczna kopia w osobnej
sesji Klirensu. Gdy wizytę przejmuje sam Klirens (trzeci argument
`confirmedDraftSource`), poprzednia strona pomija to jedno porównanie,
a wykonuje je Klirens w `keptRenalSpecimenMatches`. Zdążył już bowiem
zapisać własny pusty formularz z nowym czasem, a bez jego pól poprzednia
strona nie odróżni pustej kopii od danych.
`keptRenalFieldsMatch` służy zarówno do porównania przy otwieraniu
Klirensu, jak i do potwierdzenia jego zapisu po przejściu do DocPro.
Porównanie nowego odczytu pól pomija wyłącznie czas utworzenia tej
kopii. Oba zapisy muszą mieć zgodną całą treść wraz z czasem.
W `vilda_panel_pacjent.js`
`previousAnonymousDraftSource` potwierdza pochodzenie zapisu bez nadania
ukrytej stronie prawa do zapisu. Po odświeżeniu nie ma już poprzedniego
dokumentu. Do pierwszego wyjścia z panelu klinicznego zastępuje go wizyta
zapamiętana w `vildaShellDraftVisitV1` (`Sw_rememberDraft`,
`Sw_storeDraftProof`, `Sw_confirmsReloadedDraft`; P-POWROT-SZKIC w `ALGORITHMS.md`;
zapis tylko przy opuszczaniu strony, odczyt tylko po odświeżeniu,
więc kopia karty go nie przyjmuje): to samo konto,
ta sama wizyta, brak karty i niezmieniony szkic. Start po powrocie z Klirensu
lub DocPro korzysta z `Sw_confirmsReturnDraft`. Strona otwarta bez powłoki
porównuje sam szkic (`ownPageDraft`). Wspólne pola bez identyfikatora
wizyty nie wystarczą. Ochronę sprawdzają `gh-startup-restore.test.mjs`
i `shell-session-writer-handoff.test.mjs`.

Klirens może zapisać własny pusty formularz, zanim nastąpi porównanie ze szkicem
ze Startu, także przed odtworzeniem wieku i pomiarów. Przy następnym starcie strony
odtwarza tę kopię i zachowuje obok pól ich wartości domyślne (`preservedInputs`),
a po odświeżeniu Startu pusta sekcja `clcr` jest też w głównym szkicu. Puste
formularze nie wykluczają przejęcia wizyty, jeśli żaden z nich nie zawiera wyniku
ani wyboru, a ich pola osoby i pomiarów są puste albo zgodne z widocznymi. Wynik
badania (także zero), wybrany wzór, zachowany wynik albo dane innej osoby nadal je
wykluczają. Warunek jest w `keptRenalSpecimenMatches`, a przypadki
w `gh-startup-restore.test.mjs` i `powloka-powrot-bez-animacji.spec.mjs`.

Właściciela szkicu sprawdzamy także przed potwierdzeniem planu i przy konflikcie
planów. Treść szkicu pozostaje wtedy niedostępna. Gdy zapis blokuje kilka przyczyn,
konflikt właściciela ma pierwszeństwo przed oczekiwaniem na plan. Sprawdza to
`klirens-szkic-wlasciciel-plan.test.mjs`.

Przed pierwszym zapisem `prepareNativeSaveCarry` sprawdza, czy pozostała dokładnie
ta sama kopia. Jeśli `canContinueDraft` odrzuci zapis z aktywnego formularza
zalogowanej osoby, `oe` zgłasza niepotwierdzony zapis powłoce. W DocPro monitor GH
pozostaje tylko do odczytu. Edycję przy przełączaniu stron sprawdzają testy
starszego trybu. Test `powloka-szkic-bez-karty.spec.mjs` sprawdza zwykły tryb
po odświeżeniu Startu i obie kartoteki kontrolne.

### Podpowiedź w DocPro i starsza wizyta bez wersji (2026-12-17)

Przy ponownym odtworzeniu pól w aktywnej ramce powłoki `vilda_persist_runtime.js`
sprawdza w `Pp_currentLegacyComparison`, czy starszy zapis bez pola `version`
jest dokładnie tą kopią, którą edytor ma już w pamięci. Sejf musi być otwarty,
panel uprawniony do zapisu, a kartoteka i identyfikator wizyty wyznaczonej przez
sejf (`legacy-inferred`) zgodne w formularzu i kopii roboczej. Wtedy `Oe`
zachowuje dane do porównania. Bez nich kolejny autozapis tracił powiązanie
z wizytą i blokował przejście na Start. Nie zmieniamy formatu danych ani
zasad odmowy zapisu obcej kopii. Test `powloka-docpro-stara-wizyta.spec.mjs`
wybiera osobę z podpowiedzi i sprawdza poprawny powrót oraz odmowę po
podmianie szkicu. Źródłem jest plik publikowany, wersje ustala
`npm run podbij-wersje`.

## Terminarz i Dokumenty (2026-12-15)

Źródłem są publikowane pliki. W `vilda_terminarz.js` funkcje `TzReadRecipients` i
`TzRecipientDirectory` sprawdzają oba rejestry osób. `TzNoteOpening` i `TzBindNoteDraft`
łączą formularz terminu ze wspólnym edytorem w `vilda_auth_ui.js` (`ga`,
`CareOpenLegacyNoteEditor`). `TzOpenFullEditor` przekazuje zmiany z szybkiego formularza.
`TzUpdateNote` zleca sejfowi sprawdzenie wersji przy poprawce terminu i wpisu na liście.
W `vilda_patient_documents.js` funkcje `owner`, `sameOwner`
i `current` sprawdzają, czy podsumowanie dotyczy nadal tej samej osoby i wizyty.
Po `npm run podbij-wersje` odtwórz warstwę Karty poleceniem
`node tools/clinical-audit-auth-delta.mjs --write` i sprawdź pakiet wizyt
poleceniem `node tools/build-visit-ui-precache.mjs`.

## Terminarz i zmiana osoby (2026-12-15)

Źródłem jest publikowany plik `vilda_terminarz.js`. W funkcji `He` funkcje
`capturePatient` i `showPatient` obsługują pola i stan sterujący formularza.
`searchRecipient` i `chooseRecipient` rozdzielają szkice. `recipientCurrent` sprawdza
odbiorcę przed zapisem i przejściem do `TzOpenFullEditor`. W `Dr` wybór osoby z
`bindWaitlistPatientPicker` oddziela notatkę i priorytet. Próby na fikcyjnych kartotekach
obejmują `terminarz-szkice-pacjentow.spec.mjs`, `terminarz-tozsamosc.spec.mjs`,
`terminarz-transakcje.spec.mjs` i `terminarz-listy-stale.spec.mjs`.
W publikowanym `vilda_auth_ui.js` funkcja `CareOpenLegacyNoteEditor` rozpoznaje
przekazanie z krótkiego formularza przez `calendarHandoff` i aktywne powiązanie
z Terminarzem. Po `npm run podbij-wersje` uruchom
`node tools/build-visit-ui-precache.mjs --write` i `node tools/clinical-audit-auth-delta.mjs --write`.

## Powrót do Jednostek lab. i zapis Klirensu (2026-12-15)

Uzupełnienie z 2026-12-16. W publikowanym `przelicznik-jednostek.html` funkcja
`onValueChange` zapamiętuje powiązanie z wizytą. W `lab_pin_result.js` odczytuje
je `V` z `captureMeasurement`, a `PpApply` i `PpDialogSync` pilnują przycisków.
Po korekcie wizyty reguła dla `#labVisitNotice` w `inline_przelicznik_jednostek_00.css`
ukrywa ocenę i przeliczenia poprzedniego wpisu.
W funkcji zapisu `A` wywołanie `visitBinding.save(r,p)` otrzymuje trzeci argument
`t.isCurrent` do sprawdzenia otwartego okna. W `vilda_lab_packages.js` decydują
`reviewRequired`, `refresh` i `setMode`. W `vilda_home_encounter.js` funkcja
`captureBinding` weryfikuje wersję przez `captureLabVersion`. W `vilda_shell.js` funkcja `Sm_bind` przekazuje
do Lab sygnał o zmianie wizyty bez danych osoby, a `Sm_captureLabReturn` sprawdza
wersję także przy powrocie do panelu. Funkcje `matches` i `persist` sprawdzają daty urodzenia
w Szybkiej ścieżce. Obie daty pokazuje `chooseRapid` w `vilda_home_gabinet.js`.
Zmiany wprowadzamy bezpośrednio w tych plikach bez ponownej minifikacji.

Źródłem są publikowane pliki. W `vilda_shell.js` funkcje `Sm_captureLabReturn` i
`Sm_readyDocumentationBinding` weryfikują powrót. Korzysta z nich `captureLabVisit`
w `lab_pin_result.js`. Stan zapisu obu zakładek udostępnia `vilda_lab_packages.js`.
Przed zmianą osoby lub wizyty sprawdzają go `vilda_home_gabinet.js`,
`vilda_home_encounter.js` i `vilda_unsaved_guard.js`.
W `clcr_ui_workflow.js` zapis chronią `patientOwnsCalculation` i `runSaveOperation`.
W `vilda_persistence_adapter.js` funkcje `readSessionDraft`, `ke` i `Ke` odróżniają
brak szkicu od błędu odczytu przy sprawdzaniu właściciela w Lab i Klirensie.
W `vilda_data_import_export.js` funkcje `beginAcceptedPatientLoadApply` i
`runAcceptedPatientLoad` przekazują pomiar po potwierdzeniu wyboru osoby.
`get-persistence-clcr-reset` pobiera tylko nazwy pól poprzedniego pomiaru.
Format `vildaClcrSessionV1` pozostaje bez zmian.
`currentMainRestoreFormBasis` pomija czas utworzenia kopii `clcr.savedAtISO`
przy porównywaniu kolejnych odczytów formularza. Zapisany szkic nadal sprawdzamy
w całości.
Przy pierwszym zapisie po odtworzeniu anonimowego formularza funkcja
`rememberAcceptedMainRestoreCarry` zachowuje w pamięci numer wczytania i kontekst
powłoki. W Klirensie `acceptSiblingPatientSave` sprawdza te dane i porównuje
próbkę z potwierdzeniem zapisu zwróconym przez `getCommittedSaveWitness`.
Po `npm run podbij-wersje` odtwórz pakiet poleceniem
`node tools/build-visit-ui-precache.mjs --write`.

## Kilka kart przeglądarki (2026-12-15)

Źródłem reguły rozpoznawania nadawcy `vilda:sharedLoadSeq` jest `sessionLoadNotice`
w `vilda_persistence_adapter.js`. Rozpoznanie wymaga oddzielnej sesji formularza
i zapisanego identyfikatora karty. Funkcja `tt` w `vilda_data_import_export.js`
powiadamia powłokę o własnym wczytaniu synchronicznie przez `vilda:explicit-form-load`.
Przesyła dotychczasowy znacznik karty i licznika lub wartość pustą przy błędzie.
W `vilda_shell.js` odczytują go `Sc_watch` i `Sp_loadSequence`. Żaden nowy klucz
nie trafia do pamięci trwałej.

Własne kontrole aktualności zachowują `Gv_initialVisitCurrent` w `vilda_chrome.js`,
`current` w `vilda_patient_documents.js` i `isCurrent` w `vilda_centile_live_data.js`.
Po `npm run podbij-wersje` odtwórz pakiet przez
`node tools/build-visit-ui-precache.mjs --write`.

## Równoległy zapis wizyty (2026-12-15)

Po warstwie `tools/notebook-vault-delta.mjs` narzędzie `tools/visit-commit-vault-delta.mjs`
włącza `tools/visit-commit-vault-mutation.fragment.txt` do `vilda_vault.js`. Sprawdzenie
przez `node tools/visit-commit-vault-delta.mjs` odwraca i odtwarza zmiany z kontrolą SHA-256.
Opcja `--write` odtwarza tę warstwę. Po zmianie sejfu sprawdź także
`node tools/check_clinical_workspace_boundary.mjs` i bieżące skróty w
`runtime/clinical-workspace-v1/manifest.json`.

`vilda_home_encounter.js` wiąże formularz z treścią wizyty w sejfie. Po odświeżeniu
strony skrót jest dostępny w zaszyfrowanej intencji `open-encounter` z `vilda_ui_intents.js`.
`vilda_data_import_export.js` i `vilda_shell.js` rozdzielają zgodę na zapis
od odbioru jego potwierdzenia. Korekta GH przechodzi przez `vilda_gh_punkty_karta.js`.

## Terminarz i ochrona serii (2026-12-16)

Po warstwie `tools/visit-commit-vault-delta.mjs` narzędzie `tools/calendar-note-vault-delta.mjs`
włącza `tools/calendar-note-vault-mutation.fragment.txt` do `vilda_vault.js`. Opcja
`--write` odtwarza tę warstwę. Po zmianie sprawdź ją przez
`node tools/calendar-note-vault-delta.mjs` oraz `node tools/visit-commit-vault-delta.mjs`.
Zweryfikuj skróty w `runtime/clinical-workspace-v1/manifest.json` przez
`node tools/check_clinical_workspace_boundary.mjs`.

W `vilda_terminarz.js` funkcja `TzReadSeries` sprawdza całą serię przed filtrowaniem,
a `TzWriteSeries` zachowuje plan ponowienia w otwartym formularzu. Testy obejmują
`tests/unit/vault-terminarz-serie.test.mjs`, `tests/e2e/terminarz-transakcje.spec.mjs`
i `tests/e2e/terminarz-seria-mieszana.spec.mjs`.

## Właściciel epikryzy (2026-12-16)

Zmiana bezpośrednio w pliku wykonawczym `vilda_epicrisis_ui.js`. Przy odtwarzaniu
z wcześniejszej wersji zachowaj blok od `var y = null, prefill = null` do `Le`
razem z obsługą zdarzeń i zamykania w `ae`. Oba wejścia do kreatora wywołują
`Le`. W Gabinecie `openWizard` pobiera dane otwartej wizyty z
`VildaPerinatalSource.visitPayload`. Na klasycznej karcie `readPrefill` sprawdza,
czy odpowiedź sejfu jest aktualna. Zachowaj wywołania `currentWizard` w obsłudze
kroków, generowania, kopiowania i pobrania, w tym w kontynuacjach asynchronicznych
`Ve`. W `vilda_home_growth.js` funkcja `openEpicrisis` przekazuje odmowę otwarcia.

Po `npm run podbij-wersje` odtwórz pakiet poleceniem
`node tools/build-visit-ui-precache.mjs --write`. Ochronę sprawdzają
`tests/e2e/epikryza-pacjent.spec.mjs` i `tests/e2e/epikryza-docx.spec.mjs`.

## Historia pojedynczego pomiaru (2026-12-16)

Po warstwie `tools/calendar-note-vault-delta.mjs` odwracalna warstwa
`tools/measurement-history-vault-delta.mjs` włącza czytelne źródło
`tools/measurement-history-vault.fragment.txt` do `vilda_vault.js`.
Weryfikacja `node tools/measurement-history-vault-delta.mjs` porównuje
SHA-256 obu obrazów i sprawdza odtworzenie bajt po bajcie. Opcja `--write`
odtwarza warstwę. Po zmianie sejfu uruchom także
`node tools/update-clinical-workspace-base.mjs --write`
i `node tools/check_clinical_workspace_boundary.mjs`.

Funkcje `MeasurementTimeline` i `MeasurementSelect` korzystają z tych samych grup
pomiarów. Identyfikator `uid` dotyczy jednej obserwacji. Jego brak w drugim
wierszu wyklucza powiązanie ze wskazanym identyfikatorem, nawet gdy zgadzają się
dzień i wartości. Przy edycji dawnego wiersza bez identyfikatora sejf przypisuje
go tylko rozpoznanemu wpisowi i jego jednoznacznym kopiom. Do rozpoznania służą
wiek, wzrost i masa oraz pierwotny dzień pomiaru. Jeśli wiersz nie ma również dnia,
klucz liczbowy wystarcza jedynie przy jednoznacznym wskazaniu w całej historii.
Przy korekcie w Karcie użytkownik wpisuje wtedy rzeczywisty dzień pomiaru.
Kopia z historii spożycia wymaga zgodności identyfikatora. Wyjątek od 2026-12-22 to
„K13 w Karcie pacjenta” (ALGORITHMS.md): pewną kopię bez identyfikatora wskazuje
`MeasurementIntakeCopy`. Operacje pomijają punkty terapii GH i ich oznaczone kopie.

Karta przekazuje przez `rowRef` stan pomiaru sprzed korekty, dane identyfikujące
kartę i wizytę, wersję zapisu i skrót jego treści. `MeasurementMutation` sprawdza
odwołanie pod blokadą pacjenta i przekazuje odczytane rekordy do ponownego
sprawdzenia w transakcji zapisu. Nie zmienia zasad retencji i historii wersji.
W `vilda_auth_ui.js` odczyt daty w edytorze i akcje menu są w `hi` i `Xl`.
Na telefonie pozycja menu uwzględnia dolny pasek powłoki i jej przyciski
według `er()` i `--vilda-dol-wolny`. Test dotykowy sprawdza widoczną granicę
paska i rzeczywiste naciśnięcie akcji.
W `vilda_centile_live_data.js` oraz w Karcie siatki zachowują wejście sprzed
rozdzielenia pomiarów na osi czasu. Po zmianie Karty lub wersji zasobów uruchom
`node tools/clinical-audit-auth-delta.mjs --write`.

`vilda_baseline_pacjenta.js` wiąże potwierdzoną korektę pomiaru w pamięci
z odświeżonym obiektem po odczycie wskazanej wersji. `vilda_dob_age.js`
w funkcji `pomiarOdtworzonejSesji` sprawdza to potwierdzenie przed użyciem
starszych danych z odtworzenia panelu. Dotyczy to jedynie wzrostu, masy
i daty pomiaru. Kontekst wizyty i dane uprawniające do zapisu pozostają
bez zmian. Źródła obu skryptów są czytelne w repozytorium.

### Wspólny identyfikator pomiaru przy „Nowym pomiarze” (2026-12-16)

W `vilda_data_import_export.js` operacja `_ensureCurrentMeasurementInHistory`
(`aa`) tworzy dla poprzedniego pomiaru jeden identyfikator i dwie odrębne
kopie wiersza w tabelach `advanced` i `growthBasic`. Do `dateISO` trafia
tylko poprawny dzień z `user.measuredAtISO`. Brakującej daty nie uzupełniamy
datą konsultacji, zapisu ani dniem obliczonym z wieku. Reguła GH
P-GH-NOWY-POMIAR nadal zapobiega dopisaniu ręcznego wiersza punktu GH,
chyba że punkt nie ma wieku kostnego tej wizyty (P-WIEK-KOSTNY-ZAPIS).
W `Lt` pomijamy pojedynczą automatyczną kopię bieżącego pomiaru z tym
samym potwierdzonym dniem, miesiącem wieku, wzrostem i masą (10 A).
Odtwarzanie chroni niezależne wiersze z własnym identyfikatorem, datą,
wiekiem kostnym lub adnotacją. Przy tworzeniu kolejnej wizyty
`monthlyArchiveSlot` zachowuje regułę P-BRAMA-MIESIAC dla pojedynczej
automatycznej lub anonimowej obserwacji. Nie wybiera spośród kilku wpisów.

`archiveObservation` przypisuje identyfikatory źródłowym wierszom starszej
karty zaawansowanej przy tworzeniu brakującej tabeli podstawowej. Bezpieczna
kopia jest możliwa, bo znamy źródło każdego nowego wiersza. Dwie już istniejące
tabele pozostają niezależne. Niejednoznaczne wpisy bez daty i identyfikatora
nadal wymagają sprawdzenia. Otwarcie i odświeżenie karty nie nadają
identyfikatorów. `prepareNewMeasurementBasicArchive` w DocPro używa
tego samego identyfikatora z obiektu właśnie wczytanego zapisu. Uzupełnia
metadane odtworzonej tabeli wyłącznie przy niezmienionej kopii roboczej.

W `growth-basic-module.js` odtworzenie wiersza podstawowego z zaawansowanego
(`Ae` → `O`) przenosi także `uid` i `dateISO`.

Po zaakceptowaniu poprawki w Karcie `vilda_baseline_pacjenta.js` przekazuje
obie wersje tej samej wizyty do `rememberCorrectedHistoryDates`. Przy
kolejnych zapisach formularza `carryCorrectedHistoryDates` chroni datę
starszego wiersza przed przywróceniem poprzedniej wartości przez otwartą
tabelę wzrastania. Potwierdzenie jest ważne w tej samej sesji sejfu i dla
tej samej wizyty tego samego pacjenta do kolejnego wczytania lub wyczyszczenia.
Każdy krok kolejnych korekt wymaga zgodności identyfikatora, wieku w miesiącach,
wzrostu i masy, również gdy kopia trafiła do `intake.history`.
Powtórzenie identyfikatora w jednej tabeli albo rozbieżne
kopie wykluczają automatyczne przeniesienie daty. Funkcja pracuje na kopii
przeznaczonej do zapisu, zachowuje pozostałe zmiany formularza i nie dodaje
wierszy.

Na samodzielnej podstronie bez trasy do Gabinetu okno pomiaru w
`vilda_auth_ui.js` (`hi`, funkcja lokalna `q`) nadaje wspólny identyfikator
wyłącznie dwóm nowym kopiom, które właśnie utworzyło. Dotychczasowy wybór
między poprawką, wpisem wstecznym i kolejnym pomiarem pozostaje bez zmian.
Po zmianie wersji pliku odtwórz warstwę Karty poleceniem
`node tools/clinical-audit-auth-delta.mjs --write`.

Przy dołączaniu wizyty w Szybkiej ścieżce `retainPatientFacts` w
`vilda_home_encounter.js` dopasowuje jeden wprowadzony wiersz najwyżej
do jednego archiwalnego, z uwzględnieniem identyfikatora oraz dnia.

Źródłami jest pięć publikowanych plików. Testy znajdują się w
`tests/unit/home-rapid-visit-save.test.mjs`,
`tests/e2e/brama-p14-miesiac-wieku.spec.mjs`,
`tests/unit/new-measurement-basic-archive.test.mjs`,
`tests/e2e/odtworzenie-wiek-pomiaru.spec.mjs` i
`tests/e2e/home-gabinet-gh-punkty-lustra.spec.mjs`.

## Równoległe korekty wizyty z różnych urządzeń (2026-12-16)

Po `tools/measurement-history-vault-delta.mjs` polecenie
`node tools/visit-correction-vault-delta.mjs --write` włącza do sejfu
`tools/visit-correction-vault.fragment.txt`. Bez `--write` polecenie sprawdza
obraz wejściowy, odwracalność zmian i oba skróty SHA-256. Po korektach
skrypt nakłada też kontrolę pierwszego zapisu. Źródłem tej ostatniej warstwy
jest `tools/visit-first-owner-mutation.fragment.txt`, a miejsca jej wywołania
określa `tools/visit-first-owner-delta.mjs`. Polecenie
`node tools/visit-first-owner-delta.mjs` odtwarza i sprawdza samą tę warstwę
w pamięci. Każdy krok wymaga zgodności wejściowego i końcowego SHA-256.
Po przebudowie bieżącej
warstwy przelicz `node tools/update-clinical-workspace-base.mjs --write`
i uruchom `node tools/check_clinical_workspace_boundary.mjs`.
Pliki Gabinetu i historii wchodzą do pakietu wizyt strony głównej. Ochrona
kopii podczas automatycznego porządkowania historii obejmuje też
`vilda_retention.js`. Przypadki testowe zawierają `tests/unit/visit-correction-sync.test.mjs`,
`tests/unit/retencja-nagrobki.test.mjs` oraz `tests/e2e/wizyta-korekty-offline*.spec.mjs`.

## Data urodzenia z zapisu wizyty (2026-12-16)

Po warstwie `clcr-merge-retry` narzędzie `tools/visit-dob-vault-delta.mjs`
dodaje do sejfu logikę z `tools/visit-dob-vault.fragment.txt` i łączy ją
z zapisem wizyty oraz kartoteki. Sprawdza SHA-256 przed zmianą i po niej.
`node tools/visit-dob-vault-delta.mjs --write` odtwarza tę warstwę,
a uruchomienie bez `--write` sprawdza wynik bez zapisu. Po przebudowie wykonaj
`node tools/update-clinical-workspace-base.mjs --write` i
`node tools/check_clinical_workspace_boundary.mjs`.

### Pierwszy zapis DocPro po potwierdzeniu kopii Klirensu

W `vilda_data_import_export.js` zachowaj sprawdzenie `renalJSON` w `oe`
i `nativeMainCarryFenceCurrent`. Przy pierwszym zapisie formularza DocPro
z potwierdzoną niepustą sekcją Klirensu (`accepted-kept-visit`) jej treść,
łącznie z czasem, musi pozostać zgodna w głównej i osobnej kopii oraz
w przygotowanym zapisie. Odrzucenie nie zmienia żadnej kopii. Aktywny
Klirens nadal może zmienić lub wyczyścić własne pola. Przy rozpoznawaniu
pustego formularza nowego Klirensu uwzględnij automatyczny wiersz
powierzchni ciała także u dorosłych. Wiersz wyniku badania, nowy kontekst
próbki lub obce dane wykluczają tę ścieżkę.

### Zablokowany ekran DocPro bez aktywnego planu PRO

W tym samym pliku `rememberLockedDocPro` i `lockedDocProCurrent` sprawdzają
ciągłość blokady, zgodność konta, niezmieniony formularz oraz oryginalny
zapis bez kartoteki. Po potwierdzeniu można opuścić sam ekran subskrypcji.
Ta ścieżka nie zapisuje danych, nie nadaje identyfikatora wizyty i nie
uznaje rozbieżnych wyników za równoważne. Utrata potwierdzenia lub edycja
wyklucza wyjście tą drogą. Kontrolują to `gh-startup-restore.test.mjs`
oraz `powloka-powrot-bez-animacji.spec.mjs`. Po zmianach odtwórz dokładny
fragment w `tools/apply_restore_result_batching.mjs` i uruchom kontrolę
z opcją `--check`.

### Ponowne sprawdzenie formularza bez karty po zwolnieniu oceny

W `vilda_save_status_indicator.js` odtwórz rozszerzenie istniejącego nasłuchu
`vilda:puberty-assessment-changed`. Zdarzenie `edit` nadal oznacza edycję.
Po `clear` wywołaj `scheduleSharedStatusReconcile()` tylko dla widocznego
formularza, który spełnia warunki `unboundRecordForm(i.NEW_PATIENT)`.
Pierwszy odczyt po usunięciu karty może wyprzedzić odłączenie oceny poprzedniej
osoby. Ponowny odczyt stosuje zwykłe kontrole właściciela i aktualnego
formularza. Nie wywołuje zapisu wizyty ani przypisania osoby. Sprawdzają to
`tests/unit/save-status-current-decision.test.mjs` i
`tests/e2e/home-gabinet-formularz-bez-karty.spec.mjs`.

### Wyłączenie synchronizacji w trakcie odczytu w tle

Warstwa `tests/fixtures/sync-disable-source-delta.json` odtwarza oba pliki
od wydania `d98d8cbdcc94c811b263c7f7e9476ad7b1e7f68c`. Dla każdego pliku
wejściem jest treść UTF-8 z `git show d98d8cbd:<plik>`. Funkcja `transformSource`
z `tools/source-byte-delta.mjs` przyjmuje tę treść, kierunek `false` i wpis
z warstwy. Kierunek `true` przywraca poprzednie wydanie. Funkcja
sprawdza SHA-256 w obu kierunkach. Poprzednie warstwy
i granicę fragmentu klinicznego nadal weryfikuje
`node tools/check_clinical_workspace_sync_boundary.mjs`.

W `vilda_sync_integration.js` pobranie w tle na komputerze prywatnym
zapamiętuje sesję i numer generacji przełącznika. Wyłączenie z Ustawień
lub innego okna unieważnia tę generację. Odczyt ponownie sprawdza też
bieżącą wartość przełącznika, zanim zdarzenie storage dotrze do okna.
W `vilda_sync.js` zabezpieczenie uzupełnia dotychczasową kontrolę sesji
podczas odczytu pełnej kopii oraz w osobistym protokole V4.
Nie zmienia ręcznego pobierania, pierwszego pobierania na nowym urządzeniu,
trybu chmurowego, tymczasowego ani reguł wysyłki. Nie cofa operacji scalania,
której wykonanie w sejfie już się rozpoczęło.

Próba regresji po błędzie HTTP 503 odkłada pobieranie, wznawia je powrotem
do okna, zatrzymuje odpowiedź na status albo zaszyfrowaną kopię i wyłącza
synchronizację w ramce. Po zwolnieniu odpowiedzi sejf pozostaje pusty.
Test sprawdza też zwolnienie blokady pobierania i tożsamość użytkownika.

### Spójność siatki przy zmianie wieku (2026-12-17)

W `vilda_advanced_growth.js` źródłem są bezpośrednio czytelne funkcje `calculateForAgeInput`,
`wt`, `refreshGrowthSource` i `calculationSourceConflict`. Pierwsza obsługuje pola lat
i miesięcy, a ostatnia czyta wybrane źródło z istniejącego odcisku obliczeń `Fp`.
Bez generatora, zmiany kolejności skryptów i modyfikacji danych referencyjnych.
Testy w `tests/unit/siatki-zmiana-wieku.test.mjs` i `tests/e2e/siatki-zmiana-wieku.spec.mjs`.

Przeliczenie w `refreshGrowthSource` pomija synchronizację wierszy i wywołanie
`refreshEstimatedIntakeVisibility`, tak samo jak odtworzenie modelu przed zapisem.
Test `tests/e2e/cel-wlasny.spec.mjs` dodatkowo potwierdza zachowanie historii masy.

Po wyczyszczeniu formularza dopasowanie pustego modelu do źródła wykonuje
również gałąź bez wieku w `updateGrowthDataSourceControls`. Obsługa
`restoreKeptFormVisit` w `vilda_data_import_export.js` i jej fragment
w `tools/apply_restore_result_batching.mjs` zachowują pierwszeństwo
potwierdzonego odczytu na ekranie subskrypcji. Kod `confirmedLockedStartDraftExit`
oraz `Sw_invalidate` w `vilda_shell.js` to bezpośrednio wykonywane źródła.
Testy w `tests/e2e/powloka-powrot-bez-animacji.spec.mjs` i w scenariuszach
`lab-session-reset` na komputerze i telefonie.

### Dokładny wiek przy pierwszym przeliczeniu odtworzonego pomiaru (2026-12-17)

Bezpośrednie źródło stanowią `restorePendingRecordDob` i wywołanie
w `restoreLoadedStateImmediately` po ustawieniu danych pacjenta
w `vilda_data_import_export.js`. Korzystają z istniejących funkcji
`vilda_dob_age.js`. Testy odtwarzania z opóźnioną datą w
`odtworzenie-wiek-pomiaru.spec.mjs` i `dob-centyle-powloka.spec.mjs`
sprawdzają stan przed i po zakończeniu opóźnionego odczytu.

### Kontrola spójności wzrostu przed zapisem (2026-12-17)

Bezpośrednie źródło stanowią funkcje `growthSourceConflict`, `prepareWorkingGrowthSource`
i `guardFirstVisitGrowth` w `vilda_data_import_export.js` oraz wywołania w `vilda_home_encounter.js`.
Korzystają z istniejącego modelu obliczeń i warunku aktualności wizyty sprawdzanego
przed zapisem. Nie wymagają generatora ani przebudowy sejfu. Test integracji z sejfem
w `tests/unit/patient-profile-vault.test.mjs` sprawdza kolejność kontroli po ochronie historii.

### Aktualizacja po logowaniu i zgoda okien (2026-12-17)

Źródłami bez oddzielnego generatora są `ios26-ui.js` (obserwacja instalacji
w `On`, sterowanie banerem i kontrola przeładowania), `inline_ustawienia_07.js`
(stan przycisku i opis w Ustawieniach) oraz `service-worker-kalorii.js`
(`checkUpdateWindows`, kontrola ważności odpowiedzi). Protokół i ograniczenia
opisano w `docs/ARCHITECTURE.md`. Próby z rzeczywistym workerem są m.in. w
`tests/e2e/pwa-update-login.spec.mjs` i `tests/e2e/baner-aktualizacji-bramka.spec.mjs`.

### Kalkulator dawki GH / IGF-1 w menu (P-GH-KALKULATOR, 2026-12-22)

`kalkulator-gh.html`, `vilda_gh_kalkulator.js` i `vilda_gh_kalkulator.css` to czytelne źródła, bez generatora; liczy
`vilda_gh_wydanie_karta.js` w trybie `kalkulator`. Ręczne łatki w plikach zminifikowanych:

- `vilda_shell.js` (128 → 129) — trasa `gh`: wpis w tabeli tras w pierwszej linii, `case "gh"` i rozpoznanie adresu
  `kalkulator-gh.html` obok `homa`; `gh` w `Sc_privateTools` (panel narzędzia zaczyna od nowa po zmianie pacjenta, konta
  albo wizyty) i na liście tras bez sejfu w `Sn_patientSourceAccount`. `Gp_f` (zapis przed opuszczeniem panelu): panel, który
  się nie wczytał, nie ma czego zapisać, więc nie zatrzymuje przejścia na inny ekran.
- `vilda_chrome.js` (450 → 451) — pozycja „Dawka GH / IGF-1” w tabeli menu w pierwszej linii i `Cm_menuRow` przed HOMA-IR
  w „Pozostałych kalkulatorach”; `gh` w wyrażeniu trasy startowej, w `Cm_localClear` („Wyczyść” w menu klika „Wyczyść
  pola”) i w `trailPages`. Zdejmowanie nasłuchów (`Ch_saveCleanup`, `sourceCleanup`) nie przerywa już pracy menu, gdy w panelu
  stoi strona błędu przeglądarki.
- `vilda_search_navigation.js` (1 → 2) — strona na liście `PATHS`, żeby wyszukiwarka i Terminarz mogły do niej wrócić.

### Łatka P-SPOZYCIE-MIESIAC (2026-12-22)

Pięć plików, po części zminifikowanych, zmieniono bezpośrednio, bez generatora. Opis reguły i przykłady:
`docs/clinical/ALGORITHMS.md`, sekcja P-SPOZYCIE-MIESIAC. Fragmenty z kolumny „Przed” pochodzą z wydania
`efc9143b` i występują tam raz, a fragment reguły 12 miesięcy dwa razy (`has12mLossOrangeRisk`, `check12mLossOrange`).

W `vilda_estimated_intake.js` przed `function A(t)` stoi czytelna funkcja `rowsForCalculation(rows,visit)`
z komentarzem, dopisana do publicznego obiektu modułu. W `app.js` funkcja `intakeRowsForCalculation` tylko ją
wywołuje, a gdy modułu brak, oddaje wiersze bez zmian.

| Plik | Przed | Po |
|---|---|---|
| `vilda_estimated_intake.js` | `b=U(h.buildIntakeIntervals(l,{` | `x=rowsForCalculation(l,y)`, okresy z `x` |
| `vilda_estimated_intake.js` | `v=l[l.length-1],d=` | `v=x[x.length-1],d=` |
| `vilda_estimated_intake_input_model.js` | `l.length&&(g=l[l.length-1],` | `g`: ostatni wiersz po regule |
| `vilda_anorexia_risk.js` | `W(e.history\|\|null)` | `W(hist\|\|null)`, `hist` po regule |
| `vilda_anorexia_risk.js` | `S(e.history\|\|null)` | `S(hist\|\|null)` |
| `vilda_diet_plan_ui.js` | `energyTempoUbytkuZHistorii(o):null` | `o` po regule |
| `app.js` (`hasPotentialIntakeAlerts`) | `l=a[a.length-1]` | `l=w[w.length-1]`, `w` po regule |
| `app.js` (`hasPotentialIntakeAlerts`) | `buildIntakeIntervals(a,{` | `buildIntakeIntervals(w,{` |
| `app.js` (zapasowy model wejścia) | `return a.length&&(r=a[a.length-1],` | `r`: ostatni wiersz po regule |
| `app.js` (reguła 12 miesięcy) | `l.map(t).filter(Boolean)` | `intakeRowsForCalculation(l).map(t)…` |

Bez zmian: `readIntakeRows`, `buildIntakeIntervals`, `commitPlan.rows`, format zapisu i kolejność skryptów na stronach.
W ocenie ryzyka warunek „co najmniej dwa pomiary” dla „% mediany BMI” nadal liczy pełną historię.

Testy: `tests/unit/spozycie-dwa-pomiary-w-miesiacu.test.mjs` (obliczenie karty wycięte z `app.js` przez
`tests/support/karta-spozycia.mjs`), `tests/unit/save-status-navigation.test.mjs`
i `tests/e2e/gabinet-dwie-wizyty-w-miesiacu.spec.mjs`.

## Łatka P-OTYLOSC-PORZADEK — dziennik leczenia otyłości porządkuje się sam (`vilda_cykle_leczenia.js` 18 → 19, `vilda_auth_ui.js` 628 → 629, `vilda_auth_ui.css` 105 → 106, `obesity_therapy_monitor.js` 35 → 36, `vilda_postepy_doroslego.js` 8 → 9, SW 1.1.851, 2026-12-22, decyzja właściciela)

Polecenie właściciela z 2026-12-22: „tak, zrób to automatycznie, bez raportu”. Reguły, przypadki „przed → po” i granice:
`docs/clinical/ALGORITHMS.md`, wpis P-OTYLOSC-PORZADEK. Czytelne źródła: `vilda_cykle_leczenia.js` (blok „Porządek bez
pytań”: lustra, powtórki, dwie wersje, plany zapisu) i `vilda_postepy_doroslego.js` (powód wstrzymania w „Postępach”).
W dwóch pozostałych plikach zmiana jest wprost w artefakcie, bez ponownej minifikacji. Każda kotwica występuje raz.

**`vilda_auth_ui.js`**

| Kotwica | Było | Jest | Dlaczego |
|---|---|---|---|
| czytelna funkcja `Ob_dzk(stan, Ob_m, it)` | werdykt czekał, gdy wersja pokazana na liście miała datę w oknie oceny | czytelny blok `Ob_dzCzeka` (które niepewne wpisy wstrzymują ocenę), `Ob_dzk` (pole oceny; czym wersje się różnią, mówi `VildaDziennikOtylosci.roznice`), `Ob_dzPoliczy` i `Ob_dzPoWpisie` (kiedy wolno obiecać „ocena policzy się sama”: w polu oceny i w dopisku przy wpisie), `Ob_dzKryterium` (kryterium ChPL cyklu, jak w panelu), `Ob_dzOcena` (od czego zależy ocena; liczą to funkcje panelu `Ob_cy`, `K.getCriterion`, `K.punktOceny`, `K.evaluate`, bez własnych progów) i `Ob_dzTenCykl` (ten sam cykl na liście z inną wersją) | Konflikt poza oknem (np. dwie wersje Włączenia) i wersja, której nie ma na urządzeniu, zmieniały ocenę bez słowa. |
| ten sam blok | — | `Ob_dzCykl(stan, cykl)` | Brak Włączenia albo „zapis do uporządkowania” bywa tylko skutkiem niepewnej wersji. Zamiast rady „dodaj Włączenie” jest wtedy zdanie o wersji. |
| `Ob_dz(…)`, kafelek | `Cl(punkty, wy.podsumowanie)` | `Cl(punkty, wy.podsumowanie, stan)` | Nagłówek karty leczenia zna stan dziennika. |
| `Ob_dz(…)`, wywołanie `Ui.sekcja({…})` | — | opcja `ocenaPoWpisie:function(x){return Ob_dzPoWpisie(stan,x);}` | Dopisek o brakującej wersji (K1) obiecuje ocenę tylko wtedy, gdy to prawda; rozstrzyga Karta, bo zna kryteria. |
| czytelna funkcja `Ko_karta` | pod nagłówkiem `sek.komunikat` | `sek.pasek` pod nagłówkiem, za komunikatem | Zdanie o dwóch wersjach z „Wybierz wersję” (K1) stoi nad przełącznikiem, więc widać je w każdym widoku. |
| `Cl(t,Kl_wy)` | `text:Ob_n(…)`, `text:Ob_bn(Ob_k)`, `Ob_u=Ob_k.bad&&Ob_k.bad.length?…` | trzeci argument `Ob_dzs`; `Ob_dc=typeof Ob_dzCykl=="function"?Ob_dzCykl(Ob_dzs,Ob_k):null`; `text:Ob_dc\|\|Ob_n(…)`, `text:Ob_dc\|\|Ob_bn(Ob_k)`; druga uwaga nie dochodzi, gdy pierwsza mówi już o wersji | jw. |
| `Ml(…)`, wskazówka przy jednym punkcie bez Włączenia | `"Jeden punkt terapii bez…"` | `Ob_dzCykl(Ob_dzs,Ob_m)\|\|"Jeden punkt terapii bez…"` | jw. |
| `Ml(…)`, wstrzymanie i zakończony cykl | `Ob_dzs&&typeof Ob_dzk=="function"&&(gt=Ob_dzk(Ob_dzs,Ob_m,it)\|\|gt)`, potem tytuł i opis „Cykl zakończony …” | `var Ob_cz=…Ob_dzk(Ob_dzs,Ob_m,it):null;gt=Ob_cz\|\|gt`; przy `Ob_cz` zostaje jego tytuł, a zdanie `Ob_kz` („Cykl zakończony … — ocena na dzień Zakończenia, bez zaleceń na dziś.”) stoi na końcu opisu | Po Zakończeniu wstrzymanie znikało pod tytułem „Cykl zakończony przed oknem oceny”. |
| `Ml(…)`, to samo miejsce, za `gt=Ob_cz\|\|gt;` | — | `if(Ob_cz)ot=ot.filter(function(x){return x!==Kl_red&&x!==Ko_prog});` | Gdy ocena czeka, nie ma „Redukcji do oceny” (kafelka, wartości na pasku leczenia i „ocena: …” w „Przeglądzie”) ani progu ChPL (kafelka i „próg ChPL …” w „Przeglądzie”). |
| `Ml(…)`, obiekt dla „Przeglądu” | `opis:gt.desc\|\|""` | `opis:Ob_cz&&Ob_cz.linia!=null?Ob_cz.linia:gt.desc\|\|""` | Przy dwóch wersjach linia oceny ma sam tytuł (`linia:""`), bo powód stoi na pasku. |

**`obesity_therapy_monitor.js`** — czytelny blok dziennika przed kodem minifikowanym (`Dz…`):

| Funkcja | Co robi | Dlaczego |
|---|---|---|
| `Dzcz`, `Dzz`, `Dzkolej`, `Dzjedno` | jedna kolejka: najpierw działania lekarza po kolei, potem ponowienia, zawsze najwyżej jeden zapis naraz (`Dztrwa`); dziennik jest czytany tuż przed zapisem, a wiersz sprawdza `VildaDziennikOtylosci.wskazanyWpis` | Zmiana sprzed odczytu dziennika przepadała bez komunikatu, ✕ przy powtórce usuwał jedyny pomiar, a poprawka wpisu zmienionego w tym czasie w Karcie dawała „dwie wersje”. |
| `Dznie`, `Dzniep`, `Dzpisze`, `Dzponow`, `Dzpozniej` | zapis, który się nie udał albo trwa dłużej niż 20 s, zostaje na liście i ponawia się co 20 s, przy następnej zmianie i po zapisie wizyty (gdy skończy się później, lista się odświeża); zablokowany sejf przeczekuje, a po ostatecznej odmowie sejfu (`wersja` przy błędzie `zapisz`) przestaje próbować | Dotąd znikał przy następnym odczycie dziennika. „Zapisz dane” bez zmian w wizycie niczego nie zapisuje, więc samo nie wznawiało zapisu. |
| `DZOK`, `DZPOZNIEJ`, `DZNIE`, `DZZOSTAJE`, `DZPOPRZEDNI`, `Dznapis`, `Dzkom`, `Dzblad` | teksty wyniku zapisu i jedna reguła: wynik zastępuje puste miejsce, wcześniejszy wynik i to, co stało przy samym działaniu, a nie odmowę, pytanie ani błąd w polu; o pierwszej nieudanej próbie monitor mówi zawsze | „Zapisano…” po ponowieniu zasłaniało odmowę dotyczącą innej zmiany, a lekarz mógł stracić przycisk „Zapisz jako Włączenie…”, gdy właśnie na niego odpowiadał. |
| `Dzinny`, `Dzstart`, nasłuch `vilda:user-state-cleared` (na `window`) | niezapisana zmiana należy do jednego pacjenta; u następnego i po „Wyczyść” monitor mówi, że nie zapisała się u poprzedniego | Zmiana nie może trafić do innego pacjenta ani przepaść bez słowa. |
| `Dzczas` | odczyt dziennika dłuższy niż 10 s liczy się jak nieudany; gdy skończy się później, lista się odświeża | Odczyt bez końca zatrzymywał kolejkę bez komunikatu. |
| `Dznumer` | numer nowego punktu — od razu ten, pod którym zapisze go dziennik (`nowyId`); u nowego pacjenta bez karty jak dotąd | Wizyta zapisana przed dziennikiem niosła inny numer, więc ten sam pomiar zapisywał się w dzienniku dwa razy. |
| `Dzw`, `Dzodc` | odczyt z opcjami `najnowszaWizyta` i `niezapisane`; starszy odczyt nie zastępuje nowszej listy | Monitor i Karta znają te same wersje. |
| `Dzrysuj`, `Dzwroc`, `Dzlek` | lista na ekranie = dziennik, ale nie w trakcie edycji i nie przed zapisem czekającej zmiany; lek z przycisku „Ustaw” zostaje przy wpisie, który ma tę samą wersję i nie ma leku | Dziennik czyta się teraz częściej, a lek z „Ustaw” jest tylko na liście — znikałby przed zapisem wizyty. |
| `Dzlista`, `Dzzew`, `Dzkop`, `Dzwid` | lista ustawiona z zewnątrz: edycja punktu, którego na niej nie ma, kończy się razem ze swoimi polami (`Ec` oraz wiek i lek), a czekające działania dostają znacznik `innaLista`, żeby powiedzieć, gdy ich punktu nie ma w otwartym zapisie wizyty; lista, na której lekarz zaczął zmianę | Następny odczyt zastępował nową listę wpisami z poprzedniego wczytania, a wiek, masa, data i lek poprzedniego pacjenta zostawały w formularzu. |
| `Dzplan` i trzy nowe zdarzenia (`vilda:main-session-restored`, `vilda:state-restored`, `vilda:persist-restored`) | odczyt dziennika także po odtworzeniu pacjenta przez powłokę | DocPro wczytany w tle, zanim wybrano pacjenta, nie czytał dziennika. |
| `obesityTherapyMonitorSkok` (blok P-OTYLOSC-SKOK) | „Edytuj w DocPro →” czyta dziennik od nowa, także gdy pacjent był już wczytany | Monitor nie znał wersji, którą Karta już pokazywała. |

Miejsca w części minifikowanej:

| Kotwica | Było | Jest |
|---|---|---|
| `Q(t)`, koniec | `Dzz({rodzaj:"usun",id:t})` | `Dzz({rodzaj:"usun",id:t,widziane:e})` |
| `CyX(t,e)` | `…if(!s)return;` i koniec `T(),l(),q("obesity-point-edited")}` | `…if(!s)return;var Dzwb=Dzkop();` i `…,typeof Dzz=="function"&&Dzz({rodzaj:"popraw",id:o.id,dane:o,widziane:Dzwb})}` — naprawa z banera „Zmień … na Kontynuację” trafiała tylko na listę formularza |
| `vt(t,Co)` (nowy punkt) | `Cp={id:String(Date.now())+"-"+Math.random()…,type:t,…},Cr=Ck({rodzaj:"dodaj",punkt:Cp}` | `Cp={id:"",type:t,…},Cr=(Cp.id=Dznumer(Cp),Ck({rodzaj:"dodaj",punkt:Cp}` |
| `Ee(t)` / `Eb` | `Es=String(e.id);` / `dane:b.point});` | `Es=String(e.id);Dzwid=Dzkop();` / `dane:b.point,widziane:Dzwid});` |
| „Anuluj edycję” i `obesityCancelTherapyPointEdit` | `Ec()` / `=Ec,` | `Ec();Dzrysuj()` / `=function(){Ec();Dzrysuj()},` — dziennik odczytany w trakcie edycji pokazuje się po jej zakończeniu |
| `z()` | `Cc();try{…` | `Cc();Dzs=null;try{…` |
| `obesityTherapyMonitorSetPoints` | `window.obesityTherapyPoints=R(…),T();` | `window.obesityTherapyPoints=R(…),Dzzew(),T();` |
| `O()` (punkty z sejfu, gdy lista jest pusta) | `…,T();try{l()}catch(u){d(u)}}` | `…,Dzzew(),T();try{l()}catch(u){d(u)}Dzplan(50)}` |
| `j()` — początek i końcowy `setTimeout` (pusta lista po starcie) | `z(),l()…` / `z();try{l()}` | `z(),Dzlista(),l()…` / `z(),Dzlista();try{l()}` |
| zdarzenie `storage` | `…setTimeout(O,350),U()` | `…setTimeout(O,350),U(),Dzplan(450)` |

**`vilda_cykle_leczenia.js`, `VildaDziennikOtylosciUI`.** Okno „Wybierz wersję” pokazuje też „Rodzaj” i „Lek”, a wersję bez nazwy
urządzenia podpisuje „Zapis wizyty” albo „Dawna wizyta”. Wpis z dwiema wersjami albo z brakującą jest na liście „Wpisy leczenia”
zawsze, także poza pięcioma ostatnimi. Ekrany K1–K3 z makiety przyjętej 2026-12-22: `sekcja` oddaje karcie w `wyjscie.pasek` zdania
o dwóch wersjach (`zdanieOWersjach`), a przy wpisie i na dole listy rysuje `dopisekBrakuje`, `dopisekPowtorka` i `polaczonePowtorki`.
Bez opcji `uklad:'karta'` sekcja ma jak dotąd komunikat nad listą. Styl: klasy `.vdo-wersje`, `.vdo-dop`, `.vdo-item-copy` i `.vdo-more`
w `vilda_auth_ui.css`. Nowe w API modułu dziennika: `roznice` (czym wersje się różnią, słownie), `doWyboru` (wersje o różnej treści),
pole wpisu `powtarza` (możliwa powtórka), `wskazanyWpis`, `zInnaWersja`, `nowyId` (numer nowego wpisu),
trzeci argument `wczytaj` (`najnowszaWizyta`, `niezapisane`), `planNowego` z numerem wpisu (`id`), `liczbaZRoznica` (tyle miejsc
po przecinku, ile trzeba, żeby różne wartości nie wyglądały tak samo), `zapisane` przy błędzie `zapisz` (co weszło przed błędem).
`planRozstrzygniecia` przyjmuje jako wybór także samą wersję, nie tylko jej numer: lista może mieć dwie treści pod tym samym
numerem, a zapisać ma się ta, przy której lekarz kliknął.

**Granice.** Sejf, kształt zapisanych notatek i synchronizacja bez zmian. Dochodzą trzy pola, które wcześniejsza wersja aplikacji
pomija: `widziane` w notatce oraz `dziennik.inne` i `dziennik.brakuje` przy punkcie listy. Pole `powtarza` jest tylko w pamięci.
Plansze K4 i K5 („Przywróć”, pytanie w oknie wpisu) wchodzą w trzecim PR etapu 1. Testy wymienia wpis w `docs/clinical/ALGORITHMS.md`.
`tests/unit/otylosc-skok-lifetime.test.mjs` uruchamia wycinek monitora bez bloku dziennika i podstawia mu `Dzplan`. Wersje `?v=`,
precache i `SW_VERSION` ustawił `npm run podbij-wersje`; po nim `node tools/clinical-audit-auth-delta.mjs --write`, bo zmienił się
`vilda_auth_ui.js`.

## Łatka P-OTYLOSC-PROG-DOKLADNY — redukcja równa progowi jest osiągnięta (`obesity_response_criteria.js` 6 → 7, `vilda_postepy_doroslego.js` 10 → 11, SW 1.1.863, 2026-12-22)

Reguła, przypadki i granice: `docs/clinical/ALGORITHMS.md`, wpis P-OTYLOSC-PROG-DOKLADNY. `vilda_postepy_doroslego.js` jest czytelnym
źródłem (funkcja `siegaProgu`). W `obesity_response_criteria.js` zmiana jest wprost w artefakcie; każda kotwica występuje raz.

| Kotwica | Było | Jest |
|---|---|---|
| `evaluate`, kryterium BMI albo z‑score | `o!=null&&o<=-a.thresholdPct)i=o` | `o!=null&&o<=-a.thresholdPct+1e-9)i=o` |
| `evaluate`, wynik | `var k=i<=-a.thresholdPct;` | `/* 1e-9: … */var k=i<=-a.thresholdPct+1e-9;` |

## Łatka P-GH-TREND-TELEFON — „Trend dawki” na telefonie i tablecie (`vilda_auth_ui.js`, `vilda_auth_ui.css`, 2026-12-23, decyzje właściciela TD 1–5)

Reguły i testy: `docs/clinical/ALGORITHMS.md`, „P-GH-TREND-TELEFON”. Nowy blok `Td_*` jest czytelny i stoi tuż przed `Pl`
(`Td_wykresy`, `Td_panel`, `Td_lewy`, `Td_podpisy`, `Td_lata`, `Td_tabela`, `Td_obserwuj`, `Td_kursami`). Miejsca w części minifikowanej:

| Kotwica | Było | Jest | Dlaczego |
|---|---|---|---|
| `gl(t,a)`, linia IGF-1 | `V.appendChild(Tt("polyline",{points:ut.map(…)…}))` | `Td_kursami(ut).forEach(function(Td_g){V.appendChild(Tt("polyline",{points:Td_g.map(…)…}))})` | Linia nie łączy dwóch kursów leczenia (decyzja 4). |
| `ml(t,a)`, linia IGF-1 | `$.appendChild(Tt("polyline",{points:ot.map(…)…}))` | to samo przez `Td_kursami(ot)` | jw. |
| `Pl`, kolejność punktów | `.sort(function(u,h){return u.ageM-h.ageM})` | `…return u.ageM-h.ageM\|\|(u.Gw_kurs\|\|0)-(h.Gw_kurs\|\|0)…` | Zakończenie i następne Włączenie w jednym miesiącu: jedna przerwa bez względu na kolejność zapisu. |
| `Pl`, `o(u,h,v)` | legenda `n.appendChild(e("div",…,x))`, tabela `n.appendChild(xl(u,h))` | `Td_leg=…`, `Td_tab=…` i `Td_sz=0` (szerokość wąskiego miejsca, 0 — układ dla komputera) | Legendę zdejmuje, a tabelę podmienia zmiana układu. |
| `Pl`, `S()` | `W.appendChild(m?gl(u):ml(…,{refRange:…}))` | `W.appendChild(Td_sz?Td_wykresy(Td_u,Td_sz,{pct:m,podanie:Gi,pasmo:Td_p}):m?gl(u):ml(Td_u,{refRange:Td_p}))` | Jedno miejsce rysowania dla obu układów; `Td_u` i `Td_p` to dotychczasowe argumenty `ml`. |
| `Pl`, po tabeli | — | `Kg_k&&Td_obserwuj(n,function(Td_w){…})` | Zmiana układu przy progu 560 px, tylko w karcie leczenia. |

**Granice.** Punkty, procenty, sejf, zapis i synchronizacja bez zmian. Wersje `?v=`, precache i `SW_VERSION` ustawił
`npm run podbij-wersje`; po nim `node tools/clinical-audit-auth-delta.mjs --write`, bo zmienił się `vilda_auth_ui.js`.

## Łatka P-RYZYKO-SZCZUPLE-DZIECKO (2026-12-31, 2027-01-01)

Zmiana wprost w artefaktach, bez generatora. Reguła i przykłady: `docs/clinical/ALGORITHMS.md`, sekcja P-RYZYKO-SZCZUPLE-DZIECKO.

| Plik | Zmiana |
|---|---|
| `vilda_anorexia_risk.js` | dane `correction.mildThinnessOnlyTeeFactor` i `correction.noGainMonths`, pola wyniku `mildThinnessOnly` i `massNotRising`, funkcje `energyFactor`, `massNotRisingToday` (spadek masy i brak przyrostu przez co najmniej 12 miesięcy zostawiają korektę) i `notRisingText`; baner bez korekty przy `mildThinnessOnly`, a przy `massNotRising` zdanie z porównanymi pomiarami |
| `vilda_diet_plan_ui.js` | `riskAdjusted` jest fałszem przy `mildThinnessOnly`; `riskBezKorekty` czyta `risk.any` (wynik bez zmian) |
| `vilda_estimated_intake.js` | funkcje `periodsForToday` i `planInput` przed wyborem współczynnika dla kcal/d z okresu, także dla PAL i masy planu |
| `vilda_estimated_intake_runtime.js`, `vilda_home_tools_intake.js`, `app.js`, `vilda_diet_plan_ui.js` | przekazują `otherReasonInPlan` do modułu ryzyka |
| `app.js` | zmiana `#palFactor` przelicza kartę spożycia od razu, także zwiniętą, gdy ma już wynik |

## Łatka P-RYZYKO-DOROSLY-BMI25 (2026-12-22)

Zmiana wprost w artefakcie `vilda_anorexia_risk.js`, w jednym wierszu, bez generatora. Miejsce ma komentarz z tym kodem.
Reguła i przykłady: `docs/clinical/ALGORITHMS.md`, sekcja P-RYZYKO-DOROSLY-BMI25.

| Przed | Po |
|---|---|
| `adult:{…,bmiExtreme:13}` | dodane progi `lossAlertBelowBmi:25,lossAlertFromAge:65` |
| `intake:{…,fracOfBMRWarn:1}` | dodany próg `adultAlertBelowBmi:25` |
| `const l=S(…)` | `const alertBelow=…,l=alertBelow(a.adult.lossAlertBelowBmi)?S(…):null` |
| `e.intakeKcalPerDay&&(…)` | `alertBelow(a.intake.adultAlertBelowBmi)&&e.intakeKcalPerDay&&(…)` |

Postać czytelna (w artefakcie: `d` dorosły od 216 miesięcy, `s` wiek w miesiącach, `r` BMI z bieżącej masy i wzrostu,
`S` tempo spadku masy):

```js
// Fałsz tylko u dorosłego do 65. roku życia z BMI od progu. Bez BMI ocena się nie zmienia.
const alertBelow = limit => !(adult && ageMonths < 12 * cfg.adult.lossAlertFromAge && bmi && bmi >= limit);
const loss = alertBelow(cfg.adult.lossAlertBelowBmi) ? weightLossRate(history) : null;
if (alertBelow(cfg.intake.adultAlertBelowBmi) && intakeKcalPerDay && (bmr || pal)) { /* < 60% TEE, < BMR */ }
```

Testy: `tests/unit/ryzyko-dorosly-bmi25.test.mjs` i `tests/unit/dieta-audyt2-rata2.test.mjs`.

## Łatka P-OTYLOSC-FORMULARZ-PACJENT — formularz punktu nie przechodzi na następnego pacjenta (`obesity_therapy_monitor.js` 38 → 39, `docpro_state_persist.js` 12 → 13)

Zmiany wprost w publikowanych plikach, bez ponownej minifikacji. Opis i przypadki: `docs/clinical/ALGORITHMS.md`,
P-OTYLOSC-FORMULARZ-PACJENT.

| Plik | Miejsce | Zmiana |
|---|---|---|
| `obesity_therapy_monitor.js` | czytelny blok między nasłuchami dziennika a P-OTYLOSC-SKOK | nowe `window.obesityTherapyMonitorZakonczEdycje`: gdy trwa edycja (`Es`), woła `Ec()`; bez `Dzrysuj()`, które po zmianie pacjenta w innej ramce zapisałoby listę poprzedniego pacjenta we wspólnym magazynie karty |
| `docpro_state_persist.js` | `Tr()` (reset pól kart), po pętli czyszczącej pola | wywołanie powyższej funkcji — po czyszczeniu, bo zdarzenia pól przeliczają podgląd wizyty |
| `docpro.html` | formularz monitora otyłości | `autocomplete="off"` na siedmiu polach; cztery leki także jako `<option>` w znacznikach (`fe()` w `obesity_therapy.js` dalej wypełnia listę od nowa i zachowuje wybór) |

## Łatka P-DOCPRO-WSTECZ — po „Wstecz” karty DocPro bez danych poprzedniego pacjenta (2026-12-23): `antibiotic_therapy.js`, `gh_therapy_monitor.js`, `docpro.html`

Reguła, pomiary i testy: `docs/clinical/ALGORITHMS.md`, „P-DOCPRO-WSTECZ”. Nowy blok `Aw_zachowajPrzyOdtwarzaniu`
w `antibiotic_therapy.js` jest czytelny i stoi tuż przed `captureAntibioticPersistState`. Miejsca w części minifikowanej:

| Kotwica (`attachEventListeners`) | Było | Jest | Dlaczego |
|---|---|---|---|
| nasłuch `input` pola `weight` | treść nasłuchu wykonana wprost | ta sama treść w `Aw_zachowajPrzyOdtwarzaniu(()=>{…})` | Masa wpisana podczas odtwarzania nie zmienia wybranej postaci, dawki i czasu |
| nasłuchy `input` pól `age` i `ageMonths` | jw. | jw. | Wiek wpisany podczas odtwarzania nie zmienia wybranego leku |

`gh_therapy_monitor.js` (plik czytelny): `autocomplete="off"` na polach `ghEdit*` i `ghRetro*`. `docpro.html`:
`autocomplete="off"` na formularzu `calcForm`. Wersje `?v=`, precache i `SW_VERSION` ustawił `npm run podbij-wersje`.

## Łatka P-OTYLOSC-FORMULARZ-KOPIA — dodana wizyta nie wraca do formularza po F5 (`obesity_therapy_monitor.js` 39 → 40)

Zmiana wprost w publikowanym pliku, bez ponownej minifikacji. Opis i przypadki: `docs/clinical/ALGORITHMS.md`,
P-OTYLOSC-FORMULARZ-KOPIA. `vilda_persist_runtime.js` bez zmian.

| Miejsce w `obesity_therapy_monitor.js` | Było | Jest |
|---|---|---|
| `vt()`, koniec dodawania punktu | `…k&&(k.value="")}),CyS(),CsK()` | `…k&&(k.value="")}),Fkopia(),CyS(),CsK()` |
| `Ec()` — zapis i anulowanie edycji, „Wyczyść pola”, reset pól kart | `…e&&(e.value="")});Eu();CyS()` | `…e&&(e.value="")});Fkopia();Eu();CyS()` |
| czytelny blok po `obesityTherapyMonitorZakonczEdycje` | — | `Fkopia` (zgłasza kopii roboczej siedem pól), `Fksprawdz` (ponowienie po przerwie autozapisu), `Fkprzerwa`, `Fkpuste`, `Fkzglos` |

Test źródła `tests/unit/monitor-otylosci-r6.test.mjs` porównuje dosłowny koniec `vt()`, więc zna nowe wywołanie.

## Łatka P-OTYLOSC-MONITOR-LEK — lek wpisu zmienia tylko lekarz, dawka bez leku się nie zapisuje (`obesity_therapy_monitor.js` 40 → 41)

Zmiana wprost w publikowanym pliku, bez ponownej minifikacji. Opis i przypadki: `docs/clinical/ALGORITHMS.md`,
P-OTYLOSC-MONITOR-LEK. `vilda_cykle_leczenia.js` i sejf bez zmian. Poza monitorem: `docpro.html` — stały wiersz
`<div id="obesityMonDrugInfo" class="obm-assign" role="status" aria-live="polite" hidden>` między polami a podpowiedziami dawek
i `aria-describedby="obesityMonDrugInfo"` na liście leków; `obesity_therapy.js` (czytelne źródło) — „Ustaw” wysyła `change` na liście
leków, podpowiedź z notatek chowa się także po zdarzeniu `obesity-drug-from-entry` (monitor pokazał lek edytowanego wpisu), poprawiony
jeden komentarz.

| Miejsce w `obesity_therapy_monitor.js` | Było | Jest |
|---|---|---|
| `vt()`, odczyt leku | `var M=ht(),i=L(o,r)` | `var M=Eh();if(Lkbrak(u,M)){Lkodmowa(t);return}var i=L(o,r)` — lek usuniętego wpisu spoza listy i M12 |
| `vt()`, po dodaniu punktu | `…I().push(Cp),T(),l()` | `…I().push(Cp),Lkzapas=null,T(),l()` |
| `Eg()` | pętla po opcjach listy | pętla w `Lkopcja()` (numer opcji albo −1), bo pytają o nią też wejście w edycję, zdanie „Lek z wpisu…” i odmowa M12; `Eg()` tylko ustawia listę |
| `Eh()` | lek z listy, a w edycji zapasowo lek punktu | najpierw lek usuniętego wpisu spoza listy (`Lkzapas`), dalej bez zmian |
| `Ee()`, początek edycji | `Eg(e.drug,e.substance);Eu()` | `…Es\|\|(Lkprzed=Lkwybor());Lkprzed&&(Lkprzed.zmiana=!1);Lkzapas=null;…Lkwpisu(e);Eu()` — lista bez zdarzenia `change`, więc kopia robocza trzyma lek niedodanej wizyty |
| `Ec()`, koniec edycji i „Wyczyść pola” | `Es="";Cc();…` | zapamiętany wybór wraca po wyczyszczeniu pól (`Lkustaw`), a `Lkprzed` i `Lkzapas` się kasują |
| `Eb()`, po `Ed(…)` | `if(!b.ok){…}` | przed tym M12: `Lkbrak(u,h,Es)`; brak masy, wieku albo wzrostu dalej zgłasza `Ed()` |
| `Eb()`, po zapisie poprawki | `T();Ec()` | `T();Lkprzed&&Lkprzed.zmiana&&(Lkprzed=null);Ec()` — lek wybrany przez lekarza w trakcie edycji zostaje na liście |
| `Ep()` „Uzupełnij z formularza” | `var h=Eo(I());` | `Lkzapas=null;…var h=Es?null:Eo(I());` — w edycji lek wpisu zostaje |
| `CyS()` | — | `Edzapamietaj()` zapamiętuje pola edytowanego wpisu, `Lkpokaz()` rysuje wiersz pod listą leków |
| `j()`, nasłuchy | — | `change` na `#obesityMonDrug` → `Lkzmiana`; `input` na `#obesityWeight` i `#obesityDose` → `Edzapamietaj` (te pola nie wołają `CyS()`) |
| nasłuch `vilda:persist-restored` | `Dzplan(450)` | `Edoddaj();Dzplan(450)` — w trakcie edycji pola wracają do stanu sprzed odtworzenia kopii roboczej |
| `Dzzew()`, `obesityTherapyMonitorZakonczEdycje`, `Skwypelnij()`, `obesityTherapyMonitorSkok` (czytelne) | — | kasowanie pamięci przy zmianie pacjenta; „– wybierz –” i `Lkzapas` przy „Dodaj ponownie” |
| czytelny blok za `Eh()` | — | `Lkprzed`, `Lkzapas`, `Lkmoje`, `Lkwybor`, `Lkustaw`, `Lkzdanie`, `Lkpokaz`, `Lkzmiana` (pomija odtwarzanie, `__vildaPersistRestoring`), `Lkwpisu`, `Edpola`, `Edzapamietaj`, `Edoddaj`, `Lkbrak`, `Lknazwa`, `Lkkarta`, `Lkodmowa` (na telefonie przesuwa okno sama, bo `custom-fixes.js` wyłącza tam `scrollIntoView`) |

Strażnicy źródła w `tests/unit/monitor-otylosci-lek.test.mjs` (P-LEK) znają podział `Eg()` / `Lkopcja()`.

### Uzupełnienie: kopia robocza trzyma niedodaną wizytę (2026-12-24)

Zmiana wprost w publikowanym pliku, bez ponownej minifikacji, tylko w `obesity_therapy_monitor.js`. Opis i przypadki ML-9–ML-12:
`docs/clinical/ALGORITHMS.md`, P-OTYLOSC-MONITOR-LEK, „Uzupełnienie”. `vilda_persist_runtime.js` bez zmian: jest wspólny dla wszystkich
stron, a jego kolejka czyta pola w kolejności zgłoszeń, więc wystarcza zgłoszenie monitora po zdarzeniu pola.

| Miejsce w `obesity_therapy_monitor.js` | Było | Jest |
|---|---|---|
| `Ee()`, początek edycji | `Es\|\|(Lkprzed=Lkwybor());…Es=String(e.id);Dzwid=` | `Es\|\|(Lkprzed=Lkpola());…Es=String(e.id);Fkopia();Dzwid=` — zgłoszenie niedodanej wizyty, zanim w polach stanie wpis |
| `Ep()` „Uzupełnij z formularza”, koniec | `h&&Eg(…),CyS(),!0` | `h&&Eg(…),Fkopia(),CyS(),!0` |
| `j()`, nasłuchy | — | `input` i `change` na każdym polu z `EDPOLA`: `Es&&Fkopia([Fkp])` — w trakcie edycji po zdarzeniu pola kopia dostaje z powrotem niedodaną wizytę |
| `Lkwybor()` → `Lkpola()`, `Lkprzed` | `{ wybor, pid }` — sam lek z listy | `{ pola, pid }` — siedem pól sprzed edycji; `Ec()` bierze z nich lek |
| `Fkzglos()` | `dispatchEvent` na prawdziwym polu | zdarzenie `input` na dokumencie, którego `target` to pole zastępcze (poza stroną) o tym samym `id` i z wartością z `Fkwizyta()`; prawdziwe pola i kursor zostają nietknięte |
| `Fkwizyta()` (nowa) | — | wartość pola w niedodanej wizycie: w trakcie edycji z `Lkprzed.pola`, poza nią z ekranu |
| `Fkpuste()` → `Fkstan()`, `Fksprawdz()` | po przerwie autozapisu tylko pola puste | po przerwie całe `EDPOLA`, potem pola, które w kopii różnią się od `Fkwizyta()` |
| `Edoddaj()` | w pola wraca edytowany wpis | przed tym `Lkprzed.pola` bierze wartości właśnie odtworzone z kopii (edycja ze skoku z Karty mogła zacząć się przy pustych polach) |

## `obesity_therapy.js` — czytelne źródło zamiast artefaktu (P-OTYLOSC-DO-KARTY, etap 3, krok 2b; 2026-12-23)

Decyzje właściciela: 2026-12-16 (DO9 b–d: dowód maszynowy wystarcza, czytelny plik jest wdrażany wprost, narzędzie
dowodu wchodzi do `tools/`) i 2026-12-23 (DO9 a: „Odtwórz z historii”). Od tej zmiany `obesity_therapy.js` w `audyt`
jest źródłem — zmienia się go jak każdy czytelny plik, bez minifikacji. Zachowanie i teksty bez zmian.

**Pochodzenie.** Punkt wyjścia: ostatnia czytelna wersja właściciela, `bca2a0fdf` (2026-05-11). Jej `esbuild --minify`
daje bajt w bajt pierwszy artefakt, `f639cd2d6` (2026-06-02), więc jest jego źródłem. Na nią przeniesiono ręcznie to, co
różni ją od artefaktu z `audyt` (`0f7b47ccf`): cztery wgrania właściciela bez źródła (`797ed7dee`, `ba3724f97`,
`dadb36019`, `fc8e8fe22`; 2026-07-04 – 07-05: Mounjaro, podział listy na leki zgodne z ChPL i poza ChPL z pytaniem do
lekarza, zakładki, lista leków monitora, podpowiedź leku z notatek) i sześć łatek z repozytorium: `7a7d949ed` (P-CHPL),
`d3c09355d` (P-PRZEJECIE-MODULY), `8c2006b2d` (P-SCHOWEK-HIS-2), `af6a465c2` (P-OTYLOSC-DAWKA), `b25896637` (Z1–Z3, Z5,
Z10–Z19) i `0f7b47ccf` (Z20–Z27). Nazwy i komentarze sprzed maja 2026 są właściciela. Nazwy dwóch funkcji z lipca
(`populateMonitorDrugSelect`, `maybeSuggestMonitorDrugFromNotes`) wzięto z komentarzy w `docpro.html`; pozostałe nazwy
z lipca i później nadano przy odtwarzaniu, więc nie muszą być takie jak w zaginionym pliku. Komentarze łatek zostały
przy kodzie, z polskimi znakami.

**Sprawdzenie.** Oba pliki przechodzą przez ten sam `esbuild --minify` (0.25.10, z katalogu roboczego poza
repozytorium), a potem porównywane są drzewa składni ze strukturą, literałami, operatorami i wiązaniami identyfikatorów:

```
node tools/rownowaznosc-js.mjs --esbuild <ścieżka do esbuild> obesity_therapy.js 0f7b47ccf:obesity_therapy.js
RÓWNOWAŻNE (17254 znaczników)
```

Osobno siatka „Zaleceń” w przeglądarce (usunięta 2026-12-30; dziś `tests/unit/otylosc-zgoda-poza-chpl.test.mjs`) i testy
jednostkowe przeszły na czytelnym pliku bez zmiany wzorca. Polecenie wyżej dotyczy wersji z tego wpisu (`obesity_therapy.js` 16).
Od następnych zmian treści pliku różnica jest oczekiwana: wersja 17 kasuje zgodę na lek poza ChPL, gdy żaden preparat nie
jest wybrany (P-OTYLOSC-ZGODA-CHPL, #1423), a krok 2b, część druga (2026-12-23), przeniósł nazwy, wiek, częstość i tabele
dawek do `vilda_otylosc_leki_dane.js`. Brak zmiany wyników przy tym przeniesieniu wykazano osobno
(`docs/clinical/ALGORITHMS.md`, P-OTYLOSC-LEKI-DANE).

**Narzędzie.** `tools/rownowaznosc-js.mjs` zastępuje listing `alfa.cjs` z sekcji kalkulatora GH; test:
`tests/unit/rownowaznosc-js.test.mjs`. Listing nie widział zmiany w treści wyrażenia regularnego, zamiany
nieskończoności na `null` (granica grupy wieku bez górnego końca) ani dziury w tablicy. Narzędzie je wykrywa, a
minifikację powtarza do skutku, bo artefakt przeszedł ją już raz. Czego nie porównuje, mówi nagłówek pliku. Dowody z GH
powtórzono nim 2026-12-23: monitor (`787443716` wobec poprzedniego commita) — równoważne; kalkulator (`79a8f6d01`) —
jedna różnica, ta opisana wyżej jako zamierzona (`_tzEsc(prog)`).

**Kod nieużywany.** `formatBmi` nie ma wywołań w żadnej wersji z historii, a `getTherapiesForAge` od `dadb36019`
(2026-07-05). Zostały, żeby plik był równoważny; można je usunąć osobną zmianą.

**Testy.** Osiem plików testów zależało od skompresowanego zapisu. Sześć bierze teraz katalog i `buildPlan` z pliku
produkcyjnego przez `tests/support/zalecenia-otylosci.mjs`, dwa (`schowek-his-przyciski`, siatka „Zaleceń” — próba ze
zmienionym progiem masy) szukają tego samego miejsca w czytelnym zapisie. Sprawdzane wartości się nie zmieniły.

**Nazwy.** Wcześniejsze opisy łatek i wpisy w `docs/clinical/ALGORITHMS.md` oraz spis w załączniku A planu
`docs/OTYLOSC_DO_KARTY_PLAN.md` używają nazw z artefaktu. Odpowiedniki w czytelnym pliku:

| Artefakt | Czytelny plik |
| --- | --- |
| `RZ` | `criteriaGroupSentence` |
| `RZP` | `criteriaPatientSentences` |
| `RZL` | `criteriaDrugSentences` |
| `C` | `OBESITY_THERAPIES` (od kroku 2b, część druga: teksty w `THERAPY_TEXTS`, składa `buildTherapies`) |
| `c` | `$` |
| `V` | `safeNumber` |
| `Y` | `getUserContext` |
| `M` | `obesityTherapySetTrustedHtml` |
| `A` | `obesityTherapyClearHtml` |
| `je` | `formatBmi` |
| `v` | `escapeHtml` |
| `se` | `setList` |
| `le` | `setSources` |
| `xe` | `getTherapiesForAge` |
| `re` | `buildDosingTable` |
| `ce` | `productShortName` |
| `de` | `normWeekLabel` |
| `ue` | `escalationBullets` |
| `ye` | `buildPatientRecPlan` |
| `pe` | `renderRecPlain` |
| `we` | `renderRecHtml` |
| `me` | `buildPlan` |
| `Z` | `init` |
| `G` | `showTooltip` |
| `F` | `setResultEmpty` |
| `ne` | `syncVisibilityWithDoctorModule` |
| `q` | `populateSubstances` |
| `W` | `populateBrands` |
| `ge` | `updateEligibilityBox` |
| `Q` | `confirmedOffLabelKey` |
| `I` | `updatePlanOutput` |
| `g` | `monDrugSelect` |
| `fe` | `populateMonitorDrugSelect` |
| `E` | `drugSuggestBox` |
| `U` | `suggestionDismissed` |
| `_` | `hideDrugSuggestion` |
| `Bot_pacjent` | `currentPatientId` |
| `Bot_ostatni` | `suggestionPatientId` |
| `Bot_zmianaPacjenta` | `handlePatientChange` |
| `ie` | `maybeSuggestMonitorDrugFromNotes` |

## Łatka P-SPOZYCIE-DOROSLY (2026-12-22)

Zmiana wprost w czterech plikach, bez generatora. Wszystkie fragmenty są czytelne i mają komentarze. Reguła i przykłady:
`docs/clinical/ALGORITHMS.md`, wpisy z kodem P-SPOZYCIE-DOROSLY (w sekcjach o karcie spożycia, nowej wizycie
i pomiarach z dzieciństwa u osoby dorosłej).

- `custom-fixes.js`, `newVisit()`: czyszczenie pól nowej wizyty zawsze wstrzymuje opróżnianie tabeli spożycia
  i zdejmuje tylko wiersz bieżącego pomiaru. Zniknął warunek `keepIntakeRows`.
- `app.js`, `vildaUpdateIntakeCurrentRowFromBasicEvent`: przy zamkniętej, pustej karcie komplet danych osoby od 216.
  miesiąca życia tworzy wiersz bieżącego pomiaru.
- `vilda_data_import_export.js`, `carryVisitGrowth`: nowa wizyta osoby dorosłej w PRO zapisuje wiersze „Wzrastania”
  z formularza, gdy należy do pacjenta otwartego w karcie przeglądarki. Do otwartej wizyty dochodzą wiersze z nowym
  identyfikatorem i kopią w „Spożyciu”, o ile jej zapis ma „Wzrastanie”.
- `vilda_data_import_export.js`, `visitGrowthRows`: nowy odczyt wierszy, które zachowałby zapis otwartej wizyty.
  Niczego nie zmienia.
- `vilda_estimated_intake.js`, `growthHistory(visit)`: kolejność pomiarów osoby dorosłej. Najpierw wiersze
  z `visitGrowthRows`, po nich brakujące wiersze tabeli.

Testy: `tests/unit/nowa-wizyta-doroslego-pary.test.mjs`, `tests/unit/intake-passive-current-row.test.mjs`,
`tests/unit/kolejnosc-pomiarow-doroslego.test.mjs`, `tests/unit/wzrastanie-doroslego-zapis.test.mjs`,
`tests/unit/wzrastanie-doroslego-sejf.test.mjs` i `tests/e2e/gabinet-kolejne-wizyty-doroslego.spec.mjs`.

## Łatka P-OTYLOSC-OCENA-DAWKA — ocena odpowiedzi od dawki we wpisach (Z32; `obesity_response_criteria.js` 8, `vilda_auth_ui.js` 639, `vilda_cykle_leczenia.js` 23, `vilda_postepy_doroslego.js` 12, `vilda_postepy_doroslego_ui.js` 9, `vilda_postepy_doroslego_wydruk.js` 7, SW 1.1.897, 2026-12-24)

Reguły, przypadki i ograniczenia: `docs/clinical/ALGORITHMS.md`, wpis P-OTYLOSC-OCENA-DAWKA. W kodzie zmianę oznaczono
P-OCENA-OD-DAWKI. `vilda_cykle_leczenia.js` i trzy pliki `vilda_postepy_doroslego*.js` są czytelnymi źródłami. W dwóch plikach
mieszanych nowy kod też jest czytelny, a w częściach zminifikowanych zmieniły się tylko miejsca z tabel.

`obesity_response_criteria.js` — nowy czytelny blok między `Pw_okno` a `punktOceny` (`Od_WZOR`, `jakWpisacDawke`, `czytajDawke`, `Od_mg`,
`Od_opis`, `Od_okres`, `Od_iso`, `Od_dni`, `Od_pomiar`, `oknoOdWlaczenia`, `Od_tyg`, `Od_poczatek`, `Od_nizsza`, `oknoOceny`, `czasNaOcene`,
`Od_STATUS`, `Od_BRAK`, `ocenaPrzedOknem`) i `punktOceny` liczone z `oknoOceny`. `oknoOdWlaczenia` dotyczy samej Mysimby: zwraca pełne
tygodnie od Włączenia (`pelneTygodnie`, dni z dat dzielone przez 7 w dół, bez dat pewny czas z wieku) i dzień, w którym mija 16 tygodni
(`oknoOdISO`). `czytajDawke` oznacza liczbę spoza ChPL polem `spozaChpl`, a `oknoOceny` podaje w `wpisDoPoprawy` wpis, bez którego poprawienia oceny
nie da się ustalić, i w `nieodczytana` pierwszy wpis z nieczytelną dawką, gdy pełnej dawki nie ma w żadnym czytelnym. W części zminifikowanej:

| Miejsce | Zmiana |
|---|---|
| `CRITERIA`, cztery grupy z `windowAnchor:"dawka-podtrzymujaca"`, przed `metric` | dodane `dawkiPodtrzymujaceMg`, `maksDawkaTolerowana`, `zdanieBezDawki`, u dzieci i młodzieży także `zdanieNizszaDawka`, a w Wegovy 12–17 lat `zdanieWiekszaDawka` |
| `CRITERIA`, Saxenda 6–11 i 12–17 lat, `rule` | „…; ChPL dopuszcza też kryterium BMI z‑score — bez progu bezwzględnego, ΔbmiSDS do oceny klinicznej” → „redukcja BMI lub Z-score BMI o ≥4% po 12 tyg. dawki 3,0 mg/d (lub maks. tolerowanej) — inaczej odstawić i ponownie ocenić”; `zdanie` bez zmian |
| `evaluate`, kotwica | `K=ka(a,…)` → `O=e.okno&&a.windowAnchor==="dawka-podtrzymujaca"?e.okno:null,K=O?{tygodnie:O.tygodnieNaDawce,tryb:"rzeczywista",odWlaczenia:O.tygodnieLeczenia}:ka(a,…)`; niżej: wynik niesie `okno` i `powod`, a przy zamkniętym oknie zwraca `ocenaPrzedOknem(t,a,e,O)` |
| `evaluate`, „odstawić” i ocena z bmiSDS bez okna | nowe `bezDawki` (`powod:"brak-okna"`), gdy znany jest tylko czas nominalny: `return bezDawki\|\|u(t,…)` w dwóch miejscach |
| `evaluate`, „odstawić” przy oknie od Włączenia (Mysimba) | przed `u(t,{status:a.hardStop?"fail-stop":…})` doszło `(a.windowAnchor==="start"&&m(e.pelneTygodnie)!=null&&e.pelneTygodnie<a.windowWeeks?u(t,{status:"before-window",weeks:e.pelneTygodnie,weeksLeft:…}):null)\|\|`; bez `pelneTygodnie` wynik jak dotąd |
| `var g={…}` na końcu pliku | eksport `czytajDawke`, `jakWpisacDawke`, `oknoOceny`, `oknoOdWlaczenia`, `czasNaOcene` |

`vilda_auth_ui.js` — nowe czytelne funkcje między `Ob_pkt` a `Ob_css`: `Ob_wzrostZmniejszenia`, `Ob_okno`, `Ob_schemat`, `Ob_poTyg`,
`Ob_wiekszaDawka`, `Ob_zscore`, `Ob_pelnyOkres`, `Ob_przedOknem`, `Ob_odDawki`. Zmienione czytelne: `Ob_dz` (argument `dzis`), `Ob_dzCzeka`
(data wg schematu), `Ob_dzOcena` (stan i data okna, wynik pełnego okresu, przerwa albo niższa dawka, `pelneTygodnie` z `oknoOdWlaczenia`),
`Ob_pkt`, `Kl_leczenie` (`o.dzis`, tylko testy), `Ko_dawkaOd` (argument `okno`), `Ko_werdykt` (`calosc`). W części zminifikowanej:

| Kotwica | Było | Jest | Dlaczego |
|---|---|---|---|
| `Cl` | `Kl_wy.dawkaOd=Ko_dawkaOd(Ob_k.pts)` | `…Ko_dawkaOd(Ob_k.pts,typeof Ob_okno=="function"?Ob_okno(Ob_k):null)` | Kafelek „Aktualna dawka” ma tę samą datę co ocena, przy każdej czytelnej dawce. |
| `Ml` | `function Ml(t,a,n,Ob_dzs,Kl_wy)` | `function Ml(t,a,n,Ob_dzs,Kl_wy,Kl_dzis)` | „Dziś” do „oceń teraz”; aplikacja go nie podaje, więc liczy się bieżąca data. |
| `Ob_b`, wejście oceny | `$.evaluate({…,bmiSdsDelta:mt})` | `$.evaluate({…,bmiSdsDelta:mt,okno:Ob_po?Ob_po.okno:typeof Ob_okno=="function"?Ob_okno(Ob_m):null})` | Bez okna kryteria nie orzekają o odstawieniu w czterech grupach. |
| `Ob_b`, wejście oceny, Mysimba | `_=!1,Q=S;` | `_=!1,Q=S,Ob_wl=null;`, a do `evaluate` także `pelneTygodnie:(Ob_wl=typeof $.oknoOdWlaczenia=="function"?$.oknoOdWlaczenia(it,l,c):null)&&Ob_wl.pelneTygodnie` | „Odstawić” dopiero po pełnych 112 dniach od Włączenia. |
| `Ob_b`, `A` (tygodnie w opisie) | `KT=…windowAnchor==="dawka-podtrzymujaca"` i „N tyg. stosowania dawki podtrzymującej” | `f.okno?Ob_poTyg(f):` i dotychczasowe „N tyg.” | Rzeczywiste tygodnie na dawce albo tygodnie leczenia. `KT` usunięte. |
| `Ob_b`, `clinical-zscore` | „ChPL nie podaje bezwzględnego progu dla z-score — decyzja należy do lekarza.” | `Ob_zscore(ht)`: „ChPL: BMI lub Z-score BMI o ≥ 4%. … decyzja lekarza.”; przed progiem „Próg (” zamiast „Próg BMI (” | ChPL podaje 4% także dla Z-score, a `rule` mówi teraz o BMI lub Z-score. |
| `Ob_b`, `before-window` | `gt={cls:"wait",…}` z „Trwa zwiększanie dawki…” albo „Obecnie N. tydz. stosowania dawki podtrzymującej.” | `gt=Ob_przedOknem(f,ht,Ob_m,l,Ob_wl,_,Q,Kl_dzis)` | Została tu sama Mysimba. Od 109. do 111. dnia tekst podaje dzień oceny, po 112 dniach bez wpisu prosi o pomiar, a gdy bez dat nie wiadomo, czy minęło 16 tygodni — o datę. |
| `Ob_b`, po wyborze werdyktu | — | `var Ob_od=f&&f.okno?Ob_odDawki(f,ht,Ob_m,Kl_dzis,a,n):null;Ob_od&&(gt=Ob_od);` | Tytuł, pigułka i zdania na każdy powód. |
| `Ob_b`, nota o czasie nominalnym | `try{if(gt&&f&&f.anchorMode==="nominalna"&&…)gt.desc=…}catch{}` | w tym miejscu `gt&&typeof Ob_wiekszaDawka=="function"&&(gt.desc+=Ob_wiekszaDawka(Ob_m,ht))` | Założenia już nie ma. Nastolatek na 7,2 mg: zdanie ChPL o dawkach większych niż 2,4 mg. |
| `Ob_b`, cykl zakończony | `if(Ob_m.end&&gt)` | `if(Ob_m.end&&gt&&!gt.gotowe)` | `Ob_odDawki` zwraca gotowy tekst dla zakończonego cyklu. |
| `Ob_b`, linia „Przeglądu” | opis z `gt.desc` | `gt.linia` przed `gt.desc` i `calosc:!Ob_cz&&!!gt.linia` | Dwa zdania tam, gdzie pierwsze nie mówi, co dalej. |

Opis P-OTYLOSC-WZROST wyżej podaje kotwicę „przed notą o kotwicy nominalnej”; tej noty już nie ma.

**Granice.** Bez nowego pliku ładowanego przez strony. Sejf, dziennik, zapis, eksport i synchronizacja bez zmian. Wzorzec sprzed zmiany do
testów: `tests/fixtures/otylosc-kryteria-przed-z32.js.txt` (kopia modułu, nie jest ładowana). Wersje `?v=`, precache i `SW_VERSION`
ustawia `npm run podbij-wersje`; po nim `node tools/clinical-audit-auth-delta.mjs --write`, bo zmienił się `vilda_auth_ui.js`.

## Łatka P-OTYLOSC-WIEK-WLACZENIA — kryterium ChPL według wieku przy Włączeniu, „odstawić” u dorosłych (Z37, Z38; `obesity_response_criteria.js`, `vilda_auth_ui.js`, `vilda_postepy_doroslego.js`, 2026-12-24)

Reguły, przypadki i ograniczenia: `docs/clinical/ALGORITHMS.md`, wpis P-OTYLOSC-WIEK-WLACZENIA. Zmiana wprost w publikowanych plikach, bez
ponownej minifikacji.

| Plik i miejsce | Było | Jest | Dlaczego |
|---|---|---|---|
| `obesity_response_criteria.js`, `CRITERIA` (część zminifikowana), Wegovy 12–17 lat, Saxenda 6–11 i 12–17 lat, przed `zdanie` | — | `ponownaOcena:!0,` | Grupy, których zdanie z ChPL mówi „poddać ocenie”. `evaluate` tego pola nie czyta. |
| `vilda_auth_ui.js`, `Ob_b` (część zminifikowana), `fail-stop` | `krotko:Kl_k="wg ChPL odstawi\u0107 i ponownie oceni\u0107"` | `krotko:Kl_k="wg ChPL odstawi\u0107"+(ht.ponownaOcena?" i ponownie oceni\u0107":"")` | Z38. Tytuł i pigułka powstają z `Kl_k`. |
| `vilda_auth_ui.js`, `Ob_pelnyOkres` (czytelna) | `(masa ? "." : " i poddać je ocenie.")` | `(G.ponownaOcena ? " i poddać je ocenie." : ".")` | Ten sam warunek w obu miejscach; tekst bez zmian. |
| `vilda_postepy_doroslego.js`, `analizuj` (czytelne źródło) | `wiekLat` do `punktDecyzyjny` z wieku obecnego | z wieku przy Włączeniu bieżącego cyklu; bez niego z wieku obecnego | Z37. |

W `vilda_postepy_doroslego.js` poprawiono też trzy komentarze: nagłówek pliku i dwa o różnicach z Kartą. Kod `punktDecyzyjny`, ekranu i kartek
„Postępów” oraz `vilda_cykle_leczenia.js` bez zmian; co przez zmianę kryterium widać na ekranie i kartkach, mówi `ALGORITHMS.md`.
Podobny komentarz w nagłówku `vilda_postepy_doroslego_dane.js` („dla semaglutydu i tirzepatydu ChPL nie podaje ani progu, ani terminu”) dotyczy
dorosłych. Zostaje do najbliższej zmiany tego pliku, bo sam komentarz nie jest wart nowego numeru wersji.

## Łatka P-OTYLOSC-PRZERWA — „0 mg” na wykresie dawki, tytuł oceny w przerwie, ostrzeżenia monitora (Z39; `vilda_auth_ui.js`, `obesity_response_criteria.js`, `obesity_therapy_monitor.js`, 2026-12-24, uzupełnienie 2026-12-28)

Reguły, przypadki i ograniczenia: `docs/clinical/ALGORITHMS.md`, wpis P-OTYLOSC-PRZERWA. Zmiana wprost w publikowanych plikach, bez
ponownej minifikacji.

`obesity_response_criteria.js` (część czytelna): wyrażenia `Od_ODSTAWIONO` i `Od_ZERO_TABL` oraz jeden wiersz w `czytajDawke` — „odstawiono” i „0 tabl.”
czytane jako `{ rodzaj: "inna", mg: 0 }`, tak jak „0 mg”. `Od_WZOR`, progi i `oknoOceny` bez zmian.

`vilda_auth_ui.js` — nowe czytelne funkcje przed `Ob_poTyg`: `Ob_zeroMg` (dawka „0 mg” według `czytajDawke`), `Ob_przerwa` (pierwszy
z wpisów „0 mg” na końcu trwającego cyklu albo null; dawkę, po której tego samego dnia jest wpis z inną, pomija jak `oknoOceny`), `Ob_przerwaOceny` (przerwa, która zmienia tytuł: przy `pass` zawsze, przy `fail-stop` tylko
w oknie liczonym od Włączenia, czyli przy Mysimbie), `Ob_dawkaWykresu` (dawka wpisu na wykresie). Zmienione czytelne: `Ob_poTyg`
(argument `przerwa`), `Ob_dzOcena` (przy `pass`, a przy Mysimbie także `fail-stop`, podpis wersji wpisu mówi też o przerwie), `Ko_dawkaOd` (trzeci argument `przerwa`: „0 mg” od
tego samego dnia co w zdaniu oceny, także przy leku bez okna od dawki). W części zminifikowanej:

| Kotwica | Było | Jest | Dlaczego |
|---|---|---|---|
| `Ob_b`, `A` (tygodnie w opisie) | `var A=f&&f.okno?Ob_poTyg(f):` | `var Ob_ps=f?Ob_przerwaOceny(f.status,ht,Ob_m):null,Ob_pz=…,A=f&&f.okno?Ob_poTyg(f,Ob_ps):` | „od Włączenia” zamiast „leczenia”, gdy liczba obejmuje przerwę. `Ob_pz` to zdanie o początku przerwy. |
| `Ob_b`, `pass` | `gt={cls:"good",ic:"✓",krotko:Kl_k="kontynuować leczenie",title:"Odpowiedź wystarczająca — …",desc:…}` | każde pole zależy od `Ob_ps`: `wait`, ⚖️, „przerwa — ocenia lekarz”, nowy tytuł; do `desc` dochodzi `Ob_pz` („Dawka 0 mg we wpisach od …” albo „Ostatnia dawka: 0 mg.”) | Karta nie pisze „kontynuować leczenie” przy przerwanym leku. |
| `Ob_b`, `fail-stop` | `gt={cls:"bad",ic:"✗",krotko:Kl_k="wg ChPL odstawić"+…,title:"Odpowiedź niewystarczająca — "+Kl_k,desc:…}` | każde pole zależy od `Ob_ps`: `wait`, ⚖️, „przerwa — ocenia lekarz”, „Próg nieosiągnięty, leczenie przerwane — ocenia lekarz”, `desc` z `Ob_pz` | Mysimba w przerwie (decyzja 2026-12-28). |
| `Ob_b`, po `Ob_od&&(gt=Ob_od);` | — | `Ob_ps&&!Ob_zeroMg(c)&&(gt.linia=gt.desc);` | Puste pole po „0 mg”: kafelek dawki pokazuje „—”, więc zdanie o „0 mg” stoi też w „Przeglądzie”. |
| `Cl`, `Kl_wy.dawkaOd` | `Ko_dawkaOd(Ob_k.pts,…Ob_okno(Ob_k):null)` | `Ko_dawkaOd(Ob_k.pts,…Ob_okno(Ob_k):null,typeof Ob_przerwa=="function"?Ob_przerwa(Ob_k):null)` | Kafelek i zdanie oceny podają ten sam początek przerwy. |
| `Al`, dawka punktu | `t.map(function(y){…dose:El(y.dose)…` | `t.map(function(y,j){…dose:Ob_dawkaWykresu(y,j,t)…` | „0 mg” to zero, a nie brak dawki. |
| `Al`, warunek wykresu | `…length<2)return null` | `…length<2\|\|!o.some(function(y){return y.dose>0}))return null` | Samych zer wykres nie rysuje. |
| `_l`, przed `_=[]` | — | `Ob_ze=R.indexOf(0)>=0,Ob_np=[]` i funkcja `Ob_ty(A,X)` | Tylko gdy na wykresie jest zero: podpis masy przechodzi na drugą stronę punktu, jeżeli trafiłby na podpis dawki. |
| `_l`, wysokość podpisu masy (dwa miejsca) | `yt(st)+(X%2?F+14:-(F+7))` i `ft+(…)` | `Ob_ty(A,X)` | Bez zera wartość jest taka jak dotąd. |
| `_l`, podpis masy | `tt.appendChild(st)` w pętli | przy zerze biała obwódka i `Ob_np.push(st)`, a dopisanie po linii dawki | Pion przerwy przechodzi przez punkt masy. |
| `_l`, podpis dawki | `x:X.toFixed(1)…"text-anchor":"middle"` | `x:(Ob_z?X-F-4:X).toFixed(1)…"text-anchor":Ob_z?"end":"middle"` | „0 mg” stoi po lewej stronie pionu, a nie na nim. |

`obesity_therapy_monitor.js` — dwa teksty w pytaniu o potwierdzenie przy poprawianiu wpisu, brzmienia z planu (Z39):

| Usuwane pole | Było | Jest |
|---|---|---|
| data | „…z dat na wiek, a okno oceny 12/16 tyg. policzy się w przybliżeniu z wieku (dokładność ~miesiąc).” | „…z dat na wiek. Czas do oceny wg ChPL policzy się w przybliżeniu z wieku, a gdy to nie wystarczy, Karta wstrzyma ocenę i poprosi o datę.” |
| dawka | „…oś czasu bierze tylko punkty z czytelną dawką.” | to samo zdanie i „Wegovy 12–17 l. i Saxenda: termin oceny wg ChPL może się przesunąć albo ocena się wstrzyma.” |

Testy ze źródłem: `tests/unit/kotwica-okna-chpl.test.mjs` zna nowe wywołanie `Ob_poTyg(f,Ob_ps)`; wzorzec
`tests/fixtures/otylosc-monitor-wzorzec.json` odtworzono przez `OTYLOSC_MONITOR_ZAPISZ=1` (zmieniły się tylko te dwa teksty).

**Granice.** Bez nowego pliku ładowanego przez strony. Sejf, dziennik, zapis, eksport i synchronizacja bez zmian. Wersje `?v=`, precache
i `SW_VERSION` ustawia `npm run podbij-wersje`; po nim `node tools/clinical-audit-auth-delta.mjs --write`, bo zmienił się `vilda_auth_ui.js`.

## Łatka P-OTYLOSC-SAXENDA-18 — Saxenda włączona przed 18. urodzinami, wizyta po nich, bez zmiany bmiSDS (Z41; `vilda_auth_ui.js`, 2026-12-28)

Reguły, przypadki i ograniczenia: `docs/clinical/ALGORITHMS.md`, wpis P-OTYLOSC-SAXENDA-18. Zmiana wprost w publikowanym pliku, bez
ponownej minifikacji. `obesity_response_criteria.js` bez zmian: `evaluate` nie zna wieku na wizycie i oddaje dalej `fail-stop`.

Nowa czytelna funkcja przed `Ob_pelnyOkres`: `Ob_bezSdsPo18(f, G, p)` — prawda, gdy ocena to `fail-stop` w grupie z miarą `bmiPctOrZscore`, wynik nie ma
`achievedSdsDelta`, a wiek w ocenianym wpisie `p` to co najmniej 216 miesięcy (ta sama granica, od której `Mn` nie liczy bmiSDS). W części zminifikowanej:

| Kotwica | Było | Jest | Dlaczego |
|---|---|---|---|
| `Ob_b`, przed gałęzią `fail-stop` | `…:f.status==="fail-stop"?gt={cls:Ob_ps?…` | `…:Ob_bezSdsPo18(f,ht,Ob_po&&Ob_po.inny?Ob_po.punkt:c)?gt={cls:"wait",ic:"⚖️",krotko:Kl_k="ocenia lekarz",title:"Próg BMI nieosiągnięty, zmiany bmiSDS nie policzono — "+Kl_k,desc:…}:f.status==="fail-stop"?gt={cls:Ob_ps?…` | Tytuł i pigułka z `Kl_k`. `desc` ma układ i zdania z gałęzi `clinical-zscore`, bez ΔbmiSDS. |

Zakończony cykl nie wymagał zmiany: „odpowiedź była niewystarczająca” wymaga `cls` równego `bad`, a tu jest `wait`.

## Łatka P-OTYLOSC-OCENIA-LEKARZ — „ocenia lekarz” zamiast zalecenia bez podstaw (Z44 a i d, Z46; `vilda_auth_ui.js`, `vilda_cykle_leczenia.js`, 2026-12-30)

Reguły, przypadki i ograniczenia: `docs/clinical/ALGORITHMS.md`, wpis P-OTYLOSC-OCENIA-LEKARZ. Zmiana wprost w publikowanym pliku, bez
ponownej minifikacji. `obesity_response_criteria.js` bez zmian.

Czytelne funkcje: `Ob_przerwaOceny(status, c)` bez warunku o Mysimbie i bez argumentu `G`; nowe `Ob_nieodczytana(status, G, c)`, `Ob_plec(plec)` i
`Ob_powodBezSds(p, plec, populacja)`; `Ob_bezSds(f, G)` w miejscu `Ob_bezSdsPo18(f, G, p)`, bez warunku wieku. `Ob_dzOcena` dopisuje do porównania dwóch
wersji „nieodczytana dawka”, a `Ob_odDawki` — „zmiany bmiSDS nie policzono”. W części zminifikowanej:

| Kotwica | Co się zmienia |
|---|---|
| `Mn` | bez płci (`Ob_plec`) zwraca `null`; silnik BMI dostaje „M” albo „F” zamiast surowego tekstu |
| `Ob_b`, gałęzie tytułu | kolejność: brak zmiany bmiSDS, nieodczytana dawka, próg osiągnięty, nieosiągnięty |
| `Ob_b`, opis i linia „Przeglądu” | powód braku bmiSDS albo zdanie o nieodczytanej dawce |

W `vilda_cykle_leczenia.js` (czytelne źródło) pole „Dawka” ma podpowiedź `vdoDoseHint` i wskazuje ją w `aria-describedby`.

## Łatka P-OTYLOSC-ZDANIA-OCENY — zdania obok oceny (Z40, Z42, Z43, Z44 b, c, e, Z45, 2026-12-30)

Reguły, przypadki i ograniczenia: `docs/clinical/ALGORITHMS.md`, wpis P-OTYLOSC-ZDANIA-OCENY. Zmiana wprost w publikowanych plikach, bez ponownej minifikacji.

- `vilda_auth_ui.js`, czytelne funkcje: nowe `Ob_brak(p)` (czego brakuje do BMI) i `Ob_zdaniePrzerwy(od)`; zmienione `Ob_pkt`, `Ob_pelnyOkres`, `Ob_odDawki`,
  `Ob_wiekszaDawka`, `Ob_dawkaWykresu`, `Ko_kafelki`. W części zminifikowanej `Ob_b`: `Ob_pz` z `Ob_zdaniePrzerwy`, dopisek przed oknem, brak danych i brak
  kryterium bez rad po Zakończeniu, podpis „Redukcji BMI”, `bmiBrakCzego`.
- `obesity_response_criteria.js`: `reason` przy braku pomiaru w `evaluate`.
- `vilda_postepy_doroslego.js`: `uwagaKryterium` w wyniku i wiek z pierwszego wpisu; `…_ui.js` i `…_wydruk.js` ją pokazują razem ze zmianą BMI w %.

## `vilda_otylosc_wpisy.js` — czytelne odpowiedniki funkcji monitora otyłości (P-OTYLOSC-WPISY-FUNKCJE, 2026-12-24)

Nowy plik jest czytelnym źródłem; żaden artefakt się nie zmienia. Do 2026-12-29 pliku nie ładowała żadna strona; podłączył go widok „Wpisy”
(P-OTYLOSC-WPISY-WIDOK, etap 7). Opis i nazwane różnice:
`docs/clinical/ALGORITHMS.md`, wpis P-OTYLOSC-WPISY-FUNKCJE. Monitor (`obesity_therapy_monitor.js`) liczy nadal swoim
kodem i do etapu 8b planu jest wzorcem testu różnicowego: zmiana reguły albo tekstu dotyczy obu miejsc naraz.

Do podłączenia plik stał na liście `NOT_LOADED_YET` w `tests/support/pwa-changed-resource-inventory.mjs`, bo testy trybu
offline wymagają precache od każdego nowego pliku. Podłączenie to `?v=`, wpis precache i usunięcie z tej listy; testy same tego pilnują.

| Monitor | `vilda_otylosc_wpisy.js` |
|---|---|
| `D`, `ct`, `H`, `K`, `A`, `it`, `at` | `wiekMies`, `wiekTekst`, `dataPL`, `dataISO`, `zeZnakiem`, `zmiana` |
| `L`, `ut`, `CyW`, `CyP` | `bmiPunktu`, `bmiSds`, `wiersz`, `poOdniesieniu` |
| `CyC`, `CyL`, `CyM`, `CyN`, `CyG`, `CyT` | `cykl`, `lekCyklu`, `opisMomentu`, `czasCyklu`, `liczbaPunktow`, `przerwaMiedzy` |
| `x`, `f`, `R`, `Hw`, `Eh` | `liczbaZPola`, `nazwa`, `listaWpisow`, `odczytajPola` |
| `vt`, `Ed`, `Eb`, `Cw`, `Hk`, `Lkbrak` | `sprawdzWpis`, `kandydat`, `pytania`, `usuniete`, `odmowaRegul`, `dawkaBezLeku` |
| `CyS` | `przydzial`, `zdaniePrzydzialu` |

## Łatka P-PDF-TLO-GABINETU — raport z wizyty i dieta powstają z Gabinetu (`vilda_chrome.css` 75 → 76, SW 1.1.907, 2026-12-28)

`vilda_chrome.css` jest czytelnym źródłem. Zmienia się jedna wartość: zapas w `--vhome-workspace-background`.

| Miejsce | Było | Jest |
|---|---|---|
| tło `body` powierzchni roboczej Gabinetu | `color-mix(in srgb,var(--bg) 40%,var(--card))` | `#f9fbfb` |

**Dlaczego.** `html2canvas` 1.4.1 przy każdym rysowaniu czyta obliczone tło `<html>` i `<body>`. Przeglądarka oblicza `color-mix()`
do zapisu `color(srgb …)`, którego biblioteka nie zna, więc „Dokumenty” kończyły się komunikatem „Attempting to parse an unsupported
color function "color"” zamiast pliku. Kolor jest wynikiem tego samego działania na `#ffffff` i `#f5f9f9`: (249; 251,4; 251,4),
po zaokrągleniu `#f9fbfb`. „Ciemne tło” (`--appearance-page-background`) bez zmian.

**Zasada.** W dokumentach, z których powstaje PDF, tło `html` i `body` ma zapis zrozumiały dla `html2canvas` (hex, `rgb()`, `rgba()`,
`hsl()`). `tests/e2e/pdf-tlo-gabinetu.spec.mjs` pilnuje zapisu tła `body` i tego, że raport z wizyty i dieta powstają z treścią na
odblokowanym koncie. Zgodności `#f9fbfb` z `--bg` i `--card` test nie sprawdza: po zmianie któregoś z nich przelicz tę wartość ręcznie.

## Kopia plikowa do potwierdzenia wysłania (P-KOPIA-DO-POTWIERDZENIA, 2026-12-28)

**Po co.** Przy włączonej synchronizacji i bez wybranego folderu automatyczna kopia `.wiw` powstawała najwyżej raz na 7 dni, także
wtedy, gdy serwer niczego nie przyjmował. Świeżość oceniano po `lastSyncAt`, który zmienia też samo pobranie danych.

**Reguła.** Plik zastępuje tylko wysłanie potwierdzone przez serwer.

| Stan (`getCloudCopyStatus().state`) | Kiedy | Kopia plikowa po zapisie |
|---|---|---|
| `missing` | brak potwierdzenia, odmowa (HTTP 402) albo zmiana czeka ponad 15 minut | powstaje, ze zwykłym minimalnym odstępem |
| `waiting` | zmiana czeka krócej niż 15 minut | jak przy `confirmed`; sprawdzenie ponawia się po upływie 15 minut |
| `confirmed` | nic nie czeka | jak dotąd: bez pliku, z zabezpieczeniem raz na 7 dni bez świeżego `lastSyncAt` (V4 zawsze) |

**Zapis.** `localStorage`, klucz `vilda-cloud-copy-v1:<userId>`: czasy i numery zmian, bez danych pacjentów. Nie powstaje w sesji
jednorazowej ani w trybie „tylko chmura”. Wyłączenie synchronizacji kasuje zapisy
wszystkich kont w przeglądarce, a reset jej stanu i usunięcie danych z serwera — zapis bieżącego konta. Po
usunięciu konta z urządzenia zostaje, tak jak inne znaczniki synchronizacji konta. Numer zmiany zawsze rośnie, więc wysłania
nakładające się w czasie nie potwierdzają zmian, których nie objęły. Potwierdzenia zgłaszają obie drogi wysyłki (starsza i V4)
istniejącym wywołaniem `beginCloudPublication()`; `vilda_sync.js` i `vilda_epoch_sync.js` bez zmian.

**Ponowne sprawdzenie.** Tworzy plik tylko wtedy, gdy najnowszej zmiany nie ma ani serwer, ani wcześniejszy plik, więc kilka otwartych
okien nie powiela kopii. Po odblokowaniu konta albo ponownym wczytaniu strony rusza po dwóch minutach, żeby synchronizacja mogła
najpierw potwierdzić zmianę.

**Granice.** Zamknięta aplikacja nie tworzy pliku; sprawdzenie wraca po jej otwarciu. Import karty z pliku i scalenie kopii konta nie są
liczone jako zmiana czekająca na wysłanie: jak dotąd wysyła je dopiero następna zmiana. Kopia do wybranego folderu, wyłączona synchronizacja, kopia na
żądanie, format pliku, szyfrowanie, sejf i obliczenia bez zmian. Po aktualizacji pierwszy zapis może dać jeden plik, zanim serwer
pierwszy raz potwierdzi wysłanie.

**Odtworzenie.** Warstwa `tests/fixtures/cloud-copy-source-delta.json` (`transformSource` z `tools/source-byte-delta.mjs`) odtwarza
`vilda_sync_integration.js`, `vilda_file_export.js` i `inline_ustawienia_04.js` w obu kierunkach. Sprawdzają to
`tests/unit/kopia-do-potwierdzenia.test.mjs` i `tests/e2e/kopia-do-potwierdzenia.spec.mjs`.

## Odtworzenie konta z pliku kluczem odzyskiwania (P-ODTWORZENIE-KLUCZEM, 2026-12-28)

**Po co.** Plik kopii konta `.wiw` zawiera dane potrzebne do otwarcia go kluczem odzyskiwania, a sejf od dawna to obsługuje
(`restoreVaultBackup(plik, klucz, {useRecoveryKey: true})`). Ekran „Odtwórz konto z kopii” pytał jednak tylko o hasło.

**Reguła.** Na ekranie można przełączyć się na klucz odzyskiwania. Trzeba wtedy podać także nowe hasło. Po odtworzeniu ekran od razu
ustawia je tą samą drogą co „Zapomniałem hasła” (`confirmCredentialOperation` i `resetPasswordWhileUnlocked`). Klucz się nie zmienia.
Format klucza i siła hasła są sprawdzane przed odtworzeniem, więc błąd w polu nie zakłada konta.

**Gdy samo hasło się nie ustawi.** Konto jest już odtworzone. Ekran mówi o tym wprost i pozwala ponowić tylko ustawienie hasła.

**Granice.** Działa klucz, który obowiązywał w chwili tworzenia pliku. Plik bez danych klucza można otworzyć tylko hasłem. Zmiana hasła nie
zmienia wcześniejszych plików kopii. Format pliku i `vilda_vault.js` pozostają bez zmian.

**Testy.** `tests/e2e/odtworzenie-kluczem.spec.mjs`.

## Wizyta przy wpisie leczenia otyłości — odczyt (P-OTYLOSC-DO-KARTY, etap 4, PR A, 2026-12-28)

Zakres i teksty: `docs/OTYLOSC_DO_KARTY_PLAN.md`, „Etap 4”. Zmiana wprost w czytelnych źródłach: `vilda_cykle_leczenia.js` (oznaczenie wizyty
przy wersji wpisu, znaki przy wpisie), `vilda_visit_history_ui.js` (grupa „Leczenie otyłości”), `vilda_home_visit_history.js` (opis kartki,
`wpisyDoKosza`, `confirmRemoval`), `vilda_home_gabinet.js` (odczyt wpisów przed oknem Kosza) i `vilda_auth_ui.css` (`.vdo-znak`).

**Granice.** Bez nowego pliku ładowanego przez strony. Sejf, manifest natywny, eksport, import i monitor DocPro bez zmian; obliczenia i
interpretacje kliniczne też. Wzorzec sprzed zmiany do testów: `tests/fixtures/otylosc-dziennik-przed-wizyta.js.txt` (kopia modułu
`vilda_cykle_leczenia.js` z `3dae35b2e`, nie jest ładowana) — tak czyta i poprawia wpisy urządzenie bez tej zmiany. Takie urządzenie pokaże
oznaczony wpis w szczegółach wizyty na surowo; danych nie zmienia.

**Testy.** `tests/unit/dziennik-otylosci-wizyta.test.mjs`, `tests/unit/visit-history-ui.test.mjs`, `tests/unit/whole-visit-trash.test.mjs` i
`tests/e2e/home-gabinet-visit-trash.spec.mjs`.

## Listy pacjentów z dziennika leczenia i żółta linia (P-OTYLOSC-LISTY, etap 4, PR B, 2026-12-28)

Opis działania i przypadki: `docs/clinical/ALGORITHMS.md`, P-OTYLOSC-LISTY. Czytelne źródła:

- `vilda_otylosc_karta_ui.js` (nowy, `window.VildaOtyloscKartaUI`) — `linia` (odczyt zapisów i tekst linii w karcie), `stanWizyty` (czy karta
  działa w otwartej wizycie), `dataWizyty`. Ładuje go osiem stron zaraz po `vilda_cykle_leczenia.js`; w service workerze ma wpis precache
  i jedzie w paczce wizyt (`tools/build-visit-ui-precache.mjs`);
- `vilda_cykle_leczenia.js` — `listaDoZapisu`, `listaWyjsciowa`, `lustro`, `lekZListy`, `faktyList`, `zgodneListy`, `wlasciwa`, `trescLinii`,
  `ustawListe` i przełącznik `LISTA_WIZYTY_Z_DZIENNIKA`;
- `vilda_home_encounter.js` — lista przy otwarciu, F5 i zapisie wizyty, szybka ścieżka, `applyObesityEntry` (wpis z Karty na listę w formularzu);
- `vilda_patient_treatment_ui.js` — odświeżanie karty otyłości i ogłoszenie linii czytnikowi ekranu
  (stały, pusty element `role="status"` w sekcji; zmienia się w nim tylko tekst).

**`vilda_auth_ui.js`, zmiany w miejscu.** `Ob_dz` dostaje ostatni argument z opcjami Karty (`prezentacja`, `captureVisitBinding`, `snapshotId`), a
jej odświeżenie rysuje kartę tylko przy innych danych. `Ko_karta` wstawia linię pod nagłówkiem. Widok karty w Gabinecie ma własną pamięć
(`Ko_widokiGabinetu`), którą czyści `Kg_nowePrzyjecie`. Nowe API: `window.VildaKartaOtylosci` — `przerysuj(box)` po zmianie wizyty,
`odswiez(box)` po zmianie danych. `vilda_auth_ui.css`: `.vdo-listy` (tło `#fff7e4`, ramka `#e3bd6d`).

**Granice.** Sejf, manifest natywny, eksport, import i monitor DocPro bez zmian. Wersje ustawia `npm run podbij-wersje`; po nim
`node tools/build-visit-ui-precache.mjs --write` i `node tools/clinical-audit-auth-delta.mjs --write`.

## „+ Kontynuacja” z pomiarem wizyty (P-OTYLOSC-KONTYNUACJA, etap 4, PR C, 2026-12-29)

Reguły i przypadki: `docs/clinical/ALGORITHMS.md`, P-OTYLOSC-KONTYNUACJA; ustalenia i teksty: `docs/OTYLOSC_DO_KARTY_PLAN.md`, „Etap 4”. Bez nowego
pliku ładowanego przez strony. Czytelne źródła:

- `vilda_cykle_leczenia.js` — `wpisDoPodpowiedzi`, `pomiarWizytyWpisu`, `wpisZPomiaremWizyty`, `tylkoDoOdczytu`, `kartyWizyt`; okno wpisu, „Usuń”,
  „Cofnij”, „Przywróć” i kolejność zapisu (`zapiszWpis`): wizyta, świeży odczyt dziennika, wpis, lista w formularzu, komunikat;
- `vilda_otylosc_karta_ui.js` — `wolno` (kto i gdzie zmienia wpis), pomiar otwartej wizyty, „Skąd pomiar”, teksty okna, ostrzeżenie, komunikat,
  znacznik dodanego wpisu w `sessionStorage` (`vildaOtyloscDodanyWpis`, same identyfikatory), `naCzasZapisu` i `zapisBezOkna`;
- `vilda_home_encounter.js` (`submitVisit`) i `vilda_home_gabinet.js` (`requestPatientClose`) — „Zakończ wizytę”, „Zapisz zmiany” i „Zamknij
  kartę” czekają na zapis wpisu bez okna (`zapisBezOkna`);
- `vilda_patient_treatment_ui.js` — ostrzeżenie odświeżane po zmianie masy i wzrostu w Analizie; ogłoszenie komunikatu po dodaniu wpisu;
- `vilda_unsaved_guard.js` — zdanie „Dodany wpis leczenia otyłości zostanie.”;
- `vilda_auth_ui.css` — `.vdo-skad-pomiar`, `.vdo-znak-ta`, żółte ostrzeżenie.

**`vilda_auth_ui.js`, zmiana w miejscu.** `Ob_dz` przekazuje sekcji `prezentacja` i `captureVisitBinding`, a po dodaniu wpisu otwiera widok „Wpisy”.

**Granice.** Sejf, manifest natywny, eksport, import, monitor DocPro i `vilda_otylosc_wpisy.js` bez zmian. Wersje ustawia `npm run podbij-wersje`; po nim
`node tools/build-visit-ui-precache.mjs --write` i `node tools/clinical-audit-auth-delta.mjs --write`.

## Zdarzenia przebiegu leczenia otyłości w Karcie (P-OTYLOSC-ZDARZENIA, etap 5, PR 5a, 2026-12-30)

Włączenie, Zakończenie i zmiana leku. Ustalenia: `docs/OTYLOSC_ETAP5_USTALENIA.md`. PR 5a daje samo API, bez okien i przycisków. Nie ma nowego pliku
ładowanego przez strony. Czytelne źródła:

- `vilda_cykle_leczenia.js`, przełącznik: `ZDARZENIA_W_KARCIE` (jedna linia; od PR 5d `true`). Przy `false` `zdarzenie` zwraca `wylaczone`, zanim cokolwiek
  odczyta, a dostęp, jeden wpis z pomiarem wizyty, ostrzeżenie przed Koszem i wiek w „+ Kontynuacja” działają jak po etapie 4;
- `vilda_cykle_leczenia.js`, dziennik: `planZdarzenia` (jeden plan; Zakończenie przed Włączeniem, które ma chwilę o 1 ms późniejszą, więc kolejność nie zależy od losowej końcówki numeru),
  `sprawdzZdarzenie` (oba wpisy przez reguły przed zapisem, z numerami jak przy zapisie), `wpisyNaLiscie`
  (czy zapisana wizyta zna wpisy), `wpisyZPomiaremWizyty`, `kontynuacjaPozaWizyta`, `maWiek` i `wiekDoWpisu`. `planNowego` odmawia nowego wpisu bez
  wieku także przy wyłączonym przełączniku. Monitor DocPro odmawia go wcześniej tym samym warunkiem (lata i miesiące razem powyżej zera), więc nic się
  w nim nie zmienia. Wartości ujemnych nie przyjmują dodatkowo `maWiek` i `planZdarzenia`, czyli tylko nowa droga z Karty. Przy wyłączonym przełączniku okno „+ Kontynuacja” ma wyjątek (`bezWieku`);
- `vilda_cykle_leczenia.js`, Karta: `VildaDziennikOtylosciUI.zdarzenie(ctx, opcje)` z `zapisz()` przy otwartym oknie (dziennik) i `zakoncz()` po jego zamknięciu (wizyta).
  `VildaHomeEncounter.save` przy otwartym oknie nie zapisuje, dlatego kroki są dwa. Wyniki i kody są w komentarzu funkcji. `wizytaZapisana: true` obok `nic`
  znaczy, że nowa wizyta już się zapisała, a wpis nie: okno z PR 5c ma wtedy napisać „Wpisu nie zapisano”;
- `vilda_otylosc_karta_ui.js`: `wolnoZdarzenie` (dostęp ze świeżego odczytu), `dostepZdarzen` (to samo dla przycisków) i `wpisZInnymPomiarem` (tekst
  i przycisk ostrzeżenia dotyczą tego samego wpisu).

**Wynik zapisu** pochodzi z ponownego odczytu: po błędzie z dziennika, a po zapisie wizyty z listy w najpóźniej zapisanej wizycie. Nie decyduje o nim
treść błędu ani wartość z `save`. Ponowienie idzie tym samym planem i tymi samymi numerami wpisów, więc niczego nie powtarza.

**Testy.** `otylosc-zdarzenia-dostep` i `otylosc-zdarzenia-plan`; zapis na prawdziwym sejfie sprawdza `otylosc-zdarzenia-okna` (e2e).

**Granice.** Sejf, manifest natywny, `vilda_home_encounter.js`, monitor DocPro, `vilda_auth_ui.js`, reguły cykli, wzory i progi bez zmian. Wersje ustawia
`npm run podbij-wersje`; po nim `node tools/build-visit-ui-precache.mjs --write` i, gdy zmienił się `vilda_auth_ui.js`,
`node tools/clinical-audit-auth-delta.mjs --write`.

### PR 5c: przyciski i okna Włączenia i Zakończenia (2026-12-30)

Każda zmiana widoku jest za przełącznikiem `ZDARZENIA_W_KARCIE`. Nie ma nowego pliku. Czytelne źródła:

- `vilda_cykle_leczenia.js`: `przyciskiZdarzen` (nagłówek; zmienia się w miejscu po zmianie wizyty i po pierwszym odczycie), `oknoZdarzenia` (trzy okna),
  `przebiegLeczenia`, `odmowaZdarzenia` (kod reguł i daty → zdanie z § 3 ustaleń; ta sama pomyłka w dacie daje kilka kodów, więc rozstrzyga porównanie
  dat), `dokonczZdarzenie` („Zapisywanie…”, zapis wizyty, wynik), `fokusNaKomunikat`, `poleWieku` (wspólne z „+ Kontynuacja”) oraz `wlaczenie` i `powodWlaczenia` dla pustej sekcji.
  Okno ma jeden region statusu (`czytane`, stale obecny, klasa `vdo-sr`); `przeczytaj` wpisuje do niego nowe pytania, ostrzeżenia i wynik zapisu.
  Znak wizyty przy zdarzeniu zależy od samego oznaczenia wpisu, także przy źródle „pacjent”;
- `vilda_otylosc_karta_ui.js`: `naCzasZdarzenia` i `trwaZdarzenie`. Zapis zdarzenia widać tylko w `trwajacyZapis()` („Wyloguj się”), nie w `zapisBezOkna()`: tamten
  zatrzymałby samo zdarzenie. `naOdczyt` i `poznajNajnowsza` mówią przyciskom, która wizyta jest zapisana najpóźniej. Po każdym zapisie wizyty
  `poznajPoZapisie` czyta to od nowa, także w pustej sekcji, a do końca odczytu stan jest nieznany (`nieswieze`). `wyborPomiaru` ma opcje
  `bezWyboru`, `bezWizyty` i `strzalki`, a `zapamietaj` — `trwa` i `zamiastLinii`;
- `vilda_patient_treatment_ui.js`: „+ Włączenie” w pustej sekcji (`slotEvents`, `slotHost`, `renderSlotEvent`); `vilda_home_patient_native.js`: fokus wraca też na ten przycisk;
- `vilda_otylosc_leki_dane.js`: treść bez zmian (zmienia się komentarz). Ładuje go teraz też siedem stron z Kartą, bezpośrednio przed `vilda_cykle_leczenia.js`. Plik był już w pakiecie
  wizyt, więc liczba żądań instalacji się nie zmienia. Leki, dawki, jednostki i wiek ze wskazania w oknach pochodzą tylko z niego;
- `vilda_auth_ui.css`: klasy na końcu pliku. Regułą `:has()` komunikat o niezapisanej wizycie zastępuje żółtą linię, dopóki go widać; w innym widoku karty linia wraca.

**`vilda_auth_ui.js`, dwie zmiany w miejscu** (każda kotwica występuje raz):

1. `Ko_kafel("Aktualna dawka",` → nazwa „Ostatnia dawka”, gdy `pods.zakonczone` i przełącznik jest włączony;
2. `VildaKartaOtylosci` ma nową metodę `pokazWpisy(patientId, gabinet)`: po Włączeniu z pustej sekcji nowa karta otwiera się na „Wpisach”, gdzie stoi komunikat o zapisie.

**Testy.** `tests/unit/otylosc-zdarzenia-okna.test.mjs` (prawdziwy sejf, wizyta, reguły i dane leków; pomocnik `tests/support/karta-zdarzen-otylosci.mjs`).

**Granice.** Sejf, manifest natywny, reguły cykli, wzory, progi, dawki, `vilda_home_encounter.js` i monitor DocPro bez zmian. Po `npm run podbij-wersje`:
`node tools/build-visit-ui-precache.mjs --write` i `node tools/clinical-audit-auth-delta.mjs --write`.

### PR 5d: okno „Zmień lek” i włączenie przełącznika (2026-12-31)

`ZDARZENIA_W_KARCIE` jest `true`. Wycofanie to powrót tej jednej linii do `false`; teksty zmienione w `vilda_auth_ui.js` trzeba wtedy cofnąć osobno. Niezależnie od przełącznika
`mozliwaPowtorka` w `vilda_cykle_leczenia.js` pomija od tego PR wpisy o różnych lekach (`innyLek`).
Okno „Zmień lek” jest w całości w `vilda_cykle_leczenia.js`. `oknoZdarzenia` ma czwartą czynność `zmien`; zapis idzie planem z PR 5a:

- `wpisy()` daje Zakończenie (lek i ostatnia dawka cyklu, bez komentarza) i Włączenie (nowy lek, komentarz), z tą samą datą, wiekiem i pomiarem. Lista
  leków pomija substancję dotychczasowego leku;
- stan `polowa` okna: jest Zakończenie, nie ma Włączenia. Pola są zablokowane, a przycisk „Zapisz …” ponawia tę samą akcję. Gdy ponowienie nic już nie
  da (kod spoza `DO_PONOWIENIA`, np. zmienił się dziennik albo pomiar), okno się zamyka. Każde zamknięcie po połowie zapisuje wizytę przez `dokonczZdarzenie`;
- `dokonczZdarzenie` nie każe dodawać nowego leku, gdy w dzienniku trwa już leczenie z drugiego okna (`trwaWDzienniku`). Gdy nie było wiadomo, czy
  Włączenie się zapisało, rozstrzyga odczyt dziennika w `zakoncz()`. Tak samo po zamknięciu każdego okna zdarzenia, gdy niepewny był pierwszy
  albo jedyny wpis: jest w dzienniku — zapisuje się wizyta i jest zdanie o wyniku, nie ma go — Karta tylko czyta dziennik od nowa;
- `zdarzenie` ma opcję `dotychczasowy` (lek i dawka z okna „Zmień lek” albo „Zakończ leczenie”). Gdy świeży odczyt daje inne, nic się nie zapisuje
  (`leczenie-zmienione`), a okno pokazuje nowe i prosi o ponowny zapis (`odswiezPrzebieg`);
- `kontynuacjaPozaWizyta` pomija dawne wpisy bez daty, gdy porównuje lek: okno podpowiada go z wpisu z datą.

**Teksty.** Dodawanie Włączenia, Zakończenia i zmiana leku prowadzą do Karty; poprawianie istniejących wpisów i porządkowanie — nadal do DocPro (etap 6):

- `vilda_cykle_leczenia.js`: „Zmiana leku: przycisk „Więcej”.” w „+ Kontynuacja” tylko wtedy, gdy przycisk działa (`gdzieZmianaLeku`), odmowy
  daty spoza cyklu i wpisu zmieniającego przebieg, „Jak działa dziennik leczenia”;
- `vilda_patient_treatment_ui.js`: podpis opcji „Otyłość”, gdy strona ma „+ Włączenie” w pustej sekcji; pod kartą „wg notatek” ostrzeżenie zamiast
  „+ Włączenie”, gdy wpisów nie da się odczytać albo Karta ich nie pokazuje. `sayLists` nie czyta żółtej linii zasłoniętej przez komunikat;
- `vilda_home_visit_history.js`: rada przed Koszem, gdy w wizycie jest Włączenie albo Zakończenie;
- `vilda_auth_ui.js`, tylko napisy i jedna mała funkcja `Ob_gdzieWlaczenie(c, docpro, karta)`: rada dla Karty, gdy cykl jest bieżący i trwa, inaczej
  dawna rada z DocPro. Zmienione miejsca: ostrzeżenie o braku Włączenia (`Ob_n`), dwa zdania „Jeden punkt terapii…”, pole oceny odpowiedzi, karta „wg notatek”,
  zdanie o porządkowaniu cyklu (`Ob_dzCykl`) i dwa zdania w regule list pacjentów.

**Testy.** `tests/unit/otylosc-zmiana-leku.test.mjs` i jeden test w `tests/e2e/otylosc-zdarzenia-okna.spec.mjs`. **Granice** jak w PR 5c.

## Unieważnienie, wspólny zapis zmian i zdanie przed Koszem (P-OTYLOSC-DO-KARTY, etap 6, PR 6a, 2026-12-31)

Zakres i teksty: `docs/OTYLOSC_ETAP6_USTALENIA.md`; działanie i przypadki: `docs/clinical/ALGORITHMS.md`, „Unieważnienie i zmiana zapisanych wpisów”.
Zmiana wprost w czytelnych źródłach; sejf, `vilda_auth_ui.js` i monitor DocPro bez zmian.

- `vilda_cykle_leczenia.js`, przełącznik: `UNIEWAZNIANIE_W_KARCIE` (jedna linia, `false` do PR 6d). Wyłącza tylko zapis z Karty: `zdarzenie` zwraca
  `uniewaznianie-wylaczone`, zanim cokolwiek przeczyta. Odczyt unieważnienia działa zawsze. Testy włączają go przez `dziennikZUniewaznianiem`
  (`tests/support/przelacznik-listy-otylosci.mjs`), jak przełącznik listy;
- `vilda_cykle_leczenia.js`, dziennik: pole `przyczyna` (`przyczynaZapisu`, `opisPrzyczyny`, `PRZYCZYNY`), `wpis.uniewaznienie`, `planUniewaznienia`, blokady w
  `planPoprawki` i `planPrzywrocenia`. Kroki zmiany: `planZmian`, `sprawdzZmiany`, `skutekZmian`, `wplywNaPrzebieg`, `widzianeWersje`, `zmianaLeku`,
  `zmianyNaLiscie`, `maWersje`, `wpisPunktu`; `czynnosciWizyty` i `poprawkaObowiazuje` dla Kosza. `planZdarzenia` i `sprawdzZdarzenie` z etapu 5 wołają je i zwracają to samo co dotąd;
- `vilda_cykle_leczenia.js`, Karta: `zdarzenie(ctx, { kroki, pokazany, … })`; zapisane kroki rozpoznaje po numerze wersji, nie wpisu. „Usunięte wpisy”,
  „Cofnij” i „Wybierz wersję” znają unieważnienie. „Zamknij” zamiast „Anuluj” także po niepewnym zapisie, a gdy zapisu nie było, „Zmiany nie zapisano.”;
- `vilda_home_visit_history.js`: `wpisyDoKosza` zwraca `[{ entryId, typ, dateISO, zmiana }]` (dotąd gotowe opisy), a `confirmRemoval` składa z tego zdanie;
- `vilda_home_gabinet.css`: żółte tło tego zdania; `vilda_patient_treatment_ui.js`: `sayListsAfterClick`.

**Starsza wersja aplikacji** (wzorzec `tests/fixtures/otylosc-dziennik-przed-wizyta.js.txt`) czyta unieważniony wpis jako usunięty.

## „Popraw”, „Usuń”, „Cofnij” i „Przywróć” zdarzeń w Karcie (P-OTYLOSC-DO-KARTY, etap 6, PR 6b, 2026-12-31)

Zakres i teksty: `docs/OTYLOSC_ETAP6_USTALENIA.md`; działanie i przypadki: `docs/clinical/ALGORITHMS.md`, „Poprawianie i usuwanie zdarzeń w Karcie”.
Zmiana wprost w czytelnych źródłach; sejf, reguły cykli i monitor DocPro bez zmian.

- `vilda_cykle_leczenia.js`, funkcje czyste: `pytaniaPoprawki` i `pytanieOPowtorke` (pytania z § 3), `odmowaPoprawki` (odmowy przy polu), `skutekUsuniecia` (zdania, powód
  i odwracalność), `wierszeUsunietych` (zmiana leku jako jeden wiersz, z dziennika), `dostepWpisu`, `dostepWiersza` i `dostepPrzywrocenia` (§ 7);
- okna: `oknoZdarzenia(ctx, 'popraw', wpis)` zastępuje tryb poprawki w `formularz` (zostaje w nim „+ Kontynuacja”); `oknoUsun` zastępuje `window.confirm`. Drogę zapisu wybiera
  `wplywNaPrzebieg`: zmiana przebiegu idzie przez `zdarzenie` z PR 6a, zwykła Kontynuacja przez `zwyklaZmiana` → `zapiszWpis`. Obie prowadzi `prowadzZapis`;
- `zdarzenie` sprawdza powtórkę także przy poprawce dwóch wpisów naraz (dotąd pomijało ją przy każdej parze; dla zmiany leku z etapu 5 nadal pomija);
- „usunięto DD.MM.RRRR” na liście „Usunięte wpisy” bierze dzień zapisu wycofania;
- `vilda_otylosc_karta_ui.js`: `zdaniePoprawki` z nową nazwą przycisku; `notka` tylko dla nowego wpisu; `otwartaWizyta` dostępna dla sekcji;
- `vilda_auth_ui.css`: przyciski wiersza, pasek „Cofnij”, małe okno (tokeny).

**`vilda_auth_ui.js`, zmiana w miejscu.** Jedno zdanie: „(przycisk „Edytuj w DocPro →”)” → „(przycisk „Popraw”)”. Warstwę odtwarza
`node tools/clinical-audit-auth-delta.mjs --write`, także po `npm run podbij-wersje`.

## Pasek porządkowania, „Unieważnij” i dwie wersje w monitorze (P-OTYLOSC-DO-KARTY, etap 6, PR 6c, 2026-12-31)

Zakres i teksty: `docs/OTYLOSC_ETAP6_USTALENIA.md`, § 4 i § 12; działanie i przypadki: `docs/clinical/ALGORITHMS.md`, „Porządkowanie zapisu w Karcie”.
Zmiana wprost w źródłach; sejf, reguły cykli i zapis dziennika bez zmian.

- `vilda_cykle_leczenia.js`, funkcje czyste: `problemyZapisu` (problemy z krokami naprawy), `porzadekZapisu` (pierwszy problem i jego naprawa przyjęta przez `sprawdzZmiany`),
  `zapisUporzadkowany`; `skutekUsuniecia` także dla unieważnienia;
- widok: `pasekPorzadku`, `oknoZmienRodzaj`, `oknoDopiszZakonczenie`, `oknoZapiszZmiane`, `oknoUniewaznij`; `oknoZdarzenia` przyjmuje czwarty argument z wartościami naprawy.
  `maleOkno` wydzielono z `oknoUsun`; korzystają z niego trzy małe okna;
- nagłówek cyklu i `lekKarty`: ostatni znany lek; `dopisekPowtorka` bez „w DocPro”;
- `obesity_therapy_monitor.js`: `Dzdwie` (M13) w ✕, ✎, zapisie edycji i zmianie rodzaju wpisu;
- `vilda_patient_treatment_ui.js`: przy różnych lekach w leczeniu sam lek, bez dat;
- `vilda_auth_ui.css`: `.vdo-porzadek`, `.vdo-stale`, `.vdo-przyczyny` (tokeny).

**`vilda_auth_ui.js`, zmiany w miejscu.** `Ob_lk` (lek cyklu), `Ob_bn`, `Ob_dzCykl`, `Ob_b`, `Cl` i teksty Analizy o poprawianiu; usunięte `Ob_bp` — od paska werdykt nie wylicza niezgodności.
Warstwę odtwarza `node tools/clinical-audit-auth-delta.mjs --write`, także po `npm run podbij-wersje`.

## Widok „Wpisy” leczenia otyłości (P-OTYLOSC-WPISY-WIDOK, etap 7, część pierwsza, 2026-12-29)

Liczby i przypadki: `docs/clinical/ALGORITHMS.md`, P-OTYLOSC-WPISY-WIDOK; ustalenia: `docs/OTYLOSC_DO_KARTY_PLAN.md`, „Etap 7”. Czytelne źródła:

- `vilda_cykle_leczenia.js` — `tabelaWpisow` (lista w blokach cykli, skrót, jeden otwarty wiersz), `trescWiersza`, `zmianaKg`, `poprzedniaMasa`,
  `klasySporne`, `dopisekOdniesienia`, `zapamietanyWpis`, `przerysujZFokusem`; zastępują dawną listę `ul`/`li`;
- `vilda_otylosc_wpisy.js` — zmienia się tylko komentarz nagłówkowy. Ładuje go osiem stron zaraz po `vilda_cykle_leczenia.js`;
  w service workerze ma wpis precache i jedzie w paczce wizyt, bo jako osobne żądanie przekroczyłby budżet instalacji (601 z 600);
- `vilda_otylosc_karta_ui.js` — zdanie ostrzeżenia o innym pomiarze wizyty;
- `vilda_patient_treatment_ui.js` — nagłówek sekcji bez liczby wpisów; fokus po odświeżeniu rozróżnia przyciski po `aria-label`;
- `vilda_auth_ui.css` — style tabeli na końcu pliku; progi zależą od szerokości listy (`@container`), nie okna.

**`vilda_auth_ui.js`, zmiany w miejscu.** `Ob_dz` przekazuje sekcji `plec` i `siatka`; `Ko_karta` ukrywa pasek „Poprzednie cykle” w widoku „Wpisy”.

**Granice.** Sejf, manifest natywny, eksport, import, monitor DocPro i dziennik (zapis, synchronizacja) bez zmian. Wersje ustawia
`npm run podbij-wersje`; po nim `node tools/build-visit-ui-precache.mjs --write` i `node tools/clinical-audit-auth-delta.mjs --write`.

## Łatka P-OTYLOSC-SDS-POPULACJA — BMI-SDS sekcji otyłości z populacji pacjenta Karty (`vilda_auth_ui.js`, `vilda_cykle_leczenia.js`, `vilda_ds_source.js`, 2026-12-30)

Reguły i przypadki: `docs/clinical/ALGORITHMS.md`, wpis P-OTYLOSC-SDS-POPULACJA. Zmiana wprost w publikowanych plikach, bez ponownej minifikacji.

- `vilda_ds_source.js`: nowa funkcja `populacjaKarty(rekordSejfu, wizyta)` i wydzielone z `wczytaj()` `daneKartoteki(rekord)`; odczyt pacjenta strony się nie zmienia.
- Nowe czytelne funkcje przed `Ob_dz`: `Ob_populacja(rekord, kartoteka)` → `'DS'`, `'OGOLNA'` albo null (od P-KARTA-POPULACJA woła ją raz `showPatientCard`, a sekcja dostaje gotową opcję `populacja`) i `Ob_notaDs(…)` — nazwa siatki DS (`VildaBmi.NOTA_DS`), którą
  `Ko_karta` wstawia pod przełącznikiem.
- Populacja idzie ostatnim argumentem: `Ob_dz` → `Ml` → `Ob_pkt`, `Ob_odDawki` → `Ob_pelnyOkres`, `Al` → `Mn`; w części zminifikowanej nazywa się `Ob_pop`.
  `Mn` bez `'DS'` albo `'OGOLNA'` zwraca null, a silnik zawsze dostaje populację jawnie.
- `Kl_daneOb(wy, populacja)` dopisuje „(Zemel)” do ΔbmiSDS na pasku nad zakładkami, a `Kl_pasek` daje pełną nazwę w dymku (`title`).
- `VildaDziennikOtylosciUI.sekcja` ma nową opcję `populacja`; `tabelaWpisow` podaje ją do `VildaOtyloscWpisy.tabela`, a bez niej nie pokazuje BMI-SDS.

**Granice.** `vilda_otylosc_wpisy.js`, `vilda_bmi.js`, monitor DocPro, sejf i zapis bez zmian. Wersje ustawia `npm run podbij-wersje`; po nim
`node tools/build-visit-ui-precache.mjs --write` i `node tools/clinical-audit-auth-delta.mjs --write`.

## Łatka P-KARTA-POPULACJA — cała Karta na siatce swojego pacjenta (`vilda_auth_ui.js`, `vilda_ds_source.js`, `app.js`, `bp_module.js`, `vilda_patient_summary_copy.js`, `vilda_growth_prediction_validation.js`, `vilda_growth_prediction_validation_model.js`, `advanced_growth_kowd.js`, `vilda_patients_list.js`, `vilda_home_patient_native.js`, 2026-12-30)

Reguły i przypadki: `docs/clinical/ALGORITHMS.md`, wpis P-KARTA-POPULACJA. Zmiana wprost w publikowanych plikach, bez ponownej minifikacji.

- `showPatientCard`: jedno `KartaPopulacja=Ob_populacja(s,l)` dla całej Karty. W częściach zminifikowanych parametr nazywa się `Kp` (`yn`, `En`, `ci`, `kl`), w
  czytelnych `populacja` (`Kw_policz`, `Sp_kafelki`, `Kg_zapiszKontekst`); siatka niesie ją w `_vildaScale.populacja`, z której czytają dymek i panel porównania.
  Funkcja bez `'DS'` albo `'OGOLNA'` nie zwraca wyniku. Nowe wywołanie silnika w Karcie musi podać tę wartość.
- `app.js`: ostatni, nieobowiązkowy argument `population` w `getChildLMS`, `calcPercentileStats`, `getLMS` i `vildaWiekPomiaruMies` (dokładny wiek przycinają
  granice siatek tej populacji); `bp_module.js`: pole `populacja` w `computePediatricBp`
  (usunięte w P-RR-CDC: normy ciśnienia nie zależą już od populacji);
  `advanced_growth_kowd.js`: pole `populacja` w profilu KOWD.
  Bez niego funkcje pytają pacjenta strony, jak dotąd.
- `vilda_patient_summary_copy.js`, `vilda_growth_prediction_validation_model.js` i adapter walidacji: opcja `populacja`; podana jako null oznacza „nieznana”, czyli bez wyniku.
- `vilda_ds_source.js`: `populacjaZSejfu(vault, patientId, wizyta)` dla list pacjentów i `zrodloZaznaczenia()` (`'wizyta'` albo `'kartoteka'`), które wchodzi do klucza
  pamięci statystyk w `vilda_patients_list.js`. `obesityCohort` podaje w `ageUnknown` leczonych bez ustalonego podziału na dzieci i dorosłych.
- `Sp_bezBmi(populacja, wiekMies)`: podpis kafelka BMI przed początkiem siatki DS (granica `VildaBmi.G.DS_MIN_M`), dla obu dróg „Statusu”.
- `vilda_home_patient_native.js`, `refreshTitles`: nagłówek „Siatki …” pomija słowo „siatka” z nazwy siatki DS.

**Granice.** Silniki `vilda_bmi.js`, `vilda_sds_wzrostu.js`, trajektoria, sejf i zapis bez zmian. Wersje ustawia `npm run podbij-wersje`; po nim
`node tools/build-visit-ui-precache.mjs --write` i `node tools/clinical-audit-auth-delta.mjs --write`.

## Opisy klucza odzyskiwania i informacja o kopii konta (P-KLUCZ-OPISY, 2026-12-28)

**Po co.** Teksty o kluczu odzyskiwania nie mówiły, że sam klucz nie zawiera danych i że wcześniejszy plik kopii otwiera klucz z dnia jego
utworzenia. Opis „Wyloguj wszystkie urządzenia” zapowiadał nowy klucz odzyskiwania, a operacja daje kod odzyskiwania synchronizacji.

**Reguła.** Kreator, pobierana kartka, ekrany odzyskiwania i Ustawienia mówią, co klucz otwiera, a czego nie.

- **Sprawdź zapisany klucz.** Ustawienia porównują wpisany klucz z kontem na tym urządzeniu (`confirmCredentialOperation`). Niczego nie
  zmieniają, nie zachowują wyniku potwierdzenia i czyszczą pole po użyciu oraz po zablokowaniu konta.
- **Informacja o pliku.** Po udanym eksporcie konta `vilda_file_export.js` zapisuje w ustawieniach kopii datę i nazwę pliku
  (`accountFileAtISO`, `accountFileName`). Eksport pacjenta i przerwany eksport niczego nie zapisują. Nieudany
  zapis tej informacji nie psuje gotowego pliku. Kopia ręczna nie odsuwa kopii automatycznej.
- **Zmiana klucza.** `changeRecoveryKey()` wykonuje zmianę w kolejce eksportów, więc nie nakłada się na zapis kopii. Datę
  (`recoveryKeyChangedAtISO`) zapisuje przed zmianą, żeby blokada konta jej nie zgubiła, a po nieudanej zmianie cofa. Każdy następny
  eksport konta ją czyści. Awaria tego zapisu nie zatrzymuje zmiany klucza. Blokada konta w trakcie zmiany zachowuje błąd
  „klucz mógł zostać zmieniony”. Bez znanego pliku kopii nie ma ostrzeżenia o kluczu,
  tylko o braku kopii.
- **Brak świeżej kopii.** `getAccountFileAdvice()` ostrzega, gdy są pacjenci lub osoby spoza bazy, a chmura jest wyłączona lub bez potwierdzenia i nie ma
  informacji o pliku albo plik ma ponad 7 dni i jest starszy niż ostatni zapis pacjenta. Ustawienia sprawdzają to
  ponownie po powrocie do karty lub panelu powłoki.

**Granice.** Informacja dotyczy jednego konta w jednej przeglądarce. Aplikacja nie wie, czy plik nadal istnieje ani czy pobieranie
anulowano w przeglądarce. Przeglądarka bez Web Locks nie wyklucza zmiany klucza i eksportu w dwóch kartach naraz. Ostrzeżenia są tylko
w Ustawieniach; nie ma ich w sesji jednorazowej, na koncie tylko w chmurze ani w kartotece chronionej. Format pliku, `vilda_vault.js`
i synchronizacja pozostają bez zmian.

**Odtworzenie.** Warstwa `tests/fixtures/recovery-key-source-delta.json` odtwarza poprzednie `vilda_file_export.js`
i `inline_ustawienia_04.js`.

**Testy.** `tests/unit/klucz-opisy-kopia.test.mjs`, `tests/e2e/klucz-opisy.spec.mjs`.

## Czytelniejsze logowanie kodem QR (P-QR-NUMER, 2026-12-29)

**Po co.** Oba urządzenia mają mówić to samo o tym, co lekarz zatwierdza, a ekrany nie mogą obiecywać, że nic nie zostanie na komputerze.

- **Numer do porównania.** `showQrNumber` w `vilda_auth_ui.js` pokazuje sześć cyfr ze skrótu treści kodu QR na ekranie z kodem i w
  Ustawieniach. Treść kodu, szyfrowanie i usługa bez zmian. Numer pomaga zauważyć zeskanowanie niewłaściwego ekranu. Nie chroni przed
  fałszywą stroną, która pokaże własny kod i własny numer.
- **Nazwa wyboru.** „Zapamiętaj mój profil” albo „Zaloguj jednorazowo” na obu urządzeniach.
- **Osobna zgoda.** Zatwierdzenie sesji jednorazowej na koncie bez synchronizacji v4 wymaga zaznaczenia zgody pod ostrzeżeniem. Nieudany
  odczyt stanu synchronizacji działa jak brak v4. Każdy nowy kod cofa zgodę.
- **Klucz na telefonie.** Cudzy komputer nie zna rodzaju synchronizacji przed potwierdzeniem na telefonie, a po nim ma już dane
  logowania. Ostrzeżenie jest więc warunkowe („Jeśli konto ma starszy rodzaj synchronizacji…”), a zgoda wymagana zawsze przed startem.
- **Dziennik dostępu.** Sesja jednorazowa nie tworzy bazy `vilda_audit_v1_*`. Przy starcie modułu usuwane są tylko bazy z pełnym
  przedrostkiem `eph:` albo `eph-qr:`. Bez `indexedDB.databases()` stare bazy zostają.

**Odtworzenie.** Warstwa `tests/fixtures/qr-login-source-delta.json` odtwarza poprzednie `inline_ustawienia_04.js`.

**Testy.** `tests/e2e/logowanie-qr-numer.spec.mjs`, `tests/e2e/jednorazowe-bez-dziennika.spec.mjs`.

## Łatka P-PIERWSZY-WPIS — wpis w pauzie autozapisu (`vilda_persist_runtime.js`, 2026-12-30)

Przyczyna, reguła, przypadki i granice: `docs/clinical/ALGORITHMS.md`, P-PIERWSZY-WPIS.

| Kotwica | Co wstawiono |
|---|---|
| przed `Pp_przyjmij` | `Pp_wpis` i `Pp_zWpisu`: zdarzenie z kodu wysłane w trakcie prawdziwego `input`, `change` albo `click` (`eventPhase` > 0) |
| przed `Pp_przyjmij` | `Pp_wpisPoWyczyszczeniu`: koniec `__vildaPersistClearUntil` po wpisie w pole z `Pp_POLA`; `__vildaPersistPauseUntil` zostaje |
| nasłuch `input` i `change` dokumentu | `ce(t,e.isTrusted)` → `ce(t,Pp_zWpisu(e))` |

`userData.js` bez zmian: w pauzie nadal nie zapisuje, a wspólne pola uzupełnia zapis kolejki.
Testy: `tests/unit/pierwszy-wpis-w-pauzie.test.mjs`, `tests/e2e/pierwszy-wpis-na-starcie.spec.mjs`.

## Fakty techniczne w regulaminie i polityce prywatności (P-DOKUMENTY-FAKTY, 2026-12-28)

**Po co.** Część zdań o działaniu aplikacji nie zgadzała się z kodem albo z innym miejscem tego samego dokumentu.

**Reguła.** `regulamin.html` i `polityka-prywatnosci.html` opisują stan faktyczny:

- dane konta szyfruje losowy klucz, a hasło, klucz odzyskiwania i klucz dostępu urządzenia tylko go zabezpieczają;
- bez konta dane kalkulatorów nie są wysyłane, a synchronizacja i tryb chmurowy wysyłają zaszyfrowaną treść oraz jawne dane techniczne;
- polityka wymienia zapisy niezaszyfrowane, bazy pomocnicze konta i pliki tworzone przez użytkownika;
- klucz odzyskiwania nie zawiera danych i nie otwiera danych na serwerze.

**Telefon.** Na wąskim ekranie komórki tabel polityki układają się jedna pod drugą. Wcześniej prawa część tabeli była ucięta.

**Granice.** Podstawy prawne, okresy przechowywania, odpowiedzialność, ceny, żółte miejsca do uzupełnienia i ostrzeżenie o wersji roboczej
pozostają bez zmian. Wersja akceptacji regulaminu w `vilda_terms_gate.js` też się nie zmienia. Zmiana magazynu danych lub sposobu
szyfrowania wymaga sprawdzenia obu dokumentów.

**Testy.** `tests/unit/dokumenty-fakty.test.mjs`.

## Poprawka po #1420 — wiek kostny na siatce tylko z migawki (`vilda_centile_live_data.js`, `vilda_centile_live_render.js`)

Od #1420 `boneAgeItems` w `vilda_centile_live_render.js` czytało żywe `advancedGrowthData`, choć rysowanie ma korzystać
wyłącznie z migawki. Wiek kostny tej wizyty liczy teraz `boneAgeForChart` w `vilda_centile_live_data.js` w chwili budowy
migawki (pole `boneAgeMonths`), z tej samej reguły P-WIEK-KOSTNY-ODCZYT. Reguła, wartości i zapis bez zmian.
Test granicy: `centile-live-render-adapter.spec.mjs`; pole migawki: `centile-live-data.test.mjs`.
`header-patient-status-offline.spec.mjs` porównuje sesję ze starszym wydaniem i zna teraz końcówkę klucza obliczeń z #1420.

## Porządkowanie przekazywania pól między kartami (P-KARTY-PRZEKAZYWANIE, `custom-fixes.js`, `vilda_persistence_adapter.js`, 2026-12-30)

Lustro pól formularza wysyłało tę samą wiadomość dwiema drogami. Teraz używa jednej: kanału `BroadcastChannel`.
Mają go wszystkie przeglądarki, w których działa kartoteka (`Object.hasOwn`, Safari od 15.4). Treść wiadomości, chwile wysyłki, sprawdzanie osoby i uprawnień oraz odbiór bez zmian.
Klucze przekazywania nie są stanem aplikacji, więc każda strona zaczyna bez nich, a `VildaPersistence.clearUserState` obejmuje także je.

```js
// custom-fixes.js, l(wiadomość): try{i&&i.postMessage(wiadomość)}catch{}
//    (i — kanał "vilda-form-mirror"); oba wywołania l() nie wołają już osobno postMessage.
// vilda_persistence_adapter.js: nowa funkcja clearFieldRelay() — wywołanie przy starcie adaptera i na początku Xe (clearUserState).
```

**Zmiana kliniczna: NIE.** Testy: `tests/unit/karty-przekazywanie-pol.test.mjs`, `tests/unit/form-mirror-writer-authority.test.mjs`
(blok P-KARTY-PRZEKAZYWANIE), `tests/e2e/karty-przekazywanie-pol.spec.mjs`.

## Łatka P-DOCPRO-COFNIETY-WPIS — wpis cofnięty w DocPro (`vilda_data_import_export.js`, 2026-12-29)

Decyzja właściciela z 2026-12-29: zapisujemy tylko ostateczną wartość. Przyczyna, reguła, przypadki i granice:
`docs/clinical/ALGORITHMS.md`, P-DOCPRO-COFNIETY-WPIS. Zmiana jest w czytelnym obszarze zapisu wizyty z DocPro.

| Kotwica | Co wstawiono |
|---|---|
| `let anonymousClcrRestore=null,correctedHistory=null` i `invalidateSaveScope` | Zmienna `borrowedIntakeVisit` i jej zerowanie |
| `docProIntakeForVisit`, warunek „pomiar bez zmian” | Dodatkowe `!borrowed`; przed zwróceniem wyniku kalkulatora zapamiętanie osoby i wizyty |
| przed `growthPairProblem` | Nowa funkcja `carryUndoneDocProIntake` |
| `mergeMainSessionOwnedFields`, wywołanie `applyDocProVisitIntake` | Gdy Start nie ma jeszcze cofniętego wpisu, szkic dostaje spożycie, z którym DocPro otworzył wizytę |

P-DOCPRO-SZYBKI-POWROT (2026-12-31) dodaje przed `growthPairProblem` funkcję `moveCurrentIntakeRow`, wołaną w tym samym miejscu
`mergeMainSessionOwnedFields` przed `applyDocProVisitIntake`. Lokalne `plain` z `retainIntakeObservations` jest teraz funkcją `plainIntakeRow`.
Gdy w poprzednim szkicu nie było dzisiejszego wiersza, a wpis jest równy zwykłemu wierszowi wcześniejszej wizyty, funkcja dopisuje
dzisiejszy obok niego.

Testy: `tests/unit/docpro-cofniety-wpis.test.mjs`, `tests/e2e/docpro-cofniety-wpis.spec.mjs`
(pomocnik `tests/support/docpro-cofniety-wpis.mjs`). Wersje ustawia `npm run podbij-wersje`.

## Pasek o odmowie chmury w nagłówku (P-PASEK-ODMOWY-CHMURY, 2026-12-29)

Pasek „Chmura nie przyjęła zmian po wygaśnięciu PRO…” (`warnCloudPublicationRefused`, `vilda_sync_integration.js`) był przypięty do
dołu okna i zasłaniał „Wyloguj się”, stopkę oraz dolne menu. Teraz jest ostatnim wierszem nagłówka (`body > header`). Wysokość
nagłówka mierzą `Cm_sidebarPosition` i `--chrome-layout-header-height`, więc menu, panele i baza pacjentów zaczynają się pod paskiem.
Powłoka przelicza wysokość paneli po zmianie wysokości nagłówka także na komputerze (`Sl_watchGeometry`, `vilda_shell.js`). Strona bez
widocznego nagłówka zachowuje pasek na dole. Treść paska, plik kopii, wysyłka i zasady PRO/Free bez zmian.

**Odtworzenie.** Warstwa `tests/fixtures/cloud-warning-header-source-delta.json` (`transformSource` z `tools/source-byte-delta.mjs`)
odtwarza `vilda_sync_integration.js` w obu kierunkach; sprawdza to `npm run test:repo`. Układ: `tests/e2e/pasek-odmowa-chmury.spec.mjs`.

## Zapis czeka na potwierdzenie serwera (P-WYSLANIE-POTWIERDZONE, 2026-12-28)

`vilda_session_bridge.js`, `vilda_unsaved_guard.js`, `vilda_chrome.js` i `vilda_shell.js` zmieniono wprost w czytelnym źródle. Zasady i granice:
`docs/clinical/ALGORITHMS.md`. `vilda_sync.js`, `vilda_epoch_sync.js` i `vilda_vault.js` bez zmian: potwierdzenie zgłasza istniejące
wywołanie `beginCloudPublication()`.

**Odtworzenie.** Warstwa `tests/fixtures/session-publication-source-delta.json` (`transformSource` z `tools/source-byte-delta.mjs`)
odtwarza `vilda_sync_integration.js` w obu kierunkach. Sprawdza to `tests/unit/wyslanie-potwierdzone.test.mjs`.
