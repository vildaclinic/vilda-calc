import { createHash } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { czekajNaPlanKonta } from '../support/sesja-czekanie.mjs';

// Each case loads the complete application twice and opens its real IndexedDB vault.
test.describe.configure({ timeout: 120_000 });

const password = 'Fikcyjne-haslo-testowe-epoka-231!';
const syncOrigins = /^https:\/\/(?:sync\.vildasync\.com|vilda-sync\.maciej-4b9\.workers\.dev)\//;
const sha = value => createHash('sha256').update(value).digest('hex');

function fictionalAuthority({ missing = false } = {}) {
  let legacy, active, revoke = false, presented = null, holdState;
  const calls = [], heads = new Map(), blobs = new Map();
  function store(head, data) {
    heads.set(head.sequence, head);
    blobs.set(head.digest, data);
    return head;
  }
  async function handle(route) {
    const req = route.request(), url = new URL(req.url()), fields = url.searchParams;
    const headers = { 'access-control-allow-origin': '*', 'cache-control': 'no-store',
      'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'access-control-allow-headers': req.headers()['access-control-request-headers'] || 'authorization,content-type' };
    const json = (status, data) => route.fulfill({ status, headers, json: data });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (url.pathname === '/v1/slots/' + legacy?.slotId + '/template-library/state') {
      return json(200, { ok: true, namespace: 'care-template-library', protocol: 1, slotId: legacy.slotId,
        initialized: false, epoch: 0, headSeq: 0, floorSeq: 0, eventsStored: 0, bytesStored: 0,
        limits: { maxEventBytes: 1048576, maxBodyBytes: 1048576, maxBatchEvents: 200, maxPageEvents: 200, maxAccountBytes: 67108864, maxAccountEvents: 16384 } });
    }
    const parsed = /^\/v(1|4)\/slots\/([a-f0-9]{64})\/([\w-]+)$/.exec(url.pathname);
    if (!parsed) return json(404, {});
    const [, version, slotId, action] = parsed;
    const bearer = (req.headers().authorization || '').replace(/^Bearer /, '');
    calls.push({ version, slotId, action, method: req.method() });
    if (version === '1') {
      if (slotId === legacy?.slotId && action === 'register-identity' && req.method() === 'POST' &&
        req.headers()['x-auth-token-hash'] === legacy.authTokenHash) {
        missing = false;
        return json(201, { ok: true, slotId });
      }
      return json(404, { error: { code: 'slot_not_found' } });
    }
    if (slotId === legacy?.slotId && bearer === legacy.authToken) {
      if (missing) return json(404, { error: { code: 'slot_not_found' } });
      if (action === 'retire') { legacy.retired = true; return json(200, { retired: true }); }
      if (action === 'state' && !legacy.retired) return json(200, {
        protocol: 4, slotId, epoch: 0, sequence: 0, digest: null, recoveryRecipients: [],
        legacyEtag: 'none', legacyHead: 0, legacyBlobSequence: 0
      });
      return json(410, {});
    }
    const data = req.postDataBuffer(), sequence = Number(fields.get('sequence')), digest = fields.get('digest');
    if (action === 'create') {
      if (active || !data || sequence !== 1 || digest !== sha(data) ||
        slotId !== sha('vilda-sync-v4/new-slot\0' + bearer)) return json(409, {});
      active = { slotId, devices: new Set([fields.get('deviceHash')]),
        recoveryHash: req.headers()['x-recovery-hash'], recoveryCapsule: req.headers()['x-recovery-capsule'],
        head: store({ protocol: 4, slotId, epoch: 1, sequence, digest }, data) };
      return json(200, active.head);
    }
    if (!active || active.slotId !== slotId) return json(404, {});
    if (action === 'recovery' || action === 'recover') {
      if (sha(bearer) !== active.recoveryHash) return json(403, {});
      if (action === 'recover') {
        const { deviceHash } = req.postDataJSON();
        if (!/^[a-f0-9]{64}$/.test(deviceHash)) return json(400, {});
        active.devices.add(deviceHash);
      }
      return json(200, { ...active.head, recoveryCapsule: active.recoveryCapsule });
    }
    if (revoke || !active.devices.has(sha(bearer))) return json(403, {});
    if (action === 'state') {
      const current = presented || active.head;
      if (holdState) { const barrier = holdState; holdState = null; barrier.enter(); await barrier.wait; }
      return json(200, { ...current, recoveryRecipients: [] });
    }
    if (action === 'blob') {
      if (digest !== active.head.digest || sequence !== active.head.sequence) return json(409, {});
      return route.fulfill({ status: 200, headers, contentType: 'application/octet-stream', body: blobs.get(digest) });
    }
    if (action === 'commit') {
      if (!data || digest !== sha(data) || sequence !== active.head.sequence + 1 ||
        fields.get('previous') !== active.head.digest) return json(409, {});
      active.head = store({ protocol: 4, slotId, epoch: 1, sequence, digest }, data);
      return json(200, active.head);
    }
    return json(404, {});
  }
  return { handle, calls, setLegacy(value) { legacy = value; }, current() { return active.head; }, deviceCount() { return active.devices.size; },
    replay(sequence) { presented = heads.get(sequence); }, live() { presented = null; }, revoke() { revoke = true; },
    hold() {
      let enter, release;
      const started = new Promise(resolve => {enter = resolve;});
      const wait = new Promise(resolve => {release = resolve;});
      holdState = { enter, wait }; return { started, release };
    }
  };
}

async function connect(context, authority, disableSync = true) {
  await context.route(/^https:\/\//, route => syncOrigins.test(route.request().url()) ? authority.handle(route) : route.abort());
  await context.routeWebSocket(/^wss:\/\/(?:sync\.vildasync\.com|vilda-sync\.maciej-4b9\.workers\.dev)\//, socket => socket.close());
  await context.addInitScript(disable => {
    localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: '2026-01-01T00:00:00.000Z' }));
    if (disable && localStorage.getItem('vilda-sync-enabled-v1') === null) localStorage.setItem('vilda-sync-enabled-v1', 'false');
  }, disableSync);
}

