import { test, expect } from '@playwright/test';
import { createFictionalVault, fictionalPatient, loadPatient } from '../support/centile-live-fixture.mjs';

test.use({ reducedMotion: 'reduce', serviceWorkers: 'block' });

test('Nowa wizyta po usunięciu pomiarów nie dziedziczy obliczeń WHO zamiast OLAF', async ({ page }) => {
  test.setTimeout(150_000);
  const old = fictionalPatient({ age: 2, sex: 'M', weight: 13, height: 86, firstName: 'Test' });
  delete old.user.dobISO;
  delete old.chartCreator;
  old.zscore.dataSource = 'WHO';
  old.advanced.motherHeight = old.advanced.fatherHeight = null;
  Object.assign(old.advanced.data, {
    motherHeight: null, fatherHeight: null,
    measurements: [{ ageMonths: 12, height: 75, weight: 10 }],
    calculationFingerprint: 'M~2~0~86~13~~~~~~~WHO~{"version":1,"current":null,"last":null}~12/75.00/10.00/~{}',
  });
  const { frame, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true },
    { a: old, b: fictionalPatient() });
  const visits = () => frame.evaluate(async ids => ({
    a: await window.VildaVault.getPatientVisits(ids.a),
    b: await window.VildaVault.getPatientVisits(ids.b),
  }), ids);
  const before = await visits();
  await loadPatient(frame, ids.a, 'new');
  await frame.waitForFunction(() => !window.VildaDobAge.restorePending() && !window.VildaPersistence.isAutosaveSuppressed()
    && window.VildaSaveStatusIndicator.getCurrentDecision().ready);
  for (const [field, value] of Object.entries({ age: 3, ageMonths: 0, weight: 16, height: 95 })) {
    await frame.locator('#' + field).fill(String(value));
  }
  await frame.locator('#height').blur();
  await frame.getByRole('combobox', { name: 'Siatki referencyjne' }).selectOption('OLAF');
  await expect(frame.locator('#sourceOlaf')).toBeChecked();
  const open = frame.getByRole('button', { name: 'Pomiary i obliczenia' });
  const dialog = frame.getByRole('dialog', { name: 'Zaawansowane obliczenia wzrostowe' });
  const apply = dialog.getByRole('button', { name: 'Zastosuj dane' });
  await open.click();
  const remove = dialog.getByRole('button', { name: 'Usuń pomiar', exact: true });
  await expect(remove).toHaveCount(2);
  await remove.last().click();
  await remove.last().click();
  await apply.click();
  await expect(dialog).toBeHidden();

  function expectOlaf(payload) {
    expect(payload.user).toMatchObject({ age: 3, height: 95, weight: 16 });
    expect(payload.zscore.dataSource).toBe('OLAF');
    const growth = payload.advanced.data;
    expect(growth).toMatchObject({ currentHeight: 95, currentAgeMonths: 36 });
    expect(growth.calculationFingerprint.split('~')[11]).toBe('OLAF');
    expect(growth.blum.heightSds).toBeCloseTo(-0.6747638327, 8);
  }
  const live = () => frame.evaluate(() => window.VildaDataImportExport.captureCurrentUserDataReadOnly());
  const draft = await live();
  expectOlaf(draft);
  expect(draft.advanced.data.measurements).toEqual([]);
  const save = page.locator('#saveDataBtnSidebar');
  await save.click();
  await expect(page.locator('#vildaSaveFeedback')).toContainText('sprawdź wcześniejsze pomiary', { timeout: 20_000 });
  expect(await visits()).toEqual(before);
  expectOlaf(await live());

  // W historii można odczytać poprzedni pomiar bez otwierania dawnej wizyty do edycji.
  await page.locator('#vildaSaveFeedbackClose').click();
  const header = frame.locator('#vhomeGabinetHeader');
  await header.getByRole('tab', { name: 'Historia wizyt', exact: true }).click();
  const history = frame.getByRole('tabpanel', { name: 'Historia wizyt', exact: true });
  await history.getByRole('button', { name: 'Lista', exact: true }).click();
  await history.locator(`.vhs-list button[data-visit-id="${before.a[0].visitId}"]`).click();
  const view = frame.locator('#vhomeVisitDetail');
  const results = view.getByRole('tabpanel', { name: 'Wyniki', exact: true });
  await expect(results).toContainText(/86(?:,0)?\s*cm/);
  await expect(results).toContainText(/13(?:,0)?\s*kg/);
  await view.getByRole('button', { name: 'Zamknij podgląd wizyty', exact: true }).click();
  await header.getByRole('tab', { name: 'Analiza', exact: true }).click();
  await expect(history).toBeHidden();
  expectOlaf(await live());

  // Po sprawdzeniu poprzedniego pomiaru można zapisać tę samą wizytę bez ponownego wpisywania danych.
  await open.click();
  await dialog.locator('[data-growth-add]').click();
  const row = dialog.locator('[data-growth-row^="new-"]').last();
  for (const [i, value] of ['2', '0', '86', '13'].entries()) {
    await row.locator('[data-growth-history-field="' + i + '"]').fill(value);
  }
  await apply.click();
  await expect(dialog).toBeHidden();
  await save.click();
  await expect.poll(async () => (await visits()).a.length, { timeout: 25_000 }).toBe(2);
  const after = await visits();
  expect(after.b).toEqual(before.b);
  expect(after.a[1]).toEqual(before.a[0]);
  expect(after.a[0]).toMatchObject({ patientId: ids.a, visitId: draft.visit.visitId });
  expectOlaf(after.a[0].payload);
  expect(after.a[0].payload.advanced.data.measurements).toMatchObject([{ ageMonths: 24, height: 86, weight: 13 }]);
});
