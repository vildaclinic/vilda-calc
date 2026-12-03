import { prepareFictionalPlan } from '../support/fictional-pro-fixture.mjs';
import { expect, test } from '@playwright/test';
import { createFictionalVault } from '../support/centile-live-fixture.mjs';

test.beforeEach(prepareFictionalPlan);

test('odblokowanie PRO włącza Gabinet, a cofnięcie dostępu nie porzuca wpisanych pomiarów', async ({page}) => {
  test.setTimeout(180_000);
  const {ids} = await createFictionalVault(page, {pro:false, waitForAccountReadyBeforeReload:true});
  const html = page.locator('html');
  await expect(html).not.toHaveClass(/vilda-home-workspace/);
  await expect(page.locator('#weight')).toBeVisible();
  const initial = await page.evaluate(() => performance.timeOrigin);
  await page.evaluate(() => {
    window.useFictionalPlan(window.VildaProAccess);
    window.VildaProAccess.setPlan('pro', '2099-12-31T23:59:59.000Z');
  });
  await expect(html).toHaveClass(/vilda-home-workspace/);
  // The account stays unlocked while another document renews its proof.
  await page.evaluate(() => {
    const access = window.VildaProAccess;
    access.hasAccess = () => false;
    access.getDisplayState = () => 'unknown';
    document.dispatchEvent(new CustomEvent('vildaProAccessChanged'));
  });
  await expect(page.getByRole('button', {name:'Otwórz kalkulator podstawowy'})).toHaveCount(0);
  await page.evaluate(() => {
    window.useFictionalPlan(window.VildaProAccess);
    document.dispatchEvent(new CustomEvent('vildaProAccessChanged'));
  });
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(initial);
  await page.locator('#vhomeGabinetStart [data-entry="rapid"]').click();
  await page.locator('#age').fill('12');
  await page.locator('#height').fill('150');
  await page.locator('#weight').fill('47');
  await expect.poll(() => page.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().state)).toBe('new_patient');
  await page.evaluate(() => window.VildaProAccess.setPlan('free'));
  const reopen = page.getByRole('button', {name:'Otwórz kalkulator podstawowy', exact:true});
  await expect(reopen).toBeVisible();
  await expect(page.locator('#weight')).toHaveValue('47');
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(initial);
  expect(await page.evaluate(async () => (await window.VildaVault.listPatients()).map(row => row.patientId).sort())).toEqual(Object.values(ids).sort());
});
