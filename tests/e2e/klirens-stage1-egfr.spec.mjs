import { expect, test } from '@playwright/test';

async function openOptionalDetails(page, selector) {
  for (const details of await page.locator(selector).locator('xpath=ancestor::details').all()) {
    if (await details.getAttribute('open') === null) await details.locator(':scope > summary').click();
  }
}


async function openCalculator(page) {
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
  // Pierwsze wejście w tej przeglądarce: zgoda na regulamin jest na ekranie wejścia bez konta.
  await page.locator('#vilda-wejscie-zgoda').check();
  await page.getByRole('button', { name: 'Przejdź do narzędzi', exact: true }).click();
  await page.waitForFunction(
    () => !document.documentElement.classList.contains('vilda-auth-locked')
  );
  await page.waitForFunction(() => (
    typeof window.clcrUpdate === 'function' &&
    Boolean(window.ClcrClinicalSafety) &&
    typeof window.applyVersion === 'function'
  ));
  await page.evaluate(() => window.applyVersion('basic'));
  await page.waitForFunction(() => window.currentVersion === 'basic');
}

async function setAge(page, { years, months = 0, days = null }) {
  await page.locator('#age').fill(String(years));
  await openOptionalDetails(page, '#ageMonths');
  await page.locator('#ageMonths').fill(String(months));
  if (days === null) {
    await page.locator('#ageDays').fill('');
  } else {
    await page.locator('#ageDays').fill(String(days));
  }
}

test('nie przypisuje wzoru niemowlęciu po 28. dniu i przed ukończeniem roku', async ({ page }) => {
  await openCalculator(page);
  await setAge(page, { years: 0, months: 1 });
  await page.locator('#weight').fill('4');
  await page.locator('#height').fill('54');
  await page.locator('#Scr').fill('0.4');

  await page.evaluate(() => window.clcrUpdate());
  await expect(page.locator('#clcrInfo')).toContainText('Brak właściwego wzoru');
  await expect(page.locator('#clcrInfo')).not.toContainText('CKiD U25');
  await expect(page.locator('#clcrInfo')).not.toContainText('eGFR noworodka donoszonego');
});

