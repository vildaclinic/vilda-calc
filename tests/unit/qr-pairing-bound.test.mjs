import { afterEach, expect, it, vi } from 'vitest';
import { okno, HASLO_A } from './sesja-zapisu-uprzaz.mjs';

afterEach(() => vi.unstubAllGlobals());

function device() {
  const { win } = okno({ krypto: false, dodatki: { VILDA_SYNC_WORKER_URL: 'https://pair.example.invalid' } });
  const vault = win.VildaVault;
  vault.setStorageAdapter(vault.createInMemoryAdapter());
  return vault;
}

it('links the scanned device to the current account and accepts its response once', async () => {
  const recipient = device(), sender = device();
  const token = 'A'.repeat(43), expiresAt = Date.now() + 120000;
  let request, delivery;
  const calls = [];
  vi.stubGlobal('fetch', async (url, options) => {
    const path = new URL(url).pathname;
    const body = options.body ? JSON.parse(options.body) : null;
    calls.push({ path, body });
    if (path === '/v3/transfer' && options.method === 'POST') {
      request = body;
      return Response.json({ transferToken: token, expiresAt, payloadVersion: 3 });
    }
    expect(path).toBe('/v3/transfer/' + token);
    if (options.method === 'PUT') {
      delivery = body;
      return Response.json({ ok: true, payloadVersion: 3 });
    }
    return Response.json(delivery
      ? { status: 'ready', payloadVersion: 3, expiresAt, encryptedPayload: delivery, accountLabel: delivery.accountLabel }
      : { status: 'pending', ...request, expiresAt });
  });
  const created = await sender.createUser(HASLO_A, { label: 'Konto fikcyjne', iterations: 1000 });
  await sender.unlockUser(created.userId, HASLO_A);
  const challenge = await recipient.initiateQRLogin();
  await expect(sender.approveQRLogin(challenge.transferToken, HASLO_A)).rejects.toMatchObject({ code: 'QR_BOUND_CODE_REQUIRED' });
  await expect(recipient.pollQRLoginStatus(challenge.transferToken)).resolves.toBeNull();
  const expiredCode = challenge.qrData.replace(String(expiresAt), String(Date.now() - 1000));
  await expect(sender.approveQRLogin(expiredCode, HASLO_A)).rejects.toMatchObject({ code: 'QR_EXPIRED' });
  const confirmedKey = request.ecdhPublicKeyB64u;
  request.ecdhPublicKeyB64u = '';
  await expect(sender.approveQRLogin(challenge.qrData, HASLO_A)).rejects.toMatchObject({ code: 'QR_BINDING_MISMATCH' });
  expect(delivery).toBeUndefined();
  request.ecdhPublicKeyB64u = confirmedKey;
  await expect(sender.approveQRLogin(challenge.qrData, HASLO_A)).resolves.toEqual({ok: true});
  expect(JSON.stringify(calls)).not.toContain(challenge.qrData.split('.').at(-1));
  const result = await recipient.pollQRLoginStatus(challenge.transferToken);
  const other = device();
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
  const vault = device();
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
