// One-time transformation of the AuthUI image on audyt at 6804f26.
// The reversible current-auth-delta layer also tracks subsequent version pins.
export function applyProGrowthAuth(source) {
  function change(from,to) {
    if (source.split(from).length !== 2) throw new Error('Unexpected AuthUI anchor: ' + from.slice(0,55));
    source = source.replace(from,() => to);
  }
  change('x=s.growthBasic||{}','x=i.VildaGrowthMode?.free()?s.growthBasic||{}:{}');
  change('n("Pomiary w historii (podstawowe)"','i.VildaGrowthMode?.free()&&n("Pomiary w historii (podstawowe)"');
  change('if (!i.document || !vo.some(function (id)', 'const names=vo.filter(id=>id!=="basicGrowthName"||i.VildaGrowthMode?.free());\n  if (!i.document || !names.some(function (id)');
  change('for (var id of vo)', 'for (var id of names)');
  change('if (historyRow) z = a.rowRef.dateISO || "";',`if (historyRow) z = a.rowRef.dateISO || "";
const optionalDay = historyRow && !a.rowRef.current && a.rowRef.uid &&
  Number.isInteger(a.rowValues?.ageMonths) && i.VildaGrowthMode?.pro();
const enteredAge = optionalDay ? a.rowValues.ageMonths : null;`);
  change('historyRow&&!z?"Brak daty pomiaru.', 'optionalDay?"Po usunięciu daty pozostanie wiek z zapisanego pomiaru.":historyRow&&!z?"Brak daty pomiaru.');
  change('H.textContent=historyRow&&!R.value?"Wiek: —"', 'H.textContent=optionalDay&&!R.value?"Wiek: "+Le(enteredAge):historyRow&&!R.value?"Wiek: —"');
  change('if(historyRow && !R.value) {','if (R.validity?.badInput || historyRow && !R.value && !optionalDay) {');
  change('var X=R.value&&R.value.length===10?R.value:b,lt=null,ft=null;if(p){',`if (historyRow && R.value && R.value > b) { showQuickMeasureError("Data pomiaru nie może być przyszła."); R.focus(); return; }
var X=R.value&&R.value.length===10?R.value:optionalDay?null:b,lt=null,ft=null;
if (p && !X && optionalDay) {
  lt = Math.floor(enteredAge/12); ft = enteredAge%12;
} else if(p){`);
  change('T.appendChild(D("Wzrost (cm)",C)),T.appendChild(D("Waga (kg)",N))',`if (historyRow) {
  C.value = a.rowValues?.height == null ? "" : String(a.rowValues.height);
  N.value = a.rowValues?.weight == null ? "" : String(a.rowValues.weight);
}
T.appendChild(D("Wzrost (cm)",C)),T.appendChild(D("Waga (kg)",N))`);
  const start = source.indexOf('function q(O,J,at){\n  if(!J||J.ageMonths==null)return;');
  const end = source.indexOf('function Y(O){var J=O&&O.advanced',start);
  if (start<0 || end<start) throw new Error('Missing Quick Measure');
  change(source.slice(start,end),`// An older standalone page can still open this editor without Gabinet.
// Preserve the previous user measurement by identity, not its age bucket.
const growthPro = i.VildaGrowthMode?.pro();
if (!growthPro && !i.VildaGrowthMode?.free()) {
  showQuickMeasureError("Poczekaj na potwierdzenie dostępu i ponów zapis."); return;
}
if (growthPro) dt = i.VildaGrowthHistory.project(dt);
function quickUid() {
  return "m-archive-"+Array.from(i.crypto.getRandomValues(new Uint8Array(16)),byte=>byte.toString(16).padStart(2,"0")).join("");
}
function q(O,J,at){
  if (!J || J.ageMonths == null) return;
  const name = growthPro ? "advanced" : "growthBasic";
  const target = O[name] ||= {};
  const data = target.data ||= {};
  if (!Array.isArray(data.measurements)) data.measurements = [];
  const previous = at?.preserveExisting;
  const uid = previous && growthPro && (O.user.measurementUid || (O.visit?.visitId && "m-visit-"+O.visit.visitId)) || quickUid();
  if (data.measurements.some(row => row?.uid === uid)) return;
  data.measurements.push({uid,ageMonths:J.ageMonths,ageYears:J.ageMonths/12,height:J.height,weight:J.weight,
    dateISO:typeof J.dateISO==="string"&&J.dateISO?J.dateISO:null});
}
`);
  change('dt.user.height=L,dt.user.weight=A,dt.user.age=lt','growthPro&&n!=="edit"&&(dt.user.measurementUid=quickUid()),dt.user.height=L,dt.user.weight=A,dt.user.age=lt');
  return source;
}
