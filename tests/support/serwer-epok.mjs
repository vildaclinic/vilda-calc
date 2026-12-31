import { createHash } from 'node:crypto';
import { expect } from '@playwright/test';

// Fikcyjny serwer kont V4 dla testów e2e: pierwsze konto zakłada prawdziwa aplikacja (start), kolejne urządzenia łączy connect.
export const password = 'Fikcyjne-haslo-testowe-epoka-231!';
const syncOrigins = /^https:\/\/(?:sync\.vildasync\.com|vilda-sync\.maciej-4b9\.workers\.dev)\//;
const sha = value => createHash('sha256').update(value).digest('hex');

function fictionalAuthority({ missing = false, wait = false } = {}) {
  let legacy, active, revoke = false, presented = null, holdState;
  const removed = new Set();
  const transfers = new Map();
  const calls = [], heads = new Map(), blobs = new Map();
  // The written code waits, as in the worker's recovery_case.js: every request gets a number, one number admits one device,
  // an objection moves both dates once. `shift` moves the server's time forward.
  const hour = 3_600_000, day = 24 * hour, cases = new Map(), waiting = { shift: 0, objectedAt: null, loseRecover: false, delayRecover: 0, codeChangeAt: null,
    // P-ZMIANA-KODU: `refuseRotate` [status, code] refuses, `loseRotate` breaks the connection 'before' or 'after' the server takes the change;
    // a promise there holds the answer first. `holdVersions` holds the list of older versions.
    freeChangeAt: null, refuseRotate: null, loseRotate: null, archive: false, versions: [], rotated: [], holdVersions: null,
    // P-STARSZE-WERSJE: `keep` keeps every replaced version, `brokenArchive` answers as with an unreadable list, `capsules` are envelopes of replaced codes.
    keep: false, brokenArchive: false, capsules: [] };
  function checkCase(headers, deviceHash) {
    const now = Date.now() + waiting.shift, given = headers['x-recovery-case'];
    const number = given || String(cases.size + 1).padStart(4, '0') + '-M2XD-9RTA-HC6P-W3EN-5VJB';
    if (!given) cases.set(number, { openedAt: now });
    const item = cases.get(number), invalid = [409, { error: { code: 'recovery_case_invalid' } }];
    if (!item) return invalid;
    const usual = item.openedAt + 72 * hour, objected = waiting.objectedAt !== null;
    const opensAt = objected && waiting.objectedAt < usual + 14 * day ? Math.max(usual, waiting.objectedAt + 14 * day) : usual, expiresAt = opensAt + 14 * day;
    if (now >= expiresAt) return invalid;
    if (item.device) return item.device === deviceHash ? null : [409, { error: { code: 'recovery_case_used' } }];
    return now >= opensAt ? null : [425, { error: { code: 'recovery_waiting' }, case: { number, openedAt: item.openedAt, opensAt, expiresAt, objected, now } }];
  }
  // P-OSTRZEZENIE-KODU, as in the worker's recovery_device.js: a device added by the code alone waits 7 days for its full rights.
  const added = new Map(), serverNow = () => Date.now() + waiting.shift;
  function rights(hash) {
    const item = added.get(hash);
    if (!item) return null;
    return { addedAt: item.at, fullAt: item.readOnly ? null : item.fullAt, restricted: item.readOnly || serverNow() < item.fullAt, readOnly: item.readOnly };
  }
  function requests() {
    const opened = [...cases.values()].map(item => item.openedAt);
    if (!opened.length) return null;
    const usual = Math.min(...opened) + 72 * hour, stopped = waiting.objectedAt !== null && waiting.objectedAt < usual + 14 * day;
    return { firstAt: Math.min(...opened), lastAt: Math.max(...opened), opensAt: stopped ? Math.max(usual, waiting.objectedAt + 14 * day) : usual };
  }
  function warning(hash) {
    const own = rights(hash);
    if (own?.restricted) return own.readOnly ? { restrictedUntil: null, readOnly: true } : { restrictedUntil: own.fullAt };
    const devices = [...added.keys()].filter(x => rights(x).restricted).length;
    return requests() || devices || waiting.objectedAt !== null ? { recoveryNotice: { requests: requests(), devices, objectedAt: waiting.objectedAt } } : {};
  }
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
    if (url.pathname === '/v1/health') return json(200, { ok: true, v4RecoveryWait: wait ? 'enforce' : 'off', v4Archive: waiting.archive ? 'on' : 'off' });
    const transfer = /^\/v3\/transfer(?:\/([A-Za-z0-9_-]{43}))?$/.exec(url.pathname);
    if (transfer) {
      if (req.method() === 'POST') {
        const transferToken = String.fromCharCode(65 + transfers.size).repeat(43), expiresAt = Date.now() + 120_000;
        transfers.set(transferToken, { asked: req.postDataJSON(), expiresAt });
        return json(201, { transferToken, expiresAt, payloadVersion: 3 });
      }
      const item = transfers.get(transfer[1]);
      if (!item) return json(404, {});
      if (req.method() === 'DELETE') { transfers.delete(transfer[1]); return json(200, { ok: true }); }
      if (req.method() === 'PUT') { item.answer = req.postDataJSON(); return json(200, { ok: true, payloadVersion: 3 }); }
      return json(200, item.answer ? { status: 'ready', payloadVersion: 3, expiresAt: item.expiresAt, encryptedPayload: item.answer, accountLabel: item.answer.accountLabel }
        : { status: 'pending', ...item.asked, expiresAt: item.expiresAt });
    }
    const parsed = /^\/v(1|4)\/slots\/([a-f0-9]{64})\/([\w-]+)$/.exec(url.pathname);
    if (!parsed) return json(404, {});
    const [, version, slotId, action] = parsed;
    const bearer = (req.headers().authorization || '').replace(/^Bearer /, '');
    calls.push({ version, slotId, action, method: req.method(), number: req.headers()['x-recovery-case'] });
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
      const deviceHash = action === 'recover' ? req.postDataJSON().deviceHash : req.headers()['x-recovery-device'];
      if (action === 'recover' && !/^[a-f0-9]{64}$/.test(deviceHash)) return json(400, {});
      const refusal = wait && checkCase(req.headers(), deviceHash);
      if (refusal) return json(...refusal);
      if (action === 'recover') {
        if (removed.has(deviceHash)) return json(409, { error: { code: 'checkpoint_conflict' } });
        active.devices.add(deviceHash);
        if (wait && !added.has(deviceHash)) added.set(deviceHash, { at: serverNow(), fullAt: serverNow() + 7 * day, readOnly: waiting.objectedAt !== null });
        if (wait) cases.get(req.headers()['x-recovery-case']).device = deviceHash;
        if (waiting.delayRecover) await new Promise(done => { setTimeout(done, waiting.delayRecover); });
        if (waiting.loseRecover) { waiting.loseRecover = false; return route.abort(); }
      }
      return json(200, { ...active.head, recoveryCapsule: active.recoveryCapsule });
    }
    if (revoke || !active.devices.has(sha(bearer))) return json(403, {});
    if (action === 'state') {
      const current = presented || active.head;
      if (holdState) { const barrier = holdState; holdState = null; barrier.enter(); await barrier.wait; }
      return json(200, { ...current, recoveryRecipients: [], ...warning(sha(bearer)) });
    }
    if (action === 'blob') {
      if (digest !== active.head.digest || sequence !== active.head.sequence) return json(409, {});
      return route.fulfill({ status: 200, headers, contentType: 'application/octet-stream', body: blobs.get(digest) });
    }
    if (action === 'versions' || action === 'version') {
      await waiting.holdVersions;
      if (waiting.brokenArchive) return json(503, { error: { code: 'archive_unavailable' } });
      const own = rights(sha(bearer))?.restricted, seen = waiting.versions.filter(x => !own || x.epoch === active.head.epoch);
      if (action === 'versions') return waiting.archive ? json(200, { versions: seen, ...(!own && { capsules: waiting.capsules }) }) : json(404, { error: { code: 'not_found' } });
      const row = seen.find(x => x.digest === digest && x.sequence === sequence && x.epoch === Number(fields.get('epoch')));
      return row ? route.fulfill({ status: 200, headers, contentType: 'application/octet-stream', body: blobs.get(digest) }) : json(404, { error: { code: 'version_not_found' } });
    }
    if (rights(sha(bearer))?.restricted && (action !== 'commit' || rights(sha(bearer)).readOnly)) return json(423, { error: { code: 'recovery_device_restricted' } });
    if (action === 'grant' && req.method() === 'POST') {
      const { epoch, deviceHash } = req.postDataJSON();
      if (epoch !== active.head.epoch) return json(409, {});
      active.devices.add(deviceHash);
      return json(200, active.head);
    }
    if (action === 'recovery-devices') {
      return json(200, { devices: [...added.keys()].map(x => ({ deviceHash: x, ...rights(x) })), requests: requests(), objectedAt: waiting.objectedAt, freeChangeAt: waiting.freeChangeAt, codeChangeAt: waiting.codeChangeAt });
    }
    if (action === 'object-recovery' && req.method() === 'POST') {
      waiting.objectedAt ??= serverNow();
      for (const [hash, item] of added) if (rights(hash).restricted) item.readOnly = true;
      return json(200, { ok: true, objectedAt: waiting.objectedAt });
    }
    if (action === 'review-recovery-device' && req.method() === 'POST') {
      const { deviceHash, decision } = req.postDataJSON();
      if (!added.has(deviceHash)) return json(409, {});
      if (decision === 'confirm') Object.assign(added.get(deviceHash), { readOnly: false, fullAt: Math.min(added.get(deviceHash).fullAt, serverNow()) });
      else { added.delete(deviceHash); active.devices.delete(deviceHash); removed.add(deviceHash); waiting.objectedAt ??= serverNow(); }
      return json(200, { ok: true, objectedAt: waiting.objectedAt });
    }
    if (action === 'commit') {
      if (!data || digest !== sha(data) || sequence !== active.head.sequence + 1 ||
        fields.get('previous') !== active.head.digest) return json(409, {});
      if (waiting.keep) waiting.versions.unshift({ epoch: active.head.epoch, sequence: active.head.sequence, digest: active.head.digest, size: blobs.get(active.head.digest).length, replacedAt: serverNow(), until: serverNow() + 30 * day, kind: 'day' });
      active.head = store({ protocol: 4, slotId, epoch: active.head.epoch, sequence, digest }, data);
      return json(200, active.head);
    }
    if (action === 'prepare-recovery') return json(200, active.head);
    if (action === 'rotate') {
      if (waiting.loseRotate === 'before') { waiting.loseRotate = null; return route.abort(); }
      if (waiting.refuseRotate) return json(waiting.refuseRotate[0], { error: { code: waiting.refuseRotate[1] } });
      const epoch = Number(fields.get('epoch'));
      if (!data || digest !== sha(data) || epoch !== active.head.epoch + 1 || sequence !== active.head.sequence + 1 || fields.get('previous') !== active.head.digest) return json(409, {});
      if (waiting.archive) waiting.versions.unshift({ epoch: active.head.epoch, sequence: active.head.sequence, digest: active.head.digest, size: 1, replacedAt: serverNow(), until: serverNow() + 30 * day, kind: 'code' });
      if (waiting.archive) waiting.capsules.push({ epoch: active.head.epoch, recoveryCapsule: active.recoveryCapsule });
      active.head = store({ protocol: 4, slotId, epoch, sequence, digest }, data);
      Object.assign(active, { devices: new Set([fields.get('deviceHash')]), recoveryHash: req.headers()['x-recovery-hash'], recoveryCapsule: req.headers()['x-recovery-capsule'] });
      waiting.rotated.push({ epoch, keep: fields.get('keepRecoveryPasskeys') === '1' });
      waiting.objectedAt = null; cases.clear(); added.clear();
      if (waiting.loseRotate) { const held = waiting.loseRotate; waiting.loseRotate = null; await held; return route.abort(); }
      return json(200, active.head);
    }
    return json(404, {});
  }
  return { handle, calls, waiting, addCase() { const number = String(cases.size + 1).padStart(4, '0') + '-M2XD-9RTA-HC6P-W3EN-5VJB'; cases.set(number, { openedAt: serverNow() }); return number; }, objectNow() { waiting.objectedAt = Date.now() + waiting.shift; },
    removeCaseDevice() {
      for (const item of cases.values()) if (item.device) { active.devices.delete(item.device); removed.add(item.device); delete item.device; }
      waiting.objectedAt ??= Date.now() + waiting.shift;
    },
    setLegacy(value) { legacy = value; }, current() { return active.head; }, deviceCount() { return active.devices.size; },
    /** What a change of the code does to every other device. */
    unlinkOthers(kept) { for (const hash of active.devices) if (hash !== kept) active.devices.delete(hash); },
    replay(sequence) { presented = heads.get(sequence); }, live() { presented = null; }, revoke() { revoke = true; },
    hold() {
      let enter, release;
      const started = new Promise(resolve => {enter = resolve;});
      const wait = new Promise(resolve => {release = resolve;});
      holdState = { enter, wait }; return { started, release };
    }
  };
}

export async function connect(context, authority, disableSync = true) {
  await context.route(/^https:\/\//, route => syncOrigins.test(route.request().url()) ? authority.handle(route) : route.abort());
  await context.routeWebSocket(/^wss:\/\/(?:sync\.vildasync\.com|vilda-sync\.maciej-4b9\.workers\.dev)\//, socket => socket.close());
  await context.addInitScript(disable => {
    localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: '2026-01-01T00:00:00.000Z' }));
    if (disable && localStorage.getItem('vilda-sync-enabled-v1') === null) localStorage.setItem('vilda-sync-enabled-v1', 'false');
  }, disableSync);
}

export async function start(page, context, options) {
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
