import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PLIKI as PLIKI_KALKULATORA_GH } from './gh-kalkulator-siatka.mjs';
import { PLIKI as PLIKI_MONITORA_OTYLOSCI } from './otylosc-monitor-siatka.mjs';
import { PLIKI as PLIKI_ZALECEN_OTYLOSCI } from './otylosc-zalecenia-siatka.mjs';

// E2E-ODŁAMKI (zlecenie właściciela 2026-10-08: „lepszy podział testów między odłamki”).
//
// `--shard=k/3` Playwrighta dzieli zestaw po LICZBIE testów, w kolejności plików: odłamek 3/3
// dostawał koniec alfabetu i cały projekt mobilny, i w każdym z pięciu ostatnich przebiegów CI
// był najwolniejszy (817–1016 s samych testów wobec 524–868 s w dwóch pozostałych), blisko
// 20-minutowego limitu joba. Ten moduł dzieli pliki po zmierzonym CZASIE.
//
// Model: w odłamku Playwright trzyma kolejkę plików (projekt po projekcie, pliki alfabetycznie),
// a każdy wolny worker bierze następny plik (Dispatcher, fullyParallel: false). Czas odłamka to
// więc nie suma / 4, tylko wynik tej kolejki — długi plik na końcu kolejki wydłuża ogon.
// podziel() zaczyna od LPT po sumach i poprawia przydział, dopóki maleje najdłuższy
// ZASYMULOWANY czas odłamka. Siatki (PLIKI_CIEZKIE) obciążają do 4 rdzeni runnera, więc planer
// zachowawczo liczy je tak, jakby zajmowały wszystkie workery: w modelu czekają na wszystkie
// workery i zajmują je wszystkie, a podziel() rozkłada je równo po odłamkach i ich nie przenosi
// (opis przy PLIKI_CIEZKIE).
//
// Czasy plików: tests/fixtures/czasy-e2e.json (sekundy na plik, wszystkie projekty razem).
// Plik bez pomiaru (nowy) dostaje szacunek: liczba testów × mediana sekund na test.
// Odświeżenie: node tests/scripts/odlamki-e2e.mjs --czasy-z=<raport.json> (opis w skrypcie).

export const korzen = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const WZGLEDNY_PLIK_CZASOW = 'tests/fixtures/czasy-e2e.json';
export const PLIK_CZASOW = path.join(korzen, WZGLEDNY_PLIK_CZASOW);
// Tyle workerów ma odłamek na CI — liczbaWorkerow() w playwright.config.mjs.
export const WORKERY_NA_ODLAMEK = 4;
// Szacunek dla pliku bez pomiaru, gdy w tabeli nie ma żadnego pomiaru (pusta tabela).
const SEKUNDY_NA_TEST_BEZ_POMIAROW = 5;

const PODSTAWOWE_E2E = [
  // Uruchomienie aplikacji i nawigacja na komputerze i telefonie.
  'application.spec.mjs',
  'mobile.spec.mjs',
  // Szybka ścieżka i bezpieczna obsługa zapisanych wizyt w nowym Gabinecie.
  'home-gabinet-rapid.spec.mjs',
  'home-gabinet-overview.spec.mjs',
  'home-gabinet-visit-trash.spec.mjs',
  // Obliczenia i interpretacja kliniczna w rzeczywistym interfejsie.
  'klirens-stage1-egfr.spec.mjs',
  'lab-puberty-clinical-context.spec.mjs',
  'sds-wzrostu-rdzen.spec.mjs',
  // Zapis, izolacja kont, kopia i synchronizacja danych pacjenta.
  'care-plans-sync.spec.mjs',
  'care-templates-vault-indexeddb.spec.mjs',
  'karta-pacjenta-zapis.spec.mjs',
  'kopia-konta-dane-konta.spec.mjs',
  'patient-clinical-checkpoint-store.spec.mjs',
  'save-commit-reference.spec.mjs',
  'synchronizacja-straznik.spec.mjs',
  // Instalacja, aktualizacja i ponowne uruchomienie offline.
  'pwa.spec.mjs',
  'pwa-pierwsza-wizyta.spec.mjs',
  'pwa-precache-migracja.spec.mjs',
  'pwa-strony-offline.spec.mjs'
];

/** Pliki spec dodane lub zmienione względem dokładnej bazy uruchomienia. */
export function zmienionePlikiE2E(baza, katalogRepozytorium = korzen) {
  const git = (args) => execFileSync('git', args, {
    cwd: katalogRepozytorium, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']
  });
  const commit = git(['rev-parse', '--verify', '--end-of-options', `${baza}^{commit}`]).trim();
  const katalog = 'tests/e2e/';
  return git(['diff', '--name-only', '--no-renames', '--diff-filter=ACMRT', '-z', commit, 'HEAD', '--', katalog])
    .split('\0')
    .filter((plik) => plik.endsWith('.spec.mjs'))
    .map((plik) => plik.slice(katalog.length));
}

// P-GH-DO-KARTY, etap 2 (decyzja właściciela 2026-12-01): siatka kalkulatora GH idzie w PR-ze, który zmienia kalkulator
// albo jego otoczenie — pliki ładowane przez stronę testową siatki (lista z tests/support/gh-kalkulator-siatka.mjs),
// docpro.html (skąd biorą się znaczniki <script>), wzorzec i pomocnik siatki. Inne PR-y jej nie uruchamiają.
export const SIATKA_KALKULATORA_GH = Object.freeze({
  plik: 'gh-kalkulator-siatka.spec.mjs',
  zrodla: Object.freeze([...PLIKI_KALKULATORA_GH, 'docpro.html', 'tests/support/gh-kalkulator-siatka.mjs',
    'tests/fixtures/gh-kalkulator-wzorzec.json']),
});

