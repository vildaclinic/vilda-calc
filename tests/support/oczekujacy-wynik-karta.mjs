import { expect } from '@playwright/test';
import { openPatientOverview } from './gabinet-visit-navigation.mjs';
import { wybierzZakladkeKarty, czekajNaBadania } from './karta-czekanie.mjs';

export async function otworzBadaniaGabinetu(frame, patientId) {
  await openPatientOverview(frame, patientId);
  await wybierzZakladkeKarty(frame, 'lab');
  await czekajNaBadania(frame);
  expect(await frame.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(patientId);
}

export async function czekajNaWynikOczekujacy(lab, patientId) {
  await lab.waitForLoadState('load');
  await lab.waitForFunction(id => window.VildaLabPendingResult && window.VildaVault?.isUnlocked() &&
    window.VildaAuthUI?.isBootReady() && sessionStorage.getItem('vildaCurrentPatientId') === id, patientId);
}
