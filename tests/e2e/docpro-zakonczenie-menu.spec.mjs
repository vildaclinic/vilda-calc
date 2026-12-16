import { devices } from '@playwright/test';
import { expect, test } from '../support/test-czas.mjs';
import { shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { prepareGabinet } from '../support/gabinet-patient-fixture.mjs';
import {
  finishDocProVisit, openPatientOverview, openPatientPopover, openVisitAnalysis,
} from '../support/gabinet-visit-navigation.mjs';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.setTimeout(240_000);

async function openDocPro(page, mode) {
  await (await visibleChromeMenu(page)).locator('a[href="docpro.html"]').click();
  await expect(page).toHaveURL(/#\/docpro$/);
  const doc = await shellFrame(page, 'DocPro');
  await useSavedFixturePlan(doc);
  const confirm = doc.locator('#professionalConfirmBtn');
  if (await confirm.isVisible()) await confirm.click();
  // Tryb „preparing” trwa do końca odtwarzania zaszyfrowanej wizyty.
  await expect(doc.locator('html')).toHaveAttribute('data-docpro-visit-mode', mode, { timeout: 60_000 });
  await expect(doc.getByRole('button', { name: 'Zakończ wizytę', exact: true })).toBeHidden();
  await expect(doc.locator('#docproVisitActions')).toBeHidden();
  return doc;
}

async function newVisit(page) {
  const { frame: start, ids } = await prepareGabinet(page);
  await useSavedFixturePlan(start);
  const history = id => start.evaluate(pid => window.VildaVault.getPatientVisits(pid), id);
  const before = await history(ids.a);
  const other = await history(ids.b);
  await openPatientOverview(start, ids.a);
  await openVisitAnalysis(start, 'new');
  await expect(page.locator('#docproVisitToggleSidebar')).toBeHidden();
  const state = () => start.evaluate(id => window.VildaHomeEncounter.state(id), ids.a);
  const { visitId } = await state();
  const doc = await openDocPro(page, 'edit');
  const weight = doc.locator('#weight');
  await expect(weight).toBeEditable();
  async function enterWeight(value) {
    await weight.fill(value);
    await weight.blur();
    await expect.poll(() => doc.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().state)).toBe('dirty');
  }
  async function expectFinished(value, saved) {
    await finishDocProVisit(doc);
    await expect(page).toHaveURL(/#\/start$/);
    await expect.poll(state, { timeout: 30_000 }).toMatchObject({ mode: 'browse', visitId, busy: false });
    await expect(start.locator('#vhomeGabinetHeader')).toContainText('Antoni');
    await expect(page.locator('#docproVisitToggleSidebar')).toBeHidden();
    const rows = await history(ids.a);
    expect(rows.filter(row => row.visitId !== visitId)).toEqual(before);
    expect(await history(ids.b)).toEqual(other);
    const current = rows.filter(row => row.visitId === visitId);
    expect(current).toHaveLength(1);
    expect(current[0]).toMatchObject({ rev: 0, payload: { user: { weight: Number(value) } } });
    if (saved) expect(current[0]).toEqual(saved);
  }
  async function save(button, value) {
    await expect(button).toBeEnabled();
    await button.click();
    await expect.poll(state, { timeout: 30_000 }).toMatchObject({
      mode: 'new', visitId, snapshotId: expect.any(String), revision: 0, busy: false,
    });
    await expect(page).toHaveURL(/#\/docpro$/);
    await expect(weight).toBeEditable();
    const saved = (await history(ids.a)).find(row => row.visitId === visitId);
    expect(saved.payload.user.weight).toBe(Number(value));
    return saved;
  }
  return { doc, enterWeight, expectFinished, save };
}

test('DocPro na komputerze — dostępne z klawiatury menu przy zapisie i powrót do podglądu', async ({ page }) => {
  const { doc, enterWeight, expectFinished, save } = await newVisit(page);
  const saveButton = page.locator('#saveDataBtnSidebar');
  const toggle = page.locator('#docproVisitToggleSidebar');
  const menu = page.locator('#docproVisitMenuSidebar');
  const finish = menu.getByRole('button', { name: 'Zakończ wizytę', exact: true });
  await expect(toggle).toBeVisible();
  await expect(toggle).toHaveAccessibleName('Więcej działań wizyty');
  await expect(toggle).toHaveAttribute('aria-controls', 'docproVisitMenuSidebar');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(menu).toBeHidden();
  const [left, right] = await Promise.all([saveButton.boundingBox(), toggle.boundingBox()]);
  expect(right.x).toBeGreaterThanOrEqual(left.x + left.width);
  expect(Math.abs(right.y - left.y)).toBeLessThan(2);
  expect(right.width).toBeGreaterThanOrEqual(44);

  await toggle.click();
  await expect(finish).toBeDisabled();
  await expect(finish).toHaveAccessibleDescription('Uzupełnij dane nowej wizyty przed zapisem.');
  await doc.locator('#weight').click();
  await expect(menu).toBeHidden();
  await enterWeight('47.3');
  await expect(saveButton).toBeEnabled();
  await toggle.press('Enter');
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(finish).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(toggle).toBeFocused();
  const saved = await save(saveButton, '47.3');
  await expectFinished('47.3', saved);
  await openDocPro(page, 'browse');
  await expect(toggle).toBeHidden();
});

for (const [label, device, width, height] of [
  ['telefon', 'iPhone 13', 390, 844],
  ['tablet', 'iPad Pro 11', 834, 1194],
]) {
  test.describe(label, () => {
    test.use({ viewport: { width, height }, userAgent: devices[device].userAgent, hasTouch: true, isMobile: true });
    const scenario = label === 'tablet' ? 'po osobnym zapisie dyskietką' : 'z zapisem zmian';
    test(`DocPro — zakończenie w okienku pacjenta ${scenario}`, async ({ page }) => {
      const { doc, enterWeight, expectFinished, save } = await newVisit(page);
      const disk = page.locator('[data-header-menu-save]');
      await expect(disk).toBeVisible();
      await expect(page.locator('#docproVisitToggleSidebar')).toBeHidden();
      const popover = await openPatientPopover(doc);
      const finish = popover.locator('[data-vsp-action="finish"]');
      await expect(finish).toBeDisabled();
      await expect(finish.locator('.vsp-row-sub')).toHaveText('Uzupełnij dane nowej wizyty przed zapisem.');
      await page.keyboard.press('Escape');
      await expect(popover).toBeHidden();
      await enterWeight('48.2');
      // Na telefonie kończymy bez osobnego zapisu. Na tablecie zapisujemy
      // najpierw dyskietką i sprawdzamy, że zakończenie nie doda rewizji.
      const saved = label === 'tablet' ? await save(disk, '48.2') : null;
      await openPatientPopover(doc);
      await expect(finish).toBeInViewport({ ratio: 1 });
      await expect(finish).toBeEnabled();
      await expectFinished('48.2', saved);
      await expect(popover).toBeHidden();
      const preview = await openDocPro(page, 'browse');
      await openPatientPopover(preview);
      await expect(finish).toHaveCount(0);
    });
  });
}
