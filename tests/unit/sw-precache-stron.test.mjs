import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { webcrypto } from 'node:crypto';
import { describe, expect, it } from 'vitest';

const korzen = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

// P-SW-DOCPRO (decyzja właściciela 2026-09-28) — DocPro nie startował offline.
//
// Zmierzone w prawdziwym Chromium (produkcyjny SW zarejestrowany przez aplikację, instalacja
// zakończona, potem offline i przeładowanie /docpro.html). Dwie niezależne przyczyny:
//
// 1. Pięć zasobów DocPro nie miało wstępnego pobrania: vilda_sync, vilda_sync_integration,
//    vilda_session_bridge, vilda_data_safety_explainer, vilda_obesity_banner.css. Ta sama luka
//    dotyczyła ustawienia.css (Ustawienia) i edu-video-ui.css z nieliczbowym ?v= (instrukcje wideo).
// 2. Wpisy, które W TABLICY SĄ, też nie docierały do pamięci. Instalacja pobiera ok. 2,5 tys.
//    adresów — hosting ignoruje ?v=, więc każdy historyczny adres to pełna kopia bieżącego pliku,
//    razem ok. 470 MB, a Chromium dokłada do tego pamięć podręczną kodu. Limit pamięci źródła
//    kończył się w połowie OPTIONAL_ASSETS, cache.put kolejnych wpisów był odrzucany, a błąd wpisu
//    opcjonalnego — połykany. Nowe wersje dopisuje się zwykle na końcu tablic, więc ginęły właśnie
//    wersje bieżące: app.js?v=228, vilda_auth_ui.js?v=465, vilda_advanced_growth.js?v=72 i dalsze.
//
// Strażnik wykonuje PRAWDZIWY plik service workera (bez kopii reguły) z atrapą Cache Storage
// z limitem bajtów i atrapą sieci, która oddaje rozmiary plików z dysku.

