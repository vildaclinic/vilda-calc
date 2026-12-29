import { expect, test } from '@playwright/test';
import { zaakceptujRegulamin } from '../support/atrapa-synchronizacji.mjs';

// Test nie dotyczy regulaminu: wejście bez konta bez ekranu zgody (P-NOWE-WEJSCIE).
test.beforeEach(({ context }) => zaakceptujRegulamin(context));

async function openFieldDetails(page, selector) {
  if (['#age', '#ageMonths'].includes(selector)) {
    const ageEdit = page.locator('.acr-patient-age__edit');
    if (await ageEdit.isVisible() && await ageEdit.getAttribute('aria-expanded') === 'false') await ageEdit.click();
  }
  for (const details of await page.locator(selector).locator('xpath=ancestor::details').all()) {
    if (await details.getAttribute('open') === null) {
      await details.locator(':scope > summary').click();
    }
  }
}

async function openCalculator(page) {
  await page.route(
    /^https:\/\/(?:fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.sheetjs\.com|cdn\.jsdelivr\.net)\//,
    route => route.abort()
  );
  await page.goto('/kalkulator-klirens.html', {
    waitUntil: 'domcontentloaded',
  });
  const guestButton = page.getByRole('button', {
    name: 'Korzystaj bez logowania',
    exact: true,
  });
  await guestButton.waitFor({ state: 'visible' });
  await guestButton.evaluate(button => button.click());
  await page.waitForFunction(
    () => !document.documentElement.classList.contains('vilda-auth-locked')
  );
  await page.waitForFunction(
    () =>
      Boolean(window.ClcrUiWorkflow) &&
      Boolean(window.ClcrUiModel) &&
      document.documentElement.classList.contains('clcr-workflow-ready')
  );
  await expect(page.locator('#formulaSearch')).toBeVisible();

  const consentDecline = page.locator('#consent-decline');
  if (await consentDecline.isVisible().catch(() => false)) {
    await consentDecline.click();
  }
}

async function selectFromSearch(page, query, formulaId) {
  // Reopen the intent-controlled dropdown before entering a new search.
  await page.locator('#formulaSearch').click();
  await page.locator('#formulaSearch').fill(query);
  const result = page.locator(
    `#formulaLive .clcr-search-result[data-formula-id="${formulaId}"]`
  );
  await expect(result).toBeVisible();
  await result.click();
  await page.waitForFunction(
    expectedId =>
      window.ClcrUiWorkflow?.state?.activeFormulaId === expectedId &&
      document.getElementById('formulaPicker')?.value === expectedId,
    formulaId
  );
}

test('globalna wyszukiwarka ACR otwiera osobną ścieżkę próbki moczu', async ({
  page,
}) => {
  await openCalculator(page);
  await selectFromSearch(page, 'ACR', 'ACR');

  expect(
    await page.evaluate(() => ({
      level: window.ClcrUiWorkflow.state.level,
      version: window.currentVersion,
    }))
  ).toEqual({ level: 'spot', version: 'spot' });
  await expect(page.locator('#version-spot')).toHaveClass(/selected/);
  await expect(page.locator('#U_Alb')).toBeVisible();
  await expect(page.locator('#U_Prot_spot')).toBeHidden();
  await expect(page.locator('#Ucr_spot')).toBeVisible();
  await expect(
    page.locator('.clcr-field[data-clcr-field-id="U_Alb"]')
  ).toHaveAttribute('data-clcr-status', 'required');
  await expect(page.locator('#ui_spotSameSpecimen_answer')).toBeHidden();
  await expect(page.locator('#ACR_entry_mode')).toHaveValue('concentration');
  await expect(page.locator('#U_Alb_unit')).toBeVisible();
  await expect(page.locator('#spotSampleKind')).toBeHidden();
  await openFieldDetails(page, '#spotSampleKind');
  await expect(page.locator('#U_Prot_spot')).toBeHidden();
  await expect(page.locator('#spotSampleKind')).toBeVisible();
  await expect(page.locator('#U_ACR')).toBeHidden();
  await expect(page.locator('#U_PCR')).toBeHidden();
  await expect(page.locator('#clcrReadiness')).toContainText(
    'Do obliczenia'
  );
});

