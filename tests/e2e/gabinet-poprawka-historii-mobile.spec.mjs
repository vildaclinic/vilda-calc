// K13 na telefonie (390 × 844): linia pod poprawianym wierszem i linia o usuwanym pomiarze mieszczą się w oknie, a układ
// wiersza się nie rozjeżdża. Reguły i zapis: gabinet-poprawka-historii.spec.mjs. Osoby fikcyjne.
import { expect, test } from '../support/test-czas.mjs';
import { CHWILA, LINIA, drugaWizyta, oknoPomiarow, pomiaryW, wiersz, zastosuj } from '../support/gabinet-poprawka-historii.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: CHWILA });
test.setTimeout(180_000);

test('poprawka i usunięcie wiersza na telefonie: linie widoczne, bez przewijania w bok', async ({ page }) => {
  // Wizyty przygotowane w układzie komputera; okno pomiarów sprawdzane w szerokości telefonu.
  const phone = page.viewportSize();
  await page.setViewportSize({ width: 1280, height: 900 });
  const { frame } = await drugaWizyta(page);
  const dialog = await oknoPomiarow(frame);
  await page.setViewportSize({ width: 390, height: phone?.height ?? 844 });
  const row = await wiersz(dialog, 9, 0);
  await row.pole(3).fill('31');
  await (await wiersz(dialog, 10, 0)).usun.click();
  const po = await wiersz(dialog, 9, 0), stopka = dialog.locator('#vhomeGrowthCopyStatus');
  await expect(po.linia).toHaveText(LINIA);
  await expect(stopka).toHaveText('Pomiar 141,0 cm, 33,0 kg z 10 l. 0 mies. zniknie też z historii pomiarów.');
  const okno = await dialog.boundingBox();
  for (const linia of [po.linia, stopka]) {
    await linia.scrollIntoViewIfNeeded();
    await expect(linia).toBeInViewport({ ratio: 1 });
    const box = await linia.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(okno.x);
    expect(box.x + box.width).toBeLessThanOrEqual(okno.x + okno.width);
  }
  expect(await dialog.evaluate(node => [node, ...node.querySelectorAll('.vhome-dialog-body, .vhome-growth-panel:not([hidden])')]
    .every(item => item.scrollWidth <= item.clientWidth + 1))).toBe(true);
  await zastosuj(frame, dialog);
  await expect.poll(async () => (await pomiaryW(frame, 108)).spozycie).toMatchObject([{ h: 135, w: 31 }]);
  expect((await pomiaryW(frame, 120)).spozycie).toEqual([]);
});
