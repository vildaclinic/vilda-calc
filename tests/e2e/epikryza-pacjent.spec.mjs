import { expect, test } from '@playwright/test';
import { prepareGabinet, choosePatient } from '../support/gabinet-patient-fixture.mjs';
import { openPatientDocuments } from '../support/patient-documents-ui.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { clearFromMenu, CLOSE_PATIENT, prepareDocProUserFlow } from '../support/clear-current-state-fixture.mjs';
import { shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });

test('Dokumenty w podglądzie → Epikryza → DocPro → Wyczyść → karta drugiej osoby', async ({ page }) => {
  test.setTimeout(240_000);
  const { frame, ids } = await prepareGabinet(page);
  const records = () => frame.evaluate(ids => Promise.all(Object.values(ids).map(id => window.VildaVault.getPatient(id))), ids);
  const before = await records();
  await choosePatient(frame, 'Antoni');
  await frame.waitForFunction(() => window.VildaHomeGrowth.canOpenEpicrisis());
  const docs = await openPatientDocuments(page);
  await docs.locator('[data-patient-documents-epicrisis]').click();
  const wizard = frame.locator('#vilda-epicrisis-overlay');
  await expect(wizard).toBeVisible();
  const next = wizard.getByRole('button', { name: /Dalej/ });
  await next.click();
  await wizard.locator('#epi-birth-weight').fill('1234');
  await wizard.getByRole('button', { name: /Wstecz/ }).click();
  await next.click();
  await expect(wizard.locator('#epi-birth-weight')).toHaveValue('1234');
  for (let step = 0; step < 3; step++) await next.click();
  await wizard.getByRole('button', { name: /Generuj epikryzę/ }).click();
  await expect(wizard.locator('textarea')).toHaveValue(/1234/);
  await wizard.getByText('Generuj ponownie').click();
  await next.click();
  await expect(wizard.locator('#epi-birth-weight')).toHaveValue('1234');
  expect(await frame.evaluate(id => window.VildaHomeEncounter.state(id).mode, ids.a)).toBe('browse');

  const menu = await visibleChromeMenu(page);
  await menu.locator('a[href="docpro.html"]:visible').click();
  const docpro = await shellFrame(page, 'DocPro');
  // Ramka DocPro powstała przed kontem i nie dostaje fikcyjnego planu z init-skryptu. Bez planu
  // odtworzenie sesji czeka (growth-plan-pending, #1362). prepareDocProUserFlow sam potwierdza plan
  // przed czekaniem na odtworzenie; useSavedFixturePlan dodatkowo sprawdza, że zapisany fikcyjny
  // plan PRO przetrwał w nowym dokumencie DocPro.
  await docpro.waitForFunction(() => Boolean(window.VildaProAccess));
  await useSavedFixturePlan(docpro);
  await prepareDocProUserFlow(docpro);
  await expect(docpro.locator('#height')).toHaveValue('158');
  await clearFromMenu(page, CLOSE_PATIENT);
  await expect(frame.locator('[data-vhome-screen="office"]')).toBeVisible({ timeout: 20_000 });
  await expect(wizard).toHaveCount(0);
  expect(await frame.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBeNull();

  await choosePatient(frame, 'Beata');
  await frame.waitForFunction(() => window.VildaHomeGrowth.canOpenEpicrisis());
  await expect(wizard).toHaveCount(0);
  expect(await frame.evaluate(() => window.VildaHomeGrowth.openEpicrisis())).toBe(true);
  await next.click();
  await expect(wizard.locator('#epi-birth-weight')).toHaveValue('');
  await frame.evaluate(() => window.VildaEpicrisisUI.close());
  expect(await records()).toEqual(before);
});