// P-OTYLOSC-DO-KARTY, etap 0 (docs/OTYLOSC_DO_KARTY_PLAN.md — plan w szkicu PR #1288): PR, który zmienia kod leczenia
// otyłości albo jego otoczenie, uruchamia scenariusze otyłości. Żaden plik PODSTAWOWE_E2E otyłości nie dotyczy.
// Trzy reguły:
// - SIATKA_ZALECEN_OTYLOSCI (siatka „Zaleceń”) i SIATKI_MONITORA_OTYLOSCI (siatki monitora w formularzu i w dzienniku
//   leczenia) idą, jak siatka GH, gdy PR zmienia plik z listy PLIKI pomocnika siatki (pliki, które liczą albo
//   rozstrzygają jej wynik), docpro.html, pomocnik albo wzorzec. Siatka „Zaleceń” liczy na stronie minimalnej złożonej
//   z plików PLIKI (skrypty i wycinek docpro.html); od innych skryptów strony zależy tylko jej test porównania z pełnym
//   docpro.html. Siatki monitora działają na pełnym docpro.html (ok. 220 skryptów), a PLIKI to wybrane z nich: monitor
//   i moduły, z których korzysta, formularz (app.js), sejf (vilda_vault.js) i odtworzenie zapisu
//   (vilda_data_import_export.js, custom-fixes.js). Błąd strony z innego skryptu docpro.html też czerwieni siatki
//   monitora, ale takiego PR-a reguła nie wybiera — wykrywa go nocna regresja albo pelny_e2e. Właściciel przyjął to
//   2026-12-16, z naprawą nocnej regresji jako pilnym zadaniem (jak pominięcie vilda_auth_ui.js niżej).
// - SCENARIUSZE_OTYLOSCI (trzy siatki i wybrane scenariusze monitora DocPro, „Zaleceń”, Karty otyłości z dziennikiem
//   i skoku Karta → monitor) idą, gdy PR zmienia kod otyłości (obesity_therapy_monitor.js, obesity_therapy.js,
//   obesity_response_criteria.js, vilda_cykle_leczenia.js, od 2026-12-22 także odbiornik skoku vilda_skok_docpro.js,
//   a od kroku 2b etapu 3 tabela leków vilda_otylosc_leki_dane.js, od etapu 4 żółta linia vilda_otylosc_karta_ui.js,
//   od etapu 7 tabela wpisów vilda_otylosc_wpisy.js)
//   albo docpro.html. Wspólne pliki aplikacji z PLIKI
//   siatek tej grupy nie uruchamiają: sam sejf zmienia się w 14,2% i 20,8% commitów audyt (od 2026-12-01 i od
//   2026-11-01), a wspólne pliki sprawdza lista podstawowa i nocna regresja.
// Częstość na commitach audyt (pierwszy rodzic, do 404d8c1d; od 2026-12-01: 155 commitów, od 2026-11-01: 371): siatki
// monitora idą w 30,3% i 39,6% commitów (bez vilda_data_import_export.js i custom-fixes.js byłoby 23,2% i 33,2%), cała
// grupa w 9,7% i 12,4%, siatka „Zaleceń” w 9,7% i 10,0%.
// docpro.html liczy się w regułach otyłości tylko przy zmianie poza numerami ?v= (dokumentyBezWersji). Plik dodany albo
// usunięty to zmiana; zniknięcie albo pojawienie się ?v= przy pliku też. docpro.html zmienia się w ok. 70% PR-ów do
// audyt, prawie zawsze przez samo podbicie ?v=, a to idzie razem ze zmianą ładowanego pliku, którą reguła i tak widzi
// po nazwie. Serwer testów podaje plik po ścieżce bez ?v=, a service worker jest w tych scenariuszach zablokowany (poza
// otylosc-skok-lifetime, który go włącza), więc sam numer w praktyce nie zmienia ich wyniku. Siatka GH liczy docpro.html
// w całości, jak dotąd.
// Poza źródłami: vilda_auth_ui.js (karta otyłości w klasycznej Karcie, także tryb dziennika siatki monitora)
// i vilda_patient_treatment_ui.js (rejestr leczeń). Rozstrzygnięcie wykonawcy przyjęte przez właściciela
// 2026-12-16: oba pliki zmieniają się często (vilda_auth_ui.js w 15,5% i 24,8% commitów audyt od 2026-12-01 i od
// 2026-11-01; z nim siatki monitora szłyby w 40,6% i 52,6% commitów), a scenariusz zmieniony razem z nimi i tak wchodzi
// do PR-a jako zmieniony plik. Skutek: PR, który zmienia tylko vilda_auth_ui.js, nie uruchomi siatki monitora w trybie
// dziennika, choć jej wynik od niego zależy.
// Poza scenariuszami (lista z powodami dla plików z „otylo”/„obesity” w nazwie: POZA_REGULA w
// tests/unit/odlamki-e2e.test.mjs):
// - chwiejne albo czerwone w nocnej regresji: kursy-otylosci-cykle, home-workspace-b1-obesity-point,
//   powloka-moduly-przejecie (z otyłością wiąże się 1 z 4 testów: punkty i podpowiedź leku w monitorze po przejęciu
//   innego pacjenta; test epikryzy czerwony w nocach od 2026-12-04, a od #1290 czerwone lokalnie wszystkie 4 testy —
//   dopisać do grupy, gdy będzie zielony na audyt);
// - konsumenci dziennika, którzy sprawdzają inne moduły (strona główna, siatki centylowe Karty, postępy, trajektoria,
//   werdykty, porównanie): otylosc-siatki, postepy-*, trajektoria-dziennik, werdykt-*, porownanie-*, a ponad 150 s
//   na plik także home-workspace-patient-b1 i home-workspace-native-diary-lifetime. Wyjątek: otylosc-strona (strona
//   główna z pomiarami od pacjenta, 135 s w tabeli czasów) jest w grupie decyzją właściciela z 2026-12-16;
// - bez kodu otyłości w wyniku: docpro-blokada-przed-odtworzeniem (blokada wizyty z vilda_docpro_visit_guard.js,
//   wspólna dla GH, otyłości i bisfosfonianów), farmakoterapia-modul (osobny silnik vilda_farmakoterapia.js), Karta
//   leczenia — zakładki, paski i wybór rodzaju (karta-leczenie, karta-leczenie-etap3, home-leczenie-*: vilda_auth_ui.js
//   i vilda_patient_treatment_ui.js spoza źródeł) — i jej warianty na telefon (karta-leczenie-*-mobile,
//   status-dziennik-mobile: układ, nie wynik), dieta-dziecko-otylosc (index.html);
// - sekcja „Leczenie otyłości” w Karcie (home-otylosc-sekcja*, P-OTYLOSC-SEKCJA): lista leczeń, nagłówek i fokus
//   z vilda_patient_treatment_ui.js spoza źródeł. W CI z 2026-12-23 179–430 s na plik, czyli ponad limity grupy (150 s na plik,
//   15 min razem). Skrót leczenia z vilda_cykle_leczenia.js sprawdza w każdym PR otylosc-sekcja-karty.test.mjs.
// - żółta linia i lista leczenia w wizycie na Start (home-otylosc-lustro, home-otylosc-lustro-mobile, P-OTYLOSC-LISTY):
//   z nimi grupa przekroczyłaby 15 min. Te same reguły na prawdziwym sejfie sprawdzają w każdym PR otylosc-lustro,
//   otylosc-lista-wizyty i otylosc-linia-karty (testy jednostkowe). Część z DocPro jest w grupie.
// - „+ Kontynuacja” z pomiarem wizyty na Start (otylosc-kontynuacja-wizyta, -mobile, -offline, P-OTYLOSC-KONTYNUACJA): powód ten sam. Reguły,
//   teksty i zapis na prawdziwym sejfie sprawdzają otylosc-wizyta-reguly, otylosc-karta-teksty i otylosc-karta-zapis.
// - widok „Wpisy” na Start (otylosc-wpisy-widok, P-OTYLOSC-WPISY-WIDOK): powód ten sam; wiersz, rozwinięcie i liczby sprawdza w każdym PR
//   otylosc-wpisy-widok.test.mjs.
// Reguły nie zastępują pełnej regresji: nocna regresja Chromium i pelny_e2e przed scaleniem zostają.
export const POZA_ZRODLAMI_OTYLOSCI = Object.freeze(['vilda_auth_ui.js', 'vilda_patient_treatment_ui.js']);
const zrodlaOtylosci = (...listy) => Object.freeze([...new Set(listy.flat())]
  .filter((plik) => !POZA_ZRODLAMI_OTYLOSCI.includes(plik)));

