import { expect, test } from '../support/test-czas.mjs';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
const panel = page => page.locator('.vilda-hormone-lifespan');
const chart = page => panel(page).locator('[data-lifespan="chart"]');
const lines = page => chart(page).locator('[data-comparison-curve="amh"]');
const point = page => panel(page).locator('[data-patient-concentration="amh"]');

async function open(page) {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' || /^(data|blob):$/.test(url.protocol) ? route.continue() : route.abort();
  });
  await page.addInitScript(() => {
    localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
    const d = new Date();
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    for (const key of ['vilda-reminders-shown-v1', 'vilda-reminders-closed-v1']) localStorage.setItem(key, `${day}|${Date.now()}`);
  });
  await page.goto('/przelicznik-jednostek.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaHormoneLifespanRuntime && window.VildaHormoneLifespanDisplay?.buildAmhInfantComparison);
  const consent = page.locator('#consent-decline');
  if (await consent.isVisible()) await consent.click();
  await page.evaluate(() => {
    window.VildaPersistence.writeShared({ sex: 'M', age: 0, ageMonths: 3 }, { force: true });
    document.dispatchEvent(new CustomEvent('vilda:session-changed'));
  });
  await page.locator('#labSubstance').fill('AMH');
  await page.locator('#labSubstanceDropdown [data-id="amh"]').click();
  await page.locator('#labUnit').selectOption('ng/mL');
  // AMH obtains birth context from the main patient record, not a local selector.
  // Supply only this fictional fact; preserve the real form's parsing, units,
  // age and measurement. No vault, credentials or saved patient are involved.
  await page.evaluate(() => {
    window.amhComparisonTestUpdate = window.VildaHormoneLifespanRuntime.update;
    window.VildaHormoneLifespanRuntime.update = context => window.amhComparisonTestUpdate({ ...context, preterm: 'no' });
  });
  await showComparison(page);
}

async function showComparison(page) {
  const state = await page.evaluate(() => window.VildaHormoneLifespanRuntime.getState());
  if (state.view !== 'mini') await panel(page).locator('[data-view="mini"]').click();
  if (!state.compare) await panel(page).locator('.vhl-compare-toggle').click();
  await expect(lines(page)).toHaveCount(2);
}

async function paths(page) {
  return lines(page).evaluateAll(nodes => nodes.map(node => ({
    sex: node.dataset.comparisonSex, profile: node.dataset.profile,
    scale: node.dataset.commonScale, unit: node.dataset.unit,
    d: node.getAttribute('d'), dash: node.getAttribute('stroke-dasharray'),
  })).sort((a, b) => a.sex.localeCompare(b.sex)));
}

// Reference values come from the real clinical-source engine. The SVG is
// measured separately; no copied source interpolation or display spline.
async function checkPoint(page, expectedValue) {
  await expect(point(page)).toHaveCount(1);
  await expect(point(page)).toHaveAttribute('data-unit', 'ng/mL');
  await expect.poll(async () => Number(await point(page).getAttribute('data-value'))).toBeCloseTo(expectedValue, 8);
  const measured = await panel(page).evaluate(host => {
    const state = window.VildaHormoneLifespanRuntime.getState();
    const engine = window.VildaHormoneLifespanReference;
    const data = window.VildaHormoneLifespanData;
    const profile = engine.selectProfile(data, { analyte: 'amh', sex: state.sex, ageYears: state.patientAgeYears, preterm: 'no' }).profile;
    const factor = 1 / data.patientPointData.unitConversions.amh.factors['ng/mL'];
    const group = host.querySelector('[data-patient-concentration="amh"]');
    const reference = group.querySelector('[data-median-point]');
    const sourceLine = host.querySelector(`[data-comparison-sex="${state.sex}"]`);
    const x = Number(reference.getAttribute('cx'));
    let low = 0, high = sourceLine.getTotalLength();
    for (let i = 0; i < 28; i++) {
      const mid = (low + high) / 2;
      if (sourceLine.getPointAtLength(mid).x < x) low = mid; else high = mid;
    }
    const expectedReference = engine.referenceAt(profile, state.patientAgeYears) * factor;
    return { profile: profile.id, expectedReference, reference: Number(group.dataset.referenceValue),
      referenceY: Number(reference.getAttribute('cy')), lineY: sourceLine.getPointAtLength((low + high) / 2).y,
      arrow: group.querySelector('[data-result-overflow]')?.dataset.resultOverflow || null,
      offscale: group.dataset.offscale || null, text: group.textContent };
  });
  await expect(point(page)).toHaveAttribute('data-profile', measured.profile);
  expect(measured.reference).toBeCloseTo(measured.expectedReference, 8);
  expect(measured.offscale).toBeNull();
  expect(measured.arrow).toBeNull();
  await expect(point(page).locator('[data-result-point]')).toHaveCount(1);
  // The point's own source value remains on its source curve at 90 days / 3 months.
  expect(Math.abs(measured.referenceY - measured.lineY)).toBeLessThan(.15);
  return measured;
}

