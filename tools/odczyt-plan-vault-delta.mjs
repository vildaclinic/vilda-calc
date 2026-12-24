import { createHash } from 'node:crypto';

// P-ODCZYT-PLAN. The outermost public vault layer, applied after P-LACZENIE-POMIAROW: a card read
// during which the account plan was settled gives the card in the current plan. It used to be
// refused, and most readers never asked again. A read that serves a write is still refused.
const base = '9972f631d43f082f5e9990747043daad2919b8eb372331742ffc0d194dd71968';
const integrated = '6f7b6b04baab001ffa21d6033f81a5c44aa20483706530f39249c6636a2e5ff5';
const hash = source => createHash('sha256').update(source).digest('hex');
const marker = 'P-ODCZYT-PLAN';
const edits = [
  ['async function ct(t,headerToken,directoryEntry,readSnapshot,growthRead){const readMode=MeasurementMode();',
    'async function ct(t,headerToken,directoryEntry,readSnapshot,growthRead){const readMode=MeasurementMode(),readSession=Bses_opcje(null);'],
  ['i=await Bvisit_read(i,t,s);if(growthRead!==GrowthRaw)i=GrowthClinical(i);o.push(', 'i=await Bvisit_read(i,t,s);o.push('],
  ['if(growthRead!==GrowthRaw&&readMode!==MeasurementMode())throw VisitChanged();return Bzu_zapamietaj(e.patientId,',
    '\n' +
    '// P-ODCZYT-PLAN. The plan is often settled while a card is being read: a page opens or the plan is renewed.\n' +
    '// So the revisions are projected together, after the last one is read, in the plan that is current then. A result\n' +
    '// never mixes two plans, and the reader does not lose the card. If the session changed too, the read is refused.\n' +
    'if(growthRead!==GrowthRaw){\n' +
    '  if(readMode!==MeasurementMode()&&Bses_zmieniona(readSession))throw VisitChanged();\n' +
    '  for(const row of o)row.payload=GrowthClinical(row.payload);\n' +
    '}\n' +
    'return Bzu_zapamietaj(e.patientId,'],
  // The reads below serve a write, which stays in the plan it was started in.
  ['async function Bpz_czytaj(t, s) {\n  let w;\n  try {\n    w = await ct(t);\n',
    'async function Bpz_czytaj(t, s) {\n  const mode = MeasurementMode();\n  let w;\n  try {\n    w = await ct(t);\n' +
    '    if (mode !== MeasurementMode()) throw VisitChanged(); // P-ODCZYT-PLAN: a write keeps its plan\n'],
  ['const r=n!==!1,o=await ct(t);if(!o)throw new Error("setSnapshotPinned: nie znaleziono pacjenta.");',
    'const r=n!==!1,mode=MeasurementMode(),o=await ct(t);if(mode!==MeasurementMode())throw VisitChanged();if(!o)throw new Error("setSnapshotPinned: nie znaleziono pacjenta.");'],
  // The profile of the card is read after its revisions, so getPatient projects them last of all.
  ['async function VisitTrashPublicPatient(patientId, readSnapshot) {\n  const patient = await ct(patientId, null, null, readSnapshot);\n',
    'async function VisitTrashPublicPatient(patientId, readSnapshot, growthRead) {\n  const patient = await ct(patientId, null, null, readSnapshot, growthRead);\n'],
  ['    const record = await VisitTrashPublicPatient(patientId, snapshot);\n    check();\n' +
    '    if (record) record.profile = await ProfileRead(patientId, null, record);\n    check();\n    return record;\n',
    '    // P-ODCZYT-PLAN: the profile does not depend on the plan and is read last, so the revisions wait for it unprojected.\n' +
    '    const record = await VisitTrashPublicPatient(patientId, snapshot, GrowthRaw);\n    check();\n' +
    '    if (record) record.profile = await ProfileRead(patientId, null, record);\n    check();\n' +
    '    for (const row of record?.snapshots || []) row.payload = GrowthClinical(row.payload);\n    return record;\n'],
  // The same for an account whose care plan is kept in a separate workspace.
  ['  const record = await VisitTrashPublicPatient(patientId);\n  if (!record) return record;\n' +
    '  record.profile = await ProfileRead(patientId, null, record);\n  return record;\n',
    '  const mode = MeasurementMode(), session = Bses_opcje(null); // P-ODCZYT-PLAN: as in ProfileReadCard.\n' +
    '  const record = await VisitTrashPublicPatient(patientId, null, GrowthRaw);\n  if (!record) return record;\n' +
    '  record.profile = await ProfileRead(patientId, null, record);\n' +
    '  if (mode !== MeasurementMode() && Bses_zmieniona(session)) throw VisitChanged();\n' +
    '  for (const row of record.snapshots || []) row.payload = GrowthClinical(row.payload);\n  return record;\n'],
];

function transform(source, reverse) {
  if (hash(source) !== (reverse ? integrated : base)) throw new Error('Unexpected card read plan vault input ' + hash(source));
  for (const [before, after] of reverse ? edits.slice().reverse() : edits) {
    const from = reverse ? after : before, to = reverse ? before : after;
    if (source.split(from).length !== 2) throw new Error('Unexpected card read plan vault hook ' + from.slice(0, 80));
    source = source.replace(from, () => to);
  }
  if (hash(source) !== (reverse ? base : integrated)) throw new Error('Unexpected card read plan vault output ' + hash(source));
  return source;
}

export function restoreCardReadPlanVaultBaseline(source) {
  return source.includes(marker) ? transform(source, true) : source;
}

export function applyCardReadPlanVaultDelta(source) {
  return transform(source, false);
}
