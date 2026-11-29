import { expect } from '@playwright/test';
import { visibleChromeMenu } from './chrome-menu-fixture.mjs';

export async function openAnonymousForm(frame) {
  const needsEntry = await frame.evaluate(() =>
    window.VildaHomeGabinet?.isAvailable() && !window.VildaHomeGabinet.isRapidIntake());
  if (!needsEntry) return;
  await frame.locator('#vhomeGabinetStart [data-entry="rapid"]').click();
  await expect(frame.locator('#gbRapidTitle')).toBeVisible();
}

// Use the same directory on the landing page and in the shell. Two patients
// can have the same name, so select the directory row by its stored identity.
export async function openPatientOverview(frame, patientId, { beforeSelect, directoryAlreadyOpen = false } = {}) {
  const page = typeof frame.page === 'function' ? frame.page() : frame;
  if (!directoryAlreadyOpen) {
    const menu = await visibleChromeMenu(page);
    await menu.getByRole('button', { name: 'Baza pacjentów', exact: true }).click();
  }
  const isShell = typeof frame.page === 'function' && frame.parentFrame() !== null;
  // A clean DocPro switches to Start when opening the directory. With dirty
  // fields the directory stays above DocPro until the clinician chooses a row.
  async function foreground() {
    if (!isShell) return frame;
    const handle = await page.locator('iframe.app-pane:not([hidden])').elementHandle();
    return handle.contentFrame();
  }
  await page.waitForFunction(() => {
    const active = document.querySelector('iframe.app-pane:not([hidden])')?.contentDocument || document;
    return !!active.querySelector('.vilda-patient-database')?.getClientRects().length;
  });
  const source = await foreground();
  const directory = source.locator('.vilda-patient-database');
  // Returning from another tool may paint the directory before the native
  // writer has completed its restore. It must be able to assess unsaved data
  // for the visible source before the clinician selects another person.
  await source.waitForFunction(() => window.VildaSaveStatusIndicator.getCurrentDecision().ready &&
    !window.VildaDataImportExport.isMainSessionRestorePending() && !window.VildaDobAge?.restorePending() &&
    !window.__vildaPersistRestoring, null, { timeout: 45000 });
  await beforeSelect?.();
  await directory.locator(`.pt-row[data-patient-id="${patientId}"] .pt-row-open`).click();
  // Wait for the requested UUID even if a previous patient's heading remains
  // on screen. The protected change can ask for the source's unsaved data.
  for (;;) {
    const result = await page.waitForFunction(id => {
      const win = document.querySelector('iframe.app-pane:not([hidden])')?.contentWindow || window;
      const visible = selector => !!win.document.querySelector(selector)?.getClientRects().length;
      if (visible('.vug-backdrop')) return 'guard';
      if (!visible('.vilda-patient-database') && visible('#vhomeGabinetHeader') &&
          win.sessionStorage.getItem('vildaCurrentPatientId') === id) return 'overview';
      return false;
    }, patientId, { timeout: 45000 });
    if (await result.jsonValue() === 'overview') break;
    const guard = (await foreground()).getByRole('dialog', { name: /^Zapisać (wpisane dane|zmiany) przed wczytaniem/ });
    await guard.getByRole('button', { name: /^Odrzuć ((wpisane dane|dane|zmiany) i wczytaj|dane i obliczenie, wczytaj)/ }).click();
  }
  await frame.waitForFunction(id =>
    !!document.querySelector('#vhomePatientOverview > .vilda-auth-card')?.getClientRects().length &&
    sessionStorage.getItem('vildaCurrentPatientId') === id, patientId);
  // The patient heading appears before the native restore and its saved
  // reference finish. The unsaved-data guard must be ready for the next action.
  await frame.waitForFunction(() =>
    !window.VildaDataImportExport.getPatientLoadPresentation() &&
    window.VildaSaveStatusIndicator.getCurrentDecision().ready &&
    !window.VildaDataImportExport.isMainSessionRestorePending() &&
    !window.__vildaPersistRestoring
  );
}

