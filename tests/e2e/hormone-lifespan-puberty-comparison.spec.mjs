import { expect, test } from '../support/test-czas.mjs';

// Exercise the real component and source data. These checks cover chart state
// and presentation; they do not treat the educational curves as clinical norms.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });

const initialContext = {
  analyte: 'lh', sex: 'male', ageYears: 14, preterm: 'no',
  sourceStatus: 'ready', identityKey: 'fictional-puberty-comparison',
};
const panel = page => page.locator('.vilda-hormone-lifespan');
const chart = page => panel(page).locator('[data-lifespan="chart"]');
const hormone = (page, id) => panel(page).locator(`[data-hormone="${id}"]`);
const view = (page, id) => panel(page).locator(`[data-view="${id}"]`);
const state = page => page.evaluate(() => window.pubertyComparisonChart.getState());

async function openComponent(page, { width = 1360, context = initialContext } = {}) {
  await page.setViewportSize({ width, height: 900 });
  await page.route('**/__test-hormone-puberty-comparison', route => route.fulfill({
    contentType: 'text/html',
    body: `<!doctype html><html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
      <link rel="stylesheet" href="/ios26-v2.css"><link rel="stylesheet" href="/style.css">
      <link rel="stylesheet" href="/vilda_hormone_lifespan.css">
      <style>body{display:block;margin:0}main{width:100%;box-sizing:border-box}</style></head>
      <body><main id="diagram"></main><script src="/vilda_hormone_lifespan_data.js"></script>
      <script src="/vilda_hormone_lifespan_reference.js"></script><script src="/vilda_hormone_lifespan_display.js"></script>
      <script src="/vilda_hormone_lifespan.js"></script></body></html>`,
  }));
  await page.goto('/__test-hormone-puberty-comparison', { waitUntil: 'load' });
  await page.evaluate(context => {
    window.pubertyComparisonChart = window.VildaHormoneLifespan.mount({ host: document.querySelector('#diagram') });
    window.pubertyComparisonChart.update(context);
  }, context);
  await expect(panel(page)).toBeVisible();
}

async function expectComparison(page, id, period) {
  await expect(hormone(page, id)).toHaveAttribute('aria-pressed', 'true');
  await expect(view(page, period)).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => {
    const current = await state(page);
    return { compare: current.compare, compareHormone: current.compareHormone, view: current.view };
  }).toEqual({ compare: true, compareHormone: id, view: period });
  for (const sex of ['female', 'male']) {
    const paths = chart(page).locator(`[data-comparison-sex="${sex}"]`);
    expect(await paths.count()).toBeGreaterThan(0);
    for (const path of await paths.evaluateAll(paths => paths.map(path => path.getAttribute('d')))) {
      expect(path).toMatch(/^M/);
      expect(path).not.toMatch(/NaN|Infinity/);
    }
  }
}

test('comparison follows the visible selection instead of bringing back the calculated hormone', async ({ page }) => {
  for (const period of ['life', 'puberty']) {
    await openComponent(page);
    await view(page, period).click();
    await hormone(page, 'lh').click();
    await hormone(page, 'amh').click();
    expect((await state(page)).selected).toEqual(['amh']);
    await panel(page).locator('.vhl-compare-toggle').click();
    await expectComparison(page, 'amh', 'puberty');
    await expect(chart(page).locator('[data-patient-concentration]')).toHaveCount(0);
    await panel(page).locator('.vhl-compare-toggle').click();
    expect((await state(page)).compare).toBe(false);
    expect((await state(page)).selected).toEqual(['amh']);
    await expect(hormone(page, 'lh')).toHaveAttribute('aria-pressed', 'false');
    await expect(hormone(page, 'amh')).toHaveAttribute('aria-pressed', 'true');
  }
});

