import { expect, test } from '@playwright/test';
import { createFictionalVault, FICTIONAL_VAULT_PASSWORD, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { homeRolloutServer } from '../support/home-rollout-server.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { openPatientOverview } from '../support/gabinet-visit-navigation.mjs';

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

async function selectTool(page, href, title) {
  const menu = await visibleChromeMenu(page);
  const link = menu.locator(`a[href="${href}"]`);
  if (!await link.isVisible()) await menu.locator('.chrome-menu-calculators-toggle').click();
  await link.click();
  await expect(page.locator(`iframe.app-pane[title="${title}"]`)).toBeVisible();
  return shellFrame(page, title);
}

async function leaveAndReturn(page) {
  // Leave the worker's scope without dropping the tab's synthetic session.
  const url = page.url();
  await page.goto('about:blank');
  // Returning before activation finishes can put the old release back in use.
  await expect.poll(async () => {
    const active = await Promise.all(page.context().serviceWorkers().map(worker =>
      worker.evaluate(() => !self.registration.installing && !self.registration.waiting
        && self.registration.active?.state === 'activated')
        .catch(() => false))); // The retiring worker may already be gone.
    return active.includes(true);
  }, { timeout: 60_000 }).toBe(true);
  await page.goto(url);
}

async function acceptUpdate(page, current) {
  await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
  const accept = page.locator('#sw-update-banner #sw-refresh');
  await expect(accept).toBeVisible({ timeout: 180_000 });
  await expectMode(page, current);
  await Promise.all([page.waitForEvent('domcontentloaded'), accept.click()]);
  if (!current) {
    // PR #1100 does not know how to confirm that its windows are idle.
    // Its watchdog reloads after a click. The new worker must still wait.
    await expectMode(page, false);
    expect(await page.evaluate(async () =>
      (await navigator.serviceWorker.getRegistration()).waiting?.state)).toBe('installed');
    await leaveAndReturn(page);
  }
  return expectMode(page, !current);
}

async function records(owner, ids) {
  await owner.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady());
  return owner.evaluate(async ids => Promise.all(ids.map(async id => {
    const patient = await window.VildaVault.getPatient(id);
    return patient.snapshots.map(({ snapshotId, payload }) => ({ snapshotId, payload }));
  })), ids);
}

// The old release can no longer read the upgraded vault (PR #1198). Compare
// its exact stored chart bytes across the rollback without downgrading the DB.
async function storedCharts(page, userId) {
  return page.evaluate(async id => {
    const read = request => new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const db = await read(indexedDB.open('vilda_user_' + id));
    try {
      const stores = ['patients', 'snapshots'];
      const tx = db.transaction(stores, 'readonly');
      const [patients, snapshots] = await Promise.all(stores.map(store => read(tx.objectStore(store).getAll())));
      return { version: db.version, patients, snapshots };
    } finally { db.close(); }
  }, userId);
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
    await openPatientOverview(offline, fixture.ids.a);
    await expect(offline.locator('#vhomeGabinetHeader h1')).toContainText('Antoni');
    expect(await records(offline, ids)).toEqual(saved);

    const docpro = await selectTool(page, 'docpro.html', 'DocPro');
    await expectDocumentMode(docpro, true);
    await expect(docpro.locator('script[data-vilda-home-worker]')).toHaveCount(1);
    await useSavedFixturePlan(docpro);
    await docpro.locator('#professionalConfirmBtn').click();
    await expect(docpro.locator('#height')).toBeVisible();
    expect(await records(docpro, ids)).toEqual(saved);

    const renal = await selectTool(page, 'kalkulator-klirens.html', 'Kalkulator klirensu');
    await expectDocumentMode(renal, true);
    await expect(renal.locator('script[data-vilda-home-worker]')).toHaveCount(1);
    await expect(renal.locator('#clcrActivePanel')).toBeVisible();
    expect(await records(renal, ids)).toEqual(saved);
    await selectTool(page, 'index.html', 'Start');
    const home = await expectMode(page, true);
    await page.locator('aside.sidebar-v2 [data-menu-clear]').click();
    const dialog = home.getByRole('dialog', { name: 'Zamknąć kartę pacjenta?' });
    await dialog.getByRole('button', { name: 'Wyczyść', exact: true }).click();
    await expect.poll(() => page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBeNull();
    expect(await records(home, ids)).toEqual(saved);
    const userId = await home.evaluate(() => window.VildaVault.getCurrentUser().userId);
    const beforeRollback = await storedCharts(page, userId);
    expect(beforeRollback.version).toBe(6);
    expect(beforeRollback.patients).toHaveLength(ids.length);
    server.deployPrevious();
    server.setOnline(true);
    const previous = await acceptUpdate(page, true);
    await expect(page.getByRole('heading', { name: 'Kto się loguje?', exact: true })).toBeVisible({timeout: 30_000});
    await expect(previous.locator('#vhomeGabinetStart')).toHaveCount(0);
    expect(await previous.evaluate(() => window.VildaVault.isUnlocked())).toBe(false);
    expect(await storedCharts(page, userId)).toEqual(beforeRollback);

    // Reopen both charts with a compatible reader, using the same profile.
    server.deployCurrent();
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
    await expect.poll(() => page.evaluate(async () =>
      (await navigator.serviceWorker.getRegistration()).waiting?.state), { timeout: 180_000 }).toBe('installed');
    await leaveAndReturn(page);
    const resumed = await expectMode(page, true);
    await resumed.waitForFunction(() => window.VildaAuthUI?.isBootReady());
    await resumed.evaluate(async ({ userId, password }) => {
      if (!window.VildaVault.isUnlocked()) await window.VildaVault.unlockUser(userId, password);
    }, { userId, password: FICTIONAL_VAULT_PASSWORD });
    expect(await records(resumed, ids)).toEqual(saved);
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
