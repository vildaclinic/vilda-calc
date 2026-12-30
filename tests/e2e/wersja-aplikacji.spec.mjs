import { expect, test as base } from '@playwright/test';
import { startPwaUpdateServer } from '../support/pwa-update-server.mjs';

// E2-PR1w (P-WERSJA-APLIKACJI; decyzja właściciela 4 z 2026-10-29, decyzje z 2026-11-02) — linia „Wersja aplikacji”
// na dole Ustawień. Strona pyta service worker, który ją obsługuje (navigator.serviceWorker.controller), przez
// MessageChannel; SW odpowiada własną SW_VERSION. Kod czytnika jest na końcu inline_ustawienia_07.js (bez nowego pliku).
//   SW dozwolony, serwer aktualizacji (prawdziwy SW z SW_VERSION = <wersja>-status-e2e-N, wzór
//       patient-status-pwa-update.spec.mjs): linia = wersja serwera; obca pamięć pwa-kalorii-shell-v9.9.9 niczego nie
//       zmienia; po wdrożeniu i registration.update() „… · pobrana aktualizacja …-2”; po „Aktualizuj” w banerze „…-2”;
//       bez sieci po przeładowaniu nadal „…-2”.
// Dane wyłącznie fikcyjne (gość, bez konta).

const wartosc = (owner) => owner.locator('#settingsAppVersionValue');

async function gosc(page) {
  await page.getByRole('button', { name: 'Korzystaj bez logowania' }).click();
  await page.waitForFunction(() => !document.documentElement.classList.contains('vilda-auth-locked'));
}

async function regulamin(page) {
  await page.addInitScript(() => {
    try {
      localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
      localStorage.setItem('analyticsConsent', 'denied');
    } catch (_) { /* brak storage — pomiń */ }
  });
}

const test = base.extend({
  // eslint-disable-next-line no-empty-pattern -- samodzielny serwer nie potrzebuje innych fixtures
  updateServer: async ({}, use) => {
    const server = await startPwaUpdateServer();
    try { await use(server); } finally { await server.close(); }
  },
  baseURL: async ({ updateServer }, use) => use(updateServer.origin),
});

test.describe('P-WERSJA-APLIKACJI: SW dozwolony (serwer aktualizacji)', () => {
  test.use({ serviceWorkers: 'allow', reducedMotion: 'reduce', actionTimeout: 30_000 });
  test.setTimeout(180_000);

  test('(3) linia = wersja SW; obca pamięć bez wpływu; pobrana aktualizacja; po „Aktualizuj” nowa; bez sieci ta sama', async ({ page, context, updateServer }) => {
    const v1 = updateServer.cacheName().replace('pwa-kalorii-shell-v', '');
    await regulamin(page);
    await page.goto('/ustawienia.html', { waitUntil: 'load' });
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller), null, { timeout: 120_000 });
    await expect(wartosc(page)).toHaveText(v1, { timeout: 30_000 });

    await page.evaluate(async () => { await caches.open('pwa-kalorii-shell-v9.9.9'); });
    await page.evaluate(() => window.VildaWersjaAplikacji.odswiez());
    await expect(wartosc(page)).toHaveText(v1);

    const v2 = updateServer.deployNextVersion().replace('pwa-kalorii-shell-v', '');
    await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.getRegistration('/');
      if (!registration) throw new Error('Brak rejestracji SW przed aktualizacją');
      await registration.update();
    });
    await expect(wartosc(page)).toHaveText(`${v1} · pobrana aktualizacja ${v2}`, { timeout: 120_000 });

    await gosc(page);
    const aktualizuj = page.locator('#sw-update-banner #sw-refresh');
    await expect(aktualizuj).toBeVisible({ timeout: 60_000 });
    const zaladowana = page.waitForEvent('load', { timeout: 60_000 });
    await aktualizuj.click();
    await zaladowana;
    await expect(wartosc(page)).toHaveText(v2, { timeout: 30_000 });

    await context.setOffline(true);
    try {
      await page.reload({ waitUntil: 'load' });
      await expect(wartosc(page)).toHaveText(v2, { timeout: 30_000 });
    } finally {
      await context.setOffline(false);
    }
  });
});
