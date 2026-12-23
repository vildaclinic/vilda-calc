import { homeRolloutServer } from '../support/home-rollout-server.mjs';
import { clickSave, saveVisit } from '../support/visit-identity-fixture.mjs';
import { openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { ustawOcenePokwitania } from '../support/gabinet-ocena-pokwitania.mjs';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { createFictionalVault, loadPatient, readyForPatient, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';

test.use({ serviceWorkers: 'allow', reducedMotion: 'reduce' });
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

async function ownServer() {
  const child = spawn(process.execPath, [path.join(root, 'tests/support/static-server.mjs')], {
    env: { ...process.env, PORT: '0' }, stdio: ['ignore', 'pipe', 'inherit'],
  });
  const origin = await new Promise((resolve, reject) => {
    let output = '';
    child.stdout.on('data', chunk => {
      output += chunk;
      const match = /http:\/\/127\.0\.0\.1:(\d+)/.exec(output);
      if (match) resolve(`http://127.0.0.1:${match[1]}`);
    });
    child.once('error', reject);
    child.once('exit', code => reject(new Error(`Static server exited before startup: ${code}`)));
  });
  return { origin, stop: () => new Promise(resolve => {
    if (child.exitCode !== null || child.signalCode !== null) { resolve(); return; }
    child.once('exit', resolve);
    child.kill('SIGKILL');
  }) };
}

async function offlineLabVisit(browser, previous) {
  const archived = previous ? await homeRolloutServer() : null;
  const server = archived ? { origin: new URL(archived.url).origin, stop: () => archived.close() } : await ownServer();
  const snapshots = (frame, id) => frame.evaluate(async pid => (await window.VildaVault.getPatient(pid)).snapshots, id);
  const context = await browser.newContext({ baseURL: server.origin, serviceWorkers: 'allow', reducedMotion: 'reduce',
    locale: 'pl-PL', timezoneId: 'Europe/Warsaw', viewport: { width: 1440, height: 1000 } });
  try {
    const page = await context.newPage();
    await page.goto('/tests/fixtures/service-worker-runner.html');
    expect(await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.register('/service-worker-kalorii.js', { scope: '/' });
      const worker = registration.installing || registration.waiting || registration.active;
      if (!['activated', 'redundant'].includes(worker.state)) await new Promise(resolve => {
        worker.addEventListener('statechange', () => { if (['activated', 'redundant'].includes(worker.state)) resolve(); });
      });
      return worker.state;
    })).toBe('activated');
    const { frame: start, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
    await loadPatient(start, ids.a, 'restore');
    const badge = page.locator('aside.sidebar-v2 [data-menu-save-status]');
    if (previous) {
      await start.locator('#tannerToggleBtn').click();
      for (const [axis, stage] of [['G', 3], ['P', 1]]) {
        await start.locator(`#pubertyAssessmentEditor .vpa-segments [data-puberty-axis="${axis}"][data-puberty-stage="${stage}"]`).click();
      }
      await clickSave(page);
    } else {
      await ustawOcenePokwitania(start, { G: 3, P: 1 });
      await saveVisit(page, start, ids.a);
    }
    await expect(badge).toHaveAttribute('data-save-state', 'saved');
    const before = await snapshots(start, ids.a);
    let visitId;
    if (!previous) {
      await openVisitAnalysis(start, 'new');
      const draft = await start.evaluate(id => window.VildaHomeEncounter.state(id), ids.a);
      expect(draft.mode).toBe('new');
      expect(draft.snapshotId).toBeNull();
      expect(draft.visitId).toBeTruthy();
      visitId = draft.visitId;
      await ustawOcenePokwitania(start, { G: 3, P: 1 });
      expect(await snapshots(start, ids.a)).toEqual(before);
    }
    const resources = [];
    const html = previous ? await (await fetch(server.origin + '/index.html')).text() : fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    for (const name of ['vilda_puberty_assessment_state.js', 'vilda_puberty_assessment_context.js']) {
      const src = [...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"[^>]*>/g)].map(match => match[1]).find(url => url.split('?')[0] === name);
      expect(src, name + ' is loaded by the clinical page').toBeTruthy();
      const bytes = previous ? Buffer.from(await (await fetch(server.origin + '/' + src)).arrayBuffer()) : fs.readFileSync(path.join(root, name));
      resources.push({ src, expected: createHash('sha256').update(bytes).digest('hex') });
    }
    await server.stop();
    await context.setOffline(true);
    expect(await fetch(server.origin + '/__shared-puberty-no-network', { signal: AbortSignal.timeout(3000) }).then(() => false, () => true)).toBe(true);
    await page.locator('aside.sidebar-v2 a[href="przelicznik-jednostek.html"]').click();
    const lab = await shellFrame(page, 'Jednostki laboratoryjne');
    await lab.waitForFunction(() => window.VildaLabPubertyRuntime && window.VildaAuthUI?.isBootReady());
    // Bieżące wydanie: nowy dokument Lab odtwarza wizytę konta PRO dopiero po
    // potwierdzeniu planu w tym dokumencie (P-PRO-HISTORY, #1362), także offline.
    if (!previous) await useSavedFixturePlan(lab);
    const recorded = await snapshots(start, ids.a);
    expect(recorded).toEqual(before);
    if (!previous) {
      const working = await start.evaluate(id => ({
        encounter: window.VildaHomeEncounter.state(id),
        observations: window.VildaPersistence.readMainSession()?.user?.pubertyAssessment?.observations,
      }), ids.a);
      expect(working).toMatchObject({
        encounter: { mode: 'new', visitId, snapshotId: null, revision: null },
        observations: { G: { stage: 3 }, P: { stage: 1 } },
      });
    }
    await lab.locator('#labSubstance').fill('LH');
    await lab.locator('#labSubstanceDropdown [data-id="lh"]').click();
    await lab.locator('#labValue').fill('2');
    await lab.locator('#labPubertyRefineStage').click();
    await expect(lab.locator('#labPubertyStageHint')).toContainText('Wspólna ocena tej wizyty');
    await lab.locator('#labPubertySharedEditor .vpa-segments [data-puberty-axis="P"][data-puberty-stage="2"]').click();
    await expect(badge).toHaveAttribute('data-save-state', 'dirty');
    expect(await snapshots(lab, ids.a)).toEqual(recorded);
    await page.reload({ waitUntil: 'load' });
    const reloadedLab = await shellFrame(page, 'Jednostki laboratoryjne');
    // Po F5 Lab jest nowym dokumentem: stan wizyty pokazuje dopiero po
    // potwierdzeniu planu również w nim (P-PRO-HISTORY, #1362).
    if (!previous) await useSavedFixturePlan(reloadedLab);
    await expect(badge).toHaveAttribute('data-save-state', 'dirty');
    const menu = page.locator('aside.sidebar-v2');
    if (previous) await menu.locator('a[href="index.html"]').click();
    else {
      await useSavedFixturePlan(page, await shellFrame(page));
      await menu.getByRole('button', { name: /^Wróć do wizyty/ }).click();
    }
    const restored = await shellFrame(page);
    if (!previous) await readyForPatient(restored);
    await expect.poll(() => restored.evaluate(() => window.VildaPubertyAssessmentState.read().assessment?.observations?.P?.stage)).toBe(2);
    expect(await snapshots(restored, ids.a)).toEqual(recorded);
    if (!previous) {
      const resumed = await restored.evaluate(id => ({
        available: window.VildaHomeGabinet.isAvailable(), encounter: window.VildaHomeEncounter.state(id),
      }), ids.a);
      expect(resumed.available).toBe(true);
      expect(resumed.encounter).toMatchObject({ mode: 'new', visitId, snapshotId: null, revision: null });
      await restored.locator('#vhomeGabinetHeader').getByRole('button', { name: 'Zakończ wizytę', exact: true }).click();
    } else {
      await clickSave(page);
    }
    await expect(badge).toHaveAttribute('data-save-state', 'saved');
    await expect.poll(async () => (await snapshots(restored, ids.a))[0]?.payload?.user?.pubertyAssessment?.observations?.P?.stage,
      { message: 'Jawny zapis utrwalił P2 w sejfie pacjenta', timeout: 30_000 }).toBe(2);
    const after = await snapshots(restored, ids.a);
    expect(after).toHaveLength(before.length + 1);
    expect(after.slice(1)).toEqual(before);
    expect(after[0].payload.user.pubertyAssessment.observations.P.stage).toBe(2);
    if (!previous) {
      expect(after[0].snapshotId).toBeTruthy();
      expect(before.map(row => row.snapshotId)).not.toContain(after[0].snapshotId);
      expect(after[0]).toMatchObject({ rev: 0, payload: {
        visit: { patientId: ids.a, visitId },
        user: { pubertyAssessment: { observations: { G: { stage: 3 }, P: { stage: 2 } } } },
      } });
    }
    expect(await page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
    for (const { src, expected } of resources) {
      const actual = await page.evaluate(async resource => {
        const response = await fetch('/' + resource);
        if (!response.ok) throw new Error('Missing cached resource: ' + resource);
        const digest = await crypto.subtle.digest('SHA-256', await response.arrayBuffer());
        return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
      }, src);
      expect(actual, src + ' offline bytes equal the installed release').toBe(expected);
    }
  } finally {
    await context.close();
    await server.stop();
  }
}

test('shared Lab edit, shell reload and normal Start save work with the production SW and stopped origin', async ({ browser }) => {
  test.setTimeout(600_000);
  await offlineLabVisit(browser, false);
});

test('the previous release keeps its unsaved shared Lab edit until the explicit offline Start save', async ({ browser }) => {
  test.setTimeout(600_000);
  await offlineLabVisit(browser, true);
});
