import { expect } from '@playwright/test';
import { closeChromeMenu, visibleChromeMenu } from './chrome-menu-fixture.mjs';

// Unlocking and restoring an encrypted chart can take over a minute on
// mobile WebKit. Each caller's test budget still bounds the whole flow.
const restoreTimeout = 90_000;

// P-NAGLOWKI-TELEFON-A: on a phone (≤ 680 px) the card header no longer repeats the patient
// popover of the app header. „Gabinet”, „Nowa wizyta”, „Zakończ wizytę”, „Edytuj wizytę z …” and
// „Zamknij kartę pacjenta” are there only. A test that needs one of these actions runs it where
// the clinician finds it at the current width.
export const cardHeaderCompact = frame => frame.evaluate(() => matchMedia('(max-width: 680px)').matches);

// A standalone page passes the Page itself; the shell passes the Start pane's Frame.
export const ownerPage = frame => typeof frame.mainFrame === 'function' ? frame : frame.page();

export async function openPatientPopover(frame) {
  const page = ownerPage(frame);
  const popover = page.getByRole('dialog', { name: 'Pacjent i wizyta', exact: true });
  if (!await popover.isVisible()) await page.locator('#vildaHeaderSaveStatus').click();
  await expect(popover).toBeVisible();
  return popover;
}

// W DocPro akcję udostępnia powłoka. Zawsze klikamy widoczną kontrolkę,
// także po zapisie wykonanym w wysuwanym menu telefonu lub tabletu.
export async function finishDocProVisit(docpro) {
  const page = ownerPage(docpro);
  let finish;
  if (await page.locator('aside.sidebar-v2 .sidebar-inner').isVisible()) {
    const toggle = page.locator('#docproVisitToggleSidebar');
    if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click();
    finish = page.locator('#docproVisitMenuSidebar').getByRole('button', { name: 'Zakończ wizytę', exact: true });
  } else {
    await closeChromeMenu(page);
    finish = (await openPatientPopover(docpro)).locator('[data-vsp-action="finish"]');
  }
  await expect(finish).toBeVisible();
  await expect(finish).toHaveAccessibleName(/^Zakończ wizytę/u);
  await expect(finish).toBeEnabled({ timeout: 15_000 });
  await finish.click();
}

// key: start | finish | edit | close, as the popover names its actions.
export async function runCardAction(frame, key) {
  if (await cardHeaderCompact(frame)) {
    const popover = await openPatientPopover(frame);
    await popover.locator(`[data-vsp-action="${key}"]`).click();
    return;
  }
  const header = frame.locator('#vhomeGabinetHeader');
  if (key === 'start') return header.getByRole('button', { name: 'Nowa wizyta', exact: true }).click();
  if (key === 'finish') return header.getByRole('button', { name: 'Zakończ wizytę', exact: true }).click();
  await header.getByRole('button', { name: 'Opcje', exact: true }).click();
  if (key === 'edit') return header.locator('[data-edit-visit]').click();
  if (key === 'close') return header.locator('#gbVisitActions').getByRole('button', { name: 'Zamknij kartę pacjenta', exact: true }).click();
  throw new Error('Nieznane działanie karty: ' + key);
}

export async function openAnonymousForm(frame) {
  const needsEntry = await frame.evaluate(() =>
    window.VildaHomeGabinet?.isAvailable() && !window.VildaHomeGabinet.isRapidIntake());
  if (!needsEntry) return;
  await frame.locator('#vhomeGabinetStart [data-entry="rapid"]').click();
  await expect(frame.locator('#gbRapidTitle')).toBeVisible();
  // Entering Rapid clears the previous patient. Wait until that real clear
  // has released the native clinical controls and their autosave listeners.
  await frame.waitForFunction(() => window.VildaPubertyAssessmentState?.canEdit()
    && !window.VildaDataImportExport.isMainSessionAutosavePaused());
}

