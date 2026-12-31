import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { connect, password, start } from '../support/serwer-epok.mjs';
import { czekajNaPlanKonta } from '../support/sesja-czekanie.mjs';

// Each case loads the complete application twice and opens its real IndexedDB vault.
test.describe.configure({ timeout: 120_000 });

async function unlock(page, userId) {
  // Po przeładowaniu aplikacja sama przywraca sesję. Odblokowanie w trakcie tego kroku słusznie kończy się „Sesja zmieniła się”.
  await page.waitForFunction(() => window.VildaVault && window.VildaSync && window.VildaAuthUI?.isBootReady());
  await page.evaluate(async ({ uid, pw }) => {
    const vault = window.VildaVault;
    if (!vault.isUnlocked()) await vault.unlockUser(uid, pw);
  }, { uid: userId, pw: password });
}
async function checkpoint(page) {
  return page.evaluate(async () => (await window.VildaVault.getEpochSyncContext()).readCheckpoint());
}

async function saveFictionalPatient(page) {
  await czekajNaPlanKonta(page);
  await page.evaluate(async () => {
    await window.VildaVault.savePatient({ name: 'Fikcyjna Anna',
      user: { firstName: 'Fikcyjna', lastName: 'Anna', sex: 'F', age: 8 } }, { dedup: false });
    await window.VildaSync.syncPush();
  });
}

test('urządzenie po przeładowaniu wznawia synchronizację i odrzuca wcześniej potwierdzony starszy stan', async ({ page, context }) => {
  const { authority, userId } = await start(page, context);
  await saveFictionalPatient(page);
  const saved = authority.current(), original = await checkpoint(page), initialCalls = authority.calls.length;
  expect(saved.sequence).toBeGreaterThan(1);
  expect(original.applied).toMatchObject({ sequence: saved.sequence, digest: saved.digest });
  await page.evaluate(() => localStorage.setItem('vilda-sync-enabled-v1', 'true'));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await unlock(page, userId);
  await expect.poll(() => authority.calls.slice(initialCalls).filter(call =>
    call.slotId === saved.slotId && call.action === 'state').length, { timeout: 20_000 }).toBeGreaterThan(0);
  await page.waitForFunction(() => window.VildaSyncIntegration && !window.VildaSyncIntegration.isStartupSyncInProgress());
  await page.evaluate(() => window.VildaSyncIntegration.setSyncEnabled(false));
  const latest = authority.current(), before = await checkpoint(page);
  expect(before.applied).toMatchObject({ sequence: latest.sequence, digest: latest.digest });
  expect(authority.calls.slice(initialCalls).some(call => ['create', 'retire', 'recover'].includes(call.action))).toBe(false);

  authority.replay(1);
  const replayCalls = authority.calls.length;
  const result = await page.evaluate(() => window.VildaSync.syncPull().then(() => 'accepted', err => err.code));
  expect(result).toBe('SYNC_EPOCH_ROLLBACK');
  expect(authority.calls.slice(replayCalls).filter(call => call.slotId === latest.slotId).map(call => call.action)).toEqual(['state']);
  expect(await page.evaluate(async () => (await window.VildaVault.listPatients()).length)).toBe(1);

  authority.live();
  expect(await checkpoint(page)).toEqual(before);
  await page.evaluate(() => window.VildaSync.syncPull());
  authority.revoke();
  const denied = await page.evaluate(() => window.VildaSync.syncPull().then(() => 'accepted', err => err.code));
  expect(denied).toBe('REPAIR_REQUIRED');
  await czekajNaPlanKonta(page);
  expect(await page.evaluate(async () => {
    const vault = window.VildaVault;
    await vault.savePatient({ name: 'Fikcyjny Leon', user: { firstName: 'Fikcyjny', lastName: 'Leon', sex: 'M', age: 9 } }, { dedup: false });
    return (await vault.listPatients()).length;
  })).toBe(2);
  const afterDenial = authority.calls.length;
  await page.goto('/ustawienia.html', { waitUntil: 'domcontentloaded' });
  await unlock(page, userId);
  const notice = page.locator('#syncEpochRelinkNotice');
  await expect(notice).toHaveJSProperty('hidden', false);
  await expect(notice).toContainText('Synchronizacja na tym urządzeniu jest zatrzymana');
  await expect(notice.locator('#syncEpochRelinkBtn')).toHaveText('Połącz ponownie');
  await expect(page.locator('#syncEpochSettings')).toHaveJSProperty('hidden', true);
  expect(await page.evaluate(pw => window.VildaVault.prepareSyncEpoch(pw).then(() => 'accepted', err => err.code), password))
    .toBe('SYNC_EPOCH_REPAIR_REQUIRED');
  expect(authority.calls.slice(afterDenial).some(call => ['create', 'recover', 'rotate'].includes(call.action))).toBe(false);
});