export const SIATKA_ZALECEN_OTYLOSCI = Object.freeze({
  plik: 'otylosc-zalecenia-siatka.spec.mjs',
  zrodla: zrodlaOtylosci(PLIKI_ZALECEN_OTYLOSCI, 'docpro.html', 'tests/support/otylosc-zalecenia-siatka.mjs',
    'tests/fixtures/otylosc-zalecenia-wzorzec.json'),
  dokumentyBezWersji: Object.freeze(['docpro.html']),
});

export const SIATKI_MONITORA_OTYLOSCI = Object.freeze({
  pliki: Object.freeze(['otylosc-monitor-siatka.spec.mjs', 'otylosc-monitor-dziennik-siatka.spec.mjs']),
  zrodla: zrodlaOtylosci(PLIKI_MONITORA_OTYLOSCI, 'docpro.html', 'tests/support/otylosc-monitor-siatka.mjs',
    'tests/fixtures/otylosc-monitor-wzorzec.json', 'tests/fixtures/otylosc-monitor-dziennik-wzorzec.json'),
  dokumentyBezWersji: Object.freeze(['docpro.html']),
});

// Pliki ciężkie dla planera: siatki zamrażające. Każda otwiera 4 konteksty przeglądarki naraz (4 równoległych
// pracowników), czyli obciąża do 4 rdzeni runnera odłamka (4 vCPU). Model kolejki liczył każdy plik jako
// jednego workera, więc siatka obok trzech innych plików nic w nim nie kosztowała. Przebieg 49673376148 (PR #1295,
// 1e68424b): po wpisaniu czasów siatek otyłości do tabeli poprawa przydziału zebrała wszystkie trzy w jednym odłamku
// z home-gabinet-overview, pwa-pierwsza-wizyta, pwa-strony-offline i save-commit-reference. Odłamek trwał 19,2 min
// przy szacunku 8 min 40 s; tyle trwał sam home-gabinet-overview, który w trzech wcześniejszych przebiegach
// (49643481296, 49660764689, 49670318680), w odłamku bez siatek, trwał 11,6–12,2 min. Siatki monitora i „Zaleceń”
// trwały 13,5 i 12,5 min wobec 7,5–9,8 i 6,3–8,4 min w tych przebiegach, gdzie trzy siatki też szły w jednym
// odłamku, ale tylko z lżejszymi plikami (odłamek 8,6–11,5 min). Dlatego: (1) w modelu kolejki (czasKolejki,
// symulujOdlamek, podziel) plik ciężki czeka, aż zwolnią się wszystkie workery, i zajmuje je wszystkie na swój czas;
// (2) podziel() rozkłada siatki najpierw i osobno, od najdłuższej: każdą do odłamka z najmniejszą liczbą siatek, a
// przy remisie z najmniejszą sumą czasów, więc na odłamek przypada najwyżej ceil(liczba siatek / liczba odłamków)
// siatek; (3) poprawa przydziału siatek nie przenosi i nie zamienia. Reguła (1) to świadomie zachowawcze górne
// oszacowanie: plik obok siatki w praktyce dzieli z nią rdzenie zamiast czekać, więc model zawyża czas odłamka z kilkoma
// siatkami (dla przydziału z przebiegu 49673376148 liczy 29,4 min wobec zmierzonych 19,2 min). Wystarcza to, żeby planer
// nie stawiał siatek obok siebie ani obok długich plików. Reguła nie naprawia tabeli czasów: home-gabinet-overview
// i home-gabinet-rapid mają w niej 405 i 90,4 s, a na CI trwają ok. 12 min i 4–6 min (6 min w odłamku z overview).
export const PLIKI_CIEZKIE = Object.freeze([SIATKA_KALKULATORA_GH.plik, ...SIATKI_MONITORA_OTYLOSCI.pliki,
  SIATKA_ZALECEN_OTYLOSCI.plik]);

