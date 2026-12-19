import { expect, test } from '../support/test-czas.mjs';
import { createFictionalAccount, shellFrame } from '../support/centile-live-fixture.mjs';
import { TAB_TEST_OPTIONS } from '../support/bezczynnosc-karta.mjs';

test.use(TAB_TEST_OPTIONS);
test.setTimeout(120_000);

test('wylogowanie w powłoce kończy także sesję panelu, który dopiero się otwiera', async ({ page }) => {
  await createFictionalAccount(page, { shell: true });
  await page.addInitScript(() => {
    if (window === window.top) return;
    // Wstrzymujemy tylko zwrot wyniku importu w nowym panelu.
    Object.defineProperty(window, 'VildaCrypto', {
      configurable: true,
      set(api) {
        Object.defineProperty(window, 'VildaCrypto', { value: api, writable: true, configurable: true });
        const odczytaj = api.importMasterKeyFromBytes;
        api.importMasterKeyFromBytes = async function (...args) {
          const wynik = await odczytaj.apply(this, args);
          if (!location.pathname.endsWith('/homa-ir.html')) return wynik;
          await new Promise(resolve => { window.dokonczImport = resolve; });
          return wynik;
        };
      },
    });
  });
  await page.evaluate(() => window.VildaShell.navigate('homa'));
  const panel = await shellFrame(page, 'HOMA-IR');
  await panel.waitForFunction(() => window.dokonczImport);
  let odbierz;
  const wynik = new Promise(resolve => { odbierz = resolve; });
  await page.exposeFunction('wynikPoBlokadzie', odbierz);
  await panel.evaluate(() => {
    let odblokowania = 0;
    window.VildaVault.onUnlock(() => { odblokowania++; });
    const zamknieta = () => !window.top.VildaVault.isUnlocked() && !sessionStorage.getItem('vilda-vault-session-v2');
    window.top.VildaVault.onLock(() => {
      const przed = zamknieta();
      document.addEventListener('vilda:auth-boot-settled', () => {
        window.wynikPoBlokadzie({
          przed, po: zamknieta(), odblokowania,
          otwarty: window.VildaVault.isUnlocked(),
          konto: !!window.VildaVault.getCurrentUser(),
        });
      }, { once: true });
      window.dokonczImport();
    });
  });
  // Zostaw poprzedni dokument do chwili zakończenia importu, tak jak przy wolnym przeładowaniu.
  await page.route(/\/app\.html(?:\?|$)/, async route => { await wynik; await route.continue(); });
  const start = page.waitForResponse(response => response.request().isNavigationRequest() && response.url().includes('app.html'));
  await page.locator('button.chrome-menu-logout:visible').first().click({ noWaitAfter: true });
  const stan = await wynik;
  await start;
  await page.waitForFunction(() => window.VildaAuthUI?.isBootReady());
  expect(stan).toEqual({ przed: true, po: true, odblokowania: 0, otwarty: false, konto: false });
  expect(await page.evaluate(() => !window.VildaVault.isUnlocked() && !sessionStorage.getItem('vilda-vault-session-v2'))).toBe(true);
});
