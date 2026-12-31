import { expect, test } from '../support/test-czas.mjs';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
const panel = page => page.locator('.vilda-hormone-lifespan');
const chart = page => panel(page).locator('[data-lifespan="chart"]');
const point = page => panel(page).locator('[data-patient-concentration="amh"]');
const sourceIds = { male: 'busch2022-male-amh', female: 'ljubicic2022-female-amh' };
async function showComparison(page) {
  const state = await page.evaluate(() => window.VildaHormoneLifespanRuntime.getState());
  if (state.view !== 'mini') await panel(page).locator('[data-view="mini"]').click();
  if (!state.compare) await panel(page).locator('.vhl-compare-toggle').click();
  await expect(chart(page).locator('[data-comparison-curve="amh"]')).toHaveCount(2);
}

async function background(page) {
  return chart(page).evaluate(svg => ({
    scale: svg.dataset.comparisonScale, min: svg.dataset.comparisonMin, max: svg.dataset.comparisonMax,
    ticks: [...svg.querySelectorAll('[data-log-tick]')].map(node => node.dataset.logTick),
    curves: [...svg.querySelectorAll('[data-comparison-curve="amh"]')].map(line => ({
      sex: line.dataset.comparisonSex, source: line.dataset.profile, d: line.getAttribute('d'),
      unit: line.dataset.unit, scale: line.dataset.commonScale,
    })),
  }));
}

async function openForm(page) {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.route(url => url.hostname !== '127.0.0.1' && !/^(data|blob):$/.test(url.protocol), route => route.abort());
  await page.addInitScript(() => {
    localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
    const d = new Date();
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    for (const key of ['vilda-reminders-shown-v1', 'vilda-reminders-closed-v1']) localStorage.setItem(key, `${day}|${Date.now()}`);
  });
  await page.goto('/przelicznik-jednostek.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaHormoneLifespanRuntime && window.VildaPersistence);
  const consent = page.locator('#consent-decline');
  if (await consent.isVisible()) await consent.click();
  await page.evaluate(() => {
    window.VildaPersistence.writeShared({ sex: 'F', age: 0, ageMonths: 11 }, { force: true });
    document.dispatchEvent(new CustomEvent('vilda:session-changed'));
    // AMH has no local birth-context field. Supply only the fictional fact of
    // term birth, retaining the production form's age/value/unit adapter.
    const update = window.VildaHormoneLifespanRuntime.update;
    window.VildaHormoneLifespanRuntime.update = ctx => {
      window.amhLastFormContext = { ...ctx, preterm: 'no' };
      return update(window.amhLastFormContext);
    };
  });
  await page.locator('#labSubstance').fill('AMH');
  await page.locator('#labSubstanceDropdown [data-id="amh"]').click();
  await page.locator('#labUnit').selectOption('ng/mL');
  await page.locator('#labValue').fill('2');
  await page.locator('#labPatientToggle').click();
  await page.locator('#labOverrideAge').fill('0');
  await page.locator('#labOverrideAgeMonths').fill('11');
}

test('the real AMH form retains eleven completed months and excludes the first birthday at 1440px', async ({ page }) => {
  test.setTimeout(120_000);
  await openForm(page);
  const originalShared = await page.evaluate(() => window.VildaPersistence.readShared());
  for (const [sex, profile] of [['F', sourceIds.female], ['M', sourceIds.male]]) {
    await page.locator('#labOverrideSex').selectOption(sex);
    await page.locator('#labOverrideAge').fill('0');
    await page.locator('#labOverrideAgeMonths').fill('11');
    await showComparison(page);
    const initial = await background(page);
    await expect(point(page)).toHaveAttribute('data-profile', profile);
    await expect(point(page)).toHaveAttribute('data-age-lower', String(11 / 12));
    await expect(point(page)).toHaveAttribute('data-age-upper', '1');
    expect(await page.evaluate(() => window.amhLastFormContext)).toMatchObject({
      ageYears: 11 / 12, ageUpperYears: 1, ageUpperInclusive: false,
    });
    await page.locator('#labOverrideAgeMonths').fill('0');
    await page.locator('#labOverrideAge').fill('1');
    await expect(point(page)).toHaveCount(0);
    await expect(panel(page).locator('[data-lifespan="insight-text"]')).toContainText('przed 1. urodzinami');
    await expect.poll(() => background(page)).toEqual(initial);
    await page.locator('#labOverrideAge').fill('0');
    await page.locator('#labOverrideAgeMonths').fill('11');
    await expect(point(page)).toHaveAttribute('data-profile', profile);
    await expect.poll(() => background(page)).toEqual(initial);
  }
  await expect(page.locator('#labValue')).toHaveValue('2');
  await expect(page.locator('#labUnit')).toHaveValue('ng/mL');
  expect(await page.evaluate(() => window.VildaPersistence.readShared())).toEqual(originalShared);
  await expect(panel(page).locator('input, select, textarea')).toHaveCount(0);
  await expect(page.locator('#labPubertyConfiguredProfile, #labPubertyEditMethod, #labPubertyMethodSettings')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
});
