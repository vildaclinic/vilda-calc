import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { connect, password, start } from '../support/serwer-epok.mjs';

// P-ZMIANA-KODU: trzy kroki zmiany kodu, odmowy serwera, przerwane połączenie i sprawdzenie zapisanego kodu. Dane fikcyjne.
test.describe.configure({ timeout: 60_000 });
const DOBA = 86_400_000;
const pasek = strona => strona.locator('.vilda-kod-pasek');
const okno = strona => strona.locator('dialog.vilda-kod-okno');
const guzik = (strona, name) => okno(strona).getByRole('button', { name, exact: true });
const tytul = (strona, name) => expect(okno(strona).getByRole('heading', { name, exact: true })).toBeVisible({ timeout: 15_000 });
const pacjent = (strona, n) => strona.evaluate(x => window.VildaVault.savePatient({ name: x, user: { firstName: x.split(' ')[0], lastName: x.split(' ')[1], sex: 'F', age: 8 } }, { dedup: false }), n);
const wyslij = strona => strona.evaluate(() => window.VildaSync.syncPush().then(() => 'ok', e => e.code || e.message));
const stan = strona => strona.evaluate(() => window.VildaVault.getSyncEpochStatus());
const bezPoziomego = async strona => expect(await okno(strona).evaluate(x => x.scrollWidth <= x.clientWidth)).toBe(true);

async function lekarz(page, context, opcje) {
  await page.addInitScript(() => sessionStorage.setItem('vilda-probe-done-v1', '1'));
  const konto = await start(page, context, opcje);
  await odslon(page);
  await page.evaluate(() => window.VildaSyncIntegration.setSyncEnabled(true));
  await pacjent(page, 'Alicja Pierwsza');
  expect(await wyslij(page)).toBe('ok');
  return konto;
}
const odslon = strona => strona.evaluate(() => {
  localStorage.setItem('analyticsConsent', 'denied');
  document.querySelector('#vilda-auth-ui-root').style.display = 'none';
  document.documentElement.classList.remove('vilda-auth-lock');
});
/** Bez synchronizacji w tle aplikacja nie domknie przyjętej zmiany sama, zanim test użyje ekranu. */
const tlo = (strona, wlaczona) => strona.evaluate(x => window.VildaSyncIntegration.setSyncEnabled(x), wlaczona);
const otworz = (strona, krok = 'zmien') => strona.evaluate(k => window.VildaEpochSync.noteCodeChange(window.VildaVault, k), krok);
/** Kroki 1 i 2; zwraca nowy kod z ekranu. */
async function doPotwierdzenia(strona) {
  await tytul(strona, 'Zmień kod odzyskiwania');
  await okno(strona).getByLabel('Hasło do konta').fill(password);
  await guzik(strona, 'Pokaż nowy kod').click();
  await tytul(strona, 'Zapisz nowy kod');
  const kod = await okno(strona).locator('.vilda-kod-nowy code').textContent();
  expect(kod).toMatch(/^vsr4\.[a-f0-9]{64}\.[\w-]{43}$/);
  await guzik(strona, 'Kod zapisany, dalej').click();
  await tytul(strona, 'Sprawdź swój zapis');
  return kod;
}
async function zmien(strona, klucze = false) {
  const kod = await doPotwierdzenia(strona);
  await okno(strona).getByLabel('Zapisany kod').fill(kod);
  if (klucze) await okno(strona).getByRole('checkbox').check();
  await guzik(strona, 'Zmień kod').click();
  return kod;
}
/** Zwykła synchronizacja działa: nowy pacjent trafia na serwer. */
async function dziala(strona, authority) {
  await expect(pasek(strona)).toHaveCount(0);
  const przed = authority.current().sequence;
  await pacjent(strona, 'Celina Nowsza');
  expect(await wyslij(strona)).toBe('ok');
  expect(authority.current().sequence).toBeGreaterThan(przed);
}

