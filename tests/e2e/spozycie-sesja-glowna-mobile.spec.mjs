import { test } from '@playwright/test';
import { przejscieDoDocProZarazPoWpisie, zapisSesjiPrzedKoncemObliczenia } from '../support/spozycie-sesja-glowna.mjs';

// P-SPOZYCIE-SESJA (docs/clinical/ALGORITHMS.md): te same scenariusze na telefonie.
test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });
test.setTimeout(180_000);

test('telefon: przejście do DocPro zaraz po wpisie pomiaru — sesja główna ma historię spożycia Startu', async ({ page }) => {
  await przejscieDoDocProZarazPoWpisie(page);
});

test('telefon: widoczny Start — sesja zapisana przed końcem obliczenia spożycia dostaje jego wynik', async ({ page }) => {
  await zapisSesjiPrzedKoncemObliczenia(page);
});
