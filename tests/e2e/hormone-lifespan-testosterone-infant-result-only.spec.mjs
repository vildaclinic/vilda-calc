import { expect, test } from '../support/test-czas.mjs';
import { start, mainPatient, waitPatientReady, fits } from '../support/lh-infant-tail.mjs';

// Fictional patients exercise the existing main DOB/perinatal/vault lifecycle.
// The helper's fixed fictional name is only fixture data; all analyte selection,
// actual measurements, assessments and assertions below concern total T.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
const chart = page => page.locator('.vilda-hormone-lifespan');
const point = page => chart(page).locator('[data-patient-concentration="t"]');
const sources = page => chart(page).locator('details.vhl-sources');

async function choose(page, raw = '0.4', unit = 'nmol/L') {
  await page.locator('#labSubstance').fill('Testosteron');
  await page.locator('#labSubstanceDropdown [data-id="testosterone_total"]').click();
  await page.locator('#labUnit').selectOption(unit);
  await page.locator('#labUnitTarget').selectOption(unit);
  await page.locator('#labValue').fill(raw);
  await expect(chart(page)).toBeVisible();
}

async function geometry(page) {
  const geometry = await page.waitForFunction(() => {
    const line = document.querySelector('.vilda-hormone-lifespan svg [data-stable-reference-line="t"]');
    if (!line?.ownerSVGElement) return false;
    return { d: line.getAttribute('d'), viewBox: line.ownerSVGElement.getAttribute('viewBox'),
      divisor: line.getAttribute('data-divisor'), ceiling: line.getAttribute('data-ceiling') };
  });
  return geometry.jsonValue();
}

async function expectResultOnly(page, value, unit = 'nmol/L') {
  await expect(point(page)).toHaveCount(1);
  await expect(point(page)).toHaveAttribute('data-result-only', 'true');
  await expect(point(page)).toHaveAttribute('data-label-unit', unit);
  await expect.poll(async () => Number(await point(page).getAttribute('data-value'))).toBeCloseTo(value, 12);
  for (const attribute of ['data-median', 'data-profile', 'data-reference-value', 'data-reference-statistic', 'data-ratio']) {
    expect(await point(page).getAttribute(attribute), attribute).toBeNull();
  }
  await expect(point(page).locator('line')).toHaveCount(0);
  await expect(chart(page).locator('[data-median-point], [data-dot-label="median"]')).toHaveCount(0);
  await expect(chart(page).locator('[data-lifespan="scale-note"]')).not.toContainText(/≈|rycin|niespójn|mediana/i);
  const position = await point(page).evaluate(group => {
    const dot = group.querySelector('[data-result-point]');
    return { value: Number(group.dataset.value), scale: Number(group.dataset.divisor) * Number(group.dataset.ceiling),
      top: Number(group.dataset.plotTop), bottom: Number(group.dataset.plotBottom),
      y: dot ? Number(dot.getAttribute('cy')) : null, overflow: Boolean(group.querySelector('[data-result-overflow="above"]')) };
  });
  expect(position.scale).toBeCloseTo(22.563939080105158, 11);
  if (value > position.scale) {
    expect(position.overflow).toBe(true);
    expect(position.y).toBeNull();
  } else {
    expect(position.overflow).toBe(false);
    expect(position.y).toBeCloseTo(position.bottom - value / position.scale * (position.bottom - position.top), 8);
  }
}

