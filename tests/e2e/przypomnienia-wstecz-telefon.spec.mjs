import { expect, test } from '@playwright/test';
import { createFictionalVault } from '../support/centile-live-fixture.mjs';
import { openPatientReminders, openReminderDetail } from '../support/gabinet-reminders-navigation.mjs';

test.use({serviceWorkers:'block', reducedMotion:'reduce'});
test('iPhone: dwa Wstecz z formularza wybranej sprawy po zmianie pacjenta', async ({page}) => {
  test.setTimeout(180_000);
  await page.route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort());
  const {frame, ids} = await createFictionalVault(page, {shell:true, waitForAccountReadyBeforeReload:true});
  const title = 'Fikcyjna kontrola mobilna B';
  const noteId = await frame.evaluate(async ({id,title}) => {
    const note = await window.VildaVault.savePatientNote({patientId:id,title,body:'Fikcyjne dane.',category:'reminder-contact',dueDateISO:'2025-01-03'});
    return note.id;
  }, {id:ids.b,title});
  await openPatientReminders(frame,ids.a);
  await openPatientReminders(frame,ids.b);
  const card = frame.locator('#vhomePatientRemindersSlot .vhome-reminders-card');
  await expect(card.getByText(title,{exact:true})).toBeVisible();
  await card.getByRole('button',{name:'Historia przypomnień',exact:true}).click();
  const modal = page.getByRole('dialog',{name:'Przypomnienia',exact:true});
  await modal.getByRole('tab',{name:'Do wykonania',exact:true}).click();
  const detail = await openReminderDetail(modal,noteId);
  await detail.getByRole('button',{name:'Oznacz jako wykonane',exact:true}).click();
  const form = page.locator('dialog.vhome-reminders-child-dialog');
  await expect(form).toBeVisible();
  async function goBack() {
    try { await page.goBack({waitUntil:'commit',timeout:2500}); }
    catch (error) { if (error.name !== 'TimeoutError') throw error; }
    await expect(page).toHaveURL(/\/app\.html#\/start$/);
  }
  await goBack();
  await expect(form).toHaveCount(0);
  await expect(detail.getByText(title,{exact:true})).toBeVisible();
  await goBack();
  await expect(modal).toHaveCount(0);
  await expect(card.getByText(title,{exact:true})).toBeVisible();
  expect(await frame.evaluate(async id => (await window.VildaVault.getPatientNote(id)).completedAtISO,noteId)).toBeFalsy();
});
