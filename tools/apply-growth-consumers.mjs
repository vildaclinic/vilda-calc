// Odtwarzalne zmiany we fragmentach zminifikowanych na bazie audyt 6804f26.
// node tools/apply-growth-consumers.mjs --write     (ponowienie jest bezpieczne)
// Bez --write sprawdza obecność każdej zmiany, toleruje późniejsze podbicie wersji.
import { readFileSync, writeFileSync } from 'node:fs';

const write = process.argv.includes('--write');
function patch(file, changes) {
  const path = new URL('../' + file, import.meta.url);
  let text = readFileSync(path, 'utf8');
  for (const [left, right, value] of changes) {
    const start = text.indexOf(left), from = start + left.length;
    const end = text.indexOf(right, from);
    if (start < 0 || text.lastIndexOf(left) !== start || end < from) throw new Error(file + ' — ' + left);
    text = text.slice(0, from) + value + text.slice(end);
  }
  if (text !== readFileSync(path, 'utf8')) {
    if (!write) throw new Error(file + ' wymaga odtworzenia');
    writeFileSync(path, text);
  }
}

// Zmiana widoku wyników w PRO nie zmienia źródła pomiarów.
patch('inline_index_04.js', [
  ['function buildBasicGrowthCentileDataState(){', 'const e=window.basicGrowthData',
   '\n  if (!window.VildaGrowthMode?.free()) return null;\n  '],
  ['function getEffectiveCentileGrowthDataState(){', 'const PALCZEWSKA_INFANT_MIN_MONTHS=',
   `
  if (window.VildaGrowthMode?.free()) return buildBasicGrowthCentileDataState();
  if (window.VildaGrowthMode?.pending() || window.VildaGrowthHistory?.pending()) return null;
  const data = window.advancedGrowthData;
  return data && typeof data === 'object' && data.sourceModule !== 'basicGrowth' ? data : null;
}
`],
  ['function getCentileChartState(requestedSource){', 'const e=getCurrentCentileChartAgeYears()',
   `
  if (window.VildaGrowthHistory?.pending()) {
    return {visible:false, source:requestedSource || getSelectedCentileChartSourceRaw(), supported:false,
      label:'Generuj siatkę', message:'Historia wzrastania wymaga sprawdzenia.', hint:'', publicationEligible:false};
  }
  `]
]);
patch('inline_index_03.js', [
  ['sourceModule:"",i=document.getElementById("advName"),r=', ',u=document.getElementById("name")',
   'window.VildaGrowthMode?.free() ? document.getElementById("basicGrowthName") : null'],
  ['d=n==="basicGrowth"?', ';return{name:d', 'f||l:h||l']
]);
patch('vilda_centile_chart_header.js', [
  ['function D(e,t){', 'const a=t||o.document',
   '\n  if (e==="basicGrowthName" && !o.VildaGrowthMode?.free()) return null;\n  '],
  ['function O(e){const t={};return ', 'function k(e)',
   'activeInputs().forEach(function(a){t[a]=D(a,e)}),t}\n' +
   'function activeInputs() {return o.VildaGrowthMode?.free() ? ["basicGrowthName","name"] : ["advName","name"]}\n'],
  ['function E(e,t){if(', '===-1)return null;const a=f(t)', 'activeInputs().indexOf(e)'],
  ['function y(){return', '{id:u.lastEditedId', ' !activeInputs().includes(u.lastEditedId) ? {id:"",value:"",at:0} : '],
  ['function a(){return ', '.forEach(function(n){let r=null;', 'activeInputs()'],
  ['function H(e){', 'function g(e,t,a)', 'return activeInputs()}'],
  ['o.buildCentileChartNameLabel=o.vildaBuildCentileChartNameLabel),', 'N()})(typeof window<',
   '\n  o.document?.addEventListener?.("vilda:growth-mode-changed", () => N()),\n  '],
  ['function _(e){const t=e||{},a=L(t),', ',d=f(n.sourceModule',
   'free=o.VildaGrowthMode?.free(),effective=k(t)||{},n=effective.sourceModule==="basicGrowth"&&!free?{}:effective,r=free?{}:A(t)||{}'],
  ['inputs:{advName:', ',lastEditedInput:y(),policy:',
   'h(c.advName,2),...(free ? {basicGrowthName:h(c.basicGrowthName,2)} : {}),name:h(c.name,2)}']
]);
patch('vilda_chrome.js', [
  ['function Ae(){for(var e=', ',t="",a=0;a<e.length',
   '["name","fullName",r.VildaGrowthMode?.free()?"basicGrowthName":"advName"]'],
  ['function It(){if(!Z){Z=!0;', ';e.forEach(function(t){var a=o.getElementById',
   `
  // Standalone tools can finish loading the session before plan verification
  // makes the shared name available. They have no patient fields to observe.
  o.addEventListener("vilda:growth-mode-changed",C);
  var e=["name","age","ageMonths","sex","fullName",r.VildaGrowthMode?.free()?"basicGrowthName":"advName"]`]
]);
patch('custom-fixes.js', [
  ['U._ensureCurrentMeasurementInHistory(Z),', 'Z.advanced&&Z.advanced.data&&Array.isArray(Z.advanced.data.measurements)',
   '!window.VildaGrowthMode?.free()&&'],
  ['window.advancedGrowthData.measurements=Z.advanced.data.measurements.map(function(ne){return Object.assign({},ne)})),',
   'Z.growthBasic&&Z.growthBasic.data&&Array.isArray(Z.growthBasic.data.measurements)', 'window.VildaGrowthMode?.free()&&'],
  ['window.vildaRehydrateBasicGrowthFromState?.({skipRecalc:true})),',
   'typeof window.vildaRehydrateAdvancedFromState=="function"', '!window.VildaGrowthMode?.free()&&']
]);
patch('vilda_save_status_indicator.js', [
  ['// Filter keys before any clone so an inactive editor is never consulted.\n', 'function statusGrowthSections() {',
   `// Never replace the saved baseline with a partial projection while the
// editor is unknown or the account has switched away from the held draft.
function statusGrowthPending() {
  return n.VildaGrowthMode?.pending?.() === true || n.VildaPersistence?.isGrowthSessionBlocked?.() === true;
}
// A Free form may still recalculate the shared advanced metadata. Compare
// the actual inputs, never the derived calculation fingerprint or forecasts.
function statusGrowthInputs() {
  return n.VildaGrowthMode?.free() ? ["advanced","growthBasic"] : ["advanced"];
}
`],
  ['function ee(e){try{', '.forEach(function(t){e&&e[t]&&e[t].data', 'statusGrowthInputs()'],
  ['function te(e){try{', 'normalizeStatusInputs(e);', 'if(e?.core)e.core=statusGrowthPayload(e.core);'],
  ['function P(e){if(!e||typeof e!="object")return e;var t;try{', '}catch{return e}return delete t.timestampISO',
   't=JSON.parse(JSON.stringify(statusGrowthPayload(e)))']
]);

