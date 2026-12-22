import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

// K13 in the patient chart: a corrected or removed measurement takes its certain
// copy in the intake history of the same visit with it.
const base = '9130a999038107e1c05c3ebd94b4e931fa4adc8d7e958d4ae3ef1169e315a922';
const integrated = '4f65fd7eb2a3ba5107bd521a236d8b429354891ccb848a08191e07d8e982752a';
const marker = 'function MeasurementIntakeCopy(';
const fragment = readFileSync(new URL('./intake-copy-correction-vault.fragment.txt', import.meta.url), 'utf8');
const hash = source => createHash('sha256').update(source).digest('hex');
const edits = [
  ['async function MeasurementTimeline(', fragment + '\nasync function MeasurementTimeline('],
  ['dateISO: group.day, current: group.current});',
   'dateISO: group.day, current: group.current,\n        intakeCopy: MeasurementIntakeCopy(head.payload, group).kind});'],
  [`    const result = edit ? MeasurementEdit(payload, selected, edit) : MeasurementRemove(record, selected);
`, `    // Only a reference from the chart proves that the doctor read there what happens to the copy.
    const copy = ref.intakeCopy === 'copy' ? MeasurementIntakeCopy(payload, selected).row : null;
    const measured = () => JSON.stringify([mr(payload.user), [].concat(payload.intake?.history || []).map(Me)]), before = measured();
    const result = edit ? MeasurementEdit(payload, selected, edit, copy) : MeasurementRemove(record, selected, copy);
    // The saved energy intake was calculated from the previous measurements.
    if (payload.intake?.estKcalPerDay != null && measured() !== before) payload.intake.estKcalPerDay = null;
`],
  ['function MeasurementEdit(payload, group, edit) {', 'function MeasurementEdit(payload, group, edit, copy) {'],
  [`    if (day) row.dateISO = day;
    else if (clearDay) delete row.dateISO;
  }
`, `    if (day) row.dateISO = day;
    else if (clearDay) delete row.dateISO;
  }
  // The copy keeps the shape written by the form: it gets no ID and no day of its own.
  if (copy) {
    dimensions(copy);
    if (age != null) {
      copy.ageMonths = age; copy.ageYears = age / 12;
      if (copy.months != null) copy.months = age;
      payload.intake.history.sort((a, b) => tn(a) - tn(b));
    }
    if (copy.dateISO && day) copy.dateISO = day;
    else if (clearDay) delete copy.dateISO;
  }
`],
  ['function MeasurementRemove(record, group) {', 'function MeasurementRemove(record, group, copy) {'],
  [`  for (const {list, row} of group.copies) list.splice(list.indexOf(row), 1);
`, `  for (const {list, row} of group.copies) list.splice(list.indexOf(row), 1);
  if (copy) payload.intake.history.splice(payload.intake.history.indexOf(copy), 1);
`],
];

function transform(source, reverse) {
  if (hash(source) !== (reverse ? integrated : base)) throw new Error('Unexpected intake copy correction vault source');
  for (const [before, after] of reverse ? edits.slice().reverse() : edits) {
    const from = reverse ? after : before, to = reverse ? before : after;
    if (source.split(from).length !== 2) throw new Error('Unexpected intake copy correction vault hook');
    source = source.replace(from, () => to);
  }
  if (hash(source) !== (reverse ? base : integrated)) throw new Error('Unexpected intake copy correction vault result');
  return source;
}

export function restoreIntakeCopyVaultBaseline(source) {
  return source.includes(marker) ? transform(source, true) : source;
}

export function applyIntakeCopyVaultDelta(source) {
  return transform(source, false);
}
