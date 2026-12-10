import { expect, test } from '@playwright/test';
import { createFictionalVault, fictionalPatient } from '../support/centile-live-fixture.mjs';

// P-PRZYPOMNIENIA-KAFEL (owner decision 2026-12-09): a phone lists the first
// three reminders, with touch-sized quick actions; the rest are in the
// Reminders dialog. Three recent patients show on a phone.
// P-PRZYPOMNIENIA-WIDOK: the confirmation takes the row's place, so nothing moves
// under the finger, and the choices of a date open above the bottom navigation.
function named(firstName, lastName, sex, age) {
  const record = fictionalPatient({ firstName, sex, age });
  record.name = record.advanced.name = record.advanced.data.name = `${lastName} ${firstName}`;
  record.user.lastName = lastName;
  return record;
}

// The browser runs in Europe/Warsaw (playwright.config.mjs), so days are counted
// there too, not in the test runner's zone (which differ around midnight).
function civil(offset) {
  const [year, month, day] = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Warsaw' }).split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + offset)).toISOString().slice(0, 10);
}

test.use({ serviceWorkers: 'block' });
test.setTimeout(180_000);

test('telefon: trzy przypomnienia, akcje dotykowe, przełożenie z Cofnij w miejscu wiersza', async ({ page }) => {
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
  // P-PACJENCI-KAFEL: a phone shows three recent patients, one under another.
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
  await expect(first).toHaveAttribute('data-slot', 'moved');
  await expect(first.locator('.vgs-rem-confirm-text')).toHaveText('Przełożono na ' + civil(1).split('-').reverse().join('.') + ': Fikcyjne: przedłużyć receptę');
  await expect(items).toHaveCount(5);
  await expect(items.filter({ visible: true })).toHaveCount(3);
  const undo = first.getByRole('button', { name: /^Cofnij/ });
  const box = await undo.boundingBox();
  expect(box.height).toBeGreaterThanOrEqual(44);
  // Nothing of the shell (the bottom navigation) covers it.
  expect(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.tagName, [box.x + box.width / 2, box.y + box.height / 2])).toBe('IFRAME');
  await page.waitForTimeout(700);
  await undo.tap();
  await expect(first).not.toHaveAttribute('data-slot');
  await expect(tile.locator('.vgs-rem-stat')).toHaveText(['2 dziś', '3 po terminie']);
  const scroller = await start.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(scroller).toBeLessThanOrEqual(0);
});

test('telefon: dotknięcie ✓ niczego nie przesuwa, podwójne zamyka jedno przypomnienie, wybór terminu nad dolnym paskiem', async ({ page }) => {
  await page.route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort());
  const { frame: start, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true }, {
    a: named('Antoni', 'Fikcyjny', 'M', 13), b: named('Beata', 'Fikcyjna', 'F', 12),
  });
  const notes = await start.evaluate(async ({ ids, plan }) => {
    const saved = [];
    for (const [key, date, title] of plan) {
      saved.push((await window.VildaVault.savePatientNote({ patientId: ids[key], category: 'reminder-task', title, dueDateISO: date })).id);
    }
    return saved;
  }, { ids, plan: [
    ['a', civil(-1), 'Fikcyjne: pierwsze'], ['b', civil(-2), 'Fikcyjne: drugie'],
    ['a', civil(-3), 'Fikcyjne: trzecie'], ['b', civil(-4), 'Fikcyjne: czwarte'],
  ] });
  await start.locator('#vhomeGabinetStart [data-entry="office"]').click();
  const tile = start.locator('#vhomeGabinetStart .vgs-reminders');
  const items = tile.locator('.vgs-rem-item');
  const shown = items.filter({ visible: true });
  await expect(shown).toHaveCount(3, { timeout: 30_000 });
  // The pane scrolls itself; the tile is placed below the shell's header.
  const place = (locator, top) => locator.evaluate((element, top) => {
    const doc = element.ownerDocument;
    doc.documentElement.style.scrollBehavior = 'auto';
    doc.scrollingElement.scrollTop += element.getBoundingClientRect().top - top;
    doc.documentElement.style.scrollBehavior = '';
  }, top);
  await place(tile, 70);
  await page.waitForTimeout(500);
  const tops = async () => (await Promise.all((await shown.all()).map(item => item.boundingBox()))).map(box => [Math.round(box.y), Math.round(box.height)]);
  const before = await tops();
  const box = await shown.first().getByRole('button', { name: /^Oznacz jako wykonane/ }).boundingBox();
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.touchscreen.tap(x, y);
  await page.waitForTimeout(300);
  // A double tap: the second lands on the confirmation, not on the next reminder.
  await page.touchscreen.tap(x, y);
  await page.waitForTimeout(1000);
  await expect(shown.first()).toHaveAttribute('data-slot', 'done');
  expect(await tops()).toEqual(before);
  const completed = await start.evaluate(async ids => {
    const out = [];
    for (const id of ids) out.push(Boolean((await window.VildaVault.getPatientNote(id)).completedAtISO));
    return out;
  }, notes);
  expect(completed).toEqual([true, false, false, false]);

  // The last row just above the bottom navigation: its choices open above it.
  const dock = await page.evaluate(() => Math.min(...[...document.querySelectorAll('[class*="mobile-bottom-dock__item"]')]
    .map(item => item.getBoundingClientRect().top).filter(top => top > 0)));
  expect(dock).toBeLessThan(page.viewportSize().height);
  const last = shown.nth(2);
  const offset = await page.evaluate(() => [...document.querySelectorAll('iframe')].find(frame => frame.getBoundingClientRect().height > 100).getBoundingClientRect().top);
  await place(last, dock - offset - 110);
  await page.waitForTimeout(500);
  const clock = await last.getByRole('button', { name: /^Przełóż termin/ }).boundingBox();
  await page.touchscreen.tap(clock.x + clock.width / 2, clock.y + clock.height / 2);
  const choices = tile.locator('.vgs-rem-snooze button');
  await expect(choices).toHaveText(['Jutro', 'Za tydzień', 'Wybierz datę']);
  await page.waitForTimeout(1200);
  for (const choice of await choices.all()) {
    const area = await choice.boundingBox();
    expect(area.y + area.height).toBeLessThanOrEqual(dock);
  }
});
