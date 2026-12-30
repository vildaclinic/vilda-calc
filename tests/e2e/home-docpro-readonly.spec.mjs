import { expect, test } from '@playwright/test';
import { prepareGabinet, choosePatient } from '../support/gabinet-patient-fixture.mjs';
import { openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { fictionalPatient, readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { openMenuPatient, visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';

test.use({ serviceWorkers: 'block' });

test('DocPro assigns a medication from notes only in an explicitly opened visit', { tag: '@gabinet-webkit' }, async ({ page }) => {
  test.setTimeout(150_000);
  let { frame } = await prepareGabinet(page);
  const patient = {...fictionalPatient({firstName: 'Czytelny'}), obesityTherapyPoints: [{
    id: 'fictional-obesity-point', type: 'start', ageYears: 12, ageMonths: 0, weight: 70, height: 150,
    bmi: 31.1, dose: '0,25 mg', dateISO: '2026-01-10'
  }]};
  const {id, visitId} = await frame.evaluate(async payload => {
    const id = crypto.randomUUID();
    payload.visit = VildaVisitContext.create({patientId: id, clinicalDateISO: '2026-11-12'});
    await VildaVault.savePatient(payload, {patientId: id, dedup: false});
    await VildaVault.savePatientNote({patientId: id, title: 'Wegovy', category: 'treatment',
      medication: {name: 'Wegovy', action: 'start', dose: '0,25 mg'}});
    return {id, visitId: payload.visit.visitId};
  }, patient);
  const snapshots = () => frame.evaluate(async id => (await VildaVault.getPatient(id)).snapshots, id);
  const before = await snapshots();
  expect(before).toHaveLength(1);
  const reference = {visitId, snapshotId: before[0].snapshotId, revision: 0};
  expect(reference.snapshotId).toBeTruthy();
  const encounter = () => frame.evaluate(id => ({
    ...VildaHomeEncounter.state(id), patientId: sessionStorage.getItem('vildaCurrentPatientId'),
  }), id);
  await choosePatient(frame, 'Czytelny');
  const openMonitor = async () => {
    const menu = await visibleChromeMenu(page);
    await menu.locator('a[href="docpro.html"]').click();
    const pane = await shellFrame(page, 'DocPro');
    await readyForPatient(pane);
    const confirm = pane.locator('#professionalConfirmBtn');
    if (await confirm.isVisible()) await confirm.click();
    const monitor = pane.locator('#obesityTabMonBtn');
    if (!await monitor.isVisible()) await pane.locator('#toggleObesityTherapy').click();
    // DocPro renders the suggestion once at startup, while this tab is still hidden. Opening the
    // tab reads the notes again and then replaces both buttons with new elements. Wait for that
    // replacement: otherwise the steps below could hold a button that is about to be removed.
    const setDrug = '#obesityMonDrugSuggest button.obs-act.sec';
    const startupButton = await pane.waitForSelector(setDrug, {state: 'attached'});
    await monitor.click();
    await pane.waitForFunction(([selector, previous]) => {
      const current = document.querySelector(selector);
      return !!current && current !== previous;
    }, [setDrug, startupButton]);
    return pane;
  };
  let pane = await openMonitor();
  const suggest = p => p.locator('#obesityMonDrugSuggest').getByRole('button', {name: 'Ustaw', exact: true});
  const capturedDrug = p => p.evaluate(() =>
    VildaDataImportExport.captureCurrentUserDataReadOnly().obesityTherapyPoints?.[0]?.drug || '');
  await expect(suggest(pane)).toBeDisabled();
  await expect(pane.locator('#obesityMonDrugSuggest').getByRole('button', {name: 'Odrzuć'})).toBeEnabled();
  const confirmations = [];
  page.on('dialog', dialog => {
    confirmations.push({type: dialog.type(), message: dialog.message()});
    return dialog.accept();
  });
  await suggest(pane).scrollIntoViewIfNeeded();
  const bounds = await suggest(pane).boundingBox();
  await page.mouse.click(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
  expect(confirmations).toHaveLength(0);
  await expect(pane.locator('#obesityMonDrug')).toHaveValue('');
  expect(await capturedDrug(pane)).toBe('');
  expect(await snapshots()).toEqual(before);

  await openMenuPatient(page);
  await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible();
  frame = await shellFrame(page);
  const header = frame.locator('#vhomeGabinetHeader');
  await expect(header).toContainText('Czytelny Fikcyjny');
  await expect.poll(encounter).toMatchObject({...reference, patientId: id, mode: 'browse'});
  await openVisitAnalysis(frame, 'restore', visitId);
  expect(await encounter()).toMatchObject({...reference, patientId: id, mode: 'edit', busy: false});
  pane = await openMonitor();
  await expect(suggest(pane)).toBeEnabled();
  expect(await pane.evaluate(id => VildaVisitContext.capture(null, {patientId: id, readOnly: true}), id))
    .toMatchObject({patientId: id, visitId});
  await suggest(pane).click();
  await expect(pane.locator('#obesityMonDrug')).toHaveValue('wegovy');
  expect(await capturedDrug(pane)).toContain('Wegovy');
  expect(confirmations).toEqual([{type: 'confirm', message: expect.stringContaining('Wegovy')}]);
  expect(await snapshots()).toEqual(before);
});
