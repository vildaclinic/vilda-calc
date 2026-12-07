import { afterEach, expect, it, vi } from 'vitest';
import { okno, HASLO_A } from './sesja-zapisu-uprzaz.mjs';

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

function profile(previous) {
  const { win } = okno({ krypto: false, dodatki: { VILDA_SYNC_WORKER_URL: 'https://pair.example.invalid',
    ...(previous && { sessionStorage: previous.win.sessionStorage, localStorage: previous.win.localStorage }) } });
  const vault = win.VildaVault;
  const adapter = previous?.adapter ?? vault.createInMemoryAdapter();
  vault.setStorageAdapter(adapter);
  return { win, vault, adapter };
}

function relay() {
  const token = 'A'.repeat(43), expiresAt = Date.now() + 120000;
  const calls = [];
  const state = { token, expiresAt, calls, request:null, delivery:null };
  vi.stubGlobal('fetch', async (url, options) => {
    const path = new URL(url).pathname;
    const body = options.body ? JSON.parse(options.body) : null;
    calls.push({ path, body });
    if (path === '/v3/transfer' && options.method === 'POST') {
      state.request = body;
      return Response.json({ transferToken: token, expiresAt, payloadVersion: 3 });
    }
    expect(path).toBe('/v3/transfer/' + token);
    if (options.method === 'PUT') {
      state.delivery = body;
      return Response.json({ ok: true, payloadVersion: 3 });
    }
    return Response.json(state.delivery
      ? { status: 'ready', payloadVersion: 3, expiresAt, encryptedPayload: state.delivery, accountLabel: state.delivery.accountLabel }
      : { status: 'pending', ...state.request, expiresAt });
  });
  return state;
}

it('links the scanned device to the current account and accepts its response once', async () => {
  const { vault:recipient } = profile(), { vault:sender } = profile();
  const state = relay(), { token, expiresAt, calls } = state;
  const created = await sender.createUser(HASLO_A, { label: 'Konto fikcyjne', iterations: 1000 });
  await sender.unlockUser(created.userId, HASLO_A);
  expect(recipient.qrConsentVersion).toBe(4);
  const challenge = await recipient.initiateQRLogin();
  await expect(sender.approveQRLogin(challenge.transferToken, HASLO_A)).rejects.toMatchObject({ code: 'QR_BOUND_CODE_REQUIRED' });
  await expect(recipient.pollQRLoginStatus(challenge.transferToken)).resolves.toBeNull();
  const expiredCode = challenge.qrData.replace(String(expiresAt), String(Date.now() - 1000));
  await expect(sender.approveQRLogin(expiredCode, HASLO_A)).rejects.toMatchObject({ code: 'QR_EXPIRED' });
  await expect(sender.approveQRLogin(challenge.qrData, HASLO_A)).rejects.toMatchObject({code:'QR_CONSENT_REQUIRED'});
  await expect(sender.approveQRLogin(challenge.qrData, HASLO_A, 'temporary-session')).rejects.toMatchObject({code:'QR_CONSENT_REQUIRED'});
  const oldCode = challenge.qrData.replace('vsc4-qr:', 'vsc3-qr:');
  await expect(sender.approveQRLogin(oldCode, HASLO_A, 'add-device')).rejects.toMatchObject({code:'QR_BOUND_CODE_REQUIRED'});
  const { request } = state;
  const confirmedKey = request.ecdhPublicKeyB64u;
  request.ecdhPublicKeyB64u = '';
  await expect(sender.approveQRLogin(challenge.qrData, HASLO_A, 'add-device')).rejects.toMatchObject({ code: 'QR_BINDING_MISMATCH' });
  expect(state.delivery).toBeNull();
  request.ecdhPublicKeyB64u = confirmedKey;
  await expect(sender.approveQRLogin(challenge.qrData, HASLO_A, 'add-device')).resolves.toEqual({ok: true});
  expect(JSON.stringify(calls)).not.toContain(challenge.qrData.split('.').at(-1));
  const result = await recipient.pollQRLoginStatus(challenge.transferToken);
  const { vault:other } = profile();
  await expect(recipient.completeQRLoginEphemeral(token, result.encryptedPayload, result.label)).rejects.toMatchObject({code:'QR_MODE_CHANGED'});
  await expect(other.completeQRLoginEphemeral(token, result.encryptedPayload, result.label)).rejects.toMatchObject({ code: 'QR_ALREADY_USED' });
  const mislabeled = { ...result.encryptedPayload, accountLabel: 'Inne konto fikcyjne' };
  await expect(recipient.completeQRLogin(token, mislabeled, { newPassword: HASLO_A })).rejects.toThrow();
  expect(recipient.isUnlocked()).toBe(false);
  const login = await recipient.completeQRLogin(token, result.encryptedPayload, { label: result.label, newPassword: HASLO_A });
  expect(login.label).toBe('Konto fikcyjne');
  const material = await recipient.getSyncMaterial();
  expect(material.slotId).toEqual(expect.any(String));
  expect(material.slotId).toBe((await sender.getSyncMaterial()).slotId);
  recipient.lock();
  await expect(recipient.completeQRLogin(token, result.encryptedPayload, {})).rejects.toMatchObject({ code: 'QR_ALREADY_USED' });
}, 15000);

