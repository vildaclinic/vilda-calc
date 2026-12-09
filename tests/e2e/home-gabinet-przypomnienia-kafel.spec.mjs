import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { createFictionalVault, fictionalPatient } from '../support/centile-live-fixture.mjs';

// P-PRZYPOMNIENIA-KAFEL (owner decision 2026-12-09): the Start tile lists
// today's reminders by time, then the overdue ones from the most recent. Each
// row can be marked as done or moved with the Reminders dialog's quick vault
// calls, and the bar under the list undoes the change for a few seconds.
// P-OSTATNIO-PRZYJECI-6: a tall Gabinet shows a second row of recent patients.
const landingScript = fileURLToPath(new URL('../../vilda_home_gabinet_start.js', import.meta.url));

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

async function openHarness(page) {
  await page.route('**/test-gabinet-przypomnienia.html', route => route.fulfill({
    contentType: 'text/html', body: '<link rel="stylesheet" href="/vilda_home_gabinet_start.css"><main id="home"></main>',
  }));
  await page.goto('/test-gabinet-przypomnienia.html');
  await page.evaluate(() => {
    window.__VILDA_HOME_WORKSPACE_PREVIEW__ = true;
    window.__VILDA_HOME_GABINET_PREVIEW__ = true;
    const civil = offset => { const date = new Date(); date.setDate(date.getDate() + offset); return date.toLocaleDateString('sv-SE'); };
    const note = (id, offset, category, title, dueTime = '') => ({ id, category, title, dueDateISO: civil(offset) + 'T00:00:00.000Z', ...(dueTime ? { dueTime } : {}) });
    const probe = window.remProbe = {
      calls: [], all: [], fail: false,
      notes: [
        note('fikcyjna-210', -210, 'reminder-task', 'Fikcyjne: wysłać skierowanie'),
        note('fikcyjna-45', -45, 'reminder-contact', 'Fikcyjne: telefon do rodzica'),
        note('fikcyjna-5', -5, 'wynik-badania', 'Fikcyjny wynik IGF-1'),
        note('fikcyjna-2', -2, 'clinic', 'Fikcyjna poradnia'),
        note('fikcyjna-dzis-1', 0, 'reminder-task', 'Fikcyjne: przedłużyć receptę'),
        note('fikcyjna-dzis-2', 0, 'reminder-contact', 'Fikcyjne: oddzwonić do mamy', '14:30'),
        note('fikcyjna-dzis-3', 0, 'duty', 'Fikcyjny dyżur', '08:00'),
      ],
    };
    const find = id => probe.notes.find(note => note.id === id);
    const act = (name, id, change) => {
      probe.calls.push([name, id, ...(change.dueDateISO ? [change.dueDateISO] : [])]);
      if (probe.fail) return Promise.reject(new Error('fikcyjny błąd zapisu'));
      Object.assign(find(id), change);
      return Promise.resolve({ id });
    };
    window.VildaVault = {
      isUnlocked: () => true,
      getCurrentUser: () => ({ userId: 'fictional-account' }),
      captureSyncOperationSession: () => 'test-session',
      assertSyncOperationSession() {},
      onLock() {},
      listPatients: async () => [{ patientId: 'fikcyjny-pacjent', header: { name: 'Anna Fikcyjna', dobISO: '2015-01-11' } }],
      listCarePlans: async () => [],
      createCalendarReader: () => ({
        dispose() {},
        listPatientNotesInRange: async () => [],
        listPatientNotesDueByDate: async () => [{ patientId: 'fikcyjny-pacjent', patientName: 'Anna Fikcyjna',
          notes: probe.notes.filter(note => !note.completedAtISO && note.dueDateISO.slice(0, 10) <= civil(0)).map(note => ({ ...note })) }],
      }),
      completePatientNote: id => act('complete', id, { completedAtISO: new Date().toISOString() }),
      uncompletePatientNote: id => act('uncomplete', id, { completedAtISO: null }),
      snoozePatientNote: (id, date) => act('snooze', id, { dueDateISO: /T/.test(date) ? date : date + 'T00:00:00.000Z' }),
    };
    window.VildaAuthUI = { isBootReady: () => true };
    window.VildaProAccess = { hasAccess: () => true };
  });
  await page.addScriptTag({ path: landingScript });
  await page.evaluate(() => {
    window.landing = window.VildaHomeGabinetStart.mount(document.querySelector('main'), {
      initialView: 'office', onSelect() {}, onAll: (key, context) => { window.remProbe.all.push([key, context?.noteId || null]); },
    });
  });
  return page.locator('.vgs-reminders');
}

