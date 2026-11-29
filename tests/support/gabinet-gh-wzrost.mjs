import { expect } from '@playwright/test';
import { loadPatient, readyForPatient } from './centile-live-fixture.mjs';

export async function wczytajWizyteWzrostowa(frame, payload) {
  await readyForPatient(frame);
  const id = await frame.evaluate(async data => (await window.VildaVault.savePatient(data, { dedup: false })).patientId, payload);
  await loadPatient(frame, id, 'restore');
  await frame.waitForFunction(id => {
    const encounter = window.VildaHomeEncounter.state(id);
    return encounter.mode === 'edit' && !encounter.busy && sessionStorage.getItem('vildaCurrentPatientId') === id
      && window.VildaSaveStatusIndicator.getCurrentDecision().ready
      && !window.VildaDataImportExport.getPatientLoadPresentation()
      && !window.VildaDataImportExport.isMainSessionRestorePending()
      && !window.VildaPersistence.isAutosaveSuppressed() && !window.VildaDobAge.restorePending()
      && !window.__vildaSuspendIntakeUserReset && Number(window.__vildaLoadInFlightUntil || 0) <= Date.now();
  }, id);
  await expect(frame.locator('#vhomeGrowthCard')).toBeVisible();
  return id;
}

export async function otworzPomiaryWzrostu(frame) {
  await frame.locator('[data-growth-open="data"]').click();
  const dialog = frame.getByRole('dialog', { name: 'Zaawansowane obliczenia wzrostowe', exact: true });
  await expect(dialog).toBeVisible();
  return dialog;
}

export async function przyciskPunktuGh(dialog, sourceIndex) {
  const row = dialog.locator(`[data-growth-source-index="${sourceIndex}"]`);
  const key = await row.getAttribute('data-growth-row');
  return dialog.locator(`[data-growth-gh="${key}"]`);
}
