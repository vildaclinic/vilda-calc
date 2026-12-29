import { expect, test } from '@playwright/test';
import { zaakceptujRegulamin } from '../support/atrapa-synchronizacji.mjs';

// Test nie dotyczy regulaminu: wejście bez konta bez ekranu zgody (P-NOWE-WEJSCIE).
test.beforeEach(({ context }) => zaakceptujRegulamin(context));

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
      typeof window.applyClcrSessionSnapshot === 'function' &&
      document.documentElement.classList.contains('clcr-workflow-ready')
  );
}

async function selectFormula(page, formulaId) {
  await page.evaluate(id => {
    window.ClcrUiWorkflow.selectFormula(id);
  }, formulaId);
  await page.waitForFunction(
    id =>
      window.ClcrUiWorkflow?.state?.activeFormulaId === id &&
      document.getElementById('formulaPicker')?.value === id,
    formulaId
  );
}

async function applySnapshot(page, snapshot) {
  const applied = await page.evaluate(value => {
    return window.applyClcrSessionSnapshot(value, {
      source: 'e2e-delayed-restore',
      update: true,
      dispatchEvents: false,
      preserveAcrossVersions: true,
    });
  }, snapshot);
  expect(applied).toBe(true);
}

test('opóźnione odtworzenie eGFR → ACR synchronizuje aktywną ścieżkę i pola', async ({
  page,
}) => {
  await openCalculator(page);
  await selectFormula(page, 'egfr');

  // Oba opóźnione odświeżenia inicjalizacyjne workflow (50 i 900 ms)
  // muszą zakończyć się przed odtworzeniem sesji.
  await page.waitForTimeout(1050);
  await applySnapshot(page, {
    version: 2,
    currentVersion: 'spot',
    selectedFormula: 'ACR',
    inputs: {
      currentVersion: 'spot',
      formulaPicker: 'ACR',
      U_Alb: '42',
      Ucr_spot: '100',
      Ucr_spot_unit: 'mg/dl',
      spotSampleKind: 'firstMorning',
      spotSameSpecimen: false,
      ui_spotSameSpecimen_answer: 'unknown',
    },
  });

  await expect.poll(async () =>
    page.evaluate(() => ({
      activeFormulaId: window.ClcrUiWorkflow.state.activeFormulaId,
      level: window.ClcrUiWorkflow.state.level,
      picker: document.getElementById('formulaPicker')?.value,
      version: window.currentVersion,
    }))
  ).toEqual({
    activeFormulaId: 'ACR',
    level: 'spot',
    picker: 'ACR',
    version: 'spot',
  });
  await expect(page.locator('#version-spot')).toHaveClass(/selected/);
  await expect(page.locator('#U_Alb')).toBeVisible();
  await expect(page.locator('#U_Alb')).toHaveValue('42');
  await expect(page.locator('#Ucr_spot')).toBeVisible();
  await expect(page.locator('#Ucr_spot')).toHaveValue('100');
  await expect(page.locator('#ACR_same_specimen')).toHaveValue('');
  expect(await page.evaluate(() => window.buildClcrSessionSnapshot().inputs.ui_spotSameSpecimen_answer)).toBe('unknown');
  // Nieznane wspólne pochodzenie jest opisanym założeniem ACR, nie pytaniem blokującym liczbę.
  await expect(page.locator('#ACR_entry_mode')).toHaveValue('concentration');
  await expect(page.locator('[data-clcr-series="ACR"]')).toHaveAttribute('data-clcr-value', '42');
  await expect(page.locator('#clcrReadiness')).toBeHidden();

  await applySnapshot(page, {
    version: 1,
    currentVersion: 'spot',
    selectedFormula: 'ACR',
    inputs: {
      currentVersion: 'spot',
      formulaPicker: 'ACR',
      U_Alb: '42',
      Ucr_spot: '100',
      Ucr_spot_unit: 'mg/dl',
      spotSampleKind: 'firstMorning',
      spotSameSpecimen: true,
    },
  });
  await expect(page.locator('#spotSameSpecimen')).toBeChecked();
  const restoredAcr = await page.locator('[data-clcr-series="ACR"]').getAttribute('data-clcr-acr-snapshot');
  expect(JSON.parse(restoredAcr).context.sameSpecimen).toBe('confirmed');
  await expect(page.locator('#Scr')).toBeHidden();
});

