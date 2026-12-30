import { expect, test } from '@playwright/test';
import { zaakceptujRegulamin } from '../support/atrapa-synchronizacji.mjs';

// Test nie dotyczy regulaminu: wejście bez konta bez ekranu zgody (P-NOWE-WEJSCIE).
test.beforeEach(({ context }) => zaakceptujRegulamin(context));

async function openOptionalDetails(page, selector) {
  for (const details of await page.locator(selector).locator('xpath=ancestor::details').all()) {
    if (await details.getAttribute('open') === null) await details.locator(':scope > summary').click();
  }
}

async function openCalculator(page, version = 'basic') {
  await page.addInitScript(() => {
    window.__CLCR_TEST_LEGACY_BROAD = true;
  });
  await page.goto('/kalkulator-klirens.html', { waitUntil: 'domcontentloaded' });
  const guestButton = page.getByRole('button', {
    name: 'Korzystaj bez logowania',
    exact: true
  });
  await guestButton.waitFor({ state: 'visible' });
  await guestButton.click();
  await page.waitForFunction(
    () => !document.documentElement.classList.contains('vilda-auth-locked')
  );
  await page.waitForFunction(() => (
    typeof window.clcrUpdate === 'function' &&
    Boolean(window.ClcrClinicalSafety) &&
    typeof window.applyVersion === 'function'
  ));
  await page.evaluate(
    selectedVersion => window.applyVersion(selectedVersion),
    version
  );
  await page.waitForFunction(
    selectedVersion => window.currentVersion === selectedVersion,
    version
  );
}

async function setPatient(page, {
  age,
  months = 0,
  sex = 'M',
  weight = 70,
  height = 175
}) {
  await page.locator('#age').fill(String(age));
  await openOptionalDetails(page, '#ageMonths');
  await page.locator('#ageMonths').fill(String(months));
  if (sex) await page.locator('#sex').selectOption(sex);
  await page.locator('#weight').fill(String(weight));
  await page.locator('#height').fill(String(height));
}

test('nie podstawia domyślnie płci do wzorów zależnych od płci', async ({ page }) => {
  await openCalculator(page);
  await setPatient(page, { age: 20, sex: '' });
  await page.locator('#Scr').fill('0.9');

  await expect(page.locator('#sex')).toHaveValue('');
  expect(await page.evaluate(() => window.canComputeFormula('egfr'))).toBe(false);
  expect(await page.evaluate(() => window.canComputeFormula('ckid_u25'))).toBe(false);
  await expect(page.locator('#clcrInfo')).not.toContainText('2021 CKD');
  await expect(page.locator('#clcrInfo')).not.toContainText('CKiD U25');

  await page.locator('#sex').selectOption('F');
  expect(await page.evaluate(() => window.canComputeFormula('egfr'))).toBe(true);
  expect(await page.evaluate(() => window.canComputeFormula('ckid_u25'))).toBe(true);
  await expect(page.locator('#clcrInfo')).toContainText('2021 CKD');
  await expect(page.locator('#clcrInfo')).toContainText('CKiD U25');
});


