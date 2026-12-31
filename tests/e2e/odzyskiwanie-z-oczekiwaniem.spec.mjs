import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { connect, password, start } from '../support/serwer-epok.mjs';

// P-ODZYSKIWANIE-Z-OCZEKIWANIEM: wejście samym kodem, gdy serwer wymaga 72 godzin czekania. Wszystkie dane są fikcyjne.
test.describe.configure({ timeout: 120_000 });
const NOWE = 'Niezalezne-haslo-fikcyjnego-urzadzenia-877!';
const NUMER = '0001-M2XD-9RTA-HC6P-W3EN-5VJB';

async function drugiKomputer({ playwright, browserName, launchOptions, baseURL }, authority, zadanie, opcje = {}) {
  const profil = await mkdtemp(join(tmpdir(), 'vilda-oczekiwanie-'));
  let okno;
  const otworz = async () => {
    await okno?.close();
    okno = await playwright[browserName].launchPersistentContext(profil, { ...launchOptions, baseURL, serviceWorkers: 'block', locale: 'pl-PL', timezoneId: 'Europe/Warsaw', ...opcje });
    await connect(okno, authority, false);
    const strona = await okno.newPage();
    await strona.goto('/index.html', { waitUntil: 'domcontentloaded' });
    await strona.waitForFunction(() => window.VildaAuthUI?.isBootReady());
    return strona;
  };
  try { await zadanie(otworz); } finally {
    await okno?.close();
    await rm(profil, { recursive: true, force: true });
  }
}
const doKodu = async strona => {
  await strona.evaluate(() => window.VildaAuthUI.showSyncCodeRestoreScreen());
  await strona.getByRole('button', { name: /Użyj zapasowego kodu/ }).click();
};
const tytul = (strona, nazwa) => expect(strona.getByRole('heading', { name: nazwa, exact: true })).toBeVisible();
async function wyslij(strona, kod) {
  await tytul(strona, 'Odzyskaj dostęp kodem');
  await strona.getByLabel('Kod odzyskiwania').fill(kod);
  await strona.getByRole('button', { name: 'Wyślij zgłoszenie' }).click();
}
async function otworzKartoteke(strona, kod, numer) {
  if (numer) await strona.getByLabel('Numer zgłoszenia').fill(numer);
  await strona.getByLabel('Kod odzyskiwania').fill(kod);
  await strona.getByLabel('Nowe hasło na tym urządzeniu').fill(NOWE);
  await strona.getByLabel('Powtórz nowe hasło').fill(NOWE);
  await strona.getByRole('button', { name: 'Otwórz kartotekę' }).click();
}
const odblokowany = strona => strona.waitForFunction(() => window.VildaVault.isUnlocked());

const GODZINA = 3_600_000, DOBA = 24 * GODZINA;
const NUMER2 = NUMER.replace('0001', '0002');
const zegar = (strona, ms) => strona.evaluate(o => { const teraz = Date.now; Date.now = () => teraz() + o; }, ms);
const numer = strona => strona.locator('.vilda-wejscie-numer strong');
const blad = strona => strona.locator('.vilda-wejscie-kod .vilda-auth-error');
const guzik = (strona, name) => strona.getByRole('button', { name, exact: true });
const zapisane = strona => strona.evaluate(() => Object.keys(localStorage).filter(k => /^vilda-(zgloszenia-v1|v4-rebind:)/.test(k)));
const miesciSie = async strona => expect(await strona.evaluate(() => document.querySelector('.vilda-auth-overlay').scrollWidth <= window.innerWidth)).toBe(true);

