import { expect, test } from '@playwright/test';
import { loadPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { prepareGabinet } from '../support/gabinet-patient-fixture.mjs';

test.use({ reducedMotion: 'reduce', serviceWorkers: 'block' });
test.setTimeout(120_000);

test('Dokumenty z Terminarza otwierają dialog dopiero w potwierdzonej wizycie, bez jej zapisywania', async ({ page }) => {
  const { frame, ids } = await prepareGabinet(page);
  await loadPatient(frame, ids.a, 'restore');
  const visits = () => frame.evaluate(id => window.VildaVault.getPatientVisits(id), ids.a);
  const original = await visits();
  const secondHistory = () => frame.evaluate(id => window.VildaVault.getPatientVisits(id), ids.b);
  const second = await secondHistory();
  await frame.locator('#height').fill('162');
  await frame.locator('#height').blur();
  const menu = page.locator('aside.sidebar-v2');
  await expect(menu.locator('[data-menu-save-status]')).toHaveAttribute('data-save-state', 'dirty');
  await menu.locator('a[href="terminarz.html"]').click();
  await shellFrame(page, 'Terminarz');
  await expect(page).toHaveURL(/#\/terminarz$/);
  await menu.locator('#patientDocumentsBtnSidebar').click();
  await expect(page.locator('#patientDocumentsDialog')).toBeVisible({timeout:15_000});
  await expect(page).toHaveURL(/#\/start$/);
  await expect(frame.locator('#height')).toHaveValue('162');
  expect(await frame.evaluate(id => window.VildaHomeEncounter.state(id).visitId, ids.a)).toBe(original[0].visitId);
  expect(await frame.evaluate(() => window.VildaVisitContext.capture(null, {
    patientId: sessionStorage.getItem('vildaCurrentPatientId'), readOnly: true,
  }))).toMatchObject({ patientId: ids.a, visitId: original[0].visitId });
  expect(await visits()).toEqual(original);
  expect(await secondHistory()).toEqual(second);
});

test('Zapisz zmiany na kaflach Start zachowuje edytowaną wizytę i ekran Start', async ({ page }) => {
  const { frame, ids } = await prepareGabinet(page);
  await loadPatient(frame, ids.a, 'restore');
  const visits = () => frame.evaluate(id => window.VildaVault.getPatientVisits(id), ids.a);
  const [original] = await visits();
  await frame.locator('#height').fill('162');
  await frame.locator('#height').blur();
  const menu = page.locator('aside.sidebar-v2');
  await expect(menu.locator('[data-menu-save-status]')).toHaveAttribute('data-save-state', 'dirty');
  await menu.locator('a[href="index.html"]').click();
  const tiles = frame.locator('[data-vhome-screen="start"]');
  await expect(tiles).toBeVisible();
  const save = menu.locator('#saveDataBtnSidebar');
  await expect(save).toContainText('Zapisz zmiany');
  await expect(save).toBeEnabled();
  await save.click();
  await expect.poll(visits).toMatchObject([{
    patientId: ids.a, snapshotId: original.snapshotId, visitId: original.visitId, rev: original.rev + 1,
    payload: { user: { height: 162, weight: 46 } },
  }]);
  await expect(tiles).toBeVisible();
  await expect(menu.locator('[data-menu-save-status]')).toHaveAttribute('data-save-state', 'saved');
});
