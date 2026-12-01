import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

const cryptoSource = readFileSync(new URL('../../vilda_crypto.js', import.meta.url), 'utf8');

function credentialWithFlags(flags, { authenticatorDataLength = 37 } = {}) {
  const authenticatorData = new Uint8Array(authenticatorDataLength);
  if (authenticatorDataLength > 32) authenticatorData[32] = flags;
  const extensionResults = vi.fn(() => ({
    prf: { results: { first: new Uint8Array(32).fill(7).buffer } },
  }));
  return {
    credential: {
      rawId: new Uint8Array([1, 2, 3]).buffer,
      response: {
        authenticatorData: authenticatorData.buffer,
        userHandle: new TextEncoder().encode('fictional-user').buffer,
        clientDataJSON: new Uint8Array([4, 5]).buffer,
        signature: new Uint8Array([6, 7]).buffer,
      },
      getClientExtensionResults: extensionResults,
    },
    extensionResults,
  };
}

function loadCrypto(credential) {
  const requests = [];
  const navigator = {
    credentials: {
      async get(options) {
        requests.push(options);
        return credential;
      },
    },
  };
  const PublicKeyCredential = {
    isConditionalMediationAvailable: async () => true,
  };
  const win = {
    crypto: globalThis.crypto,
    TextEncoder,
    TextDecoder,
    btoa: globalThis.btoa,
    atob: globalThis.atob,
  };
  win.window = win;
  new Function('window', 'globalThis', 'navigator', 'PublicKeyCredential', cryptoSource)(
    win,
    win,
    navigator,
    PublicKeyCredential,
  );
  return { api: win.VildaCrypto, requests };
}

describe('passkey assertions require verified users', () => {
  it('rejects conditional PRF output when authenticator data lacks the UV flag', async () => {
    const { credential, extensionResults } = credentialWithFlags(0x01);
    const { api, requests } = loadCrypto(credential);

    await expect(api.getConditionalPasskeyAssertion('example.test'))
      .rejects.toThrow('passkey assertion did not verify the user');

    expect(requests[0]).toMatchObject({
      mediation: 'conditional',
      publicKey: { userVerification: 'required', allowCredentials: [] },
    });
    expect(extensionResults).not.toHaveBeenCalled();
  });

  it('rejects malformed authenticator data before releasing conditional PRF output', async () => {
    const { credential, extensionResults } = credentialWithFlags(0x05, { authenticatorDataLength: 32 });
    const { api } = loadCrypto(credential);

    await expect(api.getConditionalPasskeyAssertion('example.test'))
      .rejects.toThrow('passkey assertion did not verify the user');
    expect(extensionResults).not.toHaveBeenCalled();
  });

  it('preserves conditional unlock data after a valid UV assertion', async () => {
    const { credential } = credentialWithFlags(0x05);
    const { api } = loadCrypto(credential);

    const result = await api.getConditionalPasskeyAssertion('example.test');

    expect(result.credentialId).toBe('AQID');
    expect(new TextDecoder().decode(result.userHandleBytes)).toBe('fictional-user');
    expect(Array.from(result.prfSecretBytes)).toEqual(new Array(32).fill(7));
  });

  it('preserves ordinary passkey PRF login after a valid UV assertion', async () => {
    const { credential } = credentialWithFlags(0x05);
    const { api, requests } = loadCrypto(credential);

    const result = await api.getPasskeyPrfSecret('AQID', 'example.test');

    expect(requests[0].publicKey.userVerification).toBe('required');
    expect(result.credentialId).toBe('AQID');
    expect(Array.from(result.prfSecretBytes)).toEqual(new Array(32).fill(7));
  });

  it('preserves remote passkey assertion data after a valid UV assertion', async () => {
    const { credential } = credentialWithFlags(0x05);
    const { api, requests } = loadCrypto(credential);

    const result = await api.getPasskeyAssertionAndPrf(
      'AQID',
      'example.test',
      new Uint8Array(32).fill(9),
    );

    expect(requests[0].publicKey.userVerification).toBe('required');
    expect(result).toMatchObject({
      credentialId: 'AQID',
      clientDataJSONB64u: 'BAU',
      authenticatorDataB64u: expect.any(String),
      signatureB64u: 'Bgc',
    });
    expect(Array.from(result.prfSecretBytes)).toEqual(new Array(32).fill(7));
  });
});
