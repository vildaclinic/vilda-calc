import { expect, test } from '@playwright/test';
import { createFictionalVault, fictionalPatient, loadPatient } from '../support/centile-live-fixture.mjs';

test.use({ serviceWorkers: 'block' });
test.setTimeout(150_000);

async function newVisit(page, pro, sex) {
  await page.route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort());
  const a = fictionalPatient({ age: 1, sex, weight: 9, height: 74, firstName: 'Test' });
  delete a.user.dobISO; // Ręczny wiek, bez późniejszego przeliczenia z daty urodzenia.
  delete a.chartCreator;
  a.advanced.data.measurements = [];
  if (!pro) a.zscore = { resultsMode: false };
  const { frame, ids } = await createFictionalVault(page,
    { shell: true, pro, waitForAccountReadyBeforeReload: true }, { a, b: fictionalPatient() });
  await loadPatient(frame, ids.a, 'new');
  if (!pro) await frame.evaluate(() => {
    const toggle = document.getElementById('resultsModeToggle');
    if (toggle.checked) toggle.click();
  });
  await frame.waitForFunction(mode => document.getElementById('resultsModeToggle').checked === mode
    && !window.VildaDobAge.restorePending() && !window.VildaPersistence.isAutosaveSuppressed()
    && window.VildaSaveStatusIndicator.getCurrentDecision().ready, pro);
  return { frame, ids };
}

async function displayed(frame, source, text) {
  await expect(frame.locator('input[name="dataSource"]:checked')).toHaveValue(source);
  await expect(frame.locator('#whResult')).toContainText(text, { timeout: 15_000 });
}

async function saveAndCheck(page, frame, ids, input, source, percentile) {
  const expected = await frame.evaluate(({ input, source }) => window.VildaSdsWzrostu.policz({
    plec: input.sex, wzrost: input.height, wiekMies: input.age * 12 + input.ageMonths, zrodlo: source,
  }), { input, source });
  expect(expected.centyl).toBeCloseTo(percentile, 1);
  const other = await frame.evaluate(id => window.VildaVault.getPatientVisits(id), ids.b);
  await page.locator('#saveDataBtnSidebar').click();
  await expect.poll(() => frame.evaluate(async id => (await window.VildaVault.getPatientVisits(id)).length, ids.a),
    { timeout: 25_000 }).toBe(2);

  // Po zapisie formularz może być już przeliczony, a w sejfie nadal tkwi wynik sprzed zmiany.
  const [visit, untouched] = await frame.evaluate(async ({ a, b }) => [
    (await window.VildaVault.getPatientVisits(a))[0], await window.VildaVault.getPatientVisits(b),
  ], ids);
  expect(untouched).toEqual(other);
  expect(visit.patientId).toBe(ids.a);
  expect(visit.payload.visit.patientId).toBe(ids.a);
  expect(visit.payload.user).toMatchObject(input);
  expect(visit.payload.zscore.dataSource).toBe(source);
  const growth = visit.payload.advanced.data;
  expect(growth.adultHeightLMS.siatka).toBe(source);
  expect(growth.targetStats.siatka).toBe(source);
  expect(growth.blum.heightSds).toBeCloseTo(expected.sds, 8);
  expect(growth.bayleyPinneau.profileModel.heightPercentile).toBe(percentile);
}

for (const pro of [false, true]) {
  const mode = pro ? 'profesjonalne' : 'podstawowe';
  const infant = pro ? 'PALCZEWSKA' : 'WHO';

  test(`Wyniki ${mode} — zmiana 3 → 2 → 3 lata strzałkami zachowuje zgodność siatki w sejfie`, async ({ page }) => {
    const { frame, ids } = await newVisit(page, pro, 'M');
    const input = { age: 3, ageMonths: 0, weight: 16, height: 95 };
    for (const [key, value] of Object.entries(input)) await frame.locator('#' + key).fill(String(value));
    await frame.locator('#height').blur();
    await displayed(frame, 'OLAF', '25 centyl');
    const age = frame.locator('#age');
    await age.press('ArrowDown');
    await age.press('Tab');
    await displayed(frame, infant, '99 centyl');
    expect.soft(await frame.evaluate(() => window.advGrowthPredictionsMatchCurrentInput())).toBe(true);
    await age.press('ArrowUp');
    await age.press('Tab');
    await displayed(frame, 'OLAF', pro ? '25 centyl (hSDS −0,67)' : 'Wzrost: 25 centyl');
    await saveAndCheck(page, frame, ids, { ...input, sex: 'M' }, 'OLAF', 25);
  });

  test(`Wyniki ${mode} — wiek 15 miesięcy i wzrost w jednej klatce, potem zapis wizyty`, async ({ page }) => {
    const { frame, ids } = await newVisit(page, pro, 'F');
    const input = { age: 1, ageMonths: 3, weight: 10, height: 78 };
    // Osobne wywołania fill pozwalały zdążyć automatycznej zmianie siatki przed wpisaniem wzrostu.
    await frame.evaluate(values => {
      for (const [key, value] of Object.entries(values)) {
        const node = document.getElementById(key);
        node.focus();
        node.value = String(value);
        node.dispatchEvent(new Event('input', { bubbles: true }));
        node.dispatchEvent(new Event('change', { bubbles: true }));
        node.blur();
      }
    }, input);
    await displayed(frame, infant, pro ? '41 centyl (hSDS −0,23)' : 'Wzrost: 57 centyl');
    await saveAndCheck(page, frame, ids, { ...input, sex: 'F' }, infant, pro ? 40.8 : 57.1);
  });
}
