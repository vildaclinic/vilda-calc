import { afterEach, expect, it, vi } from 'vitest';
import { okno, HASLO_A } from './sesja-zapisu-uprzaz.mjs';
import { utworzIndexedDB } from '../support/atrapa-indexeddb.mjs';

afterEach(() => vi.unstubAllGlobals());

it.each(['new','legacy'])('enrolls a %s passkey, recovers the explicitly retained current key, and honors its removal', async mode => {
  const credentialId = 'synthetic-credential', prf = new Uint8Array(32).fill(17);
  let head, envelope, approved = [], devices = new Set(), recoveredCapabilities = [];
  const digest = async text => Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))).toString('hex');
  const recipients = () => approved.map(({deviceHash,recoveryPublicKey}) => ({deviceHash,recoveryPublicKey}));
  const readState = async (slot, cap) => {
    expect(slot).toBe(head.slotId);
    expect(devices.has(await digest(cap))).toBe(true);
    return { ...head, recoveryRecipients:recipients() };
  };
  vi.stubGlobal('fetch', async (url, options) => {
    const path = new URL(url).pathname, body = options.body && JSON.parse(options.body), token = options.headers?.Authorization?.slice(7);
    if (path === '/v1/passkey/challenge') return Response.json({challenge:Buffer.alloc(32).toString('base64url')});
    if (path === '/v1/passkey/' + credentialId + '/unlock') return Response.json(envelope);
    if (!head && options.method === 'PUT') {
      expect(path).toMatch(/^\/v1\/slots\/[a-f0-9]{64}\/passkey\/synthetic-credential$/);
      expect(body.wrapVersion).toBe(2); envelope=body; return Response.json({ok:true});
    }
    const deviceHash = await digest(token);
    if (path === '/v1/slots/' + head.slotId + '/passkey/' + credentialId) {
      expect(devices.has(deviceHash)).toBe(true);
      expect(body.wrapVersion).toBe(4);
      envelope = {slotId:head.slotId,...body}; return Response.json({ok:true});
    }
    const action = path.replace('/v4/slots/' + head.slotId + '/', '');
    if (action === 'grant') {
      expect(devices.has(deviceHash)).toBe(true); expect(body.epoch).toBe(head.epoch);
      approved.push(body); return Response.json(head);
    }
    if (action === 'revoke-recipient') {
      expect(devices.has(deviceHash)).toBe(true); expect(body.credentialTag).toMatch(/^[a-f0-9]{64}$/);
      approved = approved.filter(item => item.credentialTag !== body.credentialTag);
      return Response.json(head);
    }
    expect(['recovery','recover']).toContain(action);
    const passkey = approved.find(item => item.deviceHash === deviceHash);
    if (!passkey) return Response.json({}, {status:401});
    if (action === 'recover') { expect(devices.has(body.deviceHash)).toBe(false); devices.add(body.deviceHash); recoveredCapabilities.push({ deviceHash:body.deviceHash, ephemeral:body.ephemeral }); }
    return Response.json({...head,recoveryCapsule:passkey.recoveryCapsule});
  });

  function machine() {
    const {win} = okno({krypto:false,dodatki:{indexedDB:utworzIndexedDB(),VildaEpochSync:{readState},
      VILDA_SYNC_WORKER_URL:'https://synthetic.example.invalid'}});
    const vault=win.VildaVault, codec=win.VildaCrypto, adapter=vault.createInMemoryAdapter(); vault.setStorageAdapter(adapter);
    vi.spyOn(codec,'isPrfSupported').mockResolvedValue(true);
    vi.spyOn(codec,'getPasskeyAssertionAndPrf').mockImplementation(async () => ({credentialId,prfSecretBytes:prf.slice(),
      clientDataJSONB64u:'synthetic',authenticatorDataB64u:'synthetic',signatureB64u:'synthetic'}));
    return {vault,codec,adapter};
  }
  const owner=machine();
  await owner.vault.createUser(HASLO_A,{label:'Fikcyjne konto',iterations:1000});
  async function rotate(keepPasskeys) {
    const {recoveryCode}=await owner.vault.prepareSyncEpoch(HASLO_A);
    const draft=await owner.vault.beginSyncEpochTransition(HASLO_A,recoveryCode);
    const preserved=await draft.prepareRecipients(keepPasskeys ? recipients() : []);
    const bytes=Uint8Array.of(draft.epoch), hash=await digest('synthetic-'+draft.epoch);
    await draft.stageSubmission({bytes,digest:hash,sequence:draft.epoch,sourceHead:0,sourceEtag:null});
    head={protocol:4,slotId:draft.slotId,epoch:draft.epoch,sequence:draft.epoch,digest:hash};
    approved=preserved.map(item=>({...item,credentialTag:approved.find(prior=>prior.deviceHash===item.deviceHash).credentialTag})); devices=new Set([draft.deviceHash]);
    await draft.commit(head);
    const context=await owner.vault.getEpochSyncContext();
    if (context.retirement) await context.finishRetirement();
    return context;
  }

  const point=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
  const signingKey=Buffer.from(await crypto.subtle.exportKey('raw',point.publicKey)).toString('base64url');
  vi.spyOn(owner.codec,'createRoamingPasskeyAndGetPrfSecret').mockResolvedValue({credentialId,publicKeyRawB64u:signingKey,prfInputB64u:owner.codec.bytesToBase64url(owner.codec.PRF_INPUT)});
  vi.spyOn(owner.codec,'getPasskeyPrfSecret').mockImplementation(async () => ({credentialId,prfSecretBytes:prf.slice()}));
  if (mode === 'new') await rotate(false);
  expect((await owner.vault.registerPasskeyForRoaming('Fikcyjny passkey')).escrowed).toBe(true);
  if (mode === 'legacy') {
    await rotate(false);
    expect((await owner.vault.listPasskeys(owner.vault.getCurrentUser().userId))[0].canEnableRecovery).toBe(true);
    await owner.vault.enablePasskeyEpochRecovery(credentialId);
  }
  expect(approved).toHaveLength(1);
  // A retry after a receipt was lost reuses the already admitted recipient.
  await owner.vault.enablePasskeyEpochRecovery(credentialId);
  expect(approved).toHaveLength(1);
  const retained=await rotate(true);
  expect(retained.epoch).toBe(2);
  const content=new TextEncoder().encode('Fikcyjny zapis kontrolny');
  const box=await owner.codec.encryptBytes(retained.syncEncKey,content);
  const permanent=machine(), temporary=machine();
  const result=await permanent.vault.unlockWithPasskeyAndPersist(HASLO_A);
  expect(result.userId).toBeTruthy();
  await temporary.vault.unlockWithPasskeyEphemeral();
  for (const restored of [permanent,temporary]) {
    const context=await restored.vault.getEpochSyncContext();
    expect(context.epoch).toBe(2);
    expect(await restored.codec.decryptBytes(context.syncEncKey,box.iv,box.data)).toEqual(content);
  }
  expect(new Set(recoveredCapabilities.map(r=>r.deviceHash)).size).toBe(2);
  expect(recoveredCapabilities.map(r=>r.ephemeral)).toEqual([undefined,true]);
  expect(await temporary.adapter.listRegistry()).toEqual([]);
  expect(temporary.vault.isEphemeralMode()).toBe(true);

  await rotate(false);
  const excluded=machine();
  await expect(excluded.vault.unlockWithPasskeyAndPersist(HASLO_A)).rejects.toMatchObject({code:'EPH_RELINK_REQUIRED'});
  expect(await excluded.adapter.listRegistry()).toEqual([]);
  expect(recoveredCapabilities).toHaveLength(2);
  expect((await owner.vault.listPasskeys(owner.vault.getCurrentUser().userId))[0].canEnableRecovery).toBe(true);
  await owner.vault.enablePasskeyEpochRecovery(credentialId);
  await owner.vault.removePasskey(owner.vault.getCurrentUser().userId,credentialId);
  expect(approved).toHaveLength(0);
  await expect(excluded.vault.unlockWithPasskeyEphemeral()).rejects.toMatchObject({code:'EPH_RELINK_REQUIRED'});
  expect(excluded.vault.isEphemeralMode()).toBe(false);
});
