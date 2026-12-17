import { test, expect } from '@playwright/test';
import { createFictionalVault, fictionalPatient, loadPatient, shellFrame, readyForPatient } from '../support/centile-live-fixture.mjs';

test.use({ reducedMotion: 'reduce', serviceWorkers: 'block' });
test.setTimeout(120_000);

async function begin(page) {
  const prior = fictionalPatient({ age: 3, height: 95, weight: 16 });
  delete prior.user.dobISO;
  delete prior.chartCreator;
  Object.assign(prior.advanced.data, {
    measurements: [{ ageMonths: 24, height: 85, weight: 13 }],
    calculationFingerprint: 'M~3~0~95~16~~165~180~~~~WHO~{"version":1,"current":null,"last":null}~24/85.00/13.00/~{}',
    blum: { heightSds: -0.2922926386 },
  });
  const { frame, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true },
    { a: prior, b: fictionalPatient({ firstName: 'Drugi' }) });
  const rows = () => frame.evaluate(async ids => ({
    a: await window.VildaVault.getPatientVisits(ids.a),
    b: await window.VildaVault.getPatientVisits(ids.b),
  }), ids);
  const before = await rows();
  await loadPatient(frame, ids.a, 'restore');
  // Przywróć stary wynik WHO w tym samym zadaniu przeglądarki co sprawdzana próba zapisu.
  // Wybór OLAF oraz pomiary lekarza pozostają nietknięte.
  await frame.evaluate(() => {
    window.__simulatePreviousWho = (data = window.advancedGrowthData) => {
      if (!data.calculationFingerprint.includes('~OLAF~')) throw new Error('Spodziewano się wyniku OLAF');
      data.calculationFingerprint = data.calculationFingerprint.replace('~OLAF~', '~WHO~');
      data.blum.heightSds = -0.2922926386;
    };
  });
  return { frame, ids, before, rows };
}

function expectOlaf(payload) {
  expect(payload.zscore.dataSource).toBe('OLAF');
  expect(payload.advanced.data.calculationFingerprint.split('~')[11]).toBe('OLAF');
  expect(payload.advanced.data.blum.heightSds).toBeCloseTo(-0.6747638327, 8);
  expect(payload.advanced.data.measurements).toMatchObject([{ ageMonths: 24, height: 85, weight: 13 }]);
}

test('Dawna wizyta i jej szkic po F5 pokazują wynik wybranej siatki bez nadpisywania historii', async ({ page }) => {
  const { frame, ids, before, rows } = await begin(page);
  const status = page.locator('aside.sidebar-v2 [data-menu-save-status]');
  await expect(status).toHaveAttribute('data-save-state', 'saved');
  expectOlaf(await frame.evaluate(() => window.VildaDataImportExport.captureCurrentUserDataReadOnly()));
  expect(await rows()).toEqual(before);
  await frame.evaluate(() => {
    const payload = window.VildaPersistence.readMainSession();
    window.__simulatePreviousWho(payload.advanced.data);
    window.VildaPersistence.writeMainSession(payload);
  });
  await page.reload({waitUntil:'load'});
  const restored = await shellFrame(page);
  await readyForPatient(restored);
  await expect(status).toHaveAttribute('data-save-state', 'saved');
  expectOlaf(await restored.evaluate(() => window.VildaDataImportExport.captureCurrentUserDataReadOnly()));
  expect(await restored.evaluate(id => window.VildaVault.getPatientVisits(id), ids.a)).toEqual(before.a);
  const draft = await restored.evaluate(() => {
    if (!window.VildaDataImportExport.saveMainSessionNow({ force: true })) throw new Error('Brak zapisu szkicu');
    return window.VildaPersistence.readMainSession();
  });
  expectOlaf(draft);
  expect(await restored.evaluate(id => window.VildaVault.getPatientVisits(id), ids.a)).toEqual(before.a);
});

test('Szkic i zapis z Notatnika przeliczają niespójny wynik przed utrwaleniem', async ({ page }) => {
  const { frame, ids, before, rows } = await begin(page);
  const status = page.locator('aside.sidebar-v2 [data-menu-save-status]');
  await frame.locator('#weight').fill('17');
  await frame.locator('#weight').blur();
  await expect(status).toHaveAttribute('data-save-state', 'dirty');
  const draft = await frame.evaluate(() => {
    window.__simulatePreviousWho();
    if (!window.VildaDataImportExport.saveMainSessionNow({ force: true })) throw new Error('Brak zapisu szkicu');
    return window.VildaPersistence.readMainSession();
  });
  expectOlaf(draft);
  await frame.evaluate(() => {
    window.__simulatePreviousWho();
    window.parent.VildaShell.navigate('notatki');
  });
  await expect(page.locator('iframe.app-pane[title="Notatnik"]')).toBeVisible();
  expect(await rows()).toEqual(before);
  await page.locator('#saveDataBtnSidebar').click();
  await expect(status).toHaveAttribute('data-save-state', 'saved');
  const after = await rows();
  expect(after.b).toEqual(before.b);
  expect(after.a).toHaveLength(1);
  expect(after.a[0]).toMatchObject({ patientId: ids.a, snapshotId: before.a[0].snapshotId, rev: before.a[0].rev + 1,
    payload: { user: { weight: 17 } } });
  expectOlaf(after.a[0].payload);
});

test('Brak potwierdzenia źródła blokuje zapis bez zmiany szkicu, historii i danych drugiej osoby', async ({ page }) => {
  const { frame, before, rows } = await begin(page);
  await frame.locator('#weight').fill('17');
  await frame.locator('#weight').blur();
  const status = page.locator('aside.sidebar-v2 [data-menu-save-status]');
  await expect(status).toHaveAttribute('data-save-state', 'dirty');
  const result = await frame.evaluate(async () => {
    window.__simulatePreviousWho();
    const api = window.VildaDataImportExport, store = window.VildaPersistence;
    const draft = JSON.stringify(store.readMainSession());
    let calls = 0;
    const calculate = window.calculateGrowthAdvanced;
    window.calculateGrowthAdvanced = () => { calls++; };
    try {
      api.captureCurrentUserDataReadOnly();
      window.VildaSaveStatusIndicator.getCurrentDecision();
      const reads = calls;
      const written = api.saveMainSessionNow({ force: true });
      const saved = await api.saveUserData();
      return { reads, calls, written, saved: !!saved, unchanged: JSON.stringify(store.readMainSession()) === draft };
    } finally { window.calculateGrowthAdvanced = calculate; }
  });
  expect(result).toEqual({ reads: 0, calls: 2, written: false, saved: false, unchanged: true });
  expect(await rows()).toEqual(before);
  await expect(status).toHaveAttribute('data-save-state', 'dirty');
  await page.locator('#saveDataBtnSidebar').click();
  await expect(status).toHaveAttribute('data-save-state', 'saved');
  const after = await rows();
  expect(after.b).toEqual(before.b);
  expect(after.a[0].rev).toBe(before.a[0].rev + 1);
  expectOlaf(after.a[0].payload);
});
