import { expect, test } from '@playwright/test';

// Gość w powłoce: ramka Startu wczytana przed „Korzystaj bez logowania” w powłoce
// przechodzi na obliczenia Free, kończy startowe odtworzenie sesji i nie trzyma
// bramki aktualizacji w stanie wczytywania. Dane fikcyjne.
test.use({ serviceWorkers: 'block' });

test('ramka Startu po wyborze gościa w powłoce liczy w trybie Free i zapisuje sesję', async ({ page }) => {
  test.setTimeout(90_000);
  await page.addInitScript(() => {
    localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
    localStorage.setItem('analyticsConsent', 'denied');
  });
  await page.goto('/app.html', { waitUntil: 'load' });
  const ramkaStartu = page.locator('iframe.app-pane[src*="index.html"]');
  await expect(ramkaStartu).toHaveCount(1, { timeout: 30_000 });
  const start = await (await ramkaStartu.elementHandle()).contentFrame();
  await start.waitForFunction(() => window.VildaGrowthMode?.pending?.() === true, null, { timeout: 30_000 });

  await page.getByRole('button', { name: 'Korzystaj bez logowania', exact: true }).first().click();
  await page.waitForFunction(() => !document.documentElement.classList.contains('vilda-auth-locked'));
  await page.evaluate(() => { location.hash = '#/ustawienia'; });
  await expect(page.locator('iframe.app-pane[src*="ustawienia.html"]')).toBeVisible({ timeout: 30_000 });
  await page.evaluate(() => { location.hash = '#/start'; });
  await expect(ramkaStartu).toBeVisible({ timeout: 30_000 });

  await start.waitForFunction(() => window.VildaGrowthMode?.free?.() === true, null, { timeout: 30_000 });
  await expect(start.locator('#growthCalculationsSection')).toHaveCount(1, { timeout: 30_000 });
  await expect.poll(() => start.evaluate(() => window.VildaDataImportExport.isMainSessionRestorePending())).toBe(false);
  await expect.poll(() => page.evaluate(() => window.VildaServiceWorkerClientLifecycle.updateBannerGateReasons()),
    { timeout: 30_000 }).toEqual([]);

  // Kolejne zapisy sesji w ramce trafiają do magazynu karty.
  const zapisz = (wiek) => start.evaluate((wartosc) => {
    const pole = document.getElementById('age');
    pole.value = wartosc;
    pole.dispatchEvent(new Event('input', { bubbles: true }));
    return window.vildaSession.saveNow({ force: true });
  }, wiek);
  expect(await zapisz('11')).toBe(true);
  expect(await zapisz('12')).toBe(true);
  expect(await start.evaluate(() => Number(window.VildaPersistence.readMainSession()?.user?.age))).toBe(12);
});
