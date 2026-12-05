// Zamknięcie okna Startu nie cofa nowszych wpisów powłoki app.html (komputer).
// Okno Startu („Dodaj punkt z tej wizyty” w Leczeniu) trzyma wpis we wspólnej
// historii sesji. Gdy nad nim stoi nowszy wpis powłoki — inny panel, karta
// z wyszukiwarki w nagłówku albo powrót przyciskiem karty w menu — koordynator
// usuwa znacznik okna w miejscu, a powierzchnia powłoki i miejsce pracy zostają.
// Przy otwartym oknie przegląd pacjenta z karty nie otwiera się: przy przyciskach
// pojawia się komunikat, a okno i karta zostają bez zmian.
// Dane wyłącznie FIKCYJNE; sejf efemeryczny.
import { expect, test } from '../support/test-czas.mjs';
import { openMenuPatient } from '../support/chrome-menu-fixture.mjs';
import {
  CARD, DIALOG, LAB, NATIVE, NOTICE, otworzKarteZWyszukiwarki, otworzOkno, powlokaBezZmian, przejdzDoJednostek,
  przygotujOknoStartu, stanPowloki, zamknijOknoZRamki, znacznikiOkien,
} from '../support/historia-okien-startu.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, viewport: { width: 1440, height: 1000 },
  chwila: '2026-12-03T10:00:00Z' });
test.setTimeout(240_000);

test('zamknięcie okna Startu nie cofa nowszego panelu powłoki', async ({ page }) => {
  const { frame } = await przygotujOknoStartu(page);
  const przed = await otworzOkno(frame);
  await przejdzDoJednostek(page);
  const panel = await stanPowloki(page);

  await zamknijOknoZRamki(frame, przed);
  await powlokaBezZmian(page, panel);
  await expect(page.locator(`iframe.app-pane[title="${LAB}"]`)).toBeVisible();

  // Systemowe Wstecz dalej prowadzi z panelu do Startu, bez ponownego otwarcia okna.
  await page.goBack();
  await expect(page).toHaveURL(/#\/start$/);
  await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible();
  await expect(frame.locator(NATIVE)).toBeVisible();
  await expect(frame.locator(DIALOG)).toBeHidden();
});

test('karta z wyszukiwarki w nagłówku zostaje po zamknięciu okna Startu', async ({ page }) => {
  const { frame, id, firstName } = await przygotujOknoStartu(page);
  const przed = await otworzOkno(frame);
  const card = await otworzKarteZWyszukiwarki(page, id, firstName);
  const karta = await stanPowloki(page);
  expect(karta.state?.vildaNavSentinel).toBe(true);

  // Zamknięcie z ramki, jak przy przywróceniu stanu karty Gabinetu.
  await frame.evaluate(() => window.VildaHomePatient.closeInline(true));
  await expect(frame.locator(DIALOG)).toBeHidden();
  await expect.poll(async () => (await znacznikiOkien(frame)).some(token => !przed.includes(token))).toBe(false);
  await powlokaBezZmian(page, karta);
  await expect(card).toBeVisible();
});

test('przegląd pacjenta z karty przy otwartym oknie Startu pokazuje komunikat', async ({ page }) => {
  const { frame, id, firstName } = await przygotujOknoStartu(page);
  const przed = await otworzOkno(frame);
  const znaczniki = await znacznikiOkien(frame);
  const card = await otworzKarteZWyszukiwarki(page, id, firstName);
  const karta = await stanPowloki(page);
  const notice = card.locator(NOTICE);
  await expect(notice).toBeHidden();

  await card.getByRole('button', { name: 'Otwórz przegląd pacjenta', exact: true }).click();
  await expect(notice).toBeVisible();
  await expect(notice).toHaveText('Zakończ edycję otwartego formularza w Gabinecie, aby otworzyć przegląd pacjenta.');
  await expect(notice).toHaveAttribute('role', 'status');
  await expect(notice).toBeInViewport();
  await powlokaBezZmian(page, karta);
  await expect(card).toBeVisible();
  await expect(frame.locator(DIALOG)).toBeVisible();
  expect(await znacznikiOkien(frame)).toEqual(znaczniki);

  await card.getByRole('button', { name: 'Historia wizyt', exact: true }).click();
  await expect(notice).toHaveText('Zakończ edycję otwartego formularza w Gabinecie, aby otworzyć historię wizyt.');
  await powlokaBezZmian(page, karta);
  await expect(frame.locator(DIALOG)).toBeVisible();

  // Po zamknięciu okna ten sam przycisk otwiera przegląd w Gabinecie.
  await zamknijOknoZRamki(frame, przed);
  await powlokaBezZmian(page, karta);
  await card.getByRole('button', { name: 'Otwórz przegląd pacjenta', exact: true }).click();
  await expect(page).toHaveURL(/#\/start$/);
  await expect(page.locator(CARD)).toBeHidden();
  await expect(frame.locator(NATIVE)).toBeVisible();
});

test('powrót przyciskiem karty w menu nie jest cofany przez zamknięcie okna Startu', async ({ page }) => {
  const { frame } = await przygotujOknoStartu(page);
  const przed = await otworzOkno(frame);
  await przejdzDoJednostek(page);

  await openMenuPatient(page);
  await expect(page).toHaveURL(/#\/start$/);
  await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible();
  await expect(frame.locator(NATIVE)).toBeVisible();
  const powrot = await stanPowloki(page);
  await expect.poll(async () => (await znacznikiOkien(frame)).some(token => !przed.includes(token))).toBe(false);
  await powlokaBezZmian(page, powrot);
  await expect(page.locator(`iframe.app-pane[title="${LAB}"]`)).toBeHidden();
});
