import { expect, test } from '@playwright/test';
import { createFictionalVault } from '../support/centile-live-fixture.mjs';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.setTimeout(120000);
const DIALOG = 'dialog.vb22-modal';
const OUTCOME = 'dialog.vb22-outcome';
async function setup(page) {
  const result = await createFictionalVault(page);
  const notes = await page.evaluate(async ids => {
    const today = new Date(), ymd = date => date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
    const past = new Date(today); past.setDate(today.getDate() - 2);
    const future = new Date(today); future.setDate(today.getDate() + 7);
    const fixtures = [
      ['Fikcyjne umówienie MR', 'reminder-exam', past, ids.a], ['Fikcyjny wynik biopsji', 'wynik-badania', past, ids.b],
      ['Fikcyjny kontakt z rodzicem', 'reminder-contact', today, ids.a], ['Fikcyjny wynik TSH', 'wynik-badania', today, ids.b],
      ['Fikcyjna kontrola przyszła', 'followup', future, ids.a],
    ];
    const records = [];
    for (const [title, category, date, patientId] of fixtures) records.push((await window.VildaVault.savePatientNote({ title, category, patientId, body: 'Pierwotna fikcyjna treść.', dueDateISO: ymd(date) })).id);
    return records;
  }, result.ids);
  await expect(page.locator('#vildaRemindersBtn')).toHaveAttribute('data-count', '4');
  await open(page);
  await expect(page.locator(DIALOG).locator('.vb22-row:not(.vgs-row)')).toHaveCount(4);
  await page.getByRole('button', {name:'Zamknij Przypomnienia', exact:true}).click();
  await expect(page.locator(DIALOG)).toHaveCount(0);
  return { ...result, notes };
}
async function open(page) { await page.locator('#vildaRemindersBtn').click(); await expect(page.locator(DIALOG)).toBeVisible(); }
async function select(page, id) { await page.locator(`${DIALOG} [data-note-id="${id}"]`).click(); }
async function field(page, label, value) { await page.locator(DIALOG).getByLabel(label, { exact: true }).fill(value); }
async function outcomeField(page, label, value) { await page.locator(OUTCOME).getByLabel(label, { exact: true }).fill(value); }
async function nextStep(page) { await page.locator(OUTCOME).locator('.vb22-next-step summary').click(); }
async function choosePatient(page, patientId) {
  const picker = page.locator(`${DIALOG} .vb22-patient-picker`);
  await picker.getByRole('searchbox', { name: 'Szukaj pacjenta', exact: true }).fill('Antoni');
  await picker.locator(`[data-patient-id="${patientId}"]`).click();
}

test('A7 shows due-only header filters, counts all matches, and retains compact rows', async ({ page }) => {
  await setup(page); await open(page);
  await expect(page.locator(`${DIALOG} .vb22-count`)).toHaveText(['4', '2', '2', '2']);
  await page.locator(`${DIALOG} [data-filter=pending]`).click(); await expect(page.locator(`${DIALOG} .vb22-row:not(.vgs-row)`)).toHaveCount(2);
  await page.locator(`${DIALOG} [data-filter=today]`).click(); await expect(page.locator(`${DIALOG} .vb22-row:not(.vgs-row)`)).toHaveCount(2);
  const color = await page.locator(`${DIALOG} .vb22-count`).first().evaluate(n => getComputedStyle(n).color);
  expect(color).toBe('rgb(152, 92, 101)');
  await page.screenshot({ path: test.info().outputPath('reminders-b22-desktop.png') });
});

test('generic add saves a contact reminder with its patient and time', async ({ page }) => {
  const { ids } = await setup(page); await open(page);
  await page.locator(DIALOG).getByRole('button', { name: 'Dodaj przypomnienie', exact: true }).click();
  await choosePatient(page, ids.a);
  await page.locator(DIALOG).getByLabel('Rodzaj przypomnienia').selectOption('reminder-contact');
  await field(page, 'Treść przypomnienia', 'Fikcyjny telefon do rodzica B22'); await field(page, 'Godzina (opcjonalnie)', '14:30');
  await field(page, 'Dodatkowe informacje (opcjonalnie)', 'Ustalenia z rodzicem.');
  await page.locator(DIALOG).getByRole('button', { name: 'Zapisz przypomnienie', exact: true }).click();
  await expect(page.locator(`${DIALOG} .vb22-detail-title`)).toHaveText('Fikcyjny telefon do rodzica B22');
  const note = await page.evaluate(async id => (await window.VildaVault.listPatientNotesForPatient(id)).find(n => n.title === 'Fikcyjny telefon do rodzica B22'), ids.a);
  expect(note).toMatchObject({ patientId: ids.a, dueTime: '14:30', body: 'Ustalenia z rodzicem.', completedAtISO: null });
});

