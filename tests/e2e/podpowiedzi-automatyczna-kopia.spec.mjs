import { expect, test } from '@playwright/test';
import { createFictionalVault, fictionalPatient, readyForPatient } from '../support/centile-live-fixture.mjs';

// Automatyczna kopia rusza sama kilka sekund po zapisie. Pobranie jej pliku nie może zamknąć listy,
// z której lekarz właśnie wybiera pacjenta. Tylko fikcyjni pacjenci.
test.use({ serviceWorkers: 'block' });
test.setTimeout(150_000);

test('automatyczna kopia po zapisie zostawia otwartą listę podpowiedzi', async ({ page }) => {
  await createFictionalVault(page, { pro: false, waitForAccountReadyBeforeReload: true });
  await page.reload({ waitUntil: 'load' });
  await readyForPatient(page);
  await page.evaluate(() => window.VildaFileExport.setAutoBackupEnabled(true));
  const download = page.waitForEvent('download', { timeout: 60_000 });
  await page.evaluate(record => window.VildaVault.savePatient(record, { dedup: false }), fictionalPatient({ firstName: 'Celina', sex: 'F' }));
  const input = page.locator('#firstName'), list = page.locator('.vilda-ac-dd');
  await input.fill('Ant');
  await expect(list.locator('.vilda-ac-nm')).toHaveText(['Fikcyjny Antoni']);
  expect((await download).suggestedFilename()).toMatch(/\.wiw$/);
  // Zamknięcie po kliknięciu „obok” jest natychmiastowe; dwie klatki wystarczą, żeby je zobaczyć.
  await page.evaluate(() => new Promise(resolve => { requestAnimationFrame(() => requestAnimationFrame(resolve)); }));
  await expect(list).toBeVisible();
  await expect(input).toBeFocused();
  // Prawdziwe kliknięcie obok nadal zamyka listę.
  await page.mouse.click(5, 400);
  await expect(list).toBeHidden();
});
