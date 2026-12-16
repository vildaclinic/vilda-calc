import { applyVisitCorrectionDelta, restoreVisitCorrectionBaseline } from './visit-correction-vault-delta.mjs';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const base = '9db5e4371c51402389e4cd5f555f07dbd2310664499764cfefcc84e6ba007c2a';
const integrated = '471104f43bc4936bd9875d3b4c584e9c1ec2d299641900b057091e55843d06c1';
const hash = value => createHash('sha256').update(value).digest('hex');
const fragment = '\n' + readFileSync(new URL('./measurement-history-vault.fragment.txt', import.meta.url), 'utf8') + '\n';

// Exact, reversible replacements of the former minified ID/key matching loops.
// The numerical growth projection and the native workspace are unchanged.
const changes = [
  ["return Bzw_podBlokada(t, function () { return Bzw_edytujPomiar(t, e, n); }, o);",
    "return MeasurementMutation(t, e, n || {}, o);"],
  ["return Bzw_podBlokada(t, function () { return Bzw_usunPomiar(t, e); }, o);",
    "return MeasurementMutation(t, e, null, o);"],
  ["function Ir(t){if(Array.isArray(t))for(var e=0;e<t.length;e+=1){var n=t[e];n&&typeof n==\"object\"&&!(typeof n.uid==\"string\"&&n.uid)&&(n.uid=\"m-\"+ne())}}function Or(t,e){if(!Array.isArray(t)||!e)return-1;if(typeof e.uid==\"string\"&&e.uid){for(var n=0;n<t.length;n+=1)if(t[n]&&t[n].uid===e.uid)return n}if(typeof e.key==\"string\"&&e.key){for(var r=0;r<t.length;r+=1)if(t[r]&&Me(t[r])===e.key)return r}return-1}",
    fragment],
  ["async function Bzw_edytujPomiar(t,e,n){if(!T())throw new Error(\"Zaloguj si\\u0119, by edytowa\\u0107 pomiar.\");if(typeof t!=\"string\"||!t)throw new Error(\"updateMeasurementRow: brak patientId.\");e=e||{},n=n||{};var r=await ct(t);if(!r||!Array.isArray(r.snapshots)||!r.snapshots.length){if(!r){const Bzu_e=await Bzu_odmowa(t,[],null);if(Bzu_e)throw Bzu_e}throw new Error(\"updateMeasurementRow: brak pacjenta.\")}for(var o=r.snapshots[0],a=o.payload||{},s=br(a),i=mr(a.user),c=typeof n.ageMonths==\"number\"&&isFinite(n.ageMonths)?Math.round(n.ageMonths):null,l=typeof n.height==\"number\"&&isFinite(n.height)?n.height:null,y=typeof n.weight==\"number\"&&isFinite(n.weight)?n.weight:null,d=null,p=0;p<s.length&&!d;p+=1){Ir(s[p]);var w=Or(s[p],e);w>=0&&(d=s[p][w])}var h=!!(i&&e.key===i&&!d);if(!d&&!h)throw new Error(\"updateMeasurementRow: nie znaleziono wiersza pomiaru.\");for(var O=d?Me(d):i,u=d&&typeof d.uid==\"string\"&&d.uid?d.uid:null,f=h||!!(i&&O===i),m=0;m<s.length;m+=1)for(var E=s[m],_=0;_<E.length;_+=1){var A=E[_];A&&(u&&A.uid===u||Me(A)===O)&&(c!=null&&(A.ageMonths=c,A.ageYears=c/12),l!=null&&(A.height=l),y!=null&&(A.weight=y),typeof n.boneAgeYears==\"number\"&&isFinite(n.boneAgeYears)&&(A.boneAgeYears=n.boneAgeYears),typeof n.dateISO==\"string\"&&n.dateISO&&(A.dateISO=n.dateISO))}return f&&(a.user=a.user||{},Bzw_tygodnieKorekty(a.user,c),l!=null&&(a.user.height=l),y!=null&&(a.user.weight=y),c!=null&&vr(a.user,c),typeof n.dateISO==\"string\"&&n.dateISO&&(a.user.measuredAtISO=n.dateISO)),Pr(a),await Bzw_aktualizujWersje(t,o.snapshotId,a,{preserveSavedAt:!0}),{patientId:t,updated:!0,wasCurrent:f}}",
    `
/* MeasurementEdit updates a single group. */
`],
  ["async function Bzw_usunPomiar(t,e){if(!T())throw new Error(\"Zaloguj si\\u0119, by usun\\u0105\\u0107 pomiar.\");if(typeof t!=\"string\"||!t)throw new Error(\"deleteMeasurementRow: brak patientId.\");e=e||{};var n=await ct(t);if(!n||!Array.isArray(n.snapshots)||!n.snapshots.length){if(!n){const Bzu_e=await Bzu_odmowa(t,[],null);if(Bzu_e)throw Bzu_e}throw new Error(\"deleteMeasurementRow: brak pacjenta.\")}for(var r=n.snapshots[0],o=r.payload||{},a=br(o),s=mr(o.user),i=null,c=0;c<a.length&&!i;c+=1){Ir(a[c]);var l=Or(a[c],e);l>=0&&(i=a[c][l])}var y=!!(s&&e.key===s&&!i);if(!i&&!y)throw new Error(\"deleteMeasurementRow: nie znaleziono wiersza pomiaru.\");var d=i?Me(i):s,p=i&&typeof i.uid==\"string\"&&i.uid?i.uid:null,w=y||!!(s&&d===s);if(y){var h=Sr(o);if(!h||!h.length)throw new Error('To jedyny pomiar pacjenta \\u2014 nie mo\\u017Cna go usun\\u0105\\u0107. U\\u017Cyj \\u201EEdytuj\", aby poprawi\\u0107 warto\\u015Bci, albo usu\\u0144 ca\\u0142ego pacjenta.')}for(var O=0;O<a.length;O+=1)for(var u=a[O],f=u.length-1;f>=0;f-=1){var m=u[f];m&&(p&&m.uid===p||Me(m)===d)&&u.splice(f,1)}var E=Sr(o),_=E?E.length:0;if(w&&_){var A=E.slice().sort(function(N,C){return(tn(C)||0)-(tn(N)||0)})[0];A&&(o.user=o.user||{},typeof A.height==\"number\"&&(o.user.height=A.height),typeof A.weight==\"number\"&&(o.user.weight=A.weight),vr(o.user,tn(A)),Bzw_dataAwansu(o,A,n))}return Pr(o),await Bzw_aktualizujWersje(t,r.snapshotId,o,{preserveSavedAt:!0,promoted:!!(w&&_)}),{patientId:t,deleted:!0,wasCurrent:w,remaining:_}}",
    `
/* MeasurementRemove deletes a single group. */
`],
  ["for(var i=1;i<W.length&&!S;i+=1){var p=W[i]&&W[i].payload;p&&p.user&&typeof p.user==\"object\"&&mr(p.user)===k&&(S=p)}",
    `
  const knownDay = dz(A.dateISO);
  const candidates = W.slice(1).map(snapshot => snapshot.payload).filter(payload =>
    payload?.user && mr(payload.user) === k && (!knownDay || dz(payload.user.measuredAtISO) === knownDay));
  if (candidates.length === 1) S = candidates[0];
`],
  ["async function qo(t){if(!T())",
    "async function qo(t){const measurementSession=CareTplCaptureNetworkSession();if(!T())"],
  ["var Qout=Lt.concat(Qt);",
    `
const Qout = Lt.concat(await MeasurementTimeline(Qt, s, measurementSession));
Object.defineProperty(Qout, "clinicalMeasurements", {value: Qt, enumerable: false});
`],
];
function transform(source, reverse) {
  if (hash(source) !== (reverse ? integrated : base)) throw new Error('Unexpected measurement history vault input');
  for (const [before, after] of (reverse ? changes.slice().reverse() : changes)) {
    const old = reverse ? after : before, replacement = reverse ? before : after;
    if (source.split(old).length !== 2) throw new Error('Unexpected measurement history vault hook: ' + old.slice(0, 75));
    source = source.replace(old, () => replacement);
  }
  if (hash(source) !== (reverse ? base : integrated)) throw new Error('Unexpected measurement history vault output ' + hash(source));
  return source;
}
export function restoreMeasurementHistoryBaseline(source) {
  source = restoreVisitCorrectionBaseline(source);
  return hash(source) === integrated ? transform(source, true) : source;
}
export function applyMeasurementHistoryDelta(source) { return applyVisitCorrectionDelta(transform(source, false)); }

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const vault = new URL('../vilda_vault.js', import.meta.url);
  const original = readFileSync(vault, 'utf8');
  const rebuilt = applyMeasurementHistoryDelta(restoreMeasurementHistoryBaseline(original));
  if (process.argv[2] === '--write') writeFileSync(vault, rebuilt);
  else if (rebuilt !== original) throw new Error('Regenerate the measurement history vault with --write');
}
