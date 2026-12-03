import { afterEach, expect, it, vi } from 'vitest';
import { okno, HASLO_A } from './sesja-zapisu-uprzaz.mjs';

afterEach(() => vi.unstubAllGlobals());

async function recovery(registerSlot, responseStatus = 200) {
  const { win } = okno({ krypto: false, dodatki: { VILDA_SYNC_WORKER_URL: 'https://passkey.example.invalid' } });
  const vault = win.VildaVault, codec = win.VildaCrypto, adapter = vault.createInMemoryAdapter();
  vault.setStorageAdapter(adapter);
  const prf = new Uint8Array(32).fill(17), master = codec.generateMasterKeyBytes();
  const key = await codec.deriveKeyFromPrfSecret(prf), cipher = await codec.encryptBytes(key, master);
  const identity = await codec.deriveSyncIdentity(master);
  const envelope = { wrapVersion: 2, encryptedMasterByPasskey: { iv: codec.bytesToBase64url(cipher.iv), data: codec.bytesToBase64url(cipher.data) } };
  if (registerSlot === 'matching') envelope.slotId = identity.slotId;
  if (registerSlot === 'different') envelope.slotId = (await codec.deriveSyncIdentity(codec.generateMasterKeyBytes())).slotId;
  vi.spyOn(codec, 'isPrfSupported').mockResolvedValue(true);
  vi.spyOn(codec, 'getPasskeyAssertionAndPrf').mockResolvedValue({ credentialId: 'fictional-id', prfSecretBytes: prf,
    clientDataJSONB64u: 'example', authenticatorDataB64u: 'example', signatureB64u: 'example' });
  vi.stubGlobal('fetch', async url => {
    const { pathname, host } = new URL(url);
    expect(host).toBe('passkey.example.invalid');
    if (pathname === '/v1/passkey/challenge') return Response.json({ challenge: codec.bytesToBase64url(new Uint8Array(32)) });
    expect(pathname).toBe('/v1/passkey/fictional-id/unlock');
    if (responseStatus !== 200) return Response.json({ error: { code: 'recovery_relink_required' } }, { status: responseStatus });
    return Response.json(envelope);
  });
  return { vault, adapter, identity };
}

it.each(['matching', 'omitted'])('accepts a matching recovery identity and supports the legacy server (%s)', async mode => {
  const { vault, identity } = await recovery(mode);
  await vault.unlockWithPasskeyAndPersist(HASLO_A);
  expect((await vault.getSyncMaterial()).slotId).toBe(identity.slotId);
});

it.each([['different', 200], ['matching', 409]])('asks for a trusted device before either recovery mode changes local data (%s, HTTP %i)', async (slot, status) => {
  const { vault, adapter } = await recovery(slot, status);
  await expect(vault.unlockWithPasskeyAndPersist(HASLO_A)).rejects.toMatchObject({ code: 'EPH_RELINK_REQUIRED' });
  expect(await adapter.listRegistry()).toEqual([]);
  await expect(vault.unlockWithPasskeyEphemeral()).rejects.toMatchObject({ code: 'EPH_RELINK_REQUIRED' });
  expect(vault.isEphemeralMode()).toBe(false);
  expect(vault.isUnlocked()).toBe(false);
});