test('trzy kroki: zapis kodu, sprawdzenie kopii, nowy kod działa, a stary nie', async ({ page, context }, info) => {
  const { authority, recoveryCode } = await lekarz(page, context);
  await otworz(page);
  await tytul(page, 'Zmień kod odzyskiwania');
  await expect(okno(page)).toContainText('Krok 1 z 3');
  await bezPoziomego(page);
  await page.screenshot({ path: info.outputPath('krok-1.png') });
  await guzik(page, 'Pokaż nowy kod').click();
  await expect(okno(page).getByRole('alert')).toContainText('Wpisz hasło');
  await okno(page).getByLabel('Hasło do konta').fill('nie-to-haslo-123!');
  await page.keyboard.press('Enter');
  await expect(okno(page).getByRole('alert')).toContainText('To hasło nie pasuje do konta');
  await okno(page).getByLabel('Hasło do konta').fill(password);
  await page.keyboard.press('Enter');
  await tytul(page, 'Zapisz nowy kod');
  const kod = await okno(page).locator('.vilda-kod-nowy code').textContent();
  await page.screenshot({ path: info.outputPath('krok-2.png') });
  await bezPoziomego(page);

  const pobrany = page.waitForEvent('download', x => x.suggestedFilename().endsWith('.txt'));
  await guzik(page, 'Zapisz do pliku').click();
  const plik = await pobrany;
  expect(plik.suggestedFilename()).toBe('kod-odzyskiwania-wagaiwzrost.txt');
  expect(await readFile(await plik.path(), 'utf8')).toContain(kod);
  await page.evaluate(() => { window.print = () => { window.wydruk = [...document.querySelectorAll('.vilda-kod-wydruk')].map(x => x.textContent).join(''); }; });
  await guzik(page, 'Drukuj').click();
  expect(await page.evaluate(() => window.wydruk)).toContain(kod);
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.vilda-kod-wydruk')).toBeVisible();
  await expect(okno(page)).toBeHidden();
  await page.emulateMedia({ media: 'screen' });
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await expect(page.locator('.vilda-kod-wydruk')).toHaveCount(0);

  await guzik(page, 'Kod zapisany, dalej').click();
  await tytul(page, 'Sprawdź swój zapis');
  await page.screenshot({ path: info.outputPath('krok-3.png') });
  await okno(page).getByLabel('Zapisany kod').fill(recoveryCode);
  await guzik(page, 'Zmień kod').click();
  await expect(okno(page).getByRole('alert')).toContainText('To nie jest nowy kod');
  expect((await stan(page)).started).toBe(false);
  expect(authority.current().epoch).toBe(1);
  await okno(page).getByLabel('Zapisany kod').fill(kod.slice(0, 60) + '\n ' + kod.slice(60));
  await guzik(page, 'Zmień kod').click();
  await tytul(page, 'Kod jest zmieniony');
  await page.screenshot({ path: info.outputPath('gotowe.png') });
  // Funkcje serwera są wyłączone, więc ekran nic o nich nie obiecuje.
  await expect(okno(page)).not.toContainText('72 godziny');
  await expect(okno(page)).not.toContainText('Poprzedni kod zachowaj');
  expect(authority.waiting.rotated).toEqual([{ epoch: 2, keep: false }]);
  await guzik(page, 'Przejdź do kartoteki').click();
  await dziala(page, authority);

  await otworz(page, 'sprawdz');
  await tytul(page, 'Sprawdź zapisany kod');
  await okno(page).getByLabel('Zapisany kod').fill('to nie kod');
  await guzik(page, 'Sprawdź kod').click();
  await expect(okno(page).getByRole('alert')).toContainText('To nie jest cały kod');
  await okno(page).getByLabel('Zapisany kod').fill(recoveryCode);
  await guzik(page, 'Sprawdź kod').click();
  await expect(okno(page).getByRole('alert')).toContainText('To nie jest obecny kod');
  const przed = authority.calls.length;
  await okno(page).getByLabel('Zapisany kod').fill(kod);
  await guzik(page, 'Sprawdź kod').click();
  await expect(okno(page)).toContainText('Kod się zgadza.');
  expect(authority.calls.slice(przed).filter(x => x.action.startsWith('recover'))).toEqual([]);
  await page.screenshot({ path: info.outputPath('sprawdz.png') });
  await guzik(page, 'Gotowe').click();
  await expect(okno(page)).toHaveCount(0);
});

