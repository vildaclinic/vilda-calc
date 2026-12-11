// P-GH-DO-KARTY etap 4a, rata 2 (P-GH-PUNKTY-KARTA): blok „Punkty leczenia” (vilda_gh_punkty_karta.js) wczytuje się
// na żądanie, przy pierwszym pokazaniu sekcji GH w Karcie pacjenta. Test 1: PRAWDZIWY service worker ma moduł u siebie —
// instalacja online bez otwierania sekcji, zamknięcie przeglądarki i serwera, zimny start bez sieci, nowa wizyta, Karta →
// Leczenie → blok i okno punktu działają, zapis wizyty z punktem (wzór karta-rozpoznania-offline.spec.mjs). Test 2: online,
// moduł niedostępny — zero żądań przed „Leczeniem”, komunikat i „Spróbuj ponownie”, reszta sekcji działa, ponowienie
// wczytuje blok. Wszystkie osoby i punkty leczenia są fikcyjne; sejf efemeryczny.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { test as testCzas } from '../support/test-czas.mjs';
import { createFictionalVault, fictionalPatient, fixturePreferences, readyForPatient } from '../support/centile-live-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { startPwaUpdateServer } from '../support/pwa-update-server.mjs';
import { chooseGhTab, showGhBlock } from '../support/gh-punkty-karta-r3.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PASSWORD = 'E2e#SiatkaNowyPomiar!2026';
const MODULE = 'vilda_gh_punkty_karta.js';
const NATIVE = '.vhome-native-patient-card';
const GH = `${NATIVE} [data-treatment-root] [data-treatment-module="gh-igf"]`;
const BLOCK = `${GH} .vpt-ghp`;
const DIALOG = '#vhomeGhPointDialog';
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

const point = (id, type, ageYears, ageMonths, weight, height, mgPerDay) => ({ id, type, ageYears, ageMonths, weight, height,
  boneAge: null, dose: mgPerDay / weight, doseUnit: 'mg/kg/d', drug: 'Omnitrope 10 mg', program: 'SNP', igf1: null,
  igf1Unit: 'ng/mL', igf1DaysSinceDose: null, doseAbs: mgPerDay });
const POINTS = [point('fikc-offline-1', 'start', 9, 3, 26, 130, 0.8), point('fikc-offline-2', 'continue', 10, 3, 29, 136, 0.9),
  point('fikc-offline-3', 'continue', 11, 3, 33, 142, 1.0), point('fikc-offline-4', 'continue', 12, 3, 38, 149, 1.1)];
function patient() {
  const value = fictionalPatient({ firstName: 'Punkty-Offline', age: 13, height: 158, weight: 46 });
  value.ghTherapyPoints = POINTS;
  return value;
}

// Adres modułu: najwyższa wersja w precache service workera; Karta (vilda_patient_treatment_ui.js) prosi o ten sam adres.
function moduleResource() {
  const worker = fs.readFileSync(path.join(root, 'service-worker-kalorii.js'), 'utf8');
  const host = fs.readFileSync(path.join(root, 'vilda_patient_treatment_ui.js'), 'utf8');
  const versions = [...worker.matchAll(new RegExp("'/" + MODULE.replaceAll('.', '\\.') + "\\?v=(\\d+)'", 'g'))].map(m => Number(m[1]));
  if (!versions.length) throw new Error(`Brak wersji ${MODULE} w precache`);
  const url = '/' + MODULE + '?v=' + Math.max(...versions);
  if (!host.includes("'" + url.slice(1) + "'")) throw new Error(`Karta nie ładuje ${url}`);
  return { url, sha256: digest(fs.readFileSync(path.join(root, MODULE))) };
}
async function measure(page, height, weight) {
  for (const [field, value] of [['#weight', weight], ['#height', height]]) {
    await page.locator(field).fill(value); await page.locator(field).dispatchEvent('change');
  }
  await page.locator('#height').blur();
  await page.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready);
}
async function openTreatment(page) {
  await page.locator('#vhomeGabinetHeader').getByRole('tab', { name: 'Przegląd', exact: true }).click();
  await expect(page.locator(NATIVE)).toBeVisible();
  await page.locator(`${NATIVE} .vhome-b1-nav [data-tab="treatment"]`).click();
  await expect(page.locator(GH)).toBeVisible();
  await showGhBlock(page); // zakładka „Punkty leczenia” karty GH (decyzje 2026-12-09)
}

