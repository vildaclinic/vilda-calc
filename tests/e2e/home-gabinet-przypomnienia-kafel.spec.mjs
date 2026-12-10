import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { createFictionalVault, fictionalPatient } from '../support/centile-live-fixture.mjs';

// P-PRZYPOMNIENIA-KAFEL (owner decision 2026-12-09): the Start tile lists
// today's reminders by time, then the overdue ones from the most recent. Each
// row can be marked as done or moved with the Reminders dialog's quick vault
// calls. P-PRZYPOMNIENIA-WIDOK: the confirmation takes the row's place with its
// own „Cofnij”; the list changes once, after the confirmations, when the tile is
// idle. P-PRZYPOMNIENIA-COFNIJ: „Cofnij” writes over its own version only.
// P-OSTATNIO-PRZYJECI-6: a tall Gabinet shows a second row of recent patients.
const landingScript = fileURLToPath(new URL('../../vilda_home_gabinet_start.js', import.meta.url));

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

async function openHarness(page) {
  // The page's clock is moved past the 8 s confirmations instead of waiting.
  await page.clock.install();
  await page.route('**/test-gabinet-przypomnienia.html', route => route.fulfill({
    contentType: 'text/html', body: '<link rel="stylesheet" href="/vilda_home_gabinet_start.css"><main id="home"></main>',
  }));
  await page.goto('/test-gabinet-przypomnienia.html');
  await page.evaluate(() => {
    window.__VILDA_HOME_WORKSPACE_PREVIEW__ = true;
    window.__VILDA_HOME_GABINET_PREVIEW__ = true;
    const civil = offset => { const date = new Date(); date.setDate(date.getDate() + offset); return date.toLocaleDateString('sv-SE'); };
    const note = (id, offset, category, title, dueTime = '') => ({ id, category, title, dueDateISO: civil(offset) + 'T00:00:00.000Z',
      rev: 1, updatedAtISO: '2026-01-01T00:00:00.000Z', ...(dueTime ? { dueTime } : {}) });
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
    // Every write is a new version, as in the vault (rev, updatedAtISO).
    const act = (name, id, change) => {
      probe.calls.push([name, id, ...(change.dueDateISO ? [change.dueDateISO] : [])]);
      if (probe.fail) return Promise.reject(new Error('fikcyjny błąd zapisu'));
      const target = Object.assign(find(id), change);
      target.rev += 1; target.updatedAtISO = new Date(Date.UTC(2026, 0, 1, 0, 0, target.rev)).toISOString();
      return Promise.resolve({ id, updatedAtISO: target.updatedAtISO });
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
      getPatientNote: async id => ({ ...find(id), patientId: 'fikcyjny-pacjent' }),
      // The vault refuses a write over another version (baseRev, baseUpdatedAtISO).
      savePatientNote: ({ id, patientId, baseRev, baseUpdatedAtISO, ...change }) => {
        const target = find(id);
        if (target.rev !== baseRev || target.updatedAtISO !== baseUpdatedAtISO) {
          probe.calls.push(['conflict', id]);
          return Promise.resolve({ conflict: true, current: { ...target } });
        }
        return act('save', id, change);
      },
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

  // Done: the confirmation takes the row's place and nothing on the screen moves.
  const boxes = () => items.evaluateAll(rows => rows.map(row => { const box = row.getBoundingClientRect(); return [Math.round(box.top), Math.round(box.height)]; }));
  // Rows are found by their reminder: a refused „Cofnij” replaces the title with the message.
  const phone = tile.locator('[data-note-id="fikcyjna-45"]');
  const done = phone.getByRole('button', { name: 'Oznacz jako wykonane: Fikcyjne: telefon do rodzica' });
  await done.scrollIntoViewIfNeeded();
  const before = await boxes();
  await done.click();
  await expect(phone).toHaveAttribute('data-slot', 'done');
  await expect(phone.locator('.vgs-rem-confirm-text')).toHaveText('Wykonane: Fikcyjne: telefon do rodzica');
  await expect(tile.locator('.vgs-rem-live')).toHaveAttribute('role', 'status');
  await expect(tile.locator('.vgs-rem-live')).toHaveText('Wykonane: Fikcyjne: telefon do rodzica. Można cofnąć.');
  // The counts follow at once; the rows wait.
  await expect(tile.locator('.vgs-rem-stat')).toHaveText(['3 dziś', '3 po terminie']);
  await expect(tile.getByRole('button', { name: 'Wszystkie przypomnienia (6)' })).toBeVisible();
  await expect(items).toHaveCount(7);
  expect(await boxes()).toEqual(before);
  const undo = phone.getByRole('button', { name: 'Cofnij: Fikcyjne: telefon do rodzica' });
  // A mouse click leaves the focus where it was.
  await expect(undo).not.toBeFocused();
  // The second tap of a double tap, right after the confirmation shows, is not an undo.
  await undo.evaluate(button => button.click());
  await expect(phone).toHaveAttribute('data-slot', 'done');
  await page.clock.fastForward(700);
  await undo.click();
  await expect(phone).not.toHaveAttribute('data-slot');
  await expect(phone.getByRole('button', { name: /^Oznacz jako wykonane/ })).toBeEnabled();
  await expect(tile.locator('.vgs-rem-live')).toHaveText('Cofnięto: Fikcyjne: telefon do rodzica');
  await expect(tile.locator('.vgs-rem-stat')).toHaveText(['3 dziś', '4 po terminie']);
  expect(await boxes()).toEqual(before);
  expect(await page.evaluate(() => window.remProbe.calls)).toEqual([['complete', 'fikcyjna-45'], ['save', 'fikcyjna-45']]);
  expect(await page.evaluate(() => window.remProbe.notes.find(note => note.id === 'fikcyjna-45').completedAtISO)).toBeNull();

  // Moved to tomorrow, then back to its own date. A key opens the choices with the focus on them.
  const referral = tile.locator('[data-note-id="fikcyjna-210"]');
  const clock = referral.getByRole('button', { name: 'Przełóż termin: Fikcyjne: wysłać skierowanie' });
  await expect(clock).toHaveAttribute('aria-expanded', 'false');
  await clock.focus();
  await page.keyboard.press('Enter');
  await expect(clock).toHaveAttribute('aria-expanded', 'true');
  const menu = tile.getByRole('group', { name: 'Przełóż termin: Fikcyjne: wysłać skierowanie' });
  await expect(menu.getByRole('button')).toHaveText(['Jutro', 'Za tydzień', 'Wybierz datę']);
  await expect(menu.getByRole('button', { name: 'Jutro' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(clock).toBeFocused();
  await expect(clock).toHaveAttribute('aria-expanded', 'false');
  // A click opens them and leaves the focus on ⏱.
  await clock.click();
  await expect(menu.getByRole('button', { name: 'Jutro' })).not.toBeFocused();
  await menu.getByRole('button', { name: 'Jutro' }).click();
  await expect(referral).toHaveAttribute('data-slot', 'moved');
  await expect(referral.locator('.vgs-rem-confirm-text')).toHaveText('Przełożono na ' + civil(1).split('-').reverse().join('.') + ': Fikcyjne: wysłać skierowanie');
  await expect(items).toHaveCount(7);
  await page.clock.fastForward(700);
  await referral.getByRole('button', { name: /^Cofnij/ }).click();
  await expect(referral).not.toHaveAttribute('data-slot');
  await expect(clock).toHaveAttribute('aria-expanded', 'false');
  expect((await page.evaluate(() => window.remProbe.calls)).slice(2)).toEqual([
    ['snooze', 'fikcyjna-210', civil(1) + 'T00:00:00.000Z'], ['save', 'fikcyjna-210', civil(-210) + 'T00:00:00.000Z']]);

  // P-PRZYPOMNIENIA-COFNIJ: a change made in between stays; „Cofnij” writes nothing.
  await phone.getByRole('button', { name: /^Przełóż termin/ }).click();
  await tile.getByRole('group', { name: 'Przełóż termin: Fikcyjne: telefon do rodzica' }).getByRole('button', { name: 'Jutro' }).click();
  await expect(phone).toHaveAttribute('data-slot', 'moved');
  await page.evaluate(() => window.VildaVault.completePatientNote('fikcyjna-45'));
  await page.clock.fastForward(700);
  await phone.getByRole('button', { name: /^Cofnij/ }).click();
  await expect(phone.locator('.vgs-rem-confirm-text')).toHaveText('Nie cofnięto: przypomnienie zmieniło się w międzyczasie. Sprawdź je w oknie Przypomnień.');
  await expect(phone).toHaveAttribute('data-tone', 'error');
  await expect(phone.getByRole('button', { name: /^Cofnij/ })).toHaveCount(0);
  expect((await page.evaluate(() => window.remProbe.calls)).slice(4)).toEqual([
    ['snooze', 'fikcyjna-45', civil(1) + 'T00:00:00.000Z'], ['complete', 'fikcyjna-45'], ['conflict', 'fikcyjna-45']]);
  const kept = await page.evaluate(() => window.remProbe.notes.find(note => note.id === 'fikcyjna-45'));
  expect(kept.completedAtISO).toBeTruthy();
  expect(kept.dueDateISO).toBe(civil(1) + 'T00:00:00.000Z');

  // A chosen date.
  await row('Fikcyjna poradnia').getByRole('button', { name: /^Przełóż termin/ }).click();
  const chosen = tile.getByRole('group', { name: 'Przełóż termin: Fikcyjna poradnia' });
  await chosen.getByRole('button', { name: 'Wybierz datę' }).click();
  const input = chosen.getByLabel('Nowy termin');
  await expect(input).toBeFocused();
  await expect(input).toHaveValue(civil(1));
  await input.fill(civil(10));
  await chosen.getByRole('button', { name: 'Przełóż' }).click();
  await expect(row('Fikcyjna poradnia').locator('.vgs-rem-confirm-text')).toHaveText('Przełożono na ' + civil(10).split('-').reverse().join('.') + ': Fikcyjna poradnia');
  // A confirmation under the mouse pointer waits for it to leave.
  await page.mouse.move(0, 0);
  expect((await page.evaluate(() => window.remProbe.calls)).at(-1)).toEqual(['snooze', 'fikcyjna-2', civil(10) + 'T00:00:00.000Z']);

  // After the confirmations the list changes once, with a short animation.
  await expect(tile.locator('.vgs-rem-stat')).toHaveText(['3 dziś', '2 po terminie']);
  await expect(items).toHaveCount(7);
  await page.clock.fastForward(9000);
  const moving = await tile.evaluate(element => element.getAnimations({ subtree: true }).length);
  await expect(items).toHaveCount(5);
  await expect(tile.locator('[data-slot]')).toHaveCount(0);
  expect(moving).toBeGreaterThan(0);

  // A failed write keeps the row and its buttons; the message is in that row.
  await page.evaluate(() => { window.remProbe.fail = true; });
  const recipe = row('Fikcyjne: przedłużyć receptę');
  await recipe.getByRole('button', { name: /^Oznacz jako wykonane/ }).click();
  await expect(recipe.locator('.vgs-rem-error')).toHaveText('Nie udało się zapisać zmiany przypomnienia. Spróbuj ponownie.');
  await expect(recipe).not.toHaveAttribute('data-slot');
  await expect(recipe.getByRole('button', { name: /^Oznacz jako wykonane/ })).toBeEnabled();

  // A phone lists three reminders; the rest are in the dialog.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(items.filter({ visible: true })).toHaveCount(3);
  await expect(tile.getByRole('button', { name: 'Wszystkie przypomnienia (5)' })).toBeVisible();
});

test('ograniczenie ruchu: lista układa się bez animacji', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const tile = await openHarness(page);
  const items = tile.locator('.vgs-rem-item');
  await expect(items).toHaveCount(7);
  const phone = tile.locator('[data-note-id="fikcyjna-45"]');
  await phone.getByRole('button', { name: /^Oznacz jako wykonane/ }).click();
  await expect(phone).toHaveAttribute('data-slot', 'done');
  await expect(tile.locator('.vgs-rem-stat')).toHaveText(['3 dziś', '3 po terminie']);
  await page.mouse.move(0, 0);
  await page.clock.fastForward(9000);
  const moving = await tile.evaluate(element => element.getAnimations({ subtree: true }).length);
  await expect(items).toHaveCount(6);
  expect(moving).toBe(0);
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

    const read = id => start.evaluate(id => window.VildaVault.getPatientNote(id), id);
    const tsh = items.filter({ hasText: 'Fikcyjne: sprawdzić wynik TSH' });
    await tsh.getByRole('button', { name: /^Oznacz jako wykonane/ }).click();
    await expect(tsh.locator('.vgs-rem-confirm-text')).toHaveText('Wykonane: Fikcyjne: sprawdzić wynik TSH');
    await expect(items).toHaveCount(2);
    expect((await read(notes.done)).completedAtISO).toBeTruthy();
    await page.waitForTimeout(700);
    await tsh.getByRole('button', { name: /^Cofnij/ }).click();
    await expect(tsh).not.toHaveAttribute('data-slot');
    expect((await read(notes.done)).completedAtISO || null).toBeNull();

    const mother = items.filter({ hasText: 'Fikcyjne: oddzwonić do mamy' });
    await mother.getByRole('button', { name: /^Przełóż termin/ }).click();
    await tile.getByRole('button', { name: 'Za tydzień' }).click();
    await expect(mother.locator('.vgs-rem-confirm-text')).toHaveText('Przełożono na ' + civil(7).split('-').reverse().join('.') + ': Fikcyjne: oddzwonić do mamy');
    expect(String((await read(notes.moved)).dueDateISO).slice(0, 10)).toBe(civil(7));
    await page.waitForTimeout(700);
    await mother.getByRole('button', { name: /^Cofnij/ }).click();
    await expect(mother).not.toHaveAttribute('data-slot');
    expect(String((await read(notes.moved)).dueDateISO).slice(0, 10)).toBe(civil(0));
    await expect(items).toHaveCount(2);

    // A lower window keeps one row of recent patients and still fills the height.
    await page.setViewportSize({ width: 1440, height: 800 });
    await expect(recent.filter({ visible: true })).toHaveCount(3);
    const low = await fill();
    expect(low.page).toBeGreaterThanOrEqual(low.height - 2);
    expect(low.tile).toBeGreaterThanOrEqual(low.minimum - 1);
    expect(low.tile).toBeLessThan(tall.tile);
  });

  // P-PRZYPOMNIENIA-PRZEWIJANIE (owner report 2026-12-09): with more reminders than
  // the tile shows, the Gabinet page scrolled below its footer although everything
  // fitted the window. The rows' screen-reader labels hidden in the list must stay
  // clipped by the list.
  test('komputer: ukryte wiersze przypomnień nie wydłużają strony Gabinetu', async ({ page }) => {
    await page.setViewportSize({ width: 1560, height: 880 });
    await page.route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort());
    const { frame: start, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true }, {
      a: named('Antoni', 'Fikcyjny', 'M', 13), b: named('Beata', 'Fikcyjna', 'F', 12), c: named('Celina', 'Fikcyjna', 'F', 9),
    });
    await start.evaluate(async ({ ids, dates }) => {
      const keys = ['a', 'b', 'c'];
      for (const [index, date] of dates.entries()) {
        await window.VildaVault.savePatientNote({ patientId: ids[keys[index % 3]], category: index % 2 ? 'reminder-contact' : 'reminder-task',
          title: 'Fikcyjne przypomnienie ' + (index + 1), dueDateISO: date });
      }
    }, { ids, dates: [-2, -5, -9, -12, -20, -31, -45, -60, -210].map(civil) });
    await start.locator('#vhomeGabinetStart [data-entry="office"]').click();
    const items = start.locator('#vhomeGabinetStart .vgs-reminders .vgs-rem-item');
    await expect(items).toHaveCount(9, { timeout: 30_000 });
    await expect(start.locator('#vhomeGabinetStart .vgs-recent li button').first()).toBeVisible({ timeout: 30_000 });

    const measure = () => start.evaluate(() => {
      const root = document.scrollingElement;
      const list = document.querySelector('#vhomeGabinetStart .vhome-gabinet-start').shadowRoot.querySelector('.vgs-rem-scroll');
      const content = Math.max(...[...document.body.children].map(node => node.getBoundingClientRect().bottom)) + root.scrollTop;
      return { scroll: root.scrollHeight - root.clientHeight, below: root.scrollHeight - Math.ceil(content), listScrolls: list.scrollHeight > list.clientHeight + 1 };
    });
    for (const [width, height] of [[1560, 880], [1440, 812], [1920, 1080]]) {
      await page.setViewportSize({ width, height });
      await expect.poll(measure, { message: `${width}×${height}` }).toEqual({ scroll: 0, below: 0, listScrolls: true });
    }
    // A short window scrolls to the footer under the tiles, and no further.
    await page.setViewportSize({ width: 1280, height: 720 });
    await expect.poll(async () => (await measure()).below, { message: '1280×720' }).toBeLessThanOrEqual(0);
  });

  // P-PRZYPOMNIENIA-COFNIJ: „Cofnij” writes over the version its own action saved
  // only; the vault refuses it after a later change. A care plan step undoes as before.
  test('Cofnij nie nadpisuje nowszej zmiany przypomnienia w sejfie', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 934 });
    await page.route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort());
    const { frame: start, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true }, {
      a: named('Antoni', 'Fikcyjny', 'M', 13), b: named('Beata', 'Fikcyjna', 'F', 12), c: named('Celina', 'Fikcyjna', 'F', 9),
    });
    const notes = await start.evaluate(async ({ ids, dates }) => {
      const vault = window.VildaVault, saved = {};
      for (const [key, patient, date, category, title] of [
        ['moved', 'a', dates.today, 'reminder-contact', 'Fikcyjne: oddzwonić do mamy'],
        ['done', 'b', dates.overdue, 'reminder-task', 'Fikcyjne: sprawdzić wynik TSH'],
      ]) saved[key] = (await vault.savePatientNote({ patientId: ids[patient], category, title, dueDateISO: date })).id;
      const plan = await vault.mutateCarePlan({ patientId: ids.c, action: 'create', operationId: 'fikcyjny-cofnij-plan', title: 'Fikcyjny plan kontroli' });
      await vault.mutateCarePlan({ patientId: ids.c, planId: plan.planId, baseRev: plan.plan.rev, operationId: 'fikcyjny-cofnij-krok',
        action: 'addStep', step: { title: 'Fikcyjny krok: kontrola wzrostu', kind: 'Kontrola', state: 'planned', reminderDateISO: dates.step } });
      saved.step = (await vault.listPatientNotesForPatient(ids.c)).find(note => note.careContext?.role === 'step')?.id;
      return saved;
    }, { ids, dates: { today: civil(0), overdue: civil(-3), step: civil(-9) } });
    expect(notes.step).toBeTruthy();
    await start.locator('#vhomeGabinetStart [data-entry="office"]').click();
    const tile = start.locator('#vhomeGabinetStart .vgs-reminders');
    const items = tile.locator('.vgs-rem-item');
    await expect(items).toHaveCount(3, { timeout: 30_000 });
    const read = id => start.evaluate(async id => {
      const note = await window.VildaVault.getPatientNote(id);
      return { due: String(note.dueDateISO).slice(0, 10), completed: Boolean(note.completedAtISO) };
    }, id);
    const refused = 'Nie cofnięto: przypomnienie zmieniło się w międzyczasie. Sprawdź je w oknie Przypomnień.';

    // Moved on the tile, then done elsewhere: the reminder stays done, on its new date.
    const mother = tile.locator(`[data-note-id="${notes.moved}"]`);
    await mother.getByRole('button', { name: /^Przełóż termin/ }).click();
    await tile.getByRole('button', { name: 'Jutro' }).click();
    await expect(mother).toHaveAttribute('data-slot', 'moved');
    await start.evaluate(id => window.VildaVault.completePatientNote(id), notes.moved);
    await page.waitForTimeout(700);
    await mother.getByRole('button', { name: /^Cofnij/ }).click();
    await expect(mother.locator('.vgs-rem-confirm-text')).toHaveText(refused);
    expect(await read(notes.moved)).toEqual({ due: civil(1), completed: true });

    // Done on the tile, then saved again elsewhere: it stays done.
    const tsh = tile.locator(`[data-note-id="${notes.done}"]`);
    await tsh.getByRole('button', { name: /^Oznacz jako wykonane/ }).click();
    await expect(tsh).toHaveAttribute('data-slot', 'done');
    await start.evaluate(id => window.VildaVault.completePatientNote(id), notes.done);
    await page.waitForTimeout(700);
    await tsh.getByRole('button', { name: /^Cofnij/ }).click();
    await expect(tsh.locator('.vgs-rem-confirm-text')).toHaveText(refused);
    expect(await read(notes.done)).toEqual({ due: civil(-3), completed: true });

    // A care plan step with no change in between is undone.
    const step = tile.locator(`[data-note-id="${notes.step}"]`);
    await step.getByRole('button', { name: /^Oznacz jako wykonane/ }).click();
    await expect(step).toHaveAttribute('data-slot', 'done');
    expect((await read(notes.step)).completed).toBe(true);
    await page.waitForTimeout(700);
    await step.getByRole('button', { name: /^Cofnij/ }).click();
    await expect(step).not.toHaveAttribute('data-slot');
    expect(await read(notes.step)).toEqual({ due: civil(-9), completed: false });
  });
});
