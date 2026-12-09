import { expect, test } from '@playwright/test';
import { createFictionalVault, fictionalPatient } from '../support/centile-live-fixture.mjs';

// P-PRZYPOMNIENIA-KAFEL (owner decision 2026-12-09): a phone lists the first
// three reminders, with touch-sized quick actions; the rest are in the
// Reminders dialog. Recent patients keep one row on a phone.
function named(firstName, lastName, sex, age) {
  const record = fictionalPatient({ firstName, sex, age });
  record.name = record.advanced.name = record.advanced.data.name = `${lastName} ${firstName}`;
  record.user.lastName = lastName;
  return record;
}

function civil(offset) {
  const date = new Date(); date.setDate(date.getDate() + offset);
  return date.toLocaleDateString('sv-SE');
}

test.use({ serviceWorkers: 'block' });
test.setTimeout(180_000);

test('telefon: trzy przypomnienia, akcje dotykowe, przełożenie z paskiem Cofnij', async ({ page }) => {
  await page.route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort());
  const { frame: start, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true }, {
    a: named('Antoni', 'Fikcyjny', 'M', 13), b: named('Beata', 'Fikcyjna', 'F', 12), c: named('Celina', 'Fikcyjna', 'F', 9),
    d: named('Damian', 'Fikcyjny', 'M', 15), e: named('Ewa', 'Fikcyjna', 'F', 7), f: named('Filip', 'Fikcyjny', 'M', 11),
  });
  await start.evaluate(async ({ ids, plan }) => {
    for (const [key, date, category, title] of plan) {
      await window.VildaVault.savePatientNote({ patientId: ids[key], category, title, dueDateISO: date });
    }
  }, { ids, plan: [
    ['a', civil(-30), 'reminder-task', 'Fikcyjne: wysłać skierowanie'],
    ['b', civil(-4), 'reminder-contact', 'Fikcyjne: telefon do rodzica'],
    ['c', civil(-1), 'reminder-task', 'Fikcyjne: sprawdzić wynik TSH'],
    ['d', civil(0), 'reminder-task', 'Fikcyjne: przedłużyć receptę'],
    ['e', civil(0), 'reminder-contact', 'Fikcyjne: oddzwonić do mamy'],
  ] });
  await start.locator('#vhomeGabinetStart [data-entry="office"]').click();
  const host = start.locator('#vhomeGabinetStart');
  const tile = host.locator('.vgs-reminders');
  const items = tile.locator('.vgs-rem-item');
  await expect(items).toHaveCount(5, { timeout: 30_000 });
  await expect(items.filter({ visible: true })).toHaveCount(3);
  // Today's two reminders have no time, then the most recent overdue one.
  const shown = await items.filter({ visible: true }).locator('.vgs-row-title').allTextContents();
  expect(shown.slice(0, 2).sort()).toEqual(['Fikcyjne: oddzwonić do mamy', 'Fikcyjne: przedłużyć receptę']);
  expect(shown[2]).toBe('Fikcyjne: sprawdzić wynik TSH');
  await expect(tile.locator('.vgs-rem-stat')).toHaveText(['2 dziś', '3 po terminie']);
  await expect(tile.getByRole('button', { name: 'Wszystkie przypomnienia (5)' })).toBeVisible();
  // Recent patients stay in one row on a phone.
  await expect(host.locator('.vgs-recent li button')).toHaveCount(6, { timeout: 30_000 });
  await expect(host.locator('.vgs-recent li button').filter({ visible: true })).toHaveCount(3);

  const first = items.filter({ hasText: 'Fikcyjne: przedłużyć receptę' });
  for (const action of await first.locator('.vgs-rem-action').all()) {
    const box = await action.boundingBox();
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
  }
  await first.getByRole('button', { name: /^Przełóż termin/ }).tap();
  const menu = tile.getByRole('group', { name: 'Przełóż termin: Fikcyjne: przedłużyć receptę' });
  for (const choice of await menu.getByRole('button').all()) expect((await choice.boundingBox()).height).toBeGreaterThanOrEqual(44);
  await menu.getByRole('button', { name: 'Jutro' }).tap();
  const bar = tile.locator('.vgs-rem-undo');
  await expect(bar).toContainText('Przełożono na ' + civil(1).split('-').reverse().join('.'));
  await expect(items).toHaveCount(4);
  await expect(items.filter({ visible: true })).toHaveCount(3);
  await expect(items.filter({ visible: true }).locator('.vgs-row-title').last()).toHaveText('Fikcyjne: telefon do rodzica');
  const undo = bar.getByRole('button', { name: 'Cofnij' });
  expect((await undo.boundingBox()).height).toBeGreaterThanOrEqual(44);
  await undo.tap();
  await expect(items).toHaveCount(5);
  const scroller = await start.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(scroller).toBeLessThanOrEqual(0);
});
