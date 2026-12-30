import { expect, test } from '../support/test-czas.mjs';
import { czekajNaOdtworzenieSesji } from '../support/sesja-czekanie.mjs';
import { quickSelect, quickFill, closePatientEditor, expectAutomaticReference } from '../support/lab-puberty-quick.mjs';

// Wyłącznie fikcyjne dane. Badamy rzeczywisty formularz, silnik i zapis oceny;
// nie podstawiamy potwierdzonej metody ani zakresu referencyjnego do kontrolek.
test.use({ serviceWorkers: 'block' });

const user = (changes = {}) => ({ name: 'Fikcyjny pacjent testosteronu', sex: 'M', age: 19, ageMonths: 0, ...changes });
const assessment = page => page.locator('#labPubertyAssessment .vilda-lab-assessment');
const comparison = (page, name = 'age') => assessment(page).locator(`[data-comparison="${name}"]`);
const axis = (page, name = 'age') => comparison(page, name).locator('.vilda-lab-axis');
const saved = page => page.evaluate(() => window.VildaLabPubertyRuntime.getAssessment());
const references = evaluation => evaluation.referencePreview || evaluation.biochemical;

async function prepare(page) {
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' || /^(data|blob):$/.test(url.protocol) ? route.continue() : route.abort();
  });
  await page.addInitScript(() => {
    localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
    const date = new Date();
    const iso = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    localStorage.setItem('vilda-reminders-shown-v1', `${iso}|${Date.now()}`);
    localStorage.setItem('vilda-reminders-closed-v1', `${iso}|${Date.now()}`);
  });
}

async function dismiss(page) {
  const consent = page.locator('#consent-decline');
  if (await consent.isVisible()) await consent.click();
  const guest = page.getByRole('button', { name: 'Korzystaj bez logowania', exact: true });
  if (await guest.isVisible()) await guest.click();
}

async function shared(page, patient) {
  await page.evaluate(data => {
    if (!window.VildaPersistence.writeShared(data, { force: true })) throw new Error('Nie zapisano fikcyjnego kontekstu TT');
    window.dispatchEvent(new Event('focus'));
  }, patient);
}

async function open(page, patient = user()) {
  await prepare(page);
  await page.goto('/przelicznik-jednostek.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaLabPubertyRuntime && window.VildaLabTestosterone && window.VildaLabTestosteroneData);
  await dismiss(page);
  if (patient) await shared(page, patient);
}

async function choose(page, raw = '300', unit = 'ng/dL', analyte = 'testosterone_total') {
  await page.locator('#labSubstance').fill(analyte.startsWith('testosterone') ? 'Testosteron' : analyte.toUpperCase());
  await page.locator(`#labSubstanceDropdown [data-id="${analyte}"]`).click();
  await page.locator('#labUnit').selectOption(unit);
  await page.locator('#labValue').fill(raw);
}

async function target(page, unit) {
  await page.locator('#labUnitTarget').selectOption(unit);
}

async function expectBounds(page, lower, upper, name = 'age') {
  await expect(axis(page, name)).toHaveCount(1);
  const bounds = await axis(page, name).evaluate(node => ({
    lower: node.getAttribute('data-range-lower'), upper: node.getAttribute('data-range-upper'),
  }));
  if (lower === null) expect(bounds.lower).toBe('unknown');
  else expect(Number(bounds.lower)).toBeCloseTo(lower, 7);
  expect(Number(bounds.upper)).toBeCloseTo(upper, 7);
}

test('wiek i bieżące G3 z formularza głównego wystarczają do dwóch osi TT bez ponownego pytania', async ({ page }) => {
  await prepare(page);
  await page.goto('/index.html', { waitUntil: 'load' });
  await dismiss(page);
  await page.waitForFunction(() => window.VildaPubertyAssessmentState && window.VildaPubertyAssessmentUI);
  await czekajNaOdtworzenieSesji(page);
  await dismiss(page);
  await page.waitForFunction(() => !window.__vildaPersistRestoring && !window.VildaPersistence.isClearInProgress()
    && !(Number(window.__vildaPersistClearUntil || 0) > Date.now()));
  await page.locator('#sex').selectOption('M');
  await page.locator('#age').fill('12');
  await page.locator('#ageMonths').fill('3');
  await page.locator('#tannerToggleBtn').click();
  await page.locator('#pubertyAssessmentEditor .vpa-segments [data-puberty-axis="G"][data-puberty-stage="3"]').click();
  await expect.poll(() => page.evaluate(() => window.VildaPubertyAssessmentState.read().assessment?.observations?.G?.stage)).toBe(3);
  await page.evaluate(() => {
    window.vildaPersistFlushNow?.({ force: true });
    window.VildaDataImportExport.saveMainSessionNow();
  });
  await page.goto('/przelicznik-jednostek.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaLabPubertyRuntime && window.VildaLabTestosterone);
  await choose(page, '300');
  await target(page, 'ng/dL');
  await expect(page.locator('#labPubertyStageSummary')).toContainText('G3');
  await expect(page.locator('#labPubertyKind')).toBeHidden();
  await expect(page.locator('#labPubertyStage')).toBeHidden();
  await expectAutomaticReference(page);
  await expectBounds(page, null, 800);
  await expectBounds(page, 26, 800, 'stage');
  const recorded = await saved(page);
  expect(recorded.evaluation.input).toMatchObject({ sex: 'M', age: { years: 12, months: 3 }, puberty: { kind: 'G', stage: 3, appliesToCurrentContext: true } });
  expect(references(recorded.evaluation).byAge.status).not.toBe('unavailable');
  expect(references(recorded.evaluation).byStage.status).toBe('within');
  expect(recorded.evaluation.biochemical.primary).toBeNull();
});

test('znane wcześniactwo w niemowlęctwie nie dostaje zastępczego zakresu donoszonych ani dorosłych', async ({ page }) => {
  await open(page, user({ age: 0, ageMonths: 3 }));
  await choose(page, '100');
  await expect(axis(page)).toHaveCount(1);
  await quickSelect(page, 'Preterm', 'yes');
  await closePatientEditor(page);
  await expect(assessment(page).locator('.vilda-lab-axis')).toHaveCount(0);
  const recorded = await saved(page);
  expect(references(recorded.evaluation).byAge.status).toBe('unavailable');
  expect(recorded.evaluation.limitations).toContain('preterm_reference_not_established');
  await expect(page.locator('#labPubertyGestationalAge')).toBeHidden();
});

test('niedostępny rekord bieżącej osoby wyłącza stare dane mężczyzny z shared zamiast dobierać dorosłą normę TT', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    const id = 'fikcyjny-niedostepny-pacjent-tt';
    window._vildaCurrentPatientId = id;
    sessionStorage.setItem('vildaCurrentPatientId', id);
    document.dispatchEvent(new CustomEvent('vilda:patient-loaded', { detail: { patientId: id } }));
  });
  await expect.poll(() => page.evaluate(() => window.VildaLabPubertyRuntime.getEffectiveContext().sourceStatus)).not.toBe('ready');
  await choose(page);
  await expect(assessment(page).locator('.vilda-lab-axis')).toHaveCount(0);
  const recorded = await saved(page);
  expect(recorded.evaluation.input.sex).toBeNull();
  expect(references(recorded.evaluation).byAge.status).toBe('unavailable');
  expect(references(recorded.evaluation).byStage.status).toBe('unavailable');
});

