import { test } from '../support/test-czas.mjs';
import { scenariuszKartyZMenu } from '../support/karta-z-menu.mjs';

// P-KARTA-Z-MENU (desktop): karta pacjenta otwarta na Start → menu „Jednostki lab.” → przycisk karty
// pacjenta w menu. Zmierzone przed zmianą (sonda co 100 ms, Chromium 1440×1000): zaślepka „Wczytywanie
// karty pacjenta…” 1,1 s, karta znika 1,8 s, druga zaślepka 2,8 s, treść 3,3 s — dwa odczyty karty.
// Telefon: karta-z-menu-mobile.spec.mjs. Dane wyłącznie FIKCYJNE.
test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });

test('przycisk karty w menu na innym panelu wraca do otwartej karty bez drugiego odczytu wizyty', async ({ page }) => {
  test.setTimeout(180_000);
  await scenariuszKartyZMenu(page, test);
});
