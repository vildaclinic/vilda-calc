import { expect, test } from '../support/test-czas.mjs';

// Independent fictional accounts/patients. D3 is a local fact about the current
// E2 result; published P50 must not change the RI, phase summary or history.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.setTimeout(150_000);

const host = page => page.locator('#labE2D3');
const card = page => host(page).locator('.vilda-e2-d3');
const day = page => card(page).locator('[data-e2-d3="day"]');
const median = page => card(page).locator('[data-e2-d3="median"]');
const plot = page => card(page).locator('[data-e2-d3="plot"]');
const curve = page => card(page).locator('[data-e2-d3-curve="source"]');
const patientPoint = page => card(page).locator('[data-e2-d3-marker="patient"]');
const overflowPoint = page => card(page).locator('[data-e2-d3-marker="overflow"]');

async function loadPatient(page, { age = 30, months = 0, sex = 'F', gnrhaStatus = '' } = {}) {
  const id = await page.evaluate(async ({ age, months, sex, gnrhaStatus }) => {
    const user = { name: 'Fikcyjna Osoba E2 D3', sex, age, ageMonths: months };
    const saved = await window.VildaVault.savePatient({ name: user.name, user,
      puberty: gnrhaStatus ? { gnrhaStatus } : {} }, { dedup: false });
    window._vildaCurrentPatientId = saved.patientId;
    sessionStorage.setItem('vildaCurrentPatientId', saved.patientId);
    if (!window.VildaPersistence.writeShared(user, { force: true })) throw new Error('Cannot load fictional E2 D3 patient');
    document.dispatchEvent(new CustomEvent('vilda:patient-loaded', { detail: { patientId: saved.patientId } }));
    return saved.patientId;
  }, { age, months, sex, gnrhaStatus });
  await expect.poll(() => page.evaluate(id => window.VildaPubertySource.kontekstPacjenta(id).status, id)).toBe('ready');
  return id;
}

async function prepare(page, width = 1440) {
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
  await page.evaluate(() => window.VildaVault.createUser('E2e#FictionalEstradiolD3!2026', {
    label: 'Fikcyjny sejf odniesienia E2 D3', iterations: 10000,
  }));
  await page.reload({ waitUntil: 'load' });
  await ready(page);
  const consent = page.locator('#consent-decline');
  if (await consent.isVisible()) await consent.click();
  return loadPatient(page);
}

async function ready(page) {
  await page.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaE2D3Runtime
    && !document.documentElement.classList.contains('vilda-auth-locked'));
}

async function choose(page, raw = '65.4', analyte = 'estradiol') {
  await page.locator('#labSubstance').fill(analyte === 'estradiol' ? 'Estradiol' : analyte.toUpperCase());
  await page.locator(`#labSubstanceDropdown [data-id="${analyte}"]`).click();
  const unit = analyte === 'estradiol' ? 'pg/mL' : 'IU/L';
  await page.locator('#labUnit').selectOption(unit);
  await page.locator('#labUnitTarget').selectOption(unit);
  await page.locator('#labValue').fill(raw);
}

async function openEditor(page) {
  if (await page.locator('#labPatientOverride').isHidden()) await page.locator('#labPatientToggle').click();
}

async function phase(page, value) {
  await openEditor(page);
  await page.locator('#labOverrideCycle').selectOption(value);
}

async function expectSource(page, value = 56.336) {
  await expect(host(page)).toBeVisible();
  await expect.poll(async () => Number(await median(page).getAttribute('data-source-value'))).toBeCloseTo(value, 10);
  await expect(median(page)).toHaveAttribute('data-source-unit', 'pg/mL');
  await expect(card(page)).toContainText('Grisendi');
  await expect(card(page)).toContainText('3. dniu cyklu');
  await expect(curve(page)).toHaveCount(1);
}

async function expectNoPatientPoint(page) {
  await expect(patientPoint(page)).toHaveCount(0);
  await expect(overflowPoint(page)).toHaveCount(0);
}

async function expectReset(page) {
  await expect(day(page)).toHaveValue('unknown');
  await expectNoPatientPoint(page);
}

async function confirmDay3(page) {
  await expect(host(page)).toBeVisible();
  await day(page).selectOption('day3');
  await expect(plot(page)).toHaveAttribute('open', '');
  await expect(patientPoint(page)).toHaveCount(1);
}

