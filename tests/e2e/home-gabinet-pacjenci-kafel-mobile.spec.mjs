import { expect, test } from '@playwright/test';
import { createFictionalVault, fictionalPatient } from '../support/centile-live-fixture.mjs';

// P-PACJENCI-KAFEL (owner decision 2026-12-09, variant A): on a phone the three
// most recent patients are full-width rows, one under another, with the name on
// one line and the age and the day of the last save on the right. No initials and
// no sideways strip.
function named(firstName, lastName, sex, age) {
  const record = fictionalPatient({ firstName, sex, age });
  record.name = record.advanced.name = record.advanced.data.name = `${lastName} ${firstName}`;
  record.user.lastName = lastName;
  return record;
}

test.use({ serviceWorkers: 'block' });
test.setTimeout(180_000);

test('telefon: trzech ostatnio przyjętych w wierszach pod sobą, bez paska przewijanego w bok', async ({ page }) => {
  await page.route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort());
  const { frame: start } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true }, {
    a: named('Antoni', 'Fikcyjny', 'M', 13), b: named('Bożena', 'Bardzo-Długonazwiskowa-Fikcyjna', 'F', 12),
    c: named('Celina', 'Fikcyjna', 'F', 9), d: named('Damian', 'Fikcyjny', 'M', 15),
    e: named('Ewa', 'Fikcyjna', 'F', 7), f: named('Filip', 'Fikcyjny', 'M', 11),
  });
  await start.locator('#vhomeGabinetStart [data-entry="office"]').click();
  const host = start.locator('#vhomeGabinetStart');
  const list = host.locator('.vgs-recent ul');
  const cards = list.locator('li button.vgs-recent-row');
  await expect(cards).toHaveCount(6, { timeout: 30_000 });
  const shown = cards.filter({ visible: true });
  await expect(shown).toHaveCount(3);
  await expect(host.locator('.vgs-recent .vgs-avatar, .vgs-recent-avatar')).toHaveCount(0);

  const layout = await list.evaluate(ul => {
    const rows = [...ul.querySelectorAll('li button.vgs-recent-row')].filter(node => node.getClientRects().length);
    const box = node => node.getBoundingClientRect();
    return {
      list: { left: box(ul).left, right: box(ul).right, scrollWidth: ul.scrollWidth, clientWidth: ul.clientWidth },
      rows: rows.map(row => {
        const name = row.querySelector('.vgs-recent-name'), meta = row.querySelector('.vgs-recent-meta');
        return {
          left: box(row).left, right: box(row).right, top: box(row).top, bottom: box(row).bottom, height: box(row).height,
          nameHeight: box(name).height, lineHeight: parseFloat(getComputedStyle(name).lineHeight),
          nameRight: box(name).right, metaLeft: box(meta).left, metaRight: box(meta).right,
          age: meta.firstChild?.nodeType === 3 ? meta.firstChild.data : '', day: meta.querySelector('time').textContent,
        };
      }),
    };
  });
  expect(layout.list.scrollWidth).toBeLessThanOrEqual(layout.list.clientWidth);
  for (const [index, row] of layout.rows.entries()) {
    // Full width of the list, one under another.
    expect(Math.abs(row.left - layout.list.left)).toBeLessThanOrEqual(1);
    expect(Math.abs(row.right - layout.list.right)).toBeLessThanOrEqual(1);
    if (index) expect(row.top).toBeGreaterThanOrEqual(layout.rows[index - 1].bottom);
    expect(row.height).toBeGreaterThanOrEqual(44);
    // The name keeps one line; the age and the day sit to its right.
    expect(row.nameHeight).toBeLessThanOrEqual(row.lineHeight + 1);
    expect(row.metaLeft).toBeGreaterThanOrEqual(row.nameRight);
    expect(row.metaRight).toBeLessThanOrEqual(row.right);
    expect(row.age).toMatch(/^\d+ (rok|lata|lat)( \d+ mies\.)?$/);
    expect(row.day).toBe('dziś');
  }
  // A long name is cut with an ellipsis on the row; the full name is in its title.
  const long = cards.filter({ hasText: 'Bardzo-Długonazwiskowa' });
  if (await long.isVisible()) await expect(long).toHaveAttribute('title', 'Bardzo-Długonazwiskowa-Fikcyjna Bożena');
  expect(await start.evaluate(() => document.scrollingElement.scrollWidth - document.scrollingElement.clientWidth)).toBeLessThanOrEqual(0);
});