export async function openVisitAnalysis(frame, choice, visitId) {
  const header = frame.locator('#vhomeGabinetHeader');
  const patientId = await frame.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'));
  let selectedVisitId;
  await frame.waitForFunction(() => {
    const id = sessionStorage.getItem('vildaCurrentPatientId');
    return id && !window.VildaHomeEncounter.state(id).busy &&
      window.VildaSaveStatusIndicator.getCurrentDecision().ready &&
      !window.VildaDataImportExport.getPatientLoadPresentation();
  });
  if (choice === 'new') {
    await header.getByRole('button', { name: 'Nowa wizyta', exact: true }).click();
  } else if (choice === 'restore') {
    await header.getByRole('tab', { name: 'Historia wizyt', exact: true }).click();
    const history = frame.locator('#vhomeVisitHistory');
    await history.getByRole('button', { name: 'Lista', exact: true }).click();
    const visits = history.locator('.vhs-list button[data-visit-id]');
    // The list is ordered newest first, even when several visits share a date.
    const selected = visitId ? visits.and(history.locator(`[data-visit-id="${visitId}"]`)) : visits.first();
    selectedVisitId = await selected.getAttribute('data-visit-id');
    await selected.click();
    await frame.locator('#vhomeVisitDetail').getByRole('button', { name: 'Edytuj wizytę', exact: true }).click();
  } else {
    throw new Error('Nieznany sposób otwarcia wizyty: ' + choice);
  }
  const requested = { patientId, mode: choice === 'new' ? 'new' : 'edit', visitId: selectedVisitId };
  const ready = ({ patientId, mode, visitId }) => {
    if (sessionStorage.getItem('vildaCurrentPatientId') !== patientId) return false;
    if (document.querySelector('.vug-backdrop')?.getClientRects().length) return 'guard';
    const encounter = window.VildaHomeEncounter.state(patientId);
    return !encounter.busy && encounter.mode === mode && encounter.visitId &&
      (!visitId || encounter.visitId === visitId) ? 'analysis' : false;
  };
  if (await (await frame.waitForFunction(ready, requested, { timeout: 45000 })).jsonValue() === 'guard') {
    const guard = frame.getByRole('dialog', { name: 'Zapisać zmiany w otwartej wizycie?' });
    const snapshots = () => frame.evaluate(async id => (await window.VildaVault.getPatient(id)).snapshots, patientId);
    const before = await snapshots();
    await guard.getByRole('button', { name: 'Odrzuć zmiany i przejdź dalej', exact: true }).click();
    await expect(guard).toBeHidden();
    await frame.waitForFunction(ready, requested, { timeout: 45000 });
    expect(await snapshots()).toEqual(before);
  }
  await header.getByRole('tab', { name: 'Analiza', exact: true }).click();
  await expect(header.getByRole('tab', { name: 'Analiza', exact: true })).toHaveAttribute('aria-selected', 'true');
  // Analysis is painted before the native DOB and measurement pairing have
  // finished. The clinical tools check those ownership and restore boundaries.
  await frame.waitForFunction(id => window.VildaPanelPacjent.wlasciciel() === id &&
    !window.VildaDataImportExport.isMainSessionRestorePending() &&
    !window.VildaPersistence.isAutosaveSuppressed() && !window.VildaDobAge.restorePending() &&
    !window.__vildaPersistRestoring && !window.__vildaLustroWpis, patientId);
}

// A fresh Start presents the restored patient in Overview. Opening this tab
// reveals the resumed visit without applying its saved payload over a draft.
export async function showResumedVisitAnalysis(frame) {
  if (await frame.locator('#weight').isVisible()) return;
  const tab = frame.locator('#vhomeGabinetHeader').getByRole('tab', { name: 'Analiza', exact: true });
  await tab.click();
  await expect(tab).toHaveAttribute('aria-selected', 'true');
  await expect(frame.locator('#weight')).toBeVisible();
}
