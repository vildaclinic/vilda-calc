import { expect, test } from '@playwright/test';
import { createFictionalVault, fictionalPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { openPatientOverview } from '../support/gabinet-visit-navigation.mjs';
import { startAnonymousMeasurement } from '../support/gabinet-patient-fixture.mjs';
import { oczekujPlanuPanelu, planPaneluPrzyStarcie } from '../support/plan-panelu-przy-starcie.mjs';

async function open(page, route) {
  const title = await page.evaluate(key => {
    if (key === 'start') window.VildaShell.openStart();
    else window.VildaShell.navigate(key);
    return window.VildaShell.routes[key].title;
  }, route);
  await expect(page.locator('iframe.app-pane[title="' + title + '"]')).toBeVisible();
  const frame = await shellFrame(page, title);
  await frame.waitForFunction(() => window.VildaVault.isUnlocked() && window.VildaAuthUI?.isBootReady());
  if (route !== 'start') await oczekujPlanuPanelu(frame);
  if (route === 'start') await expect(frame.locator('#vhomeGabinetStart [data-entry="rapid"]')).toBeVisible({ timeout: 15_000 });
  return frame;
}

async function expectBlankHoma(homa) {
  for (const id of ['stage', 'glucose', 'insulin']) await expect(homa.locator('#' + id)).toHaveValue('');
  await expect(homa.locator('#glucoseUnit')).toHaveValue('mg');
  for (const id of ['wynik', 'interp', 'visit', 'norms', 'sources']) await expect(homa.locator('#' + id)).toBeEmpty();
}

async function expectSteroidInputs(panel, weight, height) {
  await expect(panel.locator('#weight')).toHaveValue(weight);
  await expect(panel.locator('#height')).toHaveValue(height);
  await expect(panel.locator('.dose-row')).toHaveCount(1);
  await expect(panel.locator('.srcDose')).toHaveValue('');
  await expect(panel.locator('.srcDrug')).toHaveValue('hydrokortyzon');
  await panel.evaluate(() => window.dispatchEvent(new Event('resize')));
  await expect(panel.locator('#results')).toBeHidden();
  await expect(panel.locator('#textResult')).toBeEmpty();
}

test('Steroidy i HOMA zachowują własną wizytę, rozróżniają imienników i czyszczą dane po Szybkiej ścieżce', async ({ page }) => {
  test.setTimeout(240_000);
  await page.route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort());
  // Nowe dokumenty narzędzi czytają wizytę konta PRO przy potwierdzonym planie (#1362).
  await planPaneluPrzyStarcie(page, ['homa-ir.html', 'steroidy.html']);
  const b = fictionalPatient({ height: 151, weight: 38, note: 'E2E-LIVE-B' });
  b.user.dobISO = '2013-04-17';
  const { frame, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true },
    { a: fictionalPatient(), b });
  const snapshots = () => frame.evaluate(async ids => Promise.all(Object.values(ids).map(id => window.VildaVault.getPatient(id))), ids);
  const before = await snapshots();
  await openPatientOverview(frame, ids.a);
  const homa = await open(page, 'homa');
  await expect(homa.locator('#age')).toHaveValue('13');
  await homa.locator('#stage').selectOption('pub');
  await homa.locator('#glucoseUnit').selectOption('mmol');
  await homa.locator('#glucose').fill('6');
  await homa.locator('#insulin').fill('12');
  await expect(homa.locator('#wynik')).toContainText('3.20');

  const steroids = await open(page, 'steroidy');
  await expectSteroidInputs(steroids, '46', '158');
  await steroids.locator('.srcDrug').selectOption('prednizolon');
  await steroids.locator('.srcDose').fill('12');
  await steroids.locator('#addDoseBtn').click();
  await steroids.locator('.srcDose').last().fill('4');
  await expect(steroids.locator('#results')).toBeVisible();
  await expect.poll(() => steroids.evaluate(() => window.VildaPersistence.readSteroidSession()?.rows?.length)).toBe(2);

  await open(page, 'homa');
  await expect(homa.locator('#wynik')).toContainText('3.20');
  await open(page, 'steroidy');
  await expect(steroids.locator('.srcDose').first()).toHaveValue('12');

  await open(page, 'start');
  await openPatientOverview(frame, ids.b);
  const otherHoma = await open(page, 'homa');
  await expect(otherHoma.locator('#age')).toHaveValue('13');
  await expect(otherHoma.locator('#sex')).toHaveValue('boy');
  await expectBlankHoma(otherHoma);
  const otherSteroids = await open(page, 'steroidy');
  await expectSteroidInputs(otherSteroids, '38', '151');
  const dimensions = () => otherSteroids.evaluate(() => {
    const shared = window.VildaPersistence.readShared(), user = window.VildaPersistence.readMainSession().user;
    return [shared.weight, shared.height, shared._vildaPersist?.byId?.height, user.weight, user.height];
  });
  const original = await dimensions();
  await otherSteroids.locator('#weight').fill('39');
  await otherSteroids.locator('.srcDose').fill('3');
  await expect(otherSteroids.locator('#results')).toBeVisible();
  expect(await dimensions()).toEqual(original);

  await open(page, 'start');
  await startAnonymousMeasurement(frame);
  await expectBlankHoma(await open(page, 'homa'));
  await expectSteroidInputs(await open(page, 'steroidy'), '', '');
  expect(await snapshots()).toEqual(before);
});

test('Steroidy samodzielnie przywracają własną wizytę po F5 i odrzucają opóźniony zapis z innego szkicu', async ({ page }) => {
  await page.route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort());
  await page.goto('/steroidy.html');
  await page.evaluate(() => {
    localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
    localStorage.setItem('analyticsConsent', 'denied');
    window.VildaPersistence.writeMainSession({ version: 1, visit: window.VildaVisitContext.create(), user: { weight: 40, height: 140 } });
    window.VildaPersistence.writeSteroidSession({ version: 1, rows: [{ dose: '93' }], weight: '90', height: '190' });
  });
  await page.reload();
  await expectSteroidInputs(page, '40', '140');
  await page.locator('.srcDose').fill('17');
  await expect.poll(() => page.evaluate(() => window.VildaPersistence.readSteroidSession()?.rows[0].dose)).toBe('17');
  await page.reload();
  await expect(page.locator('.srcDose')).toHaveValue('17');
  await expect(page.locator('#results')).toBeVisible();
  await page.evaluate(async () => {
    const dose = document.querySelector('.srcDose');
    dose.value = '18';
    dose.dispatchEvent(new Event('input', { bubbles: true }));
    window.VildaPersistence.writeMainSession({ version: 1, visit: window.VildaVisitContext.create(), user: { weight: 30, height: 130 } });
    // The production autosave runs after 300 ms, the recalculation after 400 ms.
    await new Promise(resolve => { setTimeout(resolve, 500); });
  });
  await expectSteroidInputs(page, '30', '130');
  expect(await page.evaluate(() => window.VildaPersistence.readSteroidSession())).toBeNull();
});
