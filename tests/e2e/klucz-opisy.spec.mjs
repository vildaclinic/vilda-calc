// P-KLUCZ-OPISY: prawdziwe opisy klucza odzyskiwania, sprawdzenie zapisanego klucza i ostrzeżenia o kopii konta.
// Prawdziwe strony i prawdziwy sejf, wyłącznie fikcyjne konto.
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { createFictionalAccount, FICTIONAL_VAULT_PASSWORD as HASLO } from '../support/centile-live-fixture.mjs';

test.use({ timezoneId: 'Europe/Warsaw', serviceWorkers: 'block' });
test.setTimeout(120000);

async function settings(page) {
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
  await createFictionalAccount(page);
  const key = await page.evaluate(async haslo => {
    localStorage.setItem('vilda-sync-enabled-v1', 'false');
    await window.VildaVault.savePatient({ name: 'Fikcyjna Karta Klucza', user: { firstName: 'Fikcyjna', lastName: 'Karta', age: 9, sex: 'F', weight: 30 } });
    return (await window.VildaVault.regenerateRecoveryKey(haslo)).recoveryKey;
  }, HASLO);
  await page.goto('/ustawienia.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaFileExport);
  await page.locator('#settings-section-account > summary').click();
  return key;
}
const check = async (page, key) => { await page.getByLabel('Sprawdź zapisany klucz').fill(key); await page.getByRole('button', { name: 'Sprawdź klucz', exact: true }).click(); };
const meta = page => page.evaluate(async () => {
  const { userId } = window.VildaVault.getCurrentUser();
  const found = [];
  for (const { name } of await indexedDB.databases()) {
    const db = await new Promise((ok, no) => { const r = indexedDB.open(name); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
    for (const store of db.objectStoreNames) {
      const rows = await new Promise((ok, no) => { const r = db.transaction(store).objectStore(store).getAll(); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
      for (const row of rows) if (row?.recoverySalt && row.passwordSalt && row.userId === userId) found.push(row);
    }
    db.close();
  }
  // Znacznik porządkowania w tle nie dotyczy hasła ani klucza i może dojść w trakcie testu.
  return JSON.stringify(found.map(({ clinicalScrubDoneV1: _, ...row }) => row));
});

for (const viewport of [{ width: 1440, height: 1000 }, { width: 393, height: 873 }]) {
  test(`sprawdzenie klucza, nowy klucz i nowa kopia (${viewport.width} px)`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const old = await settings(page);
    const status = page.locator('#checkRecoveryKeyStatus'), field = page.getByLabel('Sprawdź zapisany klucz'), advice = page.locator('#accountFileAdvice');
    await expect(advice).toContainText('nie ma informacji o zapisanej kopii konta');

    const before = await meta(page);
    expect(before).toContain('recoverySalt');
    await check(page, 'ABCD'); await expect(status).toContainText('nieprawidłowy format');
    await check(page, old.toLowerCase().replaceAll('-', ' ')); await expect(status).toContainText('Klucz pasuje do konta');
    await expect(field).toHaveValue('');
    expect(await meta(page)).toBe(before);

    // Znany plik kopii, który po zmianie klucza otworzy tylko poprzedni klucz.
    await page.locator('#settings-section-backup > summary').click();
    await Promise.all([page.waitForEvent('download'), page.locator('#accountFileAdviceBtn').click()]);
    await expect(advice).toHaveAttribute('hidden', '');
    await expect(page.locator('#vaultBackupStatus')).toContainText('Sprawdź, czy plik został zapisany');

    await page.getByLabel('Potwierdź aktualnym hasłem konta').fill(HASLO);
    let question; page.once('dialog', dialog => { question = dialog.message(); dialog.accept(); });
    await page.locator('#regenRecoveryBtn').click();
    const shown = page.locator('#regenRecoveryResult');
    await expect(shown).toHaveText(/^[A-Z0-9]{4}(-[A-Z0-9]{4}){5}$/);
    expect(question).toContain('nadal będzie potrzebny do wcześniejszych plików kopii');
    await expect(page.locator('#regenRecoveryStatus')).toContainText('zapisz nową kopię konta');
    await expect(advice).toContainText('przed zmianą klucza');
    const fresh = await shown.textContent();
    await check(page, old); await expect(status).toContainText('nie pasuje do konta na tym urządzeniu');
    await expect(status).toContainText('nie wyrzucaj');
    await check(page, fresh); await expect(status).toContainText('Klucz pasuje do konta');
    await field.fill(fresh);
    expect(await field.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight + 1), 'cały klucz widoczny').toBe(true);

    const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Zapisz nową kopię konta' }).click()]);
    await expect(page.locator('#regenRecoveryStatus')).toContainText('Przekazano kopię do pobrania');
    await expect(shown).toHaveText(fresh);
    await expect(advice).toHaveAttribute('hidden', '');
    await expect(page.locator('#autoBackupStatus')).toContainText('Ostatni backup: przed chwilą');
    const envelope = JSON.parse(readFileSync(await file.path(), 'utf8'));
    expect(await page.evaluate(async ({ envelope, old, fresh }) => {
      const opens = key => window.VildaCrypto.unwrapMasterFromEnvelopeRecovery(envelope, key).then(() => true, () => false);
      return [await opens(old), await opens(fresh)];
    }, { envelope, old, fresh })).toEqual([false, true]);

    await field.fill(fresh);
    // Po blokadzie strona przechodzi do logowania, więc pola odczytujemy w tej samej chwili.
    const left = await page.evaluate(() => {
      const at = id => document.getElementById(id), read = [at('checkRecoveryKeyInput'), at('regenRecoveryResult'), at('checkRecoveryKeyStatus')];
      window.VildaVault.lock('manual');
      return [read[0].value, read[1].textContent, read[2].textContent];
    });
    expect(left).toEqual(['', '', 'Sprawdzenie niczego nie zmienia i nie wysyła klucza.']);
  });
}

test('nieudany zapis informacji o kopii nie zasłania nowego klucza', async ({ page }) => {
  await settings(page);
  await page.evaluate(() => { window.VildaFileExport.changeRecoveryKey = async () => { throw new Error('Fikcyjna awaria'); }; });
  await page.getByLabel('Potwierdź aktualnym hasłem konta').fill(HASLO);
  page.once('dialog', dialog => dialog.accept());
  await page.locator('#regenRecoveryBtn').click();
  await expect(page.locator('#regenRecoveryResult')).toHaveText(/^[A-Z0-9]{4}(-[A-Z0-9]{4}){5}$/);
  await expect(page.locator('#regenRecoveryStatus')).toContainText('zapisz nową kopię konta');
});

test('sprawdzenie klucza: awaria, spóźniony wynik i brak śladu po potwierdzeniu', async ({ page }) => {
  const key = await settings(page), status = page.locator('#checkRecoveryKeyStatus'), button = page.getByRole('button', { name: 'Sprawdź klucz', exact: true });
  await page.evaluate(() => {
    window.__names = new Set(Object.getOwnPropertyNames(window));
    window.VildaVault.confirmCredentialOperation = () => new Promise((ok, no) => { window.__check = { ok, no }; });
  });
  await check(page, key); await expect(button).toBeDisabled();
  await page.evaluate(() => window.__check.no(new Error('Fikcyjna awaria')));
  await expect(status).toContainText('Nie udało się sprawdzić klucza');
  await expect(status).not.toContainText('nie pasuje');
  await expect(button).toBeFocused();

  await check(page, key);
  expect(await page.evaluate(async () => {
    const proof = {}; window.__check.ok(proof); await new Promise(done => { setTimeout(done, 50); });
    return Object.getOwnPropertyNames(window).filter(name => !window.__names.has(name) && window[name] === proof);
  })).toEqual([]);
  await expect(status).toContainText('Klucz pasuje');

  // Wynik dla starego klucza, który przychodzi po wygenerowaniu nowego, nie może zostać na ekranie.
  await page.evaluate(() => {
    const vault = window.VildaVault, real = vault.regenerateRecoveryKey;
    vault.regenerateRecoveryKey = async password => { await new Promise(done => { window.__go = done; }); return real.call(vault, password); };
  });
  await page.getByLabel('Potwierdź aktualnym hasłem konta').fill(HASLO);
  page.once('dialog', dialog => dialog.accept());
  await page.locator('#regenRecoveryBtn').click();
  await page.waitForFunction(() => window.__go);
  await check(page, key);
  await page.evaluate(() => window.__go());
  await expect(page.locator('#regenRecoveryResult')).toHaveText(/^[A-Z0-9]{4}(-[A-Z0-9]{4}){5}$/);
  await page.evaluate(() => window.__check.ok({}));
  await expect(button).toBeEnabled();
  await expect(status).toHaveText('Sprawdzenie niczego nie zmienia i nie wysyła klucza.');
});

test('ostrzeżenie odświeża się po powrocie do ukrytego panelu', async ({ page }) => {
  await settings(page);
  const advice = page.locator('#accountFileAdvice');
  await expect(advice).toContainText('nie ma informacji o zapisanej kopii konta');
  // Powłoka chowa panel, a kopię zapisuje w tym czasie inna strona.
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.evaluate(() => {
    const frame = document.createElement('iframe'); frame.id = 'panel'; frame.src = '/ustawienia.html'; frame.width = 1000; frame.height = 700;
    frame.style.cssText = 'position:fixed;inset:0;z-index:99999'; document.body.append(frame);
  });
  const panel = page.frameLocator('#panel').locator('#accountFileAdvice');
  await expect(panel).toContainText('nie ma informacji o zapisanej kopii konta');
  // Odświeżenia po wczytaniu strony (do 1,6 s) nie mogą zastąpić odświeżenia po powrocie.
  await page.waitForTimeout(2000);
  await page.evaluate(() => { document.getElementById('panel').hidden = true; });
  await Promise.all([page.waitForEvent('download'), page.evaluate(() => window.VildaFileExport.exportVaultBackupToFile())]);
  await expect(panel).not.toHaveAttribute('hidden', '');
  await page.evaluate(() => { document.getElementById('panel').hidden = false; });
  await expect(panel).toHaveAttribute('hidden', '');
});

test('klucz z pierwszego urządzenia nie pasuje do profilu dodanego kodem', async ({ page }) => {
  const key = await settings(page);
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady());
  const code = await page.evaluate(haslo => window.VildaVault.exportSyncCode(haslo), HASLO);
  await page.evaluate(() => window.VildaVault.lock('manual'));
  // Nowe konto może przeładować stronę, więc wynik sprawdzamy dopiero w Ustawieniach.
  await page.evaluate(({ code, haslo }) => { void window.VildaVault.importSyncCode(code, haslo, { label: 'Fikcyjne drugie urządzenie' }); }, { code, haslo: HASLO });
  await page.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaVault.getCurrentUser()?.label === 'Fikcyjne drugie urządzenie');
  await expect(async () => { await page.goto('/ustawienia.html', { waitUntil: 'load' }); }).toPass();
  await page.waitForFunction(() => window.VildaVault?.getCurrentUser()?.label === 'Fikcyjne drugie urządzenie');
  await page.locator('#settings-section-account > summary').click();
  await expect(page.getByLabel('Sprawdź zapisany klucz')).toBeEnabled();
  await check(page, key);
  await expect(page.locator('#checkRecoveryKeyStatus')).toContainText('nie pasuje do konta na tym urządzeniu');
});

test('„Wyloguj wszystkie urządzenia” nie obiecuje nowego klucza i go nie zmienia', async ({ page }) => {
  const key = await settings(page);
  const card = page.locator('#revokeDevicesCard');
  await expect(card).toContainText('klucz odzyskiwania na tym urządzeniu pozostaną bez zmian');
  await expect(card).not.toContainText('NOWY klucz');
  await page.locator('#revokeDevicesBtn').click();
  await expect(page.locator('#syncEpochSettings')).toBeVisible();
  await check(page, key);
  await expect(page.locator('#checkRecoveryKeyStatus')).toContainText('Klucz pasuje do konta');
});

test('kreator i pobrana kartka mówią, czego sam klucz nie zrobi', async ({ page }) => {
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
  await page.addInitScript(() => localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() })));
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.getByRole('button', { name: 'Załóż konto', exact: true }).click();
  await page.getByPlaceholder('Twoje imię (np. dr Kowalska)').fill('dr Testowa');
  await page.getByPlaceholder('Hasło (min. 12 znaków, 3 z 4 typów)').fill('Kawa-Drzewo-7-las!');
  await page.getByPlaceholder('Powtórz hasło').fill('Kawa-Drzewo-7-las!');
  await page.locator('#vilda-wejscie-zgoda').check();
  await page.getByRole('button', { name: 'Dalej', exact: true }).click();
  await expect(page.locator('.vilda-auth-subtitle')).toContainText('Sam klucz nie przywróci danych');
  await expect(page.locator('.vilda-auth-subtitle')).not.toContainText('jedyny sposób');
  const key = (await page.locator('.vilda-auth-recovery-key').textContent()).trim();
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Pobierz/ }).click()]);
  const text = readFileSync(await file.path(), 'utf8');
  expect(text).toContain(key);
  expect(text).toContain('CZEGO NIE ZROBI: sam nie przywróci danych');
  expect(text).toContain('osobno od plików kopii');
  expect(text).not.toContain('utracisz wszystkie');
});
