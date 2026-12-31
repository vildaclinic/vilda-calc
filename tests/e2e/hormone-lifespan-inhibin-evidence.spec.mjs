import assert from 'node:assert/strict';
import { expect, test } from '../support/test-czas.mjs';
import { quickFill, quickSelect, closePatientEditor } from '../support/lab-puberty-quick.mjs';

// Fictional people enter through production persistence and the actual form.
// Chart context is never replaced by a testing API.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
const panel = page => page.locator('.vilda-hormone-lifespan');
const observations = page => panel(page).locator('[data-lifespan="observations"]');
const seniorDot = page => observations(page).locator('[data-senior-result]');

async function open(page, patient, value = '129') {
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' || /^(data|blob):$/.test(url.protocol) ? route.continue() : route.abort();
  });
  await page.addInitScript(() => {
    localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
    const date = new Date();
    const iso = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    localStorage.setItem('vilda-reminders-shown-v1', `${iso}|${Date.now()}`);
    localStorage.setItem('vilda-reminders-closed-v1', `${iso}|${Date.now()}`);
  });
  await page.goto('/przelicznik-jednostek.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaLabPubertyRuntime && window.VildaHormoneLifespanRuntime && window.VildaHormoneLifespanObservations);
  const consent = page.locator('#consent-decline');
  if (await consent.isVisible()) await consent.click();
  await page.evaluate(data => {
    if (!window.VildaPersistence.writeShared(data, { force: true })) throw new Error('Cannot seed fictional evidence context');
    document.dispatchEvent(new CustomEvent('vilda:session-changed'));
  }, patient);
  await choose(page, 'inhibin_b', 'Inhibina B');
  await page.locator('#labValue').fill(value);
  await expect(panel(page)).toBeVisible();
}

async function choose(page, id, name) {
  await page.locator('#labSubstance').click();
  await page.locator('#labSubstance').fill(name);
  await page.locator(`#labSubstanceDropdown [data-id="${id}"]`).click();
}

async function senior(page) {
  await panel(page).locator('[data-view="life"]').click();
  await panel(page).getByRole('button', { name: 'Wyróżnij etap: Starszy wiek', exact: true }).click();
  await expect(observations(page).locator('[data-inhibin-observation="senior"]')).toBeVisible();
}

async function expectSeniorPoint(page, value, reference) {
  await expect(seniorDot(page)).toHaveCount(1);
  let geometry;
  await expect.poll(async () => {
    geometry = await observations(page).evaluate(host => {
      const result = host.querySelector('[data-senior-result]');
      const mean = result && host.querySelector(`[data-senior-reference="${result.dataset.referenceValue}"]`);
      if (!result || !mean) return null;
      return { value: Number(result.dataset.value), reference: Number(mean.dataset.value),
        x: Number(result.getAttribute('cx')), y: Number(result.getAttribute('cy')),
        rx: Number(mean.getAttribute('cx')), ry: Number(mean.getAttribute('cy')) };
    });
    return geometry?.value === value && geometry?.reference === reference;
  }).toBe(true);
  expect(Object.values(geometry).every(Number.isFinite)).toBe(true);
  expect(geometry.y).toBe(geometry.ry);
  if (value === reference) expect(geometry.x).toBeCloseTo(geometry.rx, 6);
  if (value < reference) expect(geometry.x).toBeLessThan(geometry.rx);
  if (value > reference) expect(geometry.x).toBeGreaterThan(geometry.rx);
}

const patientDot = page => panel(page).locator('[data-patient-concentration="inhb"]');

async function stableGeometry(page) {
  let geometry;
  await expect.poll(async () => {
    // Closing fullscreen schedules an SVG rebuild. Resolve the current path
    // and read its geometry in one DOM task, before a frame can detach it.
    geometry = await panel(page).evaluate(host => {
      const lines = host.querySelectorAll('[data-stable-reference-line="inhb"]');
      const line = lines.length === 1 ? lines[0] : null;
      const svg = line?.ownerSVGElement;
      if (!line?.isConnected || !svg?.isConnected) return null;
      return {
        d: line.getAttribute('d'), divisor: Number(line.dataset.divisor),
        ceiling: Number(line.dataset.ceiling),
        dash: getComputedStyle(line).strokeDasharray,
        viewBox: svg.getAttribute('viewBox')
      };
    });
    return geometry !== null;
  }).toBe(true);
  return geometry;
}

