// P-KARTA-BEZ-PDF-SIATEK (decyzja właściciela 2026-12-08): Karta pacjenta nie ma już eksportu PDF siatek
// („Pobierz PDF (pełne siatki)” i okna „Eksport siatek centylowych”). Pełne siatki zostają w głównym module wzrastania.
//   KP-1 Karta (index.html), zakładka „Siatki centylowe”: siatki i dopisek są, przycisku PDF nie ma.
//   KP-2 Gabinet → Przegląd → „Siatki centylowe”: bez przycisku PDF; „Otwórz analizę trajektorii” stoi tam, gdzie
//        dotąd — zaraz po dopisku pod siatkami.
// Dane pacjentów wyłącznie FIKCYJNE; sejf zakładany na potrzeby testu.
import { expect, test } from '../support/test-czas.mjs';
import { openPatientOverview } from '../support/gabinet-visit-navigation.mjs';
import { createFictionalVault } from '../support/centile-live-fixture.mjs';
import { czekajNaPlanKonta } from '../support/sesja-czekanie.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: '2026-12-08T10:00:00Z' });

const PACJENTKA = {
  version: 1, name: 'Fikcyjna Siatka',
  user: { lastName: 'Fikcyjna', firstName: 'Siatka', sex: 'F', age: 13, ageMonths: 1, height: 160.5, weight: 84, dobISO: '2013-08-20', measuredAtISO: '2026-10-01' },
  advanced: { data: { measurements: [{ ageMonths: 153, height: 158, weight: 83.5 }, { ageMonths: 156, height: 160, weight: 84.5 }] } },
  zscore: { resultsMode: true, dataSource: 'OLAF' },
};

test.describe('Karta pacjenta bez PDF siatek', () => {
  test('KP-1: Karta — siatki bez przycisku PDF', async ({ page }) => {
    test.setTimeout(120_000);
    await page.addInitScript(() => {
      try {
        window.localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
      } catch (_) { /* brak storage — pomiń */ }
    });
    await page.goto('/index.html', { waitUntil: 'load' });
    await page.waitForFunction(() => Boolean(window.VildaVault));
    await page.evaluate(async () => window.VildaVault.createUser('E2e#KartaBezPdf!26', { label: 'e2e', iterations: 10000 }));
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => Boolean(window.VildaVault) && window.VildaVault.isUnlocked());
    await page.waitForFunction(() => !document.documentElement.classList.contains('vilda-auth-locked'));
    await czekajNaPlanKonta(page);
    await page.waitForFunction(() => Boolean(window.VildaAuthUI));
    const pid = await page.evaluate(async (p) => (await window.VildaVault.savePatient(p, { dedup: false })).patientId, PACJENTKA);
    await page.evaluate((id) => window.VildaAuthUI.showPatientCard(id), pid);
    await page.locator('.vilda-patient-tab[data-tab="traj"]').click();
    await expect(page.locator('.vilda-siatka-charts svg.vilda-patient-chart').first()).toBeVisible();
    await expect(page.locator('.vilda-patient-chart-disclaimer')).toBeVisible();
    await expect(page.locator('.vilda-siatka-pdf-btn')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /PDF/ })).toHaveCount(0);
  });

  test('KP-2: Gabinet → Przegląd — bez przycisku PDF, analiza trajektorii po dopisku', async ({ page }) => {
    test.setTimeout(240_000);
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url());
      return url.hostname === '127.0.0.1' || ['data:', 'blob:'].includes(url.protocol) ? route.continue() : route.abort();
    });
    const { frame } = await createFictionalVault(page, { shell: false, waitForAccountReadyBeforeReload: true });
    const id = await frame.evaluate(async (p) => (await window.VildaVault.savePatient(p, { dedup: false })).patientId, PACJENTKA);
    await openPatientOverview(frame, id);
    const karta = frame.locator('.vhome-native-patient-card');
    await karta.locator('.vhome-b1-nav [data-tab="traj"]').click();
    const panel = karta.locator('[role="tabpanel"][data-tab="traj"]');
    await expect(panel.locator('.vilda-siatka-charts svg.vilda-patient-chart').first()).toBeVisible();
    await expect(panel.getByRole('button', { name: 'Otwórz analizę trajektorii', exact: true })).toBeVisible();
    await expect(panel.locator(':scope.vhome-b1-centile > .vilda-patient-chart-disclaimer + .vhome-b1-centile-analysis')).toHaveCount(1);
    await expect(panel.locator('.vilda-siatka-pdf-btn')).toHaveCount(0);
    await expect(panel.getByRole('button', { name: /PDF/ })).toHaveCount(0);
  });
});