export const SCENARIUSZE_OTYLOSCI = Object.freeze({
  pliki: Object.freeze([
    // Siatki zamrażające (etap 3, krok 1): monitor w formularzu i w dzienniku leczenia, „Zalecenia”.
    ...SIATKI_MONITORA_OTYLOSCI.pliki, SIATKA_ZALECEN_OTYLOSCI.plik,
    // Monitor DocPro i „Zalecenia”.
    'otylosc-cykle-rata-1.spec.mjs', 'otylosc-cykle-rata-2.spec.mjs', 'otylosc-cykle-rata-4.spec.mjs',
    'otylosc-cykle-rata-4-modul.spec.mjs', 'otylosc-edycja-punktu.spec.mjs', 'otylosc-dziennik-monitor.spec.mjs',
    'otylosc-dawka.spec.mjs', 'otylosc-wzrost-etap-1.spec.mjs', 'otylosc-wzrost-etap-1-mobile.spec.mjs',
    'otylosc-kryteria-chpl.spec.mjs', 'karta-otylosc-bez-punktu-wlaczenia.spec.mjs', 'home-docpro-readonly.spec.mjs',
    // Zapasowy odczyt punktów z sejfu w monitorze po „Wyczyść” na Start (poprawka w obesity_therapy_monitor.js, #553).
    'wyczysc-punkty-terapii.spec.mjs',
    // Karta otyłości i dziennik leczenia; okno oceny ChPL od dawki podtrzymującej (obesity_response_criteria.js).
    'otylosc-dziennik-karta.spec.mjs', 'otylosc-dziennik-karta-mobile.spec.mjs', 'karta-otylosc-cykle-rata-3.spec.mjs',
    'karta-otylosc-cykle-rata-4.spec.mjs', 'karta-leczenie-etap2.spec.mjs', 'status-dziennik.spec.mjs',
    // „Status” po wizycie bez pomiaru, z masą z dziennika i bez niej (P-STATUS-OSTATNI-POMIAR).
    'status-ostatni-pomiar.spec.mjs',
    'kotwica-okna-chpl.spec.mjs',
    // BMI-SDS na siatce pacjenta, którego Karta jest otwarta, przy innym pacjencie wczytanym w DocPro (P-OTYLOSC-SDS-POPULACJA).
    'otylosc-sds-populacja.spec.mjs',
    // To samo dla reszty Karty: Status, leczenie GH, siatki, „Skopiuj podsumowanie” (P-KARTA-POPULACJA).
    'karta-populacja.spec.mjs',
    // Ocena od dawki we wpisach: ten sam termin w Karcie, w „+ Kontynuacja” i w „Postępach” (P-OTYLOSC-OCENA-DAWKA).
    'otylosc-ocena-od-dawki.spec.mjs', 'otylosc-ocena-od-dawki-mobile.spec.mjs',
    // Strona główna z pomiarami od pacjenta — konsument dziennika (decyzja właściciela 2026-12-16).
    'otylosc-strona.spec.mjs',
    // Skok Karta → monitor DocPro i monitor w powłoce, gdy pacjent wraca do DocPro inną drogą (P-OTYLOSC-PORZADEK).
    'otylosc-skok-docpro.spec.mjs', 'otylosc-skok-lifetime.spec.mjs', 'otylosc-docpro-powloka.spec.mjs',
    // Formularz punktu po zmianie pacjenta na samodzielnej stronie DocPro (P-OTYLOSC-FORMULARZ-PACJENT).
    'otylosc-formularz-pacjent.spec.mjs', 'otylosc-formularz-pacjent-mobile.spec.mjs',
    // Lek wpisu w monitorze: poprawka i „Dodaj ponownie” bez leku albo z lekiem spoza listy (P-OTYLOSC-MONITOR-LEK).
    'otylosc-monitor-lek.spec.mjs',
    // Zgoda na lek poza ChPL w „Zaleceniach” przy zmianie pacjenta (P-OTYLOSC-ZGODA-CHPL).
    'otylosc-zgoda-poza-chpl.spec.mjs',
    // Lek z „Ustaw” i zapis starszej wizyty z DocPro wobec listy z dziennika na Start (P-OTYLOSC-LISTY).
    'home-otylosc-lustro-docpro.spec.mjs',
    // Włączenie, Zakończenie i zmiana leku: dziennik, zapis wizyty i listy pacjentów na prawdziwej stronie (P-OTYLOSC-ZDARZENIA, etap 5).
    'otylosc-zdarzenia-zapis.spec.mjs',
    // Okna tych zdarzeń klikane jak przez lekarza (PR 5c).
    'otylosc-zdarzenia-okna.spec.mjs',
  ]),
  zrodla: zrodlaOtylosci('obesity_therapy_monitor.js', 'obesity_therapy.js', 'obesity_response_criteria.js',
    'vilda_otylosc_leki_dane.js', 'vilda_cykle_leczenia.js', 'vilda_otylosc_wpisy.js', 'vilda_otylosc_karta_ui.js',
    'vilda_skok_docpro.js', 'docpro.html'),
  dokumentyBezWersji: Object.freeze(['docpro.html']),
});

// Okna „Szacowane spożycie energii” i „Wzrastanie”: PR, który zmienia ich kod, uruchamia scenariusze zapisu pomiaru
// w obu tabelach. #1440 podwajał we „Wzrastaniu” pomiar wpisany w pusty wiersz okna. Wykrywał to
// gabinet-pierwszy-pomiar, ale nie było go ani w liście podstawowej, ani wśród plików zmienionych w tamtym PR.
// Oba źródła zmieniły się w ok. 5% commitów audyt od 2026-12-01 (14 z 305). Poza grupą: przyjety-pomiar-spozycie
// (zależy głównie od bramy zapisu, a jeden jego test bywa chwiejny pod obciążeniem). Pełny E2E przed scaleniem zostaje.
export const SCENARIUSZE_OKNA_SPOZYCIA = Object.freeze({
  pliki: Object.freeze([
    'gabinet-pierwszy-pomiar.spec.mjs', 'spozycie-okno-dodane-pomiary.spec.mjs', 'spozycie-f5-po-pomiarze.spec.mjs',
    'spozycie-f5-pal.spec.mjs', 'gabinet-poprawka-historii.spec.mjs', 'gabinet-kolejne-wizyty-doroslego.spec.mjs',
    'gabinet-wizyta-doroslego-zapis.spec.mjs', 'gabinet-spozycie-zwinieta-karta.spec.mjs',
    'gabinet-spozycie-male-dziecko.spec.mjs', 'docpro-pierwszy-pomiar.spec.mjs', 'home-workspace-intake.spec.mjs',
    'home-workspace-growth.spec.mjs',
  ]),
  zrodla: Object.freeze(['vilda_home_tools_intake.js', 'vilda_home_growth.js']),
});

