// „Dawka GH / IGF-1” na telefonie (plansza 5B-4, decyzja właściciela 5B 3 z 2026-12-22): pola jedno pod drugim, masa nad
// preparatem, wartości mieszczą się obok jednostek, cele dotyku ≥ 44 px, bez przewijania strony w bok; karta planu PRO.
import { devices } from '@playwright/test';
import { expect, test } from '../support/test-czas.mjs';
import { ostrzezenia, otworzStrone, pole, wpisz } from '../support/kalkulator-gh.mjs';
import { planPro } from '../support/nazwa-produktu.mjs';

const { defaultBrowserType: _browser, ...iphone } = devices['iPhone 15 Pro'] || devices['iPhone 14 Pro'] || devices['iPhone 13'];
test.use({ ...iphone, serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: '2026-12-22T10:00:00Z' });

const uklad = page => page.evaluate(() => {
  const widac = e => e.getClientRects().length > 0, r = e => e.getBoundingClientRect(), blok = document.querySelector('.vpt-gw');
  const kontrolki = [...document.querySelectorAll('#ghKalkKarta input, #ghKalkKarta select, #ghKalkKarta button')].filter(widac);
  return {
    kolejnosc: ['program', 'masa', 'preparat', 'podawana', 'kg'].map(n => Math.round(r(blok.querySelector(`[data-gw="${n}"]`)).top)),
    lewe: new Set(['program', 'masa', 'preparat'].map(n => Math.round(r(blok.querySelector(`[data-gw="${n}"]`)).left))).size,
    ciasne: kontrolki.filter(e => e.matches('input, button') && e.scrollWidth > e.clientWidth).map(e => e.dataset.gw || e.textContent.trim()),
    male: kontrolki.filter(e => r(e).height < 44).map(e => e.dataset.gw || e.textContent.trim()),
    wBok: document.scrollingElement.scrollWidth > document.scrollingElement.clientWidth,
  };
});

test('Pola jedno pod drugim, wartości mieszczą się w polach, bez przewijania w bok', async ({ page }) => {
  await otworzStrone(page);
  const sprawdz = async () => {
    const u = await uklad(page);
    expect(u.kolejnosc).toEqual([...u.kolejnosc].sort((a, b) => a - b));
    expect(u.kolejnosc[1]).toBeGreaterThan(u.kolejnosc[0]);
    expect(u.kolejnosc[2]).toBeGreaterThan(u.kolejnosc[1]);
    expect({ lewe: u.lewe, ciasne: u.ciasne, male: u.male, wBok: u.wBok }).toEqual({ lewe: 1, ciasne: [], male: [], wBok: false });
  };
  await sprawdz();
  await wpisz(page, 'masa', '40,2');
  await wpisz(page, 'podawana', '1,4');
  await wpisz(page, 'masa', '32');
  await expect(ostrzezenia(page)).toHaveCount(1);
  await sprawdz();
  // Najdłuższa jednostka (mg/kg/tydz) i „Inny okres”.
  await pole(page, 'preparat').selectOption({ label: 'Ngenla 24 mg' });
  await page.getByRole('button', { name: 'Inny okres' }).tap();
  await expect(pole(page, 'dni')).toBeVisible();
  await sprawdz();
  // Wąski telefon (344 px), a potem najwęższy albo powiększony ekran iPhone'a (320 px): liczby obok jednostek i napisy
  // przycisków dalej całe.
  for (const width of [344, 320]) {
    await page.setViewportSize({ width, height: 693 });
    await sprawdz();
    // Data z całym rokiem i ikona kalendarza zajmują ok. 130 px (obcięcia w polu daty nie widać w scrollWidth).
    expect((await pole(page, 'data').boundingBox()).width).toBeGreaterThanOrEqual(130);
  }
  await pole(page, 'preparat').selectOption({ label: 'Omnitrope 10 mg' });
  await wpisz(page, 'masa', '40,2');
  await expect(pole(page, 'kg')).toHaveValue('0,025');
  await sprawdz();
});

test('Karta planu PRO mieści się na ekranie', async ({ page }) => {
  await otworzStrone(page, { pro: false });
  const przycisk = page.getByRole('link', { name: `Odblokuj ${planPro}` });
  await expect(przycisk).toBeVisible();
  await expect(page.locator('#ghKalkulator [data-gw]')).toHaveCount(0);
  const { wysokosc, wBok } = await przycisk.evaluate(e => ({ wysokosc: e.getBoundingClientRect().height,
    wBok: document.scrollingElement.scrollWidth > document.scrollingElement.clientWidth }));
  expect(wysokosc).toBeGreaterThanOrEqual(44);
  expect(wBok).toBe(false);
});
