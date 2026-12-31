import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { connect, start } from '../support/serwer-epok.mjs';

// P-OSTRZEZENIE-KODU: pasek i ekrany na urządzeniu lekarza oraz ograniczenia urządzenia, które weszło samym kodem. Dane fikcyjne.
test.describe.configure({ timeout: 120_000 });
const GODZINA = 3_600_000, DOBA = 24 * GODZINA;
const NOWE = 'Niezalezne-haslo-fikcyjnego-urzadzenia-877!';
const pasek = strona => strona.locator('.vilda-kod-pasek');
const okno = strona => strona.locator('dialog.vilda-kod-okno');
const guzik = (strona, name) => okno(strona).getByRole('button', { name, exact: true });
const tytul = (strona, name) => expect(okno(strona).getByRole('heading', { name, exact: true })).toBeVisible();
const odczytaj = strona => strona.evaluate(() => window.VildaSync.syncPull());
const zmiany = authority => authority.calls.filter(x => x.action === 'commit').length;
const pacjent = (strona, name) => strona.evaluate(n => window.VildaVault.savePatient({ name: n, user: { firstName: n.split(' ')[0], lastName: n.split(' ')[1], sex: 'F', age: 8 } }, { dedup: false }), name);

/** Konto lekarza powstaje przez sejf, więc ekran startowy trzeba zdjąć osobno. */
async function lekarz(page, context) {
  // Test włącza synchronizację zaraz po odblokowaniu. Sonda nowego urządzenia (600 ms po nim) trafiałaby w środek tej operacji
  // i pytała o pobranie danych, zasłaniając pasek. To komputer lekarza, więc jest już sprawdzony.
  await page.addInitScript(() => sessionStorage.setItem('vilda-probe-done-v1', '1'));
  const konto = await start(page, context, { wait: true });
  await page.evaluate(() => { localStorage.setItem('analyticsConsent', 'denied'); document.querySelector('#vilda-auth-ui-root').style.display = 'none'; document.documentElement.classList.remove('vilda-auth-locked'); document.querySelector('#cookieConsent, .cookie-banner')?.remove(); });
  return konto;
}

/** Drugi komputer, na którym ktoś wszedł samym kodem; numer jest już po terminie. */
async function wejscieKodem({ playwright, browserName, launchOptions, baseURL }, authority, kod, zadanie) {
  const profil = await mkdtemp(join(tmpdir(), 'vilda-ostrzezenie-'));
  const inny = await playwright[browserName].launchPersistentContext(profil, { ...launchOptions, baseURL, serviceWorkers: 'block', locale: 'pl-PL', timezoneId: 'Europe/Warsaw' });
  try {
    await connect(inny, authority, false);
    const strona = await inny.newPage();
    await strona.goto('/index.html', { waitUntil: 'domcontentloaded' });
    await strona.waitForFunction(() => window.VildaAuthUI?.isBootReady());
    const numer = authority.addCase();
    authority.waiting.shift += 73 * GODZINA;
    await strona.evaluate(() => window.VildaAuthUI.showSyncCodeRestoreScreen());
    await strona.getByRole('button', { name: /Użyj zapasowego kodu/ }).click();
    await strona.getByRole('button', { name: /Mam już numer/ }).click();
    await strona.getByLabel('Numer zgłoszenia').fill(numer);
    await strona.getByLabel('Kod odzyskiwania').fill(kod);
    await strona.getByLabel('Nowe hasło na tym urządzeniu').fill(NOWE);
    await strona.getByLabel('Powtórz nowe hasło').fill(NOWE);
    await strona.getByRole('button', { name: 'Otwórz kartotekę' }).click();
    await strona.waitForFunction(() => window.VildaVault.isUnlocked());
    await zadanie(strona);
  } finally {
    await inny.close();
    await rm(profil, { recursive: true, force: true });
  }
}

