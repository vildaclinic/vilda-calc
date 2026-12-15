import { applyVisitCommitDelta, restoreVisitCommitBaseline } from './visit-commit-vault-delta.mjs';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const base = 'a6e1ceb389188c3e7bce51d8643a5c943b3649ef030045501dc64d8766c3b60e';
const integrated = '1c1836d4711aee9ada91120c424d940735a08ef6d78e889ca1ad46e32562d903';
const hash = value => createHash('sha256').update(value).digest('hex');
const fragment = '\n' + readFileSync(new URL('./notebook-vault-mutation.fragment.txt', import.meta.url), 'utf8') + '\n';

const changes = [
  ['async function po(t,e){', fragment + 'async function po(t,e){'],
  ['if(!t||typeof t!="object")throw new Error("saveNote:', 'const noteSession=NotebookWriteSession();if(!t||typeof t!="object")throw new Error("saveNote:'],
  ['await I().putNoteForUser(b,PatientClinicalWriteValue(b,w));try{const O=I();O&&typeof O.removeNoteTombstoneForUser=="function"&&await O.removeNoteTombstoneForUser(b,PatientClinicalWriteValue(b,i))}catch(PatientClinicalCaught){PatientClinicalRethrow(PatientClinicalCaught);}', 'await NotebookCommit(PatientClinicalOperationAccount,noteSession,{id:i,note:w});'],
  ['if(typeof t!="string"||!t)throw new Error("removeNote:', 'const noteSession=NotebookWriteSession();if(typeof t!="string"||!t)throw new Error("removeNote:'],
  ['await I().removeNoteForUser(b,PatientClinicalWriteValue(b,t));const Qd1=function(){const e=new Date().toISOString();return PatientClinicalWriteValue(PatientClinicalOperationAccount,Qd0&&Qd0>e?Qd0:e)}();', 'const Qd1=function(){const e=new Date().toISOString();return PatientClinicalWriteValue(PatientClinicalOperationAccount,Qd0&&Qd0>e?Qd0:e)}();'],
  ['try{const e=I();e&&typeof e.putNoteTombstoneForUser=="function"&&await e.putNoteTombstoneForUser(b,PatientClinicalWriteValue(b,{id:t,deletedAtISO:Qd1}))}catch(PatientClinicalCaught){PatientClinicalRethrow(PatientClinicalCaught);}', 'await NotebookCommit(PatientClinicalOperationAccount,noteSession,{id:t,deletedAtISO:Qd1});'],
  ['async putNoteForUser(o,a){', `commitLibraryNoteForUser(account, session, change) {
  return NotebookCommitDatabase(r, account, session, change);
},async putNoteForUser(o,a){`],
  ['async putNoteForUser(u,f){', `async commitLibraryNoteForUser(account, session, change) {
  NotebookAuthorize(session);
  PatientClinicalGuard(account);
  const data = s(account);
  if (change.note) {
    data.notes.set(change.id, Object.assign({}, change.note));
    data.noteTombstones.delete(change.id);
  } else {
    data.notes.delete(change.id);
    data.noteTombstones.set(change.id, Object.assign({}, change));
  }
  d();
},async putNoteForUser(u,f){`],
  ['putNoteForUser:function(n,r){', `commitLibraryNoteForUser(account, session, change) {
  return t.commitLibraryNoteForUser(account, session, change);
},putNoteForUser:function(n,r){`],
];

function transform(source, reverse) {
  const expected = reverse ? integrated : base;
  if (hash(source) !== expected) throw new Error('Unexpected notebook vault input');
  for (const [before, after] of (reverse ? changes.slice().reverse() : changes)) {
    const old = reverse ? after : before, replacement = reverse ? before : after;
    if (source.split(old).length !== 2) throw new Error('Unexpected notebook vault hook: ' + old.slice(0, 75));
    source = source.replace(old, () => replacement);
  }
  if (hash(source) !== (reverse ? base : integrated)) throw new Error('Unexpected notebook vault output ' + hash(source));
  return source;
}
export function restoreNotebookVaultBaseline(source) {
  source = restoreVisitCommitBaseline(source);
  return hash(source) === integrated ? transform(source, true) : source;
}
export function applyNotebookVaultDelta(source) { return applyVisitCommitDelta(transform(source, false)); }

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const vault = new URL('../vilda_vault.js', import.meta.url);
  const original = readFileSync(vault, 'utf8');
  const rebuilt = applyNotebookVaultDelta(restoreNotebookVaultBaseline(original));
  if (process.argv[2] === '--write') writeFileSync(vault, rebuilt);
  else if (rebuilt !== original) throw new Error('Regenerate the notebook vault with --write');
}
