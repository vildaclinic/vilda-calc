import { applySessionRestoreVaultDelta, restoreSessionRestoreVaultBaseline } from './session-restore-vault-delta.mjs';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';

// Follow the historical delta chain. The previous vault remains reproducible
// byte for byte, including the protected clinical workspace boundary.
const base = '58c816aa03bd507f60f113dc910366def7ace8ebc99b7c0bd637f6a9419d8c04';
const hash = source => createHash('sha256').update(source).digest('hex');
const read = name => readFileSync(new URL(name,import.meta.url),'utf8');
const history = read('./tempo-vault-history.fragment.txt');
const timeline = read('./tempo-vault-timeline.fragment.txt');
const marker = 'function MeasurementTimelineVelocity(';
const changes = [
  ['  return Object.freeze({project,clean,hasLegacy:',history+'  return Object.freeze({project,clean,tempoMeasurements,hasLegacy:'],
  // Preserve the treatment point's own day when its chart mirror lacks one.
  ['  const contentDigest = await GrowthDigest(head.payload);\n  CareTplAssertNetworkSession(session);\n  const rows = [];',
   `  const contentDigest = await GrowthDigest(head.payload);
  CareTplAssertNetworkSession(session);
  const therapy = MeasurementUseBasic() ? [] : v.VildaGrowthHistory.tempoMeasurements(head.payload).filter(p => p.ghId);
  const rows = [];`],
  ['    if (!matches.length) { rows.push(point); continue; }',
   `    const linked = therapy.filter(p => Me(p) === point.rowKey);
    for (const gh of linked) rows.push({...point,...gh});
    if (!matches.length) { if (!linked.length) rows.push(point); continue; }`],
  ["if(!MeasurementIncomplete(s?.payload)&&dt>0&&P.height!=null){/* P-TEMPO etap 3: tempo wiersza liczy WYLACZNIE VildaTempoWzrastania.odcinek(). Para: ostatni wczesniejszy wzrost oddalony o >= 6 mies. (jak „ostatni odcinek\" karty); gdy takiego nie ma — poprzedni wiersz z flaga krotkiego odstepu, bez werdyktu (decyzja wlasciciela 2026-09-15: pokazywac z oznaczeniem). Do SW 1.0.945 sejf mial wlasna regule „> kwartal, bez gornej granicy\". */var Tm=typeof window<\"u\"&&window.VildaTempoWzrastania&&typeof window.VildaTempoWzrastania.odcinek==\"function\"?window.VildaTempoWzrastania:null;if(Tm){var W=null;for(var j=dt-1;j>=0;j-=1){var Wj=St[j];if(Wj.height!=null){W||(W=Wj);if(P.ageMonths-Wj.ageMonths>=6){W=Wj;break}}}var Fo=W?Tm.odcinek(W,P):null;Fo&&Fo.cmPerYear!=null&&(F=Math.round(Fo.cmPerYear*10)/10,Fg=Fo.gapM,Fk=!!Fo.krotki)}}",
   '/* Intervals are assigned by MeasurementTimelineVelocity after expanding the chart dots. */'],
  ["var _t=e.filter(function(D){return D.type===\"measurement\"});if(!MeasurementIncomplete(s?.payload)&&_t.length>=2){var ce=Vr(_t,t);for(let D=0;D<ce.length;D+=1)e.push(ce[D])}",
   '/* Observations also need the original measurements. */'],
  ['const Qout = Lt.concat(await MeasurementTimeline(Qt, s, measurementSession));',
   `const rows = await MeasurementTimeline(Qt, s, measurementSession);
const measurements = MeasurementTimelineVelocity(rows, Qt, s?.payload);
if (measurements.length >= 2) Lt.push(...Vr(measurements,t,s?.payload?.user?.sex));
const Qout = Lt.concat(rows);`],
  ["// Najblizszy WCZESNIEJSZY pomiar ze wzrostem, oddalony o wiecej niz `n` lat.\nfunction Bd2(t,e,n){for(let r=e-1;r>=0;r-=1)if(t[r]&&typeof t[r].height==\"number\"&&t[e].ageYears-t[r].ageYears>n)return r;return-1}\nfunction Vr(t,e){const n=[];if(!Array.isArray(t)||t.length<2)return n;var r=t.slice().sort(function(g,M){return g.ageMonths-M.ageMonths});",
   timeline+`function Vr(r,e,patientSex){
const n=[],Tm=v.VildaTempoWzrastania;
`],
  ["const a=r.length-1,l=r[a];if(typeof l.height!=\"number\")return n;const c=Bd2(r,a,.25);if(c<0)return n;const y=r[c];if(typeof y.height!=\"number\")return n;const p=l.height-y.height;\n",
  `const l=r.at(-1),hist=r.slice(0,-1).filter(h=>h.height!=null);
if (!Tm?.ostatniOdcinek || !l?.height || hist.some(h => Tm.porownaj(h,l) >= 0)) return n;
// The independent height-drop check keeps the existing >3 month condition.
const prev=Tm.ostatniOdcinek(hist.filter(row=>Tm.odcinek(row,l)?.gapM>3),l,{minMies:0});
const y=prev?.para.od,p=y ? l.height-y.height : 0;
`],
  ["var Tm=typeof window<\"u\"&&window.VildaTempoWzrastania&&typeof window.VildaTempoWzrastania.policz==\"function\"?window.VildaTempoWzrastania:null;if(!Tm)return n;\nvar hist=r.slice(0,a).filter(function(h){return typeof h.height==\"number\"}),sex=l.sex||(r.filter(function(h){return h.sex})[0]||{}).sex||null,ctx=typeof l.boneAgeYears==\"number\"&&isFinite(l.boneAgeYears)?{boneAge:{baMonths:Math.round(l.boneAgeYears*12),atAgeMonths:l.ageMonths}}:null,model=Tm.policz(hist,{ageMonths:l.ageMonths,height:l.height},sex,ctx);if(!model)return n;\n// Poprzedni odcinek: od punktu pary wstecz do wzrostu sprzed >= 6 mies. — „wczesniej X cm/rok\".\nvar b=null,od=model.para.od;for(var q=hist.length-1;q>=0;q-=1){if(hist[q].ageMonths<od.ageMonths&&od.ageMonths-hist[q].ageMonths>=6){var ob=Tm.odcinek(hist[q],od);ob&&ob.cmPerYear!=null&&(b=ob.cmPerYear);break}}\n",
  `const sex=patientSex||l.sex||hist.find(h=>h.sex)?.sex||null;
const ctx=Number.isFinite(l.boneAgeYears)?{boneAge:{baMonths:Math.round(l.boneAgeYears*12),atAgeMonths:l.ageMonths}}:null;
const model=Tm.policz(hist,l,sex,ctx);
if (!model) return n;
const b=Tm.ostatniOdcinek(hist,model.para.od)?.cmPerYear ?? null;
`],
];

function transform(source, reverse) {
  if (!reverse && hash(source) !== base) throw new Error('Unexpected growth velocity vault baseline');
  for (const [before,after] of reverse ? changes.slice().reverse() : changes) {
    const from = reverse ? after : before, to = reverse ? before : after;
    if (source.split(from).length !== 2) throw new Error('Unexpected growth velocity vault hook ' + from.slice(0,100));
    source = source.replace(from,() => to);
  }
  if (reverse && hash(source) !== base) throw new Error('Unexpected growth velocity vault rollback');
  return source;
}
export function restoreTempoVaultBaseline(source) {
  source = restoreSessionRestoreVaultBaseline(source);
  return source.includes(marker) ? transform(source,true) : source;
}
export function applyTempoVaultDelta(source) {
  const built = transform(source,false);
  transform(built,true);
  return applySessionRestoreVaultDelta(built);
}
