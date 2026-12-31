import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

// P-ODZYSKIWANIE-Z-OCZEKIWANIEM. The outermost public vault layer, applied after the growth recovery layer: signing in with
// the written V4 code understands the server's waiting time and case number. Reviewed in the readable fragment.
const base = '7f6819623b69b07c019ae551f122fccefbbdbe155143bfd4d71e00985aa4563e';
const integrated = '0286308d563b68d05324c622b30fd7905506df6d5f9dc30d67e63fba77c77a76';
const hash = source => createHash('sha256').update(source).digest('hex');
const fragment = readFileSync(new URL('./recovery-wait-vault.fragment.txt', import.meta.url), 'utf8');
const marker = 'function SyncEpochCase(';
const request = 'async function SyncEpochRequest(slotId,path,capability,body,assertCurrent';
const edits = [
  [request + ') {', fragment + request + ',proof) {'],
  ["Authorization:'Bearer '+capability},body:JSON.stringify(body)});\n  assertCurrent();\n  if([401,403,404,410]",
    "Authorization:'Bearer '+capability,...proof},body:JSON.stringify(body)});\n  assertCurrent();\n  if(proof) await SyncEpochRefusal(response,!!proof['X-Recovery-Case'],assertCurrent);\n  if([401,403,404,410]"],
  [`attempt=await service.recoveryAttempt(code);
  const {slotId,capability,deviceCapability}=attempt, deviceHash=await service.digest(deviceCapability); assertCurrent();
  const receipt=await SyncEpochRequest(slotId,'recovery',capability,undefined,assertCurrent);
`, `number=options?.recoveryCase && SyncEpochCaseNumber(options.recoveryCase);
  if(options?.recoveryCase && !number) SyncEpochFail('SYNC_RECOVERY_CASE_INVALID','Numer zgłoszenia ma 24 znaki. Sprawdź, czy jest wpisany w całości.');
  // One number admits one device, so with a number its credential has to outlive a lost answer and a closed tab.
  let attempt=await service.recoveryAttempt(code,{lasting:!!number});
  const {slotId,capability}=attempt, proof=number ? {'X-Recovery-Case':number} : {};
  let deviceCapability=attempt.deviceCapability, deviceHash=await service.digest(deviceCapability); assertCurrent();
  const receipt=await SyncEpochRequest(slotId,'recovery',capability,undefined,assertCurrent,number ? {...proof,'X-Recovery-Device':deviceHash} : proof);
`],
  [`    await SyncEpochRequest(slotId,'recover',capability,{deviceHash},assertCurrent);
`, `    if(number) { deviceCapability=await attempt.keep(); deviceHash=await service.digest(deviceCapability); assertCurrent(); }
    try { await SyncEpochRequest(slotId,'recover',capability,{deviceHash},assertCurrent,proof); }
    catch(error) {
      // This credential was removed from the account in the meantime. The number is free again, so it takes a new one.
      if(!number || error.code!=='SYNC_RECOVERY_DEVICE_REFUSED') throw error;
      attempt=await service.recoveryAttempt(code,{lasting:true,renew:true}); deviceCapability=await attempt.keep();
      deviceHash=await service.digest(deviceCapability); assertCurrent();
      await SyncEpochRequest(slotId,'recover',capability,{deviceHash},assertCurrent,proof);
    }
`],
  // P-OSTRZEZENIE-KODU: a device admitted by the written code may not add devices or change the code yet. Said before
  // anything is prepared: a new code that will not work must not be shown.
  ['&& !localStatus.started) await SyncEpochContext(); account.assertCurrent();', '&& !localStatus.started) SyncEpochFullDevice(await SyncEpochContext()); account.assertCurrent();'],
  ["  if(!ctx) return null;\n  const account=await SyncEpochAccount(), state=await v.VildaSyncEpoch.read(account);", "  if(!ctx) return null;\n  SyncEpochFullDevice(ctx);\n  const account=await SyncEpochAccount(), state=await v.VildaSyncEpoch.read(account);"],
  // P-PONOWNE-POLACZENIE: a device linked again in a later epoch may still have to close the old line.
  ['grant.slotId!==account.slotId && grant.epoch===1', 'grant.slotId!==account.slotId'],
  // P-PONOWNE-POLACZENIE: the QR request of a device that lost its link is made with the account open.
  ["(options && typeof options.ephemeral === 'boolean')", "(options && (typeof options.ephemeral === 'boolean' || options.relink === true))"],
  ["  QrContinuityRequire(!T(), 'QR_VAULT_UNLOCKED', 'Wyloguj się przed zalogowaniem przez QR.');\n  if (!QrPairingListening",
    "  const relink = options?.relink === true;\n  if (relink) await QrRelinkNeeded();\n  else QrContinuityRequire(!T(), 'QR_VAULT_UNLOCKED', 'Wyloguj się przed zalogowaniem przez QR.');\n  if (!QrPairingListening"],
  ['const ephemeral=options?.ephemeral===true;', 'const ephemeral=relink ? !!yt : options?.ephemeral===true;'],
  ['privateKey: pair.privateKey, assertCurrent, timer };', 'privateKey: pair.privateKey, assertCurrent, timer, relink };'],
  ['completeQRLogin:QrContinuityComplete,', 'completeQRLogin:QrContinuityComplete,relinkQRLogin:QrContinuityRelink,'],
  ['importSyncCode:SyncEpochImport,', 'importSyncCode:SyncEpochImport,requestRecovery:SyncEpochAsk,recoveryWaits:SyncEpochWaits,recoveryCaseNumber:SyncEpochCaseNumber,checkRecoveryCode:SyncEpochCheckCode,'],
  // Changing the code: a refused change goes back to the ordinary synchronization, an interrupted one keeps the doctor's choice.
  ['async function SyncEpochBegin(password,code) {', 'async function SyncEpochBegin(password,code,keep) {'],
  ['const state=await service.begin(account,code), draft=state.draft;', 'const state=await service.begin(account,code,keep), draft=state.draft;'],
  ['    operationId:draft.operationId,syncEncKey,', '    operationId:draft.operationId,keepRecoveryPasskeys:draft.keepRecoveryPasskeys===true,syncEncKey,'],
  ['    async retryRotation() {', '    // `unsent`: nothing has left this device, so there is nothing to ask the server about.\n    async retryRotation(unsent) {'],
  ['      const current=await v.VildaEpochSync.readState(state.active.slotId,', '      const current=unsent ? state.active : await v.VildaEpochSync.readState(state.active.slotId,'],
  ['started:!!state.draft?.started,retirementPending:!!state.active?.retirement};', 'started:!!state.draft?.started,retirementPending:!!state.active?.retirement,codeKnown:!!state.active?.recoveryHash,codeTag:state.active?.recoveryHash || null,startedCode:state.draft?.started ? state.draft.recoveryHash : null};'],
  // `resume`: finishing an interrupted change must never make another code, even when that change has just been settled.
  ['async function SyncEpochPrepare(password) {', 'async function SyncEpochPrepare(password,resume) {'],
  ["  const localStatus=await SyncEpochStatus(); account.assertCurrent();\n", "  if(resume) {\n    const {draft}=await v.VildaSyncEpoch.read(account); account.assertCurrent();\n    if(!draft?.started) SyncEpochFail('SYNC_EPOCH_SETTLED','Ta zmiana kodu nie czeka już na dokończenie.');\n    return {recoveryCode:draft.recoveryCode};\n  }\n  const localStatus=await SyncEpochStatus(); account.assertCurrent();\n"],
];

function transform(source, reverse) {
  if (hash(source) !== (reverse ? integrated : base)) throw new Error('Unexpected recovery wait vault input ' + hash(source));
  for (const [before, after] of reverse ? edits.slice().reverse() : edits) {
    const from = reverse ? after : before, to = reverse ? before : after;
    if (source.split(from).length !== 2) throw new Error('Unexpected recovery wait vault hook ' + from.slice(0, 80));
    source = source.replace(from, () => to);
  }
  if (hash(source) !== (reverse ? base : integrated)) throw new Error('Unexpected recovery wait vault output ' + hash(source));
  return source;
}

export function restoreRecoveryWaitVaultBaseline(source) {
  return source.includes(marker) ? transform(source, true) : source;
}

export function applyRecoveryWaitVaultDelta(source) {
  return transform(source, false);
}
