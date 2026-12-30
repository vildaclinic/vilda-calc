import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

// Twarde zależności modułów przeglądarkowych — ładowane przed plikiem docelowym, tak jak
// na stronie robi to kolejność tagów <script defer>. Lista jest krótka celowo: trafia tu
// tylko zależność, której BRAK nie wywala testu, lecz cicho zmienia wynik na „brak danych"
// — czyli taka, której przeoczenie czyta się jak regresja produktu, a jest brakiem wsadu.
//
// vilda_werdykt.js (P-WERDYKT rata 1) jest jedynym miejscem, w którym powstaje werdykt
// odcinka. Bez niego vilda_trajectory_analysis.js oddaje verdict = null dla każdej pary.
// vilda_postepy_doroslego.js (P-POSTEPY rata 1) liczy postępy redukcji masy u dorosłego.
// Bez pliku danych pasma znikają, bez silnika BMI znikają klasy, bez kryteriów ChPL znika
// punkt decyzyjny — w każdym z tych przypadków wynik jest UBOŻSZY, a nie błędny, więc brak
// zależności czytałby się jak regresja produktu.
// vilda_cykle_leczenia.js (P-OTYLOSC-CYKLE rata 4) dzieli punkty leczenia otyłości na cykle — od niego
// trajektoria bierze kursy otyłości (kursyOtylosci). Bez niego moduł trajektorii nie pada, tylko cicho
// wraca do reguły sprzed raty 4 (Zakończenie + przerwa ≥ 3 mies.), więc testy kursów sprawdzałyby starą regułę.
const ZALEZNOSCI = {
  'vilda_growth_prediction_validation.js': ['vilda_spreadsheet_export.js'],
  'vilda_terminarz.js': ['vilda_spreadsheet_export.js'],
  'vilda_sync.js': ['vilda_init.js', 'vilda_epoch_sync.js'],
  'vilda_vault.js': ['vilda_init.js', 'vilda_sync_epoch.js', 'vilda_patient_record_crypto.js', 'vilda_patient_record_history.js'],
  'vilda_realtime.js': ['vilda_init.js'],
  // Patient database UI is a declared dependency of every auth entry point.
  'vilda_auth_ui.js': ['vilda_patients_list.js'],
  // The calculator and main patient history now share the same pure dictionary
  // and frozen-note decoder; emulate their declared browser dependencies.
  'clcr_ui_workflow.js': ['clcr_saved_results.js'],
  'clcr_saved_results.js': ['clcr_ktv_persistence.js', 'clcr_ph_dzm_persistence.js', 'clcr_ca_cit_persistence.js', 'clcr_potassium_index_persistence.js', 'clcr_protein_creatinine_persistence.js', 'clcr_cacr_dzm_persistence.js', 'clcr_magnesium_calcium_persistence.js', 'clcr_phosphorus_creatinine_persistence.js'],
  'inline_kalkulator_klirens_04.js': ['clcr_saved_legacy_calculator.js'],
  'clcr_saved_legacy_calculator.js': ['clcr_ktv_reference_data.js', 'clcr_ktv.js', 'clcr_ktv_persistence.js', 'clcr_ph_dzm_reference_data.js', 'clcr_ph_dzm.js', 'clcr_ph_dzm_persistence.js', 'clcr_ca_cit_reference_data.js', 'clcr_ca_cit.js', 'clcr_ca_cit_persistence.js', 'clcr_potassium_index_data.js', 'clcr_potassium_index.js', 'clcr_potassium_index_persistence.js', 'clcr_protein_creatinine_data.js', 'clcr_protein_creatinine.js', 'clcr_protein_creatinine_persistence.js', 'clcr_magnesium_calcium_data.js', 'clcr_magnesium_calcium.js', 'clcr_phosphorus_creatinine_data.js', 'clcr_phosphorus_creatinine.js', 'clcr_magnesium_calcium_persistence.js', 'clcr_phosphorus_creatinine_persistence.js', 'clcr_cacr_reference_data.js', 'clcr_cacr.js', 'clcr_cacr_dzm_persistence.js', 'clcr_collection_duration.js', 'clcr_mg_dzm_reference_data.js', 'clcr_mg_dzm.js', 'clcr_mg_dzm_persistence.js', 'clcr_po4_dzm_reference_data.js', 'clcr_po4_dzm.js', 'clcr_po4_dzm_persistence.js', 'clcr_sodium_dzm_data.js', 'clcr_sodium_dzm.js', 'clcr_sodium_dzm_persistence.js', 'clcr_potassium_dzm_data.js', 'clcr_potassium_dzm.js', 'clcr_potassium_dzm_persistence.js'],
  'clcr_mg_dzm.js': ['clcr_extended_egfr.js'],
  'vilda_trajectory_analysis.js': ['vilda_werdykt.js', 'vilda_cykle_leczenia.js'],
  'vilda_postepy_doroslego.js': [
    'vilda_bmi.js',
    'obesity_response_criteria.js',
    'vilda_postepy_doroslego_dane.js',
    // P-OTYLOSC-CYKLE rata 4: silnik bierze punkt odniesienia, lek i stan z BIEŻĄCEGO cyklu
    // leczenia. Bez modulu cykli wraca do reguly sprzed raty 4 (pierwsze Wlaczenie w historii,
    // „odstawione" przy jakimkolwiek Zakonczeniu) — po cichu, bez bledu.
    'vilda_cykle_leczenia.js',
  ],
  // Widok sam z siebie nic nie liczy — bez silnika nie ma czego narysowac, wiec jego brak
  // dalby pusty HTML zamiast bledu, czyli znowu cicha zmiane wyniku zamiast glosnej awarii.
  'vilda_postepy_doroslego_ui.js': ['vilda_postepy_doroslego.js'],
  // Modul wydruku sklada dokument z tego, co narysowal widok; bez widoku oddaje pusty napis,
  // czyli znowu cicha zmiane wyniku zamiast glosnej awarii.
  'vilda_postepy_doroslego_wydruk.js': ['vilda_postepy_doroslego_ui.js'],
  // Modul cykli (P-OTYLOSC-CYKLE rata 4, R6) rozpoznaje substancje czynna punktu przez kryteria
  // ChPL. Bez nich kazdy punkt jest „neutralny”, R6 milknie i zmiana leku w cyklu przechodzi
  // bez odmowy — test czytalby sie jak brak regresji, a bylby brakiem wsadu.
  'vilda_cykle_leczenia.js': ['obesity_response_criteria.js'],
  // P-OTYLOSC-WPISY-FUNKCJE: moduł nie ma własnych reguł cykli ani wzoru BMI. Bez cykli odmawia każdego wpisu, bez
  // VildaBmi nie daje tabeli. BMI-SDS wymaga jeszcze tablic (oknoZSilnikiem z silnik-bmi.mjs) — bez nich jest „—”.
  'vilda_otylosc_wpisy.js': ['vilda_bmi.js', 'vilda_cykle_leczenia.js'],
  // P-GH-PUNKTY-API: bez modułu dawki Increlex liczy się bez × 2 (dawka na podanie) — cicho, z flagą
  // bezModuluDawki, więc test bez niego sprawdzałby inną regułę niż produkcja.
  'vilda_gh_punkty.js': ['vilda_gh_dawka_dane.js', 'vilda_gh_dawka.js'],
  // P-GH-DO-KARTY etap 4a (rata 1): VildaGhDawka.zakresProgramu i VildaGhPunkty.podawanaZPunktu (punkt bez znanego
  // preparatu) czytają tabelę VildaGhProgramyDane; bez niej zwracają null — cicho, więc test bez pliku danych sprawdzałby
  // brak zakresu i puste pole dawki zamiast reguły z produkcji (docpro.html i index.html ładują oba pliki).
  'vilda_gh_dawka.js': ['vilda_gh_programy_dane.js'],
  // P-GH-DO-KARTY etap 2 krok 3 (dawki odniesienia): 100% w „% dawki zalecanej” czyta tabela
  // VildaGhProgramyDane.dawkiOdniesienia; bez niej ghRecommendedDose i ghDosePercent zwracają null — cicho,
  // więc test bez pliku danych sprawdzałby brak procentu zamiast reguły z produkcji (strony ładują oba pliki).
  'gh_therapy_segments.js': ['vilda_gh_programy_dane.js'],
  // P-GH-DO-KARTY etap 3: model bloku „Dawka i wydanie leku” czyta dane programów, dawek, opakowań i dat; bez któregoś
  // z nich gotowy() zwraca false, a blok się nie pokazuje — test bez tych plików sprawdzałby pusty blok, nie obliczenia.
  'vilda_gh_wydanie.js': ['vilda_gh_opakowania_dane.js', 'vilda_gh_opakowania.js', 'vilda_gh_dawka_dane.js', 'vilda_gh_dawka.js',
    'vilda_gh_programy_dane.js'],
  // P-GH-DO-KARTY etap 4c (P-GH-WSKAZNIKI): wskaźniki punktów GH biorą tempo z VildaTempoWzrastania.odcinek, a kursy
  // z VildaTrajectoryAnalysis.ghKursy; bez nich wiersze są bez tempa i w jednym kursie — cicho, więc test bez tych
  // plików sprawdzałby uboższy wynik zamiast reguły z produkcji.
  'vilda_gh_wskazniki.js': ['vilda_tempo_wzrastania.js', 'vilda_trajectory_analysis.js'],
  // P-SPOZYCIE-MIESIAC: z kilku pomiarów z jednego miesiąca wieku liczy się najpóźniejszy. Wybiera go
  // VildaEstimatedIntake.rowsForCalculation, a dni porównuje VildaTempoWzrastania.porownaj. Ocena ryzyka, model wejścia
  // karty i plan diety bez tej funkcji biorą ostatni wiersz tabeli, czyli masę z poprzedniej wizyty — cicho, więc test
  // bez tych plików sprawdzałby dawny błąd zamiast reguły z produkcji (strony ładują je wszystkie).
  'vilda_estimated_intake.js': ['vilda_tempo_wzrastania.js'],
  'vilda_estimated_intake_input_model.js': ['vilda_estimated_intake.js'],
  'vilda_anorexia_risk.js': ['vilda_estimated_intake.js'],
  'vilda_diet_plan_ui.js': ['vilda_estimated_intake.js'],
};

