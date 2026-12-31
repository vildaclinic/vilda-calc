import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

// P-ODZYSKIWANIE-Z-OCZEKIWANIEM. The outermost public vault layer, applied after the growth recovery layer: signing in with
// the written V4 code understands the server's waiting time and case number. Reviewed in the readable fragment.
const base = '7f6819623b69b07c019ae551f122fccefbbdbe155143bfd4d71e00985aa4563e';
const integrated = 'b1a882616522cd04c48fedcaa528530a29b634b2d70c89e1b8812e29f63d3905';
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
  // P-STARSZE-WERSJE: a version written again without any change of its content or pin keeps the times of both.
  ["function Bgw_stan(rek, tresc) {\n",
    "// P-STARSZE-WERSJE: a returned version is newer than an earlier deletion (`u`, the time of the record), while its content and pin keep\n// their own times. Null for every other version. Joining it with another copy must not lose that time.\nfunction Bgw_powrot(rek, tresc) {\n  const u = tresc && tresc._pinnedState && tresc._pinnedState.u;\n  return typeof u === 'string' && u && u === Bkz_zmiana(rek) ? u : null;\n}\nfunction Bgw_zPowrotem(tresc, zmiana, u) {\n  if (!u || u <= (zmiana || '')) return zmiana;\n  tresc._pinnedState = Object.assign({}, tresc._pinnedState, { u: u });\n  return u;\n}\nfunction Bgw_stan(rek, tresc) {\n"],
  ["  if (r.pin !== pin) return { cz: zm ? u : c, pin: pin, at: u || null };\n",
    "  if (r.pin !== pin) return { cz: zm ? u : c, pin: pin, at: u || null };\n  if (!zm && Bgw_powrot(rek, t)) return { cz: c, pin: pin, at: r.at };\n"],
  ["    rev: Bgw_revMax(pk, lokalna, rp) + 1,\n    updatedAtISO: Bkz_pozniejsza(cz, rej.at),\n",
    "    rev: Bgw_revMax(pk, lokalna, rp) + 1,\n    updatedAtISO: Bgw_zPowrotem(nowa, Bkz_pozniejsza(cz, rej.at), Bgw_powrot(lokalna, t)),\n"],
  ["  const tresc = Bgw_ustaw(tr > 0 ? S.payload : tg, st.cz, { pin: rej.pin, at: rej.at }, true);\n",
    "  const tresc = Bgw_ustaw(tr > 0 ? S.payload : tg, st.cz, { pin: rej.pin, at: rej.at }, true);\n  const zmiana = Bgw_zPowrotem(tresc, Bkz_pozniejsza(st.cz, rej.at), Bkz_pozniejsza(Bgw_powrot(S, S.payload), Bgw_powrot(g, tg)));\n"],
  ["      rev: Math.max(mt(S), mt(g)) + 1, updatedAtISO: Bkz_pozniejsza(st.cz, rej.at), payloadCipher:",
    "      rev: Math.max(mt(S), mt(g)) + 1, updatedAtISO: zmiana, payloadCipher:"],
  ["  const rekord = {patientId, snapshotId, savedAtISO:source.savedAtISO || local.savedAtISO,\n    updatedAtISO:Bkz_pozniejsza(main.atISO, pin.at),",
    "  const back = Bkz_pozniejsza(Bgw_powrot(incoming, remote), Bgw_powrot(local, plain));\n  if (back) tresc = {...tresc};\n  const rekord = {patientId, snapshotId, savedAtISO:source.savedAtISO || local.savedAtISO,\n    updatedAtISO:Bgw_zPowrotem(tresc, Bkz_pozniejsza(main.atISO, pin.at), back),"],
  // P-STARSZE-WERSJE: chosen data of an older version go through the import of a card, with its owners, trash and one transaction.
  ['async function preparePatientFileImport(payload, id, header, headerCipher, review, options, session, state) {', 'async function preparePatientFileImport(payload, id, header, headerCipher, review, options, session, state, older) {'],
  ["  checkMergedPatientImport(liveHistory,localNotes,", "  if(older && older.basis!==await OlderVersionBasis(adapter,account,id)) throw PatientImportChanged(); check();\n  const replaced=older ? await OlderVersionReplace(older.changes,liveHistory,id,check) : [];\n  for(const {before,after} of replaced)rows.push({store:'snapshots',key:after.snapshotId,before,after});\n  // The limits guard against a foreign file. These data come from this very account.\n  if(!older)checkMergedPatientImport(liveHistory,localNotes,"],
  ['const newest=await Bng_zPliku(liveHistory,additions,incoming,', '// Only notes come back: the card keeps its header. The technical row of a card without visits may be older.\n  const newest=older && patient && !additions.length && !replaced.length ? patient.headerCipher : await Bng_zPliku(liveHistory,[...additions,...replaced.map(row=>row.after)],incoming,'],
  ["  const saved=patient && additions.reduce((date,row)=>row.savedAtISO>date?row.savedAtISO:date,patient.lastSavedAtISO||'');", "  const saved=patient && [...additions.map(row=>older?{savedAtISO:row.updatedAtISO||row.savedAtISO}:row),...replaced.map(row=>({savedAtISO:row.after.updatedAtISO}))].reduce((date,row)=>row.savedAtISO>date?row.savedAtISO:date,patient.lastSavedAtISO||'');"],
  // The clock of the device that deleted the data may run ahead. What comes back must still be later than that deletion.
  ["  const record={patientId:id,headerCipher:newest,", "  const cardTombs=await adapter.listTombstonesForUser(account); check();\n  const cardTomb=cardTombs.find(row=>row.patientId===id);\n  const record={patientId:id,headerCipher:newest,"],
  ['lastSavedAtISO:saved||reviewedAt,snapshotCount:total};', 'lastSavedAtISO:saved||(older?Bpp_chwilaZmiany(reviewedAt,cardTomb?.deletedAtISO):reviewedAt),snapshotCount:total};'],
  ["  const cardTombs=await adapter.listTombstonesForUser(account); check();\n  rows.push({store:'tombstones',key:id,before:cardTombs.find(row=>row.patientId===id),after:null});", "  rows.push({store:'tombstones',key:id,before:cardTomb,after:null});"],
  ['Bnp_zImportu(note,reviewedAt):note', 'Bnp_zImportu(note,older?Bpp_chwilaZmiany(reviewedAt,tomb?.deletedAtISO):reviewedAt):note'],
  ['notes.push(!patient&&!before&&note.updatedAtISO?', 'notes.push((older||!patient)&&!before&&note.updatedAtISO?'],
  ['  return {additions,notes,changes,rescued,shadowKeys,result:{patientId:id,isNew:!patient,', '  return {additions,replaced:replaced.map(row=>row.after),notes,changes,rescued,shadowKeys,result:{patientId:id,isNew:!patient,'],
  // A visit coming back from the trash through an older version takes today's personal data in the same transaction.
  ['        const restored = [];\n        for (const {entry, payload, marker} of group) {', '        const restored = [], person = options.older ? await OlderVersionSource(rows, original, patientId) : null;\n        guard();\n        for (const {entry, payload, marker} of group) {'],
  ['          const body = Object.assign({}, payload); delete body._visitTrashGroup;\n          const next = Bgw_ustaw(', '          let body = Object.assign({}, payload); delete body._visitTrashGroup;\n          if (person && person.leads(entry)) body = await OlderVersionReturning(body, entry, person.payload) || body;\n          const next = Bgw_ustaw('],
  ['        updated = restored[0].updatedAtISO;\n', '        updated = restored[0].updatedAtISO;\n        if (options.older) options.older(restored.find(row => row.snapshotId === group[0].marker.head) || restored[0]);\n'],
  ['importPatientFromEnvelope:ns,', 'importPatientFromEnvelope:ns,compareOlderVersion:OlderVersionCompare,restoreOlderVersion:OlderVersionRestore,'],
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
