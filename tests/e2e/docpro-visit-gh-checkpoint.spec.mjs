import { expect, test } from '@playwright/test';
import { createFictionalVault, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { visibleChromeMenu, closeChromeMenu } from '../support/chrome-menu-fixture.mjs';

test.use({ serviceWorkers: 'block' });

test('obliczenie GH i pomiary zapisują się w otwartej wizycie z DocPro i Analizy', { tag: '@gabinet-webkit' }, async ({ page }) => {
  test.setTimeout(240_000);
  const { frame: start, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
  await useSavedFixturePlan(start);
  const visits = (frame, patientId) => frame.evaluate(id => window.VildaVault.getPatientVisits(id), patientId);
  const previous = await visits(start, ids.a);
  const otherPatient = await visits(start, ids.b);
  await openPatientOverview(start, ids.a);
  await openVisitAnalysis(start, 'new');
  const state = () => start.evaluate(id => window.VildaHomeEncounter.state(id), ids.a);
  const { visitId } = await state();
  const saved = async () => (await visits(start, ids.a)).find(row => row.visitId === visitId);
  const prompts = [];
  page.on('dialog', async dialog => {
    prompts.push(dialog.type());
    await dialog.dismiss();
  });
  await start.locator('#weight').fill('47.3');
  await start.locator('#height').fill('160.1');
  await start.locator('#height').blur();
  async function openDocPro() {
    await (await visibleChromeMenu(page)).locator('a[href="docpro.html"]').click();
    await expect(page).toHaveURL(/#\/docpro$/);
    const doc = await shellFrame(page, 'DocPro');
    await useSavedFixturePlan(doc);
    const confirmation = doc.locator('#professionalConfirmBtn');
    if (await confirmation.isVisible()) await confirmation.click();
    await expect(doc.locator('html')).toHaveAttribute('data-docpro-visit-mode', 'edit');
    if (!await doc.locator('#therProg').isVisible()) {
      await doc.getByRole('button', { name: 'Leczenie hormonem wzrostu / IGF-1', exact: true }).click();
    }
    return doc;
  }
  let doc = await openDocPro();
  await expect(doc.locator('#weight')).toHaveValue('47.3');
  await expect(doc.locator('#height')).toHaveValue('160.1');
  await expect(doc.locator('#ghVisitCalculation')).toBeHidden();
  expect(await visits(start, ids.a)).toEqual(previous);
  await doc.locator('#therProg').selectOption('ZT');
  await doc.locator('#therDrug').selectOption('Omnitrope 10 mg');
  const dose = doc.locator('#therDailyDoseAbs');
  await dose.fill('1.2');
  await dose.blur();
  await doc.locator('#therCustomDays').fill('37');
  await doc.locator('#therCustomDays').blur();
  await expect(doc.locator('[data-gh-visit-label]')).toHaveText('Do zapisu w tej wizycie');
  const save = (await visibleChromeMenu(page)).getByRole('button', { name: 'Zapisz zmiany', exact: true });
  await save.click();
  const result = { program: 'ZT', drug: 'Omnitrope 10 mg', weightKg: 47.3, schedule: 'dobowy', days: 37 };
  await expect.poll(saved, { timeout: 30_000 }).toMatchObject({ payload: {
    user: { weight: 47.3, height: 160.1 },
    ghCalculation: { ...result, perDayMg: expect.closeTo(1.2, 9) }, ghTherapyPoints: [],
  } });
  const first = await saved();
  await expect.poll(state).toMatchObject({ mode: 'new', visitId, busy: false });
  await closeChromeMenu(page);
  await expect(doc.locator('[data-gh-visit-label]')).toHaveText('Obliczenie zapisane w tej wizycie');
  await dose.fill('1.4');
  await dose.blur();
  await expect(doc.locator('[data-gh-visit-label]')).toHaveText('Do zapisu w tej wizycie');
  await page.goBack();
  await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible();
  await expect(start.locator('#weight')).toHaveValue('47.3');
  // Restored measurements can be painted before the visit writer is ready.
  await expect(start.locator('#saveDataBtnSidebar')).toBeEnabled({ timeout: 30_000 });
  await start.locator('#weight').press('ControlOrMeta+s');
  await expect.poll(saved, { timeout: 30_000 }).toMatchObject({
    snapshotId: first.snapshotId, rev: first.rev + 1,
    payload: { ghCalculation: { ...result, perDayMg: expect.closeTo(1.4, 9) }, ghTherapyPoints: [] },
  });
  doc = await openDocPro();
  await expect(doc.locator('[data-gh-visit-label]')).toHaveText('Obliczenie zapisane w tej wizycie');
  const finalVersion = await saved();
  await doc.getByRole('button', { name: 'Zakończ wizytę', exact: true }).click();
  await expect.poll(state, { timeout: 60_000 }).toMatchObject({
    mode: 'browse', visitId, snapshotId: first.snapshotId, busy: false,
  });
  await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible();
  expect(await saved()).toEqual(finalVersion);
  expect((await visits(start, ids.a)).filter(row => row.visitId !== visitId)).toEqual(previous);
  expect(await visits(start, ids.b)).toEqual(otherPatient);
  expect(prompts).toEqual([]);
});
