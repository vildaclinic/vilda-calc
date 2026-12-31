import { expect, test } from '@playwright/test';
import { connect, password, start } from '../support/serwer-epok.mjs';

// P-PONOWNE-POLACZENIE: urządzenie odłączone zmianą kodu wraca kodem QR do tego samego profilu i samo wysyła zaległe zmiany. Dane fikcyjne.
test.describe.configure({ timeout: 60_000 });
const pasek = strona => strona.locator('.vilda-kod-pasek');
const okno = strona => strona.locator('dialog.vilda-kod-okno');
const guzik = (strona, name) => okno(strona).getByRole('button', { name, exact: true });
const tytul = (strona, name) => expect(okno(strona).getByRole('heading', { name, exact: true })).toBeVisible();
const NOWE = 'Niezalezne-haslo-fikcyjnego-urzadzenia-877!';
const pacjent = (strona, n) => strona.evaluate(x => window.VildaVault.savePatient({ name: x, user: { firstName: x.split(' ')[0], lastName: x.split(' ')[1], sex: 'F', age: 8 } }, { dedup: false }), n);
const nazwy = strona => strona.evaluate(async () => (await window.VildaVault.listPatients()).map(x => x.header.name).sort());
const zatwierdz = (strona, kod, zgoda = 'add-device') => strona.evaluate(([k, h, z]) => window.VildaVault.approveQRLogin(k, h, z), [kod, password, zgoda]);
const odslon = strona => strona.evaluate(() => { localStorage.setItem('analyticsConsent', 'denied'); document.querySelector('#vilda-auth-ui-root').style.display = 'none'; document.documentElement.classList.remove('vilda-auth-locked'); document.querySelector('#cookieConsent, .cookie-banner')?.remove(); });
const odcisk = strona => strona.evaluate(async () => (await window.VildaVault.getSyncEpochStatus()).deviceTag);

/** Komputer lekarza zmienia kod, telefon jest drugim, wcześniej połączonym urządzeniem. */
async function dwaUrzadzenia({ page, context, browser, baseURL }, tryb = 'local') {
  await page.addInitScript(() => sessionStorage.setItem('vilda-probe-done-v1', '1'));
  const { authority } = await start(page, context);
  await odslon(page);
  await page.evaluate(() => window.VildaSyncIntegration.setSyncEnabled(true));
  await pacjent(page, 'Alicja Pierwsza');
  await page.evaluate(() => window.VildaSync.syncPush());
  const drugi = await browser.newContext({ baseURL, serviceWorkers: 'block', locale: 'pl-PL', viewport: { width: 390, height: 844 } });
  await connect(drugi, authority, false);
  const telefon = await drugi.newPage();
  await telefon.addInitScript(() => sessionStorage.setItem('vilda-probe-done-v1', '1'));
  await telefon.goto('/index.html', { waitUntil: 'domcontentloaded' });
  await telefon.waitForFunction(() => window.VildaAuthUI?.isBootReady());
  const jednorazowo = tryb === 'ephemeral';
  const kod = await telefon.evaluate(e => window.VildaVault.initiateQRLogin({ ephemeral: e }), jednorazowo);
  await zatwierdz(page, kod.qrData, jednorazowo ? 'temporary-session' : 'add-device');
  await telefon.evaluate(async ([t, h, s]) => {
    const v = window.VildaVault, zgoda = await v.pollQRLoginStatus(t);
    if (s === 'ephemeral') await v.completeQRLoginEphemeral(t, zgoda.encryptedPayload, zgoda.label);
    else await v.completeQRLogin(t, zgoda.encryptedPayload, { newPassword: h, storageMode: s });
    if (s !== 'ephemeral') window.VildaSyncIntegration.setSyncEnabled(true);
    await window.VildaSync.syncPull();
  }, [kod.transferToken, NOWE, tryb]);
  await odslon(telefon);
  expect(await nazwy(telefon)).toEqual(['Alicja Pierwsza']);
  return { authority, telefon, zamknij: () => drugi.close() };
}
const odlacz = async (authority, page, telefon) => {
  authority.unlinkOthers(await odcisk(page));
  await telefon.evaluate(() => window.VildaSync.syncPull().catch(() => {}));
};
const kodZEkranu = async strona => {
  await tytul(strona, 'Zeskanuj kod QR');
  await expect(okno(strona).locator('.vilda-qr-numer-cyfry')).toHaveText(/^\d{3} \d{3}$/);
  await expect(okno(strona).locator('.vilda-kod-qr img')).toBeVisible();
  return okno(strona).locator('code').textContent();
};

