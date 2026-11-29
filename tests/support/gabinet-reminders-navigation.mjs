import { expect } from '@playwright/test';
import { openPatientOverview } from './gabinet-visit-navigation.mjs';

export async function openPatientReminders(frame, patientId) {
  await openPatientOverview(frame, patientId);
  const overview = frame.locator('#vhomePatientOverview');
  const tabs = overview.locator('select.vhome-b1-mobile-select');
  const reminders = overview.getByRole('tab', {name:'Przypomnienia', exact:true});
  await expect(tabs.or(reminders).filter({visible:true})).toBeVisible({timeout:30_000});
  if (await tabs.isVisible()) await tabs.selectOption('reminders');
  else await reminders.click();
  // The native card registers after confirming the selected patient's record and DOB.
  const card = overview.locator('#vhomePatientRemindersSlot .vhome-reminders-card');
  await expect(card).toBeVisible({timeout:30_000});
}

export async function openReminderDetail(dialog, noteId) {
  const entry = dialog.locator(`.vhome-reminders-full-entry [data-note-id="${noteId}"]`);
  await entry.click();
  await expect(entry).toHaveAttribute('aria-current', 'true');
  const detail = dialog.locator('.vb22-layout > .vb22-detail');
  await expect(detail).toBeVisible();
  return detail;
}
