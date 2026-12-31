import { expect, test } from '../support/test-czas.mjs';
import { czekajNaOdtworzenieSesji, czekajNaPlanKonta } from '../support/sesja-czekanie.mjs';
import { loadPatient } from '../support/centile-live-fixture.mjs';

// Every patient is fictional. The expected 15 pmol/L is the published
// Harrell–Davis P50 of the whole B1 group, never a fitted exact-age median.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.setTimeout(150_000);
const profile = 'kulle2024-female-e2-th1-age-over1-under6';
const panel = page => page.locator('.vilda-hormone-lifespan');
const point = page => panel(page).locator('[data-patient-concentration="e2"]');
const caption = page => panel(page).locator('[data-lifespan="scale-note"]');

async function settledMain(page) {
  await czekajNaOdtworzenieSesji(page);
  await page.waitForFunction(() => window.VildaPubertyAssessmentState &&
    !window.__vildaPersistRestoring && !window.VildaPersistence.isClearInProgress() &&
    !(Number(window.__vildaPersistClearUntil || 0) > Date.now()));
}

async function flushMain(page) {
  await page.evaluate(() => {
    window.vildaPersistFlushNow?.({ force: true });
    window.VildaDataImportExport.saveMainSessionNow();
  });
  await page.waitForFunction(() => {
    const state = window.vildaGetPersistAutosaveCoalescingSnapshot?.();
    return !state || !state.hasPendingSaveTimer && !state.hasPendingForceSaveTimer &&
      !state.hasPendingElementRefreshTimer;
  });
}

async function setMainStage(page, axis, stage) {
  const editor = page.locator('#pubertyAssessmentEditor');
  if (!await editor.isVisible()) await page.locator('#tannerToggleBtn').click();
  await editor.locator(`.vpa-segments [data-puberty-axis="${axis}"][data-puberty-stage="${stage ?? ''}"]`).click();
  await expect.poll(() => page.evaluate(axis =>
    window.VildaPubertyAssessmentState.read().assessment?.observations?.[axis]?.stage ?? null, axis)).toBe(stage);
}

async function openLab(page, value = '20') {
  await page.goto('/przelicznik-jednostek.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaVault?.isUnlocked() &&
    window.VildaHormoneLifespanRuntime && window.VildaPubertyAssessmentContext);
  await page.locator('#labSubstance').fill('Estradiol');
  await page.locator('#labSubstanceDropdown [data-id="estradiol"]').click();
  await page.locator('#labUnit').selectOption('pmol/L');
  await page.locator('#labValue').fill(value);
  await expect(panel(page)).toBeVisible();
}

async function prepareMainPatient(page, width = 1440, age = 2, months = 0) {
  await page.setViewportSize({ width, height: 1000 });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' || /^(data|blob):$/.test(url.protocol) ? route.continue() : route.abort();
  });
  await page.addInitScript(() => {
    localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
    const d = new Date(), iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    for (const key of ['shown', 'closed']) localStorage.setItem(`vilda-reminders-${key}-v1`, `${iso}|${Date.now()}`);
  });
  await page.goto('/przelicznik-jednostek.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaHormoneLifespanRuntime));
  const consent = page.locator('#consent-decline');
  if (await consent.isVisible()) await consent.click();
  await page.evaluate(() => window.VildaSession.ensureAuthLoaded());
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(() => window.VildaVault.createUser('E2e#FictionalEstradiolTh1!2026', {
    label: 'Fikcyjny sejf dziecięcego odniesienia E2', iterations: 10000,
  }));
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaVault?.isUnlocked() &&
    typeof window.applyLoadedData === 'function' && !document.documentElement.classList.contains('vilda-auth-locked'));
  await czekajNaPlanKonta(page);
  await settledMain(page);
  const id = await page.evaluate(async ({ age, months }) => {
    const user = { name: 'Fikcyjna Pacjentka E2 Th1', lastName: 'Fikcyjna', firstName: 'Pacjentka E2 Th1',
      sex: 'F', age, ageMonths: months, weight: 12, height: 90 };
    const saved = await window.VildaVault.savePatient({ name: user.name, user, puberty: {} }, { dedup: false });
    return saved.patientId;
  }, { age, months });
  // Exercise the same patient-card operation and native New choice as the UI,
  // including its original read scope and correlated identity publication.
  await loadPatient(page, id, 'new');
  await settledMain(page);
  for (const [key, value] of Object.entries({ age, ageMonths: months, weight: 12, height: 90 })) {
    await page.locator(`#${key}`).fill(String(value));
    await page.locator(`#${key}`).dispatchEvent('change');
  }
  await setMainStage(page, 'Th', 1);
  await flushMain(page);
  await expect.poll(() => page.evaluate(() => window.VildaPubertyAssessmentContext.readActiveContext().gonadal))
    .toMatchObject({ kind: 'Th', stage: 1, current: true });
  await openLab(page);
  return id;
}