async function expectStableGeometry(page, expected) {
  await expect.poll(() => stableGeometry(page)).toEqual(expected);
  await expect(panel(page).locator('[data-illustrative-bridge="inhb"], [data-schematic-tail="inhb"], [data-reference-line="inhb"]'))
    .toHaveCount(0);
}

async function pointGeometry(page) {
  return patientDot(page).evaluate(group => {
    const point = group.querySelector('[data-result-point]');
    const reference = group.querySelector('[data-median-point]');
    return { y: point ? Number(point.getAttribute('cy')) : null,
      referenceY: Number(reference.getAttribute('cy')) };
  });
}

function expectSmoothPath(d) {
  // Inspect the actual rendered cubics. Adjacent segments must meet at one
  // point and have aligned handles, rather than merely hiding a gap by stroke.
  const commands = [...d.matchAll(/([MC])([^MC]*)/g)].map(match => ({
    command: match[1], points: match[2].trim().split(/[\s,]+/).map(Number)
  }));
  assert.equal(commands[0].command, 'M', 'path starts with a move command');
  assert.equal(commands[0].points.length, 2, 'move command has two coordinates');
  assert.ok(commands.length > 10, 'path has more than ten commands');
  let start = commands[0].points;
  let incoming = null;
  let checkedTangents = 0;
  // These dense synchronous checks need no per-assertion Playwright reporting.
  for (const [index, { command, points }] of commands.slice(1).entries()) {
    const segment = `cubic segment ${index + 1}`;
    assert.equal(command, 'C', `${segment}: cubic command`);
    assert.equal(points.length, 6, `${segment}: six coordinates`);
    assert.ok(points.every(Number.isFinite), `${segment}: finite coordinates`);
    const outgoing = [points[0] - start[0], points[1] - start[1]];
    assert.ok(points[4] >= start[0], `${segment}: time does not reverse (${start[0]} → ${points[4]})`);
    // Dense source nodes can have x rounded to the same 1e-4px on mobile.
    // Permit the remaining subpixel slope, but no visible vertical segment.
    if (points[4] === start[0]) assert.ok(Math.abs(points[5] - start[1]) < .01, `${segment}: no visible vertical segment`);
    if (incoming && Math.hypot(...incoming) > .05 && Math.hypot(...outgoing) > .05) {
      // Four-decimal SVG serialization permits tiny angular rounding errors.
      const cosine = (incoming[0] * outgoing[0] + incoming[1] * outgoing[1]) /
        (Math.hypot(...incoming) * Math.hypot(...outgoing));
      assert.ok(cosine > .999, `${segment}: continuous rendered tangent (${cosine} > .999)`);
      checkedTangents++;
    }
    incoming = [points[4] - points[2], points[5] - points[3]];
    start = points.slice(4);
  }
  assert.ok(checkedTangents > 10, `more than ten rendered tangents checked (${checkedTangents})`);
}

async function normalizedCurveHeights(page, ages) {
  return panel(page).evaluate((host, ages) => {
    const line = host.querySelector('[data-stable-reference-line="inhb"]');
    const svg = line.ownerSVGElement;
    const mini = svg.querySelector('[data-sector="mini"]');
    const puberty = svg.querySelector('[data-sector="puberty"]');
    const stages = window.VildaHormoneLifespanData.maleStages;
    return ages.map(age => {
      const stageIndex = stages.findIndex(stage => age >= stage.min && age <= stage.max);
      const stage = mini ? { min: 0, max: 1 } : puberty ? { min: 8, max: 20 } : stages[stageIndex];
      const sector = mini || puberty || svg.querySelector(`[data-sector="${stageIndex}"]`);
      const x = Number(sector.getAttribute('x')) + Number(sector.getAttribute('width')) *
        (age - stage.min) / (stage.max - stage.min);
      let lo = 0, hi = line.getTotalLength();
      for (let i = 0; i < 36; i++) {
        const mid = (lo + hi) / 2;
        if (line.getPointAtLength(mid).x < x) lo = mid; else hi = mid;
      }
      const y = line.getPointAtLength((lo + hi) / 2).y;
      const height = Number(sector.getAttribute('height'));
      return (Number(sector.getAttribute('y')) + height - y) / height;
    });
  }, ages);
}
const normalizedCurveHeight = async (page, age) => (await normalizedCurveHeights(page, [age]))[0];

