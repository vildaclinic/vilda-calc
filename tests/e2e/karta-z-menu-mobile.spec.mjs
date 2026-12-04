import { expect, test } from '../support/test-czas.mjs';
import { scenariuszKartyZMenu } from '../support/karta-z-menu.mjs';

// P-KARTA-Z-MENU na telefonie (projekt mobile-chromium, przycisk karty w szufladzie menu). Zmierzone przed
// zmianą (emulacja iPhone 13, CPU ×4): zaślepka 2,9 s, karta znika 4,7 s, druga zaślepka 9,0 s, treść
// 10,3–10,9 s. Desktop: karta-z-menu.spec.mjs. Dane wyłącznie FIKCYJNE.
test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });

test('telefon: przycisk karty w szufladzie wraca do otwartej karty bez drugiego odczytu wizyty', async ({ page }) => {
  test.setTimeout(240_000);
  await scenariuszKartyZMenu(page, test);
  await expect(page.locator('[data-vilda-chrome-drawer]')).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'bez poziomego przewijania').toBe(true);
});
