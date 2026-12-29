// P-PRZEJSCIE-Z-APLIKACJI — po przejściu z aplikacji (app.html) na samodzielną stronę ta strona musi się rysować
// i dawać kliknąć. Z animowanym przejściem między dokumentami (@view-transition w style.css) Chromium 149 przestawało
// ją rysować, gdy nie mogło odłożyć powłoki do pamięci (np. rozszerzenie z nasłuchem „unload”). Playwright domyślnie
// wyłącza tę pamięć (--disable-back-forward-cache), więc każde wyjście z powłoki jest tu takim przypadkiem.
// Dane wyłącznie fikcyjne.
import { expect, test } from '@playwright/test';
import { createFictionalVault } from '../support/centile-live-fixture.mjs';

test.use({ serviceWorkers: 'block' });
test.setTimeout(90_000);

const rysuje = page => page.evaluate(() => Promise.race([
  new Promise(gotowe => { requestAnimationFrame(() => { requestAnimationFrame(() => gotowe(true)); }); }),
  new Promise(gotowe => { setTimeout(() => gotowe(false), 15_000); }),
]));

for (const cel of ['/instrukcja.html', '/notatki.html']) {
  test(`po przejściu z aplikacji na ${cel} strona się rysuje i reaguje na kliknięcie`, async ({ page }) => {
    page.on('dialog', dialog => dialog.accept().catch(() => {}));
    await createFictionalVault(page, { shell: true });
    expect(new URL(page.url()).pathname).toBe('/app.html');
    await page.evaluate(adres => { window.location.href = adres; }, cel);
    await page.waitForURL(url => url.pathname === cel);
    await page.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady(), null, { polling: 100 });
    expect(await rysuje(page), 'strona po przejściu rysuje kolejne klatki').toBe(true);
    await page.locator('aside.sidebar-v2 .sidebar-inner [data-menu-logout]').click({ timeout: 15_000 });
    await page.waitForFunction(() => sessionStorage.getItem('vilda-vault-session-v2') === null, null, { polling: 100 });
  });
}