test('włączone oczekiwanie i archiwum: ekran mówi o 72 godzinach i o poprzednim kodzie', async ({ page, context }) => {
  const { authority } = await lekarz(page, context, { wait: true });
  authority.waiting.archive = true;
  await otworz(page);
  await zmien(page, true);
  await tytul(page, 'Kod jest zmieniony');
  await expect(okno(page)).toContainText('72 godziny czekania');
  await expect(okno(page)).toContainText('Poprzedni kod zachowaj do ' + new Date(Date.now() + 30 * DOBA).toLocaleDateString('pl-PL', { day: 'numeric', month: 'long', timeZone: 'Europe/Warsaw' }) + '.');
  expect(authority.waiting.rotated).toEqual([{ epoch: 2, keep: true }]);
  await guzik(page, 'Połącz inne urządzenie').click();
  await page.waitForURL(/ustawienia\.html#settings-section-login/);
});

test('przerwane połączenie, serwer nie dostał zmiany: pasek, przeładowanie i dokończenie', async ({ page, context }, info) => {
  const { authority } = await lekarz(page, context);
  authority.waiting.loseRotate = 'before';
  await otworz(page);
  const kod = await zmien(page, true);
  await tytul(page, 'Zmiana kodu nie jest dokończona');
  await expect(okno(page)).toContainText('Zachowaj oba kody');
  await page.screenshot({ path: info.outputPath('niedokonczona.png') });
  await guzik(page, 'Zrobię to później').click();
  await expect(pasek(page)).toContainText('Zmiana kodu odzyskiwania nie jest dokończona.');
  await pacjent(page, 'Beata Zalegla');

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.VildaAuthUI?.isBootReady() && window.VildaVault?.isUnlocked?.() && window.VildaSync);
  await expect(pasek(page)).toContainText('Zmiana kodu odzyskiwania nie jest dokończona.', { timeout: 20_000 });
  await pasek(page).getByRole('button', { name: 'Dokończ' }).click();
  await tytul(page, 'Zmiana kodu nie jest dokończona');
  await okno(page).getByLabel('Hasło do konta').fill('nie-to-haslo-123!');
  await guzik(page, 'Dokończ zmianę').click();
  await expect(okno(page).getByRole('alert')).toContainText('To hasło nie pasuje');
  await okno(page).getByLabel('Hasło do konta').fill(password);
  await guzik(page, 'Dokończ zmianę').click();
  await tytul(page, 'Kod jest zmieniony');
  // Wybór kluczy dostępu przetrwał przeładowanie, a zmiana poszła raz.
  expect(authority.waiting.rotated).toEqual([{ epoch: 2, keep: true }]);
  expect(await page.evaluate(k => window.VildaVault.checkRecoveryCode(k), kod)).toBe(true);
  await guzik(page, 'Przejdź do kartoteki').click();
  await dziala(page, authority);
});

for (const sposob of ['hasłem', 'zwykłą synchronizacją']) {
  test('przerwane połączenie, serwer przyjął zmianę: dokończenie ' + sposob, async ({ page, context }) => {
    const { authority } = await lekarz(page, context);
    authority.waiting.loseRotate = 'after';
    await tlo(page, false);
    await otworz(page);
    const kod = await zmien(page, true);
    await tytul(page, 'Zmiana kodu nie jest dokończona');
    if (sposob === 'hasłem') {
      await okno(page).getByLabel('Hasło do konta').fill(password);
      await guzik(page, 'Dokończ zmianę').click();
    } else {
      await guzik(page, 'Zrobię to później').click();
      await expect(pasek(page)).toContainText('Zmiana kodu odzyskiwania nie jest dokończona.');
      await tlo(page, true);
      await pacjent(page, 'Beata Zalegla');
      await expect(pasek(page)).toContainText('Zmiana kodu odzyskiwania jest dokończona. Działa nowy kod.', { timeout: 15_000 });
      await pasek(page).getByRole('button', { name: 'Szczegóły' }).click();
    }
    await tytul(page, 'Kod jest zmieniony');
    expect(authority.waiting.rotated).toEqual([{ epoch: 2, keep: true }]);
    expect(await page.evaluate(k => window.VildaVault.checkRecoveryCode(k), kod)).toBe(true);
    await guzik(page, 'Przejdź do kartoteki').click();
    await dziala(page, authority);
  });
}