// Zachowaj źródło pomiaru po przeliczeniu spożycia. Sama zgodność wartości
// z punktem GH nie oznacza, że osobny wiersz jest kopią tego punktu.
patch('vilda_estimated_intake_runtime.js', [
  ['function S(t){', 'function k(t)', `
    if (!t || typeof t !== "object") return t;
    const row = {ageMonths:t.ageMonths, ageYears:t.ageYears, height:t.height, weight:t.weight};
    if (a.VildaGrowthMode?.pro()) {
      for (const key of ["uid", "ghId", "dateISO"]) {
        if (typeof t[key] === "string" && t[key].trim()) row[key] = t[key];
      }
    }
    return row;
  }`]
]);

// Free supplies the current values directly to the synchronous drawing step.
// Never publish them to PRO, including during asynchronous jsPDF loading.
patch('inline_index_04.js', [
  ['async function generateCentileChart(e){', 'const t=e&&typeof e=="object"&&e.external?e:null;',
   `
    const freeRequest = e && Object.hasOwn(e, "freeGrowthData");
    const freeDrawing = !e?.external && window.VildaGrowthMode?.free() === true;
    const sourceCurrent = () => freeDrawing
      ? window.VildaGrowthMode?.free() === true && (!freeRequest || e.isCurrent())
      : !window.VildaGrowthMode?.pending() && !window.VildaGrowthHistory?.pending();
    if (freeRequest && (!freeDrawing || typeof e.isCurrent !== "function" || !["WHO","OLAF"].includes(e.source))) return;
    if (e?.external && e.adv?.sourceModule === "basicGrowth") return;
    if (!sourceCurrent()) return;
    `],
  ['await window.vildaEnsurePdfLibraries()}catch{}\n      if(!request.isCurrent())return;', 'let r,i,a,o;if(t)',
   `
      if (!sourceCurrent()) return;
    }
    `],
  ['const y=typeof window<"u"&&', 'let c=!1;var b,N=!1,v,E=!1;',
   '!freeDrawing&&typeof window.advancedGrowthData<"u"?window.advancedGrowthData:void 0,h=freeRequest?e.freeGrowthData:t?t.adv||null:getEffectiveCentileGrowthDataState();'],
  ['chartSource:M,overlay:t&&t.overlay?t.overlay:null,', '}).toDataURL("image/jpeg",1);ie.addImage(w',
   'growthData:freeDrawing?h:undefined,publicationStyle:request?false:void 0,suppressSummaryBox:!!t,pomiaryDziennika:!t&&!freeDrawing'],
  [';var W=Q;', 'window.advancedGrowthData=h,c=!0;', 'if(t&&h)'],
  ['await generatePalczewskaCentileCharts();return}const H=', ',ageRange=collectAllAgesMonths(f,H)', 'freeDrawing?h:window.advancedGrowthData||null'],
  ['if(!request&&typeof window<"u"&&typeof window.vildaEnsurePdfLibraries=="function")try{await window.vildaEnsurePdfLibraries()}catch{}',
   'const re=typeof window<"u"&&typeof window.vildaRequireFunction', 'if(!sourceCurrent())return;'],
  ['catch{}})();if(!!(typeof window<"u"&&window.forceStandardCentileChartStyle)', '||!isCentileChartProfessionalMode()',
   '||__growthData?.sourceModule==="basicGrowth"||window.VildaGrowthMode?.free()'],
  ['const ee=ie.output("blob");if(t)return t.returnBlob?ee:ie;', 'if(request?.returnBlob===true)return ee;',
   '\n    if (!sourceCurrent()) return;\n    ']
]);