test('kafel: dziś według godziny, potem zaległe od najświeższych, akcje jak w oknie Przypomnień', async ({ page }) => {
  const tile = await openHarness(page);
  const items = tile.locator('.vgs-rem-item');
  await expect(items).toHaveCount(7);
  await expect(tile.locator('.vgs-rem-group')).toHaveText(['Dziś', 'Po terminie']);
  await expect(items.locator('.vgs-row-title')).toHaveText([
    'Fikcyjny dyżur', 'Fikcyjne: oddzwonić do mamy', 'Fikcyjne: przedłużyć receptę',
    'Fikcyjna poradnia', 'Fikcyjny wynik IGF-1', 'Fikcyjne: telefon do rodzica', 'Fikcyjne: wysłać skierowanie',
  ]);
  await expect(items.locator('.vgs-when')).toHaveText(['08:00', '14:30', 'Dziś', '2 dni po terminie', '5 dni po terminie',
    '45 dni po terminie', '210 dni po terminie']);
  await expect(tile.locator('.vgs-rem-stat')).toHaveText(['3 dziś', '4 po terminie']);
  await expect(tile.locator('.vgs-count')).toBeHidden();
  await expect(tile.getByRole('button', { name: 'Wszystkie przypomnienia (7)' })).toBeVisible();

  // The dialog's menu offers no action for a duty and does not mark clinic hours as done.
  const row = title => items.filter({ hasText: title });
  await expect(row('Fikcyjny dyżur').locator('.vgs-rem-action')).toHaveCount(0);
  await expect(row('Fikcyjna poradnia').locator('[data-action="check"]')).toHaveCount(0);
  await expect(row('Fikcyjna poradnia').locator('[data-action="clock"]')).toHaveCount(1);
  // An awaited result is entered in the dialog, opened on that reminder.
  await row('Fikcyjny wynik IGF-1').getByRole('button', { name: 'Wpisz wynik w oknie Przypomnień: Fikcyjny wynik IGF-1' }).click();
  expect(await page.evaluate(() => window.remProbe.all)).toEqual([['reminders', 'fikcyjna-5']]);
  expect(await page.evaluate(() => window.remProbe.calls)).toEqual([]);

  // Done, then undone from the bar.
  const bar = tile.locator('.vgs-rem-undo');
  await expect(bar).toBeEmpty();
  await row('Fikcyjne: telefon do rodzica').getByRole('button', { name: 'Oznacz jako wykonane: Fikcyjne: telefon do rodzica' }).click();
  await expect(bar).toContainText('Oznaczono jako wykonane: Fikcyjne: telefon do rodzica');
  await expect(bar).toHaveAttribute('role', 'status');
  await expect(items).toHaveCount(6);
  await expect(tile.locator('.vgs-rem-stat')).toHaveText(['3 dziś', '3 po terminie']);
  await expect(bar.getByRole('button', { name: 'Cofnij' })).toBeFocused();
  await bar.getByRole('button', { name: 'Cofnij' }).click();
  await expect(bar).toHaveText('Cofnięto.');
  await expect(items).toHaveCount(7);
  expect(await page.evaluate(() => window.remProbe.calls)).toEqual([['complete', 'fikcyjna-45'], ['uncomplete', 'fikcyjna-45']]);

  // Moved to tomorrow, then back to its own date.
  const clock = row('Fikcyjne: wysłać skierowanie').getByRole('button', { name: 'Przełóż termin: Fikcyjne: wysłać skierowanie' });
  await expect(clock).toHaveAttribute('aria-expanded', 'false');
  await clock.click();
  await expect(clock).toHaveAttribute('aria-expanded', 'true');
  const menu = tile.getByRole('group', { name: 'Przełóż termin: Fikcyjne: wysłać skierowanie' });
  await expect(menu.getByRole('button')).toHaveText(['Jutro', 'Za tydzień', 'Wybierz datę']);
  await expect(menu.getByRole('button', { name: 'Jutro' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(clock).toBeFocused();
  await expect(clock).toHaveAttribute('aria-expanded', 'false');
  await clock.click();
  await menu.getByRole('button', { name: 'Jutro' }).click();
  await expect(bar).toContainText('Przełożono na ' + civil(1).split('-').reverse().join('.') + ': Fikcyjne: wysłać skierowanie');
  await expect(items).toHaveCount(6);
  await bar.getByRole('button', { name: 'Cofnij' }).click();
  await expect(items).toHaveCount(7);
  expect((await page.evaluate(() => window.remProbe.calls)).slice(2)).toEqual([
    ['snooze', 'fikcyjna-210', civil(1) + 'T00:00:00.000Z'], ['snooze', 'fikcyjna-210', civil(-210) + 'T00:00:00.000Z']]);

  // A chosen date.
  await row('Fikcyjna poradnia').getByRole('button', { name: /^Przełóż termin/ }).click();
  const chosen = tile.getByRole('group', { name: 'Przełóż termin: Fikcyjna poradnia' });
  await chosen.getByRole('button', { name: 'Wybierz datę' }).click();
  const input = chosen.getByLabel('Nowy termin');
  await expect(input).toBeFocused();
  await expect(input).toHaveValue(civil(1));
  await input.fill(civil(10));
  await chosen.getByRole('button', { name: 'Przełóż' }).click();
  await expect(bar).toContainText('Przełożono na ' + civil(10).split('-').reverse().join('.'));
  await expect(items).toHaveCount(6);
  expect((await page.evaluate(() => window.remProbe.calls)).at(-1)).toEqual(['snooze', 'fikcyjna-2', civil(10) + 'T00:00:00.000Z']);

  // A failed write keeps the row and its buttons.
  await page.evaluate(() => { window.remProbe.fail = true; });
  const recipe = row('Fikcyjne: przedłużyć receptę');
  await recipe.getByRole('button', { name: /^Oznacz jako wykonane/ }).click();
  await expect(bar).toHaveText('Nie udało się zapisać zmiany przypomnienia. Spróbuj ponownie.');
  await expect(bar).toHaveAttribute('data-tone', 'error');
  await expect(recipe).toBeVisible();
  await expect(recipe.getByRole('button', { name: /^Oznacz jako wykonane/ })).toBeEnabled();

  // A phone lists three reminders; the rest are in the dialog.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(items.filter({ visible: true })).toHaveCount(3);
  await expect(tile.getByRole('button', { name: 'Wszystkie przypomnienia (6)' })).toBeVisible();
});

test.describe('powłoka', () => {
  test.use({ serviceWorkers: 'block' });
  test.setTimeout(180_000);

  test('wykonane i przełożone w sejfie, Cofnij przywraca, Gabinet wypełnia okno, a w wysokim oknie 6 ostatnich pacjentów', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1040 });
    await page.route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort());
    // Six patients saved one after another fill both rows of recent patients.
    const { frame: start, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true }, {
      a: named('Antoni', 'Fikcyjny', 'M', 13), b: named('Beata', 'Fikcyjna', 'F', 12), c: named('Celina', 'Fikcyjna', 'F', 9),
      d: named('Damian', 'Fikcyjny', 'M', 15), e: named('Ewa', 'Fikcyjna', 'F', 7), f: named('Filip', 'Fikcyjny', 'M', 11),
    });
    const notes = await start.evaluate(async ({ ids, dates }) => {
      const vault = window.VildaVault, saved = {};
      for (const [key, patient, date, category, title] of [
        ['done', 'a', dates.overdue, 'reminder-task', 'Fikcyjne: sprawdzić wynik TSH'],
        ['moved', 'b', dates.today, 'reminder-contact', 'Fikcyjne: oddzwonić do mamy'],
      ]) saved[key] = (await vault.savePatientNote({ patientId: ids[patient], category, title, dueDateISO: date })).id;
      return saved;
    }, { ids, dates: { overdue: civil(-3), today: civil(0) } });
    await start.locator('#vhomeGabinetStart [data-entry="office"]').click();
    const host = start.locator('#vhomeGabinetStart');
    const tile = host.locator('.vgs-reminders');
    const items = tile.locator('.vgs-rem-item');
    await expect(items).toHaveCount(2, { timeout: 30_000 });
    const recent = host.locator('.vgs-recent li button');
    await expect(recent).toHaveCount(6, { timeout: 30_000 });
    await expect(recent.filter({ visible: true })).toHaveCount(6);

    // The Gabinet grid grows down to the page footer, which ends at the bottom of the window.
    const fill = () => start.evaluate(() => {
      const grid = document.querySelector('#vhomeGabinetStart .vhome-gabinet-start').shadowRoot.querySelector('.vgs-office-grid');
      const box = grid.querySelector('.vgs-reminders').getBoundingClientRect();
      const page = Math.max(...[...document.body.children].map(node => node.getBoundingClientRect().bottom));
      return { tile: box.height, page, height: window.innerHeight, minimum: 13.25 * parseFloat(getComputedStyle(document.documentElement).fontSize) };
    });
    const tall = await fill();
    expect(Math.abs(tall.page - tall.height)).toBeLessThanOrEqual(2);
    expect(tall.tile).toBeGreaterThan(tall.minimum * 1.5);

    const bar = tile.locator('.vgs-rem-undo');
    await items.filter({ hasText: 'Fikcyjne: sprawdzić wynik TSH' }).getByRole('button', { name: /^Oznacz jako wykonane/ }).click();
    await expect(bar).toContainText('Oznaczono jako wykonane: Fikcyjne: sprawdzić wynik TSH');
    await expect(items).toHaveCount(1);
    const read = id => start.evaluate(id => window.VildaVault.getPatientNote(id), id);
    expect((await read(notes.done)).completedAtISO).toBeTruthy();
    await bar.getByRole('button', { name: 'Cofnij' }).click();
    await expect(items).toHaveCount(2);
    expect((await read(notes.done)).completedAtISO || null).toBeNull();

    await items.filter({ hasText: 'Fikcyjne: oddzwonić do mamy' }).getByRole('button', { name: /^Przełóż termin/ }).click();
    await tile.getByRole('button', { name: 'Za tydzień' }).click();
    await expect(bar).toContainText('Przełożono na ' + civil(7).split('-').reverse().join('.'));
    await expect(items).toHaveCount(1);
    expect(String((await read(notes.moved)).dueDateISO).slice(0, 10)).toBe(civil(7));
    await bar.getByRole('button', { name: 'Cofnij' }).click();
    await expect(items).toHaveCount(2);
    expect(String((await read(notes.moved)).dueDateISO).slice(0, 10)).toBe(civil(0));

    // A lower window keeps one row of recent patients and still fills the height.
    await page.setViewportSize({ width: 1440, height: 800 });
    await expect(recent.filter({ visible: true })).toHaveCount(3);
    const low = await fill();
    expect(low.page).toBeGreaterThanOrEqual(low.height - 2);
    expect(low.tile).toBeGreaterThanOrEqual(low.minimum - 1);
    expect(low.tile).toBeLessThan(tall.tile);
  });
});
