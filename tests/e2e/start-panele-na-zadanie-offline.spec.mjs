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

async function waitForShellIdle(page) {
  await page.evaluate(() => new Promise(resolve => {
    if (typeof requestIdleCallback === 'function') requestIdleCallback(() => resolve(), { timeout: 6500 });
    else setTimeout(resolve, 2600);
  }));
}

test('Start i Terminarz otwierają narzędzia dopiero na żądanie, również offline', async ({ page, context, deployment }) => {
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
  const start = await createFictionalAccount(page, { shell: true, waitForAccountReadyBeforeReload: true });
  await expect.poll(() => page.evaluate(() => new URL(navigator.serviceWorker.controller.scriptURL).pathname))
    .toBe('/service-worker-kalorii.js');
  await waitForShellIdle(page);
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
  await waitForShellIdle(page);
  await expect(panes).toHaveCount(2);
  expect([...new Set(documents)]).toEqual(['/index.html', '/terminarz.html']);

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

  const tools = await visibleChromeMenu(page);
  const calculatorLink = tools.locator('a[href="kalkulator-klirens.html"]').first();
  if (!await calculatorLink.isVisible()) await tools.locator('.chrome-menu-calculators-toggle').click();
  await openCachedPane('/kalkulator-klirens.html', () => calculatorLink.click());
  const calculator = await shellFrame(page, 'Kalkulator klirensu');
  await calculator.evaluate(() => window.ClcrUiWorkflow.selectFormula('cg_norm'));
  await calculator.locator('#weight').fill('40');
  await page.goBack();
  await expect(lab.locator('#labValue')).toHaveValue('40');
  await page.goForward();
  await expect(calculator.locator('#weight')).toBeVisible();
  await expect(calculator.locator('#weight')).toHaveValue('40');
});
