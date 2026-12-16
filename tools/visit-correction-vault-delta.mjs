import {applyFirstVisitDelta, restoreFirstVisitBaseline} from './visit-first-owner-delta.mjs';
import {createHash} from 'node:crypto';
import {readFileSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const base = '93f63953731ef681cc9111a025bb6f09d552bad4f4be6b4c896b7e0a84a6ae7f';
const integrated = 'e5b441fbaa2f55fb83c0550ef25a99859a9bfa9ada5abedc3d01b45bd67cb876';
const hash = value => createHash('sha256').update(value).digest('hex');
const fragment = readFileSync(new URL('./visit-correction-vault.fragment.txt', import.meta.url), 'utf8');
const beforeEdit = 'async function Bvisit_inplace(payload, record, patientId) {';
const changes = [
  [beforeEdit, fragment + 'async function Bvisit_inplace(payload, record, patientId, pin, expected) {'],
  ['n=await Bvisit_inplace(n,a,t);', 'n=await Bvisit_inplace(n,a,t,r?.Bgw_gwiazdka,source?.expected);'],
  ['  return Bvisit_withMetadata(payload, Object.assign({}, Bvisit_valid(payload.visit) ? payload.visit : old.visit, { patientId: patientId }));',
   '  const next = Bvisit_withMetadata(payload, Object.assign({}, Bvisit_valid(payload.visit) ? payload.visit : old.visit, { patientId: patientId }));\n  const written = await VisitCorrectionWrite(old, record, next, pin, expected);\n  Bses_pilnuj(session);\n  return written;'],
  ['  const next = Object.assign({}, original, { visit: metadata });',
   '  const next = Object.assign({}, original, { visit: metadata });\n  if (original?._visitCorrection && original.visit?.patientId !== metadata.patientId) next._visitCorrection = VisitCorrectionMove(original, metadata.patientId);'],
  ['  return patient ? Bvisit_groups(patient.snapshots, patientId) : [];',
   '  return patient ? VisitCorrectionArchives(Bvisit_groups(patient.snapshots, patientId), patient.snapshots) : [];'],
  [`  const karta = await ct(patientId);
  if (!karta || !Array.isArray(karta.snapshots) || karta.snapshots.length <= 1) return nic;`,
   `  // A concurrent merge can add an alternative while leaving both the clock
  // and revision unchanged. Also check the ciphertext read for the plan.
  const correctionSources = new Map();
  const karta = await ct(patientId, undefined, undefined, async snapshot => {
    const cipher = snapshot.payloadCipher;
    if (cipher) correctionSources.set(snapshot.snapshotId, {iv:cipher.iv, data:cipher.data});
    try { return await PatientRecordOpenSnapshot(snapshot,patientId); }
    catch (error) { PatientClinicalRethrow(error); return null; }
  });
  if (!karta || !Array.isArray(karta.snapshots) || karta.snapshots.length <= 1) return nic;`],
  ['    const z = wPlanie.get(s.snapshotId);',
   `    const cipher = correctionSources.get(s.snapshotId);
    if (!cipher || cipher.iv !== s.payloadCipher?.iv || cipher.data !== s.payloadCipher?.data) return false;
    const z = wPlanie.get(s.snapshotId);`],
  ['  values.forEach(function (row) { if (!row.payload) protectedIds.add(row.snapshotId); });',
   '  VisitCorrectionArchives(groups, values, protectedIds);\n  values.forEach(function (row) { if (!row.payload) protectedIds.add(row.snapshotId); });'],
  ['  if (!base) throw VisitChanged();',
   '  if (!base) throw VisitChanged();\n  VisitCorrectionRequireReviewed(base.payload);'],
  ['if(n.rapidVisit)RapidVisitBase(n.rapidVisit,a,i,s,Bc0,r);',
   'if(n.rapidVisit)RapidVisitBase(n.rapidVisit,a,i,s,Bc0,r);const rapidSource=n.rapidVisit?.patientId?await VisitCorrectionRapid(n.rapidVisit,s,Bc0,b,Bpz_s):null;'],
  ['profile:rapidProfile,source:n.rapidVisit.source,assertCurrent:n.rapidVisit.assertCurrent',
   'profile:rapidProfile,source:rapidSource,assertCurrent:n.rapidVisit.assertCurrent'],
  ['      clinicalHead.snapshotId !== source.snapshotId || (clinicalHead.rev || 0) !== source.revision ||',
   '      clinicalHead.snapshotId !== source.snapshotId || (clinicalHead.rev || 0) !== source.revision ||\n      !source.cipher || !PatientImportSame(source.cipher, clinicalHead.payloadCipher) ||'],
  ['async function VisitTrashChange(patientId, visitId, options, restore) {',
   'async function VisitTrashChange(patientId, visitId, options, restore) {\n  if (options) options = {...options};'],
  ['        if (!live.length || live[0].snapshotId !== options.snapshotId || mt(live[0]) !== options.revision) throw VisitTrashConflict();',
   `        if (!live.length || live[0].snapshotId !== options.snapshotId || mt(live[0]) !== options.revision) throw VisitTrashConflict();
        const opened = await options.contentDigest;
        guard();
        if (!opened || opened !== await CareMvpValueDigest(live[0].payload, guard)) throw VisitTrashConflict();`],
  ['row.payloadCipher.iv !== expected.payloadCipher.iv) throw VisitTrashConflict();',
   'row.payloadCipher.iv !== expected.payloadCipher.iv ||\n        row.payloadCipher.data !== expected.payloadCipher.data) throw VisitTrashConflict();'],
  ['async function Bvisit_sync(payload, record, patientId) {',
   'async function Bvisit_sync(payload, record, patientId) {\n  VisitCorrectionValidate(payload);'],
  ['  if (payload.visit && payload.visit.patientId !== patientId) throw PatientRecordInvalid();',
   '  if (payload.visit && payload.visit.patientId !== patientId) throw PatientRecordInvalid();\n  VisitCorrectionValidate(payload);'],
  ["  if ('_visitPatientIdentityOnly' in payload || '_visitTrashGroup' in payload) {",
   "  if ('_visitPatientIdentityOnly' in payload || '_visitTrashGroup' in payload || '_visitCorrection' in payload) {"],
  ['    delete payload._visitPatientIdentityOnly; delete payload._visitTrashGroup;',
   '    delete payload._visitPatientIdentityOnly; delete payload._visitTrashGroup; delete payload._visitCorrection;'],
  ['  delete o._pinned; delete o._pinnedState; delete o._contentAtISO;',
   '  delete o._pinned; delete o._pinnedState; delete o._contentAtISO; delete o._visitCorrection;'],
  ['!Bgw_zlozony(Bvisit_snapshot.payload)) continue;', '!Bgw_zlozony(Bvisit_snapshot.payload) && !VisitCorrectionCompare(Bvisit_snapshot)) continue;'],
  ['async function Bgw_scal(S, g, patientId, teraz) {',
   'async function Bgw_scal(S, g, patientId, teraz, archiveOnly) {'],
  ['          const Bgw_w = Bkz_wersjaZgodna(S, g) && !Bgw_zlozony(S.payload) ? null : await Bgw_scal(S, g, F.patientId, teraz);',
   `          // A legacy edit can tie a stored conflict exactly. Read that
          // revision only to check for an existing comparison. Keep the W3
          // tie rule for two unmarked rows, and skip untouched originals.
          const archiveOnly = Bkz_wersjaZgodna(S, g) && !Bgw_zlozony(S.payload) && !VisitCorrectionCompare(S);
          const Bgw_w = archiveOnly && (!mt(S) || S.payload?._visitCorrection)
            ? null : await Bgw_scal(S, g, F.patientId, teraz, archiveOnly);`],
  ['          if (Bgw_w && Bgw_w.rekord) {',
   '          if (Bgw_w?.localCorrection) Bng_j.delete(S.snapshotId);\n          if (Bgw_w && Bgw_w.rekord) {'],
  ['  // Obie wersje bez pol W3 (starsza aplikacja, dane sprzed W3)',
   `  if (archiveOnly && !VisitCorrectionArchive(tg)) return null;
  if (VisitCorrectionPair(S.payload, tg)) {
    const session = Bses_opcje(null);
    const correction = await VisitCorrectionMerge(S, g, tg, patientId);
    Bses_pilnuj(session);
    if (correction?.rekord) {
      correction.rekord.payloadCipher = await PatientRecordSealSnapshot(patientId,S.snapshotId,correction.tresc);
      Bses_pilnuj(session);
    }
    if (correction) return correction;
  }
  // Obie wersje bez pol W3 (starsza aplikacja, dane sprzed W3)`],
  ['  if (!Bgw_rej(S.payload._pinnedState) && !Bgw_rej(tg._pinnedState) && Bgw_bezGwiazdki(S.payload) === Bgw_bezGwiazdki(tg)) return null;',
   `  if (VisitCorrectionPair(S.payload, tg)) {
    const session = Bses_opcje(null);
    const incoming = {...S, payload:Bvisit_owner(S.payload,g.patientId)};
    const correction = await VisitCorrectionMerge(incoming, g, tg, g.patientId);
    Bses_pilnuj(session);
    if (correction) return {correction};
  }
  if (!Bgw_rej(S.payload._pinnedState) && !Bgw_rej(tg._pinnedState) && Bgw_bezGwiazdki(S.payload) === Bgw_bezGwiazdki(tg)) return null;`],
  ['  const w = await Bsw_w3(S, g);',
   '  const w = await Bsw_w3(S, g);\n  if (w?.correction) return !w.correction.localCorrection;'],
  ['  if (w.tr === w.gw && !(Bkz_wersjaZgodna(S, g)',
   `  if (w.correction) {
    Bses_pilnuj(Bvisit_session);
    const {tresc, rekord} = w.correction;
    r.rev = rekord ? rekord.rev : Math.max(mt(S), mt(g));
    r.updatedAtISO = (rekord || g).updatedAtISO || null;
    r.payloadCipher = tresc ? await PatientRecordSealSnapshot(cel.patientId,S.snapshotId,tresc) : g.payloadCipher;
    Bses_pilnuj(Bvisit_session);
    return Object.assign(r, Bsw_przypisanie(S, g));
  }
  if (w.tr === w.gw && !(Bkz_wersjaZgodna(S, g)`],
];

function transform(source, reverse) {
  if (hash(source) !== (reverse ? integrated : base)) throw new Error('Unexpected visit correction vault input');
  for (const [before, after] of (reverse ? changes.slice().reverse() : changes)) {
    const old = reverse ? after : before, replacement = reverse ? before : after;
    if (source.split(old).length !== 2) throw new Error('Unexpected visit correction vault hook: ' + old.slice(0, 80));
    source = source.replace(old, () => replacement);
  }
  if (hash(source) !== (reverse ? base : integrated)) throw new Error('Unexpected visit correction vault output ' + hash(source));
  return source;
}
export function restoreVisitCorrectionBaseline(source) {
  source = restoreFirstVisitBaseline(source);
  return hash(source) === integrated ? transform(source, true) : source;
}
export function applyVisitCorrectionDelta(source) { return applyFirstVisitDelta(transform(source, false)); }

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const vault = new URL('../vilda_vault.js', import.meta.url);
  const original = readFileSync(vault, 'utf8');
  const rebuilt = applyVisitCorrectionDelta(restoreVisitCorrectionBaseline(original));
  if (process.argv[2] === '--write') writeFileSync(vault, rebuilt);
  else if (rebuilt !== original) throw new Error('Regenerate the visit correction vault with --write');
}