async function expectGroupPoint(page, value = 20, unit = 'pmol/L') {
  const group = point(page);
  await expect(group).toHaveAttribute('data-profile', profile);
  await expect(group).toHaveAttribute('data-reference-statistic', 'group-median');
  await expect(group).toHaveAttribute('data-divisor', '264');
  await expect(group).toHaveAttribute('data-ceiling', '1');
  await expect(group).toHaveAttribute('data-label-unit', unit);
  await expect.poll(async () => Number(await group.getAttribute('data-value'))).toBeCloseTo(value, 8);
  await expect.poll(async () => Number(await group.getAttribute('data-reference-value'))).toBe(15);
  await expect(group).toHaveAccessibleName(/Mediana grupy Th1, 1–8 lat/);
  await expect(group).not.toHaveAccessibleName(/Mediana dla wieku/);
  await expect(group.locator('[data-dot-label="median"]')).toContainText('Mediana grupy');
  if (unit === 'pmol/L') await expect(caption(page)).toContainText('Mediana grupy Th1, 1–8 lat: 15 pmol/L');
  const positions = await group.evaluate(g => {
    const result = g.querySelector('[data-result-point]'), median = g.querySelector('[data-median-point]');
    const top = +g.dataset.plotTop, bottom = +g.dataset.plotBottom;
    return { result: result ? (bottom - +result.getAttribute('cy')) / (bottom - top) : null,
      median: (bottom - +median.getAttribute('cy')) / (bottom - top),
      sameX: !result || result.getAttribute('cx') === median.getAttribute('cx') };
  });
  expect(positions.median).toBeCloseTo(15 / 264, 8);
  expect(positions.sameX).toBe(true);
  await expect(group.locator('[data-result-overflow="above"]')).toHaveCount(value > 264 ? 1 : 0);
  if (value > 264) expect(positions.result).toBeNull();
  else expect(positions.result).toBeCloseTo(value / 264, 8);
}

async function expectExistingLabRange(page) {
  const selected = await page.evaluate(() => window.LabUnitConverter.selectRange(window.LabUnitsData.find('estradiol'), {
    sex: 'F', age: 2, life_stage: 'pediatric',
  }));
  expect(selected).toMatchObject({ id: 'e2_F_prepubertal_age', low: 0, high: 73.52, matched: true });
  expect(selected.source_ids).toContain('mayo_test_estradiol');
  await expect(page.locator('#labRangeBlock .lab-range-scale')).toHaveCount(1);
  await expect(page.locator('#labResultStatus')).toContainText('w zakresie normy');
}