test('wyszukiwarka rozpoznaje zwarty alias tmpgfr', async ({ page }) => {
  await openCalculator(page);
  await selectFromSearch(page, 'tmpgfr', 'TMP_GFR');

  await expect(page.locator('#version-spot')).toHaveClass(/selected/);
  await expect(page.locator('#U_PO4_spot')).toBeVisible();
  await expect(page.locator('#S_PO4_spot')).toBeVisible();
  await expect(page.locator('#Ucr_spot')).toBeVisible();
  await expect(page.locator('#Scr_spot')).toBeVisible();
  await expect(page.locator('#tmpOvernightFasting')).toBeHidden();
  await expect(page.locator('#tmpPairedSameTime')).toBeHidden();
  await expect(page.locator('#tmpBurosumab')).toBeVisible();
  await expect(page.locator('#tmpBurosumab')).not.toBeChecked();
  await expect(page.locator('#tmpDaysSinceDose')).toBeHidden();
});

test('czynniki zakłócające i opcjonalny kontekst ograniczają tylko interpretację aktywnej formuły', async ({
  page,
}) => {
  await openCalculator(page);
  await selectFromSearch(page, 'ACR', 'ACR');
  await page.locator('#U_Alb').fill('42');
  await page.locator('#Ucr_spot').fill('100');
  await expect(page.locator('#ACR_entry_mode')).toHaveValue('concentration');
  await openFieldDetails(page, '#spotSampleKind');
  await page.locator('#spotSampleKind').selectOption('firstMorning');
  await openFieldDetails(page, '#age');
  await page.locator('#age').fill('10');
  await openFieldDetails(page, '#ageMonths');
  await page.locator('#ageMonths').fill('0');
  await expect(page.locator('#sex')).toBeHidden();
  await openFieldDetails(page, '#spotMenstruation');
  await page.locator('#spotMenstruation').check();

  await expect.poll(async () =>
    page.evaluate(() => window.getClcrFormulaReadiness('ACR'))
  ).toMatchObject({
    valueReady: true,
    interpretationReady: false,
    limitations: [expect.stringMatching(/Miesiączka/i)],
  });

  await selectFromSearch(page, 'FEHCO3', 'FEHCO3_spot');
  await page.locator('#U_HCO3_spot').fill('20');
  await page.locator('#S_HCO3_spot').fill('24');
  await page.locator('#Ucr_spot').fill('100');
  await page.locator('#Scr_spot').fill('1');
  // FEHCO₃ needs the four concentrations, without a second interpretation
  // questionnaire. A known loading fact must not certify its protocol.
  for (const selector of ['#ui_spotPairedChemistry_answer', '#spotSampleKind', '#spotBicarbonateLoad']) {
    await expect(page.locator(selector)).toBeHidden();
  }
  await expect(page.locator('#spotBicarbonateLoad')).not.toBeChecked();
  await expect.poll(async () =>
    page.evaluate(() => window.getClcrFormulaReadiness('FEHCO3_spot'))
  ).toMatchObject({
    valueReady: true,
    missingFieldIds: [],
    interpretationMissingFieldIds: [],
    limitations: [],
  });
  await expect(page.locator('#clcrReadiness')).toBeHidden();
  const fehco3 = page.locator('#clcrResultReport [data-clcr-series="FEHCO3_spot"]');
  await expect(fehco3).toBeVisible();
  await expect(fehco3).toHaveAttribute('data-clcr-tone', 'neutral');
  await expect(fehco3).toContainText('Brak normy do porównania');
  await expect(fehco3).toContainText('Sam wynik nie potwierdza ani nie wyklucza');
  const initial = JSON.parse(await fehco3.getAttribute('data-clcr-fehco3-snapshot'));
  expect(initial.rawValue).toBeCloseTo(5 / 6, 12);
  expect(initial).toMatchObject({
    exactValue: { numerator: '5', denominator: '6' }, outOfRange: null,
    protocol: { bicarbonateLoad: null, completion: 'not-assessed', comparisonActive: false },
  });

  await page.evaluate(() => {
    const session = window.buildClcrSessionSnapshot();
    session.inputs.spotBicarbonateLoad = true;
    session.inputs.ui_spotBicarbonateLoad_answer = 'yes';
    window.applyClcrSessionSnapshot(session, { update: true, dispatchEvents: false, preserveAcrossVersions: true });
  });
  await expect.poll(async () =>
    JSON.parse(await fehco3.getAttribute('data-clcr-fehco3-snapshot'))
  ).toMatchObject({
    rawValue: initial.rawValue,
    outOfRange: null,
    protocol: { bicarbonateLoad: true, completion: 'not-assessed', comparisonActive: false },
  });
  await expect(page.locator('#spotBicarbonateLoad')).toBeHidden();
  await expect(page.locator('#clcrReadiness')).toBeHidden();
});

