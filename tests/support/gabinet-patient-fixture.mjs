import { expect } from '@playwright/test';
import { createFictionalAccount, createFictionalVault, fictionalPatient, NOTE_B } from './centile-live-fixture.mjs';

export async function prepareGabinet(page) {
  await page.route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort());
  return createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
}

export async function createWorkspacePatient(page, payload, { shell, secondPatient = false }) {
  const frame = await createFictionalAccount(page, { shell, waitForAccountReadyBeforeReload: true });
  const second = secondPatient && fictionalPatient({ firstName: 'Beata', sex: 'F', age: 12, height: 150, weight: 41, note: NOTE_B });
  const { id, otherId } = await frame.evaluate(async ([patient, other]) => {
    const save = async record => (await window.VildaVault.savePatient(record, { dedup: false })).patientId;
    return { id: await save(patient), otherId: other ? await save(other) : null };
  }, [payload, second]);
  expect(id).toBeTruthy();
  if (secondPatient) { expect(otherId).toBeTruthy(); expect(otherId).not.toBe(id); }
  return { frame, id, otherId, payload };
}

// P-WIZYTA-ZMIANA-PACJENTA: przy otwartej wizycie wybór innej osoby zawsze pyta o zakończenie
// wizyty. `endOpenVisit` to dokładna nazwa przycisku, którą test świadomie wybiera; bez niej
// nieoczekiwane okno zatrzymuje test, zamiast zostać po cichu zamknięte.
export async function choosePatient(frame, firstName, { endOpenVisit = '' } = {}) {
  const start = frame.locator('#vhomeGabinetStart');
  const office = start.locator('[data-entry="office"]');
  const search = start.getByRole('searchbox');
  await expect(office.or(search).filter({ visible: true })).toBeVisible();
  if (await office.isVisible()) await office.click();
  await search.fill(firstName);
  await start.locator('#vgs-results').getByRole('button', { name: new RegExp(firstName) }).click();
  if (endOpenVisit) {
    const dialog = frame.getByRole('dialog', { name: /^(Najpierw zakończ otwartą wizytę|Zakończ wizytę, zanim otworzysz innego pacjenta)$/u });
    await expect(dialog).toBeVisible({ timeout: 15_000 });
    await dialog.getByRole('button', { name: endOpenVisit, exact: true }).click();
    await expect(dialog).toBeHidden();
  }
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
