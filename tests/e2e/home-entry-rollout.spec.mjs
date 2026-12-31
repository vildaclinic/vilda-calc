import { expect, test } from '@playwright/test';
import { shellFrame } from '../support/centile-live-fixture.mjs';
import { homeRolloutServer } from '../support/home-rollout-server.mjs';

test.use({ serviceWorkers: 'allow', reducedMotion: 'reduce' });
test.setTimeout(540_000);

async function expectDocumentMode(owner, enabled) {
  await expect.poll(() => owner.evaluate(() => [
    window.__VILDA_HOME_WORKSPACE_PREVIEW__ === true,
    window.__VILDA_HOME_GABINET_PREVIEW__ === true,
  ])).toEqual([enabled, enabled]);
}

async function expectMode(page, enabled) {
  const start = await shellFrame(page);
  await expectDocumentMode(page, enabled);
  await expectDocumentMode(start, enabled);
  return start;
}

test('first visit under a Pages subdirectory and the installed offline shell use the same early bootstrap', async ({ browser }) => {
  const server = await homeRolloutServer('/vilda-calc/');
  const context = await browser.newContext({ serviceWorkers: 'allow' });
  try {
    server.deployCurrent();
    const page = await context.newPage();
    await page.goto(server.url + 'app.html#/start', { waitUntil: 'domcontentloaded' });
    await expectMode(page, true);
    expect(await page.locator('script[data-vilda-home-entry]').getAttribute('data-vilda-home-worker')).toBeNull();
    await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 180_000 });
    server.setOnline(false);
    await page.reload();
    const start = await expectMode(page, true);
    for (const owner of [page, start]) await expect(owner.locator('script[data-vilda-home-worker]')).toHaveCount(1);
  } finally {
    await context.close();
    await server.close();
  }
});
