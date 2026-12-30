// P-OTYLOSC-WPISY-WIDOK: „Popraw”, „Usuń”, „Edytuj w DocPro →”, wzrost, źródło i cały komentarz wpisu są po dotknięciu wiersza.
import { expect } from '@playwright/test';

/** Otwiera wiersz wpisu tak jak lekarz (jeżeli nie jest otwarty) i zwraca jego szczegóły. Karta może się w tym czasie przerysować. */
export async function rozwin(wiersz) {
  const guzik = wiersz.locator('.vdo-rozwin');
  await expect(async () => {
    if (await guzik.getAttribute('aria-expanded', { timeout: 5_000 }) !== 'true') await guzik.click({ timeout: 5_000 });
    await expect(guzik).toHaveAttribute('aria-expanded', 'true', { timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
  const szczegoly = wiersz.locator('.vdo-szcz');
  await expect(szczegoly).toBeVisible();
  return szczegoly;
}
