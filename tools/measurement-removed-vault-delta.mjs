import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

// P-BRAMA-USUNIETY. The outermost public vault layer, applied after P-BRAMA-DWA-OKNA: the
// question before a save (P14) also covers a measurement deleted elsewhere.
const base = '7a4060ab3eb566a676e4c4cbd5cdae3a766fdc38de3c9972b8a4279362d1ce57';
const integrated = '56548c894e1372635f10a0ef5ade44fc1fe6f92cd85b2b1b81d3f8eb33dbe486';
const marker = 'P-BRAMA-USUNIETY';
const fragment = readFileSync(new URL('./measurement-removed-vault.fragment.txt', import.meta.url), 'utf8');
const hash = source => createHash('sha256').update(source).digest('hex');
const edits = [
  ['// A save without its form on screen', fragment + '// A save without its form on screen'],
  // An accepted removal is not a row the doctor took from the record.
  ['l&&l.gdzie&&(c[l.gdzie+"|"+Bb7(l.pomiar)]=!0)', 'l&&l.gdzie&&l.rodzaj!=="usuniety"&&(c[l.gdzie+"|"+Bb7(l.pomiar)]=!0)'],
  ['&&{wBazie:MeasurementStated(w,a,l),[MeasurementOpened]:z})})})});if(!i.length&&!y.length)return completed.length?',
    '&&{wBazie:MeasurementStated(w,a,l),[MeasurementOpened]:z})})});i.push(...MeasurementRemovedElsewhere(r,l,n,e,Bzr,i.concat(y)))});await MeasurementRemovedCertain(t,r,n,e,Bzr,i);if(!i.length&&!y.length)return completed.length?'],
  // Without an answer from the doctor the deleted measurement stays too.
  ['...MeasurementUnanswered(i))', '...MeasurementUnanswered(i).filter(c=>c.rodzaj!=="usuniety"))'],
  ['BpaKopie(e,p,[a,n]);MeasurementStudyAccept(e,p,a,n);p.forEach(function(c){const l=c.gdzie;',
    'const removed=p.filter(c=>c.rodzaj==="usuniety"),kept=p.filter(c=>!removed.includes(c));BpaKopie(e,kept,[a,n]);MeasurementStudyAccept(e,p,a,n);MeasurementRemoveAccepted(e,removed,a);kept.forEach(function(c){const l=c.gdzie;'],
  // Its bone age (P-WIEK-KOSTNY-ODCZYT) goes with it, as after „Usuń pomiar”.
  ["    const row = gdzie === 'advanced' && rodzaj === 'zmieniony' &&\n", "    const row = gdzie === 'advanced' && rodzaj !== 'dodany' &&\n"],
  ['changes.push({before, after: {month: tn(pomiar), day: pomiar.dateISO || null, uid: pomiar.uid || null,\n',
    "changes.push({before, after: rodzaj === 'usuniety' ? null : {month: tn(pomiar), day: pomiar.dateISO || null, uid: pomiar.uid || null,\n"],
  ['const named = changes.filter(({before, after}) => after.years !== null &&', 'const named = changes.filter(({before, after}) => after && after.years !== null &&'],
  ['return{gdzie:c.gdzie,pomiar:c.pomiar,...(c.kopia', 'return{gdzie:c.gdzie,pomiar:c.pomiar,...(c.rodzaj==="usuniety"&&{rodzaj:c.rodzaj}),...(c.kopia'],
];

function transform(source, reverse) {
  if (hash(source) !== (reverse ? integrated : base)) throw new Error('Unexpected removed measurement vault input ' + hash(source));
  for (const [before, after] of reverse ? edits.slice().reverse() : edits) {
    const from = reverse ? after : before, to = reverse ? before : after;
    if (source.split(from).length !== 2) throw new Error('Unexpected removed measurement vault hook ' + from.slice(0, 80));
    source = source.replace(from, () => to);
  }
  if (hash(source) !== (reverse ? base : integrated)) throw new Error('Unexpected removed measurement vault output ' + hash(source));
  return source;
}

export function restoreMeasurementRemovedVaultBaseline(source) {
  return source.includes(marker) ? transform(source, true) : source;
}

export function applyMeasurementRemovedVaultDelta(source) {
  return transform(source, false);
}
