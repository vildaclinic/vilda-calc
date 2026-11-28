import { expect, test } from '@playwright/test';
import { createFictionalVault, shellFrame } from '../support/centile-live-fixture.mjs';
import { homeRolloutServer } from '../support/home-rollout-server.mjs';

test.use({ serviceWorkers: 'allow', reducedMotion: 'reduce' });
test.setTimeout(540_000);

async function expectMode(page, enabled) {
  const start = await shellFrame(page);
  for (const owner of [page, start]) {
    await expect.poll(() => owner.evaluate(() => [
      window.__VILDA_HOME_WORKSPACE_PREVIEW__ === true,
      window.__VILDA_HOME_GABINET_PREVIEW__ === true,
    ])).toEqual([enabled, enabled]);
  }
  return start;
}

async function acceptUpdate(page, current) {
  await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
  const accept = page.locator('#sw-update-banner #sw-refresh');
  await expect(accept).toBeVisible({ timeout: 180_000 });
  await expectMode(page, current);
  await Promise.all([page.waitForEvent('domcontentloaded'), accept.click()]);
  return expectMode(page, !current);
}

async function records(owner, ids) {
  await owner.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady());
  return owner.evaluate(async ids => Promise.all(ids.map(async id => {
    const patient = await window.VildaVault.getPatient(id);
    return patient.snapshots.map(({ snapshotId, payload }) => ({ snapshotId, payload }));
  })), ids);
}

// The fixture stores an entitled synthetic account using the verifier's
// existing local-plan mode. A new document restores the production verifier,
// so select that fixture mode again once its real vault is open. The plan,
// its expiry, the clinical records and the rollout flags remain owned by the app.
async function useSavedFixturePlan(page, start) {
  for (const owner of [page, start]) {
    await owner.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady());
    const active = await owner.evaluate(() => {
      const access = window.VildaProAccess;
      const plan = access.getSnapshot();
      access.__setTokenModeForTest(false);
      if (plan?.plan !== 'pro' || !access.hasAccess()) return false;
      document.dispatchEvent(new CustomEvent('vildaProAccessChanged', { detail: plan }));
      return true;
    });
    expect(active).toBe(true);
  }
}

test('published PR1 → accepted Gabinet → offline → accepted rollback keeps both saved patients', async ({ browser }) => {
  const server = await homeRolloutServer();
  const context = await browser.newContext({ baseURL: server.url, serviceWorkers: 'allow' });
  try {
    const page = await context.newPage();
    const fixture = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
    const ids = Object.values(fixture.ids);
    const saved = await records(await expectMode(page, false), ids);
    await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 180_000 });
    await page.reload();
    const installed = await expectMode(page, false);
    await useSavedFixturePlan(page, installed);
    server.deployCurrent();
    const upgraded = await acceptUpdate(page, false);
    await useSavedFixturePlan(page, upgraded);
    expect(await records(upgraded, ids)).toEqual(saved);
    await expect(upgraded.locator('#vhomeGabinetStart [data-entry="office"]')).toBeVisible({ timeout: 30_000 });
    server.setOnline(false);
    await page.reload();
    const offline = await expectMode(page, true);
    await useSavedFixturePlan(page, offline);
    expect(await records(offline, ids)).toEqual(saved);
    await expect(offline.locator('#vhomeGabinetStart [data-entry="office"]')).toBeVisible({ timeout: 30_000 });
    server.deployPrevious();
    server.setOnline(true);
    const previous = await acceptUpdate(page, true);
    expect(await records(previous, ids)).toEqual(saved);
    await expect(previous.locator('#vhomeGabinetStart')).toHaveCount(0);
  } finally {
    await context.close();
    await server.close();
  }
});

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
