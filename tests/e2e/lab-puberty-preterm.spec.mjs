import { loadPatient, readyForPatient } from '../support/centile-live-fixture.mjs';
import { expect, test } from '../support/test-czas.mjs';
import { quickSelect as select, expectAutomaticReference, closePatientEditor } from '../support/lab-puberty-quick.mjs';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

// Synthetic patients only. Drive the real form and inspect the production snapshot.
test.use({ serviceWorkers: 'block' });

const fictional = { name: 'Fikcyjny wcześniak LH FSH', sex: 'M', age: 0, ageMonths: 1 };
const assessment = (page) => page.locator('#labPubertyAssessment .vilda-lab-assessment');
const axis = (page) => assessment(page).locator('[data-comparison="age"] .vilda-lab-axis');
const block = (page) => assessment(page).locator('[data-preterm-block="true"]');
const snapshot = (page, analyte = 'lh') => page.evaluate((testKey) => window.VildaLabPubertyRuntime.getAssessment({
  testKey, raw: document.getElementById('labValue').value, unit: document.getElementById('labUnit').value,
}), analyte);

async function capture(page, name) {
  const directory = process.env.VILDA_PRETERM_CAPTURE_DIR;
  if (!directory) return;
  await mkdir(directory, { recursive: true });
  await page.locator('#labResultsCard').screenshot({ path: join(directory, name + '.png') });
}