// Use the same directory on the landing page and in the shell. Two patients
// can have the same name, so select the directory row by its stored identity.
export async function openPatientOverview(frame, patientId, { beforeSelect, directoryAlreadyOpen = false, discardUnboundForm = false } = {}) {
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
    !window.__vildaPersistRestoring, null, { timeout: restoreTimeout });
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
    }, patientId, { timeout: restoreTimeout });
    if (await result.jsonValue() === 'overview') break;
    // P-WIZYTA-ZMIANA-PACJENTA: an open visit is ended in one dialog; like the
    // ordinary guard below, this helper ends it without saving.
    const visit = (await foreground()).getByRole('dialog', { name: /^(Najpierw zakończ otwartą wizytę|Zakończ wizytę, zanim otworzysz innego pacjenta)$/ });
    if (await visit.isVisible()) {
      await visit.getByRole('button', { name: /^(Odrzuć zmiany i przejdź|Zakończ wizytę i przejdź|Zamknij szkic i przejdź)$/ }).click();
      await visit.waitFor({ state: 'hidden', timeout: restoreTimeout });
      continue;
    }
    // After an update Start can still have an independent form when the
    // caller cleared DocPro. Confirm only a requested discard of that form.
    if (discardUnboundForm) {
      const unbound = (await foreground()).getByRole('dialog', { name: /^Odrzucić niezapisany formularz pacjenta / });
      if (await unbound.isVisible()) {
        await expect(unbound).toContainText('(bez otwartej karty)');
        await unbound.getByRole('button', { name: 'Odrzuć formularz i wczytaj', exact: true }).click();
        await unbound.waitFor({ state: 'hidden', timeout: restoreTimeout });
        continue;
      }
    }
    const guard = (await foreground()).getByRole('dialog', { name: /^Zapisać (wpisane dane|zmiany) przed wczytaniem/ });
    await guard.getByRole('button', { name: /^Odrzuć ((wpisane dane|dane|zmiany) i wczytaj|dane i obliczenie, wczytaj)/ }).click();
  }
  await frame.waitForFunction(id =>
    !!document.querySelector('#vhomePatientOverview > .vilda-auth-card')?.getClientRects().length &&
    sessionStorage.getItem('vildaCurrentPatientId') === id, patientId, { timeout: restoreTimeout });
  // The patient heading appears before the native restore and its saved
  // reference finish. The unsaved-data guard must be ready for the next action.
  await frame.waitForFunction(() =>
    !window.VildaDataImportExport.getPatientLoadPresentation() &&
    window.VildaSaveStatusIndicator.getCurrentDecision().ready &&
    !window.VildaDataImportExport.isMainSessionRestorePending() &&
    !window.__vildaPersistRestoring
  );
}

export async function expectPatientChipStatus(page, presentation) {
  const titles = {
    draft: 'Szkic wizyty czeka na pierwszy zapis w historii.',
    saved: /Dane pacjenta zapisane/u,
    dirty: /Niezapisane zmiany/u,
  };
  // A draft without edits still matches the native reference. Its title says
  // that this visit has yet to appear in the history of the existing patient.
  const state = presentation === 'draft' ? 'saved' : presentation;
  const chip = page.locator('#vildaPatientChip');
  await expect(chip).toHaveClass(new RegExp(`vilda-save-state--${state}(?:\\s|$)`, 'u'));
  await expect(chip).toHaveAttribute('title', titles[presentation]);
}