// Zapas na wzrost docpro.html (dziś ok. 236 kB; domyślny limit execFileSync to 1 MiB).
const BUFOR_TRESCI_PLIKU = 16 * 1024 * 1024;

/**
 * Czy plik różni się między bazą a HEAD czymś więcej niż numerami wersji `?v=<cyfry>`. Porównanie zamienia sam numer na
 * pusty (`?v=`), a nie usuwa całego `?v=`: podbicie numeru nie jest zmianą, ale zniknięcie albo pojawienie się `?v=`
 * przy pliku — jest (siatka „Zaleceń” sprawdza postać `obesity_therapy.js?v=<cyfry>`). Plik dodany albo usunięty to
 * zmiana; błąd odczytu (np. przekroczony bufor) też liczy się jako zmiana, żeby reguła raczej uruchomiła scenariusze, niż
 * je po cichu pominęła.
 */
export function zmianaPozaWersjami(plik, baza, katalogRepozytorium = korzen) {
  const git = (args) => execFileSync('git', args, {
    cwd: katalogRepozytorium, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: BUFOR_TRESCI_PLIKU
  });
  const commit = git(['rev-parse', '--verify', '--end-of-options', `${baza}^{commit}`]).trim();
  const bezWersji = (rewizja) => {
    try {
      return git(['show', `${rewizja}:${plik}`]).replace(/\?v=\d+/g, '?v=');
    } catch {
      return null;
    }
  };
  const przed = bezWersji(commit);
  const po = bezWersji('HEAD');
  return przed === null || po === null || przed !== po;
}

/** Pliki spec wybierane przez zmianę kodu lub wspólnego pomocnika, który sprawdzają. */
export function zaleznePlikiE2E(baza, katalogRepozytorium = korzen) {
  const git = (args) => execFileSync('git', args, {
    cwd: katalogRepozytorium, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']
  });
  const commit = git(['rev-parse', '--verify', '--end-of-options', `${baza}^{commit}`]).trim();
  const zmienione = git(['diff', '--name-only', '--no-renames', '-z', commit, 'HEAD']).split('\0').filter(Boolean);
  const zalezne = [];
  if (zmienione.some((plik) => SIATKA_KALKULATORA_GH.zrodla.includes(plik))) zalezne.push(SIATKA_KALKULATORA_GH.plik);
  if (zmienione.includes('vilda_patient_record_history.js') || zmienione.includes('tests/support/cold-upgrade-record-proof.mjs')) {
    zalezne.push('navigation-performance-offline.spec.mjs', 'docpro-prognoza-offline.spec.mjs', 'header-patient-status-offline.spec.mjs');
  }
  // Reguły otyłości: dokument z dokumentyBezWersji liczy się tylko przy zmianie poza numerami ?v= (porównanie raz na plik).
  const pozaWersjami = new Map();
  const wyzwala = (regula) => zmienione.some((plik) => {
    if (!regula.zrodla.includes(plik)) return false;
    if (!regula.dokumentyBezWersji.includes(plik)) return true;
    if (!pozaWersjami.has(plik)) pozaWersjami.set(plik, zmianaPozaWersjami(plik, commit, katalogRepozytorium));
    return pozaWersjami.get(plik);
  });
  if (wyzwala(SIATKA_ZALECEN_OTYLOSCI)) zalezne.push(SIATKA_ZALECEN_OTYLOSCI.plik);
  if (wyzwala(SIATKI_MONITORA_OTYLOSCI)) zalezne.push(...SIATKI_MONITORA_OTYLOSCI.pliki);
  if (wyzwala(SCENARIUSZE_OTYLOSCI)) zalezne.push(...SCENARIUSZE_OTYLOSCI.pliki);
  if (zmienione.some((plik) => SCENARIUSZE_OKNA_SPOZYCIA.zrodla.includes(plik))) zalezne.push(...SCENARIUSZE_OKNA_SPOZYCIA.pliki);
  return [...new Set(zalezne)];
}

/** Stałe scenariusze, pliki testowe dodane lub zmienione względem bazy PR-a i testy zmienionego kodu. */
export function wybierzPlikiPR(pliki, baza, katalogRepozytorium = korzen) {
  const widziane = new Set(pliki.map((p) => p.plik));
  // Testy zmienionego kodu tylko w zestawie, który je ma (WebKit Gabinetu ma osobny katalog testów).
  const zalezne = zaleznePlikiE2E(baza, katalogRepozytorium).filter((plik) => widziane.has(plik));
  const wybrane = new Set([...PODSTAWOWE_E2E, ...zmienionePlikiE2E(baza, katalogRepozytorium), ...zalezne]);
  const brak = [...wybrane].filter((plik) => !widziane.has(plik));
  if (brak.length) throw new Error(`Playwright nie widzi wybranych plików E2E: ${brak.join(', ')}`);
  return pliki.filter((p) => wybrane.has(p.plik));
}

/**
 * Przechodzi raport JSON Playwrighta (--list albo przebieg) i zbiera każdy test z plikiem, który
 * Playwright ładuje i kolejkuje — plikiem zestawu najwyższego poziomu, a nie miejscem wywołania
 * test() (to mogłaby być funkcja pomocnicza w innym pliku).
 */
function* testyRaportu(raport) {
  const odwiedz = function* (zestaw, plik) {
    for (const spec of zestaw.specs || []) {
      for (const test of spec.tests || []) yield { plik, test, tytul: spec.title };
    }
    for (const dziecko of zestaw.suites || []) yield* odwiedz(dziecko, plik);
  };
  for (const zestaw of raport?.suites || []) yield* odwiedz(zestaw, zestaw.file);
}