// Zaleznosci sa PRZECHODNIE i wykonywane RAZ na dane okno.
//
// Do 2026-09-20 petla wolala `wykonaj(dep)` zamiast rekurencji, wiec zaleznosc zaleznosci
// nie ladowala sie wcale: widok postepow dostawal silnik bez pliku danych pasm i bez
// kryteriow ChPL, i rysowal wykres bez pasm i bez punktu oceny — cicho, bez bledu.
// Dedup po `wykonane` jest tu konieczny, a nie kosmetyczny: ponowne wykonanie pliku
// wyzerowaloby stan ustawiony po jego zaladowaniu (np. VildaBmi.ustawDane).
const wykonane = new WeakMap();

export function loadBrowserScript(relativePath, browserGlobal = {}) {
  if (!wykonane.has(browserGlobal)) wykonane.set(browserGlobal, new Set());
  const juz = wykonane.get(browserGlobal);
  if (juz.has(relativePath)) return browserGlobal;
  juz.add(relativePath);
  for (const dep of ZALEZNOSCI[relativePath] || []) {
    loadBrowserScript(dep, browserGlobal);
  }
  return wykonaj(relativePath, browserGlobal);
}

function wykonaj(relativePath, browserGlobal) {
  const absolutePath = path.join(repositoryRoot, relativePath);
  const source = fs.readFileSync(absolutePath, 'utf8');
  const execute = new Function('window', 'globalThis', source);
  execute(browserGlobal, browserGlobal);
  if (relativePath === 'vilda_cykle_leczenia.js' && browserGlobal.document) dolaczTabeleWpisow(browserGlobal);
  return browserGlobal;
}

// Widok „Wpisy” (VildaDziennikOtylosciUI) bierze liczby z vilda_otylosc_wpisy.js i bez niego pokazuje błąd zamiast listy.
// Dotyczy tylko okien z dokumentem. Tabela dostaje własny VildaBmi: w oknie testu go nie przybywa, bo inne moduły liczą
// z nim albo bez niego i test sprawdzałby wtedy co innego niż dotąd.
function dolaczTabeleWpisow(browserGlobal) {
  if (browserGlobal.VildaOtyloscWpisy) return;
  const bmi = loadBrowserScript('vilda_bmi.js', {}).VildaBmi;
  const okno = Object.create(browserGlobal, { VildaBmi: { value: bmi }, VildaOtyloscWpisy: { value: undefined, writable: true } });
  wykonaj('vilda_otylosc_wpisy.js', okno);
  browserGlobal.VildaOtyloscWpisy = okno.VildaOtyloscWpisy;
}