test.describe('PWA', () => {
  test.use({ serviceWorkers: 'allow', reducedMotion: 'reduce' });

  test('blok i okno punktu leczenia działają przy pierwszym otwarciu „Leczenia” po zimnym starcie bez sieci', async ({ playwright, browserName, launchOptions }) => {
    test.setTimeout(240_000);
    const expected = moduleResource();
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'vilda-gh-punkty-offline-'));
    const server = await startPwaUpdateServer();
    let serverStopped = false, context;
    const launch = offline => playwright[browserName].launchPersistentContext(profile, {
      ...launchOptions, viewport: { width: 1280, height: 900 }, baseURL: server.origin,
      locale: 'pl-PL', timezoneId: 'Europe/Warsaw', serviceWorkers: 'allow', offline, reducedMotion: 'reduce',
    });
    try {
      context = await launch(false);
      const installer = context.pages()[0] || await context.newPage();
      await installer.goto('/tests/fixtures/service-worker-runner.html');
      await installer.evaluate(async () => {
        const registration = await navigator.serviceWorker.register('/service-worker-kalorii.js', { scope: '/' });
        const worker = registration.installing || registration.waiting || registration.active;
        if (!['activated', 'redundant'].includes(worker.state)) await new Promise(resolve => {
          worker.addEventListener('statechange', () => {
            if (['activated', 'redundant'].includes(worker.state)) resolve();
          });
        });
        if (worker.state !== 'activated') throw new Error('Production service worker did not activate');
      });
      // Moduł jest w pamięci service workera pod własnym adresem, bajt w bajt — zanim aplikacja o niego poprosi.
      const cached = await installer.evaluate(async url => {
        const response = await caches.match(url);
        if (!response?.ok) return { url, sha256: null };
        const bytes = await crypto.subtle.digest('SHA-256', await response.arrayBuffer());
        return { url, sha256: [...new Uint8Array(bytes)].map(byte => byte.toString(16).padStart(2, '0')).join('') };
      }, expected.url);
      expect(cached).toEqual(expected);

      const fixture = await createFictionalVault(installer);
      const pid = await installer.evaluate(async value => (await window.VildaVault.savePatient(value, { dedup: false })).patientId, patient());
      // Online sekcji GH nie otwieramy ani razu: moduł nie trafia do pamięci przeglądarki inną drogą niż instalacja.
      expect(fixture.ids.a).toBeTruthy();
      expect(await installer.evaluate(() => typeof window.VildaGhPunktyKarta)).toBe('undefined');
      await installer.evaluate(() => window.VildaVault.lock('manual'));
      await installer.waitForFunction(() => window.VildaVault && !window.VildaVault.isUnlocked());
      await context.close(); context = null;
      await server.close(); serverStopped = true;
      expect(await fetch(server.origin + '/index.html', { signal: AbortSignal.timeout(3000) })
        .then(() => false, () => true)).toBe(true);

      context = await launch(true);
      const page = context.pages()[0] || await context.newPage();
      const fromWorker = new Map(), errors = [];
      page.on('response', response => {
        const url = new URL(response.url());
        if (url.origin === server.origin) fromWorker.set(url.pathname + url.search, response.fromServiceWorker());
      });
      page.on('pageerror', error => errors.push(error.message));
      await fixturePreferences(page);
      await page.goto('/index.html', { waitUntil: 'load' });
      await page.waitForFunction(() => window.VildaVault && window.VildaAuthUI?.isBootReady());
      const auth = page.locator('#vilda-auth-ui-root');
      await auth.getByRole('button', { name: /Fikcyjny sejf testu panelu siatek/ }).click();
      await auth.locator('input[type=password]').fill(PASSWORD);
      await auth.getByRole('button', { name: 'Zaloguj się', exact: true }).click();
      await readyForPatient(page);
      expect(await page.evaluate(() => fetch('/__gh-punkty-offline-' + Date.now()).then(() => false, () => true))).toBe(true);

      await openPatientOverview(page, pid);
      await openVisitAnalysis(page, 'new');
      await measure(page, '160.4', '47.6');
      const visitId = await page.evaluate(id => window.VildaHomeEncounter.state(id).visitId, pid);
      expect(fromWorker.has(expected.url), 'kontrola: przed „Leczeniem” modułu nie pobrano').toBe(false);
      await openTreatment(page);
      const block = page.locator(BLOCK);
      await expect(block).toBeVisible({ timeout: 15_000 });
      await expect(page.locator(`${GH} .vpt-gh-points-state`)).toHaveCount(0);
      expect(fromWorker.get(expected.url), expected.url + ' z pamięci service workera').toBe(true);
      await expect(block).toHaveAttribute('data-gh-points', 'wizyta');
      await expect(block.locator('tbody tr').first()).toContainText('12 l. 3 mies.');

      await block.getByRole('button', { name: 'Dodaj punkt z tej wizyty' }).click();
      const dialog = page.locator(DIALOG);
      await expect(dialog).toBeVisible();
      await dialog.getByRole('button', { name: 'Dalej', exact: true }).click();
      await expect(dialog.getByLabel('Dawka podawana (mg/dobę)')).toHaveValue('1,1');
      await dialog.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();
      await expect(dialog).toHaveCount(0);
      await expect.poll(async () => page.evaluate(async ({ id, visit }) => {
        const row = (await window.VildaVault.getPatientVisits(id)).find(entry => entry.visitId === visit);
        return row ? (row.payload.ghTherapyPoints || []).map(p => [p.type, p.doseAbs, p.height, p.weight]).slice(4) : null;
      }, { id: pid, visit: visitId }), { timeout: 20_000 }).toEqual([['continue', 1.1, 160.4, 47.6]]);
      await expect(page.locator(`${BLOCK} .vpt-ghp-status`)).toContainText('Zapisano punkt „Kontynuacja leczenia”');
      expect(errors).toEqual([]);
    } finally {
      if (context) await context.close();
      if (!serverStopped) await server.close();
      fs.rmSync(profile, { recursive: true, force: true });
    }
  });
});

