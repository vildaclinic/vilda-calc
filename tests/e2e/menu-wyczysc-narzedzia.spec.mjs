import { expect, test } from '@playwright/test';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { prepareGabinet } from '../support/gabinet-patient-fixture.mjs';

test.use({
  serviceWorkers: 'block', reducedMotion: 'reduce',
  trace: { mode: 'retain-on-failure', snapshots: false, screenshots: false, sources: true },
});
test.setTimeout(240_000);

async function show(page, route) {
  const title = await page.evaluate(key => {
    window.VildaShell.navigate(key);
    return window.VildaShell.routes[key].title;
  }, route);
  const pane = page.locator(`iframe.app-pane[title="${title}"]`);
  await expect(pane).toBeVisible();
  const frame = await (await pane.elementHandle()).contentFrame();
  // Some tools use the session bridge without starting their own vault.
  await frame.waitForFunction(() => document.readyState === 'complete' && window.VildaSession?.isLoggedIn());
  return frame;
}

async function reset(page, key, message, accept = true) {
  const clear = (await visibleChromeMenu(page)).locator('[data-menu-clear]');
  await expect(clear).toHaveAttribute('data-clear-mode', 'local');
  await expect(clear).toHaveAttribute('data-clear-key', key);
  await expect(clear).toBeEnabled();
  const dialog = page.waitForEvent('dialog', { timeout: 10_000 }).then(async question => {
    const text = question.message();
    if (accept) await question.accept();
    else await question.dismiss();
    expect(text).toMatch(message);
  });
  await Promise.all([dialog, clear.click()]);
  expect(await page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBeNull();
}

test('Bez karty menu czyści tylko aktywne obliczenie HOMA, Steroidów lub pojedynczego badania', async ({ page }) => {
  const { frame, ids } = await prepareGabinet(page);
  await frame.evaluate(patientId => window.VildaVault.savePatientNote({
    patientId, title: 'Fikcyjny wynik TSH', category: 'wynik-badania', clinicalDateISO: '2026-06-02',
    labResult: { test: 'TSH (tyreotropina)', testKey: 'tsh', value: '2,1 mIU/L', valueNum: 2.1, unit: 'mIU/L' },
  }), ids.b);
  const records = () => frame.evaluate(async ids => Promise.all(Object.values(ids).map(async id => [
    await window.VildaVault.getPatientVisits(id), await window.VildaVault.listPatientNotesForPatient(id),
  ])), ids);
  const before = await records();
  const homa = await show(page, 'homa');
  await homa.locator('#glucose').fill('98');
  await homa.locator('#insulin').fill('12');
  await expect(homa.locator('#wynik')).toBeVisible();
  await reset(page, 'resetBtn', /HOMA-IR/u, false);
  await expect(homa.locator('#glucose')).toHaveValue('98');

  const steroids = await show(page, 'steroidy');
  await steroids.locator('.srcDrug').selectOption('prednizolon');
  await steroids.locator('.srcDose').fill('12');
  await steroids.locator('#addDoseBtn').click();
  await steroids.locator('.srcDose').last().fill('4');
  await expect(steroids.locator('#results')).toBeVisible();
  await reset(page, 'calcForm', /Steroidy/u);
  await expect(steroids.locator('.srcDose')).toHaveCount(1);
  await expect(steroids.locator('.srcDose')).toHaveValue('');
  await steroids.evaluate(() => window.dispatchEvent(new Event('resize')));
  await expect(steroids.locator('#results')).toBeHidden();
  await expect(steroids.locator('#textResult')).toBeEmpty();

  const lab = await show(page, 'lab');
  await lab.locator('#labSubstance').fill('TSH');
  await lab.locator('#labSubstanceDropdown [data-id="tsh"]').click();
  await lab.locator('#labValue').fill('2.34');
  await lab.locator('#labModePackage').click();
  // No chart means the package editor cannot accept measurements. The
  // single result in the other tab must not become the fallback target.
  await expect(lab.locator('#labPackageCard')).toBeVisible();
  await expect((await visibleChromeMenu(page)).locator('[data-menu-clear]')).toBeDisabled();
  await lab.locator('#labModeSingle').click();
  await expect(lab.locator('#labValue')).toHaveValue('2.34');
  await reset(page, 'labClearBtn', /pojedynczego badania/u);
  await expect(lab.locator('#labValue')).toHaveValue('');
  await expect(lab.locator('#labSubstance')).toHaveValue('');

  const again = await show(page, 'homa');
  await expect(again.locator('#glucose')).toHaveValue('98');
  await expect(again.locator('#insulin')).toHaveValue('12');
  await reset(page, 'resetBtn', /HOMA-IR/u);
  await expect(again.locator('#glucose')).toHaveValue('');
  await expect(again.locator('#insulin')).toHaveValue('');
  await expect(again.locator('#wynik')).toBeEmpty();
  expect(await records()).toEqual(before);
});

test('Cukrzyca bez karty udostępnia lokalny reset posiłku i dawki, zachowując obliczenia dnia', async ({ page }) => {
  await prepareGabinet(page);
  const panel = await show(page, 'cukrzyca');
  const clear = (await visibleChromeMenu(page)).locator('[data-menu-clear]');
  await expect(clear).toBeDisabled();
  await panel.locator('#calculatorLauncherBtn').click();
  await panel.locator('#calcMealType').selectOption('obiad');
  const inputs = { calcDdi: '39', calcCarbs: '51', calcInsulinDose: '5', calcGlucoseBefore: '124', calcGlucoseAfter: '126' };
  for (const [id, value] of Object.entries(inputs)) await panel.locator('#' + id).fill(value);
  await panel.locator('#calcSaveBtn').click();
  const table = panel.locator('#calcResultsBody');
  await expect(table).toContainText(/obiad/iu);
  const saved = await table.innerText();
  await expect(clear).toBeDisabled();
  await panel.locator('#calculatorBackBtn').click();
  await panel.locator('#macroLauncherBtn').click();
  const ingredient = panel.locator('#macroIngredientList input[data-field="name"]').first();
  await ingredient.fill('Fikcyjny przykład');
  await reset(page, 'clearMacroFormBtn', /składniki/u);
  await expect(ingredient).toHaveValue('');
  await panel.locator('#macroBackBtn').click();
  await panel.locator('#doseLauncherBtn').click();
  await panel.locator('#doseMealType').selectOption('obiad');
  await panel.locator('#doseCarbs').fill('45');
  await reset(page, 'doseClearBtn', /kalkulatora dawki/u);
  await expect(panel.locator('#doseCarbs')).toHaveValue('');
  await panel.locator('#doseBackBtn').click();
  await expect(clear).toBeDisabled();
  await panel.locator('#calculatorLauncherBtn').click();
  await expect(table).toHaveText(saved, { useInnerText: true });
});
