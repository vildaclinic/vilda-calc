import { test } from '@playwright/test';
import { scenariuszZapiszIZamknij } from '../support/docpro-zapisz-i-zamknij.mjs';

// P-DOCPRO-ZAPISZ-ZAMKNIJ (docs/clinical/ALGORITHMS.md): ten sam scenariusz na telefonie.
test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });
test.setTimeout(180_000);

test('DocPro na telefonie: „Zapisz i zamknij” zaraz po wpisie pomiaru zapisuje wizytę raz i zamyka kartę', async ({ page }) => {
  await scenariuszZapiszIZamknij(page, { wariant: 'natychmiast' });
});

test('DocPro na telefonie: „Zapisz i zamknij” zaraz po wpisie pomiaru w trakcie obliczenia po odtworzeniu zapisuje wizytę raz i zamyka kartę', async ({ page }) => {
  await scenariuszZapiszIZamknij(page, { wariant: 'odtworzenie' });
});
