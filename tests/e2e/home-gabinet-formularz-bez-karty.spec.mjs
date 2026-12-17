import { test, expect } from '@playwright/test';
import { createFictionalVault, fictionalPatient, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { choosePatient } from '../support/gabinet-patient-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';

// P-FORMULARZ-BEZ-KARTY (owner decision 2026-12-02): the form holds the data of a
// kartoteka patient while no card is open. The status must not call it a new
// patient, Clear must reach it from Start, Dokumenty and the classic save stay
// closed, and the guard offers no "Zapisz nowego" (it would duplicate the patient).
// The card can be reopened only once the vault confirms its record. Fictional data only.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.setTimeout(180_000);

const UNBOUND_TITLE = 'Formularz pacjenta Fikcyjny Antoni bez otwartej karty. Nie można go zapisać — wyczyść formularz albo wybierz pacjenta z listy.';
const DOCUMENTS_REASON = 'Dokumenty wymagają otwartej karty pacjenta.';

async function offline(page) {
  await page.route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort());
}

// Antoni's card, a new visit and an unsaved height in its analysis.
async function dirtyAntoni(page) {
  await offline(page);
  const { frame, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
  const header = frame.locator('#vhomeGabinetHeader');
  await choosePatient(frame, 'Antoni');
  await header.getByRole('button', { name: 'Nowa wizyta', exact: true }).click();
  await header.getByRole('tab', { name: 'Analiza', exact: true }).click();
  await frame.locator('#height').fill('154');
  await frame.locator('#height').blur();
  await frame.waitForFunction(() => window.VildaSaveStatusIndicator.getCurrentDecision().state === 'dirty');
  // The unsaved height reaches the tab's shared form state (as after any pause) before the card goes.
  await frame.evaluate(() => window.vildaPersistFlushNow({ force: true }));
  return { frame, ids };
}

function vaultRecords(frame) {
  return frame.evaluate(async () => {
    const vault = window.VildaVault, patients = await vault.listPatients();
    const rows = await Promise.all(patients.map(async ({ patientId }) =>
      [patientId, (await vault.getPatientVisits(patientId)).map(row => [row.visitId, row.snapshotId, row.rev])]));
    return Object.fromEntries(rows.sort(([a], [b]) => a.localeCompare(b)));
  });
}

async function docProPane(page) {
  await page.evaluate(() => window.VildaShell.navigate('docpro'));
  await expect(page.locator('iframe.app-pane[title="DocPro"]')).toBeVisible();
  const docpro = await shellFrame(page, 'DocPro');
  await useSavedFixturePlan(docpro);
  return docpro;
}

async function startPane(page) {
  await page.evaluate(() => window.VildaShell.navigate('start'));
  await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible();
  return shellFrame(page, 'Start');
}

// The menu row and the header chip (hidden by CSS on a desktop, painted all the same).
async function expectUnboundStatus(page, pane) {
  await expect.poll(() => pane.evaluate(() => window.VildaSaveStatusIndicator.getUnboundForm()?.name)).toBe('Fikcyjny Antoni');
  expect(await pane.evaluate(() => window.VildaSaveStatusIndicator.getState())).toBe('new_patient');
  const menu = await visibleChromeMenu(page);
  const status = menu.locator('[data-menu-save-status]');
  await expect(status).toHaveAttribute('data-save-state', 'unbound');
  await expect(status.locator('[data-menu-save-label]')).toHaveText('Formularz bez karty');
  await expect(status).toHaveAttribute('title', UNBOUND_TITLE);
  const chip = page.locator('[data-header-save-status]').first();
  await expect(chip).toHaveAttribute('data-save-state', 'unbound');
  await expect(chip.locator('[data-header-save-label]')).toHaveText('Bez karty');
  await expect(chip).toHaveAttribute('aria-label', UNBOUND_TITLE);
  await expect(menu.locator('[data-menu-patient-name]')).toHaveText('Wybierz pacjenta');
  await expect(menu.locator('[data-menu-save-status]')).not.toContainText('Nowy pacjent');
  return menu;
}

async function expectDocumentsClosed(page) {
  const documents = page.locator('#patientDocumentsBtnSidebar');
  await expect(documents).toHaveAttribute('aria-disabled', 'true');
  await expect(documents).toHaveAttribute('data-tip', DOCUMENTS_REASON);
}

async function openStatusPopover(page) {
  const menu = await visibleChromeMenu(page);
  await menu.locator('[data-menu-save-status]').click();
  const popover = page.locator('.vilda-save-popover');
  await expect(popover).toBeVisible();
  await expect(popover.locator('.vsp-hero-title')).toHaveText('Formularz bez karty');
  await expect(popover.locator('.vsp-hero-sub')).toHaveText('W formularzu są dane pacjenta Fikcyjny Antoni, ale jego karta nie jest otwarta. Bez karty nie zapiszesz tych danych.');
  return popover;
}

test('a deleted, unsaved kartoteka patient leaves a form without a card: honest status, Clear from Start, no Dokumenty and no duplicate save', async ({ page }) => {
  const { frame: start, ids } = await dirtyAntoni(page);
  await start.evaluate(id => window.VildaVault.removePatient(id), ids.a);
  expect(await start.evaluate(id => window.VildaVault.getPatient(id), ids.a)).toBeNull();
  const records = await vaultRecords(start);
  expect(Object.keys(records)).toEqual([ids.b]);

  // The missing card prevents confirming the shared draft. Navigation must
  // stop before another form takes over that unconfirmed copy.
  await page.evaluate(() => window.VildaShell.navigate('docpro'));
  await start.waitForFunction(() => window.VildaDataImportExport.hasUnconfirmedMainSessionWrite());
  await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible();
  await expect(page.locator('iframe.app-pane[title="DocPro"]')).not.toBeVisible();
  await expect(page).toHaveURL(/#\/start$/u);
  await expect(start.locator('#height')).toHaveValue('154');
  await expectDocumentsClosed(page);
  expect(await vaultRecords(start)).toEqual(records);
  const again = start;
  const menu = await expectUnboundStatus(page, again);
  const clear = menu.locator('[data-menu-clear]');
  await expect(clear).toBeEnabled();
  await expect(clear).toHaveText('Wyczyść');
  await expect(clear).toHaveAttribute('data-clear-mode', 'unbound');
  await expect(clear).toHaveAttribute('title', 'Wyczyść formularz pacjenta Fikcyjny Antoni (karta pacjenta nie jest otwarta)');

  // The record is gone: the popover never offers its card.
  const popover = await openStatusPopover(page);
  await page.waitForTimeout(500);
  await expect(popover.locator('[data-vilda-open-unbound-card], [data-vilda-open-card]')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(popover).toBeHidden();

  // The closing status popover must release Clear even without another
  // save or navigation event after its exit animation.
  const afterClose = (await visibleChromeMenu(page)).locator('[data-menu-clear]');
  await expect(afterClose).toHaveAttribute('data-clear-mode', 'unbound');
  await expect(afterClose).toBeEnabled();
  await afterClose.click();
  const guard = again.getByRole('dialog', { name: 'Odrzucić niezapisany formularz pacjenta Fikcyjny Antoni?' });
  await expect(guard).toBeVisible();
  await expect(guard).toContainText('Formularz bez otwartej karty');
  await expect(guard).toContainText('Dane w formularzu pochodzą z karty pacjenta, ale karta nie jest otwarta, więc nie można ich zapisać. Wyczyszczenie pól je usunie.');
  await expect(guard).toContainText('W formularzu: Fikcyjny Antoni (bez otwartej karty)');
  await expect(guard.getByRole('button', { name: /Zapisz/ })).toHaveCount(0);
  await guard.getByRole('button', { name: 'Anuluj', exact: true }).click();
  await expect(guard).toBeHidden();
  await expect(start.locator('#height')).toHaveValue('154');
  expect(await vaultRecords(start)).toEqual(records);
  await afterClose.click();
  await expect(guard).toBeVisible();
  await guard.getByRole('button', { name: 'Odrzuć formularz i wyczyść', exact: true }).click();
  await expect(guard).toBeHidden();

  // Both documents are empty; nothing was saved and nothing new was created.
  await expect.poll(() => again.evaluate(() => window.VildaSaveStatusIndicator.getState())).toBe('hidden');
  expect(await again.evaluate(() => [document.getElementById('height').value, window.lastLoadedData ?? null,
    sessionStorage.getItem('vildaCurrentPatientId')])).toEqual(['', null, null]);
  const cleared = await docProPane(page);
  await expect(cleared.locator('#height')).toHaveValue('');
  await expect.poll(() => cleared.evaluate(() => [window.lastLoadedData ?? null, window.VildaSaveStatusIndicator.getState(),
    window.VildaSaveStatusIndicator.getUnboundForm()])).toEqual([null, 'hidden', null]);
  for (const pane of [again, cleared]) {
    for (const field of ['#name', '#firstName', '#lastName', '#dobInput']) await expect(pane.locator(field)).toHaveValue('');
  }
  await expect(cleared.getByText('Z kartoteki').filter({ visible: true })).toHaveCount(0);
  await expect((await visibleChromeMenu(page)).locator('[data-menu-save-status] [data-menu-save-label]')).not.toHaveText('Formularz bez karty');
  expect(await vaultRecords(cleared)).toEqual(records);
});

test('DocPro keeps the unsaved form but blocks Save and Documents if the open card disappears', async ({ page }) => {
  const { frame, ids } = await dirtyAntoni(page);
  const docpro = await docProPane(page);
  await expect(docpro.locator('#height')).toHaveValue('154');
  await frame.evaluate(id => window.VildaVault.removePatient(id), ids.a);
  await expectUnboundStatus(page, docpro);
  await expectDocumentsClosed(page);
  await expect(docpro.locator('[data-docpro-clear-label]')).toHaveText('Wyczyść formularz');
  await expect(docpro.locator('#saveDataBtnSidebar')).toHaveAttribute('aria-disabled', 'true');
  await expect(docpro.locator('#height')).toHaveValue('154');
  expect(Object.keys(await vaultRecords(docpro))).toEqual([ids.b]);
});

test('a form whose card ID was lost keeps the record: the card is offered after the vault check and its load discards the form', async ({ page }) => {
  const { frame: start, ids } = await dirtyAntoni(page);
  const records = await vaultRecords(start);
  // The card's ID disappears from the tab while its form stays, as in an
  // interrupted restore. Nothing is deleted in the vault.
  await page.evaluate(() => {
    const panes = [window, ...[...document.querySelectorAll('iframe.app-pane')].map(frame => frame.contentWindow)];
    for (const pane of panes) pane._vildaCurrentPatientId = null;
    sessionStorage.removeItem('vildaCurrentPatientId');
    for (const pane of panes) pane.document.dispatchEvent(new pane.CustomEvent('vilda:persist-restored'));
  });
  const menu = await expectUnboundStatus(page, start);
  await expect(start.locator('#height')).toHaveValue('154');
  await expectDocumentsClosed(page);
  await expect(menu.locator('[data-menu-clear]')).toBeEnabled();
  await expect(menu.locator('[data-menu-clear]')).toHaveText('Wyczyść');
  await expect(menu.locator('[data-menu-clear]')).toHaveAttribute('data-clear-mode', 'unbound');

  const popover = await openStatusPopover(page);
  const offer = popover.locator('[data-vilda-open-unbound-card]');
  await expect(offer).toBeVisible();
  await expect(offer).toContainText('Otwórz kartę pacjenta');
  await expect(offer).toContainText('Fikcyjny Antoni · z kartoteki');
  // Reading the offer binds nothing.
  expect(await start.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBeNull();
  await offer.click();

  const guard = start.getByRole('dialog', { name: 'Odrzucić niezapisany formularz pacjenta Fikcyjny Antoni?' });
  await expect(guard).toBeVisible();
  await expect(guard).toContainText('Wczytanie innego pacjenta je usunie.');
  await expect(guard.getByRole('button', { name: /Zapisz/ })).toHaveCount(0);
  await guard.getByRole('button', { name: 'Odrzuć formularz i wczytaj', exact: true }).click();
  await expect(guard).toBeHidden();

  // The card opens from its record; the unsaved height is discarded, never bound.
  await start.waitForFunction(id => sessionStorage.getItem('vildaCurrentPatientId') === id, ids.a);
  await expect(start.locator('#vhomeGabinetHeader')).toContainText('Antoni');
  await expect.poll(() => start.evaluate(() => window.VildaSaveStatusIndicator.getUnboundForm())).toBeNull();
  expect(await start.evaluate(() => document.getElementById('height').value)).not.toBe('154');
  expect(await vaultRecords(start)).toEqual(records);
});

test('reverse: a typed new patient stays "Nowy pacjent" and a JSON file is not a form without a card', async ({ page }) => {
  await offline(page);
  const { frame: start } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
  const records = await vaultRecords(start);

  // A typed new patient in DocPro still has no card. Start can offer recovery, never a hidden form discard.
  const docpro = await docProPane(page);
  await docpro.locator('#lastName').fill('Fikcyjna');
  await docpro.locator('#firstName').fill('Nowa');
  await docpro.locator('#age').fill('9');
  await docpro.locator('#weight').fill('30');
  await docpro.locator('#height').fill('133');
  await docpro.locator('#height').blur();
  await expect.poll(() => docpro.evaluate(() => window.VildaSaveStatusIndicator.getState())).toBe('new_patient');
  expect(await docpro.evaluate(() => window.VildaSaveStatusIndicator.getUnboundForm())).toBeNull();
  let menu = await visibleChromeMenu(page);
  await expect(menu.locator('[data-menu-save-status]')).toHaveAttribute('data-save-state', 'new');
  await expect(menu.locator('[data-menu-save-status] [data-menu-save-label]')).toHaveText('Nowy pacjent');
  await expect(page.locator('#patientDocumentsBtnSidebar')).not.toHaveAttribute('data-tip', DOCUMENTS_REASON);
  await expect(docpro.locator('[data-docpro-clear-label]')).not.toHaveText('Wyczyść formularz');
  await startPane(page);
  menu = await visibleChromeMenu(page);
  await expect(menu.locator('[data-menu-save-status] [data-menu-save-label]')).toHaveText('Nowy pacjent');
  await expect(menu.locator('[data-menu-clear]')).toBeDisabled();
  await expect(menu.locator('[data-menu-clear]')).toHaveText('Wyczyść');
  await expect(menu.locator('[data-menu-clear]')).toHaveAttribute('data-clear-mode', 'blocked');
  await expect(page.locator('#vildaClearRecovery')).toBeHidden();

  // A JSON file exported on another device names that device's card. Importing
  // it is an independent form, never a form without a card, in either pane.
  const json = await docProPane(page);
  await json.evaluate(() => window.clearAllData());
  await json.waitForFunction(() => !window.VildaPersistence.isClearInProgress());
  const file = fictionalPatient({ firstName: 'Plikowa', sex: 'F', age: 11, height: 141, weight: 35 });
  file.visit = { version: 1, visitId: '01dfee4f-4bcb-8838-a053-af46344bb4f2', patientId: 'fikcyjna-karta-z-innego-urzadzenia',
    clinicalDateISO: '2026-06-17', createdAtISO: '2026-06-17T00:00:00.000Z', origin: 'legacy-inferred', dateSource: 'measuredAt' };
  await json.evaluate(payload => new Promise((resolve, reject) => {
    const blob = new File([JSON.stringify(payload)], 'fikcyjny-plik.json', { type: 'application/json' });
    window.VildaDataImportExport.handleFile({ target: { files: [blob], value: 'fikcyjny-plik.json' } },
      { applyLoadedData: window.applyLoadedData, onLoaded: resolve, onError: reject });
  }), file);
  await json.waitForFunction(() => window.VildaInit?.isInitialized('app:professional-module'));
  const confirm = json.locator('#professionalConfirmBtn');
  if (await confirm.isVisible()) await confirm.click();
  await expect(json.locator('#professionalOverlay')).toBeHidden();
  page.once('dialog', dialog => dialog.accept());
  await json.getByRole('button', { name: 'Odtwórz zapisany stan', exact: true }).click();
  await expect(json.locator('#height')).toHaveValue('141');
  // The importer keeps no foreign card ID: without an open card the visit has no patient.
  expect(await json.evaluate(() => window.lastLoadedData?.visit?.patientId ?? null)).toBeNull();
  await expect.poll(() => json.evaluate(() => window.VildaSaveStatusIndicator.getState())).toBe('new_patient');
  expect(await json.evaluate(() => window.VildaSaveStatusIndicator.getUnboundForm())).toBeNull();
  menu = await visibleChromeMenu(page);
  await expect(menu.locator('[data-menu-save-status]')).toHaveAttribute('data-save-state', 'new');
  await expect(page.locator('#patientDocumentsBtnSidebar')).not.toHaveAttribute('data-tip', DOCUMENTS_REASON);
  const second = await startPane(page);
  await expect.poll(() => second.evaluate(() => window.VildaSaveStatusIndicator.getState())).toBe('new_patient');
  expect(await second.evaluate(() => window.VildaSaveStatusIndicator.getUnboundForm())).toBeNull();
  await expect((await visibleChromeMenu(page)).locator('[data-menu-save-status]')).not.toHaveAttribute('data-save-state', 'unbound');
  expect(await vaultRecords(second)).toEqual(records);
});