test('synchronizacja domyka zmianę w chwili kliknięcia „Dokończ zmianę”: nie powstaje kolejny kod', async ({ page, context }) => {
  const { authority } = await lekarz(page, context);
  authority.waiting.loseRotate = 'after';
  await tlo(page, false);
  await otworz(page);
  const kod = await zmien(page);
  await tytul(page, 'Zmiana kodu nie jest dokończona');
  await okno(page).getByLabel('Hasło do konta').fill(password);
  await page.evaluate(async () => {
    const domkniecie = window.VildaVault.getEpochSyncContext();
    [...document.querySelectorAll('dialog.vilda-kod-okno button')].find(x => x.textContent === 'Dokończ zmianę').click();
    await domkniecie;
  });
  await tytul(page, 'Kod jest zmieniony');
  expect(await page.evaluate(k => window.VildaVault.checkRecoveryCode(k), kod)).toBe(true);
  await guzik(page, 'Przejdź do kartoteki').click();
  await dziala(page, authority);
  expect(authority.waiting.rotated).toHaveLength(1);
});

test('odpowiedź serwera wisi, zmianę domyka synchronizacja: ekran mówi, że działa nowy kod', async ({ page, context }) => {
  const { authority } = await lekarz(page, context);
  let zerwij;
  authority.waiting.loseRotate = new Promise(gotowe => { zerwij = gotowe; });
  await otworz(page);
  const kod = await zmien(page);
  await expect.poll(() => authority.waiting.rotated.length).toBe(1);
  await page.evaluate(() => window.VildaVault.getEpochSyncContext().then(() => 0));
  expect((await stan(page)).started).toBe(false);
  zerwij();
  await tytul(page, 'Kod jest zmieniony');
  expect(await page.evaluate(k => window.VildaVault.checkRecoveryCode(k), kod)).toBe(true);
  await guzik(page, 'Przejdź do kartoteki').click();
  await dziala(page, authority);
});

test('odmowa drugiej zmiany po pierwszej domkniętej w tle: ekran nie ogłasza sukcesu', async ({ page, context }) => {
  const { authority } = await lekarz(page, context);
  authority.waiting.loseRotate = 'after';
  await tlo(page, false);
  await otworz(page);
  const pierwszy = await zmien(page);
  await guzik(page, 'Zrobię to później').click();
  await tlo(page, true);
  await pacjent(page, 'Beata Zalegla');
  await expect(pasek(page)).toContainText('Działa nowy kod.', { timeout: 15_000 });
  authority.waiting.refuseRotate = [507, 'quota_exceeded'];
  await otworz(page);
  const drugi = await zmien(page);
  await expect(okno(page).getByRole('alert')).toContainText('Na serwerze brakuje miejsca');
  await tytul(page, 'Sprawdź swój zapis');
  expect(await page.evaluate(([a, b]) => Promise.all([a, b].map(k => window.VildaVault.checkRecoveryCode(k))), [pierwszy, drugi])).toEqual([true, false]);
});

test('wynik widać od razu, a spóźniona odpowiedź nie wchodzi na następny ekran; wydruk znika', async ({ page, context }) => {
  const { authority } = await lekarz(page, context);
  let pusc;
  authority.waiting.archive = true;
  authority.waiting.holdVersions = new Promise(gotowe => { pusc = gotowe; });
  await page.evaluate(() => { window.print = () => {}; });
  await otworz(page);
  await zmien(page);
  await tytul(page, 'Kod jest zmieniony');
  await page.keyboard.press('Escape');
  await expect(okno(page)).toHaveCount(0);
  await otworz(page);
  await okno(page).getByLabel('Hasło do konta').fill(password);
  await guzik(page, 'Pokaż nowy kod').click();
  await tytul(page, 'Zapisz nowy kod');
  await guzik(page, 'Drukuj').click();
  await guzik(page, 'Drukuj').click();
  await expect(page.locator('.vilda-kod-wydruk')).toHaveCount(1);
  pusc();
  await page.waitForTimeout(800);
  await tytul(page, 'Zapisz nowy kod');
  await guzik(page, 'Kod zapisany, dalej').click();
  await expect(page.locator('.vilda-kod-wydruk')).toHaveCount(0);
  await expect(page.locator('html')).not.toHaveClass(/vilda-kod-drukuje/);
});