for (const width of [1440, 320]) test(`late-infant TT uses the main DOB and only the actual result on fixed life/mini curves at ${width}px`, async ({ page }, testInfo) => {
  test.setTimeout(300_000);
  await start(page, { width });
  await mainPatient(page);
  await choose(page, '');
  const life = await geometry(page);
  await expect(sources(page)).not.toHaveAttribute('open');
  await page.locator('#labValue').fill('0.4');
  await expectResultOnly(page, .4);
  await expect(point(page)).toHaveAttribute('data-age-lower', String(299 / 365.25));
  await expect(point(page)).toHaveAttribute('data-age-upper', String(301 / 365.25));
  const assessment = await page.evaluate(() => window.VildaLabPubertyRuntime.getAssessment({ testKey: 'testosterone_total', raw: '0.4', unit: 'nmol/L' }));
  const range = await page.locator('#labPubertyAssessment').textContent();
  expect(JSON.stringify(assessment)).not.toMatch(/infant-tt-result-only|male-testosterone-infant-result-only/);
  expect(await geometry(page)).toEqual(life);
  await expect(chart(page).locator('input, select, textarea')).toHaveCount(0);

  for (const raw of ['0', '1000', '<0.1', '<LOD', '0.4']) {
    await page.locator('#labValue').fill(raw);
    if (raw.startsWith('<')) await expect(point(page)).toHaveCount(0);
    else await expectResultOnly(page, Number(raw));
    expect(await geometry(page)).toEqual(life);
  }
  await page.locator('#labUnit').selectOption('ng/dL');
  await page.locator('#labValue').fill('10');
  await expectResultOnly(page, .3467, 'ng/dL');
  await expect(point(page).locator('[data-dot-label="result"]')).toContainText('10 ng/dL');
  expect(await geometry(page)).toEqual(life);
  await page.locator('#labUnit').selectOption('nmol/L');
  await page.locator('#labValue').fill('0.4');
  await chart(page).locator('[data-view="mini"]').click();
  await expectResultOnly(page, .4);
  const mini = await geometry(page);
  await page.locator('#labValue').fill('');
  await expect(point(page)).toHaveCount(0);
  expect(await geometry(page)).toEqual(mini);
  await page.locator('#labValue').fill('0.4');
  await expectResultOnly(page, .4);
  expect(await geometry(page)).toEqual(mini);
  await chart(page).locator('.vhl-expand').click();
  await expect(page.locator('dialog.vhl-fullscreen-dialog')).toBeVisible();
  await expectResultOnly(page, .4);
  await fits(page);
  await chart(page).screenshot({ path: testInfo.outputPath(`tt-infant-result-only-mini-${width}.png`) });
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog.vhl-fullscreen-dialog')).toHaveCount(0);
  expect(await geometry(page)).toEqual(mini);
  await chart(page).locator('[data-view="life"]').click();
  expect(await geometry(page)).toEqual(life);
  await expect(page.locator('#labPubertyAssessment')).toHaveText(range);
  expect(await page.evaluate(() => window.VildaLabPubertyRuntime.getAssessment({ testKey: 'testosterone_total', raw: '0.4', unit: 'nmol/L' }))).toEqual(assessment);
});

for (const input of [{ days: 300, ga: 35 }, { days: 300, ga: 40, gnrhaStatus: 'w-trakcie' }]) {
  test(`main TT context ${JSON.stringify(input)} does not gain an ineligible infant point`, async ({ page }) => {
    await start(page);
    await mainPatient(page, input);
    await choose(page);
    await expect(point(page)).toHaveCount(0);
  });
}

test('pinning infant TT keeps the independent laboratory assessment frozen and vault lock clears the chart result', async ({ page }) => {
  await start(page);
  const id = await mainPatient(page);
  await choose(page, '10', 'ng/dL');
  await expectResultOnly(page, .3467, 'ng/dL');
  const live = await page.evaluate(() => window.VildaLabPubertyRuntime.getAssessment({ testKey: 'testosterone_total', raw: '10', unit: 'ng/dL' }));
  await waitPatientReady(page, id, 'before-TT-pin', { requireName: true });
  await page.locator('#labPinResultBtn').click();
  await page.locator('#labPinSave').click();
  await expect(page.locator('#labPinOverlay')).toHaveCount(0);
  const saved = await page.evaluate(async id => (await window.VildaVault.listPatientNotesForPatient(id))[0], id);
  expect(saved.labResult).toMatchObject({ valueNum: 10, unit: 'ng/dL' });
  expect(saved.labResult.assessment.status).toBe('recorded');
  expect(saved.labResult.assessment.evaluation).toEqual(live.evaluation);
  expect(JSON.stringify(saved.labResult.assessment)).not.toMatch(/infant-tt-result-only|male-testosterone-infant-result-only/);
  await page.evaluate(id => window.VildaAuthUI.showPatientCard(id), id);
  await page.locator('.vilda-patient-tab[data-tab="lab"]').click();
  const row = page.locator(`.vilda-lab-hist-result-row[data-note-id="${saved.id}"]`);
  await expect(row).toBeVisible();
  await row.click();
  await page.locator('.vilda-lab-hist-result-details').getByRole('button', { name: 'Edytuj wpis', exact: true }).click();
  const historical = page.locator('.vilda-saved-lab-assessment .vilda-lab-assessment');
  await expect(historical).toHaveAttribute('data-assessment-status', 'recorded');
  expect((await page.evaluate(id => window.VildaVault.getPatientNote(id), saved.id)).labResult.assessment).toEqual(saved.labResult.assessment);
  await expect(historical.locator('[data-median-point], [data-patient-concentration]')).toHaveCount(0);
  await page.evaluate(() => window.VildaVault.lock());
  await expect(point(page)).toHaveCount(0);
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(point(page)).toHaveCount(0);
});
