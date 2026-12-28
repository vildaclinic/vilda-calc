import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

// P-GH-KOREKTA-WIZYTY. The outermost public vault layer, applied after P-WIEK-KOSTNY-ODCZYT.
// A height, weight or age corrected on another device in the visit from which the form was
// opened is offered also when only a treatment point showed that measurement there.
// Reviewed in the readable fragment.
const base = '21260adf0960f1bce22580aa0e1f212d5a312e6df21b87ce996c278d3608db08';
const integrated = '6fad99c20b45844bd5e363eaaaedccce534df1f6869a0be9f574f91ce7ab47d8';
const hash = source => createHash('sha256').update(source).digest('hex');
const fragment = readFileSync(new URL('./gh-korekta-wizyty-vault.fragment.txt', import.meta.url), 'utf8');
const marker = 'P-GH-KOREKTA-WIZYTY';
const next = '// P-PARA-POMIARU (K13). When the doctor accepts measurements corrected elsewhere,';
const edits = [
  [next, fragment + next],
  ['pewnosc===2?BbaWizyta(a,p,e,n):[]', 'pewnosc===2?MeasurementVisitRows(a,p,e,n):[]'],
  ['...(l==="advanced"?BbaPunkt(w,e):{})', '...(l==="advanced"?{...BbaPunkt(w,e),...MeasurementVisitShown(w,e,n)}:{})'],
  ['  if (!last && !saved?.undated) return;\n  const changes = [], copies', '  if (!last && !saved?.undated && !(saved && MeasurementVisitStudied(items, base, head))) return;\n  const changes = [], copies'],
  // The study of that measurement goes with its correction, as for a row the form lists.
  ['MeasurementStudyAccept(e,p,a);', 'MeasurementStudyAccept(e,p,a,n);'],
  ['function MeasurementStudyAccept(payload, items, head) {', 'function MeasurementStudyAccept(payload, items, head, base) {'],
  ["    if (!row) continue;\n    const before = MeasurementStudyFacts(payload, row);\n",
    "    const before = row ? MeasurementStudyFacts(payload, row) : gdzie === 'advanced' && rodzaj === 'dodany' && MeasurementVisitCorrected(base, pomiar, head);\n    if (!before) continue;\n"],
  ['(BbaLata(row) === null ? before.years : null)', '(row && BbaLata(row) === null ? before.years : null)'],
];

function transform(source, reverse) {
  if (hash(source) !== (reverse ? integrated : base)) throw new Error('Unexpected GH visit correction vault input ' + hash(source));
  for (const [before, after] of reverse ? edits.slice().reverse() : edits) {
    const from = reverse ? after : before, to = reverse ? before : after;
    if (source.split(from).length !== 2) throw new Error('Unexpected GH visit correction vault hook ' + from.slice(0, 80));
    source = source.replace(from, () => to);
  }
  if (hash(source) !== (reverse ? base : integrated)) throw new Error('Unexpected GH visit correction vault output ' + hash(source));
  return source;
}

export function restoreGhVisitCorrectionVaultBaseline(source) {
  return source.includes(marker) ? transform(source, true) : source;
}

export function applyGhVisitCorrectionVaultDelta(source) {
  return transform(source, false);
}
