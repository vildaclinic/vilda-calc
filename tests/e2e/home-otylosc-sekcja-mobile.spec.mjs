// P-OTYLOSC-DO-KARTY, etap 2, telefon: sekcja „Leczenie otyłości”, lista leczeń i pasek oceny ChPL w Gabinecie (makieta przyjęta
// 2026-12-23; pytanie 6 — „Szczegóły oceny” pod tekstem paska, jak w Karcie w oknie). Dane WYŁĄCZNIE fikcyjne.
import { expect, test } from '../support/test-czas.mjs';
import { GH, ROOT } from '../support/leczenie-wariant-a.mjs';
import { treatmentAdd } from '../support/leczenie-dzialania.mjs';
import { CHOOSER, CHWILA, NAGLOWEK, OTYLOSC, SEKCJA, naLiscie, nastolatek, otworz, wOknie } from '../support/otylosc-sekcja.mjs';

test.use({ contextOptions: { reducedMotion: 'reduce' }, chwila: CHWILA });
test.setTimeout(180_000);

/** Nic nie wystaje poza sekcję ani poza ekran. */
const wystaje = frame => frame.evaluate(sel => {
  const sekcja = document.querySelector(sel), ramka = sekcja.getBoundingClientRect();
  return { strona: document.documentElement.scrollWidth - innerWidth,
    poza: [...sekcja.querySelectorAll('*')].filter(el => el.getClientRects().length && el.getBoundingClientRect().right > ramka.right + 1 && !el.closest('svg, canvas'))
      .map(el => String(el.className)).slice(0, 5) };
}, SEKCJA);

test('telefon, GH i otyłość: obie pozycje listy na ekranie, sekcja bez przewijania w bok, pasek oceny w dwóch wierszach', async ({ page }) => {
  const { frame } = await otworz(page, nastolatek({ gh: true, otylosc: OTYLOSC }));
  await expect(frame.locator(GH)).toBeVisible();
  const pozycja = await naLiscie(frame, 'Wegovy').boundingBox();
  expect(pozycja.x + pozycja.width).toBeLessThanOrEqual(page.viewportSize().width);
  expect(pozycja.height).toBeGreaterThanOrEqual(44);
  await naLiscie(frame, 'Wegovy').tap();
  await expect(frame.locator(SEKCJA)).toBeVisible();
  await expect(frame.locator(`${NAGLOWEK} .vpt-meta`)).toHaveText('Wegovy · od 17.01.2026 · 3 wpisy');
  expect(await wystaje(frame)).toEqual({ strona: 0, poza: [] });
  const pasek = await frame.locator(`${SEKCJA} .vilda-ko-werdykt`).evaluate(node => {
    const tekst = node.querySelector('.vilda-ko-werdykt-txt').getBoundingClientRect(), link = node.querySelector('.vilda-ko-werdykt-link'), ramka = node.getBoundingClientRect(), l = link.getBoundingClientRect(), styl = getComputedStyle(link);
    return { szerokoscTekstu: tekst.width / ramka.width, podTekstem: l.top >= tekst.bottom - 12, lewa: Math.abs(l.left - tekst.left), cel: l.height, tlo: styl.backgroundColor, cien: styl.boxShadow };
  });
  expect(pasek.szerokoscTekstu).toBeGreaterThan(0.7);
  expect(pasek).toMatchObject({ podTekstem: true, tlo: 'rgba(0, 0, 0, 0)', cien: 'none' });
  expect(pasek.lewa).toBeLessThanOrEqual(1); expect(pasek.cel).toBeGreaterThanOrEqual(44);
});

test('telefon 320 px: sekcja i okno wyboru mieszczą się na szerokość', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const { frame } = await otworz(page, nastolatek({ gh: true, otylosc: OTYLOSC }));
  await naLiscie(frame, 'Wegovy').tap();
  await expect(frame.locator(SEKCJA)).toBeVisible();
  expect(await wystaje(frame)).toEqual({ strona: 0, poza: [] });
  await treatmentAdd(frame, ROOT, 'new-therapy');
  const okno = await frame.locator(CHOOSER).evaluate(node => ({ bok: node.scrollWidth - node.clientWidth, dol: innerHeight - node.getBoundingClientRect().bottom, gora: node.getBoundingClientRect().top }));
  expect(okno.bok).toBeLessThanOrEqual(1); expect(okno.gora).toBeGreaterThanOrEqual(0); expect(okno.dol).toBeGreaterThanOrEqual(0);
  await wOknie(frame, 'Inne leczenie').scrollIntoViewIfNeeded();
  await expect(wOknie(frame, 'Inne leczenie')).toBeInViewport();
});

test('telefon, pacjent bez wpisów: pusta sekcja na początku ekranu, przyciski na całą szerokość', async ({ page }) => {
  const { frame } = await otworz(page, nastolatek());
  await treatmentAdd(frame, ROOT, 'new-therapy'); await wOknie(frame).tap();
  const sekcja = frame.locator(SEKCJA);
  await expect(sekcja).toBeFocused();
  await expect(sekcja).toContainText('Nie zapisano jeszcze wpisów leczenia.');
  expect(await wystaje(frame)).toEqual({ strona: 0, poza: [] });
  const gora = await sekcja.evaluate(node => node.getBoundingClientRect().top / innerHeight);
  expect(gora).toBeGreaterThanOrEqual(0); expect(gora).toBeLessThan(0.5);
  for (const nazwa of ['Włączenie w DocPro →', 'Anuluj']) expect((await sekcja.getByRole('button', { name: nazwa }).boundingBox()).height).toBeGreaterThanOrEqual(44);
});
