import { expect, test } from '../support/test-czas.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { createFictionalVault } from '../support/centile-live-fixture.mjs';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });

for (const width of [390, 1024]) {
  for (const [field, query] of [['nazwisku', 'Fikcyjny'], ['imieniu', 'Ant']]) {
    test(`Gabinet: szukanie po ${field} w ${width}px, pełne nazwy i wybór klawiaturą`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      const { ids } = await createFictionalVault(page);
      await page.reload();
      const record = () => page.evaluate(async ids => Promise.all(Object.values(ids).map(async id =>
        (await window.VildaVault.getPatient(id)).snapshots)), ids);
      const start = page.locator('#vhomeGabinetStart');
      await start.locator('[data-entry="office"]').click();
      const before = await record();
      const search = start.getByRole('searchbox');
      await search.fill(query);
      const results = start.locator('#vgs-results');
      const target = results.getByRole('button', { name: /Fikcyjny Antoni/ });
      await expect(target).toBeVisible();
      const names = results.locator('.vgs-name');
      expect(await names.evaluateAll(els => els.filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.textContent))).toEqual([]);
      const { left, right, viewport } = await results.evaluate(el => {
        const rect = el.getBoundingClientRect();
        return { left: rect.left, right: rect.right, viewport: innerWidth };
      });
      expect(left).toBeGreaterThanOrEqual(0);
      expect(right).toBeLessThanOrEqual(viewport);
      const index = (await names.allTextContents()).findIndex(name => name.includes('Antoni'));
      expect(index).toBeGreaterThanOrEqual(0);
      await search.focus();
      for (let i = 0; i <= index; i++) await page.keyboard.press('ArrowDown');
      await expect(target).toBeFocused();
      await page.keyboard.press('Enter');
      const header = page.locator('#vhomeGabinetHeader');
      await expect(header).toContainText('Antoni');
      await expect.poll(() => page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(ids.a);
      expect(await record()).toEqual(before);
      await page.setViewportSize({ width: width === 390 ? 1024 : 390, height: 844 });
      await expect(header).toContainText('Antoni');
      expect(await record()).toEqual(before);
      // A selection from an edited visit must still require the clinician's
      // decision. Discarding this draft must not change either saved record.
      await openVisitAnalysis(page, 'new');
      await page.locator('#weight').fill('42');
      const menu = await visibleChromeMenu(page);
      await menu.getByRole('button', { name: 'Baza pacjentów', exact: true }).click();
      const directory = page.locator('.vilda-patient-database');
      await directory.locator(`.pt-row[data-patient-id="${ids.b}"] .pt-row-open`).click();
      const guard = page.getByRole('dialog', { name: /^Zapisać (wpisane dane|zmiany) przed wczytaniem/ });
      await expect(guard).toBeVisible();
      await guard.getByRole('button', { name: /^Odrzuć .* i wczytaj/ }).click();
      await expect(header).toContainText('Beata');
      expect(await record()).toEqual(before);
    });
  }
}
