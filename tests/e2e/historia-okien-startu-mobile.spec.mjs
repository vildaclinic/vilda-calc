// Zamknięcie okna Startu nie cofa nowszych wpisów powłoki app.html (telefon).
// Te same reguły co w historia-okien-startu.spec.mjs, na rozmiarze i dotyku
// iPhone'a: okno Startu jest arkuszem dolnym, menu powłoki to szuflada.
// Komunikat przy przyciskach karty mieści się na ekranie, bez przewijania w bok.
// Dane wyłącznie FIKCYJNE; sejf efemeryczny.
import { devices } from '@playwright/test';
import { expect, test } from '../support/test-czas.mjs';
import { openMenuPatient } from '../support/chrome-menu-fixture.mjs';
import {
  DIALOG, LAB, NATIVE, NOTICE, otworzKarteZWyszukiwarki, otworzOkno, powlokaBezZmian, przejdzDoJednostek,
  przygotujOknoStartu, stanPowloki, zamknijOknoZRamki, znacznikiOkien,
} from '../support/historia-okien-startu.mjs';

const { defaultBrowserType: _browser, ...iphone } = devices['iPhone 15 Pro'] || devices['iPhone 14 Pro'] || devices['iPhone 13'];
test.use({ ...iphone, serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: '2026-12-03T10:00:00Z' });
test.setTimeout(240_000);

const bezPrzewijaniaWBok = page => page.evaluate(() =>
  document.documentElement.scrollWidth <= document.documentElement.clientWidth);

test('telefon: zamknięcie okna Startu nie cofa nowszego panelu powłoki', async ({ page }) => {
  const { frame } = await przygotujOknoStartu(page, 'Historia-Telefon');
  const przed = await otworzOkno(frame);
  await przejdzDoJednostek(page);
  const panel = await stanPowloki(page);

  await zamknijOknoZRamki(frame, przed);
  await powlokaBezZmian(page, panel);
  await expect(page.locator(`iframe.app-pane[title="${LAB}"]`)).toBeVisible();
  expect(await bezPrzewijaniaWBok(page)).toBe(true);
});

test('telefon: karta z wyszukiwarki zostaje, a przegląd przy otwartym oknie pokazuje komunikat', async ({ page }) => {
  const { frame, id, firstName } = await przygotujOknoStartu(page, 'Historia-Telefon');
  const przed = await otworzOkno(frame);
  const znaczniki = await znacznikiOkien(frame);
  const card = await otworzKarteZWyszukiwarki(page, id, firstName);
  const karta = await stanPowloki(page);
  expect(karta.state?.vildaNavSentinel).toBe(true);

  await card.getByRole('button', { name: 'Otwórz przegląd pacjenta', exact: true }).click();
  const notice = card.locator(NOTICE);
  await expect(notice).toHaveText('Zakończ edycję otwartego formularza w Gabinecie, aby otworzyć przegląd pacjenta.');
  await expect(notice).toBeInViewport();
  expect(await bezPrzewijaniaWBok(page)).toBe(true);
  await powlokaBezZmian(page, karta);
  expect(await znacznikiOkien(frame)).toEqual(znaczniki);

  await zamknijOknoZRamki(frame, przed);
  await powlokaBezZmian(page, karta);
  await expect(card).toBeVisible();
  await expect(frame.locator(DIALOG)).toBeHidden();
});

test('telefon: powrót przyciskiem karty w menu nie jest cofany przez zamknięcie okna Startu', async ({ page }) => {
  const { frame } = await przygotujOknoStartu(page, 'Historia-Telefon');
  const przed = await otworzOkno(frame);
  await przejdzDoJednostek(page);

  await openMenuPatient(page);
  await expect(page).toHaveURL(/#\/start$/);
  await expect(frame.locator(NATIVE)).toBeVisible();
  const powrot = await stanPowloki(page);
  await expect.poll(async () => (await znacznikiOkien(frame)).some(token => !przed.includes(token))).toBe(false);
  await powlokaBezZmian(page, powrot);
  await expect(page.locator(`iframe.app-pane[title="${LAB}"]`)).toBeHidden();
  expect(await bezPrzewijaniaWBok(page)).toBe(true);
});
