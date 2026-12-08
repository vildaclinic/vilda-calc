import { test } from '@playwright/test';
import { blockForeignOrigins, reloadShellStart } from '../support/start-bez-formularza.mjs';

// P-START-BEZ-FORMULARZA (docs/clinical/ALGORITHMS.md): ten sam scenariusz w powłoce telefonu.
test.use({ serviceWorkers: 'block' });
test.setTimeout(180_000);
test.beforeEach(async ({ context, baseURL }) => { await blockForeignOrigins(context, baseURL); });

test('telefon: przeładowanie app.html#/start nie maluje pierwotnego formularza przed ekranem Start', async ({ page }) => {
  await reloadShellStart(page);
});
