import { expect, test } from '@playwright/test';
import { EXPECTED_ROWS, civil, openGabinetWithPlans } from '../support/plany-kafel-fixture.mjs';

// P-PLANY-KAFEL (owner decision 2026-12-09): the Gabinet tile lists every open
// plan in two groups. „Do działania” counts what the plan list's filter of the
// same name counts and starts with today, then overdue from the most recent.
// „W toku” follows from the nearest date. Each row shows the plan list's next
// step and a progress ring; the tile scrolls inside and the page does not.
test.use({ serviceWorkers: 'block' });
test.setTimeout(180_000);

const dateLabel = iso => iso.split('-').reverse().join('.');

test('komputer: plany do działania i w toku, następny krok, postęp i pełna lista', async ({ page }) => {
  await page.setViewportSize({ width: 1560, height: 900 });
  const { start, tile } = await openGabinetWithPlans(page);
  const items = tile.locator('.vgs-plan-item');
  await expect(items).toHaveCount(7);
  await expect(tile.locator('.vgs-rem-stat')).toHaveText(['4 do działania', '3 w toku']);
  await expect(tile.locator('.vgs-count')).toBeHidden();
  await expect(tile.locator('.vgs-rem-group')).toHaveText(['Do działania', 'W toku']);
  await expect(tile.locator('.vgs-plan-list').first().locator('.vgs-plan-item')).toHaveCount(4);

  const badges = EXPECTED_ROWS.map(([, badge], index) => badge || dateLabel(civil(index === 5 ? 14 : 45)));
  await expect(items.locator('.vgs-who')).toHaveText(EXPECTED_ROWS.map(row => row[0]));
  await expect(items.locator('.vgs-when')).toHaveText(badges);
  await expect(items.locator('.vgs-plan-next')).toHaveText(EXPECTED_ROWS.map(row => row[2]));
  await expect(items.locator('.vgs-plan-ring-text')).toHaveText(EXPECTED_ROWS.map(row => row[3]));
  expect(await items.locator('.vgs-when').evaluateAll(nodes => nodes.map(node => node.dataset.tone)))
    .toEqual(['today', 'today', 'overdue', 'overdue', 'waiting', 'neutral', 'neutral']);
  await expect(items.nth(3).locator('.vgs-row-title')).toHaveText('Fikcyjny guzek tarczycy');
  // The ring is hidden from a screen reader; the row's label reads the progress.
  await expect(items.nth(3).locator('.vgs-plan-ring')).toHaveAttribute('aria-hidden', 'true');
  await expect(items.nth(3).getByRole('button')).toHaveAccessibleName(/1 z 3 kroków zakończonych/);
  await expect(items.nth(1).locator('.vgs-plan-ring circle')).toHaveCount(1);

  // The list scrolls inside the tile; the Gabinet page does not scroll.
  const scroll = tile.locator('.vgs-rem-scroll');
  expect(await scroll.evaluate(node => node.scrollHeight > node.clientHeight + 1)).toBe(true);
  expect(await start.evaluate(() => document.scrollingElement.scrollHeight - document.scrollingElement.clientHeight)).toBe(0);

  // „Wszystkie plany opieki” opens the plan list; its „Do działania” filter counts the same plans.
  await tile.getByRole('button', { name: 'Wszystkie plany opieki (7)' }).click();
  await expect(page.locator('.vcp-filters button[aria-label="Do działania, liczba planów: 4"]')).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('.vcp-filters button[aria-label="Otwarte, liczba planów: 7"]')).toBeVisible();
});