/**
 * Pliki z raportu JSON Playwrighta w kolejności, w jakiej Playwright je wykonuje (kolejność
 * zestawów w raporcie: projekt po projekcie, w projekcie alfabetycznie). Ścieżki są względne
 * wobec testDir — w tej samej postaci przyjmuje je `--test-list`.
 */
export function plikiZRaportu(raport) {
  const pliki = new Map();
  for (const { plik, test } of testyRaportu(raport)) {
    if (!plik) continue;
    const wpis = pliki.get(plik) || { plik, testy: 0 };
    wpis.testy += 1;
    pliki.set(plik, wpis);
  }
  return [...pliki.values()];
}

/**
 * Sekundy na plik z raportów JSON pełnych przebiegów. Liczy się pierwsza próba testu (bez
 * powtórek — powtórka to koszt chwiejności, nie pliku). Plik obecny w kilku raportach dostaje
 * średnią, więc kilka przebiegów wygładza szum maszyny. Raporty sprawdza wcześniej
 * uwagiDoRaportow() — przebieg przerwany albo z testem bez wyniku nie powinien tu trafić.
 */
export function czasyZRaportow(raporty) {
  const pomiary = new Map();
  for (const raport of raporty) {
    const wRaporcie = new Map();
    for (const { plik, test } of testyRaportu(raport)) {
      const pierwsza = (test.results || [])[0];
      if (!plik || !pierwsza || !Number.isFinite(pierwsza.duration)) continue;
      wRaporcie.set(plik, (wRaporcie.get(plik) || 0) + pierwsza.duration / 1000);
    }
    for (const [plik, s] of wRaporcie) pomiary.set(plik, [...(pomiary.get(plik) || []), s]);
  }
  const czasy = {};
  for (const plik of [...pomiary.keys()].sort()) {
    const lista = pomiary.get(plik);
    czasy[plik] = Math.round((lista.reduce((a, b) => a + b, 0) / lista.length) * 10) / 10;
  }
  return czasy;
}

/**
 * Czego nie widać w samych sekundach. `niepelne`: testy bez wyniku albo z wynikiem „interrupted”
 * — przebieg nie był pełny, suma pliku byłaby ucięta. `nieudane`: pierwsza próba skończyła się
 * inaczej niż „passed”/„skipped” (np. przekroczenie limitu czasu zawyża plik o sam limit).
 */
export function uwagiDoRaportow(raporty) {
  const niepelne = [];
  const nieudane = [];
  for (const raport of raporty) {
    for (const { plik, test, tytul } of testyRaportu(raport)) {
      const pierwsza = (test.results || [])[0];
      const opis = { plik, tytul, projekt: test.projectName, status: pierwsza?.status || 'brak wyniku', sekundy: Math.round((pierwsza?.duration || 0) / 100) / 10 };
      if (!pierwsza || pierwsza.status === 'interrupted') niepelne.push(opis);
      else if (pierwsza.status !== 'passed' && pierwsza.status !== 'skipped') nieudane.push(opis);
    }
  }
  return { niepelne, nieudane };
}

function mediana(liczby) {
  if (!liczby.length) return null;
  const s = [...liczby].sort((a, b) => a - b);
  const p = Math.floor(s.length / 2);
  return s.length % 2 ? s[p] : (s[p - 1] + s[p]) / 2;
}

/**
 * Czas każdego pliku: zmierzony z tabeli albo szacunek (liczba testów × mediana sekund na test
 * plików zmierzonych). Zwraca pliki w kolejności wejścia, z polem `zmierzony`.
 */
export function szacujCzasy(pliki, czasy) {
  const naTest = mediana(pliki
    .filter((p) => Number.isFinite(czasy?.[p.plik]) && p.testy > 0)
    .map((p) => czasy[p.plik] / p.testy)) ?? SEKUNDY_NA_TEST_BEZ_POMIAROW;
  return pliki.map((p, poz) => {
    const zmierzony = Number.isFinite(czasy?.[p.plik]);
    const sekundy = zmierzony ? czasy[p.plik] : Math.round(p.testy * naTest * 10) / 10;
    return { plik: p.plik, testy: p.testy, sekundy, zmierzony, poz };
  });
}

/**
 * Czas kolejki odłamka w modelu Dispatchera Playwrighta: pliki w kolejności `poz` (lista musi
 * być już tak posortowana), każdy kolejny plik bierze worker, który najwcześniej się zwolni
 * (przy remisie — o najniższym numerze). Plik ciężki (`ciezki` — zbiór nazw) czeka, aż zwolnią
 * się wszystkie workery, i zajmuje je wszystkie na swój czas. `pomin` i `dodaj` liczą wariant
 * bez jednego pliku albo z jednym dodatkowym, bez kopiowania listy.
 */
function czasKolejki(lista, workery, pomin = null, dodaj = null, ciezki = new Set()) {
  const wolny = new Array(Math.max(1, workery)).fill(0);
  const wez = (p) => {
    if (ciezki.has(p.plik)) { wolny.fill(Math.max(...wolny) + p.sekundy); return; }
    let i = 0;
    for (let k = 1; k < wolny.length; k += 1) if (wolny[k] < wolny[i]) i = k;
    wolny[i] += p.sekundy;
  };
  let wstawiony = !dodaj;
  for (const p of lista) {
    if (!wstawiony && dodaj.poz < p.poz) { wez(dodaj); wstawiony = true; }
    if (p !== pomin) wez(p);
  }
  if (!wstawiony) wez(dodaj);
  return Math.max(...wolny);
}

const wgPoz = (a, b) => a.poz - b.poz;

/** Czas odłamka (kolejka workerów Playwrighta, pliki ciężkie jak w podziel()) dla plików w dowolnej kolejności. */
export function symulujOdlamek(pliki, workery = WORKERY_NA_ODLAMEK, ciezkie = PLIKI_CIEZKIE) {
  return czasKolejki([...pliki].sort(wgPoz), workery, null, null, new Set(ciezkie));
}

// Porównanie przydziałów: najpierw najdłuższy odłamek, potem kolejne (malejąco) — tak, żeby
// poprawa drugiego odłamka przy tym samym najdłuższym też się liczyła i pętla się kończyła.
const EPS = 1e-9;
function lepszy(a, b) {
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] < b[i] - EPS) return true;
    if (a[i] > b[i] + EPS) return false;
  }
  return false;
}
const klucz = (czasyOdlamkow) => [...czasyOdlamkow].sort((x, y) => y - x);

