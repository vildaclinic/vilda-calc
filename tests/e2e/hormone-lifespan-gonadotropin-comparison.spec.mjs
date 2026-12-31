import { expect, test } from '../support/test-czas.mjs';
import { readFileSync } from 'node:fs';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
const panel = page => page.locator('.vilda-hormone-lifespan');
const chart = page => panel(page).locator('[data-lifespan="chart"]');
const curves = (page, id) => chart(page).locator(`[data-comparison-curve="${id}"]`);
const point = (page, id) => chart(page).locator(`[data-patient-concentration="${id}"]`);
const sourceMedians = JSON.parse(readFileSync(new URL('../fixtures/hormone-lifespan-gonadotropin-source-medians.json', import.meta.url), 'utf8'));
const profileId = (id, sex) => `madsen2022-${sex}-${id}${sex === 'female' ? '-sex-comparison' : ''}`;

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
  await page.waitForFunction(() => window.VildaHormoneLifespanRuntime && window.VildaHormoneLifespanDisplay?.buildGonadotropinComparison);
  const consent = page.locator('#consent-decline');
  if (await consent.isVisible()) await consent.click();
  await page.evaluate(() => {
    window.VildaPersistence.writeShared({ sex: 'M', age: 0, ageMonths: 3 }, { force: true });
    document.dispatchEvent(new CustomEvent('vilda:session-changed'));
  });
  await chooseAnalyte(page, 'lh');
}
async function chooseAnalyte(page, id) {
  await page.locator('#labSubstance').fill(id.toUpperCase());
  await page.locator(`#labSubstanceDropdown [data-id="${id}"]`).click();
  await page.locator('#labUnit').selectOption('IU/L');
}
async function compare(page, id) {
  if (await panel(page).locator('[data-view="puberty"]').getAttribute('aria-pressed') !== 'true')
    await panel(page).locator('[data-view="puberty"]').click();
  if (await panel(page).locator('.vhl-compare-toggle').getAttribute('aria-pressed') !== 'true')
    await panel(page).locator('.vhl-compare-toggle').click();
  if (await panel(page).locator(`[data-hormone="${id}"]`).getAttribute('aria-pressed') !== 'true')
    await panel(page).locator(`[data-hormone="${id}"]`).click();
  await expect(curves(page, id)).toHaveCount(2);
}
async function context(page, id, extra = {}) {
  await page.evaluate(ctx => window.VildaHormoneLifespanRuntime.update(ctx), {
    analyte: id, sex: 'female', ageYears: 13,
    preterm: 'no', sourceStatus: 'ready', identityKey: 'fictional-gonadotropin-comparison',
    measurement: { value: 2, unit: 'IU/L' }, ...extra,
  });
  await compare(page, id);
}
async function paths(page, id) {
  return curves(page, id).evaluateAll(nodes => nodes.map(node => ({ sex: node.dataset.comparisonSex,
    profile: node.dataset.profile, scale: node.dataset.commonScale, unit: node.dataset.unit,
    d: node.getAttribute('d'), dash: node.getAttribute('stroke-dasharray'),
  })).sort((a, b) => a.sex.localeCompare(b.sex)));
}
async function checkPoint(page, id, value) {
  await expect(point(page, id)).toHaveCount(1);
  await expect(point(page, id)).toHaveAttribute('data-value', String(value));
  const measured = await panel(page).evaluate((host, id) => {
    const group = host.querySelector(`[data-patient-concentration="${id}"]`);
    const state = window.VildaHormoneLifespanRuntime.getState();
    const engine = window.VildaHormoneLifespanReference;
    const model = window.VildaHormoneLifespanDisplay.buildGonadotropinComparison(window.VildaHormoneLifespanData, engine, 'puberty', id);
    const profile = model.referenceData.patientPointData.profiles.find(p => p.id === group.dataset.profile);
    const top = Number(group.dataset.plotTop), bottom = Number(group.dataset.plotBottom);
    const result = group.querySelector('[data-result-point]'), median = group.querySelector('[data-median-point]');
    return { sex: state.sex, profile: group.dataset.profile, unit: group.dataset.unit,
      reference: Number(group.dataset.referenceValue), statistic: group.dataset.referenceStatistic,
      source: engine.referenceAt(profile, state.patientAgeYears),
      resultRelative: result ? (bottom - Number(result.getAttribute('cy'))) / (bottom - top) : null,
      referenceRelative: (bottom - Number(median.getAttribute('cy'))) / (bottom - top),
      overflow: group.querySelector('[data-result-overflow]')?.dataset.resultOverflow || null,
    };
  }, id);
  const max = 8;
  expect(measured.profile).toBe(profileId(id, measured.sex));
  expect(measured.statistic).toBe('median');
  expect(measured.unit).toBe('IU/L');
  expect(measured.reference).toBeCloseTo(measured.source, 8);
  expect(measured.referenceRelative).toBeCloseTo(measured.reference / max, 8);
  expect(measured.overflow).toBeNull();
  expect(measured.resultRelative).toBeCloseTo(value / max, 8);
}
test('LH/FSH puberty qualifies only its own source while retaining paired curves at 1440px', async ({ page }) => {
  await open(page);
  for (const id of ['lh', 'fsh']) {
    await context(page, id);
    const initial = await paths(page, id);
    for (const sex of ['male', 'female']) {
      await context(page, id, { sex });
      await checkPoint(page, id, 2);
      await expect.poll(() => paths(page, id)).toEqual(initial);
      for (const ageYears of [6, 16]) {
        await context(page, id, { sex, ageYears });
        await checkPoint(page, id, 2);
        await expect.poll(() => paths(page, id)).toEqual(initial);
      }
      const unavailable = [
        { measurement: null }, { measurement: { value: 2, unit: 'IU/L', operator: '<' } },
        { measurement: { value: 2, unit: 'pg/mL' } }, { specimen: 'plasma' },
        { contraindicated: true }, { assayMethodId: 'unknown-test-method' },
        { ageYears: 5.9999 }, { ageYears: 16.0001 }, { ageYears: 15.9, ageUpperYears: 16.1 },
      ];
      for (const extra of unavailable) {
        await context(page, id, { sex, ...extra });
        await expect(point(page, id)).toHaveCount(0);
        await expect.poll(() => paths(page, id)).toEqual(initial);
      }
      for (const stage of [1, 3, 5]) {
        await context(page, id, { sex, puberty: { kind: sex === 'male' ? 'G' : 'Th', stage } });
        await checkPoint(page, id, 2);
        await expect.poll(() => paths(page, id)).toEqual(initial);
      }
    }
  }
  // The comparison profile stays local. Returning to ordinary life now
  // uses its separate approved age profile, with the same source median.
  expect(await page.evaluate(() => window.VildaHormoneLifespanData.patientPointData.profiles
    .some(profile => profile.id.endsWith('-sex-comparison')))).toBe(false);
  const comparisonMedian = Number(await point(page, 'fsh').getAttribute('data-reference-value'));
  await panel(page).locator('[data-view="life"]').click();
  await expect(chart(page)).not.toHaveAttribute('data-comparison-scale');
  await expect(point(page, 'fsh')).toHaveCount(1);
  await expect(point(page, 'fsh')).toHaveAttribute('data-profile', 'madsen2022-female-fsh-age-6-16');
  await expect(point(page, 'fsh')).toHaveAttribute('data-reference-statistic', 'median');
  await expect(point(page, 'fsh')).toHaveAttribute('data-value', '2');
  const sourceMedian = sourceMedians.puberty.find(row => row.sex === 'female' && row.analyte === 'fsh' && row.ageYears === 13).median;
  expect(comparisonMedian).toBeCloseTo(sourceMedian, 8);
  await expect.poll(async () => Number(await point(page, 'fsh').getAttribute('data-reference-value'))).toBeCloseTo(sourceMedian, 8);
});