test('rzeczywiste przypięcie przechowuje 300 ng/dL i historyczną ocenę bez przeliczania po zmianie wieku', async ({ page }) => {
  test.setTimeout(120_000);
  await open(page);
  await page.evaluate(() => window.VildaSession.ensureAuthLoaded());
  await page.waitForFunction(() => window.VildaVault);
  await page.evaluate(() => window.VildaVault.createUser('E2e#Testosterone!2026', { label: 'Fikcyjny sejf testosteronu', iterations: 10000 }));
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI && window.VildaLabPubertyRuntime
    && !document.documentElement.classList.contains('vilda-auth-locked'));
  const patientId = await page.evaluate(async data => {
    const result = await window.VildaVault.savePatient({ name: data.name, user: data, puberty: {} }, { dedup: false });
    window._vildaCurrentPatientId = result.patientId;
    sessionStorage.setItem('vildaCurrentPatientId', result.patientId);
    window.VildaPersistence.writeShared(data, { force: true });
    document.dispatchEvent(new CustomEvent('vilda:patient-loaded', { detail: { patientId: result.patientId } }));
    return result.patientId;
  }, user());
  await expect.poll(() => page.evaluate(id => window.VildaPubertySource.kontekstPacjenta(id).status, patientId)).toBe('ready');
  await choose(page, '300');
  await target(page, 'nmol/L');
  const original = await saved(page);
  await page.locator('#labPinResultBtn').click();
  await page.locator('#labPinComment').fill('Fikcyjny wynik TT 300 ng/dL — zapis oceny i jednostek');
  await page.locator('#labPinSave').click();
  await expect(page.locator('#labPinOverlay')).toHaveCount(0);
  const notes = await page.evaluate(id => window.VildaVault.listPatientNotesForPatient(id), patientId);
  expect(notes).toHaveLength(1);
  const note = notes[0];
  expect(note.labResult).toMatchObject({ valueNum: 300, unit: 'ng/dL' });
  expect(note.labResult.assessment.evaluation).toEqual(original.evaluation);
  await quickFill(page, 'AgeYears', '12');
  await closePatientEditor(page);
  expect((await saved(page)).evaluation.input.age.years).toBe(12);
  const series = await page.evaluate(id => window.VildaVault.listPatientLabSeries(id), patientId);
  const point = series.find(item => item.testKey === 'testosterone_total').points.find(item => item.noteId === note.id);
  expect(point.plotValue).toBe(300);
  expect(point.unit).toBe('ng/dL');
  expect(point.assessment.evaluation).toEqual(original.evaluation);
  await page.evaluate(id => window.VildaAuthUI.showPatientCard(id), patientId);
  await page.locator('.vilda-patient-tab[data-tab="lab"]').click();
  const row = page.locator(`.vilda-lab-hist-result-row[data-note-id="${note.id}"]`);
  await expect(row).toBeVisible();
  await row.click();
  const details = page.locator(`.vilda-lab-hist-result-details[data-note-id="${note.id}"]`);
  await details.locator('.vilda-lab-hist-result-sources > summary').click();
  await expect(details.locator('.vilda-lab-hist-status-context')).toContainText('19 l 0 m w dniu pobrania');
  await details.getByRole('button', { name: 'Edytuj wpis', exact: true }).click();
  const historical = page.getByRole('dialog', { name: /Edytuj notatkę/ }).locator('.vilda-saved-lab-assessment .vilda-lab-assessment');
  await expect(historical).toHaveAttribute('data-assessment-status', 'recorded');
  await expect(historical.locator('[data-comparison="age"] .vilda-lab-axis')).toHaveAttribute('data-range-lower', '8.3208');
  expect((await page.evaluate(id => window.VildaVault.getPatientNote(id), note.id)).labResult.assessment.evaluation).toEqual(original.evaluation);
});

test.describe('telefon 320 px', () => {
  test.use({ viewport: { width: 320, height: 780 }, isMobile: true, hasTouch: true });

});
