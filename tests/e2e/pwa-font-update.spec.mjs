import { expect, test } from '@playwright/test';
import { startPwaUpdateServer } from '../support/pwa-update-server.mjs';

test.use({ serviceWorkers: 'allow', viewport: { width: 390, height: 844 } });

test('aktualizacja zachowuje inne wpisy offline i ładuje lokalny Inter w przeliczniku', async ({ context, page }) => {
  test.setTimeout(180_000);
  // The previous installation only supplies the legacy cache layout. The update uses the
  // complete production worker and fetches every required shell resource from the server.
  const site = await startPwaUpdateServer({ initialWorker: `
    const SW_VERSION = 'previous';
    self.addEventListener('install', event => event.waitUntil(caches.open('pwa-kalorii-shell-v' + SW_VERSION)));
    self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
  ` });
  let stopped = false;
  try {
    await page.goto(site.origin + '/tests/fixtures/service-worker-runner.html');
    await page.evaluate(async () => {
      await navigator.serviceWorker.register('/service-worker-kalorii.js');
      await navigator.serviceWorker.ready;
    });
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    const oldShell = site.cacheName();
    await page.evaluate(async () => {
      const runtime = await caches.open('pwa-kalorii-runtime');
      const previous = await caches.open('pwa-kalorii-runtime-old-font-test');
      const css = 'https://fonts.googleapis.com/css2?family=Inter';
      const meta = url => '/__vilda_runtime_cache_metadata__/' + encodeURIComponent(url);
      await runtime.put(css, new Response('/* poprzedni styl */'));
      await runtime.put(meta(css), new Response('{}'));
      await runtime.put(meta('https://fonts.gstatic.com/s/inter/orphan.woff2'), new Response('{}'));
      await previous.put('https://fonts.gstatic.com/s/inter/previous.woff2', new Response('font fixture'));
      await previous.put('/fixture-kept.svg', new Response('pozostaly zasob'));
      localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
      localStorage.setItem('analyticsConsent', 'denied');
    });
    const newShell = site.deployNextVersion();
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
    await expect.poll(() => page.evaluate(async () => {
      const waiting = (await navigator.serviceWorker.getRegistration()).waiting;
      if (!waiting) return false;
      waiting.postMessage({ type: 'SKIP_WAITING' });
      return true;
    }), { timeout: 90_000 }).toBe(true);
    await expect.poll(() => page.evaluate(() => caches.keys()), { timeout: 60_000 }).not.toContain(oldShell);
    const cache = await page.evaluate(async name => {
      const runtime = await caches.open('pwa-kalorii-runtime');
      const shell = await caches.open(name);
      return {
        stale: (await runtime.keys()).map(r => decodeURIComponent(r.url)).filter(url => /fonts\.(?:googleapis|gstatic)\.com/.test(url)),
        kept: await (await runtime.match('/fixture-kept.svg')).text(),
        style: (await shell.match('/inter-font.css?v=1'))?.ok,
      };
    }, newShell);
    expect(cache).toEqual({ stale: [], kept: 'pozostaly zasob', style: true });

    await site.close();
    stopped = true;
    await context.setOffline(true);
    await page.goto(site.origin + '/przelicznik-jednostek.html', { waitUntil: 'load' });
    const characters = 'ĄĆĘŁŃÓŚŹŻąćęłńóśźżµμ²³±≤≥×βΔ°‰✓●⅓';
    await page.evaluate(async text => {
      const probe = document.createElement('span');
      probe.id = 'font-glyph-check';
      probe.style.font = '500 16px Inter';
      probe.textContent = text;
      document.body.append(probe);
      await document.fonts.load(probe.style.font, text);
    }, characters);
    const devtools = await context.newCDPSession(page);
    await devtools.send('DOM.enable');
    await devtools.send('CSS.enable');
    const { root } = await devtools.send('DOM.getDocument');
    const { nodeId } = await devtools.send('DOM.querySelector', { nodeId: root.nodeId, selector: '#font-glyph-check' });
    const { fonts } = await devtools.send('CSS.getPlatformFontsForNode', { nodeId });
    expect(fonts).toEqual([expect.objectContaining({ familyName: expect.stringMatching(/^Inter(?: Variable)?$/), isCustomFont: true, glyphCount: characters.length })]);
    await devtools.detach();
    await page.locator('#font-glyph-check').evaluate(node => node.remove());
    await page.locator('#labSubstance').fill('LH');
    await page.locator('#labSubstanceDropdown [data-id="lh"]').click();
    await page.locator('#labUnit').selectOption('mIU/mL');
    await page.locator('#labUnitTarget').selectOption('IU/L');
    await page.locator('#labValue').fill('2');
    await expect(page.locator('#labResultBig')).toBeVisible();
    await expect(page.locator('#labResultBig')).toContainText(/2(?:[,.]0+)?\s*IU\/L/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  } finally {
    if (!stopped) await site.close();
  }
});
