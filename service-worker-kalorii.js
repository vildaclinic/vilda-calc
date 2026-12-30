/*
 * wagaiwzrost.pl — service worker PWA
 *
 * Priorytety tej wersji:
 * 1) aplikacja ma otwierać się natychmiast z cache,
 * 2) aktualizacja ma odświeżać w tle dokumenty HTML i zasoby bez ?v=; zasoby z ?v= są niezmienne
 *    (P-SW rata 1 — patrz isImmutableVersionedRequest),
 * 3) nowy SW nadal czeka w stanie "waiting" aż użytkownik kliknie „Przeładuj”,
 * 4) unikamy oddawania nawigacji odpowiedzi oznaczonych jako redirected,
 *    co ogranicza ryzyko błędu WebKit/Chrome:
 *    "Response served by service worker has redirections".
 *
 * Najważniejsze zmiany względem poprzedniej wersji:
 * - nawigacja używa cache-first + background refresh,
 * - root aplikacji jest kanonizowany do /index.html (nie precache'ujemy '/'),
 * - runtime cache NIE jest wersjonowany, więc CDN-y i inne zasoby runtime
 *   nie znikają przy każdej publikacji nowej wersji,
 * - navigation preload jest wyłączony: tutaj nie daje realnej korzyści,
 *   bo i tak chcemy zwracać HTML z cache natychmiast.
 */

const SW_VERSION = '1.1.948';
const CACHE_PREFIX = 'pwa-kalorii';
const SHELL_CACHE = `${CACHE_PREFIX}-shell-v${SW_VERSION}`;
const RUNTIME_CACHE = `${CACHE_PREFIX}-runtime`;
const ACTIVE_CACHE_NAMES = new Set([SHELL_CACHE, RUNTIME_CACHE]);
const RUNTIME_CACHE_MAX_ENTRIES = 96;
const RUNTIME_CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const RUNTIME_METADATA_CACHE_KEY_PREFIX = '/__vilda_runtime_cache_metadata__/';
const RUNTIME_METADATA_SCHEMA_VERSION = 1;
const ROOT_DOCUMENT = '/index.html';
const SW_FETCH_CACHE_STRATEGY_AUDIT = Object.freeze({
  step: '8O-11e',
  latestValidationStep: '8R-5b',
  latestVaultStep: '8R-5a-vault-with-import-and-merge',
  latestFileExportStep: '8R-4d-file-export-fsa-and-fallback-download',
  latestAuthUiStep: '8R-13-passkey-abort-controller',
  latestAppStep: '8R-13-pro-auto-results-mode',
  latestCryptoStep: '8R-1-vilda-crypto-aes-gcm-pbkdf2',
  latestHotfix: '8Q-4c1a-growth-source-default-olaf',
  latestAudit: '8Q-4b-klirens-quality-audit',
  latestAutosaveRestoreFix: '8Q-4b1-klirens-autosave-restore',
  latestClcrImportPreviewFix: '8Q-4c-klirens-import-preview-restore',
  latestClcrPreserveRestoredValuesFix: '8Q-4c1-klirens-preserve-restored-values',
  latestGrowthDefaultSourceFix: '8Q-4c1a-growth-source-default-olaf',
  latestClcrClosureSmoke: '8Q-4c2-klirens-smoke-closure',
  latestClcrWorkflowUi: '8Q-4d-klirens-progressive-workflow-ui',
  latestReorganizationStep: '8Q-9-estimated-intake-dom-mount',
  readOnly: true,
  navigation: 'cache-first-background-refresh',
  shellAssets: 'cache-first-background-refresh',
  runtime: 'cache-first-background-refresh',
  install: 'required-core-precache-optional-sequential-precache',
  activation: 'runtime-cache-migration-and-prune',
  timeoutPolicy: 'intentional-no-timeout-inside-service-worker-fetch-paths',
  bypassPolicy: 'range-video-videos-presentations',
  offlineUpdateFlowSmoke: 'tools/service_worker_offline_update_flow_smoke.js',
  offlineUpdateFlowSmokeExpected: true,
  versionedShellCacheKeyPolicy: 'precache-and-fetch-use-pathname-plus-search-for-versioned-shell-assets',
  versionedShellCacheKeyFixApplied: true,
  staleCachePruningAuditApplied: true,
  staleCachePruningAuditPolicy: 'audit-activate-prune-scope-and-runtime-cache-growth-risk-without-changing-cache-strategy',
  runtimeCachePruningImplemented: true,
  runtimeCachePruningRecommendedFollowUp: false,
  runtimeCachePruningPolicy: 'ttl-and-max-entry-prune-after-runtime-write-and-on-activate',
  runtimeCacheMaxEntries: RUNTIME_CACHE_MAX_ENTRIES,
  runtimeCacheTtlMs: RUNTIME_CACHE_TTL_MS,
  pwaManifestIconCacheAuditApplied: true,
  pwaManifestStartUrlPolicy: 'root-start-url-normalized-to-index-document',
  pwaManifestScopePolicy: 'root-scope-same-origin',
  pwaManifestShortcutScopeFixApplied: true,
  pwaManifestIconFilesMaterialized: true,
  pwaManifestIconDirectory: '/pwa-icons/',
  pwaManifestIconSource: 'uploaded-pwa-icons.zip',
  pwaLegacyIconsDirectoryUsed: false,
  pwaManifestIconsCached: true,
  pwaManifestMaskableIconCached: true,
  pwaManifestFaviconCacheCovered: true,
  pwaManifestBrowserIconCacheCovered: true,
  semanticsChanged: false,
  // P-SW rata 1 (decyzja właściciela 2026-09-24): klucze z ?v= są NIEZMIENNE — trafienie w cache
  // (shell albo runtime) oddaje zapisaną treść BEZ odświeżania w tle. Dokumenty HTML i klucze bez ?v=
  // zostają przy cache-first + odświeżanie w tle.
  versionedAssets: 'cache-first-immutable-no-background-refresh',
  immutableVersionedKeysApplied: true,
  // P-SW-DOCPRO (2026-09-28): przy wyczerpanym limicie pamięci giną wpisy historyczne, a nie bieżące.
  optionalPrecacheOrder: 'documents-and-current-versions-before-history',
  // P-SW-PRECACHE (decyzja właściciela 2026-09-29): instalacja pobiera tylko wpisy bieżące (historia zostaje
  // w tablicach, ale nie jest pobierana), wpis z ?v= obecny w poprzedniej pamięci powłoki jest kopiowany zamiast
  // pobierany, a historia w starszych pamięciach powłoki jest przycinana przed instalacją.
  precacheInstall: 'current-entries-only-copy-immutable-from-previous-shell-prune-previous-history',
  precacheHistoryInstalled: false
});

// Minimalny shell wymagany do natychmiastowego startu aplikacji z cache.
// Jeśli któregoś z tych plików nie uda się pobrać podczas instalacji nowego SW,
// nowa wersja NIE powinna zastępować starej.
const CORE_SHELL_URLS = [
  ROOT_DOCUMENT,
  '/manifest.json',
  // P-POWLOKA-DOMYSLNA: index.html sends bare visits to app.html#/start, so the shell document is required too.
  '/app.html',
  '/inter-font.css?v=1',
  '/inline_o_aplikacji_00.css?v=2',
  '/o-aplikacji.js?v=1',
  '/inline_kontakt_00.css?v=2',
  '/kontakt.js?v=1',
  '/vilda_clinical_crypto.js?v=1',
  '/vilda_clinical_crypto.js?v=2',
  '/vilda_patient_checkpoint_store.js?v=1',
  '/vilda_patient_checkpoint.js?v=1',
  '/vilda_vault_protocol.js?v=1',
  '/vilda_patient_identity_protocol.js?v=1',
  '/vilda_patient_identity_transport.js?v=1',
  // Wyłącznik awaryjny trwałego cache (kill-switch) — musi być dostępny także offline,
  // by na każdym wejściu zgasić „Opcję A” i posprzątać bazę vilda-cloud-cache.
  '/vilda_cloud_cache_warm.js?v=2',
  '/style.css',
  '/style.css?v=54',
  '/style.css?v=55',
  '/style.css?v=56',
  '/style.css?v=57',
  '/style.css?v=39',
  '/style.css?v=40',
  '/style.css?v=41',
  '/style.css?v=42',
  '/style.css?v=43',
  '/style.css?v=44',
  '/style.css?v=45',
  '/style.css?v=46',
  '/style.css?v=47',
  '/style.css?v=48',
  '/style.css?v=49',
  '/style.css?v=50',
  '/style.css?v=51',
  '/style.css?v=52',
  '/style.css?v=53',
  '/style.css?v=58',
  '/style.css?v=59',
  '/style.css?v=60',
  '/style.css?v=61',
  '/style.css?v=62',
  '/style.css?v=63',
  '/style.css?v=64',
  '/style.css?v=65',
  '/style.css?v=66',
  '/style.css?v=67',
  '/style.css?v=68',
  '/style.css?v=69',
  '/style.css?v=70',
  '/style.css?v=71',
  '/style.css?v=72',
  '/style.css?v=73',
  '/style.css?v=74',
  '/style.css?v=75',
  '/style.css?v=76',
  '/style.css?v=77',
  '/style.css?v=78',
  '/style.css?v=79',
  '/style.css?v=80',
  '/style.css?v=81',
  '/style.css?v=82',
  '/style.css?v=83',
  '/style.css?v=84',
  '/style.css?v=85',
  '/style.css?v=86',
  '/style.css?v=87',
  '/style.css?v=88',
  '/style.css?v=89',
  '/style.css?v=90',
  '/style.css?v=91',
  '/style.css?v=92',
  '/style.css?v=93',
  '/style.css?v=94',
  '/style.css?v=95',
  '/style.css?v=96',
  '/style.css?v=97',
  '/style.css?v=98',
  '/style.css?v=99',
  '/style.css?v=100',
  '/style.css?v=101',
  '/style.css?v=102',
  '/style.css?v=103',
  '/lab_clinical_panels.js?v=141',
  '/lab_clinical_panels.js?v=143',
  '/lab_clinical_panels.js?v=144',
  // DEFER-P1c: bloki inline wyniesione do plików defer (39 szt.)
  '/inline_docpro_00.js?v=1',
  '/inline_docpro_03.js?v=1',
  '/inline_docpro_05.js?v=1',
  '/inline_docpro_06.js?v=1',
  '/inline_index_00.js?v=1',
  '/inline_index_01.js?v=1',
  '/inline_index_02.js?v=1',
  '/inline_index_02.js?v=2',
  '/inline_index_02.js?v=3',
  '/inline_index_03.js?v=1',
  '/inline_index_03.js?v=2',
  '/inline_index_03.js?v=3',
  '/inline_index_03.js?v=4',
  '/inline_index_04.js?v=1',
  '/inline_index_04.js?v=2',
  '/inline_index_04.js?v=3',
  '/inline_index_04.js?v=4',
  '/inline_index_04.js?v=5',
  '/inline_index_04.js?v=6',
  '/inline_index_04.js?v=7',
  '/inline_index_04.js?v=8',
  '/inline_index_04.js?v=9',
  '/inline_index_04.js?v=10',
  '/inline_index_04.js?v=11',
  '/inline_index_04.js?v=12',
  '/inline_index_04.js?v=13',
  '/inline_index_04.js?v=14',
  '/inline_index_04.js?v=15',
  '/inline_index_04.js?v=16',
  '/inline_index_04.js?v=17',
  '/inline_index_04.js?v=18',
  '/inline_index_04.js?v=19',
  '/inline_index_04.js?v=20',
  '/inline_index_04.js?v=21',
  '/inline_index_04.js?v=22',
  '/inline_index_04.js?v=23',
  '/inline_index_05.js?v=1',
  '/inline_index_07.js?v=1',
  '/inline_index_08.js?v=1',
  '/inline_index_09.js?v=1',
  '/inline_index_10.js?v=1',
  '/inline_kalkulator_klirens_00.js?v=1',
  '/inline_kalkulator_klirens_01.js?v=1',
  '/clcr_clinical_safety.js?v=3',
  '/clcr_clinical_safety.js?v=4',
  '/clcr_clinical_safety.js?v=5',
  '/clcr_clinical_safety.js?v=6',
  '/clcr_clinical_safety.js?v=7',
  '/clcr_clinical_safety.js?v=8',
  '/clcr_clinical_safety.js?v=9',
  '/clcr_clinical_safety.js?v=10',
  '/clcr_clinical_safety.js?v=11',
  '/clcr_clinical_safety.js?v=12',
  '/clcr_clinical_safety.js?v=13',
  '/clcr_clinical_safety.js?v=14',
  '/clcr_stone_safety.js?v=1',
  '/clcr_dialysis_safety.js?v=1',
  '/clcr_dialysis_safety.js?v=2',
  '/clcr_extended_egfr.js?v=1',
  '/clcr_calculation_assumptions.js?v=1',
  '/clcr_calculation_assumptions.js?v=2',
  '/clcr_measured_clearance_reference_data.js?v=1',
  '/clcr_measured_clearance_reference.js?v=1',
  '/clcr_acr_reference_data.js?v=1',
  '/clcr_acr.js?v=1',
  '/clcr_acr_ui.js?v=1',
  '/clcr_acr_ui.js?v=2',
  '/clcr_acr_ui.css?v=1',
  '/clcr_pcr_reference_data.js?v=1',
  '/clcr_pcr.js?v=1',
  '/clcr_pcr_ui.js?v=1',
  '/clcr_pcr_ui.css?v=1',
  '/clcr_cacr_reference_data.js?v=1',
  '/clcr_cacr_reference_data.js?v=2',
  '/clcr_cacr.js?v=1',
  '/clcr_cacr.js?v=2',
  '/clcr_cacr_ui.js?v=1',
  '/clcr_cacr_ui.js?v=2',
  '/clcr_cacr_ui.css?v=1',
  '/clcr_cacr_ui.css?v=2',
  '/clcr_cacr_dzm_ui.css?v=1',
  '/clcr_cacr_dzm_ui.js?v=1',
  '/clcr_cacr_dzm_persistence.js?v=1',
  '/clcr_magnesium_calcium_data.js?v=1',
  '/clcr_phosphorus_creatinine_data.js?v=1',
  '/clcr_protein_creatinine_data.js?v=1',
  '/clcr_potassium_index_data.js?v=1',
  '/clcr_serum_anion_gap_data.js?v=1',
  '/clcr_magnesium_calcium.js?v=1',
  '/clcr_phosphorus_creatinine.js?v=1',
  '/clcr_protein_creatinine.js?v=1',
  '/clcr_potassium_index.js?v=1',
  '/clcr_serum_anion_gap.js?v=1',
  '/clcr_magnesium_calcium_ui.js?v=1',
  '/clcr_phosphorus_creatinine_ui.js?v=1',
  '/clcr_protein_creatinine_ui.js?v=1',
  '/clcr_potassium_index_ui.js?v=1',
  '/clcr_serum_anion_gap_ui.js?v=1',
  '/clcr_magnesium_calcium_ui.css?v=1',
  '/clcr_phosphorus_creatinine_ui.css?v=1',
  '/clcr_protein_creatinine_ui.css?v=1',
  '/clcr_potassium_index_ui.css?v=1',
  '/clcr_serum_anion_gap_ui.css?v=1',
  '/clcr_magnesium_calcium_persistence.js?v=1',
  '/clcr_phosphorus_creatinine_persistence.js?v=1',
  '/clcr_protein_creatinine_persistence.js?v=1',
  '/clcr_potassium_index_persistence.js?v=1',
  '/clcr_serum_anion_gap_persistence.js?v=1',
  '/clcr_oxcr_reference_data.js?v=1',
  '/clcr_oxcr.js?v=1',
  '/clcr_oxcr_ui.js?v=1',
  '/clcr_oxcr_ui.css?v=1',
  '/clcr_oxcr_persistence.js?v=1',
  '/clcr_citcr_reference_data.js?v=1',
  '/clcr_citcr.js?v=1',
  '/clcr_citcr_ui.js?v=1',
  '/clcr_citcr_ui.css?v=1',
  '/clcr_citcr_persistence.js?v=1',
  '/clcr_fena_reference_data.js?v=1',
  '/clcr_fena.js?v=1',
  '/clcr_fena_ui.js?v=1',
  '/clcr_fena_ui.css?v=1',
  '/clcr_fena_persistence.js?v=1',
  '/clcr_fek_reference_data.js?v=1',
  '/clcr_fek.js?v=1',
  '/clcr_fek_ui.js?v=1',
  '/clcr_fek_ui.css?v=1',
  '/clcr_fek_persistence.js?v=1',
  '/clcr_fecl_reference_data.js?v=1',
  '/clcr_fecl.js?v=1',
  '/clcr_fecl_ui.js?v=1',
  '/clcr_fecl_ui.css?v=1',
  '/clcr_fecl_persistence.js?v=1',
  '/clcr_fehco3_reference_data.js?v=1',
  '/clcr_fehco3.js?v=1',
  '/clcr_fehco3_ui.js?v=1',
  '/clcr_fehco3_ui.css?v=1',
  '/clcr_fehco3_persistence.js?v=1',
  '/clcr_uag_reference_data.js?v=1',
  '/clcr_uag.js?v=1',
  '/clcr_uag_ui.js?v=1',
  '/clcr_uag_ui.js?v=2',
  '/clcr_uag_ui.css?v=1',
  '/clcr_uag_persistence.js?v=1',
  '/clcr_tmp_gfr_reference_data.js?v=1',
  '/clcr_tmp_gfr.js?v=1',
  '/clcr_tmp_gfr_ui.js?v=1',
  '/clcr_tmp_gfr_ui.js?v=2',
  '/clcr_tmp_gfr_ui.css?v=1',
  '/clcr_tmp_gfr_persistence.js?v=1',
  '/clcr_tmp_gfr_history.js?v=1',
  '/clcr_ph_reference_data.js?v=1',
  '/clcr_ph.js?v=1',
  '/clcr_ph_ui.js?v=1',
  '/clcr_ph_ui.css?v=1',
  '/clcr_ph_persistence.js?v=1',
  '/clcr_ph_dzm_reference_data.js?v=1',
  '/clcr_ph_dzm.js?v=1',
  '/clcr_ph_dzm_ui.js?v=1',
  '/clcr_ph_dzm_ui.css?v=1',
  '/clcr_ph_dzm_persistence.js?v=1',
  '/clcr_ktv_reference_data.js?v=1',
  '/clcr_ktv.js?v=1',
  '/clcr_ktv_ui.js?v=1',
  '/clcr_ktv_ui.css?v=1',
  '/clcr_ktv_persistence.js?v=1',
  '/clcr_ua_reference_data.js?v=1',
  '/clcr_ua.js?v=1',
  '/clcr_ua.js?v=2',
  '/clcr_ua_ui.js?v=1',
  '/clcr_ua_ui.js?v=2',
  '/clcr_ua_ui.css?v=1',
  '/clcr_ua_persistence.js?v=1',
  '/clcr_ca_dzm_reference_data.js?v=1',
  '/clcr_ca_dzm.js?v=1',
  '/clcr_ca_dzm.js?v=2',
  '/clcr_ca_dzm_ui.js?v=1',
  '/clcr_ca_dzm_ui.js?v=2',
  '/clcr_ca_dzm_ui.css?v=1',
  '/clcr_ca_dzm_persistence.js?v=1',
  '/clcr_collection_duration.js?v=1',
  '/clcr_collection_duration.js?v=2',
  '/clcr_collection_duration.js?v=3',
  '/clcr_collection_duration.js?v=4',
  '/clcr_collection_duration.js?v=5',
  '/clcr_collection_duration.js?v=6',
  '/clcr_collection_duration.js?v=7',
  '/clcr_collection_duration.css?v=1',
  '/clcr_mg_dzm_reference_data.js?v=1',
  '/clcr_mg_dzm.js?v=1',
  '/clcr_mg_dzm_ui.js?v=1',
  '/clcr_mg_dzm_ui.css?v=1',
  '/clcr_mg_dzm_persistence.js?v=1',
  '/clcr_po4_dzm_reference_data.js?v=1',
  '/clcr_po4_dzm.js?v=1',
  '/clcr_po4_dzm_ui.js?v=1',
  '/clcr_po4_dzm_ui.css?v=1',
  '/clcr_po4_dzm_persistence.js?v=1',
  '/clcr_protein_dzm_data.js?v=1',
  '/clcr_protein_dzm.js?v=1',
  '/clcr_protein_dzm_ui.js?v=1',
  '/clcr_protein_dzm.css?v=1',
  '/clcr_protein_dzm_persistence.js?v=1',
  '/clcr_ox_dzm_reference_data.js?v=1',
  '/clcr_cit_dzm_reference_data.js?v=1',
  '/clcr_ox_dzm.js?v=1',
  '/clcr_cit_dzm.js?v=1',
  '/clcr_ox_dzm_ui.js?v=1',
  '/clcr_cit_dzm_ui.js?v=1',
  '/clcr_ox_dzm_persistence.js?v=1',
  '/clcr_cit_dzm_persistence.js?v=1',
  '/clcr_ox_dzm.css?v=1',
  '/clcr_cit_dzm.css?v=1',
  '/clcr_ca_cit_reference_data.js?v=1',
  '/clcr_ca_cit.js?v=1',
  '/clcr_ca_cit_ui.js?v=1',
  '/clcr_ca_cit_persistence.js?v=1',
  '/clcr_ca_cit.css?v=1',
  '/clcr_sodium_dzm_data.js?v=1',
  '/clcr_sodium_dzm.js?v=1',
  '/clcr_sodium_dzm_ui.js?v=1',
  '/clcr_sodium_dzm.css?v=1',
  '/clcr_sodium_dzm_persistence.js?v=1',
  '/clcr_potassium_dzm_data.js?v=1',
  '/clcr_potassium_dzm.js?v=1',
  '/clcr_potassium_dzm_ui.js?v=1',
  '/clcr_potassium_dzm.css?v=1',
  '/clcr_potassium_dzm_persistence.js?v=1',
  '/clcr_urate_creatinine_data.js?v=1',
  '/clcr_urate_creatinine.js?v=1',
  '/clcr_urate_creatinine_ui.js?v=1',
  '/clcr_urate_creatinine.css?v=1',
  '/clcr_urate_creatinine_persistence.js?v=1',
  '/clcr_notes_view.js?v=1',
  '/clcr_notes_view.js?v=2',
  '/clcr_notes_view.js?v=3',
  '/clcr_notes_view.js?v=4',
  '/clcr_notes_view.js?v=5',
  '/clcr_notes_view.js?v=6',
  '/clcr_notes_view.js?v=7',
  '/clcr_notes_view.js?v=8',
  '/clcr_notes_view.js?v=9',
  '/clcr_notes_view.js?v=10',
  '/clcr_notes_view.js?v=11',
  '/clcr_notes_view.css?v=1',
  '/clcr_result_reference_data.js?v=1',
  '/clcr_result_reference_data.js?v=2',
  '/clcr_result_reference_data.js?v=3',
  '/clcr_result_reference_data.js?v=4',
  '/clcr_result_reference_data.js?v=5',
  '/clcr_result_reference_data.js?v=6',
  '/clcr_result_reference_data.js?v=7',
  '/clcr_result_presentation.js?v=1',
  '/clcr_result_presentation.js?v=2',
  '/clcr_result_presentation.js?v=3',
  '/clcr_result_presentation.js?v=4',
  '/clcr_result_presentation.js?v=5',
  '/clcr_result_presentation.js?v=6',
  '/clcr_result_presentation.js?v=7',
  '/clcr_result_presentation.js?v=8',
  '/inline_kalkulator_klirens_02.js?v=1',
  '/inline_kalkulator_klirens_02.js?v=4',
  '/inline_kalkulator_klirens_02.js?v=5',
  '/inline_kalkulator_klirens_02.js?v=6',
  '/inline_kalkulator_klirens_02.js?v=7',
  '/inline_kalkulator_klirens_02.js?v=8',
  '/inline_kalkulator_klirens_02.js?v=9',
  '/inline_kalkulator_klirens_02.js?v=10',
  '/inline_kalkulator_klirens_02.js?v=11',
  '/inline_kalkulator_klirens_02.js?v=12',
  '/inline_kalkulator_klirens_02.js?v=13',
  '/inline_kalkulator_klirens_02.js?v=14',
  '/inline_kalkulator_klirens_02.js?v=15',
  '/inline_kalkulator_klirens_02.js?v=16',
  '/inline_kalkulator_klirens_02.js?v=17',
  '/inline_kalkulator_klirens_02.js?v=18',
  '/inline_kalkulator_klirens_02.js?v=19',
  '/inline_kalkulator_klirens_02.js?v=20',
  '/inline_kalkulator_klirens_02.js?v=21',
  '/inline_kalkulator_klirens_02.js?v=22',
  '/inline_kalkulator_klirens_02.js?v=23',
  '/inline_kalkulator_klirens_02.js?v=24',
  '/inline_kalkulator_klirens_02.js?v=25',
  '/inline_kalkulator_klirens_02.js?v=26',
  '/inline_kalkulator_klirens_02.js?v=27',
  '/inline_kalkulator_klirens_02.js?v=28',
  '/inline_kalkulator_klirens_02.js?v=29',
  '/inline_kalkulator_klirens_02.js?v=30',
  '/inline_kalkulator_klirens_02.js?v=31',
  '/inline_kalkulator_klirens_02.js?v=32',
  '/inline_kalkulator_klirens_02.js?v=33',
  '/inline_kalkulator_klirens_02.js?v=34',
  '/inline_kalkulator_klirens_02.js?v=35',
  '/inline_kalkulator_klirens_02.js?v=36',
  '/inline_kalkulator_klirens_02.js?v=37',
  '/inline_kalkulator_klirens_02.js?v=38',
  '/inline_kalkulator_klirens_02.js?v=39',
  '/inline_kalkulator_klirens_02.js?v=40',
  '/inline_kalkulator_klirens_02.js?v=41',
  '/inline_kalkulator_klirens_02.js?v=42',
  '/inline_kalkulator_klirens_03.js?v=1',
  '/inline_kalkulator_klirens_04.js?v=1',
  '/inline_kalkulator_klirens_04.js?v=4',
  '/inline_kalkulator_klirens_04.js?v=5',
  '/inline_kalkulator_klirens_04.js?v=6',
  '/inline_kalkulator_klirens_04.js?v=7',
  '/inline_kalkulator_klirens_04.js?v=8',
  '/inline_kalkulator_klirens_04.js?v=9',
  '/inline_kalkulator_klirens_04.js?v=10',
  '/inline_kalkulator_klirens_04.js?v=11',
  '/inline_kalkulator_klirens_04.js?v=12',
  '/inline_kalkulator_klirens_04.js?v=13',
  '/inline_kalkulator_klirens_04.js?v=14',
  '/inline_kalkulator_klirens_04.js?v=15',
  '/inline_kalkulator_klirens_04.js?v=16',
  '/inline_kalkulator_klirens_04.js?v=17',
  '/inline_kalkulator_klirens_04.js?v=18',
  '/inline_kalkulator_klirens_04.js?v=19',
  '/inline_kalkulator_klirens_04.js?v=20',
  '/inline_kalkulator_klirens_04.js?v=21',
  '/inline_kalkulator_klirens_04.js?v=22',
  '/inline_kalkulator_klirens_04.js?v=23',
  '/inline_kalkulator_klirens_04.js?v=24',
  '/inline_kalkulator_klirens_04.js?v=25',
  '/inline_kalkulator_klirens_04.js?v=26',
  '/inline_kalkulator_klirens_04.js?v=27',
  '/inline_kalkulator_klirens_04.js?v=28',
  '/inline_kalkulator_klirens_04.js?v=29',
  '/inline_kalkulator_klirens_04.js?v=30',
  '/inline_kalkulator_klirens_04.js?v=31',
  '/inline_kalkulator_klirens_04.js?v=32',
  '/inline_kalkulator_klirens_04.js?v=33',
  '/inline_kalkulator_klirens_04.js?v=34',
  '/inline_kalkulator_klirens_04.js?v=35',
  '/inline_kalkulator_klirens_04.js?v=36',
  '/inline_kalkulator_klirens_04.js?v=37',
  '/inline_kalkulator_klirens_04.js?v=38',
  '/inline_kalkulator_klirens_04.js?v=39',
  '/inline_kalkulator_klirens_04.js?v=40',
  '/inline_kalkulator_klirens_04.js?v=41',
  '/inline_kalkulator_klirens_04.js?v=42',
  '/inline_kalkulator_klirens_04.js?v=43',
  '/inline_kalkulator_klirens_04.js?v=44',
  '/inline_kalkulator_klirens_04.js?v=45',
  '/inline_kalkulator_klirens_04.js?v=46',
  '/inline_kalkulator_klirens_04.js?v=47',
  '/inline_kalkulator_klirens_04.js?v=48',
  '/inline_kalkulator_klirens_04.js?v=49',
  '/inline_kalkulator_klirens_04.js?v=50',
  '/inline_kalkulator_klirens_05.js?v=1',
  '/inline_kalkulator_klirens_06.js?v=1',
  '/inline_kalkulator_klirens_07.js?v=1',
  '/inline_kalkulator_klirens_07.js?v=2',
  '/inline_kalkulator_klirens_07.js?v=3',
  '/inline_kalkulator_klirens_07.js?v=4',
  '/inline_kalkulator_klirens_07.js?v=5',
  '/inline_kalkulator_klirens_07.js?v=6',
  '/inline_kalkulator_klirens_07.js?v=7',
  '/inline_kalkulator_klirens_07.js?v=8',
  '/inline_kalkulator_klirens_07.js?v=9',
  '/inline_kalkulator_klirens_07.js?v=10',
  '/inline_kalkulator_klirens_07.js?v=11',
  '/inline_kalkulator_klirens_07.js?v=12',
  '/inline_kalkulator_klirens_07.js?v=13',
  '/inline_kalkulator_klirens_07.js?v=14',
  '/inline_kalkulator_klirens_07.js?v=15',
  '/inline_kalkulator_klirens_07.js?v=16',
  '/inline_kalkulator_klirens_07.js?v=17',
  '/inline_kalkulator_klirens_07.js?v=18',
  '/inline_kalkulator_klirens_07.js?v=19',
  '/inline_kalkulator_klirens_07.js?v=20',
  '/inline_kalkulator_klirens_07.js?v=21',
  '/inline_kalkulator_klirens_07.js?v=22',
  '/inline_kalkulator_klirens_07.js?v=23',
  '/inline_kalkulator_klirens_07.js?v=24',
  '/inline_kalkulator_klirens_07.js?v=25',
  '/inline_kalkulator_klirens_07.js?v=26',
  '/inline_kalkulator_klirens_07.js?v=27',
  '/inline_kalkulator_klirens_07.js?v=28',
  '/inline_kalkulator_klirens_07.js?v=29',
  '/inline_kalkulator_klirens_07.js?v=30',
  '/inline_kalkulator_klirens_07.js?v=31',
  '/inline_kalkulator_klirens_07.js?v=32',
  '/inline_kalkulator_klirens_07.js?v=33',
  '/inline_kalkulator_klirens_07.js?v=34',
  '/inline_kalkulator_klirens_07.js?v=35',
  '/inline_kalkulator_klirens_07.js?v=36',
  '/inline_kalkulator_klirens_07.js?v=37',
  '/inline_kalkulator_klirens_07.js?v=38',
  '/inline_kalkulator_klirens_07.js?v=39',
  '/inline_kalkulator_klirens_07.js?v=40',
  '/inline_kalkulator_klirens_07.js?v=41',
  '/inline_kalkulator_klirens_07.js?v=42',
  '/inline_kalkulator_klirens_07.js?v=43',
  '/inline_kalkulator_klirens_08.js?v=1',
  '/inline_kalkulator_klirens_09.js?v=1',
  '/clcr_ui_workflow.css?v=1',
  '/clcr_ui_workflow.css?v=2',
  '/clcr_ui_workflow.css?v=3',
  '/clcr_ui_workflow.css?v=4',
  '/clcr_ui_workflow.css?v=5',
  '/clcr_ui_workflow.css?v=6',
  '/clcr_ui_workflow.css?v=7',
  '/clcr_ui_workflow.css?v=8',
  '/clcr_ui_workflow.css?v=9',
  '/clcr_ui_workflow.css?v=10',
  '/clcr_ui_workflow.css?v=11',
  '/clcr_ui_workflow.css?v=12',
  '/clcr_ui_workflow.css?v=13',
  '/clcr_ui_workflow.css?v=14',
  '/clcr_ui_workflow.css?v=15',
  '/clcr_ui_workflow.css?v=16',
  '/clcr_ui_workflow.css?v=17',
  '/clcr_ui_workflow.css?v=18',
  '/clcr_ui_workflow.css?v=19',
  '/clcr_ui_workflow.css?v=20',
  '/clcr_ui_workflow.js?v=1',
  '/clcr_ui_workflow.js?v=2',
  '/clcr_ui_workflow.js?v=3',
  '/clcr_ui_workflow.js?v=4',
  '/clcr_ui_workflow.js?v=5',
  '/clcr_ui_workflow.js?v=6',
  '/clcr_ui_workflow.js?v=7',
  '/clcr_ui_workflow.js?v=8',
  '/clcr_ui_workflow.js?v=9',
  '/clcr_ui_workflow.js?v=10',
  '/clcr_ui_workflow.js?v=11',
  '/clcr_ui_workflow.js?v=12',
  '/clcr_ui_workflow.js?v=13',
  '/clcr_ui_workflow.js?v=14',
  '/clcr_ui_workflow.js?v=15',
  '/clcr_ui_workflow.js?v=16',
  '/clcr_ui_workflow.js?v=17',
  '/clcr_ui_workflow.js?v=18',
  '/clcr_ui_workflow.js?v=19',
  '/clcr_ui_workflow.js?v=20',
  '/clcr_ui_workflow.js?v=21',
  '/clcr_ui_workflow.js?v=22',
  '/clcr_ui_workflow.js?v=23',
  '/clcr_ui_workflow.js?v=24',
  '/clcr_ui_workflow.js?v=25',
  '/clcr_ui_workflow.js?v=26',
  '/clcr_ui_workflow.js?v=27',
  '/clcr_ui_workflow.js?v=28',
  '/clcr_ui_workflow.js?v=29',
  '/clcr_ui_workflow.js?v=30',
  '/clcr_ui_workflow.js?v=31',
  '/clcr_ui_workflow.js?v=32',
  '/clcr_ui_workflow.js?v=33',
  '/clcr_ui_workflow.js?v=34',
  '/clcr_ui_workflow.js?v=35',
  '/clcr_ui_workflow.js?v=36',
  '/clcr_ui_workflow.js?v=37',
  '/clcr_ui_workflow.js?v=38',
  '/clcr_ui_workflow.js?v=39',
  '/clcr_ui_workflow.js?v=40',
  '/clcr_ui_workflow.js?v=41',
  '/clcr_ui_workflow.js?v=42',
  '/clcr_ui_workflow.js?v=43',
  '/clcr_ui_workflow.js?v=44',
  '/clcr_ui_workflow.js?v=45',
  '/clcr_ui_workflow.js?v=46',
  '/clcr_ui_workflow.js?v=47',
  '/clcr_ui_workflow.js?v=48',
  '/clcr_ui_workflow.js?v=49',
  '/clcr_ui_workflow.js?v=50',
  '/clcr_ui_workflow.js?v=51',
  '/clcr_ui_workflow.js?v=52',
  '/clcr_ui_workflow.js?v=53',
  '/clcr_record_resources.js?v=1',
  '/clcr_record_resources.js?v=2',
  '/clcr_record_resources.js?v=3',
  '/clcr_record_resources.js?v=4',
  '/clcr_record_resources.js?v=5',
  '/clcr_record_resources.js?v=6',
  '/clcr_record_resources.js?v=7',
  '/clcr_record_resources.js?v=8',
  '/clcr_record_resources.js?v=9',
  '/clcr_record_resources.js?v=10',
  '/clcr_record_resources.js?v=11',
  '/clcr_record_resources.js?v=12',
  '/clcr_record_resources.js?v=13',
  '/clcr_record_resources.js?v=14',
  '/clcr_record_resources.js?v=15',
  '/clcr_record_resources.js?v=16',
  '/clcr_record_resources.js?v=17',
  '/clcr_record_resources.js?v=18',
  '/clcr_record_resources.js?v=19',
  '/clcr_record_resources.js?v=20',
  '/clcr_record_resources.js?v=21',
  '/clcr_record_resources.js?v=22',
  '/clcr_record_resources.js?v=23',
  '/clcr_record_resources.js?v=24',
  '/clcr_record_resources.js?v=25',
  '/clcr_record_resources.js?v=26',
  '/clcr_record_resources.js?v=27',
  '/clcr_record_resources.js?v=28',
  '/clcr_record_resources.js?v=29',
  '/clcr_record_resources.js?v=30',
  '/clcr_record_resources.js?v=31',
  '/clcr_saved_calculation.js?v=1',
  '/clcr_saved_calculation.js?v=2',
  '/clcr_saved_calculation.js?v=3',
  '/clcr_saved_calculation.js?v=4',
  '/clcr_saved_calculation.js?v=5',
  '/clcr_saved_calculation.js?v=6',
  '/clcr_saved_calculation.js?v=7',
  '/clcr_saved_calculation.js?v=8',
  '/clcr_saved_calculation.js?v=9',
  '/clcr_saved_calculation.js?v=10',
  '/clcr_saved_calculation.js?v=11',
  '/clcr_saved_calculation.js?v=12',
  '/clcr_saved_calculation.js?v=13',
  '/clcr_saved_calculation.js?v=14',
  '/clcr_saved_calculation.js?v=15',
  '/clcr_saved_calculation.js?v=16',
  '/clcr_saved_calculation.js?v=17',
  '/clcr_saved_calculation.js?v=18',
  '/clcr_saved_calculation.js?v=19',
  '/clcr_saved_calculation.js?v=20',
  '/clcr_saved_calculation.js?v=21',
  '/clcr_saved_calculation.js?v=22',
  '/clcr_saved_calculation.js?v=23',
  '/clcr_saved_legacy_calculator.js?v=1',
  '/clcr_saved_legacy_calculator.js?v=2',
  '/clcr_saved_legacy_calculator.js?v=3',
  '/clcr_saved_legacy_calculator.js?v=4',
  '/clcr_saved_legacy_calculator.js?v=5',
  '/clcr_saved_legacy_calculator.js?v=6',
  '/clcr_saved_legacy_calculator.js?v=7',
  '/clcr_saved_legacy_calculator.js?v=8',
  '/clcr_saved_legacy_calculator.js?v=9',
  '/clcr_saved_legacy_calculator.js?v=10',
  '/clcr_saved_legacy_calculator.js?v=11',
  '/clcr_saved_legacy_calculator.js?v=12',
  '/clcr_saved_legacy_calculator.js?v=13',
  '/clcr_saved_legacy_calculator.js?v=14',
  '/clcr_saved_legacy_calculator.js?v=15',
  '/clcr_saved_legacy_calculator.js?v=16',
  '/clcr_saved_legacy_calculator.js?v=17',
  '/clcr_saved_legacy_calculator.js?v=18',
  '/clcr_saved_legacy_calculator.js?v=19',
  '/clcr_saved_legacy_calculator.js?v=20',
  '/clcr_saved_legacy_calculator.js?v=21',
  '/clcr_saved_legacy_calculator.js?v=22',
  '/clcr_saved_legacy_calculator.js?v=23',
  '/clcr_saved_results.js?v=1',
  '/clcr_saved_results.js?v=2',
  '/clcr_saved_results.js?v=3',
  '/clcr_saved_results.js?v=4',
  '/clcr_saved_results.js?v=5',
  '/clcr_saved_results.js?v=6',
  '/clcr_saved_results.js?v=7',
  '/clcr_saved_results.js?v=8',
  '/clcr_saved_results.js?v=9',
  '/clcr_saved_results.js?v=10',
  '/clcr_saved_results.js?v=11',
  '/clcr_saved_results.js?v=12',
  '/clcr_saved_results.js?v=13',
  '/clcr_saved_results.js?v=14',
  '/clcr_saved_results.js?v=15',
  '/clcr_saved_results.js?v=16',
  '/clcr_saved_results.js?v=17',
  '/clcr_saved_results.js?v=18',
  '/clcr_saved_results.js?v=19',
  '/clcr_saved_results.js?v=20',
  '/clcr_saved_results.js?v=21',
  '/clcr_saved_results.js?v=22',
  '/clcr_saved_results.js?v=23',
  '/clcr_saved_results.js?v=24',
  '/clcr_saved_results_view.js?v=1',
  '/clcr_saved_results_view.js?v=2',
  '/clcr_saved_results_view.js?v=3',
  '/clcr_saved_results_view.css?v=1',
  '/clcr_result_details.js?v=1',
  '/clcr_result_details.js?v=2',
  '/clcr_result_details.js?v=3',
  '/clcr_result_details.js?v=4',
  '/clcr_result_details.js?v=5',
  '/clcr_result_details.js?v=6',
  '/clcr_result_details.js?v=7',
  '/clcr_result_details.js?v=8',
  '/clcr_result_details.js?v=9',
  '/clcr_result_details.js?v=10',
  '/clcr_result_details.js?v=11',
  '/clcr_result_details.js?v=12',
  '/clcr_result_details.js?v=13',
  '/clcr_result_details.js?v=14',
  '/clcr_result_details.js?v=15',
  '/clcr_result_details.js?v=16',
  '/clcr_result_details.js?v=17',
  '/clcr_result_details.js?v=18',
  '/clcr_result_details.js?v=19',
  '/clcr_result_details.js?v=20',
  '/clcr_result_details.js?v=21',
  '/clcr_result_details.js?v=22',
  '/clcr_result_details.css?v=1',
  '/clcr_result_details.css?v=2',
  '/inline_notatki_00.js?v=2',
  '/inline_notatki_00.js?v=3',
  '/inline_notatki_00.js?v=4',
  '/inline_notatki_00.js?v=5',
  '/inline_notatki_00.js?v=6',
  '/inline_notatki_00.js?v=7',
  '/inline_notatki_00.js?v=8',
  '/inline_notatki_00.js?v=9',
  '/inline_notatki_00.js?v=10',
  '/inline_notatki_00.js?v=11',
  '/inline_notatki_00.js?v=12',
  '/inline_notatki_00.js?v=13',
  '/inline_subskrypcja_00.js?v=1',
  '/inline_subskrypcja_00.js?v=2',
  '/inline_subskrypcja_00.js?v=3',
  '/inline_subskrypcja_00.js?v=4',
  '/inline_subskrypcja_00.js?v=5',
  '/inline_subskrypcja_01.js?v=1',
  '/inline_ustawienia_00.js?v=1',
  '/inline_ustawienia_01.js?v=1',
  '/inline_ustawienia_02.js?v=1',
  '/inline_ustawienia_02.js?v=2',
  '/inline_ustawienia_03.js?v=1',
  '/inline_ustawienia_04.js?v=2',
  '/inline_ustawienia_04.js?v=3',
  '/inline_ustawienia_04.js?v=4',
  '/inline_ustawienia_04.js?v=5',
  '/inline_ustawienia_04.js?v=6',
  '/inline_ustawienia_04.js?v=7',
  '/inline_ustawienia_04.js?v=8',
  '/inline_ustawienia_04.js?v=9',
  '/inline_ustawienia_04.js?v=10',
  '/inline_ustawienia_04.js?v=11',
  '/inline_ustawienia_04.js?v=12',
  '/inline_ustawienia_04.js?v=13',
  '/inline_ustawienia_04.js?v=14',
  '/inline_ustawienia_04.js?v=15',
  '/inline_ustawienia_04.js?v=16',
  '/inline_ustawienia_04.js?v=17',
  '/inline_ustawienia_04.js?v=18',
  '/inline_ustawienia_04.js?v=19',
  '/inline_ustawienia_04.js?v=20',
  '/inline_ustawienia_04.js?v=21',
  '/inline_ustawienia_04.js?v=22',
  '/inline_ustawienia_04.js?v=23',
  '/inline_ustawienia_04.js?v=24',
  '/inline_ustawienia_04.js?v=25',
  '/inline_ustawienia_04.js?v=26',
  '/inline_ustawienia_04.js?v=27',
  '/inline_ustawienia_04.js?v=28',
  '/inline_ustawienia_04.js?v=29',
  '/jsQR.min.js?v=1',
  '/jszip.min.js?v=1',
  '/xlsx.full.min.js?v=1',
  '/pdfmake.min.js?v=1',
  '/pdfmake_vfs_fonts.js?v=1',
  '/inline_ustawienia_05.js?v=1',
  '/inline_ustawienia_05.js?v=2',
  '/inline_ustawienia_06.js?v=1',
  '/inline_ustawienia_06.js?v=2',
  '/inline_ustawienia_06.js?v=3',
  '/inline_ustawienia_07.js?v=1',
  '/inline_ustawienia_07.js?v=2',
  '/inline_ustawienia_07.js?v=3',
  '/inline_ustawienia_07.js?v=4',
  '/inline_ustawienia_07.js?v=5',
  '/inline_ustawienia_07.js?v=6',
  '/inline_ustawienia_07.js?v=7',
  '/inline_ustawienia_07.js?v=8',
  '/inline_ustawienia_07.js?v=9',
  '/inline_ustawienia_07.js?v=10',
  '/inline_ustawienia_07.js?v=11',
  '/inline_ustawienia_07.js?v=12',

  '/sidebar.css',
  '/vilda_chrome.css',
  '/vilda_chrome.css?v=2',
  '/vilda_chrome.css?v=3',
  '/vilda_chrome.css?v=4',
  '/vilda_chrome.css?v=5',
  '/vilda_chrome.css?v=6',
  '/vilda_chrome.css?v=7',
  '/vilda_chrome.js',
  '/vilda_chrome.js?v=2',
  '/vilda_chrome.js?v=3',
  '/vilda_chrome.js?v=4',
  '/vilda_chrome.js?v=5',
  '/vilda_chrome.js?v=6',
  '/vilda_chrome.js?v=7',
  '/ios26-v2.css',
  '/ios26-v2.css?v=10',
  '/ios26-v2.css?v=13',
  '/ios26-v2.css?v=14',
  '/ios26-v2.css?v=15',
  '/ios26-v2.css?v=16',
  '/ios26-v2.css?v=17',
  '/ios26-v2.css?v=18',
  '/ios26-v2.css?v=19',
  '/ios26-v2.css?v=20',
  '/ios26-v2.css?v=21',
  '/ios26-v2.css?v=22',
  '/ios26-v2.css?v=23',
  '/ios26-v2.css?v=24',
  '/ios26-v2.css?v=25',
  '/ios26-v2.css?v=26',
  '/ios26-v2.css?v=27',
  '/logo_vilda.jpeg',
  '/logo_znak.webp',
  '/lucide.min.js?v=1',
  '/vilda_logger.js',
  '/vilda_logger.js?v=2',
  '/vilda_html.js',
  '/vilda_html.js?v=4',
  '/vilda_html.js?v=5',
  '/vilda_persistence_adapter.js',
  '/vilda_persistence_adapter.js?v=7',
  '/vilda_persistence_adapter.js?v=8',
  '/vilda_persistence_adapter.js?v=9',
  '/vilda_persistence_adapter.js?v=10',
  '/vilda_persistence_adapter.js?v=11',
  '/vilda_persistence_adapter.js?v=12',
  '/vilda_persistence_adapter.js?v=13',
  '/vilda_persistence_adapter.js?v=14',
  '/vilda_persistence_adapter.js?v=15',
  '/vilda_persistence_adapter.js?v=16',
  '/vilda_persistence_adapter.js?v=17',
  '/vilda_persistence_adapter.js?v=18',
  '/vilda_persistence_adapter.js?v=19',
  '/vilda_persistence_adapter.js?v=20',
  '/vilda_persistence_adapter.js?v=21',
  '/vilda_persistence_adapter.js?v=22',
  '/vilda_persistence_adapter.js?v=23',
  '/vilda_persistence_adapter.js?v=24',
  '/vilda_persistence_adapter.js?v=25',
  '/vilda_persistence_adapter.js?v=26',
  '/vilda_persistence_adapter.js?v=27',
  '/vilda_persistence_adapter.js?v=28',
  '/vilda_persistence_adapter.js?v=29',
  '/vilda_persistence_adapter.js?v=30',
  '/vilda_persistence_adapter.js?v=31',
  '/vilda_persistence_adapter.js?v=32',
  '/vilda_persistence_adapter.js?v=33',
  '/vilda_persistence_adapter.js?v=34',
  '/vilda_persistence_adapter.js?v=35',
  '/vilda_persistence_adapter.js?v=36',
  '/vilda_persistence_adapter.js?v=37',
  '/vilda_persistence_adapter.js?v=38',
  '/vilda_persistence_adapter.js?v=39',
  '/vilda_persistence_adapter.js?v=40',
  '/vilda_persistence_adapter.js?v=41',
  '/vilda_persistence_adapter.js?v=42',
  '/vilda_persistence_adapter.js?v=43',
  '/vilda_persistence_adapter.js?v=44',
  '/vilda_persistence_adapter.js?v=45',
  '/vilda_persistence_adapter.js?v=46',
  '/vilda_persistence_adapter.js?v=47',
  '/vilda_persistence_adapter.js?v=48',
  '/vilda_persistence_adapter.js?v=49',
  '/vilda_persistence_adapter.js?v=50',
  '/vilda_persistence_adapter.js?v=51',
  '/vilda_panel_pacjent.js?v=1',
  '/vilda_panel_pacjent.js?v=2',
  '/vilda_panel_pacjent.js?v=3',
  '/vilda_panel_pacjent.js?v=4',
  '/vilda_panel_pacjent.js?v=5',
  '/vilda_panel_pacjent.js?v=6',
  '/vilda_panel_pacjent.js?v=7',
  '/vilda_panel_pacjent.js?v=8',
  '/vilda_init.js',
  '/vilda_init.js?v=4',
  '/vilda_init.js?v=5',
  '/vilda_init.js?v=6',
  '/vilda_crypto.js',
  '/vilda_crypto.js?v=1',
  '/vilda_crypto.js?v=4',
  '/vilda_crypto.js?v=6',
  '/vilda_crypto.js?v=7',
  '/vilda_crypto.js?v=8',
  '/vilda_crypto.js?v=9',
  '/vilda_crypto.js?v=10',
  '/vilda_crypto.js?v=11',
  '/vilda_crypto.js?v=12',
  '/vilda_crypto.js?v=13',
  '/vilda_crypto.js?v=14',
  '/vilda_crypto.js?v=15',
  '/vilda_crypto.js?v=16',
  '/vilda_crypto.js?v=17',
  '/vilda_crypto.js?v=18',
  '/vilda_crypto.js?v=19',
  '/vilda_crypto.js?v=20',
  '/vilda_bone_age.js?v=1',
  '/vilda_bone_age.js?v=2',
  '/vilda_bone_age.js?v=3',
  '/vilda_bone_age.js?v=4',
  '/vilda_bone_age.js?v=5',
  '/vilda_lab_snapshot.js?v=1',
  '/vilda_lab_snapshot.js?v=2',
  '/vilda_lab_snapshot.js?v=3',
  '/vilda_lab_snapshot.js?v=4',
  '/vilda_lab_snapshot.js?v=5',
  '/vilda_lab_snapshot.js?v=6',
  '/vilda_lab_snapshot.js?v=7',
  '/vilda_lab_snapshot.js?v=8',
  '/vilda_lab_snapshot.js?v=9',
  '/vilda_lab_snapshot.js?v=10',
  '/vilda_lab_testosterone_units.js?v=1',
  '/vilda_lab_testosterone_data.js?v=1',
  '/vilda_lab_testosterone_data.js?v=2',
  '/vilda_lab_testosterone.js?v=1',
  '/vilda_lab_testosterone.js?v=2',
  '/vilda_hormone_reference_snapshot.js?v=1',
  '/vilda_lab_range_snapshot.js?v=1',
  '/vilda_lab_range_snapshot.js?v=2',
  '/vilda_hormone_reference_ui.js?v=1',
  '/vilda_lab_puberty_data.js?v=1',
  '/vilda_lab_puberty_data.js?v=2',
  '/vilda_lab_puberty_data.js?v=3',
  '/vilda_lab_puberty_data.js?v=4',
  '/vilda_lab_puberty_data.js?v=5',
  '/vilda_lab_puberty_data.js?v=6',
  '/vilda_lab_puberty_data.js?v=7',
  '/vilda_lab_puberty_data.js?v=8',
  '/vilda_lab_neonatal_context.js?v=1',
  '/vilda_lab_neonatal_context.js?v=2',
  '/vilda_lab_neonatal_context.js?v=3',
  '/vilda_lab_neonatal_context.js?v=4',
  '/vilda_lab_neonatal_context.js?v=5',
  '/vilda_lab_puberty.js?v=1',
  '/vilda_lab_puberty.js?v=2',
  '/vilda_lab_puberty.js?v=3',
  '/vilda_lab_puberty.js?v=4',
  '/vilda_lab_puberty.js?v=5',
  '/vilda_lab_puberty.js?v=6',
  '/vilda_lab_puberty.js?v=7',
  '/vilda_lab_puberty.js?v=8',
  '/vilda_lab_puberty.js?v=9',
  '/vilda_lab_inhibin_b_data.js?v=1',
  '/vilda_lab_inhibin_b.js?v=1',
  '/vilda_lab_profile_preferences.js?v=1',
  '/vilda_lab_assessment_ui.js?v=1',
  '/vilda_lab_assessment_ui.js?v=2',
  '/vilda_lab_assessment_ui.js?v=3',
  '/vilda_lab_assessment_ui.js?v=4',
  '/vilda_lab_assessment_ui.js?v=5',
  '/vilda_lab_assessment_ui.js?v=6',
  '/vilda_lab_assessment_ui.js?v=7',
  '/vilda_lab_assessment_ui.js?v=8',
  '/vilda_lab_assessment_ui.js?v=9',
  '/vilda_lab_assessment_ui.js?v=10',
  '/vilda_lab_assessment_ui.js?v=11',
  '/vilda_lab_assessment_ui.js?v=12',
  '/vilda_lab_assessment_ui.js?v=13',
  '/vilda_lab_assessment_ui.js?v=14',
  '/vilda_lab_assessment_ui.js?v=15',
  '/vilda_lab_assessment_ui.js?v=16',
  '/vilda_lab_assessment_ui.js?v=17',
  '/vilda_lab_assessment_ui.js?v=18',
  '/vilda_lab_assessment_ui.js?v=19',
  '/vilda_lab_assessment_ui.css?v=1',
  '/vilda_lab_assessment_ui.css?v=2',
  '/vilda_lab_assessment_ui.css?v=3',
  '/vilda_lab_assessment_ui.css?v=4',
  '/vilda_lab_assessment_ui.css?v=5',
  '/vilda_lab_assessment_ui.css?v=6',
  '/vilda_lab_assessment_ui.css?v=7',
  '/vilda_lab_assessment_ui.css?v=8',
  '/vilda_lab_assessment_ui.css?v=9',
  '/vilda_lab_assessment_ui.css?v=10',
  '/vilda_lab_assessment_ui.css?v=11',
  '/vilda_lab_assessment_ui.css?v=12',
  '/vilda_lab_assessment_ui.css?v=13',
  '/vilda_lab_assessment_ui.css?v=14',
  '/vilda_lab_history.js?v=1',
  '/vilda_lab_history.js?v=2',
  '/vilda_lab_history.js?v=3',
  '/vilda_lab_history.js?v=4',
  '/vilda_lab_history.js?v=5',
  '/vilda_lab_history.js?v=6',
  '/vilda_lab_history.js?v=7',
  '/vilda_lab_history.js?v=8',
  '/vilda_lab_history.js?v=9',
  '/vilda_lab_history_tab.js?v=1',
  '/vilda_lab_history_tab.js?v=2',
  '/vilda_lab_history_tab.js?v=3',
  '/vilda_lab_history_tab.js?v=4',
  '/vilda_lab_history_tab.js?v=5',
  '/vilda_lab_history_tab.js?v=6',
  '/vilda_lab_history_tab.js?v=7',
  '/vilda_lab_history_tab.js?v=8',
  '/vilda_lab_history_tab.js?v=9',
  '/vilda_lab_history_tab.js?v=10',
  '/vilda_lab_history_tab.js?v=11',
  '/vilda_lab_history_tab.js?v=12',
  '/vilda_lab_history_tab.js?v=13',
  '/vilda_lab_history_tab.js?v=14',
  '/vilda_lab_history_tab.js?v=15',
  '/vilda_lab_history_tab.js?v=16',
  '/vilda_lab_history_tab.js?v=17',
  '/vilda_lab_history_tab.js?v=18',
  '/vilda_lab_history_tab.js?v=19',
  '/vilda_lab_history_tab.js?v=20',
  '/vilda_lab_history_tab.js?v=21',
  '/vilda_lab_history_tab.js?v=22',
  '/vilda_lab_history_tab.js?v=23',
  '/vilda_lab_history_tab.js?v=24',
  '/vilda_lab_history_tab.js?v=25',
  '/vilda_lab_history_tab.js?v=26',
  '/vilda_lab_history_tab.js?v=27',
  '/vilda_lab_history_tab.js?v=28',
  '/vilda_lab_history_tab.js?v=29',
  '/vilda_lab_history_tab.js?v=30',
  '/vilda_lab_history_tab.js?v=31',
  '/vilda_lab_history_tab.js?v=32',
  '/vilda_lab_history_tab.js?v=33',
  '/vilda_lab_history_tab.js?v=34',
  '/vilda_lab_history_tab.js?v=35',
  '/vilda_lab_history_tab.js?v=36',
  '/vilda_lab_history_tab.js?v=37',
  '/vilda_lab_history_tab.js?v=38',
  '/vilda_lab_history_tab.js?v=39',
  '/vilda_lab_history_tab.js?v=40',
  '/vilda_lab_history_tab.js?v=41',
  '/vilda_lab_history_tab.js?v=42',
  '/vilda_lab_history_tab.js?v=43',
  '/vilda_lab_history_tab.js?v=44',
  '/vilda_lab_history_tab.js?v=45',
  '/vilda_lab_history_tab.js?v=46',
  '/vilda_lab_history_tab.js?v=47',
  '/vilda_lab_result_presentation.js?v=1',
  '/vilda_lab_result_presentation.js?v=2',
  '/vilda_lab_result_presentation.js?v=3',
  '/vilda_lab_result_presentation.js?v=4',
  '/vilda_lab_result_presentation.js?v=5',
  '/vilda_lab_result_chart.js?v=1',
  '/vilda_lab_result_chart.js?v=2',
  '/vilda_lab_result_chart.js?v=3',
  '/vilda_lab_result_chart.js?v=4',
  '/vilda_lab_history_tab.css?v=1',
  '/vilda_lab_history_tab.css?v=2',
  '/vilda_lab_history_tab.css?v=3',
  '/vilda_lab_history_tab.css?v=4',
  '/vilda_lab_history_tab.css?v=5',
  '/vilda_lab_history_tab.css?v=6',
  '/vilda_lab_history_tab.css?v=7',
  '/vilda_lab_history_tab.css?v=8',
  '/vilda_lab_history_tab.css?v=9',
  '/vilda_lab_history_tab.css?v=10',
  '/vilda_lab_history_tab.css?v=11',
  '/vilda_lab_history_tab.css?v=12',
  '/vilda_lab_history_tab.css?v=13',
  '/vilda_lab_history_tab.css?v=14',
  '/vilda_lab_puberty_ui.js?v=1',
  '/vilda_lab_puberty_ui.js?v=2',
  '/vilda_lab_puberty_ui.js?v=3',
  '/vilda_lab_puberty_ui.js?v=4',
  '/vilda_lab_puberty_ui.js?v=5',
  '/vilda_lab_puberty_ui.js?v=6',
  '/vilda_lab_puberty_ui.js?v=7',
  '/vilda_lab_puberty_ui.js?v=8',
  '/vilda_lab_puberty_ui.js?v=9',
  '/vilda_lab_puberty_ui.js?v=10',
  '/vilda_lab_puberty_ui.js?v=11',
  '/vilda_lab_puberty_ui.js?v=12',
  '/vilda_lab_puberty_ui.js?v=13',
  '/vilda_lab_puberty_ui.js?v=14',
  '/vilda_lab_puberty_ui.js?v=15',
  '/vilda_lab_puberty_ui.js?v=16',
  '/vilda_lab_puberty_ui.js?v=17',
  '/vilda_lab_puberty_ui.js?v=18',
  '/vilda_lab_puberty_ui.js?v=19',
  '/vilda_lab_puberty_ui.js?v=20',
  '/vilda_lab_puberty_ui.js?v=21',
  '/vilda_lab_puberty_ui.js?v=22',
  '/vilda_lab_puberty_ui.js?v=23',
  '/vilda_lab_puberty_ui.js?v=24',
  '/vilda_lab_puberty_ui.css?v=1',
  '/vilda_lab_puberty_ui.css?v=2',
  '/vilda_lab_puberty_ui.css?v=3',
  '/vilda_lab_puberty_ui.css?v=4',
  '/vilda_lab_puberty_ui.css?v=5',
  '/vilda_lab_puberty_ui.css?v=6',
  '/vilda_lab_puberty_ui.css?v=7',
  '/vilda_vault.js',
  '/vilda_vault.js?v=9',
  '/vilda_vault.js?v=10',
  '/vilda_vault.js?v=11',
  '/vilda_vault.js?v=12',
  '/vilda_vault.js?v=13',
  '/vilda_vault.js?v=14',
  '/vilda_vault.js?v=15',
  '/vilda_vault.js?v=16',
  '/vilda_vault.js?v=17',
  '/vilda_vault.js?v=18',
  '/vilda_vault.js?v=19',
  '/vilda_vault.js?v=20',
  '/vilda_vault.js?v=21',
  '/vilda_vault.js?v=22',
  '/vilda_vault.js?v=23',
  '/vilda_vault.js?v=24',
  '/vilda_vault.js?v=25',
  '/vilda_vault.js?v=26',
  '/vilda_vault.js?v=27',
  '/vilda_vault.js?v=28',
  '/vilda_vault.js?v=29',
  '/vilda_vault.js?v=30',
  '/vilda_vault.js?v=31',
  '/vilda_vault.js?v=32',
  '/vilda_vault.js?v=33',
  '/vilda_vault.js?v=34',
  '/vilda_vault.js?v=35',
  '/vilda_vault.js?v=36',
  '/vilda_vault.js?v=37',
  '/vilda_vault.js?v=38',
  '/vilda_vault.js?v=39',
  '/vilda_vault.js?v=40',
  '/vilda_vault.js?v=41',
  '/vilda_vault.js?v=42',
  '/vilda_vault.js?v=43',
  '/vilda_vault.js?v=44',
  '/vilda_vault.js?v=45',
  '/vilda_vault.js?v=46',
  '/vilda_vault.js?v=47',
  '/vilda_vault.js?v=48',
  '/vilda_vault.js?v=49',
  '/vilda_vault.js?v=50',
  '/vilda_vault.js?v=51',
  '/vilda_vault.js?v=52',
  '/vilda_vault.js?v=53',
  '/vilda_vault.js?v=54',
  '/vilda_vault.js?v=55',
  '/vilda_vault.js?v=56',
  '/vilda_vault.js?v=57',
  '/vilda_vault.js?v=58',
  '/vilda_vault.js?v=59',
  '/vilda_vault.js?v=60',
  '/vilda_vault.js?v=64',
  '/vilda_vault.js?v=65',
  '/vilda_vault.js?v=66',
  '/vilda_vault.js?v=67',
  '/vilda_vault.js?v=68',
  '/vilda_vault.js?v=69',
  '/vilda_vault.js?v=70',
  '/vilda_vault.js?v=71',
  '/vilda_vault.js?v=72',
  '/vilda_vault.js?v=73',
  '/vilda_vault.js?v=74',
  '/vilda_vault.js?v=75',
  '/vilda_vault.js?v=76',
  '/vilda_vault.js?v=77',
  '/vilda_vault.js?v=78',
  '/vilda_vault.js?v=79',
  '/vilda_vault.js?v=80',
  '/vilda_vault.js?v=81',
  '/vilda_vault.js?v=82',
  '/vilda_vault.js?v=83',
  '/vilda_vault.js?v=84',
  '/vilda_vault.js?v=85',
  '/vilda_vault.js?v=86',
  '/vilda_vault.js?v=87',
  '/vilda_vault.js?v=88',
  '/vilda_vault.js?v=89',
  '/vilda_vault.js?v=98',
  '/vilda_vault.js?v=99',
  '/vilda_vault.js?v=100',
  '/vilda_vault.js?v=101',
  '/vilda_vault.js?v=102',
  '/vilda_vault.js?v=103',
  '/vilda_vault.js?v=104',
  '/vilda_vault.js?v=105',
  '/vilda_vault.js?v=106',
  '/vilda_vault.js?v=107',
  '/vilda_vault.js?v=108',
  '/vilda_vault.js?v=109',
  '/vilda_vault.js?v=110',
  '/vilda_vault.js?v=111',
  '/vilda_vault.js?v=112',
  '/vilda_vault.js?v=113',
  '/vilda_vault.js?v=114',
  '/vilda_vault.js?v=115',
  '/vilda_vault.js?v=116',
  '/vilda_vault.js?v=117',
  '/vilda_vault.js?v=118',
  '/vilda_vault.js?v=119',
  '/vilda_vault.js?v=123',
  '/vilda_vault.js?v=124',
  '/vilda_vault.js?v=125',
  '/vilda_vault.js?v=126',
  '/vilda_vault.js?v=127',
  '/vilda_vault.js?v=128',
  '/vilda_vault.js?v=129',
  '/vilda_vault.js?v=130',
  '/vilda_vault.js?v=131',
  '/vilda_vault.js?v=132',
  '/vilda_vault.js?v=133',
  '/vilda_vault.js?v=134',
  '/vilda_vault.js?v=135',
  '/vilda_vault.js?v=136',
  '/vilda_vault.js?v=137',
  '/vilda_vault.js?v=138',
  '/vilda_vault.js?v=139',
  '/vilda_vault.js?v=140',
  '/vilda_vault.js?v=141',
  '/vilda_vault.js?v=142',
  '/vilda_vault.js?v=143',
  '/vilda_vault.js?v=144',
  '/vilda_vault.js?v=145',
  '/vilda_vault.js?v=146',
  '/vilda_vault.js?v=147',
  '/vilda_vault.js?v=148',
  '/vilda_vault.js?v=149',
  '/vilda_vault.js?v=150',
  '/vilda_vault.js?v=151',
  '/vilda_vault.js?v=152',
  '/vilda_vault.js?v=153',
  '/vilda_vault.js?v=154',
  '/vilda_vault.js?v=155',
  '/vilda_vault.js?v=156',
  '/vilda_vault.js?v=157',
  '/vilda_vault.js?v=158',
  '/vilda_vault.js?v=159',
  '/vilda_vault.js?v=160',
  '/vilda_vault.js?v=161',
  '/vilda_vault.js?v=162',
  '/vilda_vault.js?v=163',
  '/vilda_vault.js?v=164',
  '/vilda_vault.js?v=165',
  '/vilda_vault.js?v=166',
  '/vilda_vault.js?v=167',
  '/vilda_vault.js?v=168',
  '/vilda_vault.js?v=169',
  '/vilda_vault.js?v=170',
  '/vilda_vault.js?v=171',
  '/vilda_vault.js?v=172',
  '/vilda_vault.js?v=173',
  '/vilda_vault.js?v=174',
  '/vilda_vault.js?v=175',
  '/vilda_vault.js?v=176',
  '/vilda_vault.js?v=177',
  '/vilda_vault.js?v=178',
  '/vilda_vault.js?v=179',
  '/vilda_vault.js?v=180',
  '/vilda_vault.js?v=181',
  '/vilda_vault.js?v=182',
  '/vilda_retention.js?v=1',
  '/vilda_retention.js?v=2',
  '/vilda_retention.js?v=3',
  '/vilda_auth_ui.js',
  '/vilda_reminders.css?v=1',
  '/vilda_reminders.css?v=2',
  '/vilda_reminders.css?v=3',
  '/vilda_reminders.css?v=4',
  '/vilda_reminders.css?v=5',
  '/vilda_reminders.css?v=6',
  '/vilda_reminders.css?v=7',
  '/vilda_reminders.css?v=8',
  '/vilda_reminders.css?v=9',
  '/vilda_reminders.css?v=10',
  '/vilda_reminders_privacy.js?v=1',
  '/vilda_global_search.css?v=1',
  '/vilda_global_search.css?v=2',
  '/vilda_global_search.js?v=1',
  '/vilda_global_search.js?v=2',
  '/vilda_global_search.js?v=3',
  '/vilda_global_search.js?v=4',
  '/vilda_global_search.js?v=5',
  '/vilda_global_search.js?v=6',
  '/vilda_global_search.js?v=7',
  '/vilda_global_search.js?v=8',
  '/vilda_global_search_view.js?v=1',
  '/vilda_global_search_view.js?v=2',
  '/vilda_global_search_view.js?v=3',
  '/vilda_global_search_view.js?v=4',
  '/vilda_global_search_view.js?v=5',
  '/vilda_global_search_view.js?v=6',
  '/vilda_global_search_view.js?v=7',
  '/vilda_search_navigation.js?v=1',
  '/vilda_search_navigation.js?v=2',
  '/vilda_ui_intents.js?v=1',
  '/vilda_ui_intents.js?v=2',
  '/vilda_ui_intents.js?v=3',
  '/vilda_ui_intents.js?v=4',
  '/vilda_ui_intents.js?v=5',
  '/vilda_ui_intents.js?v=6',
  '/vilda_ui_intents.js?v=7',
  '/vilda_ui_intents.js?v=8',
  '/vilda_ui_intents.js?v=9',
  '/vilda_przerwana_praca.js?v=1',
  '/vilda_patient_record_crypto.js?v=1',
  '/vilda_patient_record_history.js?v=1',
  '/vilda_sync_epoch.js?v=1',
  '/vilda_sync_epoch.js?v=2',
  '/vilda_sync_epoch.js?v=3',
  '/vilda_sync_epoch.js?v=4',
  '/vilda_epoch_sync.js?v=1',
  '/vilda_epoch_sync.js?v=2',
  '/vilda_epoch_sync.js?v=3',
  '/vilda_epoch_sync.js?v=4',
  '/vilda_epoch_sync.js?v=5',
  '/vilda_epoch_sync.js?v=6',
  '/vilda_care_plans.css?v=1',
  '/vilda_care_plans.css?v=2',
  '/vilda_care_plans.css?v=3',
  '/vilda_care_plans.css?v=4',
  '/vilda_care_plans.css?v=5',
  '/vilda_care_plans.css?v=6',
  '/vilda_care_plans.css?v=7',
  '/vilda_care_plans.css?v=8',
  '/vilda_care_plans.css?v=9',
  '/vilda_care_plans.css?v=10',
  '/vilda_care_plans.css?v=11',
  '/vilda_care_plans.css?v=12',
  '/vilda_care_plans.css?v=13',
  '/vilda_care_plans.css?v=14',
  '/vilda_care_plan_model.js?v=1',
  '/vilda_care_plan_model.js?v=2',
  '/vilda_care_plan_model.js?v=3',
  // BEGIN CLINICAL WORKSPACE PRECACHE V1
  '/vilda_care_plan_mutation.js?v=1',
  '/vilda_care_plan_mutation.js?v=2',
  '/vilda_care_plan_mutation.js?v=3',
  '/runtime/clinical-workspace-v1/37562593af68/client/account-owner/format.mjs',
  '/runtime/clinical-workspace-v1/37562593af68/client/account-owner/index.mjs',
  '/runtime/clinical-workspace-v1/37562593af68/client/account-owner/journal.mjs',
  '/runtime/clinical-workspace-v1/37562593af68/client/account-owner/protocol.mjs',
  '/runtime/clinical-workspace-v1/37562593af68/client/account-root-registration/format.mjs',
  '/runtime/clinical-workspace-v1/37562593af68/client/account-root-registration/index.mjs',
  '/runtime/clinical-workspace-v1/37562593af68/client/account-root-registration/journal.mjs',
  '/runtime/clinical-workspace-v1/37562593af68/client/account-root-registration/protocol.mjs',
  '/runtime/clinical-workspace-v1/37562593af68/client/account-root/codec.mjs',
  '/runtime/clinical-workspace-v1/37562593af68/client/account-root/crypto.mjs',
  '/runtime/clinical-workspace-v1/37562593af68/client/account-root/index.mjs',
  '/runtime/clinical-workspace-v1/37562593af68/client/account-root/journal.mjs',
  '/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-snapshot/crypto.mjs',
  '/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-snapshot/format.mjs',
  '/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace-native/adapter.mjs',
  '/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace-native/capture.mjs',
  '/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace-native/conflict-dialog.mjs',
  '/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace-native/conflict-service.mjs',
  '/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace-native/index.mjs',
  '/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace-native/legacy-guard.mjs',
  '/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace-native/marker-store.mjs',
  '/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace-native/onboarding.mjs',
  '/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace-native/plan-service.mjs',
  '/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace-native/runtime.mjs',
  '/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace-native/setup-dialog.mjs',
  '/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace-recovery/context.mjs',
  '/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace-recovery/dialog.mjs',
  '/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace-recovery/index.mjs',
  '/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace-recovery/material.mjs',
  '/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace-recovery/package.mjs',
  '/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace-recovery/provider.mjs',
  '/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace-source/bootstrap.mjs',
  '/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace-source/codec.mjs',
  '/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace-source/common.mjs',
  '/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace-source/index.mjs',
  '/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace/authority.mjs',
  '/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace/common.mjs',
  '/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace/context.mjs',
  '/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace/crypto.mjs',
  '/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace/index.mjs',
  '/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace/journal.mjs',
  '/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace/protocol.mjs',
  '/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace/store.mjs',
  '/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace/wire.mjs',
  '/runtime/clinical-workspace-v1/37562593af68/client/patient-identity-enrollment/crypto.mjs',
  '/runtime/clinical-workspace-v1/37562593af68/client/patient-identity-enrollment/format.mjs',
  '/runtime/clinical-workspace-v1/37562593af68/client/patient-identity-enrollment/index.mjs',
  '/runtime/clinical-workspace-v1/37562593af68/client/patient-identity-enrollment/journal.mjs',
  '/runtime/clinical-workspace-v1/37562593af68/client/patient-identity-enrollment/protocol.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/account-owner/format.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/account-owner/index.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/account-owner/journal.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/account-owner/protocol.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/account-root-registration/format.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/account-root-registration/index.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/account-root-registration/journal.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/account-root-registration/protocol.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/account-root/codec.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/account-root/crypto.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/account-root/index.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/account-root/journal.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-snapshot/crypto.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-snapshot/format.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace-native/adapter.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace-native/capture.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace-native/conflict-dialog.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace-native/conflict-service.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace-native/index.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace-native/legacy-guard.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace-native/legacy-plan-workspace.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace-native/marker-store.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace-native/onboarding.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace-native/plan-service.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace-native/portable-plan.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace-native/runtime.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace-native/setup-dialog.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace-recovery/context.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace-recovery/dialog.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace-recovery/index.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace-recovery/material.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace-recovery/package.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace-recovery/provider.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace-source/bootstrap.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace-source/codec.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace-source/common.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace-source/index.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace/authority.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace/common.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace/context.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace/crypto.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace/index.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace/journal.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace/protocol.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace/store.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace/wire.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/patient-identity-enrollment/crypto.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/patient-identity-enrollment/format.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/patient-identity-enrollment/index.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/patient-identity-enrollment/journal.mjs',
  '/runtime/clinical-workspace-v1/4002da88b355/client/patient-identity-enrollment/protocol.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/account-owner/format.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/account-owner/index.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/account-owner/journal.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/account-owner/protocol.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/account-root-registration/format.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/account-root-registration/index.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/account-root-registration/journal.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/account-root-registration/protocol.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/account-root/codec.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/account-root/crypto.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/account-root/index.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/account-root/journal.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-snapshot/crypto.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-snapshot/format.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace-native/adapter.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace-native/capture.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace-native/conflict-dialog.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace-native/conflict-service.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace-native/index.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace-native/legacy-guard.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace-native/legacy-plan-workspace.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace-native/marker-store.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace-native/onboarding.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace-native/plan-service.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace-native/portable-plan.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace-native/runtime.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace-native/setup-dialog.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace-recovery/context.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace-recovery/dialog.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace-recovery/index.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace-recovery/material.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace-recovery/package.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace-recovery/provider.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace-source/bootstrap.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace-source/codec.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace-source/common.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace-source/index.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace/authority.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace/common.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace/context.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace/crypto.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace/index.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace/journal.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace/protocol.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace/store.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace/wire.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/patient-identity-enrollment/crypto.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/patient-identity-enrollment/format.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/patient-identity-enrollment/index.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/patient-identity-enrollment/journal.mjs',
  '/runtime/clinical-workspace-v1/e410c8725541/client/patient-identity-enrollment/protocol.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/account-owner/format.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/account-owner/index.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/account-owner/journal.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/account-owner/protocol.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/account-root-registration/format.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/account-root-registration/index.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/account-root-registration/journal.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/account-root-registration/protocol.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/account-root/codec.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/account-root/crypto.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/account-root/index.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/account-root/journal.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-snapshot/crypto.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-snapshot/format.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace-native/adapter.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace-native/capture.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace-native/conflict-dialog.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace-native/conflict-service.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace-native/index.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace-native/legacy-guard.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace-native/legacy-plan-workspace.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace-native/marker-store.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace-native/onboarding.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace-native/plan-service.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace-native/portable-plan.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace-native/runtime.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace-native/setup-dialog.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace-recovery/context.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace-recovery/dialog.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace-recovery/index.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace-recovery/material.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace-recovery/package.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace-recovery/provider.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace-source/bootstrap.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace-source/codec.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace-source/common.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace-source/index.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace/authority.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace/common.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace/context.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace/crypto.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace/index.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace/journal.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace/protocol.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace/store.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace/wire.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/patient-identity-enrollment/crypto.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/patient-identity-enrollment/format.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/patient-identity-enrollment/index.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/patient-identity-enrollment/journal.mjs',
  '/runtime/clinical-workspace-v1/67818dc1656f/client/patient-identity-enrollment/protocol.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/account-owner/format.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/account-owner/index.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/account-owner/journal.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/account-owner/protocol.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/account-root-registration/format.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/account-root-registration/index.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/account-root-registration/journal.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/account-root-registration/protocol.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/account-root/codec.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/account-root/crypto.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/account-root/index.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/account-root/journal.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-snapshot/crypto.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-snapshot/format.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace-native/adapter.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace-native/capture.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace-native/conflict-dialog.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace-native/conflict-service.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace-native/index.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace-native/legacy-guard.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace-native/legacy-plan-workspace.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace-native/marker-store.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace-native/onboarding.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace-native/plan-service.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace-native/portable-plan.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace-native/runtime.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace-native/setup-dialog.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace-recovery/context.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace-recovery/dialog.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace-recovery/index.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace-recovery/material.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace-recovery/package.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace-recovery/provider.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace-source/bootstrap.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace-source/codec.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace-source/common.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace-source/index.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace/authority.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace/common.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace/context.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace/crypto.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace/index.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace/journal.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace/protocol.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace/store.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace/wire.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-identity-enrollment/crypto.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-identity-enrollment/format.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-identity-enrollment/index.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-identity-enrollment/journal.mjs',
  '/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-identity-enrollment/protocol.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/account-owner/format.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/account-owner/index.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/account-owner/journal.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/account-owner/protocol.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/account-root-registration/format.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/account-root-registration/index.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/account-root-registration/journal.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/account-root-registration/protocol.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/account-root/codec.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/account-root/crypto.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/account-root/index.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/account-root/journal.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-snapshot/crypto.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-snapshot/format.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace-native/adapter.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace-native/capture.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace-native/conflict-dialog.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace-native/conflict-service.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace-native/index.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace-native/legacy-guard.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace-native/legacy-plan-workspace.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace-native/marker-store.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace-native/onboarding.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace-native/plan-service.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace-native/portable-plan.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace-native/runtime.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace-native/setup-dialog.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace-recovery/context.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace-recovery/dialog.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace-recovery/index.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace-recovery/material.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace-recovery/package.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace-recovery/provider.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace-source/bootstrap.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace-source/codec.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace-source/common.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace-source/index.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace/authority.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace/common.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace/context.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace/crypto.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace/index.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace/journal.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace/protocol.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace/store.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace/wire.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-identity-enrollment/crypto.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-identity-enrollment/format.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-identity-enrollment/index.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-identity-enrollment/journal.mjs',
  '/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-identity-enrollment/protocol.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/account-owner/format.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/account-owner/index.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/account-owner/journal.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/account-owner/protocol.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/account-root-registration/format.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/account-root-registration/index.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/account-root-registration/journal.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/account-root-registration/protocol.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/account-root/codec.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/account-root/crypto.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/account-root/index.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/account-root/journal.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-snapshot/crypto.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-snapshot/format.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace-native/adapter.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace-native/capture.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace-native/conflict-dialog.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace-native/conflict-service.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace-native/index.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace-native/legacy-guard.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace-native/legacy-plan-workspace.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace-native/marker-store.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace-native/onboarding.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace-native/plan-service.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace-native/portable-plan.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace-native/runtime.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace-native/setup-dialog.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace-recovery/context.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace-recovery/dialog.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace-recovery/index.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace-recovery/material.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace-recovery/package.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace-recovery/provider.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace-source/bootstrap.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace-source/codec.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace-source/common.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace-source/index.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace/authority.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace/common.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace/context.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace/crypto.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace/index.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace/journal.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace/protocol.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace/store.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace/wire.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/patient-identity-enrollment/crypto.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/patient-identity-enrollment/format.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/patient-identity-enrollment/index.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/patient-identity-enrollment/journal.mjs',
  '/runtime/clinical-workspace-v1/de2941385723/client/patient-identity-enrollment/protocol.mjs',
  // END CLINICAL WORKSPACE PRECACHE V1
  // Template editing is loaded on demand; keep its complete bundle available
  // for a first library visit after a genuine offline restart.
  '/vilda_care_template_model.js?v=1',
  '/vilda_care_template_model.js?v=2',
  '/vilda_care_template_model.js?v=3',
  '/vilda_care_template_store.js?v=1',
  '/vilda_care_template_store.js?v=2',
  '/vilda_care_templates.css?v=1',
  '/vilda_care_templates.css?v=2',
  '/vilda_care_templates.css?v=3',
  '/vilda_care_templates.css?v=4',
  '/vilda_care_templates.js?v=1',
  '/vilda_care_templates.js?v=2',
  '/vilda_care_templates.js?v=3',
  '/vilda_care_templates.js?v=4',
  '/vilda_care_templates.js?v=5',
  '/vilda_care_templates.js?v=6',
  '/vilda_care_templates.js?v=7',
  '/vilda_care_templates.js?v=8',
  '/vilda_care_template_transfer.js?v=1',
  '/vilda_care_plans.js?v=1',
  '/vilda_care_plans.js?v=2',
  '/vilda_care_plans.js?v=3',
  '/vilda_care_plans.js?v=4',
  '/vilda_care_plans.js?v=5',
  '/vilda_care_plans.js?v=6',
  '/vilda_care_plans.js?v=7',
  '/vilda_care_plans.js?v=8',
  '/vilda_care_plans.js?v=9',
  '/vilda_care_plans.js?v=10',
  '/vilda_care_plans.js?v=11',
  '/vilda_care_plans.js?v=12',
  '/vilda_care_plans.js?v=13',
  '/vilda_care_plans.js?v=14',
  '/vilda_care_plans.js?v=15',
  '/vilda_care_plans.js?v=16',
  '/vilda_care_plans.js?v=17',
  '/vilda_care_plans.js?v=18',
  '/vilda_care_plans.js?v=19',
  '/vilda_care_plans.js?v=20',
  '/vilda_care_plans.js?v=21',
    '/vilda_auth_ui.js?v=16',
  '/vilda_auth_ui.js?v=17',
  '/vilda_auth_ui.js?v=18',
  '/vilda_auth_ui.js?v=24',
  '/vilda_auth_ui.js?v=25',
  '/vilda_auth_ui.js?v=26',
  '/vilda_auth_ui.js?v=27',
  '/vilda_auth_ui.js?v=28',
  '/vilda_auth_ui.js?v=29',
  '/vilda_auth_ui.js?v=30',
  '/vilda_auth_ui.js?v=31',
  '/vilda_auth_ui.js?v=32',
  '/vilda_auth_ui.js?v=33',
  '/vilda_auth_ui.js?v=34',
  '/vilda_auth_ui.js?v=35',
  '/vilda_auth_ui.js?v=36',
  '/vilda_auth_ui.js?v=37',
  '/vilda_auth_ui.js?v=38',
  '/vilda_auth_ui.js?v=39',
  '/vilda_auth_ui.js?v=44',
  '/vilda_auth_ui.js?v=45',
  '/vilda_auth_ui.js?v=46',
  '/vilda_auth_ui.js?v=47',
  '/vilda_auth_ui.js?v=48',
  '/vilda_auth_ui.js?v=49',
  '/vilda_auth_ui.js?v=50',
  '/vilda_auth_ui.js?v=51',
  '/vilda_auth_ui.js?v=52',
  '/vilda_auth_ui.js?v=53',
  '/vilda_auth_ui.js?v=60',
  '/vilda_auth_ui.js?v=61',
  '/vilda_auth_ui.js?v=62',
  '/vilda_auth_ui.js?v=63',
  '/vilda_auth_ui.js?v=64',
  '/vilda_auth_ui.js?v=65',
  '/vilda_auth_ui.js?v=66',
  '/vilda_auth_ui.js?v=67',
  '/vilda_auth_ui.js?v=68',
  '/vilda_auth_ui.js?v=69',
  '/vilda_auth_ui.js?v=70',
  '/vilda_auth_ui.js?v=71',
  '/vilda_auth_ui.js?v=72',
  '/vilda_auth_ui.js?v=73',
  '/vilda_auth_ui.js?v=74',
  '/vilda_auth_ui.js?v=75',
  '/vilda_auth_ui.js?v=76',
  '/vilda_auth_ui.js?v=77',
  '/vilda_auth_ui.js?v=78',
  '/vilda_auth_ui.js?v=79',
  '/vilda_auth_ui.js?v=80',
  '/vilda_auth_ui.js?v=81',
  '/vilda_auth_ui.js?v=82',
  '/vilda_auth_ui.js?v=83',
  '/vilda_auth_ui.js?v=84',
  '/vilda_auth_ui.js?v=85',
  '/vilda_auth_ui.js?v=86',
  '/vilda_auth_ui.js?v=87',
  '/vilda_auth_ui.js?v=88',
  '/vilda_auth_ui.js?v=89',
  '/vilda_auth_ui.js?v=90',
  '/vilda_auth_ui.js?v=91',
  '/vilda_auth_ui.js?v=92',
  '/vilda_auth_ui.js?v=93',
  '/vilda_auth_ui.js?v=94',
  '/vilda_auth_ui.js?v=95',
  '/vilda_auth_ui.js?v=96',
  '/vilda_auth_ui.js?v=97',
  '/vilda_auth_ui.js?v=98',
  '/vilda_auth_ui.js?v=99',
  '/vilda_auth_ui.js?v=100',
  '/vilda_auth_ui.js?v=101',
  '/vilda_auth_ui.js?v=102',
  '/vilda_auth_ui.js?v=103',
  '/vilda_auth_ui.js?v=104',
  '/vilda_auth_ui.js?v=105',
  '/vilda_auth_ui.js?v=106',
  '/vilda_auth_ui.js?v=107',
  '/vilda_auth_ui.js?v=108',
  '/vilda_auth_ui.js?v=109',
  '/vilda_auth_ui.js?v=110',
  '/vilda_auth_ui.js?v=111',
  '/vilda_auth_ui.js?v=112',
  '/vilda_auth_ui.js?v=113',
  '/vilda_auth_ui.js?v=114',
  '/vilda_auth_ui.js?v=115',
  '/vilda_auth_ui.js?v=116',
  '/vilda_auth_ui.js?v=117',
  '/vilda_auth_ui.js?v=118',
  '/vilda_auth_ui.js?v=129',
  '/vilda_auth_ui.js?v=130',
  '/vilda_auth_ui.js?v=131',
  '/vilda_auth_ui.js?v=132',
  '/vilda_auth_ui.js?v=133',
  '/vilda_auth_ui.js?v=134',
  '/vilda_auth_ui.js?v=135',
  '/vilda_auth_ui.js?v=136',
  '/vilda_auth_ui.js?v=137',
  '/vilda_auth_ui.js?v=138',
  '/vilda_auth_ui.js?v=139',
  '/vilda_auth_ui.js?v=140',
  '/vilda_auth_ui.js?v=141',
  '/vilda_auth_ui.js?v=142',
  '/vilda_auth_ui.js?v=143',
  '/vilda_auth_ui.js?v=145',
  '/vilda_auth_ui.js?v=146',
  '/vilda_auth_ui.js?v=147',
  '/vilda_auth_ui.js?v=148',
  '/vilda_auth_ui.js?v=149',
  '/vilda_auth_ui.js?v=150',
  '/vilda_auth_ui.js?v=151',
  '/vilda_auth_ui.js?v=152',
  '/vilda_auth_ui.js?v=153',
  '/vilda_auth_ui.js?v=154',
  '/vilda_auth_ui.js?v=155',
  '/vilda_auth_ui.js?v=156',
  '/vilda_auth_ui.js?v=157',
  '/vilda_auth_ui.js?v=158',
  '/vilda_auth_ui.js?v=159',
  '/vilda_auth_ui.js?v=160',
  '/vilda_auth_ui.js?v=161',
  '/vilda_auth_ui.js?v=162',
  '/vilda_auth_ui.js?v=163',
  '/vilda_auth_ui.js?v=164',
  '/vilda_auth_ui.js?v=165',
  '/vilda_auth_ui.js?v=166',
  '/vilda_auth_ui.js?v=167',
  '/vilda_auth_ui.js?v=168',
  '/vilda_auth_ui.js?v=169',
  '/vilda_auth_ui.js?v=170',
  '/vilda_auth_ui.js?v=171',
  '/vilda_auth_ui.js?v=172',
  '/vilda_auth_ui.js?v=173',
  '/vilda_auth_ui.js?v=174',
  '/vilda_auth_ui.js?v=175',
  '/vilda_auth_ui.js?v=176',
  '/vilda_auth_ui.js?v=177',
  '/vilda_auth_ui.js?v=178',
  '/vilda_auth_ui.js?v=179',
  '/vilda_auth_ui.js?v=180',
  '/vilda_auth_ui.js?v=181',
  '/vilda_auth_ui.js?v=182',
  '/vilda_auth_ui.js?v=183',
  '/vilda_auth_ui.js?v=184',
  '/vilda_auth_ui.js?v=185',
  '/vilda_auth_ui.js?v=186',
  '/vilda_auth_ui.js?v=187',
  '/vilda_auth_ui.js?v=217',
  '/vilda_auth_ui.js?v=218',
  '/vilda_auth_ui.js?v=219',
  '/vilda_audit_log.js?v=1',
  '/vilda_audit_log.js?v=2',
  '/vilda_audit_log.js?v=3',
  '/vilda_auth_ui.js?v=220',
  '/vilda_auth_ui.js?v=221',
  '/vilda_auth_ui.js?v=222',
  '/vilda_auth_ui.js?v=223',
  '/vilda_auth_ui.js?v=224',
  '/vilda_auth_ui.js?v=225',
  '/vilda_auth_ui.js?v=226',
  '/vilda_auth_ui.js?v=227',
  '/vilda_auth_ui.js?v=228',
  '/vilda_auth_ui.js?v=229',
  '/vilda_auth_ui.js?v=230',
  '/vilda_auth_ui.js?v=231',
  '/vilda_auth_ui.js?v=232',
  '/vilda_auth_ui.js?v=233',
  '/vilda_auth_ui.js?v=234',
  '/vilda_auth_ui.js?v=235',
  '/vilda_auth_ui.js?v=236',
  '/vilda_auth_ui.js?v=237',
  '/vilda_auth_ui.js?v=238',
  '/vilda_auth_ui.js?v=239',
  '/vilda_auth_ui.js?v=240',
  '/vilda_auth_ui.js?v=241',
  '/vilda_auth_ui.js?v=242',
  '/vilda_auth_ui.js?v=243',
  '/vilda_auth_ui.js?v=244',
  '/vilda_auth_ui.js?v=245',
  '/vilda_auth_ui.js?v=246',
  '/vilda_auth_ui.js?v=247',
  '/vilda_auth_ui.js?v=248',
  '/vilda_auth_ui.js?v=249',
  '/vilda_auth_ui.js?v=250',
  '/vilda_auth_ui.js?v=251',
  '/vilda_auth_ui.js?v=252',
  '/vilda_auth_ui.js?v=253',
  '/vilda_auth_ui.js?v=254',
  '/vilda_auth_ui.js?v=255',
  '/vilda_auth_ui.js?v=256',
  '/vilda_auth_ui.js?v=257',
  '/vilda_auth_ui.js?v=258',
  '/vilda_auth_ui.js?v=259',
  '/vilda_auth_ui.js?v=260',
  '/vilda_auth_ui.js?v=261',
  '/vilda_auth_ui.js?v=262',
  '/vilda_auth_ui.js?v=263',
  '/vilda_auth_ui.js?v=264',
  '/vilda_auth_ui.js?v=265',
  '/vilda_auth_ui.js?v=266',
  '/vilda_auth_ui.js?v=267',
  '/vilda_auth_ui.js?v=268',
  '/vilda_auth_ui.js?v=269',
  '/vilda_auth_ui.js?v=270',
  '/vilda_auth_ui.js?v=271',
  '/vilda_auth_ui.js?v=272',
  '/vilda_auth_ui.js?v=273',
  '/vilda_auth_ui.js?v=274',
  '/vilda_auth_ui.js?v=275',
  '/vilda_auth_ui.js?v=276',
  '/vilda_auth_ui.js?v=285',
  '/vilda_auth_ui.js?v=286',
  '/vilda_auth_ui.js?v=287',
  '/vilda_auth_ui.js?v=288',
  '/vilda_auth_ui.js?v=289',
  '/vilda_auth_ui.js?v=290',
  '/vilda_auth_ui.js?v=291',
  '/vilda_auth_ui.js?v=292',
  '/vilda_auth_ui.js?v=293',
  '/vilda_auth_ui.js?v=294',
  '/vilda_auth_ui.js?v=295',
  '/vilda_auth_ui.js?v=296',
  '/vilda_auth_ui.js?v=297',
  '/vilda_auth_ui.js?v=298',
  '/vilda_auth_ui.js?v=299',
  '/vilda_auth_ui.js?v=300',
  '/vilda_auth_ui.js?v=301',
  '/vilda_auth_ui.js?v=302',
  '/vilda_auth_ui.js?v=303',
  '/vilda_auth_ui.js?v=304',
  '/vilda_auth_ui.js?v=305',
  '/vilda_auth_ui.js?v=306',
  '/vilda_auth_ui.js?v=307',
  '/vilda_auth_ui.js?v=308',
  '/vilda_auth_ui.js?v=309',
  '/vilda_auth_ui.js?v=310',
  '/vilda_auth_ui.js?v=311',
  '/vilda_auth_ui.js?v=312',
  '/vilda_auth_ui.js?v=313',
  '/vilda_auth_ui.js?v=314',
  '/vilda_auth_ui.js?v=315',
  '/vilda_auth_ui.js?v=316',
  '/vilda_auth_ui.js?v=317',
  '/vilda_auth_ui.js?v=318',
  '/vilda_auth_ui.js?v=319',
  '/vilda_auth_ui.js?v=320',
  '/vilda_auth_ui.js?v=321',
  '/vilda_auth_ui.js?v=322',
  '/vilda_auth_ui.js?v=323',
  '/vilda_auth_ui.js?v=324',
  '/vilda_auth_ui.js?v=325',
  '/vilda_auth_ui.js?v=326',
  '/vilda_auth_ui.js?v=327',
  '/vilda_auth_ui.js?v=328',
  '/vilda_auth_ui.js?v=329',
  '/vilda_auth_ui.js?v=330',
  '/vilda_auth_ui.js?v=331',
  '/vilda_auth_ui.js?v=332',
  '/vilda_auth_ui.js?v=333',
  '/vilda_auth_ui.js?v=334',
  '/vilda_auth_ui.js?v=335',
  '/vilda_auth_ui.js?v=336',
  '/vilda_auth_ui.js?v=337',
  '/vilda_auth_ui.js?v=338',
  '/vilda_auth_ui.js?v=339',
  '/vilda_auth_ui.js?v=340',
  '/vilda_auth_ui.js?v=341',
  '/vilda_auth_ui.js?v=342',
  '/vilda_auth_ui.js?v=343',
  '/vilda_auth_ui.js?v=344',
  '/vilda_auth_ui.js?v=345',
  '/vilda_auth_ui.js?v=346',
  '/vilda_auth_ui.js?v=347',
  '/vilda_auth_ui.js?v=348',
  '/vilda_auth_ui.js?v=349',
  '/vilda_auth_ui.js?v=350',
  '/vilda_auth_ui.js?v=351',
  '/vilda_auth_ui.js?v=352',
  '/vilda_auth_ui.js?v=353',
  '/vilda_auth_ui.js?v=354',
  '/vilda_auth_ui.js?v=355',
  '/vilda_auth_ui.js?v=356',
  '/vilda_auth_ui.js?v=357',
  '/vilda_auth_ui.js?v=358',
  '/vilda_auth_ui.js?v=359',
  '/vilda_auth_ui.js?v=360',
  '/vilda_auth_ui.js?v=361',
  '/vilda_auth_ui.js?v=362',
  '/vilda_auth_ui.js?v=363',
  '/vilda_auth_ui.js?v=364',
  '/vilda_auth_ui.js?v=365',
  '/vilda_auth_ui.js?v=366',
  '/vilda_auth_ui.js?v=367',
  '/vilda_auth_ui.js?v=368',
  '/vilda_auth_ui.js?v=369',
  '/vilda_auth_ui.js?v=370',
  '/vilda_auth_ui.js?v=371',
  '/vilda_auth_ui.js?v=372',
  '/vilda_auth_ui.js?v=373',
  '/vilda_auth_ui.js?v=374',
  '/vilda_auth_ui.js?v=375',
  '/vilda_auth_ui.js?v=376',
  '/vilda_auth_ui.js?v=377',
  '/vilda_auth_ui.js?v=378',
  '/vilda_auth_ui.js?v=379',
  '/vilda_auth_ui.js?v=380',
  '/vilda_auth_ui.js?v=381',
  '/vilda_auth_ui.js?v=382',
  '/vilda_auth_ui.js?v=383',
  '/vilda_auth_ui.js?v=384',
  '/vilda_auth_ui.js?v=385',
  '/vilda_auth_ui.js?v=386',
  '/vilda_auth_ui.js?v=387',
  '/vilda_auth_ui.js?v=388',
  '/vilda_auth_ui.js?v=389',
  '/vilda_auth_ui.js?v=390',
  '/vilda_auth_ui.js?v=391',
  '/vilda_auth_ui.js?v=392',
  '/vilda_auth_ui.js?v=393',
  '/vilda_auth_ui.js?v=394',
  '/vilda_auth_ui.js?v=395',
  '/vilda_growth_prediction_validation.js?v=1',
  '/vilda_growth_prediction_validation.js?v=2',
  '/vilda_growth_prediction_validation.js?v=3',
  '/vilda_growth_prediction_validation.js?v=4',
  '/vilda_growth_prediction_validation.js?v=5',
  '/vilda_growth_prediction_validation.js?v=6',
  '/vilda_growth_prediction_validation.js?v=7',
  '/vilda_growth_prediction_validation.js?v=8',
  '/vilda_khamis_roche.js',
  '/vilda_khamis_roche.js?v=1',
  '/vilda_growth_card_c.js',
  '/vilda_growth_card_c.js?v=1',
  '/vilda_growth_card_c.js?v=2',
  '/vilda_growth_card_c.js?v=3',
  '/vilda_growth_card_c.js?v=4',
  '/vilda_growth_card_c.js?v=5',
  '/vilda_birth_assessment.js?v=1',
  '/vilda_patient_sga_model.js?v=1',
  '/vilda_patient_sga_model.js?v=2',
  '/vilda_patient_sga_ui.js?v=1',
  '/vilda_patient_sga_ui.js?v=2',
  '/vilda_patient_sga_ui.css?v=1',
  '/vilda_patient_summary_copy.js?v=1',
  '/vilda_patient_summary_copy.js?v=2',
  '/vilda_patient_summary_copy.js?v=3',
  '/vilda_growth_prediction_lines.js?v=1',
  '/vilda_version_history_ui.js?v=1',
  '/vilda_version_history_ui.js?v=2',
  '/vilda_version_history_ui.js?v=3',
  '/vilda_version_history_ui.js?v=4',
  '/vilda_version_history_ui.js?v=5',
  '/vilda_version_history_ui.js?v=6',
  '/vilda_version_history_ui.js?v=7',
  '/vilda_version_history_ui.js?v=8',
  '/vilda_version_history_ui.js?v=9',
  '/vilda_version_history_ui.js?v=10',
  '/vilda_version_history_ui.js?v=11',
  '/vilda_version_history_ui.js?v=12',
  '/vilda_version_history_ui.js?v=13',
  '/vilda_version_history_ui.js?v=14',
  '/vilda_version_history_ui.js?v=15',
  '/vilda_version_history_ui.js?v=16',
  '/vilda_version_history_ui.js?v=17',
  '/vilda_visit_context.js?v=1',
  '/vilda_visit_context.js?v=2',
  '/vilda_visit_context.js?v=3',
  '/vilda_visit_context.js?v=4',
  '/vilda_visit_context.js?v=5',
  '/vilda_visit_context.js?v=6',
  '/vilda_visit_context.js?v=7',
  '/vilda_visit_history_ui.js?v=1',
  '/vilda_visit_history_ui.js?v=2',
  '/vilda_visit_history_ui.js?v=3',
  '/vilda_visit_history_ui.js?v=4',
  '/vilda_visit_history_ui.js?v=5',
  '/vilda_visit_history_ui.css?v=1',
  '/vilda_icd10_pl_data.js?v=1',
  '/vilda_icd10_search.js?v=1',
  '/vilda_icd10_favorites.js?v=1',
  '/vilda_icd10_picker.js?v=1',
  '/vilda_icd10_picker.js?v=2',
  '/vilda_icd10_picker.js?v=3',
  '/vilda_icd10_picker.css?v=1',
  '/vilda_icd10_picker.css?v=2',
  '/vilda_icd10_picker.css?v=3',
  '/vilda_icd10_picker.css?v=4',
  '/vilda_icd10_picker.css?v=5',
  '/vilda_home_reminders.js?v=1',
  '/vilda_home_reminders.js?v=2',
  '/vilda_home_reminders.js?v=3',
  '/vilda_home_reminders.js?v=4',
  '/vilda_home_reminders.js?v=5',
  '/vilda_home_reminders.css?v=1',
  '/vilda_home_reminders.css?v=2',
  '/vilda_home_reminders.css?v=3',
  '/vilda_home_reminders.css?v=4',
  '/vilda_home_reminders.css?v=5',
  '/vilda_home_reminders_runtime.js?v=1',
  '/vilda_home_reminders_runtime.js?v=2',
  '/vilda_home_reminders_runtime.js?v=3',
  '/vilda_home_reminders_runtime.js?v=4',
  '/vilda_home_reminders_runtime.js?v=5',
  '/vilda_home_reminders_runtime.js?v=6',
  '/vilda_home_gabinet.css?v=1',
  '/vilda_home_gabinet.css?v=2',
  '/vilda_home_gabinet.css?v=3',
  '/vilda_home_gabinet.css?v=4',
  '/vilda_home_gabinet.css?v=5',
  '/vilda_home_gabinet.css?v=6',
  '/vilda_home_gabinet.css?v=7',
  '/vilda_home_gabinet.css?v=8',
  '/vilda_home_gabinet.css?v=9',
  '/vilda_home_gabinet.css?v=10',
  '/vilda_home_gabinet.css?v=11',
  '/vilda_home_gabinet.css?v=12',
  '/vilda_home_gabinet.css?v=13',
  '/vilda_home_gabinet.css?v=14',
  '/vilda_home_gabinet.css?v=15',
  '/vilda_home_gabinet.css?v=16',
  '/vilda_home_gabinet.css?v=17',
  '/vilda_home_gabinet.css?v=18',
  '/vilda_home_gabinet.css?v=19',
  '/vilda_home_gabinet.css?v=20',
  '/vilda_home_gabinet.css?v=21',
  '/vilda_home_gabinet.css?v=22',
  '/vilda_home_gabinet.css?v=23',
  '/vilda_home_gabinet.css?v=24',
  '/vilda_home_gabinet.css?v=25',
  '/vilda_home_gabinet.css?v=26',
  '/vilda_home_gabinet.css?v=27',
  '/vilda_home_gabinet.css?v=28',
  '/vilda_home_gabinet.css?v=29',
  '/vilda_home_gabinet_start.css?v=1',
  '/vilda_home_gabinet_start.css?v=2',
  '/vilda_home_gabinet_start.css?v=3',
  '/vilda_home_gabinet_start.css?v=4',
  '/vilda_home_gabinet_start.css?v=5',
  '/vilda_home_gabinet_start.css?v=6',
  '/vilda_home_gabinet_start.css?v=7',
  '/vilda_home_gabinet_start.css?v=8',
  '/vilda_home_gabinet_start.css?v=9',
  '/vilda_home_gabinet_start.css?v=10',
  '/vilda_home_gabinet_start.css?v=11',
  '/vilda_home_gabinet_start.css?v=12',
  '/vilda_home_gabinet_start.css?v=13',
  '/vilda_home_gabinet_start.css?v=14',
  '/vilda_home_gabinet_start.css?v=15',
  '/vilda_home_gabinet_start.css?v=16',
  '/vilda_home_gabinet_start.css?v=17',
  '/vilda_home_gabinet_start.css?v=18',
  '/vilda_home_gabinet_start.css?v=19',
  '/vilda_home_gabinet_start.css?v=20',
  '/vilda_home_gabinet_start.css?v=21',
  '/vilda_home_gabinet_quick.js?v=1',
  '/vilda_home_gabinet_start.js?v=1',
  '/vilda_home_gabinet_start.js?v=2',
  '/vilda_home_gabinet_start.js?v=3',
  '/vilda_home_gabinet_start.js?v=4',
  '/vilda_home_gabinet_start.js?v=5',
  '/vilda_home_gabinet_start.js?v=6',
  '/vilda_home_gabinet_start.js?v=7',
  '/vilda_home_gabinet_start.js?v=8',
  '/vilda_home_gabinet_start.js?v=9',
  '/vilda_home_gabinet_start.js?v=10',
  '/vilda_home_gabinet_start.js?v=11',
  '/vilda_home_gabinet_start.js?v=12',
  '/vilda_home_gabinet_start.js?v=13',
  '/vilda_home_gabinet_start.js?v=14',
  '/vilda_home_gabinet_start.js?v=15',
  '/vilda_home_gabinet_start.js?v=16',
  '/vilda_home_gabinet_start.js?v=17',
  '/vilda_home_gabinet_start.js?v=18',
  '/vilda_home_gabinet_start.js?v=19',
  '/vilda_home_gabinet_start.js?v=20',
  '/vilda_home_gabinet_start.js?v=21',
  '/vilda_home_gabinet_start.js?v=22',
  '/vilda_home_gabinet_start.js?v=23',
  '/vilda_home_gabinet_start.js?v=24',
  '/vilda_home_gabinet_start.js?v=25',
  '/vilda_home_gabinet_start.js?v=26',
  '/vilda_home_gabinet_start.js?v=27',
  '/vilda_home_gabinet_start.js?v=28',
  '/vilda_home_gabinet_start.js?v=29',
  '/vilda_home_gabinet_start.js?v=30',
  '/vilda_home_encounter.js?v=1',
  '/vilda_home_encounter.js?v=2',
  '/vilda_home_encounter.js?v=3',
  '/vilda_home_encounter.js?v=4',
  '/vilda_home_encounter.js?v=5',
  '/vilda_home_encounter.js?v=6',
  '/vilda_home_encounter.js?v=7',
  '/vilda_home_encounter.js?v=8',
  '/vilda_home_encounter.js?v=9',
  '/vilda_home_encounter.js?v=10',
  '/vilda_home_encounter.js?v=11',
  '/vilda_home_encounter.js?v=12',
  '/vilda_home_encounter.js?v=13',
  '/vilda_home_encounter.js?v=14',
  '/vilda_home_encounter.js?v=15',
  '/vilda_home_encounter.js?v=16',
  '/vilda_home_encounter.js?v=17',
  '/vilda_home_encounter.js?v=18',
  '/vilda_home_encounter.js?v=19',
  '/vilda_home_encounter.js?v=20',
  '/vilda_home_encounter.js?v=21',
  '/vilda_home_encounter.js?v=22',
  '/vilda_home_encounter.js?v=23',
  '/vilda_home_encounter.js?v=24',
  '/vilda_home_encounter.js?v=25',
  '/vilda_home_encounter.js?v=26',
  '/vilda_home_encounter.js?v=27',
  '/vilda_home_encounter.js?v=28',
  '/vilda_home_encounter.js?v=29',
  '/vilda_home_encounter.js?v=30',
  '/vilda_home_encounter.js?v=31',
  '/vilda_home_encounter.js?v=32',
  '/vilda_home_encounter.js?v=33',
  '/vilda_home_encounter.js?v=34',
  '/vilda_home_encounter.js?v=35',
  '/vilda_home_encounter.js?v=36',
  '/vilda_home_encounter.js?v=37',
  '/vilda_home_encounter.js?v=38',
  '/vilda_home_encounter.js?v=39',
  '/vilda_home_encounter.js?v=40',
  '/vilda_home_encounter.js?v=41',
  '/vilda_home_encounter.js?v=42',
  '/vilda_home_encounter.js?v=43',
  '/vilda_home_encounter.js?v=44',
  '/vilda_home_encounter.js?v=45',
  '/vilda_home_encounter.js?v=46',
  '/vilda_home_encounter.js?v=47',
  '/vilda_home_gabinet.js?v=1',
  '/vilda_home_gabinet.js?v=2',
  '/vilda_home_gabinet.js?v=3',
  '/vilda_home_gabinet.js?v=4',
  '/vilda_home_gabinet.js?v=5',
  '/vilda_home_gabinet.js?v=6',
  '/vilda_home_gabinet.js?v=7',
  '/vilda_home_gabinet.js?v=8',
  '/vilda_home_gabinet.js?v=9',
  '/vilda_home_gabinet.js?v=10',
  '/vilda_home_gabinet.js?v=11',
  '/vilda_home_gabinet.js?v=12',
  '/vilda_home_gabinet.js?v=13',
  '/vilda_home_gabinet.js?v=14',
  '/vilda_home_gabinet.js?v=15',
  '/vilda_home_gabinet.js?v=16',
  '/vilda_home_gabinet.js?v=17',
  '/vilda_home_gabinet.js?v=18',
  '/vilda_home_gabinet.js?v=19',
  '/vilda_home_gabinet.js?v=20',
  '/vilda_home_gabinet.js?v=21',
  '/vilda_home_gabinet.js?v=22',
  '/vilda_home_gabinet.js?v=23',
  '/vilda_home_gabinet.js?v=24',
  '/vilda_home_gabinet.js?v=25',
  '/vilda_home_gabinet.js?v=26',
  '/vilda_home_gabinet.js?v=27',
  '/vilda_home_gabinet.js?v=28',
  '/vilda_home_gabinet.js?v=29',
  '/vilda_home_gabinet.js?v=30',
  '/vilda_home_gabinet.js?v=31',
  '/vilda_home_gabinet.js?v=32',
  '/vilda_home_gabinet.js?v=33',
  '/vilda_home_gabinet.js?v=34',
  '/vilda_home_gabinet.js?v=35',
  '/vilda_home_gabinet.js?v=36',
  '/vilda_home_gabinet.js?v=37',
  '/vilda_home_gabinet.js?v=38',
  '/vilda_home_gabinet.js?v=39',
  '/vilda_home_gabinet.js?v=40',
  '/vilda_home_gabinet.js?v=41',
  '/vilda_home_gabinet.js?v=42',
  '/vilda_home_gabinet.js?v=43',
  '/vilda_home_gabinet.js?v=44',
  '/vilda_home_gabinet.js?v=45',
  '/vilda_home_gabinet.js?v=46',
  '/vilda_home_gabinet.js?v=47',
  '/vilda_home_gabinet.js?v=48',
  '/vilda_home_gabinet.js?v=49',
  '/vilda_home_gabinet.js?v=50',
  '/vilda_home_gabinet.js?v=51',
  '/vilda_home_gabinet.js?v=52',
  '/vilda_home_gabinet.js?v=53',
  '/vilda_home_gabinet.js?v=54',
  '/vilda_home_gabinet.js?v=55',
  '/vilda_home_gabinet.js?v=56',
  '/vilda_home_gabinet.js?v=57',
  '/vilda_home_gabinet.js?v=58',
  '/vilda_home_gabinet.js?v=59',
  '/vilda_home_gabinet.js?v=60',
  '/vilda_home_gabinet.js?v=61',
  '/vilda_home_gabinet.js?v=62',
  '/vilda_home_gabinet.js?v=63',
  '/vilda_home_gabinet.js?v=64',
  '/vilda_home_gabinet.js?v=65',
  '/vilda_home_gabinet.js?v=66',
  '/vilda_home_gabinet.js?v=67',
  '/vilda_home_visit_scene.css?v=1',
  '/vilda_home_visit_scene.css?v=2',
  '/vilda_home_visit_scene.css?v=3',
  '/vilda_home_visit_detail.css?v=1',
  '/vilda_home_visit_detail.css?v=2',
  '/vilda_home_visit_projection.js?v=1',
  '/vilda_home_visit_projection.js?v=2',
  '/vilda_home_visit_projection.js?v=3',
  '/vilda_home_visit_projection.js?v=4',
  '/vilda_home_visit_scene.js?v=1',
  '/vilda_home_visit_scene.js?v=2',
  '/vilda_home_visit_scene.js?v=3',
  '/vilda_home_visit_detail.js?v=1',
  '/vilda_home_visit_detail.js?v=2',
  '/vilda_home_visit_detail.js?v=3',
  '/vilda_home_visit_detail.js?v=4',
  '/vilda_home_visit_detail.js?v=5',
  '/vilda_home_visit_detail.js?v=6',
  '/vilda_home_visit_detail.js?v=7',
  '/vilda_home_visit_detail.js?v=8',
  '/vilda_home_visit_history.js?v=1',
  '/vilda_home_visit_history.js?v=2',
  '/vilda_home_visit_history.js?v=3',
  '/vilda_home_visit_history.js?v=4',
  '/vilda_home_visit_history.js?v=5',
  '/vilda_home_visit_history.js?v=6',
  '/vilda_home_visit_history.js?v=7',
  '/vilda_home_visit_history.js?v=8',
  '/vilda_home_visit_history.js?v=9',
  '/vilda_home_visit_history.js?v=10',
  '/vilda_home_visit_comparison_model.js?v=1',
  '/vilda_home_visit_comparison_model.js?v=2',
  '/vilda_home_visit_comparison_model.js?v=3',
  '/vilda_home_visit_comparison_model.js?v=4',
  '/vilda_home_visit_comparison_model.js?v=5',
  '/vilda_home_comparison_clinical.js?v=1',
  '/vilda_home_comparison_clinical.js?v=2',
  '/vilda_home_comparison_clinical.js?v=3',
  '/vilda_home_comparison_clinical.js?v=4',
  '/vilda_home_comparison_clinical.js?v=5',
  '/vilda_home_comparison_clinical.js?v=6',
  '/vilda_home_visit_comparison.js?v=1',
  '/vilda_home_visit_comparison.js?v=2',
  '/vilda_home_visit_comparison.js?v=3',
  '/vilda_home_visit_comparison.js?v=4',
  '/vilda_home_visit_comparison.js?v=5',
  '/vilda_home_visit_comparison.js?v=6',
  '/vilda_home_visit_comparison.js?v=7',
  '/vilda_home_visit_comparison.css?v=1',
  '/vilda_home_visit_comparison.css?v=2',
  '/vilda_home_visit_comparison.css?v=3',
  '/vilda_home_visit_comparison.css?v=4',
  '/vilda_home_visit_comparison.css?v=5',
  '/vilda_home_visit_comparison.css?v=6',
  '/vilda_home_workspace.js?v=1',
  '/vilda_home_workspace.js?v=2',
  '/vilda_home_workspace.js?v=3',
  '/vilda_home_workspace.js?v=4',
  '/vilda_home_workspace.js?v=5',
  '/vilda_home_workspace.js?v=6',
  '/vilda_home_workspace.js?v=7',
  '/vilda_home_workspace.js?v=8',
  '/vilda_home_workspace.js?v=9',
  '/vilda_home_workspace.js?v=10',
  '/vilda_home_workspace.js?v=11',
  '/vilda_home_workspace.js?v=12',
  '/vilda_home_workspace.js?v=13',
  '/vilda_home_workspace.js?v=14',
  '/vilda_home_workspace.js?v=15',
  '/vilda_home_workspace.js?v=16',
  '/vilda_home_workspace.js?v=17',
  '/vilda_home_workspace.js?v=18',
  '/vilda_home_workspace.css?v=1',
  '/vilda_home_workspace.css?v=2',
  '/vilda_home_workspace.css?v=3',
  '/vilda_home_workspace.css?v=4',
  '/vilda_home_workspace.css?v=5',
  '/vilda_home_workspace.css?v=6',
  '/vilda_home_workspace.css?v=7',
  '/vilda_home_workspace.css?v=8',
  '/vilda_home_workspace.css?v=9',
  '/vilda_home_workspace.css?v=10',
  '/vilda_home_workspace.css?v=11',
  '/vilda_home_workspace.css?v=12',
  '/vilda_home_workspace.css?v=13',
  '/vilda_home_perinatal.js?v=1',
  '/vilda_home_perinatal.js?v=2',
  '/vilda_home_perinatal.js?v=3',
  '/vilda_home_perinatal.js?v=4',
  '/vilda_docpro_visit_guard.js?v=1',
  '/vilda_docpro_visit_guard.js?v=2',
  '/vilda_docpro_visit_guard.js?v=3',
  '/vilda_docpro_visit_guard.js?v=4',
  '/vilda_docpro_visit_guard.js?v=5',
  '/vilda_docpro_visit_guard.js?v=6',
  '/vilda_docpro_visit_guard.js?v=7',
  '/vilda_docpro_visit_guard.js?v=8',
  '/vilda_docpro_visit_guard.js?v=9',
  '/vilda_docpro_visit_guard.js?v=10',
  '/vilda_docpro_visit_guard.js?v=11',
  '/vilda_skok_docpro.js?v=1',
  '/vilda_skok_docpro.js?v=2',
  '/vilda_otylosc_leki_dane.js?v=1',
  '/vilda_otylosc_karta_ui.js?v=1',
  '/vilda_otylosc_karta_ui.js?v=2',
  '/vilda_otylosc_karta_ui.js?v=3',
  '/vilda_otylosc_wpisy.js?v=1',
  '/vilda_home_growth.js?v=1',
  '/vilda_home_growth.js?v=2',
  '/vilda_home_growth.js?v=3',
  '/vilda_home_growth.js?v=4',
  '/vilda_home_growth.js?v=5',
  '/vilda_home_growth.js?v=6',
  '/vilda_home_growth.js?v=7',
  '/vilda_home_growth.js?v=8',
  '/vilda_home_growth.js?v=9',
  '/vilda_home_growth.js?v=10',
  '/vilda_home_growth.js?v=11',
  '/vilda_home_growth.js?v=12',
  '/vilda_home_growth.js?v=13',
  '/vilda_home_growth.js?v=14',
  '/vilda_home_growth.js?v=15',
  '/vilda_home_growth.js?v=16',
  '/vilda_home_growth.js?v=17',
  '/vilda_home_growth.js?v=18',
  '/vilda_home_growth.js?v=19',
  '/vilda_home_growth.js?v=20',
  '/vilda_home_growth.js?v=21',
  '/vilda_home_growth.js?v=22',
  '/vilda_home_growth.js?v=23',
  '/vilda_home_dialog_history.js?v=1',
  '/vilda_home_dialog_history.js?v=2',
  '/vilda_home_dialog_history.js?v=3',
  '/vilda_home_patient_data.js?v=1',
  '/vilda_home_patient_data.js?v=2',
  '/vilda_home_patient_data.js?v=3',
  '/vilda_home_patient_data.js?v=4',
  '/vilda_home_patient_note_host.js?v=1',
  '/vilda_home_patient_note_host.js?v=2',
  '/vilda_home_patient_note_host.js?v=3',
  '/vilda_home_patient_note_host.css?v=1',
  '/vilda_home_patient.js?v=1',
  '/vilda_home_patient.js?v=2',
  '/vilda_home_patient.js?v=3',
  '/vilda_home_patient.js?v=4',
  '/vilda_home_patient.js?v=5',
  '/vilda_home_patient.js?v=6',
  '/vilda_home_patient.js?v=7',
  '/vilda_home_patient.js?v=8',
  '/vilda_home_patient.js?v=9',
  '/vilda_home_patient.js?v=10',
  '/vilda_home_patient.js?v=11',
  '/vilda_home_patient.js?v=12',
  '/vilda_home_patient.js?v=13',
  '/vilda_home_patient.js?v=14',
  '/vilda_home_patient.js?v=15',
  '/vilda_home_patient.js?v=16',
  '/vilda_home_patient.js?v=17',
  '/vilda_home_patient.css?v=1',
  '/vilda_home_patient.css?v=2',
  '/vilda_home_growth_views.js?v=1',
  '/vilda_home_growth_views.js?v=2',
  '/vilda_home_growth_views.js?v=3',
  '/vilda_home_growth_views.js?v=4',
  '/vilda_home_growth_views.js?v=5',
  '/vilda_home_growth_views.js?v=6',
  '/vilda_home_growth_views.js?v=7',
  '/vilda_home_growth_views.js?v=8',
  '/vilda_home_growth_views.js?v=9',
  '/vilda_home_growth_views.css?v=1',
  '/vilda_home_growth_views.css?v=2',
  '/vilda_home_growth_views.css?v=3',
  '/vilda_home_growth_views.css?v=4',
  '/vilda_home_growth_views.css?v=5',
  '/vilda_home_growth_views.css?v=6',
  '/vilda_home_growth_views.css?v=7',
  '/vilda_home_growth_views.css?v=8',
  '/vilda_home_growth_views.css?v=9',
  '/vilda_home_growth_views.css?v=10',
  '/vilda_home_growth_views.css?v=11',
  '/vilda_home_growth_views.css?v=12',
  '/vilda_home_growth_views.css?v=13',
  '/vilda_home_growth_views.css?v=14',
  '/vilda_home_growth_views.css?v=15',
  '/vilda_home_growth_views.css?v=16',
  '/vilda_home_growth_views.css?v=17',
  '/vilda_home_growth_views.css?v=18',
  '/vilda_home_growth_charts.js?v=1',
  '/vilda_home_growth_charts.js?v=2',
  '/vilda_home_growth_charts.js?v=3',
  '/vilda_home_growth_charts.js?v=4',
  '/vilda_home_growth_charts.js?v=5',
  '/vilda_home_growth_charts.js?v=6',
  '/vilda_home_tools.css?v=1',
  '/vilda_home_tools.css?v=2',
  '/vilda_home_tools.css?v=3',
  '/vilda_home_tools.css?v=4',
  '/vilda_home_tools.css?v=5',
  '/vilda_home_tools.css?v=6',
  '/vilda_home_tools.css?v=7',
  '/vilda_home_tools.js?v=1',
  '/vilda_home_tools.js?v=2',
  '/vilda_home_tools.js?v=3',
  '/vilda_home_tools.js?v=4',
  '/vilda_home_tools.js?v=5',
  '/vilda_home_tools.js?v=6',
  '/vilda_home_tools.js?v=7',
  '/vilda_home_tools.js?v=8',
  '/vilda_home_tools.js?v=9',
  '/vilda_home_tools.js?v=10',
  '/vilda_home_tools.js?v=11',
  '/vilda_home_tools.js?v=12',
  '/vilda_home_tools_vitals.js?v=1',
  '/vilda_home_tools_vitals.js?v=2',
  '/vilda_home_tools_vitals.js?v=3',
  '/vilda_home_tools_anthropometry.js?v=1',
  '/vilda_home_tools_anthropometry.js?v=2',
  '/vilda_home_tools_anthropometry.js?v=3',
  '/vilda_home_tools_nutrition.js?v=1',
  '/vilda_home_tools_nutrition.js?v=2',
  '/vilda_home_tools_intake.js?v=1',
  '/vilda_home_tools_intake.js?v=2',
  '/vilda_home_tools_intake.js?v=3',
  '/vilda_home_tools_intake.js?v=4',
  '/vilda_home_tools_intake.js?v=5',
  '/vilda_home_tools_intake.js?v=6',
  '/vilda_home_tools_intake.js?v=7',
  '/vilda_home_tools_intake.js?v=8',
  '/vilda_home_tools_intake.js?v=9',
  '/vilda_home_diet.js?v=1',
  '/vilda_home_diet.js?v=2',
  '/vilda_home_diet.js?v=3',
  '/vilda_home_diet.js?v=4',
  '/vilda_home_diet.js?v=5',
  '/vilda_home_diet.js?v=6',
  '/vilda_home_diet.js?v=7',
  '/vilda_home_diet.js?v=8',
  '/vilda_home_diet.js?v=9',
  '/vilda_home_diet.js?v=10',
  '/vilda_home_diet.js?v=11',
  '/vilda_home_diet_bmi.css?v=1',
  '/vilda_home_diet.css?v=1',
  '/vilda_home_diet.css?v=2',
  '/vilda_home_diet.css?v=3',
  '/vilda_home_diet.css?v=4',
  '/vilda_home_diet.css?v=5',
  '/vilda_home_diet.css?v=6',
  '/vilda_sga_birth_results.css?v=1',
  '/qrcode.min.js?v=1',
  '/vilda_chrome.js?v=8',
  '/vilda_chrome.js?v=11',
  '/vilda_chrome.js?v=12',
  '/vilda_chrome.js?v=13',
  '/vilda_chrome.js?v=14',
  '/vilda_chrome.js?v=15',
  '/vilda_chrome.js?v=16',
  '/vilda_chrome.js?v=17',
  '/vilda_chrome.js?v=18',
  '/vilda_chrome.js?v=19',
  '/vilda_chrome.js?v=20',
  '/vilda_chrome.js?v=21',
  '/vilda_chrome.js?v=22',
  '/vilda_chrome.js?v=23',
  '/vilda_chrome.js?v=24',
  '/vilda_chrome.js?v=25',
  '/vilda_chrome.js?v=26',
  '/vilda_chrome.js?v=27',
  '/vilda_chrome.js?v=28',
  '/vilda_chrome.js?v=29',
  '/vilda_chrome.js?v=31',
  '/vilda_chrome.js?v=32',
  '/vilda_chrome.js?v=33',
  '/vilda_chrome.js?v=34',
  '/vilda_chrome.js?v=35',
  '/vilda_chrome.js?v=36',
  '/vilda_chrome.js?v=37',
  '/vilda_chrome.js?v=38',
  '/vilda_chrome.js?v=39',
  '/vilda_chrome.js?v=40',
  '/vilda_chrome.js?v=41',
  '/vilda_chrome.js?v=42',
  '/vilda_chrome.js?v=43',
  '/vilda_chrome.js?v=44',
  '/vilda_chrome.js?v=45',
  '/vilda_chrome.js?v=46',
  '/vilda_chrome.js?v=47',
  '/vilda_chrome.js?v=48',
  '/vilda_chrome.js?v=49',
  '/vilda_chrome.js?v=50',
  '/vilda_chrome.js?v=53',
  '/vilda_chrome.js?v=54',
  '/vilda_chrome.js?v=55',
  '/vilda_chrome.js?v=56',
  '/vilda_chrome.js?v=57',
  '/vilda_chrome.js?v=58',
  '/vilda_chrome.js?v=59',
  '/vilda_chrome.js?v=60',
  '/vilda_chrome.js?v=61',
  '/vilda_chrome.js?v=62',
  '/vilda_chrome.js?v=63',
  '/vilda_chrome.js?v=64',
  '/vilda_chrome.js?v=65',
  '/vilda_chrome.js?v=66',
  '/vilda_chrome.js?v=67',
  '/vilda_chrome.js?v=68',
  '/vilda_chrome.js?v=69',
  '/vilda_chrome.js?v=70',
  '/vilda_chrome.js?v=71',
  '/vilda_chrome.js?v=72',
  '/vilda_chrome.js?v=73',
  '/vilda_chrome.js?v=74',
  '/vilda_chrome.js?v=75',
  '/vilda_chrome.js?v=76',
  '/vilda_chrome.js?v=77',
  '/vilda_chrome.js?v=78',
  '/vilda_chrome.js?v=79',
  '/vilda_chrome.js?v=80',
  '/vilda_chrome.js?v=81',
  '/vilda_chrome.js?v=82',
  '/vilda_chrome.js?v=83',
  '/vilda_chrome.js?v=84',
  '/vilda_chrome.js?v=85',
  '/vilda_chrome.js?v=86',
  '/vilda_chrome.js?v=87',
  '/vilda_chrome.js?v=88',
  '/vilda_chrome.js?v=89',
  '/vilda_chrome.js?v=90',
  '/vilda_chrome.js?v=91',
  '/vilda_chrome.js?v=92',
  '/vilda_chrome.js?v=93',
  '/vilda_chrome.js?v=94',
  '/vilda_chrome.js?v=95',
  '/vilda_chrome.js?v=96',
  '/vilda_chrome.js?v=97',
  '/vilda_chrome.js?v=98',
  '/vilda_chrome.js?v=99',
  '/vilda_chrome.js?v=100',
  '/vilda_chrome.js?v=101',
  '/vilda_chrome.js?v=102',
  '/vilda_chrome.js?v=103',
  '/vilda_chrome.js?v=104',
  '/vilda_chrome.js?v=105',
  '/vilda_chrome.js?v=106',
  '/vilda_chrome.js?v=107',
  '/vilda_chrome.js?v=108',
  '/vilda_chrome.js?v=109',
  '/vilda_chrome.js?v=110',
  '/vilda_chrome.js?v=111',
  '/vilda_chrome.js?v=112',
  '/vilda_chrome.js?v=113',
  '/vilda_chrome.js?v=114',
  '/vilda_chrome.js?v=115',
  '/vilda_chrome.js?v=116',
  '/vilda_chrome.js?v=117',
  '/vilda_chrome.js?v=118',
  '/vilda_chrome.js?v=119',
  '/vilda_chrome.js?v=120',
  '/vilda_chrome.js?v=121',
  '/vilda_chrome.js?v=122',
  '/vilda_chrome.js?v=123',
  '/vilda_chrome.js?v=124',
  '/vilda_chrome.js?v=125',
  '/vilda_chrome.js?v=126',
  '/vilda_chrome.js?v=127',
  '/vilda_chrome.js?v=128',
  '/vilda_chrome.js?v=129',
  '/vilda_chrome.js?v=130',
  '/vilda_chrome.js?v=131',
  '/vilda_chrome.js?v=132',
  '/vilda_chrome.js?v=133',
  '/vilda_chrome.js?v=134',
  '/vilda_chrome.js?v=135',
  '/vilda_chrome.js?v=136',
  '/vilda_chrome.js?v=137',
  '/vilda_chrome.js?v=138',
  '/vilda_chrome.js?v=139',
  '/vilda_chrome.js?v=140',
  '/vilda_chrome.js?v=141',
  '/vilda_chrome.js?v=142',
  '/vilda_chrome.js?v=143',
  '/vilda_chrome.js?v=144',
  '/vilda_chrome.js?v=145',
  '/vilda_chrome.js?v=146',
  '/vilda_chrome.js?v=147',
  '/vilda_chrome.js?v=148',
  '/vilda_chrome.js?v=149',
  '/vilda_chrome.js?v=150',
  '/vilda_chrome.js?v=151',
  '/vilda_chrome.js?v=152',
  '/vilda_chrome.js?v=153',
  '/vilda_chrome.js?v=154',
  '/vilda_chrome.js?v=155',
  '/vilda_chrome.js?v=156',
  '/vilda_chrome.js?v=157',
  '/vilda_chrome.js?v=158',
  '/vilda_chrome.js?v=159',
  '/vilda_chrome.js?v=160',
  '/vilda_chrome.js?v=161',
  '/vilda_chrome.js?v=162',
  '/vilda_chrome.js?v=163',
  '/vilda_chrome.js?v=164',
  '/vilda_chrome.js?v=165',
  '/vilda_chrome.js?v=166',
  '/vilda_chrome.js?v=167',
  '/vilda_chrome.js?v=168',
  '/vilda_chrome.js?v=169',
  '/vilda_chrome.js?v=170',
  '/vilda_chrome.js?v=171',
  '/vilda_chrome.js?v=172',
  '/vilda_chrome.js?v=173',
  '/vilda_chrome.js?v=174',
  '/vilda_chrome.js?v=175',
  '/vilda_chrome.js?v=176',
  '/vilda_chrome.js?v=177',
  '/vilda_chrome.js?v=178',
  '/vilda_chrome.js?v=179',
  '/vilda_chrome.js?v=180',
  '/vilda_chrome.js?v=181',
  '/vilda_chrome.js?v=182',
  '/vilda_chrome.js?v=183',
  '/vilda_chrome.js?v=184',
  '/vilda_chrome.js?v=185',
  '/vilda_chrome.js?v=186',
  '/vilda_chrome.js?v=187',
  '/vilda_chrome.js?v=188',
  '/vilda_chrome.js?v=189',
  '/vilda_chrome.js?v=190',
  '/vilda_chrome.js?v=191',
  '/vilda_chrome.js?v=192',
  '/vilda_chrome.js?v=193',
  '/vilda_chrome.js?v=194',
  '/vilda_chrome.js?v=195',
  '/vilda_chrome.js?v=196',
  '/vilda_chrome.js?v=197',
  '/vilda_chrome.js?v=198',
  '/vilda_chrome.js?v=199',
  '/vilda_chrome.js?v=200',
  '/vilda_chrome.js?v=201',
  '/vilda_chrome.js?v=202',
  '/vilda_chrome.js?v=203',
  '/vilda_chrome.js?v=204',
  '/vilda_chrome.js?v=205',
  '/vilda_chrome.js?v=206',
  '/vilda_chrome.js?v=207',
  '/vilda_chrome.js?v=208',
  '/vilda_chrome.js?v=209',
  '/vilda_chrome.js?v=210',
  '/vilda_chrome.js?v=211',
  '/vilda_chrome.js?v=212',
  '/vilda_chrome.js?v=213',
  '/vilda_chrome.js?v=214',
  '/vilda_chrome.js?v=215',
  '/vilda_chrome.js?v=216',
  '/vilda_chrome.js?v=217',
  '/vilda_chrome.js?v=218',
  '/vilda_chrome.js?v=219',
  '/vilda_chrome.js?v=220',
  '/vilda_chrome.js?v=221',
  '/vilda_chrome.js?v=222',
  '/vilda_chrome.js?v=223',
  '/vilda_chrome.js?v=224',
  '/vilda_chrome.js?v=225',
  '/vilda_chrome.js?v=226',
  '/vilda_chrome.js?v=227',
  '/vilda_chrome.js?v=228',
  '/vilda_chrome.js?v=229',
  '/vilda_chrome.js?v=230',
  '/vilda_chrome.js?v=231',
  '/vilda_chrome.js?v=232',
  '/vilda_chrome.js?v=233',
  '/vilda_chrome.js?v=234',
  '/vilda_chrome.js?v=235',
  '/vilda_chrome.js?v=236',
  '/vilda_chrome.js?v=237',
  '/vilda_chrome.js?v=238',
  '/vilda_chrome.js?v=239',
  '/vilda_chrome.js?v=240',
  '/vilda_chrome.js?v=241',
  '/vilda_chrome.js?v=242',
  '/vilda_chrome.js?v=243',
  '/vilda_chrome.js?v=244',
  '/vilda_chrome.js?v=245',
  '/vilda_chrome.js?v=246',
  '/vilda_chrome.js?v=247',
  '/vilda_chrome.js?v=248',
  '/vilda_chrome.js?v=249',
  '/vilda_chrome.js?v=250',
  '/vilda_chrome.js?v=251',
  '/vilda_chrome.js?v=252',
  '/vilda_chrome.js?v=253',
  '/vilda_chrome.js?v=254',
  '/vilda_chrome.js?v=255',
  '/vilda_chrome.js?v=256',
  '/vilda_chrome.js?v=257',
  '/vilda_chrome.js?v=258',
  '/vilda_chrome.js?v=259',
  '/vilda_chrome.js?v=260',
  '/vilda_chrome.js?v=261',
  '/vilda_chrome.js?v=262',
  '/vilda_chrome.js?v=263',
  '/vilda_chrome.js?v=264',
  '/vilda_chrome.js?v=265',
  '/vilda_chrome.js?v=266',
  '/vilda_chrome.js?v=267',
  '/vilda_chrome.js?v=268',
  '/vilda_chrome.js?v=269',
  '/vilda_chrome.js?v=270',
  '/vilda_chrome.js?v=271',
  '/vilda_chrome.js?v=272',
  '/vilda_chrome.js?v=273',
  '/vilda_chrome.js?v=274',
  '/vilda_chrome.js?v=275',
  '/vilda_chrome.js?v=276',
  '/vilda_chrome.js?v=277',
  '/vilda_chrome.js?v=278',
  '/vilda_chrome.js?v=279',
  '/vilda_chrome.js?v=280',
  '/vilda_chrome.js?v=281',
  '/vilda_chrome.js?v=282',
  '/vilda_chrome.js?v=283',
  '/vilda_chrome.js?v=284',
  '/vilda_chrome.js?v=285',
  '/vilda_chrome.js?v=286',
  '/vilda_chrome.js?v=287',
  '/vilda_chrome.js?v=288',
  '/vilda_chrome.js?v=289',
  '/vilda_chrome.js?v=290',
  '/vilda_chrome.js?v=291',
  '/vilda_chrome.js?v=292',
  '/vilda_chrome.js?v=293',
  '/vilda_chrome.js?v=294',
  '/vilda_chrome.js?v=295',
  '/vilda_chrome.js?v=296',
  '/vilda_chrome.js?v=297',
  '/vilda_chrome.js?v=298',
  '/vilda_chrome.js?v=299',
  '/vilda_chrome.js?v=300',
  '/vilda_chrome.js?v=301',
  '/vilda_chrome.js?v=302',
  '/vilda_chrome.js?v=303',
  '/vilda_chrome.js?v=304',
  '/vilda_chrome.js?v=305',
  '/vilda_chrome.js?v=306',
  '/vilda_chrome.js?v=307',
  '/vilda_chrome.js?v=308',
  '/vilda_chrome.js?v=309',
  '/vilda_chrome.js?v=310',
  '/vilda_chrome.js?v=311',
  '/vilda_chrome.js?v=312',
  '/vilda_chrome.js?v=313',
  '/vilda_chrome.js?v=314',
  '/vilda_chrome.js?v=315',
  '/vilda_chrome.js?v=316',
  '/vilda_chrome.js?v=317',
  '/vilda_chrome.js?v=318',
  '/vilda_chrome.js?v=319',
  '/vilda_chrome.js?v=320',
  '/vilda_chrome.js?v=321',
  '/vilda_chrome.js?v=322',
  '/vilda_chrome.js?v=323',
  '/vilda_chrome.js?v=324',
  '/vilda_chrome.js?v=325',
  '/vilda_chrome.js?v=326',
  '/vilda_chrome.js?v=327',
  '/vilda_chrome.js?v=328',
  '/vilda_chrome.js?v=329',
  '/vilda_chrome.js?v=330',
  '/vilda_chrome.js?v=331',
  '/vilda_chrome.js?v=332',
  '/vilda_chrome.js?v=333',
  '/vilda_chrome.js?v=334',
  '/vilda_chrome.js?v=335',
  '/vilda_chrome.js?v=336',
  '/vilda_chrome.js?v=337',
  '/vilda_chrome.js?v=338',
  '/vilda_chrome.js?v=339',
  '/vilda_chrome.js?v=340',
  '/vilda_chrome.js?v=341',
  '/vilda_chrome.js?v=342',
  '/vilda_chrome.js?v=343',
  '/vilda_chrome.js?v=344',
  '/vilda_chrome.js?v=345',
  '/vilda_chrome.js?v=346',
  '/vilda_chrome.js?v=347',
  '/vilda_chrome.js?v=348',
  '/vilda_chrome.js?v=349',
  '/vilda_chrome.js?v=350',
  '/vilda_chrome.js?v=351',
  '/vilda_chrome.js?v=352',
  '/vilda_chrome.js?v=353',
  '/vilda_chrome.js?v=354',
  '/vilda_chrome.js?v=355',
  '/vilda_chrome.js?v=356',
  '/vilda_chrome.js?v=357',
  '/vilda_chrome.js?v=358',
  '/vilda_chrome.js?v=359',
  '/vilda_chrome.js?v=360',
  '/vilda_chrome.js?v=361',
  '/vilda_chrome.js?v=362',
  '/vilda_chrome.js?v=363',
  '/vilda_chrome.js?v=364',
  '/vilda_chrome.js?v=365',
  '/vilda_chrome.js?v=366',
  '/vilda_chrome.js?v=367',
  '/vilda_chrome.js?v=368',
  '/vilda_chrome.js?v=369',
  '/vilda_chrome.js?v=370',
  '/vilda_chrome.js?v=371',
  '/vilda_chrome.js?v=372',
  '/vilda_chrome.js?v=373',
  '/vilda_chrome.js?v=374',
  '/vilda_chrome.js?v=375',
  '/vilda_chrome.js?v=376',
  '/vilda_chrome.js?v=377',
  '/vilda_chrome.js?v=378',
  '/vilda_chrome.js?v=379',
  '/vilda_chrome.js?v=380',
  '/vilda_chrome.js?v=381',
  '/vilda_chrome.js?v=382',
  '/vilda_chrome.js?v=383',
  '/vilda_chrome.js?v=384',
  '/vilda_chrome.js?v=385',
  '/vilda_chrome.js?v=386',
  '/vilda_chrome.js?v=387',
  '/vilda_chrome.js?v=388',
  '/vilda_chrome.js?v=389',
  '/vilda_chrome.js?v=390',
  '/vilda_chrome.js?v=391',
  '/vilda_chrome.js?v=392',
  '/vilda_chrome.js?v=393',
  '/vilda_chrome.js?v=394',
  '/vilda_chrome.js?v=395',
  '/vilda_chrome.js?v=396',
  '/vilda_chrome.js?v=397',
  '/vilda_chrome.js?v=398',
  '/vilda_chrome.js?v=399',
  '/vilda_chrome.js?v=400',
  '/vilda_chrome.js?v=401',
  '/vilda_chrome.js?v=402',
  '/vilda_chrome.js?v=403',
  '/vilda_chrome.js?v=404',
  '/vilda_chrome.js?v=405',
  '/vilda_chrome.js?v=406',
  '/vilda_chrome.js?v=407',
  '/vilda_chrome.js?v=408',
  '/vilda_chrome.js?v=409',
  '/vilda_chrome.js?v=410',
  '/vilda_chrome.js?v=411',
  '/vilda_chrome.js?v=412',
  '/vilda_chrome.js?v=413',
  '/vilda_chrome.js?v=414',
  '/vilda_chrome.js?v=415',
  '/vilda_chrome.js?v=416',
  '/vilda_chrome.js?v=417',
  '/vilda_chrome.js?v=418',
  '/vilda_chrome.js?v=419',
  '/vilda_chrome.js?v=420',
  '/vilda_chrome.js?v=421',
  '/vilda_chrome.js?v=422',
  '/vilda_chrome.js?v=423',
  '/vilda_chrome.js?v=424',
  '/vilda_chrome.js?v=425',
  '/vilda_chrome.js?v=426',
  '/vilda_chrome.js?v=427',
  '/vilda_chrome.js?v=428',
  '/vilda_chrome.js?v=429',
  '/vilda_chrome.js?v=430',
  '/vilda_chrome.js?v=431',
  '/vilda_chrome.js?v=432',
  '/vilda_chrome.js?v=433',
  '/vilda_chrome.js?v=434',
  '/vilda_chrome.js?v=435',
  '/vilda_chrome.js?v=436',
  '/vilda_chrome.js?v=437',
  '/vilda_chrome.js?v=438',
  '/vilda_chrome.js?v=439',
  '/vilda_chrome.js?v=440',
  '/vilda_chrome.js?v=441',
  '/vilda_chrome.js?v=442',
  '/vilda_chrome.js?v=443',
  '/vilda_chrome.js?v=444',
  '/vilda_chrome.js?v=445',
  '/vilda_chrome.js?v=446',
  '/vilda_chrome.js?v=447',
  '/vilda_chrome.js?v=448',
  '/vilda_chrome.js?v=449',
  '/vilda_chrome.js?v=450',
  '/vilda_chrome.js?v=451',
  '/vilda_chrome.js?v=452',
  '/vilda_chrome.js?v=453',
  '/vilda_chrome.js?v=454',
  '/vilda_chrome.js?v=455',
  '/vilda_chrome.js?v=456',
  '/vilda_chrome.js?v=457',
  '/vilda_chrome.js?v=458',
  '/vilda_chrome.js?v=459',
  '/vilda_chrome.js?v=460',
  '/vilda_chrome.js?v=461',
  '/vilda_chrome.js?v=462',
  '/vilda_chrome.js?v=463',
  '/vilda_chrome.js?v=464',
  '/vilda_chrome.js?v=465',
  '/vilda_chrome.js?v=466',
  '/vilda_chrome.js?v=467',
  '/vilda_chrome.js?v=468',
  '/vilda_chrome.js?v=469',
  '/vilda_chrome.js?v=470',
  '/vilda_chrome.js?v=471',
  '/vilda_chrome.js?v=472',
  '/vilda_chrome.js?v=473',
  '/vilda_chrome.js?v=474',
  '/vilda_chrome.js?v=475',
  '/vilda_chrome.js?v=476',
  '/vilda_chrome.js?v=477',
  '/vilda_chrome.js?v=478',
  '/vilda_chrome.js?v=479',
  '/vilda_chrome.js?v=480',
  '/vilda_chrome.js?v=481',
  '/vilda_chrome.js?v=482',
  '/vilda_chrome.js?v=483',
  '/vilda_chrome.js?v=484',
  '/vilda_chrome.js?v=485',
  '/vilda_chrome.js?v=486',
  '/vilda_chrome.js?v=487',
  '/vilda_chrome.js?v=488',
  '/vilda_chrome.js?v=489',
  '/vilda_chrome.js?v=490',
  '/vilda_chrome.js?v=491',
  '/vilda_chrome.js?v=492',
  '/vilda_chrome.js?v=493',
  '/vilda_chrome.js?v=494',
  '/vilda_chrome.js?v=495',
  '/vilda_chrome.js?v=496',
  '/vilda_chrome.js?v=497',
  '/vilda_chrome.js?v=498',
  '/vilda_chrome.js?v=499',
  '/vilda_chrome.js?v=500',
  '/vilda_realtime.js?v=1',
  '/vilda_realtime.js?v=2',
  '/vilda_realtime.js?v=3',
  '/vilda_realtime.js?v=4',
  '/vilda_realtime.js?v=5',
  '/vilda_realtime.js?v=6',
  '/vilda_realtime.js?v=7',
  '/vilda_realtime.js?v=8',
  '/vilda_realtime.js?v=9',
  '/vilda_realtime.js?v=10',
  '/vilda_realtime.js?v=11',
  '/vilda_realtime.js?v=12',
  '/vilda_terminarz.js?v=1',
  '/vilda_terminarz.js?v=2',
  '/vilda_terminarz.js?v=3',
  '/vilda_terminarz.js?v=4',
  '/vilda_terminarz.js?v=5',
  '/vilda_terminarz.js?v=6',
  '/vilda_terminarz.js?v=7',
  '/vilda_terminarz.js?v=8',
  '/vilda_terminarz.js?v=9',
  '/vilda_terminarz.js?v=10',
  '/vilda_terminarz.js?v=11',
  '/vilda_terminarz.js?v=12',
  '/vilda_terminarz.js?v=13',
  '/vilda_terminarz.js?v=14',
  '/vilda_terminarz.js?v=15',
  '/vilda_terminarz.js?v=16',
  '/vilda_terminarz.js?v=17',
  '/vilda_terminarz.js?v=18',
  '/vilda_terminarz.js?v=19',
  '/vilda_terminarz.js?v=20',
  '/vilda_terminarz.js?v=21',
  '/vilda_terminarz.js?v=22',
  '/vilda_terminarz.js?v=23',
  '/vilda_terminarz.js?v=24',
  '/vilda_terminarz.js?v=25',
  '/vilda_terminarz.js?v=26',
  '/vilda_terminarz.js?v=27',
  '/vilda_terminarz.js?v=28',
  '/vilda_terminarz.js?v=29',
  '/vilda_terminarz.js?v=30',
  '/vilda_terminarz.js?v=31',
  '/vilda_terminarz.js?v=32',
  '/vilda_terminarz.js?v=33',
  '/vilda_terminarz.js?v=34',
  '/vilda_terminarz.js?v=35',
  '/vilda_terminarz.js?v=36',
  '/vilda_terminarz.js?v=37',
  '/vilda_terminarz.js?v=38',
  '/vilda_terminarz.js?v=39',
  '/vilda_terminarz.js?v=40',
  '/vilda_terminarz.js?v=41',
  '/vilda_terminarz.js?v=42',
  '/vilda_terminarz.js?v=43',
  '/vilda_terminarz.js?v=44',
  '/vilda_terminarz.js?v=45',
  '/vilda_terminarz.js?v=46',
  '/vilda_terminarz.js?v=47',
  '/vilda_terminarz.js?v=48',
  '/vilda_terminarz.js?v=49',
  '/vilda_terminarz.js?v=50',
  '/vilda_terminarz.js?v=51',
  '/vilda_terminarz.js?v=52',
  '/vilda_terminarz.js?v=53',
  '/vilda_terminarz.js?v=54',
  '/vilda_terminarz.js?v=55',
  '/vilda_terminarz.js?v=56',
  '/vilda_terminarz.js?v=57',
  '/vilda_terminarz.js?v=58',
  '/vilda_terminarz.js?v=59',
  '/vilda_terminarz.js?v=60',
  '/vilda_terminarz.js?v=61',
  '/vilda_terminarz.js?v=62',
  '/vilda_terminarz.js?v=63',
  '/vilda_terminarz.js?v=64',
  '/vilda_terminarz.js?v=65',
  '/vilda_terminarz.js?v=66',
  '/vilda_terminarz.js?v=67',
  '/vilda_terminarz.js?v=68',
  '/vilda_terminarz.js?v=69',
  '/vilda_terminarz.js?v=70',
  '/vilda_terminarz.js?v=71',
  '/vilda_terminarz.js?v=72',
  '/vilda_terminarz.js?v=73',
  '/vilda_terminarz.js?v=74',
  '/vilda_terminarz.js?v=75',
  '/vilda_terminarz.js?v=86',
  '/vilda_terminarz.js?v=87',
  '/vilda_terminarz.js?v=88',
  '/vilda_terminarz.js?v=89',
  '/vilda_terminarz.js?v=90',
  '/vilda_terminarz.js?v=111',
  '/vilda_terminarz.js?v=112',
  '/vilda_terminarz.js?v=113',
  '/vilda_terminarz.js?v=114',
  '/vilda_terminarz.js?v=115',
  '/vilda_terminarz.js?v=116',
  '/vilda_terminarz.js?v=117',
  '/vilda_terminarz.js?v=118',
  '/vilda_terminarz.js?v=119',
  '/vilda_terminarz.js?v=120',
  '/vilda_terminarz.js?v=121',
  '/vilda_terminarz.js?v=122',
  '/vilda_terminarz.js?v=123',
  '/vilda_terminarz.js?v=124',
  '/vilda_terminarz.js?v=125',
  '/vilda_terminarz.js?v=126',
  '/vilda_terminarz.js?v=127',
  '/vilda_terminarz.js?v=128',
  '/vilda_terminarz.js?v=129',
  '/vilda_terminarz.js?v=130',
  '/vilda_terminarz.js?v=131',
  '/vilda_terminarz.js?v=132',
  '/vilda_terminarz.js?v=133',
  '/vilda_terminarz.js?v=134',
  '/vilda_terminarz.js?v=135',
  '/vilda_terminarz.js?v=136',
  '/vilda_terminarz.js?v=137',
  '/vilda_terminarz.js?v=138',
  '/vilda_terminarz.js?v=139',
  '/vilda_terminarz.js?v=140',
  '/vilda_terminarz.js?v=141',
  '/vilda_terminarz.js?v=142',
  '/vilda_terminarz.js?v=143',
  '/vilda_terminarz.js?v=144',
  '/vilda_terminarz.js?v=145',
  '/vilda_terminarz.js?v=146',
  '/vilda_terminarz.js?v=147',
  '/vilda_terminarz.js?v=148',
  '/vilda_terminarz.js?v=149',
  '/vilda_terminarz.js?v=150',
  '/vilda_terminarz.js?v=151',
  '/vilda_terminarz.js?v=152',
  '/vilda_terminarz.js?v=153',
  '/vilda_terminarz.js?v=154',
  '/vilda_terminarz.js?v=155',
  '/vilda_terminarz.js?v=156',
  '/vilda_terminarz.js?v=161',
  '/vilda_terminarz.js?v=162',
  '/vilda_terminarz.js?v=163',
  '/vilda_terminarz.js?v=164',
  '/vilda_terminarz.js?v=165',
  '/vilda_terminarz.js?v=166',
  '/vilda_terminarz.js?v=167',
  '/vilda_terminarz.js?v=168',
  '/vilda_terminarz.js?v=169',
  '/vilda_terminarz.js?v=170',
  '/vilda_terminarz.js?v=171',
  '/vilda_terminarz.js?v=172',
  '/vilda_terminarz.js?v=173',
  '/vilda_terminarz.js?v=174',
  '/vilda_terminarz.js?v=175',
  '/vilda_terminarz.js?v=176',
  '/vilda_terminarz.js?v=177',
  '/vilda_terminarz.js?v=178',
  '/vilda_terminarz.js?v=179',
  '/vilda_terminarz.js?v=180',
  '/vilda_terminarz.js?v=181',
  '/vilda_terminarz.js?v=182',
  '/vilda_terminarz.js?v=183',
  '/vilda_terminarz.js?v=184',
  '/vilda_terminarz.js?v=185',
  '/vilda_terminarz.js?v=186',
  '/vilda_terminarz.js?v=187',
  '/vilda_terminarz.js?v=188',
  '/vilda_terminarz.js?v=189',
  '/vilda_terminarz.js?v=190',
  '/vilda_terminarz.js?v=191',
  '/vilda_terminarz.js?v=192',
  '/vilda_terminarz.js?v=193',
  '/vilda_terminarz.js?v=194',
  '/vilda_terminarz.js?v=195',
  '/vilda_terminarz.js?v=196',
  '/vilda_terminarz.js?v=197',
  '/vilda_terminarz.js?v=198',
  '/vilda_terminarz.js?v=199',
  '/vilda_terminarz.js?v=200',
  '/vilda_terminarz.js?v=201',
  '/vilda_terminarz.js?v=202',
  '/vilda_terminarz.js?v=203',
  '/vilda_terminarz.js?v=204',
  '/vilda_terminarz.js?v=205',
  '/vilda_terminarz.js?v=206',
  '/vilda_terminarz.js?v=207',
  '/vilda_terminarz.js?v=208',
  '/vilda_chrome.css?v=11',
  '/vilda_chrome.css?v=12',
  '/vilda_chrome.css?v=15',
  '/vilda_chrome.css?v=16',
  '/vilda_chrome.css?v=17',
  '/vilda_chrome.css?v=18',
  '/vilda_chrome.css?v=19',
  '/vilda_chrome.css?v=20',
  '/vilda_chrome.css?v=21',
  '/vilda_chrome.css?v=22',
  '/vilda_chrome.css?v=23',
  '/vilda_chrome.css?v=24',
  '/vilda_chrome.css?v=25',
  '/vilda_chrome.css?v=26',
  '/vilda_chrome.css?v=27',
  '/vilda_chrome.css?v=28',
  '/vilda_chrome.css?v=29',
  '/vilda_chrome.css?v=30',
  '/vilda_chrome.css?v=31',
  '/vilda_chrome.css?v=32',
  '/vilda_chrome.css?v=33',
  '/vilda_chrome.css?v=34',
  '/vilda_chrome.css?v=35',
  '/vilda_chrome.css?v=36',
  '/vilda_chrome.css?v=37',
  '/vilda_chrome.css?v=38',
  '/vilda_chrome.css?v=39',
  '/vilda_chrome.css?v=40',
  '/vilda_chrome.css?v=41',
  '/vilda_chrome.css?v=42',
  '/vilda_chrome.css?v=43',
  '/vilda_chrome.css?v=44',
  '/vilda_chrome.css?v=45',
  '/vilda_chrome.css?v=46',
  '/vilda_chrome.css?v=47',
  '/vilda_chrome.css?v=48',
  '/vilda_chrome.css?v=49',
  '/vilda_chrome.css?v=50',
  '/vilda_chrome.css?v=51',
  '/vilda_chrome.css?v=52',
  '/vilda_chrome.css?v=53',
  '/vilda_chrome.css?v=54',
  '/vilda_chrome.css?v=55',
  '/vilda_chrome.css?v=56',
  '/vilda_chrome.css?v=57',
  '/vilda_chrome.css?v=58',
  '/vilda_chrome.css?v=59',
  '/vilda_chrome.css?v=60',
  '/vilda_chrome.css?v=61',
  '/vilda_chrome.css?v=62',
  '/vilda_chrome.css?v=63',
  '/vilda_chrome.css?v=64',
  '/vilda_chrome.css?v=65',
  '/vilda_chrome.css?v=66',
  '/vilda_chrome.css?v=67',
  '/vilda_chrome.css?v=68',
  '/vilda_chrome.css?v=69',
  '/vilda_chrome.css?v=70',
  '/vilda_chrome.css?v=71',
  '/vilda_chrome.css?v=72',
  '/vilda_chrome.css?v=73',
  '/vilda_chrome.css?v=74',
  '/vilda_chrome.css?v=75',
  '/vilda_chrome.css?v=76',
  '/vilda_chrome.css?v=77',
  '/vilda_auth_ui.css',
  '/vilda_auth_ui.css?v=9',
  '/vilda_auth_ui.css?v=10',
  '/vilda_auth_ui.css?v=11',
  '/vilda_auth_ui.css?v=16',
  '/vilda_auth_ui.css?v=17',
  '/vilda_auth_ui.css?v=21',
  '/vilda_auth_ui.css?v=22',
  '/vilda_auth_ui.css?v=23',
  '/vilda_auth_ui.css?v=24',
  '/vilda_auth_ui.css?v=25',
  '/vilda_auth_ui.css?v=26',
  '/vilda_auth_ui.css?v=27',
  '/vilda_auth_ui.css?v=28',
  '/vilda_auth_ui.css?v=29',
  '/vilda_auth_ui.css?v=30',
  '/vilda_auth_ui.css?v=31',
  '/vilda_auth_ui.css?v=32',
  '/vilda_auth_ui.css?v=34',
  '/vilda_auth_ui.css?v=35',
  '/vilda_auth_ui.css?v=36',
  '/vilda_auth_ui.css?v=37',
  '/vilda_auth_ui.css?v=38',
  '/vilda_auth_ui.css?v=39',
  '/vilda_auth_ui.css?v=40',
  '/vilda_auth_ui.css?v=41',
  '/vilda_auth_ui.css?v=42',
  '/vilda_auth_ui.css?v=43',
  '/vilda_auth_ui.css?v=44',
  '/vilda_auth_ui.css?v=45',
  '/vilda_auth_ui.css?v=46',
  '/vilda_auth_ui.css?v=47',
  '/vilda_auth_ui.css?v=48',
  '/vilda_auth_ui.css?v=49',
  '/vilda_auth_ui.css?v=50',
  '/vilda_auth_ui.css?v=51',
  '/vilda_auth_ui.css?v=52',
  '/vilda_auth_ui.css?v=53',
  '/vilda_auth_ui.css?v=55',
  '/vilda_auth_ui.css?v=56',
  '/vilda_auth_ui.css?v=57',
  '/vilda_auth_ui.css?v=58',
  '/vilda_auth_ui.css?v=59',
  '/vilda_auth_ui.css?v=60',
  '/vilda_auth_ui.css?v=61',
  '/vilda_auth_ui.css?v=62',
  '/vilda_auth_ui.css?v=63',
  '/vilda_auth_ui.css?v=64',
  '/vilda_auth_ui.css?v=65',
  '/vilda_auth_ui.css?v=66',
  '/vilda_auth_ui.css?v=67',
  '/vilda_auth_ui.css?v=68',
  '/vilda_auth_ui.css?v=69',
  '/vilda_auth_ui.css?v=70',
  '/vilda_auth_ui.css?v=71',
  '/vilda_auth_ui.css?v=72',
  '/vilda_auth_ui.css?v=73',
  '/vilda_auth_ui.css?v=74',
  '/vilda_auth_ui.css?v=75',
  '/vilda_auth_ui.css?v=76',
  '/vilda_auth_ui.css?v=77',
  '/vilda_auth_ui.css?v=78',
  '/vilda_auth_ui.css?v=79',
  '/vilda_auth_ui.css?v=80',
  '/vilda_auth_ui.css?v=81',
  '/vilda_auth_ui.css?v=82',
  '/vilda_auth_ui.css?v=83',
  '/vilda_auth_ui.css?v=84',
  '/vilda_auth_ui.css?v=85',
  '/vilda_auth_ui.css?v=86',
  '/vilda_auth_ui.css?v=87',
  '/vilda_auth_ui.css?v=88',
  '/vilda_auth_ui.css?v=89',
  '/vilda_auth_ui.css?v=90',
  '/vilda_auth_ui.css?v=91',
  '/vilda_auth_ui.css?v=92',
  '/vilda_auth_ui.css?v=93',
  '/vilda_auth_ui.css?v=94',
  '/vilda_auth_ui.css?v=95',
  '/vilda_auth_ui.css?v=96',
  '/vilda_auth_ui.css?v=97',
  '/vilda_auth_ui.css?v=98',
  '/vilda_auth_ui.css?v=99',
  '/vilda_auth_ui.css?v=100',
  '/vilda_auth_ui.css?v=101',
  '/vilda_auth_ui.css?v=102',
  '/vilda_auth_ui.css?v=103',
  '/vilda_auth_ui.css?v=104',
  '/vilda_auth_ui.css?v=105',
  '/vilda_auth_ui.css?v=106',
  '/vilda_auth_ui.css?v=107',
  '/vilda_auth_ui.css?v=108',
  '/vilda_auth_ui.css?v=109',
  '/vilda_auth_ui.css?v=110',
  '/vilda_auth_ui.css?v=111',
  '/vilda_auth_ui.css?v=112',
  '/vilda_auth_ui.css?v=113',
  '/vilda_auth_ui.css?v=114',
  '/vilda_auth_ui.css?v=115',
  '/vilda_auth_ui.css?v=116',
  '/vilda_auth_ui.css?v=117',
  '/vilda_auth_ui.css?v=118',
  '/vilda_auth_ui.css?v=119',
  '/vilda_auth_ui.css?v=120',
  '/vilda_urodzeniowe_rozbieznosc.css?v=1',
  '/vilda_file_export.js',
  '/vilda_file_export.js?v=4',
  '/vilda_file_export.js?v=5',
  '/vilda_file_export.js?v=6',
  '/vilda_file_export.js?v=7',
  '/vilda_file_export.js?v=8',
  '/vilda_file_export.js?v=9',
  '/vilda_file_export.js?v=10',
  '/vilda_file_export.js?v=11',
  '/vilda_file_export.js?v=12',
  '/vilda_file_export.js?v=13',
  '/vilda_file_export.js?v=14',
  '/vilda_deps.js',
  '/vilda_deps.js?v=87',
  '/vilda_deps.js?v=89',
  '/vilda_deps.js?v=90',
  '/vilda_deps.js?v=91',
  '/vilda_deps.js?v=92',
  '/vilda_deps.js?v=93',
  '/vilda_deps.js?v=94',
  '/vilda_deps.js?v=95',
  '/vilda_deps.js?v=96',
  '/vilda_deps.js?v=97',
  '/vilda_deps.js?v=98',
  '/vilda_update_hooks.js',
  '/vilda_update_hooks.js?v=7',
  '/vilda_centile_chart_header.js',
  '/vilda_centile_chart_header.js?v=1',
  '/vilda_centile_chart_header.js?v=2',
  '/vilda_gh_therapy_resource_audit.js',
  '/vilda_gh_therapy_resource_audit.js?v=31',
  '/vilda_gh_therapy_resource_audit.js?v=32',
  '/vilda_gh_therapy_resource_audit.js?v=33',
  '/vilda_gh_therapy_resource_audit.js?v=34',
  '/vilda_gh_therapy_resource_audit.js?v=35',
  '/vilda_gh_therapy_resource_audit.js?v=36',
  '/vilda_gh_therapy_resource_audit.js?v=37',
  '/vilda_gh_therapy_resource_audit.js?v=38',
  '/vilda_gh_therapy_resource_audit.js?v=39',
  '/vilda_gh_therapy_resource_audit.js?v=40',
  '/vilda_gh_therapy_resource_audit.js?v=41',
  '/vilda_gh_therapy_resource_audit.js?v=42',
  '/vilda_gh_therapy_resource_audit.js?v=43',
  '/vilda_gh_therapy_resource_audit.js?v=44',
  '/vilda_gh_therapy_resource_audit.js?v=45',
  '/vilda_app_helpers.js',
  '/vilda_app_helpers.js?v=2',
  '/vilda_app_helpers.js?v=3',
  '/vilda_dymek.js?v=1',
  '/vilda_food_data.js',
  '/vilda_food_data.js?v=1',
  '/vilda_macro_practice.js',
  '/vilda_macro_practice.js?v=2',
  '/vilda_macro_practice.js?v=3',
  '/vilda_activity_burn.js',
  '/vilda_activity_burn.js?v=1',
  '/vilda_food_summary.js',
  '/vilda_food_summary.js?v=2',
  '/vilda_food_summary.js?v=3',
  '/vilda_data_import_export.js',
  '/vilda_data_import_export.js?v=18',
  '/vilda_data_import_export.js?v=19',
  '/vilda_data_import_export.js?v=21',
  '/vilda_data_import_export.js?v=22',
  '/vilda_data_import_export.js?v=25',
  '/vilda_data_import_export.js?v=26',
  '/vilda_data_import_export.js?v=28',
  '/vilda_data_import_export.js?v=29',
  '/vilda_data_import_export.js?v=30',
  '/vilda_data_import_export.js?v=31',
  '/vilda_data_import_export.js?v=32',
  '/vilda_data_import_export.js?v=33',
  '/vilda_data_import_export.js?v=34',
  '/vilda_data_import_export.js?v=35',
  '/vilda_data_import_export.js?v=36',
  '/vilda_data_import_export.js?v=37',
  '/vilda_data_import_export.js?v=38',
  '/vilda_data_import_export.js?v=39',
  '/vilda_data_import_export.js?v=40',
  '/vilda_data_import_export.js?v=41',
  '/vilda_data_import_export.js?v=42',
  '/vilda_data_import_export.js?v=43',
  '/vilda_data_import_export.js?v=44',
  '/vilda_data_import_export.js?v=45',
  '/vilda_data_import_export.js?v=46',
  '/vilda_data_import_export.js?v=47',
  '/vilda_data_import_export.js?v=48',
  '/vilda_data_import_export.js?v=49',
  '/vilda_data_import_export.js?v=50',
  '/vilda_data_import_export.js?v=51',
  '/vilda_data_import_export.js?v=52',
  '/vilda_data_import_export.js?v=53',
  '/vilda_tab_guard.js?v=1',
  '/vilda_tab_guard.js?v=2',
  '/vilda_tab_guard.js?v=3',
  '/vilda_tab_guard.js?v=4',
  '/vilda_tab_guard.js?v=5',
  '/vilda_advanced_growth.js',
  '/vilda_advanced_growth.js?v=16',
  '/vilda_advanced_growth.js?v=17',
  '/vilda_advanced_growth.js?v=18',
  '/vilda_advanced_growth.js?v=19',
  '/vilda_advanced_growth.js?v=20',
  '/vilda_advanced_growth.js?v=21',
  '/vilda_advanced_growth.js?v=22',
  '/vilda_advanced_growth.js?v=23',
  '/vilda_advanced_growth.js?v=24',
  '/vilda_advanced_growth.js?v=25',
  '/vilda_advanced_growth.js?v=26',
  '/vilda_advanced_growth.js?v=27',
  '/vilda_advanced_growth.js?v=28',
  '/vilda_advanced_growth.js?v=29',
  '/vilda_trajectory_analysis.js?v=1',
  '/vilda_trajectory_analysis.js?v=2',
  '/vilda_trajectory_analysis.js?v=3',
  '/vilda_trajectory_analysis.js?v=4',
  '/vilda_trajectory_analysis.js?v=5',
  '/vilda_trajectory_analysis.js?v=6',
  '/vilda_trajectory_analysis.js?v=7',
  '/vilda_trajectory_analysis.js?v=8',
  '/vilda_trajectory_analysis.js?v=9',
  '/vilda_trajectory_analysis.js?v=10',
  '/vilda_trajectory_analysis.js?v=11',
  '/vilda_estimated_intake.js',
  '/vilda_estimated_intake.js?v=3',
  '/vilda_estimated_intake.js?v=4',
  '/vilda_estimated_intake.js?v=5',
  '/vilda_estimated_intake.js?v=6',
  '/vilda_growth_reference_data.js',
  '/vilda_growth_reference_data.js?v=1',
  '/vilda_professional_module.js',
  '/vilda_professional_module.js?v=2',
  '/vilda_professional_module.js?v=3',
  '/vilda_professional_module.js?v=4',
  '/vilda_professional_module.js?v=5',
  '/vilda_professional_module.js?v=6',
  '/vilda_professional_module.js?v=7',
  '/vilda_professional_module.js?v=8',
  '/vilda_professional_module.js?v=9',
  '/vilda_professional_module.js?v=10',
  '/vilda_professional_module.js?v=11',
  '/vilda_professional_module.js?v=12',
  '/vilda_professional_module.js?v=13',
  '/vilda_professional_module.js?v=14',
  '/vilda_professional_module.js?v=15',
  '/vilda_professional_module.js?v=16',
  '/vilda_professional_module.js?v=17',
  '/vilda_persist_runtime.js',
  '/vilda_persist_runtime.js?v=2',
  '/vilda_persist_runtime.js?v=3',
  '/vilda_persist_runtime.js?v=4',
  '/vilda_persist_runtime.js?v=5',
  '/vilda_persist_runtime.js?v=6',
  '/vilda_persist_runtime.js?v=7',
  '/vilda_persist_runtime.js?v=8',
  '/vilda_persist_runtime.js?v=9',
  '/vilda_persist_runtime.js?v=10',
  '/vilda_persist_runtime.js?v=11',
  '/vilda_persist_runtime.js?v=12',
  '/vilda_persist_runtime.js?v=13',
  '/vilda_persist_runtime.js?v=14',
  '/vilda_persist_runtime.js?v=15',
  '/vilda_persist_runtime.js?v=16',
  '/vilda_persist_runtime.js?v=17',
  '/vilda_persist_runtime.js?v=18',
  '/vilda_persist_runtime.js?v=19',
  '/vilda_persist_runtime.js?v=20',
  '/vilda_persist_runtime.js?v=21',
  '/vilda_persist_runtime.js?v=22',
  '/vilda_persist_runtime.js?v=23',
  '/vilda_persist_runtime.js?v=24',
  '/vilda_persist_runtime.js?v=25',
  '/vilda_persist_runtime.js?v=26',
  '/vilda_persist_runtime.js?v=27',
  '/vilda_persist_runtime.js?v=28',
  '/vilda_persist_runtime.js?v=29',
  '/vilda_persist_runtime.js?v=30',
  '/vilda_persist_runtime.js?v=31',
  '/vilda_persist_runtime.js?v=32',
  '/vilda_persist_runtime.js?v=33',
  '/vilda_persist_runtime.js?v=34',
  '/vilda_persist_runtime.js?v=35',
  '/vilda_persist_runtime.js?v=36',
  '/vilda_persist_runtime.js?v=37',
  '/vilda_persist_runtime.js?v=38',
  '/vilda_persist_runtime.js?v=39',
  '/vilda_persist_runtime.js?v=40',
  '/vilda_summary_cards.js',
  '/vilda_summary_cards.js?v=2',
  '/vilda_summary_cards.js?v=3',
  '/vilda_summary_cards.js?v=4',
  '/vilda_summary_cards.js?v=5',
  '/vilda_summary_cards.js?v=6',
  '/vilda_summary_cards.js?v=7',
  '/vilda_summary_cards.js?v=8',
  '/vilda_summary_cards.js?v=9',
  '/vilda_summary_cards.js?v=10',
  '/vilda_summary_cards.js?v=11',
  '/vilda_summary_cards.js?v=12',
  '/vilda_summary_cards.js?v=13',
  '/vilda_summary_cards.js?v=14',
  '/vilda_summary_cards.js?v=15',
  '/vilda_summary_cards.js?v=16',
  '/vilda_summary_cards.js?v=17',
  '/vilda_summary_cards.js?v=18',
  '/vilda_summary_cards.js?v=19',
  '/vilda_summary_cards.js?v=20',
  '/vilda_summary_cards.js?v=21',
  '/vilda_summary_cards.js?v=22',
  '/vilda_summary_cards.js?v=23',
  '/vilda_summary_cards.js?v=24',
  '/vilda_ree_rownania_data.js',
  '/vilda_ree_rownania_data.js?v=1',
  '/vilda_ree_rownania_data.js?v=2',
  '/vilda_ree_rownania_data.js?v=3',
  '/vilda_diet_plan_ui.js',
  '/vilda_diet_plan_ui.js?v=1',
  '/vilda_diet_plan_ui.js?v=2',
  '/vilda_diet_plan_ui.js?v=3',
  '/vilda_bmi_journey.js',
  '/vilda_bmi_journey.js?v=1',
  '/vilda_bmi_journey.js?v=2',
  '/vilda_estimated_intake_ui.js',
  '/vilda_estimated_intake_ui.js?v=1',
  '/vilda_estimated_intake_ui.js?v=2',
  '/vilda_estimated_intake_ui.js?v=3',
  '/vilda_estimated_intake_runtime.js',
  '/vilda_estimated_intake_runtime.js?v=1',
  '/vilda_estimated_intake_runtime.js?v=2',
  '/vilda_estimated_intake_input_model.js',
  '/vilda_estimated_intake_input_model.js?v=1',
  '/vilda_estimated_intake_input_model.js?v=2',
  '/vilda_estimated_intake_dom_mount.js',
  '/vilda_estimated_intake_dom_mount.js?v=1',
  '/vilda_update_prep.js',
  '/vilda_update_prep.js?v=62',
  '/vilda_update_prep.js?v=63',
  '/vilda_update_prep.js?v=64',
  '/vilda_update_prep.js?v=65',
  '/vilda_update_prep.js?v=66',
  '/vilda_update_prep.js?v=67',
  '/vilda_update_prep.js?v=68',
  '/vilda_update_prep.js?v=69',
  '/app.js',
  '/app.js?v=173',
  '/app.js?v=174',
  '/app.js?v=175',
  '/app.js?v=178',
  '/app.js?v=179',
  '/app.js?v=181',
  '/app.js?v=182',
  '/app.js?v=183',
  '/app.js?v=184',
  '/app.js?v=185',
  '/app.js?v=186',
  '/app.js?v=187',
  '/app.js?v=188',
  '/app.js?v=189',
  '/app.js?v=190',
  '/app.js?v=191',
  '/vilda_terms_gate.js?v=1',
  '/vilda_terms_gate.js?v=2',
  '/vilda_wejscie.js?v=1',
  '/vilda_wejscie.js?v=2',
  '/vilda_wejscie.js?v=3',
  '/vilda_wejscie.js?v=4',
  '/vilda_wejscie.css?v=1',
  '/vilda_wejscie.css?v=2',
  '/vilda_wejscie.css?v=3',
  '/vilda_wejscie.css?v=4',
  '/vilda_save_status_indicator.js',
  '/vilda_save_status_indicator.js?v=17',
  '/vilda_save_status_indicator.js?v=18',
  '/vilda_save_status_indicator.js?v=19',
  '/vilda_save_status_indicator.js?v=20',
  '/vilda_save_status_indicator.js?v=21',
  '/vilda_save_status_indicator.js?v=22',
  '/vilda_save_status_indicator.js?v=23',
  '/vilda_save_status_indicator.js?v=24',
  '/vilda_save_status_indicator.js?v=25',
  '/vilda_save_status_indicator.js?v=26',
  '/vilda_save_status_indicator.js?v=27',
  '/vilda_save_status_indicator.js?v=28',
  '/vilda_save_status_indicator.js?v=29',
  '/vilda_save_status_indicator.js?v=30',
  '/vilda_save_status_indicator.js?v=31',
  '/vilda_save_status_indicator.js?v=32',
  '/vilda_save_status_indicator.js?v=33',
  '/vilda_save_status_indicator.js?v=34',
  '/vilda_save_status_indicator.js?v=35',
  '/vilda_save_status_indicator.js?v=36',
  '/vilda_save_status_indicator.js?v=37',
  '/vilda_save_status_indicator.js?v=38',
  '/vilda_save_status_indicator.js?v=39',
  '/vilda_save_status_indicator.js?v=40',
  '/vilda_save_status_indicator.js?v=41',
  '/vilda_save_status_indicator.js?v=42',
  '/vilda_save_status_indicator.js?v=43',
  '/vilda_save_status_indicator.js?v=44',
  '/vilda_save_status_indicator.js?v=45',
  '/vilda_save_status_indicator.js?v=46',
  '/vilda_save_status_indicator.js?v=47',
  '/vilda_save_status_indicator.js?v=48',
  '/vilda_save_status_indicator.js?v=49',
  '/vilda_save_status_indicator.js?v=50',
  '/vilda_save_status_indicator.js?v=51',
  '/vilda_save_status_indicator.js?v=52',
  '/vilda_save_status_indicator.js?v=53',
  '/vilda_save_status_indicator.js?v=54',
  '/vilda_save_status_indicator.js?v=55',
  '/vilda_save_status_indicator.js?v=56',
  '/vilda_save_status_indicator.js?v=57',
  '/vilda_save_status_indicator.js?v=58',
  '/vilda_save_status_indicator.js?v=59',
  '/vilda_save_status_indicator.js?v=60',
  '/vilda_save_status_indicator.js?v=61',
  '/vilda_save_status_indicator.js?v=62',
  '/vilda_save_status_indicator.js?v=63',
  '/vilda_save_status_indicator.js?v=64',
  '/vilda_save_status_indicator.js?v=65',
  '/vilda_save_status_indicator.js?v=66',
  '/vilda_save_status_indicator.js?v=67',
  '/vilda_save_status_indicator.js?v=68',
  '/vilda_save_status_indicator.js?v=69',
  '/vilda_save_status_indicator.js?v=70',
  '/vilda_save_status_indicator.js?v=71',
  '/vilda_save_status_indicator.js?v=72',
  '/vilda_save_status_indicator.js?v=73',
  '/vilda_unsaved_guard.js?v=1',
  '/vilda_unsaved_guard.js?v=2',
  '/vilda_unsaved_guard.js?v=3',
  '/vilda_unsaved_guard.js?v=4',
  '/vilda_unsaved_guard.js?v=5',
  '/vilda_unsaved_guard.js?v=6',
  '/vilda_unsaved_guard.js?v=7',
  '/vilda_unsaved_guard.js?v=8',
  '/vilda_unsaved_guard.js?v=9',
  '/vilda_unsaved_guard.js?v=10',
  '/vilda_unsaved_guard.js?v=11',
  '/vilda_unsaved_guard.js?v=12',
  '/vilda_unsaved_guard.js?v=13',
  '/vilda_unsaved_guard.js?v=14',
  '/vilda_unsaved_guard.js?v=15',
  '/vilda_unsaved_guard.js?v=16',
  '/vilda_unsaved_guard.js?v=17',
  '/vilda_unsaved_guard.js?v=18',
  '/vilda_unsaved_guard.js?v=19',
  '/vilda_unsaved_guard.js?v=20',
  '/vilda_unsaved_guard.js?v=21',
  '/vilda_unsaved_guard.js?v=22',
  '/vilda_unsaved_guard.js?v=23',
  '/vilda_unsaved_guard.js?v=24',
  '/vilda_unsaved_guard.js?v=25',
  '/vilda_unsaved_guard.js?v=26',
  '/vilda_unsaved_guard.js?v=27',
  '/vilda_unsaved_guard.js?v=28',
  '/vilda_clear_recovery.js?v=1',
  '/vilda_clear_recovery.js?v=2',
  '/vilda_diet_recommendations.js',
  '/vilda_diet_recommendations.js?v=3',
  '/vilda_diet_recommendations.js?v=4',
  '/vilda_patient_report.js',
  '/vilda_patient_report.js?v=4',
  '/vilda_patient_report.js?v=5',
  '/nutrition_norms.js',
  '/nutrition_norms.js?v=41',
  '/nutrition_norms.js?v=42',
  '/nutrition_norms.js?v=43',
  '/nutrition_norms.js?v=44',
  '/nutrition_norms.js?v=45',
  '/nutrition_norms.js?v=46',
  '/nutrition_norms.js?v=47',
  '/nutrition_norms.js?v=48',
  '/nutrition_norms.js?v=49',
  '/nutrition_norms.js?v=50',
  '/nutrition_norms.js?v=51',
  '/nutrition_norms.js?v=52',
  '/nutrition_micros.js',
  '/nutrition_micros.js?v=25',
  '/nutrition_micros.js?v=26',
  '/nutrition_micros.js?v=27',
  '/nutrition_micros.js?v=28',
  '/nutrition_micros.js?v=29',
  '/nutrition_micros.js?v=30',
  '/adult_vitals.js',
  '/adult_vitals.js?v=5',
  '/adult_vitals.js?v=6',
  '/ds_lms.js',
  '/ds_lms.js?v=2',
  '/ds_lms.js?v=3',
  '/ds_lms.js?v=4',
  '/vilda_down_syndrome.js?v=2',
  '/vilda_down_syndrome.js?v=3',
  '/vilda_down_syndrome.js?v=4',
  '/vilda_down_syndrome.js?v=5',
  '/vilda_down_syndrome.js?v=6',
  '/inline_index_05.js?v=4',
  '/inline_index_05.js?v=5',
  '/inline_index_05.js?v=6',
  '/inline_index_05.js?v=7',
  '/inline_docpro_03.js?v=2',
  '/inline_docpro_03.js?v=3',
  '/inline_docpro_03.js?v=4',
  '/inline_docpro_03.js?v=5',
  '/vilda_down_syndrome.js',
  '/vilda_down_syndrome.js?v=1',
  '/vilda_anorexia_risk.js',
  '/vilda_anorexia_risk.js?v=1',
  '/vilda_anorexia_risk.js?v=2',
  '/vilda_anorexia_risk.js?v=3',
  '/vilda_anorexia_risk.js?v=4',
  '/vilda_anorexia_risk.js?v=5',
  '/vilda_anorexia_risk.js?v=6',
  '/vilda_anorexia_risk.js?v=7',
  '/vilda_anorexia_risk.js?v=8',
  '/centile_data.js',
  '/bayley_pinneau_data.js',
  '/rwt_data.js',
  '/reinehr_cdgp_data.js',
  '/reinehr_cdgp_data.js?v=1',
  '/advanced_growth_kowd.js',
  '/vitalSigns.js',
  '/gh_igf_therapy.js',
  '/gh_igf_therapy.js?v=8',
  '/gh_igf_therapy.js?v=9',
  '/gh_igf_therapy.js?v=10',
  '/gh_igf_therapy.js?v=11',
  '/gh_igf_therapy.js?v=12',
  '/gh_igf_therapy.js?v=13',
  '/gh_igf_therapy.js?v=14',
  '/gh_igf_therapy.js?v=15',
  '/gh_igf_therapy.js?v=16',
  '/gh_igf_therapy.js?v=17',
  '/gh_igf_therapy.js?v=18',
  '/gh_igf_therapy.js?v=19',
  '/gh_igf_therapy.js?v=20',
  '/gh_igf_therapy.js?v=21',
  '/gh_igf_therapy.js?v=22',
  '/gh_igf_therapy.js?v=23',
  '/gh_igf_therapy.js?v=24',
  '/gh_igf_therapy.js?v=25',
  '/gh_igf_therapy.js?v=26',
  '/gh_igf_therapy.js?v=27',
  '/gh_igf_therapy.js?v=28',
  '/gh_igf_therapy.js?v=29',
  '/gh_igf_therapy.js?v=30',
  '/gh_igf_therapy.js?v=31',
  '/gh_igf_therapy.js?v=32',
  '/gh_igf_therapy.js?v=33',
  '/gh_igf_therapy.js?v=34',
  '/gh_igf_therapy.js?v=35',
  '/gh_igf_therapy.js?v=36',
  '/gh_igf_therapy.js?v=37',
  '/gh_igf_therapy.js?v=38',
  '/gh_igf_therapy.js?v=39',
  '/gh_igf_therapy.js?v=40',
  '/gh_igf_therapy.js?v=41',
  '/gh_igf_therapy.js?v=42',
  '/gh_igf_therapy.js?v=43',
  '/gh_igf_therapy.js?v=44',
  '/gh_igf_therapy.js?v=45',
  '/gh_igf_therapy.js?v=46',
  '/gh_igf_therapy.js?v=47',
  '/gh_igf_therapy.js?v=48',
  '/gh_igf_therapy.js?v=49',
  '/vilda_gh_opakowania_dane.js?v=1',
  '/vilda_gh_opakowania_dane.js?v=2',
  '/vilda_gh_opakowania.js?v=1',
  '/vilda_gh_opakowania.js?v=2',
  '/vilda_gh_dawka_dane.js?v=1',
  '/vilda_gh_dawka_dane.js?v=2',
  '/vilda_gh_dawka_dane.js?v=3',
  '/vilda_gh_dawka_dane.js?v=4',
  '/vilda_gh_dawka_dane.js?v=5',
  '/vilda_gh_dawka_dane.js?v=6',
  '/vilda_gh_dawka_dane.js?v=7',
  '/vilda_gh_dawka.js?v=1',
  '/vilda_gh_dawka.js?v=2',
  '/vilda_gh_dawka.js?v=3',
  '/vilda_gh_dawka.js?v=4',
  '/vilda_gh_dawka.js?v=5',
  '/vilda_gh_punkty.js?v=1',
  '/vilda_gh_punkty.js?v=2',
  '/vilda_gh_punkty.js?v=3',
  '/vilda_gh_punkty.js?v=4',
  '/vilda_gh_punkty.js?v=5',
  '/vilda_gh_punkty.js?v=6',
  '/vilda_gh_punkty.js?v=7',
  '/vilda_gh_punkty.js?v=8',
  '/vilda_gh_punkty.js?v=9',
  '/vilda_gh_punkty.js?v=10',
  '/vilda_gh_punkty.js?v=11',
  '/vilda_gh_punkty.js?v=12',
  '/vilda_gh_programy_dane.js?v=1',
  '/vilda_gh_programy_dane.js?v=2',
  '/vilda_gh_programy_dane.js?v=3',
  '/vilda_gh_programy_dane.js?v=4',
  '/vilda_gh_punkt_z_wiersza.js?v=1',
  '/vilda_gh_punkt_z_wiersza.js?v=2',
  '/vilda_gh_punkt_z_wiersza.js?v=3',
  '/vilda_gh_punkt_z_wiersza.js?v=4',
  '/vilda_gh_punkt_z_wiersza.js?v=5',
  '/vilda_gh_punkt_z_wiersza.js?v=6',
  '/vilda_gh_punkt_z_wiersza.js?v=7',
  '/vilda_gh_punkt_z_wiersza.js?v=8',
  '/vilda_gh_punkt_z_wiersza.js?v=9',
  '/vilda_gh_punkt_z_wiersza.js?v=10',
  '/vilda_gh_punkt_z_wiersza.js?v=11',
  '/vilda_gh_punkt_z_wiersza.js?v=12',
  '/vilda_gh_punkt_z_wiersza.js?v=13',
  '/vilda_gh_punkt_z_wiersza.js?v=14',
  '/vilda_gh_punkt_z_wiersza.js?v=15',
  '/vilda_gh_punkt_z_wiersza.css?v=1',
  '/vilda_gh_punkt_z_wiersza.css?v=2',
  '/antibiotic_therapy.js',
  '/antibiotic_therapy.js?v=10',
  '/antibiotic_therapy.js?v=11',
  '/antibiotic_therapy.js?v=12',
  '/antibiotic_therapy.js?v=13',
  '/antibiotic_therapy.js?v=14',
  '/antibiotic_therapy.js?v=15',
  '/antibiotic_therapy.js?v=16',
  '/userData.js',
  '/userData.js?v=6',
  '/userData.js?v=7',
  '/userData.js?v=8',
  '/ios26-ui.js',
  '/ios26-ui.js?v=18',
  '/ios26-ui.js?v=19',
  '/ios26-ui.js?v=20',
  '/ios26-ui.js?v=21',
  '/ios26-ui.js?v=22',
  '/ios26-ui.js?v=23',
  '/ios26-ui.js?v=24',
  '/ios26-ui.js?v=25',
  '/ios26-ui.js?v=26',
  '/ios26-ui.js?v=27',
  '/ios26-ui.js?v=28',
  '/ios26-ui.js?v=29',
  '/ios26-ui.js?v=30',
  '/ios26-ui.js?v=31',
  '/ios26-ui.js?v=32',
  '/ios26-ui.js?v=33',
  '/ios26-ui.js?v=34',
  '/ios26-ui.js?v=35',
  '/ios26-ui.js?v=36',
  '/ios26-ui.js?v=37',
  '/ios26-ui.js?v=38',
  '/ios26-ui.js?v=39',
  '/ios26-ui.js?v=40',
  '/ios26-ui.js?v=41',
  '/ios26-ui.js?v=42',
  '/ios26-ui.js?v=43',
  '/ios26-ui.js?v=44',
  '/ios26-ui.js?v=45',
  '/ios26-ui.js?v=46',
  '/ios26-ui.js?v=47',
  '/ios26-ui.js?v=48',
  '/ios26-ui.js?v=49',
  '/ios26-ui.js?v=50',
  '/ios26-ui.js?v=51',
  '/ios26-ui.js?v=52',
  '/ios26-ui.js?v=53',
  '/ios26-ui.js?v=54',
  '/ios26-ui.js?v=55',
  '/tutorial.js?v=6',
  '/tutorial.js?v=7',
  '/tutorial.js?v=8',
  '/tutorial.js?v=9',
  '/tutorial.js?v=10',
  '/bp_module.js',
  '/bp_module.js?v=4',
  '/circumference_module.js',
  '/who_head_data.js',
  '/circumference_module.js?v=15',
  '/circumference_module.js?v=16',
  '/circumference_module.js?v=17',
  '/wfh_module.js',
  '/wfh_module.js?v=1',
  '/respiratory_module.js',
  '/respiratory_module.js?v=3',
  '/sga_intergrowth_data.js',
  '/custom-fixes.js',
  '/custom-fixes.js?v=13',
  '/custom-fixes.js?v=19',
  '/custom-fixes.js?v=21',
  '/custom-fixes.js?v=22',
  '/custom-fixes.js?v=23',
  '/custom-fixes.js?v=24',
  '/custom-fixes.js?v=25',
  '/custom-fixes.js?v=26',
  '/custom-fixes.js?v=27',
  '/custom-fixes.js?v=28',
  '/custom-fixes.js?v=29',
  '/custom-fixes.js?v=30',
  '/custom-fixes.js?v=31',
  '/custom-fixes.js?v=32',
  '/custom-fixes.js?v=33',
  '/custom-fixes.js?v=34',
  '/custom-fixes.js?v=35',
  '/custom-fixes.js?v=36',
  '/custom-fixes.js?v=37',
  '/custom-fixes.js?v=38',
  '/custom-fixes.js?v=39',
  '/custom-fixes.js?v=40',
  '/custom-fixes.js?v=41',
  '/custom-fixes.js?v=42',
  '/custom-fixes.js?v=43',
  '/custom-fixes.js?v=44',
  '/custom-fixes.js?v=45',
  '/custom-fixes.js?v=46',
  '/custom-fixes.js?v=47',
  '/custom-fixes.js?v=48',
  '/custom-fixes.js?v=49',
  '/custom-fixes.js?v=50',
  '/custom-fixes.js?v=51',
  '/custom-fixes.js?v=52',
  '/custom-fixes.js?v=53',
  '/custom-fixes.js?v=54',
  '/custom-fixes.js?v=55',
  '/custom-fixes.js?v=56',
  '/custom-fixes.js?v=57',
  '/reposition.js',
  '/reposition.js?v=5',
  '/growth-basic-module.js?v=8',
  '/growth-basic-module.js?v=9',
  '/growth-basic-module.js?v=10',
  '/growth-basic-module.js?v=11',
  '/growth-basic-module.js?v=12',
  '/growth-basic-module.js?v=13',
  '/vilda_pro_access.js',
  '/vilda_pro_access.js?v=1',
  '/vilda_pro_access.js?v=2',
  '/vilda_pro_access.js?v=3',
  '/vilda_pro_access.js?v=4',
  '/vilda_pro_access.js?v=5',
  '/vilda_pro_access.js?v=6',
  '/vilda_pro_access.js?v=7',
  '/vilda_pro_access.js?v=8',
  '/vilda_pro_access.js?v=9',
  '/vilda_pro_access.js?v=10',
  '/vilda_pro_access.js?v=11',
  '/vilda_pro_access.js?v=12',
  '/vilda_pro_access.js?v=13',
  '/vilda_pro_access.js?v=14',
  '/vilda_pro_access.js?v=15',
  '/vilda_pro_access.js?v=16',
  '/vilda_pro_access.js?v=17',
  '/vilda_pro_access.js?v=18',
  '/vilda_pro_access.js?v=19',
  '/vilda_pro_ui.js',
  '/vilda_pro_ui.js?v=1',
  '/vilda_pro_ui.js?v=2',
  '/vilda_pro_ui.js?v=3',
  '/vilda_pro_ui.js?v=4',
  '/vilda_pro_ui.js?v=5',
  '/jspdf.umd.min.js?v=1',
  '/html2canvas.min.js?v=1',
  '/vilda_puberty_assessment.js?v=1',
  '/vilda_puberty_assessment.js?v=2',
  '/vilda_puberty_assessment.js?v=3',
  '/vilda_puberty_assessment_state.js?v=1',
  '/vilda_puberty_assessment_state.js?v=2',
  '/vilda_puberty_assessment_state.js?v=3',
  '/vilda_puberty_assessment_state.js?v=4',
  '/vilda_puberty_assessment_state.js?v=5',
  '/vilda_puberty_assessment_state.js?v=6',
  '/vilda_puberty_assessment_state.js?v=7',
  '/vilda_puberty_assessment_state.js?v=8',
  '/vilda_puberty_assessment_state.js?v=9',
  '/vilda_puberty_assessment_context.js?v=1',
  '/vilda_puberty_assessment_context.js?v=2',
  '/vilda_puberty_assessment_ui.js?v=1',
  '/vilda_puberty_assessment_ui.js?v=2',
  '/vilda_puberty_assessment_ui.css?v=1',
  // Wspólny układ telefonu w poziomie jest potrzebny przed pierwszym malowaniem.
  '/vilda_phone_landscape.js?v=1',
  '/vilda_phone_landscape.js?v=2',
  '/vilda_phone_landscape.js?v=3',
  '/vilda_phone_landscape.css?v=1',
  '/vilda_phone_landscape.css?v=2',
  '/vilda_home_patient_native.js?v=1',
  '/vilda_home_patient_native.js?v=2',
  '/vilda_home_patient_native.js?v=3',
  '/vilda_home_patient_native.js?v=4',
  '/vilda_home_patient_native.js?v=5',
  '/vilda_home_patient_native.js?v=6',
  '/vilda_home_patient_native.js?v=7',
  '/vilda_home_patient_native.js?v=8',
  '/vilda_home_patient_native.js?v=9',
  '/vilda_home_patient_native.js?v=10',
  '/vilda_home_patient_native.js?v=11',
  '/vilda_home_patient_native.js?v=12',
  '/vilda_home_patient_native.js?v=13',
  '/vilda_home_patient_native.js?v=14',
  '/vilda_home_patient_native.js?v=15',
  '/vilda_home_patient_native.js?v=16',
  '/vilda_home_patient_native.js?v=17',
  '/vilda_home_patient_native.js?v=18',
  '/vilda_home_patient_native.js?v=19',
  '/vilda_home_patient_native.js?v=20',
  '/vilda_home_patient_native.js?v=21',
  '/vilda_home_patient_native.js?v=22',
  '/vilda_home_patient_native.js?v=23',
  '/vilda_home_patient_native.js?v=24',
  '/vilda_home_patient_native.js?v=25',
  '/vilda_home_patient_native.js?v=26',
  '/vilda_home_patient_native.js?v=27',
  '/vilda_home_patient_native.js?v=28',
  '/vilda_home_patient_native.js?v=29',
  '/vilda_home_patient_native.js?v=30',
  '/vilda_home_patient_native.js?v=31',
  '/vilda_home_patient_native.js?v=32',
  '/vilda_home_patient_native.js?v=33',
  '/vilda_home_patient_native.js?v=34',
  '/vilda_home_patient_native.js?v=35',
  '/vilda_home_patient_native.js?v=36',
  '/vilda_home_patient_native.css?v=1',
  '/vilda_home_patient_native.css?v=2',
  '/vilda_home_patient_native.css?v=3',
  '/vilda_home_patient_native.css?v=4',
  '/vilda_home_patient_native.css?v=5',
  '/vilda_home_patient_native.css?v=6',
  '/vilda_home_patient_native.css?v=7',
  '/vilda_home_patient_native.css?v=8',
  '/vilda_home_patient_native.css?v=9',
  '/vilda_home_patient_native.css?v=10',
  '/vilda_home_patient_native.css?v=11',
  '/vilda_home_patient_native.css?v=12',
  '/vilda_home_patient_native.css?v=13',
  '/vilda_home_patient_native.css?v=14',
  '/vilda_home_patient_native.css?v=15',
  '/vilda_home_patient_native.css?v=16',
  '/vilda_patient_treatment_ui.js?v=1',
  '/vilda_patient_treatment_ui.js?v=2',
  '/vilda_patient_treatment_ui.js?v=3',
  '/vilda_patient_treatment_ui.js?v=4',
  '/vilda_patient_treatment_ui.js?v=5',
  '/vilda_patient_treatment_ui.js?v=6',
  '/vilda_patient_treatment_ui.js?v=7',
  '/vilda_patient_treatment_ui.js?v=8',
  '/vilda_patient_treatment_ui.js?v=9',
  '/vilda_patient_treatment_ui.js?v=10',
  '/vilda_patient_treatment_ui.js?v=11',
  '/vilda_patient_treatment_ui.js?v=12',
  '/vilda_patient_treatment_ui.js?v=13',
  '/vilda_patient_treatment_ui.js?v=14',
  '/vilda_patient_treatment_ui.js?v=15',
  '/vilda_patient_treatment_ui.js?v=16',
  '/vilda_patient_treatment_ui.js?v=17',
  '/vilda_patient_treatment_ui.js?v=18',
  '/vilda_patient_treatment_ui.js?v=19',
  '/vilda_patient_treatment_ui.js?v=20',
  '/vilda_patient_treatment_ui.js?v=21',
  '/vilda_patient_treatment_ui.js?v=22',
  '/vilda_patient_treatment_ui.js?v=23',
  '/vilda_patient_treatment_ui.js?v=24',
  '/vilda_patient_treatment_ui.js?v=25',
  '/vilda_patient_treatment_ui.js?v=26',
  '/vilda_patient_treatment_ui.js?v=27',
  '/vilda_patient_treatment_ui.js?v=28',
  '/vilda_patient_treatment_ui.js?v=29',
  '/vilda_patient_treatment_ui.js?v=30',
  '/vilda_patient_treatment_ui.js?v=31',
  '/vilda_patient_treatment_ui.js?v=32',
  '/vilda_patient_treatment_ui.js?v=33',
  '/vilda_patient_treatment_ui.js?v=34',
  '/vilda_patient_treatment_ui.js?v=35',
  '/vilda_patient_treatment_ui.js?v=36',
  '/vilda_patient_treatment_ui.js?v=37',
  '/vilda_patient_treatment_ui.js?v=38',
  '/vilda_patient_treatment_ui.js?v=39',
  '/vilda_patient_treatment_ui.js?v=40',
  '/vilda_patient_treatment_ui.js?v=41',
  '/vilda_patient_treatment_ui.js?v=42',
  '/vilda_patient_treatment_ui.js?v=43',
  '/vilda_patient_treatment_ui.js?v=44',
  '/vilda_patient_treatment_ui.js?v=45',
  '/vilda_patient_treatment_ui.js?v=46',
  '/vilda_patient_treatment_ui.js?v=47',
  '/vilda_patient_treatment_ui.js?v=48',
  '/vilda_patient_treatment_ui.js?v=49',
  '/vilda_patient_treatment_ui.css?v=1',
  '/vilda_patient_treatment_ui.css?v=2',
  '/vilda_patient_treatment_ui.css?v=3',
  '/vilda_patient_treatment_ui.css?v=4',
  '/vilda_patient_treatment_ui.css?v=5',
  '/vilda_patient_treatment_ui.css?v=6',
  '/vilda_patient_treatment_ui.css?v=7',
  '/vilda_patient_treatment_ui.css?v=8',
  '/vilda_patient_treatment_ui.css?v=9',
  '/vilda_patient_treatment_ui.css?v=10',
  '/vilda_patient_treatment_ui.css?v=11',
  '/vilda_patient_treatment_ui.css?v=12',
  '/vilda_patient_treatment_ui.css?v=13',
  '/vilda_patient_treatment_ui.css?v=14',
  '/vilda_patient_treatment_ui.css?v=15',
  '/vilda_patient_treatment_ui.css?v=16',
  '/vilda_patient_treatment_ui.css?v=17',
  '/vilda_patient_treatment_ui.css?v=18',
  '/vilda_patient_treatment_ui.css?v=19',
  '/vilda_patient_treatment_ui.css?v=20',
  '/vilda_patient_treatment_ui.css?v=21',
  '/vilda_patient_treatment_ui.css?v=22',
  '/vilda_patient_treatment_ui.css?v=23',
  '/vilda_patient_treatment_ui.css?v=24',
  '/vilda_patient_treatment_ui.css?v=25',
  '/vilda_patient_treatment_ui.css?v=26',
  '/vilda_patient_treatment_ui.css?v=27',
  '/vilda_patient_treatment_ui.css?v=28',
  '/vilda_gh_punkty_karta.js?v=1',
  '/vilda_gh_punkty_karta.js?v=2',
  '/vilda_gh_punkty_karta.js?v=3',
  '/vilda_gh_punkty_karta.js?v=4',
  '/vilda_gh_punkty_karta.js?v=5',
  '/vilda_gh_punkty_karta.js?v=6',
  '/vilda_gh_punkty_karta.js?v=7',
  '/vilda_gh_punkty_karta.js?v=8',
  '/vilda_gh_punkty_karta.js?v=9',
  '/vilda_gh_punkty_karta.js?v=10',
  '/vilda_gh_punkty_karta.js?v=11',
  '/vilda_gh_punkty_karta.js?v=12',
  '/vilda_gh_punkty_karta.js?v=13',
  '/vilda_gh_punkty_karta.js?v=14',
  '/vilda_gh_punkty_karta.js?v=15',
  '/vilda_gh_punkty_karta.js?v=16',
  '/vilda_gh_punkty_karta.js?v=17',
  '/vilda_gh_punkty_karta.js?v=18',
  '/vilda_gh_punkty_karta.js?v=19',
  '/vilda_gh_punkty_karta.js?v=20',
  '/vilda_gh_punkty_karta.js?v=21',
  '/vilda_gh_punkty_karta.js?v=22',
  '/vilda_gh_punkty_karta.js?v=23',
  '/vilda_gh_punkty_karta.js?v=24',
  '/vilda_gh_punkty_karta.js?v=25',
  '/vilda_gh_punkty_karta.js?v=26',
  '/vilda_gh_punkty_karta.js?v=27',
  '/vilda_gh_punkty_karta.js?v=28',
  '/vilda_gh_punkty_karta.js?v=29',
  '/vilda_gh_wydanie.js?v=1',
  '/vilda_gh_wydanie_karta.js?v=1',
  '/vilda_gh_wydanie_karta.js?v=2',
  '/vilda_gh_wydanie_karta.js?v=3',
  '/vilda_gh_wydanie_karta.js?v=4',
  '/vilda_gh_wydanie_karta.js?v=5',
  '/vilda_gh_kalkulator.js?v=1',
  '/vilda_gh_kalkulator.css?v=1',
  '/vilda_gh_kalkulator.css?v=2',
  '/vilda_gh_wskazniki.js?v=1',
  '/vilda_gh_wskazniki.js?v=2',
  '/vilda_gh_wskazniki.js?v=3',
  '/vilda_home_patient_native_note.js?v=1',
  '/vilda_home_patient_native_note.js?v=2',
  '/vilda_home_patient_native_note.js?v=3',
  '/vilda_home_patient_native_note.js?v=4',
  '/vilda_spreadsheet_export.js?v=1',
];

// Dodatkowe strony i zasoby próbujemy dociągnąć w tle podczas instalacji,
// ale ich brak nie może zablokować bezpiecznego wdrożenia nowej wersji SW.
const OPTIONAL_DOCUMENTS = [
  '/docpro.html',
  '/homa-ir.html',
  '/instrukcja.html',
  '/kalkulator-gh.html',
  '/kalkulator-klirens.html',
  '/kontakt.html',
  '/materialy-edukacyjne.html',
  '/o-aplikacji.html',
  '/steroidy.html',
  '/ustawienia.html',
  '/cukrzyca.html',
  '/omnitrope-instrukcja.html',
  '/genotropin-instrukcja.html',
  '/ngenla-instrukcja.html',
  '/przelicznik-doposilkowy-instrukcja.html',
  '/subskrypcja.html',
  '/notatki.html',
  '/terminarz.html',
  '/przelicznik-jednostek.html',
  '/app.html'
];

const OPTIONAL_ASSETS = [
  '/vilda_patients_list.js?v=1',
  '/vilda_patients_list.js?v=2',
  '/vilda_patients_list.js?v=3',
  '/vilda_patients_list.js?v=4',
  '/vilda_patients_list.js?v=5',
  '/vilda_patients_list.js?v=6',
  '/vilda_patients_list.js?v=7',
  '/vilda_patients_list.js?v=8',
  '/vilda_patients_list.js?v=9',
  '/vilda_patients_list.js?v=10',
  '/vilda_patients_list.js?v=11',
  '/vilda_patients_list.js?v=12',
  '/vilda_patients_list.js?v=13',
  '/vilda_patients_list.js?v=14',
  '/vilda_patients_list.js?v=15',
  '/vilda_patients_list.js?v=16',
  '/vilda_patients_list.js?v=17',
  '/vilda_patients_list.js?v=18',
  '/vilda_patients_list.js?v=19',
  '/vilda_patients_list.js?v=20',
  '/vilda_patients_list.js?v=21',
  '/vilda_patients_list.js?v=22',
  '/vilda_patients_list.js?v=23',
  '/vilda_patients_list.css?v=1',
  '/vilda_patients_list.css?v=2',
  '/vilda_patients_list.css?v=3',
  '/vilda_patients_list.css?v=4',
  '/vilda_patients_list.css?v=5',
  '/vilda_patients_list.css?v=6',
  '/vilda_patients_list.css?v=7',
  '/vilda_patients_list.css?v=8',
  '/vilda_patients_list.css?v=9',
  '/vilda_patients_list.css?v=10',
  '/vilda_patients_list.css?v=11',
  '/vilda_patients_list.css?v=12',
  '/vilda_patients_list.css?v=13',
  '/vilda_patients_list.css?v=14',
  '/vilda_patients_list.css?v=15',
  '/vilda_patients_list.css?v=16',
  '/vilda_patients_list.css?v=17',
  '/vilda_vault.js?v=246',
  '/vilda_vault.js?v=247',
  '/vilda_vault.js?v=248',
  '/vilda_vault.js?v=249',
  '/vilda_vault.js?v=250',
  '/vilda_vault.js?v=251',
  '/vilda_vault.js?v=252',
  '/vilda_vault.js?v=253',
  '/vilda_vault.js?v=254',
  '/vilda_vault.js?v=255',
  '/vilda_vault.js?v=256',
  '/vilda_vault.js?v=257',
  '/vilda_vault.js?v=258',
  '/vilda_vault.js?v=259',
  '/vilda_vault.js?v=260',
  '/vilda_vault.js?v=261',
  '/vilda_vault.js?v=262',
  '/vilda_vault.js?v=263',
  '/vilda_vault.js?v=264',
  '/vilda_vault.js?v=265',
  '/vilda_vault.js?v=266',
  '/vilda_vault.js?v=267',
  '/vilda_vault.js?v=268',
  '/vilda_vault.js?v=269',
  '/vilda_vault.js?v=270',
  '/vilda_vault.js?v=271',
  '/vilda_vault.js?v=272',
  '/vilda_vault.js?v=273',
  '/vilda_vault.js?v=274',
  '/vilda_vault.js?v=275',
  '/vilda_vault.js?v=276',
  '/vilda_vault.js?v=277',
  '/vilda_vault.js?v=278',
  '/vilda_vault.js?v=279',
  '/vilda_vault.js?v=280',
  '/vilda_vault.js?v=281',
  '/vilda_vault.js?v=282',
  '/vilda_vault.js?v=283',
  '/vilda_vault.js?v=284',
  '/vilda_vault.js?v=285',
  '/vilda_vault.js?v=286',
  '/vilda_vault.js?v=287',
  '/vilda_vault.js?v=288',
  '/vilda_vault.js?v=289',
  '/vilda_vault.js?v=290',
  '/vilda_vault.js?v=291',
  '/vilda_vault.js?v=292',
  '/vilda_vault.js?v=293',
  '/vilda_vault.js?v=294',
  '/vilda_vault.js?v=295',
  '/vilda_vault.js?v=296',
  '/vilda_vault.js?v=297',
  '/vilda_vault.js?v=298',
  '/vilda_vault.js?v=299',
  '/vilda_vault.js?v=300',
  '/vilda_vault.js?v=301',
  '/vilda_vault.js?v=302',
  '/vilda_vault.js?v=303',
  '/vilda_vault.js?v=304',
  '/vilda_vault.js?v=305',
  '/vilda_vault.js?v=306',
  '/vilda_vault.js?v=307',
  '/vilda_vault.js?v=308',
  '/vilda_vault.js?v=309',
  '/vilda_vault.js?v=310',
  '/vilda_vault.js?v=311',
  '/vilda_vault.js?v=312',
  '/vilda_vault.js?v=313',
  '/vilda_vault.js?v=314',
  '/vilda_vault.js?v=315',
  '/vilda_vault.js?v=316',
  '/vilda_vault.js?v=317',
  '/vilda_vault.js?v=318',
  '/vilda_vault.js?v=319',
  '/vilda_vault.js?v=320',
  '/vilda_vault.js?v=321',
  '/vilda_vault.js?v=322',
  '/vilda_vault.js?v=323',
  '/vilda_vault.js?v=324',
  '/vilda_vault.js?v=325',
  '/vilda_vault.js?v=326',
  '/vilda_vault.js?v=327',
  '/vilda_vault.js?v=328',
  '/vilda_vault.js?v=329',
  '/vilda_vault.js?v=330',
  '/vilda_vault.js?v=331',
  '/vilda_vault.js?v=332',
  '/vilda_vault.js?v=333',
  '/vilda_vault.js?v=334',
  '/vilda_vault.js?v=335',
  '/vilda_vault.js?v=336',
  '/vilda_vault.js?v=337',
  '/vilda_vault.js?v=338',
  '/vilda_vault.js?v=339',
  '/vilda_vault.js?v=340',
  '/vilda_vault.js?v=341',
  '/vilda_vault.js?v=342',
  '/vilda_vault.js?v=343',
  '/vilda_vault.js?v=344',
  '/vilda_auth_ui.js?v=535',
  '/vilda_auth_ui.js?v=536',
  '/vilda_auth_ui.js?v=537',
  '/vilda_auth_ui.js?v=538',
  '/vilda_auth_ui.js?v=539',
  '/vilda_auth_ui.js?v=540',
  '/vilda_auth_ui.js?v=541',
  '/vilda_auth_ui.js?v=542',
  '/vilda_auth_ui.js?v=543',
  '/vilda_auth_ui.js?v=544',
  '/vilda_auth_ui.js?v=545',
  '/vilda_auth_ui.js?v=546',
  '/vilda_auth_ui.js?v=547',
  '/vilda_auth_ui.js?v=548',
  '/vilda_auth_ui.js?v=549',
  '/vilda_auth_ui.js?v=550',
  '/vilda_auth_ui.js?v=551',
  '/vilda_auth_ui.js?v=552',
  '/vilda_auth_ui.js?v=553',
  '/vilda_auth_ui.js?v=554',
  '/vilda_auth_ui.js?v=555',
  '/vilda_auth_ui.js?v=556',
  '/vilda_auth_ui.js?v=557',
  '/vilda_auth_ui.js?v=558',
  '/vilda_auth_ui.js?v=559',
  '/vilda_auth_ui.js?v=560',
  '/vilda_auth_ui.js?v=561',
  '/vilda_auth_ui.js?v=562',
  '/vilda_auth_ui.js?v=563',
  '/vilda_auth_ui.js?v=564',
  '/vilda_auth_ui.js?v=565',
  '/vilda_auth_ui.js?v=566',
  '/vilda_auth_ui.js?v=567',
  '/vilda_auth_ui.js?v=568',
  '/vilda_auth_ui.js?v=569',
  '/vilda_auth_ui.js?v=570',
  '/vilda_auth_ui.js?v=571',
  '/vilda_auth_ui.js?v=572',
  '/vilda_auth_ui.js?v=573',
  '/vilda_auth_ui.js?v=574',
  '/vilda_auth_ui.js?v=575',
  '/vilda_auth_ui.js?v=576',
  '/vilda_auth_ui.js?v=577',
  '/vilda_auth_ui.js?v=578',
  '/vilda_auth_ui.js?v=579',
  '/vilda_auth_ui.js?v=580',
  '/vilda_auth_ui.js?v=581',
  '/vilda_auth_ui.js?v=582',
  '/vilda_auth_ui.js?v=583',
  '/vilda_auth_ui.js?v=584',
  '/vilda_auth_ui.js?v=585',
  '/vilda_auth_ui.js?v=586',
  '/vilda_auth_ui.js?v=587',
  '/vilda_auth_ui.js?v=588',
  '/vilda_auth_ui.js?v=589',
  '/vilda_auth_ui.js?v=590',
  '/vilda_auth_ui.js?v=591',
  '/vilda_auth_ui.js?v=592',
  '/vilda_auth_ui.js?v=593',
  '/vilda_auth_ui.js?v=594',
  '/vilda_auth_ui.js?v=595',
  '/vilda_auth_ui.js?v=596',
  '/vilda_auth_ui.js?v=597',
  '/vilda_auth_ui.js?v=598',
  '/vilda_auth_ui.js?v=599',
  '/vilda_auth_ui.js?v=600',
  '/vilda_auth_ui.js?v=601',
  '/vilda_auth_ui.js?v=602',
  '/vilda_auth_ui.js?v=603',
  '/vilda_auth_ui.js?v=604',
  '/vilda_auth_ui.js?v=605',
  '/vilda_auth_ui.js?v=606',
  '/vilda_auth_ui.js?v=607',
  '/vilda_auth_ui.js?v=608',
  '/vilda_auth_ui.js?v=609',
  '/vilda_auth_ui.js?v=610',
  '/vilda_auth_ui.js?v=611',
  '/vilda_auth_ui.js?v=612',
  '/vilda_auth_ui.js?v=613',
  '/vilda_auth_ui.js?v=614',
  '/vilda_auth_ui.js?v=615',
  '/vilda_auth_ui.js?v=616',
  '/vilda_auth_ui.js?v=617',
  '/vilda_auth_ui.js?v=618',
  '/vilda_auth_ui.js?v=619',
  '/vilda_auth_ui.js?v=620',
  '/vilda_auth_ui.js?v=621',
  '/vilda_auth_ui.js?v=622',
  '/vilda_auth_ui.js?v=623',
  '/vilda_auth_ui.js?v=624',
  '/vilda_auth_ui.js?v=625',
  '/vilda_auth_ui.js?v=626',
  '/vilda_auth_ui.js?v=627',
  '/vilda_auth_ui.js?v=628',
  '/vilda_auth_ui.js?v=629',
  '/vilda_auth_ui.js?v=630',
  '/vilda_auth_ui.js?v=631',
  '/vilda_auth_ui.js?v=632',
  '/vilda_auth_ui.js?v=633',
  '/vilda_auth_ui.js?v=634',
  '/vilda_auth_ui.js?v=635',
  '/vilda_auth_ui.js?v=636',
  '/vilda_auth_ui.js?v=637',
  '/vilda_auth_ui.js?v=638',
  '/vilda_auth_ui.js?v=639',
  '/vilda_auth_ui.js?v=640',
  '/vilda_auth_ui.js?v=641',
  '/vilda_auth_ui.js?v=642',
  '/vilda_auth_ui.js?v=643',
  '/vilda_auth_ui.js?v=644',
  '/vilda_auth_ui.js?v=645',
  '/vilda_auth_ui.js?v=646',
  '/vilda_auth_ui.js?v=647',
  '/vilda_auth_ui.js?v=648',
  '/vilda_auth_ui.js?v=649',
  '/vilda_auth_ui.js?v=650',
  '/vilda_auth_ui.js?v=651',
  '/vilda_auth_ui.js?v=652',
  '/vilda_auth_ui.js?v=653',
  '/vilda_auth_ui.js?v=654',
  '/vilda_auth_ui.js?v=655',
  '/vilda_auth_ui.js?v=656',
  '/vilda_auth_ui.js?v=657',
  '/vilda_auth_ui.js?v=658',
  '/vilda_auth_ui.js?v=659',
  '/vilda_auth_ui.js?v=660',
  '/vilda_session_bridge.js?v=148',
  '/vilda_session_bridge.js?v=149',
  '/vilda_session_bridge.js?v=150',
  '/vilda_session_bridge.js?v=151',
  '/vilda_session_bridge.js?v=152',
  '/vilda_session_bridge.js?v=153',
  '/vilda_session_bridge.js?v=154',
  '/vilda_session_bridge.js?v=155',
  '/vilda_session_bridge.js?v=156',
  '/vilda_session_bridge.js?v=157',
  '/vilda_session_bridge.js?v=158',
  '/vilda_session_bridge.js?v=159',
  '/vilda_session_bridge.js?v=160',
  '/vilda_session_bridge.js?v=161',
  '/vilda_session_bridge.js?v=162',
  '/vilda_session_bridge.js?v=163',
  '/vilda_session_bridge.js?v=164',
  '/vilda_session_bridge.js?v=165',
  '/vilda_session_bridge.js?v=166',
  '/vilda_session_bridge.js?v=167',
  '/vilda_session_bridge.js?v=168',
  '/vilda_session_bridge.js?v=169',
  '/vilda_session_bridge.js?v=170',
  '/vilda_session_bridge.js?v=171',
  '/vilda_session_bridge.js?v=172',
  '/vilda_session_bridge.js?v=173',
  '/vilda_session_bridge.js?v=174',
  '/vilda_session_bridge.js?v=175',
  '/vilda_session_bridge.js?v=176',
  '/vilda_session_bridge.js?v=177',
  '/vilda_session_bridge.js?v=178',
  '/vilda_session_bridge.js?v=179',
  '/vilda_session_bridge.js?v=180',
  '/vilda_session_bridge.js?v=181',
  '/vilda_session_bridge.js?v=182',
  '/vilda_session_bridge.js?v=183',
  '/vilda_session_bridge.js?v=184',
  '/vilda_session_bridge.js?v=185',
  '/vilda_session_bridge.js?v=186',
  '/vilda_session_bridge.js?v=187',
  '/vilda_session_bridge.js?v=188',
  '/vilda_session_bridge.js?v=189',
  '/vilda_session_bridge.js?v=190',
  '/vilda_session_bridge.js?v=191',
  '/vilda_session_bridge.js?v=192',
  '/vilda_session_bridge.js?v=193',
  '/vilda_session_bridge.js?v=194',
  '/vilda_session_bridge.js?v=195',
  '/vilda_session_bridge.js?v=196',
  '/vilda_session_bridge.js?v=197',
  '/vilda_session_bridge.js?v=198',
  '/vilda_session_bridge.js?v=199',
  '/vilda_session_bridge.js?v=200',
  '/vilda_session_bridge.js?v=201',
  '/vilda_session_bridge.js?v=202',
  '/vilda_session_bridge.js?v=203',
  '/vilda_session_bridge.js?v=204',
  '/vilda_session_bridge.js?v=205',
  '/vilda_session_bridge.js?v=206',
  '/vilda_session_bridge.js?v=207',
  '/vilda_session_bridge.js?v=208',
  '/vilda_session_bridge.js?v=209',
  '/vilda_session_bridge.js?v=210',
  '/vilda_session_bridge.js?v=211',
  '/vilda_session_bridge.js?v=212',
  '/vilda_session_bridge.js?v=213',
  '/vilda_session_bridge.js?v=214',
  '/vilda_session_bridge.js?v=215',
  '/vilda_session_bridge.js?v=216',
  '/vilda_session_bridge.js?v=217',
  '/vilda_session_bridge.js?v=218',
  '/vilda_session_bridge.js?v=219',
  '/vilda_session_bridge.js?v=220',
  '/vilda_session_bridge.js?v=221',
  '/vilda_session_bridge.js?v=222',
  '/vilda_session_bridge.js?v=223',
  '/vilda_session_bridge.js?v=224',
  '/vilda_session_bridge.js?v=225',
  '/vilda_session_bridge.js?v=226',
  '/vilda_session_bridge.js?v=227',
  '/vilda_session_bridge.js?v=228',
  '/vilda_session_bridge.js?v=229',
  '/vilda_session_bridge.js?v=230',
  '/vilda_session_bridge.js?v=231',
  '/vilda_session_bridge.js?v=232',
  '/vilda_session_bridge.js?v=233',
  '/vilda_session_bridge.js?v=234',
  '/vilda_session_bridge.js?v=235',
  '/vilda_session_bridge.js?v=236',
  '/vilda_session_bridge.js?v=237',
  '/vilda_session_bridge.js?v=238',
  '/vilda_session_bridge.js?v=239',
  '/vilda_session_bridge.js?v=240',
  '/vilda_session_bridge.js?v=241',
  '/vilda_session_bridge.js?v=242',
  '/vilda_session_bridge.js?v=243',
  '/vilda_session_bridge.js?v=244',
  '/vilda_session_bridge.js?v=245',
  '/vilda_session_bridge.js?v=246',
  '/vilda_session_bridge.js?v=247',
  '/vilda_session_bridge.js?v=248',
  '/vilda_session_bridge.js?v=249',
  '/vilda_session_bridge.js?v=250',
  '/vilda_session_bridge.js?v=251',
  '/vilda_session_bridge.js?v=252',
  '/vilda_session_bridge.js?v=253',
  '/vilda_session_bridge.js?v=254',
  '/vilda_session_bridge.js?v=255',
  '/vilda_session_bridge.js?v=256',
  '/vilda_session_bridge.js?v=257',
  '/vilda_session_bridge.js?v=258',
  '/vilda_session_bridge.js?v=259',
  '/vilda_session_bridge.js?v=260',
  '/vilda_session_bridge.js?v=261',
  '/vilda_session_bridge.js?v=262',
  '/vilda_session_bridge.js?v=263',
  '/vilda_session_bridge.js?v=264',
  '/vilda_session_bridge.js?v=265',
  '/vilda_session_bridge.js?v=266',
  '/vilda_session_bridge.js?v=267',
  '/vilda_session_bridge.js?v=268',
  '/vilda_session_bridge.js?v=269',
  '/vilda_session_bridge.js?v=270',
  '/vilda_session_bridge.js?v=271',
  '/vilda_session_bridge.js?v=272',
  '/vilda_session_bridge.js?v=273',
  '/vilda_session_bridge.js?v=274',
  '/vilda_session_bridge.js?v=275',
  '/vilda_session_bridge.js?v=276',
  '/vilda_session_bridge.js?v=277',
  '/vilda_session_bridge.js?v=278',
  '/vilda_session_bridge.js?v=279',
  '/vilda_session_bridge.js?v=280',
  '/vilda_session_bridge.js?v=281',
  '/vilda_session_bridge.js?v=282',
  '/vilda_session_bridge.js?v=283',
  '/vilda_session_bridge.js?v=284',
  '/vilda_session_bridge.js?v=285',
  '/vilda_session_bridge.js?v=286',
  '/vilda_session_bridge.js?v=287',
  '/vilda_session_bridge.js?v=288',
  '/vilda_session_bridge.js?v=289',
  '/vilda_session_bridge.js?v=290',
  '/vilda_session_bridge.js?v=291',
  '/vilda_session_bridge.js?v=292',
  '/vilda_session_bridge.js?v=293',
  '/vilda_session_bridge.js?v=294',
  '/vilda_session_bridge.js?v=295',
  '/vilda_session_bridge.js?v=296',
  '/vilda_session_bridge.js?v=297',
  '/vilda_session_bridge.js?v=298',
  '/vilda_session_bridge.js?v=299',
  '/vilda_session_bridge.js?v=300',
  '/vilda_session_bridge.js?v=301',
  '/vilda_session_bridge.js?v=302',
  '/vilda_session_bridge.js?v=303',
  '/vilda_session_bridge.js?v=304',
  '/vilda_session_bridge.js?v=305',
  '/vilda_session_bridge.js?v=306',
  '/vilda_session_bridge.js?v=307',
  '/vilda_session_bridge.js?v=308',
  '/vilda_session_bridge.js?v=309',
  '/vilda_session_bridge.js?v=310',
  '/vilda_session_bridge.js?v=311',
  '/vilda_session_bridge.js?v=312',
  '/vilda_session_bridge.js?v=313',
  '/vilda_session_bridge.js?v=314',
  '/vilda_session_bridge.js?v=315',
  '/vilda_session_bridge.js?v=316',
  '/vilda_session_bridge.js?v=317',
  '/vilda_session_bridge.js?v=318',
  '/vilda_session_bridge.js?v=319',
  '/vilda_session_bridge.js?v=320',
  '/vilda_session_bridge.js?v=321',
  '/vilda_session_bridge.js?v=322',
  '/vilda_session_bridge.js?v=323',
  '/vilda_session_bridge.js?v=324',
  '/vilda_session_bridge.js?v=325',
  '/vilda_session_bridge.js?v=326',
  '/vilda_session_bridge.js?v=327',
  '/vilda_session_bridge.js?v=328',
  '/vilda_session_bridge.js?v=329',
  '/vilda_session_bridge.js?v=330',
  '/vilda_session_bridge.js?v=331',
  '/vilda_session_bridge.js?v=332',
  '/vilda_session_bridge.js?v=333',
  '/vilda_session_bridge.js?v=334',
  '/vilda_session_bridge.js?v=335',
  '/vilda_session_bridge.js?v=336',
  '/vilda_session_bridge.js?v=337',
  '/vilda_session_bridge.js?v=338',
  '/vilda_session_bridge.js?v=339',
  '/vilda_session_bridge.js?v=340',
  '/vilda_session_bridge.js?v=341',
  '/vilda_session_bridge.js?v=342',
  '/vilda_session_bridge.js?v=343',
  '/vilda_session_bridge.js?v=344',
  '/vilda_session_bridge.js?v=345',
  '/vilda_session_bridge.js?v=346',
  '/vilda_session_bridge.js?v=347',
  '/vilda_session_bridge.js?v=348',
  '/vilda_session_bridge.js?v=349',
  '/vilda_session_bridge.js?v=350',
  '/vilda_session_bridge.js?v=351',
  '/vilda_session_bridge.js?v=352',
  '/vilda_session_bridge.js?v=353',
  '/vilda_session_bridge.js?v=354',
  '/vilda_session_bridge.js?v=355',
  '/vilda_session_bridge.js?v=356',
  '/vilda_session_bridge.js?v=357',
  '/vilda_session_bridge.js?v=358',
  '/vilda_session_bridge.js?v=359',
  '/vilda_session_bridge.js?v=360',
  '/vilda_session_bridge.js?v=361',
  '/vilda_session_bridge.js?v=362',
  '/vilda_session_bridge.js?v=363',
  '/vilda_session_bridge.js?v=364',
  '/vilda_session_bridge.js?v=365',
  '/vilda_session_bridge.js?v=366',
  '/vilda_session_bridge.js?v=367',
  '/vilda_session_bridge.js?v=368',
  '/vilda_session_bridge.js?v=369',
  '/vilda_session_bridge.js?v=370',
  '/vilda_session_bridge.js?v=371',
  '/vilda_session_bridge.js?v=372',
  '/vilda_session_bridge.js?v=373',
  '/vilda_session_bridge.js?v=374',
  '/vilda_session_bridge.js?v=375',
  '/vilda_session_bridge.js?v=376',
  '/vilda_session_bridge.js?v=377',
  '/vilda_session_bridge.js?v=378',
  '/vilda_session_bridge.js?v=379',
  '/vilda_session_bridge.js?v=380',
  '/vilda_session_bridge.js?v=381',
  '/vilda_session_bridge.js?v=382',
  '/vilda_session_bridge.js?v=383',
  '/vilda_session_bridge.js?v=384',
  '/vilda_session_bridge.js?v=385',
  '/vilda_session_bridge.js?v=386',
  '/vilda_session_bridge.js?v=387',
  '/vilda_session_bridge.js?v=388',
  '/vilda_session_bridge.js?v=389',
  '/vilda_session_bridge.js?v=390',
  '/vilda_session_bridge.js?v=391',
  '/vilda_session_bridge.js?v=392',
  '/vilda_session_bridge.js?v=393',
  '/vilda_session_bridge.js?v=394',
  '/vilda_session_bridge.js?v=395',
  '/vilda_session_bridge.js?v=396',
  '/vilda_session_bridge.js?v=397',
  '/vilda_session_bridge.js?v=398',
  '/vilda_session_bridge.js?v=399',
  '/vilda_session_bridge.js?v=400',
  '/vilda_session_bridge.js?v=401',
  '/vilda_session_bridge.js?v=402',
  '/vilda_session_bridge.js?v=403',
  '/vilda_session_bridge.js?v=404',
  '/vilda_session_bridge.js?v=405',
  '/vilda_sync.js?v=48',
  '/vilda_sync.js?v=49',
  '/vilda_sync.js?v=50',
  '/vilda_sync.js?v=51',
  '/vilda_sync.js?v=52',
  '/vilda_sync.js?v=53',
  '/vilda_sync.js?v=54',
  '/vilda_sync.js?v=55',
  '/vilda_sync.js?v=56',
  '/vilda_sync.js?v=57',
  '/vilda_sync.js?v=58',
  '/vilda_sync.js?v=59',
  '/vilda_sync.js?v=60',
  '/vilda_sync.js?v=61',
  '/vilda_sync.js?v=62',
  '/vilda_sync.js?v=63',
  '/vilda_sync.js?v=64',
  '/vilda_sync.js?v=65',
  '/vilda_patient_documents.js?v=1',
  '/vilda_patient_documents.js?v=2',
  '/vilda_patient_documents.js?v=3',
  '/vilda_patient_documents.js?v=4',
  '/vilda_patient_documents.js?v=5',
  '/vilda_patient_documents.js?v=6',
  '/vilda_patient_documents.js?v=7',
  '/vilda_patient_documents.js?v=8',
  '/vilda_patient_documents.js?v=9',
  '/vilda_patient_documents.js?v=10',
  '/vilda_patient_documents.js?v=11',
  '/vilda_patient_documents.js?v=12',
  '/vilda_patient_documents.js?v=13',
  '/vilda_patient_documents.js?v=14',
  '/vilda_patient_documents.js?v=15',
  '/vilda_patient_documents.css?v=1',
  '/vilda_patient_documents.css?v=2',
  '/vilda_patient_documents.css?v=3',
  '/vilda_patient_documents.css?v=4',
  '/vilda_patient_documents.css?v=5',
  '/vilda_summary_layout.js?v=1',
  '/vilda_summary_layout.js?v=2',
  '/vilda_summary_layout.js?v=3',
  '/vilda_summary_layout.js?v=4',
  // Read-only new-measurement preview (Start / DocPro / fullscreen shell).
  '/vilda_centile_live_panel.css?v=1',
  '/vilda_centile_live_panel.css?v=2',
  '/vilda_centile_live_panel.css?v=3',
  '/vilda_centile_live_panel.css?v=4',
  '/vilda_centile_live_panel.css?v=5',
  '/vilda_centile_live_panel.css?v=6',
  '/vilda_centile_live_panel.css?v=7',
  '/vilda_centile_live_panel.css?v=8',
  '/vilda_centile_live_panel.css?v=9',
  '/vilda_centile_live_data.js?v=1',
  '/vilda_centile_live_data.js?v=2',
  '/vilda_centile_live_data.js?v=3',
  '/vilda_centile_live_data.js?v=4',
  '/vilda_centile_live_data.js?v=5',
  '/vilda_centile_live_data.js?v=6',
  '/vilda_centile_live_data.js?v=7',
  '/vilda_centile_live_data.js?v=8',
  '/vilda_centile_live_data.js?v=9',
  '/vilda_centile_live_data.js?v=10',
  '/vilda_centile_live_data.js?v=11',
  '/vilda_centile_live_data.js?v=12',
  '/vilda_centile_live_data.js?v=13',
  '/vilda_centile_live_data.js?v=14',
  '/vilda_centile_live_data.js?v=15',
  '/vilda_centile_live_render.js?v=1',
  '/vilda_centile_live_render.js?v=2',
  '/vilda_centile_live_render.js?v=3',
  '/vilda_centile_live_render.js?v=4',
  '/vilda_centile_live_render.js?v=5',
  '/vilda_centile_live_render.js?v=6',
  '/vilda_centile_live_render.js?v=7',
  '/vilda_centile_live_render.js?v=8',
  '/vilda_centile_live_preview.js?v=1',
  '/vilda_centile_live_preview.js?v=2',
  '/vilda_centile_live_preview.js?v=3',
  '/vilda_centile_live_preview.js?v=4',
  '/vilda_centile_live_colors.js?v=1',
  '/vilda_centile_live_colors.js?v=2',
  '/vilda_centile_live_colors.js?v=3',
  '/vilda_summary_tabs.js?v=1',
  '/vilda_summary_tabs.js?v=2',
  '/vilda_summary_tabs.js?v=3',
  '/vilda_summary_tabs.js?v=4',
  '/vilda_summary_tabs.js?v=5',
  '/vilda_summary_tabs.js?v=6',
  '/vilda_professional_summary.js?v=1',
  '/vilda_professional_summary.js?v=2',
  '/vilda_professional_summary.js?v=3',
  '/vilda_professional_summary.js?v=4',
  '/vilda_professional_summary.js?v=5',
  '/vilda_professional_summary.js?v=6',
  '/vilda_professional_summary_rules.js?v=1',
  '/vilda_professional_summary.css?v=1',
  '/vilda_professional_summary.css?v=2',
  '/vilda_professional_summary.css?v=3',
  '/vilda_professional_summary.css?v=4',
  '/vilda_centile_live_view.js?v=1',
  '/vilda_centile_live_view.js?v=2',
  '/vilda_centile_live_view.js?v=3',
  '/vilda_centile_live_view.js?v=4',
  '/vilda_centile_live_view.js?v=5',
  '/vilda_centile_live_view.js?v=6',
  '/vilda_centile_live_host.js?v=1',
  '/vilda_centile_live_panel.js?v=1',
  '/vilda_centile_live_panel.js?v=2',
  '/vilda_centile_live_panel.js?v=3',
  '/vilda_centile_live_panel.js?v=4',
  '/vilda_centile_live_panel.js?v=5',
  '/vilda_centile_live_panel.js?v=6',
  '/vilda_centile_live_panel.js?v=7',
  '/vilda_centile_live_panel.js?v=8',
  '/vilda_centile_live_panel.js?v=9',
  '/vilda_centile_live_panel.js?v=10',

  '/vilda_hormone_lifespan_data.js?v=1',
  '/vilda_hormone_lifespan_data.js?v=2',
  '/vilda_hormone_lifespan_data.js?v=3',
  '/vilda_hormone_lifespan_data.js?v=4',
  '/vilda_hormone_lifespan_data.js?v=5',
  '/vilda_hormone_lifespan_data.js?v=6',
  '/vilda_hormone_lifespan_data.js?v=7',
  '/vilda_hormone_lifespan_data.js?v=8',
  '/vilda_hormone_lifespan_data.js?v=9',
  '/vilda_hormone_lifespan_data.js?v=10',
  '/vilda_hormone_lifespan_data.js?v=11',
  '/vilda_hormone_lifespan_data.js?v=12',
  '/vilda_hormone_lifespan_data.js?v=13',
  '/vilda_hormone_lifespan_data.js?v=14',
  '/vilda_hormone_lifespan_data.js?v=15',
  '/vilda_hormone_lifespan_data.js?v=16',
  '/vilda_hormone_lifespan_data.js?v=17',
  '/vilda_hormone_lifespan_data.js?v=18',
  '/vilda_hormone_lifespan_data.js?v=19',
  '/vilda_hormone_lifespan_data.js?v=20',
  '/vilda_hormone_lifespan_data.js?v=21',
  '/vilda_hormone_lifespan_data.js?v=22',
  '/vilda_hormone_lifespan_data.js?v=23',
  '/vilda_hormone_lifespan_data.js?v=24',
  '/vilda_hormone_lifespan_data.js?v=25',
  '/vilda_hormone_lifespan_data.js?v=26',
  '/vilda_hormone_lifespan_data.js?v=27',
  '/vilda_hormone_lifespan_data.js?v=28',
  '/vilda_hormone_lifespan_data.js?v=29',
  '/vilda_hormone_lifespan_data.js?v=30',
  '/vilda_hormone_lifespan_data.js?v=31',
  '/vilda_hormone_lifespan_data.js?v=32',
  '/vilda_hormone_lifespan_data.js?v=33',
  '/vilda_hormone_lifespan_data.js?v=34',
  '/vilda_hormone_lifespan_data.js?v=35',
  '/vilda_hormone_lifespan_data.js?v=36',
  '/vilda_hormone_lifespan_data.js?v=37',
  '/vilda_hormone_lifespan_data.js?v=38',
  '/vilda_hormone_lifespan_data.js?v=39',
  '/vilda_hormone_lifespan_data.js?v=40',
  '/vilda_hormone_lifespan_data.js?v=41',
  '/vilda_hormone_lifespan_data.js?v=42',
  '/vilda_hormone_lifespan_data.js?v=43',
  '/vilda_hormone_lifespan_data.js?v=44',
  '/vilda_hormone_lifespan_data.js?v=45',
  '/vilda_hormone_lifespan_data.js?v=46',
  '/vilda_hormone_lifespan_data.js?v=47',
  '/vilda_hormone_lifespan_data.js?v=48',
  '/vilda_hormone_lifespan_data.js?v=49',
  '/vilda_hormone_lifespan_reference.js?v=1',
  '/vilda_hormone_lifespan_reference.js?v=2',
  '/vilda_hormone_lifespan_reference.js?v=3',
  '/vilda_hormone_lifespan_reference.js?v=4',
  '/vilda_hormone_lifespan_reference.js?v=5',
  '/vilda_hormone_lifespan_reference.js?v=6',
  '/vilda_hormone_lifespan_reference.js?v=7',
  '/vilda_hormone_lifespan_reference.js?v=8',
  '/vilda_hormone_lifespan_reference.js?v=9',
  '/vilda_hormone_lifespan_reference.js?v=10',
  '/vilda_insl3_age_source.js?v=1',
  '/vilda_hormone_lifespan_observations.js?v=1',
  '/vilda_amh_age_reference_data.js?v=1',
  '/vilda_amh_age_reference.js?v=1',
  '/vilda_amh_age_reference_ui.js?v=1',
  '/vilda_amh_age_reference_ui.css?v=1',
  '/vilda_amh_lilacs_source_ui.js?v=1',
  '/vilda_amh_lilacs_source_ui.css?v=1',
  '/vilda_e2_phase_source.js?v=1',
  '/vilda_e2_phase_source_ui.js?v=1',
  '/vilda_e2_phase_source_ui.css?v=1',
  '/vilda_fsh_source.js?v=1',
  '/vilda_fsh_source_ui.js?v=1',
  '/vilda_fsh_source_ui.css?v=1',
  '/vilda_fsh_d3.js?v=1',
  '/vilda_fsh_d3_ui.js?v=1',
  '/vilda_fsh_d3_ui.css?v=1',
  '/vilda_e2_d3.js?v=1',
  '/vilda_e2_d3_ui.js?v=1',
  '/vilda_e2_d3_ui.css?v=1',
  '/vilda_female_tt_age.js?v=1',
  '/vilda_female_tt_age.js?v=2',
  '/vilda_female_tt_age_ui.js?v=1',
  '/vilda_female_tt_age_ui.js?v=2',
  '/vilda_female_tt_age_ui.css?v=1',
  '/vilda_female_tt_age_ui.css?v=2',
  '/vilda_female_tt_infant_context.js?v=1',
  '/vilda_female_tt_infant_upper.js?v=1',
  '/vilda_female_tt_infant_upper_ui.js?v=1',
  '/vilda_female_tt_infant_upper_ui.css?v=1',
  '/vilda_male_e2_age.js?v=1',
  '/vilda_male_e2_age.js?v=2',
  '/vilda_male_e2_age_ui.js?v=1',
  '/vilda_male_e2_age_ui.js?v=2',
  '/vilda_male_e2_age_ui.css?v=1',
  '/vilda_hormone_lifespan_display.js?v=1',
  '/vilda_hormone_lifespan_display.js?v=2',
  '/vilda_hormone_lifespan_display.js?v=3',
  '/vilda_hormone_lifespan_display.js?v=4',
  '/vilda_hormone_lifespan_display.js?v=5',
  '/vilda_hormone_lifespan_display.js?v=6',
  '/vilda_hormone_lifespan_display.js?v=7',
  '/vilda_hormone_lifespan_display.js?v=8',
  '/vilda_hormone_lifespan_display.js?v=9',
  '/vilda_hormone_lifespan_display.js?v=10',
  '/vilda_hormone_lifespan_display.js?v=11',
  '/vilda_hormone_lifespan_display.js?v=12',
  '/vilda_hormone_lifespan_display.js?v=13',
  '/vilda_hormone_lifespan_display.js?v=14',
  '/vilda_hormone_lifespan_display.js?v=15',
  '/vilda_hormone_lifespan_display.js?v=16',
  '/vilda_hormone_lifespan.js?v=1',
  '/vilda_hormone_lifespan.js?v=2',
  '/vilda_hormone_lifespan.js?v=3',
  '/vilda_hormone_lifespan.js?v=4',
  '/vilda_hormone_lifespan.js?v=5',
  '/vilda_hormone_lifespan.js?v=6',
  '/vilda_hormone_lifespan.js?v=7',
  '/vilda_hormone_lifespan.js?v=8',
  '/vilda_hormone_lifespan.js?v=9',
  '/vilda_hormone_lifespan.js?v=10',
  '/vilda_hormone_lifespan.js?v=11',
  '/vilda_hormone_lifespan.js?v=12',
  '/vilda_hormone_lifespan.js?v=13',
  '/vilda_hormone_lifespan.js?v=14',
  '/vilda_hormone_lifespan.js?v=15',
  '/vilda_hormone_lifespan.js?v=16',
  '/vilda_hormone_lifespan.js?v=17',
  '/vilda_hormone_lifespan.js?v=18',
  '/vilda_hormone_lifespan.js?v=19',
  '/vilda_hormone_lifespan.js?v=20',
  '/vilda_hormone_lifespan.js?v=21',
  '/vilda_hormone_lifespan.js?v=22',
  '/vilda_hormone_lifespan.js?v=23',
  '/vilda_hormone_lifespan.js?v=24',
  '/vilda_hormone_lifespan.js?v=25',
  '/vilda_hormone_lifespan.js?v=26',
  '/vilda_hormone_lifespan.js?v=27',
  '/vilda_hormone_lifespan.js?v=28',
  '/vilda_hormone_lifespan.js?v=29',
  '/vilda_hormone_lifespan.js?v=30',
  '/vilda_hormone_lifespan.js?v=31',
  '/vilda_hormone_lifespan.js?v=32',
  '/vilda_hormone_lifespan.js?v=33',
  '/vilda_hormone_lifespan.js?v=34',
  '/vilda_hormone_lifespan.js?v=35',
  '/vilda_hormone_lifespan.js?v=36',
  '/vilda_hormone_lifespan.js?v=37',
  '/vilda_hormone_lifespan.js?v=38',
  '/vilda_hormone_lifespan.js?v=39',
  '/vilda_hormone_lifespan.js?v=40',
  '/vilda_hormone_lifespan.js?v=41',
  '/vilda_hormone_lifespan.js?v=42',
  '/vilda_hormone_lifespan.js?v=43',
  '/vilda_hormone_lifespan.js?v=44',
  '/vilda_hormone_lifespan.js?v=45',
  '/vilda_hormone_lifespan.js?v=46',
  '/vilda_hormone_lifespan.js?v=47',
  '/vilda_hormone_lifespan.js?v=48',
  '/vilda_hormone_lifespan.css?v=1',
  '/vilda_hormone_lifespan.css?v=2',
  '/vilda_hormone_lifespan.css?v=3',
  '/vilda_hormone_lifespan.css?v=4',
  '/vilda_hormone_lifespan.css?v=5',
  '/vilda_hormone_lifespan.css?v=6',
  '/vilda_hormone_lifespan.css?v=7',
  '/cukrzyca.js',
  '/cukrzyca.js?v=29',
  '/cukrzyca.js?v=30',
  '/cukrzyca.js?v=31',
  '/cukrzyca.js?v=32',
  '/cukrzyca.js?v=33',
  '/gh_therapy_monitor.js',
  '/gh_therapy_monitor.js?v=13',
  '/gh_therapy_monitor.js?v=14',
  '/gh_therapy_monitor.js?v=15',
  '/gh_therapy_monitor.js?v=16',
  '/gh_therapy_monitor.js?v=17',
  '/gh_therapy_monitor.js?v=18',
  '/gh_therapy_monitor.js?v=19',
  '/gh_therapy_monitor.js?v=20',
  '/gh_therapy_monitor.js?v=21',
  '/gh_therapy_monitor.js?v=22',
  '/gh_therapy_monitor.js?v=23',
  '/gh_therapy_monitor.js?v=24',
  '/gh_therapy_monitor.js?v=25',
  '/gh_therapy_monitor.js?v=26',
  '/gh_therapy_monitor.js?v=27',
  '/gh_therapy_monitor.js?v=28',
  '/gh_therapy_monitor.js?v=29',
  '/gh_therapy_monitor.js?v=30',
  '/gh_therapy_monitor.js?v=31',
  '/gh_therapy_monitor.js?v=32',
  '/gh_therapy_monitor.js?v=33',
  '/gh_therapy_monitor.js?v=34',
  '/gh_therapy_monitor.js?v=35',
  '/gh_therapy_monitor.js?v=36',
  '/gh_therapy_monitor.js?v=37',
  '/gh_therapy_monitor.js?v=38',
  '/gh_therapy_monitor.js?v=39',
  '/flu_therapy.js',
  '/flu_therapy.js?v=5',
  '/flu_therapy.js?v=6',
  '/flu_therapy.js?v=7',
  '/flu_therapy.js?v=8',
  '/flu_therapy.js?v=9',
  '/bisphos_therapy.js',
  '/bisphos_therapy.js?v=4',
  '/bisphos_therapy.js?v=5',
  '/bisphos_therapy.js?v=6',
  '/bisphos_therapy.js?v=7',
  '/bisphos_therapy.js?v=8',
  '/bisphos_therapy_monitor.js',
  '/bisphos_therapy_monitor.js?v=1',
  '/bisphos_therapy_monitor.js?v=2',
  '/bisphos_therapy_monitor.js?v=3',
  '/bisphos_therapy_monitor.js?v=4',
  '/vilda_module_monitor_badges.js',
  '/vilda_module_monitor_badges.js?v=1',
  '/thyroid_cancer_kids.js',
  '/thyroid_cancer_kids.js?v=4',
  '/thyroid_cancer_kids.js?v=5',
  '/hypertension_therapy.js',
  '/hypertension_therapy.js?v=5',
  '/hypertension_therapy.js?v=6',
  '/hypertension_therapy.js?v=7',
  '/hypertension_therapy.js?v=8',
  '/hypertension_therapy.js?v=9',
  '/hypertension_therapy.js?v=10',
  '/hypertension_therapy.js?v=11',
  '/obesity_therapy.js',
  '/obesity_therapy.js?v=4',
  '/obesity_therapy.js?v=5',
  '/obesity_therapy.js?v=6',
  '/obesity_therapy.js?v=7',
  '/obesity_therapy.js?v=8',
  '/obesity_therapy.js?v=9',
  '/obesity_therapy.js?v=10',
  '/obesity_therapy.js?v=11',
  '/obesity_therapy.js?v=12',
  '/obesity_therapy.js?v=13',
  '/obesity_therapy.js?v=14',
  '/obesity_therapy.js?v=15',
  '/obesity_therapy.js?v=16',
  '/obesity_therapy.js?v=17',
  '/obesity_therapy.js?v=18',
  '/obesity_therapy.js?v=19',
  '/obesity_therapy.js?v=20',
  '/obesity_therapy_monitor.js',
  '/obesity_therapy_monitor.js?v=1',
  '/obesity_therapy_monitor.js?v=2',
  '/obesity_therapy_monitor.js?v=3',
  '/obesity_therapy_monitor.js?v=4',
  '/obesity_therapy_monitor.js?v=5',
  '/obesity_therapy_monitor.js?v=6',
  '/obesity_therapy_monitor.js?v=7',
  '/obesity_therapy_monitor.js?v=8',
  '/obesity_therapy_monitor.js?v=9',
  '/obesity_therapy_monitor.js?v=10',
  '/obesity_therapy_monitor.js?v=11',
  '/obesity_therapy_monitor.js?v=12',
  '/obesity_therapy_monitor.js?v=13',
  '/obesity_therapy_monitor.js?v=14',
  '/obesity_response_criteria.js',
  '/obesity_response_criteria.js?v=1',
  '/obesity_response_criteria.js?v=2',
  '/obesity_response_criteria.js?v=3',
  '/obesity_response_criteria.js?v=4',
  '/obesity_response_criteria.js?v=5',
  '/obesity_response_criteria.js?v=6',
  '/obesity_response_criteria.js?v=7',
  '/obesity_response_criteria.js?v=8',
  '/obesity_response_criteria.js?v=9',
  '/obesity_response_criteria.js?v=10',
  '/gh_therapy_segments.js',
  '/gh_therapy_segments.js?v=1',
  '/gh_therapy_segments.js?v=2',
  '/gh_therapy_segments.js?v=3',
  '/sga_intergrowth_data.js',
  '/sga_malewski_data.js',
  '/sga_birth_module.js',
  '/sga_birth_module.js?v=7',
  '/sga_birth_module.js?v=8',
  '/sga_birth_module.js?v=9',
  '/sga_birth_module.js?v=10',
  '/sga_birth_module.js?v=11',
  '/sga_birth_module.js?v=12',
  '/sga_birth_module.js?v=13',
  '/sga_birth_module.js?v=14',
  '/sga_birth_module.js?v=15',
  '/sga_birth_module.js?v=16',
  '/docpro_state_persist.js',
  '/docpro_state_persist.js?v=4',
  '/docpro_state_persist.js?v=5',
  '/docpro_state_persist.js?v=6',
  '/docpro_state_persist.js?v=7',
  '/docpro_state_persist.js?v=8',
  '/docpro_state_persist.js?v=9',
  '/docpro_state_persist.js?v=10',
  '/docpro_state_persist.js?v=11',
  '/docpro_state_persist.js?v=12',
  '/docpro_state_persist.js?v=13',
  '/lab_units_data.js',
  '/lab_units_data.js?v=1',
  '/lab_units_data.js?v=35',
  '/lab_units_data.js?v=36',
  '/lab_units_data.js?v=37',
  '/lab_units_data.js?v=38',
  '/lab_units_data.js?v=39',
  '/lab_units_data.js?v=40',
  '/lab_units_data.js?v=41',
  '/lab_units_data.js?v=42',
  '/lab_units_data.js?v=43',
  '/lab_unit_converter.js',
  '/lab_unit_converter.js?v=1',
  '/lab_unit_converter.js?v=4',
  '/lab_unit_converter.js?v=5',
  '/lab_unit_converter.js?v=6',
  '/lab_unit_converter.js?v=7',
  '/lab_unit_converter.js?v=8',
  '/lab_unit_converter.js?v=9',
  '/lab_unit_converter.js?v=10',
  '/lab_unit_converter.js?v=11',
  '/lab_pin_result.js?v=4',
  '/lab_pin_result.js?v=5',
  '/lab_pin_result.js?v=6',
  '/lab_pin_result.js?v=7',
  '/lab_pin_result.js?v=8',
  '/lab_pin_result.js?v=9',
  '/lab_pin_result.js?v=10',
  '/lab_pin_result.js?v=11',
  '/lab_pin_result.js?v=12',
  '/lab_pin_result.js?v=13',
  '/lab_pin_result.js?v=14',
  '/lab_pin_result.js?v=15',
  '/lab_pin_result.js?v=16',
  '/lab_pin_result.js?v=17',
  '/lab_pin_result.js?v=18',
  '/lab_pin_result.js?v=19',
  '/lab_pin_result.js?v=20',
  '/lab_pin_result.js?v=21',
  '/lab_pin_result.js?v=22',
  '/lab_pin_result.js?v=23',
  '/lab_pin_result.js?v=24',
  '/lab_pin_result.js?v=25',
  '/lab_pin_result.js?v=26',
  '/lab_history_strip.js?v=1',
  '/lab_history_strip.js?v=2',
  '/lab_history_strip.js?v=3',
  '/lab_history_strip.js?v=4',
  '/lab_history_strip.js?v=5',
  '/lab_history_strip.js?v=6',
  '/lab_history_strip.js?v=7',
  '/lab_history_strip.css?v=1',
  '/lab_history_strip.css?v=2',
  '/lab_history_strip.css?v=3',
  '/lab_history_strip.css?v=4',
  '/vilda_lab_packages.js?v=1',
  '/vilda_lab_packages.js?v=2',
  '/vilda_lab_packages.js?v=3',
  '/vilda_lab_packages.js?v=4',
  '/vilda_lab_packages.js?v=5',
  '/vilda_lab_packages.js?v=6',
  '/vilda_lab_packages.js?v=7',
  '/vilda_lab_packages.js?v=8',
  '/vilda_lab_packages.js?v=9',
  '/vilda_lab_packages.js?v=10',
  '/vilda_lab_packages.js?v=11',
  '/vilda_lab_packages.js?v=12',
  '/vilda_lab_packages.js?v=13',
  '/vilda_lab_packages.js?v=14',
  '/vilda_lab_packages.js?v=15',
  '/vilda_lab_packages.js?v=16',
  '/vilda_lab_packages.js?v=17',
  '/vilda_lab_packages.js?v=18',
  '/vilda_lab_packages.js?v=19',
  '/vilda_lab_packages.js?v=20',
  '/vilda_lab_packages.js?v=21',
  '/vilda_lab_packages.js?v=22',
  '/vilda_lab_packages.js?v=23',
  '/klirens.xlsx',
  '/zscore_przyklad_palczewska.xlsx',
  '/zscore_przyklad_olaf.xlsx',
  '/macro_examples_dictionary_pl.json',
  '/macro_ui_copy_pl.json',
  '/micronorms_norms.json',
  '/micronorms_ul.json',
  '/micronorms_safe_levels.json',
  '/micronorms_quicksets.json',
  '/normy-02.01.pdf',
  '/thyroid_neck_levels_pl.png',
  '/IMG_8041.JPG',
  '/edu-video-ui.css',
  '/posters/omnitrope_poster.png',
  '/posters/genotropin_poster.png',
  '/posters/ngenla_poster.png',
  '/posters/przelicznik_doposilkowy_poster.png',
  '/pwa-icons/icon-40x40.png',
  '/pwa-icons/icon-48x48.png',
  '/pwa-icons/icon-58x58.png',
  '/pwa-icons/icon-60x60.png',
  '/pwa-icons/icon-72x72.png',
  '/pwa-icons/icon-76x76.png',
  '/pwa-icons/icon-80x80.png',
  '/pwa-icons/icon-87x87.png',
  '/pwa-icons/icon-96x96.png',
  '/pwa-icons/icon-114x114.png',
  '/pwa-icons/icon-120x120.png',
  '/pwa-icons/icon-128x128.png',
  '/pwa-icons/icon-136x136.png',
  '/pwa-icons/icon-144x144.png',
  '/pwa-icons/icon-152x152.png',
  '/pwa-icons/icon-167x167.png',
  '/pwa-icons/icon-180x180.png',
  '/pwa-icons/icon-192x192.png',
  '/pwa-icons/icon-256x256.png',
  '/pwa-icons/icon-384x384.png',
  '/pwa-icons/icon-512x512-maskable.png',
  '/pwa-icons/icon-512x512.png',
  '/pwa-icons/icon-1024x1024.png',
  '/vilda_crypto_strength_explainer.js',
  '/vilda_crypto_strength_explainer.js?v=1',
  '/vilda_crypto_strength_explainer.js?v=2',
  '/vilda_crypto_strength_explainer.js?v=3',
  '/vilda_crypto_strength_explainer.js?v=4',
  '/vilda_crypto_strength_explainer.js?v=5',
  '/vilda_crypto_strength_explainer.js?v=6',
  '/vilda_shell.js',
  '/vilda_shell.js?v=1',
  '/vilda_shell.js?v=2',
  '/vilda_shell.js?v=3',
  '/vilda_shell.js?v=4',
  '/vilda_shell.js?v=5',
  '/vilda_shell.js?v=6',
  '/vilda_shell.js?v=7',
  '/vilda_shell.js?v=8',
  '/vilda_shell.js?v=9',
  '/vilda_shell.js?v=10',
  '/vilda_shell.js?v=11',
  '/vilda_shell.js?v=12',
  '/vilda_shell.js?v=13',
  '/vilda_shell.js?v=14',
  '/vilda_shell.js?v=15',
  '/vilda_shell.js?v=16',
  '/vilda_shell.js?v=17',
  '/vilda_shell.js?v=18',
  '/vilda_shell.js?v=19',
  '/vilda_shell.js?v=20',
  '/vilda_shell.js?v=21',
  '/vilda_shell.js?v=22',
  '/vilda_shell.js?v=23',
  '/vilda_shell.js?v=24',
  '/vilda_shell.js?v=25',
  '/vilda_shell.js?v=26',
  '/vilda_shell.js?v=27',
  '/vilda_shell.js?v=28',
  '/vilda_shell.js?v=29',
  '/vilda_shell.js?v=30',
  '/vilda_shell.js?v=31',
  '/vilda_shell.js?v=32',
  '/vilda_shell.js?v=33',
  '/vilda_shell.js?v=34',
  '/vilda_shell.js?v=35',
  '/vilda_shell.js?v=36',
  '/vilda_shell.js?v=40',
  '/vilda_shell.js?v=41',
  '/vilda_shell.js?v=42',
  '/vilda_shell.js?v=43',
  '/vilda_shell.js?v=44',
  '/vilda_shell.js?v=45',
  '/vilda_shell.js?v=46',
  '/vilda_shell.js?v=47',
  '/vilda_shell.js?v=48',
  '/vilda_shell.js?v=49',
  '/vilda_shell.js?v=50',
  '/vilda_shell.js?v=51',
  '/vilda_shell.js?v=52',
  '/vilda_shell.js?v=53',
  '/vilda_shell.js?v=54',
  '/vilda_shell.js?v=55',
  '/vilda_shell.js?v=56',
  '/vilda_shell.js?v=57',
  '/vilda_shell.js?v=58',
  '/vilda_shell.js?v=59',
  '/vilda_shell.js?v=60',
  '/vilda_shell.js?v=61',
  '/vilda_shell.js?v=62',
  '/vilda_shell.js?v=63',
  '/vilda_shell.js?v=64',
  '/vilda_shell.js?v=65',
  '/vilda_shell.js?v=66',
  '/vilda_shell.js?v=67',
  '/vilda_shell.js?v=68',
  '/vilda_shell.js?v=69',
  '/vilda_shell.js?v=70',
  '/vilda_shell.js?v=71',
  '/vilda_shell.js?v=72',
  '/vilda_shell.js?v=73',
  '/vilda_shell.js?v=74',
  '/vilda_shell.js?v=75',
  '/vilda_shell.js?v=76',
  '/vilda_shell.js?v=77',
  '/vilda_shell.js?v=78',
  '/vilda_shell.js?v=79',
  '/vilda_shell.js?v=80',
  '/vilda_shell.js?v=81',
  '/vilda_shell.js?v=82',
  '/vilda_shell.js?v=83',
  '/vilda_shell.js?v=84',
  '/vilda_shell.js?v=85',
  '/vilda_shell.js?v=86',
  '/vilda_shell.js?v=87',
  '/vilda_shell.js?v=88',
  '/vilda_shell.js?v=89',
  '/vilda_shell.js?v=90',
  '/vilda_shell.js?v=91',
  '/vilda_shell.js?v=92',
  '/vilda_shell.js?v=93',
  '/vilda_shell.js?v=94',
  '/vilda_shell.js?v=95',
  '/vilda_shell.js?v=96',
  '/vilda_shell.js?v=97',
  '/vilda_shell.js?v=98',
  '/vilda_shell.js?v=99',
  '/vilda_shell.js?v=100',
  '/vilda_shell.js?v=101',
  '/vilda_shell.js?v=102',
  '/vilda_shell.js?v=103',
  '/vilda_shell.js?v=104',
  '/vilda_shell.js?v=105',
  '/vilda_shell.js?v=106',
  '/vilda_shell.js?v=107',
  '/vilda_shell.js?v=108',
  '/vilda_shell.js?v=109',
  '/vilda_shell.js?v=110',
  '/vilda_shell.js?v=111',
  '/vilda_shell.js?v=112',
  '/vilda_shell.js?v=113',
  '/vilda_shell.js?v=114',
  '/vilda_shell.js?v=115',
  '/vilda_shell.js?v=116',
  '/vilda_shell.js?v=117',
  '/vilda_shell.js?v=118',
  '/vilda_shell.js?v=119',
  '/vilda_shell.js?v=120',
  '/vilda_shell.js?v=121',
  '/vilda_shell.js?v=122',
  '/vilda_shell.js?v=123',
  '/vilda_shell.js?v=124',
  '/vilda_shell.js?v=125',
  '/vilda_shell.js?v=126',
  '/vilda_shell.js?v=127',
  '/vilda_shell.js?v=128',
  '/vilda_shell.js?v=129',
  '/vilda_shell.js?v=130',
  '/vilda_shell.js?v=131',
  '/vilda_shell.js?v=132',
  '/vilda_shell.js?v=133',
  '/vilda_shell.css',
  '/vilda_shell.css?v=1',
  '/vilda_shell.css?v=2',
  '/vilda_shell.css?v=3',
  '/vilda_shell.css?v=4',
  '/vilda_shell.css?v=5',
  '/vilda_shell.css?v=6',
  '/vilda_shell.css?v=7',
  '/vilda_shell.css?v=10',
  '/vilda_shell.css?v=11',
  '/vilda_shell.css?v=12',
  '/vilda_shell.css?v=13',
  '/vilda_shell.css?v=14',
  '/vilda_shell.css?v=15',
  '/vilda_shell.css?v=16',
  '/vilda_shell.css?v=17',
  '/vilda_shell.css?v=18',
  '/vilda_shell.css?v=19',
  '/vilda_shell.css?v=20',
  '/vilda_shell.css?v=21',
  '/vilda_shell.css?v=22',
  '/vilda_shell.css?v=23',
  '/vilda_shell.css?v=24',
  '/vilda_shell.css?v=25',
  '/vilda_shell.css?v=26',
  '/vilda_shell.css?v=27',
  '/vilda_save_status_indicator.css?v=4',
  '/vilda_save_status_indicator.css?v=5',
  '/vilda_save_status_indicator.css?v=6',
  '/vilda_frame_sync.js',
  '/vilda_frame_sync.js?v=1',
  '/vilda_frame_sync.js?v=2',
  '/vilda_frame_sync.js?v=3',
  '/vilda_frame_sync.js?v=4',
  '/vilda_frame_sync.js?v=5',
  '/vilda_frame_sync.js?v=6',
  '/vilda_advanced_growth.js?v=30',
  '/inline_index_07.js?v=2',
  '/vilda_publication_creator.js?v=1',
  '/vilda_publication_creator.js?v=2',
  '/vilda_publication_creator.js?v=3',
  '/vilda_publication_creator.js?v=4',
  '/vilda_publication_creator.js?v=5',
  '/vilda_publication_creator.js?v=6',
  '/vilda_advanced_growth.js?v=31',
  '/vilda_publication_creator.js?v=7',
  '/vilda_publication_creator.js?v=8',
  '/vilda_publication_creator.js?v=9',
  '/vilda_publication_creator.js?v=10',
  '/inline_index_07.js?v=3',
  '/inline_index_03.js?v=5',
  '/inline_index_03.js?v=6',
  '/inline_index_03.js?v=7',
  '/inline_index_03.js?v=8',
  '/inline_index_03.js?v=9',
  '/inline_index_03.js?v=10',
  '/vilda_advanced_growth.js?v=32',
  '/vilda_publication_creator.js?v=11',
  '/inline_index_07.js?v=4',
  '/inline_index_07.js?v=5',
  '/inline_index_07.js?v=6',
  '/inline_index_07.js?v=7',
  '/inline_index_07.js?v=8',
  '/inline_index_07.js?v=9',
  '/vilda_publication_creator.js?v=12',
  '/vilda_publication_creator.js?v=13',
  '/vilda_publication_creator.js?v=14',
  '/vilda_publication_creator.js?v=15',
  '/vilda_publication_creator.js?v=16',
  '/vilda_publication_creator.js?v=17',
  '/vilda_publication_creator.js?v=18',
  '/vilda_publication_creator.js?v=19',
  '/vilda_publication_creator.js?v=20',
  '/vilda_publication_creator.js?v=21',
  '/vilda_publication_creator.js?v=22',
  '/vilda_publication_creator.js?v=23',
  '/vilda_publication_creator.js?v=24',
  '/vilda_publication_creator.js?v=25',
  '/vilda_publication_creator.js?v=26',
  '/vilda_publication_creator.js?v=27',
  '/vilda_publication_creator.js?v=28',
  '/vilda_publication_creator.js?v=29',
  '/vilda_centile_interpolation.js',
  '/vilda_centile_interpolation.js?v=1',
  '/app.js?v=192',
  '/inline_index_03.js?v=11',
  '/inline_index_04.js?v=24',
  '/inline_index_05.js?v=2',
  '/inline_index_07.js?v=10',
  '/inline_index_07.js?v=11',
  '/inline_index_07.js?v=12',
  '/inline_index_07.js?v=13',
  '/inline_index_07.js?v=14',
  '/inline_index_07.js?v=15',
  '/inline_index_07.js?v=16',
  '/inline_index_07.js?v=17',
  '/inline_index_07.js?v=18',
  '/inline_index_07.js?v=19',
  '/inline_index_07.js?v=20',
  '/inline_index_07.js?v=21',
  '/inline_docpro_05.js?v=2',
  '/vilda_centile_interpolation.js?v=2',
  '/inline_index_03.js?v=12',
  '/inline_index_04.js?v=25',
  '/inline_index_04.js?v=26',
  '/inline_index_04.js?v=27',
  '/inline_index_04.js?v=28',
  '/inline_index_04.js?v=29',
  '/inline_index_04.js?v=30',
  '/inline_index_04.js?v=31',
  '/inline_index_04.js?v=32',
  '/inline_index_04.js?v=33',
  '/inline_index_04.js?v=34',
  '/inline_index_04.js?v=35',
  '/inline_index_05.js?v=3',
  '/vilda_centile_charts.js',
  '/vilda_centile_charts.js?v=1',
  '/vilda_centile_charts.js?v=2',
  '/inline_index_03.js?v=13',
  '/inline_index_03.js?v=14',
  '/inline_index_03.js?v=15',
  '/inline_index_03.js?v=16',
  '/inline_index_03.js?v=17',
  '/inline_index_03.js?v=18',
  '/vilda_diet_recommendations.js?v=5',
  '/vilda_diet_recommendations.js?v=6',
  '/vilda_diet_recommendations.js?v=7',
  '/vilda_diet_recommendations.js?v=8',
  '/vilda_diet_recommendations.js?v=9',
  '/vilda_patient_report.js?v=6',
  '/vilda_diet_recommendations.js?v=10',
  '/vilda_diet_recommendations.js?v=11',
  '/vilda_diet_recommendations.js?v=12',
  '/vilda_diet_recommendations.js?v=13',
  '/vilda_growth_card_c.js?v=6',
  '/vilda_advanced_growth.js?v=33',
  '/app.js?v=193',
  '/app.js?v=194',
  '/app.js?v=195',
  '/app.js?v=196',
  '/vilda_diet_recommendations.js?v=14',
  '/vilda_diet_recommendations.js?v=15',
  '/vilda_diet_recommendations.js?v=16',
  '/vilda_diet_recommendations.js?v=17',
  '/vilda_patient_report.js?v=7',
  '/vilda_patient_report.js?v=8',
  '/vilda_patient_report.js?v=9',
  '/vilda_bmi_journey.js?v=3',
  '/app.js?v=197',
  '/app.js?v=198',
  '/app.js?v=199',
  '/app.js?v=200',
  '/app.js?v=201',
  '/app.js?v=202',
  '/app.js?v=203',
  '/vilda_diet_plan_ui.js?v=4',
  '/vilda_diet_plan_ui.js?v=5',
  '/vilda_update_prep.js?v=70',
  '/vilda_diet_plan_ui.js?v=6',
  '/vilda_bmi_journey.js?v=4',
  '/vilda_diet_plan_ui.js?v=7',
  '/reposition.js?v=6',
  '/vilda_diet_plan_ui.js?v=8',
  '/vilda_bmi_journey.js?v=5',
  '/vilda_bmi_journey.js?v=6',
  '/vilda_update_prep.js?v=71',
  '/vilda_name_fix.js',
  '/vilda_name_fix.js?v=1',
  '/vilda_name_fix.js?v=2',
  '/vilda_name_fix.js?v=3',
  '/vilda_name_fix.js?v=4',
  '/vilda_name_fix.js?v=5',
  '/vilda_name_fix.js?v=6',
  '/vilda_name_fix.js?v=7',
  '/vilda_data_import_export.js?v=54',
  '/vilda_data_import_export.js?v=55',
  '/vilda_data_import_export.js?v=56',
  '/vilda_data_import_export.js?v=57',
  '/vilda_update_prep.js?v=72',
  '/vilda_diet_plan_ui.js?v=9',
  '/vilda_bmi_journey.js?v=7',
  '/vilda_khamis_roche.js?v=2',
  '/vilda_growth_card_c.js?v=7',
  '/vilda_advanced_growth.js?v=34',
  '/vilda_summary_cards.js?v=25',
  '/vilda_auth_ui.js?v=396',
  '/vilda_auth_ui.js?v=397',
  '/vilda_auth_ui.js?v=398',
  '/vilda_auth_ui.js?v=399',
  '/vilda_auth_ui.js?v=400',
  '/vilda_auth_ui.js?v=401',
  '/vilda_auth_ui.js?v=402',
  '/vilda_auth_ui.js?v=403',
  '/vilda_auth_ui.js?v=404',
  '/vilda_auth_ui.js?v=405',
  '/vilda_auth_ui.js?v=406',
  '/vilda_auth_ui.js?v=407',
  '/vilda_auth_ui.js?v=408',
  '/vilda_auth_ui.js?v=409',
  '/vilda_auth_ui.js?v=410',
  '/vilda_auth_ui.js?v=411',
  '/vilda_auth_ui.js?v=412',
  '/vilda_reminders_collapse.js?v=2',
  '/wfh_module.js?v=2',
  '/wfh_module.js?v=3',
  '/vilda_update_prep.js?v=73',
  '/vilda_update_prep.js?v=74',
  '/vilda_update_prep.js?v=75',
  '/vilda_update_prep.js?v=76',
  '/vilda_update_prep.js?v=77',
  '/vilda_update_prep.js?v=78',
  '/vilda_update_prep.js?v=79',
  '/vilda_update_prep.js?v=80',
  '/vilda_update_prep.js?v=81',
  '/vilda_update_prep.js?v=82',
  '/vilda_update_prep.js?v=83',
  '/vilda_update_prep.js?v=84',
  '/vilda_update_prep.js?v=85',
  '/vilda_update_prep.js?v=86',
  '/vilda_update_prep.js?v=87',
  '/vilda_update_prep.js?v=88',
  '/vilda_update_prep.js?v=89',
  '/vilda_update_prep.js?v=90',
  '/vilda_update_prep.js?v=91',
  '/vilda_update_prep.js?v=92',
  '/vilda_update_prep.js?v=93',
  '/vilda_update_prep.js?v=94',
  '/vilda_update_prep.js?v=95',
  '/vilda_update_prep.js?v=96',
  '/vilda_update_prep.js?v=97',
  '/vilda_update_prep.js?v=98',
  '/vilda_update_prep.js?v=99',
  '/vilda_update_prep.js?v=100',
  '/vilda_update_prep.js?v=101',
  '/vilda_update_prep.js?v=102',
  '/custom-fixes.js?v=58',
  '/custom-fixes.js?v=59',
  '/custom-fixes.js?v=60',
  '/custom-fixes.js?v=61',
  '/custom-fixes.js?v=62',
  '/custom-fixes.js?v=63',
  '/custom-fixes.js?v=64',
  '/custom-fixes.js?v=65',
  '/custom-fixes.js?v=66',
  '/custom-fixes.js?v=67',
  '/custom-fixes.js?v=68',
  '/custom-fixes.js?v=69',
  '/custom-fixes.js?v=70',
  '/custom-fixes.js?v=71',
  '/custom-fixes.js?v=72',
  '/custom-fixes.js?v=73',
  '/custom-fixes.js?v=74',
  '/custom-fixes.js?v=75',
  '/custom-fixes.js?v=76',
  '/custom-fixes.js?v=77',
  '/custom-fixes.js?v=78',
  '/custom-fixes.js?v=79',
  '/custom-fixes.js?v=80',
  '/custom-fixes.js?v=81',
  '/custom-fixes.js?v=82',
  '/custom-fixes.js?v=83',
  '/custom-fixes.js?v=84',
  '/custom-fixes.js?v=85',
  '/custom-fixes.js?v=86',
  '/custom-fixes.js?v=87',
  '/custom-fixes.js?v=88',
  '/custom-fixes.js?v=89',
  '/custom-fixes.js?v=90',
  '/custom-fixes.js?v=91',
  '/custom-fixes.js?v=92',
  '/custom-fixes.js?v=93',
  '/custom-fixes.js?v=94',
  '/custom-fixes.js?v=95',
  '/custom-fixes.js?v=96',
  '/custom-fixes.js?v=97',
  '/custom-fixes.js?v=98',
  '/custom-fixes.js?v=99',
  '/reposition.js?v=7',
  '/vilda_klawiatura.js?v=1',
  '/vilda_klawiatura.js?v=2',
  '/vilda_klawiatura.js?v=3',
  '/vilda_patient_report.js?v=10',
  '/vilda_summary_cards.js?v=26',
  '/vitalSigns.js?v=3',
  '/respiratory_module.js?v=4',
  '/vitalSigns.js?v=4',
  '/respiratory_module.js?v=5',
  '/vitalSigns.js?v=5',
  '/respiratory_module.js?v=6',
  '/bp_module.js?v=5',
  '/respiratory_module.js?v=7',
  '/respiratory_module.js?v=8',
  '/bp_module.js?v=6',
  '/vitalSigns.js?v=6',
  '/bp_module.js?v=7',
  '/bp_module.js?v=8',
  '/bp_module.js?v=9',
  '/bp_module.js?v=10',
  '/bp_module.js?v=11',
  '/bp_module.js?v=12',
  '/vilda_patient_report.js?v=11',
  '/vilda_patient_report.js?v=12',
  '/vilda_patient_narrative.js?v=1',
  '/vilda_patient_narrative_ui.js?v=1',
  '/vilda_growth_card_c.js?v=8',
  '/vilda_growth_card_c.js?v=9',
  '/vilda_growth_card_c.js?v=10',
  '/vilda_growth_card_c.js?v=11',
  '/vilda_advanced_growth.js?v=40',
  '/advanced_growth_kowd.js?v=3',
  '/vilda_growth_card_c.js?v=12',
  '/vilda_advanced_growth.js?v=41',
  '/vilda_blum_iss.js?v=2',
  '/vilda_growth_card_c.js?v=13',
  '/vilda_advanced_growth.js?v=42',
  '/vilda_growth_card_c.js?v=14',
  '/reinehr_cdgp_data.js?v=2',
  '/advanced_growth_kowd.js?v=4',
  '/advanced_growth_kowd.js?v=5',
  '/advanced_growth_kowd.js?v=6',
  '/advanced_growth_kowd.js?v=7',
  '/vilda_blum_iss.js?v=1',
  '/vilda_patient_narrative.js?v=2',
  '/vilda_patient_narrative_ui.js?v=2',
  '/vilda_patient_report.js?v=13',
  '/vilda_patient_report.js?v=14',
  '/vilda_patient_report.js?v=15',
  '/vilda_patient_report.js?v=16',
  '/vilda_patient_report.js?v=17',
  '/vilda_patient_narrative_ui.js?v=3',
  '/vilda_trajectory_analysis.js?v=12',
  '/vilda_auth_ui.js?v=413',
  '/vilda_epicrisis.js?v=15',
  '/vilda_patient_narrative.js?v=3',
  '/bisphos_therapy_monitor.js?v=5',
  '/bisphos_therapy_monitor.js?v=6',
  '/obesity_therapy_monitor.js?v=15',
  '/obesity_therapy_monitor.js?v=16',
  '/obesity_therapy_monitor.js?v=17',
  '/obesity_therapy_monitor.js?v=18',
  '/obesity_therapy_monitor.js?v=19',
  '/obesity_therapy_monitor.js?v=20',
  '/obesity_therapy_monitor.js?v=21',
  '/obesity_therapy_monitor.js?v=22',
  '/obesity_therapy_monitor.js?v=23',
  '/obesity_therapy_monitor.js?v=24',
  '/obesity_therapy_monitor.js?v=25',
  '/obesity_therapy_monitor.js?v=26',
  '/obesity_therapy_monitor.js?v=27',
  '/obesity_therapy_monitor.js?v=28',
  '/obesity_therapy_monitor.js?v=29',
  '/obesity_therapy_monitor.js?v=30',
  '/obesity_therapy_monitor.js?v=31',
  '/obesity_therapy_monitor.js?v=32',
  '/obesity_therapy_monitor.js?v=33',
  '/obesity_therapy_monitor.js?v=34',
  '/obesity_therapy_monitor.js?v=35',
  '/obesity_therapy_monitor.js?v=36',
  '/obesity_therapy_monitor.js?v=37',
  '/obesity_therapy_monitor.js?v=38',
  '/obesity_therapy_monitor.js?v=39',
  '/obesity_therapy_monitor.js?v=40',
  '/obesity_therapy_monitor.js?v=41',
  '/obesity_therapy_monitor.js?v=42',
  '/obesity_therapy_monitor.js?v=43',
  '/vilda_cykle_leczenia.js?v=1',
  '/vilda_cykle_leczenia.js?v=2',
  '/vilda_cykle_leczenia.js?v=3',
  '/vilda_cykle_leczenia.js?v=4',
  '/vilda_cykle_leczenia.js?v=5',
  '/vilda_cykle_leczenia.js?v=6',
  '/vilda_cykle_leczenia.js?v=7',
  '/vilda_cykle_leczenia.js?v=8',
  '/vilda_cykle_leczenia.js?v=9',
  '/vilda_cykle_leczenia.js?v=10',
  '/vilda_cykle_leczenia.js?v=11',
  '/vilda_cykle_leczenia.js?v=12',
  '/vilda_cykle_leczenia.js?v=13',
  '/vilda_cykle_leczenia.js?v=14',
  '/vilda_cykle_leczenia.js?v=15',
  '/vilda_cykle_leczenia.js?v=16',
  '/vilda_cykle_leczenia.js?v=17',
  '/vilda_cykle_leczenia.js?v=18',
  '/vilda_cykle_leczenia.js?v=19',
  '/vilda_cykle_leczenia.js?v=20',
  '/vilda_cykle_leczenia.js?v=21',
  '/vilda_cykle_leczenia.js?v=22',
  '/vilda_cykle_leczenia.js?v=23',
  '/vilda_cykle_leczenia.js?v=24',
  '/vilda_cykle_leczenia.js?v=25',
  '/vilda_cykle_leczenia.js?v=26',
  '/vilda_cykle_leczenia.js?v=27',
  '/vilda_cykle_leczenia.js?v=28',
  '/growth-basic-module.js?v=14',
  '/vilda_advanced_growth.js?v=35',
  '/vilda_auth_ui.js?v=414',
  '/vilda_epicrisis.js?v=16',
  '/vilda_growth_prediction_validation.js?v=9',
  '/vilda_growth_prediction_validation.js?v=10',
  '/vilda_growth_prediction_validation_model.js?v=1',
  '/vilda_growth_prediction_validation_model.js?v=2',
  '/vilda_growth_prediction_validation_model.js?v=3',
  '/vilda_growth_prediction_validation_model.js?v=4',
  '/vilda_growth_prediction_validation_model.js?v=5',
  '/vilda_growth_prediction_validation_model.js?v=6',
  '/vilda_growth_method_ledger.js?v=1',
  '/vilda_growth_method_ledger.js?v=2',
  '/vilda_growth_method_ledger.js?v=3',
  '/vilda_growth_prediction_validation.js?v=11',
  '/vilda_growth_prediction_validation.js?v=12',
  '/vilda_growth_prediction_validation.js?v=13',
  '/vilda_growth_prediction_validation.js?v=14',
  '/vilda_growth_prediction_validation.js?v=15',
  '/vilda_growth_prediction_validation.js?v=16',
  '/vilda_growth_prediction_validation.js?v=17',
  '/vilda_growth_prediction_validation.js?v=18',
  '/vilda_epicrisis.js?v=17',
  '/vilda_epicrisis_ui.js?v=15',
  '/vilda_prediction_drift.js?v=1',
  '/vilda_b64_checklist.js?v=1',
  '/vilda_b64_checklist.js?v=2',
  '/vilda_b64_checklist.js?v=3',
  '/vilda_b64_checklist.js?v=4',
  '/vilda_b64_checklist_ui.js?v=1',
  '/vilda_gh_response_b64.js?v=1',
  '/vilda_patient_narrative.js?v=4',
  '/vilda_patient_narrative.js?v=5',
  '/vilda_sga_catchup.js?v=1',
  '/vilda_patient_narrative_ui.js?v=4',
  '/vilda_patient_narrative_ui.js?v=5',
  '/vilda_advanced_growth.js?v=36',
  '/vilda_perinatal_source.js?v=1',
  '/vilda_perinatal_source.js?v=2',
  '/vilda_perinatal_source.js?v=3',
  '/vilda_perinatal_source.js?v=4',
  '/vilda_perinatal_source.js?v=5',
  '/vilda_urodzeniowe_rozbieznosc.js?v=1',
  '/vilda_zrodla_pacjenta.js?v=1',
  '/vilda_ds_source.js?v=1',
  '/vilda_ds_source.js?v=2',
  '/vilda_ds_source.js?v=3',
  '/vilda_ds_source.js?v=4',
  '/vilda_ds_source.js?v=5',
  '/vilda_ds_source.js?v=6',
  '/vilda_ds_source.js?v=7',
  '/vilda_ds_source.js?v=8',
  '/vilda_b64_checklist_ui.js?v=2',
  '/vilda_b64_checklist_ui.js?v=3',
  '/vilda_b64_checklist_ui.js?v=4',
  '/vilda_b64_checklist_ui.js?v=5',
  '/vilda_b64_checklist_ui.js?v=6',
  '/vilda_b64_checklist_ui.js?v=7',
  '/vilda_patient_narrative_ui.js?v=6',
  '/vilda_sga_catchup.js?v=2',
  '/vilda_patient_narrative.js?v=6',
  '/vilda_patient_narrative.js?v=7',
  '/vilda_patient_narrative.js?v=8',
  '/vilda_patient_narrative.js?v=9',
  '/vilda_patient_narrative.js?v=10',
  '/vilda_patient_narrative.js?v=11',
  '/vilda_patient_narrative.js?v=12',
  '/vilda_patient_narrative.js?v=13',
  '/vilda_patient_narrative.js?v=14',
  '/vilda_patient_narrative.js?v=15',
  '/vilda_patient_narrative.js?v=16',
  '/vilda_patient_narrative.js?v=17',
  '/vilda_patient_narrative.js?v=18',
  '/vilda_patient_narrative.js?v=19',
  '/vilda_patient_narrative_ui.js?v=7',
  '/vilda_patient_narrative_ui.js?v=8',
  '/vilda_patient_narrative_ui.js?v=9',
  '/vilda_patient_narrative.js?v=20',
  '/vilda_patient_narrative.js?v=21',
  '/vilda_patient_narrative.js?v=22',
  '/vilda_patient_narrative.js?v=23',
  '/vilda_patient_narrative.js?v=24',
  '/vilda_patient_narrative_ui.js?v=10',
  '/vilda_patient_narrative_ui.js?v=11',
  '/vilda_patient_narrative_ui.js?v=12',
  '/vilda_patient_narrative_ui.js?v=13',
  '/vilda_patient_narrative_ui.js?v=14',
  '/vilda_patient_narrative_ui.js?v=15',
  '/vilda_patient_narrative_ui.js?v=16',
  '/vilda_patient_narrative_ui.js?v=17',
  '/vilda_data_import_export.js?v=58',
  '/vilda_trajectory_analysis.js?v=13',
  '/hv_donald_data.js?v=1',
  '/hv_kelly_data.js?v=1',
  '/hv_cdgp_data.js?v=1',
  '/vilda_height_velocity.js?v=1',
  '/hv_kelly_data.js?v=2',
  '/vilda_height_velocity.js?v=2',
  '/vilda_puberty_source.js?v=1',
  '/vilda_auth_ui.js?v=415',
  '/vilda_data_import_export.js?v=59',
  '/vilda_pubertal_status.js?v=1',
  '/vilda_puberty_source.js?v=2',
  '/vilda_trajectory_analysis.js?v=14',
  '/inline_index_02.js?v=4',
  '/vilda_auth_ui.js?v=416',
  '/vilda_data_import_export.js?v=60',
  '/vilda_auth_ui.js?v=418',
  '/vilda_trajectory_analysis.js?v=16',
  '/vilda_advanced_growth.js?v=37',
  '/vilda_advanced_growth.js?v=38',
  '/vilda_advanced_growth.js?v=39',
  '/inline_index_02.js?v=5',
  '/vilda_height_velocity.js?v=3',
  '/vilda_height_velocity.js?v=4',
  '/hv_donald_data.js?v=2',
  '/hv_kelly_data.js?v=3',
  '/hv_cdgp_data.js?v=2',
  '/vilda_auth_ui.js?v=419',
  '/vilda_trajectory_analysis.js?v=17',
  '/vilda_summary_cards.js?v=28',
  '/inline_index_02.js?v=6',
  '/vilda_data_import_export.js?v=61',
  '/vilda_data_import_export.js?v=62',
  '/vilda_data_import_export.js?v=63',
  '/vilda_trajectory_analysis.js?v=15',
  '/vilda_summary_cards.js?v=27',
  '/vilda_auth_ui.js?v=417',
  '/vilda_trajectory_analysis.js?v=18',
  '/vilda_summary_cards.js?v=29',
  '/vilda_summary_cards.js?v=31',
  '/vilda_summary_cards.js?v=32',
  '/vilda_trajectory_analysis.js?v=19',
  '/vilda_trajectory_analysis.js?v=20',
  '/vilda_trajectory_analysis.js?v=21',
  '/vilda_trajectory_analysis.js?v=22',
  '/vilda_auth_ui.js?v=420',
  '/vilda_auth_ui.js?v=421',
  '/vilda_auth_ui.js?v=422',
  '/vilda_auth_ui.js?v=423',
  '/vilda_auth_ui.js?v=424',
  '/inline_index_02.js?v=7',
  '/vilda_summary_cards.js?v=30',
  '/vilda_diet_plan_ui.js?v=10',
  '/vilda_bmi_journey.js?v=8',
  '/vilda_diet_recommendations.js?v=18',
  '/vilda_diet_plan_ui.js?v=11',
  '/vilda_bmi_journey.js?v=9',
  '/vilda_diet_recommendations.js?v=19',
  '/vilda_diet_plan_ui.js?v=12',
  '/vilda_bmi_journey.js?v=10',
  '/vilda_diet_recommendations.js?v=20',
  '/vilda_data_import_export.js?v=64',
  '/vilda_diet_recommendations.js?v=21',
  '/vilda_diet_recommendations.js?v=22',
  '/tw2_data.js?v=1',
  '/vilda_tw2_prediction.js?v=1',
  '/vilda_growth_card_c.js?v=15',
  '/vilda_advanced_growth.js?v=43',
  '/tw2_data.js?v=2',
  '/vilda_tw2_prediction.js?v=2',
  '/vilda_growth_card_c.js?v=16',
  '/vilda_advanced_growth.js?v=44',
  '/vilda_pubertal_status.js?v=2',
  '/vilda_puberty_source.js?v=3',
  '/inline_index_02.js?v=8',
  '/vilda_data_import_export.js?v=65',
  '/vilda_auth_ui.js?v=425',
  '/tw2_data.js?v=3',
  '/vilda_tw2_prediction.js?v=3',
  '/vilda_growth_card_c.js?v=17',
  '/vilda_advanced_growth.js?v=45',
  '/vilda_pubertal_status.js?v=3',
  '/vilda_puberty_source.js?v=4',
  '/inline_index_02.js?v=9',
  '/vilda_data_import_export.js?v=66',
  '/vilda_auth_ui.js?v=426',
  '/tw2_data.js?v=4',
  '/vilda_tw2_prediction.js?v=4',
  '/vilda_tw2_prediction.js?v=5',
  '/vilda_growth_card_c.js?v=18',
  '/vilda_advanced_growth.js?v=46',
  '/vilda_growth_card_c.js?v=19',
  '/vilda_advanced_growth.js?v=47',
  '/vilda_pubertal_status.js?v=4',
  '/vilda_pubertal_status.js?v=5',
  '/vilda_pubertal_status.js?v=6',
  '/vilda_puberty_source.js?v=5',
  '/vilda_puberty_source.js?v=6',
  '/vilda_puberty_source.js?v=7',
  '/vilda_puberty_source.js?v=8',
  '/vilda_puberty_source.js?v=9',
  '/vilda_puberty_source.js?v=10',
  '/vilda_puberty_source.js?v=11',
  '/vilda_puberty_source.js?v=12',
  '/vilda_puberty_source.js?v=13',
  '/vilda_puberty_source.js?v=14',
  '/vilda_puberty_source.js?v=15',
  '/inline_index_02.js?v=10',
  '/vilda_data_import_export.js?v=67',
  '/vilda_auth_ui.js?v=427',
  '/vilda_auth_ui.js?v=428',
  '/vilda_auth_ui.js?v=429',
  '/vilda_auth_ui.js?v=430',
  '/vilda_puberty_profile.js?v=1',
  '/vilda_growth_card_c.js?v=20',
  '/vilda_advanced_growth.js?v=48',
  '/vilda_growth_card_c.js?v=21',
  '/vilda_advanced_growth.js?v=49',
  '/vilda_puberty_profile.js?v=2',
  '/vilda_puberty_profile.js?v=3',
  '/vilda_puberty_profile.js?v=4',
  '/vilda_growth_card_c.js?v=22',
  '/vilda_growth_card_c.js?v=23',
  '/vilda_growth_card_c.js?v=24',
  '/vilda_growth_card_c.js?v=25',
  '/vilda_growth_card_c.js?v=26',
  '/vilda_growth_card_c.js?v=27',
  '/vilda_growth_card_c.js?v=28',
  '/vilda_dob_age.js',
  '/vilda_dob_age.js?v=1',
  '/vilda_dob_age.js?v=2',
  '/vilda_dob_age.js?v=3',
  '/vilda_dob_age.js?v=4',
  '/vilda_dob_age.js?v=5',
  '/vilda_dob_age.js?v=6',
  '/vilda_dob_age.js?v=7',
  '/vilda_dob_age.js?v=8',
  '/vilda_dob_age.js?v=9',
  '/vilda_dob_age.js?v=10',
  '/vilda_dob_age.js?v=11',
  '/vilda_dob_age.js?v=12',
  '/vilda_dob_age.js?v=13',
  '/vilda_dob_age.js?v=14',
  '/vilda_dob_age.js?v=15',
  '/vilda_dob_age.js?v=16',
  '/vilda_dob_age.js?v=17',
  '/vilda_dob_age.js?v=18',
  '/vilda_dob_age.js?v=19',
  '/vilda_dob_age.js?v=20',
  '/vilda_dob_age.js?v=21',
  '/vilda_advanced_growth.js?v=50',
  '/vilda_advanced_growth.js?v=51',
  '/vilda_advanced_growth.js?v=52',
  '/vilda_advanced_growth.js?v=53',
  '/vilda_advanced_growth.js?v=54',
  '/vilda_advanced_growth.js?v=55',
  '/vilda_advanced_growth.js?v=56',
  '/vilda_advanced_growth.js?v=57',
  '/vilda_advanced_growth.js?v=58',
  '/vilda_advanced_growth.js?v=59',
  '/vilda_advanced_growth.js?v=60',
  '/vilda_advanced_growth.js?v=61',
  '/vilda_data_import_export.js?v=68',
  '/vilda_data_import_export.js?v=69',
  '/vilda_data_import_export.js?v=70',
  '/vilda_data_import_export.js?v=71',
  '/vilda_data_import_export.js?v=72',
  '/vilda_data_import_export.js?v=73',
  '/vilda_data_import_export.js?v=74',
  '/vilda_data_import_export.js?v=75',
  '/vilda_data_import_export.js?v=76',
  '/vilda_data_import_export.js?v=77',
  '/vilda_data_import_export.js?v=78',
  '/vilda_data_import_export.js?v=79',
  '/vilda_data_import_export.js?v=80',
  '/vilda_data_import_export.js?v=81',
  '/vilda_data_import_export.js?v=82',
  '/vilda_data_import_export.js?v=83',
  '/vilda_data_import_export.js?v=84',
  '/vilda_data_import_export.js?v=85',
  '/vilda_data_import_export.js?v=86',
  '/vilda_data_import_export.js?v=87',
  '/vilda_data_import_export.js?v=88',
  '/vilda_data_import_export.js?v=89',
  '/vilda_data_import_export.js?v=90',
  '/vilda_data_import_export.js?v=91',
  '/vilda_data_import_export.js?v=92',
  '/vilda_data_import_export.js?v=93',
  '/vilda_data_import_export.js?v=94',
  '/vilda_data_import_export.js?v=95',
  '/vilda_data_import_export.js?v=96',
  '/vilda_data_import_export.js?v=97',
  '/vilda_data_import_export.js?v=98',
  '/vilda_data_import_export.js?v=99',
  '/vilda_data_import_export.js?v=100',
  '/vilda_data_import_export.js?v=101',
  '/vilda_data_import_export.js?v=102',
  '/vilda_data_import_export.js?v=103',
  '/vilda_data_import_export.js?v=104',
  '/vilda_data_import_export.js?v=105',
  '/vilda_data_import_export.js?v=106',
  '/vilda_data_import_export.js?v=107',
  '/vilda_data_import_export.js?v=108',
  '/vilda_data_import_export.js?v=109',
  '/vilda_data_import_export.js?v=110',
  '/vilda_data_import_export.js?v=111',
  '/vilda_data_import_export.js?v=112',
  '/vilda_data_import_export.js?v=113',
  '/vilda_data_import_export.js?v=114',
  '/vilda_data_import_export.js?v=115',
  '/vilda_data_import_export.js?v=116',
  '/vilda_data_import_export.js?v=117',
  '/vilda_data_import_export.js?v=118',
  '/vilda_data_import_export.js?v=119',
  '/vilda_data_import_export.js?v=120',
  '/vilda_data_import_export.js?v=121',
  '/vilda_data_import_export.js?v=122',
  '/vilda_data_import_export.js?v=123',
  '/vilda_data_import_export.js?v=124',
  '/vilda_data_import_export.js?v=125',
  '/vilda_data_import_export.js?v=126',
  '/vilda_data_import_export.js?v=127',
  '/vilda_data_import_export.js?v=128',
  '/vilda_data_import_export.js?v=129',
  '/vilda_data_import_export.js?v=130',
  '/vilda_data_import_export.js?v=131',
  '/vilda_data_import_export.js?v=132',
  '/vilda_data_import_export.js?v=133',
  '/vilda_data_import_export.js?v=134',
  '/vilda_data_import_export.js?v=135',
  '/vilda_data_import_export.js?v=136',
  '/vilda_data_import_export.js?v=137',
  '/vilda_data_import_export.js?v=138',
  '/vilda_data_import_export.js?v=139',
  '/vilda_data_import_export.js?v=140',
  '/vilda_data_import_export.js?v=141',
  '/vilda_data_import_export.js?v=142',
  '/vilda_data_import_export.js?v=143',
  '/vilda_data_import_export.js?v=144',
  '/vilda_data_import_export.js?v=145',
  '/vilda_data_import_export.js?v=146',
  '/vilda_data_import_export.js?v=147',
  '/vilda_data_import_export.js?v=148',
  '/vilda_data_import_export.js?v=149',
  '/vilda_data_import_export.js?v=150',
  '/vilda_data_import_export.js?v=151',
  '/vilda_data_import_export.js?v=152',
  '/vilda_data_import_export.js?v=153',
  '/vilda_data_import_export.js?v=154',
  '/vilda_data_import_export.js?v=155',
  '/vilda_data_import_export.js?v=156',
  '/vilda_data_import_export.js?v=157',
  '/vilda_data_import_export.js?v=158',
  '/vilda_data_import_export.js?v=159',
  '/vilda_data_import_export.js?v=160',
  '/vilda_data_import_export.js?v=161',
  '/vilda_data_import_export.js?v=162',
  '/vilda_data_import_export.js?v=163',
  '/vilda_data_import_export.js?v=164',
  '/vilda_data_import_export.js?v=165',
  '/vilda_data_import_export.js?v=166',
  '/vilda_data_import_export.js?v=167',
  '/vilda_data_import_export.js?v=168',
  '/vilda_data_import_export.js?v=169',
  '/vilda_data_import_export.js?v=170',
  '/vilda_data_import_export.js?v=171',
  '/vilda_data_import_export.js?v=172',
  '/vilda_data_import_export.js?v=173',
  '/vilda_data_import_export.js?v=174',
  '/vilda_data_import_export.js?v=175',
  '/vilda_data_import_export.js?v=176',
  '/vilda_data_import_export.js?v=177',
  '/vilda_data_import_export.js?v=178',
  '/vilda_data_import_export.js?v=179',
  '/vilda_data_import_export.js?v=180',
  '/vilda_data_import_export.js?v=181',
  '/vilda_data_import_export.js?v=182',
  '/vilda_data_import_export.js?v=183',
  '/vilda_data_import_export.js?v=184',
  '/vilda_data_import_export.js?v=185',
  '/vilda_data_import_export.js?v=186',
  '/vilda_data_import_export.js?v=187',
  '/vilda_data_import_export.js?v=188',
  '/vilda_data_import_export.js?v=189',
  '/vilda_data_import_export.js?v=190',
  '/vilda_data_import_export.js?v=191',
  '/vilda_data_import_export.js?v=192',
  '/vilda_data_import_export.js?v=193',
  '/vilda_data_import_export.js?v=194',
  '/vilda_data_import_export.js?v=195',
  '/vilda_data_import_export.js?v=196',
  '/vilda_baseline_pacjenta.js?v=1',
  '/vilda_baseline_pacjenta.js?v=2',
  '/vilda_baseline_pacjenta.js?v=3',
  '/vilda_baseline_pacjenta.js?v=4',
  '/vilda_baseline_pacjenta.js?v=5',
  '/vilda_baseline_pacjenta.js?v=6',
  '/vilda_baseline_pacjenta.js?v=7',
  '/vilda_baseline_pacjenta.js?v=8',
  '/vilda_baseline_pacjenta.js?v=9',
  '/vilda_pola_tozsamosci.js?v=1',
  '/vilda_pola_tozsamosci.js?v=2',
  '/vilda_pola_tozsamosci.js?v=3',
  '/vilda_pola_tozsamosci.js?v=4',
  '/vilda_pola_tozsamosci.js?v=5',
  '/vilda_pola_tozsamosci.js?v=6',
  '/vilda_imiona_plec_dane.js?v=1',
  '/vilda_plec_z_imienia.js?v=1',
  '/vilda_plec_z_imienia.js?v=2',
  '/vilda_plec_z_imienia.js?v=3',
  '/vilda_sds_wzrostu.js?v=1',
  '/vilda_sds_wzrostu.js?v=2',
  '/vilda_sds_wzrostu.js?v=3',
  '/vilda_sds_wzrostu.js?v=4',
  '/vilda_sds_wzrostu.js?v=5',
  '/vilda_bmi.js?v=1',
  '/vilda_bmi.js?v=2',
  '/vilda_bmi.js?v=3',
  '/vilda_bmi.js?v=4',
  '/vilda_bmi.js?v=5',
  '/vilda_bmi.js?v=6',
  '/vilda_bmi.js?v=7',
  '/vilda_bmi.js?v=8',
  '/vilda_bmi.js?v=9',
  '/vilda_bmi.js?v=10',
  '/vilda_farmakoterapia.js?v=1',
  '/vilda_raport_plan.js?v=1',
  '/vilda_raport_plan.js?v=2',
  '/vilda_raport_plan.js?v=3',
  '/vilda_raport_plan.js?v=4',
  '/vilda_raport_plan.js?v=5',
  '/vilda_raport_plan.js?v=6',
  '/vilda_raport_plan.js?v=7',
  '/vilda_raport_plan.js?v=8',
  '/vilda_raport_plan.js?v=9',
  '/vilda_raport_plan.js?v=10',
  '/vilda_raport_plan.js?v=11',
  '/vilda_raport_plan.js?v=12',
  '/vilda_raport_plan.js?v=13',
  '/vilda_raport_plan.js?v=14',
  '/vilda_raport_plan.js?v=15',
  '/vilda_raport_plan.js?v=16',
  '/vilda_raport_plan.js?v=17',
  '/vilda_raport_plan.js?v=18',
  '/vilda_raport_plan.js?v=19',
  '/vilda_raport_plan.js?v=20',
  '/vilda_raport_plan.js?v=21',
  '/vilda_raport_plan.js?v=22',
  '/vilda_masa.js?v=1',
  '/vilda_werdykt.js?v=1',
  '/vilda_werdykt.js?v=2',
  '/vilda_werdykt.js?v=3',
  '/vilda_werdykt.js?v=4',
  '/vilda_werdykt.js?v=5',
  '/vilda_werdykt.js?v=6',
  '/vilda_werdykt.js?v=7',
  '/vilda_postepy_doroslego_dane.js?v=1',
  '/vilda_postepy_doroslego_dane.js?v=2',
  '/vilda_postepy_doroslego_dane.js?v=3',
  '/vilda_postepy_doroslego_dane.js?v=4',
  '/vilda_postepy_doroslego_dane.js?v=5',
  '/vilda_obwod_talii_dane.js?v=1',
  '/vilda_obwod_talii.js?v=1',
  '/vilda_postepy_doroslego.js?v=1',
  '/vilda_postepy_doroslego.js?v=2',
  '/vilda_postepy_doroslego.js?v=3',
  '/vilda_postepy_doroslego.js?v=4',
  '/vilda_postepy_doroslego.js?v=5',
  '/vilda_postepy_doroslego.js?v=6',
  '/vilda_postepy_doroslego.js?v=7',
  '/vilda_postepy_doroslego.js?v=8',
  '/vilda_postepy_doroslego.js?v=9',
  '/vilda_postepy_doroslego.js?v=10',
  '/vilda_postepy_doroslego.js?v=11',
  '/vilda_postepy_doroslego.js?v=12',
  '/vilda_postepy_doroslego.js?v=13',
  '/vilda_postepy_doroslego_ui.js?v=1',
  '/vilda_postepy_doroslego_ui.js?v=2',
  '/vilda_postepy_doroslego_ui.js?v=3',
  '/vilda_postepy_doroslego_ui.js?v=4',
  '/vilda_postepy_doroslego_ui.js?v=5',
  '/vilda_postepy_doroslego_ui.js?v=6',
  '/vilda_postepy_doroslego_ui.js?v=7',
  '/vilda_postepy_doroslego_ui.js?v=8',
  '/vilda_postepy_doroslego_ui.js?v=9',
  '/vilda_postepy_doroslego_ui.js?v=10',
  '/vilda_postepy_doroslego_wydruk.js?v=1',
  '/vilda_postepy_doroslego_wydruk.js?v=2',
  '/vilda_postepy_doroslego_wydruk.js?v=3',
  '/vilda_postepy_doroslego_wydruk.js?v=4',
  '/vilda_postepy_doroslego_wydruk.js?v=5',
  '/vilda_postepy_doroslego_wydruk.js?v=6',
  '/vilda_postepy_doroslego_wydruk.js?v=7',
  '/vilda_tempo_wzrastania.js?v=1',
  '/vilda_tempo_wzrastania.js?v=2',
  '/vilda_tempo_wzrastania.js?v=3',
  '/vilda_tempo_wzrastania.js?v=4',
  '/vilda_tempo_wzrastania.js?v=5',
  '/vilda_trajectory_analysis.js?v=23',
  '/vilda_advanced_growth.js?v=62',
  '/app.js?v=204',
  '/growth-basic-module.js?v=15',
  '/growth-basic-module.js?v=16',
  '/growth-basic-module.js?v=17',
  '/growth-basic-module.js?v=18',
  '/growth-basic-module.js?v=19',
  '/growth-basic-module.js?v=20',
  '/growth-basic-module.js?v=21',
  '/growth-basic-module.js?v=22',
  '/growth-basic-module.js?v=23',
  '/growth-basic-module.js?v=24',
  '/growth-basic-module.js?v=25',
  '/growth-basic-module.js?v=26',
  '/growth-basic-module.js?v=27',
  '/growth-basic-module.js?v=28',
  '/growth-basic-module.js?v=29',
  '/growth-basic-module.js?v=30',
  '/vilda_summary_cards.js?v=33',
  '/vilda_summary_cards.js?v=34',
  '/vilda_summary_cards.js?v=35',
  '/vilda_summary_cards.js?v=36',
  '/vilda_summary_cards.js?v=37',
  '/vilda_summary_cards.js?v=38',
  '/vilda_summary_cards.js?v=39',
  '/vilda_summary_cards.js?v=40',
  '/vilda_summary_cards.js?v=41',
  '/vilda_summary_cards.js?v=42',
  '/vilda_summary_cards.js?v=43',
  '/vilda_summary_cards.js?v=44',
  '/vilda_summary_cards.js?v=45',
  '/vilda_summary_cards.js?v=46',
  '/vilda_summary_cards.js?v=47',
  '/vilda_summary_cards.js?v=48',
  '/vilda_summary_cards.js?v=49',
  '/vilda_summary_cards.js?v=50',
  '/vilda_summary_cards.js?v=51',
  '/vilda_summary_cards.js?v=52',
  '/vilda_summary_cards.js?v=53',
  '/vilda_summary_cards.js?v=54',
  '/vilda_summary_cards.js?v=55',
  '/vilda_summary_cards.js?v=56',
  '/vilda_summary_cards.js?v=57',
  '/vilda_summary_cards.js?v=58',
  '/vilda_summary_cards.js?v=59',
  '/vilda_summary_cards.js?v=60',
  '/vilda_summary_cards.js?v=61',
  '/vilda_summary_cards.js?v=62',
  '/vilda_summary_cards.js?v=63',
  '/vilda_summary_cards.js?v=64',
  '/vilda_summary_cards.js?v=65',
  '/vilda_summary_cards.js?v=66',
  '/vilda_summary_cards.js?v=67',
  '/vilda_summary_cards.js?v=68',
  '/vilda_schowek.js?v=1',
  '/vilda_schowek.js?v=2',
  '/vilda_schowek.js?v=3',
  '/vilda_schowek.js?v=4',
  '/vilda_schowek.js?v=5',
  '/vilda_patient_summary_copy.js?v=4',
  '/vilda_patient_summary_copy.js?v=5',
  '/vilda_patient_summary_copy.js?v=6',
  '/vilda_patient_summary_copy.js?v=7',
  '/vilda_patient_summary_copy.js?v=8',
  '/vilda_patient_summary_copy.js?v=9',
  '/vilda_patient_summary_copy.js?v=10',
  '/vilda_patient_summary_copy.js?v=11',
  '/vilda_patient_summary_copy.js?v=12',
  '/vilda_patient_summary_copy.js?v=13',
  '/vilda_patient_summary_copy.js?v=14',
  '/vilda_patient_summary_copy.js?v=15',
  '/vilda_patient_summary_copy.js?v=16',
  '/vilda_patient_summary_copy.js?v=17',
  '/vilda_patient_summary_copy.js?v=18',
  '/vilda_epicrisis.js?v=18',
  '/vilda_epicrisis.js?v=19',
  '/vilda_epicrisis.js?v=20',
  '/vilda_epicrisis.js?v=21',
  '/vilda_epicrisis.js?v=22',
  '/vilda_epicrisis.js?v=23',
  '/vilda_epicrisis.js?v=24',
  '/vilda_epicrisis.js?v=25',
  '/vilda_epicrisis.js?v=26',
  '/vilda_epicrisis.js?v=27',
  '/vilda_epicrisis.js?v=28',
  '/vilda_epicrisis.js?v=29',
  '/vilda_epicrisis.js?v=30',
  '/vilda_epicrisis_ui.js?v=16',
  '/vilda_epicrisis_ui.js?v=17',
  '/vilda_epicrisis_ui.js?v=18',
  '/vilda_epicrisis_ui.js?v=19',
  '/vilda_epicrisis_ui.js?v=20',
  '/vilda_epicrisis_ui.js?v=21',
  '/vilda_epicrisis_ui.js?v=22',
  '/vilda_epicrisis_ui.js?v=23',
  '/vilda_epicrisis_ui.js?v=24',
  '/vilda_epicrisis_ui.js?v=25',
  '/vilda_epicrisis_ui.js?v=26',
  '/vilda_epicrisis_ui.js?v=27',
  '/vilda_epicrisis_ui.js?v=28',
  '/vilda_epicrisis_ui.js?v=29',
  '/vilda_epicrisis_ui.js?v=30',
  '/vilda_epicrisis_ui.js?v=31',
  '/vilda_epicrisis_ui.js?v=32',
  '/vilda_epicrisis_ui.js?v=33',
  '/vilda_epicrisis_ui.js?v=34',
  '/vilda_epicrisis_ui.js?v=35',
  '/vilda_epicrisis_ui.js?v=36',
  '/vilda_epicrisis_ui.js?v=37',
  '/vilda_epicrisis_ui.js?v=38',
  '/vilda_patient_report.js?v=18',
  '/vilda_patient_report.js?v=19',
  '/vilda_patient_report.js?v=20',
  '/vilda_patient_report.js?v=21',
  '/vilda_patient_report.js?v=22',
  '/vilda_patient_report.js?v=23',
  '/vilda_patient_report.js?v=24',
  '/vilda_patient_report.js?v=25',
  '/vilda_patient_report.js?v=26',
  '/vilda_patient_report.js?v=27',
  '/vilda_patient_report.js?v=28',
  '/vilda_patient_report.js?v=29',
  '/vilda_patient_report.js?v=30',
  '/vilda_patient_report.js?v=31',
  '/vilda_patient_report.js?v=32',
  '/vilda_patient_report.js?v=33',
  '/vilda_patient_report.js?v=34',
  '/vilda_patient_report.js?v=35',
  '/vilda_patient_report.js?v=36',
  '/vilda_patient_report.js?v=37',
  '/vilda_patient_report.js?v=38',
  '/vilda_patient_report.js?v=39',
  '/vilda_patient_report.js?v=40',
  '/vilda_patient_report.js?v=41',
  '/vilda_patient_report.js?v=42',
  '/vilda_patient_report.js?v=43',
  '/vilda_patient_report.js?v=44',
  '/vilda_patient_report.js?v=45',
  '/vilda_patient_report.js?v=46',
  '/vilda_patient_report.js?v=47',
  '/vilda_patient_report.js?v=48',
  '/vilda_patient_report.js?v=49',
  '/vilda_patient_report.js?v=50',
  '/vilda_patient_report.js?v=51',
  '/vilda_patient_report.js?v=52',
  '/vilda_patient_report.js?v=53',
  '/vilda_raport_naglowek.js?v=1',
  '/vilda_raport_naglowek.js?v=2',
  '/vilda_raport_naglowek.js?v=3',
  '/vilda_raport_naglowek.js?v=4',
  '/vilda_raport_naglowek.js?v=5',
  '/vilda_raport_naglowek.js?v=6',
  '/vilda_raport_naglowek.js?v=7',
  '/vilda_raport_naglowek.js?v=8',
  '/vilda_raport_naglowek.js?v=9',
  '/vilda_raport_naglowek.js?v=10',
  '/vilda_vault.js?v=183',
  '/vilda_vault.js?v=184',
  '/vilda_vault.js?v=185',
  '/vilda_vault.js?v=186',
  '/vilda_vault.js?v=187',
  '/vilda_vault.js?v=188',
  '/vilda_vault.js?v=189',
  '/vilda_vault.js?v=190',
  '/vilda_vault.js?v=191',
  '/vilda_vault.js?v=192',
  '/vilda_vault.js?v=193',
  '/vilda_vault.js?v=194',
  '/vilda_vault.js?v=195',
  '/vilda_vault.js?v=196',
  '/vilda_vault.js?v=197',
  '/vilda_vault.js?v=198',
  '/vilda_vault.js?v=199',
  '/vilda_vault.js?v=200',
  '/vilda_vault.js?v=201',
  '/vilda_vault.js?v=202',
  '/vilda_vault.js?v=203',
  '/vilda_vault.js?v=204',
  '/vilda_vault.js?v=205',
  '/vilda_vault.js?v=206',
  '/vilda_vault.js?v=207',
  '/vilda_vault.js?v=208',
  '/vilda_vault.js?v=209',
  '/vilda_vault.js?v=210',
  '/vilda_vault.js?v=211',
  '/vilda_vault.js?v=212',
  '/vilda_vault.js?v=213',
  '/vilda_vault.js?v=214',
  '/vilda_vault.js?v=215',
  '/vilda_vault.js?v=216',
  '/vilda_vault.js?v=217',
  '/vilda_vault.js?v=218',
  '/vilda_vault.js?v=219',
  '/vilda_vault.js?v=220',
  '/vilda_vault.js?v=221',
  '/vilda_vault.js?v=222',
  '/vilda_vault.js?v=223',
  '/vilda_vault.js?v=224',
  '/vilda_vault.js?v=225',
  '/vilda_vault.js?v=226',
  '/vilda_vault.js?v=227',
  '/vilda_vault.js?v=228',
  '/vilda_vault.js?v=229',
  '/vilda_vault.js?v=230',
  '/vilda_vault.js?v=231',
  '/vilda_vault.js?v=232',
  '/vilda_vault.js?v=233',
  '/vilda_vault.js?v=234',
  '/vilda_vault.js?v=235',
  '/vilda_vault.js?v=236',
  '/vilda_vault.js?v=237',
  '/vilda_vault.js?v=238',
  '/vilda_vault.js?v=239',
  '/vilda_vault.js?v=240',
  '/vilda_vault.js?v=241',
  '/vilda_vault.js?v=242',
  '/vilda_vault.js?v=243',
  '/vilda_vault.js?v=244',
  '/vilda_vault.js?v=245',
  '/vilda_auth_ui.js?v=431',
  '/vilda_trajectory_analysis.js?v=24',
  '/vilda_trajectory_analysis.js?v=25',
  '/vilda_trajectory_analysis.js?v=26',
  '/vilda_trajectory_analysis.js?v=27',
  '/vilda_trajectory_analysis.js?v=28',
  '/vilda_trajectory_analysis.js?v=29',
  '/vilda_trajectory_analysis.js?v=30',
  '/vilda_trajectory_analysis.js?v=31',
  '/vilda_trajectory_analysis.js?v=32',
  '/vilda_trajectory_analysis.js?v=33',
  '/vilda_trajectory_analysis.js?v=34',
  '/vilda_trajectory_analysis.js?v=35',
  '/vilda_trajectory_analysis.js?v=36',
  '/vilda_trajectory_analysis.js?v=37',
  '/vilda_trajectory_analysis.js?v=38',
  '/vilda_trajectory_analysis.js?v=39',
  '/vilda_trajectory_analysis.js?v=40',
  '/vilda_trajectory_analysis.js?v=41',
  '/vilda_trajectory_analysis.js?v=42',
  '/vilda_trajectory_analysis.js?v=43',
  '/vilda_trajectory_analysis.js?v=44',
  '/vilda_trajectory_analysis.js?v=45',
  '/vilda_trajectory_analysis.js?v=46',
  '/vilda_trajectory_analysis.js?v=47',
  '/vilda_trajectory_analysis.js?v=48',
  '/vilda_trajectory_analysis.js?v=49',
  '/vilda_trajectory_analysis.js?v=50',
  '/vilda_trajectory_analysis.js?v=51',
  '/vilda_trajectory_analysis.js?v=52',
  '/vilda_trajectory_analysis.js?v=53',
  '/gh_therapy_monitor.js?v=40',
  '/gh_therapy_monitor.js?v=41',
  '/gh_therapy_monitor.js?v=42',
  '/gh_therapy_monitor.js?v=43',
  '/gh_therapy_monitor.js?v=44',
  '/gh_therapy_monitor.js?v=45',
  '/gh_therapy_monitor.js?v=46',
  '/gh_therapy_monitor.js?v=47',
  '/gh_therapy_monitor.js?v=48',
  '/gh_therapy_monitor.js?v=49',
  '/gh_therapy_monitor.js?v=50',
  '/gh_therapy_monitor.js?v=51',
  '/gh_therapy_monitor.js?v=52',
  '/gh_therapy_monitor.js?v=53',
  '/gh_therapy_monitor.js?v=54',
  '/gh_therapy_monitor.js?v=55',
  '/gh_therapy_monitor.js?v=56',
  '/gh_therapy_monitor.js?v=57',
  '/gh_therapy_monitor.js?v=58',
  '/gh_therapy_monitor.js?v=59',
  '/gh_therapy_monitor.js?v=60',
  '/gh_therapy_monitor.js?v=61',
  '/gh_therapy_monitor.js?v=62',
  '/gh_therapy_monitor.js?v=63',
  '/gh_therapy_monitor.js?v=64',
  '/gh_therapy_monitor.js?v=65',
  '/gh_therapy_monitor.js?v=66',
  '/gh_therapy_monitor.js?v=67',
  '/gh_therapy_monitor.js?v=68',
  '/gh_therapy_monitor.js?v=69',
  '/gh_therapy_monitor.js?v=70',
  '/gh_therapy_monitor.js?v=71',
  '/gh_therapy_monitor.js?v=72',
  '/gh_therapy_monitor.js?v=73',
  '/gh_therapy_monitor.js?v=74',
  '/gh_therapy_monitor.js?v=75',
  '/gh_therapy_monitor.js?v=76',
  '/gh_therapy_monitor.js?v=77',
  '/gh_therapy_monitor.js?v=78',
  '/gh_therapy_monitor.js?v=79',
  '/gh_therapy_monitor.js?v=80',
  '/gh_therapy_monitor.js?v=81',
  '/gh_therapy_monitor.js?v=82',
  '/gh_therapy_monitor.js?v=83',
  '/gh_therapy_monitor.js?v=84',
  '/gh_therapy_monitor.js?v=85',
  '/gh_therapy_monitor.js?v=86',
  '/gh_therapy_segments.js?v=4',
  '/gh_therapy_segments.js?v=5',
  '/gh_therapy_segments.js?v=6',
  '/gh_therapy_segments.js?v=7',
  '/gh_therapy_segments.js?v=8',
  '/vilda_gh_response_b64.js?v=2',
  '/vilda_gh_response_b64.js?v=3',
  '/vilda_gh_response_b64.js?v=4',
  '/vilda_gh_response_b64.js?v=5',
  '/vilda_gh_response_b64.js?v=6',
  '/vilda_diet_plan_ui.js?v=16',
  '/vilda_diet_plan_ui.js?v=17',
  '/vilda_diet_plan_ui.js?v=18',
  '/vilda_diet_plan_ui.js?v=19',
  '/vilda_diet_plan_ui.js?v=20',
  '/vilda_diet_plan_ui.js?v=21',
  '/vilda_diet_plan_ui.js?v=22',
  '/vilda_diet_plan_ui.js?v=23',
  '/vilda_diet_plan_ui.js?v=24',
  '/vilda_diet_plan_ui.js?v=25',
  '/vilda_diet_plan_ui.js?v=26',
  '/vilda_diet_plan_ui.js?v=27',
  '/vilda_diet_plan_ui.js?v=28',
  '/vilda_diet_plan_ui.js?v=29',
  '/vilda_diet_plan_ui.js?v=30',
  '/vilda_diet_plan_ui.js?v=31',
  '/vilda_diet_plan_ui.js?v=32',
  '/vilda_diet_plan_ui.js?v=33',
  '/vilda_diet_plan_ui.js?v=34',
  '/vilda_diet_plan_ui.js?v=35',
  '/vilda_diet_plan_ui.js?v=36',
  '/vilda_diet_plan_ui.js?v=37',
  '/vilda_diet_plan_ui.js?v=38',
  '/vilda_diet_plan_ui.js?v=39',
  '/vilda_diet_plan_ui.js?v=40',
  '/vilda_diet_plan_ui.js?v=41',
  '/vilda_diet_plan_ui.js?v=42',
  '/vilda_diet_plan_ui.js?v=43',
  '/vilda_diet_plan_ui.js?v=44',
  '/vilda_diet_plan_ui.js?v=45',
  '/vilda_diet_plan_ui.js?v=46',
  '/vilda_diet_plan_ui.js?v=47',
  '/vilda_diet_plan_ui.js?v=48',
  '/vilda_diet_plan_ui.js?v=49',
  '/vilda_diet_recommendations.js?v=27',
  '/vilda_diet_recommendations.js?v=28',
  '/vilda_diet_recommendations.js?v=29',
  '/vilda_diet_recommendations.js?v=30',
  '/vilda_diet_recommendations.js?v=31',
  '/vilda_diet_recommendations.js?v=32',
  '/vilda_diet_recommendations.js?v=33',
  '/vilda_diet_recommendations.js?v=34',
  '/vilda_diet_recommendations.js?v=35',
  '/vilda_diet_recommendations.js?v=36',
  '/vilda_diet_recommendations.js?v=37',
  '/vilda_diet_recommendations.js?v=38',
  '/vilda_diet_recommendations.js?v=39',
  '/vilda_diet_recommendations.js?v=40',
  '/vilda_diet_recommendations.js?v=41',
  '/vilda_diet_recommendations.js?v=42',
  '/vilda_diet_recommendations.js?v=43',
  '/vilda_diet_recommendations.js?v=44',
  '/vilda_diet_recommendations.js?v=45',
  '/vilda_diet_recommendations.js?v=46',
  '/vilda_diet_recommendations.js?v=47',
  '/vilda_diet_recommendations.js?v=48',
  '/vilda_diet_recommendations.js?v=49',
  '/vilda_diet_recommendations.js?v=50',
  '/vilda_diet_recommendations.js?v=51',
  '/vilda_diet_recommendations.js?v=52',
  '/vilda_diet_recommendations.js?v=53',
  '/vilda_diet_recommendations.js?v=54',
  '/vilda_diet_recommendations.js?v=55',
  '/vilda_diet_recommendations.js?v=56',
  '/vilda_diet_recommendations.js?v=57',
  '/vilda_diet_recommendations.js?v=58',
  '/vilda_diet_recommendations.js?v=59',
  '/vilda_diet_recommendations.js?v=60',
  '/vilda_diet_recommendations.js?v=61',
  '/vilda_diet_recommendations.js?v=62',
  '/vilda_diet_recommendations.js?v=63',
  '/vilda_diet_recommendations.js?v=64',
  '/vilda_diet_recommendations.js?v=65',
  '/vilda_diet_recommendations.js?v=66',
  '/vilda_diet_recommendations.js?v=67',
  '/vilda_diet_recommendations.js?v=68',
  '/vilda_diet_recommendations.js?v=69',
  '/vilda_diet_recommendations.js?v=70',
  '/vilda_diet_recommendations.js?v=71',
  '/vilda_auth_ui.js?v=432',
  '/vilda_auth_ui.js?v=433',
  '/vilda_auth_ui.js?v=434',
  '/vilda_auth_ui.js?v=435',
  '/vilda_auth_ui.js?v=436',
  '/vilda_auth_ui.js?v=437',
  '/vilda_auth_ui.js?v=438',
  '/vilda_auth_ui.js?v=439',
  '/vilda_auth_ui.js?v=440',
  '/vilda_auth_ui.js?v=441',
  '/vilda_auth_ui.js?v=442',
  '/vilda_auth_ui.js?v=443',
  '/vilda_auth_ui.js?v=444',
  '/vilda_auth_ui.js?v=445',
  '/vilda_auth_ui.js?v=446',
  '/vilda_auth_ui.js?v=447',
  '/vilda_auth_ui.js?v=448',
  '/vilda_auth_ui.js?v=449',
  '/vilda_auth_ui.js?v=450',
  '/vilda_auth_ui.js?v=451',
  '/vilda_auth_ui.js?v=452',
  '/vilda_auth_ui.js?v=453',
  '/vilda_auth_ui.js?v=454',
  '/vilda_auth_ui.js?v=455',
  '/vilda_auth_ui.js?v=456',
  '/vilda_auth_ui.js?v=457',
  '/vilda_auth_ui.js?v=458',
  '/vilda_auth_ui.js?v=459',
  '/vilda_auth_ui.js?v=460',
  '/vilda_auth_ui.js?v=461',
  '/vilda_auth_ui.js?v=462',
  '/vilda_auth_ui.js?v=463',
  '/vilda_auth_ui.js?v=464',
  '/vilda_auth_ui.js?v=465',
  '/vilda_auth_ui.js?v=466',
  '/vilda_auth_ui.js?v=467',
  '/vilda_auth_ui.js?v=468',
  '/vilda_auth_ui.js?v=469',
  '/vilda_auth_ui.js?v=470',
  '/vilda_auth_ui.js?v=471',
  '/vilda_auth_ui.js?v=472',
  '/vilda_auth_ui.js?v=473',
  '/vilda_auth_ui.js?v=474',
  '/vilda_auth_ui.js?v=475',
  '/vilda_auth_ui.js?v=476',
  '/vilda_auth_ui.js?v=477',
  '/vilda_auth_ui.js?v=478',
  '/vilda_auth_ui.js?v=479',
  '/vilda_auth_ui.js?v=480',
  '/vilda_auth_ui.js?v=481',
  '/vilda_auth_ui.js?v=482',
  '/vilda_auth_ui.js?v=483',
  '/vilda_auth_ui.js?v=484',
  '/vilda_auth_ui.js?v=485',
  '/vilda_auth_ui.js?v=486',
  '/vilda_auth_ui.js?v=487',
  '/vilda_auth_ui.js?v=488',
  '/vilda_auth_ui.js?v=489',
  '/vilda_auth_ui.js?v=490',
  '/vilda_auth_ui.js?v=491',
  '/vilda_auth_ui.js?v=492',
  '/vilda_auth_ui.js?v=493',
  '/vilda_auth_ui.js?v=494',
  '/vilda_auth_ui.js?v=495',
  '/vilda_auth_ui.js?v=496',
  '/vilda_auth_ui.js?v=497',
  '/vilda_auth_ui.js?v=498',
  '/vilda_auth_ui.js?v=499',
  '/vilda_auth_ui.js?v=500',
  '/vilda_auth_ui.js?v=501',
  '/vilda_auth_ui.js?v=502',
  '/vilda_auth_ui.js?v=503',
  '/vilda_auth_ui.js?v=504',
  '/vilda_auth_ui.js?v=505',
  '/vilda_auth_ui.js?v=506',
  '/vilda_auth_ui.js?v=507',
  '/vilda_auth_ui.js?v=508',
  '/vilda_auth_ui.js?v=509',
  '/vilda_auth_ui.js?v=510',
  '/vilda_auth_ui.js?v=511',
  '/vilda_auth_ui.js?v=512',
  '/vilda_auth_ui.js?v=513',
  '/vilda_auth_ui.js?v=514',
  '/vilda_auth_ui.js?v=515',
  '/vilda_auth_ui.js?v=516',
  '/vilda_auth_ui.js?v=517',
  '/vilda_auth_ui.js?v=518',
  '/vilda_auth_ui.js?v=519',
  '/vilda_auth_ui.js?v=520',
  '/vilda_auth_ui.js?v=521',
  '/vilda_auth_ui.js?v=522',
  '/vilda_auth_ui.js?v=523',
  '/vilda_auth_ui.js?v=524',
  '/vilda_auth_ui.js?v=525',
  '/vilda_auth_ui.js?v=526',
  '/vilda_auth_ui.js?v=527',
  '/vilda_auth_ui.js?v=528',
  '/vilda_auth_ui.js?v=529',
  '/vilda_auth_ui.js?v=530',
  '/vilda_auth_ui.js?v=531',
  '/vilda_auth_ui.js?v=532',
  '/vilda_auth_ui.js?v=533',
  '/vilda_auth_ui.js?v=534',
  '/app.js?v=205',
  '/app.js?v=206',
  '/app.js?v=207',
  '/app.js?v=208',
  '/app.js?v=209',
  '/app.js?v=210',
  '/app.js?v=211',
  '/app.js?v=212',
  '/app.js?v=213',
  '/app.js?v=214',
  '/app.js?v=215',
  '/app.js?v=216',
  '/app.js?v=217',
  '/app.js?v=218',
  '/app.js?v=219',
  '/app.js?v=220',
  '/app.js?v=221',
  '/app.js?v=222',
  '/app.js?v=223',
  '/app.js?v=224',
  '/app.js?v=225',
  '/app.js?v=226',
  '/app.js?v=227',
  '/app.js?v=228',
  '/app.js?v=229',
  '/app.js?v=230',
  '/app.js?v=231',
  '/app.js?v=232',
  '/app.js?v=233',
  '/app.js?v=234',
  '/app.js?v=235',
  '/app.js?v=236',
  '/app.js?v=237',
  '/app.js?v=238',
  '/app.js?v=239',
  '/app.js?v=240',
  '/app.js?v=241',
  '/app.js?v=242',
  '/app.js?v=243',
  '/app.js?v=244',
  '/app.js?v=245',
  '/app.js?v=246',
  '/app.js?v=247',
  '/app.js?v=248',
  '/app.js?v=249',
  '/app.js?v=250',
  '/app.js?v=251',
  '/app.js?v=252',
  '/app.js?v=253',
  '/app.js?v=254',
  '/app.js?v=255',
  '/app.js?v=256',
  '/app.js?v=257',
  '/app.js?v=258',
  '/app.js?v=259',
  '/app.js?v=260',
  '/app.js?v=261',
  '/app.js?v=262',
  '/vilda_advanced_growth.js?v=63',
  '/vilda_advanced_growth.js?v=64',
  '/vilda_advanced_growth.js?v=65',
  '/vilda_advanced_growth.js?v=66',
  '/vilda_advanced_growth.js?v=67',
  '/vilda_advanced_growth.js?v=68',
  '/vilda_advanced_growth.js?v=69',
  '/vilda_advanced_growth.js?v=70',
  '/vilda_advanced_growth.js?v=71',
  '/vilda_advanced_growth.js?v=72',
  '/vilda_advanced_growth.js?v=73',
  '/vilda_advanced_growth.js?v=74',
  '/vilda_advanced_growth.js?v=75',
  '/vilda_advanced_growth.js?v=76',
  '/vilda_advanced_growth.js?v=77',
  '/vilda_advanced_growth.js?v=78',
  '/vilda_advanced_growth.js?v=79',
  '/vilda_advanced_growth.js?v=80',
  '/vilda_advanced_growth.js?v=81',
  '/vilda_advanced_growth.js?v=82',
  '/vilda_advanced_growth.js?v=83',
  '/vilda_advanced_growth.js?v=84',
  '/vilda_advanced_growth.js?v=85',
  '/vilda_advanced_growth.js?v=86',
  '/vilda_advanced_growth.js?v=87',
  '/vilda_advanced_growth.js?v=88',
  '/vilda_advanced_growth.js?v=89',
  '/vilda_advanced_growth.js?v=90',
  '/vilda_advanced_growth.js?v=91',
  '/vilda_advanced_growth.js?v=92',
  '/vilda_advanced_growth.js?v=93',
  '/vilda_advanced_growth.js?v=94',
  '/vilda_advanced_growth.js?v=95',
  '/vilda_adv_history_collapse.js?v=1',
  '/vilda_adv_history_collapse.js?v=2',
  '/vilda_adv_history_collapse.js?v=3',
  '/vilda_spojnosc_zapisow.js?v=1',
  '/vilda_spojnosc_zapisow.js?v=2',
  '/vilda_spojnosc_zapisow.js?v=3',
  '/vilda_kosz_zapisow.js?v=1',
  '/vilda_kosz_zapisow.js?v=2',
  '/vilda_kosz_zapisow.js?v=3',
  '/vilda_kosz_zapisow.js?v=4',
  '/vilda_kosz_zapisow.js?v=5',
  '/vilda_kosz_zapisow.js?v=6',
  '/inline_index_02.js?v=11',
  '/inline_index_02.js?v=12',
  '/inline_index_02.js?v=13',
  '/inline_index_02.js?v=14',
  '/inline_index_02.js?v=15',
  '/inline_index_02.js?v=16',
  '/vilda_diet_plan_ui.js?v=13',
  '/vilda_diet_plan_ui.js?v=14',
  '/vilda_diet_plan_ui.js?v=15',
  '/vilda_bmi_journey.js?v=11',
  '/vilda_bmi_journey.js?v=12',
  '/vilda_bmi_journey.js?v=13',
  '/vilda_bmi_journey.js?v=14',
  '/vilda_bmi_journey.js?v=15',
  '/vilda_bmi_journey.js?v=16',
  '/vilda_bmi_journey.js?v=17',
  '/vilda_bmi_journey.js?v=18',
  '/vilda_bmi_journey.js?v=19',
  '/vilda_bmi_journey.js?v=20',
  '/vilda_bmi_journey.js?v=21',
  '/vilda_bmi_journey.js?v=22',
  '/vilda_bmi_journey.js?v=23',
  '/vilda_bmi_journey.js?v=24',
  '/vilda_bmi_journey.js?v=25',
  '/vilda_bmi_journey.js?v=26',
  '/vilda_bmi_journey.js?v=27',
  '/vilda_bmi_journey.js?v=28',
  '/vilda_bmi_journey.js?v=29',
  '/vilda_diet_recommendations.js?v=23',
  '/vilda_diet_recommendations.js?v=24',
  '/vilda_diet_recommendations.js?v=25',
  '/vilda_diet_recommendations.js?v=26',
  '/vilda_save_feedback.js?v=1',
  '/vilda_save_feedback.css?v=1',
  '/vilda_status_bar.js?v=1',
  '/vilda_status_bar.css?v=1',
  '/vilda_status_bar.css?v=2',
  '/vilda_status_bar.css?v=3',
  '/vilda_status_bar.css?v=4',
  // P-SW-DOCPRO (decyzja właściciela 2026-09-28): zasoby stron z OPTIONAL_DOCUMENTS, które dotąd
  // nie miały wstępnego pobrania — bez nich DocPro nie startował offline.
  '/vilda_sync.js?v=32',
  '/vilda_sync.js?v=33',
  '/vilda_sync.js?v=34',
  '/vilda_sync.js?v=35',
  '/vilda_sync.js?v=36',
  '/vilda_sync.js?v=37',
  '/vilda_sync.js?v=38',
  '/vilda_sync.js?v=39',
  '/vilda_sync.js?v=40',
  '/vilda_sync.js?v=41',
  '/vilda_sync.js?v=42',
  '/vilda_sync.js?v=43',
  '/vilda_sync.js?v=44',
  '/vilda_sync.js?v=45',
  '/vilda_sync.js?v=46',
  '/vilda_sync.js?v=47',
  '/vilda_sync_integration.js?v=45',
  '/vilda_sync_integration.js?v=46',
  '/vilda_sync_integration.js?v=47',
  '/vilda_sync_integration.js?v=48',
  '/vilda_sync_integration.js?v=49',
  '/vilda_sync_integration.js?v=50',
  '/vilda_sync_integration.js?v=51',
  '/vilda_sync_integration.js?v=52',
  '/vilda_sync_integration.js?v=53',
  '/vilda_sync_integration.js?v=54',
  '/vilda_sync_integration.js?v=55',
  '/vilda_sync_integration.js?v=56',
  '/vilda_sync_integration.js?v=57',
  '/vilda_sync_integration.js?v=58',
  '/vilda_sync_integration.js?v=59',
  '/vilda_sync_integration.js?v=60',
  '/vilda_sync_integration.js?v=61',
  '/vilda_sync_integration.js?v=62',
  '/vilda_sync_integration.js?v=63',
  '/vilda_sync_integration.js?v=64',
  '/vilda_sync_integration.js?v=65',
  '/vilda_sync_integration.js?v=66',
  '/vilda_sync_integration.js?v=67',
  '/vilda_sync_integration.js?v=68',
  '/vilda_nowe_urzadzenie.js?v=1',
  '/vilda_nowe_urzadzenie.js?v=2',
  '/vilda_nowe_urzadzenie.js?v=3',
  '/vilda_session_bridge.js?v=3',
  '/vilda_session_bridge.js?v=4',
  '/vilda_session_bridge.js?v=5',
  '/vilda_session_bridge.js?v=6',
  '/vilda_session_bridge.js?v=7',
  '/vilda_session_bridge.js?v=8',
  '/vilda_session_bridge.js?v=9',
  '/vilda_session_bridge.js?v=10',
  '/vilda_session_bridge.js?v=11',
  '/vilda_session_bridge.js?v=12',
  '/vilda_session_bridge.js?v=13',
  '/vilda_session_bridge.js?v=14',
  '/vilda_session_bridge.js?v=15',
  '/vilda_session_bridge.js?v=16',
  '/vilda_session_bridge.js?v=17',
  '/vilda_session_bridge.js?v=18',
  '/vilda_session_bridge.js?v=19',
  '/vilda_session_bridge.js?v=20',
  '/vilda_session_bridge.js?v=21',
  '/vilda_session_bridge.js?v=22',
  '/vilda_session_bridge.js?v=23',
  '/vilda_session_bridge.js?v=24',
  '/vilda_session_bridge.js?v=25',
  '/vilda_session_bridge.js?v=26',
  '/vilda_session_bridge.js?v=27',
  '/vilda_session_bridge.js?v=28',
  '/vilda_session_bridge.js?v=29',
  '/vilda_session_bridge.js?v=30',
  '/vilda_session_bridge.js?v=31',
  '/vilda_session_bridge.js?v=32',
  '/vilda_session_bridge.js?v=33',
  '/vilda_session_bridge.js?v=34',
  '/vilda_session_bridge.js?v=35',
  '/vilda_session_bridge.js?v=36',
  '/vilda_session_bridge.js?v=37',
  '/vilda_session_bridge.js?v=38',
  '/vilda_session_bridge.js?v=39',
  '/vilda_session_bridge.js?v=40',
  '/vilda_session_bridge.js?v=41',
  '/vilda_session_bridge.js?v=42',
  '/vilda_session_bridge.js?v=43',
  '/vilda_session_bridge.js?v=44',
  '/vilda_session_bridge.js?v=45',
  '/vilda_session_bridge.js?v=46',
  '/vilda_session_bridge.js?v=47',
  '/vilda_session_bridge.js?v=48',
  '/vilda_session_bridge.js?v=49',
  '/vilda_session_bridge.js?v=50',
  '/vilda_session_bridge.js?v=51',
  '/vilda_session_bridge.js?v=52',
  '/vilda_session_bridge.js?v=53',
  '/vilda_session_bridge.js?v=54',
  '/vilda_session_bridge.js?v=55',
  '/vilda_session_bridge.js?v=56',
  '/vilda_session_bridge.js?v=57',
  '/vilda_session_bridge.js?v=58',
  '/vilda_session_bridge.js?v=59',
  '/vilda_session_bridge.js?v=60',
  '/vilda_session_bridge.js?v=61',
  '/vilda_session_bridge.js?v=62',
  '/vilda_session_bridge.js?v=63',
  '/vilda_session_bridge.js?v=64',
  '/vilda_session_bridge.js?v=65',
  '/vilda_session_bridge.js?v=66',
  '/vilda_session_bridge.js?v=67',
  '/vilda_session_bridge.js?v=68',
  '/vilda_session_bridge.js?v=69',
  '/vilda_session_bridge.js?v=70',
  '/vilda_session_bridge.js?v=71',
  '/vilda_session_bridge.js?v=72',
  '/vilda_session_bridge.js?v=73',
  '/vilda_session_bridge.js?v=74',
  '/vilda_session_bridge.js?v=75',
  '/vilda_session_bridge.js?v=76',
  '/vilda_session_bridge.js?v=77',
  '/vilda_session_bridge.js?v=78',
  '/vilda_session_bridge.js?v=79',
  '/vilda_session_bridge.js?v=80',
  '/vilda_session_bridge.js?v=81',
  '/vilda_session_bridge.js?v=82',
  '/vilda_session_bridge.js?v=83',
  '/vilda_session_bridge.js?v=84',
  '/vilda_session_bridge.js?v=85',
  '/vilda_session_bridge.js?v=86',
  '/vilda_session_bridge.js?v=87',
  '/vilda_session_bridge.js?v=88',
  '/vilda_session_bridge.js?v=89',
  '/vilda_session_bridge.js?v=90',
  '/vilda_session_bridge.js?v=91',
  '/vilda_session_bridge.js?v=92',
  '/vilda_session_bridge.js?v=93',
  '/vilda_session_bridge.js?v=94',
  '/vilda_session_bridge.js?v=95',
  '/vilda_session_bridge.js?v=96',
  '/vilda_session_bridge.js?v=97',
  '/vilda_session_bridge.js?v=98',
  '/vilda_session_bridge.js?v=99',
  '/vilda_session_bridge.js?v=100',
  '/vilda_session_bridge.js?v=101',
  '/vilda_session_bridge.js?v=102',
  '/vilda_session_bridge.js?v=103',
  '/vilda_session_bridge.js?v=104',
  '/vilda_session_bridge.js?v=105',
  '/vilda_session_bridge.js?v=106',
  '/vilda_session_bridge.js?v=107',
  '/vilda_session_bridge.js?v=108',
  '/vilda_session_bridge.js?v=109',
  '/vilda_session_bridge.js?v=110',
  '/vilda_session_bridge.js?v=111',
  '/vilda_session_bridge.js?v=112',
  '/vilda_session_bridge.js?v=113',
  '/vilda_session_bridge.js?v=114',
  '/vilda_session_bridge.js?v=115',
  '/vilda_session_bridge.js?v=116',
  '/vilda_session_bridge.js?v=117',
  '/vilda_session_bridge.js?v=118',
  '/vilda_session_bridge.js?v=119',
  '/vilda_session_bridge.js?v=120',
  '/vilda_session_bridge.js?v=121',
  '/vilda_session_bridge.js?v=122',
  '/vilda_session_bridge.js?v=123',
  '/vilda_session_bridge.js?v=124',
  '/vilda_session_bridge.js?v=125',
  '/vilda_session_bridge.js?v=126',
  '/vilda_session_bridge.js?v=127',
  '/vilda_session_bridge.js?v=128',
  '/vilda_session_bridge.js?v=129',
  '/vilda_session_bridge.js?v=130',
  '/vilda_session_bridge.js?v=131',
  '/vilda_session_bridge.js?v=132',
  '/vilda_session_bridge.js?v=133',
  '/vilda_session_bridge.js?v=134',
  '/vilda_session_bridge.js?v=135',
  '/vilda_session_bridge.js?v=136',
  '/vilda_session_bridge.js?v=137',
  '/vilda_session_bridge.js?v=138',
  '/vilda_session_bridge.js?v=139',
  '/vilda_session_bridge.js?v=140',
  '/vilda_session_bridge.js?v=141',
  '/vilda_session_bridge.js?v=142',
  '/vilda_session_bridge.js?v=143',
  '/vilda_session_bridge.js?v=144',
  '/vilda_session_bridge.js?v=145',
  '/vilda_session_bridge.js?v=146',
  '/vilda_session_bridge.js?v=147',
  '/vilda_data_safety_explainer.js?v=5',
  '/vilda_obesity_banner.css?v=6',
  '/vilda_obesity_banner.css?v=7',
  '/ustawienia.css?v=13',
  '/edu-video-ui.css?v=20261001v4',
  '/edu-video-ui.css?v=20261001v7',
  // P-STYLE rata 4b podbiła te arkusze na stronach — bieżące klucze też muszą być offline.
  '/ustawienia.css?v=14',
  '/ustawienia.css?v=15',
  '/ustawienia.css?v=16',
  '/ustawienia.css?v=17',
  '/ustawienia.css?v=18',
  '/ustawienia.css?v=19',
  '/ustawienia.css?v=20',
  '/ustawienia.css?v=21',
  '/ustawienia.css?v=22',
  '/edu-video-ui.css?v=20261002v4',
  '/edu-video-ui.css?v=20261003v4',
  '/edu-video-ui.css?v=20261002v7',
  '/edu-video-ui.css?v=20261003v7',
  // P-STYLE krok 5a: dawne bloki <style> stron jako arkusze linkowane w tym samym miejscu dokumentu (vilda_embedded.css
  // to wspólny blok powłoki osadzonej z 10 stron).
  '/inline_cukrzyca_00.css?v=1',
  '/inline_docpro_00.css?v=1',
  '/inline_docpro_00.css?v=2',
  '/inline_docpro_00.css?v=3',
  '/inline_docpro_00.css?v=4',
  '/inline_docpro_00.css?v=5',
  '/inline_docpro_01.css?v=1',
  '/inline_docpro_01.css?v=2',
  '/inline_docpro_01.css?v=3',
  '/inline_docpro_01.css?v=4',
  '/inline_docpro_01.css?v=5',
  '/inline_docpro_01.css?v=6',
  '/inline_docpro_01.css?v=7',
  '/inline_docpro_01.css?v=8',
  '/inline_homa_ir_00.css?v=1',
  '/inline_index_00.css?v=1',
  '/inline_index_00.css?v=2',
  '/inline_index_00.css?v=3',
  '/inline_index_00.css?v=4',
  '/inline_index_00.css?v=5',
  '/inline_index_00.css?v=6',
  '/inline_index_01.css?v=1',
  '/inline_instrukcja_00.css?v=1',
  '/inline_kalkulator_klirens_00.css?v=1',
  '/inline_kontakt_00.css?v=1',
  '/inline_materialy_edukacyjne_00.css?v=1',
  '/inline_notatki_00.css?v=1',
  '/inline_notatki_00.css?v=2',
  '/inline_notatki_00.css?v=3',
  '/inline_o_aplikacji_00.css?v=1',
  '/o-aplikacji/rozmowa.webp',
  '/inline_polityka_prywatnosci_00.css?v=1',
  '/inline_polityka_prywatnosci_00.css?v=2',
  '/inline_przelicznik_jednostek_00.css?v=1',
  '/inline_przelicznik_jednostek_00.css?v=2',
  '/inline_przelicznik_jednostek_00.css?v=3',
  '/inline_przelicznik_jednostek_00.css?v=4',
  '/inline_przelicznik_jednostek_00.css?v=5',
  '/inline_przelicznik_jednostek_00.css?v=6',
  '/inline_przelicznik_jednostek_00.css?v=7',
  '/inline_przelicznik_jednostek_00.css?v=8',
  '/inline_przelicznik_jednostek_00.css?v=9',
  '/inline_przelicznik_jednostek_00.css?v=10',
  '/inline_przelicznik_jednostek_00.css?v=11',
  '/inline_przelicznik_jednostek_00.css?v=12',
  '/inline_przelicznik_jednostek_00.css?v=13',
  '/inline_przelicznik_jednostek_00.css?v=14',
  '/inline_przelicznik_jednostek_00.css?v=15',
  '/inline_przelicznik_jednostek_00.css?v=16',
  '/inline_przelicznik_jednostek_00.css?v=17',
  '/inline_przelicznik_jednostek_00.css?v=18',
  '/inline_przelicznik_jednostek_00.css?v=19',
  '/inline_przelicznik_jednostek_00.css?v=20',
  '/inline_regulamin_00.css?v=1',
  '/inline_steroidy_00.css?v=1',
  '/inline_subskrypcja_00.css?v=1',
  '/inline_subskrypcja_00.css?v=2',
  '/inline_terminarz_00.css?v=1',
  '/inline_terminarz_00.css?v=2',
  '/inline_terminarz_00.css?v=3',
  '/inline_terminarz_01.css?v=1',
  '/inline_ustawienia_00.css?v=1',
  '/vilda_embedded.css?v=1',
  '/vilda_embedded.css?v=2',
  '/vilda_centile_landscape.js',
  '/vilda_centile_landscape.js?v=1',
  '/vilda_centile_landscape.js?v=2',
  '/vilda_centile_landscape.js?v=3',
  '/vilda_centile_landscape.js?v=4',
];

const PRECACHE_URLS = [...new Set([...CORE_SHELL_URLS, ...OPTIONAL_DOCUMENTS, ...OPTIONAL_ASSETS])];
const DOCUMENT_PATHS = new Set([ROOT_DOCUMENT, ...OPTIONAL_DOCUMENTS]);
const SHELL_PATHS = new Set(
  PRECACHE_URLS
    .map((url) => {
      try {
        return new URL(url, self.location.origin).pathname;
      } catch (_) {
        return null;
      }
    })
    .filter(Boolean)
);

// P-SW-DOCPRO (2026-09-28): kolejność pobierania opcjonalnej części precache.
// Tablice trzymają historię wszystkich wydań, a nowe wersje dopisuje się zwykle na końcu. Hosting ignoruje ?v=, więc
// każdy historyczny adres to pełna kopia bieżącego pliku — instalacja pobiera kilkaset MB, jeden adres po drugim.
// Gdy przeglądarka wyczerpie limit pamięci źródła (quota), cache.put odrzuca kolejne wpisy, a błąd wpisu
// opcjonalnego jest połykany. Ginął więc ogon OPTIONAL_ASSETS, czyli właśnie wersje BIEŻĄCE (zmierzone
// w Chromium: app.js?v=228, vilda_auth_ui.js?v=465 i dalsze), a strona startowała offline bez nich.
// Teraz po dokumentach idą najpierw wpisy bieżące (adres bez ?v=, z nieliczbowym ?v= albo z najwyższym ?v= danego
// pliku we wszystkich tablicach — pozycja w tablicy nie ma znaczenia), dopiero potem historia, w kolejności tablicy. Żaden adres nie znika — zmienia się
// tylko kolejność pobierania. Wymagany rdzeń (CORE_SHELL_URLS) idzie pierwszy i w całości, jak dotąd.
function getVersionedPrecacheEntry(url) {
  const match = /^([^?#]+)\?v=(\d+)$/.exec(url);
  return match ? { pathname: match[1], version: Number(match[2]) } : null;
}

function newestPrecacheVersionByPath(urls) {
  const newestVersionByPath = new Map();
  for (const url of urls) {
    const entry = getVersionedPrecacheEntry(url);
    if (!entry) continue;
    const newest = newestVersionByPath.get(entry.pathname);
    if (newest === undefined || entry.version > newest) {
      newestVersionByPath.set(entry.pathname, entry.version);
    }
  }
  return newestVersionByPath;
}

function orderOptionalPrecacheUrls(coreUrls, documentUrls, assetUrls) {
  const newestVersionByPath = newestPrecacheVersionByPath([...coreUrls, ...documentUrls, ...assetUrls]);

  // Adres z rdzenia (albo powtórzony w tablicy) nie jest pobierany drugi raz.
  const alreadyQueued = new Set(coreUrls);
  const current = [];
  const history = [];
  for (const url of [...documentUrls, ...assetUrls]) {
    if (alreadyQueued.has(url)) continue;
    alreadyQueued.add(url);

    const entry = getVersionedPrecacheEntry(url);
    if (!entry || newestVersionByPath.get(entry.pathname) === entry.version) {
      current.push(url);
    } else {
      history.push(url);
    }
  }

  return [...current, ...history];
}

const OPTIONAL_PRECACHE_ORDER = orderOptionalPrecacheUrls(CORE_SHELL_URLS, OPTIONAL_DOCUMENTS, OPTIONAL_ASSETS);

// P-SW-PRECACHE (decyzja właściciela 2026-09-29): instalacja pobiera wyłącznie wpisy BIEŻĄCE — adres bez ?v=,
// z nieliczbowym ?v= albo z najwyższym ?v= danego pliku we wszystkich tablicach. Historia zostaje w tablicach
// (append-only, AGENTS.md § 6), ale nie jest pobierana: hosting ignoruje ?v=, więc historyczny adres dostawał przy
// instalacji treść BIEŻĄCEGO pliku — nie chronił starej wersji, tylko zajmował miejsce. Zmierzone w Chromium
// (SW 1.1.103): 2542 adresy, 474 MB pobrania i 1,15 GB pamięci przy każdej instalacji i każdej aktualizacji;
// przy łączu 20 Mb/s instalacja przekraczała 5 minut i przeglądarka przerywała zdarzenie install (SW nie wchodził
// wcale). Wpisy bieżące to ok. 390 adresów i 24 MB. Chybienie na historycznym kluczu (np. karta otwarta przed
// aktualizacją) idzie jak dotąd: online raz z sieci, offline — błąd sieci zamiast bieżącej treści pod starym kluczem.
const NEWEST_PRECACHE_VERSION_BY_PATH = newestPrecacheVersionByPath([...CORE_SHELL_URLS, ...OPTIONAL_DOCUMENTS, ...OPTIONAL_ASSETS]);

function isCurrentPrecacheUrl(url) {
  const entry = getVersionedPrecacheEntry(url);
  return !entry || NEWEST_PRECACHE_VERSION_BY_PATH.get(entry.pathname) === entry.version;
}

const INSTALL_CORE_URLS = CORE_SHELL_URLS.filter(isCurrentPrecacheUrl);
const INSTALL_OPTIONAL_URLS = OPTIONAL_PRECACHE_ORDER.filter(isCurrentPrecacheUrl);

// ── PWA-SUBPATH (2026-06-05): aplikacja na GitHub Pages żyje pod /vilda-calc/,
// a cały SW (precache, klucze cache, DOCUMENT_PATHS) myśli w przestrzeni „/x".
// Most: wejściowe pathname requestów są OD-skopowane do przestrzeni aplikacji
// (unscopePathname: '/vilda-calc/app.js' → '/app.js'), a wychodzące fetche
// precache DO-skopowane do realnego URL-a (scopeHref: '/app.js?v=1' →
// https://host/vilda-calc/app.js?v=1). Na hostingu z roota SCOPE_PATH==='/'
// i obie funkcje są neutralne — zero zmiany zachowania lokalnie.
const SCOPE_BASE = new URL('./', self.location);
const SCOPE_PATH = SCOPE_BASE.pathname;
function unscopePathname(pathname) {
  if (SCOPE_PATH !== '/' && typeof pathname === 'string' && pathname.startsWith(SCOPE_PATH)) {
    return '/' + pathname.slice(SCOPE_PATH.length);
  }
  return pathname;
}
function scopeHref(appUrl) {
  return new URL(String(appUrl).replace(/^\//, ''), SCOPE_BASE).href;
}

function toURL(input) {
  try {
    return typeof input === 'string'
      ? new URL(input, self.location.origin)
      : new URL(input.url, self.location.origin);
  } catch (_) {
    return null;
  }
}

function isHttpRequest(request) {
  const url = toURL(request);
  return !!url && (url.protocol === 'http:' || url.protocol === 'https:');
}

function isSameOrigin(input) {
  const url = toURL(input);
  return !!url && url.origin === self.location.origin;
}

function getPathname(input) {
  const url = toURL(input);
  // PWA-SUBPATH: porównania działają w przestrzeni aplikacji („/x").
  return url ? unscopePathname(url.pathname) : '';
}

function normalizeNavigationPath(pathname) {
  if (!pathname || pathname === '/') return ROOT_DOCUMENT;

  if (DOCUMENT_PATHS.has(pathname)) return pathname;

  if (pathname.endsWith('/')) {
    const withoutTrailingSlash = pathname.slice(0, -1);
    const htmlCandidate = `${withoutTrailingSlash}.html`;
    if (DOCUMENT_PATHS.has(htmlCandidate)) return htmlCandidate;
  }

  if (!pathname.endsWith('.html')) {
    const htmlCandidate = `${pathname}.html`;
    if (DOCUMENT_PATHS.has(htmlCandidate)) return htmlCandidate;
  }

  return pathname;
}

function isNavigationRequest(request) {
  return request.mode === 'navigate';
}

function isSyncHost(input) {
  const host = toURL(input)?.hostname;
  return host === 'sync.vildasync.com' || host === 'vilda-sync.maciej-4b9.workers.dev';
}

function isRetiredFontHost(input) {
  const host = toURL(input)?.hostname;
  return host === 'fonts.googleapis.com' || host === 'fonts.gstatic.com';
}

function requiresFreshNetwork(request) {
  return isSyncHost(request)
    || isRetiredFontHost(request)
    || request.headers.has('authorization')
    || request.headers.has('x-auth-token-hash')
    || request.cache === 'no-store'
    || /(?:^|,)\s*no-store\s*(?:,|$)/i.test(request.headers.get('cache-control') || '');
}

function shouldBypassCache(request) {
  const pathname = getPathname(request);

  if (requiresFreshNetwork(request)) return true;
  if (toURL(request)?.hostname.endsWith('.workers.dev')) return true;
  if (request.headers.has('range')) return true;
  if (request.destination === 'video') return true;
  if (pathname.startsWith('/videos/')) return true;
  if (pathname.startsWith('/presentations/')) return true;

  return false;
}

function isCacheableResponse(response) {
  if (!response) return false;
  if (response.type === 'error') return false;

  const cacheControl = response.headers?.get?.('cache-control') || '';
  if (/\bno-store\b/i.test(cacheControl)) return false;

  return response.ok || response.type === 'opaque';
}

function copyHeadersForSyntheticResponse(response) {
  const headers = new Headers(response.headers || undefined);
  headers.delete('content-length');
  headers.delete('content-encoding');
  headers.delete('transfer-encoding');
  return headers;
}

// The previous worker refreshes HTML before a waiting update is accepted. Keep the
// stored HTML unmarked. Only the worker serving this navigation can authorize it.
const HOME_ENTRY = '<script data-vilda-home-entry>';
const ACTIVE_HOME_ENTRY = '<script data-vilda-home-entry data-vilda-home-worker>';
// P-POWLOKA-DOMYSLNA: index.html redirects a page served by a worker only when the script carries this mark.
// Only a worker with app.html in CORE_SHELL_URLS adds it; an older worker serves index.html unmarked.
const SHELL_DEFAULT = '<script data-vilda-shell-default>';
const ACTIVE_SHELL_DEFAULT = '<script data-vilda-shell-default data-vilda-shell-worker>';

// These are the published PR #1100 documents. Only these exact bytes have
// the compatible vault and visit modules if a rollback replaces the origin
// while this worker still owns an open shell. Foreign HTML is never patched.
const PREVIOUS_HOME_DOCUMENTS = Object.freeze({
  '/app.html': '94a76ed7aa80d6158c0a8dec40213a868b7d10fd9f6e283eee1529f9542b08bd',
  '/cukrzyca.html': '9aa2fad7407ea8336f82f501c6517cfb51c3a81c2ec9d8317379309b86812b22',
  '/docpro.html': '45c1d8b85f9cabde3aae156c6476b0b7e17ed5e10324df5646845720b00ac740',
  '/genotropin-instrukcja.html': '984e9041491c4ab29031160a233514a08b5a482acb38e1f3ba4632d018946b7e',
  '/homa-ir.html': '7f3200e1039f3c3949fff392492a569ab90e7334c32878b22e8dd1fd515ed2f6',
  '/index.html': 'f48d2c81f67e6b8e2b25ef278cad79258fe5e44550085557be04d7b37fa34b57',
  '/instrukcja.html': '2f5831d02069a5ef967de9871e474a9bc92c0f5a0d1caaddd9bf9b663f464153',
  '/kalkulator-klirens.html': 'c2bd6fa44ac6a747444285c3cd1920716a05dd602cd434b6533e64cd2cf7ac54',
  '/kontakt.html': '146f5634bcacfc632c143679fdc40634950b2032adfae0f26c60ebdd7c3dfa11',
  '/materialy-edukacyjne.html': 'c94a388d911ce0468c38588d657c74d760f48666d07f552207cbf9b355782dd1',
  '/ngenla-instrukcja.html': '74c016e1a6898ab8737ed18fe36ccc82d5d80d366bb9a84ead483607431588b9',
  '/notatki.html': 'e6bd7c4e1087d3dc4bc93c5dbf3385eb72be2e6f9b0cbae63965946a256086fa',
  '/o-aplikacji.html': 'a9c9fb0b1469205e6a5ad8ec6eb075e6bff4721018e4d63cafa1d4ffc4d64bd8',
  '/omnitrope-instrukcja.html': '41f274bdd9be2bd9b564fdf8384e37c4e445ad3d38ad9c35c4b6c22a577cee84',
  '/polityka-prywatnosci.html': 'aaf31088b80244c8d264d05ae440317c6627fd91e70370ea6a30e3f7cc3805f3',
  '/przelicznik-doposilkowy-instrukcja.html': '801023cf5a2f3f6706bc0a9844c698e3c0c18931929ba09c049d65b2b5ac486b',
  '/przelicznik-jednostek.html': '666fea33c0f036bc50466a26b860ede816bb9b4e0570794bfc90bab4018ea4a7',
  '/regulamin.html': 'ca1873f3f2d9a0ec6d4856720d59afaa2bf129f4ff1e99b655754a119125969f',
  '/steroidy.html': '6f499731113f8aafe1869c0b9be1d5aae13dcb957fc98e2cf67e2adc49f2943d',
  '/subskrypcja.html': '8bcb3420a02d1eae43ec6714a2859dbb3ae8b125f10d6da38bede5f9f563b72f',
  '/terminarz.html': 'b9fe96f762e73ef031783d92936a6df2570115b5498a8acff3aa1e08c8a437ef',
  '/ustawienia.html': '93a507c8f13244782e1964498dc1a5b905625a6560e2101ab8062b7ffff23022',
});
// Pages added after PR #1100: their entry script gets the same mark, and there is no older document to patch.
const NEWER_HOME_DOCUMENTS = new Set(['/kalkulator-gh.html']);

// Standalone pages are opened directly. The remaining app documents can run inside
// the same-origin shell. A response from a future edge can impose a stricter policy.
const STANDALONE_DOCUMENTS = new Set([
  '/app.html', '/subskrypcja.html', '/regulamin.html', '/polityka-prywatnosci.html',
  '/instrukcja.html', '/kontakt.html', '/o-aplikacji.html', '/genotropin-instrukcja.html',
  '/omnitrope-instrukcja.html', '/ngenla-instrukcja.html', '/przelicznik-doposilkowy-instrukcja.html',
]);

function protectDocumentResponse(response, path) {
  if (!response || !/^text\/html\b/i.test(response.headers.get('content-type') || '')) return response;
  if (!DOCUMENT_PATHS.has(path) && !STANDALONE_DOCUMENTS.has(path)) return response;
  const standalone = STANDALONE_DOCUMENTS.has(path);
  const headers = copyHeadersForSyntheticResponse(response);
  // Appending a separate enforced policy retains every restriction sent by the host.
  headers.append('Content-Security-Policy', standalone ? "frame-ancestors 'none'" : "frame-ancestors 'self'");
  if (standalone || !headers.has('X-Frame-Options')) headers.set('X-Frame-Options', standalone ? 'DENY' : 'SAMEORIGIN');
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

function isHomeDocument(response, path) {
  return (Object.hasOwn(PREVIOUS_HOME_DOCUMENTS, path) || NEWER_HOME_DOCUMENTS.has(path)) && response?.status === 200 &&
    /^text\/html\b/i.test(response.headers.get('content-type') || '');
}

async function homeNavigationResponse(response, path) {
  if (!isHomeDocument(response, path)) return response;
  const html = await response.clone().text();
  let marked;
  if (html.includes(HOME_ENTRY)) {
    marked = html.replace(HOME_ENTRY, ACTIVE_HOME_ENTRY);
    if (path === ROOT_DOCUMENT) marked = marked.replace(SHELL_DEFAULT, ACTIVE_SHELL_DEFAULT);
  } else {
    const bytes = await response.clone().arrayBuffer();
    const digest = await self.crypto.subtle.digest('SHA-256', bytes);
    const hex = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
    if (hex !== PREVIOUS_HOME_DOCUMENTS[path]) return response;
    // The two legal documents, or an optional pane whose install fetch failed,
    // may be coming from the old origin without a current cached copy.
    const root = await readDocumentFromShell(ROOT_DOCUMENT);
    const entry = root && (await root.text()).match(/<script data-vilda-home-entry>[\s\S]*?<\/script>/);
    if (!entry) return response;
    marked = html.replace(/<meta\b[^>]*http-equiv="Content-Security-Policy"[^>]*>/i,
      meta => meta + entry[0].replace(HOME_ENTRY, ACTIVE_HOME_ENTRY));
  }
  return new Response(marked, {
    status: response.status, statusText: response.statusText, headers: copyHeadersForSyntheticResponse(response)
  });
}

async function makeNavigationResponseSafe(response) {
  if (!response) return response;

  // Dla navigation requests nie chcemy oddawać odpowiedzi, która niesie
  // znacznik redirected/opaqueredirect. Tworzymy więc „czystą” odpowiedź.
  if (!response.redirected && response.type !== 'opaqueredirect') {
    return response;
  }

  // Opaqueredirect nie da się sensownie zwrócić do nawigacji przez SW.
  // Traktujemy to jako błąd sieci i przechodzimy do fallbacku z cache.
  if (response.type === 'opaqueredirect') {
    throw new Error('Navigation returned opaqueredirect response');
  }

  const headers = copyHeadersForSyntheticResponse(response);
  const body = await response.blob();

  return new Response(body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}

function buildNavigationNetworkRequest(request) {
  // Dla dokumentów robimy osobny GET z redirect:'follow', żeby uniknąć
  // problemów z redirect mode „manual” oryginalnej nawigacji.
  return new Request(request.url, {
    method: 'GET',
    credentials: 'same-origin',
    mode: 'same-origin',
    redirect: 'follow',
    cache: 'no-cache'
  });
}

function getShellCacheKeyFromStaticUrl(input) {
  if (!isSameOrigin(input)) return null;

  const url = toURL(input);
  if (!url) return null;

  const pathname = unscopePathname(url.pathname); // PWA-SUBPATH
  if (!SHELL_PATHS.has(pathname)) return null;

  // Dla zasobów statycznych z query stringiem (np. app.js?v=100) kluczem cache
  // musi być pełny URL względny. W przeciwnym razie można oddać starą,
  // niewersjonowaną odpowiedź /app.js i rozjechać HTML/CSS/JS między wersjami.
  return url.search ? `${pathname}${url.search}` : pathname;
}

// P-SW rata 1 (decyzja właściciela 2026-09-24): wpis z parametrem ?v= jest NIEZMIENNY.
// Hosting (GitHub Pages) ignoruje ?v= i zawsze oddaje bieżący plik, więc odświeżenie w tle zapisywało
// pod STARYM kluczem treść NOWEGO wydania. Strona ze starego HTML-a ładowała wtedy mieszankę wersji
// modułów (P-DIETA rata H1: nowy silnik diety bez nowego pliku danych → REE null i fałszywy komunikat
// kliniczny). Teraz stary HTML dostaje stare, spójne klucze, a nowy HTML (odświeżany w tle jak dotąd)
// odwołuje się do nowych kluczy, które przy pierwszym użyciu przychodzą z sieci. Koszt: poprawka wgrana
// pod tym samym ?v= nie dotrze do klienta — każda zmiana treści pliku wymaga podbicia ?v= (strażnik:
// tests/unit/wersje-zasobow.test.mjs). Dokumenty HTML i adresy bez ?v= odświeżają się jak dotąd.
function isImmutableVersionedRequest(request) {
  if (isNavigationRequest(request)) return false;
  if (!isSameOrigin(request)) return false;

  const url = toURL(request);
  if (!url || !url.searchParams.has('v')) return false;

  return !DOCUMENT_PATHS.has(normalizeNavigationPath(unscopePathname(url.pathname)));
}

function getShellCacheKeyFromRequest(request) {
  if (!isSameOrigin(request)) return null;

  const url = toURL(request);
  if (!url) return null;

  const pathname = unscopePathname(url.pathname); // PWA-SUBPATH

  if (isNavigationRequest(request)) {
    const normalizedPath = normalizeNavigationPath(pathname);
    return DOCUMENT_PATHS.has(normalizedPath) ? normalizedPath : null;
  }

  return getShellCacheKeyFromStaticUrl(request);
}

function getNavigationCacheKeyFromResponse(request, response) {
  if (!isSameOrigin(request)) return null;

  const responseUrl = toURL(response?.url || request.url);
  const pathname = responseUrl ? unscopePathname(responseUrl.pathname) : getPathname(request); // PWA-SUBPATH
  const normalizedPath = normalizeNavigationPath(pathname);

  if (DOCUMENT_PATHS.has(normalizedPath)) return normalizedPath;
  if (pathname === '/' || pathname === ROOT_DOCUMENT) return ROOT_DOCUMENT;

  return null;
}

async function cacheResponse(cacheName, key, response) {
  if (!key || !isCacheableResponse(response)) return response;

  const cache = await caches.open(cacheName);
  await cache.put(key, response.clone());
  return response;
}

function getRuntimeCacheNowMs() {
  try {
    return Date.now();
  } catch (_) {
    void _;
    return 0;
  }
}

function getRuntimeMetadataCacheKey(request) {
  const url = toURL(request);
  if (!url) return null;
  return `${RUNTIME_METADATA_CACHE_KEY_PREFIX}${encodeURIComponent(url.href)}`;
}

function isRuntimeMetadataRequest(request) {
  const pathname = getPathname(request);
  return !!pathname && pathname.indexOf(RUNTIME_METADATA_CACHE_KEY_PREFIX) === 0;
}

function buildRuntimeMetadataResponse(request, cachedAt) {
  const url = toURL(request);
  const metadata = {
    schemaVersion: RUNTIME_METADATA_SCHEMA_VERSION,
    url: url ? url.href : '',
    cachedAt,
    ttlMs: RUNTIME_CACHE_TTL_MS
  };

  return new Response(JSON.stringify(metadata), {
    status: 200,
    headers: { 'content-type': 'application/json' }
  });
}

async function readRuntimeCacheMetadata(cache, request) {
  const metadataKey = getRuntimeMetadataCacheKey(request);
  if (!metadataKey) return null;

  try {
    const response = await cache.match(metadataKey);
    if (!response) return null;

    const raw = typeof response.text === 'function' ? await response.clone().text() : '';
    const metadata = raw ? JSON.parse(raw) : null;
    const cachedAt = metadata && Number(metadata.cachedAt);

    if (!Number.isFinite(cachedAt)) return null;

    return {
      schemaVersion: metadata.schemaVersion || RUNTIME_METADATA_SCHEMA_VERSION,
      url: metadata.url || '',
      cachedAt,
      ttlMs: metadata.ttlMs || RUNTIME_CACHE_TTL_MS
    };
  } catch (_) {
    void _;
    return null;
  }
}

async function writeRuntimeCacheMetadata(cache, request, cachedAt) {
  const metadataKey = getRuntimeMetadataCacheKey(request);
  if (!metadataKey) return;
  await cache.put(metadataKey, buildRuntimeMetadataResponse(request, cachedAt));
}

async function deleteRuntimeCacheEntry(cache, request) {
  await cache.delete(request);

  const metadataKey = getRuntimeMetadataCacheKey(request);
  if (metadataKey) {
    await cache.delete(metadataKey);
  }
}

function isRuntimeCacheMetadataExpired(metadata, nowMs) {
  if (!metadata || !Number.isFinite(Number(metadata.cachedAt))) return false;
  return nowMs - Number(metadata.cachedAt) > RUNTIME_CACHE_TTL_MS;
}

async function findRuntimeCacheMatch(cache, request) {
  const exactMatch = await cache.match(request);
  if (exactMatch) return { request, response: exactMatch };

  const url = toURL(request);
  if (!isSameOrigin(request) || !url || url.search) return null;

  const keys = await cache.keys();
  for (const candidate of keys) {
    if (isRuntimeMetadataRequest(candidate)) continue;

    const candidateUrl = toURL(candidate);
    if (!candidateUrl || candidateUrl.origin !== url.origin || candidateUrl.pathname !== url.pathname) continue;

    const response = await cache.match(candidate);
    if (response) return { request: candidate, response };
  }

  return null;
}

async function getRuntimeCacheEntries(cache) {
  const keys = await cache.keys();
  const nowMs = getRuntimeCacheNowMs();
  const entries = [];

  for (const request of keys) {
    if (isRuntimeMetadataRequest(request)) continue;

    let metadata = await readRuntimeCacheMetadata(cache, request);
    if (!metadata) {
      await writeRuntimeCacheMetadata(cache, request, nowMs);
      metadata = {
        schemaVersion: RUNTIME_METADATA_SCHEMA_VERSION,
        url: toURL(request)?.href || '',
        cachedAt: nowMs,
        ttlMs: RUNTIME_CACHE_TTL_MS
      };
    }

    entries.push({ request, metadata, cachedAt: Number(metadata.cachedAt) || 0 });
  }

  return entries;
}

async function pruneRuntimeCache(cache) {
  const nowMs = getRuntimeCacheNowMs();
  const entries = await getRuntimeCacheEntries(cache);
  const expiredEntries = entries.filter((entry) => isRuntimeCacheMetadataExpired(entry.metadata, nowMs));

  for (const entry of expiredEntries) {
    await deleteRuntimeCacheEntry(cache, entry.request);
  }

  const remainingEntries = entries
    .filter((entry) => expiredEntries.indexOf(entry) === -1)
    .sort((a, b) => a.cachedAt - b.cachedAt);

  const overflowCount = Math.max(0, remainingEntries.length - RUNTIME_CACHE_MAX_ENTRIES);
  if (overflowCount > 0) {
    const overflowEntries = remainingEntries.slice(0, overflowCount);
    for (const entry of overflowEntries) {
      await deleteRuntimeCacheEntry(cache, entry.request);
    }
  }
}

async function cacheRuntimeResponse(request, response) {
  if (!isCacheableResponse(response) || shouldBypassCache(request) || isRuntimeMetadataRequest(request)) return response;

  const cache = await caches.open(RUNTIME_CACHE);
  await cache.put(request, response.clone());
  await writeRuntimeCacheMetadata(cache, request, getRuntimeCacheNowMs());
  await pruneRuntimeCache(cache);
  return response;
}

async function readFromShellCache(request) {
  const key = getShellCacheKeyFromRequest(request);
  if (!key) return undefined;

  const cache = await caches.open(SHELL_CACHE);
  return cache.match(key);
}

async function readDocumentFromShell(pathname) {
  const key = normalizeNavigationPath(pathname);
  if (!DOCUMENT_PATHS.has(key)) return undefined;

  const cache = await caches.open(SHELL_CACHE);
  return cache.match(key);
}

async function readFromRuntimeCache(request) {
  if (requiresFreshNetwork(request) || isRuntimeMetadataRequest(request)) return undefined;

  const cache = await caches.open(RUNTIME_CACHE);
  const match = await findRuntimeCacheMatch(cache, request);
  if (!match) return undefined;

  const nowMs = getRuntimeCacheNowMs();
  const metadata = await readRuntimeCacheMetadata(cache, match.request);

  if (metadata && isRuntimeCacheMetadataExpired(metadata, nowMs)) {
    await deleteRuntimeCacheEntry(cache, match.request);
    return undefined;
  }

  if (!metadata) {
    await writeRuntimeCacheMetadata(cache, match.request, nowMs);
  }

  return match.response;
}

async function updateShellFromNetwork(request) {
  const networkRequest = isNavigationRequest(request)
    ? buildNavigationNetworkRequest(request)
    : request;

  const networkResponse = await fetch(networkRequest);

  if (isNavigationRequest(request)) {
    const cacheKey = getNavigationCacheKeyFromResponse(request, networkResponse);
    const safeResponse = await makeNavigationResponseSafe(networkResponse);

    if (cacheKey && isCacheableResponse(safeResponse)) {
      // Keep the accepted document and its versioned scripts together until
      // the user accepts a rollback. The previous worker owns its own cache.
      if (isHomeDocument(safeResponse, cacheKey) && !(await safeResponse.clone().text()).includes(HOME_ENTRY)) {
        const accepted = await readDocumentFromShell(cacheKey);
        if (accepted && (await accepted.clone().text()).includes(HOME_ENTRY)) return accepted;
      }
      await cacheResponse(SHELL_CACHE, cacheKey, safeResponse);
    }

    return safeResponse;
  }

  const cacheKey = getShellCacheKeyFromRequest(request);

  // Zasobów innych niż dokumenty nie zapisujemy do shell cache, jeśli po drodze
  // wydarzył się redirect — to zwykle sygnał, że adres URL nie jest kanoniczny.
  if (cacheKey && isCacheableResponse(networkResponse) && !networkResponse.redirected) {
    await cacheResponse(SHELL_CACHE, cacheKey, networkResponse);
  }

  return networkResponse;
}

async function updateRuntimeFromNetwork(request) {
  const networkResponse = await fetch(request);

  if (isCacheableResponse(networkResponse) && !shouldBypassCache(request)) {
    await cacheRuntimeResponse(request, networkResponse);
  }

  return networkResponse;
}

// P-SW-PRECACHE: pamięci powłoki starszych wersji SW. Wpis z ?v= jest w nich niezmienny od SW 1.1.66
// (P-SW rata 1) — starsza pamięć mogła mieć pod kluczem ?v= treść nowszego wydania, więc z niej nie kopiujemy.
const MIN_SHELL_VERSION_FOR_IMMUTABLE_REUSE = [1, 1, 66];

function parseShellCacheVersion(cacheName) {
  const prefix = `${CACHE_PREFIX}-shell-v`;
  if (typeof cacheName !== 'string' || !cacheName.startsWith(prefix) || cacheName === SHELL_CACHE) return null;
  const match = /^(\d+)\.(\d+)\.(\d+)/.exec(cacheName.slice(prefix.length));
  return match ? match.slice(1).map(Number) : [];
}

function isVersionAtLeast(version, minimum) {
  for (let i = 0; i < minimum.length; i += 1) {
    if ((version[i] || 0) !== minimum[i]) return (version[i] || 0) > minimum[i];
  }
  return true;
}

// Klucz ?v= spoza dokumentów — ten sam warunek co isImmutableVersionedRequest, dla adresu z tablicy.
function isImmutableVersionedPrecacheUrl(url) {
  const parsed = toURL(url);
  if (!parsed || !parsed.searchParams.has('v')) return false;
  return !DOCUMENT_PATHS.has(normalizeNavigationPath(parsed.pathname));
}

// Przed instalacją: w pamięciach powłoki starszych wersji zostaje tylko najwyższy ?v= każdego pliku (to, o co prosi
// ich HTML), historia idzie do kosza. Stary SW działa dalej na swoich wpisach bieżących, a użytkownik, któremu stara
// pamięć zajęła cały limit źródła, może zainstalować nową wersję — bez tego instalacja padała na pierwszym wpisie
// (zmierzone przy limicie 1000 MiB). Stare pamięci i tak znikają przy aktywacji.
async function pruneHistoryInPreviousShellCaches() {
  for (const name of await caches.keys()) {
    if (parseShellCacheVersion(name) === null) continue;
    try {
      const cache = await caches.open(name);
      const requests = await cache.keys();
      const entryOf = (request) => {
        const parsed = toURL(request.url || request);
        return parsed ? getVersionedPrecacheEntry(`${parsed.pathname}${parsed.search}`) : null;
      };
      const newest = new Map();
      for (const request of requests) {
        const entry = entryOf(request);
        if (entry && !(newest.get(entry.pathname) >= entry.version)) newest.set(entry.pathname, entry.version);
      }
      for (const request of requests) {
        const entry = entryOf(request);
        if (entry && entry.version < newest.get(entry.pathname)) await cache.delete(request);
      }
    } catch (_) {
      void _;
    }
  }
}

async function openReusablePreviousShellCaches() {
  const reusable = [];
  for (const name of await caches.keys()) {
    const version = parseShellCacheVersion(name);
    if (!version || !version.length || !isVersionAtLeast(version, MIN_SHELL_VERSION_FOR_IMMUTABLE_REUSE)) continue;
    try {
      reusable.push(await caches.open(name));
    } catch (_) {
      void _;
    }
  }
  return reusable;
}

// Static hosting serves the same file for these explicit current query aliases.
// Only a response freshly fetched during this installation may seed another alias;
// an exact immutable entry copied from a previous cache never seeds this map.
// BEGIN CLINICAL WORKSPACE PACK CONFIG
const CLINICAL_WORKSPACE_PRECACHE_PACK = Object.freeze({
  "url": "/runtime/clinical-workspace-v1/de2941385723/precache-2e33bcd13537.json",
  "sha256": "2e33bcd135372a36c48bd6e7a8a8140d5612d755b3878e11a3505bbf97321f01",
  "files": [
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/account-owner/format.mjs",
      "sha256": "954d9bf17b6c220920a458381837db743176ecf1fcd0af0ea6f40bed52ddb1f7"
    },
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/account-owner/index.mjs",
      "sha256": "38f755ff8713f0af1868ae5ba1d9744aa9ff4da270272e0b5443ee2f74904820"
    },
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/account-owner/journal.mjs",
      "sha256": "8b2361d639b2cafb11c3a5cefa524eb023f03e172cd0d69462ee69e721835694"
    },
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/account-owner/protocol.mjs",
      "sha256": "537f701448368f1a4a5aeed84e1cf761edfd935f306477b6af33ae5222abe5d6"
    },
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/account-root-registration/format.mjs",
      "sha256": "fc03b0f64b05b5dbf30d42e3275f1bde427ca58ec52904194ded700ac6f756af"
    },
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/account-root-registration/index.mjs",
      "sha256": "cce922bdd34962bea36d93e52e1ca079ccf1fad6ae9b397961bf280c49f5cbd3"
    },
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/account-root-registration/journal.mjs",
      "sha256": "005c8f07f0806a12fcace69b858f674c6bd08deb6a9e17720a352dd3ff94f563"
    },
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/account-root-registration/protocol.mjs",
      "sha256": "2b8a41b2918ccdfd3a342d8db2a667ba39fbe25a1f350904c87f999ec44f0182"
    },
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/account-root/codec.mjs",
      "sha256": "15b396505672f7b54ef6811503110076c7795e2499e9ea75ba663f0a13605e85"
    },
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/account-root/crypto.mjs",
      "sha256": "5b72ecf4222288baac2ac2e55270ad25455a25973b27980e9e4e86122e952081"
    },
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/account-root/index.mjs",
      "sha256": "dbd0f34a1559e887549ead1bfa0008059836317306ee3d5595254b51ca203df8"
    },
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/account-root/journal.mjs",
      "sha256": "8f2588b2d88bc2d58088dde76bb6c68982f9fd3d88c7dc78fcdc3a6f000bcee1"
    },
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-snapshot/crypto.mjs",
      "sha256": "c250afae9ddff70f4cafe1b3df102e51b1adb45538bfaf0fe1454d03e3b8b876"
    },
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-snapshot/format.mjs",
      "sha256": "99d39a7c7c6b5f3586600ba0dafe1e0ab00392987095621e545f440660b088d9"
    },
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace-native/adapter.mjs",
      "sha256": "ecaa518187e5760e83a25e39851887dfee9b037661bf1c88a00f58fb4e8e6d90"
    },
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace-native/capture.mjs",
      "sha256": "6f758d8185c7fdc5ad3b7d5d6803a3df0632e06ad8c7930e84e00fe55c94f28b"
    },
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace-native/conflict-dialog.mjs",
      "sha256": "ad2c07bfb190a97c5edbe035d419ac93fe048f76dd30f7eb179aa9807980f448"
    },
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace-native/conflict-service.mjs",
      "sha256": "8f76bbc9960c5efb2f70ed4b5814f736e43b811df665f8d06624969b54c63326"
    },
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace-native/index.mjs",
      "sha256": "b122a501a9537253ffebc808b547cb1c7fc953c57fe99b3f5fa122cc9f739b2e"
    },
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace-native/legacy-guard.mjs",
      "sha256": "2e0ebd83e349afe997d36eef0dcc6e99d85352962c04df52996526eecf0a5019"
    },
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace-native/legacy-plan-workspace.mjs",
      "sha256": "1d7e72d5bc527a6b626523f42e84f7021300fc6e3ff354f2414cdb2f8c3c82c9"
    },
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace-native/marker-store.mjs",
      "sha256": "807b2e611bfeaec223f123eacecab411aaca1b16c13e12571ff26ded1c5cf510"
    },
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace-native/onboarding.mjs",
      "sha256": "eb365fd399956231d0eda4cfee600b871502b6abcfb19311a8e4efb9afa4a5b1"
    },
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace-native/plan-service.mjs",
      "sha256": "e90502a4894ae6a475dee3929ffd09fa849f4081814119cefa2f2fe95a4ab56c"
    },
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace-native/portable-plan.mjs",
      "sha256": "7b7ee52858435ddddd01f9e040dfe9c08b905376de4fa6de60a1546d8f337e30"
    },
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace-native/runtime.mjs",
      "sha256": "bf5f8a6879830bb8b87c446d13c796701399cd1205c8d9016b479360bbd4c8b5"
    },
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace-native/setup-dialog.mjs",
      "sha256": "bb3ff82ffa3caa3db99782efedb77fd7c0c3803af5f21d6bdc43e9d46f1bbf61"
    },
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace-recovery/context.mjs",
      "sha256": "8df9a6b170de196ed75efdd7e9170e9b1a0b18f7a2ac1ffabbcda4088a2f8d33"
    },
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace-recovery/dialog.mjs",
      "sha256": "2312f375b787277998a59461644fbb605e27c7fd06d8bce35983ac78b0933c86"
    },
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace-recovery/index.mjs",
      "sha256": "da4676da642892cc3f8df9fba5e187260cb799e9c18aa9eef979b48f73c6849b"
    },
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace-recovery/material.mjs",
      "sha256": "f23e39b77cd71076c4a7e69760c4d7fbe3e0d747f5e308f7418b9d949bf30be4"
    },
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace-recovery/package.mjs",
      "sha256": "61d32d19530b28c2b95d48b4774f57d0e7f6cfc90873655636e19b3a8e33139d"
    },
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace-recovery/provider.mjs",
      "sha256": "d172fa06b80fa0480ed0f68c29634629e1ed11a70b9efa87232aa1074aff249f"
    },
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace-source/bootstrap.mjs",
      "sha256": "7b1d79cb012417e8fca95385e6113dec49bfd4fdf81db044b7afb564e25c2d7c"
    },
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace-source/codec.mjs",
      "sha256": "a5007f0cbf95dd67fe37f4f163e4119031417b5be5abfcb28fe0db697f497894"
    },
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace-source/common.mjs",
      "sha256": "355e82f99ec556802e1129f4a8a81a3550e77664863efe2524a40ee58fa42bcb"
    },
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace-source/index.mjs",
      "sha256": "4d0447050ab2a9bb5f290af8b871a2d14fd16eddc3b79c49c372a57ecf1eb213"
    },
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace/authority.mjs",
      "sha256": "31b31ef4215d8f44047cccfa0c173b7d9a5aa47c4544e63b6dcae21b4ddc7245"
    },
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace/common.mjs",
      "sha256": "ef819403a5217ec42a938069358f4ca3ceb810aa63035153b11ea00c03f76f8e"
    },
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace/context.mjs",
      "sha256": "5a850c82481890e59f9974291ef90db1f361f3789cf96aaa4942458ebb2e21d4"
    },
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace/crypto.mjs",
      "sha256": "9b000cfda2bca7a6d0f0e98c95215346474dc20f6049ad3f817269ef54bad41d"
    },
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace/index.mjs",
      "sha256": "ec379f6d73db862072a3b70af9dec069b6d88744b432096c4b24ff38614b9444"
    },
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace/journal.mjs",
      "sha256": "fde3c97979e3ec676f8344604b4730e60e087fbaab8ef4abd1bf281bc734fd4f"
    },
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace/protocol.mjs",
      "sha256": "02b8f8c29cac88e2bca5e4d6d8ccc02d37de3eeb10a5c1eca5e14fc382226e26"
    },
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace/store.mjs",
      "sha256": "f7479294cc39d38afc57f9598097353ee0cf56e8d8ed37c703d9e59329d993ca"
    },
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/patient-clinical-workspace/wire.mjs",
      "sha256": "3e7ac609c0a1099ab9c01fd2b7ddb21787d68bfbbc55b6031a08a8a8571d66c1"
    },
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/patient-identity-enrollment/crypto.mjs",
      "sha256": "68229d844e977a0d680ba706bcf9a4b4e2554cc4868fd826b9871854e3beca73"
    },
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/patient-identity-enrollment/format.mjs",
      "sha256": "2bd94a8937c409d1f0e8e61ebcb84115a7b934c9f951a91061fa53d98f27a5eb"
    },
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/patient-identity-enrollment/index.mjs",
      "sha256": "e2e3c2294c6efefc28a59074d622d80fd4fad7adbdfc97856596e0fbaeafacc4"
    },
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/patient-identity-enrollment/journal.mjs",
      "sha256": "9b0a7025b0e2f5cf4ab5d3c8c385b26352b1859b8da5fa1ecaee70382886f4aa"
    },
    {
      "url": "/runtime/clinical-workspace-v1/de2941385723/client/patient-identity-enrollment/protocol.mjs",
      "sha256": "ed4b1c7f8fa5e2a45430ee33490dcecb895753111a39d09dee9aa36dc965b368"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/account-owner/format.mjs",
      "sha256": "954d9bf17b6c220920a458381837db743176ecf1fcd0af0ea6f40bed52ddb1f7"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/account-owner/index.mjs",
      "sha256": "38f755ff8713f0af1868ae5ba1d9744aa9ff4da270272e0b5443ee2f74904820"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/account-owner/journal.mjs",
      "sha256": "8b2361d639b2cafb11c3a5cefa524eb023f03e172cd0d69462ee69e721835694"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/account-owner/protocol.mjs",
      "sha256": "537f701448368f1a4a5aeed84e1cf761edfd935f306477b6af33ae5222abe5d6"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/account-root-registration/format.mjs",
      "sha256": "fc03b0f64b05b5dbf30d42e3275f1bde427ca58ec52904194ded700ac6f756af"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/account-root-registration/index.mjs",
      "sha256": "cce922bdd34962bea36d93e52e1ca079ccf1fad6ae9b397961bf280c49f5cbd3"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/account-root-registration/journal.mjs",
      "sha256": "005c8f07f0806a12fcace69b858f674c6bd08deb6a9e17720a352dd3ff94f563"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/account-root-registration/protocol.mjs",
      "sha256": "2b8a41b2918ccdfd3a342d8db2a667ba39fbe25a1f350904c87f999ec44f0182"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/account-root/codec.mjs",
      "sha256": "15b396505672f7b54ef6811503110076c7795e2499e9ea75ba663f0a13605e85"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/account-root/crypto.mjs",
      "sha256": "5b72ecf4222288baac2ac2e55270ad25455a25973b27980e9e4e86122e952081"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/account-root/index.mjs",
      "sha256": "dbd0f34a1559e887549ead1bfa0008059836317306ee3d5595254b51ca203df8"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/account-root/journal.mjs",
      "sha256": "8f2588b2d88bc2d58088dde76bb6c68982f9fd3d88c7dc78fcdc3a6f000bcee1"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-snapshot/crypto.mjs",
      "sha256": "c250afae9ddff70f4cafe1b3df102e51b1adb45538bfaf0fe1454d03e3b8b876"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-snapshot/format.mjs",
      "sha256": "99d39a7c7c6b5f3586600ba0dafe1e0ab00392987095621e545f440660b088d9"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace-native/adapter.mjs",
      "sha256": "ecaa1549260face2cefbb01e2535071f0783f79c55fb2267a6803dc3c9f2eed0"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace-native/capture.mjs",
      "sha256": "a1806863a3b993c3f0cd969c780130de97c0a72bc49349e3aa46800a0119eb23"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace-native/conflict-dialog.mjs",
      "sha256": "ad2c07bfb190a97c5edbe035d419ac93fe048f76dd30f7eb179aa9807980f448"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace-native/conflict-service.mjs",
      "sha256": "8f76bbc9960c5efb2f70ed4b5814f736e43b811df665f8d06624969b54c63326"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace-native/index.mjs",
      "sha256": "b122a501a9537253ffebc808b547cb1c7fc953c57fe99b3f5fa122cc9f739b2e"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace-native/legacy-guard.mjs",
      "sha256": "2e0ebd83e349afe997d36eef0dcc6e99d85352962c04df52996526eecf0a5019"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace-native/legacy-plan-workspace.mjs",
      "sha256": "1d7e72d5bc527a6b626523f42e84f7021300fc6e3ff354f2414cdb2f8c3c82c9"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace-native/marker-store.mjs",
      "sha256": "807b2e611bfeaec223f123eacecab411aaca1b16c13e12571ff26ded1c5cf510"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace-native/onboarding.mjs",
      "sha256": "eb365fd399956231d0eda4cfee600b871502b6abcfb19311a8e4efb9afa4a5b1"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace-native/plan-service.mjs",
      "sha256": "e90502a4894ae6a475dee3929ffd09fa849f4081814119cefa2f2fe95a4ab56c"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace-native/portable-plan.mjs",
      "sha256": "7b7ee52858435ddddd01f9e040dfe9c08b905376de4fa6de60a1546d8f337e30"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace-native/runtime.mjs",
      "sha256": "bf5f8a6879830bb8b87c446d13c796701399cd1205c8d9016b479360bbd4c8b5"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace-native/setup-dialog.mjs",
      "sha256": "bb3ff82ffa3caa3db99782efedb77fd7c0c3803af5f21d6bdc43e9d46f1bbf61"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace-recovery/context.mjs",
      "sha256": "8df9a6b170de196ed75efdd7e9170e9b1a0b18f7a2ac1ffabbcda4088a2f8d33"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace-recovery/dialog.mjs",
      "sha256": "7ea504245293cc79d7017e08fabf06e34e146bc329c3016fb4541feb86545b9c"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace-recovery/index.mjs",
      "sha256": "2317ac6f06fb75fd8cfd4e647ecf347176dcd902959b49904db30ff26a583fad"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace-recovery/material.mjs",
      "sha256": "f23e39b77cd71076c4a7e69760c4d7fbe3e0d747f5e308f7418b9d949bf30be4"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace-recovery/package.mjs",
      "sha256": "62745b56352395769c08e17a77dad70f254ca870cddc54bd0476838eadd55ae2"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace-recovery/provider.mjs",
      "sha256": "298639a5093c526c8ee61e169350ff02a0bb9f53cddf9f68cf6f0269ef19e830"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace-source/bootstrap.mjs",
      "sha256": "7b1d79cb012417e8fca95385e6113dec49bfd4fdf81db044b7afb564e25c2d7c"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace-source/codec.mjs",
      "sha256": "df0e4df152e82f457f2b053617b0fee4ea33a70139aabeca32d4c33a3ccc4351"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace-source/common.mjs",
      "sha256": "5cfe328bd3547f9b8ebadcbc122bf98413b4e3665362f8171b3f486be036e990"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace-source/index.mjs",
      "sha256": "4d0447050ab2a9bb5f290af8b871a2d14fd16eddc3b79c49c372a57ecf1eb213"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace/authority.mjs",
      "sha256": "31b31ef4215d8f44047cccfa0c173b7d9a5aa47c4544e63b6dcae21b4ddc7245"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace/common.mjs",
      "sha256": "bd992a80068e1a77786c350e5d26d19a3db5861309ca14903059fc84cd8f5d94"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace/context.mjs",
      "sha256": "5a850c82481890e59f9974291ef90db1f361f3789cf96aaa4942458ebb2e21d4"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace/crypto.mjs",
      "sha256": "9b000cfda2bca7a6d0f0e98c95215346474dc20f6049ad3f817269ef54bad41d"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace/index.mjs",
      "sha256": "9d5f0e60a019787b4b353cb63668fd3a68d9266589d4703daac6d870cd9bf1e8"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace/journal.mjs",
      "sha256": "fde3c97979e3ec676f8344604b4730e60e087fbaab8ef4abd1bf281bc734fd4f"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace/protocol.mjs",
      "sha256": "0ff7d02abfbf1fd45dcf914f18c7dc37d671450b2fe5c94d1b1fda1c59d0b7dc"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace/store.mjs",
      "sha256": "f7479294cc39d38afc57f9598097353ee0cf56e8d8ed37c703d9e59329d993ca"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-clinical-workspace/wire.mjs",
      "sha256": "bdd9a34577aeaff9f42961130ba5184656a6ef14e29eb9cc6bd033c6e2b54443"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-identity-enrollment/crypto.mjs",
      "sha256": "68229d844e977a0d680ba706bcf9a4b4e2554cc4868fd826b9871854e3beca73"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-identity-enrollment/format.mjs",
      "sha256": "2bd94a8937c409d1f0e8e61ebcb84115a7b934c9f951a91061fa53d98f27a5eb"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-identity-enrollment/index.mjs",
      "sha256": "e2e3c2294c6efefc28a59074d622d80fd4fad7adbdfc97856596e0fbaeafacc4"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-identity-enrollment/journal.mjs",
      "sha256": "9b0a7025b0e2f5cf4ab5d3c8c385b26352b1859b8da5fa1ecaee70382886f4aa"
    },
    {
      "url": "/runtime/clinical-workspace-v1/0278bf7106c2/client/patient-identity-enrollment/protocol.mjs",
      "sha256": "ed4b1c7f8fa5e2a45430ee33490dcecb895753111a39d09dee9aa36dc965b368"
    },
    {
      "url": "/runtime/clinical-workspace-v1/37562593af68/client/account-owner/format.mjs",
      "sha256": "954d9bf17b6c220920a458381837db743176ecf1fcd0af0ea6f40bed52ddb1f7"
    },
    {
      "url": "/runtime/clinical-workspace-v1/37562593af68/client/account-owner/index.mjs",
      "sha256": "38f755ff8713f0af1868ae5ba1d9744aa9ff4da270272e0b5443ee2f74904820"
    },
    {
      "url": "/runtime/clinical-workspace-v1/37562593af68/client/account-owner/journal.mjs",
      "sha256": "8b2361d639b2cafb11c3a5cefa524eb023f03e172cd0d69462ee69e721835694"
    },
    {
      "url": "/runtime/clinical-workspace-v1/37562593af68/client/account-owner/protocol.mjs",
      "sha256": "537f701448368f1a4a5aeed84e1cf761edfd935f306477b6af33ae5222abe5d6"
    },
    {
      "url": "/runtime/clinical-workspace-v1/37562593af68/client/account-root-registration/format.mjs",
      "sha256": "fc03b0f64b05b5dbf30d42e3275f1bde427ca58ec52904194ded700ac6f756af"
    },
    {
      "url": "/runtime/clinical-workspace-v1/37562593af68/client/account-root-registration/index.mjs",
      "sha256": "cce922bdd34962bea36d93e52e1ca079ccf1fad6ae9b397961bf280c49f5cbd3"
    },
    {
      "url": "/runtime/clinical-workspace-v1/37562593af68/client/account-root-registration/journal.mjs",
      "sha256": "005c8f07f0806a12fcace69b858f674c6bd08deb6a9e17720a352dd3ff94f563"
    },
    {
      "url": "/runtime/clinical-workspace-v1/37562593af68/client/account-root-registration/protocol.mjs",
      "sha256": "2b8a41b2918ccdfd3a342d8db2a667ba39fbe25a1f350904c87f999ec44f0182"
    },
    {
      "url": "/runtime/clinical-workspace-v1/37562593af68/client/account-root/codec.mjs",
      "sha256": "15b396505672f7b54ef6811503110076c7795e2499e9ea75ba663f0a13605e85"
    },
    {
      "url": "/runtime/clinical-workspace-v1/37562593af68/client/account-root/crypto.mjs",
      "sha256": "5b72ecf4222288baac2ac2e55270ad25455a25973b27980e9e4e86122e952081"
    },
    {
      "url": "/runtime/clinical-workspace-v1/37562593af68/client/account-root/index.mjs",
      "sha256": "dbd0f34a1559e887549ead1bfa0008059836317306ee3d5595254b51ca203df8"
    },
    {
      "url": "/runtime/clinical-workspace-v1/37562593af68/client/account-root/journal.mjs",
      "sha256": "8f2588b2d88bc2d58088dde76bb6c68982f9fd3d88c7dc78fcdc3a6f000bcee1"
    },
    {
      "url": "/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-snapshot/crypto.mjs",
      "sha256": "c250afae9ddff70f4cafe1b3df102e51b1adb45538bfaf0fe1454d03e3b8b876"
    },
    {
      "url": "/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-snapshot/format.mjs",
      "sha256": "99d39a7c7c6b5f3586600ba0dafe1e0ab00392987095621e545f440660b088d9"
    },
    {
      "url": "/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace-native/adapter.mjs",
      "sha256": "30bda14da8decfcbdacc77c08316a118f03d34dedf03d584e02bb4f0cbc4d3da"
    },
    {
      "url": "/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace-native/capture.mjs",
      "sha256": "a1806863a3b993c3f0cd969c780130de97c0a72bc49349e3aa46800a0119eb23"
    },
    {
      "url": "/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace-native/conflict-dialog.mjs",
      "sha256": "ad2c07bfb190a97c5edbe035d419ac93fe048f76dd30f7eb179aa9807980f448"
    },
    {
      "url": "/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace-native/conflict-service.mjs",
      "sha256": "8f76bbc9960c5efb2f70ed4b5814f736e43b811df665f8d06624969b54c63326"
    },
    {
      "url": "/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace-native/index.mjs",
      "sha256": "f53f52740d1761defbfcdd909aec946625dc781bcbbd831ec65fc567c8202022"
    },
    {
      "url": "/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace-native/legacy-guard.mjs",
      "sha256": "2e0ebd83e349afe997d36eef0dcc6e99d85352962c04df52996526eecf0a5019"
    },
    {
      "url": "/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace-native/marker-store.mjs",
      "sha256": "807b2e611bfeaec223f123eacecab411aaca1b16c13e12571ff26ded1c5cf510"
    },
    {
      "url": "/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace-native/onboarding.mjs",
      "sha256": "eb365fd399956231d0eda4cfee600b871502b6abcfb19311a8e4efb9afa4a5b1"
    },
    {
      "url": "/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace-native/plan-service.mjs",
      "sha256": "44c9c52b0af02b9316ff75c9ac07ff527f10649e57ab6c51da6c6e832e465ae9"
    },
    {
      "url": "/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace-native/runtime.mjs",
      "sha256": "bf5f8a6879830bb8b87c446d13c796701399cd1205c8d9016b479360bbd4c8b5"
    },
    {
      "url": "/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace-native/setup-dialog.mjs",
      "sha256": "bb3ff82ffa3caa3db99782efedb77fd7c0c3803af5f21d6bdc43e9d46f1bbf61"
    },
    {
      "url": "/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace-recovery/context.mjs",
      "sha256": "8df9a6b170de196ed75efdd7e9170e9b1a0b18f7a2ac1ffabbcda4088a2f8d33"
    },
    {
      "url": "/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace-recovery/dialog.mjs",
      "sha256": "7ea504245293cc79d7017e08fabf06e34e146bc329c3016fb4541feb86545b9c"
    },
    {
      "url": "/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace-recovery/index.mjs",
      "sha256": "2317ac6f06fb75fd8cfd4e647ecf347176dcd902959b49904db30ff26a583fad"
    },
    {
      "url": "/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace-recovery/material.mjs",
      "sha256": "f23e39b77cd71076c4a7e69760c4d7fbe3e0d747f5e308f7418b9d949bf30be4"
    },
    {
      "url": "/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace-recovery/package.mjs",
      "sha256": "62745b56352395769c08e17a77dad70f254ca870cddc54bd0476838eadd55ae2"
    },
    {
      "url": "/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace-recovery/provider.mjs",
      "sha256": "298639a5093c526c8ee61e169350ff02a0bb9f53cddf9f68cf6f0269ef19e830"
    },
    {
      "url": "/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace-source/bootstrap.mjs",
      "sha256": "7b1d79cb012417e8fca95385e6113dec49bfd4fdf81db044b7afb564e25c2d7c"
    },
    {
      "url": "/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace-source/codec.mjs",
      "sha256": "55175661e0212d0b54c0b67175728b55fb28eebac669b6f473de8e0b903d04e4"
    },
    {
      "url": "/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace-source/common.mjs",
      "sha256": "5cfe328bd3547f9b8ebadcbc122bf98413b4e3665362f8171b3f486be036e990"
    },
    {
      "url": "/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace-source/index.mjs",
      "sha256": "4d0447050ab2a9bb5f290af8b871a2d14fd16eddc3b79c49c372a57ecf1eb213"
    },
    {
      "url": "/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace/authority.mjs",
      "sha256": "31b31ef4215d8f44047cccfa0c173b7d9a5aa47c4544e63b6dcae21b4ddc7245"
    },
    {
      "url": "/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace/common.mjs",
      "sha256": "bd992a80068e1a77786c350e5d26d19a3db5861309ca14903059fc84cd8f5d94"
    },
    {
      "url": "/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace/context.mjs",
      "sha256": "5a850c82481890e59f9974291ef90db1f361f3789cf96aaa4942458ebb2e21d4"
    },
    {
      "url": "/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace/crypto.mjs",
      "sha256": "9b000cfda2bca7a6d0f0e98c95215346474dc20f6049ad3f817269ef54bad41d"
    },
    {
      "url": "/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace/index.mjs",
      "sha256": "9d5f0e60a019787b4b353cb63668fd3a68d9266589d4703daac6d870cd9bf1e8"
    },
    {
      "url": "/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace/journal.mjs",
      "sha256": "fde3c97979e3ec676f8344604b4730e60e087fbaab8ef4abd1bf281bc734fd4f"
    },
    {
      "url": "/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace/protocol.mjs",
      "sha256": "0ff7d02abfbf1fd45dcf914f18c7dc37d671450b2fe5c94d1b1fda1c59d0b7dc"
    },
    {
      "url": "/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace/store.mjs",
      "sha256": "f7479294cc39d38afc57f9598097353ee0cf56e8d8ed37c703d9e59329d993ca"
    },
    {
      "url": "/runtime/clinical-workspace-v1/37562593af68/client/patient-clinical-workspace/wire.mjs",
      "sha256": "bdd9a34577aeaff9f42961130ba5184656a6ef14e29eb9cc6bd033c6e2b54443"
    },
    {
      "url": "/runtime/clinical-workspace-v1/37562593af68/client/patient-identity-enrollment/crypto.mjs",
      "sha256": "68229d844e977a0d680ba706bcf9a4b4e2554cc4868fd826b9871854e3beca73"
    },
    {
      "url": "/runtime/clinical-workspace-v1/37562593af68/client/patient-identity-enrollment/format.mjs",
      "sha256": "2bd94a8937c409d1f0e8e61ebcb84115a7b934c9f951a91061fa53d98f27a5eb"
    },
    {
      "url": "/runtime/clinical-workspace-v1/37562593af68/client/patient-identity-enrollment/index.mjs",
      "sha256": "e2e3c2294c6efefc28a59074d622d80fd4fad7adbdfc97856596e0fbaeafacc4"
    },
    {
      "url": "/runtime/clinical-workspace-v1/37562593af68/client/patient-identity-enrollment/journal.mjs",
      "sha256": "9b0a7025b0e2f5cf4ab5d3c8c385b26352b1859b8da5fa1ecaee70382886f4aa"
    },
    {
      "url": "/runtime/clinical-workspace-v1/37562593af68/client/patient-identity-enrollment/protocol.mjs",
      "sha256": "ed4b1c7f8fa5e2a45430ee33490dcecb895753111a39d09dee9aa36dc965b368"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/account-owner/format.mjs",
      "sha256": "954d9bf17b6c220920a458381837db743176ecf1fcd0af0ea6f40bed52ddb1f7"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/account-owner/index.mjs",
      "sha256": "38f755ff8713f0af1868ae5ba1d9744aa9ff4da270272e0b5443ee2f74904820"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/account-owner/journal.mjs",
      "sha256": "8b2361d639b2cafb11c3a5cefa524eb023f03e172cd0d69462ee69e721835694"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/account-owner/protocol.mjs",
      "sha256": "537f701448368f1a4a5aeed84e1cf761edfd935f306477b6af33ae5222abe5d6"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/account-root-registration/format.mjs",
      "sha256": "fc03b0f64b05b5dbf30d42e3275f1bde427ca58ec52904194ded700ac6f756af"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/account-root-registration/index.mjs",
      "sha256": "cce922bdd34962bea36d93e52e1ca079ccf1fad6ae9b397961bf280c49f5cbd3"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/account-root-registration/journal.mjs",
      "sha256": "005c8f07f0806a12fcace69b858f674c6bd08deb6a9e17720a352dd3ff94f563"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/account-root-registration/protocol.mjs",
      "sha256": "2b8a41b2918ccdfd3a342d8db2a667ba39fbe25a1f350904c87f999ec44f0182"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/account-root/codec.mjs",
      "sha256": "15b396505672f7b54ef6811503110076c7795e2499e9ea75ba663f0a13605e85"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/account-root/crypto.mjs",
      "sha256": "5b72ecf4222288baac2ac2e55270ad25455a25973b27980e9e4e86122e952081"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/account-root/index.mjs",
      "sha256": "dbd0f34a1559e887549ead1bfa0008059836317306ee3d5595254b51ca203df8"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/account-root/journal.mjs",
      "sha256": "8f2588b2d88bc2d58088dde76bb6c68982f9fd3d88c7dc78fcdc3a6f000bcee1"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-snapshot/crypto.mjs",
      "sha256": "c250afae9ddff70f4cafe1b3df102e51b1adb45538bfaf0fe1454d03e3b8b876"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-snapshot/format.mjs",
      "sha256": "99d39a7c7c6b5f3586600ba0dafe1e0ab00392987095621e545f440660b088d9"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace-native/adapter.mjs",
      "sha256": "30bda14da8decfcbdacc77c08316a118f03d34dedf03d584e02bb4f0cbc4d3da"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace-native/capture.mjs",
      "sha256": "a1806863a3b993c3f0cd969c780130de97c0a72bc49349e3aa46800a0119eb23"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace-native/conflict-dialog.mjs",
      "sha256": "ad2c07bfb190a97c5edbe035d419ac93fe048f76dd30f7eb179aa9807980f448"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace-native/conflict-service.mjs",
      "sha256": "8f76bbc9960c5efb2f70ed4b5814f736e43b811df665f8d06624969b54c63326"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace-native/index.mjs",
      "sha256": "b122a501a9537253ffebc808b547cb1c7fc953c57fe99b3f5fa122cc9f739b2e"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace-native/legacy-guard.mjs",
      "sha256": "2e0ebd83e349afe997d36eef0dcc6e99d85352962c04df52996526eecf0a5019"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace-native/legacy-plan-workspace.mjs",
      "sha256": "1d7e72d5bc527a6b626523f42e84f7021300fc6e3ff354f2414cdb2f8c3c82c9"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace-native/marker-store.mjs",
      "sha256": "807b2e611bfeaec223f123eacecab411aaca1b16c13e12571ff26ded1c5cf510"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace-native/onboarding.mjs",
      "sha256": "eb365fd399956231d0eda4cfee600b871502b6abcfb19311a8e4efb9afa4a5b1"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace-native/plan-service.mjs",
      "sha256": "44c9c52b0af02b9316ff75c9ac07ff527f10649e57ab6c51da6c6e832e465ae9"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace-native/portable-plan.mjs",
      "sha256": "7b7ee52858435ddddd01f9e040dfe9c08b905376de4fa6de60a1546d8f337e30"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace-native/runtime.mjs",
      "sha256": "bf5f8a6879830bb8b87c446d13c796701399cd1205c8d9016b479360bbd4c8b5"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace-native/setup-dialog.mjs",
      "sha256": "bb3ff82ffa3caa3db99782efedb77fd7c0c3803af5f21d6bdc43e9d46f1bbf61"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace-recovery/context.mjs",
      "sha256": "8df9a6b170de196ed75efdd7e9170e9b1a0b18f7a2ac1ffabbcda4088a2f8d33"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace-recovery/dialog.mjs",
      "sha256": "7ea504245293cc79d7017e08fabf06e34e146bc329c3016fb4541feb86545b9c"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace-recovery/index.mjs",
      "sha256": "2317ac6f06fb75fd8cfd4e647ecf347176dcd902959b49904db30ff26a583fad"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace-recovery/material.mjs",
      "sha256": "f23e39b77cd71076c4a7e69760c4d7fbe3e0d747f5e308f7418b9d949bf30be4"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace-recovery/package.mjs",
      "sha256": "62745b56352395769c08e17a77dad70f254ca870cddc54bd0476838eadd55ae2"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace-recovery/provider.mjs",
      "sha256": "298639a5093c526c8ee61e169350ff02a0bb9f53cddf9f68cf6f0269ef19e830"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace-source/bootstrap.mjs",
      "sha256": "7b1d79cb012417e8fca95385e6113dec49bfd4fdf81db044b7afb564e25c2d7c"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace-source/codec.mjs",
      "sha256": "55175661e0212d0b54c0b67175728b55fb28eebac669b6f473de8e0b903d04e4"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace-source/common.mjs",
      "sha256": "5cfe328bd3547f9b8ebadcbc122bf98413b4e3665362f8171b3f486be036e990"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace-source/index.mjs",
      "sha256": "4d0447050ab2a9bb5f290af8b871a2d14fd16eddc3b79c49c372a57ecf1eb213"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace/authority.mjs",
      "sha256": "31b31ef4215d8f44047cccfa0c173b7d9a5aa47c4544e63b6dcae21b4ddc7245"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace/common.mjs",
      "sha256": "bd992a80068e1a77786c350e5d26d19a3db5861309ca14903059fc84cd8f5d94"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace/context.mjs",
      "sha256": "5a850c82481890e59f9974291ef90db1f361f3789cf96aaa4942458ebb2e21d4"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace/crypto.mjs",
      "sha256": "9b000cfda2bca7a6d0f0e98c95215346474dc20f6049ad3f817269ef54bad41d"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace/index.mjs",
      "sha256": "9d5f0e60a019787b4b353cb63668fd3a68d9266589d4703daac6d870cd9bf1e8"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace/journal.mjs",
      "sha256": "fde3c97979e3ec676f8344604b4730e60e087fbaab8ef4abd1bf281bc734fd4f"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace/protocol.mjs",
      "sha256": "0ff7d02abfbf1fd45dcf914f18c7dc37d671450b2fe5c94d1b1fda1c59d0b7dc"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace/store.mjs",
      "sha256": "f7479294cc39d38afc57f9598097353ee0cf56e8d8ed37c703d9e59329d993ca"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/patient-clinical-workspace/wire.mjs",
      "sha256": "bdd9a34577aeaff9f42961130ba5184656a6ef14e29eb9cc6bd033c6e2b54443"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/patient-identity-enrollment/crypto.mjs",
      "sha256": "68229d844e977a0d680ba706bcf9a4b4e2554cc4868fd826b9871854e3beca73"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/patient-identity-enrollment/format.mjs",
      "sha256": "2bd94a8937c409d1f0e8e61ebcb84115a7b934c9f951a91061fa53d98f27a5eb"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/patient-identity-enrollment/index.mjs",
      "sha256": "e2e3c2294c6efefc28a59074d622d80fd4fad7adbdfc97856596e0fbaeafacc4"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/patient-identity-enrollment/journal.mjs",
      "sha256": "9b0a7025b0e2f5cf4ab5d3c8c385b26352b1859b8da5fa1ecaee70382886f4aa"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4002da88b355/client/patient-identity-enrollment/protocol.mjs",
      "sha256": "ed4b1c7f8fa5e2a45430ee33490dcecb895753111a39d09dee9aa36dc965b368"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/account-owner/format.mjs",
      "sha256": "954d9bf17b6c220920a458381837db743176ecf1fcd0af0ea6f40bed52ddb1f7"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/account-owner/index.mjs",
      "sha256": "38f755ff8713f0af1868ae5ba1d9744aa9ff4da270272e0b5443ee2f74904820"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/account-owner/journal.mjs",
      "sha256": "8b2361d639b2cafb11c3a5cefa524eb023f03e172cd0d69462ee69e721835694"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/account-owner/protocol.mjs",
      "sha256": "537f701448368f1a4a5aeed84e1cf761edfd935f306477b6af33ae5222abe5d6"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/account-root-registration/format.mjs",
      "sha256": "fc03b0f64b05b5dbf30d42e3275f1bde427ca58ec52904194ded700ac6f756af"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/account-root-registration/index.mjs",
      "sha256": "cce922bdd34962bea36d93e52e1ca079ccf1fad6ae9b397961bf280c49f5cbd3"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/account-root-registration/journal.mjs",
      "sha256": "005c8f07f0806a12fcace69b858f674c6bd08deb6a9e17720a352dd3ff94f563"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/account-root-registration/protocol.mjs",
      "sha256": "2b8a41b2918ccdfd3a342d8db2a667ba39fbe25a1f350904c87f999ec44f0182"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/account-root/codec.mjs",
      "sha256": "15b396505672f7b54ef6811503110076c7795e2499e9ea75ba663f0a13605e85"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/account-root/crypto.mjs",
      "sha256": "5b72ecf4222288baac2ac2e55270ad25455a25973b27980e9e4e86122e952081"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/account-root/index.mjs",
      "sha256": "dbd0f34a1559e887549ead1bfa0008059836317306ee3d5595254b51ca203df8"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/account-root/journal.mjs",
      "sha256": "8f2588b2d88bc2d58088dde76bb6c68982f9fd3d88c7dc78fcdc3a6f000bcee1"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-snapshot/crypto.mjs",
      "sha256": "c250afae9ddff70f4cafe1b3df102e51b1adb45538bfaf0fe1454d03e3b8b876"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-snapshot/format.mjs",
      "sha256": "99d39a7c7c6b5f3586600ba0dafe1e0ab00392987095621e545f440660b088d9"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace-native/adapter.mjs",
      "sha256": "ecaa518187e5760e83a25e39851887dfee9b037661bf1c88a00f58fb4e8e6d90"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace-native/capture.mjs",
      "sha256": "6f758d8185c7fdc5ad3b7d5d6803a3df0632e06ad8c7930e84e00fe55c94f28b"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace-native/conflict-dialog.mjs",
      "sha256": "ad2c07bfb190a97c5edbe035d419ac93fe048f76dd30f7eb179aa9807980f448"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace-native/conflict-service.mjs",
      "sha256": "8f76bbc9960c5efb2f70ed4b5814f736e43b811df665f8d06624969b54c63326"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace-native/index.mjs",
      "sha256": "b122a501a9537253ffebc808b547cb1c7fc953c57fe99b3f5fa122cc9f739b2e"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace-native/legacy-guard.mjs",
      "sha256": "2e0ebd83e349afe997d36eef0dcc6e99d85352962c04df52996526eecf0a5019"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace-native/legacy-plan-workspace.mjs",
      "sha256": "1d7e72d5bc527a6b626523f42e84f7021300fc6e3ff354f2414cdb2f8c3c82c9"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace-native/marker-store.mjs",
      "sha256": "807b2e611bfeaec223f123eacecab411aaca1b16c13e12571ff26ded1c5cf510"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace-native/onboarding.mjs",
      "sha256": "eb365fd399956231d0eda4cfee600b871502b6abcfb19311a8e4efb9afa4a5b1"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace-native/plan-service.mjs",
      "sha256": "e90502a4894ae6a475dee3929ffd09fa849f4081814119cefa2f2fe95a4ab56c"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace-native/portable-plan.mjs",
      "sha256": "7b7ee52858435ddddd01f9e040dfe9c08b905376de4fa6de60a1546d8f337e30"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace-native/runtime.mjs",
      "sha256": "bf5f8a6879830bb8b87c446d13c796701399cd1205c8d9016b479360bbd4c8b5"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace-native/setup-dialog.mjs",
      "sha256": "bb3ff82ffa3caa3db99782efedb77fd7c0c3803af5f21d6bdc43e9d46f1bbf61"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace-recovery/context.mjs",
      "sha256": "8df9a6b170de196ed75efdd7e9170e9b1a0b18f7a2ac1ffabbcda4088a2f8d33"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace-recovery/dialog.mjs",
      "sha256": "7ea504245293cc79d7017e08fabf06e34e146bc329c3016fb4541feb86545b9c"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace-recovery/index.mjs",
      "sha256": "2317ac6f06fb75fd8cfd4e647ecf347176dcd902959b49904db30ff26a583fad"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace-recovery/material.mjs",
      "sha256": "f23e39b77cd71076c4a7e69760c4d7fbe3e0d747f5e308f7418b9d949bf30be4"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace-recovery/package.mjs",
      "sha256": "62745b56352395769c08e17a77dad70f254ca870cddc54bd0476838eadd55ae2"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace-recovery/provider.mjs",
      "sha256": "298639a5093c526c8ee61e169350ff02a0bb9f53cddf9f68cf6f0269ef19e830"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace-source/bootstrap.mjs",
      "sha256": "7b1d79cb012417e8fca95385e6113dec49bfd4fdf81db044b7afb564e25c2d7c"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace-source/codec.mjs",
      "sha256": "a5007f0cbf95dd67fe37f4f163e4119031417b5be5abfcb28fe0db697f497894"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace-source/common.mjs",
      "sha256": "5cfe328bd3547f9b8ebadcbc122bf98413b4e3665362f8171b3f486be036e990"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace-source/index.mjs",
      "sha256": "4d0447050ab2a9bb5f290af8b871a2d14fd16eddc3b79c49c372a57ecf1eb213"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace/authority.mjs",
      "sha256": "31b31ef4215d8f44047cccfa0c173b7d9a5aa47c4544e63b6dcae21b4ddc7245"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace/common.mjs",
      "sha256": "bd992a80068e1a77786c350e5d26d19a3db5861309ca14903059fc84cd8f5d94"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace/context.mjs",
      "sha256": "5a850c82481890e59f9974291ef90db1f361f3789cf96aaa4942458ebb2e21d4"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace/crypto.mjs",
      "sha256": "9b000cfda2bca7a6d0f0e98c95215346474dc20f6049ad3f817269ef54bad41d"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace/index.mjs",
      "sha256": "9d5f0e60a019787b4b353cb63668fd3a68d9266589d4703daac6d870cd9bf1e8"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace/journal.mjs",
      "sha256": "fde3c97979e3ec676f8344604b4730e60e087fbaab8ef4abd1bf281bc734fd4f"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace/protocol.mjs",
      "sha256": "0ff7d02abfbf1fd45dcf914f18c7dc37d671450b2fe5c94d1b1fda1c59d0b7dc"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace/store.mjs",
      "sha256": "f7479294cc39d38afc57f9598097353ee0cf56e8d8ed37c703d9e59329d993ca"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-clinical-workspace/wire.mjs",
      "sha256": "bdd9a34577aeaff9f42961130ba5184656a6ef14e29eb9cc6bd033c6e2b54443"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-identity-enrollment/crypto.mjs",
      "sha256": "68229d844e977a0d680ba706bcf9a4b4e2554cc4868fd826b9871854e3beca73"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-identity-enrollment/format.mjs",
      "sha256": "2bd94a8937c409d1f0e8e61ebcb84115a7b934c9f951a91061fa53d98f27a5eb"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-identity-enrollment/index.mjs",
      "sha256": "e2e3c2294c6efefc28a59074d622d80fd4fad7adbdfc97856596e0fbaeafacc4"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-identity-enrollment/journal.mjs",
      "sha256": "9b0a7025b0e2f5cf4ab5d3c8c385b26352b1859b8da5fa1ecaee70382886f4aa"
    },
    {
      "url": "/runtime/clinical-workspace-v1/4e66d55ea4b2/client/patient-identity-enrollment/protocol.mjs",
      "sha256": "ed4b1c7f8fa5e2a45430ee33490dcecb895753111a39d09dee9aa36dc965b368"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/account-owner/format.mjs",
      "sha256": "954d9bf17b6c220920a458381837db743176ecf1fcd0af0ea6f40bed52ddb1f7"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/account-owner/index.mjs",
      "sha256": "38f755ff8713f0af1868ae5ba1d9744aa9ff4da270272e0b5443ee2f74904820"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/account-owner/journal.mjs",
      "sha256": "8b2361d639b2cafb11c3a5cefa524eb023f03e172cd0d69462ee69e721835694"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/account-owner/protocol.mjs",
      "sha256": "537f701448368f1a4a5aeed84e1cf761edfd935f306477b6af33ae5222abe5d6"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/account-root-registration/format.mjs",
      "sha256": "fc03b0f64b05b5dbf30d42e3275f1bde427ca58ec52904194ded700ac6f756af"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/account-root-registration/index.mjs",
      "sha256": "cce922bdd34962bea36d93e52e1ca079ccf1fad6ae9b397961bf280c49f5cbd3"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/account-root-registration/journal.mjs",
      "sha256": "005c8f07f0806a12fcace69b858f674c6bd08deb6a9e17720a352dd3ff94f563"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/account-root-registration/protocol.mjs",
      "sha256": "2b8a41b2918ccdfd3a342d8db2a667ba39fbe25a1f350904c87f999ec44f0182"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/account-root/codec.mjs",
      "sha256": "15b396505672f7b54ef6811503110076c7795e2499e9ea75ba663f0a13605e85"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/account-root/crypto.mjs",
      "sha256": "5b72ecf4222288baac2ac2e55270ad25455a25973b27980e9e4e86122e952081"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/account-root/index.mjs",
      "sha256": "dbd0f34a1559e887549ead1bfa0008059836317306ee3d5595254b51ca203df8"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/account-root/journal.mjs",
      "sha256": "8f2588b2d88bc2d58088dde76bb6c68982f9fd3d88c7dc78fcdc3a6f000bcee1"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-snapshot/crypto.mjs",
      "sha256": "c250afae9ddff70f4cafe1b3df102e51b1adb45538bfaf0fe1454d03e3b8b876"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-snapshot/format.mjs",
      "sha256": "99d39a7c7c6b5f3586600ba0dafe1e0ab00392987095621e545f440660b088d9"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace-native/adapter.mjs",
      "sha256": "30bda14da8decfcbdacc77c08316a118f03d34dedf03d584e02bb4f0cbc4d3da"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace-native/capture.mjs",
      "sha256": "a1806863a3b993c3f0cd969c780130de97c0a72bc49349e3aa46800a0119eb23"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace-native/conflict-dialog.mjs",
      "sha256": "ad2c07bfb190a97c5edbe035d419ac93fe048f76dd30f7eb179aa9807980f448"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace-native/conflict-service.mjs",
      "sha256": "8f76bbc9960c5efb2f70ed4b5814f736e43b811df665f8d06624969b54c63326"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace-native/index.mjs",
      "sha256": "b122a501a9537253ffebc808b547cb1c7fc953c57fe99b3f5fa122cc9f739b2e"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace-native/legacy-guard.mjs",
      "sha256": "2e0ebd83e349afe997d36eef0dcc6e99d85352962c04df52996526eecf0a5019"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace-native/legacy-plan-workspace.mjs",
      "sha256": "1d7e72d5bc527a6b626523f42e84f7021300fc6e3ff354f2414cdb2f8c3c82c9"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace-native/marker-store.mjs",
      "sha256": "807b2e611bfeaec223f123eacecab411aaca1b16c13e12571ff26ded1c5cf510"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace-native/onboarding.mjs",
      "sha256": "eb365fd399956231d0eda4cfee600b871502b6abcfb19311a8e4efb9afa4a5b1"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace-native/plan-service.mjs",
      "sha256": "acf7dee4c3cbd62bcf2ecba82656b3ebc11dcec16b0dd56ec97703b8750a06cf"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace-native/portable-plan.mjs",
      "sha256": "7b7ee52858435ddddd01f9e040dfe9c08b905376de4fa6de60a1546d8f337e30"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace-native/runtime.mjs",
      "sha256": "bf5f8a6879830bb8b87c446d13c796701399cd1205c8d9016b479360bbd4c8b5"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace-native/setup-dialog.mjs",
      "sha256": "bb3ff82ffa3caa3db99782efedb77fd7c0c3803af5f21d6bdc43e9d46f1bbf61"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace-recovery/context.mjs",
      "sha256": "8df9a6b170de196ed75efdd7e9170e9b1a0b18f7a2ac1ffabbcda4088a2f8d33"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace-recovery/dialog.mjs",
      "sha256": "7ea504245293cc79d7017e08fabf06e34e146bc329c3016fb4541feb86545b9c"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace-recovery/index.mjs",
      "sha256": "2317ac6f06fb75fd8cfd4e647ecf347176dcd902959b49904db30ff26a583fad"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace-recovery/material.mjs",
      "sha256": "f23e39b77cd71076c4a7e69760c4d7fbe3e0d747f5e308f7418b9d949bf30be4"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace-recovery/package.mjs",
      "sha256": "62745b56352395769c08e17a77dad70f254ca870cddc54bd0476838eadd55ae2"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace-recovery/provider.mjs",
      "sha256": "298639a5093c526c8ee61e169350ff02a0bb9f53cddf9f68cf6f0269ef19e830"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace-source/bootstrap.mjs",
      "sha256": "7b1d79cb012417e8fca95385e6113dec49bfd4fdf81db044b7afb564e25c2d7c"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace-source/codec.mjs",
      "sha256": "df0e4df152e82f457f2b053617b0fee4ea33a70139aabeca32d4c33a3ccc4351"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace-source/common.mjs",
      "sha256": "5cfe328bd3547f9b8ebadcbc122bf98413b4e3665362f8171b3f486be036e990"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace-source/index.mjs",
      "sha256": "4d0447050ab2a9bb5f290af8b871a2d14fd16eddc3b79c49c372a57ecf1eb213"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace/authority.mjs",
      "sha256": "31b31ef4215d8f44047cccfa0c173b7d9a5aa47c4544e63b6dcae21b4ddc7245"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace/common.mjs",
      "sha256": "bd992a80068e1a77786c350e5d26d19a3db5861309ca14903059fc84cd8f5d94"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace/context.mjs",
      "sha256": "5a850c82481890e59f9974291ef90db1f361f3789cf96aaa4942458ebb2e21d4"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace/crypto.mjs",
      "sha256": "9b000cfda2bca7a6d0f0e98c95215346474dc20f6049ad3f817269ef54bad41d"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace/index.mjs",
      "sha256": "9d5f0e60a019787b4b353cb63668fd3a68d9266589d4703daac6d870cd9bf1e8"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace/journal.mjs",
      "sha256": "fde3c97979e3ec676f8344604b4730e60e087fbaab8ef4abd1bf281bc734fd4f"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace/protocol.mjs",
      "sha256": "0ff7d02abfbf1fd45dcf914f18c7dc37d671450b2fe5c94d1b1fda1c59d0b7dc"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace/store.mjs",
      "sha256": "f7479294cc39d38afc57f9598097353ee0cf56e8d8ed37c703d9e59329d993ca"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/patient-clinical-workspace/wire.mjs",
      "sha256": "bdd9a34577aeaff9f42961130ba5184656a6ef14e29eb9cc6bd033c6e2b54443"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/patient-identity-enrollment/crypto.mjs",
      "sha256": "68229d844e977a0d680ba706bcf9a4b4e2554cc4868fd826b9871854e3beca73"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/patient-identity-enrollment/format.mjs",
      "sha256": "2bd94a8937c409d1f0e8e61ebcb84115a7b934c9f951a91061fa53d98f27a5eb"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/patient-identity-enrollment/index.mjs",
      "sha256": "e2e3c2294c6efefc28a59074d622d80fd4fad7adbdfc97856596e0fbaeafacc4"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/patient-identity-enrollment/journal.mjs",
      "sha256": "9b0a7025b0e2f5cf4ab5d3c8c385b26352b1859b8da5fa1ecaee70382886f4aa"
    },
    {
      "url": "/runtime/clinical-workspace-v1/67818dc1656f/client/patient-identity-enrollment/protocol.mjs",
      "sha256": "ed4b1c7f8fa5e2a45430ee33490dcecb895753111a39d09dee9aa36dc965b368"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/account-owner/format.mjs",
      "sha256": "954d9bf17b6c220920a458381837db743176ecf1fcd0af0ea6f40bed52ddb1f7"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/account-owner/index.mjs",
      "sha256": "38f755ff8713f0af1868ae5ba1d9744aa9ff4da270272e0b5443ee2f74904820"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/account-owner/journal.mjs",
      "sha256": "8b2361d639b2cafb11c3a5cefa524eb023f03e172cd0d69462ee69e721835694"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/account-owner/protocol.mjs",
      "sha256": "537f701448368f1a4a5aeed84e1cf761edfd935f306477b6af33ae5222abe5d6"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/account-root-registration/format.mjs",
      "sha256": "fc03b0f64b05b5dbf30d42e3275f1bde427ca58ec52904194ded700ac6f756af"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/account-root-registration/index.mjs",
      "sha256": "cce922bdd34962bea36d93e52e1ca079ccf1fad6ae9b397961bf280c49f5cbd3"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/account-root-registration/journal.mjs",
      "sha256": "005c8f07f0806a12fcace69b858f674c6bd08deb6a9e17720a352dd3ff94f563"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/account-root-registration/protocol.mjs",
      "sha256": "2b8a41b2918ccdfd3a342d8db2a667ba39fbe25a1f350904c87f999ec44f0182"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/account-root/codec.mjs",
      "sha256": "15b396505672f7b54ef6811503110076c7795e2499e9ea75ba663f0a13605e85"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/account-root/crypto.mjs",
      "sha256": "5b72ecf4222288baac2ac2e55270ad25455a25973b27980e9e4e86122e952081"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/account-root/index.mjs",
      "sha256": "dbd0f34a1559e887549ead1bfa0008059836317306ee3d5595254b51ca203df8"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/account-root/journal.mjs",
      "sha256": "8f2588b2d88bc2d58088dde76bb6c68982f9fd3d88c7dc78fcdc3a6f000bcee1"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-snapshot/crypto.mjs",
      "sha256": "c250afae9ddff70f4cafe1b3df102e51b1adb45538bfaf0fe1454d03e3b8b876"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-snapshot/format.mjs",
      "sha256": "99d39a7c7c6b5f3586600ba0dafe1e0ab00392987095621e545f440660b088d9"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace-native/adapter.mjs",
      "sha256": "30bda14da8decfcbdacc77c08316a118f03d34dedf03d584e02bb4f0cbc4d3da"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace-native/capture.mjs",
      "sha256": "a1806863a3b993c3f0cd969c780130de97c0a72bc49349e3aa46800a0119eb23"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace-native/conflict-dialog.mjs",
      "sha256": "ad2c07bfb190a97c5edbe035d419ac93fe048f76dd30f7eb179aa9807980f448"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace-native/conflict-service.mjs",
      "sha256": "8f76bbc9960c5efb2f70ed4b5814f736e43b811df665f8d06624969b54c63326"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace-native/index.mjs",
      "sha256": "b122a501a9537253ffebc808b547cb1c7fc953c57fe99b3f5fa122cc9f739b2e"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace-native/legacy-guard.mjs",
      "sha256": "2e0ebd83e349afe997d36eef0dcc6e99d85352962c04df52996526eecf0a5019"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace-native/legacy-plan-workspace.mjs",
      "sha256": "1d7e72d5bc527a6b626523f42e84f7021300fc6e3ff354f2414cdb2f8c3c82c9"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace-native/marker-store.mjs",
      "sha256": "807b2e611bfeaec223f123eacecab411aaca1b16c13e12571ff26ded1c5cf510"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace-native/onboarding.mjs",
      "sha256": "eb365fd399956231d0eda4cfee600b871502b6abcfb19311a8e4efb9afa4a5b1"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace-native/plan-service.mjs",
      "sha256": "acf7dee4c3cbd62bcf2ecba82656b3ebc11dcec16b0dd56ec97703b8750a06cf"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace-native/portable-plan.mjs",
      "sha256": "7b7ee52858435ddddd01f9e040dfe9c08b905376de4fa6de60a1546d8f337e30"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace-native/runtime.mjs",
      "sha256": "bf5f8a6879830bb8b87c446d13c796701399cd1205c8d9016b479360bbd4c8b5"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace-native/setup-dialog.mjs",
      "sha256": "bb3ff82ffa3caa3db99782efedb77fd7c0c3803af5f21d6bdc43e9d46f1bbf61"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace-recovery/context.mjs",
      "sha256": "8df9a6b170de196ed75efdd7e9170e9b1a0b18f7a2ac1ffabbcda4088a2f8d33"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace-recovery/dialog.mjs",
      "sha256": "7ea504245293cc79d7017e08fabf06e34e146bc329c3016fb4541feb86545b9c"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace-recovery/index.mjs",
      "sha256": "2317ac6f06fb75fd8cfd4e647ecf347176dcd902959b49904db30ff26a583fad"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace-recovery/material.mjs",
      "sha256": "f23e39b77cd71076c4a7e69760c4d7fbe3e0d747f5e308f7418b9d949bf30be4"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace-recovery/package.mjs",
      "sha256": "62745b56352395769c08e17a77dad70f254ca870cddc54bd0476838eadd55ae2"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace-recovery/provider.mjs",
      "sha256": "298639a5093c526c8ee61e169350ff02a0bb9f53cddf9f68cf6f0269ef19e830"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace-source/bootstrap.mjs",
      "sha256": "7b1d79cb012417e8fca95385e6113dec49bfd4fdf81db044b7afb564e25c2d7c"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace-source/codec.mjs",
      "sha256": "55175661e0212d0b54c0b67175728b55fb28eebac669b6f473de8e0b903d04e4"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace-source/common.mjs",
      "sha256": "5cfe328bd3547f9b8ebadcbc122bf98413b4e3665362f8171b3f486be036e990"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace-source/index.mjs",
      "sha256": "4d0447050ab2a9bb5f290af8b871a2d14fd16eddc3b79c49c372a57ecf1eb213"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace/authority.mjs",
      "sha256": "31b31ef4215d8f44047cccfa0c173b7d9a5aa47c4544e63b6dcae21b4ddc7245"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace/common.mjs",
      "sha256": "bd992a80068e1a77786c350e5d26d19a3db5861309ca14903059fc84cd8f5d94"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace/context.mjs",
      "sha256": "5a850c82481890e59f9974291ef90db1f361f3789cf96aaa4942458ebb2e21d4"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace/crypto.mjs",
      "sha256": "9b000cfda2bca7a6d0f0e98c95215346474dc20f6049ad3f817269ef54bad41d"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace/index.mjs",
      "sha256": "9d5f0e60a019787b4b353cb63668fd3a68d9266589d4703daac6d870cd9bf1e8"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace/journal.mjs",
      "sha256": "fde3c97979e3ec676f8344604b4730e60e087fbaab8ef4abd1bf281bc734fd4f"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace/protocol.mjs",
      "sha256": "0ff7d02abfbf1fd45dcf914f18c7dc37d671450b2fe5c94d1b1fda1c59d0b7dc"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace/store.mjs",
      "sha256": "f7479294cc39d38afc57f9598097353ee0cf56e8d8ed37c703d9e59329d993ca"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/patient-clinical-workspace/wire.mjs",
      "sha256": "bdd9a34577aeaff9f42961130ba5184656a6ef14e29eb9cc6bd033c6e2b54443"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/patient-identity-enrollment/crypto.mjs",
      "sha256": "68229d844e977a0d680ba706bcf9a4b4e2554cc4868fd826b9871854e3beca73"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/patient-identity-enrollment/format.mjs",
      "sha256": "2bd94a8937c409d1f0e8e61ebcb84115a7b934c9f951a91061fa53d98f27a5eb"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/patient-identity-enrollment/index.mjs",
      "sha256": "e2e3c2294c6efefc28a59074d622d80fd4fad7adbdfc97856596e0fbaeafacc4"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/patient-identity-enrollment/journal.mjs",
      "sha256": "9b0a7025b0e2f5cf4ab5d3c8c385b26352b1859b8da5fa1ecaee70382886f4aa"
    },
    {
      "url": "/runtime/clinical-workspace-v1/e410c8725541/client/patient-identity-enrollment/protocol.mjs",
      "sha256": "ed4b1c7f8fa5e2a45430ee33490dcecb895753111a39d09dee9aa36dc965b368"
    }
  ]
});
// END CLINICAL WORKSPACE PACK CONFIG

// BEGIN VISIT UI PACK CONFIG
const VISIT_UI_PRECACHE_PACK = Object.freeze({
  "url": "/runtime/visit-ui-precache/precache-9673db1b0c61.json",
  "sha256": "9673db1b0c6177c435aab8fc9e1e9bbf743f80c221d8686ad44aef98a9c6ac68",
  "files": [
    {
      "url": "/inter-font.css?v=1",
      "sha256": "efb033c80f6d962e4b82b9b651a43962710c4f91c2302b0e89a2b61108a96b60"
    },
    {
      "url": "/vilda_ui_intents.js?v=9",
      "sha256": "3cfed2de75bc1993c043205795175f348bfe0b13cdb1cf2fe8102cee8ced3b49"
    },
    {
      "url": "/vilda_przerwana_praca.js?v=1",
      "sha256": "09f565582c5d3a70d285e39cfc74a6a214a50858d741cfafcf4266bbecaf693a"
    },
    {
      "url": "/vilda_visit_context.js?v=7",
      "sha256": "b758a72df661a4faa30ea07f80dc199c96caac347c1913bddfe4eb3fe719be68"
    },
    {
      "url": "/vilda_visit_history_ui.js?v=5",
      "sha256": "2966a6e603db04336da6035f94a6e0ee9579d8f7533677aa19a19f192fa4571b"
    },
    {
      "url": "/vilda_visit_history_ui.css?v=1",
      "sha256": "97ee23baf0a0f1e35ab2aa2cdbce998a7633a916e08b09d96e6fa5810e67d3f8"
    },
    {
      "url": "/vilda_docpro_visit_guard.js?v=11",
      "sha256": "df7906fcb0f4d2915ad897abc4824e8be7aa3dd199da35ac1540e5457c94f5dd"
    },
    {
      "url": "/vilda_skok_docpro.js?v=2",
      "sha256": "17c09caf370bad18f97507e5198e97c47566f223a31a7bec9f21f324fb9e8e33"
    },
    {
      "url": "/vilda_otylosc_leki_dane.js?v=1",
      "sha256": "6086e45a97de141b880ec818176f45fdfaea188a41e76576dcebaf71d5806a18"
    },
    {
      "url": "/vilda_otylosc_karta_ui.js?v=3",
      "sha256": "ee8289d647f75b1cf05adc28cde66eecca0ac230bb8c925af1793a91559807a4"
    },
    {
      "url": "/vilda_otylosc_wpisy.js?v=1",
      "sha256": "bc9a54c59d5f3222be908ed48f73f441ca9075c98691d88de1f649eb3be696ef"
    },
    {
      "url": "/vilda_home_workspace.js?v=18",
      "sha256": "8eaf2bbd28a537b46b402c5bc3d4ebd4752f7de7eee45ccbd19c1e8bdab10a9e"
    },
    {
      "url": "/vilda_home_workspace.css?v=13",
      "sha256": "f8ef4b6c108664328aa964134e6dc437a3273bc61826de8c54e36ee981a24585"
    },
    {
      "url": "/vilda_home_perinatal.js?v=4",
      "sha256": "b4abf58df35d0699b531696178e42f49f55274541af405bfc00ddd8aa31a0624"
    },
    {
      "url": "/vilda_sga_birth_results.css?v=1",
      "sha256": "c89848f95e87bf79fc0ed79652cdd08c63b587facbb3e03756651d940b649d6f"
    },
    {
      "url": "/vilda_patient_sga_ui.css?v=1",
      "sha256": "6c52060e02ab5d263d954ba6ef2664a818fe7bc4267b91be5dc52ccf19919fce"
    },
    {
      "url": "/vilda_home_growth.js?v=23",
      "sha256": "8046ea76a066b35fbc0a235dae8f037f2574d967c23921f60ddbca10a042c02f"
    },
    {
      "url": "/vilda_home_growth_views.js?v=9",
      "sha256": "fab900528c6ea32b1107a18cb44ec87427174af8e031eed878c356c78c908971"
    },
    {
      "url": "/vilda_home_growth_views.css?v=18",
      "sha256": "2347e7f5ca73b181eae7acaeb6246d9c6e55673b4132dca33729c78dd106eb0b"
    },
    {
      "url": "/vilda_home_growth_charts.js?v=6",
      "sha256": "0457eaceff133a70d71c3c455c8b0bed4dd3f58df7063ab630a3a39fec700b37"
    },
    {
      "url": "/vilda_home_tools.css?v=7",
      "sha256": "b78644994c89cc9dca102b43ef1cc5b9ccd98ae26190e1b46c0893200d504f66"
    },
    {
      "url": "/vilda_home_tools.js?v=12",
      "sha256": "71acac2ea2f557f21a9f4e91eff79ce7e7f4adac05c01418db1d9710667d0d73"
    },
    {
      "url": "/vilda_home_tools_vitals.js?v=3",
      "sha256": "9560da8fe3130089914cc7cff33b03e5a48893b95938cf439ebe863c01a36cb1"
    },
    {
      "url": "/vilda_home_tools_anthropometry.js?v=3",
      "sha256": "b56670ddaf64d4d9b412f6b6bac3aa6d7d8072c3f6826697b1dfd866a4cd5156"
    },
    {
      "url": "/vilda_home_tools_nutrition.js?v=2",
      "sha256": "3559b77cf58a60195485e4f8e572e35a45cf92b67686a0a07f7da73c1adf48e2"
    },
    {
      "url": "/vilda_home_tools_intake.js?v=9",
      "sha256": "17149156e6dc761d03702aafc88fda669a7cac2c8fce40a3381c4febbd8deb72"
    },
    {
      "url": "/vilda_home_diet.js?v=11",
      "sha256": "572f9b4e897ed7eb13a6eda81aa48b869c105082bd21abd3b6e20fed5e84d759"
    },
    {
      "url": "/vilda_home_diet_bmi.css?v=1",
      "sha256": "b0e200f45ae28d4bf016b2e8a1d3de3a58b3d0f6da5b6beea6c88297c0b6af33"
    },
    {
      "url": "/vilda_home_diet.css?v=6",
      "sha256": "dcee5eaec6431d25e1e33c74c6ab3c7d5249b43183f2313510ce45ee9dc3921d"
    },
    {
      "url": "/vilda_home_dialog_history.js?v=3",
      "sha256": "41c02ef426b096e82e893a31845afbe2f35f083bc348966723fd572151da7806"
    },
    {
      "url": "/vilda_home_patient_data.js?v=4",
      "sha256": "3c9fd01e39a396b42ac41874d3f30855139c1d1837a221d3571f9975b57556e4"
    },
    {
      "url": "/vilda_home_patient_note_host.js?v=3",
      "sha256": "36e9b386a94da66b1f1b1b97d72e687d14326fd07f8495b35d3dd5796f95c6d6"
    },
    {
      "url": "/vilda_home_patient_note_host.css?v=1",
      "sha256": "0280464c2496960fc20568b398fd0bb3f2dd7d57429cd70e6aa9452cab97b56b"
    },
    {
      "url": "/vilda_home_patient.js?v=17",
      "sha256": "8ea8c7e4e3e1fa89e82ff3dc8b802a2e21c53e841e380ed5bf070d59ecefbe10"
    },
    {
      "url": "/vilda_home_patient.css?v=2",
      "sha256": "4d53f179f8ae5629b88b21f4682b768881ee395a69b295777ad37d0e3f398a36"
    },
    {
      "url": "/vilda_home_patient_native.js?v=36",
      "sha256": "770c4503a68abed0082112f24b70472bb5b0f44d38f5db1a320b70c04d0dac47"
    },
    {
      "url": "/vilda_home_patient_native.css?v=16",
      "sha256": "297494d0e6e61ecde548a36cf8d1d449ca28089432147f40c2bb8989d7151a16"
    },
    {
      "url": "/vilda_patient_treatment_ui.js?v=49",
      "sha256": "c7045bc3420737f353116174a36285b9f5cd6d18965975ca99094139565388df"
    },
    {
      "url": "/vilda_patient_treatment_ui.css?v=28",
      "sha256": "5fc0be67e8e81c136bf217c4877515f5a4f5e3cf0d3911b61dac7f8066a83e0f"
    },
    {
      "url": "/vilda_gh_punkty_karta.js?v=29",
      "sha256": "616c92ebc7b7f15910e0135732f561bc4d4b1a1092a2db9b6cffe805316dd653"
    },
    {
      "url": "/vilda_gh_wydanie.js?v=1",
      "sha256": "2570e0c005d02c147ec39f37de69ea7052502167fea1565bca7b0b4e80ece029"
    },
    {
      "url": "/vilda_gh_wydanie_karta.js?v=5",
      "sha256": "7ef63b061da048ccc06ac412c87081fcf4206e86abbc571011b1dcb044f750e8"
    },
    {
      "url": "/vilda_gh_kalkulator.js?v=1",
      "sha256": "3af69c8c8708eef9ceba62eb9c84f118bbefe63750bcb401959f4772b60bc8c2"
    },
    {
      "url": "/vilda_gh_kalkulator.css?v=2",
      "sha256": "96f763d375e146fd2d2025a8e5ce2f1f86216644ba015027d4f35de28634ed09"
    },
    {
      "url": "/vilda_gh_programy_dane.js?v=4",
      "sha256": "56517f7bc51084470e915545ae29ec48b837b2b27bb9dfcd8d95e6ca4abb227f"
    },
    {
      "url": "/vilda_gh_wskazniki.js?v=3",
      "sha256": "49ac043b68857048bca8b31c83e54ae6b0486d58cadce1f4746ab3dbd7075460"
    },
    {
      "url": "/vilda_home_patient_native_note.js?v=4",
      "sha256": "e61ee12d7cb4a9a63f9471a0f153d4060b3ad54848bf0acf34c5ab91e4109bb7"
    },
    {
      "url": "/vilda_icd10_pl_data.js?v=1",
      "sha256": "34d1a50e1b3c3cbf1272b6bff2b240ed640abb5778eb2ec4ffc8695beff8eb50"
    },
    {
      "url": "/vilda_icd10_search.js?v=1",
      "sha256": "cd85613a0f94a64bbae44d75f1d29d42fa73a81d2b0f69886fa2c6069bafe11c"
    },
    {
      "url": "/vilda_icd10_favorites.js?v=1",
      "sha256": "bc1bba099d35e8e8743811f7528beba9be0311ca4436ea1162aacf2df326826a"
    },
    {
      "url": "/vilda_icd10_picker.js?v=3",
      "sha256": "00623cb3e0b1a8d9127353c6d98277993d8f7c5ab5d5165d1b1244cd432b82ee"
    },
    {
      "url": "/vilda_icd10_picker.css?v=5",
      "sha256": "801caf0b7f4436c2021e837714c67ce1fe16b4b97b5dc747555a6eaf9a15b0a4"
    },
    {
      "url": "/vilda_home_reminders.js?v=5",
      "sha256": "bd829c811dfc43f2886ed763049b78c7f463c5e1f3705103a0c61a565dc01d4c"
    },
    {
      "url": "/vilda_home_reminders.css?v=5",
      "sha256": "27c1b3fa3d9d4b63e08d9689e01048d07993833a584f8051c28541d259bee591"
    },
    {
      "url": "/vilda_home_reminders_runtime.js?v=6",
      "sha256": "783fe746d6954ec5fd2fe7a125eadd123a8c0dfd7e4462a15755d888e8c5bd44"
    },
    {
      "url": "/vilda_home_gabinet.css?v=29",
      "sha256": "b6dc16fb00c73738224763efaa256d04c3c7e6f8e8a70a5173e24d5bfb81138c"
    },
    {
      "url": "/vilda_home_gabinet_start.css?v=21",
      "sha256": "52238c81cd0dbac11648d746a90ebe6c1bd35c3d7746a677792681ea8b2a8baf"
    },
    {
      "url": "/vilda_home_gabinet_quick.js?v=1",
      "sha256": "87575cac6078f869b8ed5742c4d3ec4f9969b4bcaec2e1464758d83fa85464db"
    },
    {
      "url": "/vilda_home_gabinet_start.js?v=30",
      "sha256": "e73012ae0f6edc607a6b6a4975cb4b60c19c01b7ff712bdf7848c000e65ba031"
    },
    {
      "url": "/vilda_home_encounter.js?v=47",
      "sha256": "42933d34954efc79190010f0e3b6ab8be2f7f06b5fa99ff2eac507a00ea08626"
    },
    {
      "url": "/vilda_home_gabinet.js?v=67",
      "sha256": "21a6801716ce3da5372c01f1cbf174b6557137646bdc6612ddc569d90aeab370"
    },
    {
      "url": "/vilda_home_visit_scene.css?v=3",
      "sha256": "4a00fe7f49afc7bb238ce848d633493ce86cb5a13ef5be70b2c4d815fad75ed2"
    },
    {
      "url": "/vilda_home_visit_detail.css?v=2",
      "sha256": "d4198efea2b878ba6c31e51c67eed2f9a0b9c4f361970bb34c179c88978512d5"
    },
    {
      "url": "/vilda_home_visit_projection.js?v=4",
      "sha256": "5f56a713e612e6bb5bd0a64fa0cb92d767a8aeb09288d308eca8b4c8b12efb41"
    },
    {
      "url": "/vilda_home_visit_scene.js?v=3",
      "sha256": "7491fdab089ace8791d1aa62093c83ee61a452d4806ea1e7d163e86bd77e09cb"
    },
    {
      "url": "/vilda_home_visit_detail.js?v=8",
      "sha256": "a2998bc9f5c82ce7becdb293f2e863d201b001fad585c34e97475f9c6b56573d"
    },
    {
      "url": "/vilda_home_visit_history.js?v=10",
      "sha256": "f46706ab46d03904013984711edd87bed1f48d390c4bfd84340f2839ba468430"
    },
    {
      "url": "/vilda_home_visit_comparison_model.js?v=5",
      "sha256": "2e8ea1d1d40bcf00da0475fefebd2b8a44723ebb7c3032d46ac469145bb3aebe"
    },
    {
      "url": "/vilda_home_comparison_clinical.js?v=6",
      "sha256": "f3d0bf77dd9cabbbcc33c9f3f13baa8e83c492593408627c65d2583929890c3c"
    },
    {
      "url": "/vilda_home_visit_comparison.js?v=7",
      "sha256": "a4810beca6ce1524dc2287012ef31c8142fe818cfbc262bf49ae13d04322ffe2"
    },
    {
      "url": "/vilda_home_visit_comparison.css?v=6",
      "sha256": "e7524dc0cce13752b1e4a00d4db57d5d0ea2bfdb5a4b0e9df663d124d7e68a48"
    },
    {
      "url": "/vilda_patient_record_crypto.js?v=1",
      "sha256": "41ff3b1035cd9a58fab3b26d95292c9cef192b6483dc9740fad81b3b161e87d4"
    },
    {
      "url": "/vilda_patient_record_history.js?v=1",
      "sha256": "1718be726e3b40a677e3fe4c5cce751b45b0577b8d67d91fc4f936c84ec7c5f4"
    },
    {
      "url": "/vilda_sync_epoch.js?v=4",
      "sha256": "f1e103ad772141a98592bf392ad7f8dc0c35619147e9de0089f13c87bd31179a"
    },
    {
      "url": "/vilda_epoch_sync.js?v=6",
      "sha256": "f8e8894621b4a099ac2bbb88633bf50f175262a4b7913bacc38adaca3217c5d1"
    },
    {
      "url": "/vilda_spreadsheet_export.js?v=1",
      "sha256": "0690d30c162647b12fe83a5aafb08c70232c1e27b499ee1694165632197bdbeb"
    },
    {
      "url": "/vilda_clear_recovery.js?v=2",
      "sha256": "12708123a85458ac8b2b9b3fbe4095534e9ddbef765fef5d5fb65ad903c0e113"
    },
    {
      "url": "/vilda_wejscie.js?v=4",
      "sha256": "818b99de14fbefe7fcd6da5d4bebc82d9ca34fde62600b64271a357a447aeee2"
    },
    {
      "url": "/vilda_wejscie.css?v=4",
      "sha256": "5be3fd7b113f87c12a6184ba3f276491df30cf1e66c7d6b71998c8526fc70298"
    },
    {
      "url": "/inline_o_aplikacji_00.css?v=2",
      "sha256": "9d4421eec0a9e066b1a1a80936ac72dfb9d22995762639e3c2d93c1381044f48"
    },
    {
      "url": "/o-aplikacji.js?v=1",
      "sha256": "3273e0b9a00d5f889f947c23d67edf63eff331717a43ca533882096eea1d5e09"
    },
    {
      "url": "/inline_kontakt_00.css?v=2",
      "sha256": "dbc842a275e89c8aecee13b87622d178c9c64c25d38945739d0498cdb446bc52"
    },
    {
      "url": "/kontakt.js?v=1",
      "sha256": "04dd7d28e2d3af8b5e15b13aa596236202aa139c313ecceda0bb1f16c809812d"
    }
  ]
});
// END VISIT UI PACK CONFIG

const FRESH_STATIC_ALIAS_PATHS = new Set([
  '/obesity_therapy.js',
  '/obesity_therapy_monitor.js',
  '/edu-video-ui.css',
  '/style.css',
  '/vilda_chrome.css',
  '/vilda_auth_ui.css',
  '/ios26-v2.css',
  '/vilda_shell.css',
  '/vilda_vault.js',
  '/vilda_chrome.js',
  '/vilda_logger.js',
  '/vilda_html.js',
  '/vilda_init.js',
  '/vilda_app_helpers.js',
  '/vilda_frame_sync.js',
  '/vilda_crypto.js',
  '/vilda_persistence_adapter.js',
  '/vilda_crypto_strength_explainer.js',
  '/vilda_deps.js',
  '/vilda_update_hooks.js',
  '/ios26-ui.js',
  '/vilda_shell.js',
  '/vilda_persist_runtime.js',
  '/vilda_name_fix.js',
  '/vilda_file_export.js',
  '/vilda_pro_ui.js',
  '/vilda_centile_chart_header.js',
  '/vilda_update_prep.js',
  '/vilda_save_status_indicator.js',
  '/vilda_module_monitor_badges.js',
  '/reposition.js',
  '/vilda_estimated_intake_dom_mount.js',
  '/vilda_estimated_intake_runtime.js',
  '/vilda_estimated_intake_ui.js',
  '/vilda_macro_practice.js',
  '/vilda_activity_burn.js',
  '/vilda_food_summary.js',
  '/vilda_diet_plan_ui.js',
  '/vilda_bmi_journey.js',
  '/vilda_centile_landscape.js',
  '/vilda_summary_cards.js',
  '/vilda_professional_module.js',
  '/vilda_gh_therapy_resource_audit.js',
  '/vilda_patient_report.js',
  '/vilda_growth_card_c.js',
  '/vilda_data_import_export.js',
  '/vilda_advanced_growth.js',
  '/vilda_estimated_intake.js',
  '/vilda_pro_access.js',
  '/vilda_centile_charts.js',
  '/vilda_dob_age.js',
  '/vilda_auth_ui.js',
  '/sga_birth_module.js',
  '/docpro_state_persist.js',
  '/vilda_khamis_roche.js',
  '/vilda_food_data.js',
  '/vilda_growth_reference_data.js',
  '/vilda_ree_rownania_data.js',
  '/vilda_estimated_intake_input_model.js',
  '/lab_units_data.js',
  '/userData.js',
  '/vitalSigns.js',
  '/ds_lms.js',
  '/reinehr_cdgp_data.js',
  '/vilda_centile_interpolation.js',
  '/adult_vitals.js',
  '/bp_module.js',
  '/nutrition_norms.js',
  '/nutrition_micros.js',
  '/vilda_diet_recommendations.js',
  '/vilda_anorexia_risk.js',
  '/advanced_growth_kowd.js',
  '/circumference_module.js',
  '/wfh_module.js',
  '/respiratory_module.js',
  '/gh_therapy_segments.js',
  '/obesity_response_criteria.js',
  '/vilda_down_syndrome.js',
  '/flu_therapy.js',
  '/bisphos_therapy.js',
  '/bisphos_therapy_monitor.js',
  '/lab_unit_converter.js',
  '/app.js',
  '/custom-fixes.js',
  '/antibiotic_therapy.js',
  '/gh_igf_therapy.js',
  '/gh_therapy_monitor.js',
  '/hypertension_therapy.js',
  '/thyroid_cancer_kids.js',
  // LAB-PAKIETY PR1: nowy vilda_lab_packages.js dodaje jedno żądanie instalacji; para aliasów
  // /cukrzyca.js i /cukrzyca.js?v=N dzieli świeżą odpowiedź, więc budżet żądań zostaje bez zmian.
  '/cukrzyca.js',
]);

// Original module URLs and exact UTF-8 bodies remain the cache entries.
// Verify every member before allowing any of this pack into the new shell.
function createClinicalWorkspacePrecacheState(config = CLINICAL_WORKSPACE_PRECACHE_PACK, previousShellCaches = []) {
  const expected = new Map(config.files.map(file => [file.url, file.sha256]));
  if (!expected.size || expected.size !== config.files.length
    || !/^[a-f0-9]{64}$/.test(config.sha256)
    || config.files.some(file => !INSTALL_CORE_URLS.includes(file.url)
      || !/^\/runtime\/clinical-workspace-v1\/[a-f0-9]{12}\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.mjs$/.test(file.url)
      || !/^[a-f0-9]{64}$/.test(file.sha256))) {
    throw new Error('Invalid clinical workspace precache configuration');
  }
  return createVerifiedPrecachePackState(config, expected, () => 'text/javascript; charset=utf-8', previousShellCaches, 2);
}

function createVisitUIPrecacheState(config = VISIT_UI_PRECACHE_PACK, previousShellCaches = []) {
  const types = new Map([
    ['/inter-font.css', 'text/css; charset=utf-8'],
    ['/inline_o_aplikacji_00.css', 'text/css; charset=utf-8'],
    ['/o-aplikacji.js', 'text/javascript; charset=utf-8'],
    ['/inline_kontakt_00.css', 'text/css; charset=utf-8'],
    ['/kontakt.js', 'text/javascript; charset=utf-8'],
    ['/vilda_ui_intents.js', 'text/javascript; charset=utf-8'],
    ['/vilda_przerwana_praca.js', 'text/javascript; charset=utf-8'],
    ['/vilda_clear_recovery.js', 'text/javascript; charset=utf-8'],
    ['/vilda_wejscie.js', 'text/javascript; charset=utf-8'],
    ['/vilda_wejscie.css', 'text/css; charset=utf-8'],
    ['/vilda_docpro_visit_guard.js', 'text/javascript; charset=utf-8'],
    ['/vilda_skok_docpro.js', 'text/javascript; charset=utf-8'],
    ['/vilda_otylosc_leki_dane.js', 'text/javascript; charset=utf-8'],
    ['/vilda_otylosc_karta_ui.js', 'text/javascript; charset=utf-8'],
    ['/vilda_otylosc_wpisy.js', 'text/javascript; charset=utf-8'],
    ['/vilda_visit_context.js', 'text/javascript; charset=utf-8'],
    ['/vilda_visit_history_ui.js', 'text/javascript; charset=utf-8'],
    ['/vilda_visit_history_ui.css', 'text/css; charset=utf-8'],
    ['/vilda_home_workspace.js', 'text/javascript; charset=utf-8'],
    ['/vilda_home_workspace.css', 'text/css; charset=utf-8'],
    ['/vilda_home_perinatal.js', 'text/javascript; charset=utf-8'],
    ['/vilda_home_growth.js', 'text/javascript; charset=utf-8'],
    ['/vilda_home_growth_views.js', 'text/javascript; charset=utf-8'],
    ['/vilda_home_growth_views.css', 'text/css; charset=utf-8'],
    ['/vilda_home_growth_charts.js', 'text/javascript; charset=utf-8'],
    ['/vilda_home_tools.css', 'text/css; charset=utf-8'],
    ['/vilda_home_tools.js', 'text/javascript; charset=utf-8'],
    ['/vilda_home_tools_vitals.js', 'text/javascript; charset=utf-8'],
    ['/vilda_home_tools_anthropometry.js', 'text/javascript; charset=utf-8'],
    ['/vilda_home_tools_nutrition.js', 'text/javascript; charset=utf-8'],
    ['/vilda_home_tools_intake.js', 'text/javascript; charset=utf-8'],
    ['/vilda_home_diet.js', 'text/javascript; charset=utf-8'],
    ['/vilda_home_diet_bmi.css', 'text/css; charset=utf-8'],
    ['/vilda_home_diet.css', 'text/css; charset=utf-8'],
    ['/vilda_sga_birth_results.css', 'text/css; charset=utf-8'],
    ['/vilda_patient_sga_ui.css', 'text/css; charset=utf-8'],
    ['/vilda_home_dialog_history.js', 'text/javascript; charset=utf-8'],
    ['/vilda_home_patient_data.js', 'text/javascript; charset=utf-8'],
    ['/vilda_home_patient_note_host.js', 'text/javascript; charset=utf-8'],
    ['/vilda_home_patient_note_host.css', 'text/css; charset=utf-8'],
    ['/vilda_home_patient.js', 'text/javascript; charset=utf-8'],
    ['/vilda_home_patient.css', 'text/css; charset=utf-8'],
    ['/vilda_home_patient_native.js', 'text/javascript; charset=utf-8'],
    ['/vilda_home_patient_native.css', 'text/css; charset=utf-8'],
    ['/vilda_patient_treatment_ui.js', 'text/javascript; charset=utf-8'],
    ['/vilda_patient_treatment_ui.css', 'text/css; charset=utf-8'],
    ['/vilda_gh_punkty_karta.js', 'text/javascript; charset=utf-8'],
    ['/vilda_gh_wydanie.js', 'text/javascript; charset=utf-8'],
    ['/vilda_gh_wydanie_karta.js', 'text/javascript; charset=utf-8'],
    ['/vilda_gh_kalkulator.js', 'text/javascript; charset=utf-8'],
    ['/vilda_gh_kalkulator.css', 'text/css; charset=utf-8'],
    ['/vilda_gh_programy_dane.js', 'text/javascript; charset=utf-8'],
    ['/vilda_gh_wskazniki.js', 'text/javascript; charset=utf-8'],
    ['/vilda_home_patient_native_note.js', 'text/javascript; charset=utf-8'],
    ['/vilda_icd10_pl_data.js', 'text/javascript; charset=utf-8'],
    ['/vilda_icd10_search.js', 'text/javascript; charset=utf-8'],
    ['/vilda_icd10_favorites.js', 'text/javascript; charset=utf-8'],
    ['/vilda_icd10_picker.js', 'text/javascript; charset=utf-8'],
    ['/vilda_icd10_picker.css', 'text/css; charset=utf-8'],
    ['/vilda_home_reminders.js', 'text/javascript; charset=utf-8'],
    ['/vilda_home_reminders.css', 'text/css; charset=utf-8'],
    ['/vilda_home_reminders_runtime.js', 'text/javascript; charset=utf-8'],
    ['/vilda_home_gabinet.css', 'text/css; charset=utf-8'],
    ['/vilda_home_gabinet_start.css', 'text/css; charset=utf-8'],
    ['/vilda_home_gabinet_quick.js', 'text/javascript; charset=utf-8'],
    ['/vilda_home_gabinet_start.js', 'text/javascript; charset=utf-8'],
    ['/vilda_home_encounter.js', 'text/javascript; charset=utf-8'],
    ['/vilda_home_gabinet.js', 'text/javascript; charset=utf-8'],
    ['/vilda_home_visit_scene.css', 'text/css; charset=utf-8'],
    ['/vilda_home_visit_detail.css', 'text/css; charset=utf-8'],
    ['/vilda_home_visit_projection.js', 'text/javascript; charset=utf-8'],
    ['/vilda_home_visit_scene.js', 'text/javascript; charset=utf-8'],
    ['/vilda_home_visit_detail.js', 'text/javascript; charset=utf-8'],
    ['/vilda_home_visit_history.js', 'text/javascript; charset=utf-8'],
    ['/vilda_home_visit_comparison_model.js', 'text/javascript; charset=utf-8'],
    ['/vilda_home_comparison_clinical.js', 'text/javascript; charset=utf-8'],
    ['/vilda_home_visit_comparison.js', 'text/javascript; charset=utf-8'],
    ['/vilda_home_visit_comparison.css', 'text/css; charset=utf-8'],
    ['/vilda_patient_record_crypto.js', 'text/javascript; charset=utf-8'],
    ['/vilda_patient_record_history.js', 'text/javascript; charset=utf-8'],
    ['/vilda_sync_epoch.js', 'text/javascript; charset=utf-8'],
    ['/vilda_epoch_sync.js', 'text/javascript; charset=utf-8'],
    ['/vilda_spreadsheet_export.js', 'text/javascript; charset=utf-8'],
  ]);
  if (!config || !Array.isArray(config.files) || config.files.length !== types.size
    || !/^[a-f0-9]{64}$/.test(config.sha256)
    || config.url !== '/runtime/visit-ui-precache/precache-' + config.sha256.slice(0, 12) + '.json') {
    throw new Error('Invalid visit UI precache configuration');
  }
  const expected = new Map(), seen = new Set();
  for (const file of config.files) {
    const match = /^([^?]+)\?v=([1-9][0-9]*)$/.exec(file.url);
    if (Object.keys(file).length !== 2 || !match || !types.has(match[1]) || seen.has(match[1])
      || !INSTALL_CORE_URLS.includes(file.url) || !/^[a-f0-9]{64}$/.test(file.sha256)) {
      throw new Error('Unexpected visit UI precache resource');
    }
    seen.add(match[1]); expected.set(file.url, file.sha256);
  }
  return createVerifiedPrecachePackState(config, expected, url => types.get(url.split('?')[0]), previousShellCaches);
}

const VERIFIED_PACK_CACHE_BATCH = 8;
const VERIFIED_PACK_MAX_INDIVIDUAL_FETCHES = 3;

// Both callers validate their own fixed resource allowlist before using this
// shared transport. Every source must match the pinned bytes and MIME.
function createVerifiedPrecachePackState(config, expected, contentTypeFor, previousShellCaches, schemaVersion = 1) {
  const digest = async bytes => Array.from(new Uint8Array(await self.crypto.subtle.digest('SHA-256', bytes)))
    .map(byte => byte.toString(16).padStart(2, '0')).join('');
  const exactKeys = (value, keys) => value !== null && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
  const canVerify = response => response?.status === 200 && response.type !== 'opaque' && !response.redirected;
  const fetchVerifiedSource = url => fetch(new Request(scopeHref(url), { cache: 'reload', redirect: 'error' }));
  async function verifiedMember(response, sha256) {
    if (!canVerify(response)) return null;
    const bytes = await response.arrayBuffer();
    return await digest(bytes) === sha256 ? bytes : null;
  }
  async function previousMember({ url, sha256 }) {
    const cacheKey = getShellCacheKeyFromStaticUrl(url);
    for (const previous of previousShellCaches) {
      try {
        const bytes = await verifiedMember(await previous.match(cacheKey), sha256);
        if (bytes) return bytes;
      } catch (_) {
        // An unavailable or unreadable cache entry can be recovered from the network.
      }
    }
    return null;
  }
  async function loadFromPreviousShells() {
    const files = new Map(), missing = [];
    for (let offset = 0; offset < config.files.length; offset += VERIFIED_PACK_CACHE_BATCH) {
      const batch = config.files.slice(offset, offset + VERIFIED_PACK_CACHE_BATCH);
      const sources = await Promise.all(batch.map(previousMember));
      for (let i = 0; i < batch.length; i++) {
        if (sources[i]) files.set(batch[i].url, sources[i]);
        else missing.push(batch[i]);
      }
      if (missing.length > VERIFIED_PACK_MAX_INDIVIDUAL_FETCHES) return null;
    }
    // Keep requests bounded on older releases. A failed sparse update still
    // has the immutable, fully verified archive as its transport.
    for (const { url, sha256 } of missing) {
      try {
        const bytes = await verifiedMember(await fetchVerifiedSource(url), sha256);
        if (!bytes) return null;
        files.set(url, bytes);
      } catch (_) {
        return null;
      }
    }
    return files;
  }
  let verifiedFiles;
  const loadArchive = async () => {
    const response = await fetchVerifiedSource(config.url);
    if (!canVerify(response)) throw new Error('Verified precache pack unavailable');
    const bytes = await response.arrayBuffer();
    if (await digest(bytes) !== config.sha256) throw new Error('Verified precache pack digest mismatch');
    const pack = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    if (!exactKeys(pack, ['schemaVersion', 'files']) || pack.schemaVersion !== schemaVersion
      || !Array.isArray(pack.files) || pack.files.length !== expected.size) {
      throw new Error('Invalid verified precache pack');
    }
    const byDigest = new Map(), files = new Map();
    for (const [index, file] of pack.files.entries()) {
      const pinned = config.files[index];
      if (!exactKeys(file, ['path', 'sha256', 'source']) || file.path !== pinned.url.slice(1)
        || file.sha256 !== pinned.sha256) {
        throw new Error('Unexpected verified precache member');
      }
      let source = byDigest.get(pinned.sha256);
      if (source) {
        if (file.source !== null) throw new Error('Unexpected repeated precache source');
      } else {
        if (typeof file.source !== 'string') throw new Error('Missing verified precache source');
        source = new TextEncoder().encode(file.source);
        if (await digest(source) !== pinned.sha256) throw new Error('Verified precache resource digest mismatch');
        if (schemaVersion === 2) byDigest.set(pinned.sha256, source);
      }
      files.set(pinned.url, source);
    }
    return files;
  };
  const load = async () => {
    const reused = previousShellCaches.length ? await loadFromPreviousShells() : null;
    return reused || loadArchive();
  };
  return {
    has: url => expected.has(url),
    async responseFor(url) {
      if (!expected.has(url)) throw new Error('Unknown verified precache resource');
      // This promise belongs to one install, including failure. A retry starts
      // a fresh resolution; no failed pack falls back to unchecked files.
      if (!verifiedFiles) verifiedFiles = load();
      const source = (await verifiedFiles).get(url);
      return new Response(source, { status: 200, headers: {
        'Content-Type': contentTypeFor(url),
        'Content-Length': String(source.byteLength),
        'X-Content-Type-Options': 'nosniff',
      } });
    },
  };
}

async function fetchAndStorePrecacheUrl(url, { required = false, previousShellCaches = [], freshResponses = null, clinicalWorkspacePack = null, visitUIPack = null } = {}) {
  const cache = await caches.open(SHELL_CACHE);
  const pathname = getPathname(url);
  const cacheKey = DOCUMENT_PATHS.has(pathname)
    ? normalizeNavigationPath(pathname)
    : getShellCacheKeyFromStaticUrl(url);

  const verifiedPack = clinicalWorkspacePack?.has(url) ? clinicalWorkspacePack
    : visitUIPack?.has(url) ? visitUIPack : null;
  if (verifiedPack) {
    if (!cacheKey) throw new Error(`Missing verified precache key: ${url}`);
    await cache.put(cacheKey, await verifiedPack.responseFor(url));
    return;
  }

  // P-SW-PRECACHE: niezmienny wpis ?v= z poprzedniej pamięci powłoki — kopia zamiast pobrania. Aktualizacja pobiera
  // wtedy tylko pliki z nowym ?v=, dokumenty i adresy bez ?v=.
  if (cacheKey && previousShellCaches.length && isImmutableVersionedPrecacheUrl(url)) {
    for (const previous of previousShellCaches) {
      const cached = await previous.match(cacheKey);
      if (cached) {
        await cache.put(cacheKey, cached);
        return;
      }
    }
  }

  // Hosting podaje ten sam plik pod bieżącymi aliasami z jawnej listy zasobów.
  // W obrębie jednej instalacji dzielimy tylko ŚWIEŻĄ odpowiedź sieci, zachowując każdy klucz.
  // Dokładny niezmienny wpis poprzedniej pamięci ma pierwszeństwo i nie zasila tej mapy.
  const sharedFreshResponse = FRESH_STATIC_ALIAS_PATHS.has(pathname) ? freshResponses?.get(pathname) : null;
  if (cacheKey && sharedFreshResponse) {
    await cache.put(cacheKey, sharedFreshResponse.clone());
    return;
  }

  // PWA-SUBPATH: fetch pod realny URL w zasięgu SW; klucz cache zostaje w „/x".
  const request = new Request(scopeHref(url), { cache: 'reload', redirect: 'follow' });
  const response = await fetch(request);
  const safeResponse = DOCUMENT_PATHS.has(cacheKey)
    ? await makeNavigationResponseSafe(response)
    : response;

  if (!cacheKey || !isCacheableResponse(safeResponse)) {
    if (required) {
      throw new Error(`Nie udało się precache'ować wymaganego pliku: ${url}`);
    }
    return;
  }

  // Cache.put zużywa treść odpowiedzi: klon powstaje przed zapisem, ale udostępniamy go dopiero po sukcesie.
  const freshResponse = FRESH_STATIC_ALIAS_PATHS.has(pathname) && freshResponses ? safeResponse.clone() : null;
  await cache.put(cacheKey, safeResponse);
  if (freshResponse) freshResponses.set(pathname, freshResponse);
}

async function installShell() {
  // P-SW-PRECACHE: najpierw miejsce (historia starszych pamięci powłoki do kosza), potem pamięci do kopiowania.
  await pruneHistoryInPreviousShellCaches();
  const previousShellCaches = await openReusablePreviousShellCaches();
  const freshResponses = new Map();
  const clinicalWorkspacePack = createClinicalWorkspacePrecacheState(undefined, previousShellCaches);
  const visitUIPack = createVisitUIPrecacheState(undefined, previousShellCaches);

  // Najpierw minimalny shell – jeśli to się nie uda, nowa wersja SW nie powinna wejść.
  // P-SW-PRECACHE: tylko wpisy bieżące rdzenia (INSTALL_CORE_URLS).
  for (const url of INSTALL_CORE_URLS) {
    await fetchAndStorePrecacheUrl(url, { required: true, previousShellCaches, freshResponses, clinicalWorkspacePack, visitUIPack });
  }

  // Następnie dodatkowe strony i zasoby pobieramy spokojnie, jeden po drugim,
  // żeby nie zapychać łącza użytkownika przy słabym internecie.
  // P-SW-DOCPRO: najpierw dokumenty i wersje bieżące (patrz orderOptionalPrecacheUrls); P-SW-PRECACHE: bez historii.
  for (const url of INSTALL_OPTIONAL_URLS) {
    try {
      await fetchAndStorePrecacheUrl(url, { required: false, previousShellCaches, freshResponses, clinicalWorkspacePack, visitUIPack });
    } catch (_) {
    void _;
  }
  }
}

async function migrateOldRuntimeCaches(keys) {
  const runtimeCache = await caches.open(RUNTIME_CACHE);

  // Remove responses and metadata that must not survive an update, including old font stylesheets.
  for (const request of await runtimeCache.keys()) {
    if (requiresFreshNetwork(request)) {
      await deleteRuntimeCacheEntry(runtimeCache, request);
    } else if (isRuntimeMetadataRequest(request)) {
      // A previous eviction or interrupted write can leave just the derived metadata key.
      const encoded = getPathname(request).slice(RUNTIME_METADATA_CACHE_KEY_PREFIX.length);
      let url;
      try { url = decodeURIComponent(encoded); } catch { continue; }
      if (isSyncHost(url) || isRetiredFontHost(url)) await runtimeCache.delete(request);
    }
  }

  const oldRuntimeKeys = keys.filter((key) =>
    key.startsWith(`${CACHE_PREFIX}-runtime-`) && key !== RUNTIME_CACHE
  );

  for (const oldKey of oldRuntimeKeys) {
    try {
      const oldCache = await caches.open(oldKey);
      const requests = await oldCache.keys();

      for (const request of requests) {
        if (requiresFreshNetwork(request) || isRuntimeMetadataRequest(request)) continue;
        const response = await oldCache.match(request);
        if (response) {
          await runtimeCache.put(request, response);
          await writeRuntimeCacheMetadata(runtimeCache, request, getRuntimeCacheNowMs());
        }
      }
    } catch (_) {
    void _;
  }
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(installShell());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // NAJPIERW przejmij kontrolę nad klientami — dzięki temu controllerchange
      // (i reload po kliknięciu „Aktualizuj”) zaskakuje NATYCHMIAST, bez czekania na
      // czyszczenie cache poniżej. (fix banera aktualizacji 2026-07-22)
      await self.clients.claim();

      const keys = await caches.keys();

      await migrateOldRuntimeCaches(keys);
      await pruneRuntimeCache(await caches.open(RUNTIME_CACHE));

      await Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && !ACTIVE_CACHE_NAMES.has(key))
          .map((key) => caches.delete(key))
      );

      if ('navigationPreload' in self.registration) {
        try {
          await self.registration.navigationPreload.disable();
        } catch (_) {
    void _;
  }
      }
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;

  if (request.method !== 'GET') return;
  if (!isHttpRequest(request)) return;

  // Safari/Chrome workaround dla certain only-if-cached requests.
  if (request.cache === 'only-if-cached' && request.mode !== 'same-origin') return;
  if (shouldBypassCache(request)) {
    const path = normalizeNavigationPath(getPathname(request));
    if (isNavigationRequest(request) && isSameOrigin(request) && (DOCUMENT_PATHS.has(path) || STANDALONE_DOCUMENTS.has(path))) {
      event.respondWith(fetch(request, requiresFreshNetwork(request) ? { cache: 'no-store' } : undefined)
        .then(response => protectDocumentResponse(response, path)));
    } else if (requiresFreshNetwork(request)) event.respondWith(fetch(request, { cache: 'no-store' }));
    return;
  }
  // Cross-origin styles and scripts without a content pin bypass the runtime cache.
  if (!isSameOrigin(request) && !request.integrity &&
      (request.destination === 'script' || request.destination === 'style')) return;
  if (isRuntimeMetadataRequest(request)) return;

  if (isNavigationRequest(request)) {
    event.respondWith(
      (async () => {
        const requestedPath = normalizeNavigationPath(getPathname(request));
        const cachedResponse = await readFromShellCache(request);
        const networkResponsePromise = updateShellFromNetwork(request);

        event.waitUntil(networkResponsePromise.catch(() => undefined));

        if (cachedResponse) return protectDocumentResponse(await homeNavigationResponse(cachedResponse, requestedPath), requestedPath);

        let response;
        try {
          response = await networkResponsePromise;
        } catch (_) {
          response = (await readDocumentFromShell(requestedPath)) || Response.error();
        }
        return protectDocumentResponse(await homeNavigationResponse(response, requestedPath), requestedPath);
      })()
    );
    return;
  }

  const shellCacheKey = getShellCacheKeyFromRequest(request);

  if (shellCacheKey) {
    event.respondWith(
      (async () => {
        const cachedResponse =
          (await readFromShellCache(request)) ||
          (await readFromRuntimeCache(request));

        // P-SW rata 1: wersjonowany zasób z cache jest niezmienny — bez odświeżania w tle.
        if (cachedResponse && isImmutableVersionedRequest(request)) {
          return cachedResponse;
        }

        const networkResponsePromise = updateShellFromNetwork(request);
        event.waitUntil(networkResponsePromise.catch(() => undefined));

        if (cachedResponse) {
          return cachedResponse;
        }

        try {
          return await networkResponsePromise;
        } catch (_) {
          return cachedResponse || Response.error();
        }
      })()
    );
    return;
  }

  event.respondWith(
    (async () => {
      const cachedResponse = await readFromRuntimeCache(request);

      // P-SW rata 1: to samo w runtime cache (TTL i limit wpisów działają jak dotąd).
      if (cachedResponse && isImmutableVersionedRequest(request)) {
        return cachedResponse;
      }

      const networkResponsePromise = updateRuntimeFromNetwork(request);

      event.waitUntil(networkResponsePromise.catch(() => undefined));

      if (cachedResponse) {
        return cachedResponse;
      }

      try {
        return await networkResponsePromise;
      } catch (_) {
        return cachedResponse || Response.error();
      }
    })()
  );
});

// A waiting worker can take over every tab, including standalone pages. Ask each
// app window directly. The shell checks its own panes, including background ones.
// Only the yes/no answer travels between contexts, never a clinical identifier.
async function updateWindows() {
  const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  return clients.filter(client => {
    if (client.frameType === 'nested') return false;
    const url = new URL(client.url);
    if (url.origin !== self.location.origin || !url.pathname.startsWith(SCOPE_PATH)) return false;
    const path = normalizeNavigationPath(unscopePathname(decodeURIComponent(url.pathname)));
    return DOCUMENT_PATHS.has(path) || STANDALONE_DOCUMENTS.has(path);
  });
}

function updateWindowReady(client, timeoutMs) {
  return new Promise(resolve => {
    const channel = new MessageChannel();
    const timeout = setTimeout(() => finish(null), timeoutMs);
    function finish(ready) {
      clearTimeout(timeout);
      channel.port1.close();
      resolve(ready);
    }
    channel.port1.onmessage = event => finish(event.data === true);
    channel.port1.onmessageerror = () => finish(false);
    try {
      client.postMessage({ type: 'VILDA_UPDATE_IDLE' }, [channel.port2]);
    } catch {
      finish(false);
    }
  });
}

// A refusal (false) takes priority over a missed deadline (null). Neither
// authorizes activation. Only a literal true from every window can do that.
async function confirmUpdateWindows(windows, deadline) {
  const timeout = Math.min(1800, deadline - performance.now());
  if (timeout <= 0) return null;
  const ready = await Promise.all(windows.map(client => updateWindowReady(client, timeout)));
  if (ready.includes(false)) return false;
  return ready.every(answer => answer === true) && performance.now() < deadline ? true : null;
}

async function remainingUpdateWindows(previous) {
  const ids = new Set(previous.map(client => client.id));
  const current = await updateWindows();
  return current.some(client => !ids.has(client.id)) ? null : current;
}

async function checkUpdateWindows(activate, requestedAt) {
  try {
    // The page gives up after 3500 ms. Include message delivery in our budget
    // when the page supplies a timestamp. Older pages only send the type.
    const now = performance.now();
    const sent = Number.isFinite(requestedAt) && Number.isFinite(performance.timeOrigin)
      ? requestedAt - performance.timeOrigin : now;
    const deadline = activate ? Math.min(now, sent) + 3000 : Infinity;
    const windows = await updateWindows();
    const initial = await confirmUpdateWindows(windows, deadline);
    if (initial !== true || !activate) return initial;

    // An early respondent may have opened a patient while another window
    // was still answering. Reconfirm all remaining windows, including that
    // first respondent. A new window or a late final census cancels the attempt.
    const remaining = await remainingUpdateWindows(windows);
    if (!remaining) return false;
    const expires = Math.min(deadline, performance.now() + 1000);
    const confirmed = await confirmUpdateWindows(remaining, expires);
    if (confirmed !== true) return confirmed;
    if (!await remainingUpdateWindows(remaining)) return false;
    if (performance.now() >= expires) return null;
    await self.skipWaiting();
    return true;
  } catch {
    return false;
  }
}

self.addEventListener('message', (event) => {
  // Wiadomości do service workera wysyłają wyłącznie strony z jego własnego originu;
  // jawna kontrola odrzuca każdą inną wartość, gdyby przeglądarka ją podała.
  if (event.origin && event.origin !== self.location.origin) return;
  if (event?.data?.type === 'SKIP_WAITING' || event?.data?.type === 'VILDA_UPDATE_CHECK') {
    event.waitUntil(checkUpdateWindows(event.data.type === 'SKIP_WAITING', event.data.requestedAt).then(result => {
      const response = { type: 'VILDA_UPDATE_RESULT', allowed: result === true };
      if (event.data.reportTimeout && result === null) response.timedOut = true;
      event.ports?.[0]?.postMessage(response);
    }));
  } else if (event?.data?.type === 'VILDA_WERSJA' && event.ports && event.ports[0]) {
    // P-WERSJA-APLIKACJI: Ustawienia pokazują wersję SW, który obsługuje to urządzenie (strona nie ma kopii numeru).
    event.ports[0].postMessage({ type: 'VILDA_WERSJA', wersja: SW_VERSION });
  }
});
