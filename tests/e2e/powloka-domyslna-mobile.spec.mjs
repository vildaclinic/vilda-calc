import { expect, test } from '@playwright/test';
import { createFictionalAccount, shellFrame } from '../support/centile-live-fixture.mjs';
import { signIn } from '../support/bezczynnosc-karta.mjs';
import { blockOtherHosts, optInStartShell, START_SHELL_BOOT, START_SHELL_KEY } from '../support/powloka-domyslna.mjs';

// P-POWLOKA-DOMYSLNA na telefonie: strona główna otwiera powłokę z panelem Start, jak aplikacja z ekranu początkowego.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.setTimeout(90_000);
test.beforeEach(async ({ context }) => { await blockOtherHosts(context); });

test('telefon: adres strony głównej otwiera powłokę na Starcie, a panel Start jest widoczny', async ({ page }) => {
  // With an unlocked fictional account Start shows the Gabinet instead of the account screen.
  await createFictionalAccount(page, { shell: true });
  await optInStartShell(page);
  await page.goto('/', { waitUntil: 'load' });
  await expect(page).toHaveURL(/\/app\.html#\/start$/);
  await page.waitForFunction(() => window.VildaShell?.getCurrentRoute() === 'start');
  // Pełna nawigacja kończy sesję dokumentu: to samo fikcyjne konto loguje się w powłoce ponownie (#1217).
  await signIn(page);
  const start = await shellFrame(page);
  expect(new URL(start.url()).searchParams.get('embedded')).toBe('1');
  await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible();
  // The pane is the signed-in Start, not an account screen.
  await start.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady()
    && !document.documentElement.classList.contains('vilda-auth-locked'));
  expect(await page.evaluate(key => sessionStorage.getItem(key), START_SHELL_BOOT)).toBeNull();
  // The page itself never scrolls sideways on a phone.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('telefon: „Start” w docku samodzielnej strony idzie do powłoki, a po wyłączeniu w Ustawieniach na stronę główną', async ({ page }) => {
  await createFictionalAccount(page, { shell: true });
  await optInStartShell(page);
  await page.goto('/ustawienia.html', { waitUntil: 'load' });
  await signIn(page);
  await page.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady());
  const dockStart = page.locator('#mobileBottomDock a.mobile-bottom-dock__item').filter({ hasText: 'Start' });
  await expect(dockStart).toHaveAttribute('href', 'app.html#/start');

  // Switch off in this very page, then tap the dock without a reload: the dock was built before the change.
  const section = page.locator('#settings-section-mobile');
  await section.locator('summary').click();
  await section.locator('#startInShellSetting + .slider').click();
  await expect(section.locator('#startInShellSetting')).not.toBeChecked();
  expect(await page.evaluate(key => localStorage.getItem(key), START_SHELL_KEY)).toBe('off');
  // Back to the top, where the dock shows again after scrolling down to the switch.
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(dockStart).toBeVisible();
  const documents = [];
  page.on('request', request => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) documents.push(new URL(request.url()).pathname);
  });
  await dockStart.click();
  await page.waitForURL(url => url.pathname === '/index.html', { waitUntil: 'load' });
  expect(documents).toEqual(['/index.html']);
  // The dock of the standalone main page is built with the choice, so its Start is the current page.
  await expect(dockStart).toHaveAttribute('href', 'index.html');
  await expect(dockStart).toHaveAttribute('aria-current', 'page');

  // A page built after the change shows the same target; other tools keep their shell links.
  await page.goto('/ustawienia.html', { waitUntil: 'load' });
  await expect(dockStart).toHaveAttribute('href', 'index.html');
  await expect(page.locator('#mobileBottomDock a[href^="app.html#/"]').first()).toBeAttached();
});