test('dwie karty jednego urządzenia potwierdzają kolejne wersje w kolejności', async ({ page, context }) => {
  const { authority, userId } = await start(page, context, { missing: true });
  const other = await context.newPage();
  await other.goto('/index.html', { waitUntil: 'domcontentloaded' });
  await unlock(other, userId);
  const first = authority.current(), barrier = authority.hold();
  const a = page.evaluate(() => window.VildaSync.syncPush());
  try {
    await barrier.started;
    const b = other.evaluate(() => window.VildaSync.syncPush());
    try {
      await expect.poll(() => other.evaluate(async slot => {
        const queue = await navigator.locks.query();
        return queue.pending.some(lock => lock.name === 'vilda-epoch-sync:' + slot);
      }, first.slotId)).toBe(true);
    } finally { barrier.release(); }
    const [one, two] = await Promise.all([a, b]);
    expect(one.action).toBe('uploaded');
    expect(two.action).toBe('uploaded');
  } finally { barrier.release(); }
  expect(authority.current().sequence).toBe(first.sequence + 2);
  const expected = { sequence: authority.current().sequence, digest: authority.current().digest };
  expect((await checkpoint(page)).applied).toMatchObject(expected);
  expect((await checkpoint(other)).applied).toMatchObject(expected);
});

test('aktualny kod odzyskuje kartotekę przez formularz, a nowe hasło działa po pierwszym scaleniu i ponownym uruchomieniu', async ({
  page, context, playwright, browserName, launchOptions, baseURL
}) => {
  const { authority, userId: sourceUserId, recoveryCode } = await start(page, context,
    { originalPassword: 'Pierwsze-fikcyjne-haslo-profilu-514!' });
  await saveFictionalPatient(page);
  const firstCall = authority.calls.length;
  const profile = await mkdtemp(join(tmpdir(), 'vilda-epoch-recovery-'));
  const launch = () => playwright[browserName].launchPersistentContext(profile, { ...launchOptions, baseURL, serviceWorkers: 'block' });
  let newComputer;
  try {
    newComputer = await launch();
    await connect(newComputer, authority, false);
    const fresh = await newComputer.newPage();
    await fresh.goto('/index.html', { waitUntil: 'domcontentloaded' });
    await fresh.waitForFunction(() => window.VildaAuthUI?.isBootReady());
    await fresh.evaluate(() => window.VildaAuthUI.showSyncCodeRestoreScreen());
    await fresh.getByRole('button', { name: /Użyj zapasowego kodu/ }).click();
    await fresh.locator('.vilda-auth-screen textarea').fill(recoveryCode);
    const newPassword = 'Niezalezne-haslo-fikcyjnego-urzadzenia-877!';
    await fresh.getByPlaceholder('Nowe hasło na tym urządzeniu').fill(newPassword);
    await fresh.getByPlaceholder('Powtórz nowe hasło').fill(newPassword);
    await fresh.getByRole('button', { name: 'Odtwórz konto z kodem' }).click();
    await fresh.waitForFunction(() => window.VildaVault.isUnlocked());
    await expect.poll(() => fresh.evaluate(async () => (await window.VildaVault.listPatients()).map(p => p.header.name)),
      { timeout: 20_000 }).toEqual(['Fikcyjna Anna']);
    const actions = authority.calls.slice(firstCall).filter(c => c.version === '4').map(c => c.action);
    expect(actions).toEqual(expect.arrayContaining(['recovery', 'recover', 'state', 'blob']));
    expect(authority.deviceCount()).toBe(2);
    expect(actions).not.toContain('create');
    const userId = await fresh.evaluate(() => {
      const vault = window.VildaVault, id = vault.getCurrentUser().userId;
      vault.lock('user');
      return id;
    });
    await newComputer.close();
    newComputer = await launch();
    await connect(newComputer, authority);
    const reopened = await newComputer.newPage();
    await reopened.goto('/index.html', { waitUntil: 'domcontentloaded' });
    await reopened.waitForFunction(() => window.VildaAuthUI?.isBootReady());
    expect(await reopened.evaluate(() => window.VildaVault.isUnlocked())).toBe(false);
    const unlockWith = pw => reopened.evaluate(({ id, pw }) => window.VildaVault.unlockUser(id, pw), { id: userId, pw });
    await expect(unlockWith(newPassword)).resolves.toMatchObject({ userId });
    expect(await reopened.evaluate(async () => (await window.VildaVault.listPatients()).map(p => p.header.name))).toEqual(['Fikcyjna Anna']);
    await reopened.evaluate(() => window.VildaVault.lock('user'));
    await expect(unlockWith(password)).rejects.toThrow(/Nieprawidłowe hasło/);
    expect(await reopened.evaluate(() => window.VildaVault.isUnlocked())).toBe(false);
    await unlockWith(newPassword);
    await reopened.evaluate(async () => {
      await window.VildaSyncIntegration.setSyncEnabled(false);
      await window.VildaSync.syncPush();
    });
    await page.evaluate(async () => {
      await window.VildaSync.syncPull();
      window.VildaVault.lock('user');
    });
    // The local recovery password must not replace the source device's account password.
    await unlock(page, sourceUserId);
    const changedPassword = 'Zmienione-globalne-haslo-fikcyjnego-konta-291!';
    await page.evaluate(async ({ current, changed }) => {
      await window.VildaVault.changePassword(current, changed);
      await window.VildaSync.syncPush();
    }, { current: password, changed: changedPassword });
    await reopened.evaluate(async () => {
      await window.VildaSync.syncPull();
      window.VildaVault.lock('user');
    });
    await expect(unlockWith(newPassword)).rejects.toThrow(/Nieprawidłowe hasło/);
    await expect(unlockWith(changedPassword)).resolves.toMatchObject({ userId });
  } finally {
    await newComputer?.close();
    await rm(profile, { recursive: true, force: true });
  }
});