export async function expectWorkingVisit(owner, patientId, choice) {
  const { panelOwner, visit, history } = await owner.evaluate(async id => ({
    panelOwner: window.VildaPanelPacjent.wlasciciel(),
    visit: window.VildaHomeEncounter.state(id),
    history: (await window.VildaVault.getPatientVisits(id)).map(({ visitId, snapshotId }) => ({ visitId, snapshotId })),
  }), patientId);
  expect(panelOwner).toBe(patientId);
  expect(visit.visitId).toBeTruthy();
  if (choice === 'new') {
    expect(visit.mode).toBe('new');
    expect(visit.snapshotId).toBeNull();
    expect(history.map(row => row.snapshotId)).toContain(visit.sourceSnapshotId);
    expect(history.map(row => row.visitId)).not.toContain(visit.visitId);
  } else {
    expect(visit.mode).toBe('edit');
    expect(history).toContainEqual({ visitId: visit.visitId, snapshotId: visit.snapshotId });
  }
  return visit.visitId;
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
  async function selectHistoryVisit(id) {
    await header.getByRole('tab', { name: 'Historia wizyt', exact: true }).click();
    const history = frame.locator('#vhomeVisitHistory');
    await history.getByRole('button', { name: 'Lista', exact: true }).click();
    const visits = history.locator('.vhs-list button[data-visit-id]');
    // The list is ordered newest first, even when several visits share a date.
    const selected = id ? visits.and(history.locator(`[data-visit-id="${id}"]`)) : visits.first();
    const selectedId = await selected.getAttribute('data-visit-id');
    await selected.click();
    return selectedId;
  }
  if (choice === 'new') {
    const editing = await frame.evaluate(id => window.VildaHomeEncounter.state(id).mode === 'edit', patientId);
    if (editing) {
      // Reopening an active edit from the directory preserves it. The history
      // detail offers a new visit and presents the usual unsaved-data guard.
      await selectHistoryVisit(visitId);
      await frame.locator('#vhomeVisitDetail').getByRole('button', { name: 'Rozpocznij nową wizytę', exact: true }).click();
    } else {
      await runCardAction(frame, 'start');
    }
  } else if (choice === 'restore') {
    // The directory normally opens the latest saved visit read-only. Its
    // versioned Edit action avoids rendering the same visit twice. An
    // explicitly requested historical visit must still be selected by UUID.
    const displayedLatest = !visitId && await frame.evaluate(async id => {
      const displayed = window.VildaHomeEncounter.state(id);
      if (displayed.mode !== 'browse' || !displayed.snapshotId) return null;
      const [latest] = await window.VildaVault.getPatientVisits(id);
      return latest?.patientId === id && latest.visitId === displayed.visitId &&
        latest.snapshotId === displayed.snapshotId ? displayed.visitId : null;
    }, patientId);
    if (displayedLatest) {
      selectedVisitId = displayedLatest;
      await runCardAction(frame, 'edit');
    } else {
      selectedVisitId = await selectHistoryVisit(visitId);
      await frame.locator('#vhomeVisitDetail').getByRole('button', { name: 'Edytuj wizytę', exact: true }).click();
    }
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
  const snapshots = () => frame.evaluate(async id => (await window.VildaVault.getPatient(id)).snapshots, patientId);
  let beforeDiscard;
  while (await (await frame.waitForFunction(ready, requested, { timeout: restoreTimeout })).jsonValue() === 'guard') {
    // The native form and the open visit can each require a decision.
    // Observe both prompts and verify that discarding never saved a revision.
    const guard = frame.getByRole('dialog', { name: /^Zapisać (zmiany w otwartej wizycie|(?:wpisane dane|zmiany) przed wczytaniem)\?$/ });
    const presented = await guard.elementHandle();
    beforeDiscard ??= await snapshots();
    await guard.getByRole('button', { name: /^Odrzuć (zmiany i przejdź dalej|(?:wpisane dane|dane|zmiany) i wczytaj|dane i obliczenie, wczytaj)$/ }).click();
    await presented.waitForElementState('hidden');
  }
  if (beforeDiscard) expect(await snapshots()).toEqual(beforeDiscard);
  await header.getByRole('tab', { name: 'Analiza', exact: true }).click();
  await expect(header.getByRole('tab', { name: 'Analiza', exact: true })).toHaveAttribute('aria-selected', 'true');
  // Analysis is painted before the native DOB and measurement pairing have
  // finished. The clinical tools check those ownership and restore boundaries.
  await frame.waitForFunction(id => window.VildaPanelPacjent.wlasciciel() === id &&
    !window.VildaDataImportExport.isMainSessionRestorePending() &&
    !window.VildaPersistence.isAutosaveSuppressed() && !window.VildaDobAge.restorePending() &&
    !window.__vildaPersistRestoring && !window.__vildaLustroWpis, patientId);
}

// A resumed draft opens in Overview. A completed saved encounter can instead
// return to the launcher. Only a caller editing confirmed saved data may
// explicitly reopen that same patient's visit from the directory.
export async function showResumedVisitAnalysis(frame, savedChoice) {
  if (await frame.locator('#weight').isVisible()) return;
  const tab = frame.locator('#vhomeGabinetHeader').getByRole('tab', { name: 'Analiza', exact: true });
  const landing = frame.locator('#vhomeGabinetStart [data-entry="office"]');
  if (savedChoice) await expect(tab.or(landing).filter({ visible: true })).toBeVisible();
  if (savedChoice && await landing.isVisible()) {
    const state = await frame.evaluate(() => ({ id: sessionStorage.getItem('vildaCurrentPatientId'),
      decision: window.VildaSaveStatusIndicator.getCurrentDecision() }));
    expect(state.id).toBeTruthy();
    expect(state.decision).toMatchObject({ ready: true, state: 'saved' });
    await openPatientOverview(frame, state.id);
    await openVisitAnalysis(frame, savedChoice);
  } else {
    await tab.click();
    await expect(tab).toHaveAttribute('aria-selected', 'true');
  }
  await expect(frame.locator('#weight')).toBeVisible();
}
