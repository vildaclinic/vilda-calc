import { expect, it } from 'vitest';
import { okno } from './sesja-zapisu-uprzaz.mjs';
import { utworzIndexedDB } from '../support/atrapa-indexeddb.mjs';

import { SKRYPTY_PUNKTU } from '../support/okno-magazynu.mjs';

function windowFor(db) { return okno({krypto:false,dodatki:{indexedDB:db}}).win; }
const head = (draft, sequence, digest) => ({protocol:4,slotId:draft.slotId,epoch:draft.epoch,sequence,digest:digest.repeat(64)});
const packet = (head, n) => ({bytes:new Uint8Array([n]),sequence:head.sequence,digest:head.digest,sourceEtag:'none',sourceHead:0});

it('preserves local data keys across an independent mobile recovery, and changes both content and individual authorization at revocation',async()=>{
  const db=utworzIndexedDB(), win=windowFor(db), crypto=win.VildaCrypto, service=win.VildaSyncEpoch;
  const dek=crypto.generateMasterKeyBytes(), sis=crypto.generateMasterKeyBytes(), source=(await crypto.deriveSyncIdentity(sis)).slotId;
  const account={userId:'fictional-user',slotId:source,masterKey:await crypto.importMasterKeyFromBytes(dek),dek,sis,assertCurrent(){}};
  const first=await service.prepare(account);
  expect(first.slotId).not.toBe(source);
  expect((await service.prepare(account)).recoveryCode).toBe(first.recoveryCode);
  await expect(service.begin(account,'incorrect')).rejects.toMatchObject({code:'SYNC_RECOVERY_CONFIRM'});
  await service.begin(account,first.recoveryCode);
  const a=head(first,1,'a');
  const staged=await service.submission(account,first.operationId,packet(a,12));
  expect(await service.submission(account,first.operationId,packet(head(first,2,'b'),33))).toEqual(staged);
  await service.commit(account,first.operationId,a,staged);
  expect(await service.submission(account,first.operationId)).toBeNull();
  const reopened=windowFor(db).VildaSyncEpoch;
  const b=head(first,2,'b');
  await reopened.checkpoint(account,1,b,false);
  await expect(reopened.checkpoint(account,1,a,true)).rejects.toMatchObject({code:'SYNC_EPOCH_ROLLBACK',reason:'older'});
  await expect(reopened.checkpoint(account,1,head(first,2,'c'),false)).rejects.toMatchObject({code:'SYNC_EPOCH_ROLLBACK',reason:'mismatch'});
  await reopened.checkpoint(account,1,b,true);
  expect((await reopened.read(account)).active.applied.digest).toBe(b.digest);
  await reopened.retirement(account,first,null);
  const second=await reopened.prepare(account);
  expect(second.slotId).toBe(first.slotId);
  expect(second.epoch).toBe(2);
  expect(second.deviceCapability).not.toBe(first.deviceCapability);
  expect(second.epochKey).not.toBe(first.epochKey);
  expect(second.recoveryHash).not.toBe(first.recoveryHash);
  const recovered=await reopened.decodeRecovery(second.recoveryCode,head(second,3,'d'),second.recoveryCapsule);
  expect(recovered.dek).toEqual(dek);
  expect(recovered.sis).toEqual(sis);
  expect(crypto.bytesToBase64url(recovered.epochKey)).toBe(second.epochKey);
  await expect(reopened.decodeRecovery(first.recoveryCode,head(second,3,'d'),second.recoveryCapsule)).rejects.toThrow();
  await expect(reopened.decodeRecovery(second.recoveryCode,head(first,3,'d'),second.recoveryCapsule)).rejects.toThrow();
  const foreign={...account,userId:'fictional-secondary'};
  expect(await reopened.read(foreign)).toEqual({});
  const secondary=await reopened.prepare(foreign);
  await reopened.begin(foreign,secondary.recoveryCode);
  await reopened.submission(foreign,secondary.operationId,packet(head(secondary,1,'c'),44));
  await reopened.forgetUser(foreign.userId);
  expect(await reopened.read(foreign)).toEqual({});
  expect(await reopened.submission(foreign,secondary.operationId)).toBeNull();
  expect((await reopened.read(account)).active.deviceHash).toBe(first.deviceHash);
});

