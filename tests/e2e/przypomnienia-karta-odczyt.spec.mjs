// P-PRZYPOMNIENIA-KARTA (2026-12-10): „+ Dodaj przypomnienie” w zakładce Przypomnienia Karty pacjenta czyta
// terminy tylko tego pacjenta (listPatientNotesDueForPatient), a nie całej bazy, a plany opieki pacjenta
// czyta równolegle z katalogiem pacjentów. Okno pokazuje te same przypomnienia co dotąd: tylko tego pacjenta.
// Pomiar przed zmianą (CPU 4x, 151 fikcyjnych pacjentów): okno po 2,1 s, „Zapisz” aktywny po 3,5 s; po zmianie
// 0,35 s i 0,72 s. Dane wyłącznie fikcyjne.
import { expect, test } from '@playwright/test';
import { createFictionalVault } from '../support/centile-live-fixture.mjs';
import { openPatientReminders } from '../support/gabinet-reminders-navigation.mjs';

const CARD = '#vhomePatientRemindersSlot #remindersInline .vhome-reminders-card';
const DIALOG = 'dialog.vb22-modal.vhome-reminders-dialog';
const FAR = '9999-12-31T23:59:59.999Z';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', viewport: { width: 1440, height: 1000 } });
test.setTimeout(180_000);

