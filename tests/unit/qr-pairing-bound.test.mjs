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

it('discards a cancelled request and can generate a fresh code', async () => {
  const { vault } = profile();
  let requests = 0;
  vi.stubGlobal('fetch', async (_url, options) => {
    expect(options.method).toBe('POST');
    return Response.json({ transferToken: (requests++ ? 'C' : 'B').repeat(43), expiresAt: Date.now() + 120000, payloadVersion: 3 });
  });
  const first = await vault.initiateQRLogin();
  vault.cancelQRLogin(first.transferToken);
  await expect(vault.pollQRLoginStatus(first.transferToken)).rejects.toMatchObject({ code: 'QR_ALREADY_USED' });
  const second = await vault.initiateQRLogin();
  expect(second.qrData).not.toEqual(first.qrData);
  vault.cancelQRLogin(second.transferToken);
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
