import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

// P-ODZYSKIWANIE-Z-OCZEKIWANIEM. The outermost public vault layer, applied after the growth recovery layer: signing in with
// the written V4 code understands the server's waiting time and case number. Reviewed in the readable fragment.
const base = '5146ed2d70acf1795e18077ff2fb1107b1650a74a802bdcc5c3116387017677a';
const integrated = 'c303a10010116c9559e90f37d0fb969411312981e21b7f4ceecf9658505ff69b';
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
  // P-STARSZE-WERSJE: chosen data of an older version go through the import of a card, with its owners, trash and one transaction.
  ['async function preparePatientFileImport(payload, id, header, headerCipher, review, options, session, state) {', 'async function preparePatientFileImport(payload, id, header, headerCipher, review, options, session, state, older) {'],
  ["  checkMergedPatientImport(liveHistory,localNotes,", "  if(older && older.basis!==await OlderVersionBasis(adapter,account,id)) throw PatientImportChanged(); check();\n  const replaced=older ? await OlderVersionReplace(older.changes,liveHistory,id,check) : [];\n  for(const {before,after} of replaced)rows.push({store:'snapshots',key:after.snapshotId,before,after});\n  // The limits guard against a foreign file. These data come from this very account.\n  if(!older)checkMergedPatientImport(liveHistory,localNotes,"],
  ['const newest=await Bng_zPliku(liveHistory,additions,incoming,', '// Only notes come back: the card keeps its header. The technical row of a card without visits may be older.\n  // A removed card has the header of the chosen version at once, also while its newest visit is still in the trash.\n  const newest=older && (patient ? !additions.length && !replaced.length : older.header) ? patient?.headerCipher || headerCipher : await Bng_zPliku(liveHistory,[...additions,...replaced.map(row=>row.after)],incoming,'],
  ["  const saved=patient && additions.reduce((date,row)=>row.savedAtISO>date?row.savedAtISO:date,patient.lastSavedAtISO||'');", "  // Whatever comes back, also a note alone, was saved in this card now. A deletion of the card made earlier elsewhere must not take it away.\n  const saved=patient && (older ? Bpp_chwilaZmiany(reviewedAt,patient.lastSavedAtISO,...[...additions,...replaced.map(row=>row.after)].map(row=>row.updatedAtISO))\n    : additions.reduce((date,row)=>row.savedAtISO>date?row.savedAtISO:date,patient.lastSavedAtISO||''));"],
  // The clock of the device that deleted the data may run ahead. What comes back must still be later than that deletion.
  ["  const record={patientId:id,headerCipher:newest,", "  const cardTombs=await adapter.listTombstonesForUser(account); check();\n  const cardTomb=cardTombs.find(row=>row.patientId===id);\n  const record={patientId:id,headerCipher:newest,"],
  ['lastSavedAtISO:saved||reviewedAt,snapshotCount:total};', 'lastSavedAtISO:saved||(older?Bpp_chwilaZmiany(reviewedAt,cardTomb?.deletedAtISO):reviewedAt),snapshotCount:total};'],
  ["  const cardTombs=await adapter.listTombstonesForUser(account); check();\n  rows.push({store:'tombstones',key:id,before:cardTombs.find(row=>row.patientId===id),after:null});", "  rows.push({store:'tombstones',key:id,before:cardTomb,after:null});"],
  ['Bnp_zImportu(note,reviewedAt):note', 'Bnp_zImportu(note,older?Bpp_chwilaZmiany(reviewedAt,tomb?.deletedAtISO):reviewedAt):note'],
  ['notes.push(!patient&&!before&&note.updatedAtISO?', 'notes.push((older||!patient)&&!before&&note.updatedAtISO?'],
  ['  return {additions,notes,changes,rescued,shadowKeys,result:{patientId:id,isNew:!patient,', '  return {additions,replaced:replaced.map(row=>row.after),notes,changes,rescued,shadowKeys,result:{patientId:id,isNew:!patient,'],
  // The trash may still remember the deletion of this visit. The content keeps its own time, so that a newer correction made elsewhere stays.
  ['async function restoredImportSnapshot(version, tombstone, check) {', 'async function restoredImportSnapshot(version, tombstone, check, older) {'],
  ['Bgw_ustaw(payload,changed,later && later.pin', 'Bgw_ustaw(payload,older ? current.cz : changed,later && later.pin'],
  ['version=await restoredImportSnapshot(version,deleted,check);', 'version=await restoredImportSnapshot(version,deleted,check,older);'],
  // Moving a visit to the trash stamps the content with that moment. The marker keeps the content's own time as well, so that a trash copy
  // does not replace a later content of a visit which is back in the record, and never leaves its marker there.
  ['count: live.length, index, pinned: !!row.payload._pinned};', 'count: live.length, index, pinned: !!row.payload._pinned, own: Bgw_stan(row, row.payload).cz};'],
  ["      if (c && typeof c === 'object') { zrodlo = c; cz = Bpk_cz(pk.t); }\n", "      if (c && typeof c === 'object') {\n        const kosz = c._visitTrashGroup, chwila = kosz && typeof kosz.own === 'string' && kosz.own || Bpk_cz(pk.t);\n        const zKosza = Object.assign({}, c); delete zKosza._visitTrashGroup;\n        if (chwila > st.cz) { zrodlo = zKosza; cz = chwila; }\n        // Dwie poprawki tej samej wizyty: jak bez Kosza decyduje ich pochodzenie, a nie sam czas; niezalezne zostaja obie.\n        if (kosz && VisitCorrectionPair(zKosza, t)) {\n          let razem = null;\n          try { razem = await VisitCorrectionMerge({ snapshotId: e.snapshotId, patientId: patientId, rev: mt(pk.t.o), updatedAtISO: chwila, savedAtISO: lokalna.savedAtISO, payload: Bgw_ustaw(Bvisit_owner(zKosza, patientId), chwila, null) }, lokalna, t, patientId); }\n          catch (blad) { if (!blad || blad.code !== 'PATIENT_RECORD_INVALID') throw blad; /* bez porownania, jak dotad pozniejsza tresc */ }\n          if (razem && razem.localCorrection) { zrodlo = t; cz = st.cz; }\n          else if (razem && razem.tresc) { zrodlo = razem.tresc; cz = Bgw_stan(razem.rekord, zrodlo).cz; }\n        }\n      }\n"],
  ["      if (t2 && typeof t2 === 'object') { const s2 = Bgw_stan(pk.t.o, t2); zr = { t: t2, o: pk.t.o, cz: Bpk_cz(pk.t), rej: { pin: s2.pin, at: s2.at } }; }\n", "      if (t2 && typeof t2 === 'object') {\n        const s2 = Bgw_stan(pk.t.o, t2), kosz = t2._visitTrashGroup, chwila = kosz && typeof kosz.own === 'string' && kosz.own || Bpk_cz(pk.t), t3 = Object.assign({}, t2);\n        delete t3._visitTrashGroup;\n        if (lepsza(chwila)) zr = { t: kosz ? Bgw_ustaw(t3, chwila, { pin: s2.pin, at: s2.at }) : t2, o: pk.t.o, cz: chwila, rej: { pin: s2.pin, at: s2.at } };\n      }\n"],
  // A visit coming back from the trash through an older version takes today's personal data in the same transaction.
  ['        const restored = [];\n        for (const {entry, payload, marker} of group) {', '        const restored = [], person = options.older ? await OlderVersionSource(rows, original, patientId, options.chosen) : null;\n        guard();\n        for (const {entry, payload, marker} of group) {'],
  ['          const body = Object.assign({}, payload); delete body._visitTrashGroup;\n          const next = Bgw_ustaw(', '          let body = Object.assign({}, payload), own = marker.own; delete body._visitTrashGroup;\n          const renamed = person && person.leads(entry) ? await OlderVersionReturning(body, entry, person.payload) : null;\n          if (renamed) { body = renamed; own = null; }\n          const next = Bgw_ustaw('],
  ['Bgw_ustaw(Bvisit_owner(body, patientId), stamp, {pin: marker.pinned === true, at: stamp});', 'Bgw_ustaw(Bvisit_owner(body, patientId), own || stamp, {pin: marker.pinned === true, at: stamp});'],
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