/**
 * Dzieli pliki (wynik szacujCzasy) na `odlamki` rozłącznych grup pokrywających wszystkie pliki.
 * Deterministyczne: ta sama lista i te same czasy dają ten sam podział na każdym runnerze
 * (limit to liczba kroków, nigdy czas zegara). Zwraca tablicę
 * { pliki (w kolejności Playwrighta), testy, suma, czas (zasymulowany) }.
 */
export function podziel(pliki, { odlamki, workery = WORKERY_NA_ODLAMEK, maksKrokow = 300, ciezkie = PLIKI_CIEZKIE } = {}) {
  if (!Number.isInteger(odlamki) || odlamki < 1) throw new Error(`liczba odłamków musi być dodatnią liczbą całkowitą, jest ${odlamki}`);
  const nazwy = new Set();
  for (const p of pliki) {
    if (nazwy.has(p.plik)) throw new Error(`plik ${p.plik} występuje na liście dwa razy`);
    nazwy.add(p.plik);
    if (!Number.isFinite(p.sekundy) || p.sekundy < 0) throw new Error(`plik ${p.plik} ma nieprawidłowy czas ${p.sekundy}`);
    if (!Number.isFinite(p.poz)) throw new Error(`plik ${p.plik} nie ma pozycji w kolejce Playwrighta`);
  }

  // Pliki ciężkie (siatki, PLIKI_CIEZKIE) rozchodzą się w kroku 1 i zostają tam, gdzie trafiły.
  const ciezki = new Set(ciezkie);
  const jestCiezki = (p) => ciezki.has(p.plik);
  const ciezkieW = new Array(odlamki).fill(0);

  // 1) LPT: najpierw pliki ciężkie, potem pozostałe; w każdej grupie od najdłuższego pliku. Plik ciężki idzie do
  //    odłamka z najmniejszą liczbą plików ciężkich, pozostałe pliki pomijają to kryterium. Dalej: najmniejsza suma
  //    (remis: mniej plików, potem niższy numer — tak pliki o zerowym czasie też rozchodzą się po odłamkach).
  let grupy = Array.from({ length: odlamki }, () => []);
  const sumy = new Array(odlamki).fill(0);
  const wgCzasu = [...pliki].sort((a, b) => jestCiezki(b) - jestCiezki(a) || b.sekundy - a.sekundy
    || (a.plik < b.plik ? -1 : a.plik > b.plik ? 1 : 0));
  for (const p of wgCzasu) {
    const ciezkiP = jestCiezki(p);
    let i = 0;
    for (let k = 1; k < odlamki; k += 1) {
      if (ciezkiP && ciezkieW[k] !== ciezkieW[i]) {
        if (ciezkieW[k] < ciezkieW[i]) i = k;
        continue;
      }
      if (sumy[k] < sumy[i] - EPS || (Math.abs(sumy[k] - sumy[i]) <= EPS && grupy[k].length < grupy[i].length)) i = k;
    }
    grupy[i].push(p);
    sumy[i] += p.sekundy;
    if (ciezkiP) ciezkieW[i] += 1;
  }
  grupy = grupy.map((g) => g.sort(wgPoz));

  // Kandydaci usunięcia/zamiany różnią się dopiero od pierwszej zmienionej
  // pozycji. Stan workerów przed nią jest dokładnie taki jak w zwykłej kolejce.
  // Grupy są już posortowane, a po przyjęciu zmiany oba modyfikowane odłamki
  // dostają nowe tablice przed push/sort. WeakMap wiąże więc prefiksy z jednym
  // niezmiennym obrazem grupy tylko w tym wywołaniu podziel().
  const prefiksy = new WeakMap();
  // Plik ciężki: jak w czasKolejki — czeka na wszystkie workery i zajmuje je wszystkie.
  const wez = (wolny, p) => {
    if (jestCiezki(p)) { wolny.fill(Math.max(...wolny) + p.sekundy); return; }
    let i = 0;
    if (wolny.length === 4) {
      // CI ma cztery workery. Trzy porównania bez pętli zachowują
      // rozstrzyganie remisów na rzecz niższego numeru workera.
      i = wolny[1] < wolny[0] ? 1 : 0;
      const j = wolny[3] < wolny[2] ? 3 : 2;
      if (wolny[j] < wolny[i]) i = j;
    } else {
      for (let k = 1; k < wolny.length; k += 1) if (wolny[k] < wolny[i]) i = k;
    }
    wolny[i] += p.sekundy;
  };
  const liczCzas = (lista, pomin = null, dodaj = null) => {
    let zapis = prefiksy.get(lista);
    if (!zapis) {
      const wolny = new Array(Math.max(1, workery)).fill(0);
      const stany = [wolny.slice()], pozycje = new Map();
      lista.forEach((p, i) => {
        pozycje.set(p, i);
        wez(wolny, p);
        stany.push(wolny.slice());
      });
      zapis = { stany, pozycje };
      prefiksy.set(lista, zapis);
    }
    let od = zapis.pozycje.get(pomin) ?? lista.length;
    if (dodaj) {
      // Oryginał wstawia przed pierwszym p z dodaj.poz < p.poz, zatem po
      // wszystkich równych pozycjach. Nie zmieniamy kolejności remisów.
      let lewo = 0, prawo = lista.length;
      while (lewo < prawo) {
        const srodek = Math.floor((lewo + prawo) / 2);
        if (lista[srodek].poz <= dodaj.poz) lewo = srodek + 1;
        else prawo = srodek;
      }
      od = Math.min(od, lewo);
    }
    const wolny = zapis.stany[od].slice();
    let wstawiony = !dodaj;
    for (let i = od; i < lista.length; i += 1) {
      const p = lista[i];
      if (!wstawiony && dodaj.poz < p.poz) { wez(wolny, dodaj); wstawiony = true; }
      if (p !== pomin) wez(wolny, p);
    }
    if (!wstawiony) wez(wolny, dodaj);
    return Math.max(...wolny);
  };

  // 2) Poprawa wg zasymulowanego czasu: przeniesienie pliku z najdłuższego odłamka albo zamiana
  //    pary plików — pierwsza zmiana, która skraca przydział (porównanie `lepszy`). Każdy krok
  //    ściśle poprawia przydział, więc pętla się kończy, ale `maksKrokow` (domyślnie 300) może ją
  //    uciąć wcześniej: dla pełnego zestawu na 12 odłamków poprawa zbiega się dopiero po ok. 2500
  //    krokach (pomiar 2026-12-16: najdłuższy odłamek 1356 s po 300 krokach, ok. 1110 s po
  //    zbieżności). Limit to liczba kroków, nie czas zegara, więc podział zostaje deterministyczny.
  //    Pliki ciężkie nie są przenoszone ani zamieniane (zostają tam, gdzie postawił je krok 1),
  //    ale ich koszt w modelu kolejki (wszystkie workery) widać przy przenoszeniu innych plików.
  const czasy = grupy.map((g) => liczCzas(g));
  for (let krok = 0; krok < maksKrokow; krok += 1) {
    const obecny = klucz(czasy);
    let zrodlo = 0;
    for (let k = 1; k < odlamki; k += 1) if (czasy[k] > czasy[zrodlo] + EPS) zrodlo = k;
    let zmiana = null;
    szukaj: for (const a of grupy[zrodlo]) {
      if (jestCiezki(a)) continue;
      const bezA = odlamki > 1 && grupy[zrodlo].length > 1 ? liczCzas(grupy[zrodlo], a) : null;
      for (let cel = 0; cel < odlamki; cel += 1) {
        if (cel === zrodlo) continue;
        // Przeniesienie nie zabiera odłamkowi ostatniego pliku — pusty odłamek to pusta lista
        // dla --test-list, a skrypt CI odmawia takiej listy.
        if (grupy[zrodlo].length > 1) {
          const proba = [...czasy];
          proba[zrodlo] = bezA;
          proba[cel] = liczCzas(grupy[cel], null, a);
          if (lepszy(klucz(proba), obecny)) { zmiana = { a, b: null, cel, proba }; break szukaj; }
        }
        for (const b of grupy[cel]) {
          if (jestCiezki(b)) continue;
          const czasZrodla = liczCzas(grupy[zrodlo], a, b);
          // Sama grupa źródłowa przekracza obecne maksimum, więc żaden
          // wynik celu nie poprawi klucza. Remisy nadal trzeba sprawdzić:
          // przy tym samym maksimum mogą skrócić kolejne odłamki.
          if (czasZrodla > obecny[0] + EPS) continue;
          const zamiana = [...czasy];
          zamiana[zrodlo] = czasZrodla;
          zamiana[cel] = liczCzas(grupy[cel], b, a);
          if (lepszy(klucz(zamiana), obecny)) { zmiana = { a, b, cel, proba: zamiana }; break szukaj; }
        }
      }
    }
    if (!zmiana) break;
    const { a, b, cel, proba } = zmiana;
    grupy[zrodlo] = grupy[zrodlo].filter((p) => p !== a);
    grupy[cel] = grupy[cel].filter((p) => p !== b);
    grupy[cel].push(a);
    if (b) grupy[zrodlo].push(b);
    grupy[zrodlo].sort(wgPoz);
    grupy[cel].sort(wgPoz);
    proba.forEach((c, k) => { czasy[k] = c; });
  }

  return grupy.map((g, k) => ({
    pliki: g,
    testy: g.reduce((s, p) => s + p.testy, 0),
    suma: Math.round(g.reduce((s, p) => s + p.sekundy, 0) * 10) / 10,
    czas: Math.round(czasy[k] * 10) / 10
  }));
}

