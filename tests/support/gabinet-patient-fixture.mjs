import { expect } from '@playwright/test';
import { createFictionalVault } from './centile-live-fixture.mjs';

export async function prepareGabinet(page) {
  await page.route('**/*', route => {
    const { hostname, protocol } = new URL(route.request().url());
    return hostname === '127.0.0.1' || ['data:', 'blob:'].includes(protocol) ? route.continue() : route.abort();
  });
  return createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
}

export async function choosePatient(frame, firstName) {
  const start = frame.locator('#vhomeGabinetStart');
  const office = start.locator('[data-entry="office"]');
  const search = start.getByRole('searchbox');
  await expect(office.or(search).filter({ visible: true })).toBeVisible();
  if (await office.isVisible()) await office.click();
  await search.fill(firstName);
  await start.locator('#vgs-results').getByRole('button', { name: new RegExp(firstName) }).click();
  await frame.waitForFunction(() => {
    const card = document.querySelector('#vhomePatientOverview > .vilda-auth-card .vhome-native-patient-card');
    return card?.getClientRects().length && card.dataset.homePatientId === sessionStorage.getItem('vildaCurrentPatientId');
  }, undefined, { timeout: 0 });
  await expect(frame.locator('#vhomePatientOverview > .vilda-auth-card')).toBeVisible();
  await expect(frame.locator('#vhomeGabinetHeader')).toContainText(firstName);
}

export async function showRestoredAnalysis(frame) {
  const header = frame.locator('#vhomeGabinetHeader');
  await expect(header).toBeVisible({ timeout: 30_000 });
  await header.getByRole('tab', { name: 'Analiza', exact: true }).click();
  await expect(frame.locator('.main-content')).toHaveAttribute('data-vhome-screen', 'analysis');
}

export async function startAnonymousMeasurement(frame) {
  await frame.locator('#vhomeGabinetStart [data-entry="rapid"]').click();
  await expect(frame.locator('.main-content')).toHaveAttribute('data-vhome-screen', 'rapid');
  expect(await frame.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBeNull();
}
