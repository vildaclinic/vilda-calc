import { expect, test } from '@playwright/test';
import { czekajNaUstabilizowanyUklad, kliknij, ustawNaMiejscu, zaznacz } from '../support/uklad-czekanie.mjs';
import { zaakceptujRegulamin } from '../support/atrapa-synchronizacji.mjs';

// Test nie dotyczy regulaminu: wejście bez konta bez ekranu zgody (P-NOWE-WEJSCIE).
test.beforeEach(({ context }) => zaakceptujRegulamin(context));

async function openOptionalDetails(page, selector) {
  for (const details of await page.locator(selector).locator('xpath=ancestor::details').all()) {
    if (await details.getAttribute('open') === null) await details.locator(':scope > summary').click();
  }
}

async function setRecordedStandardization(page, values) {
  await page.evaluate(context => {
    for (const [id, value] of Object.entries(context)) {
      const field = document.getElementById(id);
      field.value = value;
      field.dispatchEvent(new Event('change', { bubbles: true }));
    }
    window.clcrUpdate();
  }, values);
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

async function completeTimedCollection(page, {
  volume = 1000,
  hours = 24
} = {}) {
  await page.locator('#V24').fill(String(volume));
  const duration = page.locator('#Cl24DurationHours');
  if (hours !== 24) {
    // This file deliberately aggregates several panels in the legacy broad
    // fixture. Enter a nondefault time through the real single-formula UI,
    // then return to that fixture without changing the entered specimen.
    const broadLevel = await page.evaluate(() => document.documentElement.classList.contains('clcr-legacy-broad') ? window.currentVersion : null);
    if (broadLevel) await page.evaluate(() => window.ClcrUiWorkflow.selectFormula('cl24', { guide: false }));
    if (!await duration.isVisible()) {
      await kliknij(page.locator('#clcrCommonDuration').getByRole('button', { name: 'Zmień', exact: true }));
    }
    await duration.fill(String(hours));
    if (broadLevel) await page.evaluate(level => {
      document.getElementById('formulaPicker').value = '';
      window.applyVersion(level);
      window.clcrUpdate();
    }, broadLevel);
  }
  // A fresh collection is already 24 h; unrelated legacy dates and six checked
  // protocol boxes are no longer prerequisites for its numerical result.
  await expect(duration).toHaveValue(String(hours));
  await expect(page.locator('#Cl24DurationSource')).toHaveValue(hours === 24 ? 'assumed-24h' : 'hours');
}

async function completeAdultKtv(page, overrides = {}) {
  const input = {
    sessions: 3,
    pidi: '2',
    duration: 240,
    uf: 0,
    weight: 70,
    pre: 100,
    post: 30,
    access: 'AVF',
    postMethod: 'slow_flow_100ml_15s',
    ...overrides
  };
  await zaznacz(page.locator('#ktvToggle'));
  await page.locator('#ktvModality').selectOption('IHD');
  await page.locator('#ktvSessionsPerWeek').selectOption(String(input.sessions));
  await page.locator('#ktvPidiDays').selectOption(input.pidi);
  await page.locator('#ktvDurationMinutes').fill(String(input.duration));
  await page.locator('#ktvUF').fill(String(input.uf));
  await page.locator('#ktvW').fill(String(input.weight));
  await page.locator('#ktvUreaAnalyte').selectOption('urea');
  await page.locator('#ktvUreaUnit').selectOption('mg/dL');
  await page.locator('#UreaPre').fill(String(input.pre));
  await page.locator('#UreaPost').fill(String(input.post));
  await page.locator('#ktvAccessType').selectOption(input.access);
  await page.locator('#ktvPostMethod').selectOption(input.postMethod);
  for (const id of [
    'ktvSameSession',
    'ktvPreBeforeDialysis',
    'ktvPreNoDilution'
  ]) {
    await zaznacz(page.locator(`#${id}`));
  }
}

test('dorosły panel kamicy przelicza masę i mmol oraz stosuje EAU i odrębny profil szczawianów ERKNet', async ({ page }) => {
  await openCalculator(page);
  await setPatient(page, { age: 50, sex: 'F' });
  await completeTimedCollection(page);
  for (const id of [
    'stoneMetabolicEvaluationContext',
    'stoneCollectionPlausibilityReviewed',
    'stoneTwoCollectionsConfirmed',
    'stonePhPersistent'
  ]) {
    await zaznacz(page.locator(`#${id}`));
  }
  await page.locator('#U_Ca').fill('9');
  await page.locator('#U_Mg').fill('50');
  await page.locator('#U_UA').fill('70');
  await page.locator('#U_PO4').fill('110');
  await page.locator('#U_Ox').fill('5');
  await page.locator('#oxalateReportingEntity').selectOption('oxalic_acid');
  await page.locator('#U_Cit').fill('30');
  await page.locator('#U_Cys').fill('4');
  await page.locator('#pH24').fill('5.4');

  const stone = page.locator('#stoneInfo');
  await expect(stone).toContainText(/Wapń\s*w\s*DZM:\s*9[.,]000\s*mmol\/24\s*h/);
  await expect(stone).toContainText(/Magnez\s*w\s*DZM:\s*2[.,]057\s*mmol\/24\s*h/);
  await expect(stone).toContainText('Fosfor nieorganiczny (Pᵢ) w DZM');
  await expect(stone).toContainText('mg P/24 h');
  // Ox DZM ma jeden wynik dobowy z własną normą ERKNet/OxalEurope.
  // Starsza karta kamicowa nie może go dublować ani stosować progu 0,5 mmol/24 h.
  const oxalate = page.locator('[data-clcr-series="Ox_total24"]');
  await expect(oxalate).toHaveCount(1);
  await expect(page.locator('#elecInfo [data-clcr-series="Ox_total24"]')).toHaveCount(1);
  await expect(page.locator('.result-box[data-clcr-formula="Ox_mgkg"]')).toHaveCount(1);
  await expect(stone.locator('[data-clcr-formula="Ox_mgkg"]')).toHaveCount(0);
  await expect(oxalate.locator('.clcr-result-value')).toHaveText('50');
  await expect(oxalate.locator('.ox-dzm-result-unit')).toHaveText('mg/24 h');
  await expect(oxalate.locator('.clcr-result-reference-value')).toHaveText('<41,42');
  await expect(oxalate).toHaveAttribute('data-clcr-tone', 'warning');
  const oxalateSnapshot = JSON.parse(await oxalate.getAttribute('data-clcr-ox-dzm-snapshot'));
  expect(oxalateSnapshot).toMatchObject({
    valid: true,
    rawValue: 50,
    unit: 'mg/24 h',
    reportingBasis: 'oxalic-acid',
    status: 'high',
    outOfRange: true,
    policy: { id: 'erknet-oxaleurope-2023-oxalate-dzm-v1' },
    reference: { sourceUpper: 0.46, upperInclusive: false, sourceId: 'ERKNET_OXALEUROPE_2023' }
  });
  expect(oxalateSnapshot.reference.upper).toBeCloseTo(41.416054, 8);
  // Cytryniany również mają jeden wynik dobowy, bez duplikatu w starym
  // panelu. Adapter dawnego U_Cit zachowuje masę kwasu cytrynowego.
  const citrate = page.locator('[data-clcr-series="Cit_total24"]');
  await expect(citrate).toHaveCount(1);
  await expect(page.locator('#elecInfo [data-clcr-series="Cit_total24"]')).toHaveCount(1);
  await expect(page.locator('.result-box[data-clcr-formula="Cit_mgkg"]')).toHaveCount(1);
  await expect(stone.locator('[data-clcr-formula="Cit_mgkg"]')).toHaveCount(0);
  await expect(citrate.locator('.clcr-result-value')).toHaveText('300');
  await expect(citrate.locator('.cit-dzm-result-unit')).toHaveText('mg/24 h');
  await expect(citrate.locator('.clcr-result-reference-value')).toHaveText('≥365');
  await expect(citrate.locator('.cit-dzm-reference-unit')).toHaveText('mg/24 h');
  await expect(citrate).toHaveAttribute('data-clcr-tone', 'warning');
  await expect(citrate).toHaveAttribute('data-clcr-assessment', 'outside');
  const citrateSnapshot = JSON.parse(await citrate.getAttribute('data-clcr-cit-dzm-snapshot'));
  expect(citrateSnapshot).toMatchObject({
    valid: true,
    rawValue: 300,
    unit: 'mg/24 h',
    reportingBasis: 'citric-acid',
    status: 'low',
    outOfRange: true,
    referenceAvailable: true,
    referenceActive: true,
    policy: { id: 'eau-2026-citrate-dzm-v1' },
    input: { concentration: '30', concentrationUnit: 'mg/dL', volume: '1000', hours: '24', reportingEntity: 'citric_acid', sex: 'F' },
    reference: { sourceLower: 1.9, sourceUnit: 'mmol/24 h', lowerInclusive: true, operator: '≥', sourceId: 'EAU_UROLITHIASIS_2026' }
  });
  expect(citrateSnapshot.reference.lower).toBeCloseTo(365.03465, 8);
  expect(citrateSnapshot.dailyMmol).toBeCloseTo(300 / 192.1235, 12);
  expect(citrateSnapshot.dailyMmol).toBeLessThan(1.9);
  await expect(stone).toContainText('przekracza 8,0 mmol/24 h');
  await expect(stone).toContainText('poniżej 3,0 mmol/24 h');
  await expect(stone).toContainText('przekracza próg EAU 4,0 mmol/24 h');
  await expect(citrate).toContainText('Mała ilość cytrynianów osłabia ochronę przed tworzeniem złogów wapniowych');
  await expect(stone).toContainText('ogólnego celu EAU 2,5 L/24 h');
  const dzmPh = stone.locator('.clcr-result-card[data-clcr-series="pH24"]');
  await expect(dzmPh).toHaveCount(1);
  await expect(dzmPh).toHaveAttribute('data-clcr-value', '5.4');
  await expect(dzmPh).toHaveAttribute('data-clcr-tone', 'normal');
  await expect(dzmPh).toContainText('4,5–8,0');
  await expect(dzmPh).toContainText('Kwaśny odczyn sprzyja krystalizacji kwasu moczowego');
  await expect(stone).not.toContainText('wzorzec hiperkwasowego moczu');
  await expect(stone).not.toContainText('mg/kg/24 h');
});

test('pediatryczny Ca w DZM zachowuje EAU, a Ca/Cr ma odrębny zakres Mayo także na granicy wieku', async ({ page }) => {
  await openCalculator(page);
  await setPatient(page, {
    age: 2,
    months: 6,
    weight: 10,
    height: 90
  });
  await completeTimedCollection(page);
  for (const id of [
    'stoneMetabolicEvaluationContext',
    'stoneCollectionPlausibilityReviewed',
    'stoneTwoCollectionsConfirmed'
  ]) {
    await zaznacz(page.locator(`#${id}`));
  }
  await page.locator('#U_Ca').fill('0.9');
  await zaznacz(page.locator('#spotSameSpecimen'));
  await page.locator('#Ca_spot').fill('2.5');
  await page.locator('#Ca_spot_unit').selectOption('mmol/L');
  await page.locator('#Ucr_spot').fill('100');
  await page.locator('#Ucr_spot_unit').selectOption('mg/dl');

  const stone = page.locator('#stoneInfo');
  const spot = page.locator('[data-clcr-series="CaCr_spot"]');
  await expect(stone).toContainText('Wapń w DZM — pediatria');
  await expect(stone).toContainText('poniżej opublikowanego przez EAU progu 0,1 mmol/kg/24 h');
  await expect(spot).toHaveCount(1);
  await expect(spot).toHaveAttribute('data-clcr-tone', 'success');
  await expect(spot.locator('.clcr-result-reference-value')).toHaveText('0,02–0,5');
  expect(JSON.parse(await spot.getAttribute('data-clcr-cacr-snapshot'))).toMatchObject({
    valid: true,
    rawValue: 0.100195,
    unit: 'mg/mg',
    status: 'within',
    profileId: 'MAYO_CACR3_RANDOM_2026_10',
    source: { id: 'MAYO_CACR3' },
    reference: { nativeLow: 0.02, nativeHigh: 0.5 }
  });
  await expect(stone).toContainText('Mayo');

  await page.locator('#age').fill('3');
  await openOptionalDetails(page, '#ageMonths');
  await page.locator('#ageMonths').fill('0');
  await expect(spot.locator('.clcr-result-reference-value')).toHaveText('0,02–0,41');
  await expect(spot).toHaveAttribute('data-clcr-tone', 'success');
  expect(JSON.parse(await spot.getAttribute('data-clcr-cacr-snapshot'))).toMatchObject({
    rawValue: 0.100195,
    status: 'within',
    profileId: 'MAYO_CACR3_RANDOM_2026_10',
    source: { id: 'MAYO_CACR3' },
    reference: { nativeLow: 0.02, nativeHigh: 0.41 }
  });
  await expect(stone).toContainText('poniżej opublikowanego przez EAU progu 0,1 mmol/kg/24 h');
  await expect(stone).not.toContainText('dokładnej granicy 1., 3., 5. lub 7. roku życia');
  await expect(stone.locator('.out-of-range')).toHaveCount(0);
});

test('pediatryczny Ca/Cr używa dokładnych mas molowych i odrębnego zakresu Mayo', async ({ page }) => {
  await openCalculator(page, 'spot');
  await setPatient(page, {
    age: 8,
    weight: 25,
    height: 125
  });
  await zaznacz(page.locator('#spotSameSpecimen'));
  await page.locator('#Ca_spot').fill('0.6');
  await page.locator('#Ca_spot_unit').selectOption('mmol/L');
  await page.locator('#Ucr_spot').fill('1000');
  await page.locator('#Ucr_spot_unit').selectOption('umol');

  const stone = page.locator('#stoneInfo');
  const spot = page.locator('[data-clcr-series="CaCr_spot"]');
  await expect(spot).toHaveCount(1);
  await expect.poll(async () => Number(await spot.getAttribute('data-clcr-value'))).toBeCloseTo(0.212577793493635, 12);
  await expect(spot).toHaveAttribute('data-clcr-tone', 'success');
  await expect(spot.locator('.clcr-result-reference-value')).toHaveText('0,01–0,25');
  await expect(stone).toContainText('Mayo');
});

test('Ca/Cr poniżej dolnej granicy Mayo zachowuje odchylenie i dokładny wynik', async ({ page }) => {
  await openCalculator(page, 'spot');
  await setPatient(page, {
    age: 8,
    weight: 25,
    height: 125
  });
  await zaznacz(page.locator('#spotSameSpecimen'));
  await page.locator('#Ca_spot').fill('0.996');
  await page.locator('#Ca_spot_unit').selectOption('mg/dl');
  await page.locator('#Ucr_spot').fill('100');
  await page.locator('#Ucr_spot_unit').selectOption('mg/dl');

  const stone = page.locator('#stoneInfo');
  const spot = page.locator('[data-clcr-series="CaCr_spot"]');
  await expect(spot).toHaveCount(1);
  await expect.poll(async () => Number(await spot.getAttribute('data-clcr-value'))).toBeCloseTo(0.00996, 12);
  await expect(spot).toHaveAttribute('data-clcr-tone', 'warning');
  await expect(spot).toContainText('Poniżej normy dla wieku');
  await expect(spot.locator('.clcr-result-reference-value')).toHaveText('0,01–0,25');
  await expect(spot.locator('.clcr-result-value')).toHaveText('0,00996');
  await expect(spot).toHaveAttribute('data-clcr-boundary', '');
  await expect(spot.locator('.cacr-boundary-note')).toHaveCount(0);
  expect(JSON.parse(await spot.getAttribute('data-clcr-cacr-snapshot'))).toMatchObject({
    valid: true,
    rawValue: 0.00996,
    unit: 'mg/mg',
    status: 'below',
    category: 'below',
    profileId: 'MAYO_CACR3_RANDOM_2026_10',
    source: { id: 'MAYO_CACR3' },
    reference: { nativeLow: 0.01, nativeHigh: 0.25 },
    display: { value: '0.00996', text: '0.00996', rounded: false, approximate: false }
  });
  await expect(stone).toContainText('Mayo');
});

test('próbka punktowa zachowuje nieznaną postać Ox/Cr i nie zakłada postaci masowej Cit/Cr', async ({ page }) => {
  await openCalculator(page, 'spot');
  await setPatient(page, {
    age: 8,
    weight: 25,
    height: 125
  });
  await zaznacz(page.locator('#spotSameSpecimen'));
  await page.locator('#Ucr_spot').fill('10');
  await page.locator('#Ucr_spot_unit').selectOption('mg/dl');
  await page.locator('#Ox_Cr_spot').fill('1');
  await page.locator('#Ox_Cr_spot_unit').selectOption('mg/dL:unknown');
  await page.locator('#Cit_Cr_spot').fill('2');

  const stone = page.locator('#stoneInfo');
  const oxcr = stone.locator('[data-clcr-series="OxCr_spot"]');
  await expect(oxcr).toHaveAttribute('data-clcr-assessment', 'unassessed');
  await expect(oxcr).toContainText('Nie podano postaci analitu');
  await page.locator('#Ox_Cr_spot_unit').selectOption('mg/dL:acid');
  await expect(oxcr).toContainText('kwas szczawiowy');
  await expect(page.locator('#Ox_Cr_spot_unit')).toHaveValue('mg/dL:acid');
  expect(JSON.parse(await oxcr.getAttribute('data-clcr-oxcr-snapshot')).basis).toBe('acid');
  await expect(oxcr).toHaveAttribute('data-clcr-assessment', 'above');
  await expect.poll(async () => Number(await oxcr.getAttribute('data-clcr-value'))).toBe(0.1);
  const citcr = stone.locator('[data-clcr-series="CitCr_spot"]');
  await expect(page.locator('#Cit_Cr_spot_unit')).toHaveValue('umol/L');
  await expect(citcr.locator('.clcr-result-unit')).toHaveText('µmol/mmol');
  let citrateSnapshot = JSON.parse(await citcr.getAttribute('data-clcr-citcr-snapshot'));
  expect(citrateSnapshot.basis).toBe('');
  expect(citrateSnapshot.rawValue).toBeCloseTo(2.2624, 10);
  expect(citrateSnapshot.referenceAvailable).toBe(true);
  expect(citrateSnapshot.source.id).toBe('PATHWEST_CITCR_SPOT_2025');

  await page.locator('#Cit_Cr_spot_unit').selectOption('mg/dL');
  await expect(citcr.locator('.clcr-result-unit')).toHaveText('mg/mg');
  await expect(citcr).toHaveAttribute('data-clcr-assessment', 'unassessed');
  citrateSnapshot = JSON.parse(await citcr.getAttribute('data-clcr-citcr-snapshot'));
  expect(citrateSnapshot.rawValue).toBe(0.2);
  expect(citrateSnapshot.basis).toBe('unknown');
  expect(citrateSnapshot.referenceAvailable).toBe(false);
  await expect(citcr.locator('.clcr-result-reference')).toHaveCount(0);
  await expect(citcr).toContainText('Nie podano postaci analitu');
});

test('progi DZM pozostają wstrzymane, gdy bieżąca zbiórka nie trwa dokładnie 24 godzin', async ({ page }) => {
  await openCalculator(page);
  await setPatient(page, { age: 50, sex: 'F' });
  await completeTimedCollection(page, {
    volume: 500,
    hours: 12
  });
  for (const id of [
    'stoneMetabolicEvaluationContext',
    'stoneCollectionPlausibilityReviewed',
    'stoneTwoCollectionsConfirmed'
  ]) {
    await zaznacz(page.locator(`#${id}`));
  }
  await page.locator('#U_Ca').fill('9');

  const stone = page.locator('#stoneInfo');
  await expect(stone).toContainText(/Wapń\s*w\s*DZM:\s*9[.,]000\s*mmol\/24\s*h/);
  await expect(stone).toContainText(
    'bieżąca zbiórka trwająca dokładnie 24 godziny'
  );
  await expect(stone).not.toContainText('przekracza 8,0 mmol/24 h');
});

test('wynik kamicowy zachowuje próg cystyny, a pH DZM dokładny odczyt z własną normą', async ({ page }) => {
  await openCalculator(page);
  await setPatient(page, { age: 50, sex: 'F' });
  await completeTimedCollection(page);
  for (const id of [
    'stoneMetabolicEvaluationContext',
    'stoneCollectionPlausibilityReviewed',
    'stoneTwoCollectionsConfirmed'
  ]) {
    await zaznacz(page.locator(`#${id}`));
  }
  await page.locator('#U_Cys').fill('3.005');
  await page.locator('#pH24').fill('5.4999');

  const stone = page.locator('#stoneInfo');
  await expect(stone).toContainText(/Cystyna\s*w\s*DZM:\s*>0[.,]125\s*mmol\/24\s*h/);
  await expect(stone).toContainText('przekracza 0,125 mmol/24 h');
  const dzmPh = stone.locator('.clcr-result-card[data-clcr-series="pH24"]');
  await expect(dzmPh).toHaveAttribute('data-clcr-value', '5.4999');
  await expect(dzmPh.locator('.clcr-result-value')).toHaveText('5,4999');
  await expect(dzmPh).toContainText('Norma ogólna');
  await expect(dzmPh).toContainText('Kwaśny odczyn sprzyja krystalizacji kwasu moczowego');
  await expect(stone).not.toContainText('wzorzec hiperkwasowego moczu');
  const before = JSON.parse(await dzmPh.getAttribute('data-clcr-ph-dzm-snapshot'));

  await zaznacz(page.locator('#stonePhPersistent'));
  expect(JSON.parse(await dzmPh.getAttribute('data-clcr-ph-dzm-snapshot'))).toEqual(before);
  await expect(stone).not.toContainText('wzorzec hiperkwasowego moczu');

  await zaznacz(page.locator('#stoneKnownCystinuria'));
  await expect(stone).toContainText(
    'W rozpoznanej cystynurii nie zastosowano progu przesiewowego'
  );
  await expect(stone).not.toContainText('przekracza 0,125 mmol/24 h');
});

test('pH DZM i drugiego porannego moczu zachowują dokładność oraz odrębne porównania bez automatycznej diagnozy RTA', async ({ page }) => {
  await openCalculator(page);
  await setPatient(page, { age: 50, sex: 'F' });
  await completeTimedCollection(page);
  for (const id of [
    'stoneMetabolicEvaluationContext',
    'stoneCollectionPlausibilityReviewed',
    'stoneTwoCollectionsConfirmed',
    'stonePhPersistent',
    'stoneSpotFasting',
    'stoneUtiExcluded'
  ]) {
    await zaznacz(page.locator(`#${id}`));
  }
  await page.locator('#spotSampleKind').selectOption('secondMorning');
  await page.locator('#pH24').fill('6.2004');
  await page.locator('#U_pH').fill('5.8004');

  const stone = page.locator('#stoneInfo');
  const dzmPh = stone.locator('.clcr-result-card[data-clcr-series="pH24"]');
  await expect(dzmPh).toHaveAttribute('data-clcr-value', '6.2004');
  await expect(dzmPh.locator('.clcr-result-value')).toHaveText('6,2004');
  await expect(dzmPh).toHaveAttribute('data-clcr-tone', 'normal');
  await expect(dzmPh).toContainText('4,5–8,0');
  const dzmSnapshot = JSON.parse(await dzmPh.getAttribute('data-clcr-ph-dzm-snapshot'));
  expect(dzmSnapshot.reference.sourceIds).toContain('MAYO_UPH24');
  // The audited single-sample card preserves every entered decimal instead of
  // substituting the former >5.80 boundary label from the separate EAU context.
  const spotPh = stone.locator('.clcr-result-card[data-clcr-series="pH_spot"]');
  await expect(spotPh).toHaveAttribute('data-clcr-value', '5.8004');
  await expect(spotPh).toHaveAttribute('data-clcr-display-value', '5,8004');
  await expect(spotPh.locator('.clcr-result-value')).toHaveText('5,8004');
  await expect(stone).not.toContainText('spełniają przesiewowy wzorzec EAU');
  await expect(page.locator('#clcr-ph-dzm-details')).toContainText('Samo pH DZM >6,2 nie rozpoznaje kwasicy cewkowej');
  const dotSnapshot = JSON.parse(await spotPh.getAttribute('data-clcr-ph-snapshot'));
  expect(dotSnapshot.input.urinePh).toBe('5.8004');

  // The text field accepts the Polish decimal separator. The same measured
  // value must remain available to the existing timed-urine context too.
  await page.locator('#U_pH').fill('5,8004');
  await expect(spotPh).toHaveAttribute('data-clcr-value', '5.8004');
  await expect(spotPh).toHaveAttribute('data-clcr-display-value', '5,8004');
  await expect(spotPh.locator('.clcr-result-value')).toHaveText('5,8004');
  const commaSnapshot = JSON.parse(await spotPh.getAttribute('data-clcr-ph-snapshot'));
  expect(commaSnapshot).toEqual({
    ...dotSnapshot,
    input: { ...dotSnapshot.input, urinePh: '5,8004' }
  });
  await expect(page.locator('#pH24')).toHaveValue('6.2004');
  expect(JSON.parse(await dzmPh.getAttribute('data-clcr-ph-dzm-snapshot'))).toEqual(dzmSnapshot);
  await expect(stone).not.toContainText('spełniają przesiewowy wzorzec EAU');
  // An invalid spot value must remove its own card without changing the
  // independently measured DZM value or manufacturing a qualifying RTA screen.
  for (const invalid of ['0x6', '0b110', '15', '5.8000000000000000004']) {
    await page.locator('#U_pH').fill(invalid);
    await expect(spotPh).toHaveCount(0);
    expect(await page.evaluate(() => window.evaluateClcrPh().valid)).toBe(false);
    await expect(stone).not.toContainText('spełniają przesiewowy wzorzec EAU');
    expect(JSON.parse(await dzmPh.getAttribute('data-clcr-ph-dzm-snapshot'))).toEqual(dzmSnapshot);
    await expect(page.locator('#pH24')).toHaveValue('6.2004');
  }
  await page.locator('#U_pH').fill('5,8004');
  await expect(spotPh).toHaveAttribute('data-clcr-value', '5.8004');
  await expect(stone).not.toContainText('spełniają przesiewowy wzorzec EAU');
  expect(JSON.parse(await dzmPh.getAttribute('data-clcr-ph-dzm-snapshot'))).toEqual(dzmSnapshot);
});

test('Kt/V pokazuje exact GFAC, eKt/V, URR i warunkową ocenę z aktualnym Kru', async ({ page }) => {
  await openCalculator(page);
  await setPatient(page, { age: 50 });
  await completeAdultKtv(page);
  await page.locator('#ktvKru').fill('1');
  await page.locator('#ktvKruMeasuredAt').fill(
    await page.evaluate(() => window.ClcrDialysisSafety.localIsoDate(new Date()))
  );
  await zaznacz(page.locator('#ktvTreatmentsDelivered'));

  await expect(page.locator('#ktvResult')).toContainText(/1[.,]32/);
  await expect(page.locator('#ktvResult')).toContainText(/GFAC\s*0[.,]0080/);
  await expect(page.locator('#ektvResult')).toContainText(/1[.,]15/);
  await expect(page.locator('#ektvResult')).toContainText('C=35 min');
  await expect(page.locator('#urrResult')).toContainText(/70[.,]0%/);
  await expect(page.locator('#ktvResult')).toContainText(
    'Minimum osiągnięte; poniżej celu'
  );

  await ustawNaMiejscu(page.locator('#ktvSameSession'));
  await page.locator('#ktvSameSession').uncheck();
  await expect(page.locator('#ktvResult')).toBeHidden();
  await expect(page.locator('#ktvValidation')).toContainText(
    'tej samej sesji'
  );
});

test('inne schematy i pediatria pozostają bez dorosłych progów Kt/V', async ({ page }) => {
  await openCalculator(page);
  await setPatient(page, { age: 50 });
  await completeAdultKtv(page, { sessions: 4, pidi: '1' });
  await expect(page.locator('#ktvResult')).toContainText(/GFAC\s*0[.,]0155/);
  await expect(page.locator('#ktvResult')).toContainText(
    'potrzebny jest stdKt/V'
  );
  await expect(page.locator('#ktvResult')).not.toContainText(
    'Cel sesyjny osiągnięty'
  );

  await page.locator('#age').fill('10');
  await openOptionalDetails(page, '#ageMonths');
  await page.locator('#ageMonths').fill('0');
  await expect(page.locator('#ktvResult')).toBeVisible();
  await expect(page.locator('#ektvResult')).toBeHidden();
  await expect(page.locator('#ktvResult')).toContainText(
    'Wynik pediatryczny ma charakter techniczny'
  );

  await page.locator('#ktvPostMethod').selectOption('stop_dialysate_3min');
  await expect(page.locator('#ktvResult')).toBeHidden();
  await expect(page.locator('#ktvValidation')).toContainText(
    'nie została zwalidowana w dializie pediatrycznej'
  );
});

test('rozszerzony eGFR ujawnia założenia IDMS/IFCC, blokuje sprzeczne oznaczenia i rozdziela średnią od BSA', async ({ page }) => {
  await openCalculator(page);
  await setPatient(page, {
    age: 10,
    sex: 'M',
    weight: 30,
    height: 140
  });
  await page.locator('#formulaPicker').selectOption('ckid_u25_cr_cys');
  await page.waitForFunction(() => window.clcrIsResetting !== true);
  await page.locator('#Scr').fill('0.6');
  await page.locator('#CystatinC').fill('1');

  const clcr = page.locator('#clcrInfo');
  await expect(clcr).toContainText('CKiD U25 eGFRcr‑cys (średnia)');
  await expect(clcr.locator('.clcr-result-card[data-clcr-series="ckid_u25_cr_cys"] .clcr-result-value')).toHaveText('86');
  await expect(clcr.locator('[data-clcr-average-components] [data-clcr-component]')).toHaveCount(2);
  await expect(clcr).not.toContainText('Powierzchnia ciała');
  await expect(page.locator('#weight')).toHaveValue('30');
  await expect(page.locator('#weight')).toBeHidden();
  await expect(page.locator('.clcr-result-assumptions[data-clcr-formula="ckid_u25_cr_cys"]')).toContainText('IDMS');
  await expect(page.locator('.clcr-result-assumptions[data-clcr-formula="ckid_u25_cr_cys"]')).toContainText('IFCC');
  await expect(page.locator('#ScrAssay')).toHaveValue('');
  await expect(page.locator('#CystatinCStandardization')).toHaveValue('');
  await expect(page.locator('#CystatinCAssayMethod')).toHaveValue('');
  await expect(page.locator('#creatinineState')).toHaveValue('unknown');

  // Przygotuj kolejny profil w ścieżce, która rzeczywiście używa masy i wzrostu.
  // Średnia U25 i dorosły cr-cys nie pytają o te dodatkowe dane.
  await page.evaluate(() => window.ClcrUiWorkflow.selectFormula('cg_norm'));
  await page.waitForFunction(() => window.clcrIsResetting !== true);
  await page.locator('#age').fill('50');
  await openOptionalDetails(page, '#weight');
  await page.locator('#weight').fill('70');
  await openOptionalDetails(page, '#height');
  await page.locator('#height').fill('175');
  await page.evaluate(() => window.ClcrUiWorkflow.selectFormula('egfr_cr_cys'));
  await page.waitForFunction(() => window.clcrIsResetting !== true);
  await page.locator('#Scr').fill('1');
  await page.locator('#CystatinC').fill('1');
  for (const id of ['ScrAssay', 'CystatinCStandardization', 'CystatinCAssayMethod', 'CrCysStandardizationConfirmed', 'creatinineState', 'suspectedAKI', 'weight', 'height']) {
    await expect(page.locator(`#${id}`)).toBeHidden();
  }
  await expect(page.locator('[data-clcr-marker-context]')).toBeHidden();
  await expect(page.locator('#CrCysStandardizationConfirmed')).not.toBeChecked();
  await expect(clcr).toContainText('2021 CKD‑EPI eGFRcr‑cys');
  await expect(clcr).toContainText('88');
  await expect(clcr).toContainText('Powierzchnia ciała (Du Bois)');
  const card = page.locator('#clcrResultReport .clcr-result-card[data-clcr-series="egfr_cr_cys"]');
  await expect(card.locator('.clcr-result-value')).toHaveText('88');
  const assumptions = page.locator('.clcr-result-assumptions[data-clcr-formula="egfr_cr_cys"]');
  await expect(assumptions).toBeVisible();
  await expect(assumptions).toContainText('IDMS');
  await expect(assumptions).toContainText('IFCC');

  // Dawne odpowiedzi łączyły brak potwierdzenia z inną metodą. Nie są
  // dowodem niezgodności i nie mogą stać się potwierdzeniem laboratoryjnym.
  await setRecordedStandardization(page, { ScrAssay: 'not_idms', CystatinCStandardization: 'not_ifcc' });
  await expect(card.locator('.clcr-result-value')).toHaveText('88');
  await expect(page.locator('#ScrAssay')).toHaveValue('not_idms');
  await expect(page.locator('#CystatinCStandardization')).toHaveValue('not_ifcc');
  await expect(page.locator('#CrCysStandardizationConfirmed')).not.toBeChecked();

  for (const [id, incompatible, reason] of [
    ['ScrAssay', 'non_idms', 'jawnie niezgodne z IDMS'],
    ['CystatinCStandardization', 'non_ifcc', 'jawnie niezgodne ze standardem IFCC'],
  ]) {
    await setRecordedStandardization(page, { ScrAssay: '', CystatinCStandardization: '', [id]: incompatible });
    expect(await page.evaluate(() => window.canComputeFormula('egfr_cr_cys'))).toBe(false);
    await expect(card).toHaveCount(0);
    await expect(clcr).toContainText(reason);
    await expect(clcr).not.toContainText('Kategoria GFR wg KDIGO');
  }
  await setRecordedStandardization(page, { ScrAssay: '', CystatinCStandardization: '' });
  await expect(card.locator('.clcr-result-value')).toHaveText('88');
  await expect(page.locator('#CrCysStandardizationConfirmed')).not.toBeChecked();
});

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
