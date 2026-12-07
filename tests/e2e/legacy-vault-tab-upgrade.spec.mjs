import { execFileSync } from 'node:child_process';
import { extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { prepareFictionalPlan } from '../support/fictional-pro-fixture.mjs';
import { czekajNaOdtworzenieSesji } from '../support/sesja-czekanie.mjs';
import { unlockFictionalAccount } from '../support/unlock-fictional-account.mjs';

const previous = 'f4bbb0d1a97d05c11aa1cc991fb229a6e3a2a70f';
const repository = fileURLToPath(new URL('../../', import.meta.url));
const password = 'Syntetyczne!Konto-Przejscie54';
const firstName = 'Fikcyjna Migracja';
const legacyHint = 'vilda-vault-session-v2';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };

// Use the exact historical release on the normal test origin, including its original account,
// persistence and clinical UI code. Cache only requested Git blobs. No checkout or SW is needed.
let release;
function previousRelease() {
  if (!release) {
    const listing = execFileSync('git', ['ls-tree', '-rz', previous], { cwd: repository, encoding: 'utf8', maxBuffer: 8 << 20, stdio: ['ignore', 'pipe', 'pipe'] });
    release = new Map();
    for (const row of listing.split('\0')) {
      const match = /^[0-7]+ blob ([a-f0-9]+)\t(.+)$/u.exec(row);
      if (match) release.set(match[2], { oid: match[1] });
    }
  }
  return release;
}

async function installPrevious(context, baseURL) {
  const files = previousRelease();
  const origin = new URL(baseURL).origin;
  let upgraded = false;
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (upgraded) return route.continue();
    const path = decodeURIComponent(url.pathname.slice(1)) || 'index.html';
    const file = files.get(path);
    if (!file) return route.fulfill({ status: 404, body: '' });
    file.bytes ??= execFileSync('git', ['cat-file', 'blob', file.oid], { cwd: repository, maxBuffer: 32 << 20, stdio: ['ignore', 'pipe', 'pipe'] });
    return route.fulfill({ body: file.bytes, contentType: types[extname(path)] || 'application/octet-stream', headers: { 'Cache-Control': 'no-store' } });
  });
  return () => { upgraded = true; };
}

async function registerLocalOwner(page) {
  await page.goto('/docpro.html');
  await page.getByRole('button', { name: 'Załóż konto', exact: true }).click();
  await page.getByPlaceholder('Twoje imię (np. dr Kowalska)').fill('Fikcyjna Rejestracja');
  await page.getByPlaceholder('Hasło (min. 12 znaków, 3 z 4 typów)').fill(password);
  await page.getByPlaceholder('Powtórz hasło').fill(password);
  await page.getByRole('button', { name: 'Dalej', exact: true }).click();
  await page.locator('.vilda-auth-checkbox-row input[type=checkbox]').check();
  await page.getByRole('button', { name: 'Dalej', exact: true }).click();
  await page.getByRole('button', { name: 'Nie, tylko to urządzenie' }).click();
  await page.getByRole('button', { name: 'Przejdź do aplikacji' }).click();
  await page.waitForFunction(() => VildaVault.isUnlocked() && !document.documentElement.classList.contains('vilda-auth-locked'));
  return page.evaluate(() => VildaVault.getCurrentUser().userId);
}

async function enterClinicalWork(page) {
  await czekajNaOdtworzenieSesji(page);
  await page.waitForFunction(() => window.VildaProAccess && window.VildaDataImportExport && !window.__vildaPersistRestoring
    && !VildaPersistence.isClearInProgress() && Date.now() >= Number(window.__vildaPersistClearUntil || 0));
  await page.evaluate(() => window.useFictionalPlan(VildaProAccess).setPlan('pro', '2099-12-31T23:59:59.000Z'));
  const toggle = page.locator('#resultsModeToggle');
  if (!await toggle.isChecked()) await page.locator('#resultsModeToggleContainer label.switch').click();
  await page.locator('#lastName').fill('Próbna');
  await page.locator('#firstName').fill(firstName);
  await page.locator('#height').fill('151');
  await page.locator('#weight').fill('42');
  await page.locator('#weight').blur();
  await expect.poll(() => page.evaluate(() => {
    const user = VildaPersistence.readMainSession()?.user;
    return user && [user.firstName, Number(user.height), Number(user.weight)];
  })).toEqual([firstName, 151, 42]);
}

// The historical wizard displays its disposable recovery phrase. Keep it out of diagnostic artifacts.
test.use({ serviceWorkers: 'block', trace: 'off', screenshot: 'off' });
test.beforeEach(prepareFictionalPlan);

for (const scenario of ['owner', 'different profile', 'expired']) {
  test('unsaved DocPro work from the released client after upgrade: ' + scenario, async ({ context, page, baseURL }) => {
    test.setTimeout(180_000);
    const deployCurrent = await installPrevious(context, baseURL);
    await context.addInitScript(() => {
      localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
      localStorage.setItem('analyticsConsent', 'denied');
      localStorage.setItem('pwzNumber', '0000000');
    });
    const owner = await registerLocalOwner(page);
    let login = owner;
    if (scenario === 'different profile') {
      const setup = await context.newPage();
      await setup.goto('/docpro.html');
      await setup.waitForFunction(() => window.VildaAuthUI?.isBootReady());
      login = await setup.evaluate(async pw => (await VildaVault.createUser(pw, { label: 'Fikcyjny Inny', iterations: 10_000 })).userId, password);
      await setup.close();
    }
    await enterClinicalWork(page);
    expect(await page.evaluate(key => sessionStorage.getItem(key) !== null, legacyHint)).toBe(true);
    expect(await page.evaluate(() => sessionStorage.getItem('vilda-cold-tab-work-v1') === null)).toBe(true);
    if (scenario === 'expired') await page.clock.setFixedTime(new Date(Date.now() + 366 * 86400_000));
    deployCurrent();
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => window.VildaAuthUI?.isBootReady());
    expect(await page.evaluate(() => VildaVault.isUnlocked())).toBe(false);
    await expect(page.locator('#firstName')).not.toHaveValue(firstName);
    // Return only the comparison result, including on failure.
    expect(await page.evaluate(key => !Object.hasOwn(JSON.parse(sessionStorage.getItem(key) || '{}'), 'keyB64'), legacyHint)).toBe(true);
    expect(await page.evaluate(name => [sessionStorage, localStorage].some(storage =>
      Object.values(storage).some(value => value.includes(name))), firstName)).toBe(false);
    if (scenario === 'expired') expect(await page.evaluate(() => sessionStorage.getItem('vilda-cold-tab-work-v1') === null)).toBe(true);
    await unlockFictionalAccount(page, password, login);
    await czekajNaOdtworzenieSesji(page);
    await expect(page.locator('#firstName')).toHaveValue(scenario === 'owner' ? firstName : '');
    await expect(page.locator('#height')).toHaveValue(scenario === 'owner' ? '151' : '');
    await expect(page.locator('#weight')).toHaveValue(scenario === 'owner' ? '42' : '');
    expect(await page.evaluate(() => VildaPersistence.readMainSession()?.user?.firstName || '')).toBe(scenario === 'owner' ? firstName : '');
    if (scenario === 'different profile') {
      await expect.poll(() => page.evaluate(id => JSON.parse(sessionStorage.getItem('vilda-cold-tab-work-v1'))?.userId === id, owner)).toBe(false);
    }
  });
}
