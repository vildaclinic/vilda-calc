// P-WSTECZ-PO-WYLOGOWANIU — „Wstecz” po „Wyloguj się”, gdy przeglądarka nie zachowała strony w pamięci (brak miejsca,
// praca strony w tle). Playwright domyślnie wyłącza tę pamięć (--disable-back-forward-cache), więc strona wczytuje się
// od nowa. Stronę z pamięci sprawdza wstecz-po-wylogowaniu.spec.mjs. Dane wyłącznie fikcyjne.
import { expect, test } from '@playwright/test';
import { createFictionalVault } from '../support/centile-live-fixture.mjs';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.setTimeout(120_000);
const SESJA = 'vilda-vault-session-v2';

test('Strona spoza pamięci przeglądarki: po wylogowaniu „Wstecz” pokazuje ekran logowania, bez danych', async ({ page }) => {
  page.on('dialog', dialog => dialog.accept().catch(() => {}));
  await page.addInitScript(() => {
    window.__e2eDokument = Math.random().toString(36).slice(2);
    window.addEventListener('pageshow', event => { window.__e2eZPamieci = event.persisted; });
  });
  await createFictionalVault(page, { shell: true });
  const przed = await page.evaluate(() => window.__e2eDokument);
  await page.evaluate(() => { window.location.href = '/instrukcja.html'; });
  await page.waitForURL(url => url.pathname === '/instrukcja.html');
  await page.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady());
  await page.locator('aside.sidebar-v2 .sidebar-inner [data-menu-logout]').click();
  await page.waitForFunction(klucz => sessionStorage.getItem(klucz) === null, SESJA);
  await expect(page.getByText('Kto się loguje?')).toBeVisible({ timeout: 20_000 });

  await page.goBack({ waitUntil: 'commit' });
  await page.waitForURL(url => url.pathname === '/app.html', { waitUntil: 'commit' });
  await page.waitForFunction(() => document.readyState === 'complete' && window.VildaAuthUI?.isBootReady());
  await expect(page.getByText('Kto się loguje?')).toBeVisible({ timeout: 20_000 });
  expect(await page.evaluate(() => window.__e2eZPamieci)).toBe(false);
  expect(await page.evaluate(() => window.__e2eDokument)).not.toBe(przed);
  expect(await page.evaluate(klucz => sessionStorage.getItem(klucz), SESJA)).toBeNull();
  for (const frame of page.frames()) {
    expect(await frame.evaluate(() => window.VildaVault?.isUnlocked?.() === true)).toBe(false);
    expect(await frame.locator('body').innerText()).not.toMatch(/Antoni|Beata/);
  }
});
