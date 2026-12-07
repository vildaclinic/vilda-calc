import { expect, test } from '@playwright/test';
import { createFictionalAccount, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';

test('spokojny Start przygotowuje DocPro po Lab i otwiera tę samą ramkę', async ({ page, context, baseURL }) => {
  await context.route(url => /^https?:$/.test(url.protocol) && url.origin !== new URL(baseURL).origin, route => route.abort());
  const start = await createFictionalAccount(page, { shell: true, waitForAccountReadyBeforeReload: true });
  for (const owner of [page, start]) {
    const decline = owner.locator('#consent-decline');
    if (await decline.isVisible()) await decline.click();
  }
  await expect(start.locator('#vhomeGabinetStart [data-entry="office"]')).toBeVisible();
  const lab = page.locator('iframe.app-pane[title="Jednostki laboratoryjne"]');
  const docpro = page.locator('iframe.app-pane[title="DocPro"]');
  await expect(lab).toHaveCount(1, { timeout: 15_000 });
  await expect(docpro).toHaveCount(0);
  await expect(docpro).toHaveCount(1, { timeout: 20_000 });
  await expect(docpro).toBeHidden();
  await expect(page).toHaveURL(/#\/start$/);

  const frame = await shellFrame(page, 'DocPro');
  await useSavedFixturePlan(frame);
  const original = await docpro.evaluateHandle(el => el.contentDocument);
  const menu = await visibleChromeMenu(page);
  await menu.locator('a[href="docpro.html"]').first().click();
  await expect(page).toHaveURL(/#\/docpro$/);
  await expect(docpro).toBeVisible();
  await expect(frame.locator('#weight')).toBeVisible();
  expect(await docpro.evaluate((el, document) => el.contentDocument === document, original)).toBe(true);
  await original.dispose();
});