async function expectCleared(page) {
  await expect(host(page)).toBeHidden();
  await expect(host(page).locator('[data-source-value], [data-e2-d3-marker]')).toHaveCount(0);
}

test('E2 D3 does not borrow FSH D3 or retain a previous person, sex, result or restored visit', async ({ page }) => {
  await prepare(page, 320);
  await choose(page, '7', 'fsh');
  const fshDay = page.locator('#labFshD3 [data-fsh-d3="day"]');
  await fshDay.selectOption('day3');
  await choose(page);
  await expectSource(page);
  await expectReset(page);
  await phase(page, 'follicular');
  await confirmDay3(page);
  await choose(page, '7', 'fsh');
  await expectCleared(page);
  await expect(fshDay).toHaveValue('unknown');
  await choose(page);
  await phase(page, 'follicular');
  await expectReset(page);
  await confirmDay3(page);
  await page.locator('#labOverrideSex').selectOption('M');
  await expectCleared(page);
  await page.locator('#labOverrideSex').selectOption('F');
  await expect(page.locator('#labOverrideCycle')).toHaveValue('');
  await expectSource(page);
  await expectReset(page);
  await confirmDay3(page);

  const id = await loadPatient(page);
  await expect(page.locator('#labValue')).toHaveValue('');
  await choose(page);
  await expectSource(page);
  await expectReset(page);
  await confirmDay3(page);
  await page.evaluate(id => document.dispatchEvent(new CustomEvent('vilda:patient-loaded', {
    detail: { patientId: id, source: 'pick' },
  })), id);
  await expect(page.locator('#labValue')).toHaveValue('');
  await choose(page);
  await expectReset(page);
  await confirmDay3(page);
  await page.locator('#labClearBtn').click();
  await expectNoPatientPoint(page);
  await choose(page);
  await expectReset(page);
  await confirmDay3(page);
  await page.evaluate(() => window.VildaVault.lock());
  await expectCleared(page);
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expectCleared(page);
});

test('E2 D3 stays read-only when a result is pinned and historical RI is replayed', async ({ page }) => {
  const id = await prepare(page);
  await choose(page);
  await phase(page, 'follicular');
  await confirmDay3(page);
  await page.locator('#labPinResultBtn').click();
  await expect(page.locator('#labPinOverlay')).not.toContainText('Grisendi');
  await page.locator('#labPinSave').click();
  await expect(page.locator('#labPinOverlay')).toHaveCount(0);
  const notes = await page.evaluate(id => window.VildaVault.listPatientNotesForPatient(id), id);
  expect(notes).toHaveLength(1);
  const saved = notes[0];
  expect(saved.labResult).toMatchObject({ testKey: 'estradiol', valueNum: 65.4, unit: 'pg/mL', range: {
    status: 'recorded', classification: 'within', context: { sex: 'F', cyclePhase: 'follicular' },
  } });
  expect(saved.labResult.hormoneReference).toBeUndefined();
  expect(JSON.stringify(saved.labResult)).not.toMatch(/grisendi|e2D3|e2-d3|cycleDay/i);
  await day(page).selectOption('other');
  expect((await page.evaluate(id => window.VildaVault.getPatientNote(id), saved.id)).labResult).toEqual(saved.labResult);
  await page.evaluate(() => {
    window.__e2D3HistoricalCalls = 0;
    window.LabUnitConverter = { ...window.LabUnitConverter, evaluate() {
      window.__e2D3HistoricalCalls++; throw new Error('History requested current E2 norms');
    } };
  });
  // LAB-HISTORIA 6.39: zakres zapisany z wynikiem jest w podpowiedzi chipu (bez panelu szczegółów).
  const historicalChip = page.locator(`#labHistoryStrip button.lab-strip-chip[data-note-id="${saved.id}"]`);
  await historicalChip.click();
  await expect(historicalChip).toHaveAttribute('title', /19,1–79/);
  await expect(page.locator('#labHistoryStrip')).not.toContainText('Grisendi');
  await expect(historicalChip).not.toHaveAttribute('title', /Grisendi/);
  expect(await page.evaluate(() => window.__e2D3HistoricalCalls)).toBe(0);
  expect((await page.evaluate(id => window.VildaVault.getPatientNote(id), saved.id)).labResult).toEqual(saved.labResult);
});
