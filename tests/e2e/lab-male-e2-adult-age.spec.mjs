import { expect, test } from '../support/test-czas.mjs';
import {
  ADULT_P50_55,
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
  setQuickSex,
  loadPatient,
  expectAdultMedian,
  expectNoMedian,
  laboratoryFacts,
  expectFits
} from '../support/male-e2-adult-age.mjs';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.setTimeout(150_000);

for (const width of [1440, 390, 320]) test(`adult male E2 reuses current form and independent Tietz RI at ${width}px`, async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await prepare(page, { width });
  await expectAdultMedian(page);
  await expect(median(page)).toContainText(/≈\s*88\s*pmol\/L/);
  await expect(page.locator('#labResultBig .lab-result-big-value')).toHaveText('125');
  await expect(page.locator('#labResultStatus')).toContainText('w zakresie normy');
  await expect(page.locator('#labMeta')).toContainText(/40[\s–—-]+160/);
  await expect(page.locator('#labRangeBlock .lab-range-scale')).toHaveCount(1);
  await expect(patientPoint(page)).toHaveAttribute('data-source-value', '125');
  expect(Number(await patientPoint(page).getAttribute('cy'))).toBeLessThan(Number(await sourcePoint(page).getAttribute('cy')));
  expect((await runtimeState(page)).result.knots).toEqual([]);
  expect((await runtimeState(page)).result.curve).toHaveLength(296);
  expect((await runtimeState(page)).result.plot.ageTicks).toEqual([35, 40, 45, 50, 55, 60]);
  await expect(sources(page)).not.toHaveAttribute('open');
  await expect(card(page).locator('input,select,textarea')).toHaveCount(0);
  await expect(page.locator('#labPatientOverride')).toBeHidden();
  await expect(page.locator('#labHormoneLifespan')).toBeHidden();
  await expect(card(page)).not.toContainText(/powyżej mediany|poniżej mediany|\bSDS\s*[:=]|\bMoM\b/i);
  await expect(card(page).locator('[data-male-e2-age="low-source-note"]')).toBeHidden();
  const laboratory = await laboratoryFacts(page);
  const shared = await page.evaluate(() => window.VildaPersistence.readShared());
  await expectFits(page);
  await host(page).screenshot({ path: test.info().outputPath(`adult-e2-${width}-closed.png`) });
  await sources(page).locator(':scope > summary').click();
  await expect(sources(page)).toHaveAttribute('open', '');
  await expect(sources(page)).toContainText(/157/);
  await expect(sources(page)).toContainText(/31[,.]4[\s–—-]+60[,.]9/);
  await expect(sources(page)).toContainText(/TurboFlow|LC-MS\/MS/);
  await expect(sources(page)).toContainText(/rycin|odczyt|graficz|grafik/i);
  await expect(sources(page)).toContainText(/12[,.]1/);
  await expect(sources(page)).not.toContainText(/13 rocznych|BGS2|PCHIP|Suplement LMS/);
  await expectFits(page);
  expect(await laboratoryFacts(page)).toEqual(laboratory);
  expect(await page.evaluate(() => window.VildaPersistence.readShared())).toEqual(shared);
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expectAdultMedian(page);
  await expect(sources(page)).toHaveAttribute('open', '');
  if (width === 1440) {
    await card(page).getByRole('button', { name: /Powiększ|Pełny ekran/i }).click();
    await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(true);
    await expectAdultMedian(page);
    await page.keyboard.press('Escape');
    await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(false);
  }
  expect(errors).toEqual([]);
});

