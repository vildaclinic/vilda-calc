import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

// P-BRAMA-WIEK-DZIEN. The outermost public vault layer, applied after P-ZGODNA-KOPIA: the
// question before a save (P14) compares the age and the day of a measurement too, also for
// the measurement of the latest visit, and recognizes a corrected measurement whose key
// changed. The copy in the estimated intake history then follows the row the form has.
const base = '1477a8f3d50b6040fbd6299dc8cddcaef5750c5f260a4a1b9507667077783cc4';
const integrated = '1d59720cccaa23b32260100bd3d5f601a4411b339f3dc7a3876ea5128486a1c6';
const marker = 'P-BRAMA-WIEK-DZIEN';
const fragment = readFileSync(new URL('./measurement-age-day-vault.fragment.txt', import.meta.url), 'utf8');
const hash = source => createHash('sha256').update(source).digest('hex');
const edits = [
  ['async function Bb6(t,e,n,r,o,Bdo,Bzr){',
    fragment + 'async function Bb6(t,e,n,r,o,Bdo,Bzr){'],
  ['if (!BbaJeden(Bb7(next), [payload, ...others].map(p => p?.advanced))) continue;',
    'if (![next, item.wZapisie].every(row => BbaJeden(Bb7(row), [payload, ...others].map(p => p?.advanced)))) continue;'],
  ['      else if (copy.uid || copy.dateISO) after.dateISO = next.dateISO;\n',
    '      else if (copy.uid || copy.dateISO) after.dateISO = next.dateISO;\n' +
    '      // The pair keeps one identifier: through it later corrections of the measurement reach the copy.\n' +
    '      if (next.uid && copy.uid && copy.uid === old.uid && !history.some(row => row !== copy && row.uid === next.uid)) after.uid = next.uid;\n'],
  ['Bb7(row) === Bb7(next)); // the row replaced below',
    'Bb7(row) === Bb7(item.wZapisie)); // the row replaced below'],
  ['qe(a[l]).concat(l==="advanced"&&pewnosc===2?BbaWizyta(a,p,e,n):[]).forEach(function(w){const S=Bb7(w);if(!S)return;const {z,F}=',
    'const since=MeasurementSavedSince(r,n,Bzr),rows=MeasurementHeadRows(a,l,d,p,since,l==="advanced"&&pewnosc===2?BbaWizyta(a,p,e,n):[]);rows.forEach(function(w){const S=Bb7(w);if(!S)return;let {z,F}='],
  ['if(!z&&!F){i.push({gdzie:l,rodzaj:"dodany",pomiar:w,...(l==="advanced"?BbaPunkt(w,e):{})});return}if(!F)return;\nconst hw=!Bb4(w,F)&&!!z&&Bb4(F,z),jeden=BbaJeden(S,[a[l],e[l],n&&n[l]]),ba=jeden&&BbaInny(w,F,z,pewnosc);\n',
    'const dodany=()=>{i.push({gdzie:l,rodzaj:"dodany",pomiar:w,...(l==="advanced"?BbaPunkt(w,e):{})})},opened=qe(n&&n[l]),former=!z&&!F&&MeasurementFormerKey(w,rows,opened,qe(e[l]));if(!z&&!F&&!former)return dodany();if(former){z=d[former];F=p[former]}if(!F)return;\nconst jeden=BbaJeden(S,[a[l],e[l],n&&n[l]]),corrected=z&&!MeasurementOwnUid(z).uid&&!!MeasurementOwnUid(w).uid,change=z?MeasurementForeignChange(w,z,F,since||corrected,jeden,MeasurementSame(z,w,F,opened,rows,qe(e[l]))):null;const ba=jeden&&BbaInny(w,F,z,pewnosc),pomiar=jeden?BbaZ(change?change.row:F,ba||change?.whole?w:F):w;if(former&&MeasurementLost(w,z,pomiar,since||corrected))return dodany();\n'],
  ['(hw||ba)&&i.push({gdzie:l,rodzaj:"zmieniony",pomiar:jeden?BbaZ(hw?w:F,ba?w:F):w,wZapisie:F})})});',
    '(change||ba)&&(change?.ask===false&&!ba?y:i).push({gdzie:l,rodzaj:"zmieniony",pomiar,wZapisie:F})})});'],
  ['if(!i.length&&!y.length)return null;let d="scal";',
    'if(!i.length&&!y.length)return null;if(o?.bezOkna&&!Bdo)throw MeasurementChangedElsewhere();let d="scal";'],
  ['headSavedAtISO:r.savedAtISO||null',
    'headSavedAtISO:r.updatedAtISO||r.savedAtISO||null'],
  ['Bb7(y[w])===Bb7(c.pomiar)){p=w;break}',
    'Bb7(y[w])===Bb7(c.wZapisie)){p=w;break}'],
];

function transform(source, reverse) {
  if (hash(source) !== (reverse ? integrated : base)) throw new Error('Unexpected measurement age and day vault input ' + hash(source));
  for (const [before, after] of reverse ? edits.slice().reverse() : edits) {
    const from = reverse ? after : before, to = reverse ? before : after;
    if (source.split(from).length !== 2) throw new Error('Unexpected measurement age and day vault hook ' + from.slice(0, 80));
    source = source.replace(from, () => to);
  }
  if (hash(source) !== (reverse ? base : integrated)) throw new Error('Unexpected measurement age and day vault output ' + hash(source));
  return source;
}

export function restoreMeasurementAgeDayVaultBaseline(source) {
  return source.includes(marker) ? transform(source, true) : source;
}

export function applyMeasurementAgeDayVaultDelta(source) {
  return transform(source, false);
}
