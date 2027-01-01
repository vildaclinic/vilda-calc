(function(m){"use strict";if(!m||m.VildaEstimatedIntake&&m.VildaEstimatedIntake.__vildaEstimatedIntakeModule)return;const F="1.2.0";function _(t){const e=t||{};return e.document||e.doc||m.document||null}function P(t){const e=_(t),o=[];return!e||typeof e.querySelectorAll!="function"||(e.querySelectorAll("#intakeMeasurements .measure-row-intake").forEach(function(n){const s=parseFloat(n.querySelector(".intake-ageY")&&n.querySelector(".intake-ageY").value),h=parseFloat(n.querySelector(".intake-ageM")&&n.querySelector(".intake-ageM").value),y=parseFloat(n.querySelector(".intake-ht")&&n.querySelector(".intake-ht").value),l=parseFloat(n.querySelector(".intake-wt")&&n.querySelector(".intake-wt").value);if((!isNaN(s)||!isNaN(h))&&!isNaN(y)&&!isNaN(l)){const g=Math.round((isNaN(s)?0:s)*12+(isNaN(h)?0:h));o.push({ageYears:g/12,ageMonths:g,months:g,weight:l,height:y,...m.vildaIntakeObservationMetadata?.(n)})}}),o.sort(function(n,s){return n.months-s.months})),o}function w(t,e){const o=Number(t&&t.height);if(isFinite(o)&&o>0)return o;const n=Number(e);return isFinite(n)&&n>0?n:null}function R(t,e){if(typeof t!="function")throw new Error("VildaEstimatedIntake: missing dependency "+e);return t}function E(t,e){const o=Number(t);return Number.isFinite(o)?o:e}function O(t,e,o){const n=e||{},s=o||{},h=R(s.energyBuildIntakeObservedState||m.energyBuildIntakeObservedState,"energyBuildIntakeObservedState"),y=R(s.energyIsNumeric||m.energyIsNumeric,"energyIsNumeric"),l=R(s.expectedGainMedianHeightAware||m.expectedGainMedianHeightAware,"expectedGainMedianHeightAware"),c=E(s.ENERGY_ADULT_START_AGE,19),g=E(s.KCAL_PER_KG,7700),f=n.sex||"M",p=n.fallbackHeight,a=Number(n.pal),u=typeof n.teeFactor=="number"&&isFinite(n.teeFactor)?n.teeFactor:1,b=[],k=.2;if(!Array.isArray(t)||t.length<2)return b;for(let v=0;v<t.length-1;v+=1){const d=t[v],r=t[v+1],M=r.months-d.months;if(M<=0)continue;const i=M*30.4375,I=r.weight-d.weight,H=w(d,p),z=w(r,p),Y=h({ageYears:d.ageYears,ageMonthsOpt:(d.ageMonths||0)%12,sex:f,weightKg:d.weight,heightCm:H,palInput:a,applyRiskAdjust:!1}),G=h({ageYears:r.ageYears,ageMonthsOpt:(r.ageMonths||0)%12,sex:f,weightKg:r.weight,heightCm:z,palInput:a,applyRiskAdjust:!1});if(!y(Y.teeRawKcal)||!y(G.teeRawKcal))continue;const J=(Y.teeRawKcal+G.teeRawKcal)/2*u;let B=0,D=I;const N=d.ageYears<c&&r.ageYears<c;if(N){const $={ageMonths:typeof d.ageMonths=="number"?d.ageMonths:d.months,height:w(d,p),weight:d.weight},ee={ageMonths:typeof r.ageMonths=="number"?r.ageMonths:r.months,height:w(r,p),weight:r.weight};B=l($,ee,f),D=I-B}const Q=k*Math.max(1,M),X=Math.abs(N?D:I)<Q,x=(N?D:I)*g/i,Z=J+I*g/i;b.push({from:d.ageYears,to:r.ageYears,days:Math.round(i),dW:I,expectedGain:N?B:null,deltaVsNorm:N?D:null,energyDeltaPerDay:Math.round(x),intakePerDay:Math.round(Z),isChild:N})}return b}function S(t){return isFinite(t)}function j(t){const e=t||{};return Object.prototype.hasOwnProperty.call(e,"advancedGrowthData")?e.advancedGrowthData:m.advancedGrowthData||null}function K(t,e){const o=t||{},n=e||{},s=R(n.getUserBasics||m.getUserBasics,"getUserBasics"),h=R(n.readIntakeRows||P,"readIntakeRows"),y=R(n.getIntakeRowHeight||w,"getIntakeRowHeight"),l=typeof n.logSwallowedCatch=="function"?n.logSwallowedCatch:typeof m.vildaLogSwallowedCatch=="function"?m.vildaLogSwallowedCatch:null,c=s()||{},g=[],f=function(a){if(!a||!S(a.ageMonths)||!S(a.weight))return;const u=y(a,c.height);g.some(function(k){return Math.abs(k.ageMonths-a.ageMonths)<=1&&Math.abs(k.weight-a.weight)<.01})||g.push({ageYears:a.ageMonths/12,ageMonths:a.ageMonths,months:a.ageMonths,weight:a.weight,height:u})};try{const a=h(o.readRowsOptions||void 0);Array.isArray(a)&&a.length&&a.forEach(f)}catch(a){l&&l("vilda_estimated_intake.js",a,{step:"8O-9d-lite",helper:"collectIntakeRowsForAlertProbe:readIntakeRows"})}S(c.ageMonths)&&S(c.weight)&&S(c.height)&&f({ageMonths:c.ageMonths,weight:c.weight,height:c.height});const p=j(n);return c.ageYears<18&&p&&Array.isArray(p.measurements)&&p.measurements.forEach(function(a){!a||typeof a.ageMonths!="number"||typeof a.weight!="number"||f({ageMonths:a.ageMonths,weight:a.weight,height:a.height})}),g.sort(function(a,u){return a.months-u.months}),g}
// Dorosły nie ma historii wzrastania w pamięci strony. W nowej wizycie jej wiersze odczytuje kolektor zapisu.
// Po odświeżeniu strony i po otwarciu zapisanej wizyty tabela jest pusta albo ma tylko wiersze dopisane później
// i punkty GH. Pomiary tej wizyty pamięta wtedy moduł zapisu, więc stoją przed nimi.
function growthHistory(visit){
  // P-FREE-DOROSLY-HISTORIA: konto Free zachowuje historię także od 18 lat, ale kolejności pomiarów dorosłego
  // z niej nie ustala. Reguła działa u niego jak dotąd: tylko w miesiącu bieżącej wizyty. Przy pustym albo
  // niedopisanym wieku dorosłego poznajemy po pomiarze od 18 lat.
  if(m.VildaGrowthMode?.free?.()){
    const rows=m.basicGrowthData?.measurements||[];
    return visit?.ageMonths>=216||rows.some(row=>row?.ageMonths>=216)?[]:rows;
  }
  if(m.advancedGrowthData?.measurements)return m.advancedGrowthData.measurements;
  const table=m.collectAdvancedMeasurements?.(!1)||[];
  const kept=visit?.ageMonths>=216&&m.VildaDataImportExport?.visitGrowthRows?.()||[];
  const shown=row=>table.some(item=>row.uid?item.uid===row.uid
    :["ageMonths","height","weight","dateISO"].every(key=>(item[key]??null)===(row[key]??null)));
  return [...kept.filter(row=>!shown(row)),...table];
}
// P-SPOZYCIE-OKRES (decyzja właściciela 2026-12-30): miesiące po otwartej wizycie nie wchodzą do żadnej oceny.
// Bez wieku w formularzu wiersze zostają bez zmian. Rejestr: docs/clinical/ALGORITHMS.md.
function rowsUpToVisit(rows,visit){
  if(!Array.isArray(rows)||!(visit?.ageMonths>0))return rows;
  const kept=rows.filter(row=>!(row?.ageMonths>visit.ageMonths));
  return kept.length===rows.length?rows:kept;
}
// Granice okresu to reguła porządkowa przyjęta decyzją właściciela, bez źródła medycznego.
const PERIOD={minMonths:3,shortMonths:2,maxAgeMonths:24,infantBelowMonths:12};
const monthOf=row=>row?.months??row?.ageMonths;
// Czy dla pomiaru jest norma energii. Ten sam warunek mają karta i sprawdzenie, czy ją rozwinąć (app.js).
function energyNormCheck(deps,{sex,fallbackHeight,pal}){
  return row=>deps.energyIsNumeric(deps.energyBuildIntakeObservedState?.({ageYears:row.ageYears,ageMonthsOpt:(row.ageMonths||0)%12,sex,
    weightKg:row.weight,heightCm:deps.getIntakeRowHeight(row,fallbackHeight),palInput:pal,applyRiskAdjust:!1})?.teeRawKcal);
}
// Wiersze, z których liczy się kcal/d: od dzisiejszego pomiaru wstecz, co najmniej 3 miesiące między kolejnymi i do
// 24 miesięcy przed wizytą. Bez takiego okresu liczy się okres 2 miesięcy (short). Przed 1. urodzinami bez granic.
// hasEnergy: czy dla pomiaru jest norma energii. Bez niej (przed 6. miesiącem życia) pomiar nie zaczyna okresu.
function rowsForIntakePeriods(rows,hasEnergy=()=>true){
  if(!Array.isArray(rows)||!rows.length)return {rows:[],short:false};
  const sorted=rows.slice().sort((a,b)=>monthOf(a)-monthOf(b)),now=monthOf(sorted[sorted.length-1]);
  // Kilka pomiarów z miesiąca wizyty bez znanej kolejności: jak dotąd koniec okresu to pierwszy z nich (bieżąca wizyta).
  const infant=now<PERIOD.infantBelowMonths,chain=[sorted.find(row=>monthOf(row)===now)];
  const earlier=sorted.filter(row=>monthOf(row)<now&&hasEnergy(row));
  for(const row of earlier.slice().reverse()){
    const gap=monthOf(chain[0])-monthOf(row);
    if(infant?gap>0:gap>=PERIOD.minMonths&&now-monthOf(row)<=PERIOD.maxAgeMonths)chain.unshift(row);
  }
  const start=chain.length===1&&!infant?earlier.find(row=>now-monthOf(row)===PERIOD.shortMonths):null;
  return start?{rows:[start,...chain],short:true}:{rows:chain,short:false};
}
// P-RYZYKO-SZCZUPLE-DZIECKO: gdy jedynym powodem ostrzeżenia jest łagodna niska masa, a masa nie spadła ani nie stoi
// od co najmniej 12 miesięcy, kcal/d liczy się bez korekty −15% (rozstrzyga moduł ryzyka: mildThinnessOnly).
// Powodem dodatkowym może być jednak samo spożycie, które zna się dopiero po obliczeniu. Dlatego najpierw liczy się je
// z korektą, tak jak przy każdym innym powodzie, i korekta znika dopiero wtedy, gdy powód nadal jest jeden.
// Tę samą liczbę kcal/d dostaje plan diety, który porównuje ją z własnym PAL i masą z formularza. Jeśli tam pojawia się
// drugi powód, spadek albo brak przyrostu do masy z formularza, liczba też zostaje z korektą, a karta jak dotąd pokazuje tę korektę (otherReasonInPlan).
function periodsForToday(observed,factor,intervalsFor,energyFor,plan){
  const calculate=teeFactor=>{
    const intervals=intervalsFor(teeFactor),last=intervals[intervals.length-1];
    return {teeFactor,intervals,today:energyFor(last?last.intakePerDay:null)};
  };
  const corrected=observed?.risk?.mildThinnessOnly?m.VildaAnorexiaRisk?.thresholds?.correction?.teeFactor:null;
  if(!(corrected>0))return calculate(factor);
  const checked=calculate(corrected);
  if(!checked.today?.risk?.mildThinnessOnly)return checked;
  const last=checked.intervals[checked.intervals.length-1],kcal=last?.intakePerDay??null;
  // Plan sprawdza się także bez liczby kcal/d (brak pomiaru z okresu): ma własne porównania mas i może obniżać.
  const planRisk=plan?energyFor(kcal,plan)?.risk:null;
  if(!planRisk?.any||planRisk.mildThinnessOnly)return calculate(factor);
  return {...checked,today:energyFor(kcal,{otherReasonInPlan:true}),otherReasonInPlan:true};
}
// Osoba i PAL, od których liczy plan diety: dane z formularza i pole PAL planu. Bez kompletu danych planu nie ma.
function planInput(input){
  const visit=input.basics||{},pal=Number(input.planPal);
  return pal>0&&visit.weight>0&&visit.height>0&&Number.isFinite(visit.ageMonths)?
    {row:{ageYears:visit.ageMonths/12,ageMonths:visit.ageMonths,weight:visit.weight},height:visit.height,pal}:null;
}
// Opis przy każdym pomiarze z tabeli. used: po P-SPOZYCIE-MIESIAC i bez miesięcy po wizycie; period: wiersze okresów.
function rowNotes(rows,used,period,visit,hasEnergy){
  const last=period[period.length-1],now=monthOf(last);
  const isVisit=row=>monthOf(row)===visit?.ageMonths&&row.weight===visit.weight&&(!visit.height||row.height===visit.height);
  // Bez dzisiejszej masy ostatni jest inny pomiar z tego miesiąca, a nie wizyta.
  const other=!!last&&visit?.ageMonths>0&&!isVisit(last),later=other&&rows.some(isVisit);
  return rows.map(row=>{
    if(visit?.ageMonths>0&&monthOf(row)>visit.ageMonths)return "after-visit";
    if(!used.includes(row))return later&&isVisit(row)?"visit-replaced":"same-month";
    if(row===last)return other?"latest-in-month":"visit";
    if(period.includes(row))return row===period[period.length-2]?"period-start":"earlier-period";
    if(!hasEnergy(row))return "no-energy-norm";
    if(now-monthOf(row)>PERIOD.maxAgeMonths)return "too-old";
    // Dwie masy z jednego miesiąca o nieznanej kolejności: okres liczy się od jednej z nich, a odstęp nie jest za krótki.
    return period.some(item=>monthOf(item)===monthOf(row))?"other-in-month":"too-close";
  });
}
// Najkrótsze porównanie mas, które dało powód ostrzeżenia (bez powodu „brak przyrostu”).
function shortestLossMonths(risk){
  const months=(risk?.reasonPairs||[]).filter(pair=>pair?.kind==="loss").map(pair=>pair.to.ageMonths-pair.from.ageMonths);
  const drop=risk?.isSmallChild&&risk.massDrop&&(risk.notice||risk.reasons?.some(text=>text.startsWith("Masa ciała: ")))?risk.massDrop:null;
  if(drop&&drop.fromMonths!=null&&drop.toMonths!=null)months.push(drop.toMonths-drop.fromMonths);
  return months.length?Math.min(...months):null;
}
// Utrzymanie masy dla dzisiejszego pomiaru: przed korektą −15% i po niej. Zdanie o planie diety jest prawdziwe tylko
// wtedy, gdy plan liczy tę samą masę i ten sam poziom aktywności.
function maintenanceToday(energy,input,row){
  if(!energy)return null;
  const visit=input.basics||{},raw=energy.teeRawKcal,corrected=energy.teeBaselineKcal;
  return {rawKcal:raw,correctedKcal:Number.isFinite(raw)&&Number.isFinite(corrected)&&Math.abs(raw-corrected)>.5?corrected:null,
    palUsed:energy.palUsed??null,wzor:energy.reeRownanie?.wzor||null,infant:energy.isInfantUnder6?"under-6":energy.isInfantButte?"butte":null,
    asInPlan:Number(input.planPal)>0&&Number(input.planPal)===Number(input.pal)&&monthOf(row)===visit.ageMonths&&row.weight===visit.weight&&row.height===visit.height};
}
// P-SPOZYCIE-MIESIAC: z kilku pomiarów z jednego miesiąca wieku do obliczeń wchodzi najpóźniejszy,
// o ile kolejność jest znana. Decydują znane dni pomiaru, a bez nich kolejność dopisania do historii
// wzrastania. Pomiar bieżącej wizyty jest ostatni, chyba że inny ma znany, późniejszy dzień. Punkt
// terapii GH bez rozstrzygającego dnia nie dowodzi kolejności, bo import dopisuje go na końcu.
// Bez dowodu wiersze zostają bez zmian. Do tabeli i zapisu wizyty trafiają zawsze wszystkie pomiary.
function rowsForCalculation(rows,visit=m.getUserBasics?.()){
  rows=rowsUpToVisit(rows,visit);
  if(!Array.isArray(rows)||new Set(rows.map(row=>row?.ageMonths)).size===rows.length)return rows;
  const tempo=m.VildaTempoWzrastania,free=m.VildaGrowthMode?.free?.();
  const growth=tempo?growthHistory(visit):[];
  const same=(a,b)=>a?.ageMonths===b?.ageMonths&&a?.weight===b?.weight&&(a?.height==null||b?.height==null||a.height===b.height);
  // Historia Free ma z miesiąca tylko ostatnią wizytę (P-BRAMA-MIESIAC). Historia dorosłego bywa niepełna,
  // bo wizyty sprzed P-SPOZYCIE-DOROSLY (2026-12-22) jej nie zapisywały. Pewna jest więc tylko ostatnia wizyta.
  const visits=growth.filter(point=>/^m-(archive|visit)-/.test(point?.uid));
  const latestVisits=free?visits:visit?.ageMonths>=216?visits.slice(-1):[];
  const older=new Set();
  for(const month of new Set(rows.map(row=>row?.ageMonths))){
    const group=rows.filter(row=>row?.ageMonths===month);
    if(group.length<2)continue;
    // Ten sam pomiar z dniem i jego odpis bez dnia to jeden pomiar: liczy się zapis z dniem.
    const known=growth.filter(point=>group.some(row=>same(row,point))&&
      (point.dateISO||!growth.some(dated=>dated?.dateISO&&same(dated,point))));
    const now=group.some(row=>same(row,visit))&&{...visit,dateISO:m.VildaDobAge?.measurementDayForVelocity?.()};
    if(now)known.push(now);
    else if(!group.every(row=>known.some(point=>same(row,point)))&&
      !(known.length===1&&latestVisits.includes(known[0])))continue;
    const after=(a,b)=>{
      const order=tempo?.porownaj(a,b)||0;
      if(order||b===now)return order>0;
      if(a===now)return true;
      if([a,b].some(point=>point.ghId||point.ghSync))return false;
      // Wpis ręczny dodany po wizycie bywa od niej nowszy albo starszy (przepisana historia). Rozstrzyga
      // miejsce w tabeli, bo wpisy trafiają do niej w kolejności wpisywania.
      const added=known.indexOf(a)-known.indexOf(b),[first,second]=added>0?[b,a]:[a,b];
      const place=point=>group.findIndex(row=>same(row,point));
      return visits.includes(first)&&!visits.includes(second)?place(a)>place(b):added>0;
    };
    const latest=known.find(point=>known.every(other=>same(point,other)||after(point,other)));
    const kept=latest&&group.find(row=>same(row,latest));
    if(kept)for(const row of group)if(row!==kept)older.add(row);
  }
  return older.size?rows.filter(row=>!older.has(row)):rows;
}
function A(t){if(!t||typeof t!="object")return t;const e=Number.isFinite(Number(t.months))?Number(t.months):Number.isFinite(Number(t.ageMonths))?Number(t.ageMonths):null,o=Number.isFinite(Number(t.ageMonths))?Number(t.ageMonths):e;return{ageYears:Number.isFinite(Number(t.ageYears))?Number(t.ageYears):Number.isFinite(Number(o))?Number(o)/12:null,ageMonths:o,months:e,weight:Number.isFinite(Number(t.weight))?Number(t.weight):t.weight,height:Number.isFinite(Number(t.height))?Number(t.height):t.height,...m.vildaIntakeObservationMetadata?.(t)}}function q(t){return Array.isArray(t)?t.map(A).filter(function(e){return e&&e.months!=null}):[]}function U(t){return Array.isArray(t)?t.map(function(e){return!e||typeof e!="object"?e:{from:e.from,to:e.to,days:e.days,dW:e.dW,expectedGain:e.expectedGain,deltaVsNorm:e.deltaVsNorm,energyDeltaPerDay:e.energyDeltaPerDay,intakePerDay:e.intakePerDay,isChild:!!e.isChild}}):[]}function T(t){const e=t||{};return e.observedModel&&typeof e.observedModel=="object"?e.observedModel:e}function V(t){const e=t||{},o=e.intervalDependencies&&typeof e.intervalDependencies=="object"?e.intervalDependencies:e;return{buildIntakeIntervals:typeof e.buildIntakeIntervals=="function"?e.buildIntakeIntervals:O,getIntakeRowHeight:typeof e.getIntakeRowHeight=="function"?e.getIntakeRowHeight:w,energyBuildIntakeObservedState:e.energyBuildIntakeObservedState||m.energyBuildIntakeObservedState,energyIsNumeric:e.energyIsNumeric||m.energyIsNumeric||function(n){return Number.isFinite(Number(n))},intervalDependencies:o}}function C(t,e,o){const n=t||{},s=T(e),h=V(o),y=n.basics||{},l=q(n.rows),c=n.sex||y.sex||"M",g=Object.prototype.hasOwnProperty.call(n,"height")?n.height:y.height,f=n.pal,p=typeof s.teeFactor=="number"&&isFinite(s.teeFactor)?s.teeFactor:1,u={step:"8O-9f",kind:"estimated-intake-calculation-model",pureModel:!0,rendersDom:!1,commitsWindowState:!1,mutatesDom:!1,mutatesWindowState:!1,branch:l.length?l.length===1?"single-row-maintenance":"multi-row-interval-render":"empty-rows-message",basics:{sex:c,height:g},pal:f,rows:l,rowCount:l.length,observed:{hasLastObservedState:!!s.lastObservedState,teeFactor:p,lastRow:s.lastRow?A(s.lastRow):null,lastHeight:Object.prototype.hasOwnProperty.call(s,"lastHeight")?s.lastHeight:null},modeBadge:null,single:null,intervals:[],hasChildIntervals:!1,commitPlan:{action:"clear",rows:[],intakeKcalPerDay:null},postRenderRiskPlan:null};if(!l.length)return u;const x=rowsForCalculation(l,y);/* P-SPOZYCIE-OKRES: bez dzisiejszej masy lub wzrostu (i innego pomiaru z miesiaca wizyty) nie ma liczby; ostrzezenia z zapisanych mas zostaja. */if(y.ageMonths>0&&"weight"in y&&!(y.weight>0&&g>0)&&!x.some(r=>r.months===y.ageMonths)||!x.length){const r=x[x.length-1]||null;return u.branch="no-current-measurement",u.commitPlan={action:"set",rows:l,intakeKcalPerDay:null},u.postRenderRiskPlan=r&&{shouldRun:!0,row:A(r),rowHeight:h.getIntakeRowHeight(r,g),sex:c,pal:f,intakeKcalPerDay:null},u}if(l.length===1){const r=l[0],M=h.getIntakeRowHeight(r,g);let i=s.lastObservedState||null;!i&&typeof h.energyBuildIntakeObservedState=="function"&&(i=h.energyBuildIntakeObservedState({ageYears:r.ageYears,ageMonthsOpt:(r.ageMonths||0)%12,sex:c,weightKg:r.weight,heightCm:M,palInput:f,applyRiskAdjust:!1}));const I=i?i.isInfantUnder6?"infant-under-6":i.isInfantButte?"infant-butte":"maintenance":"energy-unavailable",H=i?h.energyIsNumeric(i.teeBaselineKcal)?i.teeBaselineKcal:i.teeRawKcal:null;return u.modeBadge=i&&i.modeBadge?i.modeBadge:null,u.single={kind:I,row:A(r),rowHeight:M,energy:i||null,teeRawKcal:i?i.teeRawKcal:null,teeBaselineKcal:i?i.teeBaselineKcal:null,maintenanceKcal:H,palUsed:i&&i.palUsed!=null?i.palUsed:null},u.maintenance=maintenanceToday(i,n,r),u.commitPlan={action:"set",rows:l,intakeKcalPerDay:null},u.postRenderRiskPlan={shouldRun:!0,row:A(r),rowHeight:M,sex:c,pal:f,intakeKcalPerDay:null},u}const hasEnergy=energyNormCheck(h,{sex:c,fallbackHeight:g,pal:f}),okr=rowsForIntakePeriods(x,hasEnergy),v=x[x.length-1],d=h.getIntakeRowHeight(v,g),{teeFactor,intervals:b,today,otherReasonInPlan}=periodsForToday(s.lastObservedState,p,factor=>U(h.buildIntakeIntervals(okr.rows,{sex:c,fallbackHeight:g,pal:f,teeFactor:factor},h.intervalDependencies)),(kcal,{row=v,height=d,pal=f,otherReasonInPlan=!1}={})=>h.energyBuildIntakeObservedState?.({ageYears:row.ageYears,ageMonthsOpt:(row.ageMonths||0)%12,sex:c,weightKg:row.weight,heightCm:height,palInput:pal,history:l.map(r=>({ageMonths:r.ageMonths,weight:r.weight})),intakeKcalPerDay:kcal,otherReasonInPlan,applyRiskAdjust:!0,renderRisk:!1})||null,planInput(n)),k=b[b.length-1]||null,loss=shortestLossMonths(today?.risk),span=k?Math.round((k.to-k.from)*12):null;return u.observed.teeFactor=teeFactor,u.maintenance=maintenanceToday(today,n,v),u.period={months:span,short:okr.short&&!!k,missing:!k,noNorm:!k&&x.some(r=>{const gap=monthOf(v)-monthOf(r);return gap>=(monthOf(v)<PERIOD.infantBelowMonths?1:PERIOD.shortMonths)&&gap<=PERIOD.maxAgeMonths&&!hasEnergy(r)}),infant:monthOf(v)<PERIOD.infantBelowMonths,lossMonths:span&&loss!=null&&loss<span?loss:null},u.rowNotes=rowNotes(l,x,okr.rows,y,hasEnergy),u.modeBadge=s.lastObservedState&&s.lastObservedState.modeBadge?s.lastObservedState.modeBadge:null,u.intervals=b,u.hasChildIntervals=b.some(function(r){return r&&r.isChild}),u.commitPlan={action:"set",rows:l,intakeKcalPerDay:k?k.intakePerDay:null},u.postRenderRiskPlan={shouldRun:!0,row:A(v),rowHeight:d,sex:c,pal:f,intakeKcalPerDay:k?k.intakePerDay:null,...(otherReasonInPlan&&{otherReasonInPlan})},u}function L(){return{version:F,readIntakeRows:typeof P=="function",getIntakeRowHeight:typeof w=="function",buildIntakeIntervals:typeof O=="function",collectIntakeRowsForAlertProbe:typeof K=="function",buildEstimatedIntakeCalculationModel:typeof C=="function"}}const W={__vildaEstimatedIntakeModule:!0,version:F,VERSION:F,readIntakeRows:P,getIntakeRowHeight:w,buildIntakeIntervals:O,collectIntakeRowsForAlertProbe:K,rowsForCalculation,rowsForIntakePeriods,energyNormCheck,buildEstimatedIntakeCalculationModel:C,getApiSurfaceStatus:L};m.VildaEstimatedIntake=W})(typeof window<"u"?window:typeof globalThis<"u"?globalThis:this);
