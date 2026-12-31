(function(a){"use strict";if(!a||a.VildaEstimatedIntakeUI&&a.VildaEstimatedIntakeUI.__vildaEstimatedIntakeUiModule)return;const d="1.0.0",u="8Q-6";function m(n){return Array.isArray(n)?n:[]}function v(n){const t=n||{},e=t.dependencies||t.deps||{};return{energyRenderModeBadgeHtml:typeof e.energyRenderModeBadgeHtml=="function"?e.energyRenderModeBadgeHtml:typeof a.energyRenderModeBadgeHtml=="function"?a.energyRenderModeBadgeHtml:null}}function w(n,t){const e=Number(n);return Number.isFinite(e)?e.toFixed(t??2).replace(".",","):"\u2014"}function c(n,t){const e=Number(n);return Number.isFinite(e)?(e>0?"+":"")+e.toFixed(t??2).replace(".",","):"\u2014"}function B(n){const t=Number(n);return Number.isFinite(t)?t.toFixed(1):"\u2014"}function b(n){return Math.round(n)}function k(n,t){const e=v(t);return!n||typeof e.energyRenderModeBadgeHtml!="function"?"":`<div class="energy-mode-badge-row energy-mode-badge-row--results">${e.energyRenderModeBadgeHtml(n)}</div>`}function g(n){return Object.assign({step:u,kind:"estimated-intake-results-render-model",readOnly:!0,rendersDom:!1,mutatesDom:!1,commitsWindowState:!1,mutatesWindowState:!1,didCallWindowUpdate:!1,html:"",branch:"unknown",legendVisible:!1,hasModeBadge:!1},n||{})}// P-SPOZYCIE-OKRES: teksty wyniku wspólne dla karty i okna w Gabinecie. Rejestr: docs/clinical/ALGORITHMS.md.
const ROW_NOTES={
  "visit":"Dzisiejsza wizyta",
  "visit-replaced":"Dzisiejsza wizyta. Do okresu liczy się późniejszy pomiar z tego miesiąca",
  "latest-in-month":"Koniec okresu: najpóźniejszy pomiar z tego miesiąca",
  "period-start":"Początek okresu",
  "earlier-period":"Wcześniejszy okres",
  "too-close":"Tylko sprawdzenie spadku masy: za krótki odstęp",
  "other-in-month":"Tylko sprawdzenie spadku masy: do okresu liczy się inny pomiar z tego miesiąca",
  "too-old":"Tylko sprawdzenie spadku masy: starszy niż 24 miesiące",
  "no-energy-norm":"Nie liczony do spożycia: przed 6. miesiącem życia nie ma normy energii",
  "same-month":"Nie liczony: w tym samym miesiącu jest późniejszy pomiar",
  "after-visit":"Nie liczony: późniejszy niż ta wizyta"
};
function ageText(months){
  const whole=Math.round(months);
  return `${whole>=12?`${Math.floor(whole/12)}\xA0l.\xA0`:""}${whole%12}\xA0mies.`;
}
function maintenanceHtml(maintenance,label){
  if(maintenance?.infant==="under-6")return "<p><strong>Energia:</strong> dla wieku poniżej 6 miesięcy normy nie podają liczbowej wartości energii.</p>";
  if(!Number.isFinite(maintenance?.rawKcal))return "";
  if(maintenance.infant==="butte")return `<p><strong>TEE:</strong> ok. <b>${b(maintenance.rawKcal)}</b> kcal/d.<br><span class="muted">Wyliczenie wg Butte dla 6–11 mies.</span></p>`;
  const pal=maintenance.palUsed!=null?String(B(maintenance.palUsed)).replace(".",","):"—";
  return `<p><strong>${label}</strong> ok. <b>${b(maintenance.rawKcal)}</b> kcal/d (PAL ${pal}${maintenance.wzor?"; "+maintenance.wzor:""}).${correctionHtml(maintenance)}</p>`;
}
// „W planie diety przyjęto” tylko wtedy, gdy plan liczy tę samą masę i ten sam poziom aktywności.
function correctionHtml(maintenance){
  if(!Number.isFinite(maintenance?.correctedKcal))return "";
  const corrected=`${b(maintenance.correctedKcal)} kcal/d.`;
  return `<br><span class="muted">Przed korektą −15%. ${maintenance.asInPlan?"W planie diety przyjęto":"Po korekcie:"} ${corrected}</span>`;
}
function periodNotes(period){
  if(!period)return "";
  const notes=[];
  if(period.missing)notes.push(period.noNorm?"Przed 6. miesiącem życia nie ma normy energii, więc spożycia nie obliczono.":period.infant?"Nie ma wcześniejszego pomiaru, więc spożycia nie obliczono.":"Nie ma pomiaru sprzed 2–24 miesięcy, więc spożycia nie obliczono.");
  if(period.short)notes.push("Okres 2 miesięcy: wynik orientacyjny.");
  if(period.lossMonths)notes.push(`To średnia z ${period.months} miesięcy. Nie pokazuje spadku z ${period.lossMonths===1?"ostatniego miesiąca":`ostatnich ${period.lossMonths} miesięcy`}.`);
  return notes.map(text=>`<p class="intake-period-note">${text}</p>`).join("");
}
function rowNotesHtml(rows,notes){
  if(!Array.isArray(notes)||notes.length!==rows.length)return "";
  const items=rows.map((row,index)=>({row,note:notes[index]})).sort((left,right)=>right.row.months-left.row.months);
  return `<ul class="intake-row-notes" aria-label="Pomiary w obliczeniu">${items.map(({row,note})=>
    `<li><strong>${ageText(row.months)}</strong> <span>${String(row.height).replace(".",",")} cm</span> <span>${kg(row.weight)} kg</span> <span class="intake-row-note">${ROW_NOTES[note]||""}</span></li>`).join("")}</ul>`;
}
function kg(value){
  const text=String(Math.round(value*100)/100);
  return (text.includes(".")?text:text+".0").replace(".",",");
}
function noCurrentHtml(){
  return g({branch:"no-current-measurement",html:"<p>Wpisz dzisiejszą masę i wzrost, aby zobaczyć wynik.</p>",legendVisible:!1});
}
function p(){return g({branch:"empty-rows-message",rowCount:0,html:"<p>Uzupe\u0142nij co najmniej dwa wiersze, aby wyliczy\u0107 szacowane spo\u017Cycie kalorii na podstawie zmiany masy.</p>",legendVisible:!1})}function f(n,t){const e=n||{},s=e&&e.single?e.single:null,i=s?s.energy:null,l=s&&i&&i.modeBadge?i.modeBadge:e&&e.modeBadge?e.modeBadge:null,o=k(l,t);let r;if(s&&s.kind==="infant-under-6")r=`${o}<p><strong>Energia:</strong> dla wieku poni\u017Cej 6 miesi\u0119cy normy nie podaj\u0105 liczbowej warto\u015Bci energii.</p>`;else if(s&&s.kind==="infant-butte")r=`${o}<p><strong>TEE:</strong> ok. <b>${b(s.teeRawKcal)}</b> kcal/d.<br><span class="muted">Wyliczenie wg Butte dla 6\u201311 mies.</span></p>`;else if(Number.isFinite(e.maintenance?.rawKcal)){r=`${o}${maintenanceHtml(e.maintenance,"Utrzymanie masy:")}
        <p class="muted">Dodaj drugi pomiar, aby obliczyć nadwyżkę/deficyt z trendu masy.</p>`}else{const C=s?s.maintenanceKcal:null,z=s&&s.palUsed!=null?s.palUsed:null;r=`${o}<p><strong>Utrzymanie masy:</strong> ok. <b>${b(C)}</b> kcal/d (PAL ${z!=null?/* P-DIETA-AUDYT2 A8: przecinek dziesietny jak w pozostalych kartach */String(B(z)).replace(".",","):"\u2014"}${/* P-SPOZYCIE-REE: rownanie REE jak w planie (Molnar przy nadmiarze masy 10-18 lat) */s&&s.energy&&s.energy.reeRownanie&&s.energy.reeRownanie.wzor?"; "+s.energy.reeRownanie.wzor:""}).<br>
        <span class="muted">Dodaj drugi pomiar, aby obliczy\u0107 nadwy\u017Ck\u0119/deficyt z trendu masy.</span></p>`}return g({branch:"single-row-maintenance",rowCount:1,singleKind:s&&s.kind?s.kind:null,html:r,legendVisible:!1,hasModeBadge:!!o})}function y(n,t){const e=n||{},s=m(e.rows),i=m(e.intervals),l=e&&e.modeBadge?e.modeBadge:null;let o=k(l,t);return i.forEach(function(r){r&&(o+=`<div class="intake-result-card">
      <p><strong>W okresie</strong> ${ageText(r.from*12)} → ${ageText(r.to*12)}</p>
      <p><strong>Dni:</strong> ${r.days}</p>
      <p><strong>\u0394 masa:</strong> ${c(r.dW,2)} kg</p>
      <p><strong>Oczekiwany przyrost:</strong> ${r.isChild?c(r.expectedGain,2)+" kg":"\u2014"}</p>
      <p><strong>\u0394 vs norma:</strong> ${r.isChild?c(r.deltaVsNorm,2)+" kg":"\u2014"}</p>
      <p><strong>Bilans energii (kcal/d):</strong> ${r.energyDeltaPerDay>=0?"+":""}${r.energyDeltaPerDay}</p>
      <p><strong>Szacowane spożycie (kcal/d):</strong> ${r.intakePerDay}</p>
    </div>`)}),e.maintenance&&(o+=`<div class="intake-result-card">${maintenanceHtml(e.maintenance,"Dziś: utrzymanie masy ciała:")}</div>`),o+=periodNotes(e.period),e&&e.hasChildIntervals&&(o+='<p class="muted intake-results-note" style="margin:.25rem 0 0;">* Oczekiwany przyrost \u2013 przyrost masy oszacowany na podstawie medianowych (50 c) przyrost\xF3w dla wieku oraz rzeczywistego wzrostu dziecka.</p>'),o+=rowNotesHtml(s,e.rowNotes),g({branch:"multi-row-interval-render",rowCount:s.length||(Number.isFinite(Number(e.rowCount))?Number(e.rowCount):null),intervalCount:i.length,html:o,legendVisible:(s.length||Number(e.rowCount)||0)>=2,hasModeBadge:!!l&&o.indexOf("energy-mode-badge-row--results")!==-1,hasChildIntervals:!!(e&&e.hasChildIntervals)})}function h(n,t){const e=n||{},i=m(e.rows).length||(Number.isFinite(Number(e.rowCount))?Number(e.rowCount):0),l=e.branch||(i?i===1?"single-row-maintenance":"multi-row-interval-render":"empty-rows-message");return l==="no-current-measurement"?noCurrentHtml():!i||l==="empty-rows-message"?p(e,t):i===1||l==="single-row-maintenance"?f(e,t):y(e,t)}function R(){return Object.freeze({version:d,step:u,kind:"estimated-intake-ui-snapshot",readOnly:!0,moduleOnly:!0,initialized:!0,didRenderDom:!1,didWriteStorage:!1,didWriteWindowState:!1,didCallWindowUpdate:!1,functions:Object.freeze({buildResultsHtml:typeof h=="function",buildEmptyResultsHtml:typeof p=="function",buildSingleRowResultsHtml:typeof f=="function",buildIntervalResultsHtml:typeof y=="function"})})}const H=Object.freeze({__vildaEstimatedIntakeUiModule:!0,VERSION:d,version:d,STEP:u,buildResultsHtml:h,buildEmptyResultsHtml:p,buildSingleRowResultsHtml:f,buildIntervalResultsHtml:y,getSnapshot:R});a.VildaEstimatedIntakeUI=H,a.vildaGetEstimatedIntakeUiSnapshot=R})(typeof window<"u"?window:typeof globalThis<"u"?globalThis:this);