// Each POST has its own receiver key and expiry, as in the deployed /v3 relay.
function cancellableRelay() {
  const records = new Map(), cancelled = [];
  let hold, started;
  vi.stubGlobal('fetch', async (url, options) => {
    const path = new URL(url).pathname;
    if (options.method === 'POST' && path === '/v3/transfer') {
      const token = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url');
      const record = { ...JSON.parse(options.body), expiresAt: Date.now() + 120000 };
      records.set(token, record);
      const gate = hold;
      if (gate) { hold = null; started(token); await gate; }
      return Response.json({ transferToken: token, expiresAt: record.expiresAt, expiresIn: 120, payloadVersion: 3 }, { status: 201 });
    }
    const token = path.slice('/v3/transfer/'.length);
    expect(path).toBe('/v3/transfer/' + token);
    const record = records.get(token);
    if (!record) return Response.json({error:{code:'transfer_not_found'}}, {status:404});
    if (options.method === 'DELETE') {
      expect(options.keepalive).toBe(true);
      cancelled.push(token);
      records.delete(token);
      return Response.json({cancelled:true});
    }
    expect(options.method).toBe('GET');
    return Response.json({...record, status:'pending'});
  });
  return { records, cancelled, holdNext() {
    let release;
    hold = new Promise(resolve => { release = resolve; });
    return { started: new Promise(resolve => { started = resolve; }), release };
  } };
}

it('cancels only the selected code at the relay and leaves another window pending', async () => {
  const { vault } = profile(), { vault:other } = profile(), server = cancellableRelay();
  const [first, separate] = await Promise.all([vault.initiateQRLogin(), other.initiateQRLogin({ephemeral:true})]);
  await vault.cancelQRLogin(first.transferToken);
  await expect(vault.pollQRLoginStatus(first.transferToken)).rejects.toMatchObject({code:'QR_ALREADY_USED'});
  await expect(other.pollQRLoginStatus(separate.transferToken)).resolves.toBeNull();
  const second = await vault.initiateQRLogin();
  expect(second.qrData).not.toEqual(first.qrData);
  expect(server.cancelled).toEqual([first.transferToken]);
  expect([...server.records.keys()].sort()).toEqual([second.transferToken,separate.transferToken].sort());
  await Promise.all([vault.cancelQRLogin(second.transferToken),other.cancelQRLogin(separate.transferToken)]);
});

it('keeps the latest choice when a previous creation completes afterwards', async () => {
  const { vault } = profile(), server = cancellableRelay(), gate = server.holdNext();
  const first = vault.initiateQRLogin();
  const firstToken = await gate.started;
  const latest = await vault.initiateQRLogin({ephemeral:true});
  gate.release();
  await expect(first).rejects.toMatchObject({code:'QR_ALREADY_USED'});
  expect(server.cancelled).toEqual([firstToken]);
  expect([...server.records.keys()]).toEqual([latest.transferToken]);
  await expect(vault.pollQRLoginStatus(latest.transferToken)).resolves.toBeNull();
  await vault.cancelQRLogin(latest.transferToken);
});

it('retires a QR when the page closes, including a creation still waiting for its receipt', async () => {
  const { vault, win } = profile(), events = new EventTarget(), server = cancellableRelay();
  win.addEventListener = events.addEventListener.bind(events);
  const code = await vault.initiateQRLogin();
  events.dispatchEvent(new Event('pagehide'));
  await expect(vault.pollQRLoginStatus(code.transferToken)).rejects.toMatchObject({code:'QR_ALREADY_USED'});
  const gate = server.holdNext(), retry = vault.initiateQRLogin();
  const token = await gate.started;
  events.dispatchEvent(new Event('pagehide'));
  gate.release();
  await expect(retry).rejects.toMatchObject({code:'QR_ALREADY_USED'});
  expect(server.cancelled).toEqual([code.transferToken,token]);
  expect(server.records.size).toBe(0);
});

it('does not publish a code from a QR dialog closed while the relay was creating it', async () => {
  const { vault } = profile(), server = cancellableRelay(), gate = server.holdNext();
  const view = new AbortController();
  const pending = vault.initiateQRLogin({ephemeral:false,signal:view.signal});
  const token = await gate.started;
  view.abort();
  gate.release();
  await expect(pending).rejects.toMatchObject({code:'QR_ALREADY_USED'});
  expect(server.cancelled).toEqual([token]);
  expect(server.records.size).toBe(0);
});

