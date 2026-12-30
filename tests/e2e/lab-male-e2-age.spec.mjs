import { expect, test } from '../support/test-czas.mjs';
import {
  host,
  card,
  median,
  sources,
  curve,
  patientPoint,
  sourcePoint,
  runtimeState,
  prepare,
  choose,
  setQuickAge,
  loadPatient,
  expectMedian,
  expectNoMedian,
  laboratoryFacts,
  expectFits
} from '../support/male-e2-age.mjs';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.setTimeout(150_000);

for (const width of [1440, 390, 320]) test(`male E2 reuses the existing form and independent laboratory RI at ${width}px`, async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await prepare(page, { width });
  await expectMedian(page);
  await expect(page.locator('#labResultBig .lab-result-big-value')).toHaveText('20');
  await expect(page.locator('#labResultBig .lab-result-big-unit')).toHaveText('pmol/L');
  await expect(page.locator('#labResultStatus')).toContainText('w zakresie normy');
  await expect(page.locator('#labRangeBlock .lab-range-scale')).toHaveCount(1);
  await expect(patientPoint(page)).toHaveCount(1);
  await expect(sources(page)).not.toHaveAttribute('open');
  await expect(card(page).locator('input, select, textarea')).toHaveCount(0);
  await expect(page.locator('#labPatientOverride')).toBeHidden();
  await expect(page.locator('#labHormoneLifespan')).toBeHidden();
  expect((await runtimeState(page)).result.knots).toHaveLength(13);
  expect(Number(await patientPoint(page).getAttribute('cy'))).toBeLessThan(Number(await sourcePoint(page).getAttribute('cy')));
  await expect(card(page)).not.toContainText(/w zakresie normy|powyżej mediany|poniżej mediany|\bSDS\s*[:=]|\bMoM\b/i);
  await expect(median(page)).toContainText(/≈\s*6,1\s*pmol\/L/);
  const laboratory = await laboratoryFacts(page);
  const shared = await page.evaluate(() => window.VildaPersistence.readShared());
  await expectFits(page);
  await host(page).screenshot({ path: test.info().outputPath(`male-e2-age-${width}-closed.png`) });

  await sources(page).locator(':scope > summary').click();
  await expect(sources(page)).toHaveAttribute('open', '');
  await expect(sources(page)).toContainText(/LC-MS\/MS/);
  await expect(sources(page)).toContainText(/PCHIP/);
  await expect(sources(page)).toContainText(/0[,.]58/);
  await expect(sources(page)).toContainText(/cenzur|cenzor/i);
  await expectFits(page);
  expect(await laboratoryFacts(page)).toEqual(laboratory);
  expect(await page.evaluate(() => window.VildaPersistence.readShared())).toEqual(shared);
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expectMedian(page);
  await expect(sources(page)).toHaveAttribute('open', '');

  await card(page).getByRole('button', { name: /Powiększ|Pełny ekran/i }).click();
  await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(true);
  await expectMedian(page);
  await page.keyboard.press('Escape');
  await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(false);
  await expectMedian(page);
  expect(errors).toEqual([]);
});

test('male E2 keeps its median out of saved laboratory results and reads known current GnRHa', async ({ page }) => {
  const id = await prepare(page, { vault: true });
  await expectMedian(page);
  await page.locator('#labPinResultBtn').click();
  await expect(page.locator('#labPinOverlay')).not.toContainText('Madsen');
  await page.locator('#labPinSave').click();
  await expect(page.locator('#labPinOverlay')).toHaveCount(0);
  const notes = await page.evaluate(id => window.VildaVault.listPatientNotesForPatient(id), id);
  expect(notes).toHaveLength(1);
  const saved = notes[0];
  expect(saved.labResult).toMatchObject({ testKey: 'estradiol', valueNum: 20, unit: 'pmol/L',
    range: { status: 'recorded', classification: 'within', range: { low: 0, high: 139.69 } } });
  expect(saved.labResult.hormoneReference).toBeUndefined();
  expect(JSON.stringify(saved.labResult)).not.toMatch(/maleE2Age|male-e2-age|madsen/i);
  await setQuickAge(page, 15, 0);
  await expectMedian(page, 37.28518975581513);
  expect((await page.evaluate(id => window.VildaVault.getPatientNote(id), saved.id)).labResult).toEqual(saved.labResult);
  const savedChip = page.locator(`#labHistoryStrip button.lab-strip-chip[data-note-id="${saved.id}"]`);
  await savedChip.click();
  await expect(page.locator('#labHistoryStrip')).not.toContainText('Madsen');
  // LAB-HISTORIA 6.39: szczegóły wpisu (także źródła zakresu) są w podpowiedzi chipu.
  await expect(savedChip).not.toHaveAttribute('title', /Madsen/i);
  expect((await page.evaluate(id => window.VildaVault.getPatientNote(id), saved.id)).labResult).toEqual(saved.labResult);
  await loadPatient(page, { age: 12, gnrhaStatus: 'w-trakcie' });
  await choose(page);
  await expectNoMedian(page);
  expect((await runtimeState(page)).context.contraindicated).toBe(true);
  expect((await runtimeState(page)).result).toMatchObject({ status: 'unavailable', reason: 'contraindicated' });
  await expect(card(page).locator('[data-male-e2-age="empty-text"]')).toContainText('Znany kontekst kliniczny');
  await expect(page.locator('#labResultBig .lab-result-big-value')).toHaveText('20');
});

