import { navigateAsFictionalAccount } from '../support/unlock-fictional-account.mjs';
import { expect, test } from '../support/test-czas.mjs';
import { openSavedAssessment } from '../support/lab-saved-assessment.mjs';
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

async function createPatient(page) {
  await page.evaluate(() => window.VildaSession?.ensureAuthLoaded());
  await page.waitForFunction(() => Boolean(window.VildaVault && window.VildaLabSnapshot));
  await page.evaluate(() => window.VildaVault.createUser('E2e#LhFshUi!2026', { label: 'Fikcyjny sejf UI LH/FSH', iterations: 10000 }));
  await navigateAsFictionalAccount(page, 'E2e#LhFshUi!2026', () => page.reload({ waitUntil: 'load' }));
  await page.waitForFunction(() => window.VildaVault?.isUnlocked() && Boolean(window.VildaAuthUI && window.VildaLabPubertyRuntime)
    && !document.documentElement.classList.contains('vilda-auth-locked'));
  return page.evaluate(async () => {
    const saved = await window.VildaVault.savePatient({
      name: 'Fikcyjna LHFSH UI', user: { name: 'Fikcyjna LHFSH UI', sex: 'F', age: 7, ageMonths: 0, height: 122, weight: 24 },
    }, { dedup: false });
    window._vildaCurrentPatientId = saved.patientId;
    window.VildaPersistence.writeShared({ name: 'Fikcyjna LHFSH UI', sex: 'F', age: 7, ageMonths: 0 }, { force: true });
    document.dispatchEvent(new CustomEvent('vilda:patient-loaded', { detail: { patientId: saved.patientId } }));
    return saved.patientId;
  });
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

test('M6 G4: FSH2 is within both independent ranges while early development remains visible', async ({ page }) => {
  await openConverter(page);
  await selectAnalyte(page, 'fsh');
  await page.locator('#labValue').fill('2');
  await currentContext(page);
  await expectAutomaticReference(page, 'fsh');
  await expect(comparison(page, 'age')).toHaveAttribute('data-status', 'within');
  await expect(comparison(page, 'stage')).toHaveAttribute('data-status', 'within');
  await expectEarlyDevelopment(page);
  await expect(assessment(page)).not.toContainText(/FSH wysokie|Powyżej wskazanego zakresu/);
});

test('only the visible current age and stage drive the comparison, with no earlier-sample controls', async ({ page }) => {
  await openConverter(page);
  await page.evaluate(() => {
    if (!window.VildaPersistence.writeShared({ name: 'Fikcyjny bieżący kontekst', sex: 'M',
      age: 6, ageMonths: 0, dobISO: '2010-06-17', tannerStage: '4' }, { force: true })) throw new Error('Cannot seed fictional current age');
  });
  await selectAnalyte(page);
  await page.locator('#labValue').fill('2');
  await select(page, 'Kind', 'G');
  await expectAutomaticReference(page);
  await expect(page.locator('#labPubertyOpenDate, #labPubertySectionDate, #labPubertySampleDate, #labPubertyBirthDate, #labPubertyDateHint, #labPubertyClearDate')).toHaveCount(0);
  await expect(page.locator('#labPubertyPatientSummary')).toContainText('6 lat');
  await expect(page.locator('#labPubertyStageSummary')).toContainText('G4');
  await expect(comparison(page, 'age')).toHaveAttribute('data-status', 'above');
  await expect(comparison(page, 'stage')).toHaveAttribute('data-status', 'within');
  const before = await page.evaluate(() => window.VildaLabPubertyRuntime.getAssessment({ testKey: 'lh', raw: '2', unit: 'IU/L' }));
  expect(before.evaluation.input).toMatchObject({ contextBasis: 'current-patient', sampleDateISO: null, birthDateISO: null,
    age: { years: 6, months: 0 }, puberty: { kind: 'G', stage: 4, appliesToSample: false, appliesToCurrentContext: true } });

  await fill(page, 'AgeYears', '14');
  await expect(page.locator('#labPubertyStage')).toHaveValue('4');
  await expect(comparison(page, 'age')).toHaveAttribute('data-status', 'within');
  await expect(comparison(page, 'stage')).toHaveCount(0);
  expect((await page.evaluate(() => window.VildaLabPubertyRuntime.getAssessment())).evaluation.input.puberty)
    .toMatchObject({ kind: 'G', stage: null, appliesToCurrentContext: false });
  // The new age does not silently renew the former visit's G observation.
  await select(page, 'Stage', '4');
  await expect(comparison(page, 'stage')).toHaveAttribute('data-status', 'within');
  await expect(comparison(page, 'age')).toHaveAttribute('data-applicability', 'source-reference');
  const after = await page.evaluate(() => window.VildaLabPubertyRuntime.getAssessment({ testKey: 'lh', raw: '2', unit: 'IU/L' }));
  expect(after.evaluation.input).toMatchObject({ contextBasis: 'current-patient', sampleDateISO: null, birthDateISO: null,
    age: { years: 14, months: 0 }, puberty: { kind: 'G', stage: 4, appliesToCurrentContext: true } });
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

test('F7 Th3 LH<LOD pins the reviewed snapshot and history preserves it across later form changes and reload', async ({ page }) => {
  await openConverter(page);
  const patientId = await createPatient(page);
  await selectAnalyte(page);
  await page.locator('#labValue').fill('<LOD');
  await currentContext(page, { sex: 'F', years: '7', kind: 'Th', stage: '3' });
  await expectAutomaticReference(page);
  await expectEarlyDevelopment(page);
  await expect(page.locator('#labResultBig')).toContainText('<LOD');
  await expect(assessment(page)).toContainText('nie jest dokładnym punktem');
  await page.locator('#labPinResultBtn').click();
  const today = await page.evaluate(() => {
    const date = new Date();
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  });
  await expect(page.locator('#labPinDate')).toHaveValue(today);
  await page.locator('#labPinComment').fill('Fikcyjna próbka z oceną Th3');
  await page.locator('#labPinSave').click();
  await expect(page.locator('#labPinOverlay')).toHaveCount(0);
  const notes = await page.evaluate((pid) => window.VildaVault.listPatientNotesForPatient(pid), patientId);
  expect(notes).toHaveLength(1);
  const saved = notes[0];
  expect(saved.labResult.assessment.status).toBe('recorded');
  expect(saved.labResult.assessment.evaluation.input).toMatchObject({ contextBasis: 'current-patient', sampleDateISO: null, birthDateISO: null,
    puberty: { kind: 'Th', stage: 3, appliesToSample: false, appliesToCurrentContext: true } });
  expect(saved.labResult.assessment.evaluation.measurement).toMatchObject({ raw: '<LOD', plotValue: null, isExact: false });
  expect(saved.labResult.assessment.evaluation.clinical.code).toBe('early_development');

  await page.locator('#labValue').fill('20');
  await select(page, 'Stage', '1');
  await page.evaluate(async (pid) => window.VildaVault.savePatientNote({
    patientId: pid, title: 'Fikcyjny starszy wynik LH', body: 'Zapis bez dawnego kontekstu', category: 'wynik-badania',
    clinicalDateISO: '2026-06-16', labResult: { test: 'LH', testKey: 'lh', value: '1 IU/L', valueNum: 1, unit: 'IU/L' },
  }), patientId);
  await navigateAsFictionalAccount(page, 'E2e#LhFshUi!2026', () => page.reload({ waitUntil: 'load' }));
  await page.waitForFunction(() => window.VildaVault?.isUnlocked() && Boolean(window.VildaAuthUI));
  const after = await page.evaluate((pid) => window.VildaVault.listPatientNotesForPatient(pid), patientId);
  expect(after.find((note) => note.id === saved.id).labResult.assessment).toEqual(saved.labResult.assessment);
  expect(after.find((note) => note.id !== saved.id).labResult).not.toHaveProperty('assessment');
  const series = await page.evaluate((pid) => window.VildaVault.listPatientLabSeries(pid), patientId);
  expect(series.find((entry) => entry.testKey === 'lh').points.find((point) => point.noteId === saved.id).valueNum).toBeNull();

  await page.evaluate((pid) => window.VildaAuthUI.showPatientCard(pid), patientId);
  await page.locator('.vilda-patient-tab[data-tab="timeline"]').click();
  const history = page.locator('.vilda-patient-tab-content[data-tab="timeline"]');
  // P-WYNIKI-BADAN (2026-11-11): wpis zostaje na osi czasu jako krótki wiersz (badanie, wartość, komentarz), bez tytułu notatki.
  await expect(history.locator(`.vilda-wb-hist-result[data-note-id="${after.find((note) => note.id !== saved.id).id}"]`)).toContainText('Zapis bez dawnego kontekstu');
  // LAB-HISTORIA PR2: wpis zostaje na osi czasu Historii, a zapisana ocena jest w zakładce „Badania”.
  await page.locator('.vilda-patient-tab[data-tab="lab"]').click();
  const recorded = (await openSavedAssessment(page, saved.id)).locator('[data-assessment-status="recorded"]');
  await expect(recorded).toHaveCount(1);
  await expect(recorded).toContainText('<LOD');
  await expect(recorded).toContainText('Th3');
  await expect(recorded.locator('[data-clinical-code="early_development"]')).toBeVisible();
});

test.describe('mobile standalone', () => {
  test.use({ viewport: { width: 320, height: 780 }, isMobile: true, hasTouch: true });
  test('keeps the original step order, clinical warning and comparisons readable at 320 px without horizontal scrolling', async ({ page }) => {
    await openConverter(page);
    await selectAnalyte(page);
    await page.locator('#labValue').fill('2');
    await currentContext(page);
    await expectAutomaticReference(page);
    await expectEarlyDevelopment(page);
    await expect(comparison(page, 'age')).toBeVisible();
    await expect(comparison(page, 'stage')).toBeVisible();
    await expectOriginalLayout(page);
    expect(await page.evaluate(() => ({
      width: document.documentElement.clientWidth,
      scrollWidth: document.documentElement.scrollWidth,
    }))).toMatchObject({ width: 320 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true);
  });
});

test('the app shell loads the same clinical UI inside its laboratory frame', async ({ page }) => {
  await prepare(page);
  await page.goto('/app.html#/lab', { waitUntil: 'load' });
  await page.getByRole('button', { name: 'Korzystaj bez logowania', exact: true }).click();
  await page.waitForFunction(() => !document.documentElement.classList.contains('vilda-auth-locked'));
  const iframe = page.locator('iframe.app-pane[title="Jednostki laboratoryjne"]');
  await expect(iframe).toBeVisible();
  const frame = await (await iframe.elementHandle()).contentFrame();
  await frame.waitForFunction(() => Boolean(window.VildaLabPubertyRuntime));
  await selectAnalyte(frame);
  await frame.locator('#labValue').fill('2');
  await currentContext(frame);
  await expectAutomaticReference(frame);
  await expectEarlyDevelopment(frame);
  await expect(comparison(frame, 'age')).toHaveAttribute('data-status', 'above');
  await expect(comparison(frame, 'stage')).toHaveAttribute('data-status', 'within');
  expect(await frame.evaluate(() => window.parent !== window)).toBe(true);
});
