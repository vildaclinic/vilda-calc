import { test } from '@playwright/test';
import { createFictionalAccount } from '../support/centile-live-fixture.mjs';
import { blockForeignOrigins, expectNativeFormShown } from '../support/start-bez-formularza.mjs';

// P-START-BEZ-FORMULARZA (docs/clinical/ALGORITHMS.md).
test.use({ serviceWorkers: 'block' });
test.setTimeout(180_000);
test.beforeEach(async ({ context, baseURL }) => { await blockForeignOrigins(context, baseURL); });

test('konto bez PRO po przeładowaniu dostaje kalkulator podstawowy, jak dotąd', async ({ page }) => {
  await createFictionalAccount(page, { pro: false });
  await page.reload({ waitUntil: 'load' });
  await expectNativeFormShown(page);
});

test('gdy moduł Gabinetu się nie wczyta, formularz po zdarzeniu load jest widoczny', async ({ page }) => {
  await createFictionalAccount(page);
  await page.route(url => url.pathname.endsWith('/vilda_home_gabinet.js'), route => route.abort('failed'));
  await page.reload({ waitUntil: 'load' });
  await expectNativeFormShown(page);
});
