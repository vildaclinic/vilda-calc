import { expect, test } from '../support/test-czas.mjs';
import { quickSelect as select, quickFill as fill, expectAutomaticReference } from '../support/lab-puberty-quick.mjs';

// PR3: all assessments below originate from the production form and engine.
// Vault records are fictional and live only in the isolated browser context.
test.use({ serviceWorkers: 'block' });

async function prepare(page) {
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' || /^(data|blob):$/.test(url.protocol)
      ? route.continue() : route.abort();
  });
  await page.addInitScript(() => {
    localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
    const d = new Date();
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    localStorage.setItem('vilda-reminders-shown-v1', `${iso}|${Date.now()}`);
    localStorage.setItem('vilda-reminders-closed-v1', `${iso}|${Date.now()}`);
  });
}

async function openConverter(page) {
  await prepare(page);
  await page.goto('/przelicznik-jednostek.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaLabPubertyRuntime));
  const consent = page.locator('#consent-decline');
  if (await consent.isVisible()) await consent.click();
}

async function selectAnalyte(ctx, analyte = 'lh') {
  await ctx.locator('#labSubstance').fill(analyte.toUpperCase());
  await ctx.locator(`#labSubstanceDropdown .lab-substance-option[data-id="${analyte}"]`).click();
  await expect(ctx.locator('#labPubertyPanel')).toBeVisible();
}

async function currentContext(ctx, { sex = 'M', years = '6', kind = 'G', stage = '4' } = {}) {
  await fill(ctx, 'AgeYears', years);
  await fill(ctx, 'AgeMonths', '0');
  await select(ctx, 'Sex', sex);
  await select(ctx, 'Kind', kind);
  await select(ctx, 'Stage', stage);
}

const assessment = (ctx) => ctx.locator('#labPubertyAssessment .vilda-lab-assessment');
const comparison = (ctx, kind) => assessment(ctx).locator(`[data-comparison="${kind}"]`);

async function expectOriginalLayout(ctx) {
  const ids = ['labStep1', 'labStep2', 'labStep3', 'labStep5', 'labResultSection'];
  for (const id of ids) await expect(ctx.locator(`#labResultsCard #${id}`)).toBeVisible();
  await expect(ctx.locator('#labStep4')).toBeHidden();
  const positions = await ctx.evaluate((orderedIds) => orderedIds.map((id) => {
    const node = document.getElementById(id);
    const rect = node.getBoundingClientRect();
    return { id, top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right };
  }), ids);
  const steps = positions.slice(0, -1);
  for (let i = 1; i < steps.length; i += 1) {
    expect(steps[i].top, `${steps[i].id} follows ${steps[i - 1].id}`).toBeGreaterThanOrEqual(steps[i - 1].bottom - 1);
  }
  // The result follows the last step: below it in one column, beside it in the wide-screen converter workspace
  // (form | result from 1000px of content width, 2026-10-19) — never above it.
  const [lastStep, result] = positions.slice(-2);
  expect(result.top >= lastStep.bottom - 1 || result.left >= lastStep.right - 1,
    `${result.id} follows ${lastStep.id} (below or beside)`).toBe(true);
}


async function expectEarlyDevelopment(ctx) {
  await expect(assessment(ctx)).toHaveAttribute('data-summary-status', 'attention');
  const clinical = assessment(ctx).locator('[data-clinical-code="early_development"]');
  await expect(clinical).toBeVisible();
  await expect(clinical).toContainText('Cechy dojrzewania zbyt wcześnie');
}

test('unknown context has no adult fallback and a completed patient context selects a source automatically', async ({ page }) => {
  await openConverter(page);
  await selectAnalyte(page);
  await page.locator('#labValue').fill('2');
  await expect(assessment(page).locator('.vilda-lab-axis')).toHaveCount(0);
  expect((await page.evaluate(() => window.VildaLabPubertyRuntime.getAssessment())).evaluation.biochemical).toMatchObject({ byAge: { status: 'unavailable' }, byStage: { status: 'unavailable' } });
  await expect(assessment(page)).not.toContainText(/faza folikularna|faza lutealna|pacjent prawidłowy/i);
  await expect(page.locator('#labPubertyMethodConfirmed')).toHaveCount(0);
  await expect(page.locator('#labPubertyKind')).toHaveValue('unspecified');

  await currentContext(page);
  await expectAutomaticReference(page);
  await expectEarlyDevelopment(page);
  await expect(comparison(page, 'age')).toHaveAttribute('data-status', 'above');
  await expect(comparison(page, 'age').getByRole('img')).toHaveAccessibleName(/Liczbowo powyżej zakresu.*orientacyjnie/);
  await expect(comparison(page, 'stage')).toHaveAttribute('data-status', 'within');
  await expect(comparison(page, 'stage').getByRole('img')).toHaveAccessibleName(/Liczbowo w zakresie.*orientacyjnie/);
  await expectEarlyDevelopment(page);
  await expect(assessment(page)).toContainText('G4');
  await expectOriginalLayout(page);
});

test('switching analytes, resetting and loading another patient isolate observations and select their own sources', async ({ page }) => {
  await openConverter(page);
  await page.evaluate(() => {
    window._vildaCurrentPatientId = 'fictional-ui-patient-a';
    window.VildaPersistence.writeShared({ name: 'Fikcyjny pacjent A', sex: 'M', age: 6, ageMonths: 0, tannerStage: '4' }, { force: true });
    document.dispatchEvent(new CustomEvent('vilda:patient-loaded', { detail: { patientId: 'fictional-ui-patient-a' } }));
  });
  const sharedBefore = await page.evaluate(() => window.VildaPersistence.readShared());
  await selectAnalyte(page);
  // Legacy Tanner 4 is copied as an unspecified type; sex never supplies G.
  await expect(page.locator('#labPubertyKind')).toHaveValue('unspecified');
  await expect(page.locator('#labPubertyStage')).toHaveValue('4');
  await page.locator('#labValue').fill('2');
  await currentContext(page);
  await expectAutomaticReference(page);
  await expectEarlyDevelopment(page);
  expect(await page.evaluate(() => window.VildaPersistence.readShared())).toEqual(sharedBefore);

  await selectAnalyte(page, 'fsh');
  await expectAutomaticReference(page);
  expect(await page.evaluate(() => window.VildaLabPubertyRuntime.getAssessment().evaluation.provenance.profileId)).toBe('mayo-fsh-pediatric');
  await page.locator('#labValue').fill('2');
  await currentContext(page);
  await expectAutomaticReference(page, 'fsh');
  await expectEarlyDevelopment(page);
  await page.locator('#labClearBtn').click();
  await selectAnalyte(page);
  await expect(page.locator('#labPubertyKind')).toHaveValue('unspecified');
  await expect(page.locator('#labPubertyStage')).toHaveValue('4');
  await expectAutomaticReference(page);
  expect(await page.evaluate(() => window.VildaLabPubertyRuntime.getAssessment().evaluation.provenance.profileId)).toBe('mayo-lh-pediatric');

  await page.locator('#labValue').fill('2');
  await currentContext(page);
  await expectAutomaticReference(page);
  await page.evaluate(() => {
    window._vildaCurrentPatientId = 'fictional-ui-patient-b';
    window.VildaPersistence.writeShared({ name: 'Fikcyjny pacjent B', sex: 'F', age: 12, ageMonths: 0 }, { force: true });
    document.dispatchEvent(new CustomEvent('vilda:patient-loaded', { detail: { patientId: 'fictional-ui-patient-b' } }));
  });
  await expect(page.locator('#labPubertyStage')).toHaveValue('');
  await expectAutomaticReference(page);
  expect(await page.evaluate(() => window.VildaLabPubertyRuntime.getAssessment().evaluation.provenance.profileId)).toBe('mayo-lh-pediatric');
  await expect(page.locator('#labValue')).toHaveValue('');
  await expect(assessment(page).locator('[data-clinical-code="early_development"]')).toHaveCount(0);
});

test.describe('mobile standalone', () => {
  test.use({ viewport: { width: 320, height: 780 }, isMobile: true, hasTouch: true });
});

