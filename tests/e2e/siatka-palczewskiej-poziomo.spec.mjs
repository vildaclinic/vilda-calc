import { readyForPatient } from '../support/centile-live-fixture.mjs';
import { zapisanaWizytaSiatki, otworzZapisanaWizyte, ustawieniaSiatki, otworzWyborSiatki, pdfSiatki } from '../support/gabinet-siatki-pdf.mjs';
import { expect, test } from '@playwright/test';
import { orientacja, pdfZKafla } from '../support/siatka-poziomo.mjs';

// P-PAL-POZIOM (decyzja właściciela 2026-10-16): siatka Palczewskiej 1–18 lat do PDF na jednej
// stronie A4 w poziomie (wzrost po lewej, waga po prawej, wspólny nagłówek i jedna stopka).
// Domyślnie zostają 2 strony w pionie; siatki do publikacji zawsze w pionie. Dane FIKCYJNE.
test.use({ serviceWorkers: 'block' });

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
