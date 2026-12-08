import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { shellFrame } from '../support/centile-live-fixture.mjs';
import { prepareGabinet } from '../support/gabinet-patient-fixture.mjs';

// P-DZISIEJSZE-WIZYTY-STATUS: the tile keeps a visit marked in the Terminarz,
// shows its mark and offers no new visit for it. The count shows the visits
// still to be seen.
const landingScript = fileURLToPath(new URL('../../vilda_home_gabinet_start.js', import.meta.url));

test.describe('powłoka', () => {
  test.use({ serviceWorkers: 'block' });
  test.setTimeout(180_000);

  test('oznaczenia z Terminarza zmieniają kafel po powrocie i na żywo', async ({ page }) => {
    const { frame: start, ids } = await prepareGabinet(page);
    const notes = await start.evaluate(async ids => {
      const today = new Date().toLocaleDateString('sv-SE');
      const plan = [
        ['a', '08:30', 'followup', 'Fikcyjna kontrola A'],
        ['b', '09:15', 'wynik-badania', 'Fikcyjne omówienie wyników'],
        ['a', '10:00', 'followup', 'Fikcyjna kontrola po 3 miesiącach'],
        ['b', '11:30', 'treatment', 'Fikcyjne leczenie'],
        ['a', '13:00', 'observation', 'Fikcyjna obserwacja'],
        ['b', '14:00', 'procedura', 'Fikcyjna procedura'],
      ];
      const saved = [];
      for (const [key, dueTime, category, title] of plan) {
        const note = await window.VildaVault.savePatientNote({ patientId: ids[key], category, title, dueDateISO: today, dueTime });
        saved.push({ id: note.id, patientId: ids[key] });
      }
      return saved;
    }, ids);
    await start.locator('#vhomeGabinetStart [data-entry="office"]').click();
    const tile = start.locator('#vhomeGabinetStart .vgs-schedule');
    const body = tile.locator('.vgs-schedule-body');
    const rows = body.locator('.vgs-appointment');
    const count = tile.locator('.vgs-count');
    await expect(rows).toHaveCount(6, { timeout: 30_000 });
    await expect(count).toHaveText('6');
    await expect(count).not.toHaveAttribute('aria-label');
    await expect(body.getByRole('button', { name: 'Nowa wizyta', exact: true })).toHaveCount(6);

    await tile.locator('[data-all="schedule"]').click();
    await expect(page.locator('iframe.app-pane[title="Terminarz"]')).toBeVisible({ timeout: 30_000 });
    const calendar = await shellFrame(page, 'Terminarz');
    await calendar.waitForFunction(() => window.VildaVault?.isUnlocked());
    // The same writes as „Wykonane”, „Nie zgłosił się” and „Usuń” in the Terminarz.
    await calendar.evaluate(async notes => {
      const vault = window.VildaVault, now = new Date().toISOString();
      await vault.savePatientNote({ ...notes[0], completedAtISO: now, noShowAtISO: null });
      await vault.savePatientNote({ ...notes[1], noShowAtISO: now, completedAtISO: null });
      const removed = await vault.getPatientNote(notes[4].id);
      const result = await vault.removeExistingPatientNote({ id: removed.id, patientId: removed.patientId,
        baseRev: removed.rev, baseUpdatedAtISO: removed.updatedAtISO });
      if (!result?.removed) throw new Error('Nie usunięto fikcyjnej wizyty.');
    }, notes);
    await page.goBack();
    await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible({ timeout: 30_000 });

    await expect(rows).toHaveCount(5);
    await expect(body).not.toContainText('Fikcyjna obserwacja');
    const done = rows.filter({ hasText: 'Fikcyjna kontrola A' });
    const absent = rows.filter({ hasText: 'Fikcyjne omówienie wyników' });
    await expect(done).toHaveAttribute('data-status', 'done');
    await expect(done.locator('.vgs-visit-status')).toHaveText('✓ wykonana');
    await expect(done.getByRole('button', { name: 'Nowa wizyta', exact: true })).toHaveCount(0);
    await expect(absent).toHaveAttribute('data-status', 'noshow');
    await expect(absent.locator('.vgs-visit-status')).toHaveText('nie zgłosiła się');
    await expect(absent.getByRole('button', { name: 'Nowa wizyta', exact: true })).toHaveCount(0);
    await expect(absent.locator('.vgs-reason')).toHaveCSS('color', 'rgb(194, 39, 29)');
    await expect(body.getByRole('button', { name: 'Nowa wizyta', exact: true })).toHaveCount(3);
    await expect(count).toHaveText('3');
    await expect(count).toHaveAttribute('aria-label', 'Do przyjęcia: 3');

    // The list scrolls on a desktop; it starts at the first visit still to be seen.
    await expect(body).toHaveAttribute('data-scrollable', '');
    const first = rows.filter({ hasText: 'Fikcyjna kontrola po 3 miesiącach' });
    expect(await first.evaluate(row => Math.abs(row.getBoundingClientRect().top - row.parentElement.getBoundingClientRect().top)))
      .toBeLessThan(1);
    expect(await body.evaluate(node => node.scrollTop)).toBeGreaterThan(0);

    // „Cofnij” in the Terminarz while the Start is in view.
    await calendar.evaluate(async note => {
      await window.VildaVault.savePatientNote({ ...note, completedAtISO: null, noShowAtISO: null });
    }, notes[0]);
    await expect(done.locator('.vgs-visit-status')).toHaveCount(0);
    await expect(done).not.toHaveAttribute('data-status');
    await expect(done.getByRole('button', { name: 'Nowa wizyta', exact: true })).toHaveCount(1);
    await expect(count).toHaveText('4');

    await page.setViewportSize({ width: 390, height: 844 });
    await expect(body).toHaveCSS('overflow-y', 'visible');
    const label = await absent.locator('.vgs-visit-status').boundingBox();
    const name = await absent.locator('.vgs-name').boundingBox();
    expect(label.x).toBeGreaterThanOrEqual(name.x + name.width);
    const scroller = await start.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(scroller).toBeLessThanOrEqual(0);
  });
});