test('wyszukanie KT/V otwiera formularz PRO bez widocznego przełącznika', async ({
  page,
}) => {
  await openCalculator(page);
  await selectFromSearch(page, 'KT/V', 'KTV');

  expect(
    await page.evaluate(() => ({
      level: window.ClcrUiWorkflow.state.level,
      version: window.currentVersion,
    }))
  ).toEqual({ level: 'pro', version: 'pro' });
  await expect(page.locator('#version-pro')).toHaveClass(/selected/);
  await expect(page.locator('#ktvInputCard')).toBeVisible();
  await expect(page.locator('#ktvCard')).toBeHidden();
  await expect(page.locator('#ktvModality')).toBeHidden();
  for (const id of ['UreaPre', 'UreaPost', 'ktvDurationMinutes', 'ktvUF', 'ktvW', 'ktvSessionsPerWeek', 'ktvPidiDays']) {
    await expect(page.locator('#' + id)).toBeVisible();
    await expect(page.locator(`[data-clcr-field-id="${id}"]`)).toHaveAttribute('data-clcr-status', 'required');
  }
  await expect(page.locator('#ktvRequiredCount')).toHaveText('0/7');
  await expect(page.locator('#ktvToggle')).toBeHidden();
  for (const fieldId of [
    'ktvSameSession',
    'ktvPreBeforeDialysis',
    'ktvPreNoDilution',
  ]) {
    await expect(page.locator(`#ui_${fieldId}_answer`)).toBeHidden();
  }
  for (const id of ['ktvPostMethod', 'ktvKru', 'ktvKruMeasuredAt', 'ktvTreatmentsDelivered']) await expect(page.locator('#' + id)).toBeHidden();
  await expect(page.locator('#clcrReadiness')).toBeHidden();
  await page.locator('button[data-clcr-ktv-variant="ektv"]').click();
  await expect(page.locator('#ktvRequiredCount')).toHaveText('0/8');
  await expect(page.locator('#ktvAccessType')).toBeVisible();
  await page.locator('button[data-clcr-ktv-variant="urr"]').click();
  await expect(page.locator('#ktvRequiredCount')).toHaveText('0/2');
  await expect(page.locator('#UreaPre')).toBeVisible(); await expect(page.locator('#UreaPost')).toBeVisible();
  for (const id of ['ktvDurationMinutes', 'ktvUF', 'ktvW', 'ktvSessionsPerWeek', 'ktvPidiDays', 'ktvAccessType']) await expect(page.locator('#' + id)).toBeHidden();
});

