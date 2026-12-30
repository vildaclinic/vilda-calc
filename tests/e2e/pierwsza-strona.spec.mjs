import { expect, test } from '@playwright/test';
import { atrapaSynchronizacji } from '../support/atrapa-synchronizacji.mjs';

// P-PIERWSZA-STRONA: zakładki u góry startu oraz dokumenty otwierane bez menu aplikacji.
const start = page => page.locator('.vilda-wejscie-start');
const RAMA = 'body > header, .sidebar, #mobileBottomDock, #consent-banner, .site-footer';

test.beforeEach(async ({ page, context }) => {
  await atrapaSynchronizacji(context, { slotNaSerwerze: false });
  await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
  await expect(start(page)).toBeVisible();
});

async function otworzDokument(page, odnosnik) {
  const [karta] = await Promise.all([page.context().waitForEvent('page'), odnosnik.click()]);
  await expect(karta.locator('.vilda-dokument-pasek')).toBeVisible();
  return karta;
}
const ramaWidoczna = karta => karta.locator(RAMA).evaluateAll(w => w.filter(x => x.getClientRects().length).map(x => x.id || x.className || x.tagName));

test('zakładki u góry: okna Bezpieczeństwo i Pomoc oraz wejście do narzędzi', async ({ page }) => {
  await page.getByRole('button', { name: 'Bezpieczeństwo', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Bezpieczeństwo' })).toContainText('Gdy włączysz synchronizację');
  await page.keyboard.press('Escape');
  await expect(page.locator('.vilda-wejscie-okno')).toHaveCount(0);
  await expect(start(page), 'Escape zamyka tylko okno').toBeVisible();
  await page.getByRole('button', { name: 'Pomoc', exact: true }).click();
  await page.getByRole('button', { name: /^Nie mogę się zalogować/ }).click();
  await expect(start(page)).toHaveCount(0);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Narzędzia kliniczne', exact: true }).click();
  await expect(start(page)).toHaveCount(0);
  await expect(page.getByRole('checkbox')).toHaveCount(1);
});

test('komputer: dokumenty ze stopki bez menu aplikacji, „Wróć" zamyka kartę', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 850 });
  for (const nazwaOdnosnika of ['Regulamin', 'Prywatność', 'Źródła i metodologia', 'Pomoc']) {
    const karta = await otworzDokument(page, page.locator('.vilda-wejscie-stopka').getByRole('link', { name: nazwaOdnosnika, exact: true }));
    await expect(karta.locator('.main-content').first()).toBeVisible();
    expect(await ramaWidoczna(karta), nazwaOdnosnika).toEqual([]);
    const zamkniecie = karta.waitForEvent('close');
    await karta.getByRole('button', { name: 'Wróć', exact: true }).click().catch(() => {});
    await zamkniecie;
  }
});