const concentration = (page, id) => chart(page).locator(`[data-patient-concentration="${id}"]`);
const measuredContext = (analyte = 'lh', sex = 'female', ageYears = 12, extra = {}) => ({
  ...initialContext, analyte, sex, ageYears,
  measurement: { value: analyte === 'inhibin_b' ? 40 : 2, unit: analyte === 'inhibin_b' ? 'pg/mL' : 'IU/L' },
  ...extra,
});
async function comparisonGeometry(page) {
  return chart(page).evaluate(svg => ({
    viewBox: svg.getAttribute('viewBox'),
    scale: [svg.dataset.comparisonScale, svg.dataset.comparisonMin, svg.dataset.comparisonMax],
    curves: [...svg.querySelectorAll('[data-comparison-curve]')].map(path => ({
      hormone: path.dataset.comparisonCurve, sex: path.dataset.comparisonSex,
      profile: path.dataset.profile, unit: path.dataset.unit,
      d: path.getAttribute('d'), dash: path.getAttribute('stroke-dasharray'),
    })),
    ticks: [...svg.querySelectorAll('[data-year-tick],[data-month-tick],[data-linear-tick]')].map(node => ({
      year: node.dataset.yearTick, month: node.dataset.monthTick, value: node.dataset.linearTick,
      text: node.textContent, x: node.getAttribute('x'), y: node.getAttribute('y'),
    })),
    points: [...svg.querySelectorAll('[data-patient-concentration]')].map(group => ({
      profile: group.dataset.profile, age: group.dataset.age, upper: group.dataset.ageUpper,
      value: group.dataset.value, reference: group.dataset.referenceValue,
      result: group.querySelector('[data-result-point]')?.getAttribute('cy'),
      median: group.querySelector('[data-median-point]')?.getAttribute('cy'),
    })),
  }));
}

test('female age 12 lh from whole life opens the existing puberty comparison at 1440px', async ({ page }, testInfo) => {
  await openComponent(page, { width: 1440, context: measuredContext() });
  await panel(page).locator('.vhl-compare-toggle').click();
  await testInfo.attach('F12-LH-1440', {
    body: await panel(page).screenshot(), contentType: 'image/png',
  });
  await expectComparison(page, 'lh', 'puberty');
  await expect(concentration(page, 'lh')).toHaveCount(1);
  await expect(concentration(page, 'lh')).toHaveAttribute('data-profile', 'madsen2022-female-lh-sex-comparison');
  await expect(concentration(page, 'lh')).toHaveAttribute('data-value', '2');
  await expect(chart(page)).toHaveAttribute('data-comparison-max', '8');
  const automatic = await comparisonGeometry(page);
  // The default chooses the already available view; it neither fits a new
  // curve nor changes the source marker compared with the doctor's choice.
  await view(page, 'life').click();
  await view(page, 'puberty').click();
  await panel(page).locator('.vhl-compare-toggle').click();
  await expectComparison(page, 'lh', 'puberty');
  expect(await comparisonGeometry(page)).toEqual(automatic);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
});

test('unknown age and legacy adult fallback do not invent a comparison source', async ({ page }) => {
  for (const example of [
    { analyte: 'lh', sex: 'female', ageYears: null, period: 'mini' },
    { analyte: 'lh', sex: 'male', ageYears: 44, period: 'mini' },
    { analyte: 'amh', sex: 'male', ageYears: 44, period: 'mini' },
    { analyte: 'amh', sex: 'female', ageYears: 44, period: 'puberty' },
    { analyte: 'inhibin_b', sex: 'female', ageYears: 44, period: 'puberty' },
  ]) {
    const id = example.analyte === 'inhibin_b' ? 'inhb' : example.analyte;
    await openComponent(page, { context: measuredContext(example.analyte, example.sex, example.ageYears, {
      measurement: { value: 2, unit: example.analyte === 'amh' ? 'ng/mL' : example.analyte === 'lh' ? 'IU/L' : 'pg/mL' },
    }) });
    await panel(page).locator('.vhl-compare-toggle').click();
    await expectComparison(page, id, example.period);
    await expect(chart(page).locator('[data-patient-concentration]')).toHaveCount(0);
    await expect(chart(page).locator('[data-comparison-age-marker]')).toHaveCount(0);
  }
});