// Citrate uses its dedicated amount inputs and clock. Historical collection
// facts still come from the shared DZM context and must remain authoritative.
test('DZM przyjmuje 24 h bez ankiety, zapisuje źródło czasu i blokuje jawną negatywną informację', async ({ page }) => {
  await openCalculator(page);
  await selectFromSearch(page, 'Cit_mgkg', 'Cit_mgkg');
  const hours = page.locator('#CITDZM_collectionHours');
  await expect(hours).toHaveValue('24');
  await expect(hours).toBeVisible();
  await expect(page.locator('#CITDZM_collectionSource')).toHaveValue('assumed-24h');
  await expect(page.locator('#citDzmInputCard')).toContainText('Domyślnie 24 godziny');
  await expect(page.locator('#collectionStartAt')).toBeHidden();
  await expect(page.locator('#collectionEndAt')).toBeHidden();
  await expect(page.locator('#clcrDzmQualityGroup')).toBeHidden();
  const qualityIds = [
    'collectionStartVoidDiscarded', 'collectionFinalVoidIncluded',
    'collectionNoMissedVoids', 'collectionNoSpillage',
    'collectionNoExtraVoids', 'collectionStorageFollowed',
  ];
  for (const id of qualityIds) {
    await expect(page.locator('#' + id)).not.toBeChecked();
    await expect(page.locator('#ui_' + id + '_answer')).toBeHidden();
  }
  const readiness = await page.evaluate(() => window.getClcrFormulaReadiness('Cit_mgkg'));
  for (const id of ['collectionStartAt', 'collectionEndAt', ...qualityIds]) expect(readiness.missingFieldIds).not.toContain(id);
  await expect(page.locator('#clcrReadiness')).not.toContainText('Jakość czasowej lub dobowej zbiórki moczu');
  await expect(page.locator('#weight')).toBeHidden();
  await page.locator('#CITDZM_concentration').fill('1.2');
  await page.locator('#CITDZM_volume').fill('1000');
  const capture = () => page.evaluate(() => window.ClcrVisitSave.collectActiveDatapoints(document, { formulaId: 'Cit_mgkg' })
    .map(point => ({ value: point.rawValue ?? point.valueNum, hours: point.capture?.values?.CITDZM_collectionHours, source: point.capture?.values?.CITDZM_collectionSource })));
  await expect.poll(capture).toEqual([{ value: 1.2, hours: '24', source: 'assumed-24h' }]);
  expect(await page.evaluate(() => window.ClcrCollectionDuration.readFromDocument(document, { fieldId: 'CITDZM_collectionHours' }))).toMatchObject({ valid: true, complete: true, assumed: true, protocolMode: 'assumed-complete' });

  await hours.fill('12');
  await expect(page.locator('#CITDZM_collectionSource')).toHaveValue('hours');
  await expect.poll(capture).toEqual([{ value: 2.4, hours: '12', source: 'hours' }]);
  for (const id of qualityIds) await expect(page.locator('#' + id)).not.toBeChecked();

  // Imported negative information stays authoritative even though the new
  // form does not ask the doctor to confirm six collection questions.
  const applied = await page.evaluate(() => {
    const snapshot = window.buildClcrSessionSnapshot();
    const patch = { collectionStartVoidDiscarded: false, ui_collectionStartVoidDiscarded_answer: 'no' };
    Object.assign(snapshot.inputs, patch);
    Object.assign(snapshot.preservedInputs, patch);
    return window.applyClcrSessionSnapshot(snapshot, { source: 'e2e-known-collection-problem', update: true });
  });
  expect(applied).toBe(true);
  await expect.poll(async () => page.evaluate(() => window.canComputeFormula('Cit_mgkg'))).toBe(false);
  await expect.poll(capture).toEqual([]);
  expect(await page.evaluate(() => window.ClcrCollectionDuration.readFromDocument(document, { fieldId: 'CITDZM_collectionHours' }))).toMatchObject({ complete: false, knownProblems: ['collectionStartVoidDiscarded'] });
  expect((await page.evaluate(() => window.buildClcrSessionSnapshot())).inputs).toMatchObject({ CITDZM_collectionHours: '12', CITDZM_collectionSource: 'hours', ui_collectionStartVoidDiscarded_answer: 'no' });
});

test('pojedyncza widoczna kolumna DZM zajmuje całą szerokość przy 1600 px', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await openCalculator(page);
  await selectFromSearch(page, 'Cit_mgkg', 'Cit_mgkg');

  const columns = page.locator('#clcrForm > .param-row > .param-col');
  await expect(columns).toHaveCount(2);
  await expect(columns.nth(0)).toBeHidden();
  await expect(columns.nth(1)).toBeHidden();
  await expect(page.locator('#citDzmInputCard')).toBeVisible();

  const desktopLayout = await page.evaluate(() => {
    const row = document.getElementById('clcrForm');
    const dzm = document.getElementById('citDzmInputCard');
    const rowRect = row.getBoundingClientRect();
    const dzmRect = dzm.getBoundingClientRect();
    return {
      visibleColumns: [...row.querySelectorAll('.cit-dzm-input-card')].filter(card => card.checkVisibility()).length,
      leftDifference: Math.abs(rowRect.left - dzmRect.left),
      widthDifference: Math.abs(rowRect.width - dzmRect.width),
    };
  });
  expect(desktopLayout.visibleColumns).toBe(1);
  expect(desktopLayout.leftDifference).toBeLessThanOrEqual(1);
  expect(desktopLayout.widthDifference).toBeLessThanOrEqual(2);
});