// W pełnych raportach i standardowym CI te same testy miały różne koszty
// powtórek i ponownego uruchomienia workera. Zostawiamy na to zapas w 60-minutowym
// jobie. Więcej odłamków nie przyspieszy pojedynczego pliku dłuższego niż budżet.
export function liczbaOdlamkowPR(pliki) {
  const budzet = Math.max(20 * 60, ...pliki.map(plik => plik.sekundy));
  for (const liczba of [3, 6]) {
    const plan = podziel(pliki, { odlamki: liczba });
    if (plan.every(odlamek => odlamek.czas <= budzet)) return liczba;
  }
  return 12;
}

/**
 * Różnica między odłamkiem z podziału a tym, co Playwright widzi z jego listą (`--list
 * --test-list`). Pusta (`zgodne`) — wtedy odłamek uruchomi dokładnie swoje pliki i testy.
 */
export function porownajZPlaywrightem(odlamek, widziane) {
  const oczekiwane = new Set(odlamek.pliki.map((p) => p.plik));
  const brak = [...oczekiwane].filter((p) => !widziane.some((w) => w.plik === p));
  const nadmiar = widziane.filter((w) => !oczekiwane.has(w.plik)).map((w) => w.plik);
  const testy = widziane.reduce((s, w) => s + w.testy, 0);
  return { zgodne: !brak.length && !nadmiar.length && testy === odlamek.testy, brak, nadmiar, testy };
}

/** Treść pliku dla `playwright test --test-list`: jedna ścieżka (względem testDir) na linię. */
export function trescListy(odlamek, { numer, liczba }) {
  const naglowek = [
    `# E2E-ODŁAMKI: odłamek ${numer}/${liczba} — ${odlamek.pliki.length} plików, ${odlamek.testy} testów,`,
    `# szacunek ${Math.round(odlamek.czas)} s (suma ${Math.round(odlamek.suma)} s). Wygenerowane przez tests/scripts/odlamki-e2e.mjs.`
  ];
  return `${[...naglowek, ...odlamek.pliki.map((p) => p.plik)].join('\n')}\n`;
}

/** Tabela czasów z dysku: { opis, zrodlo, pliki: { plik: sekundy } }. */
export function wczytajCzasy(plik = PLIK_CZASOW) {
  const dane = JSON.parse(fs.readFileSync(plik, 'utf8'));
  if (!dane || typeof dane.pliki !== 'object') throw new Error(`${plik}: brak obiektu „pliki”`);
  return dane;
}
