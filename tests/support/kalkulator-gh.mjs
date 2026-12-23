// Pomocnik testów strony „Kalkulator dawki GH / IGF-1” (kalkulator-gh.html, P-GH-DO-KARTY etap 5b).
import { expect } from '@playwright/test';

export const pole = (panel, nazwa) => panel.locator(`#ghKalkulator [data-gw="${nazwa}"]`);
export const linia = panel => panel.locator('#ghKalkulator .vpt-gw-line');
export const ostrzezenia = panel => panel.locator('#ghKalkulator .vpt-gw-warn:visible');
export const LINIA_BEZ_MASY = 'Wpisz masę ciała, a kalkulator poda dawkę i ilość leku.';

export async function wpisz(panel, nazwa, wartosc) {
  await pole(panel, nazwa).click();
  await pole(panel, nazwa).fill(wartosc);
  await pole(panel, nazwa).press('Enter');
  await pole(panel, nazwa).blur();
}
// Pola od nowa: bez masy, z zalecaną dawką programu SNP na kg i bez wyniku do skopiowania.
export async function czysty(panel) {
  await expect(panel.locator('#ghKalkKarta')).toBeVisible();
  await expect(pole(panel, 'masa')).toHaveValue('');
  await expect(pole(panel, 'podawana')).toHaveValue('');
  await expect(pole(panel, 'kg')).toHaveValue('0,025');
  await expect(linia(panel)).toHaveText(LINIA_BEZ_MASY);
  await expect(pole(panel, 'kopiuj')).toBeHidden();
}
export async function blokujSiec(page) {
  await page.route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort());
}
// Sama strona, bez konta i powłoki: plan PRO potwierdza atrapa. Blokadę planu na prawdziwym module sprawdza
// tests/unit/kalkulator-gh-plan.test.mjs, a stronę w powłoce — tests/e2e/kalkulator-gh.spec.mjs.
export async function otworzStrone(page, { pro = true } = {}) {
  await blokujSiec(page);
  await page.addInitScript(dostep => {
    window.VildaProAccess = { __vildaProAccess: true, hasAccess: () => dostep, isRenewing: () => false, getDisplayState: () => dostep ? 'pro' : 'free' };
  }, pro);
  await page.goto('/kalkulator-gh.html?embedded=1');
  await expect(page.locator(pro ? '#ghKalkKarta' : '#ghKalkPlan')).toBeVisible();
}