const ZRODLO_SW = fs.readFileSync(path.join(korzen, 'service-worker-kalorii.js'), 'utf8');
const MANIFEST_WORKSPACE = JSON.parse(fs.readFileSync(path.join(korzen, 'runtime/clinical-workspace-v1/manifest.json'), 'utf8'));
const PAKIET_WORKSPACE = '/' + MANIFEST_WORKSPACE.precachePack.path;
const MANIFEST_WIZYT = JSON.parse(fs.readFileSync(path.join(korzen, 'runtime/visit-ui-precache/manifest.json'), 'utf8'));
const PAKIET_WIZYT = '/' + MANIFEST_WIZYT.pack.path;
const ZASOBY_WIZYT = new Set(MANIFEST_WIZYT.files.map(file => '/' + file.path));
const HISTORYCZNE_MODULY_WORKSPACE = MANIFEST_WORKSPACE.historicalFiles || [];
const MODULY_WORKSPACE = new Set(MANIFEST_WORKSPACE.files.concat(HISTORYCZNE_MODULY_WORKSPACE).map(file => '/' + file.path));
const POCHODZENIE = 'https://vilda.test';
// Dowolna wartość ?v=, nie tylko liczba: edu-video-ui.css jest ładowany jako ?v=20261001v4 i ?v=20261001v7,
// a SW traktuje jako niezmienny każdy adres z parametrem v (isImmutableVersionedRequest).
const WZORZEC = /(['"])([A-Za-z0-9_./-]+\.(?:js|css|mjs))\?v=([A-Za-z0-9._-]+)\1/g;

// Zasoby ładowane bez ?v= (src/href własnego pochodzenia) — też muszą przeżyć brak sieci.
const WZORZEC_BEZ_WERSJI = /\b(?:src|href)=(["'])(?!https?:|\/\/|data:|#|mailto:|tel:|javascript:)([^"'?#]+\.(?:js|mjs|css|json|png|jpe?g|webp|svg|ico))\1/g;

// Zasoby doładowywane z plików JS, które ŚWIADOMIE nie są zasobem aplikacji.
const POMIJANE_W_JS = {
  'vilda_smoke_tests.js': 'zestaw smoke dokłada wyłącznie test e2e (application.spec.mjs); strony go nie ładują',
};

// Zasoby stron z precache, które ŚWIADOMIE zostają bez wstępnego pobrania — każdy z powodem.
// P-SW-LAB-PIN (decyzja właściciela 2026-09-29): ostatni wyjątek, lab_pin_result.js, zamknięty — adres przeszedł
// z OPTIONAL_DOCUMENTS (klucz dokumentu bez ?v=) do OPTIONAL_ASSETS jako /lab_pin_result.js?v=4, pod tym samym
// adresem, o który prosi przelicznik-jednostek.html. Lista zostaje na przyszłe wyjątki, każdy z powodem.
const WYJATKI = {};

function uruchomSW({ caches = null, fetch = null, events = {} } = {}) {
  const self = {
    location: new URL(`${POCHODZENIE}/service-worker-kalorii.js`),
    registration: {},
    clients: { claim: async () => {} },
    crypto: webcrypto,
    addEventListener(type, handler) { events[type] = handler; },
    skipWaiting() {},
  };
  const wykonaj = new Function('self', 'caches', 'fetch', `${ZRODLO_SW}
return { CORE_SHELL_URLS, OPTIONAL_DOCUMENTS, OPTIONAL_ASSETS, DOCUMENT_PATHS, OPTIONAL_PRECACHE_ORDER,
  orderOptionalPrecacheUrls, installShell, readFromShellCache, INSTALL_CORE_URLS, INSTALL_OPTIONAL_URLS,
  isCurrentPrecacheUrl, fetchAndStorePrecacheUrl, SHELL_CACHE };`);
  return wykonaj(self, caches, fetch);
}

const rozmiarPliku = (adres) => {
  try {
    return fs.statSync(path.join(korzen, decodeURIComponent(adres.split('?')[0]))).size;
  } catch {
    return null;
  }
};

// Atrapa sieci podaje rozmiary plików; pakiet musi oddać prawdziwe bajty,
// ponieważ produkcyjny SW sprawdza jego hash oraz treść każdego modułu.
async function siec(request) {
  const pathname = new URL(request.url).pathname;
  const rozmiar = rozmiarPliku(pathname);
  return rozmiar === null
    ? new Response('', { status: 404 })
    : new Response([PAKIET_WORKSPACE, PAKIET_WIZYT].includes(pathname) ? fs.readFileSync(path.join(korzen, pathname)) : '',
      { status: 200, headers: { 'x-rozmiar': String(rozmiar) } });
}

// Atrapa Cache Storage: osobne pamięci pod nazwami, jeden limit bajtów na całe źródło (jak quota) — put ponad limit
// jest odrzucany, delete zwalnia miejsce. Klucz to ścieżka z query (adres względny albo pełny w tym samym źródle).
// `wpisy` to pamięć powłoki instalowanej wersji SW.
function pamiec(limit = Infinity, { zuzywajOdpowiedzi = false } = {}) {
  const pamieci = new Map();
  let zajete = 0;
  const klucz = (k) => { const u = new URL(typeof k === 'string' ? k : k.url, POCHODZENIE); return `${u.pathname}${u.search}`; };
  const rozmiarOdp = (o) => Number(o?.headers?.get('x-rozmiar') || o?.headers?.get('content-length')) || 0;
  const otworz = (nazwa) => {
    if (!pamieci.has(nazwa)) {
      const wpisy = new Map();
      pamieci.set(nazwa, {
        wpisy,
        async put(k, odpowiedz) {
          const kk = klucz(k);
          const poprzedni = wpisy.has(kk) ? rozmiarOdp(wpisy.get(kk)) : 0;
          if (zajete - poprzedni + rozmiarOdp(odpowiedz) > limit) throw new DOMException('Quota exceeded', 'QuotaExceededError');
          const zapisana = zuzywajOdpowiedzi ? odpowiedz.clone() : odpowiedz;
          if (zuzywajOdpowiedzi) await odpowiedz.arrayBuffer();
          wpisy.set(kk, zapisana);
          zajete += rozmiarOdp(odpowiedz) - poprzedni;
        },
        async match(k) { const odpowiedz = wpisy.get(klucz(k)); return zuzywajOdpowiedzi ? odpowiedz?.clone() : odpowiedz; },
        async keys() { return [...wpisy.keys()].map((kk) => new Request(`${POCHODZENIE}${kk}`)); },
        async delete(k) { const kk = klucz(k); if (!wpisy.has(kk)) return false; zajete -= rozmiarOdp(wpisy.get(kk)); wpisy.delete(kk); return true; },
      });
    }
    return pamieci.get(nazwa);
  };
  const caches = {
    open: async (nazwa) => otworz(nazwa),
    keys: async () => [...pamieci.keys()],
    has: async (nazwa) => pamieci.has(nazwa),
    delete: async (nazwa) => { const c = pamieci.get(nazwa); if (!c) return false; for (const o of c.wpisy.values()) zajete -= rozmiarOdp(o); pamieci.delete(nazwa); return true; },
  };
  return { caches, otworz, get zajete() { return zajete; }, get wpisy() { return otworz(sw.SHELL_CACHE).wpisy; } };
}

const sw = uruchomSW();
const RDZEN = new Set(sw.CORE_SHELL_URLS);
const PRECACHE = new Set([...sw.CORE_SHELL_URLS, ...sw.OPTIONAL_DOCUMENTS, ...sw.OPTIONAL_ASSETS]);
const STRONY = [...sw.DOCUMENT_PATHS].filter((adres) => adres.endsWith('.html'));

function tokenyPliku(wzgledna) {
  const tresc = fs.readFileSync(path.join(korzen, wzgledna), 'utf8');
  return [...new Set([...tresc.matchAll(WZORZEC)].map((m) => `/${m[2].replace(/^\.?\//, '')}?v=${m[3]}`))];
}

const TOKENY_STRON = STRONY.flatMap((strona) => tokenyPliku(strona.slice(1)).map((token) => ({ strona, token })));
const plikTokenu = (token) => token.slice(1).split('?')[0];

const BEZ_WERSJI_STRON = STRONY.flatMap((strona) => {
  const tresc = fs.readFileSync(path.join(korzen, strona.slice(1)), 'utf8');
  return [...new Set([...tresc.matchAll(WZORZEC_BEZ_WERSJI)].map((m) => `/${m[2].replace(/^\.?\//, '')}`))]
    .map((adres) => ({ strona, adres }));
});

const PLIKI_JS = fs.readdirSync(korzen).filter((f) => f.endsWith('.js') && f !== 'service-worker-kalorii.js').sort();
const TOKENY_JS = PLIKI_JS.flatMap((plik) => tokenyPliku(plik).map((token) => ({ strona: plik, token })));

// Wpis historyczny = adres z ?v=, dla którego tablice SW mają wyższą wersję tego samego pliku.
const NAJWYZSZA = new Map();
for (const adres of PRECACHE) {
  const m = /^([^?]+)\?v=(\d+)$/.exec(adres);
  if (m) NAJWYZSZA.set(m[1], Math.max(NAJWYZSZA.get(m[1]) || 0, Number(m[2])));
}
const historyczny = (adres) => {
  const m = /^([^?]+)\?v=(\d+)$/.exec(adres);
  return Boolean(m) && NAJWYZSZA.get(m[1]) > Number(m[2]);
};

async function trafienie(sluzbaSW, token) {
  return Boolean(await sluzbaSW.readFromShellCache(new Request(`${POCHODZENIE}${token}`)));
}

describe('P-SW-DOCPRO: strony z precache startują offline', () => {
  it('strażnik widzi strony, które mają znaczenie', () => {
    for (const strona of ['/index.html', '/docpro.html', '/kalkulator-klirens.html', '/ustawienia.html', '/app.html']) {
      expect(STRONY, strona).toContain(strona);
    }
    expect(TOKENY_STRON.filter(({ strona }) => strona === '/docpro.html').length).toBeGreaterThan(100);
  });

  it('po instalacji każdy zasób z ?v= tych stron jest w pamięci pod kluczem, o który strona poprosi', async () => {
    const { caches } = pamiec();
    const sluzba = uruchomSW({ caches, fetch: siec });
    await sluzba.installShell();

    const braki = [];
    for (const { strona, token } of TOKENY_STRON) {
      if (WYJATKI[plikTokenu(token)]) continue;
      if (!(await trafienie(sluzba, token))) braki.push(`${strona}: ${token}`);
    }
    // Brak na tej liście to strona, która offline startuje bez modułu. Dopisz adres na końcu
    // OPTIONAL_ASSETS (append-only) i podbij SW_VERSION.
    expect(braki, braki.join('\n')).toEqual([]);

    const brakiBezWersji = [];
    for (const { strona, adres } of BEZ_WERSJI_STRON) {
      if (!(await trafienie(sluzba, adres))) brakiBezWersji.push(`${strona}: ${adres}`);
    }
    expect(BEZ_WERSJI_STRON.length, 'strony ładują też zasoby bez ?v= — inaczej ta część niczego nie mierzy')
      .toBeGreaterThan(20);
    expect(brakiBezWersji, brakiBezWersji.join('\n')).toEqual([]);
  });

  it('zasób doładowywany z pliku JS (np. leniwy moduł sejfu z vilda_chrome.js) też jest w pamięci', async () => {
    const { caches } = pamiec();
    const sluzba = uruchomSW({ caches, fetch: siec });
    await sluzba.installShell();

    const braki = [];
    for (const { strona, token } of TOKENY_JS) {
      if (POMIJANE_W_JS[plikTokenu(token)]) continue;
      if (!(await trafienie(sluzba, token))) braki.push(`${strona}: ${token}`);
    }
    expect(TOKENY_JS.length).toBeGreaterThan(20);
    expect(braki, braki.join('\n')).toEqual([]);
  });

  it('każdy wyjątek jest nadal prawdziwy — strona go ładuje, a offline go nie ma', async () => {
    const { caches } = pamiec();
    const sluzba = uruchomSW({ caches, fetch: siec });
    await sluzba.installShell();

    for (const [plik, powod] of Object.entries(WYJATKI)) {
      expect(powod.length).toBeGreaterThan(40);
      const tokeny = TOKENY_STRON.filter(({ token }) => plikTokenu(token) === plik);
      expect(tokeny.length, `${plik}: żadna strona z precache go nie ładuje — usuń wyjątek`).toBeGreaterThan(0);
      for (const { token } of tokeny) {
        expect(await trafienie(sluzba, token), `${token}: jest już w pamięci offline — usuń wyjątek`).toBe(false);
      }
    }
  });
});

describe('P-SW-DOCPRO: przy wyczerpanym limicie pamięci giną wpisy historyczne, nie bieżące', () => {
  it('kolejność opcjonalnego precache: dokumenty i wersje bieżące, potem historia', () => {
    expect(sw.orderOptionalPrecacheUrls(
      ['/a.js?v=1', '/b.js'],
      ['/x.html'],
      ['/a.js?v=2', '/c.js?v=1', '/c.js?v=3', '/c.js?v=2', '/b.js', '/d.png', '/a.js?v=1', '/d.png'],
    )).toEqual(['/x.html', '/a.js?v=2', '/c.js?v=3', '/d.png', '/c.js?v=1', '/c.js?v=2']);
  });

  it('kolejka opcjonalna obejmuje każdy adres tablic (tablice append-only), a instalacja bierze z niej tylko wpisy bieżące', () => {
    const oczekiwane = [...new Set([...sw.OPTIONAL_DOCUMENTS, ...sw.OPTIONAL_ASSETS])].filter((u) => !RDZEN.has(u));
    expect(sw.OPTIONAL_PRECACHE_ORDER.length).toBe(oczekiwane.length);
    expect([...sw.OPTIONAL_PRECACHE_ORDER].sort()).toEqual([...oczekiwane].sort());
    // P-POWLOKA-DOMYSLNA: /app.html stays in OPTIONAL_DOCUMENTS (DOCUMENT_PATHS) and is also required in the core,
    // so the optional queue starts with the documents that are not already in the core.
    const dokumenty = sw.OPTIONAL_DOCUMENTS.filter((u) => !RDZEN.has(u));
    expect(sw.OPTIONAL_PRECACHE_ORDER.slice(0, dokumenty.length)).toEqual(dokumenty);
    // P-SW-PRECACHE: listy instalacji to dokładnie wpisy bieżące tablic (historia zostaje w tablicach, nie w instalacji).
    expect(sw.INSTALL_OPTIONAL_URLS).toEqual(sw.OPTIONAL_PRECACHE_ORDER.filter((u) => !historyczny(u)));
    expect(sw.INSTALL_CORE_URLS).toEqual(sw.CORE_SHELL_URLS.filter((u) => !historyczny(u)));
  });

  it('zasób strony albo doładowywany z pliku JS stoi w rdzeniu albo przed całą historią', () => {
    const pierwszaHistoria = sw.OPTIONAL_PRECACHE_ORDER.findIndex(historyczny);
    expect(pierwszaHistoria, 'tablice mają historię — inaczej ten test niczego nie mierzy').toBeGreaterThan(0);
    expect(sw.OPTIONAL_PRECACHE_ORDER.slice(pierwszaHistoria).every(historyczny), 'po historii nie ma już wersji bieżących')
      .toBe(true);

    const zaHistoria = [...TOKENY_STRON, ...TOKENY_JS]
      .filter(({ token }) => PRECACHE.has(token) && historyczny(token))
      .map(({ strona, token }) => `${strona}: ${token}`);
    // Tu trafia odwołanie do STAREJ wersji pliku (także z rdzenia) — P-SW-PRECACHE: instalacja pobiera tylko wpisy
    // bieżące, więc takiego adresu nie ma w pamięci offline. Odwołuj się do najwyższej wersji.
    expect(zaHistoria, zaHistoria.join('\n')).toEqual([]);
  });

  it('limit mieszczący rdzeń i wersje bieżące wystarcza, by każda strona z precache miała komplet', async () => {
    const bajty = (adresy) => adresy.reduce((suma, adres) => suma + (rozmiarPliku(adres) || 0), 0);
    const opcjonalne = [...new Set([...sw.OPTIONAL_DOCUMENTS, ...sw.OPTIONAL_ASSETS])].filter((u) => !RDZEN.has(u));
    const limit = bajty([...RDZEN]) + bajty(opcjonalne.filter((u) => !historyczny(u)));

    const { caches, wpisy } = pamiec(limit);
    const sluzba = uruchomSW({ caches, fetch: siec });
    await sluzba.installShell();

    const istniejace = [...PRECACHE].filter((u) => rozmiarPliku(u) !== null);
    expect(wpisy.size, 'historia nie weszła — pamięć ma mniej wpisów niż tablice').toBeLessThan(istniejace.length);
    expect([...wpisy.keys()].filter(historyczny), 'P-SW-PRECACHE: żaden wpis historyczny nie jest instalowany').toEqual([]);

    const braki = [];
    for (const { strona, token } of TOKENY_STRON) {
      if (WYJATKI[plikTokenu(token)]) continue;
      if (!(await trafienie(sluzba, token))) braki.push(`${strona}: ${token}`);
    }
    expect(braki, braki.join('\n')).toEqual([]);
  });
});

// P-SW-PRECACHE (decyzja właściciela 2026-09-29): instalacja pobiera tylko wpisy bieżące, niezmienne wpisy ?v= kopiuje
// z poprzedniej pamięci powłoki, a historię starszych pamięci przycina przed instalacją. Zmierzone w Chromium na SW 1.1.103:
// 474 MB przy każdej instalacji i aktualizacji, przy łączu 20 Mb/s zdarzenie install przekraczało 5 minut i przeglądarka
// je przerywała; przy limicie źródła 1000 MiB aktualizacja padała na pierwszym wpisie. Opis: docs/clinical/ALGORITHMS.md.
describe('P-SW-PRECACHE: instalacja bez historii, kopia z poprzedniej pamięci, przycięcie historii', () => {
  // Pobrania atrapy sieci: ścieżka z query, tak jak w tablicach.
  const siecLiczaca = () => {
    const pobrane = [];
    return { pobrane, fetch: async (request) => { const u = new URL(request.url); pobrane.push(`${u.pathname}${u.search}`); return siec(request); } };
  };
  const doInstalacji = () => [...new Set([...sw.INSTALL_CORE_URLS, ...sw.INSTALL_OPTIONAL_URLS])];
  const wersjonowany = (adres) => /\?v=/.test(adres) && !sw.DOCUMENT_PATHS.has(adres.split('?')[0]);
  const arkuszEdu = (adres) => adres.split('?')[0] === '/edu-video-ui.css';
  const aliasyEdu = () => doInstalacji().filter(arkuszEdu);
  const cssEdu = fs.readFileSync(path.join(korzen, 'edu-video-ui.css'), 'utf8');
  const dodatkoweWspoldzieloneZasoby = ['/obesity_therapy.js', '/obesity_therapy_monitor.js', '/vilda_auth_ui.css', '/ios26-v2.css', '/vilda_shell.css', '/vilda_vault.js', '/vilda_chrome.js',
    '/vilda_logger.js', '/vilda_html.js', '/vilda_init.js', '/vilda_app_helpers.js', '/vilda_frame_sync.js',
    '/vilda_crypto.js', '/vilda_persistence_adapter.js', '/vilda_crypto_strength_explainer.js',
    '/vilda_deps.js', '/vilda_update_hooks.js', '/ios26-ui.js',
    '/vilda_shell.js', '/vilda_persist_runtime.js', '/vilda_name_fix.js', '/vilda_file_export.js', '/vilda_pro_ui.js',
    '/vilda_centile_chart_header.js', '/vilda_update_prep.js', '/vilda_save_status_indicator.js',
    '/vilda_module_monitor_badges.js', '/reposition.js', '/vilda_estimated_intake_dom_mount.js',
    '/vilda_estimated_intake_runtime.js', '/vilda_estimated_intake_ui.js',
    '/vilda_macro_practice.js', '/vilda_activity_burn.js', '/vilda_food_summary.js',
    '/vilda_diet_plan_ui.js', '/vilda_bmi_journey.js',
    '/vilda_centile_landscape.js', '/vilda_summary_cards.js', '/vilda_professional_module.js',
    '/vilda_gh_therapy_resource_audit.js', '/vilda_patient_report.js',
    '/vilda_growth_card_c.js', '/vilda_data_import_export.js', '/vilda_advanced_growth.js',
    '/vilda_estimated_intake.js', '/vilda_pro_access.js',
    '/vilda_centile_charts.js', '/vilda_dob_age.js',
    '/vilda_auth_ui.js', '/sga_birth_module.js', '/docpro_state_persist.js', '/vilda_khamis_roche.js',
    '/vilda_food_data.js', '/vilda_growth_reference_data.js', '/vilda_ree_rownania_data.js',
    '/vilda_estimated_intake_input_model.js', '/lab_units_data.js',
    '/userData.js', '/vitalSigns.js',
    '/ds_lms.js', '/reinehr_cdgp_data.js', '/vilda_centile_interpolation.js', '/adult_vitals.js', '/bp_module.js',
    '/nutrition_norms.js', '/nutrition_micros.js', '/vilda_diet_recommendations.js',
    '/vilda_anorexia_risk.js', '/advanced_growth_kowd.js',
    '/circumference_module.js', '/wfh_module.js', '/respiratory_module.js',
    '/gh_therapy_segments.js', '/obesity_response_criteria.js',
    '/vilda_down_syndrome.js', '/flu_therapy.js', '/bisphos_therapy.js',
    '/bisphos_therapy_monitor.js', '/lab_unit_converter.js', '/antibiotic_therapy.js', '/gh_igf_therapy.js', '/gh_therapy_monitor.js', '/hypertension_therapy.js', '/thyroid_cancer_kids.js', '/app.js', '/custom-fixes.js',
    // LAB-PAKIETY PR1: para aliasów cukrzyca.js równoważy jedno żądanie nowego vilda_lab_packages.js.
    '/cukrzyca.js'];
  const wspoldzielonePary = ['/style.css', '/vilda_chrome.css', ...dodatkoweWspoldzieloneZasoby];
  const wspoldzieloneZasoby = new Set(['/edu-video-ui.css', ...wspoldzielonePary]);
  const oczekiwanePobraniaSwiezychZasobow = () => {
    const widziane = new Set();
    return doInstalacji().flatMap((adres) => {
      // Independent mapping from the built manifest: all module cache keys
      // stay required, but their transport makes exactly one fresh request.
      if (MODULY_WORKSPACE.has(adres)) {
        if (widziane.has(PAKIET_WORKSPACE)) return [];
        widziane.add(PAKIET_WORKSPACE); return [PAKIET_WORKSPACE];
      }
      if (ZASOBY_WIZYT.has(adres)) {
        if (widziane.has(PAKIET_WIZYT)) return [];
        widziane.add(PAKIET_WIZYT); return [PAKIET_WIZYT];
      }
      const sciezka = adres.split('?')[0];
      if (!wspoldzieloneZasoby.has(sciezka)) return [adres];
      if (widziane.has(sciezka)) return [];
      widziane.add(sciezka); return [adres];
    });
  };

  it('instalacja zapisuje każdy bieżący klucz, dzieli tylko wskazane świeże zasoby i mieści się w budżecie 5 minut na wolnym łączu', async () => {
    const { caches, wpisy } = pamiec();
    const { pobrane, fetch } = siecLiczaca();
    await uruchomSW({ caches, fetch }).installShell();

    const oczekiwanePobrania = oczekiwanePobraniaSwiezychZasobow();
    expect([...pobrane].sort(), 'każdy pozostały adres idzie z sieci dokładnie raz').toEqual(oczekiwanePobrania.sort());
    expect([...wpisy.keys()].sort(), 'wszystkie istniejące wpisy bieżące zachowują własne klucze offline')
      .toEqual(doInstalacji().filter((adres) => rozmiarPliku(adres) !== null).sort());
    expect(pobrane.filter(historyczny), 'żaden adres historyczny nie jest pobierany').toEqual([]);
    expect(pobrane.filter(adres => adres === PAKIET_WORKSPACE)).toHaveLength(1);
    expect(pobrane.filter(adres => MODULY_WORKSPACE.has(adres))).toEqual([]);
    expect(pobrane.filter(adres => adres === PAKIET_WIZYT)).toHaveLength(1);
    expect(pobrane.filter(adres => ZASOBY_WIZYT.has(adres))).toEqual([]);
    // The home UI files join the existing verified transport. Their own
    // cache keys remain required; the single archive keeps the 600-request cap.
    // P-PRZERWANA-PRACA: vilda_przerwana_praca.js jedzie tą samą paczką, bez własnego żądania.
    // P-GH-WYDANIE-KARTA: vilda_gh_wydanie.js i vilda_gh_wydanie_karta.js (kalkulator dawki w Karcie) w tej samej paczce.
    // P-GH-WSKAZNIKI 4c-2: vilda_gh_wskazniki.js (wskaźniki punktów GH w Karcie) w tej samej paczce — bez własnego żądania instalacji.
    // P-GH-DO-KARTY 5b: vilda_skok_docpro.js (odbiornik skoku z Karty do DocPro) w tej samej paczce — bez własnego żądania instalacji.
    // P-OTYLOSC-LEKI-DANE: vilda_otylosc_leki_dane.js (tabela leków dla obesity_therapy.js) w tej samej paczce — bez własnego żądania instalacji.
    // P-OTYLOSC-DO-KARTY, etap 4: vilda_otylosc_karta_ui.js (żółta linia karty otyłości) w tej samej paczce — bez własnego żądania instalacji.
    // P-GH-KALKULATOR: skrypt i arkusz kalkulatora dawki GH z menu oraz dane programów GH w tej samej paczce. Dane programów
    // straciły przez to własne żądanie, a sama strona kalkulator-gh.html ma swoje — suma żądań instalacji się nie zmienia.
    // Recovery keeps a separate URL without adding an installation request.
    // Etap 7: vilda_otylosc_wpisy.js (tabela „Wpisy”) też w paczce — bez niej instalacja miałaby 601 żądań.
    // Skrypt i arkusz „O aplikacji” przychodzą w pakiecie. Ilustracja ma własne żądanie.
    // Skrypt i arkusz „Kontakt” w tym samym pakiecie, bez osobnych żądań.
    expect(ZASOBY_WIZYT.size).toBe(83);
    for (const adres of [
      '/inline_o_aplikacji_00.css?v=2', '/o-aplikacji.js?v=1',
      '/inline_kontakt_00.css?v=2', '/kontakt.js?v=1',
    ]) {
      expect(ZASOBY_WIZYT.has(adres)).toBe(true);
      expect(wpisy.has(adres)).toBe(true);
      expect(pobrane).not.toContain(adres);
    }
    expect(pobrane.filter(adres => adres === '/o-aplikacji/rozmowa.webp')).toHaveLength(1);
    expect(ZASOBY_WIZYT.has('/vilda_clear_recovery.js?v=2')).toBe(true);
    expect(wpisy.has('/vilda_clear_recovery.js?v=2')).toBe(true);
    expect(ZASOBY_WIZYT.has('/inter-font.css?v=1')).toBe(true);
    expect(ZASOBY_WIZYT.has('/vilda_gh_wydanie.js?v=1')).toBe(true);
    expect(ZASOBY_WIZYT.has('/vilda_gh_wydanie_karta.js?v=5')).toBe(true);
    expect(ZASOBY_WIZYT.has('/vilda_gh_wskazniki.js?v=3')).toBe(true);
    expect(ZASOBY_WIZYT.has('/vilda_skok_docpro.js?v=2')).toBe(true);
    expect(wpisy.has('/vilda_skok_docpro.js?v=2')).toBe(true);
    expect(ZASOBY_WIZYT.has('/vilda_otylosc_leki_dane.js?v=1')).toBe(true);
    expect(wpisy.has('/vilda_otylosc_leki_dane.js?v=1')).toBe(true);
    expect(ZASOBY_WIZYT.has('/vilda_otylosc_karta_ui.js?v=5')).toBe(true);
    expect(wpisy.has('/vilda_otylosc_karta_ui.js?v=5')).toBe(true);
    expect(ZASOBY_WIZYT.has('/vilda_otylosc_wpisy.js?v=1')).toBe(true);
    expect(wpisy.has('/vilda_otylosc_wpisy.js?v=1')).toBe(true);
    for (const plik of ['/vilda_gh_kalkulator.js?v=1', '/vilda_gh_kalkulator.css?v=2', '/vilda_gh_programy_dane.js?v=4']) {
      expect(ZASOBY_WIZYT.has(plik), plik).toBe(true);
      expect(wpisy.has(plik), plik).toBe(true);
    }
    expect(ZASOBY_WIZYT.has('/vilda_patient_sga_ui.css?v=1')).toBe(true);
    expect(ZASOBY_WIZYT.has('/vilda_przerwana_praca.js?v=1')).toBe(true);
    expect(wpisy.has('/vilda_przerwana_praca.js?v=1')).toBe(true);
    for (const script of ['/vilda_spreadsheet_export.js?v=1', '/vilda_patient_record_crypto.js?v=1', '/vilda_patient_record_history.js?v=1', '/vilda_sync_epoch.js?v=4', '/vilda_epoch_sync.js?v=6']) {
      expect(ZASOBY_WIZYT.has(script)).toBe(true);
      expect(wpisy.has(script)).toBe(true);
    }
    expect(ZASOBY_WIZYT.has('/vilda_gh_punkty_karta.js?v=30')).toBe(true);
    expect(ZASOBY_WIZYT.has('/vilda_ui_intents.js?v=9')).toBe(true);
    expect(wpisy.has('/vilda_ui_intents.js?v=9')).toBe(true);
    expect(ZASOBY_WIZYT.has('/vilda_icd10_favorites.js?v=1')).toBe(true);
    expect(wpisy.has('/vilda_icd10_favorites.js?v=1')).toBe(true);
    for (const resource of ['/vilda_docpro_visit_guard.js?v=11', '/vilda_home_workspace.js?v=19', '/vilda_home_workspace.css?v=13', '/vilda_home_growth_views.js?v=9', '/vilda_home_growth_views.css?v=18', '/vilda_home_growth_charts.js?v=7', '/vilda_home_diet.js?v=13', '/vilda_home_diet_bmi.css?v=1', '/vilda_home_diet.css?v=6', '/vilda_home_dialog_history.js?v=3', '/vilda_home_patient_data.js?v=4', '/vilda_home_patient_note_host.js?v=3', '/vilda_home_patient_note_host.css?v=1', '/vilda_home_patient.js?v=17', '/vilda_home_patient.css?v=2', '/vilda_home_patient_native.js?v=37', '/vilda_home_patient_native.css?v=16', '/vilda_patient_treatment_ui.js?v=50', '/vilda_patient_treatment_ui.css?v=28', '/vilda_home_patient_native_note.js?v=4', '/vilda_icd10_pl_data.js?v=1', '/vilda_icd10_search.js?v=1', '/vilda_icd10_picker.js?v=3', '/vilda_icd10_picker.css?v=5', '/vilda_home_reminders.js?v=5', '/vilda_home_reminders.css?v=5', '/vilda_home_reminders_runtime.js?v=6', '/vilda_home_tools.css?v=7', '/vilda_home_tools.js?v=14', '/vilda_home_tools_vitals.js?v=3', '/vilda_home_tools_anthropometry.js?v=3', '/vilda_home_tools_nutrition.js?v=2', '/vilda_home_tools_intake.js?v=9',
      '/vilda_home_gabinet.css?v=29', '/vilda_home_gabinet_start.css?v=21', '/vilda_home_gabinet_quick.js?v=1',
      '/vilda_home_gabinet_start.js?v=30', '/vilda_home_encounter.js?v=49', '/vilda_home_gabinet.js?v=68',
      '/vilda_home_visit_scene.css?v=3', '/vilda_home_visit_detail.css?v=2', '/vilda_home_visit_projection.js?v=4',
      '/vilda_home_visit_scene.js?v=3', '/vilda_home_visit_detail.js?v=9', '/vilda_home_visit_history.js?v=11',
      '/vilda_home_visit_comparison_model.js?v=6', '/vilda_home_comparison_clinical.js?v=6',
      '/vilda_home_visit_comparison.js?v=8', '/vilda_home_visit_comparison.css?v=7']) {
      expect(ZASOBY_WIZYT.has(resource)).toBe(true);
      expect(wpisy.has(resource)).toBe(true);
    }
    expect(MANIFEST_WORKSPACE.files).toHaveLength(51);
    // Wersja z ograniczonym podglądem kopii zachowuje sześć poprzednich rodzin.
    expect(HISTORYCZNE_MODULY_WORKSPACE).toHaveLength(304);
    expect(MODULY_WORKSPACE.size).toBe(355);
    // Budżet: dziś ok. 390 adresów i 24 MB. Chromium przerywa zdarzenie install po 5 minutach — przy 8 Mb/s i 80 ms
    // opóźnienia na żądanie 24 MB zajęło 64 s, a 474 MB (historia) nie mieściło się nawet przy 20 Mb/s.
    const bajty = pobrane.reduce((suma, adres) => suma + (rozmiarPliku(adres) || 0), 0);
    expect(bajty, `instalacja pobiera ${(bajty / 1e6).toFixed(1)} MB`).toBeLessThan(40e6);
    // Pięć modułów potasu dodaje pięć żądań do bazy600. Pięć jawnych par
    // aliasów dzieli wyłącznie świeżą odpowiedź: nadal ≤600 i wszystkie klucze offline.
    // Budżety bajtów/żądań pozostają bez zmian; wymagane modele nadal idą z sieci raz.
    // Protokół dodaje jedno żądanie; dodatkowa para aliasów chrome dzieli świeżą odpowiedź.
    expect(pobrane.filter(adres => adres.split('?')[0] === '/vilda_vault_protocol.js')).toHaveLength(1);
    for (const plik of ['/vilda_clinical_crypto.js', '/vilda_patient_checkpoint_store.js', '/vilda_patient_checkpoint.js',
      '/vilda_patient_identity_protocol.js', '/vilda_patient_identity_transport.js']) {
      expect(pobrane.filter(adres => adres.split('?')[0] === plik), plik).toHaveLength(1);
    }
    expect(pobrane.filter(adres => adres.split('?')[0] === '/vilda_care_plan_model.js')).toHaveLength(1);
    expect(pobrane.filter(adres => adres.split('?')[0] === '/vilda_search_navigation.js')).toHaveLength(1);
    for (const plik of ['/vilda_care_template_model.js', '/vilda_care_template_store.js', '/vilda_care_template_transfer.js', '/vilda_care_templates.js', '/vilda_care_templates.css']) {
      expect(pobrane.filter(adres => adres.split('?')[0] === plik), plik).toHaveLength(1);
    }
    for (const plik of ['/clcr_potassium_dzm_data.js', '/clcr_potassium_dzm.js', '/clcr_potassium_dzm_ui.js', '/clcr_potassium_dzm.css', '/clcr_potassium_dzm_persistence.js']) {
      expect(pobrane.filter(adres => adres.split('?')[0] === plik), plik).toHaveLength(1);
    }
    for (const plik of ['/clcr_protein_creatinine_data.js', '/clcr_protein_creatinine.js', '/clcr_protein_creatinine_ui.js', '/clcr_protein_creatinine_ui.css', '/clcr_protein_creatinine_persistence.js']) {
      expect(pobrane.filter(adres => adres.split('?')[0] === plik), plik).toHaveLength(1);
    }
    for (const plik of ['/clcr_potassium_index_data.js', '/clcr_potassium_index.js', '/clcr_potassium_index_ui.js', '/clcr_potassium_index_ui.css', '/clcr_potassium_index_persistence.js']) {
      expect(pobrane.filter(adres => adres.split('?')[0] === plik), plik).toHaveLength(1);
    }
    for (const plik of ['/clcr_magnesium_calcium_data.js', '/clcr_magnesium_calcium.js', '/clcr_magnesium_calcium_ui.js', '/clcr_magnesium_calcium_ui.css', '/clcr_magnesium_calcium_persistence.js']) {
      expect(pobrane.filter(adres => adres.split('?')[0] === plik), plik).toHaveLength(1);
    }
    for (const plik of ['/clcr_phosphorus_creatinine_data.js', '/clcr_phosphorus_creatinine.js', '/clcr_phosphorus_creatinine_ui.js', '/clcr_phosphorus_creatinine_ui.css', '/clcr_phosphorus_creatinine_persistence.js']) {
      expect(pobrane.filter(adres => adres.split('?')[0] === plik), plik).toHaveLength(1);
    }
    // Five KM/Cr resources each retain their own fresh network request. The
    // explicit static alias pairs above save five duplicate requests instead.
    for (const plik of ['/clcr_urate_creatinine_data.js', '/clcr_urate_creatinine.js', '/clcr_urate_creatinine_ui.js', '/clcr_urate_creatinine.css', '/clcr_urate_creatinine_persistence.js']) {
      expect(pobrane.filter(adres => adres.split('?')[0] === plik), plik).toHaveLength(1);
    }
    // Each new Ca/Cr DZM asset is still fetched independently. Only the three
    // explicitly listed static UI alias pairs above save duplicate requests.
    for (const plik of ['/clcr_cacr_dzm_ui.js', '/clcr_cacr_dzm_ui.css', '/clcr_cacr_dzm_persistence.js']) {
      expect(pobrane.filter(adres => adres.split('?')[0] === plik), plik).toHaveLength(1);
    }
    // The patient database JS and stylesheet keep independent fresh requests;
    // the two explicit UI alias pairs save the duplicate requests instead.
    for (const plik of ['/vilda_patients_list.js', '/vilda_patients_list.css']) {
      expect(pobrane.filter(adres => adres.split('?')[0] === plik), plik).toHaveLength(1);
    }
    // The SGA scripts keep their independent requests. The verified visit pack
    // supplies the stylesheet at its original offline URL.
    for (const plik of ['/vilda_birth_assessment.js', '/vilda_patient_sga_model.js', '/vilda_patient_sga_ui.js']) {
      expect(pobrane.filter(adres => adres.split('?')[0] === plik), plik).toHaveLength(1);
    }
    expect(pobrane).not.toContain('/vilda_patient_sga_ui.css?v=1');
    expect(wpisy.has('/vilda_patient_sga_ui.css?v=1')).toBe(true);
    // Every serum AG resource keeps its own fresh fetch; only the five explicit
    // unchanged alias pairs above share a current-install response.
    for (const plik of ['/clcr_serum_anion_gap_data.js', '/clcr_serum_anion_gap.js', '/clcr_serum_anion_gap_ui.js', '/clcr_serum_anion_gap_ui.css', '/clcr_serum_anion_gap_persistence.js']) {
      expect(pobrane.filter(adres => adres.split('?')[0] === plik), plik).toHaveLength(1);
    }
    for (const plik of ['/clcr_ox_dzm_reference_data.js', '/clcr_ox_dzm.js', '/clcr_ox_dzm_ui.js', '/clcr_ox_dzm.css', '/clcr_ox_dzm_persistence.js']) {
      expect(pobrane.filter(adres => adres.split('?')[0] === plik), plik).toHaveLength(1);
    }
    for (const plik of ['/clcr_cit_dzm_reference_data.js', '/clcr_cit_dzm.js', '/clcr_cit_dzm_ui.js', '/clcr_cit_dzm.css', '/clcr_cit_dzm_persistence.js']) {
      expect(pobrane.filter(adres => adres.split('?')[0] === plik), plik).toHaveLength(1);
    }
    for (const plik of ['/vilda_lab_result_presentation.js', '/vilda_lab_result_chart.js']) {
      expect(pobrane.filter(adres => adres.split('?')[0] === plik), plik).toHaveLength(1);
    }
    // Pakiet badań (LAB-PAKIETY PR1) to jeden nowy plik z własnym świeżym żądaniem; równoważy je para aliasów cukrzyca.js.
    expect(pobrane.filter(adres => adres.split('?')[0] === '/vilda_lab_packages.js')).toHaveLength(1);
    expect(pobrane.filter(adres => adres.split('?')[0] === '/cukrzyca.js')).toHaveLength(1);
    // SheetJS has its own one-time fetch so both loaders can use the same verified bytes offline.
    const sheetJs = pobrane.filter(adres => adres === '/xlsx.full.min.js?v=1');
    expect(sheetJs).toHaveLength(1);
    expect(pobrane.length - sheetJs.length, 'limit żądań poza nową biblioteką SheetJS').toBeLessThanOrEqual(600);
    expect(pobrane.length, 'pełny budżet instalacji z biblioteką SheetJS').toBeLessThanOrEqual(600);
  });

  it('siedem kluczy arkusza edu dostaje pełną treść z jednego pobrania mimo zużywania odpowiedzi przez cache.put', async () => {
    const magazyn = pamiec(Infinity, { zuzywajOdpowiedzi: true });
    const pobrane = [];
    const odpowiedzi = [];
    const fetch = async (request) => {
      const u = new URL(request.url);
      pobrane.push(`${u.pathname}${u.search}`);
      if (!arkuszEdu(u.pathname)) return siec(request);
      const odpowiedz = new Response(cssEdu);
      odpowiedzi.push(odpowiedz);
      return odpowiedz;
    };
    const sluzba = uruchomSW({ caches: magazyn.caches, fetch });
    await sluzba.installShell();

    expect(aliasyEdu()).toHaveLength(7);
    expect(pobrane.filter(arkuszEdu)).toEqual([aliasyEdu()[0]]);
    expect(pobrane).toHaveLength(oczekiwanePobraniaSwiezychZasobow().length);
    expect(odpowiedzi[0].bodyUsed, 'zapis naprawdę zużył odpowiedź sieci').toBe(true);
    for (const adres of aliasyEdu()) {
      const zapisana = await sluzba.readFromShellCache(new Request(`${POCHODZENIE}${adres}`));
      expect(await zapisana.text(), adres).toBe(cssEdu);
    }
  });

  it.each(['1.1.104', '1.1.65'])('dokładny stary alias z pamięci %s nie zasila nowych aliasów ani adresu bez wersji', async (wersja) => {
    const magazyn = pamiec(Infinity, { zuzywajOdpowiedzi: true });
    const stara = magazyn.otworz(`pwa-kalorii-shell-v${wersja}`);
    const staryAlias = '/edu-video-ui.css?v=20261001v4';
    const staryCss = '/* poprzednie wydanie */';
    await stara.put(staryAlias, new Response(staryCss));
    const pobraneEdu = [];
    const fetch = async (request) => {
      const u = new URL(request.url);
      if (!arkuszEdu(u.pathname)) return siec(request);
      pobraneEdu.push(`${u.pathname}${u.search}`);
      return new Response(cssEdu);
    };
    const sluzba = uruchomSW({ caches: magazyn.caches, fetch });
    await sluzba.installShell();

    expect(pobraneEdu).toEqual([aliasyEdu()[0]]);
    for (const adres of aliasyEdu()) {
      const zapisana = await sluzba.readFromShellCache(new Request(`${POCHODZENIE}${adres}`));
      const oczekiwanyCss = wersja === '1.1.104' && adres === staryAlias ? staryCss : cssEdu;
      expect(await zapisana.text(), adres).toBe(oczekiwanyCss);
    }
  });

  it.each(['sieć', 'odpowiedź 503', 'cache.put'])('nieudany pierwszy zapis arkusza edu (%s) nie zatruwa kolejnych aliasów', async (awaria) => {
    const magazyn = pamiec(Infinity, { zuzywajOdpowiedzi: true });
    const cache = magazyn.otworz(sw.SHELL_CACHE);
    const zapisz = cache.put;
    const pobraneEdu = [];
    cache.put = async (klucz, odpowiedz) => {
      if (awaria === 'cache.put' && klucz === aliasyEdu()[0]) throw new Error('pierwszy zapis odrzucony');
      return zapisz(klucz, odpowiedz);
    };
    const fetch = async (request) => {
      const u = new URL(request.url);
      if (!arkuszEdu(u.pathname)) return siec(request);
      pobraneEdu.push(`${u.pathname}${u.search}`);
      if (pobraneEdu.length === 1) {
        if (awaria === 'sieć') throw new TypeError('sieć niedostępna');
        return new Response('/* nieudana pierwsza próba */', { status: awaria === 'odpowiedź 503' ? 503 : 200 });
      }
      return new Response(cssEdu);
    };
    const sluzba = uruchomSW({ caches: magazyn.caches, fetch });
    await sluzba.installShell();

    expect(pobraneEdu).toEqual(aliasyEdu().slice(0, 2));
    expect(magazyn.wpisy.has(aliasyEdu()[0]), 'opcjonalny nieudany wpis nie został zapisany').toBe(false);
    for (const adres of aliasyEdu().slice(1)) {
      const zapisana = await sluzba.readFromShellCache(new Request(`${POCHODZENIE}${adres}`));
      expect(await zapisana.text(), adres).toBe(cssEdu);
    }
  });

  it('świeża odpowiedź arkusza edu jest współdzielona wyłącznie w jednej instalacji', async () => {
    const magazyn = pamiec(Infinity, { zuzywajOdpowiedzi: true });
    let pobraniaEdu = 0;
    const fetch = async (request) => {
      if (!arkuszEdu(new URL(request.url).pathname)) return siec(request);
      pobraniaEdu += 1;
      return new Response(`/* pobranie ${pobraniaEdu} */`);
    };
    const sluzba = uruchomSW({ caches: magazyn.caches, fetch });
    await sluzba.installShell();
    await sluzba.installShell();

    expect(pobraniaEdu).toBe(2);
    for (const adres of aliasyEdu()) {
      const zapisana = await sluzba.readFromShellCache(new Request(`${POCHODZENIE}${adres}`));
      expect(await zapisana.text(), adres).toBe('/* pobranie 2 */');
    }
  });

  it.each(wspoldzielonePary)('bieżące aliasy %s dostają pełną świeżą treść z jednego pobrania', async (sciezka) => {
    const magazyn = pamiec(Infinity, { zuzywajOdpowiedzi: true });
    const aliasy = doInstalacji().filter(adres => adres.split('?')[0] === sciezka);
    const tresc = fs.readFileSync(path.join(korzen, sciezka.slice(1)), 'utf8');
    const pobrane = [], odpowiedzi = [];
    const fetch = async request => {
      const u = new URL(request.url);
      if (u.pathname !== sciezka) return siec(request);
      pobrane.push(`${u.pathname}${u.search}`);
      const odpowiedz = new Response(tresc); odpowiedzi.push(odpowiedz); return odpowiedz;
    };
    const sluzba = uruchomSW({ caches: magazyn.caches, fetch });
    await sluzba.installShell();
    expect(aliasy).toHaveLength(2);
    expect(pobrane).toEqual([aliasy[0]]);
    expect(odpowiedzi[0].bodyUsed).toBe(true);
    for (const adres of aliasy) expect(await (await sluzba.readFromShellCache(new Request(`${POCHODZENIE}${adres}`))).text()).toBe(tresc);
  });

  it.each(wspoldzielonePary.flatMap(sciezka => ['1.1.104', '1.1.65'].map(wersja => [sciezka, wersja])))('dokładny alias %s z pamięci %s nie zasila adresu bez wersji', async (sciezka, wersja) => {
    const magazyn = pamiec(Infinity, { zuzywajOdpowiedzi: true });
    const wersjonowanyAlias = doInstalacji().find(adres => adres.startsWith(sciezka + '?v='));
    const staryCss = '/* niezmienna treść poprzedniego wydania */';
    await magazyn.otworz(`pwa-kalorii-shell-v${wersja}`).put(wersjonowanyAlias, new Response(staryCss));
    const swiezyCss = '/* treść z sieci dla adresu bez wersji */';
    const pobrane = [];
    const fetch = async request => {
      const u = new URL(request.url);
      if (u.pathname !== sciezka) return siec(request);
      pobrane.push(`${u.pathname}${u.search}`); return new Response(swiezyCss);
    };
    const sluzba = uruchomSW({ caches: magazyn.caches, fetch });
    await sluzba.installShell();
    // Unsafe pre-1.1.66 caches are ignored completely. The first current
    // alias in installation order must be freshly fetched; that can be the
    // versioned URL when it precedes the bare path in the production list.
    const pierwszySwiezy = wersja === '1.1.104' ? sciezka : doInstalacji().find(adres => adres.split('?')[0] === sciezka);
    expect(pobrane).toEqual([pierwszySwiezy]);
    expect(await (await sluzba.readFromShellCache(new Request(`${POCHODZENIE}${sciezka}`))).text()).toBe(swiezyCss);
    expect(await (await sluzba.readFromShellCache(new Request(`${POCHODZENIE}${wersjonowanyAlias}`))).text()).toBe(wersja === '1.1.104' ? staryCss : swiezyCss);
  });

  it.each(['/vilda_centile_charts.js', '/vilda_dob_age.js'])('starszy niezmienny alias %s nie zasila nowej wersji ani adresu bez wersji', async sciezka => {
    const magazyn = pamiec(Infinity, { zuzywajOdpowiedzi: true });
    const poprzednia = magazyn.otworz('pwa-kalorii-shell-v1.1.104');
    const biezacyAlias = doInstalacji().find(adres => adres.startsWith(sciezka + '?v='));
    const numer = Number(biezacyAlias.split('?v=')[1]);
    expect(numer).toBeGreaterThan(1);
    const staryAlias = sciezka + '?v=' + (numer - 1);
    await poprzednia.put(staryAlias, new Response('/* starszy niezmienny wpis */'));
    const pobrane = [], swieze = new Map();
    const fetch = async request => {
      const url = new URL(request.url); pobrane.push(url.pathname + url.search);
      return new Response('/* świeża bieżąca treść */');
    };
    const sluzba = uruchomSW({ caches: magazyn.caches, fetch });
    const opcje = { previousShellCaches: [poprzednia], freshResponses: swieze };
    await sluzba.fetchAndStorePrecacheUrl(staryAlias, opcje);
    expect(swieze.size, 'kopia niezmiennego wpisu nie staje się świeżą odpowiedzią').toBe(0);
    await sluzba.fetchAndStorePrecacheUrl(biezacyAlias, opcje);
    await sluzba.fetchAndStorePrecacheUrl(sciezka, opcje);
    expect(pobrane).toEqual([biezacyAlias]);
    const cache = magazyn.otworz(sw.SHELL_CACHE);
    expect(await (await cache.match(staryAlias)).text()).toBe('/* starszy niezmienny wpis */');
    for (const adres of [biezacyAlias, sciezka]) {
      expect(await (await cache.match(adres)).text(), adres).toBe('/* świeża bieżąca treść */');
    }
  });

  it.each(wspoldzielonePary.flatMap(sciezka => ['sieć', '503', 'cache.put'].map(awaria => [sciezka, awaria])))('nieudana pierwsza próba %s (%s) nie udostępnia odpowiedzi kolejnemu aliasowi', async (sciezka, awaria) => {
    const magazyn = pamiec(Infinity, { zuzywajOdpowiedzi: true });
    const cache = magazyn.otworz(sw.SHELL_CACHE), zapisz = cache.put;
    const aliasy = doInstalacji().filter(adres => adres.split('?')[0] === sciezka);
    const swieze = new Map(), pobrane = [];
    cache.put = async (adres, odpowiedz) => { if (awaria === 'cache.put' && adres === aliasy[0]) throw new Error('odrzucony pierwszy zapis'); return zapisz(adres, odpowiedz); };
    const fetch = async request => {
      const u = new URL(request.url); pobrane.push(`${u.pathname}${u.search}`);
      if (pobrane.length === 1 && awaria === 'sieć') throw new TypeError('sieć niedostępna');
      return new Response(pobrane.length === 1 ? '/* nie zapisano */' : '/* pobrano ponownie */', { status: pobrane.length === 1 && awaria === '503' ? 503 : 200 });
    };
    const sluzba = uruchomSW({ caches: magazyn.caches, fetch });
    const pierwszaProba = sluzba.fetchAndStorePrecacheUrl(aliasy[0], { freshResponses: swieze });
    if (awaria === '503') await expect(pierwszaProba).resolves.toBeUndefined();
    else await expect(pierwszaProba).rejects.toThrow(awaria === 'sieć' ? 'sieć niedostępna' : 'odrzucony pierwszy zapis');
    expect(swieze.size).toBe(0);
    await sluzba.fetchAndStorePrecacheUrl(aliasy[1], { freshResponses: swieze });
    expect(pobrane).toEqual(aliasy);
    expect(await (await cache.match(aliasy[1])).text()).toBe('/* pobrano ponownie */');
    expect(magazyn.wpisy.has(aliasy[0])).toBe(false);
  });

  it.each(dodatkoweWspoldzieloneZasoby)('świeża odpowiedź %s nie przechodzi do kolejnej instalacji', async sciezka => {
    const magazyn = pamiec(Infinity, { zuzywajOdpowiedzi: true });
    const aliasy = doInstalacji().filter(adres => adres.split('?')[0] === sciezka); let pobrania = 0;
    const fetch = async request => {
      if (new URL(request.url).pathname !== sciezka) return siec(request);
      pobrania++; return new Response(`/* świeże pobranie ${pobrania} */`);
    };
    const sluzba = uruchomSW({ caches: magazyn.caches, fetch });
    await sluzba.installShell(); await sluzba.installShell();
    expect(pobrania).toBe(2);
    for (const adres of aliasy) expect(await (await sluzba.readFromShellCache(new Request(`${POCHODZENIE}${adres}`))).text(), adres).toBe('/* świeże pobranie 2 */');
  });

  it('skrypt spoza jawnej listy nadal pobiera każdy bieżący alias osobno', async () => {
    // The last real duplicate pair is now explicitly shared. Exercise the
    // production fetch function with two keys of an existing unlisted script;
    // sharing must not silently expand to all scripts with the same pathname.
    const sciezka = '/vilda_retention.js', magazyn = pamiec(Infinity, { zuzywajOdpowiedzi: true }), pobrane = [];
    const aliasy = [sciezka, sciezka + '?v=synthetic'];
    const fetch = async request => {
      const u = new URL(request.url); if (u.pathname !== sciezka) return siec(request);
      pobrane.push(`${u.pathname}${u.search}`); return new Response(`/* osobne pobranie ${pobrane.length} */`);
    };
    const sluzba = uruchomSW({ caches: magazyn.caches, fetch });
    const freshResponses = new Map();
    for (const url of aliasy) await sluzba.fetchAndStorePrecacheUrl(url, { required: true, freshResponses });
    expect(aliasy).toHaveLength(2); expect(pobrane).toEqual(aliasy);
    for (let i = 0; i < aliasy.length; i++) expect(await (await sluzba.readFromShellCache(new Request(`${POCHODZENIE}${aliasy[i]}`))).text(), aliasy[i]).toBe(`/* osobne pobranie ${i + 1} */`);
  });

  it.each(['sieć', '503', 'cache.put'])('wymagany rdzeń vault nadal przerywa instalację po pierwszej awarii (%s)', async awaria => {
    const sciezka = '/vilda_vault.js', magazyn = pamiec(Infinity, { zuzywajOdpowiedzi: true }), pobrane = [];
    expect(sw.INSTALL_CORE_URLS).toContain(sciezka);
    const cache = magazyn.otworz(sw.SHELL_CACHE), zapisz = cache.put;
    cache.put = async (adres, odpowiedz) => { if (awaria === 'cache.put' && adres === sciezka) throw new Error('wymagany zapis odrzucony'); return zapisz(adres, odpowiedz); };
    const fetch = async request => {
      const u = new URL(request.url); if (u.pathname !== sciezka) return siec(request);
      pobrane.push(`${u.pathname}${u.search}`);
      if (awaria === 'sieć') throw new TypeError('wymagana sieć niedostępna');
      return new Response('/* nieudany rdzeń */', { status: awaria === '503' ? 503 : 200 });
    };
    await expect(uruchomSW({ caches: magazyn.caches, fetch }).installShell()).rejects.toThrow();
    expect(pobrane).toEqual([sciezka]);
    expect(magazyn.wpisy.has(sciezka)).toBe(false);
    expect(doInstalacji().filter(adres => adres.startsWith(sciezka + '?v=')).every(adres => !magazyn.wpisy.has(adres))).toBe(true);
  });

  it('aktualizacja kopiuje niezmienne wpisy ?v= z poprzedniej pamięci powłoki; dokumenty i adresy bez ?v= pobiera', async () => {
    const magazyn = pamiec();
    const stara = magazyn.otworz('pwa-kalorii-shell-v1.1.104');
    for (const adres of doInstalacji().filter(wersjonowany)) {
      if (rozmiarPliku(adres) !== null) await stara.put(adres, await siec(new Request(`${POCHODZENIE}${adres}`)));
    }
    const { pobrane, fetch } = siecLiczaca();
    await uruchomSW({ caches: magazyn.caches, fetch }).installShell();

    expect(pobrane.filter((adres) => wersjonowany(adres) && rozmiarPliku(adres) !== null), 'wpis ?v= z poprzedniej pamięci nie idzie z sieci').toEqual([]);
    expect(pobrane.length, 'dokumenty i adresy bez ?v= nadal z sieci').toBeGreaterThan(20);
    const brakujace = doInstalacji().filter((adres) => rozmiarPliku(adres) !== null && !magazyn.wpisy.has(adres));
    expect(brakujace, 'nowa pamięć powłoki ma komplet wpisów bieżących').toEqual([]);
  });

  it('pamięć sprzed SW 1.1.66 (zanim ?v= był niezmienny) nie jest źródłem kopii', async () => {
    const magazyn = pamiec();
    const stara = magazyn.otworz('pwa-kalorii-shell-v1.1.65');
    const wersjonowane = doInstalacji().filter((adres) => wersjonowany(adres) && rozmiarPliku(adres) !== null);
    for (const adres of wersjonowane) await stara.put(adres, await siec(new Request(`${POCHODZENIE}${adres}`)));
    const { pobrane, fetch } = siecLiczaca();
    await uruchomSW({ caches: magazyn.caches, fetch }).installShell();

    const zSieci = new Set(pobrane);
    expect(wersjonowane.filter((adres) => !wspoldzieloneZasoby.has(adres.split('?')[0])
      && !zSieci.has(ZASOBY_WIZYT.has(adres) ? PAKIET_WIZYT : adres)), 'każdy inny wpis ?v= ze świeżej sieci lub swojego zweryfikowanego pakietu').toEqual([]);
    expect([...zSieci].sort(), 'stara pamięć nie zastępuje świeżych odpowiedzi jawnej listy zasobów').toEqual(oczekiwanePobraniaSwiezychZasobow().sort());
    expect(pobrane.filter(arkuszEdu), 'arkusz edu pochodzi ze świeżego pobrania, nie ze starej pamięci').toEqual([aliasyEdu()[0]]);
    expect(doInstalacji().filter((adres) => rozmiarPliku(adres) !== null && !magazyn.wpisy.has(adres)), 'komplet wpisów bieżących').toEqual([]);
  });

  it('przed instalacją historia w starszych pamięciach powłoki idzie do kosza; najwyższy ?v= i adresy bez ?v= zostają', async () => {
    const magazyn = pamiec();
    const stara = magazyn.otworz('pwa-kalorii-shell-v1.1.90');
    const inna = magazyn.otworz('pwa-kalorii-runtime');
    const odp = () => new Response('', { headers: { 'x-rozmiar': '10' } });
    for (const adres of ['/a.js?v=1', '/a.js?v=3', '/a.js?v=2', '/b.css?v=7', '/index.html', '/c.js', '/d.css?v=20261001v4']) await stara.put(adres, odp());
    await inna.put('/a.js?v=1', odp());
    await uruchomSW({ caches: magazyn.caches, fetch: siec }).installShell();

    expect([...stara.wpisy.keys()].sort()).toEqual(['/a.js?v=3', '/b.css?v=7', '/c.js', '/d.css?v=20261001v4', '/index.html']);
    expect([...inna.wpisy.keys()], 'pamięć czasu działania nie jest przycinana').toEqual(['/a.js?v=1']);
  });

  it('użytkownik, któremu stara pamięć zajęła cały limit źródła, instaluje nową wersję', async () => {
    const bajtyInstalacji = doInstalacji().reduce((suma, adres) => suma + (rozmiarPliku(adres) || 0), 0);
    // Po przycięciu stara pamięć trzyma swoje wpisy bieżące, a nowa kopiuje je obok — na czas aktualizacji potrzeba
    // miejsca na dwa komplety wpisów bieżących (w Chromium ok. 2 × 47 MiB). Zmierzony przypadek: limit 1000 MiB.
    const limit = Math.round(bajtyInstalacji * 3);
    const magazyn = pamiec(limit);
    const stara = magazyn.otworz('pwa-kalorii-shell-v1.1.103');
    // Stara instalacja: wpisy bieżące, a potem historia, dopóki starczy miejsca (jak SW ≤ 1.1.104).
    const kolejka = [...doInstalacji(), ...[...PRECACHE].filter(historyczny)].filter((adres) => rozmiarPliku(adres) !== null);
    for (const adres of kolejka) {
      try { await stara.put(adres, await siec(new Request(`${POCHODZENIE}${adres}`))); } catch { break; }
    }
    expect(limit - magazyn.zajete, 'stara pamięć zajmuje prawie cały limit').toBeLessThan(bajtyInstalacji * 0.1);

    const sluzba = uruchomSW({ caches: magazyn.caches, fetch: siec });
    await expect(sluzba.installShell()).resolves.toBeUndefined();
    const brakujace = sw.INSTALL_CORE_URLS.filter((adres) => !magazyn.wpisy.has(adres));
    expect(brakujace, 'rdzeń nowej wersji w komplecie').toEqual([]);
    expect([...stara.wpisy.keys()].filter(historyczny), 'historia starej pamięci przycięta').toEqual([]);
  });
});

it('synchronizacja, wycofany dostawca fontów, Authorization i no-store zawsze pobierają świeżą odpowiedź', async () => {
  const events = {};
  let reads = 0;
  uruchomSW({ events, fetch: async (_request, options) => {
    expect(options.cache).toBe('no-store');
    return new Response(String(++reads));
  } });
  // Brak Cache Storage w tej atrapie wykrywa także niezamierzony odczyt lub zapis.
  const tests = [
    new Request('https://fonts.googleapis.com/css2?family=Inter'),
    new Request('https://fonts.gstatic.com/s/inter/test.woff2'),
    new Request('https://sync.vildasync.com/fikcyjny-test'),
    new Request('https://vilda-sync.maciej-4b9.workers.dev/fikcyjny-test'),
    new Request('https://przyklad.test/zasob', { headers: { Authorization: 'Bearer fikcyjny' } }),
    new Request('https://przyklad.test/zasob', { cache: 'no-store' }),
    new Request('https://przyklad.test/zasob', { headers: { 'cache-control': 'private, no-store' } }),
  ];
  for (const [index, request] of tests.entries()) {
    let promised;
    events.fetch({ request, respondWith(promise) { promised = promise; } });
    expect(await (await promised).text()).toBe(String(index + 1));
  }
});


it('zewnętrzny arkusz bez pinu integralności omija pamięć czasu działania', () => {
  const events = {};
  uruchomSW({ events });
  const request = new Request('https://przyklad.test/font.css');
  Object.defineProperty(request, 'destination', { value: 'style' });
  let intercepted = false;
  events.fetch({ request, respondWith() { intercepted = true; } });
  expect(intercepted).toBe(false);
});
