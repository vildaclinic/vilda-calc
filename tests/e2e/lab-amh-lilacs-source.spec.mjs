import { expect, test } from '../support/test-czas.mjs';

// Fictional patients only. LiLACS is a separate description of a source cohort;
// it must not supply an exact-age median, patient point, ratio or saved norm.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
const host = page => page.locator('#labAmhLilacsSource');
const card = page => host(page).locator('.vilda-amh-lilacs-source');
const chart = page => page.locator('#labHormoneLifespan');

async function loadPatient(page, { age = 85, months = 0, sex = 'M' } = {}) {
  const id = await page.evaluate(async ({ age, months, sex }) => {
    const user = { name: 'Fikcyjna Osoba AMH Senior', sex, age, ageMonths: months };
    const saved = await window.VildaVault.savePatient({ name: user.name, user, puberty: {} }, { dedup: false });
    window._vildaCurrentPatientId = saved.patientId;
    sessionStorage.setItem('vildaCurrentPatientId', saved.patientId);
    if (!window.VildaPersistence.writeShared(user, { force: true })) throw new Error('Cannot load fictional LiLACS patient');
    document.dispatchEvent(new CustomEvent('vilda:patient-loaded', { detail: { patientId: saved.patientId } }));
    return saved.patientId;
  }, { age, months, sex });
  await expect.poll(() => page.evaluate(id => window.VildaPubertySource.kontekstPacjenta(id).status, id)).toBe('ready');
  return id;
}