test('własne urządzenie: ten sam profil i hasło, zaległy pacjent trafia na serwer', async ({ page, context, browser, baseURL }, info) => {
  const { authority, telefon, zamknij } = await dwaUrzadzenia({ page, context, browser, baseURL });
  const przed = await telefon.evaluate(() => window.VildaVault.getCurrentUser().userId);
  await odlacz(authority, page, telefon);
  await pacjent(telefon, 'Beata Zalegla');
  await pacjent(page, 'Celina Nowsza');
  await page.evaluate(() => window.VildaSync.syncPush());

  await expect(pasek(telefon)).toContainText('Synchronizacja na tym urządzeniu jest zatrzymana.');
  await pasek(telefon).getByRole('button', { name: 'Połącz' }).click();
  await tytul(telefon, 'Połącz to urządzenie ponownie');
  await expect(okno(telefon)).toContainText('Są na tym urządzeniu');
  expect(await okno(telefon).evaluate(x => x.scrollWidth <= x.clientWidth)).toBe(true);
  await telefon.screenshot({ path: info.outputPath('polacz.png') });
  const pobrany = telefon.waitForEvent('download');
  await guzik(telefon, 'Zapisz kopię do pliku').click();
  expect((await pobrany).suggestedFilename()).toMatch(/\.wiw$/);
  await expect(okno(telefon)).toContainText('Sprawdź, czy plik się zapisał.');

  await guzik(telefon, 'Pokaż kod QR').click();
  const kod = await kodZEkranu(telefon);
  expect(await okno(telefon).evaluate(x => x.scrollWidth <= x.clientWidth)).toBe(true);
  await telefon.screenshot({ path: info.outputPath('qr.png') });
  await zatwierdz(page, kod);
  await tytul(telefon, 'Urządzenie połączone');
  await expect(okno(telefon)).toContainText('Wysłane');
  await telefon.screenshot({ path: info.outputPath('gotowe.png') });
  await guzik(telefon, 'Przejdź do kartoteki').click();
  await expect(pasek(telefon)).toHaveCount(0);

  expect(await telefon.evaluate(async () => (await window.VildaVault.listUsers()).map(x => x.userId))).toEqual([przed]);
  expect(await nazwy(telefon)).toEqual(['Alicja Pierwsza', 'Beata Zalegla', 'Celina Nowsza']);
  await page.evaluate(() => window.VildaSync.syncPull());
  expect(await nazwy(page)).toEqual(['Alicja Pierwsza', 'Beata Zalegla', 'Celina Nowsza']);
  await telefon.evaluate(() => window.VildaVault.lock('test'));
  await telefon.evaluate(([u, h]) => window.VildaVault.unlockUser(u, h), [przed, NOWE]);
  await telefon.evaluate(() => window.VildaSync.syncPull());
  await zamknij();
});

