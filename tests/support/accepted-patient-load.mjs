import { expect } from '@playwright/test';
import { shellFrame } from './centile-live-fixture.mjs';

// Po odmowie przejścia poprzedni dokument pozostaje w pamięci. Sprawdzamy,
// czy powłoka rzeczywiście pokazała panel, z którego ma korzystać test.
export async function activeShellFrame(page, title) {
  await expect(page.locator(`iframe.app-pane[title="${title}"]`)).toBeVisible({ timeout: 30000 });
  const frame = await shellFrame(page, title);
  if (title !== 'Terminarz') await frame.waitForFunction(() => typeof window.applyLoadedData === 'function');
  return frame;
}

// Gdy test wymaga wczytania w konkretnej ramce (np. DocPro, podczas gdy
// lista powłoki otwiera się w Start), stosujemy operację z vilda_auth_ui.js.
// Samo zdarzenie patient-loaded nie potwierdza wczytania ani stanu zapisu.
export async function acceptPatientInForm(frame, patientId) {
  await frame.waitForFunction(() => window.VildaDataImportExport?.getSaveReadiness().ready
    && typeof window.applyLoadedData === 'function', null, { timeout: 30000 });
  await frame.evaluate(() => window.VildaDataImportExport.whenInitialMainSessionRestoreSettled());
  expect(await frame.evaluate(async id => {
    const api = window.VildaDataImportExport;
    const token = api.captureAcceptedPatientLoad({ patientId: id });
    if (!token) return false;
    const patient = await window.VildaVault.getPatient(id);
    if (token.prepareMeasurement && !await token.prepareMeasurement(patient)) return false;
    const snapshot = patient.snapshots[0];
    return api.runAcceptedPatientLoad(token, snapshot.payload, {
      apply: payload => window.applyLoadedData(payload),
      publish: detail => document.dispatchEvent(new CustomEvent('vilda:patient-loaded', {
        detail: { patientId: id, savedAtISO: snapshot.savedAtISO, snapshotCount: patient.snapshotCount,
          name: snapshot.payload.name, source: 'pick', ...detail },
      })),
    });
  }, patientId), 'formularz przyjął wybór osoby z sejfu').toBe(true);
  await expect.poll(() => frame.evaluate(() => ({
    panel: window._vildaCurrentPatientId,
    owner: window.VildaPanelPacjent.wlasciciel(),
    session: sessionStorage.getItem('vildaCurrentPatientId'),
    stale: window.VildaPanelPacjent.nieaktualny(),
  }))).toEqual({ panel: patientId, owner: patientId, session: patientId, stale: false });
}
