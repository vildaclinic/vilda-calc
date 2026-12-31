import { expect, test } from '@playwright/test';
import { createFictionalVault, loadPatient } from '../support/centile-live-fixture.mjs';

// Lekarz odświeża stronę i od razu wraca na „Analizę”, zanim minie pauza zapisu po odtworzeniu sesji.
// Kafle z kompletnymi danymi mają się same włączyć, bez zmiany w formularzu. Tylko fikcyjny pacjent.
test.use({ serviceWorkers: 'block' });
test.setTimeout(150_000);

test('kafle „Pozostałe pomiary i narzędzia” włączają się po końcu odtwarzania sesji', async ({ page }) => {
  const { ids } = await createFictionalVault(page, { waitForAccountReadyBeforeReload: true, autoBackup: false });
  await loadPatient(page, ids.a, 'restore');
  await page.reload({ waitUntil: 'load' });
  const analysis = page.locator('#vhomeGabinetHeader').getByRole('tab', { name: 'Analiza', exact: true });
  await expect(analysis).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready);
  // Ta sama pauza, którą ustawia odtworzenie, tylko dłuższa: test nie zależy od szybkości komputera.
  await page.evaluate(() => window.VildaPersistence.pauseAutosave(4000));
  await analysis.click();
  await page.locator('#vhomeOtherToolsToggle').click();
  const tiles = page.locator('#vhomeOtherToolsGrid [data-home-tool]');
  await expect(tiles).toHaveCount(8);
  expect(await page.evaluate(() => window.VildaPersistence.isAutosaveSuppressed())).toBe(true);
  await expect(tiles.first()).toBeDisabled();
  await page.waitForFunction(() => !window.VildaPersistence.isAutosaveSuppressed());
  await expect(page.locator('#vhomeOtherToolsGrid [data-home-tool]:enabled')).toHaveCount(8);
  await expect(tiles.filter({ hasText: 'Uzupełnij dane wizyty' })).toHaveCount(0);
  await expect(page.locator('#vhomeGenerateCharts')).toBeEnabled();
});
