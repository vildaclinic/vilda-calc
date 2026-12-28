import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

// P-LACZENIE-POMIAROW (owner's decisions of 2026-12-24). A public vault layer
// applied after P-BRAMA-WIEK-DZIEN: in PRO, merging two cards of one patient (Bsc2) and the
// protection of earlier rows at a save (BAK_legacyNo) no longer double older measurements
// without an identifier of their own, and whatever names a merged measurement follows it (Bsc1, Bpz_zapisWSesji).
// Free keeps its keys. The rule is in the readable fragment.
const base = '1d59720cccaa23b32260100bd3d5f601a4411b339f3dc7a3876ea5128486a1c6';
const integrated = 'e22659f88193729eec7c867d0653868a62b8f125eeb1ec2dd05f0e7f34fd9616';
const marker = 'P-LACZENIE-POMIAROW';
const fragment = readFileSync(new URL('./laczenie-pomiarow-vault.fragment.txt', import.meta.url), 'utf8');
const hash = source => createHash('sha256').update(source).digest('hex');
const edits = [
  ['function GrowthMergeKey(row) {\n' +
   '  // Unlinked observations are not interchangeable, even on the same day.\n' +
   "  return row?.uid ? 'uid:' + row.uid : Symbol();\n" +
   '}\n', fragment],
  ['function Bsc2(t,e){const n=', 'function Bsc2(t,e,merge){const n='],
  ['r=e&&typeof e=="object"?e:null,o={rows:0,points:0};if(!r)return{payload:n,stats:o};',
   'r=e&&typeof e=="object"?{...e}:null,o={rows:0,points:0};if(!r)return{payload:n,stats:o};' +
   'const merge=GrowthMerge(n,r),{links}=merge;'],
  ['GrowthTables().forEach(function(c){const l=Bsc2(n[c]&&typeof n[c]=="object"?n[c]:{},r[c]&&typeof r[c]=="object"?r[c]:null);',
   'GrowthTables().forEach(function(c){const l=Bsc2(n[c]&&typeof n[c]=="object"?n[c]:{},r[c]&&typeof r[c]=="object"?r[c]:null,merge);'],
  ['o.rows+=l.added}),["ghTherapyPoints",', 'o.rows+=l.added}),GrowthRelinked(n,links),GrowthRelinked(r,links),["ghTherapyPoints",'],
  ['const a={};n.data.measurements.forEach(function(l){l&&(a[MeasurementUseBasic()?String(l.ageMonths)+"|"+String(l.height)+"|"+String(l.weight):GrowthMergeKey(l)]=!0)});let s=0;' +
   'o.forEach(function(l){const y=MeasurementUseBasic()?String(l.ageMonths)+"|"+String(l.height)+"|"+String(l.weight):GrowthMergeKey(l);a[y]||(a[y]=!0,n.data.measurements.push(JSON.parse(JSON.stringify(l))),s+=1)});',
   'const a={};n.data.measurements.forEach(function(l){l&&(a[String(l.ageMonths)+"|"+String(l.height)+"|"+String(l.weight)]=!0)});let s=0;' +
   '(MeasurementUseBasic()?o.filter(function(l){const y=String(l.ageMonths)+"|"+String(l.height)+"|"+String(l.weight);return!a[y]&&(a[y]=!0)}):' +
   'GrowthMissingRows(n.data.measurements,o.filter(function(l,k){return!l.uid||o.findIndex(function(y){return y.uid===l.uid})===k}),merge))' +
   '.forEach(function(l){n.data.measurements.push(JSON.parse(JSON.stringify(l))),s+=1});'],
  ['c&&c.ghSync!==!0&&(a[MeasurementUseBasic()?String(c.ageMonths)+"|"+String(c.height):GrowthMergeKey(c)]=!0)',
   'c&&c.ghSync!==!0&&(a[String(c.ageMonths)+"|"+String(c.height)]=!0)'],
  ['const i=qe(e).filter(function(c){return!a[MeasurementUseBasic()?String(c.ageMonths)+"|"+String(c.height):GrowthMergeKey(c)]});',
   'const i=MeasurementUseBasic()?qe(e).filter(function(c){return!a[String(c.ageMonths)+"|"+String(c.height)]}):GrowthMissingRows(qe(n),qe(e),Ba1?.merge);'],
  ['_=no(t.advanced,E?E.advanced:null,{force:Ba2,noUnion:!!(Bc1&&Bc1.decyzja==="nadpisz")});if(_.acted){t.advanced=_.advanced;',
   'growthMerge=GrowthMerge(t,E),_=no(t.advanced,E?E.advanced:null,{force:Ba2,noUnion:!!(Bc1&&Bc1.decyzja==="nadpisz"),merge:growthMerge});' +
   'GrowthRelinked(t,growthMerge.links);if(_.acted){t.advanced=_.advanced;'],
  // In PRO GrowthRejoin has already decided which older rows of the target stay.
  ['if (wZapisie.some(ten) || wBazie.some(ten)) return;', 'if ((w.uid || MeasurementUseBasic()) && (wZapisie.some(ten) || wBazie.some(ten))) return;'],
  // A row of the form completed from the target is reported too: the page then shows what was saved.
  ['const i=[],y=[];if(Bdo)Bdo_dopisz(i,e,n,a),Bdo_sekcje(e,n,a);else ',
   'const i=[],y=[],completed=[];if(Bdo){const h=GrowthRejoin(e,n,a,completed);Bdo_dopisz(i,e,n,h);Bdo_sekcje(e,n,h)}else '],
  ['if(!i.length&&!y.length)return null;', 'if(!i.length&&!y.length)return completed.length?{decyzja:"scal",liczba:0,wiersze:completed}:null;'],
  ['return{gdzie:c.gdzie,pomiar:c.pomiar,...(c.kopia&&{kopia:c.kopia})}})}}', 'return{gdzie:c.gdzie,pomiar:c.pomiar,...(c.kopia&&{kopia:c.kopia})}}).concat(completed)}}'],
];

function transform(source, reverse) {
  if (hash(source) !== (reverse ? integrated : base)) throw new Error('Unexpected measurement merge vault input ' + hash(source));
  for (const [before, after] of reverse ? edits.slice().reverse() : edits) {
    const from = reverse ? after : before, to = reverse ? before : after;
    if (source.split(from).length !== 2) throw new Error('Unexpected measurement merge vault hook ' + from.slice(0, 80));
    source = source.replace(from, () => to);
  }
  if (hash(source) !== (reverse ? base : integrated)) throw new Error('Unexpected measurement merge vault output ' + hash(source));
  return source;
}

export function restoreMeasurementMergeVaultBaseline(source) {
  return source.includes(marker) ? transform(source, true) : source;
}

export function applyMeasurementMergeVaultDelta(source) {
  return transform(source, false);
}
