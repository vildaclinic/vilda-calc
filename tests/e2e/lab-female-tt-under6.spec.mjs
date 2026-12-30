import { expect, test } from '../support/test-czas.mjs';
import { kliknij } from '../support/uklad-czekanie.mjs';
import { quickSelect, closePatientEditor } from '../support/lab-puberty-quick.mjs';
import {
  host,
  card,
  median,
  sources,
  curve,
  patientPoint,
  sourcePoint,
  overflowPoint,
  runtimeState,
  prepare,
  choose,
  loadPatient,
  expectNoMedian,
  laboratoryFacts,
  expectFits
} from '../support/female-tt-age.mjs';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.setTimeout(150_000);

const alert = page => card(page).locator('[data-female-tt-age="alert"]');
const ratio = page => card(page).locator('[data-female-tt-age="alert-ratio"]');
const groups = page => card(page).locator('[data-female-tt-age-group]');

async function expectGroup(page, value = .086675) {
  await expect(card(page)).toBeVisible();
  await expect(card(page)).toHaveAttribute('data-render-mode', 'age-groups');
  await expect(card(page)).toHaveAttribute('data-source-id', /kushnir/i);
  await expect.poll(async () => Number(await median(page).getAttribute('data-source-value'))).toBeCloseTo(value, 11);
  await expect(median(page)).toHaveAttribute('data-source-unit', 'nmol/L');
  await expect(groups(page)).toHaveCount(6);
  await expect(curve(page)).toHaveCount(0);
  await expect(sourcePoint(page)).toHaveCount(1);
  await expect(card(page)).toContainText(/Mediana grupy wieku/);
  await expect(card(page)).toContainText(/Kushnir/);
}

async function groupGeometry(page) {
  return card(page).locator('[data-female-tt-age="chart"]').evaluate(svg => ({
    viewBox: svg.getAttribute('viewBox'),
    axis: [...svg.querySelectorAll('[data-female-tt-age-axis="y"]')].map(node => node.getAttribute('data-source-axis-value')),
    groups: [...svg.querySelectorAll('[data-female-tt-age-group]')].map(node => ({
      cx: Number(node.getAttribute('cx')), cy: Number(node.getAttribute('cy')),
    })),
  }));
}

for (const width of [1440, 390, 320]) test(`female TT under6 uses group medians and a separate Mayo warning at ${width}px`, async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await prepare(page, { width, age: 3, months: 1 });
  await page.locator('#labValue').fill('0,30');
  await expectGroup(page);
  await expect(median(page)).toHaveText(/≈\s*0,09 nmol\/L/);
  await expect(page.locator('#labResultBig .lab-result-big-value')).toHaveText('0,30');
  await expect(alert(page)).toBeHidden();
  await expect(patientPoint(page)).toHaveCount(1);
  await expect(card(page).locator('input, select, textarea')).toHaveCount(0);
  await expect(page.locator('#labPubertyRefineStage')).toBeHidden();
  await expect(page.locator('#labHormoneLifespan')).toBeHidden();
  expect(await laboratoryFacts(page)).toMatchObject({ status: 'within', bounds: {
    lower: null, censoredLower: { operator: '<', value: .24269 }, upper: { operator: '<=', value: .6934 },
  } });
  const original = await groupGeometry(page);
  expect(original.axis).toContain('0.8');
  const shared = await page.evaluate(() => window.VildaPersistence.readShared());
  await sources(page).locator(':scope > summary').click();
  await expect(sources(page)).toContainText(/LC-MS\/MS/);
  await expect(sources(page)).toContainText(/rycin|odczyt/i);
  await expect(sources(page)).toContainText(/LOQ/);
  await expect(sources(page)).not.toContainText(/13 rocznych węzłów|PCHIP/);
  await sources(page).locator(':scope > summary').click();

  await page.locator('#labValue').fill('1,50');
  await expectGroup(page);
  await expect(alert(page)).toBeVisible();
  await expect(alert(page)).toContainText('Powyżej zakresu referencyjnego');
  await expect(alert(page).locator('[data-female-tt-age="alert-value"]')).toHaveText('1,50');
  await expect(alert(page).locator('[data-female-tt-age="alert-reference"]')).toContainText('0,69');
  await expect(ratio(page)).toHaveText('≈2,16 × górna granica');
  await expect(overflowPoint(page)).toHaveCount(1);
  await expect(patientPoint(page)).toHaveCount(0);
  await expect(card(page).locator('[data-female-tt-age="chart"]')).toContainText('ponad skalą wykresu');
  expect(await groupGeometry(page)).toEqual(original);
  expect((await laboratoryFacts(page)).status).toBe('above');
  expect(await page.evaluate(() => window.VildaPersistence.readShared())).toEqual(shared);
  await expectFits(page);
  await host(page).screenshot({ path: test.info().outputPath(`female-tt-under6-high-${width}.png`) });

  await card(page).getByRole('button', { name: /Powiększ|Pełny ekran/i }).click();
  await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(true);
  await expectGroup(page);
  await expect(alert(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(false);
  await expectGroup(page);
  await expectFits(page);
  expect(errors).toEqual([]);
});

test('female TT under6 clears another patient, known treatment and historical context without rewriting a saved result', async ({ page }) => {
  const first = await prepare(page, { vault: true, width: 320, age: 3, months: 1 });
  await page.locator('#labValue').fill('1,50');
  await expectGroup(page);
  await expect(alert(page)).toBeVisible();
  await page.locator('#labPinResultBtn').click();
  await expect(page.locator('#labPinOverlay')).not.toContainText('Kushnir');
  await page.locator('#labPinSave').click();
  await expect(page.locator('#labPinOverlay')).toHaveCount(0);
  const notes = await page.evaluate(id => window.VildaVault.listPatientNotesForPatient(id), first);
  expect(notes).toHaveLength(1);
  const saved = notes[0];
  expect(saved.labResult).toMatchObject({ testKey: 'testosterone_total', valueNum: 1.5, unit: 'nmol/L' });
  expect(JSON.stringify(saved.labResult)).not.toMatch(/kushnir|femaleTtAge|female-tt-under6/i);
  await sources(page).locator(':scope > summary').click();
  await kliknij(card(page).getByRole('button', { name: /Powiększ|Pełny ekran/i }));
  await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(true);
  const second = await loadPatient(page, { age: 4, months: 0 });
  await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(false);
  await expect(page.locator('#labValue')).toHaveValue('');
  await choose(page, '0,30');
  await expectGroup(page, .10401);
  expect((await runtimeState(page)).context.identityKey).toBe(second);
  await expect(alert(page)).toBeHidden();
  await expect(sources(page)).not.toHaveAttribute('open');
  expect((await page.evaluate(id => window.VildaVault.getPatientNote(id), saved.id)).labResult).toEqual(saved.labResult);
  await quickSelect(page, 'Sex', 'M');
  await closePatientEditor(page);
  await expectNoMedian(page, { hidden: true });
  await quickSelect(page, 'Sex', 'F');
  await closePatientEditor(page);
  await expectGroup(page, .10401);
  const base = (await runtimeState(page)).context;
  await page.evaluate(context => window.VildaFemaleTTAgeRuntime.update(context), {
    ...base, contextBasis: 'sample-date', sampleDateISO: '2020-01-02',
  });
  await expectNoMedian(page, { hidden: true });
  await loadPatient(page, { age: 3, months: 1, gnrhaStatus: 'w-trakcie' });
  await choose(page, '1,50');
  await expectNoMedian(page);
  await expect(alert(page)).toBeHidden();
  expect((await laboratoryFacts(page)).status).toBe('unavailable');
});
