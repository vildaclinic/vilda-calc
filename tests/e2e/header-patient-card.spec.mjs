import { expect, test } from '@playwright/test';
import { createFictionalVault, loadPatient, readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { openMenuPatient } from '../support/chrome-menu-fixture.mjs';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.setTimeout(120_000);

test('Gabinet: nagłówek wybranego pacjenta, zakładki i powrót przy 390 i 1440 px (powłoka)', async ({ page }) => {
  const { frame, ids } = await createFictionalVault(page, { shell: true });
  await loadPatient(frame, ids.a, 'restore');
  const record = () => frame.evaluate(id => window.VildaVault.getPatient(id), ids.a);
  const stored = await record();
  await page.evaluate(() => window.VildaShell.navigate('docpro'));
  await readyForPatient(await shellFrame(page, 'DocPro'));
  await openMenuPatient(page);
  const header = frame.locator('#vhomeGabinetHeader');
  const title = header.locator('h1');
  await expect(title).toContainText('Antoni');
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 844 });
    for (const name of ['Historia wizyt', 'Analiza', 'Przegląd']) {
      const tab = header.getByRole('tab', { name, exact: true });
      await tab.click();
      await expect(tab).toHaveAttribute('aria-selected', 'true');
      await expect(title).toContainText('Fikcyjny');
      const geometry = await header.evaluate(node => {
        const edge = node.getBoundingClientRect();
        return [...node.querySelectorAll('h1, [role=tab], button[data-start]')].every(item => {
          const box = item.getBoundingClientRect();
          return box.width > 0 && box.left >= edge.left - 1 && box.right <= edge.right + 1;
        }) && document.documentElement.scrollWidth <= innerWidth + 1;
      });
      expect(geometry).toBe(true);
    }
  }
  await header.getByRole('button', { name: 'Wróć do: DocPro', exact: true }).click();
  await expect(page.locator('iframe.app-pane[title="DocPro"]')).toBeVisible();
  expect(await record()).toEqual(stored);
});
