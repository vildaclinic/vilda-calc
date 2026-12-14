import { test } from '@playwright/test';
import { przejscieDoDocProZarazPoWpisie, zapisSesjiPrzedKoncemObliczenia } from '../support/spozycie-sesja-glowna.mjs';

// P-SPOZYCIE-SESJA (docs/clinical/ALGORITHMS.md, decyzja właściciela 2026-12-14): sesja główna
// ma aktualną historię spożycia Startu po wpisie pomiaru — przy przejściu do DocPro zaraz po
// wpisie (A) i przy widocznym Starcie, gdy sesję zapisano przed końcem obliczenia (B). Komputer.
test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });
test.setTimeout(180_000);

test('przejście do DocPro zaraz po wpisie pomiaru: sesja główna ma historię spożycia Startu, ukryty Start nic nie zapisuje', async ({ page }) => {
  await przejscieDoDocProZarazPoWpisie(page);
});

test('widoczny Start: sesja zapisana przed końcem obliczenia spożycia dostaje jego wynik', async ({ page }) => {
  await zapisSesjiPrzedKoncemObliczenia(page);
});