async function open(page, user = fictional) {
  await page.route(url => url.hostname !== '127.0.0.1' && !/^(data|blob):$/.test(url.protocol),
    route => route.abort());
  await page.addInitScript(() => {
    localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
    const date = new Date();
    const iso = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    localStorage.setItem('vilda-reminders-shown-v1', `${iso}|${Date.now()}`);
    localStorage.setItem('vilda-reminders-closed-v1', `${iso}|${Date.now()}`);
  });
  await page.goto('/przelicznik-jednostek.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaLabPubertyRuntime && window.VildaLabProfilePreferences));
  const consent = page.locator('#consent-decline');
  if (await consent.isVisible()) await consent.click();
  await page.evaluate((userData) => {
    if (!window.VildaPersistence.writeShared(userData, { force: true })) throw new Error('Cannot seed fictional main form');
  }, user);
}

async function choose(page, analyte = 'lh', value = '2') {
  await page.locator('#labSubstance').fill(analyte.toUpperCase());
  await page.locator(`#labSubstanceDropdown [data-id="${analyte}"]`).click();
  await page.locator('#labUnit').selectOption('IU/L');
  await page.locator('#labValue').fill(value);
}

async function expectAutomaticPreterm(page) {
  await expectAutomaticReference(page);
}

async function closeDetails(page) {
  await closePatientEditor(page);
}

async function manual(page, { analyte = 'lh', value = '2', ga = '28+4', days = '43' } = {}) {
  await choose(page, analyte, value);
  await expectAutomaticPreterm(page, analyte);
  await select(page, 'Preterm', 'yes');
  await closeDetails(page);
  await page.locator('#labPubertyGestationalAge').fill(ga);
  await page.locator('#labPubertyPostnatalDays').fill(days);
  await page.locator('#labValue').click();
}

async function expectSingleAxis(page, { lower, upper, value, status = 'within' }) {
  await expect(assessment(page).locator('.vilda-lab-axis')).toHaveCount(1);
  await expect(assessment(page).locator('[data-comparison="stage"]')).toHaveCount(0);
  await expect(assessment(page).locator('[data-comparison="age"]')).toHaveAttribute('data-status', status);
  await expect(assessment(page).locator('[data-comparison="age"]')).toContainText('Dla wcześniaka');
  await expect(axis(page)).toHaveAttribute('data-range-lower', lower);
  await expect(axis(page)).toHaveAttribute('data-range-upper', upper);
  await expect(axis(page)).toHaveAttribute('data-patient-value', value);
}

async function mainFormPatient(page, daysSinceBirth = 43) {
  await page.evaluate(() => window.VildaSession.ensureAuthLoaded());
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(() => window.VildaVault.createUser('E2e#PretermLH!2026', { label: 'Fikcyjny sejf wcześniaka', iterations: 10000 }));
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaDobAge && window.VildaLabNeonatalContext
    && typeof window.applyLoadedData === 'function' && !document.documentElement.classList.contains('vilda-auth-locked'));
  await readyForPatient(page, { pro: false });
  const patientId = await page.evaluate(async (days) => {
    const birth = new Date();
    birth.setDate(birth.getDate() - days);
    const dobISO = `${birth.getFullYear()}-${String(birth.getMonth() + 1).padStart(2, '0')}-${String(birth.getDate()).padStart(2, '0')}`;
    const payload = { name: 'Fikcyjny Wcześniak', user: {
      name: 'Fikcyjny Wcześniak', lastName: 'Fikcyjny', firstName: 'Wcześniak', sex: 'M', age: 0, ageMonths: days >= 31 ? 1 : 0, weight: 2.5, height: 45, dobISO,
    }, perinatal: { gestationalWeeks: 28, gestationalDays: 4 }, puberty: {} };
    const saved = await window.VildaVault.savePatient(payload, { dedup: false });
    return saved.patientId;
  }, daysSinceBirth);
  await loadPatient(page, patientId, 'new');
  await expect.poll(() => page.evaluate(() => window.VildaLabNeonatalContext.readCache()?.postnatalDays))
    .toEqual({ lower: Math.max(0, daysSinceBirth - 1), upper: daysSinceBirth, source: 'main-calendar-dates' });
  const shared = await page.evaluate(() => window.VildaPersistence.readShared());
  expect(shared).not.toHaveProperty('dobISO');
  expect(shared).not.toHaveProperty('_labNeonatalAge');
  expect(await page.evaluate(() => window.VildaLabNeonatalContext.readCache()?.identityKey)).toBe(patientId);
  const derivedWrite = await page.evaluate(() => {
    const before = { modified: Boolean(window.hasUserModifiedAfterLoad), shared: window.VildaPersistence.readShared() };
    window.VildaLabNeonatalContext.clear();
    const published = window.VildaLabNeonatalContext.publish();
    return { published, before, after: { modified: Boolean(window.hasUserModifiedAfterLoad), shared: window.VildaPersistence.readShared() },
      days: window.VildaLabNeonatalContext.readCache()?.postnatalDays };
  });
  expect(derivedWrite.published).toBe(true);
  expect(derivedWrite.after).toEqual(derivedWrite.before);
  expect(derivedWrite.days).toEqual({ lower: Math.max(0, daysSinceBirth - 1), upper: daysSinceBirth, source: 'main-calendar-dates' });
  // The current form and its delayed shared-state writer must agree before navigation.
  await expect.poll(() => page.evaluate((id) => window.VildaLabNeonatalContext.read(
    window.VildaPersistence.readShared(), id, window.VildaPubertySource.kontekstPacjenta(id),
  )?.postnatalDays, patientId))
    .toEqual(derivedWrite.days);
  await page.goto('/przelicznik-jednostek.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaLabPubertyRuntime);
  await expect.poll(() => page.evaluate((id) => window.VildaPubertySource.kontekstPacjenta(id).status, patientId)).toBe('ready');
  return patientId;
}

test('first day and imprecise gestation block visibly; the 36+0 PMA boundary remains inclusive', async ({ page }) => {
  await open(page);
  await manual(page, { days: '0' });
  await expect(block(page)).toContainText('Pierwsza doba');
  await expect(assessment(page).locator('.vilda-lab-axis')).toHaveCount(0);
  await page.locator('#labPubertyEditPatient').click();
  await expect(page.locator('#labPubertyEditPatient')).toHaveText('Gotowe');
  await page.locator('#labPubertyPostnatalDays').fill('52');
  await expectSingleAxis(page, { lower: '0.1', upper: '9.2', value: '2' });
  await expect(page.locator('#labPubertyNeonatalSummary')).toContainText('PMA 36+0');
  await page.locator('#labPubertyPostnatalDays').fill('53');
  await expect(block(page)).toContainText('Wiek postmenstruacyjny');
  await expect(assessment(page).locator('.vilda-lab-axis')).toHaveCount(0);
  await page.locator('#labPubertyPostnatalDays').fill('1');
  await page.locator('#labPubertyGestationalAge').fill('32');
  await expect(block(page)).toContainText('Doprecyzuj wiek');
  expect((await snapshot(page)).evaluation.input.neonatalAge.gestationalDays).toMatchObject({ lower: 224, upper: 230 });
  await page.locator('#labPubertyGestationalAge').fill('32+0');
  await expectSingleAxis(page, { lower: '0.1', upper: '9.2', value: '2' });
  await page.locator('#labPubertyEditPatient').click();
  await expect(page.locator('#labPubertyNeonatalFields')).toBeHidden();
});

test('main-form age and patient-card gestation need no repeated input', async ({ page }) => {
  test.setTimeout(180_000);
  await open(page);
  await mainFormPatient(page);
  await choose(page);
  await expectAutomaticPreterm(page);
  await expect(page.locator('#labPubertyNeonatalFields')).toBeHidden();
  await expect(page.locator('#labPubertyPreterm')).toHaveValue('yes');
  await expect(page.locator('#labPubertyNeonatalSummary')).toContainText('PMA 34+4–34+5');
  await expectSingleAxis(page, { lower: '0.1', upper: '9.2', value: '2' });
  await capture(page, 'desktop-imported-no-extra-fields');
  const before = await snapshot(page);
  expect(before.evaluation.input.neonatalAge).toMatchObject({ gestationalDays: { lower: 200, upper: 200, source: 'patient-record' },
    postnatalDays: { lower: 42, upper: 43, source: 'main-calendar-dates' } });
  expect(before.evaluation.provenance.eligibilityPolicyId).toBeTruthy();
});

test.describe('preterm result at 320 px', () => {
  test.use({ viewport: { width: 320, height: 780 }, isMobile: true, hasTouch: true });
});

test.describe('preterm profile offline', () => {
  test.use({ serviceWorkers: 'allow' });
});
