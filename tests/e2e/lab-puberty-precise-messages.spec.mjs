import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from '../support/test-czas.mjs';
import { quickSelect, closePatientEditor, expectAutomaticReference } from '../support/lab-puberty-quick.mjs';

// Fictional patients. Exercise the production form, engine and axes.
test.use({ serviceWorkers: 'block' });
const ABSENT_TITLE = 'Brak aktualnych cech dojrzewania w tym wieku wymaga oceny klinicznej.';
const patient = (years, months) => ({ name: 'Fikcyjny audyt komunikatów LH FSH', sex: 'M', age: years, ageMonths: months });
const assessment = (page) => page.locator('#labPubertyAssessment .vilda-lab-assessment');
const ageComparison = (host) => host.locator('[data-comparison="age"]');
const snapshot = (page) => page.evaluate(() => window.VildaLabPubertyRuntime.getAssessment());

async function open(page, user) {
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
  await expectAutomaticReference(page);
}

async function stage(page, value) {
  await quickSelect(page, 'Kind', 'G');
  await quickSelect(page, 'Stage', value);
  await closePatientEditor(page);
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
