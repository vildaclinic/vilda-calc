// The loader owns one Free session. Never mount an asynchronously returned
// script against a different user, plan or copy of the Start document.
document.currentScript?.mountVildaFree?.(function mountFreeGrowth(isCurrent, signal) {
  function listen(element, type, callback) {
    element?.addEventListener(type, event => {
      if (!signal.aborted && isCurrent()) callback(event);
    }, {signal});
  }
  function le() {
    return l('basicGrowthName')?.value?.trim() || l('name')?.value?.trim() || '';
  }

const basicGrowthRowMetadata=new WeakMap;
function readSupportedBasicGrowthRowMetadata(data){
  const metadata={};
  if(!data||typeof data!=="object")return metadata;
  for(const key of ["uid","dateISO"]){if(typeof data[key]==="string"&&data[key].trim())metadata[key]=data[key]}
  if(typeof data.boneAgeYears==="number"&&Number.isFinite(data.boneAgeYears)&&data.boneAgeYears>0)metadata.boneAgeYears=data.boneAgeYears;
  return metadata;
}
function withBasicGrowthRowMetadata(row,measurement){
  const metadata=basicGrowthRowMetadata.get(row);
  return metadata?Object.assign(measurement,metadata):measurement;
}
// Dzień zapisanego pomiaru z wiersza (P-WIEK-PO-ZMIANIE-DATY).
window.vildaBasicGrowthRowDay=row=>basicGrowthRowMetadata.get(row)?.dateISO||'';
function l(e){return document.getElementById(e)}
function ne(e,t,n){if(!e)return!1;const a=t==null?"":String(t);try{return typeof window<"u"&&window.VildaHtml&&typeof window.VildaHtml.setTrustedHtml=="function"?window.VildaHtml.setTrustedHtml(e,a,{context:n||"basicGrowth"}):(e.textContent=a,!0)}catch(r){return typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("growth-basic-module.js",r,{helper:"basicGrowthSetTrustedHtml",context:n||""}),!1}}
function q(e){if(!e)return!1;try{return typeof window<"u"&&window.VildaHtml&&typeof window.VildaHtml.clearHtml=="function"?window.VildaHtml.clearHtml(e):(e.textContent="",!0)}catch(t){return typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("growth-basic-module.js",t,{helper:"basicGrowthClearHtml"}),!1}}
function ge(e,t,n){try{const a=window.VildaLogger||window.vildaLogger||null;a&&typeof a.error=="function"&&a.error("growth-basic-module",e||"B\u0142\u0105d modu\u0142u podstawowego wzrastania",t||null,n||null)}catch(a){typeof window<"u"&&window.__VILDA_DEBUG&&window.console&&typeof window.console.warn=="function"&&window.console.warn("[VildaLogger][growth-basic-module] Nie uda\u0142o si\u0119 zapisa\u0107 logu diagnostycznego",a)}}
function h(e,t,n){try{const a=window.VildaLogger||window.vildaLogger||null;a&&typeof a.warn=="function"&&a.warn("growth-basic-module",e||"Ostrze\u017Cenie modu\u0142u podstawowego wzrastania",t||null,n||null)}catch(a){typeof window<"u"&&window.__VILDA_DEBUG&&window.console&&typeof window.console.warn=="function"&&window.console.warn("[VildaLogger][growth-basic-module] Nie uda\u0142o si\u0119 zapisa\u0107 logu diagnostycznego",a)}}
function x(e,t){const n=e||"Generator siatek centylowych nie jest jeszcze gotowy. Od\u015Bwie\u017C stron\u0119 i spr\xF3buj ponownie.";try{if(window.VildaDeps&&typeof window.VildaDeps.notifyMissingDependencies=="function"){t?window.VildaDeps.notifyMissingDependencies(t,{message:n}):window.VildaDeps.showDependencyNotice(n,{moduleName:"growth-basic-module-chart"});return}}catch(a){h("Zignorowany b\u0142\u0105d pomocniczy w module podstawowego wzrastania",a)}try{if(typeof window.patientReportShowToast=="function"){window.patientReportShowToast(n);return}}catch(a){h("Zignorowany b\u0142\u0105d pomocniczy w module podstawowego wzrastania",a)}try{window.alert(n)}catch(a){h("Zignorowany b\u0142\u0105d pomocniczy w module podstawowego wzrastania",a)}}
function S(e){const t=parseFloat(e);return Number.isFinite(t)?t:null}
function fe(e){try{return JSON.parse(JSON.stringify(e))}catch(t){return h("Nie uda\u0142o si\u0119 sklonowa\u0107 danych podstawowego wzrastania",t),e}}
function P(){if(typeof window.getAgeDecimal=="function"){const n=window.getAgeDecimal();return Number.isFinite(n)?n:NaN}const e=S(l("age")?.value),t=S(l("ageMonths")?.value);return e===null&&t===null?NaN:(e||0)+(t||0)/12}
function de(){const e=document.querySelectorAll("#basicGrowthMeasurements .measure-row"),t=[];return e.forEach(n=>{const a=S(n.querySelector(".bg-age-years")?.value),r=S(n.querySelector(".bg-age-months")?.value);if(a===null&&r===null)return;const i=(a||0)+(r||0)/12,s=Math.round(i*12),d=S(n.querySelector(".bg-height")?.value),u=S(n.querySelector(".bg-weight")?.value);t.push(withBasicGrowthRowMetadata(n,{ageYears:i,ageMonths:s,height:d,weight:u}))}),t.sort((n,a)=>n.ageMonths-a.ageMonths)}
function D(){const e=document.querySelectorAll("#basicGrowthMeasurements .measure-row");e.forEach(t=>{const n=t.querySelector(".remove-measure");n&&(n.style.display=e.length>1?"inline-block":"none")})}
function _(){const e=P();document.querySelectorAll("#basicGrowthMeasurements .bg-age-years").forEach(n=>{Number.isFinite(e)&&(n.max=Math.max(0,Math.floor(e)))})}
function O(e){const t=l("basicGrowthMeasurements");if(!t)return null;const n=document.createElement("div");basicGrowthRowMetadata.set(n,readSupportedBasicGrowthRowMetadata(e));n.className="measure-row",ne(n,`
      <div class="measure-row-sep"></div>
      <div class="measure-row-top">
        <label>Wiek (lata):
          <input type="number" class="bg-age-years" min="0" max="18" step="1">
        </label>
        <label>Wiek (miesi\u0105ce):
          <input type="number" class="bg-age-months" min="0" max="11" step="1">
        </label>
        <label>Wzrost (cm):
          <input type="number" class="bg-height" min="40" max="250" step="0.1">
        </label>
      </div>
      <div class="measure-row-bot">
        <label>Waga (kg):
          <input type="number" class="bg-weight" min="1" max="200" step="0.1">
        </label>
        <button type="button" class="icon remove-measure" title="Usu\u0144 ten pomiar">&times;</button>
      </div>
    `,"growth-basic:row"),t.appendChild(n);const a=(i,s)=>{const d=n.querySelector(i);d&&(d.value=s==null||Number.isNaN(s)?"":String(s))};if(e&&typeof e=="object"){const i=Number.isFinite(e.ageMonths)?e.ageMonths:Math.round((e.ageYears||0)*12),s=Math.floor(i/12),d=i-s*12;a(".bg-age-years",s),a(".bg-age-months",d),a(".bg-height",e.height),a(".bg-weight",e.weight)}const r=n.querySelector(".remove-measure");return r&&listen(r,"click",()=>{try{n.remove()}catch(i){h("Zignorowany b\u0142\u0105d pomocniczy w module podstawowego wzrastania",i)}D(),z()}),n.querySelectorAll("input").forEach(i=>{listen(i,"input",z),listen(i,"change",z)}),_(),D(),n}
function X(e){O(e||null),z()}
function we(){const e=P(),t=S(l("height")?.value),n=S(l("weight")?.value),a=Number.isFinite(e)&&e<18,r=typeof window.getDefaultGrowthDataSource=="function"?window.getDefaultGrowthDataSource(e,!1):e<(window.OLAF_DATA_MIN_AGE||3)?"WHO":"OLAF",i=document.querySelector('input[name="dataSource"]:checked'),s=i&&i.value?String(i.value).toUpperCase():r;let d=s;(d==="PALCZEWSKA"||d==="OLAF"&&e<(window.OLAF_DATA_MIN_AGE||3))&&(d=r==="PALCZEWSKA"?e<(window.OLAF_DATA_MIN_AGE||3)?"WHO":"OLAF":r),d!=="OLAF"&&d!=="WHO"&&(d=e<(window.OLAF_DATA_MIN_AGE||3)?"WHO":"OLAF");let u=a,f="";a?(!(t>0)||!(n>0))&&(u=!1,f="Uzupe\u0142nij aktualny wzrost i wag\u0119 w karcie \u201EDane u\u017Cytkownika\u201D, aby wygenerowa\u0107 siatk\u0119 centylow\u0105."):(u=!1,f="Modu\u0142 \u201EObliczenia wzrostowe\u201D jest dost\u0119pny tylko dla dzieci i m\u0142odzie\u017Cy poni\u017Cej 18 lat.");let p=d==="WHO"?"W module \u201EObliczenia wzrostowe\u201D generowana jest siatka WHO.":"W module \u201EObliczenia wzrostowe\u201D generowana jest siatka OLAF.";return s==="PALCZEWSKA"&&(p=d==="WHO"?"W tym module dost\u0119pne s\u0105 siatki WHO lub OLAF. Zamiast Palczewskiej wybrano WHO.":"W tym module dost\u0119pne s\u0105 siatki WHO lub OLAF. Zamiast Palczewskiej wybrano OLAF."),{visible:a,supported:u,source:d,label:d==="WHO"?"Generuj siatk\u0119 WHO":"Generuj siatk\u0119 OLAF",hint:p,message:f}}
function Ge(){const e=P(),t=Math.round((Number.isFinite(e)?e:0)*12),n=l("sex")?l("sex").value:"M",a=S(l("height")?.value),r=S(l("weight")?.value),i=de(),s=le();return{measurements:i,growthVelocity:window.basicGrowthData&&typeof window.basicGrowthData.growthVelocity=="number"?window.basicGrowthData.growthVelocity:null,growthVelocityUsedLastYear:!!(window.basicGrowthData&&window.basicGrowthData.growthVelocityUsedLastYear),growthVelocityContext:window.basicGrowthData&&window.basicGrowthData.growthVelocityContext||"",growthVelocityGapM:window.basicGrowthData&&window.basicGrowthData.growthVelocityGapM||null,tempo:window.basicGrowthData?.tempo||null,currentAgeMonths:t,currentHeight:a,currentWeight:r,sex:n,name:s,sourceModule:"basicGrowth",isLosingGrowth:!!(window.basicGrowthData&&window.basicGrowthData.isLosingGrowth),targetHeight:null,targetStats:null,boneAgeMonths:null,currentArrowEnabled:!1,currentArrowComment:""}}
function Bba(rows){
  var ctx={};
  try{var ps=window.VildaPubertalStatus;
    if(ps&&typeof ps.kontekstWzrastania==="function")ctx=ps.kontekstWzrastania({plec:l("sex")?.value,wiekLat:P()});
  }catch{}
  try{var api=window.VildaBoneAge,b=api&&typeof api.normContext==="function"?api.normContext():null;
    if(!b){var last=null;(rows||[]).forEach(function(row){if(row&&typeof row.boneAgeYears==="number"&&Number.isFinite(row.boneAgeYears)&&row.boneAgeYears>0&&(!last||row.ageMonths>last.ageMonths))last=row});
      last&&(b={baMonths:Math.round(last.boneAgeYears*12),atAgeMonths:last.ageMonths});}
    b&&(ctx.boneAge=b);
  }catch{}
  return ctx;
}
// P-FREE-DOROSLY-HISTORIA: from the age of 18 this card is hidden and calculates nothing. The measurements stay
// in the form and in the save, without results. With a blank age only an earlier measurement from the age of 18
// proves an adult.
let released=false;
function adultHistory(age){
  const rows=released?[]:de();
  return rows.length&&(age>=18||rows.some(row=>row.ageMonths>=216))?{measurements:rows}:null;
}
// The age or sex of an adult without a patient card changed, so this can be another person. Rows typed for a child
// only stop counting: they come back when the age is corrected to that of a child, as before. Only a new history
// ends that. An age below 18 can be just the first digit of an adult's age, also after that adult has been saved.
function releaseAdult(wasAdult){
  if(wasAdult&&!released&&l("basicGrowthMeasurements")){q(l("basicGrowthMeasurements"));O()}
  released=true;
  z();
}
function refreshBasicResult(callback, element) {
  const render = callback;
  callback = () => { if (isCurrent()) render(); };
  const html = window.VildaHtml;
  return html && typeof html.refreshResult === "function"
    ? html.refreshResult("basic-growth-result", callback, element)
    : callback();
}
function z(){
  const e=l("basicGrowthResults");_();const t=P();if(!Number.isFinite(t)||t>=18){window.basicGrowthData=adultHistory(t),refreshBasicResult(function(){e&&(q(e),e.style.borderColor="",e.style.fontSize="")},e),W();return}const n=Math.round(t*12),a=l("sex")?l("sex").value:"M",r=S(l("height")?.value),i=S(l("weight")?.value),s=de(),d=le();let u=null,f=!1,p="",A=null;const currentDateISO=window.VildaDobAge?.measurementDayForVelocity?.()||null;
const E=s.filter(w=>w&&typeof w.height=="number"&&Number.isFinite(w.height)).sort((w,b)=>w.ageMonths-b.ageMonths);let Tm0=null;if(E.length>=1&&typeof r=="number"&&Number.isFinite(r)){/* P-TEMPO: tempo liczy WYLACZNIE VildaTempoWzrastania; tu tylko odczyt. */const Tm1=window.VildaTempoWzrastania&&typeof window.VildaTempoWzrastania.policz=="function"?window.VildaTempoWzrastania.policz(E,{ageMonths:n,height:r,dateISO:currentDateISO},a,Bba(s)):null;if(Tm1&&typeof Tm1.cmPerYear=="number"){Tm0=Tm1,u=Tm1.cmPerYear,A=Tm1.gapM,f=!!Tm1.usedLastYear,p=f?`ostatnich ${Math.round(A)} mies.`:typeof window.formatVelocityContext=="function"?window.formatVelocityContext(Tm1.para.od.ageMonths,n,!1):""}}let L=!1,Lx=null,Ly=null;if(E.length>=1&&typeof r=="number"&&Number.isFinite(r)&&typeof window.calcPercentileStats=="function"){const Ls=(hv,ay)=>{try{/* P-SDS-2: regula siatki zyje w silniku SDS wzrostu; calcPercentileStats ja stosuje. */const st=window.calcPercentileStats(hv,a,ay,"HT");return st&&typeof st.sd=="number"&&Number.isFinite(st.sd)?st:null}catch{return null}},w=E.find(q=>q&&Number(q.ageMonths)>=36&&typeof q.ageYears=="number"&&typeof q.height=="number")||null;if(w&&n-w.ageMonths>0){const b=Ls(w.height,w.ageYears),C=Ls(r,t);if(b&&C){const G=C.sd-b.sd;G<=-1&&(L=!0,Lx=G,Ly=w.ageYears)}}}let V=!1,F="";Tm0&&(V=!!Tm0.alarm,F=Tm0.normLabel||"");let TJ=null;try{window.VildaTrajectoryAnalysis&&typeof window.VildaTrajectoryAnalysis.analyze=="function"&&(TJ=window.VildaTrajectoryAnalysis.analyze({measurements:s,currentDateISO,currentAgeMonths:n,currentAgeYears:t,currentHeight:r,currentWeight:i,sex:a,source:window.bmiSource,context:(function(){try{var c9=Bba(s);/* P-OSTATNI-2b: wspolny kontekst GH/otylosc/MPH jak w Karcie pacjenta. */try{var J9=window.VildaTrajectoryAnalysis,mh=l("advMotherHeight"),fh=l("advFatherHeight"),k9=J9&&typeof J9.buildClinicalContext=="function"?J9.buildClinicalContext({ghTherapyPoints:window.ghTherapyPoints,obesityTherapyPoints:window.obesityTherapyPoints,motherHeightCm:mh?parseFloat(mh.value):NaN,fatherHeightCm:fh?parseFloat(fh.value):NaN,sex:a,source:window.bmiSource}):null;k9&&(k9.gh&&(c9.gh=k9.gh),k9.red&&(c9.red=k9.red),/* P-GH-WZNOWIENIE: kursy leczenia obok koperty (jak karta zaawansowana) */k9.ghKursy&&(c9.ghKursy=k9.ghKursy),k9.redKursy&&(c9.redKursy=k9.redKursy),typeof k9.mpSds=="number"&&isFinite(k9.mpSds)&&(c9.mpSds=k9.mpSds))}catch{}return c9}catch{return null}})()}))}catch{TJ=null}if(TJ){try{let F9=null;for(const m9 of TJ.metrics||[])m9.metric==="height"&&(F9=m9.redFlag||null);L=!!F9,Lx=F9?F9.dSds:null,Ly=F9?F9.baseAgeMonths/12:null,TJ.velocity&&typeof TJ.velocity.cmPerYear=="number"&&(Tm0=TJ.velocity,u=TJ.velocity.cmPerYear,A=TJ.velocity.gapM,f=!!TJ.velocity.usedLastYear),V=!!(TJ.velocity&&TJ.velocity.alarm),F=TJ.velocity&&TJ.velocity.threshold&&TJ.velocity.threshold.label?TJ.velocity.threshold.label:F}catch{}}window.basicGrowthData={measurements:s,growthVelocity:u,growthVelocityUsedLastYear:f,growthVelocityContext:p,growthVelocityGapM:A,tempo:Tm0,currentAgeMonths:n,currentHeight:r,currentWeight:i,sex:a,name:d||"",isLosingGrowth:L,isSlowVelocity:V};refreshBasicResult(function(){if(e){let w="";if(u!==null&&Number.isFinite(u)){const Tf=Tm0&&window.VildaTempoWzrastania&&typeof window.VildaTempoWzrastania.formatuj=="function"?window.VildaTempoWzrastania.formatuj(Tm0):null;if(Tf){const Tn=Tf.odstep?` (${Tf.odstep}${Tf.pozaOknem?", poza oknem oceny normy":""})`:Tf.pozaOknem?" (poza oknem oceny normy)":"",To=Tf.ocena?` \u2014 ${Tf.ocena.zdanie}`:"";w+=`<p><strong>${Tf.etykieta}:</strong> ${Tf.wartosc}<span style="opacity:0.85;">${Tn}</span>${To}</p>`;if(Tf.opisPary)w+="<p><small>"+Tf.opisPary+"</small></p>"}else w+=`<p><strong>Tempo wzrastania:</strong> ${u.toFixed(1).replace(".",",")} cm/rok</p>`}else w+="<p><em>Brak wystarczaj\u0105cych danych (wymagane \u22652 pomiary wzrostu oddalone o \u22656 miesi\u0119cy), aby obliczy\u0107 tempo wzrastania.</em></p>";/* P-PRO-BEZ-BANEROW (decyzje wlasciciela 2026-10-20): w trybie profesjonalnym bez banerow karty (tempo, obnizenie pozycji) i bez ramki alarmowej */let AB="";const PB=false;try{TJ&&typeof window.VildaTrajectoryAnalysis.buildCardAlertsHtml=="function"&&(AB=window.VildaTrajectoryAnalysis.buildCardAlertsHtml(TJ,{profesjonalny:PB})||"")}catch{AB=""}if(AB)w+=AB;else{if(L&&!PB){const q0=typeof Lx=="number"&&Number.isFinite(Lx)?(function(z9g){return(parseFloat(z9g)===0?"":Lx<0?"\u2212":"+")+z9g.replace(".",",")})(Math.abs(Lx).toFixed(2)):null,q1=typeof Ly=="number"&&Number.isFinite(Ly)?(Math.round(Ly*10)/10).toString().replace(".",","):null,q2=q0?" (zmiana hSDS: "+q0+(q1?" wzgl\u0119dem pomiaru z ok. "+q1+" r.\u017C.":"")+")":"";w+='<p style="color: var(--danger); font-weight:600;">Z analizy siatki centylowej wynika istotne obni\u017Cenie pozycji centylowej wzrostu'+q2+' \u2014 obraz deceleracji wzrastania, wskazana konsultacja endokrynologiczna, <a href="https://vildaclinic.pl" target="_blank" rel="noopener noreferrer" style="color: var(--danger); text-decoration: underline;">um\xF3w wizyt\u0119</a></p>'}if(V&&!PB){const b=F?` <span style="font-weight:400;">(norma: ${F})</span>`:"";w+=`<p style="color: var(--danger); font-weight:600;">Tempo wzrastania poni\u017Cej normy dla wieku, wskazana konsultacja endokrynologiczna, <a href="https://vildaclinic.pl" target="_blank" rel="noopener noreferrer" style="color: var(--danger); text-decoration: underline;">um\xF3w wizyt\u0119</a>${b}</p>`}}ne(e,w,"growth-basic:resultsEl");try{typeof window.clearPulse=="function"&&window.clearPulse(e)}catch(b){h("Zignorowany b\u0142\u0105d pomocniczy w module podstawowego wzrastania",b)}if(e.style.borderColor="",e.style.fontSize="",!PB&&(V||L)){e.style.borderColor="var(--danger)",e.style.fontSize="1.15rem";try{typeof window.applyPulse=="function"&&window.applyPulse(e,"danger")}catch(b){h("Zignorowany b\u0142\u0105d pomocniczy w module podstawowego wzrastania",b)}}else e.style.borderColor="var(--primary)"}},e);Z()}
async function Ce(){const e=we();if(!e.supported){e.message&&x(e.message);return}if(window.VildaDeps&&typeof window.VildaDeps.checkModuleDeps=="function"){const s=window.VildaDeps.checkModuleDeps("growth-basic-module-chart",{silent:!0});if(s&&s.ok===!1){x("Generator siatek centylowych nie jest jeszcze gotowy. Od\u015Bwie\u017C stron\u0119 i spr\xF3buj ponownie.",s);return}}const t=window.VildaDeps&&typeof window.VildaDeps.requireFunction=="function"?window.VildaDeps.requireFunction("generateCentileChart",{moduleName:"growth-basic-module-chart"}):typeof window.generateCentileChart=="function"?window.generateCentileChart:null;if(!t){x("Generator siatek centylowych nie jest jeszcze gotowy. Od\u015Bwie\u017C stron\u0119 i spr\xF3buj ponownie.");return}
  try {
    await t({source: e.source, isCurrent, freeGrowthData: fe(Ge())});
  } catch (error) {
    if (!isCurrent()) return;
    ge('Nie udało się wygenerować podstawowej siatki centylowej', error, {source: e.source});
    x(error?.message || 'Nie udało się wygenerować siatki centylowej.');
  }
}
function Z(){const e=l("generateCentileChartBasic");if(!e)return;const t=we();e.textContent=t.label||"Generuj siatk\u0119 centylow\u0105",e.disabled=!t.supported,e.title=t.supported?t.hint||"":t.message||""}
function W(){const e=l("growthCalculationsSection"),t=l("growthCalculationsForm"),n=P(),a=Number.isFinite(n)&&n<18;e&&(e.style.display=a?"block":"none"),!a&&t&&(t.style.display="none"),Z()}
function Ne(){try{const e=typeof window<"u"?window.VildaPersistence:null,t=e&&typeof e.readPreferenceJSON=="function"?e.readPreferenceJSON("CARD_COLLAPSE_STATE",{}):{},n=l("growthCalculationsForm");if(!n)return;t.growthCalculationsForm===!1?n.style.display="none":t.growthCalculationsForm===!0&&(n.style.display="block")}catch(e){h("Zignorowany b\u0142\u0105d pomocniczy w module podstawowego wzrastania",e)}}
function ke(){const e=l("growthCalculationsForm");if(e)try{const t=typeof window<"u"?window.VildaPersistence:null;if(!t||typeof t.writePreferenceJSON!="function")return;const n=typeof t.readPreferenceJSON=="function"?t.readPreferenceJSON("CARD_COLLAPSE_STATE",{}):{},a=window.getComputedStyle(e);n.growthCalculationsForm=a.display!=="none",t.writePreferenceJSON("CARD_COLLAPSE_STATE",n,{force:!0})}catch(t){h("Zignorowany b\u0142\u0105d pomocniczy w module podstawowego wzrastania",t)}}

// A Free measurement stays in the Free editor. It is never mirrored to or
// hydrated from a separate clinical history, even after a results-mode event.
function hydrate(options = {}) {
  const box = l('basicGrowthMeasurements');
  if (!box) return;
  released = false;
  if (Object.hasOwn(options, 'data')) {
    const data = options.data;
    const source = data && typeof data === 'object' && !Array.isArray(data)
      ? data : {measurements: Array.isArray(data) ? data : []};
    window.basicGrowthData = JSON.parse(JSON.stringify(source));
  }
  q(box);
  const rows = window.basicGrowthData?.measurements;
  const age = row => Number.isFinite(row.ageMonths) ? row.ageMonths : Math.round((row.ageYears || 0) * 12);
  if (!Array.isArray(rows) || !rows.length) {
    O();
    return;
  }
  for (const row of rows.slice().sort((a, b) => age(a) - age(b))) O(row);
  if (!options.skipRecalc) z();
}

function setup() {
  const form = l('growthCalculationsForm');
  if (!form) return;
  listen(document, 'vilda:puberty-assessment-changed', z);
  listen(l('toggleGrowthCalculations'), 'click', () => {
    form.style.display = form.style.display === 'block' ? 'none' : 'block';
    ke();
  });
  listen(l('basicGrowthAddMeasurementBtn'), 'click', () => X());
  listen(l('generateCentileChartBasic'), 'click', Ce);
  const name = l('name'), basicName = l('basicGrowthName');
  function copyName(from, to) {
    if (!from || !to || to.value === from.value) return;
    to.value = from.value;
    to.dispatchEvent(new Event('input', {bubbles: true}));
  }
  listen(basicName, 'input', () => {
    if (!name?.disabled && !name?.readOnly) copyName(basicName, name);
    window.updateSaveBtnVisibility?.();
    z();
  });
  listen(basicName, 'change', z);
  for (const event of ['input', 'change']) {
    listen(name, event, () => copyName(name, basicName));
    for (const field of ['age', 'ageMonths', 'height', 'weight', 'sex']) {
      listen(l(field), event, () => { W(); z(); });
    }
    listen(l('advBoneAge'), event, z);
  }
  for (const item of document.querySelectorAll('input[name="dataSource"]')) listen(item, 'change', Z);
  listen(l('clearAllDataBtn'), 'click', () => { window.basicGrowthData = {measurements: []}; });
  if (basicName && name) {
    basicName.disabled = name.disabled;
    basicName.readOnly = name.readOnly;
    basicName.value = name.value;
  }
  Ne();
  hydrate({skipRecalc: true});
  W();
  z();
}

const actions = {
  vildaRehydrateBasicGrowthFromState: hydrate,
  calculateBasicGrowth: z,
  addBasicGrowthMeasurementRow: X,
  vildaReleaseAdultBasicGrowth: releaseAdult,
};
for (const [name, action] of Object.entries(actions)) {
  const bound = (...args) => {
    if (!signal.aborted && isCurrent()) return action(...args);
  };
  window[name] = bound;
  signal.addEventListener('abort', () => {
    if (window[name] === bound) delete window[name];
  }, {once: true});
}
signal.addEventListener('abort', () => { delete window.basicGrowthData; }, {once: true});
setup();
});
