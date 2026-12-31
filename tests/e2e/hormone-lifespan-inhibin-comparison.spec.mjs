import { expect, test } from '../support/test-czas.mjs';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
const panel = page => page.locator('.vilda-hormone-lifespan');
const chart = page => panel(page).locator('[data-lifespan="chart"]');
const lines = page => chart(page).locator('[data-comparison-curve="inhb"]');
const point = page => panel(page).locator('[data-patient-concentration="inhb"]');
const profiles = {
  puberty: { male: 'borelli2025-male-inhb', female: 'borelli2025-female-inhb-puberty-comparison' },
};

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
  await page.waitForFunction(() => window.VildaHormoneLifespanRuntime && window.VildaHormoneLifespanDisplay?.buildInhibinComparison);
  const consent = page.locator('#consent-decline');
  if (await consent.isVisible()) await consent.click();
  await page.evaluate(() => {
    window.VildaPersistence.writeShared({ sex: 'F', age: 14, ageMonths: 0 }, { force: true });
    document.dispatchEvent(new CustomEvent('vilda:session-changed'));
  });
  await page.locator('#labSubstance').fill('Inhibina B');
  await page.locator('#labSubstanceDropdown [data-id="inhibin_b"]').click();
  await page.locator('#labUnit').selectOption('pg/mL');
}

async function compare(page, period) {
  if (await panel(page).locator(`[data-view="${period}"]`).getAttribute('aria-pressed') !== 'true')
    await panel(page).locator(`[data-view="${period}"]`).click();
  if (await panel(page).locator('.vhl-compare-toggle').getAttribute('aria-pressed') !== 'true')
    await panel(page).locator('.vhl-compare-toggle').click();
  if (await panel(page).locator('[data-hormone="inhb"]').getAttribute('aria-pressed') !== 'true')
    await panel(page).locator('[data-hormone="inhb"]').click();
  await expect(lines(page)).toHaveCount(2);
}

async function context(page, period, extra = {}) {
  await page.evaluate(extra => window.VildaHormoneLifespanRuntime.update({
    analyte: 'inhibin_b', sex: 'male', ageYears: 14,
    preterm: 'no', sourceStatus: 'ready', identityKey: 'fictional-inhibin-comparison',
    measurement: { value: 160, unit: 'pg/mL' }, ...extra,
  }), extra);
  await compare(page, period);
}

async function paths(page) {
  return lines(page).evaluateAll(nodes => nodes.map(node => ({ sex: node.dataset.comparisonSex,
    profile: node.dataset.profile, scale: node.dataset.commonScale, unit: node.dataset.unit,
    d: node.getAttribute('d'), dash: node.getAttribute('stroke-dasharray'),
  })).sort((a, b) => a.sex.localeCompare(b.sex)));
}

async function checkPoint(page, expectedValue, period, expectedReference) {
  let measured;
  await expect.poll(async () => {
    // Query from a stable ancestor: resize/fullscreen can replace a resolved path.
    measured = await panel(page).evaluate((host, period) => {
      const group = host.querySelector('[data-patient-concentration="inhb"]');
      if (!group?.ownerSVGElement) return null;
      const state = window.VildaHormoneLifespanRuntime.getState();
      const engine = window.VildaHormoneLifespanReference;
      const model = window.VildaHormoneLifespanDisplay.buildInhibinComparison(window.VildaHormoneLifespanData, engine, period);
      const profile = model.referenceData.patientPointData.profiles.find(p => p.id === group.dataset.profile);
      const result = group.querySelector('[data-result-point]'), ref = group.querySelector('[data-median-point]');
      const top = Number(group.dataset.plotTop), bottom = Number(group.dataset.plotBottom);
      return { sex: state.sex, profile: group.dataset.profile, value: Number(group.dataset.value),
        reference: Number(group.dataset.referenceValue), sourceReference: engine.referenceAt(profile, state.patientAgeYears),
        unit: group.dataset.unit, resultRelative: result ? (bottom - Number(result.getAttribute('cy'))) / (bottom - top) : null,
        referenceRelative: (bottom - Number(ref.getAttribute('cy'))) / (bottom - top),
        arrow: group.querySelector('[data-result-overflow]')?.dataset.resultOverflow || null,
      };
    }, period);
    return measured?.value;
  }).toBe(expectedValue);
  expect(measured.profile).toBe(profiles[period][measured.sex]);
  expect(measured.unit).toBe('pg/mL');
  expect(measured.reference).toBeCloseTo(measured.sourceReference, 8);
  if (expectedReference != null) expect(measured.reference).toBeCloseTo(expectedReference, 8);
  expect(measured.referenceRelative).toBeCloseTo(measured.reference / 400, 8);
  expect(measured.arrow).toBeNull();
  expect(measured.resultRelative).toBeCloseTo(expectedValue / 400, 8);
  return measured;
}