test('zgłoszenie, numer do pliku, powrót po terminie i ponowienie po utraconej odpowiedzi', async ({ page, context, playwright, browserName, launchOptions, baseURL }) => {
  const { authority, recoveryCode } = await start(page, context, { wait: true });
  await page.evaluate(() => window.VildaVault.savePatient({ name: 'Fikcyjna Anna', user: { firstName: 'Fikcyjna', lastName: 'Anna', sex: 'F', age: 8 } }, { dedup: false }));
  await page.evaluate(() => window.VildaSync.syncPush());
  await drugiKomputer({ playwright, browserName, launchOptions, baseURL }, authority, async otworz => {
    let strona = await otworz();
    await doKodu(strona);
    await wyslij(strona, recoveryCode);
    await tytul(strona, 'Zgłoszenie przyjęte');
    await expect(strona.locator('.vilda-wejscie-kod')).toContainText('72 godziny');
    await expect(numer(strona)).toHaveText(NUMER);
    const [plik] = await Promise.all([strona.waitForEvent('download'), guzik(strona, 'Pobierz numer do pliku').click()]);
    expect(plik.suggestedFilename()).toBe('numer-zgloszenia.txt');
    const tresc = await readFile(await plik.path(), 'utf8');
    expect(tresc).toContain(NUMER);
    expect(tresc).not.toContain('vsr4.');
    // Kod nie zostaje w przeglądarce, a drugie wysłanie tego samego kodu nie przesuwa terminu ani nie zapisuje poświadczenia.
    expect(await strona.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).not.toContain(recoveryCode.split('.')[2]);
    await guzik(strona, 'Użyj innego kodu').click();
    await wyslij(strona, recoveryCode);
    await expect(numer(strona)).toHaveText(NUMER);
    expect(await zapisane(strona)).toEqual(['vilda-zgloszenia-v1']);

    // Ta sama przeglądarka pamięta numer. Zegar urządzenia spieszy się o 4 doby: serwer i tak podaje prawdziwy termin.
    strona = await otworz();
    await doKodu(strona);
    await tytul(strona, 'Zgłoszenie przyjęte');
    await expect(strona.locator('.vilda-wejscie-kod')).toContainText('Zgłoszenie zapisane w tej przeglądarce');
    await zegar(strona, 4 * DOBA);
    await expect(strona.getByRole('heading', { name: 'Możesz już wejść' })).toBeVisible({ timeout: 20_000 });
    await otworzKartoteke(strona, recoveryCode);
    await tytul(strona, 'Zgłoszenie przyjęte');
    expect(authority.deviceCount()).toBe(1);

    // Po terminie serwer dodaje urządzenie, ale odpowiedź ginie, a przeglądarka zostaje zamknięta.
    authority.waiting.shift = 72 * GODZINA + 1000;
    authority.waiting.loseRecover = true;
    await guzik(strona, 'Użyj innego kodu').click();
    await wyslij(strona, recoveryCode);
    await tytul(strona, 'Możesz już wejść');
    await otworzKartoteke(strona, recoveryCode);
    await expect(blad(strona)).toContainText('Brak odpowiedzi serwera');
    expect(authority.deviceCount()).toBe(2);
    strona = await otworz();
    await doKodu(strona);
    await guzik(strona, 'Użyj innego kodu').click();
    await wyslij(strona, recoveryCode);
    await tytul(strona, 'Możesz już wejść');
    // „Wstecz” w trakcie otwierania: konto się otwiera, a ekran logowania nie zostaje nad nim.
    authority.waiting.delayRecover = 1500;
    await otworzKartoteke(strona, recoveryCode, '0001 m2xd–9rta hc6p w3en 5vjb');
    await guzik(strona, 'Wstecz').click();
    await odblokowany(strona);
    await expect(strona.locator('.vilda-auth-overlay')).toBeHidden();
    expect(authority.deviceCount()).toBe(2);
    await expect.poll(() => strona.evaluate(async () => (await window.VildaVault.listPatients()).map(p => p.header.name)), { timeout: 20_000 }).toEqual(['Fikcyjna Anna']);
    expect(await zapisane(strona)).toEqual([]);
  });
});

test('sprzeciw po wysłaniu nie gubi numeru, a usunięte urządzenie wraca z tym samym numerem', async ({ page, context, playwright, browserName, launchOptions, baseURL }) => {
  const { authority, recoveryCode } = await start(page, context, { wait: true }), reszta = { playwright, browserName, launchOptions, baseURL };
  await drugiKomputer(reszta, authority, async otworz => {
    let strona = await otworz();
    await doKodu(strona);
    await wyslij(strona, recoveryCode);
    await tytul(strona, 'Zgłoszenie przyjęte');
    // Przeglądarka nie wie o sprzeciwie. Po 18 dobach zapisany w niej termin minął, a numer nadal działa.
    authority.waiting.shift = DOBA;
    authority.objectNow();
    authority.waiting.shift = 18 * DOBA;
    strona = await otworz();
    await zegar(strona, 18 * DOBA);
    await doKodu(strona);
    await guzik(strona, 'Użyj innego kodu').click();
    await wyslij(strona, recoveryCode);
    await tytul(strona, 'Możesz już wejść');
    await expect(strona.getByLabel('Numer zgłoszenia')).toHaveValue(NUMER);
    await otworzKartoteke(strona, recoveryCode, '0001-M2XD');
    await expect(blad(strona)).toContainText('24 znaki');
    await otworzKartoteke(strona, recoveryCode, NUMER.replace('0001', '0009'));
    await expect(blad(strona)).toContainText('nie pasuje do tego kodu');
    // Odpowiedź ginie, a inne urządzenie usuwa to połączenie. Numer jest znów wolny i przyjmuje nowe poświadczenie.
    authority.waiting.loseRecover = true;
    await otworzKartoteke(strona, recoveryCode, NUMER);
    await expect(blad(strona)).toContainText('Brak odpowiedzi serwera');
    authority.removeCaseDevice();
    await otworzKartoteke(strona, recoveryCode, NUMER);
    await odblokowany(strona);
    expect(authority.deviceCount()).toBe(2);
  });
  await drugiKomputer(reszta, authority, async otworz => {
    const strona = await otworz();
    await doKodu(strona);
    await guzik(strona, 'Mam już numer zgłoszenia').click();
    await otworzKartoteke(strona, recoveryCode, NUMER);
    await expect(blad(strona)).toContainText('na innym urządzeniu');
    expect(await strona.evaluate(() => localStorage.getItem('vilda-zgloszenia-v1'))).toBeNull();
    expect(authority.deviceCount()).toBe(2);
  });
});

