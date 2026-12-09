import { expect, test } from '@playwright/test';
import { EXPECTED_ROWS, openGabinetWithPlans } from '../support/plany-kafel-fixture.mjs';

// P-PLANY-KAFEL (owner decision 2026-12-09): a phone lists the first three plans
// to act on; the rest are in the plan list.
test.use({ serviceWorkers: 'block' });
test.setTimeout(180_000);

test('telefon: trzy plany i wszystkie plany opieki', async ({ page }) => {
  const { tile } = await openGabinetWithPlans(page);
  const visible = tile.locator('.vgs-plan-item').filter({ visible: true });
  await expect(visible).toHaveCount(3);
  await expect(visible.locator('.vgs-who')).toHaveText(EXPECTED_ROWS.slice(0, 3).map(row => row[0]));
  await expect(tile.locator('.vgs-rem-group').filter({ visible: true })).toHaveText(['Do działania']);
  await expect(tile.locator('.vgs-rem-stat')).toHaveText(['4 do działania', '3 w toku']);
  await expect(tile.getByRole('button', { name: 'Wszystkie plany opieki (7)' })).toBeVisible();
  // The list does not scroll inside the tile on a phone.
  await expect(tile.locator('.vgs-rem-scroll')).toHaveCSS('overflow-y', 'visible');
});