test('wizyta z otwartą wizytą w Gabinecie zostaje do kontynuacji, wizyta spoza kartoteki ma tylko oznaczenie', async ({ page }) => {
  await page.route('**/test-gabinet-status.html', route => route.fulfill({
    contentType: 'text/html', body: '<link rel="stylesheet" href="/vilda_home_gabinet_start.css"><main id="home"></main>',
  }));
  await page.goto('/test-gabinet-status.html');
  await page.evaluate(() => {
    window.__VILDA_HOME_WORKSPACE_PREVIEW__ = true;
    window.__VILDA_HOME_GABINET_PREVIEW__ = true;
    const today = new Date().toLocaleDateString('sv-SE'), now = new Date().toISOString();
    window.VildaVault = {
      isUnlocked: () => true,
      getCurrentUser: () => ({ userId: 'fictional-account' }),
      captureSyncOperationSession: () => 'test-session',
      assertSyncOperationSession: () => {},
      onLock() {},
      listPatients: async () => [
        { patientId: 'fictional-m', lastSavedAtISO: now, header: { name: 'Fikcyjny Zenon', sex: 'M', dobISO: '2014-01-11' } },
        { patientId: 'fictional-f', lastSavedAtISO: now, header: { name: 'Fikcyjna Zofia', sex: 'F', dobISO: '2015-02-12' } },
      ],
      createCalendarReader: () => ({
        dispose() {},
        listPatientNotesDueByDate: async () => [],
        listPatientNotesInRange: async () => window.todayVisits || [
          { category: 'followup', patientId: 'fictional-m', dueDateISO: today, dueTime: '09:00', title: 'Fikcyjna kontrola Z', noShowAtISO: now },
          { category: 'followup', patientId: 'fictional-f', dueDateISO: today, dueTime: '10:00', title: 'Fikcyjna kontrola F', completedAtISO: now },
          { category: 'followup', patientId: 'external', patientName: 'Fikcyjny gość', isExternal: true, dueDateISO: today,
            dueTime: '11:00', title: 'Fikcyjna konsultacja', noShowAtISO: now, completedAtISO: now },
          { category: 'followup', patientId: 'fictional-m', dueDateISO: today, dueTime: '12:00', title: 'Fikcyjna kontrola druga' },
        ],
      }),
    };
    window.VildaAuthUI = { isBootReady: () => true };
    window.VildaProAccess = { hasAccess: () => true };
    window.VildaHomeEncounter = { state: id => id === 'fictional-f' ? { mode: 'new' } : null };
  });
  await page.addScriptTag({ path: landingScript });
  await page.evaluate(() => {
    window.landing = window.VildaHomeGabinetStart.mount(document.querySelector('main'), { initialView: 'office', onSelect: () => {} });
  });
  const rows = page.locator('.vgs-schedule-body .vgs-appointment');
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(0).locator('.vgs-visit-status')).toHaveText('nie zgłosił się');
  await expect(rows.nth(0).getByRole('button', { name: 'Nowa wizyta', exact: true })).toHaveCount(0);
  const open = rows.nth(1);
  await expect(open.locator('.vgs-visit-status')).toHaveText('✓ wykonana');
  await expect(open.getByRole('button', { name: 'Kontynuuj wizytę', exact: true })).toBeVisible();
  // A no-show wins over a completion, as in the Terminarz.
  await expect(rows.nth(2)).toHaveAttribute('data-status', 'noshow');
  await expect(rows.nth(2).locator('.vgs-visit-status')).toHaveText('nie zgłosił się');
  await expect(rows.nth(2).getByRole('button')).toHaveCount(0);
  await expect(rows.nth(3).getByRole('button', { name: 'Nowa wizyta', exact: true })).toBeVisible();
  const count = page.locator('.vgs-schedule .vgs-count');
  await expect(count).toHaveText('1');
  for (const width of [900, 300]) {
    await page.setViewportSize({ width, height: 900 });
    const mark = await open.locator('.vgs-visit-status').boundingBox();
    const button = await open.getByRole('button', { name: 'Kontynuuj wizytę', exact: true }).boundingBox();
    const apart = mark.y >= button.y + button.height || button.y >= mark.y + mark.height ||
      mark.x >= button.x + button.width || button.x >= mark.x + mark.width;
    expect(apart, 'oznaczenie i przycisk nie nachodzą na siebie przy szerokości ' + width).toBe(true);
  }
  // A short day shows the count once a visit is marked, and not before.
  const shortDay = marked => page.evaluate(async marked => {
    const today = new Date().toLocaleDateString('sv-SE');
    window.todayVisits = ['09:00', '10:00', '11:00'].map((dueTime, index) => ({
      category: 'followup', patientId: 'fictional-m', dueDateISO: today, dueTime, title: 'Fikcyjna wizyta ' + index,
      ...(index < marked ? { completedAtISO: new Date().toISOString() } : {}),
    }));
    await window.landing.refresh();
  }, marked);
  await shortDay(1);
  await expect(rows).toHaveCount(3);
  await expect(count).toBeVisible();
  await expect(count).toHaveText('2');
  await expect(count).toHaveAttribute('aria-label', 'Do przyjęcia: 2');
  await expect(page.locator('.vgs-schedule [data-all="schedule"]')).toHaveAttribute('aria-describedby', 'vgs-schedule-title-count');
  await shortDay(0);
  await expect(rows.locator('.vgs-visit-status')).toHaveCount(0);
  await expect(count).toBeHidden();
  await expect(count).not.toHaveAttribute('aria-label');
  await expect(page.locator('.vgs-schedule [data-all="schedule"]')).not.toHaveAttribute('aria-describedby');
  await shortDay(3);
  await expect(count).toHaveText('0');
  await expect(count).toBeVisible();
});
