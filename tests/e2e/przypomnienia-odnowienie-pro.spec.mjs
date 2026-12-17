import { expect, test } from '@playwright/test';
import { fictionalCareCloud } from '../support/care-plans-sync-fixture.mjs';
import { createFictionalVault } from '../support/centile-live-fixture.mjs';
import { openPatientReminders } from '../support/gabinet-reminders-navigation.mjs';

// Jeden dokument odbiera podpisane potwierdzenie. W drugim opóźniamy
// wyłącznie odczyt identyfikatora potrzebny do jego lokalnej weryfikacji.
async function renew(issuer, verifier) {
  await verifier.evaluate(() => {
    const vault = window.VildaVault;
    const slot = vault.getEntitlementSlotId;
    const gate = new Promise(resolve => {
      window.releaseSlot = () => { vault.getEntitlementSlotId = slot; resolve(); };
    });
    vault.getEntitlementSlotId = async function (...args) {
      const result = await slot.apply(this, args);
      window.slotHeld = true;
      await gate;
      return result;
    };
  });
  expect(await issuer.evaluate(() => window.VildaProAccess.refreshEntitlement())).toEqual({ ok: true, plan: 'pro' });
  await verifier.waitForFunction(() => window.slotHeld && window.VildaProAccess.isRenewing(), null, { timeout: 20_000 });
  return async () => {
    await verifier.evaluate(() => window.releaseSlot());
    await verifier.waitForFunction(() => window.VildaProAccess.hasAccess());
  };
}

test('Przypomnienia zachowują szkic i przyjmują odpowiedź zapisu jeden raz po odnowieniu PRO', async ({ page }) => {
  test.setTimeout(150_000);
  await fictionalCareCloud({ independentDocuments: true }).attach(page.context());
  const { frame, ids } = await createFictionalVault(page, {
    shell: true, pro: false, waitForAccountReadyBeforeReload: true,
  });
  for (const owner of [page, frame]) await owner.waitForFunction(() => window.VildaProAccess.hasAccess());
  await openPatientReminders(frame, ids.a);
  const card = frame.locator('#vhomePatientRemindersSlot .vhome-reminders-card[data-home-reminders-phase="ready"]');
  await card.locator('button.vb22-add.vb22-primary-create').click({ timeout: 30_000 });
  const dialog = page.locator('dialog.vb22-modal.vhome-reminders-dialog');
  const form = dialog.locator('.vb22-reminder-form');
  const title = form.getByLabel('Treść przypomnienia', { exact: true });
  const save = form.getByRole('button', { name: 'Zapisz przypomnienie', exact: true });
  const label = 'Fikcyjna nowa sprawa tylko A';
  await expect(form.locator('.vb22-patient-selected')).toBeVisible({ timeout: 30_000 });
  await form.getByLabel('Przypomnij w dniu', { exact: true }).fill('2090-01-15');
  await title.fill(label);
  await expect(save).toBeEnabled({ timeout: 20_000 });
  await title.evaluate(node => {
    window.originalField = node;
    const vault = window.VildaVault;
    const write = vault.savePatientNoteOnce;
    const gate = new Promise(resolve => { window.releaseSave = resolve; });
    window.writes = 0;
    vault.savePatientNoteOnce = async function (...args) {
      window.writes++;
      const result = await write.apply(this, args);
      window.saved = result.saved;
      await gate;
      return result;
    };
  });

  // Weryfikacja w powłoce z otwartym formularzem w tym samym dokumencie.
  const resumeShell = await renew(frame, page);
  await expect(dialog).toHaveJSProperty('inert', true);
  await expect(dialog).toHaveCSS('opacity', '0');
  await form.evaluate(node => node.requestSubmit());
  await dialog.dispatchEvent('cancel', { cancelable: true });
  expect(await page.evaluate(() => window.writes)).toBe(0);
  await resumeShell();
  await expect(dialog).toHaveJSProperty('inert', false);
  await expect(title).toBeFocused();
  await expect(title).toHaveValue(label);
  expect(await title.evaluate(node => node === window.originalField)).toBe(true);

  // Zapis już zaszedł w sejfie, odpowiedź wraca podczas weryfikacji w Starcie.
  await save.click();
  await page.waitForFunction(() => window.saved, null, { timeout: 30_000 });
  const resumeStart = await renew(page, frame);
  await expect(dialog).toHaveJSProperty('inert', true);
  await frame.evaluate(() => { document.body.appendChild(document.createComment('zmiana poza kartą')); });
  await page.evaluate(() => window.releaseSave());
  await expect(form.locator('button[type=submit]')).toBeDisabled();
  await resumeStart();
  await expect(form).toHaveCount(0, { timeout: 20_000 });
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveJSProperty('inert', false);
  await expect(dialog.getByText(label, { exact: true }).filter({ visible: true }).first()).toBeVisible({ timeout: 20_000 });
  expect(await page.evaluate(() => window.writes)).toBe(1);
  expect(await frame.evaluate(async ({ ids, label }) => {
    const count = async id => (await window.VildaVault.listPatientNotesForPatient(id)).filter(n => n.title === label).length;
    return [await count(ids.a), await count(ids.b)];
  }, { ids, label })).toEqual([1, 0]);
});