test('dotychczasowy ekran przy oczekiwaniu, kilka zgłoszeń i telefon 360 px', async ({ page, context, playwright, browserName, launchOptions, baseURL }) => {
  const { authority, recoveryCode } = await start(page, context, { wait: true });
  await drugiKomputer({ playwright, browserName, launchOptions, baseURL }, authority, async otworz => {
    const strona = await otworz();
    await doKodu(strona);
    await tytul(strona, 'Odzyskaj dostęp kodem');
    await miesciSie(strona);
    await strona.evaluate(() => window.VildaAuthUI.showBackupCodeRestoreScreen());
    await strona.locator('.vilda-auth-screen textarea').fill(recoveryCode);
    await strona.getByPlaceholder('Nowe hasło na tym urządzeniu').fill(password);
    await strona.getByPlaceholder('Powtórz nowe hasło').fill(password);
    await strona.getByRole('button', { name: 'Odtwórz konto z kodem' }).click();
    await tytul(strona, 'Zgłoszenie przyjęte');
    await miesciSie(strona);
    // Drugi numer tego samego kodu nie wypiera pierwszego; liczy się wcześniejszy termin.
    authority.waiting.shift = DOBA;
    await strona.evaluate(() => window.VildaAuthUI.showBackupCodeRestoreScreen());
    await strona.locator('.vilda-auth-screen textarea').fill(recoveryCode);
    await strona.getByPlaceholder('Nowe hasło na tym urządzeniu').fill(password);
    await strona.getByPlaceholder('Powtórz nowe hasło').fill(password);
    await strona.getByRole('button', { name: 'Odtwórz konto z kodem' }).click();
    await expect(numer(strona)).toHaveText(NUMER2);
    await doKodu(strona);
    await wyslij(strona, recoveryCode);
    await expect(numer(strona)).toHaveText(NUMER);
    authority.objectNow();
    await guzik(strona, 'Użyj innego kodu').click();
    await wyslij(strona, recoveryCode);
    await tytul(strona, 'Zgłoszenie wstrzymane');
    await expect(strona.locator('.vilda-wejscie-kod')).toContainText('Tylko do odczytu');
    await expect(strona.locator('.vilda-wejscie-kod')).toContainText('Numer działa do');
    await miesciSie(strona);
    await guzik(strona, 'Mam inny numer zgłoszenia').click();
    await tytul(strona, 'Wejdź z numerem');
    await expect(strona.getByLabel('Kod odzyskiwania')).toHaveValue(recoveryCode);
    await miesciSie(strona);
    expect(authority.deviceCount()).toBe(1);
  }, { viewport: { width: 360, height: 740 } });
});

test('poprzednie ekrany: po odpowiedzi „czekaj” jest pole numeru i kod otwiera konto po terminie', async ({ page, context, playwright, browserName, launchOptions, baseURL }) => {
  const { authority, recoveryCode } = await start(page, context, { wait: true });
  await drugiKomputer({ playwright, browserName, launchOptions, baseURL }, authority, async otworz => {
    const strona = await otworz();
    await strona.goto('/index.html?nowe-wejscie=0', { waitUntil: 'domcontentloaded' });
    await strona.waitForFunction(() => window.VildaAuthUI?.isBootReady());
    await doKodu(strona);
    const pole = strona.getByPlaceholder(/Numer wcześniejszego zgłoszenia/);
    await expect(pole).toBeHidden();
    await strona.locator('.vilda-auth-screen textarea').fill(recoveryCode);
    await strona.getByPlaceholder('Nowe hasło na tym urządzeniu').fill(NOWE);
    await strona.getByPlaceholder('Powtórz nowe hasło').fill(NOWE);
    const wejdz = strona.getByRole('button', { name: 'Odtwórz konto z kodem' });
    await wejdz.click();
    await expect(strona.locator('.vilda-auth-screen .vilda-auth-error')).toContainText(NUMER);
    authority.waiting.shift = 72 * GODZINA + 1000;
    await pole.fill(NUMER);
    await wejdz.click();
    await odblokowany(strona);
    expect(authority.deviceCount()).toBe(2);
  });
});

