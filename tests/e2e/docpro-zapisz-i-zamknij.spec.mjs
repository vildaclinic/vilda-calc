import { test } from '@playwright/test';
import { scenariuszZapiszIZamknij } from '../support/docpro-zapisz-i-zamknij.mjs';

// P-DOCPRO-ZAPISZ-ZAMKNIJ (docs/clinical/ALGORITHMS.md): „Zapisz i zamknij” z DocPro
// w Gabinecie zamyka kartę za pierwszym razem — bez alertu „Formularz zmienił się”
// i bez drugiej rewizji tej samej wizyty. Komputer.
test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });
test.setTimeout(180_000);

test('DocPro: „Zapisz i zamknij” zaraz po wpisie pomiaru zapisuje wizytę raz i zamyka kartę', async ({ page }) => {
  await scenariuszZapiszIZamknij(page, { wariant: 'natychmiast' });
});

test('DocPro: „Zapisz i zamknij” zaraz po wpisie pomiaru w trakcie obliczenia po odtworzeniu zapisuje wizytę raz i zamyka kartę', async ({ page }) => {
  await scenariuszZapiszIZamknij(page, { wariant: 'odtworzenie' });
});

test('DocPro: „Zapisz i zamknij” po gotowości zapisu na Starcie zapisuje wizytę raz i zamyka kartę', async ({ page }) => {
  await scenariuszZapiszIZamknij(page, { wariant: 'gotowosc' });
});