test('adult E2 clears another person, sex, analyte, unresolved source and locked context', async ({ page }) => {
  const first = await prepare(page, { vault: true, width: 320 });
  await expectAdultMedian(page);
  const second = await loadPatient(page, { age: 55, months: '' });
  await expect(page.locator('#labValue')).toHaveValue('');
  await choose(page, '125');
  await expectAdultMedian(page, ADULT_P50_55);
  expect((await runtimeState(page)).context.identityKey).toBe(second);
  await page.evaluate(id => document.dispatchEvent(new CustomEvent('vilda:patient-loaded', {
    detail: { patientId: id, source: 'save' },
  })), first);
  await expectNoMedian(page, { hidden: true });
  await page.evaluate(id => document.dispatchEvent(new CustomEvent('vilda:patient-loaded', {
    detail: { patientId: id, source: 'pick' },
  })), second);
  await expect.poll(() => page.evaluate(id => window.VildaPubertySource.kontekstPacjenta(id).status, second)).toBe('ready');
  await choose(page, '125');
  await expectAdultMedian(page, ADULT_P50_55);
  await setQuickSex(page, 'F');
  await expectNoMedian(page, { hidden: true });
  await setQuickSex(page, 'M');
  await expectAdultMedian(page, ADULT_P50_55);
  await choose(page, '2', 'IU/L', 'IU/L', 'lh');
  await expectNoMedian(page, { hidden: true });
  await expect(page.locator('#labHormoneLifespan')).toBeVisible();
  await choose(page, '125');
  await expectAdultMedian(page, ADULT_P50_55);
  await page.evaluate(() => {
    sessionStorage.setItem('vildaCurrentPatientId', 'fictional-unresolved-adult-e2');
    window._vildaCurrentPatientId = 'fictional-unresolved-adult-e2';
    document.dispatchEvent(new CustomEvent('vilda:patient-loaded', { detail: { patientId: 'fictional-unresolved-adult-e2' } }));
  });
  await expectNoMedian(page, { hidden: true });
  await loadPatient(page, { age: 40 });
  await choose(page, '125');
  await expectAdultMedian(page);
  await page.evaluate(() => window.VildaVault.lock());
  await expectNoMedian(page, { hidden: true });
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expectNoMedian(page, { hidden: true });
});

test('adult E2 preserves independent saved laboratory results and reads current known GnRHa', async ({ page }) => {
  const id = await prepare(page, { vault: true });
  await expectAdultMedian(page);
  await page.locator('#labPinResultBtn').click();
  await expect(page.locator('#labPinOverlay')).not.toContainText('Frederiksen');
  await page.locator('#labPinSave').click();
  await expect(page.locator('#labPinOverlay')).toHaveCount(0);
  const notes = await page.evaluate(id => window.VildaVault.listPatientNotesForPatient(id), id);
  expect(notes).toHaveLength(1);
  const saved = notes[0];
  expect(saved.labResult).toMatchObject({ testKey: 'estradiol', valueNum: 125, unit: 'pmol/L',
    range: { status: 'recorded', classification: 'within', range: { low: 40, high: 160 } } });
  expect(saved.labResult.hormoneReference).toBeUndefined();
  expect(JSON.stringify(saved.labResult)).not.toMatch(/maleE2|male-e2|frederiksen|madsen/i);
  await setQuickAge(page, 55, '');
  await expectAdultMedian(page, ADULT_P50_55);
  expect((await page.evaluate(id => window.VildaVault.getPatientNote(id), saved.id)).labResult).toEqual(saved.labResult);
  const savedChip = page.locator(`#labHistoryStrip button.lab-strip-chip[data-note-id="${saved.id}"]`);
  await savedChip.click();
  await expect(page.locator('#labHistoryStrip')).not.toContainText('Frederiksen');
  // LAB-HISTORIA 6.39: szczegóły wpisu (także źródła zakresu) są w podpowiedzi chipu.
  await expect(savedChip).not.toHaveAttribute('title', /frederiksen|madsen/i);
  expect((await page.evaluate(id => window.VildaVault.getPatientNote(id), saved.id)).labResult).toEqual(saved.labResult);
  await loadPatient(page, { age: 40, gnrhaStatus: 'w-trakcie' });
  await choose(page, '125');
  await expectNoMedian(page);
  expect((await runtimeState(page)).context.contraindicated).toBe(true);
  expect((await runtimeState(page)).result).toMatchObject({ status: 'unavailable', reason: 'contraindicated' });
  await expect(page.locator('#labResultBig .lab-result-big-value')).toHaveText('125');
});

