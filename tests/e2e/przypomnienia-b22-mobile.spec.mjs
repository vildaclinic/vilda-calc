import { expect, test } from '@playwright/test';
import { createFictionalVault } from '../support/centile-live-fixture.mjs';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.setTimeout(120000);
const DIALOG = 'dialog.vb22-modal';
const OUTCOME = 'dialog.vb22-outcome';
async function setup(page) {
  const created = await createFictionalVault(page, { shell: true });
  const noteId = await created.frame.evaluate(async patientId => (await window.VildaVault.savePatientNote({ patientId, title: 'Fikcyjne mobilne MR B22', body: 'Fikcyjne pierwotne ustalenia.', category: 'reminder-exam', dueDateISO: new Date().toLocaleDateString('sv') })).id, created.ids.a);
  await expect(page.locator('#vildaRemindersBtn')).toHaveAttribute('data-count', '1');
  await page.locator('#vildaRemindersBtn').click(); await expect(page.locator(DIALOG)).toBeVisible();
  return { ...created, noteId };
}

test('A7 mobile: locking removes the workspace and draft text', async ({ page }) => {
  const { noteId } = await setup(page); await page.locator(`${DIALOG} [data-note-id="${noteId}"]`).click(); await page.locator(DIALOG).getByRole('button', { name: 'Oznacz jako wykonane', exact: true }).click();
  await page.locator(OUTCOME).getByLabel('Co zostało zrobione? (opcjonalnie)', { exact: true }).fill('Fikcyjny tekst, który ma zniknąć po blokadzie.');
  await page.evaluate(() => window.VildaVault.lock('manual'));
  await expect(page.locator(DIALOG)).toHaveCount(0); await expect(page.locator(OUTCOME)).toHaveCount(0); await expect(page.locator('body')).not.toContainText('Fikcyjny tekst, który ma zniknąć');
});