test('zgłoszenie: pasek, „To ja”, następne zgłoszenie, zatrzymanie i przejście do zmiany kodu', async ({ page, context }) => {
  const { authority } = await lekarz(page, context);
  await odczytaj(page);
  expect(await page.evaluate(() => Boolean(window.VildaOstrzezenieKodu))).toBe(false);
  await expect(pasek(page)).toHaveCount(0);

  authority.addCase();
  await odczytaj(page);
  await expect(pasek(page)).toContainText('Ktoś wysłał zgłoszenie Twoim kodem odzyskiwania. Kartoteka otworzy się najwcześniej');
  await pasek(page).getByRole('button', { name: 'Sprawdź' }).click();
  await tytul(page, 'Ktoś użył Twojego kodu odzyskiwania');
  await expect(okno(page).locator('.vilda-auth-brand-name')).toBeVisible();
  expect(await okno(page).evaluate(x => x.scrollWidth <= x.clientWidth)).toBe(true);
  await guzik(page, 'To ja, wszystko w porządku').click();
  await expect(okno(page)).toHaveCount(0);
  await expect(pasek(page)).toHaveCount(0);
  await odczytaj(page);
  await expect(pasek(page)).toHaveCount(0);

  authority.waiting.shift = GODZINA;
  authority.addCase();
  await odczytaj(page);
  await pasek(page).getByRole('button', { name: 'Sprawdź' }).click();
  await expect(okno(page)).toContainText('Ostatnie zgłoszenie');
  await guzik(page, 'To nie ja, zatrzymaj').click();
  await tytul(page, 'Zgłoszenie zatrzymane');
  await page.keyboard.press('Escape');
  await expect(okno(page)).toHaveCount(0);
  await expect(pasek(page)).toContainText('Zgłoszenie jest zatrzymane do');

  // Kolejna zmiana kodu jest jeszcze zamknięta: termin przy pasku, bez przechodzenia do Ustawień.
  authority.waiting.codeChangeAt = Date.now() + 5 * DOBA;
  await pasek(page).getByRole('button', { name: 'Zmień kod' }).click();
  await expect(pasek(page)).toContainText('Kod można zmienić ponownie od');
  authority.waiting.codeChangeAt = null;
  await pasek(page).getByRole('button', { name: 'Zmień kod' }).click();
  await page.waitForURL(/ustawienia\.html/);
  await expect(page.locator('#syncEpochSettings')).toHaveAttribute('open', '');
  await expect(page.locator('#syncEpochPassword')).toBeFocused();
  expect(await page.evaluate(() => sessionStorage.getItem('vilda-zmiana-kodu-v1'))).toBe(null);
});

test('blokada konta usuwa pasek i ekran', async ({ page, context }) => {
  const { authority } = await lekarz(page, context);
  authority.addCase();
  await odczytaj(page);
  await pasek(page).getByRole('button', { name: 'Sprawdź' }).click();
  await tytul(page, 'Ktoś użył Twojego kodu odzyskiwania');
  await page.evaluate(() => window.VildaVault.lock('test'));
  await expect(okno(page)).toHaveCount(0);
  await expect(pasek(page)).toHaveCount(0);
});

