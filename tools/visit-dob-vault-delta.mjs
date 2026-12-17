import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {applyProMeasurementHistoryDelta, restoreProMeasurementHistoryBaseline} from './pro-measurement-history-vault-delta.mjs';

const base = 'b582f7e6b07434ee791210f7424e75abd3defb1fbc230dfe7f883aa6d9f7cde0';
const integrated = '523655d81498baae4af7273dec188518ec40ebaa5af47ab8e9979779685300ec';
const hash = value => createHash('sha256').update(value).digest('hex');
const fragment = readFileSync(new URL('./visit-dob-vault.fragment.txt', import.meta.url), 'utf8');
const first = 'VisitPair(stage,u,openedHeader,null,originals);';
const notify = 'if(rapidProfile?.note)qr({id:rapidProfile.note.id,patientId:s,action:\'save\'});';
const edit = 'await I().putPatientForUser(b,PatientClinicalWriteValue(b,header));';
const prepare = '  const data = ProfileModel().normalizeData({...current.data, user:{...current.data.user, dobISO}});';
const importing = "      const importing = name === 'commitPatientImportForUser', active = imports.get(user);";
const mutations = [
  [importing, `      // In cloud-only mode the visit and profile live in memory but the
      // first-save trash fence reads persistent meta. Choose the hybrid
      // transaction before registering this call as an individual writer.
      if (name === 'putPatientForUser' && VisitCommitHeaders.get(args[0])?.rows.some(row => row.store === 'meta')) {
        return VisitCommitPair(args[0], plan => adapter.commitPatientImportForUser(user, plan));
      }
` + importing],
  ['FirstVisitCheckOwner(patientId, visitId, source, originals, check)', 'FirstVisitCheckOwner(patientId, visitId, source, originals, check, visits)'],
  ['await FirstVisitCheckOwner(patientId, visitId, source, originals, () => VisitAssertExpected(scope, expected));',
    'await FirstVisitCheckOwner(patientId, visitId, source, originals, () => VisitAssertExpected(scope, expected), record.snapshots);'],
  ['    proof.notes = notes;', '    proof.notes = notes;\n    proof.profile = profile;\n    proof.visits = visits;'],
  ['async function VisitCommitPair(patient, apply) {', fragment + '\nasync function VisitCommitPair(patient, apply) {'],
  [first, first + '\nconst dobNote=n.firstVisit ? await VisitFillMissingDob(u,originals,Bcommit_json,Bcommit_scope,n.firstVisit,w) : null;'],
  [notify, notify + "\nif(dobNote)qr({id:dobNote,patientId:s,action:'save'});"],
  ['{ expected, originals });', '{ expected, originals, visits:record.snapshots, addDob:!head.payload.user?.dobISO && !expected.resolveVisitConflict });'],
  [edit, 'const dobNote=source?.addDob ? await VisitFillMissingDob(header,o,encounterJSON,editSession,source.expected,snapshot,source.visits) : null;\n' + edit],
  ['else CareTplAssertNetworkSession(editSession);const w=', "else CareTplAssertNetworkSession(editSession);\nif(dobNote)qr({id:dobNote,patientId:t,action:'save'});\nconst w="],
  [prepare, '  const note = await VisitDobNote(current, patientId, dobISO, check, account, adapter);\n' +
    '  return {before, note};\n}\nasync function VisitDobNote(current, patientId, dobISO, check, account, adapter) {\n' +
    '  const data = VisitDobData(current, dobISO);'],
  ["  const profileContext = {schemaVersion:1, kind:'patient-profile', parents:[current.revisionId], data};",
    "  const profileContext = {schemaVersion:1, kind:'patient-profile', data,\n" +
    "    ...(current.status === 'legacy' ? {parents:[], legacyRevisionId:current.revisionId} : {parents:[current.revisionId]})};"],
  ['  return {before, note};\n}\nfunction RapidProfileChanged()', '  return note;\n}\nfunction RapidProfileChanged()']
];

function transform(source, reverse) {
  if (hash(source) !== (reverse ? integrated : base)) throw new Error('Unexpected visit birth date input');
  for (const [before, after] of (reverse ? mutations.slice().reverse() : mutations)) {
    const from = reverse ? after : before, to = reverse ? before : after;
    if (source.split(from).length !== 2) throw new Error('Unexpected visit birth date hook ' + from.slice(0, 100));
    source = source.replace(from, () => to);
  }
  if (hash(source) !== (reverse ? base : integrated)) throw new Error('Unexpected visit birth date output ' + hash(source));
  return source;
}
export function restoreVisitDobBaseline(source) {
  source = restoreProMeasurementHistoryBaseline(source);
  return hash(source) === integrated ? transform(source, true) : source;
}
export function applyVisitDobDelta(source) { return applyProMeasurementHistoryDelta(transform(source, false)); }

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const vault = new URL('../vilda_vault.js', import.meta.url);
  const original = readFileSync(vault, 'utf8');
  const rebuilt = applyVisitDobDelta(restoreVisitDobBaseline(original));
  if (process.argv[2] === '--write') writeFileSync(vault, rebuilt);
  else if (rebuilt !== original) throw new Error('Regenerate the visit birth date layer with --write');
}
