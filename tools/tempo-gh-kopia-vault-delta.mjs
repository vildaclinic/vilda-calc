import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

// P-TEMPO-GH-KOPIA. The outermost public vault layer, applied after the
// session-restore layer. It replaces the tempoMeasurements span that
// tempo-vault-delta.mjs inserted and the lines of the Historia timeline listed
// below, and restores the previous image byte for byte. The tempoMeasurements
// implementation is reviewed in the readable fragment.
const base = 'aef299c5de3501166c51c7de92916f15081d31ab0c611532d5915d4ba93b6a05';
const integrated = 'fc4c4f1d2d5f099b02e8134f488b05d0007195edbdfd3de8a036183995b13526';
const hash = source => createHash('sha256').update(source).digest('hex');
const read = name => readFileSync(new URL(name, import.meta.url), 'utf8');
const previous = read('./tempo-vault-history.fragment.txt');
const current = read('./tempo-gh-kopia-vault.fragment.txt');
const marker = 'P-TEMPO-GH-KOPIA';
// Historia: a treatment record that a manual row represents is not shown again as
// a separate read-only reading or chart point, and the row shows its bone age.
const edits = [
  [previous, current],
  ['  const therapy = MeasurementUseBasic() ? [] : v.VildaGrowthHistory.tempoMeasurements(head.payload).filter(p => p.ghId);\n',
    '  const copied = new Set();\n' +
    '  const observations = MeasurementUseBasic() ? [] : v.VildaGrowthHistory.tempoMeasurements(head.payload, copied);\n' +
    '  const therapy = observations.filter(p => p.ghId);\n'],
  ['    for (const gh of linked) rows.push({...point,...gh});\n',
    '    // P-TEMPO-GH-KOPIA: a treatment record without its own bone age must not show another one\'s.\n' +
    '    for (const gh of linked) rows.push({...point,boneAgeYears:null,...gh});\n'],
  ['    if (!matches.length) { if (!linked.length) rows.push(point); continue; }\n',
    '    // P-TEMPO-GH-KOPIA: the manual row already shows a treatment point it represents.\n' +
    '    if (!matches.length) { if (!linked.length && !copied.has(point.rowKey)) rows.push(point); continue; }\n'],
  ['      if (matches.length > 1) {\n' +
    '        const boneAge = group.copies.find(copy => Number.isFinite(copy.row.boneAgeYears) && copy.row.boneAgeYears > 0);\n' +
    '        event.boneAgeYears = boneAge?.row.boneAgeYears ?? null;\n' +
    '      }\n',
    '      // The bone age of this measurement, as in the patient record: the row\'s own\n' +
    '      // value, then the one its treatment point carries. A chart point may merge\n' +
    '      // several measurements, so it answers only for an unlisted single row and,\n' +
    '      // as before, for damaged data where several rows share one UID.\n' +
    '      const own = group.copies.find(copy => Number.isFinite(copy.row.boneAgeYears) && copy.row.boneAgeYears > 0);\n' +
    '      const same = observations.filter(p => !p.ghId && (group.uid ? p.uid === group.uid\n' +
    '        : !p.uid && Me(p) === group.key && MeasurementDay(p.dateISO) === group.day));\n' +
    '      event.boneAgeYears = own ? own.row.boneAgeYears : same.length === 1 ? same[0].boneAgeYears ?? null\n' +
    '        : (group.uid || !same.length) && matches.length === 1 ? point.boneAgeYears ?? null : null;\n'],
  ['  for (const dot of dots) {\n    const matches = rows.filter(row => row.rowKey === dot.rowKey);\n',
    '  // P-TEMPO-GH-KOPIA: one dot can stand for several measurements. The bone age of a\n' +
    '  // manual row, its own or its treatment point\'s, goes first; the latest day when rows\n' +
    '  // differ. Treatment records alone answer only when they agree. A patient without\n' +
    '  // treatment records keeps the dot as it was.\n' +
    '  const treated = !MeasurementUseBasic() && Array.isArray(payload?.ghTherapyPoints) && payload.ghTherapyPoints.length > 0;\n' +
    '  for (const dot of dots) {\n    const matches = rows.filter(row => row.rowKey === dot.rowKey);\n' +
    '    if (treated && matches.length) {\n' +
    '      const known = matches.filter(row => row.boneAgeYears > 0);\n' +
    '      const own = known.filter(row => row.rowRef).sort((a,b) => (b.dateISO || \'\').localeCompare(a.dateISO || \'\'))[0];\n' +
    '      dot.boneAgeYears = own ? own.boneAgeYears : new Set(known.map(row => row.boneAgeYears)).size === 1 ? known[0].boneAgeYears : null;\n' +
    '    }\n'],
  ['{value: reviewRequired ? [] : Qt, enumerable: false}',
    '{value: reviewRequired ? [] : Qt.filter(dot => rows.some(row => row.rowKey === dot.rowKey)), enumerable: false}'],
];

function transform(source, reverse) {
  if (hash(source) !== (reverse ? integrated : base)) throw new Error('Unexpected GH copy tempo vault input ' + hash(source));
  for (const [before, after] of reverse ? edits.slice().reverse() : edits) {
    const from = reverse ? after : before, to = reverse ? before : after;
    if (source.split(from).length !== 2) throw new Error('Unexpected GH copy tempo vault hook ' + from.slice(0, 80));
    source = source.replace(from, () => to);
  }
  if (hash(source) !== (reverse ? base : integrated)) throw new Error('Unexpected GH copy tempo vault output ' + hash(source));
  return source;
}

export function restoreTempoGhCopyVaultBaseline(source) {
  return source.includes(marker) ? transform(source, true) : source;
}

export function applyTempoGhCopyVaultDelta(source) {
  return transform(source, false);
}
