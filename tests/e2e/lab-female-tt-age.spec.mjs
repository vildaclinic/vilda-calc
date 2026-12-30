import { expect, test } from '../support/test-czas.mjs';
import { quickSelect, closePatientEditor } from '../support/lab-puberty-quick.mjs';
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
} from '../support/female-tt-age.mjs';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.setTimeout(150_000);

for (const width of [1440, 390, 320]) test(`female TT uses the existing form and independent Mayo RI at ${width}px`, async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await prepare(page, { width });
  await expectMedian(page);
  await expect(page.locator('#labResultBig .lab-result-big-value')).toHaveText('0,65');
  await expect(patientPoint(page)).toHaveCount(1);
  await expect(sources(page)).not.toHaveAttribute('open');
  await expect(card(page).locator('input, select, textarea')).toHaveCount(0);
  await expect(page.locator('#labPatientOverride')).toBeHidden();
  await expect(page.locator('#labPubertyRefineStage')).toBeHidden();
  await expect(page.locator('#labHormoneLifespan')).toBeHidden();
  const laboratory = await laboratoryFacts(page);
  expect(laboratory).toMatchObject({ status: 'within', bounds: {
    lower: null, censoredLower: { operator: '<', value: 0.24269 }, upper: { operator: '<=', value: 2.60025 },
  }, provenance: { profileId: 'mayo-ttst-female' } });
  expect(Number(await patientPoint(page).getAttribute('cy'))).toBeLessThan(Number(await sourcePoint(page).getAttribute('cy')));
  await expect(card(page)).not.toContainText(/w zakresie normy|powyżej mediany|poniżej mediany|\bSDS\s*[:=]|\bMoM\b/i);
  const shared = await page.evaluate(() => window.VildaPersistence.readShared());
  await expectFits(page);
  await host(page).screenshot({ path: test.info().outputPath(`female-tt-age-${width}-closed.png`) });

  await sources(page).locator(':scope > summary').click();
  await expect(sources(page)).toHaveAttribute('open', '');
  await expect(sources(page)).toContainText(/LC-MS\/MS/);
  await expect(sources(page)).toContainText(/PCHIP/);
  await expect(sources(page)).toContainText(/0[,.]02/);
  await expect(sources(page)).not.toContainText(/N\s*[=:]?\s*920/);
  await expectFits(page);
  expect(await laboratoryFacts(page)).toEqual(laboratory);
  expect(await page.evaluate(() => window.VildaPersistence.readShared())).toEqual(shared);
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expectMedian(page);
  await expect(sources(page)).toHaveAttribute('open', '');

  const expand = card(page).getByRole('button', { name: /Powiększ|Pełny ekran/i });
  await expand.click();
  await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(true);
  await expectMedian(page);
  await page.keyboard.press('Escape');
  await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(false);
  await expectMedian(page);
  expect(errors).toEqual([]);
});

test('female TT does not retain another person, sex, pending source or locked context', async ({ page }) => {
  const first = await prepare(page, { vault: true, width: 320 });
  await expectMedian(page);
  const second = await loadPatient(page, { age: 15 });
  await expect(page.locator('#labValue')).toHaveValue('');
  await choose(page);
  await expectMedian(page, .7399787024590178);
  expect((await runtimeState(page)).context.identityKey).toBe(second);
  await page.evaluate(id => document.dispatchEvent(new CustomEvent('vilda:patient-loaded', {
    detail: { patientId: id, source: 'save' },
  })), first);
  // The source's existing identity guard may withhold the entire current
  // context after a stale event. It must never lend the former person's P50.
  await expectNoMedian(page, { hidden: true });
  await page.evaluate(id => document.dispatchEvent(new CustomEvent('vilda:patient-loaded', {
    detail: { patientId: id, source: 'pick' },
  })), second);
  await expect.poll(() => page.evaluate(id => window.VildaPubertySource.kontekstPacjenta(id).status, second)).toBe('ready');
  await choose(page);
  await expectMedian(page, .7399787024590178);
  expect((await runtimeState(page)).context.identityKey).toBe(second);
  await quickSelect(page, 'Sex', 'M');
  await closePatientEditor(page);
  await expectNoMedian(page, { hidden: true });
  await quickSelect(page, 'Sex', 'F');
  await closePatientEditor(page);
  await expectMedian(page, .7399787024590178);
  await choose(page, '2', 'IU/L', 'IU/L', 'lh');
  await expectNoMedian(page, { hidden: true });
  await expect(page.locator('#labHormoneLifespan')).toBeVisible();
  await choose(page);
  await expectMedian(page, .7399787024590178);
  await page.evaluate(() => {
    sessionStorage.setItem('vildaCurrentPatientId', 'fictional-unresolved-female-tt');
    window._vildaCurrentPatientId = 'fictional-unresolved-female-tt';
    document.dispatchEvent(new CustomEvent('vilda:patient-loaded', { detail: { patientId: 'fictional-unresolved-female-tt' } }));
  });
  await expectNoMedian(page, { hidden: true });
  await loadPatient(page, { age: 12 });
  await choose(page);
  await expectMedian(page);
  await page.evaluate(() => window.VildaVault.lock());
  await expectNoMedian(page, { hidden: true });
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expectNoMedian(page, { hidden: true });
});

test('female TT preserves existing GnRHa exclusions and stored laboratory results', async ({ page }) => {
  const id = await prepare(page, { vault: true });
  await expectMedian(page);
  await page.locator('#labPinResultBtn').click();
  await expect(page.locator('#labPinOverlay')).not.toContainText('Madsen');
  await page.locator('#labPinSave').click();
  await expect(page.locator('#labPinOverlay')).toHaveCount(0);
  const notes = await page.evaluate(id => window.VildaVault.listPatientNotesForPatient(id), id);
  expect(notes).toHaveLength(1);
  const saved = notes[0];
  expect(saved.labResult).toMatchObject({ testKey: 'testosterone_total', valueNum: .65, unit: 'nmol/L' });
  expect(saved.labResult.hormoneReference).toBeUndefined();
  expect(JSON.stringify(saved.labResult)).not.toMatch(/femaleTtAge|female-tt-age|madsen/i);
  await setQuickAge(page, 15, 0);
  await expectMedian(page, .7399787024590178);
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
  const assessment = await page.evaluate(() => window.VildaLabPubertyRuntime.getAssessment().evaluation);
  expect(assessment.input.treatment.gnrha).toBe('yes');
  expect((assessment.referencePreview || assessment.biochemical).byAge.status).toBe('unavailable');
  await expect(page.locator('#labResultBig .lab-result-big-value')).toHaveText('0,65');
});
