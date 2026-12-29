import { expect, test } from '../support/test-czas.mjs';
import {
  addWaitingPatient, createList, exerciseWaitlistEditor, getNote, listMetadata,
  openWaitlists, reloadWaitlists, seedPatients, selectPatient, waitlistCard,
} from '../support/terminarz-waitlist-fixture.mjs';
import { zaakceptujRegulamin } from '../support/atrapa-synchronizacji.mjs';

// Test nie dotyczy regulaminu: bez zapisanej zgody jego okno zasłoniłoby stronę (P-NOWE-WEJSCIE).
test.beforeEach(({ context }) => zaakceptujRegulamin(context));

test('lista: autocomplete nie przesuwa edytora, wybór zamyka wyniki, a edycja priorytetu zachowuje notatkę', async ({ page }) => {
  await exerciseWaitlistEditor(page);
});

test('zmiana osoby na liście rozdziela notatkę i pilność, zachowując termin całej listy', async ({ page }) => {
  const { dialogs } = await openWaitlists(page);
  const [a, b] = await seedPatients(page, 2);
  const label = 'Fikcyjna procedura';
  const dateISO = '2027-04-12', time = '10:30';
  await createList(page, label, true);
  await waitlistCard(page, label).locator('[data-wl-addto]').click();
  const overlay = page.locator('#tzWlOverlay');
  const note = overlay.locator('#tzWlNote');
  const save = overlay.locator('#tzWlSave:visible, #tzWlSave2:visible');
  const rows = () => page.evaluate(() => window.VildaVault.listProcedureWaitlist());
  await selectPatient(page, a);
  await note.fill('Fikcyjna notatka A');
  await overlay.locator('[data-prio="urgent"]').click();
  await overlay.locator('#tzWlSchedDate').fill(dateISO);
  await overlay.locator('#tzWlSchedTime').fill(time);

  async function changeTo(patient, body, priority) {
    await overlay.locator('#tzWlChange').click();
    await expect(note).toBeHidden();
    await expect(save).toBeDisabled();
    await selectPatient(page, patient);
    await expect(note).toHaveValue(body);
    await expect(overlay.locator('[data-prio][aria-pressed="true"]')).toHaveAttribute('data-prio', priority);
    await expect(overlay.locator('#tzWlProc')).toHaveValue(label);
    await expect(overlay.locator('#tzWlSchedDate')).toHaveValue(dateISO);
    await expect(overlay.locator('#tzWlSchedTime')).toHaveValue(time);
  }
  await changeTo(b, '', 'normal');
  await note.fill('Fikcyjna notatka B');
  await changeTo(a, 'Fikcyjna notatka A', 'urgent');
  await changeTo(b, 'Fikcyjna notatka B', 'normal');
  expect(await rows()).toEqual([]);
  await save.click();
  await expect(overlay).toHaveCount(0);
  expect(await rows()).toMatchObject([{
    patientId: b.patientId, procedureType: label, body: 'Fikcyjna notatka B', waitlistPriority: 'normal',
  }]);
  const schedules = await page.evaluate(() => window.VildaVault.getWaitlistSchedules());
  expect(schedules[label.toLowerCase()]).toMatchObject({ dateISO, time });
  expect(dialogs).toEqual([]);
});

test('lista blokuje zmianę pacjenta do zakończenia zapisu poprzedniego wpisu', async ({ page }) => {
  await openWaitlists(page);
  const [a, b] = await seedPatients(page, 2);
  const label = 'Fikcyjna procedura';
  await createList(page, label, true);
  const add = waitlistCard(page, label).locator('[data-wl-addto]');
  const save = page.locator('#tzWlSave:visible, #tzWlSave2:visible');
  const note = page.locator('#tzWlNote');
  await add.click();
  await selectPatient(page, a);
  await note.fill('Wpis A');
  await page.evaluate(() => {
    const vault = window.VildaVault;
    const original = vault.savePatientNote;
    vault.savePatientNote = async function (...args) {
      vault.savePatientNote = original;
      const saved = await original.apply(this, args);
      await new Promise(resolve => { window.releaseWaitlistSave = resolve; });
      return saved;
    };
  });
  await save.click();
  await page.waitForFunction(() => typeof window.releaseWaitlistSave === 'function');
  const change = page.locator('#tzWlChange');
  await expect(change).toBeDisabled();
  await expect(note).toBeDisabled();
  await change.dispatchEvent('click');
  await expect(page.locator('#tzWlSelName')).toContainText(a.name);
  await expect(note).toHaveValue('Wpis A');
  await page.evaluate(() => window.releaseWaitlistSave());
  await expect(page.locator('#tzWlOverlay')).toHaveCount(0);
  await add.click();
  await selectPatient(page, b);
  await expect(note).toHaveValue('');
  await note.fill('Wpis B');
  await save.click();
  await expect(page.locator('#tzWlOverlay')).toHaveCount(0);
  const rows = await page.evaluate(() => window.VildaVault.listProcedureWaitlist());
  expect(rows.map(row => [row.patientId, row.body]).sort())
    .toEqual([[a.patientId, 'Wpis A'], [b.patientId, 'Wpis B']].sort());
});

