import { test, expect } from '@playwright/test';
import { devices, webkit } from 'playwright';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { createFictionalVault, shellFrame } from '../../kandydat/tests/support/centile-live-fixture.mjs';
import { openPatientOverview } from '../../kandydat/tests/support/gabinet-visit-navigation.mjs';
import { czekajNaOdtworzenieSesji } from '../../kandydat/tests/support/sesja-czekanie.mjs';
import { observe, putMarker, releaseProof } from './swiadek.mjs';
import { uruchomSerwer } from './serwer.mjs';

const workspace = process.env.GITHUB_WORKSPACE;
const output = path.join(workspace, 'dowody');
const evidence = (type, data) => {
  const event = { at: new Date().toISOString(), type, ...data };
  fs.appendFileSync(path.join(output, 'dowody.jsonl'), JSON.stringify(event) + '\n');
  if (['stan','wynik','etap','opublikowane-bajty','zapis-markera','niepowodzenie-etapu','niezalezna-strona-bez-aplikacji'].includes(type)) console.log(JSON.stringify(event));
};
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

async function settledAccount(page, userId) {
  await page.waitForFunction(id => {
    const opened = owner => owner?.document.readyState === 'complete' && owner.VildaVault?.isUnlocked()
      && owner.VildaVault.getCurrentUser()?.userId === id && owner.VildaAuthUI?.isBootReady()
      && !owner.document.documentElement.classList.contains('vilda-auth-locked');
    const start = document.querySelector('iframe.app-pane[title="Start"]')?.contentWindow;
    return opened(window) && opened(start) && start.VildaPersistRuntime?.getSnapshot().initialized
      && ['app:main-session-restore-init', 'app:estimated-intake-init', 'app:intake-live-wiring']
        .every(name => start.VildaInit?.isInitialized(name))
      && start.VildaDataImportExport && !start.VildaDataImportExport.isMainSessionRestorePending()
      && !start.VildaDataImportExport.isMainSessionAutosavePaused() && !start.__vildaPersistRestoring
      && !start.__vildaLustroWpis && !start.__vildaSuspendIntakeUserReset
      && start.VildaPersistence && !start.VildaPersistence.isAutosaveSuppressed()
      && start.VildaDobAge && !start.VildaDobAge.restorePending();
  }, userId, { timeout: 35_000 });
  const current = await shellFrame(page);
  await czekajNaOdtworzenieSesji(current);
  await current.evaluate(() => window.VildaDataImportExport.whenInitialMainSessionRestoreSettled());
}

async function controlOrigin() {
  const listener = createServer((_request, response) => {
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    response.end('<!doctype html><html lang="pl"><title>Próba Cache API</title><p>Pusta strona kontrolna</p></html>');
  });
  const listening = once(listener, 'listening');
  listener.listen(0, '127.0.0.1');
  await listening;
  const url = 'http://127.0.0.1:' + listener.address().port + '/';
  return {
    async examine(context, stage, write) {
      const page = await context.newPage();
      try {
        await page.goto(url);
        const writes = write ? await putMarker(page) : null;
        const state = await observe(page);
        evidence('niezalezna-strona-bez-aplikacji', { stage, writes, ...state });
        expect(state.controller).toBeNull();
        expect(state.registration).toBeNull();
        expect(await page.locator('script').count()).toBe(0);
      } finally { await page.close(); }
    },
    async close() {
      if (!listener.listening) return;
      const closed = once(listener, 'close');
      listener.close();
      listener.closeAllConnections();
      await closed;
    },
  };
}

