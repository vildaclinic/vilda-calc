import { expect, test } from '../support/test-czas.mjs';
import { openSavedAssessment } from '../support/lab-saved-assessment.mjs';
import { quickSelect as select, quickFill as fill, expectAutomaticReference } from '../support/lab-puberty-quick.mjs';

test.use({ serviceWorkers: 'block' });

async function open(page) {
  await page.route('**/*', (route) => {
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
  await page.goto('/przelicznik-jednostek.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaLabPubertyRuntime && window.VildaLabProfilePreferences));
  const consent = page.locator('#consent-decline');
  if (await consent.isVisible()) await consent.click();
}
async function choose(page, analyte = 'lh') {
  await page.locator('#labSubstance').fill(analyte.toUpperCase());
  await page.locator(`#labSubstanceDropdown [data-id="${analyte}"]`).click();
  await expect(page.locator('#labPubertyPanel')).toBeVisible();
}
async function patient(page, { age = 14, stage = '4', sex = 'M', onsetAgeYears = null } = {}) {
  await page.evaluate(() => window.VildaSession.ensureAuthLoaded());
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(() => window.VildaVault.createUser('E2e#LhQuick!2026', { label: 'Fikcyjny sejf szybkiej oceny', iterations: 10000 }));
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI && window.VildaLabPubertyRuntime
    && !document.documentElement.classList.contains('vilda-auth-locked'));
  return loadPatient(page, { age, stage, sex, onsetAgeYears });
}
async function loadPatient(page, { age = 14, stage = '4', sex = 'M', onsetAgeYears = null } = {}) {
  const id = await page.evaluate(async ({ ageYears, tanner, patientSex, onset }) => {
    const user = { name: 'Fikcyjny szybki wynik LH', sex: patientSex, age: ageYears, ageMonths: 0, tannerStage: tanner };
    const saved = await window.VildaVault.savePatient({ name: user.name, user, puberty: { gnrhaStatus: 'brak', onsetAgeYears: onset } }, { dedup: false });
    window._vildaCurrentPatientId = saved.patientId;
    sessionStorage.setItem('vildaCurrentPatientId', saved.patientId);
    if (!window.VildaPersistence.writeShared(user, { force: true })) throw new Error('Cannot prepare fictional patient');
    document.dispatchEvent(new CustomEvent('vilda:patient-loaded', { detail: { patientId: saved.patientId } }));
    return saved.patientId;
  }, { ageYears: age, tanner: stage, patientSex: sex, onset: onsetAgeYears });
  await expect.poll(() => page.evaluate((pid) => window.VildaPubertySource.kontekstPacjenta(pid).status, id)).toBe('ready');
  return id;
}
const assessment = (page) => page.locator('#labPubertyAssessment .vilda-lab-assessment');
const comparison = (page, kind) => assessment(page).locator(`[data-comparison="${kind}"]`);
const snapshot = (page, analyte = 'lh') => page.evaluate((testKey) => window.VildaLabPubertyRuntime.getAssessment({
  testKey, raw: document.getElementById('labValue').value, unit: document.getElementById('labUnit').value,
}), analyte);

async function expectNoReportedRange(page, analyte = 'lh') {
  await expect(page.locator('#labPubertyOpenRange, #labPubertySectionRange, #labPubertyReportedRange, #labPubertyRangeUnit')).toHaveCount(0);
  await expect(comparison(page, 'reported')).toHaveCount(0);
  const saved = await snapshot(page, analyte);
  expect(saved.status).toBe('recorded');
  expect(saved.evaluation.input).not.toHaveProperty('reportedRange');
  expect(saved.evaluation).not.toHaveProperty('reportedRange');
  expect(saved.evaluation.limitations).not.toContain('reported_range_reference_disagreement');
  return saved;
}

// Historical records use the public input contract and real engine/snapshot
// APIs. Removing the current field must not reinterpret an existing range.
async function recordReportedRange(page, patientId, { range = '0,5–3', raw = '2', configured = true } = {}) {
  return page.evaluate(async ({ id, text, value, withProfile }) => {
    const profile = window.VildaLabPubertyData.profiles.find((entry) => entry.id === 'mayo-lh-pediatric');
    const historicalAssay = { profileId: profile.id, profileVersion: profile.version, methodId: profile.method.id };
    const input = window.VildaLabPubertyUI.buildInput({
      contextBasis: 'current-patient', sex: 'M', ageYears: '14', ageMonths: '0', kind: 'G', stage: '4',
      specimen: 'serum', gnrha: 'no', configuredAssay: withProfile ? historicalAssay : null, reportedRange: text,
    }, { analyte: 'lh', raw: value, unit: 'IU/L' });
    const evaluation = window.VildaLabPuberty.evaluate(input, window.VildaLabPubertyData);
    const lab = { test: 'LH', testKey: 'lh', value, valueNum: evaluation.measurement.isExact ? evaluation.measurement.value : null,
      unit: 'IU/L', clinicalDateISO: '2026-10-04' };
    const savedAssessment = window.VildaLabSnapshot.create(evaluation, lab);
    if (savedAssessment.status !== 'recorded') throw new Error('Production snapshot rejected historical reported range fixture');
    const note = await window.VildaVault.savePatientNote({
      patientId: id, title: 'Fikcyjny wcześniejszy zakres: ' + text, body: 'Syntetyczny zapis zgodny ze starszym kontraktem',
      category: 'wynik-badania', clinicalDateISO: lab.clinicalDateISO, labResult: { ...lab, assessment: savedAssessment },
    });
    return { note: await window.VildaVault.getPatientNote(note.id), assessment: savedAssessment };
  }, { id: patientId, text: range, value: raw, withProfile: configured });
}

async function setLegacyPreference(page, analyte, profileId, profileVersion = null) {
  return page.evaluate(({ analyte, profileId, profileVersion }) => {
    const prefs = window.VildaLabProfilePreferences;
    const previous = window.VildaPersistence.readPreferenceJSON(prefs.KEY, null);
    const configured = prefs.configure(previous, analyte, profileId, window.VildaLabPubertyData);
    if (!configured.profiles[analyte]) throw new Error('Missing historical profile fixture');
    if (profileVersion) configured.profiles[analyte].profileVersion = profileVersion;
    if (!window.VildaPersistence.writePreferenceJSON(prefs.KEY, configured)) throw new Error('Cannot seed historical device preference');
    return configured;
  }, { analyte, profileId, profileVersion });
}

async function currentSample(page) {
  await select(page, 'Kind', 'G');
  await expectAutomaticReference(page);
  await page.locator('#labValue').fill('2');
}

test('an early onset from the current card retains conservative age precision and remains visible at fourteen', async ({ page }) => {
  await open(page);
  await patient(page, { age: 14, sex: 'F', stage: '4', onsetAgeYears: 6.5 });
  await choose(page);
  await expect(page.locator('#labPubertyKind')).toHaveValue('unspecified');
  await select(page, 'Kind', 'Th');
  await expectAutomaticReference(page);
  await page.locator('#labValue').fill('2');
  const saved = await snapshot(page);
  expect(saved.evaluation.input.contextBasis).toBe('current-patient');
  expect(saved.evaluation.input.age.years).toBe(14);
  expect(saved.evaluation.input.puberty).toMatchObject({ kind: 'Th', stage: 4 });
  expect(saved.evaluation.input.onset).toMatchObject({
    kind: 'Th', dateISO: null,
    age: { years: 6, months: null, days: null, precision: 'year' },
  });
  const onsetInterval = await page.evaluate((age) => window.VildaLabPuberty.resolveAge({ age }), saved.evaluation.input.onset.age);
  expect(onsetInterval).toMatchObject({ status: 'known', lowerYears: 6, upperYears: 7 });
  expect(saved.evaluation.clinical.code).toBe('early_onset_history');
  await expect(assessment(page)).toHaveAttribute('data-summary-status', 'attention');
  await expect(assessment(page).locator('[data-clinical-code="early_onset_history"]')).toBeVisible();
  await expect(assessment(page)).toContainText('Przedwczesny początek w wywiadzie');
  await expect(comparison(page, 'stage')).toHaveAttribute('data-status', 'within');
});

for (const analyte of ['lh', 'fsh']) {
  test(`${analyte.toUpperCase()} needs no transcribed range for age, stage and early development, including old device settings`, async ({ page }) => {
    await open(page);
    await patient(page, { age: 6 });
    await choose(page, analyte);
    await select(page, 'Kind', 'G');
    await expectAutomaticReference(page, analyte);
    await page.locator('#labValue').fill('3');
    const current = await expectNoReportedRange(page, analyte);
    expect(current.evaluation.referencePreview).toMatchObject({ byAge: { status: 'above' }, byStage: { status: 'within' } });
    expect(current.evaluation.clinical.code).toBe('early_development');
    await expect(comparison(page, 'age')).toHaveAttribute('data-status', 'above');
    await expect(comparison(page, 'stage')).toHaveAttribute('data-status', 'within');
    await expect(assessment(page).locator('[data-clinical-code="early_development"]')).toBeVisible();
    await setLegacyPreference(page, analyte, `greaves-preterm-${analyte}-candidate`);
    const ignoredPreference = await expectNoReportedRange(page, analyte);
    expect(ignoredPreference.evaluation.input.assay.confirmation).toBe('unknown');
    expect(ignoredPreference.evaluation.referencePreview).toEqual(current.evaluation.referencePreview);
    expect(ignoredPreference.evaluation.clinical.code).toBe('early_development');
    await expect(comparison(page, 'age')).toHaveAttribute('data-status', 'above');
    await expect(comparison(page, 'stage')).toHaveAttribute('data-status', 'within');
    await page.locator('#labUnit').selectOption('mIU/mL');
    const equivalentUnit = await expectNoReportedRange(page, analyte);
    expect(equivalentUnit.evaluation.referencePreview).toEqual(current.evaluation.referencePreview);
    await expect(comparison(page, 'age')).toHaveAttribute('data-status', 'above');
    await expect(comparison(page, 'stage')).toHaveAttribute('data-status', 'within');
  });
}

test('the visible age and stage define the current result even when its note is pinned to an earlier date', async ({ page }) => {
  await open(page);
  const patientId = await patient(page);
  await choose(page);
  await currentSample(page);
  await expect(comparison(page, 'age')).toHaveAttribute('data-status', 'within');
  await expect(comparison(page, 'stage')).toHaveAttribute('data-status', 'within');
  await fill(page, 'AgeYears', '8');
  expect((await snapshot(page)).evaluation.input.puberty.appliesToCurrentContext).toBe(false);
  await select(page, 'Stage', '4');
  const current = await snapshot(page);
  expect(current.evaluation.input.contextBasis).toBe('current-patient');
  expect(current.evaluation.input.sampleDateISO).toBeNull();
  expect(current.evaluation.input.birthDateISO).toBeNull();
  expect(current.evaluation.input.age.years).toBe(8);
  expect(current.evaluation.input.puberty).toMatchObject({ kind: 'G', stage: 4, appliesToCurrentContext: true, appliesToSample: false });
  expect(current.evaluation.input.treatment).toMatchObject({ context: 'unknown', gnrha: 'no', sexSteroids: 'unknown' });
  expect(current.evaluation.referencePreview).toMatchObject({ kind: 'automatic-source-reference', byAge: { status: 'above' } });
  expect(current.evaluation.ageAtSample.lowerYears).toBe(8);
  await page.locator('#labPinResultBtn').click();
  await page.locator('#labPinDate').fill('2020-06-17');
  await page.locator('#labPinComment').fill('Fikcyjna data wpisu bez zmiany kontekstu oceny');
  await page.locator('#labPinSave').click();
  await expect(page.locator('#labPinOverlay')).toHaveCount(0);
  const notes = await page.evaluate((id) => window.VildaVault.listPatientNotesForPatient(id), patientId);
  expect(notes).toHaveLength(1);
  expect(notes[0].clinicalDateISO).toBe('2020-06-17');
  expect(notes[0].labResult.assessment.evaluation).toEqual(current.evaluation);
  expect((await snapshot(page)).evaluation).toEqual(current.evaluation);
  const shared = await page.evaluate(() => window.VildaPersistence.readShared());
  expect(shared.age).toBe(14);
  expect(shared.tannerStage).toBe('4');
});

test('infant prematurity remains in Patient and changes applicability without inventing an answer', async ({ page }) => {
  await open(page);
  await choose(page);
  await select(page, 'Sex', 'M');
  await fill(page, 'AgeYears', '1');
  await fill(page, 'AgeMonths', '0');
  await expect(page.locator('#labPubertyPreterm')).toBeHidden();
  await fill(page, 'AgeYears', '0');
  await fill(page, 'AgeMonths', '3');
  await expect(page.locator('#labPubertySectionPatient #labPubertyPreterm')).toBeVisible();
  await expect(page.locator('#labPubertyPreterm')).toHaveValue('unknown');
  await expectAutomaticReference(page);
  await page.locator('#labValue').fill('2');
  expect((await snapshot(page)).evaluation.input.preterm).toBe('unknown');
  await select(page, 'Preterm', 'yes');
  const preterm = await snapshot(page);
  expect(preterm.evaluation.input.preterm).toBe('yes');
  expect(preterm.evaluation.referenceSelection).toMatchObject({ mode: 'automatic', status: 'unavailable', profileIds: ['greaves-preterm-lh-candidate'] });
  expect(preterm.evaluation.biochemical.primary).toBeNull();
  expect(preterm.evaluation).not.toHaveProperty('referencePreview');
  await expect(assessment(page).locator('[data-preterm-block="true"]')).toBeVisible();
  await expect(assessment(page).locator('.vilda-lab-axis')).toHaveCount(0);
  await select(page, 'Preterm', 'no');
  const term = await snapshot(page);
  expect(term.evaluation.input.preterm).toBe('no');
  // Three completed months spans both published Johannsen bins. Each
  // comparison remains available after the explicit term-birth answer.
  expect(term.evaluation.referenceSelection).toMatchObject({ status: 'variants', profileIds: ['johannsen-minipuberty-lh'] });
  expect(term.evaluation.referencePreview.kind).toBe('automatic-source-reference');
  expect(term.evaluation.referencePreview.variants.map((item) => item.comparison.status)).toEqual(['within', 'within']);
  const variants = assessment(page).locator('[data-comparison="variant"]');
  await expect(variants).toHaveCount(2);
  for (const row of await variants.all()) await expect(row).toHaveAttribute('data-status', 'within');
  await expect(variants.nth(0).locator('.vilda-lab-axis')).toHaveAttribute('data-range-lower', '0.62');
  await expect(variants.nth(1).locator('.vilda-lab-axis')).toHaveAttribute('data-range-upper', '3.32');
  await fill(page, 'AgeYears', '1');
  await expect(page.locator('#labPubertyPreterm')).toBeHidden();
});

test('new pins omit a manual range while history preserves the profile and range of an earlier record', async ({ page }) => {
  await open(page);
  const patientId = await patient(page);
  await choose(page);
  await currentSample(page);
  const before = await expectNoReportedRange(page);
  await page.locator('#labPinResultBtn').click();
  await page.locator('#labPinComment').fill('Fikcyjny zapis szybkiej oceny');
  await page.locator('#labPinSave').click();
  await expect(page.locator('#labPinOverlay')).toHaveCount(0);
  const notes = await page.evaluate((id) => window.VildaVault.listPatientNotesForPatient(id), patientId);
  expect(notes).toHaveLength(1);
  expect(notes[0].labResult.assessment.evaluation).toEqual(before.evaluation);
  expect(notes[0].labResult.assessment.evaluation.input).not.toHaveProperty('reportedRange');
  expect(notes[0].labResult.assessment.evaluation).not.toHaveProperty('reportedRange');
  const legacy = await recordReportedRange(page, patientId);
  expect(legacy.assessment.evaluation.input.reportedRange).toEqual({ text: '0,5–3', unit: 'IU/L' });
  expect(legacy.assessment.evaluation.reportedRange).toMatchObject({ status: 'within', raw: '0,5–3' });
  expect(legacy.assessment.evaluation.input.assay).toMatchObject({ confirmation: 'configured', profileId: 'mayo-lh-pediatric' });
  expect(before.evaluation.input.assay.confirmation).toBe('unknown');
  await setLegacyPreference(page, 'lh', 'greaves-preterm-lh-candidate');
  await expectNoReportedRange(page);
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI);
  const saved = await page.evaluate((id) => window.VildaVault.getPatientNote(id), notes[0].id);
  expect(saved.labResult.assessment).toEqual(notes[0].labResult.assessment);
  const historical = await page.evaluate((id) => window.VildaVault.getPatientNote(id), legacy.note.id);
  expect(historical.labResult.assessment).toEqual(legacy.assessment);
  await page.evaluate((id) => window.VildaAuthUI.showPatientCard(id), patientId);
  await page.locator('.vilda-patient-tab[data-tab="lab"]').click(); // LAB-HISTORIA PR2: zapisane oceny są w zakładce „Badania”
  const recorded = (await openSavedAssessment(page, saved.id)).locator('.vilda-lab-assessment');
  await expect(recorded.locator('[data-comparison="reported"]')).toHaveCount(0);
  await expect(recorded.locator('[data-comparison="age"]')).toHaveAttribute('data-status', 'within');
  await expect(recorded.locator('[data-comparison="age"]')).toHaveAttribute('data-applicability', 'source-reference');
  expect(saved.labResult.assessment.evaluation.input.measurementKind).toBe('unknown');
  const oldRecord = (await openSavedAssessment(page, historical.id)).locator('.vilda-lab-assessment');
  await expect(oldRecord.locator('[data-comparison="reported"]')).toHaveAttribute('data-status', 'within');
  await expect(oldRecord.locator('[data-comparison="age"]')).toHaveAttribute('data-status', 'within');
  await expect(oldRecord.locator('[data-comparison="age"]')).toHaveAttribute('data-applicability', 'conditional');
  await expect(oldRecord).toContainText('0,5–3');
});

test.describe('320 px quick form', () => {
  test.use({ viewport: { width: 320, height: 780 }, isMobile: true, hasTouch: true });
});
