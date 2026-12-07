import { navigateAsFictionalAccount } from '../support/unlock-fictional-account.mjs';
import { expect, test } from '@playwright/test';
import { fixturePreferences, readyForPatient } from '../support/centile-live-fixture.mjs';
import { prepareGabinet as prepare, choosePatient, showRestoredAnalysis } from '../support/gabinet-patient-fixture.mjs';

// P-GABINET-PODSUMOWANIE: w Gabinecie karta „Zmiana od poprzedniej wizyty” nie zabiera
// „Podsumowania” z karty Podsumowanie / Siatka centylowa. Przy nowej wizycie dawna karta
// „Porównanie z poprzednim pomiarem” budowała się w tle, CSS ją chował, a Podsumowanie
// przenosiło do niej swoje wiersze i znikało. Dane FIKCYJNE.
test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });
test.setTimeout(180_000);

async function seedTwoVisits(frame) {
  return frame.evaluate(async () => {
    const patientId = crypto.randomUUID();
    for (const [day, age, height, weight] of [['2024-03-12', 10, 137.5, 30.4], ['2025-03-12', 11, 143, 28.9]]) {
      await window.VildaVault.savePatient({
        version: 1,
        name: 'Klara Fikcyjna',
        user: { firstName: 'Klara', lastName: 'Fikcyjna', sex: 'F', dobISO: '2014-03-12',
          age, ageMonths: 0, measuredAtISO: day, height, weight },
        visit: window.VildaVisitContext.create({ patientId, clinicalDateISO: day }),
        zscore: { resultsMode: true, dataSource: 'OLAF' },
      }, { patientId, dedup: false });
    }
    return patientId;
  });
}

async function expectSummaryBesideComparison(frame) {
  const comparison = frame.locator('#vhomeVisitComparison');
  const summary = frame.locator('#currentSummaryCard');
  const tabs = summary.getByRole('tablist', { name: 'Widok wyników pacjenta', exact: true });
  await expect(comparison.locator('[data-comparison-metric="weight"]')).toBeVisible();
  await expect(comparison).toContainText('12.03.2025');
  await expect(summary).toBeVisible();
  await expect(tabs.getByRole('tab')).toHaveText(['Podsumowanie', 'Siatka centylowa']);
  await expect(tabs.getByRole('tab', { name: 'Podsumowanie', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(frame.locator('#currentSummaryContent')).toBeVisible();
  await expect(frame.locator('#currentSummaryContent')).toContainText('Waga: 33,4 kg');
  await expect(frame.locator('#currentSummaryContent')).toContainText('Wzrost: 148,5 cm');
  await expect(summary).toHaveAttribute('data-comparison-visible', 'false');
  await expect(frame.locator('html')).not.toHaveClass(/vilda-summary-comparison-reserved/);
  // The former comparison card stays hidden and holds none of the summary rows.
  await expect(frame.locator('#prevSummaryWrap')).toBeHidden();
  await expect(frame.locator('#porownaniePozostale .current-summary-row')).toHaveCount(0);
  expect(await frame.evaluate(() => window.__vildaLinieDoTabeli)).toBeNull();
}

test('nowa wizyta z pomiarami zachowuje Podsumowanie obok karty „Zmiana od poprzedniej wizyty”', async ({ page }) => {
  const { frame } = await prepare(page);
  await seedTwoVisits(frame);
  await choosePatient(frame, 'Klara');
  const header = frame.locator('#vhomeGabinetHeader');
  const analysis = header.getByRole('tab', { name: 'Analiza', exact: true });
  const summary = frame.locator('#currentSummaryCard');
  await analysis.click();
  await expect(frame.locator('#vhomeVisitComparison')).toBeVisible();
  await expect(summary.getByRole('tab', { name: 'Podsumowanie', exact: true })).toBeVisible();

  await header.getByRole('button', { name: 'Nowa wizyta', exact: true }).click();
  await expect(header.getByRole('button', { name: 'Zakończ wizytę', exact: true })).toBeVisible();
  await analysis.click();
  await frame.locator('#height').fill('148.5');
  await frame.locator('#weight').fill('33.4');
  await frame.locator('#weight').blur();
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await expectSummaryBesideComparison(frame);
  }

  await page.setViewportSize({ width: 1440, height: 900 });
  await summary.getByRole('tab', { name: 'Siatka centylowa', exact: true }).click();
  await expect(frame.locator('#vildaSummaryChartPanel')).toBeVisible();
  await expect(frame.locator('#vildaSummaryChartPanel #vildaCentileLiveMount')).toHaveCount(1);
  await expect(frame.locator('#currentSummaryContent')).toBeHidden();
  await summary.getByRole('tab', { name: 'Podsumowanie', exact: true }).click();
  await expect(frame.locator('#currentSummaryContent')).toContainText('Waga: 33,4 kg');
});

test('po F5 w trakcie nowej wizyty Podsumowanie zostaje obok porównania', async ({ page }) => {
  await fixturePreferences(page);
  await page.goto('/index.html');
  await page.waitForFunction(() => window.VildaVault);
  await page.evaluate(() => window.VildaVault.createUser('Gabinet#E2e!29', { label: 'Fikcyjne konto', iterations: 10000 }));
  await navigateAsFictionalAccount(page, 'Gabinet#E2e!29', () => page.reload());
  await readyForPatient(page);
  const patientId = await seedTwoVisits(page);
  await choosePatient(page, 'Klara');
  const header = page.locator('#vhomeGabinetHeader');
  const state = () => page.evaluate(id => window.VildaHomeEncounter.state(id), patientId);
  await header.getByRole('button', { name: 'Nowa wizyta', exact: true }).click();
  await expect.poll(state, { timeout: 30_000 }).toMatchObject({ mode: 'new', busy: false });
  await header.getByRole('tab', { name: 'Analiza', exact: true }).click();
  await page.locator('#height').fill('148.5');
  await page.locator('#weight').fill('33.4');
  await page.locator('#weight').blur();
  await expectSummaryBesideComparison(page);

  await navigateAsFictionalAccount(page, 'Gabinet#E2e!29', () => page.reload());
  await readyForPatient(page);
  await expect.poll(state, { timeout: 30_000 }).toMatchObject({ mode: 'new', busy: false });
  await showRestoredAnalysis(page);
  await expect(page.locator('#weight')).toHaveValue('33.4');
  await expectSummaryBesideComparison(page);
});