it('does not migrate the in-memory draft or checkpoint of a second profile during a concurrent compare-and-swap',async()=>{
  const db=utworzIndexedDB(), first=windowFor(db),second=windowFor(db),crypto=first.VildaCrypto;
  const dek=crypto.generateMasterKeyBytes(),sis=crypto.generateMasterKeyBytes();
  const account={userId:'fictional-primary',slotId:(await crypto.deriveSyncIdentity(sis)).slotId,masterKey:await crypto.importMasterKeyFromBytes(dek),dek,sis,assertCurrent(){}};
  const [a,b]=await Promise.all([first.VildaSyncEpoch.prepare(account),second.VildaSyncEpoch.prepare(account)]);
  expect(a.operationId).toBe(b.operationId);
  expect(a.recoveryCode).toBe(b.recoveryCode);
  await first.VildaSyncEpoch.begin(account,a.recoveryCode);
  const staged=await first.VildaSyncEpoch.submission(account,a.operationId,packet(head(a,1,'a'),21));
  await expect(first.VildaSyncEpoch.commit(account,a.operationId,head(a,1,'b'),staged)).rejects.toMatchObject({code:'SYNC_EPOCH_SUBMISSION_MISMATCH'});
  await second.VildaSyncEpoch.commit(account,a.operationId,head(a,2,'b'),staged);
  expect((await first.VildaSyncEpoch.read(account)).active).toMatchObject({floor:{sequence:2,digest:'b'.repeat(64)},applied:null});

});

it('rediscovers the individual grant after losing the marker and retains a relink hint only for the rejected device',async()=>{
  const win=windowFor(utworzIndexedDB()), vault=win.VildaVault;
  vault.setStorageAdapter(vault.createInMemoryAdapter());
  const password='Fikcyjna#Tozsamosc2026', {userId}=await vault.createUser(password,{label:'Użytkownik fikcyjny',iterations:1000});
  await vault.unlockUser(userId,password);
  const marker='vilda-sync-v4:'+userId;
  const {recoveryCode}=await vault.prepareSyncEpoch(password);
  expect(await vault.markSyncRelinkRequired(userId,'legacy')).toBe(true);
  expect(await vault.markSyncRelinkRequired(userId,'legacy')).toBe(false);
  await expect(vault.prepareSyncEpoch(password)).rejects.toMatchObject({code:'SYNC_EPOCH_REPAIR_REQUIRED'});
  await expect(vault.beginSyncEpochTransition(password,recoveryCode)).rejects.toMatchObject({code:'SYNC_EPOCH_REPAIR_REQUIRED'});
  // Simulate fresh independent confirmation of the original device before normal setup.
  win.localStorage.removeItem('vilda-sync-v4-relink:'+userId);
  const draft=await vault.beginSyncEpochTransition(password,recoveryCode);
  const receipt=head(draft,1,'a');
  await draft.stageSubmission(packet(receipt,43));
  await draft.commit(receipt);
  expect(await vault.getSyncEpochStatus()).toMatchObject({deviceTag:draft.deviceHash,relinkRequired:false});
  expect(await vault.markSyncRelinkRequired(userId,'legacy')).toBe(false);
  expect(await vault.markSyncRelinkRequired(userId,draft.deviceHash)).toBe(true);
  win.localStorage.removeItem(marker); vault.lock(); await vault.unlockUser(userId,password);
  expect(vault.epochSyncRequired()).toBe(true);
  expect(await vault.getSyncEpochStatus()).toMatchObject({active:true,deviceTag:draft.deviceHash,relinkRequired:true});
  win.VildaEpochSync={readState:async()=>receipt};
  const ctx=await vault.getEpochSyncContext();
  expect(ctx.slotId).toBe(draft.slotId);
  expect((await vault.getSyncEpochStatus()).relinkRequired).toBe(false);
  await ctx.markErased();
  expect(await vault.getSyncEpochStatus()).toMatchObject({active:false,erased:true});
  expect(vault.epochSyncRequired()).toBe(true);
  const replacement=await vault.prepareSyncEpoch(password);
  expect((await vault.beginSyncEpochTransition(password,replacement.recoveryCode)).sourceRetired).toBe(true);
});