async function drugaKarta(context, userId) {
  const druga = await context.newPage();
  await druga.goto('/ustawienia.html');
  await druga.waitForFunction(() => window.VildaAuthUI?.isBootReady() && window.VildaEpochSync);
  await druga.evaluate(async ([u, h]) => {
    if (!window.VildaVault.isUnlocked()) await window.VildaVault.unlockUser(u, h);
    if (!window.VildaSync) await window.VildaSession.ensureSyncLoaded();
  }, [userId, password]);
  await odslon(druga);
  return druga;
}
test('druga zmiana odrzucona w innej karcie: ta karta nie ogłasza sukcesu z poprzedniej', async ({ page, context }) => {
  const { authority, userId } = await lekarz(page, context);
  authority.waiting.loseRotate = 'after';
  await tlo(page, false);
  await otworz(page);
  await zmien(page);
  await guzik(page, 'Zrobię to później').click();
  await tlo(page, true);
  await pacjent(page, 'Beata Zalegla');
  await expect(pasek(page)).toContainText('Działa nowy kod.', { timeout: 15_000 });
  const druga = await drugaKarta(context, userId);
  authority.waiting.refuseRotate = [503, 'unclear'];
  await otworz(druga);
  await zmien(druga);
  await tytul(druga, 'Zmiana kodu nie jest dokończona');
  await page.bringToFront();
  await page.evaluate(() => window.VildaEpochSync.noteCodeChange(window.VildaVault));
  await expect(pasek(page)).toContainText('nie jest dokończona');
  await otworz(page);
  await tytul(page, 'Zmiana kodu nie jest dokończona');
  authority.waiting.refuseRotate = [507, 'quota_exceeded'];
  await druga.bringToFront();
  await okno(druga).getByLabel('Hasło do konta').fill(password);
  await guzik(druga, 'Dokończ zmianę').click();
  await tytul(druga, 'Kod nie został zmieniony');
  await expect(okno(page)).toHaveCount(0);
  await expect(pasek(page)).toHaveCount(0);
  expect(authority.waiting.rotated).toHaveLength(1);
});

test('karta na kroku 2 sama domyka zmianę wysłaną przez zamkniętą kartę i mówi o tym', async ({ page, context }) => {
  const { authority, userId } = await lekarz(page, context);
  const druga = await drugaKarta(context, userId);
  await otworz(druga);
  const kod = await doPotwierdzenia(druga);
  authority.waiting.loseRotate = new Promise(() => {});
  await page.bringToFront();
  await otworz(page);
  expect(await zmien(page)).toBe(kod);
  await expect.poll(() => authority.waiting.rotated.length).toBe(1);
  await page.close();
  await druga.evaluate(() => window.VildaSync.syncPull().catch(() => {}));
  await tytul(druga, 'Kod jest zmieniony');
  expect(await druga.evaluate(k => window.VildaVault.checkRecoveryCode(k), kod)).toBe(true);
});

test('limit bez PRO, gdy urządzenie pamięta jeszcze plan PRO: termin zamiast „za kilka minut”', async ({ page, context }) => {
  const { authority } = await lekarz(page, context);
  await page.evaluate(() => { const plan = window.VildaProAccess; window.VildaProAccess = new Proxy({}, { get: (_, x) => x === 'hasAccess' ? () => true : plan[x] }); });
  expect(await page.evaluate(() => window.VildaProAccess.hasAccess())).toBe(true);
  authority.waiting.freeChangeAt = Date.now() + DOBA;
  authority.waiting.refuseRotate = [429, 'code_change_limited'];
  await otworz(page);
  await zmien(page);
  await expect(okno(page).locator('.vilda-auth-title')).toContainText('Kod zmienisz od');
  await expect(okno(page)).toContainText('raz na 24 godziny');
  expect((await stan(page)).started).toBe(false);
});

test('dwie karty na tym samym kroku: po zmianie w jednej druga nie twierdzi, że działa poprzedni kod', async ({ page, context }) => {
  const { authority, userId } = await lekarz(page, context);
  const druga = await drugaKarta(context, userId);
  await otworz(druga);
  const kodObok = await doPotwierdzenia(druga);
  await page.bringToFront();
  await otworz(page);
  expect(await zmien(page)).toBe(kodObok);
  await tytul(page, 'Kod jest zmieniony');
  await druga.bringToFront();
  await tytul(druga, 'Kod jest zmieniony');
  expect(authority.waiting.rotated).toHaveLength(1);
});