test('completion and next step survive reload and remain linked in the patient notes', async ({ page }) => {
  const { notes, ids } = await setup(page); await open(page);
  await page.locator(`${DIALOG} [data-filter=overdue]`).click();
  await page.locator(`${DIALOG} .vb22-search`).fill('Fikcyjne umówienie MR');
  await select(page, notes[0]);
  await page.locator(DIALOG).getByRole('button', { name: 'Oznacz jako wykonane', exact: true }).click();
  await outcomeField(page, 'Co zostało zrobione? (opcjonalnie)', 'Umówiłem fikcyjne MR na 02.02.2027 r.');
  await nextStep(page);
  await outcomeField(page, 'Kolejny krok', 'Fikcyjne MR — sprawdzić wykonanie'); await outcomeField(page, 'Termin kolejnego kroku', '2027-02-02');
  await page.locator(OUTCOME).getByRole('button', { name: 'Zapisz wykonanie', exact: true }).click();
  await expect(page.locator(`${DIALOG} .vb22-notice`)).toContainText('Zapisano w Karcie pacjenta');
  await expect(page.locator(`${DIALOG} [data-tab=active]`)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator(`${DIALOG} [data-tab=search]`)).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator(`${DIALOG} [data-filter=overdue]`)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator(`${DIALOG} .vb22-search`)).toHaveValue('Fikcyjne umówienie MR');
  await expect(page.locator(`${DIALOG} .vb22-detail-title`)).toHaveText('Fikcyjne umówienie MR');
  await expect(page.locator(`${DIALOG} [data-note-id="${notes[0]}"]`)).toHaveCount(0);
  await page.locator(DIALOG).getByRole('button', { name: 'Otwórz kolejny krok →', exact: true }).click();
  await expect(page.locator(`${DIALOG} .vb22-detail-title`)).toHaveText('Fikcyjne MR — sprawdzić wykonanie');
  const userId = await page.evaluate(() => window.VildaVault.getCurrentUser().userId);
  await page.reload();
  await page.waitForFunction(expectedUserId => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady()
    && window.VildaVault.getCurrentUser()?.userId === expectedUserId
    && !document.documentElement.classList.contains('vilda-auth-locked'), userId);
  const stored = await page.evaluate(async ({ patientId, id }) => ({ notes: await window.VildaVault.listPatientNotesForPatient(patientId), parent: await window.VildaVault.getPatientNote(id) }), { patientId: ids.a, id: notes[0] });
  expect(stored.parent.completedAtISO).toBeTruthy(); expect(stored.parent.body).toContain('Pierwotna fikcyjna treść.'); expect(stored.parent.body).toContain('02.02.2027');
  expect(stored.notes.find(n => n.id === stored.parent.reminderContext.nextId).reminderContext.parentId).toBe(notes[0]);
});

