import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from '../support/test-czas.mjs';
import { quickSelect, closePatientEditor, expectAutomaticReference } from '../support/lab-puberty-quick.mjs';

// Fictional patients. Exercise the production form, engine, axes and saved
// assessment; an upper-only reference must not certify a low concentration.
// Six months is outside the detailed Johannsen 2–5-month source population.
test.use({ serviceWorkers: 'block' });
const UPPER_LABEL = 'Nie przekracza górnej granicy';
const UPPER_NOTE = 'Zakresy z samą górną granicą nie pozwalają ocenić, czy wynik jest za niski.';
const ABSENT_TITLE = 'Brak aktualnych cech dojrzewania w tym wieku wymaga oceny klinicznej.';
const patient = (years = 0, months = 6) => ({ name: 'Fikcyjny audyt komunikatów LH FSH', sex: 'M', age: years, ageMonths: months });
const assessment = (page) => page.locator('#labPubertyAssessment .vilda-lab-assessment');
const ageComparison = (host) => host.locator('[data-comparison="age"]');
const snapshot = (page) => page.evaluate(() => window.VildaLabPubertyRuntime.getAssessment());

async function open(page, user = patient()) {
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' || /^(data|blob):$/.test(url.protocol) ? route.continue() : route.abort();
  });
  await page.addInitScript(() => {
    localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
    const date = new Date();
    const iso = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    for (const state of ['shown', 'closed']) localStorage.setItem(`vilda-reminders-${state}-v1`, `${iso}|${Date.now()}`);
  });
  await page.goto('/przelicznik-jednostek.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaLabPubertyRuntime));
  const consent = page.locator('#consent-decline');
  if (await consent.isVisible()) await consent.click();
  await page.evaluate((user) => {
    if (!window.VildaPersistence.writeShared(user, { force: true })) throw new Error('Cannot seed fictional patient context');
  }, user);
}

async function choose(page, analyte, value) {
  await page.locator('#labSubstance').fill(analyte.toUpperCase());
  await page.locator(`#labSubstanceDropdown [data-id="${analyte}"]`).click();
  await page.locator('#labUnit').selectOption('IU/L');
  await page.locator('#labValue').fill(value);
  // The infant catalog is for term-born children. Supply this clinical fact
  // through the existing control instead of silently treating unknown as no.
  if (await page.locator('#labPubertyAgeYears').inputValue() === '0') {
    await quickSelect(page, 'Preterm', 'no');
    await closePatientEditor(page);
  }
  await expectAutomaticReference(page);
}

async function stage(page, value) {
  await quickSelect(page, 'Kind', 'G');
  await quickSelect(page, 'Stage', value);
  await closePatientEditor(page);
}

async function expectUpperOnly(host, upper, value) {
  const row = ageComparison(host), axis = row.getByRole('img');
  await expect(row).toHaveAttribute('data-status', 'within');
  await expect(row).toHaveAttribute('data-applicability', 'source-reference');
  await expect(row.locator('.vilda-lab-comparison-status')).toHaveText(UPPER_LABEL);
  await expect(axis).toHaveAttribute('data-range-lower', 'unknown');
  await expect(axis).toHaveAttribute('data-range-upper', String(upper));
  await expect(axis).toHaveAttribute('data-patient-value', String(value));
  await expect(axis).toHaveAccessibleName(/Nie przekracza górnej granicy.*orientacyjnie/);
  await expect(axis).not.toHaveAccessibleName(/Liczbowo w zakresie/);
  await expect(axis.locator('.vilda-lab-axis-below')).toHaveCount(0);
  const note = host.locator('[data-upper-only-note="true"]');
  await expect(note).toHaveCount(1);
  await expect(note).toHaveText(UPPER_NOTE);
  await expect(note).toBeVisible();
  // Saved results add an explicitly opened outer details container; the
  // assessment itself must still keep this limitation outside its own details.
  expect(await note.locator('xpath=ancestor::details[not(contains(concat(" ", normalize-space(@class), " "), " vilda-lab-hist-result-sources "))]').count()).toBe(0);
  await expect(host.locator('.vilda-lab-severity-summary')).toHaveCount(0);
}

async function expectG1Concern(host) {
  const clinical = host.locator('.vilda-lab-clinical');
  await expect(clinical).toBeVisible();
  await expect(clinical).toHaveAttribute('data-status', 'limited');
  await expect(clinical).toHaveAttribute('data-clinical-code', 'treatment_context');
  await expect(clinical).toContainText(ABSENT_TITLE);
  await expect(clinical).toContainText('Leczenie, wcześniejszy początek lub regresja');
  await expect(clinical).toContainText('Nie rozpoznajemy nowego opóźnienia');
  expect(await clinical.locator('xpath=ancestor::details[not(contains(concat(" ", normalize-space(@class), " "), " vilda-lab-hist-result-sources "))]').count()).toBe(0);
  await expect(ageComparison(host)).toHaveAttribute('data-status', 'within');
  await expect(ageComparison(host).getByRole('img')).toHaveAttribute('data-patient-value', '2');
}

async function capture(page, name) {
  const directory = process.env.VILDA_PRECISE_MESSAGES_CAPTURE_DIR;
  if (!directory) return;
  await mkdir(directory, { recursive: true });
  await assessment(page).screenshot({ path: join(directory, name + '.png') });
  await writeFile(join(directory, name + '.json'), JSON.stringify(await snapshot(page), null, 2));
}

for (const example of [{ analyte: 'lh', value: '0.01', upper: 5 }, { analyte: 'fsh', value: '0.1', upper: 3.3 }]) {
  test(`M6mo ${example.analyte.toUpperCase()} ${example.value}: the upper reference does not judge low concentrations`, async ({ page }) => {
    await open(page);
    await choose(page, example.analyte, example.value);
    await expectUpperOnly(assessment(page), example.upper, Number(example.value));
    const saved = await snapshot(page);
    expect(saved.evaluation.input.preterm).toBe('no');
    expect(saved.evaluation.input.treatment).toEqual({ context: 'unknown', gnrha: 'unknown', sexSteroids: 'unknown' });
    expect(saved.evaluation.referencePreview.byAge).toMatchObject({ status: 'within', range: {
      bounds: { lower: null, upper: { operator: '<=', value: example.upper } },
    } });
    expect(saved.evaluation.biochemical).toMatchObject({ status: 'unavailable', primary: null });
    await capture(page, `desktop-m6mo-${example.analyte}`);
  });
}

test('M14 G1 shows a concrete concern with a within-range hormone and unknown treatment', async ({ page }) => {
  await open(page, patient(14, 0));
  for (const analyte of ['lh', 'fsh']) {
    await choose(page, analyte, '2');
    await stage(page, '1');
    await expectG1Concern(assessment(page));
    const saved = await snapshot(page);
    expect(saved.evaluation.input.puberty).toMatchObject({ kind: 'G', stage: 1 });
    expect(saved.evaluation.input.treatment).toEqual({ context: 'unknown', gnrha: 'unknown', sexSteroids: 'unknown' });
    expect(saved.evaluation.clinical).toMatchObject({ status: 'limited', code: 'treatment_context' });
    expect(saved.evaluation.clinical.reasonCodes).toContain('treatment_or_previous_onset_context');
    expect(saved.evaluation.clinical.reasonCodes).not.toContain('absent_onset');
    await capture(page, `desktop-m14-g1-${analyte}`);
  }
});

test.describe('precise messages at 320 px', () => {
  test.use({ viewport: { width: 320, height: 780 }, isMobile: true, hasTouch: true });
});

test.describe('precise messages offline', () => {
  test.use({ serviceWorkers: 'allow' });
});
