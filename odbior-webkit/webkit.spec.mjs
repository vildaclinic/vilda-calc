import { test, expect } from '@playwright/test';
import { devices, webkit } from 'playwright';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createFictionalVault, shellFrame } from '../../kandydat/tests/support/centile-live-fixture.mjs';
import { openPatientOverview } from '../../kandydat/tests/support/gabinet-visit-navigation.mjs';
import { observe, putMarker, releaseProof } from './swiadek.mjs';
import { uruchomSerwer } from './serwer.mjs';

const workspace = process.env.GITHUB_WORKSPACE;
const output = path.join(workspace, 'dowody');
const evidence = (type, data) => fs.appendFileSync(path.join(output, 'dowody.jsonl'), JSON.stringify({ at: new Date().toISOString(), type, ...data }) + '\n');
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const marker = { status: 200, value: 'fikcyjny-odbior-profilu' };
const { defaultBrowserType, ...mobile } = devices['iPhone 15 Pro'];

async function mode(page, enabled) {
  const start = await shellFrame(page);
  for (const document of [page, start]) {
    await expect.poll(() => document.evaluate(() => [window.__VILDA_HOME_WORKSPACE_PREVIEW__ === true,
      window.__VILDA_HOME_GABINET_PREVIEW__ === true]), { timeout: 30_000 }).toEqual([enabled, enabled]);
  }
  return start;
}

async function accept(page, before) {
  await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
  const button = page.locator('#sw-update-banner #sw-refresh');
  await expect(button).toBeVisible({ timeout: 180_000 });
  await mode(page, before);
  await Promise.all([page.waitForEvent('domcontentloaded'), button.click()]);
  return mode(page, !before);
}

async function allowSavedPlan(page, start) {
  for (const owner of [page, start]) {
    await owner.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady());
    expect(await owner.evaluate(() => {
      const access = window.VildaProAccess;
      const stored = access.getSnapshot();
      access.__setTokenModeForTest(false);
      if (stored?.plan !== 'pro' || !access.hasAccess()) return false;
      document.dispatchEvent(new CustomEvent('vildaProAccessChanged', { detail: stored }));
      return true;
    })).toBe(true);
  }
}

async function cards(owner, ids, step, baseline) {
  await owner.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady());
  const patients = await owner.evaluate(async ids => Promise.all(ids.map(async id => {
    const patient = await window.VildaVault.getPatient(id);
    return { patientId: patient.patientId, snapshots: patient.snapshots.map(({ snapshotId, payload }) => ({ snapshotId, payload })) };
  })), ids);
  evidence('kartoteki', { step, patients, fingerprints: patients.map(digest) });
  expect(patients.map(row => row.patientId)).toEqual(ids);
  for (const row of patients) {
    expect(row.snapshots.length).toBeGreaterThan(0);
    for (const { snapshotId, payload } of row.snapshots) {
      expect(snapshotId).toEqual(expect.any(String));
      expect(payload).toEqual(expect.any(Object));
    }
  }
  if (baseline) expect(patients).toEqual(baseline);
  return patients;
}

async function checkState(page, release, step, hasMarker) {
  const state = await observe(page);
  evidence('stan', { step, ...state });
  expect(state.controller?.state).toBe('activated');
  expect(state.registration?.active?.scriptURL).toBe(state.controller.scriptURL);
  expect(new URL(state.controller.scriptURL).pathname).toBe('/service-worker-kalorii.js');
  expect(state.version).toBe(release.version);
  const shell = 'pwa-kalorii-shell-v' + release.version;
  expect(state.caches[shell]).toBeGreaterThan(0);
  expect(state.shellApp[shell]?.sha256).toBe(release.files['app.html'].expectedSha256);
  if (hasMarker) expect(state.marker).toEqual(marker);
}

async function verifyRelease(server, root, step) {
  const release = await releaseProof(server.url, root);
  evidence('opublikowane-bajty', { step, ...release });
  expect(release.matches).toBe(true);
  return release;
}

async function assertServerDown(server, step) {
  const result = await fetch(new URL('/app.html', server.url), { signal: AbortSignal.timeout(5000) })
    .then(response => ({ status: response.status }), error => ({ failure: error.cause?.code || error.name }));
  evidence('wylaczony-serwer', { step, ...result });
  expect(result.failure).toBeTruthy();
}