test('inhibin B puberty comparison scopes the female age profile and preserves Tanner independence at 1440px', async ({ page }) => {
  await open(page);
  await context(page, 'puberty', { sex: 'female', measurement: { value: 40, unit: 'pg/mL' } });
  await checkPoint(page, 40, 'puberty', 46);
  const initial = await paths(page);
  const sourceBefore = await page.evaluate(() => JSON.stringify(window.VildaHormoneLifespanData.patientPointData));
  for (const [sex, ageYears, reference] of [['male', 8, 71], ['male', 20, 186], ['female', 8, 14], ['female', 20, 34]]) {
    await context(page, 'puberty', { sex, ageYears });
    await checkPoint(page, 160, 'puberty', reference);
    await expect.poll(() => paths(page)).toEqual(initial);
  }
  for (const sex of ['male', 'female']) for (const stage of [1, 3, 5]) {
    await context(page, 'puberty', { sex, puberty: { kind: sex === 'male' ? 'G' : 'Th', stage } });
    await checkPoint(page, 160, 'puberty', sex === 'male' ? 178 : 46);
    await expect.poll(() => paths(page)).toEqual(initial);
  }
  for (const extra of [
    { ageYears: 7.9999 }, { ageYears: 20.0001 }, { ageYears: 19.9, ageUpperYears: 20.1 },
    { specimen: 'plasma' }, { assayMethodId: 'oxford-bio-innovation-inhibin-b' },
    { contraindicated: true }, { measurement: { value: 40, unit: 'pg/mL', operator: '>' } },
  ]) {
    await context(page, 'puberty', { sex: 'female', ...extra });
    await expect(point(page)).toHaveCount(0);
    await expect.poll(() => paths(page)).toEqual(initial);
  }
  // Oxford qualifies the boy independently even though it does not qualify
  // the female source; her population curve must remain on the fixed axis.
  await context(page, 'puberty', { assayMethodId: 'oxford-bio-innovation-inhibin-b' });
  await checkPoint(page, 160, 'puberty', 178);
  await expect.poll(() => paths(page)).toEqual(initial);
  await context(page, 'puberty', { ageYears: 20, ageUpperYears: 20 + 1 / 12, ageUpperInclusive: false });
  await expect(point(page)).toHaveCount(0);
  await expect.poll(() => paths(page)).toEqual(initial);
  await context(page, 'puberty', { sex: 'female', ageYears: 19.9, ageUpperYears: 20, ageUpperInclusive: false });
  await checkPoint(page, 160, 'puberty');
  const sourceMedian = await point(page).getAttribute('data-reference-value');
  await panel(page).locator('[data-view="life"]').click();
  await expect(point(page)).toHaveAttribute('data-profile', 'borelli2025-female-inhb-age-5p6-47p75');
  await expect(point(page)).toHaveAttribute('data-value', '160');
  await expect(point(page)).toHaveAttribute('data-reference-value', sourceMedian);
  await expect(point(page)).toHaveAttribute('data-divisor', '52.474');
  await expect(point(page).locator('[data-result-overflow="above"]')).toHaveCount(1);
  await expect(chart(page).locator('[data-linear-tick]')).toHaveCount(0);
  expect(await page.evaluate(() => JSON.stringify(window.VildaHormoneLifespanData.patientPointData))).toBe(sourceBefore);
  expect(await page.evaluate(() => {
    const result = window.VildaHormoneLifespanReference.evaluate(window.VildaHormoneLifespanData, {
    analyte: 'inhibin_b', sex: 'female', ageYears: 14, measurement: { value: 40, unit: 'pg/mL' },
    });
    return { status: result.status, profile: result.profile?.id, value: result.value, reference: result.referenceValue };
  })).toEqual({ status: 'ready', profile: 'borelli2025-female-inhb-age-5p6-47p75', value: 40, reference: 46 });
});
