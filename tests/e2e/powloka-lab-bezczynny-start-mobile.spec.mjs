import { expect, test } from '@playwright/test';
import { createFictionalVault, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';

test.use({ serviceWorkers: 'block' });

test('bezczynny Start przygotowuje tylko Lab i menu otwiera tę samą ramkę', async ({ page, context, baseURL }) => {
  await context.route(url => /^https?:$/.test(url.protocol) && url.origin !== new URL(baseURL).origin, route => route.abort());
  const { frame: start } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
  for (const owner of [page, start]) {
    const odmowa = owner.locator('#consent-decline');
    if (await odmowa.isVisible()) await odmowa.click();
  }
  await expect(start.locator('#vhomeGabinetStart [data-entry="office"]')).toBeVisible();
  const labPane = page.locator('iframe.app-pane[title="Jednostki laboratoryjne"]');
  await expect(labPane).toHaveCount(1, { timeout: 15_000 });
  await expect(labPane).toBeHidden();
  await expect(page.locator('iframe.app-pane')).toHaveCount(2);
  await expect(page).toHaveURL(/#\/start$/);
  const lab = await shellFrame(page, 'Jednostki laboratoryjne');
  await useSavedFixturePlan(lab);
  const previous = await labPane.evaluateHandle(e => e.contentDocument);

  const menu = await visibleChromeMenu(page);
  await menu.locator('a[href="przelicznik-jednostek.html"]').first().click();

  await expect(page).toHaveURL(/#\/lab$/);
  await expect(labPane).toBeVisible();
  await expect(lab.locator('#labSubstance')).toBeVisible();
  expect(await labPane.evaluate((e, original) => e.contentDocument === original, previous)).toBe(true);
  await previous.dispose();
});
