import { expect, test } from '@playwright/test';
import { fictionalCareCloud } from '../support/care-plans-sync-fixture.mjs';
import { createFictionalVault } from '../support/centile-live-fixture.mjs';
import { openPatientReminders, openReminderDetail } from '../support/gabinet-reminders-navigation.mjs';

test('Szkic edytowanego przypomnienia czeka na potwierdzenie PRO w tej samej karcie', async ({page}) => {
  test.setTimeout(150_000);
  await fictionalCareCloud({ independentDocuments: true }).attach(page.context());
  const {frame, ids} = await createFictionalVault(page, {
    shell: true, pro: false, waitForAccountReadyBeforeReload: true,
  });
  for (const owner of [page, frame]) await owner.waitForFunction(() => window.VildaProAccess.hasAccess());
  const id = await frame.evaluate(async patientId => (await window.VildaVault.savePatientNote({
    patientId, category: 'reminder-contact', title: 'Fikcyjna kontrola', body: 'Fikcyjne ustalenia',
    dueDateISO: new Date().toLocaleDateString('sv-SE'),
  })).id, ids.a);
  await openPatientReminders(frame, ids.a);
  const read = () => frame.evaluate(id => window.VildaVault.getPatientNote(id), id);
  const before = await read();
  await frame.locator('#vhomePatientRemindersSlot').getByRole('button', {name:'Historia przypomnień', exact:true}).click();
  const dialog = page.locator('dialog.vb22-modal.vhome-reminders-dialog');
  await dialog.getByRole('tab', {name:'Do wykonania', exact:true}).click();
  const detail = await openReminderDetail(dialog, id);
  await detail.getByRole('button', {name:'Edytuj treść przypomnienia', exact:true}).click();
  const editor = frame.locator('#vhomePatientNoteDialog');
  const body = editor.locator('textarea').first(), draft = 'Fikcyjny szkic do dalszej edycji';
  await expect(body).toBeVisible();
  await body.fill(draft);
  const field = await body.elementHandle();
  for (const [sender, receiver] of [[page, frame], [frame, page]]) {
    await receiver.evaluate(() => {
      window.checkingNote = false;
      const vault = window.VildaVault, original = vault.getEntitlementSlotId;
      const pending = new Promise(resolve => {
        window.finishNoteCheck = () => { vault.getEntitlementSlotId = original; resolve(); };
      });
      vault.getEntitlementSlotId = async function (...args) {
        const slot = await original.apply(this, args);
        window.checkingNote = true;
        await pending;
        return slot;
      };
    });
    try {
      expect(await sender.evaluate(() => window.VildaProAccess.refreshEntitlement())).toEqual({ok:true,plan:'pro'});
      await receiver.waitForFunction(() => window.checkingNote && window.VildaProAccess.isRenewing());
      await receiver.evaluate(() => { document.body.appendChild(document.createComment('zmiana poza edytorem')); });
      await expect(editor).toHaveJSProperty('inert', true);
      expect(await receiver.evaluate(() => window.VildaProAccess.hasAccess())).toBe(false);
    } finally { await receiver.evaluate(() => window.finishNoteCheck()); }
    await receiver.waitForFunction(() => window.VildaProAccess.hasAccess());
    await expect(editor).toHaveJSProperty('inert', false);
    await expect(body).toHaveValue(draft);
    expect(await field.evaluate(node => node.isConnected)).toBe(true);
  }
  await body.press('End');
  await body.press('1');
  await expect(body).toHaveValue(draft + '1');
  expect(await read()).toEqual(before);
});