test('odmowa: inne konto, urządzenie wciąż połączone, wyjście z ekranu; profil bez zmian', async ({ page, context, browser, baseURL }) => {
  const { authority, telefon, zamknij } = await dwaUrzadzenia({ page, context, browser, baseURL });
  expect(await telefon.evaluate(() => window.VildaVault.initiateQRLogin({ relink: true }).catch(x => x.code))).toBe('QR_NOT_NEEDED');
  expect(await telefon.evaluate(() => window.VildaVault.initiateQRLogin().catch(x => x.code))).toBe('QR_VAULT_UNLOCKED');
  await odlacz(authority, page, telefon);
  await pasek(telefon).getByRole('button', { name: 'Połącz' }).click();
  await guzik(telefon, 'Pokaż kod QR').click();
  const kod = await kodZEkranu(telefon);

  const obcy = await browser.newContext({ baseURL, serviceWorkers: 'block', locale: 'pl-PL' });
  await connect(obcy, authority);
  const inne = await obcy.newPage();
  await inne.goto('/index.html', { waitUntil: 'domcontentloaded' });
  await inne.waitForFunction(() => window.VildaVault && window.VildaSync);
  await inne.evaluate(h => window.VildaVault.createUser(h, { label: 'Inne fikcyjne konto', iterations: 10000 }), password);
  await zatwierdz(inne, kod);
  await tytul(telefon, 'Połącz to urządzenie ponownie');
  await expect(okno(telefon).getByRole('alert')).toContainText('potwierdzono na innym koncie');
  await obcy.close();

  await guzik(telefon, 'Pokaż kod QR').click();
  const porzucony = await kodZEkranu(telefon);
  await telefon.keyboard.press('Escape');
  await expect(okno(telefon)).toHaveCount(0);
  await expect(pasek(telefon)).toBeVisible();
  expect(await zatwierdz(page, porzucony).then(() => 'ok', () => 'odmowa')).toBe('odmowa');
  expect(await telefon.evaluate(async () => (await window.VildaVault.getSyncEpochStatus()).relinkRequired)).toBe(true);
  expect(await nazwy(telefon)).toEqual(['Alicja Pierwsza']);
  await zamknij();
});

for (const [tryb, nazwa, zgoda] of [['cloud-only', 'komputer w pracy', 'add-device'], ['ephemeral', 'sesja jednorazowa', 'temporary-session']]) {
  test(nazwa + ': zmiany z otwartej karty wysyłają się po połączeniu', async ({ page, context, browser, baseURL }) => {
    const { authority, telefon, zamknij } = await dwaUrzadzenia({ page, context, browser, baseURL }, tryb);
    await odlacz(authority, page, telefon);
    await pacjent(telefon, 'Beata Zalegla');
    await expect(pasek(telefon)).toBeVisible();
    await pasek(telefon).getByRole('button', { name: 'Połącz' }).click();
    await expect(okno(telefon)).toContainText('Tylko w tej otwartej karcie');
    await expect(guzik(telefon, 'Zapisz kopię do pliku')).toHaveCount(tryb === 'ephemeral' ? 0 : 1);
    if (tryb === 'cloud-only') {
      const pobrany = telefon.waitForEvent('download');
      await guzik(telefon, 'Zapisz kopię do pliku').click();
      expect((await pobrany).suggestedFilename()).toMatch(/^kopia_konta_.*\.wiw$/);
    }
    await guzik(telefon, 'Pokaż kod QR').click();
    await zatwierdz(page, await kodZEkranu(telefon), zgoda);
    await tytul(telefon, 'Urządzenie połączone');
    await expect(okno(telefon)).toContainText('Wysłane');
    await page.evaluate(() => window.VildaSync.syncPull());
    expect(await nazwy(page)).toEqual(['Alicja Pierwsza', 'Beata Zalegla']);
    await zamknij();
  });
}

test('Ustawienia: „Połącz ponownie” otwiera ten sam ekran', async ({ page, context, browser, baseURL }) => {
  const { authority, telefon, zamknij } = await dwaUrzadzenia({ page, context, browser, baseURL });
  await odlacz(authority, page, telefon);
  await telefon.goto('/ustawienia.html#settings-section-sync', { waitUntil: 'load' });
  await telefon.waitForFunction(() => window.VildaVault?.isUnlocked());
  await telefon.evaluate(() => { document.getElementById('settings-section-sync').open = true; });
  await telefon.locator('#syncEpochRelinkBtn').click();
  await tytul(telefon, 'Połącz to urządzenie ponownie');
  await guzik(telefon, 'Pokaż kod QR').click();
  await zatwierdz(page, await kodZEkranu(telefon));
  await tytul(telefon, 'Urządzenie połączone');
  await guzik(telefon, 'Przejdź do kartoteki').click();
  await expect(telefon.locator('#syncEpochRelinkNotice')).toBeHidden();
  await telefon.evaluate(() => window.VildaEpochSync.noteRelink(window.VildaVault, true));
  await telefon.waitForTimeout(300);
  await expect(okno(telefon)).toHaveCount(0);
  await expect(pasek(telefon)).toHaveCount(0);
  await zamknij();
});