it('keeps a legacy account temporary through reconnect and reload in the same tab', async () => {
  const target = profile(), { vault:sender } = profile();
  const { token } = relay();
  await sender.createUser(HASLO_A, { label:'Fikcyjne konto', iterations:1000 });
  const code = await target.vault.initiateQRLogin({ephemeral:true});
  await sender.approveQRLogin(code.qrData, HASLO_A, 'temporary-session');
  const response = await target.vault.pollQRLoginStatus(token);
  const retry = await target.vault.pollQRLoginStatus(token);
  expect(retry).toEqual(response);
  const writeMeta = vi.spyOn(target.adapter, 'putUserMeta');
  const writeRegistry = vi.spyOn(target.adapter, 'putRegistryEntry');
  await expect(target.vault.completeQRLogin(token, response.encryptedPayload, {newPassword:HASLO_A})).rejects.toMatchObject({code:'QR_MODE_CHANGED'});
  expect(target.vault.isUnlocked()).toBe(false);
  const signedIn = await target.vault.completeQRLoginEphemeral(token, retry.encryptedPayload, retry.label);
  expect(signedIn).toEqual({ok:true, ephemeral:true, userId:expect.stringMatching(/^eph-qr:/)});
  expect(writeMeta).not.toHaveBeenCalled();
  expect(writeRegistry).not.toHaveBeenCalled();
  expect(await target.adapter.listRegistry()).toEqual([]);
  const reopened = profile(target);
  await expect(reopened.vault.tryRestoreSession()).resolves.toBeTruthy();
  expect(reopened.vault.isEphemeralMode()).toBe(true);
  expect((await reopened.vault.getSyncMaterial()).slotId).toBe((await sender.getSyncMaterial()).slotId);
  await expect(reopened.vault.exportSyncCode(HASLO_A)).rejects.toMatchObject({ code:'QR_OWNER_DEVICE_REQUIRED' });
  await expect(reopened.vault.exportVaultBackup()).rejects.toMatchObject({code:'TEMPORARY_SESSION'});
  await expect(reopened.vault.exportPatientEnvelope('fikcyjna-karta')).rejects.toMatchObject({code:'TEMPORARY_SESSION'});
  await expect(reopened.vault.approveQRLogin(code.qrData, HASLO_A, 'temporary-session')).rejects.toMatchObject({code:'QR_OWNER_DEVICE_REQUIRED'});
  await expect(reopened.vault.confirmCredentialOperation('regenerate-recovery', HASLO_A)).rejects.toMatchObject({code:'TEMPORARY_SESSION'});
  await expect(reopened.vault.registerPasskey('Test')).rejects.toMatchObject({code:'TEMPORARY_SESSION'});
  await expect(reopened.vault.adoptSyncedPasskey('Test')).rejects.toMatchObject({code:'TEMPORARY_SESSION'});
  await expect(reopened.vault.registerPasskeyForRoaming('Test')).rejects.toMatchObject({code:'TEMPORARY_SESSION'});
  reopened.vault.lock();
  expect(await target.adapter.listRegistry()).toEqual([]);
}, 15000);

it('checks validity at the point of durable registration, after password and recovery preparation', async () => {
  const target = profile(), { vault:sender } = profile(), {token,expiresAt} = relay();
  await sender.createUser(HASLO_A, { label:'Fikcyjne konto', iterations:1000 });
  const code = await target.vault.initiateQRLogin({ephemeral:false});
  await sender.approveQRLogin(code.qrData, HASLO_A, 'add-device');
  const response = await target.vault.pollQRLoginStatus(token);
  vi.spyOn(target.adapter, 'listRegistry').mockImplementationOnce(async () => {
    vi.spyOn(Date,'now').mockReturnValue(expiresAt);
    return [];
  });
  const writeMeta = vi.spyOn(target.adapter, 'putUserMeta'), writeRegistry = vi.spyOn(target.adapter, 'putRegistryEntry');
  await expect(target.vault.completeQRLogin(token, response.encryptedPayload, {newPassword:HASLO_A})).rejects.toMatchObject({code:'QR_EXPIRED'});
  expect(writeMeta).not.toHaveBeenCalled();
  expect(writeRegistry).not.toHaveBeenCalled();
  expect(target.vault.isUnlocked()).toBe(false);
}, 15000);

it('asks an older temporary recipient to update when the account cannot issue an individual temporary grant', async () => {
  const {vault:recipient} = profile(), {vault:sender} = profile(), state = relay();
  await sender.createUser(HASLO_A, { label:'Fikcyjne konto', iterations:1000 });
  const code = await recipient.initiateQRLogin({ephemeral:true});
  const olderCode = code.qrData.replace('vsc4e-qr:', 'vsc3e-qr:');
  await expect(sender.approveQRLogin(olderCode, HASLO_A, 'temporary-session')).rejects.toMatchObject({
    code:'QR_BOUND_CODE_REQUIRED', message:expect.stringContaining('wygeneruj nowy kod QR')
  });
  expect(state.delivery).toBeNull();
}, 15000);