test('narrative biopsy saves its full text at the patient and closes the waiting task', async ({ page }) => {
  const { notes, ids } = await setup(page); await open(page);
  await page.locator(`${DIALOG} [data-filter=pending]`).click();
  await page.locator(`${DIALOG} .vb22-search`).fill('Fikcyjny wynik biopsji');
  await select(page, notes[1]);
  await page.locator(DIALOG).getByRole('button', { name: 'Dodaj wynik do kartoteki', exact: true }).click();
  const narrative = 'Fikcyjny opis otrzymanej biopsji. '.repeat(12); await outcomeField(page, 'Opis otrzymanego wyniku', narrative);
  await page.locator(OUTCOME).getByRole('button', { name: 'Zapisz wynik', exact: true }).click();
  await expect(page.locator(`${DIALOG} .vb22-notice`)).toContainText('Wynik zapisany');
  await expect(page.locator(`${DIALOG} [data-tab=active]`)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator(`${DIALOG} [data-tab=search]`)).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator(`${DIALOG} [data-filter=pending]`)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator(`${DIALOG} .vb22-search`)).toHaveValue('Fikcyjny wynik biopsji');
  await expect(page.locator(`${DIALOG} .vb22-detail-title`)).toHaveText('Fikcyjny wynik biopsji');
  await expect(page.locator(`${DIALOG} [data-note-id="${notes[1]}"]`)).toHaveCount(0);
  const data = await page.evaluate(async ({ id, patientId }) => { const parent = await window.VildaVault.getPatientNote(id); return { parent, result: await window.VildaVault.getPatientNote(parent.reminderContext.resultNoteId), series: await window.VildaVault.listPatientLabSeries(patientId) }; }, { id: notes[1], patientId: ids.b });
  expect(data.result.body).toContain(narrative.trim()); expect(data.parent.completedAtISO).toBeTruthy(); expect(data.result.clinicalDateISO).toBeNull(); expect(data.series).toEqual([]);
});

test('a failed save preserves typed description and permits an idempotent retry', async ({ page }) => {
  const { notes } = await setup(page); await open(page); await select(page, notes[0]);
  await page.locator(DIALOG).getByRole('button', { name: 'Oznacz jako wykonane', exact: true }).click(); await outcomeField(page, 'Co zostało zrobione? (opcjonalnie)', 'Fikcyjny opis do zachowania.');
  await page.evaluate(() => { const native = window.VildaVault.saveReminderOutcome; let first = true; window.VildaVault.saveReminderOutcome = payload => { if (first) { first = false; return Promise.reject(Error('Fikcyjny błąd zapisu')); } return native(payload); }; });
  await page.locator(OUTCOME).getByRole('button', { name: 'Zapisz wykonanie', exact: true }).click();
  await expect(page.locator(OUTCOME).getByRole('alert')).toContainText('Fikcyjny błąd zapisu'); await expect(page.locator(OUTCOME).getByLabel('Co zostało zrobione? (opcjonalnie)', { exact: true })).toHaveValue('Fikcyjny opis do zachowania.');
  await page.locator(OUTCOME).getByRole('button', { name: 'Zapisz wykonanie', exact: true }).click(); await expect(page.locator(`${DIALOG} .vb22-notice`)).toBeVisible();
});

test('refresh does not overwrite an open editor and stale edits cannot replace a newer note', async ({ page }) => {
  const { notes, ids } = await setup(page); await open(page); await select(page, notes[0]);
  await page.locator(DIALOG).getByRole('button', { name: 'Oznacz jako wykonane', exact: true }).click(); await outcomeField(page, 'Co zostało zrobione? (opcjonalnie)', 'Mój niezapisany fikcyjny opis.');
  await page.evaluate(({ id, patientId }) => window.VildaVault.savePatientNote({ id, patientId, body: 'Nowszy zapis z drugiej karty.' }), { id: notes[0], patientId: ids.a });
  await page.locator(OUTCOME).getByRole('button', { name: 'Zapisz wykonanie', exact: true }).click(); await expect(page.locator(OUTCOME).getByRole('alert')).toContainText('zmieniła się');
  await expect(page.locator(OUTCOME).getByLabel('Co zostało zrobione? (opcjonalnie)', { exact: true })).toHaveValue('Mój niezapisany fikcyjny opis.');
  expect((await page.evaluate(id => window.VildaVault.getPatientNote(id), notes[0])).body).toBe('Nowszy zapis z drugiej karty.');
});

