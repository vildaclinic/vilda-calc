import { test, expect } from '@playwright/test';
import { prepareGabinet, choosePatient } from '../support/gabinet-patient-fixture.mjs';
import { navigateAsFictionalAccount } from '../support/unlock-fictional-account.mjs';
import { FICTIONAL_VAULT_PASSWORD, shellFrame } from '../support/centile-live-fixture.mjs';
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
  return shellFrame(page, 'Jednostki laboratoryjne');
}

async function fillPackage(lab) {
  await lab.locator('#labModePackage').click();
  const tsh = lab.locator('#labPkgValue-tsh');
  await expect(tsh).toBeEditable();
  expect(await tsh.evaluate(field => field.ownerDocument.defaultView.VildaVault?.isUnlockSettled?.())).toBe(true);
  await tsh.fill('4,1');
  await lab.locator('#labPkgValue-ft4').fill('1,1');
  await lab.locator('#labPkgDate').fill(sampleDate);
}
async function savePackage(lab) {
  await lab.locator('#labPkgSave').click();
  await expect(lab.locator('#labPkgDone')).toBeVisible({timeout: 30_000});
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
  await expect(frame.locator('[data-vhome-screen="office"]')).toBeVisible();
  expect(await frame.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBeNull();
  await expectLabReset(lab);
  await openLab(page);
  await expectLabReset(lab);
  expect(await results(frame, patientId, [sampleDate, singleDate])).toEqual(notes);
  expect(await visits(frame, patientId)).toEqual(afterPackage);
});

test('F5 w Lab po przejściu przez Notatnik zachowuje szkic i przypisuje oba wyniki do pierwotnej wizyty', {tag:'@gabinet-webkit'}, async ({page}) => {
  const {frame, patientId, visit, before} = await startVisit(page);
  await frame.locator('#vhomeGabinetHeader').getByRole('tab', {name:'Analiza', exact:true}).click();
  await frame.locator('#weight').fill('37.1');
  await frame.locator('#weight').blur();
  const menu = await visibleChromeMenu(page);
  await menu.locator('a[href="notatki.html"]').click();
  await expect(page.locator('iframe.app-pane[title="Notatnik"]')).toBeVisible();
  expect(await visits(frame, patientId)).toEqual(before);
  await openLab(page);
  await navigateAsFictionalAccount(page, FICTIONAL_VAULT_PASSWORD, () => page.reload({waitUntil:'load'}));
  // The laboratory loads its own vault on demand when saving. The shell's
  // authenticated vault can attest the visit count before that first write.
  const lab = page.frameLocator('iframe.app-pane[title="Jednostki laboratoryjne"]');
  await fillPackage(lab);
  expect(await visits(page, patientId)).toEqual(before);
  await savePackage(lab);
  const after = await visits(page, patientId);
  expect(after.filter(row => row.visitId !== visit.visitId)).toEqual(before);
  expect(after).toHaveLength(before.length + 1);
  expect(after.find(row => row.visitId === visit.visitId)).toMatchObject({
    patientId, clinicalDateISO:visit.clinicalDateISO, rev:0, revisionCount:1, payload:{user:{weight:37.1}},
  });
  const notes = await results(page, patientId, [sampleDate]);
  expect(notes.map(n => n.labResult.testKey).sort()).toEqual(['ft4', 'tsh']);
  checkOrigin(notes, patientId, visit);
});
