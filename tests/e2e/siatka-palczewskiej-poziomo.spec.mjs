import { withPreviousHomeRelease } from '../support/home-rollout-server.mjs';
import { readyForPatient } from '../support/centile-live-fixture.mjs';
import { zapisanaWizytaSiatki, otworzZapisanaWizyte, ustawieniaSiatki, otworzWyborSiatki, pdfSiatki } from '../support/gabinet-siatki-pdf.mjs';
import { expect, test } from '@playwright/test';
import { czekajNaGenerator, czekajNaOdblokowanie, orientacja, otworzStrone, palczewskaPro, pdfZKafla, wygenerujPdf } from '../support/siatka-poziomo.mjs';

// P-PAL-POZIOM (decyzja właściciela 2026-10-16): siatka Palczewskiej 1–18 lat do PDF na jednej
// stronie A4 w poziomie (wzrost po lewej, waga po prawej, wspólny nagłówek i jedna stopka).
// Domyślnie zostają 2 strony w pionie; siatki do publikacji zawsze w pionie. Dane FIKCYJNE.
test.use({ serviceWorkers: 'block' });

const poprzednieWydanie = test.extend({ baseURL: withPreviousHomeRelease });

test.describe('siatka Palczewskiej 1–18 lat — układ PDF', () => {
  poprzednieWydanie('Cofnięcie wydania — domyślnie: przełącznik widoczny, zaznaczone 2 strony, PDF ma 2 strony A4 w pionie', async ({ page }) => {
    test.setTimeout(120_000);
    await otworzStrone(page);
    await palczewskaPro(page);
    await expect(page.locator('#palPdfLayoutPicker')).toBeVisible();
    await expect(page.locator('#palPdfLayoutPortrait')).toBeChecked();
    const strony = await wygenerujPdf(page);
    expect(strony.map(orientacja)).toEqual(['pion', 'pion']);
  });

  poprzednieWydanie('Cofnięcie wydania — wybór „1 strona A4 · poziom” zapisuje się i daje jedną stronę 297 × 210 mm', async ({ page }) => {
    test.setTimeout(120_000);
    await otworzStrone(page);
    await palczewskaPro(page);
    await page.locator('label:has(#palPdfLayoutLandscape)').click();
    await expect(page.locator('#palPdfLayoutLandscape')).toBeChecked();
    expect(await page.evaluate(() => window.VildaPersistence.readPreferenceRaw('PAL_PDF_LAYOUT', null))).toBe('landscape');
    const strony = await wygenerujPdf(page);
    expect(strony.map(orientacja)).toEqual(['poziom']);

    // Po przeładowaniu wybór zostaje.
    await page.reload({ waitUntil: 'load' });
    await czekajNaOdblokowanie(page);
    await czekajNaGenerator(page);
    await palczewskaPro(page);
    await expect(page.locator('#palPdfLayoutLandscape')).toBeChecked();
  });

  poprzednieWydanie('Cofnięcie wydania — pomiary sprzed 1. i po 3. roku życia: strona 0–3 lata w pionie, siatka 1–18 lat w poziomie', async ({ page }) => {
    test.setTimeout(120_000);
    await otworzStrone(page);
    await palczewskaPro(page);
    await page.locator('label:has(#palPdfLayoutLandscape)').click();
    const strony = await wygenerujPdf(page, () => {
      window.advancedGrowthData = {
        currentAgeMonths: 120, currentHeight: 141, currentWeight: 33,
        measurements: [{ ageMonths: 6, height: 67.5, weight: 7.8 }, { ageMonths: 60, height: 110.8, weight: 18.6 }],
      };
      if (window.getPalczewskaChartPlan(120, window.advancedGrowthData).mode !== 'BOTH_REQUIRED') throw new Error('plan inny niż BOTH_REQUIRED');
      return window.generatePalczewskaCentileCharts();
    });
    expect(strony.map(orientacja)).toEqual(['pion', 'poziom']);
  });

  poprzednieWydanie('Cofnięcie wydania — tryb publikacji: siatki zostają w pionie, a przełącznik znika', async ({ page }) => {
    test.setTimeout(120_000);
    await otworzStrone(page);
    await palczewskaPro(page);
    await page.locator('label:has(#palPdfLayoutLandscape)').click();
    await page.evaluate(() => { window.publicationCharts = true; window.updateCentileButtons(); });
    await expect(page.locator('#palPdfLayoutPicker')).toBeHidden();
    const strony = await wygenerujPdf(page);
    expect(strony.map(orientacja)).toEqual(['pion', 'pion']);
  });

  // Brak wyników PRO (state.supported === false) sprawdza test jednostkowy isToggleRelevant —
  // aplikacja sama przywraca tryb PRO, gdy dostęp jest aktywny, więc w e2e nie da się go wyłączyć wiernie.
  poprzednieWydanie('Cofnięcie wydania — przełącznika nie ma przy OLAF ani przy samej siatce 0–3 lata', async ({ page }) => {
    test.setTimeout(120_000);
    await otworzStrone(page);
    await palczewskaPro(page);
    await expect(page.locator('#palPdfLayoutPicker')).toBeVisible();
    await page.evaluate(() => {
      const olaf = document.getElementById('sourceOlaf');
      olaf.checked = true;
      olaf.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await expect(page.locator('#palPdfLayoutPicker')).toBeHidden();
    await palczewskaPro(page, { lata: 0, miesiace: 8, waga: 8.2, wzrost: 70 });
    expect(await page.evaluate(() => window.getCentileChartState().palPlan.mode)).toBe('INFANT_ONLY');
    await expect(page.locator('#palPdfLayoutPicker')).toBeHidden();
    await palczewskaPro(page);
    await expect(page.locator('#palPdfLayoutPicker')).toBeVisible();
  });

});


test.describe('Gabinet — ustawienia siatek i rzeczywisty plik PDF', () => {
  test.setTimeout(240_000);

  test('wybrany układ poziomy przetrwa F5 i daje jedną stronę A4', async ({ page }) => {
    const id = await zapisanaWizytaSiatki(page);
    const settings = await ustawieniaSiatki(page);
    await settings.getByLabel('Układ PDF', { exact: true }).selectOption('landscape');
    await settings.getByRole('button', { name: 'Zastosuj ustawienia', exact: true }).click();
    expect(await page.evaluate(() => window.VildaPersistence.readPreferenceRaw('PAL_PDF_LAYOUT', null))).toBe('landscape');
    expect(await pdfSiatki(page, 'landscape')).toEqual(['poziom']);
    await page.reload({ waitUntil: 'load' });
    await readyForPatient(page);
    await otworzZapisanaWizyte(page, id);
    await expect((await ustawieniaSiatki(page)).getByLabel('Układ PDF', { exact: true })).toHaveValue('landscape');
  });

  test('historia od 6 do 120 miesięcy daje niemowlęcą stronę w pionie i starszą w poziomie', async ({ page }) => {
    await zapisanaWizytaSiatki(page, { historia: [{ ageMonths: 6, height: 67.5, weight: 7.8 }, { ageMonths: 60, height: 110.8, weight: 18.6 }] });
    expect(await page.evaluate(() => window.getCentileChartState().palPlan.mode)).toBe('BOTH_REQUIRED');
    const charts = await otworzWyborSiatki(page);
    await expect(charts.locator('[data-chart-preset="pal-portrait"]')).toContainText('3 strony A4');
    const poziom = charts.locator('[data-chart-preset="pal-landscape"]');
    await expect(poziom).toContainText('2 strony A4');
    expect((await pdfZKafla(page, poziom)).map(orientacja)).toEqual(['pion', 'poziom']);
    await otworzWyborSiatki(page);
    const olaf = charts.locator('[data-chart-preset="olaf"]');
    await expect(olaf).toContainText('2 strony A4');
    expect((await pdfZKafla(page, olaf)).map(orientacja)).toEqual(['pion', 'pion']);
  });

});