for (const [status, code, tekst] of [[402, 'pro_required', 'bez aktywnego planu PRO'], [429, 'rate_limited', 'Za dużo prób'], [507, 'quota_exceeded', 'brakuje miejsca'], [503, 'archive_unavailable', 'Serwer nie wykonał zmiany (503)']]) {
  test('odmowa ' + status + ' cofa zmianę: synchronizacja działa, a ten sam kod można użyć ponownie', async ({ page, context }) => {
    const { authority } = await lekarz(page, context);
    authority.waiting.refuseRotate = [status, code];
    await otworz(page);
    const kod = await zmien(page);
    await expect(okno(page).getByRole('alert')).toContainText(tekst);
    expect(await stan(page)).toMatchObject({ started: false, pending: true, relinkRequired: false });
    await dziala(page, authority);
    expect(authority.current().epoch).toBe(1);
    authority.waiting.refuseRotate = null;
    await guzik(page, 'Zmień kod').click();
    await tytul(page, 'Kod jest zmieniony');
    expect(await page.evaluate(k => window.VildaVault.checkRecoveryCode(k), kod)).toBe(true);
  });
}

test('niejasna odpowiedź 503 zostawia zmianę do dokończenia, a późniejsza odmowa ją cofa', async ({ page, context }) => {
  const { authority } = await lekarz(page, context);
  authority.waiting.refuseRotate = [503, 'unavailable'];
  await otworz(page);
  await zmien(page);
  await tytul(page, 'Zmiana kodu nie jest dokończona');
  authority.waiting.refuseRotate = [507, 'quota_exceeded'];
  await okno(page).getByLabel('Hasło do konta').fill(password);
  await guzik(page, 'Dokończ zmianę').click();
  await tytul(page, 'Kod nie został zmieniony');
  await expect(okno(page)).toContainText('brakuje miejsca');
  await dziala(page, authority);
  authority.waiting.refuseRotate = null;
  await guzik(page, 'Spróbuj ponownie').click();
  await zmien(page);
  await tytul(page, 'Kod jest zmieniony');
});

test('termin następnej zmiany: przed zmianą i po odmowie serwera', async ({ page, context }, info) => {
  const { authority } = await lekarz(page, context);
  authority.waiting.freeChangeAt = Date.now() + DOBA;
  await otworz(page);
  await expect(okno(page).locator('.vilda-auth-title')).toContainText('Kod zmienisz od');
  await expect(okno(page)).toContainText('Bez aktywnego planu PRO kod można zmienić raz na 24 godziny.');
  await page.screenshot({ path: info.outputPath('termin.png') });
  await guzik(page, 'Rozumiem').click();
  authority.waiting.freeChangeAt = null;
  await otworz(page);
  await doPotwierdzenia(page).then(kod => okno(page).getByLabel('Zapisany kod').fill(kod));
  authority.waiting.codeChangeAt = authority.waiting.freeChangeAt = Date.now() + 5 * DOBA;
  authority.waiting.refuseRotate = [429, 'code_change_limited'];
  await guzik(page, 'Zmień kod').click();
  await expect(okno(page).locator('.vilda-auth-title')).toContainText('Kod zmienisz od');
  await expect(okno(page)).toContainText('najwyżej 8 razy w ciągu 30 dni');
  expect((await stan(page)).started).toBe(false);
  await guzik(page, 'Rozumiem').click();
  await dziala(page, authority);
});

test('blokada konta w trakcie: kod i hasło znikają z ekranu', async ({ page, context }) => {
  const { authority } = await lekarz(page, context);
  await otworz(page);
  const kod = await doPotwierdzenia(page);
  await page.evaluate(() => window.VildaVault.lock('test'));
  await expect(okno(page)).toHaveCount(0);
  expect(await page.evaluate(k => document.documentElement.outerHTML.includes(k), kod)).toBe(false);
  expect(authority.current().epoch).toBe(1);
});