test('komputer w pracy: pacjent zapisany w panelu też się wysyła, a kopia obejmuje panel', async ({ page, context, browser, baseURL }) => {
  const { authority, telefon, zamknij } = await dwaUrzadzenia({ page, context, browser, baseURL }, 'cloud-only');
  await telefon.goto('/app.html#/docpro', { waitUntil: 'load' });
  await telefon.waitForFunction(() => window.VildaVault?.isUnlocked() && document.querySelector('#appPanes iframe.app-pane')?.contentWindow?.VildaVault?.isUnlocked());
  await odlacz(authority, page, telefon);
  await expect(pasek(telefon)).toBeVisible();
  await telefon.evaluate(async () => {
    const panel = document.querySelector('#appPanes iframe.app-pane').contentWindow;
    await panel.VildaVault.savePatient({ name: 'Beata Panelowa', user: { firstName: 'Beata', lastName: 'Panelowa', sex: 'F', age: 8 } }, { dedup: false });
  });
  await telefon.waitForFunction(() => window.VildaSession.getUnsentWindows(true).some(x => x !== window));
  expect(await nazwy(telefon)).toEqual(['Alicja Pierwsza']);
  await pasek(telefon).getByRole('button', { name: 'Połącz' }).click();
  const pobrane = [];
  telefon.on('download', x => pobrane.push(x.suggestedFilename()));
  await guzik(telefon, 'Zapisz kopię do pliku').click();
  await expect(okno(telefon)).toContainText('wszystkie pliki (2)');
  await expect.poll(() => pobrane.length).toBe(2);
  await guzik(telefon, 'Pokaż kod QR').click();
  await zatwierdz(page, await kodZEkranu(telefon));
  await tytul(telefon, 'Urządzenie połączone');
  await expect(okno(telefon)).toContainText('Wysłane');
  expect(await telefon.evaluate(() => window.VildaSession.getUnsentWindows(true).length)).toBe(0);
  await page.evaluate(() => window.VildaSync.syncPull());
  expect(await nazwy(page)).toEqual(['Alicja Pierwsza', 'Beata Panelowa']);
  await zamknij();
});

test('komputer w pracy: druga karta wysyła swoje zmiany, gdy połączono pierwszą', async ({ page, context, browser, baseURL }) => {
  const { authority, telefon, zamknij } = await dwaUrzadzenia({ page, context, browser, baseURL }, 'cloud-only');
  // Karta otwarta z pierwszej dostaje kopię jej pamięci sesji, a dalej żyje osobno.
  const [druga] = await Promise.all([telefon.waitForEvent('popup'), telefon.evaluate(() => { window.open('/index.html'); })]);
  await druga.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaSyncIntegration);
  await odlacz(authority, page, telefon);
  await pacjent(druga, 'Beata Zdrugiej');
  await druga.evaluate(() => window.VildaSync.syncPush().catch(() => {}));
  await expect(pasek(druga)).toBeVisible();
  await pasek(telefon).getByRole('button', { name: 'Połącz' }).click();
  await guzik(telefon, 'Pokaż kod QR').click();
  await zatwierdz(page, await kodZEkranu(telefon));
  await tytul(telefon, 'Urządzenie połączone');
  await expect(pasek(druga)).toHaveCount(0);
  await expect.poll(async () => { await page.evaluate(() => window.VildaSync.syncPull()); return nazwy(page); }, { timeout: 15_000 }).toEqual(['Alicja Pierwsza', 'Beata Zdrugiej']);
  await zamknij();
});