async function apiContext(page, extra = {}) {
  await page.evaluate(extra => window.amhComparisonTestUpdate({
    analyte: 'amh', sex: 'male', ageYears: 90 / 365.25, ageLabel: '90 dni', preterm: 'no',
    sourceStatus: 'ready', identityKey: 'fictional-amh-comparison',
    measurement: { value: 100, unit: 'ng/mL' }, ...extra,
  }), extra);
  await showComparison(page);
}

test('AMH paired backgrounds survive sex, source boundaries and ineligible patient contexts at 1440px', async ({ page }) => {
  await open(page);
  await apiContext(page);
  const initial = await paths(page);
  // Audited 90-day source checkpoints, independently fixed in ng/mL.
  expect((await checkPoint(page, 100)).reference).toBeCloseTo(161.6811363945, 8);
  await apiContext(page, { sex: 'female', measurement: { value: 2, unit: 'ng/mL' } });
  expect((await checkPoint(page, 2)).reference).toBeCloseTo(2.3535164053, 8);
  await expect.poll(() => paths(page)).toEqual(initial);
  for (const extra of [
    { measurement: null }, { preterm: 'yes' }, { preterm: 'unknown' },
    { measurement: { value: 100, unit: 'ng/mL', operator: '<' } },
    { measurement: { value: 100, unit: 'IU/L' } },
    { contraindicated: true }, { specimen: 'plasma' }, { assayMethodId: 'roche' },
    { ageYears: 6 / 365.25 }, { ageYears: null },
    { ageYears: .99, ageUpperYears: 1.01 },
    { ageYears: 1 }, { ageYears: 1, sex: 'female' }, { ageYears: 3 },
  ]) {
    await apiContext(page, extra);
    await expect(point(page)).toHaveCount(0);
    await expect.poll(() => paths(page)).toEqual(initial);
    expect(await lines(page).evaluateAll(nodes => nodes.every(node => node.getTotalLength() > 100))).toBe(true);
  }
  // The male source starts at 7 days, slightly before the shared background.
  // Point eligibility is retained; it must not be tightened to 7.305 days.
  await apiContext(page, { ageYears: 7 / 365.25 });
  await expect(point(page)).toHaveAttribute('data-profile', 'busch2022-male-amh');
  await expect.poll(() => paths(page)).toEqual(initial);
  await apiContext(page, { ageYears: 7 / 365.25, sex: 'female' });
  await expect(point(page)).toHaveCount(0);
  await apiContext(page, { ageYears: .02, sex: 'female' });
  await expect(point(page)).toHaveAttribute('data-profile', 'ljubicic2022-female-amh');
  await expect.poll(() => paths(page)).toEqual(initial);
  await expect(chart(page).locator('[data-profile^="wang"]')).toHaveCount(0);
});