test('DZM inicjalizuje pełną szerokość bez przewijania przy 320 px', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 760 });
  await openCalculator(page);
  await selectFromSearch(page, 'Cit_mgkg', 'Cit_mgkg');

  const columns = page.locator('#clcrForm > .param-row > .param-col');
  await expect(columns.nth(0)).toBeHidden();
  await expect(columns.nth(1)).toBeHidden();
  await expect(page.locator('#citDzmInputCard')).toBeVisible();
  const mobileLayout = await page.evaluate(() => {
    const row = document.getElementById('clcrForm');
    const dzm = document.getElementById('citDzmInputCard');
    const rowRect = row.getBoundingClientRect();
    const dzmRect = dzm.getBoundingClientRect();
    return {
      clientWidth: document.documentElement.clientWidth,
      scrollWidth: document.documentElement.scrollWidth,
      leftDifference: Math.abs(rowRect.left - dzmRect.left),
      widthDifference: Math.abs(rowRect.width - dzmRect.width),
    };
  });
  expect(mobileLayout.scrollWidth).toBeLessThanOrEqual(
    mobileLayout.clientWidth + 1
  );
  expect(mobileLayout.leftDifference).toBeLessThanOrEqual(1);
  expect(mobileLayout.widthDifference).toBeLessThanOrEqual(2);
});

