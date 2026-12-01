import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

const USER_PRESENT = 0x01;
const USER_VERIFIED = 0x04;

function assertion({ flags = USER_PRESENT | USER_VERIFIED, authenticatorDataLength = 37, omitAuthenticatorData = false } = {}) {
  const authenticatorData = new Uint8Array(authenticatorDataLength);
  authenticatorData[32] = flags;
  const extensionResults = vi.fn(() => ({
    prf: { results: { first: new Uint8Array(32).fill(7).buffer } },
  }));
  const response = {
    userHandle: new TextEncoder().encode('fictional-user').buffer,
    clientDataJSON: new Uint8Array([4, 5, 6]).buffer,
    signature: new Uint8Array([7, 8, 9]).buffer,
  };
  if (!omitAuthenticatorData) response.authenticatorData = authenticatorData.buffer;
  return {
    credential: {
      rawId: new Uint8Array([1, 2, 3]).buffer,
      response,
      getClientExtensionResults: extensionResults,
    },
    extensionResults,
  };
}

function environment({ supported = true, result = assertion(), failure = null } = {}) {
  const get = vi.fn(async () => {
    if (failure) throw failure;
    return result.credential;
  });
  vi.stubGlobal('navigator', { credentials: { get } });
  vi.stubGlobal('PublicKeyCredential', {
    isConditionalMediationAvailable: vi.fn(async () => supported),
  });
  const browser = {};
  loadBrowserScript('vilda_crypto.js', browser);
  return { crypto: browser.VildaCrypto, get, result };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Passkey assertions require user verification', () => {
  it('requests required verification and returns a verified conditional PRF assertion', async () => {
    const h = environment();
    const received = await h.crypto.getConditionalPasskeyAssertion('example.test');

    expect(h.get).toHaveBeenCalledOnce();
    const request = h.get.mock.calls[0][0];
    expect(request.mediation).toBe('conditional');
    expect(request.publicKey).toMatchObject({
      rpId: 'example.test',
      userVerification: 'required',
      allowCredentials: [],
    });
    expect(request.publicKey.extensions.prf.eval.first).toBe(h.crypto.PRF_INPUT);
    expect(received.credentialId).toBe('AQID');
    expect(Array.from(received.prfSecretBytes)).toEqual(new Array(32).fill(7));
    expect(new TextDecoder().decode(received.userHandleBytes)).toBe('fictional-user');
  });

  it('preserves verified local passkey assertions through the shared policy', async () => {
    const h = environment();
    const received = await h.crypto.getPasskeyPrfSecret(null, 'example.test');

    expect(h.get.mock.calls[0][0].publicKey.userVerification).toBe('required');
    expect(received.credentialId).toBe('AQID');
    expect(Array.from(received.prfSecretBytes)).toEqual(new Array(32).fill(7));
  });

  it('preserves verified remote assertions and their server verification material', async () => {
    const h = environment();
    const received = await h.crypto.getPasskeyAssertionAndPrf(
      null,
      'example.test',
      new Uint8Array(32).fill(9),
    );

    expect(h.get.mock.calls[0][0].publicKey.userVerification).toBe('required');
    expect(received).toMatchObject({
      credentialId: 'AQID',
      clientDataJSONB64u: 'BAUG',
      signatureB64u: 'BwgJ',
    });
    expect(received.authenticatorDataB64u).toBeTruthy();
  });

  it('rejects a user-presence-only assertion before reading its PRF output', async () => {
    const result = assertion({ flags: USER_PRESENT });
    const h = environment({ result });

    await expect(h.crypto.getConditionalPasskeyAssertion('example.test'))
      .rejects.toThrow('authenticator nie potwierdził weryfikacji użytkownika');
    expect(result.extensionResults).not.toHaveBeenCalled();
  });

  it.each([
    ['missing', { omitAuthenticatorData: true }],
    ['truncated', { authenticatorDataLength: 32 }],
  ])('rejects %s authenticator data before exposing PRF material', async (_name, options) => {
    const result = assertion(options);
    const h = environment({ result });

    await expect(h.crypto.getConditionalPasskeyAssertion('example.test'))
      .rejects.toThrow('authenticator nie potwierdził weryfikacji użytkownika');
    expect(result.extensionResults).not.toHaveBeenCalled();
  });

  it('preserves the unsupported conditional-mediation result without prompting', async () => {
    const h = environment({ supported: false });

    await expect(h.crypto.getConditionalPasskeyAssertion('example.test')).resolves.toBeNull();
    expect(h.get).not.toHaveBeenCalled();
  });

  it('preserves cancellation as a null conditional-login result', async () => {
    const cancelled = Object.assign(new Error('fictional cancellation'), { name: 'AbortError' });
    const h = environment({ failure: cancelled });

    await expect(h.crypto.getConditionalPasskeyAssertion('example.test')).resolves.toBeNull();
  });
});
