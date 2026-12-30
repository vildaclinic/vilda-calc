// P-OTYLOSC-DO-KARTY, etap 4, PR C: „+ Kontynuacja” z pomiarem wizyty bez sieci. PRAWDZIWY service worker: instalacja, aktualizacja do
// następnej wersji, zamknięcie przeglądarki i serwera, zimny start offline, nowa wizyta i wpis. Osoby i wpisy WYŁĄCZNIE fikcyjne.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { FICTIONAL_VAULT_PASSWORD, createFictionalVault, fixturePreferences, readyForPatient } from '../support/centile-live-fixture.mjs';
import { openPatientOverview } from '../support/gabinet-visit-navigation.mjs';
import { dodaj, komunikaty, nowaWizyta, okno, wiersz, zakonczPoZmianie, zapisana, zapiszOkno } from '../support/otylosc-kontynuacja.mjs';
import { wSejfie } from '../support/otylosc-lustro.mjs';
import { OTYLOSC, leczenie, nastolatek } from '../support/otylosc-sekcja.mjs';
import { startPwaUpdateServer } from '../support/pwa-update-server.mjs';

test.use({ serviceWorkers: 'allow', reducedMotion: 'reduce' });

test('po aktualizacji service workera i zimnym starcie bez sieci: wpis z pomiarem nowej wizyty zapisuje się razem z nią', async ({ playwright, browserName, launchOptions }) => {
  test.setTimeout(240_000);
  const profil = fs.mkdtempSync(path.join(os.tmpdir(), 'vilda-kontynuacja-offline-')), serwer = await startPwaUpdateServer();
  let zatrzymany = false, context;
  const start = (offline) => playwright[browserName].launchPersistentContext(profil, { ...launchOptions, viewport: { width: 1280, height: 900 }, baseURL: serwer.origin,
    locale: 'pl-PL', timezoneId: 'Europe/Warsaw', serviceWorkers: 'allow', offline, reducedMotion: 'reduce' });
  try {
    context = await start(false);
    const strona = context.pages()[0] || await context.newPage();
    await strona.goto('/tests/fixtures/service-worker-runner.html');
    const stara = serwer.cacheName();
    await strona.evaluate(async () => {
      const r = await navigator.serviceWorker.register('/service-worker-kalorii.js', { scope: '/' }), sw = r.installing || r.waiting || r.active;
      if (!['activated', 'redundant'].includes(sw.state)) await new Promise((ok) => { sw.addEventListener('statechange', () => { if (['activated', 'redundant'].includes(sw.state)) ok(); }); });
      if (sw.state !== 'activated') throw new Error('Service worker się nie zainstalował');
    });
    const nowa = serwer.deployNextVersion();
    await strona.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
    await expect.poll(() => strona.evaluate(async () => {
      const r = await navigator.serviceWorker.getRegistration();
      if (r.waiting) r.waiting.postMessage({ type: 'SKIP_WAITING' });
      return caches.keys();
    }), { timeout: 90_000 }).not.toContain(stara);
    expect(await strona.evaluate(() => caches.keys())).toContain(nowa);

    await createFictionalVault(strona);
    const id = await strona.evaluate(async (p) => (await window.VildaVault.savePatient(p, { dedup: false })).patientId, nastolatek({ otylosc: OTYLOSC }));
    await strona.evaluate(() => window.VildaVault.lock('manual'));
    await strona.waitForFunction(() => window.VildaVault && !window.VildaVault.isUnlocked());
    await context.close(); context = null;
    await serwer.close(); zatrzymany = true;

    context = await start(true);
    const page = context.pages()[0] || await context.newPage(), bledy = [];
    page.on('pageerror', (e) => bledy.push(e.message));
    await fixturePreferences(page);
    await page.goto('/index.html', { waitUntil: 'load' });
    await page.waitForFunction(() => window.VildaVault && window.VildaAuthUI?.isBootReady());
    const logowanie = page.locator('#vilda-auth-ui-root');
    await logowanie.getByRole('button', { name: /Fikcyjny sejf testu panelu siatek/ }).click();
    await logowanie.locator('input[type=password]').fill(FICTIONAL_VAULT_PASSWORD);
    await logowanie.getByRole('button', { name: 'Zaloguj się', exact: true }).click();
    await readyForPatient(page);
    expect(await page.evaluate(() => fetch('/__kontynuacja-offline-' + Date.now()).then(() => false, () => true))).toBe(true);

    await openPatientOverview(page, id);
    await leczenie(page);
    await nowaWizyta(page, id, '67.4', '151.6');
    await dodaj(page);
    await expect(okno(page).getByRole('radio', { name: 'Z tej wizyty' })).toHaveAttribute('aria-checked', 'true');
    await expect(okno(page).locator('.vdo-skad-pomiar')).toContainText('67,4 kg · 151,6 cm');
    await zapiszOkno(page);
    await zapisana(page, id);
    const dzien = await page.evaluate((i) => window.VildaVault.getPatientVisits(i).then((w) => w.map((x) => x.clinicalDateISO).sort().pop()), id);
    await expect(wiersz(page, dzien)).toContainText('ta wizyta');
    await expect(komunikaty(page)).toContainText('Dodano wpis z ');
    await zakonczPoZmianie(page, id); // lista leczenia trafia do wizyty z jej zwykłym zapisem
    const { wizyty } = await wSejfie(page, id);
    expect([wizyty.length, wizyty[1].masa, wizyty[1].lista.at(-1)]).toEqual([2, 67.4, `continue ${dzien}`]);
    expect(bledy).toEqual([]);
  } finally {
    if (context) await context.close();
    if (!zatrzymany) await serwer.close();
    fs.rmSync(profil, { recursive: true, force: true });
  }
});
