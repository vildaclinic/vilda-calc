import { expect } from '@playwright/test';
import { openPatientOverview } from './gabinet-visit-navigation.mjs';

export async function openPatientReminders(frame, patientId) {
  await openPatientOverview(frame, patientId);
  const overview = frame.locator('#vhomePatientOverview');
  const tabs = overview.locator('select.vhome-b1-mobile-select');
  if (await tabs.isVisible()) await tabs.selectOption('reminders');
  else await overview.getByRole('tab', {name:'Przypomnienia', exact:true}).click();
  await expect(overview.locator('#vhomePatientRemindersSlot .vhome-reminders-card')).toBeVisible();
}