// E3-PR0b2a: zmiana z innego urządzenia dociera scaleniem przy tym samym numerze wersji (nowa treść,
// późniejsza chwila zapisu, ten sam rev). Formularz wykonania podaje chwilę zapisu wiersza, więc zapis się zatrzymuje.
test('scalenie przy tym samym numerze wersji w czasie otwartego formularza zatrzymuje zapis i zostawia wpisany opis', async ({ page }) => {
  const { notes } = await setup(page); await open(page); await select(page, notes[0]);
  await page.locator(DIALOG).getByRole('button', { name: 'Oznacz jako wykonane', exact: true }).click(); await outcomeField(page, 'Co zostało zrobione? (opcjonalnie)', 'Mój niezapisany fikcyjny opis.');
  const merged = await page.evaluate(async id => {
    const vault = window.VildaVault, before = await vault.getPatientNote(id);
    const payload = JSON.parse(JSON.stringify(await vault.exportSyncPayload())), note = payload.patientNotes.find(item => item.id === id);
    note.body = 'Fikcyjna nowsza treść z innego urządzenia.'; note.updatedAtISO = new Date(Math.max(Date.parse(note.updatedAtISO) + 1, Date.now())).toISOString();
    await vault.mergeSyncPayload(payload);
    const after = await vault.getPatientNote(id); return { before: before.rev, after: after.rev, body: after.body };
  }, notes[0]);
  expect(merged.after, 'scalenie nie zmienia numeru wersji').toBe(merged.before); expect(merged.body).toBe('Fikcyjna nowsza treść z innego urządzenia.');
  await page.locator(OUTCOME).getByRole('button', { name: 'Zapisz wykonanie', exact: true }).click(); await expect(page.locator(OUTCOME).getByRole('alert')).toContainText('zmieniła się');
  await expect(page.locator(OUTCOME).getByLabel('Co zostało zrobione? (opcjonalnie)', { exact: true })).toHaveValue('Mój niezapisany fikcyjny opis.');
  const stored = await page.evaluate(id => window.VildaVault.getPatientNote(id), notes[0]);
  expect(stored.body).toBe('Fikcyjna nowsza treść z innego urządzenia.'); expect(stored.completedAtISO).toBeNull();
});

// E3-PR0b2a: formularz podaje chwilę ZAPISU wiersza (updatedAtISO), nie chwilę utworzenia. Wpis poprawiany
// przed otwarciem Przypomnień ma te chwile różne — pomylenie ich dawałoby fałszywy konflikt przy każdym takim wpisie.
test('wpis poprawiony przed otwarciem Przypomnień zapisuje wykonanie bez fałszywego konfliktu', async ({ page }) => {
  const { notes, ids } = await setup(page);
  await page.evaluate(async ({ id, patientId }) => { await new Promise((r) => { setTimeout(r, 20); }); await window.VildaVault.savePatientNote({ id, patientId, body: 'Fikcyjna treść poprawiona wcześniej.' }); }, { id: notes[0], patientId: ids.a });
  const before = await page.evaluate(id => window.VildaVault.getPatientNote(id), notes[0]);
  expect(before.updatedAtISO, 'wpis był poprawiany po utworzeniu').not.toBe(before.createdAtISO);
  await open(page); await select(page, notes[0]);
  await page.locator(DIALOG).getByRole('button', { name: 'Oznacz jako wykonane', exact: true }).click();
  await outcomeField(page, 'Co zostało zrobione? (opcjonalnie)', 'Fikcyjny opis wykonania.');
  await page.locator(OUTCOME).getByRole('button', { name: 'Zapisz wykonanie', exact: true }).click();
  await expect(page.locator(`${DIALOG} .vb22-notice`)).toContainText('Zapisano w Karcie pacjenta');
  expect((await page.evaluate(id => window.VildaVault.getPatientNote(id), notes[0])).completedAtISO).toBeTruthy();
});

