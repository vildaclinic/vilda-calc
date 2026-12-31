import { expect, test } from '@playwright/test';
import { createFictionalVault } from '../support/centile-live-fixture.mjs';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.setTimeout(120000);

const WORKSPACE = 'dialog.vb22-modal';
const EDITOR = 'dialog.vb22-outcome';

async function fixture(page) {
  // The interval includes the October daylight-saving transition. Timers remain
  // real; only Date is fixed so lateness is compared as local calendar days.
  await page.clock.setFixedTime(new Date('2026-10-29T10:00:00+01:00'));
  const created = await createFictionalVault(page);
  const notes = await page.evaluate(async ids => {
    const records = [];
    for (const days of [1, 3, 4, 14, 15, 0, -7]) {
      const date = new Date(); date.setDate(date.getDate() - days);
      const day = date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
      const note = await window.VildaVault.savePatientNote({
        patientId: days === 15 ? ids.b : ids.a,
        title: `Fikcyjna sprawa A7: ${days} dni`, body: 'Fikcyjne ustalenia testowe A7.',
        category: days === 15 || days < 0 ? 'wynik-badania' : 'reminder-exam',
        dueDateISO: day, dueTime: '09:00',
      });
      records.push({ id: note.id, days });
    }
    return records;
  }, created.ids);
  await expect(page.locator('#vildaRemindersBtn')).toHaveAttribute('data-count', '6');
  return { ...created, notes };
}

async function open(page) {
  await page.locator('#vildaRemindersBtn').click();
  await expect(page.locator(WORKSPACE)).toBeVisible();
}

test('A7 is shared by DocPro and required narrative validation protects the patient record', async ({ page }) => {
  const { notes, ids } = await fixture(page);
  await page.goto('/docpro.html');
  await page.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI);
  const professionalConfirm = page.locator('#professionalConfirmBtn');
  // This fresh fictional account has no saved professional confirmation.
  // Wait for the actual deferred consent instead of checking visibility once.
  await professionalConfirm.click();
  await expect(page.locator('#professionalOverlay')).toBeHidden();
  await open(page);
  const noteId = notes.find(note => note.days === 15).id;
  await page.locator(`${WORKSPACE} [data-note-id="${noteId}"]`).click();
  await page.locator(`${WORKSPACE} .vb22-detail`).getByRole('button', { name: 'Dodaj wynik do kartoteki', exact: true }).click();
  const editor = page.locator(EDITOR), description = editor.getByLabel('Opis otrzymanego wyniku', { exact: true });
  await editor.getByRole('button', { name: 'Zapisz wynik', exact: true }).click();
  await expect(editor).toBeVisible(); expect(await description.evaluate(node => node.validity.valueMissing)).toBe(true);
  await description.fill('   '); await editor.getByRole('button', { name: 'Zapisz wynik', exact: true }).click();
  await expect(editor).toBeVisible(); expect(await description.evaluate(node => node.validity.valid)).toBe(false);
  expect((await page.evaluate(id => window.VildaVault.getPatientNote(id), noteId)).completedAtISO).toBeNull();
  await description.fill('Fikcyjny wynik opisowy A7.'); await editor.getByRole('button', { name: 'Zapisz wynik', exact: true }).click();
  await expect(editor).toHaveCount(0); await expect(page.locator(`${WORKSPACE} .vb22-notice`)).toContainText('Wynik zapisany');
  const result = await page.evaluate(async ({ id, patientId }) => {
    const note = await window.VildaVault.getPatientNote(id);
    return { note, result: await window.VildaVault.getPatientNote(note.reminderContext.resultNoteId), labs: await window.VildaVault.listPatientLabSeries(patientId) };
  }, { id: noteId, patientId: ids.b });
  expect(result.note.completedAtISO).toBeTruthy(); expect(result.result.body).toContain('Fikcyjny wynik opisowy A7.');
  expect(result.result.patientId).toBe(ids.b); expect(result.result.clinicalDateISO).toBeNull(); expect(result.labs).toEqual([]);
});