test('po restore korekta zapisanej odpowiedzi DZM nie wraca do starego vaultu', async ({ page }) => {
  await openCalculator(page);
  await selectFromSearch(page, 'Cit_mgkg', 'Cit_mgkg');
  await page.waitForFunction(() => typeof window.applyClcrSessionSnapshot === 'function');
  const qualityIds = [
    'collectionStartVoidDiscarded', 'collectionFinalVoidIncluded',
    'collectionNoMissedVoids', 'collectionNoSpillage',
    'collectionNoExtraVoids', 'collectionStorageFollowed',
  ];
  const applied = await page.evaluate(ids => {
    const inputs = { currentVersion: 'pro', formulaPicker: 'Cit_mgkg', age: '10', ageMonths: '0', weight: '60',
      CITDZM_inputMode: 'concentration', CITDZM_concentration: '1.2', CITDZM_concentrationUnit: 'mmol/L',
      CITDZM_volume: '1000', CITDZM_volumeUnit: 'mL', CITDZM_reportingEntity: 'unknown',
      CITDZM_collectionHours: '24', CITDZM_collectionSource: 'captured', CITDZM_durationNeedsConfirmation: 'false',
      collectionStartAt: '2026-07-27T08:00', collectionEndAt: '2026-07-28T08:00' };
    ids.forEach((id, index) => {
      const answer = index === 0 ? 'no' : index === 1 ? 'unknown' : 'yes';
      inputs[id] = answer === 'yes';
      inputs['ui_' + id + '_answer'] = answer;
    });
    return window.applyClcrSessionSnapshot({ version: 2, currentVersion: 'pro', selectedFormula: 'Cit_mgkg',
      preserveAcrossVersions: true, preservedInputs: { ...inputs }, inputs },
    { source: 'e2e-dzm-restore', update: true, dispatchEvents: false, preserveAcrossVersions: true });
  }, qualityIds);
  expect(applied).toBe(true);
  await expect(page.locator('#clcrDzmQualityGroup')).toBeHidden();
  const imported = await page.evaluate(() => window.buildClcrSessionSnapshot());
  expect(imported.inputs).toMatchObject({ ui_collectionStartVoidDiscarded_answer: 'no', ui_collectionFinalVoidIncluded_answer: 'unknown' });
  await expect(page.locator('#ui_collectionStartVoidDiscarded_answer')).toBeHidden();
  await expect(page.locator('#ui_collectionFinalVoidIncluded_answer')).toBeHidden();
  await expect(page.locator('#CITDZM_collectionHours')).toHaveValue('24');
  await expect(page.locator('#CITDZM_collectionSource')).toHaveValue('captured');
  expect(await page.evaluate(() => window.canComputeFormula('Cit_mgkg'))).toBe(false);
  expect(await page.evaluate(() => window.ClcrVisitSave.collectActiveDatapoints(document, { formulaId: 'Cit_mgkg' }))).toEqual([]);

  // A corrected incoming record is the editing path for historical protocol
  // facts. It must replace the old negative fact in both DOM and the vault.
  expect(await page.evaluate(ids => {
    const snapshot = window.buildClcrSessionSnapshot();
    for (const id of ids) {
      snapshot.inputs[id] = snapshot.preservedInputs[id] = true;
      snapshot.inputs['ui_' + id + '_answer'] = snapshot.preservedInputs['ui_' + id + '_answer'] = 'yes';
    }
    return window.applyClcrSessionSnapshot(snapshot, { source: 'e2e-corrected-dzm-record', update: true, preserveAcrossVersions: true });
  }, qualityIds)).toBe(true);
  await expect.poll(async () => page.evaluate(() => window.getClcrFormulaReadiness('Cit_mgkg'))).toMatchObject({ valueReady: true, missingFieldIds: [], hasBlockedProtocol: false });
  for (const id of qualityIds) {
    await expect(page.locator('#' + id)).toBeChecked();
    await expect(page.locator('#ui_' + id + '_answer')).toBeHidden();
  }
  await page.evaluate(() => window.ClcrUiWorkflow.refresh());
  const restored = await page.evaluate(() => ({ snapshot: window.buildClcrSessionSnapshot(), vault: window.__vildaClcrVersionValueVault,
    points: window.ClcrVisitSave.collectActiveDatapoints(document, { formulaId: 'Cit_mgkg' }) }));
  for (const id of qualityIds) {
    expect(restored.snapshot.inputs[id]).toBe(true);
    expect(restored.snapshot.inputs['ui_' + id + '_answer']).toBe('yes');
    expect(restored.vault['ui_' + id + '_answer']).toBe('yes');
  }
  expect(restored.points).toHaveLength(1);
  expect(restored.points[0].rawValue ?? restored.points[0].valueNum).toBe(1.2);
  expect(restored.points[0].capture.values).toMatchObject({ CITDZM_collectionHours: '24', CITDZM_collectionSource: 'captured', ui_collectionStartVoidDiscarded_answer: 'yes', ui_collectionFinalVoidIncluded_answer: 'yes' });
  await expect(page.locator('#clcrDzmQualityGroup')).toBeHidden();
});