// E3-PR0b2b (P-NOTATKA-POZNIEJSZA): dotknięcie techniczne pod otwartym formularzem (ratunek D-21 albo import karty na
// innym urządzeniu: ta sama treść, nowa chwila zapisu, chwila treści zachowana) nie jest zmianą sprawy — zapis bez
// fałszywego „zmieniła się”, wpisany opis trafia do treści.
test('dotknięcie techniczne w czasie otwartego formularza wykonania: zapis bez fałszywego konfliktu', async ({ page }) => {
  const { notes } = await setup(page); await open(page); await select(page, notes[0]);
  await page.locator(DIALOG).getByRole('button', { name: 'Oznacz jako wykonane', exact: true }).click(); await outcomeField(page, 'Co zostało zrobione? (opcjonalnie)', 'Fikcyjny opis: TSH 2,1.');
  const po = await page.evaluate(async id => {
    const vault = window.VildaVault, payload = JSON.parse(JSON.stringify(await vault.exportSyncPayload())), note = payload.patientNotes.find(item => item.id === id);
    const u = new Date(Math.max(Date.parse(note.updatedAtISO) + 1000, Date.now())).toISOString();
    note.contentAtISO = note.updatedAtISO; note.contentForISO = u; note.updatedAtISO = u;
    await vault.mergeSyncPayload(payload);
    const after = await vault.getPatientNote(id); return { updatedAtISO: after.updatedAtISO, body: after.body };
  }, notes[0]);
  expect(po.body).toBe('Pierwotna fikcyjna treść.');
  await page.locator(OUTCOME).getByRole('button', { name: 'Zapisz wykonanie', exact: true }).click();
  await expect(page.locator(`${DIALOG} .vb22-notice`)).toContainText('Zapisano w Karcie pacjenta');
  const stored = await page.evaluate(id => window.VildaVault.getPatientNote(id), notes[0]);
  expect(stored.completedAtISO).toBeTruthy(); expect(stored.body).toContain('Fikcyjny opis: TSH 2,1.');
});

test('the bell opens an empty workspace so the first reminder can be created', async ({ page }) => {
  await createFictionalVault(page); await open(page); await expect(page.locator(DIALOG)).toContainText('Brak przypomnień na dziś');
  await page.locator(DIALOG).getByRole('button', { name: 'Dodaj przypomnienie', exact: true }).click(); await expect(page.locator(DIALOG).getByLabel('Treść przypomnienia')).toBeVisible();
});

test('an actual IndexedDB child-write failure rolls back the parent and permits retry', async ({ page }) => {
  const { notes, ids } = await setup(page); await open(page); await select(page, notes[0]);
  await page.locator(DIALOG).getByRole('button', { name: 'Oznacz jako wykonane', exact: true }).click();
  await outcomeField(page, 'Co zostało zrobione? (opcjonalnie)', 'Fikcyjny opis atomowego zapisu.');
  await nextStep(page);
  await outcomeField(page, 'Kolejny krok', 'Fikcyjny kolejny krok IDB'); await outcomeField(page, 'Termin kolejnego kroku', '2027-02-02');
  await page.evaluate(() => { const native = IDBObjectStore.prototype.put; let failed = false; IDBObjectStore.prototype.put = function (value, ...rest) { if (!failed && value?.id?.startsWith('rem-next-')) { failed = true; throw Error('Fikcyjna awaria drugiego zapisu IDB'); } return native.call(this, value, ...rest); }; });
  await page.locator(OUTCOME).getByRole('button', { name: 'Zapisz wykonanie', exact: true }).click();
  await expect(page.locator(OUTCOME).getByRole('alert')).toContainText('Fikcyjna awaria');
  const before = await page.evaluate(async ({ id, patientId }) => ({ parent: await window.VildaVault.getPatientNote(id), notes: await window.VildaVault.listPatientNotesForPatient(patientId) }), { id: notes[0], patientId: ids.a });
  expect(before.parent.completedAtISO).toBeNull(); expect(before.notes.some(n => n.title === 'Fikcyjny kolejny krok IDB')).toBe(false);
  await page.locator(OUTCOME).getByRole('button', { name: 'Zapisz wykonanie', exact: true }).click(); await expect(page.locator(`${DIALOG} .vb22-notice`)).toContainText('Zapisano');
});