test('ktoś wszedł kodem: zatrzymanie, tylko odczyt, potwierdzenie i usunięcie', async ({ page, context, playwright, browserName, launchOptions, baseURL }) => {
  const { authority, recoveryCode } = await lekarz(page, context);
  await pacjent(page, 'Fikcyjna Anna');
  await page.evaluate(() => window.VildaSync.syncPush());
  await wejscieKodem({ playwright, browserName, launchOptions, baseURL }, authority, recoveryCode, async drugi => {
    // Nowe urządzenie: ekran raz, zapis działa, zmiana kodu i dodanie klucza są zamknięte, zanim cokolwiek przygotują.
    await expect(drugi.locator('#vilda-restore-overlay')).toContainText('Gotowe', { timeout: 30_000 });
    await expect(okno(drugi)).toHaveCount(0);
    await drugi.getByRole('button', { name: 'Przejdź do aplikacji' }).click();
    await expect(okno(drugi).getByRole('heading', { name: 'Kartoteka jest otwarta' })).toBeVisible({ timeout: 30_000 });
    await guzik(drugi, 'Przejdź do kartoteki').click();
    await expect(pasek(drugi)).toHaveCount(0);
    await odczytaj(drugi);
    await drugi.waitForTimeout(1500);
    await expect(okno(drugi)).toHaveCount(0);
    const przed = zmiany(authority);
    await pacjent(drugi, 'Fikcyjny Jan');
    await expect.poll(() => zmiany(authority), { timeout: 20_000 }).toBeGreaterThan(przed);
    const odmowa = await drugi.evaluate(pw => window.VildaVault.prepareSyncEpoch(pw).then(() => null, e => ({ code: e.code, message: e.message })), NOWE);
    expect(odmowa).toMatchObject({ code: 'SYNC_DEVICE_RESTRICTED', message: expect.stringContaining('Pełne prawa dostanie') });

    await odczytaj(page);
    await expect(pasek(page)).toContainText('Ktoś wszedł do kartoteki');
    await pasek(page).getByRole('button', { name: 'Sprawdź' }).click();
    await tytul(page, 'Ktoś wszedł Twoim kodem odzyskiwania');
    await guzik(page, 'To nie ja, zatrzymaj').click();
    await tytul(page, 'Urządzenia dodane samym kodem');
    await expect(okno(page)).toContainText('Tylko czyta dane, do potwierdzenia');
    await guzik(page, 'Zmień kod odzyskiwania').click();
    await expect(okno(page).getByRole('alert')).toContainText('Najpierw zdecyduj');

    // Zatrzymane urządzenie: zmiana zostaje na nim, bez ponawiania co odczyt, i wychodzi sama po potwierdzeniu.
    const zatrzymane = zmiany(authority);
    await pacjent(drugi, 'Fikcyjna Ewa');
    await odczytaj(drugi);
    await expect(pasek(drugi)).toContainText('To urządzenie tylko czyta kartotekę');
    await odczytaj(drugi);
    await drugi.waitForTimeout(2500);
    expect(zmiany(authority)).toBe(zatrzymane);
    // Przeładowanie w tym czasie nie gubi czekającej zmiany.
    await drugi.reload({ waitUntil: 'domcontentloaded' });
    await drugi.waitForFunction(() => window.VildaAuthUI?.isBootReady() && window.VildaVault?.isUnlocked?.());
    await odczytaj(drugi);
    await expect(pasek(drugi)).toBeVisible();
    expect(zmiany(authority)).toBe(zatrzymane);
    await pasek(drugi).getByRole('button', { name: 'Szczegóły' }).click();
    await tytul(drugi, 'To urządzenie tylko czyta');
    await guzik(drugi, 'Rozumiem').click();

    await guzik(page, 'To moje').click();
    await tytul(page, 'Zgłoszenie zatrzymane');
    await odczytaj(drugi);
    await expect.poll(() => zmiany(authority), { timeout: 20_000 }).toBeGreaterThan(zatrzymane);
    await expect(drugi.getByText('To urządzenie tylko czyta')).toHaveCount(0);

    await guzik(page, 'Urządzenia dodane samym kodem').click();
    await expect(okno(page)).toContainText('Ma pełne prawa');
    await guzik(page, 'Usuń').click();
    await tytul(page, 'Usunąć to urządzenie?');
    await guzik(page, 'Usuń urządzenie').click();
    await tytul(page, 'Zgłoszenie zatrzymane');
    expect(authority.deviceCount()).toBe(1);
  });
});

test('urządzenie, które dostało pełne prawa bez potwierdzenia, jest na liście i wymaga usunięcia', async ({ page, context, playwright, browserName, launchOptions, baseURL }) => {
  const { authority, recoveryCode } = await lekarz(page, context);
  await wejscieKodem({ playwright, browserName, launchOptions, baseURL }, authority, recoveryCode, async () => {
    authority.waiting.shift += 8 * DOBA;
    await odczytaj(page);
    await expect(pasek(page)).toContainText('Ktoś wysłał zgłoszenie');
    await pasek(page).getByRole('button', { name: 'Sprawdź' }).click();
    await tytul(page, 'Urządzenia dodane samym kodem');
    await expect(okno(page)).toContainText('Ma już pełne prawa, do potwierdzenia');
    await expect(okno(page)).toContainText('trzeba je usunąć');
    await page.keyboard.press('Escape');
    await expect(pasek(page).getByRole('button', { name: 'Sprawdź' })).toBeFocused();
    await pasek(page).getByRole('button', { name: 'Sprawdź' }).click();
    await guzik(page, 'Usuń').click();
    await guzik(page, 'Usuń urządzenie').click();
    await tytul(page, 'Zgłoszenie zatrzymane');
    expect(authority.deviceCount()).toBe(1);
  });
});

test('w aplikacji z panelami „Zmień kod” pokazuje pole hasła', async ({ page, context }) => {
  const { authority } = await lekarz(page, context);
  authority.addCase();
  authority.objectNow();
  await page.goto('/app.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.VildaAuthUI?.isBootReady() && window.VildaVault?.isUnlocked?.() && window.VildaSync);
  await odczytaj(page);
  await pasek(page).getByRole('button', { name: 'Zmień kod' }).click();
  const haslo = page.frameLocator('iframe[src*="ustawienia"]').locator('#syncEpochPassword');
  await expect(haslo).toBeFocused({ timeout: 20_000 });
  await page.waitForTimeout(1500);
  await expect(haslo).toBeInViewport();
});