test('konto chmurowe po blokadzie ponownie pobiera kartotekę przed wysłaniem zmian', async ({ page, context, browser, baseURL }) => {
  const { authority, recoveryCode } = await start(page, context);
  await saveFictionalPatient(page);
  const workComputer = await browser.newContext({ baseURL, serviceWorkers: 'block' });
  try {
    await connect(workComputer, authority);
    const fresh = await workComputer.newPage();
    await fresh.goto('/index.html', { waitUntil: 'domcontentloaded' });
    await fresh.waitForFunction(() => window.VildaAuthUI?.isBootReady());
    const userId = await fresh.evaluate(async ({ code, pw }) => {
      const { userId } = await window.VildaVault.importSyncCode(code, pw, { storageMode: 'cloud-only' });
      return userId;
    }, { code: recoveryCode, pw: password });
    expect(await fresh.evaluate(() => window.VildaVault.isCloudOnlyMode())).toBe(true);
    await fresh.evaluate(() => window.VildaSync.syncPull());
    expect(await fresh.evaluate(async () => (await window.VildaVault.listPatients()).map(p => p.header.name))).toEqual(['Fikcyjna Anna']);
    await fresh.evaluate(() => window.VildaVault.lock('idle'));
    await fresh.waitForFunction(() => !window.VildaVault.isUnlocked() && !sessionStorage.getItem('vilda-vault-session-v2')
      && !Object.keys(sessionStorage).some(k => k.startsWith('veph:')));
    const storedPatients = await fresh.evaluate(async id => {
      const request = indexedDB.open('vilda_user_' + id);
      const db = await new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      try {
        const count = db.transaction('patients').objectStore('patients').count();
        return await new Promise((resolve, reject) => {
          count.onsuccess = () => resolve(count.result);
          count.onerror = () => reject(count.error);
        });
      } finally { db.close(); }
    }, userId);
    expect(storedPatients).toBe(0);
    await fresh.close();
    const firstCall = authority.calls.length;
    const next = await workComputer.newPage();
    await next.goto('/index.html', { waitUntil: 'domcontentloaded' });
    await unlock(next, userId);
    await next.evaluate(() => window.VildaSync.syncPush());
    const actions = authority.calls.slice(firstCall).filter(c => c.slotId === authority.current().slotId).map(c => c.action);
    expect(actions).toContain('blob');
    expect(actions.indexOf('commit')).toBeGreaterThan(actions.indexOf('blob'));
    expect(await next.evaluate(async () => (await window.VildaVault.listPatients()).map(p => p.header.name))).toEqual(['Fikcyjna Anna']);
  } finally { await workComputer.close(); }
});
