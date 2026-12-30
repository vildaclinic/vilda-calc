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