test('an agreed appointment date is kept at the patient separately from the reminder date', async ({ page }) => {
  // The current route opens the selected visit and decrypts its embedded
  // patient chart after creating the appointment in the account-wide dialog.
  test.setTimeout(180_000);
  const { ids } = await setup(page); await open(page); await page.locator(DIALOG).getByRole('button', { name: 'Dodaj przypomnienie', exact: true }).click();
  await choosePatient(page, ids.a);
  await page.locator(DIALOG).getByLabel('Rodzaj przypomnienia').selectOption('reminder-exam');
  await field(page, 'Treść przypomnienia', 'MR — potwierdzony fikcyjny termin'); await field(page, 'Przypomnij w dniu', '2027-01-26');
  await field(page, 'Ustalony termin badania / wizyty (opcjonalnie)', '2027-02-02'); await field(page, 'Godzina badania / wizyty (opcjonalnie)', '09:30');
  await page.locator(DIALOG).getByRole('button', { name: 'Zapisz przypomnienie', exact: true }).click();
  await expect(page.locator(`${DIALOG} .vb22-body`)).toContainText('02.02.2027 · 09:30');
  const note = await page.evaluate(async id => (await window.VildaVault.listPatientNotesForPatient(id)).find(n => n.title === 'MR — potwierdzony fikcyjny termin'), ids.a);
  expect(note.dueDateISO).toContain('2027-01-26'); expect(note.body).toContain('02.02.2027');
  await page.locator(DIALOG).getByRole('button', { name: /[Oo]twórz Kartę pacjenta/ }).click();
  const patient = page.locator('#vhomePatientOverview .vhome-native-patient-card');
  await expect(patient).toHaveAttribute('data-home-patient-id', ids.a, {timeout:30_000});
  await expect(patient).toContainText('MR — potwierdzony fikcyjny termin');
  await expect(patient).toContainText('02.02.2027');
});

test('a delayed Search index read cannot undo newer navigation or replace an add form', async ({ page }) => {
  await setup(page); await open(page);
  await page.evaluate(() => {
    const native = window.VildaVault.listAllPatientNotes;
    window.VildaVault.listAllPatientNotes = async (...args) => {
      const notes = await native(...args);
      await new Promise(resolve => { window.__releaseB22History = resolve; });
      return notes;
    };
  });
  const dialog = page.locator(DIALOG);
  await dialog.getByRole('button', { name: 'Szukaj', exact: true }).click();
  await dialog.locator('.vgs-query').fill('Fikcyj');
  await page.waitForFunction(() => Boolean(window.__releaseB22History));
  await dialog.getByRole('button', { name: /^Do wykonania/ }).click();
  await page.evaluate(() => { window.__releaseB22History(); window.__releaseB22History = null; });
  await expect(dialog.getByRole('button', { name: /^Do wykonania/ })).toHaveClass(/is-active/);
  await expect(dialog.locator('.vb22-row:not(.vgs-row)')).toHaveCount(4);
  await dialog.getByRole('button', { name: 'Szukaj', exact: true }).click();
  await page.evaluate(() => document.dispatchEvent(new CustomEvent('vilda:sync-merged')));
  await page.waitForFunction(() => Boolean(window.__releaseB22History));
  await dialog.getByRole('button', { name: 'Dodaj przypomnienie', exact: true }).click();
  await dialog.getByLabel('Treść przypomnienia', { exact: true }).fill('Fikcyjny nowy opis podczas odczytu historii');
  await page.evaluate(() => window.__releaseB22History());
  await expect(dialog.getByLabel('Treść przypomnienia', { exact: true })).toHaveValue('Fikcyjny nowy opis podczas odczytu historii');
  await expect(dialog.getByRole('button', { name: 'Zapisz przypomnienie', exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Anuluj', exact: true }).click();
  await expect(dialog.locator('[data-tab=search]')).toHaveAttribute('aria-pressed', 'true');
  await expect(dialog.locator('.vgs-query')).toHaveValue('Fikcyj');
  await expect(dialog.getByLabel('Treść przypomnienia', { exact: true })).toHaveCount(0);
});

test('closing through the existing cross-tab signal restores navigation before reopening', async ({ page }) => {
  await setup(page); await open(page);
  await page.evaluate(() => dispatchEvent(new StorageEvent('storage', {
    key: 'vilda-reminders-closed-v1', newValue: 'fictional-close',
  })));
  await expect(page.locator(DIALOG)).toHaveCount(0);
  expect(await page.evaluate(() => document.body.classList.contains('nav-ui-temporarily-hidden'))).toBe(false);
  await open(page);
  await page.locator(DIALOG).getByRole('button', { name: 'Zamknij Przypomnienia', exact: true }).click();
  await expect(page.locator(DIALOG)).toHaveCount(0);
  expect(await page.evaluate(() => document.body.classList.contains('nav-ui-temporarily-hidden'))).toBe(false);
});
