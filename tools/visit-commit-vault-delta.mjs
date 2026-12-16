import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyCalendarNoteDelta, restoreCalendarNoteBaseline } from './calendar-note-vault-delta.mjs';

const base = '1c1836d4711aee9ada91120c424d940735a08ef6d78e889ca1ad46e32562d903';
const integrated = '3d9975c7ed065c94864f0ca9c5da9a2c56e540652636ec3a61bb99f6b573d13a';
const hash = value => createHash('sha256').update(value).digest('hex');
const fragment = '\n' + readFileSync(new URL('./visit-commit-vault-mutation.fragment.txt', import.meta.url), 'utf8') + '\n';

const changes = [
  ['async function $e(t, e, n, r) {', fragment + 'async function $e(t, e, n, r) {'],
  ['getPatientVisits:Bvisit_list,', 'getPatientVisits:Bvisit_list,visitContentDigest:CareMvpValueDigest,'],
  ['const scope = CareTplCaptureNetworkSession(), expected = r.expectedVisit;', 'const scope = CareTplCaptureNetworkSession(), expected = {...r.expectedVisit};'],
  [`      if (!head || head.snapshotId !== e || head.rev !== expected.revision ||
          !n.visit || n.visit.patientId !== t || n.visit.visitId !== expected.visitId ||
          typeof expected.isCurrent !== 'function' || !expected.isCurrent()) {
        const error = new Error('Wizyta uległa zmianie. Otwórz ją ponownie z historii.');
        error.code = 'VISIT_REVISION_CHANGED'; throw error;
      }
      return Bzw_aktualizujWersje(t, e, n, { preserveSavedAt: true, encounterCommitScope: scope });`,
   `      if (!head || head.snapshotId !== e || head.rev !== expected.revision ||
          expected.patientId != null && expected.patientId !== t ||
          expected.snapshotId != null && expected.snapshotId !== e ||
          !n.visit || n.visit.patientId !== t || n.visit.visitId !== expected.visitId) throw VisitChanged();
      if (await expected.contentDigest !== await CareMvpValueDigest(head.payload)) throw VisitChanged();
      VisitAssertExpected(scope, expected);
      return Bzw_aktualizujWersje(t, e, n, { preserveSavedAt: true, encounterCommitScope: scope }, { expected, originals });`],
  [`      const rows = await Bvisit_list(t);
      CareTplAssertNetworkSession(scope);
      const head = rows.find`,
   `      const originals = [];
      const record = await ct(t, ProfileRawHeaderToken, undefined, row => {
        VisitAssertExpected(scope, expected);
        originals.push(row);
        return PatientRecordOpenSnapshot(row, t);
      });
      VisitAssertExpected(scope, expected);
      const rows = Bvisit_groups(record?.snapshots, t);
      const head = rows.find`],
  ['const o=await I().listSnapshotsForUser(b,t),a=o.find(function(h){', 'const o=source?.originals||await I().listSnapshotsForUser(b,t),a=o.find(function(h){'],
  ['await I().putSnapshotForUser(b,PatientClinicalWriteValue(b,Object.assign(Bsw_przypisanie(a),{snapshotId:e,patientId:t,savedAtISO:d,rev:mt(a)+1,updatedAtISO:Bpp_z,payloadCipher:i},Bm1(a))));',
    `const snapshot=Object.assign(Bsw_przypisanie(a),{snapshotId:e,patientId:t,savedAtISO:d,rev:mt(a)+1,updatedAtISO:Bpp_z,payloadCipher:i},Bm1(a));
const stage=VisitStage(snapshot,editSession,source?.expected);
await I().putSnapshotForUser(b,PatientClinicalWriteValue(b,snapshot));`],
  ['async function Bzw_aktualizujWersje(t,e,n,r){', 'async function Bzw_aktualizujWersje(t,e,n,r,source){const editSession=r?.encounterCommitScope||CareTplCaptureNetworkSession();'],
  ['p&&await I().putPatientForUser(b,PatientClinicalWriteValue(b,{patientId:t,headerCipher:c,createdAtISO:p.createdAtISO||l,lastSavedAtISO:Bkz_pozniejsza(p.lastSavedAtISO,Bpp_z),snapshotCount:p.snapshotCount||o.length}));',
    `if(!p)throw VisitChanged();
if(!stage)VisitAssertExpected(editSession,source?.expected);
const header=VisitPair(stage,{patientId:t,headerCipher:c,createdAtISO:p.createdAtISO||l,lastSavedAtISO:Bkz_pozniejsza(p.lastSavedAtISO,Bpp_z),snapshotCount:p.snapshotCount||o.length},p,a,o);
await I().putPatientForUser(b,PatientClinicalWriteValue(b,header));
if(!stage)VisitAssertExpected(editSession,source?.expected);
else CareTplAssertNetworkSession(editSession);`],
  ['Bpz_pilnuj(Bpz_s);{let Bzu_r=null,Bzu_x=!1;try{Bzu_r=await I().getPatientForUser(b,s)}',
    'Bpz_pilnuj(Bpz_s);let openedHeader=null;{let Bzu_r=null,Bzu_x=!1;try{Bzu_r=openedHeader=await I().getPatientForUser(b,s)}'],
  ['let Bc0=null;if(!i)try{', `const firstVisit=n.firstVisit||n.zrodloWizyty&&t.visit?.visitId;
if(firstVisit&&(i||!openedHeader||!n.zrodloWizyty||t.visit?.patientId!==s||
    n.firstVisit&&(n.firstVisit.patientId!==s||n.firstVisit.visitId!==t.visit.visitId)))throw VisitChanged();
let Bc0=null, originals=null;if(!i)try{`],
  ['}else Bc0=await hr(s);', `}else if(firstVisit){
    originals=[];
    Bc0=await VisitFirstHead(s,t.visit.visitId,n.zrodloWizyty,originals,Bcommit_scope,n.firstVisit);
  }else Bc0=await hr(s);`],
  ['if(n[legacyPatientImportCommit])throw PatientClinicalCaught;Bc0=null', 'if(firstVisit||n[legacyPatientImportCommit])throw PatientClinicalCaught;Bc0=null'],
  ['const commitLegacy=n[legacyPatientImportCommit];', `const commitLegacy=n[legacyPatientImportCommit];
const stage=n.rapidVisit||commitLegacy?null:VisitStage(w,Bcommit_scope,n.firstVisit);`],
  ['const rapidProfile=n.rapidVisit?.patientId?', `VisitPair(stage,u,openedHeader,null,originals);
if(n.firstVisit&&!stage)VisitAssertExpected(Bcommit_scope,n.firstVisit);
const rapidProfile=n.rapidVisit?.patientId?`],
  ['if(rapidProfile?.note)qr(', 'if(n.firstVisit&&!stage)VisitAssertExpected(Bcommit_scope,n.firstVisit);\nif(rapidProfile?.note)qr('],
  ['m&&!commitLegacy&&!n.rapidVisit&&typeof m.removeTombstoneForUser', 'm&&!stage&&!commitLegacy&&!n.rapidVisit&&typeof m.removeTombstoneForUser'],
  ['async putSnapshotForUser(o,a){PatientClinicalGuard(o);', 'async putSnapshotForUser(o,a){PatientClinicalGuard(o);if(VisitCommitSnapshots.has(a))return a;'],
  ['async putSnapshotForUser(u,f){PatientClinicalGuard(u);', 'async putSnapshotForUser(u,f){PatientClinicalGuard(u);if(VisitCommitSnapshots.has(f))return f;'],
  ['async putPatientForUser(o,a){PatientClinicalGuard(o);', 'async putPatientForUser(o,a){PatientClinicalGuard(o);if(VisitCommitHeaders.has(a))return VisitCommitPair(a,plan=>PatientImportDatabase(o,plan,r));'],
  ['async putPatientForUser(u,f){PatientClinicalGuard(u);', 'async putPatientForUser(u,f){PatientClinicalGuard(u);if(VisitCommitHeaders.has(f))return VisitCommitPair(f,plan=>PatientImportMemoryStage(u,plan,s(u),d)());'],
];
function transform(source, reverse) {
  if (hash(source) !== (reverse ? integrated : base)) throw new Error('Unexpected visit commit vault input');
  for (const [before, after] of (reverse ? changes.slice().reverse() : changes)) {
    const old = reverse ? after : before, replacement = reverse ? before : after;
    if (source.split(old).length !== 2) throw new Error('Unexpected visit commit vault hook: ' + old.slice(0, 75));
    source = source.replace(old, () => replacement);
  }
  if (hash(source) !== (reverse ? base : integrated)) throw new Error('Unexpected visit commit vault output ' + hash(source));
  return source;
}
export function restoreVisitCommitBaseline(source) {
  source = restoreCalendarNoteBaseline(source);
  return hash(source) === integrated ? transform(source, true) : source;
}
export function applyVisitCommitDelta(source) { return applyCalendarNoteDelta(transform(source, false)); }

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const vault = new URL('../vilda_vault.js', import.meta.url);
  const original = readFileSync(vault, 'utf8');
  const rebuilt = applyVisitCommitDelta(restoreVisitCommitBaseline(original));
  if (process.argv[2] === '--write') writeFileSync(vault, rebuilt);
  else if (rebuilt !== original) throw new Error('Regenerate the visit commit vault with --write');
}
