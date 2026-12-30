// P-ODTWORZENIE-KLUCZEM: na nowym urządzeniu lekarz ma tylko plik kopii konta i klucz odzyskiwania.
// Wyłącznie fikcyjne konto. Plik kopii istnieje tylko w pamięci testu.
import { expect, test } from '@playwright/test';

test.use({ serviceWorkers: 'block' });
const OLD = 'Fikcyjne!Dawne2026', NEW = 'Fikcyjne!Nowe2026#', PATIENT = 'Fikcyjna Karta Klucza';

async function start(page) {
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
  await page.addInitScript(() => {
    localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
    localStorage.setItem('vilda-sync-enabled-v1', '0');
  });
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaVault && window.VildaAuthUI);
}

async function source(browser, options) {
  const context = await browser.newContext(options);
  try {
    const page = await context.newPage(); await start(page);
    const recoveryKey = await page.evaluate(async OLD => (await window.VildaVault.createUser(OLD, {
      label: 'Fikcyjne konto', iterations: 10000, deferServerContact: true,
    })).recoveryKey, OLD);
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => window.VildaAuthUI?.isBootReady() && window.VildaVault.isUnlocked() && window.VildaGrowthMode?.free());
    return await page.evaluate(async ({ recoveryKey, PATIENT }) => {
      const vault = window.VildaVault;
      const { patientId } = await vault.savePatient({ name: PATIENT, user: { firstName: 'Fikcyjna', lastName: 'Karta', age: 8, sex: 'F', weight: 26 } });
      return { recoveryKey, patient: JSON.stringify(await vault.exportPatientEnvelope(patientId)), file: JSON.stringify(await vault.exportVaultBackup()), otherKey: window.VildaCrypto.generateRecoveryKey() };
    }, { recoveryKey, PATIENT });
  } finally { await context.close(); }
}

async function openRestore(page, file) {
  await start(page);
  await page.getByRole('button', { name: 'Mam już konto', exact: true }).click();
  await page.getByRole('button', { name: /^Odtwórz konto z pliku kopii/ }).click();
  const screen = page.locator('.vilda-auth-restore');
  await screen.locator('input[type=file]').setInputFiles({ name: 'konto.wiw', mimeType: 'application/octet-stream', buffer: Buffer.from(file) });
  await expect(screen).toContainText('Wybrano plik kopii konta');
  await screen.getByRole('button', { name: 'Nie pamiętam hasła — mam klucz odzyskiwania' }).click();
  return screen;
}

const users = page => page.evaluate(async () => (await window.VildaVault.listUsers()).length);
async function login(page) {
  return page.evaluate(async ({ OLD, NEW }) => {
    const vault = window.VildaVault, id = vault.getCurrentUser().userId, out = {};
    for (const [name, password] of [['old', OLD], ['new', NEW]]) {
      vault.lock('manual');
      out[name] = await vault.unlockUser(id, password).then(() => true, () => false);
    }
    out.patients = (await vault.listPatients()).length;
    return out;
  }, { OLD, NEW });
}

for (const viewport of [{ width: 1440, height: 1000 }, { width: 393, height: 873 }]) {
  test(`sam klucz odtwarza konto z pliku i nadaje nowe hasło (${viewport.width} px)`, async ({ page, browser, baseURL }) => {
    test.setTimeout(120000);
    const { recoveryKey, otherKey, file } = await source(browser, { baseURL, serviceWorkers: 'block' });
    await page.setViewportSize(viewport);
    const screen = await openRestore(page, file);
    const key = screen.getByLabel('Klucz odzyskiwania'), first = screen.getByLabel('Nowe hasło', { exact: true }), second = screen.getByLabel('Powtórz nowe hasło');
    const restore = screen.getByRole('button', { name: 'Odtwórz konto', exact: true }), error = screen.locator('.vilda-auth-error');
    page.on('dialog', dialog => dialog.accept());
    await expect(screen.getByPlaceholder('Hasło ze starego konta')).toBeHidden();

    await key.fill('ABCD'); await restore.click();
    await expect(error).toContainText('nieprawidłowy format');
    await screen.getByRole('button', { name: 'Znam hasło do tej kopii' }).click();
    await expect(error).toBeHidden();
    await screen.getByRole('button', { name: 'Nie pamiętam hasła — mam klucz odzyskiwania' }).click();
    const [top, next] = [await key.boundingBox(), await first.boundingBox()];
    expect(next.y - top.y - top.height).toBeGreaterThan(8);
    await key.fill(otherKey); await first.fill('krótkie'); await second.fill('krótkie'); await restore.click();
    await expect(error).toContainText('Hasło');
    await first.fill(NEW); await second.fill(NEW + 'x'); await restore.click();
    await expect(error).toContainText('Hasła nie są takie same');
    await second.fill(NEW); await restore.click();
    await expect(error).toContainText('nie pasuje do tej kopii');
    expect(await users(page)).toBe(0);

    await key.fill(recoveryKey); await restore.click();
    await expect(screen).toContainText('Konto odtworzone');
    await expect(screen).toContainText('Nowe hasło jest ustawione');
    await expect(key).toHaveCount(0);
    await expect(screen.getByRole('button', { name: 'Wybierz plik kopii konta' })).toBeHidden();
    expect(await users(page)).toBe(1);
    expect(await login(page)).toEqual({ old: false, new: true, patients: 1 });
    // Ten sam klucz nadal otwiera konto, także z kopii zrobionej po zmianie hasła.
    expect(await page.evaluate(async key => {
      const vault = window.VildaVault, id = vault.getCurrentUser().userId, copy = await vault.exportVaultBackup();
      vault.lock('manual'); await vault.unlockUserWithRecoveryKey(id, key);
      return (await vault.restoreVaultBackup(copy, key, { useRecoveryKey: true })).patientCount;
    }, recoveryKey)).toBe(1);
  });
}