test('opóźnione odtworzenie ACR → KT/V synchronizuje PRO, jeden wynik i zapisane fakty dializy', async ({
  page,
}) => {
  await openCalculator(page);
  await selectFormula(page, 'ACR');
  await page.waitForTimeout(1050);

  await applySnapshot(page, {
    version: 2,
    currentVersion: 'pro',
    selectedFormula: 'KTV',
    inputs: {
      currentVersion: 'pro',
      formulaPicker: 'KTV',
      ktvModality: 'IHD',
      ktvSessionsPerWeek: '3',
      ktvPidiDays: '2',
      ktvDurationMinutes: '240',
      ktvUF: '2',
      ktvW: '70',
      ktvUreaAnalyte: 'urea',
      ktvUreaUnit: 'mg/dL',
      UreaPre: '120',
      UreaPost: '36',
      ktvPostMethod: 'slow_flow_100ml_15s',
      ktvSameSession: true,
      ktvPreBeforeDialysis: true,
      ktvPreNoDilution: true,
    },
  });

  await expect.poll(async () =>
    page.evaluate(() => ({
      activeFormulaId: window.ClcrUiWorkflow.state.activeFormulaId,
      level: window.ClcrUiWorkflow.state.level,
      picker: document.getElementById('formulaPicker')?.value,
      version: window.currentVersion,
    }))
  ).toEqual({
    activeFormulaId: 'KTV',
    level: 'pro',
    picker: 'KTV',
    version: 'pro',
  });
  await expect(page.locator('#version-pro')).toHaveClass(/selected/);
  await expect(page.locator('#ktvInputCard')).toBeVisible();
  await expect(page.locator('#ktvCard')).toBeHidden();
  await expect(page.locator('#ktvVariant')).toHaveValue('spktv');
  await expect(page.locator('#ktvRequiredCount')).toHaveText('7/7');
  await expect(page.locator('#ktvModality')).toHaveValue('IHD');
  await expect(page.locator('#ktvModality')).toBeHidden();
  await expect(page.locator('#UreaPre')).toHaveValue('120');
  await expect(page.locator('#UreaPost')).toHaveValue('36');
  for (const id of ['ktvSameSession', 'ktvPreBeforeDialysis', 'ktvPreNoDilution']) {
    await expect(page.locator('#' + id)).toBeChecked();
    await expect(page.locator(`#ui_${id}_answer`)).toBeHidden();
  }
  const result = page.locator('#clcrResultReport .clcr-result-card[data-clcr-series="KTV_spktv"]');
  await expect(result).toBeVisible(); await expect(page.locator('#clcrResultReport .clcr-result-card:visible')).toHaveCount(1);
  const restored = JSON.parse(await result.getAttribute('data-clcr-ktv-snapshot'));
  expect(restored.rawValue).toBeCloseTo(1.4010540127569946, 12);
  expect(restored.input.knownFacts).toMatchObject({ ktvModality: 'IHD', ktvSameSession: true,
    ktvPreBeforeDialysis: true, ktvPreNoDilution: true, ktvPostMethod: 'slow_flow_100ml_15s' });
  const capturedFacts = await page.evaluate(() => JSON.parse(window.buildClcrSessionSnapshot().inputs.ktvKnownFacts || '{}'));
  expect(capturedFacts).toMatchObject({ ktvSameSession: true, ktvPreBeforeDialysis: true,
    ktvPreNoDilution: true, ktvPostMethod: 'slow_flow_100ml_15s' });
  expect(restored.referenceActive).toBe(false);
  await expect(page.locator('#U_Alb')).toBeHidden();
});