async function prepare(page, { width = 1440 } = {}) {
  await page.setViewportSize({ width, height: 1000 });
  await page.route('**/*', route => {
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
  await page.evaluate(() => window.VildaSession.ensureAuthLoaded());
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(() => window.VildaVault.createUser('E2e#FictionalLilacsAmh!2026', {
    label: 'Fikcyjny sejf informacji LiLACS AMH', iterations: 10000,
  }));
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAmhLilacsSourceRuntime
    && !document.documentElement.classList.contains('vilda-auth-locked'));
  const consent = page.locator('#consent-decline');
  if (await consent.isVisible()) await consent.click();
  return loadPatient(page, { age: 85 });
}

async function choose(page, raw = '8', analyte = 'amh') {
  await page.locator('#labSubstance').fill(analyte === 'amh' ? 'AMH' : 'Kortyzol');
  await page.locator(`#labSubstanceDropdown [data-id="${analyte}"]`).click();
  if (analyte === 'amh') {
    await page.locator('#labUnit').selectOption('pmol/L');
    await page.locator('#labUnitTarget').selectOption('pmol/L');
  }
  await page.locator('#labValue').fill(raw);
}

async function expectCard(page) {
  await expect(host(page)).toBeVisible();
  await expect(card(page)).toHaveAttribute('data-source-id', 'chong2013-lilacs-male-amh');
  await expect(card(page).locator('[data-amh-lilacs="cohort"]')).toContainText('257');
  await expect(card(page).locator('[data-amh-lilacs="cohort"]')).toContainText(/80.*90/);
  const median = card(page).locator('[data-amh-lilacs="median"]');
  await expect(median).toHaveAttribute('data-source-value', '12.1');
  await expect(median).toHaveAttribute('data-source-unit', 'pmol/L');
  await expect(median).toContainText(/12[,.]1\s*pmol\/L/);
  await expect(card(page).locator('[data-amh-lilacs="equivalent"]')).toContainText(/1[,.]7\s*ng\/ml/i);
  await expect(card(page).locator('input, select, textarea, [data-result-point], [data-patient-concentration], [data-median-point]')).toHaveCount(0);
  await expect(chart(page).locator('[data-patient-concentration="amh"], [data-result-point]')).toHaveCount(0);
  await expect(card(page)).not.toContainText(/poniżej mediany|powyżej mediany|\brazy\b|iloraz/i);
}

async function geometry(page) {
  return chart(page).locator('[data-stable-reference-line="amh"]').evaluateAll(paths => paths.map(path => ({
    path: path.getAttribute('d'), divisor: path.dataset.divisor, ceiling: path.dataset.ceiling,
    viewBox: path.ownerSVGElement.getAttribute('viewBox'),
  })));
}

test('LiLACS preserves censored results and stays outside the ordinary snapshot and historical interpretation', async ({ page }) => {
  test.setTimeout(120_000);
  const id = await prepare(page, { width: 390 });
  await choose(page);
  const original = await geometry(page);
  for (const raw of ['<0.2', '<LOD', '<LOQ']) {
    await page.locator('#labValue').fill(raw);
    await expectCard(page);
    await expect(page.locator('#labValue')).toHaveValue(raw);
    await expect(page.locator('#labResultBig')).toContainText(raw === '<0.2' ? '<' : raw);
    await expect(page.locator('#labRangeBlock .lab-range-marker')).toHaveCount(0);
    await expect(page.locator('#labResultStatus')).toBeEmpty();
    await expect.poll(() => geometry(page)).toEqual(original);
  }
  await page.locator('#labValue').fill('8');
  await expectCard(page);
  await page.locator('#labPinResultBtn').click();
  await expect(page.locator('#labPinOverlay')).not.toContainText('LiLACS');
  await page.locator('#labPinSave').click();
  await expect(page.locator('#labPinOverlay')).toHaveCount(0);
  const saved = await page.evaluate(id => window.VildaVault.listPatientNotesForPatient(id), id);
  expect(saved).toHaveLength(1);
  const snapshot = saved[0].labResult.hormoneReference;
  expect(snapshot).toMatchObject({ status: 'unavailable', reference: null,
    context: { sex: 'male', ageYears: 85 }, measurement: { raw: '8', sourceValue: 8, sourceUnit: 'pmol/L', value: null } });
  expect(JSON.stringify(saved[0].labResult)).not.toMatch(/lilacs|chong2013/i);
  const series = await page.evaluate(id => window.VildaVault.listPatientLabSeries(id), id);
  expect(series.find(row => row.testKey === 'amh').points.find(point => point.noteId === saved[0].id))
    .toMatchObject({ valueNum: 8, unit: 'pmol/L' });
  await loadPatient(page, { age: 44 });
  await choose(page, '40');
  await expect(host(page)).toBeHidden();
  await expect(chart(page).locator('[data-patient-concentration="amh"]')).toHaveAttribute('data-profile', 'tehrani2017-male-amh');
  await page.evaluate(() => {
    window.__lilacsHistoricalCalls = 0;
    window.VildaHormoneLifespanReference = { ...window.VildaHormoneLifespanReference, evaluate() {
      window.__lilacsHistoricalCalls++; throw new Error('History requested a current AMH reference');
    } };
    window.LabUnitConverter = { ...window.LabUnitConverter, evaluate() {
      window.__lilacsHistoricalCalls++; throw new Error('History requested current laboratory norms');
    } };
    // Prove both replacements are live even if the original APIs were frozen.
    for (const api of [window.VildaHormoneLifespanReference, window.LabUnitConverter]) {
      try { api.evaluate(); } catch (error) {
        if (!error.message.startsWith('History requested')) throw error;
      }
    }
    if (window.__lilacsHistoricalCalls !== 2) throw new Error('Historical read traps are not active');
    window.__lilacsHistoricalCalls = 0;
  });
  await page.evaluate(id => window.VildaAuthUI.showPatientCard(id), id);
  await page.locator('.vilda-patient-tab[data-tab="timeline"]').click();
  const timeline = page.locator('.vilda-patient-tab-content[data-tab="timeline"]');
  await expect(timeline).toContainText(/8\s*pmol\/L/);
  await expect(timeline).not.toContainText('LiLACS');
  await expect(timeline.locator('.vilda-hormone-reference')).toHaveAttribute('data-reference-status', 'unavailable');
  expect(await page.evaluate(() => window.__lilacsHistoricalCalls)).toBe(0);
  expect(await page.evaluate(id => window.VildaVault.getPatientNote(id), saved[0].id))
    .toMatchObject({ labResult: { hormoneReference: snapshot } });
});