async function checkState(page, release, step, hasMarker) {
  const state = await observe(page);
  evidence('stan', { step, ...state });
  // Każda kontrola dowodowa pozostaje osobną asercją. Nie zatrzymuje próby realnych czynności użytkownika.
  expect.soft(state.controller?.state, step + ' stan kontrolera').toBe('activated');
  expect.soft(state.registration?.active?.scriptURL, step + ' rejestracja').toBe(state.controller?.scriptURL);
  expect.soft(state.controller?.scriptURL && new URL(state.controller.scriptURL).pathname, step + ' adres kontrolera').toBe('/service-worker-kalorii.js');
  expect.soft(state.version, step + ' wersja kontrolera').toBe(release.version);
  const shell = 'pwa-kalorii-shell-v' + release.version;
  expect.soft(state.caches[shell], step + ' liczba wpisów powłoki').toBeGreaterThan(0);
  expect.soft(state.shellApp[shell]?.sha256, step + ' SHA-256 zapisanego app.html').toBe(release.files['app.html'].expectedSha256);
  if (hasMarker) expect.soft(state.marker, step + ' niezależny znacznik Cache API').toEqual(marker);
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
  const empty = await controlOrigin();
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'vilda-odbior-webkit-'));
  let context, page, trace, stage = 'start';
  async function startContext(name) {
    context = await webkit.launchPersistentContext(profile, { ...mobile, baseURL: server.url,
      headless: process.env.WEBKIT_VARIANT !== 'ubuntu-gtk', reducedMotion: 'reduce', serviceWorkers: 'allow',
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
    evidence('uruchomiono-profil', { stage, profile, executablePath: webkit.executablePath(), version: context.browser()?.version(), device: 'iPhone 15 Pro', variant: process.env.WEBKIT_VARIANT });
  }
  async function finishContext() {
    if (!context) return;
    const closing = context;
    context = null;
    try { await closing.tracing.stop({ path: trace }); } finally { await closing.close(); }
    evidence('przegladarka-zamknieta', { stage, profile });
  }
  async function probeAfterError() {
    if (page && !page.isClosed()) {
      try { evidence('stan-po-niepowodzeniu', { stage, ...await observe(page) }); }
      catch (error) { evidence('stan-niedostepny', { stage, message: String(error) }); }
    }
  }
  async function independent(label, action) {
    stage = label;
    try {
      await action();
      evidence('etap', { stage, success: true });
      return true;
    } catch (error) {
      evidence('niepowodzenie-etapu', { stage, error: String(error) });
      await probeAfterError();
      expect.soft(String(error), stage + ' powinien zakończyć się pomyślnie').toBe('');
      return false;
    }
  }
  async function login() {
    const login = page.locator('#vilda-auth-ui-root');
    await login.getByRole('button', { name: /Fikcyjny sejf testu panelu siatek/ }).click();
    await login.locator('input[type=password]').fill('E2e#SiatkaNowyPomiar!2026');
    await login.getByRole('button', { name: 'Zaloguj się', exact: true }).click();
  }
  try {
    const original = await verifyRelease(server, previous, 'PR1');
    expect(original.version).toBe('1.1.598');
    await startContext('pierwszy-proces');
    await empty.examine(context, 'przed pierwszym kontaktem z PR1', true);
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
    const inserted = await putMarker(page);
    evidence('zapis-markera', { step: stage, ...inserted });
    for (const [probe, read] of Object.entries(inserted)) {
      expect.soft(read, 'niezależny zapis PR2 / ' + probe).toEqual(marker);
    }
    await checkState(page, candidate, stage, true);
    await empty.examine(context, 'po przyjęciu PR2', false);
    await empty.close();
    await server.stop();
    await independent('PR2 F5 offline', async () => {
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
    });
    await finishContext();
    const coldPassed = await independent('PR2 zimny start offline', async () => {
      await assertServerDown(server, stage);
      await startContext('nowy-proces');
      const reopened = await page.goto('/app.html#/start', { waitUntil: 'domcontentloaded', timeout: 35_000 });
      expect(reopened?.status()).toBe(200);
      await checkState(page, candidate, stage, true);
      await page.waitForFunction(() => window.VildaVault && window.VildaAuthUI?.isBootReady());
      expect(await page.evaluate(() => window.VildaVault.isUnlocked())).toBe(false);
      await login();
      await settledAccount(page, userId);
      const unlocked = await mode(page, true);
      await allowSavedPlan(page, unlocked);
      expect(await page.evaluate(() => window.VildaVault.getCurrentUser().userId)).toBe(userId);
      await cards(unlocked, ids, stage, saved);
    });
    if (!coldPassed) {
      // Niezależny rollback po jawnie utrwalonej odmowie offline. Ten przebieg pozostaje czerwony.
      await independent('odzyskanie PR2 online przed niezależnym rollbackiem', async () => {
        await server.start();
        await page.goto('/app.html#/start', { waitUntil: 'domcontentloaded', timeout: 45_000 });
        await page.waitForFunction(() => window.VildaVault && window.VildaAuthUI?.isBootReady());
        if (!await page.evaluate(() => window.VildaVault.isUnlocked())) await login();
        await settledAccount(page, userId);
        const restored = await mode(page, true);
        await allowSavedPlan(page, restored);
        await cards(restored, ids, stage, saved);
      });
    }
    stage = 'rollback PR1';
    server.deployPrevious();
    await server.start();
    const rolled = await verifyRelease(server, previous, stage);
    expect(rolled.files).toEqual(original.files);
    const reverted = await accept(page, true);
    await expect(reverted.locator('#vhomeGabinetStart')).toHaveCount(0);
    await checkState(page, original, stage, true);
    await cards(reverted, ids, stage, saved);
    evidence('etap', { stage, success: true });
    evidence('wynik', { success: test.info().errors.length === 0, failures: test.info().errors.length, patientIds: ids });
  } catch (error) {
    evidence('wynik', { success: false, stage, message: String(error) });
    await probeAfterError();
    throw error;
  } finally {
    try { await finishContext(); } finally { await Promise.all([empty.close(), server.close()]); }
  }
});