test('the population curve does not inherit patient eligibility, while age, birth context and censored values still gate the dot', async ({ page }) => {
  await open(page, { sex: 'M', age: 3, ageMonths: 0 }, '107');
  const original = await stableGeometry(page);
  await expect(patientDot(page)).toHaveAttribute('data-profile', 'kelsey2016-male-inhb');
  await expect(patientDot(page)).toHaveAttribute('data-median', '107');
  const childhood = await pointGeometry(page);
  expect(childhood.y).toBeCloseTo(childhood.referenceY, 6);
  await quickFill(page, 'AgeYears', '0');
  await quickFill(page, 'AgeMonths', '3');
  for (const preterm of ['no', 'yes', 'unknown', 'no']) {
    await quickSelect(page, 'Preterm', preterm);
    await closePatientEditor(page);
    await expectStableGeometry(page, original);
    if (preterm === 'no') await expect(patientDot(page)).toHaveAttribute('data-profile', 'busch2022-male-inhb');
    else await expect(patientDot(page)).toHaveCount(0);
  }
  await quickFill(page, 'AgeYears', '1');
  await quickFill(page, 'AgeMonths', '0');
  await closePatientEditor(page);
  await page.locator('#labValue').fill('223');
  await expectStableGeometry(page, original);
  await expect(patientDot(page)).toHaveAttribute('data-profile', 'kelsey2016-male-inhb');
  await expect(patientDot(page)).toHaveAttribute('data-median', '223');
  // The numeric reference remains the source value even inside an educational
  // transition. The marker must never be projected onto the smoothed curve.
  const boundary = await pointGeometry(page);
  expect(boundary.y).toBeCloseTo(boundary.referenceY, 6);
  await quickFill(page, 'AgeYears', '44');
  await closePatientEditor(page);
  await page.locator('#labValue').fill('88');
  await expectStableGeometry(page, original);
  await expect(patientDot(page)).toHaveAttribute('data-profile', 'borelli2025-male-inhb');
  const infantHeight = await normalizedCurveHeight(page, .25);
  const pubertalHeight = await normalizedCurveHeight(page, 12);
  await panel(page).locator('[data-view="mini"]').click();
  const mini = await stableGeometry(page);
  expectSmoothPath(mini.d);
  expect(mini.divisor).toBe(original.divisor);
  expect(mini.ceiling).toBe(original.ceiling);
  expect(await normalizedCurveHeight(page, .25)).toBeCloseTo(infantHeight, 3);
  await expect(patientDot(page)).toHaveCount(0);
  await expect(observations(page).locator('[data-inhibin-observation="mini"]')).toBeVisible();
  await panel(page).locator('[data-view="puberty"]').click();
  const puberty = await stableGeometry(page);
  expectSmoothPath(puberty.d);
  expect(puberty.divisor).toBe(original.divisor);
  expect(puberty.ceiling).toBe(original.ceiling);
  expect(await normalizedCurveHeight(page, 12)).toBeCloseTo(pubertalHeight, 3);
  await expect(patientDot(page)).toHaveCount(0);
  await panel(page).locator('[data-view="life"]').click();
  await expectStableGeometry(page, original);
  await expect(patientDot(page)).toHaveAttribute('data-value', '88');
  await panel(page).locator('[data-hormone="inhb"]').click();
  await expect(patientDot(page)).toHaveCount(0);
  await panel(page).locator('[data-hormone="inhb"]').click();
  await expectStableGeometry(page, original);
  await expect(patientDot(page)).toHaveAttribute('data-value', '88');
});