test('dodanie przypomnienia z Karty czyta tylko tego pacjenta i pokazuje tylko jego sprawy', async ({ page }) => {
  await page.route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort());
  const fixture = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
  const { frame, ids } = fixture;
  const seeded = await frame.evaluate(async ids => {
    const vault = window.VildaVault, today = new Date();
    const day = offset => {
      const date = new Date(today); date.setDate(date.getDate() + offset);
      return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
    };
    const specs = {
      aPast: { patientId: ids.a, title: 'Fikcyjna A zaległa kontrola', offset: -2 },
      aFuture: { patientId: ids.a, title: 'Fikcyjna A przyszła kontrola', offset: 7 },
      aDone: { patientId: ids.a, title: 'Fikcyjna A wykonana sprawa', offset: -3, completedAtISO: new Date().toISOString() },
      bPast: { patientId: ids.b, title: 'Fikcyjna B zaległa kontrola', offset: -1 },
      activity: { patientId: vault.ACTIVITY_PATIENT_ID, title: 'Fikcyjne zebranie bez pacjenta', category: 'activity-other', offset: 4 },
    };
    const notes = {};
    for (const [key, { offset, ...spec }] of Object.entries(specs)) notes[key] = (await vault.savePatientNote({
      category: 'reminder-contact', body: 'Fikcyjne ustalenia przypomnienia.', dueDateISO: day(offset), ...spec,
    })).id;
    return { notes, futureDate: day(14) };
  }, ids);
  await openPatientReminders(frame, ids.a);
  const card = frame.locator(CARD);
  await expect(card).toHaveAttribute('data-home-reminders-phase', 'ready', { timeout: 30_000 });

  // Odczyty sejfu w stronie głównej (tam otwiera się okno przypomnień): nazwa, argumenty, początek i koniec.
  await page.evaluate(() => {
    const vault = window.VildaVault, log = window.__przypKarta = [];
    for (const name of ['listPatientNotesDueForPatient', 'listPatientNotesDueByDate', 'listCarePlans', 'listPatients']) {
      const native = vault[name];
      vault[name] = function (...args) {
        const entry = { name, args: JSON.parse(JSON.stringify(args)), start: performance.now(), end: null };
        log.push(entry);
        return Promise.resolve(native.apply(this, args)).finally(() => { entry.end = performance.now(); });
      };
    }
  });
  await frame.locator('#vhomePatientRemindersSlot .vb22-primary-create').click();
  const dialog = page.locator(DIALOG);
  await expect(dialog).toBeVisible();
  const form = dialog.locator('form.vb22-reminder-form');
  await expect(form.locator('.vb22-patient-selected')).toBeVisible();
  await expect(form.locator('.vb22-patient-selected')).toContainText('Fikcyjny Antoni');
  await expect(form.locator('.vb22-patient-status')).toHaveText('Przypomnienie dotyczy wybranego pacjenta.');
  await expect(form.getByRole('button', { name: 'Zapisz przypomnienie', exact: true })).toBeEnabled();

  const opened = await page.evaluate(() => window.__przypKarta.map(entry => ({ ...entry })));
  // Terminy: tylko ten pacjent, bez odczytu przyszłych terminów całej bazy.
  expect(opened.filter(entry => entry.name === 'listPatientNotesDueForPatient').map(entry => entry.args)).toEqual([[ids.a, FAR]]);
  expect(opened.filter(entry => entry.name === 'listPatientNotesDueByDate' && entry.args[0] === FAR)).toEqual([]);
  // Plany pacjenta: jeden odczyt, rozpoczęty nie później niż katalog pacjentów.
  const plans = opened.filter(entry => entry.name === 'listCarePlans'), patients = opened.filter(entry => entry.name === 'listPatients');
  expect(plans.map(entry => entry.args)).toEqual([[{ patientId: ids.a }]]);
  expect(patients).toHaveLength(1);
  expect(plans[0].start).toBeLessThanOrEqual(patients[0].start);

  // Zapis nowego przypomnienia odświeża listę okna znów tylko z terminów tego pacjenta.
  await form.getByLabel('Treść przypomnienia', { exact: true }).fill('Fikcyjna nowa sprawa tylko A');
  await form.getByLabel('Przypomnij w dniu', { exact: true }).fill(seeded.futureDate);
  await page.evaluate(() => { window.__przypKarta.length = 0; });
  await form.getByRole('button', { name: 'Zapisz przypomnienie', exact: true }).click();
  await expect(form).toHaveCount(0, { timeout: 30_000 });
  await expect(dialog).toContainText('Fikcyjna nowa sprawa tylko A');
  await expect.poll(() => page.evaluate(() => window.__przypKarta.filter(entry => entry.name === 'listPatientNotesDueForPatient').length),
    { timeout: 30_000 }).toBeGreaterThan(0);
  // Ponowne otwarcie listy z karty („Historia przypomnień”) też czyta tylko tego pacjenta.
  await dialog.getByRole('button', { name: 'Zamknij Przypomnienia', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await card.getByRole('button', { name: 'Historia przypomnień', exact: true }).click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole('tab', { name: 'Do wykonania', exact: true }).click();
  const entries = dialog.locator('.vhome-reminders-full-entry');
  await expect(entries.filter({ hasText: 'Fikcyjna nowa sprawa tylko A' })).toHaveCount(1, { timeout: 30_000 });
  await expect(dialog.locator(`[data-note-id="${seeded.notes.aPast}"]`)).toBeVisible();
  await expect(dialog.locator(`[data-note-id="${seeded.notes.aFuture}"]`)).toBeVisible();
  for (const hidden of ['aDone', 'bPast', 'activity']) await expect(dialog.locator(`[data-note-id="${seeded.notes[hidden]}"]`)).toHaveCount(0);
  await expect(entries).toHaveCount(3);
  const refreshed = await page.evaluate(() => window.__przypKarta.map(entry => ({ name: entry.name, args: entry.args })));
  expect(refreshed.filter(entry => entry.name === 'listPatientNotesDueForPatient').length).toBeGreaterThan(0);
  expect(refreshed.filter(entry => entry.name === 'listPatientNotesDueForPatient').every(entry => entry.args[0] === ids.a && entry.args[1] === FAR)).toBe(true);
  expect(refreshed.filter(entry => entry.name === 'listPatientNotesDueByDate' && entry.args[0] === FAR)).toEqual([]);
  expect(await frame.evaluate(async patientId => (await window.VildaVault.listPatientNotesForPatient(patientId))
    .filter(note => note.title === 'Fikcyjna nowa sprawa tylko A').map(note => note.patientId), ids.a)).toEqual([ids.a]);
});
