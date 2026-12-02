import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { createFictionalAccount, fictionalPatient } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';

test.use({ serviceWorkers: 'block' });

async function histories(owner, ids) {
  return owner.evaluate(async patientIds => {
    const records = [];
    for (const id of patientIds) {
      const patient = await window.VildaVault.getPatient(id);
      records.push({ id: patient.patientId, name: patient.header.name,
        snapshots: patient.snapshots.map(({ snapshotId, payload }) => ({ snapshotId, payload })) });
    }
    return records;
  }, ids);
}

test('automatyczna kopia po zapisie czeka na Terminarz i odtwarza całą nową wizytę', async ({ browser, page, baseURL }) => {
  test.setTimeout(120_000);
  await page.clock.install();
  const start = await createFictionalAccount(page, { shell: true, waitForAccountReadyBeforeReload: true });
  const ids = await start.evaluate(async patients => {
    await window.VildaFileExport.setAutoBackupEnabled(false);
    const ids = [];
    for (const patient of patients) {
      const saved = await window.VildaVault.savePatient(patient, { dedup: false });
      ids.push(saved.patientId);
    }
    return ids;
  }, [fictionalPatient(), fictionalPatient({ firstName: 'Beata' })]);
  const menu = await visibleChromeMenu(page);
  const calendarLink = menu.locator('a[href="terminarz.html"]').first();
  await expect(calendarLink).toBeVisible();

  const held = Promise.withResolvers();
  await page.route(url => url.pathname.endsWith('/terminarz.html') && url.searchParams.has('embedded'),
    async route => { await held.promise; await route.continue(); });
  // The virtual clock crosses the four-second grace period while the
  // calendar response is held, before the twelve-second fallback can run.
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 1000)));
  const latest = fictionalPatient({ weight: 51, note: 'E2E-LIVE-nowa-wizyta' });
  await start.evaluate(async ({ id, patient }) => {
    const vault = window.VildaVault, original = vault.exportVaultBackup;
    window.__exportStarted = [];
    vault.exportVaultBackup = function (...args) {
      const frame = parent.document.querySelector('iframe.app-pane[title="Terminarz"]');
      window.__exportStarted.push({ route: parent.VildaShell.getCurrentRoute(),
        calendarReady: Boolean(frame?.contentWindow.VildaAuthUI?.isBootReady() && frame.contentDocument.querySelector('#tzNext')) });
      return original.apply(this, args);
    };
    await window.VildaFileExport.setAutoBackupEnabled(true);
    patient.visit = window.VildaVisitContext.create({ patientId: id, clinicalDateISO: '2026-07-14' });
    await vault.savePatient(patient, { patientId: id, dedup: false });
  }, { id: ids[0], patient: latest });
  const expected = await histories(start, ids);
  expect(expected.map(record => record.snapshots.length)).toEqual([2, 1]);
  expect(expected[0].snapshots[0].payload).toMatchObject({
    user: { weight: 51 },
    visit: { patientId: ids[0], clinicalDateISO: '2026-07-14' },
    chartCreator: { growth: { free: { height: [{ txt: 'E2E-LIVE-nowa-wizyta' }] } } },
  });
  const download = page.waitForEvent('download');
  try {
    await Promise.all([
      page.waitForRequest(request => new URL(request.url()).pathname.endsWith('/terminarz.html') && request.isNavigationRequest()),
      calendarLink.click({ noWaitAfter: true }),
    ]);
    await page.clock.fastForward(6000);
    expect(await start.evaluate(() => window.__exportStarted)).toEqual([]);
  } finally { held.resolve(); }
  await expect.poll(async () => {
    await page.clock.runFor(50);
    return page.evaluate(() => {
      const frame = document.querySelector('iframe.app-pane[title="Terminarz"]');
      return Boolean(frame?.contentWindow.VildaAuthUI?.isBootReady() && frame.contentDocument.querySelector('#tzNext'));
    });
  }, { timeout: 30_000 }).toBe(true);
  await page.clock.resume();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/\.wiw$/);
  expect(await start.evaluate(() => window.__exportStarted)).toEqual([{ route: 'terminarz', calendarReady: true }]);
  const backup = JSON.parse(await readFile(await file.path(), 'utf8'));

  const clean = await browser.newContext({ baseURL, serviceWorkers: 'block' });
  try {
    const restored = await clean.newPage();
    await restored.goto('/index.html');
    await restored.waitForFunction(() => window.VildaVault);
    await restored.evaluate(data => window.VildaVault.restoreVaultBackup(data, 'E2e#SiatkaNowyPomiar!2026',
      { label: 'Fikcyjne odtworzenie po przejściu do Terminarza' }), backup);
    expect(await histories(restored, ids)).toEqual(expected);
  } finally { await clean.close(); }
});
