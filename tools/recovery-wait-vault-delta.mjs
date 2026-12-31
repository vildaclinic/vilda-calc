import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { applyFreeAfterProVaultDelta, restoreFreeAfterProVaultBaseline } from './free-po-pro-vault-delta.mjs';

// P-ODZYSKIWANIE-Z-OCZEKIWANIEM. Applied after the growth recovery layer and under P-FREE-PO-PRO,
// which this file applies and removes with it: signing in with
// the written V4 code understands the server's waiting time and case number. Reviewed in the readable fragment.
const base = '7f6819623b69b07c019ae551f122fccefbbdbe155143bfd4d71e00985aa4563e';
const integrated = '681493d4e10a05d17ae596d5e90b491b60987d168919b1820626cc61c0a567ec';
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
  ['importSyncCode:SyncEpochImport,', 'importSyncCode:SyncEpochImport,requestRecovery:SyncEpochAsk,recoveryWaits:SyncEpochWaits,recoveryCaseNumber:SyncEpochCaseNumber,'],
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
  return source.includes(marker) ? transform(restoreFreeAfterProVaultBaseline(source), true) : source;
}

export function applyRecoveryWaitVaultDelta(source) {
  return applyFreeAfterProVaultDelta(transform(source, false));
}
