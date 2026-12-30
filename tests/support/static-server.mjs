import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const host = '127.0.0.1';
const port = Number(process.env.PORT || 4173);

const contentTypes = new Map([
  ['.css', 'text/css; charset=utf-8'],
  ['.html', 'text/html; charset=utf-8'],
  ['.ico', 'image/x-icon'],
  ['.jpeg', 'image/jpeg'],
  ['.jpg', 'image/jpeg'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.mjs', 'text/javascript; charset=utf-8'],
  ['.png', 'image/png'],
  ['.svg', 'image/svg+xml'],
  ['.txt', 'text/plain; charset=utf-8'],
  ['.webp', 'image/webp'],
  ['.xml', 'application/xml; charset=utf-8']
]);

const serviceWorkerPath = path.join(root, 'service-worker-kalorii.js');

// P-SW rata 1: e2e strategii cache potrzebuje zasobu, którego treść zmienia się przy każdym pobraniu
// z serwera („licznik N” per pełny adres), oraz wersji SW podanej w adresie (przejście N → N+1).
// `/__test-zmienny.js` jest w ścieżkach powłoki testowego SW, `/__test-zmienny-runtime.js` — nie.
const licznikiZmiennych = new Map();

// P-SW-PRECACHE: e2e migracji sprawdza, które adresy z ?v= poszły z sieci (a nie z kopii poprzedniej pamięci powłoki).
// /__test-pobrania oddaje listę obsłużonych plików z ?v= od ostatniego /__test-pobrania?reset=1.
let pobraniaWersjonowane = [];

function createE2eServiceWorker(source, wersja) {
  // The production pack guard requires every authenticated module in CORE.
  // Keep that exact block while trimming unrelated shell assets for these tests.
  const clinicalWorkspace = source.match(/  \/\/ BEGIN CLINICAL WORKSPACE PRECACHE V1[\s\S]*?  \/\/ END CLINICAL WORKSPACE PRECACHE V1/);
  if (!clinicalWorkspace) throw new Error('Test service worker requires the complete clinical workspace precache block.');
  // The visit/home UI pack has the same production requirement: its pinned
  // URLs must stay in CORE even when this fixture trims unrelated assets.
  const visitPack = source.match(/const VISIT_UI_PRECACHE_PACK = Object\.freeze\((\{[\s\S]*?\})\);/);
  if (!visitPack) throw new Error('Test service worker requires the visit UI precache configuration.');
  const expectedVisitPaths = new Set([
    '/inter-font.css', '/vilda_ui_intents.js', '/vilda_przerwana_praca.js', '/vilda_clear_recovery.js', '/vilda_wejscie.js', '/vilda_wejscie.css',
    '/inline_o_aplikacji_00.css', '/o-aplikacji.js',
    '/inline_kontakt_00.css', '/kontakt.js',
    '/vilda_patient_record_crypto.js', '/vilda_patient_record_history.js', '/vilda_sync_epoch.js', '/vilda_epoch_sync.js', '/vilda_spreadsheet_export.js',
    '/vilda_docpro_visit_guard.js', '/vilda_skok_docpro.js', '/vilda_otylosc_leki_dane.js', '/vilda_otylosc_karta_ui.js', '/vilda_otylosc_wpisy.js',
    '/vilda_visit_context.js', '/vilda_visit_history_ui.js', '/vilda_visit_history_ui.css',
    '/vilda_home_workspace.js', '/vilda_home_workspace.css',
    '/vilda_home_perinatal.js', '/vilda_sga_birth_results.css', '/vilda_patient_sga_ui.css',
    '/vilda_home_growth.js', '/vilda_home_growth_views.js', '/vilda_home_growth_views.css', '/vilda_home_growth_charts.js',
    '/vilda_home_diet.js', '/vilda_home_diet_bmi.css', '/vilda_home_diet.css',
    '/vilda_home_dialog_history.js', '/vilda_home_patient_data.js', '/vilda_home_patient_note_host.js', '/vilda_home_patient_note_host.css', '/vilda_home_patient.js', '/vilda_home_patient.css',
    '/vilda_home_patient_native.js', '/vilda_home_patient_native.css', '/vilda_home_patient_native_note.js',
    '/vilda_patient_treatment_ui.js', '/vilda_patient_treatment_ui.css', '/vilda_gh_punkty_karta.js', '/vilda_gh_wydanie.js', '/vilda_gh_wydanie_karta.js', '/vilda_gh_kalkulator.js', '/vilda_gh_kalkulator.css', '/vilda_gh_programy_dane.js', '/vilda_gh_wskazniki.js',
    '/vilda_icd10_pl_data.js', '/vilda_icd10_search.js', '/vilda_icd10_favorites.js', '/vilda_icd10_picker.js', '/vilda_icd10_picker.css',
    '/vilda_home_reminders.js', '/vilda_home_reminders.css', '/vilda_home_reminders_runtime.js',
    '/vilda_home_gabinet.css', '/vilda_home_gabinet_start.css', '/vilda_home_gabinet_quick.js',
    '/vilda_home_gabinet_start.js', '/vilda_home_encounter.js', '/vilda_home_gabinet.js',
    '/vilda_home_visit_scene.css', '/vilda_home_visit_detail.css', '/vilda_home_visit_projection.js',
    '/vilda_home_visit_scene.js', '/vilda_home_visit_detail.js', '/vilda_home_visit_history.js',
    '/vilda_home_visit_comparison_model.js', '/vilda_home_comparison_clinical.js',
    '/vilda_home_visit_comparison.js', '/vilda_home_visit_comparison.css',
    '/vilda_home_tools.css', '/vilda_home_tools.js', '/vilda_home_tools_vitals.js',
    '/vilda_home_tools_anthropometry.js', '/vilda_home_tools_nutrition.js', '/vilda_home_tools_intake.js',
  ]);
  const visitFiles = JSON.parse(visitPack[1]).files;
  const visitUrls = Array.isArray(visitFiles) ? visitFiles.map(file => file?.url) : [];
  const visitPaths = visitUrls.map(url => typeof url === 'string' && /^\/[A-Za-z0-9_-]+\.(?:js|css)\?v=[1-9][0-9]*$/.test(url)
    ? url.split('?')[0] : null);
  if (visitUrls.length !== expectedVisitPaths.size || new Set(visitPaths).size !== expectedVisitPaths.size
    || visitPaths.some(resource => !expectedVisitPaths.has(resource)))
    throw new Error(`Test service worker requires exactly the ${expectedVisitPaths.size} versioned UI resources.`);
  const visitCore = visitUrls.map(url => '  ' + JSON.stringify(url) + ',').join('\n');
  const zWersja = wersja && /^[0-9A-Za-z.-]{1,32}$/.test(wersja)
    ? source.replace(/const SW_VERSION = '[^']*';/, `const SW_VERSION = '${wersja}';`)
    : source;
  return zWersja
    .replace(
      /const CORE_SHELL_URLS = \[[\s\S]*?\n\];/,
      "const CORE_SHELL_URLS = [\n  ROOT_DOCUMENT,\n  '/manifest.json',\n  '/style.css',\n" + clinicalWorkspace[0] + '\n' + visitCore + '\n];'
    )
    .replace(
      /const OPTIONAL_DOCUMENTS = \[[\s\S]*?\n\];/,
      'const OPTIONAL_DOCUMENTS = [];'
    )
    .replace(
      /const OPTIONAL_ASSETS = \[[\s\S]*?\n\];/,
      "const OPTIONAL_ASSETS = ['/__test-zmienny.js?v=0'];"
    );
}

function resolveRequestPath(requestUrl) {
  const pathname = decodeURIComponent(new URL(requestUrl || '/', `http://${host}`).pathname);
  const requested = pathname === '/' ? '/index.html' : pathname;
  const absolutePath = path.resolve(root, `.${requested}`);
  return absolutePath === root || absolutePath.startsWith(`${root}${path.sep}`)
    ? absolutePath
    : null;
}

const server = http.createServer((request, response) => {
  const requestUrl = new URL(request.url || '/', `http://${host}`);
  const pathname = decodeURIComponent(requestUrl.pathname);
  if (pathname === '/__test-zmienny.js' || pathname === '/__test-zmienny-runtime.js') {
    const klucz = `${pathname}${requestUrl.search}`;
    const n = (licznikiZmiennych.get(klucz) || 0) + 1;
    licznikiZmiennych.set(klucz, n);
    response.writeHead(200, { 'Cache-Control': 'no-cache', 'Content-Type': 'text/javascript; charset=utf-8' });
    response.end(`// licznik ${n}\n`);
    return;
  }
  if (pathname === '/__test-licznik') {
    const klucz = requestUrl.searchParams.get('u') || '';
    response.writeHead(200, { 'Cache-Control': 'no-store', 'Content-Type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify({ n: licznikiZmiennych.get(klucz) || 0 }));
    return;
  }
  if (pathname === '/__test-pobrania') {
    if (requestUrl.searchParams.has('reset')) pobraniaWersjonowane = [];
    response.writeHead(200, { 'Cache-Control': 'no-store', 'Content-Type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify({ zWersja: pobraniaWersjonowane }));
    return;
  }
  if (pathname === '/__test-service-worker-kalorii.js') {
    fs.readFile(serviceWorkerPath, 'utf8', (readError, source) => {
      if (readError) {
        response.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        response.end('Cannot read service worker');
        return;
      }

      let fixture;
      try {
        fixture = createE2eServiceWorker(source, requestUrl.searchParams.get('wersja'));
      } catch (error) {
        // A fixture contract failure must fail this request, not terminate the
        // shared E2E server and turn unrelated tests into connection failures.
        response.writeHead(500, { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain; charset=utf-8' });
        response.end('Invalid service worker fixture: ' + error.message);
        return;
      }
      response.writeHead(200, {
        'Cache-Control': 'no-store',
        'Content-Type': 'text/javascript; charset=utf-8',
        'Service-Worker-Allowed': '/'
      });
      response.end(fixture);
    });
    return;
  }

  const absolutePath = resolveRequestPath(request.url);
  if (!absolutePath) {
    response.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Forbidden');
    return;
  }

  fs.stat(absolutePath, (statError, stats) => {
    if (statError || !stats.isFile()) {
      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Not found');
      return;
    }

    if (requestUrl.searchParams.has('v')) pobraniaWersjonowane.push(`${pathname}${requestUrl.search}`);
    response.writeHead(200, {
      'Cache-Control': 'no-cache',
      'Content-Type': contentTypes.get(path.extname(absolutePath).toLowerCase()) || 'application/octet-stream'
    });
    fs.createReadStream(absolutePath).pipe(response);
  });
});

server.listen(port, host, () => {
  // Rzeczywisty port — przy PORT=0 wybiera go system (P-SW-DOCPRO: test offline stawia własny serwer).
  process.stdout.write(`vilda-calc test server: http://${host}:${server.address().port}\n`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