test('E2 rejects Th2, P alone and an earlier growth-usable Th1 while retaining the numerical result and independent RI', async ({ page }) => {
  await prepareMainPatient(page, 320);
  await expectGroupPoint(page);
  for (const axisState of ['Th2', 'P1', 'historicalTh1', 'legacyTanner1']) {
    await page.goto('/index.html', { waitUntil: 'load' });
    await settledMain(page);
    if (axisState === 'Th2') await setMainStage(page, 'Th', 2);
    else if (axisState === 'P1') {
      await setMainStage(page, 'Th', null);
      await setMainStage(page, 'P', 1);
    } else if (axisState === 'historicalTh1') {
      await page.evaluate(() => {
        const observed = new Date();
        observed.setMonth(observed.getMonth() - 1);
        const date = `${observed.getFullYear()}-${String(observed.getMonth() + 1).padStart(2, '0')}-${String(observed.getDate()).padStart(2, '0')}`;
        // A literal older observation remains usable for growth, but normal
        // loading starts a new visit without marking this axis examined today.
        window.VildaPubertyAssessmentState.load({ user: { sex: 'F', age: 2, ageMonths: 0,
          pubertyAssessment: { version: 1, sex: 'F', observations: { G: null, P: null,
            Th: { stage: 1, sex: 'F', ageMonths: 23, observedAtISO: date, source: 'legacy-import' } } } } });
      });
    } else {
      await page.evaluate(() => {
        document.querySelector('#tannerStage').value = '1';
        window.VildaPubertyAssessmentState.load({ user: { sex: 'F', age: 2, ageMonths: 0, tannerStage: '1' } });
      });
    }
    await flushMain(page);
    if (axisState === 'historicalTh1') {
      const active = await page.evaluate(() => window.VildaPubertyAssessmentContext.readActiveContext());
      expect(active.gonadal).toMatchObject({ kind: 'Th', stage: null, current: false, usableForGrowth: true });
      expect(active.growth).toMatchObject({ kind: 'Th', stage: 1, current: false, usableForGrowth: true });
    }
    await openLab(page);
    await expect(point(page)).toHaveCount(0);
    await expect(caption(page)).toContainText('wymaga aktualnego Th1 tej samej pacjentki');
    await expect(page.locator('#labValue')).toHaveValue('20');
    await expectExistingLabRange(page);
  }
});

test('E2 does not transfer current Th1 across a sex correction, patient switch or late older-patient publication', async ({ page }) => {
  await prepareMainPatient(page, 320);
  await expectGroupPoint(page);
  await page.locator('#labPatientToggle').click();
  await page.locator('#labOverrideSex').selectOption('M');
  await expect(point(page)).toHaveCount(0);
  await page.locator('#labOverrideSex').selectOption('F');
  await expect(point(page)).toHaveCount(0);
  await page.locator('#labOverrideReset').click();
  await expectGroupPoint(page);
  const previous = await page.evaluate(() => ({
    id: sessionStorage.getItem('vildaCurrentPatientId'), payload: window.VildaPersistence.readMainSession(),
  }));
  expect(previous.payload.user.pubertyAssessment.observations.Th.stage).toBe(1);
  const nextId = await page.evaluate(async () => {
    const user = { name: 'Fikcyjna druga pacjentka E2 bez Th', sex: 'F', age: 2, ageMonths: 0 };
    const saved = await window.VildaVault.savePatient({ name: user.name, user, puberty: {} }, { dedup: false });
    window._vildaCurrentPatientId = saved.patientId;
    sessionStorage.setItem('vildaCurrentPatientId', saved.patientId);
    window.VildaPersistence.writeShared(user, { force: true });
    document.dispatchEvent(new CustomEvent('vilda:patient-loaded', { detail: { patientId: saved.patientId } }));
    return saved.patientId;
  });
  await expect(page.locator('#labValue')).toHaveValue('');
  await page.waitForFunction(id => window.VildaPubertySource.kontekstPacjenta(id).status === 'ready', nextId);
  await page.locator('#labValue').fill('20');
  await expect(point(page)).toHaveCount(0);
  await expectExistingLabRange(page);
  // A delayed source publication carries its old owner. The current-patient
  // adapter must not relabel that previous examination as the new girl's Th1.
  await page.evaluate(previous => window.VildaPubertySource.zapamietaj(previous.payload, previous.id), previous);
  await expect(page.locator('#labValue')).toHaveValue('20');
  await expect(point(page)).toHaveCount(0);
  expect(await page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(nextId);
});
