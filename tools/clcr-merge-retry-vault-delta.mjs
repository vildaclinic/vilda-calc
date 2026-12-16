import { applyVisitDobDelta, restoreVisitDobBaseline } from './visit-dob-vault-delta.mjs';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const base = '7d61814d2ef27f4e0dc42064d98a1e0407e13753fa82bb14facd450c6d2d3e64';
const integrated = 'b582f7e6b07434ee791210f7424e75abd3defb1fbc230dfe7f883aa6d9f7cde0';
const hash = value => createHash('sha256').update(value).digest('hex');
const fragment = readFileSync(new URL('./clcr-merge-retry-vault.fragment.txt', import.meta.url), 'utf8') + '\n';
const rejection = `  e.mergedIntoSameIdentity = tenSam;
  return e;
}

`;

// A13. Keep the existing first-visit transaction, including its profile
// and trash checks. These are the only hooks in the reviewed vault image.
const changes = [
  [`const Bzu_e=await Bzu_odmowa(s,[].concat(Array.isArray(n.znaneWersje)?n.znaneWersje:[],typeof n.baseSnapshotId=="string"&&n.baseSnapshotId?[n.baseSnapshotId]:[]),t);if(Bzu_e)throw Bzu_e}i=!0}}const firstVisit=n.firstVisit||n.zrodloWizyty&&t.visit?.visitId;
if(firstVisit&&(i||!openedHeader||!n.zrodloWizyty||t.visit?.patientId!==s||
    n.firstVisit&&(n.firstVisit.patientId!==s||n.firstVisit.visitId!==t.visit.visitId)))throw VisitChanged();
`,
   `const Bzu_e=await Bzu_odmowa(s,[].concat(Array.isArray(n.znaneWersje)?n.znaneWersje:[],typeof n.baseSnapshotId=="string"&&n.baseSnapshotId?[n.baseSnapshotId]:[]),t);if(Bzu_e){
  if(n.firstVisit?.clcrMerge)throw VisitChanged();
  if(n.firstVisit?.clcrSnapshotId&&Bzu_e.mergedIntoSameIdentity)
    await rememberClcrMerge(Bzu_e,n.firstVisit.clcrSnapshotId,t,Bcommit_scope,n.firstVisit);
  throw Bzu_e;
}}i=!0}}const firstVisit=n.firstVisit||n.zrodloWizyty&&t.visit?.visitId;
const clcrMerge=n.firstVisit?.clcrMerge&&clcrMergeSources.get(n.firstVisit.clcrMerge);
if(n.firstVisit?.clcrMerge){
  if(i||!openedHeader||!clcrMerge||clcrMerge.owner!==b||clcrMerge.target!==s||
     clcrMerge.from!==n.dolaczPoScaleniu||n.firstVisit.patientId!==s||n.zrodloWizyty||
     t.visit?.patientId!=null||!n.firstVisit.visitId||t.visit?.visitId!==n.firstVisit.visitId||
     !clcrMergeIdentity(t,clcrMerge.identity))throw VisitChanged();
}else if(firstVisit&&(i||!openedHeader||!n.zrodloWizyty||t.visit?.patientId!==s||
    n.firstVisit&&(n.firstVisit.patientId!==s||n.firstVisit.visitId!==t.visit.visitId)))throw VisitChanged();
`],
  [`  }else if(firstVisit){
    originals=[];
    Bc0=await VisitFirstHead(s,t.visit.visitId,n.zrodloWizyty,originals,Bcommit_scope,n.firstVisit);
`,
   `  }else if(firstVisit){
    originals=[];
    // Keep the merge base separate from zrodloWizyty. A13 must still
    // merge all sections via Bb6, including when the moved row is newest.
    Bc0=await VisitFirstHead(s,t.visit.visitId,clcrMerge?.source||n.zrodloWizyty,originals,Bcommit_scope,n.firstVisit);
`],
  [`t=await Bvisit_save(t,s,Bc0,new Date().toISOString());Bpz_pilnuj(Bpz_s);`,
   `t=await Bvisit_save(t,s,Bc0,new Date().toISOString());Bpz_pilnuj(Bpz_s);
if(clcrMerge&&(t.visit?.patientId!==s||t.visit.visitId!==n.firstVisit.visitId||
    !clcrMergeIdentity(t,clcrMerge.identity)))throw VisitChanged();
`],
  [rejection, rejection + fragment],
];

function transform(source, reverse) {
  if (hash(source) !== (reverse ? integrated : base)) throw new Error('Unexpected ClCr merge retry input');
  for (const [before, after] of (reverse ? changes.slice().reverse() : changes)) {
    const from = reverse ? after : before, to = reverse ? before : after;
    if (source.split(from).length !== 2) throw new Error('Unexpected ClCr merge retry hook: ' + from.slice(0, 70));
    source = source.replace(from, () => to);
  }
  if (hash(source) !== (reverse ? base : integrated)) throw new Error('Unexpected ClCr merge retry output');
  return source;
}
export function restoreClcrMergeRetryBaseline(source) {
  source = restoreVisitDobBaseline(source);
  return hash(source) === integrated ? transform(source, true) : source;
}
export function applyClcrMergeRetryDelta(source) { return applyVisitDobDelta(transform(source, false)); }

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.length > 1 || args.length && args[0] !== '--write') throw new Error('Usage: node tools/clcr-merge-retry-vault-delta.mjs [--write]');
  const vault = new URL('../vilda_vault.js', import.meta.url);
  const original = readFileSync(vault, 'utf8');
  const rebuilt = applyClcrMergeRetryDelta(restoreClcrMergeRetryBaseline(original));
  if (args.length) writeFileSync(vault, rebuilt);
  else if (rebuilt !== original) throw new Error('Regenerate the ClCr merge retry layer with --write');
}