testCzas.describe('Online', () => {
  testCzas.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, viewport: { width: 1440, height: 1000 },
    chwila: '2026-12-03T10:00:00Z' });

  testCzas('online: moduł pobiera się dopiero przy „Leczeniu”; błąd wczytania → komunikat i „Spróbuj ponownie”, reszta sekcji działa', async ({ page }) => {
    testCzas.setTimeout(240_000);
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      return url.hostname === '127.0.0.1' || ['data:', 'blob:'].includes(url.protocol) ? route.continue() : route.abort();
    });
    const fixture = await createFictionalVault(page, { shell: false, waitForAccountReadyBeforeReload: true });
    const pid = await fixture.frame.evaluate(async value => (await window.VildaVault.savePatient(value, { dedup: false })).patientId, patient());
    // Trasa po setup (późniejsza ma pierwszeństwo): pierwsze żądanie modułu kończy się błędem sieci, kolejne przechodzą.
    const requests = [];
    let fail = true;
    await page.route(`**/${MODULE}*`, route => {
      requests.push(new URL(route.request().url()).pathname);
      return fail ? route.abort('internetdisconnected') : route.continue();
    });
    await openPatientOverview(page, pid);
    await page.locator('#vhomeGabinetHeader').getByRole('tab', { name: 'Przegląd', exact: true }).click();
    await expect(page.locator(NATIVE)).toBeVisible();
    // Ukryta zakładka „Leczenie” jest zbudowana, ale bez widocznej sekcji GH moduł nie jest pobierany.
    await expect.poll(() => page.evaluate(() => document.querySelectorAll('[data-treatment-gh-points]').length)).toBeGreaterThan(0);
    expect(requests).toEqual([]);

    await page.locator(`${NATIVE} .vhome-b1-nav [data-tab="treatment"]`).click();
    const section = page.locator(GH);
    // Reszta sekcji działa: nagłówek z listy. Zakładki karty GH (decyzje 2026-12-09): „Przegląd” na start, moduł bloku
    // pobierany dopiero przy pokazaniu zakładki „Punkty leczenia” albo „Wydanie leku”.
    await expect(section.locator('.vpt-heading .vpt-meta')).toHaveText('Program lekowy SNP · od 9 l. 3 mies. · 4 punkty leczenia');
    expect(requests).toEqual([]);
    await chooseGhTab(page, 'Punkty leczenia');
    await expect(section.locator('[data-treatment-gh-points] .vpt-gh-points-state')).toHaveText('Nie udało się wczytać punktów leczenia. Sprawdź połączenie i spróbuj ponownie.');
    expect(requests).toHaveLength(1);
    await expect(section.getByRole('button', { name: 'Spróbuj ponownie' })).toHaveCount(1);
    await expect(page.locator(BLOCK)).toHaveCount(0);
    // Blok „Dawka i wydanie leku” (etap 3) zależy od modułu punktów; w swojej zakładce — własny komunikat i jedno
    // „Spróbuj ponownie” (blok punktów jest w innej, ukrytej zakładce).
    await chooseGhTab(page, 'Wydanie leku');
    await expect(section.locator('[data-treatment-gh-wydanie]')).toHaveText(/^Nie udało się wczytać kalkulatora dawki\. Sprawdź połączenie i spróbuj ponownie\./);
    expect(requests).toHaveLength(2);
    await expect(section.getByRole('button', { name: 'Spróbuj ponownie' })).toHaveCount(1);
    expect(await page.evaluate(m => document.querySelectorAll(`script[src*="${m}"]`).length, MODULE)).toBe(0);

    fail = false;
    await section.getByRole('button', { name: 'Spróbuj ponownie' }).click();
    await expect(section.locator('[data-treatment-gh-wydanie] .vpt-gw')).toBeVisible();
    expect(requests).toHaveLength(3);
    await chooseGhTab(page, 'Punkty leczenia');
    await expect(page.locator(BLOCK)).toBeVisible();
    await expect(page.locator(`${BLOCK} .vpt-ghp-meta`)).toContainText('4 punkty leczenia · najnowsze na górze');
    // Przełączenie zakładek nie pobiera modułu ponownie; w dokumencie jest jeden <script>.
    await page.locator(`${NATIVE} .vhome-b1-nav [data-tab="antro"]`).click();
    await page.locator(`${NATIVE} .vhome-b1-nav [data-tab="treatment"]`).click();
    await expect(page.locator(BLOCK)).toBeVisible();
    expect(requests).toHaveLength(3);
    expect(await page.evaluate(m => document.querySelectorAll(`script[src*="${m}"]`).length, MODULE)).toBe(1);
  });
});