async function start(page, context, options) {
  const authority = fictionalAuthority(options);
  await connect(context, authority);
  await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.VildaSync && window.VildaVault);
  const local = await page.evaluate(async ({ currentPassword, originalPassword }) => {
    const vault = window.VildaVault;
    const { userId } = await vault.createUser(originalPassword || currentPassword,
      { label: 'Fikcyjne konto epoki', iterations: 10000 });
    let hasLegacyCredential = false;
    if (originalPassword) {
      await vault.changePassword(originalPassword, currentPassword);
      const { credential } = await vault.exportSyncPayload();
      hasLegacyCredential = Boolean(credential?.updatedAtISO && credential.passwordSalt
        && credential.encryptedMasterByPassword?.iv && credential.encryptedMasterByPassword.data);
    }
    const { slotId, authToken, authTokenHash } = await vault.getSyncMaterial();
    return { userId, slotId, authToken, authTokenHash, hasLegacyCredential };
  }, { currentPassword: password, originalPassword: options?.originalPassword });
  if (options?.originalPassword) expect(local.hasLegacyCredential).toBe(true);
  authority.setLegacy(local);
  const recoveryCode = await page.evaluate(async pw => {
    const { recoveryCode } = await window.VildaVault.prepareSyncEpoch(pw);
    await window.VildaSync.activateSyncEpoch(pw, recoveryCode);
    return recoveryCode;
  }, password);
  return { authority, userId: local.userId, recoveryCode };
}

async function unlock(page, userId) {
  await page.waitForFunction(() => window.VildaVault && window.VildaSync);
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
  await expect(notice).toContainText('Synchronizacja na tym urządzeniu została zatrzymana');
  await expect(notice).toContainText('QR');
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