test('drugie urządzenie: po zmianie prosi o połączenie, a jego ostatni zapis nie ginie', async ({ page, context, browser, baseURL }) => {
  const { authority } = await lekarz(page, context);
  const drugi = await browser.newContext({ baseURL, serviceWorkers: 'block', locale: 'pl-PL', viewport: { width: 390, height: 844 } });
  await connect(drugi, authority, false);
  const telefon = await drugi.newPage();
  await telefon.addInitScript(() => sessionStorage.setItem('vilda-probe-done-v1', '1'));
  await telefon.goto('/index.html', { waitUntil: 'domcontentloaded' });
  await telefon.waitForFunction(() => window.VildaAuthUI?.isBootReady());
  const kod = await telefon.evaluate(() => window.VildaVault.initiateQRLogin({ ephemeral: false }));
  await page.evaluate(([k, h]) => window.VildaVault.approveQRLogin(k, h, 'add-device'), [kod.qrData, password]);
  await telefon.evaluate(async ([t, h]) => {
    const zgoda = await window.VildaVault.pollQRLoginStatus(t);
    await window.VildaVault.completeQRLogin(t, zgoda.encryptedPayload, { newPassword: h, storageMode: 'local' });
    window.VildaSyncIntegration.setSyncEnabled(true);
    await window.VildaSync.syncPull();
  }, [kod.transferToken, password + 'x']);
  await odslon(telefon);
  // Zapis z telefonu między krokami nie psuje zmiany i nie ginie.
  await otworz(page);
  const nowy = await doPotwierdzenia(page);
  await pacjent(telefon, 'Beata Telefonowa');
  expect(await wyslij(telefon)).toBe('ok');
  await okno(page).getByLabel('Zapisany kod').fill(nowy);
  await guzik(page, 'Zmień kod').click();
  await tytul(page, 'Kod jest zmieniony');
  expect(await page.evaluate(async () => (await window.VildaVault.listPatients()).map(x => x.header.name).sort())).toEqual(['Alicja Pierwsza', 'Beata Telefonowa']);
  await telefon.evaluate(() => window.VildaSync.syncPull().catch(() => {}));
  await expect(pasek(telefon)).toContainText('Synchronizacja na tym urządzeniu jest zatrzymana.');
  expect(authority.deviceCount()).toBe(1);
  await drugi.close();
});

test('Ustawienia: jeden przycisk zmiany, bez starego formularza; „Unieważnij” prowadzi do tych samych ekranów', async ({ page, context }, info) => {
  await lekarz(page, context);
  await page.goto('/ustawienia.html#settings-section-sync', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.VildaAuthUI?.isBootReady() && window.VildaVault?.isUnlocked?.() && window.VildaSync);
  const panel = page.locator('#syncEpochSettings');
  await page.evaluate(() => { document.getElementById('settings-section-sync').open = true; document.getElementById('syncEpochSettings').open = true; });
  await expect(panel.getByRole('button', { name: 'Zmień kod odzyskiwania' })).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Sprawdź zapisany kod' })).toBeVisible();
  await expect(page.locator('#syncEpochForm')).toBeHidden();
  await panel.screenshot({ path: info.outputPath('ustawienia.png') });
  await panel.getByRole('button', { name: 'Sprawdź zapisany kod' }).click();
  await tytul(page, 'Sprawdź zapisany kod');
  await guzik(page, 'Zamknij').click();
  const wpisane = page.locator('#revokeDevicesPwInput');
  await wpisane.evaluate((x, h) => { x.value = h; }, password);
  await page.evaluate(() => document.getElementById('revokeDevicesBtn').click());
  await expect(wpisane).toHaveValue('');
  await zmien(page);
  await tytul(page, 'Kod jest zmieniony');
  await guzik(page, 'Połącz inne urządzenie').click();
  await expect(page.locator('#settings-section-login')).toHaveAttribute('open', '');
});

test('w aplikacji z panelami ekran otwiera się nad całą aplikacją', async ({ page, context }) => {
  const { authority } = await lekarz(page, context);
  await page.goto('/app.html#/ustawienia', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.VildaAuthUI?.isBootReady() && window.VildaVault?.isUnlocked?.() && window.VildaSync);
  const panel = page.frameLocator('iframe[src*="ustawienia"]');
  await expect(panel.locator('#syncEpochChange')).not.toHaveAttribute('hidden', '', { timeout: 20_000 });
  await panel.locator('#syncEpochChangeBtn').evaluate(x => x.click());
  await zmien(page);
  await tytul(page, 'Kod jest zmieniony');
  expect(authority.current().epoch).toBeGreaterThan(1);
  await guzik(page, 'Przejdź do kartoteki').click();
  await dziala(page, authority);
});