test('edycja listy zachowuje szkic po scaleniu innej treści z tym samym numerem wersji', async ({ page }) => {
  const { dialogs } = await openWaitlists(page);
  const [patient] = await seedPatients(page);
  const label = 'Fikcyjna procedura';
  await createList(page, label, true);
  const id = await addWaitingPatient(page, label, patient, 'Pierwotna treść');
  const before = await getNote(page, id);
  await waitlistCard(page, label).locator('[data-wl-edit]').click();
  await page.locator('#tzWlNote').fill('Lokalny szkic');
  await page.evaluate(async noteId => {
    const vault = window.VildaVault;
    const payload = await vault.exportSyncPayload();
    const note = payload.patientNotes.find(row => row.id === noteId);
    note.body = 'Treść z synchronizacji';
    note.updatedAtISO = new Date(Date.parse(note.updatedAtISO) + 1000).toISOString();
    await vault.mergeSyncPayload(payload);
  }, id);
  expect(await getNote(page, id)).toMatchObject({ rev: before.rev, body: 'Treść z synchronizacji' });
  await page.locator('#tzWlSave:visible, #tzWlSave2:visible').click();
  await expect.poll(() => dialogs.some(dialog => dialog.message.includes('Wpis zmienił się'))).toBe(true);
  await expect(page.locator('#tzWlNote')).toBeEditable();
  await expect(page.locator('#tzWlNote')).toHaveValue('Lokalny szkic');
  expect((await getNote(page, id)).body).toBe('Treść z synchronizacji');
});

test('nowa pusta lista zwykła i stała zapisują odrębny wybór, który przeżywa przeładowanie', async ({ page }) => {
  const { userId } = await openWaitlists(page);
  const ordinary = 'Fikcyjna lista zwykła';
  const permanent = 'Fikcyjna lista stała';
  await createList(page, ordinary, false);
  await createList(page, permanent, true);
  const saved = Object.values(await listMetadata(page));
  expect(saved.find(list => list.label === ordinary).permanent).toBe(false);
  expect(saved.find(list => list.label === permanent).permanent).toBe(true);
  await expect(waitlistCard(page, ordinary).locator('.tz-wl__row')).toHaveCount(0);
  await expect(waitlistCard(page, permanent).locator('.tz-wl__cmeta')).toContainText('Lista stała');
  await reloadWaitlists(page, userId);
  await expect(waitlistCard(page, ordinary)).toBeVisible();
  await expect(waitlistCard(page, permanent)).toBeVisible();
  expect(Object.values(await listMetadata(page)).map(list => [list.label, list.permanent]).sort())
    .toEqual([[ordinary, false], [permanent, true]].sort());
});

test('umówienie ostatniego pacjenta ostrzega i usuwa zwykłą listę, zachowując stałą i dawną bez flagi', async ({ page }) => {
  const { userId, dialogs } = await openWaitlists(page);
  const [patient] = await seedPatients(page);
  const ordinary = 'Fikcyjna lista jednorazowa';
  const permanent = 'Fikcyjna lista powtarzalna';
  const legacy = 'Fikcyjna dawna lista';
  await createList(page, ordinary, false);
  await createList(page, permanent, true);
  // An older client's real sync payload has no permanent flag. Exercise the
  // production merge API, rather than simulating the new interpretation in a stub.
  await page.evaluate(async label => {
    const payload = await window.VildaVault.exportSyncPayload();
    const time = new Date().toISOString();
    const lists = JSON.parse(payload.userPreferences.wllists.value);
    lists['fikcyjna dawna lista'] = { label, createdAtISO: time, updatedAtISO: time };
    payload.userPreferences.wllists = { value: JSON.stringify(lists), updatedAtISO: time };
    await window.VildaVault.mergeSyncPayload(payload);
    await window.VildaTerminarz.refresh();
  }, legacy);
  await expect(waitlistCard(page, legacy)).toBeVisible();
  await expect(waitlistCard(page, legacy).locator('.tz-wl__cmeta')).toContainText('Lista stała');

  const noteIds = {};
  for (const label of [ordinary, permanent, legacy]) {
    noteIds[label] = await addWaitingPatient(page, label, patient, `Fikcyjna notatka: ${label}`);
  }
  const date = '2027-04-12';
  for (const label of [ordinary, permanent, legacy]) {
    await waitlistCard(page, label).locator('[data-wl-schedall]').click();
    const batch = page.locator('#tzWlBatchOverlay');
    await expect(batch).toBeVisible();
    const notice = batch.locator('#tzWlbListNotice');
    if (label === ordinary) {
      await expect(notice).toContainText(label);
      await expect(notice).toContainText('zostanie usunięta');
      await batch.locator('#tzWlbCancel2').click();
      await expect(batch).toHaveCount(0);
      expect((await getNote(page, noteIds[label])).dueDateISO).toBeFalsy();
      await expect(waitlistCard(page, label)).toBeVisible();
      await waitlistCard(page, label).locator('[data-wl-schedall]').click();
      await expect(notice).toBeVisible();
    } else {
      await expect(batch).not.toContainText('zostanie usunięta');
    }
    await batch.locator('#tzWlbDate').fill(date);
    await batch.locator('#tzWlbSave2').click();
    await expect(batch).toHaveCount(0);
    await expect.poll(async () => String((await getNote(page, noteIds[label])).dueDateISO).slice(0, 10)).toBe(date);
    expect((await getNote(page, noteIds[label])).body).toBe(`Fikcyjna notatka: ${label}`);
    if (label === ordinary) await expect(waitlistCard(page, label)).toHaveCount(0);
    else {
      await expect(waitlistCard(page, label)).toBeVisible();
      await expect(waitlistCard(page, label).locator('.tz-wl__row')).toHaveCount(0);
    }
  }
  await reloadWaitlists(page, userId);
  await expect(waitlistCard(page, ordinary)).toHaveCount(0);
  await expect(waitlistCard(page, permanent)).toBeVisible();
  await expect(waitlistCard(page, legacy)).toBeVisible();
  expect(Object.values(await listMetadata(page)).map(list => list.label).sort()).toEqual([permanent, legacy].sort());
  expect(dialogs.filter(dialog => dialog.type === 'alert')).toEqual([]);
});