test('nieudane ustawienie hasła nie wygląda na nieudane odtworzenie i daje się ponowić', async ({ page, browser, baseURL }) => {
  test.setTimeout(120000);
  const { recoveryKey, file } = await source(browser, { baseURL, serviceWorkers: 'block' });
  const screen = await openRestore(page, file);
  const patched = await page.evaluate(() => {
    const vault = window.VildaVault, real = vault.resetPasswordWhileUnlocked;
    let failed = false;
    const once = (...args) => failed ? real.apply(vault, args) : (failed = true, Promise.reject(new Error('Fikcyjna awaria zapisu.')));
    vault.resetPasswordWhileUnlocked = once;
    return vault.resetPasswordWhileUnlocked === once;
  });
  expect(patched).toBe(true);
  page.on('dialog', dialog => dialog.accept());
  await screen.getByLabel('Klucz odzyskiwania').fill(recoveryKey);
  await screen.getByLabel('Nowe hasło', { exact: true }).fill(NEW);
  await screen.getByLabel('Powtórz nowe hasło').fill(NEW);
  await screen.getByRole('button', { name: 'Odtwórz konto', exact: true }).click();
  await expect(screen).toContainText('Konto jest odtworzone, ale nowe hasło nie zostało ustawione: Fikcyjna awaria zapisu.');
  expect(await users(page)).toBe(1);
  const retry = screen.getByRole('button', { name: 'Ustaw nowe hasło ponownie' });
  // Literówka wpisana tylko w pierwszym polu nie może zostać hasłem.
  await screen.getByLabel('Nowe hasło', { exact: true }).fill(NEW + 'x'); await retry.click();
  await expect(screen).toContainText('nie zostało ustawione: Hasła nie są takie same.');
  await screen.getByLabel('Nowe hasło', { exact: true }).fill(NEW); await retry.click();
  await expect(screen).toContainText('Nowe hasło jest ustawione');
  expect(await users(page)).toBe(1);
  expect(await login(page)).toEqual({ old: false, new: true, patients: 1 });
});

test('niewłaściwy plik na ekranie odtwarzania konta: zdania bez nazwy produktu, konto nie powstaje', async ({ page, browser, baseURL }) => {
  const { patient } = await source(browser, { baseURL, serviceWorkers: 'block' });
  await start(page);
  await page.getByRole('button', { name: 'Mam już konto', exact: true }).click();
  await page.getByRole('button', { name: /^Odtwórz konto z pliku kopii/ }).click();
  const screen = page.locator('.vilda-auth-restore');
  const choose = (name, text) => screen.locator('input[type=file]').setInputFiles({ name, mimeType: 'application/octet-stream', buffer: Buffer.from(text) });
  await choose('obcy.txt', 'to nie jest kopia');
  await expect(screen).toContainText('Plik nie wygląda na kopię z tej aplikacji.');
  await choose('pacjent.wiw', patient);
  await expect(screen).toContainText('To kopia pojedynczego pacjenta');
  await expect(screen).not.toContainText('Plik nie wygląda na kopię');
  expect(await users(page)).toBe(0);
});
