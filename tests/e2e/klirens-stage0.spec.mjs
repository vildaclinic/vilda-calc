import { expect, test } from '@playwright/test';
import { czekajNaUstabilizowanyUklad, zaznacz, kliknij } from '../support/uklad-czekanie.mjs';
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
  await kliknij(guestButton);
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
  await page.locator('#weight').fill(String(weight));
  await page.locator('#height').fill(String(height));
}

async function confirmUrineCollectionProtocol(page) {
  for (const id of [
    'collectionStartVoidDiscarded',
    'collectionFinalVoidIncluded',
    'collectionNoMissedVoids',
    'collectionNoSpillage',
    'collectionNoExtraVoids',
    'collectionStorageFollowed'
  ]) {
    await zaznacz(page.locator(`#${id}`));
  }
}

async function confirmTimedCollectionProtocol(page) {
  await confirmUrineCollectionProtocol(page);
  await zaznacz(page.locator('#serumSampleDuringCollection'));
  await page.locator('#serumSampleAt').fill('2026-07-27T12:00');
}

async function fillValidAdultKtv(page, overrides = {}) {
  const values = {
    sessions: 3,
    pidi: '2',
    duration: 240,
    uf: 0,
    weight: 70,
    pre: 100,
    post: 30,
    access: 'AVF',
    ...overrides
  };
  await page.locator('#ktvModality').selectOption('IHD');
  await page.locator('#ktvSessionsPerWeek').selectOption(String(values.sessions));
  await page.locator('#ktvPidiDays').selectOption(values.pidi);
  await page.locator('#ktvDurationMinutes').fill(String(values.duration));
  await page.locator('#ktvUF').fill(String(values.uf));
  await page.locator('#ktvW').fill(String(values.weight));
  await page.locator('#ktvUreaAnalyte').selectOption('urea');
  await page.locator('#ktvUreaUnit').selectOption('mg/dL');
  await page.locator('#UreaPre').fill(String(values.pre));
  await page.locator('#UreaPost').fill(String(values.post));
  await page.locator('#ktvAccessType').selectOption(values.access);
  await page.locator('#ktvPostMethod').selectOption('slow_flow_100ml_15s');
  for (const id of [
    'ktvSameSession',
    'ktvPreBeforeDialysis',
    'ktvPreNoDilution'
  ]) {
    await zaznacz(page.locator(`#${id}`));
  }
}

test('filtruje wzory na granicach wieku i liczy Bedside Schwartz u dziecka', async ({ page }) => {
  await openCalculator(page);
  await setPatient(page, {
    age: 16,
    months: 11,
    weight: 30,
    height: 140
  });

  const valuesAt16 = await page.locator('#formulaPicker option').evaluateAll(
    options => options.map(option => option.value)
  );
  expect(valuesAt16).toContain('sch_idms');
  expect(valuesAt16).not.toContain('egfr');
  expect(valuesAt16).not.toContain('cg');
  expect(valuesAt16).not.toContain('sch_var');
  expect(await page.evaluate(() => window.canComputeFormula('egfr'))).toBe(false);

  await page.locator('#formulaPicker').selectOption('sch_idms');
  await page.waitForFunction(() => window.clcrIsResetting !== true);
  await page.locator('#Scr').fill('0.6');
  await page.evaluate(() => window.clcrUpdate());
  await expect(page.locator('#clcrInfo')).toContainText('Bedside Schwartz 2009');
  await expect(page.locator('#clcrInfo')).toContainText('96');
  await expect(page.locator('#clcrInfo')).toContainText('Profil walidacyjny');
  await expect(page.locator('#clcrInfo')).toContainText('15–75');
  await expect(page.locator('#clcrInfo')).not.toContainText('2021 CKD');

  await openOptionalDetails(page, '#ageMonths');

  await page.locator('#ageMonths').fill('10');
  await expect(page.locator('#formulaPicker')).toHaveValue('sch_idms');

  await page.locator('#age').fill('17');
  await openOptionalDetails(page, '#ageMonths');
  await page.locator('#ageMonths').fill('0');
  const valuesAt17 = await page.locator('#formulaPicker option').evaluateAll(
    options => options.map(option => option.value)
  );
  expect(valuesAt17).not.toContain('sch_idms');
  await expect(page.locator('#formulaPicker')).toHaveValue('');
  await expect(page.locator('#clcrInfo')).not.toContainText('Bedside Schwartz 2009');

  await page.locator('#age').fill('18');
  const valuesAt18 = await page.locator('#formulaPicker option').evaluateAll(
    options => options.map(option => option.value)
  );
  expect(valuesAt18).toContain('egfr');
  expect(valuesAt18).toContain('cg');
  expect(valuesAt18).not.toContain('sch_var');
  expect(await page.evaluate(() => window.canComputeFormula('egfr'))).toBe(true);
});

test('opuszczenie PRO bezwarunkowo usuwa Kt/V', async ({ page }) => {
  await openCalculator(page, 'pro');
  await setPatient(page, { age: 50 });
  await zaznacz(page.locator('#ktvToggle'));
  await fillValidAdultKtv(page);
  await expect(page.locator('#ktvResult')).toBeVisible();

  await page.evaluate(() => window.applyVersion('basic'));
  await expect(page.locator('#ktvToggle')).not.toBeChecked();
  await expect(page.locator('#ktvResult')).toBeHidden();
  await expect(page.locator('#ktvResult')).toHaveText('');
  await expect(page.locator('#ktvValidation')).toHaveText('');
});
