import { expect, test } from '@playwright/test';
import { czekajNaUstabilizowanyUklad, kliknij } from '../support/uklad-czekanie.mjs';
import { zaakceptujRegulamin } from '../support/atrapa-synchronizacji.mjs';

// Test nie dotyczy regulaminu: wejście bez konta bez ekranu zgody (P-NOWE-WEJSCIE).
test.beforeEach(({ context }) => zaakceptujRegulamin(context));

async function openOptionalDetails(page, selector) {
  for (const details of await page.locator(selector).locator('xpath=ancestor::details').all()) {
    if (await details.getAttribute('open') === null) await details.locator(':scope > summary').click();
  }
}

async function openCalculator(page, version = 'pro') {
  await page.addInitScript(() => {
    window.__CLCR_TEST_LEGACY_BROAD = true;
  });
  await page.goto('/kalkulator-klirens.html', { waitUntil: 'domcontentloaded' });
  const guestButton = page.getByRole('button', {
    name: 'Korzystaj bez logowania',
    exact: true
  });
  await guestButton.waitFor({ state: 'visible' });
  await kliknij(guestButton);
  await page.waitForFunction(
    () => !document.documentElement.classList.contains('vilda-auth-locked')
  );
  await page.waitForFunction(() => (
    typeof window.clcrUpdate === 'function' &&
    Boolean(window.ClcrClinicalSafety) &&
    Boolean(window.ClcrStoneSafety) &&
    Boolean(window.ClcrDialysisSafety) &&
    Boolean(window.ClcrExtendedEgfr) &&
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
  // Globalne funkcje kalkulatora bywają gotowe, zanim dojdzie odroczony arkusz Google Fonts
  // i plik fontu Inter — podmiana kroju przesuwa wtedy cały przepływ dokumentu.
  await czekajNaUstabilizowanyUklad(page);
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
  await page.locator('#sex').selectOption(sex);
  await openOptionalDetails(page, '#weight');
  await page.locator('#weight').fill(String(weight));
  await openOptionalDetails(page, '#height');
  await page.locator('#height').fill(String(height));
}

// Test „automatyczna kategoria G ... kontekst cystatyny w agregacji" USUNIĘTY
// w Fazie 4: walidował zachowanie starego trybu samePatientMode (agregacja
// wielu markerów w jednej karcie), który został wygaszony na rzecz modelu wizyt.

test('nie porównuje U25 eGFRcys z dorosłym równaniem łączonym w wieku 18–25 lat', async ({ page }) => {
  await openCalculator(page);
  await setPatient(page, {
    age: 20,
    sex: 'F',
    weight: 60,
    height: 165
  });
  await page.locator('#formulaPicker').selectOption('ckid_u25_cys');
  await page.waitForFunction(() => window.clcrIsResetting !== true);
  await page.evaluate(() => {
    const scr = document.getElementById('Scr');
    scr.value = '0.9';
    scr.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.locator('#CystatinC').fill('1');
  await expect(page.locator('#CystatinCStandardization')).toHaveValue('');
  await expect(page.locator('#creatinineState')).toHaveValue('unknown');
  await expect(page.locator('.clcr-result-assumptions[data-clcr-formula="ckid_u25_cys"]')).toContainText('IFCC');

  const clcr = page.locator('#clcrInfo');
  await expect(clcr).toContainText(
    'nie implementuje dorosłego równania opartego wyłącznie na cystatynie C'
  );
  await expect(clcr.locator('[data-clcr-formula="egfr_cr_cys"]')).toHaveCount(0);
});
