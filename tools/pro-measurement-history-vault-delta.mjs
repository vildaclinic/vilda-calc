import {applyProGrowthVaultDelta, restoreProGrowthVaultBaseline} from './pro-growth-vault-delta.mjs';
import {createHash} from 'node:crypto';
import {readFileSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const base = '523655d81498baae4af7273dec188518ec40ebaa5af47ab8e9979779685300ec';
const integrated = '9116a5bde57a65bde2fb5128576fe19ac74ba188b4988d23d62c41fa3eaf877b';
const hash = source => createHash('sha256').update(source).digest('hex');
const helpers = readFileSync(new URL('./pro-measurement-history-vault.fragment.txt', import.meta.url), 'utf8');

// Keep the signed, reversible layers for the previous measurement editor and
// DOB update intact. Bind each adjustment to one exact occurrence in the vault.
const changes = [
  ['function Sr(t){var e=t&&t.advanced&&t.advanced.data;if(e&&Array.isArray(e.measurements)&&e.measurements.length)return e.measurements;var n=t&&t.growthBasic&&t.growthBasic.data;return n&&Array.isArray(n.measurements)&&n.measurements.length?n.measurements:e&&Array.isArray(e.measurements)?e.measurements:n&&Array.isArray(n.measurements)?n.measurements:null}function br(t){var e=[],n=t&&t.advanced&&t.advanced.data;n&&Array.isArray(n.measurements)&&e.push(n.measurements);var r=t&&t.growthBasic&&t.growthBasic.data;return r&&Array.isArray(r.measurements)&&e.push(r.measurements),e}',
    '\n' + helpers],
  ['e.growthBasic&&e.growthBasic.data&&Array.isArray(e.growthBasic.data.measurements)&&r.push({rows:e.growthBasic.data.measurements,gh:!1});',
    'MeasurementUseBasic()&&e.growthBasic&&e.growthBasic.data&&Array.isArray(e.growthBasic.data.measurements)&&r.push({rows:e.growthBasic.data.measurements,gh:!1});'],
  ['A&&typeof A[k]=="number"&&isFinite(A[k])?A[k]:null', 'MeasurementUseBasic()&&A&&typeof A[k]=="number"&&isFinite(A[k])?A[k]:null'],
  ['  const key = mr(payload.user);\n  if (key !== null) {',
    `  const key = mr(payload.user);
  if (!MeasurementUseBasic()) MeasurementCurrentGroup(payload, key, identified, newGroup);
  else if (key !== null) {`],
  ['      MeasurementSessions.set(rowRef, session);',
    `      MeasurementSessions.set(rowRef, session);
      MeasurementModes.set(rowRef, MeasurementMode());`],
  ['  const expected = {isCurrent: () => CareTplAssertNetworkSession(session) && (!isCurrent || isCurrent())};',
    `  const mode = MeasurementModes.get(reference) || MeasurementMode();
  const expected = {isCurrent: () => {
    MeasurementCheckMode(mode);
    return CareTplAssertNetworkSession(session) && (!isCurrent || isCurrent());
  }};`],
  ['    const selected = MeasurementSelect(head, ref);',
    `    if (MeasurementIncomplete(payload)) throw Object.assign(
      new Error('Najpierw wybierz „Sprawdź pomiary” w Historii i rozstrzygnij wcześniejsze wpisy.'),
      {code:'MEASUREMENT_AMBIGUOUS'});
    const selected = MeasurementSelect(head, ref);`],
  ['  const age = Number.isFinite(edit.ageMonths) ? Math.round(edit.ageMonths) : null;\n  const day = MeasurementDay(edit.dateISO);',
    `  const day = MeasurementDay(edit.dateISO);
  const age = MeasurementEditedAge(payload, group, edit, day);
  const clearDay = MeasurementMode() === 'pro' && edit.dateISO === null;`],
  ['    if (day) row.dateISO = day;',
    `    if (day) row.dateISO = day;
    else if (clearDay) delete row.dateISO;`],
  ['    if (day) user.measuredAtISO = day;',
    `    if (day) user.measuredAtISO = day;
    else if (clearDay) delete user.measuredAtISO;
    if (MeasurementMode() === 'pro') user.measurementUid = uid || 'm-' + ne();`],
  ['    vr(user, tn(latest));',
    `    MeasurementPromotion(history, group, user, latest);
    vr(user, tn(latest));`],
  ['    payload?.user && mr(payload.user) === k && (!knownDay || dz(payload.user.measuredAtISO) === knownDay));',
    `    payload?.user && mr(payload.user) === k && (!knownDay || dz(payload.user.measuredAtISO) === knownDay)
      && (MeasurementUseBasic() || (A.uid && MeasurementCurrentUid(payload) === A.uid)));`],
  ['async function qo(t){const measurementSession=CareTplCaptureNetworkSession();',
    'async function qo(t){const measurementSession=CareTplCaptureNetworkSession(),measurementMode=MeasurementMode();'],
  ['try{n=await ct(t)}catch{n=null}if(n&&Array.isArray(n.snapshots)){for(var r=n.snapshots.slice()',
    'try{n=await ct(t)}catch{n=null}if(measurementMode!==MeasurementMode())throw VisitChanged();if(n&&Array.isArray(n.snapshots)){for(var r=n.snapshots.slice()'],
  ['if(dt>0&&P.height!=null)', 'if(!MeasurementIncomplete(s?.payload)&&dt>0&&P.height!=null)'],
  ['if(_t.length>=2){var ce=Vr(_t,t)', 'if(!MeasurementIncomplete(s?.payload)&&_t.length>=2){var ce=Vr(_t,t)'],
  ['Object.defineProperty(Qout, "clinicalMeasurements", {value: Qt, enumerable: false});',
    `CareTplAssertNetworkSession(measurementSession);
if (measurementMode !== MeasurementMode()) throw VisitChanged();
const reviewRequired = MeasurementIncomplete(s?.payload);
Object.defineProperty(Qout, "clinicalMeasurements", {value: reviewRequired ? [] : Qt, enumerable: false});
if (reviewRequired) Object.defineProperty(Qout, "growthHistoryReviewRequired", {value:true, enumerable:false});`],
];

function transform(source, reverse) {
  if (hash(source) !== (reverse ? integrated : base)) throw new Error('Unexpected PRO measurement history vault input');
  for (const [before, after] of (reverse ? changes.slice().reverse() : changes)) {
    const from = reverse ? after : before, to = reverse ? before : after;
    if (source.split(from).length !== 2) throw new Error('Unexpected PRO measurement history hook ' + from.slice(0, 100));
    source = source.replace(from, () => to);
  }
  if (hash(source) !== (reverse ? base : integrated)) throw new Error('Unexpected PRO measurement history output ' + hash(source));
  return source;
}
export function restoreProMeasurementHistoryBaseline(source) {
  source = restoreProGrowthVaultBaseline(source);
  return hash(source) === integrated ? transform(source, true) : source;
}
export function applyProMeasurementHistoryDelta(source) {
  return applyProGrowthVaultDelta(transform(source, false));
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const vault = new URL('../vilda_vault.js', import.meta.url);
  const input = readFileSync(vault, 'utf8');
  const rebuilt = applyProMeasurementHistoryDelta(restoreProMeasurementHistoryBaseline(input));
  if (process.argv[2] === '--write') writeFileSync(vault, rebuilt);
  else if (rebuilt !== input) throw new Error('Regenerate the PRO measurement history vault with --write');
}
