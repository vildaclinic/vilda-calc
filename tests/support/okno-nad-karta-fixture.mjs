import { expect } from '@playwright/test';
import { visibleChromeMenu } from './chrome-menu-fixture.mjs';
import { createFictionalVault, readyForPatient, shellFrame } from './centile-live-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from './gabinet-visit-navigation.mjs';

// Otwarta wizyta z niezapisaną zmianą, a nad nią Karta innej fikcyjnej osoby z „Szukaj”.
const title = 'Zakończ wizytę, zanim otworzysz innego pacjenta';
export const selected = page => page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'));
export const record = (start, id) => start.evaluate(async id => (await window.VildaVault.getPatient(id)).snapshots, id);

export async function openVisitAndOtherCard(page, { shell, docpro = false }) {
  const { frame: start, ids } = await createFictionalVault(page, { shell, waitForAccountReadyBeforeReload: true, autoBackup: false });
  await openPatientOverview(start, ids.a);
  await openVisitAnalysis(start, 'new');
  await start.locator('#height').fill('160');
  await start.locator('#weight').fill('47');
  await start.locator('#weight').press('Tab');
  let owner = start;
  if (docpro) {
    await (await visibleChromeMenu(page)).locator('a[href="docpro.html"]').click();
    owner = await shellFrame(page, 'DocPro');
    await readyForPatient(owner);
    const confirm = owner.locator('#professionalConfirmBtn');
    if (await confirm.isVisible()) await confirm.click();
    await expect(owner.locator('html')).toHaveAttribute('data-docpro-visit-mode', 'edit', { timeout: 60_000 });
    await owner.waitForFunction(() => window.VildaSaveStatusIndicator?.getCurrentDecision().state === 'dirty');
  }
  await page.locator('#vildaHeaderSearchBtn').click();
  const search = page.locator('dialog.vb22-modal');
  await search.locator('.vgs').getByRole('searchbox').fill('Beata');
  await search.locator(`[data-search-id="patient:${ids.b}"]`).click();
  await search.getByRole('button', { name: /^Otwórz kartę pacjenta/ }).click();
  const card = page.locator('#vilda-auth-ui-root').getByRole('button', { name: 'Otwórz przegląd pacjenta' });
  await expect(card).toBeVisible();
  return { start, owner, ids, card, dialog: owner.getByRole('dialog', { name: title, exact: true }) };
}

// Widoczne dla lekarza znaczy: nic, także z dokumentu powłoki, nie leży nad środkiem przycisku.
export async function expectOnTop(page, dialog) {
  await expect(dialog).toBeVisible({ timeout: 15_000 });
  for (const button of await dialog.getByRole('button').filter({ visible: true }).all()) await button.click({ trial: true, timeout: 5_000 });
  const primary = dialog.getByRole('button', { name: 'Zapisz, zakończ wizytę i przejdź', exact: true });
  await expect(primary).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}
