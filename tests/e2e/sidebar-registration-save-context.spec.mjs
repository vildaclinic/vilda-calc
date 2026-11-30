import { expect, test } from '@playwright/test';
import { createFictionalAccount } from '../support/centile-live-fixture.mjs';
import { choosePatient } from '../support/gabinet-patient-fixture.mjs';
import { openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';

test('rejestracja innego pacjenta chroni otwartą wizytę przed bocznym zapisem i skrótami', async ({ page }) => {
  test.setTimeout(120_000);
  const frame = await createFictionalAccount(page, { shell: true, waitForAccountReadyBeforeReload: true });
  const { patientId, septemberId, novemberId } = await frame.evaluate(async () => {
    const patientId = crypto.randomUUID(), visitIds = [];
    for (const [day, weight] of [['2026-09-15', 40], ['2026-11-15', 44]]) {
      const visit = window.VildaVisitContext.create({ patientId, clinicalDateISO: day });
      const user = { firstName: 'Antoni', lastName: 'Fikcyjny', sex: 'M', dobISO: '2013-06-17',
        height: 150, weight, measuredAtISO: day };
      await window.VildaVault.savePatient({ version: 1, name: 'Antoni Fikcyjny', user, visit },
        { patientId, dedup: false });
      visitIds.push(visit.visitId);
    }
    return { patientId, septemberId: visitIds[0], novemberId: visitIds[1] };
  });
  const snapshots = () => frame.evaluate(async id => (await window.VildaVault.getPatient(id)).snapshots, patientId);
  const before = await snapshots();
  await choosePatient(frame, 'Antoni');
  await openVisitAnalysis(frame, 'restore', septemberId);
  const weight = frame.locator('#weight');
  const sidebar = page.locator('aside.sidebar-v2');
  const save = sidebar.locator('#saveDataBtnSidebar');
  await expect(weight).toHaveValue('40');
  await weight.fill('41.5');
  await weight.blur();
  await expect(sidebar.locator('[data-menu-save-status]')).toHaveAttribute('data-save-state', 'dirty');

  await frame.locator('#vhomeGabinetHeader [data-start]').click();
  await frame.locator('#gbEntryHeader').getByRole('button', { name: 'Start', exact: true }).click();
  await frame.locator('#vhomeGabinetStart [data-entry="new"]').click();
  const form = frame.getByRole('form', { name: 'Formularz dodawania pacjenta' });
  const surname = form.getByLabel('Nazwisko', { exact: true });
  const firstName = form.getByLabel('Imię', { exact: true });
  await surname.fill('Testowa');
  await firstName.fill('Beata');

  async function expectRegistrationIntact() {
    await expect(form).toBeVisible();
    await expect(surname).toHaveValue('Testowa');
    await expect(firstName).toHaveValue('Beata');
    expect(await snapshots()).toEqual(before);
  }

  // A physical pointer attempt also covers native disabled controls.
  await expect(save).toBeInViewport();
  const box = await save.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expectRegistrationIntact();
  await expect(save).toBeDisabled();
  await expect(sidebar.locator('#patientDocumentsBtnSidebar')).toBeDisabled();
  await expect(sidebar.locator('[data-menu-clear]')).toBeDisabled();
  for (const shortcut of ['Control+s', 'Meta+s']) {
    await firstName.press(shortcut);
    await expectRegistrationIntact();
  }

  const resume = sidebar.getByRole('button', { name: /^Wróć do wizyty/ });
  await expect(resume).toHaveAccessibleName(/Antoni/);
  await expect(resume).toHaveAccessibleName(/15\.09\.2026/);
  async function confirmReturn(discard) {
    const confirmation = page.waitForEvent('dialog').then(async dialog => {
      expect(dialog.type()).toBe('confirm');
      expect(dialog.message()).toContain('Opuścić formularz nowego pacjenta');
      return discard ? dialog.accept() : dialog.dismiss();
    });
    await Promise.all([confirmation, resume.click()]);
  }
  await confirmReturn(false);
  await expectRegistrationIntact();
  await confirmReturn(true);
  await expect(form).toBeHidden();
  await expect(weight).toBeVisible();
  await expect(weight).toHaveValue('41.5');
  expect(await frame.evaluate(id => {
    const edit = window.VildaHomeEncounter.state(id);
    return [sessionStorage.getItem('vildaCurrentPatientId'), edit.mode, edit.visitId];
  }, patientId)).toEqual([patientId, 'edit', septemberId]);
  expect(await snapshots()).toEqual(before);

  await expect(save).toBeEnabled();
  await save.click();
  await expect.poll(async () => (await snapshots()).find(s => s.payload.visit.visitId === septemberId)?.payload.user.weight)
    .toBe(41.5);
  const after = await snapshots();
  expect(after).toHaveLength(2);
  const november = records => records.find(s => s.payload.visit.visitId === novemberId);
  expect(november(after)).toEqual(november(before));
  expect(await frame.evaluate(async () => (await window.VildaVault.listPatients()).map(p => p.patientId))).toEqual([patientId]);
});
