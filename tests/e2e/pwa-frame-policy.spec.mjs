import { expect, test } from '@playwright/test';
import { startPwaUpdateServer } from '../support/pwa-update-server.mjs';

test.use({ serviceWorkers: 'allow' });

test('zwykły start, przyjęcie aktualizacji i offline zachowują legalne ramki aplikacji', async ({ context, page }) => {
  test.setTimeout(180_000);
  const site = await startPwaUpdateServer();
  try {
    await context.route('**/*', route => new URL(route.request().url()).origin === site.origin ? route.continue() : route.abort());
    await page.addInitScript(() => {
      localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
      localStorage.setItem('analyticsConsent', 'denied');
    });
    // This application origin serves plain HTML without an edge CSP, like the GitHub Pages deployment.
    const cold = await page.goto(site.origin + '/app.html', { waitUntil: 'domcontentloaded' });
    expect(cold.fromServiceWorker()).toBe(false);
    expect(cold.headers()['content-security-policy']).toBeUndefined();
    await expect(page.locator('body')).toBeVisible({timeout:30_000});
    const startPanel = page.frameLocator('iframe.app-pane[title="Start"]');
    await expect(startPanel.locator('body')).toBeVisible({ timeout: 30_000 });
    await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 90_000 });
    await page.getByRole('button', { name: 'Korzystaj bez logowania', exact: true }).click();
    await page.waitForFunction(() => !document.documentElement.classList.contains('vilda-auth-locked'));
    // A cold Start can already be displaying its own welcome screen when
    // the shell switches to guest mode. Finish that choice before updating.
    const guest = startPanel.getByRole('button', { name: 'Korzystaj bez logowania', exact: true });
    if (await guest.isVisible()) await guest.click();
    await expect(startPanel.locator('body')).not.toHaveClass(/vilda-auth-embedded-open/u);

    const previous = site.cacheName();
    const next = site.deployNextVersion();
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration('/')).update());
    await expect.poll(() => page.evaluate(async () => {
      const waiting = (await navigator.serviceWorker.getRegistration('/'))?.waiting;
      return waiting?.state === 'installed';
    }), {timeout: 90_000}).toBe(true);
    const refresh = page.locator('#sw-update-banner #sw-refresh');
    await expect(refresh).toBeVisible({timeout: 30_000});
    await Promise.all([page.waitForEvent('load', {timeout: 60_000}), refresh.click()]);
    await expect.poll(() => page.evaluate(async ({previous, next}) => {
      const cachesInUse = await caches.keys();
      return cachesInUse.includes(next) && !cachesInUse.includes(previous);
    }, {previous, next}).catch(() => false), {timeout:60_000}).toBe(true);
    for (const offline of [false, true]) {
      await context.setOffline(offline);
      const loaded = page.waitForResponse(response => {
        const url = new URL(response.url());
        return url.origin === site.origin && url.pathname === '/index.html' && response.request().isNavigationRequest();
      });
      const main = await page.goto(site.origin + '/app.html?frameCheck=' + offline + '#/start', { waitUntil: 'domcontentloaded' });
      expect(main.fromServiceWorker()).toBe(true);
      expect(main.headers()['content-security-policy']).toContain("frame-ancestors 'none'");
      await expect(page.locator('body')).toBeVisible({timeout:30_000});
      const panel = await loaded;
      expect(panel.fromServiceWorker()).toBe(true);
      expect(panel.headers()['content-security-policy']).toContain("frame-ancestors 'self'");
      await expect(startPanel.locator('body')).toBeVisible({ timeout: 30_000 });
    }
  } finally { await context.setOffline(false); await site.close(); }
});

test('zimny start bez skryptów zachowuje dostępny dokument kalkulatora i regulaminu', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, javaScriptEnabled: false, serviceWorkers: 'block' });
  try {
    await context.route('**/*', route => new URL(route.request().url()).origin === new URL(baseURL).origin ? route.continue() : route.abort());
    const page = await context.newPage();
    await page.goto('/index.html', {waitUntil:'domcontentloaded'});
    await expect(page.locator('body')).toBeVisible({timeout:30_000});
    await page.goto('/regulamin.html', {waitUntil:'domcontentloaded'});
    await expect(page.locator('h1').first()).toHaveText('Regulamin');
    await expect(page.locator('html')).not.toHaveAttribute('inert');
    await expect(page.locator('html')).not.toHaveCSS('display', 'none');
  } finally { await context.close(); }
});
