import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

// P-BRAMA-USUNIETY. The outermost public vault layer, applied after P-BRAMA-DWA-OKNA: the
// question before a save (P14) also covers a measurement deleted elsewhere.
const base = 'd93b586fae2acf945163b6db5616e92661db487e01096d7546798317a610b0ff';
const integrated = '9b57f9765f0fa5bbdd60f7a39657024d91207cf8c1ea537a82972a829236abad';
const marker = 'P-BRAMA-USUNIETY';
const fragment = readFileSync(new URL('./measurement-removed-vault.fragment.txt', import.meta.url), 'utf8');
const hash = source => createHash('sha256').update(source).digest('hex');
const edits = [
  ['// A save without its form on screen', fragment + '// A save without its form on screen'],
  // An accepted removal is not a row the doctor took from the record.
  ['l&&l.gdzie&&(c[l.gdzie+"|"+Bb7(l.pomiar)]=!0)', 'l&&l.gdzie&&l.rodzaj!=="usuniety"&&(c[l.gdzie+"|"+Bb7(l.pomiar)]=!0)'],
  ['&&{wBazie:MeasurementStated(w,a,l)})})})});if(!i.length&&!y.length)return null;',
    '&&{wBazie:MeasurementStated(w,a,l)})})});i.push(...MeasurementRemovedElsewhere(r,l,n,e,Bzr,i.concat(y)))});if(!i.length&&!y.length)return null;'],
  ['let d="scal";if(i.length&&Bb9&&!Bdo)', 'let d="scal",removal=!1;if(i.length&&Bb9&&!Bdo)'],
  ['l==="nadpisz"||l==="anuluj"||l==="scal"?d=l:d="scal"}catch{d="scal"}\n',
    'l==="nadpisz"||l==="anuluj"||l==="scal"?(d=l,removal=l==="scal"):d="scal"}catch{d="scal"}\n' +
    '// Without an answer from the doctor the measurement stays, as before.\n' +
    'if(!removal&&d==="scal"){i.splice(0,i.length,...i.filter(c=>c.rodzaj!=="usuniety"));if(!i.length&&!y.length)return null}\n'],
  ['BpaKopie(e,p,[a,n]);p.forEach(function(c){const l=c.gdzie;',
    'const removed=p.filter(c=>c.rodzaj==="usuniety"),kept=p.filter(c=>!removed.includes(c));BpaKopie(e,kept,[a,n]);MeasurementRemoveAccepted(e,removed,a);kept.forEach(function(c){const l=c.gdzie;'],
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
