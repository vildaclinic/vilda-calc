import { expect, test as base } from '@playwright/test';
import { startPwaUpdateServer } from '../support/pwa-update-server.mjs';

// P-AKTUALIZACJE-USTAWIENIA na telefonie (makieta zaakceptowana 2026-12-10): w układzie wąskim inne sekcje chowają
// znacznik stanu, a „Aktualizacje aplikacji” pokazuje go pod tytułem, żeby „Nowa wersja” było widać bez otwierania
// sekcji. Pusty znacznik nie zajmuje miejsca. Prawdziwy SW z serwera aktualizacji; gość, bez danych.

const test = base.extend({
  // eslint-disable-next-line no-empty-pattern -- samodzielny serwer nie potrzebuje innych fixtures
  updateServer: async ({}, use) => {
    const server = await startPwaUpdateServer();
    try { await use(server); } finally { await server.close(); }
  },
  baseURL: async ({ updateServer }, use) => use(updateServer.origin),
});

test.use({ serviceWorkers: 'allow', reducedMotion: 'reduce', actionTimeout: 30_000 });
test.setTimeout(240_000);

test('telefon: znacznik „Nowa wersja” pod tytułem zwiniętej sekcji; bez przewijania w bok', async ({ page, updateServer }) => {
  await page.addInitScript(() => {
    try {
      localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
      localStorage.setItem('analyticsConsent', 'denied');
    } catch (_) { /* brak storage — pomiń */ }
  });
  await page.goto('/ustawienia.html', { waitUntil: 'load' });
  const gosc = page.getByRole('button', { name: 'Korzystaj bez logowania', exact: true }).first();
  await expect(gosc).toBeVisible({ timeout: 30_000 });
  await gosc.click();
  await page.waitForFunction(() => !document.documentElement.classList.contains('vilda-auth-locked'));
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller), null, { timeout: 120_000 });

  const sekcja = page.locator('#settings-section-update');
  const chip = page.locator('#appUpdateChip');
  const meta = page.locator('#settings-section-update .settings-accordion-meta');
  await sekcja.scrollIntoViewIfNeeded();
  await expect(chip).toBeHidden();
  await expect(meta, 'pusty znacznik nie zajmuje miejsca').toBeHidden();
  await expect(page.locator('#settings-section-account .settings-accordion-meta'), 'inne sekcje bez zmian').toBeHidden();

  const v2 = updateServer.deployNextVersion().replace('pwa-kalorii-shell-v', '');
  await page.locator('#settings-section-update summary').click();
  await page.locator('#appUpdateCheckBtn').click();
  await expect(page.locator('#appUpdateTitle')).toHaveText(`Nowa wersja ${v2} jest gotowa`, { timeout: 120_000 });
  const przycisk = page.locator('#appUpdateApplyBtn');
  await expect(przycisk).toBeVisible();

  await page.locator('#settings-section-update summary').click();
  await expect(sekcja).not.toHaveAttribute('open', '');
  await expect(chip).toBeVisible();
  await expect(chip).toHaveText('Nowa wersja');
  const [t, c] = await Promise.all([
    page.locator('#settings-section-update .settings-accordion-title').boundingBox(),
    chip.boundingBox(),
  ]);
  expect(c.y, 'znacznik pod tytułem').toBeGreaterThan(t.y + t.height - 1);
  expect(Math.abs(c.x - t.x), 'wyrównany do tytułu').toBeLessThan(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
