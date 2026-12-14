import { test, expect } from '@playwright/test';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { shellFrame } from '../support/centile-live-fixture.mjs';
import { prepareGabinet, startAnonymousMeasurement } from '../support/gabinet-patient-fixture.mjs';
import { openPatientOverview } from '../support/gabinet-visit-navigation.mjs';

test.use({ serviceWorkers:'block', reducedMotion:'reduce' });

async function show(page, route) {
  const title = await page.evaluate(key => {
    window.VildaShell.navigate(key);
    return window.VildaShell.routes[key].title;
  }, route);
  const frame = await shellFrame(page, title);
  await expect(page.locator('iframe.app-pane[title="' + title + '"]')).toBeVisible();
  await frame.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady());
  return frame;
}

async function lunch(frame, date) {
  await frame.locator('#doseLauncherBtn').click();
  await frame.locator('#doseRatioDate').fill(date);
  await frame.locator('#doseMealType').selectOption('obiad');
}

test('Cukrzyca zachowuje obliczenia tej samej osoby i odcina je po zmianie karty lub rozpoczęciu Szybkiej', async ({page}) => {
  test.setTimeout(300_000);
  const {frame, ids} = await prepareGabinet(page);
  await openPatientOverview(frame, ids.a);
  const a = await show(page, 'cukrzyca');
  await a.locator('#calculatorLauncherBtn').click();
  await a.locator('#calcMealType').selectOption('obiad');
  const inputs = {calcDdi:'39', calcCarbs:'51', calcInsulinDose:'5', calcGlucoseBefore:'124', calcGlucoseAfter:'126'};
  for (const [id, value] of Object.entries(inputs)) await a.locator('#' + id).fill(value);
  const date = await a.locator('#calcDate').inputValue();
  await a.locator('#calcSaveBtn').click();
  await expect(a.locator('#calcResultsBody')).toContainText('Obiad', {ignoreCase:true});
  await a.locator('#calculatorBackBtn').click();
  await a.locator('#macroLauncherBtn').click();
  const ingredient = '#macroIngredientList input[data-field="name"]';
  await a.locator(ingredient).first().fill('Przykład A');
  await a.locator('#macroBackBtn').click();
  await lunch(a, date);
  await expect(a.locator('#doseRatioValue')).not.toHaveValue('');
  await expect(a.locator('#doseSensitivityValue')).not.toHaveValue('');
  await a.locator('#doseSettingsToggleBtn').click();
  await a.locator('#doseUseExactValues + span').click();
  await expect(a.locator('#doseUseExactValues')).toBeChecked();
  await a.locator('#doseCarbs').fill('45');

  await show(page, 'start');
  await show(page, 'cukrzyca');
  await expect(a.locator('#doseCarbs')).toHaveValue('45');
  await show(page, 'start');
  await openPatientOverview(frame, ids.b);
  const b = await show(page, 'cukrzyca');
  await b.locator('#calculatorLauncherBtn').click();
  await b.locator('#calcDate').fill(date);
  await expect(b.locator('#calcResultsBody')).toBeEmpty();
  await expect(b.locator('#calcExportPdfBtn')).toBeDisabled();
  await b.locator('#calculatorBackBtn').click();
  await b.locator('#macroLauncherBtn').click();
  await expect(b.locator(ingredient).first()).toHaveValue('');
  await b.locator('#macroBackBtn').click();
  await lunch(b, date);
  await expect(b.locator('#doseRatioValue')).toHaveValue('');
  await expect(b.locator('#doseSensitivityValue')).toHaveValue('');
  await expect(b.locator('#doseCarbs')).toHaveValue('');
  await expect(b.locator('#doseUsePracticalValues')).toBeChecked();
  await b.locator('#doseCarbs').fill('34');

  // The Start menu opens the launcher. Programmatic navigation alone
  // would restore the previously displayed patient overview.
  const menu = await visibleChromeMenu(page);
  await menu.locator('a[href="index.html"]').first().click();
  await expect(frame.locator('#vhomeGabinetStart [data-entry="rapid"]')).toBeVisible({timeout:30000});
  await startAnonymousMeasurement(frame);
  const blank = await show(page, 'cukrzyca');
  await lunch(blank, date);
  for (const field of ['doseCarbs', 'doseRatioValue', 'doseSensitivityValue']) {
    await expect(blank.locator('#' + field)).toHaveValue('');
  }
});