test('numer wpisany ręcznie zostaje po utraconej odpowiedzi, a spóźniony zegar i nieważny numer nie zamykają drogi', async ({ page, context, playwright, browserName, launchOptions, baseURL }) => {
  const { authority, recoveryCode } = await start(page, context, { wait: true }), reszta = { playwright, browserName, launchOptions, baseURL };
  await drugiKomputer(reszta, authority, async otworz => {
    let strona = await otworz();
    await doKodu(strona);
    await wyslij(strona, recoveryCode);
    await tytul(strona, 'Zgłoszenie przyjęte');
    strona = await otworz();
    // Numer stracił ważność po 17 dobach, zegar komputera się spóźnia: próba usuwa numer i proponuje nowe zgłoszenie.
    authority.waiting.shift = 20 * DOBA;
    await doKodu(strona);
    await guzik(strona, 'Wejdź z tym numerem').click();
    await expect(guzik(strona, 'Wyślij nowe zgłoszenie')).toHaveCount(0);
    await otworzKartoteke(strona, recoveryCode);
    await expect(blad(strona)).toContainText('stracił ważność');
    await guzik(strona, 'Wyślij nowe zgłoszenie').click();
    await wyslij(strona, recoveryCode);
    await expect(numer(strona)).toHaveText(NUMER2);
  });
  authority.waiting.shift += 73 * GODZINA;
  await drugiKomputer(reszta, authority, async otworz => {
    let strona = await otworz();
    await doKodu(strona);
    await guzik(strona, 'Mam już numer zgłoszenia').click();
    authority.waiting.loseRecover = true;
    await otworzKartoteke(strona, recoveryCode, NUMER2);
    await expect(blad(strona)).toContainText('Brak odpowiedzi serwera');
    strona = await otworz();
    await doKodu(strona);
    await guzik(strona, 'Użyj innego kodu').click();
    await wyslij(strona, recoveryCode);
    await expect(strona.getByLabel('Numer zgłoszenia')).toHaveValue(NUMER2);
    await otworzKartoteke(strona, recoveryCode);
    await odblokowany(strona);
    expect(authority.deviceCount()).toBe(2);
  });
});

test('dwie karty naraz zachowują poświadczenie, z którym serwer związał numer', async ({ page }) => {
  await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.VildaSyncEpoch);
  const wynik = await page.evaluate(async () => {
    const kod = 'vsr4.' + 'a'.repeat(64) + '.' + 'A'.repeat(43), proba = opcje => window.VildaSyncEpoch.recoveryAttempt(kod, opcje);
    const klucze = () => Object.keys({ ...localStorage, ...sessionStorage }).filter(k => k.startsWith('vilda-v4-rebind:')).length;
    const [a, b] = [await proba({ lasting: true }), await proba({ lasting: true })], przed = klucze();
    const [pierwsza, druga] = [await a.keep(), await b.keep()], potem = (await proba({ lasting: true })).deviceCapability;
    const nowa = await proba({ lasting: true, renew: true }), odnowiona = await nowa.keep();
    nowa.finish();
    return { rozne: a.deviceCapability !== b.deviceCapability, przed, wspolna: pierwsza === druga && druga === potem, odnowiona: odnowiona !== pierwsza, po: klucze() };
  });
  expect(wynik).toEqual({ rozne: true, przed: 0, wspolna: true, odnowiona: true, po: 0 });
});

test('serwer bez odpowiedzi przez 2,5 s: dotychczasowy ekran kodu', async ({ page, context }) => {
  await connect(context, { handle: route => (route.request().url().endsWith('/v1/health') ? new Promise(() => {}) : route.fulfill({ status: 404, json: {} })) });
  await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.VildaAuthUI?.isBootReady());
  await doKodu(page);
  await expect(page.getByRole('heading', { name: 'Zapasowy kod dostępu' })).toBeVisible({ timeout: 6000 });
});

test('serwer bez oczekiwania: dotychczasowy ekran kodu', async ({ page, context }) => {
  await connect(context, { handle: route => route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, json: { ok: true } }) });
  await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.VildaAuthUI?.isBootReady());
  await doKodu(page);
  await expect(page.getByRole('heading', { name: 'Zapasowy kod dostępu' })).toBeVisible();
});
