import { afterEach, expect, it, vi } from 'vitest';
import { okno, HASLO_A, HASLO_B, SKRYPTY_SEJFU } from './sesja-zapisu-uprzaz.mjs';
import { utworzIndexedDB } from '../support/atrapa-indexeddb.mjs';

afterEach(() => vi.unstubAllGlobals());

it.each(['new','legacy'])('recovers a %s passkey, keeps the device password until a global change, and honors revocation', async mode => {
  const credentialId = 'synthetic-credential', prf = new Uint8Array(32).fill(17);
  let head, blob, envelope, approved = [], devices = new Set(), recoveredCapabilities = [];
  let probe = null;
  const digest = async text => Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))).toString('hex');
  const recipients = () => approved.map(({deviceHash,recoveryPublicKey}) => ({deviceHash,recoveryPublicKey}));
  vi.stubGlobal('fetch', async (url, options) => {
    const {pathname:path,searchParams} = new URL(url);
    const body = typeof options.body === 'string' && JSON.parse(options.body), token = options.headers?.Authorization?.slice(7);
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
    if (action === 'state' || action === 'blob' || action === 'commit') {
      expect(devices.has(deviceHash)).toBe(true);
      if (action === 'state') {
        const challenge = searchParams.get('challenge');
        const current = {...head,challenge,recoveryRecipients:recipients()};
        if (probe && probe.deviceHash === deviceHash) {
          expect(challenge).toMatch(/^[a-f0-9]{64}$/);
          Object.assign(current,probe.change(probe.admitted,challenge));
          probe.served = true;
        }
        return Response.json(current);
      }
      expect(searchParams.get('epoch')).toBe(String(head.epoch));
      if (action === 'blob') {
        expect(searchParams.get('sequence')).toBe(String(head.sequence));
        expect(searchParams.get('digest')).toBe(head.digest);
        return new Response(blob);
      }
      expect(searchParams.get('previous')).toBe(head.digest);
      expect(Number(searchParams.get('sequence'))).toBe(head.sequence + 1);
      const hash = Buffer.from(await crypto.subtle.digest('SHA-256',options.body)).toString('hex');
      expect(searchParams.get('digest')).toBe(hash);
      blob = options.body;
      head = {...head,sequence:head.sequence + 1,digest:hash};
      return Response.json(head);
    }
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
    if (action === 'recover') {
      expect(devices.has(body.deviceHash)).toBe(false);
      devices.add(body.deviceHash);
      if (probe) Object.assign(probe,{deviceHash:body.deviceHash,admitted:{...head}});
      recoveredCapabilities.push({deviceHash:body.deviceHash,ephemeral:body.ephemeral});
    }
    return Response.json({...head,recoveryCapsule:passkey.recoveryCapsule});
  });

  function machine() {
    const {win} = okno({krypto:false,skrypty:[...SKRYPTY_SEJFU,'vilda_sync.js'],dodatki:{indexedDB:utworzIndexedDB(),
      VILDA_SYNC_WORKER_URL:'https://synthetic.example.invalid'}});
    const vault=win.VildaVault, codec=win.VildaCrypto, adapter=vault.createInMemoryAdapter(); vault.setStorageAdapter(adapter);
    codec.KDF_ITERATIONS = 1000; // Match the synthetic owner's password cost on every newly enrolled device.
    vi.spyOn(codec,'isPrfSupported').mockResolvedValue(true);
    vi.spyOn(codec,'getPasskeyAssertionAndPrf').mockImplementation(async () => ({credentialId,prfSecretBytes:prf.slice(),
      clientDataJSONB64u:'synthetic',authenticatorDataB64u:'synthetic',signatureB64u:'synthetic'}));
    return {vault,codec,adapter,sync:win.VildaSync,epoch:win.VildaEpochSync};
  }
  const owner=machine();
  await owner.vault.createUser(HASLO_A,{label:'Fikcyjne konto',iterations:1000});
  async function rotate(keepPasskeys,password=HASLO_A) {
    const {recoveryCode}=await owner.vault.prepareSyncEpoch(password);
    const draft=await owner.vault.beginSyncEpochTransition(password,recoveryCode);
    const preserved=await draft.prepareRecipients(keepPasskeys ? recipients() : []);
    const sequence=(head?.sequence || 0) + 1;
    const snapshot=await owner.epoch.seal(draft.slotId,draft.epoch,sequence,draft.syncEncKey,await owner.vault.exportSyncPayload());
    await draft.stageSubmission({...snapshot,sequence,sourceHead:0,sourceEtag:null});
    blob=snapshot.bytes;
    head={protocol:4,slotId:draft.slotId,epoch:draft.epoch,sequence,digest:snapshot.digest};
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
  const result=await permanent.vault.unlockWithPasskeyAndPersist(HASLO_B);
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

  expect((await permanent.sync.syncPull()).action).toBe('merged');
  permanent.vault.lock();
  await expect(permanent.vault.unlockUser(result.userId,HASLO_B)).resolves.toBeTruthy();

  const nextPassword='Nowe#Globalne!Fikcyjne2026';
  await owner.vault.changePassword(HASLO_A,nextPassword);
  expect((await owner.sync.syncPush()).action).toBe('uploaded');
  expect((await permanent.sync.syncPull()).mergeResult.credentialUpdated).toBe(true);
  permanent.vault.lock();
  await expect(permanent.vault.unlockUser(result.userId,HASLO_B)).rejects.toThrow();
  await expect(permanent.vault.unlockUser(result.userId,nextPassword)).resolves.toBeTruthy();

  await rotate(false,nextPassword);
  const excluded=machine();
  await expect(excluded.vault.unlockWithPasskeyAndPersist(HASLO_A)).rejects.toMatchObject({code:'EPH_RELINK_REQUIRED'});
  expect(await excluded.adapter.listRegistry()).toEqual([]);
  expect(recoveredCapabilities).toHaveLength(2);
  expect((await owner.vault.listPasskeys(owner.vault.getCurrentUser().userId))[0].canEnableRecovery).toBe(true);
  await owner.vault.enablePasskeyEpochRecovery(credentialId);
  const otherHash = hash => (hash[0] === '0' ? '1' : '0') + hash.slice(1);
  // Another device may commit between /recover and /state. Only equal sequences require equal digests.
  const cases = {
    'challenge from another request': (_admitted,challenge) => ({challenge:otherHash(challenge)}),
    'sequence before admission': admitted => ({sequence:admitted.sequence-1}),
    'different digest at the admitted sequence': admitted => ({sequence:admitted.sequence,digest:otherHash(admitted.digest)}),
  };
  for (const [label,change] of Object.entries(cases)) {
    probe={change};
    const rejected=machine();
    const admissionCount = recoveredCapabilities.length;
    const outcome = await rejected.vault.unlockWithPasskeyAndPersist(HASLO_A).then(result => ({result}),error => ({error}));
    expect(recoveredCapabilities,label).toHaveLength(admissionCount+1);
    expect(probe.served,label).toBe(true);
    expect(outcome.error,label).toMatchObject({code:'EPH_RELINK_REQUIRED'});
    expect(rejected.vault.isUnlocked()).toBe(false);
    expect(await rejected.adapter.listRegistry()).toEqual([]);
  }
  probe=null;
  await owner.vault.removePasskey(owner.vault.getCurrentUser().userId,credentialId);
  expect(approved).toHaveLength(0);
  await expect(excluded.vault.unlockWithPasskeyEphemeral()).rejects.toMatchObject({code:'EPH_RELINK_REQUIRED'});
  expect(excluded.vault.isEphemeralMode()).toBe(false);
});
