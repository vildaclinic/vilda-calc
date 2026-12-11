import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault, shellFrame } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';

// P-WYJSCIE-W-APLIKACJI: „Wychodzę” in DocPro's professional confirmation stays in the app. It used to go to the
// server root ("/"), which on GitHub Pages is outside /vilda-calc/ and inside a shell pane replaced DocPro with it.
test.use({ serviceWorkers: 'block' });
test.setTimeout(120_000);

test('samodzielny DocPro: „Wychodzę” otwiera stronę główną aplikacji adresem względnym', async ({ page }) => {
  await createFictionalVault(page);
  await page.goto('/docpro.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaAuthUI?.isBootReady() && window.VildaVault?.isUnlocked());
  const exit = page.locator('#professionalExitBtn');
  // DocPro mounts the confirmation after auth restoration.
  await expect(exit).toBeVisible();
  await exit.click();
  // The test server serves the app at the root, so "/" and "index.html" differ only in the address.
  await expect(page).toHaveURL(/\/index\.html$/);
});

test('DocPro w powłoce: „Wychodzę” przełącza powłokę na Start, a po powrocie DocPro pyta ponownie', async ({ page }) => {
  await createFictionalVault(page, { shell: true });
  const menu = await visibleChromeMenu(page);
  await menu.locator('a[href="docpro.html"]').click();
  const docpro = await shellFrame(page, 'DocPro');
  await docpro.waitForFunction(() => window.VildaAuthUI?.isBootReady() && window.VildaVault?.isUnlocked());
  const exit = docpro.locator('#professionalExitBtn');
  await expect(exit).toBeVisible();
  const paneUrl = docpro.url();
  const paneLoads = [];
  page.on('framenavigated', frame => { if (frame === docpro) paneLoads.push(frame.url()); });

  await exit.click();
  await expect(page).toHaveURL(/\/app\.html#\/start$/);
  await expect.poll(() => page.evaluate(() => window.VildaShell.getCurrentRoute())).toBe('start');
  // The pane keeps its document: DocPro never navigated away from its own page.
  expect(docpro.isDetached()).toBe(false);
  expect(docpro.url()).toBe(paneUrl);
  expect(await docpro.evaluate(() => location.pathname)).toBe('/docpro.html');
  expect(paneLoads).toEqual([]);

  // Back in DocPro the confirmation is still required, and confirming works as before.
  await (await visibleChromeMenu(page)).locator('a[href="docpro.html"]').click();
  await expect(page).toHaveURL(/\/app\.html#\/docpro$/);
  await expect(docpro.locator('#professionalOverlay')).toBeVisible();
  await docpro.locator('#professionalConfirmBtn').click();
  await expect(docpro.locator('#professionalOverlay')).toBeHidden();
});