test('Crofton highlights an actual G stage but never converts P, female observations or chronological age into G', async ({ page }) => {
  await open(page, { sex: 'M', age: 12, ageMonths: 0 }, '220');
  // One explicit G observation is shared across analytes. The independent P
  // feature cannot replace it or supply a missing gonadal stage.
  await choose(page, 'lh', 'LH');
  await quickSelect(page, 'Kind', 'G');
  await quickSelect(page, 'Stage', '3');
  await closePatientEditor(page);
  await choose(page, 'inhibin_b', 'Inhibina B');
  await page.locator('#labValue').fill('220');
  await panel(page).locator('[data-view="puberty"]').click();
  await expect(observations(page).locator('[data-inhibin-observation="tanner"]')).toBeVisible();
  await expect(observations(page).locator('[data-observation-stage]')).toHaveCount(5);
  await expect(observations(page).locator('[data-observation-stage="3"]')).toHaveAttribute('data-observation-highlight', 'true');
  await expect(observations(page).locator('[data-patient-concentration], [data-senior-result]')).toHaveCount(0);
  await choose(page, 'lh', 'LH');
  await quickSelect(page, 'Kind', 'P');
  await quickSelect(page, 'Stage', '3');
  await closePatientEditor(page);
  await choose(page, 'inhibin_b', 'Inhibina B');
  await page.locator('#labValue').fill('220');
  await panel(page).locator('[data-view="puberty"]').click();
  await expect(observations(page).locator('[data-observation-stage="3"]')).toHaveAttribute('data-observation-highlight', 'true');
  await expect(page.locator('#labPubertyStageSummary')).toContainText('G3 · P3');
  expect((await page.evaluate(() => window.VildaLabPubertyRuntime.getAssessment())).evaluation.input.puberty)
    .toMatchObject({ kind: 'G', stage: 3 });
  await page.locator('#labPubertyRefineStage').click();
  await page.locator('#labPubertySharedEditor .vpa-segments [data-puberty-axis="G"][data-puberty-stage=""]').click();
  await closePatientEditor(page);
  await expect(page.locator('#labPubertyStageSummary')).toHaveText('P3');
  expect((await page.evaluate(() => window.VildaLabPubertyRuntime.getAssessment())).evaluation.input.puberty.stage).toBeNull();
  await expect(observations(page).locator('[data-observation-highlight="true"]')).toHaveCount(0);
  await quickSelect(page, 'Sex', 'F');
  await closePatientEditor(page);
  await expect(observations(page)).toBeHidden();
});

test('senior mean comparison responds to the real age, units, censored result and analyte changes without stale dots', async ({ page }) => {
  await open(page, { sex: 'M', age: 85, ageMonths: 0 }, '129');
  await senior(page);
  await expectSeniorPoint(page, 129, 129);
  for (const value of [0, 64.5, 258]) {
    await page.locator('#labValue').fill(String(value));
    await expectSeniorPoint(page, value, 129);
  }
  await page.locator('#labUnit').selectOption('ng/L');
  await page.locator('#labValue').fill('78');
  await quickFill(page, 'AgeYears', '90');
  await closePatientEditor(page);
  await expectSeniorPoint(page, 78, 78);
  for (const value of ['<78', '']) {
    await page.locator('#labValue').fill(value);
    await expect(seniorDot(page)).toHaveCount(0);
  }
  await page.locator('#labValue').fill('78');
  await expectSeniorPoint(page, 78, 78);
  await quickFill(page, 'AgeYears', '101');
  await closePatientEditor(page);
  await expect(seniorDot(page)).toHaveCount(0);
  await quickFill(page, 'AgeYears', '90');
  await closePatientEditor(page);
  await expectSeniorPoint(page, 78, 78);
  await choose(page, 'fsh', 'FSH');
  await expect(observations(page)).toBeHidden();
  await expect(seniorDot(page)).toHaveCount(0);
});