it('finishes only a change that has started and never prepares another code for it',async()=>{
  const win=windowFor(utworzIndexedDB()), vault=win.VildaVault;
  vault.setStorageAdapter(vault.createInMemoryAdapter());
  const password='Fikcyjna#Tozsamosc2026', {userId}=await vault.createUser(password,{label:'Użytkownik fikcyjny',iterations:1000});
  await vault.unlockUser(userId,password);
  const {recoveryCode}=await vault.prepareSyncEpoch(password);
  await expect(vault.prepareSyncEpoch(password,true)).rejects.toMatchObject({code:'SYNC_EPOCH_SETTLED'});
  const draft=await vault.beginSyncEpochTransition(password,recoveryCode,true);
  expect(await vault.prepareSyncEpoch(password,true)).toEqual({recoveryCode});
  expect(await vault.getSyncEpochStatus()).toMatchObject({started:true,codeKnown:false,codeTag:null,startedCode:draft.recoveryHash});
  expect((await vault.beginSyncEpochTransition(password,recoveryCode)).keepRecoveryPasskeys).toBe(true);
  const receipt=head(draft,1,'a');
  await draft.stageSubmission(packet(receipt,43));
  await draft.commit(receipt);
  await expect(vault.prepareSyncEpoch(password,true)).rejects.toMatchObject({code:'SYNC_EPOCH_SETTLED'});
  expect(await vault.getSyncEpochStatus()).toMatchObject({started:false,pending:false,codeTag:draft.recoveryHash,startedCode:null});
  expect(await vault.checkRecoveryCode(recoveryCode)).toBe(true);
  expect(await vault.checkRecoveryCode(recoveryCode.slice(0,-3)+'AAA')).toBe(false);
});

it('requires valid removal authorization before purging device grants, and can retry a blocked purge while the account still exists',async()=>{
  const {win}=okno({krypto:false,skrypty:SKRYPTY_PUNKTU,dodatki:{indexedDB:utworzIndexedDB()}});
  const vault=win.VildaVault, storage=vault.createInMemoryAdapter(), epoch=win.VildaSyncEpoch;
  vault.setStorageAdapter(storage);
  const password='Fikcyjna#Tozsamosc2026', {userId}=await vault.createUser(password,{label:'Konto do usunięcia',iterations:1000});
  await vault.unlockUser(userId,password);
  await vault.prepareSyncEpoch(password);
  vault.lock();
  let attempts=0;
  win.VildaSyncEpoch={...epoch,async forgetUser(){attempts++;throw new Error('test: zapis zablokowany');}};
  await expect(vault.removeUser(userId,'inne-nieprawidlowe')).rejects.toMatchObject({code:'ACCOUNT_PASSWORD_INVALID'});
  expect(attempts).toBe(0);
  await expect(vault.removeUser(userId,password)).rejects.toThrow('test: zapis zablokowany');
  expect(attempts).toBe(1);
  expect(await storage.getUserMeta(userId)).toBeTruthy();
  expect(await storage.getRegistryEntry(userId)).toBeTruthy();
  win.VildaSyncEpoch=undefined;
  await expect(vault.removeUser(userId,password)).rejects.toMatchObject({code:'SYNC_EPOCH_STORAGE'});
  expect(await storage.getUserMeta(userId)).toBeTruthy();
  expect(await storage.getRegistryEntry(userId)).toBeTruthy();
  win.VildaSyncEpoch=epoch;
  await expect(vault.removeUser(userId,password)).resolves.toBe(true);
  expect(await storage.getRegistryEntry(userId)).toBeFalsy();
  expect(await storage.getUserMeta(userId)).toBeFalsy();
  expect(win.localStorage.getItem('vilda-sync-v4:'+userId)).toBeNull();
});
