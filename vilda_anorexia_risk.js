(function(){const a={adult:{bmiWarn:18.5,bmiAN:17.5,bmiExtreme:13,lossAlertBelowBmi:25,lossAlertFromAge:65},teen:{minAgeMonths:156,maxAgeMonths:215,ebwCut:.85},peds:{ageMinMonths:0,ageMaxMonths:215,mbmiMild:.85,mbmiModerate:.75,mbmiSevere:.65,bmiCentileSevere:2,rapidLossKgPerWeek:1,rapidLoss6mPct:20,acuteLoss3mModeratePctMin:15,acuteLoss3mSeverePctMin:20},trajectory:{minWindowDays:150,minDeltaEbwKg:1.5,maxObservedGainKg:0},loss:{weeklyPctWarn:.5,weeklyPctHigh:1,monthlyPctWarn:3,monthlyPctHigh:5},intake:{fracOfTEEWarn:.6,fracOfBMRWarn:1,adultAlertBelowBmi:25},correction:{teeFactor:.85,mildThinnessOnlyTeeFactor:1,noGainMonths:12},smallChild:{ageFromMonths:12,ageBelowMonths:72,noticeDropPct:2,alertDropPct:5,teeFactor:1},ui:{mountId:"intakeResults"}};function f(i,e){const t=Number(i)||0,n=Number(e)||0;let s;return n>0?s=Math.floor(t)*12+n:s=t*12,Math.max(0,Math.round(s))}function y(i,e){const t=Number(e)/100,n=Number(i);return!t||!n?null:n/(t*t)}function k(i,e){try{if(typeof window.getBmiP50ForAgeSex=="function")return window.getBmiP50ForAgeSex(i,e);if(typeof window.getColeBMI50=="function")return window.getColeBMI50(i,e)}catch(t){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",t,{line:19149})}return null}function v(i,e,t){const n=k(i,e);if(!n)return null;const s=Math.pow(Number(t)/100,2);return n*s}function S(i){if(!Array.isArray(i)||i.length<2)return null;const e=i.map(l=>{let o=null;return l.t!=null?o=Number(l.t):l.date?o=Date.parse(l.date):l.ageMonths!=null&&(o=Number(l.ageMonths)*30.44*24*3600*1e3),o&&l.weight!=null?{t:o,w:Number(l.weight),m:l.ageMonths}:null}).filter(Boolean).sort((l,o)=>l.t-o.t);if(e.length<2)return null;let t=e[e.length-2],n=e[e.length-1];for(let l=e.length-2;l>=0;l--){const o=e[l];if((n.t-o.t)/(1e3*3600*24)>=14){t=o;break}}const s=Math.max(1,(n.t-t.t)/(1e3*3600*24)),c=(n.w-t.w)/t.w*100,r=c*(7/s),h=c*(30.44/s);return{a:t,b:n,weeklyPct:r,monthlyPct:h}}function T(i,e,t){if(!t)return null;try{const Tb=typeof window<"u"&&window.VildaBmi;if(Tb&&typeof Tb.policz=="function"){/* P-BMI-4: centyl BMI z silnika (regula siatek, wiek ulamkowy); wlasny wzor LMS zostaje jako zapas. */const r=Tb.policz({bmi:t,plec:e==="M"?"M":"F",wiekMies:i,zrodlo:typeof bmiSource<"u"&&bmiSource?String(bmiSource).toUpperCase():"OLAF"});if(r&&typeof r.centyl=="number"&&isFinite(r.centyl))return r.centyl}}catch{}return null}function W(i){if(!Array.isArray(i)||i.length<2)return null;const e=i.map(o=>{let u=null;return o.t!=null?u=Number(o.t):o.date?u=Date.parse(o.date):o.ageMonths!=null&&(u=Number(o.ageMonths)*30.44*24*3600*1e3),u&&o.weight!=null?{t:u,w:Number(o.weight),m:o.ageMonths}:null}).filter(Boolean).sort((o,u)=>o.t-u.t);if(e.length<2)return null;let t=e[e.length-1],n=e[e.length-2];for(let o=e.length-2;o>=0;o--){const u=e[o];if((t.t-u.t)/(1e3*3600*24)>=14){n=u;break}}const s=Math.max(1,(t.t-n.t)/(1e3*3600*24)),d=t.w-n.w,c=d/n.w*100,r=Math.max(0,-d)/(s/7),h=Math.max(0,-c)*(91.31/s),l=Math.max(0,-c)*(182.62/s);return{a:n,b:t,dtDays:s,dW:d,pctChange:c,kgPerWeek:r,pct3m:h,pct6m:l}}function x(i,e={}){const t=[],pary=[];let n=0,mildThinness=false,notRising=null;const s=f(i.ageYears,i.ageMonthsOpt),bez=rows=>Array.isArray(rows)?rows.filter(row=>!(row?.ageMonths>s)):rows,basics=window.getUserBasics?.(),hist=bez(window.VildaEstimatedIntake?.rowsForCalculation?.(e.history,!basics||basics.ageMonths===s?basics:{ageMonths:s})??e.history),listy=[hist,...pairsWithToday(hist,s,i.weightKg)],d=s>=216,c=s>=a.teen.minAgeMonths&&s<=a.teen.maxAgeMonths,r=y(i.weightKg,i.heightCm),mc=s>=a.smallChild.ageFromMonths&&s<a.smallChild.ageBelowMonths,drop=mc?smallChildDrop(i,s,hist):null;if(d&&r&&(r<a.adult.bmiExtreme?(t.push(`Skrajnie niskie BMI u doros\u0142ego (${r.toFixed(1).replace(".",",")}).`),n+=3):r<a.adult.bmiAN?(t.push(`BMI < ${a.adult.bmiAN} u doros\u0142ego (${r.toFixed(1).replace(".",",")}).`),n+=2):r<a.adult.bmiWarn&&(t.push(`BMI < ${a.adult.bmiWarn} u doros\u0142ego (${r.toFixed(1).replace(".",",")}).`),n+=1)),c){const m=v(s,i.sex,i.heightCm);m?i.weightKg/m<a.teen.ebwCut&&(t.push(`Masa < ${(a.teen.ebwCut*100).toFixed(0)}% nale\u017Cnej dla wieku/wzrostu (EBW).`),n+=2):r&&r<a.adult.bmiWarn&&(t.push(`Niskie BMI u m\u0142odzie\u017Cy (fallback doros\u0142ych): ${r.toFixed(1).replace(".",",")}.`),n+=1)}if(s>=a.peds.ageMinMonths&&s<=a.peds.ageMaxMonths&&r){const m=k(s,i.sex);if(m){const p=r/m;(bez(e.history)?.length||0)>=2&&(p<a.peds.mbmiSevere?(t.push("Ci\u0119\u017Ckie niedo\u017Cywienie: <65% median BMI."),n+=3):p<a.peds.mbmiModerate?(t.push("Umiarkowane niedo\u017Cywienie: 65\u201374% median BMI."),n+=2):p<a.peds.mbmiMild&&(t.push("\u0141agodne niedo\u017Cywienie: 75\u201384% median BMI."),n+=1,mildThinness=true))}const w=T(s,i.sex,r);w!=null&&w<a.peds.bmiCentileSevere&&(t.push("BMI < 2. centyla dla wieku/p\u0142ci."),n+=2);const porownania=listy.map(W).filter(Boolean),szybka=mc?null:worst(porownania,g=>g.kgPerWeek>a.peds.rapidLossKgPerWeek?2:0,g=>g.kgPerWeek),duza=mc?null:worst(porownania,acuteLossPoints,g=>g.pct3m);szybka&&(pary[t.length]=pairOf(szybka,"loss"),t.push(`Szybka utrata masy > ${a.peds.rapidLossKgPerWeek} kg/tydz.`),n+=2);notRising=massNotRisingToday(porownania,hist,s);duza&&(pary[t.length]=pairOf(duza,"loss"),t.push(measuredLossText(duza)),n+=acuteLossPoints(duza));if(typeof getBmiP50ForAgeSex=="function"||typeof getColeBMI50=="function")for(const g of porownania){const p=Math.round(g.dtDays/30.44),P=v(s-p,i.sex,i.heightCm),b=v(s,i.sex,i.heightCm);if(P&&b){const R=b-P,z=g.dW;let M=null;try{M=i.weightKg&&b?i.weightKg/b*100:null}catch{M=null}g.dtDays>=a.trajectory.minWindowDays&&R>=a.trajectory.minDeltaEbwKg&&z<=a.trajectory.maxObservedGainKg&&M!=null&&M<90&&(pary[t.length]=pairOf(g,"gain"),t.push("Brak spodziewanego przyrostu masy wzgl\u0119dem trajektorii EBW (aktywne przy Cole < 90%)."),n+=1)}if(pary.some(para=>para?.kind==="gain"))break}}const lowMass=mc&&n>0;/* P-RYZYKO-DOROSLY-BMI25 (decyzja wlasciciela 2026-12-22): u doroslego do 65. roku zycia z BMI od progu tempo spadku masy i spozycie wyliczone z tego tempa nie sa powodem ryzyka; od 65 lat bez zmian (P-DIETA-AUDYT2 R2-1). Progi sa danymi (adult.lossAlertBelowBmi, adult.lossAlertFromAge, intake.adultAlertBelowBmi). Rejestr: docs/clinical/ALGORITHMS.md. */const alertBelow=limit=>!(d&&s<12*a.adult.lossAlertFromAge&&r&&r>=limit),l=!mc&&alertBelow(a.adult.lossAlertBelowBmi)?worst(listy.map(S).filter(Boolean),lossPacePoints,g=>-g.monthlyPct):null;if(l)pary[t.length]=pairOf(l,"loss");if(l&&(l.weeklyPct<=-a.loss.weeklyPctHigh||l.monthlyPct<=-a.loss.monthlyPctHigh?(t.push(`Gwa\u0142towny spadek masy: ${Math.abs(l.weeklyPct).toFixed(1).replace(".",",")}%/tydz. lub ${Math.abs(l.monthlyPct).toFixed(1).replace(".",",")}%/mies.`),n+=2):(l.weeklyPct<=-a.loss.weeklyPctWarn||l.monthlyPct<=-a.loss.monthlyPctWarn)&&(t.push(`Szybki spadek masy: ${Math.abs(l.weeklyPct).toFixed(1).replace(".",",")}%/tydz. lub ${Math.abs(l.monthlyPct).toFixed(1).replace(".",",")}%/mies.`),n+=1)),alertBelow(a.intake.adultAlertBelowBmi)&&e.intakeKcalPerDay&&(e.bmr||e.pal)){const m=e.bmr&&e.pal?e.bmr*e.pal:null;m&&e.intakeKcalPerDay/m<a.intake.fracOfTEEWarn&&(t.push(`Spo\u017Cycie < ${(a.intake.fracOfTEEWarn*100).toFixed(0)}% TEE (bardzo niskie).`),n+=1),e.bmr&&e.intakeKcalPerDay<a.intake.fracOfBMRWarn*e.bmr&&(t.push("Spo\u017Cycie < BMR (bardzo niskie)."),n+=1)}/* P-RYZYKO-MALE-DZIECI: ubytek od progu ostrzezenia jest powodem sam, mniejszy tylko obok innego powodu (np. niskiego BMI); bez niego zostaje informacja (notice). */const falls=!!drop&&drop.pct>=a.smallChild.noticeDropPct;falls&&drop.pct>=a.smallChild.alertDropPct?(t.unshift(`Masa cia\u0142a: ${dropText(drop)}.`),pary.unshift(null),n+=3):falls&&n>=1&&(t.push(`Masa cia\u0142a: ${dropText(drop)}.`),n=Math.max(n,3));const mildOnly=mildThinness&&t.length===1&&!mc,o=n>=1,notice=!o&&falls?drop:null;let u=notice?"info":"none";return n>=3?u="high":n>=1&&(u="warn"),{any:o,level:u,reasons:t,reasonPairs:t.map((_,k)=>pary[k]||null),bmi:r,isAdult:d,isTeen:c,isSmallChild:mc,mildThinnessOnly:mildOnly&&!notRising&&!e.otherReasonInPlan,massNotRising:mildOnly&&notRising?pairOf(notRising,notRising.dW<0?"loss":"gain"):null,lowMass,massDrop:drop,notice}}const A="an-risk-banner";
/* P-RYZYKO-SZCZUPLE-DZIECKO (decyzje wlasciciela 2026-12-31 i 2027-01-01): gdy jedynym powodem jest „Łagodne niedożywienie:
   75–84% median BMI”, ostrzezenie zostaje, a zapotrzebowanie nie jest obnizane (dziecko rosnie prawidlowo). Korekte zostawia
   kazdy inny powod, takze dodatkowy, kazdy spadek masy i brak przyrostu przez co najmniej correction.noGainMonths miesiecy
   (massNotRisingToday). Rozstrzyga o tym tylko detectAnRisk (mildThinnessOnly); plan, karta spozycia i baner czytaja gotowa odpowiedz.
   massNotRising: porownanie, przez ktore korekta zostaje mimo jednego powodu; baner je podaje. Od 1. do 6. urodzin obowiazuje osobna regula (smallChild).
   otherReasonInPlan: plan (inny PAL albo masa z formularza) zostawia korekte, choc karta sama by ja zdjela. Rejestr: docs/clinical/ALGORITHMS.md. */
function energyFactor(risk){
  if(risk.isSmallChild)return a.smallChild.teeFactor;
  return risk.mildThinnessOnly?a.correction.mildThinnessOnlyTeeFactor:a.correction.teeFactor;
}
// P-SPOZYCIE-OKRES (decyzja wlasciciela 2026-12-30): te same progi sprawdza sie dla calej listy i dla kazdej pary
// „wczesniejszy pomiar i dzis”, bez granicy wieku pomiaru. Rejestr: docs/clinical/ALGORITHMS.md.
function pairsWithToday(rows,months,weightKg){
  if(!Array.isArray(rows)||!(Number(weightKg)>0))return [];
  const today={ageMonths:months,weight:Number(weightKg)};
  return rows.filter(row=>row?.ageMonths!=null&&row.ageMonths!==""&&Number(row.ageMonths)<months&&Number(row.weight)>0)
    .sort((a,b)=>b.ageMonths-a.ageMonths).map(row=>[{ageMonths:row.ageMonths,weight:row.weight},today]);
}
// Porownanie, ktore pokazuje, ze dziecko nie przybiera: najwiekszy spadek do dzisiejszej masy, a gdy spadku nie ma, ta sama
// masa co najmniej noGainMonths miesiecy temu. Sa to te same porownania, z ktorych licza sie powody (O1). Spadek nie ma progu
// wielkosci ani granicy wieku pomiaru, a kazdy przyrost, nawet o 0,1 kg, jest przyrostem. Koniec porownania musi byc z miesiaca
// wizyty. Gdy jest w nim jeszcze inny pomiar niz masa z formularza (O4), plan sprawdza tez pary karty od niego, zeby karta
// i plan nie roznily sie co do korekty.
function massNotRisingToday(comparisons,rows,months){
  const sameMonth=(Array.isArray(rows)?rows:[]).filter(row=>row?.ageMonths===months);
  const others=sameMonth.flatMap(row=>pairsWithToday(rows,months,row.weight)).map(W).filter(Boolean);
  const noGain=item=>item.dW===0&&item.a.m!=null&&months-item.a.m>=a.correction.noGainMonths;
  return [...comparisons,...others].filter(item=>Number(item.b.m??months)===months&&(item.dW<0||noGain(item)))
    .reduce((best,item)=>!best||item.dW<best.dW?item:best,null);
}
function acuteLossPoints(loss){
  return (loss.pct6m>=a.peds.rapidLoss6mPct?2:0)+(loss.pct3m>=a.peds.acuteLoss3mSeverePctMin?2:loss.pct3m>=a.peds.acuteLoss3mModeratePctMin?1:0);
}
function lossPacePoints(pace){
  if(pace.weeklyPct<=-a.loss.weeklyPctHigh||pace.monthlyPct<=-a.loss.monthlyPctHigh)return 2;
  return pace.weeklyPct<=-a.loss.weeklyPctWarn||pace.monthlyPct<=-a.loss.monthlyPctWarn?1:0;
}
// Jeden powod danego rodzaju: najciezszy. Przy rownej wadze zostaje porownanie z calej listy (pierwsze), jesli ono
// tez przekracza prog; inaczej para z najwieksza strata.
function worst(list,points,size){
  const [whole]=list,top=Math.max(0,...list.map(points));
  if(!top)return null;
  if(points(whole)===top)return whole;
  return list.filter(item=>points(item)===top).reduce((best,item)=>size(item)>size(best)?item:best);
}
function pairOf(loss,kind){
  const point=row=>({ageMonths:row.m,weight:row.w});
  return {kind,from:point(loss.a),to:point(loss.b)};
}
/* P-RYZYKO-MALE-DZIECI (decyzja wlasciciela 2026-12-23): od 1. do 6. urodzin liczy sie zmierzony ubytek od najwyzszej
   wczesniejszej masy, bez przeliczania na inny okres, bez korekty zapotrzebowania i bez slow o zaburzeniach odzywiania.
   Progi sa danymi (smallChild). Rejestr: docs/clinical/ALGORITHMS.md. */
function rowTime(row){
  if(row?.t!=null)return Number(row.t);
  if(row?.date)return Date.parse(row.date);
  return row?.ageMonths==null||row.ageMonths===""?NaN:Number(row.ageMonths)*30.44*864e5;
}
function dropFromPeak(rows,from=null){
  const valid=(Array.isArray(rows)?rows:[]).filter(row=>Number(row?.weight)>0&&Number.isFinite(rowTime(row)));
  const latest=list=>list.reduce((best,row)=>rowTime(row)>=rowTime(best)?row:best);
  const last=valid.length?latest(valid):null,before=valid.filter(row=>rowTime(row)<rowTime(last));
  // Same wazenia z jednego miesiaca, ktorych kolejnosci nie da sie ustalic: ostatnie w tabeli kontra najwyzsze z pozostalych.
  const earlier=(before.length?before:valid.filter(row=>row!==last)).filter(row=>!from||from.includes(row));
  if(!earlier.length)return null;
  const fromKg=Math.max(...earlier.map(row=>Number(row.weight))),toKg=Number(last.weight);
  const peak=latest(earlier.filter(row=>Number(row.weight)===fromKg));
  // Procent zaokraglony tak, jak widzi go lekarz: od niego zaleza progi.
  return {fromKg,toKg,fromMonths:peak.ageMonths??null,toMonths:last.ageMonths??null,kg:fromKg-toKg,
    pct:Math.round((fromKg-toKg)/fromKg*1000)/10,risenKg:before.length?toKg-Number(latest(before).weight):0};
}
// Lista konczy sie dzisiejsza masa z formularza; gdy liczy sie pozniejszy pomiar z tego miesiaca, sprawdza sie obie.
function smallChildDrop(user,months,rows){
  if(!Array.isArray(rows))return null;
  const today=pairsWithToday(rows,months,user.weightKg).map(([row])=>row).reverse();
  const drops=[dropInList(user,months,rows)];
  if(today.length&&!rows.some(row=>row?.ageMonths===months&&Number(row.weight)===Number(user.weightKg)))
    drops.push(dropInList(user,months,[...today,{ageMonths:months,weight:Number(user.weightKg)}]));
  return drops.filter(Boolean).reduce((best,drop)=>!best||drop.pct>best.pct?drop:best,null);
}
// Dziecko z nadmiarem masy moze chudnac celowo: ubytek liczy sie dopiero przy tempie od progow a.loss.
function dropInList(user,months,rows){
  const bmiClass=window.energyChildBmiClass?.({sex:user.sex,ageYears:months/12,ageMonthsOpt:months%12,weightKg:user.weightKg,heightCm:user.heightCm});
  if(bmiClass?.overweight){
    const pace=S(rows);
    if(!pace||!lossPacePoints(pace)){
      // Bez masy albo wieku pomiaru nie ma tempa; pusta lista nie daje ubytku.
      const valid=rows.filter(row=>Number(row?.weight)>0&&Number.isFinite(rowTime(row)));
      if(!valid.length)return null;
      const last=valid.reduce((best,row)=>rowTime(row)>=rowTime(best)?row:best);
      const fast=valid.filter(row=>rowTime(row)<rowTime(last)&&lossPacePoints(S([row,last])??{}));
      return fast.length?dropFromPeak(rows,fast):null;
    }
  }
  return dropFromPeak(rows);
}
// P-BANER-RZECZYWISTY-SPADEK (decyzja wlasciciela 2026-12-29): progi pct6m i pct3m licza sie z tempa przeliczonego na pol
// roku i kwartal, ale powod podaje ubytek i czas miedzy tymi dwoma pomiarami. Rejestr: docs/clinical/ALGORITHMS.md.
function periodText(days){
  const months=Math.round(days/30.44);
  // Do 3 miesiecy okres, ktory nie jest pelna liczba miesiecy (45 dni), podajemy w dniach, zeby go nie skracac ani nie wydluzac.
  if(months<1||months<3&&Math.abs(days-months*30.44)>3){
    const whole=Math.max(1,Math.round(days));
    return `${whole}\xA0${whole===1?"dzień":"dni"}`;
  }
  const few=months%10>=2&&months%10<=4&&!(months%100>=12&&months%100<=14);
  return `${months}\xA0${months===1?"miesiąc":few?"miesiące":"miesięcy"}`;
}
function measuredLossText(loss){
  const pct=Math.abs(loss.pctChange).toFixed(1).replace(".",","),days=(loss.b.t-loss.a.t)/864e5;
  // Dwa pomiary z tego samego miesiaca wieku: modul liczy 1 dzien, ale prawdziwego odstepu nie zna.
  return `Szybka utrata masy: ${pct}% ${days>0?`w ${periodText(days)}`:"między dwoma ostatnimi pomiarami"}.`;
}
function kgText(value){
  const text=String(Math.round(value*100)/100);
  return `${text.includes(".")?text:`${text}.0`}\xA0kg`.replace(".",",");
}
function dropText(drop){
  const age=months=>months==null?"":` (${months>=12?`${Math.floor(months/12)}\xA0l.\xA0`:""}${Math.floor(months%12)}\xA0mies.)`;
  const rise=Math.round(drop.risenKg*100)/100;
  return `wcześniej ${kgText(drop.fromKg)}${age(drop.fromMonths)}, ostatnio ${kgText(drop.toKg)}${age(drop.toMonths)}: mniej o ${kgText(drop.kg)} (${drop.pct.toFixed(1).replace(".",",")}%)${rise>=.05?`; od poprzedniego pomiaru masa wzrosła o ${kgText(rise)}`:""}`;
}
function smallChildMarkup(risk){
  if(!risk.any)return `
      <div><strong>Dziecko waży mniej niż wcześniej – sprawdź pomiar.</strong></div>
      <div>Masa ciała: ${dropText(risk.notice)}. Może to być zwykłe wahanie (posiłek, ubranie, inna waga), ale małe dziecko zwykle nie chudnie. Zważ ponownie w tych samych warunkach; jeśli ubytek się potwierdzi, zaplanuj wcześniejszą kontrolę masy. Zapytaj o infekcję, apetyt, pragnienie i oddawanie moczu. Przy pragnieniu lub częstym oddawaniu moczu zbadaj glikemię od razu.</div>
    `;
  const pct=risk.massDrop?.pct??0,falls=pct>=a.smallChild.noticeDropPct;
  // Ostatni tytul: jedynym powodem jest spozycie, np. przy kilku wazeniach z miesiaca o nieznanej kolejnosci.
  const title=pct>=a.smallChild.alertDropPct?"Znaczny spadek masy ciała":risk.lowMass?`Niska masa ciała${falls?" i spadek masy":""}`:falls?"Spadek masy ciała":"Bardzo niskie szacowane spożycie";
  return `
      <div><strong>${title} u małego dziecka – wymaga oceny lekarskiej.</strong></div>
      <ul class="intake-reasons">${risk.reasons.map((reason,index)=>`<li>${[reason,comparedText(risk.reasonPairs?.[index])].filter(Boolean).join(" ")}</li>`).join("")}</ul>
      <div>${falls?"Sprawdź oba pomiary i zważ dziecko ponownie. Najpierw wyklucz odwodnienie i cukrzycę (glikemia). Rozważ też infekcję, celiakię, chorobę zapalną jelit, nadczynność tarczycy i nowotwór; zapytaj o jedzenie i unikanie pokarmów.":"Oceń żywienie, wzrastanie i chorobę przewlekłą."}</div>
    `;
}
// Kazdy powod z porownania mas podaje swoja pare pomiarow. Gdy wszystkie maja te sama, wystarcza jedno zdanie na koncu.
function ageText(months){
  return `${months>=12?`${Math.floor(months/12)}\xA0l.\xA0`:""}${Math.floor(months%12)}\xA0mies.`;
}
function comparedText(pair){
  if(!pair||pair.from.ageMonths==null||pair.to.ageMonths==null)return "";
  const point=row=>`${kgText(row.weight)} (${ageText(row.ageMonths)})`;
  return `Porównano: ${point(pair.from)} i ${point(pair.to)}.`;
}
function notRisingText(pair){
  return pair.kind==="loss"?"Obniżono, bo masa ciała jest mniejsza niż wcześniej."
    :`Obniżono, bo masa ciała nie wzrosła przez co najmniej ${a.correction.noGainMonths} miesięcy.`;
}
function comparedPairs(risk){
  const texts=(risk.reasons||[]).map((_,index)=>comparedText(risk.reasonPairs?.[index]));
  const different=[...new Set(texts.filter(Boolean))];
  return {inReasons:different.length>1?texts:[],below:different.length===1?`<div class="intake-compared">${different[0]}</div>`:""};
}
// P-BANER-BEZ-KOREKTY: czy zapotrzebowanie jest obniżane, rozstrzyga silnik planu (energyRyzykoBezKorekty) i podaje to
// w bezKorekty. Ten moduł nie ma kopii tego warunku. Rejestr: docs/clinical/ALGORITHMS.md.
// Wyjątek P-RYZYKO-SZCZUPLE-DZIECKO rozstrzyga ten moduł (mildThinnessOnly); tekst jest wtedy ten sam.
function riskAdjustmentMarkup(risk,teeRaw,teeAdjusted,factor,bezKorekty){
  if(risk.isSmallChild)return smallChildMarkup(risk);
  const compared=comparedPairs(risk);
  const reasons=(risk.reasons||[]).map((reason,index)=>`<li>${reason}${compared.inReasons[index]?` ${compared.inReasons[index]}`:""}</li>`).join("");
  if(bezKorekty||risk.mildThinnessOnly)return `
      <div><strong>Wykryto ryzyko zaburzeń odżywiania – oceń przyczynę.</strong></div>
      ${reasons?`<ul class="intake-reasons">${reasons}</ul>`:""}
      <div>Zapotrzebowania energetycznego nie obniżono.</div>
      ${compared.below}
    `;
  return `
      <div><strong>Wykryto ryzyko zaburze\u0144 od\u017Cywiania \u2013 zastosowano korekt\u0119 zapotrzebowania (\u221215%).</strong></div>
      ${reasons?`<ul class="intake-reasons">${reasons}</ul>`:""}
      <div>TEE przed: <strong>${Math.round(teeRaw)} kcal/d</strong> \u2794 po: <strong>${Math.round(teeAdjusted)} kcal/d</strong> (\xD7${factor}).</div>
      ${risk.massNotRising?`<div class="intake-compared">${notRisingText(risk.massNotRising)} ${comparedText(risk.massNotRising)}</div>`:""}
      ${compared.below}
    `;
}
function E({mountId:i,risk:e,teeRaw:t,teeAdjusted:n,factor:s,bezKorekty:q}){const d=document.getElementById(i);if(!d)return;C(i);const c=document.createElement("div");c.id=A;const r=e.level==="high"?"danger":e.level==="info"?"info":"warn";c.className=`intake-alert ${r}`,c.setAttribute("role","status"),c.setAttribute("aria-live","polite");if(vildaAppSetTrustedHtml(c,riskAdjustmentMarkup(e,t,n,s,q),"app:wrap"),d.appendChild(c),e.level==="info")return;if(d.classList.remove("bmi-warning","bmi-danger"),e.level==="high"){d.classList.add("bmi-danger");try{applyPulse(d,"danger")}catch(o){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",o,{line:19431})}}else{d.classList.add("bmi-warning");try{applyPulse(d,"warning")}catch(o){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",o,{line:19434})}}}function C(i){const e=document.getElementById(i);if(!e)return;const t=document.getElementById(A);if(t&&e.contains(t)&&e.removeChild(t),!e.querySelector(".intake-alert")){e.classList.remove("bmi-warning","bmi-danger");try{clearPulse(e)}catch(n){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("app.js",n,{line:19451})}}}function computeRiskAdjustment({user,bmr,reeKcal,pal,teeRawKcal,history,intakeKcalPerDay,bezKorekty=false,otherReasonInPlan=false}){
  const ree=energyIsNumeric(reeKcal)?reeKcal:Number(bmr)||0;
  const teeRaw=energyIsNumeric(teeRawKcal)?teeRawKcal:isFinite(ree)&&isFinite(Number(pal))?ree*Number(pal):0;
  const risk=x(user,{history,bmr:ree,pal,intakeKcalPerDay,otherReasonInPlan});
  const teeAdjusted=risk.any&&!bezKorekty?Math.max(0,teeRaw*energyFactor(risk)):teeRaw;
  return {teeRaw,teeAdjusted,risk};
}
function previewRiskAdjustment(options){
  const model=computeRiskAdjustment(options);
  return {...model,html:model.risk.any||model.risk.notice?riskAdjustmentMarkup(model.risk,model.teeRaw,model.teeAdjusted,a.correction.teeFactor,options.bezKorekty):""};
}
function N(options){
  const model=computeRiskAdjustment(options);
  const mountId=options.mountId||a.ui.mountId;
  if(model.risk.any||model.risk.notice){
    try{E({mountId,risk:model.risk,teeRaw:model.teeRaw,teeAdjusted:model.teeAdjusted,factor:a.correction.teeFactor,bezKorekty:options.bezKorekty})}
    catch(error){if(typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch==="function")globalThis.vildaLogSwallowedCatch("app.js",error,{line:19473})}
  }else{
    try{C(mountId)}
    catch(error){if(typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch==="function")globalThis.vildaLogSwallowedCatch("app.js",error,{line:19475})}
  }
  return model;
}
window.anorexiaRiskAdjust=N,window.detectAnRisk=x,/* P-DIETA-PRZYROST rata D: progi modulu jako dane (tylko odczyt) — silnik planu bierze stad prog BMI 17,5, zamiast go kopiowac. */window.anorexiaRiskThresholds=a;
const moduleApi={__vildaAnorexiaRiskModule:true,version:"1.0.0",detectAnRisk:x,anorexiaRiskAdjust:N,previewRiskAdjustment,thresholds:a};
window.VildaAnorexiaRisk=moduleApi;
window.vildaAnorexiaRisk=moduleApi;
window.vildaAnorexiaRiskVersion=function(){return moduleApi.version};
})();
