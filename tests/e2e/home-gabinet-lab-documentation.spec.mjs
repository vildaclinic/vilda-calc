import { test, expect } from '@playwright/test';
import { prepareGabinet, choosePatient } from '../support/gabinet-patient-fixture.mjs';
import { readyForPatient, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { showResumedVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { wybierzBadanie } from '../support/lab-historia-dane.mjs';
import { expectLabReset } from '../support/lab-session-reset.mjs';
import { CLOSE_PATIENT, clearFromMenu } from '../support/clear-current-state-fixture.mjs';

test.use({ serviceWorkers: 'block' });
test.setTimeout(120_000);

const visits = (frame, patientId) => frame.evaluate(id => VildaVault.getPatientVisits(id), patientId);
const sampleDate = '2025-12-19';

async function startVisit(page) {
  const {frame, ids} = await prepareGabinet(page);
  await choosePatient(frame, 'Antoni');
  await frame.locator('#vhomeGabinetHeader').getByRole('button', {name:'Nowa wizyta', exact:true}).click();
  await frame.waitForFunction(id => {
    const state = VildaHomeEncounter.state(id);
    return state.mode === 'new' && !state.busy && state.visitId && !state.snapshotId;
  }, ids.a);
  const visit = await frame.evaluate(() => VildaDataImportExport.captureCurrentUserDataReadOnly().visit);
  const before = await visits(frame, ids.a);
  expect(before.some(row => row.visitId === visit.visitId)).toBe(false);
  return {frame, patientId:ids.a, visit, before};
}

async function openLab(page) {
  const menu = await visibleChromeMenu(page);
  await menu.locator('a[href="przelicznik-jednostek.html"]').click();
  await expect(page.locator('iframe.app-pane[title="Jednostki laboratoryjne"]')).toBeVisible();
  const lab = await shellFrame(page, 'Jednostki laboratoryjne');
  // Fikcyjny plan Startu wymaga potwierdzenia także w dokumencie Lab: przypięcie wyniku i pakiet
  // czekają na sprawdzenie planu (#1366, #1367), jak w lab-zmiana-pacjenta.spec.mjs.
  await useSavedFixturePlan(lab);
  return lab;
}

async function fillPackage(lab) {
  await lab.locator('#labModePackage').click();
  await lab.locator('#labPkgValue-tsh').fill('4,1');
  await lab.locator('#labPkgValue-ft4').fill('1,1');
  await lab.locator('#labPkgDate').fill(sampleDate);
}
async function savePackage(lab) {
  await lab.locator('#labPkgSave').click();
  await expect(lab.locator('#labPkgDone')).toBeVisible();
}

function results(frame, patientId, dates) {
  return frame.evaluate(async ({id, days}) =>
    (await VildaVault.listPatientNotesForPatient(id)).filter(n => n.labResult && days.includes(n.clinicalDateISO)),
  {id:patientId, days:dates});
}
function checkOrigin(notes, patientId, visit) {
  for (const note of notes) {
    expect(note.patientId).toBe(patientId);
    expect(note.visitContext).toEqual({version:1, visitId:visit.visitId, clinicalDateISO:visit.clinicalDateISO});
  }
}

test('Gabinet preserves the open visit and specimen dates for single and package lab results', { tag: '@gabinet-webkit' }, async ({ page }) => {
  const {frame, patientId, visit, before} = await startVisit(page);
  const lab = await openLab(page);
  expect(await visits(frame, patientId)).toEqual(before);
  await wybierzBadanie(lab, 'tsh', 'TSH');
  await lab.locator('#labUnit').selectOption('mIU/L');
  await lab.locator('#labValue').fill('3,7');
  await lab.locator('#labPinResultBtn').click();
  await expect(lab.locator('#labPinOverlay')).toBeVisible();
  await lab.locator('#labPinCancel').click();
  await expect(lab.locator('#labPinOverlay')).toHaveCount(0);
  expect(await visits(frame, patientId)).toEqual(before);
  await fillPackage(lab);
  expect(await visits(frame, patientId)).toEqual(before);
  await savePackage(lab);
  const afterPackage = await visits(frame, patientId);
  expect(afterPackage.filter(row => row.visitId !== visit.visitId)).toEqual(before);
  expect(afterPackage).toHaveLength(before.length + 1);
  await lab.locator('#labModeSingle').click();
  await wybierzBadanie(lab, 'tsh', 'TSH');
  await lab.locator('#labUnit').selectOption('mIU/L');
  await lab.locator('#labValue').fill('3,7');
  await lab.locator('#labPinResultBtn').click();
  const singleDate = '2025-12-20';
  await lab.locator('#labPinDate').fill(singleDate);
  await lab.locator('#labPinSave').click();
  await expect(lab.locator('#labPinOverlay')).toHaveCount(0);
  const notes = await results(lab, patientId, [sampleDate, singleDate]);
  expect(notes.filter(n => n.clinicalDateISO === sampleDate).map(n => n.labResult.testKey).sort()).toEqual(['ft4', 'tsh']);
  expect(notes.filter(n => n.clinicalDateISO === singleDate).map(n => n.labResult.testKey)).toEqual(['tsh']);
  expect(new Set(notes.map(n => n.id)).size).toBe(3);
  expect(await visits(frame, patientId)).toEqual(afterPackage);
  checkOrigin(notes, patientId, visit);

  // A second, unsaved laboratory calculation is local to this patient.
  await lab.locator('#labValue').fill('5,6');
  await expect(lab.locator('#labResultSection')).not.toHaveClass(/is-empty/);
  await page.goBack();
  await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible();
  await expect.poll(() => frame.evaluate(() => window.VildaPanelPacjent.wlasciciel())).toBe(patientId);
  await clearFromMenu(page, CLOSE_PATIENT);
  await expect(frame.locator('#vhomeGabinetHeader')).toBeVisible();
  await expect(lab.locator('#labValue')).toHaveValue('5,6');
  await openLab(page);
  await lab.locator('#labClearBtn').click();
  await expect.poll(() => lab.evaluate(() => window.VildaLabClearState.read())).toBe('ready');
  await page.goBack();
  await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible();
  await clearFromMenu(page, CLOSE_PATIENT);
  await expect(frame.locator('[data-vhome-screen="office"]')).toBeVisible();
  expect(await frame.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBeNull();
  await expectLabReset(lab);
  await openLab(page);
  await expectLabReset(lab);
  expect(await results(frame, patientId, [sampleDate, singleDate])).toEqual(notes);
  expect(await visits(frame, patientId)).toEqual(afterPackage);
});

test('F5 w Lab po przejściu przez Notatnik zachowuje szkic i przypisuje oba wyniki do pierwotnej wizyty', {tag:'@gabinet-webkit'}, async ({page}) => {
  test.setTimeout(240_000);
  const {frame, patientId, visit, before} = await startVisit(page);
  await frame.locator('#vhomeGabinetHeader').getByRole('tab', {name:'Analiza', exact:true}).click();
  await frame.locator('#weight').fill('37.1');
  await frame.locator('#weight').blur();
  const menu = await visibleChromeMenu(page);
  await menu.locator('a[href="notatki.html"]').click();
  await expect(page.locator('iframe.app-pane[title="Notatnik"]')).toBeVisible();
  expect(await visits(frame, patientId)).toEqual(before);
  await openLab(page);
  await page.reload({waitUntil:'load'});
  const lab = await shellFrame(page, 'Jednostki laboratoryjne');
  // Po F5 nowe dokumenty Lab i Startu (w tle, potwierdza dane wizyty dla pakietu) potwierdzają
  // zapisany fikcyjny plan. Bez planu Start czeka z odtworzeniem wizyty (growth-plan-pending, #1362).
  await useSavedFixturePlan(lab, await shellFrame(page, 'Start'));
  await fillPackage(lab);
  expect(await visits(lab, patientId)).toEqual(before);
  await savePackage(lab);
  const after = await visits(lab, patientId);
  expect(after.filter(row => row.visitId !== visit.visitId)).toEqual(before);
  expect(after).toHaveLength(before.length + 1);
  expect(after.find(row => row.visitId === visit.visitId)).toMatchObject({
    patientId, clinicalDateISO:visit.clinicalDateISO, rev:0, revisionCount:1, payload:{user:{weight:37.1}},
  });
  const notes = await results(lab, patientId, [sampleDate]);
  expect(notes.map(n => n.labResult.testKey).sort()).toEqual(['ft4', 'tsh']);
  checkOrigin(notes, patientId, visit);

  // The Lab submission is the first receipt. Start was hidden when that
  // receipt arrived. The next reload must still open this exact revision.
  const {snapshotId} = after.find(row => row.visitId === visit.visitId);
  await page.reload({waitUntil:'load'});
  await shellFrame(page, 'Jednostki laboratoryjne');
  await page.evaluate(() => window.VildaShell.navigate('start'));
  const restored = await shellFrame(page);
  await readyForPatient(restored);
  const state = () => restored.evaluate(id => window.VildaHomeEncounter.state(id), patientId);
  const current = {mode:'new', visitId:visit.visitId, snapshotId, busy:false};
  await expect.poll(state, {timeout:30_000}).toMatchObject({...current, revision:0});
  await showResumedVisitAnalysis(restored);
  await expect(restored.locator('#weight')).toHaveValue('37.1');
  await restored.locator('#weight').fill('38');
  await restored.locator('#weight').blur();
  await page.locator('#saveDataBtnSidebar').click();
  await expect.poll(state, {timeout:30_000}).toMatchObject({...current, revision:1});
  const final = await visits(restored, patientId);
  expect(final.filter(row => row.visitId !== visit.visitId)).toEqual(before);
  expect(final.filter(row => row.visitId === visit.visitId)).toMatchObject([
    {patientId, snapshotId, rev:1, payload:{user:{weight:38}}},
  ]);
  expect(await results(restored, patientId, [sampleDate])).toEqual(notes);
});
