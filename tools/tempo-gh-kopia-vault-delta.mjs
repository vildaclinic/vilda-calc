import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { applyBoneAgeWriteVaultDelta, restoreBoneAgeWriteVaultBaseline } from './wiek-kostny-zapis-vault-delta.mjs';

// P-TEMPO-GH-KOPIA. The outermost public vault layer, applied after the
// session-restore layer. It replaces the tempoMeasurements span that
// tempo-vault-delta.mjs inserted and the lines of the Historia timeline listed
// below, and restores the previous image byte for byte. The tempoMeasurements
// implementation is reviewed in the readable fragment.
const base = 'aef299c5de3501166c51c7de92916f15081d31ab0c611532d5915d4ba93b6a05';
const integrated = '9130a999038107e1c05c3ebd94b4e931fa4adc8d7e958d4ae3ef1169e315a922';
const hash = source => createHash('sha256').update(source).digest('hex');
const read = name => readFileSync(new URL(name, import.meta.url), 'utf8');
const previous = read('./tempo-vault-history.fragment.txt');
const current = read('./tempo-gh-kopia-vault.fragment.txt');
const marker = 'P-TEMPO-GH-KOPIA';
// Historia: a treatment record that a manual row represents is not shown again as
// a separate read-only reading or chart point, and the row shows its bone age. A
// record with a height or weight the row lacks stays visible, as before; its chart
// point takes the other values and the month from the row. Nothing changes for a
// patient without treatment records, for the Free calculator and for a UID that
// several rows of one history list share by mistake.
const edits = [
  [previous, current],
  ['  const therapy = MeasurementUseBasic() ? [] : v.VildaGrowthHistory.tempoMeasurements(head.payload).filter(p => p.ghId);\n',
    '  const copied = new Map();\n' +
    '  const observations = MeasurementUseBasic() ? [] : v.VildaGrowthHistory.tempoMeasurements(head.payload, copied);\n' +
    '  const treated = !MeasurementUseBasic() && Array.isArray(head.payload.ghTherapyPoints) && head.payload.ghTherapyPoints.length > 0;\n' +
    '  const shared = groups.filter(({copies}) => {\n' +
    '    const lists = copies.map(copy => copy.list).filter(list => list !== head.payload.intake?.history);\n' +
    '    return new Set(lists).size < lists.length;\n' +
    '  });\n' +
    '  const represented = new Set([...copied.values()].filter(({row}) => !shared.some(group => group.uid === row.uid))\n' +
    '    .map(copy => copy.key));\n' +
    '  const therapy = observations.filter(p => p.ghId);\n'],
  ['    for (const gh of linked) rows.push({...point,...gh});\n',
    '    // P-TEMPO-GH-KOPIA: a treatment record without its own bone age must not show another one\'s.\n' +
    '    for (const gh of linked) rows.push({...point,boneAgeYears:null,...gh});\n'],
  ['    if (!matches.length) { if (!linked.length) rows.push(point); continue; }\n',
    '    // P-TEMPO-GH-KOPIA: the manual row already shows a treatment point it represents.\n' +
    '    if (!matches.length) { if (!linked.length && !represented.has(point.rowKey)) rows.push(point); continue; }\n'],
  ['      if (matches.length > 1) {\n' +
    '        const boneAge = group.copies.find(copy => Number.isFinite(copy.row.boneAgeYears) && copy.row.boneAgeYears > 0);\n' +
    '        event.boneAgeYears = boneAge?.row.boneAgeYears ?? null;\n' +
    '      }\n',
    '      // The bone age of this measurement, as in the patient record: the row\'s own\n' +
    '      // value, then the one its treatment point carries. A chart point may merge\n' +
    '      // several measurements, so it answers only for an unlisted single row. Without\n' +
    '      // treatment records, or with several rows of one list under one UID, as before.\n' +
    '      if (treated && !shared.includes(group)) {\n' +
    '        const own = group.copies.find(({row}) => Number.isFinite(row.boneAgeYears) && row.boneAgeYears > 0 && row.boneAgeYears <= 20);\n' +
    '        const same = observations.filter(p => !p.ghId && (group.uid ? p.uid === group.uid\n' +
    '          : !p.uid && Me(p) === group.key && MeasurementDay(p.dateISO) === group.day));\n' +
    '        event.boneAgeYears = own ? own.row.boneAgeYears : same.length === 1 ? same[0].boneAgeYears ?? null\n' +
    '          : (group.uid || !same.length) && matches.length === 1 ? point.boneAgeYears ?? null : null;\n' +
    '      } else if (matches.length > 1) {\n' +
    '        const boneAge = group.copies.find(copy => Number.isFinite(copy.row.boneAgeYears) && copy.row.boneAgeYears > 0);\n' +
    '        event.boneAgeYears = boneAge?.row.boneAgeYears ?? null;\n' +
    '      }\n'],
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
  // The note of a treatment point stays with its row, also after the month of the row
  // was corrected. Its own month is kept for hiding older notes of the same dose.
  ['s.payload.ghTherapyPoints:[];for(let D=0;D<S.length;D+=1){const k=S[D];',
    's.payload.ghTherapyPoints:[];\n' +
    '// P-TEMPO-GH-KOPIA: the note of a treatment point stays with the row the point belongs to.\n' +
    'const GhCopied=new Map;MeasurementUseBasic()||v.VildaGrowthHistory.tempoMeasurements(s?.payload,GhCopied);\n' +
    'for(let D=0;D<S.length;D+=1){const k=S[D],GhRow=GhCopied.get(k)?.row.ageMonths;'],
  ['linkedAgeMonths:q,clinicalDateISO:null,medication:{action:pt,doseNum:k.dose,doseUnit:ue},labResult:null,_ghFromPoint:!0})',
    'linkedAgeMonths:GhRow??q,clinicalDateISO:null,medication:{action:pt,doseNum:k.dose,doseUnit:ue},labResult:null,_ghFromPoint:!0,' +
    '...(GhRow!=null&&GhRow!==q?{_ghPointAgeMonths:q}:{})})'],
  ['function MeasurementTimelineVelocity(rows, dots, payload) {\n',
    '// P-TEMPO-GH-KOPIA: the chart and the trajectory of the record. A treatment point with\n' +
    '// a height or weight its row lacks keeps its own entry in Historia. Its dot is still the\n' +
    '// measurement of the row, so the rest comes from the row, also after it was corrected.\n' +
    'function MeasurementChartDots(dots, rows, payload) {\n' +
    '  const copied = new Map();\n' +
    '  if (!MeasurementUseBasic()) v.VildaGrowthHistory.tempoMeasurements(payload, copied);\n' +
    '  return dots.filter(dot => rows.some(row => row.rowKey === dot.rowKey)).map(dot => {\n' +
    '    const own = new Set(rows.includes(dot) ? [...copied.values()].filter(copy => copy.dot === dot.rowKey).map(copy => copy.row) : []);\n' +
    '    if (own.size !== 1) return dot;\n' +
    '    const {ageMonths, height = null, weight = null} = [...own][0];\n' +
    '    const chart = {...dot, ageMonths, ageYears: ageMonths / 12, height: height ?? dot.height, weight: weight ?? dot.weight};\n' +
    '    chart.bmi = chart.height && chart.weight ? Math.round(chart.weight / Math.pow(chart.height / 100, 2) * 10) / 10 : null;\n' +
    '    return chart;\n' +
    '  }).sort((a,b) => b.ageMonths - a.ageMonths);\n' +
    '}\n' +
    'function MeasurementTimelineVelocity(rows, dots, payload) {\n'],
  ['{value: reviewRequired ? [] : Qt, enumerable: false}',
    '{value: reviewRequired ? [] : MeasurementChartDots(Qt, rows, s?.payload), enumerable: false}'],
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
  source = restoreBoneAgeWriteVaultBaseline(source);
  return source.includes(marker) ? transform(source, true) : source;
}

export function applyTempoGhCopyVaultDelta(source) {
  return applyBoneAgeWriteVaultDelta(transform(source, false));
}