test('CKD-EPI pokazuje listę braków, a błąd ukrytego pola spot nie bramkuje wyniku', async ({
  page,
}) => {
  await openCalculator(page);
  await selectFromSearch(page, 'CKD-EPI eGFRcr', 'egfr');

  const readiness = page.locator('#clcrReadiness');
  await expect(readiness).toContainText('Do obliczenia');
  await expect(readiness.locator('.clcr-missing-link')).toHaveCount(3);
  await expect(readiness).toContainText('Wiek');
  await expect(readiness).toContainText('Płeć');
  await expect(readiness).toContainText('Kreatynina');

  await page.evaluate(() => {
    const hiddenSpotField = document.getElementById('U_PO4_spot');
    hiddenSpotField.value = '999';
    hiddenSpotField.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(page.locator('#U_PO4_spot')).toHaveClass(/error/);
  expect(
    await page.evaluate(() =>
      window.ClcrUiWorkflow.hasBlockingValidationError()
    )
  ).toBe(false);
  await expect(readiness).not.toHaveClass(/clcr-readiness--error/);

  await page.locator('details.clcr-context-details:has(#height) > summary').click();
  await page.locator('#height').fill('999');
  await expect(page.locator('#height')).toHaveClass(/error/);
  expect(
    await page.evaluate(() =>
      window.ClcrUiWorkflow.hasBlockingValidationError()
    )
  ).toBe(false);

  await openFieldDetails(page, '#age');

  await page.locator('#age').fill('50');
  await openFieldDetails(page, '#sex');
  await page.locator('#sex').selectOption('M');
  await page.locator('#Scr').fill('1');
  await expect(page.locator('#ScrAssay')).toBeHidden();
  await expect(page.locator('#ScrAssay')).toHaveValue('');
  await expect(page.locator('#creatinineState')).toHaveValue('unknown');
  await expect(page.locator('[data-clcr-marker-context]')).toBeHidden();
  await expect(page.locator('.clcr-result-assumptions[data-clcr-formula="egfr"]')).toContainText('kreatynina standaryzowana do IDMS');

  await expect(page.locator('#clcrInfo')).toContainText('2021 CKD');
  await expect(readiness).not.toContainText(
    'Popraw nieprawidłowe wartości w aktywnym obliczeniu'
  );
});

test('odpowiedź dyskwalifikująca wzór daje blocker zamiast fałszywej gotowości', async ({
  page,
}) => {
  await openCalculator(page);
  await selectFromSearch(page, 'noworodek', 'neonatal_egfr');
  await expect(page.locator('#age')).toBeHidden();
  await expect(page.locator('#ageMonths')).toBeHidden();
  await page.locator('#ageDays').fill('14');
  await page.locator('#neonatalTermStatus').selectOption('preterm');
  await page.locator('#weight').fill('3.4');
  await page.locator('#height').fill('50');
  await page.locator('#Scr').fill('0.5');
  await openFieldDetails(page, '#ScrAssay');
  await page.locator('#ScrAssay').selectOption('enzymatic_idms');

  const readiness = page.locator('#clcrReadiness');
  await expect(readiness).toHaveClass(/clcr-readiness--error/);
  await expect(readiness).toContainText('wcześniaków');
  await expect(readiness).not.toContainText('Komplet danych');
  expect(
    await page.evaluate(() =>
      window.getClcrFormulaReadiness('neonatal_egfr')
    )
  ).toMatchObject({
    status: 'blocked',
    valueReady: false,
  });
});

test('profil kamicy pokazuje tylko pola wybranej formuły', async ({
  page,
}) => {
  await openCalculator(page);
  await selectFromSearch(page, 'szczawiany DZM', 'Ox_mgkg');

  await expect(page.locator('#OXDZM_inputMode')).toHaveValue('concentration');
  await expect(page.locator('#OXDZM_concentration')).toBeVisible();
  await expect(page.locator('#OXDZM_concentrationUnit')).toHaveValue('µmol/L');
  await expect(page.locator('#OXDZM_volume')).toBeVisible();
  await expect(page.locator('#OXDZM_volumeUnit')).toHaveValue('mL');
  await expect(page.locator('#OXDZM_collectionHours')).toBeVisible();
  await expect(page.locator('#OXDZM_collectionHours')).toHaveValue('24');
  await expect(page.locator('#OXDZM_reportedValue')).toBeHidden();
  await expect(page.locator('#U_Ox')).toBeHidden();
  await expect(page.locator('#oxalateReportingEntity')).toBeHidden();
  await expect(page.locator('#U_Ca')).toBeHidden();
  await expect(page.locator('#U_Cit')).toBeHidden();
  await expect(page.locator('#pH24')).toBeHidden();

  // Molar units need no mass-form question; mass units reveal a compact editor.
  const changeMassForm = page.locator('[aria-controls="oxDzmEntityEditor"]');
  await expect(changeMassForm).toBeHidden();
  await expect(page.locator('#OXDZM_reportingEntity')).toBeHidden();
  await page.locator('#OXDZM_concentrationUnit').selectOption('mg/L');
  await expect(changeMassForm).toBeVisible();
  await expect(page.locator('#OXDZM_reportingEntity')).toBeHidden();
  await changeMassForm.click();
  await expect(page.locator('#OXDZM_reportingEntity')).toBeVisible();
  await expect(page.locator('#OXDZM_reportingEntity')).toHaveValue('unknown');
});

test('Ca/Cit ma minimalny formularz i renderuje rzeczywisty wynik', async ({
  page,
}) => {
  await openCalculator(page);
  await selectFromSearch(page, 'Ca/Cit', 'Ca_Cit');

  await expect(page.locator('#CACIT_calcium')).toBeVisible();
  await expect(page.locator('#CACIT_citrate')).toBeVisible();
  await expect(page.locator('#U_Ca')).toBeHidden();
  await expect(page.locator('#U_Cit')).toBeHidden();
  await expect(page.locator('#V24')).toBeHidden();
  await expect(page.locator('#collectionStartAt')).toBeHidden();
  await page.locator('#CACIT_calcium').fill('2');
  await page.locator('#CACIT_citrate').fill('40');
  const result = page.locator('#clcrResultReport .ca-cit-result-card');
  await expect(result).toBeVisible();
  await expect(result).toHaveAttribute('data-clcr-value', '0.20039');
});

test('każdy widoczny przycisk Info ma dostępny i niepusty opis', async ({ page }) => {
  await openCalculator(page);
  // Measured clearance retains the shared collection form and its Info help.
  // Citrate has a dedicated compact form with inline instructions instead.
  await selectFromSearch(page, 'cl24', 'cl24');
  await page.locator('#clcrCommonDuration').getByRole('button', { name: 'Zmień', exact: true }).click();
  for (const id of ['Ucr', 'V24', 'Cl24DurationHours']) {
    await expect(page.locator('[data-clcr-field-id="' + id + '"] .clcr-info-button')).toBeVisible();
  }
  for (const details of await page.locator('details.clcr-context-details:visible, details.clcr-dzm-quality__details:visible').all()) {
    if (await details.getAttribute('open') === null) await details.locator(':scope > summary').click();
  }
  const infoButtons = page.locator('.clcr-field .clcr-info-button:visible');
  const count = await infoButtons.count();
  expect(count).toBeGreaterThanOrEqual(3);
  for (let index = 0; index < count; index += 1) {
    const button = infoButtons.nth(index);
    const controls = await button.getAttribute('aria-controls');
    expect(controls).toBeTruthy();
    await expect(button).toHaveAttribute('aria-expanded', 'false');
    await button.click();
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    const help = page.locator(`#${controls}`);
    await expect(help).toBeVisible();
    await expect(help).not.toHaveAttribute('data-clcr-help-source', 'generated');
    const text = (await help.textContent())?.trim() || '';
    expect(text.length).toBeGreaterThan(10);
    expect(text).not.toMatch(/Brak opisu/i);
    await button.click();
    await expect(button).toHaveAttribute('aria-expanded', 'false');
    await expect(help).toBeHidden();
  }
});

test('widok 320 px nie przewija się poziomo i zachowuje mobilne wyszukiwanie', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 760 });
  await openCalculator(page);

  await page.locator('#formulaSearch').fill('ACR');
  const result = page.locator(
    '#formulaLive .clcr-search-result[data-formula-id="ACR"]'
  );
  await expect(result).toBeVisible();

  const searchGeometry = await result.evaluate(element => {
    const rect = element.getBoundingClientRect();
    return {
      left: rect.left,
      right: rect.right,
      viewportWidth: window.innerWidth,
    };
  });
  expect(searchGeometry.left).toBeGreaterThanOrEqual(0);
  expect(searchGeometry.right).toBeLessThanOrEqual(
    searchGeometry.viewportWidth + 1
  );

  await result.click();
  await page.waitForFunction(
    () => window.ClcrUiWorkflow?.state?.activeFormulaId === 'ACR'
  );
  const layout = await page.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
    workflowWidth:
      document.getElementById('clcrWorkflow')?.getBoundingClientRect().width ||
      0,
    viewportWidth: window.innerWidth,
  }));
  expect(layout.scrollWidth).toBeLessThanOrEqual(layout.clientWidth + 1);
  expect(layout.workflowWidth).toBeLessThanOrEqual(layout.viewportWidth + 1);
  await expect(page.locator('#U_Alb')).toBeVisible();
  await expect(page.locator('#Ucr_spot')).toBeVisible();
});