test('trwały mobilny WebKit zachowuje PR2 offline oraz obie kartoteki po pełnym restarcie i wycofaniu', async () => {
  test.setTimeout(540_000);
  const previous = path.join(workspace, 'poprzedni');
  const current = path.join(workspace, 'kandydat');
  const server = await uruchomSerwer(previous, current);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'vilda-odbior-webkit-'));
  let context, page, trace, stage = 'start';
  async function startContext(name) {
    context = await webkit.launchPersistentContext(profile, { ...mobile, baseURL: server.url,
      reducedMotion: 'reduce', serviceWorkers: 'allow',
      proxy: { server: 'http://127.0.0.1:9', bypass: 'localhost,127.0.0.1' } });
    trace = path.join(output, 'slad-' + name + '.zip');
    await context.tracing.start({ screenshots: false, snapshots: false, sources: false });
    page = await context.newPage();
    for (const other of context.pages()) if (other !== page) await other.close();
    page.on('response', response => {
      if (response.request().isNavigationRequest()) evidence('nawigacja', { stage, url: response.url(),
        status: response.status(), fromServiceWorker: response.fromServiceWorker() });
    });
    page.on('requestfailed', request => evidence('blad-zadania', { stage, url: request.url(), cause: request.failure() }));
    evidence('uruchomiono-profil', { stage, profile, executablePath: webkit.executablePath(), version: context.browser()?.version(), device: 'iPhone 15 Pro' });
  }
  async function finishContext() {
    if (!context) return;
    const closing = context;
    context = null;
    try { await closing.tracing.stop({ path: trace }); } finally { await closing.close(); }
    evidence('przegladarka-zamknieta', { stage, profile });
  }
  try {
    const original = await verifyRelease(server, previous, 'PR1');
    expect(original.version).toBe('1.1.598');
    await startContext('pierwszy-proces');
    const fixture = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
    const ids = [fixture.ids.a, fixture.ids.b];
    expect(new Set(ids).size).toBe(2);
    const saved = await cards(await mode(page, false), ids, 'PR1');
    const userId = await page.evaluate(() => window.VildaVault.getCurrentUser().userId);
    await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 180_000 });
    await page.reload();
    await allowSavedPlan(page, await mode(page, false));
    await checkState(page, original, 'PR1', false);
    stage = 'PR2 online';
    server.deployCurrent();
    const candidate = await verifyRelease(server, current, stage);
    expect(candidate.version).toBe('1.1.599');
    expect(candidate.files['service-worker-kalorii.js'].servedSha256).not.toBe(original.files['service-worker-kalorii.js'].servedSha256);
    const updated = await accept(page, false);
    await allowSavedPlan(page, updated);
    await expect(updated.locator('#vhomeGabinetStart [data-entry="office"]')).toBeVisible({ timeout: 30_000 });
    await cards(updated, ids, stage, saved);
    expect(await putMarker(page)).toEqual(marker);
    await checkState(page, candidate, stage, true);
    stage = 'PR2 F5 offline';
    await server.stop();
    await assertServerDown(server, stage);
    const reloaded = await page.reload({ waitUntil: 'domcontentloaded', timeout: 35_000 });
    expect(reloaded?.status()).toBe(200);
    await checkState(page, candidate, stage, true);
    const during = await mode(page, true);
    await allowSavedPlan(page, during);
    await expect(during.locator('#vhomeGabinetStart [data-entry="office"]')).toBeVisible({ timeout: 30_000 });
    await openPatientOverview(during, ids[0]);
    await expect(during.locator('#vhomeGabinetHeader h1')).toContainText('Antoni');
    await cards(during, ids, stage, saved);
    await finishContext();
    stage = 'PR2 zimny start offline';
    await assertServerDown(server, stage);
    await startContext('nowy-proces');
    const reopened = await page.goto('/app.html#/start', { waitUntil: 'domcontentloaded', timeout: 35_000 });
    expect(reopened?.status()).toBe(200);
    await checkState(page, candidate, stage, true);
    await page.waitForFunction(() => window.VildaVault && window.VildaAuthUI?.isBootReady());
    expect(await page.evaluate(() => window.VildaVault.isUnlocked())).toBe(false);
    const login = page.locator('#vilda-auth-ui-root');
    await login.getByRole('button', { name: /Fikcyjny sejf testu panelu siatek/ }).click();
    await login.locator('input[type=password]').fill('E2e#SiatkaNowyPomiar!2026');
    await login.getByRole('button', { name: 'Zaloguj się', exact: true }).click();
    const unlocked = await mode(page, true);
    await allowSavedPlan(page, unlocked);
    expect(await page.evaluate(() => window.VildaVault.getCurrentUser().userId)).toBe(userId);
    await cards(unlocked, ids, stage, saved);
    stage = 'rollback PR1';
    server.deployPrevious();
    await server.start();
    const rolled = await verifyRelease(server, previous, stage);
    expect(rolled.files).toEqual(original.files);
    const reverted = await accept(page, true);
    await expect(reverted.locator('#vhomeGabinetStart')).toHaveCount(0);
    await checkState(page, original, stage, true);
    await cards(reverted, ids, stage, saved);
    evidence('wynik', { success: true, patientIds: ids });
  } catch (error) {
    evidence('wynik', { success: false, stage, message: String(error) });
    if (page && !page.isClosed()) {
      try { evidence('stan-po-niepowodzeniu', { stage, ...await observe(page) }); }
      catch (error) { evidence('stan-niedostepny', { stage, message: String(error) }); }
    }
    throw error;
  } finally {
    try { await finishContext(); } finally { await server.close(); }
  }
});
