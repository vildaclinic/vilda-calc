import { expect, test as base } from '@playwright/test';
import { createFictionalAccount, shellFrame } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { homeRolloutServer } from '../support/home-rollout-server.mjs';

const test = base.extend({
  deployment: async ({ browserName }, use) => {
    const deployment = await homeRolloutServer('/', browserName);
    deployment.deployCurrent();
    try { await use(deployment); } finally { await deployment.close(); }
  },
  baseURL: async ({ deployment }, use) => { await use(deployment.url); },
});

test.use({ serviceWorkers: 'allow', reducedMotion: 'reduce' });

function embeddedDocument(request, origin) {
  if (!request.isNavigationRequest()) return null;
  const url = new URL(request.url());
  return url.origin === origin && url.searchParams.get('embedded') === '1' ? url.pathname : null;
}

test('Oszczędzanie danych: Start nie pobiera paneli w tle, Terminarz i Jednostki po raz pierwszy działają offline', async ({ page, context, deployment }) => {
  test.setTimeout(120_000);
  const origin = new URL(deployment.url).origin;
  await page.goto('/tests/fixtures/service-worker-runner.html');
  await page.evaluate(async () => {
    await navigator.serviceWorker.register('/service-worker-kalorii.js', { scope: '/' });
    await navigator.serviceWorker.ready;
  });

  const documents = [];
  page.on('request', request => {
    const document = embeddedDocument(request, origin);
    if (document) documents.push(document);
  });
  // Zwykły Start celowo przygotowuje Lab po 2,5 s bezczynności (#1206).
  // Sprawdzamy pierwsze otwarcie offline bez wstępnego wczytania ramek.
  // Zwykłą sieć obejmują powloka-{lab,docpro}-bezczynny-start-mobile.
  await page.addInitScript(() => {
    if (window === window.top) {
      Object.defineProperty(navigator.connection, 'saveData', { configurable: true, value: true });
    }
  });
  const start = await createFictionalAccount(page, { shell: true, waitForAccountReadyBeforeReload: true });
  await expect.poll(() => page.evaluate(() => new URL(navigator.serviceWorker.controller.scriptURL).pathname))
    .toBe('/service-worker-kalorii.js');
  expect(await page.evaluate(() => navigator.connection.saveData)).toBe(true);
  // Let a speculative slot queued by Start's load run before checking requests.
  await page.evaluate(() => new Promise(resolve => {
    requestIdleCallback(() => { resolve(); }, { timeout: 6500 });
  }));
  const panes = page.locator('#appPanes iframe.app-pane');
  await expect(panes).toHaveCount(1);
  await expect(panes.first()).toHaveAttribute('title', 'Start');
  expect([...new Set(documents)]).toEqual(['/index.html']);

  deployment.setOnline(false);
  await context.setOffline(true);

  async function openCachedPane(path, open) {
    const [response] = await Promise.all([
      page.waitForResponse(result => embeddedDocument(result.request(), origin) === path),
      open(),
    ]);
    expect(response.ok()).toBe(true);
    expect(response.fromServiceWorker()).toBe(true);
  }

  await start.locator('[data-entry="office"]').click();
  await openCachedPane('/terminarz.html', () => start.getByRole('button', { name: 'Dzisiejsze wizyty', exact: true }).click());
  const calendar = await shellFrame(page, 'Terminarz');
  await expect(calendar.locator('#terminarzRoot .tz-title')).toBeVisible();
  await expect(calendar.locator('[data-view="day"]')).toHaveClass(/is-active/);

  await page.goBack();
  await expect(panes.filter({ visible: true })).toHaveAttribute('title', 'Start');
  expect(documents).not.toContain('/przelicznik-jednostek.html');
  const menu = await visibleChromeMenu(page);
  await openCachedPane('/przelicznik-jednostek.html', () => menu.locator('a[href="przelicznik-jednostek.html"]').click());
  const lab = await shellFrame(page, 'Jednostki laboratoryjne');
  await lab.locator('#labSubstance').fill('Estradiol');
  await lab.locator('#labSubstanceDropdown [data-id="estradiol"]').click();
  await lab.locator('#labValue').fill('40');
  await expect(lab.locator('#labResultBig .lab-result-big-value')).toBeVisible();
});
