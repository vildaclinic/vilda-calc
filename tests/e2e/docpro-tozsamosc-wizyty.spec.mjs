import { expect, test } from '@playwright/test';
import { createFictionalVault, fictionalPatient, loadPatient, NOTE_B, readyForPatient } from '../support/centile-live-fixture.mjs';
import { prepareDocProUserFlow } from '../support/clear-current-state-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';

const visits = (owner, id) => owner.evaluate(pid => window.VildaVault.getPatientVisits(pid), id);
const draft = page => page.evaluate(() => window.VildaPersistence.readMainSession());
const saveState = page => page.evaluate(() => window.VildaSaveStatusIndicator.getState());

test('Samodzielny DocPro zachowuje osobne dane wizyt imienników po zapisie i odświeżeniu', async ({ page }) => {
  test.setTimeout(180_000);
  const a = fictionalPatient();
  const b = fictionalPatient({ height: 149, weight: 38, note: NOTE_B });
  b.advanced.data.measurements[0].height = 117.1;
  a.foods = { meals: [], snacks: [], custom: [
    { id: 'mieszanka-a', name: 'Fikcyjna mieszanka A', grams: 75, kcalPer100g: 45 },
  ] };
  b.foods = { meals: [], snacks: [] };
  const { frame, ids } = await createFictionalVault(page, {
    shell: true, waitForAccountReadyBeforeReload: true,
  }, { a, b });
  const originalA = await visits(frame, ids.a);
  const [originalB] = await visits(frame, ids.b);
  await loadPatient(frame, ids.a, 'restore');
  await page.goto('/docpro.html?standalone=1');
  await readyForPatient(page);
  await prepareDocProUserFlow(page);
  await expect.poll(() => draft(page)).toMatchObject({
    visit: { patientId: ids.a }, foods: a.foods, user: { weight: 46 },
  });
  const menu = await visibleChromeMenu(page);
  await menu.getByRole('button', { name: 'Baza pacjentów', exact: true }).click();
  await page.locator(`.pt-row[data-patient-id="${ids.b}"] .pt-row-open`).click();
  await page.getByRole('button', { name: 'Wczytaj tego pacjenta' }).click();
  await page.locator('#vildaLcmRestore').click();
  const weight = page.locator('#weight');
  await expect(weight).toHaveValue('38', { timeout: 15_000 });
  await expect.poll(() => draft(page)).toMatchObject({ visit: { patientId: ids.b }, user: { weight: 38 } });
  await page.locator('#height').fill('151');
  await weight.fill('36');
  await weight.blur();
  await expect.poll(() => saveState(page)).toBe('dirty');
  await menu.locator('#saveDataBtnSidebar').click();
  await expect.poll(() => saveState(page), { timeout: 15_000 }).toBe('saved');

  await page.reload();
  await readyForPatient(page);
  await prepareDocProUserFlow(page);
  await expect(weight).toHaveValue('36');
  expect(await visits(page, ids.a)).toEqual(originalA);
  const saved = await visits(page, ids.b);
  expect(saved).toHaveLength(1);
  expect(saved[0]).toMatchObject({
    patientId: ids.b, visitId: originalB.visitId,
    payload: {
      visit: { patientId: ids.b },
      user: { height: 151, weight: 36 },
      chartCreator: { growth: { free: { height: [{ txt: NOTE_B }] } } },
    },
  });
  expect(saved[0].payload.advanced.data.measurements[0].height).toBe(117.1);
  expect(saved[0].payload.foods).toEqual(b.foods);
  const restored = await draft(page);
  expect(restored.visit.patientId).toBe(ids.b);
  expect(restored.foods).toEqual(b.foods);
});
