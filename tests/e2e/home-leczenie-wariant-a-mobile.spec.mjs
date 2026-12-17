import { expect, test } from '../support/test-czas.mjs';
import { EMPTY, GH, LINE, MANY, MENU, MENU_BUTTON, ONE, ROOT, SWITCHER, expectGhTiles, openTreatment, switchTabs } from '../support/leczenie-wariant-a.mjs';

// P-LECZENIE-WARIANT-A na telefonie (plansza „Telefon A”): chip rozpoznania bez daty i „⋯” w jednym wierszu,
// przełącznik leczeń w jednym przewijanym rzędzie, menu w granicach ekranu, kafel GH na pierwszym ekranie.
// Pacjent i zapisy wyłącznie FIKCYJNE.
test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: '2026-12-10T10:00:00Z' });
test.setTimeout(240_000);

const noSideScroll = frame => frame.evaluate(sel => {
  const root = document.querySelector(sel);
  return root.scrollWidth <= root.clientWidth + 1 && document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1;
}, ROOT);

test('telefon, jedno rozpoznanie i rhGH: chip bez daty i „⋯” w jednym wierszu, kafel GH zaczyna się na pierwszym ekranie', async ({ page }) => {
  const { frame } = await openTreatment(page, ONE);
  const line = frame.locator(LINE);
  await expect(line.locator('.vpt-dx-label')).toBeHidden();
  await expect(line.locator('.vpt-dx-chip .vpt-dx-name')).toHaveText('E23.0 Niedoczynność przysadki');
  await expect(line.locator('.vpt-dx-date')).toBeHidden();
  const chip = await line.locator('.vpt-dx-chip').boundingBox(), more = await frame.locator(MENU_BUTTON).boundingBox();
  expect(Math.abs(chip.y + chip.height / 2 - (more.y + more.height / 2))).toBeLessThan(4);
  expect(more.width).toBe(44);
  expect(await noSideScroll(frame)).toBe(true);
  const iframe = await page.locator('iframe.app-pane:not([hidden])').boundingBox().catch(() => null);
  const top = (await frame.locator(GH).boundingBox()).y + (iframe ? iframe.y : 0);
  expect(top).toBeLessThan(page.viewportSize().height - 150);
  await expectGhTiles(frame, true);
  expect(await noSideScroll(frame)).toBe(true);
});

test('telefon, kilka leczeń: przełącznik w jednym rzędzie, menu „⋯” w granicach ekranu', async ({ page }) => {
  const { frame } = await openTreatment(page, MANY);
  await expect(frame.locator(`${SWITCHER} .vpt-dx-label`)).toBeHidden();
  const tops = await switchTabs(frame).evaluateAll(tabs => tabs.map(tab => Math.round(tab.getBoundingClientRect().top)));
  expect(new Set(tops).size).toBe(1);
  const widths = await switchTabs(frame).evaluateAll(tabs => tabs.map(tab => tab.getBoundingClientRect().width));
  for (const width of widths) expect(width).toBeLessThan(320);
  expect(await noSideScroll(frame)).toBe(true);
  // Pozycja z prawej strony rzędu: po wyborze i przebudowie zostaje na widoku w rzędzie.
  await switchTabs(frame).nth(2).click();
  await expect(switchTabs(frame).nth(2)).toHaveAttribute('aria-selected', 'true');
  expect(await frame.locator(`${SWITCHER} .vpt-switcher-tabs`).first().evaluate(row => {
    const box = row.getBoundingClientRect(), tab = row.querySelector('[aria-selected="true"]').getBoundingClientRect();
    return tab.left >= box.left - 0.5 && tab.right <= box.right + 0.5;
  })).toBe(true);
  await switchTabs(frame).nth(1).click();
  await expect(frame.locator(GH)).toBeHidden();
  await expect(frame.locator(`${ROOT} [data-treatment-detail-id] .vpt-title-row h4`)).toHaveText('Leczenie otyłości');
  await frame.locator(MENU_BUTTON).click();
  const menu = await frame.locator(MENU).boundingBox();
  const width = await frame.evaluate(() => document.documentElement.clientWidth);
  expect(menu.x).toBeGreaterThanOrEqual(0);
  expect(menu.x + menu.width).toBeLessThanOrEqual(width + 1);
  await page.keyboard.press('Escape');
  await expect(frame.locator(MENU)).toHaveCount(0);
});

test('telefon, pacjent bez zapisów: oba przyciski widoczne i bez przewijania w bok', async ({ page }) => {
  const { frame } = await openTreatment(page, EMPTY);
  await expect(frame.locator(LINE).getByRole('button', { name: 'Dodaj rozpoznanie' })).toBeVisible();
  await expect(frame.locator(`${ROOT} .vpt-no-therapy`).getByRole('button', { name: 'Dodaj leczenie' })).toBeVisible();
  expect(await noSideScroll(frame)).toBe(true);
});
