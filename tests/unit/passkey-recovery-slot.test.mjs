import { afterEach, expect, it, vi } from 'vitest';
import { okno, HASLO_A } from './sesja-zapisu-uprzaz.mjs';

afterEach(() => vi.unstubAllGlobals());

async function recovery(registerSlot, responseStatus = 200, headPatch = {}) {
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
  vi.stubGlobal('fetch', async (url, options) => {
    const { pathname, host, searchParams } = new URL(url);
    expect(host).toBe('passkey.example.invalid');
    if (pathname === '/v1/passkey/challenge') return Response.json({ challenge: codec.bytesToBase64url(new Uint8Array(32)) });
    if (pathname === '/v4/slots/' + identity.slotId + '/state') {
      expect(options.headers.Authorization).toBe('Bearer ' + identity.authToken);
      expect(options.cache).toBe('no-store');
      const challenge = searchParams.get('challenge');
      expect(challenge).toMatch(/^[a-f0-9]{64}$/);
      return Response.json({ protocol:4, slotId:identity.slotId, epoch:0, sequence:0, digest:null,
        legacyEtag:'none', challenge, ...headPatch });
    }
    expect(pathname).toBe('/v1/passkey/fictional-id/unlock');
    if (responseStatus !== 200) return Response.json({ error: { code: 'recovery_relink_required' } }, { status: responseStatus });
    return Response.json(envelope);
  });
  return { vault, adapter, identity };
}

it('recovers a legacy passkey whose slot is still current', async () => {
  const { vault, identity } = await recovery('matching');
  await vault.unlockWithPasskeyAndPersist(HASLO_A);
  expect((await vault.getSyncMaterial()).slotId).toBe(identity.slotId);
});

it.each([
  ['different', 200, {}], ['omitted', 200, {}], ['matching', 409, {}],
  ['matching', 200, {epoch:2}], ['matching', 200, {challenge:'expired'}],
  ['matching', 200, {slotId:'unrelated'}], ['matching', 200, {digest:'invalid'}],
])('requires a current recovery identity before either mode changes local data (%s, HTTP %i, %o)', async (slot, status, patch) => {
  const { vault, adapter } = await recovery(slot, status, patch);
  await expect(vault.unlockWithPasskeyAndPersist(HASLO_A)).rejects.toMatchObject({ code: 'EPH_RELINK_REQUIRED' });
  expect(await adapter.listRegistry()).toEqual([]);
  await expect(vault.unlockWithPasskeyEphemeral()).rejects.toMatchObject({ code: 'EPH_RELINK_REQUIRED' });
  expect(vault.isEphemeralMode()).toBe(false);
  expect(vault.isUnlocked()).toBe(false);
});
